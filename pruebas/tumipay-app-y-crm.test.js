/* ============================================================================
 * LO QUE LA APP COBRA ES LO QUE EL CRM ANOTA — 16 de diciembre de 2026
 *
 *   node --test pruebas/tumipay-app-y-crm.test.js
 *
 * «Pagar crédito» le cobra al cliente lo que dice su Inicio, y 💳 TumiPay lo anota
 * solo únicamente si la cuenta del CRM da exacta para ese día. Son dos cuentas en
 * dos pantallas: si se separan un peso, el cliente paga y Joan tiene que decidir
 * a mano cada pago, que es justo lo que pidió quitar.
 *
 * Aquí se abren las dos de verdad con el mismo crédito y el mismo día. La app
 * toca cada opción que ofrece, y con lo que ella manda a cobrar se abre el CRM:
 * tiene que anotarlo solo, y el crédito tiene que quedar como la app le prometió.
 *
 * Gente y créditos inventados.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const { abrirSocio } = require('./banco-socio.js');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const CEL = '3001112233', CLAVE = 'clave-de-prueba-bien-larga';
const copia = x => JSON.parse(JSON.stringify(x));

/* ------------------------------------------------------------ los créditos */
const base = extra => Object.assign({ id: 'P1', numero: 1, socioId: 's1', socioNombre: 'Ana Pérez', telefono: CEL, costoPct: 20, prorrogas: [], abonosCapital: [],
  comprobantes: [], pagado: false, fechaCreacion: '2026-12-01T15:00:00.000Z' }, extra);
const quincenal = extra => base(Object.assign({ capital: 200000, fechaDesembolso: '2026-12-01', cicloActual: '2026-12-15' }, extra));
function aCuotas(dias, pagadas) {
  const plan = M.construirPlanACuotas(480000, dias.map(f => ({ fecha: f, pct: 20 })), { fechaDesembolso: '2026-12-01' });
  const p = base({ capital: 480000, fechaDesembolso: '2026-12-01', cicloActual: dias[0], planPagos: P.planPagosDeAlta(plan) });
  (pagadas || []).forEach(f => {
    const r = P.cierreDeCuota(p, f); assert.equal(r.ok, true, r.detalle);
    const c = p.planPagos.cuotas.find(x => Number(x.n) === Number(r.n)); Object.assign(c, r.registros.cuota);
    p.cicloActual = (p.planPagos.cuotas.find(x => !x.pagado) || {}).fecha;
  });
  return p;
}
const abonado = (p, dia, cuanto) => { const r = P.abonoACuota(p, dia, cuanto); assert.equal(r.ok, true, r.detalle); p.abonosCapital.push(r.registros.abono); return p; };
const rescate = () => base({ capital: 400000, fechaDesembolso: '2026-10-15', cicloActual: '2026-12-31',
  planPagos: { creado: '2026-12-10', tasa_por_corte: 0.05, entrada: { fecha: '2026-12-10', ciclo: '2026-12-10', monto: 80000, mora: 0, aTiempo: true, diasMora: 0 },
    total_capital: 400000, total_costo: 30000, total_a_pagar: 430000, cuotas: [
      { n: 1, fecha: '2026-12-31', capital: 200000, costo: 20000, total: 220000, pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 },
      { n: 2, fecha: '2027-01-15', capital: 200000, costo: 10000, total: 210000, pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 }] } });
/* Vencía el 15-dic, ese día abonó, y acordaron un pago de 180.000 el 28-dic. */
function acordado() {
  const p = quincenal({ capital: 400000 }), db = cartera(p);
  const r = P.abonoConProrroga(db, p, '2026-12-15', 300000, { pacto: { fecha: '2026-12-28', monto: 180000 }, quien: 'computador' });
  assert.equal(r.ok, true, r.detalle);
  const g = r.registros;
  if (g.abono) p.abonosCapital.push(g.abono);
  p.prorrogas.push(g.prorroga); if (g.planPagos) p.planPagos = g.planPagos;
  if (g.condonacionPacto) p.condonaciones = [g.condonacionPacto];
  p.cicloActual = g.cicloActual;
  return p;
}
const cartera = p => ({ config: { negocio: 'Tu Garantía' }, prestamos: [p], respaldados: [],
  socios: [{ id: 's1', numero: 1, nombre: 'Ana Pérez', cedula: '52000111', telefono: CEL, whatsappIgual: true, gestiones: [], ajusteGarantia: 0 }] });

