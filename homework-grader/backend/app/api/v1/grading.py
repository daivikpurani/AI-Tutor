"""
Grading API: AI practice feedback, AI assessment re-runs, and grade release.
"""

from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from loguru import logger
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.serializers import grade_out
from app.core.access import owned_submission, visible_assignment
from app.core.security import require_professor, require_student
from app.db.session import get_db
from app.models import Grade, User
from app.models.submission import AIStatus, SubmissionStatus
from app.services.grading import assessment, friendly_error, grading_service
from app.utils.grades import percentage

router = APIRouter()


class ReleaseGradeRequest(BaseModel):
    submission_id: int
    score: float = Field(ge=0)
    professor_feedback: str = ""
    share_ai_feedback: bool = True


@router.post("/test")
def practice_test(
    file: UploadFile = File(...),
    assignment_id: int = Form(...),
    user: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    """
    Assess a draft without submitting it. Replaces the student's previous
    practice feedback for this assignment.
    """
    assignment = visible_assignment(db, user, assignment_id)
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")
    try:
        result = grading_service.practice_feedback(
            db, assignment, user.student_id, file.file.read(), file.filename
        )
    except Exception as e:
        logger.exception(f"Practice feedback failed (assignment {assignment_id}, student {user.student_id})")
        raise HTTPException(status_code=502, detail=friendly_error(e))
    return {"success": True, "feedback": assessment.for_student(result)}


@router.post("/assess/{submission_id}")
def rerun_assessment(
    submission_id: int,
    background_tasks: BackgroundTasks,
    user: User = Depends(require_professor),
    db: Session = Depends(get_db),
):
    """Re-run the AI assessment of a final submission in the background."""
    submission = owned_submission(db, user, submission_id)
    if submission.ai_status in (AIStatus.QUEUED.value, AIStatus.RUNNING.value):
        return {"success": True, "ai_status": submission.ai_status}
    grading_service.queue_assessment(db, submission)
    background_tasks.add_task(grading_service.assess_submission, submission.id)
    return {"success": True, "ai_status": submission.ai_status}


@router.post("/release")
def release_grade(
    body: ReleaseGradeRequest,
    user: User = Depends(require_professor),
    db: Session = Depends(get_db),
):
    """Release (or update) the final grade and feedback for a submission."""
    submission = owned_submission(db, user, body.submission_id)
    max_score = submission.assignment.max_score
    if body.score > max_score:
        raise HTTPException(status_code=400, detail=f"Score cannot exceed {max_score:g}")

    grade = submission.grade or Grade(submission_id=submission.id)
    grade.score = body.score
    grade.max_score = max_score
    grade.percentage = percentage(body.score, max_score)
    grade.professor_feedback = body.professor_feedback.strip() or None
    grade.share_ai_feedback = body.share_ai_feedback
    grade.is_released = True
    grade.released_at = datetime.utcnow()

    ai_result = assessment.load(submission.ai_assessment)
    if ai_result:
        grade.summary = ai_result["summary"]
        grade.ai_confidence = {"high": 0.9, "medium": 0.7, "low": 0.4}[ai_result["confidence"]]

    if not submission.grade:
        db.add(grade)
    submission.status = SubmissionStatus.RETURNED
    db.commit()
    db.refresh(grade)
    return {"success": True, "grade": grade_out(grade)}
