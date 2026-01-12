/**
 * TypeScript types for DocuTranslate API and workflows
 */

// =============================================================================
// TASK TYPES
// =============================================================================

export type TaskStatus =
    | "pending"
    | "uploading"
    | "converting"
    | "extracting"
    | "translating"
    | "updating"
    | "exporting"
    | "completed"
    | "error"
    | "cancelled";

export interface Task {
    taskId: string;
    status: TaskStatus;
    progress: number;
    createdAt: number;
    updatedAt: number;
    inputFileName: string;
    inputFileType: string;
    targetLanguage: string;
    modelId: string;
    error?: string;
    outputs?: TaskOutput[];
}

export interface TaskOutput {
    fileType: string;
    key: string;
    url?: string;
}

// =============================================================================
// WORKFLOW TYPES
// =============================================================================

export type WorkflowType =
    | "markdown"
    | "txt"
    | "json"
    | "docx"
    | "xlsx"
    | "epub"
    | "srt"
    | "ass"
    | "pptx"
    | "html"
    | "pdf";

export interface WorkflowConfig {
    type: WorkflowType;
    targetLanguage: string;
    modelId: string;
    apiKey: string;
    baseUrl?: string;

    // Common options
    chunkSize?: number;
    generateGlossary?: boolean;
    glossaryDict?: Record<string, string>;

    // Format-specific options
    insertMode?: "replace" | "append" | "prepend";
    separator?: string;

    // PDF options
    convertEngine?: "mineru" | "docling";

    // JSON options
    jsonPaths?: string[];

    // XLSX options
    regions?: string[];
}

// =============================================================================
// TRANSLATION REQUEST/RESPONSE
// =============================================================================

export interface TranslateRequest {
    file?: File;
    fileKey?: string;
    fileName: string;
    config: WorkflowConfig;
}

export interface TranslateResponse {
    taskId: string;
    status: TaskStatus;
    message: string;
}

export interface StatusResponse {
    task: Task;
}

export interface DownloadResponse {
    url: string;
    expiresAt: number;
}

// =============================================================================
// SEGMENT TYPES (for translation)
// =============================================================================

export interface Segment {
    type: string;
    text: string;
    [key: string]: unknown;
}

export interface TranslationResult {
    segments: Segment[];
    translations: string[];
    glossary?: Record<string, string>;
}

// =============================================================================
// AGENT TYPES
// =============================================================================

export interface AgentConfig {
    baseUrl: string;
    apiKey: string;
    modelId: string;
    temperature?: number;
    maxTokens?: number;
    rpm?: number;
    tpm?: number;
}

export interface AgentPrompt {
    role: "system" | "user" | "assistant";
    content: string;
}

export interface AgentResponse {
    content: string;
    usage?: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
}

// =============================================================================
// DOCUMENT TYPES
// =============================================================================

export interface Document {
    suffix: string;
    content: Buffer;
    stem: string | null;
    path: string | null;
}

export interface MarkdownDocument extends Document {
    suffix: ".md";
}

// =============================================================================
// LAMBDA INVOCATION TYPES
// =============================================================================

export interface LambdaEvent {
    taskId: string;
    action: "extract" | "update" | "convert";
    inputKey: string;
    outputKey?: string;
    bucketName: string;
    tableName?: string;
    segments?: Segment[];
    translations?: string[];
    insertMode?: string;
    separator?: string;
    options?: Record<string, unknown>;
}

export interface LambdaResponse {
    statusCode: number;
    body: string;
}

export interface ExtractResponse {
    taskId: string;
    segments: Segment[];
    segmentCount: number;
    success: boolean;
    error?: string;
}

export interface UpdateResponse {
    taskId: string;
    outputKey: string;
    success: boolean;
    error?: string;
}
