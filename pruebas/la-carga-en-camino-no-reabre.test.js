'use strict';
/* ============================================================================
 * UNA CARGA EN CAMINO NO REABRE LA CUENTA DESPUÉS DE «SALIR» — 2-dic-2026
 *
 *   node --test pruebas/la-carga-en-camino-no-reabre.test.js
 *
 * La cuarta vuelta de la revisión de la v174 lo dejó anotado (ya pasaba antes
 * de la v174, así que no frenó la publicación): en app/socio.html, lo que
 * contestaba la nube DESPUÉS de «Salir» deshacía la salida.
 *
 *   · Toda renovación del token se guardaba con guardarSesionSocio, que pone
 *     SESION y la escribe en el teléfono aunque SESION ya fuera null. Un
 *     teléfono compartido con la sesión de Adriana: alguien abre el enlace de
 *     Bruno mientras la app todavía carga la cuenta de Adriana, toca «Entrar con
 *     mi celular» (que es salir()), y cuando la renovación contesta, la cuenta
 *     de Adriana vuelve a quedar guardada y se abre encima de la puerta, con el
 *     chat: lo que Bruno escriba le llega a Joan a nombre de Adriana.
 *   · Con el token todavía vigente, la respuesta tardía reventaba en
 *     SESION.celular y la puerta cambiaba por «No pude conectarme. Revisa que
 *     tengas internet». Falso.
 *   · El latido del chat renueva el token cada vez que está por vencer: tocar
 *     «Salir» justo ahí dejaba la sesión guardada otra vez. Y si después
 *     entraba OTRA persona, la renovación tardía de la anterior le cambiaba la
 *     sesión por la de la anterior.
 *
 * Lo que estas pruebas cuidan: después de «Salir», lo que conteste tarde no
 * guarda la sesión, no pinta nada encima de la puerta y no toca la cuenta de
 * quien haya entrado después. La renovación que llega tarde se cierra también
 * en la nube (con el token viejo vencido, el aviso de salida de salir() no
 * cerraba nada). Y sin «Salir» de por medio, la renovación se guarda como
 * siempre: si no, la próxima vez la app usaría un token de renovar ya gastado.
 * ==========================================================================*/
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirSocio, RAIZ } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');

const AHORA = Date.parse('2026-12-02T15:00:00Z');
const PAQUETE = { garantia: { total: 145000, acumulada: 145000 }, creditos: [], respaldados: [],
  socio: { codigo: 'CL-0007' }, perfil: { datos: {} }, referidos: { total: 0, pagaron: 0, lista: [] } };
const ADRIANA = { cel: '3001112222', nombre: 'Adriana Dueña', clave: 'clave-de-adriana' };
const BRUNO = { cel: '3002223333', nombre: 'Bruno Dueño', clave: 'clave-de-bruno' };

/* El enlace congelado de Bruno (#d=): una foto sin sesión. */
const ENLACE_DE_BRUNO = '#d=' + Buffer.from(JSON.stringify({ n: 'Bruno Enlace', f: '2026-12-01T10:00:00Z', d: PAQUETE }))
  .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/* La sesión de Adriana guardada en el teléfono. Vencida es lo normal al abrir
   la app después de una hora. */
const guardada = vencida => JSON.stringify({ access_token: 'acceso-A', refresh_token: 'renovar-A',
  expira_en: vencida ? AHORA - 1000 : AHORA + 3600000, celular: ADRIANA.cel });

/* Una nube que retiene lo que la prueba diga ('renovar', 'mi_cuenta') hasta
   que la prueba suelte: así se pone la respuesta DESPUÉS de «Salir». */
