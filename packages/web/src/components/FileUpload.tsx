"use client";

import { useCallback, useState } from "react";

interface FileUploadProps {
    onFileSelect: (file: File) => void;
    acceptedTypes?: string;
    disabled?: boolean;
}

const SUPPORTED_EXTENSIONS = [
    ".pdf", ".docx", ".xlsx", ".pptx", ".epub",
    ".md", ".txt", ".json", ".srt", ".ass", ".html"
];

export function FileUpload({ onFileSelect, acceptedTypes, disabled }: FileUploadProps) {
    const [dragActive, setDragActive] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);

    const handleDrag = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            setDragActive(true);
        } else if (e.type === "dragleave") {
            setDragActive(false);
        }
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);

        if (disabled) return;

        const files = e.dataTransfer.files;
        if (files && files[0]) {
            setSelectedFile(files[0]);
            onFileSelect(files[0]);
        }
    }, [disabled, onFileSelect]);

    const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setSelectedFile(e.target.files[0]);
            onFileSelect(e.target.files[0]);
        }
    }, [onFileSelect]);

    const formatFileSize = (bytes: number): string => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    };

    return (
        <div
            className={`
        relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer
        transition-all duration-200
        ${dragActive
                    ? "border-blue-500 bg-blue-500/10"
                    : "border-slate-600 hover:border-slate-500"}
        ${disabled ? "opacity-50 cursor-not-allowed" : ""}
      `}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
        >
            <input
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                accept={acceptedTypes ?? SUPPORTED_EXTENSIONS.join(",")}
                onChange={handleChange}
                disabled={disabled}
            />

            {selectedFile ? (
                <div className="space-y-2">
                    <div className="text-4xl">📎</div>
                    <p className="text-blue-400 font-medium">{selectedFile.name}</p>
                    <p className="text-sm text-slate-500">{formatFileSize(selectedFile.size)}</p>
                    <p className="text-xs text-slate-600">Click or drop to change file</p>
                </div>
            ) : (
                <div className="space-y-2">
                    <div className="text-4xl">📤</div>
                    <p className="text-slate-400">
                        Drop your file here or <span className="text-blue-400">browse</span>
                    </p>
                    <p className="text-sm text-slate-500">
                        PDF, DOCX, XLSX, PPTX, EPUB, MD, TXT, JSON, SRT, ASS
                    </p>
                </div>
            )}
        </div>
    );
}
