/* ============================================================================
 * PAGAR CON UN ENLACE, EN LA APP DEL CLIENTE — 24 de diciembre de 2026
 *
 *   node --test pruebas/enlace-de-pago.test.js
 *
 * Arranca app/socio.html entera (banco-socio.js) con el paquete que arma de verdad
 * el puente y una nube de mentira. Qué se cuida, en orden de plata:
 *
 *   · que solo se abra una página de TumiPay;
 *   · que no se muestre un enlace por otro valor, vencido, o que ya se pagó;
 *   · que quien avisó que pagó no vuelva a ver el botón de pagar;
 *   · que la app nunca diga que recibió un pago: no lo sabe;
 *   · 30-dic-2026 — que el botón diga «Pagar» siempre, tenga o no su enlace puesto, que el
 *     cliente nunca lea la palabra «enlace», y que a quien le toque esperar se le diga;
 *   · que con «Ver como» no se le escriba a nadie, y que sin el botón que cobra solo,
 *     sin señal o con un paquete viejo la app sea la de siempre.
 *
 * Gente, créditos y enlaces inventados.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const X = require('../app/enlace-de-pago.js');
const { abrirSocio } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');

const CEL = '3001112233', MIN = 60000, HORA = 60 * MIN, DIA = 24 * HORA;
const URL1 = 'https://link.topup.com.co/payments/main?s=abc123', URL2 = 'https://link.topup.com.co/payments/main?s=xyz789';
const plano = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/* ======================================================= el enlace, solo */
describe('el enlace', () => {
  test('acepta el de TumiPay, solo o dentro de un texto copiado', () => {
    for (const t of [URL1, '  ' + URL1 + '\n', 'Paga aquí: ' + URL1, 'https://pagos.tumipay.co/abc', 'https://tumipay.com/p/abc', 'https://topup.com.co/x/1']) assert.equal(X.revisar(t).ok, true, t);
    assert.equal(X.revisar('Paga aquí: ' + URL1).url, URL1);
  });
  test('no acepta otra casa, ni una que se le parece', () => {
    for (const t of ['https://otra.com/pago', 'https://topup.com.co.otra.com/p/1', 'https://mitopup.com.co/p/1', 'https://topup.com.co@otra.com/p/1', 'https://otra.com/?u=https://topup.com.co/p/1']) {
      assert.equal(X.revisar(t).ok, false, t); assert.equal(X.revisar(t).url, '', t);
    }
    assert.equal(X.revisar('https://otra.com/pago').motivo, 'otra_casa');
    assert.equal(X.revisar('https://otra.com/pago').casa, 'otra.com');
  });
  test('ni sin candado, ni con usuario o puerto, ni algo que no es un enlace, ni una página general', () => {
    assert.equal(X.revisar('').motivo, 'vacio');
    assert.equal(X.revisar('240000').motivo, 'no_es');
    assert.equal(X.revisar('javascript:alert(1)').motivo, 'no_es');
    assert.equal(X.revisar('http://link.topup.com.co/p/1').motivo, 'sin_candado');
    assert.equal(X.revisar('https://ana:clave@link.topup.com.co/p/1').motivo, 'no_es');
    assert.equal(X.revisar('https://link.topup.com.co:8443/p/1').motivo, 'no_es');
    for (const t of ['https://tumipay.co', 'https://tumipay.co/', 'https://www.tumipay.co/precios', 'https://docs.tumipay.co/pagos']) assert.equal(X.revisar(t).motivo, 'portada', t);
  });
  test('reconoce el de prueba', () => {
    assert.equal(X.revisar('https://link.uat.topup.com.co/payments/main?s=1').prueba, true);
    assert.equal(X.revisar(URL1).prueba, false);
  });
  test('lo que sale en un atributo no se puede salir de él', () => {
    const r = X.revisar('https://link.topup.com.co/p/1" onclick="alert(1)');
    assert.equal(r.url, 'https://link.topup.com.co/p/1');
  });
  test('cuándo se muestra: ni vencido, ni si ya no debe lo mismo', () => {
    const t = Date.parse('2026-12-28T15:00:00Z'), e = { url: URL1, monto: 240000, que: 'todo', debe: 240000, vence: '2026-12-29T02:45:00Z' };
    assert.equal(X.estado(null, 240000, t), 'no_hay');
    assert.equal(X.estado(e, 240000, t), 'sirve');
    assert.equal(X.estado(e, 242000, t), 'cambio');
    assert.equal(X.estado(e, 140000, t), 'cambio');
    assert.equal(X.estado(e, 240000, Date.parse(e.vence)), 'vencido');
    assert.equal(X.estado(Object.assign({}, e, { vence: 'mañana' }), 240000, t), 'vencido', 'una fecha que no se entiende no abre nada');
    assert.equal(X.estado(Object.assign({}, e, { url: 'https://otra.com/p' }), 240000, t), 'mal');
    assert.equal(X.estado(Object.assign({}, e, { monto: 0 }), 240000, t), 'mal');
  });
  test('el de una parte aguanta que crezca el recargo, pero no que deba menos', () => {
    const t = Date.parse('2026-12-28T15:00:00Z'), e = { url: URL1, monto: 100000, que: 'otro', debe: 242000, vence: '2026-12-30T15:00:00Z' };
    assert.equal(X.estado(e, 242000, t), 'sirve');
    assert.equal(X.estado(e, 244000, t), 'sirve');
    assert.equal(X.estado(e, 142000, t), 'cambio');
  });
  test('lo que escribe la app lo lee el CRM, y también lo que mandó una app de antes del 30-dic', () => {
    assert.equal(X.pide('$240.000', 'CR-0012'), 'Quiero pagar $240.000 de mi crédito CR-0012.');
    assert.equal(X.avisa('$240.000', 'CR-0012'), 'Ya pagué $240.000 de mi crédito CR-0012 por TumiPay.');
    assert.deepEqual(X.leer(X.pide('$240.000', 'CR-0012')), { que: 'pide', monto: 240000, credito: 'CR-0012' });
    assert.deepEqual(X.leer(X.avisa('$1.240.000', 'CR-0012')), { que: 'avisa', monto: 1240000, credito: 'CR-0012' });
    assert.deepEqual(X.leer('Quiero pagar $240.000 de mi crédito CR-0012. ¿Me mandan el enlace de pago?'), { que: 'pide', monto: 240000, credito: 'CR-0012' });
    assert.deepEqual(X.leer('Ya pagué $240.000 de mi crédito CR-0012 con el enlace de TumiPay.'), { que: 'avisa', monto: 240000, credito: 'CR-0012' });
    for (const t of ['', 'hola', 'Ya pagué', 'Quiero pagar $240.000 de mi crédito', 'x ' + X.pide('$1', 'CR-1'), 'Quiero pagar $240.000 de mi crédito CR-0012 mañana', 'Ya pagué $240.000 de mi crédito CR-0012.']) assert.equal(X.leer(t), null, t);
  });
  test('la hora es la de Colombia', () => {
    assert.equal(X.cuando('2026-12-29T02:45:00Z'), 'lun 28 dic, 9:45 p. m.');
    assert.equal(X.cuando('2026-12-28T17:05:00Z'), 'lun 28 dic, 12:05 p. m.');
    assert.equal(X.cuando('2026-12-28T05:00:00Z'), 'lun 28 dic, 12:00 a. m.');
    assert.equal(X.cuando('no'), '');
  });
});

