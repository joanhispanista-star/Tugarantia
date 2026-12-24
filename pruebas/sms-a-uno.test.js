/* ============================================================================
 * «✉️ SMS» AL LADO DE CADA CLIENTE — 15 de diciembre de 2026
 *
 *   node --test pruebas/sms-a-uno.test.js
 *
 * Joan: «agrega un botón al lado de cada cliente en cobranzas para poder enviar
 * mensajes de texto».
 *
 * Lo que vigila:
 *   · que el botón salga en las TRES tablas de Cobranzas, encendido a cualquier
 *     hora, y que solo diga que no cuando no hay con qué o a dónde: sin celular
 *     válido, marcado «respondió SALIR», o sin un crédito abierto;
 *   · que eso se pregunte otra vez al mandar (la pestaña puede llevar horas
 *     abierta) y que un toque doble no mande dos veces;
 *   · que la pantalla diga LA VERDAD: la nube contesta «ok» apenas encola. Si
 *     Cocom lo rechaza, se dice y no se anota; si no contesta, se anota para que no
 *     le llegue dos veces; y nunca se promete que le llegó;
 *   · que lo mandado quede en la ficha con su texto: es lo que sale en «🕘 Su
 *     historia» y lo que deja su casilla sin marcar ese día.
 *
 * 18-dic-2026 — hasta ese día el botón pasaba por una compuerta (la hora, un
 * contacto al día, uno por semana, acuerdo vigente) y donde no se podía salía
 * con candado. Se quitó: el CRM informa, y cuándo escribe lo decide Joan.
 *
 * Nada sale a internet: la nube es de mentira.
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const S = require('../panel/sms-a-uno.js');
const E = require('../app/cobranza-envio.js');
const R = require('../panel/crm-remoto.js');
const { abrirPanel } = require('./banco-panel.js');

const SALIDA = E.SALIDA_SMS.trim();
const visible = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/* ============================================================================
 * 1. EL TEXTO QUE LLEGA
 * ========================================================================== */
describe('armar: lo que de verdad le llega al cliente', () => {
  test('lleva la salida obligatoria al final, una sola vez, y sin tildes', () => {
    const a = S.armar('Tu Garantía: María, mañana vence tu pago.', E);
    assert.ok(a.final.endsWith(' ' + SALIDA));
    assert.equal(a.final.split(SALIDA).length - 1, 1);
    assert.match(a.final, /^Tu Garantia: Maria, /, 'una tilde sola pone a pagar doble');
    assert.equal(a.pedazos, 1);
    assert.equal(a.largo, a.final.length);
  });

  test('si el texto ya traía la salida —pegada o repetida— no va dos veces', () => {
    for (const t of ['Hola Ana, paga hoy. ' + SALIDA, 'Hola Ana, paga hoy. ' + SALIDA + ' ' + SALIDA.toUpperCase()]) {
      const a = S.armar(t, E);
      assert.equal(a.final, 'Tu Garantia: Hola Ana, paga hoy. ' + SALIDA);
    }
  });

  test('vacío no es un mensaje: ni con espacios, ni con solo la salida', () => {
    for (const t of ['', '   \n ', SALIDA]) {
      const a = S.armar(t, E);
      assert.equal(a.vacio, true);
      assert.equal(a.final, '');
    }
  });

  test('mide los pedazos que se pagan, y más de tres no pasa', () => {
    const marco = S.armar('a', E).final.length - 1;   // «Tu Garantia: », el punto y la salida
    assert.equal(S.armar('a'.repeat(160 - marco), E).pedazos, 1);
    assert.equal(S.armar('a'.repeat(161 - marco), E).pedazos, 2);
    assert.equal(S.armar('a'.repeat(400), E).muyLargo, false);
    assert.equal(S.armar('a'.repeat(440), E).muyLargo, true);
  });

  test('siempre dice quién escribe: el cliente ve un código corto, no «Tu Garantía»', () => {
    assert.equal(S.armar('Hola Ana, me confirmas?', E).final, 'Tu Garantia: Hola Ana, me confirmas? ' + SALIDA);
    for (const ya of ['Tu Garantia: Ana, hoy vence tu pago.', 'Hola Ana, te escribo de TU GARANTÍA.']) {
      assert.equal(S.armar(ya, E).final.toLowerCase().split('tu garantia').length - 1, 1, 'la marca salió dos veces');
    }
  });

  test('la salida no se pega a la última palabra', () => {
    assert.match(S.armar('Un abrazo, Joan', E).final, /Un abrazo, Joan\. Responde SALIR/);
    for (const t of ['Pagas hoy?', 'Gracias!', 'Te espero.']) assert.ok(S.armar(t, E).final.includes(t + ' ' + SALIDA), t);
  });

  test('sinSalida deja en la caja solo lo que Joan escribe', () => {
    assert.equal(S.sinSalida('Hola Ana. ' + SALIDA, E), 'Hola Ana.');
    assert.equal(S.sinSalida('Hola Ana.', E), 'Hola Ana.');
  });
});

/* ============================================================================
 * 2. QUÉ CONTESTÓ COCOM
 * ========================================================================== */
const cocom = (codigo, cuerpo) => ({ ok: codigo < 300, estado: codigo < 300 ? 'entregado a Infobip' : 'rechazado', codigo, respuesta: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });
const conEstado = (groupName, name, description) => cocom(200, { bulkId: 'b', messages: [{ messageId: 'm', status: { groupName, name, description } }] });

