import hashlib
import json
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
_index_loaded = False  # Track if we've attempted to load
BASE_DIR = os.path.dirname(__file__)
INDEX_STORAGE_PATH = os.path.abspath(os.path.join(BASE_DIR, "storage"))
MAPPING_FILE = os.path.abspath(
    os.path.join(BASE_DIR, "storage", "document_mapping.json")
)

settings = AgentSettings()  # pyright: ignore[reportCallIssue]
Settings.llm = GoogleGenAI(
    api_key=settings.GOOGLE_API_KEY.get_secret_value(),
    model="models/gemini-2.5-flash",
    temperature=0.3,
)

Settings.embed_model = GeminiEmbedding(model_name="models/text-embedding-004")


def _compute_file_hash(file_path: str) -> str:
    """Compute SHA-256 hash of a file to uniquely identify it."""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        # Read file in chunks to handle large files
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()


def _load_document_mapping() -> dict:
    """Load the document hash -> storage path mapping.
    If the mapping file doesn't exist, create it as an empty JSON object.
    """
    if not os.path.exists(MAPPING_FILE):
        # Create an empty JSON file
        try:
            with open(MAPPING_FILE, "w") as f:
                json.dump({}, f)
        except Exception as e:
            logger.warning(f"Could not create mapping file: {e}")
        return {}

    # File exists – try to load it
    try:
        with open(MAPPING_FILE, "r") as f:
            return json.load(f)
    except Exception as e:
        logger.warning(f"Could not load mapping file: {e}")
        return {}


def _save_document_mapping(mapping: dict):
    """Save the document hash -> storage path mapping."""
    try:
        with open(MAPPING_FILE, "w") as f:
            json.dump(mapping, indent=2, fp=f)
        logger.info(f"Saved document mapping to {MAPPING_FILE}")
    except Exception as e:
        logger.error(f"Could not save mapping file: {e}")


def _get_storage_path_for_hash(file_hash: str) -> str:
    """Get the storage directory path for a given file hash."""
    return os.path.join(INDEX_STORAGE_PATH, file_hash)


def is_index_ready() -> bool:
    """Check if a RAG index is ready to use"""
    global _index
    return _index is not None


def _load_index_from_hash(file_hash: str) -> VectorStoreIndex:
    """Load an existing index for a given document hash."""
    storage_path = _get_storage_path_for_hash(file_hash)

    if not os.path.exists(storage_path):
        raise FileNotFoundError(f"Storage path does not exist: {storage_path}")

    from llama_index.core import StorageContext, load_index_from_storage

    storage_context = StorageContext.from_defaults(persist_dir=storage_path)
    index = load_index_from_storage(storage_context)
    logger.info(f"Loaded existing index from {storage_path}")
    return index


def _load_latest_index() -> VectorStoreIndex | None:
    """
    Load the most recently created index from the mapping file.
    This is used when the agent process starts and needs to access
    an index that was created by the server process.
    """
    mapping = _load_document_mapping()

    if not mapping:
        logger.warning("No document mapping found - no manual has been uploaded yet")
        return None

    # Get the most recent entry (assuming the last one is most recent)
    file_hashes = list(mapping.keys())
    if not file_hashes:
        return None

    latest_hash = file_hashes[-1]  # Get the last uploaded document
    logger.info(f"Loading latest index with hash: {latest_hash}")

    try:
        return _load_index_from_hash(latest_hash)
    except Exception as e:
        logger.error(f"Failed to load latest index: {e}")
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

    logger.info(f"Created new index from {file_path}")
    return index


def _persist_index(index: VectorStoreIndex, file_hash: str):
    """Save an index to disk using the file hash as the directory name."""
    storage_path = _get_storage_path_for_hash(file_hash)
    Path(storage_path).mkdir(parents=True, exist_ok=True)
    index.storage_context.persist(persist_dir=storage_path)
    logger.info(f"Index persisted to {storage_path}")


async def create_index_from_file(file_path: str) -> dict:
    """
    Create or load a RAG index from an uploaded file.
    If the file has been indexed before, load the existing index.
    Otherwise, create a new one.

    Args:
        file_path: Path to the uploaded PDF or text file

    Returns:
        dict with status, message, and whether it was cached
    """
    global _index

    # Compute hash of the uploaded file
    file_hash = _compute_file_hash(file_path)
    logger.info(f"File hash: {file_hash}")

    # Load the mapping
    mapping = _load_document_mapping()

    # Check if this document has been indexed before
    if file_hash in mapping:
        logger.info("Document already indexed! Loading existing index...")
        try:
            _index = _load_index_from_hash(file_hash)
            return {
                "status": "success",
                "message": "Document already indexed - loaded existing index",
                "cached": True,
                "file_hash": file_hash,
            }
        except Exception as e:
            logger.warning(f"Failed to load existing index: {e}. Creating new one.")
            # If loading fails, fall through to create new index

    # Create new index
    logger.info(f"Creating new index from uploaded file: {file_path}")
    _index = _create_index_from_path(file_path)
    _persist_index(_index, file_hash)

    # Update mapping
    mapping[file_hash] = {
        "storage_path": _get_storage_path_for_hash(file_hash),
        "original_filename": os.path.basename(file_path),
    }
    _save_document_mapping(mapping)

    return {
        "status": "success",
        "message": "New index created successfully",
        "cached": False,
        "file_hash": file_hash,
    }


async def query_station_manual(query: str, verbose: bool = False) -> str:
    """
    Query the station manual using RAG.
    """
    try:
        global _index, _index_loaded

        # If index hasn't been loaded yet, try to load it from disk
        if _index is None and not _index_loaded:
            logger.info("Index not loaded, attempting to load from disk...")
            _index = _load_latest_index()
            _index_loaded = True

            if _index is not None:
                logger.info("Successfully loaded index from disk!")
            else:
                logger.warning("No index found on disk")

        if _index is None:
            logger.error("Manual not uploaded yet")
            return "ERROR: Manual not uploaded yet."

        # Configure LLM for this query
        query_llm = GoogleGenAI(
            model="models/gemini-2.5-flash",
            api_key=settings.GOOGLE_API_KEY.get_secret_value(),
            temperature=0.3,
        )

        # Create query engine
        query_engine = _index.as_query_engine(llm=query_llm, similarity_top_k=3)

        if verbose:
            logger.info(f"Querying manual: {query}")

        # Use async query to work with event loop
        response = await query_engine.aquery(query)

        if verbose:
            logger.info(f"Manual response: {response}")

        return str(response)

    except Exception as e:
        error_msg = f"Error querying manual: {str(e)}"
        logger.error(error_msg, exc_info=True)
        return f"Unable to access manual. Error: {str(e)}"
