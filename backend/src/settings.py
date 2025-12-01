import os

from pydantic import SecretStr
from pydantic_settings import BaseSettings

BASE_DIR = os.path.dirname(__file__)


class AgentSettings(BaseSettings):
    LIVEKIT_URL: SecretStr
    LIVEKIT_API_KEY: SecretStr
    LIVEKIT_API_SECRET: SecretStr

    GOOGLE_API_KEY: SecretStr

    DEEPGRAM_API_KEY: SecretStr

    CARTESIA_API_KEY: SecretStr

    BRAVE_API_KEY: SecretStr

    PRAKHAR_API_SECRET: SecretStr
    PRAKHAR_API_NAME: str

    PORT: int

    class Config:
        env_file = os.path.abspath(os.path.join(BASE_DIR, "..", ".env"))
