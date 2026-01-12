/**
 * Markdown-based Workflow
 * Handles translation of markdown documents (MD, PDF→MD)
 * Ported from Python docutranslate/workflow/md_based_workflow.py
 */

import { Document, MarkdownDocument } from "../ir/document";
import { MarkdownTranslator, MarkdownTranslatorConfig } from "../translators/md-translator";
import { BaseTranslator, TranslatorConfig } from "../translators/base";
import { BaseExporter } from "../exporters/base";
import { Md2HtmlExporter } from "../exporters/md2html";
import { Md2MdExporter } from "../exporters/md2md";
import { BaseWorkflow, WorkflowConfig } from "./base";

// =============================================================================
// TYPES
// =============================================================================

export interface MarkdownWorkflowConfig extends WorkflowConfig {
    // Markdown-specific options
    maxChunkBytes?: number;
    // Export options
    exportHtml?: boolean;
    exportMd?: boolean;
}

// =============================================================================
// MARKDOWN WORKFLOW
// =============================================================================

export class MarkdownWorkflow extends BaseWorkflow {
    constructor(config: MarkdownWorkflowConfig) {
        super({
            ...config,
            exporterConfigs: config.exporterConfigs ?? [
                { fileType: "html" },
                { fileType: "md" },
            ],
        });
    }

    /**
     * Read markdown document from bytes
     */
    async readBytes(content: Buffer, fileName: string): Promise<void> {
        const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
        const stem = fileName.replace(/\.[^.]+$/, "");

        // For markdown files, just load directly
        if (ext === "md" || ext === "markdown") {
            this.documentOriginal = new MarkdownDocument(content, stem, fileName);
        } else {
            // For other text files, treat as markdown
            this.documentOriginal = new MarkdownDocument(content, stem, fileName);
        }
    }

    /**
     * Create markdown translator
     */
    protected createTranslator(): BaseTranslator {
        const config = this.config as MarkdownWorkflowConfig;

        return new MarkdownTranslator({
            ...config.translatorConfig,
            maxChunkBytes: config.maxChunkBytes ?? 5000,
        } as MarkdownTranslatorConfig);
    }

    /**
     * Create markdown exporters
     */
    protected createExporters(): BaseExporter[] {
        const config = this.config as MarkdownWorkflowConfig;
        const exporters: BaseExporter[] = [];

        // Default: export both HTML and MD
        const exportHtml = config.exportHtml !== false;
        const exportMd = config.exportMd !== false;

        if (exportHtml) {
            exporters.push(new Md2HtmlExporter({
                fileType: "html",
                title: this.documentOriginal?.stem,
            }));
        }

        if (exportMd) {
            exporters.push(new Md2MdExporter({ fileType: "md" }));
        }

        return exporters;
    }
}
