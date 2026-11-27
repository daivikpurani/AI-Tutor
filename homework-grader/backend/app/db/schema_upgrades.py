"""
Additive, idempotent schema upgrades for existing databases.

`Base.metadata.create_all` creates missing tables but never alters existing
ones, so columns added to existing models are applied here at startup.
Every statement is safe to re-run.
"""

from sqlalchemy import text
from sqlalchemy.engine import Engine
from loguru import logger

_UPGRADES = [
    "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS ai_status VARCHAR(20)",
    "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS ai_assessment TEXT",
    "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS ai_error TEXT",
    "ALTER TABLE submissions ADD COLUMN IF NOT EXISTS ai_assessed_at TIMESTAMP",
    "ALTER TABLE grades ADD COLUMN IF NOT EXISTS released_at TIMESTAMP",
    "ALTER TABLE grades ADD COLUMN IF NOT EXISTS share_ai_feedback BOOLEAN NOT NULL DEFAULT TRUE",
]

# Assessments interrupted by a server restart would otherwise stay "running" forever.
_RECOVER_INTERRUPTED = """
    UPDATE submissions
    SET ai_status = 'failed', ai_error = 'Interrupted by a server restart. Re-run the assessment.'
    WHERE ai_status IN ('queued', 'running')
"""


def apply_schema_upgrades(engine: Engine) -> None:
    with engine.begin() as conn:
        for statement in _UPGRADES:
            conn.execute(text(statement))
        recovered = conn.execute(text(_RECOVER_INTERRUPTED)).rowcount
    if recovered:
        logger.warning(f"Marked {recovered} interrupted AI assessment(s) as failed")
    logger.info("Schema upgrades applied")
