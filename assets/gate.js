// MindSpace — the "log in, sign up, or continue without an account" popup.
//
// Shown when someone who is not signed in starts talking. "Continue without an
// account" is always one tap, as easy to reach as the other two, and the
// crisis bar above the page is never covered, so nobody is held up here.
(function () {
  const { t } = window.MindspaceI18n;
  const FLAG = 'ms_anon_ok';

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((c) => { if (c != null) el.append(c); });
    return el;
  }

  // The person already chose to talk without an account in this tab.
  function anonymousChosen() {
    try { return sessionStorage.getItem(FLAG) === '1'; } catch (e) { return false; }
  }
  function rememberAnonymous() {
    try { sessionStorage.setItem(FLAG, '1'); } catch (e) { /* private mode: they will just be asked again */ }
  }

  // opts: { lang, next, onAnonymous(), onClose() }
  //   next        the page to land on after logging in or signing up
  //   onAnonymous called when they pick "Continue without an account"
  //   onClose     called for Escape, the close button or a click outside
  function choose(opts) {
    if (document.querySelector('.gate-overlay')) return;
    const lang = opts.lang || 'en';
    const tr = (k) => t(lang, k);
    const previous = document.activeElement;
    const q = (mode) => `account.html?mode=${mode}&lang=${encodeURIComponent(lang)}` + (opts.next ? `&next=${encodeURIComponent(opts.next)}` : '');

    const finish = (cb) => {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      if (previous && previous.focus && cb !== opts.onAnonymous) previous.focus();
      if (cb) cb();
    };

    const login = h('a', { class: 'gate-btn primary', href: q('login') }, tr('gate_login'));
    const signup = h('a', { class: 'gate-btn', href: q('signup') }, tr('gate_signup'));
    const anon = h('button', { class: 'gate-btn ghost', type: 'button', onclick: () => { rememberAnonymous(); finish(opts.onAnonymous); } }, tr('gate_anon'));
    const close = h('button', { class: 'gate-x', type: 'button', 'aria-label': tr('gate_close'), onclick: () => finish(opts.onClose) }, '×');

    const card = h('div', { class: 'gate-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gate-h', 'aria-describedby': 'gate-p' },
      close,
      h('h2', { id: 'gate-h' }, tr('gate_title')),
      h('p', { id: 'gate-p', class: 'gate-p' }, tr('gate_p')),
      h('div', { class: 'gate-actions' }, login, signup, anon),
      h('p', { class: 'gate-note' }, tr('gate_anon_note')));

    // Start below the crisis bar so its help links stay visible and tappable.
    const bar = document.querySelector('.crisis-bar');
    const top = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
    const overlay = h('div', { class: 'gate-overlay', style: `top:${top}px` }, card);
    overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) finish(opts.onClose); });

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); finish(opts.onClose); return; }
      if (e.key !== 'Tab') return;
      const items = Array.from(card.querySelectorAll('a[href], button')).filter((x) => !x.disabled);
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    login.focus();
  }

  window.MindspaceGate = { choose, anonymousChosen, rememberAnonymous };
})();
