"""Форма даних, якими обмінюються сайт і сервер.

У Python пишемо price_per_kwh, а в JSON поле називатиметься pricePerKwh,
бо так прийнято в JavaScript. Перетворює to_camel.
"""

from datetime import UTC, date, datetime
from typing import Annotated, Literal, Self

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)
from pydantic.alias_generators import to_camel

from .cities import City

Role = Literal["driver", "owner", "admin"]
ConnectorType = Literal["Type 1", "Type 2", "CCS2", "CHAdeMO", "GB/T"]
BookingStatus = Literal["pending", "requested", "confirmed", "completed", "no_show", "cancelled"]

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
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]
TimeText = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$|^24:00$")]


class Schema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class LocalText(Schema):
    uk: str
    en: str


# ---------- Користувачі ----------


class LoginIn(Schema):
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=255)]
    password: str = Field(max_length=200)


class RegisterIn(Schema):
    name: Name
    email: Email
    password: str = Field(min_length=8, max_length=72)
    role: Role


class PartialSchema(Schema):
    """Форма, у якій можна надіслати лише частину полів: решта не зміниться."""

    # Поля, яким можна явно присвоїти null («не вказано»)
    _nullable: set[str] = set()

    @model_validator(mode="after")
    def no_extra_nulls(self) -> Self:
        for name in self.model_fields_set - self._nullable:
            if getattr(self, name) is None:
                raise ValueError(f"{name} не може бути порожнім")
        return self


class ProfileIn(PartialSchema):
    _nullable = {"connector_type", "max_power_kw"}

    name: Name
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)] = ""
    battery_kwh: float = Field(ge=10, le=250)
    car_brand: ShortText | None = None
    car_model: ShortText | None = None
    connector_type: ConnectorType | None = None
    max_power_kw: float | None = Field(default=None, ge=1, le=400)


NotificationCode = Literal[
    # водієві
    "charge80", "charge100", "interrupted", "tenMinutes", "requestApproved", "requestRejected",
    # власникові
    "newRequest", "carConnected", "chargingFinished", "fundsCredited",
]  # fmt: skip


class NotificationSettings(Schema):
    push: bool = True
    sms: bool = False
    muted: list[NotificationCode] = Field(default=[], max_length=10)  # про що не повідомляти


class StationFilters(Schema):
    """Зручності станції. Такі самі прапорці має і фільтр на карті."""

    parking: bool = False
    gated: bool = False
    guarded: bool = False
    always_open: bool = False


class Card(Schema):
    id: int
    brand: Literal["Visa", "Mastercard"]
    last4: str


class PaymentSettings(Schema):
    auto_pay: bool = True
    source: str = "balance"  # "balance" або номер картки зі списку
    cards: list[Card] = []


class SettingsIn(PartialSchema):
    _nullable = {"connector_type", "max_power_kw"}

    language: Literal["uk", "en", "pl", "de", "fr", "es", "zh", "ar"] | None = None
    theme: Literal["light", "dark", "auto"] | None = None
    route_app: Literal["google", "waze", "apple"] | None = None
    city: City | None = None
    notifications: NotificationSettings | None = None
    default_filters: StationFilters | None = None
    connector_type: ConnectorType | None = None
    max_power_kw: float | None = Field(default=None, ge=1, le=400)


class PasswordIn(Schema):
    current: str = Field(max_length=200)
    new: str = Field(min_length=8, max_length=72)


class PhoneCodeOut(Schema):
    code: str  # справжній сайт надіслав би його в SMS, а не у відповіді


class PhoneCodeIn(Schema):
    code: str = Field(max_length=10)


class CardIn(Schema):
    """Повного номера картки тут немає навмисно: сервер його не приймає."""

    brand: Literal["Visa", "Mastercard"]
    last4: str = Field(pattern=r"^[0-9]{4}$")


class TopUpIn(Schema):
    amount: float = Field(ge=10, le=10000)
    card_id: int


class AutoPayIn(Schema):
    auto_pay: bool
    source: str = Field(max_length=10)


class UserOut(Schema):
    id: int
    name: str
    email: str
    phone: str
    phone_verified: bool
    role: Role
    avatar_url: str | None
    battery_kwh: float
    car_brand: str
    car_model: str
    connector_type: ConnectorType | None
    max_power_kw: float | None
    language: str | None
    theme: str | None
    route_app: str
    city: str
    notifications: NotificationSettings
    default_filters: StationFilters
    balance: float
    payment: PaymentSettings


class NotificationOut(Schema):
    id: int
    code: NotificationCode
    channels: list[Literal["push", "sms"]]
    station: LocalText | None
    booking_id: int | None
    amount: float | None
    created_at: UtcTime


class TokenOut(Schema):
    token: str
    user: UserOut


# ---------- Станції ----------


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


class DayHours(Schema):
    """Години одного дня тижня."""

    day: int = Field(ge=0, le=6)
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
    city: City | None = None  # не вказали — візьмемо найближче до точки
    connectors: list[ConnectorIn] = Field(min_length=1, max_length=50)


class StationSettings(Schema):
    """Усе, що власник налаштовує для своєї станції. Має збігатися з полями таблиці."""

    price_per_kwh: float = Field(ge=0.01, le=100)
    session_fee: float = Field(ge=0, le=1000)
    idle_fee: float = Field(ge=0, le=100)
    hours: list[DayHours] = Field(min_length=1, max_length=7)
    access_instructions: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
    gate_code: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]
    booking_mode: Literal["instant", "manual"]
    power_limit_kw: float | None = Field(ge=1, le=400)
    has_parking: bool
    is_gated: bool
    is_guarded: bool


class StationOut(Schema):
    id: int
    owner_id: int
    name: LocalText
    address: LocalText
    city: City
    lat: float
    lng: float
    price_per_kwh: float
    session_fee: float
    idle_fee: float
    schedule: Schedule  # спрощено: години першого робочого дня
    hours: list[DayHours]
    amenities: StationFilters
    booking_mode: Literal["instant", "manual"]
    connectors: list[ConnectorOut]


class StationTotalsOut(StationOut):
    session_count: int
    revenue: float


class OwnerStationOut(StationTotalsOut):
    settings: StationSettings


class AdminStationOut(StationTotalsOut):
    owner_name: str


class PublicStats(Schema):
    """Числа для головної сторінки."""

    stations: int
    cities: int
    sessions: int  # скільки зарядок уже завершено


class SlotOut(Schema):
    start: UtcTime
    end: UtcTime
    free: bool


# ---------- Бронювання й зарядка ----------


class PlaceStation(Schema):
    id: int
    name: LocalText
    address: LocalText
    lat: float
    lng: float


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


class Access(Schema):
    """Як заїхати на станцію."""

    instructions: str
    gate_code: str


class BookingOut(Place):
    id: int
    start: UtcTime
    end: UtcTime
    status: BookingStatus
    expires_at: UtcTime | None
    can_start_from: UtcTime
    price_per_kwh: float
    session_fee: float
    idle_fee: float
    session_id: int | None
    access: Access | None  # лише коли бронювання підтверджено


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
    session_fee: float
    idle_fee: float
    idle_minutes: int
    idle_cost: float
    cost: float
    paid: bool
    payment_method: str | None


# ---------- Кабінети ----------


class RequestOut(Place):
    """Запит водія, на який має відповісти власник."""

    id: int
    driver_name: str
    car: str
    start: UtcTime
    end: UtcTime
    expires_at: UtcTime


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
