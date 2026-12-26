/* ============================================================================
 * LA MÚSICA Y LOS RUIDITOS DE LOS VIDEOS — 25 de diciembre de 2026
 *
 * Todo el sonido se calcula aquí, nota por nota: no hay una pista bajada de
 * ninguna parte, así que no hay licencia que pagar ni que se venza, y ninguna
 * red social le puede poner un reclamo de derechos al video.
 *
 * QUÉ SUENA. Una cumbia suave, a 100 golpes por minuto (uno cada 0,6 s, que es
 * donde caen los cortes de guiones.js): marimba, guitarra, bajo de raíz-tercera-
 * quinta, el llamador a contratiempo y la guacharaca. Encima, los ruiditos de lo
 * que se ve: el candado que se abre, el trozo que cae, el reloj que llega.
 *
 * CÓMO SE MEZCLA SIN OÍRLO. En este computador no se puede hacer sonar nada, así
 * que el volumen no se ajusta de oído: cada instrumento se calcula aparte, se le
 * mide la sonoridad (la norma de televisión, BS.1770) y se lleva a su medida de
 * MEZCLA. Al final el conjunto queda en −16 LUFS y ningún pico pasa de −1,5 dB:
 * es a lo que igualan WhatsApp, YouTube y TikTok. Si suena bien o no, lo dice
 * alguien oyéndolo.
 * ==========================================================================*/
'use strict';

const fs = require('node:fs');
const HZ = 48000, G = 0.6;                       /* muestras por segundo · un golpe */
const TAU = Math.PI * 2;
const nota = m => 440 * Math.pow(2, (m - 69) / 12);
/** Un azar que siempre da lo mismo: la misma película suena igual cada vez. */
function dado(semilla) { let s = semilla >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/* ————— a qué volumen va cada cosa (LUFS mientras suena) y cuánto eco lleva ————— */
const MEZCLA = {
  marimba: [-21, 0.24], guitarra: [-27, 0.26], bajo: [-22.5, 0], bombo: [-25, 0], llamador: [-30, 0.16],
  guacharaca: [-34, 0.08], chasquido: [-32, 0.3], colchon: [-29.5, 0.3], efectos: [-23, 0.24],
};

function pistas(dura) {
  const n = Math.ceil(dura * HZ), P = {};
  Object.keys(MEZCLA).forEach(k => { P[k] = [new Float32Array(n), new Float32Array(n)]; });
  return P;
}
/** Suma f(i, t) desde el segundo t0; pan va de −1 (izquierda) a 1. */
function suma(pista, t0, dura, vol, pan, f) {
  const a = Math.round(t0 * HZ), n = Math.floor(dura * HZ), L = pista[0], R = pista[1];
  const l = vol * Math.cos((pan + 1) * Math.PI / 4), r = vol * Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n; i++) { const k = a + i; if (k < 0) { f(i, i / HZ); continue; } if (k >= L.length) break; const v = f(i, i / HZ); L[k] += v * l; R[k] += v * r; }
}
/** Un filtro de paso banda / alto / bajo que se puede mover mientras suena. */
function filtro(tipo) {
  let b = 0, c = 0;
  return (x, hz, q) => { const f = 2 * Math.sin(Math.PI * Math.min(hz, HZ / 6.5) / HZ), k = 1 / (q || 0.8); let h = 0;
    for (let v = 0; v < 2; v++) { h = x - b - k * c; c += f * 0.5 * h * 1; b += f * 0.5 * c; }
    return tipo === 'alto' ? h : tipo === 'bajo' ? b : c; };
}

