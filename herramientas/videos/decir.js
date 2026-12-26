/* ============================================================================
 * CÓMO SE DICE LO QUE SE LEE — 25 de diciembre de 2026
 *
 * En la pantalla va «$100.000» y «tugarantia.net»; en la voz, «cien mil pesos» y
 * «tu garantía punto net». Aquí se pasa lo uno a lo otro, para que la voz diga
 * SIEMPRE las mismas palabras que las letras, con las cifras del motor: nadie
 * escribe el guion hablado a mano, y por eso no se puede quedar atrás.
 *
 * Lo usan voz.py (con «node armar.js decir») y la prueba de los videos.
 * ==========================================================================*/
'use strict';

const HASTA_29 = ('cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho ' +
  'diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve').split(' ');
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CIENTOS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

/** Delante de lo que cuenta, «uno» se dice «un»: «ochenta y un centavos», «veintiún pesos». */
const corto = s => s.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
function numero(n) {
  if (!Number.isInteger(n) || n < 0 || n > 999999999) throw new Error('no sé decir ' + n);
  if (n < 30) return HASTA_29[n];
  if (n < 100) return DECENAS[Math.floor(n / 10)] + (n % 10 ? ' y ' + HASTA_29[n % 10] : '');
  if (n === 100) return 'cien';
  if (n < 1000) return CIENTOS[Math.floor(n / 100)] + (n % 100 ? ' ' + numero(n % 100) : '');
  const parte = n < 1000000 ? 1000 : 1000000, m = Math.floor(n / parte), r = n % parte;
  const grupo = parte === 1000 ? (m === 1 ? 'mil' : corto(numero(m)) + ' mil') : (m === 1 ? 'un millón' : corto(numero(m)) + ' millones');
  return grupo + (r ? ' ' + numero(r) : '');
}

/** Una frase de los guiones (con sus <i>, <em> y <b>) → como se dice en voz alta. */
function decir(html) {
  const t = html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')
    .replace(/\$(\d{1,3}(?:\.\d{3})*)/g, (_, n) => { const v = +n.replace(/\./g, ''); return corto(numero(v)) + (v && v % 1000000 === 0 ? ' de' : '') + ' pesos'; })
    .replace(/(\d+) p\. m\./g, (_, h) => numero(+h) + (+h < 7 ? ' de la tarde' : ' de la noche'))
    .replace(/(\d+) centavos/g, (_, n) => corto(numero(+n)) + ' centavos')
    .replace(/tugarantia\.net/g, 'tu garantía punto net')
    /* Los tres puntos del comienzo solo dicen que la frase viene de la anterior. */
    .replace(/^…\s*/, '').replace(/\s+/g, ' ').trim();
  if (/[\d$%<>&]/.test(t)) throw new Error('no sé decir «' + t + '»: agrégalo en herramientas/videos/decir.js');
  return t;
}

module.exports = { decir, numero };
