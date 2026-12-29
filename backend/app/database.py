"""З'єднання з базою даних."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

# pool_pre_ping: перевіряє з'єднання перед використанням, бо MySQL закриває старі.
# READ COMMITTED: після очікування на замок бачимо вже найсвіжіші бронювання.
# Без цього два водії могли б одночасно зайняти один слот
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    isolation_level="READ COMMITTED",
)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    """Дає кожному запиту власну сесію. Якщо сталася помилка, зміни скасовуються."""
    with SessionLocal() as db:
        yield db


Db = Annotated[Session, Depends(get_db)]


def lock[T](db: Session, model: type[T], id: int) -> T | None:
    """Читає рядок і «замикає» його: інші запити зачекають, доки ми закінчимо.

    Щоб запити не заблокували один одного, замикаємо завжди в такому порядку:
    користувач → станція → бронювання → зарядка.
    """
    return db.get(model, id, with_for_update=True, populate_existing=True)
