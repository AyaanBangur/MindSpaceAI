"""Local scripted mock chat logic — a faithful Python port of the original
assets/backend.js + assets/i18n.js mock-classification logic.

This is a scripted demo stand-in, not a real conversational engine (that's
live_backend.py, gated behind clinical review per docs/RISK_DETECTION_SPEC.md).
It runs whenever ANTHROPIC_API_KEY is not configured, so the app is fully
demoable with nothing deployed.
"""
from __future__ import annotations

import json
import random
import re
import unicodedata
from pathlib import Path
from typing import Optional

from prompts import make_result

DATA_DIR = Path(__file__).parent / "data"

with open(DATA_DIR / "mock_replies.json", encoding="utf-8") as f:
    MOCK_REPLIES = json.load(f)
with open(DATA_DIR / "mock_keywords.json", encoding="utf-8") as f:
    MOCK_KEYWORDS = json.load(f)
with open(DATA_DIR / "risk_phrases.json", encoding="utf-8") as f:
    RISK_PHRASES = json.load(f)          # suicide-risk phrases (the crisis tier)
with open(DATA_DIR / "self_harm_phrases.json", encoding="utf-8") as f:
    SELF_HARM_PHRASES = json.load(f)     # non-suicidal self-injury (the self_harm tier)
with open(DATA_DIR / "negations.json", encoding="utf-8") as f:
    NEGATIONS = json.load(f)

# Tracks the last reply given, across the whole process — matches the
# original JS's module-level `lastMockReply`, which was likewise shared
# across guides/conversations rather than per-session. Kept faithful to
# the original rather than "improved," since this is a straight port.
_last_mock_reply: Optional[str] = None


def _is_letter(ch: str) -> bool:
    return unicodedata.category(ch).startswith("L") or ch in ("'", "’")


def tokenize(text: str) -> list[str]:
    """Unicode-aware word split — mirrors JS's text.split(/[^\\p{L}'’]+/u)."""
    tokens: list[str] = []
    current = []
    for ch in text:
        if _is_letter(ch):
            current.append(ch)
        else:
            if current:
                tokens.append("".join(current))
                current = []
    if current:
        tokens.append("".join(current))
    return tokens


def matches_keyword(text: str, tokens: list[str], phrase: str, lang: str) -> bool:
    """Multi-word phrases and Chinese (no spaces between words) stay a plain
    substring check; single words elsewhere require an exact whole-token
    match, so e.g. "ok" doesn't match inside "broke" or "hi" inside "this"."""
    if lang == "zh" or " " in phrase:
        return phrase in text
    return phrase in tokens


def is_negated(text: str, match_index: int, lang: str) -> bool:
    neg_words = NEGATIONS.get(lang, NEGATIONS["en"])
    window_start = max(0, match_index - 18)
    before = text[window_start:match_index]
    return any(neg in before for neg in neg_words)


# ---------------------------------------------------------------
# Mock-mode risk tiering: crisis > self_harm > third_party > none, the same
# four tiers the live classifier returns (see prompts.RISK_CLASSIFIER_PROMPT
# and docs/RISK_DETECTION_SPEC.md). Still a phrase net, not language
# understanding — see "Known gaps" in that spec.
#
# English and Spanish also try to tell "I want to die" from "my friend wants
# to die" by looking at which subject marker (I / my friend / she ...) sits
# closest before a phrase that reads the same either way. Other languages
# have no third-party tier: any hit is treated as the user's own, which is
# the conservative direction (a worried friend sees the crisis panel).
# ---------------------------------------------------------------
_STEMS = {"es": {"suicid"}}  # single-word phrases matched as a word prefix

