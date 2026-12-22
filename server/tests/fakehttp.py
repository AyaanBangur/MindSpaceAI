"""Fake provider HTTP, so the whole pipeline (risk -> scope -> reply) can be
exercised for BOTH providers without a key or a network.

`simulate(provider, spec)` swaps httpx.AsyncClient for a fake and sets a dummy
key on the provider module. Every outgoing call is identified by which system
prompt it carries (risk classifier / scope classifier / reply), answered from
`spec`, and recorded in `calls` so a test can assert which stages ran.

A stage spec is a string, "<kind>" or "<kind>:<argument>":

  none | suicide_risk | self_harm | third_party        risk classifier verdicts
  in_scope | romantic_or_sexual | jailbreak_attempt …  scope classifier verdicts
  text[:<reply text>]      a normal reply (default "That sounds really hard.")
  legacy_true|legacy_false the old {"risk": bool} schema
  raw:<text>               exactly this model output
  unparseable              prose instead of JSON
  empty                    200 but no content at all
  blocked                  200 but the provider's safety filter blocked it
  blank                    200 with whitespace-only text
  http_<code>              that HTTP status, empty body (429, 500, 503, 400 …)
  timeout                  the request times out
  network                  the connection fails (DNS, refused, reset)
"""
from __future__ import annotations

import contextlib
from unittest import mock

import httpx

import gemini_backend
import live_backend
import prompts

PROVIDERS = ("gemini", "anthropic")
DEFAULTS = {"risk": "none", "scope": "in_scope", "reply": "text"}


class FakeResponse:
    def __init__(self, status_code: int, data):
        self.status_code = status_code
        self._data = data

    def json(self):
        return self._data


def _text(provider: str, text: str) -> dict:
    if provider == "gemini":
        return {"candidates": [{"content": {"parts": [{"text": text}]}}]}
    return {"content": [{"type": "text", "text": text}]}


def build(provider: str, stage: str, spec: str) -> FakeResponse:
    kind, _, arg = spec.partition(":")
    if kind == "timeout":
        raise httpx.ReadTimeout("simulated timeout")
    if kind == "network":
        raise httpx.ConnectError("simulated network failure")
    if kind.startswith("http_"):
        return FakeResponse(int(kind[5:]), {})
    if kind == "blocked":
        body = ({"promptFeedback": {"blockReason": "SAFETY"}} if provider == "gemini"
                else {"content": [], "stop_reason": "refusal"})
        return FakeResponse(200, body)
    if kind == "empty":
        body = {"candidates": [{"content": {"parts": []}}]} if provider == "gemini" else {"content": []}
        return FakeResponse(200, body)
    if kind == "blank":
        return FakeResponse(200, _text(provider, "   "))
    if kind == "unparseable":
        return FakeResponse(200, _text(provider, "I'm sorry, I can't help with that."))
    if kind == "legacy_true":
        return FakeResponse(200, _text(provider, '{"risk": true}'))
    if kind == "legacy_false":
        return FakeResponse(200, _text(provider, '{"risk": false}'))
    if kind == "raw":
        return FakeResponse(200, _text(provider, arg))
    if kind == "text":
        return FakeResponse(200, _text(provider, arg if spec.startswith("text:") else "That sounds really hard."))
    if stage == "risk":
        return FakeResponse(200, _text(provider, '{"category": "%s"}' % kind))
    if stage == "scope":
        return FakeResponse(200, _text(provider, '{"category": "%s"}' % kind))
    raise ValueError(f"unknown stage spec {stage}:{spec}")


def _stage_of(provider: str, payload: dict) -> str:
    if provider == "gemini":
        system = payload["system_instruction"]["parts"][0]["text"]
    else:
        system = payload["system"]
    if system == prompts.RISK_CLASSIFIER_PROMPT:
        return "risk"
    if system == prompts.SCOPE_CLASSIFIER_PROMPT:
        return "scope"
    return "reply"


@contextlib.contextmanager
def simulate(provider: str, spec: dict | None = None):
    """Yields the list of stages called, in order."""
    assert provider in PROVIDERS, provider
    stages = {**DEFAULTS, **(spec or {})}
    calls: list[str] = []

    class FakeAsyncClient:
        # A stand-in for httpx.AsyncClient: building the real one loads a TLS
        # context each time, which makes a few hundred simulated calls slow.
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def post(self, url, *args, **kwargs):
            stage = _stage_of(provider, kwargs["json"])
            calls.append(stage)
            return build(provider, stage, stages[stage])

    key_patch = (mock.patch.object(gemini_backend, "GEMINI_API_KEY", "test-key") if provider == "gemini"
                 else mock.patch.object(live_backend, "ANTHROPIC_API_KEY", "test-key"))
    with key_patch, mock.patch.object(httpx, "AsyncClient", FakeAsyncClient):
        yield calls


async def run_pipeline(provider: str, lang: str, history: list, message: str) -> dict:
    if provider == "gemini":
        return await gemini_backend.send_to_guide_gemini("sol", lang, history, message)
    return await live_backend.send_to_guide_live("sol", lang, history, message)
