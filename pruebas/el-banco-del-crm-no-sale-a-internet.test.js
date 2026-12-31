/* ============================================================================
 * EL BANCO DEL CRM NO SALE A INTERNET — 31 de diciembre de 2026
 *
 *   node --test pruebas/el-banco-del-crm-no-sale-a-internet.test.js
 *
 * La v201 salió roja en GitHub y verde en el computador, tres veces seguidas. La
 * página estaba bien: era el banco. app/chat.js entra con `require`, y ahí su
 * `fetch` es el de Node, no el de la página de mentira. Desde la v201 el CRM
 * pregunta por el chat al entrar, así que 19 archivos de pruebas salían a buscar
 * una dirección inventada en internet, y lo que decía la pantalla dependía de si
 * el «no existe» volvía antes o después de mirarla.
 * ==========================================================================*/
'use strict';

const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');

/* Va ANTES del banco: él guarda cuál es la red de verdad cuando lo cargan. */
const DE_NODE = globalThis.fetch, salieron = [];
const deVerdad = u => { salieron.push(String(u)); return new Promise(() => {}); };
globalThis.fetch = deVerdad;
after(() => { globalThis.fetch = DE_NODE; });

const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const contesta = x => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(x), text: () => Promise.resolve(JSON.stringify(x)) });
async function entrar(red) {
  const pedidos = [], P = abrirPanel({ red: red && ((u, c) => { pedidos.push(u.split('/').pop()); return red(u, c); }) });
  P.cargarCartera({ socios: [], prestamos: [], config: { negocio: 'Tu Garantía', pin: '482915' } });
  P.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: 'clave-de-prueba-larga' });
  P.ev('document.getElementById("pinInput").value = "482915"'); P.ev('entrar()'); await asentar(20);
  return { P, pedidos, chat: () => P.ev('_convsEstado'), pie: () => String(P.elems.avisoPie.innerHTML) };
}

describe('el banco del CRM', () => {
  test('el chat pregunta por la nube de mentira de esa página, y la pantalla dice lo que ella contestó', async () => {
    const T = await entrar(() => contesta([]));
    assert.ok(T.pedidos.includes('chat_conversaciones'), 'al entrar no preguntó por el chat: ' + T.pedidos.join(', '));
    assert.equal(T.chat(), 'ok'); assert.match(T.pie(), /Pregunto cada 45 segundos/); assert.deepEqual(salieron, []);
  });
  test('sin nube de mentira contesta que no hay red, y no la busca afuera', async () => {
    const T = await entrar(null);
    assert.equal(T.chat(), 'error', 'se quedó esperando a alguien de afuera'); assert.match(T.pie(), /No pude preguntarle a la nube/); assert.deepEqual(salieron, []);
  });
  test('cada página de mentira habla con la suya: dos abiertas a la vez no se cruzan', async () => {
    const A = await entrar(() => contesta([])), B = await entrar(() => Promise.reject(new TypeError('Failed to fetch')));
    assert.equal(A.chat(), 'ok'); assert.equal(B.chat(), 'error'); assert.deepEqual(salieron, []);
  });
  test('la prueba que cambia la red a propósito sigue mandando', async () => {
    const otras = []; globalThis.fetch = u => { otras.push(String(u).split('/').pop()); return contesta([]); };
    try { const T = await entrar(() => contesta([])); assert.ok(otras.includes('chat_conversaciones')); assert.equal(T.chat(), 'ok'); } finally { globalThis.fetch = deVerdad; }
  });
});
