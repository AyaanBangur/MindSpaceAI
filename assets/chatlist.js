// MindSpace — the sidebar of saved chats (signed-in people only).
//
// Built with createElement/textContent only: chat titles come from the server
// (and from the person), so nothing here ever uses innerHTML.
//
//   const list = MindspaceChatList.create({ root, account, lang, t, user,
//     getActiveId, onOpen(id), onNew(), onDeleted(id), onLogout() });
//   list.refresh()      reload the list from the server
//   list.setActive(id)  highlight a chat (or null)
(function () {
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((k) => k != null));
    return el;
  }

  function create(opts) {
    const { root, account, lang, t, user } = opts;
    let chats = [];
    let activeId = null;
    let failed = false;
    let query = '';
    let hasAny = false; // are there any chats at all (so the search box is worth showing)

    const list = h('div', { class: 'sb-list', role: 'navigation', 'aria-label': t('side_toggle') });
    const search = h('input', { class: 'sb-search', type: 'search', maxlength: '60', placeholder: t('side_search'), 'aria-label': t('side_search'), hidden: true });
    let timer = null;
    search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { query = search.value.trim(); refresh(); }, 250); });
    search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; query = ''; refresh(); } });
    const newBtn = h('button', { class: 'sb-new', type: 'button', onclick: () => opts.onNew() }, '＋ ' + t('side_new'));

    const del = h('button', { class: 'sb-link', type: 'button', onclick: openDeleteDialog }, t('side_delete_acct'));
    const out = h('button', { class: 'sb-link', type: 'button', onclick: () => opts.onLogout() }, t('side_logout'));
    const code = h('button', { class: 'sb-link', type: 'button', onclick: openCodeDialog }, t('side_newcode'));
    const foot = h('div', { class: 'sb-foot' },
      h('div', { class: 'sb-user' }, h('span', { class: 'sb-avatar', 'aria-hidden': 'true' }, user.username.slice(0, 1)),
        h('span', { class: 'sb-name' }, user.username)),
      h('div', { class: 'sb-links' }, out, code, del));
    root.replaceChildren(h('div', { class: 'sb-head' }, newBtn, search), list, foot);

    function groupOf(seconds) {
      const now = new Date();
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const day = 864e5;
      const ms = seconds * 1000;
      if (ms >= startToday) return 'grp_today';
      if (ms >= startToday - day) return 'grp_yesterday';
      if (ms >= startToday - 7 * day) return 'grp_week';
      return 'grp_older';
    }

    function titleOf(chat) {
      if (chat.title) return chat.title;
      let date = '';
      try { date = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' }).format(new Date(chat.createdAt * 1000)); } catch (e) { /* ignore */ }
      return t('chat_fallback').replace('{date}', date);
    }

    function startRename(chat, item, openBtn) {
      const input = h('input', { class: 'sb-rename', type: 'text', maxlength: '80', value: titleOf(chat), 'aria-label': t('chat_rename_label') });
      let done = false;
      const finish = async (save) => {
        if (done) return;
        done = true;
        const next = input.value.trim();
        if (save && next && next !== chat.title) await account.renameChat(chat.id, next);
        await refresh();
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      input.addEventListener('blur', () => finish(true));
      item.replaceChildren(input);
      input.focus();
      input.select();
    }

    async function remove(chat) {
      if (!window.confirm(t('chat_delete_confirm'))) return;
      const r = await account.deleteChat(chat.id);
      if (r.ok || r.status === 404) {
        if (chat.id === activeId) opts.onDeleted(chat.id);
        await refresh();
      }
    }

    function row(chat) {
      const openBtn = h('button', {
        class: 'sb-open', type: 'button', title: titleOf(chat),
        'aria-current': chat.id === activeId ? 'true' : null,
        onclick: () => opts.onOpen(chat.id),
      }, titleOf(chat));
      const item = h('div', { class: 'sb-item' + (chat.id === activeId ? ' active' : ''), 'data-id': chat.id });
      item.append(openBtn, h('div', { class: 'sb-tools' },
        h('button', { class: 'sb-tool', type: 'button', title: t('chat_rename'), 'aria-label': t('chat_rename'), onclick: () => startRename(chat, item, openBtn) }, '✎'),
        h('button', { class: 'sb-tool', type: 'button', title: t('chat_delete'), 'aria-label': t('chat_delete'), onclick: () => remove(chat) }, '🗑')));
      return item;
    }

    function render() {
      if (failed) { list.replaceChildren(h('p', { class: 'sb-error' }, t('side_loadfail'))); return; }
      if (!chats.length) { list.replaceChildren(h('p', { class: 'sb-empty' }, query ? t('side_nomatch') : t('side_empty'))); return; }
      const nodes = [];
      let lastGroup = null;
      for (const chat of chats) {
        const g = groupOf(chat.updatedAt);
        if (g !== lastGroup) { nodes.push(h('div', { class: 'sb-group' }, t(g))); lastGroup = g; }
        nodes.push(row(chat));
      }
      list.replaceChildren(...nodes);
    }

    async function refresh() {
      const got = await account.listChats(query);
      failed = got === null;
      if (got) { chats = got; if (!query) hasAny = got.length > 0; }
      search.hidden = !(hasAny || query);
      render();
    }

    function setActive(id) {
      activeId = id;
      list.querySelectorAll('.sb-item').forEach((el) => {
        const on = el.getAttribute('data-id') === id;
        el.classList.toggle('active', on);
        const btn = el.querySelector('.sb-open');
        if (btn) { if (on) btn.setAttribute('aria-current', 'true'); else btn.removeAttribute('aria-current'); }
      });
    }

    function openDeleteDialog() {
      const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': t('label_password') });
      const err = h('p', { class: 'err', role: 'alert' });
      const dlg = h('dialog', { class: 'sb-dialog' },
        h('h2', {}, t('del_h')), h('p', {}, t('del_p')), pw, err,
        h('div', { class: 'row-btns' },
          h('button', { type: 'button', onclick: () => { dlg.close(); dlg.remove(); } }, t('del_cancel')),
          h('button', {
            type: 'button', class: 'danger',
            onclick: async () => {
              err.textContent = '';
              const r = await account.deleteAccount(pw.value);
              if (r.ok) { location.href = 'index.html'; return; }
              err.textContent = t('err_' + (r.error || 'generic')) === 'err_' + r.error ? t('err_generic') : t('err_' + r.error);
            },
          }, t('del_confirm'))));
      dlg.addEventListener('cancel', () => dlg.remove());
      document.body.append(dlg);
      dlg.showModal();
      pw.focus();
    }

    // A new recovery code (the old one stops working). Needs the password; the
    // code is shown once, inside this dialog, and never kept anywhere.
    function openCodeDialog() {
      const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': t('label_password') });
      const err = h('p', { class: 'err', role: 'alert' });
      const close = () => { dlg.close(); dlg.remove(); };
      const body = h('div', {});
      const ask = () => body.replaceChildren(
        h('p', {}, t('rcn_p')), pw, err,
        h('div', { class: 'row-btns' },
          h('button', { type: 'button', onclick: close }, t('del_cancel')),
          h('button', {
            type: 'button', class: 'primary',
            onclick: async () => {
              err.textContent = '';
              const r = await account.newRecoveryCode(pw.value);
              if (r.ok && r.data.recoveryCode) { show(r.data.recoveryCode); return; }
              err.textContent = t('err_' + (r.error || 'generic')) === 'err_' + r.error ? t('err_generic') : t('err_' + r.error);
            },
          }, t('rcn_confirm'))));
      const show = (value) => {
        const copy = h('button', { type: 'button', onclick: async () => {
          try { await navigator.clipboard.writeText(value); copy.textContent = t('rc_copied'); } catch (e) { /* the code is selectable: user-select is all */ }
        } }, t('rc_copy'));
        body.replaceChildren(
          h('p', {}, t('rcn_shown')), h('code', { class: 'sb-code' }, value),
          h('div', { class: 'row-btns' }, copy, h('button', { type: 'button', class: 'primary', onclick: close }, t('rc_done'))));
      };
      const dlg = h('dialog', { class: 'sb-dialog' }, h('h2', {}, t('rcn_h')), body);
      dlg.addEventListener('cancel', () => dlg.remove());
      ask();
      document.body.append(dlg);
      dlg.showModal();
      pw.focus();
    }

    return { refresh, setActive };
  }

  window.MindspaceChatList = { create };
})();
