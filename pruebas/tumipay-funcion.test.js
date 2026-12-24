/* ============================================================================
 * LA FUNCIÓN QUE HABLA CON TUMIPAY — 16 de diciembre de 2026
 *
 *   node --test pruebas/tumipay-funcion.test.js
 *
 * supabase/functions/tumipay/nucleo.mjs entera, contra un TumiPay de mentira
 * (pruebas/tumipay-de-mentira.js) y una base de mentira que guarda las filas
 * con las mismas reglas. Contra la base de verdad, con sus permisos, la corre
 * pruebas/tumipay-postgres.test.js.
 *
 * Lo que tiene que aguantar:
 *   · la plata no sale dos veces: ni si se pierde la respuesta, ni si Joan toca
 *     dos veces, ni si TumiPay contesta una página en vez de datos;
 *   · no sale a otra cédula;
 *   · un aviso no aprueba nada por sí solo, aunque venga bien firmado;
 *   · las llaves de TumiPay no aparecen en ninguna respuesta.
 * ==========================================================================*/
'use strict';

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { tumipayDeMentira, USUARIO, CLAVE_API, TOKEN } = require('./tumipay-de-mentira.js');
const { importarPuerta, sinTipos } = require('./puerta-de-la-nube.js');
const quitarTipos = require('node:module').stripTypeScriptTypes;

const CARPETA = path.join(__dirname, '..', 'supabase', 'functions', 'tumipay');
const BASE = 'https://proyecto.supabase.co', CLAVE = 'clave-de-joan', PIN = '482913', SESION = 'sesion-de-ana';
let N;
before(async () => { N = await import('file:///' + path.join(CARPETA, 'nucleo.mjs').replace(/\\/g, '/')); });

/* La base, en corto: las filas y las reglas que la función da por ciertas. */
function baseDeMentira(reloj) {
  const filas = new Map(), avisos = [], llamadas = [], importados = []; let n = 0, caida = null;
  const nueva = f => { const m = Object.assign({ id: ++n, ticket: null, estado: 'creado', ambiente: 'pruebas', creado_en: new Date(reloj()).toISOString(), titular: null, detalle: null }, f); filas.set(m.referencia, m); return m; };
  const RPC = {
    tumipay_clave: a => ({ ok: a.p_clave === CLAVE }),
    tumipay_decir_ambiente: () => ({ ok: true }),
    pago_iniciar: a => {
      if (a.p_monto === 1) return { ok: false, motivo: 'minimo' };
      const m = nueva({ tipo: 'cobro', referencia: 'TGC-' + (n + 1), monto: a.p_monto, medio: a.p_medio });
      return { ok: true, ya: false, minutos: 15, ambiente: RPC.ambiente || 'pruebas', movimiento: m, para_tumipay: { referencia: m.referencia, monto: m.monto, medio: m.medio, nombre: 'Ana De Mentira',
        documento: '52000111', tipo_doc: 'CC', celular: '3001112233', correo: 'ana@ejemplo.com', credito: a.p_credito } };
    },
    pago_de_mi_cuenta: a => { const m = filas.get(a.p_referencia); return m ? { ok: true, movimiento: { referencia: m.referencia, estado: m.estado, monto: m.monto_confirmado || m.monto, instrucciones: m.instrucciones, creado_en: m.creado_en },
      revisar: m.estado !== 'aprobado', ticket: m.ticket, ambiente: m.ambiente } : { ok: false, motivo: 'no_esta' }; },
    tumipay_anotar: a => {
      const m = filas.get(a.p_referencia), c = a.p_c; if (!m) return { ok: false };
      if (m.estado !== 'aprobado' && c.estado && !(['rechazado', 'vencido', 'error'].includes(m.estado) && ['creado', 'pendiente'].includes(c.estado))) m.estado = c.estado;
      if (m.estado === 'aprobado' && m.monto_confirmado === undefined) m.monto_confirmado = c.monto;
      m.ticket = m.ticket || c.ticket || null; ['instrucciones', 'vence_en', 'titular', 'detalle'].forEach(k => { if (c[k]) m[k] = c[k]; });
      return { ok: true, movimiento: Object.assign({}, m) };
    },
    tumipay_guardar_aviso: a => { avisos.push(a); const m = filas.get(a.p_cuerpo.top_reference);
      return m ? { ok: true, conocido: true, referencia: m.referencia, ticket: m.ticket, estado: m.estado, tipo: m.tipo, creado_en: m.creado_en, ambiente: m.ambiente, revisar: m.estado !== 'aprobado' } : { ok: true, conocido: false }; },
    tumipay_por_revisar: () => [...filas.values()].filter(m => ['creado', 'pendiente'].includes(m.estado)),
    tumipay_importar: a => { importados.push(...a.p_items); return { ok: true }; },
    tumipay_envio_abrir: a => {
      if (a.p_clave !== CLAVE) return { ok: false, motivo: 'clave' };
      if (a.p_pin !== PIN) return { ok: false, motivo: 'pin' };
      const d = a.p_datos, vivo = [...filas.values()].find(m => m.credito_id === d.credito_id && ['creado', 'pendiente', 'aprobado'].includes(m.estado));
      if (vivo) return { ok: true, ya: true, movimiento: Object.assign({}, vivo) };
      return { ok: true, ya: false, movimiento: Object.assign({}, nueva(Object.assign({ tipo: 'desembolso', referencia: 'TGD-' + (n + 1) }, d))) };
    }
  };
  const red = async (url, o) => {
    const f = url.split('/rpc/')[1], h = new Headers(o.headers), a = JSON.parse(o.body);
    llamadas.push({ f, a, sesion: h.get('authorization'), apikey: h.get('apikey') });
    if (caida && caida.test(f)) { const c = caida; caida = null; return new Response(JSON.stringify({ mensaje: 'detalle interno de ' + c }), { status: 500 }); }
    if (h.get('authorization') === 'Bearer vencida') return new Response('{}', { status: 401 });
    return new Response(JSON.stringify(RPC[f](a)), { status: 200 });
  };
  return { red, filas, avisos, llamadas, importados, RPC, nueva, caer: f => { caida = f; } };
}

