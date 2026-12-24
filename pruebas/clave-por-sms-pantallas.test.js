/* ============================================================================
 * «OLVIDÉ MI CONTRASEÑA», DE LA ENTRADA A LA CUENTA — 22 de diciembre de 2026
 *
 *   node --test pruebas/clave-por-sms-pantallas.test.js
 *
 * Las tres pantallas (el celular, el código, la contraseña) en las tres puertas
 * de verdad: app/socio.html, play/ y platachat/. Cada página se arranca entera
 * en su banco; lo único de mentira es la nube, que guarda un celular, su
 * contraseña y el código que «mandó». Lo que hace la base de verdad lo prueba
 * pruebas/clave-por-sms-base.test.js.
 * ==========================================================================*/
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { abrirSocio } = require('./banco-socio.js');
const { abrirPlay } = require('./banco-play.js');
const { abrirPlataChat } = require('./banco-platachat.js');
const { asentar } = require('./esperar.js');

const CEL = '3001234567', CODIGO = '482915', NUEVA = 'mi perro Tobi 7';
const T0 = Date.parse('2026-12-23T10:00:00-05:00');
const texto = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/* La nube: contesta como la base (base/20261223_clave_por_sms.sql) lo justo
   para recorrer las pantallas. `n.di` pone a mano la próxima respuesta de una
   función; `n.retener` deja las respuestas esperando hasta `n.suelta()`. */
function nube() {
  const n = { clave: 'la de antes 1', vivo: false, pedidas: [], di: {}, retener: null, esperan: [] };
  const hacer = (que, c) => {
    if (n.di[que]) { const r = n.di[que]; delete n.di[que]; return r; }
    if (que === 'pedir_codigo_clave') { n.vivo = c.p_celular === CEL; return { ok: true, minutos: 15, otra_vez_en: 60 }; }
    if (que === 'revisar_codigo_clave') return n.vivo && c.p_codigo === CODIGO ? { ok: true } : { ok: false, motivo: 'codigo', quedan: 4 };
    if (que === 'clave_con_codigo') {
      if (!n.vivo || c.p_codigo !== CODIGO) return { ok: false, motivo: 'vencido' };
      n.vivo = false; n.clave = c.p_clave; return { ok: true };
    }
    if (que === 'entrar') return c.password === n.clave
      ? { access_token: 'tok-Ana-1', refresh_token: 'ref-Ana-1', expires_in: 3600, user: { email: '57' + CEL + '@tugarantia.net', user_metadata: { nombre: 'Ana' } } } : { __estado: 400 };
    return { ok: true };
  };
  n.fetch = (url, o) => {
    const que = /grant_type=password/.test(url) ? 'entrar' : (/rpc\/(\w+)/.exec(url) || [])[1] || url;
    const c = JSON.parse((o && o.body) || 'null');
    n.pedidas.push({ que, c });
    const contesta = () => {
      const r = hacer(que, c);
      if (r === 'se cae') return Promise.reject(new TypeError('Failed to fetch'));
      if (r === 'llega pero se pierde') { hacer(que, c); return Promise.reject(new TypeError('Failed to fetch')); }
      const st = r.__estado || 200;
      return { ok: st < 300, status: st, text: () => Promise.resolve(JSON.stringify(r)), json: () => Promise.resolve(r) };
    };
    if (n.retener !== que) return Promise.resolve().then(contesta);
    return new Promise((si, no) => n.esperan.push(() => Promise.resolve().then(contesta).then(si, no)));
  };
  n.suelta = async () => { n.retener = null; n.esperan.splice(0).forEach(f => f()); await asentar(20); };
  n.de = que => n.pedidas.filter(p => p.que === que);
  return n;
}

