"""Бронювання водія."""

from datetime import UTC, timedelta

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from .. import clock
from ..config import HOLD_MINUTES, OWNER_ANSWER_MINUTES
from ..database import Db, lock
from ..errors import AppError, booking_inactive, not_found
from ..models import Booking, Station, User
from ..notifications import notify
from ..rules import blocks_slot, build_slots, log, no_show_time
from ..schemas import BookingIn, BookingOut
from ..security import Driver
from ..views import booking_view

router = APIRouter(prefix="/bookings", tags=["Бронювання"])


def lock_own(db: Session, booking_id: int, user: User) -> Booking:
    """Замикає бронювання для зміни. Чуже бронювання «не існує»."""
    booking = lock(db, Booking, booking_id)
    if not booking or booking.user_id != user.id:
        raise not_found()
    return booking


@router.post("", status_code=201)
def create_booking(data: BookingIn, user: Driver, db: Db) -> BookingOut:
    """Крок 1: притримати слот на 5 хвилин."""
    # Замикаємо водія та станцію. Якщо двоє натиснуть кнопку одночасно,
    # другий запит зачекає й побачить, що слот уже зайнятий
    lock(db, User, user.id)
    station = lock(db, Station, data.station_id)
    if not station or not station.connector(data.connector_id):
        raise not_found()

    now = clock.now()
    start = data.start.astimezone(UTC).replace(tzinfo=None)

    # Водій тримає лише один слот: попередній непідтверджений знімаємо
    old_ids = db.scalars(
        select(Booking.id).where(Booking.user_id == user.id, Booking.status == "pending")
    ).all()
    for old_id in old_ids:
        old = lock(db, Booking, old_id)
        if old.status == "pending":  # поки чекали на замок, планувальник міг його зняти
            old.status = "cancelled"
    db.flush()

    slots = build_slots(db, station, data.connector_id, clock.to_local(start).date(), now)
    slot = next((item for item in slots if item[0] == start), None)
    if not slot or not slot[2]:
        raise AppError(409, "slotTaken", "Слот зайнятий або недоступний")
    end = slot[1]

    # Водій не може бути у двох місцях водночас
    own = db.scalar(
        select(Booking.id)
        .where(
            Booking.user_id == user.id,
            blocks_slot(now),
            Booking.start_time < end,
            Booking.end_time > start,
        )
        .limit(1)
    )
    if own:
        raise AppError(409, "timeOverlap", "На цей час у вас уже є бронювання")

    tariff = station.day(clock.weekday(clock.to_local(start).date()))
    booking = Booking(
        user_id=user.id,
        station=station,
        connector_number=data.connector_id,
        start_time=start,
        end_time=end,
        status="pending",
        hold_expires_at=now + timedelta(minutes=HOLD_MINUTES),
        # Ціни фіксуємо зараз: зміна тарифу цього бронювання вже не торкнеться
        price_per_kwh=tariff.price_per_kwh,
        session_fee=tariff.session_fee,
        idle_fee=tariff.idle_fee,
    )
    db.add(booking)
    db.flush()
    log(db, "booking_created", booking_id=booking.id, user_id=user.id, station_id=station.id)
    db.commit()
    return booking_view(booking)


@router.get("/my")
def my_bookings(user: Driver, db: Db) -> list[BookingOut]:
    bookings = db.scalars(
        select(Booking)
        .where(Booking.user_id == user.id)
        .options(joinedload(Booking.station), joinedload(Booking.session))
        .order_by(Booking.start_time.desc(), Booking.id.desc())
    )
    return [booking_view(booking) for booking in bookings]


@router.get("/{booking_id}")
def get_booking(booking_id: int, user: Driver, db: Db) -> BookingOut:
    booking = db.get(Booking, booking_id)
    if not booking or booking.user_id != user.id:
        raise not_found()
    return booking_view(booking)


@router.post("/{booking_id}/confirm")
def confirm_booking(booking_id: int, user: Driver, db: Db) -> BookingOut:
    """Крок 2: підтвердити, поки не минуло 5 хвилин.

    Якщо станція працює в ручному режимі, далі відповідь дає власник.
    """
    booking = db.get(Booking, booking_id)
    if booking:
        # Замок на станцію: в останню мить слот не дістанеться ще й іншому водієві
        lock(db, Station, booking.station_id)
    booking = lock_own(db, booking_id, user)
    # Час перевіряємо й тут: планувальник міг ще не встигнути зняти слот
    now = clock.now()
    if booking.status != "pending" or booking.hold_expires_at <= now:
        raise AppError(409, "holdExpired", "Час на підтвердження минув")
    if booking.station.booking_mode == "manual":
        booking.status = "requested"
        # Відповідь має сенс, лише поки водій ще встигає почати зарядку
        booking.hold_expires_at = min(
            now + timedelta(minutes=OWNER_ANSWER_MINUTES), no_show_time(booking)
        )
        log(db, "booking_requested", booking_id=booking.id, user_id=user.id)
    else:
        booking.status = "confirmed"
        booking.hold_expires_at = None
        log(db, "booking_confirmed", booking_id=booking.id, user_id=user.id)
    notify(db, booking.station.owner, "newRequest", booking)
    db.commit()
    return booking_view(booking)


@router.post("/{booking_id}/cancel")
def cancel_booking(booking_id: int, user: Driver, db: Db) -> BookingOut:
    booking = lock_own(db, booking_id, user)
    if booking.status not in ("pending", "requested", "confirmed") or booking.session:
        raise booking_inactive()
    booking.status = "cancelled"
    booking.hold_expires_at = None
    log(db, "booking_cancelled", booking_id=booking.id, user_id=user.id)
    db.commit()
    return booking_view(booking)
