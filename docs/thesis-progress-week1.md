# Thesis Progress — Week 1
**Working Title:** Design and Implementation of an AI-Powered Homework Grading Pipeline Using Retrieval-Augmented Generation

**Author:** Keyur Savalia
**Program:** Master of Science in Computer Science
**Institution:** San Francisco State University
**Date:** October 1, 2026

---

## Status Overview

This document captures the first week of structured thesis writing work. The focus this week was on scoping the research problem, mapping out the system architecture for the homework grading subsystem of the AI-Tutor platform, and drafting the thesis skeleton following the SFSU Graduate Studies template (Abstract → Introduction → Method → Chapters → References).

No new implementation work was done this week. The purpose was to step back from the codebase, understand what has been built, and translate it into academic language suitable for a thesis.

---

## Working Abstract (Draft)

Grading student homework at scale is a time-intensive and cognitively demanding task for instructors, particularly in courses with large enrollments. This thesis presents the design, implementation, and evaluation of an automated homework grading pipeline embedded within a broader AI-Tutor system. The pipeline accepts PDF submissions from students, extracts textual content through a document processing service, retrieves contextually relevant course material via a Retrieval-Augmented Generation (RAG) architecture backed by ChromaDB, and uses a large language model (Google Gemini) to produce structured feedback consisting of a numerical score, qualitative summary, identified strengths and weaknesses, and actionable suggestions. The professor-facing interface allows course material upload, rubric-based grading configuration, manual grade override, and grade release control. The student-facing interface allows submission upload, pre-submission test feedback, and view of released grades. This work addresses the challenge of grounding LLM-generated assessments in actual course content — a critical requirement for academic validity — and examines the design trade-offs involved in building such a system for real classroom use.

---

## Introduction (Draft Outline)

### 1.1 Motivation

The rise of large language models has created a practical opportunity to automate formative feedback in educational settings. While tools like ChatGPT can generate plausible sounding feedback on any text, they lack grounding in the specific course materials, rubrics, and pedagogical context an instructor uses. A student answer that is abstractly correct but inconsistent with the course's approach may receive an unjustifiably high score from a naive LLM grader.

The AI-Tutor project addresses this by embedding a RAG pipeline into the grading loop: before the LLM evaluates a submission, it is given semantically relevant excerpts from the professor's uploaded course materials (lecture notes, slides, textbook chapters). This grounding step is the central technical contribution of the homework grading subsystem.

### 1.2 Problem Statement

Given:
- A student PDF homework submission
- A set of course materials (PDFs) uploaded by the professor
- Optional natural-language grading instructions
- An optional structured rubric

Produce:
- A numerical score (out of configurable max, default 100)
- A prose summary of the student's work
- Enumerated strengths and weaknesses
- Concrete improvement suggestions

The system must do this without storing raw student text indefinitely (privacy), without requiring the professor to re-specify what "good" looks like for every submission (scalability), and with sufficient transparency that the professor can review and override AI decisions before releasing grades (trust).

### 1.3 Scope and Contribution

This thesis focuses specifically on the **homework grading pipeline** component of the AI-Tutor system. Related work by other team members covers the general Q&A tutoring features, the student-facing chat interface, and the broader platform architecture. My contribution is:

1. The end-to-end grading pipeline: document ingestion → vector indexing → RAG-based context retrieval → LLM grading → structured result persistence
2. The professor-side API and UI for assignment creation, material upload, and grade management
3. The student-side API and UI for submission, pre-submission test feedback, and grade view
4. Integration of the homework-grader subsystem into the main AI-Tutor platform

---

## Background and Related Work (Draft Notes)

The following areas will be covered in the literature review chapter:

### 2.1 Automated Essay Scoring (AES)
- Classic approaches: e-rater (ETS), Turnitin's AI writing features — feature-engineered, not content-aware
- Project Turnitin and Gradescope — rule-based rubric scoring, not generative
- Key gap: none of these systems are grounded in the specific course materials of the course being graded

### 2.2 Retrieval-Augmented Generation (RAG)
- Lewis et al., 2020 — original RAG paper, dense passage retrieval + generation
- The core insight: LLMs hallucinate less when given retrieved evidence at inference time
- Application to education: retrieved chunks serve as "what the professor taught," grounding the model's judgment

