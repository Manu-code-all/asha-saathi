const cacheName = 'asha-saathi-shell-v5';
const files = ['./', './index.html', './style.css', './app.mjs', './visits.mjs', './record-form.mjs', './workspace.mjs', './sync.mjs', './care.mjs', './schedule.mjs', './manifest.webmanifest', './icons/asha-192.png', './icons/asha-512.png', './assets/greeting.webp', './assets/noto-sans-devanagari.woff'];
const shell = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('asha-saathi-shell-') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const canonical = new URL(url.pathname, url.origin).href;
  if (!shell.has(canonical)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(canonical, response.clone()).catch(() => {});
      return response;
    } catch {
      return (await cache.match(canonical)) || Response.error();
    }
  }));
});