/* ============================================================ el paquete */
const quincenal = extra => Object.assign({ id: 'q1', numero: 12, socioId: 's1', socioNombre: 'Ana Pérez', capital: 200000, costoPct: 20,
  fechaDesembolso: '2026-12-16', cicloActual: '2026-12-31', prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false }, extra || {});
function aCuotas(dias, extra) {
  const plan = M.construirPlanACuotas(480000, dias.map(f => ({ fecha: f, pct: 20 })), { fechaDesembolso: '2026-12-16' });
  return Object.assign({ id: 'c1', numero: 13, socioId: 's1', socioNombre: 'Ana Pérez', capital: 480000, costoPct: 20, fechaDesembolso: '2026-12-16',
    cicloActual: dias[0], prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, planPagos: P.planPagosDeAlta(plan) }, extra || {});
}
const cartera = (prestamos, config) => ({ config: Object.assign({ negocio: 'Tu Garantía' }, config || {}), prestamos, respaldados: [],
  socios: [{ id: 's1', numero: 1, nombre: 'Ana Pérez', cedula: '52000111', telefono: CEL, whatsappIgual: true, gestiones: [], ajusteGarantia: 400000 }] });
/* Lo que hace panel/enlaces-pago-crm.js al ponerlo. */
const ponerle = (p, ahora, extra) => Object.assign(p, { enlacePago: Object.assign({ url: URL1, que: 'todo', debe: P.liquidarCiclo(p, new Date(ahora - 5 * HORA).toISOString().slice(0, 10)).total_a_pagar,
  recibido: P.recibidoDelCredito(p), puesto: new Date(ahora).toISOString(), vence: new Date(ahora + 12 * HORA - 15 * MIN).toISOString() }, extra || {}) });

describe('el paquete', () => {
  const T = Date.parse('2026-12-28T15:00:00Z');
  const suyo = (p, config, dia) => { const db = cartera([p], config), d = P.migrarSocio(db, db.socios[0], dia || '2026-12-28'); return { c: d.creditos[0], n: d.negocio }; };
  test('lleva el enlace, y nada más que lo que la app necesita', () => {
    const p = ponerle(quincenal(), T); p.enlacePago.monto = 240000;
    assert.deepEqual(suyo(p).c.enlace_pago, { url: URL1, monto: 240000, que: 'todo', debe: 240000, vence: p.enlacePago.vence });
    assert.equal(suyo(quincenal()).c.enlace_pago, null);
  });
  test('después de anotarle un pago, no viaja más', () => {
    const p = ponerle(quincenal(), T, { monto: 40000, que: 'prorroga' });
    assert.ok(suyo(p).c.enlace_pago);
    /* La prórroga deja la misma deuda en el corte siguiente: mirar cuánto debe no alcanza. */
    p.prorrogas = [{ fecha: '2026-12-29', monto: 40000, ciclo: '2026-12-31', nuevoCiclo: '2027-01-15' }]; p.cicloActual = '2027-01-15';
    assert.equal(suyo(p, null, '2026-12-30').c.total_hoy, 240000);
    assert.equal(suyo(p, null, '2026-12-30').c.enlace_pago, null);
  });
  test('ni pagado, ni quitado', () => {
    const p = ponerle(quincenal(), T, { monto: 240000 });
    assert.equal(suyo(Object.assign({}, p, { pagado: true, fechaPagado: '2026-12-28', gananciaPago: 40000, cicloPago: '2026-12-31' })).c.enlace_pago, null);
    assert.equal(suyo(Object.assign({}, p, { enlacePago: { quitado: true, puesto: p.enlacePago.puesto } })).c.enlace_pago, null);
  });
  test('dice si lo puede pedir: sí, mientras Joan no lo apague', () => {
    assert.equal(suyo(quincenal()).n.pide_enlace, true);
    assert.equal(suyo(quincenal(), { pideEnlace: true }).n.pide_enlace, true);
    assert.equal(suyo(quincenal(), { pideEnlace: false }).n.pide_enlace, false);
  });
});

