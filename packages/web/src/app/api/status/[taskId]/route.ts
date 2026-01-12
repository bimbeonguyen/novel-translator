/**
 * Status API Route
 * Returns the current status of a translation task
 */

import { NextRequest, NextResponse } from "next/server";
import {
    DynamoDBClient,
} from "@aws-sdk/client-dynamodb";
import {
    DynamoDBDocumentClient,
    GetCommand,
} from "@aws-sdk/lib-dynamodb";

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.TABLE_NAME ?? "";

// =============================================================================
// TYPES
// =============================================================================

interface TaskRecord {
    taskId: string;
    status: string;
    progress: number;
    createdAt: number;
    updatedAt: number;
    inputFileName: string;
    inputFileType: string;
    targetLanguage: string;
    modelId: string;
    error?: string;
    outputs?: Array<{
        fileType: string;
        key: string;
    }>;
    logs?: string[];
}

// =============================================================================
// MAIN HANDLER
// =============================================================================

export async function GET(
    request: NextRequest,
    { params }: { params: { taskId: string } }
): Promise<NextResponse> {
    try {
        const { taskId } = params;

        if (!taskId) {
            return NextResponse.json(
                { error: "Task ID is required" },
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

        const task = result.Item as TaskRecord;

        // Return task status
        return NextResponse.json({
            taskId: task.taskId,
            status: task.status,
            progress: task.progress,
            createdAt: task.createdAt,
            updatedAt: task.updatedAt,
            inputFileName: task.inputFileName,
            inputFileType: task.inputFileType,
            targetLanguage: task.targetLanguage,
            error: task.error,
            outputs: task.outputs ?? [],
            logs: task.logs ?? [],
        });
    } catch (error) {
        console.error("Error getting task status:", error);
        return NextResponse.json(
            { error: `Server error: ${error}` },
            { status: 500 }
        );
    }
}
