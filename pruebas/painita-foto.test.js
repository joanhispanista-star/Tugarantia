/* ============================================================================
 * LAS FOTOS DE PAINITA, DE A UNA Y DETRÁS DE LA CLAVE — 22 de diciembre de 2026
 *
 *   node --test pruebas/painita-foto.test.js
 *
 * supabase/functions/painita-foto/nucleo.mjs entera, contra una base y un
 * depósito de mentira. Que la base de verdad conteste lo que aquí se da por
 * cierto lo prueba pruebas/painita-postgres.test.js.
 *
 * Son caras y cédulas de personas. Lo que tiene que aguantar:
 *   · sin la clave ni la sesión de Joan no sale ni una, ni se sabe si existe;
 *   · nunca contesta un enlace: contesta la foto, y nadie la guarda en el camino;
 *   · lo que no es una foto no entra ni sale;
 *   · ni la clave, ni un celular, ni la llave del servidor van en una dirección
 *     o en una respuesta.
 *
 * Las «fotos» de aquí son bytes inventados.
 * ==========================================================================*/
'use strict';

const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { importarPuerta } = require('./puerta-de-la-nube.js');

const CARPETA = path.join(__dirname, '..', 'supabase', 'functions', 'painita-foto');
const BASE = 'https://proyecto.supabase.co', CLAVE = 'clave-de-joan-larga', SESION = 'sesion.de.joan', CELULAR = '3990000011';
const SERVIDOR = 'llave-del-servidor';
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from('una cara de mentira')]);
let N;
before(async () => { N = await import('file:///' + path.join(CARPETA, 'nucleo.mjs').replace(/\\/g, '/')); });

