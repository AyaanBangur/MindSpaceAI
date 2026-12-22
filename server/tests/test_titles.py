"""Automatic chat names: right topic, generic wording, nothing the person said."""
import json
import re
import unittest
from pathlib import Path

import titles

DATA = json.loads((Path(__file__).parent.parent / "data" / "title_topics.json").read_text(encoding="utf-8"))


class AutoTitle(unittest.TestCase):
    def test_picks_the_topic_with_the_most_matches(self):
        self.assertEqual(titles.auto_title(["my exam, homework and grades are killing me"], "en"), "School stress")
        self.assertEqual(titles.auto_title(["I feel so anxious and I keep overthinking"], "en"), "Feeling anxious")
        self.assertEqual(titles.auto_title(["I just cannot sleep, it is insomnia again"], "en"), "Trouble sleeping")

    def test_wildcard_keywords_cover_word_endings(self):
        for message in ("so anxious", "anxiety is back", "I am stressed", "the stress is too much"):
            self.assertIsNotNone(titles.auto_title([message], "en"), message)

    def test_matches_whole_words_only(self):
        self.assertIsNone(titles.auto_title(["this is something else entirely"], "en"))  # "hi" inside "this"
        self.assertIsNone(titles.auto_title(["classical music is lovely"], "en"))        # "class" inside "classical"

    def test_nothing_recognisable_gives_no_title(self):
        self.assertIsNone(titles.auto_title(["asdf qwer zxcv"], "en"))
        self.assertIsNone(titles.auto_title([], "en"))
        self.assertIsNone(titles.auto_title(["   "], "en"))

    def test_a_plain_hello_is_named_but_loses_to_a_real_topic(self):
        self.assertEqual(titles.auto_title(["hey"], "en"), "Just checking in")
        self.assertEqual(titles.auto_title(["hey, I feel really anxious"], "en"), "Feeling anxious")

    def test_flagged_chats_get_a_neutral_name_whatever_was_said(self):
        said = ["my exam is tomorrow and I want to kill myself"]
        self.assertEqual(titles.auto_title(said, "en", {"crisis"}), "A hard moment")
        self.assertEqual(titles.auto_title(said, "en", {"self_harm"}), "A hard moment")
        self.assertEqual(titles.auto_title(["my friend said something scary"], "en", {"third_party"}),
                         "Worried about someone")
        self.assertEqual(titles.auto_title(said, "es", {"crisis"}), "Un momento difícil")

    def test_spanish_titles_and_keywords(self):
        self.assertEqual(titles.auto_title(["me siento muy triste y lloro mucho"], "es"), "Sentirme decaído/a")
        self.assertEqual(titles.auto_title(["tengo un examen y mucha tarea"], "es"), "Estrés escolar")

    def test_other_languages_use_english_keywords_and_english_titles(self):
        self.assertEqual(titles.auto_title(["so anxious about it"], "fr"), "Feeling anxious")
        self.assertIsNone(titles.auto_title(["je suis très inquiet"], "fr"))

    def test_apostrophes_and_case_do_not_matter(self):
        self.assertEqual(titles.auto_title(["I CAN\u2019T SLEEP"], "en"), "Trouble sleeping")

    def test_titles_are_short_and_never_echo_the_message(self):
        message = "my girlfriend dumped me and I hate myself and nobody understands"
        title = titles.auto_title([message], "en")
        self.assertIsNotNone(title)
        self.assertLessEqual(len(title), 40)
        for word in re.findall(r"[a-z]{4,}", message):
            self.assertNotIn(word, title.lower())


class TopicData(unittest.TestCase):
    def test_every_topic_has_english_title_and_keywords_and_compiles(self):
        for topic in DATA["topics"]:
            with self.subTest(topic["id"]):
                self.assertTrue(topic["title"]["en"])
                self.assertTrue(topic["keywords"]["en"])
                for lang in topic["keywords"]:
                    titles._keyword_regex(topic["keywords"][lang])

    def test_every_title_is_generic_and_short(self):
        for topic in DATA["topics"]:
            for text in topic["title"].values():
                self.assertLessEqual(len(text), 40, text)
        for text in [t for pair in DATA["safety"].values() for t in pair.values()]:
            self.assertLessEqual(len(text), 40, text)

    def test_no_title_names_a_self_harm_or_suicide_topic(self):
        banned = ("suicid", "kill", "self-harm", "self harm", "cut", "die", "suicidio", "matar")
        for topic in DATA["topics"]:
            for text in topic["title"].values():
                self.assertFalse(any(b in text.lower() for b in banned), text)
        for pair in DATA["safety"].values():
            for text in pair.values():
                self.assertFalse(any(b in text.lower() for b in banned), text)


if __name__ == "__main__":
    unittest.main()
