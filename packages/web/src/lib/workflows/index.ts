export { BaseWorkflow, WorkflowConfig, WorkflowResult, WorkflowProgress, WorkflowProgressCallback } from "./base";
export { MarkdownWorkflow, MarkdownWorkflowConfig } from "./md-workflow";
export { TxtWorkflow, TxtWorkflowConfig } from "./txt-workflow";
export { JsonWorkflow, JsonWorkflowConfig } from "./json-workflow";
export { HtmlWorkflow, HtmlWorkflowConfig } from "./html-workflow";
export { SrtWorkflow } from "./srt-workflow";
export { AssWorkflow } from "./ass-workflow";

import { BaseWorkflow, WorkflowConfig } from "./base";
import { MarkdownWorkflow } from "./md-workflow";
import { TxtWorkflow } from "./txt-workflow";
import { JsonWorkflow } from "./json-workflow";
import { HtmlWorkflow } from "./html-workflow";
import { SrtWorkflow } from "./srt-workflow";
import { AssWorkflow } from "./ass-workflow";

// =============================================================================
// WORKFLOW FACTORY
// =============================================================================

export type WorkflowType = "md" | "txt" | "json" | "html" | "srt" | "ass";

const WORKFLOW_MAP: Record<string, typeof BaseWorkflow> = {
    md: MarkdownWorkflow as unknown as typeof BaseWorkflow,
    markdown: MarkdownWorkflow as unknown as typeof BaseWorkflow,
    txt: TxtWorkflow as unknown as typeof BaseWorkflow,
    text: TxtWorkflow as unknown as typeof BaseWorkflow,
    json: JsonWorkflow as unknown as typeof BaseWorkflow,
    html: HtmlWorkflow as unknown as typeof BaseWorkflow,
    htm: HtmlWorkflow as unknown as typeof BaseWorkflow,
    srt: SrtWorkflow as unknown as typeof BaseWorkflow,
    ass: AssWorkflow as unknown as typeof BaseWorkflow,
    ssa: AssWorkflow as unknown as typeof BaseWorkflow,
};

/**
 * Create a workflow based on file extension
 */
export function createWorkflow(
    fileExtension: string,
    config: WorkflowConfig
): BaseWorkflow | null {
    const ext = fileExtension.toLowerCase().replace(/^\./, "");
    const WorkflowClass = WORKFLOW_MAP[ext];

    if (!WorkflowClass) {
        return null;
    }

    return new (WorkflowClass as new (config: WorkflowConfig) => BaseWorkflow)(config);
}

/**
 * Check if a file extension is supported
 */
export function isSupported(fileExtension: string): boolean {
    const ext = fileExtension.toLowerCase().replace(/^\./, "");
    return ext in WORKFLOW_MAP;
}

/**
 * Get list of supported extensions
 */
export function getSupportedExtensions(): string[] {
    return Object.keys(WORKFLOW_MAP);
}
