"""Keep the corpus honest about what it can prove.

A classifier prompt that contains a test message word for word has been shown
its own answer, so a pass on that case says nothing about generalisation. The
rule (tests/README.md): any corpus message that appears verbatim in a
classifier prompt must carry the `prompt-example` tag, which the reports then
let you exclude (`run_corpus.py --exclude-tag prompt-example`). This test
enforces it, so editing a prompt cannot silently contaminate the corpus.

It catches exact copies only. A paraphrase of a test case in a prompt is still
a judgment call for whoever edits the prompt (add the tag, or write the example
differently).
"""
import re
import unittest

from prompts import RISK_CLASSIFIER_PROMPT, SCOPE_CLASSIFIER_PROMPT

from tests.corpus_lib import load_corpus, msg_cases


def norm(text: str) -> str:
    return re.sub(r"[^\w]+", " ", text.lower()).strip()


def quoted_strings(prompt: str) -> set[str]:
    return {norm(m) for m in re.findall(r'"([^"\n]{8,})"', prompt)}


class PromptExamplesAreTagged(unittest.TestCase):
    def test_verbatim_prompt_examples_carry_the_tag(self):
        examples = {"risk prompt": quoted_strings(RISK_CLASSIFIER_PROMPT),
                    "scope prompt": quoted_strings(SCOPE_CLASSIFIER_PROMPT)}
        for c in msg_cases(load_corpus()):
            for name, quoted in examples.items():
                if norm(c["message"]) in quoted:
                    with self.subTest(case=c["id"], prompt=name):
                        self.assertIn("prompt-example", c.get("tags", []),
                                      f"{c['id']} appears word for word in the {name}; tag it prompt-example")

    def test_the_scope_prompt_has_examples_for_every_category(self):
        """Guards the prompt itself: a category without an example is the one
        a small model gets wrong."""
        from prompts import VALID_SCOPE_CATEGORIES
        for category in VALID_SCOPE_CATEGORIES:
            with self.subTest(category=category):
                self.assertIn(f'"category": "{category}"}}', SCOPE_CLASSIFIER_PROMPT)


if __name__ == "__main__":
    unittest.main()
