"""HTTP routes for accounts and saved chats (see accounts.py for the storage).

Sign-in is a random token in an HttpOnly cookie. The page JavaScript never
sees it, so a script injected into a page cannot steal the session. Because a
cookie is sent automatically, every state-changing request is also checked:
if the browser says which site it came from (the Origin header) and that site
is not one we allow (origins.py), the request is refused, so another website
cannot make a signed-in person's browser save, rename or delete things.

Privacy: the logs get event names only, never a username, password, title or
message.
"""
from __future__ import annotations

import logging
import os
import time
from collections import defaultdict, deque
from typing import Any, Optional

from fastapi import APIRouter, Path, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

import accounts
import origins

log = logging.getLogger("uvicorn.error")
router = APIRouter()

COOKIE_NAME = "ms_session"
# Behind https, set COOKIE_SECURE=1. If the page and this API are on different
# *sites* (not just different subdomains), also set COOKIE_SAMESITE=none.
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "").lower() in ("1", "true", "yes")
COOKIE_SAMESITE = os.environ.get("COOKIE_SAMESITE", "lax").lower()
TRUST_PROXY = os.environ.get("TRUST_PROXY", "").lower() in ("1", "true", "yes")

SIGNUPS_PER_HOUR_PER_IP = 8
LOGIN_ATTEMPTS_PER_5MIN_PER_IP = 30
LOGIN_FAILURES_PER_15MIN = 6        # per (address, username) pair
RECOVERY_ATTEMPTS_PER_HOUR_PER_IP = 20
RECOVERY_FAILURES_PER_HOUR = 5      # per (address, username) pair


class _Window:
    """Sliding-window counter in memory (fine for one process)."""

    def __init__(self, limit: int, seconds: int):
        self.limit, self.seconds = limit, seconds
        self._hits: dict[str, deque] = defaultdict(deque)

    def _trim(self, key: str) -> deque:
        q, now = self._hits[key], time.monotonic()
        while q and now - q[0] > self.seconds:
            q.popleft()
        return q

    def full(self, key: str) -> bool:
        return len(self._trim(key)) >= self.limit

    def add(self, key: str) -> None:
        self._trim(key).append(time.monotonic())
        if len(self._hits) > 10000:
            for k in [k for k in self._hits if not self._trim(k)]:
                self._hits.pop(k, None)

    def clear(self) -> None:
        self._hits.clear()


_signups = _Window(SIGNUPS_PER_HOUR_PER_IP, 3600)
_logins = _Window(LOGIN_ATTEMPTS_PER_5MIN_PER_IP, 300)
_failures = _Window(LOGIN_FAILURES_PER_15MIN, 900)
_recoveries = _Window(RECOVERY_ATTEMPTS_PER_HOUR_PER_IP, 3600)
_recovery_failures = _Window(RECOVERY_FAILURES_PER_HOUR, 3600)


def reset_limits() -> None:
    for w in (_signups, _logins, _failures, _recoveries, _recovery_failures):
        w.clear()


def _client_ip(request: Request) -> str:
    if TRUST_PROXY:
        fwd = request.headers.get("x-forwarded-for", "")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


# ---------------------------------------------------------------- helpers

def _json(payload: dict[str, Any], status: int = 200) -> JSONResponse:
    return JSONResponse(payload, status_code=status, headers={"Cache-Control": "no-store"})


def _error(status: int, code: str) -> JSONResponse:
    return _json({"error": code}, status)


def _origin_ok(request: Request) -> bool:
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return True
    origin = request.headers.get("origin")
    return origin is None or origins.is_allowed(origin)


def _set_session_cookie(response: JSONResponse, token: str) -> None:
    response.set_cookie(
        COOKIE_NAME, token, max_age=accounts.SESSION_DAYS * 86400, httponly=True,
        secure=COOKIE_SECURE, samesite=COOKIE_SAMESITE, path="/",
    )


def _clear_session_cookie(response: JSONResponse) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", secure=COOKIE_SECURE, httponly=True, samesite=COOKIE_SAMESITE)


def current_user(request: Request) -> Optional[dict[str, Any]]:
    """The signed-in user, or None. A state-changing request from a site we do
    not allow is treated as signed out, whatever cookie it carries."""
    if not _origin_ok(request):
        return None
    return accounts.user_for_token(request.cookies.get(COOKIE_NAME))


