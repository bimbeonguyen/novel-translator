/**
 * Translate API Route
 * Handles file upload and initiates translation workflow
 */

import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import {
    S3Client,
    PutObjectCommand,
} from "@aws-sdk/client-s3";
import {
    DynamoDBClient,
} from "@aws-sdk/client-dynamodb";
import {
    DynamoDBDocumentClient,
    PutCommand,
    UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import {
    SQSClient,
    SendMessageCommand,
} from "@aws-sdk/client-sqs";
import { Resource } from "sst";

import { createWorkflow, isSupported } from "@/lib/workflows";
import { TranslatorConfig } from "@/lib/translators/base";

// Initialize AWS clients
const s3 = new S3Client({});
const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sqs = new SQSClient({});

// Get resource names from environment (injected by SST)
const BUCKET_NAME = Resource.FileStorage.name ?? "";
const TABLE_NAME = Resource.TaskTable.name ?? "";
const QUEUE_URL = Resource.TranslationQueue.url ?? "";

// =============================================================================
// TYPES
// =============================================================================

interface TranslateRequestBody {
    targetLanguage: string;
    modelId: string;
    apiKey: string;
    baseUrl?: string;
    generateGlossary?: boolean;
    insertMode?: "replace" | "append" | "prepend";
    chunkSize?: number;
    extractCharacters?: boolean;
    options?: Record<string, unknown>;
}

interface TranslateResponse {
    taskId: string;
    status: string;
    message: string;
}

// =============================================================================
// HELPERS
// =============================================================================

async function updateTaskStatus(
    taskId: string,
    status: string,
    progress: number,
    extra?: Record<string, unknown>
): Promise<void> {
    const updateExpr: string[] = [
        "#status = :status",
        "#progress = :progress",
        "#updatedAt = :updatedAt",
    ];
    const exprNames: Record<string, string> = {
        "#status": "status",
        "#progress": "progress",
        "#updatedAt": "updatedAt",
    };
    const exprValues: Record<string, unknown> = {
        ":status": status,
        ":progress": progress,
        ":updatedAt": Date.now(),
    };

    if (extra) {
        for (const [key, value] of Object.entries(extra)) {
            updateExpr.push(`#${key} = :${key}`);
            exprNames[`#${key}`] = key;
            exprValues[`:${key}`] = value;
        }
    }

    await dynamoDb.send(
        new UpdateCommand({
            TableName: TABLE_NAME,
            Key: { taskId },
            UpdateExpression: `SET ${updateExpr.join(", ")}`,
            ExpressionAttributeNames: exprNames,
            ExpressionAttributeValues: exprValues,
        })
    );
}

async function processTextFormat(
    taskId: string,
    fileBuffer: Buffer,
    fileName: string,
    fileExt: string,
    config: TranslateRequestBody
): Promise<void> {
    const logs: string[] = [`Starting translation for ${fileName}`];

    try {
        // Update status to processing
        await updateTaskStatus(taskId, "processing", 5, { logs });

        // Create translator config
        const translatorConfig: TranslatorConfig = {
            baseUrl: config.baseUrl ?? "https://api.openai.com/v1",
            apiKey: config.apiKey,
            modelId: config.modelId,
            targetLanguage: config.targetLanguage,
            generateGlossary: config.generateGlossary ?? false,
            insertMode: config.insertMode ?? "replace",
            chunkSize: config.chunkSize ?? 5000,
        };

        // Create workflow
        const workflow = createWorkflow(fileExt, {
            inputFileName: fileName,
            translatorConfig,
            exporterConfigs: [{ fileType: "html" }, { fileType: fileExt }],
            extractCharacters: config.extractCharacters ?? false,
        });

        if (!workflow) {
            throw new Error(`Unsupported file type: ${fileExt}`);
        }

        // Read file into workflow
        await workflow.readBytes(fileBuffer, fileName);
        logs.push("File loaded successfully");
        await updateTaskStatus(taskId, "translating", 10, { logs });

        // Run workflow with progress updates
        const result = await workflow.run((progress) => {
            logs.push(progress.message);
            const pct = Math.round(10 + progress.progress * 0.8); // 10-90%
            updateTaskStatus(taskId, progress.stage, pct, { logs }).catch(console.error);
        });

        if (!result.success) {
            throw new Error(result.error ?? "Translation failed");
        }

        // Upload exports to S3
        const outputs: Array<{ fileType: string; key: string }> = [];

        for (const exportResult of result.exports) {
            if (exportResult.error) {
                logs.push(`Export ${exportResult.fileType} failed: ${exportResult.error}`);
                continue;
            }

            const stem = fileName.replace(/\.[^.]+$/, "");
            const outputKey = `results/${taskId}/${stem}.${exportResult.fileType}`;

            await s3.send(
                new PutObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: outputKey,
                    Body: exportResult.content,
                    ContentType: exportResult.mimeType ?? "application/octet-stream",
                })
            );

            outputs.push({ fileType: exportResult.fileType, key: outputKey });
            logs.push(`Exported: ${exportResult.fileType}`);
        }

        // Mark as completed
        logs.push("Translation completed!");
        await updateTaskStatus(taskId, "completed", 100, {
            logs,
            outputs,
            glossary: result.glossary ?? null,
        });
    } catch (error) {
        logs.push(`Error: ${error}`);
        await updateTaskStatus(taskId, "error", 0, {
            logs,
            error: String(error),
        });
    }
}