/* ————— los instrumentos ————— */
function marimba(P, t, m, v, pan) {
  const f = nota(m), d = Math.max(0.17, Math.min(0.62, 0.44 * Math.sqrt(440 / f))), r = dado(m * 97 + Math.round(t * 1000)), palo = filtro('bajo');
  suma(P.marimba, t, d * 5, v, pan == null ? (m - 74) / 40 : pan, (i, s) => {
    const sube = Math.min(1, s / 0.0015);
    return sube * (Math.sin(TAU * f * s) * Math.exp(-s / d) + 0.3 * Math.sin(TAU * f * 3.932 * s) * Math.exp(-s / (d * 0.24)) +
      0.085 * Math.sin(TAU * f * 9.24 * s) * Math.exp(-s / (d * 0.08)) + (s < 0.012 ? 0.35 * palo(r() * 2 - 1, 1800) * Math.exp(-s / 0.003) : 0));
  });
}
/** Guitarra de cuerda pulsada (Karplus-Strong): el eco de un ruidito en una cuerda que se apaga. */
function guitarra(P, t, m, v, pan, dura) {
  /* El promedio de dos muestras ya atrasa media: sin descontarla, la cuerda queda destemplada. */
  const n = HZ / nota(m) - 0.5, N = Math.floor(n), fr = n - N, cuerda = new Float32Array(N + 1), r = dado(m * 131 + Math.round(t * 997));
  let suave = 0; for (let i = 0; i <= N; i++) { suave += 0.42 * ((r() * 2 - 1) - suave); cuerda[i] = suave; }
  let j = 0, ant = 0; const largo = dura || 0.9;
  suma(P.guitarra, t, largo, v * 2.4, pan, (i, s) => {
    const y = cuerda[j] * fr + cuerda[(j + 1) % (N + 1)] * (1 - fr);
    cuerda[j] = 0.4965 * (y + ant); ant = y; j = (j + 1) % (N + 1);
    return y * Math.min(1, (largo - s) / 0.08);
  });
}
function bajo(P, t, m, v, dura) {
  const f = nota(m);
  suma(P.bajo, t, dura, v, 0, (i, s) => {
    const e = Math.min(1, s / 0.007) * (0.35 + 0.65 * Math.exp(-s / 0.22)) * Math.min(1, (dura - s) / 0.05);
    const w = Math.sin(TAU * f * s) + 0.42 * Math.sin(TAU * 2 * f * s) * Math.exp(-s / 0.3) + 0.2 * Math.sin(TAU * 3 * f * s) * Math.exp(-s / 0.16) + 0.08 * Math.sin(TAU * 4 * f * s) * Math.exp(-s / 0.1);
    return Math.tanh(1.3 * w) * e;
  });
}
function bombo(P, t, v) {
  let fase = 0;
  suma(P.bombo, t, 0.5, v, 0, (i, s) => { fase += TAU * (50 + 92 * Math.exp(-s / 0.028)) / HZ; return Math.sin(fase) * Math.exp(-s / 0.15) * Math.min(1, s / 0.001) + (s < 0.006 ? 0.18 * (1 - s / 0.006) : 0); });
}
/** El llamador de la cumbia: un tamborcito de mano, siempre a contratiempo. */
function llamador(P, t, v, tono) {
  let fase = 0; const r = dado(Math.round(t * 1000) + 7), b = filtro('banda');
  suma(P.llamador, t, 0.4, v, 0.32, (i, s) => { fase += TAU * (tono || 205) * (1 + 0.3 * Math.exp(-s / 0.011)) / HZ;
    return Math.sin(fase) * Math.exp(-s / 0.085) + 0.5 * b(r() * 2 - 1, 1500, 1.2) * Math.exp(-s / 0.012); });
}
/** Guacharaca: ruido raspado; lo que la hace sonar a raspado son las rayitas. */
function guacharaca(P, t, v, dura) {
  const r = dado(Math.round(t * 1000) + 31), a = filtro('banda'), b = filtro('alto');
  suma(P.guacharaca, t, dura, v, -0.38, (i, s) => { const raya = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(TAU * (150 + 60 * s / dura) * s), 2);
    return b(a(r() * 2 - 1, 5600, 0.9), 2600, 0.8) * raya * Math.sin(Math.PI * Math.pow(s / dura, 0.45)); });
}
function chasquido(P, t, v) {
  const r = dado(Math.round(t * 1000) + 53), a = filtro('banda');
  suma(P.chasquido, t, 0.16, v, 0.1, (i, s) => { const e = Math.exp(-s / 0.022) + 0.5 * (s > 0.011 ? Math.exp(-(s - 0.011) / 0.03) : 0); return a(r() * 2 - 1, 1900, 2.2) * e; });
}
/** El colchón: un acorde largo, con dos sierras apenas desafinadas por nota y pasadas por un filtro. */
function colchon(P, t, notas, v, dura) {
  notas.forEach((m, k) => [-1, 1].forEach(lado => {
    const f = nota(m) * (1 + lado * 0.0021), a = filtro('bajo'); let x = (m * 0.37 + (lado + 1) * 0.21) % 1;
    suma(P.colchon, t, dura + 0.5, v, lado * (0.35 + 0.12 * k), (i, s) => { x += f / HZ; if (x >= 1) x -= 1;
      const e = Math.min(1, s / 0.4) * Math.min(1, Math.max(0, (dura + 0.5 - s) / 0.55));
      return a(2 * x - 1, 620 + 380 * Math.sin(Math.PI * Math.min(1, s / dura)), 0.75) * e; });
  }));
}

