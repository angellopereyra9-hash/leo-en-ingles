'use strict';
/* Selección de texto. El botón fijo de abajo toma una línea más con un toque y sigue bajando solo mientras se mantiene presionado, pasando de página.
   Al usarlo, la selección la dibuja Astra: así desaparecen el menú y los puntos del equipo */
const Grip = {
  el: $('#selgrip'), sr: null, pre: null, own: false, nav: false, h: null,
  range() { return hasSel() ? curR() : this.sr; },
  rect(r) { const l = Array.from(r.getClientRects()).filter(x => x.width > .5 && x.height > 2); return l[l.length - 1]; },
  hide() { this.el.hidden = true; if (this.nav) return; this.h = null; this.sr = this.pre = null; if (this.own) { this.own = false; HL.set('sel', []); } },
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
    const H = stage.clientHeight; if (P.dir === 'h' && P.zoom <= 1.01) { const p = this.pg(ix.nodes[0]); if (p !== R.page) { V.to(p); return 'hoja'; } return true; } if (q.bottom > H - 170) pdfEl.scrollTop += q.bottom - (H - 170); else if (q.top < 60) pdfEl.scrollTop += q.top - 60; return true;
  },
  /* El botón dice «Página siguiente» cuando ya no queda más texto en esta */
  place() {
    const r = this.range(); if (!r || !$('#selbar').classList.contains('min')) { this.el.hidden = true; return; } let np = false;
    if (R.mode === 'libro') { const ix = L.index(), n = this.idx(ix, r, false), q = n < ix.s.length && this.at(ix, n); np = !q || L.colOf(q) !== L.col; } this.el.classList.toggle('np', np); this.el.querySelector('span').textContent = np ? 'Página siguiente' : 'Más'; this.el.hidden = false;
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
  const h = Grip.h = { id: e.pointerId, d: +b.dataset.g, on: false }; h.t = setTimeout(() => { h.on = true; reader.classList.add('gripping'); Grip.run(h); }, 260);
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => {
  const h = Grip.h; if (!h || e.pointerId !== h.id) return; clearTimeout(h.t); barT = Date.now(); Grip.h = null; if (h.on) return; if (n === 'pointerup') { Grip.run(h); if (h.d > 0 && (P.tiphold || 0) < 3) { P.tiphold = (P.tiphold || 0) + 1; save('prefs'); toast('Mantén presionado «Más» y baja solo, también de página'); } }
});
Grip.el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
for (const n of ['click', 'contextmenu']) Grip.el.addEventListener(n, e => { e.preventDefault(); e.stopPropagation(); });
