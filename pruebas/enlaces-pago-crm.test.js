/* ============================================================================
 * 🔗 ENLACES DE PAGO EN EL CRM — 24 de diciembre de 2026
 *
 *   node --test pruebas/enlaces-pago-crm.test.js
 *
 * Arranca crm.html de verdad (banco-panel.js) contra una nube de mentira, y al final
 * abre la app del cliente con el paquete que sale de esa misma cartera. Qué se cuida:
 *
 *   · que lo que debe el cliente, lo que el cuadro deja copiar y lo que ve en su app
 *     sean la misma cifra;
 *   · que no se guarde un enlace que no es de TumiPay, que es de prueba, que ya es de
 *     otro cliente, o uno que no quedó en el disco;
 *   · que quien toca «Pagar crédito» y no tiene enlace se vea donde Joan mira, y solo si
 *     es de ese cliente y ese crédito;
 *   · que registrar el pago apague el enlace, aquí y en la app;
 *   · que entre dos aparatos mande el último, sin preguntar;
 *   · que en el celular solo se mire, y que sin el archivo el CRM sea el de siempre.
 *
 * Nombres, cédulas, celulares y enlaces inventados. Nada sale a internet.
 * ========================================================================== */
'use strict';

const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const { abrirSocio } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');
const RAIZ = path.join(__dirname, '..');
const M = require(path.join(RAIZ, 'app', 'motor.js'));
const PU = require(path.join(RAIZ, 'app', 'puente.js'));
const X = require(path.join(RAIZ, 'app', 'enlace-de-pago.js'));
const NUBE = require(path.join(RAIZ, 'panel', 'nube.js'));

const AHORA = '2026-12-28T10:30:00-05:00', T0 = Date.parse(AHORA), HOY = '2026-12-28';
const MIN = 60000, HORA = 60 * MIN, DIA = 24 * HORA;
const URL1 = 'https://link.topup.com.co/payments/main?s=abc123', URL2 = 'https://link.topup.com.co/payments/main?s=xyz789', DE_PRUEBA = 'https://link.uat.topup.com.co/payments/main?s=abc123';
const copia = x => JSON.parse(JSON.stringify(x));
const visible = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const iso = ms => new Date(ms).toISOString();

/* ------------------------------------------------------------- la cartera */
const ANA = { id: 'C2', numero: 2, nombre: 'Ana Pérez', telefono: '3105550148', cedula: '52000111', email: 'ana@ejemplo.co', gestiones: [], cuentaJunta: '2026-12-01T10:00:00Z' };
const CARLOS = { id: 'C1', numero: 1, nombre: 'Carlos Rincón', telefono: '3112457788', cedula: '1010101010', gestiones: [] };           // sin la app
const LABORATORIO = { id: 'C9', numero: 9, nombre: 'Cliente De Prueba', telefono: '399' + '0000001', cedula: '1088432333', gestiones: [], cuentaJunta: '2026-12-01T10:00:00Z' };
/* 200.000 al 20 % hasta el 31-dic: 240.000. */
const quincenal = o => Object.assign({ id: 'P1', numero: 1, socioId: 'C2', socioNombre: 'Ana Pérez', capital: 200000, costoPct: 20, fechaDesembolso: '2026-12-16', cicloActual: '2026-12-31',
  prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, fechaCreacion: '2026-12-16T15:00:00.000Z' }, o);
/* El corte ya pasó: 240.000 y 13 días de recargo. */
const atrasado = o => quincenal(Object.assign({ id: 'P2', numero: 2, socioId: 'C1', socioNombre: 'Carlos Rincón', fechaDesembolso: '2026-12-01', cicloActual: '2026-12-15' }, o));
function aCuotas(o) {
  const plan = M.construirPlanACuotas(480000, [{ fecha: '2026-12-31', pct: 20 }, { fecha: '2027-01-15', pct: 20 }], { fechaDesembolso: '2026-12-16' });
  return quincenal(Object.assign({ id: 'P3', numero: 3, capital: 480000, cicloActual: plan.cuotas[0].fecha_corte, planPagos: PU.planPagosDeAlta(plan) }, o));
}

