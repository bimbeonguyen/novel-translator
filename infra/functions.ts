import { bucket, taskTable } from "./storage";
import { translationQueue } from "./queue";

// =============================================================================
// DOCLING CONVERTER - PDF/Image to Markdown (Container image for large deps)
// =============================================================================
export const doclingConverter = new sst.aws.Function("DoclingConverter", {
    runtime: "python3.11",
    handler: "packages/functions/docling_converter/src/docling_converter/handler.handler",
    timeout: "15 minutes",
    memory: "3008 MB", // Docling needs more memory for AI models
    python: {
        container: true, // Deploy as container image (size > 250MB)
    },
    link: [bucket, taskTable],
    environment: {
        BUCKET_NAME: bucket.name,
        TABLE_NAME: taskTable.name,
    },
});

// =============================================================================
// DOCX PROCESSOR - Extract/Update Word documents
// =============================================================================
export const docxProcessor = new sst.aws.Function("DocxProcessor", {
    runtime: "python3.11",
    handler: "packages/functions/docx_processor/src/docx_processor/handler.handler",
    timeout: "10 minutes",
    memory: "1024 MB",
    link: [bucket, taskTable],
    environment: {
        BUCKET_NAME: bucket.name,
        TABLE_NAME: taskTable.name,
    },
});

// =============================================================================
// PPTX PROCESSOR - Extract/Update PowerPoint presentations
// =============================================================================
export const pptxProcessor = new sst.aws.Function("PptxProcessor", {
    runtime: "python3.11",
    handler: "packages/functions/pptx_processor/src/pptx_processor/handler.handler",
    timeout: "10 minutes",
    memory: "1024 MB",
    link: [bucket, taskTable],
    environment: {
        BUCKET_NAME: bucket.name,
        TABLE_NAME: taskTable.name,
    },
});

// =============================================================================
// XLSX PROCESSOR - Extract/Update Excel spreadsheets
// =============================================================================
export const xlsxProcessor = new sst.aws.Function("XlsxProcessor", {
    runtime: "python3.11",
    handler: "packages/functions/xlsx_processor/src/xlsx_processor/handler.handler",
    timeout: "10 minutes",
    memory: "1024 MB",
    link: [bucket, taskTable],
    environment: {
        BUCKET_NAME: bucket.name,
        TABLE_NAME: taskTable.name,
    },
});

// =============================================================================
// EPUB PROCESSOR - Extract/Update EPUB ebooks
// =============================================================================
export const epubProcessor = new sst.aws.Function("EpubProcessor", {
    runtime: "python3.11",
    handler: "packages/functions/epub_processor/src/epub_processor/handler.handler",
    timeout: "10 minutes",
    memory: "1024 MB",
    link: [bucket, taskTable],
    environment: {
        BUCKET_NAME: bucket.name,
        TABLE_NAME: taskTable.name,
    },
});

// =============================================================================
// TASK ROUTER - Routes tasks to appropriate processor based on file type
// =============================================================================
export const taskRouter = new sst.aws.Function("TaskRouter", {
    runtime: "python3.11",
    handler: "packages/functions/task_router/src/task_router/handler.handler",
    timeout: "1 minute",
    memory: "256 MB",
    link: [bucket, taskTable, translationQueue],
    environment: {
        DOCLING_FUNCTION: doclingConverter.name,
        DOCX_FUNCTION: docxProcessor.name,
        PPTX_FUNCTION: pptxProcessor.name,
        XLSX_FUNCTION: xlsxProcessor.name,
        EPUB_FUNCTION: epubProcessor.name,
    },
});

// Subscribe task router to the queue
translationQueue.subscribe(taskRouter.arn);
