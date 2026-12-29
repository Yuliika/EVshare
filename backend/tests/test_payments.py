"""Баланс, картки й оплата зарядки."""

import pytest
from sqlalchemy import select

from app.models import Transaction, User


@pytest.fixture
def driver(login):
    return login("driver")


def add_card(client, headers, brand="Visa", last4="4242"):
    return client.post("/api/payments/cards", headers=headers, json={"brand": brand, "last4": last4})


def test_card_keeps_only_last_digits(client, driver, db):
    saved = add_card(client, driver)
    assert saved.status_code == 201
    assert saved.json()["payment"]["cards"] == [{"id": 1, "brand": "Visa", "last4": "4242"}]
    # Повний номер сервер не приймає взагалі
    full = add_card(client, driver, last4="4242424242424242")
    assert full.status_code == 422 and "42424242" not in full.text


def test_deleted_card_is_no_longer_used(client, driver):
    add_card(client, driver)
    auto = {"autoPay": True, "source": "1"}
    assert client.put("/api/payments/auto", headers=driver, json=auto).json()["payment"]["source"] == "1"
    payment = client.delete("/api/payments/cards/1", headers=driver).json()["payment"]
    assert payment == {"autoPay": True, "source": "balance", "cards": []}
    assert client.put("/api/payments/auto", headers=driver, json=auto).status_code == 404


def test_top_up(client, driver, db):
    body = {"amount": 250.5, "cardId": 1}
    assert client.post("/api/payments/topup", headers=driver, json=body).status_code == 404
    add_card(client, driver)
    assert client.post("/api/payments/topup", headers=driver, json=body).json()["balance"] == 250.5
    assert db.scalar(select(Transaction.amount).where(Transaction.type == "topup")) == 250.5
    for amount in (0, -5, 10**6):
        wrong = body | {"amount": amount}
        assert client.post("/api/payments/topup", headers=driver, json=wrong).status_code == 422


def test_balance_is_charged_after_session(client, start_charging, driver, db, fake_clock):
    add_card(client, driver)
    client.post("/api/payments/topup", headers=driver, json={"amount": 200, "cardId": 1})
    _, session = start_charging()
    fake_clock.forward(seconds=10)  # 155 ₴
    receipt = client.post(f"/api/sessions/{session['id']}/stop", headers=driver).json()
    assert (receipt["paid"], receipt["paymentMethod"]) == (True, "balance")
    assert client.get("/api/auth/me", headers=driver).json()["balance"] == 45


def test_not_enough_money_then_pay_by_card(client, start_charging, driver, db, fake_clock):
    _, session = start_charging()
    fake_clock.forward(seconds=10)
    receipt = client.post(f"/api/sessions/{session['id']}/stop", headers=driver).json()
    assert not receipt["paid"]
    pay = f"/api/sessions/{session['id']}/pay"
    assert client.post(pay, headers=driver).json()["code"] == "notEnoughMoney"

    add_card(client, driver, "Mastercard", "1111")
    client.put("/api/payments/auto", headers=driver, json={"autoPay": False, "source": "1"})
    for _ in range(2):  # друге натискання нічого не змінює
        paid = client.post(pay, headers=driver).json()
        assert (paid["paid"], paid["paymentMethod"]) == (True, "Mastercard 1111")
    assert db.scalar(select(Transaction.status).where(Transaction.type == "payment")) == "completed"


def test_auto_pay_can_be_disabled(client, start_charging, driver, db, fake_clock):
    db.scalar(select(User).where(User.email == "driver@evshare.test")).balance = 1000
    db.commit()
    client.put("/api/payments/auto", headers=driver, json={"autoPay": False, "source": "balance"})
    _, session = start_charging()
    fake_clock.forward(seconds=10)
    assert not client.post(f"/api/sessions/{session['id']}/stop", headers=driver).json()["paid"]
    assert client.post(f"/api/sessions/{session['id']}/pay", headers=driver).json()["paid"]
    assert client.get("/api/auth/me", headers=driver).json()["balance"] == 845


def test_only_drivers_have_wallet(client, login, start_charging, driver, fake_clock):
    assert add_card(client, login("owner")).status_code == 403
    _, session = start_charging()
    pay = f"/api/sessions/{session['id']}/pay"
    assert client.post(pay, headers=driver).status_code == 404  # зарядка ще триває
    assert client.post(pay, headers=login("driver2")).status_code == 404
