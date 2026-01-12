/**
 * Markdown utilities
 * Helper functions for markdown processing
 * Ported from Python docutranslate/utils/markdown_utils.py
 */

// =============================================================================
// URI MASKING
// =============================================================================

// Pattern to match URIs (URLs, file paths)
const URI_PATTERN = /(?:https?:\/\/|ftp:\/\/|file:\/\/|mailto:|tel:)[^\s<>"\[\]()]+|(?:!\[([^\]]*)\]\(([^)]+)\))|(?:\[([^\]]*)\]\(([^)]+)\))/g;

// Pattern to match code blocks
const CODE_BLOCK_PATTERN = /```[\s\S]*?```|`[^`\n]+`/g;

// Placeholder format
const PLACEHOLDER_PREFIX = "<md-uri-";
const PLACEHOLDER_SUFFIX = ">";

export interface MaskedMarkdown {
    content: string;
    uriMap: Map<string, string>;
}

/**
 * Mask URIs in markdown to prevent translation
 */
export function maskUris(markdown: string): MaskedMarkdown {
    const uriMap = new Map<string, string>();
    let counter = 0;

    // First, protect code blocks
    const codeBlocks: string[] = [];
    let content = markdown.replace(CODE_BLOCK_PATTERN, (match) => {
        const placeholder = `<md-code-${codeBlocks.length}>`;
        codeBlocks.push(match);
        return placeholder;
    });

    // Now mask URIs
    content = content.replace(URI_PATTERN, (match) => {
        const placeholder = `${PLACEHOLDER_PREFIX}${counter}${PLACEHOLDER_SUFFIX}`;
        uriMap.set(placeholder, match);
        counter++;
        return placeholder;
    });

    // Restore code blocks
    content = content.replace(/<md-code-(\d+)>/g, (_, index) => {
        return codeBlocks[parseInt(index, 10)] ?? "";
    });

    return { content, uriMap };
}

/**
 * Unmask URIs in translated markdown
 */
export function unmaskUris(markdown: string, uriMap: Map<string, string>): string {
    let result = markdown;

    for (const [placeholder, original] of uriMap.entries()) {
        result = result.replace(placeholder, original);
    }

    return result;
}

// =============================================================================
// TEXT EXTRACTION
// =============================================================================

/**
 * Extract plain text from markdown (remove formatting)
 */
export function extractText(markdown: string): string {
    return markdown
        // Remove code blocks
        .replace(/```[\s\S]*?```/g, "")
        // Remove inline code
        .replace(/`[^`]+`/g, "")
        // Remove images
        .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
        // Remove links, keep text
        .replace(/\[([^\]]*)\]\([^)]+\)/g, "$1")
        // Remove headers
        .replace(/^#{1,6}\s+/gm, "")
        // Remove bold/italic
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/_([^_]+)_/g, "$1")
        // Remove blockquotes
        .replace(/^>\s*/gm, "")
        // Remove horizontal rules
        .replace(/^[-*_]{3,}\s*$/gm, "")
        // Remove list markers
        .replace(/^[\s]*[-*+]\s+/gm, "")
        .replace(/^[\s]*\d+\.\s+/gm, "")
        // Collapse whitespace
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

// =============================================================================
// LINE UTILITIES
// =============================================================================

/**
 * Count non-empty lines in markdown
 */
export function countLines(markdown: string): number {
    return markdown.split("\n").filter((line) => line.trim()).length;
}

/**
 * Estimate token count (rough approximation)
 */
export function estimateTokens(text: string): number {
    // Rough estimate: ~4 characters per token for English, ~2 for CJK
    const cjkCount = (text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
    const otherCount = text.length - cjkCount;

    return Math.ceil(otherCount / 4 + cjkCount / 2);
}

// =============================================================================
// HEADING UTILITIES
// =============================================================================

/**
 * Extract headings from markdown
 */
export function extractHeadings(markdown: string): Array<{ level: number; text: string }> {
    const headings: Array<{ level: number; text: string }> = [];
    const lines = markdown.split("\n");

    for (const line of lines) {
        const match = line.match(/^(#{1,6})\s+(.+)$/);
        if (match) {
            headings.push({
                level: match[1].length,
                text: match[2].trim(),
            });
        }
    }

    return headings;
}

/**
 * Generate table of contents from headings
 */
export function generateToc(markdown: string): string {
    const headings = extractHeadings(markdown);

    if (headings.length === 0) {
        return "";
    }

    const lines = headings.map((h) => {
        const indent = "  ".repeat(h.level - 1);
        const slug = h.text.toLowerCase().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
        return `${indent}- [${h.text}](#${slug})`;
    });

    return lines.join("\n");
}
