/* ============================================================================
 * LAS FOTOS AJENAS NO CORREN CÓDIGO EN EL CRM — 1 de octubre de 2026
 *
 *   node --test pruebas/las-fotos-ajenas-no-corren-codigo.test.js
 *
 * POR QUÉ EXISTE. Las fotos del registro las escribe cualquiera desde la puerta
 * pública (play/), y el servidor solo exigía que empezaran por «data:image/»
 * (base/20260922c_verificacion_cedula.sql:351). crm.html las pintaba crudas
 * dentro de src="" y href="" en «Ver datos» y en «Cruzar con…», y lo mismo los
 * comprobantes. Una «foto» como  data:image/png," onerror="...  cerraba el
 * atributo y corría código dentro del CRM, que tiene la cartera entera.
 * La ubicación del registro también la manda el teléfono, y mapsUrl la pegaba
 * cruda en un href.
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const { abrirEspejo } = require('./banco-espejo.js');
const { abrirSocio } = require('./banco-socio.js');
const { abrirPlataChat } = require('./banco-platachat.js');
const RELOJ = require('./reloj.js');

const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
const P = abrirPanel({ ahora: RELOJ.MOMENTO });
const segura = s => P.ev('fotoSegura(' + JSON.stringify(s) + ')');

describe('fotoSegura', () => {

  test('deja pasar una foto de verdad', () => {
    const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgK==';
    assert.equal(segura(jpg), jpg);
    assert.equal(segura('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  });

  test('bota lo que cierra el atributo o mete código', () => {
    [
      'data:image/png," onerror="alert(1)',
      "data:image/png;base64,AAAA' onerror='alert(1)",
      'data:image/png;base64,AAAA"><script>alert(1)</script>',
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+',
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'data:image/png;base64,AA AA',
      '', null, undefined, 12
    ].forEach(x => assert.equal(segura(x), '', 'dejó pasar ' + JSON.stringify(x)));
  });

  test('el SVG no pasa: puede llevar código adentro', () => {
    assert.equal(segura('data:image/svg+xml;base64,PHN2Zz4='), '');
  });
});

describe('los sitios que pintan fotos ajenas pasan por fotoSegura', () => {

  test('las fotos del registro', () => {
    const i = CRM.indexOf('const crudas=a.fotos||{};');
    assert.ok(i > -1, 'pintarFotosRegistro ya no limpia las fotos antes de pintarlas');
    const trozo = CRM.slice(i, i + 900);
    assert.match(trozo, /cedula_frente:fotoSegura\(crudas\.cedula_frente\)/);
    assert.match(trozo, /cedula_reverso:fotoSegura\(crudas\.cedula_reverso\)/);
    assert.match(trozo, /selfie:fotoSegura\(crudas\.selfie\)/);
  });

  test('los comprobantes', () => {
    assert.ok(!/\$\{c\.foto\}/.test(CRM), 'un comprobante vuelve a pintarse crudo en src o href');
    assert.match(CRM, /const ft=fotoSegura\(c\.foto\)/);
  });

  test('la ubicación del registro sale en números', () => {
    assert.equal(P.ev('mapsUrl({lat:"4.6\\" onmouseover=\\"alert(1)",lng:"-74"})'), '#');
    assert.equal(P.ev('mapsUrl({lat:4.61,lng:-74.08})'), 'https://www.google.com/maps?q=4.61,-74.08');
  });
});

/* 23-dic-2026 — FUERA DEL CRM TAMBIÉN. El celular de Joan, la app del cliente y PlataChat
   abren en grande la foto que mandó el otro lado. Los tres comprueban la forma entera y la
   asignan como propiedad; aquí se les mete una hostil de verdad y se mira que no la toquen.
   Y ninguno la abre en otra pestaña: una pestaña en blanco hereda el origen de quien la abre. */
