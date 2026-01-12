/**
 * Glossary Agent
 * Extracts and translates key terms to build a glossary
 * Ported from Python docutranslate/agents/glossary_agent.py
 */

import { Agent, AgentConfig, AgentResultError } from "./agent";

// =============================================================================
// TYPES
// =============================================================================

export interface GlossaryAgentConfig extends AgentConfig {
    targetLanguage: string;
    maxTerms?: number;
}

export interface GlossaryEntry {
    original: string;
    translated: string;
}

// =============================================================================
// PROMPTS
// =============================================================================

function generateSystemPrompt(targetLanguage: string): string {
    return `You are a terminology extraction expert. Your task is to:
1. Extract important technical terms, proper nouns, and domain-specific vocabulary from the text
2. Translate each term to ${targetLanguage}
3. Return a JSON object mapping original terms to translations

RULES:
- Return ONLY a valid JSON object like {"term1": "translation1", "term2": "translation2"}
- Focus on technical terms, product names, acronyms, and specialized vocabulary
- Do NOT include common words or phrases
- Limit to the most important 20-30 terms
- Be consistent with terminology across similar terms
- Do not add explanations or comments`;
}

function generateUserPrompt(text: string): string {
    return `Extract and translate key terminology from this text:\n\n${text}`;
}

// =============================================================================
// GLOSSARY AGENT
// =============================================================================

export class GlossaryAgent extends Agent {
    private targetLanguage: string;
    private maxTerms: number;

    constructor(config: GlossaryAgentConfig) {
        super(config);
        this.targetLanguage = config.targetLanguage;
        this.maxTerms = config.maxTerms ?? 30;
    }

    /**
     * Parse JSON response into glossary
     */
    private parseResponse(response: string): Record<string, string> {
        let jsonStr = response.trim();

        // Remove markdown code blocks if present
        if (jsonStr.startsWith("```json")) {
            jsonStr = jsonStr.slice(7);
        }
        if (jsonStr.startsWith("```")) {
            jsonStr = jsonStr.slice(3);
        }
        if (jsonStr.endsWith("```")) {
            jsonStr = jsonStr.slice(0, -3);
        }
        jsonStr = jsonStr.trim();

        try {
            const parsed = JSON.parse(jsonStr);

            if (typeof parsed !== "object" || Array.isArray(parsed)) {
                throw new AgentResultError("Response is not a JSON object");
            }

            // Validate and clean
            const result: Record<string, string> = {};
            for (const [key, value] of Object.entries(parsed)) {
                if (typeof key === "string" && key.trim()) {
                    result[key.trim()] = String(value ?? "");
                }
            }

            return result;
        } catch (error) {
            console.warn("Failed to parse glossary response:", error);
            return {};
        }
    }

    /**
     * Extract glossary from a single text
     */
    async extractGlossary(text: string): Promise<Record<string, string>> {
        if (!text.trim()) {
            return {};
        }

        const systemPrompt = generateSystemPrompt(this.targetLanguage);
        const userPrompt = generateUserPrompt(text);

        try {
            const response = await this.sendPrompt(userPrompt, systemPrompt);
            return this.parseResponse(response.content);
        } catch (error) {
            console.error("Error extracting glossary:", error);
            return {};
        }
    }

    /**
     * Extract glossary from multiple text segments
     */
    async extractGlossaryFromSegments(segments: string[]): Promise<Record<string, string>> {
        // Combine segments (limit to avoid token limits)
        const combinedText = segments
            .filter((s) => s.trim())
            .slice(0, 50) // Limit number of segments
            .join("\n\n");

        if (combinedText.length > 10000) {
            // Split into chunks for very large texts
            const midpoint = combinedText.length / 2;
            const firstHalf = combinedText.slice(0, midpoint);
            const secondHalf = combinedText.slice(midpoint);

            const [glossary1, glossary2] = await Promise.all([
                this.extractGlossary(firstHalf),
                this.extractGlossary(secondHalf),
            ]);

            // Merge glossaries
            return { ...glossary1, ...glossary2 };
        }

        return this.extractGlossary(combinedText);
    }

    /**
     * Merge multiple glossaries, keeping first occurrence
     */
    static mergeGlossaries(...glossaries: Record<string, string>[]): Record<string, string> {
        const merged: Record<string, string> = {};

        for (const glossary of glossaries) {
            for (const [key, value] of Object.entries(glossary)) {
                const lowerKey = key.toLowerCase();
                // Only add if not already present
                if (!Object.keys(merged).some((k) => k.toLowerCase() === lowerKey)) {
                    merged[key] = value;
                }
            }
        }

        return merged;
    }
}
