"""Перебіг зарядки. Поки немає симулятора станції, енергію рахує сам сервер."""

from dataclasses import dataclass
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import SERVICE_FEE_PERCENT, settings
from .database import lock
from .models import Booking, ChargingSession, MeterValue, Station, Transaction
from .rules import log

CENT = Decimal("0.01")


def round2(value: float | Decimal) -> Decimal:
    return Decimal(value).quantize(CENT, ROUND_HALF_UP)


@dataclass
class Reading:
    """Показники на певний момент."""

    full: bool
    minutes: int
    percent: float
    power_kw: float
    energy_kwh: Decimal
    cost: Decimal


def simulate(session: ChargingSession, station_power: float, now: datetime) -> Reading:
    """Рахує, скільки енергії авто отримало від початку зарядки."""
    seconds = max(0.0, (now - session.started_at).total_seconds())
    elapsed = int(seconds * settings.charging_speed / 60)
    battery = float(session.battery_kwh)
    start = float(session.start_percent)
    need = battery * (100 - start) / 100
    # Авто приймає не більше, ніж 1,5 ємності батареї за годину
    max_power = min(station_power, battery * 1.5)

    energy, minutes, power = 0.0, 0, max_power
    while minutes < elapsed and energy < need:
        percent = start + energy / battery * 100
        # Після 80% авто бере дедалі менше, щоб берегти батарею
        power = max_power if percent < 80 else max_power * max(0.2, 1 - (percent - 80) / 25)
        energy = min(need, energy + power / 60)
        minutes += 1

    full = energy >= need
    rounded = round2(energy)
    return Reading(
        full=full,
        minutes=minutes,
        percent=100.0 if full else start + energy / battery * 100,
        power_kw=0.0 if full else round(power, 1),
        energy_kwh=rounded,
        cost=round2(rounded * session.price_per_kwh),
    )


def read_now(session: ChargingSession, now: datetime) -> Reading:
    booking = session.booking
    power = booking.station.connector(booking.connector_number)["powerKw"]
    return simulate(session, power, now)


def save_meter_value(db: Session, session: ChargingSession, reading: Reading, now: datetime) -> None:
    db.add(
        MeterValue(
            session_id=session.id,
            recorded_at=now,
            energy_kwh=reading.energy_kwh,
            power_kw=round(reading.power_kw, 1),
            battery_percent=round2(reading.percent),
        )
    )


def finish_session(db: Session, session: ChargingSession, now: datetime) -> None:
    """Завершує зарядку: підсумок, статус бронювання й рух грошей. Сесія вже має бути замкнена."""
    reading = read_now(session, now)
    session.status = "completed"
    session.ended_at = now
    session.end_percent = round2(reading.percent)
    session.energy_kwh = reading.energy_kwh
    session.duration_minutes = reading.minutes
    session.total_cost = reading.cost
    save_meter_value(db, session, reading, now)

    booking: Booking = session.booking
    booking.status = "completed"
    station: Station = booking.station
    fee = round2(reading.cost * SERVICE_FEE_PERCENT / 100)
    for user_id, kind, amount in (
        (booking.user_id, "payment", reading.cost),
        (station.owner_id, "service_fee", fee),
        (station.owner_id, "owner_income", reading.cost - fee),
    ):
        db.add(Transaction(user_id=user_id, session_id=session.id, type=kind, amount=amount))
    log(
        db,
        "charging_finished",
        booking_id=booking.id,
        user_id=booking.user_id,
        station_id=station.id,
        connector_number=booking.connector_number,
    )


def record_active_sessions(db: Session, now: datetime) -> None:
    """Записує показники лічильника всіх зарядок. Повна батарея — зарядка завершується."""
    ids = db.scalars(select(ChargingSession.id).where(ChargingSession.status == "active")).all()
    for session_id in ids:
        session = lock(db, ChargingSession, session_id)
        if session and session.status == "active":
            reading = read_now(session, now)
            if reading.full:
                finish_session(db, session, now)
            else:
                save_meter_value(db, session, reading, now)
        db.commit()
