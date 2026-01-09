"use client";

import { useState, useCallback, useRef } from "react";

export interface StreamingMessage {
    type: "status" | "result" | "error";
    timestamp?: string;
    message?: string;
    data?: any;
}

export interface UseStreamingPlanOptions {
    onStatus?: (message: string, timestamp: string) => void;
    onResult?: (data: any) => void;
    onError?: (message: string) => void;
}

export interface UseStreamingPlanReturn {
    isStreaming: boolean;
    messages: StreamingMessage[];
    result: any | null;
    error: string | null;
    startStream: (payload: {
        target_url: string;
        previous_plan?: string;
        user_feedback?: string;
    }) => Promise<void>;
    reset: () => void;
}

/**
 * Hook for consuming SSE stream from /api/generate-plan-stream
 * 
 * Usage:
 * ```tsx
 * const { isStreaming, messages, result, startStream } = useStreamingPlan({
 *   onStatus: (msg) => console.log("Status:", msg),
 *   onResult: (data) => console.log("Result:", data),
 * });
 * 
 * // Start streaming
 * await startStream({ target_url: "http://localhost:3002" });
 * ```
 */
export function useStreamingPlan(options?: UseStreamingPlanOptions): UseStreamingPlanReturn {
    const [isStreaming, setIsStreaming] = useState(false);
    const [messages, setMessages] = useState<StreamingMessage[]>([]);
    const [result, setResult] = useState<any | null>(null);
    const [error, setError] = useState<string | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    const reset = useCallback(() => {
        setMessages([]);
        setResult(null);
        setError(null);
    }, []);

    const startStream = useCallback(async (payload: {
        target_url: string;
        previous_plan?: string;
        user_feedback?: string;
    }) => {
        // Reset state
        reset();
        setIsStreaming(true);

        // Create abort controller for cancellation
        abortControllerRef.current = new AbortController();

        try {
            const response = await fetch("/api/generate-plan-stream", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
                signal: abortControllerRef.current.signal,
            });

            if (!response.ok) {
                throw new Error(`HTTP error: ${response.status}`);
            }

            if (!response.body) {
                throw new Error("No response body");
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();

                if (done) {
                    break;
                }

                buffer += decoder.decode(value, { stream: true });

                // Parse SSE events (format: "data: {...}\n\n")
                const lines = buffer.split("\n\n");
                buffer = lines.pop() || ""; // Keep incomplete chunk

                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;

                    try {
                        const jsonStr = line.slice(6); // Remove "data: " prefix
                        const msg: StreamingMessage = JSON.parse(jsonStr);

                        setMessages((prev) => [...prev, msg]);

                        if (msg.type === "status" && options?.onStatus) {
                            options.onStatus(msg.message || "", msg.timestamp || "");
                        } else if (msg.type === "result") {
                            setResult(msg.data);
                            if (options?.onResult) {
                                options.onResult(msg.data);
                            }
                        } else if (msg.type === "error") {
                            setError(msg.message || "Unknown error");
                            if (options?.onError) {
                                options.onError(msg.message || "Unknown error");
                            }
                        }
                    } catch (e) {
                        console.warn("Failed to parse SSE message:", line, e);
                    }
                }
            }
        } catch (e: any) {
            if (e.name === "AbortError") {
                console.log("Stream aborted");
            } else {
                const errorMsg = e.message || "Stream failed";
                setError(errorMsg);
                if (options?.onError) {
                    options.onError(errorMsg);
                }
            }
        } finally {
            setIsStreaming(false);
            abortControllerRef.current = null;
        }
    }, [options, reset]);

    return {
        isStreaming,
        messages,
        result,
        error,
        startStream,
        reset,
    };
}
