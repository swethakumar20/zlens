"""
auth.py - passwords, login tokens and "who is calling this endpoint?".

- Passwords are hashed with bcrypt (slow on purpose, salted). The plain password is never stored.
- After login the user gets a JWT: a signed token holding their user ID and an expiry time.
  The dashboard sends it in every request:  Authorization: Bearer <token>
- get_current_user reads that token and loads the user, or answers 401.
- get_owned_website makes sure the website belongs to that user, or answers 404
  (404 instead of 403, so nobody can find out which website IDs exist).
"""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import JWT_EXPIRE_HOURS, JWT_SECRET
from .database import get_db
from .models import User, Website

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8")[:72], bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8")[:72], hashed.encode())
    except ValueError:
        return False


def create_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please log in")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=["HS256"])
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please log in again")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account not found")
    return user


def get_owned_website(
    site_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Website:
    site = db.get(Website, site_id)
    if site is None or site.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Website not found")
    return site