/* ---------------------------------------------------------- el CRM abierto */
/* El chat pregunta con el fetch de Node, no con el de la página (chat-1-crm.test.js). */
const DE_VERDAD = globalThis.fetch; after(() => { globalThis.fetch = DE_VERDAD; });
async function abrir(o) {
  o = o || {};
  const N = { convs: o.convs || [], hilo: o.hilo || [], pedidos: [] };
  const red = (url, cfg) => {
    const fn = (/\/rpc\/([a-z_]+)/.exec(url) || [])[1] || url, cuerpo = cfg && cfg.body ? JSON.parse(cfg.body) : {};
    N.pedidos.push({ fn, cuerpo });
    const da = c => Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify(c), json: async () => copia(c) });
    if (fn === 'chat_conversaciones') return da(N.convs);
    if (fn === 'chat_de') return da(N.hilo);
    return Promise.resolve({ ok: false, status: 404, text: async () => '{"message":"no existe"}', json: async () => ({ message: 'no existe' }) });
  };
  globalThis.fetch = (u, c) => red(String(u), c);
  const P = abrirPanel({ ahora: AHORA, red, sinEnlaces: o.sinEnlaces });
  P.cargarCartera(copia({ socios: o.socios || [ANA, CARLOS, LABORATORIO], prestamos: o.prestamos || [quincenal(), atrasado()], respaldados: [], config: Object.assign({ negocio: 'Tu Garantía' }, o.config) }));
  P.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: 'clave-de-prueba-bien-larga' });
  const T = { P, N, abierto: false, subidos: [], copiado: [], sube: { ok: true } };
  P.elems.modal || P.ev('document.getElementById("modal")');
  P.elems.modal.classList = { add() { T.abierto = true; }, remove() { T.abierto = false; }, contains: () => T.abierto, toggle() {} };
  P.ctx.navigator.clipboard.writeText = t => { T.copiado.push(String(t)); return Promise.resolve(); };
  P.ev('document.getElementById("pinInput").value = (DB.config.pin = "482915")'); P.ev('entrar()'); await asentar(40);
  P.ctx._sube = id => { T.subidos.push(id); return Promise.resolve(T.sube); };
  P.ev('window.HistorialesAuto = Object.assign({}, window.HistorialesAuto, { subirUna: _sube })');
  const el = id => P.ev('document.getElementById(' + JSON.stringify(id) + ')');
  Object.assign(T, { el, ev: c => P.ev(c), ep: P.ctx.EnlacesPagoCRM,
    cred: id => JSON.parse(P.ev('JSON.stringify(DB.prestamos.find(x=>x.id===' + JSON.stringify(id) + '))')),
    disco: () => JSON.parse(P.almacen.joan_socios_v1), db: () => JSON.parse(P.ev('JSON.stringify(DB)')),
    reloj: ms => { P.ctx._t = ms; P.ev('Date.now = () => _t'); },
    avisos: () => P.ctx._avisos || [],
    tarjeta: () => visible(el('enlacesPago').innerHTML), tablero: () => visible(el('avisoEnlaces').innerHTML),
    /* La hoja se pinta entera al abrirla, y por dentro después. */
    cuadro: async (id, pasos) => { el('epCuadro').innerHTML = ''; ['epUrl', 'epOtro', 'epDura'].forEach(x => { el(x).value = ''; }); T.ep.cuadro(id); await asentar(8); if (pasos) await pasos(); return T.hoja(); },
    hoja: () => visible(el('epCuadro').innerHTML || el('mBody').innerHTML),
    pegar: async (url, dura) => { el('epUrl').value = url; if (dura) el('epDura').value = String(dura); const r = await T.ep.poner(); await asentar(8); return r; }
  });
  T.irA = async v => { P.ev('irA(' + JSON.stringify(v) + ')'); await asentar(24); };
  return T;
}
const dijo = (texto, en, o) => Object.assign({ cedula: '52000111', nombre: 'Ana Pérez', ultimo: texto, ultimo_de: 'socio', ultimo_en: iso(en), sin_leer: 1 }, o);

describe('al entrar', () => {
  test('quién tocó «Pagar crédito» se sabe apenas se abre el CRM, sin ir a Chat ni esperar la vuelta de 45 s', async () => {
    const T = await abrir({ convs: [dijo(X.pide('$240.000', 'CR-0001'), T0)] });
    assert.equal(T.N.pedidos.filter(p => p.fn === 'chat_conversaciones').length, 1, 'no preguntó por los mensajes al entrar, o preguntó de más');
    assert.match(T.tablero(), /Ana Pérez/, 'el Tablero no dice que alguien está esperando para pagar');
    assert.equal(T.ep.cuenta().n, 1);
  });
});

