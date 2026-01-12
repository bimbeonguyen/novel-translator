import { bucket, taskTable } from "./storage";

// Translation task queue - handles async document processing
export const translationQueue = new sst.aws.Queue("TranslationQueue", {
    visibilityTimeout: "15 minutes", // Long timeout for translation tasks
});

// Dead letter queue for failed tasks
export const dlq = new sst.aws.Queue("DeadLetterQueue", {
    visibilityTimeout: "1 minute",
});
