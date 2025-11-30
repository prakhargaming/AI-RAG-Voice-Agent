import logging
import os
from pathlib import Path

from llama_index.core import Document, Settings, SimpleDirectoryReader, VectorStoreIndex
from llama_index.embeddings.google import GeminiEmbedding
from llama_index.llms.google_genai import GoogleGenAI

from settings import AgentSettings

logger = logging.getLogger(__name__)

# Global index variable
_index = None
BASE_DIR = os.path.dirname(__file__)
INDEX_STORAGE_PATH = os.path.abspath(os.path.join(BASE_DIR, "storage"))

settings = AgentSettings()
Settings.llm = GoogleGenAI(
    api_key=settings.GOOGLE_API_KEY.get_secret_value(),
    model="models/gemini-2.5-flash",
    temperature=0.3,
)

Settings.embed_model = GeminiEmbedding(model_name="models/text-embedding-004")


def is_index_ready() -> bool:
    """Check if a RAG index is ready to use"""
    global _index

    # Check if index is in memory
    if _index is not None:
        return True

    # Check if index exists on disk
    storage_path = Path(INDEX_STORAGE_PATH)
    return storage_path.exists() and (storage_path / "docstore.json").exists()


def _get_or_create_index():
    """Get existing index or return None if not ready"""
    global _index

    if _index is not None:
        return _index

    # Try to load from storage
    storage_path = Path(INDEX_STORAGE_PATH)
    if storage_path.exists():
        try:
            from llama_index.core import StorageContext, load_index_from_storage

            storage_context = StorageContext.from_defaults(
                persist_dir=INDEX_STORAGE_PATH
            )
            _index = load_index_from_storage(storage_context)
            logger.info("Loaded index from storage")
            return _index
        except Exception as e:
            logger.warning(f"Could not load from storage: {e}")

    # No index available - user must upload
    logger.warning("No RAG index found. Manual must be uploaded first.")
    return None


def _create_index_from_path(file_path: str) -> VectorStoreIndex:
    """Create a new index from a file path"""
    file_path = Path(file_path)

    # Read the file
    if file_path.suffix.lower() == ".pdf":
        documents = SimpleDirectoryReader(input_files=[str(file_path)]).load_data()
    else:
        # For text files
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
        documents = [Document(text=content)]

    # Create index with Gemini
    embed_model = GeminiEmbedding(
        model_name="models/text-embedding-004",
        api_key=settings.GOOGLE_API_KEY.get_secret_value(),
    )

    index = VectorStoreIndex.from_documents(
        documents, embed_model=embed_model, show_progress=True
    )

    logger.info(f"Created index from {file_path}")
    return index


def _persist_index():
    """Save the current index to disk"""
    global _index
    if _index is not None:
        Path(INDEX_STORAGE_PATH).mkdir(exist_ok=True)
        _index.storage_context.persist(persist_dir=INDEX_STORAGE_PATH)
        logger.info(f"Index persisted to {INDEX_STORAGE_PATH}")


async def create_index_from_file(file_path: str):
    """
    Create a new RAG index from an uploaded file.
    This replaces the existing index.

    Args:
        file_path: Path to the uploaded PDF or text file
    """
    global _index

    logger.info(f"Creating new index from uploaded file: {file_path}")
    _index = _create_index_from_path(file_path)
    _persist_index()

    return {"status": "success", "message": "Index created successfully"}


async def query_station_manual(query: str, verbose: bool = False) -> str:
    """
    Query the station manual using RAG.
    """
    try:
        index = _get_or_create_index()

        if index is None:
            return "ERROR: Manual not uploaded yet. System administrator must upload a manual first."

        # Configure LLM
        settings = AgentSettings()
        llm = GoogleGenAI(
            model="models/gemini-2.5-flash",
            api_key=settings.GOOGLE_API_KEY.get_secret_value(),
            temperature=0.3,
        )

        # Create query engine
        query_engine = index.as_query_engine(llm=llm, similarity_top_k=3)

        if verbose:
            logger.info(f"Querying manual: {query}")

        # --- FIX: Use aquery and await it ---
        response = await query_engine.aquery(query)
        # ------------------------------------

        if verbose:
            logger.info(f"Manual response: {response}")

        return str(response)

    except Exception as e:
        error_msg = f"Error querying manual: {str(e)}"
        logger.error(error_msg)
        return f"Unable to access manual. Error: {str(e)}"
