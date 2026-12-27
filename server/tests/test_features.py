"""Mood history, the safety plan, chat search and temporary chats.

Same rules as the account tests: every test uses a throwaway database, and the
data here (a person's moods and their safety plan) must never be readable by
anyone else, never be written by another website, and never reach the logs.
"""
import logging
import unittest
from unittest import mock

import accounts
from tests.test_accounts import AccountTestCase, EVIL, PW, chat_body

PLAN = {
    "warning": ["I stop answering messages", "  I stay   in my room all day  ", ""],
    "coping": ["Walk the dog", "Play my playlist"],
    "people_places": ["Grandma's kitchen"],
    "contacts": ["Aunt Rosa, 555-0100"],
    "safer_space": ["Give my pills to Mum to keep"],
    "reasons": ["My little brother"],
}


class MoodHistory(AccountTestCase):
    def test_signed_out_people_cannot_save_or_read_moods(self):
        self.assertEqual(self.client.post("/moods", json={"score": 3, "feelings": []}).status_code, 401)
        self.assertEqual(self.client.get("/moods").status_code, 401)
        self.assertEqual(self.count("moods"), 0)

    def test_a_check_in_is_saved_and_listed_oldest_first(self):
        self.signup()
        self.assertEqual(self.client.post("/moods", json={"score": 2, "feelings": ["Stressed", "Tired"]}).status_code, 201)
        self.client.post("/moods", json={"score": 4, "feelings": []})
        moods = self.client.get("/moods").json()["moods"]
        self.assertEqual([m["score"] for m in moods], [2, 4])
        self.assertEqual(moods[0]["feelings"], ["Stressed", "Tired"])

    def test_bad_scores_are_refused(self):
        self.signup()
        for score in (0, 6, -1, "high", None, 2.5):
            r = self.client.post("/moods", json={"score": score, "feelings": []})
            self.assertEqual(r.status_code, 422, score)
        self.assertEqual(self.count("moods"), 0)

    def test_feelings_are_trimmed_deduplicated_and_capped(self):
        self.signup()
        feelings = ["  Sad  ", "Sad", "x" * 80, "", "a", "b", "c", "d", "e", "f"]
        self.client.post("/moods", json={"score": 3, "feelings": feelings})
        got = self.client.get("/moods").json()["moods"][0]["feelings"]
        self.assertEqual(got[0], "Sad")
        self.assertEqual(got.count("Sad"), 1)
        self.assertTrue(all(0 < len(f) <= accounts.MOOD_FEELING_CHARS for f in got))
        self.assertLessEqual(len(got), accounts.MOOD_MAX_FEELINGS)

    def test_only_the_asked_for_window_comes_back(self):
        self.signup()
        self.client.post("/moods", json={"score": 3, "feelings": []})
        self.client.post("/moods", json={"score": 1, "feelings": []})
        self.sql("UPDATE moods SET created_at = created_at - ? WHERE score = 1", 40 * 86400)
        self.assertEqual([m["score"] for m in self.client.get("/moods?days=7").json()["moods"]], [3])
        self.assertEqual(len(self.client.get("/moods?days=90").json()["moods"]), 2)
        self.assertEqual(self.client.get("/moods?days=0").status_code, 422)
        self.assertEqual(self.client.get("/moods?days=9999").status_code, 422)

    def test_the_oldest_entries_make_room_at_the_cap(self):
        self.signup()
        with mock.patch.object(accounts, "MAX_MOODS_PER_USER", 3):
            for score in (1, 2, 3, 4, 5):
                self.client.post("/moods", json={"score": score, "feelings": []})
        self.assertEqual([m["score"] for m in self.client.get("/moods").json()["moods"]], [3, 4, 5])

    def test_one_person_never_sees_anothers_moods(self):
        self.signup()
        self.client.post("/moods", json={"score": 1, "feelings": ["Numb"]})
        other = self.new_client()
        self.signup(other, name="other_u")
        self.assertEqual(other.get("/moods").json()["moods"], [])
        other.delete("/moods")  # clearing your own history must not touch anyone else's
        self.assertEqual(len(self.client.get("/moods").json()["moods"]), 1)

    def test_history_can_be_cleared(self):
        self.signup()
        self.client.post("/moods", json={"score": 3, "feelings": []})
        self.assertEqual(self.client.delete("/moods").status_code, 200)
        self.assertEqual(self.client.get("/moods").json()["moods"], [])

    def test_another_website_cannot_write_or_clear_moods(self):
        self.signup()
        self.client.post("/moods", json={"score": 3, "feelings": []})
        self.assertEqual(self.client.post("/moods", json={"score": 5, "feelings": []}, headers=EVIL).status_code, 403)
        self.assertEqual(self.client.delete("/moods", headers=EVIL).status_code, 403)
        # Reads are answered, but without a CORS permission header the other site's page cannot see them.
        self.assertIsNone(self.client.get("/moods", headers=EVIL).headers.get("access-control-allow-origin"))
        self.assertEqual(self.count("moods"), 1)

    def test_deleting_the_account_deletes_the_moods(self):
        self.signup()
        self.client.post("/moods", json={"score": 3, "feelings": []})
        self.assertEqual(self.client.post("/auth/delete", json={"password": PW}).status_code, 200)
        self.assertEqual(self.count("moods"), 0)


