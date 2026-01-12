/**
 * Markdown to HTML Exporter
 * Converts markdown to beautifully formatted HTML
 * Ported from Python docutranslate/exporter/md/md2html_exporter.py
 */

import { Document } from "../ir/document";
import { BaseExporter, ExporterConfig, ExportResult, MIME_TYPES } from "./base";
import MarkdownIt from "markdown-it";

// =============================================================================
// TYPES
// =============================================================================

export interface Md2HtmlExporterConfig extends ExporterConfig {
    useCdn?: boolean;
    theme?: "light" | "dark";
    title?: string;
}

// =============================================================================
// HTML TEMPLATE
// =============================================================================

const HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{TITLE}}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@picocss/pico@2/css/pico.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
  <style>
    :root {
      --pico-font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    body {
      padding: 2rem;
      max-width: 900px;
      margin: 0 auto;
    }
    pre {
      background: #1e293b;
      color: #e2e8f0;
      padding: 1rem;
      border-radius: 0.5rem;
      overflow-x: auto;
    }
    code {
      background: rgba(0,0,0,0.1);
      padding: 0.2em 0.4em;
      border-radius: 0.25rem;
      font-size: 0.9em;
    }
    pre code {
      background: none;
      padding: 0;
    }
    img {
      max-width: 100%;
      height: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      border: 1px solid #334155;
      padding: 0.5rem;
    }
    blockquote {
      border-left: 4px solid #3b82f6;
      padding-left: 1rem;
      color: #64748b;
    }
  </style>
</head>
<body>
  <article>
    {{CONTENT}}
  </article>
</body>
</html>`;

// =============================================================================
// MD2HTML EXPORTER
// =============================================================================

export class Md2HtmlExporter extends BaseExporter {
    private md: MarkdownIt;

    constructor(config: Md2HtmlExporterConfig = { fileType: "html" }) {
        super({ fileType: "html", ...config });

        // Initialize markdown-it with common options
        this.md = new MarkdownIt({
            html: true,
            linkify: true,
            typographer: true,
        });
    }

    async export(original: Document, translated: Document): Promise<ExportResult> {
        const config = this.config as Md2HtmlExporterConfig;
        const markdownContent = translated.getText();

        // Convert markdown to HTML
        const htmlContent = this.md.render(markdownContent);

        // Build full HTML page
        const title = config.title ?? translated.stem ?? "Translated Document";
        const fullHtml = HTML_TEMPLATE
            .replace("{{TITLE}}", this.escapeHtml(title))
            .replace("{{CONTENT}}", htmlContent);

        return {
            fileType: "html",
            content: Buffer.from(fullHtml, "utf-8"),
            mimeType: MIME_TYPES.html,
            fileName: `${translated.stem ?? "document"}.html`,
        };
    }

    private escapeHtml(text: string): string {
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }
}
