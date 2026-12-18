/* ===========================================================================
 * LA ESTRATEGIA Y EL MENSAJE PROPIO
 *
 * Joan lo pidió el 16-sep-2026: «dandome la opcion de seleccionar a mis
 * clientes segun mi estrategia» y «mensajes personalizados».
 *
 * LA REGLA QUE NO SE NEGOCIA, y es lo primero que se prueba: una estrategia
 * ELIGE ENTRE los que la lista ya trae. No puede agregar a nadie, ni darle
 * casilla a quien va sin ella (acuerdo de pago, «respondió SALIR», sin celular).
 * Y eso no es una promesa escrita en un comentario: es una consecuencia de DÓNDE
 * corre el filtro — después de armarTanda y sobre lo que ella devuelve, así que
 * solo puede quitar.
 *
 * 18-dic-2026 — hasta ese día decía «entre los que la Ley 2300 ya dejó pasar»:
 * a quien se le había escrito en la semana no se le podía agregar. Esos topes
 * ya no están en el CRM (informa, y quien cobra decide); esa persona hoy tiene
 * su casilla, y las pruebas de abajo lo cuidan.
 *
 * DOS COSAS QUE SE MIDIERON ANTES DE CONSTRUIR:
 *   · armarTanda se queda con UN caso por persona, el de corte más antiguo. Un
 *     socio con un crédito en mora de agosto y otro que vence hoy conserva el de
 *     agosto, así que un filtro que mirara `caso.credito` lo haría desaparecer
 *     de «vencen hoy». Por eso las estrategias preguntan por la PERSONA.
 *   · `plantillas` REEMPLAZABA el mapa entero de nueve textos, y el respaldo es
 *     `pSMS[clave] || pSMS.venceHoy`: un mapa a medias le mandaba al cliente la
 *     palabra «undefined» pegada al aviso de salida. Y se paga.
 * ========================================================================= */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { abrirPanel } = require('./banco-panel.js');
const E = require('../app/cobranza-envio.js');
const T = require('../panel/tanda.js');
const RELOJ = require('./reloj.js');

/* 17-sep-2026 — LA HORA SE PASA. Todo este archivo abre la pestaña de Cobranzas,
   y esa pestaña estaba detrás de la reja de la Ley 2300: de noche, los domingos y
   los sábados por la tarde la lista salía VACÍA y estas pruebas acusaban al CRM
   de perder gente que estaba excluyendo bien. Se corría a las 07:38 y daba
   verde; a las 23:30 daba diez fallos. El porqué largo está en reloj.js.
   18-dic-2026 — la pestaña ya no mira la hora. El momento se sigue pasando
   porque de él cuelgan «hoy», «ayer» y los vencimientos de cada escenario. */
const HOY = RELOJ.HOY;
const socio = (id, n, tel) => ({ id, numero: Number(id.slice(1)), nombre: n, cedula: id,
                                 telefono: tel, whatsappIgual: true, gestiones: [] });

/* Ayer. Escrita como «hace un día» y no como '2026-09-14' porque una fecha a
   mano es el segundo cronómetro de esta suite: sirve para decir «ya lo
   contactaron esta semana» solo mientras el calendario no se aleje de ella. */
const AYER = RELOJ.haceDias(1);

function panel(socios, prestamos) {
  const P = abrirPanel({ ahora: RELOJ.MOMENTO });
  P.cargarCartera({ socios, prestamos, config: { pin: '1234', whatsapp: '3009999999' } });
  return P;
}

