from pydantic import BaseModel


class CarNameRequest(BaseModel):
    carName: str


class TokenRequest(BaseModel):
    roomName: str
    participantName: str


class TokenResponse(BaseModel):
    token: str
    url: str
    identity: str
    roomName: str
