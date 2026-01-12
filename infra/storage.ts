// S3 Bucket for file storage
export const bucket = new sst.aws.Bucket("FileStorage", {
    cors: {
        allowHeaders: ["*"],
        allowMethods: ["GET", "PUT", "POST", "DELETE", "HEAD"],
        allowOrigins: ["*"],
    },
});

// DynamoDB for task status and progress tracking
export const taskTable = new sst.aws.Dynamo("TaskTable", {
    fields: {
        taskId: "string",
        createdAt: "number",
    },
    primaryIndex: { hashKey: "taskId" },
    globalIndexes: {
        byCreatedAt: { hashKey: "taskId", rangeKey: "createdAt" },
    },
    ttl: "expiresAt", // Auto-delete old tasks
});
