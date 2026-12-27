/* ============================================================================
 * EL SITIO EN PESTAÑAS — 21 de diciembre de 2026 (v185)
 *
 *   node --test pruebas/el-sitio-en-pestanas.test.js
 *
 * Joan, el 21-dic, sobre la portada de tugarantia.net: «cuando se abre desde el
 * computador lo abre como para celular y queda vertical, aparte tiene mucha
 * información escrita, quiero quitar todo eso y solo dejar la información básica
 * del problema que resuelve», y lo demás, «que se vea en otras pestañas».
 *
 * Lo que salió: una portada corta (un titular, tres cifras, tres capítulos y una
 * moneda que gira) y cuatro pestañas con lo que la portada explicaba, mudado
 * palabra por palabra: «Cómo funciona», «Cuánto cuesta», «Preguntas» e
 * «Instalar la app».
 *
 * Partir una página en cinco abre cinco maneras nuevas de dañarla, y cada
 * sección de aquí cuida una:
 *
 *   1. LO COMÚN SE SEPARA. La hoja, la cabecera y el pie van escritos en las
 *      cinco; se cambian en la portada y los copia herramientas/sitio-comun.js.
 *      Si una se queda atrás, se dice aquí y no cuando alguien la vea distinta.
 *   2. UN ENLACE QUE NO LLEVA A NINGUNA PARTE. Cada página tiene su título, su
 *      dirección y su descripción, y todo lo que enlaza existe.
 *   3. LOS ENLACES DE ANTES. La portada tenía tres anclas (#pedir, #escalera,
 *      #instalar) y hay enlaces viejos guardados y mandados por WhatsApp: caen
 *      en la pestaña donde vive ahora cada una.
 *   4. EL VIDEO LE CUESTA A QUIEN NO LO PIDIÓ. La moneda no se baja con ahorro
 *      de datos, ni en 2G, ni si la persona pidió menos movimiento; no pasa por
 *      el service worker; y sin ella la portada dice lo mismo, con su foto.
 *   5. LO QUE LA PORTADA PROMETE. Dice lo que Joan pidió que dijera y nada que
 *      el motor no calcule: sus cifras se comparan con el código, «te
 *      respondemos el mismo día» nunca va sin su hora de corte («si pides
 *      antes de las 6 p. m.») ni sin «la revisa una persona», y la palabra
 *      «aprobado» no aparece como promesa en ninguna de las cinco.
 *   6. QUE VUELVA A CRECER. La portada tiene tope de palabras, y desde la v186
 *      también «Cómo funciona» e «Instalar la app» (Joan, al verlas ese mismo
 *      día: «quita toda esa información, quiero que la gente lea lo mínimo»).
 *      Cada respuesta de «Preguntas» es una frase que ya está en otra página del
 *      sitio, o una de las diez que se quedaron viviendo solo ahí cuando «Cómo
 *      funciona» se recortó, escritas una por una en esta prueba: ahí no nace
 *      ninguna promesa nueva sin que alguien la escriba aquí.
 *
 * Lo que estas pruebas NO ven: cómo se ve. Eso se le preguntó a un navegador de
 * verdad, sin ventana, antes de publicar: las cinco páginas en dieciocho anchos, de
 * 320 a 1920 px, buscando textos fuera de la pantalla, cortados por su caja o
 * montados uno sobre otro, y enlaces tapados (al navegador se le pregunta qué hay
 * en el centro de cada uno). Salieron tres cosas, las tres en el celular más
 * angosto; la sección 7 cuida que sus arreglos no se borren sin querer.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const SITIO = require('./sitio-publico.js');
const HERRAMIENTA = require('../herramientas/sitio-comun.js');
const M = require('../app/motor.js');
const CS = require('../app/calculadora-solicitud.js');

const RAIZ = SITIO.RAIZ;
const ORIGEN = 'https://tugarantia.net/';
const existe = f => fs.existsSync(path.join(RAIZ, f));
const sinComentarios = html => html.replace(/<!--[\s\S]*?-->/g, ' ');
const veces = (t, x) => t.split(x).length - 1;
const cop = n => '$' + Number(n).toLocaleString('es-CO');
const meta = (html, re) => { const m = re.exec(html); return m ? m[1] : null; };
/* Lo que va entre <main> y </main>: lo propio de cada página, sin cabecera ni pie. */
const principal = html => {
  const i = html.search(/^<main\b/m), j = html.indexOf('</main>');
  assert.ok(i > 0 && j > i, 'no encontré el <main> de la página');
  return html.slice(i, j);
};
/* Los <script> escritos en la página (sin src), fuera de comentarios. */
const guionesDe = html => [...sinComentarios(html).matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);

const PORTADA = SITIO.leer(SITIO.PORTADA);

/* ==========================================================================
 * 1. LO COMÚN ES UNO SOLO
 * ======================================================================== */
