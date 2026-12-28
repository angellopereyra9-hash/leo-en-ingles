'use strict';
/* Lector: vista Libro (texto ajustable) y vista PDF (páginas originales) */
const R = { open: false, book: null, doc: null, mode: 'libro', page: 1, q: '' };
const P = S.prefs; if (!P.v13) { P.v13 = 1; P.theme = 'leo'; P.bg = '#000000'; P.fg = '#F3E3C8'; save('prefs'); } // el color de Leo en inglés queda puesto una vez
let CH = 6; // páginas por bloque (1 cuando se lee traducido)
R.tr = 'no';
/* Frases que se leen en voz alta: las del original o las traducidas */
const spoken = async p => R.tr !== 'no' && R.mode === 'libro' ? splitSent((await Tr.page(p)).map(b => b.es).filter(Boolean)) : R.doc.scan && !R.doc.ocr ? Voz.scanText(p) : R.doc.sentences(p);
const spLang = () => R.tr !== 'no' && R.mode === 'libro' ? 'es' : R.doc.lang;
const THEMES = { leo: ['Leo', '#000000', '#F3E3C8'], noche: ['Noche', '#12101A', '#EFE5D2'], negro: ['Negro', '#000000', '#D9CDB8'], sepia: ['Sepia', '#F1E3C6', '#3A2A18'], blanco: ['Blanco', '#FFFFFF', '#1A1820'], verde: ['Bosque', '#16241D', '#DDE8D6'], gris: ['Niebla', '#D8D7DE', '#24222C'] };
const TONES = { original: ['Original', '#FFFFFF', '#222'], bn: ['B y N', 'linear-gradient(90deg,#fff 50%,#777 50%)', '#000'], sepia: ['Sepia', '#F0DFBC', '#3A2A18'], noche: ['Noche', '#15131C', '#EEE'], color: ['Mi color', '', '#222'] };
const FONTS = { lit: ['Literata', "'Lit',Georgia,serif"], nun: ['Nunito', "'Nun',sans-serif"], atk: ['Alta legibilidad', "'Atk',sans-serif"], ser: ['Clásica', "'Noto Serif','Times New Roman',serif"],
  ral: ['Raleway', "'Ral',sans-serif", 'Delgadas'], jos: ['Jost', "'Jos',sans-serif", 'Delgadas'], cor: ['Cormorant', "'Cor',serif", 'Delgadas'],
  rsl: ['Roboto Slab', "'Rsl',serif", 'Gruesas'], lex: ['Lexend', "'Lex',sans-serif", 'Gruesas'],
  gre: ['Grenze', "'Gre',serif", 'Góticas'], tex: ['Texturina', "'Tex',serif", 'Góticas'], alm: ['Almendra', "'Alm',serif", 'Góticas'], unc: ['Uncial', "'Unc',serif", 'Góticas'], uni: ['Fraktur', "'Uni',serif", 'Góticas'] };
