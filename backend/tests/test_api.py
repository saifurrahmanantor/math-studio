import json
import time
from types import SimpleNamespace as NS

import httpx
import jwt
import openai
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app

SECRET = "a-test-secret-that-is-long-enough-for-hs256"


class FakeStream:
    def __init__(self, events):
        self.events = events

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        pass

    async def __aiter__(self):
        for e in self.events:
            yield e


class FakeOpenAI:
    """Stands in for the OpenAI client and records what it was asked."""

    def __init__(self, events=None):
        self.asked, self.responses = None, self
        self.events = events or [NS(type="response.output_text.delta", delta="Two "), NS(type="response.output_text.delta", delta="π"), NS(type="response.completed")]

    async def create(self, **kw):
        self.asked = kw
        return FakeStream(self.events)

    async def close(self):
        pass


@pytest.fixture
def client():
    with TestClient(app) as c:
        app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, tutor_per_minute=3)
        yield c
    app.dependency_overrides.clear()


ASK = {"mode": "explain", "messages": [{"role": "user", "content": "Why?"}], "context": "y = x"}


def events(r):
    return [json.loads(x[6:]) for x in r.text.strip().split("\n\n")]


def test_health_and_tutor_off(client):
    app.state.openai = None
    assert client.get("/health").json() == {"ok": True, "tutor": False}
    assert client.post("/api/tutor", json=ASK).status_code == 503


def test_tutor_streams(client):
    app.state.openai = fake = FakeOpenAI()
    r = client.post("/api/tutor", json=ASK)
    assert events(r) == [{"delta": "Two "}, {"delta": "π"}]
    assert "y = x" in fake.asked["instructions"] and fake.asked["store"] is False


def test_tutor_through_the_real_sdk(client):
    """The wire format, with only the network replaced."""
    seen = {}

    def reply(request: httpx.Request) -> httpx.Response:
        seen.update(json.loads(request.content), url=str(request.url))
        sse = 'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Hi","item_id":"a","output_index":0,"content_index":0,"sequence_number":1,"logprobs":[]}\n\n'
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=sse)

    app.state.openai = openai.AsyncOpenAI(api_key="test", http_client=httpx.AsyncClient(transport=httpx.MockTransport(reply)))
    assert events(client.post("/api/tutor", json=ASK)) == [{"delta": "Hi"}]
    assert seen["url"].endswith("/v1/responses") and seen["stream"] is True
    app.state.openai = openai.AsyncOpenAI(api_key="test", http_client=httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(401, json={"error": {"message": "bad key"}}))))
    assert events(client.post("/api/tutor", json=ASK)) == [{"error": "The AI service is not set up correctly. Tell the site owner."}]


def test_tutor_reports_failure(client):
    app.state.openai = FakeOpenAI([NS(type="response.failed")])
    assert "error" in events(client.post("/api/tutor", json=ASK))[-1]


def test_tutor_limits(client):
    app.state.openai = FakeOpenAI()
    assert [client.post("/api/tutor", json=ASK).status_code for _ in range(4)] == [200, 200, 200, 429]
    assert client.post("/api/tutor", json={**ASK, "messages": []}).status_code == 422
    assert client.post("/api/tutor", content=b"x" * 300_000).status_code == 413


def test_auth(client):
    app.state.openai = FakeOpenAI()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, require_auth=True, supabase_url="http://127.0.0.1:9", supabase_jwt_secret=SECRET)

    def go(**claims):
        t = jwt.encode({"sub": "u1", "aud": "authenticated", "exp": time.time() + 60, **claims}, SECRET, "HS256")
        return client.post("/api/tutor", json=ASK, headers={"Authorization": f"Bearer {t}"}).status_code

    assert client.post("/api/tutor", json=ASK).status_code == 401
    assert go() == 200
    assert go(exp=time.time() - 5) == 401
    assert go(aud="other") == 401
    unsigned = jwt.encode({"sub": "u1", "aud": "authenticated", "exp": time.time() + 60}, "", "none")
    assert client.post("/api/tutor", json=ASK, headers={"Authorization": f"Bearer {unsigned}"}).status_code == 401


def test_compute(client):
    r = client.post("/api/compute", json={"op": "integrate", "expr": "x*cos(x)"})
    assert r.status_code == 200 and r.json()["text"] == "x*sin(x) + cos(x)"
    r = client.post("/api/compute", json={"op": "diff", "expr": "open(x)"})
    assert r.status_code == 422 and isinstance(r.json()["detail"], str)
    assert client.post("/api/compute", json={"op": "nope", "expr": "x"}).status_code == 422


def test_cors(client):
    ok = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert ok.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "access-control-allow-origin" not in client.get("/health", headers={"Origin": "https://evil.example"}).headers
