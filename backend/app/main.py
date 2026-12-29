"""Головний файл сервера. Запуск: uvicorn app.main:app --reload"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import InterfaceError, OperationalError

from .config import settings
from .errors import AppError
from .routers import account, admin, auth, bookings, owner, payments, sessions, stations
from .scheduler import create_scheduler

logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Планувальник працює, доки працює сервер."""
    scheduler = create_scheduler()
    scheduler.start()
    yield
    scheduler.shutdown(wait=False)


app = FastAPI(title="EVshare API", lifespan=lifespan)

# CORS: браузер дозволить звертатися до сервера лише сайтам із цього списку
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"code": code, "message": message}, status_code=status)


@app.exception_handler(AppError)
def handle_app_error(request: Request, error: AppError) -> JSONResponse:
    return error_response(error.status, error.code, error.message)


@app.exception_handler(RequestValidationError)
def handle_validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
    # Називаємо лише поля: самі значення (наприклад, пароль) у відповідь не потрапляють
    fields = ", ".join(str(item["loc"][-1]) for item in error.errors())
    return error_response(422, "invalidData", f"Перевірте поля: {fields}")


@app.exception_handler(InterfaceError)  # немає драйвера або база не впустила
@app.exception_handler(OperationalError)  # SQL Server зупинено
def handle_database_error(request: Request, error: InterfaceError | OperationalError) -> JSONResponse:
    logger.error("База даних не відповідає: %s", error.orig)
    return error_response(503, "serverDown", "База даних не відповідає")


for module in (auth, account, stations, bookings, sessions, payments, owner, admin):
    app.include_router(module.router, prefix="/api")

# Аватарки віддаємо як звичайні файли: /uploads/назва.png
settings.upload_dir.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")


@app.get("/api/health", tags=["Сервер"])
def health() -> dict[str, str]:
    """Проста перевірка, що сервер запущено."""
    return {"status": "ok"}
