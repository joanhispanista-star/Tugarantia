/* ============================================================================
 * «PAGAR AHORA» EN LA APP DEL CLIENTE — 16 de diciembre de 2026
 *
 *   node --test pruebas/tumipay-app.test.js
 *
 * Arranca app/socio.html entera (banco-socio.js) con el paquete que arma de
 * verdad el puente, una nube de mentira con el contrato de
 * base/20261216_tumipay.sql y la pieza del servidor de
 * supabase/functions/tumipay. Qué se cuida, en orden de plata:
 *
 *   · que cobre EXACTAMENTE lo que dice Inicio, que es lo que dice el CRM;
 *   · que no cobre dos veces, ni con dos toques, ni con un pago sin anotar;
 *   · que «Recibimos tu pago» lo diga el servidor y nadie más;
 *   · que sin la base, sin señal o sin sesión propia la app sea la de siempre.
 *
 * Gente y créditos inventados.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const PAGAR = require('../app/pagar.js');
const { abrirSocio } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');

const CEL = '3001112233', MIN = 60000, HORA = 60 * MIN, DIA = 24 * HORA;
const plano = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const MEDIOS = [{ hasta: 180000, orden: ['BREB', 'PSE', 'EFECTY', 'CARD'] }, { hasta: null, orden: ['PSE', 'BREB', 'EFECTY', 'CARD'] }];
const REF = n => 'TGC-261216-' + String(n).padStart(12, '0');

/* ------------------------------------------------------------ los créditos */
const quincenal = extra => Object.assign({ id: 'q1', numero: 12, socioId: 's1', socioNombre: 'Ana Pérez', capital: 200000, costoPct: 20,
  fechaDesembolso: '2026-12-01', cicloActual: '2026-12-15', prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false }, extra || {});
function aCuotas(dias, extra) {
  const plan = M.construirPlanACuotas(480000, dias.map(f => ({ fecha: f, pct: 20 })), { fechaDesembolso: '2026-12-01' });
  return Object.assign({ id: 'c1', numero: 13, socioId: 's1', socioNombre: 'Ana Pérez', capital: 480000, costoPct: 20, fechaDesembolso: '2026-12-01',
    cicloActual: dias[0], prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, planPagos: P.planPagosDeAlta(plan) }, extra || {});
}
const rescate = () => ({ id: 'r1', numero: 14, socioId: 's1', socioNombre: 'Ana Pérez', capital: 400000, costoPct: 20, fechaDesembolso: '2026-10-15',
  cicloActual: '2026-12-31', prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false,
  planPagos: { creado: '2026-12-10', tasa_por_corte: 0.05, entrada: { fecha: '2026-12-10', ciclo: '2026-12-10', monto: 80000, mora: 0, aTiempo: true, diasMora: 0 },
    total_capital: 400000, total_costo: 30000, total_a_pagar: 430000, cuotas: [
      { n: 1, fecha: '2026-12-31', capital: 200000, costo: 20000, total: 220000, pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 },
      { n: 2, fecha: '2027-01-15', capital: 200000, costo: 10000, total: 210000, pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 }] } });
const cartera = (prestamos, respaldados) => ({ config: { negocio: 'Tu Garantía' }, prestamos, respaldados: respaldados || [],
  socios: [{ id: 's1', numero: 1, nombre: 'Ana Pérez', cedula: '52000111', telefono: CEL, whatsappIgual: true, gestiones: [], ajusteGarantia: 400000 }] });

