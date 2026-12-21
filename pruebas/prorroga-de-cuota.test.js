'use strict';
/* ============================================================================
 * LA PRÓRROGA DE UNA CUOTA — 19 de diciembre de 2026
 *
 *   node --test pruebas/prorroga-de-cuota.test.js
 *
 * Una clienta con un crédito a cuotas le entregó a Joan plata «para una
 * prórroga», y en el cobro del CRM no había dónde anotarla: decía «No se
 * prorroga: se cobra cuota por cuota». Los términos publicados (punto 5) sí la
 * prometen —«pagas el costo de ese periodo, más el recargo que se haya
 * causado, y el capital pasa a una nueva fecha; hasta dos por crédito»—, así
 * que el CRM estaba negando lo que el contrato ofrece.
 *
 * LA REGLA, que estas pruebas amarran con el caso de siempre (700.000 en dos
 * cuotas: 400.000 al 20% el 17-nov y 300.000 al 25% el 2-dic):
 *   · el precio es el costo de la quincena que se cierra más la mora causada
 *     (la de esa cuota y la de cualquier otra vencida): el 1-dic, 140.000 +
 *     56.000 = 196.000. Lo que ya tuviera abonado la cuota se descuenta;
 *   · el capital NO se cobra: la cuota conserva su número («1 de 2»), pasa a
 *     la quincena que sigue (o a la fecha que escriba Joan) y vuelve a costar
 *     su porcentaje sobre lo que el crédito deba cuando esa quincena empieza;
 *   · las cuotas que siguen se corren los mismos días y no cambian de valor;
 *   · menos del precio = descuento, con su motivo; más = lo que sobra baja el
 *     capital de la cuota antes de la quincena nueva;
 *   · son dos por crédito, como dicen los términos.
 *
 * La quincena que la prórroga cierra se guarda aparte (planPagos.prorrogas,
 * con forma de cuota pagada y número negativo): así la historia, el tablero,
 * la garantía y la mora la siguen viendo, y la lista de cuotas no crece.
 *
 * Todas las personas de este archivo son inventadas.
 * ==========================================================================*/

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const N = require('../panel/nube.js');
const { abrirPanel } = require('./banco-panel.js');
const { abrirSocio } = require('./banco-socio.js');
const { abrirEspejo } = require('./banco-espejo.js');
const { asentar } = require('./esperar.js');

const copia = o => JSON.parse(JSON.stringify(o));
const plano = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const SOCIA = { id: 's1', numero: 1, nombre: 'Marcela Quintero', cedula: '52111222', telefono: '3115550101',
                whatsappIgual: true, gestiones: [], ajusteGarantia: 0 };
function credito(extra) {
  const plan = M.construirPlanACuotas(700000,
    [{ fecha: '2026-11-17', pct: 20, capital: 400000 }, { fecha: '2026-12-02', pct: 25, capital: 300000 }],
    { fechaDesembolso: '2026-11-02' });
  return Object.assign({ id: 'p1', numero: 1, socioId: 's1', socioNombre: 'Marcela Quintero', telefono: '3115550101',
    capital: 700000, costoPct: 20, fechaDesembolso: '2026-11-02', cicloActual: '2026-11-17', prorrogas: [],
    abonosCapital: [], comprobantes: [], pagado: false, planPagos: P.planPagosDeAlta(plan) }, extra || {});
}
const cartera = ps => ({ socios: [copia(SOCIA)], prestamos: ps, config: { negocio: 'Tu Garantía' } });
const pregunta = (p, f, monto, o) => P.prorrogaDeCuota(cartera([p]), p, f, monto, o || {});
/* Lo que hace el CRM con una prórroga `ok`: guardar lo que devuelve. */
function guardar(p, r) {
  p.planPagos = r.registros.planPagos;
  if (r.registros.abono) p.abonosCapital.push(r.registros.abono);
  if (r.registros.condonacion) (p.condonaciones = p.condonaciones || []).push(r.registros.condonacion);
  p.cicloActual = r.registros.cicloActual;
}
function prorrogar(p, f, monto, o) {
  const r = pregunta(p, f, monto, o);
  assert.equal(r.ok, true, r.motivo + ' · ' + r.detalle);
  guardar(p, r);
  return r;
}
function abonar(p, f, monto) {
  const r = P.abonoACuota(p, f, monto);
  assert.equal(r.ok, true, r.detalle);
  p.abonosCapital.push(r.registros.abono);
  return r;
}
function cobrarCuota(p, f) {
  const r = P.cierreDeCuota(p, f);
  assert.equal(r.ok, true, r.detalle);
  Object.assign(P.cuotasPlan(p).find(c => c.n === r.registros.cuota.n), r.registros.cuota);
  if (r.registros.abono) p.abonosCapital.push(r.registros.abono);
  if (r.registros.cicloActual) p.cicloActual = r.registros.cicloActual;
  if (r.registros.credito) Object.assign(p, r.registros.credito);
  return r;
}
const cuotas = p => P.cuotasPlan(p).map(c => [c.n, c.fecha, c.capital, c.costo, c.total, c.pagado]);

/* ======================================================================== */
describe('la cuenta: cuánto cuesta y a dónde pasa', () => {

  test('el 1-dic, con 14 días de mora: 140.000 de costo + 56.000 de recargo, y pasa al 15-dic', () => {
    const r = pregunta(credito(), '2026-12-01', 196000);
    assert.equal(r.ok, true, r.detalle);
    assert.deepEqual([r.n, r.de], [1, 2], 'la cuota 1 de 2 sigue siendo la 1 de 2');
    assert.equal(r.fecha_cuota, '2026-11-17');
    assert.deepEqual({ costo: r.debe.costo, mora: r.debe.mora, total: r.debe.total, capital: r.debe.capital, dias: r.debe.dias_mora },
                     { costo: 140000, mora: 56000, total: 196000, capital: 400000, dias: 14 });
    assert.deepEqual(r.aplica, { mora: 56000, costo: 140000, capital: 0 });
    assert.deepEqual(r.perdona, { mora: 0, costo: 0, total: 0 });
    assert.equal(r.fecha_sugerida, '2026-12-15');
    assert.equal(r.fecha_nueva, '2026-12-15');
    assert.equal(r.dias, 28);
    assert.equal(r.a_tiempo, false);
    /* La garantía es la del costo; el recargo de un crédito de después del
       27-sep no deja. */
    assert.equal(r.garantia, 112000);
    assert.deepEqual([r.usadas, r.permitidas, r.restantes], [0, 2, 2]);
  });

  test('así queda el plan: la cuota 1 vuelve a valer 540.000 y la 2 se corre 28 días sin cambiar de valor', () => {
    const r = pregunta(credito(), '2026-12-01', 196000);
    assert.deepEqual(r.queda.cuotas, [
      { n: 1, fecha: '2026-12-15', era: '2026-11-17', capital: 400000, costo: 140000, total: 540000, total_antes: 540000, prorrogada: true },
      { n: 2, fecha: '2026-12-30', era: '2026-12-02', capital: 300000, costo: 75000, total: 375000, total_antes: 375000, prorrogada: false }]);
    assert.equal(r.queda.capital, 700000);
    assert.match(r.detalle, /La cuota pasa del 17 de noviembre de 2026 al 15 de diciembre de 2026 y queda en \$540\.000/);
    assert.match(r.detalle, /Es su prórroga 1 de 2/);
  });

  test('a tiempo (15-nov) no hay recargo: 140.000, y pasa a la quincena del 30-nov', () => {
    const r = pregunta(credito(), '2026-11-15', 140000);
    assert.equal(r.ok, true, r.detalle);
    assert.equal(r.debe.total, 140000);
    assert.equal(r.a_tiempo, true);
    assert.equal(r.fecha_nueva, '2026-11-30');
    assert.deepEqual(r.queda.cuotas.map(x => [x.n, x.fecha, x.total]), [[1, '2026-11-30', 540000], [2, '2026-12-15', 375000]]);
  });

  test('con la cuota 2 también vencida (5-dic), su recargo entra en el precio: no se pierde al correrla', () => {
    const r = pregunta(credito(), '2026-12-05', 221000);
    assert.equal(r.ok, true, r.detalle);
    assert.deepEqual({ propia: r.debe.mora_propia, otras: r.debe.mora_otras, total: r.debe.total },
                     { propia: 72000, otras: 9000, total: 221000 });
    assert.deepEqual(r.debe.otras, [{ n: 2, fecha: '2026-12-02', dias: 3, mora: 9000 }]);
  });

  test('sin escribir cuánto pagó no registra, pero ya dice el precio, la fecha y cuántas le quedan', () => {
    for (const vacio of [null, '', -5]) {
      const r = pregunta(credito(), '2026-12-01', vacio);
      assert.equal(r.ok, false);
      assert.equal(r.motivo, 'monto_invalido');
      assert.equal(r.debe.total, 196000);
      assert.equal(r.fecha_sugerida, '2026-12-15');
      assert.equal(r.restantes, 2);
    }
  });

  test('Joan puede escribir otra fecha, y las cuotas que siguen se corren los mismos días', () => {
    const r = pregunta(credito(), '2026-12-01', 196000, { fechaNueva: '2026-12-31' });
    assert.equal(r.ok, true, r.detalle);
    assert.equal(r.fecha_sugerida, '2026-12-15', 'la cuenta del CRM se sigue diciendo');
    assert.deepEqual(r.queda.cuotas.map(x => [x.n, x.fecha, x.total]), [[1, '2026-12-31', 540000], [2, '2027-01-15', 375000]]);
  });
});

