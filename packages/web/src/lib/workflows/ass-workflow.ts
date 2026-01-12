/**
 * ASS Workflow
 * Handles translation of ASS/SSA subtitle files
 */

import { Document } from "../ir/document";
import { AssTranslator } from "../translators/ass-translator";
import { BaseTranslator } from "../translators/base";
import { BaseExporter } from "../exporters/base";
import { Ass2HtmlExporter, Ass2AssExporter } from "../exporters/ass-exporters";
import { BaseWorkflow, WorkflowConfig } from "./base";

// =============================================================================
// ASS WORKFLOW
// =============================================================================

export class AssWorkflow extends BaseWorkflow {
    constructor(config: WorkflowConfig) {
        super({
            ...config,
            exporterConfigs: config.exporterConfigs ?? [
                { fileType: "html" },
                { fileType: "ass" },
            ],
        });
    }

    async readBytes(content: Buffer, fileName: string): Promise<void> {
        const stem = fileName.replace(/\.[^.]+$/, "");
        this.documentOriginal = Document.fromBytes(content, ".ass", stem);
    }

    protected createTranslator(): BaseTranslator {
        return new AssTranslator(this.config.translatorConfig);
    }

    protected createExporters(): BaseExporter[] {
        return [
            new Ass2HtmlExporter({ fileType: "html" }),
            new Ass2AssExporter({ fileType: "ass" }),
        ];
    }
}
