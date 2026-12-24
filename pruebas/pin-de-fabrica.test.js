/* ===========================================================================
 * EL PIN DE FÁBRICA NO ABRE UN CRM CON GENTE ADENTRO — 23-dic-2026
 *
 *   node --test pruebas/pin-de-fabrica.test.js
 *
 * Un CRM recién estrenado trae un PIN puesto, el mismo en todos los aparatos: sirve para
 * entrar a uno vacío. Lo que se vigila aquí es que no sirva para nada más, en las cuatro
 * páginas del Panel que piden PIN; que el propio se escoja en la misma puerta sin dejar a
 * Joan por fuera ni tocarle un peso; que ni el PIN ni la clave de la nube se escriban en la
 * página; y que un aparato vacío no se parezca al CRM de Joan.
 *
 * Con nombres inventados. Nada de esto toca la red.
 * ========================================================================= */
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { abrirPanel } = require('./banco-panel.js');
const { abrirTraer } = require('./banco-traer.js');
const { abrirRevision } = require('./banco-revision.js');
const P = require('../panel/pin-propio.js');

const RAIZ = path.join(__dirname, '..');
const LEER = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const KEY = 'joan_socios_v1', NUBE = 'joan_socios_sb';
const HOY = '2026-12-23T15:00:00';
const FABRICA = P.DE_FABRICA, PROPIO = '482915', CLAVE = 'clave-larga-inventada-0001';
const SOCIA = { id: 'C1', numero: 1, nombre: 'Clienta Inventada', cedula: '52000000', telefono: '3000000301', gestiones: [] };
const VACIO = { socios: [], prestamos: [], respaldados: [], prospectos: [], config: { pin: FABRICA, negocio: 'Tu Garantía', whatsapp: '' }, contadores: { cliente: 0, credito: 0, respaldado: 0 } };
const con = d => Object.assign({}, VACIO, d);
const CONEXION = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-publica-inventada', clave: CLAVE });
const almacenCon = (cartera, nube) => Object.assign({}, cartera === undefined ? {} : { [KEY]: typeof cartera === 'string' ? cartera : JSON.stringify(cartera) }, nube ? { [NUBE]: CONEXION } : {});
const enDisco = A => JSON.parse(A[KEY]);

const crm = (almacen, extra) => abrirPanel(Object.assign({ tarjeta: true, ahora: HOY, almacen }, extra || {}));
const entrar = (C, pin) => C.ev('document.getElementById("pinInput").value = ' + JSON.stringify(pin) + '; entrar()');
const abierto = C => C.ev('_crmAbierto') === true;
const pidePin = C => !!C.elems.pinNuevoCaja && C.elems.pinNuevoCaja.style.display === '';
const escoger = (C, a, b) => { C.ev('document.getElementById("pinNuevo").value = ' + JSON.stringify(a) + '; document.getElementById("pinNuevo2").value = ' + JSON.stringify(b === undefined ? a : b) + '; guardarPinPropio()'); };

