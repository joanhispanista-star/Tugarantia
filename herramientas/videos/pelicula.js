/* ============================================================================
 * LA PELÍCULA — 25 de diciembre de 2026
 *
 * De aquí salen los videos de Tu Garantía. NO es una página del sitio: la
 * abre armar.js en un Chrome sin ventana, le pide cada instante con cuadro(t)
 * (t en segundos), le toma foto y ffmpeg une las fotos.
 *
 * CÓMO SE MIRA UN SEGUNDO SIN ARMAR TODO
 *   node herramientas/videos/armar.js fotos <carpeta> para-que-sirve celular 4.8 9.5
 *
 * CÓMO ESTÁ HECHA
 *   · Nada se mueve con el reloj del navegador: todo se calcula desde t. El
 *     mismo segundo da siempre el mismo cuadro.
 *   · Cada escena pinta en un «tablado» de 720 × 800, igual en las dos formas.
 *     Parado (celular), las letras van debajo; acostado (computador), al lado.
 *   · Gara es la barra azul de la garantía, con cara (la escogió Joan el 7-dic).
 *     Su nivel sube con la garantía: por eso nunca lleva monedas ni billetes.
 *   · Los dibujos son los de la portada: el celular, la cédula, las hojas con la
 *     raya, la escalera de metales y la moneda.
 *   · Aquí están los dos primeros videos y lo que usan todos. Uno nuevo trae lo
 *     suyo en su archivo (<cuál>.js): mira UN VIDEO NUEVO, más abajo.
 * ==========================================================================*/
