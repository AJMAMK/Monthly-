/* Opens the tracker fast and without internet. It keeps only the program files;
   your data is kept by the page itself, on this device and in your account. */
const V = 'tracker-v1';
const SHELL = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
const CDN = /^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all([
    ...SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (r.ok) return c.put(u, r); }).catch(() => {})),
    fetch(LIB, { mode: 'no-cors' }).then(r => c.put(LIB, r)).catch(() => {})
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // only this app's own old copies: other sites of yours share the same storage
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('tracker-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    const page = req.mode === 'navigate';
    const saved = () => caches.open(V).then(c => c.match(page ? './' : req, { ignoreSearch: true }));
    // newest version when online; the saved copy when offline or when the internet is very slow
    const net = fetch(page ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(V).then(c => c.put(page ? './' : req, copy)); }
      return r;
    });
    const slow = new Promise(r => setTimeout(r, 4000)).then(saved).then(r => r || net);
    e.respondWith(Promise.race([net, slow]).catch(() => saved().then(r => r || Response.error())));
    e.waitUntil(net.catch(() => {}));
    return;
  }
  if (CDN.test(url.hostname)) {
    e.respondWith(caches.open(V).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; });
      if (hit) { net.catch(() => {}); return hit; }
      return net;
    })));
  }
});
