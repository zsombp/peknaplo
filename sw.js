/* Péknapló service worker: the app shell comes from the cache so the app opens without Wi-Fi.
   The entries never pass through here: /api and Supabase calls go straight to the network, and the app's own
   queue (js/core.js) keeps whatever could not be sent. Bump VERSION with every release so tablets pick it up. */
var VERSION = 'peknaplo-0.2.1';
var SHELL = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/config.js', 'js/core.js', 'js/ui.js',
  'fonts/archivo-latin-var.woff2', 'fonts/archivo-latin-ext-var.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', function (e) {
  // cache: 'reload' skips the browser's HTTP cache (GitHub Pages lets it keep files 10 minutes), so a new version
  // never caches the old version's files
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') !== -1) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(e.request);
  }));
});