/* ================================================================ la app */
function nube(opc) {
  const n = Object.assign({ dia: '2026-12-28', chats: [], cuentas: 0, sinSenal: false, escribe: { ok: true }, automatico: false }, opc);
  n.reloj = { ahora: Date.parse(n.dia + 'T15:00:00Z') };
  n.reloj.red = (url, cuerpo) => {
    if (n.sinSenal) return null;
    const fn = (/\/rpc\/([a-z_]+)$/.exec(url) || [])[1] || url;
    if (fn === 'mi_cuenta') { n.cuentas++; const r = () => ({ status: 200, cuerpo: { ok: true, vinculada: true, nombre: 'Ana Pérez', datos: n.paquete(), actualizado_en: new Date(n.reloj.ahora).toISOString() } }); return n.lenta ? n.lenta.then(r) : r(); }
    if (fn === 'pagos_de_mi_cuenta') return { status: 200, cuerpo: { ok: true, encendido: n.automatico, pruebas: false, minimo: 20000, maximo: 2000000, medios: [{ hasta: null, orden: ['BREB'] }], pide_correo: false, movimientos: [] } };
    if (fn === 'chat_escribir_sesion') { n.chats.push(cuerpo); const r = { status: 200, cuerpo: n.escribe }; return n.tranca ? n.tranca.then(() => r) : r; }
    return { status: 404, cuerpo: { message: 'no existe' } };
  };
  return n;
}
/** Lo que va dentro del <div id="…"> de una página en texto. */
function dentroDe(h, id) {
  const i = h.indexOf('id="' + id + '">'); if (i < 0) return '';
  const desde = i + id.length + 6, re = /<(\/?)div\b[^>]*>/g; re.lastIndex = desde;
  let hondo = 1, m;
  while ((m = re.exec(h))) { hondo += m[1] ? -1 : 1; if (!hondo) return h.slice(desde, m.index); }
  return h.slice(desde);
}
async function abrir(prestamos, opc) {
  const n = nube(opc);
  n.db = cartera(prestamos, opc && opc.config);
  n.hoy = () => new Date(n.reloj.ahora - 5 * HORA).toISOString().slice(0, 10);
  n.paquete = () => { const d = JSON.parse(JSON.stringify(P.migrarSocio(n.db, n.db.socios[0], n.hoy()))); if (n.tocar) n.tocar(d); return d; };
  n.reloj.local = Object.assign({ socio_cuenta: JSON.stringify({ access_token: 'sesion-de-ana', refresh_token: 'r', expira_en: n.reloj.ahora + 9 * DIA, celular: CEL }) }, n.local || {});
  if (n.sin) n.reloj.sin = n.sin;
  const A = abrirSocio(n.reloj);
  await asentar(24);
  /* El banco no mete en el documento lo que se pinta con innerHTML. Aquí sí: cuando la
     página se pinta entera, cada caja del enlace queda con lo que trae escrito. */
  const cuerpo = A.elem('cuerpo'); let pagina = cuerpo.innerHTML;
  Object.defineProperty(cuerpo, 'innerHTML', { get: () => pagina, set: v => {
    pagina = String(v);
    Object.keys(A.elems).filter(id => /^epCaja-/.test(id)).forEach(id => { A.elems[id].innerHTML = dentroDe(pagina, id); });
  } });
  const caja = cod => A.elem('epCaja-' + (cod || 'CR-0012'));
  return Object.assign(A, { n,
    texto: () => plano(A.elem('cuerpo').innerHTML), cuerpo: () => String(A.elem('cuerpo').innerHTML),
    caja: cod => plano(caja(cod).innerHTML),
    cajaHtml: cod => String(A.ev('EP.html(' + JSON.stringify(cod || 'CR-0012') + ')')),
    toca: async que => { const r = A.ev('EP.' + que); await asentar(16); return r; },
    /* Sale de la app y vuelve. */
    vuelve: async ms => { A.ctx.document.hidden = true; A.dispararDoc('visibilitychange'); n.reloj.ahora += ms; A.ctx.document.hidden = false; A.dispararDoc('visibilitychange'); await asentar(24); },
    late: async ms => { n.reloj.ahora += ms; A.intervalos.filter(r => r.vivo && r.ms === ms).forEach(r => r.fn()); await asentar(24); }
  });
}
const T0 = Date.parse('2026-12-28T15:00:00Z');
const COMO = 'Con Bre-B desde tu banco o Nequi, o con otro medio', ALISTANDO = /Te estamos alistando la página de pago/;
/* El enlace es cosa de Joan: el cliente paga. */
const sinEnlace = (A, cuando) => assert.doesNotMatch(A.caja() + ' ' + (A.ev("PANTALLA === 'pagar_enlace'") ? A.texto() : '') + ' ' + A.n.chats.map(c => c.p_texto).join(' '), /enlace/i, cuando || '');

