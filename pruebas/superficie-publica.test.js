'use strict';
/* ===========================================================================
 * LO QUE SE LE OFRECE AL CLIENTE, Y LO QUE NO — 24 de diciembre de 2026
 *
 * El panel no se esconde por no enlazarlo: lo cierran su PIN o su sesión, y el servidor.
 * Esto vigila lo otro: que ninguna página ni archivo del cliente lo nombre, que sus
 * herramientas de prueba no se carguen fuera de él, que los modos de medir no muestren
 * datos de nadie, y que el sitio en este computador no liste lo que hay en la carpeta.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { PAGINAS } = require('../herramientas/rejas.js');
const { limpiar, limpiarJS, leer } = require('./textos-de-pantalla.js');
const { archivoDe, servir } = require('../herramientas/servir.js');
const { abrirPlay } = require('./banco-play.js');

const RAIZ = path.join(__dirname, '..');
const PUBLICAS = Object.keys(PAGINAS).filter(p => !PAGINAS[p].privada);
const PRIVADAS = Object.keys(PAGINAS).filter(p => PAGINAS[p].privada);
const guionesDe = p => [...leer(p).matchAll(/<script[^>]*\bsrc="([^"]+)"/g)]
  .map(m => path.posix.normalize(path.posix.join(path.posix.dirname(p), m[1].split('?')[0])));
const DEL_CLIENTE = [...new Set([].concat(...PUBLICAS.map(guionesDe)))];

/* Lo del panel, por su nombre: sus páginas y los .js que viven en panel/. */
const DEL_PANEL = fs.readdirSync(path.join(RAIZ, 'panel')).filter(f => /\.(html|js)$/.test(f) && f !== 'index.html');
const NOMBRA_EL_PANEL = new RegExp('(?:^|[^\\w-])panel/|(?:^|[^\\w-])(?:' + DEL_PANEL.map(f => f.replace(/\./g, '\\.')).join('|') + ')');
const menciona = t => String(t).split('\n').map((l, i) => (NOMBRA_EL_PANEL.test(l) ? (i + 1) + ': ' + l.trim().slice(0, 120) : '')).filter(Boolean);

