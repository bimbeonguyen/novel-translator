/**
 * Identity Converter
 * Pass-through converter that doesn't modify the document
 */

import { Document } from "../ir/document";
import { BaseConverter, ConversionResult, ConversionProgressCallback } from "./base";

// =============================================================================
// IDENTITY CONVERTER
// =============================================================================

export class IdentityConverter extends BaseConverter {
    private suffix: string;

    constructor(suffix: string = "") {
        super({});
        this.suffix = suffix;
    }

    get outputSuffix(): string {
        return this.suffix;
    }

    /**
     * Pass through the document unchanged
     */
    async convert(
        input: Document,
        onProgress?: ConversionProgressCallback
    ): Promise<ConversionResult> {
        onProgress?.({ stage: "complete", progress: 100, message: "No conversion needed" });

        return {
            document: input,
        };
    }
}
