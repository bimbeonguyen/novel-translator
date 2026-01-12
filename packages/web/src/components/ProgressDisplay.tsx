"use client";

import { TaskStatus } from "@/hooks/useTranslation";

interface ProgressDisplayProps {
    status: TaskStatus;
    progress: number;
    logs: string[];
    error: string | null;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
    idle: "Ready",
    uploading: "Uploading...",
    pending: "Pending...",
    processing: "Processing...",
    converting: "Converting document...",
    translating: "Translating...",
    completed: "Completed!",
    error: "Error",
    cancelled: "Cancelled",
};

const STATUS_COLORS: Record<TaskStatus, string> = {
    idle: "text-slate-400",
    uploading: "text-blue-400",
    pending: "text-yellow-400",
    processing: "text-blue-400",
    converting: "text-purple-400",
    translating: "text-green-400",
    completed: "text-green-500",
    error: "text-red-500",
    cancelled: "text-orange-400",
};

export function ProgressDisplay({ status, progress, logs, error }: ProgressDisplayProps) {
    const isActive = ["uploading", "pending", "processing", "converting", "translating"].includes(status);

    return (
        <div className="space-y-4">
            {/* Status Header */}
            <div className="flex items-center justify-between">
                <span className={`font-medium ${STATUS_COLORS[status]}`}>
                    {STATUS_LABELS[status]}
                </span>
                {isActive && (
                    <span className="text-slate-400">{progress}%</span>
                )}
            </div>

            {/* Progress Bar */}
            {isActive && (
                <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div
                        className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-300"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            )}

            {/* Error Display */}
            {error && (
                <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 text-red-400 text-sm">
                    {error}
                </div>
            )}

            {/* Log Display */}
            {logs.length > 0 && (
                <div className="bg-slate-800/50 rounded-lg p-3 h-48 overflow-y-auto font-mono text-xs space-y-1">
                    {logs.map((log, idx) => (
                        <p key={idx} className="text-slate-400">
                            <span className="text-slate-600">[{new Date().toLocaleTimeString()}]</span> {log}
                        </p>
                    ))}
                </div>
            )}

            {/* Completed State */}
            {status === "completed" && (
                <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-4 text-center">
                    <span className="text-4xl">✨</span>
                    <p className="text-green-400 mt-2 font-medium">Translation completed!</p>
                </div>
            )}
        </div>
    );
}
