# DocuTranslate Python Lambda Functions

This directory contains Python Lambda functions for document processing.

## Structure

- `docling_converter/` - PDF/Image to Markdown conversion using docling (Container)
- `docx_processor/` - Word document extraction and update
- `pptx_processor/` - PowerPoint presentation extraction and update
- `xlsx_processor/` - Excel spreadsheet extraction and update
- `epub_processor/` - EPUB ebook extraction and update
- `task_router/` - Routes tasks to appropriate processor

## Development

```bash
# Install uv if not already installed
pip install uv

# Sync all dependencies
uv sync

# Run tests
uv run pytest
```

## Deployment

These functions are automatically deployed by SST when you run:

```bash
# From project root
npx sst dev    # Development
npx sst deploy # Production
```
