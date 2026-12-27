/* ============================================================================
 * LAS FOTOS DEL SITIO DICEN LO DEL MOTOR — 26 de diciembre de 2026
 *
 *   node --test pruebas/las-fotos-dicen-lo-del-motor.test.js
 *
 * Desde hoy la página pública lleva cinco fotos de piezas que no existen, hechas con
 * herramientas/piezas/hornear.js: el celular de la portada, el de «Instalar la app», la
 * cédula, la escalera y las cinco columnas de «Lo que te construyes». Una foto tiene el
 * mismo problema de un video: NO SE CORRIGE SOLA. Los altos de las columnas SON cuentas
 * del motor; el día que cambie la garantía, la tabla de al lado diría una cosa y la
 * gráfica, otra. Aquí se cuidan cuatro cosas:
 *
 *   1. LAS COLUMNAS SON LAS DEL MOTOR, sus rótulos también, y cada uno está puesto sobre
 *      su columna.
 *   2. LAS FOTOS SE HICIERON CON LO DE HOY (medios/piezas.json), existen y pesan poco.
 *   3. EL PEDAZO DE PÁGINA CAE SOBRE EL VIDRIO: la caja y la matriz de la portada son las
 *      de la cámara con que se tomó la foto.
 *   4. EL CELULAR SE TOCA DE VERDAD: lo que se escoge queda guardado como lo guarda la
 *      calculadora, y si la calculadora no llega, la página no se daña.
 *
 * Lo que esto no dice: que se vean bien. Eso se miró en un navegador sin ventana, en diez
 * anchos, tocando cada botón donde caen sus letras.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITIO = require('./sitio-publico.js');
const H = require('../herramientas/piezas/hornear.js');
const { FOTOS, vidrio, rotulos } = require('../herramientas/piezas/escenas.js');
const COLUMNAS = require('../herramientas/piezas/columnas.json');
const M = require('../app/motor.js');
const CS = require('../app/calculadora-solicitud.js');

const cop = n => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const sinComentarios = html => html.replace(/<!--[\s\S]*?-->/g, ' ');
const PORTADA = SITIO.leer(SITIO.PORTADA), COMO = sinComentarios(SITIO.leer(SITIO.COMO_FUNCIONA));
const REHACER = 'Se arregla con: node herramientas/piezas/hornear.js faltan';

describe('1 · las cinco columnas son las cuentas del motor', () => {
  const motor = M.proyectarCrecimiento(100000, 100000, 5, 'bronce', { pideElCupo: true });

  test('los altos con que se hizo la foto son, peso a peso, los de la tabla que está debajo', () => {
    assert.deepEqual(COLUMNAS, motor.map(p => ({ pides: p.capital, garantia: p.garantia })),
      'cambió lo que calcula el motor: corrige herramientas/piezas/columnas.json. ' + REHACER);
    COLUMNAS.forEach((f, i) => assert.ok(COMO.includes('<tr><td>' + (i + 1) + 'º</td><td>' + cop(f.pides) + '</td><td>+' + cop(f.garantia - f.pides) + '</td><td class="gan">' + cop(f.garantia) + '</td></tr>'),
      'la fila ' + (i + 1) + ' de la tabla no es la de la gráfica'));
  });

  test('las dos cifras escritas son la primera y la última, y cada rótulo está sobre su columna', () => {
    const cerca = (dice, va, que) => assert.ok(Math.abs(Number(dice) - va) <= .3, que + ' está en ' + dice + ' % y su columna en ' + va.toFixed(1) + ' %');
    const R = rotulos(), cupos = [...COMO.matchAll(/<span class="cupo" style="left:([\d.]+)%;top:([\d.]+)%">([^<]+)<\/span>/g)];
    assert.deepEqual(cupos.map(m => m[3]), [cop(COLUMNAS[0].garantia), cop(COLUMNAS[4].garantia)]);
    [0, 4].forEach((c, i) => { cerca(cupos[i][1], R[c].izquierda, cupos[i][3]); cerca(cupos[i][2], R[c].arriba, cupos[i][3]); });
    const cuales = [...COMO.matchAll(/<span class="cual" style="left:([\d.]+)%">([^<]+)<\/span>/g)];
    assert.deepEqual(cuales.map(m => m[2]), ['1º', '2º', '3º', '4º', '5º']);
    cuales.forEach((m, i) => cerca(m[1], R[i].izquierda, m[2]));
  });

  test('quien no la ve oye las mismas dos cifras, y la cuenta entera sigue debajo', () => {
    const dice = /<div class="grafica" role="img" aria-label="([^"]+)">/.exec(COMO);
    assert.ok(dice, 'la gráfica se quedó sin su descripción');
    assert.deepEqual(dice[1].match(/\$[\d.]*\d/g), [cop(COLUMNAS[0].garantia), cop(COLUMNAS[4].garantia)]);
    assert.match(COMO, /<\/div>\s*<\/div>\s*<details class="desplegable">\s*<summary>Ver la cuenta, crédito por crédito<\/summary>\s*<div class="tabla-caja">\s*<table>/);
    /* La leyenda nombra las dos partes de cada columna. */
    assert.match(COMO, /<ul class="leyenda"><li>Lo que pides<\/li><li class="suma">Lo que te suma<\/li><\/ul>/);
  });
});

