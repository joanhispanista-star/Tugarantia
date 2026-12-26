/* ============================================================================
 * ARMA LOS VIDEOS DE TU GARANTÍA — 25 de diciembre de 2026
 *
 *   node herramientas/videos/armar.js faltan              arma los que cambiaron desde la última vez
 *   node herramientas/videos/armar.js todo                los arma todos
 *   node herramientas/videos/armar.js video <cuál> <forma>   uno solo; al terminar los que sean, anotar
 *   node herramientas/videos/armar.js fotos <carpeta> <cuál> <forma> 3 41.5 …
 *   node herramientas/videos/armar.js hoja  <archivo.png> <cuál> <forma> [cada cuántos segundos]
 *   node herramientas/videos/armar.js decir               lo que hay que decir, ya en palabras (lo pide voz.py)
 *
 *   <cuál>   para-que-sirve · como-funciona · credito-desvare
 *   <forma>  celular (parado, 720 × 1280) · computador (acostado, 1280 × 720)
 *   grande=<carpeta>  deja además la copia de 1080 × 1920, para WhatsApp y redes
 *   crudo=<carpeta>   guarda ahí las fotos ya unidas, sin sonido (unos 300 MB por
 *                     video): con ellas, cambiar la música tarda un minuto y no
 *                     diez. Si cambió un dibujo, una palabra o la voz (la boca la
 *                     sigue), las rehace.
 *
 * LA VOZ sale de voz/, que la deja voz.py: si cambia una frase o una cifra, se
 * vuelve a correr voz.py ANTES de armar (armar.js no deja seguir con la vieja).
 *
 * UN VIDEO NUEVO. Su nombre en CUALES y en PORTADA_EN, sus palabras en guiones.js, y sus
 * escenas y su música en un archivo propio, <cuál>.js (mira credito-desvare.js). Los dos
 * primeros viven dentro de pelicula.js y musica.js, que son de todos: tocar esos dos
 * archivos obliga a volver a armar los demás.
 *
 * QUÉ HACE. Abre la película en un Chrome SIN ventana (nada se abre ni suena en
 * la pantalla de quien lo corre), le pide cada instante con cuadro(t), le toma
 * foto y ffmpeg une las fotos. Chrome no puede salir a internet: solo ve esta
 * carpeta, servida desde 127.0.0.1.
 *
 * POR QUÉ LAS CIFRAS SALEN DE AQUÍ. Los videos dicen «$100.000 de cupo» y «80
 * centavos de cada peso». Si se escribieran a mano, el día que cambie una regla
 * del motor el video seguiría diciendo la vieja. Al armar, junto a los videos
 * queda medios/videos.json con las cifras y el texto que se usaron, y
 * pruebas/los-videos-dicen-lo-que-la-pagina.test.js falla si se separan.
 *
 * NECESITA Chrome y ffmpeg en el computador (TG_CHROME y TG_FFMPEG si no están
 * donde siempre). No necesita internet ni instala nada.
 * ==========================================================================*/
'use strict';

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const AQUI = __dirname;
const RAIZ = path.join(AQUI, '..', '..');
const MEDIOS = path.join(RAIZ, 'medios');
const FPS = 30;
const FORMAS = { celular: { ancho: 720, alto: 1280 }, computador: { ancho: 1280, alto: 720 } };
const CUALES = ['para-que-sirve', 'como-funciona', 'credito-desvare'];
const { decir } = require('./decir.js');
/* La portada de cada video es un cuadro suyo: el instante que mejor dice de qué trata. */
const PORTADA_EN = { 'para-que-sirve': 7.6, 'como-funciona': 4.5, 'credito-desvare': 8.65 };

