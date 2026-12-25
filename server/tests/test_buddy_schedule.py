"""Runs the desktop buddy's timing rules (assets/buddy-schedule.js) under Node.

When the buddy asks "how are you doing?", when it stays quiet (quiet hours,
paused, the panel already open, the daily limit) and when a rough start makes it
check in sooner are plain functions, checked here against times worked out by
hand, including a minute-by-minute run over several days. Run in two time zones,
one with daylight saving, because local-time code is where this goes wrong.
Skipped, loudly, when Node is not installed.
"""
import os
import shutil
import subprocess
import unittest
from pathlib import Path

CHECK = Path(__file__).with_name("buddy_schedule_check.js")


@unittest.skipUnless(shutil.which("node"), "node is not installed; buddy schedule checks not run")
class BuddySchedule(unittest.TestCase):
    def run_in(self, tz: str) -> str:
        proc = subprocess.run(
            ["node", str(CHECK)], capture_output=True, text=True, timeout=60, env={**os.environ, "TZ": tz}
        )
        self.assertEqual(proc.returncode, 0, f"[{tz}]\n{proc.stdout}\n{proc.stderr}")
        self.assertIn("checks passed", proc.stdout)
        return proc.stdout

    def test_rules_in_utc(self):
        out = self.run_in("UTC")
        self.assertGreater(int(out.split()[0]), 80)  # the whole file ran, simulations included

    def test_rules_in_new_york(self):
        self.run_in("America/New_York")


if __name__ == "__main__":
    unittest.main()
