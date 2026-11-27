"""
Structured AI assessment: the single schema shared by practice feedback
(student "Test with AI") and the assessment of a final submission.

The LLM is asked for JSON in this shape; `normalize` then repairs and
validates whatever comes back so the UI can rely on every field existing
and the numbers adding up. Older flat feedback stored before this schema
existed is upgraded on read by `load`.

Shape (version 2):
{
  "version": 2, "mode": "practice" | "final",
  "score": 42.5, "max_score": 50, "percentage": 85.0, "letter_grade": "B",
  "summary": str,
  "confidence": "high" | "medium" | "low", "confidence_reason": str,
  "questions": [{
      "label": "Q1", "title": str, "score": float, "max_score": float,
      "status": "correct" | "partial" | "incorrect" | "missing",
      "feedback": str, "evidence": str, "fix": str }],
  "strengths": [str],
  "improvements": [{"issue": str, "how_to_fix": str}],
  "misconceptions": [str],
  "next_steps": [{"action": str, "source": {"title": str, "page": int|None} | None}],
  "sources": [{"id": "S1", "title": str, "page": int|None, "excerpt": str}],
  "professor": {"rationale": str, "flags": [str], "suggested_feedback": str},  # final mode only
  "model": str, "generated_at": iso8601
}
"""

import json
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

from app.utils.grades import letter_grade, percentage

VERSION = 2
CONFIDENCE_LEVELS = ("high", "medium", "low")


# ── Small coercion helpers ───────────────────────────────────────────────────

def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, tuple)):
        return "\n".join(_text(v) for v in value if v)
    return str(value).strip()


