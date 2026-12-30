'use strict';
/* =============================================================================
 * LAS REJAS DE CADA PÁGINA — 24 de diciembre de 2026 (v190)
 *
 *   node herramientas/rejas.js               escribe las rejas en todas las páginas
 *   node herramientas/rejas.js --revisar     no escribe: dice cuál se quedó atrás
 *   node herramientas/rejas.js --cabeceras   lo mismo, como cabeceras de servidor
 *
 * QUÉ ES. Cada página trae arriba de todo, pegado a su <meta charset>, un trozo
 * entre «rejas:inicio» y «rejas:fin» con tres cosas:
 *
 *   1. LA POLÍTICA (Content-Security-Policy): de dónde puede venir cada cosa y
 *      con quién puede hablar la página. Lo que no está escrito ahí, el navegador
 *      no lo deja pasar, aunque el código lo pida.
 *   2. LO QUE SE CUENTA AL SALIR (referrer): a otro sitio, nada. En el CRM, solo el
 *      nombre del sitio, sin la página: OpenStreetMap no da sus calles sin eso.
 *   3. LA PUERTA: la «s» de https, y que la página no se abra metida dentro de
 *      la de otro.
 *
 * POR QUÉ VA ESCRITO EN LA PÁGINA y no en el servidor: el sitio son archivos en
 * GitHub Pages, que no deja poner cabeceras propias. La política escrita en un
 * <meta> vale desde ese renglón hacia abajo; por eso va de primera. (Dos cosas no
 * se pueden decir en un <meta>, y el navegador las ignora: quién puede meter la
 * página en un marco, y los permisos de la cámara y el micrófono. La primera la
 * hace la puerta; el día que haya un servidor con cabeceras, --cabeceras las da.)
 *
 * SE CAMBIA AQUÍ, NO EN LA PÁGINA: se corre la herramienta y ella lo escribe en
 * las veintidós. pruebas/cabeceras-y-csp.test.js falla si una se quedó atrás.
 *
 * LAS HUELLAS. Una página sin onclick="…" en su HTML no necesita permitir código
 * suelto: lleva la huella (sha256) de cada guion que trae escrito, y uno distinto
 * no corre. Por eso, AL CAMBIAR EL GUION DE UNA DE ESAS PÁGINAS HAY QUE CORRER
 * ESTO: si no, el navegador no corre el guion nuevo. La prueba también lo dice.
 *
 * LAS CINCO QUE SÍ LO PERMITEN están marcadas con `enLinea`. Pintan sus botones
 * con onclick="…" (el CRM, casi quinientos), y un manejador así no tiene huella
 * que valga. Todo lo demás de la política les aplica igual: ningún archivo de
 * código de otro sitio, nada de eval, y solo hablan con quien está en su lista.
 * ===========================================================================*/
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const RAIZ = path.join(__dirname, '..');

/* La nube del proyecto: la misma de CFG en cada página (la prueba lo compara).
   Va exacta y no «cualquier proyecto de supabase.co», que abre uno cualquiera. */
const NUBE = 'https://wnsioekvjspwtghbodbg.supabase.co';
const POR_IP = 'https://ipwho.is';                       // app/ubicacion-ip.js
const MAPA = 'https://tile.openstreetmap.org';           // panel/mapa-clientes.js
const LETRAS = 'https://fonts.googleapis.com', LETRAS_ARCHIVOS = 'https://fonts.gstatic.com';

/* Qué necesita cada página ADEMÁS de sus propios archivos:
     nube     habla con la nube
     ip       pregunta la zona aproximada de una IP
     mapa     pinta las calles de OpenStreetMap
     letras   baja sus letras de Google
     video    pasa un video del sitio
     blob     lee de vuelta un archivo que la persona acaba de escoger
     lector   lee cédulas o compara caras: esos programas vienen compilados
     marco    abre la app adentro (el laboratorio de chat del Panel)
     labora   la abre el laboratorio, que le pone su carpeta (<base>)
     enLinea  pinta botones con onclick="…"                                      */
