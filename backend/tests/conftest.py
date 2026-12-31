"""Підготовка до тестів.

Звичайно тести працюють у тимчасовій базі SQLite в пам'яті: SQL Server для них не потрібен.
Щоб перевірити на SQL Server, створіть окрему порожню базу evshare_test і вкажіть її в
змінній TEST_DATABASE_URL (mssql+pyodbc://@localhost/evshare_test?driver=ODBC+Driver+18+for+SQL+Server&Trusted_Connection=yes&TrustServerCertificate=yes). Дані в ній стираються після кожного тесту!
"""

import os
import tempfile
from datetime import datetime, time, timedelta
from decimal import Decimal

# Налаштування для тестів: вони важливіші за файл .env
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 32
os.environ["ALLOW_ADMIN_REGISTRATION"] = "false"
os.environ["CHARGING_SPEED"] = "60"
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp(prefix="evshare-test-")  # не чіпаємо справжні аватарки

import bcrypt  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, make_url  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import clock, models  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402

PASSWORD = "demo1234"
# 4 — найменша «вага» bcrypt: справжня (12) навмисно повільна й гальмувала б тести
PASSWORD_HASH = bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(4)).decode()


@pytest.fixture(scope="session")
def engine():
    url = os.environ.get("TEST_DATABASE_URL")
    if url:
        if "test" not in (make_url(url).database or ""):
            pytest.exit("Назва бази в TEST_DATABASE_URL має містити «test»: тести стирають дані")
        engine = create_engine(url, isolation_level="READ COMMITTED")
    else:
        engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def sessions(engine):
    """Створює сесії бази, а після тесту прибирає всі дані."""
    yield sessionmaker(bind=engine, expire_on_commit=False)
    with engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())


@pytest.fixture
def db(sessions):
    with sessions() as session:
        yield session


class FakeClock:
    """Годинник, який можна перевести вперед."""

    def __init__(self):
        self.value = datetime(2027, 3, 10, 10, 0)  # середа, 12:00 у Львові

    def now(self):
        return self.value

    def forward(self, **delta):
        self.value += timedelta(**delta)


@pytest.fixture
def fake_clock(monkeypatch):
    fake = FakeClock()
    monkeypatch.setattr(clock, "now", fake.now)
    return fake


@pytest.fixture
def client(sessions, fake_clock):
    def test_db():
        with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = test_db
    # Без «with» планувальник не запускається: у тестах викликаємо його завдання самі
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def data(db, fake_clock):
    """Два водії, власник, адміністратор і дві цілодобові станції."""

    def user(name, role):
        return models.User(
            name=name, email=f"{name}@evshare.test", password_hash=PASSWORD_HASH, role=role
        )

    owner = user("owner", "owner")
    db.add_all([user("driver", "driver"), user("driver2", "driver"), owner, user("admin", "admin")])
    db.flush()
    stations = [
        models.Station(
            owner_id=owner.id,
            name_uk=f"Станція {number}",
            name_en=f"Station {number}",
            address_uk="вул. Тестова",
            address_en="Test St",
            latitude=Decimal("49.84"),
            longitude=Decimal("24.03"),
            connectors=[
                {"number": 1, "type": "CCS2", "powerKw": 60},
                {"number": 2, "type": "Type 2", "powerKw": 22},
            ],
            schedule=[
                models.ScheduleTariff(
                    weekday=day, open_time=time(0), close_time=time(0), price_per_kwh=Decimal("15.50")
                )
                for day in range(7)
            ],
        )
        for number in (1, 2)
    ]
    db.add_all(stations)
    db.commit()
    return {"station": stations[0].id, "station2": stations[1].id}


@pytest.fixture
def login(client, data):
    """login("driver") повертає заголовок із токеном цього користувача."""

    def do_login(name):
        response = client.post(
            "/api/auth/login", json={"email": f"{name}@evshare.test", "password": PASSWORD}
        )
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['token']}"}

    return do_login


@pytest.fixture
def book(client, data):
    """Створює бронювання. Час — у хвилинах від початкового моменту годинника (12:00)."""

    def do_book(headers, minutes=60, station="station", connector=1):
        start = datetime(2027, 3, 10, 10, 0) + timedelta(minutes=minutes)
        return client.post(
            "/api/bookings",
            headers=headers,
            json={
                "stationId": data[station],
                "connectorId": connector,
                "start": start.isoformat() + "Z",
            },
        )

    return do_book


@pytest.fixture
def start_charging(client, login, book):
    """Водій бронює поточний слот і починає зарядку. Повертає його заголовок і зарядку."""

    def do_start():
        driver = login("driver")
        booking = book(driver, minutes=0).json()
        client.post(f"/api/bookings/{booking['id']}/confirm", headers=driver)
        response = client.post("/api/sessions", headers=driver, json={"bookingId": booking["id"]})
        assert response.status_code == 201, response.text
        return driver, response.json()

    return do_start


@pytest.fixture
def station_settings(client, login, data):
    """Змінює частину налаштувань станції від імені власника."""

    def change(**part):
        owner = login("owner")
        stations = client.get("/api/owner/stations", headers=owner).json()
        current = next(item for item in stations if item["id"] == data["station"])["settings"]
        return client.put(
            f"/api/owner/stations/{data['station']}/settings", headers=owner, json=current | part
        )

    return change
