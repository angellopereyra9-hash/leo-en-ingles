'use strict';
/* Astra en el navegador (iPhone): hace el trabajo que en Android hace la parte nativa.
   Todo se guarda en este equipo (IndexedDB). Nada se envía a ningún servidor propio. */
(() => {
  const DB = 'arcana', ST = ['data', 'books', 'covers', 'shots', 'tr']; let db; const mem = {}, urls = { cover: {}, shot: {} }, blobs = {};
  const rq = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const os = (s, w) => db.transaction(s, w ? 'readwrite' : 'readonly').objectStore(s);
  // Safari en modo privado no guarda archivos (Blob) en su base de datos: ahí se guardan sus bytes
  const un = v => v && v.ab instanceof ArrayBuffer ? new Blob([v.ab], { type: v.type }) : v;
  const get = async (s, k) => un(await rq(os(s).get(k))), del = (s, k) => rq(os(s, 1).delete(k));
  const wr = (s, k, v) => new Promise((ok, no) => { const t = db.transaction(s, 'readwrite'); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('abort')); t.objectStore(s).put(v, k); });
  const put = async (s, k, v) => { try { try { await wr(s, k, v); } catch (e) { if (!(v instanceof Blob) || /quota/i.test(e.name)) throw e; await wr(s, k, { ab: await v.arrayBuffer(), type: v.type }); } } catch (e) { console.warn('guardar', s, e.name, e.message); throw new Error(/quota/i.test(e.name) ? 'no hay espacio libre en el iPhone' : 'no se pudo guardar en el iPhone'); } };
  const all = async s => { const o = {}; const t = os(s), [k, v] = await Promise.all([rq(t.getAllKeys()), rq(t.getAll())]); k.forEach((x, i) => o[x] = un(v[i])); return o; };
  const setUrl = (k, id, b) => { if (urls[k][id]) URL.revokeObjectURL(urls[k][id]); urls[k][id] = URL.createObjectURL(b); if (k === 'shot') blobs[id] = b; };
  const ev = (t, d) => window.__ev && window.__ev(t, d);

  /* ---- Google Drive: permiso de solo lectura, dura una hora ---- */
  const API = 'https://www.googleapis.com/drive/v3/files', FOLDER = 'application/vnd.google-apps.folder', GDOC = 'application/vnd.google-apps.document', HERE = location.origin + location.pathname.replace(/index\.html$/, '');
  const APPD = 'https://www.googleapis.com/auth/drive.appdata', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const cid = () => mem.oauth || window.ARCANA_CLIENT || '';
  const tok = () => { const a = mem.auth || {}; return a.t && a.exp > Date.now() ? a.t : null; };
  const save = (n, v) => { mem[n] = v; return put('data', n, v); };
  async function g(url) {
    const t = tok(); if (!t) throw new Error('login'); let r; for (let i = 0; i < 4; i++) { try { r = await fetch(url, { headers: { Authorization: 'Bearer ' + t } }); } catch (e) { throw new Error('no hay conexión a internet'); } if (r.ok) return r; if (r.status === 401) { await save('auth', Object.assign({}, mem.auth, { t: '' })); throw new Error('login'); } if (r.status !== 429 && r.status < 500) break; await new Promise(k => setTimeout(k, 1500 * (i + 1))); }
    const e = await r.text(); if (/accessNotConfigured|SERVICE_DISABLED/.test(e)) throw new Error('falta activar la Google Drive API en tu proyecto de Google Cloud'); throw new Error(r.status === 404 ? 'ese archivo ya no está en tu Drive' : 'Google Drive respondió ' + r.status);
  }
  async function list(q, f) { let o = [], n = ''; do { const j = await (await g(API + '?pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&orderBy=name_natural&q=' + encodeURIComponent(q) + '&fields=' + encodeURIComponent('nextPageToken,files(' + f + ')') + (n ? '&pageToken=' + encodeURIComponent(n) : ''))).json(); o = o.concat(j.files); n = j.nextPageToken || ''; } while (n); return o; }
  const safe = id => { if (!/^[\w-]+$/.test(id)) throw new Error('carpeta no válida'); return id; };
  const readable = (n, m) => m === 'application/pdf' || m === GDOC || /\.(pdf|txt|docx)$/i.test(n);
  async function tree(root) {
    const out = [], seen = new Set(), todo = [[safe(root), []]];
    while (todo.length) { const [id, path] = todo.shift(); if (seen.has(id) || seen.size > 600) continue; seen.add(id); for (const x of await list("'" + id + "' in parents and trashed=false", 'id,name,mimeType,size,modifiedTime,thumbnailLink')) { if (x.mimeType === FOLDER) todo.push([x.id, path.concat(x.name)]); else if (readable(x.name, x.mimeType)) out.push({ id: x.id, src: 'drive', name: x.mimeType === GDOC || (x.mimeType === 'application/pdf' && !/\.pdf$/i.test(x.name)) ? x.name + '.pdf' : x.name, mime: x.mimeType, size: +x.size || 0, mod: x.modifiedTime, folder: path, thumb: x.thumbnailLink || '' }); } }
    return out;
  }
  async function pull(url, head, onp, total) { const r = head ? await g(url) : await fetch(url); if (!r.ok) throw new Error('el servidor respondió ' + r.status); const n = +r.headers.get('content-length') || total || 0, rd = r.body && r.body.getReader && r.body.getReader(); if (!rd) return r.blob(); const c = []; let got = 0, last = 0; for (;;) { let z; try { z = await rd.read(); } catch (e) { throw new Error('no hay conexión a internet'); } const { done, value } = z; if (done) break; c.push(value); got += value.length; if (Date.now() - last > 250) { last = Date.now(); onp(got, n); } } return new Blob(c); }

  /* ---- Carátula: primera página del PDF ---- */
  let cq = Promise.resolve(); const wantCover = (id, name) => { if (!/\.pdf$/i.test(name) || urls.cover[id]) return; cq = cq.then(async () => { try { const b = await get('books', id); if (!b || urls.cover[id]) return; const d = await openDoc({ id, name, mime: 'application/pdf' }, { size: b.size }); try { const c = await d.bitmap(1, 420), j = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); c.width = c.height = 0; await put('covers', id, j); setUrl('cover', id, j); ev('cover', { id }); } finally { d.destroy(); } } catch (e) { /* queda la carátula dibujada */ } }); };

  /* ---- Pantallazo: vuelve a dibujar lo que se ve, porque Safari no deja capturar la pantalla ---- */
  function capture() {
    const st = document.getElementById('stage'), R0 = st.getBoundingClientRect(), k = Math.min(3, window.devicePixelRatio || 1), c = document.createElement('canvas'); c.width = Math.round(R0.width * k); c.height = Math.round(R0.height * k); const x = c.getContext('2d'); x.scale(k, k); x.translate(-R0.left, -R0.top);
    const lib = R.mode === 'libro', css = getComputedStyle(reader), vis = r => r.right > R0.left && r.left < R0.right && r.bottom > R0.top && r.top < R0.bottom && r.width > 0;
    x.fillStyle = lib ? css.getPropertyValue('--bg').trim() : '#1C1926'; x.fillRect(R0.left, R0.top, R0.width, R0.height);
    const root = lib ? flow : pdfEl;
    if (!lib) for (const pg of root.querySelectorAll('.pg')) { const r = pg.getBoundingClientRect(); if (!vis(r)) continue; x.fillStyle = '#fff'; x.fillRect(r.left, r.top, r.width, r.height); const cv = pg.querySelector('canvas'); if (cv && cv.width) x.drawImage(cv, r.left, r.top, r.width, r.height); const t = P.tone, bl = (m, col) => { x.globalCompositeOperation = m; x.fillStyle = col; x.fillRect(r.left, r.top, r.width, r.height); x.globalCompositeOperation = 'source-over'; }; if (t === 'bn') bl('saturation', '#888'); else if (t === 'noche') bl('difference', '#fff'); else if (t === 'sepia') bl('multiply', '#F0DFBC'); else if (t === 'color') bl('multiply', P.tint); }
    else for (const cv of root.querySelectorAll('canvas')) { const r = cv.getBoundingClientRect(); if (vis(r) && cv.width) x.drawImage(cv, r.left, r.top, r.width, r.height); }
    x.globalCompositeOperation = lib || P.tone === 'noche' ? 'source-over' : 'multiply'; for (const i of HL.items) { x.fillStyle = COLORS[i.m.color][0] + (lib || P.tone === 'noche' ? '6B' : '80'); for (const r of i.r.getClientRects()) if (vis(r)) x.fillRect(r.left, r.top, r.width, r.height); } x.globalCompositeOperation = 'source-over';
    if (lib) { // el texto se escribe palabra por palabra en su misma posición
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), rg = document.createRange(); x.textBaseline = 'alphabetic';
      for (let n; (n = w.nextNode());) { const pr = n.parentElement.getClientRects(); if (!Array.from(pr).some(vis)) continue; const cs = getComputedStyle(n.parentElement); x.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; x.fillStyle = cs.color; const op = getComputedStyle(n.parentElement.closest('p,h2') || n.parentElement).opacity; x.globalAlpha = +op || 1; const m = x.measureText('Hg'), as = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * .95, ds = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * .25;
        for (const q of n.data.matchAll(/\S+/g)) { rg.setStart(n, q.index); rg.setEnd(n, q.index + q[0].length); const rs = Array.from(rg.getClientRects()).filter(r => r.width > 0); if (!rs.some(vis)) continue; const by = r => r.top + (r.height - as - ds) / 2 + as; if (rs.length === 1) { x.fillText(q[0], rs[0].left, by(rs[0])); continue; } // palabra partida con guion al final de la línea
          let i = 0; for (const r of rs) { let j = i; while (j < q[0].length) { rg.setStart(n, q.index + j); rg.setEnd(n, q.index + j + 1); const z = Array.from(rg.getClientRects()).filter(t => t.width > 0).pop(); if (z && (Math.abs(z.top - r.top) > 4 || z.left < r.left - 2 || z.right > r.right + 30)) break; j++; } if (j > i && vis(r)) x.fillText(q[0].slice(i, j) + (j < q[0].length ? '-' : ''), r.left, by(r)); i = j; } } }
      x.globalAlpha = 1;
    }
    return new Promise(r => c.toBlob(b => { c.width = c.height = 0; r(b); }, 'image/jpeg', .9));
  }

  /* ---- Voz del iPhone ---- */
  const LOC = { es: ['es-MX', 'es-US', 'es-ES'], en: ['en-US', 'en-GB'], fr: ['fr-FR', 'fr-CA'], it: ['it-IT'], pt: ['pt-BR', 'pt-PT'], la: ['it-IT', 'es-ES'] }; let ut = null;
  const vs = () => window.speechSynthesis ? speechSynthesis.getVoices() : [], lg = v => v.lang.replace('_', '-');
  function speak(a) {
    if (!window.speechSynthesis) return ev('tts', { type: 'error', id: a.id }); speechSynthesis.cancel(); const u = ut = new SpeechSynthesisUtterance(a.text), l = LOC[a.lang] || [a.lang], v = vs().find(x => x.voiceURI === a.voice && lg(x).slice(0, 2) === a.lang) || l.map(z => vs().find(x => lg(x) === z)).find(Boolean) || vs().find(x => lg(x).slice(0, 2) === a.lang); u.lang = v ? lg(v) : l[0]; if (v) u.voice = v; u.rate = a.rate || 1;
    u.onend = () => { if (ut === u) ev('tts', { type: 'done', id: a.id }); }; u.onerror = e => { if (ut === u && !/cancel|interrupt/.test(e.error)) ev('tts', { type: 'error', id: a.id, msg: e.error === 'not-allowed' ? 'Toca Escuchar otra vez para activar la voz' : 'La voz del iPhone no respondió' }); }; speechSynthesis.speak(u);
  }
  const shareF = async (blob, name, type) => { const f = new File([blob], name, { type }); if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') throw e; } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); };

  /* ---- Traductor de Firefox ---- */
  const TL = 'https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models-v2/records', TC = 'https://firefox-settings-attachments.cdn.mozilla.net/';
  async function trPrepare(a) {
    const p = a.from + a.to, m = mem['trm-' + p]; if (m) return m; let d; try { d = (await (await fetch(TL + '?sourceLanguage=' + a.from + '&targetLanguage=' + a.to)).json()).data; } catch (e) { throw new Error('no se pudo llegar al servidor del traductor'); }
    const sets = {}; for (const r of d) { if (!/^3\.\d+$/.test(r.version) || /channel|!=/.test(r.filter_expression || '') || !r.attachment) continue; const k = r.architecture + r.version; (sets[k] = sets[k] || {})[r.fileType] = r; }
    const best = Object.values(sets).filter(s => s.model && (s.vocab || (s.srcvocab && s.trgvocab))).sort((x, y) => y.model.last_modified - x.model.last_modified)[0]; if (!best) throw new Error('no hay traductor para este idioma'); const fs = ['model', 'vocab', 'srcvocab', 'trgvocab', 'lex'].filter(t => best[t]), tot = fs.reduce((s, t) => s + best[t].attachment.size, 0); let done = 0;
    for (const t of fs) { const at = best[t].attachment, had = await get('tr', p + '/' + t); if (!had || had.size !== at.size) { let b; try { b = await pull(TC + at.location, false, n => ev('trprogress', { got: done + n, total: tot })); } catch (e) { throw new Error('el navegador no pudo descargar el traductor'); } if (b.size !== at.size) throw new Error('la descarga se cortó, inténtalo otra vez'); await put('tr', p + '/' + t, b); } done += at.size; ev('trprogress', { got: done, total: tot }); }
    const o = { files: fs.map(t => ({ type: t, hash: best[t].decompressedHash || '' })) }; await save('trm-' + p, o); return o;
  }

  let lock = null; const wake = async on => { try { if (on && lock && !lock.released) return; if (on && navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); else if (lock) { await lock.release(); lock = null; } } catch (e) { /* no disponible */ } };
  let reading = false, busyDl = false; document.addEventListener('visibilitychange', () => { if (!document.hidden && (reading || busyDl)) wake(true); });
  const M = {
    async ensure(a) { let b = await get('books', a.id); if (b) return { size: b.size }; if (a.src !== 'drive') throw new Error('ese libro ya no está en el iPhone, vuelve a agregarlo'); b = await pull(API + '/' + safe(a.id) + (a.mime === GDOC ? '/export?mimeType=application/pdf' : '?alt=media&supportsAllDrives=true'), true, (got, total) => ev('progress', { id: a.id, got, total }), a.size); if (a.size && a.mime !== GDOC && b.size !== a.size) throw new Error('la descarga se cortó, inténtalo otra vez'); await put('books', a.id, b); wantCover(a.id, a.name); return { size: b.size }; },
    async driveStatus() { return { on: !!cid() && !!(mem.auth && mem.auth.ever), client: !!cid(), fresh: !!tok(), sync: !!(mem.auth && mem.auth.sync), mail: !!(mem.auth && mem.auth.mail) }; },
    async driveClient(a) { await save('oauth', a.id); await save('auth', {}); },
    async driveLogin(a) { const s = Math.random().toString(36).slice(2) + Date.now().toString(36); await save('pend', { s, open: (a && a.open) || '', silent: !!(a && a.silent) }); location.href = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=' + encodeURIComponent(cid()) + '&redirect_uri=' + encodeURIComponent(HERE) + '&response_type=token&include_granted_scopes=true&scope=' + encodeURIComponent('https://www.googleapis.com/auth/drive.readonly' + (a && a.sync ? ' ' + APPD : '')) + (mem.auth && mem.auth.mail ? '&login_hint=' + encodeURIComponent(mem.auth.mail) : '') + (a && a.silent ? '&prompt=none' : '') + '&state=' + s; return new Promise(() => { }); },
    async driveCancel() { }, async driveLogout() { const t = tok(); await save('auth', {}); if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST' }).catch(() => { }); },
    async driveFolders(a) { return list("'" + safe(a.id) + "' in parents and trashed=false and mimeType='" + FOLDER + "'", 'id,name'); }, async sync(r) { return tree(r.id); },
    async covers(a) { for (const b of a.books) { if (urls.cover[b.id]) { ev('cover', { id: b.id }); continue; } if (b.thumb && tok()) { try { const r = await fetch(b.thumb.replace(/=s\d+$/, '=s600')); if (r.ok) { const j = await r.blob(); if (/^image/.test(j.type)) { await put('covers', b.id, j); setUrl('cover', b.id, j); ev('cover', { id: b.id }); continue; } } } catch (e) { /* se dibuja al descargar el libro */ } } wantCover(b.id, b.name); } },
    async free(a) { await del('books', a.id); }, async remove(a) { await del('books', a.id); await del('covers', a.id); delete urls.cover[a.id]; },
    async addFiles(a) { const out = []; for (const f of a.files) { if (!/\.(pdf|txt|docx)$/i.test(f.name)) continue; const path = (f.webkitRelativePath || '').split('/').slice(1, -1); let h = 5381, q = 52711; for (const c of f.name + f.size) { h = (h * 33 ^ c.charCodeAt(0)) >>> 0; q = (q * 31 + c.charCodeAt(0)) >>> 0; } const id = 'F' + h.toString(36) + q.toString(36); a.onp && a.onp(out.length + 1, a.files.length, f.name); await put('books', id, new Blob([await f.arrayBuffer()])); out.push({ id, src: 'file', name: f.name.normalize('NFC'), mime: f.type, size: f.size, mod: String(f.lastModified), folder: path, local: true }); } out.forEach(b => wantCover(b.id, b.name)); return out; },
    /* Archivo privado de sincronización */
    async syncGet(a) {
      const l = (await (await g(API + '?spaces=appDataFolder&orderBy=createdTime&pageSize=20&q=' + encodeURIComponent("name='astra-sync.json' and trashed=false") + '&fields=' + encodeURIComponent('files(id,md5Checksum)'))).json()).files; if (a.id && l.length === 1 && l[0].id === a.id && a.md5 && l[0].md5Checksum === a.md5) return { same: true };
      const o = []; for (const f of l) o.push({ id: f.id, md5: f.md5Checksum, text: await (await g(API + '/' + safe(f.id) + '?alt=media')).text() }); return { files: o };
    },
    async syncPut(a) {
      const t = tok(); if (!t) throw new Error('login'); const H = { Authorization: 'Bearer ' + t }; let r; const F = '&fields=' + encodeURIComponent('id,md5Checksum');
      try { if (a.id) r = await fetch(UP + '/' + safe(a.id) + '?uploadType=media' + F, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' }, body: a.text }); else { const b = 'astra' + Date.now().toString(36); r = await fetch(UP + '?uploadType=multipart' + F, { method: 'POST', headers: { ...H, 'Content-Type': 'multipart/related; boundary=' + b }, body: '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: 'astra-sync.json', parents: ['appDataFolder'] }) + '\r\n--' + b + '\r\nContent-Type: application/json\r\n\r\n' + a.text + '\r\n--' + b + '--' }); } } catch (e) { throw new Error('no hay conexión a internet'); }
      if (r.status === 401) throw new Error('login'); if (r.status === 403 && /insufficient/i.test(await r.clone().text())) throw new Error('permiso'); if (!r.ok) throw new Error('Google Drive respondió ' + r.status); const j = await r.json(); for (const x of a.extra || []) fetch(API + '/' + safe(x), { method: 'DELETE', headers: H }).catch(() => { }); return { id: j.id, md5: j.md5Checksum };
    },
    async have() { return rq(os('books').getAllKeys()); }, async awake(a) { busyDl = a.on; wake(reading || busyDl); },
    async reading(a) { reading = a.on; wake(reading || busyDl); }, async orient() { }, async bright(a) { let d = document.getElementById('dim'); if (!d) { d = document.createElement('div'); d.id = 'dim'; document.getElementById('stage').append(d); } d.style.opacity = a.v < 0 ? 0 : (1 - a.v) * .85; },
    async url(a) { if (/^https:/.test(a.url)) window.open(a.url, '_blank', 'noopener'); }, async copy(a) { await navigator.clipboard.writeText(a.text); },
    async share(a) { if (navigator.share) await navigator.share({ text: a.text }); else await M.copy(a); }, async sharefile(a) { await shareF(new Blob([a.text], { type: 'text/plain' }), a.name, 'text/plain'); },
    async shot(a) { const b = await capture(); await put('shots', a.id, b); setUrl('shot', a.id, b); return true; }, async delshot(a) { await del('shots', a.id); delete urls.shot[a.id]; }, async gallery(a) { const b = blobs[a.id]; if (!b) throw new Error('falta la imagen'); await shareF(b, a.name.replace(/[\\/:*?"<>|]/g, ' ') + '.jpg', 'image/jpeg'); return true; },
    async unlock() { if (window.speechSynthesis && !speechSynthesis.speaking) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } }, async speak(a) { speak(a); }, async hush() { ut = null; if (window.speechSynthesis) speechSynthesis.cancel(); },
    async voices(a) { return vs().filter(v => lg(v).slice(0, 2) === a.lang).map(v => ({ id: v.voiceURI, name: v.name + ', ' + lg(v) })); },
    async trStatus() { return { pairs: Object.keys(mem).filter(k => /^trm-/.test(k) && mem[k]).map(k => k.slice(4)) }; }, trPrepare, async trDelete(a) { delete mem['trm-' + a.pair]; await del('data', 'trm-' + a.pair); for (const t of ['model', 'vocab', 'srcvocab', 'trgvocab', 'lex']) await del('tr', a.pair + '/' + t); }
  };
  window.WN = {
    call: (m, a) => M[m] ? M[m](a) : Promise.reject(new Error('función desconocida')), load: n => mem[n] === undefined ? null : JSON.stringify(mem[n]), save: (n, t) => { save(n, JSON.parse(t)).catch(e => window.toast && toast(e.message)); }, url: (k, id) => urls[k][id] || '',
    slice: async (id, a, b) => { const x = await get('books', id); if (!x) throw new Error('falta el libro'); return x.slice(a, Math.min(b, x.size)).arrayBuffer(); }, tr: async (p, t) => (await get('tr', p + '/' + t)).arrayBuffer(), pending: null, installed: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
  };
  /* ---- Arranque ---- */
  (async () => {
    try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => ST.forEach(s => r.result.createObjectStore(s)); db = await rq(r); db.onversionchange = () => db.close(); Object.assign(mem, await all('data')); for (const [k, s] of [['cover', 'covers'], ['shot', 'shots']]) { const o = await all(s); for (const i in o) setUrl(k, i, o[i]); } }
    catch (e) { document.body.innerHTML = '<p style="color:#EFE6D4;font:18px/1.5 sans-serif;padding:20vh 28px;text-align:center">Astra necesita guardar datos en tu iPhone. Ábrela en Safari sin navegación privada.</p>'; return; }
    if (/access_token=|error=/.test(location.hash)) { const h = new URLSearchParams(location.hash.slice(1)), p = mem.pend || {}; history.replaceState(null, '', HERE); if (h.get('state') && h.get('state') === p.s) { if (h.get('access_token') && /drive\.readonly/.test(h.get('scope') || '')) { await save('auth', { t: h.get('access_token'), exp: Date.now() + (+h.get('expires_in') || 3600) * 1000 - 120000, ever: 1, sync: (h.get('scope') || '').includes(APPD), mail: (mem.auth || {}).mail || '' }); if (!p.silent) g('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)').then(r => r.json()).then(j => save('auth', Object.assign({}, mem.auth, { mail: j.user.emailAddress }))).catch(() => { }); WN.pending = { ok: true, open: p.open, silent: p.silent }; } else WN.pending = { ok: false, silent: p.silent, msg: h.get('error') === 'access_denied' ? 'no se dio el permiso en Google' : 'falta marcar la casilla para ver los archivos de Drive' }; await save('pend', {}); } }
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* opcional */ }
    for (const s of window.ARCANA_SCRIPTS) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = no; document.body.append(e); });
  })();
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') if (navigator.serviceWorker) {
    /* Se actualiza sola: busca versión nueva al abrir y al volver, y se recarga cuando no estás leyendo */
    let reg = null, last = 0; const look = () => { if (reg && navigator.onLine && Date.now() - last > 30000) { last = Date.now(); reg.update().catch(() => { }); } };
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; look(); }).catch(() => { });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); addEventListener('online', look);
    const go = () => { if (typeof flush === 'function') flush(); setTimeout(() => location.reload(), 350); }, free = () => typeof R !== 'undefined' && !R.open && $('#sheet').hidden && !Dl.on;
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data !== 'astra-nueva') return; if (e.ports[0]) e.ports[0].postMessage('ok'); if (typeof R === 'undefined' || free()) return go();
      if (!Dl.on) toast('Hay una versión nueva de Astra', 'Actualizar', go); const t = setInterval(() => { if (free()) { clearInterval(t); go(); } }, 1500);
    });
  }
})();
