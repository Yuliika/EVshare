"""Кабінет власника: станції, тариф, виплати."""

from datetime import time
from decimal import Decimal

from fastapi import APIRouter
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import Db, lock
from ..errors import AppError, not_found
from ..models import ScheduleTariff, Station, Transaction, User
from ..rules import log
from ..schemas import EarningsOut, OwnerStationOut, PayoutOut, StationIn, StationOut, TariffIn
from ..security import Owner
from ..views import station_totals, station_views

router = APIRouter(prefix="/owner", tags=["Кабінет власника"])


def schedule_rows(data: TariffIn) -> list[ScheduleTariff]:
    """Графік із форми → по одному рядку на кожен робочий день."""
    schedule = data.schedule
    # "24:00" у базі зберігаємо як 00:00, тобто північ
    close = "00:00" if schedule.close == "24:00" else schedule.close
    if not schedule.days or schedule.open == "24:00" or schedule.close <= schedule.open:
        raise AppError(422, "badSchedule", "Неправильний графік роботи")
    return [
        ScheduleTariff(
            weekday=day,
            open_time=time.fromisoformat(schedule.open),
            close_time=time.fromisoformat(close),
            price_per_kwh=Decimal(str(round(data.price_per_kwh, 2))),
        )
        for day in sorted(set(schedule.days))
    ]


@router.get("/stations")
def my_stations(user: Owner, db: Db) -> list[OwnerStationOut]:
    # all() дочитує відповідь до кінця: SQL Server не приймає новий запит, поки читається попередній
    stations = db.scalars(
        select(Station).where(Station.owner_id == user.id).order_by(Station.id)
    ).all()
    totals = station_totals(db)
    result = []
    for view in station_views(db, stations):
        count, revenue = totals.get(view.id, (0, 0))
        result.append(OwnerStationOut(**dict(view), session_count=count, revenue=revenue))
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
        connectors=[
            {"number": number, "type": item.type, "powerKw": item.power_kw}
            for number, item in enumerate(data.connectors, start=1)
        ],
        schedule=schedule_rows(data),
    )
    db.add(station)
    db.flush()
    log(db, "station_created", user_id=user.id, station_id=station.id)
    db.commit()
    return station_views(db, [station])[0]


@router.put("/stations/{station_id}/tariff")
def update_tariff(station_id: int, data: TariffIn, user: Owner, db: Db) -> StationOut:
    """Новий тариф діє для наступних бронювань: у наявних ціна вже зафіксована."""
    station = lock(db, Station, station_id)
    if not station or station.owner_id != user.id:
        raise not_found()
    rows = schedule_rows(data)
    station.schedule.clear()
    db.flush()  # спершу видаляємо старі рядки, потім додаємо нові
    station.schedule.extend(rows)
    log(db, "tariff_changed", user_id=user.id, station_id=station.id)
    db.commit()
    return station_views(db, [station])[0]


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
