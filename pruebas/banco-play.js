/* ===========================================================================
 * EL BANCO QUE ABRE play/ DE VERDAD
 *
 * La pagina entera corre en un contexto de mentira y se le pueden pedir cosas
 * con P.ev(). Vive en su propio archivo desde el 15-sep-2026 porque ya lo
 * querian tres pruebas y la tercera copia fue la que convencio: un banco
 * duplicado se desincroniza, y un banco desincronizado prueba otra pagina.
 *
 * Y hay precedente. El mismo dia se descubrio que el banco no cargaba
 * app/chat.js —que la pagina carga desde que existe la pestana de chat—, asi
 * que todo lo que colgaba del chat se probaba MUERTO y nadie se quejaba. Lo
 * encontro un centinela, no una persona: ver «EL BANCO CARGA TODO LO QUE LA
 * PAGINA CARGA» en vitrina.test.js, que compara esta lista contra los
 * <script src> del HTML de verdad. Si agregas un modulo a play/, agregalo aca
 * y esa prueba te lo recuerda si se te olvida.
 * ========================================================================= */
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');

/* 17-sep-2026 — EL BANCO ACEPTA ALMACENES DE FUERA, y hace falta para probar lo
   único que no se podía probar: LA RECARGA.

   La cámara del sistema hace que un teléfono barato descarte la pestaña y la
   recargue. Hasta hoy cada banco nacía con localStorage y sessionStorage
   vacíos, así que no había forma de escribir «abre la página, avanza, y ahora
   vuelve a cargarla con lo que quedó guardado». Por eso un defecto que devolvía
   al cliente al login vivió ocho días: el arreglo del 9-sep leía el paso
   guardado solo si la dirección terminaba en #registro, y nadie ponía esa
   dirección. No había prueba que lo viera porque no se podía escribir.
   Ahora se pasan los dos almacenes —y el hash— y una recarga es abrir el banco
   otra vez con los mismos objetos. */