describe('«Pagar crédito», con la página de pago puesta', () => {
  test('sale en Inicio, debajo de la cifra grande', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    assert.match(A.texto(), /Este corte tienes que pagar \$240\.000 .*Pagar crédito/);
    assert.equal(A.caja(), 'Pagar crédito ' + COMO);
    assert.match(A.cuerpo(), /id="epCaja-CR-0012"/); assert.match(A.cajaHtml(), /onclick="EP\.pagar\('CR-0012'\)"/);
    sinEnlace(A);
  });
  test('la pantalla abre la página de TumiPay en otra pestaña, y no dice que recibió nada', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    await A.toca("pagar('CR-0012')");
    const h = A.cuerpo(), a = /<a [^>]*href="([^"]+)"[^>]*>Pagar \$240\.000<\/a>/.exec(h);
    assert.equal(a[1], URL1);
    assert.match(a[0], /target="_blank"/); assert.match(a[0], /rel="noopener noreferrer"/);
    assert.match(A.texto(), /^‹ Pagar crédito Vas a pagar \$240\.000 Es todo lo que debes hoy\. Pagar \$240\.000 Vale hasta el lun 28 dic, 9:45 p\. m\./);
    assert.match(A.texto(), /Toca «Pagar \$240\.000»: se abre la página de TumiPay\./);
    assert.deepEqual(A.n.chats, [], 'con la página lista no se le escribe a nadie');
    assert.doesNotMatch(A.texto(), /recibimos|recibido|confirmado/i);
    assert.doesNotMatch(A.texto(), /%/);
    assert.doesNotMatch(A.texto(), ALISTANDO); sinEnlace(A);
  });
  test('«Ya pagué» le avisa a Joan una sola vez, y el botón de pagar se va', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    await A.toca("abrir('CR-0012')");
    A.ev('EP.yaPague()'); A.ev('EP.yaPague()'); await asentar(16);
    assert.deepEqual(A.n.chats, [{ p_canal: 'servicio', p_texto: 'Ya pagué $240.000 de mi crédito CR-0012 por TumiPay.' }]);
    assert.match(A.texto(), /Gracias por avisar/);
    assert.doesNotMatch(A.texto(), /recibimos|recibido/i);
    await A.toca('volver()');
    assert.match(A.caja(), /^Nos avisaste que pagaste \$240\.000\. Fue el lun 28 dic, 10:00 a\. m\. Miramos que haya llegado.* Ver otra vez la página de pago$/);
    assert.doesNotMatch(A.caja(), /Pagar crédito/); sinEnlace(A);
  });
  test('si el aviso no llega, se dice, y no se da por avisado', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })], { escribe: { ok: false, motivo: 'demasiados mensajes seguidos' } });
    await A.toca("abrir('CR-0012')"); await A.toca('yaPague()');
    assert.match(A.texto(), /No pudimos mandarlo: demasiados mensajes seguidos/);
    await A.toca('volver()');
    assert.match(A.caja(), /^Pagar crédito/);
  });
  test('sin señal tampoco', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    await A.toca("abrir('CR-0012')"); A.n.sinSenal = true; await A.toca('yaPague()');
    assert.match(A.texto(), /No pudimos mandarlo\. Revisa tu internet/);
    assert.deepEqual(JSON.parse(A.local.d['tg_enlace_pago_' + CEL] || '{}'), {});
  });
  test('avisado, el botón vuelve cuando su cuenta cambia, cuando Joan pone otro enlace o a los tres días', async () => {
    const avisado = async tocar => {
      const p = ponerle(quincenal(), T0, { monto: 240000, vence: new Date(T0 + 7 * DIA).toISOString() });
      const A = await abrir([p]);
      await A.toca("abrir('CR-0012')"); await A.toca('yaPague()'); await A.toca('volver()');
      await tocar(A, p); return A.caja();
    };
    assert.match(await avisado(async A => { await A.vuelve(2 * HORA); }), /^Nos avisaste/);
    assert.match(await avisado(async (A, p) => { ponerle(p, T0 + HORA, { url: URL2, monto: 240000 }); await A.vuelve(2 * HORA); }), /^Pagar crédito/);
    /* El reloj solo, sin tocar la nube, y el mismo día de recargo: el corte es el 31. */
    assert.match(await avisado(async A => { await A.vuelve(3 * DIA + HORA); }), /^Pagar crédito/);
  });
  test('el pago que Joan ya anotó se ve al volver, sin cerrar la app', async () => {
    const p = ponerle(quincenal(), T0, { monto: 240000 }), A = await abrir([p]);
    await A.toca("abrir('CR-0012')"); await A.toca('yaPague()'); await A.toca('volver()');
    Object.assign(p, { pagado: true, fechaPagado: '2026-12-28', gananciaPago: 40000, cicloPago: '2026-12-31' });
    await A.vuelve(10 * MIN);
    assert.equal(A.n.cuentas, 3, 'la mira, y como cambió la vuelve a pedir entera');
    assert.doesNotMatch(A.texto(), /Pagar crédito|Nos avisaste/);
  });
  test('vencida, o si ya no debe lo mismo, el botón no la abre: pide otra', async () => {
    const vencido = await abrir([ponerle(quincenal(), T0 - 13 * HORA, { monto: 240000 })]);
    assert.equal(vencido.caja(), 'Pagar crédito ' + COMO);
    assert.equal(vencido.ev("EP.abrir('CR-0012')"), false);
    /* Puesto un día antes, con un día menos de recargo. */
    const p = ponerle(quincenal({ fechaDesembolso: '2026-12-01', cicloActual: '2026-12-15' }), T0 - DIA, { vence: new Date(T0 + DIA).toISOString() });
    p.enlacePago.monto = p.enlacePago.debe;
    const mora = await abrir([p]);
    for (const A of [vencido, mora]) {
      await A.toca("pagar('CR-0012')");
      assert.match(A.texto(), ALISTANDO); assert.doesNotMatch(A.cuerpo(), /topup\.com\.co/);
      assert.equal(A.n.chats.length, 1);
    }
  });
  test('si se vence con la pantalla abierta, al volver ya no se puede tocar', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    await A.toca("abrir('CR-0012')");
    assert.match(A.cuerpo(), /topup\.com\.co/);
    await A.vuelve(12 * HORA);
    assert.doesNotMatch(A.cuerpo(), /topup\.com\.co/);
  });
  test('por una parte, y por la prórroga, dice cuánto y qué es', async () => {
    const parte = await abrir([ponerle(quincenal(), T0, { monto: 100000, que: 'otro' })]);
    assert.equal(parte.caja(), 'Pagar $100.000 Es una parte: hoy debes $240.000.');
    const pr = await abrir([ponerle(quincenal(), T0, { monto: 40000, que: 'prorroga' })]);
    assert.equal(pr.caja(), 'Pagar $40.000 Es tu prórroga: lo demás pasa a la otra quincena, con su costo.');
    /* Quiso pagar todo y Joan le puso una parte: se dice que es una parte. */
    const p = quincenal(), A = await abrir([p]); await A.toca("pagar('CR-0012')"); await A.toca('volver()');
    ponerle(p, A.n.reloj.ahora, { monto: 100000, que: 'otro' }); await A.late(45000);
    assert.equal(A.caja(), 'Pagar $100.000 Es una parte: hoy debes $240.000.');
  });
  test('a cuotas, el botón dice cuál y cobra esa', async () => {
    const c = aCuotas(['2026-12-31', '2027-01-15']), debe = P.liquidarCiclo(c, '2026-12-28').total_a_pagar;
    const A = await abrir([ponerle(c, T0, { monto: debe })]);
    assert.equal(A.caja('CR-0013'), 'Pagar la cuota 1 ' + COMO);
    await A.toca("pagar('CR-0013')");
    assert.match(A.texto(), /Es tu cuota 1 de 2\./);
    assert.match(A.texto(), new RegExp('Vas a pagar \\' + '$' + debe.toLocaleString('es-CO')));
  });
  test('con un pago acordado, el botón no habla de cuotas: es lo que acordaron', async () => {
    const q = quincenal(), p = P.pactarProximoPago(cartera([q]), q, { fecha: '2027-01-08', monto: 250000 }, '2026-12-28').credito;
    const A = await abrir([ponerle(p, T0, { monto: 250000 })]);
    assert.equal(A.caja(), 'Pagar crédito ' + COMO);
    await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), /Vas a pagar \$250\.000 Es lo que acordamos\. Pagar \$250\.000/);
  });
  test('con dos créditos, cada uno el suyo', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 }), quincenal({ id: 'q2', numero: 15, capital: 100000, fechaDesembolso: '2026-12-17' })]);
    assert.match(A.caja('CR-0012'), /^Pagar crédito A /);
    assert.match(A.caja('CR-0015'), /^Pagar crédito B /);
    await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), /^‹ Pagar crédito A Vas a pagar \$240\.000 Es todo lo que debes hoy del crédito A\. Pagar \$240\.000/);
    await A.toca('volver()'); await A.toca("pagar('CR-0015')");
    assert.match(A.texto(), /^‹ Pagar crédito B Vas a pagar \$120\.000 Es todo lo que debes hoy del crédito B\. Te estamos alistando/);
    assert.deepEqual(A.n.chats.map(c => c.p_texto), ['Quiero pagar $120.000 de mi crédito CR-0015.']);
  });
  /* Con mala señal un mensaje tarda, y la persona no se queda quieta. */
  const trancada = A => { let suelta; A.n.tranca = new Promise(r => { suelta = r; }); return async () => { A.n.tranca = null; suelta(); await asentar(24); }; };
  test('lo que se avisa de un crédito no se le pega al otro, aunque vaya en camino', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 }), quincenal({ id: 'q2', numero: 15, capital: 100000, fechaDesembolso: '2026-12-17' })]);
    const suelta = trancada(A);
    await A.toca("pagar('CR-0012')"); A.ev('EP.yaPague()'); assert.match(A.texto(), /Avisando…/);
    await A.toca('volver()'); A.ev("EP.pagar('CR-0015')"); await asentar(16);
    assert.match(A.texto(), /^‹ Pagar crédito B Vas a pagar \$120\.000 .* Un momento…$/);
    await suelta();
    assert.match(A.texto(), /^‹ Pagar crédito B .*Te estamos alistando/); assert.doesNotMatch(A.texto(), /Gracias por avisar/);
    await A.toca('volver()');
    assert.match(A.caja('CR-0012'), /^Nos avisaste que pagaste \$240\.000/);
    assert.equal(A.caja('CR-0015'), 'Pagar crédito B Te estamos alistando la página de pago');
    assert.equal(A.n.chats.length, 2);
  });
  test('ni lo que falla: el error se queda en el crédito que falló', async () => {
    const A = await abrir([quincenal(), ponerle(quincenal({ id: 'q2', numero: 15, capital: 100000, fechaDesembolso: '2026-12-17' }), T0, { monto: 120000 })], { escribe: { ok: false, motivo: 'demasiados mensajes seguidos' } });
    const suelta = trancada(A);
    A.ev("EP.pagar('CR-0012')"); await asentar(16); await A.toca('volver()'); await A.toca("pagar('CR-0015')");
    assert.match(A.texto(), /^‹ Pagar crédito B .*Ya pagué/, 'el que ya tiene su página se abre aunque el otro vaya en camino');
    await suelta(); await A.toca('volver()'); await A.toca("pagar('CR-0015')");
    assert.doesNotMatch(A.texto(), /demasiados mensajes/); assert.match(A.cuerpo(), /onclick="EP\.yaPague\(\)">Ya pagué</, 'y su «Ya pagué» no quedó apagado');
  });
  test('si se devuelve a Inicio mientras el aviso va en camino, Inicio se entera cuando llega', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]), suelta = trancada(A);
    await A.toca("pagar('CR-0012')"); A.ev('EP.yaPague()'); await A.toca('volver()');
    assert.match(A.caja(), /^Pagar crédito/);
    await suelta();
    assert.match(A.caja(), /^Nos avisaste que pagaste \$240\.000/); assert.equal(A.ev('PANTALLA'), 'inicio');
  });
  test('si después de avisar se va por las pestañas de abajo, igual se entera cuando Joan lo anota', async () => {
    const p = ponerle(quincenal(), T0, { monto: 240000 }), A = await abrir([p]);
    await A.toca("pagar('CR-0012')"); await A.toca('yaPague()'); assert.match(A.texto(), /Gracias por avisar/);
    A.n.reloj.ahora += 5 * MIN; A.ev("irA('historial')"); A.ev("irA('inicio')"); await asentar(24);
    assert.match(A.caja(), /^Nos avisaste que pagaste/);
    Object.assign(p, { pagado: true, fechaPagado: '2026-12-28', gananciaPago: 40000, cicloPago: '2026-12-31' });
    await A.vuelve(5 * MIN);
    assert.equal(A.ev('PANTALLA'), 'inicio'); assert.doesNotMatch(A.texto(), /tienes que pagar|Nos avisaste/);
  });
  test('en «Gracias por avisar» no se le cambia la pantalla, y al volver a Inicio ya se ve lo que Joan anotó', async () => {
    const p = ponerle(quincenal(), T0, { monto: 240000 }), A = await abrir([p]);
    await A.toca("pagar('CR-0012')"); await A.toca('yaPague()');
    Object.assign(p, { pagado: true, fechaPagado: '2026-12-28', gananciaPago: 40000, cicloPago: '2026-12-31' });
    await A.vuelve(5 * MIN); assert.match(A.texto(), /Gracias por avisar/);
    await A.toca('volver()'); await asentar(24);
    assert.doesNotMatch(A.texto(), /tienes que pagar|Nos avisaste/);
  });
  test('ni aunque el reloj ya fuera a mirar cuando tocó «Ya pagué»', async () => {
    const p = ponerle(quincenal(), T0, { monto: 240000 }), A = await abrir([p]);
    await A.toca("pagar('CR-0012')");
    let suelta; A.n.lenta = new Promise(r => { suelta = r; });
    p.abonosCapital = [{ fecha: '2026-12-28', monto: 100000 }]; await A.vuelve(5 * MIN);
    await A.toca('yaPague()'); A.n.lenta = null; suelta(); await asentar(24);
    assert.match(A.texto(), /Gracias por avisar/);
    await A.toca('volver()'); await asentar(24);
    assert.doesNotMatch(A.texto(), /\$240\.000/, 'y en Inicio ya sale lo que debe ahora');
  });
  test('quien vuelve a abrirla después de avisar ve que ya avisó, antes del botón de pagar', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    await A.toca("pagar('CR-0012')"); await A.toca('yaPague()'); await A.toca('volver()'); await A.toca("abrir('CR-0012')");
    assert.match(A.texto(), /^‹ Pagar crédito Ya nos avisaste que pagaste\. Si fue así, no pagues otra vez\. Vas a pagar/);
  });
  test('si además vence una cuota del préstamo con garantía, el botón no promete pagarla', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    A.ev("S.respaldadoActivo = { cuotas: [{ n: 1, fecha: '2026-12-31', total: 90000 }], saldo_capital: 1 }");
    assert.equal(plano(A.cajaHtml()), 'Pagar crédito Son los $240.000 de tu crédito. La cuota de tu préstamo con garantía se paga aparte.');
    await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), /Vas a pagar \$240\.000 Es lo de tu crédito\. La cuota de tu préstamo con garantía se paga aparte: escríbenos por el chat\./);
    assert.doesNotMatch(A.texto(), /todo lo que debes/);
  });
  test('un enlace de otra parte metido en el paquete no se pinta', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000, url: 'https://otra.com/pago' })]);
    assert.equal(A.ev("EP.abrir('CR-0012')"), false);
    await A.toca("pagar('CR-0012')");
    assert.doesNotMatch(A.cuerpo() + A.cajaHtml(), /otra\.com/);
  });
});

