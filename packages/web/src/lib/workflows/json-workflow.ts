/**
 * JSON Workflow
 * Handles translation of JSON documents
 */

import { Document } from "../ir/document";
import { JsonTranslator, JsonTranslatorConfig } from "../translators/json-translator";
import { BaseTranslator } from "../translators/base";
import { BaseExporter } from "../exporters/base";
import { Json2HtmlExporter, Json2JsonExporter } from "../exporters/json-exporters";
import { BaseWorkflow, WorkflowConfig } from "./base";

// =============================================================================
// TYPES
// =============================================================================

export interface JsonWorkflowConfig extends WorkflowConfig {
    paths?: string[];
    excludePaths?: string[];
}

// =============================================================================
// JSON WORKFLOW
// =============================================================================

export class JsonWorkflow extends BaseWorkflow {
    constructor(config: JsonWorkflowConfig) {
        super({
            ...config,
            exporterConfigs: config.exporterConfigs ?? [
                { fileType: "html" },
                { fileType: "json" },
            ],
        });
    }

    async readBytes(content: Buffer, fileName: string): Promise<void> {
        const stem = fileName.replace(/\.[^.]+$/, "");
        this.documentOriginal = Document.fromBytes(content, ".json", stem);
    }

    protected createTranslator(): BaseTranslator {
        const config = this.config as JsonWorkflowConfig;

        return new JsonTranslator({
            ...config.translatorConfig,
            paths: config.paths,
            excludePaths: config.excludePaths,
        } as JsonTranslatorConfig);
    }

    protected createExporters(): BaseExporter[] {
        return [
            new Json2HtmlExporter({ fileType: "html" }),
            new Json2JsonExporter({ fileType: "json" }),
        ];
    }
}
