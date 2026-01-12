/**
 * Character Agent
 * Extracts character information from novels/fiction for translation context
 */

import OpenAI from "openai";
import { Agent, AgentConfig } from "./agent";

// =============================================================================
// TYPES
// =============================================================================

export interface Character {
    name: string;
    translatedName?: string;
    aliases: string[];
    role: string;
    relationships: string[];
}

export interface CharacterContext {
    characters: Character[];
    factions: Array<{ name: string; translated?: string; description?: string }>;
    locations: Array<{ name: string; translated?: string }>;
    terminology: Array<{ term: string; translation: string; explanation?: string }>;
    summary: string;
    genre: string;
}

export interface CharacterAgentConfig extends AgentConfig {
    targetLanguage: string;
    maxSampleSize?: number; // Max bytes for sampling large files
}

// =============================================================================
// PROMPTS
// =============================================================================

const CHARACTER_EXTRACTION_PROMPT = `You are an expert novel analyst. Analyze the provided text and extract comprehensive character and world-building information.

Your task:
1. Identify ALL character names (main and supporting)
2. Find all aliases, nicknames, titles for each character
3. Determine relationships between characters (family, friends, enemies, etc.)
4. Extract faction/organization names
5. Extract important location names
6. Identify key terminology specific to the story (martial arts moves, magic systems, etc.)
7. Write a brief 2-3 sentence summary of the story setting

Return a JSON object with this structure:
{
  "characters": [
    {
      "name": "Original name in source language",
      "translatedName": "Suggested translation/romanization",
      "aliases": ["alias1", "alias2"],
      "role": "Brief role description",
      "relationships": ["Relationship description 1", "..."]
    }
  ],
  "factions": [
    {"name": "Original", "translated": "Translation", "description": "Brief desc"}
  ],
  "locations": [
    {"name": "Original", "translated": "Translation"}
  ],
  "terminology": [
    {"term": "Original term", "translation": "Translated term", "explanation": "Brief explanation"}
  ],
  "summary": "Brief story summary",
  "genre": "fiction genre (wuxia, fantasy, romance, etc.)"
}

IMPORTANT:
- Be thorough - include even minor characters
- Keep aliases separate from names
- For CJK names, provide both characters and romanization
- Maintain consistency in translations
- Mark unclear relationships with "possibly"`;

// =============================================================================
// CHARACTER AGENT
// =============================================================================

export class CharacterAgent extends Agent {
    private targetLanguage: string;
    private maxSampleSize: number;

    constructor(config: CharacterAgentConfig) {
        super(config);
        this.targetLanguage = config.targetLanguage;
        this.maxSampleSize = config.maxSampleSize ?? 100000; // ~100KB default
    }

    /**
     * Get OpenAI client for direct API calls
     */
    protected get openaiClient(): OpenAI {
        return this.client;
    }

    /**
     * Get model ID
     */
    protected get model(): string {
        return this.config.modelId;
    }

    /**
     * Extract characters from document text
     */
    async extractCharacters(
        text: string,
        onProgress?: (message: string) => void
    ): Promise<CharacterContext> {
        onProgress?.("Analyzing document for character extraction...");

        // If text is too large, use sampling
        const sampleText = text.length > this.maxSampleSize
            ? this.sampleText(text)
            : text;

        if (text.length > this.maxSampleSize) {
            onProgress?.(`Document too large (${Math.round(text.length / 1024)}KB), using representative sample...`);
        }

        try {
            const response = await this.openaiClient.chat.completions.create({
                model: this.model,
                messages: [
                    {
                        role: "system",
                        content: CHARACTER_EXTRACTION_PROMPT + `\n\nTarget translation language: ${this.targetLanguage}`,
                    },
                    {
                        role: "user",
                        content: `Please analyze this text and extract all character information:\n\n${sampleText}`,
                    },
                ],
                temperature: 0.3,
                response_format: { type: "json_object" },
            });

            const content = response.choices[0]?.message?.content;
            if (!content) {
                throw new Error("No response from AI");
            }

            const result = JSON.parse(content) as CharacterContext;
            onProgress?.(`Found ${result.characters.length} characters, ${result.factions.length} factions`);

            return result;
        } catch (error) {
            console.error("Character extraction error:", error);
            // Return empty context on error
            return {
                characters: [],
                factions: [],
                locations: [],
                terminology: [],
                summary: "",
                genre: "unknown",
            };
        }
    }

