/* Motor de voz de Leo (corre aparte de la pantalla para que no se trabe).
   Convierte una oración en audio y dice en qué segundo empieza cada palabra. */
(function () {
  var ses = null, cfg = null, cache = {}, cola = Promise.resolve(), viejo = 0;
  var STRIP = { 'ˈ': 1, 'ˌ': 1, 'ː': 1, ' ': 1 }, VOC = {};
  'aeiouæɑɐəɚɛɜɪɔʊʌɒᵻɾ'.split('').forEach(function (c) { VOC[c] = 1; });

  function limpia(t) { return t.replace(/[’‘`]/g, "'").replace(/["“”«»()\[\]*_]/g, '').replace(/\u2026/g, '...'); }
  async function fon(t) {
    if (cache[t] != null) return cache[t];
    var x = t.trim() ? (await self.Fonemas.phonemize(t, 'en-us')).join(' ') : '';
    x = x.normalize('NFD').replace(/\s+/g, ' ').trim();
    return cache[t] = Array.from(x).filter(function (c) { return cfg.ids[c] != null; }).join('');
  }
  // En qué fonema empieza cada palabra: compara la frase completa con cada palabra dicha sola
  function alinea(ph, sueltas) {
    var P = Array.from(ph), a = [], B = [], own = [], i, j;
    P.forEach(function (c, k) { if (!STRIP[c]) a.push(k); });
    sueltas.forEach(function (s, w) { Array.from(s).forEach(function (c) { if (!STRIP[c]) { B.push(c); own.push(w); } }); });
    var n = a.length, m = B.length, W = m + 1, D = new Float32Array((n + 1) * W);
    function cost(x, y) { return x === y ? 0 : (!!VOC[x] === !!VOC[y] ? 1 : 2); }
    for (i = 0; i <= n; i++) D[i * W] = i * 1.2;
    for (j = 0; j <= m; j++) D[j] = j * 1.2;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++)
      D[i * W + j] = Math.min(D[(i - 1) * W + j - 1] + cost(P[a[i - 1]], B[j - 1]), D[(i - 1) * W + j] + 1.2, D[i * W + j - 1] + 1.2);
    var f = sueltas.map(function () { return -1; }); i = n; j = m;
    while (i > 0 && j > 0) {
      var v = D[i * W + j];
      if (Math.abs(v - D[(i - 1) * W + j - 1] - cost(P[a[i - 1]], B[j - 1])) < .001) { f[own[j - 1]] = a[i - 1]; i--; j--; }
      else if (Math.abs(v - D[(i - 1) * W + j] - 1.2) < .001) i--; else j--;
    }
    for (i = 0; i < f.length; i++) {
      if (f[i] < 0 || (i && f[i] < f[i - 1])) f[i] = i ? f[i - 1] : 0;
      while (f[i] > 0 && (P[f[i] - 1] === 'ˈ' || P[f[i] - 1] === 'ˌ')) f[i]--;
    }
    return f;
  }
  var ABR = /^["“'‘(]*(Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|vs|etc)\.$/;
  async function dice(m) {
    // 1) texto → fonemas, por partes separadas por la puntuación
    var toks = m.toks, partes = [], ini = 0, k;
    for (k = 0; k < toks.length; k++) {
      var fin = /([.,;:!?\u2026\u2014\u2013-])["”’')\]]*$/.exec(toks[k]);
      if ((fin && !ABR.test(toks[k])) || k === toks.length - 1) {
        var s = fin && !ABR.test(toks[k]) ? fin[1] : '.';
        partes.push([ini, k + 1, /[\u2014\u2013-]/.test(s) ? ',' : s === '\u2026' ? '.' : s]); ini = k + 1;
      }
    }
    var ids = [cfg.ids['^']], pos = [], pad = cfg.ids._;
    function mete(c) { ids.push(pad); ids.push(cfg.ids[c]); }
    for (k = 0; k < partes.length; k++) {
      var q = partes[k], pal = toks.slice(q[0], q[1]).map(limpia), ph = await fon(pal.join(' ').replace(/[.,;:!?\u2014\u2013-]+$/, '')), solo = [];
      for (var z = 0; z < pal.length; z++) solo.push(await fon(pal[z].replace(ABR.test(pal[z]) ? /$^/ : /[.,;:!?\u2014\u2013]+$/, '')));
      if (k) mete(' ');
      var base = ids.length + 1; // posición del primer fonema de esta parte
      alinea(ph, solo).forEach(function (x) { pos.push(base + 2 * x); });
      Array.from(ph).forEach(mete); mete(cfg.ids[q[2]] != null ? q[2] : '.');
    }
    ids.push(pad); ids.push(cfg.ids.$);
    // 2) fonemas → audio
    var n = ids.length, T = ort.Tensor;
    var o = await ses.run({
      input: new T('int64', BigInt64Array.from(ids.map(BigInt)), [1, n]), input_lengths: new T('int64', BigInt64Array.from([BigInt(n)]), [1]),
      scales: new T('float32', Float32Array.from([cfg.inf.noise_scale, (cfg.ls || cfg.inf.length_scale) / m.rate, cfg.inf.noise_w]), [3])
    });
    var x = o.output.data, d = o['/Ceil_output_0'].data, sr = cfg.sr, tot = 0, ac = [], i;
    for (i = 0; i < d.length; i++) { ac.push(tot); tot += d[i]; }
    var paso = x.length / tot / sr, t = pos.map(function (p) { return ac[Math.min(p, ac.length - 1)] * paso; });
    // 3) audio → archivo WAV, con volumen parejo y una pausa al final
    var may = 0; for (i = 0; i < x.length; i++) { var y = Math.abs(x[i]); if (y > may) may = y; }
    var g = 28000 / Math.max(.05, may), cola0 = Math.round(m.pausa * sr), len = x.length + cola0, buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf), w = new Int16Array(buf, 44);
    function tx(p, s) { for (var h = 0; h < s.length; h++) v.setUint8(p + h, s.charCodeAt(h)); }
    tx(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); tx(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tx(36, 'data'); v.setUint32(40, len * 2, true);
    for (i = 0; i < x.length; i++) w[i] = x[i] * g;
    return { id: m.id, wav: buf, t: t, voz: x.length / sr };
  }
  self.onmessage = function (e) {
    var m = e.data;
    if (m.tipo === 'olvida') { viejo = m.hasta; return; } // saltó a otra parte: lo pendiente ya no hace falta
    cola = cola.then(async function () {
      await new Promise(function (r) { setTimeout(r, 4); }); // deja entrar un «olvida» que haya llegado mientras tanto
      try {
        if (m.tipo === 'carga') {
          cfg = m.cfg; cache = {}; if (ses) { try { await ses.release(); } catch (x) {} ses = null; }
          if (m.wasm) { ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': URL.createObjectURL(new Blob([m.wasm], { type: 'application/wasm' })) }; }
          ses = await ort.InferenceSession.create(new Uint8Array(m.modelo), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
          self.postMessage({ id: m.id });
        } else if (m.id <= viejo) throw new Error('olvidado'); else { var r = await dice(m); self.postMessage(r, [r.wav]); }
      } catch (x) { self.postMessage({ id: m.id, error: String(x && x.message || x) }); }
    });
  };
})();
