"""Source-level guards for the desktop buddy shell (desktop/main.js, preload.js).

Electron is not run in the test suite (it needs the Electron binary and a
screen), so these only check what can be checked from the files: that they
parse, and that the locks that keep the window a plain viewer of the MindSpace
site have not been quietly removed. They are not a substitute for launching it.
"""
import shutil
import subprocess
import unittest
from pathlib import Path

DESKTOP = Path(__file__).resolve().parents[2] / "desktop"
MAIN = (DESKTOP / "main.js").read_text(encoding="utf-8")
PRELOAD = (DESKTOP / "preload.js").read_text(encoding="utf-8")
BUDDY_PAGE = (DESKTOP.parent / "buddy.html").read_text(encoding="utf-8")


class DesktopShell(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "node is not installed")
    def test_files_parse(self):
        for name in ("main.js", "preload.js"):
            proc = subprocess.run(["node", "--check", str(DESKTOP / name)], capture_output=True, text=True, timeout=30)
            self.assertEqual(proc.returncode, 0, f"{name}: {proc.stderr}")

    def test_window_is_locked_down(self):
        for needle in ("contextIsolation: true", "nodeIntegration: false", "sandbox: true", "webSecurity: true"):
            self.assertIn(needle, MAIN, f"main.js lost {needle!r}")

    def test_it_only_loads_the_site(self):
        for needle in ("will-navigate", "will-frame-navigate", "setWindowOpenHandler", "u.origin !== SITE"):
            self.assertIn(needle, MAIN)
        # plain http is only for this computer
        self.assertIn("(u.protocol === 'http:' && local)", MAIN)

    def test_only_notifications_are_allowed(self):
        self.assertIn("setPermissionRequestHandler", MAIN)
        self.assertIn("permission === 'notifications'", MAIN)

    def test_messages_only_from_the_buddy_page(self):
        self.assertIn("fromBuddyPage(event)", MAIN)
        self.assertIn("frame === win.webContents.mainFrame", MAIN)
        self.assertIn("frame.url.startsWith(SITE + '/')", MAIN)

    def test_only_safe_links_leave_the_app(self):
        self.assertIn("['https:', 'tel:', 'sms:']", MAIN)
        self.assertNotIn("shell.openExternal(url)", MAIN)  # always through the checked helper or a validated path

    def test_preload_exposes_functions_not_electron(self):
        self.assertIn("exposeInMainWorld('buddyHost'", PRELOAD)
        # ipcRenderer is used inside the functions; it must never be handed to the page itself
        exposed = PRELOAD.split("exposeInMainWorld('buddyHost',", 1)[1]
        self.assertNotRegex(exposed, r"^\s*ipcRenderer\s*[,:]", "ipcRenderer must not be exposed directly")
        self.assertNotIn("require:", exposed)

    def test_autostart_is_never_switched_on_by_itself(self):
        # it is only set through the page's Save button or the tray checkbox
        self.assertEqual(MAIN.count("setLoginItemSettings"), 1)
        self.assertNotIn("openAtLogin: true", MAIN)


class BuddyStartsAsAFace(unittest.TestCase):
    """The buddy is a small face that expands only when clicked. It must never open
    its panel on its own (not at launch, not for the daily check-in, not for a nudge)."""

    def test_the_daily_check_in_asks_but_does_not_open(self):
        line = next(l for l in BUDDY_PAGE.splitlines() if "r.action === 'daily'" in l)
        self.assertNotIn("openPanel(", line)
        self.assertIn("notify(", line)

    def test_a_nudge_does_not_open_the_panel(self):
        line = next(l for l in BUDDY_PAGE.splitlines() if "r.action === 'nudge'" in l)
        self.assertNotIn("openPanel(", line)

    def test_launch_opens_only_after_coming_back_from_signing_in(self):
        start = BUDDY_PAGE.split("(async function start()", 1)[1].split("})();", 1)[0]
        self.assertEqual(start.count("openPanel("), 1, "start() may open the panel in one place only")
        self.assertIn("cameBack", start.split("openPanel(", 1)[0].splitlines()[-1])
        self.assertIn("host.setState('bubble')", start)

    def test_closing_never_hides_the_face(self):
        close = BUDDY_PAGE.split("function closePanel()", 1)[1].split("function markActive", 1)[0]
        self.assertIn("host.setState('bubble')", close)
        self.assertNotIn("'hidden'", close)


class GreetingBubble(unittest.TestCase):
    """The small bubble next to the face. It is on the desktop where others can see it,
    so its words must be neutral; and it must never grab focus or open the panel."""

    def test_the_shell_has_a_peek_size_and_allows_the_state(self):
        self.assertRegex(MAIN, r"peek: \{ w: \d+, h: 84 \}")
        self.assertIn("['hidden', 'bubble', 'peek', 'panel'].includes(state)", MAIN)

    def test_only_the_panel_takes_focus(self):
        self.assertIn("if (state === 'panel') { win.show(); win.focus(); } else win.showInactive();", MAIN)

    def test_the_bubble_never_uses_the_rough_day_wording(self):
        line = next(l for l in BUDDY_PAGE.splitlines() if "showPeek(tr(" in l).split("//")[0]   # code, not the comment
        self.assertNotIn("rough", line)
        self.assertIn("b_bubble_daily", line)
        self.assertIn("b_n_normal", line)

    def test_opening_the_panel_clears_the_bubble(self):
        open_fn = BUDDY_PAGE.split("function openPanel(which)", 1)[1].split("function closePanel", 1)[0]
        self.assertIn("clearPeek()", open_fn)

    def test_the_bubble_goes_away_by_itself(self):
        self.assertIn("setTimeout(hidePeek, 25000)", BUDDY_PAGE)


if __name__ == "__main__":
    unittest.main()
