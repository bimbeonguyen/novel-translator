"""
DOCX Processor Lambda Handler

Extracts text from Word documents and updates them with translations.
Preserves formatting, tables, and document structure.
"""

import json
import logging
from io import BytesIO
from typing import Any

import boto3
from docx import Document

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
s3 = boto3.client("s3")


def extract_text(doc: Document) -> list[dict]:
    """
    Extract text from DOCX paragraphs and tables.
    Returns a list of segments with their location info.
    """
    segments = []
    
    # Extract from paragraphs
    for idx, para in enumerate(doc.paragraphs):
        text = para.text.strip()
        if text:
            segments.append({
                "type": "paragraph",
                "index": idx,
                "text": text,
            })
    
    # Extract from tables
    for table_idx, table in enumerate(doc.tables):
        for row_idx, row in enumerate(table.rows):
            for cell_idx, cell in enumerate(row.cells):
                text = cell.text.strip()
                if text:
                    segments.append({
                        "type": "table",
                        "tableIndex": table_idx,
                        "rowIndex": row_idx,
                        "cellIndex": cell_idx,
                        "text": text,
                    })
    
    return segments


def update_document(doc: Document, translations: list[str], segments: list[dict], insert_mode: str = "replace", separator: str = "\n") -> Document:
    """
    Update DOCX with translations.
    
    insert_mode:
    - "replace": Replace original text with translation
    - "append": Add translation after original
    - "prepend": Add translation before original
    """
    for i, segment in enumerate(segments):
        if i >= len(translations):
            break
            
        translated = translations[i]
        original = segment["text"]
        
        if insert_mode == "replace":
            new_text = translated
        elif insert_mode == "append":
            new_text = f"{original}{separator}{translated}"
        elif insert_mode == "prepend":
            new_text = f"{translated}{separator}{original}"
        else:
            new_text = translated
        
        if segment["type"] == "paragraph":
            idx = segment["index"]
            if idx < len(doc.paragraphs):
                # Preserve formatting by updating runs
                para = doc.paragraphs[idx]
                if para.runs:
                    for run in para.runs[1:]:
                        run.text = ""
                    para.runs[0].text = new_text
                else:
                    para.text = new_text
                    
        elif segment["type"] == "table":
            table_idx = segment["tableIndex"]
            row_idx = segment["rowIndex"]
            cell_idx = segment["cellIndex"]
            
            if table_idx < len(doc.tables):
                table = doc.tables[table_idx]
                if row_idx < len(table.rows):
                    row = table.rows[row_idx]
                    if cell_idx < len(row.cells):
                        cell = row.cells[cell_idx]
                        # Preserve first paragraph formatting
                        if cell.paragraphs and cell.paragraphs[0].runs:
                            for run in cell.paragraphs[0].runs[1:]:
                                run.text = ""
                            cell.paragraphs[0].runs[0].text = new_text
                        else:
                            cell.text = new_text
    
    return doc


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """
    Extract text from DOCX or update DOCX with translations.
    
    Event format for extraction:
    {
        "action": "extract",
        "taskId": "xxx",
        "inputKey": "uploads/xxx.docx",
        "bucketName": "xxx"
    }
    
    Event format for update:
    {
        "action": "update",
        "taskId": "xxx",
        "inputKey": "uploads/xxx.docx",
        "outputKey": "results/xxx.docx",
        "bucketName": "xxx",
        "segments": [...],  // Original segments from extraction
        "translations": ["translated text 1", "translated text 2", ...],
        "insertMode": "replace" | "append" | "prepend",
        "separator": "\n"
    }
    """
    try:
        action = event["action"]
        task_id = event["taskId"]
        input_key = event["inputKey"]
        bucket_name = event["bucketName"]
        
        logger.info(f"Processing DOCX task {task_id}: action={action}")
        
        # Download file from S3
        response = s3.get_object(Bucket=bucket_name, Key=input_key)
        content = response["Body"].read()
        
        doc = Document(BytesIO(content))
        
        if action == "extract":
            # Extract text segments
            segments = extract_text(doc)
            
            return {
                "statusCode": 200,
                "body": json.dumps({
                    "taskId": task_id,
                    "segments": segments,
                    "segmentCount": len(segments),
                    "success": True,
                }),
            }
            
        elif action == "update":
            translations = event["translations"]
            segments = event["segments"]
            output_key = event["outputKey"]
            insert_mode = event.get("insertMode", "replace")
            separator = event.get("separator", "\n")
            
            # Update document with translations
            doc = update_document(doc, translations, segments, insert_mode, separator)
            
            # Save to buffer
            output_buffer = BytesIO()
            doc.save(output_buffer)
            output_buffer.seek(0)
            
            # Upload to S3
            s3.put_object(
                Bucket=bucket_name,
                Key=output_key,
                Body=output_buffer.getvalue(),
                ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
            
            return {
                "statusCode": 200,
                "body": json.dumps({
                    "taskId": task_id,
                    "outputKey": output_key,
                    "success": True,
                }),
            }
        
        else:
            return {
                "statusCode": 400,
                "body": json.dumps({
                    "taskId": task_id,
                    "success": False,
                    "error": f"Unknown action: {action}",
                }),
            }
            
    except Exception as e:
        logger.error(f"Error processing DOCX: {str(e)}")
        return {
            "statusCode": 500,
            "body": json.dumps({
                "taskId": event.get("taskId"),
                "success": False,
                "error": str(e),
            }),
        }
