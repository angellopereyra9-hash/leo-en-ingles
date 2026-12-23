'use strict';
/* Reconoce autor, título y categoría a partir de la carpeta y del nombre del archivo */
const AUTHORS = [
  [/papus/, 'Papus', 'Magia'], [/el[ií]phas|\blevi\b/, 'Éliphas Lévi', 'Magia'], [/blavat|\bhpb\b/, 'Helena Blavatsky', 'Teosofía'],
  [/crowley/, 'Aleister Crowley', 'Magia'], [/\bl[u]l+io\b|\bllull\b|\blull\b/, 'Raimundo Lulio', 'Filosofía'],
  [/grinberg/, 'Jacobo Grinberg', 'Psicología y conciencia'], [/kardec/, 'Allan Kardec', 'Espiritismo'], [/fortune/, 'Dion Fortune', 'Magia'],
  [/agrippa/, 'Cornelio Agrippa', 'Magia'], [/mirandola/, 'Pico della Mirandola', 'Filosofía'], [/trismegis/, 'Hermes Trismegisto', 'Hermetismo y alquimia'],
  [/paracels/, 'Paracelso', 'Hermetismo y alquimia'], [/goethe/, 'Johann Wolfgang von Goethe', 'Literatura'], [/cayse|cayce/, 'Edgar Cayce', 'Espiritismo'],
  [/filostrato/, 'Filóstrato', 'Filosofía'], [/apolonio de tiana/, 'Apolonio de Tiana', 'Filosofía'], [/postel/, 'Guillaume Postel', 'Hermetismo y alquimia'],
  [/austin osman|osman spare/, 'Austin Osman Spare', 'Magia'], [/flamel/, 'Nicolas Flamel', 'Hermetismo y alquimia'], [/samael|aun weor/, 'Samael Aun Weor', 'Magia'],
  [/scovel|\bshinn\b/, 'Florence Scovel Shinn', 'Desarrollo personal'], [/jodorowsky/, 'Alejandro Jodorowsky', 'Tarot'], [/\bwaite\b/, 'Arthur Edward Waite', 'Tarot'],
  [/pollack|78 grados/, 'Rachel Pollack', 'Tarot'], [/moises de leon/, 'Moisés de León', 'Cábala'], [/nehuni?a|nehnia/, 'Nehunia ben Hakaná', 'Cábala'],
  [/\bjung\b/, 'Carl Gustav Jung', 'Psicología y conciencia'], [/\bfreud\b/, 'Sigmund Freud', 'Psicología y conciencia'], [/nietzsche/, 'Friedrich Nietzsche', 'Filosofía'],
  [/castaneda/, 'Carlos Castaneda', 'Psicología y conciencia'], [/gurdjieff/, 'George Gurdjieff', 'Filosofía'], [/rudolf steiner/, 'Rudolf Steiner', 'Teosofía'], [/regardie/, 'Israel Regardie', 'Magia'],
  [/giordano bruno/, 'Giordano Bruno', 'Filosofía'], [/\bplaton\b/, 'Platón', 'Filosofía'], [/aristoteles/, 'Aristóteles', 'Filosofía'], [/krishnamurti/, 'Jiddu Krishnamurti', 'Filosofía']
];
const CATS = [
  [/tarot/, 'Tarot'], [/cabala|kabal|kabbal|zohar|sefer|bahir|yetzir/, 'Cábala'], [/hermet|esmeralda|alquim|flamel|jeroglif/, 'Hermetismo y alquimia'],
  [/biblia|evangel|coran|teolog/, 'Religión'], [/psico|cerebro|concienc|mente|chaman|medita|neuro/, 'Psicología y conciencia'], [/teosof/, 'Teosofía'],
  [/espirit(us|ismo)/, 'Espiritismo'], [/magia|magic|ritual|hechiz|sigil|picatrix|ocult|esoter/, 'Magia'], [/filosof|etica|dignidad/, 'Filosofía'], [/novela|cuento|poe(ma|sia)|fausto/, 'Literatura']
];
/* Nombres de archivo recortados o confusos: título corregido a mano */
const FIX = {
  'dehominisdignita00pico': ['De hominis dignitate'], 'pico della mirandola (1)': ['Pico della Mirandola (copia)'], 'pico della mirandola': ['Pico della Mirandola'],
  'zohar el libro del esplendor moises de leon': ['Zohar, el libro del esplendor'], 'eliphas levi la clave de los grandes mis': ['La Clave de los Grandes Misterios'],
  'dion fortune amor y sexo segun el oculti': ['Amor y sexo según el ocultismo'], 'blavatsky, helena - instrucciones esotericas logia blavatsky (12-2017)': ['Instrucciones Esotéricas'],
  'biblia cee con marcadores': ['Biblia CEE', null, 'Religión'], 'sefer ha bahir rav nehnia ben hakan': ['Sefer HaBahir'], 'la magia de los sigilos fraterud': ['La Magia de los Sigilos'],
  'ilide.info m 119 el arbol de las particulas': ['El árbol de las partículas'], 'agrippa cornelio filosofia oculta volume': ['Filosofía Oculta (volumen)'],
  'agrippa cornelio filosofia oculta volume (1)': ['Filosofía Oculta (volumen 1)'], 'agrippa cornelio filosofia oculta volume (2)': ['Filosofía Oculta (volumen 2)'], 'cornelio agrippa filosofia oculta': ['Filosofía Oculta'],
  'pdfcoffee.com aleister crowley libro cuatro partes i ii iii magick en teoria y practica 4 pdf free': ['Libro Cuatro: Magick en teoría y práctica'], 'crowley libro ley': ['El Libro de la Ley'], 'aleister crowley liber 777': ['Liber 777'],
  'pdfcoffee.com picatrix libro de hechizos 5 pdf free': ['Picatrix, libro de hechizos'], '243 filostrato vida de apolonio de tiana': ['Vida de Apolonio de Tiana'], 'egday cayse muchas moradas': ['Muchas moradas (escaneado)']
};
const spaced = s => s.replace(/\.(pdf|txt|docx|epub)$/i, '').replace(/_?(?:_|\+|%)20/g, ' ').replace(/[_+]/g, ' ').replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2').replace(/([a-záéíóúñ])-(?=[a-záéíóúñ])/gi, '$1 ').replace(/\s+/g, ' ').trim();
function tidyFolder(f) {
  f = spaced(f).replace(/^\d+\s*[.)-]\s*/, '');
  const small = /^(de|del|la|las|el|los|y|e|von|van|della|di|da)$/i;
  return f.split(' ').map((w, i) => i && small.test(w) ? w.toLowerCase() : (w === w.toUpperCase() && w.length > 3 || w === w.toLowerCase()) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w).join(' ');
}
function firstAuthor(txt) {
  let best = null, pos = 1e9;
  for (const a of AUTHORS) { const m = a[0].exec(txt); if (m && m.index < pos) { pos = m.index; best = a; } }
  return best;
}
/* Títulos conocidos, para archivos sueltos que no traen el autor en el nombre */
const TITLES = [[/chamanes de mexico|cerebro consciente|teoria sintergica|creaciones de la existencia|yo como idea|fluir sin el yo|luz angelmatica|construccion de la realidad|experiencia interna|conquista del templo|cantos de ignorancia|cristales de la galaxia|potencial transferido|psicofisiologia del poder|en busca del ser|retorno a la luz|sabor de la iluminacion|meditacion auto|vehiculo de las transformaciones|fundamentos de la experiencia|espacio y la conciencia|vision extra|alla de los lenguajes|fuerza vital del cielo/, 'Jacobo Grinberg'], [/isis sin velo|doctrina secreta|voz del silencio|clave de la teosofia/, 'Helena Blavatsky'], [/cabala mistica|autodefensa psiquica|problem of purity/, 'Dion Fortune'], [/alta magia|claviculas|gran arcano|historia de la magia|grandes mis|libro de los esplendores/, 'Éliphas Lévi'], [/corpus hermeticum|tablas? (de )?esmeralda/, 'Hermes Trismegisto'], [/hominis|900 tesis|discurso de la dignidad/, 'Pico della Mirandola'], [/liber 777|libro de la ley|magia en teoria|magick/, 'Aleister Crowley'], [/muchas moradas/, 'Edgar Cayce'], [/cosas ocultas/, 'Guillaume Postel'], [/tarot y kabala/, 'Samael Aun Weor'], [/fausto/, 'Johann Wolfgang von Goethe'], [/zohar/, 'Moisés de León'], [/picatrix/, 'Picatrix'], [/libro del placer/, 'Austin Osman Spare'], [/sefer|yetzira/, 'Sefer Yetzirah'], [/biblia/, 'Biblia']];
function detect(b) {
  const base = spaced(b.name), pb = plain(base), folders = (b.folder || []).slice().reverse();
  let hit = firstAuthor(pb), author = hit && hit[1];
  if (!author) {
    const m = /^([A-ZÁÉÍÓÚÑ][\wáéíóúñü.]+(?: [A-ZÁÉÍÓÚÑa-z][\wáéíóúñü.]*){1,3}) - /.exec(base.replace(/^\d+ - /, ''));
    if (m && !/^(El|La|Los|Las|Un|Una|The|Libro|Tomo|Manual|Curso|Guia|Historia)\b/i.test(m[1]) && !/\d/.test(m[1])) author = m[1];
  }
  if (!author) for (const f of folders) { hit = firstAuthor(plain(spaced(f))); if (hit) { author = hit[1]; break; } }
  if (!author) { const h = TITLES.find(t => t[0].test(pb.replace(/-/g, ' '))); if (h && !folders.length) author = h[1]; }
  if (!author) author = folders.length ? tidyFolder(folders[folders.length - 1]) : 'Sin autor';
  // Título
  let t = base.replace(/^(pdfcoffee\.com|ilide\.info|dokumen\.\w+|vdoc\.\w+)[ -]*/i, '').replace(/labibliotecaesoterica\.com/i, '')
    .replace(/[ -]*(pdf[ -]*)*pdf[ -]*free$/i, '').replace(/\[[^\]]*\]/g, ' ').replace(/[ -]+pr [0-9a-f]{12,}$/i, '').replace(/ compress(ed)?$/i, '').replace(/ \(\d\)$/, m => m).replace(/^\d{2,}[ -]+(?=\D)/, '').replace(/^\d{1,2}\s*-\s*/, '');
  const known = AUTHORS.find(a => a[1] === author);
  const parts = t.split(/ - |, (?=[A-ZÁÉÍÓÚ])/).map(x => x.trim()).filter(Boolean);
  if (parts.length > 1 && known) { const rest = parts.filter(p => !(known[0].test(plain(p)) && p.split(' ').length <= 5)); if (rest.length) t = rest.join(' - '); }
  if (known) {
    const toks = plain(author).split(' ').filter(x => x.length > 3).concat({ 'Helena Blavatsky': ['hpb'], 'Raimundo Lulio': ['llull'], 'Johann Wolfgang von Goethe': ['johann', 'wolfgang'], 'Edgar Cayce': ['egday', 'cayse'], 'Nicolas Flamel': [], 'Dion Fortune': ['dion'], 'Allan Kardec': [], 'Éliphas Lévi': ['levi'], 'Hermes Trismegisto': ['hermes', 'trismegistro'], 'Alejandro Jodorowsky': [] }[author] || []);
    let w = t.split(' '); const isA = x => toks.includes(plain(x).replace(/[^a-z]/g, ''));
    while (w.length > 1 && isA(w[0])) w.shift();
    while (w.length > 1 && isA(w[w.length - 1])) w.pop();
    if (w.length) t = w.join(' ');
  }
  t = t.replace(/\bv ?(\d+)$/i, 'vol. $1').replace(/\bVolume\b/i, 'vol.').replace(/^[\s.,-]+|[\s,-]+$/g, '').replace(/\.{1,2}$/, '').replace(/\s+/g, ' ');
  if (t === t.toLowerCase() || t === t.toUpperCase()) { t = t.toLowerCase(); t = t.charAt(0).toUpperCase() + t.slice(1); }
  if (!t) t = base;
  t = t.charAt(0).toUpperCase() + t.slice(1);
  // Categoría
  const hay = plain(t + ' ' + base); let cat = null;
  for (const c of CATS.slice(0, 2)) if (c[0].test(hay)) { cat = c[1]; break; }
  if (!cat && known) cat = known[2];
  if (!cat) for (const c of CATS) if (c[0].test(hay + ' ' + plain((b.folder || []).join(' ')))) { cat = c[1]; break; }
  const fx = FIX[plain(base).replace(/-/g, ' ').replace(/\s+/g, ' ').trim()] || FIX[pb.trim()];
  if (fx) { t = fx[0]; cat = fx[2] || cat; }
  return { title: t, author, cat: cat || 'Otros' };
}
let BOOKS = [], BYID = {};
function rebuild() {
  BOOKS = []; BYID = {};
  for (const b of S.lib.books) {
    const o = Object.assign({}, b, detect(b), S.meta[b.id] || {});
    BYID[b.id] = o; if (!o.hidden) BOOKS.push(o);
  }
  BOOKS.sort((a, b) => plain(a.title).localeCompare(plain(b.title), 'es', { numeric: true }));
}
function groups(key) {
  const m = new Map();
  for (const b of BOOKS) { if (!m.has(b[key])) m.set(b[key], []); m.get(b[key]).push(b); }
  if (key === 'author') for (const [n, l] of m) { const o = (S.prefs.bo || {})[n]; if (o) { const i = b => { const k = o.indexOf(b.id); return k < 0 ? 1e6 : k; }; m.set(n, l.map((b, k) => [b, k]).sort((x, y) => i(x[0]) - i(y[0]) || x[1] - y[1]).map(x => x[0])); } }
  return m;
}
function orderedAuthors() {
  const names = Array.from(groups('author').keys()).sort((a, b) => plain(a).localeCompare(plain(b), 'es'));
  if (S.prefs.sort === 'mio') { const o = S.prefs.order, i = n => { const k = o.indexOf(n); return k < 0 ? 1e6 : k; }; return names.map((n, k) => [n, k]).sort((a, b) => i(a[0]) - i(b[0]) || a[1] - b[1]).map(x => x[0]); }
  if (S.prefs.sort === 'reciente') { const last = {}; for (const b of BOOKS) { const p = S.prog[b.id]; last[b.author] = Math.max(last[b.author] || 0, p ? p.last : 0); } return names.map((n, k) => [n, k]).sort((a, b) => last[b[0]] - last[a[0]] || a[1] - b[1]).map(x => x[0]); }
  return names;
}
const pct = id => { const p = S.prog[id]; return p ? clamp(Math.round(100 * p.page / Math.max(1, p.total)), 1, 100) : 0; };
const reading = () => Object.keys(S.prog).filter(id => !S.prog[id].off && BYID[id]).sort((a, b) => S.prog[b].last - S.prog[a].last);
const notesOf = id => S.marks.filter(m => m.book === id).length;
