'use strict';
/* Sincronizar entre equipos. Un solo archivo pequeño, en el espacio privado que Google Drive reserva para esta app, guarda en qué página va cada libro,
   las citas, las secciones, las palabras y el orden de la biblioteca. Cada dato se compara con lo último sincronizado: así se sabe qué equipo lo cambió y nada se pisa. */
const Sy = {
  busy: false, again: false, err: '', last: 0, t: 0, base: Native.load('syncbase', { e: {}, id: '', md5: '' }),
  on: () => !!P.sync,
  hash(v) { const s = JSON.stringify(v); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; } return a.toString(36) + b.toString(36); },
  /* Un libro se reconoce por el nombre de su archivo; si hay dos iguales, por su identificador */
  keys() { const n = {}, k = {}, i = {}; for (const b of S.lib.books) { const x = plain(b.name).replace(/\.(pdf|txt|docx)$/, '').trim(); n[x] = (n[x] || 0) + 1; } for (const b of S.lib.books) { const x = plain(b.name).replace(/\.(pdf|txt|docx)$/, '').trim(), z = n[x] === 1 ? 'n:' + x : b.id; k[b.id] = z; i[z] = b.id; } return { k, i }; },
  take(K) {
    const o = {}, bk = id => K.k[id] || id;
    for (const id in S.prog) { const p = S.prog[id], q = p.sp || (p.sp = { page: p.page, total: p.total, q: p.q || '', mv: p.last || 0 }); if (q.page) o['p/' + bk(id)] = { page: q.page, total: q.total, q: q.q || '', mv: q.mv || 0, off: !!p.off }; }
    for (const m of S.marks) o['m/' + m.id] = { bk: bk(m.book), title: m.title, author: m.author, page: m.page, text: m.text, color: m.color || '', h: m.h === undefined ? null : m.h, ts: m.ts, note: m.note || '', es: m.es || '', sec: (m.sec || []).slice().sort() };
    for (const s of S.secs) o['s/' + s.id] = { name: s.name, ts: s.ts || 0 };
    for (const w of S.words) o['w/' + w.lang + '|' + w.w] = { w: w.w, lang: w.lang, bk: bk(w.book), title: w.title, author: w.author, page: w.page, ts: w.ts, def: w.def || '', base: w.base || '' };
    if (P.sort !== 'az' || (P.order || []).length) o['o/autores'] = { s: P.sort, l: P.order || [] };
    for (const a in P.bo || {}) if (P.bo[a].length) o['o/b/' + a] = { l: P.bo[a].map(bk) };
    for (const id in S.meta) { const m = S.meta[id], v = { t: m.title || '', a: m.author || '', c: m.cat || '', h: !!m.hidden }; if (v.t || v.a || v.c || v.h) o['d/' + bk(id)] = v; }
    return o;
  },
  /* Si un libro llegó después que sus datos, aquí se enlazan */
  link() {
    const K = this.keys(); let ch = false; const f = x => { const y = K.i[x]; if (y && y !== x) { ch = true; return y; } return x; };
    for (const m of S.marks) m.book = f(m.book); for (const w of S.words) w.book = f(w.book); for (const a in P.bo || {}) P.bo[a] = P.bo[a].map(f);
    for (const o of [S.prog, S.meta]) for (const id of Object.keys(o)) { const y = f(id); if (y !== id) { if (!o[y]) o[y] = o[id]; delete o[id]; } }
    if (ch) for (const k of ['prog', 'marks', 'words', 'prefs', 'meta']) save(k); return ch;
  },
  put(k, v, K, E) {
    const t = k[0], id = k.slice(2);
    if (t === 'p') { const b = K.i[id] || id; if (!v) { if (!(E && E['p/' + b] && E['p/' + b][1])) delete S.prog[b]; return; } const o = S.prog[b] || {}, live = R.open && R.doc && R.book.id === b; o.sp = { page: v.page, total: v.total, q: v.q, mv: v.mv }; o.off = v.off; if (live) this.offer(v); else Object.assign(o, { page: v.page, total: v.total, q: v.q, last: Math.max(o.last || 0, v.mv || 0) }); S.prog[b] = o; return; }
    if (t === 'm') { const i = S.marks.findIndex(m => m.id === id); if (!v) { if (i >= 0) S.marks.splice(i, 1); return; } const { bk, ...x } = v, n = Object.assign(i >= 0 ? S.marks[i] : { id }, x, { book: K.i[bk] || bk }); if (x.h === null) delete n.h; if (!x.es) delete n.es; if (i < 0) S.marks.push(n); return; }
    if (t === 's') { const i = S.secs.findIndex(s => s.id === id); if (!v) { if (i >= 0) S.secs.splice(i, 1); return; } if (i >= 0) Object.assign(S.secs[i], v); else S.secs.push({ id, ...v }); return; }
    if (k === 'o/autores') { P.sort = v ? v.s : 'az'; P.order = v ? v.l.slice() : []; return; }
    if (t === 'o') { P.bo = P.bo || {}; const a = k.slice(4); if (v) P.bo[a] = v.l.map(x => K.i[x] || x); else delete P.bo[a]; return; }
    if (t === 'd') { const b = K.i[id] || id; if (!v) return void delete S.meta[b]; const m = {}; if (v.t) m.title = v.t; if (v.a) m.author = v.a; if (v.c) m.cat = v.c; if (v.h) m.hidden = true; S.meta[b] = m; return; }
    const i = S.words.findIndex(w => w.lang + '|' + w.w === id); if (!v) { if (i >= 0) S.words.splice(i, 1); return; } const { bk, ...x } = v, n = Object.assign(i >= 0 ? S.words[i] : { id: uid() }, x, { book: K.i[bk] || bk }); if (i < 0) S.words.push(n);
  },
  /* Los dos equipos cambiaron el mismo dato */
  both(t, l, r, b) {
    if (!l) return r; if (!r) return l; if (t === 'p') return l.mv >= r.mv ? l : r; if (t === 'o' || t === 'd') return b ? l : r; // la primera vez manda el equipo que sincronizó antes
    if (t === 'm') return { ...r, ...l, color: b && b[2] === l.color ? r.color : l.color, note: l.note && r.note && l.note !== r.note ? (l.note.includes(r.note) ? l.note : r.note.includes(l.note) ? r.note : l.note + '\n' + r.note) : l.note || r.note, es: l.es || r.es, sec: [...new Set([...l.sec, ...r.sec])].sort() };
    if (t === 'w') return { ...l, def: l.def || r.def, base: l.base || r.base }; return l;
  },
  merge(E) {
    const K = this.keys(), loc = this.take(K), B = this.base.e, now = Date.now(); let out = false, inn = false;
    for (const k of new Set([...Object.keys(loc), ...Object.keys(E), ...Object.keys(B)])) {
      if (!'pmswod'.includes(k[0])) continue; const l = loc[k] || null, lh = l ? this.hash(l) : 0, b = B[k], r = E[k], push = (v, u) => { E[k] = [u, v]; B[k] = nb(v ? this.hash(v) : 0, u, v); out = true; }, nb = (h, u, v) => k[0] === 'm' && v ? [h, u, v.color] : [h, u];
      if (!r) { if (l) push(l, now); else delete B[k]; continue; } const rh = r[1] ? this.hash(r[1]) : 0; if (lh === rh) { B[k] = nb(lh, r[0], l); continue; }
      const lc = b ? lh !== b[0] : !!l, rc = !b || r[0] > b[1]; if (rc && !lc) { this.put(k, r[1], K, E); inn = true; B[k] = nb(rh, r[0], r[1]); } else if (!rc) push(l, Math.max(now, b[1] + 1));
      else { const v = this.both(k[0], l, r[1], b), h = this.hash(v); if (h !== lh) { this.put(k, v, K, E); inn = true; } if (h !== rh) push(v, Math.max(now, r[0] + 1)); else B[k] = nb(rh, r[0], r[1]); }
    }
    return { out, inn };
  },
  /* Dos secciones con el mismo nombre, creadas en equipos distintos, pasan a ser una */
  unify() { const by = {}, to = {}; for (const s of S.secs) { const n = plain(s.name); if (!by[n]) by[n] = s; else { const a = by[n], keep = a.id < s.id ? a : s, go = keep === a ? s : a; by[n] = keep; to[go.id] = keep.id; } } if (!Object.keys(to).length) return false; const f = i => { while (to[i]) i = to[i]; return i; }; S.secs = S.secs.filter(s => !to[s.id]); for (const m of S.marks) if (m.sec) m.sec = [...new Set(m.sec.map(f))]; if (U.sec) U.sec = f(U.sec); return true; },
  async run(o = {}) {
    if (!this.on() || !navigator.onLine) return false; if (this.busy) { this.again = true; return false; } this.busy = true; this.again = false; clearTimeout(this.t); this.draw(); let antes = null;
    try {
      this.link(); const d = await Native.call('driveStatus'); if (!d.on || (WEB && !d.fresh)) throw new Error('login'); if (!d.sync) throw new Error('permiso');
      const g = await Native.call('syncGet', { id: this.base.id || '', md5: this.base.md5 || '' }); let E = {}, dev = {}, extra = [], id = '';
      if (g.same) { const K = this.keys(), l = this.take(K); let ch = 0; for (const k in l) { const b = this.base.e[k]; if (!b || b[0] !== this.hash(l[k])) { ch = 1; break; } } if (!ch) for (const k in this.base.e) if (this.base.e[k][0] && !l[k]) { ch = 1; break; } if (!ch) { this.ok(); return true; } const f = await Native.call('syncGet', { id: '', md5: '' }); g.files = f.files; }
      (g.files || []).forEach((f, i) => { let j; try { j = JSON.parse(f.text); } catch (e) { j = null; } if (!i) id = f.id; else extra.push(f.id); if (!j || !j.e) return; if (j.v > 1) throw new Error('actualiza Astra en este equipo'); Object.assign(dev, j.dev || {}); j.e = Object.assign({}, j.e, j.o || {}); for (const k in j.e) if (!E[k] || j.e[k][0] > E[k][0]) E[k] = j.e[k]; });
      antes = JSON.stringify(this.base.e); let m = this.merge(E), inn = m.inn, out = m.out || extra.length > 0 || !id; if (this.unify()) { inn = true; if (this.merge(E).out) out = true; }
      if (inn) { S.marks.sort((a, b) => b.ts - a.ts); S.words.sort((a, b) => b.ts - a.ts); S.secs.sort((a, b) => plain(a.name).localeCompare(plain(b.name), 'es')); for (const k of ['prog', 'marks', 'secs', 'words', 'prefs', 'meta']) save(k); rebuild(); }
      const old = Date.now() - 180 * 864e5; for (const k in E) if (!E[k][1] && E[k][0] < old) { delete E[k]; delete this.base.e[k]; out = true; } // los borrados se olvidan a los seis meses
      if (out) { if (!P.dev) { P.dev = uid(); save('prefs'); } dev[P.dev] = { n: WEB ? 'iPhone' : 'tablet', t: Date.now() }; const e = {}, o = {}; for (const k in E) (/^[od]/.test(k) ? o : e)[k] = E[k]; /* aparte, para no confundir a la versión 1.8 */ const w = await Native.call('syncPut', { id, text: JSON.stringify({ v: 1, dev, e, o }), extra }); this.base.id = w.id; this.base.md5 = w.md5 || ''; } else { this.base.id = id; this.base.md5 = (g.files[0] || {}).md5 || ''; }
      antes = null; this.keep(); this.ok(); if (inn) { if (R.open) HL.apply(); else if (U.tab !== 'saved' || !document.activeElement || document.activeElement.id !== 's-q') redraw(0); } return true;
    } catch (e) {
      if (antes) this.base.e = JSON.parse(antes); this.err = e.message; if (o.say) { if (/login|permiso/.test(e.message)) this.ask(); else toast('No se pudo sincronizar: ' + e.message); } return false;
    } finally { this.busy = false; this.draw(); if (this.again) this.soon(1500); }
  },
  keep() { Native.save('syncbase', this.base); },
  ok() { this.err = ''; P.synced = this.last = Date.now(); save('prefs'); },
  offer(v) { if (!R.doc || (v.page === R.page && (!v.q || !R.q || v.q.slice(0, 20) === R.q.slice(0, 20)))) return; toast('En tu otro equipo vas en la página ' + v.page, 'Ir', () => { if (R.doc) goTo(v.page, v.q); }); },
  soon(t = 4000) { if (!this.on()) return; clearTimeout(this.t); this.t = setTimeout(() => this.run(), t); },
  line() { return !this.on() ? '' : this.busy ? 'Sincronizando…' : this.err && /login|permiso/.test(this.err) ? 'Toca para volver a sincronizar' : P.synced ? 'Sincronizado ' + this.ago(P.synced) : 'Sin sincronizar todavía'; },
  ago(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'el ' + fecha(t); },
  draw() { const c = $('#sy-c'); if (c) c.innerHTML = this.card(); const h = $('#hd-y'); if (h) h.textContent = this.line(); },
  card() {
    if (!this.on()) return '<h3>Sincronizar tus equipos</h3><p class="dim">Sigue en el celular donde quedaste en la tablet, y al revés. Lleva la página de cada libro, tus citas, secciones y palabras, y el orden de tus libros.</p><button class="btn gold wide" data-sy="on">' + ic('sync') + 'Activar sincronización</button>';
    const need = this.err && /login|permiso/.test(this.err); return '<h3>Sincronizar tus equipos</h3><p class="dim">' + (need ? 'Google pide que vuelvas a entrar para sincronizar.' : this.err ? 'No se pudo: ' + esc(this.err) + '.' : this.line() + '. Se hace solo al abrir Astra y al cerrar un libro.') + '</p><button class="btn ' + (need ? 'gold ' : '') + 'wide" data-sy="' + (need ? 'login' : 'now') + '"' + (this.busy ? ' disabled' : '') + '>' + ic('sync') + (need ? 'Entrar con Google' : this.busy ? 'Sincronizando…' : 'Sincronizar ahora') + '</button><button class="tlink" data-sy="off">Dejar de sincronizar este equipo</button>';
  },
  ask() {
    const el = Sheet.open('<h3>Sincronizar tus equipos</h3><p class="dim">Google te pedirá un permiso más: que Astra guarde <b>sus propios datos</b> en un espacio privado de tu Drive. Tus libros siguen protegidos: Astra no puede cambiarlos ni borrarlos.</p><p class="dim" style="margin-top:10px">Entra con la <b>misma cuenta</b> en los dos equipos y deja marcadas las dos casillas.</p><button class="btn gold wide" data-ok style="margin-top:18px">Continuar con Google</button>');
    el.onclick = e => { if (e.target.closest('[data-ok]')) { Sheet.close(); this.login(); } };
  },
  async login() { P.sync = 1; P.back = U.sub ? 1 : 0; P.syno = 0; save('prefs'); flush(); if (WEB) return Native.call('driveLogin', { sync: true }); return login('', true); },
  act(a) { if (a === 'on' || a === 'login') return this.ask(); if (a === 'now') return this.run({ say: true }); ask('Dejar de sincronizar', 'Este equipo deja de compartir su avance. Tus citas y libros se quedan aquí.', 'Dejar', () => { P.sync = 0; this.err = ''; save('prefs'); this.draw(); render(); }); },
  /* iPhone: el permiso de Google dura una hora. Al abrir, se renueva solo, sin preguntar, si la sesión sigue activa */
  async silent() {
    if (!WEB || !this.on() || R.open || document.hidden || Date.now() - (P.sytry || 0) < 5 * 60000 || (P.syno || 0) > 2) return; const d = await Native.call('driveStatus'); if (d.fresh || !d.on || !d.sync || !d.mail) return;
    try { const c = new AbortController(); setTimeout(() => c.abort(), 3500); await fetch('https://www.google.com/generate_204', { mode: 'no-cors', cache: 'no-store', signal: c.signal }); } catch (e) { return; } if (R.open || !$('#sheet').hidden) return;
    P.sytry = Date.now(); P.syno = (P.syno || 0) + 1; save('prefs'); flush(); Native.call('driveLogin', { sync: true, silent: true });
  }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(Sy.t); Sy.run(); } else if (Date.now() - Sy.last > 20000) Sy.soon(600); });
window.addEventListener('online', () => Sy.soon(2000)); setInterval(() => { if (!document.hidden && Sy.on() && Date.now() - Sy.last > 4 * 60000) Sy.run(); }, 60000);