/* ---------------------------------------------------------------- la nube */
function nube(opc) {
  const n = { cel: CEL, dia: '2026-12-15', encendido: true, movs: [], pide_correo: false, pruebas: false, medios: MEDIOS, sinBase: false, pedidos: [], estados: 0, cae: null };
  Object.assign(n, opc);
  let numero = 0;
  n.reloj = { ahora: Date.parse(n.dia + 'T15:00:00Z'), search: n.search || '' };
  n.servidor = () => n.reloj.ahora + (n.desfase || 0);           // la hora buena
  const iso = ms => new Date(ms).toISOString();
  n.mov = extra => Object.assign({ referencia: REF(++numero), credito: 'CR-0012', que: 'todo', cuota: null, monto: 240000, pedido: 240000, medio: 'BREB', estado: 'pendiente',
    creado_en: iso(n.servidor()), vence_en: iso(n.servidor() + 15 * MIN), pagado_en: null, instrucciones: { llave: '@TUMI8842107', enlace: null }, en_tu_cuenta: false }, extra || {});
  const ver = m => Object.assign({}, m, { ahora: iso(n.servidor()), instrucciones: m.estado === 'pendiente' ? m.instrucciones : null });
  n.aprobar = (m, extra) => Object.assign(m, { estado: 'aprobado', pagado_en: iso(n.servidor()) }, extra || {});
  const INSTRUCCIONES = { BREB: { llave: '@TUMI8842107', enlace: null }, PSE: { enlace: 'https://pagos.ejemplo.co/pse/abc' },
    EFECTY: { codigo: '99887766', convenio: '112233', enlace: null }, CARD: { enlace: 'https://pagos.ejemplo.co/tarjeta/abc' } };
  n.pieza = (c, cfg) => {
    n.pedidos.push({ c, cab: cfg.headers });
    if (n.cae) return n.cae(c);
    if (c.accion === 'estado') {
      n.estados++;
      const m = n.movs.find(x => x.referencia === c.referencia);
      return { status: 200, cuerpo: m ? { ok: true, movimiento: ver(m) } : { ok: false, motivo: 'no_esta' } };
    }
    if (n.motivo) return { status: 200, cuerpo: { ok: false, motivo: n.motivo } };
    const ya = n.movs.find(m => m.estado === 'aprobado' && !m.en_tu_cuenta && m.credito === c.credito);
    if (ya) return { status: 200, cuerpo: { ok: false, motivo: 'ya_pago', movimiento: ver(ya) } };
    const viva = n.movs.find(m => m.estado === 'pendiente' && m.credito === c.credito && m.monto === c.monto && m.medio === c.medio && Date.parse(m.vence_en) > n.servidor());
    const m = viva || n.mov({ credito: c.credito, que: c.que, cuota: c.cuota, monto: c.monto, pedido: c.monto, medio: c.medio, instrucciones: INSTRUCCIONES[c.medio],
      vence_en: iso(n.servidor() + (c.medio === 'BREB' ? 15 : 720) * MIN) });
    if (!viva) n.movs.unshift(m);
    return { status: 200, cuerpo: { ok: true, movimiento: ver(m) } };
  };
  n.reloj.red = (url, cuerpo, cfg) => {
    if (/\/functions\/v1\/tumipay$/.test(url)) return n.pieza(cuerpo, cfg);
    const fn = (/\/rpc\/([a-z_]+)$/.exec(url) || [])[1] || url;
    if (fn === 'mi_cuenta') { n.cuentas = (n.cuentas || 0) + 1; return { status: 200, cuerpo: { ok: true, vinculada: true, nombre: 'Ana Pérez', datos: n.datos, actualizado_en: iso(n.reloj.ahora - HORA) } }; }
    if (fn === 'pagos_de_mi_cuenta') {
      n.preguntas = (n.preguntas || 0) + 1;
      return n.sinBase ? { status: 404, cuerpo: { message: 'no existe' } } : { status: 200, cuerpo: { ok: true, encendido: n.encendido, pruebas: n.pruebas, minimo: 20000, maximo: 2000000,
        medios: n.medios, pide_correo: n.pide_correo, movimientos: n.movs.map(ver) } };
    }
    return { status: 404, cuerpo: { message: 'no existe' } };
  };
  return n;
}
async function abrir(prestamos, opc) {
  const n = nube(opc), db = cartera(prestamos, opc && opc.respaldados);
  n.paquete = dia => { n.datos = P.migrarSocio(db, db.socios[0], dia || n.dia); return n.datos; };
  n.db = db; if (!n.datos) n.paquete(); if (opc && opc.tocar) opc.tocar(n.datos);
  n.reloj.local = n.sinSesion ? {} : { socio_cuenta: JSON.stringify({ access_token: 'sesion-de-ana', refresh_token: 'r', expira_en: n.reloj.ahora + 9 * DIA, celular: CEL }) };
  if (n.sin) n.reloj.sin = n.sin;
  if (n.navegador) n.reloj.navegador = n.navegador;
  const A = abrirSocio(n.reloj);
  await asentar(24);
  const caja = cod => A.elem('pgCaja-' + (cod || 'CR-0012'));
  return Object.assign(A, { n,
    cuerpo: () => String(A.elem('cuerpo').innerHTML), texto: () => plano(A.elem('cuerpo').innerHTML),
    caja: cod => plano(caja(cod).innerHTML), cajaHtml: cod => String(caja(cod).innerHTML),
    toca: async codigo => { const r = A.ev('PG.' + codigo); await asentar(12); return r; },
    pagos: () => n.pedidos.filter(p => p.c.accion === 'pagar').map(p => p.c),
    /* Pasa el tiempo y late el reloj de la página de pagos, una vez. */
    pasan: async ms => { n.reloj.ahora += ms; A.intervalos.filter(r => r.vivo && r.ms === 1000).forEach(r => r.fn()); await asentar(12); },
    error: () => /<div id="pgError" class="aviso ambar" role="alert">([^<]*)</.exec(String(A.elem('cuerpo').innerHTML))?.[1] || '' });
}

