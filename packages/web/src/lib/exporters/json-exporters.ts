/**
 * JSON Exporters
 * JSON to HTML and JSON to JSON exporters
 */

import { Document } from "../ir/document";
import { BaseExporter, ExporterConfig, ExportResult, MIME_TYPES } from "./base";

// =============================================================================
// JSON2HTML EXPORTER
// =============================================================================

const JSON_HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{TITLE}}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
  <style>
    body { padding: 2rem; max-width: 1000px; margin: 0 auto; }
    pre {
      background: #1e293b;
      color: #e2e8f0;
      padding: 1rem;
      border-radius: 0.5rem;
      overflow-x: auto;
      white-space: pre-wrap;
      word-wrap: break-word;
    }
    .json-key { color: #93c5fd; }
    .json-string { color: #86efac; }
    .json-number { color: #fcd34d; }
    .json-boolean { color: #f472b6; }
    .json-null { color: #94a3b8; }
  </style>
</head>
<body>
  <article>
    <header><h1>{{TITLE}}</h1></header>
    <pre>{{CONTENT}}</pre>
  </article>
</body>
</html>`;

export class Json2HtmlExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "html" }) {
        super({ fileType: "html", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        const jsonContent = translated.getText();
        let prettyJson: string;

        try {
            const parsed = JSON.parse(jsonContent);
            prettyJson = JSON.stringify(parsed, null, 2);
        } catch {
            prettyJson = jsonContent;
        }

        // Syntax highlight JSON
        const highlighted = this.highlightJson(prettyJson);

        const html = JSON_HTML_TEMPLATE
            .replace(/\{\{TITLE\}\}/g, translated.stem ?? "JSON Document")
            .replace("{{CONTENT}}", highlighted);

        return {
            fileType: "html",
            content: Buffer.from(html, "utf-8"),
            mimeType: MIME_TYPES.html,
            fileName: `${translated.stem ?? "document"}.html`,
        };
    }

    private highlightJson(json: string): string {
        // Simple JSON syntax highlighting
        return json
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"([^"]+)":/g, '<span class="json-key">"$1"</span>:')
            .replace(/: "([^"]*)"/g, ': <span class="json-string">"$1"</span>')
            .replace(/: (\d+)/g, ': <span class="json-number">$1</span>')
            .replace(/: (true|false)/g, ': <span class="json-boolean">$1</span>')
            .replace(/: (null)/g, ': <span class="json-null">$1</span>');
    }
}

// =============================================================================
// JSON2JSON EXPORTER
// =============================================================================

export class Json2JsonExporter extends BaseExporter {
    constructor(config: ExporterConfig = { fileType: "json" }) {
        super({ fileType: "json", ...config });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        // Pretty-print JSON if valid
        let content: string;
        try {
            const parsed = JSON.parse(translated.getText());
            content = JSON.stringify(parsed, null, 2);
        } catch {
            content = translated.getText();
        }

        return {
            fileType: "json",
            content: Buffer.from(content, "utf-8"),
            mimeType: MIME_TYPES.json,
            fileName: `${translated.stem ?? "document"}.json`,
        };
    }
}
