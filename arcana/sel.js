'use strict';
/* Selección de texto: barra medio oculta y flecha dorada que se arrastra hacia abajo para tomar más, incluso en la página siguiente */
const Grip = {
  el: $('#selgrip'), sr: null, pre: null, d: null, t: 0, nav: false, raf: 0,
  range() { return hasSel() ? getSelection().getRangeAt(0) : this.sr; },
  rect(r) { const l = Array.from(r.getClientRects()).filter(x => x.width > .5 && x.height > 2); return l[l.length - 1]; },
  hide() { this.el.hidden = true; if (!this.nav) this.sr = this.pre = null; },
  place() {
    const r = this.range(), q = r && this.rect(r), W = stage.clientWidth, H = stage.clientHeight, s = this.el.style; if (!q || q.left > W || q.right < 0 || q.bottom < 0 || q.top > H || !$('#selbar').classList.contains('min')) { this.el.hidden = true; return; }
    /* En las últimas líneas la flecha pasa a decir «Página siguiente» */
    const np = R.mode === 'libro' && (q.top + q.bottom) / 2 + q.height * 1.35 > L.d.top + L.d.h; this.el.classList.toggle('np', np); if (np) { this.el.hidden = false; s.transform = ''; s.top = H - 108 - SAFE.b + 'px'; s.left = W - this.el.offsetWidth - 10 + 'px'; return; }
    let x = q.right - 23, y = q.bottom + 28; if (y > H - 108 - SAFE.b) { y = H - 108 - SAFE.b; x = W - 54; } s.left = clamp(x, 8, W - 56) + 'px'; s.top = y + 'px'; s.transform = ''; this.el.hidden = false;
  },
  caret(x, y) { const r = document.caretRangeFromPoint(x, y), n = r && r.startContainer; return n && n.nodeType === 3 && n.data.trim() && n.parentElement.closest('#flow,.textLayer') ? { n, o: r.startOffset } : null; },
  after(p, r) { try { return r.comparePoint(p.n, p.o) > 0; } catch (e) { return false; } },
  put(b, p) { getSelection().setBaseAndExtent(b.n, b.o, p.n, p.o); this.sr = getSelection().rangeCount ? getSelection().getRangeAt(0).cloneRange() : this.sr; },
  /* Si el dedo arrastra la selección propia del equipo fuera de la hoja, se queda hasta la última línea visible */
  trim() {
    if (R.mode !== 'libro' || this.nav || !L.d) return; const r = this.range(), q = r && this.rect(r), c = this.cols(); if (!q || q.left < stage.clientWidth - 2) return; const f = r.getClientRects()[0]; if (!f || f.left > stage.clientWidth) return;
    const l = c.x0 + (L.col * c.per + c.per - 1) * c.st, b = { n: r.startContainer, o: r.startOffset }, t = document.createRange(); t.setStart(b.n, b.o); t.collapse(true);
    for (let y = c.bot - 6; y > c.top; y -= 10) { const p = this.caret(l + c.cw - 2, y); if (!p || !p.o || !this.after(p, t)) continue; const k = document.createRange(); k.setStart(p.n, p.o - 1); k.setEnd(p.n, p.o); const z = k.getBoundingClientRect(); if (z.left < l - 4 || z.left > l + c.cw) continue; return this.put(b, p); }
  },
  cols() { const d = L.d, f = flow.getBoundingClientRect(), st = d.cw + d.gap; return { x0: f.left, top: d.top, bot: d.top + d.h, st, cw: d.cw, per: d.two ? 2 : 1, end: Math.floor(($('#end').getBoundingClientRect().left - f.left + 1) / st) }; },
  to(x, y) {
    const b = this.d.b; let p = null; if (R.mode === 'libro') { const c = this.cols(), k = clamp(Math.floor((x - c.x0 + L.d.m) / c.st), L.col * c.per, L.col * c.per + c.per - 1), l = c.x0 + k * c.st; x = clamp(x, l + 1, l + c.cw - 2); y = clamp(y, c.top + 4, c.bot - 4); }
    for (const dx of [0, -24, -70, -150, -260]) if ((p = this.caret(x + dx, y))) break; if (!p) return;
    const t = document.createRange(); t.setStart(b.n, b.o); t.collapse(true); if (this.after(p, t)) this.put(b, p);
  },
  /* Primera línea con texto de una columna */
  line(k, r) {
    const c = this.cols(), l = c.x0 + k * c.st; for (let y = c.top + 8; y < c.bot; y += 12) { const a = this.caret(l + 2, y); if (!a) continue; const q = document.createRange(); q.setStart(a.n, a.o); q.setEnd(a.n, Math.min(a.n.length, a.o + 1)); const z = q.getClientRects(), w = z[z.length - 1]; if (!w || w.left < l - 4 || w.left > l + c.cw || (r && !this.after({ n: a.n, o: Math.min(a.n.length, a.o + 1) }, r))) continue; const e = this.caret(l + c.cw - 2, (w.top + w.bottom) / 2); return { a, e: e && (e.n !== a.n || e.o > a.o) ? e : { n: a.n, o: a.n.length } }; } return null;
  },
  async next() {
    if (this.nav || R.mode !== 'libro') return; this.nav = true; this.d = null; clearTimeout(this.t); this.t = 0;
    try {
      const r = this.range(), q = this.rect(r), c = this.cols(), b = { n: r.startContainer, o: r.startOffset }; let k = Math.floor((q.left - c.x0 + 1) / c.st) + 1, f = null;
      for (; k <= c.end && !f; k++) { const s = Math.floor(k / c.per); if (s !== L.col) L.set(s, false); f = this.line(k, r); }
      if (f) this.put(b, f.e);
      else { // la cita sigue en el tramo siguiente del libro: se recuerda lo elegido y se continúa
        const w = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT); let z = null; for (let n; (n = w.nextNode());) if (n.data.trim()) z = n; if (z) this.put(b, { n: z, o: z.data.trimEnd().length });
        const i = selInfo(), was = L.c; await L.turn(1); if (L.c === was) return; flow.classList.remove('anim'); L.set(0, false); for (let n = 0; n <= this.cols().end && !f; n++) { const s = Math.floor(n / c.per); if (s !== L.col) L.set(s, false); flow.classList.remove('anim'); f = this.line(n, null); }
        if (f) { this.pre = { text: i.text, page: i.page, h: i.h, n: f.a.n, o: f.a.o }; this.put(f.a, f.e); }
      }
      if ((P.tipsel || 0) < 3) { P.tipsel = (P.tipsel || 0) + 1; save('prefs'); toast('Sigue arrastrando la flecha para tomar más'); }
    } finally { this.nav = false; this.done(); }
  },
  done() { this.d = null; clearTimeout(this.t); this.t = 0; cancelAnimationFrame(this.raf); this.raf = 0; reader.classList.remove('gripping'); if (!hasSel() && this.sr) { const s = getSelection(); s.removeAllRanges(); try { s.addRange(this.sr); } catch (e) { return hideSel(); } } if (hasSel()) { snapSel(); showSel(); } else hideSel(); },
  /* En la vista PDF la hoja baja sola mientras la flecha esté cerca del borde */
  roll() { if (this.raf) return; const f = () => { this.raf = 0; const d = this.d; if (!d || !d.m || d.y < stage.clientHeight - 90) return; const r = this.range(), pg = n => +((n.parentElement.closest('[data-p]') || { dataset: {} }).dataset.p || 0); if (r && pg(r.endContainer) > pg(r.startContainer) + 1) return; pdfEl.scrollTop += clamp((d.y - stage.clientHeight + 90) / 9, 1.5, 9); this.to(d.x, Math.min(d.y, stage.clientHeight - 60)); this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f); }
};
Grip.el.innerHTML = '<span>Página siguiente</span>' + ic('ext');
Grip.el.addEventListener('pointerdown', e => {
  e.preventDefault(); const r = Grip.range(), q = r && Grip.rect(r); if (!q || Grip.nav) return; barT = Date.now(); try { Grip.el.setPointerCapture(e.pointerId); } catch (x) { /* puntero perdido */ }
  Grip.d = { id: e.pointerId, b: { n: r.startContainer, o: r.startOffset }, fx: e.clientX, fy: e.clientY, ox: q.right - e.clientX, oy: (q.top + q.bottom) / 2 - e.clientY, lh: q.height, x: q.right, y: (q.top + q.bottom) / 2, m: false };
});
Grip.el.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
Grip.el.addEventListener('click', e => e.stopPropagation());
addEventListener('pointermove', e => {
  const d = Grip.d; if (!d || e.pointerId !== d.id) return; if (!d.m && Math.hypot(e.clientX - d.fx, e.clientY - d.fy) < 6) return;
  if (!d.m) { d.m = true; reader.classList.add('gripping'); } d.x = e.clientX + d.ox; d.y = e.clientY + d.oy; Grip.el.style.transform = 'translate(' + (e.clientX - d.fx) + 'px,' + (e.clientY - d.fy) + 'px)'; const H = stage.clientHeight; Grip.to(d.x, d.y);
  if (R.mode === 'libro') { const edge = d.y > L.d.top + L.d.h - 6 || e.clientY > H - 16; if (edge && !Grip.t) Grip.t = setTimeout(() => Grip.next(), 420); else if (!edge && Grip.t) { clearTimeout(Grip.t); Grip.t = 0; } } else if (P.dir === 'v' && d.y > H - 90) Grip.roll();
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => {
  const d = Grip.d; if (!d || e.pointerId !== d.id) return; barT = Date.now(); if (d.m || n === 'pointercancel') return Grip.done();
  /* Un toque toma una línea más */
  const r = Grip.range(), y = d.y + d.lh * 1.35, bot = R.mode === 'libro' ? L.d.top + L.d.h : stage.clientHeight; if (y > bot) { if (R.mode === 'libro') return Grip.next(); pdfEl.scrollTop += 120; } const c = R.mode === 'libro' && Grip.cols(), k = c && Math.floor((d.x - c.x0 - 1) / c.st), was = r.toString().length;
  Grip.to(c ? c.x0 + k * c.st + c.cw - 2 : d.x, y > bot ? y - 120 : y); if (c && getSelection().toString().length <= was) for (let i = 1; i < 8 && Grip.range().toString().length <= was; i++) { if (y + i * 12 > bot) return Grip.next(); Grip.to(c.x0 + k * c.st + c.cw - 2, y + i * 12); } Grip.done();
});
