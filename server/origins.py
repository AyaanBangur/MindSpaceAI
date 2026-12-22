"""Which browser origins may call this API.

One definition, used twice: the CORS middleware in main.py (what a page may
*read*) and the cookie-session checks in accounts_api.py (what may *act as a
signed-in person*). Any localhost / 127.0.0.1 port is allowed for local
development; anything else must be listed in ALLOWED_ORIGINS
(comma-separated, e.g. "https://mindspace.example.com"). There is no wildcard.
"""
from __future__ import annotations

import os
import re

EXTRA_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
LOCAL_ORIGIN_RE = re.compile(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$")


def is_allowed(origin: str) -> bool:
    return origin in EXTRA_ORIGINS or bool(LOCAL_ORIGIN_RE.match(origin))
