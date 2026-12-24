/* ============================================================================
 * LO QUE UNA PANTALLA NO PUEDE DECIR — 23 de diciembre de 2026
 *
 * Ninguna pantalla (ni la de los clientes, ni la del equipo, ni la de Joan)
 * muestra nombres de archivos, consultas de base de datos, nombres de funciones
 * ni lo que contestó el servidor por dentro. Los errores dicen qué pasó y qué se
 * puede hacer. Este archivo es la herramienta con la que las pruebas lo vigilan:
 *
 *   TECNICO    · lo que no puede salir en un texto que alguien lee.
 *   limpiar    · un archivo sin sus comentarios (conserva las líneas), para mirar
 *                solo lo que de verdad corre o se pinta.
 *   frases     · los textos de un archivo que alguien puede leer (tres palabras o
 *                más, entre comillas o en el HTML), cada uno con su línea.
 *   paginas    · los archivos del sitio que se abren o se cargan en una pantalla.
 * ========================================================================== */
'use strict';

const TECNICO = new RegExp([
  '\\.sql\\b',                              // un archivo de la base
  'SQL Editor', 'editor SQL', 'el SQL del?\\b',
  'supabase\\.sql',
  'Supabase (respondi|contest)',            // lo que dijo el servidor, tal cual
  '\\bPGRST\\d+',
  '\\bHTTP ?\\d{3}\\b',
  'security definer', 'service_role',
  'select public\\.', 'insert into public\\.',
  '\\b(?:panel|app|play|platachat|base|supabase|pruebas|herramientas)/[\\w./-]+\\.(?:js|mjs|ts|sql|md)\\b',
  '\\b[a-z][a-z0-9]*(?:-[a-z0-9]+)+\\.js\\b',   // cartera-painita.js
  '\\((?:motor|puente|chat|cuenta|sesion|ficha|creditos)\\.js\\)',
  '\\[object Object\\]'
].join('|'), 'i');

/* Quita los comentarios de JS y conserva los saltos de línea, sin tocar cadenas,
   plantillas ni expresiones regulares. */
