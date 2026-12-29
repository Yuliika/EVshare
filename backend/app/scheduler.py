"""Планувальник: сам, без запитів від сайту, стежить за часом."""

import logging

from apscheduler.schedulers.background import BackgroundScheduler

from . import clock
from .charging import record_active_sessions
from .database import SessionLocal
from .rules import mark_no_shows, release_expired_holds

INTERVAL_SECONDS = 5
logger = logging.getLogger("uvicorn.error")


def tick() -> None:
    """Один прохід. Якщо одне завдання впало, решта все одно виконається."""
    for job in (release_expired_holds, mark_no_shows, record_active_sessions):
        try:
            with SessionLocal() as db:
                job(db, clock.now())
        except Exception as error:
            # Наприклад, SQL Server тимчасово зупинено: спробуємо через кілька секунд
            logger.error("Планувальник, %s: %s", job.__name__, error)


def create_scheduler() -> BackgroundScheduler:
    scheduler = BackgroundScheduler(timezone="UTC")
    # max_instances=1: новий прохід не почнеться, доки не закінчився попередній
    scheduler.add_job(tick, "interval", seconds=INTERVAL_SECONDS, max_instances=1, coalesce=True)
    return scheduler
