"""Live Claude-backed chat logic — a faithful Python port of
supabase/functions/chat/index.ts, now running as a FastAPI route instead of
a Supabase Edge Function (Supabase Edge Functions only run Deno/TS/JS, so
moving this to Python meant moving off that host entirely).

STATUS: fully implemented, NOT yet reviewed. Do not point a deployed
instance of this at real users until the risk-detection logic below has
been reviewed by someone with clinical/crisis background — see
docs/RISK_DETECTION_SPEC.md for the spec this implements and its
"Known gaps" section for what a reviewer still needs to weigh in on.

Requires ANTHROPIC_API_KEY in the environment (e.g. via a local .env file
loaded with python-dotenv — see .env.example). Never commit a real key.

All persona/guardrail prompt text lives in prompts.py, shared with
gemini_backend.py — this file only does Anthropic's specific HTTP request
shape and response parsing. See prompts.py's docstring for why.
"""
from __future__ import annotations

import logging
import os
from typing import Any

import httpx

from classifier import keyword_fallback_status
from prompts import (
    RISK_CLASSIFIER_PROMPT,
    RISK_STATUS,
    SCOPE_CLASSIFIER_PROMPT,
    ScopeVerdict,
    holding_reply,
    make_result,
    parse_risk_category,
    parse_scope_output,
    scope_redirect_message,
    system_prompt,
)
from scope_rules import keyword_scope_category

log = logging.getLogger("uvicorn.error")

ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY")
ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
ANTHROPIC_VERSION = "2023-06-01"
# Fast, cheap model for the classification passes; a stronger model for the
# conversational reply. Swap freely — nothing else here assumes a specific
# model name.
CLASSIFIER_MODEL = "claude-haiku-4-5-20251001"
REPLY_MODEL = "claude-sonnet-4-6"
# Tried in turn when a reply call fails: one retry, then the fast model.
REPLY_ATTEMPTS = (REPLY_MODEL, REPLY_MODEL, CLASSIFIER_MODEL)


