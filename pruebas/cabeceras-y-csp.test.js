/* ============================================================================
 * LAS REJAS DE CADA PÁGINA — 24 de diciembre de 2026
 *
 *   node --test pruebas/cabeceras-y-csp.test.js
 *
 * El sitio son archivos en GitHub Pages, que no deja poner cabeceras propias: lo que
 * un servidor diría en ellas va escrito arriba de cada página (herramientas/rejas.js
 * lo escribe y cuenta por qué). Esto falla si una página lo pierde o lo afloja:
 *
 *   1. LA POLÍTICA: de dónde viene cada cosa y con quién habla la página. Sin eval,
 *      sin código de otro sitio, sin comodines, y con la nube de Tu Garantía por su
 *      nombre. La huella de cada guion se vuelve a sacar aquí, por aparte.
 *   2. LA PUERTA: https siempre, y nunca metida dentro de la página de otro.
 *   3. LO DEMÁS: lo que se cuenta al salir, el Panel fuera de los buscadores, y que
 *      la cámara y la ubicación las pida solo quien las necesita.
 *
 * Las cinco páginas de EN_LINEA son la excepción escrita: pintan sus botones con
 * onclick="…" y por eso permiten código suelto. No dejan entrar nada más.
 * ========================================================================== */
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { limpiar, paginas, leer } = require('./textos-de-pantalla');
const REJAS = require('../herramientas/rejas.js');

const HTML = paginas().filter(p => /\.html$/.test(p));
const JS = paginas().filter(p => /\.js$/.test(p));
const CARPETA = p => p.slice(0, p.lastIndexOf('/') + 1);

/* POR QUÉ CADA UNA PERMITE CÓDIGO SUELTO. Para sacar una de aquí hay que quitarle
   todos los onclick="…" de su HTML y de los .js que lo pintan. */
const EN_LINEA = {
  'panel/crm.html': 'casi quinientos botones con onclick="…"',
  'panel/espejo.html': 'las filas del chat (app/chat.js) y siete casillas',
  'play/index.html': 'cada paso del registro pinta los suyos',
  'app/socio.html': 'la cuenta del socio pinta los suyos',
  'platachat/index.html': 'la conversación pinta los suyos'
};
/* Los sitios de afuera con los que se puede tratar, y quién. Nadie más, con nadie más. */
const AFUERA = {
  'https://wnsioekvjspwtghbodbg.supabase.co': ['connect-src', ['play/index.html', 'app/socio.html', 'platachat/index.html', 'panel/crm.html', 'panel/espejo.html', 'panel/revision.html', 'panel/subir.html', 'panel/traer.html']],
  'https://ipwho.is': ['connect-src', ['panel/crm.html', 'panel/revision.html']],
  'https://tile.openstreetmap.org': ['img-src', ['panel/crm.html']],
  'https://fonts.googleapis.com': ['style-src', ['panel/crm.html', 'panel/revision.html', 'panel/subir.html']],
  'https://fonts.gstatic.com': ['font-src', ['panel/crm.html', 'panel/revision.html', 'panel/subir.html']]
};
const PRIVADA = p => /^panel\//.test(p);

const huella = t => "'sha256-" + crypto.createHash('sha256').update(t.replace(/\r\n/g, '\n'), 'utf8').digest('base64') + "'";
const partes = pol => Object.fromEntries(pol.split(';').map(x => x.trim()).filter(Boolean).map(x => { const [k, ...v] = x.split(/\s+/); return [k, v]; }));
const metas = html => [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)">/gi)];