/* ————— los ruiditos ————— */
const R = {
  /** algo aparece */
  pop(P, t, v = 1, tono = 1) { let fase = 0; suma(P.efectos, t, 0.16, 0.7 * v, 0.15, (i, s) => { fase += TAU * tono * (320 + 620 * (1 - Math.exp(-s / 0.022))) / HZ; return Math.sin(fase) * Math.exp(-s / 0.034) * Math.min(1, s / 0.002); }); },
  /** cambia la escena: pasa aire de derecha a izquierda */
  soplo(P, t, v = 1, dura = 0.5) {
    const r = dado(Math.round(t * 1000) + 71), a = filtro('banda'), a0 = Math.round((t - dura * 0.45) * HZ), n = Math.floor(dura * HZ);
    for (let i = 0; i < n; i++) { const x = i / n, k = a0 + i, y = a(r() * 2 - 1, 420 + 2300 * Math.sin(Math.PI * Math.pow(x, 0.8)), 1.3) * Math.pow(Math.sin(Math.PI * x), 1.6) * 0.62 * v;
      if (k < 0 || k >= P.efectos[0].length) continue; const pan = 0.7 - 1.4 * x; P.efectos[0][k] += y * Math.cos((pan + 1) * Math.PI / 4); P.efectos[1][k] += y * Math.sin((pan + 1) * Math.PI / 4); }
  },
  /** campanita: quedó bien */
  din(P, t, v = 1, m = 86) { const f = nota(m); suma(P.efectos, t, 2.2, 0.3 * v, 0.2, (i, s) => { let y = 0; [[1, 1, 0.8], [2, 0.5, 0.55], [3.01, 0.26, 0.36], [4.17, 0.16, 0.24], [5.43, 0.09, 0.16]].forEach(q => { y += q[1] * Math.sin(TAU * f * q[0] * s) * Math.exp(-s / q[2]); }); return y * Math.min(1, s / 0.001); }); },
  /** un chulo más: sube un grado cada vez */
  chulo(P, t, i, v = 1) { const m = [74, 76, 78, 81, 86][i % 5]; R.pop(P, t, 0.45 * v, 1.25); R.din(P, t + 0.02, 0.5 * v, m); },
  tic(P, t, v = 1, hz = 2300) { const r = dado(Math.round(t * 1000) + 5), a = filtro('banda'); suma(P.efectos, t, 0.05, 1.1 * v, 0, (i, s) => a(r() * 2 - 1, hz, 5) * Math.exp(-s / 0.007)); },
  /** una gota */
  gota(P, t, v = 1, tono = 1) { let fase = 0; suma(P.efectos, t, 0.14, 0.4 * v, -0.3, (i, s) => { fase += TAU * tono * (760 + 900 * s / 0.09) / HZ; return Math.sin(fase) * Math.exp(-s / 0.026) * Math.min(1, s / 0.003); }); },
  /** se apaga la nevera */
  apagon(P, t, v = 1) { let fase = 0; suma(P.efectos, t, 1.1, 0.42 * v, -0.1, (i, s) => { fase += TAU * (58 + 112 * Math.exp(-s / 0.3)) / HZ; return Math.tanh(2.2 * Math.sin(fase)) * Math.exp(-s / 0.32) * Math.min(1, s / 0.01) * (0.75 + 0.25 * Math.sin(TAU * 27 * s)); }); },
  /** una hoja de papel */
  papel(P, t, v = 1) { const r = dado(Math.round(t * 1000) + 91), a = filtro('alto'); suma(P.efectos, t, 0.2, 0.32 * v, 0.1, (i, s) => a(r() * 2 - 1, 2600, 0.7) * Math.pow(Math.sin(Math.PI * Math.min(1, s / 0.2)), 2) * (0.6 + 0.4 * Math.sin(TAU * 41 * s))); },
  /** el candado: clic, clac y la cadena que se va */
  candado(P, t, v = 1) {
    [[0, 3100, 1], [0.12, 2100, 1.3]].forEach(q => { const r = dado(Math.round(t * 1000) + q[1]), a = filtro('banda'); suma(P.efectos, t + q[0], 0.09, 1.5 * q[2] * v, 0, (i, s) => a(r() * 2 - 1, q[1], 7) * Math.exp(-s / 0.012) + 0.12 * Math.sin(TAU * q[1] * 0.62 * s) * Math.exp(-s / 0.02)); });
    const r = dado(Math.round(t * 1000) + 3);
    for (let k = 0; k < 9; k++) { const f = 2600 + 2900 * r(), a = t + 0.3 + k * 0.045 + 0.02 * r(), w = (1 - k / 10) * 0.085 * v; suma(P.efectos, a, 0.12, w, r() * 1.2 - 0.6, (i, s) => (Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 1.52 * s)) * Math.exp(-s / 0.02)); }
  },
  /** la puerta se abre y entra la luz: un acorde de La que sube y resuelve en el Re del compás que sigue */
  luz(P, t, v = 1) { [61, 64, 69, 73, 76, 81, 85, 88, 93].forEach((m, i) => R.din(P, t + i * 0.12, (0.36 + 0.05 * i) * v, m)); },
  /** el botón */
  clic(P, t, v = 1) { R.tic(P, t, 0.9 * v, 1700); R.tic(P, t + 0.07, 0.6 * v, 2500); },
  /** viene algo: el aire crece y se corta en el golpe */
  subida(P, t, dura, v = 1) { const r = dado(Math.round(t * 1000) + 17), a = filtro('banda'); suma(P.efectos, t, dura, 0.34 * v, 0, (i, s) => { const x = s / dura; return a(r() * 2 - 1, 500 + 5200 * x * x, 0.9) * x * x * Math.min(1, (dura - s) / 0.03); }); },
  /** brillo de la moneda */
  brillo(P, t, v = 1) { const r = dado(Math.round(t * 1000) + 23); for (let k = 0; k < 12; k++) { const f = nota([86, 90, 93, 98, 102][Math.floor(r() * 5)]); suma(P.efectos, t + k * 0.055 + 0.03 * r(), 0.5, 0.05 * v, r() * 1.6 - 0.8, (i, s) => Math.sin(TAU * f * s) * Math.exp(-s / 0.12) * Math.min(1, s / 0.002)); } },
};

