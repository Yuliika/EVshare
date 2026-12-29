"""Налаштування користувача: вибір, пароль, телефон, аватарка, профіль."""

import pytest

from app.config import AVATAR_MAX_BYTES, settings

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100
JPG = b"\xff\xd8\xff" + b"0" * 100
WEBP = b"RIFF\x00\x00\x00\x00WEBP" + b"0" * 100


def test_defaults_and_partial_update(client, login):
    driver = login("driver")
    me = client.get("/api/auth/me", headers=driver).json()
    assert me["language"] is None and me["city"] == "lviv" and me["routeApp"] == "google"
    assert me["notifications"] == {"push": True, "sms": False, "muted": []}

    client.put("/api/account/settings", headers=driver, json={"language": "pl", "theme": "auto"})
    filters = {"parking": True, "gated": False, "guarded": True, "alwaysOpen": True}
    saved = client.put(
        "/api/account/settings",
        headers=driver,
        json={"defaultFilters": filters, "connectorType": "GB/T", "maxPowerKw": 90},
    ).json()
    # Друге збереження не зачепило першого
    assert (saved["language"], saved["theme"]) == ("pl", "auto")
    assert saved["defaultFilters"] == filters
    assert (saved["connectorType"], saved["maxPowerKw"]) == ("GB/T", 90)
    # «Не вказано» теж можна зберегти
    cleared = client.put("/api/account/settings", headers=driver, json={"connectorType": None})
    assert cleared.json()["connectorType"] is None


@pytest.mark.parametrize(
    "body",
    [
        {"language": "xx"},
        {"theme": "night"},
        {"theme": None},
        {"city": "atlantis"},
        {"notifications": {"muted": ["unknown"]}},
        {"maxPowerKw": 0},
    ],
)
def test_wrong_settings_rejected(client, login, body):
    assert client.put("/api/account/settings", headers=login("driver"), json=body).status_code == 422


def test_password_change_kills_old_tokens(client, login):
    old = login("driver")
    wrong = {"current": "не той", "new": "новий-пароль"}
    assert client.post("/api/account/password", headers=old, json=wrong).json()["code"] == "wrongPassword"

    body = {"current": "demo1234", "new": "новий-пароль"}
    token = client.post("/api/account/password", headers=old, json=body).json()["token"]
    assert client.get("/api/auth/me", headers=old).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    login_data = {"email": "driver@evshare.test", "password": "новий-пароль"}
    assert client.post("/api/auth/login", json=login_data).status_code == 200


def test_phone_confirmation(client, login, fake_clock):
    driver = login("driver")
    path = "/api/account/phone"
    assert client.post(f"{path}/code", headers=driver).json()["code"] == "phoneMissing"

    profile = {"name": "Олена", "batteryKwh": 60, "phone": "+380 67 123 45 67"}
    client.put("/api/auth/me", headers=driver, json=profile)
    code = client.post(f"{path}/code", headers=driver).json()["code"]
    wrong = "000000" if code != "000000" else "111111"
    assert client.post(f"{path}/verify", headers=driver, json={"code": wrong}).status_code == 422
    assert client.post(f"{path}/verify", headers=driver, json={"code": code}).json()["phoneVerified"]
    # Код одноразовий, а новий номер треба підтверджувати знову
    assert client.post(f"{path}/verify", headers=driver, json={"code": code}).status_code == 422
    changed = client.put("/api/auth/me", headers=driver, json=profile | {"phone": "+380501112233"})
    assert not changed.json()["phoneVerified"]

    code = client.post(f"{path}/code", headers=driver).json()["code"]
    fake_clock.forward(minutes=10)
    assert client.post(f"{path}/verify", headers=driver, json={"code": code}).status_code == 422


def test_profile_saves_car(client, login):
    owner = login("owner")
    body = {"name": "Андрій", "batteryKwh": 77, "carBrand": "Škoda", "carModel": "Enyaq", "maxPowerKw": 135}
    saved = client.put("/api/auth/me", headers=owner, json=body).json()
    assert (saved["carBrand"], saved["carModel"], saved["maxPowerKw"]) == ("Škoda", "Enyaq", 135)


# ---------- Аватарка ----------


@pytest.mark.parametrize("content, extension", [(PNG, "png"), (JPG, "jpg"), (WEBP, "webp")])
def test_avatar_upload(client, login, content, extension):
    url = client.put("/api/account/avatar", headers=login("driver"), content=content).json()["avatarUrl"]
    assert url.endswith(extension)
    assert client.get(url).content == content


def test_new_avatar_replaces_file_and_can_be_deleted(client, login):
    driver = login("driver")
    first = client.put("/api/account/avatar", headers=driver, content=PNG).json()["avatarUrl"]
    second = client.put("/api/account/avatar", headers=driver, content=JPG).json()["avatarUrl"]
    assert client.get(first).status_code == 404
    assert client.delete("/api/account/avatar", headers=driver).json()["avatarUrl"] is None
    assert client.get(second).status_code == 404


def test_bad_avatars_rejected(client, login):
    driver = login("driver")
    before = set(settings.upload_dir.iterdir())

    def code(content):
        return client.put("/api/account/avatar", headers=driver, content=content).json()["code"]

    assert code(b"<svg onload=alert(1)>") == "badImage"
    assert code(b"") == "badImage"
    assert code(PNG + b"0" * AVATAR_MAX_BYTES) == "fileTooBig"
    assert client.put("/api/account/avatar", content=PNG).status_code == 401
    assert set(settings.upload_dir.iterdir()) == before


def test_avatar_of_exactly_two_megabytes_is_allowed(client, login):
    content = PNG.ljust(AVATAR_MAX_BYTES, b"0")
    assert client.put("/api/account/avatar", headers=login("driver"), content=content).status_code == 200