const PAGINAS = {
  'index.html': { video: true },
  'como-funciona.html': { video: true },
  'cuanto-cuesta.html': { video: true },
  'preguntas.html': {},
  'instalar.html': {},
  'legal/privacidad.html': {},
  'legal/terminos.html': {},
  'descargas/index.html': {},
  'descargas/platachat.html': {},
  'entrar/index.html': {},
  'play/index.html': { nube: true, blob: true, lector: true, labora: true, enLinea: true, video: true },
  'play/borrar-cuenta.html': {},
  'app/socio.html': { nube: true, blob: true, labora: true, enLinea: true, video: true },
  'platachat/index.html': { nube: true, blob: true, labora: true, enLinea: true },
  'platachat/borrar-cuenta.html': {},
  'panel/index.html': { privada: true },
  'panel/equipo.html': { privada: true },
  'panel/crm.html': { privada: true, nube: true, ip: true, mapa: true, letras: true, blob: true, lector: true, marco: true, labora: true, enLinea: true },
  'panel/espejo.html': { privada: true, nube: true, blob: true, labora: true, enLinea: true },
  'panel/revision.html': { privada: true, nube: true, ip: true, letras: true, blob: true, lector: true },
  'panel/subir.html': { privada: true, nube: true, letras: true },
  'panel/traer.html': { privada: true, nube: true }
};

/* LA PUERTA, la misma en las veintidós. Reglas:
     · http → https con todo lo que traiga la dirección. En este computador
       (localhost, 127.0.0.1, [::1]) y en la red de la casa (192.168.*) no, que
       ahí no hay https. Para el navegador http y https son dos cajones
       distintos: sin esto el Panel abría «vacío» con los clientes en el otro.
     · Si otra página la metió en un marco, no se pinta: un toque ahí puede no
       ser de quien toca. Queda un enlace para abrirla sola. Dentro del mismo
       sitio sí (el laboratorio de chat del Panel): se sabe porque deja leer su
       dirección, y la de otro sitio no.
     · Nada de esto puede tumbar la página: si algo no existe, sigue. */
const PUERTA = [
  '<script>',
  '/* La puerta de la página: https, y sola (nunca dentro de la de otro). Es la misma en',
  '   todas y la escribe herramientas/rejas.js: se cambia allá. */',
  '(function () {',
  '  try {',
  '    var h = String(location.hostname);',
  "    if (location.protocol === 'http:' && h !== 'localhost' && h !== '127.0.0.1' && h !== '[::1]' && h.indexOf('192.168.') !== 0) {",
  "      location.replace('https:' + location.href.substring(location.protocol.length));",
  '    }',
  '  } catch (e) {}',
  '  try {',
  '    if (!window.top || window.top === window.self) return;',
  '    try { if (window.top.location.href) return; } catch (e) {}',
  '    var d = document, raiz = d.documentElement, crea = function (t, padre) { return padre.appendChild(d.createElement(t)); };',
  '    try { window.stop(); } catch (e) {}',
  '    while (raiz.firstChild) raiz.removeChild(raiz.firstChild);',
  "    crea('style', crea('head', raiz)).textContent = 'body>*{display:none!important}body>#tgSola{display:block!important;font:17px/1.5 sans-serif;padding:24px}';",
  "    var caja = crea('p', crea('body', raiz)), a;",
  "    caja.id = 'tgSola'; caja.textContent = 'Tu Garantía se abre sola, en su propia ventana. ';",
  "    a = crea('a', caja); a.textContent = 'Ábrela aquí'; a.target = '_top'; a.rel = 'noopener noreferrer'; a.href = location.href;",
  '  } catch (e) {}',
  '})();',
  '</script>'
].join('\n');

const INICIO = '<!-- rejas:inicio · la política de esta página y su puerta. Las escribe herramientas/rejas.js: se cambian allá -->';
const FIN = '<!-- rejas:fin -->';
const RE_BLOQUE = new RegExp('\\n?' + INICIO.slice(0, 17) + '[\\s\\S]*?' + FIN, 'g');

const enLF = t => String(t).replace(/\r\n/g, '\n');
const huella = t => "'sha256-" + crypto.createHash('sha256').update(enLF(t), 'utf8').digest('base64') + "'";

/* Los guiones escritos en la página que el navegador va a correr (los de datos,
   como el de la ficha del negocio para los buscadores, no son código). */