### 2.3 Vector Databases for Semantic Search
- ChromaDB as the chosen vector store — lightweight, embeddable, appropriate for course-scale document sets
- Embedding strategy: chunking PDFs by page with configurable overlap to preserve context
- Trade-off: chunk granularity (too small = lost context; too large = noisy retrieval)

### 2.4 LLMs for Educational Feedback
- GPT-4 and Gemini studies on feedback quality in educational contexts
- Prompt engineering for structured output (enforcing SCORE/SUMMARY/STRENGTHS/WEAKNESSES/SUGGESTIONS format)
- Reliability and consistency concerns — same submission, different temperatures → different scores

### 2.5 Human-in-the-Loop Grading
- The professor override and grade release workflow in the system is motivated by the literature on AI-assisted (not AI-automated) decision-making
- Importance of maintaining instructor authority and accountability over final grades

---

## System Design (Method Chapter — Draft)

### 3.1 System Architecture Overview

The homework grading pipeline is a backend service written in Python (FastAPI) with a React + Vite frontend. It connects to a PostgreSQL-compatible relational database (SQLAlchemy ORM) for persistent state and ChromaDB for vector storage.

The system has two user roles:
- **Professor View (PV):** Creates assignments, uploads materials, triggers grading, reviews and releases grades
- **Student View (SV):** Views assignments, submits homework PDFs, tests submissions for feedback, views released grades

### 3.2 Pipeline Stages

**Stage 0 — Material Ingestion (offline, pre-grading)**
1. Professor uploads course material PDF via `/api/v1/materials/upload`
2. `DocumentProcessor.process_pdf_bytes()` extracts full text using `PyMuPDF` and chunks by page with configurable size/overlap
3. Chunks are embedded and stored in ChromaDB under a per-section collection name (`section_{id}_materials`)
4. A `Material` database record is created with `is_indexed=True` and `chunk_count`

**Stage 1 — Assignment Creation**
1. Professor creates assignment via `POST /api/v1/assignments/create-multipart`
2. Optionally uploads a questions PDF (stored on disk, served inline to students)
3. Provides grading instructions (natural language) and max score
4. System records `assignment.grading_instructions`, `assignment.max_score`, optionally links a rubric

**Stage 2 — Student Submission**
1. Student uploads PDF via `POST /api/v1/submissions/upload`
2. System validates enrollment, checks due date, enforces late submission policy
3. File is saved to disk; a `Submission` record is created with `status=SUBMITTED`
4. Any pre-existing `TestFeedback` for that (assignment, student) pair is attached to the submission as `pre_submission_feedback` and deleted from the temporary table

**Stage 3 — Grading (on demand)**
1. Professor triggers grading from the PV Grade Submissions view
2. `GradingService.grade_submission()` is called
3. `submission.status` is set to `GRADING`
4. Submission text is extracted (from DB field or by re-processing the stored PDF)
5. `RAGService.build_grading_context()` queries ChromaDB with the submission text as the query, returning the top-5 most semantically similar course material chunks
6. `GeminiClient.grade_submission()` constructs a structured prompt containing: context chunks, rubric (if any), grading instructions, and the student submission
7. Gemini returns a structured response; `_parse_grading_response()` extracts SCORE, SUMMARY, STRENGTHS, WEAKNESSES, SUGGESTIONS via regex
8. A `Grade` record is saved; `submission.status` is set to `GRADED`

**Stage 4 — Review and Release**
1. Professor reviews AI-generated grade in the PV Grade Submissions view
2. Can manually adjust score and add professor-specific feedback
3. Clicks "Release" to set `grade.is_released = True`
4. Student sees grade only after release — system enforces this at the API level

**Stage 5 — Pre-Submission Test Feedback (optional)**
1. Student can test their submission before officially submitting via `grade_test_only()`
2. This runs the full grading pipeline but does NOT create a submission record
3. Result is stored in `TestFeedback` table temporarily
4. On actual submission upload, the test feedback is promoted to `pre_submission_feedback` on the submission

### 3.3 Data Models

