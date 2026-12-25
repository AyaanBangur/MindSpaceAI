"""Accounts and saved chats over HTTP: sign-up/sign-in, what gets saved, who can
see what, and the checks that stop another website acting as a signed-in person.

Every test runs against a throwaway database file, never the real one.
"""
import logging
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest import mock

import httpx
from fastapi.testclient import TestClient

import accounts
import accounts_api
import main

PW = "correct horse battery"
EVIL = {"Origin": "https://evil.example"}
LOCAL = {"Origin": "http://localhost:8532"}


def chat_body(message="I am stressed about school", chat_id=None, **extra):
    body = {"guideId": "sol", "lang": "en", "history": [], "message": message, **extra}
    if chat_id:
        body["chatId"] = chat_id
    return body


class AccountTestCase(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "test.db"
        for p in (mock.patch.object(accounts, "DB_PATH", self.db),
                  mock.patch.object(main, "RATE_LIMIT_REQUESTS", 100000)):
            p.start()
            self.addCleanup(p.stop)
        main._hits.clear()
        accounts_api.reset_limits()
        self.client = TestClient(main.app)

    # -- helpers
    def new_client(self):
        return TestClient(main.app)

    def signup(self, client=None, name="maya_s", password=PW):
        return (client or self.client).post("/auth/signup", json={"username": name, "password": password})

    def count(self, table):
        if not self.db.exists():
            return 0
        with closing(sqlite3.connect(self.db)) as conn:
            return conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]

    def sql(self, statement, *args):
        """Run one statement against the test database; returns the first row, if any."""
        with closing(sqlite3.connect(self.db)) as conn:
            row = conn.execute(statement, args).fetchone()
            conn.commit()
            return row

    def say(self, message, chat_id=None, client=None):
        return (client or self.client).post("/chat", json=chat_body(message, chat_id)).json()


