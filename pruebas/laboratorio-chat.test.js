/* ============================================================================
 * EL LABORATORIO DEL CHAT — 20 de noviembre de 2026
 *
 * Joan pidió dos celulares en 💬 Chat: un cliente de prueba y el suyo, para
 * ver cómo le llega a cada uno lo que escribe el otro (PLAN-LABORATORIO-CHAT.md).
 *
 * Lo que estas pruebas cuidan es lo que costaría caro si falla, no el dibujo:
 *   1. El cliente de prueba NUNCA escribe donde escribe un cliente de verdad
 *      (socio_cuenta, play_sesion) ni toca la cartera de Joan (joan_socios_v1).
 *      Se prueba arrancando app/socio.html ENTERA con el guión del
 *      laboratorio delante (pruebas/banco-socio.js) y entrando con ella.
 *   2. «Borrar todo lo de prueba» llama a borrar_cuenta_de_pruebas con el
 *      celular 399… y con NINGUNO más: esa función borra cualquier número que
 *      empiece por 3.
 *   3. La marca PRUEBA sale en la lista del CRM solo en los hilos 399….
 * Ninguna abre ventanas, ni suena, ni toca la red.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const LAB = require('../panel/laboratorio-chat.js');
const CuentaSocio = require('../app/cuenta.js');
const { abrirSocio, RAIZ } = require('./banco-socio.js');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const sinComentarios = t => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

/* Un Storage de verdad en lo que importa aquí: con key() y length, que el
   almacén con prefijo usa para clear(). */
function storage(inicial) {
  const d = new Map(Object.entries(inicial || {}));
  return {
    d,
    get length() { return d.size; },
    key: i => Array.from(d.keys())[i] ?? null,
    getItem: k => (d.has(String(k)) ? d.get(String(k)) : null),
    setItem: (k, v) => { d.set(String(k), String(v)); },
    removeItem: k => { d.delete(String(k)); },
    clear: () => d.clear(),
    obj: () => Object.fromEntries(d)
  };
}

describe('el celular de prueba', () => {
  test('solo los 399: con y sin el 57 delante', () => {
    assert.equal(LAB.celularDePrueba('3991234567'), '3991234567');
    assert.equal(LAB.celularDePrueba('57 399 123 4567'), '3991234567');
    assert.equal(LAB.celularDePrueba('3001234567'), null, 'un celular de verdad pasó por uno de prueba');
    assert.equal(LAB.celularDePrueba('573001234567'), null);
    assert.equal(LAB.celularDePrueba('399123456'), null, 'nueve cifras');
    assert.equal(LAB.celularDePrueba('03991234567'), null, 'la llave 0 + celular no es un celular');
    assert.equal(LAB.celularDePrueba(''), null);
    assert.equal(LAB.celularDePrueba(null), null);
  });

  test('el que se inventa siempre es de prueba, aun en los bordes del azar', () => {
    for (const r of [() => 0, () => 0.9999999, Math.random, Math.random, Math.random]) {
      const c = LAB.celularNuevo(r);
      assert.equal(LAB.celularDePrueba(c), c, c + ' no es de prueba');
    }
  });
});

describe('el almacén con prefijo', () => {
  test('escribe con el prefijo, y clear() se lleva solo lo suyo', () => {
    const real = storage({ joan_socios_v1: '{"socios":[1]}', socio_cuenta: 'la de Joan' });
    const A = LAB.almacenConPrefijo(real, LAB.PREFIJO);
    A.setItem('socio_cuenta', 'la de prueba');
    assert.equal(A.getItem('socio_cuenta'), 'la de prueba');
    assert.equal(real.getItem('socio_cuenta'), 'la de Joan', 'pisó la sesión de verdad');
    assert.equal(real.getItem('lab:cliente:socio_cuenta'), 'la de prueba');
    assert.equal(A.length, 1);
    assert.equal(A.key(0), 'socio_cuenta');
    assert.equal(A.getItem('joan_socios_v1'), null, 'la app de prueba ve la cartera de Joan');
    A.clear();
    assert.deepEqual(real.obj(), { joan_socios_v1: '{"socios":[1]}', socio_cuenta: 'la de Joan' },
      'clear() de la app de prueba borró lo de Joan');
  });
});

describe('el guión que va delante de la app', () => {
  /* Una ventana mínima: lo que el guión usa al instalarse. */
  function ventana() {
    const local = storage({ joan_socios_v1: 'CARTERA', socio_cuenta: 'JOAN' });
    const sesion = storage({ play_sesion: 'JOAN' });
    const urls = [];
    const win = {
      localStorage: local, sessionStorage: sesion, indexedDB: { open() {} }, URL,
      history: { replaceState: (a, b, u) => urls.push(String(u)) },
      document: { addEventListener() {} }
    };
    win.window = win;
    vm.createContext(win);
    return { win, local, sesion, urls };
  }
  const cuerpo = (h) => LAB.guionDelLaboratorio(LAB.PREFIJO, h).replace(/^<script>/, '').replace(/<\/script>$/, '');

  test('cambia localStorage y sessionStorage por los de prefijo, y apaga IndexedDB', () => {
    const V = ventana();
    vm.runInContext(cuerpo(''), V.win);
    vm.runInContext(`
      localStorage.setItem('socio_cuenta', 'PRUEBA');
      sessionStorage.setItem('play_sesion', 'PRUEBA');
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('socio_cuenta', 'PRUEBA-2');
      sessionStorage.setItem('play_sesion', 'PRUEBA-2');
    `, V.win);
    assert.equal(V.local.getItem('socio_cuenta'), 'JOAN', 'la sesión de prueba cayó en la de Joan');
    assert.equal(V.local.getItem('joan_socios_v1'), 'CARTERA', 'se llevó la cartera');
    assert.equal(V.sesion.getItem('play_sesion'), 'JOAN');
    assert.equal(V.local.getItem('lab:cliente:socio_cuenta'), 'PRUEBA-2');
    assert.equal(V.sesion.getItem('lab:cliente:play_sesion'), 'PRUEBA-2');
    assert.equal(vm.runInContext('window.indexedDB', V.win), null, 'IndexedDB sigue prendido');
    assert.equal(vm.runInContext('window.__LAB_CHAT__.prefijo', V.win), 'lab:cliente:');
  });

  test('el # pedido (play/#registro) se pone sobre about:srcdoc, no sobre la dirección de verdad', () => {
    const V = ventana();
    vm.runInContext(cuerpo('#registro'), V.win);
    assert.deepEqual(V.urls, ['about:srcdoc#registro']);
  });

  test('un # con </script> no rompe la página', () => {
    const g = LAB.guionDelLaboratorio(LAB.PREFIJO, '#</script><img src=x>');
    assert.equal(g.indexOf('</script>'), g.length - '</script>'.length, 'el # cerró el guión antes de tiempo');
  });
});

describe('la página armada', () => {
  for (const [app, ruta] of [['socio', 'app/socio.html'], ['play', 'play/index.html'], ['platachat', 'platachat/index.html']]) {
    test(app + ': el guión va antes que el PRIMER guión de la página, con su <base>', () => {
      const url = 'https://tugarantia.net/' + ruta;
      const h = LAB.armarPagina(leer(ruta), url, LAB.PREFIJO, '');
      const lab = h.indexOf('laboratorio del chat');
      const primero = h.indexOf('<script');
      assert.ok(lab > 0, 'no se metió el guión');
      assert.ok(h.lastIndexOf('<script', lab) === primero, 'otro guión de la página corre antes que el del laboratorio');
      assert.ok(h.indexOf('<base href="' + url.slice(0, url.lastIndexOf('/') + 1) + '">') > 0 &&
                h.indexOf('<base') < primero, 'sin <base>, sus archivos no cargan');
      assert.match(h, new RegExp('<html data-lab-pagina="' + url.replace(/[.\/]/g, '\\$&') + '"'));
    });
  }
});

