/**
 * TXT Translator
 * Translates plain text documents with segment-based translation
 * Ported from Python docutranslate/translator/ai_translator/txt_translator.py
 */

import { Document } from "../ir/document";
import { SegmentsTranslateAgent } from "../agents/segments-agent";
import { BaseTranslator, TranslatorConfig, ProgressCallback } from "./base";

// =============================================================================
// TYPES
// =============================================================================

export type SegmentMode = "line" | "paragraph" | "none";

export interface TxtTranslatorConfig extends TranslatorConfig {
    segmentMode?: SegmentMode;
}

// =============================================================================
// TXT TRANSLATOR
// =============================================================================

export class TxtTranslator extends BaseTranslator {
    private segmentMode: SegmentMode;

    constructor(config: TxtTranslatorConfig) {
        super(config);
        this.segmentMode = config.segmentMode ?? "paragraph";
    }

    /**
     * Split text into segments based on mode
     */
    private splitIntoSegments(text: string): string[] {
        switch (this.segmentMode) {
            case "line":
                return text.split(/\r?\n/);
            case "paragraph":
                // Split by double newlines (paragraphs)
                return text.split(/\r?\n\r?\n/).filter((s) => s.trim());
            case "none":
                return [text];
            default:
                return text.split(/\r?\n\r?\n/);
        }
    }

    /**
     * Join segments back together
     */
    private joinSegments(segments: string[]): string {
        switch (this.segmentMode) {
            case "line":
                return segments.join("\n");
            case "paragraph":
                return segments.join("\n\n");
            case "none":
                return segments.join("");
            default:
                return segments.join("\n\n");
        }
    }

    /**
     * Translate a plain text document
     */
    async translate(
        document: Document,
        onProgress?: ProgressCallback
    ): Promise<Document> {
        const content = document.getText();

        // Step 1: Split into segments
        const segments = this.splitIntoSegments(content);

        // Step 2: Generate glossary if enabled
        if (this.config.generateGlossary && this.glossaryAgent) {
            onProgress?.({ stage: "glossary", progress: 0 });
            await this.generateGlossaryFromSegments(segments);
            onProgress?.({ stage: "glossary", progress: 100 });
        }

        // Step 3: Create translation agent
        // For TXT, chunkSize represents segments per batch
        const segmentsPerChunk = Math.max(1, Math.floor((this.config.chunkSize ?? 5000) / 250)); // ~250 bytes per segment avg
        console.log({segmentsPerChunk, chunkSize: this.config.chunkSize})
        const agent = new SegmentsTranslateAgent({
            ...this.getAgentConfig(),
            targetLanguage: this.config.targetLanguage,
            glossaryDict: this.glossaryDict,
            chunkSize: segmentsPerChunk,
        });

        // Step 4: Translate segments with progress
        onProgress?.({ stage: "translating", progress: 0 });

        const translations = await agent.translateSegmentsWithProgress(
            segments,
            (progress, completed, total) => {
                onProgress?.({
                    stage: "translating",
                    progress,
                    currentChunk: completed,
                    totalChunks: total,
                });
            }
        );

        // Step 5: Apply insert mode
        const resultSegments = segments.map((original, i) => {
            const translated = translations[i] ?? original;
            return this.applyInsertMode(original, translated);
        });

        // Step 6: Join back together
        const translatedContent = this.joinSegments(resultSegments);

        onProgress?.({ stage: "complete", progress: 100 });

        // Create output document
        const result = Document.fromBytes(
            Buffer.from(translatedContent, "utf-8"),
            document.suffix,
            document.stem ? `${document.stem}_translated` : undefined
        );

        return result;
    }
}
