/* ============================================================================
 * 🧠 QUÉ LE DIGO — 30 de diciembre de 2026
 *
 *   node --test pruebas/cobranza-asistente.test.js
 *
 * Arranca crm.html de verdad (banco-panel.js) contra una nube de mentira. Qué se cuida:
 *
 *   · que la cifra del mensaje sea la misma que cobra el CRM, y que un dato que no
 *     aplica no salga ni vacío ni inventado;
 *   · que lo mandado quede en la historia una sola vez, con el nombre de ese mensaje;
 *   · que un compromiso avise ese día, y que «cumplió» salga de los pagos y no de que
 *     alguien lo diga;
 *   · que los pagos que ve el sistema sumen lo mismo que lo recibido;
 *   · que el asesor no mande una cifra de ayer;
 *   · que en el celular solo se mire, y que sin los archivos el CRM sea el de siempre.
 *
 * Nombres, cédulas y celulares inventados. Nada sale a internet.
 * ========================================================================== */
'use strict';

const { test, describe, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');
const RAIZ = path.join(__dirname, '..');
const M = require(path.join(RAIZ, 'app', 'motor.js'));
const PU = require(path.join(RAIZ, 'app', 'puente.js'));
const B = require(path.join(RAIZ, 'panel', 'cobranza-biblioteca.js'));
const EP = require(path.join(RAIZ, 'app', 'enlace-de-pago.js'));
const S = require(path.join(RAIZ, 'panel', 'sms-a-uno.js'));
S.esperar = () => Promise.resolve();   // sin esto las pruebas esperarían de verdad a Cocom

/* Martes, 10:30 de la mañana. */
const AHORA = '2026-12-29T10:30:00-05:00', HOY = '2026-12-29', T0 = Date.parse(AHORA), DIA = 86400000;
/* 31-dic-2026 — el banco le congela la hora a la página, pero app/puente.js la toma de
   Node: el 1 de enero la deuda de Ana salía con un día de recargo. Un solo reloj. */
mock.timers.enable({ apis: ['Date'], now: T0 });
const copia = x => JSON.parse(JSON.stringify(x));
const visible = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([,.;:])/g, '$1').trim();

/* ------------------------------------------------------------- la cartera */
const ANA = { id: 'C2', numero: 2, nombre: 'ANA Pérez', telefono: '3105550148', cedula: '52000111', gestiones: [], cuentaJunta: '2026-12-01T10:00:00Z' };
const CARLOS = { id: 'C1', numero: 1, nombre: 'Carlos Rincón', telefono: '3112457788', cedula: '1010101010', gestiones: [] };           // sin la app
const DORA = { id: 'C3', numero: 3, nombre: 'Dora Gil', telefono: '3123334455', cedula: '1020304050', gestiones: [] };
/* 200.000 al 20 % hasta el 31-dic: 240.000. */
const quincenal = o => Object.assign({ id: 'P1', numero: 1, socioId: 'C2', socioNombre: 'ANA Pérez', capital: 200000, costoPct: 20, fechaDesembolso: '2026-12-16', cicloActual: '2026-12-31',
  prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, fechaCreacion: '2026-12-16T15:00:00.000Z' }, o);
/* Venció el 15-dic: 240.000 y 14 días de recargo. */
const atrasado = o => quincenal(Object.assign({ id: 'P2', numero: 2, socioId: 'C1', socioNombre: 'Carlos Rincón', fechaDesembolso: '2026-12-01', cicloActual: '2026-12-15' }, o));
const deDora = o => atrasado(Object.assign({ id: 'P4', numero: 4, socioId: 'C3', socioNombre: 'Dora Gil' }, o));
function aCuotas(o) {
  const plan = M.construirPlanACuotas(480000, [{ fecha: '2026-12-15', pct: 20 }, { fecha: '2026-12-31', pct: 20 }, { fecha: '2027-01-15', pct: 20 }], { fechaDesembolso: '2026-12-01' });
  return quincenal(Object.assign({ id: 'P3', numero: 3, capital: 480000, fechaDesembolso: '2026-12-01', cicloActual: plan.cuotas[0].fecha_corte, planPagos: PU.planPagosDeAlta(plan) }, o));
}

/* ---------------------------------------------------------- el CRM abierto */
const DE_VERDAD = globalThis.fetch; after(() => { globalThis.fetch = DE_VERDAD; });
async function abrir(o) {
  o = o || {};
  const N = { convs: o.convs || [], pedidos: [], sms: o.sms || { ok: true, peticion_id: 77 } };
  const red = (url, cfg) => {
    const fn = (/\/rpc\/([a-z_]+)/.exec(url) || [])[1] || url, cuerpo = cfg && cfg.body ? JSON.parse(cfg.body) : {};
    N.pedidos.push({ fn, cuerpo });
    const da = c => Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify(c), json: async () => copia(c) });
    if (fn === 'chat_conversaciones') return da(N.convs);
    if (fn === 'enviar_mensajes') return da(N.sms);
    if (fn === 'estado_envio') return da({ ok: true, estado: 'respondido', codigo: 200, respuesta: JSON.stringify({ messages: [{ status: { groupName: 'PENDING', name: 'PENDING_ACCEPTED' } }] }) });
    return Promise.resolve({ ok: false, status: 404, text: async () => '{"message":"no existe"}', json: async () => ({ message: 'no existe' }) });
  };
  globalThis.fetch = (u, c) => red(String(u), c);
  mock.timers.setTime(Date.parse(o.ahora || AHORA));
  const P = abrirPanel(Object.assign({ ahora: o.ahora || AHORA, red }, o.banco));
  P.cargarCartera(copia({ socios: o.socios || [ANA, CARLOS, DORA], prestamos: o.prestamos || [quincenal(), atrasado()], respaldados: [], gestiones: o.gestiones || [],
    config: Object.assign({ negocio: 'Tu Garantía', whatsapp: '3001234567' }, o.config) }));
  P.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: 'clave-de-prueba-bien-larga' });
  const T = { P, N, abierto: false };
  P.ev('document.getElementById("modal")');
  P.elems.modal.classList = { add() { T.abierto = true; }, remove() { T.abierto = false; }, contains: () => T.abierto, toggle() {} };
  P.ctx.confirm = () => true;
  P.ev('document.getElementById("pinInput").value = (DB.config.pin = "482915")'); P.ev('entrar()'); await asentar(40);
  P.ev('window.setTimeout = f => { f(); return 0; }; setTimeout = window.setTimeout'); P.ev("irA('cobranzas')"); await asentar(5);
  P.ctx._avisos = [];
  P.ctx.alert = m => P.ctx._avisos.push(String(m));
  const el = id => P.ev('document.getElementById(' + JSON.stringify(id) + ')');
  Object.assign(T, { el, ev: c => P.ev(c), ca: P.ctx.CobranzaAsistente, avisos: () => P.ctx._avisos,
    db: () => JSON.parse(P.ev('JSON.stringify(DB)')), socio: id => JSON.parse(P.ev('JSON.stringify(DB.socios.find(x=>x.id===' + JSON.stringify(id) + '))')),
    cred: id => JSON.parse(P.ev('JSON.stringify(DB.prestamos.find(x=>x.id===' + JSON.stringify(id) + '))')),
    crudo: () => String(el('mBody').innerHTML), hoja: () => visible(el('mBody').innerHTML), titulo: () => String(el('mTitle').textContent),
    lista: () => String(el('tblCobranzas').innerHTML), tablero: () => visible(el('avisoCompromisos').innerHTML), compromisos: () => visible(el('tblCompromisos').innerHTML),
    /* Los tres mensajes que se ofrecen, tal como quedarían. */
    ofrece: () => T.ca.paraProbar.estado().sugeridos.map(q => ({ id: q.m.id, texto: q.texto, sit: q.m.situacion })),
    casillas: v => { ['caMonto', 'caFecha', 'caHora', 'aMonto', 'aFecha', 'aHora', 'aNota'].forEach(k => { el(k).value = ''; }); Object.keys(v || {}).forEach(k => { el(k).value = v[k]; }); },
    otroDia: async fecha => { const d = T.db(); return abrir(Object.assign({}, o, { ahora: fecha, socios: d.socios, prestamos: d.prestamos, gestiones: d.gestiones, config: d.config })); } });
  return T;
}
const enlaceWA = T => { const m = /id="caWa"[^>]*href="([^"]+)"/.exec(T.crudo()); return m ? new URL(m[1].replace(/&amp;/g, '&')) : null; };

