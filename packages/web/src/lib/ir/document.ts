/**
 * Document class - Base class for all documents
 * TypeScript port from Python docutranslate/ir/document.py
 */

export class Document {
    suffix: string;
    content: Buffer;
    private _stem: string | null;
    path: string | null;

    constructor(
        suffix: string,
        content: Buffer,
        stem?: string | null,
        path?: string | null
    ) {
        this.suffix = suffix;
        this.content = content;
        this._stem = stem ?? null;
        this.path = path ?? null;
    }

    get stem(): string | null {
        return this._stem;
    }

    get name(): string | null {
        if (!this.stem) return null;
        return this.stem + this.suffix;
    }

    /**
     * Create a Document from a file path (Node.js environment)
     */
    static async fromPath(filePath: string): Promise<Document> {
        const fs = await import("fs/promises");
        const path = await import("path");

        const content = await fs.readFile(filePath);
        const ext = path.extname(filePath);
        const stem = path.basename(filePath, ext);

        return new Document(ext, content, stem, filePath);
    }

    /**
     * Create a Document from bytes/buffer
     */
    static fromBytes(content: Buffer, suffix: string, stem?: string): Document {
        return new Document(suffix, content, stem);
    }

    /**
     * Create a copy of this document
     */
    copy(): Document {
        return new Document(
            this.suffix,
            Buffer.from(this.content),
            this._stem,
            this.path
        );
    }

    /**
     * Get content as string (UTF-8)
     */
    getText(): string {
        return this.content.toString("utf-8");
    }

    /**
     * Set content from string
     */
    setText(text: string): void {
        this.content = Buffer.from(text, "utf-8");
    }
}

/**
 * MarkdownDocument - Specialized document for Markdown files
 */
export class MarkdownDocument extends Document {
    constructor(content: Buffer, stem?: string | null, path?: string | null) {
        super(".md", content, stem, path);
    }

    static fromBytes(content: Buffer, stem?: string): MarkdownDocument {
        return new MarkdownDocument(content, stem);
    }

    static fromString(text: string, stem?: string): MarkdownDocument {
        return new MarkdownDocument(Buffer.from(text, "utf-8"), stem);
    }
}
