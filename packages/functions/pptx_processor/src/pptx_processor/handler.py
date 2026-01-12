"""
PPTX Processor Lambda Handler

Extracts text from PowerPoint presentations and updates them with translations.
Preserves slide formatting and layout.
"""

import json
import logging
from io import BytesIO
from typing import Any

import boto3
from pptx import Presentation
from pptx.util import Pt

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
s3 = boto3.client("s3")


def extract_text(prs: Presentation) -> list[dict]:
    """
    Extract text from PowerPoint slides.
    Returns a list of segments with their location info.
    """
    segments = []
    
    for slide_idx, slide in enumerate(prs.slides):
        for shape_idx, shape in enumerate(slide.shapes):
            if not shape.has_text_frame:
                continue
                
            for para_idx, paragraph in enumerate(shape.text_frame.paragraphs):
                text = paragraph.text.strip()
                if text:
                    segments.append({
                        "type": "text",
                        "slideIndex": slide_idx,
                        "shapeIndex": shape_idx,
                        "paragraphIndex": para_idx,
                        "text": text,
                    })
            
            # Handle tables if present
            if shape.has_table:
                table = shape.table
                for row_idx, row in enumerate(table.rows):
                    for cell_idx, cell in enumerate(row.cells):
                        text = cell.text.strip()
                        if text:
                            segments.append({
                                "type": "table",
                                "slideIndex": slide_idx,
                                "shapeIndex": shape_idx,
                                "rowIndex": row_idx,
                                "cellIndex": cell_idx,
                                "text": text,
                            })
    
    return segments


def update_presentation(prs: Presentation, translations: list[str], segments: list[dict], insert_mode: str = "replace", separator: str = "\n") -> Presentation:
    """Update PowerPoint with translations."""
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
        
        slide_idx = segment["slideIndex"]
        shape_idx = segment["shapeIndex"]
        
        if slide_idx >= len(prs.slides):
            continue
            
        slide = prs.slides[slide_idx]
        shapes = list(slide.shapes)
        
        if shape_idx >= len(shapes):
            continue
            
        shape = shapes[shape_idx]
        
        if segment["type"] == "text":
            para_idx = segment["paragraphIndex"]
            if shape.has_text_frame and para_idx < len(shape.text_frame.paragraphs):
                paragraph = shape.text_frame.paragraphs[para_idx]
                # Preserve first run formatting
                if paragraph.runs:
                    for run in paragraph.runs[1:]:
                        run.text = ""
                    paragraph.runs[0].text = new_text
                else:
                    paragraph.text = new_text
                    
        elif segment["type"] == "table" and shape.has_table:
            row_idx = segment["rowIndex"]
            cell_idx = segment["cellIndex"]
            table = shape.table
            
            if row_idx < len(table.rows):
                row = table.rows[row_idx]
                if cell_idx < len(row.cells):
                    cell = row.cells[cell_idx]
                    cell.text = new_text
    
    return prs


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """
    Extract text from PPTX or update PPTX with translations.
    """
    try:
        action = event["action"]
        task_id = event["taskId"]
        input_key = event["inputKey"]
        bucket_name = event["bucketName"]
        
        logger.info(f"Processing PPTX task {task_id}: action={action}")
        
        # Download file from S3
        response = s3.get_object(Bucket=bucket_name, Key=input_key)
        content = response["Body"].read()
        
        prs = Presentation(BytesIO(content))
        
        if action == "extract":
            segments = extract_text(prs)
            
            return {
                "statusCode": 200,
                "body": json.dumps({
                    "taskId": task_id,
                    "segments": segments,
                    "segmentCount": len(segments),
                    "slideCount": len(prs.slides),
                    "success": True,
                }),
            }
            
        elif action == "update":
            translations = event["translations"]
            segments = event["segments"]
            output_key = event["outputKey"]
            insert_mode = event.get("insertMode", "replace")
            separator = event.get("separator", "\n")
            
            prs = update_presentation(prs, translations, segments, insert_mode, separator)
            
            output_buffer = BytesIO()
            prs.save(output_buffer)
            output_buffer.seek(0)
            
            s3.put_object(
                Bucket=bucket_name,
                Key=output_key,
                Body=output_buffer.getvalue(),
                ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation",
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
        logger.error(f"Error processing PPTX: {str(e)}")
        return {
            "statusCode": 500,
            "body": json.dumps({
                "taskId": event.get("taskId"),
                "success": False,
                "error": str(e),
            }),
        }
