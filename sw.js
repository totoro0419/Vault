const CACHE = 'b275312b4c55b9225cb5';
const PREFIX = 'vault:' + self.registration.scope + ':';
const ASSETS = ["./","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./assets/b275312b4c55b9225cb5/data/catalog.json","./assets/b275312b4c55b9225cb5/data/lessons.json","./assets/b275312b4c55b9225cb5/data/taxonomy.json","./assets/b275312b4c55b9225cb5/data/SOURCES.md","./assets/b275312b4c55b9225cb5/catalog.js","./assets/b275312b4c55b9225cb5/classification.js","./assets/b275312b4c55b9225cb5/main.js","./assets/b275312b4c55b9225cb5/store.js","./assets/b275312b4c55b9225cb5/study.js","./assets/b275312b4c55b9225cb5/styles.css","./assets/b275312b4c55b9225cb5/views.js"];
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
