'use strict';
/* ==========================================================================
 * UNA SOLA REJA PARA LAS FOTOS — 23 de diciembre de 2026
 *
 *   node --test pruebas/una-sola-reja-de-fotos.test.js
 *
 * Las fotos del registro, de la cédula, del comprobante y del chat las escribe
 * el teléfono de otra persona. fotoSegura() es la única puerta: lo que no es
 * una imagen no se pinta, y se dice que llegó algo que no es una foto. Decir
 * «no subió fotos» de alguien que sí mandó algo es mentirle a quien decide.
 *
 *   · la ficha que ve el equipo y «Quién se está registrando ahora», montadas
 *     con fotos preparadas: ni una etiqueta de más, y el aviso puesto;
 *   · el visor en grande, en la misma página y otra vez por la reja;
 *   · las copias de la reja (panel, registro, revisión y chat) contestan lo
 *     mismo ante lo que no es una foto;
 *   · y en ningún archivo del frente una foto vuelve a quedar en un enlace.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const RELOJ = require('./reloj.js');

const RAIZ = path.join(__dirname, '..');
const LEER = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const BUENA = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD=';
const OTRA = 'data:image/png;base64,iVBORw0KGgo=';
/* Lo que alguien puede mandar en el lugar de una foto. */
const MALAS = [
  'data:image/png," onerror="alert(1)',
  'data:image/png;base64,AAAA"><script>alert(1)</script>',
  "data:image/jpeg;base64,AAAA' onerror='alert(1)",
  'data:text/html;base64,PHNjcmlwdD4=',
  'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+',
  'javascript:alert(1)',
  'https://otro.sitio/foto.jpg',
  'blob:https://tugarantia.net/1-2-3'
];
const panel = () => abrirPanel({ ahora: RELOJ.MOMENTO, red: () => Promise.reject(new Error('sin red')) });
const imagenes = h => [...String(h).matchAll(/<img[^>]*\ssrc="([^"]*)"/g)].map(m => m[1]);

describe('la ficha que ve el equipo', () => {
  const ficha = (P, fotos) => P.ev('fichaHTML(' + JSON.stringify({ nombre: 'Ana', cedula: '1', celular: '3001112233', datos: {}, huella: {}, fotos }) + ')');

  test('una foto de verdad se pinta tal cual', () => {
    const h = ficha(panel(), { cedula_frente: BUENA, cedula_reverso: OTRA, selfie: BUENA });
    assert.deepEqual(imagenes(h), [BUENA, OTRA, BUENA]);
    assert.doesNotMatch(h, /no es una imagen|no son imágenes/);
  });

  MALAS.forEach(mala => test('esto no se pinta, y se dice: ' + mala.slice(0, 44), () => {
    const h = ficha(panel(), { cedula_frente: BUENA, cedula_reverso: mala, selfie: null });
    assert.deepEqual(imagenes(h), [BUENA], 'se pintó algo que no es una foto');
    assert.doesNotMatch(h, /<script|onerror=/i);
    assert.match(h, /Llegó un archivo en lugar de foto que no es una imagen/);
  }));

  test('si TODO lo que llegó no son fotos, no se dice «no subió fotos»', () => {
    const h = ficha(panel(), { cedula_frente: MALAS[0], selfie: MALAS[3] });
    assert.deepEqual(imagenes(h), []);
    assert.match(h, /Llegaron 2 archivos en lugar de foto que no son imágenes/);
    assert.doesNotMatch(h, /no subió fotos/i);
  });

  test('y si de verdad no subió ninguna, sí se dice, sin aviso de más', () => {
    const h = ficha(panel(), {});
    assert.match(h, /no subió fotos/i);
    assert.doesNotMatch(h, /en lugar de foto/);
  });

  test('las que trae la nube al gerente llegan enteras a esa cuenta: ninguna se bota callada', async () => {
    const P = panel();
    P.ev("REG_EQ={estado:'listo',registros:[{id:4,nombre:'Ana',telefono:'3001112233',cedula:'1',datos:{},creado_en:'2026-12-20T15:00:00Z'}]};");
    P.ev('rpcEquipo=function(){ return Promise.resolve({ ok:true, status:200, j:{ ok:true, huella:{}, fotos:' + JSON.stringify({ cedula_frente: BUENA, selfie: MALAS[1] }) + ' } }); };');
    P.ev("verRegistroEq('3001112233')");
    for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r));
    const h = P.elems.mBody.innerHTML;
    assert.deepEqual(imagenes(h), [BUENA]);
    assert.match(h, /Llegó un archivo en lugar de foto/);
  });
});

describe('quién se está registrando ahora', () => {
  const vivo = fotos => { const P = panel(); P.ev('VIVO_EQ=' + JSON.stringify([{ nombre: 'Ana', celular: "300 111 2233',alert(1),'", paso: 3, de_pasos: 9, actualizado: null, avance: {}, fotos }])); return P; };

  test('solo se pintan las fotos; lo demás se cuenta y se dice', () => {
    const h = vivo({ cedula_frente: BUENA, cedula_reverso: MALAS[0], selfie: MALAS[4], otra: null }).ev('cuerpoVivoEq()');
    assert.deepEqual(imagenes(h), [BUENA]);
    assert.doesNotMatch(h, /onerror=|svg\+xml/);
    assert.match(h, /Llegaron 2 archivos en lugar de foto/);
  });

  test('el botón de escribirle lleva solo dígitos', () => {
    const h = vivo({}).ev('cuerpoVivoEq()');
    const boton = /onclick="([^"]*)"[^>]*>📲 Escribirle/.exec(h);
    assert.ok(boton, 'no está el botón');
    assert.match(boton[1], /^escribirleVivoEq\('\d{10,15}'\)$/);
  });
});

