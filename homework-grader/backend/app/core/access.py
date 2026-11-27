"""
Resource lookups that enforce ownership.

Professors may only touch sections they teach; students may only see sections
they are actively enrolled in and their own submissions. Each helper returns
the resource or raises 404/403, so routes stay free of permission logic.
"""

from typing import List

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import Assignment, Enrollment, Section, Submission, User, UserRole


def _not_found(kind: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"{kind} not found")


def enrolled_section_ids(db: Session, student_id: int) -> List[int]:
    rows = db.query(Enrollment.section_id).filter(
        Enrollment.student_id == student_id,
        Enrollment.status == "active",
    ).all()
    return [r.section_id for r in rows]


def owned_section(db: Session, user: User, section_id: int) -> Section:
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise _not_found("Section")
    if section.faculty_id != user.faculty_id:
        raise HTTPException(status_code=403, detail="You do not teach this section")
    return section


def owned_assignment(db: Session, user: User, assignment_id: int) -> Assignment:
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()
    if not assignment:
        raise _not_found("Assignment")
    owned_section(db, user, assignment.section_id)
    return assignment


def owned_submission(db: Session, user: User, submission_id: int) -> Submission:
    submission = db.query(Submission).filter(Submission.id == submission_id).first()
    if not submission:
        raise _not_found("Submission")
    owned_section(db, user, submission.assignment.section_id)
    return submission


def visible_assignment(db: Session, user: User, assignment_id: int) -> Assignment:
    """Professor who teaches it, or a student enrolled in its section."""
    if user.role == UserRole.PROFESSOR:
        return owned_assignment(db, user, assignment_id)
    assignment = db.query(Assignment).filter(
        Assignment.id == assignment_id,
        Assignment.is_active == True,  # noqa: E712
        Assignment.is_published == True,  # noqa: E712
    ).first()
    if not assignment or assignment.section_id not in enrolled_section_ids(db, user.student_id):
        raise _not_found("Assignment")
    return assignment


def visible_submission(db: Session, user: User, submission_id: int) -> Submission:
    """Professor who teaches the section, or the student who submitted it."""
    if user.role == UserRole.PROFESSOR:
        return owned_submission(db, user, submission_id)
    submission = db.query(Submission).filter(
        Submission.id == submission_id,
        Submission.student_id == user.student_id,
    ).first()
    if not submission:
        raise _not_found("Submission")
    return submission