function armar(op) {
  const o = op || {};
  const s = { t: o.hora || Date.parse('2026-12-16T15:00:00Z'), contestado: [] };
  const reloj = () => s.t;
  s.base = baseDeMentira(reloj); s.tumi = tumipayDeMentira(Object.assign({ ahora: reloj }, o.tumi || {}));
  const atender = N.crearAtencion({ ahora: reloj, dormir: async ms => { s.durmio = (s.durmio || 0) + ms; if (o.alDormir) o.alDormir(s); },
    fetch: (u, x) => u.startsWith(BASE) ? s.base.red(u, x) : s.tumi.red(u, x),
    entorno: Object.assign({ base: BASE, publica: 'llave-publica', servidor: 'llave-del-servidor', usuario: USUARIO, clave: CLAVE_API, token: TOKEN, url: '' }, o.entorno || {}) });
  s.llamar = async (cuerpo, h, camino) => {
    const r = await atender(new Request(BASE + '/' + (camino || 'tumipay'), { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
      headers: Object.assign({ origin: 'https://tugarantia.net' }, h || {}) }));
    const t = await r.text(); s.contestado.push(t);
    return Object.assign({ http: r.status, cabeceras: r.headers }, t ? JSON.parse(t) : {});
  };
  s.atender = atender;
  s.cliente = (c, sesion) => s.llamar(c, { authorization: 'Bearer ' + (sesion || SESION) });
  s.joan = c => s.llamar(Object.assign({ clave: CLAVE }, c));
  s.aviso = (ref, cambios, mal) => { const a = s.tumi.aviso(ref, cambios, mal); return s.llamar(a.cuerpo, { 'x-trx-signature': a.firma, origin: '' }, 'tumipay/aviso'); };
  s.enviar = (cambios, mas) => s.joan(Object.assign({ accion: 'crm_enviar', pin: PIN, datos: Object.assign({ credito_id: 'P1', credito: 'CR-0009', monto: 300000, nombre: 'Ana De Mentira', documento: '52.000.111',
    tipo_doc: 'CC', celular: '3001112233', correo: 'ana@ejemplo.com', destino: { medio: 'breb', llave: '@anita123' } }, cambios || {}) }, mas || {}));
  return s;
}
const PAGO = { accion: 'pagar', credito: 'CR-0001', monto: 120000, medio: 'BREB', que: 'cuota', cuota: 2 };

describe('la puerta', () => {
  test('solo nuestra página (y un computador de pruebas) puede llamarla desde un navegador', async () => {
    const s = armar();
    const pre = async o => (await s.atender(new Request(BASE + '/tumipay', { method: 'OPTIONS', headers: { origin: o } }))).headers.get('access-control-allow-origin');
    assert.equal(await pre('https://tugarantia.net'), 'https://tugarantia.net');
    assert.equal(await pre('http://localhost:8899'), 'http://localhost:8899');
    for (const o of ['https://tugarantia.net.otro.com', 'http://tugarantia.net', 'https://otro.com', 'null']) assert.equal(await pre(o), null, o);
  });
  test('lo que no se entiende se devuelve sin tocar nada', async () => {
    const s = armar();
    assert.equal((await s.atender(new Request(BASE + '/tumipay'))).status, 405);
    assert.equal((await s.llamar('no soy json')).http, 400);
    assert.equal((await s.llamar({ accion: 'borrar_todo' })).http, 400);
    assert.equal((await s.llamar({ accion: 'constructor' })).http, 400);
    assert.equal((await s.llamar({ accion: 'pagar', basura: 'x'.repeat(50000) })).http, 413);
    assert.equal(s.tumi.pedidos.length, 0); assert.equal(s.base.llamadas.length, 0);
  });
  test('sin llaves puestas: a Joan se le dice cuáles faltan, por su nombre; a los demás, nada', async () => {
    const s = armar({ entorno: { clave: '', token: ' ' } });
    const r = await s.joan({ accion: 'crm_al_dia' });
    assert.deepEqual([r.motivo, r.faltan], ['sin_llaves', ['TUMIPAY_CLAVE', 'TUMIPAY_TOKEN_TOP']]);
    assert.deepEqual(await s.llamar({ accion: 'crm_al_dia', clave: 'otra' }).then(x => [x.motivo, x.faltan]), ['clave', undefined]);
    assert.deepEqual(await s.cliente(PAGO).then(x => [x.motivo, x.faltan]), ['tumipay', undefined]);
    assert.equal(s.tumi.pedidos.length, 0);
  });
  test('la dirección dice el ambiente: con la de pruebas, pruebas; con otra, real; sin https, no arranca', async () => {
    const amb = async url => (await armar({ entorno: { url } }).joan({ accion: 'crm_al_dia' })).ambiente;
    assert.equal(await amb(''), 'pruebas');
    assert.equal(await amb('https://api-empresas.uat.topup.com.co/production/'), 'pruebas');
    assert.equal(await amb('https://api-empresas.topup.com.co/production'), 'real');
    assert.deepEqual((await armar({ entorno: { url: 'http://api.topup.com.co' } }).joan({ accion: 'crm_al_dia' })).faltan, ['TUMIPAY_URL']);
  });
  test('la base caída se dice como «base», sin contar nada de adentro', async () => {
    const s = armar(); s.base.caer(/tumipay_clave/);
    const r = await s.joan({ accion: 'crm_al_dia' });
    assert.equal(r.http, 503); assert.equal(r.motivo, 'base'); assert.equal(/interno/.test(s.contestado.join('')), false);
  });
  test('con las llaves nuevas de Supabase (sb_secret_…), van solo en apikey', async () => {
    const s = armar({ entorno: { servidor: 'sb_secret_abc' } }); await s.joan({ accion: 'crm_al_dia' });
    assert.equal(s.base.llamadas[0].apikey, 'sb_secret_abc'); assert.equal(s.base.llamadas[0].sesion, null);
  });
});