const fontOf = () => FONTS[P.font] || FONTS.lit;
const SAFE = { t: 0, b: 0, up() { const c = getComputedStyle(document.documentElement); this.t = parseFloat(c.getPropertyValue('--sat')) || 0; this.b = parseFloat(c.getPropertyValue('--sab')) || 0; if (WEB) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)'; document.body.append(d); const x = getComputedStyle(d); this.t = parseFloat(x.paddingTop) || 0; this.b = Math.min(16, parseFloat(x.paddingBottom) || 0); d.remove(); } } };
const stage = $('#stage'), flow = $('#flow'), libro = $('#libro'), pdfEl = $('#pdf'), reader = $('#reader');
const busy = m => { $('#busy').hidden = !m; if (m) $('#busy span').textContent = m; };

/* ---------- Abrir y cerrar ---------- */
async function openBook(id, at) {
  const b = BYID[id]; if (!b || R.loading) return; R.loading = true;
  const tk = R.tk = (R.tk || 0) + 1;
  $('#toast').hidden = true; document.body.classList.add('reading'); reader.hidden = false; reader.className = ''; R.open = true; R.book = b; R.doc = null; flow.innerHTML = ''; pdfEl.innerHTML = ''; Pick.init();
  libro.hidden = false; pdfEl.hidden = true; $('#pill').textContent = ''; applyStyle(); fire('reading', { on: true }); applyDevice();
  busy('Abriendo el libro…');
  try {
    const info = await Native.call('ensure', { id, src: b.src, uri: b.uri || '', name: b.name, mime: b.mime || '', size: b.size || 0 });
    if (tk !== R.tk) return;
    b.local = true; const lb = S.lib.books.find(x => x.id === id); if (lb && !lb.local) { lb.local = true; save('lib'); }
    busy('Preparando las páginas…');
    const d = await openDoc(b, info); if (tk !== R.tk) { d.destroy(); return; }
    R.doc = d; if (d.kind === 'pdf') await d.probe(); else { let sm = ''; for (const f of [.3, .45, .6, .75]) sm += ' ' + await d.text(clamp(Math.round(d.total * f), 1, d.total)); d.lang = guessLang(sm); d.hasText = true; }
    if (tk !== R.tk) return;
    const pg = S.prog[id] || {};
    d.ocr = pg.ocr !== undefined ? pg.ocr : !(d.scan && (!d.hasText || d.quality < .86)); d.withImages = d.kind === 'pdf'; if (d.kind === 'pdf') { d.ln.clear(); d.bl.clear(); }
    libro.lang = d.lang; R.total = d.total; R.mode = d.kind === 'txt' ? 'libro' : (at && at.mode) || pg.mode || P.mode;
    R.page = clamp((at && at.p) || pg.page || 1, 1, d.total); R.q = at ? (at.q || '') : (pg.q || '');
    R.tr = 'no'; CH = 6; if (Tr.can(d.lang) && pg.tr && pg.tr !== 'no' && d.hasText && await Tr.have(d.lang)) { R.tr = pg.tr; CH = 1; if (d.scan && !d.ocr) d.ocr = d.trOcr = true; if (R.mode === 'libro') busy('Traduciendo la página…'); }
    drawBars(); try { await show(); } catch (e) { if (R.tr === 'no' || tk !== R.tk) throw e; R.tr = 'no'; CH = 6; toast('No se pudo traducir: ' + e.message); await show(); } if (tk !== R.tk) return;
    busy(null); R.quiet = Date.now(); touchPos(true); R.loading = false;
    if (!P.seen) { P.seen = 1; save('prefs'); setUI(true); toast('Toca los números de abajo o un margen para ver u ocultar las opciones'); }
  } catch (e) {
    if (tk !== R.tk) return; R.loading = false; busy(null); closeBook(); if (e.message === 'login') return toast('Google pide que vuelvas a entrar para descargar', 'Entrar', () => login(id));
    toast(/pass/i.test(e.message) ? 'Este PDF tiene contraseña y no se puede abrir' : 'No se pudo abrir: ' + e.message);
  }
}
function closeBook() {
  R.tk = (R.tk || 0) + 1; R.loading = false; Voz.stop(); Auto.stop(); closeRsvp(); hideWord(); hideSel(); Sheet.close(); busy(null);
  if (R.doc) { touchPos(); R.doc.destroy(); R.doc = null; } Tr.flush(); Tr.off();
  R.open = false; V.clear(); flow.innerHTML = ''; reader.hidden = true; document.body.classList.remove('reading'); fire('reading', { on: false }); fire('orient', { v: 'auto' }); fire('bright', { v: -1 }); flush(); render(); Sy.soon(300);
}
function touchPos(now) {
  if (!R.doc) return; const id = R.book.id, o = S.prog[id] || {};
  /* «sp» es la última posición elegida pasando páginas; abrir un libro no cuenta como avance frente a otros equipos */
  if (!o.sp || (Date.now() - (R.quiet || 0) > 900 && (o.page !== R.page || (R.q && o.q !== R.q)))) o.sp = { page: R.page, total: R.total, q: R.q || '', mv: Date.now() };
  S.prog[id] = Object.assign(o, { page: R.page, total: R.total, q: R.q || '', mode: R.mode, last: Date.now(), off: false }); save('prog'); drawPos();
}
async function show() {
  const l = R.mode === 'libro'; libro.hidden = !l; pdfEl.hidden = l; $('#ruler').hidden = !P.ruler; HL.clear();
  CH = l && R.tr !== 'no' ? 1 : 6;
  if (l) await L.go({ p: R.page, q: R.q, force: true }); else await V.open(R.page, R.q);
}
async function setMode(m) {
  if (m === R.mode || !R.doc) return;
  if (R.doc.kind === 'txt') return toast('Este archivo es solo texto, no tiene páginas de PDF');
  Voz.stop(); Auto.stop(); R.mode = m; P.mode = m; save('prefs'); drawBars(); busy(m === 'libro' ? 'Pasando a texto…' : 'Mostrando las páginas…'); await frame(); await show(); busy(null); touchPos();
}

/* ---------- Estilo ---------- */
/* Biónico: «bi» gradúa el resaltado (1 a 10; hasta 3 con la letra normal engrosada, desde 4 con la negrita) y «bt» cuánto se ve el resto de la palabra */
function bioStyle() {
  const n = clamp(+P.bi || 4, 1, 10), r = document.documentElement.style, w = n < 4 ? P.weight : 800, k = n < 4 ? (n - 1) * .014 : (n - 4) * .007;
  r.setProperty('--biw', w); r.setProperty('--bis', k.toFixed(3) + 'em'); const t = P.theme === 'mio' ? ['', P.bg, P.fg] : THEMES[P.theme] || THEMES.noche, v = clamp(+P.bt || 75, 10, 100) / 100, x = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = x(t[2]), b = x(t[1]);
  r.setProperty('--bic', 'rgb(' + a.map((c, i) => Math.round(c * v + b[i] * (1 - v))).join() + ')'); const e = $('#bio-p'); if (e) { e.style.cssText = '--bg:' + t[1] + ';--fg:' + t[2] + ';background:' + t[1] + ';color:' + t[2] + ';font-family:' + fontOf()[1].replace(/"/g, '') + ';font-weight:' + P.weight + ';letter-spacing:' + P.ls + 'em'; }
}
function applyStyle() {
  bioStyle();
  const t = P.theme === 'mio' ? ['', P.bg, P.fg] : THEMES[P.theme] || THEMES.noche, r = reader.style;
  r.setProperty('--bg', t[1]); r.setProperty('--fg', t[2]); r.setProperty('--fs', P.fs + 'px'); r.setProperty('--lh', P.lh); r.setProperty('--rf', fontOf()[1]); flow.classList.toggle('bio', !!P.bionic); r.setProperty('--fw', P.weight); r.setProperty('--ls', P.ls + 'em'); r.setProperty('--al', P.just ? 'justify' : 'left'); r.setProperty('--ti', P.sang ? '1.3em' : '0'); r.setProperty('--pm', P.sang ? '.5em' : '.85em');
  const c = P.contrast, f = { original: '', bn: 'grayscale(1)', sepia: '', noche: 'invert(1) hue-rotate(180deg)', color: '' }[P.tone];
  r.setProperty('--pf', (f + (c !== 1 ? ' contrast(' + c + ')' : '')).trim() || 'none'); r.setProperty('--tint', P.tone === 'sepia' ? '#F0DFBC' : P.tint);
  libro.style.filter = c !== 1 ? 'contrast(' + c + ')' : '';
  pdfEl.classList.toggle('tinted', P.tone === 'sepia' || P.tone === 'color'); pdfEl.classList.toggle('dark', P.tone === 'noche');
  $('#warm').style.opacity = P.warm; $('#ruler').hidden = !P.ruler || !R.open;
  r.setProperty('--pillc', R.mode === 'pdf' ? '#EFE6D4' : t[2] + 'AA'); r.setProperty('--pillb', R.mode === 'pdf' ? 'rgba(14,12,21,.78)' : 'transparent');
  HL.fit();
}
function applyDevice() { fire('orient', { v: P.orient }); fire('bright', { v: P.bright }); }

/* ---------- Vista Libro ---------- */
const esP = (s, bi) => {
  s = esc(s); if (!bi) return s;
  return s.split(/(&\w+;|\s+)/).map(w => /^&|^\s*$/.test(w) ? w : w.replace(/\p{L}[\p{L}\p{M}]*/gu, x => { const n = x.length; const k = n <= 1 ? 1 : n <= 3 ? 1 : Math.ceil(n * .42); return '<b class="bi">' + x.slice(0, k) + '</b>' + x.slice(k); })).join('');
};
const L = {
  c: -1, col: 0, n: 1,
  dims() {
    SAFE.up();
    const W = stage.clientWidth, H = stage.clientHeight, two = W > 860 && W > H * 1.1, m = Math.round(W * P.mg / (two ? 170 : 100)), gap = 2 * m;
    return { W, H, m, two, gap, top: 26 + SAFE.t, h: H - 26 - SAFE.t - Math.max(40 + SAFE.b, 62 + Math.min(SAFE.b, 14)), cw: two ? (W - 2 * m - gap) / 2 : W - 2 * m };
  },
  async html(c) {
    const a = c * CH + 1, z = Math.min(R.total, a + CH - 1), d = this.dims(); let h = '<i class="c0"></i>'.repeat(d.two ? 2 : 1); // hoja vacía fuera de la pantalla: en la primera columna Safari confunde el final de la hoja con la siguiente
    for (let p = a; p <= z; p++) {
      const bl = R.tr === 'no' ? await R.doc.flow(p) : await Tr.page(p); if (!bl.length) h += '<span data-p="' + p + '"></span>';
      for (const b of bl) {
        if (b.t === 'full') { let ar = 1.4; try { const v = (await R.doc.pdf.getPage(p)).getViewport({ scale: 1 }); ar = v.height / v.width; } catch (e) { /* tamaño usual */ } h += '<figure class="full" data-p="' + p + '"><canvas data-full="' + p + '" data-ar="' + ar + '"></canvas></figure>'; }
        else if (b.t === 'fig') { const s = Math.min(d.cw / b.b.w, (d.h * .8) / b.b.h, 2.2); h += '<figure data-p="' + p + '"><canvas data-fig="' + [b.p, b.b.x, b.b.y, b.b.w, b.b.h].join() + '" style="width:' + Math.round(b.b.w * s) + 'px;height:' + Math.round(b.b.h * s) + 'px"></canvas></figure>'; }
        else {
          let k = 0; const s = esP(b.s, P.bionic).replace(/\uE000/g, () => { const i = (b.im || [])[k++]; return i ? '<canvas data-fig="' + [i.p, i.x, i.y, i.w, i.h].join() + '" style="display:inline-block;vertical-align:-.15em;height:1.05em;width:' + (1.05 * i.w / i.h).toFixed(2) + 'em;border-radius:2px"></canvas>' : ''; });
          const tag = (x, c) => b.t === 'h' ? '<h2 data-p="' + p + '"' + c + '>' + x + '</h2>' : '<p data-p="' + p + '" class="' + (b.t !== 'p' ? b.t : '') + (c ? ' es' : '') + '"' + c + '>' + x + '</p>';
          if (b.es === undefined || R.tr === 'dos') h += tag(s, ''); if (b.es !== undefined && !(R.tr === 'dos' && nz(b.es) === nz(b.s))) h += tag(esP(b.es, P.bionic), ' lang="es"');
        }
      }
    }
    return h + '<span id="end"></span>';
  },
  async load(c) {
    const tk = this.tk = (this.tk || 0) + 1; await this.letra(); const h = await this.html(c); if (tk !== this.tk || !R.doc) return false;
    if (Grip.sr && !Grip.nav) endSel(); this.c = c; flow.classList.remove('anim'); flow.innerHTML = h; this.lay(); this.paint(tk);
    if ((c + 1) * CH < R.total) setTimeout(async () => { if (R.doc && tk === this.tk) for (let p = (c + 1) * CH + 1; p <= Math.min(R.total, (c + (R.tr === 'no' ? 2 : 3)) * CH); p++) { try { await (R.tr === 'no' ? R.doc.flow(p) : Tr.page(p)); } catch (e) { return; } if (tk !== this.tk || !R.doc) return; } }, 300);
    return true;
  },
  lay() {
    const d = this.d = this.dims(), s = flow.style;
    s.left = d.m - d.W + 'px'; s.top = d.top + 'px'; s.height = d.h + 'px'; s.width = (d.W - 2 * d.m) + 'px'; s.columnWidth = d.cw + 'px'; s.columnGap = d.gap + 'px';
    flow.querySelectorAll('[data-full]').forEach(c => { const w = Math.min(d.cw, (d.h - 4) / c.dataset.ar); c.style.width = Math.floor(w) + 'px'; c.style.height = Math.floor(w * c.dataset.ar) + 'px'; });
flow.style.transform = 'translateX(0)'; this.count(); this.ix = null;
  },
  async paint(tk) {
    const by = {}, dpr = Math.min(2, window.devicePixelRatio || 1);
    flow.querySelectorAll('canvas').forEach(c => { const p = c.dataset.full || c.dataset.fig.split(',')[0]; (by[p] = by[p] || []).push(c); });
    const order = Object.keys(by).sort((a, b) => Math.abs(a - R.page) - Math.abs(b - R.page));
    for (const p of order) {
      if (tk !== this.tk || !R.doc) return;
      try {
        const big = by[p].some(c => c.dataset.full), bm = await R.doc.bitmap(+p, big ? this.d.cw * dpr : 1400); if (tk !== this.tk) return;
        for (const c of by[p]) {
          if (c.dataset.full) { c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); }
          else { const [, x, y, w, h] = c.dataset.fig.split(',').map(Number), k = bm.k; c.width = Math.max(1, w * k); c.height = Math.max(1, h * k); c.getContext('2d').drawImage(bm, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height); }
        }
      } catch (e) { /* página sin imagen */ }
    }
  },
  index() { return this.ix || (this.ix = new Index(flow)); },
  /* Cuenta las hojas del tramo tal como se ven ahora: si la letra termina de cargar después, el texto ocupa más hojas */
  count() { const e = $('#end'); if (e) this.n = Math.max(1, Math.floor((e.getBoundingClientRect().left - this.x0() + 1) / this.d.W) + 1); return this.n; },
  async letra() { if (!document.fonts || !document.fonts.load) return; const f = getComputedStyle(flow).fontFamily; await Promise.race([Promise.all(['400', '600', '800', 'italic 400'].map(k => document.fonts.load(k + ' 18px ' + f, 'aé'))), wait(1500)]).catch(() => { }); },
  at0(ix, i) { const q = Grip.at(ix, i); return q ? Math.floor((q.left - this.x0() + 1) / this.d.W) : 0; },
  x0() { return flow.getBoundingClientRect().left + this.d.W; },
  colOf(rect) { this.count(); const x = rect.left - this.x0(); return clamp(Math.floor((x + 1) / this.d.W), 0, this.n - 1); },
  find(p, q) {
    if (q) { const ix = this.index(), hits = ix.all(q); let best = null, bd = 99; for (const i of hits) { const e = ix.nodes[ix.ni[i]].parentElement.closest('[data-p]'), dd = e ? Math.abs(+e.dataset.p - p + .3) : 50; if (dd < bd) { bd = dd; best = i; } } if (best !== null && bd < 4) return ix.range(best, best + q.length - 1); }
    return null;
  },
  part(t) { // una cita que empieza en este tramo y termina en el siguiente, o al revés
    if (t.length < 24) return null; const ix = this.index(), s = ix.s, a = t.slice(0, 16), z = t.slice(-16); if (s.length < 16) return null;
    for (let i = s.lastIndexOf(a); i >= 0 && i > s.length - t.length; i = i ? s.lastIndexOf(a, i - 1) : -1) if (t.startsWith(s.slice(i))) return ix.range(i, s.length - 1);
    for (let i = s.indexOf(z); i >= 0 && i + 16 < t.length; i = s.indexOf(z, i + 1)) if (t.endsWith(s.slice(0, i + 16))) return ix.range(0, i + 15); return null;
  },
  async go(t, anim) {
    const c = Math.floor((clamp(t.p, 1, R.total) - 1) / CH);
    if (c !== this.c || t.force || !flow.firstChild || this.doc !== R.doc) { this.doc = R.doc; if (!await this.load(c)) return; }
    let r = this.find(t.p, nz(t.q || '')), col = 0;
    if (r) col = this.colOf(r.getClientRects()[0] || r.getBoundingClientRect());
    else { const e = Array.from(flow.querySelectorAll('[data-p]')).find(x => +x.dataset.p >= t.p); if (e) { const cr = e.getClientRects()[0]; if (cr) col = this.colOf(cr); } }
    this.set(col, anim); HL.apply();
  },
  set(i, anim) {
    this.count(); this.col = clamp(i, 0, this.n - 1); flow.classList.toggle('anim', !!anim && P.anim); flow.style.transform = 'translateX(' + (-this.col * this.d.W) + 'px)'; clearTimeout(this.pt); this.pt = setTimeout(() => this.pos(), anim && P.anim ? 330 : 0);
  },
  pos() {
    if (!R.open || R.mode !== 'libro' || !this.d) return; const x0 = libro.getBoundingClientRect().left; let el = null;
    for (const e of flow.querySelectorAll('[data-p]')) { const rs = e.getClientRects(); if (rs.length && rs[rs.length - 1].right > x0 + 2 && rs[rs.length - 1].left > x0 - 2) { el = e; break; } }
    if (!el) return; R.page = +el.dataset.p; R.q = '';
    if (el.tagName !== 'FIGURE' && el.firstChild) {
      const ix = new Index(el); if (ix.s) { let a = 0, b = ix.s.length - 1; while (a < b) { const m = (a + b) >> 1; if (ix.range(m, m).getBoundingClientRect().left >= x0 - 1) b = m; else a = m + 1; } R.q = ix.s.slice(a, a + 48); const n = nz(el.textContent).length; if (n > 1800) R.page = Math.min(R.total, R.page + Math.floor(a / 2600)); }
    }
    touchPos();
  },
  async turn(dir) {
    if (this.busy) return; this.count(); const i = this.col + dir;
    if (i >= 0 && i < this.n) return this.set(i, true);
    let c = this.c + dir; if (c < 0) return; if (R.tr !== 'no') while (c > 0 && (c + 1) * CH < R.total && !(await R.doc.flow(c + 1)).length) c += dir; if (c * CH >= R.total) { toast('Llegaste al final del libro'); Auto.stop(); return; }
    this.busy = true; const slow = R.tr !== 'no' && setTimeout(() => busy('Traduciendo la página…'), 350); try {
      if (await this.load(c)) { this.set(dir > 0 ? 0 : this.count() - 1); if (P.anim) { const x = -this.col * this.d.W; flow.style.transform = 'translateX(' + (x + dir * this.d.W) + 'px)'; flow.getBoundingClientRect(); flow.classList.add('anim'); flow.style.transform = 'translateX(' + x + 'px)'; } HL.apply(); }
    } catch (e) { toast('No se pudo traducir: ' + e.message); this.set(this.col, true); } finally { this.busy = false; if (slow) { clearTimeout(slow); busy(null); } }
  },
  async relay() { R.quiet = Date.now(); if (R.doc) await this.go({ p: R.page, q: R.q, force: true }); }
};
/* Deslizar para pasar la hoja */
let dr = null;
libro.addEventListener('pointerdown', e => { dr = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, m: false }; clearTimeout(Pick.t); const d = dr; if (Pick.live() && !hasSel()) Pick.t = setTimeout(() => { if (dr !== d || d.m || L.busy) return; if (Pick.word(d.x, d.y)) { d.sel = true; try { libro.setPointerCapture(d.id); } catch (x) { /* puntero perdido */ } } }, 360); });
libro.addEventListener('pointermove', e => {
  if (!dr || e.pointerId !== dr.id) return; if (dr.sel) return Pick.move(e.clientX, e.clientY); if (hasSel()) return; const dx = e.clientX - dr.x; if (Math.hypot(dx, e.clientY - dr.y) > 10) clearTimeout(Pick.t);
  if (!dr.m && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - dr.y)) { dr.m = true; hideWord(); flow.classList.remove('anim'); try { libro.setPointerCapture(e.pointerId); } catch (x) { /* puntero perdido */ } }
  if (dr.m) flow.style.transform = 'translateX(' + (-L.col * L.d.W + dx) + 'px)';
});
libro.addEventListener('pointerup', e => { clearTimeout(Pick.t); if (!dr || e.pointerId !== dr.id) return; if (dr.sel) { dr = null; return Pick.end(); } const dx = e.clientX - dr.x, fast = Date.now() - dr.t < 350, m = dr.m; dr = null; if (!m) return; R.swiped = Date.now(); if (Math.abs(dx) > (fast ? 30 : L.d.W * .22)) L.turn(dx < 0 ? 1 : -1).then(() => { if (L.col * L.d.W >= 0 && !L.busy && L.c === 0 && L.col === 0) L.set(L.col, true); }); else L.set(L.col, true); });
libro.addEventListener('pointercancel', () => { clearTimeout(Pick.t); if (dr && dr.sel) { dr = null; return Pick.end(); } if (dr && dr.m) L.set(L.col, true); dr = null; });

