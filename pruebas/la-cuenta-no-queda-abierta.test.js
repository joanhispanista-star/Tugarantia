/* ===========================================================================
 * EN UN TELÉFONO PRESTADO LA CUENTA NO SE QUEDA ABIERTA — 23-dic-2026
 *
 *   node --test pruebas/la-cuenta-no-queda-abierta.test.js
 *
 * «Dejar mi cuenta abierta en este teléfono» nació en play/ el 26-nov. La app del socio y
 * PlataChat no la miraban: quien la desmarcaba y entraba por ellas dejaba la cuenta abierta.
 * Aquí se vigila que las tres le hagan caso a la misma respuesta; que «Salir» no deje nada en
 * ninguno de los dos sitios donde vive una sesión; y que ninguna de las tres se pueda apuntar
 * a una nube que no sea la de Tu Garantía.
 *
 * Con cuentas inventadas y una nube de mentira.
 * ========================================================================= */
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirSocio } = require('./banco-socio.js');
const { abrirPlataChat, asentar: asentarPC } = require('./banco-platachat.js');
const { asentar } = require('./esperar.js');
const B = require('./banco-registro.js');
const SS = require('../app/sesion-socio.js');
const CA = require('../app/cuenta-abierta.js');

const LEER = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const PREF = 'play_dejar_abierta';
const CEL = '3000000301', CORREO = '57' + CEL + '@tugarantia.net';
const cajon = d => ({ d, getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; } });
const SESION = () => ({ access_token: 'tok-1', refresh_token: 'ref-1', expira_en: Date.now() + 3600e3, celular: CEL });

describe('1 · la regla (app/sesion-socio.js), igual que la de play/', () => {
  test('la misma llave y la misma respuesta en los tres archivos', () => {
    assert.equal(SS.LLAVE_PREFERENCIA, CA.LLAVE_PREFERENCIA);
    assert.match(LEER('platachat/sesion.js'), new RegExp("LLAVE_PREFERENCIA = '" + CA.LLAVE_PREFERENCIA + "'"));
    for (const v of [undefined, '0', '1', '']) {
      const c = cajon(v === undefined ? {} : { [PREF]: v });
      assert.equal(SS.quiere(c), CA.quiere(c), 'no contestan lo mismo con ' + JSON.stringify(v));
    }
  });

  test('con «sí» va al teléfono; con «no», a la pestaña, y lo del teléfono se quita', () => {
    const fijo = cajon({}), pestana = cajon({});
    SS.guardarAqui(fijo, pestana, SESION());
    assert.ok(fijo.d.socio_cuenta); assert.equal(pestana.d.socio_cuenta, undefined);
    assert.equal(SS.leerDeAqui(fijo, pestana).celular, CEL);
    fijo.d[PREF] = '0';
    assert.equal(SS.leerDeAqui(fijo, pestana), null, 'abrió la que había quedado en el teléfono');
    assert.equal(fijo.d.socio_cuenta, undefined, 'la dejó ahí para el siguiente');
    SS.guardarAqui(fijo, pestana, SESION());
    assert.equal(fijo.d.socio_cuenta, undefined); assert.ok(pestana.d.socio_cuenta);
    assert.equal(SS.leerDeAqui(fijo, pestana).celular, CEL, 'recargar la misma pestaña le pediría la contraseña');
    SS.borrarDeAqui(fijo, pestana);
    assert.deepEqual([fijo.d.socio_cuenta, pestana.d.socio_cuenta], [undefined, undefined]);
  });

  test('decir que no se lleva lo que hubiera abierto; decir que sí vuelve a lo de siempre', () => {
    const fijo = cajon({ socio_cuenta: '{}', play_cuenta_abierta: '{}', play_celular_recordado: CEL, otra: 'x' });
    SS.decir(fijo, false);
    assert.deepEqual(fijo.d, { [PREF]: '0', otra: 'x' });
    SS.decir(fijo, true);
    assert.deepEqual(fijo.d, { otra: 'x' });
  });

  test('un teléfono que no deja leer ni escribir no frena la entrada', () => {
    const roto = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
    assert.equal(SS.quiere(roto), true);
    assert.doesNotThrow(() => { SS.decir(roto, false); SS.guardarAqui(roto, roto, SESION()); SS.leerDeAqui(null, null); SS.borrarDeAqui(roto, null); });
  });
});

