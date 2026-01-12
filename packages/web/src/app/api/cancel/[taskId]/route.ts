/**
 * Cancel API Route
 * Cancels a running translation task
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

const dynamoDb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE_NAME = process.env.TABLE_NAME ?? "";

// =============================================================================
// MAIN HANDLER
// =============================================================================

export async function POST(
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

        const task = result.Item;

        // Check if task can be cancelled
        const cancellableStatuses = ["pending", "processing", "converting", "translating"];
        if (!cancellableStatuses.includes(task.status)) {
            return NextResponse.json(
                { error: `Task cannot be cancelled (status: ${task.status})` },
                { status: 400 }
            );
        }

        // Update task status to cancelled
        await dynamoDb.send(
            new UpdateCommand({
                TableName: TABLE_NAME,
                Key: { taskId },
                UpdateExpression: "SET #status = :status, #updatedAt = :updatedAt",
                ExpressionAttributeNames: {
                    "#status": "status",
                    "#updatedAt": "updatedAt",
                },
                ExpressionAttributeValues: {
                    ":status": "cancelled",
                    ":updatedAt": Date.now(),
                },
            })
        );

        return NextResponse.json({
            taskId,
            status: "cancelled",
            message: "Task cancelled successfully",
        });
    } catch (error) {
        console.error("Error cancelling task:", error);
        return NextResponse.json(
            { error: `Server error: ${error}` },
            { status: 500 }
        );
    }
}