describe('leer: un «ok» de la nube no es un «salió»', () => {
  test('la tabla entera de respuestas', () => {
    const CASOS = [
      ['todavía no contesta', { ok: true, estado: 'encolado' }, 'espera'],
      ['lo aceptó', conEstado('PENDING', 'PENDING_ACCEPTED', 'Message sent to next instance'), 'salio'],
      ['ya lo entregó', conEstado('DELIVERED', 'DELIVERED_TO_HANDSET', ''), 'salio'],
      ['200 con algo que no se entiende', cocom(200, 'no es json'), 'salio'],
      ['sin saldo', conEstado('REJECTED', 'REJECTED_NOT_ENOUGH_CREDITS', 'Not enough credits'), 'rechazo', /sin saldo/],
      ['pidió no recibir, del lado de ellos', conEstado('REJECTED', 'REJECTED_DND', 'x'), 'rechazo', /Respondió SALIR/],
      ['número malo', conEstado('REJECTED', 'REJECTED_DESTINATION', 'x'), 'rechazo', /ese número no sirve/],
      ['un rechazo que no conozco: qué mirar', conEstado('UNDELIVERABLE', 'RARO', 'Algo nuevo'), 'rechazo', /Cocom no lo aceptó\. Revisa el celular/],
      ['la llave no sirve', cocom(401, { requestError: { serviceException: { messageId: 'UNAUTHORIZED', text: 'Invalid login details' } } }), 'rechazo', /la llave de Cocom que está guardada ya no sirve/],
      ['la llave no tiene permiso', cocom(403, {}), 'rechazo', /no tiene permiso/],
      ['mal pedido', cocom(400, { requestError: { serviceException: { text: 'sender invalid' } } }), 'rechazo', /Cocom no lo aceptó\. Revisa el celular/],
      ['error v3', cocom(400, { errorCode: 'E400', description: 'messages must not be empty' }), 'rechazo', /Cocom no lo aceptó\. Revisa el celular/],
      ['se les cayó a ellos: pudo alcanzar a salir', cocom(503, ''), 'duda'],
      ['la nube no pudo ni tocar la puerta', { ok: false, estado: 'error', detalle: "Couldn't resolve host name" }, 'rechazo', /no pudo hablar con Cocom/],
      ['se agotó la espera: pudo haber salido', { ok: false, estado: 'error', detalle: 'Timeout was reached' }, 'duda'],
      ['nada', null, 'duda'],
      ['la clave cambió en medio', { ok: false, motivo: 'clave' }, 'duda']
    ];
    for (const [que, j, clase, re] of CASOS) {
      const r = S.leer(j);
      assert.equal(r.clase, clase, que);
      if (re) assert.match(r.texto, re, que);
      /* 23-dic-2026 — ni el código ni las palabras del proveedor se pintan (van en `detalle`). */
      assert.doesNotMatch(r.texto, /Algo nuevo|sender invalid|must not be empty|código \d/, que);
      if (clase === 'rechazo') assert.ok(r.texto.length > 10, que + ': un rechazo sin motivo no le sirve a Joan');
    }
  });

  test('lee la respuesta igual si llega como texto o ya como objeto', () => {
    const j = conEstado('REJECTED', 'REJECTED_NOT_ENOUGH_CREDITS', '');
    assert.deepEqual(S.leer(j), S.leer(Object.assign({}, j, { respuesta: JSON.parse(j.respuesta) })));
  });
});

/* ============================================================================
 * 3. MANDARLO
 * ========================================================================== */
/** Una nube de mentira: contesta en orden lo que se le diga, y anota lo que le piden. */
function nube(porFuncion) {
  const pedidos = [];
  const colas = Object.fromEntries(Object.entries(porFuncion).map(([k, v]) => [k, Array.isArray(v) ? v.slice() : [v]]));
  return { pedidos, rpc: (fn, cuerpo) => {
    pedidos.push([fn, cuerpo]);
    const c = colas[fn]; assert.ok(c && c.length, 'nadie esperaba que se pidiera ' + fn);
    const r = c.length > 1 ? c.shift() : c[0];
    return r && r.__falla ? Promise.reject(r.__falla) : Promise.resolve(r);
  } };
}
const yaMismo = () => Promise.resolve();
const MENSAJE = { celular: '3001112233', nombre: 'Ana Mora', texto: 'Hola. ' + SALIDA, monto: 1 };
const ENCOLADO = { ok: true, bulk_id: 'TG-1', peticion_id: 77 };

describe('mandar: pregunta hasta saber, y manda UNA vez', () => {
  test('espera lo que haga falta y pregunta por la misma petición', async () => {
    const n = nube({ enviar_mensajes: ENCOLADO, estado_envio: [{ ok: true, estado: 'encolado' }, { ok: true, estado: 'encolado' }, conEstado('PENDING', 'PENDING_ACCEPTED', '')] });
    let encolado = 0;
    const r = await S.mandar({ rpc: n.rpc, clave: 'k', mensaje: MENSAJE, esperar: yaMismo, alEncolar: () => encolado++ });
    assert.equal(r.clase, 'salio');
    assert.equal(encolado, 1);
    assert.deepEqual(n.pedidos[0], ['enviar_mensajes', { p_clave: 'k', p_canal: 'sms', p_mensajes: [MENSAJE] }]);
    assert.deepEqual(n.pedidos.slice(1), [['estado_envio', { p_clave: 'k', p_peticion_id: 77 }], ['estado_envio', { p_clave: 'k', p_peticion_id: 77 }], ['estado_envio', { p_clave: 'k', p_peticion_id: 77 }]]);
  });

  test('si Cocom nunca contesta, se rinde en «duda» y no lo vuelve a mandar', async () => {
    const n = nube({ enviar_mensajes: ENCOLADO, estado_envio: { ok: true, estado: 'encolado' } });
    const r = await S.mandar({ rpc: n.rpc, clave: 'k', mensaje: MENSAJE, esperar: yaMismo });
    assert.equal(r.clase, 'duda');
    assert.equal(n.pedidos.filter(p => p[0] === 'enviar_mensajes').length, 1);
    assert.equal(n.pedidos.filter(p => p[0] === 'estado_envio').length, S.PAUSAS.length);
    assert.ok(S.PAUSAS.reduce((a, b) => a + b, 0) > 20000, 'la nube espera a Cocom 20 segundos: rendirse antes sería decir «no sé» de algo que sí se iba a saber');
  });

  test('un corte al PREGUNTAR no dice nada del mensaje: sigue preguntando', async () => {
    const n = nube({ enviar_mensajes: ENCOLADO, estado_envio: [{ __falla: { motivo: 'No hubo conexión' } }, conEstado('PENDING', '', '')] });
    assert.equal((await S.mandar({ rpc: n.rpc, clave: 'k', mensaje: MENSAJE, esperar: yaMismo })).clase, 'salio');
  });

  test('un corte al MANDAR no se adivina, y lo que la nube niega se dice con su motivo', async () => {
    const manda = async x => { const n = nube({ enviar_mensajes: x }); const r = await S.mandar({ rpc: n.rpc, clave: 'k', mensaje: MENSAJE, esperar: yaMismo }); assert.equal(n.pedidos.length, 1, 'no se pregunta por algo que no se mandó'); return r; };
    assert.equal((await manda({ __falla: { motivo: 'No hubo conexión con la nube. Revisa el internet y vuelve a intentar.' } })).clase, 'sinred');
    const niega = { 'fuera de horario': /la nube todavía tiene puesto el horario de cobranza y no lo dejó salir\. Pídele a Claude que lo quite\./, 'sin llave': /falta la llave de Cocom/, clave: /clave de sincronización/ };
    for (const [motivo, re] of Object.entries(niega)) {
      const r = await manda({ ok: false, motivo, detalle: 'hoy es domingo' });
      assert.equal(r.clase, 'rechazo'); assert.match(r.texto, re);
    }
    const r404 = await manda({ __falla: { motivo: 'Tu base todavía no tiene «enviar_mensajes». Vuelve a correr base/supabase.sql completo en el SQL Editor.' } });
    assert.equal(r404.clase, 'rechazo');
  });

  test('si la nube no dice el número de la petición, no se puede saber: «duda»', async () => {
    const n = nube({ enviar_mensajes: { ok: true } });
    assert.equal((await S.mandar({ rpc: n.rpc, clave: 'k', mensaje: MENSAJE, esperar: yaMismo })).clase, 'duda');
  });
});

