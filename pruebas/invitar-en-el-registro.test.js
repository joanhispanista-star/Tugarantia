'use strict';
/* ==========================================================================
 * LLEGAR CON CÓDIGO, EN play/ — 25-nov-2026
 *
 *   node --test pruebas/invitar-en-el-registro.test.js
 *
 * Joan (24-nov): «el link de invitacion o un codigo que le de una persona para
 * que se le active al nuevo cliente 50.000 de cupo automaticamente». Aquí se
 * abre play/ DE VERDAD (banco-play.js, banco-registro.js) y se mira lo que
 * pinta y lo que manda.
 *
 * Lo que estas pruebas cuidan:
 *   · ni el nombre de quien invita ni los $50.000 salen hasta que la base dice
 *     que el código vale;
 *   · el código no viaja con los datos del registro, ni en el acompañamiento,
 *     ni en la cuenta: va por su puerta, con la sesión;
 *   · en un teléfono prestado, el código de una persona no cae en la cuenta de
 *     otra;
 *   · los permisos son casillas aparte, sin marcar: desde el 27-nov dos (el
 *     nombre, y el pago a quien invita), y la del nombre sale en su propia
 *     llamada, después del código;
 *   · sin señal, sin la base o sin el archivo, la cuenta se abre igual.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('./banco-registro.js');
const { abrirPlay, RAIZ } = require('./banco-play.js');
const { asentar } = require('./esperar.js');
const I = require('../app/invitar.js');

const COD = 'LAURA-7K2M', ENLACE = '?i=' + COD;
const llamadas = P => JSON.parse(P.ev('JSON.stringify(window.__llamadas || [])'));
const aRpc = (P, fn) => llamadas(P).filter(x => x.url.indexOf('/rpc/' + fn) >= 0);
const portada = P => (P.elems.invitoPortada ? P.elems.invitoPortada.innerHTML : '');
const permiso = P => (P.elems.invitoPermiso ? P.elems.invitoPermiso.innerHTML : '');

/* La nube del banco, con lo del código contestado a gusto de la prueba. */
function nubeCon(P, o) {
  const r = Object.assign({ vale: { ok: true, vale: true }, usar: { ok: true, codigo: COD, autoriza: false, nueva: true, ya_tenia_otro: false },
    mia: { ok: true, invitacion: { codigo: COD, autoriza: false, en: '2026-11-25T15:00:00Z' } },
    ver: { ok: true, ver_nombre: true } }, o || {});
  const ll = B.nube(P);
  P.ev('window.__vale = ' + JSON.stringify(r.vale) + '; window.__usar = ' + JSON.stringify(r.usar) + '; window.__mia = ' + JSON.stringify(r.mia) +
    '; window.__ver = ' + JSON.stringify(r.ver) + ';' +
    ` var __deFondo = fetch;
      fetch = function (u, op) {
        var s = String(u), que = /rpc\\/codigo_de_invitar_vale/.test(s) ? '__vale' : /rpc\\/usar_codigo_de_invitar/.test(s) ? '__usar' :
                                 /rpc\\/mi_invitacion/.test(s) ? '__mia' : /rpc\\/dejar_ver_mi_nombre/.test(s) ? '__ver' : '';
        if (!que) return __deFondo(u, op);
        var h = (op && op.headers) || {}, c = null; try { c = JSON.parse(op.body); } catch (e) {}
        window.__llamadas.push({ url: s, metodo: op.method, cuerpo: c, auth: String(h.Authorization || '') });
        var v = window[que];
        if (v === 'corte') return Promise.reject(new TypeError('Failed to fetch'));
        if (typeof v === 'number') return Promise.resolve({ ok: false, status: v, json: function () { return Promise.resolve({}); } });
        return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(JSON.parse(JSON.stringify(v))); } });
      };`);
  return ll;
}
const pon = (P, k, v) => P.ev('window.' + k + ' = ' + JSON.stringify(v) + ';');
/* La casilla del código, como la deja quien la escribe: el valor y salir de ella. */
async function escribeCodigo(P, txt) {
  P.ev("$('rInvito').value = " + JSON.stringify(txt) + '; mirarInvito();');
  await asentar(10);
}
/* María, a mano (sin cédula), hasta el paso del celular. */
function hastaElCelular(P) {
  B.tocar(P, 'Prefiero escribir mis datos');
  B.casillas(P, 'identidad', B.DATOS_MARIA);
  P.ev('siguientePaso()');
  assert.equal(B.pasoActual(P), 'entrada', 'no llegó al paso del celular');
  /* El banco no lee el value del HTML; el navegador sí. */
  const v = /id="rInvito"[^>]*value="([^"]*)"/.exec(B.cuerpo(P));
  if (v) P.ev("$('rInvito').value = " + JSON.stringify(v[1]) + ';');
}
/* Y de ahí hasta «Tu autorización», con la casilla general marcada. */
function hastaElPermiso(P) {
  P.ev('siguientePaso()');   // «Tu rostro»: avisa una vez
  if (B.pasoActual(P) === 'rostro') P.ev('siguientePaso()');
  B.casillas(P, 'contacto', B.CONTACTO_MARIA);
  ['correo', 'celular2'].forEach(k => P.ev("anotarCampo($('f_" + k + "'))"));
  P.ev('Object.assign(REGISTRO, ' + JSON.stringify(B.RESTO) + '); guardarBorrador(REGISTRO);');
  P.ev("pintarRegistro(indiceDe('permiso')); $('autGeneral').checked = true; $('autSensible').checked = false;");
}
/* B.abrir carga la sesión de PlataChat si hay `search`; aquí no es esa marca. */
function abrirConEnlace(buscar, mas) {
  const P = abrirPlay(Object.assign({ hash: '#registro', search: buscar === undefined ? ENLACE : buscar }, mas || {}));
  assert.deepEqual(P.fallos, [], 'la página reventó al cargar: ' + P.fallos.map(String).join(' | '));
  P.ev('navigator.mediaDevices = { getUserMedia: function () { return new Promise(function () {}); } };');
  P.ev('window.__relojes = []; setTimeout = function (f, ms) { window.__relojes.push({ f: f, ms: ms }); return window.__relojes.length; }; clearTimeout = function () {};');
  return P;
}

