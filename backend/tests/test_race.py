"""Гонка: десять водіїв одночасно натискають «Забронювати» на той самий слот.

SQLite в пам'яті має одне з'єднання на всіх, тому гонку можна перевірити лише на SQL Server.
"""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import func, select

from app import models

DRIVERS = 10
ROUNDS = 5


def test_only_one_of_ten_drivers_gets_slot(engine, client, db, login, book):
    if engine.dialect.name != "mssql":
        pytest.skip("Потрібен SQL Server: вкажіть TEST_DATABASE_URL")

    template = db.scalar(select(models.User).where(models.User.role == "driver").limit(1))
    names = [f"racer{number}" for number in range(DRIVERS)]
    db.add_all(
        models.User(
            name=name,
            email=f"{name}@evshare.test",
            password_hash=template.password_hash,
            role="driver",
        )
        for name in names
    )
    db.commit()
    headers = [login(name) for name in names]

    for round_number in range(ROUNDS):
        minutes = 60 + 30 * round_number  # щоразу новий слот
        barrier = Barrier(DRIVERS)  # усі чекають одне на одного й стартують разом

        def press_button(header):
            barrier.wait()
            return book(header, minutes=minutes)

        with ThreadPoolExecutor(DRIVERS) as pool:
            responses = list(pool.map(press_button, headers))

        codes = sorted(response.status_code for response in responses)
        assert codes == [201] + [409] * (DRIVERS - 1)
        assert {r.json()["code"] for r in responses if r.status_code == 409} == {"slotTaken"}

    # І в самій базі на кожен слот рівно одне бронювання
    per_slot = db.execute(
        select(models.Booking.start_time, func.count()).group_by(models.Booking.start_time)
    ).all()
    assert [count for _, count in per_slot] == [1] * ROUNDS
