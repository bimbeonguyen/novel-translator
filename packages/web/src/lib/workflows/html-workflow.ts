/**
 * HTML Workflow
 * Handles translation of HTML documents
 */

import { Document } from "../ir/document";
import { HtmlTranslator, HtmlTranslatorConfig } from "../translators/html-translator";
import { BaseTranslator } from "../translators/base";
import { BaseExporter } from "../exporters/base";
import { Html2HtmlExporter } from "../exporters/html-exporters";
import { BaseWorkflow, WorkflowConfig } from "./base";

// =============================================================================
// TYPES
// =============================================================================

export interface HtmlWorkflowConfig extends WorkflowConfig {
    translateAttributes?: boolean;
    excludeSelectors?: string[];
}

// =============================================================================
// HTML WORKFLOW
// =============================================================================

export class HtmlWorkflow extends BaseWorkflow {
    constructor(config: HtmlWorkflowConfig) {
        super({
            ...config,
            exporterConfigs: config.exporterConfigs ?? [{ fileType: "html" }],
        });
    }

    async readBytes(content: Buffer, fileName: string): Promise<void> {
        const stem = fileName.replace(/\.[^.]+$/, "");
        this.documentOriginal = Document.fromBytes(content, ".html", stem);
    }

    protected createTranslator(): BaseTranslator {
        const config = this.config as HtmlWorkflowConfig;

        return new HtmlTranslator({
            ...config.translatorConfig,
            translateAttributes: config.translateAttributes,
            excludeSelectors: config.excludeSelectors,
        } as HtmlTranslatorConfig);
    }

    protected createExporters(): BaseExporter[] {
        return [new Html2HtmlExporter({ fileType: "html" })];
    }
}
