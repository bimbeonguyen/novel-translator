/**
 * TXT Workflow
 * Handles translation of plain text documents
 */

import { Document } from "../ir/document";
import { TxtTranslator, TxtTranslatorConfig, SegmentMode } from "../translators/txt-translator";
import { BaseTranslator } from "../translators/base";
import { BaseExporter } from "../exporters/base";
import { Txt2HtmlExporter, Txt2TxtExporter } from "../exporters/txt-exporters";
import { BaseWorkflow, WorkflowConfig } from "./base";

// =============================================================================
// TYPES
// =============================================================================

export interface TxtWorkflowConfig extends WorkflowConfig {
    segmentMode?: SegmentMode;
}

// =============================================================================
// TXT WORKFLOW
// =============================================================================

export class TxtWorkflow extends BaseWorkflow {
    constructor(config: TxtWorkflowConfig) {
        super({
            ...config,
            exporterConfigs: config.exporterConfigs ?? [
                { fileType: "html" },
                { fileType: "txt" },
            ],
        });
    }

    async readBytes(content: Buffer, fileName: string): Promise<void> {
        const stem = fileName.replace(/\.[^.]+$/, "");
        this.documentOriginal = Document.fromBytes(content, ".txt", stem);
    }

    protected createTranslator(): BaseTranslator {
        const config = this.config as TxtWorkflowConfig;

        return new TxtTranslator({
            ...config.translatorConfig,
            segmentMode: config.segmentMode ?? "paragraph",
        } as TxtTranslatorConfig);
    }

    protected createExporters(): BaseExporter[] {
        return [
            new Txt2HtmlExporter({ fileType: "html" }),
            new Txt2TxtExporter({ fileType: "txt" }),
        ];
    }
}
