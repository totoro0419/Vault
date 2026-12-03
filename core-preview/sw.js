const CACHE = 'ed31ed4e2456f2f1a7a0-core-reset';
const PREFIX = 'vault:' + self.registration.scope + ':';
const ASSETS = ["./","./manifest.webmanifest","./assets/ed31ed4e2456f2f1a7a0/catalog.js","./assets/ed31ed4e2456f2f1a7a0/classification.js","./assets/ed31ed4e2456f2f1a7a0/main.js","./assets/ed31ed4e2456f2f1a7a0/store.js","./assets/ed31ed4e2456f2f1a7a0/study.js","./assets/ed31ed4e2456f2f1a7a0/styles.css","./assets/ed31ed4e2456f2f1a7a0/views.js","./icons/icon-192.png","./icons/icon-512.png","./assets/ed31ed4e2456f2f1a7a0/data/taxonomy.json","./assets/ed31ed4e2456f2f1a7a0/data/SOURCES.md","./assets/ed31ed4e2456f2f1a7a0/data/catalog.json","./assets/ed31ed4e2456f2f1a7a0/data/lessons.json"];
const urls = new Set(ASSETS.map((asset) => new URL(asset, self.registration.scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(PREFIX + CACHE);
      for (let index = 0; index < ASSETS.length; index += 8) {
        await cache.addAll(ASSETS.slice(index, index + 8).map((asset) => new Request(asset, { cache: 'reload' })));
      }
    } catch (error) {
      await caches.delete(PREFIX + CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== PREFIX + CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const isHome = event.request.mode === 'navigate' &&
    [self.registration.scope, new URL('./index.html', self.registration.scope).href].includes(url.origin + url.pathname);
  if (!isHome && !urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(PREFIX + CACHE);
    const cached = await cache.match(isHome ? './' : event.request);
    return cached || fetch(event.request);
  })());
});
