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
    BookingOut,
    ConnectorOut,
    LocalText,
    PlaceConnector,
    PlaceStation,
    Schedule,
    SessionOut,
    StationOut,
)


def station_name(station: Station) -> LocalText:
    return LocalText(uk=station.name_uk, en=station.name_en)


def station_address(station: Station) -> LocalText:
    return LocalText(uk=station.address_uk, en=station.address_en)


def time_text(value: time) -> str:
    return value.strftime("%H:%M")


def station_schedule(station: Station) -> Schedule:
    """Години на сайті однакові для всіх робочих днів, тому беремо їх із першого рядка."""
    first = station.schedule[0]
    close = time_text(first.close_time)
    return Schedule(
        days=[row.weekday for row in station.schedule],
        open=time_text(first.open_time),
        close="24:00" if close == "00:00" else close,
    )


def station_views(db: Session, stations: Iterable[Station]) -> list[StationOut]:
    stations = list(stations)
    now = clock.now()
    statuses = connector_statuses(db, stations, now)
    today = clock.weekday(clock.to_local(now).date())
    return [
        StationOut(
            id=station.id,
            owner_id=station.owner_id,
            name=station_name(station),
            address=station_address(station),
            lat=station.latitude,
            lng=station.longitude,
            price_per_kwh=(station.day(today) or station.schedule[0]).price_per_kwh,
            schedule=station_schedule(station),
            connectors=[
                ConnectorOut(
                    id=item["number"],
                    type=item["type"],
                    power_kw=item["powerKw"],
                    status=statuses[station.id, item["number"]],
                )
                for item in station.connectors
            ],
        )
        for station in stations
    ]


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
        "station": PlaceStation(id=station.id, name=station_name(station), address=station_address(station)),
        "connector": PlaceConnector(
            id=connector_number, type=connector["type"], power_kw=connector["powerKw"]
        ),
    }


def booking_view(booking: Booking) -> BookingOut:
    return BookingOut(
        **place(booking.station, booking.connector_number),
        id=booking.id,
        start=booking.start_time,
        end=booking.end_time,
        status=booking.status,
        expires_at=booking.hold_expires_at if booking.status == "pending" else None,
        can_start_from=booking.start_time - timedelta(minutes=EARLY_START_MINUTES),
        price_per_kwh=booking.price_per_kwh,
        session_id=booking.session.id if booking.session else None,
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
        cost=reading.cost if reading else session.total_cost,
    )
