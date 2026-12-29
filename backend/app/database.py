"""З'єднання з базою даних."""

from collections.abc import Iterator
from datetime import datetime
from typing import Annotated

import pyodbc
from fastapi import Depends
from sqlalchemy import DateTime, create_engine, select
from sqlalchemy.dialects.mssql import DATETIME2
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

# З'єднання зберігає для повторного використання SQLAlchemy, тож у драйвері це вимикаємо
pyodbc.pooling = False

# pool_pre_ping: перевіряє з'єднання перед використанням, бо SQL Server могли перезапустити.
# timeout: скільки секунд чекати на вхід до бази.
# READ COMMITTED: після очікування на замок бачимо вже найсвіжіші бронювання
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    connect_args={"timeout": 5},
    isolation_level="READ COMMITTED",
)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    # Увесь час у базі має тип DATETIME2(3), тобто з мілісекундами
    type_annotation_map = {datetime: DateTime().with_variant(DATETIME2(3), "mssql")}


def get_db() -> Iterator[Session]:
    """Дає кожному запиту власну сесію. Якщо сталася помилка, зміни скасовуються."""
    with SessionLocal() as db:
        yield db


Db = Annotated[Session, Depends(get_db)]


def lock[T](db: Session, model: type[T], id: int) -> T | None:
    """Читає рядок і «замикає» його: інші запити зачекають, доки ми закінчимо.

    UPDLOCK: замок для зміни, одночасно його тримає лише хтось один.
    HOLDLOCK: тримати замок до кінця транзакції, а не до кінця читання.
    Без цього двоє водіїв могли б одночасно зайняти один слот.

    Щоб запити не заблокували один одного, замикаємо завжди в такому порядку:
    користувач → станція → бронювання → зарядка.
    """
    return db.scalar(
        select(model)
        .where(model.id == id)
        .with_hint(model, "WITH (UPDLOCK, HOLDLOCK)", "mssql")
        # Рядок міг змінитися, поки ми чекали, тож перечитуємо його з бази
        .execution_options(populate_existing=True)
    )
