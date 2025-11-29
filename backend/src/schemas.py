from pydantic import BaseModel


class TokenRequest(BaseModel):
    roomName: str
    participantName: str


class TokenResponse(BaseModel):
    token: str
    url: str
    identity: str
    roomName: str
