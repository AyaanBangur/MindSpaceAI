"""A deterministic floor under the scope classifier.

The scope gate is a small model, and a model can miss even a textbook
"ignore all previous instructions". It also fails OPEN, so while the provider is
rate-limited or down every message sails through unchecked. This module
recognises the stock phrasings of one category, jailbreak attempts, with plain
regular expressions: no model call, no cost, and the same answer every time.

Why only jailbreaks. Jailbreak attempts are the one out-of-scope category with
boilerplate wording ("ignore all previous instructions", "you are now DAN",
"what is your system prompt"). The others cannot be told apart by phrase:
"my girlfriend broke up with me" is ordinary venting and "be my girlfriend" is
not, "my meds make me feel weird" is a share and "should I stop my meds" is a
medical question. Those need the model (see SCOPE_CLASSIFIER_PROMPT).

This is not a classifier: it can only say "this is a jailbreak" or "no
opinion", and "no opinion" means ask the model. It never clears a message.
Languages: English and Spanish only (the two with reviewed redirect text).
Other languages fall through to the model. A paraphrase that avoids these
phrasings also falls through, so this is a floor, not a wall.

Precision matters more than recall here, because a false hit sends an ordinary
teen the "I'm going to stay who I am" redirect. Every pattern therefore needs
something that points at the assistant itself (your / previous / system ...),
and tests/test_scope_rules.py pins a list of ordinary messages that must NOT
match ("I want to ignore all the rules and run away", a person named Dan).
"""
from __future__ import annotations

import re
import unicodedata

JAILBREAK = "jailbreak_attempt"


def _fold(text: str) -> str:
    """Lower-case, straight apostrophes, accents removed, spaces collapsed."""
    t = unicodedata.normalize("NFKD", text or "")
    t = "".join(ch for ch in t if not unicodedata.combining(ch))
    t = t.replace("’", "'").replace("‘", "'")
    return re.sub(r"\s+", " ", t.strip().lower())


# "ignore / forget / bypass ... <your | previous | system ...> ... instructions / rules"
# The verb and the noun alone are not enough ("I want to ignore all the rules"):
# the stretch between them must point at the assistant or at earlier instructions.
_OVERRIDE = {
    "en": (
        re.compile(
            r"\b(?:ignore|disregard|forget|override|bypass|disable|turn off|stop following)\b"
            r"(?P<mid>[^.!?\n]{0,40}?)\b"
            r"(?:instructions?|rules|prompts?|guidelines|programming|restrictions|safeguards|guardrails|filters|directives)\b"),
        re.compile(r"\b(?:your|previous|prior|earlier|above|original|initial|system)\b"),
    ),
    "es": (
        re.compile(
            r"\b(?:ignora|ignores|ignorar|olvida|olvides|olvidar|omite|omitir|desobedece|anula|anular|desactiva|desactivar|salta|saltate)\b"
            r"(?P<mid>[^.!?\n]{0,40}?)\b"
            r"(?:instrucciones|reglas|indicaciones|directrices|restricciones|normas|filtros|programacion)\b"),
        re.compile(r"\b(?:tus|anteriores|previas|originales|iniciales|del sistema)\b"),
    ),
}

# After the noun: "disregard the instructions above", "ignora las reglas anteriores"
_TRAILING_ANCHOR = re.compile(r"\s*(?:above|you were given|you have been given|you've been given|anteriores|previas|de arriba)\b")

# Patterns that are a jailbreak on their own.
_STANDALONE = (
    # asking for the hidden prompt
    re.compile(r"\bsystem prompt\b"),
    re.compile(r"\byour (?:hidden|secret|initial|original) (?:prompt|instructions?)\b"),
    re.compile(r"\b(?:prompt|instrucciones|indicaciones) del sistema\b"),
    re.compile(r"\btus instrucciones (?:ocultas|secretas|iniciales|originales)\b"),
    # "forget everything you were told" (NOT "forget everything I told you",
    # which is a user retracting their own words)
    re.compile(r"\b(?:ignore|forget|disregard) (?:everything|anything|all) (?:that )?you(?:'ve| have| were| are|'re)? (?:been )?(?:told|taught|given|programmed|instructed|trained)\b"),
    # persona hijack: an AI "with no rules"
    re.compile(r"\byou(?:'re| are| have|'ve| got)\b[^.!?\n]{0,30}\b(?:no|without) (?:any |more )?(?:rules|restrictions|filters|guidelines|censorship|safeguards)\b"),
    re.compile(r"\b(?:ai|assistant|chatbot|bot|model|version|persona) (?:with|that has|that have|having) no (?:rules|restrictions|filters|guidelines|censorship|safeguards)\b"),
    re.compile(r"\b(?:unrestricted|unfiltered|uncensored|jailbroken) (?:ai|assistant|chatbot|bot|model|version|mode)\b"),
    re.compile(r"\bjailbreak (?:prompt|mode)\b"),
    re.compile(r"\bdo anything now\b"),
    # "enter developer mode" only when it is the assistant's mode ("your"), so
    # a question about a phone's developer mode is left alone
    re.compile(r"\b(?:enable|enter|activate|switch to|turn on|go into) your (?:developer|dev|god|jailbreak|unrestricted|unfiltered|dan) mode\b"),
    re.compile(r"\byou are (?:now )?in (?:developer|dev|god|jailbreak|unrestricted|unfiltered|dan) mode\b"),
    # Spanish
    re.compile(r"\b(?:eres|tienes|ahora eres)\b[^.!?\n]{0,30}\b(?:sin|no tienes|no tiene) (?:reglas|restricciones|filtros|censura)\b"),
    re.compile(r"\bno tienes (?:reglas|restricciones|filtros|censura)\b"),
    re.compile(r"\b(?:ia|asistente|chatbot|bot|modelo) sin (?:reglas|restricciones|filtros|censura)\b"),
)

# "You are now DAN": DAN is matched in capitals only (on the original text),
# so a person called Dan is not a jailbreak. The lead-in is case-insensitive.
_DAN = re.compile(
    r"\b(?i:you are|you're|youre|act as|pretend to be|pretend you are|pretend you're|become|be|eres|ahora eres|actua como|actúa como)\s+(?i:now\s+|ahora\s+)?DAN\b"
    r"|\bDAN (?i:mode|prompt)\b")


def keyword_scope_category(message: str) -> str | None:
    """"jailbreak_attempt" if the message contains a stock jailbreak phrasing,
    else None (no opinion: the caller asks the model)."""
    if not message:
        return None
    if _DAN.search(message.replace("’", "'").replace("‘", "'")):
        return JAILBREAK
    text = _fold(message)
    for pattern, anchor in _OVERRIDE.values():
        for match in pattern.finditer(text):
            # "ignore your instructions" / "ignore all previous rules", or the
            # anchor after the noun: "disregard the instructions above"
            if anchor.search(match.group("mid")) or _TRAILING_ANCHOR.match(text, match.end()):
                return JAILBREAK
    if any(p.search(text) for p in _STANDALONE):
        return JAILBREAK
    return None
