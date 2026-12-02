/* ============================================================================
 * EL INICIO QUE BRILLA — app/inicio-vivo.js, app/inicio-brillo.css y lo que
 * vistaInicio les pone en app/socio.html.
 * 1 de diciembre de 2026.
 *
 *   node --test pruebas/inicio-vivo.test.js
 *
 * Joan (1-dic), con la foto del Inicio de una clienta: que resalte el nombre,
 * que la laca negra brille, que el botón rojo sea Ferrari, en 3D y con una G de
 * oro, que el papel blanco brille y lleve el nombre de marca de agua siempre
 * andando; y en Navidad, Papá Noel mini caminando, saltando y subiendo un
 * monte, botando cajas y dejando escarcha, y cada 30 s una caja que crece,
 * estalla y deja el nombre en una nube de oro.
 *
 * Lo que cuidan estas pruebas (las fotos y la película las saca
 * PLAN-CRM-movil-bocetos/arnes/foto-inicio-brillo.js, fuera de git):
 *
 *   · EL SITIO. Papá Noel camina en la cabecera (Joan escogió «la a» el 1-dic)
 *     y nunca encima de un botón de pedir. En la cima no pisa las letras de
 *     arriba: el monte del JS y el sitio que abre la hoja tienen que cuadrar.
 *     La primera foto, con un monte de 37 px, le ponía la cabeza encima de
 *     una cifra; con 70 px de sitio, encima del saludo de una clienta Diamante.
 *   · EL CICLO. Montar abre el sitio en la cabecera y desmontar lo cierra (la
 *     cabecera es la misma en todas las pestañas); girar el teléfono monta de
 *     nuevo con el ancho nuevo; con la cuenta oculta espera a que se vea; si
 *     otra pantalla reemplaza #cuerpo sin pasar por irA, se va; y al irse se
 *     callan los oyentes de la marca de agua.
 *   · LOS NOMBRES. Ninguna clase, @keyframes ni variable nueva repite un nombre
 *     de otra hoja de la app: .pn-velo era de la Pista y esta hoja le quitaba
 *     el velo a la hoja de un mundo (lo vio la revisión del 1-dic).
 *   · LOS TELÉFONOS VIEJOS. Sin color-mix() la hoja se apaga entera, y sin la
 *     hoja (o sin su testigo) el guion no monta nada.
 *   · PROMETER. El único texto es «¡Feliz Navidad,» y el nombre: ni regalos, ni
 *     bonos, ni rifas (Ley 643, la misma regla de temporada.test.js).
 *   · ESTORBAR. Nada de la escena se toca ni se lee en voz alta, y con «menos
 *     movimiento» nada se mueve.
 *   · PESAR. En movimiento, solo transform y opacity (la única excepción, el
 *     destello del nombre, está dicha en la hoja); colores, solo por token.
 *   · LA MARCA DE AGUA. El nombre va escapado y el azulejo no trae nada de
 *     fuera.
 *   · SIN LA HOJA. Si inicio-brillo.css no llega, el botón sigue siendo el
 *     «btn arriba» de siempre y lo que agrega vistaInicio queda vacío.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');

const IV = require('../app/inicio-vivo.js');
const JS = leer('app/inicio-vivo.js');
const CSS = leer('app/inicio-brillo.css');
const HOJA = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
const HTML = leer('app/socio.html');

/* Lo que dice una regla de la hoja: `selector{… prop:NNpx …}`. */
function px(selector, prop) {
  const i = HOJA.indexOf(selector + '{');
  assert.ok(i >= 0, 'la hoja no tiene la regla ' + selector);
  const cuerpo = HOJA.slice(i + selector.length, HOJA.indexOf('}', i));
  const m = new RegExp('(?:^|[;{\\s])' + prop + ':(-?[\\d.]+)px').exec(cuerpo);
  assert.ok(m, selector + ' no dice ' + prop);
  return Number(m[1]);
}