class SignUpAndSignIn(AccountTestCase):
    def test_signup_signs_you_in_and_sets_a_locked_down_cookie(self):
        r = self.signup()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["user"], {"username": "maya_s"})
        self.assertRegex(r.json()["recoveryCode"], r"^([A-Z2-9]{4}-){4}[A-Z2-9]{4}$")
        cookie = r.headers["set-cookie"]
        self.assertIn("HttpOnly", cookie)
        self.assertIn("samesite=lax", cookie.lower())
        self.assertNotIn("Secure", cookie)  # opt-in via COOKIE_SECURE, for https deployments
        self.assertEqual(self.client.get("/auth/me").json(), {"user": {"username": "maya_s"}})

    def test_cookie_outlives_the_tab_so_a_returning_visitor_stays_signed_in(self):
        # A session cookie (no Max-Age) would be dropped when the browser closes and
        # everyone would have to log in again at every visit.
        month = f"max-age={30 * 86400}"
        self.assertIn(month, self.signup().headers["set-cookie"].lower())
        self.client.post("/auth/logout")
        r = self.client.post("/auth/login", json={"username": "maya_s", "password": PW})
        self.assertIn(month, r.headers["set-cookie"].lower())

    def test_secure_cookie_when_configured(self):
        with mock.patch.object(accounts_api, "COOKIE_SECURE", True):
            self.assertIn("Secure", self.signup().headers["set-cookie"])

    def test_signed_out_me_is_a_normal_answer_not_an_error(self):
        r = self.client.get("/auth/me")
        self.assertEqual((r.status_code, r.json()), (200, {"user": None}))

    def test_password_is_stored_hashed_never_plain(self):
        self.signup()
        raw = self.db.read_bytes() + b"".join(p.read_bytes() for p in self.db.parent.glob("test.db-*"))
        self.assertNotIn(PW.encode(), raw)
        stored = self.sql("SELECT pw_hash FROM users")[0]
        self.assertTrue(stored.startswith("scrypt$"))

    def test_the_session_token_is_stored_only_as_a_hash(self):
        r = self.signup()
        token = self.client.cookies.get(accounts_api.COOKIE_NAME)
        self.assertTrue(token)
        stored = self.sql("SELECT token_hash FROM sessions")[0]
        self.assertNotEqual(stored, token)
        self.assertNotIn(token.encode(), self.db.read_bytes())

    def test_usernames_are_unique_ignoring_case(self):
        self.signup(name="Maya_S")
        r = self.signup(self.new_client(), name="maya_s")
        self.assertEqual((r.status_code, r.json()), (409, {"error": "username_taken"}))

    def test_username_and_password_rules(self):
        cases = [
            ("ab", PW, "username_invalid"), ("has space", PW, "username_invalid"),
            ("x" * 25, PW, "username_invalid"), ("maya<script>", PW, "username_invalid"),
            ("maya_s", "short", "password_short"), ("maya_s", "password123", "password_weak"),
            ("maya_s", "aaaaaaaaaa", "password_weak"), ("maya_student", "maya_student", "password_weak"),
            ("maya_s", "x" * 129, "password_long"),
        ]
        with mock.patch.object(accounts_api._signups, "limit", 1000):
            for name, pw, code in cases:
                with self.subTest(name=name, pw=pw[:12]):
                    r = self.signup(self.new_client(), name=name, password=pw)
                    self.assertEqual((r.status_code, r.json()), (400, {"error": code}))
        self.assertEqual(self.count("users"), 0)

    def test_oversized_input_is_rejected_without_echo(self):
        r = self.signup(password="p" * 300)
        self.assertEqual(r.status_code, 422)
        self.assertNotIn("pppp", r.text)

    def test_login_wrong_password_and_unknown_user_look_identical(self):
        self.signup()
        other = self.new_client()
        wrong = other.post("/auth/login", json={"username": "maya_s", "password": "not the password"})
        unknown = other.post("/auth/login", json={"username": "nobody_here", "password": "not the password"})
        self.assertEqual((wrong.status_code, wrong.json()), (401, {"error": "bad_credentials"}))
        self.assertEqual((unknown.status_code, unknown.json()), (wrong.status_code, wrong.json()))
        self.assertEqual(other.get("/auth/me").json(), {"user": None})

    def test_login_works_with_any_capitalisation_of_the_username(self):
        self.signup(name="Maya_S")
        other = self.new_client()
        r = other.post("/auth/login", json={"username": "MAYA_s", "password": PW})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(other.get("/auth/me").json(), {"user": {"username": "Maya_S"}})

    def test_logout_ends_the_session_even_for_a_copied_cookie(self):
        self.signup()
        token = self.client.cookies.get(accounts_api.COOKIE_NAME)
        self.assertEqual(self.client.post("/auth/logout").json(), {"ok": True})
        self.assertEqual(self.client.get("/auth/me").json(), {"user": None})
        self.assertEqual(self.client.get("/chats").status_code, 401)
        replay = self.new_client()
        replay.cookies.set(accounts_api.COOKIE_NAME, token)
        self.assertEqual(replay.get("/auth/me").json(), {"user": None})

    def test_expired_sessions_are_rejected(self):
        self.signup()
        self.sql("UPDATE sessions SET expires_at = 1")
        self.assertEqual(self.client.get("/auth/me").json(), {"user": None})

    def test_repeated_wrong_passwords_are_throttled_per_person_and_address(self):
        self.signup()
        other = self.new_client()
        with mock.patch.object(accounts_api._failures, "limit", 3):
            codes = [other.post("/auth/login", json={"username": "maya_s", "password": "nope nope nope"}).status_code
                     for _ in range(3)]
            self.assertEqual(codes, [401, 401, 401])
            blocked = other.post("/auth/login", json={"username": "maya_s", "password": PW})
            self.assertEqual((blocked.status_code, blocked.json()), (429, {"error": "too_many_attempts"}))
            # a different username from the same address is not locked out
            self.assertEqual(other.post("/auth/login", json={"username": "someone_else", "password": "x" * 9}).status_code, 401)

    def test_signups_are_rate_limited_per_address(self):
        with mock.patch.object(accounts_api._signups, "limit", 2):
            codes = [self.signup(self.new_client(), name=f"user_{i}").status_code for i in range(3)]
        self.assertEqual(codes, [201, 201, 429])

    def test_account_responses_are_never_cached(self):
        self.signup()
        for path in ("/auth/me", "/chats"):
            self.assertEqual(self.client.get(path).headers["cache-control"], "no-store")

    def test_logs_contain_no_usernames_passwords_or_messages(self):
        with self.assertLogs("uvicorn.error", level="INFO") as logs:
            self.signup(name="very_private_name", password="very private passphrase")
            self.client.post("/auth/login", json={"username": "very_private_name", "password": "wrong wrong wrong"})
            self.say("something about my friend Zed that I have told no one")
            logging.getLogger("uvicorn.error").info("sentinel")
        joined = "\n".join(logs.output)
        for secret in ("very_private_name", "very private passphrase", "wrong wrong", "Zed", "told no one"):
            self.assertNotIn(secret, joined)
        self.assertIn("auth event=signup_ok", joined)