/* ================================================================ la pantalla */
describe('la pantalla de un cliente', () => {
  test('dice cuánto debe, cómo es por lo que ha hecho, y ofrece tres mensajes con sus datos', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2');
    const debe = T.ev('COP(vencidoHoy(DB.prestamos[1]))');
    assert.equal(T.titulo(), '🧠 Qué decirle a Carlos');
    assert.ok(T.hoja().includes('Debe ' + debe + ', hace 14 días.'), T.hoja());
    const o = T.ofrece(); assert.equal(o.length, 3);
    assert.equal(new Set(o.map(x => x.id)).size, 3);
    o.forEach(x => { assert.doesNotMatch(x.texto, /[{}]|undefined|null|NaN/, x.texto); assert.match(x.texto, /Carlos/); });
    /* Toda cifra que nombre es una de las que el CRM sabe de él. */
    const x = T.ca.paraProbar.mirar('C1', 'P2'), suyas = Object.values(T.ca.paraProbar.datosPara(x, 'whatsapp')).filter(Boolean).map(String);
    o.forEach(q => (q.texto.match(/\$[\d.]+\d/g) || []).forEach(c => assert.ok(suyas.includes(c), c + ' no es suya: ' + q.texto)));
    assert.equal(T.ca.paraProbar.datosPara(x, 'whatsapp').valor_total, debe);
  });

  test('el recargo de mañana es el que va a cobrar el CRM mañana', async () => {
    const T = await abrir(), x = T.ca.paraProbar.mirar('C1', 'P2'), d = T.ca.paraProbar.datosPara(x, 'whatsapp');
    const manana = await T.otroDia('2026-12-30T10:30:00-05:00');
    assert.equal(d.valor_manana, manana.ev('COP(vencidoHoy(DB.prestamos[1]))'));
    assert.equal(d.recargo_diario, '$2.000');   // 1 % de 200.000
    assert.equal(d.valor_recargo, '$28.000');
  });

  test('con un recargo de centavos no se usa ese argumento', async () => {
    const T = await abrir({ prestamos: [atrasado({ tasaMoraDiaria: 0.0007, moraPct: 0.07 })] }), x = T.ca.paraProbar.mirar('C1', 'P2'), d = T.ca.paraProbar.datosPara(x, 'whatsapp');
    if (T.ev('vencidoHoy(DB.prestamos[0])') < 243000) { assert.equal(d.recargo_diario, null); assert.equal(d.valor_manana, null); }
    else assert.equal(d.recargo_diario, '$2.000');
  });

  test('sin la app y sin enlace no se le manda a pagar a ninguna parte que no pueda abrir', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2');
    for (let i = 0; i < 4; i++) { T.ofrece().forEach(x => assert.doesNotMatch(x.texto, /https?:/, x.texto)); T.ca.otras(); }
    T.ca.abrir('C2', 'P1');
    assert.equal(T.ca.paraProbar.datosPara(T.ca.paraProbar.mirar('C2', 'P1'), 'whatsapp').enlace_pago, T.ev('urlApp()'), 'ella sí tiene la app');
  });

  test('con dos créditos vencidos el mensaje lleva la cuenta completa, y no una fecha que no es de los dos', async () => {
    const T = await abrir({ prestamos: [atrasado(), atrasado({ id: 'P5', numero: 5, capital: 100000, cicloActual: '2026-12-24' }), quincenal({ id: 'P6', numero: 6, socioId: 'C1' })] });
    T.ca.abrir('C1', 'P2');
    const x = T.ca.paraProbar.mirar('C1', 'P2'), d = T.ca.paraProbar.datosPara(x, 'whatsapp');
    assert.equal(d.valor_total, T.ev('COP(vencidoHoy(DB.prestamos[0])+vencidoHoy(DB.prestamos[1]))'));
    for (const k of ['fecha_vencimiento', 'dias_mora', 'codigo_credito', 'valor_prorroga', 'garantia_suma']) assert.equal(d[k], null, k);
    assert.match(T.hoja(), /en 2 créditos, hace 14 días\. Tiene otro para el 31 de diciembre\./);
    assert.equal(x.banderas.cierra, false, 'pagar uno no lo deja sin deuda');
  });

  test('antes de la fecha no se habla de atraso, y la prórroga solo se nombra si existe', async () => {
    const T = await abrir(); T.ca.abrir('C2', 'P1');
    assert.match(T.hoja(), /Debe \$240\.000, para el jueves 31 de diciembre\./);
    const vistos = [];
    for (let i = 0; i < 4; i++) { T.ofrece().forEach(x => vistos.push(x.texto)); T.ca.otras(); }
    vistos.forEach(t => assert.doesNotMatch(t, /atras|recargo de|en mora/i, t));
    const sin = await abrir({ prestamos: [atrasado({ prorrogas: [1, 2].map(n => ({ n, fecha: '2026-12-0' + n, corteAnterior: '2026-12-01', corteNuevo: '2026-12-15', costo: 40000, monto: 40000 })) })] });
    const d = sin.ca.paraProbar.datosPara(sin.ca.paraProbar.mirar('C1', 'P2'), 'whatsapp');
    const real = sin.ev('prorrogaOfrecida(DB.prestamos[0])');
    assert.equal(d.valor_prorroga, real > 0 && real < sin.ev('vencidoHoy(DB.prestamos[0])') ? sin.ev('COP(' + real + ')') : null);
  });

  test('escoger otro perfil u otro objetivo cambia lo que ofrece, y nunca el día', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2');
    const antes = T.ofrece().map(x => x.id).join();
    T.ca.elegir('situacion', 'sin_plata'); assert.ok(T.ofrece().some(x => x.sit === 'sin_plata')); assert.notEqual(T.ofrece().map(x => x.id).join(), antes);
    T.ca.elegir('objetivo', 'compromiso'); assert.ok(T.ofrece().length > 0);
    T.ca.elegir('perfil', 'cualquier-cosa'); T.ca.elegir('canal', '__proto__');
    assert.equal(T.ca.paraProbar.estado().canal, 'whatsapp');
    assert.doesNotMatch(T.crudo(), /<select id="caDia/);
  });

  test('un nombre con código adentro no se ejecuta en ninguna parte', async () => {
    const malo = '<img src=x onerror=alert(1)> "\'); alert(2)//';
    const T = await abrir({ socios: [Object.assign({}, CARLOS, { nombre: malo })], prestamos: [atrasado({ socioNombre: malo })] });
    T.ca.abrir('C1', 'P2'); const pantallas = [T.crudo()];
    ['sms', 'llamada', 'voz', 'app'].forEach(c => { T.ca.elegir('canal', c); pantallas.push(T.crudo()); });
    T.ca.marcar('promesa'); pantallas.push(T.crudo()); T.casillas({ caMonto: '50000', caFecha: HOY, caHora: '15:00' }); T.ca.guardarPromesa();
    pantallas.push(T.crudo(), T.el('tblCompromisos').innerHTML, T.el('avisoCompromisos').innerHTML, T.lista());
    pantallas.forEach((h, i) => { assert.doesNotMatch(visible(h), /[ap]\. m\.\./, 'dos puntos seguidos en la pantalla ' + i); assert.doesNotMatch(h, /<img/i, 'pantalla ' + i); assert.doesNotMatch(h, /onclick="[^"]*alert\(2\)/, 'pantalla ' + i); });
  });
});