describe('el cliente paga', () => {
  test('sin sesión no pasa de la puerta; con la sesión vencida, se le dice', async () => {
    const s = armar();
    assert.equal((await s.llamar(PAGO)).http, 401);
    assert.equal(s.base.llamadas.length, 0);
    const r = await s.cliente(PAGO, 'vencida'); assert.equal(r.http, 401); assert.equal(r.motivo, 'sin_sesion');
    assert.equal(s.tumi.pedidos.length, 0);
  });
  test('Bre-B: le vuelve la llave, y a TumiPay le llega lo que dijo la base', async () => {
    const s = armar(); const r = await s.cliente(PAGO);
    assert.equal(r.ok, true); assert.equal(r.movimiento.estado, 'pendiente'); assert.match(r.movimiento.instrucciones.llave, /^@TUMI\d+$/);
    const p = s.tumi.pedidos.find(x => x.camino === '/api/v2/payin').cuerpo;
    assert.deepEqual([p.reference, p.amount, p.currency, p.country, p.payment_method, p.expiration_time], ['TGC-1', 120000, 'COP', 'CO', 'BREB', 15]);
    assert.deepEqual(p.customer_data, { legal_doc: '52000111', legal_doc_type: 'CC', phone_code: '57', phone_number: '3001112233', email: 'ana@ejemplo.com', full_name: 'Ana De Mentira' });
    assert.equal(p.ipn_url, BASE + '/functions/v1/tumipay/aviso');
    assert.equal(p.redirect_url, 'https://tugarantia.net/app/socio.html?pago=TGC-1');
    assert.equal(s.base.filas.get('TGC-1').vence_en, '2026-12-16T15:15:00.000Z', 'la hora viene en UTC sin decirlo');
  });
  test('PSE y tarjeta: el enlace; Efecty: el código y el convenio', async () => {
    const s = armar();
    assert.match((await s.cliente(Object.assign({}, PAGO, { medio: 'PSE' }))).movimiento.instrucciones.enlace, /^https:\/\/link\./);
    const e = (await s.cliente(Object.assign({}, PAGO, { medio: 'EFECTY' }))).movimiento.instrucciones;
    assert.match(e.codigo, /^990/); assert.equal(e.convenio, '112806');
  });
  test('si la base dice que no, a TumiPay ni se le habla; un monto que no es un entero no viaja', async () => {
    const s = armar();
    assert.equal((await s.cliente(Object.assign({}, PAGO, { monto: 1 }))).motivo, 'minimo');
    await s.cliente(Object.assign({}, PAGO, { monto: '120000' })); assert.equal(s.base.llamadas.filter(x => x.f === 'pago_iniciar').pop().a.p_monto, null);
    await s.cliente(Object.assign({}, PAGO, { monto: 120000.5 })); assert.equal(s.base.llamadas.filter(x => x.f === 'pago_iniciar').pop().a.p_monto, null);
  });
  for (const falla of ['corta', 'corta_despues', '500', 'html']) {
    test('si TumiPay falla (' + falla + '), se le dice y ese cobro queda muerto', async () => {
      const s = armar(); s.tumi.fallar(/payin/, falla);
      const r = await s.cliente(PAGO); assert.deepEqual([r.ok, r.motivo], [false, 'tumipay']);
      assert.equal(s.base.filas.get('TGC-1').estado, 'error');
      assert.equal((await s.cliente(PAGO)).ok, true, 'puede pedir otra llave');
    });
  }
  test('la base en un ambiente y las llaves en otro: no se cobra', async () => {
    const s = armar(); s.base.RPC.ambiente = 'real';
    assert.equal((await s.cliente(PAGO)).motivo, 'tumipay'); assert.equal(s.tumi.tx.length, 0);
  });
  test('preguntar en qué va: pagado es pagado, con el valor que entró', async () => {
    const s = armar(); await s.cliente(PAGO);
    assert.equal((await s.cliente({ accion: 'estado', referencia: 'TGC-1' })).movimiento.estado, 'pendiente');
    s.tumi.pasar('TGC-1', 'APPROVED', { amount: 110000 });
    const m = (await s.cliente({ accion: 'estado', referencia: 'TGC-1' })).movimiento;
    assert.deepEqual([m.estado, m.monto], ['aprobado', 110000]);
    assert.equal((await s.cliente({ accion: 'estado', referencia: 'de-otro' })).motivo, 'no_esta');
  });
  test('si TumiPay contesta por OTRA transacción, esta no se aprueba', async () => {
    const s = armar(); await s.cliente(PAGO);
    s.tumi.op.contestaPorOtra = { ticket: 'TK1', reference: 'TGC-999', amount: 120000, status: 'APPROVED' };
    assert.equal((await s.cliente({ accion: 'estado', referencia: 'TGC-1' })).movimiento.estado, 'pendiente');
    s.tumi.op.contestaPorOtra = { ticket: 'TK1', amount: 120000, status: 'APPROVED' };
    assert.equal((await s.cliente({ accion: 'estado', referencia: 'TGC-1' })).movimiento.estado, 'pendiente', 'sin referencia tampoco');
  });
  test('un estado que no conocemos es «pendiente», nunca «aprobado»', () => {
    for (const x of ['', null, 'IN_REVIEW', 'approved?', 'SUCCESS', '01']) assert.equal(N.estadoDe(x), 'pendiente', String(x));
    assert.deepEqual(['APPROVED', 'approved', 'REJECTED', 'DECLINED', 'CANCELED', 'EXPIRED'].map(N.estadoDe), ['aprobado', 'aprobado', 'rechazado', 'rechazado', 'rechazado', 'vencido']);
  });
});