function armar(op) {
  const o = op || {};
  const s = { pedidos: [], contestado: [], puestas: [], deposito: new Map([['clientes/7/frente.jpg', JPG], ['clientes/7/atras.jpg', Buffer.from('<html>no soy una foto</html>')]]) };
  const FOTOS = { 1: 'clientes/7/frente.jpg', 2: 'clientes/7/atras.jpg', 3: 'clientes/7/selfie.jpg' };
  const donde = f => FOTOS[f] ? { ok: true, ruta: FOTOS[f] } : { ok: false, motivo: 'no_esta' };
  const J = (c, e) => new Response(JSON.stringify(c), { status: e || 200 });
  s.red = async (url, x) => {
    const h = new Headers(x.headers), u = new URL(url), sesion = (h.get('authorization') || '').replace(/^Bearer /, '');
    s.pedidos.push({ url, metodo: x.method, apikey: h.get('apikey'), sesion, cuerpo: x.body, tipo: h.get('content-type'), upsert: h.get('x-upsert') });
    if (o.caida && o.caida.test(url)) return J({ message: 'detalle interno del servidor' }, 500);
    if (o.cortada && o.cortada.test(url)) throw new Error('se cortó');
    const rpc = u.pathname.split('/rpc/')[1];
    if (rpc) {
      const a = JSON.parse(x.body);
      if (rpc === 'panel_painita_foto') {
        if (sesion === 'vencida') return J({ message: 'JWT expired' }, 401);
        if (sesion !== SESION) return J({ code: 'P0001', message: 'no autorizado' }, 400);
        return J(donde(a.p_foto));
      }
      if (h.get('apikey') !== SERVIDOR) return J({ message: 'permission denied for function ' + rpc }, 403);
      if (a.p_clave !== CLAVE) return J({ ok: false, motivo: 'clave' });
      if (rpc === 'painita_foto') return J(donde(a.p_foto));
      if (rpc === 'painita_foto_poner') {
        if (a.p_celular !== CELULAR) return J({ ok: false, motivo: 'no_esta' });
        if (!['frente', 'atras', 'selfie'].includes(a.p_tipo)) return J({ ok: false, motivo: 'datos' });
        if (a.p_lista) s.puestas.push(a.p_tipo);
        return J({ ok: true, ruta: 'clientes/7/' + a.p_tipo + '.jpg' });
      }
      return J({ message: 'Could not find the function' }, 404);
    }
    const ruta = u.pathname.split('/storage/v1/object/painita/')[1];
    if (!ruta || h.get('apikey') !== SERVIDOR) return J({ error: 'Unauthorized' }, 400);
    if (x.method === 'POST') { s.deposito.set(ruta, Buffer.from(x.body)); return J({ Key: 'painita/' + ruta }); }
    return s.deposito.has(ruta) ? new Response(s.deposito.get(ruta), { status: 200, headers: { 'content-type': 'application/octet-stream' } }) : J({ error: 'not_found' }, 400);
  };
  s.atender = N.crearAtencion({ fetch: s.red, entorno: Object.assign({ base: BASE, publica: 'llave-publica', servidor: SERVIDOR }, o.entorno || {}) });
  s.llamar = async (cuerpo, h) => {
    const r = await s.atender(new Request(BASE + '/painita-foto', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), headers: Object.assign({ origin: 'https://tugarantia.net' }, h || {}) }));
    const bytes = Buffer.from(await r.arrayBuffer()); s.contestado.push(bytes.toString('latin1') + JSON.stringify([...r.headers]));
    const json = /json/.test(r.headers.get('content-type')) ? JSON.parse(bytes.toString('utf8')) : null;
    return { http: r.status, h: r.headers, bytes, json };
  };
  s.rpcs = () => s.pedidos.filter(p => /\/rpc\//.test(p.url)).map(p => p.url.split('/rpc/')[1]);
  s.alDeposito = () => s.pedidos.filter(p => /\/storage\//.test(p.url));
  return s;
}
const subir = (s, mas, h) => s.llamar(Object.assign({ accion: 'subir', clave: CLAVE, celular: CELULAR, tipo: 'frente', imagen: JPG.toString('base64') }, mas || {}), h);

describe('la puerta', () => {
  test('solo nuestra página (y un computador de pruebas) puede llamarla desde un navegador', async () => {
    const s = armar();
    const pre = async o => (await s.atender(new Request(BASE + '/painita-foto', { method: 'OPTIONS', headers: { origin: o } }))).headers.get('access-control-allow-origin');
    assert.equal(await pre('https://tugarantia.net'), 'https://tugarantia.net');
    assert.equal(await pre('http://localhost:8899'), 'http://localhost:8899');
    for (const o of ['https://tugarantia.net.ejemplo.com', 'http://tugarantia.net', 'https://otro.ejemplo.com', 'null']) assert.equal(await pre(o), null, o);
  });
  test('lo que no se entiende se devuelve sin tocar la base ni el depósito', async () => {
    const s = armar();
    assert.equal((await s.atender(new Request(BASE + '/painita-foto'))).status, 405);
    for (const c of ['', 'hola', 'null', '[]', '{}', { accion: 'borrar', clave: CLAVE }, { accion: 'ver', clave: CLAVE }, { accion: 'ver', clave: CLAVE, foto: '1; drop' }, { accion: 'ver', clave: CLAVE, foto: -1 }, { accion: 'ver', clave: CLAVE, foto: 1.5 }]) {
      const r = await s.llamar(c); assert.deepEqual([r.http, r.json], [400, { ok: false, motivo: 'datos' }], JSON.stringify(c));
    }
    assert.equal(s.pedidos.length, 0);
  });
});

describe('ver una foto', () => {
  test('con la clave contesta la foto, no un enlace, y le dice al navegador que no la guarde', async () => {
    const s = armar(), r = await s.llamar({ accion: 'ver', clave: CLAVE, foto: 1 });
    assert.equal(r.http, 200); assert.deepEqual(r.bytes, JPG);
    assert.equal(r.h.get('content-type'), 'image/jpeg'); assert.equal(r.h.get('cache-control'), 'no-store'); assert.equal(r.h.get('x-content-type-options'), 'nosniff');
    assert.equal(r.h.get('location'), null); assert.equal(r.h.get('access-control-allow-origin'), 'https://tugarantia.net');
    assert.deepEqual(s.rpcs(), ['painita_foto']);
  });
  test('en el celular basta la sesión de Joan: se comprueba con SU sesión, no con la llave del servidor', async () => {
    const s = armar(), r = await s.llamar({ accion: 'ver', foto: 1 }, { authorization: 'Bearer ' + SESION });
    assert.equal(r.http, 200); assert.deepEqual(r.bytes, JPG);
    assert.deepEqual([s.pedidos[0].apikey, s.pedidos[0].sesion], ['llave-publica', SESION]); assert.deepEqual(s.rpcs(), ['panel_painita_foto']);
  });
  test('sin clave ni sesión, con la clave mala, con la sesión de otro o con una vencida: 401, y el depósito ni se toca', async () => {
    for (const [c, h, motivo] of [[{}, {}, 'sin_sesion'], [{ clave: 'otra-clave-larga' }, {}, 'clave'], [{ clave: 'otra-clave-larga' }, { authorization: 'Bearer ' + SESION }, 'clave'],
      [{}, { authorization: 'Bearer de.otro' }, 'sin_sesion'], [{}, { authorization: 'Bearer vencida' }, 'sin_sesion'], [{ clave: '' }, {}, 'sin_sesion']]) {
      const s = armar(), r = await s.llamar(Object.assign({ accion: 'ver', foto: 1 }, c), h);
      assert.deepEqual([r.http, r.json], [401, { ok: false, motivo }], JSON.stringify([c, h])); assert.equal(s.alDeposito().length, 0);
    }
  });
  test('una que no existe, y una que está anotada pero no alcanzó a subir: «no está»', async () => {
    const s = armar();
    for (const foto of [99, 3]) { const r = await s.llamar({ accion: 'ver', clave: CLAVE, foto }); assert.deepEqual([r.http, r.json], [404, { ok: false, motivo: 'no_esta' }], String(foto)); }
  });
  test('si en el depósito hay algo que no es una foto, no sale', async () => {
    const r = await armar().llamar({ accion: 'ver', clave: CLAVE, foto: 2 });
    assert.deepEqual([r.http, r.json], [415, { ok: false, motivo: 'no_es_foto' }]);
  });
  test('si la base o el depósito no contestan, lo dice sin contar por qué', async () => {
    for (const o of [{ caida: /rpc/ }, { caida: /storage/ }, { cortada: /rpc/ }, { cortada: /storage/ }]) {
      const s = armar(o), r = await s.llamar({ accion: 'ver', clave: CLAVE, foto: 1 });
      assert.deepEqual([r.http, r.json], [503, { ok: false, motivo: 'base' }]);
    }
  });
});

describe('subir una foto', () => {
  test('pregunta dónde va, la sube tal cual y solo entonces la da por puesta', async () => {
    const s = armar(), r = await subir(s);
    assert.deepEqual([r.http, r.json], [200, { ok: true }]);
    assert.deepEqual(s.pedidos.map(p => p.url.replace(BASE, '')), ['/rest/v1/rpc/painita_foto_poner', '/storage/v1/object/painita/clientes/7/frente.jpg', '/rest/v1/rpc/painita_foto_poner']);
    assert.deepEqual(s.deposito.get('clientes/7/frente.jpg'), JPG); assert.deepEqual(s.puestas, ['frente']);
    assert.deepEqual([s.pedidos[1].tipo, s.pedidos[1].upsert], ['image/jpeg', 'true']);
  });
  test('si no alcanzó a subir, no queda anotada', async () => {
    for (const o of [{ caida: /storage/ }, { cortada: /storage/ }]) { const s = armar(o), r = await subir(s); assert.equal(r.http, 503); assert.deepEqual(s.puestas, []); }
  });
  test('solo con la clave: la sesión del celular no sube fotos', async () => {
    for (const [c, h, motivo] of [[{ clave: 'otra-clave-larga' }, {}, 'clave'], [{ clave: undefined }, { authorization: 'Bearer ' + SESION }, 'clave']]) {
      const s = armar(), r = await subir(s, c, h); assert.deepEqual([r.http, r.json], [401, { ok: false, motivo }]); assert.equal(s.alDeposito().length, 0);
    }
  });
  test('lo que no es una foto JPG, o pesa demasiado, no entra', async () => {
    const s = armar(), b64 = b => Buffer.from(b).toString('base64');
    for (const imagen of [b64('<html>'), b64('%PDF-1.7'), b64(''), '***', null, 7]) assert.deepEqual([(await subir(s, { imagen })).json], [{ ok: false, motivo: 'no_es_foto' }], String(imagen));
    const r = await subir(s, { imagen: Buffer.concat([JPG, Buffer.alloc(N.PESO_MAXIMO)]).toString('base64') });
    assert.deepEqual([r.http, r.json], [413, { ok: false, motivo: 'grande' }]);
    assert.equal(s.pedidos.length, 0);
  });
  test('de alguien que no está, o de un tipo que no existe, no entra', async () => {
    const s = armar();
    assert.deepEqual((await subir(s, { celular: '3990000099' })).json, { ok: false, motivo: 'no_esta' });
    assert.deepEqual((await subir(s, { tipo: 'recibo' })).json, { ok: false, motivo: 'datos' });
    assert.equal(s.alDeposito().length, 0);
  });
});

describe('lo que no sale', () => {
  test('ninguna dirección lleva la clave ni un celular, y ninguna respuesta la llave del servidor', async () => {
    const s = armar();
    await subir(s); await s.llamar({ accion: 'ver', clave: CLAVE, foto: 1 }); await s.llamar({ accion: 'ver', foto: 1 }, { authorization: 'Bearer ' + SESION });
    const c = armar({ caida: /./ }); await subir(c); await c.llamar({ accion: 'ver', clave: CLAVE, foto: 1 });
    s.pedidos.concat(c.pedidos).forEach(p => { assert.equal(p.url.includes(CLAVE) || p.url.includes(CELULAR) || p.url.includes('?'), false, p.url); });
    s.contestado.concat(c.contestado).forEach(t => [SERVIDOR, CLAVE, SESION, 'detalle interno', 'supabase.co', 'clientes/7'].forEach(x => assert.equal(t.includes(x), false, 'salió ' + x)));
  });
  test('no escribe nada en el registro del servidor, y el interruptor viejo de Supabase va apagado', () => {
    const sin = f => fs.readFileSync(path.join(CARPETA, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.equal(/console\./.test(sin('nucleo.mjs') + sin('index.ts')), false);
    assert.match(fs.readFileSync(path.join(CARPETA, '..', '..', 'config.toml'), 'utf8'), /\[functions\.painita-foto\]\s+verify_jwt = false/);
  });
  /* La puerta de verdad, en el Deno de mentira: lo que Supabase va a correr. */
  async function arrancar(archivo, env) {
    const antes = globalThis.Deno, real = globalThis.fetch, vistos = []; let atender;
    globalThis.Deno = { env: { get: k => Object.assign({ SUPABASE_URL: BASE }, env)[k] }, serve: f => { atender = f; } };
    globalThis.fetch = async (u, o) => { const h = new Headers(o.headers); vistos.push([h.get('apikey'), h.get('authorization')]); return new Response('{"ok":false,"motivo":"no_esta"}'); };
    try {
      await importarPuerta(archivo);
      for (const h of [{}, { authorization: 'Bearer a.b.c' }]) assert.equal((await atender(new Request(BASE + '/painita-foto', { method: 'POST', headers: h, body: JSON.stringify({ accion: 'ver', foto: 1, clave: h.authorization ? undefined : CLAVE }) }))).status, 404);
    } finally { globalThis.fetch = real; globalThis.Deno = antes; }
    return vistos;
  }
  const VIEJAS = { SUPABASE_ANON_KEY: 'publica-vieja', SUPABASE_SERVICE_ROLE_KEY: 'vieja' }, NUEVAS = { SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_nueva"}', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_nueva"}' };
  test('la puerta de verdad arranca con las llaves viejas y con las nuevas de Supabase, suelta y en una sola pieza', async () => {
    const { unaPieza } = await import('../supabase/una-pieza.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pieza-'));
    /* Un archivo por arranque: el que no trae `import` lo recuerda Node por su nombre, y la segunda vez no lo correría. */
    let n = 0; const pieza = () => { const f = path.join(dir, 'painita-foto-' + (++n) + '.ts'); fs.writeFileSync(f, unaPieza('painita-foto')); return f; };
    try {
      for (const cual of [() => path.join(CARPETA, 'index.ts'), pieza]) {
        assert.deepEqual(await arrancar(cual(), VIEJAS), [['vieja', 'Bearer vieja'], ['publica-vieja', 'Bearer a.b.c']]);
        /* Las llaves nuevas (sb_secret_…) no son una sesión: van solo en `apikey`. */
        assert.deepEqual(await arrancar(cual(), NUEVAS), [['sb_secret_nueva', null], ['sb_publishable_nueva', 'Bearer a.b.c']]);
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