function nube(o) {
  const retenidos = [];
  const retener = clase => ((o.retener || []).indexOf(clase) >= 0 ? new Promise(r => retenidos.push(r)) : Promise.resolve());
  const red = (url, cuerpo, opciones) => {
    const token = String((opciones && opciones.headers && opciones.headers.Authorization) || '').replace(/^Bearer /, '');
    if (/\/auth\/v1\/token\?grant_type=refresh_token$/.test(url)) {
      return retener('renovar').then(() => (o.renovarFalla
        ? { status: 400, cuerpo: { error: 'invalid_grant', error_description: 'Invalid Refresh Token: Already Used' } }
        : { status: 200, cuerpo: { access_token: 'acceso-A2', refresh_token: 'renovar-A2',
            expires_in: 3600, user: { email: '57' + ADRIANA.cel + '@tugarantia.net' } } }));
    }
    if (/\/auth\/v1\/token\?grant_type=password$/.test(url)) {
      /* Adriana vuelve a entrar ella misma: una sesión NUEVA del mismo celular. */
      if (cuerpo && cuerpo.password === ADRIANA.clave && cuerpo.email === '57' + ADRIANA.cel + '@tugarantia.net') {
        return { status: 200, cuerpo: { access_token: 'acceso-A3', refresh_token: 'renovar-A3', expires_in: 3600,
          user: { email: '57' + ADRIANA.cel + '@tugarantia.net' } } };
      }
      return cuerpo && cuerpo.password === BRUNO.clave && cuerpo.email === '57' + BRUNO.cel + '@tugarantia.net'
        ? { status: 200, cuerpo: { access_token: 'acceso-B', refresh_token: 'renovar-B', expires_in: 3600,
            user: { email: '57' + BRUNO.cel + '@tugarantia.net' } } }
        : { status: 400, cuerpo: { error: 'invalid_grant', error_description: 'Invalid login credentials' } };
    }
    if (/\/rest\/v1\/rpc\/mi_cuenta$/.test(url)) {
      const quien = token === 'acceso-B' ? BRUNO : ADRIANA;
      return (quien === ADRIANA ? retener('mi_cuenta') : Promise.resolve())
        .then(() => ({ status: 200, cuerpo: quien === ADRIANA && o.adrianaSinJuntar ? { ok: true, vinculada: false }
          : { ok: true, vinculada: true, nombre: quien.nombre, datos: PAQUETE } }));
    }
    /* mi_registro en 404: una base sin esa función ('apagado'), que se pinta
       sin esperar a nada más (pintarSinJuntar directo). */
    if (/\/rest\/v1\/rpc\/mi_registro$/.test(url)) {
      return (token !== 'acceso-B' ? retener('mi_registro') : Promise.resolve()).then(() => ({ status: 404, cuerpo: { message: 'no existe' } }));
    }
    if (/\/rest\/v1\/rpc\/chat_escribir_sesion$/.test(url)) return { status: 200, cuerpo: { ok: true, id: 1 } };
    if (/\/rest\/v1\/rpc\/chat_sin_leer_sesion$/.test(url)) return { status: 200, cuerpo: { ok: true, servicio: 0, cobranza: 0, creditos: 0 } };
    if (/\/rest\/v1\/rpc\/chat_leer_sesion$/.test(url)) return { status: 200, cuerpo: { ok: true, canal: cuerpo && cuerpo.p_canal, mensajes: [] } };
    /* El aviso de salida con un token vencido: la nube no cierra nada. */
    if (/\/auth\/v1\/logout/.test(url)) return { status: token === 'acceso-A' && o.vencida ? 401 : 204, cuerpo: '' };
    return { status: 404, cuerpo: { message: 'no existe' } };
  };
  return { red, soltar: () => retenidos.splice(0).forEach(r => r()), cuantosRetenidos: () => retenidos.length };
}

/* Lo que tiene que quedar después de salir, conteste lo que conteste la nube. */
function afuera(A, cuando) {
  assert.equal(A.ev('SESION'), null, cuando + ': la sesión volvió a la memoria');
  assert.equal(A.local.getItem('socio_cuenta'), null, cuando + ': la sesión volvió a quedar guardada en el teléfono');
  assert.ok(A.visible('pEntrar'), cuando + ': ya no está en la puerta');
  assert.ok(!A.visible('pCuenta'), cuando + ': se abrió una cuenta encima de la puerta');
  assert.equal(A.ev('chatDisponible()'), false, cuando + ': el chat quedó abierto a nombre de otra persona');
}
const cerroEnLaNube = (A, token) => A.llamadas.some(l => /\/auth\/v1\/logout/.test(l.url) && l.cab.Authorization === 'Bearer ' + token);

