#!/usr/bin/env python3
"""
Seed login accounts and moderator-style admin data for the role demo.

Idempotent and additive: safe to run any number of times, and it never
modifies or deletes existing courses, assignments, materials or submissions.

  * Creates a login (password: demo1234) for every existing faculty and
    student record that does not have one yet, flagged as a demo account.
  * Adds a second professor teaching CSC 648, with Bob and Carol enrolled,
    so the demo can show that professors only see their own sections.

Usage:  cd homework-grader && backend/venv/bin/python scripts/seed_demo_accounts.py
"""

import sys
from datetime import datetime, time, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.db.session import Base, SessionLocal, engine  # noqa: E402
from app.db.schema_upgrades import apply_schema_upgrades  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models import (  # noqa: E402
    Assignment, Course, Enrollment, Faculty, Section, Student, User, UserRole,
)

DEMO_PASSWORD = "demo1234"

SECOND_PROFESSOR = dict(first_name="Maya", last_name="Patel", email="mpatel@sfsu.edu", sfsu_id="FAC002")
SECOND_COURSE = dict(
    course_code="CSC 648",
    course_name="Software Engineering",
    description="Team-based software engineering: requirements, design, testing and delivery.",
    prerequisites="CSC 413",
)
SECOND_SECTION_STUDENTS = ["bbrown@mail.sfsu.edu", "cchen@mail.sfsu.edu"]
SECOND_ASSIGNMENT = dict(
    title="HW 1: Requirements & User Stories",
    description="Write a requirements spec and user stories for a campus app.",
    questions_content=(
        "Q1 (10 pts). List five functional requirements for a campus room-booking app.\n\n"
        "Q2 (10 pts). Write three user stories in the form 'As a <role>, I want <goal> so that <benefit>', "
        "each with two acceptance criteria.\n\n"
        "Q3 (10 pts). Identify two non-functional requirements and explain how you would test each."
    ),
    grading_instructions="Reward specific, testable requirements. Penalise vague wording such as 'fast' or 'easy'.",
    max_score=30.0,
)


def ensure_login(db, *, email, role, faculty_id=None, student_id=None) -> bool:
    if db.query(User).filter(User.email == email.lower()).first():
        return False
    db.add(User(
        email=email.lower(),
        password_hash=hash_password(DEMO_PASSWORD),
        role=role,
        faculty_id=faculty_id,
        student_id=student_id,
        is_demo=True,
    ))
    return True


def ensure_second_course(db) -> None:
    prof = db.query(Faculty).filter(Faculty.email == SECOND_PROFESSOR["email"]).first()
    if not prof:
        prof = Faculty(**SECOND_PROFESSOR, department="Computer Science", is_active=True)
        db.add(prof)
        db.flush()
        print(f"  + faculty {prof.full_name}")

    course = db.query(Course).filter(Course.course_code == SECOND_COURSE["course_code"]).first()
    if not course:
        course = Course(**SECOND_COURSE, department="Computer Science", is_active=True)
        db.add(course)
        db.flush()
        print(f"  + course {course.course_code}")

    section = db.query(Section).filter(Section.course_id == course.id, Section.section_number == "01").first()
    if not section:
        section = Section(
            course_id=course.id, faculty_id=prof.id, section_number="01",
            semester="Fall", year=2026, days_of_week="TTh",
            start_time=time(14, 0), end_time=time(15, 15),
            location="Thornton Hall 329", max_students=40, is_active=True,
        )
        db.add(section)
        db.flush()
        print(f"  + section {section.section_code}")

    for email in SECOND_SECTION_STUDENTS:
        student = db.query(Student).filter(Student.email == email).first()
        if not student:
            continue
        exists = db.query(Enrollment).filter(
            Enrollment.student_id == student.id, Enrollment.section_id == section.id
        ).first()
        if not exists:
            db.add(Enrollment(student_id=student.id, section_id=section.id, status="active"))
            print(f"  + enrolled {student.full_name} in {section.section_code}")

    if not db.query(Assignment).filter(Assignment.section_id == section.id).first():
        now = datetime.utcnow()
        db.add(Assignment(
            section_id=section.id, **SECOND_ASSIGNMENT,
            release_at=now, due_date=now + timedelta(days=10),
            late_submission_allowed=False, late_penalty_percent=0.0,
            is_published=True, is_active=True,
        ))
        print(f"  + assignment '{SECOND_ASSIGNMENT['title']}'")


def main() -> None:
    Base.metadata.create_all(bind=engine)
    apply_schema_upgrades(engine)

    db = SessionLocal()
    try:
        print("Moderator data")
        ensure_second_course(db)
        db.flush()

        print("Login accounts")
        created = 0
        for f in db.query(Faculty).all():
            created += ensure_login(db, email=f.email, role=UserRole.PROFESSOR, faculty_id=f.id)
        for s in db.query(Student).all():
            created += ensure_login(db, email=s.email, role=UserRole.STUDENT, student_id=s.id)
        db.commit()
        print(f"  {created} new demo login(s); password for all demo accounts: {DEMO_PASSWORD}")

        for u in db.query(User).filter(User.is_demo == True).order_by(User.role, User.id):  # noqa: E712
            print(f"  {u.role.value:<9}  {u.email:<24} {u.full_name}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
