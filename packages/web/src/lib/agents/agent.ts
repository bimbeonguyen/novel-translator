/**
 * Base Agent class for LLM interactions
 * Uses OpenAI SDK for API calls with rate limiting and retry logic
 * Ported from Python docutranslate/agents/agent.py
 */

import OpenAI from "openai";
import { RateLimiter } from "../utils/rate-limiter";

// =============================================================================
// TYPES
// =============================================================================

export interface AgentConfig {
    baseUrl: string;
    apiKey: string;
    modelId: string;
    temperature?: number;
    maxTokens?: number;
    rpm?: number;
    tpm?: number;
    maxRetries?: number;
    systemPrompt?: string;
}

export interface AgentMessage {
    role: "system" | "user" | "assistant";
    content: string;
}

export interface AgentResponse {
    content: string;
    usage: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
}

export class AgentResultError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AgentResultError";
    }
}

export class PartialAgentResultError extends Error {
    partialResult: string;

    constructor(message: string, partialResult: string) {
        super(message);
        this.name = "PartialAgentResultError";
        this.partialResult = partialResult;
    }
}

// =============================================================================
// COUNTERS
// =============================================================================

export class TokenCounter {
    promptTokens = 0;
    completionTokens = 0;

    add(prompt: number, completion: number): void {
        this.promptTokens += prompt;
        this.completionTokens += completion;
    }

    get total(): number {
        return this.promptTokens + this.completionTokens;
    }

    reset(): void {
        this.promptTokens = 0;
        this.completionTokens = 0;
    }
}

export class ErrorCounter {
    count = 0;
    maxErrors: number;

    constructor(maxErrors: number = 10) {
        this.maxErrors = maxErrors;
    }

    increment(): void {
        this.count++;
        if (this.count >= this.maxErrors) {
            throw new Error(`Too many errors: ${this.count}`);
        }
    }

    reset(): void {
        this.count = 0;
    }
}

// =============================================================================
// BASE AGENT
// =============================================================================

export class Agent {
    protected client: OpenAI;
    protected config: AgentConfig;
    protected rateLimiter: RateLimiter;
    protected tokenCounter: TokenCounter;
    protected errorCounter: ErrorCounter;

    constructor(config: AgentConfig) {
        this.config = {
            temperature: 1,
            rpm: 60,
            tpm: 100000,
            maxRetries: 3,
            ...config,
        };

        this.client = new OpenAI({
            baseURL: this.config.baseUrl,
            apiKey: this.config.apiKey,
        });

        this.rateLimiter = new RateLimiter({
            rpm: this.config.rpm,
            tpm: this.config.tpm,
        });

        this.tokenCounter = new TokenCounter();
        this.errorCounter = new ErrorCounter();
    }

    /**
     * Send a single prompt to the LLM
     */
    async sendPrompt(
        userPrompt: string,
        systemPrompt?: string
    ): Promise<AgentResponse> {
        const messages: AgentMessage[] = [];

        // Add system prompt
        const sysPrompt = systemPrompt ?? this.config.systemPrompt;
        if (sysPrompt) {
            messages.push({ role: "system", content: sysPrompt });
        }

        // Add user prompt
        messages.push({ role: "user", content: userPrompt });

        return this.callApi(messages);
    }

    /**
     * Call the LLM API with retry and rate limiting
     */
    protected async callApi(messages: AgentMessage[]): Promise<AgentResponse> {
        let lastError: Error | null = null;

        for (let attempt = 0; attempt < (this.config.maxRetries ?? 3); attempt++) {
            try {
                // Wait for rate limit
                await this.rateLimiter.acquire();

                // Make API call
                const response = await this.client.chat.completions.create({
                    model: this.config.modelId,
                    messages: messages.map((m) => ({
                        role: m.role,
                        content: m.content,
                    })),
                    temperature: this.config.temperature,
                });

                // Extract response
                const choice = response.choices[0];
                if (!choice || !choice.message?.content) {
                    throw new AgentResultError("Empty response from LLM");
                }

                // Record token usage
                const usage = response.usage ?? {
                    prompt_tokens: 0,
                    completion_tokens: 0,
                    total_tokens: 0,
                };
                this.tokenCounter.add(usage.prompt_tokens, usage.completion_tokens);
                this.rateLimiter.recordTokens(usage.total_tokens);

                return {
                    content: choice.message.content,
                    usage: {
                        promptTokens: usage.prompt_tokens,
                        completionTokens: usage.completion_tokens,
                        totalTokens: usage.total_tokens,
                    },
                };
            } catch (error) {
                lastError = error as Error;
                this.errorCounter.increment();

                // Wait before retry with exponential backoff
                const waitTime = Math.min(1000 * Math.pow(2, attempt), 10000);
                await new Promise((resolve) => setTimeout(resolve, waitTime));
            }
        }

        throw lastError ?? new Error("Failed to call LLM API");
    }

    /**
     * Send multiple prompts in parallel with concurrency limit
     */
    async sendPrompts(
        prompts: string[],
        systemPrompt?: string,
        concurrency: number = 5
    ): Promise<AgentResponse[]> {
        const results: AgentResponse[] = [];
        const queue = [...prompts];
        const inProgress: Promise<void>[] = [];

        const processNext = async (): Promise<void> => {
            if (queue.length === 0) return;

            const prompt = queue.shift()!;
            const index = prompts.indexOf(prompt);

            try {
                const response = await this.sendPrompt(prompt, systemPrompt);
                results[index] = response;
            } catch (error) {
                results[index] = {
                    content: "",
                    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
                };
            }

            // Process next in queue
            if (queue.length > 0) {
                inProgress.push(processNext());
            }
        };

        // Start initial batch
        for (let i = 0; i < Math.min(concurrency, prompts.length); i++) {
            inProgress.push(processNext());
        }

        // Wait for all to complete
        await Promise.all(inProgress);

        return results;
    }

    /**
     * Get token usage stats
     */
    getTokenUsage(): { promptTokens: number; completionTokens: number; total: number } {
        return {
            promptTokens: this.tokenCounter.promptTokens,
            completionTokens: this.tokenCounter.completionTokens,
            total: this.tokenCounter.total,
        };
    }

    /**
     * Get rate limiter stats
     */
    getRateLimitStats(): { rpm: number; tpm: number; maxRpm: number; maxTpm: number } {
        return this.rateLimiter.getStats();
    }
}
