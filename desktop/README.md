# MindSpace desktop buddy

A small always-on-top helper. It is **just Sol's face** in the bottom-right corner of the
screen, even when the website isn't open, and it **never expands by itself**: not at
start, not for the daily check-in, not for a nudge. When something is waiting the
face wiggles and shows a dot, a small **greeting bubble** appears beside it ("Hey, how
are you doing today?"), and a quiet notification is sent. The bubble goes away by
itself after 25 seconds or with its ×, and the dot stays; the panel opens only when
you click the face or the bubble. The bubble uses neutral words only, even on a rough
day, because it sits on a screen other people may see. Click the face for:

- **Talk now**: a mini chat right there (the same chat, the same safety panels as the website)
- **New conversation**: start fresh with Sol
- **Open MindSpace in my browser**: a new chat on the website

It also **asks how you're doing** the first time it starts each day, and sends
**quiet check-in notifications** during the day. The rules:

| | |
|---|---|
| Daily check-in | First start each day, unless you already checked in today (on the website, say). The face asks (dot, wiggle, quiet notification); clicking it opens Sol's opening question. If you close the app before answering, it asks again at the next start. |
| Nudges | Every 4 hours (or 3, your choice) after you last talked to the buddy, were nudged or checked in. |
| Rough start | If your first check-in today was 1 or 2 (and the latest isn't better than 3): the first nudge comes 2 hours later, then every 3 hours, with a higher daily limit (6 instead of 4). |
| Never | During quiet hours (default 22:00 to 08:00), while paused, while the buddy is open, or past the daily limit. The panel is never opened for you. |

These rules live in [assets/buddy-schedule.js](../assets/buddy-schedule.js) and are tested in
`server/tests/buddy_schedule_check.js`.

## Run it

You need the MindSpace servers running (page server on 8532, backend on 8787), then:

```powershell
cd D:\MindSpaceAI\desktop
npm install
npm start
```

`npm install` downloads Electron (about 100 MB). The first time, the buddy asks you to
sign in, then to choose its settings. Nothing starts until you press **Save**: not the
check-ins, not "open when I turn on my computer".

To point it at a hosted site, set `siteUrl` in `config.json` (or the `MINDSPACE_SITE`
environment variable). Only `https` sites, or `http` on this computer, are accepted.

## Privacy choices

- **Notifications say only hello**, for example "Hey, just checking in. How's your day going?".
  They never mention moods, mental health or what was talked about, because they can show on a
  lock screen or a shared screen.
- **Settings and timers stay on this device** (the buddy's local storage). Nothing about them is
  sent to the server. The server only sees what the website already sees: the chat and mood
  check-ins, saved to the signed-in account.
- **Everything is opt-in and easy to stop**: pause for an hour or until tomorrow from the buddy's
  settings or the tray menu, switch check-ins off, hide the buddy, or sign out.
- **The window can only load the MindSpace site.** Other links open in your normal browser
  (web links, `tel:` and `sms:` only). Only notifications are allowed as a permission.

## Known limits

- **It signs in separately from your browser.** The buddy keeps its own login (30 days from
  sign-in), so you sign in once in the buddy even if you're signed in on the website.
- **Check-ins happen only while the buddy is running** (it starts with the computer if you choose that).
  There is no server-side push, so nothing reaches you while the computer is off.
- **Not packaged yet.** `npm start` is for development. A real installer for teenagers needs
  packaging (for example electron-builder) and a code-signing certificate, or Windows will warn
  about an unknown publisher. "Open when I turn on my computer" from `npm start` points at your
  development folder; the installed app handles this properly.
- **Voice input doesn't work in the buddy** (microphone permission is denied on purpose).
- Strings are English and Spanish only, AI-drafted and unreviewed.
- Open questions for the clinical reviewer: is a 3-hour nudge on rough days right, would any
  nudge be unwelcome or risky for a particular teen, and should rough days offer 988 more
  prominently in the buddy itself?
