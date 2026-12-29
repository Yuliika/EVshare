"""Налаштування користувача: вибір мови й теми, пароль, телефон, аватарка, сповіщення."""

import re
import secrets
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select, update
from sqlalchemy.orm import joinedload

from .. import clock
from ..config import AVATAR_MAX_BYTES, PHONE_CODE_MINUTES, settings
from ..database import Db, lock
from ..errors import AppError, bad_image
from ..models import EventLog, User
from ..rules import log
from ..schemas import (
    NotificationOut,
    PasswordIn,
    PhoneCodeIn,
    PhoneCodeOut,
    SettingsIn,
    TokenOut,
    UserOut,
)
from ..security import CurrentUser, check_password, create_token, hash_password
from ..views import station_name

router = APIRouter(prefix="/account", tags=["Налаштування"])


@router.put("/settings")
def update_settings(data: SettingsIn, user: CurrentUser, db: Db) -> UserOut:
    """Змінює лише надіслані поля."""
    values = data.model_dump(exclude_unset=True)
    for field, value in values.items():
        if field in ("notifications", "default_filters"):
            value = getattr(data, field).model_dump(by_alias=True)
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


# ---------- Безпека ----------


@router.post("/password")
def change_password(data: PasswordIn, user: CurrentUser, db: Db) -> TokenOut:
    """Після зміни пароля старі токени не діють, тож повертаємо новий."""
    if not check_password(data.current, user.password_hash):
        raise AppError(409, "wrongPassword", "Поточний пароль неправильний")
    user.password_hash = hash_password(data.new)
    log(db, "password_changed", user_id=user.id)
    db.commit()
    return TokenOut(token=create_token(user), user=UserOut.model_validate(user))


@router.post("/phone/code")
def send_phone_code(user: CurrentUser, db: Db) -> PhoneCodeOut:
    """Імітація SMS: код повертаємо у відповіді, а сайт показує його як повідомлення."""
    if len(re.sub(r"\D", "", user.phone)) < 10:
        raise AppError(422, "phoneMissing", "Спершу вкажіть номер телефону")
    user.phone_code = f"{secrets.randbelow(1_000_000):06}"
    user.phone_code_expires_at = clock.now() + timedelta(minutes=PHONE_CODE_MINUTES)
    db.commit()
    return PhoneCodeOut(code=user.phone_code)


@router.post("/phone/verify")
def verify_phone(data: PhoneCodeIn, user: CurrentUser, db: Db) -> UserOut:
    valid = user.phone_code and user.phone_code_expires_at > clock.now()
    if not valid or not secrets.compare_digest(data.code.encode(), user.phone_code.encode()):
        raise AppError(422, "badCode", "Код неправильний або застарів")
    user.phone_verified = True
    user.phone_code = None
    db.commit()
    return UserOut.model_validate(user)


# ---------- Аватарка ----------


async def image_body(request: Request) -> bytes:
    """Читає файл частинами й зупиняється, щойно він перевищив 2 МБ."""
    content = bytearray()
    async for chunk in request.stream():
        content += chunk
        if len(content) > AVATAR_MAX_BYTES:
            raise AppError(413, "fileTooBig", "Файл більший за 2 МБ")
    return bytes(content)


def image_extension(content: bytes) -> str:
    """Визначає формат за першими байтами: назві файлу вірити не можна."""
    if content.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "webp"
    raise bad_image()


def replace_avatar(user: User, db: Db, name: str | None) -> UserOut:
    old = user.avatar
    user.avatar = name
    db.commit()
    if old:  # старий файл прибираємо, лише коли база вже запам'ятала новий
        (settings.upload_dir / old).unlink(missing_ok=True)
    return UserOut.model_validate(user)


@router.put("/avatar")
def upload_avatar(
    content: Annotated[bytes, Depends(image_body)], user: CurrentUser, db: Db
) -> UserOut:
    """Тіло запиту — сам файл."""
    # Назву вигадуємо самі: чужа могла б вказати на іншу папку
    name = f"{secrets.token_hex(16)}.{image_extension(content)}"
    (settings.upload_dir / name).write_bytes(content)
    return replace_avatar(user, db, name)


@router.delete("/avatar")
def delete_avatar(user: CurrentUser, db: Db) -> UserOut:
    return replace_avatar(user, db, None)


# ---------- Сповіщення ----------


def notification_view(event: EventLog) -> NotificationOut:
    return NotificationOut(
        id=event.id,
        code=event.code,
        channels=event.channels.split(","),
        station=station_name(event.station) if event.station else None,
        booking_id=event.booking_id,
        amount=event.amount,
        created_at=event.created_at,
    )


@router.get("/notifications")
def last_notifications(user: CurrentUser, db: Db) -> list[NotificationOut]:
    events = db.scalars(
        select(EventLog)
        .where(EventLog.event_type == "notification", EventLog.user_id == user.id)
        .options(joinedload(EventLog.station))
        .order_by(EventLog.id.desc())
        .limit(10)
    )
    return [notification_view(event) for event in events]


@router.post("/notifications/new")
def take_new_notifications(user: CurrentUser, db: Db) -> list[NotificationOut]:
    """Віддає ще не показані сповіщення й одразу позначає їх показаними."""
    lock(db, User, user.id)  # дві відкриті вкладки не покажуть одне й те саме двічі
    events = db.scalars(
        select(EventLog)
        .where(
            EventLog.event_type == "notification",
            EventLog.user_id == user.id,
            EventLog.resolved_at.is_(None),
        )
        .options(joinedload(EventLog.station))
        .order_by(EventLog.id)
    ).all()
    result = [notification_view(event) for event in events]
    if events:
        db.execute(
            update(EventLog)
            .where(EventLog.id.in_([event.id for event in events]))
            .values(resolved_at=clock.now())
        )
        db.commit()
    return result
