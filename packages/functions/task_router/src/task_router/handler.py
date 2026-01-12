"""
Task Router Lambda Handler

Routes translation tasks from SQS to the appropriate document processor.
Determines processor based on file extension.
"""

import json
import logging
import os
from typing import Any

import boto3

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
lambda_client = boto3.client("lambda")

# Lambda function names from environment variables
PROCESSORS = {
    ".pdf": os.environ.get("DOCLING_FUNCTION"),
    ".png": os.environ.get("DOCLING_FUNCTION"),
    ".jpg": os.environ.get("DOCLING_FUNCTION"),
    ".jpeg": os.environ.get("DOCLING_FUNCTION"),
    ".docx": os.environ.get("DOCX_FUNCTION"),
    ".pptx": os.environ.get("PPTX_FUNCTION"),
    ".xlsx": os.environ.get("XLSX_FUNCTION"),
    ".epub": os.environ.get("EPUB_FUNCTION"),
}


def get_file_extension(filename: str) -> str:
    """Extract file extension from filename."""
    if "." in filename:
        return "." + filename.rsplit(".", 1)[-1].lower()
    return ""


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """
    Route tasks to appropriate processor.
    
    Event format (from SQS):
    {
        "Records": [
            {
                "body": "{\"taskId\": \"xxx\", \"inputKey\": \"uploads/xxx.pdf\", ...}"
            }
        ]
    }
    """
    results = []
    
    for record in event.get("Records", []):
        try:
            # Parse task from SQS message
            task = json.loads(record["body"])
            task_id = task["taskId"]
            input_key = task["inputKey"]
            
            # Determine file extension
            filename = input_key.split("/")[-1]
            extension = get_file_extension(filename)
            
            logger.info(f"Routing task {task_id}: file={filename}, extension={extension}")
            
            # Get processor function name
            processor_name = PROCESSORS.get(extension)
            
            if not processor_name:
                logger.warning(f"No processor for extension {extension}")
                results.append({
                    "taskId": task_id,
                    "success": False,
                    "error": f"Unsupported file type: {extension}",
                })
                continue
            
            # Invoke processor asynchronously
            response = lambda_client.invoke(
                FunctionName=processor_name,
                InvocationType="Event",  # Async invocation
                Payload=json.dumps(task),
            )
            
            logger.info(f"Invoked {processor_name} for task {task_id}, status={response['StatusCode']}")
            
            results.append({
                "taskId": task_id,
                "processor": processor_name,
                "success": True,
            })
            
        except Exception as e:
            logger.error(f"Error routing task: {str(e)}")
            results.append({
                "taskId": task.get("taskId") if "task" in dir() else None,
                "success": False,
                "error": str(e),
            })
    
    return {
        "statusCode": 200,
        "body": json.dumps({
            "processed": len(results),
            "results": results,
        }),
    }