/* Las tres puertas, con lo que cambia de una a otra. */
const PUERTAS = {
  'Tu Garantía': {
    abrir: o => { const B = abrirSocio({ local: o.local, get ahora() { return o.reloj.t; }, sin: o.sinPieza ? ['clave-por-sms.js'] : [] }); return { B, ctx: B.ctx, local: B.local.d, sesion: B.sesion.d, elems: B.elems, elem: B.elem }; },
    ponerNube: "CFG = { url: 'https://x.supabase.co', anon: 'publica' };",
    caja: 'entrarCuerpo', cel: 'inCel', clave: 'inClave', donde: 'PANTALLA', seguro: 'momentoSeguroSocio()', dentro: '!!SESION',
    recado: ['ayTel', 'mandarAyuda()'], salida: 'Mejor escríbanme por WhatsApp', marca: undefined
  },
  'el registro (play/)': {
    abrir: o => { const almacen = o.local || {}; const B = abrirPlay({ almacen, Date: relojDe(o.reloj), sinClavePorSms: o.sinPieza }); return { B, ctx: B.ventana, local: almacen, sesion: B.sesion, elems: B.elems, elem: id => B.ventana.document.getElementById(id) }; },
    ponerNube: "CFG = { url: 'https://x.supabase.co', anon: 'publica' };",
    caja: 'cuerpo', cel: 'inTel', clave: 'inClave', donde: 'VISTA', seguro: 'momentoSeguroPlay()', dentro: '!!SESION',
    recado: ['ayTel', 'mandarAyuda()'], salida: 'Prefiero dejar un recado', marca: undefined
  },
  'PlataChat': {
    abrir: o => { const almacen = o.local || {}; const B = abrirPlataChat({ almacen, Date: relojDe(o.reloj), sin: o.sinPieza ? ['../app/clave-por-sms.js'] : [] }); return { B, ctx: B.ctx, local: almacen, sesion: B.sesion, elems: B.elems, elem: id => B.ctx.document.getElementById(id) }; },
    ponerNube: "CFG = { url: 'https://x.supabase.co', anon: 'publica' };",
    caja: 'entrarCuerpo', cel: 'inCelular', clave: 'inClave', donde: 'PANTALLA', seguro: 'momentoSeguroPC()', dentro: '!!SES',
    recado: ['rcCelular', 'mandarRecado()'], salida: 'Prefiero dejar un recado', marca: 'platachat'
  }
};
function relojDe(reloj) {
  const D = function (...a) { return a.length ? new Date(...a) : new Date(reloj.t); };
  D.now = () => reloj.t; D.parse = Date.parse; D.UTC = Date.UTC; D.prototype = Date.prototype;
  return D;
}

/* Abre la puerta con la nube y con los relojes en la mano de la prueba. */
function abrir(nombre, o) {
  const p = PUERTAS[nombre]; o = Object.assign({ reloj: { t: T0 }, nube: nube() }, o);
  const a = p.abrir(o), { B, ctx, elem } = a, n = o.nube;
  const tics = [], plazos = [];
  ctx.Date = relojDe(o.reloj); ctx.fetch = n.fetch;
  ctx.setInterval = (f, ms) => { tics.push({ f, ms, vivo: true }); return tics.length; };
  ctx.clearInterval = i => { if (tics[i - 1]) tics[i - 1].vivo = false; };
  ctx.setTimeout = (f, ms) => { plazos.push({ f, ms, vivo: true }); return plazos.length; };
  ctx.clearTimeout = i => { if (plazos[i - 1]) plazos[i - 1].vivo = false; };
  B.ev(p.ponerNube);
  const P = {
    p, n, elem, ev: B.ev, local: a.local, ctx, sesion: a.sesion, elems: () => a.elems,
    html: () => elem(p.caja).innerHTML,
    dice: () => texto(elem('csAviso').innerHTML),
    /* Lo que hace el dedo: escribir en la casilla y tocar. */
    async toca(que) { B.ev('ClavePorSms.' + que + '()'); await asentar(20); },
    async escribe(id, v) { elem(id).value = v; await P.toca('enviar'); },
    async hastaElCodigo(cel) { B.ev('olvide()'); await P.escribe('csCelular', cel || '300 123 4567'); },
    async hastaLaClave() { await P.hastaElCodigo(); await P.escribe('csCodigo', CODIGO); },
    pasan(s) { o.reloj.t += s * 1000; tics.filter(t => t.vivo && t.ms === 1000).forEach(t => t.f()); },
    vence(ms) { plazos.filter(t => t.vivo && t.ms === ms).forEach(t => { t.vivo = false; t.f(); }); },
    tics
  };
  return P;
}

