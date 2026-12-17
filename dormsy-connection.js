/* Dormsy · connection UI for the login, both residences and the offline document. */
(() => {
  'use strict';
  if (window.DormsyConnection) return;
  const script = document.currentScript;
  const fallback = script.hasAttribute('data-offline-page');
  const root = new URL('./', script.src);
  const probeURL = new URL('dormsy-connection.js', root);
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const en = () => (window.DORM_I18N?.language() || read('dom-app-language') || document.documentElement.lang) === 'en';
  const t = (hr, english) => en() ? english : hr;
  let host, box, title, copy, button, status, buttonLabel, lastFocus;
  let offline = false, probing = false, attempt = 0, checking = false, timer, epoch = 0;
  let recoverBoot = fallback;
  const missingScripts = () => !window.supabase?.createClient || !window.DOM_AUTH_CONFIG ||
    (document.getElementById('restored-gate') && !window.DORM_SITE);

  // If a script failed while the page was opening, a session check alone cannot finish loading it.
  function scriptError(event) {
    if (event.target?.tagName !== 'SCRIPT' || !event.target.src) return;
    if (!/\/(?:dom-restored\.js|v21-auth\/(?:auth|config)\.js|supabase-js@2)$/.test(new URL(event.target.src).pathname)) return;
    recoverBoot = true;
    void checkFailure();
  }

  function createPanel() {
    host = document.createElement('div');
    host.id = 'dormsy-connection';
    const panel = host.attachShadow({mode:'open'});
    panel.innerHTML = `
      <style>
        :host {all:initial;display:block;position:fixed;inset:0;z-index:2147483647;
          font:normal 16px/1.5 ui-rounded,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
          --sky:#eaf6ff;--mint:#c8f4f0;--blue:#d2e6fc;--paper:#fff;--line:#fff;
          --ink:#112f4b;--muted:#47657c;--brand:#126886;--action:#096c91;--hover:#075775;--focus:#147795;
          --aura:#e7f7fa;--cloud:#fff;--shadow:rgba(21,65,101,.13);--trees:#b9e8e4}
        :host([data-theme=dark]) {--sky:#0e1e2d;--mint:#103a40;--blue:#102d47;--paper:#182d3e;--line:#2f4a5e;
          --ink:#eff8ff;--muted:#bdd1e0;--brand:#8adfdc;--action:#107799;--hover:#106786;--focus:#94f3ec;
          --aura:#203f56;--cloud:#345a6f;--shadow:rgba(0,0,0,.24);--trees:#255569}
        *,*::before,*::after {box-sizing:border-box}
        dialog {font:inherit;color:var(--ink);background:radial-gradient(ellipse at 92% 6%,var(--mint),transparent 54%),
          radial-gradient(ellipse at 4% 94%,var(--blue),transparent 56%),var(--sky);
          position:fixed;inset:0;border:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;
          overflow:auto;overscroll-behavior:contain;padding:22px 16px;
          padding:max(22px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(22px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
        dialog[open] {display:flex;flex-direction:column;align-items:center}
        dialog::backdrop {background:var(--sky)}
        section {flex:none;margin:auto;width:min(100%,440px);padding:30px clamp(20px,6vw,42px) 34px;
          text-align:center;background:var(--paper);border:1px solid var(--line);border-radius:30px;
          box-shadow:0 20px 60px -10px var(--shadow),0 4px 14px -9px var(--shadow)}
        .wordmark {display:flex;align-items:center;justify-content:center;gap:7px;
          font-weight:800;font-size:21px;line-height:1.2;letter-spacing:-.7px;color:var(--brand)}
        .scene {display:block;width:min(260px,100%);height:auto;margin:18px auto 16px}
        h1 {margin:0;font-size:clamp(22px,5.75vw,28px);font-weight:780;line-height:1.18;letter-spacing:-.04em;
          text-wrap:balance;overflow-wrap:anywhere}
        p {font-size:16px;line-height:1.55;margin:12px auto 24px;color:var(--muted);max-width:34ch;text-wrap:pretty}
        button {display:inline-flex;align-items:center;justify-content:center;gap:9px;
          min-height:49px;max-width:100%;padding:12px 23px;border:0;border-radius:15px;
          color:white;background:var(--action);box-shadow:0 5px 13px -6px var(--shadow);
          font:inherit;font-weight:650;line-height:1.4;cursor:pointer;touch-action:manipulation}
        button:focus-visible {outline:3px solid var(--focus);outline-offset:4px}
        button[aria-disabled=true] {cursor:wait}
        button:active,button:hover {background:var(--hover)}
        button svg {flex:none}
        [role=status] {color:var(--muted);font-size:14px;line-height:1.45}
        [role=status]:not(:empty) {margin-top:14px}
        @media (prefers-reduced-motion:no-preference) {
          button[aria-disabled=true] svg {animation:spin 1s linear infinite}
          @keyframes spin {to{transform:rotate(360deg)}}
        }
        @media (max-width:380px) {section {padding:24px 18px 26px;border-radius:24px}p {font-size:15px}button {width:100%}}
        @media (max-height:540px) {.scene {width:160px;margin:9px auto}section{padding-block:20px}p{margin:8px auto 16px}}
        @media (max-height:420px) {.scene{display:none}.wordmark{margin-bottom:14px}dialog{padding-block:12px}}
        @media (forced-colors:active) {button,section {border:1px solid ButtonText}}
      </style>
      <dialog aria-modal="true" aria-labelledby="headline" aria-describedby="hint">
        <section>
          <div class="wordmark"><svg width="25" height="25" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path d="M4 20 24 5l20 15M9 17v26h30V17" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5"/>
            <path d="M15 22h7v7h-7zm11 0h7v7h-7zm-11 11h7v6h-7zm11 0h7v6h-7z" fill="currentColor"/>
          </svg>Dormsy</div>
          <svg class="scene" viewBox="0 0 264 142" fill="none" aria-hidden="true">
            <path d="M28 129C-1 75 55 42 94 32c54-14 102-17 130 23 14 19 30 55 9 74Z" fill="var(--aura)"/>
            <g fill="var(--cloud)"><path d="M48 72a9 9 0 0 1 8-11 13 13 0 0 1 25 1 9 9 0 0 1 10 10Z"/>
              <path d="M177 57a8 8 0 0 1 8-8 12 12 0 0 1 22 1q8-1 9 7Z"/></g>
            <path d="M23 130q20-45 60-29 31 16 73-3 43-26 83 32Z" fill="var(--trees)"/>
            <circle cx="132" cy="36" r="31" fill="var(--paper)" stroke="var(--aura)" stroke-width="4"/>
            <g stroke="var(--brand)" stroke-width="3.7" stroke-linecap="round">
              <path d="M112 30q2-2 4-3m8-4q15-4 28 7m-34 7q3-3 6-4m9-2q7 0 13 6m-22 7q5-5 12-3"/>
              <path d="m115 18 34 35" stroke="#e7754b"/>
            </g>
            <circle cx="132" cy="50" r="2.8" fill="var(--brand)"/>
            <path d="m65 91 51-15 17 10v44H65Z" fill="#287eae"/>
            <path d="M116 76l17 10v44h-17Z" fill="#1b587d"/>
            <path d="m62 91 54-16 19 11" stroke="#184c71" stroke-width="4" stroke-linejoin="round"/>
            <path d="m131 97 25-12 42 10v35h-67Z" fill="#219da2"/>
            <path d="m131 97 25-12v45h-25Z" fill="#167885"/>
            <path d="m129 97 27-13 45 11" stroke="#15586a" stroke-width="4" stroke-linejoin="round"/>
            <g fill="#c6eff6"><path d="m74 98 7-2v8l-7 2zm14-4 7-2v8l-7 2zm14-4 7-2v8l-7 2zm-28 22 7-2v8l-7 2zm28-8 7-2v8l-7 2z"/>
              <path d="m164 97 7 2v8l-7-2zm14 3 7 2v8l-7-2zm0 14 7 2v8l-7-2z"/></g>
            <path d="m88 108 7-2v8l-7 2zm76 3 7 2v8l-7-2z" fill="#ffd495"/>
            <path d="M118 114h14v16h-14z" fill="#113f65"/>
            <path d="M113 111h24v4h-24z" fill="#f3b266"/>
            <path d="M42 117c-25-3-15-40 1-37s23 35-1 37Z" fill="#4ab7ae"/>
            <path d="M215 121c-19-3-11-34 1-34s18 33-1 34Z" fill="#46b7a9"/>
            <path d="M43 130V96m0 15-7-8m7 4 6-7m166 30v-27m0 12 6-7" stroke="#1b6c71" stroke-width="2.5" stroke-linecap="round"/>
            <path d="M46 130c-1-12 13-15 17-11 4-9 18-4 19 11Zm137 0q1-12 11-10c6-11 19-4 18 10Z" fill="#258e8b"/>
            <path d="M22 131h220m-226 0h-4m236 0h4" stroke="#337896" stroke-width="2.6" stroke-linecap="round"/>
          </svg>
          <h1 id="headline"></h1><p id="hint"></p>
          <button type="button" autofocus>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 5v5h-5m-11 9v-5h5m11-4a8.3 8.3 0 0 0-15-3m-1 7a8.3 8.3 0 0 0 15 3"/>
            </svg><span></span>
          </button>
          <div role="status" aria-live="polite"></div>
        </section>
      </dialog>`;
    box = panel.querySelector('dialog');
    title = panel.querySelector('h1');
    copy = panel.querySelector('p');
    button = panel.querySelector('button');
    buttonLabel = panel.querySelector('button span');
    status = panel.querySelector('[role=status]');
    box.addEventListener('cancel', e => e.preventDefault());
    button.addEventListener('click', () => retry(true));
  }

  function draw() {
    host.lang = en() ? 'en' : 'hr';
    host.dataset.theme = (read('dom-app-login-theme') || document.documentElement.dataset.theme) === 'dark' ? 'dark' : 'light';
    title.textContent = navigator.onLine === false
      ? t('Nema internetske veze', 'No internet connection')
      : t('Veza je prekinuta', 'Connection interrupted');
    copy.textContent = t('Provjeri Wi-Fi ili mobilne podatke. Dormsy će se automatski povezati čim se veza vrati.',
                         'Check your Wi-Fi or mobile data. Dormsy will reconnect automatically when you’re back online.');
    if (fallback) {
      document.documentElement.lang = host.lang;
      document.title = 'Dormsy | ' + title.textContent;
    }
  }

  function progress(busy, message = '') {
    button.setAttribute('aria-disabled', String(busy));
    buttonLabel.textContent = busy ? t('Provjeravam vezu…','Checking connection…') : t('Pokušaj ponovno','Try again');
    status.textContent = message;
  }

  function waitForConnection() {
    clearTimeout(timer);
    // Browsers signal a physical reconnect. Back off when Wi-Fi is up but the site is unreachable.
    if (!offline || document.hidden || navigator.onLine === false) return;
    const delay = Math.min(60000, 4000 * 2 ** attempt++) * (0.85 + Math.random() * 0.3);
    timer = setTimeout(() => retry(false), delay);
  }

  function disconnected() {
    epoch++;
    probing = false;
    checking = false;
    attempt = 0;
    if (!offline) {
      offline = true;
      if (!host) createPanel();
      lastFocus = document.activeElement;
      document.body.append(host);
      draw();
      if (box.showModal) box.showModal();
      else { box.setAttribute('open',''); button.focus(); }
      window.dispatchEvent(new Event('dormsy:offline'));
    } else draw();
    progress(false);
    waitForConnection();
  }

  async function reachable() {
    if (navigator.onLine === false) return false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5200);
    try {
      // The response body and user credentials are never requested. Even an HTTP error implies connectivity.
      await fetch(probeURL, {method:'HEAD', cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal});
      return navigator.onLine !== false;
    } catch { return false; }
    finally { clearTimeout(timeout); }
  }

  async function retry(manual) {
    if (!offline || probing || (!manual && document.hidden)) return;
    const id = ++epoch;
    clearTimeout(timer);
    probing = true;
    if (manual) progress(true);
    const ok = await reachable();
    if (id !== epoch) return;
    probing = false;
    if (!ok) {
      draw();
      if (manual) progress(false,t('Još nema veze. Pokušat ćemo ponovno.','Still offline. We’ll keep trying.'));
      waitForConnection();
      return;
    }
    // A fallback document has no app or user data. Reload only that document or an incomplete boot.
    if (recoverBoot || (document.readyState === 'complete' && missingScripts())) {
      progress(true);
      location.reload();
      return;
    }
    offline = false;
    if (box.close) box.close(); else box.removeAttribute('open');
    host.remove();
    if (lastFocus?.isConnected && document.activeElement === document.body) lastFocus.focus?.({preventScroll:true});
    lastFocus = null;
    window.dispatchEvent(new Event('dormsy:reconnected'));
  }

  // Account checks can fail even while the device reports that Wi-Fi is connected.
  // Never label an API rejection, a slow backend or an invalid password as an internet outage.
  async function checkFailure() {
    if (offline || checking) return;
    if (navigator.onLine === false) { disconnected(); return; }
    const id = epoch;
    checking = true;
    const ok = await reachable();
    if (id !== epoch) return;
    checking = false;
    if (!ok && !document.hidden) disconnected();
  }
  window.DormsyConnection = Object.freeze({get offline() {return offline;}, checkFailure});
  window.addEventListener('offline', disconnected);
  window.addEventListener('online', () => retry(false));
  window.addEventListener('error', scriptError, true);
  window.addEventListener('load', () => {
    window.removeEventListener('error', scriptError, true);
    if (offline && missingScripts()) recoverBoot = true;
  }, {once:true});
  window.addEventListener('dorm-language-change', () => { if (offline) { draw(); progress(probing); } });
  function resume() {
    if (document.hidden) { clearTimeout(timer); return; }
    if (navigator.onLine === false) { if (!offline) disconnected(); }
    else if (offline) retry(false);
  }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pageshow', event => { if (event.persisted) resume(); });
  if (fallback || navigator.onLine === false) disconnected();
  if (!fallback && navigator.serviceWorker && window.isSecureContext) {
    // Limit installation to this app directory. Leave an unrelated controller alone.
    const worker = new URL('dormsy-sw.js', root);
    navigator.serviceWorker.getRegistration(root.href).then(reg => {
      const current = reg?.active || reg?.waiting || reg?.installing;
      if (current && current.scriptURL !== worker.href) return;
      return navigator.serviceWorker.register(worker.href, {scope:root.href});
    }).catch(() => { /* An already open page also works without a worker. */ });
  }
})();
