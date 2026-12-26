/* ============================================================================
 * LOS VIDEOS DICEN LO QUE DICE LA PÁGINA — 25 de diciembre de 2026
 *
 *   node --test pruebas/los-videos-dicen-lo-que-la-pagina.test.js
 *
 * Joan pidió videos que expliquen para qué sirve Tu Garantía y cómo funciona, y
 * uno más sobre los créditos desvare. Son tres, y un video tiene un problema que
 * una página no tiene: NO SE CORRIGE SOLO. Si mañana cambia una regla del motor, la
 * hora de corte o una frase de la portada, el video seguiría prometiendo lo de
 * antes, con música y con la cara de la casa, y rodando por WhatsApp. Lo anunciado
 * obliga.
 *
 * Por eso lo que se lee en los videos vive en herramientas/videos/guiones.js, y
 * aquí se cuidan seis cosas:
 *
 *   1. SE ARMARON CON LO DE HOY. Junto a los videos queda medios/videos.json con
 *      la huella de cada uno —sus palabras, sus dibujos, su música y su voz— y las
 *      cifras del motor. Si algo cambió después, se dice aquí cuál y con el arreglo
 *      escrito. Y la voz dice lo mismo que las letras, a la misma hora.
 *   2. CADA FRASE TIENE SU RESPALDO en una página publicada, una por una.
 *   3. LO QUE NUNCA DICEN, ni escrito ni dibujado.
 *   4. LOS ARCHIVOS abren en cualquier teléfono y caben en su presupuesto.
 *   5. LA PÁGINA los ofrece sin gastarle datos a nadie que no los haya tocado.
 *   6. app/videos.js, que los pone a andar, con un navegador de mentira.
 *
 * LO QUE ESTO NO DICE: que se vean bien, ni que la voz y la música suenen bien. Lo
 * primero se miró cuadro por cuadro (armar.js hoja); lo segundo solo lo dice
 * alguien oyéndolos.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SITIO = require('./sitio-publico.js');
const A = require('../herramientas/videos/armar.js');
const { decir, numero } = require('../herramientas/videos/decir.js');
const M = require('../app/motor.js');
const CS = require('../app/calculadora-solicitud.js');
const V = require('../app/videos.js');

const RAIZ = SITIO.RAIZ;
const G = A.guiones();
const REHACER = 'Se arregla volviendo a armarlo: node herramientas/videos/armar.js faltan (y si cambió una frase o una cifra, antes python herramientas/videos/voz.py)';
const existe = f => fs.existsSync(path.join(RAIZ, f));
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const sinComentarios = html => html.replace(/<!--[\s\S]*?-->/g, ' ');
const cop = n => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/* En qué página va cada video, qué dirección se comparte y con qué palabras. */
const DONDE = {
  'para-que-sirve': { pagina: SITIO.PORTADA, enlace: 'https://tugarantia.net/#video', manda: 'Mira para qué sirve Tu Garantía' },
  'como-funciona': { pagina: SITIO.COMO_FUNCIONA, enlace: 'https://tugarantia.net/como-funciona.html#video', manda: 'Mira cómo funciona Tu Garantía' },
  'credito-desvare': { pagina: SITIO.CUANTO_CUESTA, enlace: 'https://tugarantia.net/cuanto-cuesta.html#video', manda: 'Mira qué es un crédito desvare' }
};

/* Todo lo que se lee en un video, limpio: [segundo, frase]. */
const loQueDice = cual => G[cual].letras.concat(G[cual].chicas).map(x => [x[0], SITIO.texto(x[2])]);

/* ==========================================================================
 * 1. SE ARMARON CON LO DE HOY
 * ======================================================================== */