/* La nube de mentira de la app del socio: entra con cualquier contraseña, y la cuenta está sin juntar. */
const nube = (url, o) => {
  const R = (c, e) => ({ status: e || 200, cuerpo: c });
  if (/grant_type=password/.test(url)) return R({ access_token: 'tok-1', refresh_token: 'ref-1', expires_in: 3600, user: { email: CORREO } });
  if (/grant_type=refresh_token/.test(url)) return R({ access_token: 'tok-2', refresh_token: 'ref-2', expires_in: 3600, user: { email: CORREO } });
  if (/rpc\/mi_cuenta/.test(url)) return R({ ok: true, vinculada: false });
  return R({ ok: true });
};

describe('2 · la app del socio', () => {
  const entrar = async A => {
    A.elem('inCel').value = CEL; A.elem('inClave').value = 'Una.Clave9';
    A.ev('entrar()'); await asentar();
  };

  test('la entrada trae la casilla, marcada; y desmarcada si en este teléfono ya se dijo que no', async () => {
    const A = abrirSocio({ red: nube }); await asentar();
    const h = A.elem('entrarCuerpo').innerHTML;
    assert.match(h, /id="inAbierta"[^>]* checked>/);
    assert.match(h, /Dejar mi cuenta abierta en este teléfono/);
    assert.match(h, /Desmárcala si este teléfono no es tuyo/);
    const B = abrirSocio({ red: nube, local: { [PREF]: '0' } }); await asentar();
    assert.doesNotMatch(B.elem('entrarCuerpo').innerHTML, /id="inAbierta"[^>]* checked>/);
  });

  test('marcada: queda en el teléfono, como siempre', async () => {
    const A = abrirSocio({ red: nube }); await asentar();
    await entrar(A);
    assert.ok(A.local.datos ? A.local.datos.socio_cuenta : A.ev("localStorage.getItem('socio_cuenta')"));
    assert.equal(A.ev("sessionStorage.getItem('socio_cuenta')"), null);
  });

  test('desmarcada: nada en el teléfono, y lo recuerda para las tres apps', async () => {
    const A = abrirSocio({ red: nube, local: { play_cuenta_abierta: JSON.stringify({ access_token: 'x', refresh_token: 'y' }), play_celular_recordado: '3000000999' } });
    await asentar();
    A.ev('ABIERTA_AQUI = false');
    assert.ok(A.ev("localStorage.getItem('play_cuenta_abierta')"), 'tocar la casilla, sin entrar, ya cerró una cuenta');
    await entrar(A);
    assert.equal(A.ev('!!SESION'), true, 'no entró');
    for (const k of ['socio_cuenta', 'play_cuenta_abierta', 'play_celular_recordado']) assert.equal(A.ev('localStorage.getItem(' + JSON.stringify(k) + ')'), null, k + ' quedó en el teléfono');
    assert.ok(A.ev("sessionStorage.getItem('socio_cuenta')"), 'recargar la pestaña le pediría la contraseña otra vez');
    assert.equal(A.ev("localStorage.getItem('" + PREF + "')"), '0');
    /* Renovar el token tampoco la devuelve al teléfono. */
    A.ev("guardarSesionSocio({access_token:'tok-9',refresh_token:'ref-9',expira_en:Date.now()+3600e3})");
    assert.equal(A.ev("localStorage.getItem('socio_cuenta')"), null);
    A.ev('salir()'); await asentar();
    assert.equal(A.ev("sessionStorage.getItem('socio_cuenta')"), null, '«Salir» la dejó en la pestaña');
  });

  test('si en play/ dijo que no, una cuenta que esta app tenía guardada de antes no se abre sola', async () => {
    const A = abrirSocio({ red: nube, local: { [PREF]: '0', socio_cuenta: JSON.stringify(SESION()) } });
    await asentar();
    assert.equal(A.ev('PANTALLA'), 'entrar');
    assert.equal(A.ev("localStorage.getItem('socio_cuenta')"), null);
  });

  test('un intento que falla no cambia nada de lo que hay en el teléfono', async () => {
    const A = abrirSocio({ red: u => (/grant_type=password/.test(u) ? { status: 400, cuerpo: { error: 'invalid_grant' } } : nube(u)), local: { play_celular_recordado: CEL } });
    await asentar();
    A.ev('ABIERTA_AQUI = false');
    await entrar(A);
    assert.equal(A.ev("localStorage.getItem('" + PREF + "')"), null);
    assert.equal(A.ev("localStorage.getItem('play_celular_recordado')"), CEL);
  });
});

