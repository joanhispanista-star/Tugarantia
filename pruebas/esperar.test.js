'use strict';
/* ============================================================================
 * ESPERAR POR TIEMPO, NO POR VUELTAS — 21 de diciembre de 2026
 *
 *   node --test pruebas/esperar.test.js
 *
 * El 18-dic una prueba del fondo de pensiones salió roja en GitHub y verde en
 * el computador de Joan 220 veces de 220. Esperaba con `hasta(cond, 2000)`,
 * que se lee «hasta dos segundos» y son dos mil VUELTAS: aquí, entre 6 y 24
 * milisegundos. Lo que esperaba pasa por otro hilo (la huella SHA-256 de
 * crypto.subtle), y en una máquina cargada ese hilo tarda más que las vueltas.
 * El producto estaba bien; la espera era corta.
 *
 * pruebas/esperar.js trae desde hoy `hastaQue(cond, ms)`, que se rinde por
 * tiempo. Aquí se prueba la espera misma:
 *   1. espera lo que llega por un reloj y lo que llega por otro hilo, y
 *      devuelve en cuanto pasa;
 *   2. si no pasa, se rinde al tope y devuelve false (el mensaje lo pone la
 *      prueba que la usa);
 *   3. `hasta` sigue contando vueltas, que es lo que necesitan las pausas
 *      «espero un rato y miro que NO pasó».
 * Ninguna afirma que algo tarde MENOS de tanto: eso sí dependería de la
 * máquina, y sería otra prueba caprichosa. Solo que no tarda menos de lo que
 * tiene que tardar, y cuántas veces miró.
 * ==========================================================================*/
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { asentar, hasta, hastaQue } = require('./esperar.js');

describe('hastaQue: espera por tiempo lo que no depende solo de promesas', () => {
  test('sigue mirando después de las 2.000 vueltas en que `hasta` se rendía', async () => {
    let miradas = 0;
    /* 2.003 y no más: pasadas las 2.000 vueltas seguidas, hastaQue mira cada pocos
       milisegundos, y esperar muchas miradas ahí sería alargar la prueba porque sí. */
    assert.equal(await hasta(() => ++miradas > 2003, 2000), false, 'precondición: hasta(…, 2000) ya no se rinde a las 2.000 vueltas');
    miradas = 0;
    assert.equal(await hastaQue(() => ++miradas > 2003, 20000), true, 'se rindió por vueltas y no por tiempo');
    assert.equal(miradas, 2004);
  });

  test('lo que llega por un reloj 150 ms después lo espera, y devuelve en la primera mirada en que ya pasó', async () => {
    let llego = false, despues = 0;
    const t0 = Date.now();
    setTimeout(() => { llego = true; }, 150);
    assert.equal(await hastaQue(() => { if (llego) despues++; return llego; }, 20000), true, 'se rindió antes de que llegara');
    assert.ok(Date.now() - t0 >= 100, 'dijo que sí antes de que pasara: ' + (Date.now() - t0) + ' ms');
    assert.equal(despues, 1, 'siguió mirando después de que ya había pasado');
  });

  test('lo que llega por otro hilo: tres huellas SHA-256 seguidas, cada una 15 ms tarde', async () => {
    const datos = new Uint8Array([1, 2, 3]);
    const lenta = () => new Promise(r => setTimeout(r, 15)).then(() => globalThis.crypto.subtle.digest('SHA-256', datos));
    let hechas = 0;
    lenta().then(() => { hechas++; return lenta(); }).then(() => { hechas++; return lenta(); }).then(() => { hechas++; });
    /* Las 2.000 vueltas de antes: no se afirma que no alcancen (depende de la
       máquina), solo se dan, para que lo que sigue sea lo que pasa después de ellas. */
    await hasta(() => hechas === 3, 2000);
    assert.equal(await hastaQue(() => hechas === 3), true, 'las tres huellas no terminaron en 15 segundos');
  });

  test('si no pasa, se rinde al tope de TIEMPO y devuelve false: no antes', async () => {
    const t0 = Date.now();
    assert.equal(await hastaQue(() => false, 120), false);
    const tardo = Date.now() - t0;
    assert.ok(tardo >= 120, 'se rindió a los ' + tardo + ' ms: antes del tope');
  });

  test('si ya se cumple, mira una vez y devuelve; y una condición que revienta cuenta como «todavía no»', async () => {
    let miradas = 0;
    assert.equal(await hastaQue(() => { miradas++; return true; }, 20000), true);
    assert.equal(miradas, 1);
    let veces = 0;
    assert.equal(await hastaQue(() => { if (++veces < 5) throw new Error('todavía no hay caja'); return 'ya'; }, 20000), true);
    assert.equal(veces, 5);
  });

  test('sin decirle tope espera 15 segundos: el número va en el código y no en cada prueba', () => {
    const texto = require('node:fs').readFileSync(require('node:path').join(__dirname, 'esperar.js'), 'utf8');
    assert.match(texto, /var tope = Date\.now\(\) \+ \(ms == null \? 15000 : ms\);/);
  });
});

describe('hasta y asentar: siguen contando vueltas, sin mirar el reloj', () => {
  test('hasta(() => false, n) mira n + 1 veces y devuelve false; con la condición cumplida, devuelve en esa vuelta', async () => {
    let miradas = 0;
    assert.equal(await hasta(() => { miradas++; return false; }, 20), false);
    assert.equal(miradas, 21);
    let v = 0;
    assert.equal(await hasta(() => ++v === 7, 2000), true);
    assert.equal(v, 7);
  });

  test('asentar(n) deja pasar n vueltas: lo que se encoló antes ya corrió', async () => {
    let corrio = 0;
    setImmediate(() => { corrio++; setImmediate(() => { corrio++; }); });
    await asentar(3);
    assert.equal(corrio, 2);
  });
});
