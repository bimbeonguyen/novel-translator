# Novel Translator SST

AI-powered document translation service built with SST, Next.js, and Python Lambda functions.

## Architecture

```
docutranslate-sst/
├── sst.config.ts             # SST configuration
├── infra/                    # Infrastructure as Code
│   ├── storage.ts            # S3, DynamoDB
│   ├── queue.ts              # SQS
│   ├── functions.ts          # Python Lambda definitions
│   └── web.ts                # Next.js app
├── packages/
│   ├── web/                  # Next.js frontend
│   └── functions/            # Python Lambda functions
│       ├── docling_converter/   # PDF to Markdown (Container)
│       ├── docx_processor/      # Word documents
│       ├── pptx_processor/      # PowerPoint
│       ├── xlsx_processor/      # Excel
│       ├── epub_processor/      # EPUB ebooks
│       └── task_router/         # Task routing
```

## Prerequisites

- Node.js 18+
- Python 3.11+
- AWS CLI configured
- Docker (for docling container)
- uv (Python package manager)

## Getting Started

```bash
# Install dependencies
npm install

# Install Python dependencies
cd packages/functions
uv sync
cd ../..

# Start development
npx sst dev
```

## Deployment

```bash
# Deploy to dev
npx sst deploy --stage dev

# Deploy to production
npx sst deploy --stage production

# Remove deployment
npx sst remove --stage dev
```

## Supported Formats

- **PDF** - Using docling (AI-powered conversion)
- **DOCX** - Word documents
- **PPTX** - PowerPoint presentations
- **XLSX** - Excel spreadsheets
- **EPUB** - Ebooks
- **MD** - Markdown
- **TXT** - Plain text
- **JSON** - JSON files
- **SRT/ASS** - Subtitles
- **HTML** - Web pages

## License

MIT