describe('la tarjeta', () => {
  test('dice quién debe y cuánto, igual que la hoja de cobro, por fecha', async () => {
    const T = await abrir(); await T.irA('tumipay');
    const t = T.tarjeta();
    assert.ok(t.indexOf('Carlos Rincón') > 0 && t.indexOf('Carlos Rincón') < t.indexOf('Ana Pérez'), 'el atrasado de primero');
    const debe = T.ev('liqCredito(DB.prestamos.find(p=>p.id==="P2"),hoyISO()).total_a_pagar');
    assert.ok(debe > 240000); assert.match(t, new RegExp('CR-0002 \\$' + debe.toLocaleString('es-CO')));
    assert.match(t, /Carlos Rincón sin la app: no lo va a ver/);
    assert.match(t, /A uno le falta juntar su cuenta de la app con la ficha: hasta entonces no ve el botón/);
    assert.match(t, /lo registras tú/);
  });
  test('el interruptor queda guardado y viaja a la app', async () => {
    const T = await abrir(); await T.irA('tumipay');
    assert.match(T.el('enlacesPago').innerHTML, /type="checkbox" checked/);
    assert.match(T.tarjeta(), /Que a todos les salga «Pagar crédito» El que ya tiene su enlace paga de una vez\. El que no, espera en la app a que se lo pongas, y te llega por 💬 Chat\. Apagado, solo lo ve quien ya tiene su enlace\./);
    assert.equal(PU.migrarSocio(T.db(), T.db().socios[0], HOY).negocio.pide_enlace, true);
    T.ep.ofrecer(false);
    assert.equal(T.disco().config.pideEnlace, false);
    assert.doesNotMatch(T.el('enlacesPago').innerHTML, /type="checkbox" checked/);
    assert.equal(PU.migrarSocio(T.db(), T.db().socios[0], HOY).negocio.pide_enlace, false);
  });
  test('con el botón automático en pruebas, dice que estos enlaces sí son de verdad', async () => {
    const T = await abrir(); await T.irA('tumipay');
    assert.doesNotMatch(T.tarjeta(), /plata de verdad/);
    T.P.ctx.TumiPayCRM.estado().fn = { ok: true, ambiente: 'pruebas' }; T.ep.pintar();
    assert.match(T.tarjeta(), /Con estos enlaces sí te llega plata de verdad/);
  });
  test('un nombre con código no corre', async () => {
    const T = await abrir({ socios: [Object.assign({}, ANA, { nombre: '<img src=x onerror=alert(1)>' })], prestamos: [quincenal()], convs: [dijo(X.pide('$240.000', 'CR-0001'), T0)] });
    await T.irA('tumipay'); await T.cuadro('P1');
    for (const id of ['enlacesPago', 'avisoEnlaces', 'mBody', 'epCuadro']) assert.doesNotMatch(T.el(id).innerHTML, /<img/, id);
  });
});

