'use strict';
/* ==========================================================================
 * ENLACES Y VENTANAS — 23 de diciembre de 2026
 *
 *   node --test pruebas/enlaces-y-ventanas.test.js
 *
 * Una página que se abre en otra pestaña sin rel="noopener noreferrer" se queda
 * con una manija hacia la que la abrió, y sabe de dónde vino. Y una ventana
 * abierta sin dirección (about:blank) hereda el origen de quien la abre: lo que
 * se escriba adentro corre como si fuera esta página.
 *
 *   · todo enlace que abre otra pestaña lleva las dos palabras, también los que
 *     arma el código;
 *   · nadie abre una ventana vacía ni escribe con document.write;
 *   · toda ventana que se abre es una dirección construida, con las dos;
 *   · el certificado de pagos se ve en la misma página, con lo de afuera escapado;
 *   · y ninguna dirección propia va por http.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPlay } = require('./banco-play.js');

const RAIZ = path.join(__dirname, '..');
const LEER = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
/* Lo que se publica y corre en el navegador: las páginas y los .js propios. */
function archivos(carpeta, sale) {
  sale = sale || [];
  for (const n of fs.readdirSync(path.join(RAIZ, carpeta || '.'), { withFileTypes: true })) {
    const f = (carpeta ? carpeta + '/' : '') + n.name;
    if (n.isDirectory()) { if (!/^(\.git|\.github|\.claude|node_modules|pruebas|base|supabase|herramientas|android|app\/lib|PLAN-.*)$/.test(f)) archivos(f, sale); }
    else if (/\.(html|js)$/.test(f)) sale.push(f);
  }
  return sale;
}
const FRENTE = archivos('');
const sinNotas = t => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

