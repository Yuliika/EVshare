"""Вхід, реєстрація, профіль."""

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..config import settings
from ..database import Db
from ..errors import AppError
from ..models import User
from ..rules import log
from ..schemas import LoginIn, ProfileIn, RegisterIn, TokenOut, UserOut
from ..security import CurrentUser, check_password, create_token, hash_password

router = APIRouter(prefix="/auth", tags=["Вхід і профіль"])


def token_for(user: User) -> TokenOut:
    return TokenOut(token=create_token(user), user=UserOut.model_validate(user))


@router.post("/login")
def login(data: LoginIn, db: Db) -> TokenOut:
    user = db.scalar(select(User).where(User.email == data.email))
    # Однакова відповідь в обох випадках: не підказуємо, чи існує така пошта
    if not user or not check_password(data.password, user.password_hash):
        raise AppError(401, "badCredentials", "Неправильна пошта або пароль")
    return token_for(user)


@router.post("/register", status_code=201)
def register(data: RegisterIn, db: Db) -> TokenOut:
    if data.role == "admin" and not settings.allow_admin_registration:
        raise AppError(403, "adminClosed", "Реєстрацію адміністраторів вимкнено")
    user = User(
        name=data.name,
        email=data.email,
        password_hash=hash_password(data.password),
        role=data.role,
    )
    db.add(user)
    try:
        db.flush()  # база сама стежить, щоб пошта не повторювалася
    except IntegrityError:
        db.rollback()
        raise AppError(409, "emailTaken", "Ця пошта вже зареєстрована") from None
    log(db, "user_registered", user_id=user.id)
    db.commit()
    return token_for(user)


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.put("/me")
def update_profile(data: ProfileIn, user: CurrentUser, db: Db) -> UserOut:
    if "phone" in data.model_fields_set and data.phone != user.phone:
        user.phone_verified = False  # новий номер треба підтвердити знову
        user.phone_code = None
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(user, field, round(value, 1) if isinstance(value, float) else value)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)