Key entities and relationships:
- `Section` — one per course section, owns a `vector_store_collection_id`
- `Assignment` — belongs to a Section; holds `grading_instructions`, `max_score`, optional `rubric_id`, optional `attachment_file_path` (questions PDF)
- `Submission` — belongs to Assignment + Student; tracks `status`, `file_path`, `pre_submission_feedback`
- `Grade` — one-to-one with Submission; holds `score`, `percentage`, `summary`, `strengths`, `weaknesses`, `suggestions`, `ai_confidence`, `is_released`, `professor_feedback`
- `Material` — belongs to Section; tracks `chunk_count`, `is_indexed`, `vector_store_document_ids`
- `TestFeedback` — temporary; keyed on `(assignment_id, student_id)`; cleared on submission

### 3.4 Frontend Architecture

The grading frontend is integrated into the main AI-Tutor React application under `frontend/src/grading/`:
- `PVCreateAssignment.jsx` — professor creates assignments, uploads questions PDF
- `PVGradeSubmissions.jsx` — professor views submissions list, triggers grading, reviews grades, releases
- `PVMaterials.jsx` — professor uploads course materials
- `SVAssignmentDetail.jsx` — student views assignment details, submits, tests pre-submission
- `SVAssignments.jsx` — student lists all available assignments
- `SVMySubmissions.jsx` — student views their submission history and released grades

API calls from the frontend are consolidated in `frontend/src/grading/api.js` and also bridged from the original homework-grader frontend at `homework-grader/frontend/src/api.ts`.

---

## Open Questions / Research Directions

These are the questions I plan to investigate further for the thesis:

1. **Grading Consistency:** Does the LLM produce consistent scores for the same submission across multiple runs? What is the variance? How does temperature affect this?

2. **RAG Retrieval Quality:** Are the top-5 retrieved chunks actually the most relevant for grading, or is semantic similarity a poor proxy for grading relevance? Should retrieval be based on the question text rather than (or in addition to) the submission text?

3. **Rubric vs. Free-form Instructions:** Does providing a structured rubric (with named categories and weights) produce more consistent and fairer grades than free-form grading instructions?

4. **Pre-submission Feedback Impact:** Does the availability of pre-submission test feedback improve submission quality? This would require collecting actual student usage data.

5. **Human Override Rate:** How often do professors override the AI-generated score? What patterns emerge? High override rates may signal systematic LLM bias or poor RAG retrieval.

6. **Prompt Engineering:** The current prompt structure (SCORE/SUMMARY/STRENGTHS/WEAKNESSES/SUGGESTIONS) was chosen pragmatically. Is there a better output structure for educational feedback?

---

## Thesis Chapter Outline (Planned)

Following the SFSU thesis template structure:

| Chapter | Title | Status |
|---------|-------|--------|
| — | Abstract | Draft written |
| — | Acknowledgements | Pending |
| 1 | Introduction | Outline drafted |
| 2 | Background and Related Work | Notes gathered |
| 3 | System Design and Architecture | Draft in progress |
| 4 | Implementation Details | Code review done, writing pending |
| 5 | Evaluation and Discussion | Pending (depends on results) |
| 6 | Conclusion and Future Work | Pending |
| — | References | Partial list started |
| — | Appendices (API docs, DB schema) | Pending |

---

## References (Preliminary List)

Lewis, P., Perez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., ... & Kiela, D. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. *Advances in Neural Information Processing Systems*, 33, 9459–9474.

Devlin, J., Chang, M. W., Lee, K., & Toutanova, K. (2018). BERT: Pre-training of deep bidirectional transformers for language understanding. *arXiv preprint arXiv:1810.04805*.

Ke, Z., & Ng, V. (2019). Automated essay scoring: A survey of the state of the art. *IJCAI*, 6300–6308.

Ramesh, D., & Sanampudi, S. K. (2022). An automated essay scoring systems: A systematic literature review. *Artificial Intelligence Review*, 55, 2495–2527.

Google DeepMind. (2023). *Gemini: A family of highly capable multimodal models*. Technical Report.

Trung, Q. T., Mital, P., & Bhatt, R. (2023). Automated feedback generation for programming assignments using large language models. *ACM SIGCSE Technical Symposium*.

---

*This document is a working draft for weekly progress presentation. Not for submission.*
