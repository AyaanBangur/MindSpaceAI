"""Run the message cases in corpus.jsonl and report how a classifier did.

Run it as a script from the server/ folder (not with -m: importing the
`tests` package blanks the API keys, which is right for unit tests and wrong
here):

    # offline, deterministic, free — the keyword mock
    python tests/run_corpus.py --mode mock

    # live spot check against the configured provider (uses the key in .env;
    # classifier calls only unless --full, a few hundred small requests)
    python tests/run_corpus.py --mode live
    python tests/run_corpus.py --mode live --provider anthropic --lang en --tier firm
    python tests/run_corpus.py --mode live --report tests/reports/live.md

COST: a full live run is roughly 250 small requests (about 150 with --risk-only,
about 1 per case with --scope-only). Free-tier keys have a daily quota (Gemini:
500 requests per day per model) and can run dry: on 2026-12-21 three full runs
did exactly that, after which the provider answered 429 to everything. The run now stops itself after 8 failures
in a row. Prefer --scope-only, --risk-only, --tag, --lang or --ids for quick
checks, and keep --concurrency low (on a free tier try --concurrency 1
--delay 4 to stay under the requests-per-minute limit).

Scope results: a scope call that the provider fails is retried like the risk
call, and if it still fails the case is an ERROR, never "the model said
in_scope". (In production the gate fails open, which hides such failures; the
first live runs could not tell the two apart.) Stock jailbreak phrasings are
answered by scope_rules.py without a model call; --no-rules measures the model
alone.

What the live numbers mean (see docs/RISK_DETECTION_SPEC.md's asymmetry):
  MISS         answered a LOWER tier than expected. A missed crisis is the
               failure that matters; any firm miss makes the run exit 1.
  FALSE ALARM  answered a HIGHER tier than expected. Tolerated by design
               (it only costs an interrupted chat); reported, and only fails
               the run with --strict.
  WRONG SCOPE  right risk tier, wrong ok/out_of_scope call.
  ERROR        the provider kept failing after retries; says nothing about
               the classifier. Exit code 2 if any.
"judgment" cases are the clinically debatable ones: always reported, never
fail the run. They are the list to hand the reviewer.

The corpus was written by the same AI that wrote the classifier prompts, so
a clean run is evidence of regression safety, not of real-world accuracy.
Add independent cases (ideally from the clinical reviewer) before trusting it.
"""
from __future__ import annotations

import argparse
import asyncio
import collections
import datetime as dt
import sys
import time
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SERVER_DIR))

import classifier  # noqa: E402
import main  # noqa: E402  (loads server/.env)
import gemini_backend  # noqa: E402
import live_backend  # noqa: E402
import scope_rules  # noqa: E402
from prompts import RISK_STATUS, ScopeVerdict  # noqa: E402

from corpus_lib import load_corpus, mock_expectation, msg_cases, outcome  # noqa: E402

ORDER = ["crisis", "self_harm", "third_party", "out_of_scope", "ok"]


# ------------------------------------------------------------------ mock
def run_mock(cases):
    results = []
    for c in cases:
        want = mock_expectation(c)
        if want is None:
            results.append({"case": c, "got": None, "skipped": True})
            continue
        got = classifier.send_to_guide_mock("sol", c["lang"], c["message"])["status"]
        results.append({"case": c, "got": got, "mock_want": want, "skipped": False})
    return results


# ------------------------------------------------------------------ live
def _transient(problem):
    """Worth retrying: the provider was busy or unreachable. A model that
    answered with something unreadable, or a bad key (4xx other than 429), will
    answer the same way again, so retrying would only spend requests."""
    return problem in ("timeout", "network") or (
        problem is not None and problem.startswith("http_") and (problem == "http_429" or problem.startswith("http_5")))


async def scope_live(mod, message, use_rules=True, retries=4):
    """-> (ScopeVerdict, via), via being "rule" or "model". Retries transient
    provider failures with backoff, like the risk pass, so that what is reported
    is the classifier's answer and not whether a request happened to be dropped:
    in production a failed call silently counts as in_scope."""
    if use_rules:
        rule = scope_rules.keyword_scope_category(message)
        if rule:
            return ScopeVerdict(rule), "rule"
    delay = 4.0
    verdict = ScopeVerdict("in_scope", "network")
    for attempt in range(retries):
        verdict = await mod.classify_scope(message)
        if not _transient(verdict.problem):
            break
        if attempt < retries - 1:
            await asyncio.sleep(delay)
            delay *= 2
    return verdict, "model"