describe('1 · los videos se armaron con las palabras, las cifras, los dibujos y la voz de hoy', () => {
  const hecho = existe('medios/videos.json') ? JSON.parse(leer('medios/videos.json')) : null;

  test('las cifras que dicen son las del motor', () => {
    assert.ok(hecho, 'falta medios/videos.json. ' + REHACER);
    assert.equal(hecho.cifras.cupo_datos, M.CUPON_KYC_MAXIMO,
      'el video promete ' + hecho.cifras.cupo_datos + ' de cupo al completar los datos y el motor da ' + M.CUPON_KYC_MAXIMO + '. ' + REHACER);
    assert.equal(hecho.cifras.centavos, Math.round(M.FACTOR_GARANTIA * 100),
      'el video dice ' + hecho.cifras.centavos + ' centavos y el motor ya es otro. ' + REHACER);
    assert.deepEqual(Object.keys(hecho.cifras).sort(), ['centavos', 'cupo_datos']);
  });

  test('nadie cambió una palabra, un dibujo, la música o la voz sin volver a armarlos', () => {
    assert.ok(hecho, 'falta medios/videos.json. ' + REHACER);
    A.CUALES.forEach(c => assert.equal(hecho.huellas[c], A.huella(c), 'el video «' + G[c].titulo + '» es de antes del último cambio. ' + REHACER));
    A.CUALES.forEach(c => assert.equal(hecho.segundos[c], G[c].dura, c));
    assert.deepEqual(Object.keys(hecho.huellas), A.CUALES);
  });

  test('lo de un video no obliga a rehacer los otros: cada uno responde por lo suyo', () => {
    const G2 = require('../herramientas/videos/guiones.js'), voz = JSON.parse(leer('herramientas/videos/voz/voz.json'));
    assert.equal(new Set(A.CUALES.map(c => A.huella(c))).size, A.CUALES.length);
    /* Los que tienen archivo propio no se nombran en los que son de todos. */
    A.CUALES.filter(A.suyo).forEach(c => ['pelicula.js', 'pelicula.css', 'musica.js'].forEach(f =>
      assert.ok(!leer('herramientas/videos/' + f).includes(c), f + ' es de todos y nombra a ' + c + ': tocarlo rehace los demás')));
    assert.deepEqual(Object.keys(G2({ cupo_datos: 1, centavos: 1 })), A.CUALES);
    assert.deepEqual(Object.keys(voz.videos), A.CUALES);
  });

  test('ninguna cifra va escrita a mano en los guiones: salen todas del motor', () => {
    const otro = require('../herramientas/videos/guiones.js')({ cupo_datos: 123456, centavos: 77 });
    const t = JSON.stringify(otro);
    assert.ok(t.includes('$123.456') && t.includes('77 centavos'));
    assert.ok(!t.includes(cop(M.CUPON_KYC_MAXIMO)) && !/\b80\b/.test(t), 'quedó una cifra escrita a mano');
    /* Y en la película tampoco: los dos montos de la calculadora dibujada salen de ahí mismo. */
    const p = leer('herramientas/videos/pelicula.js').replace(/\/\*[\s\S]*?\*\//g, ' ');
    assert.deepEqual((p.match(/\$\d[\d.]*/g) || []).filter(x => x !== '$0'), [], 'la película trae plata escrita a mano');
  });

  /* LA VOZ. Gara mueve la boca, y lo que se oye tiene que ser lo que se lee. */
  test('la voz dice las mismas palabras que las letras, con las cifras del motor', () => {
    const voz = A.voz();   // falla aquí mismo si una frase o una cifra cambió y la voz se quedó con la de antes
    assert.equal(hecho.voz, voz.quien, 'los videos se armaron con otra voz. ' + REHACER);
    A.CUALES.forEach(c => {
      assert.deepEqual(voz.videos[c].frases.map(f => f.dice), G[c].letras.map(x => decir(x[2])), c);
      assert.ok(existe('herramientas/videos/voz/' + c + '.m4a'), 'falta la pista de voz de ' + c);
    });
    const todo = A.CUALES.flatMap(c => voz.videos[c].frases.map(f => f.dice)).join(' | ');
    assert.ok(todo.includes(numero(M.CUPON_KYC_MAXIMO) + ' pesos de cupo'), 'la voz no dice el cupo del motor');
    assert.ok(todo.includes(numero(Math.round(M.FACTOR_GARANTIA * 100)) + ' centavos'), 'la voz no dice los centavos del motor');
  });

  test('cada frase se oye mientras se lee: entra con sus letras y termina antes que ellas', () => {
    const voz = A.voz();
    A.CUALES.forEach(c => voz.videos[c].frases.forEach((f, i) => {
      const a = Math.max(0, G[c].letras[i][0]), b = G[c].letras[i][1];
      assert.ok(f.desde >= a && f.desde - a <= 0.3, c + ': «' + f.dice + '» se oye en el segundo ' + f.desde + ' y se lee desde el ' + a);
      assert.ok(f.desde + f.dura <= b + 0.05, c + ': «' + f.dice + '» se sigue oyendo cuando ya se lee otra cosa');
    }));
  });

  test('Gara mueve la boca cuando se oye la voz, y solo entonces', () => {
    const voz = A.voz();
    A.CUALES.forEach(c => {
      const { boca, frases } = voz.videos[c];
      assert.match(boca, /^\d+$/);
      assert.equal(boca.length, Math.round(G[c].dura * A.FPS), c + ': la boca no dura lo que dura el video');
      let callada = boca;
      frases.forEach(f => {
        const i = Math.round(f.desde * A.FPS), n = Math.ceil(f.dura * A.FPS) + 1, suya = boca.slice(i, i + n);
        assert.ok([...suya].filter(x => +x >= 4).length > suya.length * 0.4, c + ': «' + f.dice + '» se oye y la boca casi no se abre');
        callada = callada.slice(0, i) + '0'.repeat(n) + callada.slice(i + n);
      });
      assert.match(callada, /^0+$/, c + ': la boca se mueve sin que se oiga nada');
    });
    assert.match(leer('herramientas/videos/pelicula.js'), /window\.BOCAS/, 'la película ya no sigue la voz');
  });

  test('una cifra escrita se dice en palabras; y si no sabe decir algo, avisa en vez de callárselo', () => {
    assert.equal(decir('empiezas con <i>$100.000 de cupo</i>…'), 'empiezas con cien mil pesos de cupo…');
    assert.equal(decir('…desde $1.000.000 y <i>81 centavos</i>'), 'desde un millón de pesos y ochenta y un centavos');
    assert.equal(decir('antes de las 6&nbsp;p.&nbsp;m., en <b>tugarantia.net</b>'), 'antes de las seis de la tarde, en tu garantía punto net');
    assert.deepEqual([16, 21, 100, 101, 1000, 21000, 123456].map(numero),
      ['dieciséis', 'veintiuno', 'cien', 'ciento uno', 'mil', 'veintiún mil', 'ciento veintitrés mil cuatrocientos cincuenta y seis']);
    assert.throws(() => decir('el 20 % ya'), /no sé decir/);
  });
});

/* ==========================================================================
 * 2. CADA FRASE TIENE SU RESPALDO
 * ======================================================================== */
describe('2 · cada frase de los videos ya está dicha en una página publicada', () => {
  const P = SITIO.PORTADA, C = SITIO.COMO_FUNCIONA, Q = SITIO.PREGUNTAS, K = SITIO.CUANTO_CUESTA, T = 'legal/terminos.html';
  /* El cuento: la situación de quien mira, o el título. No prometen nada. */
  const CUENTO = ['Se dañó la nevera.', 'Y te pagan en ocho días.', '¿Y mientras tanto?', 'Para eso sirve Tu Garantía.', '¿Cómo funciona Tu Garantía?',
    'Se te varó la moto.', 'Y sin moto no hay trabajo.', '¿Y el pago? Todavía no llega.', '¿Y cuándo se paga?'];
  /* Lo demás: qué dice el video → dónde lo dice el sitio, palabra por palabra. */
  const RESPALDO = {
    'Crédito rápido, sin tanto papeleo.': [[P, 'Crédito rápido, sin tanto papeleo.']],
    'Eso es inclusión financiera:': [[P, 'Inclusión financiera']],
    'crédito también para la gente que trabaja.': [[C, 'Crédito a tu medida para gente que trabaja.']],
    'Sin fiador.': [[P, 'Sin fiador, sin codeudor y sin empeñar nada']],
    'Sin codeudor.': [[P, 'Sin fiador, sin codeudor y sin empeñar nada']],
    'Y sin empeñar nada.': [[P, 'Sin fiador, sin codeudor y sin empeñar nada']],
    'Fácil. Tus datos y tu cédula, desde el celular.': [[P, 'Tus datos y tu cédula'], [C, 'Pides desde el celular']],
    'Rápido. Si pides antes de las 6 p. m., te respondemos el mismo día.': [[P, 'Si pides antes de las 6 p. m., te respondemos el mismo día.'], [Q, 'Si pides antes de las 6 p. m., te respondemos el mismo día.']],
    'Cuando lo necesites. Tú dices cuánto y para cuándo.': [[P, 'Nos dices cuánto necesitas y para cuándo']],
    'El costo lo ves en pesos, antes de aceptar.': [[P, 'El costo lo ves en pesos antes de aceptar']],
    'Tu historial es tu garantía.': [[P, 'tu historial es tu garantía']],
    'Pide lo que necesitas en tugarantia.net': [[P, 'Pide lo que necesitas']],
    'Cada solicitud la revisa una persona.': [[P, 'Cada solicitud la revisa una persona.']],
    'No somos un banco. Cada solicitud la revisa una persona: podemos no aprobarla.':
      [[P, 'No somos un banco ni una entidad vigilada'], [P, 'Cada solicitud la revisa una persona.'], [T, 'proponerte otra cosa, o no aprobarla']],
    'Son tres pasos.': [[C, 'Tres pasos']],
    'Nos das tus datos, desde el celular.': [[C, 'Nos das tus datos'], [C, 'Pides desde el celular']],
    'Pides lo que necesitas, y dices para cuándo.': [[P, 'Nos dices cuánto necesitas y para cuándo']],
    'Te mandamos una propuesta: el costo en pesos y el día de pago.': [[C, 'Te mandamos una propuesta con el costo exacto en pesos, el día de pago']],
    'La aceptas solo si te sirve.': [[C, 'la aceptas solo si te sirve']],
    'Pagas, y creces.': [[C, 'Pagas y creces']],
    'Y tu garantía es tu cupo: lo que puedes pedir.': [[C, 'tu cupo es tu garantía: puedes pedir exactamente lo que tienes']],
    '¿Y si te atrasas? Cada día suma un recargo…': [[K, 'Si te atrasas, cada día de atraso suma un recargo'], [Q, 'cada día de atraso suma un recargo']],
    '…pero no pierdes la garantía que llevas.': [[Q, 'No pierdes la garantía que llevas']],
    'Abre tu cuenta en tugarantia.net': [[K, 'Abrir mi cuenta y pedirlo']],
    'El cupo no es dinero: es hasta cuánto puedes pedir.': [[T, 'Es cupo para empezar, no dinero'], [C, 'puedes pedir exactamente lo que tienes']],
    'Cada solicitud la revisa una persona. Podemos no aprobarla.': [[P, 'Cada solicitud la revisa una persona.'], [T, 'proponerte otra cosa, o no aprobarla']],
    'No somos un banco. No captamos dinero del público.': [[P, 'No somos un banco ni una entidad vigilada'], [P, 'No captamos dinero del público.']],
    'Para eso es un crédito desvare:': [[K, '¿Qué es un crédito desvare?']],
    'un crédito corto, para salir de un apuro.': [[K, 'Un crédito corto para salir de un apuro.']],
    'El día que te pagan.': [[K, 'Se paga el día que te pagan'], [Q, 'el día que te pagan']],
    '¿Te pagan por quincena? En tu quincena.': [[K, 'Se paga el día que te pagan: en tu quincena']],
    '¿Te pagan cada mes? En esa fecha.': [[K, 'si te pagan cada mes, en esa fecha']],
    'Nos dices qué día te pagan, y te proponemos la fecha.': [[Q, 'Tú nos dices para cuándo puedes pagar —el día que te pagan— y te proponemos fechas que te sirvan.']],
    'La fecha y el costo en pesos los ves antes de aceptar.': [[K, 'Cada crédito tiene un costo fijo en pesos que ves en tu propuesta, junto con la fecha de pago y todas sus condiciones, antes de aceptar nada.']],
    'Es para resolver algo puntual, entre un pago y otro…': [[K, 'es para resolver algo puntual entre un pago y otro, no para vivir de él.']],
    '…no para vivir de él.': [[K, 'es para resolver algo puntual entre un pago y otro, no para vivir de él.']],
    '¿Ves que no llegas? Escríbenos antes, y buscamos una salida.': [[K, 'si ves que no llegas, escríbenos antes de la fecha y buscamos una salida juntos.']]
  };
  /* Las que llevan una cifra: la frase se arma con la del motor, igual que en el guion. */
  RESPALDO['Completos, empiezas con ' + cop(M.CUPON_KYC_MAXIMO) + ' de cupo…'] =
    [[P, cop(M.CUPON_KYC_MAXIMO) + ' de cupo para empezar, al completar tus datos'], [Q, 'Completos, llegas a ' + cop(M.CUPON_KYC_MAXIMO)]];
  RESPALDO['…sin haber pagado un peso todavía.'] = [[Q, 'Completos, llegas a ' + cop(M.CUPON_KYC_MAXIMO) + ' sin haber pagado un peso todavía.']];
  RESPALDO['De cada peso de costo que pagas, ' + Math.round(M.FACTOR_GARANTIA * 100) + ' centavos se te vuelven garantía.'] =
    [[P, Math.round(M.FACTOR_GARANTIA * 100) + ' centavos de cada peso de costo que pagas se te vuelven garantía tuya.']];

  const TEXTOS = {};
  [P, C, Q, K, T].forEach(f => { TEXTOS[f] = SITIO.texto(sinComentarios(leer(f))); });

  for (const cual of A.CUALES) {
    test('«' + G[cual].titulo + '»: frase por frase', () => {
      const dichas = loQueDice(cual);
      assert.ok(dichas.length >= 15, 'no encontré lo que dice el video');
      dichas.forEach(([t, frase]) => {
        if (CUENTO.includes(frase)) return;
        const donde = RESPALDO[frase];
        assert.ok(donde, 'en el segundo ' + t + ' el video dice «' + frase + '» y esta prueba no sabe qué página lo respalda');
        donde.forEach(([pagina, publicado]) => assert.ok(TEXTOS[pagina].includes(publicado),
          'el video dice «' + frase + '» porque ' + pagina + ' decía «' + publicado + '», y ya no lo dice. Cambia la frase en herramientas/videos/guiones.js. ' + REHACER));
      });
    });
  }

  test('la lista no se pudre: no respalda frases que ningún video dice ya', () => {
    const dichas = new Set(A.CUALES.flatMap(c => loQueDice(c).map(x => x[1])));
    Object.keys(RESPALDO).concat(CUENTO).forEach(f => assert.ok(dichas.has(f), 'ningún video dice «' + f + '»: sácala de la lista'));
  });

  test('«te respondemos el mismo día» va con su hora de corte, y mientras se lee está a la vista que la revisa una persona', () => {
    let vistas = 0;
    A.CUALES.forEach(cual => G[cual].letras.forEach(([a, b, html]) => {
      const t = SITIO.texto(html);
      if (!/mismo d[ií]a/i.test(t)) return;
      vistas++;
      assert.match(t, /antes de las 6 p\. m\., te respondemos el mismo día/);
      const chica = G[cual].chicas.find(([x, y, c]) => /la revisa una persona/.test(c) && x <= a + 1 && y >= b);
      assert.ok(chica, cual + ': en el segundo ' + a + ' promete el mismo día y no dice que la revisa una persona');
    }));
    assert.equal(vistas, 1);
  });

  /* 25-dic-2026 — Joan pidió decir que se paga en la quincena o en la fecha del pago mensual, y nada
     más: el plazo y el costo los pone él en la propuesta de cada uno (su decisión del 8-oct). */
  test('el del crédito desvare dice cuándo se paga sin anunciar un plazo, un monto ni un precio', () => {
    const dichas = loQueDice('credito-desvare').map(x => x[1]);
    dichas.forEach(t => assert.ok(!/[\d$]/.test(t), 'anuncia una cifra: «' + t + '»'));
    assert.ok(!/modalidad|plan quincenal|cuotas?\b/i.test(dichas.join(' ')));
    ['quincena', 'cada mes', 'no para vivir de él', 'antes de aceptar'].forEach(x => assert.ok(dichas.join(' ').includes(x), 'ya no dice «' + x + '»'));
  });

  test('todos terminan diciendo qué NO somos, y se alcanza a leer', () => {
    A.CUALES.forEach(cual => {
      const [a, b, t] = G[cual].chicas[G[cual].chicas.length - 1];
      assert.match(t, /^No somos un banco\./, cual);
      assert.equal(b, G[cual].dura, cual + ': se va antes de que termine el video');
      /* Quince letras por segundo es lo que se usa para subtítulos. */
      assert.ok((b - a) * 15 >= t.length, cual + ': no da tiempo de leerlo');
    });
  });

  test('todo da tiempo de leerse', () => {
    A.CUALES.forEach(cual => {
      G[cual].letras.concat(G[cual].chicas).forEach(([a, b, html]) => {
        const t = SITIO.texto(html), aLaVista = b - Math.max(0, a) - 0.4;
        assert.ok(aLaVista * 17 >= t.length || t.length <= 14, cual + ', segundo ' + a + ': «' + t + '» está ' + aLaVista.toFixed(1) + ' s a la vista');
      });
      /* Y nunca queda la pantalla sin una frase. */
      const L = G[cual].letras;
      L.forEach((x, i) => { if (i) assert.equal(x[0], L[i - 1][1], cual + ': hueco en el segundo ' + x[0]); });
      assert.ok(L[0][0] <= 0 && L[L.length - 1][1] === G[cual].dura, cual);
    });
  });
});

/* ==========================================================================
 * 3. LO QUE NUNCA DICEN
 * ======================================================================== */
describe('3 · ni escrito ni dibujado', () => {
  /* Lo que va dibujado dentro de la película (los letreros del teléfono, del calendario, de
     la propuesta). Va aquí uno por uno: un letrero nuevo no nace callado. */
  const LETREROS = ['Tu cédula', '¿Cuánto necesitas?', '¿Para cuándo?', '15 días', '1 mes', '3 meses', 'El costo lo ves en pesos antes de aceptar.',
    '18°', 'Faltan', '8', 'días para tu pago', 'Tu cuenta', 'Tus datos', 'Tienes respuesta', 'en 1 mes', 'El costo,', 'en pesos', 'Tu cupo', 'Has pagado: $0',
    'Tu propuesta', 'Te prestamos', 'El costo, en pesos', 'El día de pago', 'Lo que sube tu cupo', 'No me sirve', 'La acepto', 'Pagaste', 'Se cerró tu crédito',
    'Un peso de costo que pagas', '10', 'Tu día de pago', '+ recargo por día', 'Lo que llevas', 'Tu Garantía', 'tugarantia.net'];
  const pelicula = leer('herramientas/videos/pelicula.js').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'\s*\+\s*'/g, '');
  const dibujados = [...new Set([...pelicula.matchAll(/>([^<>{}=;'&|]*[A-Za-zÁÉÍÓÚáéíóúñ0-9¿¡][^<>{}=;'&|]*)</g)].map(m => m[1].trim()))];
  /* Los de un video con archivo propio se leen de sus escenas ya armadas: { escena: [letrero…] }. */
  const suyos = {};
  A.CUALES.filter(A.suyo).forEach(c => {
    const { escenas } = require('../herramientas/videos/' + A.suyo(c)).ver({ azar: () => 0, CHECK: '', tel: (id, dentro) => dentro, gente: () => '', GENTE: {} });
    suyos[c] = {};
    Object.keys(escenas).forEach(k => { suyos[c][k] = [...escenas[k].html.matchAll(/>([^<>]*\S[^<>]*)</g)].map(m => m[1].trim()); });
  });
  const DEL_1_AL_30 = Array.from({ length: 30 }, (z, i) => String(i + 1));
  const SUYOS = { 'credito-desvare': {
    moto: ['10', 'Hoy', '11', '12', '13', '14', '15', 'Tu pago', 'Crédito desvare'],
    quincena: ['Tu mes', ...DEL_1_AL_30, 'Te pagan', 'Pagas', 'Quincena: 15 y 30', 'Cada mes: el 30'],
    fecha: ['Tu cuenta', 'Qué día te pagan', 'Quincenal (15 y 30)', 'Mensual, fin de mes', 'Semanal', 'Diario', 'Otro', 'No es fijo',
      'Para que la fecha de tu cuota caiga después de que te paguen, y no antes.', 'Tu propuesta', 'El día de pago', '15', 'El costo, en pesos', 'Lo que sube tu cupo', 'No me sirve', 'La acepto'],
    puente: ['15', 'Un pago', '30', 'El otro'],
    avisa: ['12', '13', 'Hoy', '14', '15', 'Tu fecha', 'No alcanzo a pagar', 'Busquemos una salida']
  } };

  test('los letreros dibujados son los de la lista, ni uno más', () => {
    assert.deepEqual(dibujados.slice().sort(), LETREROS.slice().sort());
    assert.deepEqual(suyos, SUYOS);
  });

  test('«Qué día te pagan» es la pregunta del registro, con sus opciones y su porqué', () => {
    const campo = require('../app/cuenta.js').CAMPOS.find(c => c.id === 'dia_pago');
    assert.deepEqual(suyos['credito-desvare'].fecha.slice(1, 3 + campo.opciones.length), [campo.etiqueta, ...campo.opciones, campo.porque]);
    /* Los dos días que se alumbran en el mes son los que la opción nombra. */
    const dias = /\((\d+ y \d+)\)/.exec(campo.opciones[0])[1];
    assert.ok(suyos['credito-desvare'].quincena.includes('Quincena: ' + dias));
  });

  test('la propuesta dibujada es la misma en los dos videos que la muestran', () => {
    const p = suyos['credito-desvare'].fecha.slice(suyos['credito-desvare'].fecha.indexOf('Tu propuesta')).filter(x => x !== '15');
    p.forEach(x => assert.ok(dibujados.includes(x), 'la propuesta de «Cómo funciona» no trae «' + x + '»'));
  });

  test('los plazos dibujados se pueden pedir, y los datos son los cinco que se piden', () => {
    const plazos = CS.ATAJOS_DIAS.map(a => a.texto);
    ['15 días', '1 mes', '3 meses'].forEach(d => assert.ok(plazos.includes(d), 'el video ofrece «' + d + '» y la calculadora no'));
    const filas = /function filas\(pre\) \{\s*return (\[[^\]]+\])/.exec(pelicula);
    assert.ok(filas, 'no encontré la lista de datos del teléfono dibujado');
    const datos = [...leer(SITIO.COMO_FUNCIONA).matchAll(/<span class="dato">([^<]+)<\/span>/g)].map(m => m[1].trim());
    const limpio = x => x.toLowerCase().replace(/^(?:tu|tus|la|el|una|un)\s+/, '');
    const dibuja = [...filas[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    assert.equal(dibuja.length, datos.length, 'el video dibuja ' + dibuja.length + ' datos y se piden ' + datos.length + ': ' + datos.join(', '));
    dibuja.forEach(d => assert.ok(datos.some(x => limpio(x).includes(limpio(d)) || limpio(d).includes(limpio(x))), 'el video pide «' + d + '» y la página pide: ' + datos.join(', ')));
  });

  test('nada de plata que no es: la garantía es cupo, no ahorro ni dinero; ni promesas de aprobar', () => {
    const NUNCA = [/ahorr/i, /alcanc[ií]a/i, /\btu (?:plata|dinero)\b/i, /inversi[oó]n|rendimiento|ganancia/i, /gratis|sin costo|regal/i, /sin inter[eé]s/i, /%/,
      /aprobad|aprobaci[oó]n|te aprobamos/i, /garantizad|segur[oa]\b/i, /al instante|inmediat|en minutos|en segundos|ya mismo/i, /\ba todos\b|a cualquiera/i,
      /el (?:m[aá]s|mejor|[uú]nico)/i, /datacr[eé]dito|centrales? de riesgo|reportad/i, /nequi|daviplata|bancolombia/i, /invita|referid|c[oó]digo/i,
      /[uú]ltim[oa]s? (?:d[ií]a|cupo|hora)|solo por hoy|corre\b/i];
    const todo = A.CUALES.flatMap(c => loQueDice(c).map(x => x[1])).concat(dibujados, Object.values(suyos).flatMap(e => Object.values(e).flat()));
    assert.ok(todo.length > 60);
    todo.forEach(t => NUNCA.forEach(re => assert.ok(!re.test(t), 'un video dice «' + t + '»')));
    /* «Dinero» solo para decir lo que la garantía NO es, y lo que no recibimos. */
    todo.filter(t => /dinero|plata/i.test(t)).forEach(t => assert.match(t, /no es dinero|No captamos dinero/, t));
    /* Y «banco», solo para decir que no lo somos. */
    todo.filter(t => /banco/i.test(t)).forEach(t => assert.match(t, /^No somos un banco\./, t));
  });
});

/* ==========================================================================
 * 4. LOS ARCHIVOS
 * ======================================================================== */
describe('4 · los archivos abren en cualquier teléfono y caben en su presupuesto', () => {
  /* Las cajas de un MP4: [{ tipo, desde, hasta }] entre dos posiciones. */
  function cajas(b, i, fin) {
    const c = [];
    while (i + 8 <= fin) {
      let n = b.readUInt32BE(i);
      if (n === 1) n = Number(b.readBigUInt64BE(i + 8));
      if (n < 8) break;
      c.push({ tipo: b.toString('latin1', i + 4, i + 8), desde: i + 8, hasta: Math.min(i + n, fin) });
      i += n;
    }
    return c;
  }
  const una = (c, tipo) => c.find(x => x.tipo === tipo);

  for (const cual of A.CUALES) for (const forma of Object.keys(A.FORMAS)) {
    const nombre = 'medios/' + cual + '-' + forma;
    test(nombre + ': MP4 que empieza a verse sin bajarse entero, con su medida y su duración', () => {
      assert.ok(existe(nombre + '.mp4'), 'falta ' + nombre + '.mp4. ' + REHACER);
      const b = fs.readFileSync(path.join(RAIZ, nombre + '.mp4'));
      /* 4 MB son unos 12 segundos en un 3G colombiano, y arranca mucho antes. */
      assert.ok(b.length <= 4 * 1024 * 1024, nombre + '.mp4 pesa ' + (b.length / 1048576).toFixed(1) + ' MB');
      const arriba = cajas(b, 0, b.length), tipos = arriba.map(c => c.tipo);
      assert.equal(tipos[0], 'ftyp');
      assert.ok(tipos.indexOf('moov') > 0 && tipos.indexOf('moov') < tipos.indexOf('mdat'), 'el índice va después de la imagen: ' + tipos.join(' '));
      const moov = una(arriba, 'moov'), adentro = cajas(b, moov.desde, moov.hasta), mvhd = una(adentro, 'mvhd').desde;
      const dura = b.readUInt32BE(mvhd + 16) / b.readUInt32BE(mvhd + 12);
      assert.ok(Math.abs(dura - G[cual].dura) < 0.15, nombre + ' dura ' + dura.toFixed(2) + ' s y su guion ' + G[cual].dura);
      /* Una pista de imagen con su medida, y una de sonido. */
      const pistas = adentro.filter(c => c.tipo === 'trak').map(t => {
        const tkhd = una(cajas(b, t.desde, t.hasta), 'tkhd');
        return b.readUInt32BE(tkhd.hasta - 8) / 65536 + '×' + b.readUInt32BE(tkhd.hasta - 4) / 65536;
      });
      assert.deepEqual(pistas.sort(), ['0×0', A.FORMAS[forma].ancho + '×' + A.FORMAS[forma].alto].sort(), nombre + ': ' + pistas.join(', '));
    });

    test(nombre + '.webp: su foto, de la misma medida y liviana', () => {
      assert.ok(existe(nombre + '.webp'), 'falta ' + nombre + '.webp. ' + REHACER);
      const b = fs.readFileSync(path.join(RAIZ, nombre + '.webp'));
      assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWEBPVP8 ');
      assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], [A.FORMAS[forma].ancho, A.FORMAS[forma].alto]);
      assert.ok(b.length <= 60 * 1024, 'pesa ' + b.length + ' bytes, y esa sí la baja todo el que abre la página');
    });
  }

  test('son menos de un minuto: caben enteros en un estado de WhatsApp', () => {
    A.CUALES.forEach(c => assert.ok(G[c].dura > 20 && G[c].dura < 60, c + ' dura ' + G[c].dura));
  });
});

