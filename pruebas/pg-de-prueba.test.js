'use strict';
/* ============================================================================
 * EL POSTGRESQL DE UNA PRUEBA ARRANCA EN UN PUERTO QUE SÍ ABRE — 14-dic-2026
 *
 * Vigila pruebas/pg-de-prueba.js, y que ninguna prueba vuelva a levantar su
 * base como antes: con UN intento, en un puerto al azar de los que Windows
 * aparta y mueve por su cuenta. Así fue como en cada corrida completa fallaban
 * uno o dos archivos distintos, con todas sus pruebas «canceladas» y sin nada
 * malo.
 *
 * No necesita PostgreSQL: el arranque es de mentira.
 * ==========================================================================*/
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { arrancarEnUnPuerto, INTENTOS, TECHO } = require('./pg-de-prueba.js');

/** Corre `fn` con una variable de entorno puesta (o quitada), y la deja como estaba. */
function conEntorno(clave, valor, fn) {
  const antes = process.env[clave];
  if (valor === undefined) delete process.env[clave]; else process.env[clave] = valor;
  try { return fn(); } finally { if (antes === undefined) delete process.env[clave]; else process.env[clave] = antes; }
}
const sinForzar = fn => conEntorno('TG_PG_PRIMER_PUERTO', undefined, fn);
/** Un arranque de mentira que falla las primeras `n` veces, como un puerto que no abre. */
const fallando = n => {
  const vistos = [];
  return { vistos, arrancar: p => { vistos.push(p); if (vistos.length <= n) throw new Error('could not bind IPv4 address "127.0.0.1": Permission denied\nsegunda línea'); } };
};

describe('arrancarEnUnPuerto', () => {
  test('si el primer puerto abre, es ese: una sola llamada, y dentro del rango de la prueba', () => sinForzar(() => {
    const a = fallando(0);
    const puerto = arrancarEnUnPuerto(24200, 380, a.arrancar, 'x/pg.log');
    assert.deepEqual(a.vistos, [puerto]);
    assert.ok(puerto >= 24200 && puerto < 24580, 'se salió del rango: ' + puerto);
  }));

  test('si el puerto no abre, prueba con otro DISTINTO y devuelve el que sí abrió', () => sinForzar(() => {
    const a = fallando(3);
    const puerto = arrancarEnUnPuerto(28400, 380, a.arrancar, 'x/pg.log');
    assert.equal(a.vistos.length, 4, 'tres que no abrieron y el que sí');
    assert.equal(puerto, a.vistos[3], 'el puerto que devuelve es el del arranque que funcionó, no el primero');
    assert.equal(new Set(a.vistos).size, 4, 'repitió un puerto que ya había fallado: ' + a.vistos);
  }));

  test('se rinde a los seis intentos, y dice qué probó, dónde está el registro y qué dijo el último', () => sinForzar(() => {
    assert.equal(INTENTOS, 6);
    const a = fallando(99);
    assert.throws(() => arrancarEnUnPuerto(26100, 300, a.arrancar, 'C:/tmp/tg-pg-x/pg.log'), e => {
      assert.equal(a.vistos.length, 6);
      assert.match(e.message, /PostgreSQL no arrancó en 6 puertos distintos/);
      for (const p of a.vistos) assert.ok(e.message.includes(String(p)), 'no nombra el puerto ' + p);
      assert.match(e.message, /Su registro: C:\/tmp\/tg-pg-x\/pg\.log/);
      assert.match(e.message, /El último intento dijo: could not bind IPv4 address/);
      assert.ok(!e.message.includes('segunda línea'), 'del último error basta la primera línea');
      return true;
    });
  }));

  test('en mil arranques nunca sale del rango ni repite un puerto dentro de un mismo arranque', () => sinForzar(() => {
    for (let i = 0; i < 1000; i++) {
      const a = fallando(i % 6);
      const puerto = arrancarEnUnPuerto(30100, 380, a.arrancar);
      assert.ok(a.vistos.every(p => Number.isInteger(p) && p >= 30100 && p <= 30479), 'fuera del rango: ' + a.vistos);
      assert.equal(new Set(a.vistos).size, a.vistos.length);
      assert.equal(puerto, a.vistos[a.vistos.length - 1]);
    }
  }));

  test('un rango más chico que los intentos no lo deja dando vueltas: prueba lo que hay y se rinde', () => sinForzar(() => {
    const a = fallando(99);
    assert.throws(() => arrancarEnUnPuerto(25000, 2, a.arrancar), /no arrancó en 2 puertos distintos/);
    assert.deepEqual(a.vistos.slice().sort(), [25000, 25001]);
  }));

  test('TG_PG_PRIMER_PUERTO obliga el primer intento: así se prueba el reintento con un puerto que de verdad no abre', () => {
    conEntorno('TG_PG_PRIMER_PUERTO', '58500', () => {
      const a = fallando(1);
      const puerto = arrancarEnUnPuerto(30500, 380, a.arrancar);
      assert.equal(a.vistos[0], 58500, 'el primer intento es el forzado, aunque esté fuera del rango');
      assert.ok(puerto >= 30500 && puerto < 30880 && puerto === a.vistos[1], 'el segundo ya es del rango de la prueba');
    });
    conEntorno('TG_PG_PRIMER_PUERTO', 'no-es-un-numero', () => {
      const a = fallando(0);
      const puerto = arrancarEnUnPuerto(30500, 380, a.arrancar);
      assert.ok(puerto >= 30500 && puerto < 30880, 'un valor que no es un puerto no cuenta');
    });
  });

  test('un rango que no sirve se dice, no se adivina', () => {
    for (const [d, c] of [[undefined, 380], [24200, 0], [24200, -1], ['24200', 380], [24200.5, 380], [80, 100]]) {
      assert.throws(() => arrancarEnUnPuerto(d, c, () => {}), /el rango no sirve/, JSON.stringify([d, c]));
    }
  });

  test('un rango donde el sistema reparte y aparta puertos no se acepta: ahí las pruebas fallan un día sí y otro no', () => {
    assert.equal(TECHO, 32768);
    let llamadas = 0;
    for (const [d, c] of [[54200, 380], [60500, 380], [32700, 100], [49152, 1]]) {
      assert.throws(() => arrancarEnUnPuerto(d, c, () => { llamadas++; }), /pasa de 32768/, JSON.stringify([d, c]));
    }
    assert.equal(llamadas, 0, 'con un rango malo no se intenta arrancar nada');
    sinForzar(() => assert.equal(arrancarEnUnPuerto(32767, 1, () => {}), 32767, 'el último puerto que sí se acepta'));
  });
});