function guiones(html) {
  return [...enLF(html).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(m => !/\bsrc\s*=/i.test(m[1]) && !/\btype\s*=\s*["']?application\/(ld\+)?json/i.test(m[1]))
    .map(m => m[2]);
}

/* La página como quedará: con la puerta, que también lleva huella. */
function sinBloque(html) { return enLF(html).replace(RE_BLOQUE, ''); }

function politica(pagina, html) {
  const p = PAGINAS[pagina];
  if (!p) throw new Error('rejas: no conozco la página ' + pagina);
  const codigo = p.enLinea ? ["'unsafe-inline'"]
    : [...new Set(guiones(PUERTA + '\n' + sinBloque(html)).map(huella))];
  const lista = (nombre, ...x) => nombre + ' ' + (x.filter(Boolean).join(' ') || "'none'");
  return [
    lista('default-src'),
    lista('script-src', "'self'", ...codigo, p.lector && "'wasm-unsafe-eval'"),
    lista('style-src', "'self'", "'unsafe-inline'", p.letras && LETRAS),
    lista('img-src', "'self'", 'data:', 'blob:', p.mapa && MAPA),
    lista('font-src', p.letras && LETRAS_ARCHIVOS),
    lista('media-src', p.video && "'self'"),
    lista('connect-src', "'self'", p.blob && 'blob:', p.nube && NUBE, p.ip && POR_IP),
    lista('worker-src', "'self'"),
    lista('manifest-src', "'self'"),
    lista('frame-src', p.marco && "'self'"),
    lista('object-src'),
    lista('base-uri', p.labora && "'self'"),
    lista('form-action')
  ].join('; ');
}

function bloque(pagina, html) {
  const p = PAGINAS[pagina];
  return [INICIO,
    '<meta http-equiv="Content-Security-Policy" content="' + politica(pagina, html) + '">',
    '<meta name="referrer" content="' + (p.mapa ? 'strict-origin' : 'same-origin') + '">',
    p.privada ? '<meta name="robots" content="noindex, nofollow">' : '',
    PUERTA, FIN].filter(Boolean).join('\n');
}

/* La página con sus rejas puestas, pegadas al charset (que tiene que ir en los
   primeros 1.024 bytes: por eso él va primero). */
function poner(pagina, html) {
  const limpia = sinBloque(html), m = /<meta\s+charset=["']?utf-8["']?\s*\/?>/i.exec(limpia);
  if (!m) throw new Error('rejas: ' + pagina + ' no tiene <meta charset="utf-8">');
  const i = m.index + m[0].length;
  return limpia.slice(0, i) + '\n' + bloque(pagina, limpia) + limpia.slice(i);
}

/* Las cabeceras, para el día que las pueda mandar un servidor (Cloudflare u otro).
   La política entera sigue en cada página, que es la que sabe qué necesita; aquí
   va lo que un <meta> no puede decir, y lo que vale para todas. */
function cabeceras() {
  return {
    'Content-Security-Policy': "frame-ancestors 'self'",
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin',
    'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=()',
    'Strict-Transport-Security': 'max-age=31536000'
  };
}

module.exports = { PAGINAS, NUBE, POR_IP, MAPA, LETRAS, LETRAS_ARCHIVOS, PUERTA, INICIO, FIN, guiones, huella, politica, bloque, poner, sinBloque, cabeceras };

if (require.main === module) {
  if (process.argv.includes('--cabeceras')) {
    const c = cabeceras();
    Object.keys(c).forEach(k => console.log(k + ': ' + c[k]));
    process.exit(0);
  }
  const soloRevisar = process.argv.includes('--revisar');
  let atras = 0;
  Object.keys(PAGINAS).forEach(pagina => {
    const f = path.join(RAIZ, pagina), crudo = fs.readFileSync(f, 'utf8'), conCR = /\r\n/.test(crudo);
    const quedo = poner(pagina, crudo);
    if (quedo === enLF(crudo)) return;
    atras++;
    console.log((soloRevisar ? 'se quedó atrás: ' : 'escrita: ') + pagina);
    if (!soloRevisar) fs.writeFileSync(f, conCR ? quedo.replace(/\n/g, '\r\n') : quedo);
  });
  console.log(atras ? atras + ' de ' + Object.keys(PAGINAS).length : 'Las ' + Object.keys(PAGINAS).length + ' páginas están al día.');
  if (soloRevisar && atras) process.exit(1);
}