describe('la estrategia NO puede agregar a nadie (16-sep-2026)', () => {

  test('filtrarCasos solo devuelve gente que ya estaba en la lista', () => {
    /* La garantía de fondo, probada como propiedad: para TODA estrategia, lo que
       sale es un subconjunto de lo que entró.
       MUTANTE QUE CAZA: una estrategia que consulte DB y agregue a alguien. */
    const P = panel(
      [socio('S1', 'Ana', '3001111111'), socio('S2', 'Luis', '3002222222')],
      [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY },
       { id: 'P2', socioId: 'S2', monto: 500000, fechaPago: RELOJ.haceDias(26) }]);

    const ids = P.ev('ESTRATEGIAS.map(function(e){return e.id;}).join("|")').split('|');
    for (const id of ids) {
      const dentro = P.ev('casosDeCobroHoy().length');
      const fuera = P.ev('filtrarCasos(casosDeCobroHoy(), "' + id + '").length');
      assert.ok(fuera <= dentro,
        'la estrategia «' + id + '» devolvió MÁS gente de la que le entregaron: ' +
        fuera + ' de ' + dentro);
      const propios = P.ev('filtrarCasos(casosDeCobroHoy(), "' + id +
        '").every(function(c){ return casosDeCobroHoy().some(function(x){ return x.id===c.id; }); })');
      assert.equal(propios, true,
        'la estrategia «' + id + '» sacó de la nada a alguien que no estaba en la lista');
    }
  });

  test('ninguna estrategia le da casilla a quien no la tiene', () => {
    /* El filtro corre DESPUÉS de armar la lista y solo puede quitar. Se comprueba
       por consecuencia: quien va sin casilla —marcada «respondió SALIR», o sin un
       celular válido— no aparece entre los del envío con ninguna estrategia. */
    const P = panel(
      [Object.assign(socio('S1', 'Ana', '3001111111'), { noSMS: true }), socio('S2', 'Luis', '123')],
      [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY },
       { id: 'P2', socioId: 'S2', monto: 300000, fechaPago: HOY }]);
    P.ev('renderCobranzas()');
    assert.equal(P.ev('_cob.fuera.length'), 2, 'el escenario ya no prueba nada: no van los dos sin casilla');
    const ids = P.ev('ESTRATEGIAS.map(function(e){return e.id;}).join("|")').split('|');
    for (const id of ids) {
      P.ev('elegirEstrategia("' + id + '")');
      assert.equal(P.ev('_cob.filas.length'), 0,
        'con la estrategia «' + id + '» entró al envío alguien que va sin casilla');
      assert.equal(P.ev('filasMarcadas().length'), 0);
    }
  });

  test('a quien se le escribió ayer SÍ le sale su casilla, con cada estrategia que cumple (18-dic-2026)', () => {
    /* Hasta ese día era al revés: «alguien excluido por la Ley 2300 NO aparece
       arriba con ninguna estrategia». */
    const P = panel(
      [Object.assign(socio('S1', 'Ana', '3001111111'), {
        gestiones: [{ fecha: AYER, hora: AYER + 'T10:00:00Z', canal: 'sms', tipo: 'cobro' }] })],
      [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY }]);
    for (const id of ['todos', 'hoy', 'gordos']) {
      P.ev('elegirEstrategia("' + id + '")');
      assert.equal(P.ev('_cob.filas.length'), 1, 'con «' + id + '» Ana se quedó sin casilla por haberle escrito ayer');
      assert.equal(P.ev('filasMarcadas().length'), 1, 'con «' + id + '» su casilla no nace marcada');
    }
    /* Y «Nunca les he escrito» la sigue dejando fuera: ahí sí se le ha escrito. */
    P.ev('elegirEstrategia("nunca")');
    assert.equal(P.ev('_cob.filas.length'), 0);
  });

  test('«vencen hoy» NO pierde a quien debe varios créditos', () => {
    /* Medido: armarTanda conserva el crédito de corte más antiguo. Rosa tiene
       uno que vence hoy y otro del 1 de septiembre; sobrevive el viejo. Mirar
       `caso.credito` la haría desaparecer de esta estrategia.
       MUTANTE QUE CAZA: que la estrategia lea el estado del crédito que
       sobrevivió en vez de los estados de la persona. */
    const P = panel(
      [socio('S3', 'Rosa', '3003333333')],
      [{ id: 'P3', socioId: 'S3', monto: 100000, fechaPago: HOY },
       { id: 'P4', socioId: 'S3', monto: 150000, fechaPago: RELOJ.haceDias(14) }]);

    /* Primero se comprueba que la trampa existe de verdad. */
    const casos = P.ev('casosDeCobroHoy()');
    const sobrevive = P.ev('(function(){var t=TandaTuGarantia.armarTanda(casosDeCobroHoy(),' +
      '{hoy:hoyISO(),horario:{ok:true},tipo:"cobro",grupo:"cobranzas",saltados:[]});' +
      'return t.pendientes[0].fecha_pago;})()');
    assert.notEqual(sobrevive, HOY,
      'el crédito que sobrevive ya es el de hoy: esta prueba dejó de medir la trampa');

    P.ev('elegirEstrategia("hoy")');
    assert.equal(P.ev('_cob.filas.length'), 1,
      'Rosa desapareció de «vencen hoy» aunque sí tiene un crédito que vence hoy');
  });

  test('la pantalla dice cuántos cumplen, y cuántos de ellos van sin casilla', () => {
    /* Un filtro que solo dice cuántos quedaron con casilla deja a Joan preguntándose
       dónde están los demás, y termina rehaciendo la lista a mano por fuera. */
    const P = panel(
      [socio('S1', 'Ana', '3001111111'),
       Object.assign(socio('S2', 'Luis', '3002222222'), { noSMS: true })],
      [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY },
       { id: 'P2', socioId: 'S2', monto: 300000, fechaPago: HOY }]);
    P.ev('elegirEstrategia("hoy")');
    assert.equal(P.ev('_cob.cumplen'), 2, 'no se cuentan los que cumplen la estrategia');
    assert.equal(P.ev('_cob.filas.length'), 1, 'no se separan los que tienen casilla');
    const txt = String(P.elems['estrategiaCob'].innerHTML);
    assert.ok(txt.includes('Cumplen esta estrategia <b>2</b> personas: <b>1</b> con casilla y <b>1</b> sin casilla ' +
      '(acuerdo de pago, «respondió SALIR» o sin celular).'), 'no se dice cuántos cumplen ni qué pasa con el otro: ' + txt.slice(-500));
    /* 2-dic-2026 — decía «Los otros N están abajo, con su motivo», y «abajo» era
       «🚫 Quién no, y por qué», que Joan quitó.
       18-dic-2026 — y después «A los otros N hoy no se les puede escribir»: ya no hay
       a quién no se le pueda. */
    assert.doesNotMatch(txt, /abajo/, 'manda a buscar abajo una tabla que ya no está');
    assert.doesNotMatch(txt, /no se les? puede escribir|🔒|Ley 2300/, 'volvió a decir que a alguien no se le puede escribir');
  });

  test('con los dos con casilla —a uno se le escribió ayer—, solo dice cuántos cumplen', () => {
    const P = panel(
      [socio('S1', 'Ana', '3001111111'),
       Object.assign(socio('S2', 'Luis', '3002222222'), {
         gestiones: [{ fecha: AYER, hora: AYER + 'T10:00:00Z', canal: 'sms', tipo: 'cobro' }] })],
      [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY },
       { id: 'P2', socioId: 'S2', monto: 300000, fechaPago: HOY }]);
    P.ev('elegirEstrategia("hoy")');
    assert.equal(P.ev('_cob.cumplen'), 2);
    assert.equal(P.ev('_cob.filas.length'), 2, 'a Luis se le escribió ayer y se quedó sin casilla');
    const txt = String(P.elems['estrategiaCob'].innerHTML);
    assert.ok(txt.includes('Cumplen esta estrategia <b>2</b> personas.</div>'), txt.slice(-500));
    assert.doesNotMatch(txt, /sin casilla/);
  });

  test('«solo los primeros N» marca N y deja el resto SIN marcar', () => {
    /* No los saca de la lista: solo no los marca. */
    const P = panel(
      [socio('S1', 'Ana', '3001111111'), socio('S2', 'Luis', '3002222222'), socio('S3', 'Rosa', '3003333333')],
      [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY },
       { id: 'P2', socioId: 'S2', monto: 300000, fechaPago: HOY },
       { id: 'P3', socioId: 'S3', monto: 400000, fechaPago: HOY }]);
    P.ev('renderCobranzas()');
    assert.equal(P.ev('_cob.filas.length'), 3);
    P.ev('soloLosPrimeros(2)');
    assert.equal(P.ev('filasMarcadas().length'), 2, 'no marcó exactamente los primeros dos');
    assert.equal(P.ev('_cob.filas.length'), 3,
      'los que no se marcaron desaparecieron de la lista: tienen que seguir visibles');
  });
});

