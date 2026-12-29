"""Налаштування станції власником: тарифи, графік, доступ, ручне підтвердження, сповіщення."""

import pytest

from app.charging import record_active_sessions
from app.models import ChargingSession, EventLog
from app.rules import release_expired_holds


def codes(client, headers):
    """Коди нових сповіщень користувача."""
    news = client.post("/api/account/notifications/new", headers=headers).json()
    return [item["code"] for item in news]


def confirm(client, headers, booking):
    return client.post(f"/api/bookings/{booking['id']}/confirm", headers=headers).json()


# ---------- Графік і тарифи ----------


def test_each_day_has_own_hours(client, station_settings, data):
    hours = [
        {"day": 3, "open": "08:00", "close": "10:00"},  # 10 березня 2027 — середа
        {"day": 6, "open": "10:00", "close": "24:00"},
    ]
    assert station_settings(hours=hours).json()["hours"] == hours
    path = f"/api/stations/{data['station']}"
    assert client.get(path).json()["hours"] == hours

    def slot_count(day):
        return len(client.get(f"{path}/slots", params={"connectorId": 1, "date": day}).json())

    assert slot_count("2027-03-17") == 4  # наступна середа: 2 години
    assert slot_count("2027-03-13") == 28  # субота: 14 годин
    assert slot_count("2027-03-14") == 0  # неділя: зачинено


@pytest.mark.parametrize(
    "hours",
    [
        [{"day": 1, "open": "18:00", "close": "09:00"}],
        [{"day": 1, "open": "08:00", "close": "09:00"}, {"day": 1, "open": "10:00", "close": "11:00"}],
        [],
    ],
)
def test_wrong_hours_rejected(station_settings, hours):
    assert station_settings(hours=hours).status_code == 422


def test_foreign_owner_cannot_change_settings(client, login, data, station_settings, db):
    body = station_settings().json()
    client.post(
        "/api/auth/register",
        json={"name": "Чужий", "email": "x@evshare.test", "password": "demo1234", "role": "owner"},
    )
    path = f"/api/owner/stations/{data['station']}/settings"
    assert client.put(path, headers=login("x"), json=body).status_code == 404


def test_session_fee_and_idle_fee(client, station_settings, start_charging, fake_clock, db):
    station_settings(sessionFee=20, idleFee=2)
    driver, session = start_charging()
    # Новий тариф не торкається того, що вже заброньовано
    station_settings(sessionFee=500, idleFee=50)
    path = f"/api/sessions/{session['id']}"

    fake_clock.forward(seconds=10)
    assert client.get(path, headers=driver).json()["cost"] == 155 + 20

    # Батарея повна, але авто не від'єднали: зарядка триває, а простій рахується
    while client.get(path, headers=driver).json()["percent"] < 100:
        fake_clock.forward(seconds=1)
    full = client.get(path, headers=driver).json()
    fake_clock.forward(seconds=10)
    assert client.get(path, headers=driver).json()["idleCost"] == 0  # перші 10 хвилин безкоштовні
    fake_clock.forward(seconds=5)
    record_active_sessions(db, fake_clock.now())
    idle = client.get(path, headers=driver).json()
    assert idle["active"] and (idle["idleMinutes"], idle["idleCost"]) == (15, 10)
    assert idle["cost"] == full["cost"] + 10

    # За годину простою зарядка завершується сама
    fake_clock.forward(minutes=5)
    record_active_sessions(db, fake_clock.now())
    done = client.get(path, headers=driver).json()
    assert not done["active"] and done["idleCost"] == 100


def test_power_limit(client, station_settings, start_charging, data, fake_clock):
    station_settings(powerLimitKw=30)
    connectors = client.get(f"/api/stations/{data['station']}").json()["connectors"]
    assert [item["powerKw"] for item in connectors] == [30, 22]
    driver, session = start_charging()
    fake_clock.forward(seconds=10)
    live = client.get(f"/api/sessions/{session['id']}", headers=driver).json()
    assert (live["powerKw"], live["energyKwh"]) == (30, 5)


def test_car_limits_power(client, login, start_charging, fake_clock):
    client.put("/api/account/settings", headers=login("driver"), json={"maxPowerKw": 12})
    driver, session = start_charging()
    fake_clock.forward(seconds=10)
    live = client.get(f"/api/sessions/{session['id']}", headers=driver).json()
    assert live["powerKw"] == 12


def test_amenities(client, station_settings, data):
    station_settings(hasParking=True, isGuarded=True)
    amenities = client.get(f"/api/stations/{data['station']}").json()["amenities"]
    assert amenities == {"parking": True, "gated": False, "guarded": True, "alwaysOpen": True}


# ---------- Доступ ----------


def test_gate_code_only_after_confirmed_booking(client, login, book, station_settings, data):
    station_settings(gateCode="СЕКРЕТ-7", accessInstructions="Заїзд з двору")
    driver = login("driver")
    booking = book(driver).json()
    assert booking["access"] is None
    confirmed = confirm(client, driver, booking)
    assert confirmed["access"] == {"instructions": "Заїзд з двору", "gateCode": "СЕКРЕТ-7"}

    admin = login("admin")
    public = [
        client.get("/api/stations"),
        client.get(f"/api/stations/{data['station']}"),
        client.get("/api/admin/stations", headers=admin),
        client.get("/api/bookings/my", headers=login("driver2")),
    ]
    assert all(response.status_code == 200 for response in public)
    assert not any("СЕКРЕТ-7" in response.text for response in public)

    client.post(f"/api/bookings/{booking['id']}/cancel", headers=driver)
    assert "СЕКРЕТ-7" not in client.get("/api/bookings/my", headers=driver).text