/* ------------------------------------------------------------ las reglas, sueltas */
describe('1 · qué hay que tapar y qué PIN sirve (panel/pin-propio.js)', () => {
  test('sin nada guardado, o con lo que un CRM vacío guarda por su cuenta, no hay nada que tapar', () => {
    [null, undefined, '', '{}', JSON.stringify(VACIO), JSON.stringify(con({ plantillas: { a: 'texto' }, contadores: { cliente: 3 } }))]
      .forEach(t => assert.equal(P.queHay(t, null), 'nada', String(t)));
    assert.equal(P.queHay(JSON.stringify(VACIO), { url: 'https://prueba.supabase.co', anon: 'x' }), 'nada', 'la dirección sola, sin la clave, no abre nada');
  });

  test('cualquier otra cosa sí: fichas, créditos, prospectos, el equipo, lo que se estrene mañana, o la clave de la nube', () => {
    [{ socios: [SOCIA] }, { prestamos: [{ id: 'P1' }] }, { prospectos: [{ id: 'X1', celular: '3000000000' }] }, { equipo: { t1: { nombre: 'Asesora Inventada' } } },
     { papelera: [{ id: 'P9' }] }, { loDeManana: 'algo' }, { config: { pin: FABRICA, whatsapp: '3000000003' } }, { config: { telefono: '3000000004' } }]
      .forEach(d => assert.equal(P.queHay(JSON.stringify(con(d)), null), 'algo', JSON.stringify(d)));
    assert.equal(P.queHay(null, JSON.parse(CONEXION)), 'algo', 'con la clave, este navegador trae los registrados con sus fotos aunque aquí no haya una ficha');
    ['{"socios":[', '[1,2]', '"texto"', '7', 'null'].forEach(t => assert.equal(P.queHay(t, null), 'danado', t));
  });

  test('qué PIN sirve', () => {
    ['4829', '48291', PROPIO, '1235', '0000001'.slice(1, 5) + '7'].forEach(p => assert.equal(P.flojo(p), '', p));
    ['', null, '12', '4829157', '48a9', ' 4829', FABRICA, '12345', '123456', '0000', '777777'].forEach(p => assert.notEqual(P.flojo(p), '', String(p)));
    assert.equal(P.nuevo(PROPIO, PROPIO), '');
    assert.match(P.nuevo('', ''), /Escribe el PIN que quieres usar/);
    assert.match(P.nuevo(PROPIO, ''), /otra vez en la segunda casilla/);
    assert.match(P.nuevo(PROPIO, '482916'), /no dicen lo mismo/);
  });

  test('de una cartera dañada se rescata el PIN si se alcanza a leer, y nunca el de fábrica', () => {
    assert.equal(P.rescatar('{"config":{"pin":"4321","negocio":"Tu Gar'), '4321');
    assert.equal(P.rescatar('{"config":{"pin" : "482915"},"socios":[{'), '482915');
    ['{"config":{"pin":"1234"},"socios":[{', '{"socios":[{"id":"C1"', '', null].forEach(t => assert.equal(P.rescatar(t), '', String(t)));
  });
});

