/**
 * Base Exporter class
 * Abstract base for all export implementations
 * Ported from Python docutranslate/exporter/base.py
 */

import { Document } from "../ir/document";

// =============================================================================
// TYPES
// =============================================================================

export interface ExporterConfig {
    fileType: string;
    [key: string]: unknown;
}

export interface ExportResult {
    fileType: string;
    content: Buffer;
    mimeType?: string;
    fileName?: string;
    error?: string;
}

// =============================================================================
// BASE EXPORTER
// =============================================================================

export abstract class BaseExporter {
    protected config: ExporterConfig;

    constructor(config: ExporterConfig) {
        this.config = config;
    }

    /**
     * Get the output file type
     */
    get fileType(): string {
        return this.config.fileType;
    }

    /**
     * Abstract: Export translated document
     */
    abstract export(
        original: Document,
        translated: Document
    ): Promise<ExportResult>;
}

// =============================================================================
// MIME TYPES
// =============================================================================

export const MIME_TYPES: Record<string, string> = {
    html: "text/html; charset=utf-8",
    md: "text/markdown; charset=utf-8",
    txt: "text/plain; charset=utf-8",
    json: "application/json; charset=utf-8",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    epub: "application/epub+zip",
    srt: "text/plain; charset=utf-8",
    ass: "text/plain; charset=utf-8",
    zip: "application/zip",
};
