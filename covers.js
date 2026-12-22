/* Carátulas ilustradas: un fondo por género y un dibujo por historia */
(function () {
  var PAL = {
    terror:   { c1: '#4A111C', c2: '#140509', label: 'Terror' },
    misterio: { c1: '#124147', c2: '#071B1E', label: 'Misterio' },
    drama:    { c1: '#9A3D5F', c2: '#4E1733', label: 'Drama' },
    aventura: { c1: '#2F6A45', c2: '#143222', label: 'Aventura' },
    romance:  { c1: '#D0506F', c2: '#7C1E46', label: 'Romance' },
    otro:     { c1: '#6A4CA0', c2: '#2D1D52', label: 'Otro' }
  };
  var H = '#F7B538', T = '#E5482F', P = '#FFF1DF';

  var ART = {
    'night-shift':
      '<circle cx="152" cy="122" r="14" fill="' + P + '" opacity=".9"/>' +
      '<rect x="36" y="150" width="128" height="150" fill="#1E070C"/>' +
      '<rect x="28" y="144" width="144" height="10" fill="#2E0C14"/>' +
      '<rect x="92" y="128" width="16" height="16" fill="' + T + '"/><rect x="98" y="122" width="4" height="28" fill="' + P + '"/><rect x="88" y="134" width="24" height="4" fill="' + P + '"/>' +
      grid(50, 166, 4, 4, 18, 20, 30, 30, '#36121B', [[2, 1, H]]) +
      '<circle cx="119" cy="205" r="4" fill="#1E070C"/><rect x="114" y="209" width="10" height="7" rx="3" fill="#1E070C"/>',
    'willow-street':
      '<path d="M34 300 C40 250 38 220 30 190 M36 236 C20 222 18 210 14 196 M34 214 C46 204 52 196 56 186" stroke="#0E0306" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<polygon points="64,206 112,160 160,206" fill="#24080F"/>' +
      '<rect x="72" y="204" width="80" height="96" fill="#2E0C14"/>' +
      '<circle cx="112" cy="190" r="8" fill="' + H + '"/>' +
      '<rect x="84" y="222" width="18" height="20" fill="#14050A"/><rect x="122" y="222" width="18" height="20" fill="#14050A"/>' +
      '<rect x="102" y="256" width="20" height="44" fill="#14050A"/>' +
      '<circle cx="160" cy="126" r="11" fill="' + P + '" opacity=".85"/>',
    'last-bus':
      rain(18) +
      '<rect x="22" y="182" width="160" height="66" rx="12" fill="' + T + '"/>' +
      '<rect x="22" y="232" width="160" height="16" fill="#A82B1A"/>' +
      win5() +
      '<circle cx="155" cy="204" r="6" fill="#14050A"/><rect x="146" y="210" width="18" height="10" rx="4" fill="#14050A"/>' +
      '<circle cx="58" cy="250" r="12" fill="#14050A"/><circle cx="146" cy="250" r="12" fill="#14050A"/>' +
      '<rect x="0" y="262" width="200" height="4" fill="' + P + '" opacity=".15"/>',
    'radio-voice':
      '<path d="M0 300 L70 214 L130 214 L200 300" fill="#1E070C"/>' +
      '<path d="M100 300 L100 280 M100 266 L100 252 M100 240 L100 230" stroke="' + H + '" stroke-width="4" opacity=".7"/>' +
      '<rect x="40" y="138" width="104" height="72" rx="12" fill="#7A1A2A"/>' +
      '<line x1="128" y1="140" x2="150" y2="112" stroke="' + P + '" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="74" cy="174" r="22" fill="#3B0D16"/>' +
      '<path d="M60 166h28M58 174h32M60 182h28" stroke="#7A1A2A" stroke-width="3"/>' +
      '<rect x="106" y="156" width="28" height="12" rx="3" fill="' + H + '"/><circle cx="120" cy="188" r="8" fill="' + P + '"/>' +
      '<path d="M156 160 q10 14 0 28 M166 152 q18 22 0 44" stroke="' + H + '" stroke-width="3" fill="none" stroke-linecap="round"/>',
    'blue-lady':
      '<polygon points="100,104 36,300 164,300" fill="' + H + '" opacity=".1"/>' +
      '<circle cx="100" cy="146" r="3.5" fill="' + H + '"/>' +
      '<path d="M100 146 L62 170 M100 146 L138 170" stroke="' + H + '" stroke-width="1.5" opacity=".7"/>' +
      '<rect x="56" y="168" width="88" height="112" fill="#0B2A2E" stroke="' + H + '" stroke-width="8"/>' +
      '<rect x="68" y="180" width="64" height="88" fill="none" stroke="' + H + '" stroke-width="1.5" stroke-dasharray="4 4" opacity=".6"/>',
    'letters':
      '<g transform="rotate(-9 100 210)"><rect x="46" y="176" width="112" height="72" rx="4" fill="#D9C7AE"/></g>' +
      '<rect x="40" y="186" width="120" height="78" rx="4" fill="' + P + '"/>' +
      '<path d="M40 190 L100 232 L160 190" fill="none" stroke="#C9B497" stroke-width="3"/>' +
      '<circle cx="100" cy="232" r="13" fill="' + T + '"/><circle cx="100" cy="232" r="6" fill="none" stroke="#A82B1A" stroke-width="2"/>' +
      '<path d="M60 150 q40 -26 80 0" stroke="' + H + '" stroke-width="2" fill="none" stroke-dasharray="3 6" opacity=".7"/>',
    'lighthouse':
      '<polygon points="100,166 200,132 200,196" fill="' + H + '" opacity=".28"/>' +
      '<path d="M150 204 l14 -24 l4 24 z M164 204 l10 -16 l3 16 z" fill="' + P + '" opacity=".3"/>' +
      '<polygon points="86,272 114,272 108,176 92,176" fill="' + P + '"/>' +
      '<rect x="88" y="200" width="24" height="12" fill="' + T + '"/><rect x="86" y="236" width="28" height="12" fill="' + T + '"/>' +
      '<rect x="90" y="158" width="20" height="18" fill="' + H + '"/>' +
      '<polygon points="86,158 100,144 114,158" fill="' + T + '"/>' +
      '<path d="M0 278 q16 -10 32 0 t32 0 t32 0 t32 0 t32 0 t32 0 t32 0 V300 H0 Z" fill="#0B2A2E"/>',
    'empty-chair':
      '<circle cx="100" cy="190" r="62" fill="#FFDDBF" opacity=".12"/>' +
      '<rect x="66" y="132" width="10" height="150" rx="3" fill="#F2C7A0"/>' +
      '<rect x="124" y="132" width="10" height="150" rx="3" fill="#F2C7A0"/>' +
      '<rect x="66" y="144" width="68" height="9" rx="3" fill="#F2C7A0"/><rect x="66" y="168" width="68" height="9" rx="3" fill="#F2C7A0"/>' +
      '<rect x="56" y="212" width="90" height="14" rx="4" fill="#FFDDBF"/>' +
      '<rect x="60" y="224" width="9" height="62" rx="3" fill="#E7B48A"/><rect x="134" y="224" width="9" height="62" rx="3" fill="#E7B48A"/>' +
      '<g transform="rotate(-18 166 240)"><circle cx="166" cy="262" r="16" fill="' + H + '"/><circle cx="166" cy="240" r="12" fill="' + H + '"/><rect x="163" y="178" width="6" height="56" fill="#B9822A"/><circle cx="166" cy="258" r="4" fill="#4E1733"/></g>',
    'lisbon':
      '<path d="M0 262 q50 -14 100 0 t100 0 V300 H0 Z" fill="#4E1733" opacity=".6"/>' +
      '<circle cx="150" cy="140" r="20" fill="' + H + '" opacity=".9"/>' +
      '<g transform="rotate(-12 96 214)"><rect x="40" y="186" width="112" height="56" rx="6" fill="' + H + '"/><line x1="122" y1="190" x2="122" y2="238" stroke="#B9822A" stroke-width="2" stroke-dasharray="4 4"/><rect x="52" y="198" width="54" height="6" rx="3" fill="#B9822A"/><rect x="52" y="212" width="38" height="6" rx="3" fill="#B9822A"/></g>' +
      '<g transform="rotate(7 110 232)"><rect x="54" y="206" width="112" height="56" rx="6" fill="' + P + '"/><line x1="136" y1="210" x2="136" y2="258" stroke="#C9B497" stroke-width="2" stroke-dasharray="4 4"/><rect x="66" y="218" width="54" height="6" rx="3" fill="#C9B497"/><rect x="66" y="232" width="38" height="6" rx="3" fill="#C9B497"/></g>',
    'last-match':
      '<path d="M0 300 L60 190 L140 190 L200 300 Z" fill="#7A2A49"/>' +
      '<path d="M60 190 L140 190 M30 245 L170 245 M100 190 L100 300" stroke="' + P + '" stroke-width="2" opacity=".35"/>' +
      '<line x1="150" y1="150" x2="150" y2="196" stroke="' + P + '" stroke-width="3"/>' +
      '<polygon points="150,150 172,158 150,166" fill="' + T + '"/>' +
      '<circle cx="86" cy="248" r="24" fill="' + P + '"/>' +
      '<polygon points="86,238 95,244 92,255 80,255 77,244" fill="#2A1020"/>' +
      '<path d="M86 238 L86 226 M95 244 L106 240 M92 255 L99 265 M80 255 L73 265 M77 244 L66 240" stroke="#2A1020" stroke-width="2"/>'
  };

  var GENERIC = {
    terror: '<circle cx="140" cy="140" r="22" fill="' + P + '" opacity=".88"/><circle cx="150" cy="134" r="20" fill="#2A0A11"/>' +
      '<path d="M100 300 C102 250 98 220 96 196 M98 236 C80 222 70 214 62 196 M98 222 C116 210 126 200 134 186 M96 206 C92 192 96 180 90 166" stroke="#0E0306" stroke-width="6" fill="none" stroke-linecap="round"/>',
    misterio: '<circle cx="100" cy="196" r="26" fill="' + H + '"/><polygon points="88,212 112,212 120,262 80,262" fill="' + H + '"/>' +
      '<circle cx="100" cy="196" r="10" fill="#071B1E"/><polygon points="96,200 104,200 108,244 92,244" fill="#071B1E"/>',
    drama: '<rect x="52" y="146" width="96" height="124" rx="6" fill="#4E1733"/><rect x="58" y="152" width="40" height="54" fill="#FFDDBF" opacity=".25"/><rect x="102" y="152" width="40" height="54" fill="#FFDDBF" opacity=".25"/><rect x="58" y="210" width="40" height="54" fill="#FFDDBF" opacity=".25"/><rect x="102" y="210" width="40" height="54" fill="#FFDDBF" opacity=".25"/>' + rain(10),
    aventura: '<circle cx="146" cy="146" r="18" fill="' + H + '"/><polygon points="0,300 70,170 130,300" fill="#143222"/><polygon points="80,300 140,196 200,300" fill="#0E2418"/><polygon points="58,192 70,170 82,192 70,186" fill="' + P + '"/>',
    romance: '<path d="M100 270 C40 226 44 176 76 172 C90 170 98 180 100 190 C102 180 110 170 124 172 C156 176 160 226 100 270 Z" fill="' + P + '"/>',
    otro: '<path d="M34 236 C60 224 84 224 100 236 C116 224 140 224 166 236 V280 C140 268 116 268 100 280 C84 268 60 268 34 280 Z" fill="' + P + '"/><path d="M100 236 V280" stroke="#2D1D52" stroke-width="2"/><rect x="124" y="226" width="12" height="40" fill="' + T + '"/>'
  };

  function grid(x0, y0, cols, rows, w, h, dx, dy, fill, special) {
    var s = '';
    for (var i = 0; i < cols; i++) for (var j = 0; j < rows; j++) {
      var f = fill;
      special.forEach(function (sp) { if (sp[0] === i && sp[1] === j) f = sp[2]; });
      s += '<rect x="' + (x0 + i * dx) + '" y="' + (y0 + j * dy) + '" width="' + w + '" height="' + h + '" fill="' + f + '"/>';
    }
    return s;
  }
  function rain(n) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var x = (i * 47) % 210, y = 110 + (i * 37) % 150;
      s += '<line x1="' + x + '" y1="' + y + '" x2="' + (x - 6) + '" y2="' + (y + 16) + '" stroke="' + P + '" stroke-width="1.5" opacity=".25"/>';
    }
    return s;
  }
  function win5() {
    var s = '';
    for (var i = 0; i < 5; i++) s += '<rect x="' + (32 + i * 28) + '" y="192" width="22" height="26" rx="3" fill="' + H + '" opacity="' + (i === 4 ? 1 : .8) + '"/>';
    return s;
  }
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  var STARS = { basico: 1, intermedio: 2, avanzado: 3 };
  function stars(book) {
    var n = STARS[book.nivel] || 0;
    if (!n) return '';
    var s = '';
    for (var i = 0; i < 3; i++) s += i < n ? '★' : '☆';
    return '<span class="stars" aria-label="Nivel ' + n + ' de 3">' + s + '</span>';
  }
  function attr(t) { return String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  window.Covers = {
    PAL: PAL,
    STARS: STARS,
    genres: ['terror', 'misterio', 'drama', 'aventura', 'romance', 'otro'],
    html: function (book) {
      var g = PAL[book.genre] ? book.genre : 'otro';
      var p = PAL[g];
      var img = book.img || book.image || null;
      if (img) {
        // La foto va como fondo del cuadro (sin <img> ni carga diferida): así la muestran también los visores antiguos de tablet
        // Las 30 portadas de la app van incrustadas en covers.css (clase ph-<id>); las fotos del usuario van en línea
        var m = /^img\/([a-z0-9-]+)\.jpg$/.exec(String(img));
        var ph = m ? '<div class="ph ph-' + m[1] + '"></div>'
          : '<div class="ph" style="background-image:url(&quot;' + attr(String(img).replace(/["'\\\n\r()]/g, '')) + '&quot;)"></div>';
        return '<div class="cover photo" style="--c1:' + p.c1 + ';--c2:' + p.c2 + '">' + ph +
          stars(book) + '<div class="ct">' + esc(book.title) + '</div></div>';
      }
      var art = ART[book.id] || GENERIC[g];
      return '<div class="cover" style="--c1:' + p.c1 + ';--c2:' + p.c2 + '">' +
        '<svg class="art" viewBox="0 110 200 190" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' + art + '</svg>' +
        stars(book) + '<div class="ct">' + esc(book.title) + '</div></div>';
    },
    stars: stars,
    esc: esc
  };
})();