describe('el aviso de TumiPay', () => {
  const conCobro = async op => { const s = armar(op); await s.cliente(PAGO); return s; };
  test('bien firmado y pagado allá: queda aprobado', async () => {
    const s = await conCobro(); s.tumi.pasar('TGC-1', 'APPROVED');
    assert.equal((await s.aviso('TGC-1')).http, 200);
    assert.equal(s.base.filas.get('TGC-1').estado, 'aprobado'); assert.equal(s.base.avisos[0].p_firma_ok, true);
  });
  test('la firma de PHP (con «\\/») también es buena; con otro token, no', async () => {
    const s = await conCobro(); await s.aviso('TGC-1', {}, 'php'); await s.aviso('TGC-1', {}, 'otro_token'); await s.aviso('TGC-1', {}, 'sin_firma');
    assert.deepEqual(s.base.avisos.map(a => a.p_firma_ok), [true, false, false]);
  });
  test('un aviso que dice «aprobado» no aprueba nada si TumiPay no lo confirma', async () => {
    const s = await conCobro();
    for (const [mal, http] of [[undefined, 200], ['otro_token', 401], ['sin_firma', 401]]) assert.equal((await s.aviso('TGC-1', { top_status: 'APPROVED' }, mal)).http, http);
    assert.equal(s.base.filas.get('TGC-1').estado, 'pendiente');
  });
  test('sin firma buena no se le pregunta nada a TumiPay: queda anotado, y el pago se confirma cuando el cliente vuelve', async () => {
    const s = await conCobro(); s.tumi.pasar('TGC-1', 'APPROVED');
    const antes = s.tumi.pedidos.length;
    for (const mal of ['otro_token', 'sin_firma']) assert.deepEqual([(await s.aviso('TGC-1', { top_status: 'APPROVED' }, mal)).http, s.contestado.pop()], [401, '{"ok":false}']);
    assert.equal(s.tumi.pedidos.length, antes, 'un desconocido puso a trabajar la conexión con TumiPay');
    assert.equal(s.base.avisos.length, 2);
    assert.equal(s.base.filas.get('TGC-1').estado, 'pendiente');
    s.t += 60000;
    assert.equal((await s.cliente({ accion: 'estado', referencia: 'TGC-1' })).movimiento.estado, 'aprobado');
  });
  test('el valor sale de preguntar, no del aviso', async () => {
    const s = await conCobro(); s.tumi.pasar('TGC-1', 'APPROVED', { amount: 120000 });
    await s.aviso('TGC-1', { top_amount: 9000000 });
    assert.equal(s.base.filas.get('TGC-1').monto_confirmado, 120000);
  });
  test('si el aviso le gana a la consulta por un segundo, se pregunta otra vez', async () => {
    const s = await conCobro({ alDormir: x => x.tumi.pasar('TGC-1', 'APPROVED') });
    await s.aviso('TGC-1', { top_status: 'APPROVED' });
    assert.equal(s.durmio, 2000); assert.equal(s.base.filas.get('TGC-1').estado, 'aprobado');
  });
  test('si no se pudo preguntar, se contesta mal a propósito: TumiPay vuelve a avisar', async () => {
    const s = await conCobro(); s.tumi.pasar('TGC-1', 'APPROVED');
    s.tumi.fallar(/transaction\//, 'corta'); s.tumi.fallar(/transactions\?/, 'corta'); s.tumi.fallar(/transaction\//, '500'); s.tumi.fallar(/transactions\?/, '500');
    assert.equal((await s.aviso('TGC-1')).http, 503);
    assert.equal((await s.aviso('TGC-1')).http, 200); assert.equal(s.base.filas.get('TGC-1').estado, 'aprobado');
  });
  test('la base caída: se contesta mal, y TumiPay vuelve a avisar', async () => {
    const s = await conCobro(); s.base.caer(/guardar_aviso/); assert.equal((await s.aviso('TGC-1')).http, 503);
  });
  test('un enlace que Joan cobró por fuera se trae con la lista; sin firma, no', async () => {
    const s = armar(); s.tumi.deAfuera({ reference: 'ENLACE', amount: 90000, customer: { full_name: 'Ana', legal_doc: '52000111', legal_doc_type: 'CC' } });
    await s.aviso('ENLACE', {}, 'sin_firma'); assert.equal(s.base.importados.length, 0);
    assert.equal((await s.aviso('ENLACE')).http, 200);
    assert.deepEqual([s.base.importados[0].referencia, s.base.importados[0].monto, s.base.importados[0].monto_final, s.base.importados[0].documento], ['ENLACE', 90000, 88500, '52000111']);
  });
  test('basura en la puerta de los avisos', async () => {
    const s = armar(); const t = c => s.llamar(c, { origin: '' }, 'tumipay/aviso');
    assert.equal((await t('hola')).http, 400); assert.equal((await t('[]')).http, 400); assert.equal((await t('null')).http, 400);
    assert.equal((await t(JSON.stringify({ top_reference: 'x'.repeat(21000) }))).http, 413);
    assert.equal(s.base.avisos.length, 0);
  });
});

describe('Joan envía la plata', () => {
  test('sale una vez, a la cuenta y con la cédula del cliente, y queda esperando a TumiPay', async () => {
    const s = armar(); const r = await s.enviar();
    assert.deepEqual([r.ok, r.ya, r.duda, r.movimiento.estado, r.movimiento.ticket], [true, undefined, false, 'pendiente', 'TK1']);
    assert.equal(s.tumi.envios().length, 1);
    const p = s.tumi.pedidos.find(x => x.camino === '/api/v1/payout').cuerpo;
    assert.deepEqual([p.payment_method, p.reference, p.amount, p.currency, p.country, p.ipn_url], ['BREB', 'TGD-1', 300000, 'COP', 'CO', BASE + '/functions/v1/tumipay/aviso']);
    assert.deepEqual([p.customer_data.bank, p.customer_data.account_number, p.customer_data.account_type, p.customer_data.email], ['NEQUI', '@anita123', 'AHORRO', 'ana@ejemplo.com']);
    assert.deepEqual(r.movimiento.titular, { nombre: 'Ana De Mentira', documento_fin: '0111', banco: 'NEQUI' });
    s.tumi.pasar('TGD-1', 'APPROVED'); await s.aviso('TGD-1');
    assert.equal(s.base.filas.get('TGD-1').estado, 'aprobado');
  });
  test('la llave es de otra cédula: no sale, y se dice de quién es', async () => {
    const s = armar(); const r = await s.enviar({ destino: { medio: 'breb', llave: '@deotro99' } }, { sin_cotejar: true });
    assert.deepEqual([r.ok, r.motivo, r.titular.nombre, r.titular.documento_fin], [false, 'otra_cedula', 'Otra Persona', '9888']);
    assert.equal(s.tumi.envios().length, 0); assert.equal(s.base.filas.size, 0);
  });
  test('la llave no existe o está suspendida: no sale', async () => {
    const s = armar();
    for (const llave of ['@noexiste', '@inactiva']) assert.equal((await s.enviar({ destino: { medio: 'breb', llave } }, { sin_cotejar: true })).motivo, 'llave_no_sirve', llave);
    assert.equal(s.tumi.envios().length, 0);
  });
  test('no se pudo comprobar la llave: no sale', async () => {
    for (const f of ['corta', '500', 'html']) { const s = armar(); s.tumi.fallar(/resolve/, f); assert.equal((await s.enviar({}, { sin_cotejar: true })).motivo, 'llave_sin_comprobar', f); assert.equal(s.tumi.envios().length, 0); }
  });
  test('con la cédula tapada, o a un Nequi o un banco (que no dicen de quién son): solo si Joan lo acepta, y queda escrito', async () => {
    for (const destino of [{ medio: 'breb', llave: '@tapada77' }, { medio: 'nequi', numero: '3001112233' }, { medio: 'banco', banco_codigo: '1-7', banco_tipo: 'Ahorros', numero: '123456789', banco: 'Bancolombia' }]) {
      const s = armar(); assert.equal((await s.enviar({ destino })).motivo, 'sin_cotejar', destino.medio); assert.equal(s.tumi.envios().length, 0);
      const r = await s.enviar({ destino }, { sin_cotejar: true }); assert.equal(r.ok, true); assert.equal(r.movimiento.titular.sin_cotejar, true);
    }
  });
  test('a un banco va como transferencia, con el nombre que usa TumiPay; el que no está, no sale', async () => {
    const s = armar(); await s.enviar({ destino: { medio: 'banco', banco_codigo: '1-42', banco_tipo: 'Cuenta corriente', numero: '12-345-678', banco: 'Davibank' } }, { sin_cotejar: true });
    const p = s.tumi.pedidos.find(x => x.camino === '/api/v1/payout').cuerpo;
    assert.deepEqual([p.payment_method, p.customer_data.bank, p.customer_data.account_type, p.customer_data.account_number], ['BANK_TRANSFER', 'SCOTIABANK_COLPATRIA', 'CORRIENTE', '12345678']);
    for (const banco_codigo of ['otro', '4-123', 'constructor', undefined]) assert.equal((await s.enviar({ credito_id: 'P2', destino: { medio: 'banco', banco_codigo, numero: '123456', banco: 'X' } }, { sin_cotejar: true })).motivo, 'banco');
  });
  test('sin la clave o sin el PIN no sale', async () => {
    const s = armar(); assert.equal((await s.enviar({}, { clave: 'otra' })).motivo, 'clave'); assert.equal(s.tumi.pedidos.length, 0, 'sin la clave ni se pregunta de quién es una llave');
    assert.equal((await s.enviar({}, { pin: '000000' })).motivo, 'pin'); assert.equal(s.tumi.envios().length, 0);
  });
  for (const falla of ['corta_despues', 'corta', '500', 'html']) {
    test('se cortó al enviar (' + falla + '): queda vivo, se dice, y tocar otra vez NO manda otro', async () => {
      const s = armar(); s.tumi.fallar(/payout/, falla);
      const r = await s.enviar(); assert.deepEqual([r.ok, r.duda, r.movimiento.estado], [true, true, 'pendiente']); assert.match(r.movimiento.detalle, /No supimos/);
      const llegaron = s.tumi.envios().length; assert.equal(llegaron, falla === 'corta_despues' ? 1 : 0);
      for (let i = 0; i < 3; i++) assert.equal((await s.enviar()).ya, true);
      assert.equal(s.tumi.envios().length, llegaron, 'salió otra vez');
    });
  }
  test('si sí había llegado, se encuentra por nuestra referencia y termina bien', async () => {
    const s = armar(); s.tumi.fallar(/payout/, 'corta_despues'); await s.enviar(); s.tumi.pasar('TGD-1', 'APPROVED');
    const r = await s.enviar(); assert.deepEqual([r.ya, r.movimiento.estado, r.movimiento.ticket], [true, 'aprobado', 'TK1']);
    assert.equal(s.tumi.envios().length, 1);
  });
  test('si no llegó, se espera quince minutos antes de creerlo; entonces sí se puede enviar otra vez', async () => {
    const s = armar(); s.tumi.fallar(/payout/, 'corta'); await s.enviar();
    s.t += 14 * 60000; await s.joan({ accion: 'crm_al_dia' }); assert.equal(s.base.filas.get('TGD-1').estado, 'pendiente');
    s.t += 2 * 60000;
    s.tumi.fallar(/transactions\?limit=5/, '500'); await s.joan({ accion: 'crm_al_dia' });
    assert.equal(s.base.filas.get('TGD-1').estado, 'pendiente', 'un error al preguntar no es un «no existe»');
    await s.joan({ accion: 'crm_al_dia' }); assert.equal(s.base.filas.get('TGD-1').estado, 'error'); assert.match(s.base.filas.get('TGD-1').detalle, /no salió/);
    const r = await s.enviar(); assert.equal(r.ya, undefined); assert.equal(r.movimiento.referencia, 'TGD-2'); assert.equal(s.tumi.envios().length, 1);
  });
  test('TumiPay dice que no: se dice por qué y el crédito queda libre', async () => {
    const s = armar(); const r = await s.enviar({ destino: { medio: 'nequi', numero: '3000000000' } }, { sin_cotejar: true });
    assert.deepEqual([r.ok, r.motivo, r.movimiento.estado, r.movimiento.detalle], [false, 'rechazado', 'rechazado', 'La cuenta no existe']);
    assert.equal((await s.enviar()).ok, true);
  });
  test('dos toques a la vez: un solo envío', async () => {
    const s = armar(); const rs = await Promise.all([s.enviar(), s.enviar(), s.enviar()]);
    assert.equal(s.tumi.envios().length, 1); assert.equal(rs.filter(r => r.ya).length, 2);
  });
  test('la base se cae justo después de enviar: no se pierde, se encuentra al ponerse al día', async () => {
    const s = armar(); s.base.caer(/tumipay_anotar/);
    assert.equal((await s.enviar()).motivo, 'base'); assert.equal(s.tumi.envios().length, 1);
    s.tumi.pasar('TGD-1', 'APPROVED'); await s.joan({ accion: 'crm_al_dia' });
    assert.equal(s.base.filas.get('TGD-1').estado, 'aprobado'); assert.equal(s.tumi.envios().length, 1);
  });
  test('mirar de quién es la cuenta, antes de enviar', async () => {
    const s = armar(); const c = destino => s.joan({ accion: 'crm_cotejar', documento: '52000111', destino });
    assert.deepEqual(await c({ medio: 'breb', llave: '@anita123' }).then(r => [r.ok, r.coincide, r.titular.nombre]), [true, true, 'Ana De Mentira']);
    assert.deepEqual(await c({ medio: 'breb', llave: '@deotro99' }).then(r => [r.ok, r.motivo]), [false, 'otra_cedula']);
    assert.deepEqual(await c({ medio: 'nequi', numero: '3001112233' }).then(r => [r.ok, r.coincide]), [true, null]);
    assert.equal(/79999888|52000111/.test(s.contestado.join('')), false, 'la respuesta trae la cédula entera');
  });
});

describe('ponerse al día', () => {
  test('con las llaves malas se dice, y no se insiste', async () => {
    const s = armar({ entorno: { clave: 'mala' } }); const r = await s.joan({ accion: 'crm_al_dia' });
    assert.deepEqual([r.ok, r.saldo, r.problema, r.detalle], [true, null, 'llaves', 'CREDENTIALS_INVALID']); assert.equal(s.tumi.pedidos.length, 1);
  });
  test('trae el saldo, revisa lo pendiente y recorre todas las páginas de la lista', async () => {
    const s = armar({ tumi: { porPagina: 2 } });
    for (let i = 0; i < 5; i++) s.tumi.deAfuera({ reference: 'E' + i, amount: 50000 + i });
    await s.cliente(PAGO); s.tumi.pasar('TGC-1', 'APPROVED');
    const r = await s.joan({ accion: 'crm_al_dia', dias: 30 });
    assert.deepEqual([r.saldo, r.revisados, r.sin_saber, r.lista], [5000000.4, 1, 0, { cuantos: 6, completa: true }]);
    assert.equal(new Set(s.base.importados.map(x => x.referencia)).size, 6);
    assert.equal(s.base.filas.get('TGC-1').estado, 'aprobado');
  });
  test('lo que entró en disputa llega con su aviso', async () => {
    const s = armar(); s.tumi.deAfuera({ reference: 'D1', amount: 50000, status: 'PENDING', detalle: 'DISPUTE' }); await s.joan({ accion: 'crm_al_dia' });
    assert.match(s.base.importados[0].ojo, /disputa/);
  });
  test('un cobro que dos días después nadie pagó, deja de esperarse', async () => {
    const s = armar(); await s.cliente(PAGO); s.t += 49 * 3600e3; await s.joan({ accion: 'crm_al_dia' }); assert.equal(s.base.filas.get('TGC-1').estado, 'vencido');
  });
  test('un envío que sigue «pendiente» allá no se da por perdido nunca', async () => {
    const s = armar(); await s.enviar(); s.t += 20 * 86400e3; await s.joan({ accion: 'crm_al_dia' }); assert.equal(s.base.filas.get('TGD-1').estado, 'pendiente');
  });
});

describe('las piezas sueltas', () => {
  test('¿es la misma cédula? Con puntos, con ceros adelante: sí. Tapada, con letras o sin dato: no se sabe', () => {
    assert.equal(N.coincide('52.000.111', '52000111'), true); assert.equal(N.coincide('0052000111', '52000111'), true);
    assert.equal(N.coincide('52000112', '52000111'), false); assert.equal(N.coincide(52000111, '52000111'), true);
    for (const x of ['52***111', '52XXX111', 'AB52000111', '', null, undefined, '11']) assert.equal(N.coincide(x, '52000111'), null, String(x));
    assert.equal(N.coincide('52000111', ''), null);
  });
  test('los bancos: cada código de la lista de la app, o el nombre de TumiPay, o nada; y Nequi y Daviplata no se confunden con un banco', () => {
    const B = require('../app/bancos-colombia.js');
    const deLaApp = new Set((B.BANCOS || B.lista || B.paraElegir()).map(b => b.codigo));
    Object.keys(N.BANCOS).forEach(c => assert.ok(deLaApp.has(c) || c === '4-130', c + ' no está en app/bancos-colombia.js'));
    Object.values(N.BANCOS).forEach(v => assert.match(v, /^[A-Z_]+$/));
    assert.equal(N.cuentaDe({ medio: 'daviplata', numero: '300 111 2233' }).bank, 'DAVIPLATA');
    assert.deepEqual(N.cuentaDe({ medio: 'nequi', numero: '3001112233' }), { bank: 'NEQUI', account_type: 'AHORRO', account_number: '3001112233' });
    assert.equal(N.cuentaDe({ medio: 'efectivo' }), null); assert.equal(N.cuentaDe(null), null);
  });
  test('las horas de TumiPay son UTC aunque no lo digan', () => {
    assert.equal(N.aFecha('2026-12-31 03:30:00'), '2026-12-31T03:30:00.000Z'); assert.equal(N.aFecha('2026-12-31T03:30:00Z'), '2026-12-31T03:30:00.000Z');
    assert.equal(N.aFecha(''), null); assert.equal(N.aFecha('mañana'), null);
  });
});

describe('las llaves no salen', () => {
  test('ninguna respuesta trae el usuario, la clave, el token ni la llave del servidor; pase lo que pase', async () => {
    const s = armar(); const raros = [PAGO, { accion: 'estado', referencia: 'x' }];
    for (const c of raros) await s.cliente(c);
    for (const f of ['corta', '500', 'html']) { s.tumi.fallar(/payin|payout|balance/, f); await s.cliente(PAGO); await s.joan({ accion: 'crm_al_dia' }); await s.enviar(); }
    await s.aviso('TGC-1'); await s.enviar({}, { pin: 'x' });
    const todo = s.contestado.join('\n') + JSON.stringify([...s.base.filas.values()]);
    for (const x of [USUARIO, CLAVE_API, TOKEN, 'llave-del-servidor', Buffer.from(USUARIO + ':' + CLAVE_API).toString('base64'), PIN]) assert.equal(todo.includes(x), false, 'salió ' + x.slice(0, 6) + '…');
  });
  test('la función no escribe nada en el registro del servidor, y el repositorio no trae ninguna llave', () => {
    const nucleo = fs.readFileSync(path.join(CARPETA, 'nucleo.mjs'), 'utf8'), puerta = fs.readFileSync(path.join(CARPETA, 'index.ts'), 'utf8');
    const sin = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.equal(/console\./.test(sin(nucleo) + sin(puerta)), false);
    ['TUMIPAY_USUARIO', 'TUMIPAY_CLAVE', 'TUMIPAY_TOKEN_TOP', 'TUMIPAY_URL'].forEach(k => assert.ok(puerta.includes('Deno.env.get("' + k + '")'), k));
    assert.match(fs.readFileSync(path.join(CARPETA, '..', '..', 'config.toml'), 'utf8'), /\[functions\.tumipay\]\s+verify_jwt = false/);
  });
  /* La puerta de verdad, en el Deno de mentira: lo que Supabase va a correr. */
  async function arrancar(archivo, env, pedir) {
    const antes = globalThis.Deno, real = globalThis.fetch, vistos = []; let atender;
    globalThis.Deno = { env: { get: k => Object.assign({ SUPABASE_URL: BASE, TUMIPAY_USUARIO: 'u', TUMIPAY_CLAVE: 'c', TUMIPAY_TOKEN_TOP: 't' }, env)[k] }, serve: f => { atender = f; } };
    globalThis.fetch = async (u, o) => { vistos.push(new Headers(o.headers).get('apikey')); return new Response('{"ok":false}'); };
    try { await importarPuerta(archivo); await pedir(atender); } finally { globalThis.fetch = real; globalThis.Deno = antes; }
    return vistos;
  }
  const VIEJAS = { SUPABASE_ANON_KEY: 'publica-vieja', SUPABASE_SERVICE_ROLE_KEY: 'vieja' }, NUEVAS = { SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_nueva"}', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_nueva"}' };
  const dosPuertas = async atender => {
    assert.equal((await atender(new Request(BASE + '/tumipay', { method: 'POST', body: '{"accion":"crm_al_dia"}' }))).status, 200);
    await atender(new Request(BASE + '/tumipay', { method: 'POST', headers: { authorization: 'Bearer a.b.c' }, body: '{"accion":"pagar"}' }));
  };
  test('la puerta de verdad (index.ts) arranca con las llaves viejas y con las nuevas de Supabase', async () => {
    /* Lo de Joan va con la del servidor; lo del cliente, con la pública y su sesión (antes, el servidor dice en qué ambiente está). */
    assert.deepEqual(await arrancar(path.join(CARPETA, 'index.ts'), VIEJAS, dosPuertas), ['vieja', 'vieja', 'publica-vieja']);
    assert.deepEqual(await arrancar(path.join(CARPETA, 'index.ts'), NUEVAS, dosPuertas), ['sb_secret_nueva', 'sb_secret_nueva', 'sb_publishable_nueva']);
  });
  test('sin los tipos, las puertas son las mismas que lee Node cuando sabe leerlas', { skip: typeof quitarTipos !== 'function' && 'este Node no trae con qué comparar' }, async () => {
    const { unaPieza } = await import('../supabase/una-pieza.mjs'), junto = t => t.replace(/\s+/g, '');
    for (const t of [fs.readFileSync(path.join(CARPETA, 'index.ts'), 'utf8'), fs.readFileSync(path.join(CARPETA, '..', 'painita-foto', 'index.ts'), 'utf8'), unaPieza('tumipay'), unaPieza('painita-foto')]) {
      assert.notEqual(junto(sinTipos(t)), junto(t), 'no le quitó nada');
      assert.equal(junto(sinTipos(t)), junto(quitarTipos(t)));
    }
  });
  test('armada en un solo archivo, para pegarla en Supabase, hace lo mismo', async () => {
    const { unaPieza } = await import('../supabase/una-pieza.mjs'), todo = unaPieza('tumipay');
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pieza-')), 'tumipay.ts'); fs.writeFileSync(f, todo);
    try { assert.deepEqual(await arrancar(f, VIEJAS, dosPuertas), ['vieja', 'vieja', 'publica-vieja']); } finally { fs.rmSync(path.dirname(f), { recursive: true, force: true }); }
    const nucleo = fs.readFileSync(path.join(CARPETA, 'nucleo.mjs'), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(todo.includes(nucleo.slice(nucleo.indexOf('export function crearAtencion') + 7)), 'el corazón va entero, letra por letra');
  });
});