describe('1 · cinco páginas, y lo común es uno solo', () => {

  test('en la raíz no hay ninguna página por fuera de la lista', () => {
    /* Las que están en git, que son las que se publican; en una copia sin git, las que
       haya en la carpeta. Una sexta página que no esté en la lista de la herramienta no
       recibe la cabecera ni la vigila ninguna prueba que pida «las del sitio». */
    let enLaRaiz = [];
    try {
      enLaRaiz = execFileSync('git', ['ls-files', '*.html'], { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
        .split(/\r?\n/).filter(f => f && !f.includes('/'));
    } catch (e) { enLaRaiz = []; }
    if (!enLaRaiz.length) enLaRaiz = fs.readdirSync(RAIZ).filter(f => /\.html?$/i.test(f));
    assert.deepEqual(enLaRaiz.sort(), SITIO.PAGINAS.slice().sort(),
      'una página de la raíz no está en herramientas/sitio-comun.js (o al revés)');
  });

  test('los nombres de pruebas/sitio-publico.js son los de la herramienta', () => {
    assert.equal(SITIO.PORTADA, HERRAMIENTA.MADRE);
    assert.equal(SITIO.PORTADA, 'index.html');
    assert.deepEqual([SITIO.COMO_FUNCIONA, SITIO.CUANTO_CUESTA, SITIO.PREGUNTAS, SITIO.INSTALAR].sort(), HERRAMIENTA.HIJAS.slice().sort());
    assert.deepEqual(SITIO.PAGINAS, HERRAMIENTA.PAGINAS);
    assert.equal(SITIO.PAGINAS.length, 5);
    SITIO.PAGINAS.forEach(p => assert.ok(existe(p), p + ' no existe'));
  });

  test('cada página trae los tres trozos comunes, una vez y en su orden', () => {
    SITIO.todas().forEach(({ pagina, html }) => {
      let antes = -1;
      HERRAMIENTA.TROZOS.forEach(t => {
        assert.equal(veces(html, t.desde), 1, pagina + ': «' + t.desde + '» tiene que estar una vez');
        assert.equal(veces(html, t.hasta), 1, pagina + ': «' + t.hasta + '» tiene que estar una vez');
        assert.ok(html.indexOf(t.desde) > antes, pagina + ': ' + t.nombre + ' está fuera de su sitio');
        antes = html.indexOf(t.hasta);
        assert.ok(antes > html.indexOf(t.desde), pagina + ': ' + t.nombre + ' termina antes de empezar');
      });
    });
  });

  test('ninguna pestaña se quedó atrás: a la herramienta no le queda nada por copiar', () => {
    const debe = HERRAMIENTA.sincronizar(SITIO.leer);
    HERRAMIENTA.HIJAS.forEach(h => {
      assert.ok(debe[h] === SITIO.leer(h),
        h + ' tiene lo común distinto del de index.html. Se arregla con: node herramientas/sitio-comun.js');
    });
  });

  test('y lo dice también por la línea de comandos, sin escribir nada', () => {
    const antes = SITIO.PAGINAS.map(p => fs.readFileSync(path.join(RAIZ, p)));
    const salida = execFileSync(process.execPath, [path.join(RAIZ, 'herramientas', 'sitio-comun.js'), '--revisar'], { cwd: RAIZ, encoding: 'utf8' });
    assert.equal(veces(salida, 'igual'), 4, salida);
    SITIO.PAGINAS.forEach((p, i) => assert.ok(antes[i].equals(fs.readFileSync(path.join(RAIZ, p))), '--revisar escribió en ' + p));
  });

  test('la herramienta copia lo que cambió en la portada, y solo eso', () => {
    /* Con páginas de mentira: nada de esto toca el disco. */
    const paginas = {};
    SITIO.PAGINAS.forEach(p => { paginas[p] = SITIO.leer(p); });
    const NUEVO = '<a href="preguntas.html">Preguntas y respuestas</a>';
    assert.ok(veces(paginas['index.html'], '<a href="preguntas.html">Preguntas</a>') >= 3);
    paginas['index.html'] = paginas['index.html'].split('<a href="preguntas.html">Preguntas</a>').join(NUEVO);
    const debe = HERRAMIENTA.sincronizar(p => paginas[p]);
    HERRAMIENTA.HIJAS.forEach(h => {
      const marcado = '<a href="preguntas.html"' + HERRAMIENTA.AQUI + '>Preguntas y respuestas</a>';
      assert.equal(veces(debe[h], h === 'preguntas.html' ? marcado : NUEVO), 3, h + ': el cambio de la cabecera y del pie no llegó');
      assert.equal(veces(debe[h], '>Preguntas</a>'), 0, h + ': quedó el texto de antes');
      /* Lo propio de la página no se toca. */
      assert.equal(principal(debe[h]), principal(paginas[h]), h + ': la herramienta tocó lo que no es común');
      assert.equal(meta(debe[h], /<title>([^<]+)<\/title>/), meta(paginas[h], /<title>([^<]+)<\/title>/));
    });
  });

  test('si a una página le falta una marca, o la trae dos veces, la herramienta no escribe: avisa', () => {
    const paginas = {};
    SITIO.PAGINAS.forEach(p => { paginas[p] = SITIO.leer(p); });
    const con = (pagina, html) => () => HERRAMIENTA.sincronizar(p => (p === pagina ? html : paginas[p]));
    assert.throws(con('instalar.html', paginas['instalar.html'].replace('<!-- sitio:fin-pie -->', '')), /instalar\.html: no encuentro dónde termina el pie/);
    assert.throws(con('index.html', paginas['index.html'].replace('/* sitio:comun', '/* sitio')), /index\.html: no encuentro dónde empieza la hoja común/);
    assert.throws(con('preguntas.html', paginas['preguntas.html'] + '\n<!-- sitio:cabecera -->'), /preguntas\.html: la cabecera empieza dos veces/);
  });

  test('«estás aquí»: la portada no lo marca en ninguna pestaña, y cada pestaña se marca solo a sí misma', () => {
    /* El atributo, con su valor: la hoja también nombra aria-current, en sus selectores. */
    assert.equal(HERRAMIENTA.AQUI, ' aria-current="page"');
    assert.equal(veces(PORTADA, HERRAMIENTA.AQUI), 0, 'la portada marca una pestaña como la actual');
    SITIO.PESTANAS.forEach(p => {
      const html = SITIO.leer(p);
      /* Tres: la cabecera del computador, el menú del celular y el pie. */
      assert.equal(veces(html, HERRAMIENTA.AQUI), 3, p);
      assert.equal(veces(html, '<a href="' + p + '" aria-current="page">'), 3, p + ' marca como actual un enlace que no es el suyo');
    });
    /* Y la marca se ve: sin estas dos reglas sería solo para el lector de pantalla. */
    assert.match(PORTADA, /\.pestanas a\[aria-current=page\]\{[^}]*border-bottom-color:var\(--amarillo\)/);
    assert.match(PORTADA, /\.menu nav a\[aria-current=page\]\{[^}]*color:var\(--amarillo\)/);
  });

  test('la cabecera: la marca vuelve a la portada, las cuatro pestañas van en su orden y «Entrar» abre play/', () => {
    const ROTULOS = [['como-funciona.html', 'Cómo funciona'], ['cuanto-cuesta.html', 'Cuánto cuesta'],
      ['preguntas.html', 'Preguntas'], ['instalar.html', 'Instalar la app']];
    assert.deepEqual(ROTULOS.map(r => r[0]), HERRAMIENTA.HIJAS, 'el orden de las pestañas es el de la herramienta');
    const cab = HERRAMIENTA.trozoDe(PORTADA, HERRAMIENTA.TROZOS[1], 'index.html').texto;
    assert.match(cab, /<a class="marca" href="\.\/">/);
    assert.match(cab, /<a class="btn btn-linea" href="play\/">Entrar<\/a>/);
    const enlaces = nav => [...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(m => [m[1], m[2]]);
    const navs = [...cab.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g)].map(m => enlaces(m[1]));
    assert.equal(navs.length, 2, 'la del computador y la del menú del celular');
    navs.forEach(n => assert.deepEqual(n, ROTULOS));
    const pie = HERRAMIENTA.trozoDe(PORTADA, HERRAMIENTA.TROZOS[2], 'index.html').texto;
    assert.deepEqual(enlaces(/<nav\b[^>]*>([\s\S]*?)<\/nav>/.exec(pie)[1]), ROTULOS, 'el pie enlaza las mismas cuatro');
    /* Las dos navegaciones de la cabecera no se muestran a la vez: en el celular, el menú. */
    assert.match(PORTADA, /@media \(max-width:900px\)\{[^@]*\.pestanas\{display:none\}[^@]*\.menu\{display:block\}/);
  });
});

/* ==========================================================================
 * 2. CADA PÁGINA ES UNA PÁGINA
 * ======================================================================== */
describe('2 · cada página tiene nombre, dirección y enlaces que existen', () => {

  test('un <h1>, un <main>, y su título, su descripción y su dirección no se repiten en otra', () => {
    const titulos = new Set(), descripciones = new Set();
    SITIO.todas().forEach(({ pagina, html }) => {
      const vivo = sinComentarios(html);
      assert.match(html, /^<html lang="es-CO">$/m, pagina);
      assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/, pagina);
      assert.equal(veces(vivo, '<h1'), 1, pagina + ': un solo <h1>');
      assert.equal(veces(vivo, '<main'), 1, pagina + ': un solo <main>');
      const titulo = meta(html, /<title>([^<]+)<\/title>/);
      const descripcion = meta(html, /<meta name="description" content="([^"]+)">/);
      assert.ok(titulo && /Tu Garantía/.test(titulo), pagina + ': el título no nombra a Tu Garantía');
      assert.ok(descripcion && descripcion.length >= 60 && descripcion.length <= 300, pagina + ': la descripción mide ' + (descripcion || '').length);
      assert.ok(!titulos.has(titulo), 'dos páginas se llaman «' + titulo + '»');
      assert.ok(!descripciones.has(descripcion), 'dos páginas se describen igual');
      titulos.add(titulo); descripciones.add(descripcion);
      const direccion = ORIGEN + (pagina === SITIO.PORTADA ? '' : pagina);
      assert.equal(meta(html, /<link rel="canonical" href="([^"]+)">/), direccion, pagina + ': canonical');
      assert.equal(meta(html, /<meta property="og:url" content="([^"]+)">/), direccion, pagina + ': og:url');
    });
  });

  test('en las pestañas, lo que se comparte dice lo mismo que la página', () => {
    SITIO.PESTANAS.forEach(p => {
      const html = SITIO.leer(p);
      const titulo = meta(html, /<title>([^<]+)<\/title>/), descripcion = meta(html, /<meta name="description" content="([^"]+)">/);
      assert.equal(meta(html, /<meta property="og:title" content="([^"]+)">/), titulo, p);
      assert.equal(meta(html, /<meta name="twitter:title" content="([^"]+)">/), titulo, p);
      assert.equal(meta(html, /<meta property="og:description" content="([^"]+)">/), descripcion, p);
      assert.equal(meta(html, /<meta name="twitter:description" content="([^"]+)">/), descripcion, p);
      /* El rótulo de la pestaña es el principio de su título. */
      const rotulo = meta(PORTADA, new RegExp('<a href="' + p.replace('.', '\\.') + '">([^<]+)</a>'));
      assert.ok(titulo.startsWith(rotulo.replace(' la app', '')), p + ': se llama «' + titulo + '» y su pestaña dice «' + rotulo + '»');
    });
  });

  test('todo lo que una página enlaza o carga existe, y cada #ancla está en la página a la que va', () => {
    SITIO.todas().forEach(({ pagina, html }) => {
      const vivo = sinComentarios(html).replace(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/g, ' ');
      const pedidos = [...vivo.matchAll(/\b(?:href|src|srcset|data-computador|data-celular|data-pide)="([^"]+)"/g)].map(m => m[1]);
      assert.ok(pedidos.length >= 12, pagina + ': no encontré sus enlaces');
      pedidos.forEach(u => {
        if (/^(https?:|mailto:|tel:|data:)/.test(u)) return;
        if (u.startsWith('#')) {
          assert.ok(vivo.indexOf('id="' + u.slice(1) + '"') >= 0, pagina + ' enlaza a ' + u + ' y ese id no existe');
          return;
        }
        const [ruta, ancla] = u.split('?')[0].split('#').concat(u.includes('#') ? [] : [null]).slice(0, 2);
        const archivo = (ruta === './' || ruta === '') ? 'index.html' : ruta.endsWith('/') ? ruta + 'index.html' : ruta;
        assert.ok(existe(archivo), pagina + ' pide ' + u + ' y ' + archivo + ' no existe');
        /* El ancla se comprueba en las páginas del sitio; play/ lee la suya con código. */
        const hash = u.includes('#') ? u.slice(u.indexOf('#') + 1) : null;
        if (hash && SITIO.PAGINAS.includes(archivo)) {
          assert.ok(SITIO.leer(archivo).indexOf('id="' + hash + '"') >= 0, pagina + ' manda a ' + u + ' y ' + archivo + ' no tiene ese id');
        }
        void ancla;
      });
    });
  });

  test('ninguna página pide nada a otro sitio: ni fuentes, ni hojas, ni guiones, ni imágenes', () => {
    SITIO.todas().forEach(({ pagina, html }) => {
      const vivo = sinComentarios(html);
      const m = vivo.match(/<(?:script|img|video|source|iframe)\b[^>]*\bsrc="(?:https?:)?\/\/[^"]*"|<link\b[^>]*\brel="(?:stylesheet|preload|preconnect|dns-prefetch)"[^>]*\bhref="(?:https?:)?\/\/|@import|@font-face|url\((?:https?:)?\/\//);
      assert.ok(!m, pagina + ' pide algo de afuera: ' + (m && m[0]));
    });
  });

  test('las cinco precargan en sw.js, y todo lo que sw.js precarga del sitio existe', () => {
    const lista = archivosDelSW();
    SITIO.PAGINAS.forEach(p => assert.ok(lista.includes(p), p + ' no está en la precarga de sw.js: sin señal no abriría'));
    lista.filter(f => !f.includes('/') || f.startsWith('medios/')).forEach(f => {
      const archivo = f.split('?')[0] || 'index.html';
      assert.ok(existe(archivo), 'sw.js precarga ' + f + ' y no existe: un solo 404 deja la precarga a medias');
    });
  });
});

/* ARCHIVOS de sw.js, sin comentarios: las direcciones tal cual se precargan. */
function archivosDelSW() {
  const sw = fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8').replace(/\r\n/g, '\n');
  const i = sw.indexOf('const ARCHIVOS = ['), j = sw.indexOf('].map(f => BASE + f)', i);
  assert.ok(i > 0 && j > i, 'no encontré la lista ARCHIVOS de sw.js');
  const cuerpo = sw.slice(i + 'const ARCHIVOS = ['.length, j).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s,])\/\/[^\n]*/g, '$1');
  return [...cuerpo.matchAll(/'([^']*)'/g)].map(m => m[1]);
}

