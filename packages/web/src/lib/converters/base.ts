/**
 * Base Converter class
 * Abstract base for document format converters (e.g., PDF→MD)
 */

import { Document } from "../ir/document";

// =============================================================================
// TYPES
// =============================================================================

export interface ConverterConfig {
    [key: string]: unknown;
}

export interface ConversionResult {
    document: Document;
    attachments?: Map<string, Buffer>;
    error?: string;
}

export type ConversionProgressCallback = (progress: {
    stage: string;
    progress: number;
    message: string;
}) => void;

// =============================================================================
// BASE CONVERTER
// =============================================================================

export abstract class BaseConverter {
    protected config: ConverterConfig;

    constructor(config: ConverterConfig = {}) {
        this.config = config;
    }

    /**
     * Abstract: Convert document from one format to another
     */
    abstract convert(
        input: Document,
        onProgress?: ConversionProgressCallback
    ): Promise<ConversionResult>;

    /**
     * Get the output file suffix
     */
    abstract get outputSuffix(): string;
}
