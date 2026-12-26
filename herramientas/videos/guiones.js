/* ============================================================================
 * LO QUE DICEN LOS VIDEOS — 25 de diciembre de 2026
 *
 * Joan: «quiero que tu garantía tenga videos explicativos de cómo funciona y
 * para qué sirve […] y explicar que es inclusión financiera fácil y rápido
 * cuando lo necesites». Y ese mismo día, un tercero «donde se explica que son
 * créditos desvare y que se pagan en los días de quincena o en las fechas cuando
 * se paga mensual».
 *
 * Aquí vive TODO lo que se lee en los videos, y nada más. Lo leen tres:
 *   · pelicula.js, que lo pinta (en el navegador), con el archivo de cada video;
 *   · armar.js, que le pone las cifras del motor y arma los archivos;
 *   · pruebas/los-videos-dicen-lo-que-la-pagina.test.js, que falla si un video
 *     promete algo que la página no dice, o si una cifra del motor cambió.
 *
 * TRES REGLAS PARA CAMBIAR UNA FRASE
 *   1. Un video no se corrige solo: cambiar una palabra aquí obliga a volver a
 *      armar ese video (node herramientas/videos/armar.js faltan; unos minutos).
 *   2. Solo se dice lo que la página ya dice: la prueba busca cada frase en
 *      ella. Tampoco va un precio de ejemplo: la página dejó de publicarlo.
 *   3. La garantía es CUPO, no plata: nada de ahorro, monedas ni «tu dinero».
 *
 * LOS TIEMPOS van en segundos. La música marca un golpe cada 0,6: las escenas
 * empiezan sobre un golpe, y por eso los cortes caen a compás. Lo que está entre
 * <i> sale en oro; <em> es la palabra grande; <b> es el botón del final.
 * ==========================================================================*/
