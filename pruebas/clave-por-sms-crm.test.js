'use strict';
/* ==========================================================================
 * LA CONTRASEÑA QUE SE CAMBIÓ CON UN CÓDIGO, EN EL CRM — 22-dic-2026
 *
 *   node --test pruebas/clave-por-sms-crm.test.js
 *
 * Desde la v188 el cliente que olvidó la contraseña pone otra sin esperar a
 * Joan. Eso abre una puerta que antes no había: con el código entra quien tenga
 * su línea, o a quien él se lo haya dado, y ya adentro pide plata a su nombre.
 * Lo que cuidan estas pruebas, con el CRM de verdad (banco-panel.js) y una nube
 * de mentira (claves_por_sms_joan):
 *
 *   1. JOAN LO SABE ANTES DE GIRAR: en la solicitud, en la ficha y al desembolsar.
 *   2. SI UN CÓDIGO NO SALIÓ, SE DICE. Esa persona espera un mensaje que no va a
 *      llegar, y Cocom contesta 200 aunque no haya saldo.
 * Los nombres, números y cédulas son de mentira.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { TECNICO } = require('./textos-de-pantalla.js');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const CLAVE = 'clave-de-prueba-bien-larga';
const AHORA = '2026-12-22T15:00:00-05:00';
const antes = h => new Date(new Date(AHORA).getTime() - h * 3600000).toISOString();
const texto = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const CARTERA = {
  socios: [
    { id: 'C1', numero: 7, nombre: 'Adriana Prueba', cedula: '52111222', telefono: '3001112222', whatsappIgual: true,
      referencia: { nombre: '', telefono: '' }, gestiones: [], cuentaJunta: { celular: '3001112222', fecha: '2026-10-07' } },
    { id: 'C2', numero: 8, nombre: 'Bruno Prueba', cedula: '52111333', telefono: '3003334444', whatsappIgual: true,
      referencia: { nombre: '', telefono: '' }, gestiones: [] }
  ],
  prestamos: [], config: { negocio: 'Tu Garantía' }
};
const CREADA = '2026-12-21T15:00:00Z', PAGA = '2027-01-20';
/* Lo que pidió y aceptó, ya junta con su ficha: lista para desembolsar. */
const pedido = o => Object.assign({ id: 's1', nombre: 'Adriana Prueba', cedula: '52111222', celular: '3001112222', estado: 'aceptada',
  app: 'tugarantia', origen: 'nube', capital: 300000, pedido_monto: 300000, producto: 'quincenal', fecha_corte: PAGA, aceptada_en: CREADA,
  pedido: { origen: 'play', capital: 300000, fecha_pago: PAGA, dias: 30 }, datos: {},
  contrapropuesta: { capital: 300000, costo: 60000, total: 360000, fecha_pago: PAGA, dias: 30, costo_pct: 20, texto: '', por: 'joan', creada_en: CREADA,
    condiciones: { version: '2026-10-22', aceptadas_en: CREADA, lineas: [{ clave: 'recibes', k: 'Recibes', v: '$300.000' }], tope_mora: null,
      base: { capital: 300000, total: 360000, fecha_pago: PAGA, creada_en: CREADA } } },
  destino_desembolso: { medio: 'nequi', numero: '3001112222', es_mia: true, propuesta: CREADA } }, o);
const DE_BRUNO = pedido({ id: 's2', nombre: 'Bruno Prueba', cedula: '52111333', celular: '3003334444' });
const BIEN = { encendido: true, mandados: 6, salieron: 6, rechazados: 0, ultimo_rechazo: null };
const cambio = (h, celular) => ({ celular: celular || '3001112222', en: antes(h) });