/* ======================================================================== */
describe('lo que ya había abonado, lo que sobra y lo que se perdona', () => {

  test('un abono anterior «para la prórroga» se descuenta del precio: 108.000 abonados, faltan 88.000', () => {
    const p = credito();
    const a = abonar(p, '2026-12-01', 108000);
    assert.deepEqual(a.aplica, { mora: 56000, costo: 52000, capital: 0 });
    const r = pregunta(p, '2026-12-01', 88000);
    assert.equal(r.ok, true, r.detalle);
    assert.deepEqual({ costo: r.debe.costo, mora: r.debe.mora, total: r.debe.total }, { costo: 88000, mora: 0, total: 88000 });
    assert.deepEqual(r.debe.ya_abonado, { costo: 52000, mora: 56000, capital: 0, recibido: 108000 });
  });

  test('y no se cuenta dos veces: la ganancia y la garantía quedan como si hubiera pagado los 196.000 de una vez', () => {
    const p = credito();
    abonar(p, '2026-12-01', 108000);
    assert.equal(P.gananciaCobrada(p), 108000);
    prorrogar(p, '2026-12-01', 88000);
    const q = credito();
    prorrogar(q, '2026-12-01', 196000);
    assert.equal(P.gananciaCobrada(p), 196000);
    assert.equal(P.gananciaCobrada(p), P.gananciaCobrada(q));
    assert.equal(P.garantiaGanadaCredito(p), P.garantiaGanadaCredito(q));
    assert.equal(P.garantiaGanadaCredito(p), 112000);
    assert.equal(P.capitalActual(p), 700000);
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-11-17'), 196000);
  });

  test('ese abono se queda con la quincena que cerró: la cuota prorrogada arranca sin abonos', () => {
    const p = credito();
    abonar(p, '2026-12-01', 108000);
    prorrogar(p, '2026-12-01', 88000);
    assert.equal(P.abonosDeCuota(p, 1).length, 0, 'la cuota nueva heredó un abono de la quincena vieja');
    assert.equal(P.abonosDeCuota(p, -1).length, 1);
    assert.deepEqual(P.pagadoDeCuota(p, P.cuotaPlanActual(p)), { capital: 0, costo: 0, mora: 0, recibido: 0, abonos: 0 });
    assert.equal(P.liquidarCiclo(p, '2026-12-15').total_a_pagar, 540000);
    const h = p.planPagos.prorrogas[0];
    assert.equal(h.recibido, 88000, 'lo que entró ESE día');
    assert.deepEqual(h.entro, { mora: 0, costo: 88000, capital: 0 });
    assert.deepEqual([h.costo, h.recargo], [140000, 56000], 'lo que la quincena dejó entera');
    assert.equal(h.absorbe.length, 1);
  });

  test('si trae más que el precio, lo que sobra baja el capital de la cuota y su quincena nueva cuesta menos', () => {
    const p = credito();
    const r = prorrogar(p, '2026-12-01', 300000);
    assert.deepEqual(r.aplica, { mora: 56000, costo: 140000, capital: 104000 });
    assert.equal(r.sobra, 104000);
    /* 20% de los 596.000 que el crédito debe cuando la quincena nueva empieza. */
    assert.deepEqual(r.queda.cuotas[0], { n: 1, fecha: '2026-12-15', era: '2026-11-17', capital: 296000, costo: 119200,
      total: 415200, total_antes: 540000, prorrogada: true });
    assert.equal(P.capitalActual(p), 596000);
    assert.equal(P.gananciaCobrada(p), 196000, 'lo que bajó el capital no es ganancia');
    assert.equal(P.liquidarCiclo(p, '2026-12-15').total_a_pagar, 415200);
    assert.deepEqual(p.abonosCapital.map(a => [a.fecha, a.monto, a.cuotaPlan, a.recibido, !!a.parcial]),
                     [['2026-12-01', 104000, 1, 300000, false]]);
  });

  /* El sobrante entra ANTES de que la quincena nueva empiece (el 15-nov, y la
     nueva corre desde el 17): si el abono del sobrante no quedara cerrado con
     la quincena vieja, el puente lo descontaría otra vez al cobrar la cuota
     —del capital ya salió— y la cobraría 20.000 de menos. Con la prórroga
     atrasada no se nota (el abono es de después del 17), y por eso el caso de
     arriba no lo cubre. */
  test('pagada antes de la fecha y con sobrante: el sobrante se descuenta una sola vez', () => {
    const p = credito();
    const r = prorrogar(p, '2026-11-15', 240000);
    assert.deepEqual(r.aplica, { mora: 0, costo: 140000, capital: 100000 });
    assert.equal(r.fecha_nueva, '2026-11-30');
    /* 20% de los 600.000 que el crédito debe cuando la quincena nueva empieza. */
    assert.deepEqual(r.queda.cuotas.map(c => [c.n, c.fecha, c.capital, c.costo, c.total]),
                     [[1, '2026-11-30', 300000, 120000, 420000], [2, '2026-12-15', 300000, 75000, 375000]]);
    const liq = P.liquidarCiclo(p, '2026-11-30');
    assert.deepEqual([liq.capital, liq.costo, liq.recargo_mora, liq.total_a_pagar], [300000, 120000, 0, 420000]);
    assert.equal(P.saldoDelPlan(p), 795000);
    /* Pagar todo el 16, antes de que la quincena nueva empiece, es solo el
       capital; el 18 ya la debe. */
    assert.equal(P.liquidarSaldoPlan(copia(p), '2026-11-16').total, 600000);
    assert.equal(P.liquidarSaldoPlan(copia(p), '2026-11-18').total, 720000);
  });

  test('si la plata paga la prórroga y todo el capital de la cuota, no es una prórroga: se cobra la cuota', () => {
    const r = pregunta(credito(), '2026-12-01', 596000);
    assert.equal(r.ok, false);
    assert.equal(r.motivo, 'completa_la_cuota');
    assert.match(r.detalle, /eso es cobrar la cuota, no prorrogarla/);
  });

  test('menos del precio es un descuento, y sin motivo no se registra (pero ya dice cuánto perdona)', () => {
    const r = pregunta(credito(), '2026-12-01', 140000);
    assert.equal(r.ok, false);
    assert.equal(r.motivo, 'falta_motivo');
    assert.deepEqual(r.perdona, { mora: 56000, costo: 0, total: 56000 });
    assert.equal(r.hay_eleccion, true);
    assert.equal(r.garantia, 112000);
    assert.equal(r.queda.cuotas[0].total, 540000);
  });

  test('con motivo: se perdona primero la mora, queda anotada la que se causó y el descuento con su porqué', () => {
    const p = credito();
    const r = prorrogar(p, '2026-12-01', 140000, { motivo: 'avisó a tiempo', quien: 'computador' });
    assert.deepEqual(r.aplica, { mora: 0, costo: 140000, capital: 0 });
    assert.equal(p.condonaciones.length, 1);
    const c = p.condonaciones[0];
    assert.deepEqual({ fecha: c.fecha, costo: c.costo, mora: c.mora, motivo: c.motivo, sobre: c.sobre, cuotaPlan: c.cuotaPlan },
                     { fecha: '2026-12-01', costo: 0, mora: 56000, motivo: 'avisó a tiempo', sobre: 'prorroga', cuotaPlan: 1 });
    const h = p.planPagos.prorrogas[0];
    assert.equal(h.recargo, 0, 'la mora perdonada no entró');
    assert.equal(h.moraCausada, 56000, 'pero existió: la historia la conserva');
    assert.deepEqual(h.perdona, { mora: 56000, costo: 0 });
    assert.equal(P.gananciaCobrada(p), 140000);
    assert.equal(P.quincenaDeCondonacion(p, c), '2026-11-17', 'el descuento va en la quincena de la cuota que se prorrogó');
  });

  test('«Del costo»: el descuento sale del costo y la garantía baja con él', () => {
    const p = credito();
    const r = prorrogar(p, '2026-12-01', 140000, { motivo: 'acuerdo', sobre: 'costo' });
    assert.deepEqual(r.aplica, { mora: 56000, costo: 84000, capital: 0 });
    assert.deepEqual(r.perdona, { mora: 0, costo: 56000, total: 56000 });
    assert.equal(r.garantia, 67200);
    assert.equal(P.garantiaGanadaCredito(p), 67200);
  });

  test('gratis ($0) también se puede, con su motivo: no entra nada y queda contado como descuento', () => {
    const p = credito();
    const r = prorrogar(p, '2026-12-01', 0, { motivo: 'cortesía' });
    assert.deepEqual(r.aplica, { mora: 0, costo: 0, capital: 0 });
    assert.deepEqual(r.perdona, { mora: 56000, costo: 140000, total: 196000 });
    assert.equal(P.gananciaCobrada(p), 0);
    assert.deepEqual(P.descuentosDelSocio(cartera([p]), SOCIA), { veces: 1, monto: 196000, costo: 140000, mora: 56000 });
    assert.deepEqual(cuotas(p), [[1, '2026-12-15', 400000, 140000, 540000, false], [2, '2026-12-30', 300000, 75000, 375000, false]]);
  });

  test('la plata cuadra con cualquier monto: lo que entra es ganancia o capital, nunca las dos ni ninguna', () => {
    for (const monto of [0, 1, 50000, 140000, 195999, 196000, 196001, 250000, 300000, 595999]) {
      const p = credito();
      const r = prorrogar(p, '2026-12-01', monto, { motivo: 'prueba' });
      assert.equal(r.aplica.mora + r.aplica.costo + r.aplica.capital, monto, 'con ' + monto);
      assert.equal(P.gananciaCobrada(p), r.aplica.mora + r.aplica.costo, 'ganancia con ' + monto);
      assert.equal(700000 - P.capitalActual(p), r.aplica.capital, 'capital con ' + monto);
      assert.equal(r.perdona.total, Math.max(0, 196000 - monto), 'perdón con ' + monto);
      /* Y lo que queda debiendo es el capital que falta más el costo pactado de
         las quincenas que vienen. */
      const c1 = P.cuotasPlan(p)[0];
      assert.equal(c1.capital, 400000 - r.aplica.capital);
      assert.equal(P.saldoDelPlan(p), c1.total + 375000);
    }
  });
});

