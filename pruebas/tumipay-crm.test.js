/* ============================================================================
 * 💳 TUMIPAY EN EL CRM — 16 de diciembre de 2026
 *
 *   node --test pruebas/tumipay-crm.test.js
 *
 * Joan: «conecta el CRM con TumiPay para no tener que hacer las dispersiones
 * manualmente con copiar y pegar, si no que sea automático; aparte, los payin
 * que se reflejen en TumiPay también se puedan reflejar en el CRM».
 *
 * Arranca crm.html de verdad (banco-panel.js) contra una nube de mentira que
 * contesta con la misma forma de base/20261216_tumipay.sql y de la pieza
 * supabase/functions/tumipay. La base y la pieza de verdad tienen sus propias
 * pruebas; aquí se vigila lo que hace la PANTALLA con la plata:
 *
 *   · que un pago se anote solo únicamente cuando la cuenta da exacta para el
 *     día en que pagó, y que lo demás se le pregunte a Joan con la razón;
 *   · que NUNCA se anote dos veces: ni por dos pestañas, ni por una caída de red
 *     a mitad, ni porque Joan ya lo había anotado a mano;
 *   · que nada se escriba debajo de Joan, ni sobre una cartera atrasada;
 *   · que un envío en duda no ofrezca mandarse otra vez, y que un crédito diga
 *     «Desembolsado» solo cuando TumiPay lo confirma;
 *   · que sin el módulo, o sin TumiPay, el CRM cobre y desembolse como siempre.
 *
 * Nombres, cédulas y celulares inventados. Nada sale a internet.
 * ========================================================================== */
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { abrirPanel } = require('./banco-panel.js');
const { abrirEspejo } = require('./banco-espejo.js');
const { asentar } = require('./esperar.js');
const RAIZ = path.join(__dirname, '..');
const M = require(path.join(RAIZ, 'app', 'motor.js'));
const PU = require(path.join(RAIZ, 'app', 'puente.js'));
const NUBE = require(path.join(RAIZ, 'panel', 'nube.js'));

/* Un miércoles. Con el -05:00: la nube de mentira contesta en hora absoluta (…Z), y sin él
   el CRM abría cinco horas antes en el computador de GitHub, que vive en la de Londres. */
const AHORA = '2026-12-16T10:30:00-05:00';
const CLAVE = 'clave-de-prueba-bien-larga', PIN = '482913';
const copia = x => JSON.parse(JSON.stringify(x));
const visible = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

/* ------------------------------------------------------------- la cartera */
const CARLOS = { id: 'C1', numero: 1, nombre: 'Carlos Rincón', telefono: '3112457788', cedula: '1010101010', email: 'carlos@ejemplo.co', gestiones: [] };
const ANA = { id: 'C2', numero: 2, nombre: 'Ana Pérez', telefono: '3105550148', cedula: '52000111', email: 'ana@ejemplo.co', llaveBreb: '@anita123', gestiones: [] };
const LABORATORIO = { id: 'C9', numero: 9, nombre: 'Cliente De Prueba', telefono: '399' + '0000001', cedula: '1088432333', email: 'prueba@ejemplo.co', llaveBreb: '@pruebabreb', gestiones: [] };
/* 200.000 al 20 % hasta el 15-dic: 240.000 ese día, y 2.000 más por cada día de mora. */
function quincenal(o) {
  return Object.assign({ id: 'P1', numero: 1, socioId: 'C1', socioNombre: 'Carlos Rincón', telefono: '3112457788', capital: 200000, costoPct: 20,
    fechaDesembolso: '2026-12-02', cicloActual: '2026-12-15', prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, fechaCreacion: '2026-12-02T15:00:00.000Z' }, o);
}
/* 480.000 en dos cuotas: 336.000 el 15-dic y 288.000 el 30-dic. Todo el 15-dic: 576.000. */
function aCuotas(o) {
  const plan = M.construirPlanACuotas(480000, [{ fecha: '2026-12-15', pct: 20 }, { fecha: '2026-12-30', pct: 20 }], { fechaDesembolso: '2026-12-01' });
  return Object.assign({ id: 'P2', numero: 2, socioId: 'C2', socioNombre: 'Ana Pérez', telefono: '3105550148', capital: 480000, costoPct: 20, fechaDesembolso: '2026-12-01',
    cicloActual: plan.cuotas[0].fecha_corte, prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, planPagos: PU.planPagosDeAlta(plan), fechaCreacion: '2026-12-01T15:00:00.000Z' }, o);
}
const recien = o => quincenal(Object.assign({ id: 'P3', numero: 3, socioId: 'C2', socioNombre: 'Ana Pérez', capital: 300000, fechaDesembolso: '2026-12-16', cicloActual: '2026-12-30', fechaCreacion: '2026-12-16T15:00:00.000Z',
  consignarA: { medio: 'breb', llave: '@anita123', llave_tipo: 'alias', es_mia: true } }, o));

/* ---------------------------------------------- un movimiento, como lo da la base */
function pago(o) {
  const m = Object.assign({ id: 1, tipo: 'cobro', ambiente: 'real', origen: 'app', credito: 'CR-0001', credito_id: null, que: 'todo', cuota: null, monto: 240000, medio: 'BREB', estado: 'aprobado',
    ticket: 'TK1', llave: null, celular: '3112457788', nombre: 'Carlos Rincón', documento: '1010101010', creado_en: '2026-12-15T15:00:00.000Z', vence_en: '2026-12-15T15:15:00.000Z',
    pagado_en: '2026-12-15T15:05:00.000Z', pagado_dia: '2026-12-15', creado_dia: '2026-12-15', ojo: null, detalle: null, destino: null, titular: null,
    anotado_en: null, anotado_como: null, anotado_credito: null }, o);
  return Object.assign({ referencia: 'TG-PAGO' + m.id, monto_confirmado: m.estado === 'aprobado' ? m.monto : null, monto_final: m.estado === 'aprobado' ? m.monto - 1000 : null }, m);
}
const pagoDeAna = o => pago(Object.assign({ credito: 'CR-0002', celular: '3105550148', nombre: 'Ana Pérez', documento: '52000111', que: 'cuota', cuota: 1, monto: 336000 }, o));
function envio(o) {
  return Object.assign({ id: 50, tipo: 'desembolso', ambiente: 'real', origen: 'crm', credito: 'CR-0003', credito_id: 'P3', monto: 300000, medio: 'BREB', estado: 'pendiente', referencia: 'TG-ENVIO1', ticket: 'TKE',
    nombre: 'Ana Pérez', documento: '52000111', celular: '3105550148', destino: { medio: 'breb', llave: '@anita123', llave_tipo: 'alias' }, titular: { nombre: 'ANA PEREZ', documento_fin: '0111' },
    monto_confirmado: null, monto_final: null, detalle: null, creado_en: '2026-12-16T15:29:00.000Z', creado_dia: '2026-12-16', pagado_en: null, pagado_dia: null, vence_en: null, anotado_en: null, anotado_como: null }, o);
}
const aprobar = m => Object.assign(m, { estado: 'aprobado', monto_confirmado: m.monto, monto_final: m.monto + 2000, pagado_en: '2026-12-16T15:31:00.000Z', pagado_dia: '2026-12-16' });