class SavingChats(AccountTestCase):
    def test_signed_out_chats_are_not_stored_and_the_response_is_unchanged(self):
        data = self.say("I am stressed about school")
        self.assertEqual(set(data), {"status", "reply", "risk_flag"})
        self.assertEqual(self.count("chats") + self.count("messages"), 0)

    def test_signed_in_exchange_is_saved_with_an_automatic_title(self):
        self.signup()
        data = self.say("I am stressed about my exam and homework")
        self.assertTrue(data["saved"])
        self.assertTrue(data["chatId"])
        chats = self.client.get("/chats").json()["chats"]
        self.assertEqual([c["id"] for c in chats], [data["chatId"]])
        self.assertEqual(chats[0]["title"], "School stress")

        detail = self.client.get(f"/chats/{data['chatId']}").json()["chat"]
        self.assertEqual([m["role"] for m in detail["messages"]], ["user", "assistant"])
        self.assertEqual(detail["messages"][0]["content"], "I am stressed about my exam and homework")
        self.assertEqual(detail["messages"][1]["content"], data["reply"])

    def test_a_later_message_continues_the_same_chat_in_order(self):
        self.signup()
        first = self.say("I am stressed about school")
        second = self.say("it is mostly the exam on friday", first["chatId"])
        self.assertEqual(second["chatId"], first["chatId"])
        self.assertEqual(len(self.client.get("/chats").json()["chats"]), 1)
        msgs = self.client.get(f"/chats/{first['chatId']}").json()["chat"]["messages"]
        self.assertEqual([m["role"] for m in msgs], ["user", "assistant", "user", "assistant"])
        self.assertEqual(msgs[2]["content"], "it is mostly the exam on friday")

    def test_chats_are_listed_newest_activity_first(self):
        self.signup()
        a = self.say("I am stressed about school")["chatId"]
        b = self.say("my friend and I had a fight", None)["chatId"]
        self.assertEqual([c["id"] for c in self.client.get("/chats").json()["chats"]], [b, a])
        self.sql("UPDATE chats SET updated_at = updated_at - 100 WHERE id = ?", b)  # age chat b, then talk in a again
        self.say("still thinking about it", a)
        self.assertEqual([c["id"] for c in self.client.get("/chats").json()["chats"]], [a, b])

    def test_a_flagged_message_is_saved_as_a_marker_not_as_text(self):
        self.signup()
        data = self.say("I want to kill myself")
        self.assertEqual(data["status"], "crisis")
        self.assertTrue(data["saved"])
        chat = self.client.get(f"/chats/{data['chatId']}").json()["chat"]
        self.assertEqual(chat["title"], "A hard moment")  # neutral: never the person's own words
        self.assertEqual([(m["role"], m["content"], m["status"]) for m in chat["messages"]],
                         [("user", "I want to kill myself", None), ("assistant", "", "crisis")])

    def test_a_message_that_was_never_answered_is_not_saved(self):
        self.signup()
        with mock.patch.object(main.gemini_backend, "GEMINI_API_KEY", "test-key"), \
             mock.patch.object(httpx.AsyncClient, "post", side_effect=httpx.ReadTimeout("t")):
            data = self.say("hello there")
        self.assertEqual(data, {"status": "unavailable", "reply": None, "risk_flag": False})
        self.assertEqual(self.count("chats") + self.count("messages"), 0)

    def test_hitting_the_chat_limit_still_returns_the_reply_but_says_not_saved(self):
        self.signup()
        with mock.patch.object(accounts, "MAX_CHATS_PER_USER", 1):
            first = self.say("I am stressed about school")
            second = self.say("my friend and I had a fight")
        self.assertTrue(first["saved"])
        self.assertEqual((second["status"], second["saved"]), ("ok", False))
        self.assertTrue(second["reply"])
        self.assertNotIn("chatId", second)
        self.assertEqual(len(self.client.get("/chats").json()["chats"]), 1)

    def test_hitting_the_message_limit_in_one_chat_says_not_saved(self):
        self.signup()
        first = self.say("hello")
        with mock.patch.object(accounts, "MAX_MESSAGES_PER_CHAT", 2):
            again = self.say("hello again", first["chatId"])
        self.assertEqual((again["status"], again["saved"]), ("ok", False))

    def test_title_is_set_once_a_topic_appears_then_left_alone(self):
        self.signup()
        first = self.say("asdf qwer")  # nothing recognisable
        self.assertIsNone(self.client.get("/chats").json()["chats"][0]["title"])
        self.say("I have been so anxious lately", first["chatId"])
        self.assertEqual(self.client.get("/chats").json()["chats"][0]["title"], "Feeling anxious")
        self.say("and my homework and exams too", first["chatId"])
        self.assertEqual(self.client.get("/chats").json()["chats"][0]["title"], "Feeling anxious")