// =============================================================================
// MAIN HANDLER
// =============================================================================

export async function POST(request: NextRequest): Promise<NextResponse<TranslateResponse>> {
    try {
        // Parse multipart form data
        const formData = await request.formData();
        const file = formData.get("file") as File | null;
        const configStr = formData.get("config") as string | null;

        if (!file) {
            return NextResponse.json(
                { taskId: "", status: "error", message: "No file provided" },
                { status: 400 }
            );
        }

        if (!configStr) {
            return NextResponse.json(
                { taskId: "", status: "error", message: "No configuration provided" },
                { status: 400 }
            );
        }

        const config: TranslateRequestBody = JSON.parse(configStr);

        // Validate required fields
        if (!config.targetLanguage || !config.modelId || !config.apiKey) {
            return NextResponse.json(
                { taskId: "", status: "error", message: "Missing required configuration" },
                { status: 400 }
            );
        }

        // Generate task ID
        const taskId = uuidv4();
        const fileName = file.name;
        const fileExt = fileName.split(".").pop()?.toLowerCase() ?? "";
        const timestamp = Date.now();

        // Upload file to S3
        const inputKey = `uploads/${taskId}/${fileName}`;
        const fileBuffer = Buffer.from(await file.arrayBuffer());

        await s3.send(
            new PutObjectCommand({
                Bucket: BUCKET_NAME,
                Key: inputKey,
                Body: fileBuffer,
                ContentType: file.type || "application/octet-stream",
            })
        );

        // Create task record in DynamoDB
        const taskRecord = {
            taskId,
            status: "pending",
            progress: 0,
            createdAt: timestamp,
            updatedAt: timestamp,
            inputFileName: fileName,
            inputFileType: fileExt,
            inputKey,
            targetLanguage: config.targetLanguage,
            modelId: config.modelId,
            config: {
                ...config,
                apiKey: "[REDACTED]", // Don't store API key in DB
            },
            logs: [],
            expiresAt: Math.floor(timestamp / 1000) + 86400 * 7, // 7 days TTL
        };

        await dynamoDb.send(
            new PutCommand({
                TableName: TABLE_NAME,
                Item: taskRecord,
            })
        );

        // Determine processing strategy
        const pythonFormats = ["pdf", "docx", "pptx", "xlsx", "epub", "png", "jpg", "jpeg"];
        const requiresPythonLambda = pythonFormats.includes(fileExt);

        if (requiresPythonLambda) {
            // Send to SQS for Python Lambda processing
            const message = {
                taskId,
                action: "extract",
                inputKey,
                bucketName: BUCKET_NAME,
                tableName: TABLE_NAME,
                apiKey: config.apiKey, // Pass API key in SQS message (encrypted in transit)
                config: {
                    targetLanguage: config.targetLanguage,
                    modelId: config.modelId,
                    baseUrl: config.baseUrl,
                    generateGlossary: config.generateGlossary,
                    insertMode: config.insertMode,
                    ...config.options,
                },
            };

            await sqs.send(
                new SendMessageCommand({
                    QueueUrl: QUEUE_URL,
                    MessageBody: JSON.stringify(message),
                })
            );
        } else if (isSupported(fileExt)) {
            // Text-based formats: process directly with TypeScript workflows
            // Run in background (don't await) to return response immediately
            processTextFormat(taskId, fileBuffer, fileName, fileExt, config).catch((err) => {
                console.error(`Background processing error for ${taskId}:`, err);
            });
        } else {
            // Unsupported format
            await updateTaskStatus(taskId, "error", 0, {
                error: `Unsupported file format: .${fileExt}`,
            });

            return NextResponse.json({
                taskId,
                status: "error",
                message: `Unsupported file format: .${fileExt}`,
            });
        }

        return NextResponse.json({
            taskId,
            status: "pending",
            message: `Translation task created for ${fileName}`,
        });
    } catch (error) {
        console.error("Error in translate API:", error);
        return NextResponse.json(
            { taskId: "", status: "error", message: `Server error: ${error}` },
            { status: 500 }
        );
    }
}

// =============================================================================
// GET - List recent tasks
// =============================================================================

export async function GET(): Promise<NextResponse> {
    // Placeholder for listing recent tasks
    return NextResponse.json({
        tasks: [],
        message: "Task listing not yet implemented",
    });
}
