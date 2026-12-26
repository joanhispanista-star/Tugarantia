/* ============================================================================
 * QUIÉN CORRE LA PISTA: carro, moto, bici, bus y a pie — 26-dic-2026
 *
 * Son los cinco de «Escoge tu personaje» (app/misiones.js, PERSONAJES). Todos
 * son la misma persona —overol azul y casco blanco con la franja amarilla— en
 * lo que haya escogido, y todos llevan el nombre atrás, que es lo que más se ve
 * mientras corre: el carro en el alerón, la moto y la bici en su cajón, el bus
 * en el letrero y a pie en la espalda. El casco no es adorno: así nadie tiene
 * que escoger una cara ni un color de piel para verse aquí.
 *
 * NINGUNO VA MÁS RÁPIDO QUE OTRO. Lo que avanza en la Pista es pagar; escoger
 * la moto no puede llevar a nadie más lejos que ir a pie.
 *
 * Todos miran hacia +x, con el suelo en y = 0. Cada uno devuelve:
 *   piezas   las mallas, por nombre (la primera, «cuerpo»)
 *   poner    dónde va cada pieza en este cuadro: poner(pon, m, e), con `pon` =
 *            función(nombre, matriz) y `e` = { giro de las ruedas, dir (−1 a 1),
 *            paso (fase de las piernas), anda (0 quieto, 1 corriendo) }
 *   fuego    de dónde sale la llama, o null si no lleva motor
 *   coleo, inclina, tope   cuánto se cruza y cuánto se acuesta en la curva
 *   alto     hasta dónde llega: ahí encima va el nombre
 *   isla     su tamaño en la isla, vista desde arriba: los flacos van más grandes
 * ==========================================================================*/
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();
(function (raiz) {
  'use strict';
  var VERSION = '2026-12-26';
  if (!raiz.Motor3D || !raiz.Mundos3D) return;   // no llegó lo que necesita: la puerta lo nota y queda el dibujo
  var G = raiz.Motor3D, W = raiz.Mundos3D, M4 = G.M4, Obra = G.Obra, lin = G.lin, por = G.por;
  var AMARILLO = W.AMARILLO, OSCURO = por(AMARILLO, 0.74), NEGRO = por(W.NEGRO, 1.5), LLANTA = por(W.NEGRO, 1.2), GRIS = lin('#6F7C89'), BLANCO = lin('#FBF7F4'), OVEROL = lin('#1D5BE3'), OVEROL2 = lin('#174AB8'), FAROLA = lin('#FFF6D6'), ELIXIR = W.ELIXIR;

  /* ---------- lo que se repite ---------- */
  function casco(o, x, y, r) {
    o.bola(x, y, 0, r, BLANCO).caja(x, y + r * 0.72, 0, r * 1.6, r * 0.33, r * 0.42, AMARILLO, { tapa: [0.7, 1] }).caja(x + r * 0.8, y - r * 0.3, 0, r * 0.5, r * 0.6, r * 1.3, NEGRO, { tapa: [0.86, 0.88] });
  }
  /* el letrero con el nombre, mirando hacia atrás, sobre una pared en x */
  function letrero(o, nombre, x, y, ancho, t) {
    if (!nombre) return; t = Math.min(t, ancho / (nombre.length * 6 - 1));
    o.guarda(); o.mueve(x, y - 3.5 * t, 0).gira(-1.5708); W.letras(o, nombre, 0, 0, 0.004, t, NEGRO, 0, true); o.suelta();
  }
  function rueda(r, w, n) { var o = new Obra(260); o.rueda(0, 0, 0, r, w, n || 14, LLANTA, AMARILLO); return o.datos(); }
  /* la de la bici: aro con rayos, para que se vea girar y se vea a través */
  function aro(r, w) {
    var o = new Obra(300), n = 18, i, p = function (g, q, z) { return [Math.cos(g) * q, Math.sin(g) * q, z]; };
    for (i = 0; i < n; i++) {
      var a = i / n * 6.28319, b = (i + 1) / n * 6.28319, c = i % 2 ? LLANTA : por(LLANTA, 1.7);
      o.cuad(p(a, r, w), p(a, r, -w), p(b, r, -w), p(b, r, w), c);
      [1, -1].forEach(function (s) { o.cuad(p(a, r, s * w), p(b, r, s * w), p(b, r * 0.86, s * w), p(a, r * 0.86, s * w), c).cuad(p(a, r * 0.87, s * w * 0.8), p(b, r * 0.87, s * w * 0.8), p(b, r * 0.8, s * w * 0.8), p(a, r * 0.8, s * w * 0.8), AMARILLO); });
    }
    for (i = 0; i < 8; i++) { a = i / 8 * 6.28319; o.cuad(p(a - 0.16, 0.05, 0.02), p(a + 0.16, 0.05, 0.02), p(a + 0.012, r * 0.82, 0), p(a - 0.012, r * 0.82, 0), por(BLANCO, 0.8)); }
    return o.rueda(0, 0, 0, 0.07, 0.12, 6, GRIS, GRIS).datos();
  }
  /* piezas de alto 1 para los brazos y las piernas: M4.hueso las estira */
  function tramo(r0, r1, col) { var o = new Obra(60); o.tubo(0, 0, 0, r0, r1, 1, 6, col).bola(0, 1, 0, r1 * 1.02, col, { gruesa: true, k: [1, 0.35, 1] }); return o.datos(); }
  function zapato() { var o = new Obra(40); o.caja(0.06, -0.06, 0, 0.32, 0.13, 0.15, BLANCO, { tapa: [0.72, 0.8], corre: -0.04, fondo: true }).caja(0.06, -0.09, 0, 0.34, 0.04, 0.17, NEGRO, { fondo: true }); return o.datos(); }
  /* dónde dobla: dados la cadera y el pie, la rodilla (hacia adelante si s = 1;
     el codo, hacia atrás, es lo mismo con s = −1) */
  function dobla(a, b, l1, l2, s) {
    var x = b[0] - a[0], y = b[1] - a[1], d = Math.min(Math.sqrt(x * x + y * y), (l1 + l2) * 0.999) || 0.001, k = Math.sqrt(x * x + y * y) || 0.001; x /= k; y /= k;
    var u = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - u * u)) * s;
    return [a[0] + x * u - y * h, a[1] + y * u + x * h, (a[2] + b[2]) / 2];
  }
  function giraY(p, a, ladeo) { return M4.pieza(p, a, 1, ladeo || 0); }

  /* ---------- EL CARRO: el del boceto que vio Joan el 25-dic ---------- */
  function carro(nombre, letra) {
    var a = AMARILLO, n = NEGRO, g = GRIS, o = new Obra(1100);
    /* piso, trompa en punta, pontones, silla, motor y alerones */
    o.caja(0, 0.2, 0, 2.5, 0.16, 1.0, n, { fondo: true });
    o.guarda(); o.mueve(0, 0.3, 0); o.recorte([[0.25, 0], [1.62, 0], [1.62, 0.12], [0.55, 0.42], [0.25, 0.42]], -0.36, 0.36, a, a); o.suelta();
    o.caja(1.0, 0.32, 0, 0.9, 0.24, 0.16, n, { tapa: [0.4, 0.8] });
    [-1, 1].forEach(function (s) {
      o.caja(-0.2, 0.26, s * 0.62, 1.35, 0.4, 0.42, a, { tapa: [0.8, 0.72] }).caja(-0.2, 0.3, s * 0.835, 0.9, 0.16, 0.03, n).caja(0.42, 0.34, s * 0.62, 0.12, 0.2, 0.3, n);
      o.caja(-1.24, 0.5, s * 0.58, 0.16, 0.62, 0.06, n).caja(-1.28, 0.95, s * 0.86, 0.5, 0.34, 0.05, OSCURO).caja(1.52, 0.2, s * 0.86, 0.42, 0.26, 0.05, OSCURO);
      o.caja(1.6, 0.42, s * 0.24, 0.06, 0.09, 0.16, FAROLA, { brillo: 1 });
    });
    o.caja(1.55, 0.2, 0, 0.4, 0.07, 1.72, a).caja(-1.28, 1.08, 0, 0.5, 0.08, 1.72, a).caja(-1.42, 1.14, 0, 0.08, 0.12, 1.72, OSCURO);
    /* atrás: el motor con su aro de elixir y dos escapes */
    o.guarda(); o.mueve(-1.2, 0.56, 0).ladea(1.5708).tubo(0, 0, 0, 0.24, 0.2, 0.16, 12, n, { arriba: ELIXIR, brilloArriba: 1 }); [-1, 1].forEach(function (s) { o.tubo(0.1, 0, s * 0.4, 0.09, 0.11, 0.3, 8, g, { arriba: W.NEGRO }); }); o.suelta();
    o.caja(-0.86, 0.34, 0, 0.62, 0.42, 0.74, g, { tapa: [0.8, 0.8] }).caja(-0.52, 0.36, 0, 0.2, 0.78, 0.62, n, { tapa: [1, 0.72], corre: -0.12 });
    o.guarda(); o.mueve(0.24, 0.72, 0).ladea(-0.55).tubo(0, 0, 0, 0.2, 0.2, 0.05, 10, n, { fondo: true }).suelta();
    o.tubo(-0.24, 0.42, 0, 0.27, 0.2, 0.56, 8, OVEROL).caja(0, 0.66, 0.22, 0.5, 0.13, 0.13, OVEROL).caja(0, 0.66, -0.22, 0.5, 0.13, 0.13, OVEROL);
    casco(o, -0.2, 1.2, 0.31);
    if (nombre) {
      o.caja(-1.56, 0.98, 0, 0.05, 0.42, 1.74, a); letrero(o, nombre, -1.592, 1.19, 1.5, 0.047);
      o.guarda(); o.mueve(1.0, 0.585, 0).ladea(-0.27).gira(1.5708).cabecea(-1.5708); W.placa(o, letra, 0.05, n, W.BLANCO); o.suelta();
    }
    var ejes = [[0.98, 0.36, 0.74], [0.98, 0.36, -0.74], [-0.86, 0.43, 0.78], [-0.86, 0.43, -0.78]];
    return {
      piezas: { cuerpo: o.datos(), adelante: rueda(0.36, 0.34), atras: rueda(0.43, 0.42) }, fuego: [-1.34, 0.56, 0], coleo: 1, inclina: 0.22, tope: 0.1, alto: 1.52, isla: 1.32,
      poner: function (pon, m, e) { pon('cuerpo', m); ejes.forEach(function (x, i) { pon(i < 2 ? 'adelante' : 'atras', M4.por(m, giraY(x, i < 2 ? e.dir * -0.32 - e.der * 0.6 : 0, e.giro))); }); }
    };
  }

  /* ---------- LA MOTO: con su cajón amarillo atrás ---------- */
  function moto(nombre) {
    var o = new Obra(1300), a = AMARILLO, n = NEGRO, g = GRIS;
    /* chasis, motor con aletas y la horquilla */
    o.palo([0.56, 1.02, 0], [0.02, 0.5, 0], 0.07, 0.07, 6, n).palo([-0.05, 0.5, 0], [-0.62, 0.92, 0], 0.05, 0.05, 6, n).caja(0.02, 0.3, 0, 0.56, 0.4, 0.34, g, { tapa: [0.86, 0.9], fondo: true });
    for (var i = 0; i < 4; i++) o.caja(0.12, 0.42 + i * 0.075, 0, 0.36, 0.035, 0.42, por(g, 0.55));
    [-1, 1].forEach(function (s) {
      o.palo([0.56, 1.1, s * 0.13], [0.86, 0.42, s * 0.13], 0.045, 0.05, 6, por(BLANCO, 0.82)).palo([-0.08, 0.44, s * 0.15], [-0.78, 0.42, s * 0.15], 0.045, 0.04, 5, n).palo([-0.7, 0.92, s * 0.15], [-0.74, 0.46, s * 0.15], 0.04, 0.04, 5, a);
      /* quien maneja: las piernas, dobladas sobre los estribos */
      o.palo([-0.32, 1.0, s * 0.13], [0.14, 0.86, s * 0.27], 0.14, 0.12, 7, OVEROL).palo([0.14, 0.88, s * 0.27], [-0.1, 0.4, s * 0.25], 0.12, 0.09, 7, OVEROL2).caja(-0.04, 0.3, s * 0.25, 0.32, 0.13, 0.14, BLANCO, { tapa: [0.7, 0.8], corre: -0.05, fondo: true });
      o.palo([-0.04, 1.47, s * 0.2], [0.2, 1.24, s * 0.35], 0.1, 0.09, 6, OVEROL2).palo([0.2, 1.25, s * 0.35], [0.5, 1.2, s * 0.34], 0.09, 0.07, 6, OVEROL).bola(0.52, 1.2, s * 0.34, 0.085, BLANCO, { gruesa: true });
      o.palo([0.5, 1.2, s * 0.12], [0.46, 1.32, s * 0.4], 0.02, 0.02, 4, n).caja(0.45, 1.32, s * 0.42, 0.03, 0.12, 0.16, por(BLANCO, 0.7));
    });
    o.palo([0.54, 1.16, -0.42], [0.54, 1.16, 0.42], 0.035, 0.035, 6, n);
    /* tanque, silla y la cola */
    o.recorte([[-0.12, 0.84], [0.42, 0.8], [0.56, 0.98], [0.4, 1.14], [-0.02, 1.08]], -0.18, 0.18, a, OSCURO).caja(-0.42, 0.88, 0, 0.72, 0.12, 0.32, n, { tapa: [0.94, 0.8] });
    o.recorte([[-1.02, 0.94], [-0.3, 0.8], [-0.3, 0.92], [-1.06, 1.04]], -0.13, 0.13, a, OSCURO);
    /* la farola y el guardabarros de adelante */
    o.caja(0.7, 0.98, 0, 0.18, 0.26, 0.3, a, { tapa: [0.7, 0.8] }).caja(0.795, 1.01, 0, 0.03, 0.16, 0.2, FAROLA, { brillo: 1 });
    for (i = 0; i < 4; i++) { var u = 0.55 + i * 0.42, w = u + 0.42, r = 0.5; o.cuad([0.86 + Math.cos(u) * r, 0.42 + Math.sin(u) * r, 0.12], [0.86 + Math.cos(u) * r, 0.42 + Math.sin(u) * r, -0.12], [0.86 + Math.cos(w) * r, 0.42 + Math.sin(w) * r, -0.12], [0.86 + Math.cos(w) * r, 0.42 + Math.sin(w) * r, 0.12], i % 2 ? a : OSCURO); }
    /* el escape, con el aro de elixir */
    o.palo([0.1, 0.32, 0.22], [-0.5, 0.34, 0.27], 0.05, 0.06, 6, g).palo([-0.5, 0.34, 0.27], [-1.02, 0.48, 0.3], 0.085, 0.1, 8, por(BLANCO, 0.7), { arriba: ELIXIR, brilloArriba: 1 });
    /* el cajón: el letrero de esta */
    o.caja(-0.98, 1.08, 0, 0.6, 0.62, 0.92, a, { tapa: [0.96, 0.96] }).caja(-0.98, 1.52, 0, 0.62, 0.05, 0.93, n).caja(-1.262, 1.16, 0, 0.012, 0.3, 0.8, por(BLANCO, 0.96));
    letrero(o, nombre, -1.274, 1.31, 0.74, 0.036);
    /* quien maneja, echado hacia adelante */
    o.palo([-0.36, 0.96, 0], [0.0, 1.52, 0], 0.21, 0.2, 8, OVEROL); casco(o, 0.12, 1.78, 0.27);
    return {
      piezas: { cuerpo: o.datos(), rueda: rueda(0.42, 0.2) }, fuego: [-1.06, 0.49, 0.3], coleo: 0.4, inclina: 1.0, tope: 0.5, alto: 2.1, isla: 1.62,
      poner: function (pon, m, e) { pon('cuerpo', m); pon('rueda', M4.por(m, giraY([0.86, 0.42, 0], e.dir * -0.22 - e.der * 0.3, e.giro))); pon('rueda', M4.por(m, giraY([-0.78, 0.42, 0], 0, e.giro))); }
    };
  }

  /* ---------- LA BICI: pedalea de verdad ---------- */
  function bici(nombre) {
    var o = new Obra(900), a = AMARILLO, n = NEGRO, t = 0.038, C = [0, 0.42, 0], CAD = [-0.24, 1.08], L1 = 0.47, L2 = 0.5;
    o.palo([0.44, 1.02, 0], [0.5, 0.78, 0], 0.05, 0.05, 6, a).palo([-0.2, 0.92, 0], [0.45, 0.98, 0], t, t, 6, a).palo([0.49, 0.82, 0], C, 0.045, 0.045, 6, a).palo(C, [-0.26, 1.04, 0], t, t, 6, a);
    [-1, 1].forEach(function (s) {
      o.palo([0, 0.42, s * 0.05], [-0.64, 0.46, s * 0.07], 0.024, 0.024, 5, a).palo([-0.2, 0.9, s * 0.04], [-0.64, 0.46, s * 0.07], 0.024, 0.024, 5, a).palo([0.5, 0.8, s * 0.06], [0.66, 0.46, s * 0.06], 0.03, 0.026, 5, a);
      o.palo([0.0, 1.55, s * 0.2], [0.2, 1.32, s * 0.33], 0.09, 0.08, 6, OVEROL2).palo([0.2, 1.33, s * 0.33], [0.5, 1.18, s * 0.28], 0.08, 0.065, 6, OVEROL).bola(0.52, 1.17, s * 0.28, 0.08, BLANCO, { gruesa: true });
      o.palo([-0.64, 0.48, s * 0.09], [-0.7, 0.94, s * 0.2], 0.018, 0.018, 4, n);
    });
    o.palo([0.43, 1.02, 0], [0.46, 1.14, 0], 0.03, 0.03, 5, n).palo([0.48, 1.14, -0.36], [0.48, 1.14, 0.36], 0.03, 0.03, 6, n).caja(0.55, 1.02, 0, 0.07, 0.1, 0.12, FAROLA, { brillo: 1 }).caja(-0.27, 1.03, 0, 0.34, 0.07, 0.18, n, { tapa: [0.9, 0.7] });
    /* el cajón, más chico que el de la moto */
    o.caja(-0.76, 0.94, 0, 0.5, 0.42, 0.82, a, { tapa: [1.06, 1.06] }).caja(-1.026, 0.99, 0, 0.012, 0.28, 0.72, por(BLANCO, 0.96)); letrero(o, nombre, -1.04, 1.13, 0.66, 0.034);
    o.palo([-0.28, 1.04, 0], [0.04, 1.6, 0], 0.2, 0.2, 8, OVEROL); casco(o, 0.14, 1.87, 0.27);
    var pl = new Obra(120); pl.tubo(0, 0, 0, 0.001, 0.001, 0.001, 3, n).rueda(0, 0, 0, 0.12, 0.05, 12, a, OSCURO);
    [-1, 1].forEach(function (s) { pl.palo([0, 0, s * 0.07], [s * 0.17, 0, s * 0.09], 0.02, 0.02, 4, por(BLANCO, 0.7)).caja(s * 0.17, -0.02, s * 0.15, 0.13, 0.035, 0.12, n, { fondo: true }); });
    return {
      piezas: { cuerpo: o.datos(), rueda: aro(0.46, 0.035), plato: pl.datos(), muslo: tramo(0.13, 0.1, OVEROL), canilla: tramo(0.1, 0.07, OVEROL2), zapato: zapato() }, fuego: null, coleo: 0.3, inclina: 0.95, tope: 0.45, alto: 2.2, isla: 1.62,
      poner: function (pon, m, e) {
        var f = -e.paso * 0.8 - 0.5; pon('cuerpo', m); pon('rueda', M4.por(m, giraY([0.66, 0.46, 0], e.dir * -0.2 - e.der * 0.3, e.giro))); pon('rueda', M4.por(m, giraY([-0.64, 0.46, 0], 0, e.giro))); pon('plato', M4.por(m, giraY(C, 0, f)));
        [-1, 1].forEach(function (s) {
          var pie = [C[0] + Math.cos(f) * 0.17 * s, C[1] + Math.sin(f) * 0.17 * s + 0.08, s * 0.16], cad = [CAD[0], CAD[1], s * 0.11], r = dobla(cad, pie, L1, L2, 1); r[2] = s * 0.16;
          pon('muslo', M4.por(m, M4.hueso(cad, r))); pon('canilla', M4.por(m, M4.hueso(r, pie))); pon('zapato', M4.por(m, giraY(pie, 0, -0.1)));
        });
      }
    };
  }

  /* ---------- EL BUS: chiquito y con el techo cargado, como los de pueblo ---------- */
  function bus(nombre) {
    var o = new Obra(1300), a = AMARILLO, n = NEGRO, vid = lin('#22384C'), azul = OVEROL, i, j;
    o.caja(0, 0.24, 0, 2.9, 0.12, 1.2, n, { fondo: true }).caja(-0.08, 0.34, 0, 2.86, 0.5, 1.46, a).caja(-0.08, 0.5, 0, 2.88, 0.1, 1.475, azul).caja(-0.08, 0.62, 0, 2.88, 0.045, 1.475, BLANCO);
    /* las ventanas, con sus parales, y la trompa */
    o.caja(-0.08, 0.84, 0, 2.8, 0.4, 1.4, vid, { brillo: 0.05 }); for (i = 0; i < 6; i++) for (j = -1; j <= 1; j += 2) o.caja(-1.46 + i * 0.552, 0.84, j * 0.7, 0.09, 0.4, 0.06, a);
    o.caja(-0.08, 1.24, 0, 2.9, 0.12, 1.48, a, { tapa: [0.97, 0.94] }).caja(1.5, 0.34, 0, 0.36, 0.42, 1.24, a, { tapa: [0.7, 0.94], corre: -0.05 }).caja(1.69, 0.42, 0, 0.02, 0.2, 0.7, n);
    [-1, 1].forEach(function (s) {
      o.caja(1.68, 0.44, s * 0.5, 0.05, 0.16, 0.18, FAROLA, { brillo: 1 }).caja(-1.525, 0.42, s * 0.6, 0.03, 0.14, 0.14, lin('#8FD8FF'), { brillo: 0.9 });
      /* la baranda del techo */
      o.palo([-1.4, 1.52, s * 0.66], [1.1, 1.52, s * 0.66], 0.022, 0.022, 4, BLANCO); for (i = 0; i < 5; i++) o.palo([-1.4 + i * 0.625, 1.34, s * 0.66], [-1.4 + i * 0.625, 1.52, s * 0.66], 0.02, 0.02, 4, BLANCO);
    });
    o.palo([-1.4, 1.52, -0.66], [-1.4, 1.52, 0.66], 0.022, 0.022, 4, BLANCO).palo([1.1, 1.52, -0.66], [1.1, 1.52, 0.66], 0.022, 0.022, 4, BLANCO);
    /* la carga: bultos, un racimo de plátano, una maleta y una canasta */
    o.bola(-1.0, 1.5, 0.3, 0.26, lin('#D9C39A'), { k: [1.25, 0.72, 0.9], ruido: 0.12 }).bola(-0.98, 1.48, -0.32, 0.24, lin('#C9AE7C'), { k: [1.2, 0.76, 1], ruido: 0.12 }).caja(-0.32, 1.36, 0.26, 0.56, 0.26, 0.4, azul).caja(-0.32, 1.46, 0.26, 0.58, 0.05, 0.42, BLANCO).caja(0.5, 1.36, 0.08, 0.6, 0.26, 0.7, lin('#B98B5E'), { tapa: [1.08, 1.08] });
    for (i = 0; i < 5; i++) o.palo([-0.5 + i * 0.1, 1.38, -0.44], [-0.38 + i * 0.07, 1.62, -0.24], 0.055, 0.03, 5, lin(i % 2 ? '#5E9A3A' : '#7DB54A')); for (i = 0; i < 5; i++) o.bola(0.32 + (i % 3) * 0.19, 1.64, -0.1 + (i % 2) * 0.32, 0.11, W.FIESTA[(i * 2) % 5], { gruesa: true });
    /* quien maneja se asoma por el panorámico */
    casco(o, 1.24, 1.04, 0.22); o.tubo(1.2, 0.72, 0, 0.2, 0.16, 0.2, 7, azul);
    /* atrás: el letrero con el nombre, la escalerita y el escape */
    o.caja(-1.52, 0.86, 0, 0.03, 0.36, 1.3, por(BLANCO, 0.96)).caja(-1.515, 0.82, 0, 0.025, 0.44, 1.38, n); letrero(o, nombre, -1.54, 1.04, 1.18, 0.044);
    o.guarda(); o.mueve(-1.5, 0.34, 0.36).ladea(1.5708).tubo(0, 0, 0, 0.09, 0.1, 0.14, 9, GRIS, { arriba: ELIXIR, brilloArriba: 1 }).suelta();
    var ejes = [[1.02, 0.36, 0.62], [1.02, 0.36, -0.62], [-0.98, 0.36, 0.62], [-0.98, 0.36, -0.62]];
    return {
      piezas: { cuerpo: o.datos(), rueda: rueda(0.36, 0.3) }, fuego: [-1.66, 0.34, 0.36], coleo: 0.75, inclina: -0.2, tope: 0.09, alto: 1.78, isla: 1.32,
      poner: function (pon, m, e) { pon('cuerpo', m); ejes.forEach(function (x, i) { pon('rueda', M4.por(m, giraY(x, i < 2 ? e.dir * -0.3 - e.der * 0.5 : 0, e.giro))); }); }
    };
  }

  /* ---------- A PIE: corre con las piernas y los brazos ---------- */
  function pie(nombre, letra) {
    var o = new Obra(500), Y = 0.92, L1 = 0.44, L2 = 0.46, A1 = 0.3, A2 = 0.29;
    /* el cuerpo va aparte de la cadera, parado en (0, 0): se inclina al correr */
    o.tubo(0, -0.06, 0, 0.19, 0.17, 0.14, 8, OVEROL2).tubo(0, 0.06, 0, 0.17, 0.25, 0.42, 8, OVEROL).tubo(0, 0.48, 0, 0.25, 0.1, 0.1, 8, OVEROL).caja(0, 0.02, 0, 0.36, 0.06, 0.38, AMARILLO); casco(o, 0.03, 0.82, 0.3);
    /* el dorsal: la inicial grande y el nombre debajo */
    if (nombre) {
      o.caja(-0.235, 0.05, 0, 0.02, 0.46, 0.48, por(BLANCO, 0.97)); o.guarda(); o.mueve(-0.249, 0.345, 0).gira(-1.5708); W.placa(o, letra, 0.0305, NEGRO, AMARILLO); o.suelta(); letrero(o, nombre, -0.249, 0.122, 0.42, 0.018);
    }
    return {
      piezas: { cuerpo: o.datos(), muslo: tramo(0.13, 0.1, OVEROL), canilla: tramo(0.1, 0.075, OVEROL2), brazo: tramo(0.085, 0.07, OVEROL2), antebrazo: tramo(0.07, 0.055, OVEROL), zapato: zapato(), mano: (function () { var h = new Obra(24); h.bola(0, 0, 0, 0.085, BLANCO, { gruesa: true }); return h.datos(); })() },
      fuego: null, coleo: 0.25, inclina: 0.7, tope: 0.3, alto: 2.05, isla: 1.75,
      poner: function (pon, m, e) {
        var an = e.anda, f = e.paso, sube = Math.abs(Math.sin(f)) * 0.09 * an - 0.03 * an + Math.sin(e.T * 2.2) * 0.008 * (1 - an), cad = [0, Y + sube, 0], mc = M4.por(m, M4.pieza(cad, Math.sin(f) * 0.14 * an, 1, -0.2 * an)), local = M4.pieza(cad, Math.sin(f) * 0.14 * an, 1, -0.2 * an);
        pon('cuerpo', mc);
        [-1, 1].forEach(function (s) {
          /* el pie va hacia atrás pisando y vuelve adelante por el aire */
          var q = f + (s > 0 ? 0 : 3.14159), x = Math.cos(q) * 0.46 * an - 0.02 * an, y = 0.09 + Math.max(0, -Math.sin(q)) * 0.42 * an + Math.max(0, -Math.cos(q)) * 0.1 * an, c = [0, cad[1] - 0.02, s * 0.11], p = [x, y, s * (0.12 + 0.02 * (1 - an))], r = dobla(c, p, L1, L2, 1); r[2] = s * 0.12;
          pon('muslo', M4.por(m, M4.hueso(c, r))); pon('canilla', M4.por(m, M4.hueso(r, p))); pon('zapato', M4.por(m, giraY(p, 0, -0.75 * an * Math.max(0, -Math.sin(q)))));
          /* los brazos, al contrario de las piernas */
          var h = M4.lleva(local, [0, 0.44, s * 0.27]), b = Math.cos(q + 3.14159) * an, mano = [h[0] + 0.12 * an + b * 0.3 + 0.03, h[1] - 0.52 + 0.26 * an + Math.max(0, b) * 0.2, s * (0.33 - 0.05 * an)], cd = dobla([h[0], h[1], h[2]], mano, A1, A2, -1); cd[2] = s * 0.35;
          pon('brazo', M4.por(m, M4.hueso([h[0], h[1], h[2]], cd))); pon('antebrazo', M4.por(m, M4.hueso(cd, mano))); pon('mano', M4.por(m, giraY(mano, 0)));
        });
      }
    };
  }

  var HACE = { carro: carro, moto: moto, bici: bici, bus: bus, pie: pie };
  /* sin escoger (o con uno que este archivo no conozca) sale el carro */
  function hacer(cual, nombre) {
    var c = HACE[cual] ? cual : 'carro', n = W.limpio(nombre), v = HACE[c](n, n.charAt(0)); v.cual = c; return v;
  }
  raiz.Personajes3D = { VERSION: VERSION, hacer: hacer, CUALES: Object.keys(HACE), dobla: dobla };
})(typeof window !== 'undefined' ? window : globalThis);