describe('3 · PlataChat', () => {
  const abrir = (almacen, sesion) => abrirPlataChat({ almacen, sesion, resp: { mi_cuenta: () => ({ ok: true, vinculada: false }) } });
  const entrar = async P => {
    P.elems.inCelular = P.elems.inCelular || P.ctx.document.getElementById('inCelular'); P.elems.inClave = P.elems.inClave || P.ctx.document.getElementById('inClave');
    P.elems.inCelular.value = '3001112233'; P.elems.inClave.value = 'Maria.Secreta9';
    P.ev('entrar()'); await asentarPC();
  };

  test('la misma casilla; marcada queda en el teléfono y desmarcada en la pestaña', async () => {
    const a1 = {}, s1 = {}; const P = abrir(a1, s1); await asentarPC();
    assert.match(P.elems.entrarCuerpo.innerHTML, /id="inAbierta"[^>]* checked>/);
    await entrar(P);
    assert.ok(a1.platachat_sesion); assert.equal(s1.platachat_sesion, undefined);
    const a2 = { platachat_sesion: undefined }, s2 = {}; delete a2.platachat_sesion;
    const Q = abrir(a2, s2); await asentarPC();
    Q.ev('ABIERTA_AQUI = false');
    await entrar(Q);
    assert.equal(a2.platachat_sesion, undefined, 'la dejó abierta en el teléfono');
    assert.ok(s2.platachat_sesion);
    assert.equal(a2[PREF], '0');
    Q.ev('salir()'); await asentarPC();
    assert.equal(s2.platachat_sesion, undefined, '«Salir» la dejó en la pestaña');
  });

  test('con el «no» ya dicho, lo que había guardado no abre solo y se borra', async () => {
    const a = { [PREF]: '0', platachat_sesion: JSON.stringify({ access_token: 'tok-Maria-1', refresh_token: 'r', vence: Date.now() + 3600e3, celular: '3001112233' }) };
    const P = abrir(a, {}); await asentarPC();
    assert.equal(P.ev('PANTALLA'), 'entrar');
    assert.equal(a.platachat_sesion, undefined);
  });

  test('registrarse en PlataChat también lo pregunta: con «no», la cuenta pasa por la pestaña y nada queda en el teléfono', async () => {
    const registrarse = async deja => {
      const almacen = {}, sesion = {};
      const P = B.abrir({ search: '?marca=platachat', almacen, sesion });
      B.nube(P);
      B.mariaHastaElPermiso(P, false);
      assert.match(P.elems.cuerpo.innerHTML, /id="rDejar" checked/, 'el registro no lo pregunta');
      P.elems.rDejar.checked = deja;
      B.tocar(P, 'Abrir mi cuenta');
      await B.asentar(20);
      assert.equal(P.ev('location.href'), '../platachat/index.html', 'el registro no terminó en PlataChat');
      return { almacen, sesion };
    };
    const si = await registrarse(true);
    assert.ok(si.almacen.platachat_sesion); assert.equal(si.sesion.platachat_sesion, undefined);
    const no = await registrarse(false);
    assert.equal(no.almacen.platachat_sesion, undefined, 'la dejó abierta en un teléfono que no es suyo');
    assert.ok(no.sesion.platachat_sesion, 'PlataChat no la recibió: le pediría la contraseña que acaba de crear');
    assert.equal(no.sesion.play_sesion, undefined);
    assert.equal(no.almacen[PREF], '0');
  });
});

describe('4 · una sola nube', () => {
  test('una conexión puesta a mano no manda en ninguna de las tres apps, y se borra', async () => {
    const otra = JSON.stringify({ url: 'https://otra-nube.invalid', anon: 'llave-de-otro' });
    const A = abrirSocio({ red: nube, local: { socio_cfg: otra } }); await asentar();
    assert.match(A.ev('CFG.url'), /^https:\/\/wnsioekvjspwtghbodbg\.supabase\.co$/);
    assert.equal(A.ev("localStorage.getItem('socio_cfg')"), null);
    const a = { socio_cfg: otra };
    const P = abrirPlataChat({ almacen: a }); await asentarPC();
    assert.match(P.ev('CFG.url'), /^https:\/\/wnsioekvjspwtghbodbg\.supabase\.co$/);
    assert.equal(a.socio_cfg, undefined);
  });

  test('y no queda ninguna pantalla pública para ponerla', () => {
    for (const f of ['app/socio.html', 'platachat/index.html', 'play/index.html']) {
      assert.doesNotMatch(LEER(f), /pantallaConfig|Project URL|anon public|Settings → API/, f);
    }
  });
});

