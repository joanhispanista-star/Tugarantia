/* ============================================================================
 * EL SITIO PÚBLICO SON CINCO PÁGINAS — 21 de diciembre de 2026 (v185)
 *
 * Hasta la v184 «la web pública» era un solo archivo, index.html, y cada prueba
 * que cuidaba algo de ella lo leía por su nombre. Desde la v185 la portada es
 * corta y lo que explicaba se mudó, palabra por palabra, a cuatro pestañas.
 *
 * Una prueba que siga leyendo solo index.html deja de vigilar justo lo que se
 * mudó, y sigue en verde: «la portada no dice "quincenal"» es cierto de una
 * portada que ya casi no dice nada. Por eso la lista vive aquí, en un solo
 * sitio, y las pruebas piden una de dos cosas:
 *
 *   · PAGINAS: las cinco, para lo que NINGUNA puede decir, pedir o guardar;
 *   · COMO_FUNCIONA, CUANTO_CUESTA, PREGUNTAS, INSTALAR: la página donde vive
 *     ahora lo que antes buscaban en index.html, para lo que SÍ tiene que estar.
 *
 * La lista sale de herramientas/sitio-comun.js, que es quien copia lo común de
 * una a las demás: si mañana hay una sexta página, se agrega allá y todas las
 * pruebas que piden PAGINAS la vigilan ese mismo día.
 * (pruebas/el-sitio-en-pestanas.test.js comprueba que los nombres de aquí son
 * los de allá, y que en la raíz no hay ninguna página por fuera de la lista.)
 * ==========================================================================*/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sitio = require('../herramientas/sitio-comun.js');

const RAIZ = sitio.RAIZ;
const PORTADA = sitio.MADRE;
const COMO_FUNCIONA = 'como-funciona.html';
const CUANTO_CUESTA = 'cuanto-cuesta.html';
const PREGUNTAS = 'preguntas.html';
const INSTALAR = 'instalar.html';
const PESTANAS = sitio.HIJAS.slice();
const PAGINAS = sitio.PAGINAS.slice();

/**
 * LA QUINCENA EN EL SITIO: LA ÚNICA FRASE QUE SE ADMITE FUERA DE LA GUÍA DE INSTALAR.
 *
 * El 8-oct-2026 Joan sacó de la página la modalidad («quincenal») y el precio: el
 * plazo y el costo los dice la propuesta de cada uno. El 23-oct pidió nombrarla en la
 * guía de instalar (app/instalar.js, PLAZOS), y el 25-dic pidió un video que explique
 * «que son créditos desvare y que se pagan en los días de quincena o en las fechas
 * cuando se paga mensual». Su pedido nuevo manda, y manda solo en lo que pidió: esta
 * frase, una vez, al lado de ese video, en «Cuánto cuesta».
 *
 * Dice CUÁNDO se paga —el día que a la persona le pagan—; no nombra una modalidad, ni
 * un plazo, ni un precio. La cuidan pruebas/segunda-vuelta-8-oct.test.js y
 * pruebas/plazos-en-la-guia.test.js.
 */
const DESVARE = 'Un crédito corto para salir de un apuro. Se paga el día que te pagan: en tu quincena o, si te pagan cada mes, en esa fecha.';

/** El HTML de una página del sitio, con saltos de línea de Unix. */
function leer(pagina) {
  return fs.readFileSync(path.join(RAIZ, pagina), 'utf8').replace(/\r\n/g, '\n');
}

/** Las cinco, cada una con su nombre: [{ pagina, html }]. */
function todas() {
  return PAGINAS.map(pagina => ({ pagina, html: leer(pagina) }));
}

/** Las cinco pegadas, para un «esto no lo dice ninguna». */
function todoJunto() {
  return todas().map(p => p.html).join('\n');
}

/**
 * Lo que una persona LEE en un trozo de HTML: sin comentarios, hojas, guiones ni
 * dibujos; las etiquetas fuera (las de dentro de una frase —<b>, <i>, <a>— sin
 * dejar hueco, las demás como un espacio), las entidades de siempre resueltas y
 * los espacios juntados. Sirve para comparar frases entre páginas sin que
 * importe dónde parte la línea ni qué palabra va en negrilla.
 */
function texto(html) {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(?:b|i|u|em|strong|a)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim();
}

module.exports = {
  RAIZ, PORTADA, COMO_FUNCIONA, CUANTO_CUESTA, PREGUNTAS, INSTALAR, PESTANAS, PAGINAS, DESVARE,
  leer, todas, todoJunto, texto
};
