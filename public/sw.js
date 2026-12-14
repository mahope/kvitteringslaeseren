const prefix = 'kvitteringslaeseren-';
const cacheName = prefix + '__BUILD_ID__';
const assets = /* __PRECACHE__ */ [];
const assetPaths = new Set(assets);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(assets.map((url) => new Request(url, { cache: 'reload' }))),
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = event.request.mode === 'navigate' && url.pathname === '/' ? '/index.html' : url.pathname;
  if (!assetPaths.has(path)) return;
  event.respondWith(caches.open(cacheName).then(async (cache) =>
    (await cache.match(path)) ?? fetch(event.request),
  ));
});