/* ======================================================================== */
describe('lo que queda guardado', () => {

  test('la lista de cuotas no crece: la quincena que se cerró va aparte, con número negativo', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    assert.deepEqual(cuotas(p), [[1, '2026-12-15', 400000, 140000, 540000, false], [2, '2026-12-30', 300000, 75000, 375000, false]]);
    assert.equal(p.cicloActual, '2026-12-15');
    assert.equal(P.cuotaPlanActual(p).n, 1);
    assert.deepEqual(P.filasPlan(p).map(c => c.n), [-1, 1, 2]);
    const h = P.prorrogasDelPlan(p)[0];
    assert.deepEqual({ n: h.n, de: h.de, fecha: h.fecha, a: h.a, pagado: h.pagado, fechaPagado: h.fechaPagado, capital: h.capital,
                       costo: h.costo, recargo: h.recargo, garantia: h.garantiaGenerada, recibido: h.recibido, entro: h.entro },
                     { n: -1, de: 1, fecha: '2026-11-17', a: '2026-12-15', pagado: true, fechaPagado: '2026-12-01', capital: 0,
                       costo: 140000, recargo: 56000, garantia: 112000, recibido: 196000, entro: { mora: 56000, costo: 140000, capital: 0 } });
    assert.deepEqual(h.corridas, [{ n: 2, de: '2026-12-02', a: '2026-12-30' }]);
    assert.deepEqual(P.prorrogasDeCuota(p, 1).length, 1);
    assert.deepEqual(P.prorrogasDeCuota(p, 2).length, 0);
  });

  test('el plan anota el cambio: la cuota prorrogada y la que se corrió con ella', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    assert.deepEqual(p.planPagos.cambios.map(c => [c.fecha, c.n, !!c.prorroga, !!c.corrida, c.de.fecha, c.a.fecha]), [
      ['2026-12-01', 1, true, false, '2026-11-17', '2026-12-15'],
      ['2026-12-01', 2, false, true, '2026-12-02', '2026-12-30']]);
    /* Los totales del plan son los de toda su vida: llevan también el costo de
       la quincena que la prórroga cobró (140.000). Lo que FALTA lo dice
       saldoDelPlan. */
    assert.equal(p.planPagos.total_costo, 355000);
    assert.equal(p.planPagos.total_a_pagar, 1055000);
    assert.equal(P.saldoDelPlan(p), 915000);
  });

  test('el tablero la cuenta en la quincena de la cuota que cerró (17-nov), y en ninguna otra', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-11-17'), 196000);
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-11-30') + P.cobradoDelPlanEnQuincena(p, '2026-12-15'), 0);
    assert.equal(P.gananciaCobrada(p), 196000);
    assert.deepEqual(P.movimientosCobradosCredito(p).map(m => [m.fecha, m.tipo, m.monto, m.aTiempo]),
                     [['2026-12-01', 'cuota_plan', 140000, false], ['2026-12-01', 'recargo_mora', 56000, false]]);
  });

  test('la mora que tapó la prórroga sigue habiendo existido, y prorrogar rompe la racha aunque después pague en fecha', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    assert.equal(P.estabaVencido(p, '2026-11-30'), true);
    assert.equal(P.estabaVencido(p, '2026-12-02'), false, 'después de prorrogar ya no está vencido');
    assert.deepEqual(P.cambiosDeCorte(p).map(c => [c.desde, c.a]), [['2026-11-02', '2026-11-17'], ['2026-12-01', '2026-12-15']]);
    cobrarCuota(p, '2026-12-15');
    cobrarCuota(p, '2026-12-30');
    assert.equal(p.pagado, true);
    assert.equal(P.estuvoEnMora(p, '2026-12-31'), true);
    assert.equal(P.esPuntualParaNivel(p, '2026-12-31'), false);
    assert.equal(P.estadoParaNivel(p, '2026-12-31'), 'rompe');
  });

  test('prorrogada a tiempo tampoco suma a la racha: es lo mismo que en el crédito quincenal', () => {
    const p = credito();
    prorrogar(p, '2026-11-15', 140000);
    assert.equal(P.estadoParaNivel(p, '2026-11-14'), 'abierto', 'antes de prorrogar no había pasado nada');
    cobrarCuota(p, '2026-11-30');
    cobrarCuota(p, '2026-12-15');
    assert.equal(p.pagado, true);
    assert.equal(P.esPuntual(p), true, 'la garantía no se le quita');
    assert.equal(P.esPuntualParaNivel(p, '2026-12-31'), false, 'el escalón de nivel no se le regala');
  });

  test('la app del cliente recibe la prórroga en pesos y fechas: qué cuota, de cuál a cuál, cuánto entregó', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    const c = P.migrarSocio(cartera([p]), SOCIA, '2026-12-01').creditos[0];
    assert.equal(c.prorrogas, 1);
    assert.deepEqual(c.plan_prorrogas, [{ cuota: 1, fecha: '2026-12-01', era: '2026-11-17', pasa_a: '2026-12-15', pagado: 196000 }]);
    assert.deepEqual(c.plan.map(x => [x.n, x.fecha, x.total, x.pagado, x.prorrogas]),
                     [[1, '2026-12-15', 540000, false, 1], [2, '2026-12-30', 375000, false, 0]]);
    assert.deepEqual([c.plan_cuotas, c.plan_cuotas_pagadas, c.corte], [2, 0, '2026-12-15']);
    assert.equal(c.garantia, 112000);
    assert.ok(!/pct|%/.test(JSON.stringify(c.plan_prorrogas)), 'al cliente no le viaja ningún porcentaje');
  });
});

