/**
 * JSON utilities
 * Helper functions for JSON processing
 * Ported from Python docutranslate/utils/json_utils.py
 */

// =============================================================================
// JSON PATH UTILITIES
// =============================================================================

/**
 * Get value at JSON path
 * Supports simple paths like "$.items[0].name"
 */
export function getJsonPath(obj: unknown, path: string): unknown {
    if (!path.startsWith("$")) {
        path = "$." + path;
    }

    const parts = path
        .replace(/^\$\.?/, "")
        .split(/\.|\[|\]/)
        .filter((p) => p);

    let current: unknown = obj;

    for (const part of parts) {
        if (current === null || current === undefined) {
            return undefined;
        }

        if (typeof current === "object") {
            if (Array.isArray(current)) {
                const index = parseInt(part, 10);
                if (!isNaN(index)) {
                    current = current[index];
                } else {
                    return undefined;
                }
            } else {
                current = (current as Record<string, unknown>)[part];
            }
        } else {
            return undefined;
        }
    }

    return current;
}

/**
 * Set value at JSON path
 */
export function setJsonPath(obj: unknown, path: string, value: unknown): boolean {
    if (!path.startsWith("$")) {
        path = "$." + path;
    }

    const parts = path
        .replace(/^\$\.?/, "")
        .split(/\.|\[|\]/)
        .filter((p) => p);

    if (parts.length === 0) {
        return false;
    }

    let current: unknown = obj;

    for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];

        if (current === null || current === undefined || typeof current !== "object") {
            return false;
        }

        if (Array.isArray(current)) {
            const index = parseInt(part, 10);
            if (!isNaN(index) && index < current.length) {
                current = current[index];
            } else {
                return false;
            }
        } else {
            current = (current as Record<string, unknown>)[part];
        }
    }

    if (current !== null && typeof current === "object" && !Array.isArray(current)) {
        const lastPart = parts[parts.length - 1];
        (current as Record<string, unknown>)[lastPart] = value;
        return true;
    }

    return false;
}

// =============================================================================
// JSON REPAIR
// =============================================================================

/**
 * Attempt to repair malformed JSON
 */
export function repairJson(jsonStr: string): string {
    let result = jsonStr.trim();

    // Remove BOM
    if (result.charCodeAt(0) === 0xFEFF) {
        result = result.slice(1);
    }

    // Remove markdown code block markers
    if (result.startsWith("```json")) {
        result = result.slice(7);
    }
    if (result.startsWith("```")) {
        result = result.slice(3);
    }
    if (result.endsWith("```")) {
        result = result.slice(0, -3);
    }
    result = result.trim();

    // Fix common issues
    // Remove trailing commas before ] or }
    result = result.replace(/,\s*([}\]])/g, "$1");

    // Add missing quotes around keys
    result = result.replace(/([{,]\s*)(\w+)(\s*:)/g, '$1"$2"$3');

    // Fix single quotes to double quotes
    result = result.replace(/'([^']*)'(\s*[:,\]}])/g, '"$1"$2');

    // Attempt to add missing brackets
    const openBraces = (result.match(/\{/g) || []).length;
    const closeBraces = (result.match(/\}/g) || []).length;
    const openBrackets = (result.match(/\[/g) || []).length;
    const closeBrackets = (result.match(/\]/g) || []).length;

    if (openBraces > closeBraces) {
        result += "}".repeat(openBraces - closeBraces);
    }
    if (openBrackets > closeBrackets) {
        result += "]".repeat(openBrackets - closeBrackets);
    }

    return result;
}

/**
 * Safely parse JSON with repair
 */
export function safeParseJson<T = unknown>(jsonStr: string): T | null {
    try {
        return JSON.parse(jsonStr) as T;
    } catch {
        try {
            const repaired = repairJson(jsonStr);
            return JSON.parse(repaired) as T;
        } catch {
            return null;
        }
    }
}

// =============================================================================
// JSON FLATTENING
// =============================================================================

/**
 * Flatten nested JSON to path-value pairs
 */
export function flattenJson(obj: unknown, prefix: string = "$"): Map<string, unknown> {
    const result = new Map<string, unknown>();

    function recurse(current: unknown, path: string): void {
        if (current === null || current === undefined) {
            result.set(path, current);
        } else if (Array.isArray(current)) {
            current.forEach((item, index) => {
                recurse(item, `${path}[${index}]`);
            });
        } else if (typeof current === "object") {
            for (const [key, value] of Object.entries(current)) {
                recurse(value, `${path}.${key}`);
            }
        } else {
            result.set(path, current);
        }
    }

    recurse(obj, prefix);
    return result;
}

/**
 * Extract all string values from JSON
 */
export function extractStrings(obj: unknown): string[] {
    const strings: string[] = [];

    function recurse(current: unknown): void {
        if (typeof current === "string" && current.trim()) {
            strings.push(current);
        } else if (Array.isArray(current)) {
            current.forEach(recurse);
        } else if (current !== null && typeof current === "object") {
            Object.values(current).forEach(recurse);
        }
    }

    recurse(obj);
    return strings;
}