function limpiarJS(t) {
  let r = '', i = 0, prev = '';
  const n = t.length, pila = [];
  const finPlantilla = j => {
    while (j < n && t[j] !== '`') {
      if (t[j] === '\\') { j += 2; continue; }
      if (t[j] === '$' && t[j + 1] === '{') break;
      j++;
    }
    return j;
  };
  while (i < n) {
    const c = t[i], d = t[i + 1];
    if (c === '/' && d === '*') {
      const j = t.indexOf('*/', i + 2), f = j < 0 ? n : j + 2;
      r += t.slice(i, f).replace(/[^\n]/g, ' '); i = f; continue;
    }
    if (c === '/' && d === '/') {
      let j = t.indexOf('\n', i); if (j < 0) j = n;
      r += ' '.repeat(j - i); i = j; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && t[j] !== c && t[j] !== '\n') { if (t[j] === '\\') j++; j++; }
      r += t.slice(i, j + 1); i = j + 1; prev = c; continue;
    }
    if (c === '`') {
      const j = finPlantilla(i + 1);
      if (t[j] === '`') { r += t.slice(i, j + 1); i = j + 1; prev = '`'; continue; }
      r += t.slice(i, j + 2); i = j + 2; pila.push(0); prev = '{'; continue;
    }
    if (pila.length) {
      if (c === '{') pila[pila.length - 1]++;
      else if (c === '}') {
        if (pila[pila.length - 1] === 0) {
          pila.pop();
          const j = finPlantilla(i + 1);
          if (t[j] === '`') { r += t.slice(i, j + 1); i = j + 1; prev = '`'; continue; }
          r += t.slice(i, j + 2); i = j + 2; pila.push(0); prev = '{'; continue;
        }
        pila[pila.length - 1]--;
      }
    }
    if (c === '/' && (prev === '' || /[(,=:[!&|?{};+\-*%~^<>\n]/.test(prev) || /(?:return|typeof|case)\s*$/.test(r.slice(-10)))) {
      let j = i + 1, clase = false;
      while (j < n && t[j] !== '\n') {
        if (t[j] === '\\') { j += 2; continue; }
        if (t[j] === '[') clase = true;
        else if (t[j] === ']') clase = false;
        else if (t[j] === '/' && !clase) break;
        j++;
      }
      if (t[j] === '/') { r += t.slice(i, j + 1); i = j + 1; prev = '/'; continue; }
    }
    r += c;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return r;
}

/* Un archivo sin comentarios: los de HTML, los de JS dentro de <script> y los de CSS. */
function limpiar(nombre, texto) {
  const t = texto.replace(/\r\n/g, '\n');
  if (!/\.html$/.test(nombre)) return limpiarJS(t);
  let r = '', p = 0, m;
  const re = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi;
  while ((m = re.exec(t))) {
    r += t.slice(p, m.index);
    const x = m[0];
    if (x.startsWith('<!--')) r += x.replace(/[^\n]/g, ' ');
    else if (/^<script/i.test(x)) {
      const a = x.indexOf('>') + 1, b = x.lastIndexOf('</');
      r += x.slice(0, a) + limpiarJS(x.slice(a, b)) + x.slice(b);
    } else r += x.replace(/\/\*[\s\S]*?\*\//g, y => y.replace(/[^\n]/g, ' '));
    p = m.index + x.length;
  }
  return r + t.slice(p);
}

/* Lo de adentro de ${…} es código, no texto: se quita contando llaves. */
function sinHuecos(s) {
  let r = '', i = 0;
  while (i < s.length) {
    if (s[i] !== '$' || s[i + 1] !== '{') { r += s[i++]; continue; }
    let n = 0;
    do { if (s[i] === '{') n++; else if (s[i] === '}') n--; i++; } while (i < s.length && n > 0);
    r += ' ';
  }
  return r;
}

const CADENA = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const PALABRA = /^[«¿¡("'—·]*[A-Za-zÁÉÍÓÚÑáéíóúñü]{2,}/;
function frases(nombre, texto) {
  const t = limpiar(nombre, texto), r = [];
  const pon = (linea, s) => {
    const p = sinHuecos(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (p.split(' ').filter(x => PALABRA.test(x)).length >= 3) r.push({ linea, texto: p });
  };
  const deJS = (js, desde) => {
    let m, linea = desde, visto = 0;
    CADENA.lastIndex = 0;
    while ((m = CADENA.exec(js))) {
      for (; visto < m.index; visto++) if (js[visto] === '\n') linea++;
      pon(linea, m[0].slice(1, -1));
    }
  };
  if (!/\.html$/.test(nombre)) { deJS(t, 1); return r; }
  t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, x => x.replace(/[^\n]/g, ' '))
    .split('\n').forEach((l, i) => pon(i + 1, l));
  let m;
  const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  while ((m = re.exec(t))) deJS(m[1], t.slice(0, m.index).split('\n').length);
  return r;
}

/* Las carpetas del sitio que terminan en una pantalla. Se leen del disco, para que una página
   nueva quede vigilada sin que nadie se acuerde de anotarla. Afuera: el service worker (no
   pinta nada), las librerías ajenas (app/lib) y el programa que dibuja los íconos. */
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const CARPETAS = ['.', 'app', 'play', 'platachat', 'panel', 'legal', 'entrar', 'descargas'];
const FUERA = new Set(['sw.js', 'platachat/haz-iconos.js']);
function paginas() {
  const r = [];
  CARPETAS.forEach(d => fs.readdirSync(path.join(RAIZ, d)).forEach(n => {
    const ruta = d === '.' ? n : d + '/' + n;
    if (/\.(html|js)$/.test(n) && !FUERA.has(ruta) && fs.statSync(path.join(RAIZ, ruta)).isFile()) r.push(ruta);
  }));
  return r.sort();
}
/* Con los renglones como están en el repositorio: en Windows, git los baja con CR LF. */
const leer = ruta => fs.readFileSync(path.join(RAIZ, ruta), 'utf8').replace(/\r\n/g, '\n');

module.exports = { TECNICO, limpiar, limpiarJS, frases, paginas, leer };