/** Las cifras que los videos dicen, tomadas del motor. */
function cifras() {
  const M = require(path.join(RAIZ, 'app', 'motor.js'));
  return { cupo_datos: M.CUPON_KYC_MAXIMO, centavos: Math.round(M.FACTOR_GARANTIA * 100) };
}
function guiones() { return require('./guiones.js')(cifras()); }
/** Lo que hay que decir en cada video, con el segundo en que empieza cada frase. Lo pide voz.py. */
function paraDecir() {
  const g = guiones(), sal = {};
  CUALES.forEach(c => { sal[c] = { dura: g[c].dura, frases: g[c].letras.map(x => ({ desde: x[0], dice: decir(x[2]) })) }; });
  return sal;
}
/** La voz ya grabada: { quien, videos: { <cuál>: { frases, boca } } }. Falla si dice otra cosa que las letras. */
function voz() {
  const v = JSON.parse(fs.readFileSync(path.join(AQUI, 'voz', 'voz.json'), 'utf8')), d = paraDecir();
  CUALES.forEach(c => {
    const oye = (v.videos[c] || { frases: [] }).frases.map(x => x.dice), lee = d[c].frases.map(x => x.dice);
    if (JSON.stringify(oye) !== JSON.stringify(lee)) throw new Error('la voz de «' + c + '» no dice lo mismo que las letras: corre python herramientas/videos/voz.py');
  });
  return v;
}
/** El archivo propio de un video, si lo tiene: sus escenas y su música. */
function suyo(cual) { const f = cual + '.js'; return CUALES.includes(cual) && fs.existsSync(path.join(AQUI, f)) ? f : ''; }
/** La huella de UN video: lo que se ve y se oye en él. Si cambia una palabra, un dibujo, la música o
    la voz suya, hay que volver a armarlo; si cambia la de otro, no. De los guiones cuenta lo que dicen
    (con las cifras puestas), no sus comentarios. Con soloVer, la de lo que se VE (de la voz, solo la
    boca): es el nombre de sus fotos unidas. */
function huella(cual, soloVer) {
  const v = voz(), h = crypto.createHash('sha256').update(JSON.stringify([guiones()[cual], soloVer ? v.videos[cual].boca : [v.quien, v.videos[cual]]]));
  ['pelicula.js', 'pelicula.css', soloVer ? '' : 'musica.js', suyo(cual)].filter(Boolean).forEach(f =>
    h.update(f + '\n' + fs.readFileSync(path.join(AQUI, f), 'utf8').replace(/\r\n/g, '\n') + '\n'));
  return h.digest('hex').slice(0, 16);
}

/* ————— ffmpeg y Chrome ————— */
function ffmpeg(args, conEntrada) {
  const exe = process.env.TG_FFMPEG || 'ffmpeg';
  const f = spawn(exe, ['-v', 'error', '-y'].concat(args), { stdio: [conEntrada ? 'pipe' : 'ignore', 'ignore', 'pipe'], windowsHide: true });
  let error = '';
  f.stderr.on('data', d => { error += d; });
  const fin = new Promise((ok, mal) => {
    f.on('error', e => mal(new Error('No pude correr ffmpeg (' + exe + '): ' + e.message)));
    f.on('close', c => c === 0 ? ok() : mal(new Error('ffmpeg terminó en ' + c + ': ' + error.slice(-700))));
  });
  return { entra: f.stdin, fin };
}

const TIPOS = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg' };
function servir(monedas) {
  const cuantas = fs.readdirSync(monedas).length, v = voz(), bocas = {};
  CUALES.forEach(c => { bocas[c] = v.videos[c].boca; });
  const pagina = cual => '<!DOCTYPE html><html lang="es-CO"><head><meta charset="utf-8"><title>La película</title><link rel="stylesheet" href="pelicula.css"></head><body><script>window.CIFRAS=' +
    JSON.stringify(cifras()) + ';window.MONEDAS=' + cuantas + ';window.BOCAS=' + JSON.stringify(bocas) + ';</script><script src="guiones.js"></script>' + (suyo(cual) ? '<script src="' + suyo(cual) + '"></script>' : '') + '<script src="pelicula.js"></script></body></html>';
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    if (rel === '') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(pagina(u.searchParams.get('v'))); }
    const base = rel.startsWith('moneda/') ? monedas : AQUI, f = path.join(base, rel.replace(/^moneda\//, ''));
    if (path.dirname(f) !== path.normalize(base) || !TIPOS[path.extname(f)] || !fs.existsSync(f)) { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(f)], 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}
function lanzarChrome(dir) {
  const exe = process.env.TG_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  /* La segunda tanda es para que ocupe poca memoria: sin eso, un Chrome abre una docena de procesos.
     Y sin tarjeta de video: medido el 25-dic-2026, cada foto sale en la mitad del tiempo. */
  const ch = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--disable-background-networking', '--font-render-hinting=none',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
    '--disable-gpu', '--renderer-process-limit=1', '--disable-component-update', '--disable-default-apps', '--disable-sync', '--disable-breakpad',
    '--disable-features=SpareRendererForSitePerProcess,Translate,MediaRouter,OptimizationHints,BackForwardCache',
    'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  return new Promise((ok, mal) => {
    let buf = '';
    const t = setTimeout(() => mal(new Error('Chrome no abrió su puerto: ' + buf.slice(-300))), 30000);
    ch.on('error', e => { clearTimeout(t); mal(new Error('No pude abrir Chrome (' + exe + '): ' + e.message)); });
    ch.stderr.on('data', d => { buf += d; const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(buf); if (m) { clearTimeout(t); ok({ ch, ws: m[1] }); } });
  });
}
function hablar(url) {
  const ws = new WebSocket(url);
  let id = 0; const pend = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const q = pend.get(m.id); pend.delete(m.id); m.error ? q.mal(new Error(m.error.message)) : q.ok(m.result); }
  };
  return new Promise((ok, mal) => {
    ws.onerror = e => mal(new Error('ws: ' + (e.message || 'error')));
    ws.onopen = () => ok({
      send: (method, params, sessionId) => new Promise((o, m) => { const i = ++id; pend.set(i, { ok: o, mal: m });
        ws.send(JSON.stringify(Object.assign({ id: i, method, params: params || {} }, sessionId ? { sessionId } : {}))); }),
      close: () => ws.close(),
    });
  });
}

