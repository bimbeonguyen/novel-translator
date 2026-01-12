/**
 * TXT Exporters
 * TXT to HTML and TXT to TXT exporters
 */

import { Document } from "../ir/document";
import { BaseExporter, ExporterConfig, ExportResult, MIME_TYPES } from "./base";

// =============================================================================
// TXT2HTML EXPORTER
// =============================================================================

const TXT_HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{TITLE}}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      max-width: 800px;
      margin: 2rem auto;
      padding: 0 1rem;
      line-height: 1.8;
      color: #1e293b;
      background: #f8fafc;
    }
    .content {
      background: white;
      padding: 2rem;
      border-radius: 0.5rem;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }
    .paragraph { margin-bottom: 1.5rem; }
    .original { color: #64748b; font-style: italic; margin-bottom: 0.5rem; }
    .translated { color: #1e293b; }
  </style>
</head>
<body>
  <div class="content">
    {{CONTENT}}
  </div>
</body>
</html>`;

export class Txt2HtmlExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "html" }) {
        super({ fileType: "html", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        const originalLines = original.getText().split(/\r?\n\r?\n/);
        const translatedLines = translated.getText().split(/\r?\n\r?\n/);

        let content = "";
        const maxLen = Math.max(originalLines.length, translatedLines.length);

        for (let i = 0; i < maxLen; i++) {
            const orig = originalLines[i] ?? "";
            const trans = translatedLines[i] ?? "";

            if (trans.trim()) {
                content += `<div class="paragraph">`;
                if (orig.trim() && orig !== trans) {
                    content += `<div class="original">${this.escapeHtml(orig)}</div>`;
                }
                content += `<div class="translated">${this.escapeHtml(trans)}</div>`;
                content += `</div>\n`;
            }
        }

        const html = TXT_HTML_TEMPLATE
            .replace("{{TITLE}}", translated.stem ?? "Document")
            .replace("{{CONTENT}}", content);

        return {
            fileType: "html",
            content: Buffer.from(html, "utf-8"),
            mimeType: MIME_TYPES.html,
            fileName: `${translated.stem ?? "document"}.html`,
        };
    }

    private escapeHtml(text: string): string {
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\n/g, "<br>");
    }
}

// =============================================================================
// TXT2TXT EXPORTER
// =============================================================================

export class Txt2TxtExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "txt" }) {
        super({ fileType: "txt", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        return {
            fileType: "txt",
            content: translated.content,
            mimeType: MIME_TYPES.txt,
            fileName: `${translated.stem ?? "document"}.txt`,
        };
    }
}
