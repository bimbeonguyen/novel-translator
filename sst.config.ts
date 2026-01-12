/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "novel-translator",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
    };
  },
  async run() {
    // Import infrastructure modules
    const storage = await import("./infra/storage");
    const queue = await import("./infra/queue");
    const functions = await import("./infra/functions");
    const web = await import("./infra/web");

    return {
      webUrl: web.app.url,
      bucketName: storage.bucket.name,
      taskTableName: storage.taskTable.name,
    };
  },
});