/* ————— la canción —————
   Re mayor. La vuelta es Re · La · Si menor · Sol, un acorde por compás de cuatro golpes. */
const AC = {
  Re: { raiz: 38, notas: [62, 66, 69], bajo: [38, 42, 45] }, La: { raiz: 45, notas: [61, 64, 69], bajo: [33, 37, 40] },
  Sim: { raiz: 47, notas: [62, 66, 71], bajo: [35, 38, 42] }, Sol: { raiz: 43, notas: [62, 67, 71], bajo: [31, 35, 38] },
};
const VUELTA = [['Re', 4], ['La', 4], ['Sim', 4], ['Sol', 4]];
/* La tonada, en corcheas (ocho por compás). 0 es silencio. */
const TONADA = [[78, 0, 81, 78, 0, 76, 74, 0], [76, 0, 81, 76, 0, 73, 76, 0], [74, 0, 78, 74, 0, 71, 74, 78], [79, 0, 78, 76, 74, 0, 76, 0]];
const OTRA = [[86, 0, 0, 81, 0, 0, 78, 0], [81, 0, 0, 76, 0, 0, 73, 0], [83, 0, 0, 78, 0, 0, 74, 0], [83, 0, 81, 79, 0, 78, 0, 76]];

function acorde(P, t, ac, golpes, v) { colchon(P, t, AC[ac].notas, 0.5 * v, golpes * G); }
function compasRitmo(P, t, ac, n, golpes, op) {
  const A = AC[ac], c = G / 2;
  acorde(P, t, ac, golpes, 1);
  if (op && op.respira) {   /* se callan los tambores: queda la guitarra, para que lo que viene se sienta */
    bajo(P, t, A.bajo[0], 0.9, golpes * G * 0.9);
    for (let k = 0; k < golpes * 2; k++) guitarra(P, t + k * c, A.notas[k % 3] + (k > golpes ? 12 : 0), 0.6 + 0.05 * k, -0.42, 0.8);
    return;
  }
  for (let g = 0; g < golpes; g++) {
    const b = t + g * G;
    if (g % 2 === 0) { bajo(P, b, A.bajo[0], 0.95, G * 0.86); bombo(P, b, g ? 0.8 : 1); } else { bajo(P, b, A.bajo[1], 0.62, c * 0.86); bajo(P, b + c, A.bajo[2], 0.7, c * 0.86); chasquido(P, b, 0.8); }
    llamador(P, b + c, g === 3 ? 0.9 : 0.7); if (g === 3 && n % 4 === 3) llamador(P, b + c * 1.5, 0.6, 235);
    guacharaca(P, b, 1, 0.2); guacharaca(P, b + c, 0.55, 0.085); guacharaca(P, b + c * 1.5, 0.62, 0.085);
    [0, 1].forEach(k => guitarra(P, b + k * c, A.notas[(g * 2 + k) % 3] + ((g * 2 + k) % 4 === 3 ? 12 : 0), k ? 0.8 : 0.62, -0.42, 0.7));
  }
  const T = (op && op.otra ? OTRA : TONADA)[n % 4];
  if (!op || !op.calla) for (let k = 0; k < golpes * 2; k++) if (T[k]) marimba(P, t + k * c, T[k], (k % 4 === 0 ? 0.9 : 0.72) * (op && op.otra ? 0.8 : 1));
}
/** Compases seguidos desde el segundo a: [[acorde, golpes], …]. «voy» es en qué parte de la tonada empieza. */
function ritmo(P, a, compases, op, voy) {
  compases.forEach((q, n) => { compasRitmo(P, a, q[0], (voy || 0) + n, q[1], op); a += q[1] * G; });
  return a;
}
/** El remate: Sol, La y el Re que se queda sonando. */
function final(P, a, b) {
  compasRitmo(P, a, 'Sol', 0, 4, { calla: true }); compasRitmo(P, a + 4 * G, 'La', 1, 4, { calla: true });
  [[0, 79], [1, 83], [2, 86], [3, 83], [4, 81], [5, 85], [6, 88], [7, 85]].forEach(q => marimba(P, a + q[0] * G, q[1] - 0, 0.82));
  const t = a + 8 * G;
  acorde(P, t, 'Re', Math.max(2, Math.round((b - t) / G) - 1), 1.1); bajo(P, t, 38, 1, 1.6); bombo(P, t, 1); chasquido(P, t, 0.9);
  [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => { guitarra(P, t + i * 0.045, m - 12, 0.9, -0.3, 1.8); if (i > 2) marimba(P, t + i * 0.075, m, 0.85); });
}
/** Lento y en menor, para lo que preocupa: acordes, bajo largo y tres notas. */
function pregunta(P, partes) {
  partes.forEach(q => { const [t, ac, golpes, notas] = q, A = AC[ac]; acorde(P, t, ac, golpes, 1.05); bajo(P, t, A.bajo[0], 0.8, golpes * G * 0.9);
    notas.forEach((m, i) => { if (m) marimba(P, t + i * G / 2, m, 0.72); }); });
}

