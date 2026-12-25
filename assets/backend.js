// MindSpace — chat backend client.
//
// The entire chat backend — the local scripted mock (keyword classifier,
// risk-phrase detection, reply pools) AND the live Claude-backed path —
// now lives in Python (server/), not here. This file's only job is to
// POST each message to that server and return its response. See
// server/README.md (or the root README) for how to run it.
//
// Both paths resolve the same shape: { status, reply: string|null, risk_flag: bool }
(function () {
  const cfg = window.MINDSPACE_CONFIG || {};
  const BACKEND_URL = cfg.BACKEND_URL || 'http://localhost:8787';

  // Always resolves to { status, reply, risk_flag } where status is one of
  // ok | crisis | out_of_scope | unavailable. A network failure, timeout,
  // 429 or 5xx is "unavailable" — NOT "crisis": the UI shows a calm retry
  // plus 988/741741, never the suicide-risk panel, and never a made-up
  // reply to a message the server did not screen.
  //
  // `chatId` is only meaningful when signed in: it names the saved chat this
  // message continues (omit it to start a new one). The cookie is sent so the
  // server can tell who is signed in; signed out, the server ignores it and
  // stores nothing. A signed-in response also carries { saved, chatId }.
  // `extra.temporary` asks the server not to save this exchange even when signed in.
  async function sendToGuide(guideId, lang, history, message, chatId, extra) {
    try {
      const payload = { guideId, lang, history, message };
      if (chatId) payload.chatId = chatId;
      if (extra && extra.temporary) payload.temporary = true;
      const res = await fetch(`${BACKEND_URL}/chat`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.status) {
        return { status: 'unavailable', reply: null, risk_flag: false };
      }
      return data;
    } catch (err) {
      console.error('MindSpace backend unreachable:', err);
      return { status: 'unavailable', reply: null, risk_flag: false };
    }
  }

  async function checkHealth() {
    try {
      const res = await fetch(`${BACKEND_URL}/health`, { method: 'GET' });
      if (!res.ok) return { reachable: false, live: false };
      const data = await res.json();
      return { reachable: true, live: !!data.live };
    } catch (err) {
      return { reachable: false, live: false };
    }
  }

  window.MindspaceBackend = { sendToGuide, checkHealth, backendUrl: BACKEND_URL };
})();
