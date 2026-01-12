/**
 * ASS Exporters
 * ASS to HTML and ASS to ASS exporters
 */

import { Document } from "../ir/document";
import { BaseExporter, ExporterConfig, ExportResult, MIME_TYPES } from "./base";

// =============================================================================
// ASS2HTML EXPORTER
// =============================================================================

const ASS_HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{TITLE}}</title>
  <style>
    body {
      font-family: system-ui, sans-serif;
      max-width: 900px;
      margin: 2rem auto;
      padding: 0 1rem;
      background: #0f172a;
      color: #e2e8f0;
    }
    .dialogue {
      margin-bottom: 1rem;
      padding: 0.75rem 1rem;
      background: #1e293b;
      border-radius: 0.5rem;
      border-left: 3px solid #8b5cf6;
    }
    .meta {
      font-family: monospace;
      font-size: 0.8em;
      color: #64748b;
      margin-bottom: 0.25rem;
    }
    .original {
      color: #94a3b8;
      font-style: italic;
      font-size: 0.9em;
    }
    .translated {
      color: #c4b5fd;
      font-size: 1.05em;
    }
  </style>
</head>
<body>
  <h1 style="color: #8b5cf6; text-align: center;">{{TITLE}}</h1>
  {{CONTENT}}
</body>
</html>`;

interface AssDialogue {
    start: string;
    end: string;
    style: string;
    text: string;
}

export class Ass2HtmlExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "html" }) {
        super({ fileType: "html", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        const origDialogues = this.parseAss(original.getText());
        const transDialogues = this.parseAss(translated.getText());

        let content = "";
        for (let i = 0; i < transDialogues.length; i++) {
            const trans = transDialogues[i];
            const orig = origDialogues[i];

            content += `<div class="dialogue">`;
            content += `<div class="meta">${trans.start} → ${trans.end} | ${trans.style}</div>`;
            if (orig && this.cleanText(orig.text) !== this.cleanText(trans.text)) {
                content += `<div class="original">${this.escapeHtml(this.cleanText(orig.text))}</div>`;
            }
            content += `<div class="translated">${this.escapeHtml(this.cleanText(trans.text))}</div>`;
            content += `</div>\n`;
        }

        const html = ASS_HTML_TEMPLATE
            .replace(/\{\{TITLE\}\}/g, translated.stem ?? "Subtitles")
            .replace("{{CONTENT}}", content);

        return {
            fileType: "html",
            content: Buffer.from(html, "utf-8"),
            mimeType: MIME_TYPES.html,
            fileName: `${translated.stem ?? "subtitles"}.html`,
        };
    }

    private parseAss(content: string): AssDialogue[] {
        const dialogues: AssDialogue[] = [];
        const lines = content.split(/\r?\n/);

        for (const line of lines) {
            if (line.startsWith("Dialogue:")) {
                const parts = line.split(",");
                if (parts.length >= 10) {
                    dialogues.push({
                        start: parts[1],
                        end: parts[2],
                        style: parts[3],
                        text: parts.slice(9).join(","),
                    });
                }
            }
        }

        return dialogues;
    }

    private cleanText(text: string): string {
        // Remove ASS style tags
        return text.replace(/\{[^}]*\}/g, "").replace(/\\N/g, "\n").trim();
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
// ASS2ASS EXPORTER
// =============================================================================

export class Ass2AssExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "ass" }) {
        super({ fileType: "ass", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        return {
            fileType: "ass",
            content: translated.content,
            mimeType: MIME_TYPES.ass,
            fileName: `${translated.stem ?? "subtitles"}.ass`,
        };
    }
}