describe('lo que Joan lee en la pantalla (16-sep-2026)', () => {

  test('la tabla nombra la plantilla en cristiano, no con su clave', () => {
    /* Las claves de los SMS viven en cobranza-envio.js y PLANTILLAS_DEF —que es
       el mapa de WhatsApp— no las conoce, así que la tabla pintaba «variasMora».
       MUTANTE QUE CAZA: quitar NOMBRE_SMS y volver a caer en la clave cruda. */
    const P = panel([socio('S1', 'Ana', '3001111111')],
                    [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY },
                     { id: 'P2', socioId: 'S1', monto: 100000, fechaPago: HOY }]);
    P.ev('renderCobranzas()');
    const html = String(P.elems['tblCobranzas'].innerHTML);
    assert.doesNotMatch(html, /variasHoy|variasMora|moraTemprana/,
      'la tabla le enseña a Joan el nombre interno de la plantilla');
    assert.match(html, /Varios cr[eé]ditos/,
      'no se nombra la plantilla de quien debe varios créditos');
  });
});

describe('el mensaje propio (16-sep-2026)', () => {

  test('una plantilla A MEDIAS no le manda «undefined» al cliente', () => {
    /* Era el código vivo hasta hoy: `plantillas` reemplazaba el mapa entero de
       nueve textos, y el respaldo `pSMS[clave] || pSMS.venceHoy` fallaba también,
       así que salía literalmente «undefined Responde SALIR…». Y se paga.
       MUTANTE QUE CAZA: volver a `(o.plantillas && o.plantillas.sms) || SMS`. */
    const caso = { id: 'C1', socioId: 'S1', telefono: '3001234567', nombre: 'Ana',
                   saldo: 120000, saldo_total: 300000, cuantos: 2, fecha_pago: RELOJ.haceDias(-5) };
    const f = E.filasDeEnvio([caso], { plantillas: { sms: { mora: 'X {saldo}' } } }).filas[0];
    assert.ok(f, 'no se armó la fila');
    assert.doesNotMatch(f.mensaje_sms, /undefined/,
      'al cliente le llega la palabra «undefined», y ese SMS se paga: «' + f.mensaje_sms + '»');
  });

  test('un texto propio vacío devuelve el de la casa, no un mensaje en blanco', () => {
    const caso = { id: 'C1', socioId: 'S1', telefono: '3001234567', nombre: 'Ana',
                   saldo: 120000, fecha_pago: HOY };
    const f = E.filasDeEnvio([caso], { plantillas: { sms: { venceHoy: '   ' } } }).filas[0];
    assert.ok(f.mensaje_sms.length > 20, 'un texto vacío dejó al cliente sin mensaje');
  });

  test('el aviso de salida se pega SIEMPRE, también con texto propio', () => {
    /* En Colombia no es cortesía: es condición para poder mandar el mensaje.
       MUTANTE QUE CAZA: dejar que el texto propio se entregue ya armado y se
       salte SALIDA_SMS. */
    const caso = { id: 'C1', socioId: 'S1', telefono: '3001234567', nombre: 'Ana',
                   saldo: 120000, fecha_pago: HOY };
    const f = E.filasDeEnvio([caso], { plantillas: { sms: { venceHoy: 'Pague hoy {saldo}' } } }).filas[0];
    assert.match(f.mensaje_sms, /SALIR/, 'el mensaje propio salió sin la forma de darse de baja');
  });

  test('la vista previa enseña lo que SALE, no lo que Joan tecleó', () => {
    /* filasDeEnvio pasa el SMS por sinTildes, que borra tildes y emoji ANTES de
       medir. Enseñar el borrador le mentiría sobre lo que lee el cliente y sobre
       lo que cuesta.
       MUTANTE QUE CAZA: medir y mostrar el borrador. */
    const P = panel([socio('S1', 'Ana', '3001111111')],
                    [{ id: 'P1', socioId: 'S1', monto: 180000, fechaPago: HOY }]);
    P.ev('editorMensajes()');
    P.ev('document.getElementById=(function(o){return function(id){' +
         ' if(id==="pm_venceHoy") return {value:"\\u00a1P\\u00e1gueme hoy {saldo} \\ud83d\\ude4f"};' +
         ' return o(id); };})(document.getElementById)');
    P.ev('previaMensaje("venceHoy")');
    const pv = String(P.elems['pv_venceHoy'].innerHTML);
    assert.match(pv, /Al cliente le llega/, 'no se enseña lo que sale');
    assert.doesNotMatch(pv, /águeme/,
      'la vista previa enseña el borrador con tildes, y al cliente le llega sin ellas');
    assert.match(pv, /tildes/i, 'no se avisa que se quitaron las tildes');
  });

  test('y el CONTADOR mide lo limpio, no el borrador', () => {
    /* La mitad cara del punto anterior, y la que se escapó en el primer intento:
       mirar solo el texto mostrado deja pasar un contador que mida el borrador.
       Un texto de ~100 caracteres CON una tilde es UCS-2 y se parte en dos (70
       por pedazo); el mismo texto ya limpio es GSM-7 y cabe en uno. Medir el
       borrador le diría a Joan que paga el doble de lo que paga — y el día que
       sea al revés, le escondería el costo.
       MUTANTE QUE CAZA: `E.pedazosSMS(borrador)` en vez de `E.pedazosSMS(sale)`. */
    const largo = 'Buenos dias {nombre}, le recordamos con mucho carinio que su pago de {saldo} ' +
                  'esta pendiente el dia de hoy, gracias.';
    const conTilde = largo.replace('carinio', 'cariño').replace('dias', 'días');

    /* Primero: que el caso de verdad separe los dos alfabetos. */
    assert.equal(E.pedazosSMS(conTilde).alfabeto, 'UCS-2');
    assert.ok(E.pedazosSMS(conTilde).pedazos > E.pedazosSMS(E.sinTildes(conTilde)).pedazos,
      'este texto ya no cuesta distinto con tildes: hay que rehacer la prueba');

    const P = panel([], []);
    P.ev('editorMensajes()');
    P.ev('document.getElementById=(function(o){return function(id){' +
         ' if(id==="pm_venceHoy") return {value:' + JSON.stringify(conTilde) + '};' +
         ' return o(id); };})(document.getElementById)');
    P.ev('previaMensaje("venceHoy")');
    const pv = String(P.elems['pv_venceHoy'].innerHTML);

    /* Lo que sale de verdad, para comparar contra lo que la pantalla dice. */
    const caso = { id: 'X', socioId: 'X', telefono: '3001234567', nombre: 'Maria Rodriguez',
                   saldo: 180000, saldo_total: 180000, cuantos: 1, fecha_pago: HOY };
    const real = E.pedazosSMS(E.filasDeEnvio([caso], { plantillas: { sms: { venceHoy: conTilde } } }).filas[0].mensaje_sms);

    assert.match(pv, new RegExp('\\b' + real.caracteres + ' caracteres'),
      'la pantalla no cuenta los caracteres del mensaje que de verdad sale');
    assert.match(pv, real.pedazos === 1 ? /<b>1 mensaje<\/b>/ : new RegExp('>' + real.pedazos + ' mensajes'),
      'la pantalla le dice a Joan un precio distinto del que va a pagar');
  });

  test('el mensaje de quien debe VARIOS exige decir cuántos', () => {
    /* Va UN mensaje por persona. Si a quien debe tres créditos se le
       escribe de uno solo, paga ese, cree que quedó al día, y a la semana recibe
       otro cobro que no entiende.
       MUTANTE QUE CAZA: quitar la validación de {cuantos}. */
    const P = panel([], []);
    P.ev('editorMensajes()');
    P.ev('document.getElementById=(function(o){return function(id){' +
         ' if(id==="pm_variasHoy") return {value:"Hola {nombre}, debes {saldo}"};' +
         ' return o(id); };})(document.getElementById)');
    P.ev('guardarMensajes()');
    assert.ok(!P.ev('DB.config.plantillasSMS'),
      'se guardó un mensaje para quien debe varios créditos que no dice cuántos son');
    assert.match(String(P.ev('(window._avisos||[]).join(" ")')), /\{cuantos\}/);
  });

  test('con {cuantos} sí guarda, y sale en el mensaje', () => {
    const P = panel([], []);
    P.ev('editorMensajes()');
    P.ev('document.getElementById=(function(o){return function(id){' +
         ' if(id==="pm_variasHoy") return {value:"Hola {nombre}, tus {cuantos} creditos suman {saldo}"};' +
         ' return o(id); };})(document.getElementById)');
    P.ev('guardarMensajes()');
    assert.ok(P.ev('DB.config.plantillasSMS && DB.config.plantillasSMS.variasHoy'),
      'no se guardó un mensaje que sí cumple');

    const caso = { id: 'C1', socioId: 'S1', telefono: '3001234567', nombre: 'Ana',
                   saldo: 100000, saldo_total: 300000, cuantos: 3, fecha_pago: HOY };
    const f = E.filasDeEnvio([caso], { plantillas: { sms: { variasHoy: 'Hola {nombre}, tus {cuantos} creditos suman {saldo}' } } }).filas[0];
    assert.match(f.mensaje_sms, /tus 3 creditos/, 'el mensaje no dice cuántos créditos debe');
  });
});

