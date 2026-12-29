"""Перебіг зарядки. Поки немає симулятора станції, енергію рахує сам сервер."""

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import (
    IDLE_FREE_MINUTES,
    IDLE_MAX_MINUTES,
    SERVICE_FEE_PERCENT,
    SLOT_WARNING_MINUTES,
    settings,
)
from .database import lock
from .models import Booking, ChargingSession, MeterValue, Station, Transaction, User
from .notifications import notify, notify_once
from .rules import faulty_connectors, log
from .schemas import PaymentSettings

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
    idle_minutes: int  # скільки авто стоїть уже повним
    idle_cost: Decimal
    cost: Decimal  # усе разом


def simulate(
    session: ChargingSession, station_power: float, idle_fee: Decimal, now: datetime
) -> Reading:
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
    # Простій рахуємо, лише коли він платний; перші хвилини безкоштовні
    idle = min(elapsed - minutes, IDLE_MAX_MINUTES) if full and idle_fee else 0
    idle_cost = round2(max(0, idle - IDLE_FREE_MINUTES) * idle_fee)
    return Reading(
        full=full,
        minutes=minutes,
        percent=100.0 if full else start + energy / battery * 100,
        power_kw=0.0 if full else round(power, 1),
        energy_kwh=rounded,
        idle_minutes=idle,
        idle_cost=idle_cost,
        cost=round2(rounded * session.price_per_kwh) + session.session_fee + idle_cost,
    )


def read_now(session: ChargingSession, now: datetime) -> Reading:
    booking = session.booking
    power = session.max_power_kw or booking.station.connector(booking.connector_number)["powerKw"]
    return simulate(session, float(power), booking.idle_fee, now)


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


def charge_driver(user: User, amount: Decimal) -> str | None:
    """Списує гроші з балансу або (несправжньої) картки, яку водій вибрав у налаштуваннях.

    Повертає, чим заплачено, або None, якщо на балансі бракує грошей.
    Рядок користувача вже має бути замкнений.
    """
    payment = PaymentSettings.model_validate(user.payment)
    card = next((item for item in payment.cards if str(item.id) == payment.source), None)
    if card:
        return f"{card.brand} {card.last4}"
    if user.balance < amount:
        return None
    user.balance -= amount
    return "balance"


def finish_session(
    db: Session, session: ChargingSession, now: datetime, interrupted: bool = False
) -> None:
    """Завершує зарядку: підсумок, статус бронювання й рух грошей.

    Водій і сесія вже мають бути замкнені.
    """
    reading = read_now(session, now)
    session.status = "completed"
    session.ended_at = now
    session.end_percent = round2(reading.percent)
    session.energy_kwh = reading.energy_kwh
    session.duration_minutes = reading.minutes
    session.idle_minutes = reading.idle_minutes
    session.idle_cost = reading.idle_cost
    session.total_cost = reading.cost
    save_meter_value(db, session, reading, now)

    booking: Booking = session.booking
    booking.status = "completed"
    station: Station = booking.station
    driver: User = booking.user
    if PaymentSettings.model_validate(driver.payment).auto_pay:
        session.payment_method = charge_driver(driver, reading.cost)
        session.paid = session.payment_method is not None
    fee = round2(reading.cost * SERVICE_FEE_PERCENT / 100)
    for user_id, kind, amount in (
        (booking.user_id, "payment", reading.cost),
        (station.owner_id, "service_fee", fee),
        (station.owner_id, "owner_income", reading.cost - fee),
    ):
        # processing: водій ще не заплатив. Власник свої гроші отримує в будь-якому разі
        unpaid = kind == "payment" and not session.paid
        db.add(
            Transaction(
                user_id=user_id,
                session_id=session.id,
                type=kind,
                amount=amount,
                status="processing" if unpaid else "completed",
            )
        )
    if interrupted:
        notify(db, driver, "interrupted", booking)
    elif reading.full:
        notify_once(db, driver, "charge100", booking)
    notify(db, station.owner, "chargingFinished", booking)
    notify(db, station.owner, "fundsCredited", booking, reading.cost - fee)
    log(
        db,
        "charging_finished",
        booking_id=booking.id,
        user_id=booking.user_id,
        station_id=station.id,
        connector_number=booking.connector_number,
    )


def record_active_sessions(db: Session, now: datetime) -> None:
    """Записує показники всіх зарядок, повідомляє водіїв і завершує те, що час завершити."""
    rows = db.execute(
        select(ChargingSession.id, Booking.user_id)
        .join(Booking)
        .where(ChargingSession.status == "active")
    ).all()
    faulty = faulty_connectors(db)
    for session_id, driver_id in rows:
        driver = lock(db, User, driver_id)
        session = lock(db, ChargingSession, session_id)
        if session and session.status == "active":
            record_session(db, session, driver, faulty, now)
        db.commit()


def record_session(
    db: Session, session: ChargingSession, driver: User, faulty: set, now: datetime
) -> None:
    booking = session.booking
    reading = read_now(session, now)
    if (booking.station_id, booking.connector_number) in faulty:
        finish_session(db, session, now, interrupted=True)  # конектор зламався
        return
    # Якщо простій платний, зарядка триває, доки водій не від'єднає авто
    if reading.full and (not booking.idle_fee or reading.idle_minutes >= IDLE_MAX_MINUTES):
        finish_session(db, session, now)
        return
    save_meter_value(db, session, reading, now)
    if reading.full:
        notify_once(db, driver, "charge100", booking)
    elif reading.percent >= 80:
        notify_once(db, driver, "charge80", booking)
    if now >= booking.end_time - timedelta(minutes=SLOT_WARNING_MINUTES):
        notify_once(db, driver, "tenMinutes", booking)