/* El enlace de Bruno entra en la MISMA pestaña mientras la cuenta de Adriana
   se pide (la app ya estaba abierta y recibe el enlace), Bruno va al chat y
   toca «Entrar con mi celular». */
async function bruno_abre_su_enlace_y_toca_entrar(A) {
  A.loc.hash = ENLACE_DE_BRUNO; A.disparar('hashchange'); await asentar(16);
  A.ev('irA("chat")');
  assert.match(A.ev('$("cuerpo").innerHTML'), /onclick="entrarSinElEnlace\(\)"/, 'la foto del enlace no ofrece entrar');
  A.ev('entrarSinElEnlace()'); await asentar(16);
}

/* Bruno entra con su celular y su contraseña en la puerta que quedó. */
async function entra_bruno(A) {
  A.elem('inCel').value = BRUNO.cel; A.elem('inClave').value = BRUNO.clave;
  A.ev('entrar()'); await asentar(16);
  assert.equal(A.elem('uNombre').textContent, BRUNO.nombre, 'Bruno no entró');
  assert.ok(A.visible('pCuenta'), 'la cuenta de Bruno no abrió');
}

/* Lo que tiene que quedar con Bruno adentro, conteste lo que conteste la nube
   de lo que pidió Adriana. */
function bruno_sigue_adentro(A, cuando) {
  assert.equal(A.ev('SESION && SESION.celular'), BRUNO.cel, cuando + ': la sesión de Bruno se cambió o se cerró');
  assert.equal(JSON.parse(A.local.getItem('socio_cuenta') || '{}').access_token, 'acceso-B',
    cuando + ': en el teléfono no quedó guardada la sesión de Bruno');
  assert.ok(A.visible('pCuenta'), cuando + ': ya no se ve la cuenta de Bruno');
  assert.equal(A.elem('uNombre').textContent, BRUNO.nombre, cuando + ': se pintó otra cuenta encima de la de Bruno');
  assert.equal(A.ev('SESION.paquete && SESION.paquete.nombre'), BRUNO.nombre, cuando + ': la sesión de Bruno guardó el paquete de otra persona');
  assert.equal(A.ev('PANTALLA'), 'inicio', cuando + ': la pantalla cambió');
  assert.ok(!cerroEnLaNube(A, 'acceso-B'), cuando + ': se cerró en la nube la sesión de Bruno');
}

/* La cuenta de Adriana abierta, y el token que se vence con la app abierta:
   el latido del chat renueva antes de preguntar cuántos hay sin leer. */
async function adriana_adentro_y_el_chat_renovando(N) {
  const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(false) } });
  await asentar(16);
  assert.ok(A.visible('pCuenta'), 'la cuenta de Adriana no abrió');
  assert.equal(A.ev('chatDisponible()'), true, 'la cuenta de Adriana no tiene chat');
  A.ev('SESION.expira_en = 0');
  A.ev('contarSinLeerChat()');
  await asentar(8);
  assert.ok(A.llamadas.some(l => /grant_type=refresh_token$/.test(l.url)), 'el latido del chat no renovó el token');
  return A;
}