/* ==========================================================================
 * 5. LA PÁGINA
 * ======================================================================== */
describe('5 · la página los ofrece, y no le gasta datos a quien no los tocó', () => {
  const SW = leer('sw.js');

  for (const cual of A.CUALES) {
    const { pagina, enlace } = DONDE[cual];
    const html = sinComentarios(SITIO.leer(pagina));
    const seccion = (/<section class="[^"]*\bcon-video\b[^"]*">[\s\S]*?<\/section>/.exec(html) || [''])[0];
    const ancla = (/<a class="cine"([^>]*)>([\s\S]*?)<\/a>/.exec(seccion) || []);
    const atributo = n => (new RegExp('\\b' + n + '="([^"]*)"').exec(ancla[1] || '') || [])[1];

    test(pagina + ': el video de «' + G[cual].titulo + '» es un enlace a su archivo, con su foto', () => {
      assert.equal((html.match(/data-video\b/g) || []).length, 1, 'un video por página');
      assert.ok(ancla[0], 'no encontré el video');
      assert.ok(seccion.indexOf('<div class="cine-caja" id="video">') > 0, '#video no es la caja del video: quien abra el enlace de WhatsApp no ve el botón');
      assert.match(ancla[1], /\bdata-video\b/);
      /* Sin app/videos.js, el enlace abre el video: por eso apunta al archivo. */
      assert.equal(atributo('href'), 'medios/' + cual + '-celular.mp4');
      assert.equal(atributo('data-celular'), 'medios/' + cual + '-celular.mp4');
      assert.equal(atributo('data-computador'), 'medios/' + cual + '-computador.mp4');
      const fuente = /<source media="\(max-width:900px\)" srcset="([^"]+)">/.exec(ancla[2]), foto = /<img src="([^"]+)" width="(\d+)" height="(\d+)"/.exec(ancla[2]);
      assert.equal(fuente && fuente[1], 'medios/' + cual + '-celular.webp');
      assert.deepEqual(foto && foto.slice(1), ['medios/' + cual + '-computador.webp', '1280', '720']);
      [atributo('href'), atributo('data-computador'), fuente[1], foto[1]].forEach(f => assert.ok(existe(f), pagina + ' pide ' + f + ' y no existe'));
      /* El corte entre parado y acostado es uno solo: la foto, la hoja y el guion. */
      assert.equal(V.ANGOSTA.replace(/\s/g, ''), '(max-width:900px)');
    });

    test(pagina + ': dice cuánto dura, y el botón del final lleva a pedir', () => {
      const s = Math.round(G[cual].dura) + ' segundos';
      assert.ok(SITIO.texto(ancla[2]).includes(s), 'el letrero no dice ' + s);
      assert.ok(atributo('aria-label').includes('Dura ' + s), 'a quien no ve la pantalla no se le dice que dura ' + s);
      assert.equal(atributo('data-pide'), 'play/#registro');
      /* Dice lo mismo que el botón que el video dejó dibujado: completa la frase de arriba. */
      const final = SITIO.texto(G[cual].letras[G[cual].letras.length - 1][2]);
      assert.ok(final.endsWith(' en ' + V.PIDE), 'el video termina en «' + final + '» y el botón dice «' + V.PIDE + '»');
    });

    test(pagina + ': se manda por WhatsApp con su dirección, y el enlace cae en el video', () => {
      const w = /<a class="mandar" target="_blank" rel="noopener noreferrer"\s+href="https:\/\/wa\.me\/\?text=([^"]+)">([^<]+)<\/a>/.exec(seccion);
      assert.ok(w, 'no encontré «Mandarlo por WhatsApp»');
      const texto = decodeURIComponent(w[1]);
      assert.equal(encodeURIComponent(texto), w[1], 'el texto no va bien codificado');
      assert.equal(texto, DONDE[cual].manda + ': ' + enlace);
      assert.match(html, /id="video"/);
    });

    test(pagina + ': no trae el video escrito, no lo pide al abrir, y la reja lo deja pasar cuando lo toquen', () => {
      /* La portada tiene un solo <video>, el de la moneda: lo cuida su propia prueba. */
      assert.ok(!/<video\b/.test(seccion), 'el video quedó escrito en la página: se empezaría a bajar solo');
      assert.ok(!/rel="preload"[^>]*\.mp4/.test(html));
      assert.match(html, /<script src="app\/videos\.js(?:\?v=\d+)?"><\/script>/);
      const reja = (/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html) || [])[1] || '';
      assert.match(reja, /media-src [^;]*'self'/, 'la política de la página no deja cargar videos de aquí: se tocaría y no pasaría nada');
    });
  }

  test('desde la primera pantalla de la portada se llega al video, sin quitarle el puesto al botón rojo', () => {
    const p = sinComentarios(SITIO.leer(SITIO.PORTADA));
    const atajo = p.indexOf('data-mirar="#video"'), rojo = p.indexOf('<a class="btn btn-rojo" href="play/#registro">'), seccion = p.indexOf('id="video"');
    assert.ok(rojo > 0 && atajo > rojo && seccion > atajo, 'el orden es: el botón rojo, el atajo y el video');
    const texto = SITIO.texto(/<a class="mirar" href="#video" data-mirar="#video">[\s\S]*?<\/a>/.exec(p)[0]);
    assert.ok(texto.includes(Math.round(G['para-que-sirve'].dura) + ' segundos'), texto);
    /* Y del uno se llega al otro. */
    const otro = /<a class="mirar" href="como-funciona\.html#video">([^<]+)<\/a>/.exec(p);
    assert.ok(otro && otro[1].includes(Math.round(G['como-funciona'].dura) + ' segundos'), 'la portada no lleva al video de «Cómo funciona»');
    const tercero = /<a class="mirar" href="cuanto-cuesta\.html#video">([^<]+)<\/a>/.exec(sinComentarios(SITIO.leer(SITIO.COMO_FUNCIONA)));
    /* Sin los segundos: en un celular no caben en un renglón, y la foto del video ya los dice. */
    assert.ok(tercero && tercero[1] === DONDE['credito-desvare'].manda, '«Cómo funciona» no lleva al video del crédito desvare');
  });

  test('sin señal la página abre completa: app/videos.js va en la precarga; los videos, no', () => {
    const i = SW.indexOf('const ARCHIVOS = ['), lista = SW.slice(i, SW.indexOf('].map(f => BASE + f)', i)).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.match(lista, /'app\/videos\.js(?:\?v=\d+)?'/);
    assert.ok(!/'[^']*\.mp4'/.test(lista), 'sw.js precarga un video: son megas en cada teléfono');
  });
});