async function montar(o) {
  o = o || {};
  const vistas = [];
  const resp = (status, cuerpo) => ({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(JSON.stringify(cuerpo)), json: () => Promise.resolve(cuerpo) });
  const sms = () => (o.sms === null ? resp(404, { message: 'no existe' })
    : resp(200, { ok: true, cambios: o.cambios || [], envios: Object.assign({}, BIEN, o.envios) }));
  const red = (url, cfg) => {
    const fn = (/\/rpc\/([a-z_]+)$/.exec(url) || [])[1];
    vistas.push({ fn, c: cfg && cfg.body ? JSON.parse(cfg.body) : null });
    if (fn === 'claves_por_sms_joan' && o.sms === 'corte') return Promise.reject(new TypeError('Failed to fetch'));
    if (fn === 'claves_por_sms_joan' && o.sms === 'nunca') return new Promise(() => {});
    if (fn === 'claves_por_sms_joan') return Promise.resolve(sms());
    if (fn === 'listar_ayudas_clave') return Promise.resolve(resp(200, []));
    if (fn === 'listar_solicitudes_abiertas') return Promise.resolve(resp(200, o.solicitudes || [pedido(), DE_BRUNO]));
    if (fn === 'marcar_solicitud') return Promise.resolve(resp(200, { ok: true }));
    return Promise.resolve(resp(404, { message: 'no existe' }));
  };
  const P = abrirPanel({ red, ahora: AHORA });
  P.almacen.joan_socios_sb = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: CLAVE });
  P.cargarCartera(JSON.parse(JSON.stringify(CARTERA)));
  P.ctx.open = () => {};
  const preguntas = [];
  P.ctx.confirm = m => { preguntas.push(String(m)); return o.responde ? o.responde(String(m)) : true; };
  if (o.antes) o.antes(P);
  P.ev('traerSolicitudes(true)');
  await asentar();
  return { P, preguntas, a: fn => vistas.filter(v => v.fn === fn) };
}
const filaDe = (P, id) => (P.elems.bandeja.innerHTML.split('<tr').find(t => t.includes("'" + id + "'")) || '');
const ficha = (P, id) => { P.ev("verCliente('" + id + "')"); return texto(P.elems.mBody.innerHTML); };
const creditos = P => JSON.parse(P.ev('JSON.stringify(DB.prestamos)'));
const LO_DICE = /Contraseña nueva por mensaje/;

