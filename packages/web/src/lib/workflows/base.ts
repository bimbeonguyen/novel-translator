/**
 * Base Workflow class
 * Orchestrates the entire translation pipeline
 * Ported from Python docutranslate/workflow/base.py
 */

import { Document } from "../ir/document";
import { BaseTranslator, TranslatorConfig } from "../translators/base";
import { BaseExporter, ExporterConfig, ExportResult } from "../exporters/base";
import { CharacterAgent, CharacterContext } from "../agents/character-agent";

// =============================================================================
// TYPES
// =============================================================================

export interface WorkflowConfig {
    // Document info
    inputFileName: string;

    // Translation config
    translatorConfig: TranslatorConfig;

    // Exporter configs
    exporterConfigs: ExporterConfig[];

    // Options
    skipTranslate?: boolean;
    extractCharacters?: boolean;
}

export interface WorkflowResult {
    success: boolean;
    documentOriginal: Document;
    documentTranslated?: Document;
    exports: ExportResult[];
    error?: string;
    glossary?: Record<string, string>;
    characterContext?: CharacterContext;
}

export type WorkflowProgressCallback = (progress: WorkflowProgress) => void;

export interface WorkflowProgress {
    stage: "loading" | "converting" | "extracting" | "translating" | "exporting" | "complete" | "error";
    progress: number;
    message: string;
}

// =============================================================================
// BASE WORKFLOW
// =============================================================================

export abstract class BaseWorkflow {
    protected config: WorkflowConfig;
    protected documentOriginal: Document | null = null;
    protected documentTranslated: Document | null = null;
    protected translator: BaseTranslator | null = null;
    protected exporters: BaseExporter[] = [];
    protected characterContext: CharacterContext | null = null;

    constructor(config: WorkflowConfig) {
        this.config = config;
    }

    /**
     * Abstract: Read input document from bytes
     */
    abstract readBytes(content: Buffer, fileName: string): Promise<void>;

    /**
     * Abstract: Create translator instance
     */
    protected abstract createTranslator(): BaseTranslator;

    /**
     * Abstract: Create exporter instances
     */
    protected abstract createExporters(): BaseExporter[];

    /**
     * Pre-translate hook (optional override)
     */
    protected async preTranslate(): Promise<void> {
        // Override in subclasses if needed
    }

    /**
     * Post-translate hook (optional override)
     */
    protected async postTranslate(): Promise<void> {
        // Override in subclasses if needed
    }

    /**
     * Extract character context from document
     */
    protected async extractCharacterContext(
        onProgress?: WorkflowProgressCallback
    ): Promise<CharacterContext | null> {
        if (!this.config.extractCharacters || !this.documentOriginal) {
            return null;
        }

        onProgress?.({
            stage: "extracting",
            progress: 0,
            message: "Extracting character information...",
        });

        const { translatorConfig } = this.config;

        try {
            const agent = new CharacterAgent({
                baseUrl: translatorConfig.baseUrl,
                apiKey: translatorConfig.apiKey,
                modelId: translatorConfig.modelId,
                targetLanguage: translatorConfig.targetLanguage,
                maxSampleSize: 120000, // ~120KB sample for character extraction
            });

            const context = await agent.extractCharacters(
                this.documentOriginal.getText(),
                (message) => {
                    onProgress?.({
                        stage: "extracting",
                        progress: 50,
                        message,
                    });
                }
            );

            onProgress?.({
                stage: "extracting",
                progress: 100,
                message: `Found ${context.characters.length} characters, ${context.factions.length} factions`,
            });

            return context;
        } catch (error) {
            console.error("Character extraction error:", error);
            onProgress?.({
                stage: "extracting",
                progress: 100,
                message: `Character extraction failed: ${error}`,
            });
            return null;
        }
    }

    /**
     * Get additional system prompt from character context
     */
    protected getCharacterSystemPrompt(): string {
        if (!this.characterContext) {
            return "";
        }
        return CharacterAgent.formatAsSystemPrompt(this.characterContext);
    }

