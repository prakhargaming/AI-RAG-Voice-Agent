"use client";

import React, { useState, useCallback, useEffect } from "react";
import {
    LiveKitRoom,
    useVoiceAssistant,
    useConnectionState,
    BarVisualizer,
    RoomAudioRenderer,
} from "@livekit/components-react";
import "@livekit/components-styles";
import Logo from "./components/Logo";

function AgentInterface() {
    const { state, audioTrack, agentTranscriptions } = useVoiceAssistant();
    const connectionState = useConnectionState();

    const getStateColor = () => {
        switch (state) {
            case "listening":
                return "#FFFFFF";
            case "thinking":
                return "#AAAAAA";
            case "speaking":
                return "#FFFFFF";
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
        <div className="flex flex-col items-center justify-center min-h-screen bg-black p-8">
            <div className="max-w-2xl w-full">
                {/* Logo */}
                <Logo subtitle="AI Powered Car Mechanic" />

                {/* Visualizer Card */}
                <div className="bg-black border border-white p-8 mb-4">
                    {/* Connection Status */}
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-2">
                            <div
                                className={`w-3 h-3 ${
                                    connectionState === "connected"
                                        ? "bg-white animate-pulse"
                                        : "bg-gray-600"
                                }`}
                            />
                            <span className="text-gray-300 text-sm">
                                {connectionState === "connected"
                                    ? "CONNECTED"
                                    : "DISCONNECTED"}
                            </span>
                        </div>
                        <div
                            className="text-sm font-bold px-3 py-1"
                            style={{
                                color: getStateColor(),
                                border: `1px solid ${getStateColor()}`,
                            }}
                        >
                            {getStateText()}
                        </div>
                    </div>

                    {/* Audio Visualizer */}
                    <div className="h-64 flex items-center justify-center bg-black border border-gray-700">
                        {audioTrack ? (
                            <BarVisualizer
                                state={state}
                                barCount={32}
                                trackRef={audioTrack}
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
                        <p className="text-gray-400 text-sm">
                            {state === "listening" &&
                                "Speak now - the assistant is listening..."}
                            {state === "thinking" &&
                                "The assistant is processing..."}
                            {state === "speaking" &&
                                "Receiving transmission from the assistant..."}
                            {state === "initializing" &&
                                "Establishing connection to systems..."}
                        </p>
                    </div>
                </div>

                {/* Live Transcript */}
                <div className="bg-black border border-gray-700/50 p-4 mb-4">
                    <h3 className="text-white text-xs mb-2 flex items-center gap-2">
                        LIVE TRANSCRIPT
                    </h3>
                    <div className="h-48 overflow-y-auto space-y-2 pr-2 text-sm">
                        {/* 2. Update render loop for agentTranscriptions */}
                        {agentTranscriptions &&
                        agentTranscriptions.length > 0 ? (
                            agentTranscriptions.map((segment) => (
                                <div key={segment.id}>
                                    <span className="font-bold text-gray-400">
                                        Shulk:
                                    </span>{" "}
                                    <span className="text-gray-300">
                                        {segment.text}
                                    </span>
                                </div>
                            ))
                        ) : (
                            <div className="text-gray-500 flex items-center justify-center h-full">
                                <p>Transcript will appear here...</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Instructions */}
                <div className="bg-black border border-gray-700/50 p-4">
                    <h3 className="text-white text-xs mb-2 flex items-center gap-2">
                        SYSTEM INFO
                    </h3>
                    <ul className="text-gray-400 text-xs space-y-1">
                        <li>
                            • Ask Shulk about any topic related to the car
                            manual you uploaded!
                        </li>
                        <li>
                            • You can also ask him about other car and he will
                            search the web for you.
                        </li>
                    </ul>
                </div>
            </div>

            {/* Audio Renderer - Required for audio playback */}
            <RoomAudioRenderer />
        </div>
    );
}

function ManualUpload({ onUploadComplete }: { onUploadComplete: () => void }) {
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState("");
    const [error, setError] = useState("");

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            const validTypes = ["application/pdf", "text/plain"];
            if (!validTypes.includes(selectedFile.type)) {
                setError("Invalid file type. Please upload a PDF or TXT file.");
                setFile(null);
                return;
            }
            setFile(selectedFile);
            setError("");
        }
    };

    const handleUpload = async () => {
        if (!file) {
            setError("Please select a file first");
            return;
        }

        setIsUploading(true);
        setUploadProgress("Uploading document...");
        setError("");

        try {
            const formData = new FormData();
            formData.append("file", file);

            const response = await fetch(`/api/upload-manual`, {
                method: "POST",
                body: formData,
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || "Upload failed");
            }

            const data = await response.json();

            // Check if document was cached
            if (data.cached) {
                setUploadProgress(
                    "✓ Document already indexed - loaded from cache!",
                );
            } else {
                setUploadProgress("Building index... This may take a moment.");
                await new Promise((resolve) => setTimeout(resolve, 1000));
                setUploadProgress("✓ Document indexed successfully!");
            }

            setTimeout(() => {
                onUploadComplete();
            }, 1500);
        } catch (err: any) {
            setError(err.message || "Upload failed");
            setIsUploading(false);
            setUploadProgress("");
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-black p-8">
            <div className="max-w-md w-full">
                {/* Logo */}
                <Logo subtitle="AI Powered Car Mechanic" />

                {/* Upload Form */}
                <div className="bg-black border border-white p-8">
                    <h2 className="text-white text-lg font-bold mb-2 text-left">
                        Upload Manual
                    </h2>
                    <p className="text-gray-400 text-sm text-left mb-6">
                        Welcome to you AI-powered car mechanic! Please upload a
                        car manual here. The agent will reference this manual
                        during conversation.
                    </p>
                    <div className="h-3" />
                    <div className="space-y-4">
                        {/* File Input */}
                        <div>
                            <label className="block text-gray-400 text-sm mb-2">
                                DOCUMENT FILE (PDF or TXT)
                            </label>
                            <div className="relative">
                                <input
                                    type="file"
                                    accept=".pdf,.txt"
                                    onChange={handleFileChange}
                                    disabled={isUploading}
                                    className="w-full bg-black border border-gray-600 px-4 py-3 text-white focus:border-white focus:outline-none transition file:mr-4 file:py-2 file:px-4 file:border-0 file:text-sm file:bg-white file:text-black hover:file:bg-gray-300 disabled:opacity-50"
                                />
                            </div>
                            {file && (
                                <p className="text-white text-xs mt-2">
                                    Selected: {file.name} (
                                    {(file.size / 1024).toFixed(2)} KB)
                                </p>
                            )}
                        </div>

                        {/* Upload Progress */}
                        {uploadProgress && (
                            <div className="bg-gray-900/30 border border-white p-3">
                                <p className="text-white text-sm text-center">
                                    {uploadProgress}
                                </p>
                            </div>
                        )}

                        {/* Error Display */}
                        {error && (
                            <div className="bg-red-900/30 border border-red-500 p-3">
                                <p className="text-red-400 text-sm">
                                    ⚠️ {error}
                                </p>
                            </div>
                        )}

                        {/* Upload Button */}
                        <button
                            onClick={handleUpload}
                            disabled={!file || isUploading}
                            className="w-full bg-white hover:bg-gray-300 disabled:bg-gray-600 text-black font-bold py-3 px-6 transition transform hover:scale-105 active:scale-95 disabled:transform-none"
                        >
                            {isUploading
                                ? "UPLOADING..."
                                : "UPLOAD & INDEX DOCUMENT"}
                        </button>
                    </div>
                </div>

                {/* Info Box */}
                <div className="mt-6 bg-black border border-gray-700/50 p-4">
                    <h3 className="text-white text-xs mb-2 flex items-center gap-2">
                        SYSTEM INFO
                    </h3>
                    <ul className="text-gray-400 text-xs space-y-1">
                        <li>
                            • Document must be uploaded before voice sessions
                        </li>
                        <li>• Supports PDF and TXT formats</li>
                        <li>• Previously indexed documents load instantly</li>
                        <li>• New documents may take 10-30 seconds to index</li>
                    </ul>
                </div>
            </div>
        </div>
    );
}

function ConnectionForm({
    onConnect,
}: {
    onConnect: (token: string, serverUrl: string) => void;
}) {
    const [carName, setCarName] = useState("");
    const [isConnecting, setIsConnecting] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError("");
        setIsConnecting(true);

        try {
            // Set car name
            const carResponse = await fetch(`/api/car`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ carName }),
            });

            if (!carResponse.ok) {
                const errorData = await carResponse.json();
                throw new Error(errorData.detail || "Failed to set car name");
            }

            // Get LiveKit token
            const response = await fetch(`/api/token`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    roomName: "assistant-room",
                    participantName: "User",
                }),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(
                    errorData.detail ||
                        `Failed to get token: ${response.statusText}`,
                );
            }

            const data = await response.json();
            onConnect(data.token, data.url);
        } catch (err: any) {
            setError(err.message || "Connection failed");
            setIsConnecting(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-black p-8">
            <div className="max-w-md w-full">
                <Logo subtitle="AI Powered Car Mechanic" />

                {/* Connection Form */}
                <div className="bg-black border border-white p-8">
                    <h2 className="text-white text-lg font-bold mb-2 text-left">
                        Establish Connection
                    </h2>
                    <p className="text-gray-400 text-sm text-left mb-6">
                        Please enter the name of your vehicle to help the agent.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="block text-gray-400 text-sm mb-2">
                                CAR NAME
                            </label>
                            <input
                                type="text"
                                value={carName}
                                onChange={(e) => setCarName(e.target.value)}
                                className="w-full bg-black border border-gray-600 px-4 py-3 text-white focus:border-white focus:outline-none transition"
                                placeholder="e.g. Honda Civic 2023"
                                required
                            />
                        </div>

                        {error && (
                            <div className="bg-red-900/30 border border-red-500 p-3">
                                <p className="text-red-400 text-sm">
                                    ⚠️ {error}
                                </p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={isConnecting || !carName}
                            className="w-full bg-white hover:bg-gray-300 disabled:bg-gray-600 text-black font-bold py-3 px-6 transition transform hover:scale-105 active:scale-95"
                        >
                            {isConnecting ? "CONNECTING..." : "INITIATE LINK"}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}

export default function App() {
    const [connectionInfo, setConnectionInfo] = useState<{
        token: string;
        serverUrl: string;
    } | null>(null);
    const [isManualUploaded, setIsManualUploaded] = useState(false);
    const [isCheckingStatus, setIsCheckingStatus] = useState(true);
    const [backendConnectionFailed, setBackendConnectionFailed] =
        useState(false);

    useEffect(() => {
        const checkStatus = async () => {
            console.log(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/status`);
            try {
                const response = await fetch(`/api/status`);
                if (response.ok) {
                    // Always start with manual upload screen on frontend reload
                    // User flow requires document upload every session
                    setIsManualUploaded(false);
                } else {
                    setBackendConnectionFailed(true);
                }
            } catch (err: any) {
                console.error("Failed to check status:", err);
                setBackendConnectionFailed(true);
            } finally {
                setIsCheckingStatus(false);
            }
        };

        checkStatus();
    }, []);

    const handleConnect = useCallback((token: string, serverUrl: string) => {
        setConnectionInfo({ token, serverUrl });
    }, []);

    const handleDisconnect = useCallback(() => {
        setConnectionInfo(null);
    }, []);

    const handleUploadComplete = useCallback(() => {
        setIsManualUploaded(true);
    }, []);

    if (isCheckingStatus) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-black">
                <div className="text-center">
                    <div className="text-6xl font-bold text-white mb-4 animate-pulse">
                        prakhar-agent
                    </div>
                    <p className="text-gray-400 text-sm">
                        Establishing Connection...
                    </p>
                </div>
            </div>
        );
    }

    if (backendConnectionFailed) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-black">
                <div className="text-center">
                    <h1 className="text-2xl font-bold text-white mb-4">
                        Connection to Backend Failed
                    </h1>
                    <p className="text-gray-400">
                        Please make sure the backend server is running.
                    </p>
                </div>
            </div>
        );
    }

    // Always show upload screen first
    if (!isManualUploaded) {
        return <ManualUpload onUploadComplete={handleUploadComplete} />;
    }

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
