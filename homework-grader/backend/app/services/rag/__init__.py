"""
RAG (Retrieval-Augmented Generation) service for context retrieval.
"""

from typing import Dict, List

from loguru import logger

from app.services.vector_store import vector_store_service

EXCERPT_CHARS = 280


class RAGService:
    """Retrieves relevant course-material chunks, keeping their provenance."""

    def __init__(self):
        self.vector_store = vector_store_service

    def retrieve_sources(self, query_text: str, collection_name: str, n_results: int = 6) -> List[Dict]:
        """
        Return the most relevant chunks as citeable sources:
        [{"id": "S1", "title", "page", "material_id", "text", "excerpt"}].
        Retrieval failures degrade to no context rather than failing grading.
        """
        try:
            results = self.vector_store.query_documents(
                collection_name=collection_name,
                query_text=query_text,
                n_results=n_results,
            )
        except Exception as e:
            logger.error(f"Context retrieval failed for {collection_name}: {e}")
            return []

        documents = (results.get("documents") or [[]])[0]
        metadatas = (results.get("metadatas") or [[]])[0] or [{}] * len(documents)

        sources = []
        for i, (text, meta) in enumerate(zip(documents, metadatas), 1):
            meta = meta or {}
            excerpt = " ".join(text.split())
            sources.append({
                "id": f"S{i}",
                "title": meta.get("title") or "Course material",
                "page": meta.get("page_number"),
                "material_id": meta.get("material_id"),
                "text": text,
                "excerpt": excerpt[:EXCERPT_CHARS] + ("…" if len(excerpt) > EXCERPT_CHARS else ""),
            })
        logger.info(f"Retrieved {len(sources)} context chunks from {collection_name}")
        return sources


rag_service = RAGService()
