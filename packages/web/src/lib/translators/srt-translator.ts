/**
 * SRT Subtitle Translator
 * Translates SRT subtitle files while preserving timing
 * Ported from Python docutranslate/translator/ai_translator/srt_translator.py
 */

import { Document } from "../ir/document";
import { SegmentsTranslateAgent } from "../agents/segments-agent";
import { BaseTranslator, TranslatorConfig, ProgressCallback } from "./base";

// =============================================================================
// TYPES
// =============================================================================

interface SrtEntry {
    index: number;
    timecode: string;
    text: string;
}

// =============================================================================
// SRT TRANSLATOR
// =============================================================================

export class SrtTranslator extends BaseTranslator {
    constructor(config: TranslatorConfig) {
        super(config);
    }

    /**
     * Parse SRT content into entries
     */
    private parseSrt(content: string): SrtEntry[] {
        const entries: SrtEntry[] = [];
        const blocks = content.trim().split(/\r?\n\r?\n/);

        for (const block of blocks) {
            const lines = block.split(/\r?\n/).filter((l) => l.trim());
            if (lines.length < 3) continue;

            const index = parseInt(lines[0], 10);
            const timecode = lines[1];
            const text = lines.slice(2).join("\n");

            if (!isNaN(index) && timecode.includes("-->")) {
                entries.push({ index, timecode, text });
            }
        }

        return entries;
    }

    /**
     * Format entries back to SRT
     */
    private formatSrt(entries: SrtEntry[]): string {
        return entries
            .map((entry) => `${entry.index}\n${entry.timecode}\n${entry.text}`)
            .join("\n\n");
    }

    /**
     * Translate an SRT document
     */
    async translate(
        document: Document,
        onProgress?: ProgressCallback
    ): Promise<Document> {
        const content = document.getText();
        const entries = this.parseSrt(content);

        if (entries.length === 0) {
            return document;
        }

        // Extract text for translation
        const texts = entries.map((e) => e.text);

        // Generate glossary if enabled
        if (this.config.generateGlossary && this.glossaryAgent) {
            onProgress?.({ stage: "glossary", progress: 0 });
            await this.generateGlossaryFromSegments(texts);
            onProgress?.({ stage: "glossary", progress: 100 });
        }

        // Create translation agent
        // For SRT, chunkSize represents subtitle entries per batch
        const entriesPerChunk = Math.max(1, Math.floor((this.config.chunkSize ?? 5000) / 150)); // ~150 bytes per subtitle avg
        const agent = new SegmentsTranslateAgent({
            ...this.getAgentConfig(),
            targetLanguage: this.config.targetLanguage,
            glossaryDict: this.glossaryDict,
            chunkSize: entriesPerChunk,
        });

        // Translate with progress
        onProgress?.({ stage: "translating", progress: 0 });

        const translations = await agent.translateSegmentsWithProgress(
            texts,
            (progress, completed, total) => {
                onProgress?.({
                    stage: "translating",
                    progress,
                    currentChunk: completed,
                    totalChunks: total,
                });
            }
        );

        // Update entries with translations
        const translatedEntries = entries.map((entry, i) => ({
            ...entry,
            text: this.applyInsertMode(entry.text, translations[i] ?? entry.text),
        }));

        const translatedContent = this.formatSrt(translatedEntries);

        onProgress?.({ stage: "complete", progress: 100 });

        return Document.fromBytes(
            Buffer.from(translatedContent, "utf-8"),
            ".srt",
            document.stem ? `${document.stem}_translated` : undefined
        );
    }
}