describe('ninguna prueba levanta su PostgreSQL como antes', () => {
  const leer = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n');
  const sinComentarios = js => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  /* Las que levantan una base son las que llaman a initdb. Esta prueba lo nombra para buscarlas, y no cuenta. */
  const conBase = fs.readdirSync(__dirname).filter(f => /\.test\.js$/.test(f) && f !== path.basename(__filename))
    .filter(f => leer(f).includes("exe('initdb')"));

  test('se están mirando todas las que levantan una base', () => {
    assert.ok(conBase.length >= 31, 'solo encontré ' + conBase.length + ' pruebas con PostgreSQL');
  });

  test('cada arranque pasa por arrancarEnUnPuerto (o trae su propio reintento): ninguno queda a la suerte de un puerto', () => {
    const malas = [];
    for (const f of conBase) {
      const t = sinComentarios(leer(f));
      const arranques = [...t.matchAll(/'-w', 'start'\]/g)];
      if (!arranques.length) { malas.push(f + ': levanta una base y no encuentro dónde la arranca'); continue; }
      for (const a of arranques) {
        const antes = t.slice(Math.max(0, a.index - 600), a.index);
        const conAyuda = /arrancarEnUnPuerto\(\d+, \d+, p => execFileSync\(exe\('pg_ctl'\), \[[^;]*$/.test(antes);
        const conSuReintento = /for \(let intento = 0; intento < \d+[^{]*\{[\s\S]*$/.test(antes) && /catch \(e\)/.test(t.slice(a.index, a.index + 200));
        if (!conAyuda && !conSuReintento) malas.push(f + ': arranca PostgreSQL con un solo intento');
      }
      if (/puerto = \d+ \+ Math\.floor\(Math\.random\(\) \* \d+\);\s*\n\s*execFileSync\(exe\('(?:initdb|pg_ctl)'\)/.test(t)) malas.push(f + ': escoge el puerto a mano, una sola vez');
    }
    assert.deepEqual(malas, [], 'una prueba nueva de PostgreSQL arranca con: puerto = arrancarEnUnPuerto(desde, cuantos, p => execFileSync(exe(\'pg_ctl\'), […\'-p \' + p…], …), registro)');
  });

  test('la que usa la ayuda la pide de este archivo, le pasa dónde queda el registro, y su rango queda por debajo de 32768', () => {
    let conAyuda = 0;
    for (const f of conBase) {
      const t = sinComentarios(leer(f));
      if (!t.includes('arrancarEnUnPuerto(')) continue;
      conAyuda++;
      assert.ok(t.includes("const { arrancarEnUnPuerto } = require('./pg-de-prueba.js');"), f + ' usa la ayuda sin pedirla');
      assert.match(t, /'-w', 'start'\], \{ stdio: 'ignore' \}\), path\.join\(dir, 'pg\.log'\)\);/, f + ' no dice dónde queda el registro de PostgreSQL');
      assert.ok(/'-p ' \+ p \+ '/.test(t) && !/'-p ' \+ puerto \+ '/.test(t), f + ' arranca con un puerto que no es el del intento');
      const m = /arrancarEnUnPuerto\((\d+), (\d+), p =>/.exec(t);
      assert.ok(m, f + ': no leo su rango');
      assert.ok(Number(m[1]) >= 1024 && Number(m[1]) + Number(m[2]) <= TECHO, f + ': su rango (' + m[1] + ' + ' + m[2] + ') pasa de ' + TECHO);
    }
    assert.ok(conAyuda >= 31, 'solo ' + conAyuda + ' pruebas usan la ayuda');
  });

  test('ningún puerto de los que Windows y Linux reparten queda escrito en una prueba con PostgreSQL', () => {
    /* Los rangos viejos iban de 54200 a 60879. Uno escrito a mano en un psql o en un comentario viejo delata un arranque que se quedó atrás. */
    for (const f of conBase) {
      const t = sinComentarios(leer(f));
      const viejos = [...t.matchAll(/(?:puerto\s*=\s*|'-p ?'\s*,?\s*'?|-p )(5[4-9]\d{3}|6[0-2]\d{3})\b/g)].map(m => m[1]);
      assert.deepEqual(viejos, [], f + ' todavía nombra un puerto del rango que el sistema reparte');
    }
  });
});