/* ======================================================================== */
describe('«Entrar con mi celular» desde el enlace, con la cuenta guardada cargando', () => {

  test('token vencido: la renovación que contesta después no vuelve a guardar ni a abrir la cuenta', async () => {
    const N = nube({ retener: ['renovar'], vencida: true });
    const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(true) } });
    await asentar(16);
    assert.equal(N.cuantosRetenidos(), 1, 'la renovación no quedó en camino');
    await bruno_abre_su_enlace_y_toca_entrar(A);
    afuera(A, 'recién tocó «Entrar con mi celular»');
    N.soltar(); await asentar(24);
    afuera(A, 'cuando contestó la renovación');
    assert.notEqual(A.elem('uNombre').textContent, ADRIANA.nombre, 'pintó el nombre de Adriana');
    assert.ok(cerroEnLaNube(A, 'acceso-A2'),
      'la sesión que renovó tarde quedó abierta en la nube: el aviso de salida fue con el token vencido');
  });

  test('token vigente: lo que contesta mi_cuenta después no dice «No pude conectarme»', async () => {
    const N = nube({ retener: ['mi_cuenta'] });
    const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(false) } });
    await asentar(16);
    assert.equal(N.cuantosRetenidos(), 1, 'mi_cuenta no quedó en camino');
    await bruno_abre_su_enlace_y_toca_entrar(A);
    afuera(A, 'recién tocó «Entrar con mi celular»');
    N.soltar(); await asentar(24);
    afuera(A, 'cuando contestó mi_cuenta');
    assert.equal(A.ev('PANTALLA'), 'entrar');
    assert.doesNotMatch(A.elem('entrarCuerpo').innerHTML, /No pude conectarme|Revisa que tengas internet/,
      'la puerta cambió por «sin internet», con internet');
    assert.match(A.elem('entrarCuerpo').innerHTML, /id="inCel"/, 'la puerta ya no pide el celular');
  });
});

/* ======================================================================== */
describe('«Salir» con la renovación del chat en camino', () => {

  test('nadie entra después: la sesión no vuelve y la renovada se cierra en la nube', async () => {
    const N = nube({ retener: ['renovar'] });
    const A = await adriana_adentro_y_el_chat_renovando(N);
    A.ev('salir()'); await asentar(8);
    afuera(A, 'recién tocó «Salir»');
    N.soltar(); await asentar(24);
    afuera(A, 'cuando contestó la renovación');
    assert.ok(cerroEnLaNube(A, 'acceso-A2'), 'la sesión que renovó tarde quedó abierta en la nube');
  });

  test('entra otra persona: la renovación tardía de la anterior no le cambia la cuenta', async () => {
    const N = nube({ retener: ['renovar'] });
    const A = await adriana_adentro_y_el_chat_renovando(N);
    A.ev('salir()'); await asentar(8);
    await entra_bruno(A);
    const antes = A.llamadas.length;
    N.soltar(); await asentar(24);
    bruno_sigue_adentro(A, 'cuando contestó la renovación de Adriana');
    const conLaDeAdriana = A.llamadas.slice(antes).filter(l => l.cab.Authorization === 'Bearer acceso-A2' && !/\/auth\/v1\/logout/.test(l.url));
    assert.deepEqual(conLaDeAdriana.map(l => l.url), [], 'se le preguntó algo a la nube con la sesión de Adriana después de que entró Bruno');
    assert.ok(cerroEnLaNube(A, 'acceso-A2'), 'la sesión de Adriana que renovó tarde quedó abierta en la nube');
  });

  test('sin «Salir» de por medio, la renovación se guarda como siempre y no se cierra nada', async () => {
    const N = nube({ retener: [] });
    const A = await adriana_adentro_y_el_chat_renovando(N);
    await asentar(16);
    assert.equal(A.ev('SESION.access_token'), 'acceso-A2');
    assert.equal(JSON.parse(A.local.getItem('socio_cuenta') || '{}').refresh_token, 'renovar-A2',
      'la renovación no quedó guardada: la próxima vez la app usaría un token de renovar ya gastado');
    assert.ok(!A.llamadas.some(l => /\/auth\/v1\/logout/.test(l.url)), 'cerró en la nube una sesión que nadie dejó');
    assert.ok(A.visible('pCuenta'));
  });
});

