"""Runs the History-page maths (assets/progress-calc.js) under Node.

The charts on the History page are drawn from the person's own mood check-ins.
The numbers behind them (averages, the week-against-week comparison, what
counts as "about the same") are plain functions, checked here against a dataset
worked out by hand. Run in two time zones, one with a daylight-saving change,
because grouping check-ins into local days is where such code goes wrong.
Skipped, loudly, when Node is not installed.
"""
import os
import shutil
import subprocess
import unittest
from pathlib import Path

CHECK = Path(__file__).with_name("progress_check.js")


@unittest.skipUnless(shutil.which("node"), "node is not installed; progress checks not run")
class ProgressMaths(unittest.TestCase):
    def run_in(self, tz: str) -> str:
        proc = subprocess.run(
            ["node", str(CHECK)], capture_output=True, text=True, timeout=30, env={**os.environ, "TZ": tz}
        )
        self.assertEqual(proc.returncode, 0, f"[{tz}]\n{proc.stdout}\n{proc.stderr}")
        self.assertIn("checks passed", proc.stdout)
        return proc.stdout

    def test_checks_in_utc(self):
        out = self.run_in("UTC")
        self.assertGreater(int(out.split()[0]), 40)  # the full dataset ran, not just the DST part

    def test_daylight_saving_in_new_york(self):
        self.run_in("America/New_York")


if __name__ == "__main__":
    unittest.main()
