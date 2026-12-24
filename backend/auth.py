import os
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from database import get_db
from models import Owner, Member

pwd_hasher = PasswordHasher()
ALGORITHM = "HS256"
TOKEN_COOKIE = "gymtym_owner_session"
MEMBER_TOKEN_COOKIE = "gymtym_member_session"


def get_secret_key() -> str:
    secret = os.getenv("JWT_SECRET_KEY", "")
    if len(secret) < 32:
        raise RuntimeError("JWT_SECRET_KEY must be configured with at least 32 characters.")
    return secret


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return pwd_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError, ValueError):
        return False


def hash_password(password: str) -> str:
    return pwd_hasher.hash(password)


def create_access_token(subject: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": subject, "exp": now + timedelta(hours=8), "iat": now}
    return jwt.encode(payload, get_secret_key(), algorithm=ALGORITHM)


def get_current_owner(request: Request, db: Session = Depends(get_db)) -> Owner:
    token = request.cookies.get(TOKEN_COOKIE)
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not token:
        raise credentials_error

    try:
        payload = jwt.decode(token, get_secret_key(), algorithms=[ALGORITHM])
        subject = payload.get("sub")
        if not isinstance(subject, str) or not subject:
            raise credentials_error
    except jwt.PyJWTError:
        raise credentials_error

    owner = db.query(Owner).filter(Owner.email == subject).first()
    if owner is None or not owner.is_active:
        raise credentials_error
    return owner


def create_member_access_token(subject: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": subject, "role": "member", "exp": now + timedelta(hours=8), "iat": now}
    return jwt.encode(payload, get_secret_key(), algorithm=ALGORITHM)


def get_current_member(request: Request, db: Session = Depends(get_db)) -> Member:
    token = request.cookies.get(MEMBER_TOKEN_COOKIE)
    credentials_error = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Member authentication required.")
    if not token:
        raise credentials_error
    try:
        payload = jwt.decode(token, get_secret_key(), algorithms=[ALGORITHM])
        subject = payload.get("sub")
        if payload.get("role") != "member" or not isinstance(subject, str) or not subject:
            raise credentials_error
    except jwt.PyJWTError:
        raise credentials_error
    member = db.query(Member).filter(Member.member_id == subject, Member.is_active.is_(True)).first()
    if member is None or not member.password_hash:
        raise credentials_error
    return member