/* ======================================================================== */
describe('cuándo no se puede, y por qué', () => {
  const no = (r, motivo, texto) => {
    assert.equal(r.ok, false);
    assert.equal(r.motivo, motivo, r.detalle);
    if (texto) assert.match(r.detalle, texto);
  };

  test('son dos por crédito, como dicen los términos: la tercera no', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    const segunda = prorrogar(p, '2026-12-15', 140000);
    assert.equal(segunda.fecha_nueva, '2026-12-31');
    assert.deepEqual([segunda.usadas, segunda.restantes], [1, 1]);
    assert.deepEqual(P.prorrogasDelPlan(p).map(h => [h.n, h.de, h.fecha, h.a]),
                     [[-1, 1, '2026-11-17', '2026-12-15'], [-2, 1, '2026-12-15', '2026-12-31']]);
    assert.deepEqual(cuotas(p), [[1, '2026-12-31', 400000, 140000, 540000, false], [2, '2027-01-15', 300000, 75000, 375000, false]]);
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-11-17'), 196000);
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-12-15'), 140000);
    no(pregunta(p, '2026-12-31', 140000), 'sin_prorrogas', /ya usó sus 2 prórrogas/);
  });

  test('una cuota cuya quincena no ha empezado no tiene qué prorrogar', () => {
    const p = credito();
    cobrarCuota(p, '2026-11-10');            // pagó la 1 antes de su fecha: la 2 empieza el 18-nov
    no(pregunta(p, '2026-11-12', 75000), 'no_ha_empezado', /La cuota 2 todavía no empieza/);
  });

  test('la fecha nueva tiene que ser posterior al día de la prórroga y a la fecha que tenía', () => {
    no(pregunta(credito(), '2026-12-01', 196000, { fechaNueva: '2026-11-17' }), 'fecha_nueva');
    no(pregunta(credito(), '2026-12-01', 196000, { fechaNueva: '2026-12-01' }), 'fecha_nueva');
    no(pregunta(credito(), '2026-11-10', 140000, { fechaNueva: '2026-11-15' }), 'fecha_nueva');
    no(pregunta(credito(), '2026-12-01', 196000, { fechaNueva: '2027-12-02' }), 'invalido', /el tope es 186/);
  });

  test('no puede llevar una fecha anterior a un pago ya anotado', () => {
    const p = credito();
    abonar(p, '2026-12-01', 50000);
    no(pregunta(p, '2026-11-30', 196000), 'fecha_anterior', /en el orden en que/);
  });

  test('solo el crédito a cuotas: ni el quincenal, ni el pago acordado, ni el plan de pagos, ni uno pagado', () => {
    no(P.prorrogaDeCuota(cartera([]), null, '2026-12-01', 196000, {}), 'sin_credito');
    no(pregunta(credito({ pagado: true }), '2026-12-01', 196000), 'pagado');
    const quincenal = { id: 'q1', socioId: 's1', capital: 300000, costoPct: 20, fechaDesembolso: '2026-11-02',
                        cicloActual: '2026-11-17', prorrogas: [], abonosCapital: [], pagado: false };
    no(pregunta(quincenal, '2026-12-01', 60000), 'no_es_a_cuotas', /su prórroga es la de siempre/);
    const rescate = { id: 'r1', socioId: 's1', capital: 400000, costoPct: 20, fechaDesembolso: '2026-08-15',
      cicloActual: '2026-10-31', prorrogas: [], abonosCapital: [], pagado: false,
      planPagos: { creado: '2026-10-15', tasa_por_corte: 0.05,
        entrada: { fecha: '2026-10-15', ciclo: '2026-10-15', monto: 80000, mora: 0, aTiempo: true, diasMora: 0 },
        total_capital: 400000, total_costo: 30000, total_a_pagar: 430000,
        cuotas: [{ n: 1, fecha: '2026-10-31', capital: 200000, costo: 20000, total: 220000, pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 },
                 { n: 2, fecha: '2026-11-17', capital: 200000, costo: 10000, total: 210000, pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 }] } };
    no(pregunta(rescate, '2026-11-05', 20000), 'plan_de_pagos', /de ahí no se sale prorrogando/);
    /* El pago acordado, armado como lo arma el CRM: un abono con su pacto
       (abonoConProrroga). Por dentro es un plan de una cuota, y no se prorroga
       con esta hoja: se vuelve a acordar con «✏️ Ajustar el próximo pago». */
    const a = { id: 'a1', numero: 7, socioId: 's1', socioNombre: 'Marcela Quintero', telefono: '3115550101', capital: 625000,
                costoPct: 20, fechaDesembolso: '2026-10-16', cicloActual: '2026-10-31', prorrogas: [], abonosCapital: [],
                comprobantes: [], pagado: false };
    const rp = P.abonoConProrroga(cartera([a]), a, '2026-10-31', 500000,
      { pacto: { fecha: '2026-11-20', monto: 280000 }, quien: 'computador' });
    assert.equal(rp.ok, true, rp.detalle);
    if (rp.registros.abono) a.abonosCapital.push(rp.registros.abono);
    a.prorrogas.push(rp.registros.prorroga);
    a.planPagos = rp.registros.planPagos;
    a.cicloActual = rp.registros.cicloActual;
    assert.equal(P.esPacto(a), true, 'la prueba no armó un pago acordado: no estaría mirando nada');
    no(pregunta(a, '2026-11-25', 60000), 'es_pacto');
  });
});

/* ======================================================================== */
describe('después de prorrogar, el crédito sigue su vida', () => {

  test('la cuota se cobra en su fecha nueva por lo que dice, y con atraso corre su recargo', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    const liq = f => (l => [l.capital, l.costo, l.recargo_mora, l.total_a_pagar])(P.liquidarCiclo(p, f));
    assert.deepEqual(liq('2026-12-02'), [400000, 140000, 0, 540000]);
    assert.deepEqual(liq('2026-12-15'), [400000, 140000, 0, 540000]);
    assert.deepEqual(liq('2026-12-20'), [400000, 140000, 20000, 560000], '5 días al 1% sobre los 400.000');
    assert.equal(P.aPagarEnSuFecha(p, '2026-12-01'), 540000);
    assert.equal(P.aPagarHoy(p, '2026-12-20'), 560000);
  });

  test('cobrar las dos cuotas: 540.000 el 15-dic y 375.000 el 30-dic; el crédito deja 411.000', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    assert.equal(cobrarCuota(p, '2026-12-15').total, 540000);
    assert.equal(p.cicloActual, '2026-12-30');
    assert.equal(P.capitalActual(p), 300000);
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-12-15'), 140000);
    assert.equal(cobrarCuota(p, '2026-12-30').total, 375000);
    assert.equal(p.pagado, true);
    assert.equal(P.gananciaCobrada(p), 411000, '196.000 de la prórroga + 140.000 + 75.000');
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-11-17'), 196000);
    assert.equal(P.cobradoDelPlanEnQuincena(p, '2026-12-31'), 75000);
    assert.equal(P.garantiaGanadaCredito(p), 284000);
  });

  test('pagar todo: el capital y el costo de las quincenas que ya empezaron (la nueva de la cuota 1 sí)', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    assert.equal(P.liquidarSaldoPlan(copia(p), '2026-12-02').total, 840000);
    assert.equal(P.liquidarSaldoPlan(copia(p), '2026-12-15').total, 840000);
    /* El 16 ya empezó la quincena de la 2 (75.000) y la 1 lleva un día de recargo (4.000). */
    assert.equal(P.liquidarSaldoPlan(copia(p), '2026-12-16').total, 919000);
  });

  test('un abono en la quincena nueva es de la cuota, no de la prórroga', () => {
    const p = credito();
    abonar(p, '2026-12-01', 108000);
    prorrogar(p, '2026-12-01', 88000);
    const a = abonar(p, '2026-12-10', 100000);
    assert.deepEqual(a.aplica, { mora: 0, costo: 100000, capital: 0 });
    assert.equal(P.abonosDeCuota(p, 1).length, 1);
    assert.equal(P.abonosDeCuota(p, -1).length, 1);
    assert.equal(P.liquidarCiclo(p, '2026-12-15').total_a_pagar, 440000);
    assert.equal(P.gananciaCobrada(p), 296000);
  });

  test('«Cambiar fechas o %» sigue sirviendo después de una prórroga, y no toca la quincena cerrada', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    prorrogar(p, '2026-12-15', 140000);
    const r = P.reprogramarPlan(p, [{ n: 2, fecha: '2027-01-20' }], '2026-12-16');
    assert.equal(r.ok, true, r.detalle);
    assert.deepEqual(r.planPagos.cuotas.map(c => [c.n, c.fecha, c.costo, c.total]),
                     [[1, '2026-12-31', 140000, 540000], [2, '2027-01-20', 75000, 375000]]);
    assert.equal(r.planPagos.prorrogas.length, 2);
  });
});

/* ======================================================================== */
describe('dos aparatos: la nube no pierde ni duplica la prórroga', () => {

  test('con el mismo plan prorrogado, un abono nuevo del otro aparato se junta sin choque', () => {
    /* El abono que la prórroga cerró (52.000 de costo) y el nuevo (100.000) son
       de quincenas distintas de la misma cuota: sumados pasan de los 140.000
       de costo de la cuota, y antes de esta regla eso era un choque. */
    const pc = credito();
    abonar(pc, '2026-12-01', 108000);
    prorrogar(pc, '2026-12-01', 88000);
    const cel = copia(pc);
    abonar(cel, '2026-12-10', 100000);
    const r = N.fusionarFila(pc, cel);
    assert.deepEqual(r.pisables.map(x => x.campo), []);
    assert.equal(r.fila.abonosCapital.length, 2);
    assert.equal(r.fila.planPagos.prorrogas.length, 1);
  });

  test('si el otro aparato no conocía la prórroga, es un choque del plan y gana el que Joan elija: nada se mezcla', () => {
    const pc = credito();
    abonar(pc, '2026-12-01', 108000);
    const cel = copia(pc);
    prorrogar(pc, '2026-12-01', 88000);
    const desdePC = N.fusionarFila(pc, cel), desdeCel = N.fusionarFila(cel, pc);
    assert.deepEqual(desdePC.pisables.map(x => x.campo).sort(), ['cicloActual', 'planPagos']);
    assert.deepEqual(desdeCel.pisables.map(x => x.campo).sort(), ['cicloActual', 'planPagos']);
    assert.equal(desdePC.fila.planPagos.prorrogas.length, 1);
    assert.equal((desdeCel.fila.planPagos.prorrogas || []).length, 0);
    assert.equal(desdeCel.fila.cicloActual, '2026-11-17');
  });

  test('el descuento de una prórroga viaja con SU plan: no aparece en el crédito del aparato que cobró la cuota', () => {
    const conProrroga = credito(), conCobro = credito();
    prorrogar(conProrroga, '2026-12-01', 140000, { motivo: 'avisó' });
    cobrarCuota(conCobro, '2026-12-01');
    const r = N.fusionarFila(conCobro, conProrroga);
    assert.ok(r.pisables.some(x => x.campo === 'planPagos'));
    assert.equal((r.fila.condonaciones || []).length, 0, 'un descuento de 56.000 sobre una prórroga que este plan no tiene');
    assert.equal(((r.fila.planPagos || {}).prorrogas || []).length, 0);
    const alReves = N.fusionarFila(conProrroga, conCobro);
    assert.equal(alReves.fila.condonaciones.length, 1);
    assert.equal(alReves.fila.planPagos.prorrogas.length, 1);
  });
});

/* ========================================================================
   EL CRM DEL COMPUTADOR, arrancado de verdad (banco-panel.js).
   ======================================================================== */