/* ==========================================================================
 * 3. LOS ENLACES DE ANTES SIGUEN LLEGANDO
 * ======================================================================== */
describe('3 · un enlace viejo a la portada (#pedir, #escalera, #instalar) cae en su pestaña', () => {

  /* Sin la puerta, que va en todas las páginas y también usa location.replace (para pasar a https). */
  const { PUERTA } = require('../herramientas/rejas.js');
  const sinPuerta = t => t.replace(/\r\n/g, '\n').replace(PUERTA, '');
  const GUIONES = guionesDe(sinPuerta(PORTADA)).filter(g => /location\.replace/.test(g));
  const DESTINOS = { '#pedir': 'cuanto-cuesta.html', '#escalera': 'como-funciona.html', '#instalar': 'instalar.html' };
  /* Corre el guion de verdad con una dirección de mentira y devuelve a dónde mandó. */
  function llegar(location) {
    const idas = [];
    const loc = typeof location === 'function' ? location(idas) : Object.assign({ search: '', replace: u => idas.push(u) }, location);
    vm.runInContext(GUIONES[0], vm.createContext({ location: loc }), { filename: 'index.html' });
    return idas;
  }

  test('el guion es uno, va en el <head> y antes de la hoja: salta antes de pintar la portada', () => {
    assert.equal(GUIONES.length, 1);
    const t = sinPuerta(PORTADA), i = t.indexOf('location.replace');
    assert.ok(i > 0 && i < t.indexOf('<style>') && i < t.indexOf('</head>'));
  });

  for (const [ancla, pagina] of Object.entries(DESTINOS)) {
    test(ancla + ' → ' + pagina + ancla + ', y allá el ancla existe', () => {
      assert.deepEqual(llegar({ hash: ancla }), [pagina + ancla]);
      assert.ok(SITIO.leer(pagina).indexOf('id="' + ancla.slice(1) + '"') > 0, pagina + ' no tiene id="' + ancla.slice(1) + '"');
      /* Y en la portada ya no: si volviera, el enlace no sabría a cuál de las dos ir. */
      assert.equal(sinComentarios(PORTADA).indexOf('id="' + ancla.slice(1) + '"'), -1);
    });
  }

  test('lo que venía en la dirección (de dónde llegó la visita) viaja con ella', () => {
    assert.deepEqual(llegar({ hash: '#pedir', search: '?de=whatsapp' }), ['cuanto-cuesta.html?de=whatsapp#pedir']);
  });

  test('sin ancla, o con una que no es de esas tres, la portada se queda quieta', () => {
    ['', '#', '#registro', '#Pedir', '#pedir2', '#constructor', '#__proto__', '#toString'].forEach(h =>
      assert.deepEqual(llegar({ hash: h }), [], 'con «' + h + '» la portada mandó a otra página'));
  });

  test('si el navegador no deja leer la dirección, la portada abre igual', () => {
    assert.doesNotThrow(() => llegar(() => ({ get hash() { throw new Error('SecurityError'); } })));
    assert.doesNotThrow(() => llegar(idas => ({ hash: '#pedir', search: '', replace() { idas.push('x'); throw new Error('no se pudo'); } })));
  });

  test('las pestañas no traen ese guion: allá las anclas son de verdad', () => {
    SITIO.PESTANAS.forEach(p => assert.ok(!/location\.replace/.test(sinPuerta(SITIO.leer(p))), p));
  });
});

/* ==========================================================================
 * 4. LA MONEDA
 * ======================================================================== */