describe('la portada, con el enlace de alguien', () => {
  const abrir = async (buscar, o) => {
    const P = abrirPlay({ search: buscar });
    assert.deepEqual(P.fallos, []);
    nubeCon(P, o);
    P.ev('INVITO_DICHO = {}; INVITO_PREGUNTANDO = {}; pintarEntrar();');
    return P;
  };

  test('sin enlace, la portada es la de siempre y no se le pregunta nada a la base', async () => {
    const P = await abrir('');
    await asentar(12);
    assert.equal(/invitoPortada/.test(P.elems.cuerpo.innerHTML), false);
    assert.equal(aRpc(P, 'codigo_de_invitar_vale').length, 0);
  });

  test('nada se promete antes de que la base conteste; con el sí, de parte de quién, la cifra y su condición', async () => {
    const P = await abrir(ENLACE);
    assert.match(P.elems.cuerpo.innerHTML, /<div id="invitoPortada"><\/div>/, 'prometió algo antes de saber si el código vale');
    await asentar(12);
    const h = portada(P);
    assert.match(h, /Vienes de parte de Laura/);
    assert.match(h, /Cupo para empezar/); assert.match(h, /\$50\.000/);
    assert.match(h, /no dinero/); assert.match(h, /podemos no aprobarlo/);
    assert.match(h, /onclick="abrirRegistro\(\)">Abrir mi cuenta</);
    assert.equal((h.match(/class="si"/g) || []).length, 1, 'al llegar solo está el código');
    assert.equal((h.match(/\(opcional\)/g) || []).length, 2, 'las dos fotos dicen que son opcionales');
    assert.match(h, /Foto de tu cara/, 'el registro pide la cara, no una selfie con la cédula en la mano');
    /* La pregunta lleva el código y nada de nadie, con la llave pública. */
    const ll = aRpc(P, 'codigo_de_invitar_vale');
    assert.equal(ll.length, 1);
    assert.deepEqual(ll[0].cuerpo, { p_codigo: COD });
    assert.match(ll[0].auth, /^Bearer sb_publishable_/);
    /* Volver a la portada no pregunta otra vez, y ya sale pintada. */
    P.ev('pintarEntrar()');
    await asentar(6);
    assert.equal(aRpc(P, 'codigo_de_invitar_vale').length, 1);
    assert.match(P.elems.cuerpo.innerHTML, /Vienes de parte de Laura/);
  });

  test('un código que no existe: se dice, y sin nombre ni cifra', async () => {
    const P = await abrir(ENLACE, { vale: { ok: true, vale: false } });
    await asentar(12);
    assert.match(portada(P), /no existe o ya no sirve/);
    assert.equal(/Laura|50\.000/.test(portada(P)), false);
  });

  test('sin señal, sin la migración, con la espera o con una respuesta que no dice nada: ni un peso', async () => {
    for (const v of ['corte', 404, 500, { ok: false, motivo: 'espera' }, { ok: true }, null]) {
      const P = await abrir(ENLACE, { vale: v });
      await asentar(12);
      assert.equal(portada(P), '', 'prometió algo con ' + JSON.stringify(v) + ': ' + portada(P));
    }
  });

  test('lo que no es un código no pinta ni pregunta; y un texto con forma de código no sale hasta el sí', async () => {
    const P = await abrir('?i=%3Cscript%3Ealert(1)%3C/script%3E');
    await asentar(12);
    assert.equal(/invitoPortada|script>alert/.test(P.elems.cuerpo.innerHTML), false);
    assert.equal(aRpc(P, 'codigo_de_invitar_vale').length, 0);
    const Q = await abrir('?i=BANCO-7K2M', { vale: { ok: true, vale: false } });
    await asentar(12);
    assert.equal(/Banco/.test(portada(Q) + Q.elems.cuerpo.innerHTML), false, 'pintó «de parte de Banco» con un código inventado');
  });

  test('en PlataChat no existe, y sin el archivo la página es la de siempre', async () => {
    const P = abrirPlay({ search: '?marca=platachat&i=' + COD });
    P.ev('MARCA = "platachat";');
    assert.equal(P.ev('conInvito()'), false); assert.equal(P.ev('codigoDelEnlace()'), ''); assert.equal(P.ev('cajaInvitoEntrada() + cajaInvitoPermiso() + cajaMiInvito() + cajaInvitoPortada()'), '');
    const S = abrirPlay({ search: ENLACE, sinInvitar: true });
    assert.deepEqual(S.fallos, [], 'sin app/invitar.js la página reventó');
    S.ev('pintarEntrar()');
    assert.match(S.elems.cuerpo.innerHTML, /Abre tu cuenta/);
    assert.equal(S.ev('cajaInvitoEntrada() + cajaInvitoPermiso() + cajaMiInvito() + cajaInvitoPortada() + codigoDelRegistro()'), '');
    assert.equal(S.ev('invitoEscrito()'), null); assert.equal(S.ev('mandarElInvito()'), false);
  });

  test('con el motor de antes (sin la cifra) no hay tarjeta', async () => {
    const P = await abrir(ENLACE);
    P.ev('M = Object.assign({}, M); delete M.CUPO_POR_CODIGO; pintarEntrar();');
    await asentar(12);
    assert.equal(portada(P), '');
    assert.equal(P.ev('pesosDelInvito()'), '');
  });

  test('la cifra es la del motor, no una escrita aquí', async () => {
    const P = await abrir(ENLACE);
    await asentar(12);
    P.ev('M = Object.assign({}, M, { CUPO_POR_CODIGO: 70000 }); pintarEntrar();');
    assert.match(P.elems.cuerpo.innerHTML, /\$70\.000/);
    const src = fs.readFileSync(path.join(RAIZ, 'play', 'index.html'), 'utf8');
    const trozo = src.slice(src.indexOf(' * LLEGAR CON CÓDIGO'), src.indexOf('/* Con lo que la persona movió antes'));
    assert.ok(trozo.length > 2000, 'no encontré el bloque');
    assert.equal(/5\d?0?000/.test(trozo.replace(/\/\*[\s\S]*?\*\//g, '')), false, 'hay una cifra escrita a mano');
  });
});

describe('el paso del celular', () => {
  test('con el enlace, la casilla trae el código; sin él, está cerrada detrás de un botón', async () => {
    const P = abrirConEnlace(); nubeCon(P);
    hastaElCelular(P);
    const h = B.cuerpo(P);
    assert.match(h, /id="rInvito"[^>]*value="LAURA-7K2M"/);
    assert.match(h, /<div id="cajaInvito">/);
    assert.match(h, /class="btn sec sm oculto" id="btnInvito"/);
    assert.match(h, /Código de invitación \(opcional\)/);
    await asentar(12);
    assert.match(P.elems.invitoDice.textContent, /^Vienes de parte de Laura\. Queda anotado quién te invitó\.$/);

    const Q = B.abrir(); nubeCon(Q);
    hastaElCelular(Q);
    const g = B.cuerpo(Q);
    assert.match(g, /id="rInvito"[^>]*value=""/);
    assert.match(g, /<div id="cajaInvito" class="oculto">/);
    assert.match(g, /onclick="abrirInvito\(\)">Tengo un código de invitación</);
    await asentar(8);
    assert.equal(aRpc(Q, 'codigo_de_invitar_vale').length, 0, 'preguntó sin que haya código');
  });

  test('el código se escribe como sea, y hasta el enlace entero pegado', async () => {
    const P = B.abrir(); nubeCon(P);
    hastaElCelular(P);
    await escribeCodigo(P, 'laura 7k2m');
    assert.equal(P.ev("$('rInvito').value"), COD);
    assert.match(P.elems.invitoDice.textContent, /Vienes de parte de Laura/);
    await escribeCodigo(P, 'Mira, entra con https://tugarantia.net/play/?i=LAURA-7K2M');
    assert.equal(P.ev("$('rInvito').value"), COD);
    P.ev('tecleaInvito()');
    assert.equal(P.elems.invitoDice.textContent, '', 'mientras escribe no se queda lo de antes');
  });

  test('un código que no sirve se dice UNA vez, y el segundo «Continuar» sigue sin código', async () => {
    const P = B.abrir(); nubeCon(P, { vale: { ok: true, vale: false } });
    hastaElCelular(P);
    await escribeCodigo(P, 'CARLOS-4T9Q');
    assert.match(P.elems.invitoDice.textContent, /no existe o ya no sirve/);
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    assert.equal(B.pasoActual(P), 'entrada');
    assert.match(B.texto(B.caja(P)), /Ese código no existe o ya no sirve.*tu registro es igual/);
    P.ev('siguientePaso()');
    assert.equal(B.pasoActual(P), 'rostro', 'el código no puede tapar el registro');
    assert.equal(P.ev("Object.prototype.hasOwnProperty.call(REGISTRO, 'invito')"), false, 'sin código y sin enlace, el borrador no guarda nada');
    assert.equal(P.ev('codigoDelRegistro()'), '');
    /* Lo que ni siquiera es un código, igual. */
    const Q = B.abrir(); nubeCon(Q);
    hastaElCelular(Q);
    Q.ev("$('rInvito').value = 'me invitó Laura';");
    B.toque(Q, B.CEL_MARIA, B.CLAVE_MARIA);
    assert.equal(B.pasoActual(Q), 'entrada');
    Q.ev('siguientePaso()');
    assert.equal(B.pasoActual(Q), 'rostro');
    assert.equal(aRpc(Q, 'codigo_de_invitar_vale').length, 0);
  });

  test('sin señal no frena: el código queda, sin prometer nada', async () => {
    const P = abrirConEnlace(); nubeCon(P, { vale: 'corte' });
    hastaElCelular(P);
    await asentar(12);
    assert.match(P.elems.invitoDice.textContent, /Lo comprobamos cuando abras tu cuenta/);
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    assert.equal(B.pasoActual(P), 'rostro');
    assert.equal(P.ev('REGISTRO.invito'), COD);
    /* En el último paso: sin saber si vale, no se pinta ni el nombre ni la casilla. */
    hastaElPermiso(P);
    await asentar(12);
    assert.equal(/Laura|autInvito/.test(B.cuerpo(P) + permiso(P)), false);
  });

  test('quitar el código del enlace lo quita de verdad, también al volver y al recargar', async () => {
    const P = abrirConEnlace(); nubeCon(P);
    hastaElCelular(P);
    P.ev("$('rInvito').value = '';");
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    assert.equal(P.ev('codigoDelRegistro()'), '');
    P.ev("pintarRegistro(indiceDe('entrada'))");
    assert.match(B.cuerpo(P), /id="rInvito"[^>]*value=""/, 'el código que quitó volvió solo');
    /* La recarga de la cámara: el borrador lo recuerda. */
    const R = abrirPlay({ almacen: P.almacen, sesion: P.sesion, search: ENLACE, hash: '#registro' });
    assert.equal(R.ev('codigoDelRegistro()'), '');
  });

  test('la vuelta de la cámara no pierde el código, venga del enlace o escrito a mano', async () => {
    const P = B.abrir(); nubeCon(P);
    hastaElCelular(P);
    await escribeCodigo(P, COD);
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    const R = abrirPlay({ almacen: P.almacen, sesion: {}, hash: '#registro' });
    assert.equal(R.ev('codigoDelRegistro()'), COD, 'se perdió con la recarga');
    /* Del enlace, antes de pasar por la casilla: está en la dirección. */
    const Q = abrirConEnlace(); nubeCon(Q);
    assert.equal(Q.ev('codigoDelRegistro()'), COD);
    assert.equal(Q.ev("Object.prototype.hasOwnProperty.call(REGISTRO, 'invito')"), false, 'se copió antes de que la persona lo viera');
  });
});

describe('el teléfono prestado', () => {
  test('el código no es «algo escrito»: no hace preguntar «¿Es tuyo?» ni se cuenta como dato borrado', () => {
    const P = abrirPlay({});
    assert.equal(P.ev("hayAlgoEscritoEn({ intento: 'x', invito: 'LAURA-7K2M' })"), false);
    assert.equal(P.ev("hayAlgoEscritoEn({ intento: 'x', invito: 'LAURA-7K2M', nombres: 'Ana' })"), true);
    P.ev("REGISTRO = { intento: 'x', invito: 'LAURA-7K2M', celular: '3001112233' };");
    assert.equal(P.ev('loQueSeLlenoEnEsteRegistro().datos'), false);
  });

  test('«Empezar de cero» se lleva el escrito a mano; el del enlace sigue en la dirección', async () => {
    const P = B.abrir(); nubeCon(P);
    hastaElCelular(P);
    await escribeCodigo(P, 'CARLOS-4T9Q');
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    assert.equal(P.ev('codigoDelRegistro()'), 'CARLOS-4T9Q');
    P.ev('empezarDeNuevo()');
    assert.equal(P.ev('codigoDelRegistro()'), '', 'a quien empieza de cero le quedó el código del anterior');
    const Q = abrirConEnlace(); nubeCon(Q);
    hastaElCelular(Q);
    Q.ev("$('rInvito').value = '';");
    B.toque(Q, B.CEL_MARIA, B.CLAVE_MARIA);
    Q.ev('empezarDeNuevo()');
    assert.equal(Q.ev('codigoDelRegistro()'), COD);
  });

  test('con otro celular, el código que YA estaba en la casilla se va; el que se escribió ahora se queda', async () => {
    const P = B.abrir(); nubeCon(P);
    hastaElCelular(P);
    await escribeCodigo(P, COD);
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    assert.equal(P.ev('codigoDelRegistro()'), COD);
    /* Pedro vuelve a ese paso en el mismo teléfono: la casilla trae el de María. */
    P.ev("pintarRegistro(indiceDe('entrada')); $('rInvito').value = '" + COD + "';");
    B.toque(P, B.CEL_PEDRO, B.CLAVE_PEDRO);
    assert.equal(P.ev('REGISTRO.celular'), B.CEL_PEDRO);
    assert.equal(P.ev('codigoDelRegistro()'), '', 'Pedro quedó invitado por quien invitó a María');

    const Q = B.abrir(); nubeCon(Q);
    hastaElCelular(Q);
    await escribeCodigo(Q, COD);
    B.toque(Q, B.CEL_MARIA, B.CLAVE_MARIA);
    Q.ev("pintarRegistro(indiceDe('entrada')); $('rInvito').value = 'CARLOS-4T9Q';");
    B.toque(Q, B.CEL_PEDRO, B.CLAVE_PEDRO);
    assert.equal(Q.ev('codigoDelRegistro()'), 'CARLOS-4T9Q', 'se perdió el que escribió Pedro');
  });

  test('la cola de una persona no sale con la cuenta de otra', async () => {
    const P = abrirPlay({}); nubeCon(P);
    P.almacen[I.LLAVE_COLA] = JSON.stringify({ celular: B.CEL_MARIA, codigo: COD, autoriza: true });
    P.ev('SESION = { access_token: "t-pedro", user: { email: "' + B.CORREO_PEDRO + '" } };');
    assert.equal(P.ev('mandarElInvito()'), false);
    await asentar(10);
    assert.equal(aRpc(P, 'usar_codigo_de_invitar').length, 0);
    assert.ok(P.almacen[I.LLAVE_COLA], 'se perdió lo de María');
    P.ev('SESION = { access_token: "t-maria", user: { email: "' + B.CORREO_MARIA + '" } };');
    assert.equal(P.ev('mandarElInvito()'), true);
    await asentar(10);
    const ll = aRpc(P, 'usar_codigo_de_invitar');
    assert.equal(ll.length, 1); assert.equal(ll[0].auth, 'Bearer t-maria');
    assert.equal(P.almacen[I.LLAVE_COLA], undefined);
  });

  test('«Salir» se lleva lo que se sabía de esa cuenta, y una respuesta que llega tarde no pinta en la de otro', async () => {
    const P = abrirPlay({}); nubeCon(P);
    P.ev('SESION = { access_token: "t-maria", user: { email: "' + B.CORREO_MARIA + '" } }; pintarCuenta();');
    await asentar(20);
    assert.equal(P.ev('MI_INVITO'), COD);
    P.ev('salirDeCuenta()');
    assert.equal(P.ev('MI_INVITO + INVITO_RESULTADO'), '');
    /* La de María en camino cuando Pedro ya entró. */
    P.ev('SESION = { access_token: "t-maria", user: { email: "' + B.CORREO_MARIA + '" } }; cargarMiInvito(); SESION = { access_token: "t-pedro", user: { email: "' + B.CORREO_PEDRO + '" } };');
    await asentar(20);
    assert.equal(P.ev('MI_INVITO'), '', 'a Pedro se le pintó con quién llegó María');
  });
});

describe('de punta a punta', () => {
  async function registro(buscar, o, antesDeAbrir) {
    const P = buscar === null ? B.abrir() : abrirConEnlace(buscar);
    nubeCon(P, o);
    hastaElCelular(P);
    await asentar(12);
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    assert.equal(B.pasoActual(P), 'rostro', B.texto(B.caja(P)));
    hastaElPermiso(P);
    await asentar(12);
    if (antesDeAbrir) antesDeAbrir(P);
    B.tocar(P, 'Abrir mi cuenta');
    await asentar(40);
    return P;
  }

  test('con el enlace: el código llega por su puerta y NO con los datos, y la pantalla dice de parte de quién viene', async () => {
    const P = await registro(ENLACE, null, Q => {
      const caja = B.cuerpo(Q) + permiso(Q);
      /* 27-nov-2026 — las dos del boceto, en su orden: primero el nombre, después el pago. */
      const nombre = caja.indexOf('<input type="checkbox" id="autInvitoNombre"><span>Autorizo que Laura vea mi primer nombre y qué datos me faltan. Nunca ve lo que escribí.</span>');
      const pago = caja.indexOf('<input type="checkbox" id="autInvito"><span>Autorizo que Laura sepa cuando pague a tiempo mi primer crédito, para que Tu Garantía le pague por invitarme.</span>');
      assert.ok(nombre >= 0, 'falta la casilla del nombre'); assert.ok(pago > nombre, 'falta la del pago, o salió antes que la del nombre');
      assert.match(caja, /Puedo decir que no a las dos: no cambia mi crédito\./);
      assert.equal(/id="autInvito(Nombre)?"[^>]*checked/.test(caja), false, 'un permiso viene marcado');
    });
    assert.equal(P.ev('VISTA'), 'listo', B.texto(B.caja(P)));
    const usa = aRpc(P, 'usar_codigo_de_invitar');
    assert.equal(usa.length, 1);
    assert.deepEqual(usa[0].cuerpo, { p_codigo: COD, p_autoriza: false, p_version: null });
    assert.match(usa[0].auth, /^Bearer tok-573001112233/, 'salió sin la sesión de la cuenta');
    assert.equal(aRpc(P, 'dejar_ver_mi_nombre').length, 0, 'sin la casilla del nombre no se pide nada');
    /* Nada del código en lo que recibe la bandeja, la cuenta o el acompañamiento. */
    llamadas(P).filter(x => !/usar_codigo_de_invitar|codigo_de_invitar_vale|dejar_ver_mi_nombre/.test(x.url)).forEach(x => {
      assert.equal(/LAURA-7K2M|invito/i.test(JSON.stringify(x.cuerpo || {})), false, 'el código viajó en ' + x.url);
    });
    /* La cuenta primero: el código sale después del signup. */
    const orden = llamadas(P).map(x => x.url);
    assert.ok(orden.findIndex(u => /usar_codigo/.test(u)) > orden.findIndex(u => /auth\/v1\/signup/.test(u)));
    assert.equal(P.almacen[I.LLAVE_COLA], undefined, 'ya quedó y la cola sigue');
    const h = P.elems.miInvito.innerHTML;
    assert.match(h, /Vienes de parte de Laura/); assert.match(h, /\$50\.000/); assert.match(h, /podemos no aprobarlo/);
  });

  test('con el permiso marcado viaja con su versión; y si no hay código, no viaja nada', async () => {
    const P = await registro(ENLACE, null, Q => Q.ev("$('autInvito').checked = true;"));
    assert.deepEqual(aRpc(P, 'usar_codigo_de_invitar')[0].cuerpo, { p_codigo: COD, p_autoriza: true, p_version: I.VERSION_PERMISO });
    const Q = await registro(null, null, R => R.ev("$('autInvito').checked = true;"));
    assert.equal(Q.ev('VISTA'), 'listo');
    assert.equal(aRpc(Q, 'usar_codigo_de_invitar').length, 0, 'mandó un código que nadie puso');
    assert.equal(Q.almacen[I.LLAVE_COLA], undefined);
  });

  test('si el primero ya era otro, la pantalla dice el que quedó, no el que se escribió', async () => {
    const P = await registro(ENLACE, { usar: { ok: true, codigo: 'NIDIA-2H6B', ya_tenia_otro: true, nueva: false },
      mia: { ok: true, invitacion: { codigo: 'NIDIA-2H6B', autoriza: false } } }, Q => Q.ev("$('autInvitoNombre').checked = true;"));
    assert.match(P.elems.miInvito.innerHTML, /Vienes de parte de Nidia/);
    assert.equal(/Laura/.test(P.elems.miInvito.innerHTML), false);
    /* 27-nov-2026 — la casilla del nombre era para Laura: a Nidia no se le manda. */
    assert.equal(aRpc(P, 'dejar_ver_mi_nombre').length, 0, 'el permiso de que Laura viera su nombre le quedó a Nidia');
    assert.equal(P.almacen[I.LLAVE_COLA], undefined);
  });

  /* 27-nov-2026 — el anfitrión: la casilla del nombre, en su propia llamada. */
  test('con las dos casillas: el código con su permiso, y DESPUÉS el nombre, cada uno con su versión', async () => {
    const P = await registro(ENLACE, null, Q => Q.ev("$('autInvitoNombre').checked = true; $('autInvito').checked = true;"));
    assert.equal(P.ev('VISTA'), 'listo', B.texto(B.caja(P)));
    assert.deepEqual(aRpc(P, 'usar_codigo_de_invitar')[0].cuerpo, { p_codigo: COD, p_autoriza: true, p_version: I.VERSION_PERMISO });
    const ver = aRpc(P, 'dejar_ver_mi_nombre');
    assert.equal(ver.length, 1);
    assert.deepEqual(ver[0].cuerpo, { p_codigo: COD, p_version: I.VERSION_PERMISO });
    assert.match(ver[0].auth, /^Bearer tok-573001112233/, 'salió sin la sesión de la cuenta');
    const orden = llamadas(P).map(x => x.url);
    assert.ok(orden.findIndex(u => /dejar_ver_mi_nombre/.test(u)) > orden.findIndex(u => /usar_codigo/.test(u)), 'el nombre salió antes que el código');
    assert.equal(P.almacen[I.LLAVE_COLA], undefined);
    assert.match(P.elems.miInvito.innerHTML, /Vienes de parte de Laura/);
  });

  test('solo la del nombre: el código va sin el permiso del pago', async () => {
    const P = await registro(ENLACE, null, Q => Q.ev("$('autInvitoNombre').checked = true;"));
    assert.deepEqual(aRpc(P, 'usar_codigo_de_invitar')[0].cuerpo, { p_codigo: COD, p_autoriza: false, p_version: null });
    assert.equal(aRpc(P, 'dejar_ver_mi_nombre').length, 1);
  });

  test('con la base todavía sin la casilla del nombre (404), la cuenta y el código quedan, y el nombre se reintenta al entrar', async () => {
    const P = await registro(ENLACE, { ver: 404 }, Q => Q.ev("$('autInvitoNombre').checked = true;"));
    assert.equal(P.ev('VISTA'), 'listo');
    assert.match(P.elems.miInvito.innerHTML, /Vienes de parte de Laura/, 'el código sí quedó: la pantalla tiene que decirlo');
    assert.equal(/Lo volvemos a intentar/.test(P.elems.miInvito.innerHTML), false, 'dijo que el código no quedó');
    assert.deepEqual(JSON.parse(P.almacen[I.LLAVE_COLA]), { celular: B.CEL_MARIA, codigo: COD, autoriza: false, verNombre: true, usado: true });
    pon(P, '__ver', { ok: true, ver_nombre: true });
    P.ev('pintarCuenta()');
    await asentar(30);
    assert.equal(aRpc(P, 'usar_codigo_de_invitar').length, 1, 'volvió a mandar el código');
    assert.equal(aRpc(P, 'dejar_ver_mi_nombre').length, 2);
    assert.equal(P.almacen[I.LLAVE_COLA], undefined);
  });

  test('sin señal para el código, la cuenta se abre igual; queda en la cola y sale al entrar', async () => {
    const P = await registro(ENLACE, { usar: 'corte' });
    assert.equal(P.ev('VISTA'), 'listo', 'abrir la cuenta no puede depender del código');
    assert.deepEqual(JSON.parse(P.almacen[I.LLAVE_COLA]), { celular: B.CEL_MARIA, codigo: COD, autoriza: false, verNombre: false });
    assert.match(P.elems.miInvito.innerHTML, /Lo volvemos a intentar cuando entres/);
    assert.equal(/50\.000/.test(P.elems.miInvito.innerHTML), false, 'prometió la cifra sin que el código quedara');
    pon(P, '__usar', { ok: true, codigo: COD });
    P.ev('pintarCuenta()');
    await asentar(30);
    assert.equal(P.almacen[I.LLAVE_COLA], undefined);
    assert.equal(aRpc(P, 'usar_codigo_de_invitar').length, 2);
    assert.match(P.elems.miInvito.innerHTML, /Vienes de parte de Laura/);
  });

  test('sin la migración (404) pasa lo mismo: nada se rompe y nada se promete', async () => {
    const P = await registro(ENLACE, { vale: 404, usar: 404, mia: 404 });
    assert.equal(P.ev('VISTA'), 'listo');
    assert.equal(/50\.000|Laura/.test(P.elems.miInvito.innerHTML), false);
  });

  test('si era su propio código o ya no servía, se dice con su palabra y se suelta', async () => {
    const P = await registro(ENLACE, { usar: { ok: false, motivo: 'propio' } });
    assert.match(P.elems.miInvito.innerHTML, /Ese es tu propio código/);
    assert.equal(P.almacen[I.LLAVE_COLA], undefined);
    const Q = await registro(ENLACE, { usar: { ok: false, motivo: 'codigo' } });
    assert.match(Q.elems.miInvito.innerHTML, /no existe o ya no sirve/);
  });

  test('un teléfono que no deja guardar manda el código igual', async () => {
    const P = abrirConEnlace(); nubeCon(P);
    hastaElCelular(P);
    P.ev("$('rInvito').value = '" + COD + "';");
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    hastaElPermiso(P);
    await asentar(12);
    P.ev("localStorage.setItem = function (k) { if (k === '" + I.LLAVE_COLA + "') throw new Error('lleno'); };");
    B.tocar(P, 'Abrir mi cuenta');
    await asentar(40);
    assert.equal(P.ev('VISTA'), 'listo');
    assert.equal(aRpc(P, 'usar_codigo_de_invitar').length, 1);
  });

  test('quien ya tenía cuenta y termina su registro con su contraseña: el código también llega', async () => {
    const P = abrirConEnlace(); nubeCon(P);
    B.cuentaDe(P, B.CORREO_MARIA, B.CLAVE_MARIA, { telefono: B.CEL_MARIA });
    hastaElCelular(P);
    P.ev("$('rInvito').value = '" + COD + "';");
    B.toque(P, B.CEL_MARIA, B.CLAVE_MARIA);
    hastaElPermiso(P);
    await asentar(12);
    B.tocar(P, 'Abrir mi cuenta');
    await asentar(40);
    assert.equal(P.ev('VISTA'), 'listo', B.texto(B.caja(P)));
    assert.equal(aRpc(P, 'usar_codigo_de_invitar').length, 1);
    /* Con otra contraseña: «Entrar y terminar mi registro». */
    const Q = abrirConEnlace(); nubeCon(Q);
    B.cuentaDe(Q, B.CORREO_MARIA, 'La.De.Antes1', { telefono: B.CEL_MARIA });
    hastaElCelular(Q);
    Q.ev("$('rInvito').value = '" + COD + "';");
    B.toque(Q, B.CEL_MARIA, B.CLAVE_MARIA);
    hastaElPermiso(Q);
    await asentar(12);
    Q.ev("$('autInvito').checked = true;");
    B.tocar(Q, 'Abrir mi cuenta');
    await asentar(40);
    assert.equal(aRpc(Q, 'usar_codigo_de_invitar').length, 0);
    Q.ev("$('rClaveCuenta').value = 'La.De.Antes1'; entrarConOtraClaveDelRegistro();");
    await asentar(40);
    assert.equal(Q.ev('VISTA'), 'listo', B.texto(B.caja(Q)));
    assert.deepEqual(aRpc(Q, 'usar_codigo_de_invitar')[0].cuerpo, { p_codigo: COD, p_autoriza: true, p_version: I.VERSION_PERMISO });
  });
});

describe('dentro de la cuenta', () => {
  const entrar = async (o) => {
    const P = abrirPlay({}); nubeCon(P, o);
    P.ev('window.__resp = window.__resp || [];');
    P.ev('SESION = { access_token: "t-maria", user: { email: "' + B.CORREO_MARIA + '" } }; pintarCuenta();');
    await asentar(30);
    return P;
  };

  test('mientras no tiene ficha ve de parte de quién vino y su cupo para empezar', async () => {
    const P = await entrar();
    assert.equal(P.ev('FICHA_ESTADO'), 'nueva');
    assert.match(P.ev('laminaCredito()'), /<div id="miInvito"><div class="card laca inv-viene">[\s\S]*Vienes de parte de Laura/);
    const ll = aRpc(P, 'mi_invitacion');
    assert.equal(ll.length, 1); assert.equal(ll[0].auth, 'Bearer t-maria');
    assert.ok(JSON.parse(P.ev('JSON.stringify(LECTURAS_QUE_NO_FRENAN)')).indexOf('mi_invitacion') >= 0, 'leer el código frena la recarga');
  });

  test('con ficha, o con el registro descartado, no se le sigue mostrando un cupo para empezar', async () => {
    const P = await entrar();
    P.ev("FICHA_ESTADO = 'vinculada';");
    assert.equal(P.ev('htmlMiInvito()'), '');
    P.ev("FICHA_ESTADO = 'nueva'; MI_REGISTRO = 'descartado';");
    assert.equal(P.ev('htmlMiInvito()'), '', 'se le muestra un cupo a quien ya se le dijo que no');
    P.ev("MI_REGISTRO = 'nuevo';");
    assert.match(P.ev('htmlMiInvito()'), /Vienes de parte de Laura/);
  });

  test('sin código, sin la migración o sin señal no sale nada', async () => {
    for (const m of [{ ok: true, invitacion: null }, { ok: false }, 404, 'corte']) {
      const P = await entrar({ mia: m });
      assert.equal(P.ev('htmlMiInvito()'), '', JSON.stringify(m));
    }
  });
});

describe('lo que no se dice en ninguna parte', () => {
  test('el bloque no habla de plata, regalo, bono ni ganancia, ni condiciona nada a las fotos', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'play', 'index.html'), 'utf8');
    const trozo = src.slice(src.indexOf(' * LLEGAR CON CÓDIGO'), src.indexOf('/* Con lo que la persona movió antes'));
    const sinNotas = trozo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    [/regal/i, /\bbono/i, /gana(r|s|ncia)/i, /\bplata\b/i, /ahorr/i, /riqueza/i, /socio/i, /sorteo|rifa/i].forEach(r =>
      assert.equal(r.test(sinNotas), false, 'dice ' + r));
    assert.equal(/autSensible|hayContenidoEnFotos|FOTOS\b/.test(sinNotas), false, 'el código mira las fotos');
  });

  test('el archivo va sin versión en la dirección y fuera del guardián', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'play', 'index.html'), 'utf8');
    assert.match(src, /<script src="\.\.\/app\/invitar\.js"><\/script>/);
  });
});