/* ------------------------------------------------------------ la puerta del CRM */
describe('2 · la puerta del CRM', () => {
  const CASOS = {
    'con fichas': [con({ socios: [SOCIA] })],
    'con solo prospectos': [con({ prospectos: [{ id: 'X1', celular: '3000000000', nombre: 'Prospecto Inventado' }] })],
    'con solo la clave de la nube': [VACIO, true],
    'sin cartera, con la clave de la nube': [undefined, true]
  };
  for (const [que, [cartera, nube]] of Object.entries(CASOS)) {
    test(que + ': el de fábrica no abre; pide escoger uno, y con ese entra', () => {
      const A = almacenCon(cartera, nube);
      const C = crm(A);
      entrar(C, FABRICA);
      assert.equal(abierto(C), false, 'abrió con el PIN que traen todos los aparatos');
      assert.equal(pidePin(C), true, 'no abrió, y tampoco dijo qué hacer: un callejón');
      assert.equal(C.elems.pinCampo.style.display, 'none', 'quedaron las dos casillas a la vez');
      assert.equal(C.elems.pinInput.value, '', 'dejó el PIN escrito');
      assert.equal(C.ev('localStorage.getItem("tg_crm_sesion_dueno")'), null, 'dejó una sesión guardada sin haber entrado');
      escoger(C, PROPIO);
      assert.equal(abierto(C), true, 'con su PIN escogido no entró: ' + C.elems.pinNuevoErr.textContent);
      assert.equal(enDisco(A).config.pin, PROPIO, 'el PIN escogido no quedó guardado');
      assert.equal(C.elems.pinNuevo.value + C.elems.pinNuevo2.value, '', 'el PIN quedó escrito en las casillas');
      /* Y desde ahí el de fábrica es un PIN cualquiera. */
      const D = crm({ [KEY]: A[KEY] });
      entrar(D, FABRICA);
      assert.equal(abierto(D), false);
      assert.match(D.elems.pinErr.textContent, /PIN/);
      entrar(D, PROPIO);
      assert.equal(abierto(D), true);
    });
  }

  test('escoger el PIN no le cambia nada más a la cartera', () => {
    const A = almacenCon(con({ socios: [SOCIA], prestamos: [{ id: 'P1', numero: 1, socioId: 'C1', socioNombre: 'Clienta Inventada', capital: 100000, costoPct: 20, fechaDesembolso: '2026-12-15',
      cicloActual: '2026-12-30', pagado: false, prorrogas: [], condonaciones: [], abonosCapital: [], gestiones: [] }] }));
    const C = crm(A);
    const antes = JSON.parse(C.ev('JSON.stringify(DB)'));
    entrar(C, FABRICA); escoger(C, PROPIO);
    const despues = enDisco(A);
    assert.deepEqual(despues.socios, antes.socios);
    assert.deepEqual(despues.prestamos, antes.prestamos);
    assert.deepEqual(Object.assign({}, despues.config, { pin: 0 }), Object.assign({}, antes.config, { pin: 0 }));
  });

  test('un PIN que no sirve no entra ni se guarda, y dice por qué', () => {
    const A = almacenCon(con({ socios: [SOCIA] }));
    const C = crm(A);
    entrar(C, FABRICA);
    [[FABRICA, FABRICA], ['12', '12'], ['0000', '0000'], [PROPIO, '482916'], ['', '']].forEach(([a, b]) => {
      escoger(C, a, b);
      assert.equal(abierto(C), false, a + '/' + b);
      assert.notEqual(C.elems.pinNuevoErr.textContent, '', 'no dijo por qué: ' + a + '/' + b);
      assert.equal(enDisco(A).config.pin, FABRICA);
    });
  });

  test('en un aparato sin nada adentro, el de fábrica abre como siempre: así se estrena', () => {
    const C = crm({});
    entrar(C, FABRICA);
    assert.equal(abierto(C), true);
    assert.equal(pidePin(C), false);
  });

  test('con un PIN propio la puerta es la de siempre: ni una casilla de más', () => {
    const C = crm(almacenCon(con({ socios: [SOCIA], config: { pin: PROPIO } })));
    entrar(C, FABRICA);
    assert.equal(abierto(C), false);
    assert.equal(pidePin(C), false, 'le ofreció escoger un PIN nuevo a quien no sabe el de Joan');
    C.ev('guardarPinPropio()');
    assert.equal(abierto(C), false);
    entrar(C, PROPIO);
    assert.equal(abierto(C), true);
  });

  test('las casillas nuevas no se saltan la puerta: sin escribir primero el de fábrica, lo de adentro sigue tapado', () => {
    /* Quien llega aquí sin PIN no gana nada: el PIN de fábrica es la única llave que hay en ese
       aparato, y escoger uno nuevo no la reemplaza por debajo cuando ya hay uno propio. */
    const A = almacenCon(con({ socios: [SOCIA], config: { pin: PROPIO } }));
    const C = crm(A);
    escoger(C, '9071');
    assert.equal(enDisco(A).config.pin, PROPIO, 'cambió el PIN de Joan sin saberlo');
    assert.equal(abierto(C), false);
  });

  test('una sesión guardada de antes no se salta la pregunta: se queda la puerta', () => {
    const A = {};
    entrar(crm(A), FABRICA);                                        // abrió vacío, ayer
    assert.ok(A.tg_crm_sesion_dueno, 'precondición: quedó la sesión de 24 horas');
    A[KEY] = JSON.stringify(con({ socios: [SOCIA] }));
    const C = crm(A);
    C.ev('retomarSesionAlAbrir()');
    assert.equal(abierto(C), false, 'la sesión de un aparato vacío abrió uno con clientes');
    entrar(C, FABRICA); escoger(C, PROPIO);
    assert.equal(abierto(C), true);
    const D = crm(A);
    assert.equal(D.ev('retomarSesionAlAbrir()'), 'dueno', 'con PIN propio, la sesión se retoma como siempre');
  });

  test('una cartera dañada: ni abre ni la pisa, y manda a donde se respalda', () => {
    const roto = '{"socios":[{"id":"C1","nombre":"Clienta Inventada"';
    const A = { [KEY]: roto };
    const C = crm(A);
    entrar(C, FABRICA);
    assert.equal(abierto(C), false);
    assert.equal(pidePin(C), false, 'escoger un PIN aquí guardaría una cartera vacía encima de lo dañado');
    assert.match(C.elems.pinErr.textContent, /está dañado y no lo puedo leer.*Traer mi cartera/);
    assert.equal(A[KEY], roto, 'tocó lo único que hay para rescatar');
  });

  test('si la pieza no llegó: el de fábrica no abre nada, y un PIN propio entra igual que siempre', () => {
    const C = crm(almacenCon(con({ socios: [SOCIA] })), { sinPinPropio: true });
    entrar(C, FABRICA);
    assert.equal(abierto(C), false);
    assert.match(C.elems.pinErr.textContent, /La página no cargó completa/);
    const D = crm(almacenCon(con({ socios: [SOCIA], config: { pin: PROPIO } })), { sinPinPropio: true });
    entrar(D, PROPIO);
    assert.equal(abierto(D), true, 'sin una pieza nueva Joan no puede entrar a su propio CRM');
  });

  test('si otra pestaña le puso un PIN mientras se escogía, vale ese y se pide', () => {
    const A = almacenCon(con({ socios: [SOCIA] }));
    const C = crm(A);
    entrar(C, FABRICA);
    A[KEY] = JSON.stringify(con({ socios: [SOCIA, Object.assign({}, SOCIA, { id: 'C2', numero: 2 })], config: { pin: '9071' } }));
    escoger(C, PROPIO);
    assert.equal(abierto(C), false);
    assert.equal(enDisco(A).config.pin, '9071', 'pisó el PIN que se acababa de poner');
    assert.equal(enDisco(A).socios.length, 2, 'pisó la cartera de la otra pestaña');
    assert.match(C.elems.pinErr.textContent, /ya tiene su PIN: entra con ese/);
    entrar(C, '9071');
    assert.equal(abierto(C), true);
  });

  test('si el navegador no pudo guardar el PIN, no entra con uno que mañana no existe', () => {
    const A = almacenCon(con({ socios: [SOCIA] }));
    const C = crm(A);
    entrar(C, FABRICA);
    C.ev('var _g = guardar; guardar = function(){ return false; }');
    escoger(C, PROPIO);
    assert.equal(abierto(C), false);
    assert.match(C.elems.pinNuevoErr.textContent, /No pude guardar tu PIN/);
    assert.equal(C.ev('DB.config.pin'), FABRICA);
    C.ev('guardar = _g');
    escoger(C, PROPIO);
    assert.equal(abierto(C), true);
  });

  test('la tarjeta trae las casillas escondidas, y conecta su botón y su Enter', () => {
    const H = LEER('panel/crm.html');
    const tarjeta = H.slice(H.indexOf('<div class="gate-card">'), H.indexOf('id="salidaPuerta"'));
    assert.match(tarjeta, /id="pinNuevoCaja" style="display:none"/);
    for (const id of ['pinNuevo', 'pinNuevo2']) assert.match(tarjeta, new RegExp('<input type="password" id="' + id + '" inputmode="numeric" maxlength="6"'), id);
    const c = H.slice(H.indexOf('function conectarPuertaDeJoan'), H.indexOf('function conectarPuertaDeJoan') + 1200);
    assert.match(c, /n\.addEventListener\('click', guardarPinPropio\)/);
  });
});

