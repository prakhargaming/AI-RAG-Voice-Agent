import logging
from dotenv import load_dotenv

from livekit.agents import (
    AutoSubscribe,
    JobContext,
    WorkerOptions,
    cli,
    llm,
    AgentSession,
    Agent,
    function_tool,
    RunContext,
)
from livekit.plugins import deepgram, google, silero, cartesia

from rag import query_station_manual

load_dotenv()
logger = logging.getLogger("rivet-agent")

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
        logger.info(f"Tool Call: Looking up manual for '{query}'")
        return await query_station_manual(query, verbose=True)

    @function_tool()
    async def scan_system_status(self, context: RunContext, system_name: str) -> str:
        """Scan the ship's current system status.
        
        Args:
            system_name: Name of the system to scan
        """
        logger.info(f"Tool Call: Scanning {system_name}")
        import random
        integrity = random.randint(30, 90)
        return f"SCAN COMPLETE: {system_name} Integrity at {integrity}%. Pressure fluctuates."

async def entrypoint(ctx: JobContext):
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)

    # Create the agent session using Cartesia TTS (free via LiveKit Inference - no API key needed)
    session = AgentSession(
        vad=ctx.proc.userdata["vad"],
        stt=deepgram.STT(),
        llm=google.LLM(
            model="gemini-2.5-flash",
            temperature=0.4,
        ),
        tts=cartesia.TTS(),  # Uses LiveKit Inference by default - no API key needed!
    )

    # Start the session with the agent
    agent = StationAssistant()
    await session.start(agent=agent, room=ctx.room)
    
    # Generate the initial greeting
    await session.generate_reply(
        instructions="Say: 'System online. Commander, what did you break this time?'"
    )

def prewarm(proc):
    """Prewarm function to load VAD model"""
    proc.userdata["vad"] = silero.VAD.load()

if __name__ == "__main__":
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            prewarm_fnc=prewarm
        ),
    )