/* ==================================================================== */
describe('dónde sale el botón, y dónde no', () => {
  test('debajo de lo que debe, con los medios que Joan tiene prendidos', async () => {
    const A = await abrir([quincenal()]);
    assert.equal(A.caja(), 'Pagar crédito Con Bre-B desde tu banco o Nequi, PSE, Efecty o tarjeta');
    assert.match(A.cajaHtml(), /onclick="PG\.abrir\('CR-0012'\)"/);
    A.ev("irA('chat')"); A.ev("irA('inicio')");
    const h = A.cuerpo();
    assert.match(plano(h), /Este corte tienes que pagar \$240\.000 .*Pagar crédito/);
    assert.ok(h.indexOf('Pagar crédito') < h.indexOf('Puedes pedir hasta'), 'pagar va antes que pedir más');
    assert.equal((plano(h).match(/Pagar crédito/g) || []).length, 1, 'uno solo: el de los enlaces se calla');
  });
  test('con un medio apagado, no se nombra', async () => {
    const A = await abrir([quincenal()], { medios: [{ hasta: null, orden: ['BREB', 'PSE'] }] });
    assert.equal(A.caja(), 'Pagar crédito Con Bre-B desde tu banco o Nequi o PSE');
  });
  const IGUAL = /<div class="pg-caja" id="pgCaja-[^"]+"><\/div>/g;
  const inicioSin = async () => { const B = await abrir([quincenal()], { sin: ['pagar.js'] }); return B.cuerpo(); };
  test('sin la base (404), apagado, o sin el archivo: la app de siempre, letra por letra', async () => {
    const antes = await inicioSin();
    assert.ok(antes.length > 2000 && !/pgCaja/.test(antes));
    for (const caso of [{ sinBase: true }, { encendido: false }]) {
      const A = await abrir([quincenal()], caso);
      assert.equal(A.caja(), '', JSON.stringify(caso));
      A.ev("irA('inicio')");
      assert.equal(A.cuerpo().replace(IGUAL, ''), antes, JSON.stringify(caso));
    }
  });
  test('todos los medios apagados: no se ofrece pagar con nada', async () => {
    assert.equal((await abrir([quincenal()], { medios: [{ hasta: null, orden: [] }] })).caja(), '');
    assert.equal((await abrir([quincenal()], { medios: [{ hasta: null, orden: ['NEQUI_PUSH'] }] })).caja(), '', 'un medio que esta app no conoce tampoco');
  });
  test('el «Ver como» de Joan no paga a nombre de nadie, ni pregunta', async () => {
    const A = await abrir([quincenal()]);
    const antes = A.n.preguntas;
    A.ev("S.origen = 'panel'; irA('inicio'); cargarPagosDeLaCuenta()"); await asentar(12);
    assert.doesNotMatch(A.cuerpo(), /PG\.abrir/); assert.equal(A.n.preguntas, antes);
    assert.equal(A.ev("PG.abrir('CR-0012')"), false);
  });
  test('con dos créditos, cada uno se paga en su tarjeta y la de arriba no tiene botón', async () => {
    const A = await abrir([quincenal(), quincenal({ id: 'q2', numero: 15, capital: 100000, fechaDesembolso: '2026-12-10', cicloActual: '2026-12-31' })]);
    A.ev("irA('inicio')");
    const t = A.texto();
    assert.equal((t.match(/Pagar crédito/g) || []).length, 2);
    assert.ok(t.indexOf('Crédito A ·') < t.indexOf('Pagar crédito A') && t.indexOf('Crédito B ·') < t.indexOf('Pagar crédito B') && t.indexOf('Pagar crédito A') > 0);
    await A.toca("abrir('CR-0015')");
    assert.match(A.texto(), /Pagar el crédito B .*Todo este crédito Crédito B, quincenal \$120\.000/);
    await A.toca('continuar()');
    assert.deepEqual([A.pagos()[0].credito, A.pagos()[0].monto], ['CR-0015', 120000]);
  });
  test('con dos, uno a cuotas: se dice de cuál es la cuota, al pagarla y al recibirla', async () => {
    const A = await abrir([quincenal(), aCuotas(['2026-12-15', '2026-12-30'])]);
    const cual = A.ev("letraDeCredito(S.activos.findIndex(c => c.codigo === 'CR-0013'))");
    assert.match(A.caja('CR-0013'), /^Pagar la cuota 1 Con Bre-B/);
    await A.toca("abrir('CR-0013')"); await A.toca("medio('BREB')");
    assert.match(A.texto(), new RegExp('Pagar el crédito ' + cual + ' .*Cuota 1 de 2')); assert.doesNotMatch(A.texto(), /préstamo con garantía/);
    await A.toca('continuar()'); A.n.aprobar(A.n.movs[0]); await A.pasan(5000);
    assert.match(A.texto(), new RegExp('Con esto pagaste tu cuota 1 de 2 del crédito ' + cual + ', a tiempo\\.'));
  });
  test('el préstamo con garantía no se paga por aquí, y lo dice', async () => {
    const A = await abrir([quincenal()]);
    A.ev("S.respaldadoActivo = { cuotas: [{ n: 1, fecha: '2026-12-15', total: 90000 }], saldo_capital: 1 }");
    await A.toca("abrir('CR-0012')");
    assert.match(A.texto(), /Todo este crédito Tu crédito quincenal \$240\.000/, 'no dice «todo lo que debes hoy»: también debe la otra');
    assert.match(A.texto(), /La cuota de tu préstamo con garantía se paga aparte/);
  });
});

