"""Зарядка, гроші, кабінети."""

import pytest
from sqlalchemy import func, select

from app.charging import record_active_sessions
from app.models import EventLog, MeterValue, Transaction

STATION = {
    "name": "Нова станція",
    "address": "вул. Вигадана, 1",
    "lat": 49.85,
    "lng": 24.01,
    "pricePerKwh": 12.5,
    "schedule": {"days": [1, 2, 3, 4, 5], "open": "08:00", "close": "24:00"},
    "connectors": [{"type": "CCS2", "powerKw": 60}],
}


@pytest.fixture
def charging(client, login, book, fake_clock):
    """Водій, який щойно почав зарядку."""
    driver = login("driver")
    booking = book(driver, minutes=0).json()
    client.post(f"/api/bookings/{booking['id']}/confirm", headers=driver)
    response = client.post("/api/sessions", headers=driver, json={"bookingId": booking["id"]})
    assert response.status_code == 201, response.text
    return driver, response.json()["id"], booking["id"]


def test_counters_grow_and_stop_saves_receipt(client, charging, fake_clock, login, data):
    driver, session_id, booking_id = charging
    station = client.get(f"/api/stations/{data['station']}").json()
    assert station["connectors"][0]["status"] == "charging"

    fake_clock.forward(seconds=10)  # 10 хвилин зарядки по 60 кВт
    live = client.get(f"/api/sessions/{session_id}", headers=driver).json()
    assert (live["energyKwh"], live["minutes"], live["cost"]) == (10, 10, 155)

    receipt = client.post(f"/api/sessions/{session_id}/stop", headers=driver).json()
    assert not receipt["active"] and receipt["cost"] == 155
    # Повторне натискання нічого не змінює й не списує гроші вдруге
    fake_clock.forward(seconds=10)
    assert client.post(f"/api/sessions/{session_id}/stop", headers=driver).json() == receipt
    booking = client.get(f"/api/bookings/{booking_id}", headers=driver).json()
    assert booking["status"] == "completed"

    earnings = client.get("/api/owner/earnings", headers=login("owner")).json()
    assert (earnings["revenue"], earnings["fee"], earnings["balance"]) == (155, 15.5, 139.5)


def test_full_battery_finishes_charging(client, charging, db, fake_clock):
    driver, session_id, _ = charging
    fake_clock.forward(seconds=5)
    record_active_sessions(db, fake_clock.now())
    assert db.scalar(select(func.count()).select_from(MeterValue)) == 2
    fake_clock.forward(minutes=10)
    record_active_sessions(db, fake_clock.now())
    session = client.get(f"/api/sessions/{session_id}", headers=driver).json()
    assert not session["active"] and session["percent"] == 100
    assert db.scalar(select(func.count()).select_from(Transaction)) == 3


def test_cannot_start_too_early_or_foreign(client, login, book):
    driver = login("driver")
    booking = book(driver).json()
    client.post(f"/api/bookings/{booking['id']}/confirm", headers=driver)
    body = {"bookingId": booking["id"]}
    assert client.post("/api/sessions", headers=driver, json=body).json()["code"] == "tooEarly"
    assert client.post("/api/sessions", headers=login("driver2"), json=body).status_code == 404


def test_payout_empties_balance(client, charging, login, fake_clock):
    driver, session_id, _ = charging
    fake_clock.forward(seconds=10)
    client.post(f"/api/sessions/{session_id}/stop", headers=driver)
    owner = login("owner")
    result = client.post("/api/owner/payouts", headers=owner).json()
    assert result["balance"] == 0 and result["payouts"][0]["status"] == "processing"
    assert client.post("/api/owner/payouts", headers=owner).json()["code"] == "nothingToPay"


def test_owner_adds_station_and_changes_tariff(client, login, data):
    owner = login("owner")
    created = client.post("/api/owner/stations", headers=owner, json=STATION)
    assert created.status_code == 201, created.text
    station = created.json()
    assert station["schedule"] == STATION["schedule"]

    tariff = {"pricePerKwh": 20, "schedule": {"days": [6, 0], "open": "09:00", "close": "18:00"}}
    path = f"/api/owner/stations/{station['id']}/tariff"
    updated = client.put(path, headers=owner, json=tariff).json()
    assert updated["pricePerKwh"] == 20
    assert updated["schedule"] == {"days": [0, 6], "open": "09:00", "close": "18:00"}

    bad = tariff | {"schedule": {"days": [1], "open": "18:00", "close": "09:00"}}
    assert client.put(path, headers=owner, json=bad).json()["code"] == "badSchedule"


def test_station_filters(client, data):
    def count(**params):
        return len(client.get("/api/stations", params=params).json())

    assert count() == 2
    assert count(connectorType="CHAdeMO") == 0
    assert count(connectorType="Type 2", minPower=50) == 0  # потужний лише CCS2
    assert count(minPower=50, maxPrice=16, freeOnly=True) == 2
    assert count(maxPrice=15) == 0


def test_admin_resolves_incident(client, login, db, data):
    db.add(
        EventLog(event_type="incident", code="cable", station_id=data["station"], connector_number=1)
    )
    db.commit()
    admin = login("admin")
    incident = client.get("/api/admin/incidents", headers=admin).json()[0]
    path = f"/api/stations/{data['station']}"
    assert client.get(path).json()["connectors"][0]["status"] == "fault"
    client.post(f"/api/admin/incidents/{incident['id']}/resolve", headers=admin)
    assert client.get(path).json()["connectors"][0]["status"] == "free"