/* ==========================================================================
 * 6. app/videos.js
 * ======================================================================== */
describe('6 · app/videos.js los pone a andar', () => {
  /* Un documento de mentira con lo justo: etiquetas, clases, atributos y quién está al lado de quién. */
  function documento(o) {
    o = o || {};
    class E {
      constructor(tag) { this.tag = tag; this.at = {}; this.hijos = []; this.parentNode = null; this.oyentes = {}; this.className = ''; this.hidden = false; this.textContent = ''; }
      setAttribute(n, v) { this.at[n] = String(v); } removeAttribute(n) { delete this.at[n]; } getAttribute(n) { return n in this.at ? this.at[n] : null; }
      addEventListener(t, f) { (this.oyentes[t] = this.oyentes[t] || []).push(f); }
      disparar(t, ev) { (this.oyentes[t] || []).forEach(f => f(Object.assign({ type: t }, ev))); }
      appendChild(h) { return this.insertBefore(h, null); }
      insertBefore(h, antes) { h.parentNode = this; const i = antes ? this.hijos.indexOf(antes) : -1; if (antes && i >= 0) this.hijos.splice(i, 0, h); else this.hijos.push(h); return h; }
      removeChild(h) { this.hijos.splice(this.hijos.indexOf(h), 1); h.parentNode = null; return h; }
      get nextSibling() { const p = this.parentNode; return p ? p.hijos[p.hijos.indexOf(this) + 1] || null : null; }
      focus() { doc.activeElement = this; } scrollIntoView() { doc.a_la_vista = this; }
      cumple(s) {
        const m = /^(\w+)?(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)\])?$/.exec(s);
        return (!m[1] || this.tag === m[1]) && (!m[2] || this.at.id === m[2]) && (!m[3] || this.className.split(' ').includes(m[3])) && (!m[4] || m[4] in this.at);
      }
      querySelectorAll(s) {
        const pasos = s.split(' '), r = [];
        const ver = (e, k) => e.hijos.forEach(h => { const pasa = h.cumple(pasos[k]); if (pasa && k === pasos.length - 1) r.push(h); ver(h, pasa && k < pasos.length - 1 ? k + 1 : k); });
        ver(this, 0); return r;
      }
      querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    }
    const doc = new E('#documento');
    doc.videos = [];
    doc.createElement = tag => {
      const e = new E(tag);
      if (tag === 'video') {
        e.paused = true; e.intentos = 0;
        if (!o.sinVideo) e.canPlayType = () => (o.sinMp4 ? '' : 'maybe');
        e.play = () => { e.intentos++; if (o.noDeja) return Promise.reject(new Error('NotAllowedError')); e.paused = false; e.disparar('play'); return Promise.resolve(); };
        doc.videos.push(e);
      }
      return e;
    };
    const seccion = doc.appendChild(new E('section')); seccion.setAttribute('id', 'video');
    const caja = seccion.appendChild(new E('div')); caja.className = 'cine-caja';
    const enlace = caja.appendChild(new E('a')); enlace.className = 'cine';
    Object.entries({ 'data-video': '', href: 'medios/x-celular.mp4', 'data-celular': 'medios/x-celular.mp4', 'data-computador': 'medios/x-computador.mp4', 'data-titulo': 'El título', 'data-pide': 'play/#registro' })
      .forEach(([n, v]) => enlace.setAttribute(n, v));
    const mandar = caja.appendChild(new E('a')); mandar.className = 'mandar';
    const atajo = doc.insertBefore(new E('a'), seccion); atajo.setAttribute('data-mirar', '#video');
    const ventana = { matchMedia: q => { assert.equal(q, V.ANGOSTA); if (o.sinPreguntar) throw new Error('no'); return { matches: !!o.angosta }; } };
    const cuantos = V.arrancar(doc, ventana);
    const tocar = (e, ev) => { let frenado = false; e.disparar('click', Object.assign({ button: 0, defaultPrevented: false, preventDefault() { frenado = true; } }, ev)); return frenado; };
    return { doc, enlace, caja, atajo, seccion, mandar, tocar, cuantos, video: () => caja.querySelector('video') };
  }

  test('nada se pide hasta que alguien toca; al tocar, el video queda donde estaba la foto, con sonido y andando', () => {
    const d = documento({ angosta: true });
    assert.equal(d.cuantos, 1);
    assert.equal(d.video(), null);
    assert.ok(d.doc.videos.every(v => !v.src), 'pidió un video sin que nadie lo tocara');
    assert.equal(d.tocar(d.enlace), true, 'el toque también abrió el archivo');
    const v = d.video();
    assert.equal(v.src, 'medios/x-celular.mp4');
    assert.equal(v.intentos, 1);
    assert.ok('controls' in v.at && 'playsinline' in v.at, 'sin sus botones, o abriéndose a pantalla completa en el iPhone');
    assert.ok(!('muted' in v.at) && !v.muted, 'sale mudo');
    assert.equal(v.at['aria-label'], 'El título');
    assert.equal(d.enlace.hidden, true);
    assert.equal(d.caja.hijos.indexOf(v.parentNode), 0, 'el video no quedó en el puesto de la foto');
    assert.equal(d.doc.activeElement, v, 'quien usa el teclado se quedó en un enlace que ya no está');
  });

  test('en el computador va el acostado; y si el navegador no contesta por la pantalla, el parado', () => {
    const pc = documento({}); pc.tocar(pc.enlace);
    assert.equal(pc.video().src, 'medios/x-computador.mp4');
    const raro = documento({ sinPreguntar: true }); raro.tocar(raro.enlace);
    assert.equal(raro.video().src, 'medios/x-celular.mp4');
  });

  test('abrirlo en otra pestaña sigue siendo cosa de la persona', () => {
    for (const ev of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
      const d = documento({});
      assert.equal(d.tocar(d.enlace, ev), false, JSON.stringify(ev));
      assert.equal(d.video(), null, JSON.stringify(ev));
    }
  });

  test('un navegador que no pasa MP4 se queda con el enlace', () => {
    for (const o of [{ sinMp4: true }, { sinVideo: true }]) {
      const d = documento(o);
      assert.equal(d.cuantos, 0);
      assert.equal(d.tocar(d.enlace), false);
      assert.equal(d.enlace.hidden, false);
    }
    assert.equal(V.arrancar(null, {}), 0);
  });

  test('si el teléfono no lo deja arrancar, no revienta: quedan sus botones', async () => {
    const d = documento({ noDeja: true });
    d.tocar(d.enlace);
    await new Promise(r => setTimeout(r, 5));      // un rechazo sin atrapar tumbaría esta prueba
    assert.ok('controls' in d.video().at);
  });

  test('si no carga, vuelve la foto y lo dice; y se puede tocar otra vez', () => {
    const d = documento({});
    d.tocar(d.enlace);
    d.video().disparar('error');
    assert.equal(d.video(), null);
    assert.equal(d.enlace.hidden, false);
    const aviso = d.enlace.nextSibling;
    assert.equal(aviso.textContent, V.NO_CARGO);
    assert.equal(aviso.at.role, 'status');
    d.tocar(d.enlace);
    assert.ok(d.video(), 'el segundo toque no hizo nada');
    assert.ok(!d.caja.hijos.some(h => h.className === 'cine-aviso'), 'el aviso se quedó ahí con el video andando');
    assert.equal(d.enlace.nextSibling, d.mandar);
  });

  test('al terminar sale un botón de verdad para pedir; si lo repiten, se quita', () => {
    const d = documento({});
    d.tocar(d.enlace);
    const v = d.video(), caja = v.parentNode;
    assert.equal(caja.querySelector('.cine-pide'), null, 'el botón tapa el video antes de que termine');
    v.disparar('ended');
    const b = caja.querySelector('.cine-pide');
    assert.equal(b.at.href, 'play/#registro');
    assert.equal(b.textContent, V.PIDE);
    assert.equal(b.at['aria-label'], 'Pide lo que necesitas en ' + V.PIDE);
    assert.ok(caja.className.split(' ').includes('acabo'));
    assert.equal(d.doc.activeElement, b, 'el teclado se quedó en un video que ya no tiene botones');
    v.disparar('play');
    assert.ok(!caja.className.split(' ').includes('acabo'));
    v.disparar('ended');
    assert.equal(caja.querySelectorAll('.cine-pide').length, 1, 'el botón salió dos veces');
    assert.equal(caja.querySelectorAll('.cine-otra').length, 1);
    /* La hoja es la que los muestra y los esconde: con esas clases, y no con otras. */
    const hoja = SITIO.leer(SITIO.PORTADA);
    assert.match(hoja, /\.cine-pide,\.cine-otra\{display:none\}/);
    assert.match(hoja, /\.cine\.acabo \.cine-pide\{display:inline-flex;/);
    assert.match(hoja, /\.cine\.acabo \.cine-otra\{display:inline-flex;/);
  });

  test('al terminar, los botones del navegador no tapan «No somos un banco»; «Verlo otra vez» los devuelve', () => {
    const d = documento({});
    d.tocar(d.enlace);
    const v = d.video(), caja = v.parentNode;
    v.paused = true;
    v.disparar('ended');
    assert.ok(!('controls' in v.at), 'la barra del navegador se pinta encima de la letra chiquita');
    const otra = caja.querySelector('.cine-otra');
    assert.equal(otra.textContent, V.OTRA_VEZ);
    assert.equal(otra.at.type, 'button');
    d.tocar(otra);
    assert.equal(v.intentos, 2);
    assert.ok('controls' in v.at, 'lo repitió y se quedó sin cómo pararlo');
    assert.equal(d.doc.activeElement, v);
    /* Sin adónde ir, no hay botón que ponerle: quedan los del navegador. */
    const s = documento({}); delete s.enlace.at['data-pide'];
    s.tocar(s.enlace); s.video().disparar('ended');
    assert.ok('controls' in s.video().at);
    assert.equal(s.caja.querySelector('.cine-pide'), null);
  });

  test('en pantalla completa, al terminar se sale: si no, queda un cuadro quieto, sin cómo pedir ni cómo volver', () => {
    const d = documento({});
    d.tocar(d.enlace);
    const v = d.video();
    let salidas = 0, delIphone = 0;
    d.doc.exitFullscreen = () => { salidas++; d.doc.fullscreenElement = null; return Promise.reject(new Error('ya había salido')); };
    d.doc.fullscreenElement = v;
    v.disparar('ended');
    assert.equal(salidas, 1, 'se quedó en pantalla completa, y ahí no se ven los botones de la página');
    v.disparar('ended');
    assert.equal(salidas, 1, 'quiso salir de donde no estaba');
    /* El iPhone tiene su propia pantalla completa, y su propia manera de salir. */
    v.webkitExitFullscreen = () => { delIphone++; v.webkitDisplayingFullscreen = false; };
    v.webkitDisplayingFullscreen = true;
    v.disparar('ended');
    v.disparar('ended');
    assert.equal(delIphone, 1);
    assert.equal(salidas, 1);
  });

  test('«Mira para qué sirve», arriba, baja hasta el video y lo pone a andar; la segunda vez no pone otro', () => {
    const d = documento({ angosta: true });
    assert.equal(d.tocar(d.atajo), true);
    const v = d.video();
    assert.equal(v.intentos, 1);
    assert.equal(d.doc.a_la_vista, v.parentNode);
    v.paused = true;
    assert.equal(d.tocar(d.atajo), true);
    assert.equal(d.caja.querySelectorAll('video').length, 1);
    assert.equal(v.intentos, 2, 'estaba en pausa y no siguió');
    d.tocar(d.atajo);
    assert.equal(v.intentos, 2, 'ya andaba y lo volvió a arrancar');
  });

  test('sin el video en la página, ese enlace baja como cualquier otro', () => {
    const d = documento({});
    d.caja.removeChild(d.enlace);
    assert.equal(d.tocar(d.atajo), false);
  });

  test('no guarda nada, no le pregunta nada a nadie, y firma al llegar', () => {
    const js = leer('app/videos.js').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
    assert.ok(!/localStorage|sessionStorage|indexedDB|cookie|fetch\(|XMLHttpRequest|sendBeacon|https?:/.test(js));
    assert.ok(!/innerHTML|document\.write|\beval\b/.test(js));
    assert.match(js, /window\.TG_LLEGARON = window\.TG_LLEGARON \|\| \{\}\)\[s\.src\] = 1/);
  });
});