/* ========================================================= mandar, y lo que queda */
describe('mandar un mensaje', () => {
  test('WhatsApp: a su celular, con ese texto, y queda en su historia una vez y con nombre', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2');
    const q = T.ofrece()[0], u = enlaceWA(T);
    assert.equal(u.origin + u.pathname, 'https://wa.me/573112457788'); assert.equal(u.searchParams.get('text'), q.texto);
    T.ca.mandado(); T.ca.mandado();
    assert.match(T.hoja(), /Le mandaste/); assert.equal(enlaceWA(T), null, 'después de mandarlo no se ofrece otro cobro');
    const g = T.socio('C1').gestiones; assert.equal(g.length, 1);
    assert.deepEqual([g[0].fecha, g[0].canal, g[0].plantilla, g[0].dias, g[0].credito, g[0].texto, g[0].tipo], [HOY, 'whatsapp', q.id, 14, 'P2', q.texto, 'cobro']);
    assert.ok(B.PERFILES[g[0].perfil]);
    T.ev("verHistoriaCobro('C1')");
    assert.ok(T.hoja().includes('«' + B.nombreDe(q.id) + '»'), T.hoja()); assert.doesNotMatch(T.hoja(), /wa\.d11/);
    assert.match(T.lista(), /Hoy ya le escribiste por WhatsApp/);
  });

  test('una palabra cambiada sigue siendo ese mensaje; escrito de nuevo, ya no', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); const q = T.ofrece()[0];
    T.ca.escribir(q.texto + ' Gracias.'); T.ca.mandado(); assert.equal(T.socio('C1').gestiones[0].plantilla, q.id);
    const U = await abrir(); U.ca.abrir('C1', 'P2'); U.ca.escribir('Carlos, soy Joan. ¿Cómo hacemos con lo que quedó de diciembre?'); U.ca.mandado();
    assert.equal(U.socio('C1').gestiones[0].plantilla, 'personal');
  });

  test('con una llave a la vista no hay cómo mandarlo', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.escribir('Hola {nombre_cliente}, son {valor_total}');
    assert.match(visible(T.el('caMandar').innerHTML), /Falta cambiar \{nombre_cliente\}, \{valor_total\} por el dato/);
    assert.doesNotMatch(T.el('caMandar').innerHTML, /wa\.me/);
    T.ca.escribir('   '); assert.match(visible(T.el('caMandar').innerHTML), /Escribe el mensaje/);
  });

  test('si no quedó guardado, no dice que quedó', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2');
    T.ev('_otraPestanaEscribio = () => true; guardar = () => { _libroSinGuardar = true; }');
    T.ca.mandado(); assert.equal(T.socio('C1').gestiones.length, 0); assert.match(T.avisos().join(), /No quedó anotado/);
    T.ca.marcar('quiere'); assert.equal(T.db().gestiones.length, 0);
  });

  test('SMS: pasa por el cuadro de siempre, y queda con el nombre de ese mensaje', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.elegir('canal', 'sms');
    const q = T.ofrece()[0]; assert.match(q.id, /^sms\./); T.ca.mandarSMS();
    assert.equal(T.titulo(), '✉️ Mensaje de texto a Carlos Rincón');
    T.el('smsTexto').value = T.ev('_sms.escrito'); assert.equal(T.el('smsTexto').value, q.texto);
    await T.ev('mandarSMS()'); await asentar(10);
    const salio = T.N.pedidos.find(p => p.fn === 'enviar_mensajes'); assert.ok(JSON.stringify(salio.cuerpo).includes('Responde SALIR'));
    const g = T.socio('C1').gestiones; assert.equal(g.length, 1);
    assert.deepEqual([g[0].canal, g[0].plantilla, g[0].dias, g[0].credito], ['sms', q.id, 14, 'P2']); assert.match(g[0].texto, /Responde SALIR/);
    /* Y el botón de siempre sigue mandando el de siempre. */
    T.ev("abrirSMS('C2','P1')"); T.el('smsTexto').value = T.ev('_sms.escrito'); assert.notEqual(T.el('smsTexto').value, q.texto); await T.ev('mandarSMS()'); await asentar(10);
    assert.doesNotMatch(T.socio('C2').gestiones[0].plantilla, /^sms\./);
  });

  test('todos los SMS que ofrece caben en uno solo, con los datos de verdad', async () => {
    const T = await abrir({ prestamos: [quincenal(), atrasado({ capital: 1450000 }), deDora({ cicloActual: '2026-12-28' })] });
    for (const id of ['C1', 'C2', 'C3']) { T.ca.abrir(id, ''); T.ca.elegir('canal', 'sms');
      for (const s of ['inicio', 'persuade', 'sin_plata', 'rompio']) { T.ca.elegir('situacion', s); for (const q of T.ofrece()) { T.P.ctx._t = q.texto; assert.equal(T.ev('SmsAUno.armar(_t, CobranzaEnvio).pedazos'), 1, q.texto); } } }
  });

  test('quien respondió SALIR no recibe SMS, y sin app no hay aviso de la app', async () => {
    const T = await abrir({ socios: [Object.assign({}, CARLOS, { noSMS: true })], prestamos: [atrasado()] });
    T.ca.abrir('C1', 'P2'); T.ca.elegir('canal', 'sms'); assert.match(T.hoja(), /Respondió SALIR/); assert.doesNotMatch(T.crudo(), /mandarSMS/);
    T.ca.elegir('canal', 'app'); assert.match(T.hoja(), /no tiene la app/); assert.doesNotMatch(T.crudo(), /mandarApp/);
    T.ca.elegir('canal', 'whatsapp'); assert.ok(enlaceWA(T));
  });

  test('al chat de su app: abre su conversación con ese texto', async () => {
    const T = await abrir(); T.P.ctx._van = []; T.ev('escribirlePorLaApp = (d,id,t,o) => _van.push([d,id,t,o&&o.canal])');
    T.ca.abrir('C2', 'P1'); T.ca.elegir('canal', 'app'); const q = T.ofrece()[0]; T.ca.mandarApp();
    assert.deepEqual(copia(T.P.ctx._van), [['ficha', 'C2', q.texto, 'servicio']]);
    assert.deepEqual(T.socio('C2').gestiones.map(g => [g.canal, g.plantilla]), [['app', q.id]]);
    assert.match(T.lista() + T.el('tblNoToca').innerHTML, /./);
  });

  test('la nota de voz lleva las cifras en palabras', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.elegir('canal', 'voz');
    T.ofrece().forEach(q => { assert.doesNotMatch(q.texto, /\$|\d{3}/, q.texto); assert.doesNotMatch(q.texto, /[{}]/); });
    T.ca.mandado(); assert.equal(T.socio('C1').gestiones[0].canal, 'voz');
  });

  test('si para lo que se busca no hay mensaje en su caso, se dice que salen los de siempre', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); assert.doesNotMatch(T.hoja(), /Para eso no hay/); T.ca.elegir('objetivo', 'compromiso'); assert.doesNotMatch(T.hoja(), /Para eso no hay/);
    T.ca.elegir('objetivo', 'agradecer'); assert.match(T.hoja(), /Para eso no hay un mensaje en este caso/); assert.equal(T.ofrece().length, 3);
  });

  test('entre comillas va lo que la persona dice; lo que hace, no', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.elegir('canal', 'llamada'); const suyo = T.crudo();
    T.ev("alCobranza('biblioteca')"); T.ca.bib('canal', 'llamada');
    for (const h of [suyo, T.crudo()]) { assert.match(h, /<summary>«No tengo plata»<\/summary>/); assert.match(h, /<summary>Se enoja o grita<\/summary>/); }
  });

  test('el guion de llamada trae su celular, sus datos y no pregunta por qué no ha pagado', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.elegir('canal', 'llamada');
    assert.match(T.hoja(), /Su celular: 311 245 7788/); assert.match(T.hoja(), /¿Hablo con Carlos\? Te habla Joan, de Tu Garantía/);
    assert.match(T.hoja(), /quedamos en \(valor\) el \(día\) a las \(hora\)/); assert.doesNotMatch(T.hoja(), /[{}]/);
    /* A quien ya dijo algo no se le empieza de cero. */
    T.ca.elegir('situacion', 'sin_plata'); assert.match(T.hoja(), /Te llamo por lo que nos contaste/); T.ca.elegir('situacion', 'rompio'); assert.doesNotMatch(T.hoja(), /Habíamos quedado/, 'nunca quedó en nada');
    T.ca.elegir('situacion', 'inicio'); T.ca.marcar('no_contesta');
    assert.deepEqual(T.db().gestiones.map(g => [g.tipo, g.canal, g.senal]), [['no_contesta', 'llamada', 'no_contesta']]);
    assert.equal(T.socio('C1').gestiones.length, 0, 'nadie contestó: no es un contacto');
  });
});

