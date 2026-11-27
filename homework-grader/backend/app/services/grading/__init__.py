"""
Grading service: runs structured AI assessments of student work.

Two entry points share one pipeline (extract text -> retrieve course
material -> prompt -> normalize):
  * practice_feedback  — synchronous, for the student's "Test with AI";
                         stored as the latest TestFeedback for that student.
  * assess_submission  — runs in the background after a final submission;
                         stored on the Submission for the professor's review.
"""

from datetime import datetime
from typing import Dict, List

from loguru import logger
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models import Assignment, Rubric, Student, Submission, TestFeedback
from app.models.submission import AIStatus
from app.services.document_processor import document_processor
from app.services.grading import assessment
from app.services.grading.prompt import build_assessment_prompt
from app.services.llm import LLMResponseError, gemini_client
from app.services.rag import rag_service
from app.utils.file_handler import file_handler

RETRIEVAL_QUERY_CHARS = 2500


class GradingService:
    def __init__(self):
        self.llm = gemini_client
        self.rag = rag_service
        self.doc_processor = document_processor

    # ── Public API ───────────────────────────────────────────────────────────

    def practice_feedback(
        self,
        db: Session,
        assignment: Assignment,
        student_id: int,
        file_content: bytes,
        filename: str,
    ) -> Dict:
        """Assess a draft without submitting it; replaces the student's previous practice run."""
        extracted = self.doc_processor.process_pdf_bytes(
            pdf_bytes=file_content,
            filename=filename,
            metadata={"assignment_id": assignment.id, "student_id": student_id},
        )
        student = db.query(Student).filter(Student.id == student_id).first()
        result = self._assess(
            db, assignment, extracted.get("full_text", ""),
            student_name=student.full_name if student else "the student", mode="practice",
        )

        stored = db.query(TestFeedback).filter(
            TestFeedback.assignment_id == assignment.id,
            TestFeedback.student_id == student_id,
        ).first()
        if stored:
            stored.feedback_json = assessment.dump(result)
            stored.created_at = datetime.utcnow()
        else:
            db.add(TestFeedback(
                assignment_id=assignment.id,
                student_id=student_id,
                feedback_json=assessment.dump(result),
            ))
        db.commit()
        return result

    def queue_assessment(self, db: Session, submission: Submission) -> None:
        submission.ai_status = AIStatus.QUEUED.value
        submission.ai_error = None
        db.commit()

    def assess_submission(self, submission_id: int) -> None:
        """
        Background job: assess a final submission and store the result.
        Uses its own DB session because it runs after the request has finished.
        """
        db = SessionLocal()
        try:
            submission = db.query(Submission).filter(Submission.id == submission_id).first()
            if not submission:
                return
            submission.ai_status = AIStatus.RUNNING.value
            db.commit()

            try:
                text = self._submission_text(submission)
                result = self._assess(
                    db, submission.assignment, text, student_name=submission.student.full_name, mode="final"
                )
            except Exception as e:
                logger.exception(f"AI assessment failed for submission {submission_id}")
                submission.ai_status = AIStatus.FAILED.value
                submission.ai_error = friendly_error(e)
                db.commit()
                return

            submission.ai_assessment = assessment.dump(result)
            submission.ai_status = AIStatus.COMPLETE.value
            submission.ai_error = None
            submission.ai_assessed_at = datetime.utcnow()
            db.commit()
            logger.info(
                f"AI assessment complete for submission {submission_id}: "
                f"{result['score']}/{result['max_score']}"
            )
        finally:
            db.close()

    # ── Pipeline ─────────────────────────────────────────────────────────────

    def _assess(
        self, db: Session, assignment: Assignment, submission_text: str, *, student_name: str, mode: str
    ) -> Dict:
        if not submission_text.strip():
            raise ValueError(
                "No text could be extracted from this PDF. If it is a scanned image, "
                "export it as a text PDF and try again."
            )

        section = assignment.section
        sources = self._retrieve_sources(section, assignment, submission_text)
        rubric = None
        if assignment.rubric_id:
            rubric_row = db.query(Rubric).filter(Rubric.id == assignment.rubric_id).first()
            rubric = rubric_row.criteria if rubric_row else None

        course = section.course
        prompt = build_assessment_prompt(
            mode=mode,
            course=f"{course.course_code} {course.course_name}" if course else section.section_code,
            student_name=student_name,
            assignment_title=assignment.title,
            questions=assignment.questions_content,
            grading_instructions=assignment.grading_instructions,
            rubric=rubric,
            max_score=assignment.max_score,
            sources=sources,
            submission_text=submission_text,
        )
        # Final grades should be repeatable; practice feedback can vary a little.
        raw = self.llm.generate_json(prompt, temperature=0.0 if mode == "final" else 0.3)
        public_sources = [{k: s[k] for k in ("id", "title", "page", "excerpt")} for s in sources]
        return assessment.normalize(
            raw,
            max_score=assignment.max_score,
            mode=mode,
            sources=public_sources,
            model=self.llm.model_name,
            student_name=student_name,
        )

    def _retrieve_sources(self, section, assignment: Assignment, submission_text: str) -> List[Dict]:
        if not section.vector_store_collection_id:
            return []
        query = f"{assignment.questions_content or assignment.title}\n\n{submission_text}"
        return self.rag.retrieve_sources(query[:RETRIEVAL_QUERY_CHARS], section.vector_store_collection_id)

    def _submission_text(self, submission: Submission) -> str:
        if submission.submission_text:
            return submission.submission_text
        path = file_handler.resolve_submission_file_path(
            submission.file_path, submission.assignment_id, submission.file_name
        )
        if not path:
            raise ValueError("The submitted file could not be found on the server")
        return self.doc_processor.process_pdf(
            pdf_path=path, metadata={"submission_id": submission.id}
        )["full_text"]


def friendly_error(error: Exception) -> str:
    """Short, professor-readable failure reason (full trace is in the log)."""
    if isinstance(error, (ValueError, LLMResponseError)):
        return str(error)
    name = type(error).__name__
    if "ResourceExhausted" in name or "429" in str(error):
        return "The AI service is rate-limited right now. Wait a minute and re-run the assessment."
    return f"The AI assessment failed ({name}). Re-run it, or check the server log for details."


grading_service = GradingService()
