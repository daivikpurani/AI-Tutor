"""
Assignments API endpoints.
"""

import os
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.v1.serializers import assignment_detail_out, assignment_out, latest_by_student, needs_review
from app.core.access import owned_section, visible_assignment
from app.core.security import get_current_user, require_professor
from app.db.session import get_db
from app.models import Assignment, User, UserRole
from app.services.document_processor.pdf_extractor import pdf_extractor
from app.utils.file_handler import file_handler

router = APIRouter()

DEFAULT_DUE_IN = timedelta(days=14)


def _parse_due_date(value: Optional[str]) -> datetime:
    if not value:
        return datetime.utcnow() + DEFAULT_DUE_IN
    try:
        due = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=400, detail="Due date must be an ISO date/time")
    return due.replace(tzinfo=None)


@router.post("/extract-questions-pdf")
async def extract_questions_from_pdf(
    file: UploadFile = File(...),
    _: User = Depends(require_professor),
):
    """Extract text from a homework questions PDF for the editable questions field."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")
    try:
        content = await file.read()
        result = pdf_extractor.extract_text_from_bytes(content)
        return {"text": result["full_text"], "num_pages": result["num_pages"]}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to extract PDF text: {str(e)}")


@router.post("/create-multipart")
async def create_assignment_multipart(
    section_id: int = Form(...),
    title: str = Form(...),
    description: Optional[str] = Form(None),
    questions_content: Optional[str] = Form(None),
    grading_instructions: Optional[str] = Form(None),
    max_score: float = Form(100.0),
    due_date: Optional[str] = Form(None),
    late_submission_allowed: bool = Form(False),
    questions_pdf: Optional[UploadFile] = File(None),
    user: User = Depends(require_professor),
    db: Session = Depends(get_db),
):
    """
    Create an assignment with an optional questions PDF.
    The PDF is shown to students; the (editable) extracted text is what the AI grades against.
    """
    owned_section(db, user, section_id)
    if max_score <= 0:
        raise HTTPException(status_code=400, detail="Max score must be greater than zero")

    q_text = (questions_content or "").strip() or None
    pdf_bytes: Optional[bytes] = None
    pdf_filename: Optional[str] = None

    if questions_pdf and questions_pdf.filename:
        if not questions_pdf.filename.lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail="Questions file must be a PDF")
        pdf_bytes = await questions_pdf.read()
        pdf_filename = questions_pdf.filename
        if not q_text:
            try:
                q_text = pdf_extractor.extract_text_from_bytes(pdf_bytes)["full_text"] or None
            except Exception as e:
                raise HTTPException(status_code=400, detail=f"Could not extract text from PDF: {str(e)}")

    assignment = Assignment(
        section_id=section_id,
        title=title.strip(),
        description=(description or "").strip() or None,
        questions_content=q_text,
        grading_instructions=(grading_instructions or "").strip() or None,
        max_score=max_score,
        release_at=datetime.utcnow(),
        due_date=_parse_due_date(due_date),
        late_submission_allowed=late_submission_allowed,
        late_penalty_percent=0.0,
        is_published=True,
        is_active=True,
    )
    db.add(assignment)
    db.flush()

    if pdf_bytes and pdf_filename:
        path, fname, _ = file_handler.save_assignment_questions_pdf(
            assignment.id, section_id, pdf_bytes, pdf_filename
        )
        assignment.attachment_file_path = path
        assignment.attachment_file_name = fname

    db.commit()
    db.refresh(assignment)
    return {"success": True, "assignment": assignment_out(assignment, for_professor=True)}


@router.get("/section/{section_id}")
def list_assignments_for_section(
    section_id: int,
    user: User = Depends(require_professor),
    db: Session = Depends(get_db),
):
    """Assignments in one of the professor's sections, with grading progress."""
    section = owned_section(db, user, section_id)
    enrolled = sum(1 for e in section.enrollments if e.status == "active")
    assignments = (
        db.query(Assignment)
        .filter(Assignment.section_id == section_id, Assignment.is_active == True)  # noqa: E712
        .order_by(Assignment.due_date.desc())
        .all()
    )

    out = []
    for a in assignments:
        latest = list(latest_by_student(a.submissions).values())
        released = [s for s in latest if not needs_review(s)]
        out.append({
            **assignment_out(a, for_professor=True),
            "enrolled_count": enrolled,
            "submitted_count": len(latest),
            "to_review_count": len(latest) - len(released),
            "released_count": len(released),
            "average_percentage": (
                round(sum(s.grade.percentage for s in released) / len(released), 1) if released else None
            ),
        })
    return {"assignments": out}


@router.get("/{assignment_id}/questions-pdf")
def get_assignment_questions_pdf(
    assignment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Serve the homework questions PDF inline."""
    assignment = visible_assignment(db, user, assignment_id)
    path = assignment.attachment_file_path
    if not path or not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="This assignment has no uploaded questions PDF")
    return FileResponse(
        path,
        media_type="application/pdf",
        filename=assignment.attachment_file_name or "homework-questions.pdf",
        content_disposition_type="inline",
    )


@router.get("/{assignment_id}")
def get_assignment(
    assignment_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assignment = visible_assignment(db, user, assignment_id)
    return assignment_detail_out(assignment, for_professor=user.role == UserRole.PROFESSOR)