/* ================================================================ lo que contestó */
describe('¿qué contestó?', () => {
  test('un toque lo anota, y lo siguiente que ofrece es para eso', async () => {
    for (const [senal, tipo, sit] of [['sin_plata', 'no_quiere', 'sin_plata'], ['ya_pago', 'ya_pago', 'ya_pago'], ['quiere', null, 'quiere'], ['canal', null, 'canal'], ['reclamo', null, 'reclamo']]) {
      const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.marcar(senal);
      const g = T.db().gestiones; assert.equal(g.length, 1); assert.equal(g[0].senal, senal); assert.equal(g[0].persona_id, 'C1');
      assert.ok(T.ev('!!TIPOS_GESTION[' + JSON.stringify(g[0].tipo) + ']'), senal + ': ' + g[0].tipo + ' no es un tipo de los de siempre');
      assert.ok(T.ofrece().some(x => x.sit === sit), senal + ' → ' + T.ofrece().map(x => x.sit));
      T.ev("verHistoriaCobro('C1')"); assert.ok(T.hoja().length > 80);
    }
  });

  test('por teléfono y con alguien del otro lado, queda también como contacto de hoy', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.elegir('canal', 'llamada'); T.ca.marcar('despues');
    assert.deepEqual(T.socio('C1').gestiones.map(g => g.canal), ['llamada']); assert.match(T.lista(), /Hoy ya hablaste con esta persona/);
  });

  test('por SMS o voz no se inventa por dónde contestó', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.elegir('canal', 'sms'); T.ca.marcar('quiere'); assert.equal(T.db().gestiones[0].canal, '');
  });
});

