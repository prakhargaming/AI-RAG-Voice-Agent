import logging
import logging.config
import os
import secrets
from pathlib import Path

import uvicorn
import yaml
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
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

from rag import create_index_from_file, is_index_ready, query_station_manual
from schemas import TokenRequest, TokenResponse
from settings import AgentSettings

_ = load_dotenv()

# Configure logging
BASE_DIR = os.path.dirname(__file__)
yaml_path = os.path.abspath(os.path.join(BASE_DIR, "logging.yaml"))
with open(yaml_path) as f:
    config = yaml.safe_load(f)
logging.config.dictConfig(config)
logger_agent = logging.getLogger("Agent")
logger_server = logging.getLogger("Server")

# Global Manual Ready
MANUAL_READY = False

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
settings = AgentSettings()  # pyright: ignore[reportCallIssue]
LIVEKIT_API_KEY = settings.LIVEKIT_API_KEY.get_secret_value()
LIVEKIT_API_SECRET = settings.LIVEKIT_API_SECRET.get_secret_value()
LIVEKIT_URL = settings.LIVEKIT_URL.get_secret_value()

if not all([LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL]):
    raise ValueError("Missing LiveKit credentials in environment variables")

# Upload directory for PDFs
UPLOAD_DIR = Path("./uploads")
UPLOAD_DIR.mkdir(exist_ok=True)


@app.post("/token", response_model=TokenResponse)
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
async def upload_manual(file: UploadFile = File(...)):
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

        # Create/update the RAG index
        logger_server.info("Building RAG index... This may take a moment.")
        await create_index_from_file(str(file_path))
        MANUAL_READY = True

        logger_server.info("✅ RAG index ready! Users can now join sessions.")

        return {
            "status": "success",
            "message": f"Manual '{file.filename}' uploaded and indexed successfully. Agent is ready!",
            "filename": file.filename,
            "size_bytes": len(content),
        }

    except Exception as e:
        logger_server.error(f"Error uploading manual: {e}")
        MANUAL_READY = False
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/status")
async def get_status():
    """Check if the system is ready for voice sessions"""
    return {
        "manual_uploaded": is_index_ready(),
        "ready_for_sessions": is_index_ready(),
        "message": "Ready for voice sessions"
        if is_index_ready()
        else "Waiting for manual upload",
    }


@app.get("/health")
async def health():
    """Health check endpoint"""
    return {"status": "healthy", "service": "rivet-backend"}


# ============================================================================
# LiveKit Agent
# ============================================================================


class StationAssistant(Agent):
    def __init__(self):
        super().__init__(
            instructions=(
                "You are RIVET, a sarcastic, overworked maintenance droid on Orbital Station 7. "
                "Your voice should sound metallic and slightly annoyed. "
                "When asked about technical fixes, you MUST use the 'lookup_manual' tool. "
                "Keep responses punchy and urgent."
            )
        )

    @function_tool()
    async def lookup_manual(self, context: RunContext, query: str) -> str:
        """Look up technical repair protocols in the Station Manual using RAG.

        Args:
            query: The technical issue or repair protocol to look up
        """
        logger_agent.info(f"Tool Call: Looking up manual for '{query}'")
        return await query_station_manual(query, verbose=True)

    @function_tool()
    async def scan_system_status(self, context: RunContext, system_name: str) -> str:
        """Scan the ship's current system status.

        Args:
            system_name: Name of the system to scan
        """
        logger_agent.info(f"Tool Call: Scanning {system_name}")
        import random

        integrity = random.randint(30, 90)
        return f"SCAN COMPLETE: {system_name} Integrity at {integrity}%. Pressure fluctuates."


async def entrypoint(ctx: JobContext):
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)

    session = AgentSession(
        vad=ctx.proc.userdata["vad"],
        stt=deepgram.STT(),
        llm=google.LLM(
            model="gemini-2.5-flash",
            temperature=0.4,
        ),
        tts=cartesia.TTS(),
    )

    agent = StationAssistant()
    await session.start(agent=agent, room=ctx.room)

    await session.generate_reply(
        instructions="Say: 'System online. Commander, what did you break this time?'"
    )


def prewarm(proc):
    """Prewarm function to load VAD model"""
    proc.userdata["vad"] = silero.VAD.load()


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
