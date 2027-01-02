/* Dormsy 2.10.3. Only the login form and student pages load this module. */
(() => {
  'use strict';
  const page = document.body.dataset;
  if (page.mode !== 'login' && page.role !== 'student') return;
  const root = new URL('./', document.currentScript.src);
  const tabKey = 'dom-app-v21-auth-session';
  const optOut = 'dormsy.student.tabOnly';
  const prefix = 'dormsy.student.v1:' + new URL(window.DOM_AUTH_CONFIG.url).host + root.pathname;
  const entry = prefix + 'current';
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const idPattern = /^(igk|trsat):[a-f0-9]{32}$/;
  function saved() {
    try {
      if (sessionStorage.getItem(tabKey)) return null;
      const name = localStorage.getItem(entry);
      if (idPattern.test(name) && localStorage.getItem(prefix + name)) return name;
    } catch { /* Device storage may be unavailable. Keep the existing tab login. */ }
    return null;
  }

  // The password form always uses sessionStorage, including for staff logins.
  // Restoring opens a gated student page. It verifies the user and role online.
  function resume() {
    const name = saved();
    if (!name) return false;
    location.replace(new URL(name.startsWith('trsat:') ? 'trsat/mainpage.html' : 'mainpage.html', root));
    return true;
  }
  function remember(account, enabled) {
    if (account?.status !== 'ok' || account.role !== 'student' || !['igk','trsat'].includes(account.residenceId)) return false;
    let key;
    try {
      if (!enabled) { sessionStorage.setItem(optOut, '1'); return false; }
      sessionStorage.removeItem(optOut);
      const value = sessionStorage.getItem(tabKey);
      if (!value || JSON.parse(value)?.user?.id !== account.id) return false;
      const previous = localStorage.getItem(entry);
      // One storage key per login prevents a stale tab refreshing a different account.
      const name = account.residenceId + ':' + Array.from(crypto.getRandomValues(new Uint8Array(16)),
        b => b.toString(16).padStart(2,'0')).join('');
      key = prefix + name;
      localStorage.setItem(key, value);
      localStorage.setItem(entry, name);
      sessionStorage.removeItem(tabKey);
      if (idPattern.test(previous)) localStorage.removeItem(prefix + previous);
      return true;
    } catch {
      try { if (key && prefix + localStorage.getItem(entry) !== key) localStorage.removeItem(key); } catch {}
      return false;
    }
  }

  function studentPage(onReplaced) {
    const name = saved();
    if (!name) return {
      existing: false, auth: {storage:sessionStorage,storageKey:tabKey},
      clear() { sessionStorage.removeItem(tabKey); },
      // Upgrade an old installed-app login only after fresh server verification.
      upgrade(account) { return installed && !sessionStorage.getItem(optOut) && remember(account, true); }
    };
    const storageKey = prefix + name;
    let closed = false;
    const current = () => !closed && localStorage.getItem(entry) === name;
    function clear() {
      closed = true;
      localStorage.removeItem(storageKey);
      if (localStorage.getItem(entry) === name) localStorage.removeItem(entry);
    }
    const storage = {
      getItem(key) { return current() ? localStorage.getItem(key) : null; },
      setItem(key, value) { if (current()) localStorage.setItem(key, value); },
      removeItem(key) {
        if (key === storageKey) clear();
        else localStorage.removeItem(key);
      }
    };
    window.addEventListener('storage', e => {
      if (closed || (e.key !== entry && e.key !== storageKey && e.key !== null)) return;
      if (!current() || !localStorage.getItem(storageKey)) {
        closed = true;
        onReplaced();
      }
    });
    return {existing:true, auth:{storage,storageKey}, clear};
  }

  window.DormsyStudentSession = Object.freeze({resume,remember,studentPage,active:()=>!!saved()});
})();
