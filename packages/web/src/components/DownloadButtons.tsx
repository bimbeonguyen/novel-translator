"use client";

import { TaskOutput } from "@/hooks/useTranslation";

interface DownloadButtonsProps {
    outputs: TaskOutput[];
    onDownload: (fileType: string) => void;
    disabled?: boolean;
}

const FILE_TYPE_ICONS: Record<string, string> = {
    html: "🌐",
    md: "📝",
    docx: "📄",
    xlsx: "📊",
    pptx: "📽️",
    epub: "📚",
    pdf: "📑",
    txt: "📃",
    json: "🔣",
    srt: "🎬",
    ass: "🎬",
};

export function DownloadButtons({ outputs, onDownload, disabled }: DownloadButtonsProps) {
    if (outputs.length === 0) {
        return null;
    }

    return (
        <div className="space-y-3">
            <p className="text-sm text-slate-400">Download results:</p>
            <div className="flex flex-wrap gap-2">
                {outputs.map((output) => (
                    <button
                        key={output.fileType}
                        onClick={() => onDownload(output.fileType)}
                        disabled={disabled}
                        className="
              flex items-center gap-2 px-4 py-2 rounded-lg
              bg-slate-700 hover:bg-slate-600 text-white
              transition-colors disabled:opacity-50
            "
                    >
                        <span>{FILE_TYPE_ICONS[output.fileType] ?? "📄"}</span>
                        <span className="uppercase text-sm font-medium">{output.fileType}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}
