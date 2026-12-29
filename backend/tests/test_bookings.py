"""Бронювання: перетини, правило 5 хвилин, неявка."""

import pytest

from app.models import Booking, EventLog
from app.rules import mark_no_shows, release_expired_holds


def confirm(client, headers, booking_id):
    return client.post(f"/api/bookings/{booking_id}/confirm", headers=headers)


def slot_is_free(client, data, start):
    slots = client.get(
        f"/api/stations/{data['station']}/slots", params={"connectorId": 1, "date": "2027-03-10"}
    ).json()
    return next(slot["free"] for slot in slots if slot["start"] == start)


def test_create_and_confirm(client, login, book):
    driver = login("driver")
    created = book(driver)
    assert created.status_code == 201
    booking = created.json()
    assert booking["status"] == "pending"
    assert booking["expiresAt"] == "2027-03-10T10:05:00.000Z"
    assert booking["pricePerKwh"] == 15.5

    assert confirm(client, driver, booking["id"]).json()["status"] == "confirmed"
    mine = client.get("/api/bookings/my", headers=driver).json()
    assert [item["id"] for item in mine] == [booking["id"]]


@pytest.mark.parametrize("confirmed", [False, True])
def test_taken_slot_cannot_be_booked(client, login, book, confirmed):
    driver = login("driver")
    first = book(driver).json()
    if confirmed:
        confirm(client, driver, first["id"])
    response = book(login("driver2"))
    assert response.status_code == 409
    assert response.json()["code"] == "slotTaken"


def test_other_connector_and_next_slot_are_free(client, login, book):
    book(login("driver"))
    other = login("driver2")
    assert book(other, connector=2).status_code == 201
    assert book(other, minutes=90).status_code == 201


def test_driver_cannot_be_in_two_places(client, login, book):
    driver = login("driver")
    confirm(client, driver, book(driver).json()["id"])
    response = book(driver, station="station2")
    assert response.status_code == 409
    assert response.json()["code"] == "timeOverlap"


@pytest.mark.parametrize("minutes", [-60, 45, 60 * 24 * 30])
def test_past_misaligned_and_far_slots_rejected(login, book, minutes):
    assert book(login("driver"), minutes=minutes).status_code == 409


def test_new_hold_replaces_previous(client, login, book, db):
    driver = login("driver")
    first = book(driver).json()
    assert book(driver, minutes=120).status_code == 201
    assert db.get(Booking, first["id"]).status == "cancelled"


def test_cancel_frees_slot(client, login, book):
    driver = login("driver")
    booking = book(driver).json()
    confirm(client, driver, booking["id"])
    cancelled = client.post(f"/api/bookings/{booking['id']}/cancel", headers=driver)
    assert cancelled.json()["status"] == "cancelled"
    assert book(login("driver2")).status_code == 201


def test_foreign_booking_is_hidden(client, login, book):
    booking = book(login("driver")).json()
    stranger = login("driver2")
    assert client.get(f"/api/bookings/{booking['id']}", headers=stranger).status_code == 404
    assert confirm(client, stranger, booking["id"]).status_code == 404
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=stranger).status_code == 404


def test_broken_connector_cannot_be_booked(client, login, book, db, data):
    db.add(
        EventLog(
            event_type="incident", code="cable", station_id=data["station"], connector_number=1
        )
    )
    db.commit()
    assert book(login("driver")).json()["code"] == "slotTaken"


# ---------- Правило 5 хвилин ----------


def test_hold_is_kept_for_five_minutes(client, login, book, db, data, fake_clock):
    booking = book(login("driver")).json()
    fake_clock.forward(minutes=4, seconds=59)
    assert release_expired_holds(db, fake_clock.now()) == 0
    assert not slot_is_free(client, data, booking["start"])


def test_scheduler_releases_hold_after_five_minutes(client, login, book, db, data, fake_clock):
    booking = book(login("driver")).json()
    fake_clock.forward(minutes=5)
    assert release_expired_holds(db, fake_clock.now()) == 1
    assert db.get(Booking, booking["id"]).status == "cancelled"
    assert slot_is_free(client, data, booking["start"])
    assert book(login("driver2")).status_code == 201


def test_expired_hold_cannot_be_confirmed_even_before_scheduler(client, login, book, fake_clock):
    driver = login("driver")
    booking = book(driver).json()
    fake_clock.forward(minutes=5)
    response = confirm(client, driver, booking["id"])
    assert response.status_code == 409
    assert response.json()["code"] == "holdExpired"
    # І слот уже може взяти інший водій
    assert book(login("driver2")).status_code == 201


def test_confirmed_booking_is_not_released(client, login, book, db, fake_clock):
    driver = login("driver")
    booking = book(driver).json()
    confirm(client, driver, booking["id"])
    fake_clock.forward(minutes=6)
    assert release_expired_holds(db, fake_clock.now()) == 0
    assert db.get(Booking, booking["id"]).status == "confirmed"


# ---------- Неявка ----------


def test_no_show_after_fifteen_minutes(client, login, book, db, fake_clock):
    driver = login("driver")
    booking = book(driver).json()  # слот починається через годину
    confirm(client, driver, booking["id"])

    fake_clock.forward(minutes=60 + 14, seconds=59)
    assert mark_no_shows(db, fake_clock.now()) == 0
    fake_clock.forward(seconds=1)
    # Почати вже не можна, навіть якщо планувальник ще не спрацював
    late = client.post("/api/sessions", headers=driver, json={"bookingId": booking["id"]})
    assert late.json()["code"] == "bookingInactive"
    assert mark_no_shows(db, fake_clock.now()) == 1
    assert db.get(Booking, booking["id"]).status == "no_show"


def test_started_charging_is_not_no_show(client, login, book, db, fake_clock):
    driver = login("driver")
    booking = book(driver).json()
    confirm(client, driver, booking["id"])
    fake_clock.forward(minutes=60)
    started = client.post("/api/sessions", headers=driver, json={"bookingId": booking["id"]})
    assert started.status_code == 201
    fake_clock.forward(minutes=20)
    assert mark_no_shows(db, fake_clock.now()) == 0
