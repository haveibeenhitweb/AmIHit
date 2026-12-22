// Keeps the app shell for offline use and shows notifications. It never caches or rewrites the alert feed:
// the page does that itself, and only after both signatures pass.
const CACHE = 'aih-shell-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || /\/(data|feeds)\//.test(url.pathname)) return;
  const hashed = url.pathname.includes('/assets/');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : e.request;
    if (hashed) {
      const hit = await cache.match(key);
      if (hit) return hit;
    }
    try {
      const res = await fetch(e.request);
      if (res.ok) await cache.put(key, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = /^[0-9a-f]{12}$/.test(e.notification.data) ? `#/incident/${e.notification.data}` : '#/alerts';
  const target = new URL(`./${id}`, self.registration.scope).href;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (open) { await open.navigate(target).catch(() => {}); return open.focus(); }
    return self.clients.openWindow(target);
  })());
});
