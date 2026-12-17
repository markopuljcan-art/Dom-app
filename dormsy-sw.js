/* Dormsy · only the public connection screen is cached. App HTML, sessions, RPCs and data stay on the network. */
'use strict';
const base = new URL(self.registration.scope);
const asset = new URL('dormsy-connection.js?v=24812', base);
const cacheName = 'dormsy-offline-' + base.pathname + '-24812';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(asset, {credentials:'omit', cache:'reload', redirect:'error'});
    if (!response.ok || !/javascript/i.test(response.headers.get('Content-Type') || '')) throw Error('Offline UI unavailable');
    await (await caches.open(cacheName)).put(asset, response);
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

const fallback = `<!doctype html><html lang="hr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">
<title>Dormsy</title><style>body{margin:0;background:#eaf6ff;color:#112f4b;font:16px system-ui;text-align:center;padding:20vh 20px}</style>
<script defer data-offline-page src="${asset.href}&amp;offline"></script></head>
<body><main><h1>Dormsy</h1><p>Veza je prekinuta. Provjeri Wi-Fi ili mobilne podatke.</p>
<a href="">Pokušaj ponovno</a></main></body></html>`;

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(base.href)) return;
  if (request.url === asset.href + '&offline') {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(asset)).then(res => res || fetch(asset)));
    return;
  }
  if (request.mode !== 'navigate') return;
  const path = new URL(request.url).pathname.slice(base.pathname.length);
  if (!/^(?:(?:trsat|v21-auth)\/)?(?:[\w-]+\.html)?$/.test(path)) return;
  event.respondWith(fetch(request).catch(() => new Response(fallback, {
    status:503, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
  })));
});
