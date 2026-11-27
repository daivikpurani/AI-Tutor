"""
Response shapes shared across routers.

Professor and student views of the same records differ deliberately:
students never see grading instructions, professor-only AI notes, or a
grade before it is released.
"""

import os
from typing import Dict, List, Optional

from app.models import Assignment, Grade, Section, Student, Submission, User
from app.services.grading import assessment


def _iso(dt) -> Optional[str]:
    return dt.isoformat() if dt else None


def user_out(user: User) -> Dict:
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role.value,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": user.full_name,
        "faculty_id": user.faculty_id,
        "student_id": user.student_id,
    }


def student_out(student: Student) -> Dict:
    return {
        "id": student.id,
        "full_name": student.full_name,
        "first_name": student.first_name,
        "last_name": student.last_name,
        "email": student.email,
        "sfsu_id": student.sfsu_id,
    }


def section_out(section: Section) -> Dict:
    course = section.course
    return {
        "id": section.id,
        "section_code": section.section_code,
        "course_code": course.course_code if course else None,
        "course_name": course.course_name if course else None,
        "semester": section.semester,
        "year": section.year,
        "schedule": section.schedule_display,
        "location": section.location,
        "professor_name": f"Prof. {section.faculty.last_name}" if section.faculty else None,
    }


def assignment_out(a: Assignment, *, for_professor: bool) -> Dict:
    out = {
        "id": a.id,
        "title": a.title,
        "description": a.description,
        "section_id": a.section_id,
        "section_code": a.section.section_code if a.section else None,
        "course_name": a.section.course.course_name if a.section and a.section.course else None,
        "release_at": _iso(a.release_at),
        "due_date": _iso(a.due_date),
        "is_overdue": a.is_overdue(),
        "max_score": a.max_score,
        "late_submission_allowed": a.late_submission_allowed,
        "has_questions_pdf": bool(a.attachment_file_path and os.path.isfile(a.attachment_file_path)),
    }
    if for_professor:
        out["grading_instructions"] = a.grading_instructions
    return out


def assignment_detail_out(a: Assignment, *, for_professor: bool) -> Dict:
    return {**assignment_out(a, for_professor=for_professor), "questions_content": a.questions_content}


def grade_out(grade: Optional[Grade]) -> Optional[Dict]:
    if not grade:
        return None
    return {
        "score": grade.score,
        "max_score": grade.max_score,
        "percentage": round(grade.percentage, 1),
        "letter_grade": grade.letter_grade,
        "professor_feedback": grade.professor_feedback,
        "is_released": grade.is_released,
        "released_at": _iso(grade.released_at),
        "share_ai_feedback": grade.share_ai_feedback,
    }


def _is_late(s: Submission) -> bool:
    due = s.assignment.due_date if s.assignment else None
    return bool(due and s.submission_date and s.submission_date > due)


def _ai_score(s: Submission) -> Optional[float]:
    result = assessment.load(s.ai_assessment)
    return result["score"] if result else None


def submission_row_out(s: Submission) -> Dict:
    """Compact row for professor queues and lists."""
    return {
        "id": s.id,
        "assignment_id": s.assignment_id,
        "assignment_title": s.assignment.title if s.assignment else None,
        "student": student_out(s.student) if s.student else None,
        "submission_date": _iso(s.submission_date),
        "attempt_number": s.attempt_number,
        "is_late": _is_late(s),
        "ai_status": s.ai_status,
        "ai_score": _ai_score(s),
        "max_score": s.assignment.max_score if s.assignment else None,
        "grade": grade_out(s.grade),
    }


def submission_professor_out(s: Submission, *, has_file: bool) -> Dict:
    return {
        **submission_row_out(s),
        "section_code": s.assignment.section.section_code if s.assignment else None,
        "file_name": s.file_name,
        "has_file": has_file,
        "submission_text": s.submission_text,
        "practice_feedback": assessment.load(s.pre_submission_feedback),
        "ai": {
            "status": s.ai_status,
            "error": s.ai_error,
            "assessed_at": _iso(s.ai_assessed_at),
            "assessment": assessment.load(s.ai_assessment),
        },
    }


def submission_student_out(s: Submission) -> Dict:
    grade = s.grade if s.grade and s.grade.is_released else None
    ai_feedback = None
    if grade and grade.share_ai_feedback:
        ai_result = assessment.load(s.ai_assessment)
        # Only show AI points when they agree with the professor's final score.
        same_score = bool(ai_result) and abs(ai_result["score"] - grade.score) < 0.01
        ai_feedback = assessment.for_student(ai_result, include_scores=same_score)

    return {
        "id": s.id,
        "assignment_id": s.assignment_id,
        "assignment_title": s.assignment.title if s.assignment else None,
        "section_code": s.assignment.section.section_code if s.assignment else None,
        "max_score": s.assignment.max_score if s.assignment else None,
        "file_name": s.file_name,
        "submission_date": _iso(s.submission_date),
        "attempt_number": s.attempt_number,
        "is_late": _is_late(s),
        "practice_feedback": assessment.for_student(assessment.load(s.pre_submission_feedback)),
        "grade": grade_out(grade),
        "ai_feedback": ai_feedback,
    }


def latest_by_student(submissions: List[Submission]) -> Dict[int, Submission]:
    latest: Dict[int, Submission] = {}
    for s in submissions:
        current = latest.get(s.student_id)
        if not current or s.attempt_number > current.attempt_number:
            latest[s.student_id] = s
    return latest


def needs_review(s: Submission) -> bool:
    return not (s.grade and s.grade.is_released)
