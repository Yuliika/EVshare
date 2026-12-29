"""Форма даних, якими обмінюються сайт і сервер.

У Python пишемо price_per_kwh, а в JSON поле називатиметься pricePerKwh,
бо так прийнято в JavaScript. Перетворює to_camel.
"""

from datetime import UTC, date, datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints
from pydantic.alias_generators import to_camel

Role = Literal["driver", "owner", "admin"]
ConnectorType = Literal["CCS2", "Type 2", "CHAdeMO"]
BookingStatus = Literal["pending", "confirmed", "completed", "no_show", "cancelled"]

# Час з бази → рядок "2027-01-15T10:30:00.000Z"
UtcTime = Annotated[
    datetime,
    PlainSerializer(
        lambda value: value.replace(tzinfo=UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    ),
]
# Рядок без зайвих пробілів, не порожній
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
    ),
]
TimeText = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$|^24:00$")]


class Schema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# ---------- Користувачі ----------


class LoginIn(Schema):
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=255)]
    password: str = Field(max_length=200)


class RegisterIn(Schema):
    name: Name
    email: Email
    password: str = Field(min_length=8, max_length=72)
    role: Role


class ProfileIn(Schema):
    name: Name
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)] = ""
    battery_kwh: float = Field(ge=10, le=250)


class UserOut(Schema):
    id: int
    name: str
    email: str
    phone: str
    role: Role
    battery_kwh: float


class TokenOut(Schema):
    token: str
    user: UserOut


# ---------- Станції ----------


class LocalText(Schema):
    uk: str
    en: str


class ConnectorIn(Schema):
    type: ConnectorType
    power_kw: float = Field(gt=0, le=400)


class ConnectorOut(Schema):
    id: int  # номер конектора на станції
    type: ConnectorType
    power_kw: float
    status: Literal["free", "charging", "reserved", "fault", "closed"]


class Schedule(Schema):
    days: list[Annotated[int, Field(ge=0, le=6)]]
    open: TimeText
    close: TimeText


class TariffIn(Schema):
    price_per_kwh: float = Field(ge=0.01, le=100)
    schedule: Schedule


class StationIn(TariffIn):
    name: Name
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    connectors: list[ConnectorIn] = Field(min_length=1, max_length=50)


class StationOut(Schema):
    id: int
    owner_id: int
    name: LocalText
    address: LocalText
    lat: float
    lng: float
    price_per_kwh: float
    schedule: Schedule
    connectors: list[ConnectorOut]


class OwnerStationOut(StationOut):
    session_count: int
    revenue: float


class AdminStationOut(OwnerStationOut):
    owner_name: str


class SlotOut(Schema):
    start: UtcTime
    end: UtcTime
    free: bool


# ---------- Бронювання й зарядка ----------


class PlaceStation(Schema):
    id: int
    name: LocalText
    address: LocalText


class PlaceConnector(Schema):
    id: int
    type: ConnectorType
    power_kw: float


class Place(Schema):
    station: PlaceStation
    connector: PlaceConnector


class BookingIn(Schema):
    station_id: int
    connector_id: int
    start: AwareDatetime  # час обов'язково з поясом, наприклад із «Z» наприкінці


class BookingOut(Place):
    id: int
    start: UtcTime
    end: UtcTime
    status: BookingStatus
    expires_at: UtcTime | None
    can_start_from: UtcTime
    price_per_kwh: float
    session_id: int | None


class SessionIn(Schema):
    booking_id: int


class SessionOut(Place):
    id: int
    booking_id: int
    started_at: UtcTime
    active: bool
    percent: float
    power_kw: float
    energy_kwh: float
    minutes: int
    price_per_kwh: float
    cost: float


# ---------- Кабінети ----------


class PayoutOut(Schema):
    id: int
    amount: float
    created_at: UtcTime
    status: Literal["processing", "paid"]


class EarningsOut(Schema):
    revenue: float
    fee: float
    balance: float
    payouts: list[PayoutOut]


class IncidentOut(Place):
    id: int
    code: str
    opened_at: UtcTime
    resolved_at: UtcTime | None


class DayStat(Schema):
    date: date
    energy_kwh: float
    revenue: float
    sessions: int


class StatsOut(Schema):
    user_count: int
    days: list[DayStat]
