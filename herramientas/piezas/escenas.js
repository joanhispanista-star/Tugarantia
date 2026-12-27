/* ============================================================================
 * LAS PIEZAS DE LAS FOTOS DEL SITIO — 26 de diciembre de 2026
 *
 * Qué hay en cada foto, de qué está hecho, con qué lámparas se alumbra y desde dónde se
 * mira. Lo hornea hornear.js. Aquí está también la cuenta de la cámara, que dice dónde cae
 * en la foto un punto de la escena: con ella se acuesta el pedazo de página sobre el vidrio
 * del celular y se ponen las cifras sobre su columna.
 * ==========================================================================*/
'use strict';

/* ————— girar una pieza (en grados: primero z, luego x, luego y) ————— */
const rad = g => g * Math.PI / 180;
const gira = (x = 0, y = 0, z = 0) => {
  const h = [rad(x) / 2, rad(y) / 2, rad(z) / 2], s = h.map(Math.sin), c = h.map(Math.cos);
  const por = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return por([0, s[1], 0, c[1]], por([s[0], 0, 0, c[0]], [0, 0, s[2], c[2]]));
};

/* ————— de qué están hechas: el color al rebotar la luz, y qué tan pulidas (a) ————— */
const METAL = {
  hierro: { col: [.10, .10, .115], a: [.22, .36] },
  aluminio: { col: [.46, .475, .51], a: [.14, .34] },
  bronce: { col: [.80, .33, .12], a: [.09, .18] },
  plata: { col: [.985, .985, .985], a: [.05, .12] },
  oro: { col: [1, .60, .17], a: [.05, .12] },
  platino: { col: [.56, .69, .83], a: [.022, .04] },
  diamante: { col: [1, 1, 1], t: 2, a: [0, 0], f0: 1.9, traga: [.42, .10, .02] },
  oroG: { col: [1, .62, .19], a: [.075, .075] },
};

/* ————— el estudio —————
   Cada lámpara es un panel que mira hacia un punto. Un metal no «tiene» color: devuelve lo que
   hay alrededor, así que lo que importa es dónde cae cada panel en su reflejo. sinPiso: esa
   lámpara alumbra las piezas pero no se refleja en el piso, que tiene que seguir negro. */
const panel = (c, hacia, ancho, alto, e, b = .8) => {
  const d = hacia.map((x, i) => x - c[i]), l = Math.hypot(...d), n = d.map(x => x / l);
  const arriba = Math.abs(n[1]) > .95 ? [0, 0, 1] : [0, 1, 0];
  let u = cruz(arriba, n);
  const lu = Math.hypot(...u);
  u = u.map(x => x / lu);
  const v = cruz(n, u);
  return { c, u: u.map(x => x * ancho / 2), v: v.map(x => x * alto / 2), e, b };
};
const TIBIA = k => [1 * k, .90 * k, .76 * k], FRIA = k => [.80 * k, .90 * k, 1 * k], ORO = k => [1 * k, .74 * k, .42 * k];

/* En una pieza: t = forma (0 caja redondeada, 1 lámina de esquinas redondas, 2 la G, 3 caja
   biselada), c = centro, s = media medida, r = redondeo de la arista, rc = de la esquina,
   m = material, q = giro, tx = lo que lleva dibujado adelante (1 pantalla, 2 grabado, 3 papel). */
