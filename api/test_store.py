"""Run only against a disposable test database."""

import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import agents
import httpx
from fastapi.testclient import TestClient
from agents import style
from main import app, db, origin


def test_orders():
    assert os.environ.get("TEST_DB") == "yes"
    with TestClient(app, headers={"Origin": origin}, base_url=origin) as c:

        def stock():
            return c.get("/api/shop").json()["products"][0]["stock"]

        def signup():
            response = c.post(
                "/api/auth",
                json={
                    "email": str(uuid.uuid4()) + "@example.org",
                    "password": "a-long-test-value",
                    "signup": True,
                },
            )
            assert response.status_code == 200

        signup()
        assert c.get("/api/orders").json() == []
        start = stock()
        body = {
            "id": str(uuid.uuid4()),
            "payment": "COD",
            "name": "Sample User",
            "phone": "555 133 134",
            "address": "44 Example Lane",
            "items": [{"id": 0, "qty": 1}],
        }
        assert c.post("/api/orders", json={**body, "total": 1}).status_code == 422
        assert (
            c.post(
                "/api/orders",
                json={**body, "items": body["items"] + [{"id": 555, "qty": 1}]},
            ).status_code
            == 409
        )
        assert stock() == start

        def buy(_):
            return c.post("/api/orders", json=body).status_code

        with ThreadPoolExecutor(2) as pool:
            assert list(pool.map(buy, range(2))) == [200, 200]
        assert stock() == start - 1
        assert c.get("/api/orders").json()[0]["total"] == 649
        assert c.post("/api/logout", json={}).status_code == 200
        signup()
        assert c.get("/api/orders").json() == []
        with db() as conn:
            conn.execute("DELETE FROM orders WHERE id=%s", (body["id"],))
            conn.execute("UPDATE products SET stock=stock+1 WHERE id=0")


def test_stylist(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    items = [
        dict(id=i, name="lamp", category="Lighting", price=40, stock=i)
        for i in range(4)
    ]
    assert style("lamp under $70", items)["ids"] == [1]
    assert style("lamp under $10", items)["ids"] == []


def test_gemini_request(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-test")
    captured = {}

    def post(url, **kwargs):
        captured.update(url=url, **kwargs)
        return httpx.Response(
            200,
            json={
                "interaction": {
                    "steps": [
                        {
                            "type": "model_output",
                            "content": [{"type": "text", "text": '{"ok": true}'}],
                        }
                    ]
                }
            },
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(agents.httpx, "post", post)

    assert agents.generate("Return an object.", {"value": 1}) == {"ok": True}
    assert captured["url"] == (
        "https://generativelanguage.googleapis.com/v1beta/interactions"
    )
    assert captured["headers"] == {"x-goog-api-key": "test-key"}
    assert captured["json"]["model"] == "gemini-test"
    assert captured["json"]["input"] == '{"value": 1}'
    assert captured["json"]["store"] is False


def test_model_budget(monkeypatch):
    monkeypatch.setattr(
        agents, "generate", lambda *_: {"ids": [88, 1, 1, 2], "note": "A warm pair."}
    )
    items = [
        dict(id=i, name="Lamp", category="Lighting", price=40, stock=2)
        for i in range(3)
    ]
    assert style("Under $65", items)["ids"] == [1]


def test_restock():
    from agents import replenish

    with patch("agents.generate", return_value=None):
        plan = replenish([dict(name="Chair", stock=2, sold=5)])
        assert plan["plan"][0]["suggested"] == 8


def test_chat_context(monkeypatch):
    import main

    monkeypatch.setattr(
        main, "products", lambda: [dict(id=1, stock=2), dict(id=2, stock=0)]
    )

    def reply(_, data):
        assert data["recent"] == ["Shopper: walnut lamps"]
        return {"note": "Try this one.", "ids": [1, 2, 1, 99]}

    monkeypatch.setattr(agents, "generate", reply)
    result = main.chat(
        main.Conversation(query="smaller?", messages=["Shopper: walnut lamps"])
    )
    assert result == dict(note="Try this one.", ids=[1], ai=True)