/* ======================================================================== */
describe('1 · Joan lo sabe antes de girar la plata', () => {

  test('la solicitud lo dice, con hace cuánto y qué hacer; la de quien no la cambió, no', async () => {
    const { P } = await montar({ cambios: [cambio(2)] });
    assert.match(texto(filaDe(P, 's1')), /Contraseña nueva por mensaje, hace 2 h\. Llama a su número antes de girar/);
    assert.doesNotMatch(filaDe(P, 's2'), LO_DICE);
  });

  test('también si la solicitud llega con la cédula y sin el celular', async () => {
    const { P } = await montar({ cambios: [cambio(2)], solicitudes: [pedido({ celular: '' })] });
    assert.match(filaDe(P, 's1'), LO_DICE);
  });

  test('pasada una semana ya no avisa: un aviso que nunca se quita se deja de leer', async () => {
    const { P, preguntas } = await montar({ cambios: [cambio(7 * 24 + 1)] });
    assert.doesNotMatch(filaDe(P, 's1'), LO_DICE);
    assert.doesNotMatch(ficha(P, 'C1'), /código por mensaje/);
    P.ev("crearDesdeSolicitud('s1')");
    assert.equal(preguntas.filter(p => /código por mensaje/.test(p)).length, 0);
  });

  test('su ficha dice el día, la hora y a qué número llamar', async () => {
    const { P } = await montar({ cambios: [cambio(2)] });
    const h = ficha(P, 'C1');
    assert.match(h, /Puso una contraseña nueva con un código por mensaje/);
    assert.match(h, /22 de dic/); assert.match(h, /hace 2 h/);
    assert.match(h, /300 111 2222/, 'no dice a qué número llamar');
    assert.doesNotMatch(ficha(P, 'C2'), /código por mensaje/);
  });

  test('si la nube contesta con la ficha ya abierta, aparece sin cerrarla', async () => {
    const cambios = [];
    const { P } = await montar({ cambios });
    ficha(P, 'C1');
    assert.equal(P.elems.fichaClaveSms.innerHTML, '');
    cambios.push(cambio(0.1));
    P.ev('_clavesSmsEn = 0; traerAyudas(true)');
    await asentar();
    assert.match(texto(P.elems.fichaClaveSms.innerHTML), /Puso una contraseña nueva con un código por mensaje/);
  });

  test('en el celular que solo mira, también: desde ahí se contesta el chat', async () => {
    const { P } = await montar({ cambios: [cambio(2)] });
    P.ctx.CrmRemoto = { activo: () => true };
    assert.match(ficha(P, 'C1'), /Puso una contraseña nueva con un código por mensaje/);
  });

  test('antes de desembolsar pregunta; con «Cancelar» no registra nada', async () => {
    const { P, preguntas } = await montar({ cambios: [cambio(2)], responde: () => false });
    P.ev("crearDesdeSolicitud('s1')");
    assert.equal(preguntas.length, 1);
    assert.match(preguntas[0], /Adriana Prueba puso una contraseña nueva con un código por mensaje hace 2 h/);
    assert.match(preguntas[0], /llama al 300 111 2222/);
    assert.match(preguntas[0], /No le digas tú las cifras/);
    assert.deepEqual(creditos(P), []);
  });

  test('y si Joan ya habló con su cliente, sigue como siempre', async () => {
    const { P, preguntas } = await montar({ cambios: [cambio(2)] });
    P.ev("crearDesdeSolicitud('s1')");
    assert.match(preguntas[1], /Crear el crédito de Adriana Prueba/);
    assert.equal(creditos(P).length, 1);
  });

  test('si la nube no contestó, tampoco se calla: con plata de por medio, no saber no es un «no»', async () => {
    for (const [sms, porque] of [['corte', /No hubo conexión con la nube/], ['nunca', /La nube todavía no me contesta/]]) {
      const { P, preguntas } = await montar({ sms, responde: () => false });
      P.ev("crearDesdeSolicitud('s1')");
      assert.match(preguntas[0], /No sé si Adriana Prueba cambió su contraseña hace poco/, sms);
      assert.match(preguntas[0], porque);
      assert.deepEqual(creditos(P), []);
    }
  });

  test('si a la base le falta la función, no pregunta: sin ella nadie ha podido cambiarla con un código', async () => {
    const { P, preguntas } = await montar({ sms: null });
    P.ev("crearDesdeSolicitud('s1')");
    assert.match(preguntas[0], /Crear el crédito de Adriana Prueba/);
    assert.equal(creditos(P).length, 1);
  });

  test('con el cliente al lado no pregunta: Joan lo está viendo', async () => {
    const { P, preguntas } = await montar({ sms: 'corte', solicitudes: [pedido({ id: 's3', nombre: 'Bruno Prueba',
      cedula: '3105550000', celular: '3105550000', cuenta_sin_juntar: true, registro_id: 41 })] });
    P.ev("crearDesdeSolicitud('s3', 'C2', { enPersona: true })");
    assert.equal(preguntas.filter(p => /contraseña/.test(p)).length, 0, preguntas.join(' | '));
    assert.equal(creditos(P).length, 1);
  });

  test('un préstamo con garantía pasa por la misma pregunta', async () => {
    const { P } = await montar({ cambios: [cambio(2)], responde: () => false,
      solicitudes: [pedido({ producto: 'respaldado', contrapropuesta: null, origen: 'pegada', tasa: 0.03 })] });
    P.ev("_solicitudes = [Object.assign(_solicitudes[0], { origen: 'pegada' })]; window._abrio = 0; nuevoRespaldado = () => { window._abrio++; }");
    P.ev("crearDesdeSolicitud('s1')");
    assert.equal(P.ev('window._abrio'), 0, 'abrió el préstamo sin preguntar');
  });
});

