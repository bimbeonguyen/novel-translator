/**
 * Base Translator class
 * Abstract base class for all document translators
 * Ported from Python docutranslate/translator/ai_translator/base.py
 */

import { Document } from "../ir/document";
import { GlossaryAgent } from "../agents/glossary-agent";
import { AgentConfig } from "../agents/agent";

// =============================================================================
// TYPES
// =============================================================================

export interface TranslatorConfig {
    // LLM Configuration
    baseUrl: string;
    apiKey: string;
    modelId: string;

    // Translation options
    targetLanguage: string;
    chunkSize?: number;

    // Glossary options
    generateGlossary?: boolean;
    glossaryDict?: Record<string, string>;

    // Rate limiting
    rpm?: number;
    tpm?: number;

    // Insert mode for bilingual output
    insertMode?: "replace" | "append" | "prepend";
    separator?: string;
}

export interface TranslationProgress {
    stage: "glossary" | "translating" | "complete";
    progress: number;
    currentChunk?: number;
    totalChunks?: number;
}

export type ProgressCallback = (progress: TranslationProgress) => void;

// =============================================================================
// BASE TRANSLATOR
// =============================================================================

export abstract class BaseTranslator {
    protected config: TranslatorConfig;
    protected glossaryAgent: GlossaryAgent | null = null;
    protected glossaryDict: Record<string, string> = {};

    constructor(config: TranslatorConfig) {
        this.config = {
            chunkSize: 5000,
            generateGlossary: false,
            insertMode: "replace",
            separator: "\n",
            rpm: 60,
            tpm: 100000,
            ...config,
        };

        // Initialize glossary
        if (config.glossaryDict) {
            this.glossaryDict = { ...config.glossaryDict };
        }

        // Initialize glossary agent if needed
        if (config.generateGlossary) {
            this.glossaryAgent = new GlossaryAgent({
                baseUrl: config.baseUrl,
                apiKey: config.apiKey,
                modelId: config.modelId,
                targetLanguage: config.targetLanguage,
                rpm: config.rpm,
                tpm: config.tpm,
            });
        }
    }

    /**
     * Get agent configuration from translator config
     */
    protected getAgentConfig(): AgentConfig {
        return {
            baseUrl: this.config.baseUrl,
            apiKey: this.config.apiKey,
            modelId: this.config.modelId,
            rpm: this.config.rpm,
            tpm: this.config.tpm,
        };
    }

    /**
     * Generate glossary from document content
     */
    protected async generateGlossary(text: string): Promise<Record<string, string>> {
        if (!this.glossaryAgent) {
            return this.glossaryDict;
        }

        const extracted = await this.glossaryAgent.extractGlossary(text);
        this.glossaryDict = { ...this.glossaryDict, ...extracted };
        return this.glossaryDict;
    }

    /**
     * Generate glossary from segments
     */
    protected async generateGlossaryFromSegments(segments: string[]): Promise<Record<string, string>> {
        if (!this.glossaryAgent) {
            return this.glossaryDict;
        }

        const extracted = await this.glossaryAgent.extractGlossaryFromSegments(segments);
        this.glossaryDict = { ...this.glossaryDict, ...extracted };
        return this.glossaryDict;
    }

    /**
     * Apply insert mode to combine original and translated text
     */
    protected applyInsertMode(original: string, translated: string): string {
        const { insertMode, separator } = this.config;

        switch (insertMode) {
            case "append":
                return `${original}${separator}${translated}`;
            case "prepend":
                return `${translated}${separator}${original}`;
            case "replace":
            default:
                return translated;
        }
    }

    /**
     * Get current glossary
     */
    getGlossary(): Record<string, string> {
        return { ...this.glossaryDict };
    }

    /**
     * Set glossary
     */
    setGlossary(glossary: Record<string, string>): void {
        this.glossaryDict = { ...glossary };
    }

    /**
     * Abstract method: Translate document
     */
    abstract translate(
        document: Document,
        onProgress?: ProgressCallback
    ): Promise<Document>;
}
