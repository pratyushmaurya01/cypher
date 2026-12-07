"""User authentication endpoints: signup, login, and user profile."""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from cypher.api.deps import get_current_superuser, get_current_user
from cypher.core.security import create_access_token, hash_password, verify_password
from cypher.db.models import RepositoryMetadata, User
from cypher.db.session import get_db
from cypher.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    MessageResponse,
    Token,
    UserCreate,
    UserResponse,
    UserUpdate,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/signup",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user",
)
def signup(
    payload: UserCreate,
    db: Annotated[Session, Depends(get_db)],
) -> UserResponse:
    """Register a new user account with unique email and secure hashed password."""
    normalized_email = payload.email.strip().lower()

    existing_user = db.query(User).filter(User.email == normalized_email).first()
    if existing_user is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists.",
        )

    hashed = hash_password(payload.password)
    new_user = User(
        email=normalized_email,
        hashed_password=hashed,
        is_active=True,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    logger.info("New user registered: %s (id=%d)", new_user.email, new_user.id)
    return UserResponse.model_validate(new_user)


@router.post(
    "/login",
    response_model=Token,
    summary="Log in and retrieve JWT access token",
)
def login(
    payload: LoginRequest,
    db: Annotated[Session, Depends(get_db)],
) -> Token:
    """Authenticate with email and password and return a signed JWT access token."""
    normalized_email = payload.email.strip().lower()

    user = db.query(User).filter(User.email == normalized_email).first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated.",
        )

    access_token = create_access_token(
        subject=user.id,
        extra_claims={"email": user.email},
    )
    logger.info("User logged in successfully: %s (id=%d)", user.email, user.id)
    return Token(access_token=access_token, token_type="bearer")


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get currently authenticated user profile",
)
def get_current_user_profile(
    current_user: Annotated[User, Depends(get_current_user)],
) -> UserResponse:
    """Return profile details for the currently authenticated user."""
    return UserResponse.model_validate(current_user)


<<<<<<< HEAD
@router.patch(
    "/me",
    response_model=UserResponse,
    summary="Update the current user's profile",
)
def update_current_user_profile(
    payload: UserUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> UserResponse:
    """Update the authenticated user's email address.

    The user ID is the JWT subject, so existing tokens remain valid after an
    email change. Emails are normalised to lower case and must be unique.
    """
    if payload.email is not None:
        normalized_email = payload.email.strip().lower()
        existing = (
            db.query(User)
            .filter(User.email == normalized_email, User.id != current_user.id)
            .first()
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A user with this email address already exists.",
            )
        current_user.email = normalized_email
        db.commit()
        db.refresh(current_user)

    return UserResponse.model_validate(current_user)


@router.post(
    "/change-password",
    response_model=MessageResponse,
    summary="Change the current user's password",
)
def change_password(
    payload: ChangePasswordRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MessageResponse:
    """Rotate the account password after verifying the current password."""
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The current password is incorrect.",
        )

    current_user.hashed_password = hash_password(payload.new_password)
    db.commit()
    logger.info("Password changed for user id=%d", current_user.id)
    return MessageResponse(message="Password updated successfully.")
=======
@router.get(
    "/admin/users",
    summary="[Admin] List all registered users with repository counts",
)
def list_all_users_admin(
    admin_user: Annotated[User, Depends(get_current_superuser)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """List all registered users in system (Superuser only)."""
    users = db.query(User).order_by(User.id.asc()).all()
    result = []
    for u in users:
        repo_count = db.query(RepositoryMetadata).filter(RepositoryMetadata.owner_id == u.id).count()
        result.append({
            "id": u.id,
            "email": u.email,
            "is_active": u.is_active,
            "is_superuser": getattr(u, "is_superuser", False),
            "repositories_count": repo_count,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        })
    return {"total_users": len(result), "users": result}


@router.get(
    "/admin/overview",
    summary="[Admin] System stats and overview",
)
def system_overview_admin(
    admin_user: Annotated[User, Depends(get_current_superuser)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """System-wide summary of users and repositories (Superuser only)."""
    total_users = db.query(User).count()
    total_superusers = db.query(User).filter(User.is_superuser == True).count()
    total_repos = db.query(RepositoryMetadata).count()
    return {
        "admin_email": admin_user.email,
        "total_users": total_users,
        "total_superusers": total_superusers,
        "total_repositories": total_repos,
    }
>>>>>>> f596bdf79fd8cf3e01d4fad869e44f4c64a5f896
