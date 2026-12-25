const CACHE_NAME = 'nopMoney-261225-v03';
const ASSETS = [
  './',
  './index.html',
  './spike.html',
  './nopEKONOMI.html',
  './manifest.json',
  './nopEKONOMI-manifest.json',
  './css/app.css',
  './js/app.js',
  './js/spike.js',
  './js/drive-store.js',
  './js/book-format.js',
  './js/revision.js',
  './js/mirror.js',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if(url.origin !== location.origin) return;
  e.respondWith(
    fetch(new Request(req, { cache: 'no-store' })).then(res => {
      const copy = res.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req))
  );
});
