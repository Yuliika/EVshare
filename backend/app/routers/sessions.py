"""Зарядка: почати, стежити, зупинити."""

import random
from datetime import timedelta

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.orm import contains_eager, joinedload

from .. import clock
from ..charging import charge_driver, finish_session, read_now, save_meter_value
from ..config import EARLY_START_MINUTES
from ..database import Db, lock
from ..errors import AppError, booking_inactive, not_found
from ..models import Booking, ChargingSession, Station, Transaction, User
from ..notifications import notify
from ..rules import connector_statuses, log, no_show_time
from ..schemas import SessionIn, SessionOut
from ..security import Driver
from ..views import session_view

router = APIRouter(prefix="/sessions", tags=["Зарядка"])


@router.post("", status_code=201)
def start_session(data: SessionIn, user: Driver, db: Db) -> SessionOut:
    booking = db.get(Booking, data.booking_id)
    if not booking or booking.user_id != user.id:
        raise not_found()
    lock(db, User, user.id)
    station = lock(db, Station, booking.station_id)
    booking = lock(db, Booking, booking.id)
    now = clock.now()

    already = db.scalar(
        select(ChargingSession.id)
        .join(Booking)
        .where(Booking.user_id == user.id, ChargingSession.status == "active")
        .limit(1)
    )
    if already:
        raise AppError(409, "alreadyCharging", "У вас уже триває зарядка")
    if booking.status != "confirmed" or now >= no_show_time(booking):
        raise booking_inactive()
    if now < booking.start_time - timedelta(minutes=EARLY_START_MINUTES):
        raise AppError(409, "tooEarly", "Ще зарано починати зарядку")
    statuses = connector_statuses(db, [station], now, ignore_booking_id=booking.id)
    if statuses[station.id, booking.connector_number] != "free":
        raise AppError(409, "connectorBusy", "Конектор зараз недоступний")

    # Потужність обмежують конектор, власник станції та саме авто. Записуємо її в зарядку,
    # щоб зміна налаштувань посеред зарядки не переписала вже пораховане
    power = min(
        station.power(station.connector(booking.connector_number)), float(user.max_power_kw or 1000)
    )
    session = ChargingSession(
        booking=booking,
        status="active",
        started_at=now,
        battery_kwh=user.battery_kwh,
        start_percent=random.randint(18, 32),  # нібито стільки заряду показало авто
        price_per_kwh=booking.price_per_kwh,
        max_power_kw=round(power, 1),
        session_fee=booking.session_fee,
    )
    db.add(session)
    db.flush()
    save_meter_value(db, session, read_now(session, now), now)
    log(
        db,
        "charging_started",
        booking_id=booking.id,
        user_id=user.id,
        station_id=station.id,
        connector_number=booking.connector_number,
    )
    notify(db, station.owner, "carConnected", booking)
    db.commit()
    return session_view(session, now)


@router.get("/my")
def my_sessions(user: Driver, db: Db) -> list[SessionOut]:
    now = clock.now()
    sessions = db.scalars(
        select(ChargingSession)
        .join(ChargingSession.booking)
        .where(Booking.user_id == user.id)
        .options(contains_eager(ChargingSession.booking).joinedload(Booking.station))
        .order_by(ChargingSession.started_at.desc())
    )
    return [session_view(session, now) for session in sessions]


@router.get("/{session_id}")
def get_session(session_id: int, user: Driver, db: Db) -> SessionOut:
    """Поточний стан зарядки. Сайт запитує його щосекунди."""
    session = db.get(
        ChargingSession,
        session_id,
        options=[joinedload(ChargingSession.booking).joinedload(Booking.station)],
    )
    if not session or session.booking.user_id != user.id:
        raise not_found()
    return session_view(session, clock.now())


@router.post("/{session_id}/stop")
def stop_session(session_id: int, user: Driver, db: Db) -> SessionOut:
    lock(db, User, user.id)  # зупинка може списати гроші з балансу
    session = lock(db, ChargingSession, session_id)
    if not session or session.booking.user_id != user.id:
        raise not_found()
    now = clock.now()
    # Якщо батарея щойно наповнилася й зарядка завершилася сама, просто показуємо підсумок
    if session.status == "active":
        finish_session(db, session, now)
        db.commit()
    return session_view(session, now)


@router.post("/{session_id}/pay")
def pay_session(session_id: int, user: Driver, db: Db) -> SessionOut:
    """Оплатити зарядку вручну: коли автосписання вимкнене або на балансі бракувало грошей."""
    user = lock(db, User, user.id)
    session = db.get(ChargingSession, session_id, populate_existing=True)
    if not session or session.booking.user_id != user.id or session.status == "active":
        raise not_found()
    if not session.paid:  # друге натискання не спише гроші вдруге
        method = charge_driver(user, session.total_cost)
        if not method:
            raise AppError(409, "notEnoughMoney", "На балансі недостатньо грошей")
        session.paid = True
        session.payment_method = method
        payment = db.scalar(
            select(Transaction).where(
                Transaction.session_id == session.id, Transaction.type == "payment"
            )
        )
        payment.status = "completed"
        db.commit()
    return session_view(session, clock.now())
