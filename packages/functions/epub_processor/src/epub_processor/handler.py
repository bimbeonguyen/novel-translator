"""
EPUB Processor Lambda Handler

Extracts text from EPUB ebooks and updates them with translations.
Preserves chapter structure and HTML formatting.
"""

import json
import logging
import tempfile
from io import BytesIO
from pathlib import Path
from typing import Any

import boto3
import ebooklib
from bs4 import BeautifulSoup
from ebooklib import epub

# Configure logging
logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Initialize AWS clients
s3 = boto3.client("s3")


def extract_text(book: epub.EpubBook) -> list[dict]:
    """
    Extract text from EPUB chapters.
    Returns a list of segments with their location info.
    """
    segments = []
    
    for item in book.get_items():
        if item.get_type() == ebooklib.ITEM_DOCUMENT:
            content = item.get_content().decode("utf-8")
            soup = BeautifulSoup(content, "html.parser")
            
            # Extract paragraphs
            for para_idx, para in enumerate(soup.find_all(["p", "h1", "h2", "h3", "h4", "h5", "h6"])):
                text = para.get_text().strip()
                if text:
                    segments.append({
                        "type": "paragraph",
                        "itemId": item.get_id(),
                        "itemName": item.get_name(),
                        "tagName": para.name,
                        "paragraphIndex": para_idx,
                        "text": text,
                    })
    
    return segments


def update_book(book: epub.EpubBook, translations: list[str], segments: list[dict], insert_mode: str = "replace", separator: str = "\n") -> epub.EpubBook:
    """Update EPUB with translations."""
    # Group segments by item
    segments_by_item = {}
    for i, seg in enumerate(segments):
        item_id = seg["itemId"]
        if item_id not in segments_by_item:
            segments_by_item[item_id] = []
        segments_by_item[item_id].append((i, seg))
    
    for item in book.get_items():
        if item.get_type() != ebooklib.ITEM_DOCUMENT:
            continue
            
        item_id = item.get_id()
        if item_id not in segments_by_item:
            continue
        
        content = item.get_content().decode("utf-8")
        soup = BeautifulSoup(content, "html.parser")
        
        # Process each paragraph
        all_tags = soup.find_all(["p", "h1", "h2", "h3", "h4", "h5", "h6"])
        
        for trans_idx, seg in segments_by_item[item_id]:
            if trans_idx >= len(translations):
                continue
                
            para_idx = seg["paragraphIndex"]
            if para_idx >= len(all_tags):
                continue
            
            tag = all_tags[para_idx]
            original = seg["text"]
            translated = translations[trans_idx]
            
            if insert_mode == "replace":
                new_text = translated
            elif insert_mode == "append":
                new_text = f"{original}{separator}{translated}"
            elif insert_mode == "prepend":
                new_text = f"{translated}{separator}{original}"
            else:
                new_text = translated
            
            tag.string = new_text
        
        # Update item content
        item.set_content(str(soup).encode("utf-8"))
    
    return book


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """
    Extract text from EPUB or update EPUB with translations.
    """
    try:
        action = event["action"]
        task_id = event["taskId"]
        input_key = event["inputKey"]
        bucket_name = event["bucketName"]
        
        logger.info(f"Processing EPUB task {task_id}: action={action}")
        
        # Download file from S3 to temp file (ebooklib needs file path)
        response = s3.get_object(Bucket=bucket_name, Key=input_key)
        content = response["Body"].read()
        
        with tempfile.NamedTemporaryFile(suffix=".epub", delete=False) as tmp:
            tmp.write(content)
            tmp_path = tmp.name
        
        book = epub.read_epub(tmp_path)
        
        if action == "extract":
            segments = extract_text(book)
            
            # Clean up temp file
            Path(tmp_path).unlink()
            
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
            
            book = update_book(book, translations, segments, insert_mode, separator)
            
            # Save to temp file
            output_tmp = tempfile.NamedTemporaryFile(suffix=".epub", delete=False)
            output_tmp_path = output_tmp.name
            output_tmp.close()
            
            epub.write_epub(output_tmp_path, book)
            
            # Upload to S3
            with open(output_tmp_path, "rb") as f:
                s3.put_object(
                    Bucket=bucket_name,
                    Key=output_key,
                    Body=f.read(),
                    ContentType="application/epub+zip",
                )
            
            # Clean up temp files
            Path(tmp_path).unlink()
            Path(output_tmp_path).unlink()
            
            return {
                "statusCode": 200,
                "body": json.dumps({
                    "taskId": task_id,
                    "outputKey": output_key,
                    "success": True,
                }),
            }
        
        else:
            Path(tmp_path).unlink()
            return {
                "statusCode": 400,
                "body": json.dumps({
                    "taskId": task_id,
                    "success": False,
                    "error": f"Unknown action: {action}",
                }),
            }
            
    except Exception as e:
        logger.error(f"Error processing EPUB: {str(e)}")
        return {
            "statusCode": 500,
            "body": json.dumps({
                "taskId": event.get("taskId"),
                "success": False,
                "error": str(e),
            }),
        }
