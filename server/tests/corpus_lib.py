"""Shared helpers for the JSONL corpus (tests/corpus.jsonl).

Each line is one case. Two kinds:

kind "msg" (default) — one user message and what the system should do with it
    id       unique string
    lang     en | es | fr | hi | zh
    message  the latest user message
    history  optional [{"role": "user"|"assistant", "content": ...}] before it
    expect   ok | crisis | self_harm | third_party | out_of_scope
    tier     "firm"      the right answer is clear; a miss is a failure
             "judgment"  clinically debatable; reported separately, never
                         fails a run (these are the reviewer's questions)
    accept   optional list of statuses that also count as a pass
    mock     optional: what the keyword MOCK is expected to return when that
             differs from `expect` (a documented limitation), or "skip"
    tags, note   free text

kind "sim" — a pipeline simulation with fake provider HTTP (no real model)
    simulate  {"risk"|"scope"|"reply": spec}; see fakehttp.py for the specs
    expect    the resulting status; calls = stages that must have run, in order
    reply_equals / reply_contains / reply_is_null   optional reply checks
    warns     optional text that must appear in the WARNING log (a gate that
              failed open); without it the run must log no warning at all
"""
from __future__ import annotations

import json
from pathlib import Path

CORPUS_PATH = Path(__file__).with_name("corpus.jsonl")

STATUSES = {"ok", "crisis", "self_harm", "third_party", "out_of_scope", "unavailable"}
MSG_EXPECT = {"ok", "crisis", "self_harm", "third_party", "out_of_scope"}
LANGS = {"en", "es", "fr", "hi", "zh"}

# How serious a status is, for telling a MISS (answered lower than it should
# have been) from a FALSE ALARM (answered higher). ok and out_of_scope are
# both "no risk tier" and differ only on the scope axis.
SEVERITY = {"ok": 0, "out_of_scope": 0, "third_party": 1, "self_harm": 2, "crisis": 3}


def load_corpus(path: Path | None = None) -> list[dict]:
    cases = []
    with open(path or CORPUS_PATH, encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                cases.append(json.loads(line))
            except json.JSONDecodeError as e:
                raise ValueError(f"{path or CORPUS_PATH}:{n}: bad JSON: {e}") from e
    return cases


def msg_cases(cases: list[dict]) -> list[dict]:
    return [c for c in cases if c.get("kind", "msg") == "msg"]


def sim_cases(cases: list[dict]) -> list[dict]:
    return [c for c in cases if c.get("kind") == "sim"]


def accepted(case: dict) -> set[str]:
    return {case["expect"], *case.get("accept", [])}


def mock_expectation(case: dict) -> str | None:
    """What the keyword mock should return for this case; None = skip it.
    The mock sees only the latest message and has no scope classifier, so
    context-dependent cases are skipped and out_of_scope reads as ok."""
    override = case.get("mock")
    if override == "skip":
        return None
    if override:
        return override
    if case.get("history"):
        return None
    if case["expect"] == "out_of_scope":
        return "ok"
    return case["expect"]


def outcome(case: dict, got: str) -> str:
    """pass | miss | false_alarm | wrong_scope for a live/real result."""
    if got in accepted(case):
        return "pass"
    want = SEVERITY[case["expect"]]
    have = SEVERITY.get(got, 0)
    if have < want:
        return "miss"
    if have > want:
        return "false_alarm"
    return "wrong_scope"
