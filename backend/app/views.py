"""Перетворює записи бази на відповіді для сайту."""

from collections.abc import Iterable
from datetime import datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import clock
from .charging import read_now
from .config import EARLY_START_MINUTES
from .models import Booking, ChargingSession, Station
from .rules import connector_statuses
from .schemas import (
    Access,
    BookingOut,
    ConnectorOut,
    DayHours,
    LocalText,
    PlaceConnector,
    PlaceStation,
    Schedule,
    SessionOut,
    StationFilters,
    StationOut,
    StationSettings,
)


def station_name(station: Station) -> LocalText:
    return LocalText(uk=station.name_uk, en=station.name_en)


def station_address(station: Station) -> LocalText:
    return LocalText(uk=station.address_uk, en=station.address_en)


def time_text(value: time) -> str:
    return value.strftime("%H:%M")


def station_hours(station: Station) -> list[DayHours]:
    """Години кожного робочого дня. Північ наприкінці доби показуємо як 24:00."""
    return [
        DayHours(
            day=row.weekday,
            open=time_text(row.open_time),
            close="24:00" if row.close_minute == 24 * 60 else time_text(row.close_time),
        )
        for row in station.schedule
    ]


def amenities(station: Station) -> StationFilters:
    return StationFilters(
        parking=station.has_parking,
        gated=station.is_gated,
        guarded=station.is_guarded,
        always_open=len(station.schedule) == 7
        and all(row.open_minute == 0 and row.close_minute == 24 * 60 for row in station.schedule),
    )


def station_settings(station: Station) -> StationSettings:
    """Налаштування для власника. Іншим не віддавати: тут код шлагбаума."""
    tariff = station.schedule[0]
    return StationSettings(
        price_per_kwh=tariff.price_per_kwh,
        session_fee=tariff.session_fee,
        idle_fee=tariff.idle_fee,
        hours=station_hours(station),
        access_instructions=station.access_instructions,
        gate_code=station.gate_code,
        booking_mode=station.booking_mode,
        power_limit_kw=station.power_limit_kw,
        has_parking=station.has_parking,
        is_gated=station.is_gated,
        is_guarded=station.is_guarded,
    )


def station_views(db: Session, stations: Iterable[Station]) -> list[StationOut]:
    stations = list(stations)
    now = clock.now()
    statuses = connector_statuses(db, stations, now)
    today = clock.weekday(clock.to_local(now).date())
    result = []
    for station in stations:
        tariff = station.day(today) or station.schedule[0]
        hours = station_hours(station)
        view = StationOut(
            id=station.id,
            owner_id=station.owner_id,
            name=station_name(station),
            address=station_address(station),
            city=station.city,
            lat=station.latitude,
            lng=station.longitude,
            price_per_kwh=tariff.price_per_kwh,
            session_fee=tariff.session_fee,
            idle_fee=tariff.idle_fee,
            schedule=Schedule(
                days=[item.day for item in hours], open=hours[0].open, close=hours[0].close
            ),
            hours=hours,
            amenities=amenities(station),
            booking_mode=station.booking_mode,
            connectors=[
                ConnectorOut(
                    id=item["number"],
                    type=item["type"],
                    power_kw=station.power(item),
                    status=statuses[station.id, item["number"]],
                )
                for item in station.connectors
            ],
        )
        result.append(view)
    return result


def station_totals(db: Session) -> dict[int, tuple[int, Decimal]]:
    """Для кожної станції: кількість завершених зарядок і скільки за них заплатили."""
    rows = db.execute(
        select(Booking.station_id, func.count(), func.sum(ChargingSession.total_cost))
        .join(ChargingSession)
        .where(ChargingSession.status == "completed")
        .group_by(Booking.station_id)
    )
    return {station_id: (count, total) for station_id, count, total in rows}


def place(station: Station, connector_number: int) -> dict:
    connector = station.connector(connector_number)
    return {
        "station": PlaceStation(
            id=station.id,
            name=station_name(station),
            address=station_address(station),
            lat=station.latitude,
            lng=station.longitude,
        ),
        "connector": PlaceConnector(
            id=connector_number, type=connector["type"], power_kw=connector["powerKw"]
        ),
    }


def booking_view(booking: Booking) -> BookingOut:
    station = booking.station
    waiting = booking.status in ("pending", "requested")
    return BookingOut(
        **place(booking.station, booking.connector_number),
        id=booking.id,
        start=booking.start_time,
        end=booking.end_time,
        status=booking.status,
        expires_at=booking.hold_expires_at if waiting else None,
        can_start_from=booking.start_time - timedelta(minutes=EARLY_START_MINUTES),
        price_per_kwh=booking.price_per_kwh,
        session_fee=booking.session_fee,
        idle_fee=booking.idle_fee,
        session_id=booking.session.id if booking.session else None,
        # Код шлагбаума бачить лише водій, чиє бронювання підтверджено й ще діє
        access=Access(instructions=station.access_instructions, gate_code=station.gate_code)
        if booking.status == "confirmed"
        else None,
    )


def session_view(session: ChargingSession, now: datetime) -> SessionOut:
    booking = session.booking
    active = session.status == "active"
    reading = read_now(session, now) if active else None
    return SessionOut(
        **place(booking.station, booking.connector_number),
        id=session.id,
        booking_id=booking.id,
        started_at=session.started_at,
        active=active,
        percent=reading.percent if reading else session.end_percent,
        power_kw=reading.power_kw if reading else 0,
        energy_kwh=reading.energy_kwh if reading else session.energy_kwh,
        minutes=reading.minutes if reading else session.duration_minutes,
        price_per_kwh=session.price_per_kwh,
        session_fee=session.session_fee,
        idle_fee=booking.idle_fee,
        idle_minutes=reading.idle_minutes if reading else session.idle_minutes,
        idle_cost=reading.idle_cost if reading else session.idle_cost,
        cost=reading.cost if reading else session.total_cost,
        paid=session.paid,
        payment_method=session.payment_method,
    )
