/* ============================================================================
 * EL VIDEO DEL CRÉDITO DESVARE — 25 de diciembre de 2026
 *
 * Joan: «crea después uno donde se explica que son créditos desvare y que se
 * pagan en los días de quincena o en las fechas cuando se paga mensual».
 *
 * Aquí están sus dibujos (ver) y su música (oir); lo que dice está en
 * guiones.js, con los otros. Lo que usan todos los videos —Gara, las letras, el
 * fondo, los instrumentos— vive en pelicula.js y musica.js, que se lo prestan.
 *
 * EL CUENTO. A un domiciliario se le vara la moto y el pago no ha llegado. La moto
 * prende y él sigue: eso es «desvararse». Después, el mes: se paga el día que a
 * uno le pagan. Y el puente entre un pago y otro: se cruza, no se vive en él.
 *
 * LA MOTO se dibuja una sola vez (moto) y sale en dos escenas. Va de perfil y con
 * casco cerrado: así el domiciliario puede ser cualquiera.
 * ==========================================================================*/
(function (raiz, hacer) {
  if (typeof module === 'object' && module.exports) module.exports = hacer();
  else (raiz.PELICULA = raiz.PELICULA || {})['credito-desvare'] = hacer();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================ LO QUE SE VE */
  function ver(K) {
    var $ = K.$, p = K.p, sua = K.sua, fre = K.fre, mez = K.mez, brinco = K.brinco, golpe = K.golpe, luz = K.luz, pon = K.pon, entre = K.entre, por = K.por;
    var ORO = 'linear-gradient(135deg,#FFE58A,#F5C542 46%,#D9A21F)', BORDES = 'linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)', ORILLA = BORDES.replace('14%', '5%').replace('86%', '95%');
    var ESTILO = '.dia{width:92px;height:96px;border-radius:20px;display:flex;align-items:center;justify-content:center;box-shadow:0 16px 34px rgba(0,0,0,.5),inset 0 9px 0 rgba(12,10,11,.13)}' +
      '.dia b{font:800 47px/1 var(--sans);letter-spacing:-.03em;padding-top:7px}.dia.chico{width:56px;height:54px;border-radius:14px;background:' + ORO + ';color:#2b1c02;box-shadow:0 8px 18px rgba(201,143,22,.4)}.dia.chico b{font-size:27px;padding-top:0}' +
      '.diaL{font-size:25px;line-height:1.2;font-weight:700;color:#F3ECE2;white-space:nowrap;padding:3px 14px 6px;border-radius:99px;background:rgba(23,19,16,.86)}' +
      '.mes30{width:422px}.mes30 .d{grid-template-columns:repeat(6,54px)}' +
      '.esc>.lejos{top:374px;-webkit-mask-image:' + BORDES + ';mask-image:' + BORDES + '}.esc>.via{top:700px;-webkit-mask-image:' + BORDES + ';mask-image:' + BORDES + '}' +
      '.ventana{width:720px;height:800px;-webkit-mask-image:' + ORILLA + ';mask-image:' + ORILLA + '}.ventana>*{position:absolute;left:0;top:0}' +
      '.risco{width:196px;height:340px;border-radius:12px 12px 0 0;border-top:9px solid #D9A21F;background:linear-gradient(180deg,#4A3A26,#231A12 34%,rgba(12,10,11,0) 96%)}' +
      '.poste{width:9px;height:200px;border-radius:9px;background:linear-gradient(90deg,#FCDD7C,#A9690F)}' +
      '.tabla{width:46px;height:19px;border-radius:6px;background:linear-gradient(180deg,#FFE58A,#E3A72F 45%,#8C5D0C);box-shadow:0 10px 22px rgba(0,0,0,.55)}' +
      '#hTel .fila{height:60px;margin-bottom:9px;font-size:22px}#hTel .fila s{transform:scale(.86)}#hTel p{margin:16px 2px 0;font-size:19.5px;line-height:1.32;color:rgba(251,247,244,.72)}#hProp h4{margin-bottom:14px}' +
      '.burbuja.suya{background:' + ORO + ';color:#2b1c02;border-radius:30px 30px 8px 30px}';

    /* —— la moto —— 600 × 420, mirando a la derecha; el suelo está en 402. */
    var RAYOS = [0, 72, 144, 216, 288].map(function (a) {
      return '<path d="M-7 -14 L-4 -58 H4 L7 -14 Z" transform="rotate(' + a + ')" fill="#C9BEAC"/><path d="M-7 -14 L-4 -58 H-1 L-1 -14 Z" transform="rotate(' + a + ')" fill="#EFE7DA"/>';
    }).join('');
    function rueda(id, x) {
      return '<g transform="translate(' + x + ' 318)"><circle r="84" fill="#0A0807"/><circle r="74" fill="none" stroke="#2A241F" stroke-width="19"/><circle r="83" fill="none" stroke="#6A5D51" stroke-width="2.4"/>' +
        '<circle r="63" fill="none" stroke="#15110E" stroke-width="4"/><g id="' + id + '">' + RAYOS + '</g><circle r="59" fill="none" stroke="#D8CDBB" stroke-width="7"/>' +
        '<circle r="27" fill="none" stroke="#8F8373" stroke-width="5"/><circle r="17" fill="#EFE7DA"/><circle r="7" fill="#2A241F"/></g>';
    }
    function moto(k) {
      return '<svg id="' + k + '" width="600" height="420" viewBox="0 0 600 420" style="overflow:visible"><defs>' +
        '<linearGradient id="' + k + 'O" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFF3C4"/><stop offset=".3" stop-color="#F8CE52"/><stop offset=".72" stop-color="#D0951B"/><stop offset="1" stop-color="#875808"/></linearGradient>' +
        '<linearGradient id="' + k + 'A" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FBF6EC"/><stop offset=".5" stop-color="#BDB09C"/><stop offset="1" stop-color="#6E6355"/></linearGradient>' +
        '<linearGradient id="' + k + 'N" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5B5046"/><stop offset=".45" stop-color="#2E2721"/><stop offset="1" stop-color="#15110E"/></linearGradient>' +
        '<linearGradient id="' + k + 'H" x1="0" x2="1"><stop offset="0" stop-color="#FFE9A6" stop-opacity=".78"/><stop offset=".5" stop-color="#F5C542" stop-opacity=".2"/><stop offset="1" stop-color="#F5C542" stop-opacity="0"/></linearGradient>' +
        '<radialGradient id="' + k + 'U"><stop offset="0" stop-color="#D9CFC2" stop-opacity=".8"/><stop offset=".55" stop-color="#A89C8D" stop-opacity=".36"/><stop offset="1" stop-color="#8C8072" stop-opacity="0"/></radialGradient></defs>' +
        '<ellipse cx="300" cy="404" rx="292" ry="19" fill="#000" opacity=".55"/>' +
        '<path id="' + k + 'Haz" d="M452 146 L980 40 V330 L452 176 Z" fill="url(#' + k + 'H)" opacity="0"/>' +
        '<path id="' + k + 'Pata" d="M286 330 L252 398 M240 399 h26" stroke="#8F8373" stroke-width="8" stroke-linecap="round" fill="none"/>' +
        rueda(k + 'RA', 130) + rueda(k + 'RD', 470) +
        '<g id="' + k + 'Cuerpo">' +
        /* la horquilla de atrás, el amortiguador y el guardabarros */
        '<path d="M280 306 L130 318" stroke="#15110E" stroke-width="21" stroke-linecap="round"/><path d="M280 303 L132 315" stroke="#6A5D51" stroke-width="8" stroke-linecap="round"/>' +
        '<path d="M190 218 L158 300" stroke="#15110E" stroke-width="20" stroke-linecap="round"/><path d="M188 224 L161 294" stroke="#E3A72F" stroke-width="17" stroke-dasharray="6 4.6"/>' +
        '<path d="M38 268 A104 104 0 0 1 176 224" fill="none" stroke="#15110E" stroke-width="17" stroke-linecap="round"/><path d="M40 264 A106 106 0 0 1 172 221" fill="none" stroke="#5B5046" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M44 238 q-9 14 -6 32 l19 -8 q-3 -12 4 -20 Z" fill="#E59A2B"/>' +
        /* el chasis y el motor */
        '<path d="M404 142 L376 300 L262 318 L226 208 L404 148" fill="none" stroke="#17120F" stroke-width="17" stroke-linejoin="round"/><path d="M401 152 L372 294" stroke="#5B5046" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M250 286 q2 -34 38 -36 h52 q34 2 36 34 v22 q-2 30 -36 32 h-54 q-34 -2 -36 -30 Z" fill="url(#' + k + 'N)" stroke="#0A0807" stroke-width="3"/>' +
        '<circle cx="304" cy="298" r="31" fill="url(#' + k + 'A)"/><circle cx="304" cy="298" r="20" fill="none" stroke="#6E6355" stroke-width="3"/><circle cx="304" cy="298" r="6" fill="#3A322B"/>' +
        '<g transform="translate(346 236) rotate(14)"><rect x="-31" y="-34" width="62" height="70" rx="6" fill="#211B17"/>' +
        [0, 1, 2, 3, 4].map(function (i) { return '<rect x="-39" y="' + (-33 + i * 13.5) + '" width="78" height="8.5" rx="4" fill="url(#' + k + 'A)"/>'; }).join('') + '</g>' +
        /* el escape */
        '<path d="M372 262 C404 300 384 344 338 346 L238 350" fill="none" stroke="#3A322B" stroke-width="17" stroke-linecap="round"/><path d="M372 260 C402 298 382 340 338 342 L238 346" fill="none" stroke="#CFC3AF" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M240 334 L66 318 Q54 320 54 331 Q55 341 66 343 L240 363 Z" fill="url(#' + k + 'A)" stroke="#3A322B" stroke-width="2.5"/><ellipse cx="60" cy="331" rx="6" ry="9" fill="#15110E"/>' +
        /* la tapa lateral, el sillín y el tanque */
        '<path d="M188 206 L268 204 L278 262 L214 266 Z" fill="url(#' + k + 'O)" stroke="#6B4106" stroke-width="2.5"/><path d="M204 222 H262" stroke="#6B4106" stroke-width="4" opacity=".5"/>' +
        '<path d="M92 184 C104 160 160 162 208 176 L268 190 C270 210 250 216 226 215 L122 206 C98 204 86 196 92 184 Z" fill="#231D18" stroke="#0A0807" stroke-width="2.5"/><path d="M106 180 C130 168 168 170 204 182 L254 194" stroke="#7D6F61" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
        '<path d="M246 194 C250 142 312 112 380 124 C418 131 428 162 410 190 C392 204 300 210 246 194 Z" fill="url(#' + k + 'O)" stroke="#6B4106" stroke-width="3"/><path d="M272 168 C290 142 334 130 376 138" stroke="#FFFBEA" stroke-width="8" fill="none" stroke-linecap="round" opacity=".75"/>' +
        '<path d="M268 186 C310 196 370 194 404 180" stroke="#6B4106" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/><rect x="318" y="113" width="34" height="11" rx="5" fill="#6E6355"/>' +
        '</g>' +
        /* adelante: la horquilla no salta con el cuerpo */
        '<path d="M406 128 L470 318" stroke="#15110E" stroke-width="22" stroke-linecap="round"/><path d="M408 134 L440 230" stroke="#EFE7DA" stroke-width="10" stroke-linecap="round"/><path d="M441 232 L469 314" stroke="#6A5D51" stroke-width="13" stroke-linecap="round"/><path d="M438 232 L466 312" stroke="#A89C8D" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M380 276 A97 97 0 0 1 545 256" fill="none" stroke="#6B4106" stroke-width="20" stroke-linecap="round"/><path d="M380 276 A97 97 0 0 1 545 256" fill="none" stroke="#F0BE3C" stroke-width="14" stroke-linecap="round"/><path d="M394 258 A92 92 0 0 1 500 223" fill="none" stroke="#FFF3C4" stroke-width="4" stroke-linecap="round" opacity=".8"/>' +
        '<path d="M408 130 C402 96 378 82 342 84" stroke="#15110E" stroke-width="15" fill="none" stroke-linecap="round"/><path d="M408 130 C402 96 378 82 342 84" stroke="#D8CDBB" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M356 84 L318 87" stroke="#0A0807" stroke-width="19" stroke-linecap="round"/><path d="M352 81 L322 83" stroke="#4A4037" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M388 92 L400 46" stroke="#8F8373" stroke-width="5" stroke-linecap="round"/><ellipse cx="402" cy="36" rx="25" ry="15" transform="rotate(-14 402 36)" fill="#211B17" stroke="#8F8373" stroke-width="3"/><ellipse cx="398" cy="34" rx="15" ry="8" transform="rotate(-14 398 34)" fill="#8CB6D8" opacity=".55"/>' +
        '<path d="M404 128 q24 -14 42 6 v54 q-22 14 -42 -4 Z" fill="url(#' + k + 'N)" stroke="#0A0807" stroke-width="2.5"/><ellipse cx="446" cy="161" rx="13" ry="29" fill="#EFE7DA"/><ellipse id="' + k + 'Faro" cx="448" cy="161" rx="9.5" ry="24" fill="#6A5D51"/><circle id="' + k + 'Brillo" cx="452" cy="161" r="74" fill="url(#' + k + 'F)" opacity="0"/>' +
        '<radialGradient id="' + k + 'F"><stop offset="0" stop-color="#FFFBEA"/><stop offset=".3" stop-color="#FFE58A" stop-opacity=".7"/><stop offset="1" stop-color="#F5C542" stop-opacity="0"/></radialGradient>' +
        JINETE.replace(/@/g, k) + '<g id="' + k + 'Humo"></g></svg>';
    }
    /* El domiciliario montado: morral, chaqueta y casco cerrado. */
    var JINETE = '<g id="@Jin" style="display:none">' +
      '<g transform="rotate(13 166 96)"><rect x="104" y="28" width="104" height="122" rx="16" fill="#D9432F" stroke="#7E2417" stroke-width="3"/><rect x="104" y="28" width="104" height="32" rx="15" fill="#B93321"/><rect x="122" y="82" width="54" height="10" rx="5" fill="#F3ECE2" opacity=".92"/><rect x="122" y="101" width="36" height="10" rx="5" fill="#F3ECE2" opacity=".6"/></g>' +
      '<path d="M224 190 C206 150 212 86 246 58 C284 44 306 78 300 116 C294 152 284 180 268 196 Z" fill="#4A5BB0" stroke="#2C3870" stroke-width="3"/><path d="M252 60 C236 92 232 146 244 186" stroke="#7E8EDB" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M236 194 C270 184 310 190 322 214 C328 236 312 266 300 304" fill="none" stroke="#14161D" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/><path d="M236 194 C270 184 310 190 322 214 C328 236 312 266 300 304" fill="none" stroke="#343848" stroke-width="35" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M288 322 h38" stroke="#0A0807" stroke-width="23" stroke-linecap="round"/><path d="M286 331 h44" stroke="#EFE7DA" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M264 88 C280 124 306 128 332 92" fill="none" stroke="#2C3870" stroke-width="33" stroke-linecap="round" stroke-linejoin="round"/><path d="M264 88 C280 124 306 128 332 92" fill="none" stroke="#5768C2" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/><circle cx="337" cy="87" r="15" fill="#1B1612" stroke="#4A4037" stroke-width="2"/>' +
      '<path d="M256 58 q16 10 34 2 l4 -18 h-40 Z" fill="#D8A47C"/>' +
      '<path d="M240 18 C234 -34 276 -58 316 -44 C344 -34 352 -4 346 22 L342 46 C318 60 276 60 254 48 C244 42 241 32 240 18 Z" fill="#F6EFE3" stroke="#6E6355" stroke-width="3"/><path d="M246 -10 C262 -42 296 -52 326 -36" stroke="#F0BE3C" stroke-width="11" fill="none" stroke-linecap="round"/>' +
      '<path d="M296 -14 C322 -20 346 -10 349 14 L345 26 C326 32 300 28 290 12 Z" fill="#15110E" stroke="#6E6355" stroke-width="3"/><path d="M304 -5 C318 -9 332 -5 339 5" stroke="#8CB6D8" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/></g>';

    /** q: gira (grados de las ruedas) · faro (0 a 1) · humo (0 a 1) · salta (px) · monta (0 o 1) · pata (0 o 1) */
    function pintaMoto(k, l, q) {
      $(k + 'RA').setAttribute('transform', 'rotate(' + (q.gira % 360).toFixed(1) + ')'); $(k + 'RD').setAttribute('transform', 'rotate(' + (q.gira % 360).toFixed(1) + ')');
      $(k + 'Cuerpo').setAttribute('transform', 'translate(0 ' + (q.salta || 0).toFixed(2) + ')');
      $(k + 'Haz').setAttribute('opacity', (0.9 * q.faro).toFixed(3)); $(k + 'Brillo').setAttribute('opacity', q.faro.toFixed(3));
      $(k + 'Faro').setAttribute('fill', q.faro > 0.4 ? '#FFFBEA' : '#6A5D51');
      $(k + 'Pata').style.display = q.pata ? '' : 'none';
      var j = $(k + 'Jin'); j.style.display = q.monta > 0 ? '' : 'none';
      if (q.monta > 0) j.setAttribute('transform', 'translate(0 ' + (-70 * (1 - q.monta) + (q.salta || 0) * 1.2).toFixed(2) + ')');
      var h = '', i, u;
      if (q.humo > 0) for (i = 0; i < 9; i++) {
        u = (l * 0.62 + i / 9) % 1;
        h += '<circle cx="' + (352 + 34 * Math.sin(i * 2.1 + l * 1.3) * u + 30 * u).toFixed(1) + '" cy="' + (214 - 250 * u).toFixed(1) + '" r="' + (18 + 66 * u).toFixed(1) + '" fill="url(#' + k + 'U)" opacity="' + (q.humo * Math.min(1, u * 6) * Math.pow(1 - u, 1.2)).toFixed(3) + '"/>';
      }
      $(k + 'Humo').innerHTML = h;
    }

    /* —— un día del calendario, suelto —— */
    function dia(id, n, letrero) {
      return '<div class="dia" id="' + id + '"><b>' + n + '</b></div>' + (letrero ? '<div class="diaL" id="' + id + 'L">' + letrero + '</div>' : '');
    }
    function pintaDia(id, x, y, q) {
      var e = pon(id, x, y, q); e.style.background = q.oro ? ORO : 'linear-gradient(160deg,#fff,#E9E0D4)'; e.style.color = q.oro ? '#2b1c02' : '#4c443c';
      var L = $(id + 'L'); if (L) pon(L, x, y + 74 * (q.s == null ? 1 : Math.max(0.6, q.s)), { o: q.letrero == null ? Math.min(1, q.s == null ? 1 : q.s) : q.letrero });
    }

    var ESC = {};

    /* ————————————————————————— 1 · Se varó la moto, y se desvara ————————————————————————— */
    var CASAS = [[-10, 150, 92], [96, 214, 74], [184, 126, 104], [300, 252, 82], [396, 172, 96], [504, 226, 70], [588, 138, 112]];
    ESC.moto = {
      html: '<svg class="lejos" width="720" height="330" viewBox="0 0 720 330">' + CASAS.map(function (c, i) {
        var v = '', f, k; for (f = 0; f < Math.floor((c[1] - 30) / 34); f++) for (k = 0; k < Math.floor((c[2] - 16) / 24); k++) if (K.azar(i * 31 + f * 7 + k * 3) > 0.52) v += '<rect x="' + (c[0] + 14 + k * 24) + '" y="' + (330 - c[1] + 18 + f * 34) + '" width="11" height="15" rx="2" fill="#F5C542" opacity="' + (0.16 + 0.3 * K.azar(i + f * 5 + k)).toFixed(2) + '"/>';
        return '<rect x="' + c[0] + '" y="' + (330 - c[1]) + '" width="' + c[2] + '" height="' + c[1] + '" fill="#1B1511"/><path d="M' + c[0] + ' ' + (331 - c[1]) + ' h' + c[2] + '" stroke="#4A3A26" stroke-width="2.5"/>' + v;
      }).join('') + '</svg><div class="piso" id="vPiso"></div><svg class="via" width="720" height="70" viewBox="0 0 720 70"><path d="M0 9 H720" stroke="#6B5A40" stroke-width="3"/><path d="M10 40 H720" stroke="#D9A21F" stroke-width="6" stroke-dasharray="70 50" opacity=".75"/></svg>' +
        moto('vM') + '<svg id="vTri" width="120" height="112" viewBox="-60 -66 120 112" style="overflow:visible"><ellipse cx="0" cy="44" rx="58" ry="7" fill="#000" opacity=".5"/><path d="M0 -54 L52 38 H-52 Z" fill="#E59A2B" stroke="#FFD68A" stroke-width="9" stroke-linejoin="round"/><path d="M0 -20 V8" stroke="#2b1c02" stroke-width="12" stroke-linecap="round"/><circle cx="0" cy="25" r="7" fill="#2b1c02"/></svg>' + K.gente('vP', K.GENTE.domicilio) +
        [0, 1, 2, 3, 4, 5].map(function (i) { return dia('vD' + i, 10 + i, i === 0 ? 'Hoy' : i === 5 ? 'Tu pago' : ''); }).join('') +
        '<div class="pildora oro" id="vNom" style="font-size:47px;padding:17px 40px 22px;box-shadow:0 24px 54px rgba(0,0,0,.6),0 0 60px rgba(245,197,66,.35)">Crédito desvare</div>',
      pinta: function (l) {
        /* La tos del motor al empezar: tres sacudidas, cada una más corta. */
        var tos = golpe(l, 0, 0.3) * 1 + golpe(l, 0.42, 0.26) * 0.7 + golpe(l, 0.82, 0.22) * 0.4, tiembla = Math.sin(l * 70) * 5 * tos;
        var corre = sua(p(l, 2.0, 2.7)), prende = p(l, 8.0, 8.35), arranca = p(l, 9.35, 10.9), sale = arranca * arranca;
        var xM = mez(mez(360, 262, corre), 1240, sale), yM = mez(526, 556, corre), s = mez(1.1, 0.84, corre);
        pon('vPiso', 330, 735, { o: 1 });
        pon('vTri', mez(66, 52, corre), mez(698, 708, corre), { s: mez(0.94, 0.76, corre) * (1 - p(l, 7.0, 7.3)), r: 1.5 * Math.sin(l * 3) });
        pon('vM', xM, yM + tiembla, { s: s, r: -5 * golpe(l, 9.35, 0.55) });
        pintaMoto('vM', l, { gira: 1100 * sale + 60 * p(l, 9.2, 9.5), faro: Math.max(0.55 * tos, prende > 0 ? Math.min(1, prende * 1.2) * (entre(l, 8.08, 8.16) ? 0.3 : 1) : 0),
          humo: 1 - p(l, 7.1, 7.9), salta: tiembla * 0.6 + (prende > 0 ? Math.sin(l * 52) * 1.5 : 0), monta: fre(p(l, 7.08, 7.48)), pata: l < 7.08 });
        /* Él llega y mira la moto; cuando prende, ya va montado. */
        var ll = fre(p(l, 2.15, 3.15)), sube = p(l, 6.62, 7.08), e = $('vP');
        pon(e, mez(mez(880, 606, ll), 430, sua(sube)), mez(586, 560, sube) - 40 * Math.sin(Math.PI * sube), { s: mez(1.12, 0.86, sube), o: 1 - p(sube, 0.72, 1) });
        K.camina(e, l, entre(l, 2.15, 3.05) || entre(l, 6.62, 7.02) ? 1 : 0);
        /* Los días: hoy es diez, y el pago es el quince. */
        for (var i = 0; i < 6; i++) pintaDia('vD' + i, 96 + i * 106, 128, { s: brinco(l, 4.25 + i * 0.08, 0.36) * (1 - p(l, 6.45, 6.62)) * (i === 5 ? 1.1 + 0.05 * Math.sin(l * 6) : i === 0 ? 1 : 0.9), oro: i === 5, o: i > 0 && i < 5 ? 0.72 : 1 });
        pon('vNom', 372, mez(188, 150, p(l, 10.2, 10.9)) + 5 * Math.sin(l * 2.1), { s: brinco(l, 8.15) * (1 + 0.06 * golpe(l, 11.2, 0.45)), r: -2 });
      }
    };

    /* ————————————————————————— 2 · ¿Y cuándo se paga? El día que te pagan ————————————————————————— */
    var BUSCA = [[0.25, 8], [0.6, 22], [0.95, 3], [1.3, 27]];
    ESC.quincena = {
      html: '<div class="gloria" id="uGloria" style="width:1000px;height:1000px"></div><div class="piso" id="uPiso"></div><div class="tarjeta mes mes30" id="uMes"><h4>Tu mes</h4><div class="d">' +
        new Array(31).join('.').split('').map(function (z, i) { return '<span id="uD' + (i + 1) + '">' + (i + 1) + '</span>'; }).join('') + '</div></div>' +
        '<div class="pildora oro" id="uTe" style="font-size:38px;padding:13px 32px 17px;box-shadow:0 20px 44px rgba(0,0,0,.55)">Te pagan</div>' +
        '<div class="pildora" id="uPa" style="font-size:38px;padding:13px 32px 17px;background:#1B1612;box-shadow:0 0 0 3px #F5C542,0 20px 44px rgba(0,0,0,.55)">Pagas</div>' +
        '<div class="pildora oro" id="uQ" style="font-size:36px;padding:14px 30px 18px;box-shadow:0 20px 44px rgba(0,0,0,.55)">Quincena: 15 y 30</div>' +
        '<div class="pildora oro" id="uM" style="font-size:36px;padding:14px 30px 18px;box-shadow:0 20px 44px rgba(0,0,0,.55)">Cada mes: el 30</div>',
      pinta: function (l) {
        var e = fre(p(l, 0, 0.6)), flota = 5 * Math.sin(l * 1.5);
        pon('uPiso', 330, 770, {});
        pon('uGloria', 392, 300, { o: 0.34 * p(l, 1.8, 2.3), s: 1 });
        pon('uMes', mez(1010, 402, e), 267 + flota, { ry: mez(-60, -6, e), rx: 2, r: 1.2, s: 1.1 });
        /* Primero busca el día, saltando; lo encuentra en el quince. Luego se prenden el quince y el
           treinta; y para el que cobra una vez al mes, solo el treinta. */
        var toca = 0; BUSCA.forEach(function (b, i) { if (l >= b[0] && l < (BUSCA[i + 1] ? BUSCA[i + 1][0] : 1.8)) toca = b[1]; });
        for (var d = 1; d <= 30; d++) {
          var q = $('uD' + d), oro = d === 15 ? entre(l, 1.8, 8.0) : d === 30 ? l >= 5.75 : false, a = d === 15 ? (l < 5.6 ? 1.8 : 5.6) : (l < 9.55 ? 5.75 : 9.55);
          if (entre(l, 8.0, 9.55) && d === 30) oro = false;
          q.style.background = oro ? ORO : d === toca ? '#CDBFA9' : '#E6DDD2'; q.style.color = oro ? '#2b1c02' : '#7b7067';
          q.style.boxShadow = oro ? '0 8px 20px rgba(201,143,22,.45)' : '';
          q.style.transform = 'scale(' + ((oro ? 1.14 + 0.3 * golpe(l, a, 0.45) + (d === 15 ? 0.2 * golpe(l, 2.45, 0.4) : 0) : 1) + (d === toca ? 0.12 : 0)).toFixed(3) + ')';
          q.style.position = 'relative'; q.style.zIndex = oro ? 3 : 1;
        }
        pon('uTe', 380, 606 + flota * 0.6, { s: brinco(l, 1.95) * (1 - p(l, 4.0, 4.2)), r: -2 });
        pon('uPa', 592, 606 + flota * 0.6, { s: brinco(l, 2.45) * (1 - p(l, 4.0, 4.2)), r: 2 });
        pon('uQ', 474, 616 + flota * 0.6, { s: brinco(l, 5.7) * (1 - p(l, 7.75, 7.95)), r: -2 });
        pon('uM', 474, 616 + flota * 0.6, { s: brinco(l, 9.6), r: 2 });
      }
    };

    /* ————————————————————————— 3 · Nos dices qué día te pagan; la fecha y el costo, antes de aceptar ————————————————————————— */
    /* La pregunta, las opciones y el porqué son los del registro (app/cuenta.js, dia_pago): lo compara
       pruebas/los-videos-dicen-lo-que-la-pagina.test.js. */
    var CUANDO = ['Quincenal (15 y 30)', 'Mensual, fin de mes', 'Semanal', 'Diario', 'Otro', 'No es fijo'], PORQUE = 'Para que la fecha de tu cuota caiga después de que te paguen, y no antes.';
    ESC.fecha = {
      html: '<div class="piso" id="hPiso"></div>' + K.tel('hTel', '<span class="sup">Tu cuenta</span><h4>Qué día te pagan</h4>' + CUANDO.map(function (c, i) {
        return '<div class="fila" id="hF' + i + '" ><s><span class="c" id="hC' + i + '">' + K.CHECK + '</span></s>' + c + '</div>'; }).join('') + '<p>' + PORQUE + '</p>') +
        '<div class="tarjeta propuesta" id="hProp"><h4>Tu propuesta</h4>' +
        '<div class="renglon" id="hR1">El día de pago<span class="dia chico"><b>15</b></span></div><div class="renglon" id="hR2">El costo, en pesos<em style="width:120px"></em></div><div class="renglon" id="hR3">Lo que sube tu cupo<em style="width:86px"></em></div>' +
        '<div class="botones"><span class="no" id="hNo">No me sirve</span><span id="hSi" style="background:linear-gradient(180deg,#E8343B,#C4151C);color:#fff">La acepto</span></div></div>',
      pinta: function (l) {
        var e = fre(p(l, 0, 0.6)), va = sua(p(l, 3.75, 4.4)), a = 1.35, v = brinco(l, a, 0.34), f = $('hF0'), g = p(l, a, a + 0.2);
        pon('hPiso', 360, 760, {});
        pon('hTel', mez(mez(-260, 262, e), 96, va), 418 + 5 * Math.sin(l * 1.5), { ry: mez(mez(46, 15, e), 34, va), rx: 3, r: -2.5, s: mez(1, 0.8, va), o: 1 - 0.62 * va });
        CUANDO.forEach(function (c, i) { $('hC' + i).style.transform = 'scale(' + (i ? 0 : v).toFixed(3) + ')'; });
        f.style.background = 'rgba(245,197,66,' + (0.06 + 0.12 * g).toFixed(3) + ')'; f.style.boxShadow = 'inset 0 0 0 ' + (1 + 2 * g).toFixed(2) + 'px rgba(245,197,66,' + (0.12 + 0.6 * g).toFixed(3) + ')';
        f.style.transform = 'scale(' + (1 + 0.05 * golpe(l, a, 0.5)).toFixed(4) + ')';
        var c = fre(p(l, 3.9, 4.6));
        pon('hProp', mez(1010, 352, c), 392 + 4 * Math.sin(l * 1.6), { ry: mez(-70, -5, c), r: mez(8, 1, c), o: p(l, 3.9, 4.0) });
        [2, 3].forEach(function (i) { var em = $('hR' + i).querySelector('em'); em.style.transform = 'scaleX(' + fre(p(l, 4.4 + i * 0.2, 4.8 + i * 0.2)).toFixed(3) + ')'; em.style.transformOrigin = '100% 50%'; });
        $('hR1').querySelector('.dia').style.transform = 'scale(' + (brinco(l, 4.5) * (1 + 0.14 * golpe(l, 4.95, 0.4))).toFixed(3) + ')';
        /* Se alumbra lo que se está diciendo: primero la fecha, después el costo. */
        [['hR1', luz(l, 4.3, 5.35, 0.2)], ['hR2', luz(l, 5.35, 6.9, 0.2)]].forEach(function (z) {
          var r = $(z[0]); r.style.background = 'rgba(245,197,66,' + (0.34 * z[1]).toFixed(3) + ')'; r.style.boxShadow = '0 0 0 ' + (8 * z[1]).toFixed(1) + 'px rgba(245,197,66,' + (0.34 * z[1]).toFixed(3) + ')'; r.style.borderRadius = z[1] > 0 ? '10px' : '';
        });
        var si = golpe(l, 7.0, 0.5);
        $('hSi').style.transform = 'scale(' + (1 - 0.07 * si).toFixed(3) + ')'; $('hSi').style.filter = 'brightness(' + (1 + 0.4 * si).toFixed(3) + ')';
      }
    };

    /* ————————————————————————— 4 · El puente entre un pago y otro: se cruza, no se vive en él ————————————————————————— */
    var TABLAS = 9, PISO = 478;
    ESC.puente = {
      html: '<div class="gloria" id="bGloria" style="width:900px;height:900px"></div><div class="ventana">' +
        '<div class="risco" id="bRI"></div><div class="risco" id="bRD"></div><div class="poste" id="bPI"></div><div class="poste" id="bPD"></div>' + dia('bDI', 15, 'Un pago') + dia('bDD', 30, 'El otro') +
        new Array(TABLAS + 1).join('.').split('').map(function (z, i) { return '<div class="tabla" id="bT' + i + '"></div>'; }).join('') + moto('bM') + '</div>',
      pinta: function (l) {
        var e = fre(p(l, 0, 0.55));
        pon('bGloria', 360, 430, { o: 0.22 + 0.2 * p(l, 0.6, 1.2) });
        pon('bRI', mez(-80, 72, e), PISO + 170, {}); pon('bRD', mez(800, 648, e), PISO + 170, {});
        pon('bPI', mez(-80, 98, e), PISO - 100, {}); pon('bPD', mez(800, 622, e), PISO - 100, {});
        pintaDia('bDI', mez(-80, 98, e), PISO - 222, { oro: true, s: 1.12, r: -2 }); pintaDia('bDD', mez(800, 622, e), PISO - 222, { oro: true, s: 1.12 * (1 + 0.14 * golpe(l, 3.45, 0.45)), r: 2 });
        /* Las tablas se ponen una por una; cuando ya cruzó, se recogen: el puente no es para quedarse. */
        for (var i = 0; i < TABLAS; i++) {
          var a = 0.35 + i * 0.075, b = 3.75 + i * 0.09, v = brinco(l, a, 0.34), c = p(l, b, b + 0.55), x = 360 + (i - (TABLAS - 1) / 2) * 50;
          pon('bT' + i, x, PISO + 9 - 60 * (1 - Math.min(1, v)) + 420 * c * c, { s: Math.min(1.08, v), r: (i % 2 ? 1 : -1) * 80 * c, o: 1 - p(c, 0.7, 1) });
        }
        /* Cruza de lado a lado mientras se dice «entre un pago y otro». */
        var u = p(l, 0.85, 3.75), x2 = mez(-190, 930, u), hunde = 5 * Math.sin(Math.PI * p(x2, 150, 570));
        pon('bM', x2, PISO - 402 * 0.5 + 210 * 0.5 + hunde, { s: 0.5, r: 1.2 * Math.sin(l * 9) * (entre(x2, 130, 590) ? 1 : 0.2) });
        pintaMoto('bM', l, { gira: u * 1120 / (84 * 0.5) * 57.3, faro: 1, humo: 0, salta: Math.sin(l * 40) * 1.6, monta: 1, pata: 0 });
      }
    };

    /* ————————————————————————— 5 · Si no llegas, escríbenos antes ————————————————————————— */
    ESC.avisa = {
      html: '<div class="piso" id="wPiso"></div>' + [12, 13, 14, 15].map(function (n, i) { return dia('wD' + i, n, i === 3 ? 'Tu fecha' : i === 1 ? 'Hoy' : ''); }).join('') +
        '<div class="burbuja suya" id="wTu">No alcanzo a pagar</div><div class="burbuja" id="wNos">Busquemos una salida</div>',
      pinta: function (l) {
        pon('wPiso', 330, 770, {});
        for (var i = 0; i < 4; i++) pintaDia('wD' + i, 150 + i * 140, 112, { s: brinco(l, 0.1 + i * 0.08, 0.36) * (i === 3 ? 1.24 : 1.08), oro: i === 3, o: i === 3 || i === 1 ? 1 : 0.62 });
        /* El mensaje sale del trece: dos días antes. */
        pon('wTu', 416, 292 + 4 * Math.sin(l * 1.9), { s: brinco(l, 1.45), r: 1.5 });
        pon('wNos', 470, 440 + 4 * Math.sin(l * 1.7 + 1), { s: brinco(l, 2.6), r: -1.5 });
      }
    };

    /* t · x · y (los pies) · tamaño · brazo izq. · brazo der. · mira x · mira y · nivel · cejas */
    var poses = [
      [6.3, 940, 780, 1.1, -8, 0, -3.5, -1, .42, 0], [6.95, 596, 790, 1.12, -34, 0, -3.5, -1, .42, -3], [9.4, 596, 790, 1.12, -34, 0, -3.5, -1, .42, -3], [9.9, 596, 790, 1.12, 0, -60, -1, -1.5, .42, -3], [10.3, 596, 790, 1.12, 0, -128, 3.5, -1.5, .42, -3],
      [10.6, 596, 790, 1.12, 0, -128, 3.5, -1.5, .42, -3], [11.2, 372, 782, 1.72, 0, -128, 0, 0, .42, -2], [12.5, 372, 782, 1.72, 0, 0, 0, 0, .42, 0],
      [13.3, 138, 792, 1.1, 0, -128, 2.8, -3.4, .42, 0], [14.3, 138, 792, 1.1, 0, -128, 2.8, -3.4, .42, 0], [14.7, 138, 792, 1.1, 0, -128, 2.8, -2.6, .42, -4], [18.2, 138, 792, 1.1, 0, -46, 2.8, -2.6, .42, -1], [18.6, 138, 792, 1.1, 0, -128, 2.8, -2.6, .42, -4],
      [21.9, 138, 792, 1.1, 0, -46, 2.8, -2.6, .42, -1], [22.4, 138, 792, 1.1, 0, -128, 2.8, -2.6, .42, -4], [23.9, 138, 792, 1.1, 0, -128, 2.8, -2.6, .42, -3],
      [24.7, 584, 790, 1.12, -34, 0, -3.5, -1, .42, 0], [27.7, 584, 790, 1.12, -34, 0, -3.5, -1, .42, 0], [28.4, 624, 800, .78, -30, 0, -3.5, -1.5, .42, 0], [30.9, 624, 800, .78, -30, 0, -3.5, -1.5, .42, 0], [31.4, 624, 800, .78, 0, -128, -2, -1, .42, -4], [32.3, 624, 800, .78, 0, -128, -2, -1, .42, -4],
      [33.0, 360, 804, .96, 0, -128, 0, -3.6, .42, -4], [35.9, 360, 804, .96, 0, -128, 0, -3.6, .42, -4], [36.3, 360, 802, 1.3, 0, 0, 0, 0, .42, 2], [37.7, 360, 802, 1.3, 0, 0, 0, 0, .42, 2],
      [38.4, 168, 792, 1.26, 0, 0, 2.8, -2.6, .42, 0], [40.1, 168, 792, 1.26, 0, 0, 2.8, -2.6, .42, 3], [40.6, 168, 792, 1.26, 0, -58, 2.8, -2.6, .42, -3], [41.9, 168, 792, 1.26, 0, -58, 2, -1, .42, -3],
      [42.7, 584, 790, 1.1, 0, 0, -1.5, -2, .42, 0], [46.4, 584, 790, 1.1, 0, 0, 0, 0, .9, 0], [49.2, 584, 790, 1.1, 0, -128, 0, 0, .9, -3]
    ];
    var saltos = [[6.35, 0.55, 110], [8.05, 0.4, 40], [10.65, 0.5, 60], [12.6, 0.6, 70], [14.45, 0.4, 44], [18.35, 0.4, 40], [22.15, 0.4, 40], [24, 0.6, 70], [27.8, 0.5, 40], [31.2, 0.4, 34], [32.4, 0.55, 60], [37.8, 0.6, 60], [40.2, 0.4, 36], [42, 0.6, 60], [45.8, 0.42, 40], [46.3, 0.42, 40]];

    return { estilo: ESTILO, escenas: ESC, poses: poses, saltos: saltos,
      /* Sale a escena cuando se nombra el crédito, no antes. */
      gara: function (t) { return t >= 6.3; } };
  }

  /* ================================================================ LO QUE SE OYE
     Los mismos segundos de arriba. El motor de la moto es ruido y golpes calculados, como lo demás. */
  function oir(P, K) {
    var R = K.R, ritmo = K.ritmo, V = K.VUELTA, i;
    /** Un motor chiquito: «golpes» son las explosiones por segundo a lo largo del ruido (x va de 0 a 1). */
    function motor(t, dura, vol, golpes, fuerza) {
      var fase = 0, r = K.dado(Math.round(t * 1000) + 41), grave = K.filtro('bajo'), aire = K.filtro('banda');
      K.suma(P.efectos, t, dura, vol, 0, function (n, s) {
        var x = s / dura, hz = golpes(x), u; fase += hz / K.HZ; u = fase % 1;
        return (grave(1.7 * Math.sin(6.2832 * u * 2) * Math.exp(-u * 5), 420 + 6 * hz, 0.8) + 0.4 * aire(r() * 2 - 1, 700 + 9 * hz, 1.2) * Math.exp(-u * 4)) * fuerza(x);
      });
    }
    var seApaga = function (x) { return Math.min(1, x * 14) * Math.pow(1 - x, 1.5); };
    K.pregunta(P, [[0, 'Sim', 4, [71, 74, 78, 0, 74]], [2.4, 'Sol', 4, [67, 71, 74, 0, 71]], [4.8, 'La', 3, [69, 73, 76]]]);
    motor(0.02, 0.36, 0.5, function (x) { return 34 - 16 * x; }, seApaga); motor(0.42, 0.32, 0.38, function (x) { return 28 - 14 * x; }, seApaga); motor(0.82, 0.28, 0.24, function (x) { return 22 - 12 * x; }, seApaga);
    for (i = 0; i < 5; i++) R.tic(P, 2.25 + i * 0.19, 0.5, 620);
    for (i = 0; i < 6; i++) R.tic(P, 4.27 + i * 0.08, 0.5, 1700 + 90 * i); R.din(P, 4.72, 0.5, 81);
    /* Llega Gara, la moto prende y se va. */
    ritmo(P, 6.6, [['Re', 4], ['La', 4], ['Sim', 2]]);
    R.soplo(P, 6.6, 0.8); R.pop(P, 6.9, 0.9, 0.8); R.pop(P, 7.1, 0.6); R.pop(P, 8.17, 0.9, 1.1); R.din(P, 8.2, 0.7, 86);
    motor(8.0, 1.4, 0.34, function (x) { return 20 + 26 * Math.exp(-x * 5); }, function (x) { return Math.min(1, x * 12) * (1 - 0.35 * x); });
    motor(9.35, 1.7, 0.42, function (x) { return 26 + 62 * Math.pow(x, 0.7); }, function (x) { return Math.min(1, x * 9) * Math.pow(1 - x, 0.9); });
    R.soplo(P, 10.3, 0.7, 0.9); R.din(P, 11.2, 0.5, 90);
    /* El mes. */
    ritmo(P, 12.6, V.concat([['La', 3]]), { otra: true });
    R.soplo(P, 12.6, 0.8); [12.85, 13.2, 13.55, 13.9].forEach(function (t, n) { R.tic(P, t, 0.7, 1500 + 160 * n); });
    R.din(P, 14.4, 0.8, 86); R.pop(P, 14.57, 0.7); R.pop(P, 15.07, 0.7, 1.2);
    R.chulo(P, 18.2, 2, 0.8); R.chulo(P, 18.35, 4, 0.8); R.pop(P, 18.32, 0.6); R.din(P, 22.15, 0.8, 86); R.pop(P, 22.22, 0.6, 1.1);
    /* La fecha y el costo. */
    ritmo(P, 24, [['Re', 4], ['La', 4], ['Sim', 4], ['Sol', 2]], null, 4);
    R.soplo(P, 24, 0.8); R.clic(P, 25.37, 0.8); R.din(P, 25.45, 0.5, 86); R.soplo(P, 28.0, 0.8); R.chulo(P, 28.52, 1, 0.7); R.chulo(P, 29.4, 3, 0.7); R.clic(P, 31.1); R.din(P, 31.3, 0.6, 90);
    /* El puente: una tabla por nota; pasa la moto; las tablas se recogen al revés. */
    ritmo(P, 32.4, [['Re', 4], ['La', 4], ['La', 1]], { calla: true });
    R.soplo(P, 32.4, 0.7); [62, 66, 69, 74, 78, 81, 86, 90, 93].forEach(function (m, n) { K.marimba(P, 32.77 + n * 0.075, m, 0.7); });
    motor(33.3, 2.9, 0.3, function () { return 44; }, function (x) { return Math.sin(Math.PI * Math.min(1, x * 1.02)); });
    R.din(P, 35.85, 0.6, 86); for (i = 0; i < 9; i++) R.tic(P, 36.17 + i * 0.09, 0.6, 2300 - 190 * i);
    /* Escríbenos antes. */
    K.pregunta(P, [[37.8, 'Sol', 4, [71, 74, 79, 0, 78, 0, 74]], [40.2, 'La', 3, [73, 76, 81, 0, 85]]]);
    R.soplo(P, 37.8, 0.7); for (i = 0; i < 4; i++) R.tic(P, 37.95 + i * 0.08, 0.5, 1500 + 120 * i); R.pop(P, 39.27, 0.8, 0.9); R.pop(P, 40.42, 0.8, 1.2); R.din(P, 40.5, 0.6, 86);
    /* La moneda, como en los otros dos. */
    R.soplo(P, 42, 0.8); K.final(P, 42, 49.2); R.brillo(P, 43, 0.8); R.brillo(P, 44.6, 0.9); R.pop(P, 45.95, 1); R.brillo(P, 46.8, 1.2);
  }

  return { ver: ver, oir: oir };
});
