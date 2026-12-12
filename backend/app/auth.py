"""Mocked authentication: local users table, opaque session token in an httpOnly cookie."""

import hashlib
import hmac
import os
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Cookie, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.errors import ApiError
from app.models import Session, User
from app.schemas import Credentials, UserOut

COOKIE = "session"
SESSION_TTL = timedelta(days=7)
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

router = APIRouter(prefix="/auth", tags=["auth"])


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    salt, _ = stored.split("$", 1)
    return hmac.compare_digest(hash_password(password, salt), stored)


def current_user(session: str | None = Cookie(None), db: DbSession = Depends(get_db)) -> User:
    row = db.get(Session, session) if session else None
    if row is None or row.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
        raise ApiError(401, "Unauthorized", "Your session has expired. Sign in again.")
    return row.user


@router.post("/login", response_model=UserOut)
def login(creds: Credentials, response: Response, db: DbSession = Depends(get_db)):
    user = db.scalar(select(User).where(User.username == creds.username))
    if user is None or not verify_password(creds.password, user.password_hash):
        raise ApiError(401, "InvalidCredentials", "Incorrect username or password.")
    token = secrets.token_urlsafe(32)
    db.add(Session(token=token, user_id=user.id, expires_at=datetime.now(UTC) + SESSION_TTL))
    db.commit()
    response.set_cookie(
        COOKIE, token, max_age=int(SESSION_TTL.total_seconds()), httponly=True, samesite="lax", secure=COOKIE_SECURE
    )
    return user


@router.post("/logout", status_code=204)
def logout(response: Response, session: str | None = Cookie(None), db: DbSession = Depends(get_db)):
    if session and (row := db.get(Session, session)):
        db.delete(row)
        db.commit()
    response.delete_cookie(COOKIE)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user
