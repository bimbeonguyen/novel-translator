"""
Docling Converter Lambda Handler

Converts PDF and image files to Markdown using the docling library.
This function runs as a container image due to the large size of docling dependencies.
"""

import json
import logging
from io import BytesIO
from typing import Any

import boto3
from docling.datamodel.document import DocumentStream
from docling.document_converter import DocumentConverter
from docling_core.types.doc import ImageRefMode

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
s3 = boto3.client("s3")
dynamodb = boto3.resource("dynamodb")


def update_task_status(table_name: str, task_id: str, status: str, progress: int = 0, error: str = None):
    """Update task status in DynamoDB."""
    table = dynamodb.Table(table_name)
    item = {
        "taskId": task_id,
        "status": status,
        "progress": progress,
    }
    if error:
        item["error"] = error
    table.update_item(
        Key={"taskId": task_id},
        UpdateExpression="SET #status = :status, #progress = :progress" + (", #error = :error" if error else ""),
        ExpressionAttributeNames={
            "#status": "status",
            "#progress": "progress",
            **({"#error": "error"} if error else {}),
        },
        ExpressionAttributeValues={
            ":status": status,
            ":progress": progress,
            **({"#error": error} if error else {}),
        },
    )


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """
    Convert PDF/Image to Markdown using docling.
    
    Event format:
    {
        "taskId": "xxx",
        "inputKey": "uploads/xxx.pdf",
        "outputKey": "results/xxx.md",
        "bucketName": "xxx",
        "tableName": "xxx",
        "options": {
            "codeOcr": true,
            "formulaOcr": true
        }
    }
    """
    try:
        # Extract parameters from event
        task_id = event["taskId"]
        input_key = event["inputKey"]
        output_key = event["outputKey"]
        bucket_name = event["bucketName"]
        table_name = event.get("tableName")
        options = event.get("options", {})
        
        logger.info(f"Processing task {task_id}: {input_key} -> {output_key}")
        
        # Update status to processing
        if table_name:
            update_task_status(table_name, task_id, "converting", progress=10)
        
        # Download file from S3
        logger.info(f"Downloading file from S3: {bucket_name}/{input_key}")
        response = s3.get_object(Bucket=bucket_name, Key=input_key)
        content = response["Body"].read()
        filename = input_key.split("/")[-1]
        
        if table_name:
            update_task_status(table_name, task_id, "converting", progress=30)
        
        # Create document stream
        document_stream = DocumentStream(name=filename, stream=BytesIO(content))
        
        # Initialize converter with options
        converter = DocumentConverter()
        
        # Convert to markdown
        logger.info("Converting document to markdown...")
        result = converter.convert(document_stream)
        
        if table_name:
            update_task_status(table_name, task_id, "converting", progress=70)
        
        # Export to markdown with embedded images
        markdown = result.document.export_to_markdown(image_mode=ImageRefMode.EMBEDDED)
        
        # Upload result to S3
        logger.info(f"Uploading result to S3: {bucket_name}/{output_key}")
        s3.put_object(
            Bucket=bucket_name,
            Key=output_key,
            Body=markdown.encode("utf-8"),
            ContentType="text/markdown",
        )
        
        if table_name:
            update_task_status(table_name, task_id, "converted", progress=100)
        
        return {
            "statusCode": 200,
            "body": json.dumps({
                "taskId": task_id,
                "outputKey": output_key,
                "success": True,
            }),
        }
        
    except Exception as e:
        logger.error(f"Error processing document: {str(e)}")
        
        if table_name and task_id:
            update_task_status(table_name, task_id, "error", error=str(e))
        
        return {
            "statusCode": 500,
            "body": json.dumps({
                "taskId": event.get("taskId"),
                "success": False,
                "error": str(e),
            }),
        }
