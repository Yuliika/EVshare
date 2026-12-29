"""Паролі, токени входу й перевірка ролей."""

import hashlib
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Annotated

import bcrypt
import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import settings
from .database import Db
from .errors import AppError, invalid_data
from .models import User

ALGORITHM = "HS256"
bearer = HTTPBearer(auto_error=False)  # читає заголовок Authorization: Bearer <токен>


def hash_password(password: str) -> str:
    """Пароль → хеш. З хешу дізнатися пароль неможливо."""
    data = password.encode()
    if len(data) > 72:  # bcrypt не вміє довших; кирилична літера займає 2 байти
        raise invalid_data("Пароль задовгий")
    return bcrypt.hashpw(data, bcrypt.gensalt()).decode()


def check_password(password: str, password_hash: str) -> bool:
    data = password.encode()
    return len(data) <= 72 and bcrypt.checkpw(data, password_hash.encode())


def password_mark(user: User) -> str:
    """Відбиток поточного пароля. Після зміни пароля він інший, тож старі токени перестають діяти."""
    return hashlib.sha256(user.password_hash.encode()).hexdigest()[:16]


def create_token(user: User) -> str:
    """Токен — підписане посвідчення: хто це й доки воно діє."""
    expires = datetime.now(UTC) + timedelta(minutes=settings.jwt_lifetime_minutes)
    payload = {"sub": str(user.id), "exp": expires, "pwd": password_mark(user)}
    return jwt.encode(payload, settings.jwt_secret, ALGORITHM)


def current_user(
    db: Db,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    """Знаходить користувача за токеном або відповідає 401."""
    error = AppError(401, "unauthorized", "Потрібно увійти")
    if not credentials:
        raise error
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
        user = db.get(User, int(payload["sub"]))
    except (jwt.InvalidTokenError, ValueError):
        raise error from None
    if not user or payload.get("pwd") != password_mark(user):
        raise error
    return user


def require_role(role: str) -> Callable[[User], User]:
    """Пускає лише користувачів із потрібною роллю, решті відповідає 403."""

    def check(user: Annotated[User, Depends(current_user)]) -> User:
        if user.role != role:
            raise AppError(403, "forbidden", "Немає прав")
        return user

    return check


# Готові підказки для запитів: user: Driver означає «лише для водія»
CurrentUser = Annotated[User, Depends(current_user)]
Driver = Annotated[User, Depends(require_role("driver"))]
Owner = Annotated[User, Depends(require_role("owner"))]
Admin = Annotated[User, Depends(require_role("admin"))]
