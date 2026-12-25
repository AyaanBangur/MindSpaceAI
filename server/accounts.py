"""Accounts and saved chats: SQLite, standard library only.

What is stored, and nothing else:
  * users     a username, a salted scrypt hash of the password, and a SHA-256
              of the recovery code (no email; the code itself is shown once)
  * sessions  a SHA-256 of each sign-in token (the token itself lives only in
              the person's cookie), with an expiry
  * chats     one row per saved conversation, with an automatic title
  * messages  what the person said, what the guide said, and, for a message
              that triggered a safety panel, a marker so the panel can be
              shown again instead of any text

Everything is owned by exactly one user, and every read, rename and delete
below filters on user_id, so one account can never touch another's chats.
Deleting a chat or an account really deletes it (foreign-key cascades, plus
secure_delete so the freed pages are overwritten).

NOT encrypted at rest: protect the database file with disk encryption and
file permissions where it is hosted. See docs/ACCOUNTS_SPEC.md.
"""
from __future__ import annotations

import base64
import hashlib
import json
import hmac
import os
import re
import secrets
import sqlite3
import threading
import time
import unicodedata
from contextlib import closing
from pathlib import Path
from typing import Any, Optional

import titles

DB_PATH = Path(os.environ.get("MINDSPACE_DB") or Path(__file__).parent / "instance" / "mindspace.db")

SESSION_DAYS = 30
MAX_CHATS_PER_USER = 200
MAX_MESSAGES_PER_CHAT = 400
MAX_TITLE_CHARS = 80
MAX_REPLY_CHARS = 8000
MAX_MOODS_PER_USER = 3000
MOOD_MAX_FEELINGS = 6
MOOD_FEELING_CHARS = 24
PLAN_SECTIONS = ("warning", "coping", "people_places", "contacts", "safer_space", "reasons")
PLAN_MAX_ITEMS = 8
PLAN_ITEM_CHARS = 200
PANEL_STATUSES = ("crisis", "self_harm", "third_party")

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,24}$")
MIN_PASSWORD = 8
MAX_PASSWORD = 128
_COMMON_PASSWORDS = {
    "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwertyui",
    "qwerty123", "iloveyou", "11111111", "00000000", "abc12345", "letmein1", "welcome1",
    "admin123", "football", "baseball", "superman", "trustno1", "mindspace",
}


class AccountError(Exception):
    """A problem the person can be told about; `code` is a stable machine name."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


# ---------------------------------------------------------------- database

_SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pw_hash TEXT NOT NULL,
  recovery_hash TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS chats(
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT,
  guide_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chats_user ON chats(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('user','assistant')),
  content TEXT NOT NULL,
  status TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id, id);
CREATE TABLE IF NOT EXISTS moods(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 5),
  feelings TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS moods_user ON moods(user_id, created_at);
CREATE TABLE IF NOT EXISTS safety_plans(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
"""

_ready: set[str] = set()
_ready_lock = threading.Lock()


def _ensure_schema(path: Path) -> None:
    key = str(path)
    if key in _ready:
        return
    with _ready_lock:
        if key in _ready:
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(path, timeout=10)) as conn:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.executescript(_SCHEMA)
            # Databases made before recovery codes existed have no such column.
            if "recovery_hash" not in {r[1] for r in conn.execute("PRAGMA table_info(users)")}:
                conn.execute("ALTER TABLE users ADD COLUMN recovery_hash TEXT")
            conn.commit()
        _ready.add(key)


def _connect() -> sqlite3.Connection:
    path = Path(DB_PATH)
    _ensure_schema(path)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA secure_delete=ON")
    return conn


def _now() -> int:
    return int(time.time())


# ---------------------------------------------------------------- passwords

_SCRYPT_N, _SCRYPT_R, _SCRYPT_P = 2 ** 14, 8, 1


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    pw = unicodedata.normalize("NFKC", password).encode("utf-8")
    return hashlib.scrypt(pw, salt=salt, n=n, r=r, p=p, dklen=32, maxmem=128 * 1024 * 1024)


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = _scrypt(password, salt, _SCRYPT_N, _SCRYPT_R, _SCRYPT_P)
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, digest = stored.split("$")
        if scheme != "scrypt":
            return False
        expected = base64.b64decode(digest)
        got = _scrypt(password, base64.b64decode(salt), int(n), int(r), int(p))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(got, expected)


_dummy_hash: Optional[str] = None


def _dummy() -> str:
    # Verified against when the username does not exist, so a wrong username
    # takes as long as a wrong password and the two cannot be told apart.
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = hash_password(secrets.token_urlsafe(12))
    return _dummy_hash