/* ---------- Vista PDF ---------- */
const V = {
  on: new Map(), sz: [], pos0: [],
  clear() { for (const m of this.on.values()) this.drop(m); this.on.clear(); pdfEl.innerHTML = ''; this.in = null; this.doc = null; },
  drop(m) { m.dead = true; if (m.task) try { m.task.cancel(); } catch (e) { /* terminado */ } if (m.tl) try { m.tl.cancel(); } catch (e) { /* terminado */ } m.el.remove(); m.cv && (m.cv.width = m.cv.height = 0); },
  async open(p, q) {
    if (this.doc !== R.doc) { this.clear(); this.doc = R.doc; const g = await R.doc.pdf.getPage(1), v = g.getViewport({ scale: 1 }); this.sz = new Array(R.total + 1).fill(null); this.def = { w: v.width, h: v.height }; this.sz[1] = this.def; const m = await R.doc.pdf.getPage(Math.max(1, R.total >> 1)), v2 = m.getViewport({ scale: 1 }); this.def = { w: v2.width, h: v2.height }; }
    const g = await R.doc.pdf.getPage(p), v = g.getViewport({ scale: 1 }); this.sz[p] = { w: v.width, h: v.height };
    for (const m of this.on.values()) this.drop(m); this.on.clear(); this.lay(); this.to(p); this.seek(p, q);
  },
  async seek(p, q) { // baja hasta el punto exacto que se leía
    if (!q || q.length < 12) return; for (let i = 0; i < 40; i++) { const m = this.on.get(p); if (m && m.ready) break; await wait(80); }
    for (const k of [p, p + 1]) { const m = this.on.get(k); if (!m || !m.ix) continue; const h = m.ix.all(q.slice(0, 24))[0]; if (h !== undefined) { const r = m.ix.range(h, h + 8).getBoundingClientRect(); if (P.dir === 'v' && !this.moved) pdfEl.scrollTop += r.top - stage.clientHeight * .15; return; } }
  },
  size(p) { return this.sz[p] || this.def; },
  lay() {
    const W = this.W = stage.clientWidth, H = this.H = stage.clientHeight, z = P.zoom, h = P.dir === 'h'; pdfEl.classList.toggle('h', h); pdfEl.classList.toggle('z', z > 1.01);
    if (!this.in) { this.in = document.createElement('div'); this.in.className = 'in'; pdfEl.appendChild(this.in); }
    const g = 10; let at = h ? 0 : g, mx = 0; this.pos0 = new Array(R.total + 2); this.sc = new Array(R.total + 1);
    for (let p = 1; p <= R.total; p++) { const s = this.size(p), k = (h ? Math.min((W - 8) / s.w, (H - 40) / s.h) : Math.min(W - (W > 700 ? 40 : 0), 940) / s.w) * z; this.sc[p] = k; this.pos0[p] = at; const w = s.w * k; mx = Math.max(mx, h ? s.h * k : w); at += h ? Math.max(W, w + 16) : s.h * k + g; }
    this.pos0[R.total + 1] = at; this.in.style.width = (h ? at : Math.max(W, mx)) + 'px'; this.in.style.height = (h ? Math.max(H, mx + 40) : at + 40) + 'px'; this.mx = Math.max(W, mx);
    for (const [p, m] of this.on) this.place(p, m);
  },
  place(p, m) {
    const s = this.size(p), k = this.sc[p], w = s.w * k, h = s.h * k, H = P.dir === 'h', cell = H ? this.pos0[p + 1] - this.pos0[p] : 0, st = m.pg.style;
    if (H) { m.el.style.cssText = 'left:' + this.pos0[p] + 'px;width:' + cell + 'px;height:' + Math.max(this.H, h + 40) + 'px'; st.left = (cell - w) / 2 + 'px'; st.top = Math.max(4, (this.H - 32 - h) / 2) + 'px'; }
    else { st.left = Math.max(0, (this.mx - w) / 2) + 'px'; st.top = this.pos0[p] + 'px'; }
    st.width = w + 'px'; st.height = h + 'px'; m.tx.style.setProperty('--scale-factor', k);
  },
  range() { const h = P.dir === 'h', a = h ? pdfEl.scrollLeft : pdfEl.scrollTop, b = a + (h ? this.W : this.H), f = x => { let l = 1, r = R.total; while (l < r) { const m = (l + r + 1) >> 1; if (this.pos0[m] <= x) l = m; else r = m - 1; } return l; }; return [f(a), f(b - 1), f(a + (h ? this.W * .5 : this.H * .4))]; },
  to(p, fr) { this.moved = false; if (P.dir === 'h') { pdfEl.scrollLeft = this.pos0[p]; } else pdfEl.scrollTop = this.pos0[p] - 4 + (fr || 0) * this.size(p).h * this.sc[p]; if (P.zoom > 1.01 && P.dir === 'v') pdfEl.scrollLeft = (this.mx - this.W) / 2; this.view(); },
  view() {
    if (!this.in || R.mode !== 'pdf' || !R.doc) return; const [a, b, c] = this.range(), lo = Math.max(1, a - 1), hi = Math.min(R.total, b + 1);
    for (const [p, m] of this.on) if (p < lo - 1 || p > hi + 1) { this.drop(m); this.on.delete(p); }
    for (const p of [c, ...Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)]) if (!this.on.has(p)) this.mount(p);
    if (c !== R.page || !this.first) { this.first = 1; R.page = c; R.q = ''; clearTimeout(this.st); this.st = setTimeout(() => touchPos(), 250); drawPos(); }
  },
  async mount(p) {
    const m = { el: null, dead: false }; this.on.set(p, m); const pg = m.pg = document.createElement('div'); pg.className = 'pg'; pg.dataset.p = p; pg.innerHTML = '<div class="num">' + p + '</div>';
    m.tx = document.createElement('div'); m.tx.className = 'textLayer'; m.ti = document.createElement('div'); m.ti.className = 'tint'; pg.append(m.ti, m.tx);
    if (P.dir === 'h') { m.el = document.createElement('div'); m.el.className = 'cell'; m.el.appendChild(pg); } else m.el = pg;
    this.place(p, m); this.in.appendChild(m.el);
    try {
      const page = m.page = await R.doc.pdf.getPage(p); if (m.dead) return; const v = page.getViewport({ scale: 1 }), s = this.size(p);
      if (Math.abs(v.width - s.w) > 1 || Math.abs(v.height - s.h) > 1 || !this.sz[p]) { const ch = Math.abs(v.width - s.w) > 1 || Math.abs(v.height - s.h) > 1; this.sz[p] = { w: v.width, h: v.height }; if (ch) this.keep(() => this.lay()); }
      await this.draw(p, m); if (m.dead) return;
      const tc = await page.getTextContent(); if (m.dead) return; m.tl = pdfjsLib.renderTextLayer({ textContentSource: tc, container: m.tx, viewport: page.getViewport({ scale: this.sc[p] }), textDivs: [] }); await m.tl.promise; m.tl = null;
      if (m.dead) return; m.ix = new Index(m.tx); m.ready = true; HL.apply();
    } catch (e) { if (!m.dead && e && e.name !== 'RenderingCancelledException' && e.name !== 'AbortException') { m.ready = true; pg.querySelector('.num') && (pg.querySelector('.num').textContent = 'No se pudo mostrar la página ' + p); } }
  },
  async draw(p, m) {
    const k = this.sc[p], s = this.size(p), dpr = Math.min(2.5, window.devicePixelRatio || 1), o = Math.min(k * dpr, Math.sqrt(9e6 / (s.w * s.h))), vp = m.page.getViewport({ scale: o }), c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    if (m.task) try { m.task.cancel(); } catch (e) { /* terminado */ }
    const t = m.task = m.page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp }); await t.promise; if (m.dead) return; if (m.task === t) m.task = null;
    const old = m.cv; m.cv = c; m.pg.insertBefore(c, m.pg.firstChild); if (old) { old.remove(); old.width = old.height = 0; } const n = m.pg.querySelector('.num'); if (n) n.remove();
  },
  keep(f) { const p = R.page, a = this.pos0[p], off = pdfEl.scrollTop - a, k = this.sc[p]; f(); if (P.dir === 'v') pdfEl.scrollTop = this.pos0[p] + off * this.sc[p] / k; },
  zoom(z, cx, cy) {
    z = clamp(z, .6, 6); if (Math.abs(z - 1) < .06) z = 1; const o = P.zoom, x = cx === undefined ? this.W / 2 : cx, y = cy === undefined ? this.H / 2 : cy;
    if (P.dir === 'h') { const p = R.page; P.zoom = z; this.lay(); pdfEl.scrollLeft = this.pos0[p] + (z > 1 ? Math.max(0, (this.pos0[p + 1] - this.pos0[p] - this.W) / 2) : 0); pdfEl.scrollTop = z > 1 ? (pdfEl.scrollTop + y) * z / o - y : 0; }
    else { const [, , p0] = this.range(); let p = p0; const Y = pdfEl.scrollTop + y; while (p < R.total && this.pos0[p + 1] < Y) p++; while (p > 1 && this.pos0[p] > Y) p--; const fy = (Y - this.pos0[p]) / this.sc[p], lx = Math.max(0, (this.mx - this.size(p).w * this.sc[p]) / 2), fx = (pdfEl.scrollLeft + x - lx) / this.sc[p]; P.zoom = z; this.lay(); const l2 = Math.max(0, (this.mx - this.size(p).w * this.sc[p]) / 2); pdfEl.scrollTop = this.pos0[p] + fy * this.sc[p] - y; pdfEl.scrollLeft = l2 + fx * this.sc[p] - x; }
    save('prefs'); for (const [p, m] of this.on) if (m.page) this.draw(p, m).catch(() => { }); this.view();
  }
};
let sf; pdfEl.addEventListener('scroll', () => { if (!sf) sf = requestAnimationFrame(() => { sf = 0; V.view(); }); }, { passive: true });
let pin = null;
pdfEl.addEventListener('touchstart', e => { V.moved = true; if (e.touches.length === 2) { const [a, b] = e.touches; pin = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, s: 1 }; V.in.style.transformOrigin = (pdfEl.scrollLeft + pin.x) + 'px ' + (pdfEl.scrollTop + pin.y) + 'px'; } }, { passive: true });
pdfEl.addEventListener('touchmove', e => { if (pin && e.touches.length === 2) { e.preventDefault(); const [a, b] = e.touches; pin.s = clamp(Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pin.d, .4 / P.zoom, 6 / P.zoom); V.in.style.transform = 'scale(' + pin.s + ')'; } }, { passive: false });
const endPin = e => { if (pin && e.touches.length < 2) { const g = pin; pin = null; V.in.style.transform = ''; R.swiped = Date.now(); if (Math.abs(g.s - 1) > .03) V.zoom(P.zoom * g.s, g.x, g.y); } };
pdfEl.addEventListener('touchend', endPin); pdfEl.addEventListener('touchcancel', endPin);
pdfEl.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); V.zoom(P.zoom * (e.deltaY < 0 ? 1.12 : .89), e.clientX, e.clientY); } }, { passive: false });

