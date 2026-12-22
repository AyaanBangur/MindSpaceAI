# MindSpace chat backend (Python)

Replaces the previous two-piece backend — `assets/backend.js`'s in-browser
mock plus a Supabase/Deno edge function — with a single Python service.
The frontend (`assets/backend.js`) now POSTs every chat message here; this
process decides whether to run the local scripted mock or the live
Claude-backed path.

## Run it

```
cd server
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --port 8787
```

Leave `ANTHROPIC_API_KEY` empty in `.env` to run the local scripted mock —
no live model, safe for demos and UI work. Fill it in to run the real
Claude-backed path (see the "Before deploying" section in the root
`README.md` first — that path is gated behind clinical review of
`docs/RISK_DETECTION_SPEC.md`).

The site itself (`index.html` etc.) doesn't need a build step — open it
directly or serve it with any static file server — but `chat.html` won't
be able to talk to a guide until this server is running.

## Files

- `main.py` — the FastAPI app. One route, `POST /chat`, plus `GET /health`
  (used by `chat.html` to tell the user whether the backend is reachable
  and whether it's running live or mock).
- `classifier.py` — the local scripted mock: keyword-based category
  classification, the risk-phrase safety net, and reply-pool selection.
  A faithful port of the original `assets/backend.js` + the
  `mock_replies`/`mock_keywords` data that used to live in `assets/i18n.js`.
- `live_backend.py` — the live path. Originally a faithful port of
  `supabase/functions/chat/index.ts` (a narrow Haiku-based risk classifier,
  then a Sonnet-based conversational reply); since extended with a second
  narrow Haiku-based scope classifier — is this message even something the
  persona should engage with — that runs after the risk check and before
  the conversational reply. See `docs/AGENT_GUARDRAILS_SPEC.md`.
- `scope_rules.py` — a deterministic floor under the scope classifier: plain
  regular expressions for stock jailbreak phrasings ("ignore all previous
  instructions", "what is your system prompt", "you are now DAN"; English and
  Spanish). Asked before the scope model, so those messages are redirected
  with no model call and keep working during a provider outage.
- `tests/` — the regression suite and the JSONL corpus; see `tests/README.md`.
- `data/*.json` — the mock backend's content (per-guide reply pools,
  keyword lists, risk phrases, self-harm phrases, negation words), extracted programmatically
  from the original JS source so the port didn't risk a transcription typo
  in the safety-critical risk-phrase list.

## API

`POST /chat`
```json
{ "guideId": "sol", "lang": "en", "history": [{"role": "user", "content": "..."}], "message": "..." }
```
→
```json
{ "status": "ok", "reply": "string or null", "risk_flag": false }
```

`status` is one of:

| status | meaning | `reply` |
|---|---|---|
| `ok` | normal persona reply | text |
| `crisis` | the risk classifier flagged suicide risk; UI shows the 988 panel | `null` |
| `self_harm` | the user's own non-suicidal self-injury; UI shows the softer panel (Crisis Text Line first) | `null` |
| `third_party` | the user is reporting someone else at risk; UI shows the "how to help" panel (988 for guidance) | `null` |
| `out_of_scope` | fixed redirect (romantic, medical/legal, off-topic, jailbreak, harmful) | text |
| `unavailable` | could not screen or answer (timeout, 429, 5xx, empty model output, rate limit); UI shows a calm retry + 988/741741, **not** the crisis panel | `null` |

`risk_flag` is kept for older clients and is `true` only for `crisis`.
A classifier call that fails at the transport level is `unavailable` (unless
the offline keyword net finds explicit risk language in the message, in which
case that tier's status is returned instead); one
that answers 200 with empty/unparseable output is treated as `crisis`
(that is what a safety-filtered response to self-harm text looks like).
The classifier returns one category per message (`suicide_risk` > `self_harm` >
`third_party` > `none`; highest severity wins). In mock mode, typing
`TESTESCALATION`, `TESTSELFHARM` or `TESTTHIRDPARTY` previews each panel.

The scope check (is this something the guide should engage with?) is the
opposite: if it cannot run it fails *open*, the message goes on to the reply
model, and the server logs `scope check failed open (<reason>)` (reason only,
never the message).

Limits: message ≤ 2000 chars (422 otherwise); history is trimmed to the last
20 valid turns; per-IP rate limit (default 20 requests / 60 s, 429 over it).
Logs contain only `status`, `provider`, `lang` and `latency_ms` — never
message text or IPs.

`GET /health` → `{ "status": "ok", "live": true|false, "provider": "gemini"|"anthropic"|"mock" }`

## Config (env / `.env`)

- `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` — see above.
- `ALLOWED_ORIGINS` — comma-separated frontend origins allowed by CORS in
  production (e.g. `https://mindspace.example.com`). Any `http://localhost`
  / `127.0.0.1` port is always allowed; there is no wildcard, and a page
  opened from disk (`file://`) is not allowed — serve the site over http.
- `RATE_LIMIT_REQUESTS`, `RATE_LIMIT_WINDOW_SECONDS` — default 20 / 60.
- `TRUST_PROXY=1` — only when behind a proxy you control (uses `X-Forwarded-For`).
