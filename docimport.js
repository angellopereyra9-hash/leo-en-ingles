/* Convierte un documento Word (.docx), PDF o .txt en texto para crear un libro */
(function () {
  'use strict';
  var W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  var loaded = {};

  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = function () { delete loaded[src]; rej(new Error('lib')); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  function readBuffer(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { rej(new Error('read')); };
      fr.readAsArrayBuffer(file);
    });
  }

  function baseName(name) {
    return String(name || 'Mi documento').replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Mi documento';
  }

  function cleanTitle(t) {
    t = String(t || '').replace(/^Microsoft (Word|PowerPoint) - /i, '').replace(/\.(docx?|pdf|txt)$/i, '').trim();
    if (!t || t.length > 90 || /^untitled|^sin t[ií]tulo|^document/i.test(t)) return '';
    return t;
  }

  // Qué tipo de archivo es, por su contenido (algunos teléfonos no dicen el tipo)
  function kindOf(bytes, name) {
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'pdf';      // %PDF
    if (bytes[0] === 0x50 && bytes[1] === 0x4B) return 'docx';                                                // ZIP
    if (bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) return 'doc';      // Word antiguo
    if (/\.txt$/i.test(name || '')) return 'txt';
    // Texto plano si casi todo es imprimible
    var n = Math.min(bytes.length, 4000), bad = 0;
    for (var i = 0; i < n; i++) { var b = bytes[i]; if (b < 9 || (b > 13 && b < 32)) bad++; }
    return n && bad / n < 0.02 ? 'txt' : 'otro';
  }

  /* ---------- Word ---------- */
  function readDocx(bytes) {
    return loadScript('lib/fflate.min.js').then(function () {
      var files;
      try {
        files = fflate.unzipSync(bytes, { filter: function (f) { return f.name === 'word/document.xml' || f.name === 'docProps/core.xml'; } });
      } catch (e) { throw new Error('docx'); }
      var doc = files['word/document.xml'];
      if (!doc) throw new Error('docx');
      var xml = new DOMParser().parseFromString(fflate.strFromU8(doc), 'application/xml');
      var paras = [], title = '';
      var ps = xml.getElementsByTagNameNS(W_NS, 'p');
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i], txt = '', style = '';
        var st = p.getElementsByTagNameNS(W_NS, 'pStyle')[0];
        if (st) style = st.getAttributeNS(W_NS, 'val') || st.getAttribute('w:val') || '';
        var walker = xml.createTreeWalker(p, 1, null, false), n;
        while ((n = walker.nextNode())) {
          if (n.namespaceURI !== W_NS) continue;
          if (n.localName === 't') txt += n.textContent;
          else if (n.localName === 'tab') txt += ' ';
          else if (n.localName === 'br' || n.localName === 'cr') txt += ' ';
          else if (n.localName === 'noBreakHyphen') txt += '-';
        }
        txt = txt.replace(/\s+/g, ' ').trim();
        if (!txt) continue;
        if (!paras.length && !title && /title|t[ií]tulo|heading1|encabezado1|ttulo1/i.test(style) && txt.split(' ').length <= 14) { title = txt; continue; }
        paras.push(txt);
      }
      var core = files['docProps/core.xml'];
      if (!title && core) {
        var m = fflate.strFromU8(core).match(/<dc:title>([^<]*)<\/dc:title>/);
        if (m) title = cleanTitle(m[1].replace(/&amp;/g, '&'));
      }
      return { title: title, paras: paras };
    });
  }

  /* ---------- PDF ---------- */
  function readPdf(bytes, onProgress) {
    // pdf.js trabaja en la misma página (sin Worker): así funciona igual dentro de la app
    return loadScript('lib/pdf.worker.min.js').then(function () { return loadScript('lib/pdf.min.js'); }).then(function () {
      var lib = window.pdfjsLib;
      lib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
      return lib.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true }).promise;
    }).then(function (pdf) {
      var pages = [], total = Math.min(pdf.numPages, 400);
      var seq = Promise.resolve();
      for (var i = 1; i <= total; i++) (function (n) {
        seq = seq.then(function () { return pdf.getPage(n); }).then(function (page) {
          return page.getTextContent().then(function (tc) {
            pages.push(pageLines(tc.items));
            if (onProgress) onProgress(n, total);
          });
        });
      })(i);
      return seq.then(function () {
        return pdf.getMetadata().catch(function () { return null; }).then(function (meta) {
          var t = meta && meta.info && meta.info.Title;
          var r = joinPages(pages);
          r.title = cleanTitle(t) || r.title;
          r.pages = pdf.numPages;
          return r;
        });
      });
    });
  }

  // Agrupa los trozos de texto de una página en líneas
  function pageLines(items) {
    var lines = [], cur = null;
    items.forEach(function (it) {
      if (typeof it.str !== 'string') return;
      var tr = it.transform || [1, 0, 0, 1, 0, 0];
      var h = Math.abs(tr[3]) || Math.hypot(tr[2], tr[3]) || it.height || 10;
      var x = tr[4], y = tr[5];
      if (!it.str.trim()) { if (cur && it.hasEOL) cur.eol = true; return; }
      if (!cur || cur.eol || Math.abs(y - cur.y) > h * 0.55) {
        cur = { y: y, x0: x, x1: x + (it.width || 0), h: h, text: it.str, eol: !!it.hasEOL };
        lines.push(cur);
      } else {
        var gap = x - cur.x1;
        if (gap > h * 0.12 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) cur.text += ' ';
        cur.text += it.str;
        cur.x1 = Math.max(cur.x1, x + (it.width || 0));
        cur.h = Math.max(cur.h, h);
        if (it.hasEOL) cur.eol = true;
      }
    });
    lines.forEach(function (l) { l.text = l.text.replace(/\s+/g, ' ').trim(); });
    return lines.filter(function (l) { return l.text; });
  }

  function joinPages(pages) {
    // Encabezados y pies que se repiten en muchas páginas, y números de página
    var count = {};
    var key = function (t) { return t.toLowerCase().replace(/\d+/g, '#'); };
    pages.forEach(function (ls) {
      var seen = {};
      ls.slice(0, 3).concat(ls.slice(-3)).forEach(function (l) { var k = key(l.text); if (!seen[k]) { seen[k] = 1; count[k] = (count[k] || 0) + 1; } });
    });
    var rep = pages.length >= 3 ? Math.max(3, pages.length * 0.4) : Infinity;
    var isNoise = function (l) {
      return /^(page|p[aá]gina)?\s*\d+(\s*(of|de)\s*\d+)?$/i.test(l.text) || /^[-–—\s]*\d+[-–—\s]*$/.test(l.text) || count[key(l.text)] >= rep;
    };

    var paras = [], buf = '', title = '', lastShort = false;
    var flush = function () { buf = buf.trim(); if (buf) paras.push(buf); buf = ''; };
    var add = function (t) {
      if (!buf) { buf = t; return; }
      if (/[A-Za-z]-$/.test(buf) && /^[a-z]/.test(t)) buf = buf.slice(0, -1) + t;   // palabra cortada con guion
      else buf += ' ' + t;
    };
    pages.forEach(function (ls, pi) {
      ls = ls.filter(function (l) { return !isNoise(l); });
      if (!ls.length) return;
      var gaps = [], minX = Infinity, maxW = 0;
      for (var i = 0; i < ls.length; i++) {
        minX = Math.min(minX, ls[i].x0);
        maxW = Math.max(maxW, ls[i].x1 - ls[i].x0);
        if (i) { var g = ls[i - 1].y - ls[i].y; if (g > 0) gaps.push(g); }
      }
      gaps.sort(function (a, b) { return a - b; });
      var med = gaps.length ? gaps[Math.floor(gaps.length * 0.2)] : 14;   // interlineado normal
      ls.forEach(function (l, i) {
        if (pi === 0 && i === 0 && !paras.length && !buf && l.text.split(' ').length <= 12 && !/[.,;:]$/.test(l.text)) { title = l.text; return; }
        var prev = i ? ls[i - 1] : null, brk = false;
        if (prev) {
          var g = prev.y - l.y;
          var ends = /[.!?:"”’)]$/.test(prev.text);
          if (g > med * 1.3 || g < 0) brk = true;
          else if (ends && l.x0 > minX + l.h * 1.2) brk = true;                 // sangría
          else if (ends && (prev.x1 - prev.x0) < maxW * 0.72) brk = true;      // línea corta al final del párrafo
          else if (Math.abs(l.h - prev.h) > prev.h * 0.35) brk = true;          // cambio de tamaño (títulos)
        } else if (buf && /[.!?"”]$/.test(buf) && (lastShort || l.x0 > minX + l.h * 1.2)) brk = true; // nueva página
        if (brk) flush();
        add(l.text);
      });
      var last = ls[ls.length - 1];
      lastShort = (last.x1 - last.x0) < maxW * 0.72;
    });
    flush();
    return { title: title, paras: paras };
  }

  /* ---------- Entrada ---------- */
  function read(file, onProgress) {
    return readBuffer(file).then(function (buf) {
      var bytes = new Uint8Array(buf);
      var kind = kindOf(bytes, file.name);
      var job;
      if (kind === 'pdf') job = readPdf(bytes, onProgress);
      else if (kind === 'docx') job = readDocx(bytes);
      else if (kind === 'txt') {
        var text = new TextDecoder('utf-8').decode(bytes).replace(/\r/g, '');
        job = Promise.resolve({ title: '', paras: text.split(/\n\s*\n/).map(function (p) { return p.replace(/\s*\n\s*/g, ' ').trim(); }).filter(Boolean) });
      } else if (kind === 'doc') return Promise.reject(new Error('doc'));
      else return Promise.reject(new Error('tipo'));
      return job.then(function (r) {
        r.kind = kind;
        r.title = r.title || baseName(file.name);
        r.text = r.paras.join('\n\n');
        if (!r.text.replace(/[^A-Za-z]/g, '').length) throw new Error(kind === 'pdf' ? 'vacio-pdf' : 'vacio');
        return r;
      });
    });
  }

  function message(err) {
    return ({
      doc: 'Ese es un Word antiguo (.doc). Ábrelo y guárdalo como .docx o PDF, y vuelve a cargarlo.',
      tipo: 'Ese archivo no es Word, PDF ni texto. Elige un .docx, .pdf o .txt.',
      docx: 'No se pudo leer ese Word. Prueba guardándolo otra vez como .docx o PDF.',
      'vacio-pdf': 'Ese PDF no tiene texto que se pueda copiar (parece escaneado como foto). Prueba con otro archivo.',
      vacio: 'El documento no tiene texto en inglés para leer.',
      lib: 'No se pudo abrir el lector de documentos. Cierra la app y vuelve a intentarlo.'
    })[err && err.message] || 'No se pudo leer el documento. Prueba con otro archivo.';
  }

  window.DocImport = { read: read, message: message };
})();