describe('cuánto se cobra: lo mismo que dice Inicio', () => {
  const monta = async (A, cod) => { await A.toca("abrir('" + (cod || 'CR-0012') + "')"); return A.texto(); };
  test('quincenal: al día, y con el recargo de hoy si se pasó', async () => {
    assert.match(await monta(await abrir([quincenal()])), /Todo lo que debes hoy Tu crédito quincenal \$240\.000/);
    const B = await abrir([quincenal()], { dia: '2026-12-18' });
    assert.match(B.texto(), /Este corte tienes que pagar \$246\.000/);
    assert.match(await monta(B), /Todo lo que debes hoy Tu crédito quincenal \$246\.000/);
    await B.toca('continuar()');
    assert.deepEqual([B.pagos()[0].monto, B.pagos()[0].que, B.pagos()[0].cuota], [246000, 'todo', null]);
  });
  test('a cuotas: la cuota, o todo el crédito', async () => {
    const A = await abrir([aCuotas(['2026-12-15', '2026-12-30'])]);
    const t = await monta(A, 'CR-0013');
    assert.match(t, /Toda la cuota Cuota 1 de 2 \$336\.000/); assert.match(t, /Todo el crédito Con esto terminas de pagarlo \$576\.000/);
    await A.toca('continuar()');
    assert.deepEqual([A.pagos()[0].monto, A.pagos()[0].que, A.pagos()[0].cuota], [336000, 'cuota', 1]);
    await A.toca("abrir('CR-0013')"); await A.toca("elegir('todo')"); await A.toca('continuar()');
    assert.deepEqual([A.pagos()[1].monto, A.pagos()[1].que], [576000, 'todo']);
  });
  test('una cuota del medio que no ha empezado no se cierra: se puede adelantar, hasta su capital', async () => {
    const p = aCuotas(['2026-12-15', '2026-12-30', '2027-01-15']);
    Object.assign(p.planPagos.cuotas[0], { pagado: true, fechaPagado: '2026-12-14', recargo: 0, garantiaGenerada: 0 });
    p.cicloActual = '2026-12-30';
    const A = await abrir([p], { dia: '2026-12-15' });
    const t = await monta(A, 'CR-0013');
    assert.doesNotMatch(t, /Toda la cuota/); assert.match(t, /La cuota 2 de 3 se paga desde el 16 dic 2026\. Si quieres adelantar, haz un abono/);
    await A.toca("elegir('abono')");
    await A.toca("escribir('otro', { value: '200.000' })"); await A.toca('continuar()');
    assert.match(A.error(), /^Por ahora puedes adelantar hasta \$160\.000 de esa cuota\.$/);
    await A.toca("escribir('otro', { value: '$100.000' })"); await A.toca('continuar()');
    assert.deepEqual([A.pagos()[0].monto, A.pagos()[0].que, A.pagos()[0].cuota], [100000, 'abono', 2]);
  });
  test('el plan de una mora: su cuota, sin prometer cómo queda con un abono', async () => {
    const A = await abrir([rescate()]);
    const t = await monta(A, 'CR-0014');
    assert.match(t, /Toda la cuota Cuota 1 de 2 \$220\.000/); assert.doesNotMatch(t, /Todo el crédito/);
    await A.toca("elegir('abono')");
    assert.match(A.texto(), /cómo queda tu cuenta te lo confirmamos nosotros/);
  });
  test('un abono: desde 20.000 y hasta completar lo que debe', async () => {
    const A = await abrir([quincenal()]);
    await monta(A); await A.toca("elegir('abono')");
    assert.match(A.cuerpo(), /<input id="pgOtro"[^>]*inputmode="numeric"/);
    await A.toca('continuar()'); assert.equal(A.error(), 'Escribe cuánto vas a abonar.');
    const con = async v => { await A.toca("escribir('otro', { value: '" + v + "' })"); await A.toca('continuar()'); return A.error(); };
    assert.equal(await con('19.999'), 'El abono es desde $20.000.');
    assert.equal(await con('240.001'), 'Con $240.000 pagas todo lo que debes: no hace falta más.');
    assert.equal(A.pagos().length, 0);
    await con('50 mil 000');
    assert.deepEqual([A.pagos()[0].monto, A.pagos()[0].que], [50000, 'abono']);
  });
  test('en una cuota, pasarse no se deja: o la cuota, o todo', async () => {
    const A = await abrir([aCuotas(['2026-12-15', '2026-12-30'])]);
    await monta(A, 'CR-0013'); await A.toca("elegir('abono')");
    await A.toca("escribir('otro', { value: '400000' })"); await A.toca('continuar()');
    assert.equal(A.error(), 'Con $336.000 pagas toda la cuota. Si quieres pagar más, escoge «Todo el crédito».');
  });
  test('quien escribe como abono el valor justo, está pagando la cuota', async () => {
    const A = await abrir([aCuotas(['2026-12-15', '2026-12-30'])]);
    await monta(A, 'CR-0013'); await A.toca("elegir('abono')");
    await A.toca("escribir('otro', { value: '336000' })"); await A.toca('continuar()');
    assert.equal(A.pagos()[0].que, 'cuota');
  });
  test('más de dos millones no se cobran de una vez, y se dice qué hacer', async () => {
    const A = await abrir([quincenal({ capital: 2000000 })]);
    await monta(A); await A.toca('continuar()');
    assert.match(A.error(), /^Por aquí se pagan hasta \$2\.000\.000 de una vez\. Paga una parte como abono/);
    assert.equal(A.pagos().length, 0);
  });
  test('cambió el día con la pantalla abierta: primero se ve el valor nuevo, y después se cobra', async () => {
    const A = await abrir([quincenal()]);
    await monta(A); A.n.reloj.ahora += DIA;
    await A.toca('continuar()');
    assert.equal(A.pagos().length, 0); assert.match(A.texto(), /Cambió el día y con él lo que debes.*\$242\.000/);
    await A.toca('continuar()');
    assert.equal(A.pagos()[0].monto, 242000);
  });
  test('el recomendado depende del valor, en el orden que manda la base', async () => {
    const A = await abrir([quincenal()]);
    const t = await monta(A);
    assert.match(t, /¿Desde dónde\? PSE Recomendado .* Bre-B Transfieres/, '240.000 pasa del primer tramo');
    await A.toca("elegir('abono')"); await A.toca("escribir('otro', { value: '50000' })");
    assert.match(plano(A.elem('pgMedios').innerHTML), /^Bre-B Recomendado /);
    const justo = await abrir([quincenal({ capital: 150000 })]);
    assert.match(await monta(justo), /\$180\.000 .*¿Desde dónde\? Bre-B Recomendado /, 'el tramo «hasta 180.000» incluye los 180.000');
  });
  test('una cifra de «todo el crédito» que ya no vale no se ofrece', async () => {
    const A = await abrir([aCuotas(['2026-12-15', '2026-12-30'])], { tocar: d => {
      const c = d.creditos ? d.creditos.find(x => x.saldar_hoy != null) : null, l = c ? [c] : Object.values(d).filter(Array.isArray).flat().filter(x => x && x.saldar_hoy != null);
      assert.ok(l.length, 'el paquete trae con cuánto se salda'); l.forEach(x => { x.saldar_hasta = '2026-12-14'; }); } });
    const t = await monta(A, 'CR-0013');
    assert.match(t, /Toda la cuota Cuota 1 de 2 \$336\.000/); assert.doesNotMatch(t, /Todo el crédito/);
  });
  test('mientras no escoja, va el recomendado de ese valor', async () => {
    const A = await abrir([quincenal()]);
    await monta(A);
    assert.equal(A.ev('PG.estado().medio'), 'PSE');
    await A.toca("elegir('abono')"); await A.toca("escribir('otro', { value: '50000' })");
    assert.equal(A.elem('pgVa').textContent, 'Vas a pagar $50.000 con Bre-B.');
    assert.match(A.elem('pgMedios').innerHTML, /value="BREB" checked/); assert.doesNotMatch(A.elem('pgMedios').innerHTML, /value="PSE" checked/);
    await A.toca('continuar()');
    assert.equal(A.pagos()[0].medio, 'BREB');
  });
  test('el medio escogido se respeta, aunque cambie el valor', async () => {
    const A = await abrir([quincenal()]);
    await monta(A); await A.toca("medio('EFECTY')"); await A.toca("elegir('abono')"); await A.toca("escribir('otro', { value: '50000' })");
    assert.equal(A.elem('pgVa').textContent, 'Vas a pagar $50.000 con Efecty.');
    await A.toca('continuar()');
    assert.equal(A.pagos()[0].medio, 'EFECTY');
  });
});