function crm(ahora, prestamos) {
  const C = abrirPanel({ ahora });
  C.cargarCartera(cartera(prestamos || [credito()]));
  C.ev('var __vistos=[]; var __si=true; confirm=t=>{ __vistos.push(String(t)); return __si && String(t).indexOf("WhatsApp")<0; }');
  return C;
}
const poner = (C, id, v) => C.ev("document.getElementById('" + id + "').value=" + JSON.stringify(String(v)));
const html = (C, id) => plano(C.ev("(document.getElementById('" + id + "')||{}).innerHTML||''"));
const valor = (C, id) => C.ev("(document.getElementById('" + id + "')||{}).value");
const seVe = (C, id) => C.ev("(document.getElementById('" + id + "')||{style:{display:'none'}}).style.display") !== 'none';
/* El botón, como lo PINTÓ la hoja (el banco no arma hijos a partir de
   innerHTML): su texto y si está apagado. */
function boton(C) {
  const m = /<button([^>]*\bid="pgBtn"[^>]*)>([\s\S]*?)<\/button>/.exec(C.ev("document.getElementById('pgAccion').innerHTML"));
  assert.ok(m, 'la hoja no pintó su botón');
  return { txt: plano(m[2]), listo: !/\sdisabled(\s|$)/.test(m[1]) };
}
/* Y el mismo botón después de una tecla en el motivo, que no repinta la hoja:
   solo le cambia el texto y lo prende o lo apaga (pintarBoton). */
const botonVivo = C => ({ txt: C.ev("document.getElementById('pgBtn').textContent"), listo: !C.ev("document.getElementById('pgBtn').disabled") });
const vistos = C => JSON.parse(C.ev('JSON.stringify(__vistos)'));
const guardado = C => JSON.parse(C.ev('JSON.stringify(DB.prestamos[0])'));
function abrirCobro(C, fecha) { C.ev("abrirPago('p1')"); poner(C, 'pgFecha', fecha); C.ev("calcPago('p1')"); }
function escribirMonto(C, m) { poner(C, 'pgMonto', m); C.ev("cambioMonto('p1')"); }
function escribirMotivo(C, t) { poner(C, 'pgMotivo', t); C.ev("_cobro.motivo=document.getElementById('pgMotivo').value;pintarBoton('p1')"); }

describe('en el CRM: el cobro de un crédito a cuotas ofrece la prórroga', () => {

  test('el botón «↻ Prórroga de la cuota» sale con su precio, y el cobro ya no dice que no se prorroga', () => {
    const C = crm('2026-12-01T10:00:00');
    abrirCobro(C, '2026-12-01');
    assert.match(html(C, 'pgAccion'), /↻ Prórroga de la cuota 1 \(\$196\.000\) · ajustable/);
    const hoja = html(C, 'pgCalc');
    assert.ok(!/no se prorroga/i.test(hoja), 'el cobro sigue negando la prórroga');
    assert.match(hoja, /usa «↻ Prórroga de la cuota»: paga el costo de su quincena y la mora, y el capital pasa a la fecha nueva/);
    assert.equal(seVe(C, 'pgProCuotaBox'), false, 'la fecha de la prórroga no se pregunta en el cobro normal');
  });

  test('la hoja de la prórroga: precio, fecha nueva, garantía y cómo queda el plan', () => {
    const C = crm('2026-12-01T10:00:00');
    abrirCobro(C, '2026-12-01');
    C.ev("modoProrrogaCuota('p1')");
    assert.equal(valor(C, 'pgMonto'), '196000');
    assert.equal(C.ev("document.getElementById('pgMontoLbl').textContent"), '¿Cuánto pagó por la prórroga?');
    assert.equal(seVe(C, 'pgProCuotaBox'), true);
    assert.equal(valor(C, 'pgProFecha'), '2026-12-15');
    const hoja = html(C, 'pgCalc');
    assert.match(hoja, /Capital de la cuota 1 \(no se cobra: pasa al 15 de dic de 2026\) \$400\.000/);
    assert.match(hoja, /Costo de su quincena \(20%\) \$140\.000/);
    assert.match(hoja, /Recargo por 14 día\(s\) de mora · 1% diario \$56\.000/);
    assert.match(hoja, /Paga por la prórroga \$196\.000/);
    assert.match(hoja, /Garantía que le deja \$112\.000/);
    assert.match(hoja, /Prórroga 1 de 2/);
    assert.match(hoja, /Cuota 1 de 2 · pasa del 17-nov-2026 al 15-dic-2026 \$540\.000 \(capital \$400\.000 \+ costo \$140\.000\)/);
    assert.match(hoja, /Cuota 2 de 2 · pasa del 2-dic-2026 al 30-dic-2026 · no cambia de valor \$375\.000/);
    assert.deepEqual(boton(C), { txt: '↻ Registrar prórroga de la cuota 1 ($196.000)', listo: true });
    assert.match(html(C, 'pgAtajos'), /Sin la mora \(\$140\.000\) Gratis \(\$0\)/);
  });

  test('registrarla: confirma con las cifras, guarda el plan nuevo y ofrece avisarle por WhatsApp', () => {
    const C = crm('2026-12-01T10:00:00');
    abrirCobro(C, '2026-12-01');
    C.ev("modoProrrogaCuota('p1')");
    C.ev("registrarCobro('p1')");
    const v = vistos(C);
    assert.match(v[0], /Prórroga de la cuota 1 de 2 de Marcela Quintero, el 01 de dic de 2026: entran \$196\.000\./);
    assert.match(v[0], /La cuota 1 pasa del 17 de nov de 2026 al 15 de dic de 2026 y queda en \$540\.000/);
    assert.match(v[0], /La cuota 2 pasa del 02 de dic de 2026 al 30 de dic de 2026 y no cambia de valor: \$375\.000/);
    assert.match(v[0], /Es su prórroga 1 de 2; le quedaría 1\. ¿La registro\?/);
    assert.match(v[1], /Prórroga registrada: la cuota 1 pasó al 15 de dic de 2026\. ¿Avisarle por WhatsApp\?/);
    const p = guardado(C);
    assert.equal(p.cicloActual, '2026-12-15');
    assert.deepEqual(cuotas(p), [[1, '2026-12-15', 400000, 140000, 540000, false], [2, '2026-12-30', 300000, 75000, 375000, false]]);
    assert.equal(p.planPagos.prorrogas.length, 1);
    assert.equal(p.planPagos.prorrogas[0].recibido, 196000);
    assert.equal(P.gananciaCobrada(p), 196000);
  });

  test('si Joan dice que no en la confirmación, no se escribe nada', () => {
    const C = crm('2026-12-01T10:00:00');
    const antes = guardado(C);
    abrirCobro(C, '2026-12-01');
    C.ev("modoProrrogaCuota('p1')");
    C.ev('__si=false');
    C.ev("registrarCobro('p1')");
    assert.equal(vistos(C).length, 1);
    assert.deepEqual(guardado(C), antes);
  });

  test('lo que ya había tecleado en el cobro pasa a la prórroga; con menos del precio pide el motivo', () => {
    /* El caso que trajo esto: Joan anota el 19-dic lo que la clienta le dio el
       5-dic, y ya tenía los 108.000 escritos cuando buscó la prórroga. */
    const C = crm('2026-12-19T10:00:00');
    abrirCobro(C, '2026-12-05');
    escribirMonto(C, 108000);
    assert.match(html(C, 'pgAccion'), /↻ Prórroga de la cuota 1 \(\$221\.000\) · ajustable/);
    C.ev("modoProrrogaCuota('p1')");
    assert.equal(valor(C, 'pgMonto'), '108000', 'se perdió lo que ya había escrito');
    assert.match(html(C, 'pgCalc'), /Recargo de la cuota 2, que también venció \(3 días; su fecha se corre igual\) \$9\.000/);
    assert.match(html(C, 'pgDif'), /Faltan \$113\.000: se le perdonan \(\$81\.000 de mora \+ \$32\.000 de costo\)/);
    assert.deepEqual(boton(C), { txt: 'Escribe por qué se lo perdonas', listo: false });
    escribirMotivo(C, 'avisó antes y abonó lo que tenía');
    assert.deepEqual(botonVivo(C), { txt: '↻ Registrar prórroga de la cuota 1 ($108.000)', listo: true });
    /* Y se registra con su motivo: el descuento queda anotado, con el porqué. */
    C.ev("registrarCobro('p1')");
    const p = guardado(C);
    assert.deepEqual(p.condonaciones.map(c => [c.mora, c.costo, c.motivo, c.sobre, c.cuotaPlan]),
                     [[81000, 32000, 'avisó antes y abonó lo que tenía', 'prorroga', 1]]);
    assert.equal(P.gananciaCobrada(p), 108000);
  });

  test('si la fecha que propone el CRM ya pasó, lo avisa y ofrece la quincena que sigue a hoy', () => {
    const C = crm('2026-12-19T10:00:00');
    abrirCobro(C, '2026-12-05');
    C.ev("modoProrrogaCuota('p1')");
    assert.equal(valor(C, 'pgProFecha'), '2026-12-15');
    const pista = html(C, 'pgProPista');
    assert.match(pista, /Ojo: el 15 de dic de 2026 ya pasó\. Con esa fecha la cuota queda vencida desde ese día/);
    assert.match(pista, /Pasarla al 31 de dic de 2026/);
    C.ev("fechaProCuota('p1','2026-12-31')");
    assert.equal(valor(C, 'pgProFecha'), '2026-12-31');
    assert.match(html(C, 'pgCalc'), /Cuota 1 de 2 · pasa del 17-nov-2026 al 31-dic-2026/);
    assert.match(html(C, 'pgCalc'), /Cuota 2 de 2 · pasa del 2-dic-2026 al 15-ene-2027 · no cambia de valor/);
    assert.match(html(C, 'pgProPista'), /La cuenta del CRM daba el 15 de dic de 2026 \. Volver a esa fecha|La cuenta del CRM daba el 15 de dic de 2026\. Volver a esa fecha/);
    escribirMonto(C, 221000);
    C.ev("registrarCobro('p1')");
    const p = guardado(C);
    assert.deepEqual(cuotas(p).map(c => [c[0], c[1]]), [[1, '2026-12-31'], [2, '2027-01-15']]);
    assert.equal(p.planPagos.prorrogas[0].fechaPagado, '2026-12-05', 'queda con la fecha en que pagó, no con la de hoy');
  });

  test('escribir la fecha a mano también sirve, y una fecha que no puede ser apaga el botón diciendo por qué', () => {
    const C = crm('2026-12-01T10:00:00');
    abrirCobro(C, '2026-12-01');
    C.ev("modoProrrogaCuota('p1')");
    poner(C, 'pgProFecha', '2026-12-20');
    C.ev("cambioFechaProCuota('p1')");
    assert.match(html(C, 'pgCalc'), /Cuota 1 de 2 · pasa del 17-nov-2026 al 20-dic-2026/);
    assert.equal(boton(C).listo, true);
    poner(C, 'pgProFecha', '2026-11-20');
    C.ev("cambioFechaProCuota('p1')");
    assert.deepEqual(boton(C), { txt: 'Revisa hasta qué día pasa', listo: false });
  });

  test('si trae más que el precio, la hoja dice cuánto baja el capital y cómo queda la cuota', () => {
    const C = crm('2026-12-01T10:00:00');
    abrirCobro(C, '2026-12-01');
    C.ev("modoProrrogaCuota('p1')");
    escribirMonto(C, 300000);
    assert.match(html(C, 'pgCalc'), /Lo que sobra baja el capital de la cuota 1 \$104\.000/);
    assert.match(html(C, 'pgCalc'), /Cuota 1 de 2 · pasa del 17-nov-2026 al 15-dic-2026 \$415\.200 \(capital \$296\.000 \+ costo \$119\.200\)/);
    assert.match(html(C, 'pgDif'), /Trajo \$104\.000 más que el precio: bajan el capital de la cuota 1/);
    assert.deepEqual(boton(C), { txt: '↻ Registrar prórroga de la cuota 1 ($300.000)', listo: true });
    escribirMonto(C, 596000);
    assert.deepEqual(boton(C), { txt: 'Eso ya paga la cuota entera', listo: false });
  });

  test('«← Volver al cobro» deja el cobro como estaba y guarda la fecha de la prórroga', () => {
    const C = crm('2026-12-01T10:00:00');
    abrirCobro(C, '2026-12-01');
    C.ev("modoProrrogaCuota('p1')");
    assert.match(html(C, 'pgAccion'), /← Volver al cobro/);
    C.ev("volverAlCobro('p1')");
    assert.equal(seVe(C, 'pgProCuotaBox'), false);
    assert.equal(C.ev("document.getElementById('pgMontoLbl').textContent"), '¿Cuánto pagó?');
    assert.equal(valor(C, 'pgMonto'), '596000');
    assert.deepEqual(boton(C), { txt: '✓ Pagó la cuota 1 ($596.000)', listo: true });
  });

  test('con un abono anterior, el botón ya trae el precio descontado y la hoja dice cuánto llevaba', () => {
    const p = credito();
    abonar(p, '2026-12-01', 108000);
    const C = crm('2026-12-01T10:00:00', [p]);
    abrirCobro(C, '2026-12-01');
    assert.match(html(C, 'pgAccion'), /↻ Prórroga de la cuota 1 \(\$88\.000\) · ajustable/);
    C.ev("modoProrrogaCuota('p1')");
    assert.match(html(C, 'pgCalc'), /Lo que falta del costo de su quincena \(ya había abonado \$52\.000\) \$88\.000/);
    assert.match(html(C, 'pgCalc'), /Recargo por 14 día\(s\) de mora · 1% diario \(ya había abonado \$56\.000\) \$0/);
    assert.match(html(C, 'pgCalc'), /Paga por la prórroga \$88\.000/);
    C.ev("registrarCobro('p1')");
    const q = guardado(C);
    assert.equal(P.gananciaCobrada(q), 196000);
    C.ev("verCredito('p1')");
    const ficha = plano(C.ev("document.getElementById('mBody').innerHTML"));
    assert.match(ficha, /↻ prórroga del 01 de dic de 2026 · pasó del 17 de nov de 2026 al 15 de dic de 2026 \$88\.000/);
    assert.match(ficha, /con sus abonos de antes, esa quincena dejó costo \$140\.000 \+ mora \$56\.000/);
    assert.match(ficha, /↳ abono del 01 de dic de 2026, antes de la prórroga \$108\.000/);
  });

  test('con las dos prórrogas usadas, el cobro lo dice y no ofrece una tercera', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    prorrogar(p, '2026-12-15', 140000);
    const C = crm('2026-12-31T10:00:00', [p]);
    abrirCobro(C, '2026-12-31');
    const acc = html(C, 'pgAccion');
    assert.match(acc, /Ya usó sus 2 prórrogas, que es el tope de los términos/);
    assert.ok(!/Prórroga de la cuota 1 \(\$/.test(acc));
  });
});

