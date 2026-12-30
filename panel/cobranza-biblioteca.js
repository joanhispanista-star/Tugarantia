/* ============================================================================
 * LA BIBLIOTECA DE MENSAJES DE COBRO — 30 de diciembre de 2026
 *
 * Joan pidió una biblioteca amplia, por etapas, para que nadie repita siempre las
 * mismas palabras, y que cada mensaje diga qué busca. Hasta hoy había un solo texto
 * por situación (PLANTILLAS_DEF en crm.html), y ese sigue ahí, igual: esto se suma.
 *
 * QUÉ HAY AQUÍ. Solo textos y rellenar llaves. Cuál le toca a quién lo decide
 * cobranza-cerebro.js; la pantalla es cobranza-asistente.js. Ni una cuenta de plata:
 * las cifras llegan hechas (crm.html se las pide al puente).
 *
 * LAS REGLAS DE ESTOS TEXTOS, y el porqué de cada una:
 *
 *  1. Nada que el crédito no diga. Lo único que se afirma está en legal/terminos.html:
 *     el recargo por día, la prórroga, el abono, que el recargo se conversa y que
 *     atrasarse no borra la garantía. Un texto que solo es cierto a veces lleva su
 *     condición (`si`), y si no se cumple no se ofrece.
 *  2. No se pregunta por qué no ha pagado. Se pregunta qué puede hacer: es lo que
 *     permite el artículo 7 de la Ley 2300 de 2023, y además contesta más gente.
 *  3. Nunca se le dice que vimos que leyó. Sería cierto y se siente como vigilancia.
 *  4. Una llave sin dato no sale vacía: ese mensaje no se ofrece (ver faltantes).
 *  5. Un paso y una sola pregunta por mensaje. Son créditos pequeños.
 *
 * EL NOMBRE DE CADA MENSAJE NO SE CAMBIA NI SE REUTILIZA («wa.d1.corto.a»): con él se
 * mide cuál trae más pagos. Uno nuevo va al FINAL de su lista. Si uno se retira, se
 * deja su sitio con null.
 *
 * Vigila: pruebas/cobranza-biblioteca.test.js
 * ========================================================================== */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.CobranzaBiblioteca = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------- las etapas
     `desde` y `hasta` son días contados desde la fecha de pago: negativos antes,
     cero ese día. `hasta: null` es «en adelante». */
  var ETAPAS = [
    { id: 'antes', et: 'Antes de la fecha', corto: 'D-2 y D-1', desde: -3650, hasta: -1,
      meta: 'Que llegue a su fecha sin afán, y que quien no pueda lo diga antes.',
      como: 'Un solo mensaje: el valor, la fecha y por dónde se paga. A quien siempre cumple, se le reconoce.',
      evita: 'Hablar de mora o de recargo como si ya hubiera pasado.' },
    { id: 'hoy', et: 'El día de la fecha', corto: 'D0', desde: 0, hasta: 0,
      meta: 'Que pague hoy, que es cuando menos paga.',
      como: 'El valor y el enlace de primero. Si no puede con todo, la prórroga o el abono se ofrecen hoy, no mañana.',
      evita: 'Escribirle varias veces el mismo día.' },
    { id: 'd1', et: 'Primer día', corto: 'D+1', desde: 1, hasta: 1,
      meta: 'Resolver el olvido.',
      como: 'Se da por hecho que se le pasó. Trato normal, valor de hoy y enlace.',
      evita: 'Sonar a cobranza: apenas es el primer día.' },
    { id: 'd2', et: 'Segundo y tercer día', corto: 'D+2 y D+3', desde: 2, hasta: 3,
      meta: 'Conseguir una fecha con hora.',
      como: 'Deja de servir «¿cuándo pagas?». Se dan dos opciones y se anota la que escoja.',
      evita: 'Aceptar un «ahí te aviso»: sin día y hora no hay compromiso.' },
    { id: 'd4', et: 'Cuarto y quinto día', corto: 'D+4 y D+5', desde: 4, hasta: 5,
      meta: 'Amarrar el compromiso: cuánto, qué día y a qué hora.',
      como: 'Los tres datos, y se repiten antes de colgar. Si la fecha anterior se cayó, el monto baja.',
      evita: 'Pedir otra vez lo mismo que ya no cumplió.' },
    { id: 'd6', et: 'Del sexto al décimo día', corto: 'D+6 a D+10', desde: 6, hasta: 10,
      meta: 'Que escoja una salida: todo, una parte o una fecha nueva.',
      como: 'Aquí ya no sirve el mismo mensaje para todos: manda lo que esa persona ha hecho.',
      evita: 'Subir el tono. Lo que cambia es la opción, no la voz.' },
    { id: 'd11', et: 'Del día 11 al 15', corto: 'D+11 a D+15', desde: 11, hasta: 15,
      meta: 'Cerrar un acuerdo que pueda cumplir.',
      como: 'Se conversa el recargo, se acepta por partes y lo acordado queda por escrito.',
      evita: 'Prometer un descuento fijo: se acuerda caso por caso.' },
    { id: 'd16', et: 'Del día 16 en adelante', corto: 'D+16 y más', desde: 16, hasta: null,
      meta: 'Que haga un primer pago, del tamaño que sea.',
      como: 'Una persona, no una tanda. Un abono pequeño y repetido vale más que otra fecha grande.',
      evita: 'Insistir por varios canales la misma semana.' }
  ];

  function etapaDe(dias) {
    var d = Math.round(Number(dias));
    if (!isFinite(d)) return null;
    for (var i = 0; i < ETAPAS.length; i++) {
      if (d >= ETAPAS[i].desde && (ETAPAS[i].hasta === null || d <= ETAPAS[i].hasta)) return ETAPAS[i];
    }
    return null;
  }

  /* -------------------------------------------------- qué busca cada mensaje */
  var PRINCIPIOS = {
    A: { et: 'Lo que se ahorra', que: 'Compara lo que paga hoy con lo que pagaría después, en pesos y sin adornos.' },
    B: { et: 'Compromiso', que: 'Pide un día y una hora. Lo que uno mismo dice se cumple más que lo que le piden.' },
    C: { et: 'Un paso ahora', que: 'Convierte el «después» en algo pequeño que se puede hacer ya.' },
    D: { et: 'Hoy', que: 'Dice por qué conviene hoy, con la cifra real. Sin plazos inventados.' },
    E: { et: 'Salir de eso', que: 'Muestra lo cerca que está de terminar y no volver a pensar en el tema.' },
    F: { et: 'Ayuda primero', que: 'Ofrece una salida antes de pedir. A quien le ayudan, contesta.' },
    G: { et: 'Su caso', que: 'Usa sus datos: su fecha, su valor, su recargo. No parece un mensaje para todos.' },
    H: { et: 'Que sea fácil', que: 'Quita pasos: el enlace, el valor y qué pasa después de pagar.' },
    I: { et: 'Reconocer', que: 'Agradece lo que ya hizo bien y dice lo que ganó con eso.' },
    J: { et: 'Es normal arreglarlo', que: 'Le quita peso a hablar del tema, sin decir lo que hicieron otros.' }
  };

  var OBJETIVOS = {
    recordar:    { et: 'Que no se le pase' },
    pago:        { et: 'Que pague hoy' },
    compromiso:  { et: 'Que dé día y hora' },
    respuesta:   { et: 'Que conteste' },
    alternativa: { et: 'Que escoja una salida' },
    ayuda:       { et: 'Que sepa cómo pagar' },
    agradecer:   { et: 'Agradecer y cerrar' }
  };

  /* ---------------------------------------- en qué va la conversación con él */
  var SITUACIONES = {
    inicio:      { et: 'Primer mensaje' },
    sigue:       { et: 'Seguimiento' },
    persuade:    { et: 'Para animarlo' },
    corto:       { et: 'Corto y directo' },
    no_contesta: { et: 'No contesta' },
    leyo:        { et: 'Leyó y no respondió' },
    rompio:      { et: 'Se comprometió y no cumplió' },
    sin_plata:   { et: 'Dice que no tiene', no: 'total' },
    quiere:      { et: 'Quiere pagar' },
    gracias:     { et: 'Ya pagó' },
    /* Estas cuatro no estaban en la lista de Joan, y pasan en cada tanda: a quien contesta
       «ya pagué», o ya dio una fecha, no se le puede mandar otro cobro. Sirven en
       cualquier etapa. */
    quedo:       { et: 'Quedó en pagar', extra: true },
    ya_pago:     { et: 'Dice que ya pagó', extra: true },
    canal:       { et: 'Prefiere otro canal u hora', extra: true },
    reclamo:     { et: 'Reclama o no lo reconoce', extra: true }
  };

  var CANALES = {
    whatsapp: { et: 'WhatsApp', corto: 'WhatsApp', ic: '💬' },
    sms:      { et: 'SMS', corto: 'SMS', ic: '✉️' },
    llamada:  { et: 'Llamada', corto: 'Llamada', ic: '📞' },
    voz:      { et: 'Mensaje de voz', corto: 'Voz', ic: '🎙️' },
    app:      { et: 'Aviso en la app', corto: 'App', ic: '🔔' }
  };

  /* ---------------------------------------------------------------- las llaves
     Los nombres son los que Joan escribió en su encargo. Los de siempre
     ({nombre}, {saldo}…) entran por ALIAS, para que un texto viejo pegado aquí
     no quede con la llave a la vista. */
  var LLAVES = {
    nombre_cliente:   'Su primer nombre',
    valor_total:      'Lo que paga hoy, con recargo',
    monto_pendiente:  'Lo mismo, sin el recargo',
    saldo_pendiente:  'Lo que le queda después de un abono',
    valor_recargo:    'El recargo que lleva',
    recargo_diario:   'Lo que sube por cada día',
    valor_manana:     'Lo que pagaría mañana',
    dias_mora:        'Días desde su fecha',
    fecha_vencimiento: 'Su fecha de pago',
    fecha_siguiente:  'La fecha del próximo pago',
    valor_prorroga:   'Lo que cuesta la prórroga',
    garantia_suma:    'Lo que ese pago le suma a su garantía',
    garantia_total:   'Su garantía de hoy',
    beneficio_al_dia: 'Lo que le abre su nivel por estar al día',
    pagos_a_tiempo:   'Cuántos pagos ha hecho en su fecha',
    monto_pagado:     'Lo que acaba de pagar',
    monto_compromiso: 'Lo que se comprometió a pagar',
    fecha_compromiso: 'El día que dijo',
    hora_compromiso:  'La hora que dijo',
    veces_corrida:    'Cuántas fechas se han corrido',
    codigo_credito:   'El número de su crédito',
    enlace_pago:      'Por dónde paga',
    telefono:         'El WhatsApp de Tu Garantía',
    nombre_asesor:    'Quién le escribe'
  };
  var ALIAS = { nombre: 'nombre_cliente', saldo: 'valor_total', fecha_pago: 'fecha_vencimiento', prorroga: 'valor_prorroga',
    asesor: 'nombre_asesor', enlace: 'enlace_pago', credito: 'codigo_credito' };

  function llavesDe(texto) {
    var r = [];
    String(texto || '').replace(/\{(\w+)\}/g, function (_, k) {
      var n = ALIAS[k] || k;
      if (r.indexOf(n) < 0) r.push(n);
      return _;
    });
    return r;
  }
  function hayDato(v) { return v !== undefined && v !== null && String(v).trim() !== ''; }
  /** Las llaves de ese texto que hoy no tienen con qué llenarse. */
  function faltantes(texto, datos) {
    var d = datos || {};
    return llavesDe(texto).filter(function (k) { return !hayDato(d[k]); });
  }
  /** El texto lleno. La llave sin dato se deja a la vista A PROPÓSITO: quien lo mande
      tiene que verla, y la pantalla no deja enviar mientras haya una. */
  function rellenar(texto, datos) {
    var d = datos || {};
    return String(texto || '').replace(/\{(\w+)\}/g, function (todo, k) {
      var n = ALIAS[k] || k;
      return hayDato(d[n]) ? String(d[n]) : todo;
    }).replace(/([^.])\.\.(?!\.)/g, '$1.');   // «a las 3:00 p. m.» ya trae su punto
  }

  /* ================================================================ WHATSAPP
     Cada uno: [principio, objetivo, texto, condición]. Las condiciones:
       cierra    ese pago termina el crédito (no es una cuota ni una parte)
       cerro     ya pagó y el crédito quedó cerrado
       abono     pagó una parte y todavía debe
       cumplio   pagó lo que había prometido, ese día
       menos90   lleva menos de 90 días (después, la garantía se congela)
       pactado   tiene un compromiso con fecha, todavía por cumplir */
  var WA = {
    antes: {
      inicio: [
        ['H', 'recordar', 'Hola {nombre_cliente} 🙂 Te escribimos de Tu Garantía. Tu pago de {valor_total} es el {fecha_vencimiento}. Cuando quieras lo dejas listo aquí: {enlace_pago}'],
        ['I', 'recordar', 'Hola {nombre_cliente}. Se acerca tu fecha: el {fecha_vencimiento} son {valor_total}. Pagando ese día no hay recargo y tu garantía sube {garantia_suma} 💛']
      ],
      sigue: [
        ['C', 'recordar', '{nombre_cliente}, para que no se te junte con otras cosas: tu pago de {valor_total} es el {fecha_vencimiento}. ¿Lo dejas listo hoy o ese día?'],
        ['B', 'compromiso', 'Hola {nombre_cliente}, de Tu Garantía. ¿Te queda bien el {fecha_vencimiento} para tus {valor_total}? Si no, es mejor hablarlo antes.']
      ],
      persuade: [
        ['A', 'recordar', '{nombre_cliente}, tu pago son {valor_total}. Si lo haces a más tardar el {fecha_vencimiento}, se queda en eso: el recargo solo empieza al día siguiente.'],
        ['I', 'recordar', '{nombre_cliente}, vas bien. Con el pago del {fecha_vencimiento} tu garantía sube {garantia_suma}, y con ella tu cupo. Son {valor_total}.'],
        ['J', 'recordar', '{nombre_cliente}, cumplir en la fecha es lo que hace que la confianza crezca de lado y lado. La tuya es el {fecha_vencimiento}: {valor_total}.']
      ],
      corto: [
        ['H', 'recordar', '{nombre_cliente}, tu pago de {valor_total} es el {fecha_vencimiento}. Aquí lo dejas listo: {enlace_pago}'],
        ['G', 'respuesta', 'Hola {nombre_cliente} 🙂 {valor_total} para el {fecha_vencimiento}. ¿Todo bien con esa fecha?']
      ],
      no_contesta: [
        ['F', 'respuesta', 'Hola {nombre_cliente}, somos Tu Garantía. No hace falta que llames: el {fecha_vencimiento} son {valor_total}. Si necesitas otra fecha, responde «otra fecha» y lo miramos.'],
        ['H', 'respuesta', '{nombre_cliente}, responde con un número y listo:\n1. Pago el {fecha_vencimiento}\n2. Necesito más plazo\nSon {valor_total}.']
      ],
      leyo: [
        ['B', 'respuesta', '{nombre_cliente}, con una palabra nos basta: ¿el {fecha_vencimiento} te queda bien, sí o no?'],
        ['F', 'alternativa', '{nombre_cliente}, si la fecha del {fecha_vencimiento} te quedó apretada, dínoslo ahora y miramos opciones antes de que haya recargo.']
      ],
      rompio: [
        ['B', 'compromiso', 'Hola {nombre_cliente}. Tu pago de {valor_total} es el {fecha_vencimiento}. ¿A qué hora de ese día lo haces? Lo anotamos y quedamos pendientes.'],
        ['C', 'alternativa', '{nombre_cliente}, para que esta fecha no se nos corra: ¿prefieres hacer una parte hoy y el resto el {fecha_vencimiento}?']
      ],
      sin_plata: [
        ['F', 'alternativa', '{nombre_cliente}, gracias por avisar antes de la fecha: así hay más de dónde escoger. ¿Con cuánto podrías contar para el {fecha_vencimiento}?'],
        ['F', 'alternativa', '{nombre_cliente}, hablarlo antes ayuda. El {fecha_vencimiento} puedes pagar solo la prórroga, {valor_prorroga}, y el resto pasa a tu fecha siguiente. ¿Te sirve?'],
        ['C', 'alternativa', '{nombre_cliente}, empecemos por algo hoy, aunque sea poco: lo que abones ahora ya no lo debes el {fecha_vencimiento}. ¿Cuánto puedes?']
      ],
      quiere: [
        ['H', 'ayuda', '¡Qué bueno, {nombre_cliente}! Son {valor_total} y se paga aquí: {enlace_pago}. Apenas lo veamos te confirmamos.'],
        ['B', 'ayuda', 'Listo, {nombre_cliente}. ¿Lo haces hoy o el {fecha_vencimiento}? Son {valor_total}, aquí: {enlace_pago}']
      ],
      gracias: [
        ['I', 'agradecer', '¡Gracias, {nombre_cliente}! Recibimos {monto_pagado} antes de tu fecha. Con clientes así da gusto 💛'],
        ['I', 'agradecer', '{nombre_cliente}, quedó registrado tu pago de {monto_pagado}, antes de la fecha y sin recargo. Tu garantía ya va en {garantia_total}.']
      ]
    },

    hoy: {
      inicio: [
        ['H', 'pago', 'Hola {nombre_cliente} 🙂 Hoy es tu fecha: {valor_total}. Lo pagas aquí: {enlace_pago}. Si ya lo hiciste, no tengas en cuenta este mensaje.'],
        ['E', 'pago', 'Hola {nombre_cliente}, de Tu Garantía. Hoy cierras este crédito con {valor_total}. Te dejamos el enlace para que salgas de eso de una vez: {enlace_pago}', 'cierra'],
        ['H', 'pago', 'Hola {nombre_cliente} 🙂 Hoy es tu fecha: {valor_total}. ¿Te pasamos por aquí los datos para pagar?']
      ],
      sigue: [
        ['B', 'compromiso', '{nombre_cliente}, ¿a qué hora alcanzas a hacer tu pago de hoy? Son {valor_total}. Lo anotamos y quedamos pendientes.'],
        ['C', 'pago', '{nombre_cliente}, todavía estás en tu fecha. Son {valor_total} y se hace en un par de minutos: {enlace_pago}']
      ],
      persuade: [
        ['A', 'pago', '{nombre_cliente}, hoy son {valor_total}; mañana serían {valor_manana}. Hoy es cuando menos pagas: {enlace_pago}'],
        ['I', 'pago', '{nombre_cliente}, con tu pago de hoy no hay recargo y tu garantía sube {garantia_suma}. Son {valor_total}: {enlace_pago}'],
        ['J', 'pago', '{nombre_cliente}, cumplir lo acordado es lo que hace que esto funcione para los dos lados. Hoy son {valor_total}, aquí: {enlace_pago}'],
        ['A', 'pago', '{nombre_cliente}, si pagas hoy son {valor_total}, sin recargo. Mañana serían {valor_manana}. ¿A qué hora lo haces?']
      ],
      corto: [
        ['D', 'pago', '{nombre_cliente}, hoy es tu pago: {valor_total}. ¿Lo haces hoy?'],
        ['H', 'pago', 'Hoy es el día, {nombre_cliente} 🙂 {valor_total} aquí: {enlace_pago}']
      ],
      no_contesta: [
        ['H', 'respuesta', 'Hola {nombre_cliente}, te escribimos de Tu Garantía. Hoy es tu pago de {valor_total}. Responde con un número:\n1. Lo hago hoy\n2. Necesito otra fecha'],
        ['F', 'respuesta', '{nombre_cliente}, hoy es tu fecha y no hemos podido hablar. ¿A qué hora te queda bien que te escribamos? Son {valor_total}.']
      ],
      leyo: [
        ['B', 'respuesta', '{nombre_cliente}, ¿contamos hoy con tu pago de {valor_total}? Con un «sí» o un «no» nos basta.'],
        ['F', 'alternativa', '{nombre_cliente}, si hoy se te complicó, dinos y lo organizamos hoy mismo, que todavía no hay recargo. ¿Qué te sirve?']
      ],
      rompio: [
        ['B', 'pago', '{nombre_cliente}, habíamos quedado para el {fecha_compromiso}, y hoy es tu fecha. Son {valor_total}. ¿Qué alcanzas a hacer hoy, todo o una parte?'],
        ['C', 'compromiso', '{nombre_cliente}, hagamos algo que sí se pueda: ¿cuánto pagas hoy sin quedar corto? Escribe el valor y lo organizamos.']
      ],
      sin_plata: [
        ['F', 'alternativa', 'Gracias por decirlo, {nombre_cliente}. Hoy puedes pagar solo la prórroga, {valor_prorroga}, y el resto pasa a tu fecha siguiente. ¿Lo hacemos así?'],
        ['F', 'alternativa', 'Te entendemos, {nombre_cliente}. Abona hoy lo que tengas: baja lo que debes, y el recargo corre sobre menos. ¿Con cuánto puedes?'],
        ['C', 'compromiso', '{nombre_cliente}, hagámoslo en dos partes: una hoy, la que alcances, y la otra con día y hora. El recargo corre solo sobre lo que falte. ¿Cómo la partimos?']
      ],
      quiere: [
        ['H', 'ayuda', '¡Listo, {nombre_cliente}! Son {valor_total} y se paga aquí: {enlace_pago}. Nos avisas y te confirmamos el recibido.'],
        ['H', 'ayuda', '{nombre_cliente}, es corto:\n1. Abre {enlace_pago}\n2. Paga {valor_total}\n3. Mándanos el comprobante\nTe confirmamos por este chat.']
      ],
      gracias: [
        ['I', 'agradecer', '¡Listo, {nombre_cliente}! Recibimos {monto_pagado}. Pagaste en tu fecha y sin recargo. Gracias por cumplir 💛'],
        ['I', 'agradecer', '{nombre_cliente}, pago recibido: {monto_pagado}, justo en tu fecha. Tu garantía ya va en {garantia_total}.']
      ]
    },

    d1: {
      inicio: [
        ['H', 'pago', 'Hola {nombre_cliente} 🙂 Ayer era tu fecha y no vimos el pago. Si se te pasó, hoy son {valor_total}: {enlace_pago}. Si ya pagaste, mándanos el comprobante y lo revisamos.'],
        ['C', 'pago', '{nombre_cliente}, a cualquiera se le pasa un día. Tu pago va en {valor_total} y lo puedes dejar listo ahora: {enlace_pago}'],
        ['H', 'pago', 'Hola {nombre_cliente} 🙂 Ayer era tu fecha y no vimos el pago. Si ya lo hiciste, mándanos el comprobante. Si no, hoy son {valor_total}: ¿te pasamos los datos para pagar?']
      ],
      sigue: [
        ['B', 'compromiso', '{nombre_cliente}, ¿a qué hora haces hoy el pago de {valor_total}? Lo anotamos y quedas al día.'],
        ['D', 'pago', '{nombre_cliente}, hoy son {valor_total}. Cada día suma {recargo_diario}, por eso te escribimos desde el primero. ¿Lo haces hoy?']
      ],
      persuade: [
        ['A', 'pago', '{nombre_cliente}, en plata: hoy son {valor_total}, mañana serían {valor_manana}. Si puedes hoy, mejor para ti: {enlace_pago}'],
        ['E', 'pago', '{nombre_cliente}, te falta un solo paso para cerrar este crédito: {valor_total}. Lo haces aquí y te olvidas del tema: {enlace_pago}', 'cierra'],
        ['J', 'pago', '{nombre_cliente}, que un pago se corra un día es normal, y resolverlo también. Hoy son {valor_total}: {enlace_pago}'],
        ['A', 'pago', '{nombre_cliente}, hoy son {valor_total} y mañana {valor_manana}. Si lo resuelves hoy, te ahorras esa diferencia. ¿Lo haces en la tarde?']
      ],
      corto: [
        ['D', 'pago', '{nombre_cliente}, quedó pendiente tu pago de ayer: {valor_total}. ¿Lo haces hoy?'],
        ['H', 'pago', '{nombre_cliente}, ¿se te pasó el pago de ayer? Hoy son {valor_total}: {enlace_pago}']
      ],
      no_contesta: [
        ['H', 'respuesta', 'Hola {nombre_cliente}, de Tu Garantía. Ayer era tu fecha de pago. Responde con un número:\n1. Pago hoy\n2. Necesito otra fecha\n3. Ya pagué'],
        ['F', 'respuesta', '{nombre_cliente}, no hemos podido hablar contigo. ¿A qué hora te queda mejor? Tu pago va en {valor_total}.']
      ],
      leyo: [
        ['C', 'respuesta', '{nombre_cliente}, contéstanos con un número y seguimos:\n1. Pago hoy\n2. Pago mañana\n3. Necesito más plazo'],
        ['F', 'alternativa', '{nombre_cliente}, si no alcanzaste a completar, hoy puedes abonar una parte. ¿Con cuánto empiezas?']
      ],
      rompio: [
        ['B', 'pago', '{nombre_cliente}, quedamos en tu pago para el {fecha_compromiso} y no lo vemos. ¿Lo haces hoy? Son {valor_total}. Si cambió algo, dinos y lo ajustamos.'],
        ['B', 'compromiso', '{nombre_cliente}, busquemos una fecha que sí te sirva. ¿Qué día recibes ingresos? Escríbenos el día y la hora, y ponemos el pago ahí.']
      ],
      sin_plata: [
        ['F', 'alternativa', 'Gracias por contarnos, {nombre_cliente}. Con la prórroga de {valor_prorroga} el resto pasa a tu fecha siguiente y el recargo se detiene. ¿Te sirve?'],
        ['F', 'alternativa', '{nombre_cliente}, empieza por lo que puedas: cualquier abono baja lo que debes y lo que suma cada día. ¿Cuánto podrías hoy?']
      ],
      quiere: [
        ['H', 'ayuda', '¡Perfecto, {nombre_cliente}! Hoy son {valor_total}, aquí: {enlace_pago}. Apenas entre te confirmamos.'],
        ['B', 'compromiso', 'Listo, {nombre_cliente}: {valor_total} hoy. ¿Antes de qué hora lo haces? Así estamos pendientes para confirmarte.']
      ],
      gracias: [
        ['I', 'agradecer', '¡Gracias, {nombre_cliente}! Recibimos {monto_pagado}. Lo resolviste rápido 💛'],
        ['I', 'agradecer', '{nombre_cliente}, tu pago de {monto_pagado} quedó registrado. Tu garantía ya va en {garantia_total}. Gracias por responder.']
      ]
    },

    d2: {
      inicio: [
        ['G', 'pago', 'Hola {nombre_cliente}. Tu pago era el {fecha_vencimiento} y hoy va en {valor_total}, con {valor_recargo} de recargo. ¿Lo resolvemos hoy? {enlace_pago}'],
        ['B', 'compromiso', '{nombre_cliente}, somos Tu Garantía. Tu pago lleva {dias_mora} días. ¿Qué día y a qué hora lo dejas listo? Con una fecha clara queda organizado.']
      ],
      sigue: [
        ['B', 'compromiso', '{nombre_cliente}, ¿hoy en la tarde o mañana en la mañana? Escoge y lo anotamos. Hoy son {valor_total}.'],
        ['C', 'pago', '{nombre_cliente}, el recargo ya va en {valor_recargo}. Si lo haces ahora, se queda ahí: {valor_total} aquí {enlace_pago}']
      ],
      persuade: [
        ['A', 'pago', '{nombre_cliente}, cada día suma {recargo_diario}. Eso te lo ahorras desde hoy con {valor_total}: {enlace_pago}'],
        ['E', 'pago', '{nombre_cliente}, un pago de {valor_total} y este crédito queda cerrado. Te confirmamos el recibido en este mismo chat. ¿Lo haces hoy?', 'cierra'],
        ['J', 'compromiso', '{nombre_cliente}, hablar de un pago atrasado no tiene nada de raro. Dinos qué día lo haces y seguimos como siempre. Va en {valor_total}.']
      ],
      corto: [
        ['B', 'compromiso', '{nombre_cliente}, tu pago va en {valor_total}. ¿Hoy o mañana?'],
        ['D', 'compromiso', '{nombre_cliente}, van {dias_mora} días y son {valor_total}. ¿Qué día lo dejas listo?']
      ],
      no_contesta: [
        ['E', 'respuesta', '{nombre_cliente}, queremos ayudarte a salir de este pago. Escríbenos solo una fecha, por ejemplo «viernes», y la dejamos anotada.'],
        ['F', 'respuesta', 'Hola {nombre_cliente}, de Tu Garantía. ¿Este número y esta hora te sirven, o prefieres otros? Tu pago va en {valor_total}.']
      ],
      leyo: [
        ['H', 'alternativa', '{nombre_cliente}, escoge lo que te sirva y respóndenos el número:\n1. Pagar todo hoy\n2. Abonar una parte\n3. Correr la fecha'],
        ['B', 'compromiso', '{nombre_cliente}, ¿te queda bien pagar mañana antes de las 5 de la tarde? Con un «sí» lo anotamos.']
      ],
      rompio: [
        ['B', 'compromiso', '{nombre_cliente}, tu pago quedó para el {fecha_compromiso} a las {hora_compromiso} y no llegó. ¿Qué hora de hoy es segura? Va en {valor_total}.'],
        ['F', 'alternativa', '{nombre_cliente}, si el {fecha_compromiso} no se pudo, busquemos una forma que sí. ¿Te sirve una parte hoy y otra esta semana?']
      ],
      sin_plata: [
        ['F', 'alternativa', 'Te entendemos, {nombre_cliente}. Hay dos caminos: pagar la prórroga de {valor_prorroga} y correr la fecha, o abonar lo que puedas. ¿Cuál prefieres?'],
        ['F', 'alternativa', 'Gracias por decirlo, {nombre_cliente}. ¿Con cuánto puedes empezar esta semana? Un abono baja lo que debes y el recargo de cada día.']
      ],
      quiere: [
        ['H', 'ayuda', '¡Muy bien, {nombre_cliente}! Hoy son {valor_total}. Lo haces aquí: {enlace_pago}. Si algo no te abre, escríbenos y te ayudamos.'],
        ['B', 'compromiso', 'Queda para hoy entonces, {nombre_cliente}: {valor_total}. ¿A qué hora lo haces, para confirmarte apenas llegue?']
      ],
      gracias: [
        ['I', 'agradecer', '¡Gracias, {nombre_cliente}! Llegaron {monto_pagado}. Lo dijiste y lo cumpliste 💛', 'cumplio'],
        ['E', 'agradecer', '{nombre_cliente}, recibido: {monto_pagado}. Este crédito quedó cerrado y tu garantía va en {garantia_total}.', 'cerro'],
        ['I', 'agradecer', '{nombre_cliente}, recibimos tu pago de {monto_pagado}. Gracias por ponerte en esto pronto.']
      ]
    },

    d4: {
      inicio: [
        ['B', 'compromiso', '{nombre_cliente}, tu pago lleva {dias_mora} días y va en {valor_total}. Pongámosle una fecha que puedas cumplir: ¿qué día y a qué hora?'],
        ['G', 'alternativa', 'Hola {nombre_cliente}, de Tu Garantía. Desde el {fecha_vencimiento} el recargo va en {valor_recargo}. Si pagas hoy son {valor_total}. ¿Lo haces o miramos otra opción?']
      ],
      sigue: [
        ['B', 'compromiso', '{nombre_cliente}, para anotarlo bien nos faltan tres datos: cuánto, qué día y a qué hora. ¿Nos los escribes?'],
        ['C', 'alternativa', '{nombre_cliente}, no esperes a tener todo junto. ¿Qué parte puedes adelantar hoy? Con eso ya baja lo que suma cada día.'],
        ['D', 'pago', '{nombre_cliente}, estás a tiempo de que esto quede resuelto esta semana. Si lo haces hoy son {valor_total}. ¿Te queda fácil ahora?']
      ],
      persuade: [
        ['A', 'pago', '{nombre_cliente}, hagamos la cuenta: hoy {valor_total}, mañana {valor_manana}. Cada día que adelantas es plata que te queda a ti.'],
        ['J', 'respuesta', '{nombre_cliente}, que un pago se corra pasa, y se arregla hablando. Dinos qué puedes hacer esta semana y lo dejamos por escrito.']
      ],
      corto: [
        ['B', 'compromiso', '{nombre_cliente}, tu pago va en {valor_total}. ¿Qué día y a qué hora lo haces?'],
        ['F', 'alternativa', '{nombre_cliente}, ¿pagas todo, una parte o corremos la fecha?']
      ],
      no_contesta: [
        ['F', 'respuesta', '{nombre_cliente}, llevamos unos días buscándote para acordar algo que puedas cumplir. ¿Te escribimos en la mañana o en la tarde?'],
        ['H', 'respuesta', '{nombre_cliente}, responde con un número y seguimos:\n1. Pago esta semana\n2. Abono una parte\n3. Quiero correr la fecha\n4. Ya pagué']
      ],
      leyo: [
        ['F', 'alternativa', '{nombre_cliente}, si lo que te frena es el recargo, hablémoslo. Se puede conversar, y lo que acordemos te queda por escrito. ¿Qué día pagarías?'],
        ['E', 'compromiso', '{nombre_cliente}, esto se resuelve en dos mensajes: tú nos dices una fecha y nosotros la anotamos. ¿Cuál te sirve?']
      ],
      rompio: [
        ['B', 'alternativa', '{nombre_cliente}, la fecha del {fecha_compromiso} se pasó. Bajémosle al monto para que sí se pueda: ¿qué parte pagas hoy?'],
        ['H', 'pago', '{nombre_cliente}, en vez de otra fecha, hagámoslo ahora que estamos hablando. Abre {enlace_pago} y nos dices si algo no te sale. Son {valor_total}.']
      ],
      sin_plata: [
        ['F', 'alternativa', '{nombre_cliente}, gracias por decirnos. Que el pago se acomode a lo que puedes: ¿un abono esta semana o la prórroga de {valor_prorroga}?'],
        ['F', 'compromiso', 'Entendido, {nombre_cliente}. ¿Qué día esperas tener algo? Aunque sea una parte: con eso debes menos y el recargo corre sobre menos.']
      ],
      quiere: [
        ['H', 'ayuda', '¡Qué bien, {nombre_cliente}! Aquí: {enlace_pago}. Hoy son {valor_total}. Mándanos el comprobante y te confirmamos.'],
        ['F', 'ayuda', 'Perfecto, {nombre_cliente}. ¿Pagas todo, {valor_total}, o empiezas con un abono? Las dos sirven.']
      ],
      gracias: [
        ['I', 'agradecer', '{nombre_cliente}, recibimos {monto_pagado}. Gracias por sacarlo adelante 💛'],
        ['H', 'agradecer', 'Pago confirmado, {nombre_cliente}: {monto_pagado}. Te quedan {saldo_pendiente} y tu próxima fecha es el {fecha_siguiente}.', 'abono']
      ]
    },

    d6: {
      inicio: [
        ['G', 'alternativa', 'Hola {nombre_cliente}. Tu pago era el {fecha_vencimiento}; hoy va en {valor_total}, y {valor_recargo} de eso es recargo. Queremos que no siga creciendo. ¿Cómo lo resolvemos?'],
        ['F', 'alternativa', '{nombre_cliente}, han pasado {dias_mora} días y tienes tres salidas:\n1. Pagar {valor_total}\n2. Abonar una parte\n3. Acordar una fecha\n¿Cuál te sirve?']
      ],
      sigue: [
        ['B', 'compromiso', '{nombre_cliente}, propón tú el día y la hora, y lo dejamos anotado. ¿Cuál sería?'],
        ['A', 'alternativa', '{nombre_cliente}, desde tu fecha el recargo ya sumó {valor_recargo}. Si empiezas hoy con un abono, lo que viene es menos. ¿De cuánto?'],
        ['J', 'compromiso', '{nombre_cliente}, ponerse al día se puede hacer de a poco, y está bien así. ¿Cuál sería tu primer paso esta semana?']
      ],
      persuade: [
        ['A', 'pago', '{nombre_cliente}, atrasarte no borra tu garantía: sigue ahí. Lo que sí crece es el recargo, {recargo_diario} por día. Hoy lo detienes con {valor_total}.', 'menos90'],
        ['E', 'pago', '{nombre_cliente}, hay pagos que pesan más en la cabeza que en el bolsillo. Este se cierra con {valor_total}. ¿Salimos de él hoy?', 'cierra'],
        ['A', 'alternativa', '{nombre_cliente}, hoy son {valor_total} y mañana {valor_manana}. Si no puedes con todo, una parte hoy ya frena lo que suma cada día. ¿Cuánto?']
      ],
      corto: [
        ['D', 'pago', '{nombre_cliente}, hoy son {valor_total}; mañana, {valor_manana}. ¿Lo haces hoy?'],
        ['F', 'alternativa', '{nombre_cliente}, ¿te sirve más un abono hoy o una fecha nueva?']
      ],
      no_contesta: [
        ['F', 'respuesta', '{nombre_cliente}, de Tu Garantía. A veces no es fácil contestar, y lo entendemos. Escribe «abono», «fecha» o «llámenme» y seguimos por ahí.'],
        ['G', 'respuesta', '{nombre_cliente}, queremos arreglar tu pago del {fecha_vencimiento} directamente contigo. ¿Sigues usando este WhatsApp?']
      ],
      leyo: [
        ['F', 'alternativa', '{nombre_cliente}, no tienes que explicarnos nada. Solo dinos qué puedes hacer:\n1. Pagar todo\n2. Pagar una parte\n3. Otra fecha'],
        ['C', 'compromiso', '{nombre_cliente}, empecemos pequeño: un abono esta semana, del valor que tú digas. ¿Cuál?']
      ],
      rompio: [
        ['B', 'compromiso', '{nombre_cliente}, van {veces_corrida} fechas que se nos corren. Cambiemos la forma: un monto más pequeño, esta semana y con hora. ¿Cuánto y cuándo?'],
        ['F', 'compromiso', '{nombre_cliente}, quizá la fecha no era la que te servía. ¿Qué día recibes ingresos? Ponemos el pago para ese mismo día.']
      ],
      sin_plata: [
        ['F', 'alternativa', 'Gracias por contarnos, {nombre_cliente}. Hagámoslo posible: ¿qué valor puedes pagar esta semana sin quedar corto?'],
        ['F', 'alternativa', '{nombre_cliente}, con la prórroga de {valor_prorroga} el recargo se detiene y el resto pasa a tu fecha siguiente. Si no alcanzas, también recibimos abonos. ¿Qué prefieres?']
      ],
      quiere: [
        ['H', 'ayuda', 'Listo, {nombre_cliente}. Hoy son {valor_total} y se paga aquí: {enlace_pago}. Te confirmamos el recibido por este chat.'],
        ['F', 'ayuda', '¡Bien, {nombre_cliente}! Escoge: todo hoy, {valor_total}, o una parte hoy y el resto con fecha. ¿Cuál hacemos?']
      ],
      gracias: [
        ['I', 'agradecer', '{nombre_cliente}, llegó tu pago: {monto_pagado}. Lo resolviste, y eso se agradece 💛'],
        ['B', 'compromiso', 'Recibido, {nombre_cliente}: {monto_pagado}. Te quedan {saldo_pendiente}. ¿Dejamos de una vez la fecha del resto?', 'abono']
      ]
    },

    d11: {
      inicio: [
        ['F', 'alternativa', 'Hola {nombre_cliente}. Queremos llegar a un acuerdo contigo sobre tu pago, que hoy va en {valor_total}. ¿Qué nos propones?'],
        ['F', 'alternativa', '{nombre_cliente}, el recargo de este pago, {valor_recargo}, se puede conversar. Dinos qué puedes pagar esta semana y miramos hasta dónde llegamos.']
      ],
      sigue: [
        ['B', 'compromiso', '{nombre_cliente}, para dejar el acuerdo por escrito nos falta tu parte: el valor, el día y la hora. ¿Nos los mandas?'],
        ['C', 'alternativa', '{nombre_cliente}, dejarlo quieto suma {recargo_diario} por día. Un abono hoy ya cambia la cuenta. ¿De cuánto lo harías?']
      ],
      persuade: [
        ['I', 'pago', '{nombre_cliente}, lo que ya construiste sigue ahí: tu garantía va en {garantia_total}. Cuando cierras este crédito, ese cupo te queda libre otra vez. Hoy son {valor_total}.', 'cierra'],
        ['E', 'alternativa', '{nombre_cliente}, piensa en la próxima quincena sin este pendiente. Lo cierras hoy con {valor_total}, o lo hacemos en dos partes. ¿Cuál?', 'cierra'],
        ['J', 'respuesta', '{nombre_cliente}, un pago de {dias_mora} días tiene arreglo, y hablarlo es la mitad. Dinos un valor y un día, y lo dejamos por escrito.']
      ],
      corto: [
        ['F', 'compromiso', '{nombre_cliente}, hagamos un acuerdo. ¿Cuánto puedes pagar y qué día?'],
        ['B', 'compromiso', '{nombre_cliente}, un valor y una fecha: con eso empezamos. ¿Cuáles serían?'],
        ['D', 'alternativa', '{nombre_cliente}, si abonas hoy, desde mañana suma menos. ¿Con cuánto empiezas?']
      ],
      no_contesta: [
        ['F', 'respuesta', '{nombre_cliente}, seguimos con ganas de llegar a un acuerdo. Cuando puedas, escribe «acuerdo» y lo armamos contigo.'],
        ['G', 'respuesta', 'Hola {nombre_cliente}, de Tu Garantía. Tu pago del {fecha_vencimiento} sigue abierto y tiene arreglo. ¿Prefieres que lo hablemos por aquí o te llamamos?']
      ],
      leyo: [
        ['C', 'alternativa', '{nombre_cliente}, si lo que te frena es el total, dejemos el total quieto por hoy: ¿cuánto sí puedes?'],
        ['H', 'respuesta', '{nombre_cliente}, respóndenos con una letra:\nA. Abono hoy\nB. Pago esta semana\nC. Quiero hablar del recargo']
      ],
      rompio: [
        ['B', 'compromiso', '{nombre_cliente}, en lugar de otra fecha grande, hagamos una pequeña que se cumpla. ¿Qué valor es seguro para esta semana?'],
        ['F', 'compromiso', '{nombre_cliente}, si las fechas no se han dado, hay que armarlo distinto. ¿Cada cuánto recibes ingresos y cuánto puedes apartar?']
      ],
      sin_plata: [
        ['F', 'alternativa', '{nombre_cliente}, te entendemos. Lo importante es que esto se mueva: un abono, el que puedas, y el resto lo acordamos por escrito. ¿Con cuánto empiezas?'],
        ['F', 'alternativa', 'Gracias por hablarlo, {nombre_cliente}. Mirémoslo juntos: ¿te sirve la prórroga de {valor_prorroga} o prefieres varias partes con fecha?']
      ],
      quiere: [
        ['H', 'ayuda', '¡Excelente, {nombre_cliente}! Hoy son {valor_total}, aquí: {enlace_pago}. Apenas lo recibamos te mandamos la confirmación.'],
        ['B', 'compromiso', 'Vamos, {nombre_cliente}. Dinos el valor que pagas hoy y la hora, y quedamos pendientes para confirmarte.']
      ],
      gracias: [
        ['I', 'agradecer', '{nombre_cliente}, recibimos {monto_pagado} y tu crédito quedó cerrado. Gracias por terminarlo. Aquí seguimos cuando lo necesites 💛', 'cerro'],
        ['I', 'agradecer', '¡Avanzaste, {nombre_cliente}! Llegaron {monto_pagado} y te quedan {saldo_pendiente}. Vamos por el resto.', 'abono'],
        ['I', 'agradecer', '{nombre_cliente}, tu pago de {monto_pagado} quedó registrado. Gracias por cumplir con lo que hablamos.', 'cumplio'],
        ['I', 'agradecer', '{nombre_cliente}, recibimos {monto_pagado}. Gracias por resolverlo con nosotros 💛']
      ]
    },

    d16: {
      inicio: [
        ['G', 'respuesta', 'Hola {nombre_cliente}, te escribimos de Tu Garantía. Tu pago del {fecha_vencimiento} sigue pendiente y va en {valor_total}. Queremos encontrar una forma que te sirva. ¿Podemos hablar hoy?'],
        ['F', 'alternativa', '{nombre_cliente}, ponerse al día de un solo golpe no es fácil. Hagámoslo por partes. ¿Con qué valor empezamos?']
      ],
      sigue: [
        ['F', 'compromiso', '{nombre_cliente}, la propuesta sigue en pie: partes pequeñas, con fecha y por escrito. ¿Cuál sería la primera?'],
        ['B', 'compromiso', '{nombre_cliente}, para retomar solo necesitamos una cosa: el día en que puedes hacer un primer pago. ¿Cuál es?'],
        ['J', 'compromiso', '{nombre_cliente}, retomar después de varios días también es cumplir. Dinos un valor y una fecha, y empezamos.']
      ],
      persuade: [
        ['A', 'alternativa', '{nombre_cliente}, un abono cambia dos cosas desde hoy: debes menos y el recargo corre sobre menos. No tiene que ser todo. ¿Cuánto puedes?'],
        ['I', 'alternativa', '{nombre_cliente}, sigues siendo de la casa y tu garantía está donde la dejaste. Retomemos con un primer pago, del valor que puedas. ¿Cuál?', 'menos90']
      ],
      corto: [
        ['F', 'compromiso', '{nombre_cliente}, ¿qué valor sí puedes pagar esta semana?'],
        ['B', 'compromiso', '{nombre_cliente}, retomemos: un primer abono y una fecha. ¿Cuáles serían?']
      ],
      no_contesta: [
        ['F', 'respuesta', '{nombre_cliente}, hace rato no hablamos. No hace falta que tengas todo para contestar: con lo que puedas, empezamos. ¿Hablamos esta semana?'],
        ['H', 'respuesta', '{nombre_cliente}, de Tu Garantía. ¿Cambiaste de número o de horario? Dinos cómo prefieres que te contactemos. Tu pago sigue teniendo solución.']
      ],
      leyo: [
        ['F', 'alternativa', '{nombre_cliente}, no te vamos a pedir explicaciones. Queremos una solución que puedas cumplir. ¿Abono o acuerdo?'],
        ['C', 'compromiso', '{nombre_cliente}, empecemos hoy por lo mínimo: respóndenos solo con el valor que puedes abonar esta semana.']
      ],
      rompio: [
        ['B', 'compromiso', '{nombre_cliente}, dejemos atrás las fechas que no se dieron. Una sola, nueva y realista: ¿cuál, y de cuánto?'],
        ['F', 'compromiso', '{nombre_cliente}, probemos distinto: el pago lo haces el mismo día que recibes tus ingresos, aunque sea una parte. ¿Qué día es?']
      ],
      sin_plata: [
        ['F', 'compromiso', '{nombre_cliente}, gracias por la confianza de contarnos. Acordemos un valor pequeño y fijo que no te deje corto. ¿Cuál sería?'],
        ['F', 'compromiso', 'Entendido, {nombre_cliente}. Mientras se acomodan las cosas, ¿te queda bien un abono cada quincena? Dinos el valor y lo dejamos por escrito.']
      ],
      quiere: [
        ['H', 'ayuda', '¡Qué buena noticia, {nombre_cliente}! Paga aquí: {enlace_pago}. Hoy son {valor_total}, o abona lo que puedas y acordamos el resto.'],
        ['F', 'ayuda', '{nombre_cliente}, hagámoslo hoy. Dinos cuánto vas a pagar y te confirmamos por escrito cómo queda lo demás.']
      ],
      gracias: [
        ['I', 'agradecer', '{nombre_cliente}, recibimos {monto_pagado} y con eso cerraste. Sabemos que costó. Gracias 💛', 'cerro'],
        ['B', 'compromiso', 'Gracias, {nombre_cliente}: {monto_pagado} recibidos. Te quedan {saldo_pendiente}. Cada abono cuenta. ¿Dejamos la próxima fecha?', 'abono'],
        ['I', 'agradecer', '{nombre_cliente}, tu pago de {monto_pagado} quedó registrado. Gracias por retomar.']
      ]
    }
  };

  var WA_SIEMPRE = {
    /* Sin enlace que mandarle, esto es lo que hay que saber para ayudarle a pagar. Los de
       «espera» son para quien ya tocó «Pagar crédito» en su app: quien falta es la casa. */
    quiere: [
      ['H', 'ayuda', '{nombre_cliente}, ¿desde qué banco o billetera pagas? Con eso te decimos cómo hacerlo y te confirmamos apenas llegue.'],
      ['B', 'compromiso', '¡Qué bueno, {nombre_cliente}! Son {valor_total}. ¿A qué hora lo haces? Te pasamos los datos y quedamos pendientes.'],
      ['H', 'ayuda', 'Hola {nombre_cliente} 🙂 Vimos que quieres pagar. Estamos alistando tu página de pago y te avisamos por aquí apenas esté.', 'espera'],
      ['F', 'ayuda', '{nombre_cliente}, tu página de pago está en camino. Si no quieres esperar, dinos desde qué banco o billetera pagas y te pasamos los datos.', 'espera']
    ],
    /* Para quien ya no tiene prórroga: estas dos no la nombran y sirven cualquier día. */
    sin_plata: [
      ['H', 'respuesta', '{nombre_cliente}, para organizarlo solo necesitamos dos datos: cuánto puedes y qué día. Escríbelos aquí y te contestamos si se puede.'],
      ['J', 'respuesta', '{nombre_cliente}, a cualquiera se le junta todo en la misma fecha, y tiene arreglo. Dinos una cifra, así sea pequeña, y la miramos.']
    ],
    quedo: [
      ['B', 'compromiso', 'Listo, {nombre_cliente}. Quedamos así: {monto_compromiso} el {fecha_compromiso} a las {hora_compromiso}. ¿Está bien?', 'pactado'],
      ['B', 'compromiso', '{nombre_cliente}, queda anotado: {monto_compromiso} el {fecha_compromiso}. Si algo cambia, avísanos antes y buscamos otra fecha.', 'pactado'],
      ['H', 'recordar', 'Hola {nombre_cliente} 🙂 Te recordamos lo que acordamos: {monto_compromiso} el {fecha_compromiso}. Se paga aquí: {enlace_pago}', 'pactado'],
      ['F', 'recordar', '{nombre_cliente}, ¿todo sigue igual para el {fecha_compromiso}? Son {monto_compromiso}. Si prefieres adelantarlo, hoy también puedes.', 'pactado'],
      ['I', 'recordar', '{nombre_cliente}, gracias por ponerle fecha a esto. Es el {fecha_compromiso}: {monto_compromiso}. Ese día estamos pendientes para confirmarte.', 'pactado']
    ],
    ya_pago: [
      ['H', 'respuesta', 'Gracias por avisar, {nombre_cliente}. ¿Nos mandas el comprobante por aquí? Lo revisamos y te confirmamos.'],
      ['F', 'respuesta', '{nombre_cliente}, vamos a buscar tu pago. Dinos el valor y por dónde lo hiciste, y lo encontramos más rápido.']
    ],
    canal: [
      ['F', 'respuesta', 'De acuerdo, {nombre_cliente}. ¿Por dónde prefieres que te escribamos y a qué hora? Lo dejamos anotado.'],
      ['H', 'respuesta', '{nombre_cliente}, listo: lo cambiamos. ¿Te queda mejor en la mañana, al mediodía o en la tarde?']
    ],
    reclamo: [
      ['F', 'respuesta', 'Gracias por decírnoslo, {nombre_cliente}. Lo vamos a revisar y te contestamos por aquí. ¿Qué dato no te cuadra?'],
      ['G', 'respuesta', '{nombre_cliente}, revisemos juntos. Tu crédito es el {codigo_credito}. Míralo en tu app y dinos qué ves distinto.'],
      ['H', 'respuesta', '{nombre_cliente}, mándanos por aquí lo que tengas: un comprobante, una fecha o el valor que recuerdas. Con eso lo revisamos.']
    ]
  };

  /* ==================================================================== SMS
     Un solo SMS (160 letras) CON la salida obligatoria al final, sin tildes. El
     cliente ve un número corto y no puede contestar: por eso no hay preguntas sueltas,
     siempre se dice a dónde ir. */
  var SMS = {
    antes: {
      inicio: [['H', 'recordar', 'Tu Garantia: {nombre_cliente}, tu pago de {valor_total} es el {fecha_vencimiento}. Dejalo listo en tugarantia.net'],
               ['A', 'recordar', 'Tu Garantia: {nombre_cliente}, el {fecha_vencimiento} son {valor_total}. Pagando ese dia no hay recargo. tugarantia.net'],
               ['H', 'recordar', 'Tu Garantia: {nombre_cliente}, tu pago es el {fecha_vencimiento}: {valor_total}. Te decimos como hacerlo por WhatsApp: {telefono}'],
               ['F', 'recordar', 'Tu Garantia: {nombre_cliente}, se acerca tu fecha, el {fecha_vencimiento}. Si necesitas ayuda para pagar, escribenos al {telefono}']],
      persuade: [['I', 'recordar', 'Tu Garantia: {nombre_cliente}, paga {valor_total} el {fecha_vencimiento} y tu garantia sube {garantia_suma}. tugarantia.net']],
      sin_plata: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, si el {fecha_vencimiento} no te sirve, escribenos antes al {telefono} y miramos opciones.']],
      rompio: [['B', 'compromiso', 'Tu Garantia: {nombre_cliente}, tu pago es el {fecha_vencimiento}: {valor_total}. Dinos la hora por WhatsApp al {telefono}']]
    },
    hoy: {
      inicio: [['H', 'pago', 'Tu Garantia: {nombre_cliente}, hoy es tu pago de {valor_total}. Lo haces en tugarantia.net. Si ya pagaste, gracias.'],
               ['D', 'pago', 'Tu Garantia: {nombre_cliente}, hoy es tu fecha: {valor_total}, sin recargo. Paga en tugarantia.net'],
               ['H', 'pago', 'Tu Garantia: {nombre_cliente}, hoy es tu pago de {valor_total}. Te decimos como hacerlo por WhatsApp: {telefono}'],
               ['D', 'pago', 'Tu Garantia: {nombre_cliente}, hoy son {valor_total} y no hay recargo. Escribenos y lo dejamos listo: WhatsApp {telefono}']],
      persuade: [['A', 'pago', 'Tu Garantia: {nombre_cliente}, hoy pagas {valor_total}; manana serian {valor_manana}. tugarantia.net']],
      sin_plata: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, hoy puedes pagar solo la prorroga, {valor_prorroga}, y correr la fecha. Escribenos: {telefono}']],
      rompio: [['B', 'pago', 'Tu Garantia: {nombre_cliente}, hoy es tu fecha y son {valor_total}. Si no alcanzas con todo, abona una parte en tugarantia.net']]
    },
    d1: {
      inicio: [['H', 'pago', 'Tu Garantia: {nombre_cliente}, ayer era tu pago. Hoy son {valor_total} en tugarantia.net. Si ya pagaste, gracias.'],
               ['C', 'pago', 'Tu Garantia: {nombre_cliente}, se te paso el pago de ayer? Lo dejas listo hoy con {valor_total} en tugarantia.net'],
               ['H', 'pago', 'Tu Garantia: {nombre_cliente}, ayer era tu pago. Hoy son {valor_total}. Te ayudamos a hacerlo por WhatsApp: {telefono}'],
               ['F', 'pago', 'Tu Garantia: {nombre_cliente}, no vimos el pago de ayer. Si algo no te dejo pagar, escribenos: WhatsApp {telefono}']],
      persuade: [['A', 'pago', 'Tu Garantia: {nombre_cliente}, hoy son {valor_total}; manana serian {valor_manana}. Paga en tugarantia.net']],
      sin_plata: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, si no completaste, hoy puedes abonar una parte. Escribenos por WhatsApp: {telefono}']],
      rompio: [['B', 'pago', 'Tu Garantia: {nombre_cliente}, no vimos el pago que acordamos. Hoy son {valor_total}. Escribenos: {telefono}']]
    },
    d2: {
      inicio: [['G', 'pago', 'Tu Garantia: {nombre_cliente}, tu pago del {fecha_vencimiento} va en {valor_total}. Lo resuelves hoy en tugarantia.net'],
               ['B', 'compromiso', 'Tu Garantia: {nombre_cliente}, van {dias_mora} dias. Escribenos el dia y la hora en que pagas: WhatsApp {telefono}'],
               ['H', 'pago', 'Tu Garantia: {nombre_cliente}, tu pago va en {valor_total}. Te ayudamos a dejarlo listo hoy por WhatsApp: {telefono}']],
      persuade: [['A', 'pago', 'Tu Garantia: {nombre_cliente}, cada dia suma {recargo_diario}. Hoy lo detienes con {valor_total}. tugarantia.net']],
      sin_plata: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, puedes abonar una parte o correr la fecha. Dinos que te sirve: WhatsApp {telefono}']],
      rompio: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, si la fecha no se pudo, busquemos otra que si. Escribenos por WhatsApp: {telefono}']]
    },
    d4: {
      inicio: [['B', 'compromiso', 'Tu Garantia: {nombre_cliente}, tu pago va en {valor_total}. Acordemos dia y hora por WhatsApp: {telefono}'],
               ['G', 'pago', 'Tu Garantia: {nombre_cliente}, hoy son {valor_total}, con {valor_recargo} de recargo. Paga o abona en tugarantia.net'],
               ['H', 'pago', 'Tu Garantia: {nombre_cliente}, te ayudamos a pagar tus {valor_total} paso a paso por WhatsApp: {telefono}']],
      persuade: [['A', 'pago', 'Tu Garantia: {nombre_cliente}, hoy {valor_total}, manana {valor_manana}. Lo que adelantes te queda a ti. tugarantia.net']],
      sin_plata: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, no tiene que ser todo: un abono baja lo que debes. Lo hacemos por WhatsApp: {telefono}']],
      rompio: [['C', 'alternativa', 'Tu Garantia: {nombre_cliente}, en vez de otra fecha, haz una parte hoy en tugarantia.net o escribenos al {telefono}']]
    },
    d6: {
      inicio: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, tu pago va en {valor_total}. Puedes pagar, abonar o acordar fecha: WhatsApp {telefono}'],
               ['G', 'alternativa', 'Tu Garantia: {nombre_cliente}, tu pago era el {fecha_vencimiento} y va en {valor_total}. Resolvamoslo: {telefono}']],
      persuade: [['A', 'alternativa', 'Tu Garantia: {nombre_cliente}, el recargo va en {valor_recargo}. Con un abono hoy crece menos. tugarantia.net']],
      sin_plata: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, dinos que valor puedes esta semana y lo organizamos. WhatsApp {telefono}']],
      rompio: [['B', 'compromiso', 'Tu Garantia: {nombre_cliente}, hagamos un pago mas pequeno, con dia y hora. Escribenos por WhatsApp al {telefono}']]
    },
    d11: {
      inicio: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, queremos llegar a un acuerdo sobre tus {valor_total}. Escribe ACUERDO al {telefono}'],
               ['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, el recargo se puede conversar. Dinos cuanto puedes esta semana: WhatsApp {telefono}']],
      persuade: [['E', 'alternativa', 'Tu Garantia: {nombre_cliente}, sal de este pago: {valor_total} hoy o en partes con fecha. WhatsApp {telefono}']],
      sin_plata: [['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, un abono, el que puedas, y el resto lo acordamos por escrito. WhatsApp {telefono}']],
      rompio: [['B', 'compromiso', 'Tu Garantia: {nombre_cliente}, que valor es seguro para esta semana? Escribenos y lo anotamos: {telefono}']]
    },
    d16: {
      inicio: [['F', 'respuesta', 'Tu Garantia: {nombre_cliente}, tu pago sigue teniendo solucion. Hablemos por WhatsApp: {telefono}'],
               ['F', 'alternativa', 'Tu Garantia: {nombre_cliente}, hagamoslo por partes. Dinos con que valor empiezas: WhatsApp {telefono}']],
      persuade: [['A', 'alternativa', 'Tu Garantia: {nombre_cliente}, con un abono debes menos y el recargo corre sobre menos. tugarantia.net o {telefono}']],
      sin_plata: [['F', 'compromiso', 'Tu Garantia: {nombre_cliente}, acordemos un valor pequeno y fijo que puedas cumplir. WhatsApp {telefono}']],
      rompio: [['B', 'compromiso', 'Tu Garantia: {nombre_cliente}, empecemos de nuevo con una sola fecha realista. Escribenos cual: {telefono}']]
    }
  };
  var SMS_QUEDO = [
    ['B', 'recordar', 'Tu Garantia: {nombre_cliente}, quedamos en {monto_compromiso} el {fecha_compromiso}. Paga en tugarantia.net o escribenos al {telefono}', 'pactado'],
    ['H', 'recordar', 'Tu Garantia: {nombre_cliente}, tu pago quedo para el {fecha_compromiso}: {monto_compromiso}. Lo haces en tugarantia.net', 'pactado'],
    ['F', 'recordar', 'Tu Garantia: {nombre_cliente}, quedamos en {monto_compromiso} el {fecha_compromiso}. Si algo cambia, escribenos al {telefono}', 'pactado'],
    ['I', 'recordar', 'Tu Garantia: {nombre_cliente}, gracias por ponerle fecha a tu pago: {fecha_compromiso}. Para lo que necesites: {telefono}', 'pactado']
  ];
  /* Agradecer por SMS no depende de los días: sirve igual en todas las etapas. */
  var SMS_GRACIAS = [
    ['I', 'agradecer', 'Tu Garantia: {nombre_cliente}, recibimos tu pago de {monto_pagado}. Gracias por cumplir.'],
    ['I', 'agradecer', 'Tu Garantia: {nombre_cliente}, recibimos {monto_pagado} y tu credito quedo cerrado. Gracias.', 'cerro'],
    ['H', 'agradecer', 'Tu Garantia: {nombre_cliente}, recibimos {monto_pagado}. Te quedan {saldo_pendiente} para el {fecha_siguiente}.', 'abono']
  ];

  /* ======================================================== MENSAJE DE VOZ
     Lo dice una persona en una nota de voz, o lo lee una máquina en una llamada:
     frases cortas, sin enlaces, y las cifras llegan en palabras. */
  var VOZ = {
    antes: [['H', 'recordar', 'Hola, {nombre_cliente}. Te hablamos de Tu Garantía. Queremos recordarte tu pago de {valor_total}, que es el {fecha_vencimiento}. Lo puedes hacer desde la aplicación. Si esa fecha no te sirve, escríbenos antes y miramos opciones. Que tengas buen día.'],
            ['I', 'recordar', 'Hola, {nombre_cliente}, de Tu Garantía. Pronto es tu fecha: el {fecha_vencimiento}, {valor_total}. Pagando ese día no hay ningún recargo. Gracias por estar pendiente.']],
    hoy: [['H', 'pago', 'Hola, {nombre_cliente}. Te hablamos de Tu Garantía. Hoy es tu fecha de pago, son {valor_total}. Entras a la aplicación y lo haces en un par de minutos. Si ya pagaste, no tengas en cuenta este mensaje. Gracias.'],
          ['F', 'alternativa', 'Hola, {nombre_cliente}, de Tu Garantía. Hoy es tu pago de {valor_total}. Si no alcanzas con todo, escríbenos hoy mismo: puedes abonar una parte o correr la fecha. Quedamos pendientes.']],
    d1: [['H', 'pago', 'Hola, {nombre_cliente}. Te hablamos de Tu Garantía. Ayer era tu fecha y no vimos el pago; seguro se te pasó. Hoy son {valor_total} y lo puedes hacer desde la aplicación. Si ya pagaste, mándanos el comprobante. Gracias.'],
         ['C', 'pago', 'Hola, {nombre_cliente}, de Tu Garantía. Quedó pendiente el pago de ayer. Si lo haces hoy son {valor_total}. Escríbenos por WhatsApp y te ayudamos a dejarlo listo en un par de minutos.']],
    d2: [['B', 'compromiso', 'Hola, {nombre_cliente}. Te hablamos de Tu Garantía. Tu pago va en {valor_total}. Queremos dejarlo organizado contigo: escríbenos por WhatsApp qué día y a qué hora lo haces, y lo anotamos.'],
         ['A', 'pago', 'Hola, {nombre_cliente}, de Tu Garantía. Tu pago va en {valor_total} y cada día suma un poco. Si lo haces hoy, se queda ahí. Y si no alcanzas con todo, un abono también sirve.']],
    d4: [['B', 'compromiso', 'Hola, {nombre_cliente}. De Tu Garantía. Queremos acordar contigo una fecha que puedas cumplir para tu pago, que hoy va en {valor_total}. Dinos cuánto, qué día y a qué hora. Con eso lo dejamos anotado.'],
         ['F', 'alternativa', 'Hola, {nombre_cliente}, te hablamos de Tu Garantía. Tu pago tiene varias salidas: hacerlo completo, abonar una parte o correr la fecha. Escríbenos cuál te sirve y lo hacemos.']],
    d6: [['F', 'alternativa', 'Hola, {nombre_cliente}. De Tu Garantía. No necesitas explicarnos nada: solo dinos qué puedes hacer esta semana con tu pago. Puede ser todo, una parte o una fecha nueva. Quedamos atentos a tu mensaje.'],
         ['A', 'alternativa', 'Hola, {nombre_cliente}, te hablamos de Tu Garantía. Tu pago va en {valor_total}. Con un abono hoy, lo que suma cada día baja. Escríbenos con cuánto empiezas.']],
    d11: [['F', 'alternativa', 'Hola, {nombre_cliente}. Te hablamos de Tu Garantía. Queremos llegar a un acuerdo contigo. El recargo se puede conversar, y lo que acordemos te queda por escrito. Escríbenos cuánto puedes pagar esta semana.'],
          ['B', 'compromiso', 'Hola, {nombre_cliente}, de Tu Garantía. Con un valor y una fecha podemos empezar. No tiene que ser todo. Escríbenos cuáles serían y lo dejamos anotado.']],
    d16: [['F', 'respuesta', 'Hola, {nombre_cliente}. Te hablamos de Tu Garantía. Hace días no hablamos y queremos ayudarte a retomar tu pago, por partes y con fechas que puedas cumplir. Escríbenos cuando puedas. Gracias.'],
          ['C', 'compromiso', 'Hola, {nombre_cliente}, de Tu Garantía. Empecemos por un primer abono, del valor que puedas. Escríbenos cuál sería y el resto lo acordamos contigo.']]
  };

  var VOZ_QUEDO = [
    ['B', 'recordar', 'Hola, {nombre_cliente}. Te hablamos de Tu Garantía. Queremos recordarte lo que acordamos: {monto_compromiso} el {fecha_compromiso}. Si todo sigue igual, no tienes que contestar. Si algo cambió, escríbenos y buscamos otra fecha. Gracias.', 'pactado'],
    ['I', 'recordar', 'Hola, {nombre_cliente}, de Tu Garantía. Gracias por ponerle fecha a tu pago. Quedamos en el {fecha_compromiso}. Ese día estamos pendientes para confirmarte apenas llegue.', 'pactado']
  ];

  /* ======================================================== AVISO EN LA APP
     Hoy llega por el chat de su app: con la app cerrada no suena nada todavía. */
  var APP = {
    antes: [['H', 'recordar', '{nombre_cliente}, tu pago de {valor_total} es el {fecha_vencimiento}. Lo haces en «Pagar crédito».'],
            ['F', 'alternativa', '¿Te sirve el {fecha_vencimiento}, {nombre_cliente}? Si no, escríbenos aquí antes de ese día y miramos opciones.']],
    hoy: [['H', 'pago', 'Hoy es tu pago, {nombre_cliente}: {valor_total}. Tócale a «Pagar crédito» y queda.'],
          ['A', 'pago', '{nombre_cliente}, hoy {valor_total}; mañana {valor_manana}. Se paga en «Pagar crédito».']],
    d1: [['C', 'pago', '{nombre_cliente}, quedó pendiente el pago de ayer. Hoy son {valor_total}, en «Pagar crédito».'],
         ['F', 'alternativa', '{nombre_cliente}, ¿no alcanzaste a completar? Escríbenos aquí: puedes abonar una parte.']],
    d2: [['B', 'compromiso', '{nombre_cliente}, dinos aquí qué día y a qué hora haces tu pago y lo dejamos anotado. Va en {valor_total}.'],
         ['A', 'pago', '{nombre_cliente}, tu pago va en {valor_total} y cada día suma {recargo_diario}. Hoy lo detienes en «Pagar crédito».']],
    d4: [['B', 'compromiso', '{nombre_cliente}, acordemos una fecha. Escríbenos aquí cuánto, qué día y a qué hora.'],
         ['F', 'alternativa', '{nombre_cliente}, puedes pagar todo, una parte o correr la fecha. ¿Cuál te sirve?']],
    d6: [['F', 'alternativa', '{nombre_cliente}, tu pago va en {valor_total}. Escríbenos aquí qué puedes hacer esta semana y lo organizamos.'],
         ['C', 'compromiso', '{nombre_cliente}, empecemos con un abono, del valor que tú digas. ¿Cuál?']],
    d11: [['F', 'alternativa', '{nombre_cliente}, hagamos un acuerdo por escrito. ¿Cuánto puedes pagar y qué día?'],
          ['F', 'alternativa', '{nombre_cliente}, el recargo se puede conversar. Escríbenos aquí y lo miramos.']],
    d16: [['F', 'respuesta', '{nombre_cliente}, retomemos tu pago por partes. ¿Con qué valor empezamos?'],
          ['B', 'compromiso', '{nombre_cliente}, dinos aquí un primer abono y una fecha, y lo dejamos anotado.']]
  };
  var APP_QUEDO = [
    ['H', 'recordar', '{nombre_cliente}, quedamos en {monto_compromiso} el {fecha_compromiso}. Lo haces en «Pagar crédito».', 'pactado'],
    ['F', 'recordar', '{nombre_cliente}, ¿sigue en pie tu pago del {fecha_compromiso}? Si algo cambió, dinos aquí y buscamos otra fecha.', 'pactado']
  ];
  var APP_GRACIAS = [
    ['I', 'agradecer', '¡Gracias, {nombre_cliente}! Recibimos {monto_pagado}. Tu garantía ya va en {garantia_total}.'],
    ['I', 'agradecer', '{nombre_cliente}, tu pago de {monto_pagado} quedó registrado. Gracias por cumplir.']
  ];

  /* ============================================================ LOS PERFILES
     POR LO QUE HIZO, NO POR CÓMO ES. El nombre que ve quien cobra describe un hecho
     («No contesta»), no un carácter: es lo que se puede mostrar si el cliente pide ver
     qué se guarda de él (Ley 1581), y es lo único que se puede comprobar. La regla que
     asigna cada uno está en cobranza-cerebro.js.
     `situaciones` y `principios`: por dónde empezar con esa persona, en orden.
     `no`: el «Evita» dicho para la máquina (CHOCA, más abajo). */
  var PERFILES = {
    olvida: { et: 'Paga cuando se le recuerda', encargo: 'Cliente olvidadizo',
      hecho: 'Ha pagado en los 3 días siguientes a un recordatorio, sin promesas rotas.',
      estrategia: 'Un recordatorio corto con el enlace. No necesita convencerse, necesita acordarse.',
      tono: 'Ligero, como un recordatorio.', evita: 'Hablarle de recargo de entrada.', no: 'recargo',
      situaciones: ['inicio', 'corto'], principios: ['H', 'C', 'I'] },
    aplaza: { et: 'Lo deja para después', encargo: 'Cliente procrastinador',
      hecho: 'Contestó «después» sin fecha dos o más veces, o paga siempre pasado el cuarto día.',
      estrategia: 'Cambiar el «después» por una hora, y pedir solo el primer paso.',
      tono: 'Concreto y breve. Dos opciones, no una pregunta abierta.', evita: 'Preguntar «¿cuándo pagas?».',
      situaciones: ['sigue', 'corto', 'persuade'], principios: ['C', 'B', 'D'] },
    evita: { et: 'No contesta', encargo: 'Cliente que evita las comunicaciones',
      hecho: 'Tres o más contactos en días distintos, sin una sola respuesta.',
      estrategia: 'Bajarle el costo a contestar: un número, una palabra, o resolverlo sin hablar con nadie.',
      tono: 'Tranquilo, sin reclamo por el silencio.', evita: 'Aumentar los mensajes: cambia el modo, no la cantidad.',
      situaciones: ['no_contesta', 'leyo', 'corto'], principios: ['F', 'H', 'E'] },
    de_ultimo: { et: 'Paga, pero este lo deja de último', encargo: 'Tiene capacidad de pago, pero no prioriza la deuda',
      hecho: 'Ya ha pagado antes, no ha dicho que no tenga, y vuelve a pasarse de la fecha.',
      estrategia: 'Mostrarle en pesos lo que le cuesta dejarlo de último y lo poco que toma salir de eso.',
      tono: 'Directo, con la cifra por delante.', evita: 'Ofrecerle rebaja de entrada: no la ha pedido.', no: 'rebaja',
      situaciones: ['persuade', 'corto', 'inicio'], principios: ['A', 'D', 'E'] },
    dificultad: { et: 'Dijo que no tiene', encargo: 'Cliente con dificultades económicas',
      hecho: 'Lo dijo en los últimos 30 días, o pidió prórroga o abonó por partes.',
      estrategia: 'Una salida a su medida: abono, prórroga o partes con fecha. El monto lo propone la persona.',
      tono: 'Cálido y práctico.', evita: 'Pedirle el total otra vez, o preguntarle por qué.', no: 'total',
      situaciones: ['sin_plata', 'persuade'], principios: ['F', 'C', 'J'] },
    desconfia: { et: 'Duda que seamos nosotros', encargo: 'Cliente desconfiado',
      hecho: 'Preguntó quién escribe, pidió comprobar, o dijo que no confía.',
      estrategia: 'Que lo compruebe por su cuenta en la app. Nada de datos por el chat.',
      tono: 'Transparente, sin afán.', evita: 'Insistir con el pago antes de que confirme quién le escribe.', no: 'cobro',
      situaciones: ['inicio', 'quiere'], principios: ['H', 'G', 'F'] },
    promete: { et: 'Se compromete y no cumple', encargo: 'Cliente que promete constantemente y no cumple',
      hecho: 'Dos o más compromisos vencidos sin pago, o el último.',
      estrategia: 'Menos monto, más cerca y con hora. Mejor una parte hoy que todo otro día.',
      tono: 'Firme y sin reproche.', evita: 'Aceptar otra fecha por el total.', no: 'otra_fecha',
      situaciones: ['rompio', 'corto'], principios: ['B', 'C', 'F'] },
    reincide: { et: 'Se atrasa seguido', encargo: 'Cliente reincidente',
      hecho: 'Se pasó de la fecha en dos o más de sus últimos tres pagos.',
      estrategia: 'Resolver este y mover la conversación a la próxima fecha: qué día le queda mejor.',
      tono: 'De frente, mirando hacia adelante.', evita: 'Tratarlo como si fuera la primera vez.', no: 'primera_vez',
      situaciones: ['persuade', 'inicio', 'sigue'], principios: ['A', 'F', 'H'] },
    negocia: { et: 'Contesta y pide condiciones', encargo: 'Responde, pero necesita negociar',
      hecho: 'Contestó en los últimos 10 días y pidió rebaja, plazo o un acuerdo.',
      estrategia: 'Que ponga los números sobre la mesa, y contestarle con uno solo.',
      tono: 'De igual a igual.', evita: 'Ofrecer antes de oír su propuesta.', no: 'oferta',
      situaciones: ['sin_plata', 'sigue'], principios: ['F', 'B', 'A'] },
    facilidad: { et: 'Quiere pagar, le falta el cómo', encargo: 'Tiene intención de pago y solamente necesita facilidades',
      hecho: 'Tocó «Pagar crédito» en la app, pidió el enlace o la cuenta, o dijo que va a pagar.',
      estrategia: 'Contestarle de primero. El enlace, el valor y qué pasa después; nada más.',
      tono: 'Ágil y servicial.', evita: 'Volver a cobrarle: ya dijo que sí.',
      situaciones: ['quiere'], principios: ['H', 'B', 'F'] },
    cumple: { et: 'Paga en su fecha', encargo: 'Reconocimiento positivo (letra I del encargo)',
      hecho: 'Ha hecho dos o más pagos en su fecha y ninguno tarde.',
      estrategia: 'Reconocerlo. Un recordatorio, y las gracias cuando paga.',
      tono: 'Cercano y agradecido.', evita: 'Mandarle los mismos mensajes que a quien se atrasa.', no: 'recargo',
      situaciones: ['inicio', 'corto'], principios: ['I', 'H', 'G'] },
    nuevo: { et: 'Todavía no se sabe', encargo: 'Sin historia suficiente',
      hecho: 'No hay suficientes hechos para decir algo de esta persona.',
      estrategia: 'El mensaje de la etapa, y anotar qué contesta: con dos respuestas ya hay por dónde.',
      tono: 'El de la casa.', evita: 'Adivinar.',
      situaciones: ['inicio', 'sigue'], principios: ['H', 'G', 'B'] }
  };

  /* Tres por perfil, para cualquier día. [principio, objetivo, situación, texto, condición, etapas]
     `etapas`: 'mora' (de D+1 en adelante, si no se dice nada), 'antes' (hasta la fecha) o 'todas'. */
  var POR_PERFIL = {
    olvida: [
      ['H', 'pago', 'inicio', 'Hola {nombre_cliente} 🙂 Un recordatorio corto: quedó pendiente tu pago de {valor_total}. Lo haces aquí: {enlace_pago}'],
      ['F', 'pago', 'sigue', '{nombre_cliente}, para que no se te pase la próxima, dinos qué día y a qué hora te escribimos. Por ahora falta este: {valor_total}, aquí {enlace_pago}'],
      ['I', 'pago', 'corto', '{nombre_cliente}, contigo siempre se resuelve rápido 🙂 Falta este: {valor_total}. {enlace_pago}']
    ],
    aplaza: [
      ['C', 'compromiso', 'corto', '{nombre_cliente}, pongámosle hora: ¿hoy a mediodía o hoy a las 5? Son {valor_total}.'],
      ['C', 'pago', 'sigue', '{nombre_cliente}, hagamos solo el primer paso: abre {enlace_pago} y mira el valor. Nos dices si está bien y sigues.'],
      ['A', 'pago', 'persuade', '{nombre_cliente}, dejarlo para después ya sumó {valor_recargo}. Hoy lo detienes con {valor_total}: {enlace_pago}']
    ],
    evita: [
      ['F', 'respuesta', 'no_contesta', 'Hola {nombre_cliente}, de Tu Garantía. Si prefieres no hablar por teléfono, lo resolvemos por aquí, escribiendo. ¿Te sirve así?'],
      ['H', 'pago', 'leyo', '{nombre_cliente}, puedes resolverlo sin hablar con nadie: entra a {enlace_pago}, mira el valor y paga. Nosotros lo anotamos.'],
      ['E', 'respuesta', 'corto', '{nombre_cliente}, esto es más corto de lo que parece: una respuesta tuya con una fecha y queda organizado.']
    ],
    de_ultimo: [
      ['D', 'pago', 'corto', '{nombre_cliente}, pongamos este de primero: hoy son {valor_total}, mañana {valor_manana}. ¿Lo haces ahora?'],
      ['A', 'pago', 'persuade', '{nombre_cliente}, dejarlo de último le suma {recargo_diario} cada día. Hoy son {valor_total} y se hace aquí: {enlace_pago}'],
      ['E', 'pago', 'sigue', '{nombre_cliente}, sabemos que tienes más cosas encima. Este se hace en dos minutos y no vuelve a sumar: {enlace_pago}']
    ],
    dificultad: [
      ['F', 'alternativa', 'sin_plata', '{nombre_cliente}, no tienes que pagar todo de una vez. ¿Qué valor te queda cómodo para empezar esta semana?'],
      ['F', 'alternativa', 'sin_plata', '{nombre_cliente}, con {valor_prorroga} corres la fecha y el recargo se detiene. El resto lo pagas en tu fecha siguiente. ¿Lo hacemos?'],
      ['F', 'compromiso', 'sigue', '{nombre_cliente}, armemos un acuerdo por escrito, con valores que sí puedas. ¿Cuánto y cada cuánto?'],
      ['F', 'alternativa', 'inicio', 'Hola {nombre_cliente} 🙂 Tu pago del {fecha_vencimiento} puede ser completo, una parte, o solo la prórroga de {valor_prorroga}. ¿Cuál te sirve?', '', 'todas'],
      ['C', 'alternativa', 'corto', '{nombre_cliente}, ¿con cuánto puedes empezar? Una parte ya baja lo que debes.', '', 'todas']
    ],
    desconfia: [
      ['H', 'respuesta', 'inicio', 'Haces bien en confirmar, {nombre_cliente}. Entra por tu cuenta a tugarantia.net con tu celular: ahí ves tu crédito y el valor. Nunca te pedimos claves ni códigos.', '', 'todas'],
      ['H', 'ayuda', 'quiere', '{nombre_cliente}, el pago se hace desde tu app de Tu Garantía y te queda registrado ahí. Nunca te vamos a pedir tu contraseña. ¿Pudiste entrar?', '', 'todas'],
      ['G', 'respuesta', 'sigue', '{nombre_cliente}, para que compruebes que somos nosotros: tu crédito es el {codigo_credito}, con fecha {fecha_vencimiento}. Compáralo en tu app. ¿Coincide?', '', 'todas'],
      ['H', 'respuesta', 'inicio', 'Haces bien en confirmar, {nombre_cliente}. Nuestro teléfono está en las condiciones de nuestra página, tugarantia.net: llámanos tú. Nunca te pedimos claves ni códigos.', '', 'todas']
    ],
    promete: [
      ['B', 'alternativa', 'rompio', '{nombre_cliente}, hagámoslo distinto: un valor que puedas hoy, no uno grande para después. ¿Cuánto?'],
      ['B', 'compromiso', 'quedo', '{nombre_cliente}, tu pago quedó para el {fecha_compromiso} a las {hora_compromiso}. ¿Sigue en pie? Con un «sí» lo dejamos.', 'pactado', 'todas'],
      ['B', 'compromiso', 'quedo', '{nombre_cliente}, anotado: {monto_compromiso} el {fecha_compromiso} a las {hora_compromiso}. Aquí lo haces: {enlace_pago}', 'pactado', 'todas']
    ],
    reincide: [
      ['F', 'pago', 'inicio', '{nombre_cliente}, vemos que esta fecha se te complica. ¿Qué día del mes te queda mejor? Lo tenemos en cuenta para la próxima. Por ahora son {valor_total}: {enlace_pago}'],
      ['A', 'pago', 'persuade', '{nombre_cliente}, en este crédito ya van {valor_recargo} solo en recargo. Con {valor_total} hoy se detiene, y el próximo lo empiezas sin nada encima.'],
      ['F', 'alternativa', 'sigue', '{nombre_cliente}, ¿te servirían más unas cuotas pequeñas la próxima vez? Hablémoslo al cerrar este. Hoy son {valor_total}.', 'cierra']
    ],
    negocia: [
      ['F', 'alternativa', 'sin_plata', '{nombre_cliente}, pongamos números: tú dices cuánto y cuándo, y te contestamos si se puede. ¿Cuál es tu propuesta?'],
      ['F', 'compromiso', 'sigue', '{nombre_cliente}, el recargo, {valor_recargo}, se puede conversar. ¿Qué día harías el pago?'],
      ['B', 'compromiso', 'quedo', '{nombre_cliente}, entonces queda así: {monto_compromiso} el {fecha_compromiso} a las {hora_compromiso}. Respóndenos «de acuerdo» y lo dejamos por escrito.', 'pactado', 'todas']
    ],
    facilidad: [
      ['H', 'ayuda', 'quiere', '¡Vamos, {nombre_cliente}! Es así:\n1. Abre {enlace_pago}\n2. Paga {valor_total}\n3. Mándanos el comprobante\nTe confirmamos por aquí.', '', 'todas'],
      ['H', 'ayuda', 'quiere', '{nombre_cliente}, ¿en qué paso te quedaste? Mándanos un pantallazo y te ayudamos a terminar.', 'con_enlace', 'todas'],
      ['H', 'ayuda', 'quiere', '{nombre_cliente}, si el enlace no te abre, dinos desde qué banco o billetera pagas y miramos otra forma.', 'con_enlace', 'todas']
    ],
    cumple: [
      ['I', 'recordar', 'inicio', 'Hola {nombre_cliente} 🙂 Ya van {pagos_a_tiempo} pagos hechos en tu fecha. El próximo pago es el {fecha_vencimiento}: {valor_total}. ¡Gracias por cumplir!', '', 'antes'],
      ['I', 'recordar', 'corto', '{nombre_cliente}, con clientes como tú da gusto. Tu fecha es el {fecha_vencimiento}: {valor_total}.', '', 'antes'],
      ['I', 'recordar', 'persuade', '{nombre_cliente}, por estar al día {beneficio_al_dia}. Tu próximo pago: {valor_total} el {fecha_vencimiento}.', '', 'antes']
    ]
  };

  /* ============================================================== LA LLAMADA
     Un guion es un orden, no un libreto: quien llama lo dice con sus palabras. Los
     pasos fijos (quién contesta, repetir el compromiso) son los que evitan problemas. */
  var LLAMADA = {
    quien: 'Hola, buen día. ¿Hablo con {nombre_cliente}? Te habla {nombre_asesor}, de Tu Garantía. ¿Tienes un minuto?',
    otro: 'Si contesta otra persona: «Gracias, vuelvo a llamar más tarde». No digas de qué se trata ni dejes recado.',
    repetir: 'Repite siempre los tres datos: «Entonces quedamos en {monto_compromiso} el {fecha_compromiso} a las {hora_compromiso}. ¿Así está bien?». Y anótalo antes de colgar.',
    despedida: 'Gracias por tu tiempo, {nombre_cliente}. Cualquier cosa nos escribes por WhatsApp.',
    no_se_dice: 'No preguntes por qué no ha pagado: la ley no lo permite. Pregunta qué puede hacer. Si te lo cuenta por su cuenta, escúchalo y anótalo.',
    etapas: {
      antes: { abrir: 'Te llamo solo para recordarte que el {fecha_vencimiento} es tu pago de {valor_total}.',
               pregunta: '¿Esa fecha te queda bien?',
               salidas: ['Le queda bien: «Perfecto. ¿Te mando por WhatsApp cómo hacerlo?».', 'No le queda bien: «Qué bueno saberlo antes. ¿Qué día te sirve?».'] },
      hoy: { abrir: 'Hoy es tu fecha de pago, son {valor_total}.',
             pregunta: '¿A qué hora alcanzas a hacerlo hoy?',
             salidas: ['Da una hora: repítela y anótala.', 'No alcanza con todo: «Puedes abonar una parte hoy, o pagar la prórroga de {valor_prorroga} y correr la fecha. ¿Cuál prefieres?».'] },
      d1: { abrir: 'Ayer era tu fecha y no vimos el pago. Seguro se te pasó, por eso te llamo.',
            pregunta: '¿Lo dejas listo hoy? Son {valor_total}.',
            salidas: ['Dice que sí: «¿Antes de qué hora? Así estoy pendiente para confirmarte».', 'Dice que ya pagó: «Gracias. ¿Me mandas el comprobante por WhatsApp y lo reviso ya?».'] },
      d2: { abrir: 'Te llamo por tu pago del {fecha_vencimiento}, que hoy va en {valor_total}.',
            pregunta: '¿Te queda mejor hoy en la tarde o mañana en la mañana?',
            salidas: ['Escoge: pídele la hora y repite los tres datos.', 'Dice «después»: «Te entiendo. Pongámosle día y hora para que no se nos pase: ¿cuál?».'] },
      d4: { abrir: 'Queremos dejar organizado tu pago, que va en {valor_total}, con una fecha que puedas cumplir.',
            pregunta: '¿Cuánto puedes pagar, qué día y a qué hora?',
            salidas: ['Propone todo para muy lejos: «¿Qué parte alcanzas a hacer hoy, y dejamos el resto para ese día?».', 'Ya había quedado mal antes: baja el monto y acércale la fecha.'] },
      d6: { abrir: 'Te llamo para buscar una salida a tu pago. No necesito que me expliques nada, solo saber qué te sirve.',
            pregunta: '¿Pagar todo, una parte, o acordar una fecha nueva?',
            salidas: ['Una parte: «¿De cuánto y hoy a qué hora?».', 'Fecha nueva: «¿Qué día recibes ingresos? Lo ponemos para ese mismo día».'] },
      d11: { abrir: 'Quiero que lleguemos a un acuerdo hoy. Tu pago va en {valor_total}, y el recargo se puede conversar.',
             pregunta: '¿Qué me propones?',
             salidas: ['Propone algo: «Déjame confirmarlo y te lo mando por escrito». Un descuento solo lo confirma quien lo puede aprobar.', 'No propone nada: «Empecemos por un abono esta semana. ¿Qué valor te queda bien?».'] },
      d16: { abrir: 'Hace días no hablamos. Te llamo para ayudarte a retomar tu pago, por partes.',
             pregunta: '¿Con qué valor podrías empezar esta semana?',
             salidas: ['Da un valor, aunque sea pequeño: acéptalo, ponle día y hora, y anótalo.', 'No puede ahora: «¿Qué día te vuelvo a llamar?». Y se llama ese día, no antes.'] }
    },
    /* A quien ya dijo algo no se le empieza de cero: esto va en lugar de lo de la etapa. */
    casos: {
      rompio: { abrir: 'Habíamos quedado en {monto_compromiso} el {fecha_compromiso} y no lo vimos llegar.', pregunta: '¿Qué valor es seguro, y qué día?',
        salidas: ['Da otro valor: que sea más pequeño que el anterior, y para esta semana.', 'Vuelve a decir todo el valor: «¿Y si hoy haces una parte, y el resto lo dejamos con fecha?».'] },
      quedo: { abrir: 'Te llamo solo para confirmar lo que acordamos: {monto_compromiso} el {fecha_compromiso}.', pregunta: '¿Todo sigue igual?',
        salidas: ['Sigue igual: «Perfecto, quedo pendiente ese día para confirmarte».', 'Cambió: «Gracias por decírmelo antes. ¿Qué día y qué valor te sirven?».'] },
      quiere: { abrir: 'Te llamo para ayudarte a terminar tu pago. Hoy son {valor_total}.', pregunta: '¿Lo hacemos de una vez, mientras hablamos?',
        salidas: ['Dice que sí: acompáñalo hasta que te diga que quedó, y pídele el comprobante.', 'Más tarde: «¿A qué hora? Te escribo para confirmarte».'] },
      sin_plata: { abrir: 'Te llamo por lo que nos contaste. No tienes que pagar todo de una vez.', pregunta: '¿Qué valor te queda bien esta semana?',
        salidas: ['Da un valor: acéptalo, ponle día y hora, y anótalo.', 'Nada por ahora: «Con la prórroga de {valor_prorroga} corres la fecha y el recargo se detiene. ¿Te sirve?».', 'Tampoco: «¿Qué día te vuelvo a llamar?». Y se llama ese día, no antes.'] }
    },
    /* Lo que la gente contesta. La respuesta es corta y termina en una pregunta. */
    si_dice: [
      { dice: 'No tengo plata', di: 'Te entiendo, y gracias por decírmelo. No tiene que ser todo. ¿Qué valor sí puedes esta semana, aunque sea pequeño?', senal: 'sin_plata' },
      { dice: 'Yo pago después', di: 'Claro. Para que no se nos pase, ¿le ponemos día y hora? ¿Mañana en la mañana o en la tarde?', senal: 'despues' },
      { dice: 'Ya pagué', di: 'Gracias. ¿Me mandas el comprobante por WhatsApp? Lo reviso y te confirmo hoy.', senal: 'ya_pago' },
      { dice: '¿Quién habla? Eso es una estafa', di: 'Haces bien en desconfiar. No me des ningún dato. Nuestro teléfono está en las condiciones de tugarantia.net: llámanos tú y preguntas por tu crédito. ¿Te parece?', senal: 'duda' },
      { dice: 'Me cobran mucho recargo', di: 'Se puede conversar. Dime cuánto puedes pagar y qué día, y lo consulto. Lo que acordemos te lo mando por escrito.', senal: 'negociar' },
      { dice: 'Estoy trabajando, no puedo hablar', di: 'Con gusto te escribo. ¿A qué hora te queda bien, y prefieres WhatsApp?', senal: 'despues' },
      { dice: 'No me llamen más', di: 'De acuerdo. ¿Prefieres que te escribamos por WhatsApp? ¿A qué hora? Lo dejo anotado.', senal: 'canal' },
      { dice: 'Quiero pagar, ¿cómo hago?', di: 'Qué bueno. Son {valor_total}. Te mando ya por WhatsApp cómo hacerlo, paso a paso. ¿Lo haces ahora, mientras hablamos?', senal: 'quiere' },
      { dice: 'Solo puedo una parte', di: 'Sirve. Con eso debes menos y el recargo corre sobre menos. ¿De cuánto y a qué hora la haces?', senal: 'quiere' },
      { dice: 'Tuve un problema en la casa o de salud', di: 'Lo siento mucho. No tienes que contarme más. ¿Te sirve que te llame en unos días, o prefieres dejar una fecha?', senal: 'sin_plata' },
      { dice: 'Ese crédito no es mío', di: 'Entiendo. No te voy a insistir: lo reviso y te contestamos por escrito. ¿A qué correo o número te respondo?', senal: 'reclamo' },
      { dice: 'Se enoja o grita', gesto: true, di: 'Entiendo la molestia. No es mi intención incomodarte. ¿Prefieres que lo hablemos otro día o por escrito?', senal: 'canal' }
    ]
  };

  /* Lo que la pantalla aconseja no hacer, el sistema no lo ofrece. Sin esto, a quien
     acababa de decir «no tengo» le salía de segundo un «ciérralo hoy con todo». */
  function lleva(m, L) { return L.some(function (k) { return m.llaves.indexOf(k) >= 0; }); }
  var DEL_TOTAL = ['valor_total', 'monto_pendiente'];
  var CHOCA = {
    recargo: function (m) { return lleva(m, ['recargo_diario', 'valor_recargo', 'valor_manana']); },
    /* Preguntarle a qué hora paga todo también es pedirle todo. Recordarle la fecha, no. */
    total: function (m) { return ['pago', 'compromiso', 'respuesta'].indexOf(m.objetivo) >= 0 && lleva(m, DEL_TOTAL); },
    cobro: function (m) { return m.objetivo === 'pago'; },
    rebaja: function (m) { return /conversar|rebaja|descuento/i.test(m.texto); },
    otra_fecha: function (m) { return m.objetivo === 'compromiso' && lleva(m, DEL_TOTAL); },
    primera_vez: function (m) { return /se te pas[oó]|se le pasa|es normal/i.test(m.texto); },
    oferta: function (m) { return lleva(m, ['valor_prorroga']); }
  };
  /** ¿Ese mensaje hace lo que con este perfil, o en esta situación, se aconseja evitar? */
  function choca(m, perfil, situacion) {
    return [PERFILES[perfil], SITUACIONES[situacion]].some(function (x) { return !!(x && x.no && CHOCA[x.no](m)); });
  }

  /* --------------------------------------------------- la lista, una sola vez */
  var LETRAS = 'abcdefghij';
  var TODOS = [];
  /* A quien no tiene cuenta en la app no se le puede decir «paga en la app» ni «entra a
     tugarantia.net»: no vería nada. Se mira en el texto, y no en una marca que alguien
     olvide poner. «Nuestra página» es otra cosa: esa la abre cualquiera. */
  function pideApp(t) { return /\bapp\b|aplicaci[oó]n|«Pagar crédito»|tugarantia\.net/.test(t) && !/nuestra página/.test(t); }
  function meter(canal, etapa, situacion, lista, perfil) {
    lista.forEach(function (m, i) {
      if (!m) return;
      TODOS.push({ id: [canal === 'whatsapp' ? 'wa' : canal, etapa, situacion, LETRAS[i]].join('.'),
        canal: canal, etapa: etapa, situacion: situacion, principio: m[0], objetivo: m[1], texto: m[2],
        si: m[3] || '', app: canal !== 'app' && pideApp(m[2]), perfil: perfil || '', llaves: llavesDe(m[2]) });
    });
  }
  ETAPAS.forEach(function (e) {
    Object.keys(SITUACIONES).forEach(function (s) {
      meter('whatsapp', e.id, s, WA[e.id][s] || []);
      if (SMS[e.id][s]) meter('sms', e.id, s, SMS[e.id][s]);
    });
    /* La voz y el aviso no se parten por situación: abren la conversación. */
    meter('voz', e.id, 'inicio', VOZ[e.id]);
    meter('app', e.id, 'inicio', APP[e.id]);
  });
  Object.keys(WA_SIEMPRE).forEach(function (s) { meter('whatsapp', '*', s, WA_SIEMPRE[s]); });
  meter('sms', '*', 'gracias', SMS_GRACIAS);
  meter('app', '*', 'gracias', APP_GRACIAS);
  meter('sms', '*', 'quedo', SMS_QUEDO);
  meter('voz', '*', 'quedo', VOZ_QUEDO);
  meter('app', '*', 'quedo', APP_QUEDO);
  Object.keys(POR_PERFIL).forEach(function (p) {
    POR_PERFIL[p].forEach(function (m, i) {
      if (!m) return;
      TODOS.push({ id: ['wa', 'perfil', p, LETRAS[i]].join('.'), canal: 'whatsapp', etapa: m[5] || 'mora', situacion: m[2],
        principio: m[0], objetivo: m[1], texto: m[3], si: m[4] || '', app: pideApp(m[3]), perfil: p, llaves: llavesDe(m[3]) });
    });
  });
  var POR_ID = {};
  TODOS.forEach(function (m) { POR_ID[m.id] = m; });

  /** ¿Ese mensaje sirve en esa etapa? */
  function sirveEn(m, etapa) {
    if (m.etapa === etapa || m.etapa === '*' || m.etapa === 'todas') return true;
    if (m.etapa === 'mora') return etapa !== 'antes' && etapa !== 'hoy';
    return false;
  }
  /**
   * Los que se pueden ofrecer: del canal y la etapa, con todos sus datos y con su
   * condición cumplida. `banderas` es {app:true, cierra:true, menos90:true…}.
   */
  function elegibles(o) {
    var b = o.banderas || {};
    return TODOS.filter(function (m) {
      return m.canal === o.canal && sirveEn(m, o.etapa) && (!m.si || b[m.si] === true) && (!m.app || b.app === true) &&
        !faltantes(m.texto, o.datos).length;
    });
  }
  /** «Se comprometió y no cumplió · Compromiso», para la historia de cada cliente. */
  function nombreDe(id) {
    var m = POR_ID[id]; if (!m) return '';
    return SITUACIONES[m.situacion].et + ' · ' + PRINCIPIOS[m.principio].et;
  }

  return { ETAPAS: ETAPAS, etapaDe: etapaDe, PRINCIPIOS: PRINCIPIOS, OBJETIVOS: OBJETIVOS, SITUACIONES: SITUACIONES,
    CANALES: CANALES, PERFILES: PERFILES, LLAMADA: LLAMADA, LLAVES: LLAVES, ALIAS: ALIAS, TODOS: TODOS,
    porId: function (id) { return POR_ID[id] || null; }, llavesDe: llavesDe, faltantes: faltantes, rellenar: rellenar,
    pideApp: pideApp, choca: choca, sirveEn: sirveEn, elegibles: elegibles, nombreDe: nombreDe };
});