/* ------------------------------------------- la app: qué ofrece y qué manda a cobrar */
async function enLaApp(credito, dia) {
  const ahora = Date.parse(dia + 'T10:00:00-05:00'), db = cartera(credito), datos = P.migrarSocio(db, db.socios[0], dia), cobros = [];
  const red = (url, c) => {
    if (/\/functions\/v1\/tumipay$/.test(url)) { if (c.accion === 'pagar') cobros.push(c); return { status: 200, cuerpo: { ok: false, motivo: 'tumipay' } }; }
    if (/mi_cuenta$/.test(url) && /rpc\/mi_cuenta$/.test(url)) return { status: 200, cuerpo: { ok: true, vinculada: true, nombre: 'Ana Pérez', datos, actualizado_en: dia + 'T13:00:00Z' } };
    if (/pagos_de_mi_cuenta$/.test(url)) return { status: 200, cuerpo: { ok: true, encendido: true, pruebas: false, minimo: 20000, maximo: 2000000, medios: [{ hasta: null, orden: ['BREB', 'PSE'] }], pide_correo: false, movimientos: [] } };
    return { status: 404, cuerpo: { message: 'no existe' } };
  };
  const A = abrirSocio({ ahora, red, local: { socio_cuenta: JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: ahora + 9e7, celular: CEL }) } });
  await asentar(24);
  const cuerpo = () => String(A.elem('cuerpo').innerHTML);
  A.ev("PG.abrir('CR-0001')");
  const ofrece = [...cuerpo().matchAll(/name="pgQue" value="(\w+)"/g)].map(m => m[1]);
  for (const que of ofrece) {
    A.ev("PG.abrir('CR-0001'); PG.elegir('" + que + "')");
    if (que === 'abono') A.ev("PG.escribir('otro', { value: '50000' })");
    A.ev('PG.continuar()'); await asentar(16);
  }
  assert.equal(cobros.length, ofrece.length, 'alguna opción que ofrece no se deja cobrar: ' + JSON.stringify([ofrece, cobros]));
  return cobros;
}

/* ------------------------------------------------- el CRM, con ese pago ya confirmado */
async function enElCRM(credito, dia, cobro) {
  const mov = Object.assign({ id: 1, tipo: 'cobro', ambiente: 'real', origen: 'app', credito: cobro.credito, credito_id: null, que: cobro.que, cuota: cobro.cuota, monto: cobro.monto, monto_confirmado: cobro.monto,
    monto_final: cobro.monto, medio: cobro.medio, estado: 'aprobado', referencia: 'TGC-261216-0123456789AB', ticket: 'TK1', celular: CEL, nombre: 'Ana Pérez', documento: '52000111',
    creado_en: dia + 'T15:00:00.000Z', pagado_en: dia + 'T15:04:00.000Z', creado_dia: dia, pagado_dia: dia, anotado_en: null, anotado_como: null, anotado_credito: null, ojo: null });
  const r = cuerpo => ({ ok: true, status: 200, text: async () => JSON.stringify(cuerpo), json: async () => cuerpo });
  const panel = abrirPanel({ ahora: dia + 'T10:30:00', red: async (url, cfg) => {
    const c = cfg && cfg.body ? JSON.parse(cfg.body) : {};
    if (/tumipay_panel$/.test(url)) return r({ ok: true, ajustes: { quien: 'todos', ambiente: 'real', apagados: [], tiene_pin: true }, ahora: dia + 'T15:30:00Z', movimientos: [copia(mov)] });
    if (/tumipay_tomar$/.test(url)) return r({ ok: true });
    if (/tumipay_marcar$/.test(url)) { Object.assign(mov, { anotado_en: dia + 'T15:30:00Z', anotado_como: c.p_como, anotado_credito: c.p_credito }); return r({ ok: true, movimiento: copia(mov) }); }
    return r(/\/tumipay$/.test(url) ? { ok: true, ambiente: 'real', saldo: 1 } : []);
  } });
  panel.cargarCartera(copia(cartera(credito)));
  panel.ev('_selloDesdeDisco(false)');
  panel.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'a', clave: CLAVE });
  panel.ev('1'); panel.elems.modal.classList = { add() {}, remove() {}, contains: () => false, toggle() {} };
  panel.ev("window.NubeCRM = { configurar(){}, apagar(){}, algoCambio(){}, accion(){}, estado(){ return { fase:'lista', cinta:{ fase:'al-dia', clase:'calma', l1:'', l2:'' } }; }, libroAlDia(){ return { ok:true }; }, libroPorCliente(){ return { ok:true }; } };");
  panel.ev('document.getElementById("pinInput").value = (DB.config.pin = "482915"); entrar()'); await asentar(40);
  const p = JSON.parse(panel.ev('JSON.stringify(DB.prestamos[0])'));
  return { p, mov, porque: () => String(panel.ev('document.getElementById("tumiCuerpo").innerHTML') + panel.ev('document.getElementById("avisoTumipay").innerHTML')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 500) };
}