describe('en el CRM: después de registrarla, todo el panel la ve', () => {
  function conProrroga(ahora) {
    const C = crm(ahora || '2026-12-01T10:00:00');
    abrirCobro(C, '2026-12-01');
    C.ev("modoProrrogaCuota('p1')");
    C.ev("registrarCobro('p1')");
    return C;
  }

  test('la ficha del crédito: la cuota 1 sigue siendo la 1, con su fecha nueva, y debajo su prórroga', () => {
    const C = conProrroga();
    C.ev("verCredito('p1')");
    const ficha = plano(C.ev("document.getElementById('mBody').innerHTML"));
    assert.match(ficha, /Cuota 1 de 2 \$540\.000/);
    assert.match(ficha, /Cuota 1 · 15 de dic de 2026 · 20% \$540\.000 Pendiente ↻ prórroga del 01 de dic de 2026 · pasó del 17 de nov de 2026 al 15 de dic de 2026 \$196\.000 \(costo \$140\.000 \+ mora \$56\.000 · dejó \$112\.000 de garantía\)/);
    assert.match(ficha, /Cuota 2 · 30 de dic de 2026 · 25% \$375\.000 Pendiente/);
    assert.ok(!/Cuota 3/.test(ficha), 'la prórroga no es una cuota más');
    assert.match(ficha, /cuota 1 · prórroga: del 17 de nov de 2026 al 15 de dic de 2026/);
    assert.match(ficha, /cuota 2 · se corrió con la prórroga: del 02 de dic de 2026 al 30 de dic de 2026/);
  });

  test('el tablero la cuenta en la quincena del 17-nov, y el calendario la muestra el día que se pagó', () => {
    const C = conProrroga();
    assert.equal(C.ev("gananciaDeQuincena('2026-11-17')"), 196000);
    assert.equal(C.ev("gananciaDeQuincena('2026-12-15')"), 0);
    assert.equal(C.ev('gananciaPorProrrogas()'), 196000);
    assert.equal(C.ev('nProrrogas(DB.prestamos[0])'), 1);
    assert.deepEqual(JSON.parse(C.ev("JSON.stringify(eventosDia('2026-12-01').pro.map(o=>o.pr))")),
                     [{ fecha: '2026-12-01', monto: 196000, nuevoCiclo: '2026-12-15' }]);
    assert.ok(JSON.parse(C.ev('JSON.stringify(quincenasRelevantes())')).includes('2026-11-17'));
  });

  test('el WhatsApp de la prórroga dice lo que costó y lo que vale la cuota en su fecha nueva', () => {
    const C = conProrroga();
    const msg = C.ev("aplicarVars(PLANTILLAS_DEF.prorroga.m,DB.prestamos[0],DB.socios[0],'',varsDePlantilla(DB.prestamos[0],'prorroga'))");
    assert.match(msg, /ya registramos tu prórroga de \$196\.000/);
    assert.match(msg, /Tu pago de \$540\.000 pasa tranquilo para la quincena del 15 de dic de 2026/);
    assert.ok(!/\{[a-z_]+\}/.test(msg), 'quedó una llave sin llenar: ' + msg);
  });

  test('el cobro siguiente es el de la cuota 1 en su fecha nueva, y ofrece la segunda prórroga', () => {
    const C = conProrroga('2026-12-15T10:00:00');
    abrirCobro(C, '2026-12-15');
    assert.deepEqual(boton(C), { txt: '✓ Pagó la cuota 1 ($540.000)', listo: true });
    assert.match(html(C, 'pgAccion'), /↻ Prórroga de la cuota 1 \(\$140\.000\) · ajustable/);
    C.ev("modoProrrogaCuota('p1')");
    assert.match(html(C, 'pgCalc'), /Prórroga 2 de 2 · la última/);
    assert.equal(valor(C, 'pgProFecha'), '2026-12-31');
  });
});

