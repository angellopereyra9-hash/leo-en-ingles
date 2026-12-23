'use strict';
const sleep = t => new Promise(r => setTimeout(r, t));
/* Mi Drive: ver, actualizar y descargar los libros para no depender de internet */
const DEV = () => WEB ? 'este iPhone' : 'esta tablet', mbs = l => { const m = l.reduce((a, b) => a + (b.size || 0), 0) / 1048576; return m >= 1000 ? (m / 1024).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(m)) + ' MB'; };
const Dl = {
  on: false, q: [], tries: {}, now: {}, done: 0, total: 0, bad: [], stopAt: '',
  all() { return S.lib.books.filter(b => b.src === 'drive' && !(S.meta[b.id] || {}).hidden); }, pend() { return this.all().filter(b => !b.local); },
  fresh() { const n = new Set(S.lib.news || []); return this.pend().filter(b => n.has(b.id)); },
  async start(list) {
    if (this.on) { list.forEach(b => { if (!this.q.includes(b.id) && !this.now[b.id]) { this.q.push(b.id); this.total++; } }); return this.draw(); }
    if (!list.length) return toast('Ya tienes todos los libros descargados');
    if (WEB) { const d = await Native.call('driveStatus'); if (!d.fresh) { P.dl = list.map(b => b.id); P.back = U.sub && U.sub.k === 'drive' ? 1 : 0; save('prefs'); flush(); return login(); } }
    this.on = true; this.stopAt = ''; this.bad = []; this.tries = {}; this.done = 0; this.total = list.length; this.q = list.map(b => b.id); P.dl = this.q.slice(); save('prefs'); fire('awake', { on: true }); this.draw();
    const work = async () => {
      while (this.on && this.q.length) {
        const id = this.q.shift(), b = S.lib.books.find(x => x.id === id); if (!b || b.local) { this.done++; continue; } this.now[id] = .001; this.draw();
        try { await Native.call('ensure', { id, src: b.src, uri: b.uri || '', name: b.name, mime: b.mime || '', size: b.size || 0 }); const c = S.lib.books.find(x => x.id === id); if (c) c.local = true; save('lib'); this.done++; }
        catch (e) { if (e.message === 'login' || /internet|espacio/.test(e.message)) { this.q.unshift(id); this.on = false; this.stopAt = e.message; } else if (e.message !== 'pausa') { const n = this.tries[id] = (this.tries[id] || 0) + 1; if (n < 3) { this.q.push(id); await sleep(800 * n); } else this.bad.push(id); } }
        delete this.now[id]; this.draw();
      }
    };
    await work(); const left = this.q.slice(); this.on = false; fire('awake', { on: false });
    P.dl = left.length && this.stopAt !== 'pausa' ? left : null; save('prefs');
    if (this.stopAt === 'login') toast('Google pide que vuelvas a entrar para seguir', 'Entrar', () => { P.back = 1; save('prefs'); flush(); login(); }); else if (/espacio/.test(this.stopAt)) { P.dl = null; save('prefs'); toast('No hay más espacio libre en ' + DEV()); } else if (/internet/.test(this.stopAt)) toast('Se cortó internet. La descarga seguirá cuando vuelvas'); else if (!this.stopAt) toast(this.bad.length ? 'Descarga terminada. ' + plural(this.bad.length, 'libro no se pudo bajar', 'libros no se pudieron bajar') : this.pend().length ? 'Descarga terminada' : 'Todos tus libros están descargados');
    redraw(0);
  },
  stop() { this.stopAt = 'pausa'; this.on = false; P.dl = null; save('prefs'); this.draw(); },
  resume() { if (this.on || !P.dl || !navigator.onLine) return; const l = P.dl.map(i => S.lib.books.find(b => b.id === i)).filter(b => b && !b.local); if (!l.length) { P.dl = null; return save('prefs'); } Native.call('driveStatus').then(d => { if (d.on && (!WEB || d.fresh)) this.start(l); }).catch(() => { }); },
  /* Solo repinta lo que cambia, para no mover la lista */
  draw() {
    if (U.sub && U.sub.k === 'drive' && !R.open) { const c = $('#dv-c'); if (c) c.innerHTML = driveCard(); $$('#dv-l [data-dl]').forEach(e => { const b = S.lib.books.find(x => x.id === e.dataset.dl); if (b) e.innerHTML = dlMark(b); e.classList.toggle('ok', !!(b && b.local)); }); }
    const h = $('#hd-s'); if (h) h.textContent = driveLine();
  }
};
Native.on('progress', d => { if (Dl.now[d.id] === undefined) return; Dl.now[d.id] = d.got / Math.max(1, d.total); const e = document.querySelector('#dv-l [data-dl="' + d.id + '"] b'); if (e) e.textContent = Math.round(100 * Dl.now[d.id]) + ' %'; });
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => Dl.resume(), 1200); }); window.addEventListener('online', () => setTimeout(() => Dl.resume(), 1500));
const driveLine = () => { const a = Dl.all(), n = a.filter(b => b.local).length, f = Dl.fresh().length; return Dl.on ? 'Descargando ' + Math.min(Dl.done + 1, Dl.total) + ' de ' + Dl.total : f ? plural(f, 'libro nuevo', 'libros nuevos') + ' por descargar' : n === a.length ? 'Los ' + n + ' libros están descargados' : n + ' de ' + a.length + ' libros descargados'; };
const dlMark = b => b.local ? ic('check') : Dl.now[b.id] !== undefined ? '<b>' + Math.round(100 * Dl.now[b.id]) + ' %</b>' : Dl.on && Dl.q.includes(b.id) ? '<b>En espera</b>' : ic('down');
function driveCard() {
  const a = Dl.all(), p = Dl.pend(), n = a.length - p.length, f = Dl.fresh();
  return '<div class="dcard"><p class="big"><b>' + n + '</b> de ' + plural(a.length, 'libro', 'libros') + ' en ' + DEV() + '</p><div class="bar"><i style="width:' + (a.length ? 100 * n / a.length : 0) + '%"></i></div><p class="dim">' + (Dl.on ? 'Descargando ' + Math.min(Dl.done + 1, Dl.total) + ' de ' + Dl.total + '. Deja Astra abierta; puedes leer mientras tanto.' : p.length ? (p.length > 1 ? 'Faltan ' : 'Falta ') + p.length + ', unos ' + mbs(p) + '. Conviene usar wifi.' : 'Ya no se descargarán otra vez: se abren sin internet.') + '</p>'
    + (Dl.on ? '<button class="btn wide" data-dv="stop">' + ic('pause') + 'Pausar la descarga</button>' : p.length ? (f.length && f.length < p.length ? '<button class="btn gold wide" data-dv="new">Descargar ' + plural(f.length, 'libro nuevo', 'libros nuevos') + '</button><button class="btn wide" data-dv="all">Descargar todos</button>' : '<button class="btn gold wide" data-dv="all">Descargar todos</button>') : '')
    + '<button class="btn wide" data-dv="sync">' + ic('sync') + 'Buscar libros nuevos</button></div>';
}
function drawDrive(v) {
  const row = b => { const o = BYID[b.id] || b; return '<div class="drow"><div role="button" data-b="' + esc(b.id) + '"><h3>' + esc(o.title || b.name) + '</h3><p>' + esc(o.author || '') + (b.size ? ' · ' + mbs([b]) : '') + '</p></div><button data-dl="' + esc(b.id) + '" class="' + (b.local ? 'ok' : '') + '" aria-label="' + (b.local ? 'Descargado' : 'Descargar') + '">' + dlMark(b) + '</button></div>'; };
  const by = l => l.slice().sort((a, b) => { const x = BYID[a.id] || a, y = BYID[b.id] || b; return plain(x.author).localeCompare(plain(y.author), 'es') || plain(x.title).localeCompare(plain(y.title), 'es', { numeric: true }); }), sec = (t, l) => l.length ? '<h2 class="gr">' + t + ' <span>' + l.length + '</span></h2>' + by(l).map(row).join('') : '';
  const f = Dl.fresh(), fs = new Set(f.map(b => b.id)), p = Dl.pend().filter(b => !fs.has(b.id));
  v.innerHTML = '<header class="head" style="align-items:center;padding-top:16px"><button class="ibtn" data-go="up" style="margin-left:-12px" aria-label="Volver">' + ic('back') + '</button><div><h1 style="font-size:28px">Mi Drive</h1><p>' + (S.lib.root && S.lib.root.type === 'drive' ? esc(S.lib.root.name) + (S.lib.synced ? ', revisado el ' + fecha(S.lib.synced) : '') : 'Sin conectar') + '</p></div><button class="ibtn line" data-go="source" aria-label="Más opciones de Drive">' + ic('dots') + '</button></header>'
    + (S.lib.root && S.lib.root.type === 'drive' ? '<div class="dcard" id="sy-c">' + Sy.card() + '</div>' : '') + (Dl.all().length ? '<div id="dv-c">' + driveCard() + '</div><div id="dv-l" class="dlist">' + sec('Nuevos', f) + sec('Por descargar', p) + sec('Descargados', Dl.all().filter(b => b.local)) + '</div>' : emptyBox('cloud', 'Conecta tu Google Drive', 'Aquí verás tus libros de Drive y podrás descargarlos todos.', '<button class="btn gold" data-go="source">Conectar</button>'));
}
async function driveAct(a) {
  if (a === 'stop') return Dl.stop(); if (a === 'all') return Dl.start(Dl.pend()); if (a === 'new') return Dl.start(Dl.fresh());
  if (a === 'sync') { if (!S.lib.root || S.lib.root.type !== 'drive') return openSource(); if (WEB) { const d = await Native.call('driveStatus'); if (!d.fresh) { P.back = U.sub ? 1 : 0; save('prefs'); flush(); return login(); } } toast('Buscando libros nuevos…'); Sy.run(); return sync(); }
}
/* Libros que el iPhone ya no tiene guardados (Safari puede liberar espacio) vuelven a marcarse como pendientes */
const checkHave = () => { if (WEB) Native.call('have').then(l => { const h = new Set(l); let c = 0; for (const b of S.lib.books) if (!!b.local !== h.has(b.id)) { b.local = h.has(b.id); c++; } if (c) { save('lib'); redraw(0); } }).catch(() => { }); };

