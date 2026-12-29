/* Lectura en voz alta: la voz se genera en el equipo con cualquier libro, y el texto se pinta al ritmo del audio */
window.Voz = function (X) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var WEB = 'https://angellopereyra9-hash.github.io/leo-en-ingles/';
  var BASE = (location.protocol === 'file:' ? WEB : './') + 'voz/', VER = '1', NUEVO = { 'motor.js': '2' };
  function ver(n) { return NUEVO[n] || VER; }
  var MB = {  'ort.wasm': 10.6, 'fonemas.js': 1.3, 'ort.js': .15, 'motor.js': .01 };
  var RATES = [.7, .85, 1, 1.15, 1.3], NAMES = { mujer: 'Mujer', calida: 'Mujer cálida', hombre: 'Hombre', joven: 'Hombre joven', grave: 'Hombre grave', neutra: 'Neutra' }, CORTO = { calida: 'Cálida', joven: 'Joven', grave: 'Grave' }, A = window.Android || null;

  /* ---------- Archivos de la voz: se bajan una vez y quedan guardados ---------- */
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (ok, no) {
      var r = indexedDB.open('leo-voz', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('f'); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
    });
    return dbp;
  }
  function leer(k) {
    return db().then(function (d) {
      return new Promise(function (ok) { var q = d.transaction('f').objectStore('f').get(k); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ok(null); }; });
    }).catch(function () { return null; });
  }
  function guardar(k, v) {
    return db().then(function (d) {
      return new Promise(function (ok) { var t = d.transaction('f', 'readwrite'); t.objectStore('f').put(v, k); t.oncomplete = t.onerror = t.onabort = function () { ok(); }; });
    }).catch(function () { });
  }
  function bajar(n, avance) {
    return fetch(BASE + n + '?v=' + ver(n)).then(function (r) {
      if (!r.ok) throw new Error('red');
      if (!r.body || !r.body.getReader) return r.arrayBuffer();
      var rd = r.body.getReader(), parts = [], got = 0;
      return (function sig() {
        return rd.read().then(function (x) {
          if (x.done) { var u = new Uint8Array(got), p = 0; parts.forEach(function (c) { u.set(c, p); p += c.length; }); return u.buffer; }
          parts.push(x.value); got += x.value.length; avance(got); return sig();
        });
      })();
    });
  }
  // Trae los archivos que falten; informa el avance total
  function traer(names) {
    var res = {};
    return Promise.all(names.map(function (n) { return leer(n + '@' + ver(n)).then(function (v) { if (v) res[n] = v; }); })).then(function () {
      var faltan = names.filter(function (n) { return !res[n]; }), tot = 0, hecho = {};
      faltan.forEach(function (n) { tot += (MB[n] || (/onnx$/.test(n) ? 32 : .01)) * 1e6; });
      return Promise.all(faltan.map(function (n) {
        return bajar(n, function (g) {
          hecho[n] = g; var s = 0; for (var k in hecho) s += hecho[k];
          if (tot > 2e6) estado('Descargando la voz… ' + Math.min(99, Math.round(100 * s / tot)) + ' %');
        }).then(function (b) { res[n] = b; return guardar(n + '@' + ver(n), b); });
      }));
    }).then(function () { return res; });
  }

  /* ---------- Motor (trabaja aparte para que la pantalla no se trabe) ---------- */
  var M = { w: null, voz: null, n: 0, cb: {}, p: null, pv: null };
  function pide(m, tr) {
    return new Promise(function (ok, no) {
      m.id = ++M.n; M.cb[m.id] = [ok, no]; M.w.postMessage(m, tr || []);
    });
  }
  function muere(e) { for (var k in M.cb) M.cb[k][1](e); M.cb = {}; if (M.w) M.w.terminate(); M.w = null; M.p = null; M.pv = null; }
  function motor(voz) {
    if (M.p && M.pv === voz) return M.p;
    M.pv = voz;
    var names = [voz + '.onnx', voz + '.json'], nuevo = !M.w;
    if (nuevo) names = names.concat(['fonemas.js', 'ort.js', 'motor.js', 'ort.wasm']);
    var p = traer(names).then(function (f) {
      if (M.pv !== voz) throw new Error('cambio');
      estado('Preparando la voz…');
      if (nuevo) {
        M.w = new Worker(URL.createObjectURL(new Blob([f['fonemas.js'], '\n', f['ort.js'], '\n', f['motor.js']], { type: 'text/javascript' })));
        M.w.onmessage = function (e) { var c = M.cb[e.data.id]; delete M.cb[e.data.id]; if (c) { if (e.data.error) c[1](new Error(e.data.error)); else c[0](e.data); } };
        M.w.onerror = function () { muere(new Error('motor')); };
      }
      return pide({ tipo: 'carga', cfg: JSON.parse(new TextDecoder().decode(f[voz + '.json'])), wasm: nuevo ? f['ort.wasm'] : null, modelo: f[voz + '.onnx'] }, nuevo ? [f['ort.wasm'], f[voz + '.onnx']] : [f[voz + '.onnx']]);
    }).then(function () { estado(''); });
    M.p = p;
    p.catch(function () { if (M.p === p) { M.p = null; if (nuevo) muere(new Error('motor')); } });
    return p;
  }

  /* ---------- Palabras del libro ---------- */
  var T = [], PAR = []; // T: palabras en orden; PAR: párrafos con sus trozos de texto
  function indexa() {
    T = []; PAR = [];
    [].forEach.call($('flow').querySelectorAll('p[data-p]'), function (p, pi) {
      var w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), n, nodes = [], txt = '', re = /\S+/g, m;
      while ((n = w.nextNode())) { nodes.push([txt.length, n]); txt += n.data; }
      PAR.push({ nodes: nodes, a: T.length });
      while ((m = re.exec(txt))) T.push({ p: pi, s: m.index, e: m.index + m[0].length, x: m[0] });
      PAR[pi].b = T.length;
    });
  }
  function punto(pi, off, fin) {
    var N = PAR[pi].nodes, lo = 0, hi = N.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (fin ? N[mid][0] < off : N[mid][0] <= off) lo = mid; else hi = mid - 1; }
    return [N[lo][1], off - N[lo][0]];
  }
  function rango(a, b) { // de la palabra a hasta la b (del mismo párrafo)
    var r = document.createRange(), x = punto(T[a].p, T[a].s), y = punto(T[b].p, T[b].e, true);
    r.setStart(x[0], x[1]); r.setEnd(y[0], y[1]); return r;
  }
  function hoja(i) {
    var r = rango(i, i).getClientRects()[0], f = $('flow').getBoundingClientRect();
    return r ? Math.max(0, Math.floor((r.left - f.left + 2) / X.step())) : 0;
  }
  function primera(p) { // primera palabra en la hoja p o después
    var lo = 0, hi = T.length;
    while (lo < hi) { var m = (lo + hi) >> 1; if (hoja(m) >= p) hi = m; else lo = m + 1; }
    return lo;
  }

  /* ---------- Pintado ---------- */
  function capa() {
    var c = $('pinta');
    if (!c) { c = document.createElement('div'); c.id = 'pinta'; c.setAttribute('aria-hidden', 'true'); $('flow').appendChild(c); }
    return c;
  }
  function cajas(r) { // une los pedacitos de cada renglón en una sola franja, como cuando se selecciona texto
    var f = $('flow').getBoundingClientRect(), lh = parseFloat(getComputedStyle($('flow')).lineHeight) || 28, out = [];
    [].forEach.call(r.getClientRects(), function (q) {
      if (q.width < .5) return;
      var x = q.left - f.left, y = q.top - f.top, w = q.width, h = q.height, c = null;
      for (var i = out.length - 1; i >= 0 && i > out.length - 5; i--) {
        var o = out[i];
        if (Math.abs((o.y + o.h / 2) - (y + h / 2)) < lh * .4 && Math.abs(o.h - h) < lh * .6 && x > o.x - 2 && x < o.x + X.col() + 2) { c = o; break; }
      }
      if (c) { var R = Math.max(c.x + c.w, x + w), t = Math.min(c.y, y), b = Math.max(c.y + c.h, y + h); c.w = R - c.x; c.y = t; c.h = b - t; }
      else out.push({ x: x, y: y, w: w, h: h });
    });
    out.forEach(function (o, i) {
      if (o.h > lh * 1.8) { if (out[i + 1]) { o.y = out[i + 1].y - (lh - out[i + 1].h) / 2; o.h = lh * 2; } } // la letra grande del comienzo ocupa dos renglones
    });
    out.forEach(function (o) { if (o.h < lh) { o.y -= (lh - o.h) / 2; o.h = lh; } }); // sin huecos entre renglones
    return out;
  }
  function franja(l, k) {
    return l.map(function (o) { return '<i class="' + k + '" style="left:' + (o.x - 2).toFixed(1) + 'px;top:' + o.y.toFixed(1) + 'px;width:' + (o.w + 4).toFixed(1) + 'px;height:' + o.h.toFixed(1) + 'px"></i>'; }).join('');
  }
  function pinta() {
    if (!L.on || L.i < 0 || !T[L.i]) { if ($('pinta')) $('pinta').innerHTML = ''; return; }
    var a = Math.max(PAR[T[L.i].p].a, Math.min(L.ini, L.i));
    capa().innerHTML = franja(cajas(rango(a, L.i)), 'ya') + franja(cajas(rango(L.i, L.i)), 'va');
  }

  /* ---------- Voz neutra: la que ya trae el equipo, sin descargar nada (la misma de Astra) ---------- */
  var N = { id: '', u: null };
  function vozIngles() {
    var v = speechSynthesis.getVoices().filter(function (x) { return /^en/i.test(x.lang); }), us = v.filter(function (x) { return /^en[-_]US/i.test(x.lang); });
    var d = us.filter(function (x) { return x.default; })[0];
    return us.filter(function (x) { return /premium|enhanced|mejorada/i.test(x.name + x.voiceURI) && x.localService; })[0] || us.filter(function (x) { return /samantha/i.test(x.name); })[0] || d || us[0] || v[0] || null;
  }
  function neutra(u) { // u: {a, b}
    var id = N.id = 'n' + (++M.n), ini = [], txt = '';
    for (var i = u.a; i < u.b; i++) { ini.push(txt.length); txt += T[i].x + ' '; }
    u.neutra = true; u.ini = ini; u.id = id; u.t0 = 0; u.marca = false; u.cps = 15 * pr().vrate;
    if (A) {
      var ok = false; try { ok = A.read ? A.read(txt, pr().vrate, id) : false; } catch (e) { }
      if (!ok) neutraEv(id, 'error', 0);
      return;
    }
    if (!window.speechSynthesis) return neutraEv(id, 'error', 0);
    speechSynthesis.cancel();
    var s = N.u = new SpeechSynthesisUtterance(txt), v = vozIngles();
    s.lang = v ? v.lang.replace('_', '-') : 'en-US'; if (v) s.voice = v; s.rate = pr().vrate;
    s.onstart = function () { neutraEv(id, 'ini', 0); };
    s.onboundary = function (e) { if (!e.name || e.name === 'word') neutraEv(id, 'pos', e.charIndex); };
    s.onend = function () { neutraEv(id, 'fin', 0); };
    s.onerror = function (e) { if (!/cancel|interrupt/.test(e.error)) neutraEv(id, 'error', 0); };
    speechSynthesis.speak(s);
  }
  function neutraEv(id, tipo, pos) {
    var u = L.u; if (!u || !u.neutra || u.id !== id || N.id !== id || !L.play) return;
    if (tipo === 'ini') { u.t0 = performance.now(); L.espera = false; dibuja(); cancelAnimationFrame(raf); raf = requestAnimationFrame(ritmo); }
    else if (tipo === 'pos') { u.marca = true; if (L.espera) { L.espera = false; dibuja(); } en(u, pos); }
    else if (tipo === 'fin') { N.id = ''; sigue(u); }
    else { L.play = false; L.espera = false; L.u = null; dibuja(); X.toast(A ? 'Tu tablet no tiene una voz en inglés instalada. Elige otra de las voces.' : 'La voz del equipo no respondió. Toca escuchar otra vez.'); }
  }
  function en(u, c) { var j = 0; while (j + 1 < u.ini.length && u.ini[j + 1] <= c) j++; avanza(u.a + j); }
  function calla() { N.id = ''; try { if (A) A.stopSpeaking(); else if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { } }

  /* ---------- Reproductor ---------- */
  var L = { on: false, play: false, i: -1, ini: 0, fin: 0, u: null, k: 0, buf: {}, fallas: 0 };
  var au = new Audio(), url = null, raf = 0, mio = false;
  au.preload = 'auto'; au.setAttribute('playsinline', '');
  var MUDO = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YQgAAAAAAAAAAAAAAA==';
  // El iPhone solo deja sonar lo que empieza con un toque: se activa el audio en el mismo toque
  function activa() { if (!A && window.speechSynthesis && !L.act2) { L.act2 = true; var z = new SpeechSynthesisUtterance(' '); z.volume = 0; speechSynthesis.speak(z); } if (L.act) return; L.act = true; au.src = MUDO; var p = au.play(); if (p) p.catch(function () { L.act = false; }); }

  function pr() { return X.prefs; }
  function estado(s) {
    L.msg = s; if (!L.on) return;
    $('a-msg').textContent = s; $('a-msg').hidden = !s; $('a-ctl').hidden = !!s;
  }
  function dibuja() {
    var b = $('a-play'), espera = L.play && L.espera;
    b.classList.toggle('sigue', L.play); b.classList.toggle('espera', !!espera);
    b.setAttribute('aria-label', L.play ? 'Pausar' : 'Escuchar');
    $('a-rate').textContent = String(pr().vrate).replace('.', ',') + 'x';
    $('a-voz').textContent = CORTO[pr().voz] || NAMES[pr().voz] || 'Voz';
  }
  function oracion(a, lim) { // hasta dónde llega la oración que empieza en la palabra a
    var tope = Math.min(lim, PAR[T[a].p].b), i;
    for (i = a; i < tope; i++) {
      if (/[.!?\u2026]["”’')\]]*$/.test(T[i].x) && !/^["“'‘(]*(Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|vs|etc)\.$/.test(T[i].x)) return i + 1;
      if (i - a >= 22 && /[,;:\u2014]["”’']*$/.test(T[i].x)) return i + 1;
      if (i - a >= 45) return i + 1;
    }
    return tope;
  }
  function genera(a) {
    var b = oracion(a, L.fin), key = pr().voz + '|' + pr().vrate + '|' + a + '|' + b;
    if (!L.buf[key]) {
      var toks = T.slice(a, b).map(function (t) { return t.x; }), voz = pr().voz, rate = pr().vrate;
      // un trozo sin letras ni números (por ejemplo * * *) solo es una pausa
      if (!/[A-Za-z0-9À-ÿ]/.test(toks.join(''))) L.buf[key] = Promise.resolve({ a: a, b: b, nada: true });
      else L.buf[key] = motor(voz).then(function () { return pide({ tipo: 'di', toks: toks, rate: rate, pausa: (b === PAR[T[a].p].b ? .5 : .22) / rate }); })
        .then(function (r) { return { a: a, b: b, t: r.t, wav: r.wav }; });
      L.buf[key].catch(function () { delete L.buf[key]; });
      var ks = Object.keys(L.buf); if (ks.length > 8) delete L.buf[ks[0]];
    }
    return L.buf[key];
  }
  function olvida() { L.buf = {}; if (M.w) M.w.postMessage({ tipo: 'olvida', hasta: M.n }); }
  function suena(a, salto) { // lee desde la palabra a; con salto espera un instante por si siguen tocando las flechas
    var k = ++L.k; L.play = true; L.u = null; L.i = a; L.espera = true; callar(); dibuja(); pinta();
    if (salto) setTimeout(function () { if (k === L.k) arranca(a, k); }, 200); else arranca(a, k);
  }
  function arranca(a, k) {
    if (pr().voz === 'neutra') { L.u = { a: a, b: oracion(a, L.fin) }; if (!/[A-Za-z0-9À-ÿ]/.test(T.slice(a, L.u.b).map(function (t) { return t.x; }).join(''))) return sigue(L.u); return neutra(L.u); }
    genera(a).then(function (u) {
      if (k !== L.k) return;
      L.fallas = 0; L.espera = false; dibuja();
      if (u.b < L.fin) genera(u.b).then(function (z) { if (k === L.k && z.b < L.fin) genera(z.b).catch(function () { }); }).catch(function () { });
      if (u.nada) return sigue(u);
      L.u = u;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([u.wav], { type: 'audio/wav' }));
      au.src = url; mio = false;
      var p = au.play(); if (p) p.catch(function (e) { if (k === L.k && e.name === 'NotAllowedError') { L.act = false; pausa(); X.toast('Toca el botón de escuchar otra vez para activar el sonido.'); } });
      cancelAnimationFrame(raf); raf = requestAnimationFrame(ritmo);
    }, function (e) {
      if (k !== L.k || e.message === 'cambio') return;
      L.play = false; L.espera = false; estado(''); dibuja();
      X.toast(e.message === 'motor' || /memory|wasm|abort/i.test(e.message) ? 'La voz no pudo iniciar en este equipo. Cierra la app, ábrela y prueba otra vez.' : 'No se pudo descargar la voz. Revisa tu internet y toca escuchar otra vez.');
    });
  }
  function avanza(i) {
    if (i <= L.i || !L.play) return;
    L.i = i; pinta();
    if (pr().vauto) { var p = hoja(i); if (p !== X.page()) mueve(p); }
  }
  function ritmo() {
    var u = L.u; if (!u || !L.play) return;
    if (u.neutra) { // si el equipo no avisa por qué palabra va, se calcula por el largo del texto
      if (!u.marca && performance.now() - u.t0 > 700) en(u, (performance.now() - u.t0) / 1000 * u.cps);
      if (u.marca) return;
    } else {
      var t = au.currentTime + .05, j = Math.max(0, L.i - u.a);
      while (j + 1 < u.t.length && u.t[j + 1] <= t) j++;
      avanza(u.a + j);
    }
    raf = requestAnimationFrame(ritmo);
  }
  function sigue(u) {
    if (u.b < L.fin) return suena(u.b);
    // terminó la hoja
    L.play = false; L.u = null; L.k++; L.hecho = X.page(); L.i = -1; pinta(); dibuja();
    if (L.fin >= T.length) X.toast('Fin de la historia');
  }
  au.addEventListener('ended', function () { if (L.on && L.play && L.u && !L.u.neutra && au.ended && au.src === url) sigue(L.u); });
  au.addEventListener('pause', function () { if (!mio && L.play && L.u && !L.u.neutra && au.paused && !au.ended && au.src === url) { L.play = false; dibuja(); } });
  function callar() { calla(); mio = true; if (L.act !== true || au.src.indexOf('data:') !== 0) au.pause(); }
  function pausa() { if (!L.play) return; L.play = false; if (!L.u || L.u.neutra) { L.k++; L.u = null; } callar(); L.espera = false; dibuja(); }
  function mueve(p) { L.yo = true; X.go(p); L.yo = false; }
  function limites(p) { L.fin = pr().vauto ? T.length : primera(p + 1); }
  function hojaActual() { // empieza por la primera palabra de la hoja que se ve
    var p = X.page(), a = primera(p);
    if (a >= T.length) { X.toast('En esta hoja no hay texto para leer.'); return -1; }
    if (hoja(a) !== p) { p = hoja(a); mueve(p); }
    L.ini = a; limites(p); return a;
  }
  function escucha() {
    activa();
    if (!pr().voz) return abreVoz();
    if (L.i >= 0 && L.u && hoja(L.i) === X.page()) { L.play = true; mio = false; au.play(); dibuja(); cancelAnimationFrame(raf); raf = requestAnimationFrame(ritmo); return; }
    if (L.i >= 0 && hoja(L.i) === X.page()) { limites(X.page()); return suena(L.i); }
    var a = hojaActual(); if (a >= 0) suena(a);
  }
  function parrafo(d) {
    activa(); if (!T.length) return;
    var i = L.i >= 0 && hoja(L.i) === X.page() ? L.i : -1, a, pi, iba = L.play;
    if (i < 0) { a = primera(X.page()); if (a >= T.length) a = T.length - 1; if (d < 0) { pi = T[a].p; if (a === PAR[pi].a) pi--; } else pi = T[a].p + (L.hecho === X.page() ? 1 : 0); if (d > 0 && L.hecho === X.page()) { a = primera(X.page() + 1); if (a >= T.length) return; pi = T[a].p; if (a !== PAR[pi].a) { saltar(a, iba); return; } } }
    else { pi = T[i].p; if (d > 0) pi++; else if (i - PAR[pi].a <= 4) pi--; }
    if (pi >= PAR.length) return X.toast('Este es el último párrafo.');
    saltar(PAR[Math.max(0, pi)].a, iba);
  }
  function saltar(a, iba) {
    var p = hoja(a); if (p !== X.page()) mueve(p);
    L.hecho = -1; L.ini = a; limites(p); olvida();
    if (iba) suena(a, true); else { L.k++; L.u = null; L.i = a; pinta(); }
  }
  function reinicia() { // cambió la voz o la velocidad: sigue desde la misma palabra
    olvida(); dibuja();
    if (L.play) suena(L.i); else { L.u = null; L.k++; }
  }

  function abre() {
    if (!T.length || L.viejo) { indexa(); L.viejo = false; }
    L.on = true; L.i = -1; L.hecho = -1; $('r-bar').hidden = true; $('a-bar').hidden = false; estado(''); dibuja();
    escucha();
  }
  function cierra() {
    cierraVoz(); if (!L.on) return;
    L.play = false; L.k++; L.u = null; L.i = -1; callar(); pinta(); L.on = false; olvida();
    $('r-bar').hidden = false; $('a-bar').hidden = true;
  }

  /* ---------- Hoja de voz ---------- */
  function abreVoz() { $('vozs').hidden = false; dibujaVoz(); }
  function cierraVoz() { $('vozs').hidden = true; }
  var PINTA = [['#4285F4', 'Azul'], ['#F2C14E', 'Amarillo'], ['#3FA66B', 'Verde'], ['#E5679A', 'Rosa'], ['#EE7B30', 'Naranja'], ['#9B72E8', 'Violeta']];
  function dibujaVoz() {
    var p = pr(), otro = !PINTA.some(function (c) { return c[0] === p.vcol; });
    function bs(l) { return '<div class="fonts">' + l + '</div>'; }
    $('vozs-in').innerHTML = '<span class="lb">Voz</span>' + bs(Object.keys(NAMES).map(function (v) { return '<button data-vz="' + v + '" aria-pressed="' + (p.voz === v) + '" class="' + (p.voz === v ? 'on' : '') + '">' + NAMES[v] + '</button>'; }).join('')) +
      '<p class="vnota">' + (p.voz ? 'Cada voz se descarga una sola vez (unos 32 MB) y luego funciona sin internet. Neutra es la voz de tu equipo y no descarga nada.' : 'Elige una voz para empezar. La primera vez se descargan unos 45 MB y después funciona sin internet. Neutra es la voz de tu equipo y no descarga nada.') + '</p>' +
      '<span class="lb">Velocidad</span>' + bs(RATES.map(function (r) { return '<button data-vr="' + r + '" aria-pressed="' + (p.vrate === r) + '" class="' + (p.vrate === r ? 'on' : '') + '">' + String(r).replace('.', ',') + 'x</button>'; }).join('')) +
      '<span class="lb">Color del marcado</span><div class="vcols">' + PINTA.map(function (c) { return '<button data-vc="' + c[0] + '" aria-label="' + c[1] + '" aria-pressed="' + (p.vcol === c[0]) + '" class="' + (p.vcol === c[0] ? 'on' : '') + '"><i style="background:' + c[0] + '"></i></button>'; }).join('') +
      '<label class="' + (otro ? 'on' : '') + '"><i class="' + (otro ? '' : 'arco') + '"' + (otro ? ' style="background:' + p.vcol + '"' : '') + '></i><input type="color" data-vcp="1" aria-label="Elegir otro color" value="' + p.vcol + '"></label></div>' +
      '<div class="opt tg-row"><span id="va-l">Pasar de hoja sola<small>Apagado: el audio se detiene al terminar la hoja</small></span><button class="tog' + (p.vauto ? ' on' : '') + '" data-va="1" role="switch" aria-checked="' + !!p.vauto + '" aria-labelledby="va-l"></button></div>';
  }
  $('vozs-in').addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return; var d = t.dataset, p = pr();
    if (d.vz) { var antes = p.voz; activa(); p.voz = d.vz; X.save(); if (!antes) { cierraVoz(); dibuja(); escucha(); return; } if (antes !== d.vz) reinicia(); }
    else if (d.vr) { p.vrate = +d.vr; X.save(); reinicia(); }
    else if (d.vc) { p.vcol = d.vc; X.save(); X.color(); }
    else if (d.va) { p.vauto = !p.vauto; X.save(); if (L.on && T.length) { limites(X.page()); if (L.play) suena(L.i); } }
    dibujaVoz();
  });
  $('vozs-in').addEventListener('input', function (e) { if (e.target.dataset.vcp) { pr().vcol = e.target.value; X.save(); X.color(); var i = e.target.previousElementSibling; i.className = ''; i.style.background = e.target.value; } });
  $('vozs-in').addEventListener('change', function (e) { if (e.target.dataset.vcp) dibujaVoz(); });
  $('vozs-ok').onclick = cierraVoz;
  $('vozs').addEventListener('click', function (e) { if (e.target === $('vozs')) cierraVoz(); });
  $('r-audio').onclick = abre;
  $('a-x').onclick = cierra;
  $('a-play').onclick = function () { if (L.play) pausa(); else escucha(); };
  $('a-prev').onclick = function () { parrafo(-1); };
  $('a-next').onclick = function () { parrafo(1); };
  $('a-rate').onclick = function () { var p = pr(); p.vrate = RATES[(RATES.indexOf(p.vrate) + 1) % RATES.length]; X.save(); reinicia(); };
  $('a-voz').onclick = abreVoz;

  if (RATES.indexOf(pr().vrate) < 0) pr().vrate = 1;
  if (!NAMES[pr().voz]) pr().voz = '';

  var tg = 0;
  return {
    pausa: pausa, cierra: cierra, aviso: neutraEv,
    atras: function () { if (!$('vozs').hidden) { cierraVoz(); return true; } if (L.on) { cierra(); return true; } return false; },
    // el texto se volvió a armar (otro libro o la lectura biónica)
    texto: function () { L.viejo = true; if (L.on) { indexa(); L.viejo = false; } },
    // cambió la hoja: si está sonando, sigue en la hoja nueva; si fue por tamaño o letra, no pierde la palabra
    hoja: function (p, porLetra) {
      if (!L.on || L.yo) return;
      if (porLetra) {
        if (L.i < 0) { L.hecho = -1; return; }
        var q = hoja(L.i); if (q !== p) mueve(q);
        L.ini = Math.min(L.i, Math.max(L.ini, PAR[T[L.i].p].a)); limites(q); pinta(); return;
      }
      if (L.i >= 0 && hoja(L.i) === p) return;
      var iba = L.play; L.k++; L.u = null; L.play = false; L.espera = false; callar(); olvida(); L.i = -1; pinta(); dibuja();
      clearTimeout(tg);
      if (iba) { L.play = true; L.espera = true; dibuja(); tg = setTimeout(function () { if (!L.on || !L.play || L.i >= 0) return; var a = primera(X.page()); if (a >= T.length) { L.play = L.espera = false; dibuja(); return; } a = hojaActual(); if (a >= 0) suena(a); }, 420); }
    }
  };
};