(function (raiz, hacer) {
  if (typeof module === 'object' && module.exports) module.exports = hacer();
  else raiz.hacerGuiones = hacer();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GOLPE = 0.6;
  function pesos(n) { return '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  /** C son las cifras del motor: { cupo_datos, centavos }. */
  return function guiones(C) {
    return {
      'para-que-sirve': {
        titulo: '¿Para qué sirve?',
        dura: 46.8,
        escenas: [
          ['nevera', 0, 6], ['sirve', 6, 10.8], ['inclusion', 10.8, 21.6], ['facil', 21.6, 27],
          ['rapido', 27, 33], ['cuando', 33, 39.6], ['cierre', 39.6, 46.8]
        ],
        letras: [
          /* La primera empieza antes de cero: el primer cuadro ya se lee. Es la
             miniatura que muestra WhatsApp. */
          [-0.8, 2.1, 'Se dañó la nevera.'],
          [2.1, 4.5, 'Y te pagan <i>en ocho días</i>.'],
          [4.5, 6, '¿Y mientras tanto?'],
          [6, 8.1, 'Para eso sirve <i>Tu Garantía</i>.'],
          [8.1, 10.8, 'Crédito rápido, <i>sin tanto papeleo</i>.'],
          [10.8, 12.9, 'Eso es <i>inclusión financiera</i>:'],
          [12.9, 16.2, 'crédito también para <i>la gente que trabaja</i>.'],
          [16.2, 17.4, 'Sin fiador.'],
          [17.4, 18.6, 'Sin codeudor.'],
          [18.6, 21.6, 'Y sin <i>empeñar nada</i>.'],
          [21.6, 27, '<em>Fácil.</em> Tus datos y tu cédula, desde el celular.'],
          [27, 33, '<em>Rápido.</em> Si pides antes de las 6&nbsp;p.&nbsp;m., te respondemos el mismo día.'],
          [33, 36.6, '<em>Cuando lo necesites.</em> Tú dices cuánto y para cuándo.'],
          [36.6, 39.6, 'El costo lo ves <i>en&nbsp;pesos</i>, antes de aceptar.'],
          [39.6, 43.2, 'Tu historial <i>es tu garantía</i>.'],
          [43.2, 46.8, 'Pide lo que necesitas en <b>tugarantia.net</b>']
        ],
        chicas: [
          [27.6, 33, 'Cada solicitud la revisa una persona.'],
          [39.9, 46.8, 'No somos un banco. Cada solicitud la revisa una persona: podemos no aprobarla.']
        ]
      },
      'como-funciona': {
        titulo: 'Cómo funciona',
        dura: 51,
        escenas: [
          ['tres', 0, 4.8], ['datos', 4.8, 14.4], ['pides', 14.4, 25.2], ['creces', 25.2, 37.2],
          ['atraso', 37.2, 43.8], ['cierre', 43.8, 51]
        ],
        /* De cuándo a cuándo va cada paso, para la guía 1 · 2 · 3. */
        pasos: [[4.8, 14.4, '1'], [14.4, 25.2, '2'], [25.2, 37.2, '3']],
        letras: [
          [-0.8, 2.7, '¿Cómo funciona <i>Tu Garantía</i>?'],
          [2.7, 4.8, 'Son <i>tres pasos</i>.'],
          [4.8, 8.1, 'Nos das <i>tus datos</i>, desde el celular.'],
          [8.1, 11.7, 'Completos, empiezas con <i>' + pesos(C.cupo_datos) + ' de cupo</i>…'],
          [11.7, 14.4, '…sin haber pagado un peso todavía.'],
          [14.4, 17.7, '<i>Pides</i> lo que necesitas, y dices para cuándo.'],
          [17.7, 22.2, 'Te mandamos una propuesta: el costo <i>en&nbsp;pesos</i> y el día de pago.'],
          [22.2, 25.2, 'La aceptas <i>solo si te sirve</i>.'],
          [25.2, 27.6, '<i>Pagas</i>, y creces.'],
          [27.6, 32.4, 'De cada peso de costo que pagas, <i>' + C.centavos + ' centavos</i> se te vuelven garantía.'],
          [32.4, 37.2, 'Y tu garantía <i>es tu cupo</i>: lo que puedes pedir.'],
          [37.2, 40.5, '¿Y si te atrasas? Cada día suma <i>un recargo</i>…'],
          [40.5, 43.8, '…pero <i>no pierdes</i> la garantía que llevas.'],
          [43.8, 47.1, 'Tu historial <i>es tu garantía</i>.'],
          [47.1, 51, 'Abre tu cuenta en <b>tugarantia.net</b>']
        ],
        chicas: [
          [8.4, 14.4, 'El cupo no es dinero: es hasta cuánto puedes pedir.'],
          [17.7, 25.2, 'Cada solicitud la revisa una persona. Podemos no aprobarla.'],
          [44.1, 51, 'No somos un banco. No captamos dinero del público.']
        ]
      },
      /* «Desvararse», en Colombia, es arreglar lo justo para seguir andando: por eso empieza con una
         moto varada. No habla de una «modalidad» ni de precio: el plazo y el costo los pone Joan en
         la propuesta de cada uno. Dice cuándo se paga (el día que a uno le pagan) y para qué NO es. */
      'credito-desvare': {
        titulo: '¿Qué es un crédito desvare?',
        dura: 49.2,
        escenas: [
          ['moto', 0, 12.6], ['quincena', 12.6, 24], ['fecha', 24, 32.4], ['puente', 32.4, 37.8],
          ['avisa', 37.8, 42], ['cierre', 42, 49.2]
        ],
        letras: [
          [-0.8, 2.1, 'Se te varó la moto.'],
          [2.1, 4.2, 'Y sin moto <i>no hay trabajo</i>.'],
          [4.2, 6.6, '¿Y el pago? <i>Todavía no llega</i>.'],
          [6.6, 9, 'Para eso es un <i>crédito desvare</i>:'],
          [9, 12.6, 'un crédito corto, para <i>salir de un apuro</i>.'],
          [12.6, 14.4, '¿Y cuándo se paga?'],
          [14.4, 16.8, '<i>El día que te pagan</i>.'],
          [16.8, 20.4, '¿Te pagan por quincena? <i>En tu quincena</i>.'],
          [20.4, 24, '¿Te pagan cada mes? <i>En esa fecha</i>.'],
          [24, 28.2, 'Nos dices <i>qué día te pagan</i>, y te proponemos la fecha.'],
          [28.2, 32.4, 'La fecha y el costo <i>en&nbsp;pesos</i> los ves antes de aceptar.'],
          [32.4, 36, 'Es para resolver algo puntual, <i>entre un pago y otro</i>…'],
          [36, 37.8, '…<i>no para vivir de él</i>.'],
          [37.8, 42, '¿Ves que no llegas? <i>Escríbenos antes</i>, y buscamos una salida.'],
          [42, 45.6, 'Tu historial <i>es tu garantía</i>.'],
          [45.6, 49.2, 'Pide lo que necesitas en <b>tugarantia.net</b>']
        ],
        chicas: [
          [24.6, 32.4, 'Cada solicitud la revisa una persona. Podemos no aprobarla.'],
          [42.3, 49.2, 'No somos un banco. Cada solicitud la revisa una persona: podemos no aprobarla.']
        ]
      }
    };
  };
});
