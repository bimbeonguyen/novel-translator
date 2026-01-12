/**
 * HTML Exporters
 * HTML to HTML exporter
 */

import { Document } from "../ir/document";
import { BaseExporter, ExporterConfig, ExportResult, MIME_TYPES } from "./base";

// =============================================================================
// HTML2HTML EXPORTER
// =============================================================================

export class Html2HtmlExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "html" }) {
        super({ fileType: "html", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        return {
            fileType: "html",
            content: translated.content,
            mimeType: MIME_TYPES.html,
            fileName: `${translated.stem ?? "document"}.html`,
        };
    }
}