describe('la foto en grande', () => {
  test('se abre en la misma página, con la que se ve, y pasa otra vez por la reja', () => {
    const P = panel();
    P.ev('window.__abiertas=[]; mostrarFoto=function(f,r){ window.__abiertas.push([f,r]); };');
    P.ctx.__img = { tagName: 'IMG', src: BUENA, alt: 'Cédula, por delante' };
    P.ctx.__mala = { tagName: 'IMG', src: MALAS[0], alt: 'Selfie' };
    P.ctx.__nada = { tagName: 'A', querySelector: () => null };
    P.ev('verFotoGrande(__img); verFotoGrande(__mala); verFotoGrande(__nada); verFotoGrande(null)');
    assert.deepEqual(JSON.parse(P.ev('JSON.stringify(window.__abiertas)')), [[BUENA, 'Cédula, por delante']]);
  });

  test('un archivo pasa por la misma reja antes de pintarse', async () => {
    const P = panel();
    P.ctx.__foto = { bytes: 'abc', type: 'image/jpeg' }; P.ctx.__pagina = { bytes: '<b>', type: 'text/html' };
    assert.match(await P.ev('fotoDeArchivo(__foto)'), /^data:image\/jpeg;base64,/);
    await assert.rejects(async () => { await P.ev('fotoDeArchivo(__pagina).catch(function(m){ throw new Error(m); })'); }, /no_es_foto/);
  });
});

describe('las copias de la reja contestan lo mismo', () => {
  /* La función está escrita en dos páginas (cada una es un archivo suelto): si
     alguien afloja una, esto lo dice. */
  const cuerpo = f => { const m = /function fotoSegura\(src\) ?\{[\s\S]*?(\/\^data:image[^\n]*\/)\.test\(s\)/.exec(LEER(f)); assert.ok(m, f + ': no encontré la reja'); return m[1]; };
  test('panel/crm.html y play/index.html tienen la misma', () => assert.equal(cuerpo('play/index.html'), cuerpo('panel/crm.html')));

  test('ni la del panel, ni la de la revisión, dejan pasar nada de la lista', () => {
    const P = panel(), RF = require('../app/revision-fotos.js');
    MALAS.forEach(m => {
      assert.equal(P.ev('fotoSegura(' + JSON.stringify(m) + ')'), '', 'panel: ' + m);
      assert.equal(RF.fotoSegura(m), '', 'revisión: ' + m);
    });
    assert.equal(P.ev('fotoSegura(' + JSON.stringify(BUENA) + ')'), BUENA);
  });

  test('la del chat bota todo lo que no es base64 limpio de una imagen', () => {
    /* app/chat.js admite el tipo svg+xml porque la base también; dentro de un
       <img> un svg no corre código. Lo que cierra un atributo o cambia de tipo, no pasa. */
    const CH = require('../app/chat.js');
    MALAS.filter(m => m.indexOf('svg+xml') < 0).forEach(m => assert.equal(CH.esFoto(m), false, m));
  });
});

describe('en el código', () => {
  const FRENTE = ['panel/crm.html', 'panel/espejo.html', 'panel/revision.html', 'panel/subir.html', 'panel/cartera-painita.js', 'panel/extractos-crm.js',
    'panel/historia-laboral-crm.js', 'play/index.html', 'app/socio.html', 'platachat/index.html', 'app/extractos.js', 'app/historia-laboral.js'];
  const sinNotas = t => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

  test('ninguna foto queda en un enlace: ni la cadena, ni una dirección temporal', () => {
    /* Los únicos archivos que sí salen en un enlace son los PDF de la historia laboral y
       del extracto: sus bytes se comprueban antes y su enlace dura un minuto. */
    const DE_PDF = ['panel/extractos-crm.js', 'panel/historia-laboral-crm.js'];
    FRENTE.forEach(f => {
      const t = sinNotas(LEER(f));
      /* «f.url» de la historia laboral no es una foto: es la página del fondo de pensiones. */
      const malos = [...t.matchAll(/<a\b[^>]*href="[^"]*(?:foto|FOTO|imagen|\bv\.url|ft\}|x\[1\])[^"]*"[^>]*>/g)].map(m => m[0].slice(0, 140));
      assert.deepEqual(malos, [], f + ': una foto volvió a un href');
      const escritos = [...t.matchAll(/(.{0,40})\.href\s*=\s*(?:u|url|src|foto|imagen)\b/g)].filter(m => !/prefetch/.test(m[1])).map(m => m[0].trim());
      if (DE_PDF.indexOf(f) < 0) assert.deepEqual(escritos, [], f + ': una foto se escribe en el href de un enlace');
    });
  });

  test('control: la galería de antes sí se detecta', () => {
    const antes = '<a href="${x[1]}" target="_blank"><img src="${x[1]}">';
    assert.match(antes, /<a\b[^>]*href="[^"]*(?:x\[1\])[^"]*"/);
  });

  test('en el CRM ningún src se arma con escHTML: solo con lo que devolvió la reja', () => {
    const t = sinNotas(LEER('panel/crm.html'));
    assert.doesNotMatch(t, /src="\$\{escHTML\(|src="' ?\+ ?escHTML\(/);
  });

  test('en el registro, las fotos del teléfono pasan por la reja antes de pintarse', () => {
    const t = sinNotas(LEER('play/index.html'));
    const crudas = [...t.matchAll(/<img[^>]{0,80}src="' \+ \(?(?!fotoSegura\()([^+]{1,40})\+/g)].map(m => m[1].trim());
    assert.deepEqual(crudas, []);
    assert.doesNotMatch(t, /\.src = FOTOS/);
  });
});
