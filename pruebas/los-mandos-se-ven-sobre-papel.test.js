'use strict';
/* ==========================================================================
 * LOS MANDOS DE LA CALCULADORA SE VEN SOBRE PAPEL — 30 de diciembre de 2026
 *
 *   node --test pruebas/los-mandos-se-ven-sobre-papel.test.js
 *
 * play/estilo.css pinta dos clases de tarjeta: la de laca (negra) y la de papel.
 * El carril de los deslizadores y los botones de fecha nacieron para la laca, con
 * el blanco de la laca aguado, y la calculadora del crédito con garantía va sobre
 * papel: se veía la bolita sin su carril, y la segunda fecha no se veía. Es la
 * tercera vez que pasa (.pie-cuota y .etq-cifra fueron las otras dos), y a ojo se
 * escapa porque en la hoja el color está bien escrito.
 *
 * Aquí se MIDE: se resuelve cada color como lo haría el navegador —la cascada de
 * esta hoja, sus tokens y sus mezclas—, de día y de noche, y se compara con el
 * fondo de la tarjeta. 4,5 a 1 para lo que se lee (WCAG 1.4.3).
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const HOJA = fs.readFileSync(path.join(__dirname, '..', 'play', 'estilo.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/* ---- lo justo de un navegador ---- */
/** Los tokens de un bloque. La noche se escribe encima del día. */
const tokensDe = t => { const o = {}; for (const m of t.matchAll(/(--[a-z0-9-]+):([^;}]+)/g)) o[m[1]] = m[2].trim(); return o; };
const DIA = tokensDe(/:root\{([^}]*)\}/.exec(HOJA)[1]);
const NOCHE = Object.assign({}, DIA, tokensDe(/@media \(prefers-color-scheme:dark\)\{\s*:root:not\(\[data-theme="light"\]\)\{([^}]*)\}/.exec(HOJA)[1]));

/** Lo que vale `prop` en `sel`: la última regla que lo nombra tal cual. */
function vale(sel, prop) {
  let v = null;
  for (const m of HOJA.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').map(x => x.trim()).includes(sel)) continue;
    const d = new RegExp('(?:^|[;\\s])' + prop + ':([^;]+)').exec(m[2]);
    if (d) v = d[1].trim();
  }
  return v;
}
/** Parte por comas de afuera: color-mix(in srgb, var(--x) 10%, transparent). */
function partes(t) { const r = []; let h = 0, a = 0; for (let i = 0; i < t.length; i++) { if (t[i] === '(') h++; else if (t[i] === ')') h--; else if (t[i] === ',' && !h) { r.push(t.slice(a, i)); a = i + 1; } } r.push(t.slice(a)); return r.map(x => x.trim()); }
/** Un color a [r, g, b, alfa]. */
function color(t, T) {
  t = t.trim();
  if (t === 'transparent') return [0, 0, 0, 0];
  let m = /^#([0-9a-f]{6})$/i.exec(t);
  if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  if ((m = /^var\((--[a-z0-9-]+)\)$/.exec(t))) { assert.ok(T[m[1]], 'no existe el token ' + m[1]); return color(T[m[1]], T); }
  if ((m = /^color-mix\((.*)\)$/.exec(t))) {
    const [, uno, dos] = partes(m[1]), c = /^(.*?)\s+([\d.]+)%$/.exec(uno), p = Number(c[2]) / 100, A = color(c[1], T), B = color(dos, T), alfa = A[3] * p + B[3] * (1 - p);
    return [0, 1, 2].map(i => alfa ? (A[i] * A[3] * p + B[i] * B[3] * (1 - p)) / alfa : 0).concat(alfa);
  }
  throw new Error('color que esta prueba no sabe leer: ' + t);
}
const sobre = (c, f) => [0, 1, 2].map(i => c[i] * c[3] + f[i] * (1 - c[3])).concat(1);
const Y = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const x = Y(a), y = Y(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/* El color de un borde escrito corto: «1px solid var(--linea)». */
const deBorde = t => t.replace(/^\S+\s+\S+\s+/, '');

const PAPEL = '.card:not(.laca) ';
/** Lo que gana en una tarjeta de papel: la pareja si la hay; si no, lo de laca. */
const enPapel = (sel, prop) => vale(PAPEL + sel, prop) || vale(sel, prop);

for (const [nombre, T] of [['de día', DIA], ['de noche', NOCHE]]) {
  describe('sobre papel, ' + nombre, () => {
    const papel = color('var(--papel)', T);
    const caja = sel => sobre(color(enPapel(sel, 'background'), T), papel);

    test('las dos fechas se leen: la escogida y la otra', () => {
      const libre = caja('.opFecha'), puesta = caja('.opFecha.sel');
      const leer = [
        ['la fecha sin escoger', enPapel('.opFecha', 'color'), libre], ['sus días', enPapel('.opFecha span', 'color'), libre],
        ['la fecha escogida', enPapel('.opFecha.sel b', 'color'), puesta], ['sus días', enPapel('.opFecha span', 'color'), puesta]
      ];
      for (const [que, c, fondo] of leer) {
        const k = contraste(sobre(color(c, T), fondo), fondo);
        assert.ok(k >= 4.5, que + ' queda a ' + k.toFixed(2) + ' a 1');
      }
    });

    test('se nota cuál está escogida, y no por el amarillo: sobre papel no se lee', () => {
      const borde = enPapel('.opFecha.sel', 'border-color');
      assert.ok(contraste(sobre(color(borde, T), papel), papel) >= 3, 'el borde de la escogida se pierde en el papel');
      assert.doesNotMatch(borde + enPapel('.opFecha.sel b', 'color') + enPapel('.opFecha.sel', 'background'), /--amarillo\b/);
    });

    test('los deslizadores tienen carril, en Chrome y en Firefox', () => {
      for (const carril of ['input[type=range]::-webkit-slider-runnable-track', 'input[type=range]::-moz-range-track']) {
        const mio = vale(PAPEL + carril, 'background');
        assert.ok(mio, carril + ' no tiene pareja sobre papel');
        const k = contraste(sobre(color(mio, T), papel), papel);
        assert.ok(k >= 1.3, carril + ' queda a ' + k.toFixed(2) + ' a 1: se ve la bolita sola');
      }
    });
  });
}

test('en la laca siguen como estaban: esto no le tocó un color', () => {
  assert.equal(vale('.opFecha.sel b', 'color'), 'var(--amarillo)');
  assert.equal(vale('.opFecha', 'color'), 'var(--blanco-laca)');
  assert.match(deBorde(vale('.opFecha', 'border')), /--blanco-laca/);
});

test('lo que dice el cuadro va con sus tildes', () => {
  const P = fs.readFileSync(path.join(__dirname, '..', 'play', 'index.html'), 'utf8');
  assert.doesNotMatch(P, />Cuando pagas la primera<|en dia habil| dias<\/span>/);
  assert.match(P, />Cuándo pagas la primera</);
  assert.equal(P.split('Siempre en día hábil').length, 3);
});