/* ============================================================================
 * 4. LO QUE SE VE
 * ========================================================================== */
describe('lo que se ve', () => {
  const ESCRIBIR = { nombre: 'Ana <b>Mora</b>', corto: 'Ana<i>', celular: '3001112233', escrito: '</textarea><script>x</script>', salida: SALIDA,
    armado: S.armar('"><img src=x onerror=1>', E), debe: 'Debe <b>$1</b>.', yaHoy: 'Hoy ya <i>le</i> mandaste' };

  test('nada de la ficha ni de lo escrito entra como código', () => {
    const h = S.vistaEscribir(ESCRIBIR) + S.vistaMandando('<u>') + S.vistaNoSePuede({ motivo: '<s>', detalle: '<s>' }) +
      ['salio', 'duda', 'sinred', 'rechazo'].map(clase => S.vistaFinal({ clase, texto: '<q>' }, '<q>')).join('');
    for (const malo of ['<script', '<img', '<i>', '<u>', '<s>', '<q>']) assert.ok(!h.includes(malo), 'se coló ' + malo);
    assert.equal(h.split('</textarea>').length - 1, 1, 'lo escrito cerró la caja y siguió como código');
  });

  test('dice a qué número, cuánto se paga, qué le llega y que queda en su historia', () => {
    const t = visible(S.vistaEscribir(Object.assign({}, ESCRIBIR, { nombre: 'Ana Mora', corto: 'Ana', armado: S.armar('Hola Ana', E), yaHoy: '' })));
    for (const re of [/300 111 2233/, /se paga 1 SMS/, /Así le llega Tu Garantia: Hola Ana\. Responde SALIR/, /por eso siempre dice «Tu Garantia»\. Y al final lleva «Responde SALIR para no recibir mas\.», que en Colombia es obligatorio/, /Sale de verdad y se cobra\. Queda anotado en su historia\./, /una promoción necesita que te haya dicho que sí/]) assert.match(t, re);
    /* 18-dic-2026 — decía «Gasta el contacto de esta semana… antes del 22-dic el CRM no deja
       escribirle otra vez (Ley 2300)». */
    assert.doesNotMatch(t, /semana|el CRM no deja|Ley 2300|Hoy ya/);
  });

  test('si hoy ya se le escribió, lo dice y avisa que este se cobra aparte; no impide nada', () => {
    const h = S.vistaEscribir(Object.assign({}, ESCRIBIR, { nombre: 'Ana Mora', corto: 'Ana', armado: S.armar('Hola Ana', E), yaHoy: 'Hoy ya le mandaste un mensaje de texto' }));
    assert.match(visible(h), /Hoy ya le mandaste un mensaje de texto\. Este sería otro mensaje, y se cobra aparte\./);
    assert.match(h, /id="smsMandar" onclick="mandarSMS\(\)"/, 'con un contacto de hoy el cuadro se quedó sin botón de enviar');
    assert.doesNotMatch(h, /disabled/);
  });

  test('los cuatro finales: ninguno promete que le llegó', () => {
    const f = c => visible(S.vistaFinal({ clase: c, texto: 'tu cuenta se quedó sin saldo.' }, 'Ana'));
    assert.match(f('salio'), /✅ Salió\. Cocom recibió el mensaje para Ana/);
    assert.match(f('duda'), /No supe si salió.*Lo dejé anotado como enviado, para que no le llegue dos veces/);
    assert.match(f('rechazo'), /❌ No salió: tu cuenta se quedó sin saldo\. A Ana no le llegó nada y no quedó anotado/);
    assert.match(f('sinred'), /Se cayó el internet en medio del envío/);
    for (const c of ['salio', 'duda', 'sinred']) assert.ok(!/\bya le llegó\b|fue entregado|lo recibió Ana/i.test(f(c)), 'el registro de Cocom no confirma la entrega: no se promete');
  });
});

/* ============================================================================
 * 5. EN EL CRM DE VERDAD
 * ========================================================================== */
