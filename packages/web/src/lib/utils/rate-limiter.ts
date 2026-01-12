/**
 * Rate Limiter utility
 * Implements sliding window rate limiting for RPM (requests per minute) and TPM (tokens per minute)
 * Ported from Python docutranslate/agents/agent.py
 */

interface RateLimiterConfig {
    rpm?: number; // Requests per minute limit
    tpm?: number; // Tokens per minute limit
}

export class RateLimiter {
    private rpm: number;
    private tpm: number;
    private requestTimestamps: number[] = [];
    private tokenTimestamps: Array<{ time: number; tokens: number }> = [];
    private windowMs = 60000; // 1 minute in milliseconds

    constructor(config: RateLimiterConfig = {}) {
        this.rpm = config.rpm ?? 60;
        this.tpm = config.tpm ?? 100000;
    }

    /**
     * Clean up expired timestamps outside the sliding window
     */
    private cleanup(): void {
        const now = Date.now();
        const cutoff = now - this.windowMs;

        this.requestTimestamps = this.requestTimestamps.filter((t) => t > cutoff);
        this.tokenTimestamps = this.tokenTimestamps.filter((t) => t.time > cutoff);
    }

    /**
     * Get current request count in the window
     */
    private getCurrentRpm(): number {
        this.cleanup();
        return this.requestTimestamps.length;
    }

    /**
     * Get current token count in the window
     */
    private getCurrentTpm(): number {
        this.cleanup();
        return this.tokenTimestamps.reduce((sum, t) => sum + t.tokens, 0);
    }

    /**
     * Wait until rate limit allows a request
     */
    async acquire(estimatedTokens: number = 0): Promise<void> {
        while (true) {
            this.cleanup();

            const currentRpm = this.getCurrentRpm();
            const currentTpm = this.getCurrentTpm();

            // Check if we can proceed
            if (currentRpm < this.rpm && currentTpm + estimatedTokens <= this.tpm) {
                // Record this request
                this.requestTimestamps.push(Date.now());
                if (estimatedTokens > 0) {
                    this.tokenTimestamps.push({ time: Date.now(), tokens: estimatedTokens });
                }
                return;
            }

            // Calculate wait time
            let waitMs = 100; // Default small wait

            if (currentRpm >= this.rpm && this.requestTimestamps.length > 0) {
                // Wait until oldest request expires
                const oldestRequest = Math.min(...this.requestTimestamps);
                waitMs = Math.max(waitMs, oldestRequest + this.windowMs - Date.now() + 10);
            }

            if (currentTpm + estimatedTokens > this.tpm && this.tokenTimestamps.length > 0) {
                // Wait until enough tokens expire
                const oldestToken = Math.min(...this.tokenTimestamps.map((t) => t.time));
                waitMs = Math.max(waitMs, oldestToken + this.windowMs - Date.now() + 10);
            }

            // Wait
            await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 1000)));
        }
    }

    /**
     * Record actual token usage after API call
     */
    recordTokens(tokens: number): void {
        this.tokenTimestamps.push({ time: Date.now(), tokens });
    }

    /**
     * Get current usage stats
     */
    getStats(): { rpm: number; tpm: number; maxRpm: number; maxTpm: number } {
        return {
            rpm: this.getCurrentRpm(),
            tpm: this.getCurrentTpm(),
            maxRpm: this.rpm,
            maxTpm: this.tpm,
        };
    }
}
