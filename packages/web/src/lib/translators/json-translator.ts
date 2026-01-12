/**
 * JSON Translator
 * Translates JSON documents by extracting and translating string values
 * Ported from Python docutranslate/translator/ai_translator/json_translator.py
 */

import { Document } from "../ir/document";
import { SegmentsTranslateAgent } from "../agents/segments-agent";
import { BaseTranslator, TranslatorConfig, ProgressCallback } from "./base";

// =============================================================================
// TYPES
// =============================================================================

export interface JsonTranslatorConfig extends TranslatorConfig {
    paths?: string[]; // JSONPath-like paths to translate (e.g., ["$.items[*].name"])
    excludePaths?: string[]; // Paths to exclude from translation
}

interface JsonSegment {
    path: string;
    value: string;
}

// =============================================================================
// JSON TRANSLATOR
// =============================================================================

export class JsonTranslator extends BaseTranslator {
    private paths: string[];
    private excludePaths: string[];

    constructor(config: JsonTranslatorConfig) {
        super(config);
        this.paths = config.paths ?? [];
        this.excludePaths = config.excludePaths ?? [];
    }

    /**
     * Extract translatable strings from JSON object
     */
    private extractStrings(obj: unknown, currentPath: string = "$"): JsonSegment[] {
        const segments: JsonSegment[] = [];

        if (obj === null || obj === undefined) {
            return segments;
        }

        if (typeof obj === "string") {
            // Only include if path matches (or no paths specified)
            if (this.shouldTranslate(currentPath, obj)) {
                segments.push({ path: currentPath, value: obj });
            }
        } else if (Array.isArray(obj)) {
            obj.forEach((item, index) => {
                const itemPath = `${currentPath}[${index}]`;
                segments.push(...this.extractStrings(item, itemPath));
            });
        } else if (typeof obj === "object") {
            for (const [key, value] of Object.entries(obj)) {
                const valuePath = `${currentPath}.${key}`;
                segments.push(...this.extractStrings(value, valuePath));
            }
        }

        return segments;
    }

    /**
     * Check if a path should be translated
     */
    private shouldTranslate(path: string, value: string): boolean {
        // Skip if value looks like code, URL, or path
        if (this.isNonTranslatable(value)) {
            return false;
        }

        // Check exclude paths
        for (const excludePath of this.excludePaths) {
            if (path.includes(excludePath) || this.matchPath(path, excludePath)) {
                return false;
            }
        }

        // If specific paths are defined, check if current path matches any
        if (this.paths.length > 0) {
            return this.paths.some((p) => this.matchPath(path, p));
        }

        return true;
    }