/* =============================================================== los compromisos */
describe('quedó en pagar', () => {
  const prometer = async (o, dia, hora, monto) => { const T = await abrir(o); T.ca.abrir('C1', 'P2'); T.ca.marcar('promesa'); T.casillas({ caMonto: monto || '268000', caFecha: dia, caHora: hora || '' }); T.ca.guardarPromesa(); return T; };

  test('pide cuánto y qué día; sin eso no lo anota', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.marcar('promesa'); assert.equal(T.db().gestiones.length, 0, 'un toque no es un compromiso');
    T.casillas({ caMonto: '100000' }); T.ca.guardarPromesa(); assert.match(T.hoja(), /Falta el día/);
    T.casillas({ caMonto: '100000', caFecha: '2026-12-20' }); T.ca.guardarPromesa(); assert.match(T.hoja(), /Ese día ya pasó/); assert.equal(T.db().gestiones.length, 0);
  });

  test('queda con la frase de siempre y con sus tres datos, y le ofrece mandárselo por escrito', async () => {
    const T = await prometer({}, '2026-12-31', '15:00'), g = T.db().gestiones[0];
    assert.deepEqual(g.promesa, { monto: 268000, fecha: '2026-12-31', hora: '15:00' }); assert.equal(g.tipo, 'promesa');
    assert.equal(g.nota, 'prometió $268.000 para el ' + T.ev("fmtFecha('2026-12-31')") + ' a las 3:00 p. m.');
    assert.ok(T.ofrece().some(x => /\$268\.000.*jueves 31 de diciembre.*3:00 p\. m\./.test(x.texto)), T.ofrece().map(x => x.texto).join('\n'));
    T.ofrece().forEach(x => { assert.equal(x.sit, 'quedo', 'a quien ya dio la fecha no se le cobra otra vez: ' + x.texto); assert.doesNotMatch(x.texto, /el (mañana|hoy)\b/); });
    for (const canal of ['sms', 'voz']) { T.ca.elegir('canal', canal); assert.ok(T.ofrece().length >= 2 && T.ofrece().every(x => x.sit === 'quedo'), canal); }
  });

  test('el valor es el que va a deber ese día, y si queda en menos se dice cuánto falta', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ca.marcar('promesa'); T.casillas({}); T.ca.promesaPon('fecha', '2026-12-31');
    const ese = (await T.otroDia('2026-12-31T10:30:00-05:00')).ev('vencidoHoy(DB.prestamos[1])');
    assert.equal(T.ca.paraProbar.estado().promesa.monto, ese); assert.doesNotMatch(T.hoja(), /le quedan/);
    T.ca.promesaPon('monto', '$200.000'); assert.match(T.hoja(), new RegExp('Ese día debe \\' + T.ev('COP(' + ese + ')').replace(/\./g, '\\.') + ': con \\$200\\.000 le quedan'));
    T.ca.promesaPon('fecha', '2027-01-02'); assert.equal(T.ca.paraProbar.estado().promesa.monto, 200000, 'lo que él escribió no se le cambia');
    T.ca.guardarPromesa(); assert.match(T.hoja(), /Compromiso anotado: \$200\.000, el sábado 2 de enero\. Ese día debe/);
  });

  test('si después de dar la fecha dice que no tiene, se le ofrece otra salida', async () => {
    const T = await prometer({}, '2026-12-31', '15:00'), d = await T.otroDia('2026-12-30T09:00:00-05:00'); d.ca.abrir('C1', 'P2');
    assert.ok(d.ofrece().every(x => x.sit === 'quedo')); d.ca.marcar('sin_plata'); assert.ok(d.ofrece().some(x => x.sit === 'sin_plata'), d.ofrece().map(x => x.id).join()); assert.ok(d.ofrece().every(x => x.sit !== 'quedo'));
  });

  test('hasta ese día no sale marcado para la tanda, y dice por qué; no es un candado', async () => {
    const T = await prometer({ prestamos: [quincenal(), atrasado()] }, '2026-12-31', '15:00');
    assert.match(T.lista(), /🤝 Quedó en pagar el jueves 31 de diciembre a las 3:00 p\. m\./);
    assert.equal(T.ev("_cob.marcados['C1']"), false); T.ev('marcarTodoCob(true)'); assert.equal(T.ev("_cob.marcados['C1']"), true);
    assert.match(T.compromisos(), /Carlos Rincón \$268\.000, el jueves 31 de diciembre a las 3:00 p\. m\. En pie/); assert.equal(T.tablero(), '', 'todavía no es ese día');
  });

  test('ese día sale en el Tablero; pasada la hora lo dice; al otro día también', async () => {
    const T = await prometer({}, '2026-12-31', '15:00');
    const m = await T.otroDia('2026-12-31T09:00:00-05:00'); assert.match(m.tablero(), /Quedó en pagar: Carlos a las 3:00 p\. m\.\. ?Ver|Quedó en pagar: Carlos a las 3:00 p\. m\./);
    const t = await T.otroDia('2026-12-31T16:00:00-05:00'); assert.match(t.tablero(), /Carlos a las 3:00 p\. m\., ya pasó/); assert.match(t.compromisos(), /Ya pasó la hora/);
    const s = await T.otroDia('2027-01-01T09:00:00-05:00'); assert.match(s.tablero(), /Carlos \(era ayer\)/); assert.match(s.compromisos(), /No llegó el pago/);
    s.ca.abrir('C1', 'P2'); assert.ok(s.ofrece().some(x => x.sit === 'rompio'), s.ofrece().map(x => x.id).join());
    assert.equal(s.ev("_cob.marcados['C1']"), true, 'ya no está a tiempo');
  });

  test('si pagó, se quita solo: nadie tiene que decir que cumplió', async () => {
    const T = await prometer({}, '2026-12-31', ''), d = await T.otroDia('2026-12-31T11:00:00-05:00');
    d.ev("pagarTotal('P2')"); d.ev('render()'); assert.equal(d.cred('P2').pagado, true, d.avisos().join());
    assert.equal(d.tablero(), ''); assert.equal(d.compromisos(), ''); assert.equal(d.el('cardCompromisos').style.display, 'none');
    assert.equal(d.ca.paraProbar.historiaDe(d.socio('C1')).promesas[0].estado, 'cumplida');
    d.ca.abrir('C1', 'P2'); assert.ok(d.ofrece().length > 0 && d.ofrece().every(x => x.sit === 'gracias'), d.ofrece().map(x => x.texto).join('\n'));
    assert.ok(d.ofrece().every(x => !/te quedan|pendiente/i.test(x.texto)), 'ya no debe nada');
  });

  test('un abono menor que lo prometido no es cumplir', async () => {
    const T = await prometer({}, '2026-12-30', ''), d = await T.otroDia('2026-12-30T11:00:00-05:00');
    d.el('abCap').value = '50000'; d.ev("abonarCapital('P2','2026-12-30')"); d.ev('render()'); assert.equal(d.cred('P2').abonosCapital.length, 1, d.avisos().join());
    const s = await d.otroDia('2026-12-31T09:00:00-05:00'); assert.match(s.compromisos(), /Pagó \$50\.000/);
  });

  test('«📝 Anotar» también lo guarda con hora y avisa; y las promesas de antes, que son solo una frase, se leen', async () => {
    const T = await abrir(); T.ev("anotarCobro('C1','P2',1)"); T.casillas({ aMonto: '100000', aFecha: '2026-12-30', aHora: '10:00', aNota: 'le pagan ese día' });
    T.ev('document.querySelector = s => s.includes("aQuien") ? {value:"yo"} : s.includes("aTipo") ? {value:"promesa"} : null'); T.ev('pintarConsecuenciaAnotar()'); assert.match(T.el('aPromesa').innerHTML, /id="aHora" type="time"/);
    T.ev('guardarAnotacionCobro()'); const g = T.db().gestiones[0];
    assert.deepEqual(g.promesa, { monto: 100000, fecha: '2026-12-30', hora: '10:00' }); assert.match(g.nota, /^prometió \$100\.000 para el .* a las 10:00 a\. m\. · le pagan ese día$/);
    const vieja = [{ id: 'loc-1', persona_id: 'C1', tipo: 'promesa', nota: 'prometió $268.000 para el ' + T.ev("fmtFecha('2026-12-29')"), cuando: '2026-12-27T15:00:00.000Z', quien: 'Laura' }];
    const U = await abrir({ gestiones: vieja }); assert.match(U.tablero(), /Quedó en pagar: Carlos/);
  });

  test('un acuerdo que congela el precio también es un compromiso, y se cobra lo pactado', async () => {
    const T = await abrir({ prestamos: [atrasado({ acuerdo: { pactadoEl: '2026-12-28', pactadaPara: '2026-12-31', monto: 66000, costo: 40000, mora: 26000, diasMora: 13 } })] });
    assert.match(T.compromisos(), /\$66\.000, el jueves 31 de diciembre Con acuerdo/); T.ca.abrir('C1', 'P2'); assert.match(T.hoja(), /Tiene un acuerdo: paga \$66\.000 el jueves 31 de diciembre\./);
    const d = T.ca.paraProbar.datosPara(T.ca.paraProbar.mirar('C1', 'P2'), 'whatsapp'); assert.equal(d.valor_total, '$66.000'); assert.equal(d.valor_recargo, null); assert.equal(d.valor_manana, null);
    const s = await T.otroDia('2027-01-02T09:00:00-05:00'); assert.match(s.compromisos(), /No llegó el pago/); s.ca.abrir('C1', 'P2'); assert.ok(s.ofrece().some(x => x.sit === 'rompio'));
  });

  test('quien tocó «Pagar crédito» en su app recibe lo que le falta para pagar, no un cobro', async () => {
    const conv = (texto, en) => ({ cedula: '52000111', nombre: 'Ana Pérez', ultimo: texto, ultimo_de: 'socio', ultimo_en: new Date(en).toISOString(), sin_leer: 1 });
    const T = await abrir({ convs: [conv(EP.pide('$240.000', 'CR-0001'), T0 - 600000)] }); T.ev("irA('tumipay')"); await asentar(30);
    assert.equal(T.ca.paraProbar.mirar('C2', 'P1').sit, 'quiere'); T.ca.abrir('C2', 'P1'); assert.ok(T.ofrece().every(x => x.sit === 'quiere'), T.ofrece().map(x => x.id).join());
    const U = await abrir({ convs: [conv(EP.avisa('$240.000', 'CR-0001'), T0 - 600000)], prestamos: [quincenal({ enlacePago: { url: 'https://link.topup.com.co/payments/main?s=abc123', monto: 240000, que: 'todo', debe: 240000, recibido: 0, vence: new Date(T0 + DIA).toISOString(), puesto: new Date(T0 - 2 * 3600000).toISOString() } })] });
    U.ev("irA('tumipay')"); await asentar(30); assert.equal(U.ca.paraProbar.mirar('C2', 'P1').sit, 'ya_pago');
    /* Lo que sigue es mirarlo y registrarlo, y el botón está ahí mismo. */
    U.ca.abrir('C2', 'P1'); assert.match(U.hoja(), /Dice que ya pagó \$240\.000\./); assert.match(U.crudo(), /onclick="EnlacesPagoCRM\.cobrar\('P1'\)"/);
  });

  test('a quien espera su página de pago, lo primero es ponérsela; y no se le manda a donde ya estuvo', async () => {
    const T = await abrir({ convs: [{ cedula: '52000111', nombre: 'Ana Pérez', ultimo: EP.pide('$240.000', 'CR-0001'), ultimo_de: 'socio', ultimo_en: new Date(T0 - 600000).toISOString(), sin_leer: 1 }] });
    T.ev("irA('tumipay')"); await asentar(30); T.ca.abrir('C2', 'P1');
    assert.match(T.hoja(), /Está esperando su página de pago/); assert.match(T.crudo(), /onclick="EnlacesPagoCRM\.cuadro\('P1'\)"/);
    assert.ok(T.ofrece().length >= 1); T.ofrece().forEach(x => { assert.equal(B.porId(x.id).si, 'espera', x.id); assert.doesNotMatch(x.texto, /https?:|en qué paso|no te abre/, x.texto); });
    for (const c of ['sms', 'voz', 'app']) { T.ca.elegir('canal', c); assert.deepEqual(T.ofrece(), [], 'mientras espera no se le cobra por ' + c); assert.match(T.hoja(), /Está esperando su página de pago/); }
    /* Con el enlace puesto ya no espera nada. */
    T.ev('DB.prestamos[0].enlacePago = ' + JSON.stringify({ url: 'https://link.topup.com.co/payments/main?s=abc123', monto: 240000, que: 'todo', debe: 240000, recibido: 0, vence: new Date(T0 + DIA).toISOString(), puesto: new Date(T0).toISOString() }));
    T.ca.abrir('C2', 'P1'); assert.doesNotMatch(T.hoja(), /Está esperando su página/); assert.equal(T.ca.paraProbar.mirar('C2', 'P1').banderas.con_enlace, true);
    const hay = new Set(); for (let i = 0; i < 6; i++) { T.ofrece().forEach(x => hay.add(x.texto)); T.ca.otras(); } assert.ok([...hay].some(t => t.includes('https://link.topup.com.co/payments/main?s=abc123')), [...hay].join('\n'));
    /* Uno que ya no cobra lo que debe no se le manda a nadie. */
    T.ev('DB.prestamos[0].enlacePago.debe = 200000'); assert.equal(T.ca.paraProbar.mirar('C2', 'P1').banderas.con_enlace, false); T.ev('DB.prestamos[0].enlacePago.debe = 240000; DB.prestamos[0].enlacePago.vence = "2026-12-29T10:00:00.000Z"'); assert.equal(T.ca.paraProbar.mirar('C2', 'P1').banderas.con_enlace, false);
    /* Y a quien no tocó nada no se le inventa. */
    T.ca.abrir('C1', 'P2'); assert.doesNotMatch(T.hoja(), /página de pago/);
  });
});