describe('2 · las fotos', () => {

  test('se hicieron con las piezas de hoy', () => {
    assert.deepEqual(H.faltan(), [], 'estas fotos se quedaron atrás: ' + H.faltan().join(', ') + '. ' + REHACER);
  });

  test('existen, son WebP del tamaño que dice la página y pesan poco', () => {
    let suman = 0;
    Object.keys(FOTOS).forEach(f => {
      const b = fs.readFileSync(path.join(SITIO.RAIZ, 'medios', f + '.webp')), F = FOTOS[f];
      assert.equal(b.slice(0, 4).toString('latin1') + b.slice(8, 16).toString('latin1'), 'RIFFWEBPVP8 ', f + ' no es una foto WebP');
      const ancho = b.readUInt16LE(26) & 0x3fff, alto = b.readUInt16LE(28) & 0x3fff;
      assert.deepEqual([ancho, alto], F.corte ? F.corte.slice(2) : [F.ancho, F.alto], f);
      assert.ok(b.length <= 45 * 1024, f + ' pesa ' + Math.round(b.length / 1024) + ' KB: se baja con los datos de quien entra');
      suman += b.length;
      const usa = SITIO.todas().flatMap(({ html }) => [...sinComentarios(html).matchAll(new RegExp('<img src="medios/' + f + '\\.webp" width="(\\d+)" height="(\\d+)" alt=""([^>]*)>', 'g'))]);
      assert.equal(usa.length, 1, f + ' va en una página, una vez');
      /* Con el tamaño escrito, la página no salta cuando la foto llega. */
      assert.deepEqual([Number(usa[0][1]), Number(usa[0][2])], [ancho, alto], f);
      /* Las que no están en la primera pantalla se piden al llegar a ellas. */
      if (f !== 'celular-app') assert.match(usa[0][3], /loading="lazy"/, f);
    });
    assert.ok(suman <= 150 * 1024, 'las cinco juntas pesan ' + Math.round(suman / 1024) + ' KB');
  });
});

describe('3 · el pedazo de página cae sobre el vidrio de la foto', () => {
  test('la caja y la matriz de la portada son las de la cámara', () => {
    const V = vidrio(), css = /\.vidrio\{[^}]*transform:matrix3d\(([^)]+)\)/.exec(PORTADA);
    assert.ok(css, 'no encontré la matriz del vidrio');
    const m = css[1].split(',').map(Number);
    assert.equal(m.length, 16);
    m.forEach((x, i) => assert.ok(Math.abs(x - V.matriz[i]) <= 1e-6 * Math.max(1, Math.abs(V.matriz[i])), 'el número ' + (i + 1) + ' de la matriz es ' + x + ' y la cámara dice ' + V.matriz[i] + ': node herramientas/piezas/hornear.js medidas'));
    assert.ok(PORTADA.includes('.fono img{position:absolute;left:0;top:0;width:550px;height:' + V.alto + 'px;'), 'la foto ya no mide 550 × ' + V.alto);
    assert.match(PORTADA, /\.vidrio\{position:absolute;left:0;top:0;width:300px;height:604px;[\s\S]*?transform-origin:0 0;/);
  });
});

/* ==========================================================================
 * 4. EL CELULAR SE TOCA — el guion de la portada, con un navegador de mentira.
 * ======================================================================== */