describe('ponerle el enlace', () => {
  test('el valor que copia es lo que debe hoy, y queda en su crédito y en el disco', async () => {
    const T = await abrir();
    const h = await T.cuadro('P1');
    assert.match(h, /Lo que debe hoy \$240\.000 Solo la prórroga \$40\.000 Otro valor/);
    await T.ep.copiar('monto'); await T.ep.copiar('descripcion');
    assert.deepEqual(T.copiado, ['240000', 'Tu Garantía CR-0001']);
    assert.equal(await T.pegar('Paga aquí: ' + URL1), true);
    const e = T.cred('P1').enlacePago;
    assert.deepEqual(e, { url: URL1, monto: 240000, que: 'todo', debe: 240000, recibido: 0, puesto: iso(T0), vence: iso(T0 + 12 * HORA - 15 * MIN) });
    assert.deepEqual(T.disco().prestamos.find(p => p.id === 'P1').enlacePago, e);
    assert.deepEqual(T.subidos, ['C2'], 'sube lo de ese cliente de una vez');
    assert.match(T.hoja(), /Quedó puesto\. Ana ya puede pagar \$240\.000 desde la app, hasta el lun 28 dic, 10:15 p\. m\. Ya está en su app/);
    assert.match(T.hoja(), /Ábrelo y mira que diga \$240\.000/);
    const a = /<a class="btn[^>]*href="([^"]+)"[^>]*>/.exec(T.el('epCuadro').innerHTML);
    assert.equal(a[1], URL1); assert.match(a[0], /target="_blank" rel="noopener noreferrer"/);
  });
  test('solo la prórroga, u otro valor, y por los días que Joan le puso', async () => {
    const T = await abrir();
    await T.cuadro('P1', async () => { T.ep.elegir('prorroga'); });
    await T.pegar(URL1, 72);
    let e = T.cred('P1').enlacePago;
    assert.deepEqual([e.monto, e.que, e.debe, e.vence], [40000, 'prorroga', 240000, iso(T0 + 72 * HORA - 15 * MIN)]);
    await T.cuadro('P1', async () => { T.ep.elegir('otro'); const c = { value: '100000' }; T.ep.escribir(c); assert.equal(c.value, '$100.000'); T.el('epOtro').value = c.value; });
    await T.pegar(URL2);
    e = T.cred('P1').enlacePago;
    assert.deepEqual([e.monto, e.que, e.debe], [100000, 'otro', 240000]);
  });
  test('a cuotas no ofrece prórroga del crédito', async () => {
    const T = await abrir({ prestamos: [aCuotas()] });
    const h = await T.cuadro('P3'), debe = PU.liquidarCiclo(aCuotas(), HOY).total_a_pagar;
    assert.match(h, new RegExp('Lo que debe hoy \\$' + debe.toLocaleString('es-CO') + ' Otro valor'));
  });
  test('lo que no sirve no se guarda, y dice por qué', async () => {
    const T = await abrir({ prestamos: [quincenal(), atrasado(), quincenal({ id: 'P9', numero: 9, socioId: 'C9', socioNombre: 'Cliente De Prueba' })] });
    const no = async (id, url, dice, antes) => {
      await T.cuadro(id, antes); assert.equal(await T.pegar(url), false, url);
      assert.match(T.hoja(), dice, url); assert.equal(T.cred(id).enlacePago, undefined, url);
    };
    await no('P1', '', /Pega el enlace que te dio TumiPay/);
    await no('P1', '240000', /Eso no es un enlace/);
    await no('P1', 'https://otra.com/p/1', /Ese enlace es de «otra\.com», y esa no es una página de TumiPay que yo conozca/);
    await no('P1', 'http://link.topup.com.co/p/1', /no es seguro/);
    await no('P1', 'https://www.tumipay.co/', /página general/);
    await no('P1', DE_PRUEBA, /es de prueba: tu cliente pagaría y a ti no te llegaría nada/);
    await no('P1', URL1, /Escribe cuánto va a pagar/, async () => { T.ep.elegir('otro'); });
    await no('P1', URL1, /TumiPay recibe hasta \$2\.000\.000/, async () => { T.ep.elegir('otro'); T.el('epOtro').value = '2000001'; });
    assert.deepEqual(T.subidos, []);
    /* Cada cliente lleva el suyo. */
    await T.cuadro('P1'); await T.pegar(URL1);
    await no('P2', URL1, /Ese mismo enlace ya se lo pusiste a Ana Pérez \(CR-0001\)/);
    /* El de prueba, solo al cliente de prueba. */
    await T.cuadro('P9'); assert.equal(await T.pegar(DE_PRUEBA), true);
  });
  test('el anterior, ya vencido, no se vuelve a poner', async () => {
    const T = await abrir(); await T.cuadro('P1'); await T.pegar(URL1);
    T.reloj(T0 + 13 * HORA); await T.cuadro('P1');
    assert.equal(await T.pegar(URL1), false); assert.match(T.hoja(), /Ese es el enlace anterior, que ya se venció/);
  });
  test('si no quedó en el disco, no queda en ninguna parte', async () => {
    const T = await abrir(); await T.cuadro('P1');
    /* Otra pestaña escribió la cartera: esta ya no guarda. */
    const otra = T.disco(); otra.socios[0].nombre = 'Ana María Pérez'; T.P.almacen.joan_socios_v1 = JSON.stringify(otra);
    T.ev("localStorage.setItem('joan_socios_sello_v1', 'otra')"); T.ev('_otraPestana = "vieja"; guardar = function(){ _libroSinGuardar = true; }');
    assert.equal(await T.pegar(URL1), false);
    assert.equal(T.cred('P1').enlacePago, undefined); assert.deepEqual(T.subidos, []);
    assert.match(T.hoja(), /No quedó guardado en este computador, así que tu cliente no lo va a ver/);
  });
  test('si la nube no lo recibió, lo dice', async () => {
    const T = await abrir(); T.sube = { ok: false, motivo: 'La nube no contestó' };
    await T.cuadro('P1'); await T.pegar(URL1);
    assert.match(T.hoja(), /Todavía no llega a su app: La nube no contestó\./);
    /* historiales-auto.js contesta a veces con lo que pinta en la cinta, enlace incluido. */
    T.sube = { ok: false, motivo: 'Falta conectar «Ana &amp; Co» (<a href="subir.html">☁ Subir</a>, paso 1).' };
    await T.cuadro('P1'); await T.pegar(URL2);
    assert.match(T.hoja(), /Todavía no llega a su app: Falta conectar «Ana & Co» \(☁ Subir, paso 1\)\. /);
    assert.doesNotMatch(T.el('epCuadro').innerHTML, /subir\.html/);
  });
  test('al que no tiene la app se le manda por fuera, con el mismo enlace', async () => {
    const T = await abrir(), h = await T.cuadro('P2');
    assert.match(h, /Carlos todavía no tiene su cuenta de la app junta con esta ficha/);
    await T.pegar(URL1);
    assert.doesNotMatch(T.hoja(), /Avisarle por el chat|Ya está en su app/);
    await T.ep.copiar('mensaje');
    const m = T.copiado.pop();
    assert.ok(m.indexOf(URL1) > 0 && /^Hola, Carlos\. Paga aquí los \$/.test(m) && /TumiPay/.test(m), m);
  });
  test('avisarle deja el mensaje escrito en su conversación, sin mandarlo', async () => {
    const T = await abrir(); await T.cuadro('P1'); await T.pegar(URL1);
    T.ep.avisarle(); await asentar(16);
    assert.match(String(T.el('chResp').value), /^Hola, Ana\. Ya puedes pagar \$240\.000 desde la app: entra a Inicio y toca el botón de pagar\. Sirve hasta el lun 28 dic, 10:15 p\. m\.$/);
    assert.equal(T.N.pedidos.filter(p => /responder|escribir/.test(p.fn)).length, 0);
  });
  test('quitarlo deja la marca, no un hueco, y se baja de la app', async () => {
    const T = await abrir(); await T.cuadro('P1'); await T.pegar(URL1);
    T.reloj(T0 + HORA); await T.cuadro('P1'); await T.ep.quitar('P1');
    assert.deepEqual(T.cred('P1').enlacePago, { quitado: true, puesto: iso(T0 + HORA) });
    assert.deepEqual(T.subidos, ['C2', 'C2']);
    assert.equal(PU.migrarSocio(T.db(), T.db().socios[0], HOY).creditos[0].enlace_pago, null);
  });
});

describe('cuando el cliente quiere pagar, o dice que ya pagó', () => {
  test('sale en el menú, en el Tablero, de primero en la tarjeta y en su conversación', async () => {
    const T = await abrir({ convs: [dijo(X.pide('$240.000', 'CR-0001'), T0 - 5 * MIN)], hilo: [{ id: 1, de: 'socio', texto: X.pide('$240.000', 'CR-0001'), creado_en: iso(T0 - 5 * MIN) }] });
    await T.irA('tumipay');
    assert.equal(T.el('navTumipay').textContent, ' (1)'); assert.match(T.el('navTumipay').title, /uno quiere pagar y espera su enlace/);
    assert.match(T.tablero(), /^Ana Pérez quiere pagar \$240\.000\. Está esperando en la app\. Ponerle el enlace$/);
    const t = T.tarjeta(); assert.ok(t.indexOf('Ana Pérez') < t.indexOf('Carlos Rincón')); assert.match(t, /👉 Quiere pagar \$240\.000 lun 28 dic, 10:25 a\. m\. Está esperando en la app\./);
    T.ev("abrirConversacion('52000111')"); await asentar(24);
    assert.match(visible(T.el('chEnlace').innerHTML), /^Quiere pagar \$240\.000 \(CR-0001\)\. Está esperando en la app\. 🔗 Ponerle el enlace$/);
    /* Puesto, deja de pedirlo, sin tener que cerrar el cuadro. */
    await T.cuadro('P1'); await T.pegar(URL1);
    assert.equal(T.tablero(), ''); assert.equal(T.el('navTumipay').textContent, '');
  });
  test('con la app de antes del 30-dic el mensaje dice otra cosa, y se entiende igual', async () => {
    const T = await abrir({ convs: [dijo('Quiero pagar $240.000 de mi crédito CR-0001. ¿Me mandan el enlace de pago?', T0 - 5 * MIN)] }); await T.irA('tumipay');
    assert.match(T.tablero(), /^Ana Pérez quiere pagar \$240\.000\./);
  });
  test('si son varios, el menú los cuenta', async () => {
    const T = await abrir({ socios: [ANA, Object.assign({}, CARLOS, { cuentaJunta: '2026-12-01T10:00:00Z' })], convs: [dijo(X.pide('$240.000', 'CR-0001'), T0 - 5 * MIN), dijo(X.pide('$271.200', 'CR-0002'), T0 - 5 * MIN, { cedula: '1010101010', nombre: 'Carlos Rincón' })] });
    await T.irA('tumipay');
    assert.equal(T.el('navTumipay').textContent, ' (2)'); assert.match(T.el('navTumipay').title, /2 quieren pagar y esperan su enlace/);
  });
  test('después de tocar el botón puede escribir otra cosa: no se olvida', async () => {
    const T = await abrir({ convs: [dijo(X.pide('$240.000', 'CR-0001'), T0 - 5 * MIN)] }); await T.irA('tumipay');
    T.N.convs = [dijo('¿hola?', T0)]; await T.irA('dash'); await T.irA('tumipay');
    assert.match(T.tablero(), /Ana Pérez quiere pagar/);
  });
  test('«ya pagué» abre la hoja de cobro con ese día y ese valor, y al registrarlo el enlace se apaga', async () => {
    const T = await abrir(); await T.cuadro('P1'); await T.pegar(URL1, 72);
    const cuando = T0 + 13 * HORA + 40 * MIN;                  // 12:10 a. m. del 29, hora de Colombia
    T.N.convs = [dijo(X.avisa('$240.000', 'CR-0001'), cuando)]; T.reloj(cuando + 9 * HORA); await T.irA('tumipay');
    assert.match(T.tablero(), /^Ana Pérez dice que ya pagó \$240\.000\. Míralo en TumiPay y regístralo\. Registrar el pago$/);
    T.ep.cobrar('P1'); await asentar(8);
    assert.deepEqual([T.el('pgFecha').value, String(T.el('pgMonto').value).replace(/\D/g, '')], ['2026-12-29', '240000']);
    T.ev("(function(){ const p=DB.prestamos.find(x=>x.id==='P1'); Object.assign(p,{pagado:true,fechaPagado:'2026-12-29',gananciaPago:40000,cicloPago:'2026-12-31'}); guardar(); render(); })()");
    assert.equal(T.tablero(), ''); assert.doesNotMatch(T.tarjeta(), /Ana Pérez/);
    assert.equal(PU.migrarSocio(T.db(), T.db().socios[0], '2026-12-29').creditos[0].enlace_pago, null);
  });
  test('una prórroga registrada también lo apaga, aunque deba lo mismo', async () => {
    const T = await abrir(); await T.cuadro('P1', async () => { T.ep.elegir('prorroga'); }); await T.pegar(URL1, 168);
    T.ev("(function(){ const p=DB.prestamos.find(x=>x.id==='P1'); p.prorrogas=[{fecha:'2026-12-28',monto:40000,ciclo:'2026-12-31',nuevoCiclo:'2027-01-15'}]; p.cicloActual='2027-01-15'; guardar(); })()");
    await T.irA('tumipay');
    assert.match(T.tarjeta(), /Ana Pérez CR-0001 \$240\.000 .*después de ponérselo le registraste un pago/);
  });
  test('no cuenta lo que nombra un crédito que no es suyo, lo que escribió Joan, ni lo de hace días', async () => {
    for (const c of [dijo(X.pide('$240.000', 'CR-0002'), T0), dijo(X.pide('$240.000', 'CR-0001'), T0, { ultimo_de: 'negocio' }), dijo(X.pide('$240.000', 'CR-0001'), T0 - 4 * DIA), dijo('Quiero pagar', T0)]) {
      const T = await abrir({ convs: [c] }); await T.irA('tumipay');
      assert.equal(T.tablero(), '', c.ultimo + ' ' + c.ultimo_de); assert.equal(T.el('navTumipay').textContent, '');
    }
  });
});

describe('la app ve lo mismo', () => {
  async function app(db, socio, ahora) {
    const datos = copia(PU.migrarSocio(db, db.socios.find(s => s.id === socio), new Date(ahora - 5 * HORA).toISOString().slice(0, 10)));
    const A = abrirSocio({ ahora, local: { socio_cuenta: JSON.stringify({ access_token: 'x', refresh_token: 'r', expira_en: ahora + 9 * DIA, celular: '3105550148' }) },
      red: url => /mi_cuenta$/.test(url) && !/pagos_de/.test(url) ? { status: 200, cuerpo: { ok: true, vinculada: true, nombre: 'x', datos, actualizado_en: iso(ahora) } } : { status: 404, cuerpo: {} } });
    await asentar(24);
    /* El botón de Inicio, y la pantalla que abre: ahí va la cifra. */
    return cod => { const b = visible(A.ev('EP.html(' + JSON.stringify(cod) + ')')), si = A.ev('EP.abrir(' + JSON.stringify(cod) + ')'), p = si ? visible(A.elem('cuerpo').innerHTML) : ''; if (si) A.ev('EP.volver()'); return { boton: b, pantalla: p }; };
  }
  test('la cifra del cuadro es la del botón: quincenal, atrasado, a cuotas y con un pago acordado', async () => {
    const sinPacto = quincenal({ id: 'P4', numero: 4 }), pacto = PU.pactarProximoPago({ socios: [ANA], prestamos: [sinPacto], config: {} }, sinPacto, { fecha: '2027-01-08', monto: 250000 }, HOY).credito;
    const casos = [quincenal(), atrasado({ socioId: 'C2' }), aCuotas(), pacto];
    const T = await abrir({ prestamos: casos }), dichos = {};
    for (const p of casos) {
      await T.cuadro(p.id); await T.ep.copiar('monto'); dichos[p.id] = Number(T.copiado.pop());
      assert.equal(await T.pegar(URL1 + p.id), true, p.id);
    }
    const ve = await app(T.db(), 'C2', T0 + 20 * MIN);
    const dice = {};
    for (const p of casos) {
      const v = ve('CR-000' + p.numero); dice[p.id] = v.boton.replace(/ Con Bre-B.*$/, '');
      assert.match(v.pantalla, new RegExp(' Vas a pagar \\$' + dichos[p.id].toLocaleString('es-CO') + ' .* Pagar \\$' + dichos[p.id].toLocaleString('es-CO') + ' Vale hasta'), p.id);
    }
    /* Con varios créditos el botón dice cuál, y a cuotas dice qué cuota. */
    assert.deepEqual(Object.values(dice).map(x => x.replace(/ [A-D]$/, ' _')).sort(), ['Pagar crédito _', 'Pagar crédito _', 'Pagar crédito _', 'Pagar la cuota 1']);
    assert.equal(new Set(Object.values(dice)).size, 4);
    assert.equal(dichos.P4, 250000);
    /* Pasada la medianoche el atrasado debe otro día de recargo: ese enlace no se muestra. */
    for (const p of casos) p.enlacePago = Object.assign({}, T.cred(p.id).enlacePago, { vence: iso(T0 + 3 * DIA) });
    const manana = await app({ socios: [ANA], prestamos: casos, config: {} }, 'C2', Date.parse('2026-12-29T05:30:00Z'));
    assert.match(manana('CR-0001').pantalla, /Vale hasta/);
    assert.equal(manana('CR-0002').pantalla, '');
  });
});

describe('entre dos aparatos', () => {
  const base = quincenal({ enlacePago: { url: URL1, monto: 240000, que: 'todo', debe: 240000, recibido: 0, puesto: iso(T0), vence: iso(T0 + 11 * HORA) } });
  const con = e => Object.assign(copia(base), { enlacePago: e });
  const nuevo = Object.assign({}, base.enlacePago, { url: URL2, puesto: iso(T0 + HORA) }), quitado = { quitado: true, puesto: iso(T0 + 2 * HORA) };
  test('manda el último que se puso o se quitó, venga de donde venga, sin preguntar', () => {
    for (const [a, b, queda] of [[base, con(nuevo), nuevo], [con(nuevo), base, nuevo], [con(nuevo), con(quitado), quitado], [con(quitado), con(nuevo), quitado]]) {
      const r = NUBE.fusionarFila(copia(a), copia(b), NUBE.LISTAS_QUE_SUMAN && NUBE.LISTAS_QUE_SUMAN.prestamos || []);
      assert.deepEqual(r.fila.enlacePago, queda); assert.deepEqual(r.pisables, []);
    }
  });
  test('si solo uno lo tiene, se queda', () => {
    const sin = quincenal();
    for (const [a, b] of [[base, sin], [sin, base]]) {
      const r = NUBE.fusionarFila(copia(a), copia(b), NUBE.LISTAS_QUE_SUMAN && NUBE.LISTAS_QUE_SUMAN.prestamos || []);
      assert.deepEqual(r.fila.enlacePago, base.enlacePago); assert.deepEqual(r.pisables, []);
    }
  });
});

describe('lo que no se rompe', () => {
  test('en el celular solo se mira', async () => {
    const T = await abrir({ prestamos: [quincenal({ enlacePago: { url: URL1, monto: 240000, que: 'todo', debe: 240000, recibido: 0, puesto: iso(T0), vence: iso(T0 + 11 * HORA) } })],
      convs: [dijo(X.avisa('$240.000', 'CR-0001'), T0 + MIN)] });
    T.ev('window.CrmRemoto = { activo(){ return true; } }'); await T.irA('tumipay');
    const h = T.el('enlacesPago').innerHTML + T.ep.enLaFicha('P1') + T.el('avisoEnlaces').innerHTML;
    assert.doesNotMatch(h, /onclick/); assert.match(visible(T.ep.enLaFicha('P1')), /Enlace de pago .*\$240\.000/);
    T.ep.cuadro('P1'); assert.equal(T.ep.estadoDelCuadro(), null);
    T.ep.quitar('P1'); T.ep.ofrecer(false);
    assert.equal(T.cred('P1').enlacePago.url, URL1); assert.equal(T.db().config.pideEnlace, undefined);
  });
  test('está en la ficha del crédito', async () => {
    const T = await abrir(); T.ev("verCredito('P1')"); await asentar(8);
    assert.match(visible(T.el('mBody').innerHTML), /🔗 Ponerle el enlace para pagar en la app/);
  });
  test('sin el archivo, o con un puente viejo, el CRM es el de siempre', async () => {
    const sin = await abrir({ sinEnlaces: true }); await sin.irA('tumipay'); sin.ev("verCredito('P1')");
    assert.doesNotMatch(visible(sin.el('mBody').innerHTML), /Ponerle el enlace/); assert.match(visible(sin.el('mBody').innerHTML), /Registrar cobro/);
    /* app/puente.js de la caché, de antes de esto. */
    const suya = PU.enlaceDePago; delete PU.enlaceDePago;
    try {
      const viejo = await abrir(); await viejo.irA('tumipay'); viejo.ev("verCredito('P1')");
      assert.equal(viejo.tarjeta(), ''); assert.equal(viejo.tablero(), ''); assert.match(visible(viejo.el('mBody').innerHTML), /Registrar cobro/);
    } finally { PU.enlaceDePago = suya; }
  });
  test('no toca ni una cifra: la cartera con enlaces cuenta lo mismo que sin ellos', () => {
    const con = quincenal({ enlacePago: { url: URL1, monto: 240000, que: 'todo', debe: 240000, recibido: 0, puesto: iso(T0), vence: iso(T0 + 11 * HORA) } });
    const limpia = d => { const x = copia(d); x.creditos.forEach(c => { delete c.enlace_pago; }); return x; };
    const de = p => limpia(PU.migrarSocio({ socios: [ANA], prestamos: [p], config: {} }, ANA, HOY));
    assert.deepEqual(de(con), de(quincenal()));
    assert.deepEqual(PU.liquidarCiclo(con, HOY), PU.liquidarCiclo(quincenal(), HOY));
  });
});