/* ---------------------------------------------------------- la nube de mentira */
function nube(o) {
  const N = { movs: copia(o.movs || []), clave: CLAVE, pin: PIN, saldo: 1250000, titular: { nombre: 'ANA PEREZ', documento_fin: '0111', banco: 'NEQUI' }, pedidos: [], antes: {}, fn: {},
    ajustes: Object.assign({ quien: 'todos', ambiente: 'real', apagados: [], tope_envio: 3000000, tope_dia: 10000000, tiene_pin: true }, o.ajustes) };
  const de = id => N.movs.find(m => m.id === Number(id));
  const contesta = (estado, cuerpo) => { const t = cuerpo === undefined ? '' : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo); return { ok: estado < 400, status: estado, text: async () => t, json: async () => JSON.parse(t) }; };
  const hace = {
    tumipay_panel: () => ({ ok: true, ajustes: N.ajustes, ahora: '2026-12-16T15:30:00Z', movimientos: copia(N.movs) }),
    tumipay_tomar: c => { const m = de(c.p_id);
      if (!m || m.anotado_en || (m.tomado_por && m.tomado_por !== c.p_aparato)) return { ok: false, motivo: !m ? 'no_esta' : m.anotado_en ? 'ya_anotado' : 'otro_lo_tiene' };
      m.tomado_por = c.p_aparato; return { ok: true }; },
    tumipay_marcar: c => { const m = de(c.p_id); if (!m) return { ok: false, motivo: 'no_esta' };
      Object.assign(m, { anotado_en: c.p_como ? '2026-12-16T15:30:00Z' : null, anotado_como: c.p_como, anotado_credito: c.p_como ? c.p_credito : null }); return { ok: true, movimiento: copia(m) }; },
    tumipay_configurar: c => { const q = c.p_cambios.quien, a = c.p_cambios.apagados;
      if (q === 'todos' && N.ajustes.ambiente !== 'real') return { ok: false, motivo: 'en_pruebas' }; if (a && a.length >= 4) return { ok: false, motivo: 'sin_medios' };
      if (q) N.ajustes.quien = q; if (a) N.ajustes.apagados = a; return { ok: true }; },
    tumipay_poner_pin: c => { if (N.ajustes.tiene_pin && c.p_viejo !== N.pin) return { ok: false, motivo: 'pin' }; if (c.p_nuevo === '123456') return { ok: false, motivo: 'facil' };
      N.pin = c.p_nuevo; N.ajustes.tiene_pin = true; return { ok: true }; },
    crm_al_dia: () => Object.assign({ ambiente: N.ajustes.ambiente, ok: true, saldo: N.saldo, problema: null, revisados: 0, sin_saber: 0 }, N.fn),
    crm_cotejar: c => c.documento === '52000111' || c.documento === '1088432333' ? { ambiente: N.ajustes.ambiente, ok: true, coincide: true, titular: N.titular }
      : { ambiente: N.ajustes.ambiente, ok: false, motivo: 'otra_cedula', titular: N.titular },
    crm_enviar: c => { const x = c.datos, vivo = N.movs.find(m => m.tipo === 'desembolso' && m.credito_id === x.credito_id && m.estado !== 'rechazado' && m.estado !== 'error');
      if (vivo) return { ok: true, ya: true, movimiento: copia(vivo) };
      if (c.pin !== N.pin) return { ok: false, motivo: 'pin' };
      const m = envio({ id: 50 + N.movs.length, referencia: 'TG-ENVIO' + (N.movs.length + 1), ambiente: N.ajustes.ambiente, credito: x.credito, credito_id: x.credito_id, monto: x.monto, destino: x.destino, nombre: x.nombre, documento: x.documento, celular: x.celular });
      N.movs.unshift(m); return { ok: true, movimiento: copia(m) }; }
  };
  N.red = async (url, cfg) => {
    const cuerpo = cfg && cfg.body ? JSON.parse(cfg.body) : {}, f = /\/rpc\/(\w+)$/.exec(url), nombre = f ? f[1] : /\/functions\/v1\/tumipay$/.test(url) ? cuerpo.accion : url;
    N.pedidos.push({ nombre, cuerpo, cfg });
    const r = N.antes[nombre] ? await N.antes[nombre](cuerpo) : undefined;       // una falla a propósito
    if (r === 'red') throw new TypeError('Failed to fetch');
    if (r) return contesta(r.estado || 200, r.cuerpo);
    if (!hace[nombre]) return contesta(200, '[]');
    if ((cuerpo.p_clave || cuerpo.clave) !== N.clave) return contesta(200, { ok: false, motivo: 'clave' });
    const salida = hace[nombre](cuerpo);
    return N.seCorta === nombre ? Promise.reject(new TypeError('Failed to fetch')) : contesta(200, salida);   // lo hizo, y la respuesta se perdió
  };
  N.cuantos = nombre => N.pedidos.filter(p => p.nombre === nombre).length;
  N.ultimo = nombre => (N.pedidos.filter(p => p.nombre === nombre).pop() || {}).cuerpo;
  N.mov = de;
  return N;
}

/* ------------------------------------------------------- el CRM abierto */
async function abrir(o) {
  o = o || {};
  const N = nube(o), P = abrirPanel({ ahora: o.ahora || AHORA, red: N.red, sinTumipay: o.sinTumipay });
  P.cargarCartera(copia({ socios: o.socios || [CARLOS, ANA, LABORATORIO], prestamos: o.prestamos || [quincenal(), aCuotas()], respaldados: o.respaldados || [], config: { negocio: 'Tu Garantía' } }));
  P.ev('_selloDesdeDisco(false)');
  if (!o.sinNube) P.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: o.clave || CLAVE });
  const T = { P, N, abierto: false, esperas: [], preguntas: [], dice: true };
  P.ev('1');
  P.elems.modal.classList = { add() { T.abierto = true; }, remove() { T.abierto = false; }, contains: () => T.abierto, toggle() {} };
  P.ctx.confirm = t => { T.preguntas.push(String(t)); return typeof T.dice === 'function' ? T.dice(String(t)) : T.dice; };
  P.ctx._libro = o.libro || { ok: true, motivo: 'al-dia' };
  P.ev(`window.NubeCRM = { configurar(){}, apagar(){}, algoCambio(){}, accion(){}, estado(){ return { fase:'lista', cinta:{ fase:'al-dia', clase:'calma', l1:'', l2:'' } }; }, libroAlDia(){ return _libro; }, libroPorCliente(){ return _libro; } };`);
  Object.assign(T, {
    ev: c => P.ev(c), tp: P.ctx.TumiPayCRM,
    cred: id => JSON.parse(P.ev('JSON.stringify(DB.prestamos.concat(DB.respaldados||[]).find(x=>x.id===' + JSON.stringify(id) + '))')),
    disco: id => JSON.parse(P.almacen['joan_socios_v1'] || P.almacen[P.ev('KEY')]).prestamos.find(x => x.id === id),
    poner: (id, v) => { P.ev('document.getElementById(' + JSON.stringify(id) + ')').value = v; },
    de: id => P.ev('document.getElementById(' + JSON.stringify(id) + ')'),
    avisos: () => P.ctx._avisos || [],
    cuadro: () => visible(T.de('mBody').innerHTML), pestana: () => visible(T.de('tumiCuerpo').innerHTML), tablero: () => visible(T.de('avisoTumipay').innerHTML),
    reloj: iso => { const t = Date.parse(iso); P.ctx._t = t; P.ev('Date.now = () => _t'); },
    sigue: async () => { const e = T.esperas.shift(); if (e) e(); await asentar(16); return !!e; }
  });
  if (T.tp) T.tp.esperar = () => new Promise(ok => T.esperas.push(ok));
  if (!o.sinEntrar) { P.ev('document.getElementById("pinInput").value = (DB.config.pin = "482915")'); P.ev('entrar()'); await asentar(40); }
  return T;
}
const suSena = (T, id) => (T.cred(id).pagosTumipay || []).map(x => x.ref);

/* ============================================================================
 * 1. LO QUE SE ANOTA SOLO
 * ========================================================================== */
