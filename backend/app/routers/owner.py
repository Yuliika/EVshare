"""Кабінет власника: станції, тариф, виплати."""

from datetime import time
from decimal import Decimal

from fastapi import APIRouter
from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager, joinedload

from .. import clock
from ..cities import nearest_city
from ..database import Db, lock
from ..errors import AppError, booking_inactive, not_found
from ..models import Booking, ScheduleTariff, Station, Transaction, User
from ..notifications import notify
from ..rules import log
from ..schemas import (
    DayHours,
    EarningsOut,
    OwnerStationOut,
    PayoutOut,
    RequestOut,
    StationIn,
    StationOut,
    StationSettings,
    TariffIn,
)
from ..security import Owner
from ..views import place, station_settings, station_totals, station_views

router = APIRouter(prefix="/owner", tags=["Кабінет власника"])


def money(value: float) -> Decimal:
    return Decimal(str(round(value, 2)))


def schedule_rows(
    hours: list[DayHours], price: float, session_fee: float = 0, idle_fee: float = 0
) -> list[ScheduleTariff]:
    """Графік із форми → по одному рядку на кожен робочий день."""
    days = {item.day for item in hours}
    if not hours or len(days) < len(hours):
        raise AppError(422, "badSchedule", "Неправильний графік роботи")
    if any(item.open == "24:00" or item.close <= item.open for item in hours):
        raise AppError(422, "badSchedule", "Неправильний графік роботи")
    return [
        ScheduleTariff(
            weekday=item.day,
            open_time=time.fromisoformat(item.open),
            # "24:00" у базі зберігаємо як 00:00, тобто північ
            close_time=time.fromisoformat("00:00" if item.close == "24:00" else item.close),
            price_per_kwh=money(price),
            session_fee=money(session_fee),
            idle_fee=money(idle_fee),
        )
        for item in sorted(hours, key=lambda item: item.day)
    ]


def same_hours(data: TariffIn) -> list[DayHours]:
    """Простий графік: ті самі години для всіх вибраних днів."""
    schedule = data.schedule
    return [
        DayHours(day=day, open=schedule.open, close=schedule.close) for day in set(schedule.days)
    ]


def lock_own_station(db: Session, station_id: int, user: User) -> Station:
    station = lock(db, Station, station_id)
    if not station or station.owner_id != user.id:
        raise not_found()
    return station


def replace_schedule(db: Session, station: Station, rows: list[ScheduleTariff]) -> None:
    station.schedule.clear()
    db.flush()  # спершу видаляємо старі рядки, потім додаємо нові
    station.schedule.extend(rows)


@router.get("/stations")
def my_stations(user: Owner, db: Db) -> list[OwnerStationOut]:
    # all() дочитує відповідь до кінця: SQL Server не приймає новий запит, поки читається попередній
    stations = db.scalars(
        select(Station).where(Station.owner_id == user.id).order_by(Station.id)
    ).all()
    totals = station_totals(db)
    result = []
    for station, view in zip(stations, station_views(db, stations), strict=True):
        count, revenue = totals.get(view.id, (0, 0))
        result.append(
            OwnerStationOut(
                **dict(view),
                session_count=count,
                revenue=revenue,
                settings=station_settings(station),
            )
        )
    return result


@router.post("/stations", status_code=201)
def create_station(data: StationIn, user: Owner, db: Db) -> StationOut:
    station = Station(
        owner_id=user.id,
        # Власник вводить назву один раз, тож обома мовами вона однакова
        name_uk=data.name,
        name_en=data.name,
        address_uk=data.address,
        address_en=data.address,
        latitude=Decimal(str(round(data.lat, 5))),
        longitude=Decimal(str(round(data.lng, 5))),
        city=data.city or nearest_city(data.lat, data.lng),
        connectors=[
            {"number": number, "type": item.type, "powerKw": item.power_kw}
            for number, item in enumerate(data.connectors, start=1)
        ],
        schedule=schedule_rows(same_hours(data), data.price_per_kwh),
    )
    db.add(station)
    db.flush()
    log(db, "station_created", user_id=user.id, station_id=station.id)
    db.commit()
    return station_views(db, [station])[0]


@router.put("/stations/{station_id}/tariff")
def update_tariff(station_id: int, data: TariffIn, user: Owner, db: Db) -> StationOut:
    """Лише ціна й однакові години. Повний набір налаштувань змінює запит нижче."""
    station = lock_own_station(db, station_id, user)
    old = station.schedule[0]
    rows = schedule_rows(
        same_hours(data), data.price_per_kwh, float(old.session_fee), float(old.idle_fee)
    )
    replace_schedule(db, station, rows)
    log(db, "tariff_changed", user_id=user.id, station_id=station.id)
    db.commit()
    return station_views(db, [station])[0]


