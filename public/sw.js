/* كودي CODI PWA v28: كاش جديد بالكامل، ومسح أي كاش قديم فورًا */
const CACHE = 'codi-v28';
const CORE = ['/', '/index.html', '/manifest.webmanifest?v=28', '/styles.css?v=26', '/styles-bp.css?v=19',
  '/venue-overlay.css?v=16', '/logo-3d.css?v=27', '/extras.css?v=26', '/v23.css?v=26', '/v24.css?v=28', '/v28.css?v=28',
  '/app.js?v=88', '/logo-3d.js?v=27', '/extras.js?v=26', '/v23.js?v=26', '/v24.js?v=28', '/v28.js?v=28',
  '/img/logos/codi-mark-v26.png', '/img/logos/codi-logo-v27.png', '/img/logos/codi-icon-192-v26.png',
  '/img/logos/codi-icon-512-v26.png', '/img/logos/codi-favicon-v26.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  const networkFirst = e.request.mode === 'navigate' || url.pathname === '/sw.js' ||
    url.pathname === '/manifest.webmanifest' || url.pathname.startsWith('/img/logos/');
  if (networkFirst) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }).then(res => {
      if (res.ok && url.origin === location.origin && e.request.mode !== 'navigate') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('/index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok && url.origin === location.origin) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
    }
    return res;
  })));
});