/* ---------- Marcas de color ---------- */
const HL = {
  items: [], rg: {}, el: {}, get dom() { return document.documentElement.classList.contains('web'); }, get sup() { return this.dom || !!(window.CSS && CSS.highlights && window.Highlight); },
  /* Safari no pinta CSS.highlights: en la versión de iPhone el fondo se dibuja con cajas detrás de las letras */
  draw(name) {
    for (const e of this.el[name] || []) e.remove(); const out = this.el[name] = [], lib = R.mode === 'libro', box = new Map();
    for (const r of this.rg[name] || []) {
      if (!r.startContainer.isConnected) continue; const a = r.commonAncestorContainer, ns = []; if (a.nodeType === 3) ns.push(a); else { const w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT); w.currentNode = r.startContainer.nodeType === 3 ? r.startContainer : a; let n = w.currentNode.nodeType === 3 ? w.currentNode : w.nextNode(); for (; n; n = w.nextNode()) { if (r.intersectsNode(n)) ns.push(n); else if (ns.length) break; } }
      for (const n of ns) {
        const k = document.createRange(); k.setStart(n, n === r.startContainer ? r.startOffset : 0); k.setEnd(n, n === r.endContainer ? r.endOffset : n.length); if (k.collapsed) continue;
        const host = lib ? flow : n.parentElement.closest('.textLayer'); if (!host || !stage.contains(host)) continue; let b = box.get(host); if (!b) { const e = document.createElement('div'); e.className = 'hl h-' + name; b = { e, o: host.getBoundingClientRect(), l: null }; box.set(host, b); out.push(e); }
        for (const q of k.getClientRects()) {
          if (q.width < .5 || q.height < 2) continue; const x = q.left - b.o.left, y = q.top - b.o.top, l = b.l; if (l && Math.abs(l.y - y) < 3 && Math.abs(l.h - q.height) < 4 && x >= l.x && x - l.x - l.w < 14) { l.w = Math.max(l.w, x + q.width - l.x); l.i.style.width = lib ? l.w + 'px' : l.w / b.o.width * 100 + '%'; continue; }
          const i = document.createElement('i'); i.style.cssText = lib ? 'left:' + x + 'px;top:' + y + 'px;width:' + q.width + 'px;height:' + q.height + 'px' : 'left:' + x / b.o.width * 100 + '%;top:' + y / b.o.height * 100 + '%;width:' + q.width / b.o.width * 100 + '%;height:' + q.height / b.o.height * 100 + '%'; b.e.append(i); b.l = { x, y, w: q.width, h: q.height, i };
        }
      }
    }
    for (const [host, b] of box) if (host === flow) { if (name === 'sel') flow.append(b.e); else { const s = flow.querySelector(':scope>.h-sel'); if (s) s.before(b.e); else flow.append(b.e); } } else host.before(b.e);
    if (lib) this.sg[name] = this.sig(name);
  },
  /* Las cajas siguen a su texto: si las letras se mueven (tamaño, fuente, interlineado, una fuente que carga tarde), se vuelven a poner en su sitio */
  sig(name) { const o = flow.getBoundingClientRect(), f = q => q ? [q.left - o.left, q.top - o.top, q.width, q.height].map(v => Math.round(v * 2)).join() : ''; return (this.rg[name] || []).map(r => { if (!r.startContainer.isConnected) return ''; const q = r.getClientRects(); return q.length + ':' + f(q[0]) + ':' + f(q[q.length >> 1]) + ':' + f(q[q.length - 1]); }).join('|'); },
  fit() { if (!this.dom || !R.open || R.mode !== 'libro') return; for (const n in this.rg) if (this.rg[n].length && this.sig(n) !== this.sg[n]) { this.draw(n); if (n === 'sel') Pick.draw(); } },
  sg: {},
  set(name, ranges) { if (this.dom) { this.rg[name] = ranges; this.draw(name); } else if (this.sup) { if (ranges.length) { const h = new Highlight(...ranges); if (name === 'sel') h.priority = 9; CSS.highlights.set(name, h); } else CSS.highlights.delete(name); } },
  clear() { this.items = []; for (const c in COLORS) this.set(c, []); this.set('voz', []); this.set('palabra', []); },
  inPage(m, q, p, mp) { // en la vista PDF una frase puede seguir en la página siguiente
    const pick = (hits, hint) => hits.length < 2 || hint == null ? hits[0] : hits.reduce((a, b) => Math.abs(b / m.ix.s.length - hint) < Math.abs(a / m.ix.s.length - hint) ? b : a);
    const h = pick(m.ix.all(q.t), p === mp ? q.h : null); if (h !== undefined) return m.ix.range(h, h + q.t.length - 1);
    let lo = 0, hi = q.t.length - 1; const pre = p === mp, sub = n => pre ? q.t.slice(0, n) : q.t.slice(-n);
    while (lo < hi) { const n = (lo + hi + 1) >> 1; if (m.ix.s.includes(sub(n))) lo = n; else hi = n - 1; }
    if (lo < Math.min(12, q.t.length)) return null; const i = pre ? m.ix.s.lastIndexOf(sub(lo)) : m.ix.s.indexOf(sub(lo));
    if (pre ? i + lo < m.ix.s.length * .7 : i > m.ix.s.length * .3) return null; return m.ix.range(i, i + lo - 1);
  },
  locate(p, text, hint) { // devuelve los rangos visibles para un texto que empieza en la página p
    const t = nz(text); if (!t) return []; if (R.mode === 'libro') { const r = L.find(p, t) || L.part(t); return r ? [r] : []; }
    const out = []; for (const k of [p, p + 1]) { const m = V.on.get(k); if (!m || !m.ix) continue; const r = this.inPage(m, { t, h: hint }, k, p); if (r) { out.push(r); if (nz(r.toString()).length >= t.length) break; } } return out;
  },
  apply() {
    if (!R.doc) return; this.items = []; const by = {}; for (const c in COLORS) by[c] = [];
    for (const m of S.marks) { if (m.book !== R.book.id || !m.color) continue; if (R.mode === 'libro' ? Math.abs(m.page - R.page) > CH + 2 : ![m.page, m.page + 1].some(p => V.on.has(p))) continue; for (const r of this.locate(m.page, m.text, m.h)) { by[m.color].push(r); this.items.push({ m, r }); } }
    for (const c in by) this.set(c, by[c]); if (this.dom && this.rg.sel && this.rg.sel.length) this.draw('sel'); Voz.mark();
  },
  at(x, y) { for (const i of this.items) for (const r of i.r.getClientRects()) if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) return i.m; return null; }
};