/* ========================================================================
   EL CELULAR DE JOAN (panel/espejo.html): la prórroga de una cuota se anota en
   el computador; el celular la muestra, la cuenta y cobra lo que sigue.
   ======================================================================== */
describe('en el celular: la muestra, la cuenta y cobra la cuota en su fecha nueva', () => {
  function celular(ahora, p) {
    return abrirEspejo({ cartera: cartera([p]), ahora });
  }
  function prorrogado() { const p = credito(); prorrogar(p, '2026-12-01', 196000); return p; }

  test('la ficha dice dónde se anota la prórroga, y ya no que el crédito a cuotas no se prorroga', () => {
    const e = celular('2026-11-20T10:30:00', credito());
    e.ev("SEL.creditoId = 'p1'");
    const t = plano(e.ev('vistaCredito()'));
    assert.match(t, /La prórroga de una cuota, el abono a una cuota y «pagar todo» se anotan desde el computador/);
    assert.ok(!/no se prorroga/i.test(t));
  });

  test('con la prórroga ya anotada: la cuota 1 con su fecha nueva y, debajo, de cuál a cuál pasó', () => {
    const e = celular('2026-12-01T10:30:00', prorrogado());
    e.ev("SEL.creditoId = 'p1'");
    const t = plano(e.ev('vistaCredito()'));
    assert.match(t, /Cuota 1 · 15 de dic de 2026 \(20%\) \$540\.000 ↻ prórroga del 01 de dic de 2026 pasó del 17 de nov de 2026 al 15 de dic de 2026 \$196\.000/);
    assert.match(t, /Cuota 2 · 30 de dic de 2026 \(25%\) \$375\.000/);
    assert.ok(!/Cuota 3/.test(t));
  });

  test('su tablero cuenta lo mismo que el computador, y «Lo que registraste hoy» la nombra', () => {
    const e = celular('2026-12-01T10:30:00', prorrogado());
    assert.equal(e.ev("gananciaDeQuincena('2026-11-17')"), 196000);
    const hoy = plano(e.ev('vistaQuincena()'));
    assert.match(hoy, /Prórroga · Marcela Quintero pasa al 15 de dic de 2026 \$196\.000/);
    assert.match(hoy, /Ganancia registrada hoy \$196\.000/);
  });

  test('en «Lo que registraste hoy» va la ganancia: lo que bajó el capital no se cuenta como ganado', () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 300000);
    const hoy = plano(celular('2026-12-01T10:30:00', p).ev('vistaQuincena()'));
    assert.match(hoy, /Ganancia registrada hoy \$196\.000/);
  });

  test('cobra la cuota prorrogada con la cuenta nueva: 540.000 el 15-dic', () => {
    const e = celular('2026-12-15T10:30:00', prorrogado());
    e.ev("cobrar('p1', '2026-12-15')");
    const q = e.json('DB.prestamos[0]');
    assert.equal(q.planPagos.cuotas[0].pagado, true);
    assert.equal(q.planPagos.cuotas[0].fechaPagado, '2026-12-15');
    assert.equal(q.cicloActual, '2026-12-30');
    assert.equal(P.capitalActual(q), 300000);
    assert.equal(P.gananciaCobrada(q), 336000);
    assert.equal(q.planPagos.prorrogas.length, 1, 'cobrar la cuota no toca la quincena que la prórroga cerró');
  });

  test('el mensaje de la prórroga sale con las mismas dos cifras del computador', () => {
    const e = celular('2026-12-01T10:30:00', prorrogado());
    e.ev("DB.plantillas = { prorroga: 'Listo {nombre}, ya registramos tu prórroga de {prorroga}. Tu pago de {saldo} pasa para el {fecha_pago}.' }");
    const msg = e.ev("textoPlantilla(DB.prestamos[0], DB.socios[0], 'prorroga')");
    assert.equal(msg, 'Listo Marcela, ya registramos tu prórroga de $196.000. Tu pago de $540.000 pasa para el 15 de dic de 2026.');
  });

  test('la tarjeta del choque entre aparatos distingue un plan con prórroga de uno sin ella', () => {
    const p = prorrogado();
    const e = celular('2026-12-01T10:30:00', p);
    const con = e.ev('resumenDelPlan(DB.prestamos[0].planPagos)');
    const sin = e.ev('resumenDelPlan(' + JSON.stringify(credito().planPagos) + ')');
    assert.match(con, /1 prórroga de cuota/);
    assert.match(con, /último cambio \(01 de dic de 2026\): cuota 1 prorrogada del 17 de nov de 2026 al 15 de dic de 2026/);
    assert.ok(!/prórroga/.test(sin));
    assert.notEqual(con, sin);
  });
});

/* ========================================================================
   LA APP DEL CLIENTE (app/socio.html), con el paquete que arma el puente.
   ======================================================================== */
async function appDelCliente(prestamos, dia) {
  const db = cartera(prestamos);
  const paquete = P.migrarSocio(db, db.socios[0], dia);
  const ahora = new Date(dia + 'T10:30:00').getTime();
  const sesion = JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: ahora + 3600000,
    celular: '3115550101', paquete: { nombre: 'Marcela Quintero', datos: paquete,
      actualizado_en: dia + 'T10:00:00Z', origen: 'nube', cedula: '3115550101' } });
  const A = abrirSocio({ local: { socio_cuenta: sesion }, ahora });
  await asentar(16);
  assert.ok(A.visible('pCuenta'), 'la app no abrió la cuenta: la prueba no estaría mirando nada');
  return { A, inicio: () => plano(A.elem('cuerpo').innerHTML) };
}
const icsPlano = s => String(s).replace(/\r\n /g, '').replace(/\\([,;])/g, '$1');

describe('en la app del cliente: ya no le dice que su cuota no se prorroga', () => {

  test('la salida de una cuota: abonar o pedir la prórroga, las dos con «escríbenos»', async () => {
    const { A, inicio } = await appDelCliente([credito()], '2026-11-10');
    const frase = /Esta es una cuota de tu crédito a cuotas\. Si ese día no te alcanza, escríbenos antes: puedes abonar lo que tengas a la cuota \(lo que falte sigue en la misma fecha, con recargo solo sobre el capital que te falte\) o pedir una prórroga de la cuota, que tiene costo y te lo decimos en pesos antes\./;
    assert.match(inicio(), frase);
    assert.match(icsPlano(A.ev('armarICS(S.activo)')), frase);
    assert.equal(A.ev('salidasDelCredito(S.activo).prorroga_cuota'), true);
    assert.ok(!/no se prorroga/i.test(inicio()));
  });

  test('las reglas del crédito a cuotas dicen lo mismo que el punto 5 de los términos, en pesos y sin porcentajes', async () => {
    const { A } = await appDelCliente([credito()], '2026-11-10');
    const reglas = plano(A.ev('bloqueCreditoACuotas()'));
    assert.match(reglas, /Si no te alcanza, escríbenos antes\./);
    assert.match(reglas, /pedir una prórroga de la cuota: pagas el costo de ese periodo —más el recargo, si ya venías con atraso— y su capital pasa a una nueva fecha; las cuotas que siguen se corren los mismos días/);
    assert.match(reglas, /Son hasta dos prórrogas por crédito, y cuánto cuesta te lo decimos en pesos antes/);
    assert.ok(!/No se prorroga/.test(reglas));
    assert.equal(reglas.match(/\d\s?%/), null, 'la clienta no ve porcentajes');
    /* Y el tope que dice la app es el del motor, no un número escrito aquí. */
    assert.equal(M.prorrogasPermitidas('hierro'), 2);
  });

  test('con la cuota prorrogada: «Tus cuotas» lo dice, con la fecha vieja y la nueva', async () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    const { A, inicio } = await appDelCliente([p], '2026-12-01');
    const t = inicio();
    assert.match(t, /Cuota 1 · 15 dic 2026[^$]*pendiente\s+prorrogada: era el 17 nov 2026 y pasó al 15 dic 2026\s+\$540\.000/);
    assert.match(t, /Cuota 2 · 30 dic 2026[^$]*pendiente\s+\$375\.000/);
    assert.equal((t.match(/prorrogada:/g) || []).length, 1, 'solo la cuota 1 se prorrogó');
    assert.equal(A.ev('salidasDelCredito(S.activo).prorrogas_usadas'), 1);
    assert.equal(A.ev('salidasDelCredito(S.activo).prorroga_cuota'), true, 'le queda una');
  });

  test('con las dos usadas no se le ofrece una tercera: queda el abono', async () => {
    const p = credito();
    prorrogar(p, '2026-12-01', 196000);
    prorrogar(p, '2026-12-15', 140000);
    const { A, inicio } = await appDelCliente([p], '2026-12-15');
    assert.equal(A.ev('salidasDelCredito(S.activo).prorroga_cuota'), false);
    const t = inicio();
    assert.match(t, /Esta es una cuota de tu crédito a cuotas, y ya usaste tus 2 prórrogas de este crédito\. Si ese día no te alcanza, escríbenos: puedes abonar lo que tengas a la cuota/);
    assert.ok(!/pedir una prórroga de la cuota, que tiene costo/.test(t));
    assert.equal((t.match(/prorrogada:/g) || []).length, 2);
  });
});