/* ==================================================================== los pagos */
describe('los pagos que ve el sistema', () => {
  test('suman lo mismo que lo recibido, en todo lo que el CRM sabe cobrar', async () => {
    const T = await abrir({ prestamos: [quincenal(), atrasado(), deDora(), aCuotas(), quincenal({ id: 'P7', numero: 7, socioId: 'C3', fechaDesembolso: '2026-12-01', cicloActual: '2026-12-15' })] });
    T.el('abCap').value = '50000'; T.ev("abonarCapital('P1','" + HOY + "')");
    T.ev("pagarTotal('P2')");
    T.ev("registrarProrroga('P4')");
    T.ev("cobrarCuotaDelPlan(DB.prestamos.find(p=>p.id==='P3'),'" + HOY + "')");
    T.ev("pagarTotal('P7',{montoRecibido:150000,condonaCosto:0,condonaMora:0,motivo:'x'})");
    let con = 0;
    for (const p of T.db().prestamos) { const L = T.ca.paraProbar.pagosDe(p), suma = L.reduce((t, x) => t + x.monto, 0), real = PU.recibidoDelCredito(p);
      assert.ok(Math.abs(suma - real) <= L.length, p.id + ': ' + suma + ' y recibió ' + real); if (real > 0) { con++; assert.ok(L.length > 0 && L.every(x => /^\d{4}-\d\d-\d\d$/.test(x.fecha) && x.credito === p.id)); } }
    assert.ok(con >= 4, 'la prueba no cobró nada: ' + con + ' · ' + T.avisos().join(' | '));
    const h = T.ca.paraProbar.historiaDe(T.socio('C1')); assert.equal(h.cerrados.length, 1); assert.equal(h.cerrados[0].aTiempo, false); assert.equal(h.cerrados[0].diasTarde, 14);
  });

  test('una bienvenida, un recibo o una invitación no cuentan como cobro sin respuesta', async () => {
    const g = ['bienvenida', 'recibo', 'invitacion'].map((k, i) => ({ fecha: '2026-12-2' + (5 + i), canal: 'whatsapp', plantilla: k }));
    const T = await abrir({ socios: [Object.assign({}, CARLOS, { gestiones: g })], prestamos: [atrasado()] });
    assert.notEqual(T.ca.paraProbar.mirar('C1', 'P2').perfil.id, 'evita');
    const U = await abrir({ socios: [Object.assign({}, CARLOS, { gestiones: g.map(x => Object.assign({}, x, { plantilla: 'mora' })) })], prestamos: [atrasado()] });
    assert.equal(U.ca.paraProbar.mirar('C1', 'P2').perfil.id, 'evita'); U.ca.abrir('C1', 'P2'); assert.ok(U.ofrece().some(x => x.sit === 'no_contesta'));
  });

  test('las 8 de la noche de hoy son hoy, no mañana', async () => {
    const T = await abrir({ ahora: '2026-12-29T20:30:00-05:00' }); T.ca.abrir('C1', 'P2'); T.ca.marcar('quiere');
    /* El día es el del CRM, que es el del computador: la suite también corre en otro huso. */
    const h = T.ca.paraProbar.historiaDe(T.socio('C1')); assert.equal(h.senales[0].fecha, T.ev('hoyISO()'));
  });
});

