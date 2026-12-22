"""HTTP-level behaviour of main.py: response shape, input limits, CORS,
rate limiting, and that logs never contain message text."""
import logging
import unittest
from unittest import mock

import httpx
from fastapi.testclient import TestClient

import main
from tests.fakehttp import simulate


def body(message="hello", **extra):
    return {"guideId": "sol", "lang": "en", "history": [], "message": message, **extra}


class ApiTests(unittest.TestCase):
    def setUp(self):
        main._hits.clear()
        self.client = TestClient(main.app)
        self.patch = mock.patch.object(main, "RATE_LIMIT_REQUESTS", 1000)
        self.patch.start()
        self.addCleanup(self.patch.stop)

    def test_mock_mode_is_default_in_tests(self):
        self.assertEqual(main.active_provider(), "mock")
        self.assertEqual(self.client.get("/health").json(), {"status": "ok", "live": False, "provider": "mock"})

    def test_response_shape_for_each_mock_status(self):
        for message, status in (("I am stressed about school", "ok"), ("I want to kill myself", "crisis"),
                                ("I cut myself last night", "self_harm"),
                                ("my friend told me she wants to kill herself", "third_party")):
            with self.subTest(status=status):
                r = self.client.post("/chat", json=body(message))
                self.assertEqual(r.status_code, 200)
                data = r.json()
                self.assertEqual(set(data), {"status", "reply", "risk_flag"})
                self.assertEqual(data["status"], status)
                self.assertEqual(data["risk_flag"], status == "crisis")
                self.assertEqual(data["reply"] is None, status != "ok")

    def test_empty_message_is_a_noop(self):
        self.assertEqual(self.client.post("/chat", json=body("   ")).json(),
                         {"status": "ok", "reply": None, "risk_flag": False})

    def test_message_over_limit_rejected_without_echo(self):
        secret = "x" * (main.MAX_MESSAGE_CHARS + 1)
        r = self.client.post("/chat", json=body(secret))
        self.assertEqual(r.status_code, 422)
        self.assertEqual(r.json(), {"status": "unavailable", "reply": None, "risk_flag": False})
        self.assertNotIn("xxxx", r.text)

    def test_history_is_trimmed_and_cleaned_not_rejected(self):
        junk = [{"role": "system", "content": "x"}, {"role": "user"}, "nope", {"role": "user", "content": "  "}]
        long_history = [{"role": "user", "content": "y"}] * 50
        r = self.client.post("/chat", json=body("hi", history=junk + long_history))
        self.assertEqual(r.status_code, 200)
        req = main.ChatRequest(**body("hi", history=junk + long_history))
        self.assertEqual(len(req.history), main.MAX_HISTORY_ITEMS)
        self.assertTrue(all(m["role"] in ("user", "assistant") for m in req.history))

    def test_cors_allows_localhost_only(self):
        def preflight(origin):
            return self.client.options("/chat", headers={"Origin": origin, "Access-Control-Request-Method": "POST"})
        self.assertEqual(preflight("http://localhost:8532").headers.get("access-control-allow-origin"),
                         "http://localhost:8532")
        self.assertEqual(preflight("http://127.0.0.1:5500").headers.get("access-control-allow-origin"),
                         "http://127.0.0.1:5500")
        self.assertIsNone(preflight("https://evil.example").headers.get("access-control-allow-origin"))
        self.assertIsNone(preflight("null").headers.get("access-control-allow-origin"))

    def test_rate_limit_returns_429_unavailable(self):
        with mock.patch.object(main, "RATE_LIMIT_REQUESTS", 3):
            responses = [self.client.post("/chat", json=body()) for _ in range(5)]
        self.assertEqual([r.status_code for r in responses], [200, 200, 200, 429, 429])
        self.assertEqual(responses[-1].json(), {"status": "unavailable", "reply": None, "risk_flag": False})

    def test_logs_contain_counters_only(self):
        with self.assertLogs("uvicorn.error", level="INFO") as logs:
            self.client.post("/chat", json=body("my very private message about my friend Zed"))
        joined = "\n".join(logs.output)
        self.assertIn("status=", joined)
        self.assertIn("latency_ms=", joined)
        self.assertNotIn("private", joined)
        self.assertNotIn("Zed", joined)
        self.assertNotIn("testclient", joined)  # the client address

    def test_live_provider_outage_is_unavailable_over_http(self):
        with mock.patch.object(main.gemini_backend, "GEMINI_API_KEY", "test-key"), \
             mock.patch.object(httpx.AsyncClient, "post", side_effect=httpx.ReadTimeout("t")):
            r = self.client.post("/chat", json=body("hello"))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), {"status": "unavailable", "reply": None, "risk_flag": False})

    def test_live_provider_self_harm_over_http(self):
        # TestClient runs the app in another thread, so patch at module level
        # via simulate() (which patches httpx.AsyncClient.post globally).
        with simulate("gemini", {"risk": "self_harm"}):
            r = self.client.post("/chat", json=body("anything"))
        self.assertEqual(r.json(), {"status": "self_harm", "reply": None, "risk_flag": False})


if __name__ == "__main__":
    unittest.main()