    /**
     * Sample text from large documents
     * Takes beginning, middle, and end portions
     */
    private sampleText(text: string): string {
        const partSize = Math.floor(this.maxSampleSize / 3);
        const midStart = Math.floor(text.length / 2) - Math.floor(partSize / 2);

        const beginning = text.slice(0, partSize);
        const middle = text.slice(midStart, midStart + partSize);
        const end = text.slice(-partSize);

        return `[BEGINNING OF DOCUMENT]\n${beginning}\n\n[MIDDLE OF DOCUMENT]\n${middle}\n\n[END OF DOCUMENT]\n${end}`;
    }

    /**
     * Merge character contexts from multiple chunks
     */
    static mergeContexts(contexts: CharacterContext[]): CharacterContext {
        const merged: CharacterContext = {
            characters: [],
            factions: [],
            locations: [],
            terminology: [],
            summary: "",
            genre: "unknown",
        };

        const charMap = new Map<string, Character>();
        const factionNames: string[] = [];
        const locationNames: string[] = [];
        const termMap = new Map<string, { term: string; translation: string; explanation?: string }>();

        for (const ctx of contexts) {
            // Merge characters
            for (const char of ctx.characters) {
                const existing = charMap.get(char.name);
                if (existing) {
                    // Merge aliases
                    const allAliases = [...existing.aliases, ...char.aliases];
                    existing.aliases = allAliases.filter((v, i, a) => a.indexOf(v) === i);
                    // Merge relationships
                    const allRels = [...existing.relationships, ...char.relationships];
                    existing.relationships = allRels.filter((v, i, a) => a.indexOf(v) === i);
                } else {
                    charMap.set(char.name, { ...char });
                }
            }

            // Merge factions
            for (const faction of ctx.factions) {
                if (!factionNames.includes(faction.name)) {
                    factionNames.push(faction.name);
                    merged.factions.push(faction);
                }
            }

            // Merge locations
            for (const loc of ctx.locations) {
                if (!locationNames.includes(loc.name)) {
                    locationNames.push(loc.name);
                    merged.locations.push(loc);
                }
            }

            // Merge terminology
            for (const term of ctx.terminology) {
                if (!termMap.has(term.term)) {
                    termMap.set(term.term, term);
                }
            }

            // Take first non-empty summary and genre
            if (!merged.summary && ctx.summary) merged.summary = ctx.summary;
            if (merged.genre === "unknown" && ctx.genre) merged.genre = ctx.genre;
        }

        merged.characters = Array.from(charMap.values());
        merged.terminology = Array.from(termMap.values());

        return merged;
    }

    /**
     * Format character context as system prompt for translation
     */
    static formatAsSystemPrompt(context: CharacterContext): string {
        if (context.characters.length === 0 && context.terminology.length === 0) {
            return "";
        }

        let prompt = "## Document Context\n\n";

        if (context.summary) {
            prompt += `**Summary**: ${context.summary}\n`;
            prompt += `**Genre**: ${context.genre}\n\n`;
        }

        if (context.characters.length > 0) {
            prompt += "### Characters\n";
            for (const char of context.characters) {
                prompt += `- **${char.name}**`;
                if (char.translatedName) prompt += ` → ${char.translatedName}`;
                if (char.aliases.length > 0) prompt += ` (aliases: ${char.aliases.join(", ")})`;
                prompt += `: ${char.role}`;
                if (char.relationships.length > 0) {
                    prompt += ` [${char.relationships.join("; ")}]`;
                }
                prompt += "\n";
            }
            prompt += "\n";
        }

        if (context.factions.length > 0) {
            prompt += "### Factions/Organizations\n";
            for (const faction of context.factions) {
                prompt += `- **${faction.name}**`;
                if (faction.translated) prompt += ` → ${faction.translated}`;
                if (faction.description) prompt += `: ${faction.description}`;
                prompt += "\n";
            }
            prompt += "\n";
        }

        if (context.terminology.length > 0) {
            prompt += "### Terminology\n";
            for (const term of context.terminology) {
                prompt += `- **${term.term}** → ${term.translation}`;
                if (term.explanation) prompt += ` (${term.explanation})`;
                prompt += "\n";
            }
            prompt += "\n";
        }

        prompt += "\n**Important**: Use these translations consistently throughout.";

        return prompt;
    }
}