describe('el panel no se le ofrece al cliente', () => {
  test('están todas las páginas del panel, y todas son privadas', () => {
    assert.ok(PUBLICAS.length >= 15 && DEL_CLIENTE.length >= 25, 'esta prueba no está mirando lo que cree');
    DEL_PANEL.filter(f => /\.html$/.test(f)).forEach(f => assert.ok(PRIVADAS.includes('panel/' + f), 'panel/' + f + ' no está marcada como privada'));
  });

  test('ninguna página pública lo enlaza ni lo nombra', () => {
    PUBLICAS.forEach(p => assert.deepEqual(menciona(limpiar(p, leer(p))), [], p));
  });

  test('ningún .js que recibe el cliente lo nombra', () => {
    DEL_CLIENTE.forEach(f => assert.deepEqual(menciona(limpiarJS(leer(f))), [], f));
  });

  test('ninguna página pública carga un archivo de panel/', () => {
    assert.deepEqual(DEL_CLIENTE.filter(f => f.startsWith('panel/')), []);
  });

  test('las del panel piden no salir en los buscadores; y no hay una lista pública que las anuncie', () => {
    PRIVADAS.forEach(p => assert.match(leer(p), /<meta name="robots" content="noindex/, p));
    ['robots.txt', 'sitemap.xml'].forEach(f => {
      const r = path.join(RAIZ, f);
      if (fs.existsSync(r)) assert.doesNotMatch(fs.readFileSync(r, 'utf8'), /panel/, f + ' dice dónde está el panel');
    });
  });

  test('y esta prueba sí mira: un enlace puesto a propósito sale', () => {
    ['<a href="panel/crm.html">', "location.href='../panel/'", "abrir('laboratorio-chat.js')", '<a href="espejo.html">']
      .forEach(l => assert.equal(menciona(l).length, 1, l));
    ['un panel de vidrio', 'class="panel"', "$('panel').hidden"].forEach(l => assert.deepEqual(menciona(l), [], l));
  });
});

describe('las herramientas de prueba no quedan a la mano', () => {
  test('el laboratorio del chat solo lo carga el CRM', () => {
    Object.keys(PAGINAS).filter(p => p !== 'panel/crm.html')
      .forEach(p => assert.equal(guionesDe(p).includes('panel/laboratorio-chat.js'), false, p));
  });

  test('no hay páginas de prueba en el sitio: las que hay son las que se vigilan', () => {
    const hay = [];
    (function mirar(d) {
      for (const e of fs.readdirSync(path.join(RAIZ, d), { withFileTypes: true })) {
        if (e.name[0] === '.' || e.name === 'node_modules') continue;
        const r = d ? d + '/' + e.name : e.name;
        if (e.isDirectory()) mirar(r); else if (/\.html?$/.test(e.name)) hay.push(r);
      }
    })('');
    assert.deepEqual(hay.sort(), Object.keys(PAGINAS).sort());
  });

  test('play/?medir=1 muestra números de la cámara y ningún dato de la persona', () => {
    const P = abrirPlay({ search: '?medir=1' });
    const DATOS = { nombres: 'MARIA JOSE', documento: '52123456', celular: '3001112233', correo: 'maria@correo.com', nequi: '3117770001' };
    P.ev('REGISTRO = ' + JSON.stringify(DATOS) + '; FOTOS = { selfie: "data:image/jpeg;base64,CARA" }; MEDIDAS = medidasNuevas();' +
      "anotarDeteccion(12, { ok: false, falla: 'lejos', cara: { x: 0.2, y: 0.2, w: 0.3, h: 0.4 }, tamano: 0.4, desvio: 0.1, movimiento: 0.1 }, 40, { h: 0.4 }); pintarMedidas(false);");
    const t = P.elems.camMedir.textContent;
    assert.match(t, /^MEDIR/);
    Object.values(DATOS).concat(['CARA', 'data:']).forEach(d => assert.equal(t.includes(d), false, 'muestra «' + d + '»'));
  });
});

/* Lo que viaja: con git, lo que git lleva (en el computador de Joan hay papeles que no
   viajan); sin git, todo lo que hay en la carpeta. */
const LO_QUE_VIAJA = (() => {
  try {
    if (!fs.existsSync(path.join(RAIZ, '.git'))) throw new Error('sin git');
    return execFileSync('git', ['ls-files', '-z'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 26, windowsHide: true }).split('\0').filter(f => f && fs.existsSync(path.join(RAIZ, f)));
  } catch (e) {
    const hay = [];
    (function mirar(d) {
      for (const x of fs.readdirSync(path.join(RAIZ, d), { withFileTypes: true })) {
        const r = d ? d + '/' + x.name : x.name;
        if (['.git', 'node_modules', '.claude', 'pruebas/privado'].includes(r)) continue;
        if (x.isDirectory()) mirar(r); else hay.push(r);
      }
    })('');
    return hay;
  }
})();
/* Papeles de trabajo, respaldos de la cartera, llaves. */
const NO_VIAJA = /(^|\/)(NOTAS-INTERNAS|RECETA-|AUDITORIA-|ESTADO-|PLAN-|PLATACHAT-ESTADO|PEGAR-|LLAVE)[^/]*$|(^|\/)respaldo-[^/]*\.json$|\.backup\.json$|(^|\/)\.env(\.|$)|\.(keystore|jks|pem|p8|p12)$/;
/* Las llaves que sí dan permiso, por su forma. La pública de Supabase (sb_publishable_, o un JWT
   con role anon) no está aquí: va en las páginas, y lo que cuida los datos es la base. */
const LLAVES = [/\bsb_secret_[\w-]{16,}/, /\bsbp_[0-9a-f]{30,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bsk-ant-[\w-]{20,}/, /\bsk_live_\w{16,}/, /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[\w-]{35}\b/, /\bgh[pousr]_\w{36}/, /\bxox[abp]-[\w-]{20,}/, /\bpostgres(?:ql)?:\/\/[^\s:/'"]+:[^\s@'"$<{]{6,}@/];
const llavesDe = t => LLAVES.filter(r => r.test(t)).map(String)
  .concat([...t.matchAll(/\beyJ[\w-]{10,}\.(eyJ[\w-]{10,})\.[\w-]{10,}/g)]
    .filter(m => { try { return JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')).role !== 'anon'; } catch (e) { return false; } }).map(() => 'un JWT que no es el público'));

describe('lo que no viaja al repositorio', () => {
  test('ni papeles de trabajo, ni respaldos de la cartera, ni llaves', () => {
    assert.ok(LO_QUE_VIAJA.length > 600, 'esta prueba no está mirando lo que cree');
    assert.deepEqual(LO_QUE_VIAJA.filter(f => NO_VIAJA.test(f)), []);
    ['PLAN-X.md', 'RECETA-Y.md', 'respaldo-2026.json', 'x/.env', '.env.local', 'android/android.keystore', 'LLAVE-FIRMA.txt'].forEach(f => assert.match(f, NO_VIAJA));
    ['README.md', 'pruebas/plan-de-pagos.test.js', 'pruebas/el-respaldo-pausa.test.js', 'app/etapas.js'].forEach(f => assert.doesNotMatch(f, NO_VIAJA));
  });

  test('en la raíz solo hay dos documentos: el README y la ficha', () => {
    assert.deepEqual(LO_QUE_VIAJA.filter(f => /^[^/]+\.(md|txt|docx?|pdf|xlsx?|csv)$/i.test(f)).sort(), ['PLAY-FICHA.md', 'README.md']);
  });

  test('ningún archivo trae una llave de verdad', () => {
    const TEXTO = /\.(js|mjs|ts|html|css|json|webmanifest|sql|md|yml|toml|ps1|svg|txt|py)$/;
    const con = [];
    LO_QUE_VIAJA.filter(f => TEXTO.test(f)).forEach(f => llavesDe(fs.readFileSync(path.join(RAIZ, f), 'utf8')).forEach(l => con.push(f + ': ' + l)));
    assert.deepEqual(con, []);
    const jwt = role => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ role, iss: 'x' })).toString('base64url') + '.firmafirmafirma';
    assert.equal(llavesDe('const K = "' + jwt('service' + '_role') + '"').length, 1, 'no reconoce la de servicio');
    assert.equal(llavesDe('const K = "' + jwt('anon') + '"').length, 0, 'la pública no es una fuga');
    assert.equal(llavesDe('sb_' + 'secret_' + 'a'.repeat(24)).length, 1);
  });

  test('git tampoco deja agregarlos por descuido, y no se traga una prueba', { skip: !fs.existsSync(path.join(RAIZ, '.git')) && 'esta carpeta no tiene git' }, () => {
    const ignora = f => { try { execFileSync('git', ['check-ignore', '-q', '--no-index', f], { cwd: RAIZ, stdio: 'ignore', windowsHide: true }); return true; } catch (e) { return false; } };
    ['PLAN-X.md', 'RECETA-Y.md', 'AUDITORIA-Z.md', 'ESTADO-W.md', 'NOTAS-INTERNAS.md', 'respaldo-2026.json', '.env', 'supabase/.env.local', 'android/android.keystore', 'pruebas/privado/x.json']
      .forEach(f => assert.equal(ignora(f), true, 'git dejaría agregar ' + f));
    ['README.md', 'pruebas/plan-de-pagos-nuevo.test.js', 'pruebas/estado-nuevo.test.js', 'app/etapas.js'].forEach(f => assert.equal(ignora(f), false, 'git se traga ' + f));
  });
});

describe('el sitio en este computador no lista carpetas (herramientas/servir.js)', () => {
  test('una carpeta sin portada, algo con punto o algo de afuera: no hay nada', () => {
    ['/pruebas/', '/pruebas', '/base/', '/app/', '/.git/config', '/.gitignore', '/../secreto.txt', '/%2e%2e/%2e%2e/algo', '/app/..%2f..%2falgo',
      '/app\\..\\..\\algo', '/%', '/no-existe.html'].forEach(d => assert.equal(archivoDe(RAIZ, d), null, d));
    assert.equal(archivoDe(RAIZ, '/'), path.join(RAIZ, 'index.html'));
    assert.equal(archivoDe(RAIZ, '/play/?medir=1'), path.join(RAIZ, 'play', 'index.html'));
    assert.equal(archivoDe(RAIZ, '/.well-known/assetlinks.json'), path.join(RAIZ, '.well-known', 'assetlinks.json'));
  });

  test('y así contesta de verdad; solo escucha en este computador', async () => {
    const s = await servir(RAIZ, 0);
    try {
      assert.equal(s.address().address, '127.0.0.1');
      const u = 'http://127.0.0.1:' + s.address().port;
      const carpeta = await fetch(u + '/pruebas/');
      assert.equal(carpeta.status, 404);
      assert.doesNotMatch(await carpeta.text(), /test\.js|href/);
      const portada = await fetch(u + '/');
      assert.equal(portada.status, 200);
      assert.match(portada.headers.get('content-type'), /^text\/html/);
      assert.match(await portada.text(), /Tu Garantía/);
      assert.equal((await fetch(u + '/', { method: 'POST', body: 'x' })).status, 404);
    } finally { s.close(); s.closeAllConnections(); }
  });

  test('es el que recomienda el README', () => {
    const t = leer('README.md');
    assert.match(t, /node herramientas\/servir\.js/);
    assert.doesNotMatch(t, /http-server|http\.server/);
  });
});
