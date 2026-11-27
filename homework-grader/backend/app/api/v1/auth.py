"""
Account endpoints: sign-up, sign-in, sign-out, current user.

Sign-up creates the login (User) together with its domain record
(Faculty or Student). Course assignment and enrollment are handled
separately by a moderator, so new accounts start with no courses.
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.v1.serializers import user_out
from app.core.security import (
    create_session,
    get_current_token,
    get_current_user,
    hash_password,
    revoke_session,
    verify_password,
)
from app.db.session import get_db
from app.models import Faculty, Section, Student, User, UserRole

router = APIRouter()

# Password for every seeded demo account (scripts/seed_demo_accounts.py)
DEMO_PASSWORD = "demo1234"


class SignupRequest(BaseModel):
    role: Literal["professor", "student"]
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    sfsu_id: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("first_name", "last_name", "sfsu_id")
    @classmethod
    def strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be blank")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


def _session_response(db: Session, user: User) -> dict:
    return {"token": create_session(db, user), "user": user_out(user)}


@router.post("/signup")
def signup(body: SignupRequest, db: Session = Depends(get_db)):
    email = body.email.lower()
    profile_model = Faculty if body.role == "professor" else Student

    if db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    if db.query(profile_model).filter(func.lower(profile_model.email) == email).first():
        raise HTTPException(status_code=409, detail="This email is already registered to another record")
    if db.query(profile_model).filter(profile_model.sfsu_id == body.sfsu_id).first():
        raise HTTPException(status_code=409, detail="This SF State ID is already registered")

    profile = profile_model(
        first_name=body.first_name,
        last_name=body.last_name,
        email=email,
        sfsu_id=body.sfsu_id,
        is_active=True,
    )
    db.add(profile)
    db.flush()

    user = User(
        email=email,
        password_hash=hash_password(body.password),
        role=UserRole(body.role),
        faculty_id=profile.id if body.role == "professor" else None,
        student_id=profile.id if body.role == "student" else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _session_response(db, user)


@router.post("/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(func.lower(User.email) == body.email.lower()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled")
    return _session_response(db, user)


@router.post("/logout")
def logout(token: str = Depends(get_current_token), db: Session = Depends(get_db)):
    revoke_session(db, token)
    return {"success": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return user_out(user)


@router.get("/demo-accounts")
def demo_accounts(db: Session = Depends(get_db)):
    """Seeded accounts for one-click sign-in on the login screen (local demo only)."""
    users = db.query(User).filter(User.is_demo == True).order_by(User.role, User.id).all()  # noqa: E712
    accounts = []
    for u in users:
        if u.role == UserRole.PROFESSOR:
            sections = db.query(Section).filter(Section.faculty_id == u.faculty_id).all()
            context = ", ".join(s.section_code for s in sections)
        else:
            context = ", ".join(e.section.section_code for e in u.student.enrollments if e.status == "active")
        accounts.append({
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role.value,
            "context": context,
        })
    return {"password": DEMO_PASSWORD, "accounts": accounts}
