/* ============================================================================
 * LA RESPUESTA LLEGA SOLA — 5 de diciembre de 2026
 *
 * Joan: «cada vez que le doy comfirmar la contrapropuesta al cliente, el
 * cliente tiene que actualizar la plataforma para poder ver mi confirmacion».
 *
 * La app del cliente preguntaba por su solicitud al abrirse y nada más. Quien
 * pidió y se quedó mirando, o se fue a WhatsApp y volvió, seguía leyendo «lo
 * estamos revisando» con la propuesta ya mandada. Desde hoy, mientras espera y
 * con la tarjeta a la vista, el reloj de app/respuesta-sola.js vuelve a
 * preguntar cada 20 s y una vez al volver a la app. Y en el CRM, Joan tiene
 * «📲 Avisarle por WhatsApp» para quien tiene la app cerrada: avisos al
 * celular no hay (eso es el paso 2, que se decide el 21-dic).
 *
 * Lo que se prueba:
 *   1. El reloj, solo: cada 20 s, nunca dos preguntas a la vez, nunca con la
 *      app escondida, una vez al volver, y se para del todo.
 *   2. socio.html (la app de Google Play): la propuesta aparece sola con
 *      «Nueva»; un corte no le borra la tarjeta; «Salir» lo para; sin el
 *      archivo, la tarjeta no promete lo que no pasa.
 *   3. play/: lo mismo en la pestaña Crédito, sin mover la calculadora
 *      mientras sigue esperando y sin pintar encima de una propuesta a medias.
 *   4. El CRM: el botón de WhatsApp, con el mensaje sin cifras, solo para quien
 *      su app se la muestra y solo al número de la sesión que pidió.
 * ==========================================================================*/
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RS = require('../app/respuesta-sola.js');
const { abrirPlay } = require('./banco-play.js');
const { abrirSocio } = require('./banco-socio.js');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const leer = r => fs.readFileSync(path.join(__dirname, '..', r), 'utf8');
const plano = h => String(h || '').replace(/<style>[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const dos = n => (n < 10 ? '0' : '') + n;
const enDias = d => { const x = new Date(); x.setDate(x.getDate() + d); return x.getFullYear() + '-' + dos(x.getMonth() + 1) + '-' + dos(x.getDate()); };

/* Lo que contesta mi_solicitud mientras espera: pidió y no hay propuesta. */
const ESPERA = () => ({ id: 9, estado: 'nueva', app: 'tugarantia', cedula: '3001112222',
  capital: 1500000, pedido_monto: 1500000, pedido: { origen: 'play', capital: 1500000, fecha_pago: enDias(30) } });
/* Y cuando Joan ya contestó: la misma solicitud, con su propuesta (como en
   la-propuesta-en-la-app.test.js). */
const PROPUESTA = () => Object.assign(ESPERA(), { estado: 'contrapropuesta',
  contrapropuesta: { capital: 1200000, costo: 240000, total: 1440000, fecha_pago: enDias(30), dias: 30,
                     costo_pct: 20, texto: 'Te podemos prestar esto', por: 'joan', creada_en: '2026-12-05T15:00:00Z' } });

/* ========================================================================== */
describe('1. el reloj, solo (app/respuesta-sola.js)', () => {
  /* Un documento y unos relojes en la mano de la prueba: aquí nada corre solo. */
  function armar(o) {
    o = o || {};
    const relojes = [], oyentes = {}, cuenta = { preguntas: 0 };
    const doc = { hidden: false,
      addEventListener(t, f) { (oyentes[t] = oyentes[t] || []).push(f); },
      removeEventListener(t, f) { oyentes[t] = (oyentes[t] || []).filter(g => g !== f); } };
    const V = RS.vigilar({
      debeMirar: () => (o.debe ? o.debe() : true),
      mirar: () => { cuenta.preguntas++; return o.mirar ? o.mirar() : Promise.resolve(); },
      documento: doc,
      reloj: { setInterval: (fn, ms) => { relojes.push({ fn, ms, vivo: true }); return relojes.length; },
               clearInterval: id => { const r = relojes[id - 1]; if (r) r.vivo = false; } } });
    const volver = () => (oyentes.visibilitychange || []).slice().forEach(f => f({}));
    return { V, relojes, doc, oyentes, volver, cuenta };
  }

  test('pregunta cada 20 s; arrancar dos veces no pone dos relojes, y arrancar no pregunta', async () => {
    const R = armar();
    assert.equal(RS.CADA_MS, 20000);
    R.V.arrancar(); R.V.arrancar();
    assert.equal(R.relojes.length, 1, 'dos relojes preguntarían dos veces cada 20 s');
    assert.equal(R.relojes[0].ms, 20000);
    assert.equal(R.cuenta.preguntas, 0, 'la página acaba de preguntar al pintar: arrancar no repite');
    await R.relojes[0].fn();
    assert.equal(R.cuenta.preguntas, 1);
  });

  test('nunca dos preguntas a la vez: si la red tarda, la vuelta siguiente no pregunta encima', async () => {
    /* Mientras `tarda`, la red no contesta hasta que la prueba suelte; luego
       contesta de una. Se cuenta ANTES de esperar nada: si saliera una
       segunda pregunta, la prueba falla con su mensaje en vez de quedarse
       esperando una red que nunca contesta. */
    const pendientes = [];
    let tarda = true;
    const R = armar({ mirar: () => (tarda ? new Promise(r => pendientes.push(r)) : Promise.resolve()) });
    R.V.arrancar();
    const primera = R.relojes[0].fn();
    const segunda = R.relojes[0].fn();
    assert.equal(R.cuenta.preguntas, 1, 'con una pregunta en camino, salió otra');
    assert.equal(await segunda, false);
    tarda = false;
    pendientes.forEach(r => r());
    await primera;
    await R.relojes[0].fn();
    assert.equal(R.cuenta.preguntas, 2);
  });

  test('con la app escondida no pregunta; al volver a la app, pregunta en ese momento', async () => {
    const R = armar();
    R.V.arrancar();
    R.doc.hidden = true;
    await R.relojes[0].fn();
    R.volver();
    await asentar();
    assert.equal(R.cuenta.preguntas, 0, 'preguntó con la app escondida');
    R.doc.hidden = false;
    R.volver();
    await asentar();
    assert.equal(R.cuenta.preguntas, 1, 'al volver a la app no preguntó');
  });

  test('si ya no espera, no pregunta; y si la página contesta con un error, tampoco', async () => {
    let espera = false;
    const R = armar({ debe: () => espera });
    R.V.arrancar();
    await R.relojes[0].fn();
    assert.equal(R.cuenta.preguntas, 0);
    espera = true;
    await R.relojes[0].fn();
    assert.equal(R.cuenta.preguntas, 1);
    const R2 = armar({ debe: () => { throw new Error('la página se rompió'); } });
    R2.V.arrancar();
    await R2.relojes[0].fn();
    assert.equal(R2.cuenta.preguntas, 0);
  });

  test('un error al preguntar no lo traba: la vuelta siguiente vuelve a preguntar', async () => {
    let n = 0;
    const R = armar({ mirar: () => { n++; if (n === 1) throw new Error('se cayó'); return Promise.reject(new Error('sin red')); } });
    R.V.arrancar();
    await R.relojes[0].fn();
    await R.relojes[0].fn();
    await R.relojes[0].fn();
    assert.equal(R.cuenta.preguntas, 3, 'un error dejó el reloj creyendo que había una pregunta en camino');
    assert.equal(R.V.estado().enCurso, false);
  });

  test('parar lo para del todo: ni el reloj ni el volver a la app preguntan; y se puede volver a arrancar', async () => {
    const R = armar();
    R.V.arrancar();
    R.V.parar();
    assert.equal(R.relojes[0].vivo, false, 'el reloj sigue puesto');
    assert.equal((R.oyentes.visibilitychange || []).length, 0, 'sigue oyendo el volver a la app');
    await R.relojes[0].fn();
    R.volver();
    await asentar();
    assert.equal(R.cuenta.preguntas, 0);
    R.V.arrancar();
    assert.equal(R.relojes.length, 2);
    assert.equal(R.relojes[1].vivo, true);
  });
});

/* ========================================================================== */
/* ---- socio.html, entrando con su celular y su contraseña (como en
   la-propuesta-en-la-app.test.js). `resp` se lee en cada llamada: cambiarlo
   es «Joan contestó». ---- */
const CORREO = '573001112222@tugarantia.net';
function nubeSocio(resp, o) {
  o = o || {};
  return (url, cuerpo) => {
    if (/\/auth\/v1\/token\?grant_type=password$/.test(url)) {
      return { status: 200, cuerpo: { access_token: 'acceso-1', refresh_token: 'r-1',
        expires_at: Math.floor(Date.now() / 1000) + 3600, user: { email: CORREO } } };
    }
    if (/\/auth\/v1\/logout/.test(url)) return { status: 204 };
    const fn = (/\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url) || [])[1];
    if (fn === 'mi_cuenta') {
      return o.junta ? { status: 200, cuerpo: { ok: true, vinculada: true, nombre: 'Marta Prueba', actualizado_en: '2026-11-09T10:00:00Z',
        datos: { garantia: { total: 0, acumulada: 0 }, creditos: [], respaldados: [], socio: { codigo: 'CL-0099' }, perfil: { datos: {} },
                 referidos: { total: 0, pagaron: 0, lista: [] } } } }
        : { status: 200, cuerpo: { ok: true, vinculada: false } };
    }
    if (fn === 'mi_registro') return { status: 200, cuerpo: { ok: true, registro: { estado: 'atendido' } } };
    if (fn === 'chat_leer_sesion') return { status: 200, cuerpo: { ok: true, canal: cuerpo && cuerpo.p_canal, mensajes: [] } };
    const r = resp[fn];
    if (r && r.__estado) return { status: r.__estado, cuerpo: { message: 'se cayó' } };
    if (r !== undefined) return { status: 200, cuerpo: r };
    return { status: 404, cuerpo: { message: 'no existe' } };
  };
}
async function enSocio(resp, o) {
  const A = abrirSocio(Object.assign({ red: nubeSocio(resp, o) }, (o && o.banco) || {}));
  await asentar();
  A.elem('inCel').value = '300 111 2222'; A.elem('inClave').value = 'una-clave-buena';
  A.ev('entrar()');
  await asentar(24);
  return A;
}
/* El #propuestaCaja que viene dentro del HTML de la pantalla es texto de su
   contenedor; el elemento solo se llena cuando la tarjeta se repinta sola. */
const cajaSocio = A => A.elem('propuestaCaja').innerHTML
  || (A.ev('PANTALLA') === 'sin_juntar' ? A.elem('entrarCuerpo').innerHTML : A.elem('cuerpo').innerHTML);
/* El reloj de la respuesta, entre los de la página (el chat tiene los suyos):
   el del módulo se llama tic. */
const relojSocio = A => A.intervalos.filter(i => i.fn && i.fn.name === 'tic');
const preguntasSocio = A => A.llamadas.filter(l => /\/rest\/v1\/rpc\/mi_solicitud$/.test(l.url)).length;
const vuelta = async r => { await r.fn(); await asentar(); };

describe('2. socio.html: la propuesta le aparece sola', () => {
  test('mientras espera, pregunta cada 20 s; cuando Joan contesta, la propuesta aparece con «Nueva» y el reloj se para', async () => {
    const resp = { mi_solicitud: { ok: true, solicitud: ESPERA() } };
    const A = await enSocio(resp);
    assert.equal(A.ev('PANTALLA'), 'sin_juntar');
    assert.match(plano(cajaSocio(A)), /te aparece aquí sola, sin recargar/);
    const r = relojSocio(A);
    assert.equal(r.length, 1, 'sin reloj, o con dos');
    assert.equal(r[0].ms, 20000);
    assert.equal(r[0].vivo, true);

    /* Sigue esperando: pregunta, y la tarjeta no se toca. */
    const antes = preguntasSocio(A);
    await vuelta(r[0]);
    assert.equal(preguntasSocio(A), antes + 1);
    assert.equal(A.elem('propuestaCaja').innerHTML, '', 'repintó sin que nada cambiara');

    /* Joan contestó. */
    resp.mi_solicitud = { ok: true, solicitud: PROPUESTA() };
    await vuelta(r[0]);
    const h = A.elem('propuestaCaja').innerHTML;
    assert.match(h, /<div class="pda-nueva" role="status">✨ Nueva: acaba de llegar<\/div>/);
    assert.match(plano(h), /Te hicimos una propuesta/);
    /* Debajo del aviso, no encima: una tarjeta que abre con un aviso no se
       adorna (temporada.test.js), y la etiqueta sería ese adorno. */
    assert.ok(h.indexOf('pda-nueva') > h.indexOf('aviso ambar'), 'la etiqueta salió encima del aviso');
    assert.equal(r[0].vivo, false, 'ya no espera y el reloj siguió');

    /* Ya no pregunta: lo que el cliente esté marcando no se le repinta debajo. */
    const despues = preguntasSocio(A);
    await vuelta(r[0]);
    A.dispararDoc('visibilitychange');
    await asentar();
    assert.equal(preguntasSocio(A), despues);
  });

  test('con la app escondida no pregunta; al volver a la app, pregunta en ese momento y la trae', async () => {
    const resp = { mi_solicitud: { ok: true, solicitud: ESPERA() } };
    const A = await enSocio(resp);
    const r = relojSocio(A)[0];
    const antes = preguntasSocio(A);
    A.ctx.document.hidden = true;
    await vuelta(r);
    assert.equal(preguntasSocio(A), antes, 'preguntó con la app escondida');
    resp.mi_solicitud = { ok: true, solicitud: PROPUESTA() };
    A.ctx.document.hidden = false;
    A.dispararDoc('visibilitychange');
    await asentar();
    assert.equal(preguntasSocio(A), antes + 1);
    assert.match(A.elem('propuestaCaja').innerHTML, /Nueva: acaba de llegar/);
  });

  test('un corte de red no le borra la tarjeta ni para el reloj; la vuelta siguiente la trae', async () => {
    const resp = { mi_solicitud: { ok: true, solicitud: ESPERA() } };
    const A = await enSocio(resp);
    const r = relojSocio(A)[0];
    const antes = cajaSocio(A);
    resp.mi_solicitud = { __estado: 500 };
    await vuelta(r);
    resp.mi_solicitud = { ok: false };   // sin sesión en la base: tampoco se sabe nada
    await vuelta(r);
    assert.equal(cajaSocio(A), antes, 'un error cambió la tarjeta');
    assert.equal(r.vivo, true, 'un error paró el reloj');
    resp.mi_solicitud = { ok: true, solicitud: PROPUESTA() };
    await vuelta(r);
    assert.match(A.elem('propuestaCaja').innerHTML, /Nueva: acaba de llegar/);
  });

  test('«Salir» lo para: quien entre después en ese teléfono no hereda el reloj', async () => {
    const resp = { mi_solicitud: { ok: true, solicitud: ESPERA() } };
    const A = await enSocio(resp);
    const r = relojSocio(A)[0];
    A.ev('salir()');
    await asentar();
    assert.equal(r.vivo, false);
    const antes = preguntasSocio(A);
    await vuelta(r);
    A.dispararDoc('visibilitychange');
    await asentar();
    assert.equal(preguntasSocio(A), antes, 'siguió preguntando sin sesión');
  });

  test('la cuenta junta: en Inicio también le aparece sola; en otra pestaña no pregunta', async () => {
    const resp = { mi_solicitud: { ok: true, solicitud: ESPERA() } };
    const A = await enSocio(resp, { junta: true });
    assert.equal(A.ev('PANTALLA'), 'inicio');
    const r = relojSocio(A);
    assert.equal(r.length, 1);
    A.ev("irA('pista')");
    const antes = preguntasSocio(A);
    await vuelta(r[0]);
    assert.equal(preguntasSocio(A), antes, 'preguntó con la tarjeta fuera de la vista');
    A.ev("irA('inicio')");
    await asentar();
    resp.mi_solicitud = { ok: true, solicitud: PROPUESTA() };
    await vuelta(r[0]);
    assert.match(A.elem('propuestaCaja').innerHTML, /Nueva: acaba de llegar/);
  });

  test('la propuesta que ya estaba al abrir no sale con «Nueva», y no hay reloj: no hay nada que esperar', async () => {
    const A = await enSocio({ mi_solicitud: { ok: true, solicitud: PROPUESTA() } });
    assert.match(plano(cajaSocio(A)), /Te hicimos una propuesta/);
    assert.doesNotMatch(cajaSocio(A), /pda-nueva/);
    assert.equal(relojSocio(A).length, 0);
  });

  test('sin el archivo del reloj (un service worker viejo): no promete «te aparece sola» y la cuenta abre igual', async () => {
    const A = await enSocio({ mi_solicitud: { ok: true, solicitud: ESPERA() } }, { banco: { sin: ['respuesta-sola.js'] } });
    assert.equal(A.ev('PANTALLA'), 'sin_juntar');
    const t = plano(cajaSocio(A));
    assert.match(t, /la ves aquí al abrir la app/);
    assert.doesNotMatch(t, /aparece aquí sola/);
    assert.equal(relojSocio(A).length, 0);
  });
});

/* ========================================================================== */
/* ---- play/, en la pestaña Crédito. Los relojes de la página quedan en
   window.__iv y la red contesta lo que diga window.__resp en ese momento. ---- */
async function enPlay(resp, o) {
  const P = abrirPlay(o || {});
  P.ev('window.__l = []; window.__resp = ' + JSON.stringify(resp) + ';' +
       ' fetch = function (u, o) { var s = String(u); var fn = (/rpc\\/([a-z_]+)/.exec(s) || [, ""])[1];' +
       ' window.__l.push(fn);' +
       ' var r = window.__resp[fn]; if (r && r.__estado) return Promise.resolve({ ok: false, status: r.__estado, json: function () { return Promise.resolve({}); } });' +
       ' return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(r || { ok: true }); } }); };' +
       ' window.__iv = [];' +
       ' setInterval = function (f, ms) { window.__iv.push({ f: f, ms: ms, vivo: true }); return window.__iv.length; };' +
       ' clearInterval = function (id) { var r = window.__iv[id - 1]; if (r) r.vivo = false; };');
  P.ev('SESION = { access_token: "t", user: { user_metadata: {} } }; VISTA = "cuenta"; TAB = "credito"; cargarMiSolicitud();');
  await asentar(12);
  return {
    P,
    caja: () => P.elems.solicitudBox.innerHTML,
    preguntas: () => JSON.parse(P.ev('JSON.stringify(window.__l)')).filter(f => f === 'mi_solicitud').length,
    relojes: () => JSON.parse(P.ev('JSON.stringify(window.__iv.map(function (r) { return { ms: r.ms, vivo: r.vivo }; }))')),
    contestar: x => P.ev('window.__resp.mi_solicitud = ' + JSON.stringify(x)),
    vuelta: async () => { await P.ev('window.__iv[0].f()'); await asentar(); },
    /* Solo el oyente del reloj: la página tiene otros para el volver a la app. */
    volver: async () => { P.ev("(document._oyentes.visibilitychange || []).filter(function (f) { return f.name === 'alVolver'; }).forEach(function (f) { f({}); })"); await asentar(); }
  };
}

describe('3. play/: la propuesta le aparece sola en Crédito', () => {
  test('mientras espera, pregunta cada 20 s sin mover la calculadora; cuando Joan contesta, aparece con «Nueva» y el reloj se para', async () => {
    const J = await enPlay({ mi_solicitud: { ok: true, solicitud: ESPERA() } });
    assert.match(plano(J.caja()), /te aparece aquí sola, en la pestaña Crédito, sin recargar/);
    assert.deepEqual(J.relojes(), [{ ms: 20000, vivo: true }]);

    /* Sigue esperando: pregunta, y no repinta. Repintar la espera vuelve a
       poner la calculadora en lo que pidió, y la persona puede estar
       moviéndola para cambiarlo. */
    J.P.ev("$('solicitudBox').innerHTML = 'MARCA'; window.__calc = 0;" +
           ' var __pc = ponerCalculadoraEnLoPedido; ponerCalculadoraEnLoPedido = function (s) { window.__calc++; return __pc(s); };');
    const antes = J.preguntas();
    await J.vuelta();
    assert.equal(J.preguntas(), antes + 1);
    assert.equal(J.caja(), 'MARCA', 'repintó la espera');
    assert.equal(J.P.ev('window.__calc'), 0, 'le movió la calculadora');

    J.contestar({ ok: true, solicitud: PROPUESTA() });
    await J.vuelta();
    const h = J.caja();
    assert.match(h, /✨ Nueva: acaba de llegar/);
    assert.match(plano(h), /Te hicimos una propuesta/);
    assert.ok(h.indexOf('pda-nueva') > h.indexOf('aviso ambar'), 'la etiqueta salió encima del aviso');
    assert.deepEqual(J.relojes(), [{ ms: 20000, vivo: false }]);

    /* Volver a mirar (cargarMiSolicitud) es que ya la vio: sin «Nueva». */
    J.P.ev('cargarMiSolicitud()');
    await asentar(12);
    assert.doesNotMatch(J.caja(), /pda-nueva/);
  });

  test('fuera de Crédito, o con la app escondida, no pregunta; al volver a la app, sí', async () => {
    const J = await enPlay({ mi_solicitud: { ok: true, solicitud: ESPERA() } });
    const antes = J.preguntas();
    J.P.ev("TAB = 'historial'");
    await J.vuelta();
    J.P.ev("TAB = 'credito'; document.hidden = true");
    await J.vuelta();
    await J.volver();
    assert.equal(J.preguntas(), antes, 'preguntó sin la pestaña a la vista');
    J.P.ev('document.hidden = false');
    J.contestar({ ok: true, solicitud: PROPUESTA() });
    await J.volver();
    assert.equal(J.preguntas(), antes + 1);
    assert.match(J.caja(), /Nueva: acaba de llegar/);
  });

  test('nunca pinta encima de una propuesta a medias (la casilla o la cuenta elegida): espera a la vuelta siguiente', async () => {
    const J = await enPlay({ mi_solicitud: { ok: true, solicitud: ESPERA() } });
    J.P.ev("$('solicitudBox').innerHTML = 'MARCA'; var __casilla = casillaDeLaPropuestaMarcada; casillaDeLaPropuestaMarcada = function () { return true; };");
    J.contestar({ ok: true, solicitud: PROPUESTA() });
    await J.vuelta();
    assert.equal(J.caja(), 'MARCA', 'pintó encima de lo que la persona estaba marcando');
    assert.equal(J.relojes()[0].vivo, true, 'se rindió: no la traerá nunca');
    J.P.ev("casillaDeLaPropuestaMarcada = __casilla; var __destino = destinoAMedias; destinoAMedias = function () { return true; };");
    await J.vuelta();
    assert.equal(J.caja(), 'MARCA', 'pintó encima de la cuenta elegida');
    J.P.ev('destinoAMedias = __destino');
    await J.vuelta();
    assert.match(J.caja(), /Nueva: acaba de llegar/);
  });

  test('un corte de red no le borra la tarjeta ni para el reloj', async () => {
    const J = await enPlay({ mi_solicitud: { ok: true, solicitud: ESPERA() } });
    const antes = J.caja();
    J.contestar({ __estado: 500 });
    await J.vuelta();
    J.contestar({ ok: false });
    await J.vuelta();
    assert.equal(J.caja(), antes);
    assert.equal(J.relojes()[0].vivo, true);
  });

  test('«Salir» lo para', async () => {
    const J = await enPlay({ mi_solicitud: { ok: true, solicitud: ESPERA() } });
    J.P.ev('salirDeCuenta()');
    await asentar();
    assert.equal(J.relojes()[0].vivo, false);
    const antes = J.preguntas();
    await J.vuelta();
    await J.volver();
    assert.equal(J.preguntas(), antes, 'siguió preguntando sin sesión');
  });

  test('sin el archivo del reloj: el texto de siempre, sin reloj, y la tarjeta sale igual', async () => {
    const J = await enPlay({ mi_solicitud: { ok: true, solicitud: ESPERA() } }, { sinRespuestaSola: true });
    const t = plano(J.caja());
    assert.match(t, /Cuando la tengamos la ves aquí, en la pestaña Crédito/);
    assert.doesNotMatch(t, /aparece aquí sola/);
    assert.deepEqual(J.relojes(), []);
  });
});

/* ========================================================================== */
/* ---- el CRM, como en escribirle-desde-solicitudes.test.js ---- */
const CLAVE = 'clave-de-prueba-bien-larga';
const AHORA = '2026-11-13T10:00:00-05:00';
const MARTA = { id: 'F1', nombre: 'Marta Inventada', cedula: '1000000011', telefono: '3100000011', whatsappIgual: true,
  cuentaJunta: { celular: '3100000011', registro_id: 11 } };
const DUENA = { id: 'F2', nombre: 'Duena Inventada', cedula: '1000000022', telefono: '3100000022', whatsappIgual: true };
const sol = (id, extra) => Object.assign({ id, origen: 'nube', estado: 'nueva', app: 'tugarantia', capital: 300000,
  pedido_monto: 300000, producto: 'quincenal', registro_id: null, pedido: { origen: 'play', fecha_pago: '2026-11-28', dias: 15 },
  fecha_corte: '2026-11-28', creada_en: '2026-11-13T14:55:00Z' }, extra || {});
const NUEVO = sol(501, { nombre: 'Nuevo Inventado', cedula: '3200000501', celular: '3200000501' });
/* Alguien abrió una cuenta con el número de la ficha de Duena: no se sabe si es ella. */
const SIN_JUNTAR = sol(502, { nombre: 'Quien Dice Ser', cedula: '3100000022', celular: '3100000022', cuenta_sin_juntar: true });
const PLATA = sol(503, { app: 'platachat', nombre: 'Plata Inventada', cedula: '3200000503', celular: '3200000503', tasa: 0.2,
  pedido: { cortes: 1, automatica: 'nuevo' } });
/* Desde su cuenta junta con una ficha de cédula: su app no la ve. */
const DE_SOCIO = sol(504, { nombre: 'Marta Inventada', cedula: '1000000011', celular: null, pedido: null });
/* Pegada en el CRM con un celular en la cédula: no tiene app. */
const PEGADA_CEL = { origen: 'pegada', id: 'peg-3', nombre: 'Sin Cuenta Con Cel', cedula: '3209999999', capital: 200000, producto: 'quincenal', creada_en: '2026-11-13' };
/* Desde la app (solicitar_por_sesion), con la ficha llavada por su celular:
   sin pedido.origen 'play', y su app sí la ve. */
const DESDE_APP = sol(509, { nombre: 'App Inventada', cedula: '3200000509', celular: null, pedido: null });
const TODAS = [NUEVO, SIN_JUNTAR, PLATA, DE_SOCIO, PEGADA_CEL, DESDE_APP];
/* 5-dic-2026 — a quien pidió desde la página va el enlace de la puerta
   (urlPuerta, la misma de las invitaciones): puede no tener la app. */
const PUERTA = 'https://tugarantia.net/play/';

function montar() {
  const vistas = [];
  const resp = (status, cuerpo) => ({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(cuerpo === undefined ? '' : JSON.stringify(cuerpo)), json: () => Promise.resolve(cuerpo) });
  const tabla = {
    chat_hilo_de_celular: c => ({ ok: true, hilo: String(c.p_celular) }),
    chat_de: [], chat_conversaciones: [], chat_responder: 9001,
    listar_solicitudes_abiertas: TODAS.filter(s => s.origen === 'nube'),
    contrapropuesta_solicitud: { ok: true }
  };
  const red = (url, cfg) => {
    const fn = (/\/rpc\/([a-z_]+)$/.exec(String(url)) || [])[1];
    let cuerpo = null;
    try { cuerpo = cfg && cfg.body ? JSON.parse(cfg.body) : null; } catch (e) { cuerpo = null; }
    vistas.push({ fn, cuerpo });
    const r = tabla[fn];
    if (r !== undefined) return Promise.resolve(resp(200, typeof r === 'function' ? r(cuerpo) : r));
    if (/^listar_/.test(fn || '')) return Promise.resolve(resp(200, []));
    return Promise.resolve(resp(404, { message: 'no existe' }));
  };
  const P = abrirPanel({ red, ahora: AHORA });
  P.almacen.joan_socios_sb = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: CLAVE });
  P.cargarCartera({ socios: [MARTA, DUENA], prestamos: [], config: { negocio: 'Tu Garantía' }, equipo: [] });
  P.ev('_solicitudes = ' + JSON.stringify(TODAS) + "; _solEstado = 'ok'; _solHora = '10:00'; renderBandeja()");
  const real = globalThis.fetch;
  globalThis.fetch = (u, c) => red(String(u), c);
  return { P, de: fn => vistas.filter(v => v.fn === fn), cerrar: () => { globalThis.fetch = real; } };
}
const con = fn => async () => { const M = montar(); try { await fn(M); } finally { M.cerrar(); } };
const cuadro = P => (P.elems.mBody || {}).innerHTML || '';
/* El botón de WhatsApp del cuadro: a qué número y con qué texto. */
function whatsapp(P) {
  const m = /<a class="btn btn-wa" target="_blank" rel="noopener noreferrer" href="([^"]+)">📲 Avisarle por WhatsApp<\/a>/.exec(cuadro(P));
  if (!m) return null;
  const u = new URL(m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'"));
  return { numero: u.origin + u.pathname, texto: u.searchParams.get('text') };
}