describe('4 · la moneda de la portada: una foto siempre, y el video solo si conviene', () => {

  const VIVO = sinComentarios(PORTADA);
  const ETIQUETA = (/<video\b([^>]*)><\/video>/.exec(VIVO) || [])[1] || '';
  const ATRIBUTOS = {};
  for (const m of ETIQUETA.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) ATRIBUTOS[m[1]] = m[2] == null ? '' : m[2];
  const GUIONES = guionesDe(PORTADA).filter(g => g.includes('.moneda video'));

  /* La portada con un navegador de mentira. `o`: { red, angosta, menosMovimiento,
     cargando, sinMatchMedia, noDeja }. Devuelve el video y cómo dispararle cosas. */
  function abrir(o) {
    o = o || {};
    const oyentes = { video: {}, documento: {}, ventana: {} };
    const oir = donde => (tipo, f) => { (oyentes[donde][tipo] = oyentes[donde][tipo] || []).push(f); };
    const clases = new Set();
    const video = {
      paused: true, src: '', intentos: 0, atrapados: 0,
      classList: { add: c => clases.add(c), contains: c => clases.has(c) },
      getAttribute: n => (n in ATRIBUTOS ? ATRIBUTOS[n] : null),
      addEventListener: oir('video'),
      play() {
        video.intentos++;
        if (o.noDeja) return { catch(f) { video.atrapados++; f(new Error('NotAllowedError')); return this; } };
        video.paused = false;
        return { catch() { return this; } };
      }
    };
    const documento = { readyState: o.cargando ? 'loading' : 'complete', hidden: false,
      querySelector: s => (s === '.moneda video' ? video : null), addEventListener: oir('documento') };
    const ctx = { document: documento, navigator: o.red === undefined ? {} : { connection: o.red }, addEventListener: oir('ventana') };
    if (!o.sinMatchMedia) {
      ctx.matchMedia = q => {
        if (q === '(prefers-reduced-motion: reduce)') return { matches: !!o.menosMovimiento };
        if (q === '(max-width: 900px)') return { matches: !!o.angosta };
        throw new Error('el guion preguntó por «' + q + '»: esta prueba no lo conoce');
      };
    }
    ctx.window = ctx;
    vm.runInContext(GUIONES[0], vm.createContext(ctx), { filename: 'index.html' });
    const disparar = (donde, tipo) => (oyentes[donde][tipo] || []).forEach(f => f({ type: tipo }));
    return { video, documento, clases, disparar };
  }

  test('la foto es contenido y el video es adorno: mudo, sin controles, fuera del teclado, y sin pedir nada con la página', () => {
    const img = (/<img\b[^>]*>/.exec(VIVO.slice(VIVO.indexOf('class="moneda"'))) || [])[0] || '';
    assert.match(img, /src="medios\/moneda\.webp"/);
    assert.match(img, /alt="[^"]{12,}"/, 'la foto dice qué es');
    assert.match(img, /width="720" height="720"/, 'con sus medidas, para que la página no salte al llegar');
    assert.equal(veces(VIVO, '<video'), 1);
    ['muted', 'playsinline', 'loop'].forEach(a => assert.ok(a in ATRIBUTOS, 'al video le falta ' + a));
    assert.equal(ATRIBUTOS.preload, 'none');
    assert.equal(ATRIBUTOS['aria-hidden'], 'true');
    assert.equal(ATRIBUTOS.tabindex, '-1');
    /* Sin src ni autoplay: con cualquiera de los dos el navegador lo pide antes de que
       el guion decida, y el ahorro de datos dejaría de servir. */
    ['src', 'autoplay', 'controls', 'poster'].forEach(a => assert.ok(!(a in ATRIBUTOS), 'el video trae ' + a));
    /* 25-dic-2026 — la portada ya tiene <source>, pero de una FOTO (la del video que explica,
       parada en el celular). Lo que no puede haber es uno de video: ese va con src. */
    assert.ok(!/<source\b[^>]*\bsrc=/.test(VIVO));
    /* La foto se ve hasta que el video de verdad está andando. */
    assert.match(PORTADA, /\.moneda video\{opacity:0[;}]/);
    assert.match(PORTADA, /\.moneda video\.anda\{opacity:1\}/);
  });

  test('los tres archivos existen, son lo que dicen y caben en su presupuesto', () => {
    const foto = fs.readFileSync(path.join(RAIZ, 'medios/moneda.webp'));
    assert.equal(foto.slice(0, 4).toString('latin1') + foto.slice(8, 12).toString('latin1'), 'RIFFWEBP');
    assert.ok(foto.length <= 40 * 1024, 'la foto pesa ' + foto.length + ' bytes: va en la precarga de cada teléfono');
    const pesos = {};
    for (const [atributo, tope] of [['data-computador', 700 * 1024], ['data-celular', 400 * 1024]]) {
      const archivo = ATRIBUTOS[atributo];
      assert.match(archivo || '', /^medios\/moneda-\d+\.mp4$/, atributo);
      const b = fs.readFileSync(path.join(RAIZ, archivo));
      assert.ok(b.length <= tope, archivo + ' pesa ' + b.length + ' bytes y su tope es ' + tope);
      /* Las cajas del MP4, en orden: el índice (moov) tiene que ir ANTES de la imagen
         (mdat), o el navegador baja el archivo entero antes de mostrar el primer cuadro. */
      const cajas = [];
      for (let i = 0; i + 8 <= b.length && cajas.length < 12;) {
        const n = b.readUInt32BE(i);
        cajas.push(b.slice(i + 4, i + 8).toString('latin1'));
        if (n < 8) break;
        i += n;
      }
      assert.equal(cajas[0], 'ftyp', archivo + ' no es un MP4');
      assert.ok(cajas.indexOf('moov') > 0 && cajas.indexOf('moov') < cajas.indexOf('mdat'), archivo + ': ' + cajas.join(' '));
      pesos[atributo] = b.length;
    }
    assert.ok(pesos['data-celular'] < pesos['data-computador'], 'el del celular tiene que ser el liviano');
  });

  test('el guion es uno y va al final, después de todo lo demás', () => {
    assert.equal(GUIONES.length, 1);
    assert.ok(PORTADA.indexOf('.moneda video\');') > PORTADA.indexOf('</footer>'));
  });

  test('en el computador pide el de 720; en el celular, el de 540; y cuando ya anda, tapa la foto', () => {
    const pc = abrir({ red: { effectiveType: '4g' } });
    assert.equal(pc.video.src, ATRIBUTOS['data-computador']);
    assert.equal(pc.video.intentos, 1);
    assert.equal(pc.clases.has('anda'), false, 'se mostró antes de estar andando: se vería un cuadro negro');
    pc.disparar('video', 'playing');
    assert.equal(pc.clases.has('anda'), true);
    assert.equal(abrir({ angosta: true }).video.src, ATRIBUTOS['data-celular']);
  });

  test('con ahorro de datos, en 2G o con «menos movimiento» no pide nada: se queda la foto', () => {
    for (const o of [{ red: { saveData: true, effectiveType: '4g' } }, { red: { effectiveType: '2g' } },
      { red: { effectiveType: 'slow-2g' } }, { menosMovimiento: true }, { menosMovimiento: true, angosta: true }]) {
      const p = abrir(o);
      assert.equal(p.video.src, '', JSON.stringify(o) + ': pidió el video');
      assert.equal(p.video.intentos, 0, JSON.stringify(o));
      p.disparar('ventana', 'load'); p.disparar('ventana', 'pageshow'); p.disparar('documento', 'visibilitychange');
      assert.equal(p.video.src, '', JSON.stringify(o) + ': lo pidió después');
    }
  });

  test('en 3G y 4G sí, y también donde el navegador no dice qué red tiene (iPhone, Firefox)', () => {
    for (const o of [{ red: { effectiveType: '3g' } }, { red: { effectiveType: '4g', saveData: false } }, { red: undefined }, { red: null }]) {
      assert.equal(abrir(o).video.src, ATRIBUTOS['data-computador'], JSON.stringify(o));
    }
  });

  test('no se adelanta a la página: espera a que cargue todo lo demás', () => {
    const p = abrir({ cargando: true });
    assert.equal(p.video.src, '', 'pidió el video antes de que cargara la página');
    p.disparar('ventana', 'load');
    assert.equal(p.video.src, ATRIBUTOS['data-computador']);
    assert.equal(p.video.intentos, 1);
  });

  test('si el teléfono no deja reproducir, no revienta ni muestra nada: queda la foto', () => {
    const p = abrir({ noDeja: true });
    assert.equal(p.video.intentos, 1);
    assert.equal(p.video.atrapados, 1, 'el rechazo de play() quedó sin atrapar');
    assert.equal(p.clases.has('anda'), false);
  });

  test('si el navegador la detuvo por quedar atrás, al volver sigue; y no insiste si ya anda o si sigue atrás', () => {
    const p = abrir({});
    assert.equal(p.video.intentos, 1);
    p.disparar('documento', 'visibilitychange');
    assert.equal(p.video.intentos, 1, 'ya andaba y la volvió a arrancar');
    p.video.paused = true;                 // el navegador la pausó al esconder la pestaña
    p.documento.hidden = true;
    p.disparar('documento', 'visibilitychange');
    assert.equal(p.video.intentos, 1, 'intentó reproducir con la pestaña atrás');
    p.documento.hidden = false;
    p.disparar('documento', 'visibilitychange');
    assert.equal(p.video.intentos, 2, 'al volver no siguió');
    p.video.paused = true;                 // volver con «atrás» desde otra página
    p.disparar('ventana', 'pageshow');
    assert.equal(p.video.intentos, 3);
  });

  test('en un navegador tan viejo que no sabe preguntar por la pantalla, se queda la foto', () => {
    const p = abrir({ sinMatchMedia: true });
    assert.equal(p.video.src, '');
    assert.equal(p.video.intentos, 0);
  });

  /* sw.js de verdad, en un contexto aparte: ¿contesta él este pedido, o lo deja ir a la red? */
  function loAtiendeElSW(ruta, cabeceras) {
    const oyentes = {};
    const self = { location: new URL(ORIGEN + 'sw.js'), addEventListener: (t, f) => { oyentes[t] = f; },
      skipWaiting: () => Promise.resolve(), clients: { claim: () => Promise.resolve() } };
    const cache = { match: async () => undefined, put: async () => {} };
    const caches = { open: async () => cache, match: async () => undefined, keys: async () => [], delete: async () => true };
    const red = async () => new Response('x');
    vm.runInContext(fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8'),
      vm.createContext({ self, caches, fetch: red, Request, Response, URL, Promise, Set, Map, console }), { filename: 'sw.js' });
    let contesto = false;
    oyentes.fetch({ request: new Request(ORIGEN + ruta, { headers: cabeceras || {} }),
      respondWith: p => { contesto = true; Promise.resolve(p).catch(() => {}); } });
    return contesto;
  }

  test('el video no pasa por el service worker ni va en la precarga; la foto sí', () => {
    const lista = archivosDelSW();
    assert.ok(!lista.some(f => /\.mp4/.test(f)), 'sw.js precarga un video: son cientos de KB en la caché de cada teléfono');
    assert.ok(lista.includes('medios/moneda.webp'), 'la foto no está en la precarga: sin señal la portada quedaría con un hueco');
    for (const atributo of ['data-computador', 'data-celular']) {
      assert.equal(loAtiendeElSW(ATRIBUTOS[atributo]), false, ATRIBUTOS[atributo]);
      /* Un <video> lo pide por trozos: ese pedido tampoco. */
      assert.equal(loAtiendeElSW(ATRIBUTOS[atributo], { Range: 'bytes=0-65535' }), false, ATRIBUTOS[atributo] + ' con Range');
    }
    assert.equal(loAtiendeElSW('medios/moneda.webp'), true);
    assert.equal(loAtiendeElSW('como-funciona.html'), true);
  });
});