/* =============================================================== la biblioteca */
describe('📚 la biblioteca y lo que Joan cambia', () => {
  test('se escoge el día, el cliente, lo que se busca y el canal', async () => {
    const T = await abrir(); T.ev("alCobranza('biblioteca')"); assert.equal(T.titulo(), '📚 Biblioteca de mensajes');
    for (const e of B.ETAPAS) for (const c of Object.keys(B.CANALES)) { T.ca.bib('canal', c); T.ca.bib('etapa', e.id); assert.ok(T.hoja().includes(e.meta), e.id + c); assert.doesNotMatch(T.hoja(), /No hay mensajes con eso/, e.id + '/' + c); }
    T.ca.bib('canal', 'whatsapp'); T.ca.bib('perfil', 'desconfia'); assert.ok(T.hoja().includes(B.PERFILES.desconfia.estrategia));
  });

  test('un texto cambiado es el que sale, y se puede volver al de antes', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); const id = T.ofrece()[0].id;
    T.ev("alCobranza('biblioteca')"); T.ca.bib('etapa', 'd11'); T.ca.bibEditar(id); T.ca.bibEscribir('{nombre_cliente}, este lo escribí yo: son {valor_total}.'); T.ca.bibGuardar();
    assert.deepEqual(Object.keys(T.db().config.cobranzaTextos), [id]);
    T.ca.abrir('C1', 'P2'); const mio = T.ofrece().find(x => x.id === id); assert.match(mio.texto, /^Carlos, este lo escribí yo: son \$\d/);
    T.ev("alCobranza('biblioteca')"); T.ca.bib('etapa', 'd11'); T.ca.bibEditar(id); T.ca.bibOriginal(); assert.deepEqual(T.db().config.cobranzaTextos, {});
  });

  test('no se guarda una llave que no existe, ni un SMS que se pague doble', async () => {
    const T = await abrir(); T.ev("alCobranza('biblioteca')"); T.ca.bibEditar('wa.d1.inicio.a'); T.ca.bibEscribir('Hola {nombre}, tu {cosa}'); T.ca.bibGuardar(); assert.match(T.hoja(), /No conozco \{cosa\}/);
    T.ca.bib('canal', 'sms'); T.ca.bibEditar('sms.d1.inicio.a'); T.ca.bibEscribir('Tu Garantia: {nombre_cliente}, ' + 'esto es muy largo '.repeat(9) + '{valor_total}'); T.ca.bibGuardar(); assert.match(T.hoja(), /se pagaría doble/);
    assert.equal(T.db().config.cobranzaTextos, undefined);
  });

  test('«No ofrecerlo» lo saca de las sugerencias', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); const id = T.ofrece()[0].id; T.ev("alCobranza('biblioteca')"); T.ca.bib('etapa', 'd11'); T.ca.bibCallar(id);
    T.ca.abrir('C1', 'P2'); for (let i = 0; i < 5; i++) { assert.ok(!T.ofrece().some(x => x.id === id)); T.ca.otras(); }
    T.ev("alCobranza('biblioteca')"); T.ca.bib('etapa', 'd11'); T.ca.bibCallar(id); assert.deepEqual(T.db().config.cobranzaTextos, {});
  });
});

/* ===================================================================== medir */
describe('📊 cuáles funcionan', () => {
  const mandado = (f, id, canal) => ({ fecha: f, hora: f + 'T15:00:00.000Z', canal: canal || 'whatsapp', plantilla: id, tipo: 'cobro', grupo: 'cobranzas', origen: 'crm', dias: 4, perfil: 'olvida' });

  test('vacía lo dice, sin un porcentaje inventado', async () => {
    const T = await abrir(); T.ev("alCobranza('medir')"); assert.match(T.hoja(), /Todavía no hay mensajes que medir/); assert.doesNotMatch(T.hoja(), /\d+ %|NaN|undefined|Infinity/);
  });

  test('un pago cuenta para el mensaje que lo trajo, y con pocos casos se dicen los casos', async () => {
    const T = await abrir({ ahora: '2026-12-29T10:30:00-05:00', socios: [Object.assign({}, CARLOS, { gestiones: [mandado('2026-12-19', 'wa.d4.inicio.a')] }), Object.assign({}, DORA, { gestiones: [mandado('2026-12-19', 'wa.d4.inicio.b')] })],
      prestamos: [atrasado({ pagado: true, fechaPagado: '2026-12-20', cicloPago: '2026-12-15', gananciaPago: 50000, recargoMora: 10000 }), deDora()] });
    T.ev("alCobranza('medir')"); const h = T.hoja();
    assert.match(h, /1 de 2/); assert.match(h, /todavía son pocos/); assert.match(h, /Entró después de cobrar \$250\.000/); assert.doesNotMatch(h, /NaN|undefined|Infinity/);
    const suNombre = B.nombreDe('wa.d4.inicio.a'); assert.ok(h.includes('Cuarto y quinto día: ' + suNombre.charAt(0).toLowerCase() + suNombre.slice(1)), h); assert.match(h, /Uno contra otro/); assert.match(h, /Falta mandar 29 veces el primero y 29 veces el segundo/);
    T.casillas({}); T.el('caCSms').value = '45'; T.el('caCHora').value = '9.000'; T.ca.guardarCostos(); assert.deepEqual(T.db().config.cobranzaCostos, { sms: 45, hora: 9000 }); assert.match(T.hoja(), /cobrar cada \$1\.000 cuesta \$\d/);
  });
});

