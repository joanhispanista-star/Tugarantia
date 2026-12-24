'use strict';
/* ===========================================================================
 * LO QUE EL TELÉFONO NO GUARDA PARA USAR SIN SEÑAL — 24 de diciembre de 2026
 *
 * sw.js deja una copia del sitio en el aparato. Una copia no pide contraseña: aquí se
 * corre el archivo de verdad, con un navegador de mentira, y se mira que nada de la nube
 * (datos, fotos, sesiones) pase por esa copia, y que tampoco quede guardada una página de
 * error como si fuera la buena.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const SITIO = 'https://tugarantia.net/';
const NUBE = /connect-src[^;]*?(https:\/\/[a-z0-9]+\.supabase\.co)/.exec(fs.readFileSync(path.join(RAIZ, 'app', 'socio.html'), 'utf8'))[1];

function arrancar(red) {
  const guardado = new Map(), oyentes = {}, salieron = [];
  const cual = r => (typeof r === 'string' ? new URL(r, SITIO).href : r.url);
  const cajon = { put: (r, x) => { guardado.set(cual(r), x); return Promise.resolve(); }, add: () => Promise.resolve() };
  const caches = { open: () => Promise.resolve(cajon), keys: () => Promise.resolve([]),
    match: r => Promise.resolve(guardado.has(cual(r)) ? guardado.get(cual(r)).clone() : undefined) };
  const self = { location: new URL(SITIO + 'sw.js'), addEventListener: (t, f) => { oyentes[t] = f; },
    skipWaiting: () => Promise.resolve(), clients: { claim: () => Promise.resolve() } };
  const ctx = vm.createContext({ self, caches, Request, Response, URL, Promise, Set, Map, console,
    fetch: r => { salieron.push(cual(r)); return red ? red(r) : Promise.reject(new TypeError('sin señal')); } });
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8') + ';self.ARCHIVOS = ARCHIVOS;', ctx, { filename: 'sw.js' });
  /* Lo que contesta el service worker, o undefined si dejó pasar el pedido sin tocarlo. */
  const pedir = async (u, op) => {
    const o = Object.assign({}, op), modo = o.mode; delete o.mode;
    const req = new Request(new URL(u, SITIO).href, o);
    if (modo) Object.defineProperty(req, 'mode', { value: modo });
    let p;
    oyentes.fetch({ request: req, respondWith: x => { p = x; } });
    if (!p) return undefined;
    const r = await p;
    await new Promise(z => setTimeout(z, 5));   // lo que se guarda va por detrás de la respuesta
    return r;
  };
  return { pedir, guardado, salieron, ARCHIVOS: self.ARCHIVOS, sinSenal: () => { red = null; } };
}
const llega = (cuerpo, estado) => () => Promise.resolve(new Response(cuerpo, { status: estado || 200 }));

describe('nada de la nube pasa por la copia del teléfono', () => {
  const DE_LA_NUBE = [
    '/rest/v1/rpc/mi_cuenta', '/rest/v1/socios?select=*', '/auth/v1/token?grant_type=refresh_token', '/auth/v1/user',
    '/storage/v1/object/sign/registros/selfie.jpg?token=abc', '/storage/v1/object/registros/cedula.png', '/functions/v1/painita-foto', '/functions/v1/tumipay'
  ].map(r => NUBE + r);

  test('ni los datos, ni las sesiones, ni las fotos: el service worker ni los toca', async () => {
    const W = arrancar(llega('{"cedula":"52123456"}'));
    for (const u of DE_LA_NUBE) assert.equal(await W.pedir(u, { headers: { Authorization: 'Bearer x' } }), undefined, u);
    assert.equal(W.guardado.size, 0);
    assert.deepEqual(W.salieron, [], 'los pidió él: así los podría leer');
  });

  test('lo que se manda (POST, PUT) tampoco, ni al propio sitio', async () => {
    const W = arrancar(llega('ok'));
    for (const u of ['play/', 'app/socio.html', NUBE + '/auth/v1/signup']) {
      for (const method of ['POST', 'PUT']) assert.equal(await W.pedir(u, { method, body: '{"password":"x"}' }), undefined, method + ' ' + u);
    }
    assert.equal(W.guardado.size, 0);
  });

  test('en la lista de lo que se guarda solo hay archivos del sitio: ni la nube, ni pruebas, ni la base, ni notas', () => {
    const A = arrancar().ARCHIVOS;
    assert.ok(A.length > 100);
    A.forEach(f => {
      assert.equal(new URL(f, SITIO).origin, new URL(SITIO).origin, f);
      assert.doesNotMatch(f, /^\/(pruebas|base|supabase|herramientas|android|\.)|\.(md|sql|ts|test\.js)(\?|$)/, f);
      const r = f.split('?')[0].replace(/^\//, '');
      assert.ok(fs.existsSync(path.join(RAIZ, r === '' || /\/$/.test(r) ? r + 'index.html' : r)), f + ' no existe');
    });
  });

  test('las páginas del panel que se guardan son la cáscara: no traen datos de nadie adentro', () => {
    /* Los datos viven en el almacén del navegador o en la nube; el archivo es el mismo para todos. */
    arrancar().ARCHIVOS.filter(f => /^\/panel\/.*\.html/.test(f)).forEach(f => {
      const t = fs.readFileSync(path.join(RAIZ, f.split('?')[0].slice(1)), 'utf8');
      assert.doesNotMatch(t, /eyJ[\w-]{20,}\.[\w-]{20,}|service_role\s*['"]?\s*[:=]\s*['"][\w.-]{20,}|sb_secret_\w{8,}/, f + ' trae una llave adentro');
    });
  });
});

describe('una página de error no se guarda como si fuera la buena', () => {
  for (const [que, ruta, op] of [['una página', 'play/index.html', { mode: 'navigate' }], ['un .js', 'app/cuenta.js?v=1', {}], ['una imagen', 'medios/moneda.webp', {}]]) {
    test(que + ': el 503 pasa de largo, y sin señal sigue la copia buena de antes', async () => {
      const W = arrancar(llega('la buena'));
      await W.pedir(ruta, op);
      assert.equal(await W.guardado.get(SITIO + ruta).clone().text(), 'la buena');
      const M = arrancar(llega('Service Unavailable', 503));
      const r = await M.pedir(ruta, op);
      assert.equal(r.status, 503, 'se le escondió a la página que hubo un error');
      assert.equal(M.guardado.size, 0, 'guardó el error');
    });
  }

  test('la copia buena sobrevive a un 404 que llegue después', async () => {
    let estado = 200;
    const W = arrancar(() => Promise.resolve(new Response(estado === 200 ? 'la buena' : 'no está', { status: estado })));
    await W.pedir('app/socio.html', { mode: 'navigate' });
    estado = 404;
    assert.equal((await W.pedir('app/socio.html', { mode: 'navigate' })).status, 404);
    W.sinSenal();
    assert.equal(await (await W.pedir('app/socio.html', { mode: 'navigate' })).text(), 'la buena');
  });
});
