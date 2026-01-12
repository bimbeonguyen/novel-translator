/**
 * Markdown Translate Agent
 * Translates markdown content while preserving formatting
 * Ported from Python docutranslate/agents/markdown_agent.py
 */

import { Agent, AgentConfig } from "./agent";

// =============================================================================
// TYPES
// =============================================================================

export interface MarkdownAgentConfig extends AgentConfig {
    targetLanguage: string;
    glossaryDict?: Record<string, string>;
}

// =============================================================================
// PROMPTS
// =============================================================================

function generateSystemPrompt(targetLanguage: string, glossary?: Record<string, string>): string {
    let prompt = `You are a professional translator specializing in markdown documents. Translate the given markdown content to ${targetLanguage}.

CRITICAL RULES:
1. Preserve ALL markdown formatting (headers, lists, links, code blocks, etc.)
2. Do NOT translate content inside code blocks (\`\`\` or \`)
3. Do NOT translate URLs, file paths, or image references
4. Keep placeholder tokens like <ph-xxx> unchanged
5. Preserve line breaks and paragraph structure
6. Maintain proper markdown syntax
7. Return ONLY the translated markdown, no explanations`;

    if (glossary && Object.keys(glossary).length > 0) {
        const glossaryStr = Object.entries(glossary)
            .map(([k, v]) => `"${k}" → "${v}"`)
            .join("\n");
        prompt += `\n\nGLOSSARY (use these translations):\n${glossaryStr}`;
    }

    return prompt;
}

// =============================================================================
// MARKDOWN AGENT
// =============================================================================

export class MarkdownTranslateAgent extends Agent {
    private targetLanguage: string;
    private glossaryDict: Record<string, string>;

    constructor(config: MarkdownAgentConfig) {
        super(config);
        this.targetLanguage = config.targetLanguage;
        this.glossaryDict = config.glossaryDict ?? {};
    }

    /**
     * Update glossary dictionary
     */
    updateGlossary(glossary: Record<string, string>): void {
        this.glossaryDict = { ...this.glossaryDict, ...glossary };
    }

    /**
     * Translate a single markdown chunk
     */
    async translateChunk(chunk: string): Promise<string> {
        if (!chunk.trim()) {
            return chunk;
        }

        const systemPrompt = generateSystemPrompt(this.targetLanguage, this.glossaryDict);

        try {
            const response = await this.sendPrompt(chunk, systemPrompt);
            return response.content;
        } catch (error) {
            console.error("Error translating markdown chunk:", error);
            return chunk; // Return original on error
        }
    }

    /**
     * Translate multiple markdown chunks
     */
    async translateChunks(chunks: string[]): Promise<string[]> {
        const results: string[] = [];

        for (const chunk of chunks) {
            const translated = await this.translateChunk(chunk);
            results.push(translated);
        }

        return results;
    }

    /**
     * Translate chunks with progress callback
     */
    async translateChunksWithProgress(
        chunks: string[],
        onProgress?: (progress: number, completed: number, total: number) => void
    ): Promise<string[]> {
        const results: string[] = [];
        let completed = 0;

        for (const chunk of chunks) {
            const translated = await this.translateChunk(chunk);
            results.push(translated);

            completed++;
            const progress = Math.round((completed / chunks.length) * 100);
            onProgress?.(progress, completed, chunks.length);
        }

        return results;
    }
}
