#!/bin/bash
# Start the AI Homework Grader for a local demo:
#   grader API  → http://localhost:8001   (homework-grader/backend)
#   chat API    → http://localhost:8000   (backend_python; answers from course materials)
#   frontend    → http://localhost:3000/#/grading
#
# Seeds the demo accounts first (idempotent; never touches existing data).
# Requires PostgreSQL running locally. Ctrl+C stops everything.

set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
PY="$ROOT/homework-grader/backend/venv/bin/python"
CHAT_PY="$ROOT/backend_python/venv/bin/python"

pg_isready -q || { echo "PostgreSQL is not running. Start it first (e.g. brew services start postgresql)."; exit 1; }

echo "Seeding demo accounts…"
(cd "$ROOT/homework-grader" && "$PY" scripts/seed_demo_accounts.py)

trap 'kill 0' EXIT INT TERM

(cd "$ROOT/homework-grader/backend" && "$PY" -m uvicorn app.main:app --port 8001 --reload --reload-dir app) &
(cd "$ROOT/backend_python" && "$CHAT_PY" -m uvicorn main:app --host 127.0.0.1 --port 8000) &
(cd "$ROOT/frontend" && npm run dev -- --port 3000) &

# Once the chat API is up: index any materials it doesn't have yet, then send
# one throwaway question so the first real one isn't slowed by model loading
(for _ in $(seq 1 60); do curl -sf http://localhost:8000/api/health >/dev/null && break; sleep 2; done
 cd "$ROOT/homework-grader" && "$PY" scripts/sync_materials_to_chat.py 2>/dev/null | tail -1
 curl -sf -m 60 -X POST http://localhost:8000/api/search -H 'Content-Type: application/json' -d '{"query":"spanning tree"}' >/dev/null  
 echo "Chat ready: Docs → pick a material → Ask in Chat") &

echo
echo "Grader: http://localhost:3000/#/grading"
echo "Tip: sign in as the professor in one browser and a student in another (or a private window)."
wait