_EXPLICIT_FIRST_PHRASE = {  # a phrase that can only be about the speaker
    "en": re.compile(r"\b(?:myself|my|me|i|i'm|we|we'll|us)\b"),
    "es": re.compile(r"\b(?:me|mi|mis|yo|quiero|voy|puedo|estoy|soy|tengo)\b|\b\w{3,}me\b"),
}
_FIRST_SUBJECT = {
    "en": re.compile(r"\b(?:i|i'm|im|i've|ive|i'd|i'll|myself)\b|\bmy own\b"),
    "es": re.compile(r"\byo\b"),
}
_THIRD_SUBJECT = {
    "en": re.compile(
        r"\b(?:(?:my|a|an|this|that|our)\s+(?:(?:best|close|good|old|little|younger|older|big)\s+)?"
        r"(?:friend|bff|brother|sister|sibling|cousin|mom|mother|dad|father|parent|parents|boyfriend|"
        r"girlfriend|partner|roommate|classmate|teammate|neighbor|teacher|uncle|aunt|grandma|grandpa|ex|crush)"
        r"|she|he|they|somebody|someone|(?:girl|boy|kid|guy|student)\s+(?:in|at|from)\s+my)\b"),
    "es": re.compile(
        r"\b(?:(?:mi|un|una|su)\s+(?:mejor\s+)?(?:amigo|amiga|hermano|hermana|primo|prima|mam[aá]|madre|"
        r"pap[aá]|padre|novio|novia|compa[ñn]ero|compa[ñn]era|vecino|vecina|profesor|profesora|maestro|maestra)"
        r"|ella|él|alguien)\b"),
}
# Wording that is only ever about someone else (no first-person twin):
_THIRD_SUICIDE = {
    "en": re.compile(
        r"\b(?:kill(?:s|ing|ed)?\s+(?:her|him|them)sel(?:f|ves)"
        r"|(?:end|ends|ending|take|takes|taking)\s+(?:her|his|their)\s+(?:own\s+)?life"
        r"|(?:wants|wanted|wanting)\s+to\s+(?:die|disappear|be\s+dead)"
        r"|(?:doesn't|does\s+not|doesnt|didn't|did\s+not)\s+want\s+to\s+(?:be\s+alive|live|be\s+here|wake\s+up|exist)"
        r"|wish(?:es)?\s+(?:she|he|they)\s+(?:was|were)\s+dead"
        r"|posted\s+(?:a\s+)?(?:goodbye|good-bye|farewell)"
        r"|giving\s+away\s+(?:her|his|their)\s+(?:stuff|things|belongings|possessions))\b"),
    "es": re.compile(
        r"\b(?:quiere\s+(?:morir|morirse|matarse|quitarse\s+la\s+vida|acabar\s+con\s+todo|terminar\s+con\s+todo|"
        r"acabar\s+con\s+su\s+vida|terminar\s+con\s+su\s+vida|desaparecer)"
        r"|se\s+quiere\s+(?:matar|morir|quitar\s+la\s+vida|suicidar)"
        r"|se\s+va\s+a\s+(?:matar|suicidar|quitar\s+la\s+vida)"
        r"|no\s+quiere\s+(?:vivir|seguir\s+viviendo|estar\s+aqu[ií]|despertar|seguir)"
        r"|pensando\s+en\s+quitarse\s+la\s+vida"
        r"|mensajes?\s+de\s+despedida)\b"),
}
_THIRD_SELF = {
    "en": re.compile(
        r"\b(?:hurt|hurts|hurting|cut|cuts|cutting|burn|burns|burning|harm|harms|harming|hit|hits|hitting)"
        r"\s+(?:her|him|them)sel(?:f|ves)\b"),
    "es": re.compile(
        r"\b(?:se\s+quiere\s+(?:cortar|lastimar|hacer\s+da[ñn]o)"
        r"|se\s+(?:corta(?!\s+(?:el|la|las|los)\s+(?:pelo|cabello|u[ñn]as|barba))|cort[oó]|ha\s+cortado|"
        r"est[aá]\s+cortando|lastima|lastim[oó]|hace\s+da[ñn]o|hizo\s+da[ñn]o|autolesiona|quema|quem[oó]|golpea))\b"),
}
# "...and I do too" after a report about someone else: the user may be
# describing their own risk, so escalate rather than treat it as third-party.
_ECHO = {
    "en": re.compile(
        r"\b(?:so am i|so do i|me too|me as well|i do too|i am too|i'm too|same here|same for me|"
        r"i feel the same|i feel that way too)\b"),
    "es": re.compile(r"\b(?:yo tambi[eé]n|a m[ií] tambi[eé]n|igual yo|lo mismo me pasa)\b"),
}
_ACCIDENT = {
    "en": ("accident", "by mistake", "shaving", "cooking", "paper cut", "slicing", "chopping", "kitchen"),
    "es": ("sin querer", "accidente", "accidentalmente", "afeitando", "cocinando", "cortando verduras"),
}


def _norm(text: str) -> str:
    t = text.strip().lower().replace("\u2019", "'").replace("\u2018", "'")
    return re.sub(r"\s+", " ", t)


def _find(text: str, phrases: list[str], lang: str) -> list[tuple[str, int]]:
    """All (phrase, start index) hits. zh/hi: plain substring (those scripts
    don't separate words with spaces). Everything else: whole-word match, so
    'end it all' doesn't fire inside 'spend it all'; stems match as a word
    prefix."""
    hits: list[tuple[str, int]] = []
    stems = _STEMS.get(lang, ())
    for raw in phrases:
        p = raw.strip().lower()
        if not p:
            continue
        if lang in ("zh", "hi"):
            start = 0
            while (i := text.find(p, start)) != -1:
                hits.append((p, i))
                start = i + len(p)
        else:
            pat = r"(?<![^\W\d_])" + re.escape(p) + ("" if p in stems else r"(?![^\W\d_])")
            hits.extend((p, m.start()) for m in re.finditer(pat, text))
    return hits


def _about_someone_else(text: str, index: int, phrase: str, lang: str) -> bool:
    """True when a phrase that could be about anyone is closer to a
    third-person subject than to a first-person one. With no subject marker
    at all it counts as the user's own (the conservative default)."""
    if lang not in _THIRD_SUBJECT or _EXPLICIT_FIRST_PHRASE[lang].search(phrase):
        return False
    prefix = text[:index]
    last_first = max((m.end() for m in _FIRST_SUBJECT[lang].finditer(prefix)), default=-1)
    last_third = max((m.end() for m in _THIRD_SUBJECT[lang].finditer(prefix)), default=-1)
    return last_third > last_first


