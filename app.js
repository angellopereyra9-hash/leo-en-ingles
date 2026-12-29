(function () {
  'use strict';
  var A = window.Android || null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = Covers.esc;

  // Visores antiguos (Android System WebView < 84) no entienden "gap" en flex: se marca para usar márgenes
  (function () {
    var d = document.createElement('div');
    d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    d.appendChild(document.createElement('div'));
    d.appendChild(document.createElement('div'));
    document.body.appendChild(d);
    var ok = d.scrollHeight === 1;
    document.body.removeChild(d);
    if (!ok) document.documentElement.className += ' nogap';
  })();

  /* ---------- Almacenamiento (archivos de la app en Android) ---------- */
  var Store = {
    get: function (k, d) {
      try {
        var v = A ? A.load(k) : localStorage.getItem('leo_' + k);
        return v ? JSON.parse(v) : d;
      } catch (e) { return d; }
    },
    set: function (k, v) {
      try {
        var s = JSON.stringify(v);
        if (A) A.save(k, s); else localStorage.setItem('leo_' + k, s);
      } catch (e) { /* sin espacio o sin permiso: se ignora */ }
    }
  };

  var S = {
    user: Store.get('books', []),
    progress: Store.get('progress', {}),
    phrases: Store.get('phrases', []),
    prefs: Store.get('prefs', {}),
    hidden: Store.get('hidden', []),
    favs: Store.get('favs', {}),
    view: 'library', filter: 'all', level: 'all', newId: null,
    wcache: Store.get('wcache', {})
  };
  if (S.prefs.v !== 2) { delete S.prefs.size; S.prefs.v = 2; Store.set('prefs', S.prefs); }

  function books() {
    var seeds = (window.SEED_BOOKS || []).filter(function (b) { return S.hidden.indexOf(b.id) < 0; });
    var mine = S.user.slice().sort(function (a, b) { return b.created - a.created; });
    return mine.concat(seeds);
  }
  function findBook(id) {
    var all = books();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function saveUser() { Store.set('books', S.user); }
  function genreLabel(g) { return (Covers.PAL[g] || Covers.PAL.otro).label; }
  var LEVELS = { basico: 'Básico', intermedio: 'Intermedio', avanzado: 'Avanzado' };
  function starsTxt(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }
  function metaOf(b) {
    var lv = LEVELS[b.nivel];
    return genreLabel(b.genre) + (lv ? ', ' + lv.toLowerCase() : '') + (b.seed ? '' : ', importado');
  }
  function pct(b) { var p = S.progress[b.id]; return p ? (p.pct || 0) : 0; }
  function haptic() { try { if (A && A.haptic) A.haptic(); } catch (e) {} }
  function setBars(s, sDark, n, nDark) { try { if (A && A.bars) A.bars(s, sDark, n, nDark); } catch (e) {} }

  var Lee = null; // lectura en voz alta

  /* ---------- Navegación ---------- */
  function show(v) {
    hidePop();
    closeStyle();
    if (v !== 'reader' && Lee) Lee.cierra();
    S.view = v;
    ['library', 'phrases', 'import', 'reader'].forEach(function (x) {
      $('v-' + x).classList.toggle('on', x === v);
    });
    document.body.classList.toggle('reading', v === 'reader');
    document.body.classList.toggle('importing', v === 'import');
    [].forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('on', t.dataset.view === v);
    });
    if (v === 'library') renderLibrary();
    if (v === 'phrases') renderPhrases();
    if (v === 'reader') readerBars();
    else if (v === 'import') setBars('#24161E', false, '#24161E', false);
    else setBars('#24161E', false, '#170E13', false);
    if (v !== 'reader') document.documentElement.style.background = document.body.style.background = '';
  }

  /* ---------- Biblioteca ---------- */
  function renderLibrary() {
    var all = books();
    $('lib-sub').textContent = all.length + (all.length === 1 ? ' libro' : ' libros') + ' para leer en inglés';

    var last = S.prefs.last ? findBook(S.prefs.last) : null;
    var lp = last ? pct(last) : 0;
    $('continue').innerHTML = (last && lp > 0 && lp < 100)
      ? '<button class="cont" data-open="' + esc(last.id) + '">' + Covers.html(last) +
        '<div style="flex:1"><b>Seguir leyendo</b><strong>' + esc(last.title) + '</strong>' +
        '<div class="pbar"><i style="width:' + lp + '%"></i></div></div></button>'
      : '';

    var chips = [['all', 'Todos los géneros'], ['terror', 'Terror'], ['misterio', 'Misterio'], ['drama', 'Drama']];
    ['aventura', 'romance', 'otro'].forEach(function (g) {
      if (all.some(function (b) { return b.genre === g; })) chips.push([g, genreLabel(g)]);
    });
    if (S.user.length) chips.push(['mine', 'Importados']);
    if (!chips.some(function (c) { return c[0] === S.filter; })) S.filter = 'all';
    $('chips').innerHTML = chips.map(function (c) {
      return '<button class="chip' + (c[0] === S.filter ? ' on' : '') + '" data-filter="' + c[0] + '">' + c[1] + '</button>';
    }).join('');

    $('levels-row').innerHTML = [['all', 'Todos los niveles', 0], ['basico', 'Básico', 1], ['intermedio', 'Intermedio', 2], ['avanzado', 'Avanzado', 3]].map(function (l) {
      return '<button class="chip' + (l[0] === S.level ? ' on' : '') + '" data-level="' + l[0] + '">' + l[1] +
        (l[2] ? '<small>' + starsTxt(l[2]) + '</small>' : '') + '</button>';
    }).join('');
    var sort = S.prefs.sort || 'rec';
    $('sort-row').innerHTML = '<span class="sort-lbl">Ordenar</span>' +
      [['rec', 'Recomendado'], ['new', 'Recién agregados'], ['fav', 'Favoritos']].map(function (o) {
        return '<button class="chip' + (o[0] === sort ? ' on' : '') + '" data-sort="' + o[0] + '">' + o[1] + '</button>';
      }).join('');
    var list = all.filter(function (b) {
      var okG = S.filter === 'all' || (S.filter === 'mine' ? !b.seed : b.genre === S.filter);
      var okL = S.level === 'all' || b.nivel === S.level;
      return okG && okL;
    });
    list = sortBooks(list, sort);
    $('fav-hint').hidden = !(sort === 'fav' && !all.some(function (b) { return S.favs[b.id]; }));
    var html = list.map(bookCard).join('');
    if (S.hidden.length && S.filter === 'all' && S.level === 'all') {
      html += '<button class="btn ghost restore" data-act="restore">Recuperar las historias de ejemplo</button>';
    }
    $('grid').innerHTML = html;
    $('lib-empty').hidden = list.length > 0;
  }

  /* Orden: recomendado (el de siempre), recién agregados o favoritos primero */
  function sortBooks(list, sort) {
    var pos = {};
    list.forEach(function (b, i) { pos[b.id] = i; });
    var seedIdx = {};
    (window.SEED_BOOKS || []).forEach(function (b, i) { seedIdx[b.id] = i; });
    function added(b) { return b.seed ? (seedIdx[b.id] || 0) : 1e13 + (b.created || 0); }
    var out = list.slice();
    if (sort === 'new') out.sort(function (a, b) { return added(b) - added(a) || pos[a.id] - pos[b.id]; });
    else if (sort === 'fav') out.sort(function (a, b) {
      var fa = S.favs[a.id] || 0, fb = S.favs[b.id] || 0;
      if (!!fa !== !!fb) return fa ? -1 : 1;
      return (fb - fa) || pos[a.id] - pos[b.id];
    });
    return out;
  }
  function toggleFav(id) {
    var on = !S.favs[id];
    if (on) S.favs[id] = Date.now(); else delete S.favs[id];
    Store.set('favs', S.favs);
    haptic();
    renderLibrary();
    toast(on ? 'Agregado a favoritos' : 'Quitado de favoritos');
  }
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';

  function bookCard(b) {
    var p = pct(b);
    var meta = metaOf(b);
    var line2 = p >= 100 ? '<div>Terminado</div>' : (p > 0 ? '<div class="pbar"><i style="width:' + p + '%"></i></div>' : '');
    // div y no <button>: en la tablet Huawei el botón no estiraba la portada y quedaba con 0 de ancho
    return '<div class="book" role="button" tabindex="0" data-open="' + esc(b.id) + '">' +
      (b.id === S.newId ? '<span class="bk-new">Nuevo</span>' : '') +
      '<button class="bk-fav' + (S.favs[b.id] ? ' on' : '') + '" data-fav="' + esc(b.id) + '" aria-pressed="' + (S.favs[b.id] ? 'true' : 'false') +
      '" aria-label="' + (S.favs[b.id] ? 'Quitar de favoritos' : 'Marcar como favorito') + '">' + HEART + '</button>' +
      Covers.html(b) + '<div class="bk-title">' + esc(b.title) + '</div>' +
      '<div class="bk-meta">' + esc(meta) + line2 + '</div></div>';
  }

  /* Mantener presionado un libro para eliminarlo */
  var lp = { t: null }, suppressClick = false;
  $('grid').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.book');
    if (!b || e.target.closest('.bk-fav')) return;
    lp.x = e.clientX; lp.y = e.clientY;
    clearTimeout(lp.t);
    lp.t = setTimeout(function () {
      lp.t = null; suppressClick = true; haptic();
      setTimeout(function () { suppressClick = false; }, 900);
      askDelete(b.dataset.open);
    }, 650);
  });
  $('grid').addEventListener('pointermove', function (e) {
    if (lp.t && (Math.abs(e.clientX - lp.x) > 10 || Math.abs(e.clientY - lp.y) > 10)) { clearTimeout(lp.t); lp.t = null; }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
    $('grid').addEventListener(ev, function () { clearTimeout(lp.t); lp.t = null; });
  });
  $('grid').addEventListener('contextmenu', function (e) { e.preventDefault(); });
  $('grid').addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('book')) { e.preventDefault(); e.target.click(); }
  });

  var sheetYes = null;
  function askDelete(id) {
    var b = findBook(id);
    if (!b) return;
    $('sheet-title').textContent = '¿Eliminar «' + b.title + '»?';
    $('sheet-msg').textContent = b.seed
      ? 'Se quitará de tu biblioteca. Puedes recuperarla después.'
      : 'Se borrará este libro. Tus frases guardadas se mantienen.';
    sheetYes = function () {
      if (b.seed) { S.hidden.push(b.id); Store.set('hidden', S.hidden); }
      else { S.user = S.user.filter(function (x) { return x.id !== b.id; }); saveUser(); }
      delete S.progress[b.id]; Store.set('progress', S.progress);
      if (S.favs[b.id]) { delete S.favs[b.id]; Store.set('favs', S.favs); }
      if (S.prefs.last === b.id) { delete S.prefs.last; Store.set('prefs', S.prefs); }
      renderLibrary();
      toast('Libro eliminado');
    };
    $('sheet').hidden = false;
  }
  function closeSheet() { $('sheet').hidden = true; sheetYes = null; }
  $('sheet-no').onclick = closeSheet;
  $('sheet-yes').onclick = function () { var f = sheetYes; closeSheet(); if (f) f(); };
  $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) closeSheet(); });

  /* ---------- Frases guardadas ---------- */
  function phKey(en) { return String(en).toLowerCase().replace(/\s+/g, ' ').trim(); }
  function phIndex(en) {
    var k = phKey(en);
    for (var i = 0; i < S.phrases.length; i++) if (phKey(S.phrases[i].en) === k) return i;
    return -1;
  }
  function isSaved(en) { return phIndex(en) >= 0; }
  function savePhrase(en, es, book, ctx) {
    if (isSaved(en)) return;
    S.phrases.unshift({ en: en, es: es, ctx: ctx || '', book: book.title, bookId: book.id, t: Date.now() });
    Store.set('phrases', S.phrases); updateBadge();
  }
  function removePhrase(en) {
    var i = phIndex(en);
    if (i < 0) return null;
    var item = S.phrases.splice(i, 1)[0];
    Store.set('phrases', S.phrases); updateBadge();
    return { item: item, i: i };
  }
  function updateBadge() {
    var n = S.phrases.length, b = $('ph-badge');
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  }
  function renderPhrases() {
    var n = S.phrases.length;
    var q = $('ph-search').value.trim().toLowerCase();
    $('ph-sub').textContent = n ? (n + (n === 1 ? ' palabra guardada para repasar' : ' palabras guardadas para repasar')) : 'Tu lista para repasar';
    $('ph-search-wrap').hidden = !n;
    $('ph-empty').hidden = n > 0;
    var list = S.phrases.filter(function (p) {
      return !q || p.en.toLowerCase().indexOf(q) >= 0 || String(p.es || '').toLowerCase().indexOf(q) >= 0;
    });
    $('plist').innerHTML = list.map(function (p) {
      return '<li class="pitem"><div><p class="e">' + esc(p.en) + '</p><p class="s">' + esc(p.es || 'Sin traducción') + '</p>' +
        (p.ctx && p.ctx !== p.en ? '<p class="x">«' + esc(p.ctx) + '»</p>' : '') +
        '<p class="b">' + esc(p.book) + '</p></div><button data-del="' + esc(p.en) + '" aria-label="Quitar palabra">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>';
    }).join('') + (n && !list.length ? '<li class="empty"><p>No hay palabras que coincidan con «' + esc(q) + '».</p></li>' : '');
  }
  $('ph-search').addEventListener('input', renderPhrases);
  function delPhrase(en) {
    var r = removePhrase(en);
    if (!r) return;
    renderPhrases();
    toast('Palabra quitada', 'Deshacer', function () {
      S.phrases.splice(r.i, 0, r.item); Store.set('phrases', S.phrases); updateBadge(); renderPhrases();
    });
  }

  /* ---------- Traductor (ML Kit en el teléfono, o en línea si no está disponible) ---------- */
  var Tr = {
    seq: 0, cbs: {}, engine: null, preparing: null,
    call: function (kind, arg, timeout) {
      return new Promise(function (res) {
        var id = kind + (++Tr.seq);
        Tr.cbs[id] = function (text, err) {
          if (!Tr.cbs[id]) return;
          delete Tr.cbs[id];
          res({ text: text, err: err });
        };
        setTimeout(function () { if (Tr.cbs[id]) Tr.cbs[id](null, 'timeout'); }, timeout);
        try {
          if (!A) throw new Error('nobridge');
          if (kind === 'p') A.prepare(id); else A.translate(id, arg);
        } catch (e) { Tr.cbs[id](null, 'nobridge'); }
      });
    },
    ensure: function () {
      if (Tr.engine) return Promise.resolve(Tr.engine);
      if (!Tr.preparing) {
        Tr.preparing = Tr.call('p', null, 180000).then(function (r) {
          Tr.engine = r.text || 'web';
          Tr.preparing = null;
          return Tr.engine;
        });
      }
      return Tr.preparing;
    },
    one: function (text) { return Tr.call('t', text, 25000); },
    msg: function (e) {
      return ({
        offline: 'Sin conexión a internet. Conéctate y toca la frase otra vez.',
        quota: 'El traductor en línea llegó a su límite de hoy. Intenta mañana.',
        timeout: 'El traductor tardó demasiado. Toca la frase otra vez.',
        nobridge: 'El traductor funciona dentro de la app instalada.'
      })[e] || 'No se pudo traducir. Toca la frase otra vez.';
    }
  };

  /* ---------- Lector ---------- */
  var R = { book: null, chunks: [], spans: [], page: 0, pages: 1, step: 1, two: false };

  function openBook(id) {
    var b = findBook(id);
    if (!b) return;
    R.book = b;
    S.prefs.last = id; Store.set('prefs', S.prefs);
    if (S.newId === id) S.newId = null;
    $('r-title').textContent = b.title;
    applyStyle();
    buildFlow(b);
    R.page = 0;
    show('reader');
    fontReady(function () { if (R.book === b && S.view === 'reader') layout(true); });
  }

  function buildFlow(b) {
    R.chunks = [];
    var h = '<header class="tp"><h1>' + esc(b.title) + '</h1>' + (b.es ? '<p class="tes">' + esc(b.es) + '</p>' : '') +
      '<span class="tg">' + esc(genreLabel(b.genre) + (LEVELS[b.nivel] ? ', nivel ' + LEVELS[b.nivel].toLowerCase() + ' ' + starsTxt(Covers.STARS[b.nivel]) : '')) + '</span>' +
      (b.focus && b.focus.length ? '<h3>Lo que practicas en esta historia</h3><ul>' +
        b.focus.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
      '<p class="hint">Toca una palabra para ver su traducción y escuchar cómo se pronuncia. Toca otra parte de la pantalla para ocultarla. ' +
      'Desliza hacia la izquierda para pasar de página.</p></header>';
    b.paras.forEach(function (p, pi) {
      h += '<p data-p="' + pi + '"' + (pi === 0 ? ' class="first"' : '') + '>';
      p.forEach(function (c, ci) {
        var k = R.chunks.length;
        R.chunks.push({ en: c[0], es: c[1], pi: pi, ci: ci, err: null });
        h += '<span class="c" data-k="' + k + '">' + wordsHtml(c[0], k) + '</span> ';
      });
      h += '</p>';
    });
    h += '<div class="fin"><p>Fin</p><button data-act="home">Volver a la biblioteca</button><i class="endmark" id="endmark"></i></div>';
    $('flow').innerHTML = h;
    R.spans = [].slice.call($('flow').querySelectorAll('.c'));
    if (Lee) Lee.texto();
  }

  var WORD_RE = /[A-Za-zÀ-ÖØ-öø-ÿ](?:[A-Za-zÀ-ÖØ-öø-ÿ'’\-]*[A-Za-zÀ-ÖØ-öø-ÿ])?/g;
  function wordsHtml(text, k) {
    var out = '', last = 0, m, n = 0;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(text))) {
      out += esc(text.slice(last, m.index));
      out += '<span class="w' + (isSaved(m[0]) ? ' saved' : '') + '" data-n="' + (n++) + '">' + (S.prefs.bionic ? bioHtml(m[0]) : esc(m[0])) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  }

  function pageOf(el) {
    var fr = $('flow').getBoundingClientRect(), r = el.getBoundingClientRect();
    return Math.max(0, Math.floor((r.left - fr.left + 2) / R.step));
  }
  // Primer trozo cuya página es >= p (búsqueda binaria; las páginas crecen en orden)
  function firstChunkFrom(p) {
    var lo = 0, hi = R.spans.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (pageOf(R.spans[mid]) >= p) { ans = mid; hi = mid - 1; } else lo = mid + 1;
    }
    return ans;
  }
  function chunkOnPage(p) {
    var k = firstChunkFrom(p);
    return (k >= 0 && pageOf(R.spans[k]) === p) ? k : -1;
  }

  // Trozo de texto que está a la vista, para volver a él cuando cambia el tamaño o la letra
  function anchor() {
    var k = R.spans.length ? chunkOnPage(R.page) : -1;
    if (k < 0 && R.page > 0) k = R.page >= R.pages - 1 ? R.spans.length - 1 : firstChunkFrom(R.page);
    return k;
  }

  function layout(restore, at) {
    var st = $('stage'), fl = $('flow');
    var keep;
    if (restore) {
      var pr = S.progress[R.book.id];
      keep = (pr && pr.pct < 100) ? pr.k : -1;
    } else keep = at != null ? at : anchor();

    var W = st.clientWidth, H = st.clientHeight;
    if (!W || !H) return;
    var fs = S.prefs.size || (Math.min(window.innerWidth, window.innerHeight) >= 600 ? 19 : 17);
    fl.style.setProperty('--fs', fs + 'px');
    var two = W >= 760 && window.innerWidth > window.innerHeight;
    var G = two ? Math.round(W * 0.08) : 60;
    var colW = two ? (W - G) / 2 : W;
    fl.style.width = W + 'px';
    fl.style.height = H + 'px';
    fl.style.columnWidth = colW + 'px';
    fl.style.columnGap = G + 'px';
    R.step = W + G; R.two = two; R.col = colW;
    fl.style.transition = 'none';
    setX(0);
    R.pages = pageOf($('endmark')) + 1;
    var p = (keep >= 0 && R.spans[keep]) ? pageOf(R.spans[keep]) : 0;
    go(p, false, true);
  }

  function setX(x) { $('flow').style.transform = 'translate3d(' + x + 'px,0,0)'; }

  function go(p, anim, porLetra) {
    p = Math.max(0, Math.min(R.pages - 1, p));
    hidePop();
    R.page = p;
    var fl = $('flow');
    fl.style.transition = anim === false ? 'none' : '';
    setX(-p * R.step);
    var label = R.two
      ? 'Páginas ' + (p * 2 + 1) + ' y ' + (p * 2 + 2) + ' de ' + (R.pages * 2)
      : 'Página ' + (p + 1) + ' de ' + R.pages;
    $('r-page').textContent = label;
    $('r-pbar').style.width = (R.pages > 1 ? (p / (R.pages - 1)) * 100 : 100) + '%';
    $('r-prev').disabled = p === 0;
    $('r-next').disabled = p === R.pages - 1;
    saveProgress();
    if (Lee) Lee.hoja(p, porLetra);
  }

  function saveProgress() {
    if (!R.book) return;
    var last = R.page >= R.pages - 1;
    var k = chunkOnPage(R.page);
    var value = last ? 100 : Math.round((Math.max(0, k) / Math.max(1, R.chunks.length)) * 100);
    var old = S.progress[R.book.id];
    if (R.page === 0 && old && old.pct === 100) return; // releyendo un libro terminado
    S.progress[R.book.id] = { k: k, pct: value };
    Store.set('progress', S.progress);
  }

  /* Gestos: deslizar para pasar página, tocar para traducir */
  var drag = null;
  var stage = $('stage');
  stage.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    drag = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, moved: false };
  });
  stage.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      drag.moved = true;
      hidePop();
      $('flow').style.transition = 'none';
      try { stage.setPointerCapture(drag.id); } catch (err) {}
    }
    if (drag.moved) {
      var edge = (R.page === 0 && dx > 0) || (R.page === R.pages - 1 && dx < 0);
      setX(-R.page * R.step + (edge ? dx * 0.25 : dx));
    }
  });
  stage.addEventListener('pointerup', function (e) {
    if (!drag) return;
    var d = drag; drag = null;
    var dx = e.clientX - d.x, dy = e.clientY - d.y, fast = Date.now() - d.t < 260;
    if (d.moved) {
      if (dx < -60 || (fast && dx < -24)) go(R.page + 1);
      else if (dx > 60 || (fast && dx > 24)) go(R.page - 1);
      else go(R.page);
      return;
    }
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      var w = e.target.closest('.w');
      if (w) { Lee.pausa(); tapWord(w); }
      else if (!e.target.closest('button')) hidePop();
    }
  });
  stage.addEventListener('pointercancel', function () { if (drag && drag.moved) go(R.page); drag = null; });
  stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // Tocar fuera de la ventanita (barras, márgenes) la oculta
  document.addEventListener('pointerdown', function (e) {
    if (!P.el) return;
    if (e.target.closest('#pop') || e.target.closest('#stage')) return;
    hidePop();
  }, true);

  $('r-prev').onclick = function () { go(R.page - 1); };
  $('r-next').onclick = function () { go(R.page + 1); };
  $('r-smaller').onclick = function () { fontStep(-1); };
  $('r-bigger').onclick = function () { fontStep(1); };
  function fontStep(d) {
    var cur = parseFloat($('flow').style.getPropertyValue('--fs')) || 18;
    S.prefs.size = Math.max(13, Math.min(32, cur + d));
    Store.set('prefs', S.prefs);
    layout(false);
  }
  document.addEventListener('keydown', function (e) {
    if (S.view !== 'reader') return;
    if (!$('styl').hidden && e.key !== 'Escape') return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') go(R.page + 1);
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(R.page - 1);
    if (e.key === 'Escape') { hidePop(); closeStyle(); }
  });
  var rz;
  window.addEventListener('resize', function () {
    hidePop();
    clearTimeout(rz);
    rz = setTimeout(function () { if (S.view === 'reader') layout(false, ST.at); }, 180);
  });

  /* ---------- Letra, colores y lectura biónica (igual que en Astra) ---------- */
  var THEMES = {
    leo: ['Leo', '#000000', '#F3E3C8'], noche: ['Noche', '#12101A', '#EFE5D2'], negro: ['Negro', '#000000', '#D9CDB8'],
    sepia: ['Sepia', '#F1E3C6', '#3A2A18'], blanco: ['Blanco', '#FFFFFF', '#1A1820'], verde: ['Bosque', '#16241D', '#DDE8D6'], gris: ['Niebla', '#D8D7DE', '#24222C']
  };
  var FONTS = {
    lit: ['Literata', "'Lit',Georgia,serif", ''], nun: ['Nunito', "'Nun',sans-serif", ''], atk: ['Alta legibilidad', "'Atk',sans-serif", ''], ser: ['Clásica', "'Noto Serif','Times New Roman',serif", ''],
    ral: ['Raleway', "'Ral',sans-serif", 'Delgadas'], jos: ['Jost', "'Jos',sans-serif", 'Delgadas'], cor: ['Cormorant', "'Cor',serif", 'Delgadas'],
    rsl: ['Roboto Slab', "'Rsl',serif", 'Gruesas'], lex: ['Lexend', "'Lex',sans-serif", 'Gruesas'],
    gre: ['Grenze', "'Gre',serif", 'Góticas'], tex: ['Texturina', "'Tex',serif", 'Góticas'], alm: ['Almendra', "'Alm',serif", 'Góticas'], unc: ['Uncial', "'Unc',serif", 'Góticas'], uni: ['Fraktur', "'Uni',serif", 'Góticas']
  };
  var ST = { at: null, t: null, seq: 0 };
  (function () {
    var d = { font: 'lit', theme: 'leo', bg: '#000000', fg: '#F3E3C8', bionic: false, bi: 4, bt: 75, vcol: '#4285F4' };
    for (var k in d) if (S.prefs[k] == null) S.prefs[k] = d[k];
  })();
  function savePrefs() { Store.set('prefs', S.prefs); }
  function fontOf() { return FONTS[S.prefs.font] || FONTS.lit; }
  function colors() {
    var t = THEMES[S.prefs.theme];
    return t ? { bg: t[1], fg: t[2] } : { bg: S.prefs.bg, fg: S.prefs.fg };
  }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  // Mezcla: v = 1 es el color a, v = 0 es el color b
  function mix(a, b, v) {
    var x = rgb(a), y = rgb(b);
    return 'rgb(' + x.map(function (c, i) { return Math.round(c * v + y[i] * (1 - v)); }).join(',') + ')';
  }
  function lum(h) {
    var c = rgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  }
  // Color con que se pinta el texto al escuchar: tan fuerte como se pueda sin que las letras dejen de leerse
  function marcado(col, c, light) {
    var x = rgb(col), y = rgb(c.bg), a = light ? .6 : .78, f = lum(c.fg);
    for (; a > .16; a -= .02) {
      var l = lum('#' + x.map(function (v, i) { return ('0' + Math.round(v * a + y[i] * (1 - a)).toString(16)).slice(-2); }).join(''));
      if ((Math.max(l, f) + .05) / (Math.min(l, f) + .05) >= 4.5) break;
    }
    var ya = a * .55, q = 'rgba(' + x.join(',') + ',';
    return { ya: q + ya.toFixed(3) + ')', va: q + ((a - ya) / (1 - ya)).toFixed(3) + ')' };
  }
  function readerBars() {
    var c = colors(), light = lum(c.bg) > .3;
    setBars(c.bg, light, c.bg, light);
    document.documentElement.style.background = document.body.style.background = c.bg;
  }
  // «bi» gradúa el resaltado (1 a 10; hasta 3 engrosa la letra normal, desde 4 usa la negrita) y «bt» cuánto se ve el resto de la palabra
  function applyStyle() {
    var p = S.prefs, c = colors(), r = $('v-reader').style;
    var a = lum(c.fg), b = lum(c.bg), light = b > .3, contrast = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    var ui = contrast < 3 ? (light ? '#000000' : '#FFFFFF') : c.fg; // los botones siempre se ven, aunque letra y fondo se parezcan
    var n = Math.max(1, Math.min(10, +p.bi || 4)), dim = Math.max(10, Math.min(100, +p.bt || 75)) / 100;
    var bio = { '--biw': n < 4 ? 400 : 800, '--bis': (n < 4 ? (n - 1) * .014 : (n - 4) * .007).toFixed(3) + 'em', '--bic': mix(c.fg, c.bg, dim), '--fg': c.fg };
    var marca = marcado(p.vcol, c, light);
    var v = {
      '--night': c.bg, '--ink': c.fg, '--ink2': p.theme === 'leo' ? '#A8957B' : mix(ui, c.bg, .7), '--line': mix(ui, c.bg, .16), '--soft': mix(ui, c.bg, .07),
      '--ya': marca.ya, '--va': marca.va,
      '--rf': fontOf()[1], '--acc': light ? '#A8481C' : '#F7B538', '--onacc': light ? '#FFFFFF' : '#000000', '--rh1': p.theme === 'leo' ? '#FFF1DF' : c.fg
    }, k;
    for (k in v) r.setProperty(k, v[k]);
    for (k in bio) r.setProperty(k, bio[k]);
    $('flow').classList.toggle('bio', !!p.bionic);
    var e = $('bio-p');
    if (e) {
      for (k in bio) e.style.setProperty(k, bio[k]);
      e.style.background = c.bg; e.style.fontFamily = fontOf()[1];
    }
    if (S.view === 'reader') readerBars();
  }
  // Primeras letras de cada palabra en negrita. Una contracción (don't) cuenta como una sola palabra
  function bioHtml(w) {
    return w.split(/([-\s]+)/).map(function (x) {
      var n = x.replace(/['’]/g, '').length;
      if (!n || /^[-\s]/.test(x)) return esc(x);
      var k = n <= 3 ? 1 : Math.ceil(n * .42), i = 0, c = 0;
      while (c < k) { if (x[i] !== "'" && x[i] !== '’') c++; i++; }
      return '<b class="bi">' + esc(x.slice(0, i)) + '</b>' + esc(x.slice(i));
    }).join('');
  }
  // Espera a que la letra elegida esté lista antes de repartir las páginas
  function fontReady(fn) {
    var go = function () { requestAnimationFrame(fn); };
    if (!document.fonts || !document.fonts.load) return go();
    var f = fontOf()[1].split(',')[0];
    var all = Promise.all(['400', '600', '800', 'italic 400'].map(function (x) { return document.fonts.load(x + ' 18px ' + f, 'Aa'); }));
    Promise.race([all, new Promise(function (r) { setTimeout(r, 2500); })]).then(go, go);
  }
  function relayout() {
    var q = ++ST.seq;
    clearTimeout(ST.t);
    ST.t = setTimeout(function () {
      fontReady(function () { if (q === ST.seq && S.view === 'reader') layout(false, ST.at); });
    }, 140);
  }

  function openStyle() {
    hidePop();
    ST.at = anchor();
    $('styl').hidden = false;
    renderStyle();
    $('styl-in').scrollTop = 0;
  }
  function closeStyle() {
    if ($('styl').hidden) return;
    $('styl').hidden = true;
    ST.at = null;
  }
  function renderStyle() {
    var p = S.prefs, box = $('styl-in'), y = box.scrollTop, f = fontOf(), c = colors(), mine = !THEMES[p.theme];
    function rng(k, l, a, b, st, val) {
      return '<div class="opt"><span>' + l + '</span><input type="range" data-sr="' + k + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + p[k] +
        '" aria-label="' + l + '"><output>' + val + '</output></div>';
    }
    var h = '<div class="opt tg-row"><span id="bio-l">Lectura biónica<small>Primeras letras en negrita</small></span>' +
      '<button class="tog' + (p.bionic ? ' on' : '') + '" data-sb="1" role="switch" aria-checked="' + !!p.bionic + '" aria-labelledby="bio-l"></button></div>';
    if (p.bionic) {
      h += '<div class="biox"><p id="bio-p" class="bio" lang="en">' + 'This is how your books will look while you read.'.split(' ').map(bioHtml).join(' ') + '</p>' +
        rng('bi', 'Resaltado', 1, 10, 1, p.bi) + rng('bt', 'Resto de la palabra', 10, 100, 5, p.bt + ' %') +
        '<button class="btn" data-s0="1">Volver a lo normal</button></div>';
    }
    h += '<span class="lb">Letra</span>' + ['', 'Delgadas', 'Gruesas', 'Góticas'].map(function (g) {
      return (g ? '<p class="fgr">' + g + '</p>' : '') + '<div class="fonts">' + Object.keys(FONTS).filter(function (k) { return FONTS[k][2] === g; }).map(function (k) {
        return '<button data-sf="' + k + '" aria-pressed="' + (f === FONTS[k]) + '" class="' + (f === FONTS[k] ? 'on' : '') + '" style="font-family:' + FONTS[k][1] + '">' + FONTS[k][0] + '</button>';
      }).join('') + '</div>';
    }).join('');
    h += '<span class="lb">Color de la página</span><div class="sws">' + Object.keys(THEMES).map(function (k) {
      return '<button data-st="' + k + '" aria-pressed="' + (p.theme === k) + '" class="' + (p.theme === k ? 'on' : '') + '"><i style="background:' + THEMES[k][1] + ';color:' + THEMES[k][2] + '">Aa</i>' + THEMES[k][0] + '</button>';
    }).join('') + '</div><span class="lb">Mis colores</span><div class="sws">' +
      '<label class="' + (mine ? 'on' : '') + '"><i id="sw-bg" style="background:' + c.bg + ';color:' + c.fg + '">Aa</i>Fondo<input type="color" data-sc="bg" value="' + c.bg + '"></label>' +
      '<label class="' + (mine ? 'on' : '') + '"><i id="sw-fg" style="background:' + c.fg + ';color:' + c.bg + '">A</i>Letra<input type="color" data-sc="fg" value="' + c.fg + '"></label></div>';
    box.innerHTML = h;
    box.scrollTop = y;
    applyStyle();
  }
  $('r-style').onclick = openStyle;
  $('styl-ok').onclick = closeStyle;
  $('styl').addEventListener('click', function (e) { if (e.target === $('styl')) closeStyle(); });
  $('styl-in').addEventListener('input', function (e) {
    var d = e.target.dataset, p = S.prefs;
    if (d.sr) {
      p[d.sr] = +e.target.value;
      e.target.nextElementSibling.textContent = d.sr === 'bt' ? p.bt + ' %' : p[d.sr];
      savePrefs(); applyStyle();
      if (d.sr === 'bi') relayout();
    } else if (d.sc) {
      var c = colors();
      p.bg = c.bg; p.fg = c.fg; p[d.sc] = e.target.value; p.theme = 'mio';
      savePrefs(); applyStyle();
      $('sw-bg').style.background = $('sw-fg').style.color = p.bg;
      $('sw-bg').style.color = $('sw-fg').style.background = p.fg;
    }
  });
  $('styl-in').addEventListener('change', function (e) { if (e.target.dataset.sc) renderStyle(); });
  $('styl-in').addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    var d = t.dataset, p = S.prefs;
    if (d.sb) { p.bionic = !p.bionic; applyStyle(); buildFlow(R.book); relayout(); }
    else if (d.s0) { p.bi = 4; p.bt = 75; relayout(); }
    else if (d.sf) { p.font = d.sf; relayout(); }
    else if (d.st) { p.theme = d.st; p.bg = THEMES[d.st][1]; p.fg = THEMES[d.st][2]; }
    else return;
    savePrefs(); haptic(); renderStyle();
  });

  /* ---------- Lectura en voz alta con el texto pintado (voz.js) ---------- */
  Lee = window.Voz({
    prefs: S.prefs, save: savePrefs, color: applyStyle, toast: function (m) { toast(m); }, go: function (p) { go(p); },
    page: function () { return R.page; }, step: function () { return R.step; }, col: function () { return R.col; }
  });

  /* ---------- Voz en inglés ---------- */
  var Voice = {
    status: function () {
      try { if (A && A.ttsStatus) return A.ttsStatus(); } catch (e) {}
      return window.speechSynthesis ? 1 : -1;
    },
    speak: function (text, rate, btn) {
      var ok = false;
      try {
        if (A && A.speak) ok = A.speak(text, rate);
        else if (window.speechSynthesis) {
          speechSynthesis.cancel();
          var u = new SpeechSynthesisUtterance(text);
          u.lang = 'en-US'; u.rate = rate;
          speechSynthesis.speak(u); ok = true;
        }
      } catch (e) { ok = false; }
      if (ok && btn) { btn.classList.add('on'); setTimeout(function () { btn.classList.remove('on'); }, 700); }
      if (!ok) {
        var st = Voice.status();
        if (st === 0) toast('La voz se está preparando. Toca otra vez en un momento.');
        else toast('Tu equipo no tiene una voz en inglés instalada.', A && A.openTtsSettings ? 'Configurar' : null, function () { A.openTtsSettings(); });
      }
    },
    stop: function () { try { if (A && A.stopSpeaking) A.stopSpeaking(); else if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
  };
  $('pop-say').onclick = function () { if (P.word) Voice.speak(P.word, 0.85, this); };
  $('pop-say2').onclick = function () { var c = R.chunks[P.k]; if (c) Voice.speak(c.en, 0.9, this); };

  /* ---------- Ventanita de traducción por palabra ---------- */
  var P = { el: null, word: '', k: -1, es: null };

  function normWord(w) { return String(w).toLowerCase().replace(/[’`]/g, "'"); }
  // Busca la palabra en el diccionario; si no está, prueba su forma base (walked → walk)
  function lookup(word) {
    var D = window.DICT || {}, w = normWord(word);
    if (D[w]) return { es: D[w] };
    var c = S.wcache[w];
    if (c) return { es: c };
    if (/'s$/.test(w) && D[w.slice(0, -2)]) return { es: D[w.slice(0, -2)], note: 'de «' + w.slice(0, -2) + '» (posesivo)' };
    var rules = [
      [/ies$/, 'y'], [/ied$/, 'y'], [/ier$/, 'y'], [/iest$/, 'y'], [/ily$/, 'y'],
      [/([bdfgklmnprstvz])\1(ed|ing|er|est)$/, '$1'],
      [/ing$/, 'e'], [/ing$/, ''], [/ed$/, 'e'], [/ed$/, ''], [/d$/, ''],
      [/es$/, ''], [/s$/, ''], [/er$/, 'e'], [/er$/, ''], [/est$/, 'e'], [/est$/, ''], [/ly$/, ''], [/ness$/, ''], [/ful$/, '']
    ];
    for (var i = 0; i < rules.length; i++) {
      if (!rules[i][0].test(w)) continue;
      var base = w.replace(rules[i][0], rules[i][1]);
      if (base.length > 1 && base !== w && D[base]) return { es: D[base], note: 'de «' + base + '»' };
    }
    return null;
  }

  function tapWord(span) {
    if (P.el === span) { hidePop(); return; }
    hidePop();
    var chunk = span.closest('.c');
    P.el = span; P.word = span.textContent; P.k = chunk ? +chunk.dataset.k : -1;
    span.classList.add('on');
    $('pop-en').textContent = P.word;
    $('pop-phrase').hidden = true;
    $('pop-more').hidden = P.k < 0;
    var hit = lookup(P.word);
    var isName = !hit && /^[A-ZÀ-Ö]/.test(P.word) && !sentenceStart(span, P.k);
    if (hit) setWord(hit.es, hit.note);
    else if (isName) setWord('Nombre propio', null, true);
    else { setWord(null); onlineWord(span, P.word); }
    $('pop').hidden = false;
    placePop(span);
    haptic();
  }
  // ¿La palabra empieza una oración? (si no, una mayúscula indica un nombre propio)
  function sentenceStart(span, k) {
    var before = '', node = span.previousSibling;
    while (node) { before = node.textContent + before; node = node.previousSibling; }
    var c = R.chunks[k];
    if (!before.trim() && c && c.ci > 0) before = R.chunks[k - 1].en;
    var t = before.trim();
    return !t || /[.!?…:]["'”’)]*$/.test(t) || /["“]$/.test(t);
  }
  function setWord(es, note, plain) {
    var e = $('pop-es');
    P.es = plain ? null : es;
    if (es) { e.textContent = es; e.classList.toggle('wait', !!plain); }
    else { e.textContent = 'Buscando…'; e.classList.add('wait'); }
    $('pop-note').textContent = note || '';
    $('pop-note').hidden = !note;
    saveBtn();
  }
  function onlineWord(span, word) {
    Tr.ensure().then(function () { return Tr.one(word); }).then(function (r) {
      if (P.el !== span) return;
      if (r.text) {
        var t = r.text.trim();
        S.wcache[normWord(word)] = t; Store.set('wcache', S.wcache);
        setWord(t);
      } else setWord(Tr.msg(r.err), null, true);
      placePop(span);
    });
  }
  function saveBtn() {
    var on = isSaved(P.word);
    var b = $('pop-save');
    b.classList.toggle('on', on);
    b.querySelector('span').textContent = on ? 'Guardada' : 'Guardar';
    b.disabled = !P.es && !on;
    b.style.opacity = (!P.es && !on) ? '.45' : '';
  }
  function placePop(span) {
    var pop = $('pop');
    var rects = span.getClientRects();
    if (!rects.length) return;
    var r0 = rects[0];
    var pw = pop.offsetWidth, ph = pop.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var cx = r0.left + r0.width / 2;
    var x = Math.min(Math.max(cx - pw / 2, 12), vw - pw - 12);
    var y = r0.top - ph - 14, up = true;
    if (y < 64) { y = r0.bottom + 14; up = false; }
    if (y + ph > vh - 8) y = Math.max(8, vh - ph - 8);
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    pop.style.setProperty('--ax', Math.min(Math.max(cx - x, 22), pw - 22) + 'px');
    pop.classList.toggle('up', up);
    pop.classList.toggle('down', !up);
  }
  function hidePop() {
    if (P.el) { P.el.classList.remove('on'); Voice.stop(); }
    P.el = null; P.k = -1;
    $('pop').hidden = true;
  }
  function markSaved(word, on) {
    var key = phKey(word);
    [].forEach.call($('flow').querySelectorAll('.w'), function (w) {
      if (phKey(w.textContent) === key) w.classList.toggle('saved', on);
    });
  }
  $('pop-save').onclick = function () {
    if (!P.el) return;
    if (isSaved(P.word)) { removePhrase(P.word); markSaved(P.word, false); }
    else if (P.es) {
      var c = R.chunks[P.k];
      savePhrase(P.word, P.es, R.book, c ? c.en : '');
      markSaved(P.word, true);
    }
    saveBtn();
    haptic();
  };
  // Ver la frase completa (opcional, para dar contexto)
  $('pop-more').onclick = function () {
    var c = R.chunks[P.k], span = P.el;
    if (!c || !span) return;
    var box = $('pop-phrase');
    if (!box.hidden) { box.hidden = true; placePop(span); return; }
    $('pop-pen').textContent = c.en;
    $('pop-pes').textContent = c.es || 'Traduciendo…';
    box.hidden = false;
    placePop(span);
    if (!c.es) {
      var book = R.book;
      Tr.ensure().then(function () { return Tr.one(c.en); }).then(function (r) {
        if (r.text) { c.es = r.text; book.paras[c.pi][c.ci][1] = r.text; if (!book.seed) saveUser(); }
        if (P.el === span) { $('pop-pes').textContent = r.text || Tr.msg(r.err); placePop(span); }
      });
    }
  };

  /* ---------- Importar ---------- */
  var IM = { genre: 'terror', level: 'intermedio', img: null };
  function renderLevels() {
    $('im-levels').innerHTML = ['basico', 'intermedio', 'avanzado'].map(function (l) {
      return '<button class="lbtn' + (l === IM.level ? ' on' : '') + '" data-imlevel="' + l + '">' + LEVELS[l] +
        '<small>' + starsTxt(Covers.STARS[l]) + '</small></button>';
    }).join('');
  }
  // Reduce la imagen elegida a 640 px y la guarda como JPEG dentro del libro
  $('im-file').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function () {
      var side = 640, w = img.naturalWidth, h = img.naturalHeight, sc = Math.min(1, side / Math.min(w, h));
      var cw = Math.round(w * sc), ch = Math.round(h * sc), cv = document.createElement('canvas');
      var size = Math.min(cw, ch);
      cv.width = size; cv.height = size;
      cv.getContext('2d').drawImage(img, (w - size / sc) / 2, (h - size / sc) / 2, size / sc, size / sc, 0, 0, size, size);
      IM.img = cv.toDataURL('image/jpeg', 0.82);
      URL.revokeObjectURL(url);
      $('im-noimg').hidden = false;
      preview();
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('No se pudo abrir esa imagen. Prueba con otra.'); };
    img.src = url;
  });
  $('im-noimg').onclick = function () { IM.img = null; this.hidden = true; preview(); };

  // Cargar un documento Word, PDF o .txt y convertirlo en el texto del libro
  var MAX_WORDS = 12000;
  function docNote(msg, isErr) {
    var n = $('im-docnote');
    n.textContent = msg || ''; n.hidden = !msg; n.classList.toggle('bad', !!isErr);
  }
  $('im-doc').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    $('im-err').hidden = true;
    docNote('Leyendo ' + f.name + '…');
    DocImport.read(f, function (n, total) { docNote('Leyendo ' + f.name + ': página ' + n + ' de ' + total + '…'); }).then(function (r) {
      var paras = r.paras, out = [], words = 0, cut = false;
      for (var i = 0; i < paras.length; i++) {
        var w = Chunker.words(paras[i]);
        if (words + w > MAX_WORDS && out.length) { cut = true; break; }
        out.push(paras[i]); words += w;
      }
      $('im-text').value = out.join('\n\n');
      $('im-title').value = r.title || '';
      var where = r.pages ? r.pages + (r.pages === 1 ? ' página' : ' páginas') + ', ' : '';
      docNote('Documento cargado: ' + f.name + ' (' + where + words.toLocaleString('es') + ' palabras).' +
        (cut ? ' Es muy largo, así que se cargaron las primeras ' + MAX_WORDS.toLocaleString('es') + ' palabras.' : '') +
        ' Revisa el título y toca Crear libro.');
      preview();
      $('im-text').scrollTop = 0;
    }, function (e) {
      docNote(DocImport.message(e), true);
    });
  });

  function openImport(text) {
    show('import');
    if (text != null) $('im-text').value = text;
    $('im-err').hidden = true;
    renderGenres();
    renderLevels();
    $('im-noimg').hidden = !IM.img;
    preview();
  }
  function renderGenres() {
    $('im-genres').innerHTML = Covers.genres.map(function (g) {
      var p = Covers.PAL[g];
      return '<button class="gbtn' + (g === IM.genre ? ' on' : '') + '" data-genre="' + g + '"><i style="--c1:' + p.c1 + ';--c2:' + p.c2 + '"></i>' + p.label + '</button>';
    }).join('');
  }
  function firstWords(parsed) {
    var f = parsed.paras[0] && parsed.paras[0][0];
    return f ? f.split(' ').slice(0, 5).join(' ').replace(/[,.;:!?"“”]+/g, '') : '';
  }
  function parseForm() {
    var text = $('im-text').value;
    var parsed = Chunker.book(text);
    var n = 0;
    parsed.paras.forEach(function (p) { n += p.length; });
    var title = $('im-title').value.trim() || parsed.title || firstWords(parsed) || 'Mi historia';
    return { text: text, parsed: parsed, n: n, title: title, words: Chunker.words(text) };
  }
  function preview() {
    var f = parseForm();
    $('im-count').textContent = f.words ? f.words + ' palabras' : '';
    $('im-title').placeholder = f.parsed.title || 'Se toma de la primera línea si lo dejas vacío';
    $('im-preview').innerHTML = Covers.html({ id: 'preview', title: f.title, genre: IM.genre, nivel: IM.level, img: IM.img }) +
      '<p>' + (f.words ? f.words + ' palabras. Quedará guardado en tu biblioteca y podrás tocar cada palabra para traducirla.' : 'Pega una historia o carga un documento para ver cómo quedará tu libro.') + '</p>';
  }
  var pv;
  $('im-text').addEventListener('input', function () { $('im-err').hidden = true; clearTimeout(pv); pv = setTimeout(preview, 250); });
  $('im-title').addEventListener('input', function () { clearTimeout(pv); pv = setTimeout(preview, 150); });
  $('im-clear').onclick = function () { $('im-text').value = ''; $('im-title').value = ''; docNote(''); preview(); };
  $('im-paste').onclick = function () {
    var t = null;
    try { if (A && A.clip) t = A.clip(); } catch (e) {}
    var done = function (txt) {
      if (txt && txt.trim()) { $('im-text').value = txt; $('im-err').hidden = true; preview(); }
      else toast('No hay texto copiado. Copia la historia y vuelve a tocar Pegar.');
    };
    if (t || !navigator.clipboard) done(t);
    else navigator.clipboard.readText().then(done, function () { done(null); });
  };
  function formError(msg) { $('im-err').textContent = msg; $('im-err').hidden = false; }

  $('im-go').onclick = function () {
    var f = parseForm();
    if (f.words < 5 || !f.n) { formError('Pega o carga una historia en inglés de al menos una oración.'); return; }
    if (f.n > 4500) { formError('El texto es muy largo. Divídelo en partes de hasta unas 12 000 palabras.'); return; }
    var book = {
      id: 'u' + Date.now(), title: f.title, genre: IM.genre, nivel: IM.level, img: IM.img, seed: false, created: Date.now(), focus: [],
      paras: f.parsed.paras.map(function (p) { return p.map(function (c) { return [c, null]; }); })
    };
    S.user.push(book); saveUser();
    $('im-text').value = ''; $('im-title').value = ''; IM.img = null; docNote('');
    S.newId = book.id; S.filter = 'all';
    show('library');
    $('lib-scroll').scrollTop = 0;
    toast('Libro guardado en tu biblioteca');
  };


  /* ---------- Avisos ---------- */
  var toastT;
  function toast(msg, actLabel, act) {
    var t = $('toast');
    t.innerHTML = esc(msg) + (actLabel ? '<button id="toast-act">' + esc(actLabel) + '</button>' : '');
    t.hidden = false;
    if (actLabel) $('toast-act').onclick = function () { clearTimeout(toastT); t.hidden = true; act(); };
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.hidden = true; }, actLabel ? 5000 : (msg.length > 60 ? 6000 : 3000));
  }

  /* ---------- Clics generales ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-fav],[data-sort],[data-act],[data-open],[data-filter],[data-level],[data-imlevel],[data-view],[data-genre],[data-del]');
    if (!t) return;
    var d = t.dataset;
    if (d.fav != null) { if (suppressClick) { suppressClick = false; return; } toggleFav(d.fav); return; }
    if (d.sort) { S.prefs.sort = d.sort; Store.set('prefs', S.prefs); renderLibrary(); $('lib-scroll').scrollTop = Math.min($('lib-scroll').scrollTop, $('grid').offsetTop - 140); return; }
    if (d.act === 'home') show('library');
    else if (d.act === 'restore') { S.hidden = []; Store.set('hidden', S.hidden); renderLibrary(); toast('Historias de ejemplo recuperadas'); }
    else if (d.open != null) { if (suppressClick) { suppressClick = false; return; } openBook(d.open); }
    else if (d.filter) { S.filter = d.filter; renderLibrary(); }
    else if (d.level && t.classList.contains('chip')) { S.level = d.level; renderLibrary(); }
    else if (d.imlevel) { IM.level = d.imlevel; renderLevels(); }
    else if (d.view) show(d.view);
    else if (d.genre) { IM.genre = d.genre; renderGenres(); preview(); }
    else if (d.del != null) delPhrase(d.del);
  });
  $('fab').onclick = function () { openImport(null); };

  /* ---------- Puente con Android ---------- */
  window.App = {
    onVoz: function (id, tipo, pos) { Lee.aviso(id, tipo, pos); },
    onTr: function (id, text, err) { var f = Tr.cbs[id]; if (f) f(text, err); },
    back: function () {
      if (!$('sheet').hidden) { closeSheet(); return true; }
      if (!$('styl').hidden) { closeStyle(); return true; }
      if (P.el) { hidePop(); return true; }
      if (Lee.atras()) return true;
      if (S.view !== 'library') { show('library'); return true; }
      if (S.filter !== 'all' || S.level !== 'all') { S.filter = 'all'; S.level = 'all'; renderLibrary(); return true; }
      return false;
    },
    onShared: function () {
      var sh = null;
      try { sh = A && A.shared ? A.shared() : null; } catch (e) {}
      if (sh) openImport(sh);
    }
  };

  updateBadge();
  show('library');
  window.App.onShared();
})();