const MARTES = '2026-12-15T11:30:00', NOCHE = '2026-12-15T19:30:00';
function socio(id, n, nombre, extra) {
  return Object.assign({ id, numero: n, nombre, cedula: String(n), telefono: '300000000' + n, whatsappIgual: true, gestiones: [] }, extra || {});
}
function credito(id, socioId, capital, desembolso, corte, extra) {
  return Object.assign({ id, socioId, capital, costoPct: 20, fechaDesembolso: desembolso, cicloActual: corte }, extra || {});
}
/* Ana: en mora desde el 30-nov. Luis: vence hoy, 15-dic. Beto: al día, vence el 30-dic. */
function cartera(o) {
  const x = o || {};
  return {
    socios: [socio('S1', 1, 'Ana Mora', x.ana), socio('S2', 2, 'Luis Hoy', x.luis), socio('S3', 3, 'Beto Al Dia', x.beto)],
    prestamos: [credito('P1', 'S1', 400000, '2026-11-14', '2026-11-30', x.creditoAna), credito('P2', 'S2', 300000, '2026-11-30', '2026-12-15'),
                credito('P3', 'S3', 200000, '2026-12-14', '2026-12-30')].concat(x.mas || []),
    config: Object.assign({ pin: '1234', whatsapp: '3009999999' }, x.config || {})
  };
}
function abrir(o) {
  const x = o || {};
  const llamadas = [];
  const P = abrirPanel(Object.assign({ ahora: x.ahora || MARTES, red: (url, cfg) => {
    const fn = url.split('/rpc/')[1], cuerpo = JSON.parse(cfg.body);
    llamadas.push([fn, cuerpo]);
    const r = (x.nube || (() => ({ ok: true })))(fn, cuerpo, llamadas);
    if (r && r.sinRed) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(r)) });
  } }, x.banco || {}));
  if (!x.sinNube) P.almacen[P.ev('SB_KEY')] = JSON.stringify({ url: 'https://x.test', anon: 'publica', clave: 'la-clave' });
  P.cargarCartera(x.datos || cartera());
  const avisos = [];
  P.ctx.alert = m => avisos.push(String(m)); P.ctx.confirm = () => true;
  P.abierto = true;
  P.ev('document.getElementById("modal")').classList.contains = () => P.abierto;
  P.ev('renderCobranzas()');
  llamadas.length = 0;
  const cuadro = () => ({ titulo: String((P.elems.mTitle || {}).textContent || ''), html: String((P.elems.mBody || {}).innerHTML || ''), texto: visible((P.elems.mBody || {}).innerHTML || '') });
  return { P, llamadas, avisos, cuadro, arriba: () => String(P.elems.tblCobranzas.innerHTML), alDia: () => String(P.elems.tblNoToca.innerHTML),
    escribir: t => { P.ev('document.getElementById("smsTexto")').value = t; P.ev('medirSMS()'); },
    /* El banco no mete el textarea en el DOM: se le pone el valor que la página pintó. */
    abrirSMS: (s, c) => { P.ev(`abrirSMS('${s}','${c}')`); P.ev('document.getElementById("smsTexto")').value = P.ev('_sms ? _sms.escrito : ""'); },
    gestiones: id => P.ev(`JSON.stringify(DB.socios.find(function(x){return x.id==='${id}'}).gestiones)`) };
}
const ACEPTA = fn => (fn === 'enviar_mensajes' ? ENCOLADO : conEstado('PENDING', 'PENDING_ACCEPTED', ''));
S.esperar = yaMismo;   // sin esto las pruebas esperarían de verdad a Cocom

const botones = h => [...h.matchAll(/<button class="btn (btn-\w+) btn-sm" onclick="abrirSMS\('([^']*)','([^']*)'\)" title="([^"]*)">([^<]*)<\/button>/g)].map(m => ({ clase: m[1], socio: m[2], credito: m[3], dice: m[4], texto: m[5] }));

describe('el botón, en las tres tablas', () => {
  test('de día: azul en cada fila de la lista y en «Todavía no les toca», y primero en la fila', () => {
    const c = abrir();
    assert.deepEqual(botones(c.arriba()).map(b => [b.clase, b.socio, b.credito, b.texto]), [['btn-azul', 'S1', 'P1', '✉️ SMS'], ['btn-azul', 'S2', 'P2', '✉️ SMS']]);
    assert.deepEqual(botones(c.alDia()).map(b => [b.clase, b.socio, b.credito, b.texto]), [['btn-azul', 'S3', 'P3', '✉️ SMS']]);
    assert.match(c.arriba(), /✉️ SMS<\/button> <button[^>]*>🕘 Su historia<\/button> <button[^>]*>📝 Anotar<\/button> <button[^>]*>💵 Pago<\/button>/);
    assert.equal((c.arriba().match(/type="checkbox"/g) || []).length, 2, 'las casillas de la tanda siguen siendo las de los que sí se pueden');
    assert.ok(!/type="checkbox"/.test(c.alDia()));
  });

  test('de noche, de madrugada, un domingo y en Navidad: igual que de día, azul y con dónde escribir (18-dic-2026)', () => {
    /* Hasta ese día salía «🔒 SMS» y, al tocarlo, «Ahora no se le puede escribir: entre
       semana solo se puede de 7am a 7pm. Se puede el mié 16-dic a las 7:00 a. m.». */
    for (const ahora of [NOCHE, '2026-12-16T03:00:00', '2026-12-20T11:00:00', '2026-12-25T09:00:00']) {
      const c = abrir({ ahora });
      const b = botones(c.arriba());
      assert.deepEqual(b.map(x => x.socio), ['S1', 'S2'], ahora);
      b.forEach(x => assert.deepEqual([x.clase, x.texto, x.dice], ['btn-azul', '✉️ SMS', 'Mandarle un mensaje de texto'], ahora));
      assert.doesNotMatch(c.arriba(), /🔒/, ahora);
      c.abrirSMS('S1', 'P1');
      assert.ok(/id="smsTexto"/.test(c.cuadro().html) && /mandarSMS\(\)/.test(c.cuadro().html), ahora + ': no hay dónde escribir');
      assert.doesNotMatch(c.cuadro().texto, /Ahora no se|solo se puede de|Se puede el|Ley 2300|horario/, ahora);
    }
  });

  test('y de noche SALE: la nube lo recibe y queda en su ficha', async () => {
    const c = abrir({ ahora: NOCHE, nube: ACEPTA });
    c.abrirSMS('S1', 'P1');
    await c.P.ev('mandarSMS()');
    assert.equal(c.llamadas.filter(x => x[0] === 'enviar_mensajes').length, 1, 'de noche el CRM no dejó salir el mensaje');
    assert.match(c.cuadro().texto, /✅ Salió/);
    assert.equal(JSON.parse(c.gestiones('S1')).length, 1);
  });

  test('si la nube todavía tiene la reja vieja del horario, se dice y no se anota', async () => {
    /* Pasa solo mientras no se haya corrido base/20261218_envio_sin_horario.sql. */
    const c = abrir({ ahora: NOCHE, nube: fn => (fn === 'enviar_mensajes' ? { ok: false, motivo: 'fuera de horario', detalle: 'entre semana solo se puede de 7am a 7pm' } : { ok: true }) });
    c.abrirSMS('S1', 'P1');
    await c.P.ev('mandarSMS()');
    assert.match(c.cuadro().texto, /❌ No salió: la nube todavía tiene puesto el horario de cobranza y no lo dejó salir\. Pídele a Claude que lo quite\./);
    assert.equal(c.gestiones('S1'), '[]', 'quedó anotado un mensaje que no salió');
    assert.doesNotMatch(c.cuadro().texto, /la ley/i);
  });

  test('si el archivo no llegó, la lista sale igual y sin el botón', () => {
    const c = abrir({ banco: { sinSMS: true } });
    assert.deepEqual(botones(c.arriba()), []);
    assert.match(c.arriba(), /🕘 Su historia/);
  });

  test('en el celular, que solo mira, el botón se esconde solo', () => {
    assert.equal(R.codigoDeMirar("abrirSMS('S1','P1')"), false);
    for (const f of ['mandarSMS()', 'volverAlSMS()', 'anotarSMSDeTodosModos()']) assert.equal(R.codigoDeMirar(f), false, f);
  });
});