/* 2-dic-2026 — EN PLURAL TAMBIÉN. La prueba de arriba tiene UNO solo sin casilla;
   ésta mira la frase con dos. Las dos decían «abajo, con su motivo», y «abajo»
   era «🚫 Quién no, y por qué», que Joan quitó.
   18-dic-2026 — y después, «A los otros 2 hoy no se les puede escribir». */
describe('sin «Quién no, y por qué», la estrategia no manda a buscar abajo', () => {
  test('con dos sin casilla, dice cuántos tienen casilla y cuántos no', () => {
    const P = panel(
      [socio('S1', 'Ana', '3001111111'),
       Object.assign(socio('S2', 'Luis', '3002222222'), { noSMS: true }),
       socio('S3', 'Rosa', '123')],
      [{ id: 'P1', socioId: 'S1', monto: 200000, fechaPago: HOY },
       { id: 'P2', socioId: 'S2', monto: 300000, fechaPago: HOY },
       { id: 'P3', socioId: 'S3', monto: 400000, fechaPago: HOY }]);
    P.ev('elegirEstrategia("hoy")');
    const txt = String(P.elems['estrategiaCob'].innerHTML);
    assert.ok(txt.includes('Cumplen esta estrategia <b>3</b> personas: <b>1</b> con casilla y <b>2</b> sin casilla ' +
      '(acuerdo de pago, «respondió SALIR» o sin celular).'), 'no dice qué pasa con los otros dos: ' + txt.slice(-500));
    assert.doesNotMatch(txt, /abajo/, 'manda a buscar abajo una tabla que ya no está');
    assert.doesNotMatch(txt, /no se les puede escribir/);
  });
});