function abrirPlay(opciones) {
  const vm = require('node:vm');
  const o = opciones || {};
  const html = fs.readFileSync(path.join(RAIZ, 'play', 'index.html'), 'utf8');
  const almacen = o.almacen || {}, sesion = o.sesion || {}, elems = {};
  const elem = id => (elems[id] = elems[id] || {
    id, value: '', checked: false, max: '', min: '', textContent: '', innerHTML: '',
    dataset: {}, style: {}, files: null,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {},
    querySelector: () => elem(id + '>hijo'), querySelectorAll: () => [],
    appendChild() {}, insertBefore() {}, removeChild() {}, remove() {},
    setAttribute() {}, getAttribute: () => null, focus() {},
    play: () => Promise.resolve(), getContext: () => null, scrollIntoView() {}
  });
  /* 20-oct-2026, buena fe — el documento GUARDA sus oyentes (y dice si se ve),
     como la ventana: la vuelta de la cámara mide la ausencia desde que la
     página deja de verse (visibilitychange), y una prueba tiene que poder
     decir «la página se fue». Sin esto el oyente se tiraba y nadie lo veía. */
  const doc = {
    getElementById: elem, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => elem('creado-' + Math.random()),
    _oyentes: {},
    addEventListener(t, f) { (doc._oyentes[t] = doc._oyentes[t] || []).push(f); },
    removeEventListener() {},
    visibilityState: 'visible', hidden: false,
    head: elem('head'), body: elem('body'), documentElement: elem('html'), title: ''
  };
  const ctx = {
    console, document: doc, alert() {}, confirm: () => true,
    localStorage: { getItem: k => (k in almacen ? almacen[k] : null),
                    setItem: (k, v) => { almacen[k] = String(v); },
                    removeItem: k => { delete almacen[k]; } },
    sessionStorage: { getItem: k => (k in sesion ? sesion[k] : null),
                      setItem: (k, v) => { sesion[k] = String(v); },
                      removeItem: k => { delete sesion[k]; } },
    /* 1-oct-2026 — `search` se puede poner (o.search, '' por defecto): el modo
       PlataChat del registro se reconoce por ?marca=platachat. Sin esto el banco
       solo sabía abrir la puerta de Tu Garantía. */
    location: { href: 'https://tugarantia.net/play/' + (o.search || '') + (o.hash || ''), hash: o.hash || '',
                pathname: '/play/', search: o.search || '', protocol: 'https:',
                host: 'tugarantia.net', origin: 'https://tugarantia.net', reload() {} },
    /* replaceState MUEVE EL HASH DE VERDAD, y no es un lujo del banco: la página
       marca dónde está la persona con él (marcarVista), y un replaceState de
       mentira dejaba esa marca sin efecto — que es justo el hueco por el que se
       coló el defecto de la cámara. Un banco que no mueve el hash prueba otra
       página. */
    history: { replaceState(estado, titulo, url) {
      const i = String(url == null ? '' : url).indexOf('#');
      ctx.location.hash = i >= 0 ? String(url).slice(i) : '';
      ctx.location.href = 'https://tugarantia.net/play/' + ctx.location.search + ctx.location.hash;
    } },
    navigator: { userAgent: 'node', serviceWorker: { register: () => Promise.resolve() },
                 geolocation: { getCurrentPosition() {} }, mediaDevices: null },
    /* 26-nov-2026 — `o.fetch`: una red puesta ANTES de que la página arranque. Con la cuenta
       que quedó abierta, el arranque mismo sale a renovar la sesión: una red puesta después
       de abrir el banco ya llegaría tarde. */
    fetch: o.fetch || (() => Promise.reject(new Error('sin red en el banco de pruebas'))),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    /* 20-oct-2026, buena fe — `o.Date`: un reloj de mentira para la página (la
       medianoche de la vuelta de la cámara). Los módulos reciben la hora como
       argumento, así que basta con el de la página. */
    Date: o.Date || Date, Math, JSON, URL, Intl, TextEncoder, TextDecoder, Promise, Error,
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    Image: class {}, FileReader: class {}, Blob: class {}, File: class {},
    open() {}, scrollTo() {}, performance: { now: () => 0 },
    _oyentes: {},
    addEventListener(t, f) { (this._oyentes[t] = this._oyentes[t] || []).push(f); },
    removeEventListener() {}, dispatchEvent() { return true; }
  };
  ctx.window = ctx; ctx.self = ctx;
  /* 28-oct-2026 — `o.indexedDB`: un IndexedDB de mentira (pruebas/idb-de-mentira.js)
     para lo que la historia laboral deja en el teléfono. Sin él, como un
     navegador sin IndexedDB: la memoria de la página. */
  if (o.indexedDB) ctx.indexedDB = o.indexedDB;
  /* 23-dic-2026 — con la marca de PlataChat, «Dejar mi cuenta abierta en este teléfono»
     nace marcada, como la pinta la página (este banco no lee el HTML que se pinta). */
  if (/marca=platachat/.test(o.search || '')) elem('rDejar').checked = true;
  /* Cada banco recibe su PROPIA copia de los módulos. Sin esto, clavarle un
     topeVigente de mentira a uno se lo clava a todos los que vengan después en
     el mismo proceso: ya pasó, y envenenó tres pruebas de otro archivo. */
  ctx.CreditosPublicables = Object.assign({}, require(path.join(RAIZ, 'app', 'creditos.js')));
  ctx.CuentaSocio = require(path.join(RAIZ, 'app', 'cuenta.js'));
  /* 26-nov-2026 — la cuenta queda abierta en el teléfono (app/cuenta-abierta.js): la página lo pide después de cuenta.js.
     `sinCuentaAbierta: true` simula que no llegó: la página sigue como antes, con la sesión solo en la pestaña. */
  if (!o.sinCuentaAbierta) ctx.CuentaAbierta = require(path.join(RAIZ, 'app', 'cuenta-abierta.js'));
  /* 22-oct-2026 — dónde recibe la plata: la lista de bancos y sus reglas.
     `sinCuentas: true` simula que esos <script src> no llegaron. */
  if (!o.sinCuentas) {
    ctx.BancosColombia = require(path.join(RAIZ, 'app', 'bancos-colombia.js'));
    ctx.CuentasPago = require(path.join(RAIZ, 'app', 'cuentas-pago.js'));
  }
  /* 28-oct-2026 — «Tu fondo de pensiones»: la lista de fondos y el paso.
     `sinPension: true` simula que esos <script src> no llegaron (el paso no
     aparece). Copia propia por banco: el paso guarda su estado en el módulo. */
  if (!o.sinPension) {
    ctx.FondosPension = require(path.join(RAIZ, 'app', 'fondos-pension.js'));
    delete require.cache[require.resolve(path.join(RAIZ, 'app', 'historia-laboral.js'))];
    ctx.HistoriaLaboral = require(path.join(RAIZ, 'app', 'historia-laboral.js'));
  }
  /* 13-nov-2026 — «Tus extractos»: el paso para quien no es empleado
     (app/extractos.js). `sinExtractos: true` simula que ese <script src> no
     llegó (el paso no aparece). Copia propia por banco, como la historia laboral. */
  if (!o.sinExtractos) {
    delete require.cache[require.resolve(path.join(RAIZ, 'app', 'extractos.js'))];
    ctx.Extractos = require(path.join(RAIZ, 'app', 'extractos.js'));
  }
  /* 19-oct-2026 — el teléfono de verdad (modelo, versión, nuestra app).
     `sinAparato: true` simula que ese <script src> no llegó. */
  if (!o.sinAparato) ctx.Aparato = require(path.join(RAIZ, 'app', 'aparato.js'));
  /* 8-oct-2026 — la calculadora del pedido y las condiciones de la propuesta.
     Copia propia por banco, como los créditos: guarda el estado de la
     calculadora en el módulo, y dos bancos no pueden compartir el dedo. */
  delete require.cache[require.resolve(path.join(RAIZ, 'app', 'calculadora-solicitud.js'))];
  ctx.CalculadoraSolicitud = require(path.join(RAIZ, 'app', 'calculadora-solicitud.js'));
  /* 21-sep-2026 — el escáner de la cédula (encuadre, marco, decodificación, de
     quién son las fotos). Sin cámara en el banco, la página cae a las cajas de
     foto de siempre; lo puro se prueba con cuadros y códigos fabricados. */
  ctx.EscanerCedula = require(path.join(RAIZ, 'app', 'escaner-cedula.js'));
  /* 21-oct-2026 — la captura (la ventana del mejor cuadro, la linterna, el QR).
     No guarda estado, así que la copia compartida no envenena a nadie. Sin
     lienzo de verdad en el banco, la medida de nitidez da null y el bucle sigue
     con la cuenta de antes; las pruebas de la ventana le dan su propia medida
     (pruebas/escaner-captura.test.js). */
  ctx.EscanerCaptura = require(path.join(RAIZ, 'app', 'escaner-captura.js'));
  ctx.Cumplimiento = require(path.join(RAIZ, 'app', 'cumplimiento.js'));
  ctx.MotorReglas = require(path.join(RAIZ, 'app', 'motor.js'));
  ctx.FichaSocio = require(path.join(RAIZ, 'app', 'ficha.js'));
  ctx.RuletaCupo = require(path.join(RAIZ, 'app', 'ruleta.js'));
  ctx.ChatTuGarantia = require(path.join(RAIZ, 'app', 'chat.js'));
  /* 24-nov-2026 — «¿Aún sin respuesta?» (app/sin-respuesta.js): la página lo pide después de chat.js. */
  ctx.SinRespuesta = require(path.join(RAIZ, 'app', 'sin-respuesta.js'));
  /* 25-nov-2026 — el código de invitación (app/invitar.js, sin estado en el módulo).
     `sinInvitar: true` simula que ese <script src> no llegó. */
  if (!o.sinInvitar) ctx.InvitarTG = require(path.join(RAIZ, 'app', 'invitar.js'));
  /* 13-nov-2026 — «Falta tu cédula» en la cuenta. No guarda estado en el
     módulo (cada página arma su controlador), así que la copia compartida no
     envenena a nadie. `sinFaltaCedula: true` simula que no llegó. */
  if (!o.sinFaltaCedula) ctx.FaltaLaCedula = require(path.join(RAIZ, 'app', 'falta-la-cedula.js'));
  /* 5-dic-2026 — LA RESPUESTA LLEGA SOLA: el reloj (app/respuesta-sola.js, sin
     estado en el módulo: cada página arma el suyo). `sinRespuestaSola: true`
     simula que ese <script src> no llegó. */
  if (!o.sinRespuestaSola) ctx.RespuestaSola = require(path.join(RAIZ, 'app', 'respuesta-sola.js'));
  /* 30-dic-2026 — LOS VIDEOS QUE EXPLICAN (app/videos.js y app/videos-app.js; cada
     página arma su cuadro). `sinVideos: true` simula que no llegaron. */
  if (!o.sinVideos) {
    ctx.VideosTG = require(path.join(RAIZ, 'app', 'videos.js'));
    ctx.VideosApp = require(path.join(RAIZ, 'app', 'videos-app.js'));
  }
  vm.createContext(ctx);
  /* 22-dic-2026 — «Olvidé mi contraseña» con código (app/clave-por-sms.js). Corre DENTRO del contexto, como
     actualizar.js: pinta en el documento de la página y usa sus relojes. `sinClavePorSms: true` simula que no llegó. */
  if (!o.sinClavePorSms) vm.runInContext(fs.readFileSync(path.join(RAIZ, 'app', 'clave-por-sms.js'), 'utf8'), ctx, { filename: 'clave-por-sms.js' });
  /* 21-oct-2026 — se actualiza sola. Este corre DENTRO del contexto y no con
     require: lee la ventana de la página (su sessionStorage, su navigator), y
     con require vería los de Node. En el banco no hay service worker, así que
     es el controlador que no hace nada —como en un navegador sin él—, pero la
     vuelta de una recarga suya (la pestaña donde estaba) sí se lee. */
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'app', 'actualizar.js'), 'utf8'), ctx, { filename: 'actualizar.js' });
  const fallos = [];
  [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .forEach((m, i) => {
      try { vm.runInContext(m[1], ctx, { filename: 'play#' + i }); }
      catch (e) { fallos.push(e); }
    });
  /* `almacen` y `sesion` salen a la vista para que una prueba pueda volver a
     abrir el banco con ellos: eso es una recarga.
     21-oct-2026 — y la ventana, para darle a la página un objeto de Node que
     una cadena de P.ev no puede escribir: el Tesseract.js de verdad
     (pruebas/banco-ocr.js) en la prueba de punta a punta del OCR. */
  return { ev: e => vm.runInContext(e, ctx, { filename: 'banco' }), elems, fallos,
           almacen, sesion, hash: () => ctx.location.hash, ventana: ctx };
}


module.exports = { abrirPlay: abrirPlay, RAIZ: RAIZ };
