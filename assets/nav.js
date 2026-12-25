// MindSpace — who is signed in, for every page.
//
// Signing in is an HttpOnly cookie the server sets (30 days), so a returning
// visitor is recognised here by asking the server, never by anything stored in
// the page. While that answer is on its way the page is treated as signed out,
// so account-only things (History, the user name, Log out) are hidden until the
// server says otherwise.
//
// Pages mark account-only elements with `data-in`; `body.signed-in` shows them.
// `[data-username]` is filled with the name, `#nav-logout` logs out.
(function () {
  const A = window.MindspaceAccount;
  let current = null;

  function apply(user) {
    current = user;
    document.body.classList.toggle('signed-in', !!user);
    document.querySelectorAll('[data-username]').forEach((el) => { el.textContent = user ? user.username : ''; });
  }

  const ready = A.me().then((user) => { apply(user); return user; });

  const logout = document.getElementById('nav-logout');
  if (logout) {
    logout.addEventListener('click', async () => {
      await A.logout();
      apply(null);
      document.dispatchEvent(new CustomEvent('ms:logout'));
    });
  }

  window.MindspaceNav = {
    // Resolves to the signed-in user ({ username }) or null.
    async whoami() { await ready; return current; },
  };
})();
