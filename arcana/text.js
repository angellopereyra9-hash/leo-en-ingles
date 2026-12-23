'use strict';
/* Documento: abre el PDF por partes y reconstruye el texto en párrafos */
const nz = s => s.replace(/[\s\u00ad\u2010\u2011\uE000-]/g, '');
let workerURL = null;
async function openDoc(book, info) {
  if (/\.pdf$/i.test(book.name) || /pdf/.test(book.mime || '')) {
    if (!workerURL) { const t = await (await fetch('lib/pdf.worker.min.js')).text(); workerURL = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); }
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerURL;
    const tr = new pdfjsLib.PDFDataRangeTransport(info.size, null);
    tr.requestDataRange = (a, b) => {
      Native.slice(book.id, a, b).then(x => tr.onDataRange(a, new Uint8Array(x))).catch(() => { });
    };
    const task = pdfjsLib.getDocument({ range: tr, length: info.size, rangeChunkSize: 262144, disableAutoFetch: true, disableStream: true, useWorkerFetch: false, isOffscreenCanvasSupported: false, isEvalSupported: false, standardFontDataUrl: 'lib/standard_fonts/', verbosity: 0, maxImageSize: 40000000 });
    return new PdfDoc(await task.promise, task);
  }
  const buf = new Uint8Array(await Native.slice(book.id, 0, info.size));
  return new TextDoc(/\.docx$/i.test(book.name) ? docxText(buf) : decodeTxt(buf));
}
function decodeTxt(b) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); } }
function docxText(b) {
  const z = fflate.unzipSync(b, { filter: f => f.name === 'word/document.xml' }), x = new DOMParser().parseFromString(fflate.strFromU8(z['word/document.xml']), 'text/xml');
  return Array.from(x.getElementsByTagName('w:p')).map(p => Array.from(p.getElementsByTagName('*')).map(n => n.nodeName === 'w:t' ? n.textContent : n.nodeName === 'w:tab' || n.nodeName === 'w:br' ? ' ' : '').join('')).join('\n\n');
}

