# MindSpace

Anonymous, guide-style peer support for teens — built for the moments
*before* a crisis, not a replacement for one. Not therapy, not a crisis
line replacement; always points to 988/911 when it matters.

## Status

- **Frontend:** built. Home page with a 6-guide picker (animated 2D
  avatars, voice preview), about, resources, and the chat UI, all
  supporting 5 languages (English, Spanish, French, Hindi, Chinese) and
  browser-native multi-voice text-to-speech.
- **Language maturity:** English and Spanish have been reviewed by a
  fluent speaker. French, Hindi, and Chinese are machine-assisted
  translations, clearly labeled "beta" in the UI — see
  `assets/i18n.js`. Do not remove that label without a native-speaker
  review; machine-translated crisis language is a real safety risk, not
  a polish detail.
- **Backend:** fully implemented as a Python service (`server/`, FastAPI)
  — a two-pass design where every message is screened by a narrow risk
  classifier *before* it ever reaches the conversational persona, per
  `docs/RISK_DETECTION_SPEC.md`. **Not yet deployed to real users.** That
  spec has not been reviewed by anyone with clinical/crisis background,
  which is the gate for turning this on for anyone other than the
  developer and reviewers. Until then, the server runs a local scripted
  mock (`server/classifier.py`) whenever no `ANTHROPIC_API_KEY` is
  configured — fully demoable, no live model required, but you do need
  this server running (see "Running locally" below).
- **Signed out, conversations are not saved.** Nobody needs an account to
  talk: each chat exists only in that browser tab, and nothing is stored
  on the server or in the browser. There is no history for signed-out visitors.
- **How people enter.** The home page has one button, "Start talking". Signed out, it
  opens a popup (log in, create an account, or continue without an account); signed in,
  it goes straight to a new chat. Typing `chat.html` straight into the address bar pops
  the same choice up once per tab. The top bar has no log-in or sign-up links; History,
  the user name and Log out appear only when signed in. The sign-in cookie lasts 30 days,
  so returning visitors are not asked to log in again.
- **Optional accounts save chats.** A free account (username and password,
  no email; a one-time recovery code resets a forgotten password) saves each chat to the server, names it automatically, and
  lists it in a sidebar on `chat.html` so it can be reopened, renamed or
  deleted. Signed-in people can also search their chats, turn saving off for a
  "temporary" chat, keep a mood history (from the check-in) and a private safety plan.
  `history.html` is signed-in only: it charts their own check-ins (day by day with a
  7-day average, week by week, which weekdays feel better, feelings picked most) and
  lists their saved chats. It redirects signed-out visitors to the log-in page.
  This stores people's conversations and mental-health notes, so it needs its own
  review before real users: see `docs/ACCOUNTS_SPEC.md`.

## Structure

```
index.html      home page: mission statement, one "Start talking" button, the start popup
about.html      mission, what this is/isn't
resources.html  988, Crisis Text Line, how to help a friend

history.html    signed-in only: mood charts and saved chats (nothing for signed-out visitors)
account.html    log in / create a free account
chat.html       conversation UI (calls the Python backend; see server/);
                signed in, it gets a sidebar of saved chats
assets/account.js, assets/chatlist.js, assets/chatlist.css, assets/i18n-account.js
                account client, the saved-chats sidebar, its styles and strings
assets/guides.js    shared guide roster (id/color/voice tuning/names/vibes)
assets/avatar.js    animated SVG avatar renderer (blink/talk/idle-bob)
assets/avatar.css   avatar animation styles
assets/i18n.js      shared UI language dictionary (en/es/fr/hi/zh)
assets/nav.js       who is signed in, for every page (shows History / name / Log out only when signed in)
assets/gate.js, assets/gate.css
                    the "log in / create an account / continue without an account" popup
assets/progress-calc.js
                    the numbers behind the History charts (pure functions, tested under Node)
buddy.html          the desktop buddy's page: floating face, quick chat, settings, check-in timer
assets/buddy-schedule.js, assets/i18n-buddy.js
                    when the buddy asks "how are you?" (pure functions, tested under Node) and its strings
desktop/            Electron shell that shows buddy.html in the bottom-right corner, with a tray icon and
                    start-with-computer; signed-in people only. See desktop/README.md (not packaged yet)
assets/richtext.js  safe formatter for the guide's replies (paragraphs, bold, short lists; HTML-escaped first)
assets/toolkit.js   in-chat tap-based tools: mood check-in and mood history, safety plan builder,
                    breathing, calm sounds (generated in the browser), 5-4-3-2-1 grounding, private
                    writing prompts, thought untangler, "tell someone" message helper, little wins,
                    this-or-that. No AI call. Mood history and the safety plan are saved only for a
                    signed-in account; everything else stores nothing. en + es copy, other languages
                    fall back to English
assets/toolkit.css  styles for the toolkit
assets/backend.js   thin chat client — POSTs every message to server/
assets/config.example.js   copy to assets/config.js (gitignored) to override the backend URL
server/main.py          FastAPI app — decides live vs. mock per request
server/classifier.py    local scripted mock (keyword classifier, risk-phrase net, reply pools)
server/live_backend.py  live Claude-backed path (risk classifier + conversational persona)
server/data/            mock reply pools / keyword lists / risk phrases, as JSON
docs/RISK_DETECTION_SPEC.md        risk-detection spec — DRAFT, unreviewed
server/tests/                       regression suite + JSONL corpus (see server/tests/README.md)
mindspace_project_plan.md          original build plan
```

## Running locally

The frontend is still no-build — open `index.html` directly, or serve the
folder with any static server. But it now always talks to the Python
backend for chat (there's no more all-client-side fallback), so start
that first:

```
cd server
pip install -r requirements.txt
cp .env.example .env        # leave ANTHROPIC_API_KEY empty to run the mock
uvicorn main:app --reload --port 8787
```

With no `ANTHROPIC_API_KEY` set, `/chat` runs the local scripted mock —
safe for demos, no live model required. `chat.html` shows a note under the
composer if it can't reach the server at all, or if it's reachable but
running in mock mode.

## Tests

```
cd server
..\venv\Scripts\python.exe -m unittest discover -s tests -t .     # offline, ~1s
..\venv\Scripts\python.exe tests/run_corpus.py --mode live         # spot check, uses the key in .env
```

The chat backend answers every message with one of six statuses: `ok`,
`crisis`, `self_harm`, `third_party`, `out_of_scope`, `unavailable` (see
`server/README.md`).

## Before deploying the real backend to real users

1. `docs/RISK_DETECTION_SPEC.md` reviewed by someone with clinical/crisis
   background (a counselor, psych professor, or crisis-line volunteer
   trainer), and its "Known gaps" section addressed or explicitly
   accepted.
2. Adversarial test pass against `server/live_backend.py`'s classifier —
   vague distress, explicit risk language, sarcasm, and non-English risk
   language specifically (see the spec's note that non-English risk
   phrasing hasn't been tested).
3. Set a real `ANTHROPIC_API_KEY` in `server/.env` (or your host's secret
   manager — never in this repo) and deploy `server/` somewhere that can
   run a long-lived Python process (Render, Railway, Fly.io, a VM, etc.).
4. Copy `assets/config.example.js` to `assets/config.js` (gitignored) and
   set `BACKEND_URL` to that deployment's URL.