describe('«Pagar crédito», cuando su página de pago todavía no está', () => {
  test('el botón es el mismo: un toque abre la pantalla, le avisa a Joan una sola vez y dice que toca esperar', async () => {
    const A = await abrir([quincenal()]);
    assert.equal(A.caja(), 'Pagar crédito ' + COMO); sinEnlace(A, 'antes');
    A.ev("EP.pagar('CR-0012')"); assert.match(A.texto(), /^‹ Pagar crédito Vas a pagar \$240\.000 Es todo lo que debes hoy\. Un momento…$/);
    A.ev("EP.pagar('CR-0012')"); await asentar(16);
    assert.deepEqual(A.n.chats, [{ p_canal: 'servicio', p_texto: 'Quiero pagar $240.000 de mi crédito CR-0012.' }]);
    assert.match(A.texto(), /^‹ Pagar crédito Vas a pagar \$240\.000 Es todo lo que debes hoy\. Te estamos alistando la página de pago\. La pone una persona y puede tardar un rato\. Sale aquí mismo: puedes cerrar la app y volver\. Esperando desde el lun 28 dic, 10:00 a\. m\. Mirar si ya está$/);
    assert.doesNotMatch(A.cuerpo(), /target="_blank"/, 'no hay nada que abrir todavía');
    sinEnlace(A, 'esperando');
    await A.toca('volver()');
    assert.equal(A.caja(), 'Pagar crédito Te estamos alistando la página de pago'); sinEnlace(A, 'de vuelta en Inicio');
    await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), ALISTANDO); assert.equal(A.n.chats.length, 1, 'tocarlo otra vez no le escribe otra vez');
  });
  test('cuando Joan la pone, la pantalla cambia sola y se queda en pagar', async () => {
    const p = quincenal(), A = await abrir([p]);
    await A.toca("pagar('CR-0012')");
    await A.late(45000);
    assert.match(A.texto(), ALISTANDO);
    ponerle(p, A.n.reloj.ahora, { monto: 240000 });
    await A.late(45000);
    assert.match(A.texto(), /^‹ Pagar crédito Vas a pagar \$240\.000 .* Pagar \$240\.000 Vale hasta/);
    const antes = A.n.cuentas; await A.late(45000);
    assert.equal(A.n.cuentas, antes, 'y deja de preguntar');
    await A.toca('volver()');
    assert.equal(A.caja(), 'Pagar crédito Ya está lista tu página de pago');
  });
  test('si estaba en Inicio, también se entera', async () => {
    const p = quincenal(), A = await abrir([p]);
    await A.toca("pagar('CR-0012')"); await A.toca('volver()');
    ponerle(p, A.n.reloj.ahora, { monto: 240000 });
    await A.late(45000);
    assert.equal(A.ev('PANTALLA'), 'inicio', 'a quien está en Inicio no se le cambia la pantalla');
    assert.equal(A.caja(), 'Pagar crédito Ya está lista tu página de pago');
  });
  test('si Joan ya se la había puesto y la app llevaba rato abierta, se abre sin pedir nada', async () => {
    const p = quincenal(), A = await abrir([p]);
    A.n.reloj.ahora += 5 * MIN; ponerle(p, A.n.reloj.ahora, { monto: 240000 });
    await A.toca("pagar('CR-0012')"); await asentar(24);
    assert.match(A.texto(), /Pagar \$240\.000 Vale hasta/);
    assert.deepEqual(A.n.chats, []);
  });
  test('y si lo que cambió fue la cuenta, avisa por lo que debe ahora', async () => {
    const p = quincenal(), A = await abrir([p]);
    A.n.reloj.ahora += 5 * MIN; p.abonosCapital = [{ fecha: '2026-12-28', monto: 100000 }];
    const debe = P.liquidarCiclo(p, '2026-12-28').total_a_pagar; assert.ok(debe < 240000);
    await A.toca("pagar('CR-0012')"); await asentar(24);
    assert.deepEqual(A.n.chats.map(c => c.p_texto), ['Quiero pagar $' + debe.toLocaleString('es-CO') + ' de mi crédito CR-0012.']);
    assert.match(A.texto(), ALISTANDO);
  });
  test('si mientras espera Joan le anota el pago, vuelve a Inicio y no pide nada por él', async () => {
    const p = quincenal(), A = await abrir([p]);
    await A.toca("pagar('CR-0012')");
    Object.assign(p, { pagado: true, fechaPagado: '2026-12-28', gananciaPago: 40000, cicloPago: '2026-12-31' });
    await A.late(45000);
    assert.equal(A.ev('PANTALLA'), 'inicio'); assert.doesNotMatch(A.texto(), /Pagar crédito/);
    assert.equal(A.n.chats.length, 1);
  });
  test('no pregunta para siempre, ni con la app escondida', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("pagar('CR-0012')");
    A.ctx.document.hidden = true; let antes = A.n.cuentas; await A.late(45000);
    assert.equal(A.n.cuentas, antes);
    A.ctx.document.hidden = false; A.n.reloj.ahora += 31 * MIN; antes = A.n.cuentas; await A.late(45000);
    assert.equal(A.n.cuentas, antes);
  });
  test('«Mirar si ya está» contesta aunque no haya nada', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("pagar('CR-0012')"); await A.toca('mirar()');
    assert.match(A.texto(), /Mirar si ya está Todavía no está\.$/);
    A.n.sinSenal = true; await A.toca('mirar()');
    assert.match(A.texto(), /Mirar si ya está No pudimos mirar\. Revisa tu internet\.$/);
  });
  test('si la toca justo cuando el reloj ya estaba mirando, también le contesta', async () => {
    const A = await abrir([quincenal()]); await A.toca("pagar('CR-0012')");
    let suelta; A.n.lenta = new Promise(r => { suelta = r; });
    await A.late(45000); assert.doesNotMatch(A.texto(), /Mirando…/);
    await A.toca('mirar()'); assert.match(A.texto(), /Mirando…$/);
    A.n.lenta = null; suelta(); await asentar(24);
    assert.match(A.texto(), /Mirar si ya está Todavía no está\.$/);
  });
  test('con dos esperando, se mira hasta que se cumpla la media hora del último', async () => {
    const A = await abrir([quincenal(), quincenal({ id: 'q2', numero: 15, capital: 100000, fechaDesembolso: '2026-12-17' })]);
    await A.toca("pagar('CR-0012')"); await A.toca('volver()');
    A.n.reloj.ahora += 25 * MIN; await A.toca("pagar('CR-0015')"); await A.toca('volver()');
    A.n.reloj.ahora += 10 * MIN; const antes = A.n.cuentas; await A.late(45000);
    assert.equal(A.n.cuentas, antes + 1);
  });
  test('si en 15 minutos nadie se la ha puesto, sale el WhatsApp de servicio al cliente, sin nada suyo adentro', async () => {
    const A = await abrir([quincenal()]), socorro = () => String(A.elem('epSocorro').innerHTML);
    await A.toca("pagar('CR-0012')");
    for (let i = 0; i < 19; i++) await A.late(45000);              // 14 minutos y cuarto
    assert.equal(socorro(), '');
    await A.late(45000);
    const a = /<a class="btn[^>]*href="(https:\/\/wa\.me\/57\d{10}\?text=([^"]+))"[^>]*>Escribir por WhatsApp<\/a>/.exec(socorro());
    assert.ok(a, socorro()); assert.match(a[0], /rel="noopener noreferrer"/);
    assert.equal(decodeURIComponent(a[2]), 'Hola, quiero pagar mi crédito por la app de Tu Garantía y todavía no me sale la página de pago.');
    assert.doesNotMatch(decodeURIComponent(a[1]), /Ana|3001112233|52000111|CR-|\$/);
  });
  test('si el aviso no llega, se dice, no se da por avisado y se puede intentar otra vez', async () => {
    const A = await abrir([quincenal()], { escribe: { ok: false, motivo: 'demasiados mensajes seguidos' } });
    await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), /No pudimos mandarlo: demasiados mensajes seguidos\. .* Intentar otra vez$/); assert.doesNotMatch(A.texto(), ALISTANDO);
    A.n.escribe = { ok: true }; await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), ALISTANDO); assert.equal(A.n.chats.length, 2);
    const B = await abrir([quincenal()]); B.n.sinSenal = true; await B.toca("pagar('CR-0012')");
    assert.match(B.texto(), /No pudimos mandarlo\. Revisa tu internet/); await B.toca('volver()');
    assert.equal(B.caja(), 'Pagar crédito ' + COMO);
  });
  test('en un teléfono que no deja guardar, la espera no se pierde ni se repite el aviso', async () => {
    const A = await abrir([quincenal()]);
    A.ev('localStorage.setItem = function () { throw new Error("lleno"); }');
    await A.toca("pagar('CR-0012')"); assert.match(A.texto(), ALISTANDO);
    await A.toca('volver()'); await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), ALISTANDO); assert.equal(A.n.chats.length, 1);
  });
  test('la que Joan le puso sin que la pidiera también le sale al volver a la app', async () => {
    const p = quincenal(), A = await abrir([p]);
    ponerle(p, A.n.reloj.ahora, { monto: 240000 });
    await A.vuelve(5 * MIN);
    await A.toca("pagar('CR-0012')");
    assert.match(A.texto(), /Pagar \$240\.000 Vale hasta/); assert.deepEqual(A.n.chats, []);
  });
  test('volver a Inicio a cada rato no le pregunta a la nube cada vez', async () => {
    const A = await abrir([quincenal()]), antes = A.n.cuentas;
    for (let i = 0; i < 5; i++) { A.ev("irA('historial')"); A.ev("irA('inicio')"); await asentar(8); }
    assert.equal(A.n.cuentas, antes);
  });
  test('al volver a la app esperando, sigue en la pantalla de pagar; al otro día le avisa a Joan otra vez', async () => {
    const A = await abrir([quincenal()]);
    await A.toca("pagar('CR-0012')"); await A.vuelve(2 * HORA);
    assert.match(A.texto(), ALISTANDO);
    await A.vuelve(11 * HORA);
    assert.equal(A.caja(), 'Pagar crédito ' + COMO);
    await A.toca("pagar('CR-0012')");
    assert.equal(A.n.chats.length, 2);
  });
  test('si la que le pusieron se venció antes de usarla, el botón vuelve a avisar', async () => {
    const p = quincenal(), A = await abrir([p]);
    await A.toca("pagar('CR-0012')"); await A.toca('volver()');
    ponerle(p, A.n.reloj.ahora, { monto: 240000, vence: new Date(A.n.reloj.ahora + 2 * HORA).toISOString() });
    await A.vuelve(10 * MIN); assert.equal(A.caja(), 'Pagar crédito Ya está lista tu página de pago');
    await A.vuelve(3 * HORA); assert.equal(A.caja(), 'Pagar crédito ' + COMO);
    await A.toca("pagar('CR-0012')");
    assert.equal(A.n.chats.length, 2);
  });
  test('sale también con la cuenta que subió un CRM de antes; si Joan lo apagó, no', async () => {
    const viejo = await abrir([quincenal()], { tocar: d => { delete d.negocio.pide_enlace; d.creditos.forEach(c => { delete c.enlace_pago; }); } });
    assert.equal(viejo.caja(), 'Pagar crédito ' + COMO);
    const no = await abrir([quincenal()], { config: { pideEnlace: false } });
    assert.equal(no.caja(), '');
    assert.equal(await no.toca("pagar('CR-0012')"), false); assert.deepEqual(no.n.chats, []);
    /* Apagado, el que ya tiene su página sí la ve. */
    const con = await abrir([ponerle(quincenal(), T0, { monto: 240000 })], { config: { pideEnlace: false } });
    assert.match(con.caja(), /^Pagar crédito/);
  });
});

