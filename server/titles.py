"""Automatic chat names for the sidebar ("Feeling anxious", "School stress").

No model call and no data leaves the server: a small keyword match over the
person's own messages picks a generic topic name. The names are deliberately
generic and never quote the person's words, because the sidebar can be seen by
anyone glancing at the screen. A chat whose messages match no topic gets no
title, and the page shows a dated fallback instead.

Data lives in data/title_topics.json (English and Spanish; other languages
match against the English keywords and fall back to English titles).
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Iterable, Optional

_DATA = json.loads((Path(__file__).parent / "data" / "title_topics.json").read_text(encoding="utf-8"))


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower().replace("\u2019", "'"))


def _keyword_regex(keywords: list[str]) -> re.Pattern:
    parts = []
    for kw in keywords:
        kw = _norm(kw)
        if kw.endswith("*"):
            parts.append(re.escape(kw[:-1]) + r"\w*")
        else:
            parts.append(re.escape(kw))
    return re.compile(r"(?<!\w)(?:" + "|".join(parts) + r")(?!\w)")


_TOPICS = [
    {
        "title": t["title"],
        "regex": {lang: _keyword_regex(words) for lang, words in t["keywords"].items()},
    }
    for t in _DATA["topics"]
]


def _title(table: dict, lang: str) -> str:
    return table.get(lang) or table["en"]


def auto_title(user_messages: Iterable[str], lang: str, statuses: Iterable[str] = ()) -> Optional[str]:
    """A generic topic name for a chat, or None when nothing matches.

    `statuses` are the guardrail outcomes seen in the chat; a flagged moment
    gets a neutral name that does not reveal what was said.
    """
    seen = set(statuses)
    if seen & {"crisis", "self_harm"}:
        return _title(_DATA["safety"]["hard_moment"], lang)
    if "third_party" in seen:
        return _title(_DATA["safety"]["worried"], lang)

    text = _norm(" ".join(user_messages))
    if not text.strip():
        return None
    best, best_score = None, 0
    for topic in _TOPICS:
        found: set[str] = set()
        for code in {lang, "en"}:
            rx = topic["regex"].get(code)
            if rx:
                found.update(m.group(0) for m in rx.finditer(text))
        if len(found) > best_score:  # strict: earlier topics win ties
            best, best_score = topic, len(found)
    return _title(best["title"], lang) if best else None