describe('un pago que llega por TumiPay se anota solo cuando la cuenta da exacta', () => {
  test('el crédito de un solo pago se cierra con la fecha en que pagó, no con la de hoy', async () => {
    const T = await abrir({ movs: [pago()] }), p = T.cred('P1');
    assert.equal(p.pagado, true);
    assert.equal(p.fechaPagado, '2026-12-15', 'pagó ayer, a tiempo: hoy ya tendría mora');
    assert.equal(T.disco('P1').pagado, true, 'quedó en el disco, no solo en la pantalla');
    assert.deepEqual(p.pagosTumipay.map(x => [x.ref, x.monto, x.medio, x.fecha]), [['TG-PAGO1', 240000, 'BREB', '2026-12-15']]);
    assert.deepEqual([T.N.mov(1).anotado_como, T.N.mov(1).anotado_credito], ['solo', 'CR-0001']);
    assert.deepEqual(T.avisos(), [], 'nadie tocó nada: ningún cuadro puede salirle a Joan encima');
    assert.equal(T.preguntas.length, 0);
    assert.equal(T.abierto, false);
  });

  test('deja lo mismo que habría dejado Joan registrándolo a mano con esa fecha', async () => {
    const solo = await abrir({ movs: [pago()] }), mano = await abrir({ sinTumipay: true });
    mano.dice = t => !/WhatsApp/.test(t);
    mano.ev("abrirPago('P1')"); mano.poner('pgFecha', '2026-12-15'); mano.poner('pgMonto', '240000'); mano.ev("cambioMonto('P1')"); mano.ev("pagarTotal('P1',{montoRecibido:240000})");
    const quita = p => { const x = Object.assign({}, p); delete x.pagosTumipay; return x; };
    assert.equal(mano.cred('P1').pagado, true, 'si a mano no cierra, esta comparación no mide nada');
    assert.deepEqual(quita(solo.cred('P1')), quita(mano.cred('P1')));
  });

  test('con mora también se anota sin preguntarle nada a nadie', async () => {
    const hoy = { creado_en: '2026-12-16T14:00:00.000Z', creado_dia: '2026-12-16', vence_en: '2026-12-16T14:15:00.000Z', pagado_en: '2026-12-16T14:05:00.000Z', pagado_dia: '2026-12-16' };
    const T = await abrir({ movs: [pago(Object.assign({ monto: 242000 }, hoy))] });
    assert.deepEqual([T.cred('P1').pagado, T.cred('P1').fechaPagado], [true, '2026-12-16']);
    assert.deepEqual([T.preguntas, T.avisos()], [[], []], 'una ventana que sale sola tapa lo que Joan esté haciendo');
  });

  test('la cuota completa, todo el crédito y un abono: cada uno en su sitio', async () => {
    const cuota = await abrir({ movs: [pagoDeAna()] });
    assert.deepEqual(PU.cuotasPlan(cuota.cred('P2')).map(c => [!!c.pagado, c.fechaPagado || null]), [[true, '2026-12-15'], [false, null]]);
    const todo = await abrir({ movs: [pagoDeAna({ que: 'todo', cuota: null, monto: 576000 })] });
    assert.equal(todo.cred('P2').pagado, true);
    const abono = await abrir({ movs: [pagoDeAna({ que: 'abono', monto: 100000 })] }), a = abono.cred('P2').abonosCapital;
    assert.equal(abono.cred('P2').pagado, false);
    assert.deepEqual(a.map(x => [x.id, x.fecha, x.recibido, x.cuotaPlan]), [['tp-TG-PAGO1', '2026-12-15', 100000, 1]]);
    for (const T of [cuota, todo, abono]) { assert.deepEqual(suSena(T, 'P2'), ['TG-PAGO1']); assert.equal(T.N.mov(1).anotado_como, 'solo'); assert.deepEqual([T.preguntas, T.avisos()], [[], []]); }
  });

  test('dos pagos del mismo crédito se anotan en el orden en que llegaron', async () => {
    const T = await abrir({ movs: [pagoDeAna({ id: 8, que: 'cuota', monto: 236000, pagado_en: '2026-12-15T20:00:00.000Z' }), pagoDeAna({ id: 7, que: 'abono', monto: 100000 })] });
    assert.deepEqual(suSena(T, 'P2'), ['TG-PAGO7', 'TG-PAGO8'], 'el abono de la mañana y el resto en la tarde');
    assert.equal(PU.cuotasPlan(T.cred('P2'))[0].pagado, true);
  });

  test('pidió la llave a las 11:55 p. m. y pagó a las 12:04: vale el valor que vio', async () => {
    const tarde = { creado_en: '2026-12-16T04:55:00.000Z', creado_dia: '2026-12-15', vence_en: '2026-12-16T05:10:00.000Z', pagado_en: '2026-12-16T05:04:00.000Z', pagado_dia: '2026-12-16' };
    const T = await abrir({ movs: [pago(tarde)] });
    assert.deepEqual([T.cred('P1').pagado, T.cred('P1').fechaPagado], [true, '2026-12-15']);
    /* Con un medio de horas (Efecty), pagar al otro día SÍ es pagar al otro día. */
    const otro = await abrir({ movs: [pago(Object.assign({}, tarde, { vence_en: '2026-12-16T05:10:00.000Z', pagado_en: '2026-12-16T14:00:00.000Z' }))] });
    assert.equal(otro.cred('P1').pagado, false, 'ese día ya debía 242.000');
    assert.match(otro.tp.porAnotar()[0].d.porque, /debía \$242\.000: faltan \$2\.000/);
  });
});

/* ============================================================================
 * 2. NUNCA DOS VECES
 * ========================================================================== */
describe('un pago no se anota dos veces', () => {
  test('lo tiene otro computador: este no toca el crédito', async () => {
    const T = await abrir({ movs: [pago({ tomado_por: 'crm-otro' })] });
    assert.equal(T.N.cuantos('tumipay_tomar'), 1);
    assert.equal(T.cred('P1').pagado, false);
    assert.equal(T.N.cuantos('tumipay_marcar'), 0);
  });

  test('se cayó la red después de escribirlo: la vez siguiente solo avisa', async () => {
    const T = await abrir({ movs: [pagoDeAna({ que: 'abono', monto: 100000 })], sinEntrar: true });
    T.N.antes.tumipay_marcar = () => 'red';
    T.poner('pinInput', T.ev('DB.config.pin = "482915"')); T.ev('entrar()'); await asentar(40);
    assert.equal(T.cred('P2').abonosCapital.length, 1);
    assert.equal(T.N.mov(1).anotado_en, null, 'la nube todavía no lo sabe');
    delete T.N.antes.tumipay_marcar; const tomas = T.N.cuantos('tumipay_tomar');
    await T.tp.vuelta(true);
    assert.equal(T.cred('P2').abonosCapital.length, 1, 'el mismo abono, una sola vez');
    assert.equal(T.N.mov(1).anotado_como, 'solo');
    assert.equal(T.N.cuantos('tumipay_tomar'), tomas, 'ya estaba escrito: no hay nada que tomar');
  });

  test('varias vueltas seguidas, y una encima de otra, no repiten nada', async () => {
    const T = await abrir({ movs: [pagoDeAna({ que: 'abono', monto: 100000 })] });
    await Promise.all([T.tp.vuelta(true), T.tp.vuelta(true), T.tp.actualizar()]); await T.tp.vuelta(true);
    assert.equal(T.cred('P2').abonosCapital.length, 1);
    assert.deepEqual(suSena(T, 'P2'), ['TG-PAGO1']);
    assert.equal(T.N.cuantos('tumipay_marcar'), 1);
  });

  test('Joan ya lo había anotado a mano: pregunta, no lo suma', async () => {
    const cerrado = await abrir({ prestamos: [quincenal({ pagado: true, fechaPagado: '2026-12-15' })], movs: [pago()] });
    assert.match(cerrado.tp.porAnotar()[0].d.porque, /ya está cerrado, con fecha .*\. ¿Lo cerraste con este mismo pago\?/);
    const abono = await abrir({ movs: [pagoDeAna({ que: 'abono', monto: 100000 })],
      prestamos: [aCuotas({ abonosCapital: [{ fecha: '2026-12-15', monto: 4000, cuotaPlan: 1, parcial: true, recibido: 100000, moraPagada: 0, costoPagado: 96000, id: 'ab1' }] })] });
    assert.equal(abono.cred('P2').abonosCapital.length, 1);
    assert.match(abono.tp.porAnotar()[0].d.porque, /ya tiene anotado un pago de \$100\.000\. ¿Es este mismo\?/);
    const p = aCuotas(); p.planPagos.cuotas[0].pagado = true; p.planPagos.cuotas[0].fechaPagado = '2026-12-15';
    const cuota = await abrir({ prestamos: [p], movs: [pagoDeAna()] });
    assert.match(cuota.tp.porAnotar()[0].d.porque, /Pagó la cuota 1 y el crédito va por la 2/);
    for (const T of [cerrado, abono, cuota]) assert.equal(T.N.cuantos('tumipay_marcar'), 0);
  });

  test('otro computador anotó un pago de ese crédito y aquí no ha llegado: no se calcula con el saldo viejo', async () => {
    const otro = pagoDeAna({ id: 1, anotado_en: '2026-12-16T15:27:00.000Z', anotado_como: 'solo', anotado_credito: 'CR-0002' });
    /* Un abono que aquí «daría exacto» como cuota 1, porque este computador no sabe que ya se pagó. */
    const T = await abrir({ movs: [otro, pagoDeAna({ id: 2, que: 'abono', monto: 100000, pagado_en: '2026-12-15T21:00:00.000Z' })] });
    assert.equal(T.cred('P2').abonosCapital.length, 0);
    assert.equal(T.N.cuantos('tumipay_tomar'), 0);
    assert.match(T.tp.estado().espera, /Otro computador acaba de anotar el pago de \$336\.000/);
    assert.equal(T.tp.cuenta().n, 0, 'es cuestión de minutos: todavía no es decisión de Joan');
    T.reloj('2026-12-16T15:50:00.000Z'); await T.tp.vuelta(true);
    assert.match(T.tp.porAnotar()[0].d.porque, /ya se anotó en este crédito, pero en este computador no aparece/);
    assert.equal(T.tp.cuenta().n, 1);
  });

  test('si el primero lo tiene otro computador, el segundo del mismo crédito también espera', async () => {
    const T = await abrir({ movs: [pagoDeAna({ id: 1, que: 'abono', monto: 100000, tomado_por: 'crm-otro' }), pagoDeAna({ id: 2, que: 'abono', monto: 50000, pagado_en: '2026-12-15T21:00:00.000Z' }), pago({ id: 3 })] });
    assert.equal(T.cred('P2').abonosCapital.length, 0);
    assert.equal(T.cred('P1').pagado, true, 'el de otro crédito no tiene por qué esperar');
  });

  test('lo anotó Joan mientras la base contestaba: se suelta', async () => {
    const T = await abrir({ movs: [pago()], sinEntrar: true });
    T.N.antes.tumipay_tomar = () => { T.ev("DB.prestamos[0].pagado=true;DB.prestamos[0].fechaPagado='2026-12-15'"); };
    T.poner('pinInput', T.ev('DB.config.pin = "482915"')); T.ev('entrar()'); await asentar(40);
    assert.equal(suSena(T, 'P1').length, 0);
    assert.equal(T.N.cuantos('tumipay_marcar'), 0);
  });

  test('al juntar dos computadores, el mismo pago es uno y dos pagos son dos', () => {
    const a = { id: 'P2', pagosTumipay: [{ ref: 'TG-A', monto: 1 }] }, b = { id: 'P2', pagosTumipay: [{ ref: 'TG-A', monto: 1 }, { ref: 'TG-B', monto: 1 }] };
    assert.deepEqual(NUBE.LISTAS_CREDITO.pagosTumipay, ['ref']);
    for (const f of [NUBE.fusionarFila(a, b), NUBE.fusionarFila(b, a)]) {
      assert.deepEqual(f.fila.pagosTumipay.map(x => x.ref).sort(), ['TG-A', 'TG-B']); assert.equal(f.hayChoque, false);
    }
  });

  test('lo enviado viaja con el crédito: contra nada no se pregunta; dos distintos, la tarjeta los dice en pesos', () => {
    const sale = { ref: 'TGD-1', monto: 200000, fecha: '2026-12-16' }, con = { id: 'P2', capital: 200000, desembolsoTumipay: sale }, sin = { id: 'P2', capital: 200000, gestiones: [{ fecha: 'x' }] };
    for (const f of [NUBE.fusionarFila(con, sin), NUBE.fusionarFila(sin, con)]) { assert.deepEqual(f.fila.desembolsoTumipay, sale); assert.equal(f.hayChoque, false); }
    const otro = Object.assign({}, sale, { monto: 150000 });
    assert.deepEqual(NUBE.fusionarFila(con, { id: 'P2', capital: 200000, desembolsoTumipay: otro }).pisables.map(x => x.campo), ['desembolsoTumipay']);
    const E = abrirEspejo({ cartera: { prestamos: [], socios: [], config: {} }, ahora: AHORA });
    E.ctx.__s = sale;
    assert.equal(E.ev("etiquetaCampo('desembolsoTumipay')"), 'Salió por TumiPay');
    assert.match(E.ev("valorCorto('desembolsoTumipay', __s, {})"), /^\$\s?200\.000 el 16/);
    assert.equal(E.ev("valorCorto('desembolsoTumipay', undefined, {})"), '(no estaba)');
    const hoja = fs.readFileSync(path.join(RAIZ, 'panel', 'subir.html'), 'utf8').replace(/\r/g, ''), i = hoja.indexOf('function muestra(v, campo, fila){');
    const caja = { PUENTE: PU, fechaCorta: x => String(x), pesosCO: n => '$' + n, resumenDelPlan: () => '', textoDecisionDelCierre: () => '', __s: sale }; vm.createContext(caja);
    vm.runInContext(hoja.slice(i, hoja.indexOf('\n}', i) + 2), caja);
    assert.equal(vm.runInContext("muestra(__s, 'desembolsoTumipay', {})", caja), '$200000 el 2026-12-16');
    assert.match(hoja.slice(hoja.indexOf('var CAMPOS_MIRABLES'), hoja.indexOf('var TABLAS')), /'desembolsoTumipay','desembolsoAMano'/);
  });
});

