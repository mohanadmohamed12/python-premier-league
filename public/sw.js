/* دوري البايثون PWA: كاش للملفات الثابتة، والشبكة أولًا للصفحات والـ API */
const CACHE = 'ppl-v24';
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/styles.css?v=22', '/styles-bp.css?v=19',
  '/venue-overlay.css?v=16', '/logo-3d.css?v=1', '/extras.css?v=21', '/v23.css?v=23', '/v24.css?v=24',
  '/app.js?v=83', '/logo-3d.js?v=1', '/extras.js?v=21', '/v23.js?v=23', '/v24.js?v=24',
  '/img/logos/logo-mark.svg', '/img/logos/icon-192.png', '/img/logos/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/index.html')));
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