describe('pagar con Bre-B, de principio a fin', () => {
  async function conLlave(opc) {
    const A = await abrir([quincenal()], opc);
    await A.toca("abrir('CR-0012')"); await A.toca("medio('BREB')"); await A.toca('continuar()');
    return A;
  }
  test('lo que viaja al servidor: la sesión del cliente y lo justo', async () => {
    const A = await conLlave();
    const p = A.n.pedidos[0];
    assert.deepEqual(p.c, { accion: 'pagar', credito: 'CR-0012', monto: 240000, medio: 'BREB', que: 'todo', cuota: null, correo: null });
    assert.equal(p.cab.Authorization, 'Bearer sesion-de-ana'); assert.ok(p.cab.apikey);
  });
  test('la llave, el valor exacto y cuánto le queda', async () => {
    const A = await conLlave();
    assert.match(A.texto(), /Pagar con Bre-B Transfiere exactamente \$240\.000 a esta llave @TUMI8842107 Copiar la llave Vence en 15:00/);
    assert.match(A.texto(), /Pega la llave y escribe \$240\.000 \.|Pega la llave y escribe \$240\.000/);
    assert.match(A.texto(), /Esperando tu transferencia\. Puedes cerrar la app: el pago no se pierde\./);
    await A.pasan(28000);
    assert.equal(A.elem('pgReloj').textContent, 'Vence en 14:32');
  });
  test('con el reloj del teléfono mal puesto, el tiempo que falta sale bien', async () => {
    const A = await conLlave({ desfase: 3 * HORA });
    assert.match(A.texto(), /Vence en 15:00/);
    await A.pasan(60000);
    assert.equal(A.elem('pgReloj').textContent, 'Vence en 14:00');
  });
  test('copiar la llave', async () => {
    const copiado = [];
    const A = await conLlave({ navegador: { clipboard: { writeText: t => { copiado.push(t); return Promise.resolve(); } } } });
    await A.toca("copiar('llave')");
    assert.deepEqual(copiado, ['@TUMI8842107']); assert.equal(A.elem('pgCopiar').textContent, 'Copiado');
    const B = await conLlave();
    await B.toca("copiar('llave')");
    assert.match(B.elem('pgCopiar').textContent, /No se pudo copiar/);
  });
  test('dos toques en «Continuar» abren un solo pago', async () => {
    const A = await abrir([quincenal()]);
    A.ev("PG.abrir('CR-0012'); PG.continuar(); PG.continuar()"); await asentar(12);
    assert.equal(A.pagos().length, 1);
  });
  test('«Recibimos tu pago» solo cuando el servidor lo dice', async () => {
    const A = await conLlave();
    await A.pasan(5000);
    assert.match(A.texto(), /Esperando tu transferencia/); assert.equal(A.n.estados, 1);
    A.n.aprobar(A.n.movs[0]);
    await A.pasan(5000);
    const t = A.texto();
    assert.match(t, /¡Recibimos tu pago! \$240\.000 Cuándo mar 15 dic, 10:00 a\. m\. Cómo Bre-B Referencia TGC-261216-0{11}1/);
    assert.match(t, /Con esto pagaste todo lo que debías de este crédito, a tiempo\. Cuenta la hora en que pagaste, no la hora en que lo anotamos\./);
    assert.equal(A.intervalos.filter(r => r.vivo && r.ms === 1000).length, 1);
    await A.pasan(5000);
    assert.equal(A.intervalos.filter(r => r.vivo && r.ms === 1000).length, 0, 'ya llegó: el reloj se para');
  });
  test('de vuelta en Inicio: se ve que llegó, no se le cobra otra vez, y al anotarlo todo vuelve a la normalidad', async () => {
    const A = await conLlave();
    A.n.aprobar(A.n.movs[0]); await A.pasan(5000);
    const antes = A.n.cuentas;
    await A.toca('volver()');
    assert.equal(A.n.cuentas, antes + 1, 'se vuelve a pedir la cuenta');
    A.ev("irA('inicio')");
    assert.match(A.texto(), /Recibimos tu pago de \$240\.000 con Bre-B\. Fue el mar 15 dic, 10:00 a\. m\., y esa hora es la que cuenta\. Lo estamos anotando/);
    assert.doesNotMatch(A.texto(), /Pagar crédito/);
    /* El CRM lo anotó y subió la cuenta: el crédito ya no está. */
    Object.assign(A.n.db.prestamos[0], { pagado: true, fechaPagado: '2026-12-15', gananciaPago: 40000, cobroRegistrado: true });
    A.n.movs[0].en_tu_cuenta = true; A.n.paquete();
    A.ev('cargarCuenta()'); await asentar(24); A.ev("irA('inicio')");
    assert.doesNotMatch(A.texto(), /Recibimos tu pago|Pagar crédito|tienes que pagar/);
  });
  test('un abono sin anotar también frena: lo que se ve todavía no lo descuenta', async () => {
    const A = await abrir([quincenal()]);
    A.n.movs.push(A.n.aprobar(A.n.mov({ que: 'abono', monto: 50000, pedido: 50000 })));
    A.ev('cargarPagosDeLaCuenta()'); await asentar(12);
    assert.match(A.caja(), /Recibimos tu pago de \$50\.000.*y si te falta algo lo puedes pagar\.$/); assert.doesNotMatch(A.caja(), /Pagar crédito/);
    A.n.reloj.ahora += 3 * DIA + HORA;
    A.ev('PG.pintarCajas()');
    assert.match(A.caja(), /Recibimos tu pago de \$50\.000.*Pagar crédito/, 'a los tres días ya puede pagar, y lo recibido se sigue diciendo');
  });
  test('cerró la app y volvió: el pago sigue ahí, con su llave', async () => {
    const A = await conLlave();
    await A.toca('volver()');
    assert.match(A.texto(), /Tienes un pago sin terminar: \$240\.000 con Bre-B\. La llave vale hasta las 10:15 a\. m\. Ver la llave Pagar de otra forma/);
    const B = await abrir([quincenal()], { movs: A.n.movs });
    assert.match(B.caja(), /Ver la llave/);
    await B.toca("ver('" + A.n.movs[0].referencia + "')");
    assert.match(B.texto(), /@TUMI8842107/);
    A.n.aprobar(A.n.movs[0]);
    await B.pasan(21000);
    assert.match(B.texto(), /¡Recibimos tu pago!/);
  });
  test('en Inicio también se entera, con calma', async () => {
    const A = await conLlave();
    await A.toca('volver()'); A.n.aprobar(A.n.movs[0]);
    const antes = A.n.estados;
    await A.pasan(3000); assert.equal(A.n.estados, antes);
    await A.pasan(20000);
    assert.match(A.caja(), /^Recibimos tu pago de \$240\.000 con Bre-B\./);
  });
  test('al volver de la app del banco pregunta de una vez; escondida, no pregunta', async () => {
    const A = await conLlave();
    A.ctx.document.hidden = true; await A.pasan(60000);
    assert.equal(A.n.estados, 0);
    A.ctx.document.hidden = false; A.n.aprobar(A.n.movs[0]);
    A.dispararDoc('visibilitychange'); await asentar(12);
    assert.match(A.texto(), /¡Recibimos tu pago!/);
  });
  test('se venció: lo dice, avisa que no pague dos veces, sigue pendiente un rato y da otra llave', async () => {
    const A = await conLlave();
    await A.pasan(15 * MIN + 1000);
    assert.match(A.texto(), /La llave se venció Todavía no nos ha llegado el pago de \$240\.000\. Pedir otra llave ¿Alcanzaste a pagar\? No pagues otra vez/);
    await A.toca('otraVez()');
    assert.equal(A.pagos().length, 2); assert.match(A.texto(), /Vence en 15:00/);
    await A.pasan(15 * MIN + 1000);
    A.n.aprobar(A.n.movs[0]); await A.pasan(21000);
    assert.match(A.texto(), /¡Recibimos tu pago!/, 'transfirió en el último segundo');
  });
  test('se venció la llave de un abono: la otra es por el mismo valor', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("abrir('CR-0012')"); await A.toca("elegir('abono')"); await A.toca("escribir('otro', { value: '50000' })"); await A.toca("medio('BREB')"); await A.toca('continuar()');
    await A.pasan(15 * MIN + 1000); await A.toca('otraVez()');
    assert.deepEqual(A.pagos().map(p => [p.que, p.monto, p.medio]), [['abono', 50000, 'BREB'], ['abono', 50000, 'BREB']]);
  });
  test('llegó menos de lo pedido: no dice que quedó pagado', async () => {
    const A = await conLlave();
    A.n.aprobar(A.n.movs[0], { monto: 200000 }); await A.pasan(5000);
    assert.match(A.texto(), /\$200\.000 .*Ibas a pagar \$240\.000 y llegaron \$200\.000: faltan \$40\.000\./);
    assert.doesNotMatch(A.texto(), /Con esto pagaste/);
  });
  test('si volvió cuando ya estaba anotado, no promete que fue a tiempo: la fecha que ve es la de la otra cuota', async () => {
    const p = aCuotas(['2026-12-15', '2026-12-30']);
    Object.assign(p.planPagos.cuotas[0], { pagado: true, fechaPagado: '2026-12-18', recargo: 5000, garantiaGenerada: 0 }); p.cicloActual = '2026-12-30';
    const n = nube({ dia: '2026-12-18' }), m = n.aprobar(n.mov({ credito: 'CR-0013', que: 'cuota', cuota: 1, monto: 341000, pedido: 341000, en_tu_cuenta: true }));
    const A = await abrir([p], { dia: '2026-12-18', movs: [m], search: '?pago=' + m.referencia });
    assert.match(A.texto(), /¡Recibimos tu pago!.*Con esto pagaste tu cuota 1 de 2\. Cuenta la hora/);
  });
  test('pagó después de su fecha: no dice «a tiempo»', async () => {
    const A = await conLlave({ dia: '2026-12-18' });
    A.n.aprobar(A.n.movs[0]); await A.pasan(5000);
    assert.match(A.texto(), /Con esto pagaste todo lo que debías de este crédito\. Cuenta la hora/);
  });
});

