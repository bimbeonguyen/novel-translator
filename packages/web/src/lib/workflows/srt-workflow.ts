/**
 * SRT Workflow
 * Handles translation of SRT subtitle files
 */

import { Document } from "../ir/document";
import { SrtTranslator } from "../translators/srt-translator";
import { BaseTranslator } from "../translators/base";
import { BaseExporter } from "../exporters/base";
import { Srt2HtmlExporter, Srt2SrtExporter } from "../exporters/srt-exporters";
import { BaseWorkflow, WorkflowConfig } from "./base";

// =============================================================================
// SRT WORKFLOW
// =============================================================================

export class SrtWorkflow extends BaseWorkflow {
    constructor(config: WorkflowConfig) {
        super({
            ...config,
            exporterConfigs: config.exporterConfigs ?? [
                { fileType: "html" },
                { fileType: "srt" },
            ],
        });
    }

    async readBytes(content: Buffer, fileName: string): Promise<void> {
        const stem = fileName.replace(/\.[^.]+$/, "");
        this.documentOriginal = Document.fromBytes(content, ".srt", stem);
    }

    protected createTranslator(): BaseTranslator {
        return new SrtTranslator(this.config.translatorConfig);
    }

    protected createExporters(): BaseExporter[] {
        return [
            new Srt2HtmlExporter({ fileType: "html" }),
            new Srt2SrtExporter({ fileType: "srt" }),
        ];
    }
}