describe('4. el CRM: «📲 Avisarle por WhatsApp» después de mandar la propuesta', () => {
  test('al mandarla: el botón va al celular de quien pidió, con el mensaje sin cifras y el enlace de la página donde pidió, y el chat sigue al lado', con(async ({ P, de }) => {
    const poner = (id, v) => P.ev("document.getElementById('" + id + "').value=" + JSON.stringify(String(v)));
    P.ev("editarContrapropuesta('501','unico')");
    poner('cpCap', 800000); poner('cpPct', 20); poner('cpDias', 30); poner('cpTexto', '');
    P.ev("guardarContrapropuesta('501')");
    await asentar();
    assert.equal(de('contrapropuesta_solicitud').length, 1);
    const w = whatsapp(P);
    assert.ok(w, 'no salió el botón de WhatsApp');
    assert.equal(w.numero, 'https://wa.me/573200000501');
    assert.equal(w.texto, 'Hola, Nuevo. Ya te respondimos tu solicitud de crédito en Tu Garantía. ' +
      'Entra a ' + PUERTA + ' para ver la propuesta y aceptarla si te sirve.');
    /* Sin cifras: las lee en su app, con las condiciones y la casilla. Y nunca un %. */
    assert.doesNotMatch(w.texto, /\d|%|\$/);
    const h = cuadro(P);
    assert.match(h, /onclick="avisarPropuestaPorElChat\(\)">💬 Avisarle por el chat<\/button>/);
    assert.ok(h.indexOf('btn-wa') < h.indexOf('avisarPropuestaPorElChat'), 'WhatsApp, que es lo que le suena en el celular, va primero');
    /* Lo que se le dice a Joan es lo que pasa: abierta, le aparece; cerrada, no le llega nada. */
    assert.match(plano(h), /si tiene la app abierta, le aparece sola en unos segundos; si no, la ve al abrirla\. Al celular no le llega aviso\./);
    assert.match(plano(h), /No sale nada solo/);
    assert.equal(de('chat_responder').length, 0, 'mandó algo sin que Joan lo tocara');
  }));

  test('cuenta sin juntar: el mismo número, pero SIN el nombre que escribió (como en el chat)', con(async ({ P }) => {
    P.ev("ofrecerAvisarPorElChat('502', { capital: 300000, total: 360000 }, 'contrapropuesta_solicitud')");
    const w = whatsapp(P);
    assert.ok(w);
    assert.equal(w.numero, 'https://wa.me/573100000022');
    assert.equal(w.texto, 'Hola. Ya te respondimos tu solicitud de crédito en Tu Garantía. ' +
      'Entra a ' + PUERTA + ' para ver la propuesta y aceptarla si te sirve.');
    assert.doesNotMatch(cuadro(P), /Hola, Quien/);
  }));

  test('quien pidió desde la app: «abre tu app», sin enlace (la tiene instalada y ahí la ve)', con(async ({ P }) => {
    P.ev("ofrecerAvisarPorElChat('509', { capital: 300000, total: 360000 }, 'contrapropuesta_solicitud')");
    const w = whatsapp(P);
    assert.ok(w, 'a quien pidió desde su app no le salió el botón');
    assert.equal(w.numero, 'https://wa.me/573200000509');
    assert.equal(w.texto, 'Hola, App. Ya te respondimos tu solicitud de crédito en Tu Garantía. ' +
      'Abre tu app para ver la propuesta y aceptarla si te sirve.');
  }));

  test('PlataChat: el botón también, y el mensaje lo manda a PlataChat', con(async ({ P }) => {
    P.ev("ofrecerAvisarPorElChat('503', { capital: 300000, total: 360000, cuotas: [] }, 'contrapropuesta_solicitud')");
    const w = whatsapp(P);
    assert.ok(w, 'a PlataChat no le salió el botón');
    assert.equal(w.numero, 'https://wa.me/573200000503');
    assert.equal(w.texto, 'Hola, Plata. Ya te respondimos tu solicitud de crédito en PlataChat. ' +
      'Abre PlataChat para ver la propuesta y aceptarla si te sirve.');
    /* Lo de siempre de PlataChat se queda: no se ofrece repetirle por el chat lo que la base ya le escribió. */
    assert.doesNotMatch(cuadro(P), /avisarPropuestaPorElChat/);
    assert.match(plano(cuadro(P)), /ya la tiene escrita en su chat de PlataChat/);
  }));

  test('si su app no la muestra, o no tiene app, no hay botón: «abre tu app» lo mandaría a buscar lo que no está', con(async ({ P }) => {
    P.ev("ofrecerAvisarPorElChat('504', { capital: 300000, total: 360000 }, 'contrapropuesta_solicitud')");
    assert.equal(whatsapp(P), null, 'a la de cédula, que su app no ve, le ofreció «abre tu app»');
    assert.match(plano(cuadro(P)), /no la va a ver en su app/);
    P.ev("ofrecerAvisarPorElChat('peg-3', { capital: 200000, total: 240000 }, 'contrapropuesta_solicitud')");
    assert.equal(whatsapp(P), null, 'a una pegada, que no tiene app, le ofreció «abre tu app»');
  }));
});

/* ========================================================================== */
describe('5. el archivo llega a los teléfonos', () => {
  test('las dos páginas lo piden con la misma versión con la que sw.js lo guarda', () => {
    const SW = leer('sw.js');
    const enSW = /'app\/respuesta-sola\.js\?v=(\d+)'/.exec(SW);
    const enSocioHtml = /<script src="respuesta-sola\.js\?v=(\d+)"><\/script>/.exec(leer('app/socio.html'));
    const enPlayHtml = /<script src="\.\.\/app\/respuesta-sola\.js\?v=(\d+)"><\/script>/.exec(leer('play/index.html'));
    assert.ok(enSW, 'sw.js no lo guarda: sin red, la app abriría sin el reloj');
    assert.ok(enSocioHtml, 'socio.html no lo carga');
    assert.ok(enPlayHtml, 'play/ no lo carga');
    assert.equal(enSocioHtml[1], enSW[1]);
    assert.equal(enPlayHtml[1], enSW[1]);
  });
});
