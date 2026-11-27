# AI Grading Pipeline — Product Roadmap
**Fall 2026 | September – December**

---

## What Is Already Built

The core end-to-end grading workflow is fully functional.

**Backend**
- Assignment creation with optional PDF upload and question extraction
- Student submission upload (PDF or text)
- AI grading service using Gemini 1.5 Pro with RAG context from course materials
- Pre-submission test grading — students receive feedback before committing a final submission
- Grade release by professor
- Vector store (ChromaDB) with per-section material indexing and Gemini embeddings
- PDF chunking and document processing pipeline
- Database schema covering assignments, submissions, grades, rubrics, materials, and test feedback

**Frontend**
- Professor view: create assignments, upload course materials, grade submissions, release grades
- Student view: view assignments, upload solution, test with AI, submit for grading, view released grades

**What the AI grading does today**
1. Extracts text from the student's PDF submission
2. Queries the course material vector store (top 5 relevant chunks)
3. Builds a structured prompt with context, rubric (if set), and grading instructions
4. Sends to Gemini 1.5 Pro and parses back score, summary, strengths, weaknesses, and suggestions
5. Saves the result; professor reviews and releases to student

---

## What Is Incomplete or Stubbed

- Rubric database model exists but there is no UI to create or manage rubrics, and the AI prompt does not parse per-category scores from the response
- AI confidence score is hardcoded to 0.85 — no real calculation
- Late submission penalties exist in the schema but are not enforced in grading
- Letter grades are computed in the model but not surfaced in API responses or UI
- No professor-facing grading analytics or class overview
- No notifications when a grade is released
- No authentication or role-based access control

---

## Roadmap

### September — Polish and Reliability

**Goal: make the current workflow production-ready for a real section**

- Fix rubric support end-to-end: create/edit rubric UI, wire rubric categories into the AI prompt, parse and return per-category scores from the AI response
- Surface letter grades in API responses and in the student grade view
- Enforce late submission penalty calculation in the grading service using existing schema fields
- Improve AI response parsing reliability: replace brittle regex with structured output (JSON mode or function calling in Gemini)
- Add professor-facing grading dashboard: list all submissions with status, score, and release state for a given assignment
- Basic error recovery: retry failed AI calls, surface grading errors to professor rather than silently resetting

---

### October — Transparency and Control

**Goal: give professors more trust and control over AI-generated grades**

- Real AI confidence scoring based on rubric alignment and material coverage — display to professor as a signal, not a grade blocker
- Grade override workflow: professor can adjust AI score and add override note; audit trail of changes stored in database
- Show which course material chunks were used in grading (RAG provenance) so professors can verify the AI had relevant context
- Notify students when a grade is released (email or in-app)
- Assignment publish/draft workflow so professors can prepare assignments before making them visible to students

---

### November – December — Scale and Insights

**Goal: make the system useful across multiple sections and give professors data**

- Class-level grading analytics: score distribution, average AI vs. professor score delta, most common weaknesses flagged
- Gradebook export (CSV) per assignment and per section
- Bulk material upload and re-indexing
- Multi-modal submission support: code files (.py, .ipynb) in addition to PDF
- Performance and cost review: evaluate switching from Gemini free tier to paid tier or alternative model given real usage volume

---

## Timeline Summary

| Month | Theme | Key Deliverable |
|-------|-------|-----------------|
| September | Reliability | Rubric grading working end-to-end; stable AI parsing |
| October | Trust | Professor override, confidence scores, RAG transparency |
| November – December | Scale | Analytics, gradebook export, code submission support |

---

## Out of Scope (This Fall)

- LMS integration (Canvas, Blackboard)
- Plagiarism detection
- Peer review
- Fine-tuned models per subject
- Mobile frontend

---

*Last updated: May 2026*
