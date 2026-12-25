// MindSpace — account and saved-chat client.
//
// Signing in is a cookie the server sets (HttpOnly: this script can never read
// it), so every call here sends credentials. Every function resolves, never
// throws: a network failure comes back as { ok:false, status:0, error:'network' }.
(function () {
  const BASE = (window.MINDSPACE_CONFIG || {}).BACKEND_URL || 'http://localhost:8787';

  async function call(method, path, body) {
    try {
      const res = await fetch(BASE + path, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data, error: res.ok ? null : data.error || 'generic' };
    } catch (err) {
      return { ok: false, status: 0, data: {}, error: 'network' };
    }
  }

  window.MindspaceAccount = {
    backendUrl: BASE,
    async me() {
      const r = await call('GET', '/auth/me');
      return r.ok && r.data.user ? r.data.user : null;
    },
    signup: (username, password) => call('POST', '/auth/signup', { username, password }),
    login: (username, password) => call('POST', '/auth/login', { username, password }),
    logout: () => call('POST', '/auth/logout'),
    deleteAccount: (password) => call('POST', '/auth/delete', { password }),
    // Forgot the password: username + the recovery code from sign-up + a new password.
    recover: (username, recoveryCode, newPassword) => call('POST', '/auth/recover', { username, recoveryCode, newPassword }),
    // Signed in: a fresh recovery code (the old one stops working). Needs the password.
    newRecoveryCode: (password) => call('POST', '/auth/recovery-code', { password }),
    // With `q`, only chats whose title or messages contain it.
    async listChats(q) {
      const r = await call('GET', '/chats' + (q ? '?q=' + encodeURIComponent(q) : ''));
      return r.ok ? r.data.chats : null;
    },
    // Mood history (the check-in tool saves here when signed in).
    saveMood: (score, feelings) => call('POST', '/moods', { score, feelings }),
    async listMoods(days) {
      const r = await call('GET', '/moods?days=' + (days || 30));
      return r.ok ? r.data.moods : null;
    },
    clearMoods: () => call('DELETE', '/moods'),
    // The safety plan: one per person, in fixed sections.
    async getSafetyPlan() {
      const r = await call('GET', '/safety-plan');
      return r.ok ? r.data.safetyPlan : null;
    },
    saveSafetyPlan: (plan) => call('PUT', '/safety-plan', { plan }),
    deleteSafetyPlan: () => call('DELETE', '/safety-plan'),
    async getChat(id) {
      const r = await call('GET', '/chats/' + encodeURIComponent(id));
      return r.ok ? r.data.chat : null;
    },
    renameChat: (id, title) => call('PATCH', '/chats/' + encodeURIComponent(id), { title }),
    deleteChat: (id) => call('DELETE', '/chats/' + encodeURIComponent(id)),
  };
})();
