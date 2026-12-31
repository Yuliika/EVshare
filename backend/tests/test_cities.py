"""Міста станцій і числа для головної сторінки."""

import pytest

from app.cities import CENTERS, nearest_city
from app.models import Station

NEW_STATION = {
    "name": "Нова",
    "address": "вул. Нова, 1",
    "lat": 50.45,
    "lng": 30.52,
    "pricePerKwh": 15,
    "schedule": {"days": [1, 2], "open": "08:00", "close": "20:00"},
    "connectors": [{"type": "CCS2", "powerKw": 60}],
}


@pytest.mark.parametrize("city", CENTERS)
def test_center_is_nearest_to_itself(city):
    assert nearest_city(*CENTERS[city]) == city


def test_filter_by_city(client, db, data):
    db.get(Station, data["station2"]).city = "kyiv"
    db.commit()
    everything = client.get("/api/stations").json()
    assert [item["city"] for item in everything] == ["lviv", "kyiv"]
    only = client.get("/api/stations", params={"city": "kyiv"}).json()
    assert [item["id"] for item in only] == [data["station2"]]
    assert client.get("/api/stations", params={"city": "odesa"}).json() == []
    assert client.get("/api/stations", params={"city": "atlantis"}).status_code == 422


def test_new_station_gets_city(client, login):
    owner = login("owner")

    def create(**part):
        return client.post("/api/owner/stations", headers=owner, json=NEW_STATION | part)

    # Місто не вказали: беремо найближче до точки на карті
    assert create().json()["city"] == "kyiv"
    assert create(city="odesa").json()["city"] == "odesa"
    assert create(city="atlantis").status_code == 422


def test_public_stats(client, login, start_charging):
    assert client.get("/api/stations/stats").json() == {"stations": 2, "cities": 1, "sessions": 0}
    driver, session = start_charging()
    # Зарядка ще триває, тому до лічильника не потрапляє
    assert client.get("/api/stations/stats").json()["sessions"] == 0
    client.post(f"/api/sessions/{session['id']}/stop", headers=driver)
    assert client.get("/api/stations/stats").json()["sessions"] == 1