describe('4 · el celular de la portada se toca', () => {
  const GUION = [...sinComentarios(PORTADA).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(t => t.includes("getElementById('fono')"));

  /* La portada con lo justo: los diez enlaces, la cifra, la fecha y el botón. */
  function abrir({ guardado, sinCalculadora } = {}) {
    const almacen = {};
    if (guardado) almacen[CS.LLAVE] = JSON.stringify(guardado);
    const elem = atributos => {
      const oyen = {};
      return { atributos, textContent: '', className: '', getAttribute: k => k in atributos ? atributos[k] : null, setAttribute: (k, v) => { atributos[k] = v; },
        addEventListener: (q, f) => { oyen[q] = f; },
        toca: (q, ev) => { const e = Object.assign({ frenado: false, preventDefault() { e.frenado = true; } }, ev); if (oyen[q]) oyen[q](e); return e; } };
    };
    const opciones = [...sinComentarios(PORTADA).matchAll(/<a href="cuanto-cuesta\.html#pedir" data-(monto|dias)="(\d+)"/g)].map(m => elem({ ['data-' + m[1]]: m[2] }));
    const cifra = elem({}), cuando = elem({}), pedir = elem({});
    const caja = { querySelector: s => ({ output: cifra, '.cuando': cuando, '.pedir': pedir })[s], querySelectorAll: s => { assert.equal(s, '[data-monto],[data-dias]'); return opciones; } };
    const w = { document: { getElementById: id => id === 'fono' ? caja : null },
      localStorage: { getItem: k => k in almacen ? almacen[k] : null, setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; } } };
    w.window = w;
    if (!sinCalculadora) w.CalculadoraSolicitud = CS;
    vm.runInContext(GUION, vm.createContext(w));
    const cual = (que, vale) => opciones.find(o => o.atributos['data-' + que] === String(vale));
    return { opciones, cifra, cuando, pedir, almacen, cual, prendidas: () => opciones.filter(o => o.className === 'si').map(o => o.atributos),
      pedido: () => almacen[CS.LLAVE] ? JSON.parse(almacen[CS.LLAVE]) : null };
  }

  test('abre en $300.000 a un mes, con la fecha de verdad, y no guarda nada hasta que alguien toque', () => {
    const P = abrir();
    assert.equal(P.opciones.length, 10);
    assert.equal(P.cifra.textContent, '$300.000');
    assert.equal(P.cuando.textContent, 'para pagar el ' + CS.fechaLarga(CS.fechaEn(30)).replace(/ de \d{4}$/, ''));
    assert.match(P.cuando.textContent, /^para pagar el (lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d{1,2} de [a-z]+$/);
    assert.deepEqual(P.prendidas().map(a => a['data-monto'] || a['data-dias']), ['300000', '30']);
    P.opciones.forEach(o => assert.equal(o.atributos.role, 'button'));
    assert.equal(P.pedido(), null, 'guardó un pedido que nadie escogió');
  });

  test('cada monto y cada plazo queda escrito, prendido y guardado como lo lee el registro', () => {
    const P = abrir();
    P.opciones.forEach(o => {
      const antes = P.pedido() || { monto: 300000, dias: 30 };
      const e = o.toca('click'), { 'data-monto': monto, 'data-dias': dias } = o.atributos;
      assert.equal(e.frenado, true, 'el toque se va a la calculadora en vez de escoger');
      const g = P.pedido();
      assert.equal(g.monto, monto ? Number(monto) : antes.monto);
      assert.equal(g.dias, dias ? Number(dias) : antes.dias);
      assert.equal(g.fecha, CS.fechaEn(g.dias));
      /* Y así lo encuentran «Cuánto cuesta» y el registro, que lo leen con esta misma función. */
      assert.deepEqual(CS.leerGuardado(), { monto: g.monto, dias: g.dias });
      assert.equal(P.cifra.textContent, CS.pesos(g.monto));
      assert.deepEqual(P.prendidas().map(a => Number(a['data-monto'] || a['data-dias'])), [g.monto, g.dias]);
      assert.equal(o.atributos['aria-pressed'], 'true');
    });
    /* La barra espaciadora escoge, y no baja la página; las demás teclas no hacen nada. */
    const o = P.cual('monto', 500000);
    assert.equal(o.toca('keydown', { key: 'Tab' }).frenado, false);
    assert.notEqual(P.pedido().monto, 500000);
    assert.equal(o.toca('keydown', { key: ' ' }).frenado, true);
    assert.equal(P.pedido().monto, 500000);
  });

  test('encuentra puesto lo que se escogió en la calculadora, aunque no sea uno de sus atajos', () => {
    const P = abrir({ guardado: { monto: 1250000, fecha: CS.fechaEn(45), dias: 45, t: Date.now() } });
    assert.equal(P.cifra.textContent, '$1.250.000');
    assert.deepEqual(P.prendidas(), [], 'prendió un atajo que no es');
    P.cual('dias', 15).toca('click');
    assert.equal(P.pedido().monto, 1250000, 'al cambiar el plazo se perdió el monto');
    assert.equal(P.pedido().dias, 15);
  });

  test('el botón rojo guarda lo que se está viendo y deja que el enlace siga al registro', () => {
    const P = abrir();
    assert.equal(P.pedir.toca('click').frenado, false, 'el botón ya no lleva al registro');
    assert.deepEqual([P.pedido().monto, P.pedido().dias], [300000, 30]);
  });

  test('si la calculadora no llegó, no se daña nada: las cifras siguen siendo enlaces', () => {
    const P = abrir({ sinCalculadora: true });
    assert.equal(P.cual('monto', 100000).toca('click').frenado, false);
    assert.equal(P.cual('monto', 100000).atributos.role, undefined);
    assert.deepEqual(P.almacen, {});
  });
});
