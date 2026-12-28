// Astra: guarda la aplicación para abrirla sin internet. Los libros y notas no pasan por aquí.
const CACHE = 'arcana-b0357df35eb2', FILES = ["./", "app.css", "catalog.js", "core.js", "dict.js", "drive.js", "fonts.css", "fonts2.css", "ia.js", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512-maskable.png", "icons/icon-512.png", "index.html", "lib/LICENSE-atkinson.txt", "lib/LICENSE-fflate.txt", "lib/LICENSE-pdfjs.txt", "lib/dict-en.js", "lib/fflate.js", "lib/fx/LICENSE", "lib/fx/fx.js", "lib/fx/fx.wasm", "lib/pdf.min.js", "lib/pdf.worker.min.js", "lib/standard_fonts/FoxitDingbats.pfb", "lib/standard_fonts/FoxitFixed.pfb", "lib/standard_fonts/FoxitFixedBold.pfb", "lib/standard_fonts/FoxitFixedBoldItalic.pfb", "lib/standard_fonts/FoxitFixedItalic.pfb", "lib/standard_fonts/FoxitSerif.pfb", "lib/standard_fonts/FoxitSerifBold.pfb", "lib/standard_fonts/FoxitSerifBoldItalic.pfb", "lib/standard_fonts/FoxitSerifItalic.pfb", "lib/standard_fonts/FoxitSymbol.pfb", "lib/standard_fonts/LICENSE_FOXIT", "lib/standard_fonts/LICENSE_LIBERATION", "lib/standard_fonts/LiberationSans-Bold.ttf", "lib/standard_fonts/LiberationSans-BoldItalic.ttf", "lib/standard_fonts/LiberationSans-Italic.ttf", "lib/standard_fonts/LiberationSans-Regular.ttf", "manifest.webmanifest", "reader.js", "sel.js", "sincro.js", "text.js", "traductor.js", "ui.js", "webnative.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => {
  const limpia = (async () => { const old = (await caches.keys()).filter(x => x.startsWith('arcana-') && x !== CACHE); await Promise.all(old.map(x => caches.delete(x))); await self.clients.claim(); return old.length; })();
  e.waitUntil(limpia); limpia.then(n => n && avisa()).catch(() => { });
});
/* Avisa a la app abierta; si es una versión antigua que no responde, la recarga. Va fuera de waitUntil: la recarga necesita que la activación ya haya terminado */
async function avisa() {
  for (const c of await self.clients.matchAll({ type: 'window' })) { const ok = await new Promise(r => { const m = new MessageChannel(); m.port1.onmessage = () => r(true); c.postMessage('astra-nueva', [m.port2]); setTimeout(() => r(false), 1500); }); if (!ok && c.navigate) c.navigate(c.url).catch(() => { }); }
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(q, { ignoreSearch: true }); if (hit) return hit; try { const r = await fetch(q); if (r.ok) c.put(q, r.clone()); return r; } catch (x) { if (q.mode === 'navigate') return (await c.match('./')) || Response.error(); throw x; } }));
});
