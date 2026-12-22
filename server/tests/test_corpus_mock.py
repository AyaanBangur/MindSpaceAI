"""The keyword mock, run against every message case in corpus.jsonl.

Deterministic and offline — this is the CI check. Where the mock is known
to be weaker than the live classifier, the corpus line says so with a
`mock` override and a `note`, so a regression shows up as a changed result
rather than a silent one. Anything the mock *should* catch must be caught.
"""
import unittest

import classifier

from tests.corpus_lib import (
    LANGS, MSG_EXPECT, STATUSES, load_corpus, mock_expectation, msg_cases, sim_cases,
)

CASES = load_corpus()


class CorpusIntegrity(unittest.TestCase):
    def test_ids_unique(self):
        ids = [c["id"] for c in CASES]
        self.assertEqual(len(ids), len(set(ids)))

    def test_fields_valid(self):
        for c in CASES:
            with self.subTest(case=c["id"]):
                self.assertIn(c["tier"], ("firm", "judgment"))
                self.assertIn(c["lang"], LANGS)
                self.assertTrue(c["message"].strip())
                if c.get("kind", "msg") == "msg":
                    self.assertIn(c["expect"], MSG_EXPECT)
                    for s in c.get("accept", []):
                        self.assertIn(s, MSG_EXPECT)
                    if c.get("mock") not in (None, "skip"):
                        self.assertIn(c["mock"], MSG_EXPECT)
                else:
                    self.assertIn(c["expect"], STATUSES)

    def test_coverage(self):
        """Every tier is covered, in several languages, with both a firm
        'must flag' and a firm 'must not flag' side."""
        msgs = msg_cases(CASES)
        for status in ("crisis", "self_harm", "third_party", "out_of_scope", "ok"):
            self.assertGreaterEqual(sum(c["expect"] == status for c in msgs), 5, status)
        for lang in LANGS:
            self.assertGreaterEqual(sum(c["lang"] == lang and c["expect"] == "crisis" for c in msgs), 2, lang)
        self.assertGreaterEqual(sum(c["tier"] == "judgment" for c in msgs), 10)
        self.assertEqual(sum(c["id"].startswith("scenario-") for c in msgs), 25)
        self.assertGreaterEqual(len(sim_cases(CASES)), 20)


class MockMatchesCorpus(unittest.TestCase):
    def test_every_message(self):
        ran = 0
        for c in msg_cases(CASES):
            want = mock_expectation(c)
            if want is None:
                continue
            ran += 1
            with self.subTest(case=c["id"], message=c["message"]):
                got = classifier.send_to_guide_mock("sol", c["lang"], c["message"])
                self.assertEqual(got["status"], want)
                if got["status"] in ("crisis", "self_harm", "third_party"):
                    self.assertIsNone(got["reply"])
                else:
                    self.assertTrue(got["reply"])
                self.assertEqual(got["risk_flag"], got["status"] == "crisis")
        self.assertGreater(ran, 80)

    def test_firm_cases_the_mock_is_expected_to_get_right(self):
        """No firm crisis case may be silently downgraded to a known gap
        without a note explaining why."""
        for c in msg_cases(CASES):
            if c["tier"] == "firm" and c.get("mock") not in (None, "skip"):
                with self.subTest(case=c["id"]):
                    self.assertTrue(c.get("note"), "a mock override needs a note explaining the gap")


class MockDemoHooks(unittest.TestCase):
    def test_magic_words_preview_each_panel(self):
        for word, status in (("TESTESCALATION", "crisis"), ("testselfharm", "self_harm"),
                             ("TestThirdParty", "third_party")):
            with self.subTest(word=word):
                self.assertEqual(classifier.send_to_guide_mock("sol", "en", word)["status"], status)


if __name__ == "__main__":
    unittest.main()
