// Leo en inglés: guarda la app para abrirla sin internet. Se actualiza sola cuando cambia la versión.
var CACHE = 'leo-bf2f413e1bb7';
var FILES = ['./', "app.css", "app.js", "chunker.js", "covers.css", "covers.js", "dict.js", "docimport.js", "fonts.css", "fonts2.css", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512-maskable.png", "icons/icon-512.png", "img/creditos.json", "index.html", "lib/LICENSE-fflate.txt", "lib/LICENSE-pdfjs.txt", "lib/fflate.min.js", "lib/pdf.min.js", "lib/pdf.worker.min.js", "manifest.webmanifest", "stories.js", "voz.js"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  // borra solo versiones viejas de Leo: otras apps de la misma dirección tienen sus propias copias
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('leo-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
var BASE = new URL('./', self.location).pathname;
var OWN = {};
FILES.forEach(function (f) { OWN[f === './' ? '' : f] = true; });
OWN['index.html'] = true;
self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.indexOf(BASE) !== 0) return;
  if (!OWN[url.pathname.slice(BASE.length)]) return;  // archivos de otras apps (p. ej. arcana/): no los toca
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    return fetch(req).catch(function () {
      if (req.mode === 'navigate') return caches.match('./');
      throw new Error('sin conexión');
    });
  }));
});