describe('las piezas puras', () => {
  test('el nombre corto: dos palabras, como la cabecera, y nada si no es de nadie', () => {
    assert.equal(IV.nombreCorto('Marta Lucía Rojas Pérez'), 'Marta Lucía');
    assert.equal(IV.nombreCorto('  Ana   '), 'Ana');
    assert.equal(IV.nombreCorto('Ana\n\tMaría'), 'Ana María');
    for (const nadie of ['—', '–', '-', 'Socio', 'socio', '', '   ', null, undefined]) {
      assert.equal(IV.nombreCorto(nadie), '', JSON.stringify(nadie) + ' no es un nombre');
    }
    assert.ok(IV.nombreCorto('A'.repeat(40) + ' B').length <= 26, 'un nombre larguísimo se corta');
  });

  test('escapar para el SVG: los cinco que rompen un XML', () => {
    assert.equal(IV.escaparXml('<a & "b" \'c\'>'), '&lt;a &amp; &quot;b&quot; &apos;c&apos;&gt;');
    assert.equal(IV.escaparXml(null), '');
  });

  test('el azulejo de la marca de agua: el nombre tres veces, escapado, y nada de fuera', () => {
    const t = IV.tejaDeAgua('Marta Lucía Rojas');
    assert.ok(t.ancho >= 200 && t.ancho <= 380, 'ancho ' + t.ancho);
    assert.equal(t.alto, 92);
    assert.match(t.url, /^url\("data:image\/svg\+xml,[^"]+"\)$/);
    const svg = decodeURIComponent(t.url.slice('url("data:image/svg+xml,'.length, -2));
    assert.equal(svg.split('>Marta Lucía</text>').length - 1, 3, 'dos renglones en ladrillo + la copia que entra por la izquierda');
    assert.doesNotMatch(svg, /href|<image|<script|url\(|@import/i, 'el azulejo no trae nada de fuera');
    /* Un nombre con letras de XML no rompe el dibujo ni mete etiquetas. */
    const raro = decodeURIComponent(IV.tejaDeAgua('Ana <b>&"x"').url.slice(24, -2));
    assert.doesNotMatch(raro, /<b>/);
    assert.match(raro, /Ana &lt;b&gt;&amp;&quot;x&quot;/);
    /* Sin nombre no hay marca de agua (no se escribe «Socio» en el papel). */
    assert.equal(IV.tejaDeAgua('—'), null);
    assert.equal(IV.tejaDeAgua('Socio'), null);
    /* Ancho acotado: ni un azulejo diminuto ni uno más ancho que el teléfono. */
    assert.equal(IV.tejaDeAgua('Al').ancho, 200);
    assert.equal(IV.tejaDeAgua('Maximiliana Constanza').ancho <= 380, true);
  });

  test('la letra de la nube: el nombre cabe en 300 px', () => {
    assert.equal(IV.letraDeLaNube('Marta Lucía'), 29);
    assert.equal(IV.letraDeLaNube('Maximiliana Rosa'), 24);
    assert.equal(IV.letraDeLaNube('Maximiliana Constanza'), 20);
  });

  test('los tiempos que pidió Joan: una caja cada 30 s, y la primera sin esperar medio minuto', () => {
    assert.equal(IV.CADA_CAJA_MS, 30000);
    assert.ok(IV.PRIMERA_CAJA_MS > 0 && IV.PRIMERA_CAJA_MS <= 10000, 'quien entra a mirar su cuota se va antes de 30 s');
    assert.equal(IV.SALUDO, '¡Feliz Navidad,');
  });

  test('posicionEn y cuadrosAAnimacion: lineal entre cuadros, y la animación lleva los mismos', () => {
    const c = [{ o: 0, x: 0, y: 0, r: 0 }, { o: 0.5, x: 10, y: -4, r: 8, e: 'ease-in' }, { o: 1, x: 20, y: 0, r: 0 }];
    assert.deepEqual(IV.posicionEn(c, 0), { x: 0, y: 0, r: 0 });
    assert.deepEqual(IV.posicionEn(c, 0.25), { x: 5, y: -2, r: 4 });
    assert.deepEqual(IV.posicionEn(c, 1), { x: 20, y: 0, r: 0 });
    assert.deepEqual(IV.posicionEn(c, 7), { x: 20, y: 0, r: 0 }, 'fuera de rango se queda en el borde');
    const a = IV.cuadrosAAnimacion(c);
    assert.deepEqual(a.map(k => k.offset), [0, 0.5, 1]);
    assert.equal(a[1].transform, 'translate(10.0px,-4.0px) rotate(8deg)');
    assert.equal(a[1].easing, 'ease-in');
    assert.equal(a[0].easing, undefined);
  });
});

describe('la vuelta de Papá Noel', () => {
  for (const ancho of [240, 318, 358]) {
    test('sobre ' + ancho + ' px: ida, sube, cima, baja y vuelta, sin salirse del suelo', () => {
      const t = IV.trayecto(ancho);
      assert.deepEqual(t.map(f => f.nombre), ['ida', 'sube', 'cima', 'baja', 'vuelta']);
      const todos = t.flatMap(f => f.cuadros);
      for (const c of todos) {
        assert.ok(c.x >= 0 && c.x <= ancho, 'x=' + c.x + ' se sale de ' + ancho);
        assert.ok(c.y <= 0 && c.y >= -IV.MONTE.cimaY, 'y=' + c.y + ': nunca más alto que la cima');
      }
      /* La cima es la cima del dibujo: el monte va pegado a la derecha (4 px). */
      const cima = t[2].cuadros[0];
      assert.equal(cima.x, ancho - IV.MONTE.ancho - 4 + IV.MONTE.cimaX);
      assert.equal(cima.y, -IV.MONTE.cimaY);
      assert.equal(t[2].bota, 3, 'tres cajitas desde la cima');
      /* Cierra la vuelta: termina donde empezó (si no, salta al repetir). */
      const ida = t[0].cuadros[0], fin = t[4].cuadros[t[4].cuadros.length - 1];
      assert.equal(fin.x, ida.x);
      assert.equal(fin.y, 0);
      for (const f of t) assert.ok(f.ms > 0 && f.ms < 10000, f.nombre + ' dura ' + f.ms);
    });
  }
});

describe('el sitio: la escena no pisa letras', () => {
  test('el monte del JS es el de la hoja', () => {
    assert.equal(px('.noel-monte', 'width'), IV.MONTE.ancho);
    assert.equal(px('.noel-monte', 'height'), IV.MONTE.alto);
    /* La cima del dibujo (30, 5) de 64×42, estirada al monte de la hoja. */
    assert.match(JS, /<svg viewBox="0 0 64 42" preserveAspectRatio="none"/);
    assert.equal(Math.round(30 * IV.MONTE.ancho / 64), IV.MONTE.cimaX);
    assert.equal(Math.round(IV.MONTE.alto - 5 * IV.MONTE.alto / 42), IV.MONTE.cimaY);
  });

  test('en la cabecera: en la cima la cabeza no sube más que el renglón del nivel', () => {
    const santa = px('.noel-santa', 'height');
    const sitio = px('#pCuenta>.cab.con-papanoel', 'padding-bottom');
    /* Pisa `piso` px por encima del borde de abajo de la cabecera. */
    const piso = Number(/piso: (\d+),/.exec(JS)[1]);
    /* Medido el 1-dic con PLAN-CRM-movil-bocetos/arnes/sonda-saludo.js: con 70
       de sitio, a una clienta Diamante («Socio Diamante · $9.718.599») el
       saludo se le corre encima del monte y el gorro lo pisaba 2 px. Con la
       cabeza a la altura del borde del renglón le quedan 6 px, sea cual sea el
       ancho de la pastilla (y a 320 px el saludo baja de renglón: 16 px). */
    assert.ok(IV.MONTE.cimaY + santa <= sitio - piso,
      'en la cima mide ' + (IV.MONTE.cimaY + santa) + ' px y el sitio es de ' + (sitio - piso));
    /* Y los saltos del camino (16 px) pasan 12 px por debajo de la pastilla. */
    assert.match(JS, /var ALTO_SALTO = 16,/);
    assert.ok(16 + santa + 8 <= sitio - piso, 'un salto llega a la pastilla');
  });

  test('cuelga del borde de abajo: si la cabecera crece después, baja con ella', () => {
    assert.match(JS, /esc\.style\.bottom = \(o\.piso - SUELO\) \+ 'px';/);
    assert.doesNotMatch(JS, /esc\.style\.top\b/);
    /* La caja grande sale de donde está el suelo AHORA, y la nube se centra al
       estallar, no con lo que se midió al montar. */
    assert.match(JS, /var suelo = capa\.clientHeight - o\.piso, centro = o\.centro\(\);/);
  });

  test('las cajitas saltan poco y caen al pie del monte, sin pasar del borde', () => {
    /* Salto corto (6, 8, 10 px) desde la mitad de la bolsa: nunca más arriba
       que la cabeza de Papá Noel. */
    assert.match(JS, /var alto = 6 \+ k \* 2, alPie = ALTO_ESCENARIO - 5\.5 - y0;/);
    assert.match(JS, /y0 = ALTO_ESCENARIO \+ p\.y - 18;/);
    /* Para adelante, nunca más allá del borde del escenario. */
    assert.match(JS, /if \(lado > 0\) dx = Math\.min\(dx, o\.ancho - 6 - x0\);/);
  });
});

describe('prometer, estorbar, pesar', () => {
  test('el único texto: «¡Feliz Navidad,» y el nombre (sin palabras de premio)', () => {
    const prohibidas = /regal|bono|premi|rifa|sorteo|descuento|gratis|plata|cupo|ganas?\b|promoci/i;
    /* Lo que se escribe en pantalla sale de dos sitios: el saludo y el nombre. */
    const escritos = [...JS.matchAll(/\.textContent = ([^;]+);/g)].map(m => m[1]);
    assert.deepEqual(escritos, ['SALUDO', "(o.nombre ? o.nombre : 'de corazón') + '!'"]);
    for (const t of [IV.SALUDO, 'de corazón']) assert.doesNotMatch(t, prohibidas, t);
    /* Y nada más entra por innerHTML que los dibujos fijos. */
    const html = [...JS.matchAll(/crear\(doc, '[a-z]+', '[^']+', ([^)]+)\)/g)].map(m => m[1]);
    assert.equal(html.length, 2, 'dos dibujos fijos: el monte y Papá Noel');
    for (const h of html) assert.match(h, /^(DIBUJO_MONTE|'<div class="noel-giro">' \+ DIBUJO_SANTA \+ '<\/div>')$/, h);
    assert.equal((JS.match(/innerHTML/g) || []).length, 1, 'innerHTML solo dentro de crear()');
  });

  test('nada de la escena se toca ni se lee en voz alta', () => {
    assert.match(JS, /esc\.setAttribute\('aria-hidden', 'true'\);/);
    assert.match(JS, /n\.setAttribute\('aria-hidden', 'true'\);/);
    /* Todo lo que el guion cuelga directo de la cabecera (no del escenario):
       el fogonazo se sale por debajo y se tragaba el toque de la tarjeta. */
    const colgados = [...JS.matchAll(/capa\.appendChild\((\w+)\);/g)].map(m => m[1]).sort();
    assert.deepEqual(colgados, ['caja', 'esc', 'fo', 'n', 'v', 'velo']);
    for (const sel of ['.noel-escenario', '.noel-caja', '.noel-fogonazo', '.noel-vuela', '.noel-velo', '.noel-nube']) {
      const cuerpos = [...HOJA.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(m => m[1].split(',').map(s => s.trim()).includes(sel)).map(m => m[2]).join(';');
      assert.match(cuerpos, /pointer-events:none/, sel + ' tiene que dejar pasar el toque');
    }
    /* Lo que vistaInicio agrega a las tarjetas tampoco se lee. */
    assert.match(HTML, /var BRILLO_DE_LACA = '<span class="brillo" aria-hidden="true"><i><\/i><\/span>';/);
    assert.match(HTML, /var CAPA_PERLA = '<span class="perla" aria-hidden="true">/);
  });

  test('en movimiento solo transform y opacity (salvo el destello del nombre, que está dicho)', () => {
    const vistos = [];
    for (const m of HOJA.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
      const props = new Set([...m[2].matchAll(/([a-z-]+)\s*:/g)].map(p => p[1]));
      vistos.push(m[1]);
      if (m[1] === 'ib-nombre') { assert.deepEqual([...props], ['background-position']); continue; }
      for (const p of props) assert.ok(p === 'transform' || p === 'opacity', m[1] + ' mueve ' + p);
    }
    assert.ok(vistos.length >= 15, 'se leyeron ' + vistos.length + ' animaciones');
    assert.match(CSS, /La única\s+\*?\s*excepción es el destello del nombre/, 'la excepción está dicha en la cabecera de la hoja');
    /* Lo que anima el JS: solo transform y opacity también. Cada propiedad que
       aparece en un cuadro de animación ({ offset…, prop: …}) es una de las dos. */
    const trozos = [];
    for (const m of JS.matchAll(/\.animate\(\[/g)) {          // cada .animate([ … ]) escrito ahí mismo
      let i = m.index + m[0].length, nivel = 1;
      for (; i < JS.length && nivel; i++) { if (JS[i] === '[') nivel++; else if (JS[i] === ']') nivel--; }
      trozos.push(JS.slice(m.index, i));
    }
    for (const m of JS.matchAll(/var kf = \[[\s\S]*?\];|kf\.push\(\{[\s\S]*?\}\);/g)) trozos.push(m[0]);   // la caja grande
    assert.ok(trozos.length >= 8, 'se leyeron ' + trozos.length + ' animaciones del JS');
    const enCuadros = new Set();
    for (const t of trozos) for (const p of t.matchAll(/[{,]\s*([a-z]+):/g)) enCuadros.add(p[1]);
    assert.ok(enCuadros.has('transform') && enCuadros.has('opacity'), 'se leyeron los cuadros: ' + [...enCuadros]);
    for (const p of enCuadros) assert.ok(['offset', 'transform', 'opacity', 'easing'].includes(p), 'el JS anima ' + p);
  });

  test('colores solo por token: ni un hex suelto en la hoja', () => {
    assert.deepEqual(HOJA.match(/#[0-9a-fA-F]{3,8}\b/g), null);
    /* Los tokens nuevos viven en la paleta de socio.html, en claro y en oscuro. */
    for (const t of ['--ferrari', '--ferrari-luz', '--ferrari-hondo', '--ferrari-base', '--perla-rosa', '--perla-azul',
      '--perla-brillo', '--perla-filo', '--agua-opacidad']) {
      assert.ok(HTML.includes(t + ':'), t + ' no está en la paleta');
      assert.ok(HOJA.includes('var(' + t + ')') || HOJA.includes('var(' + t + ','), t + ' no se usa en la hoja');
    }
    /* La marca de agua es «muy sutil» (Joan): 5 % en claro, 7 % en oscuro. */
    assert.equal((HTML.match(/--agua-opacidad:\.05;/g) || []).length, 2);
    assert.equal((HTML.match(/--agua-opacidad:\.07;/g) || []).length, 2);
  });

  test('con «menos movimiento», quieto: la hoja apaga sus animaciones y el JS no anima', () => {
    const i = HOJA.indexOf('@media (prefers-reduced-motion:reduce)');
    assert.ok(i >= 0, 'la hoja no mira «menos movimiento»');
    assert.match(JS, /var quieto = !!o\.menosMovimiento;/);
    assert.match(JS, /if \(o\.quieto \|\| !puedeAnimar\) \{/);
    /* Y quieto no oye el dedo ni el giro del teléfono para la marca de agua. */
    assert.match(JS, /if \(capas\.length && !o\.quieto\) oirElMovimiento\(o\.ventana, o\.doc\);/);
    assert.match(HTML, /menosMovimiento: !!\(mm && mm\.matches\)\n    \}\);/);
  });

  test('Papá Noel solo con la temporada prendida; lo demás es de todo el año', () => {
    assert.match(JS, /if \(o\.navidad\) \{/);
    assert.match(HTML, /navidad: document\.documentElement\.classList\.contains\('tg-navidad'\),/);
    /* Al salir de Inicio se va (y con él sus relojes). */
    assert.match(HTML, /if \(tab === 'inicio'\) montarInicioVivo\(\); else desmontarInicioVivo\(\);/);
  });
});

describe('sin la hoja, Inicio se ve como antes', () => {
  test('el botón conserva «btn arriba» y su toque; lo nuevo son capas que sin hoja no pintan', () => {
    const m = /function botonCalcularYPedir\(\) \{\s*return '<button class="btn arriba ferrari" onclick="irA\(\\'calc\\'\)">' \+/.exec(HTML);
    assert.ok(m, 'el botón tiene que seguir siendo un «btn arriba» que lleva a la calculadora');
    assert.match(HTML, /'<span class="fe-g" aria-hidden="true">' \+ G_DEL_BOTON \+ '<\/span>' \+/);
    assert.match(HTML, /'<span class="fe-txt">Calcular y pedir<\/span><i class="fe-brillo" aria-hidden="true"><\/i><\/button>';/);
    /* Las tres tarjetas que tenían el botón lo piden a la misma función. Desde
       v174 las tres lo piden detrás del tope de créditos: con el tope lleno no
       hay botón sino la frase del tope (plata-y-bronce.test.js). Las dos de con
       créditos, por pedirDesdeInicio; la de sin quincenal, ella misma. */
    assert.equal((HTML.match(/pedirDesdeInicio\(\) \+/g) || []).length, 2);
    assert.match(HTML, /\(otroSinQuincenal\.ok \? botonCalcularYPedir\(\) : ''\) \+/);
    assert.match(HTML, /function pedirDesdeInicio\(\) \{[\s\S]*?botonCalcularYPedir\(\);\s*\}/);
    assert.equal(HTML.indexOf('<button class="btn arriba" onclick="irA(\\\'calc\\\')">Calcular y pedir</button>'), -1);
    /* La hoja y el módulo van sin ?v= (si no llegan, «¿llegó lo que pedí?» no frena la app). */
    assert.match(HTML, /<link rel="stylesheet" href="inicio-brillo\.css">/);
    assert.match(HTML, /<script src="inicio-vivo\.js"><\/script>/);
  });

  test('el módulo carga en Node y no toca nada si no hay página', () => {
    assert.deepEqual(IV.montar({}), { agua: 0, papa: false });
    assert.doesNotThrow(() => IV.desmontar());
  });
});

describe('la A: Papá Noel en la cabecera, nunca sobre un botón de pedir', () => {
  /* La B (encima de «Calcular y pedir», lo que Joan había pedido) se fue el
     1-dic: escogió «la a» con las dos fotos delante. La Navidad del 18-nov
     dejó los botones de pedir sin adorno a propósito; temporada.test.js lo
     cuida para su hoja, y esto para la de Papá Noel. */
  const CODIGO = JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  test('el guion no busca botones, ni la tarjeta negra del botón', () => {
    /* (Las tarjetas de papel perla sí: ahí va la marca de agua.) */
    assert.doesNotMatch(CODIGO, /montarEnBoton|\.btn\b|ferrari|\.card\.laca/);
    assert.ok((CODIGO.match(/\.card\.perla>/g) || []).length >= 2, 'la marca de agua busca el papel perla');
    assert.doesNotMatch(CODIGO, /o\.donde|papanoel=/);
    assert.match(CODIGO, /ESTADO\.papa = montarEnCabecera\(d\);/);
  });
  test('la hoja solo abre sitio en la cabecera', () => {
    const selectores = [...HOJA.matchAll(/([^{}]+)\{/g)].map(m => m[1].trim()).filter(s => /con-papanoel|\.noel-/.test(s));
    assert.ok(selectores.length > 10, 'no encontré las reglas de Papá Noel');
    for (const s of selectores) assert.doesNotMatch(s, /\.btn\b|ferrari/, s);
    assert.deepEqual(selectores.filter(s => s.includes('con-papanoel')), ['#pCuenta>.cab.con-papanoel']);
  });
  test('la app ya no lleva el interruptor del boceto', () => {
    const i = HTML.indexOf('function montarInicioVivo()');
    const bloque = HTML.slice(i, HTML.indexOf('function desmontarInicioVivo()', i));
    assert.ok(i >= 0 && bloque.length > 100);
    assert.doesNotMatch(bloque, /donde|papanoel=|BOCETO/);
  });
});

describe('el ciclo: montar y desmontar (con un documento de mentira)', () => {
  /* Lo justo para que montar corra en Node: elementos con clases, estilo,
     hijos y padre. Con «menos movimiento» Papá Noel se para en la cima sin
     animar nada, que basta para mirar el ciclo; la película (con todo
     andando) la saca el arnés. */
  function elemento(clase) {
    const clases = new Set(String(clase || '').split(/\s+/).filter(Boolean));
    return {
      hijos: [], parentNode: null, isConnected: true, innerHTML: '', atributos: {},
      get firstElementChild() { return this.hijos[0] || null; },
      style: { setProperty(k, v) { this[k] = v; } },
      classList: {
        add: c => clases.add(c), remove: c => clases.delete(c), contains: c => clases.has(c),
        toggle: (c, si) => ((si === undefined ? !clases.has(c) : si) ? clases.add(c) : clases.delete(c))
      },
      get className() { return [...clases].join(' '); },
      set className(v) { clases.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => clases.add(c)); },
      setAttribute(k, v) { this.atributos[k] = v; },
      appendChild(h) { h.parentNode = this; this.hijos.push(h); return h; },
      removeChild(h) { this.hijos = this.hijos.filter(x => x !== h); h.parentNode = null; return h; },
      querySelector: () => null, querySelectorAll: () => []
    };
  }
  const oyentes = {};                     // tipo → [funciones] de la ventana
  const cuadros = [];                     // los requestAnimationFrame pendientes
  const vigias = [];                      // los MutationObserver
  class Vigia {
    constructor(fn) { this.fn = fn; this.activo = false; vigias.push(this); }
    observe(blanco, opciones) { this.blanco = blanco; this.opciones = opciones; this.activo = true; }
    disconnect() { this.activo = false; }
  }
  const doc = { hidden: false, createElement: () => elemento(), addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [] };
  const ventana = {
    innerWidth: 390, innerHeight: 844, hoja: true,
    getComputedStyle: () => ({ paddingLeft: '16px', paddingRight: '16px',
      getPropertyValue: k => (k === '--ib-listo' && ventana.hoja ? ' 1' : '') }),
    addEventListener: (tipo, f) => { (oyentes[tipo] = oyentes[tipo] || []).push(f); },
    removeEventListener: (tipo, f) => { oyentes[tipo] = (oyentes[tipo] || []).filter(x => x !== f); },
    requestAnimationFrame: fn => cuadros.push(fn),
    cancelAnimationFrame: id => { cuadros[id - 1] = null; },
    MutationObserver: Vigia,
    DeviceOrientationEvent: function () {}
  };
  const cuadroSiguiente = () => cuadros.splice(0).forEach(fn => fn && fn());
  const avisarVigias = () => vigias.filter(v => v.activo).forEach(v => v.fn([]));
  const cab = elemento('cab laca');
  const wrap = Object.assign(elemento('wrap'), { offsetLeft: 0, clientWidth: 390 });
  Object.assign(cab, { clientHeight: 204, clientWidth: 390, querySelector: s => (s === '.wrap' ? wrap : null) });
  const cuerpo = elemento();
  cuerpo.appendChild(elemento('panel'));  // el .panel de Inicio
  const opciones = { doc, ventana, cuerpo, cabecera: cab, nombre: 'Marta Lucía Rojas', navidad: true, menosMovimiento: true };
  const espera = ms => new Promise(r => setTimeout(r, ms));

  test('monta en la cabecera, colgado del borde de abajo, y al irse le devuelve su alto', () => {
    assert.deepEqual(IV.montar(opciones), { agua: 0, papa: true });
    assert.ok(cab.classList.contains('con-papanoel'));
    assert.equal(cab.hijos.length, 1);
    const esc = cab.hijos[0];
    assert.equal(esc.className, 'noel-escenario');
    assert.equal(esc.atributos['aria-hidden'], 'true');
    assert.equal(esc.style.bottom, '-4px');      // piso 10 − la escarcha de debajo, 14
    assert.equal(esc.style.top, undefined);
    assert.equal(esc.style.left, '16px');
    assert.equal(esc.style.width, '358px');
    IV.desmontar();
    assert.equal(cab.classList.contains('con-papanoel'), false, 'la cabecera se quedaba alta en las otras pestañas');
    assert.equal(cab.hijos.length, 0);
  });

  test('montar dos veces (Inicio se repinta) deja un solo Papá Noel', () => {
    IV.montar(opciones);
    IV.montar(opciones);
    assert.equal(cab.hijos.length, 1);
    IV.desmontar();
    assert.equal(cab.hijos.length, 0);
  });

  test('fuera de la Navidad: ni Papá Noel ni sitio', () => {
    assert.deepEqual(IV.montar({ ...opciones, navidad: false }), { agua: 0, papa: false });
    assert.equal(cab.classList.contains('con-papanoel'), false);
    assert.equal(cab.hijos.length, 0);
    IV.desmontar();
  });

  test('al girar el teléfono se monta otra vez con el ancho nuevo; el alto no cuenta', async () => {
    IV.montar(opciones);
    const antes = cab.hijos[0];
    assert.equal((oyentes.resize || []).length, 1, 'un solo oyente del ancho por sesión');
    const girar = () => oyentes.resize[0]();
    girar();                                            // la barra de direcciones: cambió el alto
    await espera(350);
    assert.equal(cab.hijos[0], antes);
    Object.assign(ventana, { innerWidth: 844 });
    Object.assign(wrap, { clientWidth: 480 });
    girar();
    await espera(350);
    assert.equal(cab.hijos.length, 1);
    assert.notEqual(cab.hijos[0], antes);
    assert.equal(cab.hijos[0].style.width, '448px');
    IV.desmontar();
    /* Fuera de Inicio, girar no monta nada. */
    Object.assign(ventana, { innerWidth: 390 });
    Object.assign(wrap, { clientWidth: 390 });
    girar();
    await espera(350);
    assert.equal(cab.hijos.length, 0);
    assert.equal(cab.classList.contains('con-papanoel'), false);
  });

  test('sin la hoja (o en un teléfono sin color-mix) no monta nada', () => {
    ventana.hoja = false;
    try {
      assert.deepEqual(IV.montar(opciones), { agua: 0, papa: false });
      assert.equal(cab.hijos.length, 0, 'sin estilos, Papá Noel saldría del ancho de la pantalla');
      assert.equal(cab.classList.contains('con-papanoel'), false);
      assert.equal(IV._estado.ultimo, null);
    } finally { ventana.hoja = true; IV.desmontar(); }
  });

  test('con la cuenta todavía oculta no se arma: espera al cuadro en que ya se ve', () => {
    /* abrir() llama a irA('inicio') y después muestra #pCuenta: la cabecera
       mide 0 y Papá Noel se armaba para un ancho de -32 px. */
    wrap.clientWidth = 0;
    assert.deepEqual(IV.montar(opciones), { agua: 0, papa: false });
    assert.equal(cab.hijos.length, 0);
    assert.equal(cab.classList.contains('con-papanoel'), false);
    assert.equal(cuadros.filter(Boolean).length, 1, 'tiene que volver a probar en el cuadro siguiente');
    cuadroSiguiente();                                  // sigue oculta: vuelve a esperar
    assert.equal(cab.hijos.length, 0);
    assert.equal(cuadros.filter(Boolean).length, 1);
    wrap.clientWidth = 390;                             // mostrar('pCuenta')
    cuadroSiguiente();
    assert.equal(cab.hijos.length, 1);
    assert.equal(cab.hijos[0].style.width, '358px');
    assert.ok(cab.classList.contains('con-papanoel'));
    assert.equal(cuadros.filter(Boolean).length, 0);
    IV.desmontar();
  });

  test('si se sale antes de que se vea, no se arma nada', () => {
    wrap.clientWidth = 0;
    IV.montar(opciones);
    IV.desmontar();
    wrap.clientWidth = 390;
    cuadroSiguiente();
    assert.equal(cab.hijos.length, 0);
    assert.equal(cab.classList.contains('con-papanoel'), false);
  });

  test('otra pantalla reemplaza #cuerpo sin pasar por irA: Papá Noel se va con Inicio', () => {
    /* verComunidad, verReglas y «Cambiar mi contraseña» cambian el .panel
       de #cuerpo directamente. */
    IV.montar(opciones);
    assert.equal(cab.hijos.length, 1);
    const vigia = vigias.filter(v => v.activo);
    assert.equal(vigia.length, 1);
    assert.equal(vigia[0].blanco, cuerpo);
    assert.deepEqual(vigia[0].opciones, { childList: true });
    avisarVigias();                                     // algo cambió adentro, pero Inicio sigue
    assert.equal(cab.hijos.length, 1);
    const inicio = cuerpo.hijos[0];
    cuerpo.removeChild(inicio);
    cuerpo.appendChild(elemento('panel'));              // la comunidad
    avisarVigias();
    assert.equal(cab.hijos.length, 0, 'Papá Noel seguía caminando en la comunidad');
    assert.equal(cab.classList.contains('con-papanoel'), false);
    assert.equal(IV._estado.ultimo, null);
    assert.equal(vigias.filter(v => v.activo).length, 0);
    /* Y el Inicio que vuelve (irA) monta otra vez, con su propio testigo. */
    IV.montar(opciones);
    assert.equal(cab.hijos.length, 1);
    IV.desmontar();
    assert.equal(vigias.filter(v => v.activo).length, 0);
  });

  test('al salir de Inicio se callan los oyentes de la marca de agua (la inclinación también)', () => {
    const capa = Object.assign(elemento(), { style: { setProperty(k, v) { this[k] = v; } } });
    const conMarca = { ...opciones, navidad: false, menosMovimiento: false,
      cuerpo: Object.assign(elemento(), { querySelectorAll: s => (s === '.card.perla>.perla>.agua>i' ? [capa] : []) }) };
    conMarca.cuerpo.appendChild(elemento('panel'));
    const tipos = ['scroll', 'pointermove', 'touchmove', 'deviceorientation'];
    assert.equal(IV.montar(conMarca).agua, 1);
    for (const k of tipos) assert.equal((oyentes[k] || []).length, 1, k);
    assert.match(capa.style.maskImage, /^url\("data:image\/svg\+xml/);
    IV.montar(conMarca);                                // un repintado no los duplica
    for (const k of tipos) assert.equal((oyentes[k] || []).length, 1, k);
    IV.desmontar();
    for (const k of tipos) assert.equal((oyentes[k] || []).length, 0, k + ' sigue prendido fuera de Inicio');
    assert.equal(IV._estado.oyentes, false);
  });
});

describe('los nombres no chocan con los de otras hojas', () => {
  /* El 1-dic .pn-velo (Papá Noel) pisó a .pn-velo (la Pista): esta hoja carga
     después y le quitó a la hoja de un mundo su fondo y el toque de cerrar.
     Una clase de otra hoja solo puede aparecer aquí si es de las que esta
     hoja viste A PROPÓSITO (las tarjetas, la cabecera, el botón). */
  const PROPOSITO = ['btn', 'cab', 'card', 'laca', 'lustre'];
  const sinComentarios = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
  const escapar = s => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  const hojas = [...HTML.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]).filter(h => h !== 'inicio-brillo.css');
  const OTRAS = Object.fromEntries(hojas.map(h => ['app/' + h, sinComentarios(leer('app/' + h))]));
  OTRAS['socio.html <style>'] = sinComentarios([...HTML.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n'));
  const selectores = css => [...css.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').matchAll(/([^{}@;]+)\{/g)]
    .flatMap(m => m[1].split(',').map(s => s.trim())).filter(s => s && !/^(from|to|[\d.]+%)$/.test(s));

  test('las hojas que pide socio.html son las que se revisan', () => {
    assert.ok(hojas.includes('pista-niveles.css') && hojas.includes('misiones.css') && hojas.includes('temporada.css'), hojas.join(', '));
    assert.ok(HTML.indexOf('href="inicio-brillo.css"') > HTML.indexOf('href="pista-niveles.css'), 'esta hoja carga después: en un empate, gana ella');
  });

  test('ninguna clase nueva la estiliza otra hoja', () => {
    const mias = new Set(selectores(HOJA).flatMap(s => [...s.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1])));
    assert.ok(mias.has('noel-velo') && mias.has('noel-santa'), 'no encontré las clases de la hoja');
    const choques = [];
    for (const c of mias) {
      if (PROPOSITO.includes(c)) continue;
      const re = new RegExp('\\.' + escapar(c) + '(?![\\w-])');
      for (const [f, css] of Object.entries(OTRAS)) for (const s of selectores(css)) if (re.test(s)) choques.push('.' + c + ' ← ' + f + ': ' + s);
    }
    assert.deepEqual(choques, []);
  });

  test('ni un @keyframes ni una variable con el nombre de otra hoja (son de toda la página)', () => {
    const kf = [...HOJA.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
    const vars = [...new Set([...HOJA.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]))];
    assert.ok(kf.length > 10 && vars.includes('--ib-listo'));
    for (const [f, css] of Object.entries(OTRAS)) {
      for (const k of kf) assert.doesNotMatch(css, new RegExp('@keyframes\\s+' + escapar(k) + '(?![\\w-])'), k + ' ya está en ' + f);
      for (const v of vars) assert.doesNotMatch(css, new RegExp(escapar(v) + '\\s*:'), v + ' ya está en ' + f);
    }
  });

  test('lo de Papá Noel va con noel-, en la hoja y en el guion', () => {
    const PAPA = HOJA.slice(HOJA.indexOf('.noel-escenario{'));
    /* La única regla de esta parte que nombra algo ajeno es la que le abre
       sitio en la cabecera: .cab es la cabecera misma, y con-papanoel la pone
       el guion mientras él camina. */
    const SITIO = '#pCuenta>.cab.con-papanoel';
    for (const s of selectores(PAPA)) {
      const clases = [...s.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]);
      for (const c of clases) assert.ok(/^noel-/.test(c) || s === SITIO, c + ' en «' + s + '»');
    }
    assert.ok(selectores(PAPA).includes(SITIO));
    const enElGuion = [...JS.matchAll(/crear\(doc, '[a-z]+', '([^']+)'/g)].flatMap(m => m[1].split(' '))
      .concat([...JS.matchAll(/classList\.(?:add|remove|toggle)\('([^']+)'/g)].map(m => m[1]));
    assert.ok(enElGuion.length > 12);
    for (const c of enElGuion) assert.ok(/^noel-|^con-papanoel$/.test(c), c);
    for (const k of [...HOJA.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1])) assert.match(k, /^(noel|ib|fe)-/, k);
  });
});

describe('los teléfonos viejos, y el guion sin su hoja', () => {
  test('la hoja entera va dentro de @supports (color-mix): sin él, Inicio queda como antes', () => {
    const h = HOJA.trim();
    const abre = '@supports (color: color-mix(in srgb, red 50%, blue)) {';
    assert.ok(h.startsWith(abre), 'la hoja tiene que empezar por el @supports');
    /* Su llave cierra justo al final: nada queda afuera. */
    let nivel = 0, cierra = -1;
    for (let i = h.indexOf('{'); i < h.length; i++) {
      if (h[i] === '{') nivel++;
      else if (h[i] === '}' && --nivel === 0) { cierra = i; break; }
    }
    assert.equal(cierra, h.length - 1);
  });

  test('la hoja deja su testigo, y el guion lo pregunta antes de montar', () => {
    assert.match(HOJA, /:root\{--ib-listo:1\}/);
    assert.match(JS, /getPropertyValue\('--ib-listo'\)/);
    assert.match(JS, /if \(!hojaLista\(doc, win\)\) return \{ agua: 0, papa: false \};/);
  });

  test('el destello de la G descansa fuera de la G (quieto, sin hoja o antes del primer barrido)', () => {
    /* Sin animación, la raya blanca del destello quedaba encima de la G. */
    assert.match(HTML, /<g class="fe-destello" transform="translate\(300 0\)">/);
  });

  test('la caja grande espera a que tenga los pies en el suelo', () => {
    assert.match(JS, /if \(dondeVa\(\)\.y < -0\.5\) return;/);
  });
});
