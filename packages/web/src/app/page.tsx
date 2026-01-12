"use client";

import { useState, useCallback } from "react";
import { useTranslation, TranslationConfig } from "@/hooks/useTranslation";
import { FileUpload, ProgressDisplay, TranslationConfigForm, DownloadButtons } from "@/components";

export default function Home() {
    const [file, setFile] = useState<File | null>(null);
    const [config, setConfig] = useState<TranslationConfig>({
        targetLanguage: "vi",
        modelId: "gpt-4o-mini",
        apiKey: "",
        generateGlossary: false,
        insertMode: "replace",
    });

    const {
        status,
        progress,
        logs,
        error,
        outputs,
        isLoading,
        startTranslation,
        cancelTranslation,
        getDownloadUrl,
        reset,
    } = useTranslation();

    const handleFileSelect = useCallback((selectedFile: File) => {
        setFile(selectedFile);
        reset();
    }, [reset]);

    const handleStartTranslation = useCallback(async () => {
        if (!file) return;

        if (!config.apiKey) {
            alert("Please enter your API key");
            return;
        }

        await startTranslation(file, config);
    }, [file, config, startTranslation]);

    const handleDownload = useCallback(async (fileType: string) => {
        const url = await getDownloadUrl(fileType);
        if (url) {
            window.open(url, "_blank");
        }
    }, [getDownloadUrl]);

    const canStart = file && config.apiKey && !isLoading;

    return (
        <main className="min-h-screen p-8">
            <div className="max-w-6xl mx-auto">
                {/* Header */}
                <header className="text-center mb-12">
                    <h1 className="text-5xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent mb-4">
                        DocuTranslate
                    </h1>
                    <p className="text-slate-400 text-lg">
                        AI-powered document translation • Supports PDF, DOCX, XLSX, PPTX, EPUB, and more
                    </p>
                </header>

                {/* Main Content */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Left Column - Upload & Config */}
                    <div className="glass rounded-2xl p-6 space-y-6">
                        <h2 className="text-xl font-semibold flex items-center gap-2">
                            <span className="text-2xl">📄</span>
                            Upload Document
                        </h2>

                        <FileUpload onFileSelect={handleFileSelect} disabled={isLoading} />

                        <TranslationConfigForm
                            config={config}
                            onChange={setConfig}
                            disabled={isLoading}
                        />

                        {/* Action Buttons */}
                        <div className="flex gap-3">
                            <button
                                onClick={handleStartTranslation}
                                disabled={!canStart}
                                className="
                  flex-1 bg-gradient-to-r from-blue-500 to-purple-500 
                  hover:from-blue-600 hover:to-purple-600 
                  disabled:from-slate-600 disabled:to-slate-600 
                  text-white font-semibold py-3 px-6 rounded-lg 
                  transition-all duration-200 flex items-center justify-center gap-2
                "
                            >
                                {isLoading ? (
                                    <>
                                        <span className="animate-spin">⏳</span>
                                        Processing...
                                    </>
                                ) : (
                                    <>
                                        <span>🚀</span>
                                        Start Translation
                                    </>
                                )}
                            </button>

                            {isLoading && (
                                <button
                                    onClick={cancelTranslation}
                                    className="
                    bg-red-500/20 hover:bg-red-500/30 border border-red-500/50
                    text-red-400 font-semibold py-3 px-6 rounded-lg
                    transition-colors
                  "
                                >
                                    Cancel
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Right Column - Status */}
                    <div className="glass rounded-2xl p-6 space-y-6">
                        <h2 className="text-xl font-semibold flex items-center gap-2">
                            <span className="text-2xl">📊</span>
                            Translation Status
                        </h2>

                        {status === "idle" ? (
                            <div className="text-center text-slate-500 py-12">
                                <span className="text-6xl">📋</span>
                                <p className="mt-4">Upload a document to start translation</p>
                            </div>
                        ) : (
                            <>
                                <ProgressDisplay
                                    status={status}
                                    progress={progress}
                                    logs={logs}
                                    error={error}
                                />

                                {status === "completed" && (
                                    <DownloadButtons outputs={outputs} onDownload={handleDownload} />
                                )}

                                {(status === "completed" || status === "error" || status === "cancelled") && (
                                    <button
                                        onClick={reset}
                                        className="
                      w-full bg-slate-700 hover:bg-slate-600 
                      text-white py-2 px-4 rounded-lg transition-colors
                    "
                                    >
                                        Start New Translation
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <footer className="text-center mt-12 text-slate-500 text-sm space-y-2">
                    <p>Powered by SST + Next.js + Python Lambda</p>
                    <p className="text-slate-600">
                        Your files are processed securely and deleted after 24 hours
                    </p>
                </footer>
            </div>
        </main>
    );
}
