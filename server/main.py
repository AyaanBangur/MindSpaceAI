"""MindSpace — chat backend (Python/FastAPI).

Replaces the previous two-piece backend (assets/backend.js's client-side
mock + supabase/functions/chat/index.ts's Deno edge function) with a single
Python service. The frontend (assets/backend.js) now just POSTs every
message here; this process decides which of three paths handles it: the
local scripted mock, live Gemini, or live Claude — that decision used to
be split between the browser (mock) and Supabase (live), and now lives in
one place, in active_provider() below.

Accounts (accounts.py, accounts_api.py): signing in is optional. A signed-in
person's chats are saved and listed; everyone else's are not stored at all.

Every /chat response carries one of these statuses (see make_result in
prompts.py): ok, crisis, self_harm, third_party, out_of_scope, unavailable.

Run locally:
    cd server
    pip install -r requirements.txt
    cp .env.example .env          # then fill in GEMINI_API_KEY and/or
                                   # ANTHROPIC_API_KEY if you have one —
                                   # leave both unset to run the mock,
                                   # exactly like before
    uvicorn main:app --reload --port 8787

The site (served via .claude/launch.json's mindspace-static config, or any
static file server) then just needs this running alongside it.
"""
from __future__ import annotations

import logging
import os
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

load_dotenv(Path(__file__).parent / ".env")

import accounts
import accounts_api
import classifier
import gemini_backend
import live_backend
import origins
from prompts import make_result

log = logging.getLogger("uvicorn.error")

# ---------------------------------------------------------------
# Limits. Generous for a real person typing, tight enough that the
# endpoint can't be used as a free general-purpose LLM proxy.
# ---------------------------------------------------------------
MAX_MESSAGE_CHARS = 2000
MAX_HISTORY_ITEMS = 20          # most recent turns kept; older ones dropped
RATE_LIMIT_REQUESTS = int(os.environ.get("RATE_LIMIT_REQUESTS", "20"))
RATE_LIMIT_WINDOW_SECONDS = int(os.environ.get("RATE_LIMIT_WINDOW_SECONDS", "60"))
# Only trust X-Forwarded-For when running behind a proxy you control;
# otherwise anyone could spoof it to dodge the limit.
TRUST_PROXY = os.environ.get("TRUST_PROXY", "").lower() in ("1", "true", "yes")

app = FastAPI(title="MindSpace chat backend")

# CORS: which origins may call this API is defined once in origins.py (any
# localhost/127.0.0.1 port for development, plus whatever ALLOWED_ORIGINS
# lists; no wildcard). Credentials are allowed so the sign-in cookie works,
# which is also why the origin must never be a wildcard. A page opened
# straight from disk (file://) sends the origin "null" and is NOT allowed;
# serve the site over http.
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins.EXTRA_ORIGINS,
    allow_origin_regex=origins.LOCAL_ORIGIN_RE.pattern,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)
app.include_router(accounts_api.router)


class ChatRequest(BaseModel):
    guideId: str = Field(max_length=32)
    lang: str = Field(default="en", max_length=8)
    history: list[dict[str, Any]] = []
    message: str = Field(max_length=MAX_MESSAGE_CHARS)
    # Only used when signed in: the saved chat this message continues. Omit to
    # start a new saved chat.
    chatId: Optional[str] = Field(default=None, max_length=32)
    # A temporary chat is never saved, even when signed in (like a private window).
    temporary: bool = False

    @field_validator("history", mode="before")
    @classmethod
    def _clean_history(cls, v: Any) -> list[dict[str, Any]]:
        """Trim rather than reject: keep the most recent turns, only valid
        roles, string content, each capped in length."""
        if not isinstance(v, list):
            return []
        cleaned = []
        for m in v:
            if not isinstance(m, dict):
                continue
            role = m.get("role")
            content = m.get("content")
            if role in ("user", "assistant") and isinstance(content, str) and content.strip():
                cleaned.append({"role": role, "content": content[:MAX_MESSAGE_CHARS]})
        return cleaned[-MAX_HISTORY_ITEMS:]


