"""Станції та їхні слоти. Доступно всім, навіть без входу."""

from datetime import date as Date
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from .. import clock
from ..database import Db
from ..errors import not_found
from ..models import Station
from ..rules import build_slots
from ..schemas import ConnectorType, SlotOut, StationOut
from ..views import station_views

router = APIRouter(prefix="/stations", tags=["Станції"])


@router.get("")
def list_stations(
    db: Db,
    connector_type: Annotated[ConnectorType | None, Query(alias="connectorType")] = None,
    min_power: Annotated[float, Query(alias="minPower", ge=0)] = 0,
    max_price: Annotated[float | None, Query(alias="maxPrice", gt=0)] = None,
    free_only: Annotated[bool, Query(alias="freeOnly")] = False,
) -> list[StationOut]:
    """Усі станції або лише ті, що відповідають фільтрам."""
    stations = station_views(db, db.scalars(select(Station).order_by(Station.id)))
    return [
        station
        for station in stations
        if (max_price is None or station.price_per_kwh <= max_price)
        # Усі умови має виконувати один і той самий конектор
        and any(
            (connector_type is None or connector.type == connector_type)
            and connector.power_kw >= min_power
            and (not free_only or connector.status == "free")
            for connector in station.connectors
        )
    ]


@router.get("/{station_id}")
def get_station(station_id: int, db: Db) -> StationOut:
    station = db.get(Station, station_id)
    if not station:
        raise not_found()
    return station_views(db, [station])[0]


@router.get("/{station_id}/slots")
def get_slots(
    station_id: int, connector_id: Annotated[int, Query(alias="connectorId")], date: Date, db: Db
) -> list[SlotOut]:
    station = db.get(Station, station_id)
    if not station or not station.connector(connector_id):
        raise not_found()
    slots = build_slots(db, station, connector_id, date, clock.now())
    return [SlotOut(start=start, end=end, free=free) for start, end, free in slots]