    /**
     * Check if value is non-translatable (URL, code, etc.)
     */
    private isNonTranslatable(value: string): boolean {
        // Skip URLs
        if (/^https?:\/\//i.test(value)) return true;
        // Skip file paths
        if (/^[a-zA-Z]:\\|^\//.test(value)) return true;
        // Skip email-like strings
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true;
        // Skip short codes or IDs
        if (/^[a-zA-Z0-9_-]+$/.test(value) && value.length < 10) return true;

        return false;
    }

    /**
     * Check if path matches pattern (simplified)
     */
    private matchPath(path: string, pattern: string): boolean {
        // Simple matching - convert pattern to regex-like
        const regexPattern = pattern
            .replace(/\./g, "\\.")
            .replace(/\[\*\]/g, "\\[\\d+\\]")
            .replace(/\*/g, "[^.\\[\\]]+");

        const regex = new RegExp(`^${regexPattern}$`);
        return regex.test(path);
    }

    /**
     * Update JSON object with translations
     */
    private updateJson(obj: unknown, translations: Map<string, string>): unknown {
        if (obj === null || obj === undefined) {
            return obj;
        }

        if (typeof obj === "string") {
            return obj; // Will be handled by parent
        }

        if (Array.isArray(obj)) {
            return obj.map((item, index) => {
                if (typeof item === "string") {
                    return translations.get(`$[${index}]`) ?? item;
                }
                return this.updateJsonWithPath(item, translations, `$[${index}]`);
            });
        }

        if (typeof obj === "object") {
            const result: Record<string, unknown> = {};
            for (const [key, value] of Object.entries(obj)) {
                if (typeof value === "string") {
                    result[key] = translations.get(`$.${key}`) ?? value;
                } else {
                    result[key] = this.updateJsonWithPath(value, translations, `$.${key}`);
                }
            }
            return result;
        }

        return obj;
    }

    /**
     * Recursively update JSON with path tracking
     */
    private updateJsonWithPath(obj: unknown, translations: Map<string, string>, basePath: string): unknown {
        if (obj === null || obj === undefined) {
            return obj;
        }

        if (typeof obj === "string") {
            return translations.get(basePath) ?? obj;
        }

        if (Array.isArray(obj)) {
            return obj.map((item, index) => {
                const itemPath = `${basePath}[${index}]`;
                if (typeof item === "string") {
                    return translations.get(itemPath) ?? item;
                }
                return this.updateJsonWithPath(item, translations, itemPath);
            });
        }

        if (typeof obj === "object") {
            const result: Record<string, unknown> = {};
            for (const [key, value] of Object.entries(obj)) {
                const valuePath = `${basePath}.${key}`;
                if (typeof value === "string") {
                    result[key] = translations.get(valuePath) ?? value;
                } else {
                    result[key] = this.updateJsonWithPath(value, translations, valuePath);
                }
            }
            return result;
        }

        return obj;
    }

    /**
     * Translate a JSON document
     */
    async translate(
        document: Document,
        onProgress?: ProgressCallback
    ): Promise<Document> {
        const content = document.getText();
        let jsonObj: unknown;

        try {
            jsonObj = JSON.parse(content);
        } catch (error) {
            throw new Error(`Invalid JSON: ${error}`);
        }

        // Step 1: Extract translatable strings
        const segments = this.extractStrings(jsonObj);

        if (segments.length === 0) {
            return document; // Nothing to translate
        }

        // Step 2: Generate glossary if enabled
        if (this.config.generateGlossary && this.glossaryAgent) {
            onProgress?.({ stage: "glossary", progress: 0 });
            await this.generateGlossaryFromSegments(segments.map((s) => s.value));
            onProgress?.({ stage: "glossary", progress: 100 });
        }

        // Step 3: Create translation agent
        // For JSON, chunkSize represents bytes of translatable strings per batch
        const segmentsPerChunk = Math.max(1, Math.floor((this.config.chunkSize ?? 5000) / 200)); // ~200 bytes per JSON value avg
        const agent = new SegmentsTranslateAgent({
            ...this.getAgentConfig(),
            targetLanguage: this.config.targetLanguage,
            glossaryDict: this.glossaryDict,
            chunkSize: segmentsPerChunk,
        });

        // Step 4: Translate segments with progress
        onProgress?.({ stage: "translating", progress: 0 });

        const translatedValues = await agent.translateSegmentsWithProgress(
            segments.map((s) => s.value),
            (progress, completed, total) => {
                onProgress?.({
                    stage: "translating",
                    progress,
                    currentChunk: completed,
                    totalChunks: total,
                });
            }
        );

        // Step 5: Build translations map
        const translations = new Map<string, string>();
        segments.forEach((seg, i) => {
            const translated = translatedValues[i] ?? seg.value;
            translations.set(seg.path, this.applyInsertMode(seg.value, translated));
        });

        // Step 6: Update JSON
        const translatedJson = this.updateJsonWithPath(jsonObj, translations, "$");
        const translatedContent = JSON.stringify(translatedJson, null, 2);

        onProgress?.({ stage: "complete", progress: 100 });

        // Create output document
        return Document.fromBytes(
            Buffer.from(translatedContent, "utf-8"),
            ".json",
            document.stem ? `${document.stem}_translated` : undefined
        );
    }
}
