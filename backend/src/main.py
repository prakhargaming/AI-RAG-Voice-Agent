import logging
import logging.config
import os
import secrets
from pathlib import Path

import aiohttp
import uvicorn
import yaml
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader
from livekit import api
from livekit.agents import (
    Agent,
    AgentSession,
    AutoSubscribe,
    JobContext,
    RunContext,
    WorkerOptions,
    cli,
    function_tool,
)
from livekit.plugins import cartesia, deepgram, google, silero

from prompts import personality
from rag import create_index_from_file, is_index_ready, query_station_manual
from schemas import CarNameRequest, TokenRequest, TokenResponse
from settings import AgentSettings

_ = load_dotenv()

# Load Files
BASE_DIR = os.path.dirname(__file__)
YAML_PATH = os.path.abspath(os.path.join(BASE_DIR, "logging.yaml"))
CAR_STATE_PATH = os.path.abspath(os.path.join(BASE_DIR, "storage", "car_state.txt"))

# Configure Logging
with open(YAML_PATH) as f:
    config = yaml.safe_load(f)
logging.config.dictConfig(config)
logger_agent = logging.getLogger("Agent")
logger_server = logging.getLogger("Server")


# Global Manual Ready
MANUAL_READY: bool = False
CAR_NAME: str = ""

# Load Settings
settings = AgentSettings()  # pyright: ignore[reportCallIssue]

app = FastAPI()

# Define the name of the header clients must send
API_KEY_NAME = settings.PRAKHAR_API_NAME
SERVER_API_KEY = settings.PRAKHAR_API_SECRET.get_secret_value()
api_key_header = APIKeyHeader(name=API_KEY_NAME, auto_error=False)


async def get_api_key(api_key_header: str = Depends(api_key_header)):
    if api_key_header == SERVER_API_KEY:
        return api_key_header
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Could not validate credentials",
    )


# ============================================================================
# FastAPI Application
# ============================================================================

app = FastAPI(title="Agent Backend", version="1.0.0")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Get LiveKit credentials
LIVEKIT_API_KEY = settings.LIVEKIT_API_KEY.get_secret_value()
LIVEKIT_API_SECRET = settings.LIVEKIT_API_SECRET.get_secret_value()
LIVEKIT_URL = settings.LIVEKIT_URL.get_secret_value()


if not all([LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL]):
    raise ValueError("Missing LiveKit credentials in environment variables")

# Upload directory for PDFs
UPLOAD_DIR = Path(BASE_DIR, "uploads")
UPLOAD_DIR.mkdir(exist_ok=True)


@app.post("/token", dependencies=[Depends(get_api_key)], response_model=TokenResponse)
async def generate_token(request: TokenRequest):
    """Generate a LiveKit access token for a participant."""

    # Check if manual has been uploaded first
    if not is_index_ready():
        raise HTTPException(
            status_code=400,
            detail="Manual must be uploaded before joining a session. Please upload a PDF using /upload-manual",
        )

    try:
        identity = f"{request.participantName}-{secrets.token_hex(4)}"

        token = (
            api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
            .with_identity(identity)
            .with_name(request.participantName)
            .with_grants(
                api.VideoGrants(
                    room_join=True,
                    room=request.roomName,
                    can_publish=True,
                    can_subscribe=True,
                )
            )
        )

        jwt_token = token.to_jwt()

        return TokenResponse(
            token=jwt_token,
            url=LIVEKIT_URL,
            identity=identity,
            roomName=request.roomName,
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/upload-manual")
async def upload_manual(
    file: UploadFile = File(...), dependencies=[Depends(get_api_key)]
):
    """
    Upload a PDF or text file to create/update the RAG index.
    Accepts: .pdf, .txt files
    This must be called before users can join voice sessions.
    """
    global MANUAL_READY

    try:
        # Validate file type
        allowed_extensions = {".pdf", ".txt"}

        if not file.filename:
            raise HTTPException(
                status_code=400,
                detail="File must have a name",
            )

        file_ext = Path(file.filename).suffix.lower()

        if file_ext not in allowed_extensions:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid file type. Allowed: {', '.join(allowed_extensions)}",
            )

        # Save uploaded file
        file_path = UPLOAD_DIR / file.filename
        with open(file_path, "wb") as f:
            content = await file.read()
            f.write(content)

        logger_server.info(f"Saved uploaded file to {file_path}")

        # Create/update the RAG index (or load if already indexed)
        logger_server.info("Processing document...")
        result = await create_index_from_file(str(file_path))
        MANUAL_READY = True

        if result.get("cached"):
            logger_server.info("Loaded existing index from cache!")
            message = f"Document '{file.filename}' already indexed - loaded from cache. Agent is ready!"
        else:
            logger_server.info("Created new RAG index. Users can now join sessions.")
            message = f"Document '{file.filename}' uploaded and indexed successfully. Agent is ready!"

        return {
            "status": "success",
            "message": message,
            "filename": file.filename,
            "size_bytes": len(content),
            "cached": result.get("cached", False),
            "file_hash": result.get("file_hash", ""),
        }

    except Exception as e:
        logger_server.error(f"Error uploading manual: {e}")
        MANUAL_READY = False
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/car")
async def set_car(request: CarNameRequest, dependencies=[Depends(get_api_key)]):
    """Sets the car name for the agent to be aware of."""
    try:
        with open(CAR_STATE_PATH, "w+") as f:
            f.write(request.carName)

        logger_server.info(f"Car name saved to file: {request.carName}")
        return {"status": "success", "message": f"Car name set to {request.carName}"}
    except Exception as e:
        logger_server.error(f"Failed to save car name: {e}")
        raise HTTPException(status_code=500, detail="Failed to save car name")


