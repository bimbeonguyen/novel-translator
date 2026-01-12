/**
 * Markdown to Markdown Exporter
 * Simply outputs the translated markdown (identity export)
 */

import { Document } from "../ir/document";
import { BaseExporter, ExporterConfig, ExportResult, MIME_TYPES } from "./base";

// =============================================================================
// MD2MD EXPORTER
// =============================================================================

export class Md2MdExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "md" }) {
        super({ fileType: "md", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        return {
            fileType: "md",
            content: translated.content,
            mimeType: MIME_TYPES.md,
            fileName: `${translated.stem ?? "document"}.md`,
        };
    }
}