describe('con lo demás', () => {
  test('donde sale el botón que cobra solo, este se calla', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })], { automatico: true });
    assert.match(plano(A.elem('pgCaja-CR-0012').innerHTML), /^Pagar crédito/, 'con el mismo nombre: para el cliente es el mismo botón');
    assert.equal(A.elem('epCaja-CR-0012').innerHTML, '');
    assert.equal(A.ev("EP.abrir('CR-0012')"), false); assert.equal(await A.toca("pagar('CR-0012')"), false);
    assert.deepEqual(A.n.chats, []);
  });
  test('con «Ver como», Joan ve lo mismo y no le escribe a nadie', async () => {
    const p = quincenal(), A = await abrir([p]);
    A.ev("SESION = null; abrir({ nombre: 'Ana Pérez', datos: " + JSON.stringify(A.n.paquete()) + ", origen: 'panel', cedula: '52000111' })");
    assert.match(plano(A.cajaHtml()), /^Pagar crédito/);
    await A.toca("pagar('CR-0012')");
    assert.deepEqual(A.n.chats, []);
    assert.match(A.texto(), /Te estamos alistando la página de pago.*Estás viendo la app como tu cliente: desde aquí no se le escribe a nadie en su nombre\. Esto es lo que ve hasta que le pongas su enlace en el CRM\.$/);
    ponerle(p, A.n.reloj.ahora, { monto: 240000 });
    A.ev("abrir({ nombre: 'Ana Pérez', datos: " + JSON.stringify(A.n.paquete()) + ", origen: 'panel', cedula: '52000111' })");
    await A.toca("abrir('CR-0012')"); await A.toca('yaPague()');
    assert.deepEqual(A.n.chats, []);
    assert.equal(A.local.d.tg_enlace_pago_52000111, undefined);
  });
  test('lo que avisó una persona no se le queda a la siguiente en el mismo teléfono', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })]);
    await A.toca("abrir('CR-0012')"); await A.toca('yaPague()'); await A.toca('volver()');
    A.ev('SESION = Object.assign({}, SESION, { celular: "3009998877" }); cargarCuenta()'); await asentar(24);
    assert.match(A.caja(), /^Pagar crédito/);
  });
  test('un solo día se dice en singular: la víspera del corte y el día siguiente', async () => {
    const dice = async dia => (await abrir([quincenal()], { dia })).texto();
    assert.match(await dice('2026-12-29'), /Faltan 2 días/);
    assert.match(await dice('2026-12-30'), /Falta 1 día(?!s)/);
    assert.match(await dice('2026-12-31'), /Vence hoy/);
    assert.match(await dice('2027-01-01'), /1 día de atraso.*Recargo por 1 día(?!s)/);
    assert.match(await dice('2027-01-02'), /2 días de atraso.*Recargo por los 2 días/);
  });
  test('si el archivo no llega, la app es la de siempre', async () => {
    const A = await abrir([ponerle(quincenal(), T0, { monto: 240000 })], { sin: ['enlace-de-pago.js'] }).catch(e => e);
    assert.ok(!(A instanceof Error), String(A));
    assert.equal(A.ev('EP'), null);
    assert.match(A.texto(), /240\.000/);
    assert.doesNotMatch(A.texto(), /Pagar crédito/);
  });
});
