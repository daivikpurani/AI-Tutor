"""
Authentication: password hashing, opaque session tokens, and role guards.

Tokens are random strings handed to the client once; only their SHA-256 is
stored, so a leaked database row cannot be replayed as a session.
"""

import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Optional

import bcrypt
from fastapi import Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import AuthSession, User, UserRole

SESSION_LIFETIME = timedelta(days=7)


# ── Passwords ────────────────────────────────────────────────────────────────

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


# ── Sessions ─────────────────────────────────────────────────────────────────

def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, user: User) -> str:
    """Create a login session and return the raw bearer token."""
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(
        user_id=user.id,
        token_hash=_hash_token(token),
        expires_at=datetime.utcnow() + SESSION_LIFETIME,
    ))
    user.last_login_at = datetime.utcnow()
    db.commit()
    return token


def revoke_session(db: Session, token: str) -> None:
    db.query(AuthSession).filter(AuthSession.token_hash == _hash_token(token)).delete()
    db.commit()


def _extract_token(request: Request, access_token: Optional[str]) -> Optional[str]:
    header = request.headers.get("Authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    # Query-string fallback for <iframe>/<object> PDF embeds, which cannot set headers
    return access_token


# ── Dependencies ─────────────────────────────────────────────────────────────

def get_current_token(
    request: Request,
    access_token: Optional[str] = Query(None, include_in_schema=False),
) -> str:
    token = _extract_token(request, access_token)
    if not token:
        raise HTTPException(status_code=401, detail="Not signed in")
    return token


def get_current_user(
    token: str = Depends(get_current_token),
    db: Session = Depends(get_db),
) -> User:
    session = db.query(AuthSession).filter(AuthSession.token_hash == _hash_token(token)).first()
    if not session or session.is_expired:
        raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
    user = session.user
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="This account is disabled")
    return user


def require_professor(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.PROFESSOR or not user.faculty_id:
        raise HTTPException(status_code=403, detail="Professor account required")
    return user


def require_student(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.STUDENT or not user.student_id:
        raise HTTPException(status_code=403, detail="Student account required")
    return user
