# AI Homework Grader: Role Demo Guide

## Start

```bash
./start-grading-demo.sh        # grader API :8001 + frontend :3000, seeds demo accounts
```

Open `http://localhost:3000/#/grading` in **two separate sessions**: two browsers, or one normal
window plus one private window. Sessions are per tab, so two tabs of the same browser also work.

## Accounts

Every demo account uses the password `demo1234`. They also appear as one-click sign-in buttons on the login screen.

| Role      | Account                | Sees                    |
|-----------|------------------------|-------------------------|
| Professor | `kazokada@sfsu.edu`    | CSC 810-01              |
| Professor | `mpatel@sfsu.edu`      | CSC 648-01 only         |
| Student   | `aalice@mail.sfsu.edu` | CSC 810-01              |
| Student   | `bbrown@mail.sfsu.edu` | CSC 810-01, CSC 648-01  |
| Student   | `cchen@mail.sfsu.edu`  | CSC 810-01, CSC 648-01  |

New accounts can be created from **Create account**. They start with no courses, because enrollment
and section assignment are the moderator's job (seeded by `homework-grader/scripts/seed_demo_accounts.py`).

## Demo script (≈5 minutes)

| Professor window (Kaz Okada) | Student window (Alice Anderson) |
|---|---|
| **Overview**: courses, students, what's awaiting review | **My assignments**: work grouped into *To do / Waiting / Graded / Closed* |
| **Assignments → New assignment**: drop the questions PDF, check the extracted text, add grading guidance, **Publish** | The new assignment appears under *To do* within a few seconds, with no reload |
| | Open it, drop a solution PDF, click **Check with AI**: an estimated score, question-by-question feedback, hints (not answers), and next steps that cite pages in the course materials |
| | **Submit for grading** → confirm |
| **Review & grade**: Alice appears with *AI assessing*, then *Ready to review* | *Submitted. Your professor will review it.* |
| Open Alice: PDF on the left; on the right the AI's suggested score, per-question breakdown, evidence quotes, and the **instructor-only** panel (rationale, flags, a draft message) | |
| **Use AI score** (or type your own), **Start from the AI's draft**, keep or turn off *Share the AI's feedback*, then **Release to Alice** | The grade, your comment and the AI breakdown appear within a few seconds |

**Points worth calling out**
- Nothing reaches the student until the professor releases it. The AI score is only a suggestion.
- Instructor-only notes are never sent to the student's browser. They are removed on the server.
- If the professor's score differs from the AI's, the student sees the AI's feedback but not its points, so they never see two conflicting grades.
- **Flags** catch things worth a second look, e.g. work signed with a different student's name.
- **Role isolation**: sign in as Prof. Patel and CSC 810 is invisible. Students only see the courses they're enrolled in.
- Final assessments run at temperature 0, so re-running gives the same score.
