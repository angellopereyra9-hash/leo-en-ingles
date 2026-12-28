'use strict';
/* Selección de texto. El botón de la barra de abajo toma una línea más con un toque y sigue bajando solo mientras se mantiene presionado, pasando de página.
   Al usarlo, la selección la dibuja Astra: así desaparecen el menú y los puntos del equipo */
const Grip = {
  el: $('#selgrip'), sr: null, pre: null, own: false, nav: false, h: null,
  range() { return hasSel() ? curR() : this.sr; },
  rect(r) { const l = Array.from(r.getClientRects()).filter(x => x.width > .5 && x.height > 2); return l[l.length - 1]; },
  hide() { this.el.hidden = true; if (this.nav) return; this.h = null; this.sr = this.pre = null; if (this.own) { this.own = false; HL.set('sel', []); } Pick.draw(); },
  set(r) {
    this.sr = r; const s = getSelection(); if (HL.sup) { this.own = true; HL.set('sel', [r]); if (s.rangeCount) s.removeAllRanges(); } else { s.removeAllRanges(); s.addRange(r); }
    for (const e of [reader, stage, libro]) if (e.scrollLeft || e.scrollTop) e.scrollLeft = e.scrollTop = 0; // el equipo no debe mover la hoja por su cuenta
  },
  /* Texto con un espacio entre párrafos, como lo da el equipo */
  text(r) {
    const a = r.commonAncestorContainer; if (a.nodeType === 3) return r.toString(); const w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT); let o = '', b = null;
    for (let n; (n = w.nextNode());) { if (!r.intersectsNode(n)) continue; const t = n.data.slice(n === r.startContainer ? r.startOffset : 0, n === r.endContainer ? r.endOffset : undefined); if (!t) continue; const k = n.parentElement.closest('p,h2,.textLayer span') || n.parentElement; if (b && k !== b) o += '\n'; b = k; o += t; } return o;
  },
  /* Primera letra que queda después de la selección, y primera que está dentro */
  idx(ix, r, inside) { let a = 0, b = ix.s.length; while (a < b) { const m = (a + b) >> 1, n = ix.nodes[ix.ni[m]], c = r.comparePoint(n, ix.of[m] + (inside ? 0 : 1)); if (inside ? c >= 0 : c > 0) b = m; else a = m + 1; } return a; },
  at(ix, i) { const l = ix.range(i, i).getClientRects(); return l[l.length - 1] || null; },
  line(ix, i, d) { // última (o primera) letra del renglón donde está la letra i
    let q = this.at(ix, i); for (let j = i + d; j >= 0 && j < ix.s.length; j += d) { const z = this.at(ix, j); if (!z || !q) { q = z || q; i = j; continue; } if (Math.abs((z.top + z.bottom - q.top - q.bottom) / 2) > Math.max(z.height, q.height) * .6 || (z.left - q.left) * d < -3) break; i = j; q = z; } return i;
  },
  pg(n) { const e = (n.nodeType === 3 ? n.parentElement : n).closest('[data-p]'); return e ? +e.dataset.p : 0; },
  async ready(p) { for (let i = 0; i < 60; i++) { const m = V.on.get(p); if (m && m.ready) return m.ix || null; await wait(60); } return null; },
  /* Un renglón más (1) o menos (-1). Devuelve 'hoja' si cambió de página y false si no se puede seguir */
  async step(d) {
    const r = this.range(); if (!r) return false; const lib = R.mode === 'libro'; let p = lib ? 0 : this.pg(r.endContainer) || R.page, ix = lib ? L.index() : (V.on.get(p) || {}).ix; if (!ix) return false;
    const n = this.idx(ix, r, false), from = (i, e) => { const k = document.createRange(), z = ix.range(e, e); if (i === null) k.setStart(r.startContainer, r.startOffset); else k.setStart(ix.nodes[ix.ni[i]], ix.of[i]); k.setEnd(z.endContainer, z.endOffset); return k; };
    if (d < 0) {
      if (n < 1) return false; const j = this.line(ix, n - 1, -1), s = !lib && this.pg(r.startContainer) !== p ? -1 : this.idx(ix, r, true); let i = j - 1; if (i < s || j < 1) return false;
      if (this.idx(ix, whole(from(null, i)), false) - 1 > i) { while (i > s && ix.ni[i] === ix.ni[i - 1] && ix.of[i] - ix.of[i - 1] === 1) i--; i--; } // palabra partida entre dos renglones
      if (i < s) return false; this.set(from(null, i)); return this.see(ix, i);
    }
    if (n < ix.s.length) { const e = this.line(ix, n, 1); this.set(from(null, e)); return this.see(ix, e, p); }
    if (!lib) {
      if (p >= R.total) return false; if (p + 1 > (this.pg(r.startContainer) || p) + 1) { toast('En la vista PDF se toman hasta dos páginas. En la vista Libro, todas las que quieras'); return false; }
      if (P.dir === 'h') V.to(p + 1); else pdfEl.scrollTop = Math.max(pdfEl.scrollTop, V.pos0[p + 1] - stage.clientHeight * .5); ix = await this.ready(++p); if (!ix || !ix.s) return false; const e = this.line(ix, 0, 1); this.set(from(null, e)); this.see(ix, e, p); return 'hoja';
    }
    /* La cita sigue en el tramo siguiente del libro: se recuerda lo tomado y se continúa */
    const i = selInfo(); for (let k = 0; k < 30; k++) { const was = L.c; await L.turn(1); if (!R.open || L.c === was) return false; flow.classList.remove('anim'); L.set(0, false); ix = L.index(); if (ix.s) break; } if (!ix.s) return false;
    const e = this.line(ix, 0, 1); this.pre = { text: i.text, page: i.page, h: i.h, n: ix.nodes[ix.ni[0]], o: ix.of[0] }; this.set(from(0, e)); this.see(ix, e, 0); return 'hoja';
  },
  /* Lleva la hoja hasta donde termina la selección */
  see(ix, i) {
    const q = this.at(ix, i); if (!q) return true; if (R.mode === 'libro') { const c = L.colOf(q); if (c === L.col) return true; L.set(c, false); return 'hoja'; }
    const H = stage.clientHeight; if (P.dir === 'h' && P.zoom <= 1.01) { const p = this.pg(ix.nodes[0]); if (p !== R.page) { V.to(p); return 'hoja'; } return true; } if (q.bottom > H - 110) pdfEl.scrollTop += q.bottom - (H - 110); else if (q.top < 60) pdfEl.scrollTop += q.top - 60; return true;
  },
  /* El botón dice «Página siguiente» cuando ya no queda más texto en esta */
  place() {
    Pick.draw();
    const r = this.range(); if (!r) { this.el.hidden = true; return; } let np = false;
    if (R.mode === 'libro') { const ix = L.index(), n = this.idx(ix, r, false), q = n < ix.s.length && this.at(ix, n); np = !q || L.colOf(q) !== L.col; } this.el.classList.toggle('np', np); this.el.querySelector('span').textContent = np ? 'Pág.' : 'Más'; this.el.querySelector('[data-g="1"]').setAttribute('aria-label', np ? 'Seguir en la página siguiente' : 'Tomar más texto'); this.el.hidden = false;
  },
  async run(h) {
    this.nav = true; try { do { const x = await this.step(h.d); if (!x) break; this.place(); if (!h.on) break; await wait(x === 'hoja' ? 650 : 120); } while (this.h === h); } catch (e) { /* la hoja cambió */ } finally { this.nav = false; if (this.h === h) this.h = null; this.done(); }
  },
  done() { reader.classList.remove('gripping'); barT = Date.now(); if (hasSel()) { snapSel(); showSel(); } else hideSel(); },
  /* Al pasar por un espacio en blanco, Safari manda la selección al inicio de la sección: se recuerda la última que estaba bien */
  out(n) { const e = n && (n.nodeType === 3 ? n.parentElement : n); return !e || !!e.closest('.c0') || e === flow || e === libro || e === stage; },
  keep() {
    if (R.mode !== 'libro' || this.own || this.nav || !L.d || !natSel()) return; const s = getSelection(), r = s.getRangeAt(0); if (this.out(r.startContainer) || this.out(r.endContainer)) return;
    const ix = L.index(), a = this.idx(ix, r, true), b = this.idx(ix, r, false) - 1; if (b < a) return; const p = this.at(ix, a), q = this.at(ix, b); if (!p || !q || L.colOf(p) !== L.col || L.colOf(q) !== L.col) return;
    this.ok = { an: s.anchorNode, ao: s.anchorOffset, fn: s.focusNode, fo: s.focusOffset };
  },
  back() {
    const s = getSelection(), k = this.ok, r = s.getRangeAt(0), ix = L.index(), a = this.idx(ix, r, true), z = this.at(ix, a); if (!this.out(r.startContainer) && (!z || L.colOf(z) >= L.col)) return false;
    if (k && k.an === s.anchorNode && k.ao === s.anchorOffset && flow.contains(k.fn)) { s.setBaseAndExtent(k.an, k.ao, k.fn, k.fo); return true; }
    return false;
  },
  /* Si el dedo arrastra la selección propia del equipo fuera de la hoja, se queda hasta la última línea visible */
  trim() {
    if (R.mode !== 'libro' || this.own || this.nav || !L.d || !natSel() || this.back()) return; const r = curR(), q = this.rect(r); if (!q || q.left < stage.clientWidth - 2) return; const ix = L.index(), a = this.idx(ix, r, true); let lo = a, hi = this.idx(ix, r, false) - 1; const c = i => { const z = this.at(ix, i); return z ? L.colOf(z) : L.col; };
    if (hi <= lo || c(lo) > L.col) return; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c(m) <= L.col) lo = m; else hi = m - 1; } const z = ix.range(lo, lo); getSelection().setBaseAndExtent(r.startContainer, r.startOffset, z.endContainer, z.endOffset);
  }
};
Grip.el.innerHTML = '<button data-g="-1" aria-label="Soltar la última línea">' + ic('chev') + '</button><button data-g="1" aria-label="Tomar más texto"><span>Más</span>' + ic('ext') + '</button>';
Grip.el.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-g]'); if (!b) return; e.preventDefault(); barT = Date.now(); if (Grip.nav || Grip.h || !Grip.range()) return; if (!hasSel()) Grip.set(Grip.sr);
  const h = Grip.h = { id: e.pointerId, d: +b.dataset.g, on: false }; h.t = setTimeout(() => { h.on = true; $('#selbar').classList.add('min'); Grip.run(h); }, 260);
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => {
  const h = Grip.h; if (!h || e.pointerId !== h.id) return; clearTimeout(h.t); barT = Date.now(); Grip.h = null; if (h.on) return; if (n === 'pointerup') { Grip.run(h); if (h.d > 0 && (P.tiphold || 0) < 3) { P.tiphold = (P.tiphold || 0) + 1; save('prefs'); toast('Mantén presionado «Más» y baja solo, también de página'); } }
});
Grip.el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
for (const n of ['click', 'contextmenu']) Grip.el.addEventListener(n, e => { e.preventDefault(); e.stopPropagation(); });

