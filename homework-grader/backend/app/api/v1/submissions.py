"""
Submissions API: students submit final work; professors review it.
"""

from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from loguru import logger
from sqlalchemy.orm import Session

from app.api.v1.serializers import (
    assignment_out,
    latest_by_student,
    student_out,
    submission_professor_out,
    submission_row_out,
    submission_student_out,
)
from app.core.access import owned_assignment, visible_assignment, visible_submission
from app.core.security import get_current_user, require_professor, require_student
from app.db.session import get_db
from app.models import Submission, TestFeedback, User, UserRole
from app.models.submission import SubmissionStatus
from app.services.grading import grading_service
from app.utils.file_handler import file_handler

router = APIRouter()


def _resolve_file(submission: Submission):
    return file_handler.resolve_submission_file_path(
        submission.file_path, submission.assignment_id, submission.file_name
    )


@router.post("/upload")
def upload_submission(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    assignment_id: int = Form(...),
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    """
    Submit final work for an assignment. The student's latest practice
    feedback is attached for the professor, and a full AI assessment of the
    submitted PDF starts in the background.
    """
    assignment = visible_assignment(db, user, assignment_id)
    student_id = user.student_id

    if assignment.is_overdue() and not assignment.late_submission_allowed:
        raise HTTPException(status_code=400, detail="The due date has passed and late submissions are not allowed")
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")

    attempt_number = db.query(Submission).filter(
        Submission.assignment_id == assignment_id,
        Submission.student_id == student_id,
    ).count() + 1

    file_path, saved_filename, file_size = file_handler.save_submission(
        file_content=file.file.read(),
        filename=file.filename,
        assignment_id=assignment_id,
        student_id=student_id,
    )

    # The latest practice run travels with the submission and is cleared for the next attempt.
    practice = db.query(TestFeedback).filter(
        TestFeedback.assignment_id == assignment_id,
        TestFeedback.student_id == student_id,
    ).first()
    pre_submission_feedback = practice.feedback_json if practice else None
    if practice:
        db.delete(practice)

    submission = Submission(
        assignment_id=assignment_id,
        student_id=student_id,
        file_name=saved_filename,
        file_path=file_path,
        file_size=file_size,
        submission_date=datetime.utcnow(),
        attempt_number=attempt_number,
        status=SubmissionStatus.SUBMITTED,
        pre_submission_feedback=pre_submission_feedback,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    grading_service.queue_assessment(db, submission)
    background_tasks.add_task(grading_service.assess_submission, submission.id)
    logger.info(f"Submission {submission.id} received (assignment {assignment_id}, student {student_id})")

    return {"success": True, "submission": submission_student_out(submission)}


@router.get("/assignment/{assignment_id}")
def list_submissions_for_assignment(
    assignment_id: int,
    user: User = Depends(require_professor),
    db: Session = Depends(get_db),
):
    """
    One row per enrolled student with their latest attempt (or none),
    so the professor sees who has not submitted as well.
    """
    assignment = owned_assignment(db, user, assignment_id)
    latest = latest_by_student(assignment.submissions)
    enrolled = [e.student for e in assignment.section.enrollments if e.status == "active"]
    # Include anyone who submitted but has since left the section
    students = {s.id: s for s in enrolled}
    students.update({s.student_id: s.student for s in latest.values()})

    rows = [
        {
            "student": student_out(student),
            "submission": submission_row_out(latest[sid]) if sid in latest else None,
        }
        for sid, student in sorted(students.items(), key=lambda kv: (kv[1].last_name, kv[1].first_name))
    ]
    return {"assignment": assignment_out(assignment, for_professor=True), "students": rows}


@router.get("/{submission_id}/file")
def get_submission_file(
    submission_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Serve the submitted PDF inline (professor review or the student's own copy)."""
    submission = visible_submission(db, user, submission_id)
    path = _resolve_file(submission)
    if not path:
        raise HTTPException(status_code=404, detail="No file uploaded for this submission")
    return FileResponse(
        path,
        media_type=file_handler.get_mime_type(submission.file_name or "submission.pdf") or "application/pdf",
        filename=submission.file_name or "submission.pdf",
        content_disposition_type="inline",
    )


@router.get("/{submission_id}")
def get_submission(
    submission_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    submission = visible_submission(db, user, submission_id)
    if user.role == UserRole.PROFESSOR:
        return submission_professor_out(submission, has_file=_resolve_file(submission) is not None)
    return submission_student_out(submission)