const ESCENAS = {
  /* Los siete niveles, cada uno de su metal: el alto sube parejo y el último es de cristal. */
  escalera() {
    const nombres = ['hierro', 'aluminio', 'bronce', 'plata', 'oro', 'platino', 'diamante'], paso = 1.12, ult = .75 + 6 * .6;
    const piezas = nombres.map((n, i) => {
      const h = .75 + i * .60, ultimo = i === 6;
      return { t: ultimo ? 3 : 0, c: [i * paso, h / 2 + .004, 0], s: [.5, h / 2, .62], r: ultimo ? .13 : .03, m: i };
    });
    piezas.push({ t: 2, c: [6 * paso, ult + .80, .0], s: [.76, .76, .19], r: .05, m: 7, q: gira(0, -6, 0) });
    return {
      piezas, materiales: [...nombres.map(n => METAL[n]), METAL.oroG], luces: [
        panel([-3, 13, 7], [3, 0, 0], 12, 6, TIBIA(9)),                                          // de arriba
        panel([11.5, 4.7, 20], [3.5, 2.8, 0], 15, 6, TIBIA(7.4), 1),                             // de frente: lo que devuelven las caras (más arriba que abajo)
        panel([-14, 5, 5], [2, 2, 0], 6, 9, FRIA(4.2), .9),                                      // los costados
        { ...panel([6, 4.6, -11], [3, 3, 0], 17, 6.5, TIBIA(4.6), .95), sinPiso: true },         // atrás: las huellas y los filos
        { ...panel([9.1, 4.2, -4.5], [6.7, 3.4, 0], 2.6, 8.6, FRIA(2.7), 1), sinPiso: true },    // detrás del diamante: lo enciende
      ],
      ojo: [-3.6, 4.7, 17.5], mira: [3.3, 2.62, 0], campo: 23, abre: .02, foco: [4.5, 2.2, .6],
      piso: [.0025, .0022, .002, .07], rebotes: 12, tope: 8, exposicion: 1.5, orilla: [.05, .05, .0, .13],
    };
  },

  /* El celular: marco de oro, vidrio negro y la pantalla encendida. */
  celular({ pantalla = 'pantalla', ancho = 300, alto = 604, giro = gira(-3.2, -17, 0) } = {}) {
    const sx = .705, mg = .034, a = sx - mg, b = a * alto / ancho, sy = b + mg;
    const fr = [sx + .028, sy + .028, .082];
    const rcp = a * 36 / (ancho / 2);                    // la misma curva que la de la página
    const cy = fr[1] * Math.cos(3.2 * Math.PI / 180) + .012;
    const marco = { t: 1, c: [0, cy, 0], s: fr, r: .034, rc: rcp + mg + .028, m: 0, q: giro };
    const vidrio = { t: 1, c: [0, cy, 0], s: [sx, sy, .0905], r: .012, rc: rcp + mg, m: 1, q: giro, tx: 1, mg };
    return {
      piezas: [marco, vidrio], materiales: [
        { col: [1, .64, .22], a: [.10, .16] },
        { col: [.004, .004, .005], t: 1, a: [.02, .02], f0: .045, w: 1.15 },
      ], luces: [
        { ...panel([-6.5, 4.2, 5.5], [0, 1.6, 0], 3.2, 8, TIBIA(15), 1), sinPiso: true },        // a la izquierda: el filo de oro
        { ...panel([6, 3.6, -1.6], [0, 1.5, 0], 4, 8, TIBIA(17), 1), sinPiso: true },            // atrás a la derecha: el canto
        { ...panel([0, 8, 2.5], [0, 1.5, 0], 6, 4, TIBIA(11), 1), sinPiso: true },               // arriba
        { ...panel([-1.5, 3, -7], [0, 1.6, 0], 7, 5, ORO(.10), 1), sinPiso: true },
      ],
      pantalla, ojo: [0, 1.95, 15.5], mira: [0, 1.43, 0], campo: 14.6, abre: 0,
      piso: [.0025, .0022, .002, .09], rebotes: 8, tope: 6, exposicion: 1.25, orilla: [.08, .08, 0, .06],
      hueco: { pieza: vidrio, a, b, ancho, alto },
    };
  },
  /* El mismo, con la app ya instalada. */
  instalada() { return ESCENAS.celular({ pantalla: 'inicio' }); },
  /* El mismo, encendido y sin letras: encima van las de verdad, que se tocan. */
  vacia() { return ESCENAS.celular({ pantalla: 'vacia' }); },

  /* La cédula de oro, adelante y nítida; el arrume de papeles, atrás, a oscuras y borroso. */
  cedula() {
    let k = 11, y = .006;
    const az = () => (k = (k * 16807) % 2147483647) / 2147483647, de = (a, b) => a + (b - a) * az();
    const piezas = [{ t: 1, c: [.52, .94, 2.3], s: [1.36, .857, .036], r: .02, rc: .115, m: 0, q: gira(-9, 13, -3.4), tx: 2, mg: 3.4 }];
    for (let i = 0; i < 22; i++) {
      const g = de(.018, .07);
      piezas.push({ t: 1, c: [-.62 + de(-.07, .07), y + g, -1.1 + de(-.08, .08)], s: [1.06, 1.38, g], r: .006, rc: .02, m: 1, q: gira(-90, 24 + de(-7, 7), 0), tx: 3 });
      y += 2 * g + .004;
    }
    return {
      piezas, materiales: [
        { col: [1, .66, .23], a: [.10, .10], w: .40, k: .30 },          // oro: w = lo mate de lo grabado, k = cuánto se oscurece
        { col: [.74, .71, .66], t: 1, a: [.6, .6], f0: .035 },
      ], luces: [
        panel([5.2, 4.5, 13], [.6, .9, 2.3], 6.5, 4.6, TIBIA(8.5), 1),                           // la que devuelve la cédula: más clara arriba
        { ...panel([-6, 6.5, 4.5], [-.6, 1, -1], 3.4, 4, TIBIA(11), 1), sinPiso: true },         // los papeles, de lado
        { ...panel([3, 8, -5], [0, 1.4, 0], 6, 3, TIBIA(6), 1), sinPiso: true },                 // atrás y arriba: los filos
      ],
      grabado: 'relieve', papel: 'hoja', ojo: [0, 3.5, 15.3], mira: [0, 1.06, 0], campo: 15.4, abre: .13, foco: [.62, .93, 2.35],
      piso: [.0025, .0022, .002, .09], rebotes: 6, tope: 6, exposicion: 1.3, orilla: [.06, .06, 0, .08],
    };
  },

  /* Cinco créditos: abajo lo que se pide (oro mate), arriba lo que ese crédito suma (oro
     pulido). Los altos salen de columnas.json, que es lo que calcula el motor, y arrancan de
     cero: aquí nadie dibuja una cifra a ojo. */
  columnas(filas = require('./columnas.json')) {
    const paso = 1.42, alto = 3.5, tope = filas[filas.length - 1].garantia, m = 2 * paso, piezas = [];
    filas.forEach((f, i) => {
      const a = f.pides / tope * alto, b = f.garantia / tope * alto, x = i * paso;
      piezas.push({ c: [x, a / 2, 0], s: [.44, a / 2 - .006, .44], r: .02, m: 0 },
        { c: [x, (a + b) / 2 + .006, 0], s: [.44, (b - a) / 2 - .008, .44], r: .02, m: 1 });
    });
    return {
      piezas, marcas: filas.map((f, i) => ({ x: i * paso, y: f.garantia / tope * alto })), materiales: [
        { col: [.40, .222, .062], a: [.13, .24] },
        { col: [1, .655, .19], a: [.06, .11] },
      ], luces: [
        panel([m, 12, 7], [m, 0, 0], 13, 6, TIBIA(9)),
        panel([m, 3, 21], [m, 2.6, 0], 22, 7.2, TIBIA(5.2), .9),
        { ...panel([m - 11, 5, 5], [m, 2, 0], 6, 9, TIBIA(4), .9), sinPiso: true },
        { ...panel([m, 4.4, -11], [m, 3, 0], 18, 6, TIBIA(4.6), .95), sinPiso: true },
      ],
      ojo: [m, 2.5, 21], mira: [m, 1.86, 0], campo: 13.6, abre: 0, piso: [.0025, .0022, .002, .08], rebotes: 8, tope: 7,
      exposicion: 1.4, orilla: [.03, .03, 0, .12],
    };
  },
};

