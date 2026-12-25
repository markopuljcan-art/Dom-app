/* Dormsy 2.8.3. Browser controls complement the database permissions. */
(() => {
  'use strict';
  const base = new URL('./', document.currentScript.src);
  if (self !== top) {
    document.body.replaceChildren();
    return;
  }
  let backend;
  try {
    backend = new URL(window.DOM_AUTH_CONFIG.url);
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/$/.test(backend.href)) return;
  } catch { return; }
  // Tighten the static policy to the single project configured on this installation.
  const policy = document.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "connect-src 'self' " + backend.origin + " wss://" + backend.host;
  document.head.appendChild(policy);

  const activityKey = 'dormsy.staff.activity.v1';
  const sessionKey = 'dom-app-v21-auth-session';
  const limit = 15 * 60 * 1000;
  const notice = 60 * 1000;
  const login = new URL('index.html?reason=expired', base);
  let attached = false;
  function reset() { sessionStorage.removeItem(activityKey); }
  function attach(client) {
    if (attached || !['admin','reception'].includes(document.body.dataset.role)) return;
    attached = true;
    const en = () => document.documentElement.lang === 'en';
    let timer, warning, clock, expired = false;
    let last = Number(sessionStorage.getItem(activityKey)) || Date.now();
    sessionStorage.setItem(activityKey, String(last));
    const remaining = () => {
      const elapsed = Date.now() - last;
      return elapsed < -5000 ? 0 : limit - Math.max(elapsed, 0);
    };
    function dismiss() {
      if (!warning) return;
      if (warning.open) warning.close();
      warning.remove();
      warning = clock = null;
    }
    function expire() {
      if (expired) return;
      expired = true;
      clearTimeout(timer);
      dismiss();
      document.documentElement.style.setProperty('display', 'none', 'important');
      let done = false;
      function redirect() {
        if (done) return;
        done = true;
        try {
          sessionStorage.removeItem(sessionKey);
          sessionStorage.removeItem(sessionKey + '-code-verifier');
          reset();
        } finally { location.replace(login.href); }
      }
      // A network outage must not keep an unattended dashboard visible.
      setTimeout(redirect, 3500);
      Promise.resolve().then(() => client.auth.signOut({scope:'local'})).then(redirect,redirect);
    }
    function warn() {
      if (warning || document.hidden) return;
      warning = document.createElement('dialog');
      warning.id = 'dormsy-idle-warning';
      warning.setAttribute('aria-labelledby','dormsy-idle-title');
      warning.style.cssText = 'background:#fff;color:#102e48;position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(380px,91vw);height:fit-content;padding:24px;border:0;border-radius:20px;box-shadow:0 12px 64px #0a213644;font:16px/1.5 system-ui;text-align:left';
      const title = document.createElement('strong');
      title.id = 'dormsy-idle-title';
      title.textContent = en() ? 'Are you still here?' : 'Još radiš u aplikaciji?';
      clock = document.createElement('p');
      clock.style.cssText = 'color:#36526a;margin:12px 0 18px;font:inherit';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = en() ? 'Stay signed in' : 'Ostani prijavljen/a';
      button.style.cssText = 'background:#125975;color:white;padding:12px 16px;border:0;border-radius:12px;font:inherit;cursor:pointer;width:100%';
      warning.addEventListener('cancel',e => e.preventDefault());
      button.addEventListener('click',e => { if (e.isTrusted) refresh(); });
      warning.append(title,clock,button);
      document.body.appendChild(warning);
      if (warning.showModal) warning.showModal(); else warning.setAttribute('open','');
    }
    function check() {
      clearTimeout(timer);
      if (expired) return;
      const left = remaining();
      if (left <= 0) return expire();
      if (left <= notice) {
        warn();
        const seconds = Math.ceil(left / 1000);
        if (clock) clock.textContent = en() ? 'You will be signed out in '+seconds+' s due to inactivity.' :
          'Zbog neaktivnosti odjava slijedi za '+seconds+' s.';
      } else dismiss();
      timer = setTimeout(check, left > notice ? left - notice : Math.min(left,1000));
    }
    function refresh() {
      if (expired || remaining() <= 0) return expire();
      dismiss();
      last = Date.now();
      sessionStorage.setItem(activityKey,String(last));
      check();
    }
    function activity(e) {
      if (expired || remaining() <= 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return expire();
      }
      if (!warning && e.isTrusted && !document.hidden && Date.now()-last >= 1000) refresh();
    }
    for (const type of ['pointerdown','keydown','wheel','click','touchstart'])
      document.addEventListener(type,activity,{capture:true,passive:false});
    document.addEventListener('visibilitychange',check,true);
    window.addEventListener('focus',check,true);
    window.addEventListener('pagehide',() => clearTimeout(timer));
    window.addEventListener('pageshow',e => {
      if (e.persisted) last = Number(sessionStorage.getItem(activityKey)) || last;
      check();
    },true);
    check();
  }
  Object.defineProperty(window,'DormsySecurity',{value:Object.freeze({attach,reset})});
})();