/* ============================================================================
 * 3. CUÁNDO NO SE PUEDE ESCRIBIR
 * ========================================================================== */
describe('no se escribe debajo de Joan ni sobre una cartera atrasada', () => {
  test('con un cuadro abierto, espera; al cerrarlo, se anota', async () => {
    const T = await abrir({ movs: [pago()], sinEntrar: true });
    T.ev('entrar'); T.poner('pinInput', T.ev('DB.config.pin = "482915"')); T.abierto = true; T.ev('entrar()'); await asentar(40);
    assert.equal(T.cred('P1').pagado, false);
    assert.match(T.tp.estado().espera, /en cuanto cierres el cuadro/);
    assert.equal(T.N.cuantos('tumipay_tomar'), 0, 'ni lo toma: otro computador sí podría anotarlo');
    T.abierto = false; await T.tp.vuelta(true);
    assert.equal(T.cred('P1').pagado, true);
    assert.equal(T.tp.estado().espera, '');
  });

  test('abrió un cuadro mientras la base contestaba: tampoco', async () => {
    const T = await abrir({ movs: [pago()], sinEntrar: true });
    T.N.antes.tumipay_tomar = () => { T.abierto = true; };
    T.poner('pinInput', T.ev('DB.config.pin = "482915"')); T.ev('entrar()'); await asentar(40);
    assert.equal(T.cred('P1').pagado, false);
    T.abierto = false; delete T.N.antes.tumipay_tomar; await T.tp.vuelta(true);
    assert.equal(T.cred('P1').pagado, true, 'el mismo computador que lo tomó lo puede anotar después');
  });

  test('otra pestaña guardó algo: no la pisa, y dice que hay que recargar', async () => {
    const T = await abrir({ movs: [pago()], sinEntrar: true });
    T.N.antes.tumipay_panel = () => { if (T.ya) return; T.ya = 1; const k = T.ev('KEY'), d = JSON.parse(T.P.almacen[k]); d.socios.push({ id: 'C77', nombre: 'Otra' }); d.sello = 'otra-pestana'; T.P.almacen[k] = JSON.stringify(d); T.ev('_libroSinGuardar=true'); };
    T.poner('pinInput', T.ev('DB.config.pin = "482915"')); T.ev('entrar()'); await asentar(40);
    assert.equal(T.cred('P1').pagado, false);
    assert.match(T.tp.estado().espera, /Otra pestaña del CRM guardó algo: recarga/);
  });

  test('la cartera va atrasada con la nube: solo espera el cliente que difiere', async () => {
    const movs = () => [pago({ id: 1 }), pagoDeAna({ id: 2 })];
    const T = await abrir({ movs: movs(), libro: { ok: false, motivo: 'nube-mas-nueva', clientes: { C1: { masNueva: true } } } });
    assert.equal(T.cred('P1').pagado, false, 'a Carlos le falta algo que está en la nube');
    assert.equal(PU.cuotasPlan(T.cred('P2'))[0].pagado, true, 'Ana está al día: la suya sí');
    assert.match(T.tp.estado().espera, /no está al día en este computador/);
    const nada = await abrir({ movs: movs(), libro: { ok: false, motivo: 'comparando' } });
    assert.equal(nada.cred('P2').planPagos.cuotas[0].pagado, false);
    assert.match(nada.tp.estado().espera, /Comparando tu cartera con la de la nube/);
    const suelto = await abrir({ movs: movs(), libro: { ok: false, motivo: 'en-discusion', clientes: {}, sinCliente: 1 } });
    assert.equal(suelto.cred('P1').pagado, false, 'hay una diferencia que no se sabe de quién es');
  });
});

/* ============================================================================
 * 4. LO QUE DECIDE JOAN
 * ========================================================================== */