/* ————— qué suena en cada video, en los mismos segundos de pelicula.js ————— */
const PISTA = {
  'para-que-sirve'(P) {
    pregunta(P, [[0, 'Sim', 4, [71, 74, 78, 0, 74]], [2.4, 'Sol', 4, [67, 71, 74, 0, 71]], [4.8, 'La', 2, [69, 73, 76]]]);
    R.apagon(P, 0.03, 0.8); [0.64, 1.5, 1.94, 2.8, 4.1, 5.4].forEach((t, i) => R.gota(P, t, 0.7, 1 + 0.12 * (i % 3)));
    R.soplo(P, 2.2, 0.7); for (let i = 0; i < 8; i++) R.tic(P, 2.75 + i * 0.15, 0.55, 1900 + 60 * i); R.din(P, 3.8, 0.4, 81);
    R.pop(P, 4.6, 0.9); R.subida(P, 5.2, 0.8);
    ritmo(P, 6, [['Re', 4], ['La', 4]]);                               /* 6 a 10,8: llega Gara */
    ritmo(P, 10.8, [['Sim', 4], ['Sol', 4], ['Re', 4]], null, 2);      /* la puerta con candados */
    ritmo(P, 18, [['La', 4]], { respira: true });                      /* cae el último y se abre */
    ritmo(P, 20.4, [['Re', 2]], { calla: true }); [74, 78, 81, 86].forEach((m, i) => marimba(P, 20.4 + i * 0.075, m, 0.85));
    ritmo(P, 21.6, VUELTA, { otra: true });
    ritmo(P, 31.2, [['Re', 4], ['La', 4], ['Sim', 4], ['Sol', 2]]);
    R.soplo(P, 6, 0.8); R.pop(P, 6.05, 1, 0.8); for (let i = 0; i < 4; i++) R.papel(P, 8.1 + i * 0.09); R.papel(P, 8.74, 1.6); R.soplo(P, 9.9, 0.9); R.din(P, 10.0, 0.55, 86);
    R.soplo(P, 10.8, 0.8); for (let i = 0; i < 3; i++) R.clic(P, 11.27 + i * 0.13, 0.7);
    [16.2, 17.4, 18.6].forEach(t => R.candado(P, t)); R.luz(P, 19.2, 0.8); R.subida(P, 19.3, 1.1, 0.7);
    R.soplo(P, 21.6, 0.8); [22.35, 22.8, 23.25, 23.7, 25.55].forEach((t, i) => R.chulo(P, t, i, 0.8)); R.soplo(P, 23.9, 0.5);
    R.soplo(P, 27, 0.8); for (let i = 0; i < 7; i++) R.tic(P, 27.6 + i * 0.3, 0.7, i % 2 ? 1500 : 2100); R.din(P, 29.55, 0.9, 86); R.pop(P, 30.45, 0.8, 1.2); R.din(P, 30.6, 0.45, 90);
    R.soplo(P, 33, 0.8); for (let i = 0; i < 6; i++) R.tic(P, 33.75 + i * 0.18, 0.4, 2600); R.pop(P, 33.8, 0.8); R.pop(P, 35.45, 0.8, 1.1); R.pop(P, 36.8, 0.8, 1.2); R.clic(P, 38.6);
    R.soplo(P, 39.6, 0.8); final(P, 39.6, 46.8); R.brillo(P, 40.6, 0.8); R.brillo(P, 42.2, 0.9); R.pop(P, 43.55, 1); R.brillo(P, 44.4, 1.2);
  },
  'como-funciona'(P) {
    ritmo(P, 0, [['Sol', 4], ['La', 4]], null, 3);                     /* la pregunta sube… */
    ritmo(P, 4.8, VUELTA);                                             /* …y cae en Re con el paso 1 */
    ritmo(P, 14.4, VUELTA.concat([['La', 2]]), { otra: true });
    ritmo(P, 25.2, VUELTA.concat([['La', 4]]));
    [2.75, 3.05, 3.35].forEach((t, i) => { R.pop(P, t, 0.9, 0.9 + 0.18 * i); R.din(P, t + 0.03, 0.4, [74, 78, 81][i]); });
    R.soplo(P, 4.8, 0.8); [5.7, 6.3, 6.9, 7.5, 8.1].forEach((t, i) => R.chulo(P, t, i, 0.85)); R.din(P, 8.55, 0.6, 90); R.pop(P, 11.77, 0.9);
    R.soplo(P, 14.4, 0.8); for (let i = 0; i < 5; i++) R.tic(P, 15.05 + i * 0.18, 0.4, 2600); R.clic(P, 16.4, 0.6); R.clic(P, 17.25); R.soplo(P, 17.8, 0.9); R.clic(P, 23.65); R.din(P, 23.9, 0.8, 86);
    R.soplo(P, 25.2, 0.8); R.pop(P, 25.47, 0.8); R.din(P, 25.55, 0.55, 81); for (let i = 0; i < 10; i++) R.tic(P, 27.77 + i * 0.06, 0.5, 1700 + 120 * i); R.pop(P, 28.57, 0.8);
    for (let i = 0; i < 8; i++) { const t = 30.22 + i * 0.17; R.gota(P, t, 1.1, 0.62 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][i] / 12)); }
    for (let i = 0; i < 7; i++) R.tic(P, 32.3 + i * 0.09, 0.6, 900 + 260 * i);
    [33.3, 33.9, 34.5, 35.1].forEach((t, i) => R.pop(P, t + 0.02, 0.8, 0.8 + 0.14 * i)); R.din(P, 35.72, 0.9, 93); R.brillo(P, 35.8, 1);
    pregunta(P, [[37.2, 'Sim', 4, [71, 74, 78, 0, 74, 0, 71]], [39.6, 'Sol', 4, [67, 71, 0, 74, 0, 78, 0, 76]], [42, 'La', 3, [73, 76, 81]]]);
    R.soplo(P, 37.2, 0.7); [38.4, 39, 39.6].forEach((t, i) => { R.tic(P, t, 0.9, 700); R.pop(P, t, 0.5, 0.62 - 0.06 * i); }); R.din(P, 40.75, 0.8, 81); R.din(P, 40.9, 0.5, 86); R.pop(P, 41.15, 0.7); R.subida(P, 43, 0.8, 0.7);
    R.soplo(P, 43.8, 0.8); final(P, 43.8, 51); R.brillo(P, 44.8, 0.8); R.brillo(P, 46.4, 0.9); R.pop(P, 47.45, 1); R.brillo(P, 48.6, 1.2);
  },
};

