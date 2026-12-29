"""Поточний час. Усі правила беруть його звідси, тож у тестах час можна «перевести»."""

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from .config import TIMEZONE

LOCAL = ZoneInfo(TIMEZONE)


def now() -> datetime:
    """Поточний час в UTC. У базі зберігаємо саме такий, без позначки поясу."""
    moment = datetime.now(UTC).replace(tzinfo=None)
    # MySQL зберігає мілісекунди, тож мікросекунди відкидаємо
    return moment.replace(microsecond=moment.microsecond // 1000 * 1000)


def to_local(moment: datetime) -> datetime:
    """UTC → час у Львові."""
    return moment.replace(tzinfo=UTC).astimezone(LOCAL)


def from_local(day: date, minutes: int) -> datetime | None:
    """День і хвилини від півночі у Львові → UTC.

    Повертає None, якщо такої години не існує: навесні годинник перескакує з 3:00 на 4:00.
    """
    wall = datetime.combine(day, time()) + timedelta(minutes=minutes)
    moment = wall.replace(tzinfo=LOCAL).astimezone(UTC)
    if moment.astimezone(LOCAL).replace(tzinfo=None) != wall:
        return None
    return moment.replace(tzinfo=None)


def weekday(day: date) -> int:
    """День тижня як у JavaScript: 0 — неділя, 6 — субота."""
    return day.isoweekday() % 7