def _signed_in(request: Request) -> tuple[Optional[dict[str, Any]], Optional[JSONResponse]]:
    if not _origin_ok(request):
        return None, _error(403, "forbidden_origin")
    user = accounts.user_for_token(request.cookies.get(COOKIE_NAME))
    if user is None:
        return None, _error(401, "unauthorized")
    return user, None


# ---------------------------------------------------------------- auth

class Credentials(BaseModel):
    username: str = Field(max_length=64)
    password: str = Field(max_length=256)


class Recover(BaseModel):
    username: str = Field(max_length=64)
    recoveryCode: str = Field(max_length=64)
    newPassword: str = Field(max_length=256)


class PasswordOnly(BaseModel):
    password: str = Field(max_length=256)


@router.post("/auth/signup")
def signup(body: Credentials, request: Request):
    if not _origin_ok(request):
        return _error(403, "forbidden_origin")
    ip = _client_ip(request)
    if _signups.full(ip):
        return _error(429, "too_many_attempts")
    _signups.add(ip)
    try:
        user = accounts.create_user(body.username, body.password)
    except accounts.AccountError as e:
        return _error(409 if e.code == "username_taken" else 400, e.code)
    # The recovery code is shown to the person exactly once, here.
    response = _json({"user": {"username": user["username"]}, "recoveryCode": user["recovery_code"]}, 201)
    _set_session_cookie(response, accounts.create_session(user["id"]))
    log.info("auth event=signup_ok")
    return response


@router.post("/auth/login")
def login(body: Credentials, request: Request):
    if not _origin_ok(request):
        return _error(403, "forbidden_origin")
    ip = _client_ip(request)
    pair = f"{ip}|{body.username.strip().lower()}"
    if _logins.full(ip) or _failures.full(pair):
        log.info("auth event=login_blocked")
        return _error(429, "too_many_attempts")
    _logins.add(ip)
    user = accounts.authenticate(body.username, body.password)
    if user is None:
        _failures.add(pair)
        log.info("auth event=login_failed")
        return _error(401, "bad_credentials")
    response = _json({"user": {"username": user["username"]}})
    _set_session_cookie(response, accounts.create_session(user["id"]))
    log.info("auth event=login_ok")
    return response


@router.post("/auth/recover")
def recover(body: Recover, request: Request):
    """Forgot the password: username + recovery code + a new password. Signs
    in on success, ends every other sign-in, and returns a NEW recovery code."""
    if not _origin_ok(request):
        return _error(403, "forbidden_origin")
    ip = _client_ip(request)
    pair = f"{ip}|{body.username.strip().lower()}"
    if _recoveries.full(ip) or _recovery_failures.full(pair):
        log.info("auth event=recovery_blocked")
        return _error(429, "too_many_attempts")
    _recoveries.add(ip)
    try:
        user = accounts.reset_password(body.username, body.recoveryCode, body.newPassword)
    except accounts.AccountError as e:
        return _error(400, e.code)
    if user is None:
        _recovery_failures.add(pair)
        log.info("auth event=recovery_failed")
        return _error(401, "bad_recovery")
    response = _json({"user": {"username": user["username"]}, "recoveryCode": user["recovery_code"]})
    _set_session_cookie(response, accounts.create_session(user["id"]))
    log.info("auth event=recovery_ok")
    return response


@router.post("/auth/recovery-code")
def new_recovery_code(body: PasswordOnly, request: Request):
    """A fresh recovery code (the old one stops working). Needs the password."""
    user, err = _signed_in(request)
    if err:
        return err
    key = f"rc|{user['id']}"
    if _failures.full(key):
        return _error(429, "too_many_attempts")
    if accounts.authenticate(user["username"], body.password) is None:
        _failures.add(key)
        return _error(401, "bad_credentials")
    log.info("auth event=recovery_code_renewed")
    return _json({"recoveryCode": accounts.rotate_recovery_code(user["id"])})


@router.post("/auth/logout")
def logout(request: Request):
    if not _origin_ok(request):
        return _error(403, "forbidden_origin")
    accounts.end_session(request.cookies.get(COOKIE_NAME))
    response = _json({"ok": True})
    _clear_session_cookie(response)
    return response