/* ======================================================================== */
describe('lo que pidió Adriana y contesta con Bruno ya adentro', () => {

  test('la carga de su cuenta no abre la de Adriana encima de la de Bruno', async () => {
    const N = nube({ retener: ['mi_cuenta'] });
    const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(false) } });
    await asentar(16);
    await bruno_abre_su_enlace_y_toca_entrar(A);
    await entra_bruno(A);
    N.soltar(); await asentar(24);
    bruno_sigue_adentro(A, 'cuando contestó mi_cuenta de Adriana');
  });

  test('su sesión vencida que ya no se pudo renovar no saca a Bruno, ni se sigue con la de Bruno', async () => {
    const N = nube({ retener: ['renovar'], vencida: true, renovarFalla: true });
    const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(true) } });
    await asentar(16);
    await bruno_abre_su_enlace_y_toca_entrar(A);
    await entra_bruno(A);
    N.soltar(); await asentar(24);
    bruno_sigue_adentro(A, 'cuando la nube dijo que la de Adriana ya no sirve');
    assert.doesNotMatch(A.elem('entrarCuerpo').innerHTML, /venció|vuelve a entrar/i, 'le dijo a Bruno que su sesión venció');
    const deBruno = A.llamadas.filter(l => /rpc\/mi_cuenta$/.test(l.url) && l.cab.Authorization === 'Bearer acceso-B');
    assert.equal(deBruno.length, 1, 'lo que pidió Adriana siguió con la sesión de Bruno (la encontró guardada)');
  });

  test('su registro sin juntar no se pinta encima de la cuenta de Bruno', async () => {
    const N = nube({ retener: ['mi_registro'], adrianaSinJuntar: true });
    const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(false) } });
    await asentar(16);
    assert.equal(N.cuantosRetenidos(), 1, 'mi_registro no quedó en camino');
    await bruno_abre_su_enlace_y_toca_entrar(A);
    await entra_bruno(A);
    N.soltar(); await asentar(24);
    bruno_sigue_adentro(A, 'cuando contestó mi_registro de Adriana');
  });

  test('Adriana sale y vuelve a entrar ella misma: lo viejo que falla no le cierra la sesión nueva', async () => {
    const N = nube({ retener: ['renovar'], vencida: true, renovarFalla: true });
    const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(true) } });
    await asentar(16);
    await bruno_abre_su_enlace_y_toca_entrar(A);
    A.elem('inCel').value = ADRIANA.cel; A.elem('inClave').value = ADRIANA.clave;
    A.ev('entrar()'); await asentar(16);
    assert.equal(A.elem('uNombre').textContent, ADRIANA.nombre, 'Adriana no volvió a entrar');
    N.soltar(); await asentar(24);
    assert.ok(!cerroEnLaNube(A, 'acceso-A3'), 'se cerró en la nube la sesión NUEVA de Adriana');
    assert.equal(A.ev('SESION && SESION.access_token'), 'acceso-A3', 'la sesión nueva de Adriana se cambió o se cerró');
    assert.equal(JSON.parse(A.local.getItem('socio_cuenta') || '{}').refresh_token, 'renovar-A3');
    assert.ok(A.visible('pCuenta'), 'ya no se ve su cuenta');
  });

  test('el mensaje que Adriana mandaba no sale con la sesión de Bruno', async () => {
    const N = nube({ retener: ['renovar'] });
    const A = abrirSocio({ ahora: AHORA, red: N.red, local: { socio_cuenta: guardada(false) } });
    await asentar(16);
    A.ev('irA("chat")');
    A.elem('chTexto').value = 'Ya pagué la cuota, soy Adriana';
    A.ev('SESION.expira_en = 0');
    A.ev('chatEnviar()'); await asentar(8);
    assert.ok(A.llamadas.some(l => /grant_type=refresh_token$/.test(l.url)), 'mandar no renovó el token');
    A.ev('salir()'); await asentar(8);
    await entra_bruno(A);
    N.soltar(); await asentar(24);
    const escritos = A.llamadas.filter(l => /rpc\/chat_escribir_sesion$/.test(l.url));
    assert.deepEqual(escritos.map(l => l.cab.Authorization), [], 'el mensaje de Adriana salió con una sesión después de que ella salió');
    bruno_sigue_adentro(A, 'cuando contestó la renovación del mensaje');
  });
});

