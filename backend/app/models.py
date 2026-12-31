"""Таблиці бази у вигляді класів Python. Мають збігатися з database/schema.sql."""

from datetime import datetime, time
from decimal import Decimal

from sqlalchemy import JSON, Enum, ForeignKey, Index, Numeric, String, Unicode, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from . import clock
from .database import Base

# Unicode — це NVARCHAR у базі (текст українською), а String — VARCHAR (службові слова)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(60))
    email: Mapped[str] = mapped_column(Unicode(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(Enum("driver", "owner", "admin"))
    phone: Mapped[str] = mapped_column(Unicode(20), default="")
    battery_kwh: Mapped[Decimal] = mapped_column(Numeric(5, 1), default=Decimal(60))
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())

    avatar: Mapped[str | None] = mapped_column(String(50))  # назва файлу в папці uploads
    phone_verified: Mapped[bool] = mapped_column(default=False)
    phone_code: Mapped[str | None] = mapped_column(String(6))
    phone_code_expires_at: Mapped[datetime | None]
    # Авто
    car_brand: Mapped[str] = mapped_column(Unicode(40), default="")
    car_model: Mapped[str] = mapped_column(Unicode(40), default="")
    connector_type: Mapped[str | None] = mapped_column(String(10))
    max_power_kw: Mapped[Decimal | None] = mapped_column(Numeric(5, 1))
    # Налаштування. Що лежить у полях JSON, описано у schemas.py
    language: Mapped[str | None] = mapped_column(String(5))
    theme: Mapped[str | None] = mapped_column(String(10))
    route_app: Mapped[str] = mapped_column(String(10), default="google")
    city: Mapped[str] = mapped_column(String(20), default="lviv")
    notifications: Mapped[dict] = mapped_column(JSON, default=dict)
    default_filters: Mapped[dict] = mapped_column(JSON, default=dict)
    # Гроші водія
    balance: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal(0))
    payment: Mapped[dict] = mapped_column(JSON, default=dict)

    @property
    def avatar_url(self) -> str | None:
        return f"/uploads/{self.avatar}" if self.avatar else None


class Station(Base):
    __tablename__ = "charging_stations"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    name_uk: Mapped[str] = mapped_column(Unicode(60))
    name_en: Mapped[str] = mapped_column(Unicode(60))
    address_uk: Mapped[str] = mapped_column(Unicode(120))
    address_en: Mapped[str] = mapped_column(Unicode(120))
    latitude: Mapped[Decimal] = mapped_column(Numeric(8, 5))
    longitude: Mapped[Decimal] = mapped_column(Numeric(8, 5))
    city: Mapped[str] = mapped_column(String(20), default="lviv")  # код зі списку в cities.py
    # Список виду [{"number": 1, "type": "CCS2", "powerKw": 120}]
    connectors: Mapped[list[dict]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
    has_parking: Mapped[bool] = mapped_column(default=False)
    is_gated: Mapped[bool] = mapped_column(default=False)
    is_guarded: Mapped[bool] = mapped_column(default=False)
    # Як заїхати й код шлагбаума: віддаємо лише власникові та водієві з бронюванням
    access_instructions: Mapped[str] = mapped_column(Unicode(500), default="")
    gate_code: Mapped[str] = mapped_column(Unicode(20), default="")
    booking_mode: Mapped[str] = mapped_column(Enum("instant", "manual"), default="instant")
    power_limit_kw: Mapped[Decimal | None] = mapped_column(Numeric(5, 1))

    owner: Mapped[User] = relationship()
    # selectin: графіки всіх станцій завантажуються одним запитом
    schedule: Mapped[list["ScheduleTariff"]] = relationship(
        lazy="selectin", cascade="all, delete-orphan", order_by="ScheduleTariff.weekday"
    )

    def connector(self, number: int) -> dict | None:
        return next((item for item in self.connectors if item["number"] == number), None)

    def power(self, connector: dict) -> float:
        """Потужність конектора з урахуванням ліміту власника."""
        return min(connector["powerKw"], float(self.power_limit_kw or 1000))

    def day(self, weekday: int) -> "ScheduleTariff | None":
        """Графік і ціна на день тижня. None — станція зачинена."""
        return next((row for row in self.schedule if row.weekday == weekday), None)


class ScheduleTariff(Base):
    __tablename__ = "station_schedules_tariffs"
    __table_args__ = (UniqueConstraint("station_id", "weekday"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    station_id: Mapped[int] = mapped_column(ForeignKey("charging_stations.id"))
    weekday: Mapped[int]
    open_time: Mapped[time]
    close_time: Mapped[time]  # 00:00 означає північ, кінець доби
    price_per_kwh: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    session_fee: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal(0))
    idle_fee: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal(0))

    @property
    def open_minute(self) -> int:
        return self.open_time.hour * 60 + self.open_time.minute

    @property
    def close_minute(self) -> int:
        return self.close_time.hour * 60 + self.close_time.minute or 24 * 60


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    station_id: Mapped[int] = mapped_column(ForeignKey("charging_stations.id"))
    connector_number: Mapped[int]
    start_time: Mapped[datetime]
    end_time: Mapped[datetime]
    status: Mapped[str] = mapped_column(
        Enum("pending", "requested", "confirmed", "completed", "no_show", "cancelled"), default="pending"
    )
    hold_expires_at: Mapped[datetime | None]
    price_per_kwh: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
    session_fee: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal(0))
    idle_fee: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal(0))

    user: Mapped[User] = relationship()
    station: Mapped[Station] = relationship()
    session: Mapped["ChargingSession | None"] = relationship(back_populates="booking")


