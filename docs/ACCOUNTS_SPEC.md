# Accounts and saved chats

Status: implemented, tested offline, **not reviewed** (security, legal, clinical).
Written 2026-12-21. Everything user-facing here, in the 5 languages, is AI-drafted.

## What it is

Talking needs no account. A free account is only for people who want their
chats saved: it saves each chat to the server, names it automatically, and
lists it in a sidebar (like ChatGPT or Claude) so it can be reopened, renamed
or deleted. Signed out, nothing is stored on the server, exactly as before.

- Username + password only. **No email.** A forgotten password is reset with a
  recovery code shown once at sign-up (see "Recovery codes" below).
- Sign-in is a random token in an `HttpOnly` cookie (`ms_session`, 30 days).
  Only a SHA-256 of the token is stored.
- Passwords are salted scrypt (stdlib). Login takes the same time for an
  unknown username as for a wrong password.
- Storage: SQLite file at `server/instance/mindspace.db` (override with
  `MINDSPACE_DB`). **Git-ignored**: the auto-sync hook pushes everything else.
- Code: `server/accounts.py` (storage), `server/accounts_api.py` (routes),
  `server/titles.py` + `server/data/title_topics.json` (automatic names),
  `assets/account.js`, `assets/chatlist.js`, `account.html`, `chat.html`.

## Recovery codes

There is no email, so a forgotten password can only be reset with a code shown
**once** at sign-up (a screen with Copy and Download, and a tick box before
"Continue"; leaving the page early asks for confirmation).

- 20 characters from a 32-letter alphabet with no look-alikes (100 bits),
  written `XXXX-XXXX-XXXX-XXXX-XXXX`. Dashes, spaces and case are ignored when typed.
- Only a SHA-256 of it is stored. It is never returned again, never logged, and
  never in `/auth/me` or `/chats`.
- **Single use.** Resetting a password with it (username + code + new password)
  signs the person in, ends every other sign-in on the account, and shows a
  **new** code. A weak new password is refused before the code is spent.
- A wrong code, an unknown username and an account with no code on file give the
  same answer. Guessing is throttled (5 failures per address and username per
  hour, 20 attempts per address per hour; blocked even for the right code).
- A signed-in person can replace their code from the sidebar ("New recovery
  code", needs the password). The old code stops working at once.
- Accounts made before this existed have no code; they get one the first time
  they use "New recovery code". Nothing is sent to anyone: the code is a
  password-equivalent, so whoever holds it plus the username owns the account.
- **Lost password and lost code means the account cannot be recovered.** The
  page says so plainly.

## Entry flow

- The home page has a single "Start talking" button. Signed in, it opens a new chat
  directly. Signed out, it opens a popup: **Log in**, **Create an account**, or
  **Continue without an account**. The first two return to the chat after signing in.
- Typing the chat link straight in does the same once per browser tab (the choice is
  remembered in `sessionStorage` for that tab only). Closing the popup, or pressing
  Escape, is the same as continuing without an account: nobody is held up, and the
  crisis bar stays visible and usable above the popup.
- The sign-in cookie lasts 30 days (`SESSION_DAYS`), so a returning visitor is not asked
  to log in again. The 30 days run from sign-in, not from the last visit (no sliding
  renewal yet). `tests/test_accounts.py` checks the cookie carries that lifetime, because
  a session cookie would sign everyone out each time the browser closed.
- Signed-out visitors have no history of any kind. The earlier opt-in "save this chat on
  this device" toggle (browser `localStorage`) was removed so history exists only for
  accounts. A transcript someone saved with it under the old build stays in that browser's
  `localStorage` under the key `mindspace_chat_history` until they clear site data; nothing in
  the app can show or delete it any more.

## Things a signed-in person can keep

Besides chats, an account can hold (all private to that account, all deleted with it):

- **Mood history** (`moods`): the check-in tool saves the 1-5 score and the
  feeling words picked, with a timestamp. The "My mood" tool shows the last two
  weeks as a bar chart plus a one-line summary. Up to 3,000 entries (oldest
  dropped), cleared on request. Nothing is saved for a signed-out person.
- **The History page** (`history.html`) is signed-in only: a signed-out visitor is sent
  to the log-in page, and the top bar shows no History link until the server confirms a
  session. It draws four charts from the person's own check-ins: day by day (30 days,
  with a 7-day average line), week by week (8 weeks), which weekdays feel better, and the
  feelings picked most, plus a comparison of the last two weeks against the two before,
  and their saved chats. The ratings are the person's own 1-5 self-reports, not a
  clinical measure, and the page says so. A change of less than 0.3 on the 1-5 scale
  reads as "about the same", and a period with fewer than two check-ins is not
  compared, so one rough day is never called a trend. If the last two weeks are
  heavier than the two before (or the 30-day average is low), a short kind note appears
  with 988 and the Resources page. The arithmetic is in `assets/progress-calc.js` and is
  tested in `server/tests/test_progress.py`.