def _number(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        match = re.search(r"-?\d+(?:\.\d+)?", str(value or ""))
        return float(match.group()) if match else default


def _half(value: float) -> float:
    """Round to the nearest half point."""
    return round(value * 2) / 2


def _text_list(value: Any, limit: int = 6) -> List[str]:
    if isinstance(value, str):
        value = _split_lines(value)
    if not isinstance(value, list):
        return []
    items = [_text(v) for v in value]
    return [v for v in items if v][:limit]


def _split_lines(block: str) -> List[str]:
    """Turn a bullet/numbered text block into a list of items."""
    lines = []
    for raw in (block or "").splitlines():
        line = re.sub(r"^\s*(?:[-*•]|\d+[.)])\s*", "", raw).strip()
        if line:
            lines.append(line.replace("**", ""))
    return lines


# ── Normalization ────────────────────────────────────────────────────────────

def _normalize_questions(raw_questions: Any, max_score: float) -> List[Dict]:
    if not isinstance(raw_questions, list):
        return []

    questions = []
    for i, q in enumerate(raw_questions, 1):
        if not isinstance(q, dict):
            continue
        q_max = max(_number(q.get("max_score"), 0.0), 0.0)
        questions.append({
            "label": _text(q.get("label")) or f"Q{i}",
            "title": _text(q.get("title")),
            "score": max(_number(q.get("score")), 0.0),
            "max_score": q_max,
            "status": _text(q.get("status")).lower(),
            "feedback": _text(q.get("feedback")),
            "evidence": _text(q.get("evidence")),
            "fix": _text(q.get("fix")),
        })
    if not questions:
        return []

    # Missing point values: split the total evenly.
    if all(q["max_score"] == 0 for q in questions):
        for q in questions:
            q["max_score"] = max_score / len(questions)

    # Point values must add up to the assignment total; rescale if the model drifted.
    total_max = sum(q["max_score"] for q in questions)
    factor = max_score / total_max if total_max else 1.0
    for q in questions:
        q["max_score"] = _half(q["max_score"] * factor)
        q["score"] = _half(min(q["score"] * factor, q["max_score"]))
    # Absorb rounding drift into the last question so the column sums exactly.
    drift = max_score - sum(q["max_score"] for q in questions)
    questions[-1]["max_score"] = _half(questions[-1]["max_score"] + drift)
    questions[-1]["score"] = min(questions[-1]["score"], questions[-1]["max_score"])

    for q in questions:
        q["status"] = _consistent_status(q)
    return questions


def _consistent_status(q: Dict) -> str:
    """Points are authoritative; the label must agree (never 'correct' at 9.5/11)."""
    if q["score"] <= 0:
        return "missing" if q["status"] == "missing" else "incorrect"
    if q["score"] >= q["max_score"]:
        return "correct"
    return "partial"


def _resolve_source(ref: Any, sources: List[Dict]) -> Optional[Dict]:
    """Map a model citation like "S2" to the actual retrieved material."""
    ref = _text(ref)
    if not ref:
        return None
    for s in sources:
        if ref.upper() == s["id"] or ref.lower() == s["title"].lower():
            return {"title": s["title"], "page": s.get("page")}
    return None


def _name_mismatch_flag(name_on_work: str, student_name: str) -> Optional[str]:
    """Flag work signed by someone other than the submitter (no shared name part)."""
    def parts(name: str) -> set:
        return {p for p in re.findall(r"[a-z]+", name.lower()) if len(p) > 1}

    if not name_on_work or not student_name or name_on_work.lower() in ("null", "none"):
        return None
    if parts(name_on_work) & parts(student_name):
        return None
    return (
        f"The work is signed \"{name_on_work}\" but was submitted by {student_name}. "
        "Confirm it is their own work before releasing."
    )


def normalize(
    raw: Dict,
    *,
    max_score: float,
    mode: str,
    sources: Optional[List[Dict]] = None,
    model: str = "",
    student_name: str = "",
) -> Dict:
    """Coerce an LLM response into a complete, internally consistent assessment."""
    sources = sources or []
    questions = _normalize_questions(raw.get("questions"), max_score)

    if questions:
        score = sum(q["score"] for q in questions)
    else:
        score = _half(min(max(_number(raw.get("score")), 0.0), max_score))

    confidence = _text(raw.get("confidence")).lower()
    if confidence not in CONFIDENCE_LEVELS:
        confidence = "medium"

    improvements = []
    for item in raw.get("improvements") or []:
        if isinstance(item, dict):
            issue, fix = _text(item.get("issue")), _text(item.get("how_to_fix"))
        else:
            issue, fix = _text(item), ""
        if issue:
            improvements.append({"issue": issue, "how_to_fix": fix})

    next_steps = []
    for item in raw.get("next_steps") or []:
        if isinstance(item, dict):
            action, source = _text(item.get("action")), _resolve_source(item.get("source"), sources)
        else:
            action, source = _text(item), None
        if action:
            next_steps.append({"action": action, "source": source})

    assessment = {
        "version": VERSION,
        "mode": mode,
        "score": score,
        "max_score": max_score,
        "percentage": percentage(score, max_score),
        "letter_grade": letter_grade(percentage(score, max_score)),
        "summary": _text(raw.get("summary")),
        "confidence": confidence,
        "confidence_reason": _text(raw.get("confidence_reason")),
        "questions": questions,
        "strengths": _text_list(raw.get("strengths")),
        "improvements": improvements[:6],
        "misconceptions": _text_list(raw.get("misconceptions"), limit=4),
        "next_steps": next_steps[:5],
        "sources": sources,
        "model": model,
        "generated_at": datetime.utcnow().isoformat() + "Z",
    }

    if mode == "final":
        prof = raw.get("professor") if isinstance(raw.get("professor"), dict) else {}
        mismatch = _name_mismatch_flag(_text(raw.get("name_on_work")), student_name)
        assessment["professor"] = {
            "rationale": _text(prof.get("rationale")),
            "flags": ([mismatch] if mismatch else []) + _text_list(prof.get("flags"), limit=5),
            "suggested_feedback": _text(prof.get("suggested_feedback")),
        }
    return assessment


# ── Storage & audiences ──────────────────────────────────────────────────────

def dump(assessment: Dict) -> str:
    return json.dumps(assessment)


def load(stored: Optional[str]) -> Optional[Dict]:
    """Parse stored feedback JSON, upgrading pre-v2 flat feedback."""
    if not stored:
        return None
    try:
        data = json.loads(stored)
    except (TypeError, ValueError):
        return None
    if not isinstance(data, dict):
        return None
    if data.get("version") == VERSION:
        for q in data.get("questions", []):
            q["status"] = _consistent_status(q)
        return data
    return _upgrade_legacy(data)


def _upgrade_legacy(data: Dict) -> Dict:
    """v1 stored flat strings: score, summary, strengths, weaknesses, suggestions."""
    max_score = _number(data.get("max_score"), 100.0) or 100.0
    return normalize(
        {
            "score": data.get("score"),
            "summary": data.get("summary"),
            "confidence": "medium",
            "strengths": _split_lines(_text(data.get("strengths"))),
            "improvements": [{"issue": line} for line in _split_lines(_text(data.get("weaknesses")))],
            "next_steps": _split_lines(_text(data.get("suggestions"))),
        },
        max_score=max_score,
        mode="practice",
    )


def for_student(assessment: Optional[Dict], *, include_scores: bool = True) -> Optional[Dict]:
    """
    Student-safe view: never includes professor-only notes. When the
    professor's released score differs from the AI's, per-question AI points
    are hidden so the student is not shown two conflicting grades.
    """
    if not assessment:
        return None
    view = {k: v for k, v in assessment.items() if k != "professor"}
    if not include_scores:
        view["questions"] = [
            {k: v for k, v in q.items() if k not in ("score", "max_score")}
            for q in assessment.get("questions", [])
        ]
        for key in ("score", "percentage", "letter_grade"):
            view.pop(key, None)
    return view
