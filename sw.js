// Service worker: simpan semua fail supaya game boleh dimain offline selepas dipasang.
const CACHE = 'juara-bola-v1';
const FILES = ['./', './index.html', './style.css', './manifest.webmanifest',
  './js/main.js', './js/data.js', './js/save.js', './js/stadium.js', './js/player.js', './js/match.js', './js/audio.js',
  './vendor/three.module.min.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rangkaian dahulu (kemas kini cepat sampai), cache sebagai sandaran offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
