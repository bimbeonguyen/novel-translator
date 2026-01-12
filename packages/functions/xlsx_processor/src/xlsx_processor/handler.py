"""
XLSX Processor Lambda Handler

Extracts text from Excel spreadsheets and updates them with translations.
Supports region-based translation (e.g., A1:B10).
"""

import json
import logging
import re
from io import BytesIO
from typing import Any

import boto3
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter, column_index_from_string

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
s3 = boto3.client("s3")


def parse_region(region: str) -> tuple[int, int, int, int]:
    """
    Parse Excel region string (e.g., 'A1:B10') to coordinates.
    Returns (min_row, min_col, max_row, max_col).
    """
    match = re.match(r"([A-Z]+)(\d+):([A-Z]+)(\d+)", region.upper())
    if match:
        min_col = column_index_from_string(match.group(1))
        min_row = int(match.group(2))
        max_col = column_index_from_string(match.group(3))
        max_row = int(match.group(4))
        return (min_row, min_col, max_row, max_col)
    return None


def extract_text(wb, regions: list[str] = None) -> list[dict]:
    """
    Extract text from Excel cells.
    If regions are specified, only extract from those regions.
    """
    segments = []
    
    for sheet_name in wb.sheetnames:
        sheet = wb[sheet_name]
        
        if regions:
            # Extract from specified regions only
            for region in regions:
                coords = parse_region(region)
                if not coords:
                    continue
                    
                min_row, min_col, max_row, max_col = coords
                
                for row in range(min_row, max_row + 1):
                    for col in range(min_col, max_col + 1):
                        cell = sheet.cell(row=row, column=col)
                        if cell.value and isinstance(cell.value, str) and cell.value.strip():
                            segments.append({
                                "sheet": sheet_name,
                                "row": row,
                                "col": col,
                                "address": f"{get_column_letter(col)}{row}",
                                "text": cell.value.strip(),
                            })
        else:
            # Extract all non-empty string cells
            for row in sheet.iter_rows():
                for cell in row:
                    if cell.value and isinstance(cell.value, str) and cell.value.strip():
                        segments.append({
                            "sheet": sheet_name,
                            "row": cell.row,
                            "col": cell.column,
                            "address": cell.coordinate,
                            "text": cell.value.strip(),
                        })
    
    return segments


def update_workbook(wb, translations: list[str], segments: list[dict], insert_mode: str = "replace", separator: str = "\n"):
    """Update Excel with translations."""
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
        
        sheet = wb[segment["sheet"]]
        cell = sheet.cell(row=segment["row"], column=segment["col"])
        cell.value = new_text
    
    return wb


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """
    Extract text from XLSX or update XLSX with translations.
    """
    try:
        action = event["action"]
        task_id = event["taskId"]
        input_key = event["inputKey"]
        bucket_name = event["bucketName"]
        
        logger.info(f"Processing XLSX task {task_id}: action={action}")
        
        # Download file from S3
        response = s3.get_object(Bucket=bucket_name, Key=input_key)
        content = response["Body"].read()
        
        wb = load_workbook(BytesIO(content))
        
        if action == "extract":
            regions = event.get("regions", [])  # Optional: specific regions to extract
            segments = extract_text(wb, regions if regions else None)
            
            return {
                "statusCode": 200,
                "body": json.dumps({
                    "taskId": task_id,
                    "segments": segments,
                    "segmentCount": len(segments),
                    "sheetCount": len(wb.sheetnames),
                    "success": True,
                }),
            }
            
        elif action == "update":
            translations = event["translations"]
            segments = event["segments"]
            output_key = event["outputKey"]
            insert_mode = event.get("insertMode", "replace")
            separator = event.get("separator", "\n")
            
            wb = update_workbook(wb, translations, segments, insert_mode, separator)
            
            output_buffer = BytesIO()
            wb.save(output_buffer)
            output_buffer.seek(0)
            
            s3.put_object(
                Bucket=bucket_name,
                Key=output_key,
                Body=output_buffer.getvalue(),
                ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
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
        logger.error(f"Error processing XLSX: {str(e)}")
        return {
            "statusCode": 500,
            "body": json.dumps({
                "taskId": event.get("taskId"),
                "success": False,
                "error": str(e),
            }),
        }
