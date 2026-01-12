/**
 * Download API Route
 * Generates a presigned URL for downloading translation results
 */

import { NextRequest, NextResponse } from "next/server";
import {
    S3Client,
    GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
    DynamoDBClient,
} from "@aws-sdk/client-dynamodb";
import {
    DynamoDBDocumentClient,
    GetCommand,
} from "@aws-sdk/lib-dynamodb";

const s3 = new S3Client({});
const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const BUCKET_NAME = process.env.BUCKET_NAME ?? "";
const TABLE_NAME = process.env.TABLE_NAME ?? "";

// =============================================================================
// MAIN HANDLER
// =============================================================================

export async function GET(
    request: NextRequest,
    { params }: { params: { taskId: string; fileType: string } }
): Promise<NextResponse> {
    try {
        const { taskId, fileType } = params;

        if (!taskId || !fileType) {
            return NextResponse.json(
                { error: "Task ID and file type are required" },
                { status: 400 }
            );
        }

        // Get task from DynamoDB
        const result = await dynamoDb.send(
            new GetCommand({
                TableName: TABLE_NAME,
                Key: { taskId },
            })
        );

        if (!result.Item) {
            return NextResponse.json(
                { error: "Task not found" },
                { status: 404 }
            );
        }

        const task = result.Item;

        // Check if task is completed
        if (task.status !== "completed") {
            return NextResponse.json(
                { error: "Translation not yet completed", status: task.status },
                { status: 400 }
            );
        }

        // Find the requested output
        const outputs = task.outputs ?? [];
        const output = outputs.find((o: { fileType: string }) => o.fileType === fileType);

        if (!output) {
            return NextResponse.json(
                { error: `Output file type '${fileType}' not found`, available: outputs.map((o: { fileType: string }) => o.fileType) },
                { status: 404 }
            );
        }

        // Generate presigned URL
        const command = new GetObjectCommand({
            Bucket: BUCKET_NAME,
            Key: output.key,
        });

        const url = await getSignedUrl(s3, command, {
            expiresIn: 3600, // 1 hour
        });

        return NextResponse.json({
            url,
            fileType,
            fileName: output.key.split("/").pop(),
            expiresIn: 3600,
        });
    } catch (error) {
        console.error("Error generating download URL:", error);
        return NextResponse.json(
            { error: `Server error: ${error}` },
            { status: 500 }
        );
    }
}
