"""
Legacy list endpoints (used by the standalone homework-grader frontend),
scoped to the signed-in professor's sections.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import require_professor
from app.db.session import get_db
from app.models import Section, Assignment, Student, Enrollment, User

router = APIRouter()


@router.get("/sections")
def list_sections(user: User = Depends(require_professor), db: Session = Depends(get_db)):
    """List the professor's sections for dropdowns."""
    sections = (
        db.query(Section)
        .filter(Section.is_active == True, Section.faculty_id == user.faculty_id)
        .order_by(Section.id)
        .all()
    )
    return {
        "sections": [
            {
                "id": s.id,
                "section_number": s.section_number,
                "semester": s.semester,
                "year": s.year,
                "section_code": s.section_code,
                "course_code": s.course.course_code if s.course else None,
                "course_name": s.course.course_name if s.course else None,
            }
            for s in sections
        ]
    }


@router.get("/assignments")
def list_assignments(user: User = Depends(require_professor), db: Session = Depends(get_db)):
    """List published assignments in the professor's sections."""
    assignments = (
        db.query(Assignment)
        .join(Section, Assignment.section_id == Section.id)
        .filter(Assignment.is_active == True, Assignment.is_published == True)
        .filter(Section.faculty_id == user.faculty_id)
        .order_by(Assignment.id)
        .all()
    )
    return {
        "assignments": [
            {
                "id": a.id,
                "title": a.title,
                "section_id": a.section_id,
                "section_code": a.section.section_code if a.section else None,
                "max_score": a.max_score,
                "due_date": a.due_date.isoformat() if a.due_date else None,
            }
            for a in assignments
        ]
    }


@router.get("/students")
def list_students(user: User = Depends(require_professor), db: Session = Depends(get_db)):
    """List active students enrolled in the professor's sections."""
    students = (
        db.query(Student)
        .join(Enrollment, Enrollment.student_id == Student.id)
        .join(Section, Enrollment.section_id == Section.id)
        .filter(Student.is_active == True, Section.faculty_id == user.faculty_id)
        .distinct()
        .order_by(Student.id)
        .all()
    )
    return {
        "students": [
            {
                "id": s.id,
                "first_name": s.first_name,
                "last_name": s.last_name,
                "full_name": s.full_name,
                "email": s.email,
                "sfsu_id": s.sfsu_id,
            }
            for s in students
        ]
    }
