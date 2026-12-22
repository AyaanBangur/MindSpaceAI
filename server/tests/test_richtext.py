"""Runs the chat-formatting renderer's checks (assets/richtext.js) under Node.

The renderer is browser code, but it is the one place a model reply turns
into HTML, so its "nothing can become markup" property is worth a real test.
Skipped, loudly, when Node is not installed.
"""
import shutil
import subprocess
import unittest
from pathlib import Path

CHECK = Path(__file__).with_name("richtext_check.js")


@unittest.skipUnless(shutil.which("node"), "node is not installed; richtext checks not run")
class RichTextRenderer(unittest.TestCase):
    def test_renderer_checks(self):
        proc = subprocess.run(["node", str(CHECK)], capture_output=True, text=True, timeout=30)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn("checks passed", proc.stdout)


if __name__ == "__main__":
    unittest.main()