/* ---------- Selección ---------- */
const natSel = () => { const s = getSelection(); return s && !s.isCollapsed && s.rangeCount && stage.contains(s.anchorNode); };
const hasSel = () => Grip.own ? !!Grip.sr && !Grip.sr.collapsed && stage.contains(Grip.sr.startContainer) : natSel();
const curR = () => Grip.own ? Grip.sr : getSelection().getRangeAt(0);
function cleanSel() { return (Grip.own ? Grip.text(Grip.sr) : getSelection().toString()).replace(/([a-záéíóúñü])[-\u00ad]\s*\n\s*([a-záéíóúñü])/g, '$1$2').replace(/\s+/g, ' ').trim(); }
let selT; document.addEventListener('selectionchange', () => { if (!R.open) return; Grip.keep(); clearTimeout(selT); selT = setTimeout(() => { if (Grip.h || Grip.nav || Pick.d) return; if (Grip.own && natSel()) { Grip.own = false; Grip.pre = null; HL.set('sel', []); } if (hasSel()) showSel(); else if (Grip.sr && Date.now() - barT < 900) { try { getSelection().addRange(Grip.sr); } catch (e) { hideSel(); } } else hideSel(); }, 220); });
function whole(r) { // completa las palabras cortadas en los extremos
  const o = document.createRange(), blk = n => (n.parentElement.closest('p,h2') || n.parentElement); let a = r.startContainer, i = r.startOffset, b = r.endContainer, j = r.endOffset;
  if (a.nodeType !== 3 || b.nodeType !== 3) return r; const step = (n, d) => { const w = document.createTreeWalker(blk(n), NodeFilter.SHOW_TEXT); w.currentNode = n; return d < 0 ? w.previousNode() : w.nextNode(); };
  if (WC.test(a.data[i] || '') || i === a.length) for (;;) { if (i > 0) { if (!WC.test(a.data[i - 1])) break; i--; } else { const p = step(a, -1); if (!p || p.nodeType !== 3 || !p.length || !WC.test(p.data[p.length - 1])) break; a = p; i = p.length; } }
  if (j === 0 || WC.test(b.data[j - 1] || '')) for (;;) { if (j < b.length) { if (!WC.test(b.data[j])) break; j++; } else { const p = step(b, 1); if (!p || p.nodeType !== 3 || !p.length || !WC.test(p.data[0])) break; b = p; j = 0; } }
  try { o.setStart(a, i); o.setEnd(b, j); return o; } catch (e) { return r; }
}
function snapSel() { if (Grip.own) { if (hasSel()) Grip.set(whole(Grip.sr)); return; } const s = getSelection(); if (!s.rangeCount) return; const r = s.getRangeAt(0), w = whole(r); if (w !== r && w.toString() !== r.toString()) { s.removeAllRanges(); s.addRange(w); } }
function selInfo() {
  const r = curR(), n = r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer, e = n.closest && n.closest('[data-p]'); let p = e ? +e.dataset.p : R.page, h = null;
  const root = R.mode === 'pdf' && e ? V.on.get(p) : null; if (root && root.ix) { const i = root.ix.nodes.indexOf(r.startContainer); if (i >= 0) { const k = root.ix.ni.indexOf(i); if (k >= 0) h = +(k / root.ix.s.length).toFixed(3); } }
  const q = Grip.pre; let text = cleanSel(); if (q && r.startContainer === q.n && Math.abs(r.startOffset - q.o) < 2) { text = /[-\u00ad]$/.test(q.text) && /^\p{Ll}/u.test(text) ? q.text.slice(0, -1) + text : q.text + ' ' + text; p = q.page; h = q.h; }
  return { text, page: p, h, rect: r.getBoundingClientRect() };
}
const colr = m => COLORS[m.color] || ['transparent', 'Sin color'];
const dots = (c, none) => '<div class="dots">' + (none ? '<button data-c="" class="nc' + (c ? '' : ' on') + '" aria-label="Sin color"><i></i></button>' : '') + Object.keys(COLORS).map(k => '<button data-c="' + k + '" class="' + (k === c ? 'on' : '') + '" aria-label="' + COLORS[k][1] + '"><i style="background:' + COLORS[k][0] + '"></i></button>').join('') + '</div>';
let barT = 0; $('#selbar').addEventListener('pointerdown', () => { barT = Date.now(); });
function showSel(open) {
  Grip.trim(); const i = selInfo(), b = $('#selbar'); if (!i.text) return; if (!$('#word').hidden) hideWord(); const one = i.text.split(' ').length <= 2;
  if (!Grip.own) Grip.sr = curR().cloneRange(); const vis = !b.hidden, op = open === true || (vis && !b.classList.contains('min')); if (vis && b.dataset.k === i.text && open === undefined) return Grip.place(); b.dataset.k = i.text;
  b.innerHTML = '<div class="stab"><button data-a="copy">' + ic('copy') + '<span>Copiar</span></button><i class="gp"></i><button class="ar" data-x aria-label="Mostrar u ocultar opciones">' + ic('chev') + '</button><button data-a="sec">' + ic('folder') + '<span>Sección</span></button></div><div class="sb">' + dots(P.color) + '<div class="acts">' + (one ? '<button data-a="def">' + ic('dict') + 'Significado</button>' : '') + (R.doc.lang !== 'es' && !selEs() ? '<button data-a="tr">' + ic('lang') + 'Traducir</button>' : '') + '<button data-a="note">' + ic('notes') + 'Nota</button><button data-a="voz">' + ic('voice') + 'Leer</button><button data-a="ia">' + ic('ia') + 'Preguntar a la IA</button></div></div>';
  b.querySelector('.gp').replaceWith(Grip.el); b.hidden = false; b.classList.toggle('min', !op); Grip.place();
  b.onclick = e => {
    const t = e.target.closest('button'); if (!hasSel() && Grip.sr) { const s = getSelection(); s.removeAllRanges(); try { s.addRange(Grip.sr); } catch (x) { /* ya no está en pantalla */ } }
    if (!t || 'x' in t.dataset) { if (t || b.classList.contains('min')) { b.classList.toggle('min'); Grip.place(); } return; } if (hasSel()) snapSel(); const x = hasSel() ? selInfo() : i;
    if (t.dataset.c) { P.color = t.dataset.c; save('prefs'); addMark(x, t.dataset.c); }
    else if (t.dataset.a === 'sec') { endSel(); return saveSec(x); }
    else if (t.dataset.a === 'ia') { endSel(); return askAI(x.text, x.page); }
    else if (t.dataset.a === 'tr') { endSel(); return trText(x.text, x); }
    else if (t.dataset.a === 'note') { const m = addMark(x, P.color); editMark(m); } else if (t.dataset.a === 'copy') { copyText(x.text); }
    else if (t.dataset.a === 'def') { const r = x.rect; const lg = selEs() ? 'es' : R.doc.lang; endSel(); showWord(x.text, x.page, r, null, lg); return; } else if (t.dataset.a === 'voz') { endSel(); Voz.start(x.page, x.text); return; }
    endSel();
  };
}
const selEs = () => { const n = hasSel() && curR().startContainer, e = n && (n.nodeType === 3 ? n.parentElement : n); return !!(e && e.closest('.es,[lang=es]:not(html)')); };
function sentenceAt(r) { // frase completa alrededor de la palabra tocada
  const el = r.startContainer.parentElement.closest(R.mode === 'libro' ? 'p,h2' : '.textLayer'); let t = '', at = 0; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n, pv; (n = w.nextNode()); pv = n) { if (R.mode === 'pdf' && pv && pv.parentElement !== n.parentElement) t = /[a-zà-ÿ]-$/.test(t) ? t.slice(0, -1) : t + ' '; if (n === r.startContainer) at = t.length + r.startOffset; t += n.data; }
  let a = at, b = at; while (a > 0 && !/[.!?…]\s/.test(t.slice(a - 2, a)) && at - a < 600) a--; while (b < t.length && !/[.!?…]/.test(t[b]) && b - at < 600) b++; return t.slice(a, b + 1).replace(/\uE000/g, '').replace(/\s+/g, ' ').trim();
}
function hideSel() { $('#selbar').hidden = true; Grip.hide(); }
function endSel() { Grip.sr = null; if (Grip.own) { Grip.own = false; HL.set('sel', []); } getSelection().removeAllRanges(); hideSel(); }
function copyText(t) { if (A) fire('copy', { text: t }); else if (navigator.clipboard) navigator.clipboard.writeText(t).catch(() => { }); toast('Texto copiado'); }
function addMark(x, color) {
  const same = S.marks.find(m => m.book === R.book.id && m.text === x.text && m.page === x.page); if (same) { same.color = color; save('marks'); HL.apply(); return same; }
  const m = { id: uid(), book: R.book.id, title: R.book.title, author: R.book.author, page: x.page, text: x.text, color, h: x.h, ts: Date.now(), note: '' };
  S.marks.unshift(m); save('marks'); HL.apply(); toast('Guardado en tus textos', 'Deshacer', () => { S.marks = S.marks.filter(k => k !== m); save('marks'); HL.apply(); }); return m;
}
/* Secciones: carpetas con nombre para juntar textos de varios libros */
const inSec = (m, id) => (m.sec || []).includes(id);
function newSec(n) { n = String(n || '').trim().replace(/\s+/g, ' ').slice(0, 60); if (!n) return null; let s = S.secs.find(x => plain(x.name) === plain(n)); if (!s) { s = { id: uid(), name: n, ts: Date.now() }; S.secs.push(s); S.secs.sort((a, b) => plain(a.name).localeCompare(plain(b.name), 'es')); save('secs'); } return s; }
function togSec(ms, id, on) { const v = on !== undefined ? on : !ms.every(m => inSec(m, id)); for (const m of ms) { m.sec = (m.sec || []).filter(x => x !== id); if (v) m.sec.push(id); } save('marks'); return v; }
/* Guardar la cita elegida directamente en una sección; el color es opcional */
function saveSec(x) {
  const old = S.marks.find(m => m.book === R.book.id && m.text === x.text && m.page === x.page); let c = old ? old.color : P.scol || '';
  const el = Sheet.open('<h3>Guardar en una sección</h3><p class="dim cite">' + esc(x.text) + '</p><span class="lb">Color, si quieres</span>' + dots(c, 1) + '<span class="lb">' + (S.secs.length ? 'Toca la sección donde va' : 'Crea tu primera sección') + '</span><div class="menu" id="ss-l">' + S.secs.map(s => { const n = S.marks.filter(m => inSec(m, s.id)).length; return '<button data-s="' + s.id + '">' + ic('folder') + '<span>' + esc(s.name) + '</span><small class="dim">' + (old && inSec(old, s.id) ? 'Ya está aquí' : n || '') + '</small></button>'; }).join('') + '</div><div style="display:flex;gap:10px;margin-top:14px"><input class="fld" id="ss-n" placeholder="Nueva sección, por ejemplo: El ego" maxlength="60" autocomplete="off"><button class="btn gold" data-add>Crear</button></div>');
  const put = s => {
    if (!s) return $('#ss-n').focus(); const b4 = old && { color: old.color, sec: (old.sec || []).slice() }; Sheet.close(); $('#toast').hidden = true; if (P.scol !== c) { P.scol = c; save('prefs'); }
    const m = addMark(x, c); togSec([m], s.id, true); toast('Guardado en «' + s.name + '»', 'Deshacer', () => { if (b4) Object.assign(m, b4); else S.marks = S.marks.filter(k => k !== m); save('marks'); HL.apply(); });
  };
  $('#ss-n').onkeydown = e => { if (e.key === 'Enter') put(newSec(e.target.value)); };
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c !== undefined) { c = b.dataset.c; el.querySelectorAll('.dots button').forEach(k => k.classList.toggle('on', k === b)); } else if (b.dataset.s) put(S.secs.find(s => s.id === b.dataset.s)); else if ('add' in b.dataset) put(newSec($('#ss-n').value)); };
}
/* Palabras del texto guardado: al tocar una sale su significado ahí mismo */
const wordsIn = t => esc(t).replace(/&[a-z#0-9]+;|[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/giu, x => x[0] === '&' ? x : '<span data-w>' + x + '</span>');
async function markWord(el, m, w, lang) {
  const box = el.querySelector('#mk-w'), key = w.toLowerCase(), tk = box.tk = uid(); let res = null, tw = ''; const saved = () => S.words.find(x => x.w === key && x.lang === lang);
  const draw = () => {
    const d = res && res.defs; let h = '<div class="w"><b>' + esc(w) + '</b><button class="ibtn" data-k="say" aria-label="Escuchar">' + ic('voice') + '</button><button class="ibtn" data-k="x" aria-label="Cerrar significado">' + ic('close') + '</button></div><div class="df">' + (tw ? '<p class="tw">' + esc(tw) + '</p>' : '');
    if (!res) h += '<p class="d dim">Buscando el significado…</p>'; else if (!d.length) h += tw ? '' : '<p class="d dim">' + (res.offline ? 'Necesitas internet para buscar esta palabra por primera vez.' : 'No encontré esta palabra en el diccionario. Prueba con la IA' + (lang === 'es' ? ' o la RAE.' : '.')) + '</p>';
    else { if (res.base) h += '<p class="s">De <b>' + esc(res.base) + '</b></p>'; let k = ''; for (const x of d) { if (x.k && x.k !== k) { k = x.k; h += '<p class="k">' + esc(k) + '</p>'; } h += '<p class="d">' + esc(x.t) + '</p>' + (x.syn ? '<p class="s">Sinónimos: ' + esc(x.syn) + '</p>' : ''); } }
    box.innerHTML = h + '</div><div class="acts"><button data-k="save" class="' + (saved() ? 'on' : '') + '">' + ic('saved') + (saved() ? 'Palabra guardada' : 'Guardar palabra') + '</button>' + (lang === 'es' ? '<button data-k="rae">' + ic('dict') + 'RAE</button>' : '') + '<button data-k="ia">' + ic('ia') + 'Preguntar a la IA</button></div>'; box.hidden = false;
  };
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.k; if (a === 'x') { box.tk = 0; box.hidden = true; el.querySelectorAll('[data-w].on').forEach(x => x.classList.remove('on')); } else if (a === 'say') Voz.once(w, lang); else if (a === 'rae') fire('url', { url: 'https://dle.rae.es/' + encodeURIComponent(key) }); else if (a === 'ia') { Sheet.close(); askAI(w, m.page, m.text, m); }
    else if (a === 'save') { const s = saved(); if (s) S.words = S.words.filter(x => x !== s); else S.words.unshift({ id: uid(), w: key, lang, book: m.book, title: m.title, author: m.author, page: m.page, ts: Date.now(), def: [tw].concat(res ? res.defs.slice(0, 3).map(x => x.t) : []).filter(Boolean).join('\n'), base: res ? res.base || '' : '' }); save('words'); draw(); }
  };
  draw(); if (lang !== 'es' && typeof Tr !== 'undefined' && Tr.can(lang)) Tr.have(lang).then(async ok => { if (!ok || box.tk !== tk) return; try { const t = await Tr.text(key, lang); if (box.tk === tk && t) { tw = t.replace(/[.]$/, ''); draw(); } } catch (e) { /* queda el diccionario */ } });
  res = await meaning(w, lang); if (box.tk === tk && box.isConnected) draw();
}
function editMark(m, wd) {
  const lg = R.open && R.doc && R.book.id === m.book ? R.doc.lang : m.lang || guessLang(m.text);
  const el = Sheet.open('<h3>Texto guardado</h3><p class="dim mkt" lang="' + lg + '">' + wordsIn(m.text) + '</p><p class="hint">Toca una palabra para ver su significado</p><div id="mk-w" class="mkw" hidden></div><button class="btn wide" data-ia>' + ic('ia') + 'Significado de todo el texto con IA</button><span class="lb">Color</span>' + dots(m.color, 1) + (m.es ? '<p class="trone">' + esc(m.es) + '</p>' : '') + '<span class="lb">Secciones</span><div class="fonts" id="mk-s"></div><label class="lb" for="mk-n">Tu nota</label><textarea class="fld" id="mk-n" rows="3" placeholder="Escribe lo que quieras recordar">' + esc(m.note) + '</textarea><div class="row2"><button class="btn" data-d>' + ic('trash') + 'Eliminar</button><button class="btn gold" data-ok>Listo</button></div>', '', () => { const t = $('#mk-n'); if (t && S.marks.includes(m)) { m.note = t.value.trim(); save('marks'); } if (R.open) HL.apply(); else render(); });
  const see = s => { el.querySelectorAll('[data-w].on').forEach(x => x.classList.remove('on')); if (s) s.classList.add('on'); };
  el.querySelector('.mkt').onclick = e => { const s = e.target.closest('[data-w]'); if (!s) return; see(s); markWord(el, m, s.textContent, lg); };
  el.querySelector('[data-ia]').onclick = () => { Sheet.close(); askAI(m.text, m.page, '', m); };
  if (wd) { const q = wd.w.toLowerCase(), s = Array.from(el.querySelectorAll('.mkt [data-w]')).filter(x => x.textContent.toLowerCase() === q); if (s.length) see(s[0]); markWord(el, m, wd.w, wd.l || lg); if (s.length) { const t = el.querySelector('.mkt'); t.scrollTop = s[0].offsetTop - t.offsetTop - 40; } }
  el.querySelector('.dots').onclick = e => { const b = e.target.closest('button'); if (!b) return; m.color = b.dataset.c; save('marks'); el.querySelectorAll('.dots button').forEach(x => x.classList.toggle('on', x === b)); if (R.open) HL.apply(); };
  const ds = () => { $('#mk-s').innerHTML = S.secs.map(s => '<button data-s="' + s.id + '" class="' + (inSec(m, s.id) ? 'on' : '') + '">' + esc(s.name) + '</button>').join('') + '<button data-new>+ Nueva</button>'; }; ds();
  $('#mk-s').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) { togSec([m], b.dataset.s); return ds(); } b.outerHTML = '<input class="fld" id="mk-x" style="width:190px;min-height:44px;padding:8px 12px" placeholder="Nombre, por ejemplo: El ego">'; const i = $('#mk-x'); i.focus(); let done = 0; const f = () => { if (done) return; done = 1; const s = newSec(i.value); if (s && !inSec(m, s.id)) togSec([m], s.id); ds(); }; i.onkeydown = k => { if (k.key === 'Enter') f(); }; i.onblur = f; };
  el.querySelector('[data-ok]').onclick = () => Sheet.close(); el.querySelector('[data-d]').onclick = () => { S.marks = S.marks.filter(x => x !== m); save('marks'); Sheet.close(); toast('Texto eliminado', 'Deshacer', () => { S.marks.unshift(m); S.marks.sort((a, b) => b.ts - a.ts); save('marks'); R.open ? HL.apply() : render(); }); };
}

