/**
 * MinerU Converter
 * Converts PDF to Markdown using MinerU API
 * Ported from Python docutranslate/converter/x2md/converter_mineru.py
 */

import { Document, MarkdownDocument } from "../ir/document";
import { BaseConverter, ConverterConfig, ConversionResult, ConversionProgressCallback } from "./base";

// =============================================================================
// TYPES
// =============================================================================

export interface MineruConverterConfig extends ConverterConfig {
    apiUrl: string; // MinerU API endpoint
    apiKey?: string;
    timeout?: number; // Request timeout in ms
}

interface MineruResponse {
    status: string;
    task_id?: string;
    result?: {
        markdown: string;
        images?: Record<string, string>; // base64 images
    };
    error?: string;
}

// =============================================================================
// MINERU CONVERTER
// =============================================================================

export class MineruConverter extends BaseConverter {
    private apiUrl: string;
    private apiKey?: string;
    private timeout: number;

    constructor(config: MineruConverterConfig) {
        super(config);
        this.apiUrl = config.apiUrl;
        this.apiKey = config.apiKey;
        this.timeout = config.timeout ?? 600000; // 10 minutes default
    }

    get outputSuffix(): string {
        return ".md";
    }

    /**
     * Convert PDF to markdown using MinerU API
     */
    async convert(
        input: Document,
        onProgress?: ConversionProgressCallback
    ): Promise<ConversionResult> {
        try {
            onProgress?.({ stage: "uploading", progress: 0, message: "Uploading to MinerU..." });

            // Step 1: Upload file
            const formData = new FormData();
            formData.append("file", new Blob([input.content]), input.name ?? "document.pdf");

            const uploadResponse = await fetch(`${this.apiUrl}/pdf/upload`, {
                method: "POST",
                headers: this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {},
                body: formData,
            });

            if (!uploadResponse.ok) {
                throw new Error(`Upload failed: ${uploadResponse.statusText}`);
            }

            const uploadResult: MineruResponse = await uploadResponse.json();

            if (!uploadResult.task_id) {
                throw new Error("No task ID returned from MinerU");
            }

            const taskId = uploadResult.task_id;

            // Step 2: Poll for completion
            onProgress?.({ stage: "converting", progress: 10, message: "Converting PDF..." });

            let result: MineruResponse | null = null;
            const startTime = Date.now();

            while (Date.now() - startTime < this.timeout) {
                const statusResponse = await fetch(`${this.apiUrl}/pdf/status/${taskId}`, {
                    headers: this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {},
                });

                const statusResult: MineruResponse = await statusResponse.json();

                if (statusResult.status === "completed") {
                    result = statusResult;
                    break;
                } else if (statusResult.status === "failed") {
                    throw new Error(statusResult.error ?? "Conversion failed");
                }

                // Update progress (estimate based on time)
                const elapsed = Date.now() - startTime;
                const progressPct = Math.min(90, 10 + (elapsed / this.timeout) * 80);
                onProgress?.({ stage: "converting", progress: progressPct, message: "Processing..." });

                // Wait before polling again
                await new Promise((resolve) => setTimeout(resolve, 2000));
            }

            if (!result?.result?.markdown) {
                throw new Error("Conversion timed out or no result");
            }

            onProgress?.({ stage: "complete", progress: 100, message: "Conversion complete" });

            // Create output document
            const markdownContent = result.result.markdown;
            const outputDoc = MarkdownDocument.fromString(markdownContent, input.stem);

            // Handle images if present
            const attachments = new Map<string, Buffer>();
            if (result.result.images) {
                for (const [name, base64Data] of Object.entries(result.result.images)) {
                    attachments.set(name, Buffer.from(base64Data, "base64"));
                }
            }

            return {
                document: outputDoc,
                attachments: attachments.size > 0 ? attachments : undefined,
            };
        } catch (error) {
            return {
                document: input,
                error: String(error),
            };
        }
    }
}
