from pathlib import Path
from uuid import uuid4
import os
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from google import genai
from google.genai import types
from app.config import APP_NAME, GEMINI_API_KEY, GEMINI_MODEL, UPLOAD_DIR, MAX_FILE_MB
from app.schemas import AskRequest
from app.rag import add_document, list_documents, delete_document, retrieve

app = FastAPI(title=APP_NAME, version="1.0.0")
Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory="app/static"), name="static")

@app.get("/", response_class=HTMLResponse)
def home():
    return Path("app/static/index.html").read_text(encoding="utf-8")

@app.get("/api/health")
def health():
    return {"status": "ok", "app": APP_NAME, "llm_configured": bool(GEMINI_API_KEY)}

@app.post("/api/documents/upload")
async def upload_document(file: UploadFile = File(...)):
    filename = Path(file.filename or "upload").name
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".txt"}:
        raise HTTPException(400, "Only PDF and TXT files are accepted.")
    content = await file.read()
    if not content:
        raise HTTPException(400, "The uploaded file is empty.")
    if len(content) > MAX_FILE_MB * 1024 * 1024:
        raise HTTPException(413, f"File exceeds {MAX_FILE_MB} MB limit.")
    safe_name = f"{uuid4().hex}_{filename}"
    saved_path = Path(UPLOAD_DIR) / safe_name
    saved_path.write_bytes(content)
    try:
        result = add_document(saved_path, filename)
        return {"message": "Document indexed successfully.", **result}
    except Exception as exc:
        saved_path.unlink(missing_ok=True)
        raise HTTPException(400, str(exc))

@app.get("/api/documents")
def documents():
    return {"documents": list_documents()}

@app.delete("/api/documents/{document_id}")
def remove_document(document_id: str):
    count = delete_document(document_id)
    return {"deleted_chunks": count, "document_id": document_id}

@app.post("/api/chat/ask")
def ask_question(payload: AskRequest):
    if not list_documents():
        raise HTTPException(400, "Upload a document before asking questions.")
    try:
        sources = retrieve(payload.question, payload.document_id)
    except Exception as exc:
        raise HTTPException(400, f"Retrieval failed: {exc}")
    if not sources:
        return {"answer": "I could not find relevant information in the selected documents.", "sources": [], "mode": "retrieval-only"}
    context = "\n\n".join(
        f"Source {i+1} ({s['filename']}, chunk {s['chunk']}):\n{s['text']}"
        for i, s in enumerate(sources)
    )
    if not GEMINI_API_KEY:
        answer = ("Gemini API key is not configured, so this is the retrieved context rather than an LLM-generated answer.\n\n"
                  + "\n\n".join(s["text"] for s in sources))
        return {"answer": answer, "sources": sources, "mode": "retrieval-only"}
    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        prompt = f"""You are a careful document question-answering assistant.
Answer the user's question using ONLY the context below.
If the answer is not present, clearly say you could not find it in the uploaded documents.
Do not invent facts. Keep the answer clear and structured.

CONTEXT:
{context}

QUESTION:
{payload.question}
"""
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.2)
        )
        answer = response.text or "The model returned an empty response."
        return {"answer": answer, "sources": sources, "mode": "rag + gemini"}
    except Exception as exc:
        raise HTTPException(502, f"Gemini request failed: {exc}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