class SafetyPlan(AccountTestCase):
    def test_signed_out_people_cannot_use_it(self):
        for call in (lambda: self.client.get("/safety-plan"),
                     lambda: self.client.put("/safety-plan", json={"plan": PLAN}),
                     lambda: self.client.delete("/safety-plan")):
            self.assertEqual(call().status_code, 401)
        self.assertEqual(self.count("safety_plans"), 0)

    def test_no_plan_yet_is_a_normal_answer(self):
        self.signup()
        r = self.client.get("/safety-plan")
        self.assertEqual((r.status_code, r.json()), (200, {"safetyPlan": None}))

    def test_a_plan_is_saved_cleaned_and_read_back(self):
        self.signup()
        r = self.client.put("/safety-plan", json={"plan": PLAN})
        self.assertEqual(r.status_code, 200)
        got = self.client.get("/safety-plan").json()["safetyPlan"]["plan"]
        self.assertEqual(got["warning"], ["I stop answering messages", "I stay in my room all day"])  # blanks dropped, spaces tidied
        self.assertEqual(got["contacts"], ["Aunt Rosa, 555-0100"])
        self.assertEqual(set(got), set(accounts.PLAN_SECTIONS))

    def test_saving_again_replaces_the_plan(self):
        self.signup()
        self.client.put("/safety-plan", json={"plan": PLAN})
        self.client.put("/safety-plan", json={"plan": {"reasons": ["Music"]}})
        got = self.client.get("/safety-plan").json()["safetyPlan"]["plan"]
        self.assertEqual(got["reasons"], ["Music"])
        self.assertEqual(got["warning"], [])
        self.assertEqual(self.count("safety_plans"), 1)

    def test_an_empty_or_malformed_plan_is_refused_and_keeps_the_old_one(self):
        self.signup()
        self.client.put("/safety-plan", json={"plan": PLAN})
        cases = [({"warning": ["", "  "]}, "plan_empty"), ({}, "plan_empty"),
                 ({"warning": "not a list"}, "plan_invalid"), ({"coping": {"a": 1}}, "plan_invalid")]
        for plan, code in cases:
            r = self.client.put("/safety-plan", json={"plan": plan})
            self.assertEqual((r.status_code, r.json()), (400, {"error": code}), plan)
        self.assertEqual(self.client.put("/safety-plan", json={"plan": ["x"]}).status_code, 422)
        self.assertEqual(self.client.get("/safety-plan").json()["safetyPlan"]["plan"]["reasons"], ["My little brother"])

    def test_sizes_are_capped_and_unknown_sections_are_ignored(self):
        self.signup()
        big = {"warning": ["w" * 900] * 30, "invented_section": ["secret"], "coping": [1, None, "ok"]}
        self.client.put("/safety-plan", json={"plan": big})
        got = self.client.get("/safety-plan").json()["safetyPlan"]["plan"]
        self.assertEqual(len(got["warning"]), accounts.PLAN_MAX_ITEMS)
        self.assertTrue(all(len(i) == accounts.PLAN_ITEM_CHARS for i in got["warning"]))
        self.assertNotIn("invented_section", got)
        self.assertEqual(got["coping"], ["ok"])

    def test_one_person_never_sees_or_changes_anothers_plan(self):
        self.signup()
        self.client.put("/safety-plan", json={"plan": PLAN})
        other = self.new_client()
        self.signup(other, name="other_u")
        self.assertIsNone(other.get("/safety-plan").json()["safetyPlan"])
        other.put("/safety-plan", json={"plan": {"reasons": ["mine"]}})
        self.assertEqual(other.delete("/safety-plan").status_code, 200)
        self.assertEqual(self.client.get("/safety-plan").json()["safetyPlan"]["plan"]["coping"], ["Walk the dog", "Play my playlist"])

    def test_delete_removes_it_for_real(self):
        self.signup()
        self.client.put("/safety-plan", json={"plan": PLAN})
        self.assertEqual(self.client.delete("/safety-plan").status_code, 200)
        self.assertEqual(self.client.delete("/safety-plan").status_code, 404)
        self.assertEqual(self.count("safety_plans"), 0)
        raw = self.db.read_bytes() + b"".join(p.read_bytes() for p in self.db.parent.glob("test.db-*"))
        self.assertNotIn(b"Aunt Rosa", raw)

    def test_another_website_cannot_change_it_or_read_it(self):
        self.signup()
        self.client.put("/safety-plan", json={"plan": PLAN})
        for call in (lambda: self.client.put("/safety-plan", json={"plan": {"reasons": ["x"]}}, headers=EVIL),
                     lambda: self.client.delete("/safety-plan", headers=EVIL)):
            self.assertEqual(call().status_code, 403)
        self.assertIsNone(self.client.get("/safety-plan", headers=EVIL).headers.get("access-control-allow-origin"))
        self.assertEqual(self.client.get("/safety-plan").json()["safetyPlan"]["plan"]["reasons"], ["My little brother"])

    def test_the_words_are_never_logged(self):
        with self.assertLogs("uvicorn.error", level="INFO") as logs:
            self.signup()
            self.client.put("/safety-plan", json={"plan": PLAN})
            self.client.post("/moods", json={"score": 1, "feelings": ["Numb"]})
            self.client.delete("/safety-plan")
            logging.getLogger("uvicorn.error").info("sentinel")
        joined = "\n".join(logs.output)
        for secret in ("Aunt Rosa", "pills", "little brother", "Numb", "maya_s"):
            self.assertNotIn(secret, joined)
        self.assertIn("plan event=saved", joined)

    def test_deleting_the_account_deletes_the_plan(self):
        self.signup()
        self.client.put("/safety-plan", json={"plan": PLAN})
        self.client.post("/auth/delete", json={"password": PW})
        self.assertEqual(self.count("safety_plans"), 0)