/* ---------- Tocar la página ---------- */
stage.addEventListener('click', e => {
  if (e.target.closest('#ruler,#busy') || !R.doc || Date.now() - (R.swiped || 0) < 350) return;
  if (hasSel()) return endSel(); if (!$('#word').hidden) return hideWord(); if (reader.classList.contains('ui')) return setUI(false);
  const m = HL.at(e.clientX, e.clientY); if (m) { const w = wordAt(e.clientX, e.clientY); return editMark(m, w); }
  if (P.tapword) { const w = wordAt(e.clientX, e.clientY); if (w) return showWord(w.w, w.p, w.rect, w.range, w.l); } setUI(true);
});
$('#pill').onclick = () => { hideWord(); setUI(!reader.classList.contains('ui')); };
function setUI(on) { reader.classList.toggle('ui', on); if (on) drawPos(); }
const WC = /[\p{L}\p{M}'’]/u;
function wordAt(x, y) {
  const o = Pick.live() && Pick.hit(x, y), r = Pick.live() ? o && o.ix.range(o.i, o.i) : document.caretRangeFromPoint(x, y); if (!r || r.startContainer.nodeType !== 3 || !stage.contains(r.startContainer)) return null;
  const el = r.startContainer.parentElement.closest(R.mode === 'libro' ? 'p,h2' : '.textLayer span'); if (!el) return null;
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), ns = []; let t = '', at = -1; for (let n; (n = tw.nextNode());) { if (n === r.startContainer) at = t.length + r.startOffset; ns.push([n, t.length]); t += n.data; }
  if (at < 0) return null; if (!WC.test(t[at] || ' ')) at--; if (!WC.test(t[at] || ' ')) return null; let a = at, b = at; while (a > 0 && WC.test(t[a - 1])) a--; while (b < t.length - 1 && WC.test(t[b + 1])) b++;
  const pt = o => { for (let i = ns.length - 1; i >= 0; i--) if (o >= ns[i][1]) return [ns[i][0], o - ns[i][1]]; return [ns[0][0], 0]; }, q = document.createRange(); q.setStart(...pt(a)); const z = pt(b); q.setEnd(z[0], z[1] + 1);
  const hit = Array.from(q.getClientRects()).find(k => x >= k.left - 5 && x <= k.right + 5 && y >= k.top - 5 && y <= k.bottom + 5); if (!hit) return null;
  let w = t.slice(a, b + 1).replace(/^['’]+|['’]+$/g, ''); const pe = el.closest('[data-p]');
  if (R.mode === 'pdf') { const sib = d => { let s = el; do s = d > 0 ? s.nextElementSibling : s.previousElementSibling; while (s && !(s.textContent || '').trim()); return s ? s.textContent : ''; }; if (/^[-\u00ad]\s*$/.test(t.slice(b + 1))) { const m = /^\s*([\p{Ll}\p{M}]+)/u.exec(sib(1)); if (m) w += m[1]; } else if (!t.slice(0, a).trim()) { const m = /(\p{L}+)[-\u00ad]\s*$/u.exec(sib(-1)); if (m && /^\p{Ll}/u.test(w)) w = m[1] + w; } }
  const lg = el.closest('[lang]'); return w && /\p{L}/u.test(w) ? { w, l: R.mode === 'libro' && lg ? lg.lang : R.doc.lang, p: pe ? +pe.dataset.p : R.page, rect: hit, range: q } : null;
}
async function showWord(w, page, rect, range, lg) {
  hideSel(); const el = $('#word'), lang = lg || R.doc.lang, tk = R.wt = uid(); if (range) HL.set('palabra', [range]);
  let key = w.toLowerCase(), saved = () => S.words.find(x => x.w === key && x.lang === lang), res = null, tw = '', d0 = R.doc;
  const draw = () => {
    const d = res && res.defs; let h = '<div class="w"><b>' + esc(w) + '</b><button class="ibtn" data-a="say" aria-label="Escuchar">' + ic('voice') + '</button><button class="ibtn" data-a="x" aria-label="Cerrar">' + ic('close') + '</button></div><div class="df">';
    if (tw) h += '<p class="tw">' + esc(tw) + '</p>';
    if (!res) h += '<p class="d dim">Buscando el significado…</p>';
    else if (!d.length && tw) h += '';
    else if (!d.length) h += '<p class="d dim">' + (res.offline ? 'Necesitas internet para buscar esta palabra por primera vez. Si la guardas, su significado se completará cuando vuelvas a tener conexión.' : 'No encontré esta palabra en el diccionario. Prueba buscándola en la RAE.') + '</p>';
    else { if (res.base) h += '<p class="s">De <b>' + esc(res.base) + '</b></p>'; let k = ''; for (const x of d) { if (x.k && x.k !== k) { k = x.k; h += '<p class="k">' + esc(k) + '</p>'; } h += '<p class="d">' + esc(x.t) + '</p>' + (x.syn ? '<p class="s">Sinónimos: ' + esc(x.syn) + '</p>' : ''); } }
    h += '</div><div class="acts"><button data-a="save" class="' + (saved() ? 'on' : '') + '">' + ic('saved') + (saved() ? 'Palabra guardada' : 'Guardar palabra') + '</button><button data-a="mark">' + ic('notes') + 'Marcar</button><button data-a="here">' + ic('play') + 'Leer desde aquí</button>' + (lang === 'es' ? '<button data-a="rae">' + ic('dict') + 'RAE</button>' : '<button data-a="frase">' + ic('lang') + 'Traducir la frase</button>') + '<button data-a="ia">' + ic('ia') + 'Preguntar a la IA</button></div>'; el.innerHTML = h;
    el.hidden = false; const H = stage.clientHeight, hh = el.offsetHeight, below = rect.bottom + 14 + hh < H - 8; if (below) { el.style.top = rect.bottom + 14 + 'px'; el.style.bottom = 'auto'; } else if (rect.top - 14 - hh > 8) { el.style.top = 'auto'; el.style.bottom = H - rect.top + 14 + 'px'; } else { el.style.top = rect.top > H / 2 ? '10px' : 'auto'; el.style.bottom = rect.top > H / 2 ? 'auto' : '10px'; }
  };
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
    if (a === 'frase') { const f = range ? sentenceAt(range) : w; hideWord(); return trText(f, { text: f, page, h: null }); }
    if (a === 'ia') { const f = range ? sentenceAt(range) : ''; hideWord(); return askAI(w, page, f); }
    if (a === 'x') hideWord(); else if (a === 'say') Voz.once(w, lang); else if (a === 'rae') fire('url', { url: 'https://dle.rae.es/' + encodeURIComponent(key) });
    else if (a === 'here') { let from = null; if (range && R.mode === 'libro') { const n = range.startContainer.parentElement.closest('[data-p]'), ix = new Index(n), k = ix.ni.findIndex((v, i) => ix.nodes[v] === range.startContainer && ix.of[i] >= range.startOffset); from = ix.s.slice(k, k + 40); } hideWord(); Voz.start(page, from || w, true); }
    else if (a === 'mark') { const r = range; hideWord(); if (r && Pick.live()) { Grip.set(r); showSel(true); } else if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); showSel(true); } }
    else if (a === 'save') { const s = saved(); if (s) { S.words = S.words.filter(x => x !== s); } else { S.words.unshift({ id: uid(), w: key, lang, book: R.book.id, title: R.book.title, author: R.book.author, page, ts: Date.now(), def: [tw].concat(res ? res.defs.slice(0, 3).map(x => x.t) : []).filter(Boolean).join('\n'), base: res ? res.base || '' : '' }); } save('words'); draw(); }
  };
  draw(); if (lang !== 'es' && Tr.can(lang)) Tr.have(lang).then(async ok => { if (!ok || R.wt !== tk) return; try { const t = await Tr.text(key, lang); if (R.wt === tk && R.doc === d0 && t) { tw = t.replace(/[.]$/, ''); draw(); } } catch (e) { /* queda el diccionario */ } });
  res = await meaning(w, lang); if (R.wt === tk && !el.hidden) draw(); const s = saved(); if (s && !s.def && res.defs.length) { s.def = res.defs.slice(0, 3).map(x => x.t).join('\n'); save('words'); }
}
function hideWord() { $('#word').hidden = true; R.wt = 0; HL.set('palabra', []); }

/* ---------- Voz ---------- */
const Voz = {
  on: false, pause: false, p: 1, i: 0, s: [],
  async start(p, text, exact) {
    if (WEB) fire('unlock');
    if (!R.doc.hasText || (R.doc.scan && !R.doc.ocr && !R.doc.hasText)) return toast('Este libro es un escaneo sin texto, no se puede leer en voz alta');
    Auto.stop(); this.stop(); this.on = true; this.pause = false; this.p = p; this.s = await spoken(p); this.i = 0;
    const t = nz(text || ''); if (t) { const k = nz(this.s.join('')).indexOf(t.slice(0, 40)); if (k >= 0) { let a = 0; for (let j = 0; j < this.s.length; j++) { const n = nz(this.s[j]).length; if (a + n > k) { this.i = j; break; } a += n; } } }
    setUI(false); this.draw(); this.say();
  },
  async scanText(p) { const o = R.doc.ocr; const l = (await R.doc.lines(p)).L.map(x => x.s).reduce((a, b) => a ? joinTxt(a, b) : b, ''); return l ? (l.match(/[^.!?]{1,300}[.!?]*\s*/g) || []).map(x => x.trim()).filter(Boolean) : []; },
  async say() {
    if (!this.on || this.pause) return; const tk = this.k = uid(); let g = 0;
    while (this.i >= this.s.length) { if (this.p >= R.total || g++ > 30) { this.stop(); return toast('Fin de la lectura'); } this.p++; this.s = await spoken(this.p); this.i = 0; if (tk !== this.k) return; }
    const t = this.s[this.i]; fire('speak', { text: t, lang: spLang(), rate: P.rate, voice: P.voice, id: tk }); await this.show(); 
  },
  async show() {
    if (!this.on) return; const t = this.s[this.i]; if (!t) return;
    if (R.mode === 'libro') { if (Math.floor((this.p - 1) / CH) !== L.c) await L.go({ p: this.p, q: t }); const r = L.find(this.p, nz(t)); if (r) { const c = L.colOf(r.getClientRects()[0]); if (c !== L.col) L.set(c, true); } this.mark(); }
    else { if (!V.on.has(this.p) || !V.on.get(this.p).ready) { if (!V.on.has(this.p)) V.to(this.p); for (let i = 0; i < 40 && !(V.on.get(this.p) || {}).ready; i++) await wait(100); } if (!this.on) return; this.mark(); const r = this.rg && this.rg[0]; if (r && P.dir === 'v') { const b = r.getBoundingClientRect(), H = stage.clientHeight; if (b.top < H * .1 || b.bottom > H * .72) pdfEl.scrollBy({ top: b.top - H * .25, behavior: P.anim ? 'smooth' : 'auto' }); } else if (r) { const pg = r.startContainer.parentElement.closest('[data-p]'); if (pg && +pg.dataset.p !== R.page) V.to(+pg.dataset.p); } }
  },
  mark() { if (!this.on) { HL.set('voz', []); return; } this.rg = HL.locate(this.p, this.s[this.i] || ''); HL.set('voz', this.rg); },
  step(d) { this.i = Math.max(0, this.i + d); fire('hush'); if (this.pause) { this.show(); } else this.say(); },
  toggle() { this.pause = !this.pause; if (this.pause) { this.k = ''; fire('hush'); } else this.say(); this.draw(); },
  stop() { if (!this.on) return; this.on = false; this.k = ''; fire('hush'); HL.set('voz', []); $('#player').hidden = true; },
  once(w, lang) { if (this.on && !this.pause) this.toggle(); fire('speak', { text: w, lang, rate: .9, voice: lang === 'es' ? P.voice : '', id: 'w' }); },
  draw() {
    const e = $('#player'); e.hidden = false; e.innerHTML = '<button class="ibtn" data-a="-1" aria-label="Frase anterior">' + ic('back') + '</button><button class="ibtn go" data-a="t" aria-label="' + (this.pause ? 'Continuar' : 'Pausar') + '">' + ic(this.pause ? 'play' : 'pause') + '</button><button class="ibtn" data-a="1" aria-label="Frase siguiente">' + ic('next') + '</button><button class="sp" data-a="r" aria-label="Velocidad">' + String(P.rate).replace('.', ',') + 'x</button><button class="ibtn" data-a="v" aria-label="Elegir voz">' + ic('voice') + '</button><button class="ibtn" data-a="x" aria-label="Detener">' + ic('close') + '</button>';
    e.onclick = async ev => { const b = ev.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 't') this.toggle(); else if (a === 'x') this.stop(); else if (a === 'v') pickVoice(); else if (a === 'r') { const r = [.8, 1, 1.2, 1.4, 1.6, 2]; P.rate = r[(r.indexOf(P.rate) + 1) % r.length]; save('prefs'); this.draw(); if (!this.pause) { fire('hush'); this.say(); } } else this.step(+a); };
  }
};
Native.on('tts', d => { if (!Voz.on || Voz.pause || d.id !== Voz.k) return; if (d.type === 'done') { Voz.i++; Voz.say(); } else if (d.type === 'error') { Voz.stop(); toast(d.msg || 'Tu equipo no tiene una voz instalada para este idioma'); } });
async function pickVoice() {
  let v = []; try { v = await Native.call('voices', { lang: R.doc ? spLang() : 'es' }); } catch (e) { /* sin voces */ }
  const el = Sheet.open('<h3>Voz de lectura</h3>' + (v.length ? '<div class="menu">' + [{ id: '', name: 'Voz predeterminada' }].concat(v).map(x => '<button data-v="' + esc(x.id) + '">' + ic('voice') + '<span>' + esc(x.name) + '</span>' + (x.id === P.voice ? '<span style="margin-left:auto;color:var(--gold)">Elegida</span>' : '') + '</button>').join('') + '</div>' : '<p class="dim">No encontré más voces. Puedes instalar otras en Ajustes del equipo, en la sección de texto a voz.</p>'));
  el.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; P.voice = b.dataset.v; save('prefs'); Sheet.close(); if (Voz.on && !Voz.pause) { fire('hush'); Voz.say(); } };
}