/* ------------------------------------------------------------ Ajustes */
describe('3 · Ajustes no escribe en la página ni el PIN ni la clave de la nube', () => {
  const abrirAjustes = (cartera, nube) => {
    const A = almacenCon(cartera || con({ socios: [SOCIA], config: { pin: PROPIO, negocio: 'Tu Garantía' } }), nube !== false);
    const C = crm(A);
    entrar(C, enDisco(A).config.pin);
    C.ev("irA('cfg'); pintarCfg()");
    C.elems.cfgFrenoFraccion.value = '30';
    return { C, A };
  };

  test('ni en un campo, ni en un campo escondido, ni en un texto', () => {
    const { C } = abrirAjustes();
    for (const [id, x] of Object.entries(C.elems)) {
      const t = [x.value, x.textContent, x.innerHTML, x.placeholder, x.title].join('|');
      assert.ok(!t.includes(CLAVE), 'la clave de la nube quedó en #' + id);
      if (id !== 'pinInput') assert.ok(!t.includes(PROPIO), 'el PIN quedó en #' + id);
    }
    assert.equal(C.elems.cfgPin.value, '');
    assert.equal(C.elems.cfgSbClave.value, '');
    assert.match(C.elems.cfgSbClave.placeholder, /Guardada/, 'sin decirlo parece que se perdió');
  });

  test('al entrar, el PIN no queda escrito en la puerta', () => {
    const { C } = abrirAjustes();
    assert.equal(C.elems.pinInput.value, '');
  });

  test('guardar con el PIN en blanco conserva el que hay: no vuelve al de fábrica', () => {
    const { C, A } = abrirAjustes();
    C.ev('guardarCfg()');
    assert.equal(enDisco(A).config.pin, PROPIO);
    assert.match(C.ctx._avisos ? C.ctx._avisos.join('|') : '', /^(?!.*PIN de acceso)/);
  });

  test('uno flojo no se guarda, ni se guarda a medias lo demás', () => {
    const { C, A } = abrirAjustes();
    for (const malo of [FABRICA, '12', '7777', 'abcd']) {
      C.elems.cfgPin.value = malo; C.elems.cfgNeg.value = 'Otro nombre';
      C.ev('guardarCfg()');
      assert.equal(enDisco(A).config.pin, PROPIO, malo);
      assert.equal(enDisco(A).config.negocio, 'Tu Garantía', 'guardó a medias con ' + malo);
      assert.match(C.ctx._avisos[C.ctx._avisos.length - 1], /^PIN de acceso\. /);
    }
  });

  test('uno bueno se guarda, y el campo queda en blanco', () => {
    const { C, A } = abrirAjustes();
    C.elems.cfgPin.value = '9071';
    C.ev('guardarCfg()');
    assert.equal(enDisco(A).config.pin, '9071');
    assert.equal(C.elems.cfgPin.value, '');
  });

  test('si otro ajuste se devuelve, el PIN tampoco cambia', () => {
    const { C, A } = abrirAjustes();
    C.elems.cfgPin.value = '9071'; C.elems.cfgFrenoFraccion.value = '900';
    C.ev('guardarCfg()');
    assert.equal(enDisco(A).config.pin, PROPIO, 'cambió la llave con un guardado que dijo que no');
    assert.equal(C.ev('DB.config.pin'), PROPIO);
  });

  test('la clave de la nube en blanco es «la misma de siempre»; una nueva la reemplaza', () => {
    const { C, A } = abrirAjustes();
    C.elems.cfgSbUrl.value = 'https://prueba.supabase.co'; C.elems.cfgSbAnon.value = 'llave-publica-inventada';
    C.ev('guardarSupabase()');
    assert.equal(JSON.parse(A[NUBE]).clave, CLAVE, 'guardar sin tocarla la borró: la cartera dejaría de subir');
    C.elems.cfgSbClave.value = 'otra-clave-inventada-0002';
    C.ev('guardarSupabase()');
    assert.equal(JSON.parse(A[NUBE]).clave, 'otra-clave-inventada-0002');
  });
});