describe('app/socio.html DE VERDAD dentro del laboratorio', () => {
  const CEL = '3991234567';
  const CORREO = CuentaSocio.correoDeTelefono(CEL);
  const LO_DE_JOAN = { joan_socios_v1: '{"socios":[]}', socio_cuenta: '{"access_token":"de-joan"}',
                       joan_socios_sb: '{"url":"u","anon":"a","clave":"c"}' };
  const red = url => {
    if (/grant_type=password$/.test(url)) {
      return { status: 200, cuerpo: { access_token: 'acceso-prueba', refresh_token: 'renovar-prueba',
        expires_at: Math.floor(Date.now() / 1000) + 3600, user: { email: CORREO } } };
    }
    if (/\/rpc\/mi_cuenta$/.test(url)) return { status: 200, cuerpo: { ok: true, vinculada: false } };
    if (/\/rpc\/mi_registro$/.test(url)) return { status: 200, cuerpo: { ok: true, registro: null } };
    return { status: 404, cuerpo: { message: 'no existe' } };
  };

  test('no ve la sesión de Joan, entra con la de prueba, y todo lo suyo queda en lab:', async () => {
    const html = LAB.armarPagina(leer('app/socio.html'), 'https://tugarantia.net/app/socio.html', LAB.PREFIJO, '');
    const A = abrirSocio({ html, red, local: Object.assign({}, LO_DE_JOAN), sesion: { play_sesion: 'de-joan' } });
    await asentar();
    assert.ok(A.visible('pEntrar'), 'la app de prueba abrió con la sesión de Joan');
    A.elem('inCel').value = CEL; A.elem('inClave').value = 'clave-de-prueba';
    A.ev('entrar()');
    await asentar(16);
    /* Entró: sin juntar, con el chat abierto (es por donde va a escribir). */
    assert.equal(A.ev('SESION && SESION.access_token'), 'acceso-prueba');
    assert.equal(A.ev('chatDisponible()'), true, 'el cliente de prueba no tiene chat');
    /* Lo de Joan, intacto; lo nuevo, todo con el prefijo. */
    for (const [k, v] of Object.entries(LO_DE_JOAN)) assert.equal(A.local.d[k], v, k + ' cambió');
    assert.equal(A.sesion.d.play_sesion, 'de-joan');
    const nuevas = Object.keys(A.local.d).filter(k => !(k in LO_DE_JOAN));
    assert.ok(nuevas.length > 0, 'la sesión de prueba no se guardó en ninguna parte (no sobreviviría a recargar)');
    assert.deepEqual(nuevas.filter(k => k.indexOf('lab:cliente:') !== 0), [], 'escribió fuera de lab:');
    assert.ok(nuevas.indexOf('lab:cliente:socio_cuenta') >= 0, 'la sesión no quedó en lab:cliente:socio_cuenta');
    assert.deepEqual(Object.keys(A.sesion.d).filter(k => k !== 'play_sesion' && k.indexOf('lab:cliente:') !== 0), []);
  });
});

describe('crear la cuenta de prueba', () => {
  function red(status, cuerpo) {
    const vistas = [];
    const f = (url, o) => {
      vistas.push({ url, cuerpo: JSON.parse(o.body), cab: o.headers });
      return Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(cuerpo) });
    };
    return { f, vistas };
  }
  const d = R => ({ fetch: R.f, url: 'https://x.supabase.co', anon: 'publica', correoDeTelefono: CuentaSocio.correoDeTelefono });

  test('el mismo signup de los clientes, con el correo del celular de prueba', async () => {
    const R = red(200, { access_token: 't' });
    const r = await LAB.crearCuenta(d(R), '3991234567', 'abcd-efgh');
    assert.deepEqual(r, { ok: true, celular: '3991234567', conSesion: true });
    assert.equal(R.vistas.length, 1);
    assert.equal(R.vistas[0].url, 'https://x.supabase.co/auth/v1/signup');
    assert.equal(R.vistas[0].cuerpo.email, '573991234567@tugarantia.net');
    assert.equal(R.vistas[0].cab.apikey, 'publica');
  });

  test('«ya existe» se dice como tal', async () => {
    const R = red(422, { code: 'user_already_exists', msg: 'User already registered' });
    const r = await LAB.crearCuenta(d(R), '3991234567', 'abcd-efgh');
    assert.equal(r.ok, false);
    assert.equal(r.motivo, 'existe');
  });

  test('con un celular de verdad o una contraseña corta, ni pregunta', async () => {
    const R = red(200, {});
    assert.equal((await LAB.crearCuenta(d(R), '3001234567', 'abcd-efgh')).motivo, 'celular');
    assert.equal((await LAB.crearCuenta(d(R), '3991234567', 'corta')).motivo, 'clave');
    assert.equal(R.vistas.length, 0, 'llamó a la nube igual');
  });
});

describe('«Borrar todo lo de prueba»', () => {
  function nube(respuesta) {
    const vistas = [];
    return { vistas, rpc: (fn, cuerpo) => { vistas.push({ fn, cuerpo }); return Promise.resolve(respuesta); } };
  }

  test('llama a borrar_cuenta_de_pruebas con el 399 y con ninguno más, y limpia solo lab:', async () => {
    const N = nube({ ok: true, cuenta: 1, mensajes: 3 });
    const local = storage({ joan_socios_v1: 'C', 'lab:estado': '{}', 'lab:cliente:socio_cuenta': 'S' });
    const sesion = storage({ 'lab:cliente:play_sesion': 'P', otra: 'x' });
    const r = await LAB.borrarTodo({ rpc: N.rpc, clave: 'clave-joan', almacenes: [local, sesion] }, '573991234567');
    assert.equal(r.ok, true);
    assert.deepEqual(N.vistas, [{ fn: 'borrar_cuenta_de_pruebas', cuerpo: { p_clave: 'clave-joan', p_celular: '3991234567' } }]);
    assert.deepEqual(local.obj(), { joan_socios_v1: 'C' });
    assert.deepEqual(sesion.obj(), { otra: 'x' });
  });

  test('con un celular que no es de prueba, NO llama a la nube', async () => {
    const N = nube({ ok: true });
    for (const c of ['3001234567', '03991234567', '', null]) {
      const r = await LAB.borrarTodo({ rpc: N.rpc, clave: 'k', almacenes: [] }, c);
      assert.equal(r.ok, false, String(c));
    }
    assert.equal(N.vistas.length, 0, 'mandó a borrar un número que no es de prueba');
  });

  test('si la nube dice que no, lo de este computador se queda (para volver a intentar)', async () => {
    const N = nube({ ok: false, motivo: 'clave incorrecta' });
    const local = storage({ 'lab:estado': '{"celular":"3991234567"}' });
    const r = await LAB.borrarTodo({ rpc: N.rpc, clave: 'k', almacenes: [local] }, '3991234567');
    assert.equal(r.ok, false);
    assert.match(r.motivo, /clave incorrecta/);
    assert.equal(local.getItem('lab:estado'), '{"celular":"3991234567"}');
  });

  /* 2-dic-2026 — la historia laboral de pensiones (base/20261103) no la borra
     borrar_cuenta_de_pruebas. El CRM la limpia ANTES en «🧪 Borrar y repetir»
     (borrarPensionAntes); el botón dice «todo», así que aquí también. */
  test('la historia laboral de pensiones se borra ANTES que la cuenta, con el mismo 399', async () => {
    const orden = [];
    const N = nube({ ok: true, cuenta: 1 });
    const rpc = (fn, cuerpo) => { orden.push(fn); return N.rpc(fn, cuerpo); };
    const antes = cel => { orden.push('pensiones:' + cel); return Promise.resolve({ ok: true, archivos: 2, autorizaciones: 1 }); };
    const r = await LAB.borrarTodo({ rpc, clave: 'k', almacenes: [], antes }, '573991234567');
    assert.equal(r.ok, true);
    assert.deepEqual(orden, ['pensiones:3991234567', 'borrar_cuenta_de_pruebas']);
    assert.equal(LAB.lineaPension(r.pension), ' · historia laboral de pensiones: 2 archivo(s) y su autorización');
  });

  test('si la limpieza de pensiones falla, se dice, y la cuenta se borra igual', async () => {
    const N = nube({ ok: true, cuenta: 1 });
    const r = await LAB.borrarTodo({ rpc: N.rpc, clave: 'k', almacenes: [],
      antes: () => Promise.reject({ motivo: 'sin internet' }) }, '3991234567');
    assert.equal(r.ok, true);
    assert.equal(N.vistas.length, 1);
    assert.match(LAB.lineaPension(r.pension), /NO se borró \(sin internet\)/);
    /* La base sin esa parte, y la CRM sin el módulo (null), tampoco frenan. */
    assert.match(LAB.lineaPension({ falta: true, error: 'x' }), /tu base todavía no tiene esa parte/);
    assert.equal(LAB.lineaPension(null), '');
  });

  test('con un celular que no es de prueba, ni la limpieza de pensiones corre', async () => {
    let llamadas = 0;
    const r = await LAB.borrarTodo({ rpc: () => Promise.resolve({ ok: true }), clave: 'k', almacenes: [],
      antes: () => { llamadas++; return Promise.resolve(null); } }, '3001234567');
    assert.equal(r.ok, false);
    assert.equal(llamadas, 0);
  });

  test('el estado guardado es solo el celular y la app: nunca la contraseña', () => {
    const local = storage();
    LAB.guardarEstado(local, { celular: '3991234567', app: 'play', clave: 'abcd-efgh' });
    assert.doesNotMatch(local.getItem(LAB.LLAVE_ESTADO), /abcd-efgh|clave/);
    assert.deepEqual(LAB.leerEstado(local), { celular: '3991234567', app: 'play' });
    /* Un estado con un celular de verdad (a mano, o de otra versión) no se
       toma como cliente de prueba. */
    local.setItem(LAB.LLAVE_ESTADO, '{"celular":"3001234567","app":"nada"}');
    assert.deepEqual(LAB.leerEstado(local), { celular: null, app: 'socio' });
  });
});

