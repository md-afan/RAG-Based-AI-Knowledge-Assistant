from pathlib import Path
from uuid import uuid4
import chromadb
from sentence_transformers import SentenceTransformer
from pypdf import PdfReader
from app.config import CHROMA_PATH, UPLOAD_DIR, EMBEDDING_MODEL, TOP_K

Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
Path(CHROMA_PATH).mkdir(parents=True, exist_ok=True)

_client = chromadb.PersistentClient(path=CHROMA_PATH)
_collection = _client.get_or_create_collection(
    name="knowledge_documents",
    metadata={"hnsw:space": "cosine"}
)
_embedder = None

def embedder():
    global _embedder
    if _embedder is None:
        _embedder = SentenceTransformer(EMBEDDING_MODEL)
    return _embedder

def extract_text(path: Path) -> str:
    if path.suffix.lower() == ".pdf":
        reader = PdfReader(str(path))
        pages = []
        for page_no, page in enumerate(reader.pages, start=1):
            text = page.extract_text() or ""
            if text.strip():
                pages.append(f"[Page {page_no}]\\n{text}")
        return "\\n\\n".join(pages)
    if path.suffix.lower() == ".txt":
        return path.read_text(encoding="utf-8", errors="ignore")
    raise ValueError("Only PDF and TXT files are supported.")

def split_text(text: str, chunk_size: int = 900, overlap: int = 150):
    text = " ".join(text.split())
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end == len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks

def add_document(path: Path, original_name: str):
    text = extract_text(path)
    if len(text.strip()) < 30:
        raise ValueError("Not enough readable text. Scanned PDFs need OCR before upload.")
    chunks = split_text(text)
    vectors = embedder().encode(chunks, normalize_embeddings=True).tolist()
    doc_id = str(uuid4())
    ids = [f"{doc_id}_{i}" for i in range(len(chunks))]
    metadatas = [
        {"document_id": doc_id, "filename": original_name, "chunk": i + 1}
        for i in range(len(chunks))
    ]
    _collection.add(ids=ids, documents=chunks, embeddings=vectors, metadatas=metadatas)
    return {"document_id": doc_id, "filename": original_name, "chunks": len(chunks)}

def list_documents():
    data = _collection.get(include=["metadatas"])
    found = {}
    for meta in data.get("metadatas") or []:
        if not meta:
            continue
        did = meta["document_id"]
        if did not in found:
            found[did] = {"document_id": did, "filename": meta["filename"], "chunks": 0}
        found[did]["chunks"] += 1
    return list(found.values())

def delete_document(document_id: str):
    result = _collection.get(where={"document_id": document_id}, include=[])
    ids = result.get("ids", [])
    if ids:
        _collection.delete(ids=ids)
    return len(ids)

def retrieve(question: str, document_id: str | None = None, top_k: int = TOP_K):
    query_vector = embedder().encode([question], normalize_embeddings=True).tolist()[0]
    where = {"document_id": document_id} if document_id else None
    result = _collection.query(
        query_embeddings=[query_vector],
        n_results=top_k,
        where=where,
        include=["documents", "metadatas", "distances"]
    )
    docs = result.get("documents", [[]])[0] or []
    metas = result.get("metadatas", [[]])[0] or []
    distances = result.get("distances", [[]])[0] or []
    return [
        {"text": doc, "filename": meta.get("filename", "Unknown"),
         "chunk": meta.get("chunk"), "distance": round(float(dist), 4)}
        for doc, meta, dist in zip(docs, metas, distances)
    ]
