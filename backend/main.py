    import os
    from fastapi import FastAPI, HTTPException
    from fastapi.middleware.cors import CORSMiddleware
    from pydantic import BaseModel
    from livekit import api
    from dotenv import load_dotenv
    import secrets

    load_dotenv()

    app = FastAPI(title="RIVET Token Server", version="1.0.0")

    # Configure CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000"],  # Next.js default port
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Get LiveKit credentials from environment
    LIVEKIT_API_KEY = os.getenv('LIVEKIT_API_KEY')
    LIVEKIT_API_SECRET = os.getenv('LIVEKIT_API_SECRET')
    LIVEKIT_URL = os.getenv('LIVEKIT_URL')

    if not all([LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL]):
        raise ValueError("Missing LiveKit credentials in environment variables")


    class TokenRequest(BaseModel):
        roomName: str
        participantName: str


    class TokenResponse(BaseModel):
        token: str
        url: str
        identity: str
        roomName: str


    @app.post("/token", response_model=TokenResponse)
    async def generate_token(request: TokenRequest):
        """
        Generate a LiveKit access token for a participant.
        """
        try:
            # Generate a unique identity for this participant
            identity = f"{request.participantName}-{secrets.token_hex(4)}"

            # Create access token
            token = api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET) \
                .with_identity(identity) \
                .with_name(request.participantName) \
                .with_grants(api.VideoGrants(
                    room_join=True,
                    room=request.roomName,
                    can_publish=True,
                    can_subscribe=True,
                ))

            jwt_token = token.to_jwt()

            return TokenResponse(
                token=jwt_token,
                url=LIVEKIT_URL,
                identity=identity,
                roomName=request.roomName
            )

        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))


    @app.get("/health")
    async def health():
        """Health check endpoint"""
        return {"status": "healthy"}


    if __name__ == "__main__":
        import uvicorn
        port = int(os.getenv('PORT', 8000))
        uvicorn.run(app, host="0.0.0.0", port=port)