/* ————— sonoridad, eco y limitador ————— */
/** Pasa el filtro «K» de BS.1770 (48 kHz) y devuelve la energía por bloques de 0,4 s. */
function bloques(L, R) {
  const E = [];
  [L, R].forEach(x => {
    const y = new Float64Array(x.length); let a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0;
    for (let i = 0; i < x.length; i++) {
      const u = 1.53512485958697 * x[i] - 2.69169618940638 * a1 + 1.19839281085285 * a2 + 1.69065929318241 * b1 - 0.73248077421585 * b2; a2 = a1; a1 = x[i]; b2 = b1; b1 = u;
      const w = u - 2 * c1 + c2 + 1.99004745483398 * d1 - 0.99007225036621 * d2; c2 = c1; c1 = u; d2 = d1; d1 = w; y[i] = w;
    }
    const paso = 4800, B = 19200;
    for (let k = 0, i = 0; i + B <= y.length; i += paso, k++) { let s = 0; for (let j = i; j < i + B; j++) s += y[j] * y[j]; E[k] = (E[k] || 0) + s / B; }
  });
  return E;
}
function sonoridad(L, R) {
  const E = bloques(L, R), db = e => -0.691 + 10 * Math.log10(e + 1e-15), media = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const uno = E.filter(e => db(e) > -70), dos = uno.filter(e => db(e) > db(media(uno)) - 10);
  return db(media(dos));
}
/** Un cuarto con eco corto: ocho líneas de retardo que se realimentan entre sí. */
function eco(L, R) {
  const D = [1557, 1787, 2017, 2251, 2473, 2707, 2939, 3169], N = D.length, li = D.map(d => new Float32Array(d)), j = new Int32Array(N), lp = new Float64Array(N);
  const g = D.map(d => Math.pow(10, -3 * d / HZ / 1.35)), oL = new Float32Array(L.length), oR = new Float32Array(L.length), pre = Math.round(0.016 * HZ);
  for (let i = 0; i < L.length; i++) {
    const xl = i >= pre ? L[i - pre] : 0, xr = i >= pre ? R[i - pre] : 0; let s = 0; const v = new Array(N);
    for (let k = 0; k < N; k++) { const y = li[k][j[k]]; lp[k] += 0.62 * (y - lp[k]); v[k] = lp[k] * g[k]; s += v[k]; }
    s *= 2 / N;
    for (let k = 0; k < N; k++) { li[k][j[k]] = v[k] - s + (k % 2 ? xr : xl) * 0.5; j[k] = (j[k] + 1) % D[k]; }
    oL[i] = v[0] - v[2] + v[4] - v[6]; oR[i] = v[1] - v[3] + v[5] - v[7];
  }
  return [oL, oR];
}
/** Baja el volumen justo antes de cada pico, sin que se note. */
function limitar(L, R, techo) {
  const mira = Math.round(0.004 * HZ), n = L.length, pide = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = Math.max(Math.abs(L[i]), Math.abs(R[i])); pide[i] = p > techo ? techo / p : 1; }
  let g = 1; const baja = 1 - Math.exp(-1 / (0.001 * HZ)), sube = 1 - Math.exp(-1 / (0.12 * HZ));
  const cola = []; const oL = new Float32Array(n), oR = new Float32Array(n);
  for (let i = 0; i < n + mira; i++) {
    if (i < n) { while (cola.length && pide[cola[cola.length - 1]] >= pide[i]) cola.pop(); cola.push(i); }
    while (cola.length && cola[0] < i - mira) cola.shift();
    const meta = cola.length ? pide[cola[0]] : 1; g += (meta - g) * (meta < g ? baja : sube);
    const k = i - mira; if (k >= 0) { const f = Math.min(g, 1); oL[k] = Math.max(-techo, Math.min(techo, L[k] * f)); oR[k] = Math.max(-techo, Math.min(techo, R[k] * f)); }
  }
  return [oL, oR];
}

