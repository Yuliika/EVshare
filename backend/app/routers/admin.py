"""Панель адміністратора: станції, аварії, числа для графіків."""

from datetime import timedelta

from fastapi import APIRouter
from sqlalchemy import case, func, select
from sqlalchemy.orm import joinedload

from .. import clock
from ..database import Db, lock
from ..errors import not_found
from ..models import ChargingSession, EventLog, Station, User
from ..rules import log
from ..schemas import AdminStationOut, DayStat, IncidentOut, StatsOut
from ..security import Admin
from ..views import place, station_totals, station_views

router = APIRouter(prefix="/admin", tags=["Адміністратор"])
STATS_DAYS = 14


def incident_view(event: EventLog) -> IncidentOut:
    return IncidentOut(
        **place(event.station, event.connector_number),
        id=event.id,
        code=event.code,
        opened_at=event.created_at,
        resolved_at=event.resolved_at,
    )


@router.get("/stations")
def all_stations(user: Admin, db: Db) -> list[AdminStationOut]:
    stations = db.scalars(
        select(Station).options(joinedload(Station.owner)).order_by(Station.id)
    ).all()
    owners = {station.id: station.owner.name for station in stations}
    totals = station_totals(db)
    result = []
    for view in station_views(db, stations):
        count, revenue = totals.get(view.id, (0, 0))
        result.append(
            AdminStationOut(
                **dict(view), session_count=count, revenue=revenue, owner_name=owners[view.id]
            )
        )
    return result


@router.get("/incidents")
def incidents(user: Admin, db: Db) -> list[IncidentOut]:
    events = db.scalars(
        select(EventLog)
        .where(EventLog.event_type == "incident")
        .options(joinedload(EventLog.station))
        # Спочатку неусунені, потім нові
        .order_by(case((EventLog.resolved_at.is_(None), 0), else_=1), EventLog.created_at.desc())
    )
    return [incident_view(event) for event in events]


@router.post("/incidents/{incident_id}/resolve")
def resolve_incident(incident_id: int, user: Admin, db: Db) -> IncidentOut:
    """Позначає аварію усуненою: конектор знову працює."""
    event = lock(db, EventLog, incident_id)
    if not event or event.event_type != "incident":
        raise not_found()
    if not event.resolved_at:
        event.resolved_at = clock.now()
        log(
            db,
            "incident_resolved",
            user_id=user.id,
            station_id=event.station_id,
            connector_number=event.connector_number,
        )
        db.commit()
    return incident_view(event)


@router.get("/stats")
def stats(user: Admin, db: Db) -> StatsOut:
    """Енергія та дохід за останні 14 днів."""
    now = clock.now()
    today = clock.to_local(now).date()
    # Порожні дні теж потрібні, щоб на графіку не було пропусків
    dates = [today - timedelta(days=STATS_DAYS - 1 - index) for index in range(STATS_DAYS)]
    totals = {day: [0, 0, 0] for day in dates}

    rows = db.execute(
        select(ChargingSession.started_at, ChargingSession.energy_kwh, ChargingSession.total_cost).where(
            ChargingSession.status == "completed",
            ChargingSession.started_at >= now - timedelta(days=STATS_DAYS + 1),
        )
    )
    for started_at, energy, cost in rows:
        total = totals.get(clock.to_local(started_at).date())
        if total:
            total[0] += energy
            total[1] += cost
            total[2] += 1

    return StatsOut(
        user_count=db.scalar(select(func.count()).select_from(User)),
        days=[
            DayStat(date=day, energy_kwh=energy, revenue=revenue, sessions=count)
            for day, (energy, revenue, count) in totals.items()
        ],
    )
