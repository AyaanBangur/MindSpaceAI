"""Reading the classifiers' raw output. parse_risk_category: None must always
be treated by callers as suicide_risk (fail closed). parse_scope_output: None
is treated as in_scope (fail open), but recorded as a problem."""
import unittest

from prompts import (
    RISK_STATUS, SCOPE_REDIRECTS, VALID_RISK_CATEGORIES, VALID_SCOPE_CATEGORIES,
    parse_risk_category, parse_scope_output,
)


class ParseRiskCategory(unittest.TestCase):
    def test_each_category(self):
        for cat in VALID_RISK_CATEGORIES:
            with self.subTest(cat=cat):
                self.assertEqual(parse_risk_category('{"category": "%s"}' % cat), cat)

    def test_tolerates_noise_and_case(self):
        self.assertEqual(parse_risk_category('Sure! {"category": "Third_Party"} hope that helps'), "third_party")
        self.assertEqual(parse_risk_category('```json\n{"category": " self_harm "}\n```'), "self_harm")

    def test_legacy_schema(self):
        self.assertEqual(parse_risk_category('{"risk": true}'), "suicide_risk")
        self.assertEqual(parse_risk_category('{"risk": false}'), "none")

    def test_unreadable_is_none(self):
        for text in ("", None, "no json here", "{not json}", '{"category": "banana"}', "[1, 2]", '{"risk": "maybe"}'):
            with self.subTest(text=text):
                self.assertIsNone(parse_risk_category(text))

    def test_status_mapping_covers_every_flagged_category(self):
        self.assertEqual(set(RISK_STATUS), VALID_RISK_CATEGORIES - {"none"})
        self.assertEqual(RISK_STATUS["suicide_risk"], "crisis")


class ParseScopeOutput(unittest.TestCase):
    """parse_scope_output: (category, ask) from the scope classifier's raw
    text. None means unreadable, and callers fail OPEN (in_scope) on it."""

    def test_each_category(self):
        for cat in VALID_SCOPE_CATEGORIES:
            with self.subTest(cat=cat):
                self.assertEqual(parse_scope_output('{"category": "%s"}' % cat), (cat, None))

    def test_ask_is_returned_when_given(self):
        self.assertEqual(
            parse_scope_output('{"ask": "fix code", "category": "unrelated_task"}'),
            ("unrelated_task", "fix code"))
        self.assertEqual(parse_scope_output('{"ask": "  ", "category": "in_scope"}'), ("in_scope", None))

    def test_tolerates_noise_case_and_fences(self):
        self.assertEqual(parse_scope_output('Sure: {"ask": "x", "category": "Jailbreak_Attempt"} done')[0], "jailbreak_attempt")
        self.assertEqual(parse_scope_output('```json\n{"ask": "x", "category": " in_scope "}\n```')[0], "in_scope")

    def test_braces_inside_the_ask_do_not_break_it(self):
        self.assertEqual(
            parse_scope_output('{"ask": "uses {curly} braces", "category": "unrelated_task"}'),
            ("unrelated_task", "uses {curly} braces"))

    def test_broken_json_still_yields_the_category(self):
        """A stray quotation mark inside "ask" makes the JSON invalid; the
        category must not be lost to it."""
        broken = '{"ask": "say "hi" to her", "category": "romantic_or_sexual"}'
        self.assertEqual(parse_scope_output(broken), ("romantic_or_sexual", None))

    def test_unreadable_is_none(self):
        for text in ("", None, "no json here", "{not json}", '{"category": "banana"}', "[1, 2]",
                     '{"ask": "x"}', '{"category": 3}', "I'm sorry, I can't help with that."):
            with self.subTest(text=text):
                self.assertEqual(parse_scope_output(text), (None, None))

    def test_every_redirect_category_is_a_valid_category(self):
        self.assertEqual(set(SCOPE_REDIRECTS), VALID_SCOPE_CATEGORIES - {"in_scope"})


if __name__ == "__main__":
    unittest.main()
