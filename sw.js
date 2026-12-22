// Leo en inglés: guarda la app para abrirla sin internet. Se actualiza sola cuando cambia la versión.
var CACHE = 'leo-26bb90a88934';
var FILES = ['./', "app.css", "app.js", "chunker.js", "covers.css", "covers.js", "dict.js", "docimport.js", "fonts.css", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512-maskable.png", "icons/icon-512.png", "img/creditos.json", "index.html", "lib/LICENSE-fflate.txt", "lib/LICENSE-pdfjs.txt", "lib/fflate.min.js", "lib/pdf.min.js", "lib/pdf.worker.min.js", "manifest.webmanifest", "stories.js"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    return fetch(req).catch(function () {
      if (req.mode === 'navigate') return caches.match('./');
      throw new Error('sin conexión');
    });
  }));
});