/** Un taller: la moneda en fotos, el servidor y una carpeta de trabajo. Se cierra al final. */
async function taller() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-videos-'));
  const monedas = path.join(dir, 'moneda');
  fs.mkdirSync(monedas);
  await ffmpeg(['-i', path.join(MEDIOS, 'moneda-720.mp4'), '-q:v', '2', path.join(monedas, '%04d.jpg')]).fin;
  const srv = await servir(monedas);
  return { dir, puerto: srv.address().port, cerrar: () => { srv.close(); srv.closeAllConnections && srv.closeAllConnections();
    /* Chrome suelta sus archivos un rato después de cerrarse: sin insistir, quedaban aquí 300 MB por video. */
    setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }); } catch (e) {} }, 900); } };
}
/** Abre la película y devuelve cómo pedirle un cuadro: foto(t) → PNG. */
async function abrir(T, cual, forma, escala) {
  const f = FORMAS[forma];
  const perfil = fs.mkdtempSync(path.join(T.dir, 'chrome-'));
  const { ch, ws } = await lanzarChrome(perfil);
  const N = await hablar(ws);
  const hojas = (await N.send('Target.getTargets')).targetInfos.filter(x => x.type === 'page');
  const targetId = hojas.length ? hojas[0].targetId : (await N.send('Target.createTarget', { url: 'about:blank' })).targetId;
  const { sessionId: S } = await N.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, q) => N.send(m, q, S);
  await s('Runtime.enable'); await s('Page.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: f.ancho, height: f.alto, deviceScaleFactor: escala || 1, mobile: false });
  await s('Page.navigate', { url: 'http://127.0.0.1:' + T.puerto + '/?v=' + cual + '&f=' + forma });
  const ev = async codigo => {
    const r = await s('Runtime.evaluate', { expression: codigo, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('la película falló: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  };
  for (let i = 0; i < 150 && !(await ev('typeof window.cuadro === "function"').catch(() => false)); i++) await new Promise(r => setTimeout(r, 100));
  await ev('window.listo');
  return {
    dura: await ev('window.DUR'), ev,
    /* Para mirar, PNG; para armar, JPEG a 97: pesa seis veces menos y tarda la mitad, y como
       la foto se toma a 1,5 y se achica, no se nota. */
    foto: async (t, rapida) => { await ev('cuadro(' + t + ')');
      return Buffer.from((await s('Page.captureScreenshot', rapida ? { format: 'jpeg', quality: 97, optimizeForSpeed: true } : { format: 'png', optimizeForSpeed: true })).data, 'base64'); },
    cerrar: () => { try { N.close(); } catch (e) {} try { ch.kill(); } catch (e) {} },
  };
}

async function fotos(carpeta, cual, forma, tiempos, escala) {
  fs.mkdirSync(carpeta, { recursive: true });
  const T = await taller(), P = await abrir(T, cual, forma, escala);
  try {
    for (const t of tiempos) fs.writeFileSync(path.join(carpeta, cual + '-' + forma + '-' + String(t).replace('.', '_') + '.png'), await P.foto(+t));
  } finally { P.cerrar(); T.cerrar(); }
}
/** Una hoja con un cuadro cada tantos segundos: para mirar el video de una vez. */
async function hoja(archivo, cual, forma, cada) {
  const T = await taller(), P = await abrir(T, cual, forma, 1);
  const col = forma === 'celular' ? 8 : 5, ancho = forma === 'celular' ? 240 : 384;
  try {
    const n = Math.floor((P.dura - 0.01) / cada) + 1;
    const F = ffmpeg(['-f', 'image2pipe', '-framerate', '1', '-c:v', 'png', '-i', '-', '-vf',
      'scale=' + ancho + ':-1,tile=' + col + 'x' + Math.ceil(n / col) + ':padding=6:color=0x555555', '-frames:v', '1', archivo], true);
    for (let i = 0; i < n; i++) F.entra.write(await P.foto(i * cada));
    F.entra.end(); await F.fin;
  } finally { P.cerrar(); T.cerrar(); }
}

/* La voz manda: la música va 7 decibeles más abajo, baja otro tanto mientras habla y vuelve
   DESPACIO (2,5 s). Medido el 25-dic-2026: con una vuelta rápida subía y bajaba de golpe en cada
   pausa, más de cien veces por video; así queda pareja, 13 a 18 decibeles debajo de la voz. */
const MEZCLA = '[2:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=5dB,asplit[v][w];' +
  '[1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=-7dB[p];[p][w]sidechaincompress=threshold=0.02:ratio=1.6:attack=120:release=2500[m];' +
  '[m][v]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.84:level=disabled[a]';
const BT709 = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
/** Arma un video. Las fotos se toman a 1,5 y se achican: las letras y las orillas quedan limpias. */
async function video(cual, forma, op) {
  op = op || {};
  const T = await taller(), MANOS = +(process.env.TG_MANOS || 2), inicio = Date.now();
  const nombre = cual + '-' + forma, f = FORMAS[forma];
  try {
    const dura = guiones()[cual].dura, total = Math.round(dura * FPS), trozos = [];
    const crudo = op.crudo && path.join(op.crudo, nombre + '-' + huella(cual, true) + '.mkv');
    if (crudo && fs.existsSync(crudo)) trozos.push(crudo);
    else await Promise.all(Array.from({ length: MANOS }, async (_, k) => {
      const a = Math.round(total * k / MANOS), b = Math.round(total * (k + 1) / MANOS), P = await abrir(T, cual, forma, 1.5);
      trozos[k] = path.join(T.dir, 'trozo-' + k + '.mkv');
      try {
        const F = ffmpeg(['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '6',
          '-vf', 'scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-threads', '4'].concat(BT709, [trozos[k]]), true);
        for (let i = a; i < b; i++) { const jpg = await P.foto(i / FPS, true); if (!F.entra.write(jpg)) await new Promise(r => F.entra.once('drain', r)); }
        F.entra.end(); await F.fin;
      } finally { P.cerrar(); }
    }));
    const lista = path.join(T.dir, 'lista.txt');
    fs.writeFileSync(lista, trozos.map(x => "file '" + x.replace(/\\/g, '/') + "'").join('\n'));
    if (crudo && trozos[0] !== crudo) {
      fs.mkdirSync(op.crudo, { recursive: true });
      await ffmpeg(['-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', crudo + '.a-medias.mkv']).fin;
      fs.renameSync(crudo + '.a-medias.mkv', crudo);
    }
    const pista = path.join(T.dir, 'musica.wav');
    require('./musica.js').escribir(pista, guiones()[cual], cual);
    const audio = ['-i', pista, '-i', path.join(AQUI, 'voz', cual + '.m4a'), '-filter_complex', MEZCLA, '-map', '0:v', '-map', '[a]'];
    const armar = (salida, ancho, alto, crf, kbps) => ffmpeg(['-f', 'concat', '-safe', '0', '-i', lista].concat(audio, [
      '-vf', 'scale=' + ancho + ':' + alto + ':flags=lanczos,format=yuv420p'], BT709, [
      /* Perfil «main» y sin rarezas: lo que WhatsApp, Safari y los Android viejos reproducen sin pensarlo. */
      '-c:v', 'libx264', '-preset', 'slower', '-tune', 'animation', '-crf', String(crf), '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 4),
      '-c:a', 'aac', '-b:a', kbps + 'k', '-ac', '2', '-ar', '48000', '-t', String(dura), '-movflags', '+faststart', salida])).fin;
    const mp4 = path.join(op.destino || MEDIOS, nombre + '.mp4');
    /* 27: medido el 25-dic-2026, pesa un tercio menos que 24 y ni ampliado se distingue. */
    await armar(mp4, f.ancho, f.alto, 27, 96);
    if (op.grande) { fs.mkdirSync(op.grande, { recursive: true }); await armar(path.join(op.grande, nombre + '-grande.mp4'), f.ancho * 1.5, f.alto * 1.5, 22, 160); }
    /* La portada del video: lo que se ve antes de tocarlo. */
    const P = await abrir(T, cual, forma, 1), png = path.join(T.dir, 'portada.png');
    try { fs.writeFileSync(png, await P.foto(PORTADA_EN[cual])); } finally { P.cerrar(); }
    await ffmpeg(['-i', png, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', path.join(op.destino || MEDIOS, nombre + '.webp')]).fin;
    const mb = x => (fs.statSync(x).size / 1048576).toFixed(2) + ' MB';
    console.log(nombre + ': ' + dura + ' s, ' + mb(mp4) + ', letras, voz y música' + ' (armado en ' + Math.round((Date.now() - inicio) / 1000) + ' s)');
  } finally { T.cerrar(); }
}
/** Lo que se armó: con esto la prueba sabe si los videos se quedaron atrás. */
const HECHO = path.join(MEDIOS, 'videos.json');
function anotar() {
  const g = guiones(), que = { nota: 'Lo escribe herramientas/videos/armar.js. Con esto pruebas/los-videos-dicen-lo-que-la-pagina.test.js sabe si los videos se quedaron atrás.',
    huellas: {}, cifras: cifras(), voz: voz().quien, segundos: {} };
  CUALES.forEach(c => { que.huellas[c] = huella(c); que.segundos[c] = g[c].dura; });
  fs.writeFileSync(HECHO, JSON.stringify(que, null, 2) + '\n', 'utf8');
}
/** Los que cambiaron desde la última vez que se armaron, o no se han armado nunca. */
function faltan() {
  let h = {}; try { h = JSON.parse(fs.readFileSync(HECHO, 'utf8')).huellas || {}; } catch (e) { /* no hay ninguno */ }
  return CUALES.filter(c => h[c] !== huella(c) || Object.keys(FORMAS).some(f => !fs.existsSync(path.join(MEDIOS, c + '-' + f + '.mp4'))));
}

module.exports = { cifras, guiones, huella, suyo, paraDecir, voz, CUALES, FORMAS, FPS };

if (require.main === module) {
  const sueltos = process.argv.slice(2).filter(x => !/^(grande|destino|crudo)=/.test(x));
  const op = {}; process.argv.slice(2).forEach(x => { const m = /^(grande|destino|crudo)=(.+)$/.exec(x); if (m) op[m[1]] = path.resolve(m[2]); });
  const [que, a, b, c, ...resto] = sueltos;
  const bien = (cual, forma) => { if (!CUALES.includes(cual) || !FORMAS[forma]) throw new Error('¿cuál y en qué forma? ' + CUALES.join(' · ') + ' / ' + Object.keys(FORMAS).join(' · ')); };
  (async () => {
    if (que === 'todo' || que === 'faltan') { for (const cual of que === 'todo' ? CUALES : faltan()) for (const forma of Object.keys(FORMAS)) await video(cual, forma, op); if (!op.destino) anotar(); }
    else if (que === 'video') { bien(a, b); await video(a, b, op); }
    else if (que === 'fotos') { bien(b, c); await fotos(path.resolve(a), b, c, resto, +(process.env.TG_ESCALA || 1)); }
    else if (que === 'hoja') { bien(b, c); await hoja(path.resolve(a), b, c, +(resto[0] || 1.5)); }
    else if (que === 'anotar') anotar();
    else if (que === 'decir') process.stdout.write(JSON.stringify(paraDecir()));
    else throw new Error('uso: armar.js faltan | todo | video <cuál> <forma> | fotos <carpeta> <cuál> <forma> <segundos…> | hoja <archivo.png> <cuál> <forma> [cada] | decir | anotar');
  })().then(() => setTimeout(() => process.exit(0), 1500), e => { console.error('FALLA: ' + e.message); setTimeout(() => process.exit(1), 1500); });
}