/* iPhone, vista Libro: Safari a veces selecciona el texto pero no pinta el azul ni los puntos, según la hoja. Aquí todo lo hace Astra:
   mantener el dedo toma la palabra, arrastrar toma más, y los dos puntos dorados ajustan el principio y el final */
const Pick = {
  on: false, t: 0, d: null, a: document.createElement('i'), b: document.createElement('i'),
  init() { this.on = HL.sup && document.documentElement.classList.contains('web') && matchMedia('(pointer:coarse)').matches; document.documentElement.classList.toggle('pick', this.on); },
  live() { return this.on && R.mode === 'libro' && !!L.d; },
  /* Letras de la hoja que se ve: [primera, última] */
  page(ix) {
    const f = c => { let a = 0, b = ix.s.length; while (a < b) { const m = (a + b) >> 1, q = L.at0(ix, m); if (q >= c) b = m; else a = m + 1; } return a; }; const a = f(L.col), b = f(L.col + 1) - 1; return b < a ? null : [a, b];
  },
  /* Letra que está bajo el dedo; con «far», la más cercana de la hoja */
  hit(x, y, far) {
    const ix = L.index(); if (!ix.s) return null; const g = this.page(ix); if (!g) return null; const mid = stage.getBoundingClientRect().left + stage.clientWidth / 2, two = L.d.two, S = two && x > mid, at = i => Grip.at(ix, i), side = q => two && q.left > mid - 2;
    let a = g[0], b = g[1] + 1; while (a < b) { const m = (a + b) >> 1, q = at(m); if (q && (side(q) === S ? q.bottom > y : side(q))) b = m; else a = m + 1; }
    let i = Math.min(a, g[1]), q = at(i); if (!q) return null; if (i > g[0] && (side(q) !== S || q.top > y)) { const z = at(i - 1); if (z && side(z) === S && (side(q) !== S || y - z.bottom < q.top - y)) { i--; q = z; } }
    const gap = y < q.top ? q.top - y : y > q.bottom ? y - q.bottom : 0; if (!far && gap > 14) return null; const s = Math.max(g[0], Grip.line(ix, i, -1)), e = Math.min(g[1], Grip.line(ix, i, 1)); let k = s, best = 1e9, r = null;
    for (let j = s; j <= e; j++) { const z = at(j); if (!z) continue; const w = x < z.left ? z.left - x : x > z.right ? x - z.right : 0; if (w < best) { best = w; k = j; r = z; } if (!w) break; } if (!r || (!far && best > 26)) return null;
    return { ix, i: k, p: k + (x > (r.left + r.right) / 2 ? 1 : 0) };
  },
  ends(ix, r) { return [Grip.idx(ix, r, true), Grip.idx(ix, r, false) - 1]; },
  put(ix, a, b) { Grip.pre = this.d && this.d.pre && a === this.d.f ? this.d.pre : null; Grip.set(ix.range(a, b)); this.draw(); },
  /* Toma la palabra que está bajo el dedo */
  word(x, y) {
    const h = this.hit(x, y); if (!h) return false; const w = whole(h.ix.range(h.i, h.i)), [a, b] = this.ends(h.ix, w); hideWord(); setUI(false); $('#toast').hidden = true; this.d = { a, b, w: 1 }; reader.classList.add('gripping'); this.put(h.ix, a, b); return true;
  },
  move(x, y) {
    const d = this.d; if (!d) return; const h = this.hit(x, y, true); if (!h) return; if (d.w) return this.put(h.ix, Math.min(h.i, d.a), Math.max(h.i, d.b));
    const lo = Math.min(h.p, d.f), hi = Math.max(h.p, d.f); this.put(h.ix, hi === lo ? Math.min(lo, h.ix.s.length - 1) : lo, hi === lo ? Math.min(lo, h.ix.s.length - 1) : hi - 1);
  },
  end() { clearTimeout(this.t); if (!this.d) return false; this.d = null; R.swiped = Date.now(); Grip.done(); this.draw(); return true; },
  /* Los puntos van en la primera y la última letra, si están en esta hoja */
  draw() {
    const no = !this.live() || !Grip.own || !hasSel(); this.a.hidden = this.b.hidden = true; if (no) return; const ix = L.index(), [a, b] = this.ends(ix, Grip.sr), o = stage.getBoundingClientRect();
    for (const [el, i, e] of [[this.a, a, 0], [this.b, b, 1]]) { const q = i >= 0 && i < ix.s.length && Grip.at(ix, i); if (!q || L.colOf(q) !== L.col) continue; el.hidden = false; el.style.left = (e ? q.right : q.left) - o.left + 'px'; el.style.top = q.top - o.top + 'px'; el.style.setProperty('--h', q.height + 'px'); }
  }
};
Pick.a.className = 'hd ha'; Pick.b.className = 'hd hb';
for (const el of [Pick.a, Pick.b]) {
  el.hidden = true; stage.append(el); el.addEventListener('click', e => e.stopPropagation());
  el.addEventListener('pointerdown', e => {
    if (!hasSel()) return; e.preventDefault(); e.stopPropagation(); const ix = L.index(), [a, b] = Pick.ends(ix, Grip.sr), end = el === Pick.b, q = Grip.at(ix, end ? b : a); if (!q) return;
    Pick.d = { f: end ? a : b + 1, pre: end ? Grip.pre : null, dx: (end ? q.right : q.left) - e.clientX, dy: (q.top + q.bottom) / 2 - e.clientY, id: e.pointerId }; reader.classList.add('gripping'); try { el.setPointerCapture(e.pointerId); } catch (x) { /* puntero perdido */ }
  });
  el.addEventListener('pointermove', e => { const d = Pick.d; if (d && !d.w && d.id === e.pointerId) Pick.move(e.clientX + d.dx, e.clientY + d.dy); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => { if (Pick.d && Pick.d.id === e.pointerId) Pick.end(); });
}
