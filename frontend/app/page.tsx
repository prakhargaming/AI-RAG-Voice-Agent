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
    const { state, audioTrack } = useVoiceAssistant();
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
                {/* Header */}
                <div className="text-center mb-8">
                    <h1 className="text-6xl font-bold text-white mb-2 tracking-wider">
                        BLUEJAY
                    </h1>
                    <p className="text-gray-400 text-sm tracking-wide">
                        AI ASSISTANT INTERFACE
                    </p>
                </div>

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

                {/* Instructions */}
                <div className="bg-black border border-gray-700/50 p-6">
                    <h3 className="text-white text-sm mb-3 flex items-center gap-2">
                        <span className="text-lg">⚠️</span>
                        SYSTEM INSTRUCTIONS
                    </h3>
                    <ul className="text-gray-400 text-sm space-y-2">
                        <li className="flex items-start gap-2">
                            <span className="text-white mt-1">▸</span>
                            <span>Ask the assistant about any topic</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-white mt-1">▸</span>
                            <span>
                                Request a status scan (e.g., `&quotscan the
                                system`&quot)
                            </span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-white mt-1">▸</span>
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

function ManualUpload({ onUploadComplete }) {
    const [file, setFile] = useState(null);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState("");
    const [error, setError] = useState("");

    const handleFileChange = (e) => {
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

            const response = await fetch(
                `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/upload-manual`,
                {
                    method: "POST",
                    body: formData,
                },
            );

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || "Upload failed");
            }

            const data = await response.json();
            setUploadProgress("Building index... This may take a moment.");

            await new Promise((resolve) => setTimeout(resolve, 1000));

            setUploadProgress("✓ Document indexed successfully!");
            setTimeout(() => {
                onUploadComplete();
            }, 1500);
        } catch (err) {
            setError(err.message || "Upload failed");
            setIsUploading(false);
            setUploadProgress("");
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-black p-8">
            <div className="max-w-md w-full">
                {/* Logo */}
                <Logo subtitle="Your AI Powered Car Mechanic" />

                {/* Upload Form */}
                <div className="bg-black border border-white p-8">
                    <h2 className="text-white text-lg font-bold mb-2 text-left">
                        UPLOAD DOCUMENT
                    </h2>
                    <p className="text-gray-400 text-sm text-left mb-6">
                        Required before establishing connection. This document
                        serves as the RAG database for the agent.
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
                        <span>ℹ️</span>
                        SYSTEM INFO
                    </h3>
                    <ul className="text-gray-400 text-xs space-y-1">
                        <li>
                            • Document must be uploaded before voice sessions
                        </li>
                        <li>• Supports PDF and TXT formats</li>
                        <li>• Indexing may take 10-30 seconds</li>
                    </ul>
                </div>
            </div>
        </div>
    );
}

function ConnectionForm({ onConnect }) {
    const [carName, setCarName] = useState("");
    const [isConnecting, setIsConnecting] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setIsConnecting(true);

        try {
            // Set car name
            const carResponse = await fetch(
                `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/car`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ carName }),
                },
            );

            if (!carResponse.ok) {
                const errorData = await carResponse.json();
                throw new Error(errorData.detail || "Failed to set car name");
            }

            // Get LiveKit token
            const response = await fetch(
                `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/token`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        roomName: "assistant-room",
                        participantName: "User",
                    }),
                },
            );

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(
                    errorData.detail ||
                        `Failed to get token: ${response.statusText}`,
                );
            }

            const data = await response.json();
            onConnect(data.token, data.url);
        } catch (err) {
            setError(err.message || "Connection failed");
            setIsConnecting(false);
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-black p-8">
            <div className="max-w-md w-full">
                {/* Logo */}
                <div className="text-center mb-8">
                    <h1 className="text-6xl font-bold text-white mb-2 tracking-wider">
                        BLUEJAY
                    </h1>
                    <p className="text-gray-400 text-sm tracking-wide mb-4">
                        AI ASSISTANT
                    </p>
                </div>

                {/* Connection Form */}
                <div className="bg-black border border-white p-8">
                    <h2 className="text-white text-lg mb-6 text-center">
                        ESTABLISH CONNECTION
                    </h2>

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

                {/* Footer Note */}
                <div className="mt-6 text-center">
                    <p className="text-gray-500 text-xs">
                        Ensure FastAPI backend is running on{" "}
                        {process.env.NEXT_PUBLIC_BACKEND_API_URL}
                    </p>
                </div>
            </div>
        </div>
    );
}

export default function App() {
    const [connectionInfo, setConnectionInfo] = useState(null);
    const [isManualUploaded, setIsManualUploaded] = useState(false);
    const [isCheckingStatus, setIsCheckingStatus] = useState(true);
    const [backendConnectionFailed, setBackendConnectionFailed] =
        useState(false);

    useEffect(() => {
        const checkStatus = async () => {
            console.log(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/status`);
            try {
                const response = await fetch(
                    `${process.env.NEXT_PUBLIC_BACKEND_API_URL}/status`,
                );
                if (response.ok) {
                    const data = await response.json();
                    setIsManualUploaded(data.manual_uploaded);
                } else {
                    setBackendConnectionFailed(true);
                }
            } catch (err) {
                console.error("Failed to check status:", err);
                setBackendConnectionFailed(true);
            } finally {
                setIsCheckingStatus(false);
            }
        };

        checkStatus();
    }, []);

    const handleConnect = useCallback((token, serverUrl) => {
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
                        BLUEJAY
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