describe('a quién no, y por qué', () => {
  test('solo cuando no hay a dónde: respondió SALIR, o sin celular', () => {
    const CASOS = [
      ['pidió SALIR', { ana: { noSMS: true } }, /No se le puede mandar el mensaje de texto: pidió no recibir mensajes \(respondió SALIR\)\. Lo marcaste tú en su ficha/],
      ['sin celular', { ana: { telefono: '123' } }, /No se le puede mandar el mensaje de texto: no tiene un celular válido en su ficha\./]
    ];
    for (const [que, o, re] of CASOS) {
      const c = abrir({ datos: cartera(o), nube: () => { throw new Error('no debía salir nada'); } });
      const b = botones(c.arriba()).find(x => x.socio === 'S1');
      assert.deepEqual([b.clase, b.texto], ['btn-ghost', '✉️ SMS'], que + ': el botón no sale apagado de color, o salió con candado');
      assert.match(b.dice, /^No se le puede mandar: /, que);
      c.abrirSMS('S1', 'P1');
      assert.match(c.cuadro().texto, re, que);
      assert.match(c.cuadro().texto, /Sí puedes mirar su historia, anotar y registrarle un pago\./, que);
      assert.ok(!/smsTexto|mandarSMS/.test(c.cuadro().html), que + ': no puede haber dónde mandarlo');
      assert.doesNotMatch(c.cuadro().texto, /Ahora no|🔒|Ley 2300|Se libera|Se puede el/, que);
    }
  });

  test('haberle escrito hoy, ayer o esta semana YA NO lo impide: el cuadro abre, y si fue hoy lo dice (18-dic-2026)', () => {
    /* Eran «ya lo contactaste hoy» y «ya lo contactaste esta semana… Se libera en 5 días». */
    const CASOS = [
      ['hoy por WhatsApp', [{ fecha: '2026-12-15', canal: 'whatsapp' }], /Hoy ya le escribiste por WhatsApp\. Este sería otro mensaje, y se cobra aparte\./],
      ['hoy por mensaje de texto', [{ fecha: '2026-12-15', canal: 'sms' }], /Hoy ya le mandaste un mensaje de texto\. Este sería otro mensaje, y se cobra aparte\./],
      ['hoy por llamada', [{ fecha: '2026-12-15', canal: 'llamada' }], /Hoy ya hablaste con esta persona\. Este sería otro mensaje/],
      ['antier por WhatsApp', [{ fecha: '2026-12-13', canal: 'whatsapp' }], null],
      ['ayer y antier, por dos canales', [{ fecha: '2026-12-13', canal: 'whatsapp' }, { fecha: '2026-12-14', canal: 'llamada' }], null]
    ];
    for (const [que, gestiones, re] of CASOS) {
      const c = abrir({ datos: cartera({ ana: { gestiones } }) });
      const b = botones(c.arriba()).find(x => x.socio === 'S1');
      assert.deepEqual([b.clase, b.texto, b.dice], ['btn-azul', '✉️ SMS', 'Mandarle un mensaje de texto'], que);
      c.abrirSMS('S1', 'P1');
      assert.ok(/id="smsTexto"/.test(c.cuadro().html) && /mandarSMS\(\)/.test(c.cuadro().html), que + ': el cuadro no deja escribirle');
      if (re) assert.match(c.cuadro().texto, re, que); else assert.doesNotMatch(c.cuadro().texto, /Hoy ya/, que);
      assert.doesNotMatch(c.cuadro().texto, /ya lo contactaste|Se libera|esta semana|No se le puede/, que);
    }
  });

  test('con un acuerdo vigente SÍ se le escribe: el texto le recuerda lo que pactó, y no le habla de mora', async () => {
    /* Hasta el 18-dic-2026: «tiene un acuerdo de pago vigente… Escribirle antes rompe el pacto»,
       sin dónde escribir. Lo que rompería el pacto es cobrarle de mora; recordarle el monto y
       el día que él mismo acordó, no. En el envío en tanda sigue sin entrar. */
    const c = abrir({ datos: cartera({ creditoAna: { acuerdo: { pactadaPara: '2026-12-20', monto: 100000 } } }), nube: ACEPTA });
    const b = botones(c.arriba()).find(x => x.socio === 'S1');
    assert.deepEqual([b.clase, b.texto, b.dice], ['btn-azul', '✉️ SMS', 'Mandarle un mensaje de texto']);
    assert.doesNotMatch(c.arriba(), /data-socio="S1"/, 'con acuerdo entró al envío en tanda, que habla de mora');
    c.abrirSMS('S1', 'P1');
    assert.ok(c.cuadro().texto.includes('Tiene un acuerdo: paga $100.000 y vence el ' + c.P.ev("fmtFecha('2026-12-20')") + '.'), c.cuadro().texto);
    const escrito = c.P.ev('_sms.escrito');
    assert.match(escrito, /^Tu Garantia: Ana, te recordamos tu pago de \$100\.000 el 20 de diciembre\./);
    assert.doesNotMatch(escrito, /pendiente|atras|mora|vencid/i, 'a quien tiene un pacto le habla de mora');
    await c.P.ev('mandarSMS()');
    const envio = c.llamadas.filter(x => x[0] === 'enviar_mensajes');
    assert.equal(envio.length, 1, 'con acuerdo el mensaje no salió');
    assert.equal(envio[0][1].p_mensajes[0].monto, 100000, 'el monto que viaja no es el pactado');
    assert.equal(JSON.parse(c.gestiones('S1'))[0].plantilla, 'recordatorio2');
  });

  test('quien ya pagó no tiene nada que recordarle', () => {
    const c = abrir();
    c.P.ev("DB.prestamos.find(function (p) { return p.id === 'P1'; }).pagado = true");
    c.abrirSMS('S1', 'P1');
    assert.match(c.cuadro().texto, /No se le puede mandar el mensaje de texto: no tiene un crédito abierto\./);
    assert.ok(!/mandarSMS/.test(c.cuadro().html));
  });

  test('si la nube no está conectada, lo dice en vez de fallar al mandar', () => {
    const c = abrir({ sinNube: true });
    c.abrirSMS('S1', 'P1');
    assert.match(c.cuadro().texto, /la nube no está conectada en este computador/);
  });
});