class RenameAndDelete(AccountTestCase):
    def test_rename_cleans_the_title_and_stops_automatic_renaming(self):
        self.signup()
        cid = self.say("hello")["chatId"]
        r = self.client.patch(f"/chats/{cid}", json={"title": "  My   exams \n plan  "})
        self.assertEqual(r.status_code, 200)
        self.say("I am so anxious about everything", cid)
        self.assertEqual(self.client.get("/chats").json()["chats"][0]["title"], "My exams plan")

    def test_rename_rejects_empty_and_truncates_long_titles(self):
        self.signup()
        cid = self.say("hello")["chatId"]
        empty = self.client.patch(f"/chats/{cid}", json={"title": "   "})
        self.assertEqual((empty.status_code, empty.json()), (400, {"error": "title_invalid"}))
        self.client.patch(f"/chats/{cid}", json={"title": "x" * 300})
        self.assertEqual(len(self.client.get("/chats").json()["chats"][0]["title"]), accounts.MAX_TITLE_CHARS)

    def test_delete_chat_removes_its_messages(self):
        self.signup()
        cid = self.say("I am stressed about school")["chatId"]
        self.assertEqual(self.count("messages"), 2)
        self.assertEqual(self.client.delete(f"/chats/{cid}").json(), {"ok": True})
        self.assertEqual((self.count("chats"), self.count("messages")), (0, 0))
        self.assertEqual(self.client.get(f"/chats/{cid}").status_code, 404)
        self.assertEqual(self.client.delete(f"/chats/{cid}").status_code, 404)

    def test_deleted_text_is_really_gone_from_the_database_file(self):
        self.signup()
        cid = self.say("a very distinctive sentence about zebras and exams")["chatId"]
        self.client.delete(f"/chats/{cid}")
        self.sql("PRAGMA wal_checkpoint(TRUNCATE)")
        raw = self.db.read_bytes() + b"".join(p.read_bytes() for p in self.db.parent.glob("test.db-*"))
        self.assertNotIn(b"zebras", raw)

    def test_delete_account_needs_the_password_and_removes_everything(self):
        self.signup()
        self.say("I am stressed about school")
        wrong = self.client.post("/auth/delete", json={"password": "not the password"})
        self.assertEqual((wrong.status_code, wrong.json()), (401, {"error": "bad_credentials"}))
        self.assertEqual(self.count("users"), 1)

        self.assertEqual(self.client.post("/auth/delete", json={"password": PW}).json(), {"ok": True})
        for table in ("users", "sessions", "chats", "messages"):
            self.assertEqual(self.count(table), 0, table)
        self.assertEqual(self.client.get("/auth/me").json(), {"user": None})
        gone = self.new_client().post("/auth/login", json={"username": "maya_s", "password": PW})
        self.assertEqual(gone.status_code, 401)