# ---------- Ручне підтвердження ----------


@pytest.fixture
def request_booking(client, login, book, station_settings):
    """Водій підтвердив бронювання на станції з ручним режимом."""
    station_settings(bookingMode="manual", gateCode="1234")
    driver = login("driver")
    return driver, confirm(client, driver, book(driver).json())


def test_owner_approves_request(client, login, request_booking, book):
    driver, booking = request_booking
    owner = login("owner")
    assert booking["status"] == "requested" and booking["access"] is None
    assert book(login("driver2")).json()["code"] == "slotTaken"  # слот чекає разом із водієм
    assert codes(client, owner) == ["newRequest"]

    requests = client.get("/api/owner/requests", headers=owner).json()
    assert [(item["id"], item["driverName"]) for item in requests] == [(booking["id"], "driver")]
    approve = f"/api/owner/requests/{booking['id']}/approve"
    assert client.post(approve, headers=driver).status_code == 403
    assert client.post(approve, headers=owner).json() == []
    assert client.post(approve, headers=owner).json()["code"] == "bookingInactive"
    mine = client.get(f"/api/bookings/{booking['id']}", headers=driver).json()
    assert mine["status"] == "confirmed" and mine["access"]["gateCode"] == "1234"
    assert codes(client, driver) == ["requestApproved"]


def test_owner_rejects_request(client, login, request_booking, book):
    driver, booking = request_booking
    client.post(f"/api/owner/requests/{booking['id']}/reject", headers=login("owner"))
    assert client.get(f"/api/bookings/{booking['id']}", headers=driver).json()["status"] == "cancelled"
    assert codes(client, driver) == ["requestRejected"]
    assert book(login("driver2")).status_code == 201


def test_unanswered_request_expires(client, login, request_booking, db, fake_clock):
    driver, booking = request_booking
    fake_clock.forward(minutes=29)
    assert release_expired_holds(db, fake_clock.now()) == 0
    fake_clock.forward(minutes=1)
    approve = f"/api/owner/requests/{booking['id']}/approve"
    assert client.post(approve, headers=login("owner")).json()["code"] == "bookingInactive"
    assert release_expired_holds(db, fake_clock.now()) == 1
    assert codes(client, driver) == ["requestRejected"]


# ---------- Сповіщення ----------


def test_charging_notifications(client, login, start_charging, db, fake_clock):
    owner = login("owner")
    driver, _ = start_charging()
    assert codes(client, owner) == ["newRequest", "carConnected"]
    for _ in range(80):  # планувальник спрацьовує багато разів, а сповіщення мають бути по одному
        fake_clock.forward(seconds=1)
        record_active_sessions(db, fake_clock.now())
    assert codes(client, driver) == ["charge80", "charge100"]
    assert codes(client, driver) == []  # ті самі вдруге не показуємо
    assert codes(client, owner) == ["chargingFinished", "fundsCredited"]
    history = client.get("/api/account/notifications", headers=owner).json()
    assert history[0]["code"] == "fundsCredited" and history[0]["amount"] > 0


def test_ten_minutes_before_slot_end(client, start_charging, db, fake_clock, station_settings):
    station_settings(idleFee=1)
    driver, session = start_charging()
    assert "tenMinutes" not in codes(client, driver)
    fake_clock.forward(minutes=20)
    # За цей час авто вже зарядилося, тож повертаємо зарядку на початок
    db.expire_all()
    db.get(ChargingSession, session["id"]).started_at = fake_clock.now()
    db.commit()
    record_active_sessions(db, fake_clock.now())
    assert codes(client, driver) == ["tenMinutes"]


def test_broken_connector_interrupts_session(client, start_charging, db, data, fake_clock):
    driver, session = start_charging()
    db.add(
        EventLog(event_type="incident", code="cable", station_id=data["station"], connector_number=1)
    )
    db.commit()
    fake_clock.forward(seconds=5)
    record_active_sessions(db, fake_clock.now())
    assert not client.get(f"/api/sessions/{session['id']}", headers=driver).json()["active"]
    assert codes(client, driver) == ["interrupted"]


def test_muted_and_sms(client, login, book, data):
    owner = login("owner")
    path = "/api/account/settings"
    channels = {"push": False, "sms": True, "muted": []}
    client.put(path, headers=owner, json={"notifications": channels})
    driver = login("driver")
    confirm(client, driver, book(driver).json())
    assert codes(client, owner) == []  # телефон не підтверджено, тож SMS не надсилаємо

    client.put("/api/auth/me", headers=owner, json={"name": "o", "batteryKwh": 60, "phone": "+380671234567"})
    code = client.post("/api/account/phone/code", headers=owner).json()["code"]
    client.post("/api/account/phone/verify", headers=owner, json={"code": code})
    confirm(client, driver, book(driver, minutes=120).json())
    news = client.post("/api/account/notifications/new", headers=owner).json()
    assert [(item["code"], item["channels"]) for item in news] == [("newRequest", ["sms"])]

    client.put(path, headers=owner, json={"notifications": channels | {"muted": ["newRequest"]}})
    confirm(client, driver, book(driver, minutes=180).json())
    assert codes(client, owner) == []