/* ======================================================================== */
describe('app/sesion-socio.js · lo guardado de otra persona no se adopta', () => {
  const SS = require('../app/sesion-socio.js');
  /* Una nube que contesta en orden lo que le den, y después «sin juntar». */
  function red(respuestas) {
    const vistas = [];
    return { vistas, fetch: (url, op) => {
      vistas.push({ url: String(url), op });
      const r = respuestas.shift() || { status: 200, cuerpo: { ok: true, vinculada: false } };
      return Promise.resolve({ ok: r.status >= 200 && r.status < 300, status: r.status,
        text: () => Promise.resolve(JSON.stringify(r.cuerpo == null ? null : r.cuerpo)) });
    } };
  }
  const cfgCon = (R, releer) => ({ url: 'https://prueba.supabase.co', anon: 'sb_publishable_prueba', fetch: R.fetch, ahora: () => AHORA, releer });
  const LA_DE_ADRIANA = { access_token: 'acceso-A', refresh_token: 'renovar-A', expira_en: AHORA - 1000, celular: ADRIANA.cel };
  const LA_DE_BRUNO = { access_token: 'acceso-B', refresh_token: 'renovar-B', expira_en: AHORA + 3600000, celular: BRUNO.cel };

  test('la renovación falló y lo guardado es de OTRO celular: la sesión se da por cerrada y no se pregunta nada con la otra', async () => {
    const R = red([{ status: 400, cuerpo: { error: 'invalid_grant' } }]);
    const guardadas = [];
    await assert.rejects(() => SS.miCuenta(cfgCon(R, () => LA_DE_BRUNO), LA_DE_ADRIANA, n => guardadas.push(n)), e => e.causa === 'sesion');
    assert.equal(R.vistas.length, 1, 'siguió con la sesión de Bruno');
    assert.deepEqual(guardadas, [], 'se quedó con la sesión de Bruno');
  });

  test('sin celular en alguna de las dos no hay con qué comparar: tampoco se adopta', async () => {
    for (const [actual, otra] of [[Object.assign({}, LA_DE_ADRIANA, { celular: '' }), LA_DE_BRUNO],
                                  [LA_DE_ADRIANA, Object.assign({}, LA_DE_BRUNO, { celular: undefined })]]) {
      const R = red([{ status: 400, cuerpo: { error: 'invalid_grant' } }]);
      await assert.rejects(() => SS.miCuenta(cfgCon(R, () => otra), actual, () => {}), e => e.causa === 'sesion');
      assert.equal(R.vistas.length, 1);
    }
  });

  test('la misma persona renovada en otra pestaña sí se adopta, como desde el 24-nov', async () => {
    const otraPestana = Object.assign({}, LA_DE_BRUNO, { access_token: 'acceso-A-otra', refresh_token: 'renovar-A-otra', celular: ADRIANA.cel });
    const R = red([{ status: 400, cuerpo: { error: 'invalid_grant' } }]);
    const guardadas = [];
    const r = await SS.miCuenta(cfgCon(R, () => otraPestana), LA_DE_ADRIANA, n => guardadas.push(n));
    assert.equal(r.estado, 'sin_juntar');
    assert.equal(R.vistas[1].op.headers.Authorization, 'Bearer acceso-A-otra');
    assert.deepEqual(guardadas, [otraPestana]);
  });
});

/* ======================================================================== */
describe('ninguna llamada nueva guarda la renovación sin mirar si sigue la misma sesión', () => {

  test('ni SS.conSesion, ni miCuenta, ni miRegistro, ni cambiarClave reciben guardarSesionSocio a secas', () => {
    const codigo = fs.readFileSync(path.join(RAIZ, 'app', 'socio.html'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ');
    assert.doesNotMatch(codigo, /,\s*guardarSesionSocio\s*\)/,
      'una llamada a la nube guarda la renovación aunque la persona ya haya salido: pásale guardarSiSigue()');
    assert.doesNotMatch(codigo, /\.then\(\s*function\s*\(\s*n\s*\)\s*\{\s*guardarSesionSocio\(n\)/,
      'cfgChat guarda la renovación aunque la persona ya haya salido');
  });
});
