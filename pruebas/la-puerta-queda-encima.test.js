/* ============================================================================
 * LA PUERTA QUEDA ENCIMA DE TODO — 23 de diciembre de 2026
 *
 *   node --test pruebas/la-puerta-queda-encima.test.js
 *
 * A las 24 horas (o con «Salir ahora») la puerta del PIN tapa el CRM y deja quieto
 * lo de debajo. Eso solo sirve si de verdad queda ENCIMA: los visores del extracto y
 * de la historia laboral se pintaban en una capa más alta que ella, así que el
 * documento abierto seguía a la vista con la sesión cerrada, y ya ni se podía cerrar.
 *
 *   1. Ninguna capa del CRM pasa por encima de la puerta cerrada, salvo el aviso de
 *      «la página no cargó completa», que no lleva datos de nadie.
 *   2. Con la puerta puesta, la foto que estaba abierta queda debajo y quieta; y la
 *      que llega tarde de la nube, también.
 * ========================================================================== */
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { limpiar, leer } = require('./textos-de-pantalla');
const { abrirPanel } = require('./banco-panel');

const CRM = leer('panel/crm.html');
/* La altura a la que sube la puerta cuando la sesión se cierra con algo abierto. */
const PUERTA = Number((/gate\.style\.zIndex = '(\d+)'/.exec(CRM) || [])[1]);
/* Lo que sí va por encima, y por qué se puede. */
const AVISOS = [
  ['panel/crm.html', /caja\.style\.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:999999/, 'la página que no cargó completa: no lleva datos de nadie']
];
/* Los archivos que el CRM carga, leídos de él mismo. */
const SUYOS = ['panel/crm.html'].concat([...CRM.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"/g)]
  .map(m => (m[1].startsWith('../') ? m[1].slice(3) : 'panel/' + m[1])));

describe('ninguna capa pasa por encima de la puerta', () => {
  test('todas las capas del CRM y de sus piezas', () => {
    assert.ok(PUERTA > 10000, 'no encontré a qué altura sube la puerta'); assert.ok(SUYOS.length > 20, 'no leí las piezas del CRM');
    const malos = [], usados = new Set(); let capas = 0;
    SUYOS.forEach(f => limpiar(f, leer(f)).split('\n').forEach((l, i) => {
      [...l.matchAll(/z-index:\s*(\d+)|zIndex\s*=\s*'?(\d+)/g)].forEach(m => {
        capas++;
        if (Number(m[1] || m[2]) <= PUERTA) return;
        const k = AVISOS.findIndex(a => a[0] === f && a[1].test(l));
        if (k >= 0) return usados.add(k);
        malos.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 140));
      });
    }));
    assert.ok(capas > 10, 'no encontré las capas: la prueba no mide nada');
    assert.deepEqual(malos, [], 'con la sesión vencida, esto queda a la vista encima de la puerta (que es la ' + PUERTA + '):\n' + malos.join('\n'));
    AVISOS.forEach((a, i) => assert.ok(usados.has(i), 'sobra en AVISOS: ' + a[0] + ' ' + a[1]));
  });

  test('y la foto en grande sale encima del cuadro desde donde se abre', () => {
    const cuadro = Number(/\.modal\{[^}]*z-index:(\d+)/.exec(CRM)[1]);
    const foto = Number(/capa\.style\.cssText = '[^']*z-index:(\d+)/.exec(CRM)[1]);
    assert.ok(foto > cuadro && foto < PUERTA, 'cuadro ' + cuadro + ', foto ' + foto + ', puerta ' + PUERTA);
    ['panel/extractos-crm.js', 'panel/historia-laboral-crm.js'].forEach(f => {
      const z = Number(/fondo\.style\.cssText = '[^']*z-index:(\d+)/.exec(leer(f))[1]);
      assert.ok(z > cuadro && z < PUERTA, f + ': ' + z);
    });
  });
});

describe('con la puerta puesta', () => {
  const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const capa = n => Number(/z-index:(\d+)/.exec(String(n.style.cssText || ''))[1]);
  /* El banco guarda lo que se agrega a la página: aquí hace falta verlo. */
  function abrir() {
    const P = abrirPanel(), hijos = [];
    P.ctx.document.body.appendChild = n => { n.parentNode = P.ctx.document.body; hijos.push(n); return n; };
    P.ctx.document.body.removeChild = n => { hijos.splice(hijos.indexOf(n), 1); return n; };
    P.ctx.document.body.children = hijos;
    /* Cada pieza, la suya: el banco da siempre la misma. */
    P.ctx.document.createElement = () => ({ style: {}, inert: false, atr: {}, setAttribute(k, v) { this.atr[k] = v; }, removeAttribute(k) { delete this.atr[k]; },
      getAttribute(k) { return k in this.atr ? this.atr[k] : null; }, addEventListener() {}, appendChild(h) { h.parentNode = this; return h; } });
    P.ctx._foto = FOTO;
    return { P, hijos };
  }
  test('la foto que estaba abierta queda debajo y quieta', () => {
    const { P, hijos } = abrir();
    P.ev("mostrarFoto(_foto,'Cédula')");
    assert.equal(hijos.length, 1, 'no se abrió la foto');
    P.ev('taparLoDeDebajo()');
    assert.equal(hijos[0].inert, true, 'la foto sigue viva debajo de la puerta');
    assert.ok(capa(hijos[0]) < PUERTA);
    P.ev('destaparLoDeDebajo()');
    assert.notEqual(hijos[0].inert, true, 'al volver con el PIN, la foto quedó sin poderse cerrar');
  });
  test('la que llega tarde de la nube también queda debajo', () => {
    const { P, hijos } = abrir();
    P.ev('taparLoDeDebajo()'); P.ev("mostrarFoto(_foto,'Cédula')");
    assert.equal(hijos.length, 1); assert.ok(capa(hijos[0]) < PUERTA, 'la foto salió encima de la puerta');
  });
});
