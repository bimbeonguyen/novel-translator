/**
 * Process API Route
 * Handles direct translation processing for text-based formats
 * Uses TypeScript workflows for MD, TXT, JSON, HTML, SRT, ASS
 */

import { NextRequest, NextResponse } from "next/server";
import {
    DynamoDBClient,
} from "@aws-sdk/client-dynamodb";
import {
    DynamoDBDocumentClient,
    GetCommand,
    UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import {
    S3Client,
    GetObjectCommand,
    PutObjectCommand,
} from "@aws-sdk/client-s3";
import { Readable } from "stream";

import { createWorkflow, isSupported } from "@/lib/workflows";
import { TranslatorConfig } from "@/lib/translators/base";
import { ExportResult } from "@/lib/exporters/base";

const s3 = new S3Client({});
const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const BUCKET_NAME = process.env.BUCKET_NAME ?? "";
const TABLE_NAME = process.env.TABLE_NAME ?? "";

// =============================================================================
// HELPERS
// =============================================================================

async function streamToBuffer(stream: Readable): Promise<Buffer> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
        chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}

async function updateTaskStatus(
    taskId: string,
    status: string,
    progress: number,
    logs?: string[],
    error?: string
): Promise<void> {
    const updateExpr: string[] = ["#status = :status", "#progress = :progress", "#updatedAt = :updatedAt"];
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

    if (logs) {
        updateExpr.push("#logs = :logs");
        exprNames["#logs"] = "logs";
        exprValues[":logs"] = logs;
    }

    if (error) {
        updateExpr.push("#error = :error");
        exprNames["#error"] = "error";
        exprValues[":error"] = error;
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

// =============================================================================
// MAIN HANDLER
// =============================================================================

export async function POST(
    request: NextRequest,
    { params }: { params: { taskId: string } }
): Promise<NextResponse> {
    const { taskId } = params;

    try {
        // Get task from DynamoDB
        const taskResult = await dynamoDb.send(
            new GetCommand({
                TableName: TABLE_NAME,
                Key: { taskId },
            })
        );

        if (!taskResult.Item) {
            return NextResponse.json({ error: "Task not found" }, { status: 404 });
        }

        const task = taskResult.Item;
        const config = task.config ?? {};
        const inputKey = task.inputKey;
        const fileExt = task.inputFileType;
        const fileName = task.inputFileName;

        // Check if supported by TS workflow
        if (!isSupported(fileExt)) {
            return NextResponse.json(
                { error: `File type .${fileExt} must be processed by Python Lambda` },
                { status: 400 }
            );
        }

        // Update status
        await updateTaskStatus(taskId, "processing", 5, ["Starting translation..."]);

        // Download file from S3
        const s3Object = await s3.send(
            new GetObjectCommand({
                Bucket: BUCKET_NAME,
                Key: inputKey,
            })
        );

        const fileContent = await streamToBuffer(s3Object.Body as Readable);

        // Create translator config
        const translatorConfig: TranslatorConfig = {
            baseUrl: config.baseUrl ?? "https://api.openai.com/v1",
            apiKey: task.apiKey, // Should be passed securely
            modelId: config.modelId ?? "gpt-4o-mini",
            targetLanguage: config.targetLanguage ?? "vi",
            generateGlossary: config.generateGlossary ?? false,
            insertMode: config.insertMode ?? "replace",
        };

        // Create workflow
        const workflow = createWorkflow(fileExt, {
            inputFileName: fileName,
            translatorConfig,
            exporterConfigs: [{ fileType: "html" }, { fileType: fileExt }],
        });

        if (!workflow) {
            await updateTaskStatus(taskId, "error", 0, undefined, "Unsupported file type");
            return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
        }

        // Read file
        await workflow.readBytes(fileContent, fileName);

        // Run workflow with progress updates
        const logs: string[] = ["File loaded"];

        const result = await workflow.run((progress) => {
            logs.push(progress.message);
            const pct = Math.round(10 + progress.progress * 0.8); // 10-90%
            updateTaskStatus(taskId, progress.stage, pct, logs).catch(console.error);
        });

        if (!result.success) {
            await updateTaskStatus(taskId, "error", 0, logs, result.error);
            return NextResponse.json({ error: result.error }, { status: 500 });
        }

        // Upload exports to S3
        const outputs: Array<{ fileType: string; key: string }> = [];

        for (const exportResult of result.exports) {
            const outputKey = `results/${taskId}/${fileName.replace(/\.[^.]+$/, "")}.${exportResult.fileType}`;

            await s3.send(
                new PutObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: outputKey,
                    Body: exportResult.content,
                    ContentType: exportResult.mimeType,
                })
            );

            outputs.push({ fileType: exportResult.fileType, key: outputKey });
        }

        // Update task as completed
        await dynamoDb.send(
            new UpdateCommand({
                TableName: TABLE_NAME,
                Key: { taskId },
                UpdateExpression: "SET #status = :status, #progress = :progress, #outputs = :outputs, #updatedAt = :updatedAt, #logs = :logs",
                ExpressionAttributeNames: {
                    "#status": "status",
                    "#progress": "progress",
                    "#outputs": "outputs",
                    "#updatedAt": "updatedAt",
                    "#logs": "logs",
                },
                ExpressionAttributeValues: {
                    ":status": "completed",
                    ":progress": 100,
                    ":outputs": outputs,
                    ":updatedAt": Date.now(),
                    ":logs": [...logs, "Translation completed!"],
                },
            })
        );

        return NextResponse.json({
            taskId,
            status: "completed",
            outputs,
        });
    } catch (error) {
        console.error("Process error:", error);
        await updateTaskStatus(taskId, "error", 0, undefined, String(error));
        return NextResponse.json({ error: String(error) }, { status: 500 });
    }
}
