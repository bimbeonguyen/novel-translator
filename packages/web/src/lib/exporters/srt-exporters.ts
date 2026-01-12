/**
 * SRT Exporters
 * SRT to HTML and SRT to SRT exporters
 */

import { Document } from "../ir/document";
import { BaseExporter, ExporterConfig, ExportResult, MIME_TYPES } from "./base";

// =============================================================================
// SRT2HTML EXPORTER
// =============================================================================

const SRT_HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{TITLE}}</title>
  <style>
    body {
      font-family: system-ui, sans-serif;
      max-width: 800px;
      margin: 2rem auto;
      padding: 0 1rem;
      background: #0f172a;
      color: #e2e8f0;
    }
    .subtitle {
      margin-bottom: 1.5rem;
      padding: 1rem;
      background: #1e293b;
      border-radius: 0.5rem;
    }
    .timecode {
      font-family: monospace;
      color: #3b82f6;
      font-size: 0.85em;
      margin-bottom: 0.5rem;
    }
    .original {
      color: #64748b;
      font-style: italic;
      font-size: 0.9em;
      margin-bottom: 0.25rem;
    }
    .translated {
      color: #fbbf24;
      font-size: 1.1em;
    }
  </style>
</head>
<body>
  <h1 style="color: #fbbf24; text-align: center;">{{TITLE}}</h1>
  {{CONTENT}}
</body>
</html>`;

interface SrtEntry {
    index: number;
    timecode: string;
    text: string;
}

export class Srt2HtmlExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "html" }) {
        super({ fileType: "html", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        const origEntries = this.parseSrt(original.getText());
        const transEntries = this.parseSrt(translated.getText());

        let content = "";
        for (let i = 0; i < transEntries.length; i++) {
            const trans = transEntries[i];
            const orig = origEntries[i];

            content += `<div class="subtitle">`;
            content += `<div class="timecode">${trans.timecode}</div>`;
            if (orig && orig.text !== trans.text) {
                content += `<div class="original">${this.escapeHtml(orig.text)}</div>`;
            }
            content += `<div class="translated">${this.escapeHtml(trans.text)}</div>`;
            content += `</div>\n`;
        }

        const html = SRT_HTML_TEMPLATE
            .replace(/\{\{TITLE\}\}/g, translated.stem ?? "Subtitles")
            .replace("{{CONTENT}}", content);

        return {
            fileType: "html",
            content: Buffer.from(html, "utf-8"),
            mimeType: MIME_TYPES.html,
            fileName: `${translated.stem ?? "subtitles"}.html`,
        };
    }

    private parseSrt(content: string): SrtEntry[] {
        const entries: SrtEntry[] = [];
        const blocks = content.trim().split(/\r?\n\r?\n/);

        for (const block of blocks) {
            const lines = block.split(/\r?\n/);
            if (lines.length < 3) continue;

            const index = parseInt(lines[0], 10);
            const timecode = lines[1];
            const text = lines.slice(2).join("\n");

            if (!isNaN(index)) {
                entries.push({ index, timecode, text });
            }
        }

        return entries;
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
// SRT2SRT EXPORTER
// =============================================================================

export class Srt2SrtExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "srt" }) {
        super({ fileType: "srt", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        return {
            fileType: "srt",
            content: translated.content,
            mimeType: MIME_TYPES.srt,
            fileName: `${translated.stem ?? "subtitles"}.srt`,
        };
    }
}