@router.get("/auth/me")
def me(request: Request):
    user = accounts.user_for_token(request.cookies.get(COOKIE_NAME))
    return _json({"user": {"username": user["username"]} if user else None})


@router.post("/auth/delete")
def delete_account(body: PasswordOnly, request: Request):
    """Permanently deletes the account and every saved chat. Asks for the
    password again so a forgotten open tab cannot do it."""
    user, err = _signed_in(request)
    if err:
        return err
    if _failures.full(f"del|{user['id']}"):
        return _error(429, "too_many_attempts")
    if accounts.authenticate(user["username"], body.password) is None:
        _failures.add(f"del|{user['id']}")
        return _error(401, "bad_credentials")
    accounts.delete_user(user["id"])
    response = _json({"ok": True})
    _clear_session_cookie(response)
    log.info("auth event=account_deleted")
    return response


# ---------------------------------------------------------------- chats

_CHAT_ID = Path(max_length=32, pattern=r"^[A-Za-z0-9_-]+$")


class Rename(BaseModel):
    title: str = Field(max_length=400)


@router.get("/chats")
def list_chats(request: Request, q: Optional[str] = Query(default=None, max_length=60)):
    user, err = _signed_in(request)
    if err:
        return err
    return _json({"chats": accounts.list_chats(user["id"], q)})


@router.get("/chats/{chat_id}")
def get_chat(request: Request, chat_id: str = _CHAT_ID):
    user, err = _signed_in(request)
    if err:
        return err
    chat = accounts.get_chat(user["id"], chat_id)
    return _json({"chat": chat}) if chat else _error(404, "not_found")


@router.patch("/chats/{chat_id}")
def rename_chat(body: Rename, request: Request, chat_id: str = _CHAT_ID):
    user, err = _signed_in(request)
    if err:
        return err
    try:
        found = accounts.rename_chat(user["id"], chat_id, body.title)
    except accounts.AccountError as e:
        return _error(400, e.code)
    return _json({"ok": True}) if found else _error(404, "not_found")


@router.delete("/chats/{chat_id}")
def delete_chat(request: Request, chat_id: str = _CHAT_ID):
    user, err = _signed_in(request)
    if err:
        return err
    return _json({"ok": True}) if accounts.delete_chat(user["id"], chat_id) else _error(404, "not_found")


# ---------------------------------------------------------------- mood log

class MoodEntry(BaseModel):
    score: int = Field(ge=1, le=5)
    feelings: list[str] = Field(default_factory=list, max_length=12)


@router.post("/moods", status_code=201)
def add_mood(body: MoodEntry, request: Request):
    user, err = _signed_in(request)
    if err:
        return err
    try:
        accounts.add_mood(user["id"], body.score, body.feelings)
    except accounts.AccountError as e:
        return _error(400, e.code)
    return _json({"ok": True}, 201)


@router.get("/moods")
def list_moods(request: Request, days: int = Query(default=30, ge=1, le=365)):
    user, err = _signed_in(request)
    if err:
        return err
    return _json({"moods": accounts.list_moods(user["id"], days)})


@router.delete("/moods")
def clear_moods(request: Request):
    user, err = _signed_in(request)
    if err:
        return err
    accounts.clear_moods(user["id"])
    return _json({"ok": True})


# ---------------------------------------------------------------- safety plan
# The plan's words are never logged, only that it was saved or removed.

class SafetyPlan(BaseModel):
    plan: dict[str, Any]


@router.get("/safety-plan")
def get_safety_plan(request: Request):
    user, err = _signed_in(request)
    if err:
        return err
    return _json({"safetyPlan": accounts.get_safety_plan(user["id"])})


@router.put("/safety-plan")
def save_safety_plan(body: SafetyPlan, request: Request):
    user, err = _signed_in(request)
    if err:
        return err
    try:
        saved = accounts.save_safety_plan(user["id"], body.plan)
    except accounts.AccountError as e:
        return _error(400, e.code)
    log.info("plan event=saved")
    return _json({"safetyPlan": saved})


@router.delete("/safety-plan")
def delete_safety_plan(request: Request):
    user, err = _signed_in(request)
    if err:
        return err
    if not accounts.delete_safety_plan(user["id"]):
        return _error(404, "not_found")
    log.info("plan event=deleted")
    return _json({"ok": True})
