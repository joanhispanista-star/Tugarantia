/* ============================================================================
 * LAS FOTOS DE LAS PIEZAS DEL SITIO — 26 de diciembre de 2026
 *
 *   node herramientas/piezas/hornear.js faltan             hace las que cambiaron desde la última vez
 *   node herramientas/piezas/hornear.js columnas           hace una (o varias: escalera cedula …)
 *   node herramientas/piezas/hornear.js todo               las hace todas
 *   node herramientas/piezas/hornear.js columnas a=<carpeta> muestras=40   una prueba rápida, con grano, en otra parte
 *   node herramientas/piezas/hornear.js medidas            lo que va escrito en las páginas: la matriz del
 *                                                          vidrio y dónde va cada cifra de la gráfica
 *
 * QUÉ SON. Las cinco fotos de cosas que no existen: el celular de la portada y el de
 * «Instalar la app», la cédula de oro sobre los papeles, la escalera de los siete niveles y
 * las cinco columnas de «Lo que te construyes». Quedan en medios/<foto>.webp, con el fondo
 * del color de la laca: por eso en la página no se les ve la orilla.
 *
 * QUÉ HACE. Abre un Chrome SIN ventana, le mete trazador.js con una escena de escenas.js y
 * la va promediando en la tarjeta de video: unos minutos cada foto. No sale a internet, no
 * instala nada y no gasta créditos de nadie.
 *
 * CUÁNDO SE VUELVE A CORRER. Los altos de las columnas SON las cuentas del motor
 * (columnas.json): el día que cambie la garantía hay que corregir ese archivo y volver a
 * hacer la foto. En medios/piezas.json queda la huella de cada una, y
 * pruebas/las-fotos-dicen-lo-del-motor.test.js avisa cuál se quedó vieja.
 *
 * NECESITA Chrome (TG_CHROME si no está donde siempre) y una tarjeta de video.
 * ==========================================================================*/
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { ESCENAS, FOTOS, vidrio, orilla, rotulos } = require('./escenas.js');
const { DIBUJOS } = require('./pantallas.js');

const AQUI = __dirname;
const MEDIOS = path.join(AQUI, '..', '..', 'medios');
const HECHO = path.join(MEDIOS, 'piezas.json');
const LUGARES = ['pantalla', 'grabado', 'papel'];        // dónde nombra una escena sus dibujos
const trazador = () => fs.readFileSync(path.join(AQUI, 'trazador.js'), 'utf8').replace(/\r\n/g, '\n');
const sinComentarios = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
const pausa = ms => new Promise(k => setTimeout(k, ms));

/** La huella de una foto: todo lo que se ve en ella. Si cambia, hay que volver a hacerla. */
function huella(foto) {
  const F = FOTOS[foto], h = crypto.createHash('sha256').update(sinComentarios(trazador()));
  h.update(JSON.stringify([F.ancho, F.alto, F.corte || null, F.escenas.length > 1 ? orilla() : null]));
  F.escenas.forEach(e => {
    const E = ESCENAS[e]();
    h.update(JSON.stringify(E));
    LUGARES.filter(l => E[l]).forEach(l => h.update(JSON.stringify(DIBUJOS[E[l]]())));
  });
  return h.digest('hex').slice(0, 16);
}
const hechas = () => { try { return JSON.parse(fs.readFileSync(HECHO, 'utf8')).huellas || {}; } catch (e) { return {}; } };
const faltan = () => { const h = hechas(); return Object.keys(FOTOS).filter(f => h[f] !== huella(f) || !fs.existsSync(path.join(MEDIOS, f + '.webp'))); };
function anotar(foto) {
  const h = hechas(), huellas = {};
  Object.keys(FOTOS).forEach(f => { const x = f === foto ? huella(f) : h[f]; if (x) huellas[f] = x; });
  fs.writeFileSync(HECHO, JSON.stringify({ nota: 'Lo escribe herramientas/piezas/hornear.js. Con esto pruebas/las-fotos-dicen-lo-del-motor.test.js sabe si una foto se quedó vieja.', huellas }, null, 2) + '\n', 'utf8');
}