/* ---- Mover libros dentro de su autor: mantener presionado y arrastrar, o con flechas ---- */
let MV = null;
const mvBox = el => el && (el.closest('#shelves .row') || (U.sub && U.sub.k === 'author' && el.closest('.grid')));
function mvSave(box) { const c = box.querySelector('.bk'); if (!c) return; P.bo = P.bo || {}; P.bo[BYID[c.dataset.b].author] = Array.from(box.children).map(x => x.dataset.b); save('prefs'); }
function mvOn(id) { mvOff(); const v = U.sub ? $('#v-sub') : $('#v-home'), el = Array.from(v.querySelectorAll('.bk')).find(x => x.dataset.b === id && mvBox(x)); if (!el) return; U.mv = id; el.classList.add('mv'); el.insertAdjacentHTML('beforeend', '<div class="mvb"><button data-mv="-1" aria-label="Mover a la izquierda">' + ic('back') + '</button><button data-mv="0" aria-label="Listo">' + ic('check') + '</button><button data-mv="1" aria-label="Mover a la derecha">' + ic('next') + '</button></div>'); el.scrollIntoView({ block: 'nearest', inline: 'center' }); $('#toast').hidden = true; }
function mvOff() { if (!U.mv) return; U.mv = null; $$('.bk.mv').forEach(e => { e.classList.remove('mv'); const b = e.querySelector('.mvb'); if (b) b.remove(); }); }
function mvStep(el, d) { const box = mvBox(el), s = d < 0 ? el.previousElementSibling : el.nextElementSibling; if (!s) return toast(d < 0 ? 'Ya es el primero' : 'Ya es el último'); d < 0 ? box.insertBefore(el, s) : box.insertBefore(s, el); el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); mvSave(box); }
function mvArm(el, x, y) { const r = el.getBoundingClientRect(); MV = { el, box: mvBox(el), x, y, gx: x - r.left, gy: y - r.top, go: false }; el.classList.add('lift'); if (navigator.vibrate) navigator.vibrate(18); }
function mvMove(x, y) {
  const m = MV; m.x1 = x; m.y1 = y; if (!m.go) { if (Math.hypot(x - m.x, y - m.y) < 8) return; m.go = true; const v = U.sub ? $('#v-sub') : $('#v-home'), row = m.box.classList.contains('row'); const t = () => { if (MV !== m) return; if (row) { const W = innerWidth, d = m.x1 < 56 ? -9 : m.x1 > W - 56 ? 9 : 0; if (d) { m.box.scrollLeft += d; mvPlace(m); } } else { const d = m.y1 < 90 ? -9 : m.y1 > innerHeight - 110 ? 9 : 0; if (d) { v.scrollTop += d; mvPlace(m); } } requestAnimationFrame(t); }; t(); }
  mvPlace(m);
}
function mvPlace(m) {
  const { el, box } = m; el.style.transform = ''; const k = Array.from(box.children), i = k.indexOf(el), row = box.classList.contains('row');
  const t = k.find(c => { if (c === el) return false; const r = c.getBoundingClientRect(), x = m.x1, w = r.width * .22; return x > r.left + w && x < r.right - w && (row || (m.y1 > r.top && m.y1 < r.bottom)); });
  if (t) { const s = box.scrollLeft, j = k.indexOf(t); if (j > i) for (let n = i + 1; n <= j; n++) box.insertBefore(k[n], el); else for (let n = i - 1; n >= j; n--) el.after(k[n]); box.scrollLeft = s; } /* se mueven los vecinos: así el dedo nunca pierde el libro */ const r = el.getBoundingClientRect(); el.style.transform = 'translate(' + (m.x1 - m.gx - r.left) + 'px,' + (m.y1 - m.gy - r.top) + 'px)';
}
/* Devuelve true si se arrastró; false si solo se mantuvo presionado */
function mvEnd() { const m = MV; if (!m) return null; MV = null; m.el.style.transform = ''; m.el.classList.remove('lift'); if (m.go) { mvSave(m.box); if (!U.mv) { const a = BYID[m.el.dataset.b].author; toast('Orden guardado', 'Volver a A–Z', () => { delete P.bo[a]; save('prefs'); render(); }); } } return m.go; }