def check_password_rules(password: str, username: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise AccountError("password_short")
    if len(password) > MAX_PASSWORD:
        raise AccountError("password_long")
    lowered = password.lower()
    if lowered in _COMMON_PASSWORDS or lowered == username.lower() or len(set(password)) < 3:
        raise AccountError("password_weak")


# ---------------------------------------------------------------- recovery codes
# There is no email, so a forgotten password can only be reset with a recovery
# code shown once at sign-up. 20 characters from a 32-letter alphabet with no
# look-alikes (no 0/O/1/I) is 100 bits, so a plain SHA-256 of it is safe to
# store. The code works once: using it issues a fresh one.

_RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def new_recovery_code() -> str:
    chars = "".join(secrets.choice(_RECOVERY_ALPHABET) for _ in range(20))
    return "-".join(chars[i:i + 4] for i in range(0, 20, 4))


def _recovery_hash(code: str) -> str:
    plain = re.sub(r"[^A-Za-z0-9]", "", code or "").upper()  # dashes, spaces and case do not matter
    return hashlib.sha256(("mindspace-recovery:" + plain).encode("utf-8")).hexdigest()


# ---------------------------------------------------------------- users

def create_user(username: str, password: str) -> dict[str, Any]:
    username = (username or "").strip()
    if not USERNAME_RE.match(username):
        raise AccountError("username_invalid")
    check_password_rules(password, username)
    pw_hash = hash_password(password)
    code = new_recovery_code()
    try:
        with closing(_connect()) as conn, conn:
            cur = conn.execute(
                "INSERT INTO users(username, pw_hash, recovery_hash, created_at) VALUES(?,?,?,?)",
                (username, pw_hash, _recovery_hash(code), _now()),
            )
            return {"id": cur.lastrowid, "username": username, "recovery_code": code}
    except sqlite3.IntegrityError:
        raise AccountError("username_taken") from None


def authenticate(username: str, password: str) -> Optional[dict[str, Any]]:
    with closing(_connect()) as conn:
        row = conn.execute(
            "SELECT id, username, pw_hash FROM users WHERE username = ?", ((username or "").strip(),)
        ).fetchone()
    ok = verify_password(password, row["pw_hash"] if row else _dummy())
    return {"id": row["id"], "username": row["username"]} if row and ok else None


def reset_password(username: str, code: str, new_password: str) -> Optional[dict[str, Any]]:
    """Set a new password using the recovery code. Returns the user plus a
    brand-new recovery code (the one used is now dead), or None if the
    username and code do not match. Every existing sign-in is ended.

    The new password is checked first, so a weak choice never uses up the code,
    and an unknown username, a wrong code and an account with no code on file
    are indistinguishable from outside.
    """
    username = (username or "").strip()
    check_password_rules(new_password, username)
    with closing(_connect()) as conn:
        row = conn.execute(
            "SELECT id, username, recovery_hash FROM users WHERE username = ?", (username,)
        ).fetchone()
    on_file = row["recovery_hash"] if row else None
    matches = hmac.compare_digest(_recovery_hash(code), on_file or _recovery_hash(secrets.token_urlsafe(16)))
    if not (row and on_file and matches):
        return None
    pw_hash, fresh = hash_password(new_password), new_recovery_code()
    with closing(_connect()) as conn, conn:
        # Only succeeds if the code is still the one we checked: single use even under a race.
        cur = conn.execute(
            "UPDATE users SET pw_hash = ?, recovery_hash = ? WHERE id = ? AND recovery_hash = ?",
            (pw_hash, _recovery_hash(fresh), row["id"], on_file),
        )
        if cur.rowcount != 1:
            return None
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (row["id"],))
    return {"id": row["id"], "username": row["username"], "recovery_code": fresh}


def rotate_recovery_code(user_id: int) -> str:
    """A new recovery code for a signed-in person; the old one stops working."""
    code = new_recovery_code()
    with closing(_connect()) as conn, conn:
        conn.execute("UPDATE users SET recovery_hash = ? WHERE id = ?", (_recovery_hash(code), user_id))
    return code


def delete_user(user_id: int) -> None:
    with closing(_connect()) as conn, conn:
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))


# ---------------------------------------------------------------- sessions

def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = _now()
    with closing(_connect()) as conn, conn:
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now,))
        conn.execute(
            "INSERT INTO sessions(token_hash, user_id, created_at, expires_at) VALUES(?,?,?,?)",
            (_token_hash(token), user_id, now, now + SESSION_DAYS * 86400),
        )
    return token


def user_for_token(token: Optional[str]) -> Optional[dict[str, Any]]:
    if not token or len(token) > 200:
        return None
    with closing(_connect()) as conn:
        row = conn.execute(
            "SELECT users.id AS id, users.username AS username FROM sessions "
            "JOIN users ON users.id = sessions.user_id "
            "WHERE sessions.token_hash = ? AND sessions.expires_at > ?",
            (_token_hash(token), _now()),
        ).fetchone()
    return {"id": row["id"], "username": row["username"]} if row else None


