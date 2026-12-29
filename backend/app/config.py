"""Налаштування сервера. Значення беруться з файлу backend/.env."""

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_name: str = "evshare_db"
    db_user: str = "evshare"
    db_password: str = ""

    # Короткий секрет легко підібрати, тому сервер з ним не запуститься
    jwt_secret: str = Field(min_length=32)
    jwt_lifetime_minutes: int = 720

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    allow_admin_registration: bool = False
    charging_speed: float = Field(default=60, gt=0)

    @property
    def database_url(self) -> URL:
        # URL.create сам екранує спецсимволи в паролі
        return URL.create(
            "mysql+pymysql",
            username=self.db_user,
            password=self.db_password,
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
            query={"charset": "utf8mb4"},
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