/* Lo que necesita un video nuevo para poner su música desde su propio archivo (<cuál>.js, oir). */
const CAJA = { HZ, G, VUELTA, R, suma, filtro, dado, marimba, ritmo, pregunta, final };
/** Calcula la pista de un video: { L, R, medidas }. */
function componer(guion, cual, op) {
  const P = pistas(guion.dura), n = P.marimba[0].length, M = [new Float32Array(n), new Float32Array(n)], E = [new Float32Array(n), new Float32Array(n)], medidas = {};
  if (PISTA[cual]) PISTA[cual](P); else require('./' + cual + '.js').oir(P, CAJA);
  Object.keys(MEZCLA).forEach(k => {
    if (op && op.solo && op.solo !== k) return;
    const s = sonoridad(P[k][0], P[k][1]); if (!isFinite(s) || s < -69) return;
    const g = Math.pow(10, (MEZCLA[k][0] - s) / 20); medidas[k] = +s.toFixed(1);
    for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) { const v = P[k][c][i] * g; M[c][i] += v; E[c][i] += v * MEZCLA[k][1]; }
  });
  const eco2 = eco(E[0], E[1]);
  let a = 0, b = 0, c = 0, d = 0; const f = Math.exp(-TAU * 32 / HZ);
  for (let i = 0; i < n; i++) {   /* junta el eco y quita lo que está por debajo de 32 Hz: ningún parlante lo da y se come el volumen */
    const l = M[0][i] + eco2[0][i], r = M[1][i] + eco2[1][i]; b = f * (b + l - a); a = l; d = f * (d + r - c); c = r;
    const sale = Math.min(1, (n - i) / (0.9 * HZ)); M[0][i] = b * sale * sale; M[1][i] = d * sale * sale;
  }
  const g = Math.pow(10, (-16 - sonoridad(M[0], M[1])) / 20);
  for (let i = 0; i < n; i++) { M[0][i] *= g; M[1][i] *= g; }
  const [L, Rr] = limitar(M[0], M[1], Math.pow(10, -2 / 20));
  medidas.total = +sonoridad(L, Rr).toFixed(2);
  return { L, R: Rr, medidas };
}
/** La deja en un archivo de sonido (WAV de 16 bits, estéreo). */
function escribir(archivo, guion, cual, op) {
  const { L, R: Rr, medidas } = componer(guion, cual, op), n = L.length, b = Buffer.alloc(44 + n * 4), r = dado(99);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(HZ, 24); b.writeUInt32LE(HZ * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const e = r() - r(); b.writeInt16LE(Math.round(Math.max(-32767, Math.min(32767, L[i] * 32767 + e))), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-32767, Math.min(32767, Rr[i] * 32767 + e))), 46 + i * 4); }
  fs.writeFileSync(archivo, b);
  return medidas;
}

module.exports = { componer, escribir, GOLPE: G };