(function () {
  'use strict';
  var Q = new URLSearchParams(location.search);
  var CUAL = Q.get('v') || 'para-que-sirve', FORMA = Q.get('f') === 'computador' ? 'computador' : 'celular';
  var G = window.hacerGuiones(window.CIFRAS)[CUAL], C = window.CIFRAS, DUR = G.dura;
  var $ = function (id) { return document.getElementById(id); };
  function pesos(n) { return '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  /* —— cuentas —— */
  function lim(x, a, b) { return x < a ? a : x > b ? b : x; }
  function p(t, a, b) { return lim((t - a) / (b - a), 0, 1); }
  function sua(x) { return x * x * (3 - 2 * x); }
  function fre(x) { return 1 - Math.pow(1 - x, 3); }
  function mez(a, b, x) { return a + (b - a) * x; }
  function sal(x) { var y = x - 1; return 1 + 2.3 * y * y * y + 1.3 * y * y; }
  function brinco(t, a, d) { var x = p(t, a, a + (d || 0.42)); return x <= 0 ? 0 : sal(x); }
  function entre(t, a, b) { return t >= a && t < b; }
  function luz(t, a, b, d) { d = d || 0.25; return Math.min(p(t, a, a + d), 1 - p(t, b - d, b)); }
  function golpe(t, a, d) { return entre(t, a, a + d) ? Math.sin(Math.PI * (t - a) / d) : 0; }
  function por(t, q) {
    if (t <= q[0][0]) return q[0][1];
    for (var i = 1; i < q.length; i++) if (t <= q[i][0]) return mez(q[i - 1][1], q[i][1], sua(p(t, q[i - 1][0], q[i][0])));
    return q[q.length - 1][1];
  }
  /* Un «azar» que siempre da lo mismo para el mismo número. */
  function azar(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  /* Poner algo: (x, y) es su CENTRO en el tablado. */
  function pon(e, x, y, q) {
    if (typeof e === 'string') e = $(e);
    q = q || {};
    var o = q.o == null ? 1 : q.o;
    if (o <= 0.003 || q.s === 0) { if (e.style.display !== 'none') e.style.display = 'none'; return e; }
    if (e.style.display === 'none') e.style.display = '';
    e.style.opacity = o >= 0.997 ? '' : o.toFixed(3);
    var m = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px) translate(-50%,-50%)';
    if (q.rx || q.ry) m += ' perspective(' + (q.p || 1300) + 'px)';
    if (q.rx) m += ' rotateX(' + q.rx.toFixed(2) + 'deg)';
    if (q.ry) m += ' rotateY(' + q.ry.toFixed(2) + 'deg)';
    if (q.r) m += ' rotate(' + q.r.toFixed(2) + 'deg)';
    if (q.s != null || q.sx != null) m += ' scale(' + (q.sx == null ? q.s : q.sx).toFixed(4) + ',' + (q.sy == null ? (q.s == null ? 1 : q.s) : q.sy).toFixed(4) + ')';
    e.style.transform = m;
    return e;
  }

  /* —— piezas que se repiten —— */
  var CHECK = '<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#F5C542"/><path d="M10 18.5 L16 24.5 L27 12.5" fill="none" stroke="#2b1c02" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function tel(id, dentro) {
    return '<div class="tel" id="' + id + '"><div class="vidrio"><div class="dentro">' + dentro + '</div><div class="brillo"></div></div></div>';
  }
  function filas(pre) {
    return ['Cédula', 'Celular', 'Dónde vives', 'Una referencia', 'Foto de la cédula'].map(function (f, i) {
      return '<div class="fila" id="' + pre + i + '"><s><span class="c" id="' + pre + 'c' + i + '">' + CHECK + '</span></s>' + f + '</div>';
    }).join('');
  }
  function pintaFilas(l, pre, tiempos) {
    tiempos.forEach(function (a, i) {
      var v = brinco(l, a, 0.34), e = $(pre + 'c' + i);
      e.style.transform = 'scale(' + v.toFixed(3) + ')'; e.style.opacity = v > 0 ? 1 : 0;
      var f = $(pre + i), g = golpe(l, a, 0.5);
      f.style.background = 'rgba(245,197,66,' + (0.13 * p(l, a, a + 0.2)).toFixed(3) + ')';
      f.style.boxShadow = 'inset 0 0 0 ' + (1 + 1.5 * p(l, a, a + 0.2)).toFixed(2) + 'px rgba(245,197,66,' + (0.12 + 0.5 * p(l, a, a + 0.2)).toFixed(3) + ')';
      f.style.transform = 'scale(' + (1 + 0.035 * g).toFixed(4) + ')';
    });
  }
  var CEDULA = '<div class="cara"></div><div><b>Tu cédula</b><u></u><u style="width:72%"></u><u style="width:50%"></u></div>';
  function calculadora(pre, boton) {
    return '<span class="sup">¿Cuánto necesitas?</span><span class="monto" id="' + pre + 'monto"></span>' +
      '<div class="riel"><u id="' + pre + 'u"></u><i id="' + pre + 'i"></i></div>' +
      '<span class="sup">¿Para cuándo?</span><div class="pastillas"><i id="' + pre + 'p0">15 días</i><i id="' + pre + 'p1">1 mes</i><i id="' + pre + 'p2">3 meses</i></div>' +
      '<div class="cajita" id="' + pre + 'caja">El costo lo ves en pesos antes de aceptar.</div><div class="botonr" id="' + pre + 'bot">' + boton + '</div>';
  }
  function pintaCalc(pre, monto, frac, cual, ahora) {
    $(pre + 'monto').textContent = pesos(monto);
    $(pre + 'u').style.width = (frac * 100).toFixed(2) + '%'; $(pre + 'i').style.left = (frac * 100).toFixed(2) + '%';
    [0, 1, 2].forEach(function (i) { $(pre + 'p' + i).className = i === cual ? 'si' : ''; });
    var b = $(pre + 'bot'); b.style.transform = 'scale(' + (1 - 0.06 * ahora).toFixed(4) + ')';
    b.style.filter = 'brightness(' + (1 + 0.35 * ahora).toFixed(3) + ')';
  }
  function candado(abierto) {
    return '<svg viewBox="0 0 40 46" width="34" height="39" style="overflow:visible"><path class="arco" d="M10 21 V13 a10 10 0 0 1 20 0 V21" fill="none" stroke="#F5C542" stroke-width="5" stroke-linecap="round"/><rect x="4" y="20" width="32" height="24" rx="6" fill="#F5C542"/><circle cx="20" cy="30" r="3.6" fill="#2b1c02"/><rect x="18.4" y="31" width="3.2" height="7" rx="1.6" fill="#2b1c02"/></svg>';
  }
  /* Gente que trabaja, de espaldas (miran la puerta): sin caras. */
  function gente(id, g) {
    var brazo = function (x, k) { return '<g class="' + k + '"><path d="M' + x + ' 108 V196" stroke="' + g.ropa2 + '" stroke-width="21" stroke-linecap="round"/><circle cx="' + x + '" cy="203" r="10" fill="' + g.piel + '"/></g>'; };
    return '<svg class="gente" id="' + id + '" viewBox="0 0 150 330">' +
      '<g class="pi"><path d="M59 205 V302" stroke="' + g.pant + '" stroke-width="27" stroke-linecap="round"/><path d="M50 316 h22" stroke="#15110E" stroke-width="15" stroke-linecap="round"/></g>' +
      '<g class="pd"><path d="M91 205 V302" stroke="' + g.pant2 + '" stroke-width="27" stroke-linecap="round"/><path d="M79 316 h22" stroke="#15110E" stroke-width="15" stroke-linecap="round"/></g>' +
      brazo(29, 'bi') + brazo(121, 'bd') +
      '<path d="M43 98 Q75 82 107 98 L113 214 Q75 226 37 214 Z" fill="' + g.ropa + '"/><path d="M75 90 L113 214 Q95 221 75 221 Z" fill="rgba(0,0,0,.12)"/>' +
      '<rect x="65" y="66" width="20" height="26" rx="9" fill="' + g.piel + '"/><circle cx="48" cy="52" r="6.5" fill="' + g.piel + '"/><circle cx="102" cy="52" r="6.5" fill="' + g.piel + '"/>' +
      '<circle cx="75" cy="49" r="27" fill="' + g.pelo + '"/>' + g.mas + '</svg>';
  }
  var GENTE = {
    obra: { piel: '#B97F56', pelo: '#2A1C14', ropa: '#D9812B', ropa2: '#C26F20', pant: '#3D4C66', pant2: '#33415A',
      mas: '<path d="M44 45 Q45 14 75 14 Q105 14 106 45 Z" fill="#F5C542"/><path d="M36 46 h78" stroke="#D9A21F" stroke-width="8" stroke-linecap="round"/><path d="M75 15 V40" stroke="#D9A21F" stroke-width="7" stroke-linecap="round"/><path d="M52 120 L98 200 M98 120 L52 200" stroke="#F3ECE2" stroke-width="7" opacity=".85"/>' },
    tienda: { piel: '#8E5B3C', pelo: '#1C120D', ropa: '#2F7F73', ropa2: '#286D63', pant: '#4A3A33', pant2: '#3F312B',
      mas: '<circle cx="75" cy="17" r="13" fill="#1C120D"/><path d="M58 96 L75 118 L92 96" stroke="#F3ECE2" stroke-width="7" fill="none" stroke-linejoin="round"/><path d="M42 158 H108" stroke="#F3ECE2" stroke-width="9"/><path d="M75 158 l-15 26 M75 158 l15 26" stroke="#F3ECE2" stroke-width="7" stroke-linecap="round"/>' },
    domicilio: { piel: '#D8A47C', pelo: '#3A2618', ropa: '#4A5BB0', ropa2: '#3E4D99', pant: '#2B2E38', pant2: '#23262F',
      mas: '<path d="M47 46 Q48 19 75 19 Q102 19 103 46 Z" fill="#7C2A2E"/><path d="M50 47 h50" stroke="#642024" stroke-width="7" stroke-linecap="round"/><rect x="36" y="100" width="78" height="92" rx="12" fill="#D9432F"/><rect x="36" y="100" width="78" height="24" rx="11" fill="#B93321"/><rect x="52" y="140" width="46" height="8" rx="4" fill="#F3ECE2" opacity=".9"/><rect x="52" y="155" width="30" height="8" rx="4" fill="#F3ECE2" opacity=".6"/>' },
    belleza: { piel: '#C98F66', pelo: '#5B2E1A', ropa: '#B0527A', ropa2: '#9A4569', pant: '#2F3A52', pant2: '#283247',
      mas: '<path d="M48 48 Q46 100 58 112 Q75 120 92 112 Q104 100 102 48 Z" fill="#5B2E1A"/><path d="M62 52 Q60 88 66 106 M88 52 Q90 88 84 106" stroke="#7A4327" stroke-width="4" fill="none" opacity=".7"/>' }
  };
  function camina(e, l, anda) {
    var f = Math.sin(l * 10.5) * anda;
    e.querySelector('.pi').setAttribute('transform', 'translate(0 ' + (-Math.max(0, f) * 15).toFixed(2) + ')');
    e.querySelector('.pd').setAttribute('transform', 'translate(0 ' + (-Math.max(0, -f) * 15).toFixed(2) + ')');
    e.querySelector('.bi').setAttribute('transform', 'rotate(' + (f * 9).toFixed(2) + ' 29 108)');
    e.querySelector('.bd').setAttribute('transform', 'rotate(' + (f * 9).toFixed(2) + ' 121 108)');
  }

  /* ================================================================ LAS ESCENAS
     Cada una: su HTML y pinta(l), con l en segundos desde que empieza. */
  var ESC = {};

  /* 1 · Se dañó la nevera, y te pagan en ocho días. */
  ESC.nevera = {
    html: '<div class="piso" id="nPiso"></div>' +
      '<svg id="nev" width="330" height="560" viewBox="0 0 330 560" style="overflow:visible"><defs>' +
      '<linearGradient id="nF" x1="0" x2="1"><stop offset="0" stop-color="#FFFBF4"/><stop offset=".55" stop-color="#E7DDCF"/><stop offset="1" stop-color="#C9BBA8"/></linearGradient>' +
      '<linearGradient id="nL" x1="0" x2="1"><stop offset="0" stop-color="#9C8E7C"/><stop offset="1" stop-color="#6A5E50"/></linearGradient>' +
      '<linearGradient id="nA" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#BFE0FF"/><stop offset="1" stop-color="#4E95E8"/></linearGradient></defs>' +
      '<ellipse cx="160" cy="530" rx="178" ry="26" fill="#000" opacity=".5"/>' +
      '<path id="nCharco" d="M20 528 Q30 506 92 508 Q150 498 206 510 Q262 508 258 528 Q240 548 150 546 Q44 548 20 528 Z" fill="url(#nA)" opacity=".9"/>' +
      '<g id="nCuerpo"><path d="M252 62 L300 36 V500 L252 524 Z" fill="url(#nL)"/><path d="M42 62 L90 36 H300 L252 62 Z" fill="#FFFDF8"/>' +
      '<rect x="40" y="60" width="214" height="464" rx="16" fill="url(#nF)"/>' +
      '<path d="M40 222 H254" stroke="#A89A86" stroke-width="7"/><path d="M40 227 H254" stroke="#fff" stroke-width="3" opacity=".7"/>' +
      '<rect x="64" y="126" width="15" height="72" rx="7.5" fill="#B98A1C"/><rect x="66" y="128" width="6" height="68" rx="3" fill="#FCE08A"/>' +
      '<rect x="64" y="252" width="15" height="122" rx="7.5" fill="#B98A1C"/><rect x="66" y="254" width="6" height="118" rx="3" fill="#FCE08A"/>' +
      '<rect x="150" y="92" width="80" height="30" rx="9" fill="#2A2520"/><text id="nGrados" x="190" y="114" text-anchor="middle" font-family="Segoe UI,sans-serif" font-weight="700" font-size="20" fill="#FF6B5E">18°</text>' +
      '<path d="M96 524 q0 12 -12 12 h-8 q-8 0 -8 -12 M226 524 q0 12 -10 12 h-8 q-8 0 -8 -12" fill="#4a4037"/></g>' +
      '<g id="nGotas" fill="url(#nA)"></g></svg>' +
      '<svg id="nAviso" width="112" height="112" viewBox="0 0 112 112"><circle cx="56" cy="56" r="52" fill="#E59A2B"/><circle cx="56" cy="56" r="52" fill="none" stroke="#FFD68A" stroke-width="5"/><path d="M61 20 L36 62 H54 L48 92 L77 48 H58 Z" fill="#2b1c02"/></svg>' +
      '<div class="tarjeta faltan" id="nFaltan"><small>Faltan</small><b id="nNum">8</b><small>días para tu pago</small><div class="dias">' + new Array(9).join('<u></u>') + '</div></div>',
    pinta: function (l) {
      pon('nPiso', 300, 690, { o: 1 });
      var tiembla = Math.sin(l * 46) * 1.7 * (1 - p(l, 0.1, 1.5)) + golpe(l, 4.5, 0.5) * 1.5;
      var corre = sua(p(l, 1.95, 2.6));
      pon('nev', mez(360, 214, corre), mez(420, 432, corre), { s: mez(1.12, 1, corre), r: tiembla });
      $('nCharco').setAttribute('transform', 'translate(140 528) scale(' + (0.86 + 0.14 * sua(p(l, 0, 3))).toFixed(3) + ') translate(-140 -528)');
      var g = '';
      for (var i = 0; i < 3; i++) {
        var u = ((l + 0.35 + i * 0.43) % 1.3) / 0.55;
        if (u < 1) { var x = [70, 150, 214][i], y = 232 + 285 * u * u; g += '<path d="M' + x + ' ' + (y - 13).toFixed(1) + ' q8 13 0 18 q-8 -5 0 -18 z"/>'; }
      }
      $('nGotas').innerHTML = g;
      $('nGrados').textContent = Math.round(mez(8, 24, p(l, 0, 5))) + '°';
      var a = 1;
      pon('nAviso', mez(528, 330, corre), mez(196, 214, corre), { s: a * mez(1, 0.86, corre) * (1 + 0.04 * Math.sin(l * 8)), r: -9 + 3 * Math.sin(l * 5) });
      var f = fre(p(l, 2.1, 2.7));
      pon('nFaltan', mez(960, 522, f) , mez(330, 330 + 5 * Math.sin(l * 1.7), f), { ry: mez(-60, -13, f), r: 2.5 });
      /* El ocho no cambia; lo que se cuenta, uno por uno, son los cuadritos hasta el día de pago. */
      var n = Math.floor(lim((l - 2.6) / 0.15, 0, 8));
      $('nNum').style.transform = 'scale(' + (1 + 0.1 * golpe(l, 3.75, 0.35)).toFixed(3) + ')';
      [].forEach.call($('nFaltan').querySelectorAll('u'), function (u2, i2) {
        u2.style.background = i2 < n ? (i2 === 7 ? 'linear-gradient(135deg,#FFE58A,#D9A21F)' : '#8B7F73') : '#DAD1C6';
      });
    }
  };

  /* 2 · Para eso sirve Tu Garantía. Sin tanto papeleo. */
  var HOJAS = [[130, 300, -15], [286, 196, -6], [446, 200, 7], [596, 310, 16]];
  ESC.sirve = {
    html: '<svg id="sRayos" width="900" height="900" viewBox="-450 -450 900 900"></svg><div class="piso" id="sPiso"></div>' +
      HOJAS.map(function (h, i) { return '<div class="hojap" id="sH' + i + '"><u class="t"></u><u></u><u></u><u style="width:84%"></u><u></u><u style="width:66%"></u></div>'; }).join('') +
      '<div class="rayon" id="sRaya"></div><div class="cedula oro" id="sCed">' + CEDULA + '</div>',
    antes: function () {
      var r = '';
      for (var i = 0; i < 18; i++) r += '<path d="M0 0 L-24 -440 L24 -440 Z" transform="rotate(' + i * 20 + ')" fill="url(#sG)"/>';
      $('sRayos').innerHTML = '<defs><linearGradient id="sG" x1="0" x2="0" y1="1" y2="0"><stop offset=".2" stop-color="#F5C542" stop-opacity=".34"/><stop offset="1" stop-color="#F5C542" stop-opacity="0"/></linearGradient></defs>' + r;
    },
    pinta: function (l) {
      pon('sPiso', 360, 770, {});
      pon('sRayos', 360, 430, { r: l * 7, s: 0.6 + 0.4 * fre(p(l, 0.15, 0.9)), o: 0.75 * p(l, 0.15, 0.6) * (1 - 0.55 * p(l, 2, 2.6)) });
      HOJAS.forEach(function (h, i) {
        var a = 2.05 + i * 0.09, e = fre(p(l, a, a + 0.5)), f = p(l, 3.62 + i * 0.05, 4.25 + i * 0.05), v = f * f;
        pon('sH' + i, h[0] + v * 760, mez(-240, h[1], e) - v * 300, { r: mez(h[2] - 30, h[2], e) + v * 150, o: e > 0 ? 1 - p(f, 0.75, 1) : 0 });
      });
      var ry = fre(p(l, 2.72, 3.06)), w = 700 * ry, ang = -27 * Math.PI / 180, oy = 1 - p(l, 3.62, 3.86);
      var r = $('sRaya');
      if (ry <= 0 || oy <= 0.01) r.style.display = 'none';
      else { r.style.display = ''; r.style.opacity = oy; r.style.width = w.toFixed(1) + 'px'; r.style.transform = 'translate(52px,436px) rotate(-27deg)'; }
      var c = fre(p(l, 3.85, 4.4));
      pon('sCed', mez(900, 546, c), mez(300, 300, c), { ry: mez(150, 0, c) || 0.01, r: 7 + 2 * Math.sin(l * 2), s: 0.92, o: p(l, 3.85, 3.95) });
    }
  };

  /* 3 · Eso es inclusión financiera: la puerta que tenía tres candados. */
  var TRABAS = [['Fiador', 5.4, 212], ['Codeudor', 6.6, 340], ['Empeñar algo', 7.8, 468]];
  var FILA = [['obra', 78, 782, 0.84, -150], ['tienda', 212, 800, 0.9, -190], ['domicilio', 372, 802, 0.9, 900], ['belleza', 510, 786, 0.85, 900]];
  ESC.inclusion = {
    html: '<div class="gloria" id="iGloria"></div>' +
      '<div class="marco" id="iMarco"><div class="vano"><div class="sol" id="iSol"></div></div>' +
      '<div class="hojap3" id="iHoja"><span style="top:36px;height:216px"></span><span style="top:286px;height:246px"></span><b></b></div></div>' +
      '<div class="haz" id="iHaz"></div>' +
      TRABAS.map(function (c, i) {
        return '<svg class="cadena" id="iK' + i + '" viewBox="0 0 420 26"><g fill="none" stroke="#A8802B" stroke-width="6">' +
          new Array(13).join('.').split('').map(function (z, k) { return '<rect x="' + (4 + k * 34.5) + '" y="4" width="33" height="18" rx="9" ' + (k % 2 ? 'stroke="#D9A93A"' : '') + '/>'; }).join('') + '</g></svg>' +
          '<div class="pildora rotulo" id="iT' + i + '">' + candado() + '<span>' + c[0] + '</span></div>';
      }).join('') +
      FILA.map(function (f, i) { return gente('iG' + i, GENTE[f[0]]); }).join(''),
    pinta: function (l) {
      var en = fre(p(l, 0, 0.6)), ab = sua(p(l, 8.35, 9.55));
      pon('iMarco', 360, 372, { s: mez(0.9, 1, en), o: en });
      $('iHoja').style.transform = 'perspective(1100px) rotateY(' + (ab * 101).toFixed(2) + 'deg)';
      $('iHoja').style.filter = 'brightness(' + mez(1, 0.62, ab).toFixed(3) + ')';
      $('iSol').style.opacity = (0.25 + 0.75 * ab).toFixed(3);
      pon('iGloria', 360, 400, { s: 0.35 + 0.75 * ab, o: ab * 0.95 });
      pon('iHaz', 360, 800, { o: ab * 0.95, s: 1 });
      TRABAS.forEach(function (c, i) {
        var a = brinco(l, 0.45 + i * 0.13), suelta = p(l, c[1] + 0.28, c[1] + 1.25), g = suelta * suelta;
        var tira = golpe(l, c[1], 0.34);
        var k = $('iK' + i);
        pon(k, 360, c[2], { s: a > 0 ? 1 : 0, o: a > 0 ? 1 - p(l, c[1] + 0.26, c[1] + 0.5) : 0, r: tira * 2 * (i % 2 ? 1 : -1) });
        pon('iT' + i, 360 + (i % 2 ? 1 : -1) * g * 120, c[2] + g * 760, { s: a * (1 + 0.13 * tira), r: (i % 2 ? 1 : -1) * (tira * 4 + g * 95), o: 1 - p(suelta, 0.8, 1) });
        var arco = $('iT' + i).querySelector('.arco');
        arco.setAttribute('transform', 'translate(0 ' + (-6 * p(l, c[1] + 0.12, c[1] + 0.24)).toFixed(2) + ') rotate(' + (32 * p(l, c[1] + 0.16, c[1] + 0.34)).toFixed(1) + ' 30 20)');
      });
      FILA.forEach(function (f, i) {
        var llega = fre(p(l, 2.05 + (i % 2) * 0.22, 3.35 + (i % 2) * 0.22));
        var orden = [2, 0, 1, 3][i], va = p(l, 9.25 + orden * 0.22, 10.75 + orden * 0.16), v = sua(va);
        var x = mez(mez(f[4], f[1], llega), 360 + (f[1] - 360) * 0.1, v), y = mez(f[2], 652, v), s = mez(f[3], 0.5, v);
        var anda = Math.max(entre(l, 2.05, 3.5) ? 1 - p(l, 3.1, 3.5) : 0, va > 0 ? 1 : 0);
        var e = $('iG' + i);
        pon(e, x, y - 165 * s - Math.abs(Math.sin(l * 10.5)) * 5 * anda, { s: s, o: l > 2 ? 1 - p(va, 0.86, 1) : 0 });
        camina(e, l + i * 0.31, anda);
        e.style.filter = 'brightness(' + mez(0.8, 1.12, ab).toFixed(3) + ')';
        e.style.zIndex = 5 + Math.round((1 - v) * 4);
      });
    }
  };

  /* 4 · Fácil: tus datos y tu cédula. */
  ESC.facil = {
    html: '<div class="piso" id="fPiso"></div>' + tel('fTel', '<span class="sup">Tu cuenta</span><h4>Tus datos</h4>' + filas('fF')) +
      '<div class="cedula oro" id="fCed">' + CEDULA + '<div class="c" id="fLinea" style="width:330px;height:7px;background:#fff;border-radius:7px;box-shadow:0 0 26px 7px rgba(255,255,255,.85)"></div></div><div id="fOk" style="width:92px;height:92px"></div>',
    antes: function () { $('fOk').innerHTML = CHECK; $('fOk').firstChild.style.cssText = 'width:92px;height:92px;display:block;filter:drop-shadow(0 10px 18px rgba(0,0,0,.5))'; },
    pinta: function (l) {
      var e = fre(p(l, 0, 0.6));
      pon('fPiso', 320, 760, {});
      pon('fTel', mez(-260, 262, e), 408 + 5 * Math.sin(l * 1.5), { ry: mez(46, 17, e) + 1.5 * Math.sin(l * 1.1), rx: 3, r: -2.5 });
      pintaFilas(l, 'fF', [0.75, 1.2, 1.65, 2.1, 3.95]);
      var c = fre(p(l, 1.9, 2.65));
      pon('fCed', mez(980, 536, c), 236 + 6 * Math.sin(l * 1.8), { ry: mez(170, -9, c), r: 6, s: 0.9, o: p(l, 1.9, 2) });
      var b = p(l, 2.9, 3.7), ln = $('fLinea');
      ln.style.opacity = entre(l, 2.9, 3.72) ? Math.sin(Math.PI * b).toFixed(3) : 0;
      ln.style.transform = 'translate(0,' + (sua(b) * 200).toFixed(1) + 'px)';
      pon('fOk', 654, 158, { s: brinco(l, 3.75), r: -8 });
    }
  };

  /* 5 · Rápido: el mismo día, si pides antes de las 6 p. m. */
  ESC.rapido = {
    html: '<div class="gloria" id="rGloria" style="width:900px;height:900px"></div><svg id="reloj" width="480" height="480" viewBox="-240 -240 480 480" style="overflow:visible"></svg>' +
      '<div class="pildora oro" id="rSeis" style="font-size:44px;padding:13px 34px 16px;box-shadow:0 18px 40px rgba(0,0,0,.55)">6&nbsp;p.&nbsp;m.</div>' +
      '<div class="burbuja" id="rBur"><span style="width:46px;height:46px;display:block">' + CHECK.replace('<svg ', '<svg width="46" height="46" ') + '</span>Tienes respuesta</div>',
    antes: function () {
      var m = '';
      for (var i = 0; i < 60; i++) { var g = i % 5 === 0; m += '<path d="M0 -' + (g ? 176 : 186) + ' V-196" transform="rotate(' + i * 6 + ')" stroke="' + (g ? '#F5C542' : 'rgba(251,247,244,.35)') + '" stroke-width="' + (g ? 7 : 3) + '" stroke-linecap="round"/>'; }
      $('reloj').innerHTML = '<defs><linearGradient id="rA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".35" stop-color="#F5C542"/><stop offset=".7" stop-color="#A9690F"/><stop offset="1" stop-color="#FFE08A"/></linearGradient><radialGradient id="rC" cx=".4" cy=".34"><stop offset="0" stop-color="#2C251E"/><stop offset="1" stop-color="#0E0B0A"/></radialGradient></defs>' +
        '<ellipse cx="0" cy="252" rx="190" ry="22" fill="#000" opacity=".5"/><circle r="232" fill="url(#rA)"/><circle r="212" fill="#0C0A0B"/><circle r="206" fill="url(#rC)"/><path id="rArco" fill="rgba(245,197,66,.26)"/>' + m +
        '<g id="rH"><path d="M0 26 V-108" stroke="#F3ECE2" stroke-width="16" stroke-linecap="round"/></g><g id="rM"><path d="M0 34 V-160" stroke="#F5C542" stroke-width="9" stroke-linecap="round"/></g><circle r="15" fill="#F5C542"/><circle r="6" fill="#2b1c02"/>';
    },
    pinta: function (l) {
      var e = fre(p(l, 0, 0.55)), h = mez(14, 18, sua(p(l, 0.45, 2.55))), late = golpe(l, 2.55, 0.5);
      pon('rGloria', 360, 340, { o: 0.18 + 0.45 * p(l, 2.5, 2.9), s: 0.9 + 0.12 * late });
      pon('reloj', 360, mez(200, 330, e), { s: mez(0.8, 1, e) * (1 + 0.04 * late), o: p(l, 0, 0.3) });
      $('rH').setAttribute('transform', 'rotate(' + ((h % 12) * 30).toFixed(2) + ')');
      $('rM').setAttribute('transform', 'rotate(' + ((h % 1) * 360).toFixed(2) + ')');
      var a0 = 60 * Math.PI / 180, a1 = (h - 12) * 30 * Math.PI / 180, R = 170;
      $('rArco').setAttribute('d', 'M0 0 L' + (R * Math.sin(a0)).toFixed(1) + ' ' + (-R * Math.cos(a0)).toFixed(1) + ' A' + R + ' ' + R + ' 0 0 1 ' + (R * Math.sin(a1)).toFixed(1) + ' ' + (-R * Math.cos(a1)).toFixed(1) + ' Z');
      pon('rSeis', 360, 566, { s: brinco(l, 2.5) });
      pon('rBur', 476, 676 - 5 * Math.sin(l * 2), { s: brinco(l, 3.45), r: -2 });
    }
  };

  /* 6 · Cuando lo necesites: tú dices cuánto y para cuándo. */
  ESC.cuando = {
    html: '<div class="piso" id="cPiso"></div>' + tel('cTel', calculadora('c_', 'Pedirlo')) +
      '<div class="pildora oro" id="cCuanto" style="font-size:42px;padding:16px 32px 19px;box-shadow:0 24px 50px rgba(0,0,0,.5)"></div>' +
      '<div class="pildora" id="cPara" style="font-size:36px;padding:16px 30px 19px;background:#1B1612;box-shadow:0 0 0 3px #F5C542,0 24px 50px rgba(0,0,0,.5)">en 1 mes</div>' +
      '<div class="tarjeta" id="cCosto" style="padding:24px 30px 27px;font-size:33px;line-height:1.18;font-weight:700">El costo,<br>en pesos</div>',
    pinta: function (l) {
      var e = fre(p(l, 0, 0.6)), k = sua(p(l, 0.7, 1.9)), monto = Math.round(mez(50000, C.cupo_datos, k) / 10000) * 10000;
      pon('cPiso', 320, 760, {});
      pon('cTel', mez(-260, 252, e), 408 + 5 * Math.sin(l * 1.5), { ry: mez(46, 17, e) + 1.5 * Math.sin(l * 1.1), rx: 3, r: -2.5 });
      pintaCalc('c_', monto, mez(0.3, 0.66, k), l > 2.45 ? 1 : 0, golpe(l, 5.55, 0.4));
      var brilla = luz(l, 3.55, 6.6, 0.3);
      $('c_caja').style.boxShadow = 'inset 0 0 0 ' + (2 + 2 * brilla) + 'px rgba(245,197,66,' + (0.45 + 0.55 * brilla).toFixed(3) + '),0 0 ' + (34 * brilla).toFixed(1) + 'px rgba(245,197,66,.5)';
      $('cCuanto').textContent = pesos(monto);
      pon('cCuanto', 556, 178 + 6 * Math.sin(l * 1.9), { s: brinco(l, 0.75), r: 3 });
      pon('cPara', 580, 306 + 6 * Math.sin(l * 1.7 + 1), { s: brinco(l, 2.45), r: -3 });
      pon('cCosto', 568, 456 + 6 * Math.sin(l * 1.8 + 2), { s: brinco(l, 3.75), r: 2.5 });
    }
  };

  /* La última de los dos: la moneda de la portada, que sube de hierro a oro. */
  ESC.cierre = {
    html: '<div class="gloria" id="zGloria" style="width:1000px;height:1000px"></div><div id="monedaCaja"><canvas id="moneda" width="720" height="720"></canvas></div>',
    pinta: function (l) {
      var e = fre(p(l, 0, 0.7));
      pon('zGloria', 330, 380, { o: 0.1 + 0.4 * p(l, 4.4, 5.4) });
      pon('monedaCaja', 330, 385, { s: mez(0.86, 1.06, e) * (1 + 0.03 * p(l, 1, 7)), o: p(l, 0, 0.35) });
      return moneda(1.75 + Math.min(l, 6.75));
    }
  };

  /* ————— de «Cómo funciona» ————— */
  ESC.tres = {
    html: '<svg id="tRayos" width="900" height="900" viewBox="-450 -450 900 900"></svg><div class="piso" id="tPiso"></div>',
    antes: function () {
      var r = '';
      for (var i = 0; i < 18; i++) r += '<path d="M0 0 L-24 -440 L24 -440 Z" transform="rotate(' + i * 20 + ')" fill="url(#tG)"/>';
      $('tRayos').innerHTML = '<defs><linearGradient id="tG" x1="0" x2="0" y1="1" y2="0"><stop offset=".2" stop-color="#F5C542" stop-opacity=".34"/><stop offset="1" stop-color="#F5C542" stop-opacity="0"/></linearGradient></defs>' + r;
    },
    pinta: function (l) {
      pon('tPiso', 360, 770, {});
      pon('tRayos', 360, 470, { r: l * 7, o: 0.62 });
    }
  };

  ESC.datos = {
    html: '<div class="piso" id="dPiso"></div>' + tel('dTel', '<span class="sup">Tu cuenta</span><h4>Tus datos</h4>' + filas('dF')) +
      '<div class="tarjeta" id="dCupo" style="padding:18px 30px 22px;text-align:center"><div style="font-size:26px;font-weight:700;color:#5C5450">Tu cupo</div><div id="dNum" style="font:800 54px/1.05 var(--sans);letter-spacing:-.02em;white-space:nowrap"></div></div>' +
      '<div class="pildora" id="dCero" style="font-size:31px;padding:14px 28px 17px;background:#1B1612;box-shadow:0 0 0 3px #F5C542,0 24px 50px rgba(0,0,0,.5)">Has pagado: $0</div>',
    pinta: function (l) {
      var e = fre(p(l, 0, 0.6)), T = [0.9, 1.5, 2.1, 2.7, 3.3];
      pon('dPiso', 360, 760, {});
      pon('dTel', mez(-260, 232, e), 420 + 5 * Math.sin(l * 1.5), { ry: mez(46, 17, e) + 1.5 * Math.sin(l * 1.1), rx: 3, r: -2.5, s: 0.97 });
      pintaFilas(l, 'dF', T);
      var n = 0; T.forEach(function (a) { n += sua(p(l, a, a + 0.5)) / T.length; });
      $('dNum').textContent = pesos(Math.round(C.cupo_datos * n / 1000) * 1000);
      pon('dCupo', 552, 196 + 5 * Math.sin(l * 1.8), { s: brinco(l, 0.75) * (1 + 0.07 * golpe(l, 3.75, 0.45)), r: 2 });
      pon('dCero', 548, 316 + 5 * Math.sin(l * 1.7 + 1), { s: brinco(l, 6.95), r: -2.5 });
    }
  };

  ESC.pides = {
    html: '<div class="piso" id="qPiso"></div>' + tel('qTel', calculadora('q_', 'Pedirlo')) +
      '<div class="tarjeta propuesta" id="qProp"><h4>Tu propuesta</h4>' +
      '<div class="renglon" id="qR0">Te prestamos<b>' + pesos(C.cupo_datos) + '</b></div><div class="renglon" id="qR1">El costo, en pesos<em style="width:104px"></em></div>' +
      '<div class="renglon" id="qR2">El día de pago<em style="width:136px"></em></div><div class="renglon" id="qR3">Lo que sube tu cupo<em style="width:86px"></em></div>' +
      '<div class="botones"><span class="no" id="qNo">No me sirve</span><span id="qSi" style="background:linear-gradient(180deg,#E8343B,#C4151C);color:#fff">La acepto</span></div></div>' +
      '<div id="qOk" style="width:116px;height:116px"></div>',
    antes: function () { $('qOk').innerHTML = CHECK; $('qOk').firstChild.style.cssText = 'width:116px;height:116px;display:block;filter:drop-shadow(0 12px 22px rgba(0,0,0,.55))'; },
    pinta: function (l) {
      var e = fre(p(l, 0, 0.6)), k = sua(p(l, 0.6, 1.5)), monto = Math.round(mez(50000, C.cupo_datos, k) / 10000) * 10000;
      var va = sua(p(l, 3.15, 3.8));
      pon('qPiso', 360, 760, {});
      pon('qTel', mez(mez(-260, 300, e), 96, va), 420 + 5 * Math.sin(l * 1.5), { ry: mez(mez(46, 14, e), 34, va), rx: 3, r: -2.5, s: mez(0.97, 0.8, va), o: 1 - 0.62 * va });
      pintaCalc('q_', monto, mez(0.3, 0.66, k), l > 2 ? 1 : 0, golpe(l, 2.75, 0.4));
      var c = fre(p(l, 3.3, 4.0)), x = 352, y = 400 + 4 * Math.sin(l * 1.6);
      pon('qProp', mez(1010, x, c), y, { ry: mez(-70, -5, c), r: mez(8, 1, c), o: p(l, 3.3, 3.4) });
      [1, 2, 3].forEach(function (i) {
        var v = p(l, 3.9 + i * 0.22, 4.3 + i * 0.22), em = $('qR' + i).querySelector('em');
        em.style.transform = 'scaleX(' + fre(v).toFixed(3) + ')'; em.style.transformOrigin = '100% 50%';
      });
      /* Se alumbra el renglón que se está diciendo: primero el costo, después el día. */
      [[1, luz(l, 4.8, 6.3, 0.22)], [2, luz(l, 6.3, 7.8, 0.22)]].forEach(function (z) {
        var f = $('qR' + z[0]); f.style.background = 'rgba(245,197,66,' + (0.34 * z[1]).toFixed(3) + ')';
        f.style.boxShadow = '0 0 0 ' + (12 * z[1]).toFixed(1) + 'px rgba(245,197,66,' + (0.34 * z[1]).toFixed(3) + ')'; f.style.borderRadius = z[1] > 0 ? '10px' : '';
      });
      var no = golpe(l, 8.05, 0.75), si = golpe(l, 9.15, 0.5);
      $('qNo').style.transform = 'scale(' + (1 + 0.08 * no).toFixed(3) + ')'; $('qNo').style.background = 'rgba(12,10,11,' + (0.1 * no).toFixed(3) + ')';
      $('qSi').style.transform = 'scale(' + (1 - 0.07 * si).toFixed(3) + ')'; $('qSi').style.filter = 'brightness(' + (1 + 0.4 * si).toFixed(3) + ')';
      pon('qOk', 592, 156, { s: brinco(l, 9.45), r: -8 });
    }
  };

  var METALES = ['hierro', 'aluminio', 'bronce', 'plata', 'oro', 'platino', 'diamante'];
  function altoDe(i) { return 58 + i * 62; }
  ESC.creces = {
    html: '<div class="piso" id="kPiso"></div>' +
      '<div class="tarjeta" id="kPago" style="padding:24px 34px 28px 28px;display:flex;align-items:center;gap:22px"><div id="kPagoOk" style="width:84px;height:84px">' + CHECK.replace('<svg ', '<svg width="84" height="84" ') + '</div><div><div style="font:400 44px/1.1 var(--serif)">Pagaste</div><div style="font-size:27px;font-weight:600;color:#5C5450;white-space:nowrap">Se cerró tu crédito</div></div></div>' +
      '<div id="kPeso" style="font-size:33px;font-weight:700;color:#FBF7F4;white-space:nowrap">Un peso de costo que pagas</div>' +
      new Array(11).join('.').split('').map(function (z, i) { return '<div class="trozo ' + (i < C.centavos / 10 ? 'g' : 'a') + '" id="kT' + i + '">10</div>'; }).join('') +
      '<div id="kL1" class="llave" style="width:' + (C.centavos / 10 * 68 - 10) + 'px"></div><div id="kD1" class="pildora azul" style="font-size:33px;padding:11px 28px 14px">' + C.centavos + ' centavos: tu garantía</div>' +
      '<div id="kCupo" class="pildora oro" style="font-size:31px;padding:10px 26px 13px;box-shadow:0 16px 34px rgba(0,0,0,.5)">Tu cupo</div>' +
      METALES.map(function (m, i) { return '<div class="peldano p-' + m + '" id="kM' + i + '"><div class="frente"></div></div><div class="metal" id="kN' + i + '">' + m.charAt(0).toUpperCase() + m.slice(1) + '</div>'; }).join(''),
    pinta: function (l) {
      pon('kPiso', 360, 770, { o: 1 });
      pon('kCupo', 0, 0, { s: 0 });   /* lo pone gara(), que es quien sabe en qué escalón va */
      pon('kPago', 360, 170 + 4 * Math.sin(l * 2), { s: brinco(l, 0.25) * (1 - sua(p(l, 2.15, 2.4))), r: -1.5 });
      /* El peso, en diez trozos de diez centavos: los de la garantía caen en Gara. */
      var N = C.centavos / 10, sube = luz(l, 2.45, 6.95, 0.3);
      pon('kPeso', 360, 82, { o: sube * (1 - p(l, 4.3, 4.6)) });
      for (var i = 0; i < 10; i++) {
        var a = 2.55 + i * 0.06, s = brinco(l, a), x = 360 + (i - 4.5) * 68, cae = i < N ? p(l, 4.5 + i * 0.17, 5.05 + i * 0.17) : 0, v = cae * cae;
        pon('kT' + i, mez(x, 360, sua(cae)), mez(162, 392, v) - 60 * Math.sin(Math.PI * cae), { s: s * mez(1, 0.42, cae), r: cae * 60, o: i < N ? 1 - p(cae, 0.9, 1) : 1 - p(l, 6.65, 6.95) });
      }
      pon('kL1', 360 + (N / 2 - 5) * 68, 230, { o: luz(l, 3.3, 4.6, 0.2) });
      pon('kD1', 360 + (N / 2 - 5) * 68, 278, { s: brinco(l, 3.35) * (1 - p(l, 4.4, 4.62)) });
      METALES.forEach(function (m, j) {
        var h = altoDe(j) * fre(p(l, 7.05 + j * 0.09, 7.6 + j * 0.09)), e = $('kM' + j), xx = 52 + j * 95;
        if (h < 1) { e.style.display = 'none'; $('kN' + j).style.display = 'none'; return; }
        e.style.display = ''; e.style.height = h.toFixed(1) + 'px'; e.style.transform = 'translate(' + (xx - 37) + 'px,' + (730 - h).toFixed(1) + 'px)';
        pon('kN' + j, xx + 6, 756, { o: p(l, 7.4 + j * 0.09, 7.7 + j * 0.09) });
      });
    }
  };

  ESC.atraso = {
    html: '<div class="piso" id="aPiso"></div><div class="tarjeta mes" id="aMes"><h4>Tu día de pago</h4><div class="d">' +
      new Array(26).join('.').split('').map(function (z, i) { return '<span id="aD' + (i + 1) + '">' + (i + 1) + '</span>'; }).join('') + '</div></div>' +
      '<div class="pildora" id="aRec" style="font-size:32px;padding:13px 28px 16px;background:#E59A2B;color:#2b1c02;box-shadow:0 20px 44px rgba(0,0,0,.5)">+ recargo por día</div>' +
      '<div class="pildora oro" id="aLlevas" style="font-size:31px;padding:12px 26px 15px;box-shadow:0 16px 34px rgba(0,0,0,.5)">Lo que llevas</div>' +
      '<svg id="aEsc" width="150" height="176" viewBox="0 0 150 176"><path d="M75 6 L142 30 V84 Q142 142 75 170 Q8 142 8 84 V30 Z" fill="url(#aG)" stroke="#6B4106" stroke-width="4"/><path d="M44 88 L67 111 L108 64" fill="none" stroke="#2b1c02" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><defs><linearGradient id="aG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE99E"/><stop offset=".5" stop-color="#F5C542"/><stop offset="1" stop-color="#B9780F"/></linearGradient></defs></svg>',
    pinta: function (l) {
      var e = fre(p(l, 0, 0.6));
      pon('aPiso', 300, 770, {});
      pon('aMes', mez(980, 520, e), 268 + 5 * Math.sin(l * 1.6), { ry: mez(-60, -11, e), r: 2 });
      for (var d = 1; d <= 25; d++) {
        var q = $('aD' + d), tarde = d > 15 && d <= 18, a = 1.2 + (d - 16) * 0.6, v = tarde ? p(l, a, a + 0.2) : 0;
        q.style.background = d === 15 ? 'linear-gradient(135deg,#FFE58A,#F5C542 46%,#D9A21F)' : v > 0 ? '#E59A2B' : '#E6DDD2';
        q.style.color = d === 15 || v > 0 ? '#2b1c02' : '#7b7067';
        q.style.transform = 'scale(' + (1 + (d === 15 ? 0.1 : 0) + (tarde ? 0.16 * golpe(l, a, 0.4) : 0)).toFixed(3) + ')';
      }
      pon('aRec', 520, 526 + 5 * Math.sin(l * 1.9), { s: brinco(l, 1.3) * mez(1, 0.92, p(l, 3.3, 3.6)), o: mez(1, 0.6, p(l, 3.3, 3.6)), r: -2.5 });
      pon('aEsc', 410, 668, { s: brinco(l, 3.5) * (1 + 0.03 * Math.sin(l * 4)), r: -6 });
      pon('aLlevas', 592, 676, { s: brinco(l, 3.9), r: 2 });
    }
  };

  /* ================================================================ GARA */
  var GARA = '<svg id="gara" width="300" height="340" viewBox="0 0 300 340" style="overflow:visible;transform-origin:0 0"><defs>' +
    '<linearGradient id="aO" x1="0" x2="1"><stop offset="0" stop-color="#FFEBA6"/><stop offset=".3" stop-color="#F9D25C"/><stop offset=".7" stop-color="#E3A72F"/><stop offset="1" stop-color="#A9690F"/></linearGradient>' +
    '<linearGradient id="aE" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4AA6FF"/><stop offset=".6" stop-color="#1D5BE3"/><stop offset="1" stop-color="#0A2783"/></linearGradient>' +
    '<linearGradient id="aS" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".62" stop-color="#06122E" stop-opacity="0"/><stop offset="1" stop-color="#06122E" stop-opacity=".42"/></linearGradient>' +
    '<clipPath id="aV"><rect x="101" y="84" width="98" height="176" rx="49"/></clipPath></defs>' +
    '<ellipse id="gSombra" cx="150" cy="318" rx="84" ry="13" fill="#000" opacity=".5"/><g id="gCuerpo">' +
    '<path d="M128 262 L124 300 M172 262 L176 300" stroke="#6B4106" stroke-width="14" stroke-linecap="round"/><path d="M128 262 L124 300 M172 262 L176 300" stroke="#F5C542" stroke-width="8" stroke-linecap="round"/>' +
    '<path d="M98 307 q2 -16 26 -14 q14 1 14 14 z M202 307 q-2 -16 -26 -14 q-14 1 -14 14 z" fill="#FBF7F4" stroke="#6B4106" stroke-width="2.6"/>' +
    '<g id="gBrazoI"><path d="M96 168 C74 162 62 144 60 122" stroke="#6B4106" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M96 168 C74 162 62 144 60 122" stroke="#F5C542" stroke-width="8" fill="none" stroke-linecap="round"/>' +
    '<circle cx="58" cy="110" r="15" fill="#fff" stroke="#0C0A0B" stroke-width="3"/><path d="M69 104 q8 -5 9 -12" stroke="#0C0A0B" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M69 104 q8 -5 9 -12" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/><path id="gRayas" d="M34 102 q-6 8 0 16 M25 94 q-10 15 0 31" stroke="#E3A72F" stroke-width="3.4" fill="none" stroke-linecap="round"/></g>' +
    '<g id="gBrazoD"><path d="M204 170 C230 176 238 196 226 214" stroke="#6B4106" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M204 170 C230 176 238 196 226 214" stroke="#F5C542" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="222" cy="219" r="14" fill="#fff" stroke="#0C0A0B" stroke-width="3"/></g>' +
    '<rect x="90" y="72" width="120" height="200" rx="60" fill="url(#aO)" stroke="#6B4106" stroke-width="3"/><rect x="101" y="84" width="98" height="176" rx="49" fill="#EAF6FF"/>' +
    '<g clip-path="url(#aV)"><path id="gAguaAtras" d="" fill="#8CC8FF" opacity=".75"/><path id="gAgua" d="" fill="url(#aE)"/><g id="gBurbujas" fill="#DDF7FF" opacity=".85"><circle id="gB1" cx="128" cy="222" r="4.5"/><circle id="gB2" cx="168" cy="242" r="3.5"/><circle id="gB3" cx="150" cy="200" r="2.6"/></g>' +
    '<rect x="101" y="84" width="98" height="176" fill="url(#aS)"/><rect x="108" y="98" width="10" height="146" rx="5" fill="#fff" opacity=".6"/><rect x="122" y="96" width="4" height="60" rx="2" fill="#fff" opacity=".45"/></g>' +
    '<rect x="101" y="84" width="98" height="176" rx="49" fill="none" stroke="#B9D9F2" stroke-width="2.2"/>' +
    '<rect x="112" y="50" width="76" height="30" rx="10" fill="url(#aO)" stroke="#6B4106" stroke-width="3"/><rect x="136" y="38" width="28" height="16" rx="6" fill="url(#aO)" stroke="#6B4106" stroke-width="3"/><circle cx="150" cy="65" r="11.5" fill="#0C0A0B"/>' +
    '<path d="M118 -92 A150 150 0 1 0 150 6 L40 6 L16 44 L82 44 A86 104 0 1 1 86 -41 Z" transform="translate(150 65) scale(.05)" fill="#F5C542"/>' +
    '<ellipse id="gOjoI" cx="129" cy="122" rx="13.5" ry="15.5" fill="#fff" stroke="#0C0A0B" stroke-width="2.6"/><ellipse id="gOjoD" cx="171" cy="122" rx="13.5" ry="15.5" fill="#fff" stroke="#0C0A0B" stroke-width="2.6"/>' +
    '<g id="gPupilas"><circle cx="131" cy="124" r="7" fill="#0C0A0B"/><circle cx="173" cy="124" r="7" fill="#0C0A0B"/><circle cx="133.5" cy="120.5" r="2.5" fill="#fff"/><circle cx="175.5" cy="120.5" r="2.5" fill="#fff"/></g>' +
    '<g id="gCejas"><path d="M116 101 q12 -8 25 -2 M159 99 q13 -6 25 2" stroke="#0C0A0B" stroke-width="3.8" fill="none" stroke-linecap="round"/></g>' +
    '<ellipse cx="113" cy="146" rx="8.5" ry="5.4" fill="#FF8FA3" opacity=".62"/><ellipse cx="187" cy="146" rx="8.5" ry="5.4" fill="#FF8FA3" opacity=".62"/>' +
    '<path id="gBoca" d="" fill="#3a0d14" stroke="#0C0A0B" stroke-width="2.4" stroke-linejoin="round"/><path id="gLengua" d="M141 156 q9 7 18 0 q-9 -3 -18 0 z" fill="#F07A8C"/></g></svg>';

  /* t · x · y (los pies) · tamaño · brazo izq. · brazo der. · mira x · mira y · nivel · cejas */
  var POSES = {
    'para-que-sirve': [
      [4.45, 900, 762, 1.05, -8, 0, -3, 0, .42, 0], [5.0, 610, 762, 1.05, -8, 0, -3.5, -2, .42, -3], [5.95, 610, 762, 1.05, -8, 0, -3.5, -2, .42, -3],
      [6.45, 360, 776, 1.85, 0, 0, 0, 0, .42, 0], [7.9, 360, 776, 1.85, 0, 0, 0, 0, .42, 0], [8.4, 360, 776, 1.6, 0, 0, 0, -3, .42, -3], [9.7, 360, 776, 1.6, 0, 0, 0, -3, .42, -3],
      [10.0, 300, 776, 1.6, 0, -128, 3, -1, .42, 0], [10.7, 300, 776, 1.6, 0, -128, 3, -1, .42, 0],
      [11.4, 636, 786, .74, -30, 0, -3.5, -2, .42, 0], [18.8, 636, 786, .74, -30, 0, -3.5, -2, .42, 0], [19.6, 636, 786, .74, 0, -128, -3, 0, .42, -4], [21.5, 636, 786, .74, 0, -128, -3, 0, .42, -4],
      [22.2, 590, 784, 1.12, -34, 0, -3.5, -1, .42, 0], [26.9, 590, 784, 1.12, -34, 0, -3.5, -1, .42, 0],
      [27.6, 150, 788, 1.04, 0, -128, 2.5, -3.5, .42, -2], [32.9, 150, 788, 1.04, 0, -128, 2.5, -3, .42, -2],
      [33.6, 588, 790, 1.0, -34, 0, -3.5, -1, .42, 0], [39.5, 588, 790, 1.0, -34, 0, -3.5, -1, .42, 0],
      [40.3, 584, 790, 1.1, 0, 0, -1.5, -2, .42, 0], [44.0, 584, 790, 1.1, 0, 0, 0, 0, .9, 0], [46.8, 584, 790, 1.1, 0, -128, 0, 0, .9, -3]
    ],
    'como-funciona': [
      [0, 360, 782, 1.62, 0, 0, 0, 0, .3, 0], [2.6, 360, 782, 1.62, 0, 0, 0, 0, .3, 0], [3.1, 360, 782, 1.62, 0, -128, 0, -2.5, .3, -3], [4.7, 360, 782, 1.62, 0, -128, 0, -2.5, .3, -3],
      [5.4, 560, 788, 1.4, -34, 0, -3.5, -1, .06, 0], [5.7, 560, 788, 1.4, -34, 0, -3.5, -1, .06, 0], [6.2, 560, 788, 1.4, -34, 0, -3.5, -1, .18, 0], [6.8, 560, 788, 1.4, -34, 0, -3.5, -1, .3, 0],
      [7.4, 560, 788, 1.4, -34, 0, -3.5, -1, .42, 0], [8.0, 560, 788, 1.4, -34, 0, -3, -2, .54, 0], [8.6, 560, 788, 1.4, 0, -128, 0, -3, .66, -4], [11.6, 560, 788, 1.4, 0, -128, 0, -3, .66, -3], [14.3, 560, 788, 1.4, 0, 0, 0, 0, .66, 0],
      [15.1, 604, 792, 1.0, -34, 0, -3.5, -1, .66, 0], [17.6, 604, 792, 1.0, -34, 0, -3.5, -1, .66, 0], [18.3, 640, 798, .78, -30, 0, -3.5, -1.5, .66, 0], [23.4, 640, 798, .78, -30, 0, -3.5, -1.5, .66, 0], [24.0, 640, 798, .78, 0, -128, -2, -1, .66, -4], [25.1, 640, 798, .78, 0, -128, -2, -1, .66, -4],
      [25.8, 360, 784, 1.5, 0, -128, 0, -3, .2, -3], [27.5, 360, 784, 1.5, 0, -128, 0, -3, .2, -3], [28.0, 360, 784, 1.5, 0, 0, 0, -3.5, .2, -2], [30.1, 360, 784, 1.5, 0, 0, 0, -3.5, .2, -2], [31.6, 360, 784, 1.5, 0, 0, 0, -3.5, .82, -4], [32.2, 360, 784, 1.5, 0, 0, 0, 0, .82, 0],
      [32.8, 52, 672, .5, 0, 0, 2, -2, .82, 0], [37.1, 0, 0, .5, 0, 0, 2, -2, .82, 0],
      [37.9, 200, 790, 1.5, 0, 0, 3.5, -2, .82, 4], [40.4, 200, 790, 1.5, 0, 0, 3.5, -2, .82, 4], [40.9, 196, 790, 1.5, 0, -46, 3, 0, .82, -2], [43.7, 196, 790, 1.5, 0, -46, 1.5, 0, .82, -2],
      [44.5, 584, 790, 1.1, 0, 0, -1.5, -2, .82, 0], [48.0, 584, 790, 1.1, 0, 0, 0, 0, .92, 0], [51, 584, 790, 1.1, 0, -128, 0, 0, .92, -3]
    ]
  };
  /* Cuándo salta: [desde, cuánto dura, qué tan alto]. */
  var SALTOS = {
    'para-que-sirve': [[4.55, 0.45, 26], [6.02, 0.46, 150], [10.8, 0.6, 60], [19.7, 0.4, 34], [20.1, 0.4, 34], [20.5, 0.4, 34], [21.6, 0.6, 70], [25.4, 0.4, 40], [27, 0.6, 80], [30.4, 0.4, 36], [33, 0.6, 80], [39.6, 0.6, 60], [43.4, 0.42, 40], [43.9, 0.42, 40]],
    'como-funciona': [[2.7, 0.4, 46], [4.8, 0.6, 60], [8.3, 0.42, 50], [8.75, 0.42, 40], [14.4, 0.6, 60], [23.9, 0.4, 40], [25.2, 0.6, 70], [26.4, 0.4, 40], [32.2, 0.6, 60], [40.6, 0.42, 40], [43.8, 0.6, 60], [47.2, 0.42, 40], [47.7, 0.42, 40]]
  };
  /* UN VIDEO NUEVO VA EN SU PROPIO ARCHIVO. <cuál>.js trae sus escenas, sus poses y sus saltos, y
     armar.js lo carga solo para él: agregar uno no toca los que ya están publicados. gara(t) dice
     false mientras Gara no ha salido a escena. */
  var SUYO = (window.PELICULA || {})[CUAL];
  if (SUYO) {
    SUYO = SUYO.ver({ $: $, C: C, FORMA: FORMA, pesos: pesos, lim: lim, p: p, sua: sua, fre: fre, mez: mez, brinco: brinco, entre: entre, luz: luz, golpe: golpe, por: por, azar: azar,
      pon: pon, CHECK: CHECK, tel: tel, gente: gente, GENTE: GENTE, camina: camina });
    document.head.insertAdjacentHTML('beforeend', '<style>' + SUYO.estilo + '</style>');
    Object.keys(SUYO.escenas).forEach(function (k) { ESC[k] = SUYO.escenas[k]; });
    POSES[CUAL] = SUYO.poses; SALTOS[CUAL] = SUYO.saltos;
  }
  /* La boca sigue la voz de verdad. BOCAS trae su fuerza, de 0 a 9, treinta veces por segundo (la
     mide voz.py): si Gara mueve la boca es porque se está oyendo, y cuando la voz calla, la cierra. */
  function fuerza(n) { var b = (window.BOCAS || {})[CUAL] || ''; return n < 0 || n >= b.length ? 0 : +b.charAt(n); }
  function habla(t) {
    var n = Math.round(t * 30);
    return 0.12 + 0.88 * (fuerza(n - 1) + 2 * fuerza(n) + fuerza(n + 1)) / 36;
  }
  function ola(y0, corre, alto) {
    var d = 'M' + (44 + corre).toFixed(2) + ' ' + y0.toFixed(2);
    for (var i = 0; i < 8; i++) d += (i === 0 ? ' q13 -' + alto.toFixed(2) + ' 26 0' : ' t26 0');
    return d + ' V270 H40 Z';
  }
  function gara(t) {
    var P = POSES[CUAL], v = [], k;
    for (k = 1; k <= 9; k++) v[k] = por(t, P.map(function (q) { return [q[0], q[k]]; }));
    var e = $('gara');
    if ((CUAL === 'para-que-sirve' && t < 4.45) || (SUYO && SUYO.gara(t) === false)) { e.style.display = 'none'; return; }
    e.style.display = '';
    var x = v[1], y = v[2], s = v[3], bi = v[4], bd = v[5], dy = 2.4 * Math.sin(t * 5.2), sx = 1, sy = 1;
    SALTOS[CUAL].forEach(function (q) {
      if (entre(t, q[0], q[0] + q[1])) { var g = Math.sin(Math.PI * (t - q[0]) / q[1]); y -= q[2] * g; sy = 1 + 0.05 * g; sx = 1 - 0.03 * g; }
      var cae = golpe(t, q[0] + q[1], 0.22); if (cae) { sx = 1 + 0.07 * cae; sy = 1 - 0.08 * cae; }
    });
    /* «Creces»: sube la escalera a saltos, un escalón por golpe, hasta el oro. */
    if (CUAL === 'como-funciona' && entre(t, 32.7, 37.45)) {
      var T0 = 33.3, D = 0.6, n = lim((t - T0) / D, 0, 4), i0 = Math.min(3, Math.floor(n)), f = n - i0, br = lim(f / 0.62, 0, 1);
      if (n >= 4) { i0 = 4; br = 0; }
      var xa = 52 + i0 * 95 + 8, ya = 730 - altoDe(i0) - 6, xb = xa + 95, yb = ya - 62;
      var hx = i0 < 4 ? mez(xa, xb, sua(br)) : xa, hy = i0 < 4 ? mez(ya, yb, sua(br)) - 74 * Math.sin(Math.PI * br) : ya;
      var pasa = sua(p(t, 32.7, 33.2)), sale = sua(p(t, 37.0, 37.45));
      x = mez(mez(360, hx, pasa), 200, sale); y = mez(mez(784, hy, pasa) - 90 * Math.sin(Math.PI * pasa), 790, sale); s = mez(mez(1.5, 0.6, pasa), 1.5, sale);
      if (n >= 4 && t < 37) { y -= 26 * Math.abs(Math.sin((t - 35.7) * 5.2)); bd = -128; bi = 0; }
      pon('kCupo', x, y - 296 * s - 30, { s: brinco(t, 33.05), o: 1 - p(t, 36.95, 37.2) });
    }
    if (bi > -14) bi += 9 * Math.sin(t * 10.2);
    if (bd < -100) bd += 9 * Math.sin(t * 9.1 + 1);
    e.style.transform = 'translate(' + (x - 150 * s).toFixed(2) + 'px,' + (y - 307 * s).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
    $('gCuerpo').setAttribute('transform', 'translate(0 ' + dy.toFixed(2) + ') translate(150 307) rotate(' + (1.6 * Math.sin(t * 2.3)).toFixed(2) + ') scale(' + sx.toFixed(3) + ' ' + sy.toFixed(3) + ') translate(-150 -307)');
    $('gBrazoI').setAttribute('transform', 'rotate(' + bi.toFixed(2) + ' 96 168)');
    $('gBrazoD').setAttribute('transform', 'rotate(' + bd.toFixed(2) + ' 204 170)');
    $('gRayas').setAttribute('opacity', bi > -14 ? 1 : 0);
    var y0 = 256 - v[8] * 166, alto = 7 + 2 * Math.sin(t * 3.1);
    $('gAgua').setAttribute('d', ola(y0, (t * 22) % 26, alto));
    $('gAguaAtras').setAttribute('d', ola(y0 - 5, 26 - ((t * 17) % 26), alto));
    [['gB1', 0.9], ['gB2', 1.3], ['gB3', 0.7]].forEach(function (b, n2) { $(b[0]).setAttribute('cy', Math.max(y0 + 9, 252 - ((t * 14 * b[1] + n2 * 23) % 80)).toFixed(1)); });
    var cierra = (t % 3.3) < 0.13 || entre(t % 7.9, 4.0, 4.12);
    $('gOjoI').setAttribute('ry', cierra ? 2 : 15.5); $('gOjoD').setAttribute('ry', cierra ? 2 : 15.5);
    $('gPupilas').setAttribute('opacity', cierra ? 0 : 1);
    $('gPupilas').setAttribute('transform', 'translate(' + v[6].toFixed(2) + ' ' + v[7].toFixed(2) + ')');
    $('gCejas').setAttribute('transform', 'translate(0 ' + v[9].toFixed(2) + ')');
    var o = habla(t), H = 9 + 17 * o, H2 = 2 + 6 * o;
    $('gBoca').setAttribute('d', 'M131 147 q19 ' + H.toFixed(2) + ' 38 0 q-19 ' + H2.toFixed(2) + ' -38 0 z');
    $('gLengua').setAttribute('opacity', o > 0.55 ? 1 : 0);
  }

  /* ================================================================ LO QUE SE LEE */
  function armarLetras() {
    G.letras.forEach(function (x, i) {
      var d = document.createElement('div'); d.className = 'linea'; d.id = 'L' + i; d.innerHTML = x[2];
      /* Cada palabra en su caja, para que entren una detrás de otra. */
      (function parte(nodo) {
        [].slice.call(nodo.childNodes).forEach(function (h) {
          if (h.nodeName === 'B') h.className = 'pal boton';
          else if (h.nodeType === 3) {
            var f = document.createDocumentFragment();
            h.textContent.split(/( )/).forEach(function (w) {
              if (w === ' ') f.appendChild(document.createTextNode(' '));
              else if (w) { var s = document.createElement('span'); s.className = 'pal'; s.textContent = w; f.appendChild(s); }
            });
            nodo.replaceChild(f, h);
          } else parte(h);
        });
      })(d);
      /* Una coma que sigue a una palabra en oro no puede quedar sola al empezar un renglón: va
         dentro de la caja de su palabra, en blanco. */
      [].slice.call(d.querySelectorAll('.pal')).forEach(function (w) {
        var a = w.previousSibling, m = /^([.,:;…?!]+)(.*)$/.exec(w.textContent);
        if (!m || !a || a.nodeType !== 1) return;
        var de = a.classList.contains('pal') ? a : [].slice.call(a.querySelectorAll('.pal')).pop(), s = document.createElement('span');
        s.className = 'signo'; s.textContent = m[1]; de.appendChild(s);
        if (m[2]) w.textContent = m[2]; else w.parentNode.removeChild(w);
      });
      var em = d.querySelector('em'), largo = d.textContent.length - (em ? em.textContent.length : 0), cel = FORMA === 'celular';
      if (em) { em.style.fontSize = (em.textContent.length > 12 ? (cel ? 72 : 62) : (cel ? 104 : 104)) + 'px'; d.style.fontSize = (cel ? 43 : 41) + 'px'; }
      else d.style.fontSize = (cel ? (largo <= 22 ? 70 : largo <= 34 ? 62 : largo <= 52 ? 55 : 50) : (largo <= 22 ? 70 : largo <= 34 ? 64 : largo <= 52 ? 57 : 52)) + 'px';
      $('letras').appendChild(d);
    });
  }
  function letras(t) {
    G.letras.forEach(function (x, i) {
      var d = $('L' + i), ini = x[0], fin = x[1], ultima = i === G.letras.length - 1;
      if (t < ini || t >= fin) { d.style.display = 'none'; return; }
      d.style.display = '';
      var va = ultima ? 0 : p(t, fin - 0.16, fin);
      d.style.opacity = (1 - va).toFixed(3); d.style.transform = 'translate(0,' + (-10 * va).toFixed(2) + 'px)';
      [].forEach.call(d.querySelectorAll('.pal'), function (w, n) {
        if (w.classList.contains('boton')) {
          var b = brinco(t, ini + 0.1 + n * 0.055, 0.5);
          w.style.opacity = b > 0 ? 1 : 0; w.style.transform = 'scale(' + (b * (1 + 0.035 * golpe((t - ini) % 1.2, 0.0, 0.3) * p(t, ini + 1.1, ini + 1.2))).toFixed(4) + ')';
          return;
        }
        var v = fre(p(t, ini + 0.03 + n * 0.055, ini + 0.4 + n * 0.055));
        w.style.opacity = v.toFixed(3); w.style.transform = 'translate(0,' + ((1 - v) * 26).toFixed(2) + 'px)';
      });
    });
    var ch = $('chicas'), o = 0, texto = '';
    G.chicas.forEach(function (x) { var v = Math.min(p(t, x[0], x[0] + 0.35), x[1] >= DUR ? 1 : 1 - p(t, x[1] - 0.25, x[1])); if (v > o) { o = v; texto = x[2]; } });
    ch.style.opacity = o.toFixed(3); if (texto && ch.textContent !== texto) ch.textContent = texto;
  }

  /* —— los tres pasos —— Nacen grandes en «Son tres pasos», vuelan a su puesto y ahí
     se quedan de guía: el de ahora en oro, los hechos con su chulo, los que faltan huecos. */
  var TRES = [['1', 'Tus datos', 112, 296], ['2', 'Pides', 360, 140], ['3', 'Pagas y creces', 598, 296]];
  var PASOS = !G.pasos ? '' : '<div class="c" id="guia">' + [0, 1].map(function (i) { return '<div class="rayita" id="pR' + i + '"><u id="pU' + i + '"></u></div>'; }).join('') +
    TRES.map(function (n, i) { return '<div class="pasito" id="pS' + i + '"><b>' + n[0] + '</b><b class="lleno" id="pL' + i + '">' + n[0] + '</b><b class="lleno" id="pH' + i + '">' + CHECK + '</b></div><div class="nombre" id="pN' + i + '">' + n[1] + '</div>'; }).join('') + '</div>';
  function pasos(t) {
    if (!G.pasos) return;
    var cel = FORMA === 'celular', Q = G.pasos, va = sua(p(t, Q[0][0] - 0.05, Q[0][0] + 0.75)), fuera = 1 - p(t, Q[2][1] - 0.05, Q[2][1] + 0.3);
    TRES.forEach(function (n, i) {
      var x = cel ? 270 + i * 90 : -576 + i * 96, y = cel ? 20 : 196, sale = 2.75 + i * 0.3;
      var toca = p(t, Q[i][0] - 0.05, Q[i][0] + 0.3) * (1 - p(t, Q[i][1] - 0.05, Q[i][1] + 0.25)), hecho = p(t, Q[i][1] - 0.05, Q[i][1] + 0.25);
      var chico = 0.36 + 0.07 * toca + 0.06 * golpe(t, Q[i][0] + 0.1, 0.45) * (i > 0 ? 1 : 0);
      pon('pS' + i, mez(n[2], x, va), mez(n[3] + 6 * Math.sin(t * 2 + i), y, va), { s: brinco(t, sale) * mez(1, chico, va), o: fuera });
      $('pL' + i).style.opacity = Math.max(1 - va, toca).toFixed(3); $('pH' + i).style.opacity = hecho.toFixed(3);
      pon('pN' + i, n[2], n[3] + 92 + 6 * Math.sin(t * 2 + i), { s: brinco(t, sale + 0.08), o: 1 - p(t, Q[0][0] - 0.1, Q[0][0] + 0.12) });
      if (i < 2) {
        pon('pR' + i, x + (cel ? 45 : 48), y, { o: fuera * p(t, Q[0][0] + 0.6, Q[0][0] + 0.9) });
        $('pU' + i).style.width = (100 * p(t, Q[i][0] + 0.8, Q[i][1])).toFixed(1) + '%';
      }
    });
  }

  /* —— el fondo: dos resplandores que derivan y un polvo de oro —— */
  function fondo(t) {
    var W = FORMA === 'celular' ? 720 : 1280, H = FORMA === 'celular' ? 1280 : 720, cx = FORMA === 'celular' ? 360 : 930, cy = FORMA === 'celular' ? 520 : 350;
    $('res1').style.transform = 'translate(' + (cx - 550 + 40 * Math.sin(t * 0.35)).toFixed(1) + 'px,' + (cy - 550 + 26 * Math.cos(t * 0.29)).toFixed(1) + 'px)';
    $('res2').style.transform = 'translate(' + (W - 700 + 40 * Math.sin(t * 0.21 + 2)).toFixed(1) + 'px,' + (H - 520 + 30 * Math.cos(t * 0.27)).toFixed(1) + 'px) scale(.7)';
    var c = $('polvo'), k = window.devicePixelRatio || 1;
    if (c.width !== Math.round(W * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
    var g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    for (var i = 0; i < 26; i++) {
      var x = azar(i) * W + 24 * Math.sin(t * 0.3 + i), y = H - ((azar(i + 50) * H + t * (7 + 10 * azar(i + 90))) % (H + 20)) + 10, r = 0.9 + 1.9 * azar(i + 7);
      g.globalAlpha = (0.12 + 0.42 * azar(i + 33)) * (0.55 + 0.45 * Math.sin(t * (0.8 + azar(i + 12)) + i));
      g.fillStyle = '#FCDD7C'; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
  }

  /* La moneda es el video de la portada (medios/moneda-720.mp4), en fotos que saca armar.js. */
  var ultimaMoneda = -1;
  function moneda(s) {
    var n = lim(Math.floor(s * 24) + 1, 1, window.MONEDAS || 1);
    if (n === ultimaMoneda || !window.MONEDAS) return null;
    ultimaMoneda = n;
    return fetch('moneda/' + ('000' + n).slice(-4) + '.jpg').then(function (r) { return r.blob(); }).then(createImageBitmap).then(function (b) {
      $('moneda').getContext('2d').drawImage(b, 0, 0, 720, 720); b.close();
    });
  }

  /* —— un instante —— */
  function cuadro(t) {
    t = lim(+t || 0, 0, DUR - 0.001);
    var espera = [];
    fondo(t);
    G.escenas.forEach(function (x, i) {
      var r = $('e_' + x[0]), a = x[1], b = x[2], primera = i === 0, ultima = i === G.escenas.length - 1, cola = ultima ? 0 : 0.28;
      if (t < a || t >= b + cola) { r.style.display = 'none'; return; }
      r.style.display = '';
      /* Entra desde la derecha; la que se va, cede hacia la izquierda y se apaga. */
      var en = primera ? 1 : fre(p(t, a, a + 0.45)), va = ultima ? 0 : sua(p(t, b - 0.02, b + cola));
      r.style.opacity = (Math.min(primera ? 1 : p(t, a, a + 0.22), 1 - va)).toFixed(3);
      r.style.transform = 'translate(' + ((1 - en) * 70 - va * 90).toFixed(2) + 'px,0) scale(' + (mez(0.985, 1, en) - 0.04 * va).toFixed(4) + ')';
      r.style.zIndex = i;
      var q = ESC[x[0]].pinta(t - a, b - a); if (q) espera.push(q);
    });
    gara(t); pasos(t); letras(t);
    return Promise.all(espera).then(function () { return t; });
  }

  /* —— montar —— */
  var LA_G = '<svg viewBox="-160 -160 320 320"><defs><linearGradient id="mO" gradientUnits="userSpaceOnUse" x1="-70" y1="-150" x2="70" y2="150"><stop offset="0" stop-color="#FFF4CC"/><stop offset=".2" stop-color="#FCDD7C"/><stop offset=".4" stop-color="#F5C542"/><stop offset=".58" stop-color="#E3A72F"/><stop offset=".68" stop-color="#A9690F"/><stop offset=".82" stop-color="#E3A72F"/><stop offset=".92" stop-color="#FFE08A"/></linearGradient></defs><path d="M118.2 -92.3 A150 150 0 1 0 149.9 6 L40 6 L16.3 44 L82.3 44 A86 104 0 1 1 86.3 -41.3 Z" fill="url(#mO)"/></svg>';
  document.body.innerHTML = '<div id="cuadro" class="' + FORMA + '"><div class="resplandor" id="res1"></div><div class="resplandor" id="res2"></div><canvas id="polvo"></canvas><div id="vineta"></div>' +
    '<div id="tablado">' + G.escenas.map(function (x) { return '<div class="esc" id="e_' + x[0] + '">' + ESC[x[0]].html + '</div>'; }).join('') +
    '<div class="c" style="z-index:50">' + GARA + '</div>' + PASOS + '</div><div id="letras"></div><div id="chicas"></div><div id="marca">' + LA_G + '<span>Tu Garantía</span></div><div id="sitio">tugarantia.net</div></div>';
  G.escenas.forEach(function (x) { if (ESC[x[0]].antes) ESC[x[0]].antes(); });
  armarLetras();
  window.DUR = DUR; window.cuadro = cuadro;
  window.listo = (document.fonts && document.fonts.ready || Promise.resolve()).then(function () { return cuadro(0); }).then(function () { return true; });
})();