/* ————— la cámara: dónde cae en la foto un punto de la escena (la misma cuenta del trazador) ————— */
const resta = (a, b) => a.map((x, i) => x - b[i]), punto = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
function cruz(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
const uno = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
const girar = (v, q) => { const c = cruz(q, [0, 0, 0].map((_, i) => cruz(q, v)[i] + q[3] * v[i])); return v.map((x, i) => x + 2 * c[i]); };
function enLaFoto(E, P, W, H) {
  const w = uno(resta(E.mira, E.ojo)), u = uno(cruz(w, [0, 1, 0])), v = cruz(u, w), d = resta(P, E.ojo), z = punto(d, w), t = Math.tan(E.campo * Math.PI / 360);
  return [punto(d, u) / z / t * H / 2 + W / 2, H / 2 - punto(d, v) / z / t * H / 2];
}
/** Las cuatro esquinas del rectángulo (x de -a a a, y de -b a b) en la cara de adelante de una pieza. */
const esquinas = (E, pieza, a, b, W, H) => [[-a, b], [a, b], [a, -b], [-a, -b]].map(([x, y]) =>
  enLaFoto(E, girar([x, y, pieza.s[2]], pieza.q || [0, 0, 0, 1]).map((q, i) => q + pieza.c[i]), W, H));
/** El matrix3d de CSS que acuesta un rectángulo de ancho × alto en esas cuatro esquinas. */
function matriz(ancho, alto, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const D = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / D, h = (dx1 * dy3 - dx3 * dy1) / D;
  const a = (x1 - x0 + g * x1) / ancho, b = (x3 - x0 + h * x3) / alto, d = (y1 - y0 + g * y1) / ancho, e = (y3 - y0 + h * y3) / alto;
  return [a, d, 0, g / ancho, b, e, 0, h / alto, 0, 0, 1, 0, x0, y0, 0, 1].map(n => +n.toPrecision(7));
}

/* ————— las fotos: qué escena, de qué tamaño, con cuántas muestras y a qué calidad —————
   El celular son dos fotos de la misma escena, juntadas por hornear.js: el marco y el piso de
   la que tiene letras, y el vidrio de la que no. */
const CORTE = [170, 170, 905, 1350];
const FOTOS = {
  celular: { escenas: ['celular', 'vacia'], ancho: 1240, alto: 1520, corte: CORTE, muestras: 900, calidad: .82 },
  'celular-app': { escenas: ['instalada'], ancho: 1240, alto: 1520, corte: CORTE, muestras: 900, calidad: .82 },
  cedula: { escenas: ['cedula'], ancho: 1240, alto: 1102, muestras: 1000, calidad: .80 },
  escalera: { escenas: ['escalera'], ancho: 1240, alto: 1074, muestras: 900, calidad: .80 },
  columnas: { escenas: ['columnas'], ancho: 1300, alto: 760, muestras: 900, calidad: .82 },
};

/** Lo que la portada necesita del celular, en px de CSS: el alto de su caja, lo que mide de lado a
    lado con su marco de oro, y la matriz del vidrio. */
function vidrio(anchoCSS = 550) {
  const F = FOTOS.celular, E = ESCENAS.celular(), { pieza, a, b, ancho, alto } = E.hueco, [x0, y0, w, h] = F.corte, k = anchoCSS / w;
  const oro = E.piezas[0], x = esquinas(E, oro, oro.s[0], oro.s[1], F.ancho, F.alto).concat(esquinas(E, { ...oro, s: [oro.s[0], oro.s[1], -oro.s[2]] }, oro.s[0], oro.s[1], F.ancho, F.alto)).map(p => p[0]);
  return { alto: +(h * k).toFixed(2), marco: Math.round((Math.max(...x) - Math.min(...x)) * k),
    matriz: matriz(ancho, alto, esquinas(E, pieza, a, b, F.ancho, F.alto).map(([x, y]) => [(x - x0) * k, (y - y0) * k])) };
}
/** Por dónde se corta el vidrio en la foto grande: sus cuatro esquinas y la curva de cada una. */
function orilla() {
  const F = FOTOS.celular, E = ESCENAS.celular(), { pieza, a, b } = E.hueco, m = .034, k = esquinas(E, pieza, a, b, F.ancho, F.alto);
  return { borde: esquinas(E, pieza, a + m * .62, b + m * .62, F.ancho, F.alto), curva: (pieza.rc - m * .4) / (2 * a) * (k[1][0] - k[0][0]) * 1.7 };
}
/** Dónde va cada cifra de la gráfica: el centro de su columna y su tapa, en % de la foto. */
function rotulos() {
  const F = FOTOS.columnas, E = ESCENAS.columnas();
  return E.marcas.map(({ x, y }) => { const [px, py] = enLaFoto(E, [x, y, .44], F.ancho, F.alto); return { izquierda: px / F.ancho * 100, arriba: py / F.alto * 100 }; });
}

module.exports = { ESCENAS, FOTOS, vidrio, orilla, rotulos };
