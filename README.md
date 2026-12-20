# RAG-Based AI Knowledge Assistant

A practical document-question-answering project built with Python, FastAPI, ChromaDB, Sentence Transformers and Gemini. Upload PDF/TXT files, index their text, ask questions, and view retrieved source chunks.

## Features
- PDF and TXT upload (15 MB default limit)
- Text extraction, chunking and local embedding generation
- Persistent ChromaDB vector store
- Semantic retrieval of relevant chunks
- Gemini-powered grounded answers (optional API key)
- Retrieval-only fallback if no Gemini key is configured
- Source filename and chunk references
- List and delete indexed documents
- Responsive browser interface
- FastAPI interactive API docs at `/docs`

## Requirements
- Windows 10/11, macOS or Linux
- Python 3.10–3.12 recommended
- Internet connection for first-time package/model downloads
- Google Gemini API key for generated answers (optional; retrieval-only mode works without it)

## Windows installation (PowerShell)

1. Extract the ZIP file.
2. Open the extracted `rag_knowledge_assistant` folder in VS Code.
3. Open Terminal / PowerShell in that folder.
4. Create a virtual environment:

   ```powershell
   py -3.11 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

   If PowerShell blocks activation, run:

   ```powershell
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
   .\.venv\Scripts\Activate.ps1
   ```

5. Install dependencies:

   ```powershell
   python -m pip install --upgrade pip
   pip install -r requirements.txt
   ```

   Note: `sentence-transformers` downloads a small embedding model the first time it is used. The first startup/indexing may take longer.

6. Configure Gemini (recommended):
   - Copy `.env.example` and rename the copy to `.env`.
   - Open `.env` and replace `paste_your_api_key_here` with your Google AI Studio API key.
   - Get a key at https://aistudio.google.com/apikey
   - Keep `.env` private; never upload it to GitHub.

   If you do not configure a key, document upload and semantic retrieval still work, and the app displays retrieved passages instead of a generated answer.

7. Start the application:

   ```powershell
   uvicorn app.main:app --reload
   ```

8. Open http://127.0.0.1:8000 in your browser.

## How to use
1. Upload a text-based PDF or TXT file.
2. Wait for the indexing success message.
3. Ask a question about the uploaded material.
4. Read the answer and inspect the retrieved source chunks.
5. Delete documents using the `x` control in the document list.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health and Gemini configuration |
| POST | `/api/documents/upload` | Upload and index PDF/TXT |
| GET | `/api/documents` | List indexed documents |
| DELETE | `/api/documents/{document_id}` | Delete document chunks |
| POST | `/api/chat/ask` | Retrieve context and answer question |

Example request:

```json
{
  "question": "What is database normalization?"
}
```

Interactive API documentation: http://127.0.0.1:8000/docs

## Project structure

```text
rag_knowledge_assistant/
├── app/
│   ├── main.py
│   ├── config.py
│   ├── rag.py
│   ├── schemas.py
│   └── static/
│       ├── index.html
│       ├── style.css
│       └── app.js
├── data/
│   ├── chroma/
│   └── uploads/
├── .env.example
├── .gitignore
├── requirements.txt
└── README.md
```

## Important notes / limitations
- Scanned/image-only PDFs are not OCR-processed. Use a text-based PDF for this version.
- This is an educational MVP, not a production-secure multi-user service.
- There is no login or per-user document isolation yet. Do not upload confidential or sensitive documents to a shared/public deployment.
- Retrieved chunks are evidence, not a guarantee of correctness. RAG can still return incomplete or inaccurate answers.
- The current source references identify filename and chunk number. Page-level citation mapping can be added as an enhancement.
- Uploaded source files are stored in `data/uploads`; deleting a document removes its vectors from ChromaDB but does not currently remove the original file from disk.
- Keep API keys in `.env`; do not commit secrets.

## Troubleshooting

**`py` is not recognized:** Install Python 3.11 from https://www.python.org/downloads/ and enable “Add Python to PATH”.

**PowerShell script execution is disabled:** Use the `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` command shown above.

**Model download is slow:** The embedding model is downloaded once and cached locally. Check your internet connection and retry.

**Gemini error / quota:** Verify the key, model availability and API quota in Google AI Studio. The model can be changed with `GEMINI_MODEL` in `.env`.

**Port 8000 is busy:**
```powershell
uvicorn app.main:app --reload --port 8001
```
Then open http://127.0.0.1:8001.

## Suggested future improvements
- User authentication and per-user document permissions
- OCR for scanned PDFs
- Page-number citations
- Hybrid search and reranking
- Conversation history in PostgreSQL
- Background indexing jobs
- Docker deployment and cloud hosting
- Evaluation with retrieval precision/recall and answer faithfulness
