'use strict';
/* Base: utilidades, almacenamiento y puente con Android */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = ms => new Promise(r => setTimeout(r, ms));
const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fecha(ts) {
  const d = new Date(ts);
  return d.getDate() + ' ' + MESES[d.getMonth()] + ' ' + d.getFullYear() + ', ' +
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);

const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  authors: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.4 4-6.5 8-6.5s7.200 2.100 8 6.500"/>',
  cats: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500l7.360 12.750H4.640zM12 20.500L4.640 7.750h14.720z" stroke-width="1.300"/>',
  saved: '<path d="M7 4h10v16l-5-3.500L7 20z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.500-3.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 3.500L20 15M20 20v-5h-5"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>',
  camera: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.400"/>',
  toc: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  voice: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z"/><path d="M15.500 9a4.500 4.500 0 0 1 0 6M18.200 6.500a8 8 0 0 1 0 11"/>',
  auto: '<path d="M12 4v13M7 12.500l5 5 5-5M6 21h12"/>',
  rotate: '<rect x="8" y="3.500" width="8" height="13" rx="1.500"/><path d="M4 15.500c0 3 3 5 7 5M20 15.500c0 2-1.300 3.600-3.500 4.400M9 18.500l2.200 2L9 22.500"/>',
  notes: '<path d="M14.500 5.500l4 4L9 19H5v-4z"/><path d="M12.500 7.500l4 4"/>',
  fast: '<path d="M4 6l7 6-7 6zM12 6l7 6-7 6z"/>',
  play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>', trash: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l1 13h8l1-13"/>',
  share: '<path d="M12 15V4M8 7.500L12 4l4 3.500M6 12v8h12v-8"/>', copy: '<rect x="8" y="8" width="11" height="12" rx="1.500"/><path d="M5 16V4h11"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4 4"/>', grip: '<path d="M5 9h14M5 15h14"/>',
  dots: '<circle cx="12" cy="5.500" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="18.500" r="1"/>',
  down: '<path d="M12 4v11M7.500 11l4.500 4.500L16.500 11M5 20h14"/>', cloud: '<path d="M7 18.500a4.200 4.200 0 0 1-.4-8.400 5.600 5.600 0 0 1 10.800.900A3.800 3.800 0 0 1 17 18.500z"/>',
  folder: '<path d="M3.500 6h6l2 2.500h9V19h-17z"/>', dict: '<path d="M5 4.500h11.500A2.500 2.500 0 0 1 19 7v13H7.500A2.500 2.500 0 0 1 5 17.500zM5 17.500A2.500 2.500 0 0 1 7.500 15H19"/><path d="M9.500 11.500L12 6.500l2.500 5M10.400 9.800h3.200"/>',
  lang: '<path d="M3.500 6h9M8 4v2M11 6c-.8 4-3.500 7-7 8.500M5.500 9c1 2.300 3.300 4.500 6 5.500"/><path d="M12 20l4-10 4 10M13.300 17h5.400"/>',
  sort: '<path d="M4 7h12M4 12h8M4 17h4M17 11v8M14 16l3 3 3-3"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  chev: '<path d="M5 15.500l7-7 7 7"/>', ext: '<path d="M6 5.500l6 6 6-6M6 12.500l6 6 6-6"/>',
  ia: '<path d="M12 3.500c.9 4.600 3.900 7.600 8.500 8.500-4.600.900-7.600 3.900-8.500 8.500-.9-4.600-3.900-7.600-8.500-8.500 4.600-.9 7.600-3.900 8.500-8.500z"/>',
  move: '<path d="M3.500 12h17M7 8.500L3.500 12 7 15.500M17 8.500l3.500 3.500-3.500 3.500"/>',
  image: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.800"/><path d="M4 17l5-5 4 4 3-3 4 4"/>'
};
const ic = n => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>';

/* ---- Puente ---- */
const VER = '1.16';
const A = window.Android || null, WEB = !A && window.WN ? window.WN : null; // WEB: versión para iPhone
const Native = {
  cbs: {}, n: 0,
  call(m, args) {
    return new Promise((ok, no) => {
      const id = 'c' + (++this.n);
      this.cbs[id] = [ok, no];
      if (A) A.call(m, JSON.stringify(args || {}), id);
      else if (WEB) WEB.call(m, args || {}).then(ok, e => no(new Error(e && e.message || e)));
      else if (window.MockNative) window.MockNative(m, args || {}).then(ok, e => no(new Error(e.message || e)));
      else no(new Error('No disponible en el navegador'));
    });
  },
  load(name, def) {
    try {
      const t = A ? A.load(name) : WEB ? WEB.load(name) : localStorage.getItem('arcana.' + name);
      return t ? JSON.parse(t) : def;
    } catch (e) { return def; }
  },
  save(name, val) {
    const t = JSON.stringify(val);
    if (A) A.save(name, t); else if (WEB) WEB.save(name, t); else try { localStorage.setItem('arcana.' + name, t); } catch (e) { /* sin espacio */ }
  },
  slice: (id, a, b) => WEB ? WEB.slice(id, a, b) : fetch('/file/' + encodeURIComponent(id) + '?a=' + a + '&b=' + b).then(r => r.arrayBuffer()),
  tr: (p, t) => WEB ? WEB.tr(p, t) : fetch('/tr/' + p + '/' + t).then(r => r.arrayBuffer()),
  url: (k, id, v) => WEB ? WEB.url(k, id) : '/' + k + '/' + encodeURIComponent(id) + (v ? '?v=' + v : ''),
  handlers: {}, on(t, f) { (this.handlers[t] = this.handlers[t] || []).push(f); },
  emit(t, d) { (this.handlers[t] || []).forEach(f => f(d)); }
};
window.__cb = (id, err, res) => { const c = Native.cbs[id]; if (!c) return; delete Native.cbs[id]; err ? c[1](new Error(err)) : c[0](res); };
window.__ev = (t, d) => Native.emit(t, d);
const fire = (m, a) => Native.call(m, a).catch(() => { });

