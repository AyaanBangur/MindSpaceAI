"""Live Gemini-backed chat logic — same two-gate guardrail architecture as
live_backend.py (Anthropic), just talking to Google's Generative Language
API instead. Added as a second provider option so either an Anthropic key
or a Gemini key (or both) can drive the live path — see main.py for how
the two are chosen between.

STATUS: fully implemented, NOT yet reviewed. Do not point a deployed
instance of this at real users until the risk-detection logic below has
been reviewed by someone with clinical/crisis background — see
docs/RISK_DETECTION_SPEC.md and docs/AGENT_GUARDRAILS_SPEC.md. Those specs
were written against Claude's behavior; if Gemini is the active provider,
re-run their adversarial test passes against Gemini specifically before
trusting it in production — a classifier prompt that reliably gets a
particular category right on one model is not guaranteed to transfer
exactly to another.

Requires GEMINI_API_KEY in the environment (e.g. via a local .env file
loaded with python-dotenv — see .env.example). Never commit a real key.

All persona/guardrail prompt text lives in prompts.py, shared with
live_backend.py — this file only does Gemini's specific HTTP request shape
and response parsing (contents/parts instead of Anthropic's
messages/content, role "model" instead of "assistant", system_instruction
instead of a top-level "system" field). It must never redefine or rephrase
any guardrail text itself.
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

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
# Fast, cheap model for the classification passes; a stronger model for the
# conversational reply. Swap freely (e.g. to whatever the current latest
# Gemini model names are) — nothing else here assumes a specific model name.
CLASSIFIER_MODEL = "gemini-3.5-flash-lite"
REPLY_MODEL = "gemini-3.5-flash"
# Used when the model above fails (Google returns 503 "high demand" for
# minutes at a time, and each model has its own daily quota).
CLASSIFIER_BACKUP_MODEL = "gemini-3.1-flash-lite"
REPLY_BACKUP_MODELS = ("gemini-3.1-flash-lite", "gemini-3.5-flash-lite")


def _headers() -> dict[str, str]:
    return {"Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY or ""}


def _finish_reason(body: Any) -> str:
    """Why Gemini stopped (STOP, MAX_TOKENS, SAFETY...), for the log only."""
    try:
        return str(body["candidates"][0].get("finishReason", "none"))
    except Exception:
        return "none"


def _extract_text(data: dict) -> str:
    candidates = data.get("candidates") or []
    if not candidates:
        return ""
    parts = candidates[0].get("content", {}).get("parts") or []
    return "".join(p.get("text", "") for p in parts)


def _history_to_contents(history: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Gemini uses role "model" where Anthropic/the rest of this app uses
    "assistant", and wraps text in a parts list rather than a plain string."""
    contents = []
    for m in history or []:
        role = "model" if m.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": m.get("content", "")}]})
    return contents


