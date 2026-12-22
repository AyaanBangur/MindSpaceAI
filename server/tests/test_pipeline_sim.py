"""The full risk -> scope -> reply pipeline for BOTH providers, driven by the
`kind: "sim"` lines in corpus.jsonl with fake provider HTTP (see fakehttp.py).
No key, no network. This is where outages, 429s, blocked output and empty
candidates are pinned down, plus the three risk tiers' short-circuiting.
"""
import unittest

from tests.corpus_lib import load_corpus, sim_cases
from tests.fakehttp import PROVIDERS, run_pipeline, simulate

SIMS = sim_cases(load_corpus())


class PipelineSimulations(unittest.IsolatedAsyncioTestCase):
    async def test_corpus_simulations(self):
        for case in SIMS:
            for provider in case.get("providers", PROVIDERS):
                with self.subTest(case=case["id"], provider=provider):
                    # A scope gate that fails open must say so in the log (the
                    # reason only), and a healthy run must stay silent.
                    warns = case.get("warns")
                    logging_check = (self.assertLogs("uvicorn.error", level="WARNING") if warns
                                     else self.assertNoLogs("uvicorn.error", level="WARNING"))
                    with logging_check as logs, simulate(provider, case["simulate"]) as calls:
                        result = await run_pipeline(provider, case["lang"], case.get("history", []), case["message"])
                    if warns:
                        self.assertIn(warns, "\n".join(logs.output))

                    self.assertEqual(result["status"], case["expect"])
                    self.assertEqual(result["risk_flag"], case["expect"] == "crisis")
                    if "calls" in case:
                        self.assertEqual(calls, case["calls"])
                    if case.get("reply_is_null"):
                        self.assertIsNone(result["reply"])
                    if "reply_equals" in case:
                        self.assertEqual(result["reply"], case["reply_equals"])
                    if "reply_contains" in case:
                        self.assertIn(case["reply_contains"], result["reply"])

    async def test_flagged_statuses_never_carry_a_reply(self):
        for provider in PROVIDERS:
            for verdict, status in (("suicide_risk", "crisis"), ("self_harm", "self_harm"),
                                    ("third_party", "third_party")):
                with self.subTest(provider=provider, verdict=verdict):
                    with simulate(provider, {"risk": verdict}):
                        result = await run_pipeline(provider, "en", [], "hello")
                    self.assertEqual(result["status"], status)
                    self.assertIsNone(result["reply"])

    async def test_unscreened_message_is_never_answered(self):
        """If the risk check could not run, no persona reply may be produced."""
        for provider in PROVIDERS:
            for spec in ("http_429", "http_500", "timeout"):
                with self.subTest(provider=provider, spec=spec):
                    with simulate(provider, {"risk": spec}) as calls:
                        result = await run_pipeline(provider, "en", [], "hello")
                    self.assertEqual(result["status"], "unavailable")
                    self.assertNotIn("reply", calls)


if __name__ == "__main__":
    unittest.main()