/* ---- Estado ---- */
const S = {
  lib: Native.load('library', { root: null, books: [], synced: 0 }),
  meta: Native.load('meta', {}),
  prog: Native.load('progress', {}),
  marks: Native.load('marks', []),
  words: Native.load('words', []),
  shots: Native.load('shots', []),
  secs: Native.load('sections', []),
  dict: Native.load('dictcache', {}),
  prefs: Object.assign({
    sort: 'az', order: [], mode: 'libro', dir: 'v', zoom: 1,
    fs: 21, font: 'lit', lh: 1.6, mg: 7, just: true, weight: 400, ls: 0, bionic: false, bi: 4, bt: 75,
    theme: 'leo', bg: '#000000', fg: '#F3E3C8', sang: false, bo: {},
    tone: 'original', tint: '#F3E3C0', contrast: 1, bright: -1, warm: 0, ruler: false,
    orient: 'auto', anim: true, speed: 30, wpm: 280, tapword: true, color: 'oro', rate: 1, voice: ''
  }, Native.load('prefs', {}))
};
const timers = {};
function save(k) {
  if ((k === 'marks' || k === 'secs' || k === 'words' || k === 'prefs' || k === 'meta') && typeof Sy !== 'undefined' && !Sy.busy) Sy.soon(8000);
  const f = { lib: 'library', meta: 'meta', prog: 'progress', marks: 'marks', words: 'words', shots: 'shots', secs: 'sections', dict: 'dictcache', prefs: 'prefs' }[k];
  clearTimeout(timers[k]);
  timers[k] = setTimeout(() => { timers[k] = 0; Native.save(f, S[k]); }, 250);
}
function flush() { for (const k in timers) if (timers[k]) { clearTimeout(timers[k]); timers[k] = 0; save(k); clearTimeout(timers[k]); timers[k] = 0; Native.save({ lib: 'library', meta: 'meta', prog: 'progress', marks: 'marks', words: 'words', shots: 'shots', secs: 'sections', dict: 'dictcache', prefs: 'prefs' }[k], S[k]); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
window.addEventListener('pagehide', flush);

const COLORS = { oro: ['#F2C14E', 'Dorado'], rosa: ['#F07FA0', 'Rosa'], verde: ['#7CC78B', 'Verde'], azul: ['#6FB1EE', 'Azul'], violeta: ['#B391F0', 'Violeta'] };

/* ---- Avisos y hojas ---- */
let toastT;
function toast(msg, act, fn) {
  const t = $('#toast');
  t.innerHTML = '<span>' + esc(msg) + '</span>' + (act ? '<button>' + esc(act) + '</button>' : '');
  t.hidden = false;
  if (act) t.querySelector('button').onclick = () => { t.hidden = true; fn(); };
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, act ? 5000 : 2600);
}
Native.on('aviso', t => toast(t));
const Sheet = {
  open(html, cls, onclose) {
    const s = $('#sheet'); s.className = 'sheet-wrap ' + (cls || ''); s.hidden = false;
    const n = $('#sheet-in'); n.onclick = n.oninput = n.onchange = n.onkeydown = null; n.innerHTML = html; $('#sheet-in').scrollTop = 0; this.onclose = onclose;
    return $('#sheet-in');
  },
  close() { if ($('#sheet').hidden) return false; $('#sheet').hidden = true; const f = this.onclose; this.onclose = null; if (f) f(); return true; }
};
function ask(title, msg, yes, fn, danger) {
  const el = Sheet.open('<h3>' + esc(title) + '</h3><p class="dim">' + esc(msg) + '</p><div class="row2"><button class="btn" data-n>Cancelar</button><button class="btn ' + (danger ? 'bad' : 'gold') + '" data-y>' + esc(yes) + '</button></div>', 'dialog');
  el.querySelector('[data-n]').onclick = () => Sheet.close();
  el.querySelector('[data-y]').onclick = () => { Sheet.close(); fn(); };
}