class BaseDoc {
  /* Une los párrafos cortados entre páginas: un párrafo pertenece a la página donde empieza */
  async flow(p) {
    if (this.fl.has(p)) return this.fl.get(p);
    const pr = this._flow(p); this.fl.set(p, pr);
    if (this.fl.size > 90) this.fl.delete(this.fl.keys().next().value);
    return pr;
  }
  async _flow(p) {
    let bl = (await this.blocks(p)).slice();
    if (p > 1 && await this.cont(p)) bl.splice(bl.findIndex(b => b.t === 'p'), 1);
    let k = -1; bl.forEach((b, i) => { if (b.t === 'p') k = i; });
    if (k >= 0) {
      let q = p + 1, b = bl[k];
      while (q <= this.total && q < p + 5 && await this.cont(q)) {
        const nb = (await this.blocks(q)).filter(x => x.t === 'p');
        b = Object.assign({}, b, { s: joinTxt(b.s, nb[0].s), im: (b.im || []).concat(nb[0].im || []) }); bl[k] = b;
        if (nb.length > 1) break; q++;
      }
    }
    return bl;
  }
  async cont(p) {
    if (p < 2 || p > this.total) return false;
    const cur = (await this.blocks(p)).filter(b => b.t !== 'fig'), f = cur[0];
    if (!f || f.t !== 'p') return false;
    const pv = (await this.blocks(p - 1)).filter(b => b.t !== 'fig' && b.t !== 'n'), l = pv[pv.length - 1];
    if (!l || l.t !== 'p') return false;
    const c = f.s.charAt(0), low = c !== c.toUpperCase();
    if (/[-\u00ad]$/.test(l.s) && low) return true;
    return !/[.!?…:»”")\]]\s*$/.test(l.s) && (low || !f.ind);
  }
  async sentences(p) { return splitSent((await this.flow(p)).filter(b => b.s && b.t !== 'fig').map(b => b.s)); }
  async text(p) { return (await this.blocks(p)).map(b => b.s || '').join(' ').replace(/\uE000/g, ''); }
}
function splitSent(list) {
  const out = [];
  for (const t of list) {
    const parts = t.replace(/\uE000/g, '').match(/[^.!?…]+[.!?…]+["»”’)\]]*\s*|[^.!?…]+$/g) || [t]; let acc = '';
    for (const x of parts) {
      acc += x;
      if (nz(acc).length < 22 || /\b(Sr|Sra|Dr|Dra|St|Sta|Sto|cap|pág|vol|núm|etc|p|ej|[A-ZÁÉÍÓÚ])\.\s*$/.test(acc)) continue;
      while (acc.length > 420) { let c = acc.lastIndexOf(',', 380); if (c < 80) c = acc.lastIndexOf(' ', 380); if (c < 80) break; out.push(acc.slice(0, c + 1).trim()); acc = acc.slice(c + 1); }
      out.push(acc.trim()); acc = '';
    }
    if (nz(acc)) out.push(acc.trim());
  }
  return out.filter(s => /[\p{L}\d]/u.test(s));
}
function joinTxt(a, b) {
  if (/[-\u00ad\u2010\u00ac]$/.test(a) && /^\p{Ll}/u.test(b)) return a.slice(0, -1) + b;
  return a.replace(/\s+$/, '') + ' ' + b;
}

class TextDoc extends BaseDoc {
  constructor(txt) {
    super(); this.kind = 'txt'; this.fl = new Map(); this.pages = [];
    txt = txt.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\n');
    const dense = (txt.match(/\n\s*\n/g) || []).length > txt.length / 6000;
    let cur = [], n = 0;
    let raw = (dense ? txt.split(/\n\s*\n+/) : txt.split('\n')).map(s => s.split('\n').reduce((a, b) => a ? joinTxt(a, b.trim()) : b.trim(), '').trim()).filter(Boolean);
    // Quita encabezados con número que se repiten en cada hoja y une el párrafo que cortaban
    const sg = s => s.length < 60 && /^\W*\d{1,4}\b|\b\d{1,4}\W*$/.test(s) ? plain(s).replace(/[^a-z]/g, '') : null, ct = {}; raw.forEach(s => { const k = sg(s); if (k !== null) ct[k] = (ct[k] || 0) + 1; });
    const lst = []; let cut = false; for (const s of raw) { const k = sg(s); if (k !== null && ct[k] > 4) { cut = true; continue; } const q = lst.length - 1; if (cut && q >= 0 && !/[.!?…:»”")]\s*$/.test(lst[q]) && /^[\p{Ll}]/u.test(s)) lst[q] = joinTxt(lst[q], s); else lst.push(s); cut = false; }
    for (const s of lst) {
      const h = s.length < 70 && !/[.,;:]$/.test(s) && (s === s.toUpperCase() && /\p{L}/u.test(s) || /^(cap[ií]tulo|chapter|chapitre|parte)\b/i.test(s));
      cur.push({ t: h ? 'h' : 'p', s, ind: true }); n += s.length;
      if (n > 2200) { this.pages.push(cur); cur = []; n = 0; }
    }
    if (cur.length || !this.pages.length) this.pages.push(cur.length ? cur : [{ t: 'p', s: 'Este documento no tiene texto.', ind: true }]);
    this.total = this.pages.length; this.scan = false;
  }
  async blocks(p) { return this.pages[p - 1] || []; }
  async cont() { return false; }
  async outline() { const o = []; this.pages.forEach((b, i) => b.forEach(x => { if (x.t === 'h') o.push({ t: x.s, p: i + 1, d: 0 }); })); return o; }
  destroy() { }
}

class PdfDoc extends BaseDoc {
  constructor(pdf, task) { super(); this.kind = 'pdf'; this.pdf = pdf; this.task = task; this.total = pdf.numPages; this.fl = new Map(); this.ln = new Map(); this.bl = new Map(); this.img = new Map(); this.scan = false; this.ocr = true; this.withImages = false; }
  destroy() { try { this.task.destroy(); } catch (e) { /* ya cerrado */ } }
  reset() { this.fl.clear(); this.bl.clear(); }
  lru(m, k, f, n) { if (m.has(k)) return m.get(k); const v = f(); m.set(k, v); if (m.size > n) m.delete(m.keys().next().value); return v; }
  lines(p) { return this.lru(this.ln, p, () => this._lines(p), 120); }
  async _lines(p) {
    if (p < 1 || p > this.total) return { L: [], w: 1, h: 1 };
    const pg = await this.pdf.getPage(p), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
    let it = [];
    for (const i of tc.items) {
      if (i.str === undefined) continue;
      const m = pdfjsLib.Util.transform(vp.transform, i.transform), h = Math.hypot(m[2], m[3]);
      if (Math.abs(m[1]) > h * .3 && i.str.trim()) continue;
      it.push({ s: i.str, x: m[4], y: m[5], h, w: i.width });
    }
    if (this.withImages) {
      const big = await this.images(p);
      const med = it.filter(i => i.s.trim()).map(i => i.h).sort((a, b) => a - b); const mh = med[med.length >> 1] || 12;
      for (const b of big.all) if (!b.big && b.h < mh * 2.4 && b.w < mh * 14 && b.h > 3) {
        const o = { s: '\uE000', x: b.x, y: b.y + b.h * .82, h: mh, w: b.w, im: b };
        let at = it.findIndex(i => i.s.trim() && Math.abs(i.y - o.y) < mh * .6 && i.x >= b.x - 1);
        if (at < 0) { at = it.map(i => i.s.trim() && Math.abs(i.y - o.y) < mh * .6).lastIndexOf(true); at = at < 0 ? -1 : at + 1; }
        if (at >= 0) it.splice(at, 0, o);
      }
    }
    const L = []; let c = null;
    for (const i of it) {
      if (!i.s) continue;
      const blank = !i.s.trim();
      if (c && Math.abs(i.y - c.y) < .55 * Math.max(i.h, c.h) && (i.x >= c.x1 - c.h * 1.2 || blank)) {
        if (!blank && i.x - c.x1 > .16 * c.h && !/\s$/.test(c.s) && !/^\s/.test(i.s)) c.s += ' ';
        c.s += i.s; if (i.im) c.im.push(i.im);
        if (!blank) { c.x1 = Math.max(c.x1, i.x + i.w); if (i.h > c.h * 1.3 && c.n < 3) c.h = i.h; c.n += i.s.length; }
      } else if (!blank) { c = { s: i.s, x0: i.x, x1: i.x + i.w, y: i.y, h: i.h, n: i.s.length, im: i.im ? [i.im] : [] }; L.push(c); }
    }
    for (let k = 0; k < L.length - 1; k++) if (L[k].s.trim().length === 1 && /\p{Lu}/u.test(L[k].s) && L[k].h > L[k + 1].h * 1.6) { L[k + 1].s = L[k].s.trim() + L[k + 1].s; L[k + 1].x0 = L[k].x0; L[k + 1].cap = 1; L.splice(k, 1); }
    L.forEach(l => l.s = l.s.replace(/\u0000/g, '').replace(/\s+/g, ' ').trim());
    return { L: L.filter(l => l.s), w: vp.width, h: vp.height };
  }
  blocks(p) { return this.lru(this.bl, p, () => this._blocks(p), 120); }
  async _blocks(p) {
    if (this.scan && !this.ocr) return [{ t: 'full', p }];
    const { L, w, h } = await this.lines(p); let im = [];
    if (this.withImages) { im = (await this.images(p)).all.filter(b => b.big); if (im.length && im.some(b => b.w * b.h > w * h * .7) && L.reduce((a, l) => a + l.s.length, 0) < 160) return [{ t: 'full', p }]; im = im.filter(b => b.w * b.h <= w * h * .7); }
    if (!L.length) return this.withImages && (await this.images(p)).any ? [{ t: 'full', p }] : [];
    const sig = l => plain(l.s).replace(/[^a-z]/g, ''), near = (await Promise.all([p - 2, p - 1, p + 1, p + 2].map(q => this.lines(q)))).map(x => x.L);
    const byY = A => A.slice().sort((m, n) => m.y - n.y), T = new Set(), B = new Set(); near.forEach(N => { const Y = byY(N); Y.slice(0, 2).forEach(l => T.add(sig(l))); Y.slice(-2).forEach(l => B.add(sig(l))); });
    const num = l => /^[\W_]*(p[áa]g(ina)?\.? *)?(\d{1,4}|[ivxlc]{1,6})[\W_]*$/i.test(l.s);
    let R = L.slice(); const edge = (l, S) => num(l) || (l.s.length < 90 && sig(l).length > 3 && S.has(sig(l))), Y = byY(R), out0 = new Set();
    for (let k = 0; k < 2; k++) { const a = Y[k], z = Y[Y.length - 1 - k]; if (a && a.y < h * .16 && edge(a, T)) out0.add(a); if (z && z !== a && z.y > h * .82 && edge(z, B)) out0.add(z); }
    R = R.filter(l => !out0.has(l));
    if (R.length === 1 && num(R[0])) R = [];
    const cnt = {}, xs = {}; let tot = 0;
    for (const l of R) { const k = Math.round(l.h * 2) / 2; cnt[k] = (cnt[k] || 0) + l.s.length; tot += l.s.length; if (l.s.length > 28) { const x = Math.round(l.x0 / 3) * 3; xs[x] = (xs[x] || 0) + 1; } }
    const body = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || 12;
    const left = +(Object.keys(xs).sort((a, b) => xs[b] - xs[a])[0] || (R[0] ? R[0].x0 : 0)), ends = R.filter(l => l.s.length > 28).map(l => l.x1).sort((a, b) => a - b), right = ends.length ? ends[Math.floor(ends.length * .85)] : w * .85;
    const gaps = []; for (let i = 1; i < R.length; i++) { const g = R[i].y - R[i - 1].y; if (g > 0 && g < body * 3) gaps.push(g); } gaps.sort((a, b) => a - b); const gap = gaps[gaps.length >> 1] || body * 1.25, W = right - left;
    const out = []; let b = null, pr = null;
    for (const l of R) {
      const big = l.h > body * 1.16, sm = l.h < body * .87 && l.y > h * .5, cen = Math.abs((l.x0 + l.x1) / 2 - (left + right) / 2) < W * .05 && l.x1 - l.x0 < W * .8 && l.x0 > left + body;
      const caps = l.s.length < 90 && l.s === l.s.toUpperCase() && /\p{L}{3}/u.test(l.s);
      const t = (big && l.s.length < 160) || (caps && (cen || l.x1 - l.x0 < W * .8)) ? 'h' : cen ? 'c' : sm ? 'n' : 'p';
      const ind = l.x0 > left + body * .55, dy = pr ? l.y - pr.y : 0;
      let nw = !b || t !== b.t || dy > gap * 1.5 || dy < -body;
      if (b && dy < -body && t === 'p' && b.t === 'p' && !ind) nw = /[.!?:»”]$/.test(pr.s) && pr.x1 < right - W * .1;
      if (!nw && t === 'p') { const pi = pr.x0 > left + body * .55; if (ind && !pi && !l.cap) nw = true; else if (pr.x1 < right - W * .14 && /[.!?:»”…]$/.test(pr.s)) nw = true; else if (/^[-–—•·]\s?\p{Lu}/u.test(l.s) && /[.!?:»”…]$/.test(pr.s)) nw = true; else if (/[.!?:»”…]$/.test(pr.s) && ind && pi && b.k > 1) nw = true; }
      if (nw && b && t === 'p' && b.t === 'p' && dy > -body && dy < gap * 2.2 && /^\p{Ll}/u.test(l.s) && (/[-\u00ad]$/.test(pr.s) || !/[.!?:»”…]$/.test(pr.s))) nw = false;
      if (!nw && t === 'n' && /^[\[(]?\d+[\])]?[ .]/.test(l.s)) nw = true;
      if (nw) { b = { t, s: l.s, ind: ind || (pr && dy > gap * 1.5), y: l.y, k: 1, im: l.im.slice() }; out.push(b); } else { b.s = joinTxt(b.s, l.s); b.k++; b.im = b.im.concat(l.im); }
      pr = l;
    }
    for (const f of im) { const at = out.findIndex(x => x.y > f.y + f.h * .5); const o = { t: 'fig', b: f, p, y: f.y }; at < 0 ? out.push(o) : out.splice(at, 0, o); }
    out.forEach(x => (x.im || []).forEach(i => i.p = p));
    return out;
  }
  images(p) { return this.lru(this.img, p, () => this._images(p), 200); }
  async _images(p) {
    if (p < 1 || p > this.total) return { all: [], any: false };
    const pg = await this.pdf.getPage(p), vp = pg.getViewport({ scale: 1 }), ol = await pg.getOperatorList(), O = pdfjsLib.OPS, U = pdfjsLib.Util;
    let m = vp.transform.slice(), st = [], r = [], paths = 0;
    const add = t => { const a = U.applyTransform([0, 0], t), b = U.applyTransform([1, 1], t), c = U.applyTransform([1, 0], t), d = U.applyTransform([0, 1], t); const x0 = Math.max(0, Math.min(a[0], b[0], c[0], d[0])), x1 = Math.min(vp.width, Math.max(a[0], b[0], c[0], d[0])), y0 = Math.max(0, Math.min(a[1], b[1], c[1], d[1])), y1 = Math.min(vp.height, Math.max(a[1], b[1], c[1], d[1])); if (x1 - x0 > 2 && y1 - y0 > 2) r.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); };
    for (let i = 0; i < ol.fnArray.length; i++) {
      const f = ol.fnArray[i], a = ol.argsArray[i];
      if (f === O.save) st.push(m); else if (f === O.restore) m = st.pop() || m; else if (f === O.transform) m = U.transform(m, a);
      else if (f === O.paintFormXObjectBegin) { st.push(m); if (a && a[0]) m = U.transform(m, a[0]); } else if (f === O.paintFormXObjectEnd) m = st.pop() || m;
      else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject || f === O.paintJpegXObject) add(m);
      else if (f === O.constructPath) paths++;
    }
    // Une trozos contiguos de una misma imagen
    let ch = true; while (ch && r.length < 400) { ch = false; for (let i = 0; i < r.length && !ch; i++) for (let j = i + 1; j < r.length; j++) { const A = r[i], B = r[j]; if (A.h < 24 && B.h < 24 && A.w < 60) continue; if (A.x < B.x + B.w + 2 && B.x < A.x + A.w + 2 && A.y < B.y + B.h + 2 && B.y < A.y + A.h + 2) { const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y); r[i] = { x, y, w: Math.max(A.x + A.w, B.x + B.w) - x, h: Math.max(A.y + A.h, B.y + B.h) - y }; r.splice(j, 1); ch = true; break; } } }
    r.forEach(b => { b.big = b.w * b.h > vp.width * vp.height * .012 && b.h > 34 && b.w > 34; b.p = p; b.full = b.w * b.h > vp.width * vp.height * .7; });
    return { all: r, any: r.length > 0 || paths > 3 };
  }
  async bitmap(p, width) {
    const pg = await this.pdf.getPage(p), v1 = pg.getViewport({ scale: 1 }), s = Math.min(width / v1.width, Math.sqrt(6e6 / (v1.width * v1.height))), vp = pg.getViewport({ scale: s }), c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await pg.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp }).promise; c.k = s; return c;
  }
  /* ¿Es un libro escaneado? ¿El texto reconocido es legible? */
  async probe() {
    const ps = [.2, .4, .6, .8].map(f => clamp(Math.round(this.total * f), 1, this.total)); let full = 0, ok = 0, all = 0, sample = '', chars = 0;
    for (const p of new Set(ps)) {
      const { L } = await this.lines(p), t = L.map(l => l.s).join(' '); sample += ' ' + t; chars += t.length;
      if ((await this.images(p)).all.some(b => b.full)) full++;
      for (const w of t.split(' ')) { all++; if (/^[¿¡("«“]*\p{L}[\p{Ll}]*[,.;:!?)"»”]*$|^\d+[.,]?$/u.test(w) && !/[ſ]/.test(w)) ok++; }
    }
    const n = new Set(ps).size;
    this.scan = full >= n / 2; this.hasText = chars > 60 * n; this.quality = all ? ok / all : 0;
    this.lang = this.hasText ? guessLang(sample) : 'es'; return this;
  }
  async outline() {
    const o = await this.pdf.getOutline(), out = []; if (!o) return out;
    const walk = async (a, d) => { for (const i of a) { if (out.length > 400) return; let p = 0; try { let ds = i.dest; if (typeof ds === 'string') ds = await this.pdf.getDestination(ds); if (ds && ds[0]) p = (typeof ds[0] === 'number' ? ds[0] : await this.pdf.getPageIndex(ds[0])) + 1; } catch (e) { /* destino roto */ } if (p && i.title) out.push({ t: i.title.trim(), p, d }); if (i.items && d < 2) await walk(i.items, d + 1); } };
    await walk(o, 0); return out;
  }
}

/* Localiza un texto dentro de lo que se ve en pantalla */
class Index {
  constructor(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); this.nodes = []; const ni = [], of = []; let s = '';
    for (let n; (n = w.nextNode());) { const k = this.nodes.push(n) - 1, d = n.data; for (let i = 0; i < d.length; i++) { const c = d.charCodeAt(i); if (c === 32 || c === 160 || c === 10 || c === 9 || c === 13 || c === 173 || c === 45 || c === 0x2010 || c === 0x2011 || c === 0xE000) continue; s += d[i]; ni.push(k); of.push(i); } }
    this.s = s; this.ni = ni; this.of = of;
  }
  range(a, b) { const r = document.createRange(); r.setStart(this.nodes[this.ni[a]], this.of[a]); r.setEnd(this.nodes[this.ni[b]], this.of[b] + 1); return r; }
  all(q) { const o = []; if (!q) return o; for (let i = this.s.indexOf(q); i >= 0 && o.length < 200; i = this.s.indexOf(q, i + 1)) o.push(i); return o; }
}
