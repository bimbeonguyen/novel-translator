/**
 * Segments Translate Agent
 * Translates arrays of text segments using JSON-based prompts
 * Ported from Python docutranslate/agents/segments_agent.py
 */

import { Agent, AgentConfig, AgentResultError, PartialAgentResultError } from "./agent";

// =============================================================================
// TYPES
// =============================================================================

export interface SegmentsAgentConfig extends AgentConfig {
    targetLanguage: string;
    glossaryDict?: Record<string, string>;
    chunkSize?: number; // Max segments per chunk
}

export interface SegmentChunk {
    segments: string[];
    startIndex: number;
}

// =============================================================================
// PROMPTS
// =============================================================================

function generateSystemPrompt(targetLanguage: string, glossary?: Record<string, string>): string {
    let prompt = `You are a professional translator. Translate the given JSON array of text segments to ${targetLanguage}.

IMPORTANT RULES:
1. Return ONLY a valid JSON array of translated strings
2. Maintain the same array length and order as input
3. Preserve any formatting, placeholders, or special characters
4. Do not add explanations or comments
5. Keep technical terms, code, and proper nouns as appropriate`;

    if (glossary && Object.keys(glossary).length > 0) {
        const glossaryStr = Object.entries(glossary)
            .map(([k, v]) => `"${k}" → "${v}"`)
            .join("\n");
        prompt += `\n\nGLOSSARY (use these translations for consistency):\n${glossaryStr}`;
    }

    return prompt;
}

function generateUserPrompt(segments: string[]): string {
    return JSON.stringify(segments, null, 2);
}

// =============================================================================
// SEGMENTS AGENT
// =============================================================================

export class SegmentsTranslateAgent extends Agent {
    private targetLanguage: string;
    private glossaryDict: Record<string, string>;
    private chunkSize: number;

    constructor(config: SegmentsAgentConfig) {
        super(config);
        this.targetLanguage = config.targetLanguage;
        this.glossaryDict = config.glossaryDict ?? {};
        this.chunkSize = config.chunkSize ?? 20;
    }

    /**
     * Update glossary dictionary
     */
    updateGlossary(glossary: Record<string, string>): void {
        this.glossaryDict = { ...this.glossaryDict, ...glossary };
    }

    /**
     * Split segments into chunks
     */
    private chunkSegments(segments: string[]): SegmentChunk[] {
        const chunks: SegmentChunk[] = [];

        console.log(this.chunkSize)
        for (let i = 0; i < segments.length; i += this.chunkSize) {
            chunks.push({
                segments: segments.slice(i, i + this.chunkSize),
                startIndex: i,
            });
        }

        return chunks;
    }

    /**
     * Parse JSON response, with fallback for malformed JSON
     */
    private parseResponse(response: string, expectedLength: number): string[] {
        // Try to extract JSON array from response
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

            if (!Array.isArray(parsed)) {
                throw new AgentResultError("Response is not an array");
            }

            // Validate and convert to strings
            const result = parsed.map((item) => {
                if (typeof item === "string") return item;
                if (item === null || item === undefined) return "";
                return String(item);
            });

            // Check length
            if (result.length !== expectedLength) {
                console.warn(
                    `Response length mismatch: expected ${expectedLength}, got ${result.length}`
                );
                // Pad or truncate to match expected length
                while (result.length < expectedLength) {
                    result.push("");
                }
                return result.slice(0, expectedLength);
            }

            return result;
        } catch (error) {
            // Try to repair JSON
            try {
                // Common fixes: missing brackets, trailing commas
                if (!jsonStr.startsWith("[")) jsonStr = "[" + jsonStr;
                if (!jsonStr.endsWith("]")) jsonStr = jsonStr + "]";
                jsonStr = jsonStr.replace(/,\s*]/g, "]"); // Remove trailing commas

                const repaired = JSON.parse(jsonStr);
                if (Array.isArray(repaired)) {
                    return repaired.map((item) => String(item ?? ""));
                }
            } catch {
                // Failed to repair
            }

            throw new AgentResultError(`Failed to parse response as JSON: ${error}`);
        }
    }

    /**
     * Translate a single chunk
     */
    private async translateChunk(chunk: SegmentChunk): Promise<string[]> {
        const systemPrompt = generateSystemPrompt(this.targetLanguage, this.glossaryDict);
        const userPrompt = generateUserPrompt(chunk.segments);

        const response = await this.sendPrompt(userPrompt, systemPrompt);
        return this.parseResponse(response.content, chunk.segments.length);
    }

    /**
     * Translate all segments
     */
    async translateSegments(segments: string[]): Promise<string[]> {
        if (segments.length === 0) {
            return [];
        }

        // Filter out empty segments but track their positions
        const nonEmptyIndices: number[] = [];
        const nonEmptySegments: string[] = [];

        segments.forEach((seg, idx) => {
            if (seg.trim()) {
                nonEmptyIndices.push(idx);
                nonEmptySegments.push(seg);
            }
        });

        // Chunk and translate
        const chunks = this.chunkSegments(nonEmptySegments);
        const translatedChunks: string[][] = [];

        for (const chunk of chunks) {
            try {
                const translated = await this.translateChunk(chunk);
                translatedChunks.push(translated);
            } catch (error) {
                console.error(`Error translating chunk at ${chunk.startIndex}:`, error);
                // Fallback to original segments
                translatedChunks.push(chunk.segments);
            }
        }

        // Flatten translated chunks
        const translatedNonEmpty = translatedChunks.flat();

        // Reconstruct full array with empty segments preserved
        const result: string[] = [...segments];
        nonEmptyIndices.forEach((originalIdx, translatedIdx) => {
            if (translatedIdx < translatedNonEmpty.length) {
                result[originalIdx] = translatedNonEmpty[translatedIdx];
            }
        });

        return result;
    }

    /**
     * Translate segments async with progress callback
     */
    async translateSegmentsWithProgress(
        segments: string[],
        onProgress?: (progress: number, completed: number, total: number) => void
    ): Promise<string[]> {
        if (segments.length === 0) {
            return [];
        }

        const chunks = this.chunkSegments(segments);
        const translatedChunks: string[][] = [];
        let completed = 0;

        for (const chunk of chunks) {
            try {
                const translated = await this.translateChunk(chunk);
                translatedChunks.push(translated);
            } catch (error) {
                console.error(`Error translating chunk:`, error);
                translatedChunks.push(chunk.segments);
            }

            completed++;
            const progress = Math.round((completed / chunks.length) * 100);
            onProgress?.(progress, completed, chunks.length);
        }

        return translatedChunks.flat();
    }
}
