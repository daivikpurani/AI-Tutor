"""
Student workspace: the signed-in student's courses, assignments and grades.
"""

from typing import Dict, List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.serializers import (
    assignment_detail_out,
    assignment_out,
    section_out,
    submission_student_out,
)
from app.core.access import enrolled_section_ids, visible_assignment
from app.core.security import require_student
from app.db.session import get_db
from app.models import Assignment, Section, Submission, TestFeedback, User
from app.services.grading import assessment

router = APIRouter()


def _my_submissions(db: Session, user: User, assignment_id: Optional[int] = None) -> List[Submission]:
    query = db.query(Submission).filter(Submission.student_id == user.student_id)
    if assignment_id is not None:
        query = query.filter(Submission.assignment_id == assignment_id)
    return query.order_by(Submission.submission_date.desc()).all()


def _practice_feedback(db: Session, user: User, assignment_id: int) -> Optional[Dict]:
    row = db.query(TestFeedback).filter(
        TestFeedback.assignment_id == assignment_id,
        TestFeedback.student_id == user.student_id,
    ).first()
    return assessment.for_student(assessment.load(row.feedback_json)) if row else None


def _progress(latest: Optional[Submission], has_practice: bool) -> Dict:
    """Where the student is on an assignment, for status chips and sorting."""
    if latest and latest.grade and latest.grade.is_released:
        status = "graded"
    elif latest:
        status = "submitted"
    elif has_practice:
        status = "practiced"
    else:
        status = "not_started"
    released = latest.grade if status == "graded" else None
    return {
        "status": status,
        "submission_id": latest.id if latest else None,
        "submitted_at": latest.submission_date.isoformat() if latest else None,
        "attempts": latest.attempt_number if latest else 0,
        "score": released.score if released else None,
        "letter_grade": released.letter_grade if released else None,
    }


@router.get("/courses")
def my_courses(user: User = Depends(require_student), db: Session = Depends(get_db)):
    section_ids = enrolled_section_ids(db, user.student_id)
    sections = db.query(Section).filter(Section.id.in_(section_ids)).order_by(Section.id).all() if section_ids else []
    return {"courses": [section_out(s) for s in sections]}


@router.get("/assignments")
def my_assignments(user: User = Depends(require_student), db: Session = Depends(get_db)):
    section_ids = enrolled_section_ids(db, user.student_id)
    if not section_ids:
        return {"assignments": []}

    assignments = (
        db.query(Assignment)
        .filter(
            Assignment.section_id.in_(section_ids),
            Assignment.is_active == True,  # noqa: E712
            Assignment.is_published == True,  # noqa: E712
        )
        .order_by(Assignment.due_date.asc())
        .all()
    )
    latest: Dict[int, Submission] = {}
    for s in _my_submissions(db, user):
        latest.setdefault(s.assignment_id, s)  # list is newest-first
    practiced = {
        row.assignment_id
        for row in db.query(TestFeedback.assignment_id).filter(TestFeedback.student_id == user.student_id)
    }

    return {
        "assignments": [
            {
                **assignment_out(a, for_professor=False),
                "progress": _progress(latest.get(a.id), a.id in practiced),
            }
            for a in assignments
        ]
    }


@router.get("/assignments/{assignment_id}")
def my_assignment(assignment_id: int, user: User = Depends(require_student), db: Session = Depends(get_db)):
    a = visible_assignment(db, user, assignment_id)
    submissions = _my_submissions(db, user, assignment_id)
    practice = _practice_feedback(db, user, assignment_id)
    return {
        "assignment": assignment_detail_out(a, for_professor=False),
        "progress": _progress(submissions[0] if submissions else None, practice is not None),
        "practice_feedback": practice,
        "submissions": [submission_student_out(s) for s in submissions],
    }


@router.get("/submissions")
def my_submissions(user: User = Depends(require_student), db: Session = Depends(get_db)):
    return {"submissions": [submission_student_out(s) for s in _my_submissions(db, user)]}