@router.put("/stations/{station_id}/settings")
def update_station_settings(
    station_id: int, data: StationSettings, user: Owner, db: Db
) -> StationSettings:
    """Усі налаштування станції. Діють для наступних бронювань: у наявних ціни вже зафіксовано."""
    station = lock_own_station(db, station_id, user)
    replace_schedule(
        db, station, schedule_rows(data.hours, data.price_per_kwh, data.session_fee, data.idle_fee)
    )
    station.access_instructions = data.access_instructions
    station.gate_code = data.gate_code
    station.booking_mode = data.booking_mode
    station.power_limit_kw = data.power_limit_kw and round(data.power_limit_kw, 1)
    station.has_parking = data.has_parking
    station.is_gated = data.is_gated
    station.is_guarded = data.is_guarded
    log(db, "station_settings_changed", user_id=user.id, station_id=station.id)
    db.commit()
    return station_settings(station)


# ---------- Запити водіїв (ручне підтвердження) ----------


@router.get("/requests")
def booking_requests(user: Owner, db: Db) -> list[RequestOut]:
    bookings = db.scalars(
        select(Booking)
        .join(Booking.station)
        .where(
            Station.owner_id == user.id,
            Booking.status == "requested",
            Booking.hold_expires_at > clock.now(),
        )
        .options(contains_eager(Booking.station), joinedload(Booking.user))
        .order_by(Booking.start_time)
    ).all()
    return [
        RequestOut(
            **place(booking.station, booking.connector_number),
            id=booking.id,
            driver_name=booking.user.name,
            car=f"{booking.user.car_brand} {booking.user.car_model}".strip(),
            start=booking.start_time,
            end=booking.end_time,
            expires_at=booking.hold_expires_at,
        )
        for booking in bookings
    ]


def answer_request(db: Session, booking_id: int, user: User, approve: bool) -> None:
    booking = db.get(Booking, booking_id)
    if not booking or booking.station.owner_id != user.id:
        raise not_found()
    lock(db, Station, booking.station_id)
    booking = lock(db, Booking, booking_id)
    # Поки власник думав, водій міг скасувати, а час на відповідь — минути
    if booking.status != "requested" or booking.hold_expires_at <= clock.now():
        raise booking_inactive()
    booking.status = "confirmed" if approve else "cancelled"
    booking.hold_expires_at = None
    notify(db, booking.user, "requestApproved" if approve else "requestRejected", booking)
    log(
        db,
        "request_approved" if approve else "request_rejected",
        booking_id=booking.id,
        user_id=user.id,
        station_id=booking.station_id,
    )
    db.commit()


@router.post("/requests/{booking_id}/approve")
def approve_request(booking_id: int, user: Owner, db: Db) -> list[RequestOut]:
    answer_request(db, booking_id, user, approve=True)
    return booking_requests(user, db)


@router.post("/requests/{booking_id}/reject")
def reject_request(booking_id: int, user: Owner, db: Db) -> list[RequestOut]:
    answer_request(db, booking_id, user, approve=False)
    return booking_requests(user, db)


def count_earnings(db: Session, user: User) -> EarningsOut:
    sums = dict(
        db.execute(
            select(Transaction.type, func.sum(Transaction.amount))
            .where(Transaction.user_id == user.id)
            .group_by(Transaction.type)
        ).all()
    )
    income = sums.get("owner_income", Decimal(0))
    fee = sums.get("service_fee", Decimal(0))
    payouts = db.scalars(
        select(Transaction)
        .where(Transaction.user_id == user.id, Transaction.type == "payout")
        .order_by(Transaction.created_at.desc(), Transaction.id.desc())
    )
    return EarningsOut(
        revenue=income + fee,
        fee=fee,
        balance=income - sums.get("payout", Decimal(0)),
        payouts=[
            PayoutOut(
                id=item.id,
                amount=item.amount,
                created_at=item.created_at,
                status="paid" if item.status == "completed" else "processing",
            )
            for item in payouts
        ],
    )


@router.get("/earnings")
def earnings(user: Owner, db: Db) -> EarningsOut:
    return count_earnings(db, user)


@router.post("/payouts", status_code=201)
def request_payout(user: Owner, db: Db) -> EarningsOut:
    """Замовляє виплату всього доступного залишку."""
    lock(db, User, user.id)  # подвійне натискання не виведе гроші двічі
    balance = Decimal(str(count_earnings(db, user).balance))
    if balance <= 0:
        raise AppError(409, "nothingToPay", "Немає коштів для виплати")
    db.add(Transaction(user_id=user.id, type="payout", status="processing", amount=balance))
    log(db, "payout_requested", user_id=user.id)
    db.commit()
    return count_earnings(db, user)