/* ======================================================================== */
describe('2 · si un código no salió, se dice', () => {
  const NO_SALIO = que => ({ mandados: 4, salieron: 1, rechazados: 3, ultimo_rechazo: { celular: '3001112222', en: antes(2), que } });
  const tablero = P => texto((P.elems.avisoCodigosSms || {}).innerHTML);

  test('el Tablero dice a quién, por qué en palabras de acá, y lleva a su ficha', async () => {
    const { P } = await montar({ envios: NO_SALIO('rechazado: REJECTED_NOT_ENOUGH_CREDITS') });
    assert.match(tablero(P), /Adriana Prueba/); assert.match(tablero(P), /hace 2 h/);
    assert.match(tablero(P), /tu cuenta de Cocom se quedó sin saldo/);
    assert.doesNotMatch(tablero(P), /REJECTED/);
    assert.match(tablero(P), /Recárgala\. Van 3 esta semana\. Puede que siga esperando/);
    assert.doesNotMatch(tablero(P), /vuelve a intentarlo/i, 'el código no lo manda Joan: no hay nada que volver a intentar');
    assert.match(P.elems.avisoCodigosSms.innerHTML, /onclick="verCliente\('C1'\)"/, 'ahí está el botón para darle una clave');
  });

  test('el nombre lo escribió el cliente al registrarse: se muestra como texto, no se ejecuta', async () => {
    const { P } = await montar({ envios: NO_SALIO('rechazado: HTTP 401'), antes: Q => Q.ev("DB.socios[0].nombre = '<img src=x onerror=alert(1)>'") });
    assert.match(P.elems.avisoCodigosSms.innerHTML, /&lt;img/);
    assert.doesNotMatch(P.elems.avisoCodigosSms.innerHTML, /<img/);
  });

  test('la llave que ya no sirve y Cocom sin contestar también se entienden', async () => {
    assert.match(tablero((await montar({ envios: NO_SALIO('rechazado: HTTP 401') })).P), /la llave de Cocom que está guardada ya no sirve/);
    for (const que of ['error: Timeout of 20000 ms reached', 'rechazado: HTTP sin respuesta', 'rechazado: HTTP 503'])
      assert.match(tablero((await montar({ envios: NO_SALIO(que) })).P), /Cocom no contestó/, que);
  });

  test('de quien no tiene ficha en este computador, su número', async () => {
    const e = NO_SALIO('rechazado: HTTP 401'); e.ultimo_rechazo.celular = '3009990000';
    const { P } = await montar({ envios: e });
    assert.match(tablero(P), /Al 300 999 0000 no le salió el código/);
    assert.doesNotMatch(P.elems.avisoCodigosSms.innerHTML, /verCliente/);
  });

  test('si están saliendo, el Tablero no dice nada', async () => {
    assert.equal(tablero((await montar()).P), '');
  });

  test('«Ya lo arreglé» lo quita, y vuelve si falla otro después', async () => {
    const envios = NO_SALIO('rechazado: REJECTED_NOT_ENOUGH_CREDITS');
    const { P } = await montar({ envios });
    assert.match(P.elems.avisoCodigosSms.innerHTML, /onclick="codigoSmsVisto\(\)"/);
    P.ev('codigoSmsVisto()');
    assert.equal(tablero(P), '');
    envios.ultimo_rechazo.en = antes(1);
    P.ev('_clavesSmsEn = 0; traerAyudas(true)');
    await asentar();
    assert.match(tablero(P), /sin saldo/);
  });

  test('sin llave, o sin la función en la base, dice qué falta', async () => {
    const sinLlave = tablero((await montar({ envios: { encendido: false } })).P);
    assert.match(sinLlave, /falta la llave de la plataforma de mensajes en tu nube\. Pídele a Claude/);
    const sinEncender = tablero((await montar({ sms: null })).P);
    assert.match(sinEncender, /todavía no/);
    [sinLlave, sinEncender].forEach(t => assert.doesNotMatch(t, TECNICO));
  });

  test('Socios dice cuánto se usó esta semana, aunque nadie haya dejado recado', async () => {
    const { P } = await montar({ cambios: [cambio(2), cambio(30, '3003334444'), cambio(24 * 9, '3009990000')] });
    assert.match(texto(P.elems.ayudas.innerHTML), /Nadie ha pedido ayuda/);
    assert.match(texto(P.elems.ayudas.innerHTML), /Esta semana la app mandó 6 códigos por mensaje, y 2 personas pusieron su contraseña sin esperarte/);
    const dos = await montar({ cambios: [cambio(2), cambio(5)] });
    assert.match(texto(dos.P.elems.ayudas.innerHTML), /y 1 persona puso su contraseña/, 'quien la cambió dos veces sigue siendo una persona');
  });

  test('pregunta una sola vez por vuelta, con la clave de Joan; y desde el CRM del equipo, nunca', async () => {
    const { P, a } = await montar();
    assert.deepEqual(a('claves_por_sms_joan').map(v => v.c), [{ p_clave: CLAVE }]);
    P.ev('_clavesSmsEn = 0; vueltaDelReloj(false)');
    await asentar();
    assert.equal(a('claves_por_sms_joan').length, 2, 'la vuelta del reloj trae los recados dos veces: esto, una');
    const E = await montar({ antes: Q => Q.ev('CARTERA_EQUIPO = true') });
    assert.equal(E.a('claves_por_sms_joan').length, 0);
  });
});
