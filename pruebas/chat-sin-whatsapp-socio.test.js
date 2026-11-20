/* ============================================================================
 * EL CHAT DE LA APP DEL SOCIO NO MANDA A WHATSAPP — 20 de noviembre de 2026
 *
 * Joan: «en estos momentos el chat de tu garantía no funciona». La base
 * contestaba bien (las funciones del chat existen y piden sesión). Lo que vio
 * fue app/socio.html —la app que abre el APK de los clientes— en «👁 Ver la
 * app como la ve él», desde el CRM: ahí el chat se apaga a propósito (escribir
 * saldría como si fuera el cliente), pero la lámina decía «estás viendo tus
 * datos guardados» y ofrecía «Escribir por WhatsApp» a SU número personal. Un
 * chat apagado sin decir por qué y con un WhatsApp al lado es, para quien lo
 * mira, un chat roto.
 *
 * Decisión de Joan (20-nov): en lugar del WhatsApp, al cliente «Entra con tu
 * celular y contraseña para chatear»; a él, en Ver como, «tú le contestas en
 * el CRM → 💬 Chat». Su número sale de esa pantalla (ya había salido de play/
 * el 21-sep: «nada de compartir mi numero»).
 *
 * Estas pruebas ARRANCAN socio.html entera (pruebas/banco-socio.js), no leen
 * su texto: que la lámina diga lo correcto depende de qué origen tiene la
 * cuenta abierta, y eso solo se ve entrando.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirSocio, RAIZ } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');
const VC = require('../app/ver-como.js');

const SOCIO = fs.readFileSync(path.join(RAIZ, 'app', 'socio.html'), 'utf8');
const sinComentarios = t => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

function cartera() {
  return { socios: [{ id: 'C1', numero: 7, nombre: 'Ana Comparte', cedula: '52111222', telefono: '3005556666' }],
           prestamos: [] };
}

/* Joan toca «👁 Ver la app como la ve él» en el CRM: el pase de un solo uso
   (app/ver-como.js) abre la ficha con origen 'panel'. */
async function verComo(o) {
  const local = { joan_socios_v1: JSON.stringify(cartera()) };
  const pase = VC.crear({ setItem: (k, v) => { local[k] = v; } }, 'C1', Date.now());
  const A = abrirSocio(Object.assign({ hash: '#v=' + pase, local }, o || {}));
  await asentar();
  assert.ok(A.visible('pCuenta'), 'el pase no abrió la cuenta');
  assert.equal(A.ev('S.origen'), 'panel');
  return A;
}

describe('el chat sin sesión dice dónde SÍ hay chat, y nunca manda a WhatsApp', () => {

  test('Joan en «Ver como»: le contestas en el CRM, en 💬 Chat, con el nombre del cliente', async () => {
    const A = await verComo();
    assert.equal(A.ev('chatDisponible()'), false, 'Joan mirando la app podría escribir como el cliente');
    const h = A.ev('vistaChat()');
    assert.match(h, /como la ve <b>Ana Comparte<\/b>/, 'no dice de quién es la app que está mirando');
    assert.match(h, /en el CRM, en <b>💬 Chat<\/b>/, 'no dice dónde se contesta');
    assert.match(h, /saldría a su nombre/, 'no dice por qué desde aquí no se escribe');
    assert.doesNotMatch(h, /wa\.me|whatsapp/i, 'sigue mandando a WhatsApp');
    assert.doesNotMatch(h, /datos guardados/, 'le dice a Joan la frase del cliente sin sesión');
    assert.doesNotMatch(h, /<textarea|chatEnviar/, 'Joan podría escribir como el cliente');
    assert.doesNotMatch(h, /salir\(\)/, 'a Joan no se le ofrece «Entrar»: no es su cuenta');
  });

  test('el nombre del cliente se pinta escapado', async () => {
    const A = await verComo();
    A.ev('S.nombre = \'<img src=x onerror="alert(1)">\'');
    const h = A.ev('vistaChat()');
    assert.doesNotMatch(h, /<img/, 'el nombre entró como HTML');
    assert.match(h, /&lt;img/);
  });

  test('el cliente sin sesión (el enlace congelado): «Entrar con mi celular» lo lleva a la puerta', async () => {
    const A = await verComo();
    A.ev('S.origen = \'enlace\'; S.deEnlace = true;');
    const h = A.ev('vistaChat()');
    assert.match(h, /entra con tu celular y tu contraseña/);
    assert.match(h, /onclick="salir\(\)">Entrar con mi celular</, 'no hay botón para ir a entrar');
    assert.doesNotMatch(h, /wa\.me|whatsapp/i, 'sigue mandando a WhatsApp');
    assert.doesNotMatch(h, /CRM/, 'al cliente le habla del CRM de Joan');
    /* El botón hace lo que dice: suelta la cuenta y deja la puerta a la vista. */
    A.ev('salir()');
    assert.ok(A.visible('pEntrar'), 'el botón no llevó a «Entrar»');
    assert.ok(!A.visible('pCuenta'), 'la cuenta del enlace siguió a la vista');
  });

  test('si chat.js no llegó: reabrir la app, sin WhatsApp', async () => {
    const A = await verComo({ sin: ['chat.js'] });
    A.ev('S.origen = \'enlace\';');
    const h = A.ev('vistaChat()');
    assert.match(h, /No cargó una parte de la app/);
    assert.doesNotMatch(h, /wa\.me|whatsapp/i, 'sigue mandando a WhatsApp');
  });

  test('en el código de la lámina no queda ningún enlace a wa.me ni el número del negocio', () => {
    const i = SOCIO.indexOf('function chatNoDisponible()');
    const f = SOCIO.indexOf('function chatPintar()');
    assert.ok(i > 0 && f > i, 'no encontré la lámina del chat');
    const lamina = sinComentarios(SOCIO.slice(i, f));
    assert.doesNotMatch(lamina, /wa\.me|NEGOCIO_OFICIAL|negocio\.whatsapp/,
      'la lámina del chat volvió a armar un WhatsApp');
  });
});