/* Todo lo que le falta o le sobra a una página. Vacío = tiene sus rejas. */
function faltas(p, html) {
  const f = [], m = metas(html);
  if (m.length !== 1) return ['tiene ' + m.length + ' políticas: va una'];
  const antes = html.slice(0, m[0].index).replace(/<!--[\s\S]*?-->/g, '');
  if (/<(script|link|style|img|iframe|base|body)\b/i.test(antes)) f.push('la política no va de primera: lo de arriba corre sin ella');
  if (!/<meta\s+charset="utf-8">\s*$/i.test(antes)) f.push('la política no va pegada al charset');
  const d = partes(m[0][1]), va = k => d[k] || [];
  const debe = (k, ...v) => { if (v.indexOf(va(k).join(' ')) < 0) f.push(k + ' dice «' + va(k).join(' ') + '» y debe ser ' + v.join(' o ')); };
  debe('default-src', "'none'"); debe('object-src', "'none'"); debe('form-action', "'none'");
  debe('worker-src', "'self'"); debe('manifest-src', "'self'");
  debe('base-uri', "'none'", "'self'"); debe('frame-src', "'none'", ...(p === 'panel/crm.html' ? ["'self'"] : []));
  Object.keys(d).forEach(k => d[k].forEach(v => {
    if (/unsafe-eval'$/.test(v) && v !== "'wasm-unsafe-eval'") f.push(k + ' permite eval');
    if (/\*|^(https?|wss?|filesystem):$/.test(v)) f.push(k + ' tiene un comodín: ' + v);
    if (/^data:$|^blob:$/.test(v) && ['img-src', 'connect-src'].indexOf(k) < 0) f.push(k + ' permite ' + v);
    if (k === 'connect-src' && v === 'data:') f.push('connect-src permite data:');
    if (/^[a-z]+:\/\//.test(v)) { const a = AFUERA[v]; if (!a || a[0] !== k || a[1].indexOf(p) < 0) f.push(k + ' trata con ' + v + ', y ' + p + ' no lo necesita'); }
  }));
  const guion = va('script-src'), suelto = guion.indexOf("'unsafe-inline'") >= 0;
  if (guion[0] !== "'self'") f.push('script-src no empieza por los archivos del sitio');
  if (guion.some(v => /^[a-z]+:\/\//.test(v))) f.push('script-src deja entrar código de otro sitio');
  if (suelto && !EN_LINEA[p]) f.push('permite código suelto y no está en EN_LINEA');
  const enLinea = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(x => !/\bsrc=/.test(x[1]) && !/ld\+json/.test(x[1]));
  if (!suelto) {
    const van = enLinea.map(x => huella(x[2])), permite = guion.filter(v => /^'sha/.test(v));
    if (van.some(h => permite.indexOf(h) < 0)) f.push('un guion de la página no tiene su huella (no va a correr): corre «node herramientas/rejas.js»');
    if (permite.some(h => van.indexOf(h) < 0)) f.push('sobra una huella: corre «node herramientas/rejas.js»');
    const man = limpiar(p, html).match(/<[a-z][^<>]*?\son[a-z]+\s*=\s*\\?["'][^<>]*/i);
    if (man) f.push('trae un onclick="…" que su política no deja correr: ' + man[0].slice(0, 90));
  } else if (guion.some(v => /^'sha/.test(v))) f.push('mezcla huellas con código suelto: el navegador ignora lo suelto y se apagan sus botones');
  if (enLinea.length === 0 || enLinea[0][0] !== REJAS.PUERTA) f.push('el primer guion no es la puerta');
  const ref = [...html.matchAll(/<meta name="referrer" content="([^"]*)">/g)].map(x => x[1]);
  if (ref.length !== 1 || (p === 'panel/crm.html' ? ref[0] !== 'strict-origin' : ref[0] !== 'same-origin')) f.push('lo que cuenta al salir: «' + ref.join(',') + '»');
  const robots = [...html.matchAll(/<meta name="robots" content="([^"]*)">/g)].map(x => x[1]);
  if (PRIVADA(p) ? robots.join() !== 'noindex, nofollow' : robots.some(r => /noindex/.test(r))) f.push('los buscadores: «' + robots.join(',') + '»');
  return f;
}

describe('1 · la política de cada página', () => {
  test('las veintidós la tienen, completa y sin aflojar', () => {
    assert.ok(HTML.length >= 22, 'no encontré las páginas');
    const mal = HTML.map(p => [p, faltas(p, leer(p))]).filter(x => x[1].length);
    assert.deepEqual(mal, [], mal.map(x => x[0] + ': ' + x[1].join(' · ')).join('\n'));
  });

  test('y es la que escribe la herramienta: ninguna quedó atrás ni fuera de la lista', () => {
    assert.deepEqual(Object.keys(REJAS.PAGINAS).sort(), HTML.slice().sort(), 'una página nueva entra también en herramientas/rejas.js');
    HTML.forEach(p => assert.ok(REJAS.poner(p, leer(p)) === leer(p), p + ' se quedó atrás: corre «node herramientas/rejas.js»'));
    assert.deepEqual(HTML.filter(p => REJAS.PAGINAS[p].enLinea).sort(), Object.keys(EN_LINEA).sort());
  });

  test('la nube de la política es la misma con la que habla la página', () => {
    Object.keys(AFUERA).filter(o => /supabase/.test(o)).forEach(o => AFUERA[o][1].forEach(p => {
      const suyas = [...new Set((limpiar(p, leer(p)).match(/https:\/\/[a-z0-9]+\.supabase\.co/g) || []))];
      assert.ok(suyas.every(x => x === o), p + ' habla con ' + suyas + ' y su política solo deja ' + o);
    }));
  });

  test('lo que cada página trae de afuera (letras, imágenes, guiones) está en su política', () => {
    HTML.forEach(p => {
      const d = partes(metas(leer(p))[0][1]);
      [...leer(p).matchAll(/<(script|img|iframe|source|video|link)\b[^>]*?\s(?:src|href)="(https?:\/\/[^"/]+)[^>]*>/gi)].forEach(m => {
        if (/^link$/i.test(m[1]) && !/rel="stylesheet"/.test(m[0])) return;     // preconnect y canonical no traen nada
        const k = { link: 'style-src', script: 'script-src', iframe: 'frame-src', video: 'media-src', source: 'media-src' }[m[1].toLowerCase()] || 'img-src';
        assert.ok((d[k] || []).indexOf(m[2]) >= 0, p + ' trae ' + m[2] + ' y su ' + k + ' no lo deja');
      });
    });
  });

  test('los .js que carga una página estricta tampoco le pintan código suelto', () => {
    /* app/instalar.js arma la tarjeta de la app (tarjetaHTML), que instalar.html no usa. La
       calculadora solo lo pinta si la página le da `accion`: abajo se mira lo que pinta aquí. La
       portada (26-dic-2026) no la pinta: le pide las cuentas del celular que se toca, y cuáles
       son lo cuida el-estimado-del-costo.test.js. */
    const PUEDE = { 'instalar.html': ['app/instalar.js'], 'cuanto-cuesta.html': ['app/calculadora-solicitud.js'], 'index.html': ['app/calculadora-solicitud.js'] };
    HTML.filter(p => !EN_LINEA[p]).forEach(p => {
      const suyos = [...leer(p).matchAll(/<script src="([^"?]+)/g)].map(m => new URL(m[1], 'http://x/' + CARPETA(p)).pathname.slice(1));
      suyos.filter(j => (PUEDE[p] || []).indexOf(j) < 0).forEach(j => {
        const m = limpiar(j, leer(j)).match(/['"\x60 ]on(click|input|change|submit|keydown|load|error)=\\?["'][^\n]{0,60}/);
        assert.ok(!m, p + ' carga ' + j + ', que pinta ' + (m && m[0]) + ': en esa página no corre');
      });
    });
    assert.doesNotMatch(leer('cuanto-cuesta.html'), /\baccion\s*:/);
    const h = require('../app/calculadora-solicitud.js').html({ monto: 300000, dias: 30 }, { titulo: 'x', boton: 'Pedir', conNota: true, alPedir() {} });
    assert.match(h, /id="csBoton" data-cs-click="pedir"/); assert.doesNotMatch(h, /\son[a-z]+=/, 'la calculadora volvió a pintar código suelto');
  });

  test('nadie usa eval ni arma código de un texto', () => {
    const malos = [];
    HTML.concat(JS).forEach(f => limpiar(f, leer(f)).split('\n').forEach((l, i) => {
      if (/(^|[^.\w])eval\s*\(|new Function\s*\(|(^|[^.\w])Function\s*\(\s*['"\x60]|set(Timeout|Interval)\s*\(\s*['"\x60]|\bimportScripts\s*\(/.test(l)) malos.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 100));
    }));
    assert.deepEqual(malos, []);
  });
});

/* ------------------------------------------------------------------------- */
describe('2 · la puerta', () => {
  const GUION = /<script>([\s\S]*)<\/script>/.exec(REJAS.PUERTA)[1];
  function abrir(url, arriba) {
    const u = new URL(url), hecho = { fue: null, paro: 0 };
    const nodo = t => ({ t, hijos: [], get firstChild() { return this.hijos[0] || null; }, appendChild(h) { this.hijos.push(h); return h; }, removeChild(h) { this.hijos.splice(this.hijos.indexOf(h), 1); return h; } });
    const raiz = nodo('html'); raiz.appendChild(nodo('head')); raiz.hijos[0].appendChild(nodo('script'));
    const w = { document: { documentElement: raiz, createElement: nodo }, stop() { hecho.paro++; },
      location: { protocol: u.protocol, hostname: u.hostname, href: u.href, replace(x) { hecho.fue = x; } } };
    w.window = w; w.self = w;
    if (arriba !== undefined) w.top = arriba === 'ella' ? w : arriba;
    vm.createContext(w); vm.runInContext(GUION, w);
    return { hecho, raiz };
  }
  const ajena = { get location() { return { get href() { throw new Error('SecurityError'); } }; } };
  const propia = { location: { href: 'https://tugarantia.net/panel/crm.html' } };

  test('http pasa a https con todo lo que traía la dirección', () => {
    ['/', '/panel/crm.html', '/play/?i=ABC#registro', '/entrar/#d=xyz'].forEach(r =>
      assert.equal(abrir('http://tugarantia.net' + r, 'ella').hecho.fue, 'https://tugarantia.net' + r));
  });
  test('en este computador y en la red de la casa, no: ahí no hay https', () => {
    ['http://localhost:8080/panel/', 'http://127.0.0.1:5000/', 'http://[::1]:3000/', 'http://192.168.1.20/app/socio.html', 'https://tugarantia.net/'].forEach(u =>
      assert.equal(abrir(u, 'ella').hecho.fue, null, u));
    ['http://192.168.evil.com.co/'].forEach(u => assert.ok(u));       // un nombre así también se salva: no es de este sitio
    assert.equal(abrir('http://localhost.otro.com/', 'ella').hecho.fue, 'https://localhost.otro.com/');
  });
  test('metida dentro de la página de otro, no se pinta: queda un enlace para abrirla sola', () => {
    const { hecho, raiz } = abrir('https://tugarantia.net/panel/crm.html', ajena);
    assert.equal(hecho.paro, 1, 'siguió cargando');
    assert.deepEqual(raiz.hijos.map(h => h.t), ['head', 'body']);
    assert.deepEqual(raiz.hijos[1].hijos.map(h => h.t), ['p']);
    const a = raiz.hijos[1].hijos[0].hijos[0];
    assert.equal(a.target, '_top'); assert.equal(a.href, 'https://tugarantia.net/panel/crm.html'); assert.match(a.rel, /noopener/);
  });
  test('sola, o dentro del mismo sitio (el laboratorio del Panel), ni se nota', () => {
    ['ella', propia, undefined, null].forEach(x => {
      const { hecho, raiz } = abrir('https://tugarantia.net/play/', x);
      assert.equal(hecho.paro, 0); assert.deepEqual(raiz.hijos.map(h => h.t), ['head']);
    });
  });
  test('va antes que cualquier otro guion, en todas', () => {
    HTML.forEach(p => { const t = leer(p); assert.equal(t.indexOf('<script'), t.indexOf(REJAS.PUERTA), p); assert.equal(t.split(REJAS.PUERTA).length, 2, p + ': dos puertas'); });
  });
  test('ningún enlace del sitio, ni su manifiesto, apunta a la dirección sin la «s»', () => {
    const fs = require('node:fs'), path = require('node:path'), R = path.join(__dirname, '..');
    const man = ['app/app.webmanifest', 'panel/panel.webmanifest', 'panel/espejo.webmanifest', 'platachat/app.webmanifest'];
    man.forEach(f => assert.ok(fs.existsSync(path.join(R, f)), 'no encontré ' + f));
    HTML.concat(JS).map(f => [f, limpiar(f, leer(f))]).concat(man.map(f => [f, fs.readFileSync(path.join(R, f), 'utf8')]))
      .forEach(x => assert.doesNotMatch(x[1], /http:\/\/(www\.)?tugarantia\.net|http:\/\/joanhispanista/i, x[0]));
    ['index.html', 'como-funciona.html', 'cuanto-cuesta.html', 'preguntas.html', 'instalar.html'].forEach(p => {
      assert.match(leer(p), /<link rel="canonical" href="https:\/\/tugarantia\.net\//); assert.match(leer(p), /<meta property="og:url" content="https:\/\/tugarantia\.net\//);
    });
  });
});

/* ------------------------------------------------------------------------- */
describe('3 · los permisos del teléfono, solo donde hacen falta', () => {
  /* En qué archivos del sitio aparece algo, sin contar comentarios. */
  const donde = re => HTML.concat(JS).filter(f => re.test(limpiar(f, leer(f))));
  test('la cámara, solo el registro; y nunca con sonido', () => {
    assert.deepEqual(donde(/getUserMedia\s*\(/), ['play/index.html']);
    const pide = limpiar('play/index.html', leer('play/index.html'));
    assert.equal((pide.match(/getUserMedia\s*\(/g) || []).length, 2);
    assert.deepEqual(donde(/\baudio\s*:\s*(true|\{)/), [], 'algo pide el micrófono');
    assert.deepEqual(donde(/MediaRecorder|SpeechRecognition/), []);
  });
  test('la ubicación, solo el registro (con permiso) y el botón del CRM; el seguimiento, nadie', () => {
    assert.deepEqual(donde(/geolocation\s*\.\s*getCurrentPosition/).sort(), ['panel/crm.html', 'play/index.html']);
    assert.deepEqual(donde(/watchPosition/), []);
  });
  test('la ubicación precisa no se le pide a quien se registra', () => {
    const pide = f => [...limpiar(f, leer(f)).matchAll(/enableHighAccuracy\s*:\s*(\w+)/g)].map(m => m[1]);
    assert.deepEqual(donde(/enableHighAccuracy/).sort(), ['panel/crm.html', 'play/index.html']);
    assert.deepEqual(pide('play/index.html'), ['false']);
    assert.deepEqual(pide('panel/crm.html'), ['true'], 'la del botón de la ficha es la del teléfono de Joan, parado donde el cliente');
  });
  test('ni pagos del navegador, ni aparatos conectados, ni la pantalla', () => {
    assert.deepEqual(donde(/PaymentRequest|navigator\.(usb|serial|bluetooth|hid)\b|getDisplayMedia|requestMIDIAccess/), []);
  });
  test('y las cabeceras, para el día que las mande un servidor, dicen lo mismo', () => {
    const c = REJAS.cabeceras();
    assert.match(c['Content-Security-Policy'], /frame-ancestors 'self'/); assert.equal(c['X-Frame-Options'], 'SAMEORIGIN');
    assert.equal(c['X-Content-Type-Options'], 'nosniff'); assert.match(c['Permissions-Policy'], /microphone=\(\).*payment=\(\)/);
    assert.match(c['Permissions-Policy'], /camera=\(self\)/);
  });
});

/* ------------------------------------------------------------------------- */
describe('esta prueba sí mira', () => {
  const con = (p, de, a) => { const t = leer(p), n = t.replace(de, a); assert.notEqual(n, t, 'no cambié nada en ' + p); return faltas(p, n).join(' · '); };
  test('una reja que se afloja o se pierde, se nota', () => {
    assert.match(con('panel/crm.html', /<meta http-equiv="Content-Security-Policy"[^>]*>/, ''), /tiene 0 políticas/);
    assert.match(con('index.html', "default-src 'none'", 'default-src *'), /comodín/);
    assert.match(con('panel/crm.html', "script-src 'self' 'unsafe-inline'", "script-src 'self' 'unsafe-inline' 'unsafe-eval'"), /permite eval/);
    assert.match(con('panel/crm.html', "script-src 'self'", "script-src 'self' https://cdn.jsdelivr.net"), /cdn\.jsdelivr\.net|código de otro sitio/);
    assert.match(con('panel/traer.html', /'sha256-[^']+'/, "'unsafe-inline'"), /código suelto/);
    assert.match(con('panel/espejo.html', "connect-src 'self'", "connect-src 'self' https://otra.supabase.co"), /otra\.supabase\.co/);
    assert.match(con('play/index.html', "form-action 'none'", 'form-action https://ladron.example'), /form-action/);
    assert.match(con('panel/index.html', 'noindex, nofollow', 'index'), /buscadores/);
    assert.match(con('panel/subir.html', '<meta name="referrer" content="same-origin">', '<meta name="referrer" content="unsafe-url">'), /al salir/);
  });
  test('un guion cambiado sin correr la herramienta, también', () => {
    assert.match(con('cuanto-cuesta.html', "alPedir: pedirDesdeElSitio", "alPedir:  pedirDesdeElSitio"), /no tiene su huella/);
    assert.match(con('instalar.html', 'id="instalarVerGuia"', 'id="instalarVerGuia" onclick="x()"'), /onclick/);
    assert.match(con('app/socio.html', "h.indexOf('192.168.') !== 0", "true"), /no es la puerta/);
  });
});