/* ------------------------------------------------------------ respaldo y aparato vacío */
describe('4 · un respaldo no devuelve el PIN, y un aparato vacío lo dice', () => {
  const importar = (C, d) => C.ev('importar({target:{files:[{texto:' + JSON.stringify(JSON.stringify(d)) + '}],value:""}})');

  test('importar un respaldo conserva el PIN de este navegador, traiga el que traiga', () => {
    for (const config of [{ pin: FABRICA }, { pin: '5550' }, { negocio: 'Tu Garantía' }, undefined]) {
      const A = almacenCon(con({ socios: [SOCIA], config: { pin: PROPIO } }));
      const C = crm(A);
      entrar(C, PROPIO);
      importar(C, { socios: [SOCIA], prestamos: [], config });
      assert.equal(enDisco(A).config.pin, PROPIO, 'el respaldo cambió la llave: ' + JSON.stringify(config));
      assert.equal(C.ev('DB.config.pin'), PROPIO);
    }
  });

  test('en un aparato sin PIN propio, el respaldo trae el suyo', () => {
    const A = {};
    const C = crm(A);
    entrar(C, FABRICA);
    importar(C, { socios: [SOCIA], prestamos: [], config: { pin: '5550' } });
    assert.equal(enDisco(A).config.pin, '5550');
  });

  test('un CRM vacío lo dice en el Tablero, con la salida; con cartera, ni una palabra', () => {
    const V = crm({});
    entrar(V, FABRICA); V.ev('render()');
    assert.match(V.elems.avisoEsteAparato.innerHTML, /Este CRM está vacío.*no son tu negocio.*href="traer\.html"/);
    const J = crm(almacenCon(con({ socios: [SOCIA], config: { pin: PROPIO } })));
    entrar(J, PROPIO); J.ev('render()');
    assert.equal(J.elems.avisoEsteAparato.innerHTML, '');
  });

  test('se abrió vacío y después entró gente: ofrece escoger el PIN sin esperar a la puerta', () => {
    const A = {};
    const C = crm(A);
    entrar(C, FABRICA);
    C.ev('DB.socios.push(' + JSON.stringify(SOCIA) + '); guardar(); render()');
    assert.match(C.elems.avisoEsteAparato.innerHTML, /Falta tu PIN.*onclick="irAlPin\(\)"/);
    C.ev('irAlPin()');
    /* En un navegador lo que hay en una casilla siempre es texto; en el banco, lo que le pongan. */
    ['cfgNeg', 'cfgUsura', 'cfgFrenoFraccion'].forEach(id => { const x = C.ctx.document.getElementById(id); x.value = String(x.value || ''); });
    C.elems.cfgFrenoFraccion.value = '30';
    C.ev('guardarCfg()');
    assert.match(C.ctx._avisos[C.ctx._avisos.length - 1], /todavía abre con el que trae de fábrica/, 'guardó Ajustes dejando el de fábrica');
    C.elems.cfgPin.value = PROPIO;
    C.ev('guardarCfg(); render()');
    assert.equal(enDisco(A).config.pin, PROPIO);
    assert.equal(C.elems.avisoEsteAparato.innerHTML, '');
  });
});

