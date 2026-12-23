'use strict';
/* Significado de palabras: Wikcionario en español (se guarda para leer sin conexión) + diccionario inglés incluido */
const LANGS = { es: 'español', en: 'ingles', fr: 'frances', la: 'latin', pt: 'portugues', it: 'italiano' };
const LANGN = { es: 'Español', en: 'Inglés', fr: 'Francés', la: 'Latín', pt: 'Portugués', it: 'Italiano' };
const STOP = {
  es: 'de la que el en los se del las por con una su para como más pero sus este entre está cuando muy sin sobre también hasta hay donde quien desde todo nos durante ese esta son es lo un'.split(' '),
  en: 'the of and to in that is was for it with as his on be at by this had not are but from or have an they which you were her all she there would their we him been has when who will'.split(' '),
  fr: 'de la le et les des en un du une que est pour qui dans par plus pas au sur ne se ce il sont avec son aux ou cette été mais comme'.split(' '),
  la: 'et in est non ad ut quod cum sed ex per qui quae hoc sunt enim si ab autem esse eius vel sicut quia ergo atque'.split(' '),
  pt: 'de que não do da em um para com uma os no se na por mais as dos como mas ao ele das seu sua ou quando muito nos já eu também só pelo pela'.split(' '),
  it: 'di che la il un per non in una sono con si da come ma del nel alla della più anche questo gli dei le'.split(' ')
};
function guessLang(t) {
  const w = plain(t).split(/[^a-z]+/).slice(0, 4000), c = {}; for (const x of w) c[x] = (c[x] || 0) + 1;
  let best = 'es', bs = 0; for (const l in STOP) { let s = 0; for (const x of STOP[l]) s += c[plain(x)] || 0; if (s > bs) { bs = s; best = l; } }
  return best;
}
function parseWik(html, lang) {
  const d = new DOMParser().parseFromString(html, 'text/html'), secs = []; let cur = null, head = '';
  const root = d.querySelector('.mw-parser-output') || d.body;
  const walk = n => {
    for (const e of n.children) {
      const h = e.matches('h2,h3,h4,h5') ? e : e.classList.contains('mw-heading') ? e.querySelector('h2,h3,h4,h5') : null;
      if (h) { const t = h.textContent.trim(); if (h.tagName === 'H2') { cur = { lang: plain(t), defs: [] }; secs.push(cur); head = ''; } else head = t; continue; }
      if (e.tagName === 'DL' && cur) {
        for (const dd of e.children) {
          if (dd.tagName !== 'DD' || cur.defs.length > 7) continue;
          const c = dd.cloneNode(true); let base = '';
          const links = Array.from(dd.querySelectorAll('a')).filter(a => !a.closest('ul') && !a.closest('.definicion-impropia'));
          if (dd.querySelector('.definicion-impropia') && links.length) base = (links[links.length - 1].getAttribute('title') || '').replace(/ \(la página no existe\)/, '');
          const syn = Array.from(dd.querySelectorAll('ul li')).map(x => x.textContent.trim()).find(x => /^Sin[óo]nimo/.test(x));
          c.querySelectorAll('ul,style,sup,table,dl').forEach(x => x.remove());
          const t = c.textContent.replace(/\s+/g, ' ').trim();
          if (t && t.length > 1) cur.defs.push({ k: head, t, base, syn: syn ? syn.replace(/^[^:]*:\s*/, '').replace(/\.$/, '') : '' });
        }
      } else if (e.tagName === 'DIV' || e.tagName === 'SECTION') walk(e);
    }
  };
  walk(root);
  const ok = secs.filter(s => s.defs.length);
  return ok.find(s => s.lang.startsWith(plain(LANGS[lang]))) || (lang === 'es' ? null : ok.find(s => s.lang.startsWith('espanol'))) || ok[0] || null;
}
async function wik(word, lang) {
  const r = await fetch('https://es.wiktionary.org/w/api.php?action=parse&prop=text&format=json&formatversion=2&disableeditsection=1&disabletoc=1&disablelimitreport=1&redirects=1&origin=*&page=' + encodeURIComponent(word));
  const j = await r.json(); if (j.error) { if (j.error.code === 'missingtitle') return null; throw new Error(j.error.code || 'red'); }
  return parseWik(j.parse.text, lang);
}
async function meaning(raw, lang) {
  const w = raw.toLowerCase().replace(/[’`]/g, "'"), key = lang + ':' + w;
  if (S.dict[key]) return S.dict[key];
  const out = { w, lang, defs: [], base: '' };
  if (lang === 'en' && window.DICT) {
    const g = [w, w.replace(/'s$/, ''), w.replace(/s$/, ''), w.replace(/ed$/, ''), w.replace(/ed$/, 'e'), w.replace(/ing$/, ''), w.replace(/ing$/, 'e')].find(x => window.DICT[x]);
    if (g) out.defs.push({ k: 'Traducción', t: window.DICT[g], syn: '' });
  }
  let net = true;
  try {
    let s = await wik(w, lang);
    if (!s && raw !== w) s = await wik(raw.charAt(0).toUpperCase() + w.slice(1), lang);
    if (!s && lang === 'es') for (const v of [w.replace(/(ar|er|ir|ndo)(me|te|se|lo|la|le|nos|los|las|les)$/, '$1').replace(/ándo/, 'ando').replace(/iéndo/, 'iendo'), w.replace(/ísimo?s?$/, 'o'), w.replace(/mente$/, ''), w.replace(/es$/, ''), w.replace(/s$/, '')]) { if (v !== w && v.length > 2) { s = await wik(v, lang); if (s) { out.base = v; break; } } }
    if (s) {
      const f = s.defs.find(d => d.base);
      if (f && f.base && f.base.toLowerCase() !== w && s.defs.every(d => d.base)) {
        out.base = f.base; const s2 = await wik(f.base, lang);
        if (s2) out.defs.push(...s2.defs.slice(0, 5)); out.form = f.t;
      } else out.defs.push(...s.defs.slice(0, 6));
    }
  } catch (e) { net = false; }
  if (out.defs.length && net) {
    S.dict[key] = out; const ks = Object.keys(S.dict); if (ks.length > 4000) ks.slice(0, 500).forEach(k => delete S.dict[k]); save('dict');
  }
  out.offline = !net; return out;
}
