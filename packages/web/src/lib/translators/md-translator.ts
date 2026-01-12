/**
 * Markdown Translator
 * Translates markdown documents while preserving formatting
 * Ported from Python docutranslate/translator/ai_translator/md_translator.py
 */

import { Document, MarkdownDocument } from "../ir/document";
import { MarkdownTranslateAgent } from "../agents/markdown-agent";
import { BaseTranslator, TranslatorConfig, ProgressCallback } from "./base";
import { splitMarkdownWithLayout, joinMarkdownWithLayout } from "../utils/markdown-splitter";

// =============================================================================
// TYPES
// =============================================================================

export interface MarkdownTranslatorConfig extends TranslatorConfig {
    maxChunkBytes?: number;
}

// =============================================================================
// MARKDOWN TRANSLATOR
// =============================================================================

export class MarkdownTranslator extends BaseTranslator {
    constructor(config: TranslatorConfig) {
        super(config);
    }

    /**
     * Get chunk size (bytes) from config
     */
    private get chunkBytes(): number {
        return this.config.chunkSize ?? 5000;
    }

    /**
     * Translate a markdown document
     */
    async translate(
        document: Document,
        onProgress?: ProgressCallback
    ): Promise<Document> {
        const content = document.getText();

        // Step 1: Generate glossary if enabled
        if (this.config.generateGlossary && this.glossaryAgent) {
            onProgress?.({ stage: "glossary", progress: 0 });
            await this.generateGlossary(content);
            onProgress?.({ stage: "glossary", progress: 100 });
        }

        // Step 2: Split markdown into chunks
        const { chunks, separators } = splitMarkdownWithLayout(content, this.chunkBytes);

        // Filter out placeholder-only chunks
        const filteredChunks = chunks.filter((chunk) => !isPlaceholder(chunk));

        if (filteredChunks.length === 0) {
            return document; // Nothing to translate
        }

        // Step 3: Create translation agent
        const agent = new MarkdownTranslateAgent({
            ...this.getAgentConfig(),
            targetLanguage: this.config.targetLanguage,
            glossaryDict: this.glossaryDict,
        });

        // Step 4: Translate chunks with progress
        onProgress?.({ stage: "translating", progress: 0, currentChunk: 0, totalChunks: filteredChunks.length });

        const translatedChunks = await agent.translateChunksWithProgress(
            filteredChunks,
            (progress, completed, total) => {
                onProgress?.({
                    stage: "translating",
                    progress,
                    currentChunk: completed,
                    totalChunks: total,
                });
            }
        );

        // Step 5: Reconstruct with placeholders
        let translatedIdx = 0;
        const finalChunks = chunks.map((chunk) => {
            if (isPlaceholder(chunk)) {
                return chunk; // Keep placeholders unchanged
            }
            return translatedChunks[translatedIdx++] ?? chunk;
        });

        // Step 6: Join chunks back together
        const translatedContent = joinMarkdownWithLayout(finalChunks, separators);

        onProgress?.({ stage: "complete", progress: 100 });

        // Create output document
        return MarkdownDocument.fromString(translatedContent, document.stem ? `${document.stem}_translated` : undefined);
    }
}

/**
 * Check if text is a placeholder (e.g., <ph-xxx>)
 */
function isPlaceholder(text: string): boolean {
    return /^<ph-[a-zA-Z0-9]+>$/.test(text.trim());
}