describe('otra pestaña', () => {
  test('hay qué mirar: están las páginas y las piezas', () => {
    ['panel/crm.html', 'panel/espejo.html', 'play/index.html', 'app/socio.html', 'platachat/index.html', 'app/extractos.js', 'panel/nube-crm.js'].forEach(f => assert.ok(FRENTE.includes(f), 'falta ' + f));
  });

  test('todo target="_blank" lleva rel="noopener noreferrer"', () => {
    const malos = [];
    FRENTE.forEach(f => {
      const t = sinNotas(LEER(f));
      /* El rel puede ir antes o después, y en otro trozo de la misma cadena. */
      for (const m of t.matchAll(/target=\\?["']_blank\\?["']/g)) {
        const cerca = t.slice(Math.max(0, m.index - 330), m.index + 90);
        const etiqueta = cerca.slice(cerca.lastIndexOf('<a', 330));
        if (!/rel=\\?["']noopener noreferrer\\?["']/.test(etiqueta)) malos.push(f + ': …' + t.slice(m.index - 60, m.index + 80).replace(/\s+/g, ' '));
      }
      for (const m of t.matchAll(/\.target = '_blank'/g)) if (!/\.rel = 'noopener noreferrer'/.test(t.slice(m.index, m.index + 90))) malos.push(f + ': ' + t.slice(m.index - 30, m.index + 60));
    });
    assert.deepEqual(malos, []);
  });

  test('control: un enlace como los de antes sí se detecta', () => {
    assert.doesNotMatch('<a target="_blank" href="x">', /rel=\\?["']noopener noreferrer/);
    assert.doesNotMatch('<a target="_blank" rel="noopener" href="x">', /rel=\\?["']noopener noreferrer/);
  });

  test('toda ventana que se abre lleva dirección y las dos palabras', () => {
    const malas = [];
    FRENTE.forEach(f => {
      const t = sinNotas(LEER(f));
      for (const m of t.matchAll(/(?:window|\bg)\.open\(/g)) {
        const llamada = t.slice(m.index, m.index + 420);
        if (/^\S+\.open\(\s*(?:\)|''|""|'about:blank'|null)/.test(llamada)) { malas.push(f + ' (vacía): ' + llamada.slice(0, 60)); continue; }
        if (!/'_blank',\s*'noopener,noreferrer'\)/.test(llamada)) malas.push(f + ': ' + llamada.slice(0, 80).replace(/\s+/g, ' '));
      }
    });
    assert.deepEqual(malas, []);
  });

  test('nadie escribe un documento con document.write', () => {
    FRENTE.forEach(f => assert.doesNotMatch(sinNotas(LEER(f)), /\.write(?:ln)?\(\s*['"`<]|document\.write|document\.open\(/, f));
  });

  test('WhatsApp: el número va en dígitos y el texto, codificado', () => {
    const P = require('./banco-panel.js').abrirPanel();
    assert.equal(P.ev("waLink(\"300 111-2233\\\" onclick=\\\"alert(1)\", 'Hola <b> & \"tú\"')"), 'https://wa.me/5730011122331?text=Hola%20%3Cb%3E%20%26%20%22t%C3%BA%22');
  });
});

describe('el certificado de pagos', () => {
  const CREDITO = { capital: 200000, meses: 3, fecha_desembolso: '2026-10-01', pagado: false, cuotas: [{ n: 1, fecha: '2026-11-01', total: 70000, pagada: true }, { n: 2, fecha: '2026-12-01', total: 70000, pagada: false }] };
  function abrir(nombres) {
    const P = abrirPlay();
    const v = { capas: [], quitadas: 0, clases: [], impresas: 0, ventanas: 0 };
    P.ventana.document.title = 'Tu crédito rápido y fácil';
    P.ventana.document.body.appendChild = n => { v.capas.push(n); n.parentNode = { removeChild: () => { v.quitadas++; } }; };
    P.ventana.document.body.classList = { add: c => v.clases.push('+' + c), remove: c => v.clases.push('-' + c), toggle() {}, contains: () => false };
    P.ventana.print = () => { v.impresas++; }; P.ventana.open = () => { v.ventanas++; return null; };
    P.ventana.__nombres = nombres; P.ventana.__credito = CREDITO;
    P.ev("SESION={user:{user_metadata:{vinculacion:{nombres:__nombres,apellidos:'Rincón'}}}}; historialDeSesion=function(){ return [__credito]; };");
    P.ev('imprimirCertificado()');
    return { P, v };
  }

  test('se ve en la misma página: ni ventana nueva ni document.write', () => {
    const { P, v } = abrir('Ana');
    assert.equal(v.ventanas, 0, 'abrió otra ventana');
    assert.equal(v.capas.length, 1); assert.equal(v.impresas, 1, 'no llamó a imprimir');
    assert.equal(v.capas[0].className, 'cert');
    assert.match(v.capas[0].innerHTML, /<h1>Certificado de pagos<\/h1><p>Ana Rincón<br>Expedido el /);
    assert.match(v.capas[0].innerHTML, /Cuota 1<\/td>.*Pagada<\/td>.*Cuota 2<\/td>.*Pendiente<\/td>/);
    assert.equal(P.ventana.document.title, 'Certificado de pagos · Tu Garantía');
    assert.deepEqual(v.clases, ['+con-certificado']);
  });

  test('«Volver» lo quita y deja la página como estaba', () => {
    const { P, v } = abrir('Ana');
    P.ev('cerrarCertificado(); cerrarCertificado();');
    assert.equal(v.quitadas, 1);
    assert.deepEqual(v.clases, ['+con-certificado', '-con-certificado']);
    assert.equal(P.ventana.document.title, 'Tu crédito rápido y fácil');
  });

  test('un nombre con código adentro sale como texto', () => {
    const { v } = abrir('<img src=x onerror=alert(1)>');
    assert.doesNotMatch(v.capas[0].innerHTML, /<img/);
    assert.match(v.capas[0].innerHTML, /&lt;img src=x/);
  });

  test('al imprimir sale solo la hoja', () => {
    const t = LEER('play/index.html');
    const m = /@media print\{([\s\S]*?)\n\}/.exec(t);
    assert.ok(m, 'no están los estilos de impresión');
    assert.match(m[1], /body\.con-certificado>\*:not\(\.cert\)\{display:none!important\}/);
    assert.match(m[1], /\.cert-botones\{display:none\}/);
  });
});

describe('las direcciones propias', () => {
  test('ninguna página, manifiesto ni pieza apunta a http://tugarantia.net', () => {
    const otros = ['app/app.webmanifest', 'play/app.webmanifest', 'platachat/app.webmanifest', 'panel/panel.webmanifest', 'panel/espejo.webmanifest', 'sw.js'];
    FRENTE.concat(otros).forEach(f => assert.doesNotMatch(sinNotas(LEER(f)), /http:\/\/(?:www\.)?tugarantia/i, f));
  });

  test('el canonical y el og:url de las públicas son https', () => {
    ['index.html', 'como-funciona.html', 'cuanto-cuesta.html', 'preguntas.html', 'instalar.html'].forEach(f => {
      const t = LEER(f);
      const u = [...t.matchAll(/(?:rel="canonical" href|property="og:url" content|property="og:image" content)="([^"]+)"/g)].map(m => m[1]);
      assert.ok(u.length, f + ' no dice su dirección');
      u.forEach(x => assert.match(x, /^https:\/\/tugarantia\.net\//, f + ': ' + x));
    });
  });
});
