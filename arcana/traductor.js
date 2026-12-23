'use strict';
/* Traductor sin conexión (modelos de Firefox). Trabaja en segundo plano y recuerda lo traducido de cada libro */
const TRL = { fr: 'francés', en: 'inglés', it: 'italiano', pt: 'portugués' };
/* Letras que el modelo no conoce salen como bytes sueltos (<0xC3><0xA8> es «è»): se vuelven a armar */
const unByte = s => s.replace(/(?:<0x[0-9A-F]{2}>)+/g, h => new TextDecoder().decode(Uint8Array.from(h.match(/[0-9A-F]{2}(?=>)/g), b => parseInt(b, 16)))).replace(/\uFFFD/g, '');
const WK = `const U=${unByte};let x={},T={};onmessage=e=>{const m=e.data;try{let r=null;
if(m.t==='init'){new Function('exports','require','__dirname',m.js)(x,()=>({readFileSync:()=>new Uint8Array(m.wasm)}),'')}
else if(m.t==='load'){if(!T[m.pair]){const f={};for(const k in m.files)f[k]=x.verifyAndDecompress(new Uint8Array(m.files[k]),m.hash[k]);const s=f.vocab||f.srcvocab;T[m.pair]=new x.Translator(f.model,s,f.trgvocab||s,f.lex||null)}}
else r=m.text.split('\\n').map(p=>{for(const c of m.chain)p=p.trim()?U(T[c].translate_long(p)):p;return p}).join('\\n');
postMessage({id:m.id,r})}catch(err){postMessage({id:m.id,e:String(err&&err.message||err)})}}`;
const Tr = {
  w: null, n: 0, cb: {}, ok: {}, mem: null, book: null, dirty: 0,
  can(l) { return !!TRL[l]; },
  chain(l) { return l === 'en' ? ['enes'] : [l + 'en', 'enes']; },
  post(m, tf) { return new Promise((ok, no) => { m.id = ++this.n; this.cb[m.id] = [ok, no]; this.w.postMessage(m, tf || []); }); },
  async have(l) { try { const s = await Native.call('trStatus'); return this.chain(l).every(p => s.pairs.includes(p)); } catch (e) { return false; } },
  /* Descarga (una vez) y enciende el traductor */
  ready(l) { return this.ok[l] || (this.ok[l] = this._ready(l).catch(e => { delete this.ok[l]; throw e; })); },
  async _ready(l) {
    const metas = {}; for (const p of this.chain(l)) metas[p] = await Native.call('trPrepare', { from: p.slice(0, 2), to: p.slice(2) });
    if (!this.w) {
      const w = this.w = new Worker(URL.createObjectURL(new Blob([WK], { type: 'text/javascript' })));
      w.onmessage = e => { const c = this.cb[e.data.id]; if (!c) return; delete this.cb[e.data.id]; e.data.e ? c[1](new Error(e.data.e)) : c[0](e.data.r); };
      w.onerror = () => { const c = this.cb; this.off(); Object.values(c).forEach(x => x[1](new Error('el traductor se detuvo'))); };
      const [js, wasm] = await Promise.all([fetch('lib/fx/fx.js').then(r => r.text()), fetch('lib/fx/fx.wasm').then(r => r.arrayBuffer())]); await this.post({ t: 'init', js, wasm }, [wasm]);
    }
    for (const p of this.chain(l)) {
      const files = {}, hash = {}; for (const f of metas[p].files) { files[f.type] = await Native.tr(p, f.type); hash[f.type] = f.hash || undefined; }
      try { await this.post({ t: 'load', pair: p, files, hash }, Object.values(files)); } catch (e) { fire('trDelete', { pair: p }); throw new Error('el archivo del traductor llegó dañado, inténtalo otra vez'); }
    }
  },
  off() { if (this.w) this.w.terminate(); this.w = null; this.ok = {}; this.cb = {}; },
  key(s) { const t = nz(s); let h = 5381, g = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h = (h * 33 ^ c) >>> 0; g = (g * 31 + c) >>> 0; } return h.toString(36) + g.toString(36); },
  store() { if (this.book !== R.book.id) { this.flush(); this.book = R.book.id; this.mem = Native.load('tr-' + this.book, {}); for (const k in this.mem) if (/0x[0-9A-F]{2}/.test(this.mem[k])) { delete this.mem[k]; this.dirty = 1; } } return this.mem; },
  flush() { if (this.dirty && this.book) { clearTimeout(this.tm); Native.save('tr-' + this.book, this.mem); this.dirty = 0; } },
  async text(s, l) {
    s = s.replace(/\uE000/g, '').trim(); if (!/\p{L}/u.test(s)) return s; const m = this.store(), id = this.book, k = this.key(s); if (m[k]) return m[k];
    await this.ready(l); const out = await this.post({ t: 'tr', text: s, chain: this.chain(l) });
    if (this.book === id) { m[k] = out; this.dirty = 1; clearTimeout(this.tm); this.tm = setTimeout(() => this.flush(), 3000); } return out;
  },
  /* Párrafos de una página, ya en español */
  async page(p) { const o = [], f = await R.doc.flow(p); for (const b of f) { if (!R.doc) return o; if (f.length > 1 && !$('#busy').hidden && /^Traduciendo/.test($('#busy').innerText.trim())) busy('Traduciendo la página… ' + Math.round(100 * o.length / f.length) + ' %'); o.push(b.s && b.t !== 'fig' ? Object.assign({}, b, { es: await this.text(b.s, R.doc.lang) }) : b); } return o; }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) Tr.flush(); });
