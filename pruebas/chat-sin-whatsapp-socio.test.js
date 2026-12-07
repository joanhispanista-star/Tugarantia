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
    /* El botón del cliente sin sesión suelta lo guardado en el teléfono: en el
       computador de Joan, tocarlo le borraría lo suyo. Se busca por las tres
       formas que ha tenido. */
    assert.doesNotMatch(h, /entrarSinElEnlace\(\)|salir\(\)|Entrar con mi celular/, 'a Joan no se le ofrece «Entrar»: no es su cuenta');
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
    /* El botón pasa por entrarSinElEnlace(), que es donde está escrito por
       qué hace lo que hace (ver la prueba de abajo). */
    assert.match(h, /onclick="entrarSinElEnlace\(\)">Entrar con mi celular</, 'no hay botón para ir a entrar');
    assert.doesNotMatch(h, /wa\.me|whatsapp/i, 'sigue mandando a WhatsApp');
    assert.doesNotMatch(h, /CRM/, 'al cliente le habla del CRM de Joan');
  });

  /* 2-dic-2026 (revisión de la v174, tres vueltas) — el enlace no trae el
     celular de su dueño: la app no sabe quién tiene el teléfono. Recargar
     abría la sesión guardada fuera de quien fuera; mostrar «Entrar» sin
     soltarla también, por otro camino (la actualización automática recarga
     en esa puerta, y Chrome al descartar la pestaña). Por eso el botón suelta
     lo guardado, como «Salir» (ver entrarSinElEnlace en socio.html). */
  test('«Entrar con mi celular» suelta el enlace y lo guardado en el teléfono, y muestra «Entrar»', async () => {
    const A = await verComo();
    A.ev('S.origen = \'enlace\'; S.deEnlace = true; location.hash = \'#d=una-foto\';');
    A.ev('localStorage.setItem(\'socio_cuenta\', \'LA-DE-ESTE-TELEFONO\');' +
         'localStorage.setItem(\'play_cuenta_abierta\', \'LA-DE-PLAY\');' +
         'localStorage.setItem(\'play_celular_recordado\', \'3001112222\');' +
         'sessionStorage.setItem(\'play_sesion\', \'LA-DE-PLAY-EN-ESTA-PESTANA\');' +
         'var __recargas = 0; location.reload = function () { __recargas++; };');
    /* Alguien que tenía su cuenta abierta en esta pestaña y abrió el enlace
       encima: su reloj del chat seguiría preguntando. */
    A.ev('var __latido = \'\'; LATIDO = { parar: function (por) { __latido = por; } };');
    A.ev('entrarSinElEnlace()');
    assert.ok(A.visible('pEntrar'), 'no muestra la puerta de «Entrar»');
    assert.ok(!A.visible('pCuenta'), 'sigue a la vista la foto del enlace');
    assert.equal(A.ev('S'), null, 'la foto del enlace se quedó en la memoria de la app');
    assert.equal(A.ev('SESION'), null, 'en la puerta quedó una sesión en memoria');
    assert.equal(A.ev('__latido'), 'cerrada', 'el reloj del chat de la cuenta de antes no se paró');
    assert.equal(A.ev('LATIDO'), null, 'en la puerta sigue latiendo el chat de una cuenta');
    assert.equal(A.ev('__recargas'), 0, 'recargó: arrancaría con la sesión guardada, sea de quien sea');
    assert.equal(A.ev('location.hash'), '', 'el # del enlace se quedó: la app volvería a abrir la foto');
    assert.equal(A.ev('localStorage.getItem(\'socio_cuenta\')'), null,
      'la sesión guardada se quedó: una recarga en la puerta la abriría para quien tenga el teléfono');
    assert.equal(A.ev('localStorage.getItem(\'play_cuenta_abierta\')'), null,
      'la cuenta abierta de play/ se quedó: «Registrarme» la abriría en vez del registro');
    assert.equal(A.ev('localStorage.getItem(\'play_celular_recordado\')'), null, 'se quedó el celular que recuerda play/');
    assert.equal(A.ev('sessionStorage.getItem(\'play_sesion\')'), null,
      'la sesión de play/ de esta pestaña se quedó: el arranque la adopta sin contraseña');
  });

  /* La prueba que importa: lo que pase DESPUÉS de la puerta. Cualquier recarga
     (la de la actualización automática, la de Chrome al volver de WhatsApp, o
     un dedo) arranca la app con la misma dirección y lo que quede guardado.
     Con la sesión de OTRA persona en el teléfono, no puede abrirse su cuenta. */
  test('después de «Entrar con mi celular», recargar no abre la cuenta guardada de otra persona', async () => {
    const AHORA = Date.parse('2026-12-02T15:00:00Z');
    const PAQUETE = { garantia: { total: 145000, acumulada: 145000 }, creditos: [], respaldados: [],
      socio: { codigo: 'CL-0007' }, perfil: { datos: {} }, referidos: { total: 0, pagaron: 0, lista: [] } };
    /* La sesión guardada de Adriana, con su paquete de la última vez. */
    const SESION_A = JSON.stringify({ access_token: 'token-de-A', refresh_token: 'r', expira_en: AHORA + 3600000,
      celular: '3001112222', paquete: { nombre: 'Adriana Dueña', datos: PAQUETE, actualizado_en: '2026-12-01T10:00:00Z',
        origen: 'nube', cedula: '3001112222' } });
    /* Y la que play/ deja en la pestaña cuando Adriana entra por ahí: el
       arranque la adopta sin contraseña (SS.deSesionDePlay). */
    const PLAY_A = JSON.stringify({ access_token: 'token-play-de-A', refresh_token: 'r', expires_at: AHORA / 1000 + 3600,
      user: { email: '573001112222@tugarantia.net' } });
    /* El enlace congelado de Bruno. */
    const HASH_B = '#d=' + Buffer.from(JSON.stringify({ n: 'Bruno Enlace', f: '2026-12-01T10:00:00Z', d: PAQUETE }))
      .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const arrancar = (hash, local, sesion) => {
      const X = abrirSocio({ hash, local, sesion, ahora: AHORA });
      return asentar(16).then(() => X);
    };

    /* Sin tocar el botón, cada una de las dos sí se abre al recargar sin el #:
       así se sabe que la prueba de abajo mira algo de verdad. */
    const control = await arrancar('', { socio_cuenta: SESION_A }, {});
    assert.ok(control.visible('pCuenta'), 'el banco no abre una sesión guardada: la prueba no probaría nada');
    assert.equal(control.elem('uNombre').textContent, 'Adriana Dueña');
    const controlPlay = await arrancar('', {}, { play_sesion: PLAY_A });
    assert.notEqual(controlPlay.ev('SESION'), null, 'el banco no adopta la sesión de play/: la prueba no probaría nada');

    const B = await arrancar(HASH_B, { socio_cuenta: SESION_A }, { play_sesion: PLAY_A });
    assert.equal(B.ev('S && S.origen'), 'enlace');
    assert.equal(B.ev('S.nombre'), 'Bruno Enlace');
    B.ev('entrarSinElEnlace()');
    await asentar(16);
    /* La recarga arranca con TODO lo que quedó guardado (el localStorage y el
       sessionStorage de la pestaña, que una recarga conserva), no con una lista. */
    const R = await arrancar(B.loc.hash, Object.assign({}, B.local.d), Object.assign({}, B.sesion.d));
    assert.ok(!R.visible('pCuenta'), 'la recarga abrió una cuenta sin que nadie escribiera la contraseña');
    assert.notEqual(R.elem('uNombre').textContent, 'Adriana Dueña', 'la recarga abrió la cuenta de Adriana');
    assert.equal(R.ev('SESION'), null, 'la recarga adoptó una sesión sin contraseña');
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
