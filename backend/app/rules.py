"""Правила станцій і бронювань: вільні слоти, стан конекторів, автоматичні статуси."""

from collections.abc import Iterable
from datetime import date, datetime, timedelta

from sqlalchemy import ColumnElement, and_, or_, select
from sqlalchemy.orm import Session

from . import clock
from .config import BOOKING_DAYS_AHEAD, LATE_BOOKING_MINUTES, NO_SHOW_MINUTES, SLOT_MINUTES
from .database import lock
from .models import Booking, ChargingSession, EventLog, Station
from .notifications import notify

type ConnectorKey = tuple[int, int]  # номер станції, номер конектора


def blocks_slot(now: datetime) -> ColumnElement[bool]:
    """Умова SQL «бронювання займає слот».

    requested чекає на відповідь власника. Прострочені pending і requested слот уже не займають,
    навіть якщо планувальник ще не встиг їх зняти.
    """
    return or_(
        Booking.status == "confirmed",
        and_(Booking.status.in_(("pending", "requested")), Booking.hold_expires_at > now),
    )


def no_show_time(booking: Booking) -> datetime:
    return booking.start_time + timedelta(minutes=NO_SHOW_MINUTES)


def log(db: Session, event_type: str, **fields) -> None:
    """Додає запис у журнал подій."""
    db.add(EventLog(event_type=event_type, **fields))


# ---------- Стан конекторів ----------


def faulty_connectors(db: Session) -> set[ConnectorKey]:
    rows = db.execute(
        select(EventLog.station_id, EventLog.connector_number).where(
            EventLog.event_type == "incident", EventLog.resolved_at.is_(None)
        )
    )
    return {(station, number) for station, number in rows}


def charging_connectors(db: Session) -> set[ConnectorKey]:
    rows = db.execute(
        select(Booking.station_id, Booking.connector_number)
        .join(ChargingSession)
        .where(ChargingSession.status == "active")
    )
    return {(station, number) for station, number in rows}


def is_open(station: Station, now: datetime) -> bool:
    local = clock.to_local(now)
    day = station.day(clock.weekday(local.date()))
    return bool(day) and day.open_minute <= local.hour * 60 + local.minute < day.close_minute


def connector_statuses(
    db: Session, stations: Iterable[Station], now: datetime, ignore_booking_id: int | None = None
) -> dict[ConnectorKey, str]:
    """Стан кожного конектора просто зараз. Робить три запити для будь-якої кількості станцій."""
    faulty = faulty_connectors(db)
    charging = charging_connectors(db)
    query = select(Booking.station_id, Booking.connector_number).where(
        blocks_slot(now), Booking.start_time <= now, Booking.end_time > now
    )
    if ignore_booking_id:  # власне бронювання не заважає почати зарядку
        query = query.where(Booking.id != ignore_booking_id)
    reserved = {(station, number) for station, number in db.execute(query)}

    result = {}
    for station in stations:
        opened = is_open(station, now)
        for connector in station.connectors:
            key = (station.id, connector["number"])
            if key in faulty:
                result[key] = "fault"
            elif key in charging:
                result[key] = "charging"
            elif not opened:
                result[key] = "closed"
            else:
                result[key] = "reserved" if key in reserved else "free"
    return result


# ---------- Календар слотів ----------


def build_slots(
    db: Session, station: Station, connector_number: int, day: date, now: datetime
) -> list[tuple[datetime, datetime, bool]]:
    """Слоти на один день: (початок, кінець, чи вільний)."""
    schedule = station.day(clock.weekday(day))
    days_ahead = (day - clock.to_local(now).date()).days
    if not schedule or not 0 <= days_ahead <= BOOKING_DAYS_AHEAD:
        return []

    slots = []
    for minute in range(schedule.open_minute, schedule.close_minute - SLOT_MINUTES + 1, SLOT_MINUTES):
        start = clock.from_local(day, minute)
        if start and now < start + timedelta(minutes=LATE_BOOKING_MINUTES):
            slots.append((start, start + timedelta(minutes=SLOT_MINUTES)))
    if not slots:
        return []

    key = (station.id, connector_number)
    faulty = key in faulty_connectors(db)
    charging = key in charging_connectors(db)
    # Два проміжки перетинаються, якщо кожен починається раніше, ніж закінчується інший
    booked = db.execute(
        select(Booking.start_time, Booking.end_time).where(
            Booking.station_id == station.id,
            Booking.connector_number == connector_number,
            blocks_slot(now),
            Booking.start_time < slots[-1][1],
            Booking.end_time > slots[0][0],
        )
    ).all()
    return [
        (
            start,
            end,
            not faulty
            and not (charging and start <= now)
            and not any(b_start < end and b_end > start for b_start, b_end in booked),
        )
        for start, end in slots
    ]


# ---------- Автоматичні зміни статусів (їх запускає планувальник) ----------


def release_expired_holds(db: Session, now: datetime) -> int:
    """П'ять хвилин минуло без підтвердження або власник не відповів — слот знову вільний."""
    ids = db.scalars(
        select(Booking.id).where(
            Booking.status.in_(("pending", "requested")), Booking.hold_expires_at <= now
        )
    ).all()
    count = 0
    for booking_id in ids:
        booking = lock(db, Booking, booking_id)
        # Перевіряємо ще раз: поки чекали на замок, статус міг змінитися
        if booking and booking.status in ("pending", "requested") and booking.hold_expires_at <= now:
            if booking.status == "requested":
                notify(db, booking.user, "requestRejected", booking)
            booking.status = "cancelled"
            log(db, "booking_expired", booking_id=booking.id, user_id=booking.user_id)
            count += 1
        db.commit()
    return count


def mark_no_shows(db: Session, now: datetime) -> int:
    """15 хвилин від початку слота минуло, а зарядку не почали — неявка."""
    ids = db.scalars(
        select(Booking.id)
        .outerjoin(ChargingSession)
        .where(
            Booking.status == "confirmed",
            Booking.start_time <= now - timedelta(minutes=NO_SHOW_MINUTES),
            ChargingSession.id.is_(None),
        )
    ).all()
    count = 0
    for booking_id in ids:
        booking = lock(db, Booking, booking_id)
        started = db.scalar(select(ChargingSession.id).where(ChargingSession.booking_id == booking_id))
        if booking and booking.status == "confirmed" and not started:
            booking.status = "no_show"
            log(db, "booking_no_show", booking_id=booking.id, user_id=booking.user_id)
            count += 1
        db.commit()
    return count