for (const nombre of Object.keys(PUERTAS)) describe(nombre, () => {
  const p = PUERTAS[nombre];

  test('de «Olvidé mi contraseña» a su cuenta: el celular, el código, la contraseña, y adentro', async () => {
    const P = abrir(nombre);
    P.elem(p.cel).value = '300 123 4567';
    P.ev('olvide()');
    assert.match(P.html(), /Recupera tu contraseña/);
    assert.match(P.html(), /value="300 123 4567"/, 'el celular que ya había escrito en la entrada se perdió');
    assert.equal(P.n.pedidas.length, 0, 'pidió el código sin que nadie tocara');
    await P.escribe('csCelular', '300 123 4567');
    assert.match(P.html(), /Escribe el código/);
    await P.escribe('csCodigo', '482 915');
    assert.match(P.html(), /Tu contraseña nueva/);
    await P.escribe('csClave', NUEVA + ' ');
    assert.equal(P.n.clave, NUEVA, 'quedó con el espacio que mete el teclado al final: mañana la escribe sin él y no entra');
    assert.equal(P.ev(p.dentro), true, 'cambió la contraseña y no quedó adentro');
    assert.deepEqual(P.n.pedidas.slice(0, 4).map(x => x.que), ['pedir_codigo_clave', 'revisar_codigo_clave', 'clave_con_codigo', 'entrar']);
    assert.equal(P.n.de('pedir_codigo_clave')[0].c.p_app, p.marca, 'el mensaje no va a decir la marca de la app que lo pidió');
    const guardado = JSON.stringify(P.local);
    assert.ok(!guardado.includes(NUEVA) && !guardado.includes(CODIGO), 'la contraseña o el código quedaron escritos en el teléfono');
    assert.ok(!guardado.includes('tg_codigo_pedido'), 'sigue anotado que pidió un código que ya usó');
  });

  test('en ninguna pantalla se afirma que el mensaje salió: la base no dice a quién no se lo manda', async () => {
    const P = abrir(nombre);
    await P.hastaElCodigo('310 555 0000');
    assert.match(texto(P.html()), /Si el 310 555 0000 puede recibir el código, te llega un mensaje/);
    assert.doesNotMatch(texto(P.html()), /te mandamos|te enviamos|no tienes cuenta/i);
  });

  /* 24-dic-2026 — probando celulares en la entrada no se averigua quién es cliente. Con los
     mismos datos escritos, se compara la página ENTERA: lo único que cambia es lo que contesta
     la nube. */
  test('entrar con la contraseña mala o con un celular que no existe se ve exactamente igual', async () => {
    const intento = async respuesta => {
      const P = abrir(nombre);
      P.n.di.entrar = respuesta;
      P.elem(p.cel).value = '300 123 4567'; P.elem(p.clave).value = 'Una.Clave9';
      P.ev('entrar()'); await asentar(20);
      assert.equal(P.ev(p.dentro), false);
      assert.equal(P.n.de('entrar').length, 1, 'no llegó a preguntar: esta prueba no miraría nada');
      return JSON.stringify(Object.keys(P.elems()).filter(id => !/^creado-/.test(id)).sort().map(id => [id, P.elem(id).innerHTML, P.elem(id).textContent]));
    };
    const mala = await intento({ __estado: 400, error: 'invalid_grant', error_description: 'Invalid login credentials' });
    assert.match(mala, /Esos datos no|Revísalos|contraseña/);
    for (const otra of [{ __estado: 400, error_code: 'user_not_found', msg: 'User not found' }, { __estado: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' },
      { __estado: 403, error_code: 'user_banned', msg: 'User is banned' }, { __estado: 404, msg: 'no such user' }]) {
      const r = await intento(otra);
      assert.equal(r, mala, 'la página dice otra cosa con «' + otra.msg + '»');
      assert.equal(r.includes(otra.msg), false);
    }
  });

  test('«Olvidé mi contraseña» se ve igual para quien tiene cuenta y para quien no', async () => {
    const pantallas = [];
    for (const cel of ['300 123 4567', '310 555 0000']) {
      const P = abrir(nombre);
      await P.hastaElCodigo(cel);
      pantallas.push(P.html().split(cel).join('EL CELULAR'));
    }
    assert.match(pantallas[0], /EL CELULAR/);
    assert.equal(pantallas[0], pantallas[1]);
  });

  test('ni el código ni la contraseña salen en la dirección, en la consola, ni quedan en la pestaña', async () => {
    const P = abrir(nombre), vistas = [], dichas = [];
    const red = P.ctx.fetch;
    P.ctx.fetch = (u, o) => { vistas.push(String(u)); return red(u, o); };
    P.ctx.console = new Proxy({}, { get: () => (...a) => { dichas.push(a.map(x => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ')); } });
    await P.hastaLaClave(); await P.escribe('csClave', NUEVA);
    assert.equal(P.ev(p.dentro), true);
    assert.ok(vistas.length >= 4);
    const sale = [vistas.join(' '), dichas.join(' '), P.ev('location.href + location.hash + location.search'), JSON.stringify(P.sesion)].join(' ');
    [CODIGO, NUEVA, encodeURIComponent(NUEVA)].forEach(x => assert.equal(sale.includes(x), false, '«' + x + '» quedó a la vista'));
    assert.equal(P.html().includes(CODIGO), false, 'el código se quedó pintado');
  });

  test('el recado sigue ahí, con el celular ya puesto: desde la primera pantalla y desde la del código', async () => {
    const P = abrir(nombre);
    P.elem(p.cel).value = '300 123 4567';
    P.ev('olvide()');
    assert.match(P.html(), /ClavePorSms\.recado\(\)">[^<]*dejar un recado/i);
    await P.toca('recado');
    assert.match(P.html(), /Te ayudamos a entrar/);
    assert.match(P.html(), /value="300 ?123 ?4567"/, 'tiene que volver a escribir su celular');
    P.ev('olvide()'); await P.escribe('csCelular', '3001234567');
    assert.ok(P.html().includes('>' + p.salida + '<'), 'la pantalla del código no tiene salida al recado');
    await P.toca('recado');
    assert.match(P.html(), /Te ayudamos a entrar/);
    P.elem(p.recado[0]).value = '3001234567';
    await P.ev(p.recado[1]); await asentar(20);
    assert.match(P.html(), /Listo, lo recibimos/);
    assert.equal(P.n.de('pedir_ayuda_clave').length, 1);
  });

  test('si la pieza no llegó al teléfono, «Olvidé mi contraseña» abre el recado de siempre', () => {
    const P = abrir(nombre, { sinPieza: true });
    P.ev('olvide()');
    assert.match(P.html(), /Te ayudamos a entrar/);
  });

  test('el código mal escrito: dice cuántos intentos le quedan y se queda ahí', async () => {
    const P = abrir(nombre);
    await P.hastaElCodigo();
    await P.escribe('csCodigo', '111111');
    assert.match(P.dice(), /Ese no es el código. Te quedan 4 intentos/);
    assert.match(P.html(), /Escribe el código/);
    await P.escribe('csCodigo', '48');
    assert.match(P.dice(), /Escribe los 6 números/);
    assert.equal(P.n.de('revisar_codigo_clave').length, 1, 'un código a medias gastó un intento');
  });

  test('el aviso se trae a la vista: en un celular pequeño, con el teclado abierto, queda debajo del botón', async () => {
    const P = abrir(nombre), bajo = [];
    await P.hastaElCodigo();
    P.elem('csAviso').scrollIntoView = o => bajo.push(o && o.block);
    await P.escribe('csCodigo', '111111');
    assert.match(P.dice(), /Ese no es el código/);
    assert.equal(bajo.pop(), 'nearest', 'el aviso quedó tapado por el teclado: parece que el botón no hizo nada');
  });

  test('cuando por el código ya no hay cómo, el aviso trae el botón del recado adentro', async () => {
    const P = abrir(nombre);
    P.n.di.pedir_codigo_clave = { ok: false, motivo: 'apagado' };
    await P.hastaElCodigo();
    assert.match(P.html(), /Recupera tu contraseña/);
    assert.match(P.elem('csAviso').innerHTML, /no podemos mandar códigos.*<button type="button"[^>]*onclick="ClavePorSms\.recado\(\)">Dejar un recado</);
    P.n.di.pedir_codigo_clave = 'se cae';
    await P.escribe('csCelular', '3001234567');
    assert.match(P.dice(), /No pude conectarme/);
    assert.doesNotMatch(P.elem('csAviso').innerHTML, /<button/, 'sin internet el recado tampoco sale');
  });

  test('«mandarme otro» espera un minuto, contado con el reloj: al volver de leer el mensaje no arranca de cero', async () => {
    const P = abrir(nombre);
    await P.hastaElCodigo();
    const otro = P.elem('csOtro');
    assert.equal(otro.disabled, true);
    assert.ok(Number(otro.style.opacity) > 0 && Number(otro.style.opacity) < 0.7, 'está apagado y se ve igual que si sirviera: lo tocan y no pasa nada');
    assert.match(otro.textContent, /mandarme otro \(en 60 s\)/);
    P.pasan(45);   // la página estuvo dormida: un solo tic
    assert.match(otro.textContent, /\(en 15 s\)/);
    P.pasan(15);
    assert.equal(otro.disabled, false);
    assert.equal(otro.style.opacity, '', 'ya sirve y se sigue viendo apagado');
    assert.equal(otro.textContent, 'No me llegó: mandarme otro');
    assert.equal(P.tics.some(t => t.vivo && t.ms === 1000), false, 'el reloj sigue corriendo sin nada que contar');
    await P.toca('otro');
    assert.equal(P.n.de('pedir_codigo_clave').length, 2);
    assert.match(P.dice(), /Si te llegan dos, usa el último/);
    assert.equal(otro.disabled, true, 'se puede pedir uno tras otro');
  });

  test('si lo pidió hace un momento, pasa a escribir el código en vez de regañarlo', async () => {
    const P = abrir(nombre);
    P.n.di.pedir_codigo_clave = { ok: false, motivo: 'espera', segundos: 23 };
    await P.hastaElCodigo();
    assert.match(P.html(), /Escribe el código/);
    assert.match(P.elem('csOtro').textContent, /\(en 23 s\)/);
  });

  test('el código se venció mientras escogía la contraseña: vuelve a la pantalla del código y lo dice', async () => {
    const P = abrir(nombre);
    await P.hastaLaClave();
    P.n.di.clave_con_codigo = { ok: false, motivo: 'vencido' };
    await P.escribe('csClave', NUEVA);
    assert.match(P.html(), /Escribe el código/);
    assert.match(P.dice(), /ya se venció/);
  });

  test('una contraseña que no sirve se dice ahí mismo, sin perder el código', async () => {
    const P = abrir(nombre);
    await P.hastaLaClave();
    await P.escribe('csClave', 'corta');
    assert.match(P.dice(), /al menos 8/);
    P.n.di.clave_con_codigo = { ok: false, motivo: 'clave_celular' };
    await P.escribe('csClave', 'a3001234567');
    assert.match(P.dice(), /No uses tu número de celular/);
    await P.escribe('csClave', NUEVA);
    assert.equal(P.ev(p.dentro), true);
  });

  test('se cayó la señal justo cuando la contraseña ya había cambiado: al repetir, entra; no le pide otro código', async () => {
    const P = abrir(nombre);
    await P.hastaLaClave();
    P.n.di.clave_con_codigo = 'llega pero se pierde';
    await P.escribe('csClave', NUEVA);
    assert.match(P.dice(), /No pude conectarme/);
    assert.equal(P.n.clave, NUEVA);
    await P.escribe('csClave', NUEVA);
    assert.equal(P.ev(p.dentro), true, 'la contraseña ya era la nueva y le dijo que el código se venció');
  });

  test('sin respuesta en 30 segundos, suelta el botón y lo dice', async () => {
    const P = abrir(nombre);
    P.n.retener = 'pedir_codigo_clave';
    await P.hastaElCodigo();
    assert.equal(P.elem('csMandar').disabled, true);
    assert.ok(Number(P.elem('csMandar').style.opacity) < 0.7, 'está esperando y se ve listo para tocarlo otra vez');
    assert.match(P.dice(), /Pidiendo el código/);
    await P.toca('enviar');
    assert.equal(P.n.de('pedir_codigo_clave').length, 1, 'dos toques pidieron dos códigos');
    P.vence(30000); await asentar(20);
    assert.equal(P.elem('csMandar').disabled, false);
    assert.match(P.dice(), /No pude conectarme/);
  });

  test('una respuesta que llega tarde no le cambia la pantalla a quien ya se fue', async () => {
    const P = abrir(nombre);
    P.n.retener = 'pedir_codigo_clave';
    await P.hastaElCodigo();
    await P.toca('volver');
    assert.match(P.html(), /Olvid(é|aste) (mi|tu) contraseña/);
    await P.n.suelta();
    assert.match(P.html(), /Olvid(é|aste) (mi|tu) contraseña/, 'la pantalla del código saltó encima de la entrada');
    /* Y si la página cambió de pantalla por su cuenta, tampoco. */
    P.n.retener = 'pedir_codigo_clave';
    await P.hastaElCodigo();
    P.ev('pintarEntrar()');
    await P.n.suelta();
    assert.match(P.html(), /Olvid(é|aste) (mi|tu) contraseña/);
  });

  test('fue a leer el mensaje y el celular recargó la página: vuelve a la pantalla del código, sin pedir otro', async () => {
    const reloj = { t: T0 };
    const P = abrir(nombre, { reloj });
    await P.hastaElCodigo();
    reloj.t += 40000;
    const R = abrir(nombre, { reloj, nube: P.n, local: P.local });
    assert.match(R.html(), /Escribe el código/, 'cayó en la entrada: tiene que pedir otro código');
    assert.match(texto(R.html()), /300 123 4567/);
    assert.match(R.elem('csOtro').textContent, /\(en 20 s\)/, 'volver a abrir la app le puso otra vez el minuto entero');
    await R.escribe('csCodigo', CODIGO);
    assert.match(R.html(), /Tu contraseña nueva/);
    assert.equal(P.n.de('pedir_codigo_clave').length, 1);
    /* Con otro celular en la entrada, ese código no es el suyo. */
    R.ev('pintarEntrar()'); R.elem(p.cel).value = '310 555 0000'; R.ev('olvide()');
    assert.match(R.html(), /value="310 555 0000"/);
    /* Y pasados los 15 minutos el código ya no sirve: abre en la entrada. */
    reloj.t += 16 * 60000;
    assert.match(abrir(nombre, { reloj, local: P.local }).html(), /Olvid(é|aste) (mi|tu) contraseña/);
  });

  test('salir con «Volver» es salir: la próxima vez que abra la app, abre en la entrada', async () => {
    const P = abrir(nombre);
    await P.hastaElCodigo();
    assert.ok(JSON.stringify(P.local).includes('tg_codigo_pedido'));
    await P.toca('volver');
    assert.match(P.html(), /value="300 123 4567"/, 'para corregir el número hay que escribirlo todo otra vez');
    await P.toca('volver');
    assert.match(P.html(), /Olvid(é|aste) (mi|tu) contraseña/);
    assert.ok(!JSON.stringify(P.local).includes('tg_codigo_pedido'));
  });

  test('mientras está en esto, la app no se actualiza sola encima', async () => {
    const P = abrir(nombre);
    await P.hastaElCodigo();
    assert.equal(P.ev(p.seguro), false);
    await P.escribe('csCodigo', CODIGO);
    assert.equal(P.ev(p.seguro), false);
  });

  test('la contraseña se ve mientras la escribe, y se puede tapar', async () => {
    const P = abrir(nombre);
    P.elem('csVer').checked = true;
    await P.hastaLaClave();
    assert.match(P.html(), /id="csVer"[^>]* checked/);
    assert.match(P.html(), /id="csClave" type="password"/, 'nace tapada y se destapa: así el teclado sabe que es una contraseña y no la aprende');
    assert.equal(P.elem('csClave').type, 'text');
    P.elem('csVer').checked = false; P.ev('ClavePorSms.ver()');
    assert.equal(P.elem('csClave').type, 'password');
  });

  test('sirve «Ir» del teclado, y pegar el mensaje entero deja solo el código', async () => {
    const P = abrir(nombre);
    P.ev('olvide()');
    assert.match(P.html(), /<form[^>]*onsubmit="ClavePorSms\.enviar\(\);return false"/);
    await P.escribe('csCelular', CEL);
    assert.match(P.html(), /id="csCodigo"[^>]*autocomplete="one-time-code"/);
    P.elem('csCodigo').value = 'Tu Garantia: tu codigo es 482915. Vence en 15 minutos.';
    P.ev("ClavePorSms.alEscribir(document.getElementById('csCodigo'))");
    assert.equal(P.elem('csCodigo').value, CODIGO);
    P.elem('csCodigo').value = '482 9';
    P.ev("ClavePorSms.alEscribir(document.getElementById('csCodigo'))");
    assert.equal(P.elem('csCodigo').value, '482 9', 'le borra lo que va escribiendo');
  });

  if (nombre !== 'Tu Garantía') test('aquí no se promete WhatsApp en ninguna pantalla', async () => {
    const P = abrir(nombre), vistas = [];
    P.ev('olvide()'); vistas.push(P.html());
    await P.escribe('csCelular', CEL); vistas.push(P.html());
    await P.escribe('csCodigo', CODIGO); vistas.push(P.html());
    vistas.forEach(v => assert.doesNotMatch(v, /whats/i));
  });
});
