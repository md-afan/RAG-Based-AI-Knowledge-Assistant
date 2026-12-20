import os
from dotenv import load_dotenv

load_dotenv()

APP_NAME = "RAG-Based AI Knowledge Assistant"
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
CHROMA_PATH = os.getenv("CHROMA_PATH", "data/chroma")
UPLOAD_DIR = os.getenv("UPLOAD_DIR", "data/uploads")
TOP_K = int(os.getenv("TOP_K", "4"))
MAX_FILE_MB = int(os.getenv("MAX_FILE_MB", "15"))