/** Un Chrome sin ventana, mudo y sin red. Se cierra solo cuando termina el trabajo. */
async function conChrome(trabajo) {
  const exe = process.env.TG_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-piezas-'));
  const ch = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + perfil, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--disable-background-networking', '--disable-sync', '--disable-component-update',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  try {
    await new Promise((ok, mal) => {
      let buf = '';
      const t = setTimeout(() => mal(new Error('Chrome no abrió su puerto: ' + buf.slice(-300))), 30000);
      ch.on('error', e => { clearTimeout(t); mal(new Error('No pude abrir Chrome (' + exe + '): ' + e.message)); });
      ch.stderr.on('data', d => { buf += d; const m = /DevTools listening on ws:\/\/([^/\s]+)/.exec(buf); if (m) { clearTimeout(t); ch.puerto = m[1]; ok(); } });
    });
    const hoja = (await (await fetch('http://' + ch.puerto + '/json/list')).json()).find(p => p.type === 'page');
    const ws = new WebSocket(hoja.webSocketDebuggerUrl), esperan = new Map();
    await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('Chrome no contestó')); });
    ws.onmessage = ev => { const m = JSON.parse(ev.data), q = esperan.get(m.id); if (!q) return; esperan.delete(m.id); if (m.error) q.mal(new Error(m.error.message)); else q.ok(m.result); };
    let n = 0;
    const pide = (method, params) => new Promise((ok, mal) => { const id = ++n; esperan.set(id, { ok, mal }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
    const corre = async codigo => {
      const r = await pide('Runtime.evaluate', { expression: codigo, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text);
      return r.result.value;
    };
    const { frameTree } = await pide('Page.getFrameTree');
    const poner = html => pide('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
    return await trabajo({ pide, corre, poner });
  } finally {
    ch.kill(); await pausa(900);
    try { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }); } catch (e) { /* lo borra Windows después */ }
  }
}

/** La foto de un dibujo de pantallas.js, con el fondo transparente. */
async function dibujar(C, cual) {
  const d = DIBUJOS[cual]();
  await C.pide('Emulation.setDeviceMetricsOverride', { width: d.ancho, height: d.alto, deviceScaleFactor: d.escala, mobile: false });
  await C.pide('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await C.poner(d.html);
  await C.corre('Promise.all([...document.images].map(i => i.decode())).then(() => new Promise(k => requestAnimationFrame(() => requestAnimationFrame(() => k(1)))))');
  return 'data:image/png;base64,' + (await C.pide('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: d.ancho, height: d.alto, scale: 1 } })).data;
}
/** Una escena, ya horneada: la foto grande, en PNG. */
async function hornear(escena, F, muestras) {
  return conChrome(async C => {
    const E = ESCENAS[escena](), inicio = Date.now();
    for (const l of LUGARES) if (E[l]) E[l] = await dibujar(C, E[l]);
    await C.pide('Emulation.clearDeviceMetricsOverride');
    await C.poner('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000}canvas{display:block}</style><canvas id="c"></canvas>');
    await C.corre(trazador() + ';1');
    const tarjeta = await C.corre('TRAZADOR.abrir(' + JSON.stringify(E) + ',' + F.ancho + ',' + F.alto + ')');
    for (let van = 0; van < muestras; van += 20) await C.corre('TRAZADOR.andar(' + Math.min(20, muestras - van) + ',6).then(() => 1)');
    const png = await C.corre('TRAZADOR.revelar(' + (E.exposicion || 1) + ')');
    console.log('  ' + escena + ': ' + F.ancho + ' × ' + F.alto + ', ' + muestras + ' muestras, ' + Math.round((Date.now() - inicio) / 1000) + ' s (' + tarjeta + ')');
    return png;
  });
}
async function hacer(foto, op) {
  const F = FOTOS[foto], fotos = [];
  for (const e of F.escenas) fotos.push(await hornear(e, F, op.muestras || F.muestras));
  const r = await conChrome(async C => {
    await C.poner('<!doctype html><meta charset="utf-8">');
    await C.corre(trazador() + ';1');
    return C.corre('TRAZADOR.aweb(' + JSON.stringify(Object.assign({ fotos, corte: F.corte, calidad: F.calidad }, F.escenas.length > 1 ? orilla() : {})) + ')');
  });
  const carpeta = op.a || MEDIOS, salida = path.join(carpeta, foto + '.webp');
  fs.mkdirSync(carpeta, { recursive: true });
  fs.writeFileSync(salida, Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(foto + ': ' + r.ancho + ' × ' + r.alto + ', ' + Math.round(fs.statSync(salida).size / 1024) + ' KB, orillas ' + r.orillas.join(' | '));
  /* Una prueba con pocas muestras tiene grano: no cuenta como hecha. */
  if (!op.a && !op.muestras) anotar(foto);
}

module.exports = { huella, faltan, anotar, conChrome, dibujar };

if (require.main === module) {
  const op = {}, sueltos = process.argv.slice(2).filter(x => { const m = /^(a|muestras)=(.+)$/.exec(x); if (m) op[m[1]] = m[1] === 'a' ? path.resolve(m[2]) : Number(m[2]); return !m; });
  (async () => {
    if (sueltos.length === 0 || sueltos.some(x => !FOTOS[x] && !['todo', 'faltan', 'medidas'].includes(x))) throw new Error('uso: hornear.js faltan | todo | medidas | ' + Object.keys(FOTOS).join(' | ') + '  [a=<carpeta>] [muestras=<n>]');
    if (op.muestras && !op.a) throw new Error('con muestras= di también a=<carpeta>: una prueba no reemplaza la foto del sitio');
    if (sueltos[0] === 'medidas') {
      const v = vidrio();
      console.log('el celular de la portada, en una caja de 550 × ' + v.alto + ' px:\n  matrix3d(' + v.matriz.join(',') + ')\nlas cifras de la gráfica, en % de la foto:');
      rotulos().forEach((r, i) => console.log('  ' + (i + 1) + 'º  left:' + r.izquierda.toFixed(1) + '%;top:' + r.arriba.toFixed(1) + '%'));
      return;
    }
    const van = sueltos.includes('todo') ? Object.keys(FOTOS) : sueltos.includes('faltan') ? faltan() : sueltos;
    if (!van.length) console.log('Las cinco fotos están al día.');
    for (const f of van) await hacer(f, op);
  })().catch(e => { console.error('FALLA: ' + e.message); process.exitCode = 1; });
}