/* 2-dic-2026 (revisión de la v174) — borrar_cuenta_de_pruebas borra también
   el chat y las solicitudes de la CÉDULA del registro de ese celular
   (base/20260922e, pasos 3 y 4). Un cliente de prueba registrado en play/
   con la cédula de otra persona se llevaba lo de esa persona. */
describe('«Borrar todo» mira antes con qué cédula se registró', () => {
  const CEL = '3991234567';
  /* Las conversaciones del chat van en `conversaciones` (chat_conversaciones
     no lleva estado); lo demás, por el estado que se pidió. */
  function nube(porEstado, falla) {
    const vistas = [];
    return { vistas, rpc: (fn, cuerpo) => {
      vistas.push({ fn, cuerpo });
      if (falla) return Promise.reject(new Error('sin red'));
      const llave = fn === 'chat_conversaciones' ? 'conversaciones' : cuerpo.p_estado;
      return Promise.resolve(porEstado[llave] !== undefined ? porEstado[llave] : []);
    } };
  }
  const sinFicha = () => null;

  test('sin registro con cédula: se puede, y se preguntó por los tres estados y por las conversaciones', async () => {
    const N = nube({ nuevo: [{ telefono: '3005556666', cedula: '52111222', nombre: 'Ana' }] });
    const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, '57' + CEL);
    assert.deepEqual(r, { ok: true, cedula: '' });
    assert.deepEqual(N.vistas.map(v => v.fn + ':' + (v.cuerpo.p_estado || '') + ':' + v.cuerpo.p_clave),
      ['listar_registros:nuevo:k', 'listar_registros:atendido:k', 'listar_registros:descartado:k', 'chat_conversaciones::k']);
    /* chat_de marca «visto»: revisar no puede dejar como leído lo que nadie leyó. */
    assert.ok(N.vistas.every(v => v.fn !== 'chat_de'), 'la revisión abrió un hilo (y lo marcó como visto)');
  });

  /* Segunda vuelta de la revisión — la base usa UNA cédula: la del registro
     más reciente de ese celular que tenga cédula («order by r.creado_en desc,
     r.id desc limit 1»). Negarse por una vieja decía algo falso y dejaba al
     cliente de prueba imborrable; aceptar por una vieja se llevaba lo ajeno. */
  test('solo cuenta la cédula del registro MÁS RECIENTE, la misma que usaría la base', async () => {
    const ficha = c => (c === '52111222' ? { nombre: 'Ana Comparte' } : null);
    /* Los estados llegan en el orden nuevo → atendido → descartado: en cada
       caso, el registro que vale viene DESPUÉS, para que el orden de llegada
       no acierte por casualidad. */
    const viejo = { id: 1, telefono: CEL, cedula: '52111222', creado_en: '2026-11-01T10:00:00Z' };
    const nuevo = { id: 2, telefono: CEL, cedula: '777', creado_en: '2026-12-01T10:00:00Z' };
    const a = await LAB.revisarCedula({ rpc: nube({ nuevo: [viejo], descartado: [nuevo] }).rpc, clave: 'k', fichaPorLlave: ficha }, CEL);
    assert.deepEqual(a, { ok: true, cedula: '777' }, 'se negó por la cédula de un registro viejo que la base no usa');
    const alReves = await LAB.revisarCedula({ rpc: nube({ nuevo: [Object.assign({}, nuevo, { creado_en: '2026-10-01T10:00:00Z' })],
                                                       atendido: [Object.assign({}, viejo, { creado_en: '2026-12-01T10:00:00Z' })] }).rpc,
                                              clave: 'k', fichaPorLlave: ficha }, CEL);
    assert.equal(alReves.ok, false, 'el más reciente es de la cartera y aun así dejó borrar');
    assert.equal(alReves.de, 'tu cartera');
    /* Mismo momento: desempata el id más alto, como la base. */
    const empate = await LAB.revisarCedula({ rpc: nube({ nuevo: [Object.assign({}, nuevo, { id: 3, creado_en: viejo.creado_en }),
                                                                Object.assign({}, nuevo, { id: 9, cedula: '52111222', creado_en: viejo.creado_en })] }).rpc,
                                             clave: 'k', fichaPorLlave: ficha }, CEL);
    assert.equal(empate.ok, false, 'con el mismo momento no desempató por el id más alto');
    /* Sin fecha (una fila rara) va al final: no le gana a una con fecha. */
    const sinFecha = await LAB.revisarCedula({ rpc: nube({ nuevo: [{ id: 99, telefono: CEL, cedula: '52111222' }], atendido: [nuevo] }).rpc,
                                               clave: 'k', fichaPorLlave: ficha }, CEL);
    assert.deepEqual(sinFecha, { ok: true, cedula: '777' });
  });

  /* En una cuenta sin juntar, el chat y las solicitudes cuelgan del CELULAR
     (llave_de_sesion): una «cédula» que es un celular puede ser la llave de
     alguien. Ninguna cédula colombiana tiene esa forma. */
  test('una «cédula» con forma de celular: NO; el mismo 399, con o sin 57 o 0 delante: sí, sin nada aparte', async () => {
    for (const ced of ['3001234567', '03001234567', '573001234567', '300 123 4567']) {
      const r = await LAB.revisarCedula({ rpc: nube({ nuevo: [{ telefono: CEL, cedula: ced }] }).rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
      assert.equal(r.ok, false, ced + ' pasó como cédula');
      assert.equal(r.de, 'celular');
      const t = LAB.textoDeRevision(r);
      assert.match(t, /forma de celular/);
      assert.match(t, /cuelgan del celular/);
    }
    for (const ced of [CEL, '57' + CEL, '0' + CEL]) {
      const r = await LAB.revisarCedula({ rpc: nube({ nuevo: [{ telefono: CEL, cedula: ced }] }).rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
      assert.deepEqual(r, { ok: true, cedula: '' }, ced + ' es el mismo número de prueba');
    }
    /* Una cédula de 10 dígitos que empieza por 1 no tiene forma de celular. */
    const diez = await LAB.revisarCedula({ rpc: nube({ nuevo: [{ telefono: CEL, cedula: '1012345678' }] }).rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.deepEqual(diez, { ok: true, cedula: '1012345678' });
  });

  /* La cartera de este computador no lo ve todo: un cliente que se borró de
     ella, o un navegador que solo tiene la clave. El chat sí. */
  test('si esa cédula ya tiene una conversación en el chat: NO, y dice de quién', async () => {
    const N = nube({ nuevo: [{ telefono: CEL, cedula: '4444' }],
                     conversaciones: [{ cedula: CEL, nombre: '' }, { cedula: '4444', nombre: '', nombre_registro: 'Carla Hilo' }] });
    const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.equal(r.ok, false);
    assert.equal(r.de, 'chat');
    assert.equal(r.quien, 'Carla Hilo');
    assert.match(LAB.textoDeRevision(r), /cédula 4444, que ya tiene una conversación en tu chat \(Carla Hilo\)/);
    /* La conversación del propio 399 no frena nada. */
    const propia = nube({ nuevo: [{ telefono: CEL, cedula: '4444' }], conversaciones: [{ cedula: CEL, nombre: 'Prueba' }] });
    assert.deepEqual(await LAB.revisarCedula({ rpc: propia.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL), { ok: true, cedula: '4444' });
  });

  test('si las conversaciones no llegan (no es lista, o la nube dice que no): NO se borra', async () => {
    const rara = await LAB.revisarCedula({ rpc: nube({ conversaciones: { error: 'x' } }).rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.equal(rara.ok, false);
    assert.equal(rara.motivo, 'nube');
    assert.match(LAB.textoDeRevision(rara), /no pude revisar con qué cédula.*conversaciones/);
    const rpc = (fn) => (fn === 'chat_conversaciones' ? Promise.reject({ motivo: 'tu clave de sincronización no coincide' }) : Promise.resolve([]));
    const negada = await LAB.revisarCedula({ rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.equal(negada.ok, false);
    assert.match(LAB.textoDeRevision(negada), /tu clave de sincronización no coincide/);
    /* 23-dic-2026 — un tropiezo del programa no se pinta con sus palabras. */
    const rota = await LAB.revisarCedula({ rpc: fn => (fn === 'chat_conversaciones' ? Promise.reject(new TypeError('x is not a function')) : Promise.resolve([])), clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.equal(rota.ok, false);
    assert.doesNotMatch(LAB.textoDeRevision(rota), /is not a function/);
  });

  /* 2-dic-2026 — hasta la v174 decía «no «🧪 Borrar y repetir»: ese botón
     borra igual que este, sin revisar la cédula». Desde que ese botón revisa
     lo mismo (revisarCedulaDelCelular), eso ya no es verdad: queda el ✕. */
  test('el aviso de «no lo borro» dice cuál botón de Registrados sí (✕), sin decir que el 🧪 no revisa', () => {
    for (const r of [{ ok: false, motivo: 'ajena', cedula: '1', de: 'tu cartera', quien: 'Ana' },
                     { ok: false, motivo: 'ajena', cedula: '1', de: 'celular' },
                     { ok: false, motivo: 'tope', cedula: '1', estados: ['nuevo'] }]) {
      const t = LAB.textoDeRevision(r);
      assert.match(t, /Si quieres quitar su registro de la lista, en Registrados tócale ✕\.$/, r.motivo + '/' + r.de);
      assert.doesNotMatch(t, /sin revisar la cédula/, 'el 🧪 de Registrados ya revisa: decirlo es falso');
      assert.doesNotMatch(t, / {2}/, 'quedó un espacio doble al juntar las piezas');
    }
  });

  test('con la cédula de un cliente de la cartera: NO, y dice de quién', async () => {
    const N = nube({ nuevo: [{ telefono: '57' + CEL, cedula: '52.111.222', nombre: 'Prueba' }] });
    const ficha = c => (c === '52111222' ? { nombre: 'Ana Comparte' } : null);
    const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: ficha }, CEL);
    assert.equal(r.ok, false);
    assert.equal(r.motivo, 'ajena');
    assert.equal(r.quien, 'Ana Comparte');
    const t = LAB.textoDeRevision(r);
    assert.match(t, /^No lo borro/);
    assert.match(t, /52111222/);
    assert.match(t, /Ana Comparte/);
    assert.match(t, /chat y las solicitudes de esa cédula/);
  });

  test('con la cédula de otro registro (otro celular): NO', async () => {
    const N = nube({ nuevo: [{ telefono: CEL, cedula: '1010' }],
                     descartado: [{ telefono: '3005556666', cedula: '1010', nombre: 'Beto' }] });
    const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.equal(r.ok, false);
    assert.equal(r.de, 'otro registro');
    assert.equal(r.celular, '3005556666');
    assert.match(LAB.textoDeRevision(r), /Beto \(otro registro, celular 3005556666\)/);
  });

  test('con una cédula que no es de nadie más: sí, y la nombra', async () => {
    const N = nube({ nuevo: [{ telefono: CEL, cedula: '777' }], atendido: [{ telefono: CEL, cedula: '777' }] });
    const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.deepEqual(r, { ok: true, cedula: '777' });
  });

  test('si no se puede revisar, NO se borra: sin red, una respuesta que no es lista, o sin cartera', async () => {
    const sinRed = await LAB.revisarCedula({ rpc: nube({}, true).rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.equal(sinRed.ok, false);
    assert.match(LAB.textoDeRevision(sinRed), /no pude revisar con qué cédula/);
    const rara = await LAB.revisarCedula({ rpc: nube({ atendido: { error: 'x' } }).rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
    assert.equal(rara.ok, false);
    const ciega = await LAB.revisarCedula({ rpc: nube({ nuevo: [{ telefono: CEL, cedula: '777' }] }).rpc, clave: 'k' }, CEL);
    assert.equal(ciega.ok, false);
    assert.equal(ciega.motivo, 'cartera');
    const sinNube = await LAB.revisarCedula({ rpc: null, clave: '' }, CEL);
    assert.equal(sinNube.ok, false);
    assert.match(LAB.textoDeRevision(sinNube), /Ajustes/);
  });

  test('la base ya lo marcó (la cédula estaba en otro registro al registrarse): NO, aunque ese otro no venga en la lista', async () => {
    for (const huella of [{ cedula_repetida_al_registrarse: { momento: '2026-12-01T10:00:00Z' } },
                          '{"cedula_repetida_al_registrarse":{"momento":"2026-12-01T10:00:00Z"}}']) {
      const N = nube({ nuevo: [{ telefono: CEL, cedula: '888', huella }] });
      const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
      assert.equal(r.ok, false);
      assert.equal(r.de, 'marca');
      assert.match(LAB.textoDeRevision(r), /cédula 888, que ya estaba en el registro de otra persona/);
    }
    const sinMarca = nube({ nuevo: [{ telefono: CEL, cedula: '888', huella: { aparato: 'x' } }] });
    assert.equal((await LAB.revisarCedula({ rpc: sinMarca.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL)).ok, true);
  });

  /* listar_registros trae 200 por estado (base/supabase.sql, «limit 200»):
     con una lista llena, lo que no vino puede ser justo lo que importa. */
  describe('con una lista llena (200, el tope de la nube)', () => {
    const DIA = 24 * 3600e3;
    const ahora = Date.parse('2026-12-02T15:00:00Z');
    const llena = (masViejo) => Array.from({ length: 200 }, (_, i) => ({
      telefono: '300' + String(1000000 + i), cedula: String(5000 + i),
      creado_en: new Date(i === 199 ? masViejo : ahora - i * 60e3).toISOString() }));

    test('si el cliente de prueba se registró con cédula: NO (no se puede asegurar que no sea de nadie)', async () => {
      const N = nube({ atendido: llena(ahora - 30 * DIA), nuevo: [{ telefono: CEL, cedula: '777' }] });
      const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha, creado: ahora - 3600e3 }, CEL);
      assert.equal(r.ok, false);
      assert.equal(r.motivo, 'tope');
      assert.deepEqual(r.estados, ['atendido']);
      const t = LAB.textoDeRevision(r);
      assert.match(t, /«atendido»/);
      assert.match(t, /200 por estado/);
      assert.match(t, /cédula 777/);
    });

    test('sin registro a la vista y el cliente de prueba más nuevo que lo más viejo que vino: sí', async () => {
      const N = nube({ atendido: llena(ahora - 30 * DIA) });
      const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha, creado: ahora - 3600e3 }, CEL);
      assert.deepEqual(r, { ok: true, cedula: '' });
    });

    test('sin saber cuándo se creó, o creado en el mismo día que lo más viejo: NO (pudo quedar un registro suyo afuera)', async () => {
      const N = nube({ descartado: llena(ahora - 2 * 3600e3) });
      const sinFecha = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL);
      assert.equal(sinFecha.ok, false);
      assert.equal(sinFecha.motivo, 'tope');
      assert.match(LAB.textoDeRevision(sinFecha), /no alcanzo a ver si el cliente de prueba se registró/);
      const pegado = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha, creado: ahora - 3600e3 }, CEL);
      assert.equal(pegado.ok, false, 'el reloj de este computador puede ir adelantado: hace falta un día de holgura');
    });

    test('con 199 no es tope: se revisa normal', async () => {
      const N = nube({ atendido: llena(ahora - 30 * DIA).slice(0, 199) });
      assert.equal((await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, CEL)).ok, true);
    });
  });

  test('cuándo se creó el cliente de prueba se guarda (para el tope), y lo que no es número no', () => {
    const local = storage();
    LAB.guardarEstado(local, { celular: CEL, app: 'socio', creado: 1764680000000, clave: 'secreta-1' });
    assert.deepEqual(LAB.leerEstado(local), { celular: CEL, app: 'socio', creado: 1764680000000 });
    assert.doesNotMatch(local.getItem(LAB.LLAVE_ESTADO), /secreta/);
    local.setItem(LAB.LLAVE_ESTADO, JSON.stringify({ celular: CEL, app: 'socio', creado: 'ayer' }));
    assert.deepEqual(LAB.leerEstado(local), { celular: CEL, app: 'socio' });
    const L = sinComentarios(leer('panel/laboratorio-chat.js'));
    assert.match(L, /E\.celular = r\.celular; E\.clave = clave; E\.creado = Date\.now\(\);/, 'crear() no anota cuándo se creó');
    assert.match(L, /fichaPorLlave: fn\('fichaPorLlaveDelChat'\), creado: E\.creado \}/, 'borrar() no le pasa la fecha a la revisión');
  });

  test('con un celular que no es de prueba, ni pregunta', async () => {
    const N = nube({});
    const r = await LAB.revisarCedula({ rpc: N.rpc, clave: 'k', fichaPorLlave: sinFicha }, '3001234567');
    assert.equal(r.ok, false);
    assert.equal(N.vistas.length, 0);
  });

  test('borrar() revisa ANTES de preguntar y de borrar, y le pasa la cartera del CRM', () => {
    const L = sinComentarios(leer('panel/laboratorio-chat.js'));
    const b = L.slice(L.indexOf('function borrar()'), L.indexOf('return {', L.indexOf('function borrar()')));
    const rev = b.indexOf('revisarCedula('), conf = b.indexOf('confirm('), borra = b.indexOf('borrarTodo(');
    assert.ok(rev > 0 && conf > rev && borra > conf, 'el orden no es revisar → preguntar → borrar');
    assert.match(b, /fichaPorLlave: fn\('fichaPorLlaveDelChat'\)/);
    assert.match(b, /antes: fn\('borrarPensionAntes'\)/);
    /* El CRM las tiene como funciones de verdad (cuelgan de window). */
    const CRM = leer('panel/crm.html');
    assert.match(CRM, /\nfunction fichaPorLlaveDelChat\(/);
    assert.match(CRM, /\nfunction borrarPensionAntes\(/);
  });
});

/* Segunda vuelta de la revisión (2-dic-2026) — EL BOTÓN DE VERDAD. Entre la
   pregunta y el borrado pasa lo que tarde Joan en leer, y en ese rato puede
   llegar un registro del cliente de prueba (play/ no aborta su envío cuando
   se cansa de esperar). borrar() vuelve a mirar justo antes y, después,
   compara con la cédula que la base dice que usó. Se corre panel/
   laboratorio-chat.js entero en un contexto con un DOM y una nube de mentira:
   abrir() con la caja ya puesta solo lee el estado guardado, como al volver a
   tocar «🧪 Probar el chat». */
describe('«Borrar todo lo de prueba», el botón de verdad', () => {
  const CEL = '3991234567';
  /* `registros(vuelta)`: lo que contesta listar_registros('nuevo') antes de la
     pregunta (0) y después (1). `usada`: la cédula que la base dice que usó. */
  function montar(o) {
    const local = storage({ [LAB.LLAVE_ESTADO]: JSON.stringify({ celular: CEL, app: 'socio', creado: Date.parse('2026-12-01T12:00:00Z') }),
                            joan_socios_v1: 'LA-CARTERA' });
    const els = {};
    const el = id => (els[id] = els[id] || { id, innerHTML: '', textContent: '', hidden: true, className: '',
      style: {}, scrollIntoView() {}, appendChild() {}, setAttribute() {}, addEventListener() {}, remove() {} });
    const preguntas = [], vistas = [];
    /* B.conversaciones: lo que contesta chat_conversaciones (se puede poner
       después de montar, antes de borrar). */
    const B = { conversaciones: null };
    const ctx = {
      localStorage: local, sessionStorage: storage(),
      document: { getElementById: el, createElement: t => el('nuevo-' + t) },
      location: { href: 'https://tugarantia.net/panel/crm.html' },
      URL, setTimeout, clearTimeout, console,
      fetch: () => new Promise(() => {}),
      confirm: t => { preguntas.push(t); return o.responde !== false; },
      sbCfg: () => ({ url: 'https://prueba.supabase.co', anon: 'a', clave: 'k' }),
      fichaPorLlaveDelChat: () => null,
      rpc: (fn, cuerpo) => {
        vistas.push(fn);
        if (fn === 'listar_registros') return Promise.resolve(cuerpo.p_estado === 'nuevo' ? o.registros(preguntas.length) : []);
        if (fn === 'chat_conversaciones') return Promise.resolve(B.conversaciones || []);
        if (fn === 'borrar_cuenta_de_pruebas') {
          return Promise.resolve({ ok: true, celular: CEL, cedula: o.usada || '', cuenta: 1, fotos: 0, registros: 1, solicitudes: 0, mensajes: 2 });
        }
        return Promise.reject(new Error('no esperaba ' + fn));
      }
    };
    ctx.window = ctx; ctx.self = ctx;
    vm.createContext(ctx);
    vm.runInContext(leer('panel/laboratorio-chat.js'), ctx);
    el('v-mensajes'); el('labChat');
    el('gate').style.display = o.puerta ? '' : 'none';   // la puerta del CRM: abierta, salvo que se diga
    ctx.LaboratorioChat.abrir();
    return Object.assign(B, { L: ctx.LaboratorioChat, els, preguntas, vistas, local,
             aviso: () => els.labAviso.innerHTML, ambar: () => /lab-ambar/.test(els.labAviso.className) });
  }
  const reg = cedula => [{ id: 1, telefono: CEL, cedula, creado_en: '2026-12-02T10:00:00Z' }];

  test('con la puerta del CRM puesta no abre: ni pinta, ni mira la nube', () => {
    const B = montar({ puerta: true, registros: () => reg('777') });
    assert.equal('labCtl' in B.els, false, 'armó el laboratorio con la puerta puesta');
    assert.deepEqual(B.vistas, []);
  });

  test('sin cambios: revisa, pregunta, vuelve a mirar y borra; el aviso es el de siempre', async () => {
    const B = montar({ registros: () => reg('777'), usada: '777' });
    await B.L.borrar();
    assert.equal(B.preguntas.length, 1);
    assert.match(B.preguntas[0], /cédula 777/);
    const i = B.vistas.indexOf('borrar_cuenta_de_pruebas');
    assert.ok(i > 0, 'no borró');
    assert.equal(B.vistas.slice(0, i).filter(f => f === 'chat_conversaciones').length, 2, 'no volvió a mirar antes de borrar');
    assert.match(B.aviso(), /^Borrado\. Se fueron: cuenta sí · mensajes del chat 2/);
    assert.doesNotMatch(B.aviso(), /OJO/);
    assert.equal(B.ambar(), false);
    assert.equal(B.local.getItem('joan_socios_v1'), 'LA-CARTERA', 'tocó la cartera de Joan');
    assert.equal(B.local.getItem(LAB.LLAVE_ESTADO), null, 'el estado del laboratorio se quedó');
  });

  test('si mientras Joan leía llegó un registro con OTRA cédula: no borra, y lo dice', async () => {
    const B = montar({ registros: v => (v === 0 ? [] : reg('52111222')) });
    await B.L.borrar();
    assert.equal(B.preguntas.length, 1);
    assert.match(B.preguntas[0], /cuelga del número 3991234567/, 'la pregunta no fue la de «sin cédula»');
    assert.ok(!B.vistas.includes('borrar_cuenta_de_pruebas'), 'borró con una cédula que Joan no vio');
    assert.match(B.aviso(), /No lo borro: mientras te preguntaba cambió el registro.*52111222/);
    assert.equal(B.ambar(), true);
    assert.notEqual(B.local.getItem(LAB.LLAVE_ESTADO), null, 'sin borrar, el cliente de prueba debe seguir a mano');
  });

  test('si la segunda mirada encuentra la cédula de alguien: no borra', async () => {
    const B = montar({ registros: v => (v === 0 ? reg('777') : reg('3001234567')) });
    await B.L.borrar();
    assert.ok(!B.vistas.includes('borrar_cuenta_de_pruebas'));
    assert.match(B.aviso(), /forma de celular/);
  });

  test('si la base dice que borró con otra cédula: lo dice en ámbar, con las cifras', async () => {
    const B = montar({ registros: () => reg('777'), usada: '52111222' });
    await B.L.borrar();
    assert.match(B.aviso(), /^Borrado\./);
    assert.match(B.aviso(), /OJO: para borrar, la nube usó la cédula 52111222, que no es la que revisé/);
    assert.equal(B.ambar(), true);
  });

  test('si la base usó el mismo 399 (con o sin 57): nada de OJO', async () => {
    for (const usada of [CEL, '57' + CEL]) {
      const B = montar({ registros: () => [], usada });
      await B.L.borrar();
      assert.match(B.aviso(), /^Borrado\./);
      assert.doesNotMatch(B.aviso(), /OJO/, usada);
    }
  });

  test('si Joan dice que no: ni vuelve a mirar ni borra', async () => {
    const B = montar({ registros: () => reg('777'), responde: false });
    await B.L.borrar();
    assert.equal(B.vistas.filter(f => f === 'chat_conversaciones').length, 1);
    assert.ok(!B.vistas.includes('borrar_cuenta_de_pruebas'));
  });

  /* Tercera vuelta — antes de la pregunta van cuatro consultas y en pantalla
     solo dice «reviso…»: un segundo toque lanzaba otro borrado, que llegaba
     de último con todo en cero y tapaba el resultado de verdad. */
  test('un segundo toque mientras borra no lanza otro borrado; al terminar, el botón vuelve a servir', async () => {
    const B = montar({ registros: () => reg('777'), usada: '777' });
    await Promise.all([B.L.borrar(), B.L.borrar()]);
    assert.equal(B.preguntas.length, 1, 'salieron dos preguntas');
    assert.equal(B.vistas.filter(f => f === 'borrar_cuenta_de_pruebas').length, 1, 'borró dos veces');
    assert.match(B.aviso(), /^Borrado\. Se fueron: cuenta sí · mensajes del chat 2/, 'el segundo tapó el resultado');
    /* Con «no» a la pregunta también se suelta. */
    const N = montar({ registros: () => reg('777'), responde: false });
    await N.L.borrar();
    await N.L.borrar();
    assert.equal(N.preguntas.length, 2, 'después de un «no», el botón quedó muerto');
  });

  /* Tercera vuelta — si Joan le hizo al 399 una ficha en su cartera, su chat
     cuelga de '0' + el celular, o de la cédula de esa ficha: la base no lo
     borra. Se dice antes y después, y a dónde ir. */
  test('lo que este botón no alcanza (el chat bajo otra llave) se dice en la pregunta y al final', async () => {
    const B = montar({ registros: () => [], usada: '' });
    B.conversaciones = [{ cedula: '0' + CEL, nombre: '', celular: '' }, { cedula: '1098', nombre: 'Prueba Ficha', celular: CEL },
                        { cedula: CEL, nombre: '' }, { cedula: '52111222', nombre: 'Ana', celular: '3005556666' }];
    await B.L.borrar();
    /* Cuarta vuelta — como salen en la lista de 💬 Chat (el nombre de la
       ficha; el hilo '0' por el número sin el 0), no por su llave, y en
       plural: con «ábrela», Joan borraba solo la fila que reconocía. */
    const dos = new RegExp('quedan 2 conversaciones suyas que este botón no alcanza \\(por la ficha que le hiciste en tu ' +
      'cartera con este celular\\): la del número ' + CEL + ' que sale «sin juntar» y «Prueba Ficha»\\.');
    assert.match(B.preguntas[0], dos);
    assert.match(B.preguntas[0], /ábrelas en 💬 Chat una por una y toca «🗑 Borrar la conversación» en cada una/);
    assert.doesNotMatch(B.preguntas[0], new RegExp('0' + CEL + '|1098'), 'nombra las conversaciones por su llave interna');
    assert.match(B.aviso(), /^Borrado\./);
    assert.match(B.aviso(), dos);
    assert.equal(B.ambar(), true, 'lo que quedó no se dice en ámbar');
    /* Una sola: en singular. Y sin nombre ni llave '0', como la pinta quienEs. */
    const U = montar({ registros: () => [], usada: '' });
    U.conversaciones = [{ cedula: '1098', nombre: '', celular: CEL }];
    await U.L.borrar();
    assert.match(U.preguntas[0], /queda una conversación suya que este botón no alcanza .*: «Socio nuevo · 1098»\. .*ábrela en 💬 Chat/);
    /* El nombre lo escribió alguien: en el aviso va escapado. */
    const X = montar({ registros: () => [], usada: '' });
    X.conversaciones = [{ cedula: '1098', nombre: 'Ficha <b>de</b> prueba', celular: CEL }];
    await X.L.borrar();
    assert.match(X.aviso(), /«Ficha &lt;b&gt;de&lt;\/b&gt; prueba»/);
    /* Sin nada aparte, ni una palabra. */
    const L = montar({ registros: () => [], usada: '' });
    await L.L.borrar();
    assert.doesNotMatch(L.preguntas[0], /este botón no alcanza/);
    assert.doesNotMatch(L.aviso(), /este botón no alcanza/);
  });

  test('la pregunta dice qué revisó y qué no: la cartera de ESTE computador, y que las solicitudes no', async () => {
    const B = montar({ registros: () => reg('777'), responde: false });
    await B.L.borrar();
    assert.match(B.preguntas[0], /No la encontré en la cartera de este computador, ni en tus conversaciones, ni en otro registro/);
    assert.match(B.preguntas[0], /sus solicitudes no las alcanzo a revisar/);
    assert.match(B.preguntas[0], /Si no es una cédula que inventaste tú, no lo borres/);
  });

  /* La cámara del registro de play/ no lee la cédula dentro del laboratorio
     (Tesseract arma sus rutas con location.href, y en un srcdoc no sirve). */
  test('el aviso de la cámara sale debajo del celular solo con play/, sin tapar el aviso de arriba', () => {
    const B = montar({ registros: () => [] });
    B.L.cambiarApp('play');
    assert.equal(B.els.labIzqPie.hidden, false);
    assert.match(B.els.labIzqPie.textContent, /la cámara no alcanza a leer las letras de la cédula/);
    assert.match(B.aviso(), /Cambié la app/, 'el aviso de la cámara tapó el de arriba');
    B.L.cambiarApp('socio');
    assert.equal(B.els.labIzqPie.hidden, true);
    assert.equal(B.els.labIzqPie.textContent, '');
  });
});

/* Segunda vuelta de la revisión — cualquier respuesta que no fuera 200 decía
   «no está en el sitio», también un 503 pasajero de GitHub Pages. */
describe('«No pude traer la app»: qué falló, dicho como es', () => {
  test('404 es «no está»; otro número, «el sitio falló»; sin número, el internet', () => {
    assert.match(LAB.textoDeFalloAlTraer({ http: 404 }, true), /^Esa página no está en el sitio\..*para volver a la app\.$/);
    assert.doesNotMatch(LAB.textoDeFalloAlTraer({ http: 404 }, false), /para volver/);
    const t503 = LAB.textoDeFalloAlTraer({ http: 503 }, true);
    assert.match(t503, /El sitio falló un momento\. Toca/);
    assert.doesNotMatch(t503, /no está/);
    assert.match(LAB.textoDeFalloAlTraer(new Error('Failed to fetch'), true), /^Revisa el internet/);
    assert.match(LAB.textoDeFalloAlTraer(null, false), /^Revisa el internet/);
  });
});

/* 2-dic-2026 (revisión de la v174) — el guardián escuchaba en captura: corría
   ANTES que el onclick de la app y tomaba «Salir» (<a href="#" onclick=
   "salir();return false">) por otra página. Ahora escucha después. */
describe('los enlaces de la app de prueba', () => {
  function celular(pagina) {
    const oyentes = [], navOyentes = [], navegados = [];
    const win = {
      localStorage: storage(), sessionStorage: storage(), indexedDB: null, URL,
      history: { replaceState() {} },
      location: { hash: '' },
      parent: { LaboratorioChat: { navegar: u => navegados.push(u) } },
      addEventListener: (t, f, captura) => { if (t === 'click') oyentes.push({ f, captura }); },
      navigation: { addEventListener: (t, f) => { if (t === 'navigate') navOyentes.push(f); } },
      document: {
        baseURI: pagina.slice(0, pagina.lastIndexOf('/') + 1),
        documentElement: { getAttribute: n => (n === 'data-lab-pagina' ? pagina : null) }
      }
    };
    win.window = win;
    LAB.instalar(win, LAB.PREFIJO, LAB.almacenConPrefijo, '');
    const clic = (href, o) => {
      const a = { tagName: 'A', parentNode: null,
                  getAttribute: n => (n === 'href' ? href : ((o && o.atributos && o.atributos[n]) || null)) };
      const ev = { target: a, button: 0, defaultPrevented: !!(o && o.laAppDecidio),
                   preventDefault() { this.defaultPrevented = true; } };
      oyentes.forEach(x => x.f(ev));
      return ev;
    };
    const ir = (url, o) => {
      const ev = Object.assign({ cancelable: true, downloadRequest: null, destination: { url, sameDocument: false },
                                 frenada: false, preventDefault() { this.frenada = true; } }, o || {});
      navOyentes.forEach(f => f(ev));
      return ev;
    };
    return { win, clic, ir, navegados, oyentes };
  }
  const SOCIO = 'https://tugarantia.net/app/socio.html';

  test('escucha DESPUÉS de la app (burbuja), no antes', () => {
    const C = celular(SOCIO);
    assert.equal(C.oyentes.length, 1);
    assert.equal(C.oyentes[0].captura, false, 'volvió a escuchar en captura: corre antes que el onclick de la app');
  });

  test('«Salir» (href="#" con return false): la app decide, y el laboratorio no la saca', () => {
    const C = celular(SOCIO);
    C.clic('#', { laAppDecidio: true });
    assert.deepEqual(C.navegados, [], 'pidió otra página: la app de prueba se recargaba antes de salir');
    assert.equal(C.win.location.hash, '');
  });

  test('un # sin dueño se queda en la página (no va a la carpeta /app/, que no existe)', () => {
    const C = celular(SOCIO);
    const vacio = C.clic('#');
    assert.equal(vacio.defaultPrevented, true, 'el navegador iría a /app/#');
    assert.deepEqual(C.navegados, []);
    C.clic('#perfil');
    assert.equal(C.win.location.hash, '#perfil');
    C.clic('socio.html#chat');
    assert.equal(C.win.location.hash, '#chat');
    assert.deepEqual(C.navegados, []);
  });

  test('otra página del sitio la trae el laboratorio; otro sitio y otra pestaña salen como siempre', () => {
    const C = celular(SOCIO);
    assert.equal(C.clic('../play/#registro').defaultPrevented, true);
    assert.deepEqual(C.navegados, ['https://tugarantia.net/play/#registro']);
    assert.equal(C.clic('https://wa.me/573001234567').defaultPrevented, false);
    assert.equal(C.clic('../play/', { atributos: { target: '_blank' } }).defaultPrevented, false);
    assert.equal(C.navegados.length, 1);
  });

  test('en play/, la carpeta ES la página', () => {
    const C = celular('https://tugarantia.net/play/index.html');
    C.clic('./#chat');
    assert.equal(C.win.location.hash, '#chat');
    assert.deepEqual(C.navegados, []);
  });

  test('lo que no es un enlace (location.href = …) también se ataja, con la Navigation API', () => {
    const C = celular(SOCIO);
    const a = C.ir('https://tugarantia.net/play/#registro');
    assert.equal(a.frenada, true, 'pedirDesdeLaApp sacaría la app del laboratorio');
    assert.deepEqual(C.navegados, ['https://tugarantia.net/play/#registro']);
    /* Lo del mismo documento, recargar el srcdoc, otro sitio y lo que no se
       puede frenar siguen su camino. */
    assert.equal(C.ir('https://tugarantia.net/app/socio.html#x', { destination: { url: 'https://tugarantia.net/app/socio.html#x', sameDocument: true } }).frenada, false);
    assert.equal(C.ir('about:srcdoc').frenada, false);
    assert.equal(C.ir('https://wa.me/57300').frenada, false);
    assert.equal(C.ir('https://tugarantia.net/play/', { cancelable: false }).frenada, false);
    /* Un # que se escapó hacia la carpeta: se queda aquí. */
    assert.equal(C.ir('https://tugarantia.net/app/#perfil').frenada, true);
    assert.equal(C.win.location.hash, '#perfil');
    assert.equal(C.navegados.length, 1);
  });
});

/* 2-dic-2026 (revisión de la v174) — con la sesión de la nube del Panel,
   espejo.html bajaba la nube entera a este computador, en el cajón donde el
   CRM guarda la cartera. En el laboratorio, «Tu celular» no la ve. */
describe('«Tu celular» no ve la sesión de la nube del Panel', () => {
  const SESION = JSON.stringify({ access_token: 'de-joan', refresh_token: 'r', expira_en: Date.now() + 3600e3 });
  const CONFIG = JSON.stringify({ url: 'https://x.supabase.co', anon: 'anon', clave: 'k' });

  test('la sesión ni se lee, ni se escribe, ni se borra; lo demás pasa tal cual', () => {
    const real = storage({ joan_panel_sesion: SESION, joan_socios_sb: CONFIG, joan_socios_v1: 'CARTERA' });
    const a = LAB.almacenSinLlaves(real, LAB.LLAVES_QUE_TU_CELULAR_NO_VE);
    assert.equal(a.getItem('joan_panel_sesion'), null);
    a.setItem('joan_panel_sesion', 'OTRA'); a.removeItem('joan_panel_sesion');
    assert.equal(real.getItem('joan_panel_sesion'), SESION);
    a.setItem('joan_panel_espejo_ui', '{}');
    assert.equal(real.getItem('joan_panel_espejo_ui'), '{}', 'lo de espejo no pasó al almacenamiento de verdad');
    assert.equal(a.getItem('joan_socios_sb'), CONFIG);
    const llaves = Array.from({ length: a.length }, (_, i) => a.key(i));
    assert.deepEqual(llaves.sort(), ['joan_panel_espejo_ui', 'joan_socios_sb', 'joan_socios_v1']);
    a.clear();
    assert.deepEqual(real.obj(), { joan_panel_sesion: SESION });
  });

  test('espejo.html de verdad: el guión va antes que su primer guión, con su <base>', () => {
    const url = 'https://tugarantia.net/panel/espejo.html';
    const h = LAB.armarTuCelular(leer('panel/espejo.html'), url);
    const lab = h.indexOf('laboratorio del chat, tu celular');
    const primero = h.indexOf('<script');
    assert.ok(lab > 0, 'no se metió el guión');
    assert.equal(h.lastIndexOf('<script', lab), primero, 'otro guión de espejo corre antes que el del laboratorio');
    assert.ok(h.indexOf('<base href="https://tugarantia.net/panel/">') > 0 && h.indexOf('<base') < primero);
  });

  test('con el guión, panel/nube.js no se ve conectado (no baja la nube); sin él, sí', () => {
    const NUBE_JS = leer('panel/nube.js');
    function arrancar(conGuion) {
      const real = storage({ joan_panel_sesion: SESION, joan_socios_sb: CONFIG });
      const ctx = { localStorage: real, console, Date, JSON, Math };
      ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
      vm.createContext(ctx);
      if (conGuion) vm.runInContext(LAB.guionDeTuCelular().replace(/^<script>/, '').replace(/<\/script>$/, ''), ctx);
      vm.runInContext(NUBE_JS, ctx);
      return { conectado: vm.runInContext('NubeTuGarantia.conectado()', ctx), real };
    }
    assert.equal(arrancar(false).conectado, true, 'el control no sirve: sin el guión tendría que verse conectado');
    const con = arrancar(true);
    assert.equal(con.conectado, false, 'espejo vería la sesión y bajaría la nube entera');
    assert.equal(con.real.getItem('joan_panel_sesion'), SESION, 'tocó la sesión de verdad');
  });
});

describe('la marca PRUEBA en la lista del CRM', () => {
  const conv = (cedula, extra) => Object.assign({ cedula, nombre: '', celular: '', ultimo: 'hola',
    ultimo_de: 'socio', ultimo_en: '2026-11-20T10:00:00-05:00', sin_leer: 1 }, extra || {});
  function pintar(o) {
    const P = abrirPanel(o || {});
    P.almacen.joan_socios_sb = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: 'clave-joan' });
    const convs = [conv('3991234567'), conv('3001234567'), conv('03997654321'), conv('52111222', { nombre: 'Ana' })];
    P.ev('_convs = ' + JSON.stringify(convs) + '; _convsEstado = "ok"; renderMensajes();');
    return P.elems.chBandeja.innerHTML;
  }
  const filas = h => h.split('<button').slice(1);

  test('sale en los 399 y en ninguno más', () => {
    const h = pintar();
    const f = filas(h);
    assert.equal(f.length, 4);
    const marcadas = f.filter(x => /lab-prueba/.test(x)).map(x => (/\('(\d+)'\)/.exec(x) || [])[1]);
    assert.deepEqual(marcadas.sort(), ['03997654321', '3991234567']);
  });

  test('sin el archivo del laboratorio, la lista sale igual, sin la marca', () => {
    const h = pintar({ sinLabChat: true });
    assert.equal(filas(h).length, 4);
    assert.doesNotMatch(h, /lab-prueba/);
  });

  test('marcarPrueba no toca nada más del renglón', () => {
    const fila = '<button type="button" class="ch-conv" onclick="abrirConversacion(\'3991234567\')"><span class="ch-conv-quien">Socio nuevo · 3991234567</span></button>';
    const h = LAB.marcarPrueba(fila);
    assert.equal(h.replace(/<span class="lab-prueba"[^>]*>PRUEBA<\/span> /, ''), fila);
  });
});

describe('los enganches', () => {
  const CRM = sinComentarios(leer('panel/crm.html'));
  /* 2-dic-2026 — con ?v= y la firma de llegada desde que «🧪 Borrar y
     repetir» revisa la cédula con este archivo: que el número sea el de CACHE
     lo vigila la-pagina-nueva-no-corre-con-un-js-viejo.test.js. */
  test('crm.html carga el archivo (con ?v= y firma) y tiene el botón en 💬 Chat', () => {
    assert.match(CRM, /<script src="laboratorio-chat\.js\?v=\d+"><\/script>/);
    const L = leer('panel/laboratorio-chat.js');
    const firma = L.indexOf('(window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1;');
    assert.ok(firma > 0 && firma < L.indexOf('(function (raiz, fabrica)'), 'la firma de llegada va antes del módulo');
    const vista = CRM.slice(CRM.indexOf('id="v-mensajes"'), CRM.indexOf('id="chTarjetas"'));
    assert.match(vista, /LaboratorioChat\.abrir\(\)[^>]*>🧪 Probar el chat</, 'el botón no está en la pestaña Chat');
    assert.match(vista, /:alert\('Esta parte no cargó\. Recarga la página/, 'si no llegó esa parte, el botón no diría nada');
  });
  test('sw.js lo precarga', () => {
    const SW = leer('sw.js');
    const arch = SW.slice(SW.indexOf('const ARCHIVOS'), SW.indexOf('];', SW.indexOf('const ARCHIVOS')));
    assert.match(arch, /'panel\/laboratorio-chat\.js\?v=\d+'/);
  });
  test('el laboratorio no guarda contraseñas ni escribe en las llaves de verdad', () => {
    const L = sinComentarios(leer('panel/laboratorio-chat.js'));
    assert.doesNotMatch(L, /setItem\(\s*['"](socio_cuenta|socio_sesion|play_sesion|joan_socios_v1|joan_socios_sb)/);
    /* Tres setItem, y ninguno más: el del almacén con prefijo (todo lo del
       cliente de prueba cae en lab:cliente:), el del almacén de «Tu celular»
       (lo de espejo.html, que pasa tal cual salvo la sesión de la nube, ver
       «Tu celular» arriba) y el del estado (celular y app). */
    const setItems = (L.match(/\.setItem\(/g) || []).length;
    assert.equal(setItems, 3, 'apareció otro setItem: ¿qué guarda?');
  });
  /* Segunda vuelta de la revisión — la nota decía que contestar desde «Tu
     celular» «no pasa por el horario de la Ley 2300 (ese horario solo frena a
     tu equipo)». Falso: la ley le aplica a Joan en persona, y el CRM lo frena
     a él también en Cobranzas. Lo que pasa es que al chat de espejo.html le
     falta ese candado. */
  test('la nota no le dice a Joan que la Ley 2300 no le aplica', () => {
    const L = leer('panel/laboratorio-chat.js');
    const nota = L.slice(L.indexOf('<p class="lab-nota">'), L.indexOf('</p>', L.indexOf('<p class="lab-nota">')));
    assert.ok(nota.length > 100, 'no encontré la nota');
    assert.doesNotMatch(nota, /solo frena a tu equipo|no pasa por el horario/);
    assert.match(nota, /la Ley 2300 te aplica a ti/);
    assert.match(nota, /le falta el candado/);
  });
  /* Tercera vuelta — la nota prometía «si es de alguien más, no borra», y la
     revisión no ve las solicitudes de esa cédula ni la cartera de otro
     computador. Dice lo que mira y lo que no. */
  test('la nota dice qué revisa «Borrar todo» y qué no, sin prometer más', () => {
    const L = leer('panel/laboratorio-chat.js');
    /* El texto unido, como lo lee Joan: sin los «' +» con que el código lo parte en renglones. */
    const nota = L.slice(L.indexOf('<p class="lab-nota">'), L.indexOf('</p>', L.indexOf('<p class="lab-nota">')))
      .replace(/'\s*\+\s*'/g, '');
    assert.doesNotMatch(nota, /si es de alguien más, no borra/);
    assert.match(nota, /la cartera de este computador, en tus conversaciones o en otro registro/);
    assert.match(nota, /Las solicitudes de esa cédula no las alcanza a mirar: regístralo con una cédula inventada/);
    /* Cuarta vuelta — con una ficha de ese número, su chat se muda a la
       ficha (la subida del CRM) o cae en '0' + el celular: la base no lo
       borra, y la nota lo prometía sin condición. */
    assert.match(nota, /Si le hiciste una ficha en tu cartera con su número, su chat puede quedar colgando de esa ficha, y eso no lo alcanza/);
  });
});