/* ==========================================================================
 * 5. LO QUE LA PORTADA PROMETE
 * ======================================================================== */
describe('5 · la portada dice lo que Joan pidió, y nada que el motor no calcule', () => {

  const CUERPO = principal(sinComentarios(PORTADA));
  const T = SITIO.texto(CUERPO);

  test('lo básico, con sus palabras: crédito rápido, sin tanto papeleo, 100 % en línea, inclusión financiera', () => {
    assert.match(CUERPO, /<h1 class="frase">Crédito rápido,<br><i>sin tanto papeleo\.<\/i><\/h1>/);
    assert.match(CUERPO, /<p class="et">Inclusión financiera<\/p>/);
    assert.ok(T.includes('100 % en línea.'), 'la portada ya no dice «100 % en línea»');
    assert.ok(T.includes('Sin fiador, sin codeudor y sin empeñar nada: tu historial es tu garantía.'));
  });

  /* LA HORA DE CORTE — 21-dic-2026, el mismo día y antes de publicar. Joan la puso al
     dar su «publica»: las 6 p. m. «Te respondemos el mismo día», a secas, no se le cumple
     a quien pide a las once de la noche, y lo anunciado obliga (Ley 1480 de 2011,
     art. 29). Va escrita UNA vez aquí: cambiar la hora es cambiar esta línea y los tres
     sitios de las páginas, y la prueba dice cuál se quedó atrás. */
  const CORTE = 'antes de las 6 p. m.';
  const CORTE_HTML = CORTE.replace(/ (?=p\.|m\.)/g, '&nbsp;');
  const PROMESA = 'Si pides ' + CORTE + ', te respondemos el mismo día. Cada solicitud la revisa una persona.';

  test('«el mismo día» nunca va sin su hora de corte ni sin «Cada solicitud la revisa una persona»', () => {
    /* Es una respuesta, no una aprobación, y tiene una hora: las tres cosas van juntas,
       en el mismo renglón, donde quiera que el sitio lo diga. */
    let dichas = 0;
    SITIO.todas().forEach(({ pagina, html }) => {
      const limpio = sinComentarios(html);
      const parrafos = [...limpio.matchAll(/<(p|h1|h2|h3|div|span|a|summary)\b[^>]*>((?:(?!<\/?(?:p|div|section)\b)[\s\S])*?)<\/\1>/g)]
        .map(m => SITIO.texto(m[2])).filter(t => /mismo d[ií]a/i.test(t));
      parrafos.forEach(t => {
        dichas++;
        if (/^Te respondemos el mismo día\.$/.test(t)) return;       // el titular del capítulo 1: lo completa el renglón de abajo, y se mira aparte
        assert.ok(t.includes(PROMESA), pagina + ' promete el mismo día sin la hora de corte, o sin decir que la revisa una persona: «' + t + '»');
      });
      /* Y ninguna se dice por fuera de un renglón de estos: en la descripción que lee
         Google, en el texto de una foto, en una lista. Ahí nadie la estaría mirando.
         (Lo que va dentro de una hoja de estilos o de un guion no lo lee nadie: no cuenta.) */
      const enLaPagina = (limpio.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').match(/mismo d[ií]a/gi) || []).length;
      const enRenglones = parrafos.reduce((n, t) => n + (t.match(/mismo d[ií]a/gi) || []).length, 0);
      assert.equal(enLaPagina, enRenglones, pagina + ' dice «el mismo día» ' + enLaPagina + ' veces y esta prueba solo miró ' + enRenglones);
    });
    assert.equal(dichas, 3, 'la promesa está en tres sitios: el titular y el capítulo 1 de la portada, y «Preguntas»');
    assert.ok(T.includes(PROMESA), 'el titular de la portada ya no dice la promesa entera');
    assert.ok(SITIO.texto(sinComentarios(SITIO.leer(SITIO.PREGUNTAS))).includes('¿Cuándo me responden? ' + PROMESA),
      '«Preguntas» ya no la dice igual que la portada');
    /* El titular del capítulo 1 la repite sin la hora. Por eso la hora es LO PRIMERO que
       dice su renglón, en negrilla y en línea propia; después, qué llega: una propuesta. */
    const cap1 = /<h2>Te respondemos<br>el mismo día\.<\/h2>\s*<p class="tenue">([\s\S]*?)<\/p>/.exec(CUERPO);
    assert.ok(cap1, 'no encontré el capítulo 1 con su renglón pegado al titular');
    assert.ok(cap1[1].startsWith('<b>Si pides ' + CORTE_HTML + '</b><br>'),
      'el renglón del capítulo 1 ya no empieza por la hora de corte: «' + cap1[1].slice(0, 90) + '»');
    assert.ok(SITIO.texto(cap1[1]).startsWith('Si pides ' + CORTE + ' Nos dices cuánto necesitas y para cuándo, y te mandamos una propuesta.'));
  });

  test('la hora de corte es una sola en todo el sitio, y «6 p. m.» no se parte entre dos renglones', () => {
    /* Dos horas en dos páginas son dos promesas, y obliga la que le sirva a quien reclama.
       Hoy el sitio no nombra ninguna otra hora del día: si mañana nombra una (un horario
       de atención, «hasta las 8»), que sea a propósito y pasando por aquí. */
    const HORA = /\b\d{1,2}(?::\d{2})?\s*(?:[ap]\.\s?m\.|[ap]m\b|de la (?:mañana|tarde|noche)|horas?\b)/gi;
    const hora = CORTE.replace('antes de las ', '');
    let vistas = 0;
    SITIO.todas().forEach(({ pagina, html }) => {
      const limpio = sinComentarios(html);
      const t = SITIO.texto(limpio);
      (t.match(HORA) || []).forEach(h => { vistas++; assert.equal(h, hora, pagina + ' nombra otra hora: «' + h + '»'); });
      assert.equal(veces(t, hora), veces(t, CORTE), pagina + ' dice «' + hora + '» sin «antes de las»');
      /* En el HTML va con espacios que no se parten: en un celular angosto el «6» no puede
         quedar al final de un renglón y el «p. m.» al principio del siguiente. */
      assert.equal(veces(limpio, CORTE_HTML), veces(t, CORTE), pagina + ' escribe la hora con espacios que se parten');
    });
    assert.equal(vistas, 3, 'la hora va en los mismos tres sitios que la promesa');
  });

  test('ninguna de las cinco promete aprobar, ni plata al instante, ni que no cuesta', () => {
    const NUNCA = [/100\s*%\s*aprobad/i, /aprobaci[oó]n\s+(?:inmediata|garantizada|segura|al instante|en minutos)/i,
      /aprobad[oa]s?\s+(?:al instante|de inmediato|en minutos|seguro|garantizad)/i, /cr[eé]dito\s+(?:garantizado|seguro|inmediato|al instante)/i,
      /te aprobamos\b/i, /te prestamos (?:hasta|ya|hoy|sin|lo que)/i, /sin (?:revisar|estudio alguno|ning[uú]n requisito|requisitos)/i, /plata (?:ya|al instante|en minutos)/i,
      /en (?:\d+|pocos|cinco|diez) minutos/i, /sin intereses?/i, /gratis/i, /sin costo/i, /el m[aá]s barato/i, /a todos\b/i];
    SITIO.todas().forEach(({ pagina, html }) => {
      const t = SITIO.texto(sinComentarios(html));
      NUNCA.forEach(re => assert.ok(!re.test(t), pagina + ' dice «' + (t.match(re) || [])[0] + '»'));
      /* «aprobar» solo aparece para decir quién lo hace: una persona, a mano. */
      (t.match(/[^.?!]*\bapr(?:ob|ueb)\w+[^.?!]*[.?!]/gi) || []).forEach(frase =>
        assert.match(frase, /la aprobamos a mano|¿Quién aprueba mi solicitud\?/, pagina + ': «' + frase.trim() + '»'));
    });
  });

  test('las tres cifras salen del código: el cupo de arranque, los plazos y los fiadores', () => {
    const cifras = [...CUERPO.matchAll(/<div class="cifra"><b>([^<]+)<\/b><span>([\s\S]*?)<\/span><\/div>/g)].map(m => [m[1], SITIO.texto(m[2])]);
    assert.equal(cifras.length, 3);
    /* 1 · lo que suman los datos completos, antes de pagar un peso. */
    assert.equal(cifras[0][0], cop(M.CUPON_KYC_MAXIMO));
    assert.match(cifras[0][1], /^de cupo para empezar, al completar tus datos$/);
    /* 2 · el primer y el último atajo de la calculadora, que es donde se escoge. */
    const atajos = CS.ATAJOS_DIAS;
    assert.equal(cifras[1][0], atajos[0].texto + ' a ' + atajos[atajos.length - 1].texto);
    assert.ok(atajos[atajos.length - 1].dias <= CS.DIAS_MAX, 'el último atajo pasa del plazo más largo que se puede pedir');
    assert.ok(atajos[0].dias >= CS.DIAS_MIN);
    /* 3 · cero es cero: ni la portada ni las pestañas piden fiador en ninguna parte. */
    assert.equal(cifras[2][0], '0 fiadores');
    SITIO.todas().forEach(({ pagina, html }) =>
      assert.ok(!/(?:necesitas|trae|con|pedimos)\s+(?:un\s+)?(?:fiador|codeudor)/i.test(SITIO.texto(sinComentarios(html))), pagina + ' pide fiador'));
  });

  test('«80 centavos de cada peso» es el factor del motor, en la portada y donde se explica', () => {
    const centavos = Math.round(M.FACTOR_GARANTIA * 100);
    assert.equal(centavos, 80);
    assert.ok(T.includes(centavos + ' centavos de cada peso de costo que pagas se te vuelven garantía tuya.'));
    /* 21-dic-2026 (v186) — «Cómo funciona» se recortó; la cuenta de los centavos quedó en
       la portada (arriba) y en «¿Cómo sube mi cupo?» de «Preguntas». */
    assert.ok(SITIO.texto(SITIO.leer(SITIO.PREGUNTAS)).includes('De cada peso que pagas en costos, ' + centavos + ' centavos se te vuelven garantía'),
      '«¿Cómo sube mi cupo?» ya no dice los centavos');
    SITIO.todas().forEach(({ pagina, html }) =>
      (SITIO.texto(sinComentarios(html)).match(/\d+ centavos/g) || []).forEach(c => assert.equal(c, centavos + ' centavos', pagina)));
  });

  test('el celular ofrece los mismos montos y plazos de la calculadora, y se abre en el mismo', () => {
    /* 26-dic-2026 — era un dibujo con tres montos y tres plazos; ahora se toca, y lo que se escoge
       queda guardado para el registro. Son los atajos que pinta la calculadora: ni uno más. */
    const enElCelular = [...CUERPO.matchAll(/<a href="([^"]+)" data-(monto|dias)="(\d+)"( class="si")?>([^<]+)<\/a>/g)].map(m => [m[2], Number(m[3]), m[5], !!m[4]]);
    const enLaCalculadora = [...CS.html({ monto: 300000, dias: 30 }, { alPedir() {} }).matchAll(/class="cs-chip( sel)?" data-(monto|dias)="(\d+)"[^>]*>([^<]+)</g)].map(m => [m[2], Number(m[3]), m[4], !!m[1]]);
    assert.equal(enLaCalculadora.length, 10, 'la calculadora cambió la forma de sus atajos: revisar esta prueba');
    assert.deepEqual(enElCelular, enLaCalculadora);
    assert.deepEqual(enElCelular.filter(x => x[0] === 'dias').map(x => ({ dias: x[1], texto: x[2] })), CS.ATAJOS_DIAS);
    /* Lo que dice la pantalla antes de que corra el guion es lo que está prendido. */
    assert.match(CUERPO, /<output>\$300\.000<\/output>/);
    /* Sin guion, cada cifra lleva a la calculadora y el botón, al registro. */
    [...CUERPO.matchAll(/<a href="([^"]+)" data-(?:monto|dias)=/g)].forEach(m => assert.equal(m[1], 'cuanto-cuesta.html#pedir'));
    assert.match(CUERPO, /<a class="pedir" href="play\/#registro">Abrir mi cuenta y pedirlo<\/a>/);
  });

  test('los datos que se piden son los mismos cinco en la portada y en «Cómo funciona», y toda figura es adorno', () => {
    const datos = html => [...html.matchAll(/<span class="dato">([^<]+)<\/span>/g)].map(m => m[1]);
    assert.deepEqual(datos(CUERPO), datos(SITIO.leer(SITIO.COMO_FUNCIONA)), 'la portada y «Cómo funciona» piden datos distintos');
    assert.equal(datos(CUERPO).length, 5);
    /* Toda figura es adorno para el lector de pantalla: lo que dice ya lo dice el texto. El
       celular no es una figura: se toca, y sus botones los lee. */
    assert.equal(veces(CUERPO, '<div class="figura" aria-hidden="true">'), veces(CUERPO, 'class="figura"'));
  });

  test('cada capítulo lleva a la pestaña que lo explica, y el cierre, a la calculadora', () => {
    const sigue = [...CUERPO.matchAll(/<a class="sigue" href="([^"]+)">([^<]+)<\/a>/g)].map(m => [m[1], m[2]]);
    assert.deepEqual(sigue, [['como-funciona.html', 'Ver cómo funciona'], ['preguntas.html', 'Ver las preguntas'],
      ['como-funciona.html#escalera', 'Ver cómo crece']]);
    assert.match(CUERPO, /<a class="btn btn-rojo" href="play\/#registro">Pide lo que necesitas<\/a>/);
    assert.match(CUERPO, /<h2>¿Cuánto necesitas\?<\/h2>\s*<a class="btn btn-claro" href="cuanto-cuesta\.html#pedir">Calcula tu crédito<\/a>/);
  });
});

/* ==========================================================================
 * 6. QUE NO VUELVA A CRECER
 * ======================================================================== */
describe('6 · la portada y las dos pestañas recortadas siguen cortas, y en «Preguntas» no nace nada nuevo', () => {

  const palabras = t => t.split(/\s+/).filter(x => /[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]/.test(x)).length;

  test('la portada tiene tope de palabras: 260 (la de antes tenía 1.120)', () => {
    /* Hoy son unas 200, con lo que dicen los dibujos. El tope no es una regla de estilo:
       es el pedido. Si hace falta decir más, va en la pestaña que lo explica. */
    const n = palabras(SITIO.texto(principal(sinComentarios(PORTADA))));
    assert.ok(n <= 260, 'la portada ya tiene ' + n + ' palabras');
    assert.ok(n >= 120, 'la portada se quedó sin texto (' + n + ' palabras): revisar esta prueba');
  });

  test('la portada no trae tablas, ni letra menuda, ni la calculadora: eso vive en las pestañas', () => {
    const cuerpo = principal(sinComentarios(PORTADA));
    assert.ok(!/<table\b|<details\b|<input\b|<form\b/.test(cuerpo));
    /* 25-dic-2026 — seis, y no cinco: Joan pidió videos que expliquen para qué sirve y cómo
       funciona. El primero va debajo del titular: dice en 47 segundos lo que la portada dejó
       de decir con letras. El tope de palabras de arriba no se movió. */
    assert.equal(veces(cuerpo, '<section'), 6, 'la portada: el titular, el video, tres capítulos y el cierre');
  });

  test('«Cómo funciona» e «Instalar la app» tienen tope de palabras: lo que se lee sin abrir nada', () => {
    /* 21-dic-2026 (v186) — Joan, al ver las dos pestañas: «quita toda esa información,
       quiero que la gente lea lo mínimo». Tenían 597 y 291 palabras; quedaron en 138 y en
       54 a la vista. Como en la portada, el tope no es una regla de estilo: es el pedido.
       Lo que haga falta decir de más va plegado (los pasos de cada teléfono) o en
       «Preguntas». No cuenta lo plegado ni la línea de «ya la abriste», que solo sale en el
       teléfono que ya la tiene. */
    const aLaVista = f => palabras(SITIO.texto(principal(sinComentarios(SITIO.leer(f)))
      .replace(/<details\b[\s\S]*?<\/details>/g, d => (d.match(/<summary>[\s\S]*?<\/summary>/) || [''])[0])
      .replace(/<p class="tenue linea-recordada"[\s\S]*?<\/p>/, ' ')));
    const como = aLaVista(SITIO.COMO_FUNCIONA), instalar = aLaVista(SITIO.INSTALAR);
    assert.ok(como <= 170, '«Cómo funciona» ya tiene ' + como + ' palabras');
    assert.ok(como >= 90, '«Cómo funciona» se quedó sin texto (' + como + ' palabras): revisar esta prueba');
    assert.ok(instalar <= 80, '«Instalar la app» ya tiene ' + instalar + ' palabras a la vista');
    assert.ok(instalar >= 30, '«Instalar la app» se quedó sin texto (' + instalar + ' palabras): revisar esta prueba');

    /* «Cómo funciona»: el título, los tres pasos, la tabla y el cierre. Nada más. */
    const C = principal(sinComentarios(SITIO.leer(SITIO.COMO_FUNCIONA)));
    assert.equal(veces(C, '<section'), 4, '«Cómo funciona» volvió a tener más de cuatro partes');
    assert.equal(veces(C, '<div class="paso">'), 3);
    assert.equal(veces(C, '<table'), 1);
    /* La tabla es UN caso, y la página lo dice junto a ella. */
    const escalera = C.slice(C.indexOf('id="escalera"'), C.indexOf('</section>', C.indexOf('id="escalera"')));
    assert.ok(SITIO.texto(escalera.slice(0, escalera.indexOf('<table'))).includes('Cinco créditos pagados en fecha, pidiendo cada vez todo el cupo.'),
      'la tabla se quedó sin la frase que dice de qué caso es');

    /* «Instalar la app»: los pasos de cada teléfono siguen en la página, PLEGADOS. */
    const I = principal(sinComentarios(SITIO.leer(SITIO.INSTALAR)));
    const plegados = [...I.matchAll(/<details\b([^>]*)>\s*<summary>([\s\S]*?)<\/summary>/g)];
    assert.deepEqual(plegados.map(m => SITIO.texto(m[2])), ['En Android (Chrome)', 'En iPhone (Safari)']);
    plegados.forEach(m => assert.ok(!/\bopen\b/.test(m[1]), 'un desplegable de «Instalar la app» viene abierto'));
    assert.match(I, /<a class="btn btn-rojo" href="app\/socio\.html">Abrir la app para instalarla<\/a>/);
  });

  /* 21-dic-2026 (v186) — al recortar «Cómo funciona», diez frases que «Preguntas» repetía de
     ahí quedaron viviendo SOLO en «Preguntas», que es donde va el detalle. Van aquí, una por
     una y tal cual: son las únicas que una respuesta puede decir sin que otra página las
     diga. Una frase nueva sigue sin poder nacer callada en «Preguntas»: o está en otra
     página, o alguien la escribe en esta lista. */
  const SOLO_EN_PREGUNTAS = [
    'Y tu cupo es tu garantía, uno a uno: lo que tienes es lo que puedes pedir.',
    'Cada dato que entregas te sube la garantía de arranque.',
    'Completos, llegas a $100.000 sin haber pagado un peso todavía.',
    'Tú nos dices para cuándo puedes pagar —el día que te pagan— y te proponemos fechas que te sirvan.',
    'Puedes registrarte tú mismo.',
    'Cada solicitud la revisamos y la aprobamos a mano.',
    'Y algo que aquí no pasa: atrasarte no te tumba.',
    'No pierdes la garantía que llevas —y tu nivel es tu garantía, así que tampoco lo pierdes—, y puedes volver a pedir.',
    'De cada peso que pagas en costos, 80 centavos se te vuelven garantía, en la fecha o después.',
    'Lo que no suma es el recargo por atraso: pagar tarde no te quita nada, pero te sale más caro.',
  ];

  test('cada frase de cada respuesta está, palabra por palabra, en otra página del sitio, o es una de las diez que viven solo en «Preguntas»', () => {
    const P = sinComentarios(SITIO.leer(SITIO.PREGUNTAS));
    const otras = SITIO.todas().filter(p => p.pagina !== SITIO.PREGUNTAS).map(p => ({ pagina: p.pagina, texto: SITIO.texto(sinComentarios(p.html)) }));
    const preguntas = [...P.matchAll(/<details class="pregunta"[^>]*>\s*<summary>([\s\S]*?)<\/summary>\s*<div class="resp">([\s\S]*?)<\/div>\s*<\/details>/g)];
    assert.equal(preguntas.length, veces(P, '<details class="pregunta"'), 'una pregunta cambió de forma y esta prueba dejó de leerla');
    assert.ok(preguntas.length >= 10);
    let frases = 0;
    const vistas = new Set();
    preguntas.forEach(([, pregunta, respuesta]) => {
      /* Fuera el enlace «Ver …» que lleva a la pestaña, y la lista de datos (se compara aparte). */
      const cuerpo = respuesta.replace(/<p><a href="[^"]+">[^<]+<\/a><\/p>/g, ' ').replace(/<div class="dato-lista">[\s\S]*?<\/div>/g, ' ');
      const texto = SITIO.texto(cuerpo);
      assert.ok(texto.length > 20, '«' + SITIO.texto(pregunta) + '» se quedó sin respuesta');
      texto.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).map(f => f.trim()).filter(Boolean).forEach(frase => {
        frases++;
        if (SOLO_EN_PREGUNTAS.includes(frase)) { vistas.add(frase); return; }
        assert.ok(otras.some(o => o.texto.includes(frase)),
          '«' + SITIO.texto(pregunta) + '» responde algo que no dice ninguna otra página ni está en la lista de las que viven solo aquí: «' + frase + '»');
      });
    });
    assert.ok(frases >= 25);
    /* La lista no se pudre: cada frase sigue en «Preguntas» y ninguna volvió a otra página
       (la que vuelva se borra de la lista, y la cuida la regla de siempre). */
    assert.equal(new Set(SOLO_EN_PREGUNTAS).size, SOLO_EN_PREGUNTAS.length);
    SOLO_EN_PREGUNTAS.forEach(f => {
      assert.ok(vistas.has(f), 'la lista nombra una frase que «Preguntas» ya no dice: «' + f + '»');
      assert.deepEqual(otras.filter(o => o.texto.includes(f)).map(o => o.pagina), [], '«' + f + '» volvió a otra página: sácala de la lista');
    });
    /* Los datos que se piden, los mismos cinco de «Cómo funciona». */
    const datos = html => [...html.matchAll(/<span class="dato">([^<]+)<\/span>/g)].map(m => m[1]);
    assert.deepEqual(datos(P), datos(SITIO.leer(SITIO.COMO_FUNCIONA)));
  });

  test('cada enlace «Ver …» de una respuesta lleva a la pestaña de donde salió la respuesta', () => {
    const P = sinComentarios(SITIO.leer(SITIO.PREGUNTAS));
    const enlaces = [...principal(P).matchAll(/<p><a href="([^"#]+)(?:#[\w-]+)?">([^<]+)<\/a><\/p>/g)].map(m => m[1]);
    assert.ok(enlaces.length >= 3);
    enlaces.forEach(e => assert.ok(SITIO.PESTANAS.includes(e) && e !== SITIO.PREGUNTAS, e));
  });
});

/* ==========================================================================
 * 7. LO QUE SOLO SE VE EN UN NAVEGADOR, Y YA SE MIDIÓ
 * ======================================================================== */
describe('7 · tres arreglos que salieron de medir en un navegador: que no se borren sin querer', () => {
  /* Estas pruebas NO dicen que la página se vea bien: eso lo dijo el navegador (ver la
     cabecera). Avisan si alguien quita la regla que arregló cada cosa, para que la vuelva
     a medir antes de quitarla. Las tres fallas se veían solo en una pantalla de 320 px. */
  /* La hoja común también tiene su bloque de 900 px (el menú de las tres rayas): el de la
     portada es el último. */
  const DESDE_900 = PORTADA.lastIndexOf('@media (max-width:900px){');
  const ANGOSTO = PORTADA.slice(DESDE_900, PORTADA.indexOf('</style>'));

  test('la cifra larga no se encoge por debajo de su texto (se montaba sobre su línea)', () => {
    assert.ok(DESDE_900 > PORTADA.indexOf('/* sitio:fin-comun */'), 'no encontré el bloque de 900 px de la portada');
    /* El texto no se parte, así que su caja no puede encogerse: la que cede es la línea. */
    assert.match(PORTADA, /\.cifra b\{[^}]*white-space:nowrap/);
    assert.match(ANGOSTO, /\.cifra b\{[^}]*flex:none/);
  });

  test('el celular de la foto cabe entero en la pantalla más angosta en la que se usa cada tamaño', () => {
    /* 26-dic-2026 — antes eran tres dibujos; ahora solo el celular va a tamaño fijo (las fotos se
       encogen con la pantalla). Lo que mide con su marco de oro lo dice la escena de la foto. */
    const { marco } = require('../herramientas/piezas/escenas.js').vidrio();
    assert.ok(marco > 300 && marco < 360, 'el marco mide ' + marco);
    const k900 = Number((/\.cel\{--k:([\d.]+);/.exec(ANGOSTO) || [])[1]);
    const m359 = /@media \(max-width:359px\)\{\.cel\{--k:([\d.]+);/.exec(ANGOSTO);
    assert.ok(k900 > 0 && m359, 'no encontré los tamaños del celular en las pantallas angostas');
    assert.ok(marco * k900 <= 360, 'el celular mide ' + marco * k900 + ' px y no cabe en 360');
    assert.ok(marco * Number(m359[1]) <= 320, 'el celular mide ' + marco * Number(m359[1]) + ' px y no cabe en 320');
    /* Y sus botones siguen teniendo dónde poner el dedo (medido en 320 px: 41 de alto). */
    const alto = Number((/\.escoge a\{[^}]*min-height:(\d+)px/.exec(PORTADA) || [])[1]);
    assert.ok(alto * Number(m359[1]) >= 39, 'en 320 px los botones del celular quedan de ' + alto * Number(m359[1]));
  });

  test('los dos enlaces legales del pie no se parten por la mitad, en ninguna de las cinco', () => {
    SITIO.todas().forEach(({ pagina, html }) => {
      assert.match(html, /\.pie \.filas a\{[^}]*white-space:nowrap/, pagina);
      /* Son enlaces en línea: el relleno les agranda dónde tocar sin mover nada. Con
         display:inline-block el relleno sí empujaría el renglón. */
      assert.match(html, /\.pie \.filas a\{[^}]*padding:8px 0/, pagina);
      assert.ok(!/\.pie \.filas a\{[^}]*display:/.test(html), pagina);
    });
  });
});