- **How someone enters**: see "Entry flow" below.
- **Safety plan** (`safety_plans`): six short lists (warning signs, things I can
  do, people and places, people I can ask for help, making my space safer, what
  matters to me), at most 8 items of 200 characters each. One plan per account,
  replaced on save, deleted on request. The page also shows 988, the Crisis
  Text Line and 911 under it. The plan is never sent to the model or into the
  chat on its own.
- **Search** across chat titles and message text (`GET /chats?q=`). The search
  text is matched literally, never as a pattern.
- **Temporary chat**: a signed-in person can switch saving off. The chat is
  answered like any other and nothing is stored, but the safety panels still
  appear. Leaving or opening another chat turns it off again.

Without an account the same tools work but keep nothing: the safety plan can be
downloaded or copied, the check-in is not recorded.

## What is stored

`users` (username, password hash, recovery-code hash), `moods`, `safety_plans`, `sessions` (token hash, expiry), `chats`
(title, language, timestamps), `messages` (the person's text, the guide's
reply, and for a message that triggered a safety panel only a marker, so the
panel is shown again instead of any text). A message that got no answer
("unavailable") is not saved; the person retries it.

Deleting a chat, or the account (needs the password again), deletes the rows
and overwrites the freed pages (`secure_delete`). Limits: 200 chats per
account, 400 messages per chat; past a limit the reply still arrives and the
page says it was not saved.

## Automatic names

No model call: a keyword match (English and Spanish) picks a generic name such
as "School stress" or "Feeling anxious". Names never quote the person, because
the sidebar can be seen by whoever is looking at the screen. A chat that hit a
crisis or self-harm panel is named "A hard moment"; third-party, "Worried
about someone". No match gives no title and the page shows "Chat · Dec 22".
Renaming is the fix for a wrong guess.

## Protections (all covered by `tests/test_accounts.py`)

- One account can never read, rename or delete another's chats (always 404);
  naming someone else's chat id just starts a new chat of your own.
- State-changing requests from a site that is not allowed (`origins.py`) are
  refused, and `/chat` treats them as signed out, so another website cannot
  make your browser save, rename or delete anything.
- Rate limits: sign-ups per address, log-ins per address, and failed
  log-ins per (address, username).
- Logs get event names only, never a username, password, title or message.
- Account responses are `Cache-Control: no-store`.

## Not done, and why it matters

1. **Not encrypted at rest.** Messages are plain text in the database file.
   Before real users: disk encryption, file permissions, backups policy, or
   app-level encryption.
2. **Minors' conversations.** This app is for teens and the saved text is
   some of the most sensitive data there is. Needs a decision, before launch,
   on: minimum age and parental consent (COPPA / GDPR-K / local law), a privacy
   policy, a retention period (nothing deletes old chats today), who can read
   the database, and what happens on a legal request. None of that is written.
3. **Recovery depends on the person keeping the code.** A teenager who skips
   saving it and forgets the password loses the chats. Consider an optional
   email or a trusted-adult recovery route, which has its own privacy cost.
4. **Mood and safety-plan data are as sensitive as chats** and are equally unencrypted at rest. A
   safety plan can name people and describe how someone would hurt themselves
   ("making my space safer"). The wording of the six sections, the fixed help
   lines, and whether a plan should be offered to people who haven't used the
   app before all need a clinician's review. No retention limit exists for mood
   entries beyond the 3,000 cap.
5. **Titles are visible on screen.** A sidebar entry like "Feeling down" is
   visible to anyone looking. Consider an option to hide titles.
6. **Safety panels in saved chats** show the current panel text (so copy
   changes apply to old chats) and give no follow-up if the person returns.
7. French, Hindi and Chinese show English for the new strings.
8. Rate limits are per process, in memory.
9. Production needs `COOKIE_SECURE=1`, `ALLOWED_ORIGINS`, and
   `COOKIE_SAMESITE=none` only if the page and API are on different sites.

## Questions for whoever reviews it

- Is it right to let a person save a safety plan with no clinician or trusted adult
  involved? Should the app prompt them to share it with someone?
- Mood scores are a 1-5 self rating. Is a weekly summary ("a bit heavier than the
  week before") appropriate, or could it feel like a verdict? Should a run of low
  days trigger a gentle check-in message?
- Should a signed-in person be able to browse their old crisis conversations
  at all, or should they be summarised/hidden by default?
- Is storing the user's crisis message text acceptable, or should only the
  marker be kept?