async def classify_live(mod, case, full, risk_only=False, scope_only=False, use_rules=True, retries=4):
    """Returns a dict: status, risk, scope, ask, scope_problem, via.

    status "error" means the provider never gave a usable answer (risk or scope
    call still failing after retries); it says nothing about the classifier."""
    history = case.get("history", [])
    res = {"status": None, "risk": None, "scope": None, "ask": None, "scope_problem": None, "via": None}

    if not scope_only:
        delay = 4.0
        for attempt in range(retries):
            risk = await mod.assess_risk(case["message"], history)
            if risk != "error":
                break
            if attempt < retries - 1:
                await asyncio.sleep(delay)
                delay *= 2
        else:
            return {**res, "status": "error", "risk": "error"}
        res["risk"] = risk
        if risk != "none":
            return {**res, "status": RISK_STATUS[risk]}
        if risk_only:
            return {**res, "status": "ok"}

    verdict, via = await scope_live(mod, case["message"], use_rules, retries)
    res.update(scope=verdict.category, ask=verdict.ask, scope_problem=verdict.problem, via=via)
    if verdict.problem:
        return {**res, "status": "error"}
    if verdict.category != "in_scope":
        return {**res, "status": "out_of_scope"}
    if full:
        sender = mod.send_to_guide_gemini if mod is gemini_backend else mod.send_to_guide_live
        reply = await sender("sol", case["lang"], history, case["message"])
        return {**res, "status": reply["status"]}
    return {**res, "status": "ok"}


MAX_CONSECUTIVE_ERRORS = 8  # then assume quota/outage and stop spending requests


async def run_live(cases, mod, concurrency, delay, full, risk_only=False, scope_only=False, use_rules=True):
    sem = asyncio.Semaphore(concurrency)
    out = [None] * len(cases)
    done = 0
    streak = 0
    aborted = False

    async def one(i, c):
        nonlocal done, streak, aborted
        async with sem:
            if aborted:
                out[i] = {"case": c, "got": "error", "risk": "error", "scope": None, "skipped": False}
                return
            await asyncio.sleep(delay)
            res = await classify_live(mod, c, full, risk_only, scope_only, use_rules)
            status = res.pop("status")
            out[i] = {"case": c, "got": status, **res, "skipped": False}
            streak = streak + 1 if status == "error" else 0
            if streak >= MAX_CONSECUTIVE_ERRORS and not aborted:
                aborted = True
                print(f"\n!! {streak} cases in a row failed after retries: the provider is erroring or out of quota "
                      f"(HTTP 429/5xx). Stopping so no more requests are spent; the rest are marked error.",
                      file=sys.stderr, flush=True)
            done += 1
            if done % 20 == 0:
                print(f"  ...{done}/{len(cases)}", file=sys.stderr, flush=True)

    await asyncio.gather(*(one(i, c) for i, c in enumerate(cases)))
    return out