/* 24-dic-2026 — cada persona deja llaves con su cédula o su celular en el NOMBRE (los avisos
   que leyó, su autorización, su personaje). Se mide sobre todas las llaves del teléfono. */
describe('5 · «Salir» tampoco deja quién entró', () => {
  const CED = '52998877', OTRA = '1090123456', OTRO_CEL = '3000000999';
  const suyas = () => ({ ['tg_autorizacion_' + CED]: '{}', ['tg_aviso_responsable_20261008_' + CED]: '1', ['tg_aviso_niveles_20261207_' + CED]: '1',
    ['tg_misiones_' + CED]: '{}', ['tg_cedula_por_chat_' + CEL]: '1', ['tg_aviso_responsable_20261008_' + CEL]: '1' });
  const ajenas = () => ({ ['tg_misiones_' + OTRA]: '{}', ['tg_aviso_responsable_20261008_' + OTRO_CEL]: '1', joan_chat_sonido: 'apagado', tg_app_instalada_v1: '{}' });
  /* El de mentira de los bancos no deja recorrer las llaves; el de verdad sí. */
  const recorrible = (ev, ctx, d) => { ctx.__d = d; ev("Object.defineProperty(localStorage, 'length', { configurable: true, get: function () { return Object.keys(__d).length; } });" +
    'localStorage.key = function (i) { return Object.keys(__d)[i]; };'); };
  const quedan = d => Object.keys(d).filter(k => k.includes(CED) || k.includes(CEL));

  test('la regla: se va lo de quien sale y nada más', () => {
    const U = require('../app/cuenta.js');
    const d = Object.assign(suyas(), ajenas());
    const a = { get length() { return Object.keys(d).length; }, key: i => Object.keys(d)[i], removeItem: k => { delete d[k]; } };
    assert.equal(U.barrerLlavesDe(a, [CED, null, CEL]), 6);
    assert.deepEqual(d, ajenas());
    assert.equal(U.barrerLlavesDe(a, [null, undefined, '', '1']), 0, 'sin saber quién sale no se borra nada');
    assert.doesNotThrow(() => { U.barrerLlavesDe(null, [CED]); U.barrerLlavesDe({ get length() { throw new Error('no'); } }, [CED]); });
  });

  test('la app del socio', async () => {
    const d = Object.assign(suyas(), ajenas(), { socio_cuenta: JSON.stringify(SESION()) });
    const A = abrirSocio({ red: nube, local: d }); await asentar();
    const datos = A.local.d;
    recorrible(A.ev, A.ctx, datos);
    assert.equal(A.ev('!!SESION'), true, 'no abrió la cuenta guardada: esta prueba no miraría nada');
    A.ev('S = Object.assign(S || {}, { cedula: ' + JSON.stringify(CED) + ' }); salir()'); await asentar();
    assert.deepEqual(quedan(datos), []);
    Object.keys(ajenas()).forEach(k => assert.ok(k in datos, 'se llevó «' + k + '», que no es de quien salió'));
  });

  test('play/', () => {
    const d = Object.assign(suyas(), ajenas());
    const P = B.abrir({ almacen: d, hash: '' });
    recorrible(P.ev, P.ventana, d);
    P.ev('SESION = { access_token: "t", user: { email: ' + JSON.stringify(CORREO) + ' } }; FICHA = { cedula: ' + JSON.stringify(CED) + ' }; salirDeCuenta();');
    assert.deepEqual(quedan(d), []);
    Object.keys(ajenas()).forEach(k => assert.ok(k in d, 'se llevó «' + k + '»'));
  });

  test('PlataChat', async () => {
    const d = Object.assign(suyas(), ajenas(), { platachat_sesion: JSON.stringify({ access_token: 'tok-1', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, celular: CEL }) });
    const P = abrirPlataChat({ almacen: d, sesion: {}, resp: { mi_cuenta: () => ({ ok: true, vinculada: false }) } }); await asentarPC();
    recorrible(P.ev, P.ctx, d);
    P.ev('SES = SES || { access_token: "tok-1", celular: ' + JSON.stringify(CEL) + ' }; S = { cedula: ' + JSON.stringify(CED) + ' }; salir();'); await asentarPC();
    assert.deepEqual(quedan(d), []);
    Object.keys(ajenas()).forEach(k => assert.ok(k in d, 'se llevó «' + k + '»'));
  });
});