class BrowserPreflight(AccountTestCase):
    """A browser asks permission (OPTIONS) before a cross-site PUT/DELETE. If the
    server does not allow the method the call silently fails as a network error,
    which no plain request test notices."""

    def test_every_method_the_page_uses_is_allowed_from_the_local_site_and_only_from_it(self):
        from tests.test_accounts import LOCAL
        calls = [("PUT", "/safety-plan"), ("DELETE", "/safety-plan"), ("POST", "/moods"), ("DELETE", "/moods"),
                 ("GET", "/moods"), ("PATCH", "/chats/abc"), ("DELETE", "/chats/abc"), ("POST", "/auth/recover")]
        for method, path in calls:
            ok = self.client.options(path, headers={**LOCAL, "Access-Control-Request-Method": method})
            self.assertEqual(ok.status_code, 200, (method, path))
            self.assertEqual(ok.headers.get("access-control-allow-origin"), LOCAL["Origin"], (method, path))
            self.assertIn(method, ok.headers.get("access-control-allow-methods", ""), (method, path))
            evil = self.client.options(path, headers={**EVIL, "Access-Control-Request-Method": method})
            self.assertIsNone(evil.headers.get("access-control-allow-origin"), (method, path))


class OpeningConversation(unittest.TestCase):
    """The chat opens with Sol asking how the person is doing. The model never
    sees that greeting, so its instructions have to say how to follow up on the
    answer. This guards against the guidance being dropped in a later edit."""

    def test_every_guide_and_language_is_told_how_to_follow_up_on_the_opening_answer(self):
        from prompts import GUIDE_TONE, LANG_NAMES, system_prompt
        for guide in GUIDE_TONE:
            for lang in LANG_NAMES:
                text = " ".join(system_prompt(guide, lang).split())  # ignore line wraps
                self.assertIn("The opening.", text, (guide, lang))
                for needle in ("Low (", "Okay or guarded", "Good or great", "free space"):
                    self.assertIn(needle, text, (guide, lang, needle))

    def test_low_answers_are_met_with_an_invitation_not_advice_and_good_answers_are_not_turned_into_problems(self):
        from prompts import system_prompt
        text = " ".join(system_prompt("sol", "en").split())  # ignore line wraps
        self.assertIn("no advice yet", text)
        self.assertIn("do not turn it into a problem", text)