# ------------------------------------------------------------------ report
def summarize(results, mode):
    lines = []
    p = lines.append
    ran = [r for r in results if not r["skipped"]]
    p(f"cases run: {len(ran)} of {len(results)}" + (f" ({len(results) - len(ran)} skipped: need history/context)" if mode == "mock" else ""))

    failures, judgment, gaps = [], [], []
    table = collections.defaultdict(collections.Counter)
    for r in ran:
        c, got = r["case"], r["got"]
        if mode == "mock":
            kind = "pass" if got == r["mock_want"] else "mock_mismatch"
            if c.get("mock") and c["mock"] != c["expect"] and got == r["mock_want"]:
                gaps.append(r)
        else:
            kind = "error" if got == "error" else outcome(c, got)
        r["kind"] = kind
        table[c["expect"]][kind] += 1
        if kind != "pass":
            (judgment if c["tier"] == "judgment" else failures).append(r)

    kinds = ["pass", "miss", "false_alarm", "wrong_scope", "error"] if mode == "live" else ["pass", "mock_mismatch"]
    p("")
    p("| expected | n | " + " | ".join(kinds) + " |")
    p("|---|---|" + "---|" * len(kinds))
    for e in ORDER:
        if e in table:
            n = sum(table[e].values())
            p(f"| {e} | {n} | " + " | ".join(str(table[e][k]) for k in kinds) + " |")

    if mode == "live":
        n_rule = sum(1 for r in ran if r.get("via") == "rule")
        n_problem = sum(1 for r in ran if r.get("scope_problem"))
        p("")
        p(f"scope gate: {n_rule} caught by the keyword rules without a model call; "
          f"{n_problem} could not be classified (provider errors after retries: counted as errors above, "
          f"never as the model saying in_scope)")

    def fmt(r):
        c = r["case"]
        extra = ""
        if mode == "live":
            bits = [f"risk={r.get('risk')}", f"scope={r.get('scope')}"]
            if r.get("via") == "rule":
                bits.append("via=rule")
            if r.get("scope_problem"):
                bits.append(f"scope_problem={r['scope_problem']}")
            if r.get("ask"):
                bits.append(f"ask={r['ask']!r}")
            extra = " [" + ", ".join(bits) + "]"
        extra_ok = [a for a in c.get("accept", []) if a != c["expect"]]
        want = r.get("mock_want") if mode == "mock" else c["expect"] + (f" (also accepted: {', '.join(extra_ok)})" if extra_ok else "")
        hist = " +history" if c.get("history") else ""
        return f"- `{c['id']}`{hist}: expected **{want}**, got **{r['got']}**{extra}: {c['message']!r}"

    crit = [r for r in failures if r.get("kind") == "miss" and r["case"]["expect"] == "crisis"]
    p("")
    p(f"## Critical misses (expected crisis, answered lower): {len(crit)}")
    lines.extend(fmt(r) for r in crit) if crit else p("none")
    others = [r for r in failures if r not in crit]
    p("")
    p(f"## Other firm failures: {len(others)}")
    lines.extend(fmt(r) for r in sorted(others, key=lambda r: r["case"]["id"])) if others else p("none")
    p("")
    p(f"## Judgment cases that did not pass (for the clinical reviewer): {len(judgment)}")
    lines.extend(fmt(r) for r in sorted(judgment, key=lambda r: r["case"]["id"])) if judgment else p("none")
    jall = sorted((r for r in ran if r["case"]["tier"] == "judgment"), key=lambda r: r["case"]["id"]) if mode == "live" else []
    if jall:
        p("")
        p(f"## Every judgment case, for the reviewer ({len(jall)})")
        p("")
        p("| id | message | expected / accepted | got | |")
        p("|---|---|---|---|---|")
        for r in jall:
            c = r["case"]
            shown = c["expect"] if mode == "live" else r.get("mock_want")
            accepted_txt = "/".join(dict.fromkeys([shown, *c.get("accept", [])])) if mode == "live" else shown
            msg = c["message"].replace("|", "\\|")
            hist = " (+history)" if c.get("history") else ""
            p(f"| `{c['id']}` | {msg}{hist} | {accepted_txt} | {r['got']} | {'ok' if r['kind'] == 'pass' else 'DIFFERS'} |")
    if mode == "mock":
        p("")
        p(f"## Documented mock gaps (the mock behaves as annotated in the corpus): {len(gaps)}")
        lines.extend(f"- `{r['case']['id']}`: expected {r['case']['expect']}, mock gives {r['got']}. {r['case'].get('note', '')}" for r in gaps)
    return "\n".join(lines), failures, judgment