@app.get("/status", dependencies=[Depends(get_api_key)])
async def get_status():
    """Check if the system is ready for voice sessions"""
    return {
        "manual_uploaded": is_index_ready(),
        "ready_for_sessions": is_index_ready(),
        "message": "Ready for voice sessions"
        if is_index_ready()
        else "Waiting for manual upload",
    }


@app.get("/health", dependencies=[Depends(get_api_key)])
async def health():
    """Health check endpoint"""
    return {"status": "healthy", "service": "agent-backend"}


# ============================================================================
# LiveKit Agent
# ============================================================================


class Mechanic(Agent):
    def __init__(self):
        super().__init__(instructions="\n".join(personality.get_personality()))

    @function_tool()
    async def get_car_name(self, context: RunContext) -> str:
        """
        Returns the name of the Car you are working on.
        """
        try:
            # Check if file exists and read it
            if os.path.exists(CAR_STATE_PATH):
                with open(CAR_STATE_PATH, "r") as f:
                    current_car = f.read().strip()

                if current_car:
                    return current_car

            # Fallback if file doesn't exist or is empty
            logger_agent.warning("Tool Call: Car name file not found or empty")
            return "Unknown Car"

        except Exception as e:
            logger_agent.error(f"Error reading car name: {e}")
            return "Error retrieving car name"

    @function_tool()
    async def lookup_manual(self, context: RunContext, query: str) -> str:
        """
        Look up technical repair protocols in the Station Manual using RAG.

        Args:
            query: The technical issue or repair protocol to look up
        """
        return await query_station_manual(query, verbose=True)

    @function_tool()
    async def search_web_for_car_info(self, context: RunContext, query: str) -> str:
        """
        Search the web for car repair information, specifications, or comparisons.
        Use this when the question is about a different car model or information not in the manual.

        Args:
            query: The search query (e.g., "2020 Subaru Ascent oil capacity")
        """
        async with aiohttp.ClientSession() as session:
            async with session.get(
                "https://api.search.brave.com/res/v1/web/search",
                headers={
                    "X-Subscription-Token": settings.BRAVE_API_KEY.get_secret_value()
                },
                params={"q": query, "count": 5},
            ) as response:
                data = await response.json()

                results = []
                for result in data.get("web", {}).get("results", [])[:3]:
                    results.append(f"{result['title']}: {result['description']}")

                logger_agent.info("\n\n".join(results))
                return "\n\n".join(results) if results else "No results found."


async def entrypoint(ctx: JobContext):
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)

    session = AgentSession(
        vad=ctx.proc.userdata["vad"],
        stt=deepgram.STT(),
        llm=google.LLM(
            model="gemini-2.5-flash",
            temperature=0.4,
        ),
        tts=cartesia.TTS(voice="ee7ea9f8-c0c1-498c-9279-764d6b56d189"),
    )

    agent = Mechanic()
    await session.start(agent=agent, room=ctx.room)

    await session.generate_reply(
        instructions="say: Hi, my name is Shulk and I love to fix things! I'm from colony 9. I heard your having some car trouble?"
    )


def prewarm(proc):
    """Prewarm function to load VAD model and RAG index"""
    proc.userdata["vad"] = silero.VAD.load()

    # Load the RAG index if available
    from rag import _load_latest_index

    index = _load_latest_index()
    if index:
        logger_agent.info("Preloaded RAG index successfully")
    else:
        logger_agent.warning("No RAG index found - manual needs to be uploaded")


# ============================================================================
# Main Entry Point
# ============================================================================
if __name__ == "__main__":
    import sys

    # Standard LiveKit commands
    agent_commands = {"start", "dev", "download-files"}

    # Check if the first argument (after the script name) is a LiveKit command
    is_agent_mode = len(sys.argv) > 1 and sys.argv[1] in agent_commands

    if is_agent_mode:
        logger_agent.info("Starting in LiveKit Agent mode")
        cli.run_app(
            WorkerOptions(entrypoint_fnc=entrypoint, prewarm_fnc=prewarm),
        )
    else:
        logger_server.info("Starting in FastAPI server mode")
        import uvicorn

        port = 8000
        uvicorn.run(app, host="0.0.0.0", port=port)