describe('el cuadro para escribir', () => {
  test('llega escrito el texto que le toca, con cuánto debe y desde cuándo', () => {
    const c = abrir();
    c.abrirSMS('S1', 'P1');
    assert.equal(c.cuadro().titulo, '✉️ Mensaje de texto a Ana Mora');
    const fila = c.P.ev("JSON.stringify(_cob.filas.find(function(f){return f.socio_id==='S1'}))"), f = JSON.parse(fila);
    assert.ok(c.cuadro().html.includes('>' + S.sinSalida(f.mensaje_sms, E).replace(/&/g, '&amp;') + '</textarea>'), 'la caja no trae el mensaje de la lista');
    assert.match(c.cuadro().texto, /300 000 0001.*Debe \$540\.000 ?, vencido desde el 30 de nov/);
    assert.match(c.cuadro().texto, /Sale de verdad y se cobra\. Queda anotado en su historia\./);
    assert.doesNotMatch(c.cuadro().texto, /el CRM no deja|esta semana|Ley 2300/, 'el cuadro volvió a hablar del tope semanal');
    assert.ok(c.cuadro().html.includes(f.mensaje_sms), 'el «así le llega» no es el mensaje completo');
  });

  test('usa el texto que Joan guardó en «✍️ Mi mensaje»', () => {
    const c = abrir({ datos: cartera({ config: { plantillasSMS: { mora: 'Hola {nombre}, soy Joan. Me debes {saldo}.' } } }) });
    c.abrirSMS('S1', 'P1');
    assert.match(c.cuadro().html, /rows="4"[^>]*>Hola Ana, soy Joan\. Me debes \$/);
  });

  test('a quien está al día le recuerda SU fecha, y suma solo lo que vence ese día', () => {
    const c = abrir({ datos: cartera({ mas: [credito('P4', 'S3', 100000, '2026-12-14', '2026-12-30'), credito('P5', 'S3', 900000, '2026-12-14', '2027-01-15')] }) });
    c.abrirSMS('S3', 'P3');
    const juntos = c.P.ev("montoEnSuFecha(DB.prestamos.find(function(p){return p.id==='P3'}))+montoEnSuFecha(DB.prestamos.find(function(p){return p.id==='P4'}))");
    const escrito = c.P.ev('_sms.escrito');
    assert.match(escrito, /^Tu Garantia: Beto, te recordamos tu pago de \$[\d.]+ el 30 de diciembre\./);
    assert.ok(escrito.includes(c.P.ev('COP(' + juntos + ')')) || escrito.includes(E.montoEscrito(juntos)), 'el monto no es lo que vence ese día: ' + escrito);
  });

  test('mientras escribe se ve cuánto se paga y cómo llega; vacío o muy largo no deja mandar', () => {
    const c = abrir();
    c.abrirSMS('S1', 'P1');
    c.escribir('Hola Ana, ¿me confirmas mañana?');
    assert.equal(c.P.elems.smsAsi.textContent, S.armar('Hola Ana, ¿me confirmas mañana?', E).final);
    assert.match(c.P.elems.smsMedida.innerHTML, /<b>1 SMS<\/b>/);
    assert.equal(c.P.elems.smsMandar.disabled, false);
    c.escribir('  '); assert.equal(c.P.elems.smsMandar.disabled, true);
    c.escribir('a'.repeat(500)); assert.equal(c.P.elems.smsMandar.disabled, true);
    assert.match(c.P.elems.smsMedida.innerHTML, /Muy largo/);
  });
});