describe('el espejo, la app del cliente y PlataChat', () => {
  const HOSTILES = ['data:image/png," onerror="alert(1)', 'data:image/png;base64,AAAA"><script>alert(1)</script>',
    'data:text/html;base64,PHNjcmlwdD4=', 'javascript:alert(1)', 'https://otro-sitio.invalid/foto.png', '', null, { toString: null }];
  const BUENA = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD==';
  const VISORES = {
    'panel/espejo.html': [abrirEspejo, 'mostrarFoto'],
    'app/socio.html': [abrirSocio, 'chatMostrarFoto'],
    'platachat/index.html': [abrirPlataChat, 'mostrarFoto']
  };
  for (const [archivo, [abrir, visor]] of Object.entries(VISORES)) {
    test(archivo + ': la foto que no es foto ni se crea ni se abre; la de verdad se asigna como propiedad', async () => {
      const B = abrir({});
      const creados = [];
      B.ctx.document.createElement = t => {
        const x = { _t: t, style: {}, setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {}, appendChild() {}, focus() {}, remove() {} };
        creados.push(x); return x;
      };
      if (B.ctx.document.body && !B.ctx.document.body.appendChild) B.ctx.document.body.appendChild = () => {};
      let ventanas = 0; B.ctx.open = () => { ventanas++; };
      for (const h of HOSTILES) {
        B.ctx.__foto = h;
        B.ev(visor + '(__foto)');
        assert.equal(creados.filter(x => x._t === 'img').length, 0, archivo + ' montó ' + JSON.stringify(h));
      }
      B.ctx.__foto = BUENA;
      B.ev(visor + '(__foto)');
      const img = creados.filter(x => x._t === 'img');
      assert.equal(img.length, 1, 'no enseñó una foto de verdad');
      assert.equal(img[0].src, BUENA);
      assert.equal(ventanas, 0, 'abrió otra pestaña');
    });
  }

  test('la foto chica del chat (la misma lista en las cuatro pantallas) no se pinta si no es una foto', () => {
    const CHAT = require('../app/chat.js');
    for (const h of HOSTILES.filter(x => typeof x === 'string')) {
      const html = CHAT.hiloHTML([{ id: 1, de: 'socio', texto: 'mira', foto: 7, miniatura: h, creado_en: '2026-12-23T15:00:00Z' }], { yo: 'negocio', alVerFoto: 'verFotoCliente' });
      assert.doesNotMatch(html, /<img|onerror|<script/, JSON.stringify(h));
      assert.match(html, /📎 Foto/, 'se calló que venía una foto');
    }
    assert.match(CHAT.hiloHTML([{ id: 1, de: 'socio', texto: '', foto: 7, miniatura: BUENA, creado_en: '2026-12-23T15:00:00Z' }], { yo: 'negocio' }), /<img src="data:image\/jpeg;base64,/);
  });

  test('ninguna de las páginas pega una foto cruda dentro de src, href o srcset', () => {
    for (const f of ['panel/espejo.html', 'app/socio.html', 'platachat/index.html', 'play/index.html', 'panel/crm.html', 'panel/revision.html', 'panel/cartera-painita.js', 'app/revision-fotos.js']) {
      const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
      /* Lo que se busca es «src="' + algo.foto» o «src="${algo.imagen}» sin pasar por la reja. */
      const malos = [...t.matchAll(/(?:src|href|srcset)=\\?"(?:'\s*\+\s*|\$\{)\s*(?!fotoSegura|C\.fotoSegura)([\w.\[\]']*(?:foto|imagen|selfie|cedula_|miniatura|comprobante)[\w.\[\]']*)\s*(?:\+|\})/gi)]
        .filter(m => !/^(?:mini|limpias\.)/i.test(m[1]))
        /* Un nombre suelto vale si ahí mismo, antes, salió de la reja. */
        .filter(m => !new RegExp('(?:var|let|const|,)\\s*' + m[1].replace(/[^\w]/g, '.') + '\\s*=\\s*(?:C\\.)?(?:fotoSegura|fotoDeArchivo)\\(').test(t.slice(Math.max(0, m.index - 700), m.index)))
        .map(m => m[1]);
      assert.deepEqual(malos, [], f);
    }
  });
});