class ChargingSession(Base):
    __tablename__ = "charging_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id"), unique=True)
    status: Mapped[str] = mapped_column(Enum("active", "completed"), default="active")
    started_at: Mapped[datetime]
    ended_at: Mapped[datetime | None]
    battery_kwh: Mapped[Decimal] = mapped_column(Numeric(5, 1))
    start_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    end_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    energy_kwh: Mapped[Decimal] = mapped_column(Numeric(8, 2), default=Decimal(0))
    duration_minutes: Mapped[int] = mapped_column(default=0)
    price_per_kwh: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    total_cost: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal(0))
    max_power_kw: Mapped[Decimal | None] = mapped_column(Numeric(5, 1))
    session_fee: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal(0))
    idle_minutes: Mapped[int] = mapped_column(default=0)
    idle_cost: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal(0))
    paid: Mapped[bool] = mapped_column(default=False)
    payment_method: Mapped[str | None] = mapped_column(String(20))

    booking: Mapped[Booking] = relationship(back_populates="session")


class MeterValue(Base):
    __tablename__ = "meter_values"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("charging_sessions.id"))
    recorded_at: Mapped[datetime]
    energy_kwh: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    power_kw: Mapped[Decimal] = mapped_column(Numeric(6, 1))
    battery_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2))


class Transaction(Base):
    __tablename__ = "financial_transactions"
    # Умова потрібна, бо SQL Server вважає два NULL однаковими, а у виплат session_id порожній
    __table_args__ = (
        Index(
            "uq_transactions_session",
            "session_id",
            "type",
            unique=True,
            mssql_where=text("session_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    session_id: Mapped[int | None] = mapped_column(ForeignKey("charging_sessions.id"))
    type: Mapped[str] = mapped_column(
        Enum("payment", "owner_income", "service_fee", "payout", "topup")
    )
    status: Mapped[str] = mapped_column(Enum("processing", "completed"), default="completed")
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())


class EventLog(Base):
    __tablename__ = "event_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_type: Mapped[str] = mapped_column(String(40))
    code: Mapped[str | None] = mapped_column(String(40))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    station_id: Mapped[int | None] = mapped_column(ForeignKey("charging_stations.id"))
    connector_number: Mapped[int | None]
    booking_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id"))
    created_at: Mapped[datetime] = mapped_column(default=lambda: clock.now())
    resolved_at: Mapped[datetime | None]
    channels: Mapped[str | None] = mapped_column(String(10))  # лише для сповіщень
    amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))

    station: Mapped[Station | None] = relationship()
