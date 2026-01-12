/**
 * Markdown Splitter utility
 * Splits markdown into chunks while preserving structure
 * Ported from Python docutranslate/utils/markdown_splitter.py
 */

const MERGE_CODE_TOKEN = "\0<!--MD_SPLIT_MERGE-->\0";

// =============================================================================
// TYPES
// =============================================================================

export interface SplitResult {
    chunks: string[];
    separators: string[];
}

// =============================================================================
// MARKDOWN SPLITTER
// =============================================================================

/**
 * Check if text is a placeholder
 */
export function isPlaceholder(text: string): boolean {
    return /^<ph-[a-zA-Z0-9]+>$/.test(text.trim());
}

/**
 * Get byte length of UTF-8 string
 */
function getByteLength(text: string): number {
    return Buffer.from(text, "utf-8").length;
}

/**
 * Split text by bytes, trying to break at word boundaries
 */
function splitTextByBytes(text: string, limit: number): string[] {
    const results: string[] = [];
    let current = "";

    const words = text.split(/(\s+)/);

    for (const word of words) {
        const combined = current + word;
        if (getByteLength(combined) <= limit) {
            current = combined;
        } else {
            if (current) results.push(current);
            current = word;
        }
    }

    if (current) results.push(current);
    return results;
}

/**
 * Split markdown into chunks while preserving layout
 */
export function splitMarkdownWithLayout(
    markdown: string,
    maxBlockSize: number = 5000
): SplitResult {
    const chunks: string[] = [];
    const separators: string[] = [];

    // Pattern to match code blocks and placeholders
    const specialPattern = /(```[\s\S]*?```|~~~[\s\S]*?~~~|<ph-[a-zA-Z0-9]+>)/g;

    // Split by special tokens
    const parts: string[] = [];
    const matches: string[] = [];
    let lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = specialPattern.exec(markdown)) !== null) {
        // Text before the special token
        if (match.index > lastIndex) {
            parts.push(markdown.slice(lastIndex, match.index));
            matches.push("");
        }
        // The special token itself
        parts.push(match[0]);
        matches.push(match[0]);
        lastIndex = match.index + match[0].length;
    }

    // Remaining text
    if (lastIndex < markdown.length) {
        parts.push(markdown.slice(lastIndex));
    }

    // Process each part
    let currentChunk = "";
    let currentSeparator = "";

    for (const part of parts) {
        // Skip empty parts
        if (!part) continue;

        // Check if this is a code block or placeholder
        const isSpecial = /^(```[\s\S]*?```|~~~[\s\S]*?~~~|<ph-[a-zA-Z0-9]+>)$/.test(part);

        if (isSpecial) {
            // Flush current chunk
            if (currentChunk.trim()) {
                chunks.push(currentChunk);
                separators.push(currentSeparator);
                currentChunk = "";
                currentSeparator = "";
            }
            // Add special as its own chunk
            chunks.push(part);
            separators.push("");
        } else {
            // Regular text - check size
            const combinedSize = getByteLength(currentChunk + part);

            if (combinedSize <= maxBlockSize) {
                currentChunk += part;
            } else {
                // Need to split
                if (currentChunk.trim()) {
                    chunks.push(currentChunk);
                    separators.push(currentSeparator);
                    currentSeparator = "";
                }

                // Check if this part alone exceeds limit
                if (getByteLength(part) > maxBlockSize) {
                    // Force split by bytes
                    const subParts = splitTextByBytes(part, maxBlockSize);
                    for (let i = 0; i < subParts.length; i++) {
                        chunks.push(subParts[i]);
                        separators.push(i < subParts.length - 1 ? MERGE_CODE_TOKEN : "");
                    }
                    currentChunk = "";
                } else {
                    currentChunk = part;
                }
            }
        }
    }

    // Flush remaining
    if (currentChunk.trim()) {
        chunks.push(currentChunk);
        separators.push("");
    }

    // Ensure separators length matches
    while (separators.length < chunks.length) {
        separators.push("");
    }

    return { chunks, separators: separators.slice(0, chunks.length) };
}

/**
 * Join chunks back together
 */
export function joinMarkdownWithLayout(chunks: string[], separators: string[]): string {
    if (chunks.length === 0) return "";

    let result = "";

    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const sep = separators[i] ?? "";

        if (i > 0) {
            const prevSep = separators[i - 1] ?? "";

            // Check for merge token
            if (prevSep === MERGE_CODE_TOKEN) {
                // Merge without separator
                result += chunk;
            } else {
                result += chunk;
            }
        } else {
            result += chunk;
        }
    }

    return result;
}