/* ------------------------------------------------------------ las otras tres páginas */
describe('5 · traer, subir y revisión: con el de fábrica no abren, mandan a escoger el propio', () => {
  const MANDA = /<a href="crm\.html">Abre primero el CRM<\/a>, escoge el tuyo y vuelve aquí/;

  /* subir.html con lo justo para su puerta. Las piezas llegan como en la página. */
  function abrirSubir(almacen, o) {
    const html = LEER('panel/subir.html'), elems = {};
    const elem = id => (elems[id] = elems[id] || { id, value: '', textContent: '', innerHTML: '', dataset: {}, style: {}, disabled: false,
      classList: { _c: {}, add(c) { this._c[c] = 1; }, remove(c) { delete this._c[c]; }, toggle() {}, contains(c) { return !!this._c[c]; } },
      addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], appendChild() {}, setAttribute() {}, focus() {}, remove() {} });
    const ctx = { console, alert() {}, confirm: () => true, fetch: () => { ctx._red = (ctx._red || 0) + 1; return Promise.reject(new Error('sin red')); },
      document: { getElementById: elem, querySelector: () => null, querySelectorAll: () => [], createElement: () => elem('nuevo'), addEventListener() {}, body: elem('body'), documentElement: elem('html'), title: '' },
      localStorage: { getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; } },
      location: { href: 'http://localhost/panel/subir.html', hash: '', pathname: '/panel/subir.html', search: '', protocol: 'http:', hostname: 'localhost' },
      history: { replaceState() {} }, navigator: { userAgent: 'node' }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
      TextEncoder, TextDecoder, URL, Intl, Date, Math, JSON, Blob: class {}, FileReader: class {} };
    ctx.window = ctx; ctx.self = ctx; ctx.addEventListener = () => {};
    ctx.MotorReglas = require('../app/motor.js'); ctx.PuenteTuGarantia = require('../app/puente.js');
    const N = require('../panel/nube.js');
    ctx.NubeTuGarantia = Object.assign({}, N, { config: () => { try { return JSON.parse(almacen[NUBE] || '{}'); } catch (e) { return {}; } } });
    if (!(o && o.sinPieza)) ctx.PinPropio = P;
    vm.createContext(ctx);
    [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => vm.runInContext(m[1], ctx, { filename: 'subir#' + i }));
    const pasar = pin => { elem('pin').value = pin; vm.runInContext('abrirPuerta()', ctx); return elem('gate').style.display === 'none'; };
    return { ctx, elems, pasar };
  }

  test('subir.html', () => {
    for (const A of [almacenCon(con({ socios: [SOCIA] })), almacenCon(VACIO, true)]) {
      const U = abrirSubir(A);
      assert.equal(U.pasar(FABRICA), false, 'abrió con el de fábrica');
      assert.match(U.elems.pinErr.innerHTML, MANDA);
      assert.equal(U.elems.pin.value, '');
    }
    const J = abrirSubir(almacenCon(con({ socios: [SOCIA], config: { pin: PROPIO } }), true));
    assert.equal(J.pasar(FABRICA), false);
    assert.doesNotMatch(J.elems.pinErr.innerHTML, MANDA);
    assert.equal(J.pasar(PROPIO), true, 'con su PIN no abrió: ' + J.elems.pinErr.textContent);
    assert.equal(abrirSubir({}).pasar(FABRICA), true, 'en un aparato vacío no hay nada que tapar');
    assert.equal(abrirSubir({}, { sinPieza: true }).pasar(FABRICA), false, 'sin la pieza, del lado de proteger');
    assert.equal(abrirSubir(almacenCon(con({ socios: [SOCIA], config: { pin: PROPIO } })), { sinPieza: true }).pasar(PROPIO), true);
  });

  test('traer.html', () => {
    const T = abrirTraer({ almacen: almacenCon(con({ socios: [SOCIA] })) });
    assert.equal(T.puerta(), true);
    T.elems.pin.value = FABRICA; T.tocar('btnPuerta');
    assert.equal(T.puerta(), true);
    assert.match(T.elems.pinErr.innerHTML, MANDA);
  });

  test('revision.html', () => {
    const R = abrirRevision({ cartera: con({ socios: [SOCIA] }), red: () => ({ status: 200, cuerpo: [] }) });
    R.entrar(FABRICA);
    assert.match(R.elems.pinErr.innerHTML, MANDA);
    assert.equal(R.llamadas.length, 0);
  });

  test('las cuatro cargan la misma pieza, y ninguna escribe el PIN de fábrica en la pantalla', () => {
    const sw = LEER('sw.js');
    assert.match(sw, /'panel\/pin-propio\.js(\?v=\d+)?'/, 'sin conexión no estaría');
    for (const f of ['panel/crm.html', 'panel/traer.html', 'panel/subir.html', 'panel/revision.html']) {
      const h = LEER(f);
      assert.match(h, /<script src="pin-propio\.js(\?v=\d+)?"><\/script>/, f);
      const sin = h.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      for (const m of sin.matchAll(/(['"`>])([^'"`<>\n]*\b1234\b[^'"`<>\n]*)/g)) assert.equal(m[2], '1234', f + ' lo escribe: ' + m[2].slice(0, 90));
      assert.doesNotMatch(sin, /\+\s*PIN_DE_FABRICA|PIN_DE_FABRICA\s*\+/, f + ' lo pega a un texto');
    }
  });
});
