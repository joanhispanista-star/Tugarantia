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
      antes: () => Promise.reject(new Error('sin red')) }, '3991234567');
    assert.equal(r.ok, true);
    assert.equal(N.vistas.length, 1);
    assert.match(LAB.lineaPension(r.pension), /NO se borró \(sin red\)/);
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
  test('crm.html carga el archivo y tiene el botón en 💬 Chat', () => {
    assert.match(CRM, /<script src="laboratorio-chat\.js"><\/script>/);
    const vista = CRM.slice(CRM.indexOf('id="v-mensajes"'), CRM.indexOf('id="chTarjetas"'));
    assert.match(vista, /LaboratorioChat\.abrir\(\)[^>]*>🧪 Probar el chat</, 'el botón no está en la pestaña Chat');
    assert.match(vista, /No cargó panel\/laboratorio-chat\.js/, 'sin el archivo, el botón no diría nada');
  });
  test('sw.js lo precarga', () => {
    const SW = leer('sw.js');
    const arch = SW.slice(SW.indexOf('const ARCHIVOS'), SW.indexOf('];', SW.indexOf('const ARCHIVOS')));
    assert.match(arch, /'panel\/laboratorio-chat\.js'/);
  });
  test('el laboratorio no guarda contraseñas ni escribe en las llaves de verdad', () => {
    const L = sinComentarios(leer('panel/laboratorio-chat.js'));
    assert.doesNotMatch(L, /setItem\(\s*['"](socio_cuenta|socio_sesion|play_sesion|joan_socios_v1|joan_socios_sb)/);
    /* El único setItem del archivo fuera del almacén con prefijo es el del
       estado (celular y app). */
    const setItems = (L.match(/\.setItem\(/g) || []).length;
    assert.equal(setItems, 2, 'apareció otro setItem: ¿qué guarda?');
  });
});
