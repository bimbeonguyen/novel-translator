/**
 * HTML Translator
 * Translates HTML documents while preserving structure and attributes
 * Ported from Python docutranslate/translator/ai_translator/html_translator.py
 */

import { Document } from "../ir/document";
import { SegmentsTranslateAgent } from "../agents/segments-agent";
import { BaseTranslator, TranslatorConfig, ProgressCallback } from "./base";
import * as cheerio from "cheerio";

// =============================================================================
// TYPES
// =============================================================================

export interface HtmlTranslatorConfig extends TranslatorConfig {
    translateAttributes?: boolean; // Translate alt, title, placeholder, etc.
    excludeSelectors?: string[]; // CSS selectors to exclude
}

interface HtmlSegment {
    type: "text" | "attribute";
    selector: string;
    attrName?: string;
    value: string;
    index: number;
}

// =============================================================================
// HTML TRANSLATOR
// =============================================================================

export class HtmlTranslator extends BaseTranslator {
    private translateAttributes: boolean;
    private excludeSelectors: string[];
    private translatableAttributes = ["alt", "title", "placeholder", "aria-label", "aria-description"];

    constructor(config: HtmlTranslatorConfig) {
        super(config);
        this.translateAttributes = config.translateAttributes ?? true;
        this.excludeSelectors = config.excludeSelectors ?? ["script", "style", "code", "pre", "noscript"];
    }

    /**
     * Extract translatable text from HTML
     */
    private extractSegments($: cheerio.CheerioAPI): HtmlSegment[] {
        const segments: HtmlSegment[] = [];
        let textIndex = 0;

        // Build exclude selector
        const excludeSelector = this.excludeSelectors.join(", ");

        // Extract text nodes
        $("body")
            .find("*")
            .addBack()
            .contents()
            .filter((_, el) => {
                // Check if text node
                if (el.type !== "text") return false;

                // Check if inside excluded element
                const $parent = $(el).parent();
                if ($parent.is(excludeSelector)) return false;
                if ($parent.closest(excludeSelector).length > 0) return false;

                return true;
            })
            .each((_, el) => {
                const text = (el as unknown as { data: string }).data?.trim();
                if (text && text.length > 0) {
                    const $parent = $(el).parent();
                    const selector = this.getSelector($, $parent);

                    segments.push({
                        type: "text",
                        selector,
                        value: text,
                        index: textIndex++,
                    });
                }
            });

        // Extract translatable attributes
        if (this.translateAttributes) {
            $("body")
                .find("*")
                .each((_, el) => {
                    const $el = $(el);

                    // Skip excluded elements
                    if ($el.is(excludeSelector)) return;
                    if ($el.closest(excludeSelector).length > 0) return;

                    for (const attrName of this.translatableAttributes) {
                        const attrValue = $el.attr(attrName);
                        if (attrValue && attrValue.trim()) {
                            const selector = this.getSelector($, $el);

                            segments.push({
                                type: "attribute",
                                selector,
                                attrName,
                                value: attrValue.trim(),
                                index: textIndex++,
                            });
                        }
                    }
                });
        }

        return segments;
    }

    /**
     * Generate a CSS selector for an element
     */
    private getSelector($: cheerio.CheerioAPI, $el: cheerio.Cheerio<cheerio.Element>): string {
        const el = $el[0];
        if (!el || el.type !== "tag") return "";

        const parts: string[] = [];
        let current = el;

        while (current && current.type === "tag") {
            const $current = $(current);
            let selector = current.name;

            // Add id if present
            const id = $current.attr("id");
            if (id) {
                selector = `#${id}`;
                parts.unshift(selector);
                break; // ID is unique, no need to go further
            }

            // Add class
            const className = $current.attr("class");
            if (className) {
                const firstClass = className.split(/\s+/)[0];
                selector += `.${firstClass}`;
            }

            // Add nth-child if needed
            const siblings = $current.siblings(current.name).addBack();
            if (siblings.length > 1) {
                const index = siblings.index($current) + 1;
                selector += `:nth-child(${index})`;
            }

            parts.unshift(selector);
            current = $current.parent()[0] as cheerio.Element;
        }

        return parts.join(" > ");
    }

    /**
     * Translate an HTML document
     */
    async translate(
        document: Document,
        onProgress?: ProgressCallback
    ): Promise<Document> {
        const content = document.getText();
        const $ = cheerio.load(content);

        // Step 1: Extract segments
        const segments = this.extractSegments($);

        if (segments.length === 0) {
            return document;
        }

        // Step 2: Generate glossary if enabled
        if (this.config.generateGlossary && this.glossaryAgent) {
            onProgress?.({ stage: "glossary", progress: 0 });
            await this.generateGlossaryFromSegments(segments.map((s) => s.value));
            onProgress?.({ stage: "glossary", progress: 100 });
        }

        // Step 3: Create translation agent
        // For HTML, chunkSize represents max bytes of text content per batch
        const segmentsPerChunk = Math.max(1, Math.floor((this.config.chunkSize ?? 5000) / 200)); // ~200 bytes per text segment avg
        const agent = new SegmentsTranslateAgent({
            ...this.getAgentConfig(),
            targetLanguage: this.config.targetLanguage,
            glossaryDict: this.glossaryDict,
            chunkSize: segmentsPerChunk,
        });

        // Step 4: Translate with progress
        onProgress?.({ stage: "translating", progress: 0 });

        const translations = await agent.translateSegmentsWithProgress(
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

        // Step 5: Update HTML
        // We need to update in reverse order to preserve indices
        const sortedSegments = [...segments].sort((a, b) => b.index - a.index);

        for (let i = 0; i < sortedSegments.length; i++) {
            const seg = sortedSegments[i];
            const originalIdx = segments.indexOf(seg);
            const translated = translations[originalIdx] ?? seg.value;
            const finalText = this.applyInsertMode(seg.value, translated);

            if (seg.type === "text") {
                // Update text content - find text nodes and replace
                // This is simplified - in production would need more robust approach
                const html = $.html();
                const updated = html.replace(seg.value, finalText);
                $.root().html(updated);
            } else if (seg.type === "attribute" && seg.attrName) {
                $(seg.selector).attr(seg.attrName, finalText);
            }
        }

        const translatedContent = $.html();

        onProgress?.({ stage: "complete", progress: 100 });

        return Document.fromBytes(
            Buffer.from(translatedContent, "utf-8"),
            ".html",
            document.stem ? `${document.stem}_translated` : undefined
        );
    }
}
