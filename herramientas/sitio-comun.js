'use strict';
/* =============================================================================
 * LO COMÚN DE LAS CINCO PÁGINAS DEL SITIO — 21-dic-2026 (v185)
 *
 *   node herramientas/sitio-comun.js             copia lo común de la portada a las demás
 *   node herramientas/sitio-comun.js --revisar   no escribe: dice cuál se quedó atrás
 *
 * POR QUÉ EXISTE. La portada era una sola página larga. Desde la v185 son cinco:
 * la portada (index.html) y cuatro pestañas (como-funciona, cuanto-cuesta,
 * preguntas, instalar). Las cinco llevan TRES COSAS IGUALES: la hoja de estilos
 * común, la cabecera con las pestañas y el pie. Y las llevan escritas adentro, no
 * en un archivo aparte, a propósito: una página y su hoja son dos pedidos a la
 * red, y con señal floja pueden llegar de versiones distintas —lo que ya pasó con
 * los .js (pruebas/la-pagina-nueva-no-corre-con-un-js-viejo.test.js)—; una página
 * que trae todo adentro llega entera o no llega.
 *
 * El precio de eso es que lo común está escrito cinco veces, y lo que está escrito
 * cinco veces se arregla en una y se olvida en cuatro. Esto lo evita:
 *
 *   1. SE CAMBIA EN LA PORTADA (index.html), que es la madre.
 *   2. Se corre esta herramienta: copia cada trozo a las otras cuatro.
 *   3. pruebas/el-sitio-en-pestanas.test.js falla si una se quedó atrás, así que
 *      el paso 2 no se puede olvidar sin que se note.
 *
 * LOS TROZOS van entre marcas que se leen en la propia página:
 *     la hoja común   de   sitio:comun      a   sitio:fin-comun      (un comentario de CSS)
 *     la cabecera     de   sitio:cabecera   a   sitio:fin-cabecera   (un comentario de HTML)
 *     el pie          de   sitio:pie        a   sitio:fin-pie
 * Lo que queda fuera de las marcas es propio de cada página y esto no lo toca.
 *
 * LA ÚNICA DIFERENCIA PERMITIDA: en cada pestaña, sus enlaces a sí misma llevan
 * aria-current="page" (la raya amarilla de la pestaña en la que se está, y lo que
 * un lector de pantalla anuncia como «página actual»). Lo pone esta herramienta;
 * en la portada no va en ninguno.
 *
 * No toca sw.js ni la versión: las páginas se piden primero a la red, así que un
 * cambio de la hoja o de la cabecera llega solo.
 * ===========================================================================*/
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const MADRE = 'index.html';
const HIJAS = ['como-funciona.html', 'cuanto-cuesta.html', 'preguntas.html', 'instalar.html'];
const PAGINAS = [MADRE].concat(HIJAS);

const TROZOS = [
  { nombre: 'la hoja común', desde: '/* sitio:comun', hasta: '/* sitio:fin-comun */' },
  { nombre: 'la cabecera', desde: '<!-- sitio:cabecera', hasta: '<!-- sitio:fin-cabecera -->' },
  { nombre: 'el pie', desde: '<!-- sitio:pie', hasta: '<!-- sitio:fin-pie -->' }
];

const AQUI = ' aria-current="page"';

/* Dónde está un trozo en una página. Cada marca tiene que estar una sola vez: si
   falta o se repite, copiar a ciegas dañaría la página, así que se dice y no se
   escribe nada. */
function trozoDe(html, trozo, archivo) {
  const inicio = html.indexOf(trozo.desde);
  if (inicio < 0) throw new Error(archivo + ': no encuentro dónde empieza ' + trozo.nombre + ' («' + trozo.desde + '»)');
  if (html.indexOf(trozo.desde, inicio + 1) >= 0) throw new Error(archivo + ': ' + trozo.nombre + ' empieza dos veces');
  const cierre = html.indexOf(trozo.hasta, inicio);
  if (cierre < 0) throw new Error(archivo + ': no encuentro dónde termina ' + trozo.nombre + ' («' + trozo.hasta + '»)');
  if (html.indexOf(trozo.hasta, cierre + 1) >= 0) throw new Error(archivo + ': ' + trozo.nombre + ' termina dos veces');
  const fin = cierre + trozo.hasta.length;
  return { inicio, fin, texto: html.slice(inicio, fin) };
}

/* El trozo de la madre, como le toca a `pagina`: sin ninguna marca de «estás aquí»
   y, después, con ella en los enlaces que llevan a esa misma página. */
function paraLaPagina(texto, pagina) {
  const limpio = texto.split(AQUI).join('');
  if (pagina === MADRE) return limpio;
  return limpio.split('<a href="' + pagina + '">').join('<a href="' + pagina + '"' + AQUI + '>');
}

/* Devuelve cómo debe quedar cada pestaña. `leer` deja que la prueba le pase páginas
   de mentira; sin él lee las del repositorio. No escribe nada. */
function sincronizar(leer) {
  const lee = leer || (archivo => fs.readFileSync(path.join(RAIZ, archivo), 'utf8'));
  const madre = lee(MADRE);
  const comunes = TROZOS.map(trozo => ({ trozo, texto: trozoDe(madre, trozo, MADRE).texto }));
  const salida = {};
  for (const hija of HIJAS) {
    let html = lee(hija);
    for (const { trozo, texto } of comunes) {
      const viejo = trozoDe(html, trozo, hija);
      html = html.slice(0, viejo.inicio) + paraLaPagina(texto, hija) + html.slice(viejo.fin);
    }
    salida[hija] = html;
  }
  return salida;
}

if (require.main === module) {
  const soloRevisar = process.argv.includes('--revisar');
  const nuevas = sincronizar();
  let atras = 0;
  for (const hija of HIJAS) {
    const destino = path.join(RAIZ, hija);
    if (fs.readFileSync(destino, 'utf8') === nuevas[hija]) { console.log('  igual      ' + hija); continue; }
    atras++;
    if (soloRevisar) { console.log('  SE QUEDÓ   ' + hija); continue; }
    fs.writeFileSync(destino, nuevas[hija]);
    console.log('  copiado    ' + hija);
  }
  if (soloRevisar && atras) {
    console.log('\nHay ' + atras + ' página(s) con lo común distinto del de ' + MADRE + '. Se arregla con:\n  node herramientas/sitio-comun.js');
    process.exitCode = 1;
  }
}

module.exports = { RAIZ, MADRE, HIJAS, PAGINAS, TROZOS, AQUI, trozoDe, paraLaPagina, sincronizar };