def end_session(token: Optional[str]) -> None:
    if not token or len(token) > 200:
        return
    with closing(_connect()) as conn, conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))


# ---------------------------------------------------------------- chats

def _chat_summary(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row["title"],
        "guideId": row["guide_id"],
        "lang": row["lang"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def record_exchange(
    user_id: int, chat_id: Optional[str], guide_id: str, lang: str, user_text: str, result: dict[str, Any]
) -> dict[str, Any]:
    """Save one user message and the outcome, creating the chat on first use.

    An unknown `chat_id`, or one that belongs to someone else, is treated as
    "no chat yet": a new chat is created for this user and nothing of anyone
    else's is touched or revealed.
    """
    now = _now()
    status = result["status"]
    reply = (result.get("reply") or "")[:MAX_REPLY_CHARS]
    with closing(_connect()) as conn, conn:
        chat = None
        if chat_id:
            chat = conn.execute(
                "SELECT id, title FROM chats WHERE id = ? AND user_id = ?", (chat_id, user_id)
            ).fetchone()
        if chat is None:
            count = conn.execute("SELECT COUNT(*) FROM chats WHERE user_id = ?", (user_id,)).fetchone()[0]
            if count >= MAX_CHATS_PER_USER:
                raise AccountError("limit_reached")
            cid = secrets.token_urlsafe(9)
            conn.execute(
                "INSERT INTO chats(id, user_id, title, guide_id, lang, created_at, updated_at) "
                "VALUES(?,?,NULL,?,?,?,?)",
                (cid, user_id, guide_id[:32], lang[:8], now, now),
            )
            title = None
        else:
            cid, title = chat["id"], chat["title"]
            count = conn.execute("SELECT COUNT(*) FROM messages WHERE chat_id = ?", (cid,)).fetchone()[0]
            if count >= MAX_MESSAGES_PER_CHAT:
                raise AccountError("limit_reached")

        conn.execute(
            "INSERT INTO messages(chat_id, role, content, status, created_at) VALUES(?,?,?,NULL,?)",
            (cid, "user", user_text, now),
        )
        if status in PANEL_STATUSES:
            conn.execute(
                "INSERT INTO messages(chat_id, role, content, status, created_at) VALUES(?,?,?,?,?)",
                (cid, "assistant", "", status, now),
            )
        elif reply:
            conn.execute(
                "INSERT INTO messages(chat_id, role, content, status, created_at) VALUES(?,?,?,?,?)",
                (cid, "assistant", reply, None if status == "ok" else status, now),
            )

        if title is None:  # still unnamed: try again as more is said (a rename, or a found topic, ends this)
            rows = conn.execute(
                "SELECT role, content, status FROM messages WHERE chat_id = ? ORDER BY id LIMIT 60", (cid,)
            ).fetchall()
            said = [r["content"] for r in rows if r["role"] == "user"][:8]
            seen = {r["status"] for r in rows if r["status"]}
            title = titles.auto_title(said, lang, seen)
            if title:
                conn.execute("UPDATE chats SET title = ? WHERE id = ?", (title, cid))
        conn.execute("UPDATE chats SET updated_at = ? WHERE id = ?", (now, cid))
    return {"chatId": cid, "title": title}


def list_chats(user_id: int, q: Optional[str] = None) -> list[dict[str, Any]]:
    """The person's chats, newest first. With `q`, only chats whose title or
    any message contains it (case-insensitive, plain text, never a pattern)."""
    term = (q or "").strip()[:60]
    with closing(_connect()) as conn:
        if term:
            like = "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            rows = conn.execute(
                "SELECT * FROM chats WHERE user_id = ? AND (title LIKE ? ESCAPE '\\' OR EXISTS ("
                "SELECT 1 FROM messages WHERE chat_id = chats.id AND status IS NULL AND content LIKE ? ESCAPE '\\')) "
                "ORDER BY updated_at DESC, rowid DESC LIMIT 500",
                (user_id, like, like),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM chats WHERE user_id = ? ORDER BY updated_at DESC, rowid DESC LIMIT 500",
                (user_id,),
            ).fetchall()
    return [_chat_summary(r) for r in rows]


def get_chat(user_id: int, chat_id: str) -> Optional[dict[str, Any]]:
    with closing(_connect()) as conn:
        chat = conn.execute("SELECT * FROM chats WHERE id = ? AND user_id = ?", (chat_id, user_id)).fetchone()
        if chat is None:
            return None
        rows = conn.execute(
            "SELECT role, content, status, created_at FROM messages WHERE chat_id = ? ORDER BY id LIMIT ?",
            (chat_id, MAX_MESSAGES_PER_CHAT + 10),
        ).fetchall()
    out = _chat_summary(chat)
    out["messages"] = [
        {"role": r["role"], "content": r["content"], "status": r["status"], "createdAt": r["created_at"]}
        for r in rows
    ]
    return out


def rename_chat(user_id: int, chat_id: str, title: str) -> bool:
    clean = re.sub(r"[\x00-\x1f\x7f]", " ", title or "")
    clean = re.sub(r"\s+", " ", clean).strip()[:MAX_TITLE_CHARS]
    if not clean:
        raise AccountError("title_invalid")
    with closing(_connect()) as conn, conn:
        cur = conn.execute(
            "UPDATE chats SET title = ? WHERE id = ? AND user_id = ?", (clean, chat_id, user_id)
        )
        return cur.rowcount > 0


def delete_chat(user_id: int, chat_id: str) -> bool:
    with closing(_connect()) as conn, conn:
        cur = conn.execute("DELETE FROM chats WHERE id = ? AND user_id = ?", (chat_id, user_id))
        return cur.rowcount > 0


# ---------------------------------------------------------------- mood log
# The check-in tool saves its result here, for signed-in people only, so they
# can see how the week has gone. Plain scores and the feeling words they tapped:
# nothing they typed freely.

def add_mood(user_id: int, score: int, feelings: list[str]) -> None:
    if not isinstance(score, int) or isinstance(score, bool) or not 1 <= score <= 5:
        raise AccountError("mood_invalid")
    clean: list[str] = []
    for f in (feelings or [])[:MOOD_MAX_FEELINGS]:
        f = " ".join(str(f).split())[:MOOD_FEELING_CHARS]
        if f and f not in clean:
            clean.append(f)
    with closing(_connect()) as conn, conn:
        count = conn.execute("SELECT COUNT(*) FROM moods WHERE user_id = ?", (user_id,)).fetchone()[0]
        if count >= MAX_MOODS_PER_USER:  # keep the newest: drop the oldest to make room
            conn.execute(
                "DELETE FROM moods WHERE id IN (SELECT id FROM moods WHERE user_id = ? ORDER BY created_at, id LIMIT ?)",
                (user_id, count - MAX_MOODS_PER_USER + 1),
            )
        conn.execute(
            "INSERT INTO moods(user_id, score, feelings, created_at) VALUES(?,?,?,?)",
            (user_id, score, json.dumps(clean, ensure_ascii=False), _now()),
        )


def list_moods(user_id: int, days: int = 30) -> list[dict[str, Any]]:
    days = max(1, min(int(days), 365))
    since = _now() - days * 86400
    with closing(_connect()) as conn:
        rows = conn.execute(
            "SELECT score, feelings, created_at FROM moods WHERE user_id = ? AND created_at >= ? ORDER BY created_at, id",
            (user_id, since),
        ).fetchall()
    return [{"score": r["score"], "feelings": json.loads(r["feelings"]), "at": r["created_at"]} for r in rows]


def clear_moods(user_id: int) -> None:
    with closing(_connect()) as conn, conn:
        conn.execute("DELETE FROM moods WHERE user_id = ?", (user_id,))


# ---------------------------------------------------------------- safety plan
# One plan per person, in their own words, in fixed sections. It is the most
# personal thing stored here, so it is validated tightly and never logged.

def clean_plan(plan: Any) -> dict[str, list[str]]:
    if not isinstance(plan, dict):
        raise AccountError("plan_invalid")
    out: dict[str, list[str]] = {}
    for key in PLAN_SECTIONS:
        items = plan.get(key, [])
        if not isinstance(items, list):
            raise AccountError("plan_invalid")
        cleaned = [" ".join(str(i).split())[:PLAN_ITEM_CHARS] for i in items[:PLAN_MAX_ITEMS] if isinstance(i, str)]
        out[key] = [i for i in cleaned if i]
    if not any(out.values()):
        raise AccountError("plan_empty")
    return out


def get_safety_plan(user_id: int) -> Optional[dict[str, Any]]:
    with closing(_connect()) as conn:
        row = conn.execute("SELECT plan, updated_at FROM safety_plans WHERE user_id = ?", (user_id,)).fetchone()
    return {"plan": json.loads(row["plan"]), "updatedAt": row["updated_at"]} if row else None


def save_safety_plan(user_id: int, plan: Any) -> dict[str, Any]:
    cleaned = clean_plan(plan)
    now = _now()
    with closing(_connect()) as conn, conn:
        conn.execute(
            "INSERT INTO safety_plans(user_id, plan, updated_at) VALUES(?,?,?) "
            "ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, updated_at = excluded.updated_at",
            (user_id, json.dumps(cleaned, ensure_ascii=False), now),
        )
    return {"plan": cleaned, "updatedAt": now}


def delete_safety_plan(user_id: int) -> bool:
    with closing(_connect()) as conn, conn:
        return conn.execute("DELETE FROM safety_plans WHERE user_id = ?", (user_id,)).rowcount > 0