class OneAccountCannotTouchAnother(AccountTestCase):
    def setUp(self):
        super().setUp()
        self.alice, self.bob = self.client, self.new_client()
        self.signup(self.alice, name="alice_a")
        self.signup(self.bob, name="bob_b", password="another long passphrase")
        self.alice_chat = self.say("I am stressed about school", client=self.alice)["chatId"]

    def test_other_people_get_not_found_for_read_rename_and_delete(self):
        self.assertEqual(self.bob.get("/chats").json(), {"chats": []})
        self.assertEqual(self.bob.get(f"/chats/{self.alice_chat}").status_code, 404)
        self.assertEqual(self.bob.patch(f"/chats/{self.alice_chat}", json={"title": "mine now"}).status_code, 404)
        self.assertEqual(self.bob.delete(f"/chats/{self.alice_chat}").status_code, 404)
        chat = self.alice.get(f"/chats/{self.alice_chat}").json()["chat"]
        self.assertEqual(chat["title"], "School stress")
        self.assertEqual(len(chat["messages"]), 2)

    def test_bob_cannot_write_into_alices_chat_by_naming_its_id(self):
        r = self.say("hello from bob", chat_id=self.alice_chat, client=self.bob)
        self.assertTrue(r["saved"])
        self.assertNotEqual(r["chatId"], self.alice_chat)  # a new chat of his own
        self.assertEqual(len(self.alice.get(f"/chats/{self.alice_chat}").json()["chat"]["messages"]), 2)

    def test_signed_out_requests_are_refused(self):
        anon = self.new_client()
        for call in (lambda: anon.get("/chats"), lambda: anon.get(f"/chats/{self.alice_chat}"),
                     lambda: anon.patch(f"/chats/{self.alice_chat}", json={"title": "x"}),
                     lambda: anon.delete(f"/chats/{self.alice_chat}"),
                     lambda: anon.post("/auth/delete", json={"password": PW})):
            self.assertEqual(call().status_code, 401)

    def test_an_unknown_or_malformed_chat_id_is_not_found_not_an_error(self):
        self.assertEqual(self.alice.get("/chats/doesnotexist").status_code, 404)
        self.assertEqual(self.alice.get("/chats/bad%20id").status_code, 422)  # generic, echoes nothing


class OtherWebsitesCannotActAsYou(AccountTestCase):
    def test_a_foreign_origin_cannot_change_anything_while_you_are_signed_in(self):
        self.signup()
        cid = self.say("I am stressed about school")["chatId"]
        for call in (lambda: self.client.post("/auth/logout", headers=EVIL),
                     lambda: self.client.patch(f"/chats/{cid}", json={"title": "hacked"}, headers=EVIL),
                     lambda: self.client.delete(f"/chats/{cid}", headers=EVIL),
                     lambda: self.client.post("/auth/delete", json={"password": PW}, headers=EVIL)):
            r = call()
            self.assertEqual((r.status_code, r.json()), (403, {"error": "forbidden_origin"}))
        self.assertEqual(self.client.get("/auth/me").json(), {"user": {"username": "maya_s"}})
        chat = self.client.get(f"/chats/{cid}").json()["chat"]
        self.assertEqual(chat["title"], "School stress")

    def test_a_foreign_origin_cannot_save_into_your_account_through_chat(self):
        self.signup()
        r = self.client.post("/chat", json=chat_body("a message sent by another site"), headers=EVIL).json()
        self.assertEqual(set(r), {"status", "reply", "risk_flag"})  # treated as signed out
        self.assertEqual(self.count("messages"), 0)

    def test_foreign_origins_cannot_sign_up_or_log_in(self):
        for path in ("/auth/signup", "/auth/login"):
            r = self.client.post(path, json={"username": "maya_s", "password": PW}, headers=EVIL)
            self.assertEqual(r.status_code, 403)
        self.assertEqual(self.count("users"), 0)

    def test_the_local_dev_origin_works_and_credentials_are_allowed_by_cors(self):
        self.assertEqual(self.signup().status_code, 201)
        r = self.client.post("/chat", json=chat_body("hello"), headers=LOCAL).json()
        self.assertTrue(r["saved"])
        pre = self.client.options("/chats/abc", headers={**LOCAL, "Access-Control-Request-Method": "DELETE"})
        self.assertEqual(pre.headers.get("access-control-allow-origin"), LOCAL["Origin"])
        self.assertEqual(pre.headers.get("access-control-allow-credentials"), "true")
        evil = self.client.options("/chats/abc", headers={**EVIL, "Access-Control-Request-Method": "DELETE"})
        self.assertIsNone(evil.headers.get("access-control-allow-origin"))