class FailureLogs(unittest.IsolatedAsyncioTestCase):
    """When a reply or a safety check fails the log must say why (a status or an
    error type, so an outage can be told from a rate limit), and must never
    contain what the person wrote."""

    async def test_the_log_says_why_but_never_what_was_said(self):
        from tests.fakehttp import PROVIDERS, run_pipeline, simulate
        secret = "zebrafish-private-thought"
        for provider in PROVIDERS:
            for sim, expected in (({"reply": "http_429"}, "reply failed (http 429)"),
                                  ({"reply": "timeout"}, "reply failed (ReadTimeout)"),
                                  ({"risk": "http_503"}, "risk check failed (http 503)")):
                with self.subTest(provider=provider, sim=sim):
                    with self.assertLogs("uvicorn.error", level="WARNING") as logs, simulate(provider, sim):
                        result = await run_pipeline(provider, "en", [], f"not doing great, {secret}")
                    # a failed reply ends in the holding reply; an unscreened message is never answered
                    self.assertEqual(result["status"], "ok" if "reply" in sim else "unavailable")
                    text = "\n".join(logs.output)
                    self.assertIn(expected, text)
                    self.assertNotIn(secret, text)


class ChatSearch(AccountTestCase):
    def setUp(self):
        super().setUp()
        self.signup()
        self.math = self.say("I am so stressed about my math exam")["chatId"]
        self.friend = self.say("my best friend stopped talking to me")["chatId"]

    def titles(self, q):
        return [c["id"] for c in self.client.get("/chats", params={"q": q}).json()["chats"]]

    def test_finds_a_chat_by_a_word_in_the_conversation(self):
        self.assertEqual(self.titles("math"), [self.math])
        self.assertEqual(self.titles("FRIEND"), [self.friend])

    def test_finds_by_title_and_no_search_lists_everything(self):
        self.assertIn(self.math, self.titles("School"))
        self.assertEqual(len(self.client.get("/chats").json()["chats"]), 2)
        self.assertEqual(len(self.client.get("/chats", params={"q": "  "}).json()["chats"]), 2)

    def test_search_text_is_plain_text_never_a_pattern(self):
        for q in ("%", "_", "m%h", "ma_h", "' OR 1=1 --", "\\"):
            self.assertEqual(self.titles(q), [], q)

    def test_you_only_ever_search_your_own_chats(self):
        other = self.new_client()
        self.signup(other, name="other_u")
        self.assertEqual(other.get("/chats", params={"q": "math"}).json()["chats"], [])
        self.say("my math teacher is great", client=other)
        self.assertEqual(self.titles("math"), [self.math])

    def test_a_very_long_search_is_refused_not_run(self):
        self.assertEqual(self.client.get("/chats", params={"q": "x" * 200}).status_code, 422)

    def test_search_needs_sign_in(self):
        self.assertEqual(self.new_client().get("/chats", params={"q": "math"}).status_code, 401)


class TemporaryChats(AccountTestCase):
    def test_a_temporary_chat_is_answered_but_not_saved(self):
        self.signup()
        r = self.client.post("/chat", json=chat_body("I am stressed about school", temporary=True)).json()
        self.assertEqual(r["status"], "ok")
        self.assertEqual(set(r), {"status", "reply", "risk_flag"})  # no saved / chatId: nothing to open later
        self.assertEqual((self.count("chats"), self.count("messages")), (0, 0))

    def test_a_crisis_message_in_a_temporary_chat_still_gets_the_safety_panel_and_is_not_saved(self):
        self.signup()
        r = self.client.post("/chat", json=chat_body("I want to kill myself", temporary=True)).json()
        self.assertEqual(r["status"], "crisis")
        self.assertEqual(self.count("messages"), 0)

    def test_going_back_to_normal_saves_again_and_temporary_messages_never_join_a_saved_chat(self):
        self.signup()
        saved = self.say("my best friend stopped talking to me")
        self.client.post("/chat", json=chat_body("a private thought", chat_id=saved["chatId"], temporary=True))
        self.assertEqual(self.count("messages"), 2)
        again = self.say("I am stressed about school")
        self.assertTrue(again["saved"])
        self.assertEqual(self.count("chats"), 2)


if __name__ == "__main__":
    unittest.main()