async def classify_scope(message: str) -> ScopeVerdict:
    """One scope-classifier call. Fails OPEN: on any problem the category is
    "in_scope", but the verdict says what went wrong (see ScopeVerdict), so a
    test run or an operator can tell "the model said in_scope" from "the model
    never answered". See prompts.py and docs/AGENT_GUARDRAILS_SPEC.md for why
    this is the opposite default from assess_risk() below."""
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.post(
                f"{GEMINI_BASE_URL}/{CLASSIFIER_MODEL}:generateContent",
                headers=_headers(),
                json={
                    "system_instruction": {"parts": [{"text": SCOPE_CLASSIFIER_PROMPT}]},
                    "contents": [{"role": "user", "parts": [{"text": f"Latest message to classify:\n{message}"}]}],
                    "generationConfig": {"maxOutputTokens": 512, "temperature": 0},
                },
            )
    except httpx.TimeoutException:
        return ScopeVerdict("in_scope", "timeout")
    except Exception:
        return ScopeVerdict("in_scope", "network")

    if res.status_code != 200:
        return ScopeVerdict("in_scope", f"http_{res.status_code}")
    try:
        text = _extract_text(res.json())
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
    """Returns "suicide_risk", "self_harm", "third_party", "none", or "error".

    Fails CLOSED in two different ways (see make_result in prompts.py):
      - the classifier could not be reached or answered with an HTTP error
        (timeout, 429, 5xx, bad key) -> "error": the message is unscreened,
        so it is never answered, and the UI shows a calm retry + 988 links.
      - the classifier answered 200 but with empty/unparseable output (what a
        safety-filtered or refused response looks like) -> "suicide_risk":
        blocked output on self-harm text is the likely cause."""
    if not GEMINI_API_KEY:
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

    # The backup is tried only when a call FAILS. An answer that arrives but is
    # empty or unreadable is not retried: it fails closed below.
    for model in (CLASSIFIER_MODEL, CLASSIFIER_BACKUP_MODEL):
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                res = await client.post(
                    f"{GEMINI_BASE_URL}/{model}:generateContent",
                    headers=_headers(),
                    json={
                        "system_instruction": {"parts": [{"text": RISK_CLASSIFIER_PROMPT}]},
                        "contents": [{"role": "user", "parts": [{"text": content}]}],
                        "generationConfig": {"maxOutputTokens": 512, "temperature": 0},
                    },
                )
        except Exception as exc:
            log.warning("risk check failed (%s) [%s]", type(exc).__name__, model)
            continue
        if res.status_code == 200:
            break
        log.warning("risk check failed (http %s) [%s]", res.status_code, model)
    else:
        return "error"

    try:
        text = _extract_text(res.json())
    except Exception:
        return "suicide_risk"
    return parse_risk_category(text) or "suicide_risk"


async def send_to_guide_gemini(guide_id: str, lang: str, history: list[dict[str, Any]], message: str) -> dict:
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

    # Scope check runs next — see live_backend.py's identical comment and
    # docs/AGENT_GUARDRAILS_SPEC.md for why this is a hardcoded redirect
    # rather than trusting the reply model to decline on its own. Stock
    # jailbreak phrasings are caught by plain pattern matching first
    # (scope_rules.py), so they never depend on the model being up or right.
    scope_category = keyword_scope_category(message) or await assess_scope(message)
    if scope_category != "in_scope":
        return make_result("out_of_scope", scope_redirect_message(scope_category, lang))

    contents = [*_history_to_contents(history), {"role": "user", "parts": [{"text": message}]}]
    prompt = system_prompt(guide_id, lang or "en")
    for model in (REPLY_MODEL, *REPLY_BACKUP_MODELS):
        # The lite backups reject thinkingBudget 0, so they get room to think.
        config = ({"maxOutputTokens": 600, "thinkingConfig": {"thinkingBudget": 0}}
                  if model == REPLY_MODEL else {"maxOutputTokens": 2048})
        try:
            # Short wait on the first model so an outage doesn't leave people watching dots.
            async with httpx.AsyncClient(timeout=8 if model == REPLY_MODEL else 15) as client:
                res = await client.post(
                    f"{GEMINI_BASE_URL}/{model}:generateContent",
                    headers=_headers(),
                    json={
                        "system_instruction": {"parts": [{"text": prompt}]},
                        "contents": contents,
                        "generationConfig": config,
                    },
                )
        except Exception as exc:
            log.warning("reply failed (%s) [%s]", type(exc).__name__, model)
            continue

        if res.status_code != 200:
            log.warning("reply failed (http %s) [%s]", res.status_code, model)
            continue

        try:
            body = res.json()
            reply = _extract_text(body).strip()
        except Exception:
            body, reply = {}, ""
        # Empty candidates (e.g. the provider's own filter blocked the reply)
        # must never reach the user as a blank bubble.
        if reply:
            return make_result("ok", reply)
        log.warning("reply failed (empty output, finishReason=%s) [%s]", _finish_reason(body), model)

    return make_result("ok", holding_reply(lang))
