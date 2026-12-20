"""
API tests: run the real FastAPI app against a temporary SQLite database.
They check the end-to-end rules: login, ownership, and event validation.
"""
import os
import tempfile

os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def register(client, email):
    r = client.post("/api/auth/register", json={"name": "Test", "email": email, "password": "password123"})
    assert r.status_code == 201
    return {"Authorization": "Bearer " + r.json()["token"]}


def test_full_flow(client):
    h = register(client, "owner@test.com")
    site = client.post("/api/websites", json={"name": "zVerse", "domain": "zverse.app"}, headers=h).json()
    assert site["tracking_id"].startswith("ZL-") and site["tracking_id"] in site["snippet"]

    batch = {"site": site["tracking_id"], "v": "visitor-0001", "s": "session-0001", "tz": "Asia/Kolkata",
             "events": [{"type": "pageview", "path": "/", "url": "https://zverse.app/",
                         "ref": "https://www.google.com/"},
                        {"type": "click", "path": "/", "x": 50.0, "y": 300, "el": "button#enroll", "txt": "Enroll"}]}
    ok = client.post("/api/collect", json=batch, headers={**UA, "Origin": "https://zverse.app"})
    assert ok.status_code == 204

    ov = client.get(f"/api/sites/{site['id']}/overview", headers=h).json()
    assert ov["kpis"]["pageviews"] == 1 and ov["kpis"]["sessions"] == 1
    src = client.get(f"/api/sites/{site['id']}/sources", headers=h).json()
    assert src["channels"][0]["key"] == "search"
    aud = client.get(f"/api/sites/{site['id']}/audience", headers=h).json()
    assert aud["countries"][0]["key"] == "IN"


def test_event_from_wrong_domain_is_rejected(client):
    h = register(client, "domain@test.com")
    site = client.post("/api/websites", json={"name": "zForge", "domain": "zforge.app"}, headers=h).json()
    batch = {"site": site["tracking_id"], "v": "visitor-0002", "s": "session-0002",
             "events": [{"type": "pageview", "path": "/"}]}
    r = client.post("/api/collect", json=batch, headers={**UA, "Origin": "https://evil.example"})
    assert r.status_code == 403


def test_unknown_tracking_id_and_bad_body(client):
    r = client.post("/api/collect", json={"site": "ZL-NOPE", "v": "visitor-0003", "s": "session-0003",
                                          "events": [{"type": "pageview"}]}, headers=UA)
    assert r.status_code == 400
    assert client.post("/api/collect", content=b"not json", headers=UA).status_code == 400


def test_users_cannot_see_each_others_websites(client):
    a = register(client, "a@test.com")
    b = register(client, "b@test.com")
    site = client.post("/api/websites", json={"name": "Private"}, headers=a).json()
    assert client.get(f"/api/sites/{site['id']}/overview", headers=b).status_code == 404
    assert client.get(f"/api/sites/{site['id']}/overview").status_code == 401