describe('enviar', () => {
  test('sale UN mensaje, con el texto exacto, y queda en su ficha', async () => {
    const c = abrir({ nube: ACEPTA });
    c.abrirSMS('S1', 'P1');
    c.escribir('Hola Ana, ¿cómo vas con el pago?');
    await c.P.ev('mandarSMS()');
    const envio = c.llamadas.filter(x => x[0] === 'enviar_mensajes');
    assert.equal(envio.length, 1);
    const final = S.armar('Hola Ana, ¿cómo vas con el pago?', E).final;
    assert.equal(envio[0][1].p_canal, 'sms');
    assert.equal(envio[0][1].p_clave, 'la-clave');
    assert.equal(envio[0][1].p_mensajes.length, 1);
    assert.equal(envio[0][1].p_mensajes[0].celular, '3000000001');
    assert.equal(envio[0][1].p_mensajes[0].texto, final);
    assert.match(c.cuadro().texto, /✅ Salió/);
    const g = JSON.parse(c.gestiones('S1'));
    assert.equal(g.length, 1);
    assert.deepEqual({ fecha: g[0].fecha, canal: g[0].canal, tipo: g[0].tipo, plantilla: g[0].plantilla, texto: g[0].texto },
      { fecha: '2026-12-15', canal: 'sms', tipo: 'cobro', plantilla: 'personal', texto: final });
    assert.ok(JSON.parse(c.P.almacen.joan_socios_v1).socios[0].gestiones.length === 1, 'no quedó en el disco');
    /* 17-dic-2026 — Ana NO sale de la lista: sigue debiendo. Hasta la v180 desaparecía, y
       eso fue lo que Joan vio al estrenar el botón: «algo se rompió porque no me aparecen
       clientes que me deben plata».
       18-dic-2026 — y tampoco queda con candado: conserva su botón y su casilla, que ahora
       nace SIN MARCAR porque hoy ya se le escribió (así un clic en «Enviar texto» no le
       manda otro, que se paga). */
    assert.deepEqual(botones(c.arriba()).map(b => [b.socio, b.clase, b.texto]), [['S1', 'btn-azul', '✉️ SMS'], ['S2', 'btn-azul', '✉️ SMS']],
      'a quien se le acaba de escribir hay que seguir viéndolo, con su botón encendido');
    assert.deepEqual([...c.arriba().matchAll(/data-socio="([^"]+)" (checked)?/g)].map(m => [m[1], !!m[2]]), [['S1', false], ['S2', true]],
      'a Ana se le acaba de escribir: conserva su casilla, sin marcar');
    assert.match(c.arriba(), /Hoy ya le mandaste un mensaje de texto/, 'no dice por qué su casilla quedó sin marcar');
    assert.doesNotMatch(c.arriba(), /🔒/);
    c.P.ev("verHistoriaCobro('S1')");
    assert.ok(c.cuadro().texto.includes('Mensaje de texto «Escrito por ti» «' + final + '»'), c.cuadro().texto);
  });

  test('«Su historia» dice la hora de acá, no la de Londres: es la hora a la que de verdad se le escribió', () => {
    const c = abrir();
    for (const iso of ['2026-12-15T20:05:00.000Z', '2026-12-16T01:30:00.000Z']) {
      const d = new Date(iso), dos = n => String(n).padStart(2, '0');
      const r = JSON.parse(c.P.ev("JSON.stringify(cuandoDeGestion({hora:'" + iso + "'}))"));
      assert.ok(r.exacto.endsWith(' · ' + dos(d.getHours()) + ':' + dos(d.getMinutes())), r.exacto);
      assert.ok(r.exacto.startsWith(c.P.ev("fmtFecha('" + d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()) + "')")), r.exacto);
    }
    /* Una hora vieja sin zona se deja como está: no se adivina. */
    assert.match(c.P.ev("cuandoDeGestion({hora:'2026-12-15T09:15:00'}).exacto"), /09:15$/);
  });

  test('sin cambiar el texto, queda con el nombre de la plantilla', async () => {
    const c = abrir({ nube: ACEPTA });
    c.abrirSMS('S2', 'P2');
    await c.P.ev('mandarSMS()');
    assert.equal(JSON.parse(c.gestiones('S2'))[0].plantilla, 'venceHoy');
  });

  test('Cocom lo rechaza: se dice por qué, NO se anota, y el mensaje no se pierde', async () => {
    const c = abrir({ nube: fn => (fn === 'enviar_mensajes' ? ENCOLADO : cocom(401, {})) });
    c.abrirSMS('S1', 'P1');
    c.escribir('Texto mío');
    await c.P.ev('mandarSMS()');
    assert.match(c.cuadro().texto, /❌ No salió: la llave de Cocom que está guardada ya no sirve/);
    assert.equal(c.gestiones('S1'), '[]');
    assert.ok(botones(c.arriba()).some(b => b.socio === 'S1'), 'a Ana no le llegó nada: sigue en la lista');
    c.P.ev('volverAlSMS()');
    assert.match(c.cuadro().html, />Texto mío<\/textarea>/);
  });

  test('Cocom no contesta: se anota, para que mañana no le llegue otro', async () => {
    const c = abrir({ nube: fn => (fn === 'enviar_mensajes' ? ENCOLADO : { ok: true, estado: 'encolado' }) });
    c.abrirSMS('S1', 'P1');
    await c.P.ev('mandarSMS()');
    assert.match(c.cuadro().texto, /No supe si salió/);
    assert.equal(JSON.parse(c.gestiones('S1')).length, 1);
  });

  test('se cayó el internet: no se anota solo, y Joan decide', async () => {
    const c = abrir({ nube: () => ({ sinRed: true }) });
    c.abrirSMS('S1', 'P1');
    await c.P.ev('mandarSMS()');
    assert.match(c.cuadro().texto, /Se cayó el internet en medio del envío/);
    assert.equal(c.gestiones('S1'), '[]');
    c.P.ev('anotarSMSDeTodosModos()');
    assert.equal(JSON.parse(c.gestiones('S1')).length, 1);
  });

  test('dos toques seguidos mandan uno', async () => {
    const c = abrir({ nube: ACEPTA });
    c.abrirSMS('S1', 'P1');
    const a = c.P.ev('mandarSMS()'), b = c.P.ev('mandarSMS()');
    await a; await b;
    assert.equal(c.llamadas.filter(x => x[0] === 'enviar_mensajes').length, 1);
    assert.equal(JSON.parse(c.gestiones('S1')).length, 1);
  });

  test('al mandar se pregunta OTRA VEZ si hay a dónde: si ya no, no sale', async () => {
    for (const [que, antes, re] of [
      ['pidió salir con el cuadro abierto', "DB.socios[0].noSMS=true", /pidió no recibir mensajes/],
      ['le quitaron el celular con el cuadro abierto', "DB.socios[0].telefono='123'", /no tiene un celular válido/],
      ['pagó con el cuadro abierto', "DB.prestamos[0].pagado=true", /no tiene un crédito abierto/]
    ]) {
      const c = abrir({ nube: ACEPTA });
      c.abrirSMS('S1', 'P1');
      c.P.ev(antes);
      await c.P.ev('mandarSMS()');
      assert.deepEqual(c.llamadas, [], que + ': salió igual');
      assert.match(c.cuadro().texto, re, que);
    }
  });

  test('y lo que antes lo frenaba con el cuadro abierto —otro contacto— ya no (18-dic-2026)', async () => {
    /* Era «el equipo le escribió mientras tanto → ya lo contactaste hoy». Y «dieron las
       siete» ya ni se puede escribir: el CRM de Joan no tiene a quién preguntarle la hora. */
    const c = abrir({ nube: ACEPTA });
    c.abrirSMS('S1', 'P1');
    c.P.ev("DB.socios[0].gestiones.push({fecha:hoyISO(),canal:'whatsapp'})");
    await c.P.ev('mandarSMS()');
    assert.equal(c.llamadas.filter(x => x[0] === 'enviar_mensajes').length, 1, 'un contacto de hoy frenó el mensaje');
    assert.match(c.cuadro().texto, /✅ Salió/);
    assert.equal(c.P.ev('typeof horarioLegalHoy'), 'undefined');
  });

  test('se le puede mandar OTRO el mismo día: el cuadro avisa que se cobra aparte, y sale', async () => {
    const c = abrir({ nube: ACEPTA });
    c.abrirSMS('S1', 'P1');
    await c.P.ev('mandarSMS()');
    c.abrirSMS('S1', 'P1');
    assert.match(c.cuadro().texto, /Hoy ya le mandaste un mensaje de texto\. Este sería otro mensaje, y se cobra aparte\./);
    await c.P.ev('mandarSMS()');
    assert.equal(c.llamadas.filter(x => x[0] === 'enviar_mensajes').length, 2, 'el segundo mensaje del día no salió');
    assert.equal(JSON.parse(c.gestiones('S1')).length, 2, 'el segundo no quedó en su historia');
  });

  test('desde una pestaña vieja no sale nada', async () => {
    const c = abrir({ nube: ACEPTA });
    c.abrirSMS('S1', 'P1');
    c.P.ev('_otraPestanaEscribio=function(){return true}; negarseAGuardar=function(){ _neg=1; }; var _neg=0;');
    await c.P.ev('mandarSMS()');
    assert.deepEqual(c.llamadas, []);
    assert.equal(c.P.ev('_neg'), 1);
  });

  test('si cerró el cuadro, el resultado no se le pone encima a lo que esté haciendo', async () => {
    const c = abrir({ nube: ACEPTA });
    c.abrirSMS('S1', 'P1');
    const p = c.P.ev('mandarSMS()');
    c.P.abierto = false;
    c.P.ev("openModal('Otro cuadro','<p>un pago a medio llenar</p>')");
    await p;
    assert.equal(c.cuadro().titulo, 'Otro cuadro');
    assert.match(c.avisos.join(' '), /El mensaje a Ana salió\./);
    assert.equal(JSON.parse(c.gestiones('S1')).length, 1);
  });

  test('si cierra el CRM mientras Cocom contesta, se anota una sola vez', async () => {
    let soltar; const espera = new Promise(r => { soltar = r; });
    const c = abrir({ nube: ACEPTA });
    const antes = S.esperar; S.esperar = () => espera;
    c.abrirSMS('S1', 'P1');
    const p = c.P.ev('mandarSMS()');
    await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
    assert.equal(c.gestiones('S1'), '[]', 'todavía no se sabe');
    c.P.ev('_smsVivos.forEach(function(x){ if(x.enCurso&&x.encolado) anotarSMS(x); })');   // lo que hace pagehide
    assert.equal(JSON.parse(c.gestiones('S1')).length, 1);
    soltar(); S.esperar = antes; await p;
    assert.equal(JSON.parse(c.gestiones('S1')).length, 1, 'quedó anotado dos veces');
  });

  test('mandarle a uno no le vuelve a marcar a quien Joan había destildado para la tanda', async () => {
    const c = abrir({ nube: ACEPTA });
    c.P.ev("marcarCob('S2',false)");
    c.abrirSMS('S3', 'P3');
    await c.P.ev('mandarSMS()');
    assert.equal(c.P.ev("_cob.marcados['S2']"), false);
    assert.equal(c.P.ev("_cob.marcados['S1']"), true);
  });
});

