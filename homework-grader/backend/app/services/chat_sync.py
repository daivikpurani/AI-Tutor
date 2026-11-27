"""
Mirror course materials into the AI-Tutor chat backend's vector store, so
students can ask the chatbot about the exact PDFs their professor uploaded.

The chat backend (backend_python, port 8000) has its own ChromaDB and
embeddings; we hand it the original PDF via its /api/upload endpoint under a
stable per-material filename, which the Docs page then uses to scope questions
to that one document. Everything here is best-effort: the grader never fails
because the chat backend is down.
"""

import os
import re

import httpx
from loguru import logger

CHAT_API_URL = os.getenv("CHAT_API_URL", "http://localhost:8000")


def chat_document_name(material) -> str:
    """Stable filename the chat backend stores this material's chunks under."""
    base = re.sub(r"[^A-Za-z0-9.-]+", "_", material.file_name or "material.pdf").strip("_.")
    if not base.lower().endswith(".pdf"):
        base += ".pdf"
    return f"m{material.id}_{base}"


def indexed_chat_documents() -> set:
    """Filenames already in the chat store (empty set if it's unreachable)."""
    try:
        res = httpx.get(f"{CHAT_API_URL}/api/documents", timeout=10)
        res.raise_for_status()
        return {d.get("filename") for d in res.json().get("documents", [])}
    except Exception as e:
        logger.warning(f"Chat backend unreachable while listing documents: {e}")
        return set()


def push_material(material_id: int, file_path: str, name: str) -> bool:
    """Upload one material PDF to the chat backend. Returns True on success."""
    if not file_path or not os.path.isfile(file_path):
        logger.warning(f"Chat sync skipped material {material_id}: file missing")
        return False
    try:
        with open(file_path, "rb") as f:
            res = httpx.post(
                f"{CHAT_API_URL}/api/upload",
                files={"file": (name, f, "application/pdf")},
                timeout=300,
            )
        res.raise_for_status()
        logger.info(f"Chat sync: material {material_id} indexed as {name}")
        return True
    except Exception as e:
        logger.warning(f"Chat sync failed for material {material_id}: {e}")
        return False
