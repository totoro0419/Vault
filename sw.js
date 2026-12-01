const CACHE = 'fcf6764f0256ce75bc09';
const PREFIX = 'vault:' + self.registration.scope + ':';
const ASSETS = ["./","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./assets/fcf6764f0256ce75bc09/data/catalog.json","./assets/fcf6764f0256ce75bc09/data/lessons.json","./assets/fcf6764f0256ce75bc09/data/SOURCES.md","./assets/fcf6764f0256ce75bc09/catalog.js","./assets/fcf6764f0256ce75bc09/main.js","./assets/fcf6764f0256ce75bc09/store.js","./assets/fcf6764f0256ce75bc09/study.js","./assets/fcf6764f0256ce75bc09/styles.css","./assets/fcf6764f0256ce75bc09/views.js"];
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