describe('cuando no da exacto, decide Joan', () => {
  const razon = async o => { const T = await abrir(o), x = T.tp.porAnotar()[0]; assert.equal(x.d.como, 'tu'); assert.equal(T.N.cuantos('tumipay_tomar'), 0); return x.d.porque; };

  test('cada caso dice por qué, en palabras de Joan', async () => {
    assert.match(await razon({ movs: [pago({ monto: 100000 })] }), /debía \$240\.000: faltan \$140\.000\. ¿Abona/);
    assert.match(await razon({ movs: [pago({ monto: 250000 })] }), /debía \$240\.000: sobran \$10\.000/);
    assert.match(await razon({ movs: [pagoDeAna({ monto: 300000 })] }), /Quiso pagar la cuota completa y no alcanzó: de la cuota 1 quedan \$36\.000/);
    assert.match(await razon({ movs: [pagoDeAna({ monto: 624000, que: 'todo', cuota: null })] }), /sobran \$48\.000/);
    assert.match(await razon({ movs: [pago({ credito: 'CR-0099' })] }), /El crédito CR-0099 no está en este computador/);
    assert.match(await razon({ movs: [pago({ origen: 'hub', credito: null, que: null })] }), /desde la página de TumiPay, no desde la app/);
    assert.match(await razon({ movs: [pago({ ojo: 'TumiPay confirmó otro monto' })] }), /TumiPay confirmó otro monto/);
    assert.match(await razon({ movs: [pago({ monto: 242000, pagado_dia: '2026-12-16', creado_dia: '2026-12-16' })],
      prestamos: [quincenal({ prorrogas: [{ fecha: '2026-12-17', ciclo: '2026-12-15', monto: 40000 }] })] }), /ya tiene algo anotado después de ese día|debía/);
  });

  test('el de después no se anota mientras el de antes espera', async () => {
    const T = await abrir({ movs: [pagoDeAna({ id: 2, que: 'abono', monto: 50000, pagado_en: '2026-12-15T21:00:00.000Z' }), pagoDeAna({ id: 1, monto: 300000 })] });
    assert.deepEqual(T.tp.porAnotar().map(x => [x.m.id, x.d.como]), [[1, 'tu'], [2, 'tu']]);
    assert.match(T.tp.porAnotar()[1].d.porque, /Antes de este hay otro pago del mismo crédito/);
    assert.equal(T.cred('P2').abonosCapital.length, 0);
  });

  test('lo avisa en el Tablero y en el número del menú, y la pestaña trae los botones', async () => {
    const T = await abrir({ movs: [pago({ monto: 100000 })] });
    assert.match(T.tablero(), /Llegó un pago por TumiPay y te toca decidir a dónde va: Carlos Rincón \$100\.000/);
    assert.deepEqual(copia(T.tp.cuenta()), { n: 1, falla: false, que: '1 pago(s) que te toca decidir' });
    T.ev("irA('tumipay')"); await asentar(20);
    const h = T.de('tumiCuerpo').innerHTML;
    assert.match(visible(h), /Decides tú .*Carlos Rincón pagó \$100\.000 por Bre-B/);
    assert.ok(h.includes("TumiPayCRM.registrarlo(1,'P1')") && h.includes("TumiPayCRM.yaEstaba(1,'P1')") && h.includes('TumiPayCRM.aparte(1)'));
  });

  test('«Registrarlo» abre el cobro de siempre con la fecha y el monto; al registrarlo, queda marcado', async () => {
    const T = await abrir({ movs: [pagoDeAna({ monto: 300000 })] });
    T.dice = t => !/WhatsApp/.test(t);
    await T.tp.registrarlo(1, 'P2');
    assert.equal(T.abierto, true);
    assert.deepEqual([T.de('pgFecha').value, T.de('pgMonto').value], ['2026-12-15', '300000']);
    T.ev("registrarCobro('P2')"); await asentar(20);
    assert.deepEqual(T.cred('P2').abonosCapital.map(a => a.recibido), [300000]);
    assert.deepEqual(suSena(T, 'P2'), ['TG-PAGO1']);
    assert.deepEqual([T.N.mov(1).anotado_como, T.N.mov(1).anotado_credito], ['joan', 'CR-0002']);
    assert.equal(T.tp.cuenta().n, 0); assert.ok(!/te toca decidir/.test(T.tablero()), 'el aviso del Tablero se quita al registrarlo, no al minuto');
    await T.tp.vuelta(true);
    assert.equal(T.cred('P2').abonosCapital.length, 1);
  });

  test('«Registrarlo» y cerrar sin hacer nada: sigue esperando', async () => {
    const T = await abrir({ movs: [pagoDeAna({ monto: 300000 })] });
    await T.tp.registrarlo(1, 'P2'); T.ev('cerrarModal()'); await asentar(20);
    assert.equal(T.N.mov(1).anotado_en, null);
    assert.equal(suSena(T, 'P2').length, 0);
    /* Y cobrar OTRO crédito después no marca este. */
    T.dice = t => !/WhatsApp/.test(t);
    T.ev("abrirPago('P1')"); T.poner('pgFecha', '2026-12-15'); T.ev("pagarTotal('P1',{montoRecibido:240000})"); await asentar(20);
    assert.equal(T.cred('P1').pagado, true);
    assert.equal(T.N.mov(1).anotado_en, null);
  });

  test('«Ya lo anoté» no cambia una sola cifra; «No va a ningún crédito» se puede deshacer', async () => {
    const T = await abrir({ prestamos: [quincenal({ pagado: true, fechaPagado: '2026-12-15' })], movs: [pago()] }), antes = T.cred('P1');
    await T.tp.yaEstaba(1, 'P1');
    const despues = T.cred('P1'); assert.deepEqual(despues.pagosTumipay.map(x => x.ref), ['TG-PAGO1']); delete despues.pagosTumipay;
    assert.deepEqual(despues, antes);
    assert.equal(T.N.mov(1).anotado_como, 'joan');
    const O = await abrir({ movs: [pago({ origen: 'hub', credito: null, documento: null, celular: null, nombre: 'ALGUIEN' })] });
    await O.tp.aparte(1); assert.equal(O.N.mov(1).anotado_como, 'aparte'); assert.equal(O.tp.porAnotar().length, 0);
    await O.tp.deshacer(1); assert.equal(O.N.mov(1).anotado_en, null); assert.equal(O.tp.porAnotar().length, 1);
    O.dice = false; await O.tp.aparte(1); assert.equal(O.N.mov(1).anotado_en, null, 'dijo que no');
  });

  test('un cobro hecho desde la página de TumiPay se le busca al cliente por su cédula', async () => {
    const T = await abrir({ movs: [pago({ origen: 'hub', credito: null, que: null, documento: '52000111', celular: null, nombre: 'ANA P', monto: 50000 })] });
    T.ev("irA('tumipay')"); await asentar(20);
    assert.ok(T.de('tumiCuerpo').innerHTML.includes("TumiPayCRM.registrarlo(1,'P2')"), 'ofrece el crédito abierto de Ana');
    assert.match(T.pestana(), /Registrarlo en CR-0002/);
  });

  test('un texto de afuera no se vuelve página', async () => {
    const T = await abrir({ movs: [pago({ origen: 'hub', credito: null, documento: null, celular: null, nombre: '<img src=x onerror=alert(1)>', ojo: '<b onclick="x">ojo</b>' })] });
    T.ev("irA('tumipay')"); await asentar(20);
    for (const h of [T.de('tumiCuerpo').innerHTML, T.de('avisoTumipay').innerHTML]) { assert.ok(!/<img/.test(h)); assert.ok(!/<b onclick/.test(h)); }
  });
});

/* ============================================================================
 * 5. ENVIAR LA PLATA
 * ========================================================================== */
