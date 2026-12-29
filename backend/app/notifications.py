"""Сповіщення водіям і власникам.

Справжніх push і SMS немає, це імітація: сервер записує сповіщення в журнал подій,
а сайт забирає нові й показує їх на екрані. Текст сайт пише сам, мовою користувача.
"""

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Booking, EventLog, User
from .schemas import NotificationSettings


def notify(
    db: Session, user: User, code: str, booking: Booking, amount: Decimal | None = None
) -> None:
    """Додає сповіщення, якщо користувач його не вимкнув."""
    wanted = NotificationSettings.model_validate(user.notifications)
    channels = []
    if wanted.push:
        channels.append("push")
    if wanted.sms and user.phone_verified:  # SMS — лише на підтверджений номер
        channels.append("sms")
    if not channels or code in wanted.muted:
        return
    db.add(
        EventLog(
            event_type="notification",
            code=code,
            user_id=user.id,
            station_id=booking.station_id,
            connector_number=booking.connector_number,
            booking_id=booking.id,
            channels=",".join(channels),
            amount=amount,
        )
    )


def notify_once(db: Session, user: User, code: str, booking: Booking) -> None:
    """Те саме, але не більше одного разу на бронювання: планувальник перевіряє кожні 5 секунд."""
    already = db.scalar(
        select(EventLog.id)
        .where(
            EventLog.event_type == "notification",
            EventLog.code == code,
            EventLog.user_id == user.id,
            EventLog.booking_id == booking.id,
        )
        .limit(1)
    )
    if not already:
        notify(db, user, code, booking)