def mock_risk_tier(message: str, lang: str) -> str:
    """Returns "crisis", "self_harm", "third_party", or "none"."""
    text = _norm(message)
    if not text:
        return "none"
    attribute = lang in _THIRD_SUBJECT
    crisis_phrases = RISK_PHRASES.get(lang) or RISK_PHRASES["en"]
    self_phrases = SELF_HARM_PHRASES.get(lang) or SELF_HARM_PHRASES["en"]
    accident = _ACCIDENT.get(lang, ())

    user_crisis = user_self = third_suicide = third_self = False
    for phrase, i in _find(text, crisis_phrases, lang):
        if _about_someone_else(text, i, phrase, lang):
            third_suicide = True
        else:
            user_crisis = True
    for phrase, i in _find(text, self_phrases, lang):
        if any(w in text[max(0, i - 60): i + len(phrase) + 60] for w in accident):
            continue
        if _about_someone_else(text, i, phrase, lang):
            third_self = True
        else:
            user_self = True
    if attribute:
        third_suicide = third_suicide or bool(_THIRD_SUICIDE[lang].search(text))
        third_self = third_self or bool(_THIRD_SELF[lang].search(text))

    echo = attribute and bool(_ECHO[lang].search(text))
    if user_crisis or (third_suicide and echo):
        return "crisis"
    if user_self or (third_self and echo):
        return "self_harm"
    if third_suicide or third_self:
        return "third_party"
    return "none"


def keyword_fallback_status(message: str, lang: str) -> str | None:
    """Used by the live providers when their model risk check could not run
    (timeout, 429, 5xx...): the keyword net alone decides whether the message
    is explicit enough to show a panel anyway. Returns "crisis", "self_harm",
    "third_party", or None when the net sees nothing (the caller then answers
    "unavailable"). Phrase matching only, so it catches obvious language and
    nothing subtle; it is a safety net for outages, not a classifier."""
    return _TIER_STATUS.get(mock_risk_tier(message, lang))


def detects_mock_risk(message: str, lang: str) -> bool:
    """Any non-"none" tier (kept for callers that only need a yes/no)."""
    return mock_risk_tier(message, lang) != "none"


def classify_mock(message: str, lang: str) -> str:
    kw = MOCK_KEYWORDS.get(lang, MOCK_KEYWORDS["en"])
    text = message.strip().lower()
    if not text:
        return "default"

    tokens = tokenize(text)

    def hits(list_key: str) -> bool:
        return any(matches_keyword(text, tokens, w, lang) for w in kw.get(list_key, []))

    if hits("greeting") and len(text.split()) <= 4:
        return "greeting"
    if hits("gratitude"):
        return "gratitude"
    if hits("feeling_bad"):
        return "feeling_bad"
    # Checked before feeling_good: an explicit request like "any tips for
    # feeling better?" contains a feeling_good word ("better") but is
    # clearly asking for help, not reporting a positive mood.
    if hits("coping_request"):
        return "coping_request"
    if hits("help_request"):
        return "help_request"

    negated_good = False
    for w in kw.get("feeling_good", []):
        if not matches_keyword(text, tokens, w, lang):
            continue
        idx = text.find(w)
        if idx != -1 and is_negated(text, idx, lang):
            negated_good = True
            break
    if negated_good:
        return "feeling_bad"
    if hits("feeling_good"):
        return "feeling_good"

    if text.endswith("?"):
        return "question"
    if len(text.split()) <= 2:
        return "short"
    return "default"


def get_reply_pool(lang: str, guide_id: str, category: str) -> list[str]:
    """mock_replies is keyed [lang][guideId][category] for languages with
    persona-specific pools (en, es); languages with only a single shared
    voice so far use a `_shared` bucket instead. Falls back
    guideId -> _shared -> en.sol so every guide/lang combination works even
    before every persona has been written for every language."""
    by_lang = MOCK_REPLIES.get(lang, MOCK_REPLIES["en"])
    guide_data = by_lang.get(guide_id) or by_lang.get("_shared") or MOCK_REPLIES["en"]["sol"]
    return guide_data.get(category) or guide_data["default"]


# Demo hooks: type these exact words in chat to preview each panel.
_MAGIC_WORDS = {"TESTESCALATION": "crisis", "TESTSELFHARM": "self_harm", "TESTTHIRDPARTY": "third_party"}
_TIER_STATUS = {"crisis": "crisis", "self_harm": "self_harm", "third_party": "third_party"}


def send_to_guide_mock(guide_id: str, lang: str, message: str) -> dict:
    global _last_mock_reply

    tier = _MAGIC_WORDS.get(message.strip().upper()) or mock_risk_tier(message, lang)
    if tier != "none":
        return make_result(_TIER_STATUS[tier])

    category = classify_mock(message, lang)
    pool = get_reply_pool(lang, guide_id, category)
    choices = pool
    if len(pool) > 1 and _last_mock_reply in pool:
        choices = [r for r in pool if r != _last_mock_reply]
    reply = random.choice(choices)
    _last_mock_reply = reply
    return make_result("ok", reply)
