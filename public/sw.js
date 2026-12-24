// The chat itself always comes from the network. Only the offline page is kept on the device, with the name the owner chose.
const CACHE = 'chat-offline-2';
const OFFLINE = '/offline.html';
const NAME = '/offline-name';
const ORIGINAL_NAME = 'شات العرب';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(OFFLINE, { cache: 'reload' }))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const { name } = event.data ?? {};
  if (typeof name !== 'string') return;
  event.waitUntil(caches.open(CACHE).then((cache) => cache.put(NAME, new Response(name))));
});

async function offlinePage() {
  const cache = await caches.open(CACHE);
  const [page, name] = await Promise.all([cache.match(OFFLINE), cache.match(NAME)]);
  if (!page || !name) return page ?? Response.error();
  const safe = (await name.text()).replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
  const html = (await page.text()).replaceAll(ORIGINAL_NAME, () => safe);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(offlinePage));
});