describe('los otros medios', () => {
  async function con(medio, opc) {
    const A = await abrir([quincenal()], opc);
    await A.toca("abrir('CR-0012')"); await A.toca("medio('" + medio + "')"); await A.toca('continuar()');
    return A;
  }
  test('PSE: el enlace se abre con un toque de la persona, y la app espera', async () => {
    const A = await con('PSE');
    assert.match(A.cuerpo(), /<a class="btn arriba" href="https:\/\/pagos\.ejemplo\.co\/pse\/abc" target="_blank" rel="noopener noreferrer">Abrir la página de pago<\/a>/);
    assert.match(A.texto(), /Vale hasta el mar 15 dic, 10:00 p\. m\./);
    assert.match(A.texto(), /Esperando la respuesta de tu banco\. Puedes cerrar la app/);
  });
  test('un enlace que no es https no se pinta', async () => {
    const A = await con('PSE');
    for (const malo of ['javascript:alert(1)', 'http://pagos.ejemplo.co/x', '//pagos.ejemplo.co']) {
      A.n.movs[0].instrucciones = { enlace: malo };
      await A.ev('PG.cargar()'); await A.toca("ver('" + A.n.movs[0].referencia + "')");
      assert.doesNotMatch(A.cuerpo(), /<a class="btn/, malo);
    }
  });
  test('Efecty: el código, el convenio y el valor', async () => {
    const A = await con('EFECTY');
    assert.match(A.texto(), /Lleva en efectivo \$240\.000 y da este código, convenio 112233 99887766 Copiar el código/);
    await A.toca('volver()');
    assert.match(A.texto(), /Tienes un pago sin terminar: \$240\.000 con Efecty\. Vale hasta el mar 15 dic, 10:00 p\. m\. Ver el código/);
  });
  test('el banco dijo que no', async () => {
    const A = await con('PSE');
    Object.assign(A.n.movs[0], { estado: 'rechazado' }); await A.pasan(5000);
    assert.match(A.texto(), /El pago no pasó Tu pago de \$240\.000 con PSE no pasó El banco o la plataforma de pagos no lo aprobó/);
    await A.toca('otraVez()');
    assert.match(A.texto(), /^‹ Pagar ¿Cuánto vas a pagar\?/); assert.equal(A.pagos().length, 1, 'PSE no se reabre solo');
    await A.toca('volver()');
    assert.match(A.cuerpo(), /PG\.abrir\('CR-0012'\)"[^>]*>Pagar crédito</);
  });
  test('volvió de la página del banco (?pago=…): cae en su pago, y la dirección queda limpia', async () => {
    const n = nube(); const m = n.mov({ medio: 'PSE', instrucciones: { enlace: 'https://pagos.ejemplo.co/pse/abc' }, vence_en: new Date(n.servidor() + 12 * HORA).toISOString() });
    const A = await abrir([quincenal()], { movs: [m], search: '?pago=' + m.referencia });
    assert.match(A.texto(), /Esperando la respuesta de tu banco/); assert.equal(A.loc.search, '');
    n.aprobar(m); await A.pasan(5000);
    assert.match(A.texto(), /¡Recibimos tu pago!/);
    const B = await abrir([quincenal()], { movs: [m], search: '?pago=' + REF(999) });
    assert.match(B.texto(), /Este corte tienes que pagar/, 'una referencia que no es suya no abre nada');
  });
  test('y si volvió a una ventana sin su sesión, se le dice a dónde ir', async () => {
    const A = await abrir([quincenal()], { sinSesion: true, search: '?pago=' + REF(1) });
    assert.match(plano(A.elem('entrarCuerpo').innerHTML) + plano(A.elem('errEntrar').textContent) + plano(A.elem('errEntrar').innerHTML), /Si vienes de pagar, cierra esta ventana y vuelve a la app/);
  });
});

describe('cuando algo falla, se dice qué y no se cobra nada', () => {
  async function conMotivo(motivo, opc) {
    const A = await abrir([quincenal()], Object.assign({ motivo }, opc));
    await A.toca("abrir('CR-0012')"); await A.toca('continuar()');
    return A;
  }
  test('cada «no» del servidor en palabras del cliente, y siempre se puede volver a intentar', async () => {
    const DICE = { apagado: /en pausa/, freno: /Espera unos 15 minutos/, medio: /Escoge otro/, credito: /ya no aparece abierto/, documento: /Nos falta tu número de cédula/,
      tumipay: /no se abrió ningún cobro/, base: /Revisa tu internet/, minimo: /El mínimo para pagar por aquí es \$20\.000/, minimo_efecty: /En Efecty se paga desde \$10\.000/,
      maximo: /hasta \$2\.000\.000/, de_mas: /mucho más de lo que debes/, sin_sesion: /Tu sesión se venció/, sin_vincular: /en pausa/, 'algo-nuevo': /Revisa tu internet/ };
    for (const k of Object.keys(DICE)) {
      const A = await conMotivo(k);
      assert.match(A.error(), DICE[k], k);
      assert.match(A.cuerpo(), /id="pgSeguir" class="btn arriba" onclick="PG\.continuar\(\)">Continuar</, k);
    }
  });
  test('sin señal, con la puerta de Supabase cerrada o con una respuesta rara', async () => {
    const casos = [[() => null, /Revisa tu internet/], [() => ({ status: 401, cuerpo: { message: 'Invalid JWT' } }), /Tu sesión se venció/],
      [() => ({ status: 404, cuerpo: 'Not Found' }), /Revisa tu internet/], [() => ({ status: 502, cuerpo: '<html>' }), /Revisa tu internet/]];
    for (const [cae, dice] of casos) assert.match((await conMotivo(null, { cae })).error(), dice);
  });
  test('la señal se fue y el pago sí se abrió: al intentar otra vez sale la misma llave', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("abrir('CR-0012')"); await A.toca("medio('BREB')");
    const buena = A.n.pieza; A.n.cae = null;
    A.n.reloj.red = (f => (u, c, o) => { if (!/functions/.test(u)) return f(u, c, o); buena(c, o); return null; })(A.n.reloj.red);
    await A.toca('continuar()'); assert.match(A.error(), /Revisa tu internet/);
    A.n.reloj.red = (u, c, o) => buena(c, o);
    await A.toca('continuar()');
    assert.match(A.texto(), /@TUMI8842107/); assert.equal(A.n.movs.length, 1);
  });
  test('ya lo había pagado en otro teléfono: se le dice, no se le cobra', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("abrir('CR-0012')");
    A.n.movs.push(A.n.aprobar(A.n.mov()));
    await A.toca('continuar()');
    assert.match(A.texto(), /¡Recibimos tu pago!.*Ya habías pagado esto: no abrimos otro cobro\./);
  });
  test('la pausa que puso Joan esconde el botón de una vez', async () => {
    const A = await conMotivo('apagado');
    await A.toca('volver()');
    assert.doesNotMatch(A.cuerpo(), /PG\.abrir/);
  });
  test('el correo se pide solo si falta, y se revisa antes de mandar', async () => {
    const A = await abrir([quincenal()], { pide_correo: true });
    await A.toca("abrir('CR-0012')");
    assert.match(A.texto(), /Tu correo Lo pide la plataforma de pagos/);
    await A.toca('continuar()'); assert.match(A.error(), /Escribe tu correo completo/);
    await A.toca("escribir('correo', { value: ' ana@ejemplo.com ' })"); await A.toca('continuar()');
    assert.equal(A.pagos()[0].correo, 'ana@ejemplo.com');
    const B = await abrir([quincenal()]);
    await B.toca("abrir('CR-0012')");
    assert.doesNotMatch(B.texto(), /Tu correo/);
    await B.toca("medio('BREB')"); await B.toca('continuar()'); assert.equal(B.pagos()[0].correo, null);
  });
});