Native.on('trprogress', d => { const t = 'Descargando el traductor, solo esta vez… ' + Math.round(100 * d.got / Math.max(1, d.total)) + ' %'; if (!$('#busy').hidden) busy(t); const e = $('#tr-st'); if (e) e.textContent = t; });
/* Pide permiso antes de la primera descarga */
async function trStart(l) {
  if (Tr.ok[l] || await Tr.have(l)) return true; const mb = l === 'en' ? 25 : 50;
  return new Promise(ok => { const el = Sheet.open('<h3>Traducir del ' + TRL[l] + ' al español</h3><p class="dim">La primera vez se descarga el traductor de Firefox, unos ' + mb + ' MB. Después funciona sin internet y tus libros no salen de tu equipo.</p><div class="row2"><button class="btn" data-n>Ahora no</button><button class="btn gold" data-y>Descargar</button></div>', 'dialog', () => ok(false)); el.querySelector('[data-n]').onclick = () => Sheet.close(); el.querySelector('[data-y]').onclick = () => { Sheet.onclose = null; Sheet.close(); ok(true); }; });
}
const gTr = (t, l) => fire('url', { url: 'https://translate.google.com/?sl=' + (l || 'auto') + '&tl=es&op=translate&text=' + encodeURIComponent(t.slice(0, 1500)) });
/* Menú de traducción del libro */
function openTr() {
  const l = R.doc.lang; if (l === 'es') return toast('Este libro ya está en español');
  if (!Tr.can(l)) return Sheet.open('<h3>Este libro está en ' + (LANGN[l] || 'otro idioma').toLowerCase() + '</h3><p class="dim">El traductor de la app funciona con francés, inglés, italiano y portugués. Para este idioma, mantén presionado un texto y elige Traducir: se abrirá en el Traductor de Google. También puedes tocar una palabra para ver su significado.</p>');
  if (!R.doc.hasText) return toast('Este libro es un escaneo sin texto, no se puede traducir');
  if (R.mode === 'pdf') return trPage();
  const o = [['no', 'Original', 'El texto en ' + TRL[l]], ['es', 'En español', 'Solo la traducción'], ['dos', 'Los dos', 'Cada párrafo con su traducción debajo']], el = Sheet.open('<h3>Idioma de lectura</h3><div class="menu">' + o.map(x => '<button data-v="' + x[0] + '">' + ic(x[0] === R.tr ? 'saved' : 'lang') + '<span>' + x[1] + '<br><small class="dim">' + x[2] + '</small></span>' + (x[0] === R.tr ? '<span style="margin-left:auto;color:var(--gold)">Elegido</span>' : '') + '</button>').join('') + '</div><p class="dim" style="font-size:14px;margin-top:12px">Es una traducción automática: sirve para comprender, pero puede fallar en términos antiguos o esotéricos.</p>');
  el.onclick = async e => { const b = e.target.closest('[data-v]'); if (!b) return; Sheet.close(); setTr(b.dataset.v); };
}
async function setTr(v) {
  if (v === R.tr) return; if (v !== 'no' && !await trStart(R.doc.lang)) return; Voz.stop(); Auto.stop(); setUI(false); const old = R.tr, d = R.doc;
  if (v !== 'no' && d.scan && !d.ocr) { d.ocr = true; d.trOcr = true; d.reset(); } else if (v === 'no' && d.trOcr) { d.ocr = d.trOcr = false; d.reset(); }
  R.tr = v; R.q = ''; CH = v === 'no' ? 6 : 1; S.prog[R.book.id].tr = v; save('prog');
  try { busy(v === 'no' ? 'Volviendo al original…' : 'Traduciendo la página…'); await L.go({ p: R.page, force: true }); } catch (e) { if (R.doc !== d) return; R.tr = old; CH = old === 'no' ? 6 : 1; S.prog[R.book.id].tr = old; toast('No se pudo traducir: ' + e.message); await L.go({ p: R.page, force: true }); } finally { busy(null); drawBars(); }
}
/* Vista PDF: la página original no se toca, la traducción sale en un panel */
async function trPage() {
  const l = R.doc.lang, p = R.page, d = R.doc; if (!await trStart(l)) return; setUI(false);
  const el = Sheet.open('<h3>Página ' + p + ' en español</h3><p class="dim" id="tr-st">Traduciendo…</p><div id="tr-tx" class="trtx"></div>'), was = d.ocr; if (d.scan && !d.ocr) { d.ocr = true; d.reset(); }
  try { for (const b of await d.flow(p)) { if (!$('#tr-tx') || R.doc !== d) break; if (!b.s || b.t === 'fig') continue; const t = await Tr.text(b.s, l); if ($('#tr-tx')) $('#tr-tx').insertAdjacentHTML('beforeend', '<p' + (b.t === 'h' ? ' class="h"' : '') + '>' + esc(t) + '</p>'); } if ($('#tr-st')) $('#tr-st').textContent = $('#tr-tx').children.length ? 'Traducción automática' : 'Esta página no tiene texto para traducir'; }
  catch (e) { if ($('#tr-st')) $('#tr-st').textContent = 'No se pudo traducir: ' + e.message; } finally { if (was !== d.ocr) { d.ocr = was; d.reset(); } }
}
/* Traducción de un texto seleccionado */
async function trText(t, x, color) {
  const l = R.doc.lang; if (!Tr.can(l)) return gTr(t, l); if (!await trStart(l)) return;
  const el = Sheet.open('<h3>Traducción</h3><p class="dim" style="font:italic 400 16px/1.5 var(--read);max-height:20vh;overflow:auto">' + esc(t) + '</p><p id="tr-st" class="trone">Traduciendo…</p><div class="row2"><button class="btn" data-c hidden>' + ic('copy') + 'Copiar</button><button class="btn gold" data-g hidden>' + ic('saved') + 'Guardar los dos</button></div>');
  try { const r = await Tr.text(t, l); if (!$('#tr-st')) return; $('#tr-st').textContent = r; el.querySelectorAll('[hidden]').forEach(b => b.hidden = false); el.querySelector('[data-c]').onclick = () => copyText(r); el.querySelector('[data-g]').onclick = () => { Sheet.close(); const m = addMark(x, P.color); m.es = r; save('marks'); }; } catch (e) { if ($('#tr-st')) $('#tr-st').textContent = 'No se pudo traducir: ' + e.message; }
}
/* Repara lo que se guardó con el fallo de las letras con tilde */
(() => { const f = s => { for (let i = 0; i < 4 && /0x[0-9A-F]{2}/.test(s); i++) s = unByte(s); return s; }; let a = 0, b = 0; for (const m of S.marks) if (m.es && /<0x/.test(m.es)) { m.es = f(m.es); a = 1; } for (const w of S.words) if (w.def && /<0x/.test(w.def)) { w.def = f(w.def); b = 1; } if (a) save('marks'); if (b) save('words'); })();