describe('desembolsar por TumiPay', () => {
  const conEnvio = o => abrir(Object.assign({ prestamos: [recien()] }, o));
  const abrirlo = async (T, id) => { T.tp.abrirEnvio(id || 'P3'); await asentar(16); };
  const pinYEnviar = async (T, pin) => { T.poner('tpPin', pin || PIN); T.tp.pintarBoton(); const b = T.de('tpEnviar'); assert.equal(b.disabled, false, 'el botón dice: ' + b.textContent); await Promise.race([T.tp.enviar(), asentar(30)]); await asentar(8); };

  test('arma todo desde la ficha: a quién, cuánto, a dónde, el saldo y de quién es la cuenta', async () => {
    const T = await conEnvio(); await abrirlo(T);
    assert.match(T.cuadro(), /Ana Pérez CC 52000111 · 3105550148 · ana@ejemplo\.co/);
    assert.match(T.cuadro(), /Destino que dio al aceptar .*@anita123.* Monto \$300\.000/);
    assert.match(visible(T.de('tpSaldo').innerHTML), /\$1\.250\.000 → queda \$950\.000 menos el costo/);
    assert.match(visible(T.de('tpCotejo').innerHTML), /✓ La cédula coincide con la del cliente\. TumiPay dice: titular ANA PEREZ · cédula terminada en 0111/);
    assert.deepEqual([T.de('tpEnviar').disabled, T.de('tpEnviar').textContent], [true, 'Escribe tu PIN']);
    T.poner('tpPin', PIN); T.tp.pintarBoton();
    assert.deepEqual([T.de('tpEnviar').disabled, T.de('tpEnviar').textContent], [false, 'Enviar $300.000 a Ana Pérez']);
  });

  test('«Desembolsado» solo cuando TumiPay lo confirma, y entonces queda en el crédito', async () => {
    const T = await conEnvio(); await abrirlo(T); await pinYEnviar(T);
    const d = T.N.ultimo('crm_enviar').datos;
    assert.deepEqual([d.credito_id, d.credito, d.monto, d.documento, d.tipo_doc, d.celular, d.correo, d.destino.llave], ['P3', 'CR-0003', 300000, '52000111', 'CC', '3105550148', 'ana@ejemplo.co', '@anita123']);
    assert.match(T.cuadro(), /⏳ Enviado, esperando a TumiPay/);
    assert.equal(T.cred('P3').desembolsoTumipay, undefined);
    await T.sigue(); assert.match(T.cuadro(), /esperando a TumiPay/, 'sigue pendiente');
    aprobar(T.N.movs[0]); await T.sigue();
    assert.match(T.cuadro(), /✓ Desembolsado\. TumiPay confirmó los \$300\.000 a Ana.*Te cobró TumiPay \$2\.000/);
    assert.deepEqual([T.disco('P3').desembolsoTumipay.ref, T.disco('P3').desembolsoTumipay.monto], ['TG-ENVIO1', 300000]);
    assert.equal(T.tp.puedeEnviar('P3'), false);
    assert.match(visible(T.tp.enLaFicha('P3')), /La plata salió por TumiPay \$300\.000/);
    assert.equal(T.N.cuantos('crm_enviar'), 1);
  });

  test('el PIN no se guarda, no queda en la página, y el malo no manda nada', async () => {
    const T = await conEnvio(); await abrirlo(T); await pinYEnviar(T, '111222');
    assert.match(visible(T.de('tpMal').innerHTML), /Ese no es tu PIN de envíos\. No salió nada\./);
    assert.equal(T.N.movs.length, 0);
    T.ev('cerrarModal()');
    assert.equal(T.de('tpPin').value, '');
    assert.ok(!Object.keys(T.P.almacen).some(k => String(T.P.almacen[k]).includes('111222')));
  });

  test('NO SUPE SI SALIÓ: lo dice, no deja reintentar y sigue preguntando', async () => {
    for (const como of ['cortada', 'base', 'duda']) {
      const T = await conEnvio(); await abrirlo(T);
      if (como === 'cortada') T.N.seCorta = 'crm_enviar';                     // la pieza lo hizo, la respuesta se perdió
      else T.N.antes.crm_enviar = () => { T.N.movs.unshift(envio({ detalle: como === 'duda' ? 'No supimos si TumiPay lo recibió.' : null }));
        return como === 'base' ? { estado: 503, cuerpo: { ok: false, motivo: 'base' } } : { cuerpo: { ok: true, duda: true, movimiento: copia(T.N.movs[0]) } }; };
      await pinYEnviar(T);
      assert.match(T.cuadro(), /No supe si alcanzó a salir\. No la envíes por otro lado/, como);
      assert.ok(!/enviar\(\)|aMano\(\)|abrirEnvio\(/.test(T.de('mBody').innerHTML), como + ': el cuadro ofrece mandarla otra vez');
      await T.sigue(); aprobar(T.N.movs[0]); await T.sigue();
      assert.match(T.cuadro(), /✓ Desembolsado/, como);
      assert.equal(T.N.cuantos('crm_enviar'), 1, como);
    }
  });

  test('el pedido no llegó nunca: a los dos minutos sin rastro en la nube, deja intentarlo otra vez', async () => {
    const T = await conEnvio(); await abrirlo(T);
    T.N.antes.crm_enviar = () => 'red'; await pinYEnviar(T);
    T.reloj('2026-12-16T15:31:30.000Z'); await T.sigue(); await T.sigue();
    assert.match(T.cuadro(), /No supe si alcanzó a salir/, 'todavía es muy pronto para decir que no');
    T.reloj('2026-12-16T15:33:00.000Z'); await T.sigue(); await asentar(16);
    assert.match(visible(T.de('tpMal').innerHTML), /no alcanzó a llegar a la nube: no salió nada/);
    delete T.N.antes.crm_enviar; await pinYEnviar(T);
    assert.match(T.cuadro(), /Enviado, esperando a TumiPay/);
  });

  test('TumiPay lo rechazó: dice por qué, y el crédito no queda desembolsado', async () => {
    const T = await conEnvio(); await abrirlo(T); await pinYEnviar(T);
    Object.assign(T.N.movs[0], { estado: 'rechazado', detalle: 'La cuenta no existe.' }); await T.sigue();
    assert.match(T.cuadro(), /La plata NO salió\. La cuenta no existe\./);
    assert.equal(T.cred('P3').desembolsoTumipay, undefined);
    T.ev('cerrarModal()');
    assert.match(T.tablero(), /La plata de Ana Pérez \(\$300\.000\) NO salió\. La cuenta no existe\./);
    /* El reintento es un envío NUEVO: el rechazado de antes no puede contar como su respuesta. */
    await abrirlo(T); T.N.antes.crm_enviar = () => { T.N.movs.unshift(envio({ id: 60, referencia: 'TG-ENVIO2' })); return 'red'; };
    await pinYEnviar(T); await T.sigue();
    assert.ok(!/NO salió/.test(T.cuadro()), 'mostró el rechazo viejo como si fuera el de ahora');
    aprobar(T.N.movs[0]); await T.sigue();
    assert.match(T.cuadro(), /✓ Desembolsado/);
    assert.equal(T.tablero().includes('NO salió'), false);
  });

  test('la cuenta de otra cédula no se puede, y la que TumiPay no conoce pide comprobarla', async () => {
    const T = await conEnvio({ socios: [Object.assign({}, ANA, { cedula: '79000222' })] }); await abrirlo(T); T.poner('tpPin', PIN); T.tp.pintarBoton();
    assert.match(visible(T.de('tpCotejo').innerHTML), /Esa cuenta está a nombre de otra cédula\. TumiPay dice: titular ANA PEREZ.*No se puede enviar/);
    assert.equal(T.de('tpEnviar').disabled, true);
    await T.tp.enviar(); assert.equal(T.N.cuantos('crm_enviar'), 0);
    const O = await conEnvio(); O.N.antes.crm_cotejar = () => ({ cuerpo: { ok: true, ambiente: 'real', coincide: null, titular: { banco: 'BANCOLOMBIA' } } });
    await abrirlo(O); O.poner('tpPin', PIN); O.tp.pintarBoton();
    assert.equal(O.de('tpEnviar').textContent, 'Comprueba de quién es y marca la casilla');
    O.tp.aceptar(true); assert.equal(O.de('tpEnviar').disabled, false);
    await pinYEnviar(O); assert.equal(O.N.ultimo('crm_enviar').sin_cotejar, true);
    assert.equal(T.N.pedidos.filter(p => p.nombre === 'crm_enviar' && p.cuerpo.sin_cotejar).length, 0);
  });

  test('cambiar la cuenta obliga a mirar de nuevo de quién es', async () => {
    const T = await conEnvio({ socios: [Object.assign({}, ANA, { nequi: '3105550148' })] }); await abrirlo(T); T.poner('tpPin', PIN);
    T.tp.cambiar(); assert.match(T.cuadro(), /¿A dónde va\?.*La del crédito.*El Nequi de su ficha.*Otra cuenta a nombre de Ana/);
    let soltar; T.N.antes.crm_cotejar = () => new Promise(ok => { soltar = () => ok(undefined); });
    T.tp.elegir(1); await asentar(4);
    assert.deepEqual([T.de('tpEnviar').disabled, T.de('tpEnviar').textContent], [true, 'Mirando de quién es la cuenta…']);
    soltar(); await asentar(12); assert.equal(T.de('tpEnviar').disabled, false);
    delete T.N.antes.crm_cotejar; await pinYEnviar(T);
    assert.deepEqual([T.N.ultimo('crm_enviar').datos.destino.medio, T.N.ultimo('crm_enviar').datos.destino.numero], ['nequi', '3105550148']);
  });

  test('escribió otra cuenta y tocó «Enviar» sin salir del campo: no sale hasta mirar de quién es', async () => {
    const T = await conEnvio(); await abrirlo(T); T.tp.cambiar(); await T.tp.elegir('otra');
    T.poner('tpNumero', '@anita123'); await T.tp.cotejar(); T.poner('tpPin', PIN); T.tp.pintarBoton();
    assert.equal(T.de('tpEnviar').disabled, false);
    T.poner('tpNumero', '@otrapersona'); await T.tp.enviar();
    assert.equal(T.N.cuantos('crm_enviar'), 0, 'lo que se miró fue la otra cuenta');
    T.tp.pintarBoton(); assert.equal(T.de('tpEnviar').textContent, 'Mirando de quién es la cuenta…');
    await T.tp.cotejar(); await pinYEnviar(T); assert.equal(T.N.ultimo('crm_enviar').datos.destino.llave, '@otrapersona');
  });

  test('otra pestaña guardó mientras salía la plata: se dice, y no se toca nada hasta recargar', async () => {
    const T = await conEnvio(); await abrirlo(T); await pinYEnviar(T);
    const clave = T.ev('KEY'), otra = JSON.parse(T.P.almacen[clave]); otra.socios[0].notas = 'lo que escribió la otra pestaña'; T.P.almacen[clave] = JSON.stringify(otra);
    aprobar(T.N.movs[0]); await T.sigue();
    assert.match(T.cuadro(), /✓ Desembolsado.*La plata sí salió, pero otra pestaña del CRM guardó algo y no pude escribirlo en el crédito. Recarga la página/);
    assert.equal(T.cred('P3').desembolsoTumipay, undefined, 'ni en la memoria: no quedaría en el disco');
    assert.equal(JSON.parse(T.P.almacen[clave]).socios[0].notas, 'lo que escribió la otra pestaña');
  });

  test('lo que faltaba en la ficha se pide ahí, se guarda, y no se le pega a otro cliente', async () => {
    const sin = Object.assign({}, ANA, { email: '', cedula: '' }), otra = Object.assign({}, ANA, { id: 'C3', numero: 3, nombre: 'Rosa Gil', telefono: '3125550199', cedula: '', email: '', llaveBreb: '@rosita' });
    const T = await abrir({ socios: [sin, otra], prestamos: [recien(), recien({ id: 'P4', numero: 4, socioId: 'C3', socioNombre: 'Rosa Gil', consignarA: null })] });
    await abrirlo(T); T.poner('tpPin', PIN); T.tp.pintarBoton(); assert.equal(T.de('tpEnviar').textContent, 'Falta la cédula');
    T.poner('tpCedula', '52.000.111'); await T.tp.cotejar(); assert.equal(T.de('tpEnviar').textContent, 'Falta el correo');
    T.poner('tpCorreo', 'Ana@Ejemplo.co'); await pinYEnviar(T);
    const s = JSON.parse(T.ev('JSON.stringify(DB.socios[0])')); assert.deepEqual([s.cedula, s.email], ['52000111', 'ana@ejemplo.co']);
    T.ev('cerrarModal()'); await asentar(8); await abrirlo(T, 'P4');
    const campos = T.de('mBody').innerHTML; assert.ok(!campos.includes('52.000.111') && !campos.includes('Ana@Ejemplo.co'), 'el cuadro de Rosa trae escrito lo de Ana');
  });

  test('no alcanza el saldo: lo dice con la cifra y no deja', async () => {
    const T = await conEnvio(); T.N.saldo = 120000; T.N.movs = []; await T.tp.vuelta(true); await abrirlo(T); T.poner('tpPin', PIN); T.tp.pintarBoton();
    assert.match(visible(T.de('tpSaldo').innerHTML), /No alcanza: faltan \$180\.000\. Tu saldo crece con lo que los clientes te pagan/);
    assert.equal(T.de('tpEnviar').disabled, true);
  });

  test('un crédito con un envío en camino muestra ese, no otro formulario', async () => {
    const T = await conEnvio({ movs: [envio()] });
    assert.match(visible(T.tp.enLaFicha('P3')), /Envío por TumiPay sin confirmar · ver en qué va/);
    await abrirlo(T); assert.match(T.cuadro(), /Enviado, esperando a TumiPay/); assert.equal(T.N.cuantos('crm_enviar'), 0);
    aprobar(T.N.movs[0]); T.ev('cerrarModal()'); await T.tp.vuelta(true);
    assert.equal(T.disco('P3').desembolsoTumipay.ref, 'TG-ENVIO1', 'se confirma aunque el cuadro esté cerrado');
  });

  test('solo se ofrece para lo recién hecho, sin pagos, y con todo conectado', async () => {
    const T = await abrir({ prestamos: [recien(), recien({ id: 'P5', numero: 5, fechaDesembolso: '2026-12-13' }), recien({ id: 'P6', numero: 6, fechaDesembolso: '2026-12-01' }), recien({ id: 'P7', numero: 7, prorrogas: [{ fecha: '2026-12-16', ciclo: '2026-12-30', monto: 1 }] })] });
    assert.deepEqual(['P3', 'P5', 'P6', 'P7'].map(i => T.tp.puedeEnviar(i)), [true, true, false, false]);
    assert.deepEqual(['P3', 'P5'].map(i => T.tp.puedeEnviar(i, true)), [true, false], 'el de hace tres días ya se giró: no se abre solo');
    for (const fn of [{ problema: 'llaves' }, { ok: false, motivo: 'sin_llaves', faltan: ['TUMIPAY_USUARIO'] }]) {
      const O = await abrir({ prestamos: [recien()], sinEntrar: true }); O.N.fn = fn; O.poner('pinInput', O.ev('DB.config.pin = "482915"')); O.ev('entrar()'); await asentar(40);
      assert.equal(O.tp.puedeEnviar('P3', true), false);
    }
  });

  test('«La envío yo por otro lado»: da la cuenta para copiar, y después avisa si se quiere mandar también por aquí', async () => {
    const T = await conEnvio(); await abrirlo(T); T.dice = false; T.tp.aMano();
    assert.equal(T.cred('P3').desembolsoAMano, '2026-12-16');
    assert.match(T.preguntas.pop(), /300\.000[\s\S]*@anita123[\s\S]*bienvenida por WhatsApp/);
    await abrirlo(T); assert.match(T.cuadro(), /Ojo: el .* dijiste que esta plata la enviabas tú por otro lado\. Si ya salió, esto la manda otra vez/);
  });
});

/* ============================================================================
 * 6. AL REGISTRAR UN CRÉDITO
 * ========================================================================== */
describe('registrar un crédito abre el envío; sin TumiPay, todo queda como antes', () => {
  const registrar = (T, fecha) => { T.dice = t => !/WhatsApp/.test(t); T.ev('nuevoCredito()'); for (const [k, v] of [['qNombre', 'Ana Pérez'], ['qTel', '3105550148'], ['qCap', '300000'], ['qFecha', fecha]]) T.poner(k, v); T.ev('guardarRapido()'); return JSON.parse(T.ev('JSON.stringify(DB.prestamos[DB.prestamos.length-1])')); };

  test('de hoy: se abre solo el cuadro de enviar', async () => {
    const T = await abrir({ prestamos: [] }), p = registrar(T, '2026-12-16'); await asentar(16);
    assert.equal(p.capital, 300000);
    assert.equal(T.abierto, true); assert.equal(T.de('mTitle').textContent, 'Desembolsar por TumiPay');
    assert.ok(!T.preguntas.some(t => /bienvenida/.test(t)), 'la bienvenida va después de que la plata salga');
  });

  test('con fecha de otro día, sin el módulo, o con TumiPay caído: el aviso de siempre', async () => {
    const pasado = await abrir({ prestamos: [] }); registrar(pasado, '2026-12-10');
    const sin = await abrir({ prestamos: [], sinTumipay: true }); registrar(sin, '2026-12-16');
    const caido = await abrir({ prestamos: [], sinEntrar: true }); caido.N.antes.tumipay_panel = () => 'red'; caido.poner('pinInput', caido.ev('DB.config.pin = "482915"')); caido.ev('entrar()'); await asentar(40); registrar(caido, '2026-12-16');
    for (const T of [pasado, sin, caido]) { assert.ok(T.preguntas.some(t => /registrado para Ana Pérez[\s\S]*bienvenida por WhatsApp/.test(t))); assert.notEqual(T.de('mTitle').textContent, 'Desembolsar por TumiPay'); }
  });

  test('cobrar a mano no cambió: pregunta y avisa igual que siempre', async () => {
    const T = await abrir(); T.dice = t => !/WhatsApp/.test(t);
    T.ev("abrirPago('P1')"); T.poner('pgFecha', '2026-12-15'); T.ev("pagarTotal('P1',{montoRecibido:240000})");
    assert.equal(T.cred('P1').pagado, true);
    assert.equal(T.cred('P1').pagosTumipay, undefined);
    assert.ok(T.preguntas.length + T.avisos().length > 0, 'a mano sí se le habla a Joan');
  });
});

/* ============================================================================
 * 7. LAS PRUEBAS NO TOCAN A NADIE DE VERDAD
 * ========================================================================== */
describe('con las llaves de prueba', () => {
  const ajustes = { ambiente: 'pruebas', quien: 'prueba' };
  test('un pago de mentira no se le anota a un cliente de verdad; al de prueba, sí', async () => {
    const lab = quincenal({ id: 'P9', numero: 9, socioId: 'C9', socioNombre: 'Cliente De Prueba', telefono: LABORATORIO.telefono });
    const T = await abrir({ ajustes, prestamos: [quincenal(), lab], movs: [pago({ id: 1, ambiente: 'pruebas' }), pago({ id: 2, ambiente: 'pruebas', credito: 'CR-0009', celular: LABORATORIO.telefono, documento: LABORATORIO.cedula })] });
    assert.equal(T.cred('P1').pagado, false);
    assert.equal(T.cred('P9').pagado, true);
    assert.equal(T.tp.cuenta().n, 0, 'lo de mentira no le pide decisiones');
    T.ev("irA('tumipay')"); await asentar(20);
    assert.match(T.pestana(), /ESTÁS EN PRUEBAS: aquí no se mueve plata de verdad/);
    assert.match(T.pestana(), /De prueba: no se anota/);
  });

  test('el envío solo se ofrece al cliente de prueba, y el botón de la app no se puede encender para todos', async () => {
    const T = await abrir({ ajustes, prestamos: [recien(), recien({ id: 'P9', numero: 9, socioId: 'C9', socioNombre: 'Cliente De Prueba' })] });
    assert.deepEqual([T.tp.puedeEnviar('P3'), T.tp.puedeEnviar('P9')], [false, true]);
    T.tp.abrirEnvio('P9'); await asentar(12); assert.match(T.cuadro(), /PRUEBAS: aquí no se mueve plata de verdad/);
    T.ev('cerrarModal()'); await T.tp.configurarBoton({ quien: 'todos' });
    assert.match(T.avisos().pop(), /Con las llaves de prueba no se le puede mostrar a todos/);
    assert.equal(T.N.ajustes.quien, 'prueba');
  });
});

/* ============================================================================
 * 8. CUANDO ALGO FALTA O FALLA, SE DICE QUÉ Y DÓNDE
 * ========================================================================== */
describe('lo que falta, con nombre propio', () => {
  const abrirMal = async (o, romper) => { const T = await abrir(Object.assign({ sinEntrar: true }, o)); romper(T.N, T); T.poner('pinInput', T.ev('DB.config.pin = "482915"')); T.ev('entrar()'); await asentar(40); T.ev("irA('tumipay')"); await asentar(20); return T; };

  test('la base sin instalar, la pieza, las llaves y TumiPay: cada una dice la suya', async () => {
    const casos = [
      [N => { N.antes.tumipay_panel = () => ({ estado: 404, cuerpo: '{}' }); }, /Tu nube todavía no tiene encendidos los pagos de TumiPay/],
      [N => { N.antes.crm_al_dia = () => ({ estado: 404, cuerpo: '{"code":"NOT_FOUND"}' }); }, /La parte de tu nube que habla con TumiPay no contesta/],
      [N => { N.antes.crm_al_dia = () => ({ estado: 401, cuerpo: '{"msg":"Missing authorization header"}' }); }, /Un ajuste de tu nube no deja pasar los pagos de TumiPay/],
      [N => { N.fn = { ok: false, motivo: 'sin_llaves', faltan: ['TUMIPAY_CLAVE'] }; }, /Falta una llave de TumiPay en tu nube\..*las pegas tú/],
      [N => { N.fn = { problema: 'llaves' }; }, /TumiPay no reconoce las llaves/],
      [N => { N.fn = { problema: 'sin_respuesta' }; }, /TumiPay no contestó/],
      [N => { N.antes.tumipay_panel = () => 'red'; }, /No pude preguntarle a la nube/]
    ];
    /* 23-dic-2026 — y ninguna nombra archivos, ajustes ni el nombre de una llave. */
    for (const [romper, dice] of casos) { const p = (await abrirMal({}, romper)).pestana(); assert.match(p, dice); assert.doesNotMatch(p, /TUMIPAY_[A-Z]|Verify JWT|Edge Function/); assert.doesNotMatch(p, require('./textos-de-pantalla').TECNICO); }
    const sin = await abrir({ sinNube: true }); sin.ev("irA('tumipay')"); await asentar(10);
    assert.match(sin.pestana(), /no está conectado a la nube/); assert.equal(sin.N.pedidos.filter(p => /tumipay|crm_/.test(p.nombre)).length, 0);
  });

  test('con la clave mala no insiste: la base cierra la puerta a los diez intentos, para todos', async () => {
    const T = await abrirMal({ clave: 'otra-clave-que-no-es' }, () => {});
    assert.match(T.pestana(), /no es la de la nube/);
    const n = T.N.cuantos('tumipay_panel'); for (let i = 0; i < 5; i++) await T.tp.vuelta(true);
    assert.equal(T.N.cuantos('tumipay_panel'), n);
    assert.equal(T.tp.cuenta().falla, false, 'nunca llegó a estar conectado: no es una falla');
  });

  test('sin instalar, no molesta en el Tablero ni en el menú, y pregunta cada media hora', async () => {
    const T = await abrirMal({}, N => { N.antes.tumipay_panel = () => ({ estado: 404, cuerpo: '{}' }); });
    assert.equal(T.tablero().trim(), ''); assert.equal(T.tp.cuenta().n, 0);
    const n = T.N.cuantos('tumipay_panel'); T.reloj('2026-12-16T15:40:00.000Z'); await T.tp.vuelta(); assert.equal(T.N.cuantos('tumipay_panel'), n);
    T.reloj('2026-12-16T16:05:00.000Z'); await T.tp.vuelta(); assert.equal(T.N.cuantos('tumipay_panel'), n + 1);
  });

  test('a TumiPay se le pregunta cada diez minutos; a la base, cada vuelta', async () => {
    const T = await abrir(); const a = T.N.cuantos('crm_al_dia'); assert.equal(a, 1);
    T.reloj('2026-12-16T15:35:00.000Z'); await T.tp.vuelta(); assert.equal(T.N.cuantos('crm_al_dia'), 1); assert.ok(T.N.cuantos('tumipay_panel') >= 3);
    T.reloj('2026-12-16T15:41:00.000Z'); await T.tp.vuelta(); assert.equal(T.N.cuantos('crm_al_dia'), 2);
  });
});

/* ============================================================================
 * 9. LOS AJUSTES, EL PIN Y EL CELULAR
 * ========================================================================== */
describe('los ajustes, el PIN y el celular', () => {
  test('quién ve el botón y con qué se paga: manda la base', async () => {
    const T = await abrir({ ajustes: { quien: 'nadie' } });
    await T.tp.configurarBoton({ quien: 'todos' }); assert.equal(T.N.ajustes.quien, 'todos');
    await T.tp.prenderMedio('CARD', false); assert.deepEqual(T.N.ajustes.apagados, ['CARD']);
    await T.tp.prenderMedio('CARD', true); assert.deepEqual(T.N.ajustes.apagados, []);
    T.N.ajustes.apagados = ['PSE', 'EFECTY', 'CARD']; await T.tp.vuelta(true); await T.tp.prenderMedio('BREB', false);
    assert.match(T.avisos().pop(), /al menos una forma de pagar/);
  });

  test('crear el PIN desde el envío vuelve al envío, con su nota', async () => {
    const T = await abrir({ prestamos: [recien()], ajustes: { tiene_pin: false } });
    T.tp.abrirEnvio('P3', 'Ana todavía no tiene la app.'); await asentar(12);
    assert.match(T.cuadro(), /Para enviar plata necesitas un PIN que solo sabes tú/); assert.equal(T.de('tpEnviar').textContent, 'Primero crea tu PIN de envíos');
    T.tp.abrirPin('P3'); T.poner('tpPinNuevo', '123456'); T.poner('tpPinOtra', '123456'); await T.tp.guardarPin();
    assert.match(visible(T.de('tpPinMal').innerHTML), /de los primeros que alguien probaría/);
    T.poner('tpPinNuevo', '908172'); T.poner('tpPinOtra', '908173'); await T.tp.guardarPin(); assert.match(visible(T.de('tpPinMal').innerHTML), /no quedaron iguales/);
    T.poner('tpPinOtra', '908172'); await T.tp.guardarPin(); await asentar(12);
    assert.equal(T.N.pin, '908172'); assert.equal(T.de('tpPinNuevo').value, '');
    assert.equal(T.de('mTitle').textContent, 'Desembolsar por TumiPay'); assert.match(T.cuadro(), /Ana todavía no tiene la app\./);
    assert.equal(T.de('tpEnviar').textContent, 'Escribe tu PIN');
  });

  test('lo que le sube a la app del cliente: las referencias ya anotadas, y nada más', async () => {
    const T = await abrir({ movs: [pago()] });
    const lote = JSON.parse(T.ev('JSON.stringify(loteMigracion())')), de = ced => lote.find(x => JSON.stringify(x).includes(ced));
    assert.deepEqual(de('1010101010').datos.tumipay, ['TG-PAGO1']);
    assert.equal('tumipay' in de('52000111').datos, false, 'a quien no ha pagado por ahí no se le sube nada nuevo');
    assert.ok(!/TK1|monto_final|239000/.test(JSON.stringify(lote)), 'lo que cobra TumiPay no le llega al cliente');
  });

  test('en el celular, que solo mira, no pregunta nada ni ofrece enviar', async () => {
    const T = await abrir({ sinEntrar: true, movs: [pago()], prestamos: [quincenal(), recien()] });
    T.ev('window.CrmRemoto = Object.assign({}, window.CrmRemoto, { activo: () => true })');
    if (!T.ev('soloMirar()')) return assert.fail('este banco no simuló el celular: la prueba no mide nada');
    T.tp.configurar(T.ev('prestadoATumiPay()')); await asentar(20);
    await T.tp.vuelta(true);
    assert.equal(T.N.pedidos.filter(p => /^tumipay_|^crm_/.test(p.nombre)).length, 0);
    assert.equal(T.tp.puedeEnviar('P3'), false); assert.equal(T.tp.enLaFicha('P3'), '');
    T.ev("irA('tumipay')"); assert.match(T.pestana(), /se miran en el computador: este celular no tiene la clave/);
  });
});
