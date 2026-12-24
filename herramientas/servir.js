'use strict';
/* ===========================================================================
 * EL SITIO EN ESTE COMPUTADOR, PARA PROBARLO — 24 de diciembre de 2026
 *
 *   node herramientas/servir.js [puerto]        (8124 si no se dice)
 *
 * Con doble clic al archivo no funcionan el service worker, la cámara ni el GPS: hace falta
 * un servidor. Los de siempre muestran la lista de todo lo que hay en la carpeta a quien
 * escriba la dirección. Este no: una carpeta sin index.html contesta 404, como el sitio en
 * vivo. Solo escucha en este computador (127.0.0.1), y no entrega nada que empiece por
 * punto (.git, .env…) ni que esté fuera del sitio.
 * ======================================================================== */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.sql': 'text/plain; charset=utf-8'
};

/** El archivo que le toca a esa dirección, o null. */
function archivoDe(raiz, direccion) {
  let p;
  try { p = decodeURIComponent(String(direccion).split(/[?#]/)[0]); } catch (e) { return null; }
  if (p.indexOf('\0') >= 0 || p.split(/[\\/]/).some(t => t !== '.well-known' && t[0] === '.')) return null;
  if (/\/$/.test(p)) p += 'index.html';
  const base = path.resolve(raiz), f = path.resolve(base, '.' + path.posix.normalize('/' + p));
  if (f !== base && f.indexOf(base + path.sep) !== 0) return null;
  try { return fs.statSync(f).isFile() ? f : null; } catch (e) { return null; }
}

function servir(raiz, puerto) {
  return new Promise((listo, no) => {
    const s = http.createServer((q, r) => {
      const f = (q.method === 'GET' || q.method === 'HEAD') ? archivoDe(raiz, q.url) : null;
      if (!f) { r.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return r.end('No hay nada aquí.'); }
      r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      if (q.method === 'HEAD') return r.end();
      fs.createReadStream(f).on('error', () => r.destroy()).pipe(r);
    });
    s.on('error', no);
    s.listen(puerto, '127.0.0.1', () => listo(s));
  });
}

module.exports = { archivoDe, servir };

if (require.main === module) {
  const puerto = Number(process.argv[2]) || 8124;
  servir(path.join(__dirname, '..'), puerto).then(
    () => console.log('El sitio está en http://localhost:' + puerto + '/  (solo en este computador; Ctrl+C lo cierra)'),
    e => { console.error(e.code === 'EADDRINUSE' ? 'El puerto ' + puerto + ' está ocupado: prueba con otro número.' : String(e.message)); process.exitCode = 1; });
}