/* ---------- Avance automático ---------- */
const Auto = {
  on: false,
  start() { Voz.stop(); this.on = true; this.pause = false; setUI(false); this.draw(); this.t = performance.now(); this.acc = 0; this.w = 0; const f = t => { if (!this.on) return; const dt = Math.min(100, t - this.t); this.t = t; if (!this.pause && Sheet && $('#sheet').hidden && $('#word').hidden && !hasSel()) { if (R.mode === 'pdf' && P.dir === 'v') { this.acc += dt / 1000 * (6 + P.speed * 1.3); const n = Math.floor(this.acc); if (n) { pdfEl.scrollTop += n; this.acc -= n; } } else { this.w += dt; if (this.w > this.every()) { this.w = 0; if (R.mode === 'libro') L.turn(1); else if (R.page < R.total) V.to(R.page + 1); } } } requestAnimationFrame(f); }; requestAnimationFrame(f); },
  every() { return clamp(75 - P.speed * .7, 5, 75) * 1000; },
  stop() { if (!this.on) return; this.on = false; $('#player').hidden = true; },
  draw() {
    const e = $('#player'); e.hidden = false; const lab = R.mode === 'pdf' && P.dir === 'v' ? 'Vel. ' + Math.round(P.speed / 10) : Math.round(this.every() / 1000) + ' s';
    e.innerHTML = '<button class="ibtn" data-a="-" aria-label="Más lento">−</button><button class="ibtn go" data-a="t" aria-label="Pausar o seguir">' + ic(this.pause ? 'play' : 'pause') + '</button><button class="ibtn" data-a="+" aria-label="Más rápido">+</button><span class="sp" style="display:grid;place-items:center">' + lab + '</span><button class="ibtn" data-a="x" aria-label="Detener">' + ic('close') + '</button>';
    e.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'x') return this.stop(); if (a === 't') this.pause = !this.pause; else { P.speed = clamp(P.speed + (a === '+' ? 10 : -10), 0, 100); save('prefs'); } this.draw(); };
  }
};

/* ---------- Lectura rápida palabra por palabra ---------- */
const Rs = { on: false };
async function openRsvp() {
  if (!R.doc.hasText) return toast('Este libro es un escaneo sin texto'); Voz.stop(); Auto.stop(); setUI(false);
  Object.assign(Rs, { on: true, run: false, p: R.page, w: [], i: 0 }); const get = async p => (await spoken(p)).join(' ').split(/\s+/).filter(Boolean);
  Rs.w = await get(Rs.p); if (R.q) { const k = nz(Rs.w.join('')).indexOf(R.q.slice(0, 24)); let a = 0; if (k > 0) for (let j = 0; j < Rs.w.length; j++) { if (a >= k) { Rs.i = j; break; } a += nz(Rs.w[j]).length; } }
  const el = $('#rsvp'); el.hidden = false;
  const draw = () => { const w = Rs.w[Rs.i] || '', k = w.length < 2 ? 0 : w.length < 6 ? 1 : w.length < 10 ? 2 : 3; el.querySelector('.wd').innerHTML = '<span>' + esc(w.slice(0, k)) + '</span><em>' + esc(w[k] || '') + '</em><span>' + esc(w.slice(k + 1)) + '</span>'; el.querySelector('.ctx').textContent = Rs.run ? '' : Rs.w.slice(Math.max(0, Rs.i - 14), Rs.i + 18).join(' '); el.querySelector('.wpm').textContent = P.wpm + ' palabras/min'; el.querySelector('.pp').textContent = 'Página ' + Rs.p; };
  el.innerHTML = '<button class="ibtn" data-a="x" style="position:absolute;top:14px;right:14px" aria-label="Cerrar">' + ic('close') + '</button><p class="pp dim" style="margin-bottom:26px;font-weight:700"></p><div class="wd"></div><p class="ctx"></p><div class="ctl"><button class="ibtn line" data-a="b" aria-label="Retroceder">' + ic('back') + '</button><button class="ibtn line" data-a="t" style="width:68px;height:68px;background:var(--gold);color:var(--goldink)" aria-label="Empezar o pausar">' + ic('play') + '</button><button class="ibtn line" data-a="f" aria-label="Adelantar">' + ic('next') + '</button></div><div class="ctl" style="margin-top:22px"><button class="step" data-a="-">−</button><span class="wpm" style="min-width:150px;text-align:center"></span><button class="step" data-a="+">+</button></div>';
  const loop = async () => {
    if (!Rs.on || !Rs.run) return; if (Rs.i >= Rs.w.length) { if (Rs.p >= R.total) { Rs.run = false; return draw(); } Rs.p++; Rs.w = await get(Rs.p); Rs.i = 0; if (!Rs.w.length) return loop(); } draw(); const w = Rs.w[Rs.i++] || ''; let d = 60000 / P.wpm; if (/[.!?…]$/.test(w)) d *= 2.1; else if (/[,;:]$/.test(w)) d *= 1.5; if (w.length > 9) d *= 1.25; Rs.t = setTimeout(loop, d);
  };
  el.onclick = e => { const b = e.target.closest('button'), a = b ? b.dataset.a : 't'; if (a === 'x') return closeRsvp(true); clearTimeout(Rs.t); if (a === 't') Rs.run = !Rs.run; else if (a === 'b') Rs.i = Math.max(0, Rs.i - 12); else if (a === 'f') Rs.i = Math.min(Rs.w.length - 1, Rs.i + 12); else P.wpm = clamp(P.wpm + (a === '+' ? 20 : -20), 100, 700); save('prefs'); el.querySelector('[data-a=t]').innerHTML = ic(Rs.run ? 'pause' : 'play'); Rs.run ? loop() : draw(); }; draw();
}
function closeRsvp(go) { if (!Rs.on) return false; Rs.on = Rs.run = false; clearTimeout(Rs.t); $('#rsvp').hidden = true; if (go && R.doc) goTo(Rs.p, nz(Rs.w.slice(Rs.i, Rs.i + 8).join(''))); return true; }

/* ---------- Pantallazo ---------- */
async function snap() {
  hideWord(); endSel(); const ui = reader.classList.contains('ui'); reader.classList.add('taking'); await frame(); await frame(); await wait(160); const id = uid(), r = stage.getBoundingClientRect();
  try { await Native.call('shot', { id, x: r.left, y: r.top, w: r.width, h: r.height, vw: window.innerWidth }); S.shots.unshift({ id, book: R.book.id, title: R.book.title, author: R.book.author, page: R.page, ts: Date.now() }); save('shots'); const f = $('#flash'); f.hidden = false; f.style.animation = 'none'; f.offsetHeight; f.style.animation = ''; setTimeout(() => f.hidden = true, 380); toast('Pantallazo guardado', 'Ver', () => lightbox(id)); } catch (e) { toast('No se pudo guardar el pantallazo'); }
  reader.classList.remove('taking'); setUI(ui);
}

/* ---------- Barras ---------- */
async function goTo(p, q) { R.quiet = 0; R.page = clamp(p, 1, R.total); R.q = q || ''; if (R.mode === 'libro') await L.go({ p: R.page, q }); else { V.first = 0; V.to(R.page); V.seek(R.page, q); } touchPos(); }
function drawBars() {
  const b = R.book; $('#rtop').innerHTML = '<button class="ibtn" data-a="back" aria-label="Volver">' + ic('back') + '</button><div class="tt"><b>' + esc(b.title) + '</b><span>' + esc(b.author) + '</span></div><div class="sw"><button data-m="libro" class="' + (R.mode === 'libro' ? 'on' : '') + '">Libro</button><button data-m="pdf" class="' + (R.mode === 'pdf' ? 'on' : '') + '">PDF</button></div><button class="ibtn" data-a="shot" aria-label="Pantallazo">' + ic('camera') + '</button><button class="ibtn" data-a="set" aria-label="Ajustes de lectura">' + ic('gear') + '</button>';
  $('#rtop').onclick = e => { const t = e.target.closest('button'); if (!t) return; if (t.dataset.m) setMode(t.dataset.m); else ({ back: closeBook, shot: snap, set: openSettings }[t.dataset.a])(); };
  $('#rbot').innerHTML = '<div class="slide"><span id="sl-a"></span><input type="range" min="1" max="' + R.total + '" id="sl" aria-label="Página"><span>' + R.total + '</span></div><div class="tools">' + [['toc', 'Índice', 'toc'], ['voz', 'Escuchar', 'voice'], ['auto', 'Avance', 'auto'], ['fast', 'Rápida', 'fast'], ...(WEB ? [] : [['rot', 'Girar', 'rotate']]), ['notes', 'Textos', 'notes']].concat(R.doc && R.doc.lang !== 'es' ? [['tr', 'Traducir', 'lang']] : []).map(x => '<button data-a="' + x[0] + '"' + (x[0] === 'tr' && R.tr !== 'no' && R.mode === 'libro' ? ' class="on"' : '') + '>' + ic(x[2]) + x[1] + '</button>').join('') + '</div>';
  const sl = $('#sl'); sl.oninput = () => { $('#sl-a').textContent = sl.value; }; sl.onchange = () => goTo(+sl.value);
  $('#rbot').onclick = e => { const t = e.target.closest('[data-a]'); if (!t) return; ({ toc: openToc, voz: () => Voz.start(R.page, R.q), auto: () => Auto.start(), fast: openRsvp, rot: rotate, notes: openNotes, tr: openTr }[t.dataset.a])(); }; applyStyle(); drawPos();
}
function drawPos() { const s = $('#sl'); if (s && document.activeElement !== s || s) { s.value = R.page; $('#sl-a').textContent = R.page; } $('#pill').textContent = R.page + ' de ' + R.total + ' · ' + clamp(Math.round(100 * R.page / R.total), 1, 100) + ' %'; }
function rotate() { const o = ['auto', 'v', 'h']; P.orient = o[(o.indexOf(P.orient) + 1) % 3]; save('prefs'); fire('orient', { v: P.orient }); toast({ auto: 'Giro automático', v: 'Fijo en vertical', h: 'Fijo en horizontal' }[P.orient]); }
async function openToc() {
  const el = Sheet.open('<h3>Índice y búsqueda</h3><div style="display:flex;gap:10px;margin-top:12px"><input class="fld" id="tc-q" placeholder="Buscar en el libro o número de página" enterkeyhint="search"><button class="btn gold" id="tc-go">Ir</button></div><div class="toc" id="tc"><p class="dim" style="padding:16px 0">Cargando el índice…</p></div>'), box = $('#tc'), item = (t, p, d) => '<button data-p="' + p + '" style="padding-left:' + d * 18 + 'px"><span>' + p + '</span>' + t + '</button>';
  let run = 0; box.onclick = e => { const b = e.target.closest('[data-p]'); if (b) { run++; Sheet.close(); setUI(false); goTo(+b.dataset.p, b.dataset.q); } };
  const go = async () => {
    const q = $('#tc-q').value.trim(); if (!q) return; if (/^\d+$/.test(q)) { Sheet.close(); setUI(false); return goTo(+q); }
    const k = ++run, n = plain(q); let c = 0; box.innerHTML = '<p class="dim" id="tc-s" style="padding:14px 0"></p>';
    for (let p = 1; p <= R.total && c < 80; p++) { if (k !== run || !R.doc || $('#sheet').hidden) return; if (p % 5 === 1) $('#tc-s').textContent = 'Buscando… página ' + p + ' de ' + R.total; const t = R.doc.kind === 'pdf' ? (await R.doc.lines(p)).L.map(l => l.s).reduce((a, b) => a ? joinTxt(a, b) : b, '') : await R.doc.text(p), i = plain(t).indexOf(n); if (i >= 0) { c++; box.insertAdjacentHTML('beforeend', item(esc(t.slice(Math.max(0, i - 45), i)) + '<b style="color:var(--gold)">' + esc(t.slice(i, i + q.length)) + '</b>' + esc(t.slice(i + q.length, i + q.length + 60)), p, 0)); box.lastElementChild.dataset.q = nz(t.slice(i, i + q.length + 20)); } }
    if ($('#tc-s')) $('#tc-s').textContent = c ? plural(c, 'página con ese texto', 'páginas con ese texto') : 'No encontré ese texto en el libro';
  };
  $('#tc-go').onclick = go; $('#tc-q').onkeydown = e => { if (e.key === 'Enter') go(); };
  let o = []; try { o = await R.doc.outline(); } catch (e) { /* sin índice */ } if (!run && $('#tc')) box.innerHTML = o.length ? o.map(x => item(esc(x.t), x.p, x.d)).join('') : '<p class="dim" style="padding:16px 0">Este libro no trae índice. Escribe una palabra o un número de página para saltar.</p>';
}
function openNotes() {
  const m = S.marks.filter(x => x.book === R.book.id).sort((a, b) => a.page - b.page), el = Sheet.open('<h3>Textos de este libro</h3><div class="toc">' + (m.length ? m.map(x => '<button data-i="' + x.id + '"><span>' + x.page + '</span><i style="display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:10px;background:' + colr(x)[0] + '"></i>' + esc(x.text.length > 160 ? x.text.slice(0, 160) + '…' : x.text) + (x.note ? '<br><small class="dim">' + esc(x.note) + '</small>' : '') + '</button>').join('') : '<p class="dim" style="padding:14px 0">Mantén presionado un texto y elige un color. Aquí verás todo lo que guardes de este libro.</p>') + '</div>');
  el.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const x = S.marks.find(k => k.id === b.dataset.i); Sheet.close(); setUI(false); goTo(x.page, nz(x.text).slice(0, 40)); };
}

