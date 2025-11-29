#!/bin/bash

# Exit on error
set -e

echo "🚀 Starting RIVET Backend Services..."

# Start the FastAPI server in the background
echo "📡 Starting FastAPI server..."
uv run python main.py &
FASTAPI_PID=$!

# Wait a moment for FastAPI to start
sleep 3

# Start the LiveKit agent
echo "Starting LiveKit Agent..."
uv run python main.py --agent &
AGENT_PID=$!

# Function to handle shutdown
cleanup() {
    echo "🛑 Shutting down services..."
    kill $FASTAPI_PID $AGENT_PID 2>/dev/null || true
    exit 0
}

# Trap signals for graceful shutdown
trap cleanup SIGTERM SIGINT

# Wait for both processes
wait $FASTAPI_PID $AGENT_PID
