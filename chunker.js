/* Divide un texto en inglés en párrafos y frases cortas (grupos de sentido) */
(function () {
  var ABBR = ['Mr', 'Mrs', 'Ms', 'Dr', 'St', 'Jr', 'Sr', 'Prof', 'Mt', 'vs', 'etc', 'e.g', 'i.e', 'a.m', 'p.m', 'No'];
  // Se corta ANTES de estas palabras cuando la frase ya tiene al menos 2 palabras
  var CONJ = ['and', 'but', 'or', 'so', 'because', 'when', 'while', 'until', 'before', 'after', 'although', 'though',
    'if', 'unless', 'that', 'which', 'who', 'whom', 'whose', 'where', 'as', 'since', 'whenever', 'whether', 'than'];
  // Se corta ANTES de estas palabras solo si la frase ya tiene al menos 4 palabras
  var PREP = ['with', 'without', 'into', 'through', 'from', 'to', 'in', 'on', 'at', 'for', 'about', 'under', 'behind',
    'between', 'during', 'across', 'along', 'near', 'inside', 'outside', 'towards', 'toward', 'around', 'over', 'like', 'by', 'of'];
  var MAX = 9;

  function clean(text) {
    return String(text || '')
      .replace(/\r/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\*\*|__/g, '')
      .replace(/^\s*#{1,6}\s*/gm, '')
      .replace(/^\s*[-*_]{3,}\s*$/gm, '')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  function sentences(p) {
    var s = p;
    ABBR.forEach(function (a) {
      var re = new RegExp('\\b' + a.replace('.', '\\.') + '\\.', 'g');
      s = s.replace(re, a + '\u2063');
    });
    var out = s.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g) || [s];
    return out.map(function (x) { return x.replace(/\u2063/g, '.').trim(); }).filter(Boolean);
  }

  function bare(w) { return w.toLowerCase().replace(/[^a-z']/g, ''); }

  var DET = ['a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'these', 'those', 'some', 'every', 'each'];
  var GLUE = DET.concat(['very', 'so', 'too', 'not', 'to', 'of', 'and', 'or', 'but', 'in', 'on', 'at', 'for', 'with', 'from']);

  function splitLong(piece) {
    var words = piece.split(' ');
    if (words.length <= 5) return [piece];
    var out = [], cur = [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i], b = bare(w), left = words.length - i;
      var prev = cur.length ? bare(cur[cur.length - 1]) : '';
      var brk = false;
      if (cur.length >= 2 && left >= 2 && CONJ.indexOf(b) >= 0) brk = true;
      else if (cur.length >= 4 && left >= 2 && PREP.indexOf(b) >= 0) brk = true;
      else if (cur.length >= 6 && left >= 3 && DET.indexOf(b) >= 0) brk = true;
      else if (cur.length >= MAX && left >= 3 && GLUE.indexOf(prev) < 0) brk = true;
      else if (cur.length >= 12 && left >= 2) brk = true;
      if (brk) { out.push(cur.join(' ')); cur = []; }
      cur.push(w);
    }
    if (cur.length) out.push(cur.join(' '));
    return out;
  }

  function chunks(sentence) {
    // 1) cortes por puntuación interna: , ; : — – (también tras comillas)
    var raw = sentence
      .replace(/([,;:—–]["'”’]?)\s+/g, '$1\u2064')
      .replace(/(["”])\s+(?=[a-z])/g, '$1\u2064')
      .split('\u2064');
    var out = [];
    raw.forEach(function (p) { if (p.trim()) splitLong(p.trim()).forEach(function (x) { out.push(x); }); });
    // 2) unir trozos de una sola palabra sin puntuación con el siguiente
    var merged = [];
    for (var i = 0; i < out.length; i++) {
      var c = out[i];
      if (c.split(' ').length === 1 && !/[,;:.!?"”’]$/.test(c) && i + 1 < out.length) {
        out[i + 1] = c + ' ' + out[i + 1];
        continue;
      }
      merged.push(c);
    }
    return merged;
  }

  window.Chunker = {
    clean: clean,
    // Devuelve { title, paras: [[frase, ...], ...] }
    book: function (text) {
      var t = clean(text);
      var lines = t.split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
      var title = '';
      if (lines.length > 1 && lines[0].length <= 70 && !/[.!?…,;]$/.test(lines[0]) && lines[0].split(' ').length <= 10) {
        title = lines.shift().replace(/^title:\s*/i, '').replace(/^["“]|["”]$/g, '');
      }
      var paras = lines.map(function (l) {
        var cs = [];
        sentences(l).forEach(function (s) { chunks(s).forEach(function (c) { cs.push(c); }); });
        return cs;
      }).filter(function (p) { return p.length; });
      return { title: title, paras: paras };
    },
    words: function (text) { var m = clean(text).match(/[A-Za-z’']+/g); return m ? m.length : 0; }
  };
})();
