"use client";

import React, { useState, useCallback } from "react";
import {
    LiveKitRoom,
    useVoiceAssistant,
    BarVisualizer,
    RoomAudioRenderer,
    useConnectionState,
} from "@livekit/components-react";
import "@livekit/components-styles";

// Backend API URL - update this to match your FastAPI server
const API_URL = "http://localhost:8000";

function AgentInterface() {
    const { state, audioTrack } = useVoiceAssistant();
    const connectionState = useConnectionState();

    const getStateColor = () => {
        switch (state) {
            case "listening":
                return "#00ff88";
            case "thinking":
                return "#ffaa00";
            case "speaking":
                return "#00aaff";
            default:
                return "#666666";
        }
    };

    const getStateText = () => {
        switch (state) {
            case "listening":
                return "LISTENING";
            case "thinking":
                return "PROCESSING";
            case "speaking":
                return "TRANSMITTING";
            default:
                return "INITIALIZING";
        }
    };

    return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-gray-900 via-blue-900 to-gray-900 p-8">
            <div className="max-w-2xl w-full">
                {/* Header */}
                <div className="text-center mb-8">
                    <h1 className="text-6xl font-bold text-cyan-400 mb-2 font-mono tracking-wider">
                        RIVET
                    </h1>
                    <p className="text-gray-400 text-sm tracking-wide">
                        ORBITAL STATION 7 • MAINTENANCE DROID INTERFACE
                    </p>
                </div>

                {/* Visualizer Card */}
                <div className="bg-gray-800/50 backdrop-blur-sm rounded-lg border border-cyan-500/30 p-8 mb-4">
                    {/* Connection Status */}
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-2">
                            <div
                                className={`w-3 h-3 rounded-full ${
                                    connectionState === "connected"
                                        ? "bg-green-400 animate-pulse"
                                        : "bg-red-400"
                                }`}
                            />
                            <span className="text-gray-300 text-sm font-mono">
                                {connectionState === "connected"
                                    ? "CONNECTED"
                                    : "DISCONNECTED"}
                            </span>
                        </div>
                        <div
                            className="text-sm font-mono font-bold px-3 py-1 rounded"
                            style={{
                                backgroundColor: getStateColor() + "20",
                                color: getStateColor(),
                                border: `1px solid ${getStateColor()}`,
                            }}
                        >
                            {getStateText()}
                        </div>
                    </div>

                    {/* Audio Visualizer */}
                    <div className="h-64 flex items-center justify-center bg-gray-900/50 rounded-lg border border-gray-700">
                        {audioTrack ? (
                            <BarVisualizer
                                state={state}
                                barCount={32}
                                trackRef={audioTrack}
                                options={{
                                    barWidth: 4,
                                    barSpacing: 4,
                                    minHeight: 8,
                                    maxHeight: 200,
                                }}
                            />
                        ) : (
                            <div className="text-gray-500 text-center">
                                <div className="text-4xl mb-2">🎙️</div>
                                <p className="text-sm">
                                    Awaiting audio connection...
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Status Text */}
                    <div className="mt-6 text-center">
                        <p className="text-gray-400 text-sm font-mono">
                            {state === "listening" &&
                                "Speak now - RIVET is listening..."}
                            {state === "thinking" &&
                                "RIVET is accessing the Station Manual..."}
                            {state === "speaking" &&
                                "Receiving transmission from RIVET..."}
                            {state === "initializing" &&
                                "Establishing connection to maintenance systems..."}
                        </p>
                    </div>
                </div>

                {/* Instructions */}
                <div className="bg-gray-800/30 backdrop-blur-sm rounded-lg border border-gray-700/50 p-6">
                    <h3 className="text-cyan-400 font-mono text-sm mb-3 flex items-center gap-2">
                        <span className="text-lg">⚠️</span>
                        SYSTEM INSTRUCTIONS
                    </h3>
                    <ul className="text-gray-400 text-sm space-y-2">
                        <li className="flex items-start gap-2">
                            <span className="text-cyan-500 mt-1">▸</span>
                            <span>
                                Ask RIVET about ship repairs or technical
                                protocols
                            </span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-cyan-500 mt-1">▸</span>
                            <span>
                                Request system status scans (e.g., "scan life
                                support")
                            </span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-cyan-500 mt-1">▸</span>
                            <span>
                                Microphone permission required - check browser
                                settings
                            </span>
                        </li>
                    </ul>
                </div>
            </div>

            {/* Audio Renderer - Required for audio playback */}
            <RoomAudioRenderer />
        </div>
    );
}

function ConnectionForm({ onConnect }) {
    const [roomName, setRoomName] = useState("station-7");
    const [participantName, setParticipantName] = useState("Commander");
    const [isConnecting, setIsConnecting] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setIsConnecting(true);

        try {
            const response = await fetch(`${API_URL}/token`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    roomName,
                    participantName,
                }),
            });

            if (!response.ok) {
                throw new Error(`Failed to get token: ${response.statusText}`);
            }

            const data = await response.json();
            onConnect(data.token, data.url);
        } catch (err) {
            setError(err.message || "Connection failed");
            setIsConnecting(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-gradient-to-b from-gray-900 via-blue-900 to-gray-900 p-8">
            <div className="max-w-md w-full">
                {/* Logo */}
                <div className="text-center mb-8">
                    <h1 className="text-6xl font-bold text-cyan-400 mb-2 font-mono tracking-wider">
                        RIVET
                    </h1>
                    <p className="text-gray-400 text-sm tracking-wide mb-4">
                        ORBITAL STATION 7 • MAINTENANCE DROID
                    </p>
                    <div className="h-1 w-32 bg-gradient-to-r from-transparent via-cyan-500 to-transparent mx-auto" />
                </div>

                {/* Connection Form */}
                <div className="bg-gray-800/50 backdrop-blur-sm rounded-lg border border-cyan-500/30 p-8">
                    <h2 className="text-cyan-400 font-mono text-lg mb-6 text-center">
                        ESTABLISH CONNECTION
                    </h2>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-gray-400 text-sm font-mono mb-2">
                                STATION ID
                            </label>
                            <input
                                type="text"
                                value={roomName}
                                onChange={(e) => setRoomName(e.target.value)}
                                className="w-full bg-gray-900/50 border border-gray-600 rounded px-4 py-3 text-white font-mono focus:border-cyan-500 focus:outline-none transition"
                                placeholder="station-7"
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-gray-400 text-sm font-mono mb-2">
                                OPERATOR NAME
                            </label>
                            <input
                                type="text"
                                value={participantName}
                                onChange={(e) =>
                                    setParticipantName(e.target.value)
                                }
                                className="w-full bg-gray-900/50 border border-gray-600 rounded px-4 py-3 text-white font-mono focus:border-cyan-500 focus:outline-none transition"
                                placeholder="Commander"
                                required
                            />
                        </div>

                        {error && (
                            <div className="bg-red-900/30 border border-red-500 rounded p-3">
                                <p className="text-red-400 text-sm font-mono">
                                    ⚠️ {error}
                                </p>
                            </div>
                        )}

                        <button
                            onClick={handleSubmit}
                            disabled={isConnecting}
                            className="w-full bg-cyan-600 hover:bg-cyan-500 disabled:bg-gray-600 text-white font-mono font-bold py-3 px-6 rounded transition transform hover:scale-105 active:scale-95"
                        >
                            {isConnecting ? "CONNECTING..." : "INITIATE LINK"}
                        </button>
                    </div>
                </div>

                {/* Footer Note */}
                <div className="mt-6 text-center">
                    <p className="text-gray-500 text-xs font-mono">
                        Ensure FastAPI backend is running on {API_URL}
                    </p>
                </div>
            </div>
        </div>
    );
}

export default function App() {
    const [connectionInfo, setConnectionInfo] = useState(null);

    const handleConnect = useCallback((token, serverUrl) => {
        setConnectionInfo({ token, serverUrl });
    }, []);

    const handleDisconnect = useCallback(() => {
        setConnectionInfo(null);
    }, []);

    if (!connectionInfo) {
        return <ConnectionForm onConnect={handleConnect} />;
    }

    return (
        <LiveKitRoom
            token={connectionInfo.token}
            serverUrl={connectionInfo.serverUrl}
            connect={true}
            audio={true}
            video={false}
            onDisconnected={handleDisconnect}
        >
            <AgentInterface />
        </LiveKitRoom>
    );
}
