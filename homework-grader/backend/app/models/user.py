"""
User accounts and login sessions.

A User is the login identity. Domain records (Faculty / Student) stay the
source of truth for teaching data; each User links to exactly one of them
according to its role.
"""

import enum
from datetime import datetime

from sqlalchemy import Column, String, Integer, Boolean, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship

from app.models.base import Base


class UserRole(str, enum.Enum):
    PROFESSOR = "professor"
    STUDENT = "student"


class User(Base):
    __tablename__ = "users"

    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum(UserRole, values_callable=lambda e: [m.value for m in e]), nullable=False)

    faculty_id = Column(Integer, ForeignKey("faculty.id"), nullable=True, unique=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=True, unique=True)

    is_active = Column(Boolean, default=True, nullable=False)
    # Seeded accounts shown as one-click sign-in on the login screen (local demo only)
    is_demo = Column(Boolean, default=False, nullable=False)
    last_login_at = Column(DateTime, nullable=True)

    faculty = relationship("Faculty")
    student = relationship("Student")
    sessions = relationship("AuthSession", back_populates="user", cascade="all, delete-orphan")

    @property
    def profile(self):
        return self.faculty if self.role == UserRole.PROFESSOR else self.student

    @property
    def first_name(self) -> str:
        return self.profile.first_name if self.profile else ""

    @property
    def last_name(self) -> str:
        return self.profile.last_name if self.profile else ""

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    def __repr__(self):
        return f"<User(id={self.id}, email={self.email}, role={self.role})>"


class AuthSession(Base):
    """Opaque bearer token session. Only the SHA-256 of the token is stored."""

    __tablename__ = "auth_sessions"

    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)

    user = relationship("User", back_populates="sessions")

    @property
    def is_expired(self) -> bool:
        return datetime.utcnow() >= self.expires_at
