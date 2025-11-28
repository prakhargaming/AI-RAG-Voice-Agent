import os
from llama_index.core import (
    VectorStoreIndex,
    SimpleDirectoryReader,
    StorageContext,
    load_index_from_storage,
    Settings
)
from llama_index.llms.google_genai import GoogleGenAI
from llama_index.embeddings.google import GeminiEmbedding
from dotenv import load_dotenv

print(load_dotenv())

Settings.llm = GoogleGenAI(
    api_key=os.getenv("GOOGLE_API_KEY"),
    model="models/gemini-2.5-flash",
    temperature=0.3
)

Settings.embed_model = GeminiEmbedding(
    model_name="models/text-embedding-004"
)

PERSIST_DIR = "./storage"
MANUAL_PATH = "./data/manual.txt"

def get_index():
    """
    Checks if we already have a saved index.
    If yes, load it. If no, read the manual and build a new index.
    """
    if os.path.exists(PERSIST_DIR):
        print("--- Loading Index from Disk ---")
        storage_context = StorageContext.from_defaults(persist_dir=PERSIST_DIR)
        index = load_index_from_storage(storage_context)
        print(f"Loaded index with {len(index.docstore.docs)} documents")
        return index
    else:
        print("--- Creating New Index from Manual ---")
        
        if not os.path.exists(MANUAL_PATH):
            raise FileNotFoundError(f"PDF not found at {MANUAL_PATH}")
        
        documents = SimpleDirectoryReader(input_files=[MANUAL_PATH]).load_data()
        print(f"Loaded {len(documents)} documents")
        
        if documents:
            print(f"First document preview: {documents[0].text[:500]}")
        
        index = VectorStoreIndex.from_documents(documents, show_progress=True)
        index.storage_context.persist(persist_dir=PERSIST_DIR)
        print(f"Index created and saved with {len(index.docstore.docs)} documents")
        return index

try:
    _index = get_index()
    
    # Create query engine with better retrieval settings
    _query_engine = _index.as_query_engine(
        similarity_top_k=5,
        response_mode="compact"
    )
    
    print("\n✓ RAG system initialized successfully")
    
except Exception as e:
    print(f"Error initializing RAG: {e}")
    print("Did you export your GOOGLE_API_KEY?")
    import traceback
    traceback.print_exc()
    _query_engine = None

async def query_station_manual(question: str, verbose: bool = True) -> str:
    """
    Queries the manual using Gemini RAG (async version).
    """
    if not _query_engine:
        return "System Offline: Database connection failed."
    
    if verbose:
        print(f"\nSearching manual for: {question}")
    
    # Use aquery instead of query for async operation
    response = await _query_engine.aquery(question)
    
    if verbose:
        print(f"\nRetrieved {len(response.source_nodes)} source chunks:")
        for i, node in enumerate(response.source_nodes, 1):
            print(f"\n--- Chunk {i} (score: {node.score:.3f}) ---")
            print(node.text[:300] + "...")
    
    return str(response)