class ChatResponse(BaseModel):
    status: str                 # ok | crisis | self_harm | third_party | out_of_scope | unavailable
    reply: Optional[str]
    risk_flag: bool             # kept for older clients: true only for "crisis"
    # Present only for a signed-in person: whether this exchange was saved,
    # and the chat it was saved in. Left out entirely when signed out, so
    # the anonymous response is exactly {status, reply, risk_flag}.
    saved: Optional[bool] = None
    chatId: Optional[str] = None


def active_provider() -> str:
    """Gemini takes priority when both keys happen to be set — this was a
    deliberate choice, not an accident, when Gemini support was added: the
    person configuring this server gets what they most recently asked for
    without needing a separate explicit provider switch. If you want
    Anthropic instead while a Gemini key is also present, unset
    GEMINI_API_KEY rather than relying on ordering."""
    if gemini_backend.GEMINI_API_KEY:
        return "gemini"
    if live_backend.ANTHROPIC_API_KEY:
        return "anthropic"
    return "mock"


# ---------------------------------------------------------------
# Per-IP sliding-window rate limit, in memory (fine for one process;
# use a shared store if you ever run several workers).
# ---------------------------------------------------------------
_hits: dict[str, deque] = defaultdict(deque)


def _client_ip(request: Request) -> str:
    if TRUST_PROXY:
        fwd = request.headers.get("x-forwarded-for", "")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _rate_limited(ip: str) -> bool:
    now = time.monotonic()
    q = _hits[ip]
    while q and now - q[0] > RATE_LIMIT_WINDOW_SECONDS:
        q.popleft()
    if len(q) >= RATE_LIMIT_REQUESTS:
        return True
    q.append(now)
    if len(_hits) > 10000:  # opportunistic cleanup of idle IPs
        for k in [k for k, d in _hits.items() if not d or now - d[-1] > RATE_LIMIT_WINDOW_SECONDS]:
            _hits.pop(k, None)
    return False


@app.exception_handler(RequestValidationError)
async def _validation_error(_: Request, __: RequestValidationError):
    # Generic body on purpose: FastAPI's default echoes the offending input
    # (i.e. the user's message) back in the error detail.
    return JSONResponse(status_code=422, content={"status": "unavailable", "reply": None, "risk_flag": False})


@app.get("/health")
def health():
    provider = active_provider()
    return {"status": "ok", "live": provider != "mock", "provider": provider}


@app.post("/chat", response_model=ChatResponse, response_model_exclude_unset=True)
async def chat(req: ChatRequest, request: Request):
    if not req.message or not req.message.strip():
        return ChatResponse(**make_result("ok", None))

    if _rate_limited(_client_ip(request)):
        log.info("chat status=rate_limited")
        return JSONResponse(status_code=429, content=make_result("unavailable"))

    user = await run_in_threadpool(accounts_api.current_user, request)
    provider = active_provider()
    started = time.monotonic()
    if provider == "gemini":
        result = await gemini_backend.send_to_guide_gemini(req.guideId, req.lang, req.history, req.message)
    elif provider == "anthropic":
        result = await live_backend.send_to_guide_live(req.guideId, req.lang, req.history, req.message)
    else:
        result = classifier.send_to_guide_mock(req.guideId, req.lang, req.message)

    response: dict[str, Any] = dict(result)
    # Signed in: keep the exchange. A message that was never answered
    # ("unavailable") is not kept: the person will retry it. Failing to save
    # never fails the chat; the person is told it was not saved.
    if user is not None and not req.temporary and result["status"] != "unavailable":
        try:
            saved = await run_in_threadpool(
                accounts.record_exchange, user["id"], req.chatId, req.guideId, req.lang, req.message, result
            )
            response.update(saved=True, chatId=saved["chatId"])
        except accounts.AccountError:
            response["saved"] = False
        except Exception:  # noqa: BLE001 - never lose a reply to a storage problem
            log.warning("chat save failed")
            response["saved"] = False

    # Privacy: log counters only — never the message, the reply, or the IP.
    log.info(
        "chat status=%s provider=%s lang=%s latency_ms=%d",
        result["status"], provider, req.lang, int((time.monotonic() - started) * 1000),
    )
    return response