/* ---------- Ajustes de lectura ---------- */
let setTab = 'texto', layT;
const relayout = () => { clearTimeout(layT); layT = setTimeout(async () => { if (!R.doc) return; if (R.mode === 'libro') await L.relay(); else { V.keep(() => V.lay()); for (const [p, m] of V.on) if (m.page) V.draw(p, m).catch(() => { }); V.view(); } }, 140); };
function openSettings() {
  if (R.mode === 'pdf' && setTab === 'texto') setTab = 'pagina'; if (R.mode === 'libro' && setTab === 'pagina') setTab = 'texto'; const lib = R.mode === 'libro';
  const rng = (k, l, a, b, st, f) => '<div class="opt"><span>' + l + '</span><div><input type="range" data-r="' + k + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + P[k] + '" aria-label="' + l + '"><output>' + f(P[k]) + '</output></div></div>', tog = (k, l) => '<div class="opt" data-t="' + k + '"><span style="width:auto">' + l + '</span><button class="tog ' + (P[k] ? 'on' : '') + '" role="switch" aria-checked="' + !!P[k] + '" aria-label="' + l + '"></button></div>';
  const fm = { bi: v => v + '', bt: v => v + ' %', fs: v => v + '', lh: v => (+v).toFixed(2).replace('.', ','), mg: v => v + ' %', weight: v => ({ 400: 'Normal', 600: 'Media', 700: 'Fuerte' }[v] || v), ls: v => Math.round(v * 100) + '', contrast: v => Math.round(v * 100) + ' %', bright: v => v < 0 ? 'Auto' : Math.round(v * 100) + ' %', warm: v => Math.round(v * 200) + ' %', speed: v => Math.round(v / 10) + '' };
  let h = '<div class="seg" style="margin:0 0 10px">' + [[lib ? 'texto' : 'pagina', lib ? 'Texto' : 'Página'], ['vision', 'Visión'], ['mov', 'Movimiento']].map(x => '<button data-tab="' + x[0] + '" class="' + (setTab === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>';
  if (setTab === 'texto') {
    h += rng('fs', 'Tamaño', 14, 44, 1, fm.fs) + '<span class="lb">Letra</span>' + ['', 'Delgadas', 'Gruesas', 'Góticas'].map(g => (g ? '<p class="fgr">' + g + '</p>' : '') + '<div class="fonts">' + Object.keys(FONTS).filter(k => (FONTS[k][2] || '') === g).map(k => '<button data-f="' + k + '" class="' + (fontOf() === FONTS[k] ? 'on' : '') + '" style="font-family:' + FONTS[k][1].replace(/"/g, '') + '">' + (P.bionic ? esP(FONTS[k][0], true) : FONTS[k][0]) + '</button>').join('') + '</div>').join('') + '<div style="height:12px"></div>' + rng('lh', 'Interlineado', 1.2, 2.4, .05, fm.lh) + rng('mg', 'Márgenes', 3, 18, 1, fm.mg);
    h += '<span class="lb">Color de la página</span><div class="sws">' + Object.keys(THEMES).map(k => '<button data-th="' + k + '" class="' + (P.theme === k ? 'on' : '') + '"><i style="background:' + THEMES[k][1] + ';color:' + THEMES[k][2] + '">Aa</i>' + THEMES[k][0] + '</button>').join('') + '<label class="' + (P.theme === 'mio' ? 'on' : '') + '"><i style="background:' + P.bg + ';color:' + P.fg + '">Aa</i>Fondo<input type="color" data-col="bg" value="' + P.bg + '"></label><label class="' + (P.theme === 'mio' ? 'on' : '') + '"><i style="background:' + P.fg + ';color:' + P.bg + '">A</i>Letra<input type="color" data-col="fg" value="' + P.fg + '"></label></div><div style="height:10px"></div>';
    h += tog('bionic', 'Lectura biónica (primeras letras en negrita)') + (P.bionic ? '<div class="biox"><p id="bio-p" class="bio">' + esP('Así se verá el texto de tus libros mientras lees.', true) + '</p>' + rng('bi', 'Resaltado', 1, 10, 1, fm.bi) + rng('bt', 'Resto de la palabra', 10, 100, 5, fm.bt) + '<button class="btn" data-bio0>Volver a lo normal</button></div>' : '') + tog('just', 'Texto cuadrado (justificado)') + tog('sang', 'Sangría en la primera línea de cada párrafo'); if (R.doc.scan && R.doc.hasText) h += '<div class="opt" data-ocr><span style="width:auto">Usar el texto reconocido del escaneo</span><button class="tog ' + (R.doc.ocr ? 'on' : '') + '" role="switch"></button></div>';
  } else if (setTab === 'pagina') {
    h += '<div class="opt"><span>Pasar páginas</span><div class="fonts"><button data-dir="v" class="' + (P.dir === 'v' ? 'on' : '') + '">Hacia abajo</button><button data-dir="h" class="' + (P.dir === 'h' ? 'on' : '') + '">De lado</button></div></div><div class="opt"><span>Zoom</span><div><button class="step" data-z="-">−</button><output style="text-align:center;flex:1">' + Math.round(P.zoom * 100) + ' %</output><button class="step" data-z="+">+</button><button class="btn" data-z="0" style="min-height:42px;padding:0 14px">Ajustar</button></div></div>';
    h += '<span class="lb">Color de la página</span><div class="sws">' + Object.keys(TONES).map(k => { const c = k === 'color' ? P.tint : TONES[k][1], i = '<i style="background:' + c + ';color:' + TONES[k][2] + '">Aa</i>' + TONES[k][0]; return k === 'color' ? '<label class="' + (P.tone === k ? 'on' : '') + '">' + i + '<input type="color" data-col="tint" value="' + P.tint + '"></label>' : '<button data-to="' + k + '" class="' + (P.tone === k ? 'on' : '') + '">' + i + '</button>'; }).join('') + '</div><p class="dim" style="font-size:14px;margin-top:12px">Original muestra el libro tal como es, con sus colores y dibujos.</p>';
  } else if (setTab === 'vision') h += rng('bright', 'Brillo', -.05, 1, .05, fm.bright) + rng('warm', 'Luz cálida', 0, .5, .05, fm.warm) + rng('contrast', 'Contraste', .7, 1.8, .05, fm.contrast) + (lib ? rng('weight', 'Grosor', 400, 700, 100, fm.weight) + rng('ls', 'Entre letras', 0, .12, .01, fm.ls) : '') + tog('ruler', 'Regla de lectura (resalta una franja)');
  else h += (WEB ? '' : '<div class="opt"><span>Pantalla</span><div class="fonts">' + [['auto', 'Automática'], ['v', 'Vertical'], ['h', 'Horizontal']].map(x => '<button data-or="' + x[0] + '" class="' + (P.orient === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>') + rng('speed', 'Avance solo', 0, 100, 10, fm.speed) + tog('anim', 'Animar el paso de página') + tog('tapword', 'Tocar una palabra muestra su significado') + '<div class="row2"><button class="btn" data-go="auto">' + ic('auto') + 'Avance automático</button><button class="btn" data-go="fast">' + ic('fast') + 'Lectura rápida</button></div>';
  const el = Sheet.open(h, 'clear'); setUI(false);
  bioStyle();
  el.oninput = e => { const t = e.target; if (t.dataset.r) { const k = t.dataset.r; P[k] = +t.value; if (k === 'bright' && P[k] < 0) P[k] = -1; t.nextElementSibling.textContent = fm[k](P[k]); save('prefs'); applyStyle(); if (k === 'bright') fire('bright', { v: P[k] }); if (['fs', 'lh', 'mg', 'weight', 'ls', 'bi'].includes(k)) relayout(); } else if (t.dataset.col) { P[t.dataset.col] = t.value; if (t.dataset.col === 'tint') P.tone = 'color'; else P.theme = 'mio'; save('prefs'); applyStyle(); t.closest('label').querySelector('i').style[t.dataset.col === 'fg' ? 'background' : 'background'] = t.value; } };
  el.onchange = e => { if (e.target.dataset.col) openSettings(); };
  el.onclick = async e => {
    const t = e.target.closest('button,[data-t],[data-ocr]'); if (!t) return; const row = t.closest('[data-t]'), y = el.scrollTop; const again = () => { openSettings(); $('#sheet-in').scrollTop = y; };
    if (row) { const k = row.dataset.t; P[k] = !P[k]; save('prefs'); applyStyle(); again(); if (k === 'bionic' || k === 'just' || k === 'sang') relayout(); return; }
    if (t.closest('[data-ocr]')) { R.doc.ocr = !R.doc.ocr; R.doc.reset(); S.prog[R.book.id].ocr = R.doc.ocr; save('prog'); again(); return relayout(); }
    const d = t.dataset; if (d.tab) { setTab = d.tab; return openSettings(); }
    if ('bio0' in d) { P.bi = 4; P.bt = 75; relayout(); } else if (d.f) { P.font = d.f; relayout(); } else if (d.th) { P.theme = d.th; P.bg = THEMES[d.th][1]; P.fg = THEMES[d.th][2]; } else if (d.to) P.tone = d.to; else if (d.dir) { const p = R.page; P.dir = d.dir; P.zoom = 1; await V.open(p); } else if (d.z) { V.zoom(d.z === '0' ? 1 : P.zoom * (d.z === '+' ? 1.2 : 1 / 1.2)); } else if (d.or) { P.orient = d.or; fire('orient', { v: d.or }); } else if (d.go) { Sheet.close(); return d.go === 'auto' ? Auto.start() : openRsvp(); } else return;
    save('prefs'); applyStyle(); again();
  };
}
/* Regla de lectura */
(() => { const r = $('#ruler'); r.style.top = '34%'; r.innerHTML = '<i>' + ic('grip') + '</i>'; let g = null; const h = r.firstChild; h.addEventListener('pointerdown', e => { g = e.clientY - r.offsetTop; h.setPointerCapture(e.pointerId); }); h.addEventListener('pointermove', e => { if (g !== null) r.style.top = clamp(e.clientY - g, 0, stage.clientHeight - r.offsetHeight) + 'px'; }); h.addEventListener('pointerup', () => g = null); h.addEventListener('click', e => e.stopPropagation()); })();
let rsz, lastW = 0; window.addEventListener('resize', () => { if (!R.open || !R.doc) return; clearTimeout(rsz); rsz = setTimeout(async () => { if (document.activeElement && document.activeElement.matches('input,textarea') && innerWidth === lastW) return; lastW = innerWidth; hideWord(); if (R.mode === 'libro') await L.relay(); else { const p = R.page; V.lay(); V.to(p); for (const [k, m] of V.on) if (m.page) V.draw(k, m).catch(() => { }); } }, 180); });
Native.on('progress', d => { if (R.open && !R.doc && R.book && d.id === R.book.id) busy(d.total ? 'Descargando de tu Drive… ' + Math.round(100 * d.got / d.total) + ' %' : 'Descargando de tu Drive…'); });
setInterval(() => HL.fit(), 350); if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => HL.fit());
