"""
Professor workspace: the signed-in professor's sections, dashboard and rosters.
"""

from typing import Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.serializers import (
    latest_by_student,
    needs_review,
    section_out,
    student_out,
    submission_row_out,
)
from app.core.access import owned_section
from app.core.security import require_professor
from app.db.session import get_db
from app.models import Assignment, Section, Submission, User

router = APIRouter()

RECENT_SUBMISSIONS = 8


def _my_sections(db: Session, user: User) -> List[Section]:
    return (
        db.query(Section)
        .filter(Section.faculty_id == user.faculty_id, Section.is_active == True)  # noqa: E712
        .order_by(Section.id)
        .all()
    )


def _section_stats(section: Section) -> Dict:
    active_assignments = [a for a in section.assignments if a.is_active]
    latest = [
        s
        for a in active_assignments
        for s in latest_by_student(a.submissions).values()
    ]
    return {
        **section_out(section),
        "enrolled_count": sum(1 for e in section.enrollments if e.status == "active"),
        "assignment_count": len(active_assignments),
        "material_count": len(section.materials),
        "to_review_count": sum(1 for s in latest if needs_review(s)),
        "released_count": sum(1 for s in latest if not needs_review(s)),
    }


@router.get("/sections")
def my_sections(user: User = Depends(require_professor), db: Session = Depends(get_db)):
    return {"sections": [_section_stats(s) for s in _my_sections(db, user)]}


@router.get("/overview")
def overview(user: User = Depends(require_professor), db: Session = Depends(get_db)):
    sections = [_section_stats(s) for s in _my_sections(db, user)]
    section_ids = [s["id"] for s in sections]

    recent = []
    if section_ids:
        recent = (
            db.query(Submission)
            .join(Assignment, Submission.assignment_id == Assignment.id)
            .filter(Assignment.section_id.in_(section_ids), Assignment.is_active == True)  # noqa: E712
            .order_by(Submission.submission_date.desc())
            .limit(RECENT_SUBMISSIONS)
            .all()
        )

    return {
        "sections": sections,
        "stats": {
            "students": sum(s["enrolled_count"] for s in sections),
            "assignments": sum(s["assignment_count"] for s in sections),
            "to_review": sum(s["to_review_count"] for s in sections),
            "released": sum(s["released_count"] for s in sections),
        },
        "recent_submissions": [submission_row_out(s) for s in recent],
    }


@router.get("/sections/{section_id}/roster")
def roster(section_id: int, user: User = Depends(require_professor), db: Session = Depends(get_db)):
    section = owned_section(db, user, section_id)
    students = sorted(
        (e.student for e in section.enrollments if e.status == "active"),
        key=lambda s: (s.last_name, s.first_name),
    )
    return {"section": section_out(section), "students": [student_out(s) for s in students]}
