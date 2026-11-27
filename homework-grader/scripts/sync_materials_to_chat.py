"""
Index every existing course material in the AI-Tutor chat backend, so the
Docs page's "Ask in Chat" can answer from it. Safe to re-run: materials the
chat store already has are skipped. Requires the chat backend on :8000.

    cd homework-grader && backend/../venv/bin/python scripts/sync_materials_to_chat.py
"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

from app.db.session import SessionLocal  # noqa: E402
from app.models import Material  # noqa: E402
from app.services.chat_sync import chat_document_name, indexed_chat_documents, push_material  # noqa: E402


def main():
    existing = indexed_chat_documents()
    db = SessionLocal()
    try:
        materials = db.query(Material).order_by(Material.id).all()
        pushed = skipped = failed = 0
        for m in materials:
            name = chat_document_name(m)
            if name in existing:
                skipped += 1
                continue
            if push_material(m.id, m.file_path, name):
                pushed += 1
            else:
                failed += 1
        print(f"Chat sync: {pushed} indexed, {skipped} already present, {failed} failed")
        return 1 if failed else 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