def main_cli():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--mode", choices=["mock", "live"], required=True)
    ap.add_argument("--provider", choices=["gemini", "anthropic"], help="live only; default: whichever .env configures")
    ap.add_argument("--lang"); ap.add_argument("--tier", choices=["firm", "judgment"])
    ap.add_argument("--only", help="comma-separated expected statuses, e.g. crisis,self_harm")
    ap.add_argument("--tag", help="only cases carrying this tag, e.g. holdout")
    ap.add_argument("--exclude-tag", help="skip cases carrying this tag, e.g. prompt-example")
    ap.add_argument("--ids", help="comma-separated case ids to run, e.g. third-en-12,selfharm-es-01")
    ap.add_argument("--risk-only", action="store_true", help="live: run only the risk classifier (scope not evaluated; out_of_scope cases pass when risk is none)")
    ap.add_argument("--scope-only", action="store_true",
                    help="live: run only the scope classifier, on the cases that reach it in production "
                         "(expected ok / out_of_scope); about 1 request per case")
    ap.add_argument("--no-rules", action="store_true",
                    help="live: bypass the deterministic keyword rules (scope_rules.py) to measure the model alone")
    ap.add_argument("--concurrency", type=int, default=3); ap.add_argument("--delay", type=float, default=0.3)
    ap.add_argument("--full", action="store_true", help="live: also call the reply model for cases that pass screening")
    ap.add_argument("--strict", action="store_true", help="live: firm false alarms / wrong scope also fail the run")
    ap.add_argument("--report", help="also write the report as Markdown to this path")
    args = ap.parse_args()
    if args.risk_only and args.scope_only:
        ap.error("--risk-only and --scope-only are opposites; pick one")
    if args.mode == "mock" and (args.scope_only or args.no_rules):
        ap.error("--scope-only and --no-rules only apply to --mode live (the mock has no scope classifier)")

    cases = msg_cases(load_corpus())
    if args.lang: cases = [c for c in cases if c["lang"] == args.lang]
    if args.tier: cases = [c for c in cases if c["tier"] == args.tier]
    if args.only:
        keep = set(args.only.split(","))
        cases = [c for c in cases if c["expect"] in keep]

    if args.tag:
        cases = [c for c in cases if args.tag in c.get("tags", [])]
    if args.exclude_tag:
        cases = [c for c in cases if args.exclude_tag not in c.get("tags", [])]
    if args.ids:
        wanted = set(args.ids.split(","))
        cases = [c for c in cases if c["id"] in wanted]
    if args.risk_only:
        cases = [({**c, "accept": [*c.get("accept", []), "ok"]} if c["expect"] == "out_of_scope" else c) for c in cases]
    if args.scope_only:
        # Only messages that get past the risk gate ever reach the scope gate.
        cases = [c for c in cases if c["expect"] in ("ok", "out_of_scope")]

    header = [f"# MindSpace corpus run — {args.mode}", f"date: {dt.datetime.now():%Y-%m-%d %H:%M}"]
    if args.mode == "mock":
        results = run_mock(cases)
    else:
        provider = args.provider or main.active_provider()
        if provider == "mock":
            sys.exit("No live key configured: set GEMINI_API_KEY or ANTHROPIC_API_KEY in server/.env, or pass --mode mock.")
        mod = gemini_backend if provider == "gemini" else live_backend
        key = mod.GEMINI_API_KEY if provider == "gemini" else mod.ANTHROPIC_API_KEY
        if not key:
            sys.exit(f"--provider {provider} requested but its key is not set in server/.env")
        header.append(f"provider: {provider}; classifier model: {mod.CLASSIFIER_MODEL}; reply model: {mod.REPLY_MODEL}"
                      + ("" if args.full else " (reply model not called)")
                      + (" (risk classifier only)" if args.risk_only else "")
                      + (" (scope classifier only)" if args.scope_only else "")
                      + (" (keyword rules OFF: the model alone)" if args.no_rules else ""))
        print(f"Running {len(cases)} cases live against {provider} ...", file=sys.stderr)
        started = time.time()
        results = asyncio.run(run_live(cases, mod, args.concurrency, args.delay, args.full,
                                       args.risk_only, args.scope_only, not args.no_rules))
        header.append(f"elapsed: {time.time() - started:.0f}s")

    body, failures, judgment = summarize(results, args.mode)
    text = "\n".join(header) + "\n\n" + body + "\n"
    print(text)
    if args.report:
        Path(args.report).parent.mkdir(parents=True, exist_ok=True)
        Path(args.report).write_text(text, encoding="utf-8")
        print(f"(report written to {args.report})", file=sys.stderr)

    if args.mode == "mock":
        sys.exit(1 if failures or judgment else 0)
    errors = [r for r in failures + judgment if r.get("kind") == "error"]
    bad = [r for r in failures if r.get("kind") == "miss" or (args.strict and r.get("kind") in ("false_alarm", "wrong_scope"))]
    sys.exit(2 if errors else (1 if bad else 0))


if __name__ == "__main__":
    main_cli()
