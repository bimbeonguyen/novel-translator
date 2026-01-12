/**
 * ASS Subtitle Translator
 * Translates ASS/SSA subtitle files while preserving styling and timing
 * Ported from Python docutranslate/translator/ai_translator/ass_translator.py
 */

import { Document } from "../ir/document";
import { SegmentsTranslateAgent } from "../agents/segments-agent";
import { BaseTranslator, TranslatorConfig, ProgressCallback } from "./base";

// =============================================================================
// TYPES
// =============================================================================

interface AssDialogue {
    lineNumber: number;
    prefix: string; // Everything before the text field
    text: string;
}

// =============================================================================
// ASS TRANSLATOR
// =============================================================================

export class AssTranslator extends BaseTranslator {
    constructor(config: TranslatorConfig) {
        super(config);
    }

    /**
     * Extract dialogue lines from ASS content
     */
    private extractDialogues(content: string): { dialogues: AssDialogue[]; lines: string[] } {
        const lines = content.split(/\r?\n/);
        const dialogues: AssDialogue[] = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // Check if it's a dialogue line
            if (line.startsWith("Dialogue:")) {
                // ASS format: Dialogue: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
                // We need to split by the 9th comma to get the text
                const parts = line.split(",");
                if (parts.length >= 10) {
                    // First 9 parts are metadata
                    const prefix = parts.slice(0, 9).join(",") + ",";
                    // Rest is the text (may contain commas)
                    const text = parts.slice(9).join(",");

                    // Remove style override tags for translation, but keep track of them
                    const cleanText = text.replace(/\{[^}]*\}/g, "");

                    if (cleanText.trim()) {
                        dialogues.push({
                            lineNumber: i,
                            prefix,
                            text: text,
                        });
                    }
                }
            }
        }

        return { dialogues, lines };
    }

    /**
     * Clean ASS formatting tags for translation
     */
    private cleanForTranslation(text: string): string {
        // Remove style override blocks like {\pos(x,y)} {\c&HFFFFFF&}
        return text.replace(/\{[^}]*\}/g, "").trim();
    }

    /**
     * Merge translation back with original formatting
     */
    private mergeWithFormatting(original: string, translated: string): string {
        // Extract formatting blocks
        const formatBlocks: string[] = [];
        const cleanOriginal = original.replace(/\{[^}]*\}/g, (match) => {
            formatBlocks.push(match);
            return "\x00";
        });

        // If no formatting, just return translated
        if (formatBlocks.length === 0) {
            return translated;
        }

        // Place initial formatting at start
        let result = "";
        let blockIdx = 0;

        // Put all formatting at the start (simplified approach)
        for (const block of formatBlocks) {
            result += block;
        }
        result += translated;

        return result;
    }

    /**
     * Translate an ASS document
     */
    async translate(
        document: Document,
        onProgress?: ProgressCallback
    ): Promise<Document> {
        const content = document.getText();
        const { dialogues, lines } = this.extractDialogues(content);

        if (dialogues.length === 0) {
            return document;
        }

        // Extract clean text for translation
        const textsForTranslation = dialogues.map((d) => this.cleanForTranslation(d.text));

        // Generate glossary if enabled
        if (this.config.generateGlossary && this.glossaryAgent) {
            onProgress?.({ stage: "glossary", progress: 0 });
            await this.generateGlossaryFromSegments(textsForTranslation);
            onProgress?.({ stage: "glossary", progress: 100 });
        }

        // Create translation agent
        // For ASS, chunkSize represents subtitle entries per batch (similar to SRT)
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
            textsForTranslation,
            (progress, completed, total) => {
                onProgress?.({
                    stage: "translating",
                    progress,
                    currentChunk: completed,
                    totalChunks: total,
                });
            }
        );

        // Update lines with translations
        const updatedLines = [...lines];

        dialogues.forEach((dialogue, i) => {
            const translated = translations[i] ?? this.cleanForTranslation(dialogue.text);
            const finalText = this.applyInsertMode(
                this.cleanForTranslation(dialogue.text),
                translated
            );

            // Merge formatting back
            const mergedText = this.mergeWithFormatting(dialogue.text, finalText);

            // Reconstruct the line
            updatedLines[dialogue.lineNumber] = dialogue.prefix + mergedText;
        });

        const translatedContent = updatedLines.join("\n");

        onProgress?.({ stage: "complete", progress: 100 });

        return Document.fromBytes(
            Buffer.from(translatedContent, "utf-8"),
            ".ass",
            document.stem ? `${document.stem}_translated` : undefined
        );
    }
}
