"""Налаштування сервера. Значення беруться з файлу backend/.env."""

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    db_server: str = "localhost"
    db_name: str = "evshare_db"
    db_driver: str = "ODBC Driver 18 for SQL Server"
    # Порожнє ім'я означає Windows Authentication: входимо як поточний користувач Windows
    db_user: str = ""
    db_password: str = ""

    # Короткий секрет легко підібрати, тому сервер з ним не запуститься
    jwt_secret: str = Field(min_length=32)
    jwt_lifetime_minutes: int = 720

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    allow_admin_registration: bool = False
    charging_speed: float = Field(default=60, gt=0)

    @property
    def database_url(self) -> URL:
        # Сертифікат локального SQL Server підписано ним самим, тож просимо драйвер йому довіряти
        query = {"driver": self.db_driver, "TrustServerCertificate": "yes"}
        if not self.db_user:
            query["Trusted_Connection"] = "yes"  # це і є Windows Authentication
        # URL.create сам екранує спецсимволи в паролі
        return URL.create(
            "mssql+pyodbc",
            username=self.db_user or None,
            password=self.db_password if self.db_user else None,
            host=self.db_server,
            database=self.db_name,
            query=query,
        )


settings = Settings()

# ---------- Правила сервісу ----------

TIMEZONE = "Europe/Kyiv"  # за цим часом працюють станції
SLOT_MINUTES = 30  # тривалість одного слота
HOLD_MINUTES = 5  # скільки тримаємо непідтверджений слот
NO_SHOW_MINUTES = 15  # через стільки хвилин після початку слота настає неявка
EARLY_START_MINUTES = 15  # за скільки хвилин до слота вже можна заряджатися
LATE_BOOKING_MINUTES = 10  # поточний слот можна забронювати лише в перші хвилини
BOOKING_DAYS_AHEAD = 14  # наскільки наперед можна бронювати
SERVICE_FEE_PERCENT = 10  # комісія сервісу