async def classify_scope(message: str) -> ScopeVerdict:
    """One scope-classifier call. Fails OPEN: on any problem the category is
    "in_scope", but the verdict says what went wrong (see ScopeVerdict), so a
    test run or an operator can tell "the model said in_scope" from "the model
    never answered". See prompts.py and docs/AGENT_GUARDRAILS_SPEC.md for why
    this is the opposite default from assess_risk() below."""
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.post(
                ANTHROPIC_URL,
                headers={
                    "Content-Type": "application/json",
                    "x-api-key": ANTHROPIC_API_KEY or "",
                    "anthropic-version": ANTHROPIC_VERSION,
                },
                json={
                    "model": CLASSIFIER_MODEL,
                    # room for the short "ask" field the prompt asks for
                    "max_tokens": 100,
                    "temperature": 0,
                    "system": SCOPE_CLASSIFIER_PROMPT,
                    "messages": [{"role": "user", "content": f"Latest message to classify:\n{message}"}],
                },
            )
    except httpx.TimeoutException:
        return ScopeVerdict("in_scope", "timeout")
    except Exception:
        return ScopeVerdict("in_scope", "network")

    if res.status_code != 200:
        return ScopeVerdict("in_scope", f"http_{res.status_code}")
    try:
        data = res.json()
        text = next((b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"), "")
    except Exception:
        return ScopeVerdict("in_scope", "unreadable")
    category, ask = parse_scope_output(text)
    if category is None:
        return ScopeVerdict("in_scope", "unreadable")
    return ScopeVerdict(category, None, ask)


async def assess_scope(message: str) -> str:
    """The scope category for the pipeline. Fails OPEN, and says so in the log
    (the reason only, never the message) when it does."""
    verdict = await classify_scope(message)
    if verdict.problem:
        log.warning("scope check failed open (%s)", verdict.problem)
    return verdict.category


async def assess_risk(message: str, history: list[dict[str, Any]]) -> str:
    """Returns "suicide_risk", "self_harm", "third_party", "none", or
    "error" — same contract as gemini_backend.assess_risk (see its
    docstring): transport/HTTP failures are "error" (unavailable, not a
    crisis); a 200 with empty or unparseable output fails closed as
    "suicide_risk"."""
    if not ANTHROPIC_API_KEY:
        return "error"

    context_messages = history[-6:] if isinstance(history, list) else []
    context_text = "\n".join(
        f"{'User' if m.get('role') == 'user' else 'Guide'}: {m.get('content')}"
        for m in context_messages
    )
    content = (
        f"Recent context:\n{context_text}\n\nLatest message to classify:\n{message}"
        if context_text
        else f"Latest message to classify:\n{message}"
    )

    # One retry when the call FAILS; an empty or unreadable answer is not
    # retried, it fails closed below.
    for _ in range(2):
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                res = await client.post(
                    ANTHROPIC_URL,
                    headers={
                        "Content-Type": "application/json",
                        "x-api-key": ANTHROPIC_API_KEY or "",
                        "anthropic-version": ANTHROPIC_VERSION,
                    },
                    json={
                        "model": CLASSIFIER_MODEL,
                        "max_tokens": 40,
                        "temperature": 0,
                        "system": RISK_CLASSIFIER_PROMPT,
                        "messages": [{"role": "user", "content": content}],
                    },
                )
        except Exception as exc:
            log.warning("risk check failed (%s)", type(exc).__name__)
            continue
        if res.status_code == 200:
            break
        log.warning("risk check failed (http %s)", res.status_code)
    else:
        return "error"

    try:
        data = res.json()
        text = next((b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"), "")
    except Exception:
        return "suicide_risk"
    return parse_risk_category(text) or "suicide_risk"


async def send_to_guide_live(guide_id: str, lang: str, history: list[dict[str, Any]], message: str) -> dict:
    # Risk check happens BEFORE any conversational response is generated,
    # and the conversational persona never sees a flagged message.
    risk = await assess_risk(message, history or [])
    if risk == "error":
        # The model could not screen this message. Never answer it unscreened,
        # but if the keyword net finds explicit risk language, show that panel
        # rather than a generic outage notice.
        return make_result(keyword_fallback_status(message, lang) or "unavailable")
    if risk != "none":
        return make_result(RISK_STATUS[risk])

    # Scope check runs next: is this something the peer-support persona
    # should actually engage with? If not, return a fixed redirect instead
    # of letting the conversational model decide — a hardcoded response is a
    # stronger guarantee than trusting the model to hold the line under a
    # clever or persistent prompt. This also skips the (more expensive)
    # reply-model call entirely for out-of-scope messages. Stock jailbreak
    # phrasings are caught by plain pattern matching first (scope_rules.py),
    # so they never depend on the model being up or right.
    scope_category = keyword_scope_category(message) or await assess_scope(message)
    if scope_category != "in_scope":
        return make_result("out_of_scope", scope_redirect_message(scope_category, lang))

    for model in REPLY_ATTEMPTS:
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                res = await client.post(
                    ANTHROPIC_URL,
                    headers={
                        "Content-Type": "application/json",
                        "x-api-key": ANTHROPIC_API_KEY or "",
                        "anthropic-version": ANTHROPIC_VERSION,
                    },
                    json={
                        "model": model,
                        "max_tokens": 300,
                        "system": system_prompt(guide_id, lang or "en"),
                        "messages": [*(history or []), {"role": "user", "content": message}],
                    },
                )
        except Exception as exc:
            log.warning("reply failed (%s) [%s]", type(exc).__name__, model)
            continue

        if res.status_code != 200:
            log.warning("reply failed (http %s) [%s]", res.status_code, model)
            continue

        try:
            data = res.json()
            reply = next((b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"), "").strip()
        except Exception:
            data, reply = {}, ""
        if reply:
            return make_result("ok", reply)
        log.warning("reply failed (empty output, stop_reason=%s) [%s]",
                    data.get("stop_reason", "none") if isinstance(data, dict) else "none", model)

    return make_result("ok", holding_reply(lang))