/* ===================================================================== el asesor */
describe('el asesor', () => {
  const p = o => Object.assign({ id: 'C1', tipo: 'cliente', etapa: 'M1-2', nombre: 'CARLOS Rincón', celular: '3112457788', saldo: 268000, saldo_total: 268000, creditos: 1, fecha_pago: '2026-12-15', al_dia_de: '2026-12-29T13:00:00Z', gestion: null }, o);
  const abre = async quien => { const T = await abrir(); T.P.ctx._p = quien; T.ev('CARTERA_EQUIPO = { yo: { nombre: "Laura Mesa", rol: "asesor" }, gente: [_p] }'); T.ev('pantallaMensajeEq(_p)'); return T; };

  test('arriba, los mensajes con la cifra y la fecha de esa persona; abajo, los de siempre', async () => {
    const T = await abre(p()), h = T.hoja(); assert.match(h, /🧠 Para cobrarle hoy/); assert.match(h, /Los de siempre/);
    const m = /<textarea id="txtEq"[^>]*>([\s\S]*?)<\/textarea>/.exec(T.crudo())[1]; assert.match(m, /Carlos/); assert.doesNotMatch(m, /[{}]/);
    assert.equal((T.crudo().match(/name="plEq"[^>]*checked/g) || []).length, 1); assert.match(h, /Te habla Laura, de Tu Garantía/); assert.doesNotMatch(h, /[{}]|undefined|null/);
    T.ca.equipo('situacion', 'sin_plata'); assert.match(T.el('caEquipo').innerHTML, /value="sin_plata" selected/); assert.ok(T.el('txtEq').value.length > 20);
    assert.match(T.el('caEquipoLlamar').innerHTML, /Te llamo por lo que nos contaste/, 'el guion de la llamada cambia con lo que contestó');
    /* «Ver otros» trae otros, y al acabarse vuelve a empezar: nunca se queda en blanco. */
    const uno = T.el('txtEq').value, vistos = new Set([uno]); for (let i = 0; i < 6; i++) { T.ca.equipoOtros(); assert.ok(T.el('txtEq').value); vistos.add(T.el('txtEq').value); } assert.ok(vistos.size >= 2, [...vistos].join('\n'));
  });

  test('el asesor también escoge qué busca, y si para eso no hay mensaje en su caso, se le dice', async () => {
    const T = await abre(p()), caja = () => T.el('caEquipo').innerHTML; assert.match(T.crudo(), /for="caEObj">Qué buscas</); assert.match(T.crudo(), /Lo que mejor funcione/);
    /* De qué mensaje de la biblioteca salió cada texto ofrecido. */
    const suyos = () => [...caja().matchAll(/white-space:pre-line">([^<]+)</g)].map(m => { const t = m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); return B.TODOS.find(q => q.canal === 'whatsapp' && new RegExp('^' + q.texto.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '.+') + '$', 's').test(t)); });
    for (const ob of ['compromiso', 'alternativa']) {
      T.ca.equipo('objetivo', ob); assert.match(caja(), new RegExp('value="' + ob + '" selected')); const L = suyos(); assert.ok(L.length && L.every(m => m && m.objetivo === ob), ob + ': ' + L.map(m => m && m.id));
      assert.ok(T.el('txtEq').value.length > 20); assert.doesNotMatch(caja(), /Para eso no hay/);
    }
    /* A quien no ha pagado no hay qué agradecerle: salen los de su caso, y se dice. */
    T.ca.equipo('objetivo', 'agradecer'); assert.match(caja(), /Para eso no hay un mensaje en este caso/); assert.ok(suyos().length);
    T.ca.equipo('objetivo', '__proto__'); assert.match(caja(), /value="agradecer" selected/); T.ca.equipo('objetivo', ''); assert.doesNotMatch(caja(), /Para eso no hay/);
  });

  test('lo que se manda queda junto al botón: las de siempre van plegadas, y abiertas si no hay otra', async () => {
    const T = await abre(p()), c = T.crudo(); assert.match(c, /<details><summary>Los de siempre<\/summary>/);
    assert.ok(c.indexOf('id="caEquipo"') < c.indexOf('Los de siempre') && c.indexOf('Los de siempre') < c.indexOf('id="txtEq"') && c.indexOf('id="txtEq"') < c.indexOf('id="caEquipoLlamar"'));
  });

  test('una cifra de ayer no sale en el mensaje, y se le dice', async () => {
    const T = await abre(p({ al_dia_de: '2026-12-27T13:00:00Z' })), h = T.hoja(); assert.match(h, /La cifra que tienes es del 27 de diciembre y ha subido desde entonces/);
    const bloque = T.crudo().split('Los de siempre')[0]; assert.doesNotMatch(bloque, /\$268\.000/);
  });

  test('con varios créditos habla del primero y le dice la suma', async () => {
    const T = await abre(p({ creditos: 2, saldo: 268000, saldo_total: 508000 })), h = T.hoja(); assert.match(h, /Tiene 2 créditos\. Esto habla del que vence primero; en total son \$508\.000\./);
    assert.doesNotMatch(/<textarea id="txtEq"[^>]*>([\s\S]*?)<\/textarea>/.exec(T.crudo())[1], /508/);
  });

  test('a un prospecto, o a un cliente que no debe, le sale la pantalla de siempre', async () => {
    for (const q of [p({ tipo: 'prospecto', etapa: 'PC', fecha_pago: '' }), p({ saldo: '', saldo_total: '', fecha_pago: '' })]) { const T = await abre(q); assert.doesNotMatch(T.hoja(), /Para cobrarle hoy|undefined/); assert.match(T.crudo(), /<textarea id="txtEq"/); }
  });

  test('«prometió» pide cuánto, qué día y a qué hora, y viaja en una frase que el CRM de Joan entiende', async () => {
    const T = await abre(p()); T.P.ctx._van = []; T.ev('rpcEquipo = (f,c) => { _van.push([f,c]); return Promise.resolve({ ok:true, j:{ ok:true } }); }; refrescarCarteraEq = () => {}');
    T.ev("anotarGestionEq('C1')"); T.ev('document.querySelector = s => s.includes("gTipo") ? {value:"promesa"} : null'); T.ev('pintarPromesaEq()'); assert.match(T.el('gPromesa').innerHTML, /id="gHora"/);
    T.el('gMonto').value = '100000'; T.el('gFecha').value = '2026-12-31'; T.el('gHora').value = '15:00'; T.el('gNota').value = 'le pagan ese día'; T.ev('guardarGestionEq()'); await asentar(5);
    const nota = T.P.ctx._van[0][1].p_nota; assert.match(nota, /^prometió \$100\.000 para el .* a las 3:00 p\. m\. · le pagan ese día$/);
    const U = await abrir({ gestiones: [{ id: 9, persona_id: 'C1', tipo: 'promesa', nota, cuando: '2026-12-29T15:00:00.000Z', quien: 'Laura' }] }); assert.match(U.compromisos(), /Carlos Rincón \$100\.000, el jueves 31 de diciembre a las 3:00 p\. m\./);
  });
});

/* ================================================================ lo de siempre */
describe('nada de lo que había se rompe', () => {
  test('sin los archivos, el CRM es el de antes', async () => {
    const T = await abrir({ banco: { sinAsistente: true } }); assert.doesNotMatch(T.lista(), /Qué le digo/); assert.match(T.lista(), /✉️ SMS<\/button> <button[^>]*>🕘 Su historia/);
    assert.equal(T.ev("_cob.marcados['C1']"), true); T.ev("alCobranza('medir')"); assert.match(T.avisos().join(), /no cargó completa/);
  });

  test('en el celular solo se mira: sin «Qué le digo», y los compromisos sin botones', async () => {
    const T = await abrir({ gestiones: [{ id: 'loc-1', persona_id: 'C1', tipo: 'promesa', nota: '', promesa: { monto: 100000, fecha: HOY, hora: '' }, cuando: '2026-12-28T15:00:00.000Z' }] });
    assert.match(T.lista(), /🧠 Qué le digo/); T.ev('window.CrmRemoto = { activo(){ return true; } }'); T.ev('renderCobranzas()');
    assert.doesNotMatch(T.lista(), /Qué le digo/); assert.match(T.compromisos(), /Carlos Rincón/); assert.doesNotMatch(T.el('tblCompromisos').innerHTML, /<button/);
    const R = require(path.join(RAIZ, 'panel', 'crm-remoto.js')); for (const f of ["CobranzaAsistente.abrir('C1','P2')", 'CobranzaAsistente.mandado()', "alCobranza('medir')"]) assert.equal(R.codigoDeMirar(f), false, f);
  });

  test('el botón sale en las dos tablas, y abre a esa persona', async () => {
    const T = await abrir({ prestamos: [quincenal({ cicloActual: '2027-01-15' }), atrasado()] });
    assert.match(T.lista(), /onclick="CobranzaAsistente\.abrir\('C1','P2'\)"/); assert.match(T.el('tblNoToca').innerHTML, /onclick="CobranzaAsistente\.abrir\('C2','P1'\)"/);
  });

  test('cerrar el cuadro lo olvida', async () => {
    const T = await abrir(); T.ca.abrir('C1', 'P2'); T.ev('cerrarModal()'); assert.equal(T.ca.paraProbar.estado(), null); T.ca.mandado(); T.ca.marcar('quiere'); assert.equal(T.db().gestiones.length + T.socio('C1').gestiones.length, 0);
  });
});