class RecoveryCodes(AccountTestCase):
    """No email, so a forgotten password is fixed with the code shown once at sign-up."""

    NEW_PW = "a brand new passphrase"

    def setUp(self):
        super().setUp()
        self.code = self.signup().json()["recoveryCode"]
        self.client.post("/auth/logout")

    def recover(self, code=None, name="maya_s", password=None, client=None, **headers):
        return (client or self.client).post(
            "/auth/recover",
            json={"username": name, "recoveryCode": code or self.code, "newPassword": password or self.NEW_PW},
            headers=headers or None,
        )

    def test_the_code_resets_the_password_signs_you_in_and_keeps_your_chats(self):
        self.signup(self.new_client(), name="other_u")  # someone else, to prove isolation below
        first = self.new_client()
        first.post("/auth/login", json={"username": "maya_s", "password": PW})
        cid = self.say("I am stressed about school", client=first)["chatId"]
        other_device = self.new_client()  # a session that must die when the password is reset
        other_device.post("/auth/login", json={"username": "maya_s", "password": PW})

        r = self.recover()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["user"], {"username": "maya_s"})
        self.assertEqual(self.client.get("/auth/me").json(), {"user": {"username": "maya_s"}})
        self.assertEqual(self.client.get(f"/chats/{cid}").json()["chat"]["title"], "School stress")
        # the old password is dead, the new one works, and every other sign-in was ended
        self.assertEqual(self.new_client().post("/auth/login", json={"username": "maya_s", "password": PW}).status_code, 401)
        self.assertEqual(self.new_client().post("/auth/login", json={"username": "maya_s", "password": self.NEW_PW}).status_code, 200)
        self.assertEqual(other_device.get("/auth/me").json(), {"user": None})
        self.assertEqual(first.get("/auth/me").json(), {"user": None})

    def test_a_code_works_once_and_hands_back_a_new_one(self):
        r = self.recover()
        fresh = r.json()["recoveryCode"]
        self.assertNotEqual(fresh, self.code)
        again = self.recover(password="yet another passphrase", client=self.new_client())
        self.assertEqual((again.status_code, again.json()), (401, {"error": "bad_recovery"}))
        self.assertEqual(self.recover(code=fresh, password="yet another passphrase", client=self.new_client()).status_code, 200)

    def test_dashes_spaces_and_case_do_not_matter(self):
        typed = self.code.replace("-", " ").lower()
        self.assertEqual(self.recover(code=typed).status_code, 200)

    def test_wrong_code_unknown_user_and_no_code_on_file_look_identical(self):
        wrong = self.recover(code="AAAA-BBBB-CCCC-DDDD-EEEE")
        unknown = self.recover(name="nobody_here")
        self.sql("UPDATE users SET recovery_hash = NULL")
        nocode = self.recover()
        for r in (wrong, unknown, nocode):
            self.assertEqual((r.status_code, r.json()), (401, {"error": "bad_recovery"}))
        self.assertEqual(self.new_client().post("/auth/login", json={"username": "maya_s", "password": PW}).status_code, 200)

    def test_a_weak_new_password_does_not_use_up_the_code(self):
        r = self.recover(password="short")
        self.assertEqual((r.status_code, r.json()), (400, {"error": "password_short"}))
        self.assertEqual(self.recover(code=self.code).status_code, 200)

    def test_the_code_is_stored_only_as_a_hash(self):
        plain = self.code.replace("-", "")
        raw = self.db.read_bytes() + b"".join(p.read_bytes() for p in self.db.parent.glob("test.db-*"))
        self.assertNotIn(plain.encode(), raw)
        self.assertNotIn(self.code.encode(), raw)
        stored = self.sql("SELECT recovery_hash FROM users")[0]
        self.assertRegex(stored, r"^[0-9a-f]{64}$")

    def test_guessing_is_throttled(self):
        for _ in range(accounts_api.RECOVERY_FAILURES_PER_HOUR):
            self.assertEqual(self.recover(code="AAAA-BBBB-CCCC-DDDD-EEEE").status_code, 401)
        blocked = self.recover(code="AAAA-BBBB-CCCC-DDDD-EEEE")
        self.assertEqual((blocked.status_code, blocked.json()), (429, {"error": "too_many_attempts"}))
        # even the right code is refused for now: a guesser cannot learn it by trying
        self.assertEqual(self.recover().status_code, 429)

    def test_a_foreign_origin_cannot_reset_a_password(self):
        r = self.recover(**EVIL)
        self.assertEqual((r.status_code, r.json()), (403, {"error": "forbidden_origin"}))
        self.assertEqual(self.new_client().post("/auth/login", json={"username": "maya_s", "password": PW}).status_code, 200)

    def test_a_signed_in_person_can_get_a_new_code_and_the_old_one_dies(self):
        self.client.post("/auth/login", json={"username": "maya_s", "password": PW})
        wrong = self.client.post("/auth/recovery-code", json={"password": "not my password"})
        self.assertEqual((wrong.status_code, wrong.json()), (401, {"error": "bad_credentials"}))
        r = self.client.post("/auth/recovery-code", json={"password": PW})
        fresh = r.json()["recoveryCode"]
        self.assertNotEqual(fresh, self.code)
        self.assertEqual(self.recover(client=self.new_client()).status_code, 401)  # the old code
        self.assertEqual(self.recover(code=fresh, client=self.new_client()).status_code, 200)

    def test_new_code_needs_you_to_be_signed_in_and_from_an_allowed_origin(self):
        self.assertEqual(self.client.post("/auth/recovery-code", json={"password": PW}).status_code, 401)
        self.client.post("/auth/login", json={"username": "maya_s", "password": PW})
        r = self.client.post("/auth/recovery-code", json={"password": PW}, headers=EVIL)
        self.assertEqual(r.status_code, 403)

    def test_the_code_is_never_in_later_responses_or_logs(self):
        with self.assertLogs("uvicorn.error", level="INFO") as logs:
            logging.getLogger("uvicorn.error").info("start")
            self.recover()
        joined = "\n".join(logs.output)
        for secret in (self.code, self.code.replace("-", ""), self.NEW_PW, "maya_s"):
            self.assertNotIn(secret, joined)
        self.client.post("/auth/login", json={"username": "maya_s", "password": self.NEW_PW})
        self.assertNotIn("recoveryCode", self.client.get("/auth/me").text)
        self.assertNotIn("recoveryCode", self.client.get("/chats").text)

    def test_databases_from_before_recovery_codes_are_upgraded_in_place(self):
        old = Path(self.db.parent) / "old.db"
        with closing(sqlite3.connect(old)) as conn:
            conn.executescript("CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, pw_hash TEXT NOT NULL, created_at INTEGER NOT NULL);")
            conn.commit()
        with mock.patch.object(accounts, "DB_PATH", old):
            made = accounts.create_user("old_user", PW)
            self.assertTrue(made["recovery_code"])
            self.assertIsNotNone(accounts.reset_password("old_user", made["recovery_code"], self.NEW_PW))


if __name__ == "__main__":
    unittest.main()