describe('de quién es cada pago', () => {
  test('al salir, lo suyo se borra ahí mismo', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("abrir('CR-0012')"); await A.toca("medio('BREB')"); await A.toca('continuar()');
    assert.ok(A.ev('PG.estado().mov') && A.ev('PG.estado().cuenta'));
    A.ev('salir()');
    assert.deepEqual([A.ev('PG.estado().mov'), A.ev('PG.estado().cuenta'), A.ev('PG.estado().de')], [null, null, ''], 'sin esperar a que alguien pregunte');
    assert.equal(A.intervalos.filter(r => r.vivo && r.ms === 1000).length, 0);
  });
  test('otra persona entró en el mismo teléfono antes de que contestara: lo de la anterior no se le mete', async () => {
    let quien = CEL, soltar = null;
    const U = PAGAR.crear({ quien: () => quien, creditos: () => [{ codigo: 'CR-0012', nombre: 'Tu crédito', hoy: 240000, tope: 240000, solo: true }], ahora: () => Date.parse('2026-12-15T15:00:00Z'),
      rpc: async () => ({ ok: true, encendido: true, minimo: 20000, maximo: 2000000, medios: MEDIOS, movimientos: [] }), credenciales: async () => ({ url: 'https://x', anon: 'a', token: 't' }),
      red: () => new Promise(r => { soltar = () => r({ status: 200, text: async () => JSON.stringify({ ok: true, movimiento: { referencia: REF(1), credito: 'CR-0012', que: 'todo', monto: 240000, medio: 'PSE',
        estado: 'pendiente', vence_en: '2026-12-15T16:00:00Z', instrucciones: { enlace: 'https://x' } } }) }); }),
      escritura() {}, pantalla() {}, enPantalla: () => true, enInicio: () => false, inicio() {}, chat() {}, porId: () => null, COP: String, esc: String, fecha: String, reloj: { setInterval: () => 1, clearInterval() {} } });
    assert.equal(await U.cargar(), true); assert.equal(U.abrir('CR-0012'), true);
    const p = U.continuar(); await asentar(6);
    quien = '3009998877'; assert.equal(await U.cargar(), true); soltar();
    assert.equal(await p, false);
    assert.deepEqual([U.estado().de, U.estado().cuenta.movimientos, U.estado().mov], ['3009998877', [], null]);
  });
  test('salir a mitad del pago: la respuesta que llega tarde no pinta nada, y la siguiente persona no ve nada', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("abrir('CR-0012')"); await A.toca("medio('BREB')");
    let soltar; const buena = A.n.pieza;
    A.n.reloj.red = (u, c, o) => /functions/.test(u) ? new Promise(r => { soltar = () => r(buena(c, o)); }) : { status: 200, cuerpo: { ok: true } };
    A.ev('PG.continuar()'); await asentar(12);
    A.ev('salir()'); soltar(); await asentar(24);
    assert.equal(A.ev('PANTALLA'), 'entrar'); assert.doesNotMatch(A.cuerpo(), /@TUMI8842107/);
    assert.equal(A.ev('PG.estado().cuenta'), null); assert.equal(A.ev('PG.estado().de'), '');
    assert.equal(A.intervalos.filter(r => r.vivo && r.ms === 1000).length, 0);
  });
  test('una pantalla nueva empieza arriba; repintar la misma no la mueve, y el aviso queda a la vista', async () => {
    const A = await abrir([quincenal()]); let arriba = 0, aLaVista = 0;
    A.ctx.scrollTo = () => { arriba++; }; A.elem('pgError').scrollIntoView = () => { aLaVista++; };
    await A.toca("abrir('CR-0012')"); assert.equal(arriba, 1);
    await A.toca("elegir('abono')"); await A.toca('continuar()');
    assert.deepEqual([arriba, aLaVista], [1, 1], 'el aviso sale abajo, junto al botón: si la pantalla salta arriba, no lo ve');
    await A.toca("elegir('todo')"); await A.toca("medio('BREB')"); await A.toca('continuar()'); assert.equal(arriba, 2);
    A.n.aprobar(A.n.movs[0]); await A.pasan(5000); assert.equal(arriba, 3);
  });
  test('mientras paga, la app no se recarga sola', async () => {
    const A = await abrir([quincenal()]);
    assert.equal(A.ev('momentoSeguroSocio()'), true);
    await A.toca("abrir('CR-0012')");
    assert.equal(A.ev('momentoSeguroSocio()'), false);
  });
  test('lo que llega de afuera se pinta como texto', async () => {
    const A = await abrir([quincenal()]);
    const malo = '"><img src=x onerror=alert(1)>';
    A.n.movs.push(A.n.mov({ instrucciones: { llave: malo } }), A.n.mov({ referencia: "x');alert(1)//", instrucciones: { llave: 'k' } }));
    await A.ev('PG.cargar()'); await A.toca("ver('" + A.n.movs[0].referencia + "')");
    assert.doesNotMatch(A.cuerpo(), /<img/); assert.match(A.cuerpo(), /&lt;img/);
    A.n.movs.shift(); A.ev('cargarPagosDeLaCuenta()'); await asentar(12); await A.toca('volver()');
    assert.doesNotMatch(A.cuerpo(), /alert\(1\)/);
  });
  test('en modo de prueba se dice en cada pantalla', async () => {
    const A = await abrir([quincenal()], { pruebas: true });
    await A.toca("abrir('CR-0012')"); assert.match(A.texto(), /Modo de prueba: aquí no se mueve plata de verdad/);
    await A.toca("medio('BREB')"); await A.toca('continuar()'); assert.match(A.texto(), /Modo de prueba/);
    A.n.aprobar(A.n.movs[0]); await A.pasan(5000); assert.match(A.texto(), /Modo de prueba.*¡Recibimos/);
  });
});

describe('lo que promete la pantalla', () => {
  test('ni porcentajes ni lo que cobra TumiPay: el cliente paga lo que debe', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("abrir('CR-0012')");
    const t = A.texto();
    assert.doesNotMatch(t, /%|comisi|costo del medio|1\.428|2\.168/);
    assert.match(t, /Los pagos los procesa TumiPay, nuestro proveedor de pagos\. Nunca te pedimos la clave de tu banco\./);
  });
  test('la hora es la de Colombia, en cualquier teléfono', () => {
    assert.equal(PAGAR.cuando('2026-12-16T04:59:00Z'), 'mar 15 dic, 11:59 p. m.');
    assert.equal(PAGAR.cuando('2026-12-16T05:00:00Z'), 'mié 16 dic, 12:00 a. m.');
    assert.equal(PAGAR.cuando('2026-12-16T17:05:00Z'), 'mié 16 dic, 12:05 p. m.');
    assert.equal(PAGAR.cuando('nada'), '');
  });
});
