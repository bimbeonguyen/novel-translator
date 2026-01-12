/**
 * useTranslation hook
 * Manages translation task state and API interactions
 */

import { useState, useCallback, useRef, useEffect } from "react";

// =============================================================================
// TYPES
// =============================================================================

export type TaskStatus =
    | "idle"
    | "uploading"
    | "pending"
    | "processing"
    | "converting"
    | "translating"
    | "completed"
    | "error"
    | "cancelled";

export interface TranslationConfig {
    targetLanguage: string;
    modelId: string;
    apiKey: string;
    baseUrl?: string;
    generateGlossary?: boolean;
    insertMode?: "replace" | "append" | "prepend";
    chunkSize?: number;
    extractCharacters?: boolean;
}

export interface TaskOutput {
    fileType: string;
    key: string;
}

export interface TranslationState {
    taskId: string | null;
    status: TaskStatus;
    progress: number;
    error: string | null;
    logs: string[];
    outputs: TaskOutput[];
}

// =============================================================================
// HOOK
// =============================================================================

export function useTranslation() {
    const [state, setState] = useState<TranslationState>({
        taskId: null,
        status: "idle",
        progress: 0,
        error: null,
        logs: [],
        outputs: [],
    });

    const pollingRef = useRef<NodeJS.Timeout | null>(null);

    /**
     * Start polling for task status
     */
    const startPolling = useCallback((taskId: string) => {
        if (pollingRef.current) {
            clearInterval(pollingRef.current);
        }

        pollingRef.current = setInterval(async () => {
            try {
                const response = await fetch(`/api/status/${taskId}`);
                const data = await response.json();

                if (!response.ok) {
                    setState((prev) => ({
                        ...prev,
                        status: "error",
                        error: data.error || "Failed to get status",
                    }));
                    return;
                }

                setState((prev) => ({
                    ...prev,
                    status: data.status,
                    progress: data.progress || 0,
                    logs: data.logs || prev.logs,
                    outputs: data.outputs || [],
                    error: data.error || null,
                }));

                // Stop polling when task is done
                if (["completed", "error", "cancelled"].includes(data.status)) {
                    if (pollingRef.current) {
                        clearInterval(pollingRef.current);
                        pollingRef.current = null;
                    }
                }
            } catch (error) {
                console.error("Polling error:", error);
            }
        }, 2000); // Poll every 2 seconds
    }, []);

    /**
     * Stop polling
     */
    const stopPolling = useCallback(() => {
        if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
        }
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => stopPolling();
    }, [stopPolling]);

    /**
     * Start translation
     */
    const startTranslation = useCallback(
        async (file: File, config: TranslationConfig) => {
            stopPolling();

            setState({
                taskId: null,
                status: "uploading",
                progress: 0,
                error: null,
                logs: ["Uploading file..."],
                outputs: [],
            });

            try {
                const formData = new FormData();
                formData.append("file", file);
                formData.append("config", JSON.stringify(config));

                const response = await fetch("/api/translate", {
                    method: "POST",
                    body: formData,
                });

                const data = await response.json();

                if (!response.ok) {
                    setState((prev) => ({
                        ...prev,
                        status: "error",
                        error: data.message || "Upload failed",
                    }));
                    return;
                }

                setState((prev) => ({
                    ...prev,
                    taskId: data.taskId,
                    status: "pending",
                    logs: [...prev.logs, `Task created: ${data.taskId}`],
                }));

                // Start polling
                startPolling(data.taskId);
            } catch (error) {
                setState((prev) => ({
                    ...prev,
                    status: "error",
                    error: `Upload error: ${error}`,
                }));
            }
        },
        [startPolling, stopPolling]
    );

    /**
     * Cancel translation
     */
    const cancelTranslation = useCallback(async () => {
        if (!state.taskId) return;

        try {
            const response = await fetch(`/api/cancel/${state.taskId}`, {
                method: "POST",
            });

            const data = await response.json();

            if (response.ok) {
                stopPolling();
                setState((prev) => ({
                    ...prev,
                    status: "cancelled",
                    logs: [...prev.logs, "Task cancelled"],
                }));
            } else {
                setState((prev) => ({
                    ...prev,
                    error: data.error || "Failed to cancel",
                }));
            }
        } catch (error) {
            console.error("Cancel error:", error);
        }
    }, [state.taskId, stopPolling]);

    /**
     * Get download URL
     */
    const getDownloadUrl = useCallback(
        async (fileType: string): Promise<string | null> => {
            if (!state.taskId) return null;

            try {
                const response = await fetch(`/api/download/${state.taskId}/${fileType}`);
                const data = await response.json();

                if (response.ok) {
                    return data.url;
                }
            } catch (error) {
                console.error("Download error:", error);
            }

            return null;
        },
        [state.taskId]
    );

    /**
     * Reset state
     */
    const reset = useCallback(() => {
        stopPolling();
        setState({
            taskId: null,
            status: "idle",
            progress: 0,
            error: null,
            logs: [],
            outputs: [],
        });
    }, [stopPolling]);

    return {
        ...state,
        isLoading: ["uploading", "pending", "processing", "converting", "translating"].includes(state.status),
        startTranslation,
        cancelTranslation,
        getDownloadUrl,
        reset,
    };
}
