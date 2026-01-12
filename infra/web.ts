import { bucket, taskTable } from "./storage";
import { translationQueue } from "./queue";
import {
    doclingConverter,
    docxProcessor,
    pptxProcessor,
    xlsxProcessor,
    epubProcessor,
} from "./functions";

// =============================================================================
// NEXT.JS APPLICATION
// =============================================================================
export const app = new sst.aws.Nextjs("DocuTranslateWeb", {
    path: "packages/web",

    // Link AWS resources to Next.js for type-safe access
    link: [
        bucket,
        taskTable,
        translationQueue,
        doclingConverter,
        docxProcessor,
        pptxProcessor,
        xlsxProcessor,
        epubProcessor,
    ],

    // Environment variables for client-side
    environment: {
        NEXT_PUBLIC_APP_NAME: "DocuTranslate",
        NEXT_PUBLIC_APP_VERSION: "2.0.0",
        BUCKET_NAME: bucket.name,
        TABLE_NAME: taskTable.name,
        QUEUE_URL: translationQueue.url,
    },

    // Server function configuration
    server: {
        memory: "1024 MB",
        timeout: "30 seconds",
    },

    // Image optimization
    imageOptimization: {
        memory: "512 MB",
    },

    // Warm instances to reduce cold starts (optional, costs money)
    // warm: 1,

    // Custom domain (uncomment and configure for production)
    // domain: {
    //   name: "docutranslate.example.com",
    //   redirects: ["www.docutranslate.example.com"],
    // },
});