    /**
     * Run the translation workflow
     */
    async translate(onProgress?: WorkflowProgressCallback): Promise<void> {
        if (!this.documentOriginal) {
            throw new Error("No document loaded. Call readBytes first.");
        }

        // Character extraction (if enabled)
        if (this.config.extractCharacters) {
            this.characterContext = await this.extractCharacterContext(onProgress);
        }

        // Pre-translate hook
        await this.preTranslate();

        if (this.config.skipTranslate) {
            // Skip translation, use original as translated
            this.documentTranslated = this.documentOriginal.copy();
            onProgress?.({ stage: "translating", progress: 100, message: "Skipped translation" });
        } else {
            // Create translator with character context
            this.translator = this.createTranslator();

            // If we have character context, add it to the translator's glossary
            if (this.characterContext) {
                const contextPrompt = this.getCharacterSystemPrompt();
                // Add character names to glossary for consistency
                for (const char of this.characterContext.characters) {
                    if (char.translatedName) {
                        this.translator.setGlossary({
                            ...this.translator.getGlossary(),
                            [char.name]: char.translatedName,
                        });
                    }
                }
                // Add terminology to glossary
                for (const term of this.characterContext.terminology) {
                    this.translator.setGlossary({
                        ...this.translator.getGlossary(),
                        [term.term]: term.translation,
                    });
                }
            }

            // Translate
            onProgress?.({ stage: "translating", progress: 0, message: "Starting translation..." });

            this.documentTranslated = await this.translator.translate(
                this.documentOriginal,
                (translationProgress) => {
                    const progress = Math.round(translationProgress.progress * 0.9); // 0-90%
                    onProgress?.({
                        stage: "translating",
                        progress,
                        message: `Translating: ${translationProgress.stage} (${translationProgress.progress}%)`,
                    });
                }
            );

            onProgress?.({ stage: "translating", progress: 100, message: "Translation complete" });
        }

        // Post-translate hook
        await this.postTranslate();
    }

    /**
     * Export results to various formats
     */
    async export(onProgress?: WorkflowProgressCallback): Promise<ExportResult[]> {
        if (!this.documentTranslated) {
            throw new Error("No translated document. Call translate first.");
        }

        // Create exporters
        this.exporters = this.createExporters();

        const results: ExportResult[] = [];
        const total = this.exporters.length;

        onProgress?.({ stage: "exporting", progress: 0, message: "Starting export..." });

        for (let i = 0; i < this.exporters.length; i++) {
            const exporter = this.exporters[i];

            try {
                const result = await exporter.export(
                    this.documentOriginal!,
                    this.documentTranslated
                );
                results.push(result);
            } catch (error) {
                console.error(`Export error for ${exporter.constructor.name}:`, error);
                results.push({
                    fileType: "unknown",
                    content: Buffer.from(""),
                    error: String(error),
                });
            }

            const progress = Math.round(((i + 1) / total) * 100);
            onProgress?.({ stage: "exporting", progress, message: `Exported ${i + 1}/${total}` });
        }

        onProgress?.({ stage: "complete", progress: 100, message: "All exports complete" });

        return results;
    }

    /**
     * Run full workflow: translate + export
     */
    async run(onProgress?: WorkflowProgressCallback): Promise<WorkflowResult> {
        try {
            // Translate
            await this.translate(onProgress);

            // Export
            const exports = await this.export(onProgress);

            return {
                success: true,
                documentOriginal: this.documentOriginal!,
                documentTranslated: this.documentTranslated!,
                exports,
                glossary: this.translator?.getGlossary(),
                characterContext: this.characterContext ?? undefined,
            };
        } catch (error) {
            onProgress?.({ stage: "error", progress: 0, message: String(error) });

            return {
                success: false,
                documentOriginal: this.documentOriginal!,
                exports: [],
                error: String(error),
            };
        }
    }

    /**
     * Get original document
     */
    getOriginal(): Document | null {
        return this.documentOriginal;
    }

    /**
     * Get translated document
     */
    getTranslated(): Document | null {
        return this.documentTranslated;
    }

    /**
     * Get character context
     */
    getCharacterContext(): CharacterContext | null {
        return this.characterContext;
    }
}