/* ============================================================================
 * 6. DÓNDE VIVE
 * ========================================================================== */
describe('el archivo', () => {
  const FUENTE = fs.readFileSync(path.join(RAIZ, 'panel/sms-a-uno.js'), 'utf8').replace(/\r\n/g, '\n');
  const CRM = fs.readFileSync(path.join(RAIZ, 'panel/crm.html'), 'utf8').replace(/\r\n/g, '\n');
  test('el CRM lo carga después de los dos del envío, y el sitio lo guarda para cuando no hay señal', () => {
    assert.match(CRM, /<script src="\.\.\/app\/cobranza-envio\.js(?:\?v=\d+)?"><\/script>\n(?:<!--[\s\S]*?-->\n)?<script src="sms-a-uno\.js(?:\?v=\d+)?"><\/script>/);
    assert.match(fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8'), /'panel\/sms-a-uno\.js(?:\?v=\d+)?',/);
  });
  test('no trae llaves ni direcciones: la de Cocom vive en la nube', () => {
    assert.ok(!/infobip\.com|messaging-service|https?:\/\/|sb_publishable|App\s+[a-f0-9]{20}/i.test(FUENTE.replace(/\/\*[\s\S]*?\*\//g, '')));
  });
  test('cada función que sus botones llaman existe en el CRM', () => {
    const nombres = new Set([...FUENTE.matchAll(/on(?:click|input)="(\w+)\(/g)].map(m => m[1]));
    assert.ok(nombres.size >= 5);
    for (const n of nombres) assert.ok(CRM.includes('function ' + n + '('), 'el cuadro llama a ' + n + '(), que no existe en crm.html');
  });
});