/* nombre · crédito · día · lo que la app tiene que ofrecer */
const CASOS = [
  ['quincenal, antes de la fecha', () => quincenal(), '2026-12-10', ['todo', 'abono']],
  ['quincenal, el día que vence', () => quincenal(), '2026-12-15', ['todo', 'abono']],
  ['quincenal, con tres días de atraso', () => quincenal(), '2026-12-18', ['todo', 'abono']],
  ['quincenal, con una prórroga', () => quincenal({ prorrogas: [{ fecha: '2026-12-15', ciclo: '2026-12-15', monto: 40000 }], cicloActual: '2026-12-31' }), '2026-12-20', ['todo', 'abono']],
  ['a cuotas, la primera a tiempo', () => aCuotas(['2026-12-15', '2026-12-30']), '2026-12-14', ['cuota', 'todo', 'abono']],
  ['a cuotas, la primera con atraso', () => aCuotas(['2026-12-15', '2026-12-30']), '2026-12-18', ['cuota', 'todo', 'abono']],
  ['a cuotas, lo que falta de la primera', () => abonado(aCuotas(['2026-12-15', '2026-12-30']), '2026-12-10', 100000), '2026-12-15', ['cuota', 'todo', 'abono']],
  ['a cuotas, la última', () => aCuotas(['2026-12-15', '2026-12-30'], ['2026-12-15']), '2026-12-20', ['cuota', 'abono']],
  ['a cuotas, la última con atraso', () => aCuotas(['2026-12-15', '2026-12-30'], ['2026-12-15']), '2027-01-04', ['cuota', 'abono']],
  ['a cuotas de tres, la del medio', () => aCuotas(['2026-12-15', '2026-12-30', '2027-01-15'], ['2026-12-15']), '2026-12-22', ['cuota', 'todo', 'abono']],
  ['el pago que acordaron, antes', () => acordado(), '2026-12-20', ['cuota', 'abono']],
  ['el pago que acordaron, ese día', () => acordado(), '2026-12-28', ['cuota', 'abono']],
  ['el plan de pagos de una mora', () => rescate(), '2026-12-28', ['cuota', 'abono']],
  ['el plan de pagos de una mora, con atraso', () => rescate(), '2027-01-03', ['cuota', 'abono']]
];
const SOLO_TU = /^quincenal|plan de pagos de una mora/;   // ahí un abono lo decide Joan: cambia las fechas

describe('lo que la app cobra, el CRM lo anota solo', () => {
  for (const [nombre, arma, dia, espera] of CASOS) {
    test(nombre, async () => {
      const cobros = await enLaApp(arma(), dia);
      assert.deepEqual(cobros.map(c => c.que), espera, 'lo que ofrece la app');
      for (const c of cobros) {
        const antes = arma(), r = await enElCRM(antes, dia, c), dice = nombre + ' · ' + c.que + ' de ' + c.monto;
        if (c.que === 'abono' && SOLO_TU.test(nombre)) {
          assert.equal(r.mov.anotado_como, null, dice + ': movió un crédito que le toca decidir a Joan');
          assert.deepEqual(r.p.pagosTumipay || [], []);
          continue;
        }
        assert.equal(r.mov.anotado_como, 'solo', dice + ': no lo anotó solo. Dice: ' + r.porque());
        assert.deepEqual(r.p.pagosTumipay.map(x => [x.monto, x.fecha]), [[c.monto, dia]], dice);
        const cs = P.cuotasPlan(r.p), deCuotas = cs.length > 0;
        if (c.que === 'todo' || (c.que === 'cuota' && cs.every(x => x.pagado))) assert.equal(r.p.pagado, true, dice + ': el crédito quedó abierto');
        if (c.que === 'cuota' && deCuotas) assert.equal(cs.find(x => Number(x.n) === Number(c.cuota)).pagado, true, dice + ': la cuota ' + c.cuota + ' quedó abierta');
        if (c.que === 'abono') { assert.equal(!!r.p.pagado, false); assert.equal(r.p.abonosCapital.slice(-1)[0].recibido, 50000, dice); }
        assert.equal(r.p.pagado ? r.p.fechaPagado : dia, dia, dice + ': con otra fecha');
      }
    });
  }
});