/* ======================================================================== */
describe('al azar: la plata que entra es la que el puente dice que entró', () => {
  /* Las pruebas de arriba amarran casos elegidos a mano. Esta arma créditos
     distintos (2 a 4 cuotas, otros capitales, otros porcentajes) y les hace,
     en desorden, lo que pasa en una quincena cualquiera: abonar a la cuota,
     prorrogarla —con el precio justo, con menos, con más, gratis, con otra
     fecha—, cobrarla y «pagó todo». Con semilla fija: si falla, falla igual
     mañana. Después de cada paso tiene que seguir siendo verdad que:
       · lo que entró es exactamente ganancia + capital recuperado;
       · las cuotas sin pagar deben el capital que el crédito debe;
       · lo cobrado, repartido por quincenas, suma lo cobrado en total;
       · la garantía no baja ni pasa de lo cobrado;
       · la lista de cuotas no cambia de largo ni de números, y no hay más de
         dos prórrogas;
       · y, hecha por fuera del puente, la cuenta de la quincena nueva: su %
         sobre TODO lo que el crédito debe al empezarla. Las otras cuentas se
         creen entre sí: sin esta, cobrar de menos una cuota prorrogada no la
         notaba ninguna. */
  test('300 créditos con abonos, prórrogas, cierres y «pagó todo» en desorden', () => {
    let semilla = 20261221;
    const azar = () => { semilla = (semilla * 1664525 + 1013904223) >>> 0; return semilla / 4294967296; };
    const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
    const mas = (iso, d) => M.iso(M.sumarDias(M.aFechaLocal(iso), d));
    const hechos = { prorrogas: 0, abonos: 0, cierres: 0, todo: 0, pagados: 0 };
    for (let e = 0; e < 300; e++) {
      const nC = entre(2, 4), des = mas('2026-10-01', entre(0, 40)), total = entre(3, 30) * 50000;
      let resto = total;
      const filas = [];
      for (let k = 1; k <= nC; k++) {
        const cap = k === nC ? resto
          : Math.max(50000, Math.round(resto / (nC - k + 1) / 10000) * 10000 + entre(-2, 2) * 10000);
        const capital = Math.min(cap, resto - (nC - k) * 10000);
        resto -= capital;
        filas.push({ fecha: mas(des, 15 * k), pct: [10, 15, 20, 25][entre(0, 3)], capital });
      }
      const p = credito({ capital: total, costoPct: filas[0].pct, fechaDesembolso: des, cicloActual: filas[0].fecha,
        planPagos: P.planPagosDeAlta(M.construirPlanACuotas(total, filas, { fechaDesembolso: des })) });
      let dia = mas(des, entre(1, 20)), entro = 0, perdonado = 0, garantia = 0;
      const cuadra = que => {
        const donde = 'crédito ' + e + ', ' + que + ' el ' + dia;
        assert.equal(Math.round(P.gananciaCobrada(p) + P.capitalRecuperadoDe(p)), entro, donde + ': lo que entró');
        if (!p.pagado) {
          assert.equal(P.cuotasPlan(p).reduce((t, q) => q.pagado ? t : t + Math.max(0, q.capital - P.pagadoDeCuota(p, q).capital), 0),
                       P.capitalActual(p), donde + ': el capital de las cuotas');
          assert.ok(P.saldoDelPlan(p) >= 0, donde + ': el saldo');
        }
        const quincenas = Array.from(new Set(P.filasPlan(p).map(f => P.quincenaDe(f.fecha))));
        assert.equal(Math.round(quincenas.reduce((t, q) => t + P.cobradoDelPlanEnQuincena(p, q), 0)),
                     Math.round(P.costoCobradoPlan(p)), donde + ': lo cobrado por quincenas');
        const g = P.garantiaGanadaCredito(p);
        assert.ok(g >= garantia && g <= Math.round(P.gananciaCobrada(p)), donde + ': la garantía (' + garantia + ' → ' + g + ')');
        garantia = g;
        P.filasPlan(p).forEach(f => ['capital', 'costo', 'total'].forEach(k =>
          assert.ok(Number.isFinite(f[k]) && f[k] >= 0, donde + ': la fila ' + f.n + ' tiene ' + k + ' = ' + f[k])));
        assert.deepEqual(P.cuotasPlan(p).map(q => q.n), filas.map((_, i) => i + 1), donde + ': la lista de cuotas');
        assert.ok(P.prorrogasDelPlan(p).length <= 2, donde + ': más de dos prórrogas');
        const db = cartera([p]);
        assert.ok(P.migrarSocio(db, db.socios[0], dia).garantia, donde + ': el paquete de la app');
      };
      /* Una reja es una respuesta válida; «no cuadra» o un error, no. */
      const reja = r => assert.ok(r.detalle && r.motivo !== 'error' && r.motivo !== 'no_cuadra',
        'crédito ' + e + ' el ' + dia + ': ' + r.motivo + ' · ' + r.detalle);
      const cerrar = () => {
        const r = P.cierreDeCuota(p, dia);
        if (!r.ok) { reja(r); return false; }
        Object.assign(P.cuotasPlan(p).find(c => c.n === r.registros.cuota.n), r.registros.cuota);
        if (r.registros.abono) p.abonosCapital.push(r.registros.abono);
        if (r.registros.cicloActual) p.cicloActual = r.registros.cicloActual;
        if (r.registros.credito) Object.assign(p, r.registros.credito);
        entro += r.total; hechos.cierres++;
        return true;
      };
      for (let paso = entre(2, 9); paso > 0 && !p.pagado; paso--) {
        const tiro = azar();
        if (tiro < 0.30) {
          const monto = entre(1, 60) * 5000, r = P.abonoACuota(p, dia, monto);
          if (r.ok) { p.abonosCapital.push(r.registros.abono); entro += monto; hechos.abonos++; cuadra('abono de ' + monto); }
          else reja(r);
        } else if (tiro < 0.72) {
          const antes = pregunta(p, dia, 0, { motivo: 'x' }), precio = antes.debe ? antes.debe.total : 0, modo = azar();
          const monto = modo < 0.45 ? precio : modo < 0.7 ? Math.round(precio * azar() / 1000) * 1000
            : modo < 0.9 ? precio + entre(1, 40) * 5000 : 0;
          const o = { motivo: 'prueba al azar', sobre: azar() < 0.5 ? 'costo' : 'mora' };
          if (azar() < 0.3) o.fechaNueva = mas(dia, entre(1, 40));
          const r = pregunta(p, dia, monto, o);
          if (!r.ok) { reja(r); } else {
            guardar(p, r);
            entro += monto; perdonado += r.perdona.total; hechos.prorrogas++;
            const donde = 'crédito ' + e + ', prórroga de ' + monto + ' (precio ' + precio + ') el ' + dia;
            assert.equal(r.aplica.mora + r.aplica.costo + r.aplica.capital, monto, donde + ': el reparto');
            if (monto <= r.debe.total) assert.equal(r.aplica.mora + r.aplica.costo + r.perdona.total, r.debe.total, donde + ': el precio');
            const viva = P.cuotasPlan(p).find(c => c.n === r.n), cobra = P.liquidarCiclo(p, r.fecha_nueva);
            assert.deepEqual([cobra.capital, cobra.costo, cobra.recargo_mora],
                             [viva.capital, M.calcularCosto(P.capitalActual(p), viva.pct / 100), 0],
                             donde + ': lo que cobra en su fecha nueva (' + viva.pct + '% de ' + P.capitalActual(p) + ')');
            cuadra('prórroga de ' + monto);
          }
        } else if (tiro < 0.92) {
          if (cerrar()) cuadra('cierre de cuota');
        } else {
          const r = P.liquidarSaldoPlan(p, dia);
          if (r && r.registros) {
            r.registros.cuotas.forEach(x => Object.assign(P.cuotasPlan(p).find(c => c.n === x.n), x));
            r.registros.abonos.forEach(a => p.abonosCapital.push(a));
            Object.assign(p, r.registros.credito);
            entro += r.total; hechos.todo++; cuadra('pagó todo (' + r.total + ')');
          }
        }
        dia = mas(dia, entre(0, 18));
      }
      /* Al final se cobra lo que falte, cuota por cuota: nada queda debiendo. */
      for (let i = 0; i < 40 && !p.pagado; i++) { if (cerrar()) cuadra('cierre final'); else dia = mas(dia, 5); }
      assert.equal(p.pagado, true, 'crédito ' + e + ': no se pudo terminar de cobrar');
      assert.equal(P.capitalRecuperadoDe(p), total, 'crédito ' + e + ': el capital que volvió');
      assert.equal((p.condonaciones || []).reduce((t, c) => t + (c.costo || 0) + (c.mora || 0), 0), perdonado,
                   'crédito ' + e + ': los descuentos guardados');
      hechos.pagados++;
    }
    /* Que el azar sí haya pasado por todo: si un cambio volviera imposible la
       prórroga, esta prueba seguiría verde sin probar nada. */
    assert.ok(hechos.prorrogas >= 200 && hechos.abonos >= 150 && hechos.cierres >= 400 && hechos.todo >= 50,
              'el azar no pasó por todo: ' + JSON.stringify(hechos));
    assert.equal(hechos.pagados, 300);
  });
});
