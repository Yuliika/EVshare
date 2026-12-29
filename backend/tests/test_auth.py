"""Вхід, реєстрація та права ролей."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import select

from app.config import settings
from app.models import User

NEW_USER = {"name": "Нова", "email": "New@Example.com", "password": "пароль-123", "role": "driver"}


def test_login_returns_token_and_user(client, login):
    headers = login("driver")
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "driver"
    assert "password" not in me.text


@pytest.mark.parametrize(
    "email, password", [("driver@evshare.test", "wrong"), ("nobody@evshare.test", "demo1234")]
)
def test_wrong_credentials(client, data, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 401
    assert response.json()["code"] == "badCredentials"


def test_register_stores_only_hash(client, data, db):
    response = client.post("/api/auth/register", json=NEW_USER)
    assert response.status_code == 201
    user = db.scalar(select(User).where(User.email == "new@example.com"))
    assert user.password_hash.startswith("$2b$")
    assert NEW_USER["password"] not in user.password_hash
    # Нові дані підходять для входу, великі літери в пошті не заважають
    again = client.post(
        "/api/auth/login", json={"email": "NEW@example.com", "password": NEW_USER["password"]}
    )
    assert again.status_code == 200


def test_email_must_be_unique(client, data):
    response = client.post("/api/auth/register", json=NEW_USER | {"email": "driver@evshare.test"})
    assert response.status_code == 409
    assert response.json()["code"] == "emailTaken"


def test_short_password_rejected_and_not_echoed(client, data):
    response = client.post("/api/auth/register", json=NEW_USER | {"password": "qwe12"})
    assert response.status_code == 422
    assert "qwe12" not in response.text


def test_admin_registration_can_be_disabled(client, data):
    response = client.post("/api/auth/register", json=NEW_USER | {"role": "admin"})
    assert response.status_code == 403


def test_bad_and_expired_tokens(client, data):
    expired = jwt.encode(
        {"sub": "1", "exp": datetime.now(UTC) - timedelta(minutes=1)}, settings.jwt_secret, "HS256"
    )
    forged = jwt.encode(
        {"sub": "1", "exp": datetime.now(UTC) + timedelta(hours=1)}, "z" * 40, "HS256"
    )
    for token in ("garbage", expired, forged):
        response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 401
    assert client.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize(
    "path, allowed",
    [
        ("/api/bookings/my", "driver"),
        ("/api/sessions/my", "driver"),
        ("/api/owner/stations", "owner"),
        ("/api/owner/earnings", "owner"),
        ("/api/admin/stations", "admin"),
        ("/api/admin/incidents", "admin"),
        ("/api/admin/stats", "admin"),
    ],
)
def test_roles(client, login, path, allowed):
    assert client.get(path).status_code == 401
    for role in ("driver", "owner", "admin"):
        expected = 200 if role == allowed else 403
        assert client.get(path, headers=login(role)).status_code == expected
