/* ===========================================================================
 * NUBE — la cartera de Joan deja de vivir en un solo computador.
 * 11 de agosto de 2026.
 *
 * EL PROBLEMA, EN UNA LÍNEA: la base entera del Panel vive en
 * localStorage['joan_socios_v1'], que es del NAVEGADOR DE ESA MÁQUINA. Joan
 * abre crm.html en el celular, en la calle, y ve una cartera vacía. No es un
 * bug de pantalla: ahí de verdad no hay nada.
 *
 * Este archivo es la única puerta entre esa base y Supabase. Hace dos cosas y
 * ninguna más:
 *
 *   1. PARTE PURA — calcular qué cambió, qué hay que mandar, qué llegó y cómo
 *      se junta con lo que ya había. Sin red, sin localStorage, sin mutar nada
 *      de lo que recibe. Es la parte que se prueba con `node --test`, y es
 *      donde está el riesgo de verdad: acá se decide si un cobro del martes se
 *      pierde o no.
 *   2. PARTE CON RED — hablar con Supabase por fetch a pelo (sin SDK) y
 *      guardar en el navegador la caché, la cola de salida y la sesión.
 *
 * LO QUE ESTE ARCHIVO NO HACE, Y NO PUEDE HACER:
 *   · No calcula cupo, garantía, liquidación, mora, niveles ni códigos. Eso lo
 *     hacen MotorReglas y PuenteTuGarantia, y son la única verdad. Este
 *     proyecto ya tuvo doce copias de la misma cuenta contestando distinto; no
 *     se agrega la trece.
 *   · No escribe NUNCA en localStorage['joan_socios_v1']. En el computador,
 *     crm.html, subir.html y espejo.html comparten origen: una sola línea
 *     descuidada acá le pisa a Joan la cartera de verdad. Por eso la caché del
 *     celular vive en 'joan_panel_espejo' y la cola en 'joan_panel_cola'.
 *   · No sube fotos. Ver sinFotos() más abajo: pesan en base64 y la selfie es
 *     dato biométrico (Ley 1581, art. 5). En la interfaz se DICE que se quedan
 *     en el computador; no se calla.
 *
 * EL MODELO MENTAL, PARA EL QUE VENGA DETRÁS. Tres cosas distintas que es fácil
 * confundir:
 *
 *     db      lo que el Panel tiene HOY en este aparato (la forma de cargar()).
 *     espejo  lo ÚLTIMO QUE SABEMOS que está en la nube: por cada fila, su
 *             revisión y el JSON exacto que se subió. Sirve para dos cosas:
 *             calcular el diff (qué cambió de verdad) y saber contra qué
 *             revisión estamos escribiendo.
 *     cola    lo que se hizo en la calle y TODAVÍA NO SUBIÓ. Vive en el disco
 *             del navegador desde el mismo momento en que se hace la acción,
 *             así que sobrevive a quedarse sin señal y a que se cierre la
 *             pestaña. Se vacía fila por fila, solo cuando el servidor
 *             confirma esa fila.
 *
 * Y la regla que ordena todo: NADA SE BORRA DE LA COLA SIN CONFIRMACIÓN DEL
 * SERVIDOR, y cuando hay choque se guardan LAS DOS VERSIONES antes de
 * preguntarle nada a nadie.
 * ===========================================================================*/
/* 23-oct-2026 — LA FIRMA DE LLEGADA. Las páginas piden este archivo con la
   versión en la dirección (…?v=139) y, antes de arrancar su bloque grande,
   miran que haya firmado aquí. Sin la firma, lo que corrió no es este archivo:
   no llegó, o el service worker contestó otra cosa (el v138, sin señal,
   contesta index.html a lo que no guardó), o una caché dio el de antes, que
   no tiene esta línea. Entonces la página dice que se recargue en vez de
   escribir con piezas de dos versiones.
   Va PRIMERO a propósito: firma que llegó ESTE archivo. Si más abajo algo
   revienta en algún teléfono, eso no es mezclar versiones, y la página sigue
   como siempre (cada una se protege sola sin el módulo); con la firma al
   final, ese teléfono quedaría frenado en «recarga» para siempre. En Node no
   hay document y no hace nada. Ver «¿LLEGÓ LO QUE PEDÍ?» en las páginas y la
   nota de v139 en sw.js. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.NubeTuGarantia = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* =========================================================================
   * CONSTANTES Y LLAVES DE DISCO
   * =======================================================================*/

  /* La conexión con Supabase YA existe en el Panel y se llama así. Se reusa a
     propósito: si nube.js abriera su propia llave, Joan tendría que escribir la
     URL y la llave anónima dos veces y un día no coincidirían.
     OJO: el campo `clave` de ese objeto es de la sincronización vieja con los
     socios (crm.html la manda en cada rpc de invitaciones y registros). Acá NO
     se toca ni se borra — guardarConfig lo conserva. */
  var LLAVE_CONFIG = 'joan_socios_sb';
  var LLAVE_SESION = 'joan_panel_sesion';
  var LLAVE_ESPEJO = 'joan_panel_espejo';
  var LLAVE_COLA = 'joan_panel_cola';
  var LLAVE_CHOQUES = 'joan_panel_choques';
  /* Esta constante NO se usa para escribir. Está acá escrita una sola vez para
     que quede negro sobre blanco de qué llave hay que mantenerse lejos. */
  var LLAVE_PANEL_PROHIBIDA_DE_ESCRIBIR = 'joan_socios_v1';

  /* Las tres tablas de filas. `creditos` en la nube es `prestamos` en el db del
     Panel: el nombre viejo se queda en el disco de Joan y el nuevo en el
     servidor, y la traducción vive acá, en un solo sitio. */
  var TABLAS = ['socios', 'creditos', 'respaldados'];
  var CAMPO_DB = { socios: 'socios', creditos: 'prestamos', respaldados: 'respaldados' };

  /* Todo lo que no es una fila con id viaja como "ajuste": un jsonb por clave.
     Son pocos y no cambian casi nunca, así que no vale la pena darles tabla. */
  var CLAVES_AJUSTES = ['config', 'plantillas', 'papelera', 'papeleraSocios', 'invitaciones',
    /* 9-sep-2026 — el equipo, sus asignaciones, los prospectos cargados de una
       base y los actos de comisión que escribe Joan. No tienen tabla propia
       porque no la necesitan: son listas, y una lista entera cabe de sobra en
       un jsonb (224 prospectos son ~18 KB). */
    /* 10-sep-2026 — las gestiones que escriben los asesores desde su celular.
       Joan se las trae de la nube y viven acá para que su computador y su
       celular vean lo mismo. */
    /* 16-sep-2026 — los numeros de WhatsApp de Joan, en su PROPIA clave y no
       dentro de `config`. Medido: `config` esta aca pero NO en LISTAS_DE_AJUSTES,
       y fusionarAjuste devuelve el ajuste entrante ENTERO cuando la clave no
       tiene identidad — o sea que el aparato que suba de segundo le borra la
       lista al primero, sin choque y sin aviso. Justo la lista que existe para
       probar desde que numero se contacto a cada quien. */
    'equipo', 'asignaciones', 'prospectos', 'bases', 'actosComision', 'gestiones',
    'misNumeros'];
  /* La papelera guarda fichas y créditos borrados ENTEROS (con cédula, teléfono
     y todo). legal/privacidad.html promete que lo borrado se borra: subirla a un
     servidor es exactamente lo contrario. Por eso subir.html ofrece la casilla
     "no subir la papelera" MARCADA por defecto y pasa estas claves. */
  var CLAVES_AJUSTES_SIN_PAPELERA = ['config', 'plantillas', 'invitaciones',
    'equipo', 'asignaciones', 'prospectos', 'bases', 'actosComision', 'gestiones',
    'misNumeros'];

  /* Los campos que llevan una imagen en base64. Los cuatro primeros son del
     socio; el quinto, `foto`, va dentro de cada comprobante del crédito. */
  var CAMPOS_FOTO = ['cedulaFrenteFoto', 'cedulaReversoFoto', 'selfieFoto', 'cedulaFoto'];
  /* 4-nov-2026 — LOS QUE NO SON UNA FOTO: UN PUNTERO O UNA MARCA. Lo que hay en uno
     de esos campos es una de cuatro cosas:
       data:image/…        la foto de verdad, tomada con la cámara de Joan. No viaja.
       foto:reg:<cel>/<t>  el puntero (crm.html, «EL TOKEN DE UNA FOTO»): la foto está
                           en la nube del registro. Viaja, porque no es una foto.
       foto:otro-aparato   lo que viaja en lugar de una foto de verdad.
       foto:se-perdio      lo que queda en el disco cuando el navegador se llenó.
     Por qué tiene que viajar ALGO: la garantía por datos (motor.js, hayDato) solo
     mira si el campo tiene contenido. Medido el 3-nov: 56.000 de cupo en el
     computador y 18.000 en el Panel del bolsillo con la misma ficha.
     Y por qué dos marcas: guardarSinFotos corre en el aparato que la acaba de
     perder, y ahí «vive en el aparato donde se tomó» lo mandaría a buscarla
     adonde ya no está.
     La regla de abajo no se conforma con el prefijo: «foto:» más una imagen pasaría
     por puntero, y lo que no sube a la nube no sube ni por un descuido. */
  var MARCA_OTRO_APARATO = 'foto:otro-aparato';
  var MARCA_SE_PERDIO = 'foto:se-perdio';
  function esPunteroDeFoto(v) { return typeof v === 'string' && /^foto:[A-Za-z0-9:\/_.-]{1,80}$/.test(v); }
  function esMarcaDeFoto(v) { return v === MARCA_OTRO_APARATO || v === MARCA_SE_PERDIO; }
  /* Cuánto dice lo que hay en el campo: una foto, dónde está, que existe en otra
     parte, que se perdió, nada. Lo usa fusionarFila para quedarse con lo que más dice. */
  function rangoDeFoto(v) {
    if (!conContenido(v)) return 0;
    if (v === MARCA_SE_PERDIO) return 1;
    if (v === MARCA_OTRO_APARATO) return 2;
    return esPunteroDeFoto(v) ? 3 : 4;
  }
  /* 9-nov-2026 — UNA FOTO SOLTADA AL DESHACER UN CRUCE NO VUELVE (revisión de plata-e1).
     «Queda lo que más dice» no distingue «nunca la tuve» de «la solté»: Joan deshacía un
     cruce equivocado (crm.html, deshacerCruce, «se sueltan las fotos de ese registro»), y
     si el celular había tocado esa ficha desde el último ☁ Subir, al juntarlas el puntero
     de la otra persona volvía solo, con su selfie y con cupo de más (38.000 en vez de
     20.000), aunque el cruce siguiera marcado deshecho. Con main no pasaba: el puntero
     nunca salía del computador.
     Lo que ya sabe soltarla está en la ficha: el cruce deshecho, que viaja como hecho
     fechado y se junta (`cruces`, con `deshecho` completado desde cualquier lado). Un
     puntero foto:reg:<cel>/… se suelta si hay un cruce deshecho con ese celular y ninguno
     vivo: si Joan lo vuelve a cruzar, el cruce nuevo lo deja. Devuelve la pregunta, para
     fusionarFila y devolverFotos. */
  function fotoSoltadaPorCruces(listas) {
    var estado = {};
    lista(listas).forEach(function (l) {
      lista(l).forEach(function (c) {
        if (!c || typeof c !== 'object') return;
        var cel = texto(c.celular).replace(/\D/g, '').slice(-10);
        if (!cel) return;
        var id = identidad(c, LISTAS_SOCIO.cruces);
        var e = estado[id] || (estado[id] = { cel: cel, deshecho: false });
        if (c.deshecho) e.deshecho = true;
      });
    });
    var deshecho = {}, vivo = {};
    Object.keys(estado).forEach(function (id) {
      if (estado[id].deshecho) deshecho[estado[id].cel] = true; else vivo[estado[id].cel] = true;
    });
    return function (v) {
      var m = /^foto:reg:(\d+)\//.exec(texto(v));
      if (!m) return false;
      var cel = m[1].slice(-10);
      return !!deshecho[cel] && !vivo[cel];
    };
  }

  /* ---------------------------------------------- las listas que SOLO SUMAN --
     Estas listas nunca se editan ni se reordenan: solo se les agrega al final.
     Por eso son las únicas que se pueden fusionar sin preguntarle a nadie —
     juntar dos versiones no puede perder nada ni inventar nada.
     La identidad de un elemento es la concatenación de los campos que van acá,
     y salen de cómo los escribe crm.html:
       gestiones     {fecha, canal, plantilla}                (crm.html:1673)
                     {…, hora, tipo, grupo, origen}           (espejo.html, la tanda)
       comprobantes  {fecha, tipo, monto, foto}               (crm.html:2082)
       prorrogas     {fecha, ciclo, monto, mora, ...}         (crm.html:2247)
       abonosCapital {fecha, monto, ciclo|cuotaPlan, ...}     (crm.html:2325,2367)
       abonos        {fecha, monto}                           (esquema viejo)
       condonaciones {fecha, costo, mora, motivo, quien}      (espejo.html cobrar;
                     desde el 2-sep-2026 también crm.html —pagarTotal,
                     registrarProrroga y cumplirAcuerdo— con `sobre:'prorroga'`
                     cuando el perdón fue al prorrogar; `sobre` queda FUERA de
                     la identidad, como `motivo` y `quien`; desde el 22-oct-2026
                     también {id, capital, sobre:'pacto', para} cuando Joan
                     perdona capital al pactar el próximo pago: ese perdón es
                     del PACTO y no de la lista —se cuenta desde su plan, y no
                     entra a una fila que no conserva su pacto, ver «EL PAGO
                     ACORDADO VIAJA ENTERO CON SU LADO» en fusionarFila);
                     desde el 30-oct-2026 también {id, capital, sobre:'cierre'}
                     cuando Joan cierra el crédito con «Se lo perdoné» por
                     menos de lo que debía (puente.cierreConPerdon): mora,
                     costo y CAPITAL perdonados, cada uno en su campo. La
                     parte de capital es pérdida de Joan y se conserva como
                     cualquier perdón —`capital` e `id` están en la identidad—;
                     la cuenta la lee el puente atada a su cierre
                     (`capitalPerdido` del crédito, un campo pisable), y la
                     condonación de un cierre con cuotas viaja con su plan
                     (ver «EL CIERRE CON PERDÓN VIAJA CON SU PLAN»)

     14-ago-2026 — POR QUÉ LOS DESCUENTOS SON UNA LISTA Y NO UN CAMPO.
     Un descuento perdonado es un HECHO fechado, igual que una prórroga: pasó, y
     no se deshace porque el otro aparato tenga una versión de la ficha sin él.
     Si viviera en un campo suelto (`condonado`), la fusión lo trataría como
     pisable y «mandar lo mío encima» borraría el descuento que Joan registró en
     el computador — plata perdonada que desaparece de los libros sin que nadie
     se entere, que es exactamente el defecto que este archivo vino a evitar.
     Como lista, los dos se conservan y la suma de la quincena sigue cuadrando.
     La identidad NO incluye `motivo` ni `quien`: el mismo perdón anotado desde
     el celular y desde el computador es UN solo hecho aunque el texto del motivo
     se haya escrito distinto, y meterlo en la identidad lo duplicaría.
     `foto` queda FUERA de la identidad de un comprobante a propósito: el
     comprobante que subió sin foto y el mismo con foto son el mismo hecho, y si
     la foto entrara en la identidad se duplicarían al fusionar.

     14-ago-2026 — LA GESTIÓN DE LA TANDA TRAE CUATRO CAMPOS MÁS Y NINGUNO ENTRA
     EN LA IDENTIDAD, POR LA MISMA RAZÓN QUE LA FOTO.
     La tanda (panel/tanda.js, sección «Tanda» de espejo.html) escribe además
     `hora` (la hora real del contacto, que la Ley 2300 obliga a poder probar y
     que crm.html no guarda), `tipo` ('cobro'|'servicio'), `grupo` y `origen`.
     Si cualquiera de ellos entrara en la identidad, el MISMO contacto anotado
     desde el celular y desde el computador serían dos gestiones distintas, y el
     tope de la Ley 2300 —que se cuenta sobre esta lista— contaría dos contactos
     donde hubo uno. El tope quedaría más apretado de lo que la ley pide: no es
     ilegal, pero le bloquea clientes a Joan sin motivo y le enseña a
     desconfiar del aviso, que es como se termina saltando el que sí importa.

     EL «HECHO» DE LA TANDA ES ESTA MISMA LISTA, NO UN REGISTRO NUEVO.
     Se decidió así justamente porque las gestiones SOLO SUMAN: un choque entre
     el computador y el celular no puede borrar un «ya lo contacté». Si la tanda
     llevara su propio marcador de avance en un campo pisable, «mandar lo mío
     encima» lo borraría y la tanda volvería a ofrecer a alguien al que Joan ya
     le escribió — o sea, un segundo contacto el mismo día, que es exactamente
     lo que el artículo 3 prohíbe. La sincronización es, acá, parte del
     cumplimiento legal. */
  var LISTAS_SOCIO = {
    gestiones: ['fecha', 'canal', 'plantilla'],
    /* 9-sep-2026 — EL CRUCE ES UN HECHO, NO UN CAMPO. Cuando Joan junta un
       registro con una ficha vieja, lo que se guarda no es «le rellené la
       cédula»: es «el 9-sep crucé el registro 77 con este cliente, y tomé estos
       campos». Guardarlo como campos sueltos habría dejado la fusión sin manera
       de saber cuál lado es el nuevo — y fusionarFila copia sin preguntar
       justo lo que está vacío de un lado, que es exactamente lo que el cruce
       llena. Como hecho fechado, los dos aparatos lo conservan y ninguno pisa
       al otro.
       La identidad es fecha + registro: el mismo registro cruzado el mismo día
       es el mismo hecho, lo haya anotado el computador o el celular. */
    cruces: ['fecha', 'registro_id']
  };

  /* 9-sep-2026 — EL EQUIPO Y SUS COMISIONES TAMBIÉN SUMAN.
     No cuelgan de un socio ni de un crédito: son listas de la cartera entera, y
     por eso van aparte de LISTAS_SOCIO. Las tres son append-only por diseño:
     · equipo         — una persona nunca se borra, se retira (si se borrara, sus
                        comisiones quedarían colgando de un id que no existe).
     · asignaciones   — reasignar ESCRIBE una nueva con su fecha; la vieja se
                        queda, y por eso la comisión de un cliente reasignado le
                        llega al que correspondía EN ESA FECHA.
     · actosComision  — los desbloqueos y perdones que escribe Joan a mano.
     La identidad NO incluye el monto ni el motivo: meter un campo que cambia
     dentro de la identidad de un hecho fue lo que duplicó una prórroga. */
  /* 9-sep-2026 — ESTAS NO SON LISTAS DE UNA FILA, SON DE LA CARTERA ENTERA, y
     por eso NO van en LISTAS_QUE_SUMAN: fusionarFila fusiona los campos de un
     socio o de un crédito, y estas nunca pasan por ahí. Registrarlas allá fue
     un error de esta misma tarde — no protegían nada y parecía que sí.
     Viajan como AJUSTES (un jsonb por clave), y los ajustes se reemplazaban
     enteros: con 224 prospectos y dos aparatos, el que subiera de segundo
     borraba lo del primero. Por eso existe fusionarAjuste, más abajo. */
  var LISTAS_DE_AJUSTES = {
    equipo: ['id'],
    /* 23-oct-2026 — CON SU ID: VOLVER AL MISMO DUEÑO EL MISMO DÍA ES OTRO HECHO.
       Con «👤 Asignar a…» en cada ficha, asignar a WILLIAN, quitárselo y
       devolvérselo en la misma tarde deja tres filas [WILLIAN, nadie, WILLIAN]
       del mismo día, y la de la ÚLTIMA es la que manda (COMIS.asesorDe: si
       empatan en fecha, gana la última de la lista). Sin el id, la tercera
       tenía la identidad de la primera y fusionarListas la tiraba por repetida
       —también dentro de una sola lista—: el aparato armado con «⬇ Traer» (o
       el que juntaba un choque de este ajuste en subir.html) quedaba con
       [WILLIAN, nadie], decía «Nadie de tu equipo», le daba las comisiones a
       nadie y al publicar le quitaba el cliente a Willian. Cada fila nace con
       un id propio ('A'+Date.now(), o el de la nube para las del gerente), así
       que dos aparatos con la misma fila traen el mismo id y siguen siendo una.
       Los tres campos de antes se quedan: una fila vieja sin id (no las
       escribe nadie hoy) se sigue juntando como antes, en vez de juntar todas
       las que no tienen id en una sola. */
    asignaciones: ['socio_id', 'asesor_id', 'desde', 'id'],
    actosComision: ['tipo', 'asesor_id', 'socio_id', 'credito_id', 'fecha'],
    /* 9-sep-2026 — los prospectos y las bases cargadas. La identidad de un
       prospecto es su CELULAR y no su id: el mismo archivo cargado en el
       computador y en el celular crearía dos ids distintos para la misma
       persona, y la fusión los sumaría a los dos. Por el celular, es uno.
       La de una base es su nombre de archivo y el día: cargar dos veces el
       mismo archivo el mismo día es una sola carga. */
    prospectos: ['celular'],
    bases: ['archivo', 'fecha'],
    /* Una gestión es un HECHO con fecha: su identidad es el id que le puso la
       nube. Dos aparatos que traen la misma gestión traen la misma fila. */
    gestiones: ['id'],
    /* 16-sep-2026 — los numeros desde los que Joan ha cobrado. La identidad es
       el numero MAS el dia en que empezo a usarlo: el mismo numero puede volver
       (lo bloquean y despues lo recupera) y eso son dos tramos distintos de su
       historia, no uno repetido. Solo suma: un numero que dejo de usarse no se
       borra, porque es justo lo que prueba desde donde se contacto a alguien
       en marzo. */
    misNumeros: ['numero', 'desde']
  };

  var LISTAS_CREDITO = {
    /* 4-sep-2026 — EL MONTO SALIÓ DE LA IDENTIDAD, y lo abrió la ronda del
       2-sep. Desde que el computador da descuento en la prórroga, crm.html
       escribe el monto YA REBAJADO mientras el espejo escribe el monto entero
       (su prórroga todavía no tiene descuento). La MISMA prórroga real, anotada
       de los dos lados, quedaba con montos distintos y fusionarListas la metía
       DOS VECES. Tres daños, los tres de plata: gananciaCobrada sumaba las dos
       y reportaba ingreso fantasma; prorrogasHasta contaba dos y le quemaba al
       socio una prórroga de su cupo, empujándolo al plan de pagos antes de
       tiempo; y movimientosDeGarantia acreditaba garantía por las dos, o sea
       cupo real que nadie pagó.
       ['fecha','ciclo'] alcanza y es sólida: después de prorrogar el corte se
       mueve, así que un crédito no puede prorrogarse dos veces el mismo día
       desde el mismo corte. Es la misma decisión que ya se tomó con el motivo y
       el quien de las condonaciones — lo que cambia según quién lo anotó no
       puede entrar en la identidad de un hecho.
       Queda dicho lo que NO resuelve: si los dos lados anotaron la misma
       prórroga con montos distintos, gana el del lado que fusiona (el primer
       argumento). Es estrictamente mejor que duplicarla, pero la cura de fondo
       es que el espejo aprenda a dar descuento en la prórroga. */
    prorrogas: ['fecha', 'ciclo'],
    abonos: ['fecha', 'monto'],
    /* 16-oct-2026 — LA CUOTA ENTRA EN LA IDENTIDAD. Con solo fecha+monto, dos
       cuotas del mismo capital pagadas el mismo día —el crédito a cuotas de
       650.000 tiene dos de 325.000, y «Pagó todo» las cierra juntas— eran UN
       abono para fusionarListas, que deduplica también dentro de un mismo
       lado: la primera sincronización se comía 325.000 de capital devuelto.
       `cuotaPlan` las separa; `id` separa dos abonos parciales distintos a la
       misma cuota el mismo día (puente.abonoACuota lo pone). Los abonos de
       antes no traen ninguno de los dos, valen null, y su identidad no cambia. */
    abonosCapital: ['fecha', 'monto', 'cuotaPlan', 'id'],
    /* 16-oct-2026: `id` para el comprobante de un abono a una cuota (lleva el
       mismo id del abono). Dos abonos iguales del mismo día son dos abonos, y
       sus dos fotos tienen que sobrevivir; los comprobantes de antes no traen
       id y su identidad no cambia. 4-nov-2026: también el del abono suelto
       (crm.html abonarCapital) y, por lo que dice abajo LISTAS_RESPALDADO, hasta
       hoy este id no separaba nada en las pantallas. */
    comprobantes: ['fecha', 'tipo', 'monto', 'id'],
    /* 22-oct-2026 — `capital` entra en la identidad. Desde que Joan pacta el
       próximo pago puede perdonar CAPITAL (costo 0, mora 0, capital X), y dos
       perdones de capital distintos del mismo día —pactó 240.000 en la mañana
       y volvió a pactar más abajo en la tarde— tenían la misma identidad
       [fecha, 0, 0]: la nube fundía los dos en uno y un aparato quedaba
       debiendo capital que el otro ya había perdonado. Los perdones de antes
       no traen `capital`, valen null, y su identidad no cambia de un lado al
       otro.
       22-oct-2026 (revisión) — y `id`. Con `capital` solo se separaban dos
       perdones de montos DISTINTOS: 240.000 con motivo «uno» y en la tarde
       230.000 con motivo «dos» son 10.000 y 10.000, la misma identidad, y
       cualquier fusión dejaba uno (capital 240.000 con la cuota en 230.000, y
       volver a pactar daba «no cuadra»). Cada pacto le pone su `id` a su
       condonación (puente.pactarProximoPago). Los perdones de mora y costo no
       traen id, valen null, y su identidad no cambia. */
    condonaciones: ['fecha', 'costo', 'mora', 'capital', 'id'],
    /* 16-dic-2026 — las señas de los pagos de TumiPay que ya están anotados en el
       crédito (panel/pagos-tumipay-crm.js). La referencia es única en la nube: dos
       computadores que traen el mismo pago son UNO, y dos pagos distintos de la
       misma tarde son dos. Sin esta línea, al juntar aparatos ganaba la lista de
       uno y el otro volvía a ver su pago «sin anotar». */
    pagosTumipay: ['ref']
  };
  var LISTAS_RESPALDADO = {
    /* 4-nov-2026 — CON EL id, AUNQUE NINGÚN RESPALDADO LO TRAIGA. LISTAS_QUE_SUMAN
       se arma con mezclar() y gana el último: esta lista sin id le ganaba a la del
       crédito, y como subir.html, el espejo y nube-crm.js usan ese mapa, dos
       comprobantes con id distinto se seguían fundiendo en uno con su foto. Los de
       los respaldados no traen id, valen null, y su identidad no cambia. */
    comprobantes: ['fecha', 'tipo', 'monto', 'id']
  };
  /* El mapa completo, para cuando quien llama no sabe de qué tabla es la fila.
     Es la unión de los tres de arriba: una fila de socios no tiene `prorrogas`
     y fusionarFila simplemente no encuentra la lista y sigue. */
  var LISTAS_QUE_SUMAN = mezclar(LISTAS_SOCIO, LISTAS_CREDITO, LISTAS_RESPALDADO);

  /* Los campos donde una fusión automática SÍ perdería plata o cambiaría un
     hecho. No se resuelven solos NUNCA: van al aviso de choque para que decida
     Joan. La lista es documentación —fusionarFila no la necesita, porque su
     regla es "todo lo que no es lista que suma, se avisa"—, pero está acá
     escrita para que se entienda de qué estamos hablando. */
  var CAMPOS_PISABLES_TIPICOS = ['pagado', 'fechaPagado', 'capital', 'total',
    'cicloActual', 'cicloPago', 'nombre', 'cedula', 'telefono', 'estado',
    /* 14-ago-2026 — `montoRecibido` es la plata que de verdad entró, y es el
       campo que decide un choque de cobro: 240.000 con descuento en el celular
       contra 260.000 «pagó todo» en el computador son dos hechos incompatibles y
       los tiene que separar Joan, no un merge. Sale a la pantalla del choque por
       la vía de siempre (fusionarFila lo devuelve en `pisables`). */
    'montoRecibido', 'costoCausado', 'moraCausada', 'saldoAFavor',
    /* 30-oct-2026 — el capital que se perdió al cerrar con «Se lo perdoné»
       (puente.perdidaDelCierre). Lo escribe TODO cierre, también en 0: un
       cierre con pérdida en un aparato y sin ella en el otro es un choque que
       decide Joan, y el lado que gana trae su cifra. */
    'capitalPerdido'];

  var CONTADORES = ['cliente', 'credito', 'respaldado'];

  /* 4-nov-2026 — LO DE `config` QUE ES DE ESTE APARATO (riesgo 11 del plan). El PIN
     del CRM vive dentro de config, y config viajaba entero en los dos sentidos.
     Reproducido con este archivo: un config sin pin que baje por ☁ Subir, paso 6 deja
     config.pin en nada, y cargar() de crm.html le pone '1234'. Sin esto, sacar el PIN
     en claro de la nube (el SQL de E2) dejaría al computador de Joan abriendo con el de
     fábrica. La fecha del último respaldo va por lo mismo: el respaldo está en ESTE
     aparato, y otro que la heredara diría que tiene uno que no tiene.
     Lo que baja nunca los quita ni los cambia (fusionarAjuste), y lo que sube nunca los
     lleva (armarLote). configQueViaja es para quien tenga que comparar con la nube. */
  var CONFIG_DE_ESTE_APARATO = ['pin', 'ultimoRespaldo'];
  function configQueViaja(c) {
    var o = clonar(objeto(c));
    CONFIG_DE_ESTE_APARATO.forEach(function (k) { delete o[k]; });
    return o;
  }

  /* =========================================================================
   * UTILIDADES MÍNIMAS (mismo estilo que app/puente.js: sin dependencias)
   * =======================================================================*/
  function lista(v) { return Array.isArray(v) ? v : []; }
  function objeto(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function num(v) { return Number(v) || 0; }
  function texto(v) { return v == null ? '' : String(v); }
  function tiene(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* Copia profunda por JSON. Todo lo que viaja acá es dato serializable (es lo
     mismo que guarda localStorage y lo mismo que acepta jsonb), así que no hace
     falta más, y de paso garantiza que nada de lo que devolvemos comparta
     referencia con lo que nos dieron. */
  function clonar(v) {
    if (v === undefined) return undefined;
    if (v === null || typeof v !== 'object') return v;
    return JSON.parse(JSON.stringify(v));
  }
  /* 16-oct-2026 — en orden canónico, por la trampa de jsonb de más abajo. Con
     JSON.stringify a secas, un `planPagos` que volvía de la nube con las llaves
     reordenadas salía como campo «en discusión» aunque los dos lados dijeran
     lo mismo: todo crédito con cuotas que difiriera en cualquier otra cosa
     terminaba en choque manual, y el choque de verdad se perdía entre falsos. */
  function igual(a, b) { return jsonCanonico(a) === jsonCanonico(b); }

  /* -------------------------------------------------- JSON EN ORDEN CANÓNICO
     LA TRAMPA QUE NOS COSTÓ ESTE ARCHIVO, ESCRITA PARA QUE NO VUELVA:
     jsonb de PostgreSQL NO guarda el orden de las llaves. Las almacena
     ordenadas por longitud y después por bytes. O sea que un socio que sube
     así:
         {"id":"s1","numero":48,"nombre":"Ana","telefono":"300…"}
     vuelve del servidor así:
         {"id":"s1","nombre":"Ana","numero":48,"telefono":"300…"}
     Es EL MISMO DATO. Pero JSON.stringify da dos textos distintos, y todo el
     diff de este archivo compara textos. Con JSON.stringify a secas pasaban dos
     cosas, las dos malas: el computador resubía la cartera COMPLETA en cada
     sincronización, y toda fila que el celular hubiera tocado le salía a Joan
     como choque falso. El aviso rojo —que es justo lo que este archivo vino a
     construir— se volvía ruido, y un aviso que siempre se equivoca se aprende a
     pasar de largo: el choque de verdad quedaba enterrado entre cien inventados.

     Por eso NADA que se vaya a comparar contra algo que pasó por jsonb se
     serializa con JSON.stringify. Se serializa con esto, que escribe las llaves
     de cada objeto ordenadas, recursivamente, en los DOS lados de la
     comparación. Solo así "no cambió" quiere decir de verdad "no cambió".

     No se usa para MANDAR datos (eso lo hace JSON.stringify del fetch, y da
     igual el orden): se usa solo para comparar y para guardar el espejo. */
  function jsonCanonico(v) {
    if (v === undefined) return 'null';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    /* Un objeto con toJSON (una fecha, por ejemplo) se serializa por su propia
       regla, igual que haría JSON.stringify. Hoy no debería llegar ninguno —
       todo esto sale de JSON.parse—, pero si llega, mejor que quede como texto
       y no como '{}'. */
    if (typeof v.toJSON === 'function') return jsonCanonico(v.toJSON());
    if (Array.isArray(v)) {
      /* El orden de un array SÍ es dato y jsonb lo respeta: no se toca. */
      return '[' + v.map(function (x) { return x === undefined ? 'null' : jsonCanonico(x); }).join(',') + ']';
    }
    var partes = [];
    Object.keys(v).sort().forEach(function (k) {
      if (v[k] === undefined) return;   // JSON.stringify también las omite
      partes.push(JSON.stringify(k) + ':' + jsonCanonico(v[k]));
    });
    return '{' + partes.join(',') + '}';
  }

  /* Un espejo guardado en disco por una versión anterior trae los json escritos
     con JSON.stringify, sin ordenar. Se vuelven a canonizar al leerlos: si no,
     la primera sincronización después de actualizar vería como "cambiado" todo
     lo que solo tiene las llaves en otro orden — exactamente el problema que
     acabamos de tapar, resucitado por la caché vieja. Si el texto no es JSON
     válido se deja como está: peor que un espejo raro es reventar la carga. */
  function recanonizar(txt) {
    try { return jsonCanonico(JSON.parse(txt)); } catch (e) { return txt; }
  }
  function mezclar() {
    var salida = {};
    for (var i = 0; i < arguments.length; i++) {
      var o = objeto(arguments[i]);
      for (var k in o) if (tiene(o, k)) salida[k] = o[k];
    }
    return salida;
  }
  function idDe(fila) {
    if (!fila || typeof fila !== 'object') return '';
    return fila.id == null ? '' : String(fila.id);
  }
  /* Un valor "tiene contenido" si de verdad hay algo guardado. null, '' y false
     no son una foto: son un campo vacío que el Panel crea por defecto. */
  function conContenido(v) { return !(v === undefined || v === null || v === '' || v === false); }

  /* =========================================================================
   * PARTE PURA — 1. LAS FOTOS NO VIAJAN
   * =======================================================================*/

  /**
   * Copia de `obj` sin las fotos. NO muta el original — ni el objeto ni sus
   * comprobantes.
   *
   * 4-nov-2026 — EL PUNTERO SE QUEDA Y LA FOTO PASA A UNA MARCA: ver CAMPOS_FOTO. Hasta
   * hoy el campo desaparecía, y con él 38.000 de cupo en el aparato que recibía la
   * ficha. La foto del comprobante y el recibo de la cuota sí desaparecen: no dan
   * cupo, y nadie los lee para saber si existen.
   *
   * POR QUÉ NO VIAJAN, dicho una vez:
   *   · pesan. Una cédula por lado y una selfie en base64 son cientos de KB por
   *     socio; con 200 socios el "sube tu cartera" se vuelve una subida de
   *     medio giga que se corta a la mitad y deja todo por la mitad;
   *   · la selfie es dato biométrico (Ley 1581 art. 5, dato sensible). Mandarla
   *     a un servidor es una decisión con consecuencias legales, y se toma
   *     aparte, con su tratamiento y su autorización, no de refilón dentro de
   *     una sincronización.
   * Fase 1: las fotos se quedan en el computador. Y se DICE en pantalla.
   *
   * Un campo vacío (null o '') no es una foto y se deja donde está: quitarlo
   * solo le cambiaría la forma al objeto sin proteger nada, y el Panel lo crea
   * en null por defecto en cada carga.
   */
  function sinFotos(obj) { return quitarFotos(obj, MARCA_OTRO_APARATO); }
  function quitarFotos(obj, marca) {
    if (Array.isArray(obj)) return obj.map(function (x) { return quitarFotos(x, marca); });
    if (!obj || typeof obj !== 'object') return obj;
    var copia = clonar(obj);
    CAMPOS_FOTO.forEach(function (c) { if (conContenido(copia[c]) && !esPunteroDeFoto(copia[c])) copia[c] = marca; });
    if (Array.isArray(copia.comprobantes)) {
      copia.comprobantes = copia.comprobantes.map(function (c) {
        if (c && typeof c === 'object' && conContenido(c.foto)) { var d = clonar(c); delete d.foto; return d; }
        return c;
      });
    }
    /* LA QUINTA FOTO — 15-sep-2026. Un respaldado lleva sus cuotas, y cada cuota
       puede llevar el recibo del cobro: nace en null (panel/crm.html:9060) y se
       llena en panel/crm.html:9142. La palabra «cuotas» no aparecia en este
       archivo, asi que ese recibo —unos 100 KB— viajaba a Supabase cada vez que
       Joan subia su cartera, justo contra lo que promete el comentario de
       arriba. No lo encontro una lectura: lo encontro correr sinFotos con una
       cuota adentro y ver el recibo salir vivo del otro lado. */
    if (Array.isArray(copia.cuotas)) {
      copia.cuotas = copia.cuotas.map(function (c) {
        if (c && typeof c === 'object' && conContenido(c.comprobante)) { var d = clonar(c); delete d.comprobante; return d; }
        return c;
      });
    }
    /* LA PAPELERA ESTABA AL REVES. panel/crm.html:2863 no guarda el socio
       borrado: guarda un ENVOLTORIO {socio, prestamos, respaldados, borradoEn}.
       Como sinFotos solo miraba el nivel de arriba, la cedula del socio VIVO se
       quitaba y la del BORRADO subia entera — exactamente lo contrario de lo que
       promete legal/privacidad.html, y de lo que dice el comentario de
       CLAVES_AJUSTES_SIN_PAPELERA. Un socio, un credito y un respaldado no
       tienen clave `.socio`, asi que esta rama no puede cambiarles el JSON
       canonico a ninguno de los tres. */
    if (copia.socio && typeof copia.socio === 'object') {
      copia.socio = quitarFotos(copia.socio, marca);
      if (copia.prestamos) copia.prestamos = quitarFotos(copia.prestamos, marca);
      if (copia.respaldados) copia.respaldados = quitarFotos(copia.respaldados, marca);
    }
    return copia;
  }

  /* Una fila sin nada de lo que tenga que ver con sus fotos, para COMPARAR: una foto
     nunca decide si dos versiones de una ficha dicen lo mismo. Nunca para mandarla:
     esto le quita el cupo a quien la reciba. */
  function sinPunterosDeFoto(fila) {
    var c = sinFotos(fila);
    if (c && typeof c === 'object' && !Array.isArray(c)) CAMPOS_FOTO.forEach(function (k) { delete c[k]; });
    return c;
  }

  /**
   * ¿Este error es «no cupo» y no «algo se rompió»?
   *
   * Importa distinguirlos porque las dos salidas le dicen a Joan cosas
   * opuestas: «tu archivo está dañado» lo manda a buscar otro respaldo —y a
   * veces no hay otro—, mientras que «no cupo» le dice la verdad, que su
   * archivo está bien y lo que falta es sitio. panel/crm.html:9961 daba la
   * primera respuesta a la segunda pregunta.
   *
   * Los nombres son los que usa cada navegador para lo mismo; los códigos
   * numéricos son los de las versiones viejas, que siguen vivas en los
   * teléfonos baratos que usa la gente de Joan.
   */
  function esFaltaDeEspacio(e) {
    if (!e) return false;
    var nombre = String(e.name || '');
    var codigo = (e.code === undefined) ? null : Number(e.code);
    return nombre === 'QuotaExceededError' ||
           nombre === 'NS_ERROR_DOM_QUOTA_REACHED' ||
           nombre === 'QUOTA_EXCEEDED_ERR' ||
           codigo === 22 || codigo === 1014;
  }

  /** El db entero sin fotos. Lo usa guardarSinFotos de crm.html cuando la cartera ya
      no cabe en el navegador: este aparato las pierde, y por eso la marca es la otra
      (4-nov-2026, ver CAMPOS_FOTO). Lo que había de puntero se queda: esas fotos siguen
      en la nube, y la ficha sigue sabiendo dónde. */
  function dbSinFotos(db) {
    var d = clonar(objeto(db));
    ['socios', 'prestamos', 'respaldados', 'papelera', 'papeleraSocios'].forEach(function (c) {
      if (Array.isArray(d[c])) d[c] = d[c].map(function (x) { return quitarFotos(x, MARCA_SE_PERDIO); });
    });
    return d;
  }

  /* =========================================================================
   * PARTE PURA — 2. EL ESPEJO
   * =======================================================================*/

  /* Un espejo vacío: la primera subida de la vida. Todo va con revision_base
     null, que para panel_empujar quiere decir "fila nueva". */
  function espejoVacio() {
    return { socios: {}, creditos: {}, respaldados: {}, ajustes: {}, servidor_ahora: null };
  }

  /* Copia defensiva del espejo que nos den. Cualquier función pura que reciba
     un espejo pasa por acá: así ninguna puede modificar el que tiene guardado
     quien llamó, y de paso se tolera un espejo a medias (o de una versión
     vieja) sin reventar. */
  function normalizarEspejo(espejo) {
    var e = espejoVacio(), fuente = objeto(espejo);
    TABLAS.concat(['ajustes']).forEach(function (t) {
      var filas = objeto(fuente[t]);
      for (var id in filas) if (tiene(filas, id)) {
        var f = objeto(filas[id]);
        e[t][id] = {
          revision: num(f.revision),
          json: typeof f.json === 'string' ? recanonizar(f.json) : jsonCanonico(f.datos),
          borrado: !!f.borrado,
          actualizado_en: f.actualizado_en || null,
          actualizado_por: f.actualizado_por || null
        };
      }
    });
    e.servidor_ahora = fuente.servidor_ahora || null;
    return e;
  }

  /**
   * El espejo que hay que guardar después de un `traer`: por cada fila, la
   * revisión y el JSON exacto que quedó en el servidor.
   *
   * @param {object} paquete  lo que devolvió panel_traer
   * @param {object} [previo] el espejo anterior. Se usa SOLO cuando el paquete
   *                 es incremental (completo:false): ahí vienen únicamente las
   *                 filas que cambiaron, y las demás siguen siendo las de
   *                 antes. Con completo:true el paquete ES la nube entera y el
   *                 espejo anterior se descarta — si no, una fila borrada a
   *                 mano en el servidor se quedaría viva en el espejo para
   *                 siempre.
   */
  function espejoDe(paquete, previo) {
    var p = objeto(paquete);
    var e = (p.completo === true) ? espejoVacio() : normalizarEspejo(previo);
    TABLAS.forEach(function (t) {
      lista(p[t]).forEach(function (f) {
        var id = idDe(f);
        if (!id) return;
        e[t][id] = {
          revision: num(f.revision),
          /* Se guarda el JSON, no el objeto: el diff de armarLote compara
             textos. Y se guarda EN ORDEN CANÓNICO porque este dato acaba de
             volver de un jsonb, que reordenó las llaves; comparar contra el
             texto crudo del servidor daría "cambió" en filas que nadie tocó.
             Ver jsonCanonico() arriba. */
          json: jsonCanonico(f.datos),
          borrado: !!f.borrado,
          actualizado_en: f.actualizado_en || null,
          actualizado_por: f.actualizado_por || null
        };
      });
    });
    lista(p.ajustes).forEach(function (a) {
      if (!a || a.clave == null) return;
      e.ajustes[String(a.clave)] = {
        revision: num(a.revision),
        json: jsonCanonico(a.datos),
        borrado: false,
        actualizado_en: a.actualizado_en || null,
        actualizado_por: a.actualizado_por || null
      };
    });
    /* La marca de agua para el próximo traer incremental. Es la hora DEL
       SERVIDOR y no la del aparato a propósito: el reloj del celular de Joan
       puede estar cinco minutos adelantado, y con eso se saltaría filas. */
    if (p.servidor_ahora) e.servidor_ahora = p.servidor_ahora;
    return e;
  }

  /**
   * El espejo después de un `empujar`. Dos mitades, y las dos importan:
   *   · lo que SÍ se escribió (respuesta.revisiones) queda con su revisión
   *     nueva y con el JSON que mandamos: es exactamente lo que hay allá;
   *   · lo que CHOCÓ NO SE TOCA: conserva la entrada vieja del espejo.
   *
   * ESA SEGUNDA MITAD ESTABA AL REVÉS, Y COSTABA EL COBRO DEL MARTES. Antes,
   * una fila que chocaba quedaba en el espejo con la revisión y los datos DEL
   * SERVIDOR, con el argumento de que si no, chocaría en bucle. Lo que pasaba
   * de verdad era peor que un bucle:
   *
   *   14:40 el computador manda su copia de las 8:00 → CHOQUE, no se escribe
   *         nada (bien), y el espejo pasa a decir "vas por la revisión 2".
   *   14:45 Joan aprieta subir otra vez sin haber resuelto nada. armarLote ve
   *         que su cartera local (pagado:false) no coincide con el espejo
   *         (pagado:true) y lo manda como si fuera una edición suya, ahora sí
   *         contra la revisión 2. El servidor lo acepta. EL COBRO DE LAS 10:15
   *         DESAPARECE, sin choque, sin aviso y sin que nadie pueda notarlo.
   *
   * Y de paso el espejo dejaba mentir a la pantalla: subir.html decide si una
   * fila entra en la lista de choques comparando la revisión del espejo con la
   * del servidor, así que con el espejo ya adelantado la fila salía como "sin
   * cambio" y nunca llegaba al paso 7 — justo donde su propio texto le promete
   * a Joan que la va a poder resolver.
   *
   * Con la entrada vieja intacta, la próxima subida vuelve a salir contra la
   * revisión de antes y el servidor vuelve a contestar CHOQUE. Eso no es un
   * bucle: es la ficha quedándose a la vista hasta que Joan decida. El espejo
   * avanza cuando la decisión se toma, y solo entonces: si gana la nube, la
   * fila se aplica y el espejo lo registra por espejoDe; si Joan elige "lo mío
   * encima", la pantalla vuelve a mandarla explícitamente contra la revisión
   * del servidor y esa sí pisa, porque él lo pidió.
   */
  function espejoTrasEmpujar(espejo, lote, respuesta) {
    var e = normalizarEspejo(espejo);
    /* Una segunda copia del espejo de ANTES, para poder devolver a su sitio las
       filas que chocaron sin depender del orden en que se recorran las dos
       listas de la respuesta. */
    var previo = normalizarEspejo(espejo);
    var l = objeto(lote), r = objeto(respuesta);
    var enviadas = {};
    TABLAS.forEach(function (t) {
      lista(l[t]).forEach(function (f) { enviadas[t + '' + idDe(f)] = f; });
    });
    lista(l.ajustes).forEach(function (a) { enviadas['ajustes' + texto(a && a.clave)] = a; });

    lista(r.revisiones).forEach(function (rev) {
      if (!rev) return;
      var t = texto(rev.tabla), id = texto(rev.id);
      if (!e[t]) return;
      var enviada = enviadas[t + '' + id];
      if (!enviada) return;
      e[t][id] = {
        revision: num(rev.revision),
        /* Canónico igual que en espejoDe: esta fila la mandamos nosotros, pero
           la próxima vez que se traiga vendrá reordenada por jsonb. Los dos
           caminos tienen que producir el MISMO texto o el espejo se contradice
           consigo mismo según por dónde se haya llenado. */
        json: jsonCanonico(enviada.datos),
        borrado: !!enviada.borrado,
        actualizado_en: rev.actualizado_en || null,
        actualizado_por: rev.actualizado_por || null
      };
    });
    /* Lo que chocó se deja EXACTAMENTE como estaba. Se recorre igual, y no para
       escribir: para poder deshacer si una misma fila vino confirmada y chocada
       en la misma respuesta (no debería pasar, pero si pasa, manda el choque:
       entre adelantar de más y adelantar de menos, adelantar de menos solo
       cuesta una vuelta más y adelantar de más cuesta un cobro). */
    lista(r.choques).forEach(function (ch) {
      if (!ch) return;
      var t = texto(ch.tabla), id = texto(ch.id);
      if (!e[t]) return;
      var antes = previo[t][id];
      if (antes) e[t][id] = antes; else delete e[t][id];
    });
    return e;
  }

  /* =========================================================================
   * PARTE PURA — 3. QUÉ MANDAR (el diff)
   * =======================================================================*/

  /**
   * El lote a empujar: SOLO lo que cambió contra el espejo.
   *
   * @param {object} db      la base del Panel (la forma que devuelve cargar())
   * @param {object} espejo  lo último que sabemos que está en la nube
   * @param {object} [opciones]
   *        · claves          qué ajustes mandar. Por defecto los cinco.
   *        · sinPapelera     atajo para dejar fuera papelera y papeleraSocios.
   *        · marcarBorrados  (por defecto true) una fila que estaba en el
   *                          espejo y ya no está en el db se manda con
   *                          borrado:true. OJO: esto SOLO vale si `db` es la
   *                          base COMPLETA. Pasarle un db filtrado marcaría
   *                          como borrado todo lo que no venga en él.
   *        · conFotos        (por defecto false) mandar las fotos igual. Solo
   *                          para un respaldo local; en la nube no van.
   *
   * @returns {{socios:Array, creditos:Array, respaldados:Array, ajustes:Array,
   *            omitidas:Array}}
   *   Cada fila: {id, datos, revision_base, borrado}. revision_base null quiere
   *   decir "fila nueva"; si el servidor la encuentra, es CHOQUE — que es justo
   *   lo que tiene que pasar cuando dos aparatos crearon la misma fila.
   */
  function armarLote(db, espejo, opciones) {
    var o = objeto(opciones);
    var esp = normalizarEspejo(espejo);
    var claves = Array.isArray(o.claves) ? o.claves
      : (o.sinPapelera ? CLAVES_AJUSTES_SIN_PAPELERA : CLAVES_AJUSTES);
    var marcarBorrados = o.marcarBorrados !== false;
    var conFotos = o.conFotos === true;
    var d = objeto(db);
    var lote = { socios: [], creditos: [], respaldados: [], ajustes: [], omitidas: [] };

    TABLAS.forEach(function (t) {
      var filas = lista(d[CAMPO_DB[t]]);
      var vistos = {};
      filas.forEach(function (fila, i) {
        var id = idDe(fila);
        if (!id) {
          /* Una fila sin id no se puede subir (el id es la llave primaria) y
             tampoco se puede callar: se devuelve para que la pantalla lo diga.
             Tragársela sería perder un socio en silencio. */
          lote.omitidas.push({ tabla: t, posicion: i, motivo: 'la fila no tiene id' });
          return;
        }
        vistos[id] = true;
        var datos = conFotos ? clonar(fila) : sinFotos(fila);
        /* Canónico, no JSON.stringify: al otro lado de esta comparación está el
           espejo, que viene de un jsonb con las llaves reordenadas. Con
           JSON.stringify esta línea decía "cambió" en TODAS las filas y el
           computador resubía la cartera entera cada vez. */
        var json = jsonCanonico(datos);
        var ant = esp[t][id];
        if (ant && !ant.borrado && ant.json === json) return;  // no cambió: no viaja
        lote[t].push({ id: id, datos: datos, revision_base: ant ? ant.revision : null, borrado: false });
      });
      if (!marcarBorrados) return;
      Object.keys(esp[t]).forEach(function (id) {
        var ant = esp[t][id];
        if (vistos[id] || ant.borrado) return;
        /* Se manda el último dato conocido junto con el borrado: así el
           servidor conserva de qué fila se trataba (para la bitácora y para
           poder deshacer) en vez de quedarse con un id pelado. */
        var datos = null;
        try { datos = JSON.parse(ant.json); } catch (e) { datos = null; }
        lote[t].push({ id: id, datos: datos, revision_base: ant.revision, borrado: true });
      });
    });

    claves.forEach(function (clave) {
      if (d[clave] === undefined) return;   // lo que este aparato no tiene, no lo pisa
      var datos = conFotos ? clonar(d[clave]) : sinFotos(d[clave]);
      if (clave === 'config') datos = configQueViaja(datos);
      var json = jsonCanonico(datos);
      var ant = esp.ajustes[clave];
      if (ant && ant.json === json) return;
      lote.ajustes.push({ clave: clave, datos: datos, revision_base: ant ? ant.revision : null });
    });

    return lote;
  }

  /** Cuántas filas trae un lote (sin contar las omitidas, que no viajan). */
  function tamanoLote(lote) {
    var l = objeto(lote), n = 0;
    TABLAS.concat(['ajustes']).forEach(function (t) { n += lista(l[t]).length; });
    return n;
  }

  /** Un lote solo con lo que panel_empujar entiende. Todo lo demás (omitidas,
      notas de la pantalla) se queda en casa: no se manda basura al servidor. */
  function loteLimpio(lote) {
    var l = objeto(lote), s = { socios: [], creditos: [], respaldados: [], ajustes: [] };
    TABLAS.forEach(function (t) {
      s[t] = lista(l[t]).map(function (f) {
        return { id: texto(f && f.id), datos: clonar(f && f.datos), revision_base: (f && f.revision_base) || null, borrado: !!(f && f.borrado) };
      });
    });
    s.ajustes = lista(l.ajustes).map(function (a) {
      return { clave: texto(a && a.clave), datos: clonar(a && a.datos), revision_base: (a && a.revision_base) || null };
    });
    return s;
  }

  /** Partir un lote en pedazos de `n` filas. La subida inicial de Joan son
      cientos de filas y un solo POST gigante se cae por timeout justo cuando
      peor viene; además, así la barra de avance dice algo real. */
  function partirLote(lote, n) {
    var tope = num(n) > 0 ? num(n) : 200;
    var l = loteLimpio(lote), pedazos = [], actual = null, cuenta = 0;
    function nuevo() { actual = { socios: [], creditos: [], respaldados: [], ajustes: [] }; pedazos.push(actual); cuenta = 0; }
    nuevo();
    TABLAS.concat(['ajustes']).forEach(function (t) {
      lista(l[t]).forEach(function (f) {
        if (cuenta >= tope) nuevo();
        actual[t].push(f); cuenta++;
      });
    });
    return pedazos.filter(function (p) {
      return p.socios.length || p.creditos.length || p.respaldados.length || p.ajustes.length;
    });
  }

  /* =========================================================================
   * PARTE PURA — 4. QUÉ LLEGÓ (aplicar lo que trajo la nube)
   * =======================================================================*/

  /* La forma EXACTA que devuelve cargar() de crm.html (línea 652), para que
     PuenteTuGarantia lea esto sin enterarse de que vino de la nube.

     Lo que a propósito NO se pone acá: los valores por defecto de `config`
     (costoBasePct, pin, negocio…) y el texto de `plantillas`. Esos los pone
     cargar() del Panel y el motor, y copiarlos acá sería una segunda verdad de
     las que ya nos costaron caras: el día que Joan cambie el costo base, este
     archivo estaría reponiendo el 20% viejo por detrás. Acá se garantiza la
     FORMA (que existan y sean del tipo correcto); el CONTENIDO por defecto lo
     pone quien manda. */
  function dbBase(db) {
    var d = clonar(objeto(db));
    d.socios = lista(d.socios).length ? lista(d.socios) : lista(d.clientes);
    d.prestamos = lista(d.prestamos);
    d.respaldados = lista(d.respaldados);
    d.papelera = lista(d.papelera);
    d.papeleraSocios = lista(d.papeleraSocios);
    d.invitaciones = lista(d.invitaciones);
    d.plantillas = objeto(d.plantillas);
    d.config = objeto(d.config);
    d.contadores = mezclar({ cliente: 0, credito: 0, respaldado: 0 }, objeto(d.contadores));
    return d;
  }

  /**
   * Aplica al db lo que trajo panel_traer. Devuelve un db NUEVO: el que
   * recibió no se toca ni una coma.
   *
   * QUÉ HACE Y QUÉ NO: aplica lo que dice el servidor, que es la verdad
   * compartida. No fusiona listas ni intenta adivinar quién tiene razón —para
   * eso está fusionarFila, y la usa la pantalla del choque, con Joan mirando.
   * El orden correcto de una sincronización es EMPUJAR PRIMERO (ahí salen los
   * choques, con las dos versiones a salvo) y TRAER DESPUÉS. Al revés, lo de la
   * nube pisa lo que este aparato todavía no subió.
   *
   * Los contadores no se pisan: se sube al MÁXIMO. Un contador que baja es un
   * número de cliente repetido, y dos socios distintos con el mismo número es
   * un lío que después no se desarma.
   *
   * @returns {{db:object, cambios:{socios:number, creditos:number,
   *            respaldados:number, ajustes:number}}}
   */
  function aplicarPaquete(db, paquete) {
    var base = dbBase(db);
    var p = objeto(paquete);
    var cambios = { socios: 0, creditos: 0, respaldados: 0, ajustes: 0 };

    TABLAS.forEach(function (t) {
      var campo = CAMPO_DB[t];
      var filas = base[campo].slice();
      var indice = {};
      filas.forEach(function (f, i) { var id = idDe(f); if (id) indice[id] = i; });

      lista(p[t]).forEach(function (inc) {
        var id = idDe(inc);
        if (!id) return;
        var pos = indice[id];
        if (inc.borrado) {
          if (pos !== undefined) { filas[pos] = null; delete indice[id]; cambios[t]++; }
          return;
        }
        var datos = clonar(inc.datos);
        /* Una fila sin datos no puede borrar la que hay: preferir lo viejo
           antes que dejar al socio sin ficha por un jsonb en null. */
        if (!datos || typeof datos !== 'object') return;
        if (datos.id === undefined) datos.id = id;
        if (pos === undefined) { filas.push(datos); indice[id] = filas.length - 1; cambios[t]++; }
        else if (!igual(filas[pos], datos)) { filas[pos] = datos; cambios[t]++; }
      });

      base[campo] = filas.filter(Boolean);
    });

    lista(p.ajustes).forEach(function (a) {
      if (!a || a.clave == null) return;
      var clave = String(a.clave);
      /* Una clave que este archivo no conoce no se escribe en el db: sería
         meterle al Panel un campo que nadie sabe leer. Si algún día hace falta
         una nueva, se agrega arriba, en CLAVES_AJUSTES, y se dice por qué. */
      if (CLAVES_AJUSTES.indexOf(clave) < 0) return;
      var datos = clonar(a.datos);
      if (datos === undefined || datos === null) return;
      /* 9-sep-2026 — LAS LISTAS SE JUNTAN, NO SE PISAN. Antes esto era un
         reemplazo entero para toda clave, y con dos aparatos anotando
         prospectos el que subiera de segundo borraba el trabajo del primero.
         Las que están en LISTAS_DE_AJUSTES se fusionan por identidad, igual que
         las prórrogas de un crédito; las demás siguen igual, porque config y
         plantillas SÍ son un valor entero y ahí pisar es lo correcto (4-nov-2026:
         menos el PIN de este aparato, ver CONFIG_DE_ESTE_APARATO). */
      datos = fusionarAjuste(clave, base[clave], datos);
      if (!igual(base[clave], datos)) { base[clave] = datos; cambios.ajustes++; }
    });

    if (p.contadores) {
      CONTADORES.forEach(function (k) {
        var v = num(p.contadores[k]);
        if (v > num(base.contadores[k])) base.contadores[k] = v;
      });
    }

    return { db: base, cambios: cambios };
  }

  /**
   * Un paquete con la forma de panel_traer, armado a partir de un lote. Sirve
   * para dos cosas de verdad (no es un juguete de pruebas):
   *   · volver a poner encima del db lo que todavía está en la cola, para que
   *     Joan siga viendo en pantalla lo que hizo en la calle aunque no haya
   *     subido;
   *   · probar la ida y vuelta (db → lote → paquete → db) sin servidor.
   * Las revisiones que inventa son locales y no valen para escribir: el número
   * de verdad lo pone el servidor y llega en la respuesta de panel_empujar.
   */
  function paqueteDeLote(lote, opciones) {
    var l = objeto(lote), o = objeto(opciones);
    var p = {
      servidor_ahora: o.servidor_ahora || null,
      completo: o.completo !== false,
      socios: [], creditos: [], respaldados: [], ajustes: [],
      contadores: mezclar({ cliente: 0, credito: 0, respaldado: 0 }, objeto(o.contadores))
    };
    TABLAS.forEach(function (t) {
      p[t] = lista(l[t]).map(function (f) {
        return {
          id: texto(f && f.id), datos: clonar(f && f.datos),
          revision: num(f && f.revision_base) + 1, borrado: !!(f && f.borrado),
          actualizado_en: (f && f.cuando) || o.servidor_ahora || null,
          actualizado_por: o.dispositivo || (f && f.dispositivo) || null
        };
      });
    });
    p.ajustes = lista(l.ajustes).map(function (a) {
      return {
        clave: texto(a && a.clave), datos: clonar(a && a.datos),
        revision: num(a && a.revision_base) + 1,
        actualizado_en: o.servidor_ahora || null,
        actualizado_por: o.dispositivo || null
      };
    });
    return p;
  }

  /* =========================================================================
   * PARTE PURA — 5. FUSIONAR (lo único que se puede juntar sin preguntar)
   * =======================================================================*/

  /* La fecha con la que se ordena un elemento de una lista que suma. Se prueban
     los nombres que de verdad usa el repo, en orden. Un elemento sin ninguna
     fecha (dato viejo) se va al principio y conserva su orden relativo: no hay
     con qué ubicarlo, y ponerlo al final fingiría que es reciente. */
  var CAMPOS_FECHA = ['fecha', 'cuando', 'fechaPago', 'fechaPagado', 'creado'];
  function fechaDe(el) {
    if (!el || typeof el !== 'object') return '';
    for (var i = 0; i < CAMPOS_FECHA.length; i++) {
      var v = el[CAMPOS_FECHA[i]];
      if (v) return String(v);
    }
    return '';
  }
  /* La identidad de un elemento: los campos que lo hacen ser él. Con JSON y no
     con un pegote de textos para que "15" y 15 no se confundan, y para que un
     valor con un separador adentro no invente una identidad ajena.
     Sin `campos`, la identidad es el elemento entero: dos elementos idénticos
     son, sin discusión, el mismo. */
  function identidad(el, campos) {
    if (Array.isArray(campos) && campos.length) {
      return JSON.stringify(campos.map(function (c) {
        var v = (el && typeof el === 'object') ? el[c] : undefined;
        return v === undefined ? null : v;
      }));
    }
    return JSON.stringify(el === undefined ? null : el);
  }

  /**
   * Unión de dos listas que SOLO SUMAN, sin duplicados y ordenada por fecha.
   *
   * Da igual en qué orden vengan y da igual cuál sea "la mía": el resultado es
   * el mismo. Eso es justo lo que la hace segura — un pago registrado en el
   * celular y una gestión anotada en el computador el mismo día conviven, no
   * compiten. Si un elemento está en las dos, gana el PRIMERO que aparece (el
   * de `mias`) y se le COMPLETAN los campos que solo traía el otro.
   *
   * 14-ago-2026 — POR QUÉ SE COMPLETA, Y POR QUÉ ANTES ESTABA MAL.
   * Hasta hoy el primero ganaba entero y el otro se descartaba entero. Con dos
   * versiones del mismo hecho escritas por aparatos distintos —que es
   * exactamente lo que produce la tanda: el celular anota la gestión con `hora`
   * y el computador la misma gestión sin `hora`— el resultado dependía de quién
   * fuera "el mío", y el campo que solo tenía uno se perdía en silencio. O sea
   * que la propiedad que esta función promete en el párrafo de arriba, y que su
   * propia prueba dice vigilar, no se cumplía en cuanto los dos lados no eran
   * idénticos.
   * Completar es SIEMPRE seguro: nunca se pisa un valor, solo se rellenan los
   * campos que el ganador no tiene. Si los dos traen el campo con valores
   * distintos, manda el del ganador y no se inventa nada.
   */
  function fusionarListas(mias, suyas, campos) {
    var salida = [], vistos = {};
    [lista(mias), lista(suyas)].forEach(function (l) {
      l.forEach(function (el) {
        var llave = identidad(el, campos);
        if (tiene(vistos, llave)) {
          /* El mismo hecho, otra vez: no se agrega, pero se aprovecha lo que
             traiga de más. Solo objetos — un elemento suelto (un texto, un
             número) no tiene campos que completar. */
          var ganador = salida[vistos[llave]];
          if (ganador && typeof ganador === 'object' && !Array.isArray(ganador) &&
              el && typeof el === 'object' && !Array.isArray(el)) {
            Object.keys(el).forEach(function (k) {
              if (!tiene(ganador, k)) ganador[k] = clonar(el[k]);
            });
          }
          return;
        }
        vistos[llave] = salida.length;
        salida.push(clonar(el));
      });
    });
    /* Orden estable: por fecha, y entre iguales por el orden en que entraron.
       Se decora con el índice en vez de confiar en la estabilidad del sort del
       motor de turno. */
    return salida.map(function (el, i) { return { el: el, i: i, f: fechaDe(el) }; })
      .sort(function (a, b) {
        if (a.f !== b.f) return a.f < b.f ? -1 : 1;
        return a.i - b.i;
      })
      .map(function (x) { return x.el; });
  }

  /* Acepta las listas como mapa {nombre:campos}, como array de nombres, o
     nada (y entonces son todas las conocidas). */
  function mapaDeListas(listas) {
    if (!listas) return LISTAS_QUE_SUMAN;
    if (Array.isArray(listas)) {
      var m = {};
      listas.forEach(function (n) { m[n] = LISTAS_QUE_SUMAN[n] || null; });
      return m;
    }
    return objeto(listas);
  }

  /**
   * Junta dos versiones de la MISMA fila.
   *
   * Lo que hace: fusiona las listas que solo suman (gestiones, comprobantes,
   * prórrogas, abonos) — ahí no se puede perder nada.
   *
   * Lo que NO hace, y es lo importante: NO resuelve sola ni un solo campo
   * pisable. `pagado`, `fechaPagado`, `capital`, `nombre`, `cedula`… se quedan
   * como estaban en la MÍA y la diferencia se devuelve en `pisables` para que
   * la pantalla muestre las dos versiones y decida Joan. Elegir por él sería
   * exactamente el defecto que este archivo viene a evitar: el martes de cobro,
   * el celular marca pagado a las 10:15 y el computador guarda a las 14:40 con
   * su copia de las 8:00. Un merge "inteligente" ahí borra un cobro y nadie se
   * entera hasta que el cliente reclama.
   *
   * Un campo que solo existe en la de la nube sí se copia: no hay nada mío que
   * pisar, y no copiarlo sería perderlo. Con UNA excepción desde el
   * 22-oct-2026: un `planPagos` con pago acordado viaja con su lado y no se
   * copia a una fila que no lo trae (ver «EL PAGO ACORDADO VIAJA ENTERO CON
   * SU LADO», dentro).
   *
   * @returns {{fila:object, pisables:Array<{campo,mio,suyo}>, hayChoque:boolean}}
   *   `fila` es "lo mío, con las listas completas": es lo que se manda si Joan
   *   elige [Mandar lo mío encima].
   */
  /**
   * Junta dos versiones de una lista que viaja como ajuste. Si la clave no es
   * una lista conocida, gana la que llega — que es lo que siempre hizo.
   *
   * Se apoya en fusionarListas, la misma que junta las prórrogas y las
   * condonaciones de un crédito: dos elementos con la misma identidad son UNO,
   * y lo que solo está de un lado entra. Así el computador y el celular pueden
   * anotar prospectos distintos el mismo día sin que ninguno pierda los suyos.
   */
  function fusionarAjuste(clave, mia, suya) {
    /* 4-nov-2026 — config sigue siendo un valor entero: gana lo que llega, menos lo que
       es de este aparato (ver CONFIG_DE_ESTE_APARATO). Un aparato sin PIN propio toma el
       que traiga la nube: traer.html vive de eso mientras el PIN siga allá. La fecha del
       respaldo no: esa nunca es de otro. */
    if (clave === 'config' && suya && typeof suya === 'object' && !Array.isArray(suya)) {
      var m = objeto(mia), c = clonar(suya);
      delete c.ultimoRespaldo;
      CONFIG_DE_ESTE_APARATO.forEach(function (k) { if (conContenido(m[k])) c[k] = m[k]; });
      return c;
    }
    var identidad = LISTAS_DE_AJUSTES[clave];
    if (!identidad) return suya;
    if (!Array.isArray(mia) && !Array.isArray(suya)) return suya;
    return fusionarListas(mia, suya, identidad);
  }

  var HECHOS_DE_UN_LADO = ['sobranteDecidido', 'desembolsoTumipay', 'desembolsoAMano'];
  function fusionarFila(mia, suya, listas) {
    var m = objeto(mia), s = objeto(suya);
    var mapa = mapaDeListas(listas);
    var fila = clonar(m);
    var pisables = [];

    Object.keys(mapa).forEach(function (nombre) {
      if (!Array.isArray(m[nombre]) && !Array.isArray(s[nombre])) return;
      fila[nombre] = fusionarListas(m[nombre], s[nombre], mapa[nombre]);
    });

    /* 4-nov-2026 — DOS ABONOS IGUALES DE ANTES, y EL MISMO ABONO CON ID DE UN LADO Y SIN
       ID DEL OTRO: ver conSusRepetidos y sinGemelosDeVersion, abajo. Van antes de las
       reglas que siguen porque ellas deciden con lo que haya en `fila`. */
    ['abonosCapital', 'comprobantes'].forEach(function (nombre) {
      if (mapa[nombre] && Array.isArray(fila[nombre])) fila[nombre] = conSusRepetidos(fila[nombre], m[nombre], s[nombre], mapa[nombre]);
    });
    if (mapa.abonosCapital && Array.isArray(fila.abonosCapital)) {
      var mismoPago = [];
      fila.abonosCapital = sinGemelosDeVersion(fila.abonosCapital, m.abonosCapital, s.abonosCapital, mapa.abonosCapital, mismoPago);
      /* 9-nov-2026 — y si el mismo día y monto viene con id en los dos lados, la tarjeta
         lo pregunta: `mismoPago` dice el abono de cada lado, y `ids` cuáles son, para
         que «Dejar lo de la nube» pueda dejar uno solo. */
      if (mismoPago.length) {
        var lineaDe = function (x) { return 'abono ' + texto(x.fecha).slice(0, 10) + ' $' + num(x.monto); };
        pisables.push({ campo: 'mismoPago', mio: mismoPago.map(function (p) { return lineaDe(p.mio); }).join(' · '),
          suyo: mismoPago.map(function (p) { return lineaDe(p.suyo); }).join(' · '),
          ids: { mio: mismoPago.map(function (p) { return texto(p.mio.id); }), suyo: mismoPago.map(function (p) { return texto(p.suyo.id); }) } });
      }
    }

    /* 3-oct-2026 — LA MISMA ENTREGA, ANOTADA DISTINTO EN LOS DOS APARATOS.
       El «💵 Abonó y el resto pasa…» escribe dos hechos de una sola plata: la
       prórroga y un abono a capital del mismo día, en el ciclo que esa
       prórroga pagó. Si el computador le perdonó mora (prórroga 84.000 + abono
       116.000) y el celular no (88.000 + 112.000), la prórroga se juntaba UNA
       vez —su identidad es fecha+ciclo desde el 4-sep— pero los abonos son
       fecha+monto y entraban LOS DOS: el capital bajaba 228.000 por 200.000
       entregados, sin choque y con la pantalla diciendo «no se pierde nada».
       Medido: 172.000 de capital en vez de 284.000.
       Una prórroga con la misma identidad y distinto monto es la misma
       entrega contada dos veces. No se resuelve sola: va a `pisables` (lo que
       entró por la prórroga y lo que fue a capital ese día, de los dos lados,
       en pesos) para que decida Joan, y en `fila` —lo que se manda con «lo mío
       encima»— la parte a capital de ESA entrega es la mía entera: sumar la
       del otro lado sería cobrar la plata dos veces. Dos abonos distintos de
       días o ciclos distintos siguen sumándose como siempre. Las condonaciones
       no se tocan: un perdón de un lado sobrevive a la fusión, como desde el
       14-ago, y no mueve capital. (22-oct-2026: con una excepción, la del pago
       acordado, más abajo: el perdón de CAPITAL de un pacto sí mueve capital,
       y viaja con su pacto.) */
    var idPr = mapa.prorrogas, idAb = mapa.abonosCapital;
    if (idPr && idAb) {
      lista(m.prorrogas).forEach(function (a) {
        if (!a || typeof a !== 'object') return;
        var llave = identidad(a, idPr);
        var b = lista(s.prorrogas).filter(function (x) { return identidad(x, idPr) === llave; })[0];
        if (!b || num(a.monto) === num(b.monto)) return;
        var dia = texto(a.fecha).slice(0, 10), ciclo = texto(a.ciclo).slice(0, 10);
        var deEsa = function (x) {
          return !!x && typeof x === 'object' && !x.cuotaPlan &&
            texto(x.fecha).slice(0, 10) === dia && texto(x.ciclo).slice(0, 10) === ciclo;
        };
        var suma = function (l) {
          return lista(l).filter(deEsa).reduce(function (t, x) { return t + num(x.monto); }, 0);
        };
        pisables.push({ campo: 'prorrogas', mio: num(a.monto), suyo: num(b.monto) });
        var abM = suma(m.abonosCapital), abS = suma(s.abonosCapital);
        if (abM !== abS) pisables.push({ campo: 'abonosCapital', mio: abM, suyo: abS });
        /* 9-nov-2026 — los míos CONTADOS: con dos abonos iguales del otro lado y uno
           aquí, conSusRepetidos ya había metido los dos, y «lo mío» dejaba 100.000 a
           capital con la tarjeta diciendo 50.000 de mi lado. */
        var mias = {};
        lista(m.abonosCapital).forEach(function (x) { var q = identidad(x, idAb); mias[q] = (mias[q] || 0) + 1; });
        if (Array.isArray(fila.abonosCapital)) {
          fila.abonosCapital = fila.abonosCapital.filter(function (x) {
            if (!deEsa(x)) return true;
            var q = identidad(x, idAb);
            if (mias[q] > 0) { mias[q]--; return true; }
            return false;
          });
        }
      });
    }

    /* 16/17-oct-2026 — LOS ABONOS DE LAS CUOTAS VIAJAN CON SU planPagos.
       Cobrar una cuota escribe dos hechos de una sola plata: la cuota pagada
       dentro de `planPagos` (un campo que va entero y gana el lado que Joan
       elija) y un abono a capital con `cuotaPlan` en una lista que suma. Si se
       suman las listas de los dos lados pero el plan es el de uno solo, el
       crédito queda contando plata que su plan no conoce: la misma cuota
       cerrada en los dos aparatos dejaba el capital en cero con la cuota 2
       viva; un cierre hecho sin conocer un abono del otro aparato devolvía más
       capital del que la cuota tenía; un «Pagó todo» del otro lado le dejaba a
       la cuota 2 un cierre que el plan elegido no tenía, y con eso costo cero
       (revisiones del 16 y 17-oct). La primera versión de esta regla miraba
       fechas («un abono anterior al cierre es historia normal») y no alcanzaba:
       lo que decide no es la fecha, es si el cierre CONOCÍA ese abono.
       La regla que sí cierra: cuando los dos lados traen un `planPagos`
       distinto, los abonos de cuotas de `fila` —lo que se manda con «lo mío
       encima»— son SOLO los de este lado, que son los que cuadran con este
       plan; y la diferencia sale en `pisables`, en pesos, para que Joan vea qué
       plata deja afuera según el lado que elija (si esa plata entró de verdad,
       se vuelve a anotar). Con el MISMO plan —dos abonos parciales anotados en
       aparatos distintos a una cuota abierta— se suman como siempre, salvo que
       juntos devuelvan más capital o paguen más costo del que la cuota tiene. */
    if (idAb && Array.isArray(fila.abonosCapital)) {
      var deCuota = function (x) {
        return !!x && typeof x === 'object' && x.cuotaPlan != null && x.cuotaPlan !== '';
      };
      var misAb = lista(m.abonosCapital).filter(deCuota), susAb = lista(s.abonosCapital).filter(deCuota);
      /* Un abono de cuota es «el mismo en los dos lados» solo si coincide
         ENTERO, no solo en su identidad: la misma cuota cerrada el mismo día por
         355.000 en un aparato y por 455.000 en el otro tiene la misma identidad
         (fecha, capital, cuota) y fusionarListas se quedaba con una sola cifra
         sin decir nada (tercera revisión, 19-oct). */
      var canonMios = {}, canonSuyos = {};
      misAb.forEach(function (x) { canonMios[jsonCanonico(x)] = true; });
      susAb.forEach(function (x) { canonSuyos[jsonCanonico(x)] = true; });
      var soloMios = misAb.filter(function (x) { return !canonSuyos[jsonCanonico(x)]; });
      var soloSuyos = susAb.filter(function (x) { return !canonMios[jsonCanonico(x)]; });
      /* El plan es «distinto» solo si los DOS lados lo traen. Si uno no tiene
         la llave (un crédito que nació quincenal y en el otro aparato pasó al
         plan del §8), la fila copia el plan del otro sin preguntar —un campo que
         solo existe allá no pisa nada—, y entonces sus abonos tienen que viajar
         con él: quitarlos dejaba la cuota pagada con su capital debiéndose
         (tercera revisión: 200.000 de más en la calle, contra HEAD). */
      var planDistinto = tiene(m, 'planPagos') && tiene(s, 'planPagos') && !igual(m.planPagos, s.planPagos);
      /* Con el MISMO plan, los dos lados le anotaron algo propio a la MISMA
         cuota: cada reparto (mora → costo → capital) se hizo sin conocer el
         otro, y sumarlos cobra dos veces la misma mora. */
      var cuotasDeMi = {}, mismaCuota = false;
      soloMios.forEach(function (x) { cuotasDeMi[texto(x.cuotaPlan)] = true; });
      soloSuyos.forEach(function (x) { if (cuotasDeMi[texto(x.cuotaPlan)]) mismaCuota = true; });
      var seExcede = false;
      if (!planDistinto && soloSuyos.length) {
        /* 19-dic-2026 — LO QUE UNA PRÓRROGA DE LA CUOTA YA CERRÓ NO CUENTA
           CONTRA LA CUOTA DE HOY. Al prorrogar una cuota (puente.prorrogaDeCuota)
           la cuota conserva su número y pasa a otra fecha con el capital que
           quedó; los abonos que ya tenía se quedan con la quincena que se cerró,
           anotados en `planPagos.prorrogas[].absorbe`. Siguen en esta lista —
           que solo suma— con el mismo `cuotaPlan`, así que sumarlos aquí los
           compararía con una cuota que ya no los debe: un abono nuevo y bueno
           del otro aparato saldría como «devuelve más de lo que la cuota
           tiene». La llave es la del puente (llaveDeAbono): el `id`, y sin él,
           lo que el abono dice. */
        var cerrados = {};
        lista(m.planPagos && m.planPagos.prorrogas).forEach(function (h) {
          lista(h && h.absorbe).forEach(function (q) { cerrados[texto(q)] = true; });
        });
        var llaveDelAbono = function (x) {
          if (x.id != null && x.id !== '') return 'i:' + texto(x.id);
          var f = texto(x.fecha).slice(0, 10);
          return 'h:' + [/^\d{4}-\d{2}-\d{2}$/.test(f) ? f : '', num(x.monto), num(x.recibido),
                         num(x.costoPagado), num(x.moraPagada)].join('|');
        };
        var cap = {}, cos = {};
        fila.abonosCapital.filter(deCuota).forEach(function (x) {
          if (cerrados[llaveDelAbono(x)]) return;
          var k = texto(x.cuotaPlan);
          cap[k] = (cap[k] || 0) + num(x.monto);
          cos[k] = (cos[k] || 0) + num(x.costoPagado);
        });
        lista(m.planPagos && m.planPagos.cuotas).forEach(function (c) {
          var k = texto(c && c.n);
          if ((cap[k] || 0) > num(c && c.capital) || (cos[k] || 0) > num(c && (c.costoPactado != null ? c.costoPactado : c.costo))) {
            seExcede = true;
          }
        });
      }
      if ((planDistinto || mismaCuota || seExcede) && (soloSuyos.length || soloMios.length)) {
        var idMios = {};
        misAb.forEach(function (x) { idMios[jsonCanonico(x)] = true; });
        fila.abonosCapital = fila.abonosCapital.filter(function (x) {
          return !deCuota(x) || idMios[jsonCanonico(x)];
        });
        /* En la tarjeta va SOLO lo que difiere —lo que comparten los dos lados
           se queda elija lo que elija—, en pesos que ENTRARON y agrupado por
           cuota: es lo que Joan coteja con el cliente. Un cierre de antes del
           16-oct no guardó lo recibido; de ese se dice lo que fue a capital, con
           su nombre, en vez de hacerlo pasar por lo que entró. */
        var resumir = function (l) {
          var porCuota = {};
          l.forEach(function (x) {
            var k = texto(x.cuotaPlan);
            (porCuota[k] = porCuota[k] || []).push((x.parcial ? 'abono ' : 'cierre ') + texto(x.fecha).slice(0, 10) +
              (x.recibido != null ? ' $' + num(x.recibido) : ' (a capital $' + num(x.monto) + ')'));
          });
          var ks = Object.keys(porCuota).sort();
          return ks.length ? ks.map(function (k) { return 'Cuota ' + k + ': ' + porCuota[k].join(' · '); }).join(' | ') : 'nada';
        };
        pisables.push({ campo: 'abonosCapital', mio: resumir(soloMios), suyo: resumir(soloSuyos) });
      }
    }

    /* 30-oct-2026 — EL CIERRE CON PERDÓN VIAJA CON SU PLAN. Cerrar con «Se lo
       perdoné» un crédito con cuotas (puente.cierreConPerdon) escribe tres
       hechos de un solo cierre: las cuotas pagadas dentro de `planPagos` (un
       campo que va entero con el lado que Joan elija), sus abonos (que ya
       viajan con su plan, regla de arriba) y la condonación del cierre
       (`sobre:'cierre'`, con su mora, su costo y su capital) en una lista que
       suma. Si en `fila` («lo mío») se queda el plan del lado que NO cerró, esa
       condonación sumada sería un perdón de un cierre que no existe: un
       descuento de mora y costo en la quincena, y un cliente, que no
       ocurrieron. Así que, con un plan distinto en cada lado, las condonaciones
       de cierre que solo trae el otro lado no entran a `fila`; la diferencia ya
       sale en `pisables` por el plan y por `pagado`, y si Joan elige el otro
       lado, la fusión al revés las trae con su plan. Se conservan enteras —con
       su parte de capital— en el lado que las anotó. Un crédito sin cuotas no
       pasa por aquí: su perdón de capital lo lee el puente atado a su cierre
       (`capitalPerdido`, puente.condonacionDelCierre). */
    var idCo = mapa.condonaciones;
    if (idCo && Array.isArray(fila.condonaciones) && tiene(m, 'planPagos') && tiene(s, 'planPagos') &&
        !igual(m.planPagos, s.planPagos)) {
      var misCo = {};
      lista(m.condonaciones).forEach(function (x) { misCo[identidad(x, idCo)] = true; });
      /* 19-dic-2026 — y el perdón de una PRÓRROGA DE CUOTA, igual: la prórroga
         vive dentro de `planPagos` (la quincena que cerró, la fecha nueva de la
         cuota), así que su descuento, sumado a un plan que no tiene esa
         prórroga, sería un perdón de algo que no pasó. Se reconoce porque
         lleva la cuota (`cuotaPlan`); la prórroga del crédito quincenal no la
         lleva y suma como siempre. */
      var conSuPlan = function (x) {
        return !!x && typeof x === 'object' &&
          (x.sobre === 'cierre' || (x.sobre === 'prorroga' && x.cuotaPlan != null && x.cuotaPlan !== ''));
      };
      fila.condonaciones = fila.condonaciones.filter(function (x) {
        return !conSuPlan(x) || !!misCo[identidad(x, idCo)];
      });
    }

    /* 22-oct-2026 (revisión) — EL PAGO ACORDADO VIAJA ENTERO CON SU LADO.
       El pacto (puente.pactarProximoPago) es un plan de una cuota hecho sobre
       lo que el crédito debía ESE día, con lo que ese aparato sabía: sus
       abonos, sus prórrogas y su perdón de capital. La primera versión de esta
       regla (ef3e74c, el mismo día) solo miraba los abonos sueltos y solo
       cuando el pacto venía en el primer argumento, y la revisión de plata
       encontró tres maneras de cobrar dos veces:
         · el lado SIN pacto ganaba el choque y el pacto entraba igual, porque
           el bucle de abajo copia sin preguntar un campo que solo está allá:
           pacto + el abono del celular → 675.000 de capital por 625.000
           prestados, con la tarjeta diciendo «el pago acordado no entra»;
         · una prórroga del celular que el pacto no conocía se sumaba callada
           al pacto: 125.000 + 780.000 por un período que Joan acordó en
           155.000, y la tarjeta prometía el corte del 17-nov;
         · el perdón de capital de un pacto que perdió seguía restando (eso
           lo cierra el puente: capitalPerdonadoDe lee el plan vigente).
       LA REGLA, ahora:
         · lo que el lado del pacto NO conocía del otro —abonos sueltos,
           prórrogas (con su perdón de mora) y perdones de capital— no se suma
           nunca a una fila que conserva ese pacto: si el pacto es mío, en
           `fila` quedan solo los que el pacto conocía;
         · un planPagos con pacto NO se copia a una fila que no lo trae: si el
           pacto es del otro lado, `fila` («lo mío») se queda sin él, sin su
           perdón y sin los abonos de su cuota (viajan con su plan, regla del
           16/17-oct);
         · y en los dos casos sale UN pisable, `pagoAcordado`, que dice en
           pesos y fechas lo que trae cada lado: el pago acordado, o «sin pago
           acordado», y lo que el pacto del otro no conocía. Es lo que las
           tarjetas de los dos aparatos le leen a Joan antes de elegir.
       La única excepción es la de no tener NADA que decidir: un lado no tiene
       plan, no anotó plata que el pacto no conociera y no hay ningún otro
       campo en discusión. Ese lado simplemente va atrás: la fila con el pacto
       es la del otro lado entera (sus campos son iguales y sus listas de plata
       ya estaban allá), y hacer de eso un choque enseñaría a Joan a tocar
       «lo mío» sin leer — que es justo cuando se pierde un pacto. */
    var ppM = tiene(m, 'planPagos') ? m.planPagos : undefined;
    var ppS = tiene(s, 'planPagos') ? s.planPagos : undefined;
    var pactoM = conPacto(ppM), pactoS = conPacto(ppS);
    /* Lo que el pacto de un lado no conocía del otro. */
    var fueraDeS = pactoM ? fueraDelPacto(m, s, mapa) : fueraDelPacto(null);
    var fueraDeM = pactoS ? fueraDelPacto(s, m, mapa) : fueraDelPacto(null);
    var pactoDistinto = (pactoM || pactoS) && !igual(ppM, ppS);
    /* El pacto de s no se copia en el bucle de abajo: se decide después,
       cuando ya se sabe si hay algo más en discusión. */
    var pactoSPendiente = pactoS && !tiene(m, 'planPagos');

    var claves = {};
    Object.keys(m).forEach(function (k) { claves[k] = true; });
    Object.keys(s).forEach(function (k) { claves[k] = true; });
    Object.keys(claves).forEach(function (k) {
      if (tiene(mapa, k)) return;                 // ya se fusionó arriba
      if (igual(m[k], s[k])) return;              // dicen lo mismo: no hay nada que decidir
      /* 4-nov-2026 — UNA FOTO NUNCA ES UN CHOQUE. Desde que el puntero viaja, los dos
         lados pueden traer cosas distintas sin que nadie haya decidido nada: el
         celular sube null donde no la tiene, una ficha de antes no trae el campo, la
         nube dice «otro aparato» donde aquí está el puntero. Preguntarle a Joan por
         eso le enseña a tocar sin leer, y aquí no hay plata: queda lo que más dice. */
      if (CAMPOS_FOTO.indexOf(k) >= 0) {
        if (rangoDeFoto(s[k]) > rangoDeFoto(m[k])) fila[k] = clonar(s[k]);
        return;
      }
      if (k === 'planPagos' && pactoSPendiente) return;  // el pago acordado de allá: ver abajo
      /* 24-dic-2026 — EL ENLACE DE PAGO TAMPOCO ES UN CHOQUE (panel/enlaces-pago-crm.js).
         No es plata y dura unas horas: manda el último que se puso, o que se quitó
         (quitarlo deja su marca con la hora, no un hueco). Preguntarle a Joan cuál de los
         dos quiere sería preguntarle por uno que ya se venció. */
      if (k === 'enlacePago') {
        if (String(objeto(s[k]).puesto || '') > String(objeto(m[k]).puesto || '')) fila[k] = clonar(s[k]);
        return;
      }
      /* 9-nov-2026 — LO QUE JOAN DECIDIÓ DE LA PLATA QUE UN CIERRE NO CONOCIÓ
         (puente.decisionDelSobrante). Una decisión de un lado contra nada del otro no es un
         choque: el otro todavía no la sabe, y preguntarle a Joan «¿la decisión o nada?» le
         pedía escoger otra vez lo que ya escogió, y con «Dejar lo de la nube» la perdía (y la
         caja le volvía a preguntar). Se queda la decisión, con los dos botones. Es seguro:
         una decisión solo vale para la cifra y el cierre para los que se tomó, y si no son los
         de esta fila, el CRM vuelve a preguntar. Dos decisiones distintas sí son un choque, y
         la tarjeta dice cada una (subir.html y espejo.html). */
      /* 16-dic-2026 — y lo mismo cómo le llegó la plata al cliente (panel/pagos-tumipay-crm.js):
         es un hecho que el otro lado todavía no sabe, no una discusión. */
      if (HECHOS_DE_UN_LADO.indexOf(k) >= 0 && (m[k] == null || s[k] == null)) {
        if (m[k] == null) fila[k] = clonar(s[k]);
        return;
      }
      if (!tiene(m, k)) { fila[k] = clonar(s[k]); return; }  // solo está allá: no pisa nada
      pisables.push({ campo: k, mio: clonar(m[k]), suyo: clonar(s[k]) });
    });

    if (pactoDistinto || fueraDeS.total || fueraDeM.total) {
      var soloUnPlan = !tiene(m, 'planPagos') || !tiene(s, 'planPagos');
      /* «Nada en discusión» se mide con los campos que traen LOS DOS lados: un
         campo que solo tiene el primero sale en `pisables` y uno que solo tiene
         el segundo se copia, así que contarlos haría que «lo mío» y «lo de la
         nube» decidieran distinto lo mismo —y la tarjeta, que se arma desde un
         solo lado, mentiría sobre el otro botón—. */
      var enDiscusion = pisables.some(function (x) { return x.mio !== undefined && x.suyo !== undefined; });
      var nadaQueDecidir = soloUnPlan && !enDiscusion && !fueraDeS.total && !fueraDeM.total;
      if (nadaQueDecidir) {
        if (pactoSPendiente) fila.planPagos = clonar(ppS);
      } else {
        pisables.push({ campo: 'pagoAcordado', mio: ladoDelPacto(ppM, fueraDeM, m, s), suyo: ladoDelPacto(ppS, fueraDeS, s, m) });
        if (pactoM) {
          /* Mi pacto se queda: lo que no conocía del otro lado no entra. */
          quitarDeFila(fila, 'abonosCapital', fueraDeS.abonos, mapa);
          quitarDeFila(fila, 'prorrogas', fueraDeS.prorrogas, mapa);
          quitarDeFila(fila, 'condonaciones', fueraDeS.perdones.concat(fueraDeS.acompanan), mapa);
        } else if (pactoS) {
          /* El pacto de allá no entra a «lo mío»: ni su plan (el bucle no lo
             copió), ni su perdón de capital, ni los abonos de su cuota. */
          var deAlla = fueraDelPacto(m, s, mapa);
          quitarDeFila(fila, 'condonaciones', deAlla.perdones, mapa);
          if (!pactoM && !tiene(m, 'planPagos')) quitarDeFila(fila, 'abonosCapital', deAlla.deCuota, mapa);
        }
      }
    }

    /* 9-nov-2026 — y la foto de un cruce deshecho no vuelve por la fusión (ver
       fotoSoltadaPorCruces): ni con «lo mío» ni con «lo de la nube». */
    if (mapa.cruces) {
      var soltada = fotoSoltadaPorCruces([m.cruces, s.cruces]);
      CAMPOS_FOTO.forEach(function (k) { if (soltada(fila[k])) delete fila[k]; });
    }
    return { fila: fila, pisables: pisables, hayChoque: pisables.length > 0 };
  }

  /* 22-oct-2026 (revisión) — LAS PIEZAS DE LA REGLA DEL PAGO ACORDADO, de
     arriba. Un plan «con pacto» es el que armó puente.pactarProximoPago. */
  function conPacto(pp) {
    return !!pp && typeof pp === 'object' && !!pp.pacto && typeof pp.pacto === 'object';
  }
  /* Lo que `trae` tiene y `conoce` no, en las listas que mueven la plata de
     un pacto: abonos sueltos a capital (sin cuota), abonos de cuota, prórrogas
     (y los perdones de mora o costo de esas prórrogas: `sobre:'prorroga'` del
     mismo día) y perdones de capital. `total` cuenta solo lo que es plata que
     entró —abonos sueltos y prórrogas—: es lo que la tarjeta nombra.
     Sin `conoce`, la respuesta vacía. */
  function fueraDelPacto(conoce, trae, mapa) {
    var r = { abonos: [], deCuota: [], prorrogas: [], perdones: [], acompanan: [], total: 0 };
    if (!conoce) return r;
    var mp = objeto(mapa);
    /* 9-nov-2026 — «lo conoce» CUENTA (revisión de plata-e1). Desde que dos abonos
       iguales son dos (conSusRepetidos), conocer uno de 50.000 no es conocer dos: con
       un sí o no, el segundo, hecho después del pacto, entraba callado a la fila del
       pacto y la tarjeta no decía nada. Cada uno que conoce tapa a UNO del otro lado. */
    var ya = function (l, campos) {
      var k = {};
      lista(l).forEach(function (x) { var q = identidad(x, campos); k[q] = (k[q] || 0) + 1; });
      return function (x) {
        var q = identidad(x, campos);
        if (k[q] > 0) { k[q]--; return true; }
        return false;
      };
    };
    var conoceAb = ya(conoce.abonosCapital, mp.abonosCapital);
    var conocePr = ya(conoce.prorrogas, mp.prorrogas);
    var conoceCo = ya(conoce.condonaciones, mp.condonaciones);
    var esObj = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
    lista(trae.abonosCapital).forEach(function (x) {
      if (!esObj(x) || conoceAb(x)) return;
      if (x.cuotaPlan == null || x.cuotaPlan === '') r.abonos.push(x); else r.deCuota.push(x);
    });
    r.prorrogas = lista(trae.prorrogas).filter(function (x) { return esObj(x) && !conocePr(x); });
    var dias = {};
    r.prorrogas.forEach(function (x) { dias[texto(x.fecha).slice(0, 10)] = true; });
    lista(trae.condonaciones).forEach(function (x) {
      if (!esObj(x) || conoceCo(x)) return;
      /* 30-oct-2026 — y la del cierre con «Se lo perdoné» (sobre:'cierre'),
         aunque no perdone capital: es un hecho del cierre de ese plan, y un
         pacto que no lo conocía no lo trae. */
      if (num(x.capital) > 0 || x.sobre === 'cierre') r.perdones.push(x);
      else if (x.sobre === 'prorroga' && dias[texto(x.fecha).slice(0, 10)]) r.acompanan.push(x);
    });
    r.total = r.abonos.length + r.prorrogas.length;
    return r;
  }
  /* 4-nov-2026 — DOS IGUALES DE UN MISMO LADO NO SE FUNDEN. fusionarListas quita los
     repetidos también dentro de un mismo lado, y los abonos y comprobantes de antes no
     traen id: dos abonos de 50.000 el mismo día, anotados por el mismo aparato, tenían la
     misma identidad. Se veían bien en la pantalla (el capital los suma) hasta el día en que
     esa ficha chocaba: al juntarla, aunque los dos lados trajeran los dos, quedaba uno, y el
     capital subía 50.000 sin que nadie hubiera tocado nada. Lo encontró la prueba de la
     cartera grande (la-cartera-de-antes-no-cambia), juntando una ficha consigo misma.
     A esos abonos no se les pone id, porque se quedan como están; lo que cambia es que
     juntar ya no se los come. La regla: de cada identidad quedan tantos como tenga el lado
     que más tiene. Un abono de antes en los dos aparatos sigue siendo uno, y uno de un
     lado con dos del otro son dos: ese lado ya los conocía. */
  function conSusRepetidos(juntos, mias, suyas, campos) {
    var grupos = function (l) {
      var g = {};
      lista(l).forEach(function (x) { var k = identidad(x, campos); (g[k] = g[k] || []).push(x); });
      return g;
    };
    var gm = grupos(mias), gs = grupos(suyas);
    var salida = [];
    lista(juntos).forEach(function (x) {
      var k = identidad(x, campos);
      var a = gm[k] || [], b = gs[k] || [];
      var mayor = a.length >= b.length ? a : b;
      salida.push(x);
      /* El primero ya está (con lo que fusionarListas le completó). Los demás, tal como los
         tiene ese lado: dos comprobantes iguales pueden llevar fotos distintas. */
      for (var i = 1; i < mayor.length; i++) salida.push(clonar(mayor[i]));
    });
    return salida;
  }

  /* 4-nov-2026 — DESDE v143 EL ABONO SUELTO NACE CON id, y mientras un aparato siga
     con la app de antes, el mismo pago puede estar anotado con id de un lado y sin
     id del otro. Sus identidades ya no casan: entrarían los dos y el capital bajaría
     dos veces por un solo pago. Hasta hoy, ese caso era UN abono (fecha + monto), y
     tiene que seguir siéndolo.
     Empareja lo que cada lado trae y el otro no, uno a uno: mismo día, mismo monto y
     uno con id contra uno sin id. Se queda el de quien junta, tal como estaba: a un
     abono de antes no se le inventa un id.
     LO QUE NO EMPAREJA: lo que está en los dos lados (ya es uno, y un abono nuevo del
     mismo monto es otro pago); dos de un mismo aparato (los anotó él: son dos); y los
     de una cuota (`cuotaPlan`), donde un abono parcial con id y el cierre sin id del
     mismo monto son plata distinta, y que ya tienen su regla, «LOS ABONOS DE LAS CUOTAS
     VIAJAN CON SU planPagos». Si en el rato de las dos versiones eran dos pagos
     de verdad, se cuentan como uno: es lo que pasaba hasta hoy, y es el error que se
     corrige volviendo a anotar. El otro, duplicarlo, deja debiendo de menos sin que
     nadie lo note. */
  function sinGemelosDeVersion(juntos, mias, suyas, campos, mismoPago) {
    var suelto = function (x) {
      return !!x && typeof x === 'object' && !Array.isArray(x) && (x.cuotaPlan == null || x.cuotaPlan === '');
    };
    var conId = function (x) { return x.id != null && x.id !== ''; };
    var llave = function (x) { return identidad(x, campos); };
    var dia = function (x) { return JSON.stringify([x.fecha === undefined ? null : x.fecha, x.monto === undefined ? null : x.monto]); };
    /* 9-nov-2026 — CUÁNTAS VECES, NO SI ESTÁ (revisión de plata-e1). Antes era un sí o
       no: con dos abonos sin id del mismo día y monto, bastaba uno en común para que el
       otro nunca fuera candidato. [a] contra [-,-] daba [a,-], bien; pero juntar otra vez
       ese resultado con el mismo [-,-] daba tres abonos, y [-,-] contra [-,n] también:
       350.000 de capital por dos pagos de 50.000. Ahora «solo de un lado» es lo que ese
       lado trae DE MÁS de cada identidad, igual que cuenta conSusRepetidos. */
    var cuenta = function (l) {
      var k = {};
      lista(l).forEach(function (x) { var q = llave(x); k[q] = (k[q] || 0) + 1; });
      return k;
    };
    var deMas = function (l, otra) {
      var vistos = {};
      return lista(l).filter(function (x) {
        if (!suelto(x)) return false;
        var q = llave(x);
        vistos[q] = (vistos[q] || 0) + 1;
        return vistos[q] > (otra[q] || 0);
      });
    };
    var soloMias = deMas(mias, cuenta(suyas));
    var soloSuyas = deMas(suyas, cuenta(mias));
    var usadas = {}, sobran = {}, libres = [];
    soloSuyas.forEach(function (x) {
      for (var i = 0; i < soloMias.length; i++) {
        if (!usadas[i] && conId(soloMias[i]) !== conId(x) && dia(soloMias[i]) === dia(x)) {
          usadas[i] = true;
          sobran[llave(x)] = (sobran[llave(x)] || 0) + 1;
          return;
        }
      }
      libres.push(x);
    });
    /* 9-nov-2026 — ¿EL MISMO PAGO ANOTADO EN LOS DOS APARATOS? (revisión de plata-e1).
       Con la app nueva en los dos, un pago de 100.000 que Joan anota en el computador y
       el cobrador en el celular trae dos ids distintos: quedan dos abonos, y ninguna
       tarjeta lo decía. Desde los datos no se distingue de DOS pagos reales del mismo
       monto, uno en cada aparato, que es justo lo que E1 vino a arreglar (el plan, riesgo
       14: 400.000 y no 450.000). Así que aquí no se decide: los dos se quedan, como
       manda E1, y quien llama recibe la pareja en `mismoPago` para PREGUNTAR. Las
       tarjetas lo dicen, y «Dejar lo de la nube» deja uno solo (ver fusionarConLoMio en
       panel/subir.html). Solo entre lo que cada lado trae de más: dos de un mismo
       aparato los anotó él. */
    if (Array.isArray(mismoPago)) {
      libres.forEach(function (x) {
        if (!conId(x)) return;
        for (var i = 0; i < soloMias.length; i++) {
          if (!usadas[i] && conId(soloMias[i]) && dia(soloMias[i]) === dia(x)) {
            usadas[i] = true;
            mismoPago.push({ mio: soloMias[i], suyo: x });
            return;
          }
        }
      });
    }
    /* Se saca uno por pareja, no todos los de esa identidad: dos de antes del otro lado
       contra uno de aquí son dos pagos, no uno. */
    return lista(juntos).filter(function (x) {
      if (!suelto(x) || !sobran[llave(x)]) return true;
      sobran[llave(x)]--;
      return false;
    });
  }
  /* Saca de una lista de `fila` los elementos de `quitar`, por su identidad: tantos como
     traiga `quitar` (9-nov-2026). Antes sacaba todos los de esa identidad, y con dos
     abonos iguales, uno conocido por el pacto y otro no, se habría llevado los dos. */
  function quitarDeFila(fila, nombre, quitar, mapa) {
    if (!Array.isArray(fila[nombre]) || !lista(quitar).length) return;
    var campos = objeto(mapa)[nombre], fuera = {};
    quitar.forEach(function (x) { var q = identidad(x, campos); fuera[q] = (fuera[q] || 0) + 1; });
    fila[nombre] = fila[nombre].filter(function (x) {
      var q = identidad(x, campos);
      if (fuera[q] > 0) { fuera[q]--; return false; }
      return true;
    });
  }
  /* Un lado del choque del pago acordado, en una línea con fechas ISO y pesos
     sin puntos (las pantallas los ponen como los lee Joan):
       «pago acordado $280000 el 2026-11-20, perdonando $10000 de capital»
       «sin pago acordado: abono 2026-11-05 $50000 · prórroga 2026-10-31 $125000»
     Lo que va después de los dos puntos es lo que el pacto del otro lado no
     conocía: con ese lado, entra; con el otro, no.

     23-oct-2026 — EL MONTO ES EL DEL ACUERDO VIGENTE, NO EL TOTAL DE LA CUOTA.
     Decía `cuota.total`, y al volver a acordar después de un abono la cuota
     guarda su costo como «lo que ya pagó en abonos + lo que se cobra ese día»
     y su capital sin restar lo abonado (puente.pactarProximoPago): Joan
     acordaba 200.000 el 26-nov sobre una cuota a la que ya le habían entrado
     100.000, y la tarjeta del choque —el texto que lee para elegir lado— decía
     «pago acordado $300.000». El monto es el `a.total` del ÚLTIMO cambio con
     pacto: el número que Joan escribió y que el puente confirmó al guardarlo.
     Si después del acuerdo entraron abonos a esa cuota, se dice también lo
     que ya entró y lo que falta («; ya abonó $100000 y faltan $180000»), que
     es lo que el cliente paga ese día. `deLado` es la fila de ese mismo lado:
     los abonos de la cuota viajan con su plan.
     Cuánto entró ANTES del último acuerdo sale de la misma cuota: el puente la
     guarda con total = lo pagado antes + lo acordado, así que
     antes = cuota.total − a.total (exacto: el pacto no se guarda si la cuenta
     de su fecha no da lo que Joan escribió). Y antes del acuerdo no pudo haber
     recargo pagado: un pago vencido no se vuelve a acordar. La app del
     cliente dice lo mismo con el puente (pactoVigente y liquidarCiclo); esta
     cuenta vive acá porque nube.js no carga el puente, y
     pacto-en-la-nube.test.js compara lo que falta con liquidarCiclo.

     23-oct-2026 — «YA ABONÓ» ES SOLO LO DE ESTE LADO. Las pantallas meten
     esta línea dentro de lo que «no entra» con el otro botón y piden volver a
     anotar «esa plata». Pero un abono de la cuota que el OTRO lado también
     tiene (el mismo, entero: jsonCanonico, la vara de la regla de los abonos
     de cuotas de arriba) no se pierde con ninguno de los dos botones. El caso
     de la revisión: abono A de 100.000 en los dos aparatos, el computador
     vuelve a acordar 200.000 y el otro CRM anota B de 50.000; este lado decía
     «ya abonó $150000 … no entra», Joan volvía a anotar los 150.000 y el
     26-nov la cuenta pedía 50.000 en vez de 150.000. Ahora «ya abonó» dice lo
     que entró después del acuerdo y SOLO tiene este lado, y lo compartido va
     aparte, con lo que hace: «; ya abonó $50000 y faltan $130000 (los otros
     $100000 abonados también los tiene el otro lado y se quedan con los
     dos)», o sin nada propio, «; faltan $180000 (los $100000 abonados…)».
     `faltan` no cambia: es lo que el cliente paga ese día con este lado.
     Cuánto de lo que entró después del acuerdo es SOLO de este lado:
     min(lo de después, lo que solo tiene este lado). Lo que tienen los dos es
     de antes de que los aparatos dejaran de verse; si el acuerdo vigente de
     este lado es anterior a eso, todo lo propio entró después del acuerdo, y
     si es posterior, todo lo de después del acuerdo es propio. En los dos
     casos el mínimo da justo. `otroLado` es la fila del otro aparato. */
  function ladoDelPacto(pp, fuera, deLado, otroLado) {
    var t;
    if (conPacto(pp)) {
      var cs = lista(pp.cuotas).filter(function (c) { return !!c && typeof c === 'object'; });
      var c = cs.filter(function (x) { return !x.pagado; })[0] || cs[cs.length - 1];
      var perdona = lista(pp.cambios).reduce(function (a, x) {
        return a + (x && x.pacto ? Math.max(0, Math.round(num(x.perdona))) : 0);
      }, 0);
      var pactos = lista(pp.cambios).filter(function (x) { return !!x && typeof x === 'object' && !!x.pacto; });
      var ult = pactos[pactos.length - 1];
      var total = c ? Math.round(num(c.total)) : 0;
      /* Sin el cambio del pacto (no lo hubo fuera de datos rotos), lo único
         que hay es la cuota. */
      var acordado = (ult && ult.a && ult.a.total != null && isFinite(Number(ult.a.total)))
        ? Math.round(Number(ult.a.total)) : total;
      var abonos = '';
      if (c && !c.pagado) {
        var enElOtro = {};
        lista(otroLado && otroLado.abonosCapital).forEach(function (x) {
          if (x && typeof x === 'object') enElOtro[jsonCanonico(x)] = true;
        });
        var aLaCuota = 0, entro = 0, soloAca = 0;
        lista(deLado && deLado.abonosCapital).forEach(function (x) {
          if (!x || typeof x !== 'object' || x.cuotaPlan == null || x.cuotaPlan === '' ||
              texto(x.cuotaPlan) !== texto(c.n)) return;
          var r = x.recibido != null ? num(x.recibido) : num(x.monto) + num(x.costoPagado) + num(x.moraPagada);
          aLaCuota += num(x.monto) + num(x.costoPagado);
          entro += r;
          if (!enElOtro[jsonCanonico(x)]) soloAca += r;
        });
        var desde = Math.round(entro) - Math.max(0, total - acordado);
        if (desde > 0) {
          var propio = Math.min(desde, Math.round(soloAca)), compartido = desde - propio;
          var falta = Math.max(0, total - Math.round(aLaCuota));
          abonos = (propio > 0 ? '; ya abonó $' + propio + ' y faltan $' + falta : '; faltan $' + falta) +
            (compartido > 0 ? ' (los ' + (propio > 0 ? 'otros ' : '') + '$' + compartido +
              ' abonados también los tiene el otro lado y se quedan con los dos)' : '');
        }
      }
      t = 'pago acordado' + (c ? ' $' + acordado + ' el ' + texto(c.fecha).slice(0, 10) +
          (c.pagado ? ' (ya pagado)' : '') : '') +
        (perdona ? ', perdonando $' + perdona + ' de capital' : '') + abonos;
    } else {
      t = 'sin pago acordado';
    }
    var f = fuera || { abonos: [], prorrogas: [] };
    var cosas = f.abonos.map(function (x) { return 'abono ' + texto(x.fecha).slice(0, 10) + ' $' + Math.round(num(x.monto)); })
      .concat(f.prorrogas.map(function (x) { return 'prórroga ' + texto(x.fecha).slice(0, 10) + ' $' + Math.round(num(x.monto)); }));
    return cosas.length ? t + ': ' + cosas.join(' · ') : t;
  }

  /* =========================================================================
   * PARTE PURA — 6. LA COLA DE SALIDA
   *
   * La cola es un ARRAY de cambios ya hechos en este aparato y todavía no
   * confirmados por el servidor. Cada cambio:
   *
   *   {tabla:'creditos'|'socios'|'respaldados'|'ajustes',
   *    id | clave, datos, revision_base, borrado, cuando, que}
   *
   * Por qué un array y no "el db entero pendiente": porque hay que poder sacar
   * de la cola EXACTAMENTE las filas que el servidor confirmó y dejar adentro
   * las que chocaron. Un "pendiente: sí/no" global no distingue, y el primer
   * choque obligaría a reintentar todo o a perder algo.
   *
   * Se guarda en disco en cada cambio (ver encolarYGuardar): si el celular se
   * queda sin señal en la mitad de una cuadra, o Joan cierra la pestaña, la
   * cola está en localStorage['joan_panel_cola'] y sigue ahí mañana.
   * =======================================================================*/

  function colaVacia() { return []; }
  function llaveDeCambio(c) {
    var t = texto(c && c.tabla) || 'socios';
    return t + '' + texto(c && (t === 'ajustes' ? c.clave : c.id));
  }

  /**
   * Mete un cambio en la cola y devuelve una cola NUEVA (no muta la que
   * recibe). Si ya había un cambio pendiente para esa misma fila:
   *   · se queda el DATO MÁS NUEVO (es el estado actual de la fila), y
   *   · se conserva el revision_base del PRIMERO.
   * Lo segundo es la línea que hace que el choque se detecte: revision_base es
   * "contra qué versión del servidor empecé a trabajar". Si cada edición local
   * lo refrescara, el segundo intento pasaría como si nada y le pisaría al otro
   * aparato lo que hizo en el medio.
   */
  function encolar(cola, cambio) {
    var salida = lista(cola).map(clonar);
    var c = clonar(objeto(cambio));
    if (!c.tabla) c.tabla = 'socios';
    if (!c.cuando) c.cuando = new Date().toISOString();
    var llave = llaveDeCambio(c);
    for (var i = 0; i < salida.length; i++) {
      if (llaveDeCambio(salida[i]) !== llave) continue;
      /* Manda el revision_base del PRIMERO, incluso cuando es null: null quiere
         decir "esta fila la creé yo y el servidor no la tiene". Si la segunda
         edición lo cambiara, una fila creada a la vez en los dos aparatos
         entraría pisando en vez de avisar. */
      if (tiene(salida[i], 'revision_base')) c.revision_base = salida[i].revision_base;
      salida[i] = c;
      return salida;
    }
    salida.push(c);
    return salida;
  }

  /** El lote que sale de la cola, listo para panel_empujar. */
  function loteDeCola(cola) {
    var lote = { socios: [], creditos: [], respaldados: [], ajustes: [], omitidas: [] };
    lista(cola).forEach(function (c) {
      if (!c) return;
      var t = texto(c.tabla);
      if (t === 'ajustes') {
        if (!c.clave) { lote.omitidas.push({ tabla: t, motivo: 'el ajuste no tiene clave' }); return; }
        lote.ajustes.push({ clave: String(c.clave), datos: clonar(c.datos), revision_base: c.revision_base == null ? null : num(c.revision_base) });
        return;
      }
      if (TABLAS.indexOf(t) < 0) { lote.omitidas.push({ tabla: t, motivo: 'tabla desconocida' }); return; }
      if (c.id == null) { lote.omitidas.push({ tabla: t, motivo: 'el cambio no tiene id' }); return; }
      lote[t].push({
        id: String(c.id), datos: clonar(c.datos),
        revision_base: c.revision_base == null ? null : num(c.revision_base),
        borrado: !!c.borrado
      });
    });
    return lote;
  }

  /**
   * Saca de la cola SOLO lo que el servidor confirmó. Lo que chocó se queda
   * adentro (marcado), y lo que ni se intentó también.
   *
   * Es la regla más importante del archivo: una fila sale de la cola cuando el
   * servidor dice su número de revisión nueva, y nunca antes. Si la respuesta
   * llega a medias, si el celular pierde la señal en la mitad, si la pestaña se
   * cierra — lo que no se confirmó sigue esperando.
   */
  /* =========================================================================
   * EL COBRO DEL MARTES — 23-sep-2026
   *
   * Esta función borraba de la cola TODO lo que el servidor confirmara, por
   * llave (tabla+id), sin mirar si lo que hay en la cola AHORA es lo mismo que
   * se mando. Y la cola guarda el ESTADO de la fila, no una lista de
   * operaciones: `encolar` REEMPLAZA la entrada que hubiera (`salida[i] = c`).
   *
   * Así que:
   *   t0  se manda el crédito P1 marcado como pagado;
   *   t1  mientras la petición viaja —dos segundos en la calle, mala señal—
   *       Joan registra un abono de 50.000 sobre ese mismo crédito, y la
   *       entrada de la cola pasa a ser pagado + abono;
   *   t2  llega la confirmación de lo de t0 y se borra la entrada ENTERA.
   *
   * El abono se va sin haber subido nunca. Y en la MISMA vuelta, `bajar` se
   * trae del servidor la fila sin el abono y la escribe encima, porque
   * `aplicarPaquete` reemplaza la fila completa. Lo único que protegía el
   * trabajo sin subir era volver a aplicar la cola encima — y ya no estaba en
   * la cola. Cincuenta mil pesos, sin choque, sin aviso, con la pantalla
   * impecable y en cero pendientes.
   *
   * LA CURA: una entrada solo se saca si lo que hay en ella es EXACTAMENTE lo
   * que se mando. Por eso hace falta el tercer argumento — sin el lote no hay
   * con qué comparar, y la función no tiene forma de distinguir «confirmado»
   * de «confirmado y sin tocar desde entonces».
   *
   * Y lo que sobrevive se REAPUNTA a la revisión recién confirmada. Sin eso el
   * cobro no se perdería, pero chocaría en cada vuelta contra una revisión que
   * el servidor ya dejó atrás — para siempre. Es el mismo cuidado que ya esta
   * escrito en el espejo al resolver un choque a mano.
   * ======================================================================== */
  /* =========================================================================
   * EL FRENO DE BORRADOS — 23-sep-2026
   *
   * `armarLote` fabrica los borrados por RESTA: lo que está en el espejo y no
   * está en la cartera, se manda con `{borrado:true}` y la revisión BUENA. El
   * servidor lo acepta sin choque, porque desde su lado es indistinguible de un
   * borrado legítimo.
   *
   * Eso está bien mientras la cartera sea la verdad. El problema es todo lo que
   * puede dejarla momentáneamente incompleta sin que nadie lo note: importar un
   * respaldo viejo, dos pestañas del CRM abiertas, `traer.html` escribiendo la
   * cartera, o `modoEquipo()`, que vacía `DB` entera A PROPÓSITO para que nadie
   * que abra el computador de Joan se lleve la cartera colgando de una variable.
   *
   * Contra los tres primeros ya hay cura donde nacen: importar y traer borran el
   * espejo. Pero enumerar disparadores es una carrera que se pierde — basta uno
   * nuevo para volver a empezar. Este freno no pregunta POR QUÉ faltan filas:
   * mira CUÁNTAS, y si son demasiadas no deja salir el envío.
   *
   * Los dos topes tienen motivos distintos. El de filas atrapa la cartera que se
   * vació del todo aunque sea diminuta; el de porcentaje atrapa la que perdió un
   * pedazo grande aunque sean muchas filas. Con uno solo, una cartera de seis
   * socios que se queda en cero pasaría por el del porcentaje, y una de mil que
   * pierde la mitad pasaría por el de filas.
   *
   * No decide: informa. Quien llama enseña los nombres y pregunta. Un borrado de
   * verdad se confirma en un clic; uno fabricado por una cartera a medias no se
   * confirma nunca, porque Joan no reconoce esos nombres.
   * ======================================================================== */
  function frenoDeBorrados(lote, espejo, opciones) {
    var o = objeto(opciones);
    var topeSocios = o.topeSocios == null ? 3 : num(o.topeSocios);
    var topePct = o.topePct == null ? 5 : num(o.topePct);
    var l = objeto(lote), e = normalizarEspejo(espejo);

    var borran = [];
    TABLAS.forEach(function (t) {
      lista(l[t]).forEach(function (f) {
        if (f && f.borrado) borran.push({ tabla: t, id: texto(f.id) });
      });
    });

    var enEspejo = 0;
    TABLAS.forEach(function (t) { enEspejo += Object.keys(objeto(e[t])).length; });

    /* Sin espejo, el porcentaje no significa nada —no hay contra qué restar—
       y se deja en 0. El tope de socios SÍ sigue valiendo: cincuenta borrados
       son cincuenta borrados, venga el espejo de donde venga. */
    var pct = enEspejo ? (borran.length * 100) / enEspejo : 0;
    var socios = 0;
    borran.forEach(function (b) { if (b.tabla === 'socios') socios++; });

    var motivo = '';
    if (socios > topeSocios) motivo = 'socios';
    else if (pct > topePct) motivo = 'porcentaje';

    return {
      borran: borran, cuantos: borran.length, socios: socios,
      enEspejo: enEspejo, pct: Math.round(pct * 10) / 10,
      pasa: !motivo, motivo: motivo,
      topeSocios: topeSocios, topePct: topePct
    };
  }

  function quitarDeCola(cola, respuesta, loteEnviado) {
    var r = objeto(respuesta), confirmadas = {};
    lista(r.revisiones).forEach(function (rev) {
      if (rev) confirmadas[texto(rev.tabla) + '' + texto(rev.id)] = rev;
    });
    var chocadas = {};
    lista(r.choques).forEach(function (ch) {
      if (ch) chocadas[texto(ch.tabla) + '' + texto(ch.id)] = ch;
    });

    /* Lo que de verdad viajó, indexado por la misma llave que usa la cola. */
    var enviadas = null;
    if (loteEnviado) {
      enviadas = {};
      var l = objeto(loteEnviado);
      TABLAS.forEach(function (t) {
        lista(l[t]).forEach(function (f) { enviadas[t + '' + texto(f && f.id)] = f; });
      });
      lista(l.ajustes).forEach(function (a) { enviadas['ajustes' + texto(a && a.clave)] = a; });
    }

    /* Se queda en la cola si: no lo confirmaron; o lo confirmaron pero lo que
       hay ahora no es lo que se mandó. `enviadas === null` es el caso de quien
       llama sin el lote —hoy solo las pruebas de la función pura—: ahí no se
       puede comparar y se conserva el comportamiento de antes. El centinela de
       `pruebas/el-cobro-del-martes.test.js` vigila que el ciclo de verdad SÍ lo
       pase. */
    function sigueEnLaCola(c) {
      var k = llaveDeCambio(c);
      if (!confirmadas[k]) return true;
      if (!enviadas) return false;
      var env = enviadas[k];
      if (!env) return true;            // confirmaron algo que no mandamos
      return jsonCanonico(c.datos) !== jsonCanonico(env.datos)
          || !!c.borrado !== !!env.borrado;
    }

    return lista(cola).map(clonar).filter(sigueEnLaCola).map(function (c) {
      var k = llaveDeCambio(c);
      var rev = confirmadas[k];
      if (rev) {
        /* Sobrevivió a una confirmación: es trabajo hecho DURANTE el viaje. */
        c.revision_base = num(rev.revision);
        delete c.choque; delete c.choque_en;
      }
      var ch = chocadas[k];
      if (ch) { c.choque = true; c.choque_en = ch.actualizado_en || null; }
      return c;
    });
  }

  /**
   * Cuántas cosas esperan subir. Es el número del aviso honesto de la pantalla
   * ("3 esperando subir"), así que cuenta FILAS que van a viajar: si Joan tocó
   * el mismo crédito tres veces, es una sola cosa pendiente.
   * Aguanta que le pasen la cola, un lote o un paquete: la pantalla no tiene
   * por qué saber en qué forma está lo pendiente.
   */
  function contarPendientes(cola) {
    if (!cola) return 0;
    if (Array.isArray(cola)) {
      var vistos = {}, n = 0;
      cola.forEach(function (c) {
        var k = llaveDeCambio(c);
        if (tiene(vistos, k)) return;
        vistos[k] = true; n++;
      });
      return n;
    }
    if (typeof cola !== 'object') return 0;
    if (Array.isArray(cola.cambios)) return contarPendientes(cola.cambios);
    if (Array.isArray(cola.cola)) return contarPendientes(cola.cola);
    return tamanoLote(cola);
  }

  /**
   * Las dos versiones de cada choque, juntas y listas para guardar ANTES de
   * mostrarle nada a nadie. `mio` es lo que este aparato quiso escribir y
   * `suyo` lo que había en el servidor: mientras Joan decide, las dos están en
   * el disco. Ninguna se puede evaporar por cerrar la pestaña.
   */
  function choquesDe(lote, respuesta, dispositivo) {
    var l = objeto(lote), r = objeto(respuesta), mios = {};
    TABLAS.forEach(function (t) {
      lista(l[t]).forEach(function (f) { mios[t + '' + idDe(f)] = f && f.datos; });
    });
    lista(l.ajustes).forEach(function (a) { mios['ajustes' + texto(a && a.clave)] = a && a.datos; });
    return lista(r.choques).map(function (ch) {
      var llave = texto(ch && ch.tabla) + '' + texto(ch && ch.id);
      return {
        tabla: texto(ch && ch.tabla),
        id: texto(ch && ch.id),
        mio: clonar(mios[llave] === undefined ? null : mios[llave]),
        suyo: clonar(ch && ch.datos_servidor),
        revision_servidor: num(ch && ch.revision_servidor),
        actualizado_por: (ch && ch.actualizado_por) || null,
        actualizado_en: (ch && ch.actualizado_en) || null,
        dispositivo: dispositivo || null,
        cuando: new Date().toISOString(),
        resuelto_como: null
      };
    });
  }

  /* =========================================================================
   * PARTE CON RED — de acá para abajo solo corre en el navegador.
   *
   * Nada de esto se ejecuta al cargar el archivo: en node, `require` de
   * panel/nube.js no toca localStorage ni fetch. Por eso todas las lecturas de
   * disco están DENTRO de las funciones y ninguna afuera.
   * =======================================================================*/

  function almacen() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return null;
      return localStorage;
    } catch (e) { return null; }   // Safari en privado tira al leer la propiedad
  }
  function leerJSON(llave, porDefecto) {
    var a = almacen();
    if (!a) return porDefecto;
    try {
      var t = a.getItem(llave);
      return t ? JSON.parse(t) : porDefecto;
    } catch (e) { return porDefecto; }
  }
  function escribirJSON(llave, valor) {
    /* El cinturón de seguridad de todo el archivo. Si algún día alguien escribe
       acá la llave del Panel por descuido, se le cae la prueba y no la cartera
       de Joan. */
    if (llave === LLAVE_PANEL_PROHIBIDA_DE_ESCRIBIR) {
      throw new Error('nube.js no escribe nunca en ' + LLAVE_PANEL_PROHIBIDA_DE_ESCRIBIR + ': ahí vive la cartera del Panel.');
    }
    var a = almacen();
    if (!a) return false;
    try { a.setItem(llave, JSON.stringify(valor)); return true; }
    catch (e) { return false; }    // sin espacio: quien llama decide qué decir
  }

  /* ------------------------------------------------------------- conexión */
  function config() {
    var c = objeto(leerJSON(LLAVE_CONFIG, {}));
    return { url: texto(c.url).replace(/\/+$/, ''), anon: texto(c.anon), clave: texto(c.clave) };
  }
  /** Guarda url y llave anónima CONSERVANDO `clave`, que es de la
      sincronización vieja con los socios y la sigue usando crm.html. */
  function guardarConfig(nueva) {
    var vieja = objeto(leerJSON(LLAVE_CONFIG, {}));
    var n = objeto(nueva);
    var c = {
      url: texto(n.url !== undefined ? n.url : vieja.url).replace(/\/+$/, ''),
      anon: texto(n.anon !== undefined ? n.anon : vieja.anon),
      clave: texto(vieja.clave)     // NO se toca. Ver el comentario de LLAVE_CONFIG.
    };
    escribirJSON(LLAVE_CONFIG, c);
    return c;
  }
  function hayConexion() { var c = config(); return !!(c.url && c.anon); }
  /* 24-dic-2026 — CON QUIÉN PUEDE HABLAR ESTA PÁGINA. Su política (herramientas/rejas.js)
     nombra una sola nube y el navegador corta cualquier otra. Sin esta pregunta, una
     dirección mal copiada se guardaba y después lo único que salía era «Sin internet».
     Donde no hay página, o no trae política, no opina. */
  var NO_ES_TU_NUBE = 'Esa dirección no es la de tu nube, y esta página no puede hablar con otra: no cambié nada. ' +
    'Revisa que esté bien copiada; si te mudaste de nube, pídele a Claude que ponga la nueva.';
  function esTuNube(url) {
    var con = null;
    try {
      var m = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      con = /(?:^|;)\s*connect-src([^;]*)/.exec(String((m && m.getAttribute('content')) || ''));
    } catch (e) { con = null; }
    if (!con) return true;
    try {
      var o = new URL(String(url)).origin;
      return o === location.origin || con[1].trim().split(/\s+/).indexOf(o) >= 0;
    } catch (e) { return false; }
  }

  /* --------------------------------------------------------------- errores */
  var SIN_RED = 'Sin internet. Lo que hiciste queda guardado y sube solo cuando vuelva.';
  var SESION_VENCIDA = 'Se venció la sesión. Entra otra vez.';
  function fallo(motivo, extra) {
    var e = mezclar({ motivo: motivo }, objeto(extra));
    return e;
  }
  /* Un solo sitio para traducir un error de Supabase a algo que Joan entienda,
     igual que errNube() en crm.html. Todo lo que sale de acá está escrito para
     que se pueda leer parado en la calle. */
  /* 23-dic-2026 — y ninguna frase nombra archivos, funciones ni lo que contestó el
     servidor: eso viaja en el error (`estado`, `cuerpo`, `que`), que no se pinta. */
  function motivoDe(estado, cuerpo) {
    var t = texto(cuerpo);
    if (estado === 404) return 'Tu nube todavía no tiene encendida esta parte. Pídele a Claude que la encienda.';
    if (estado === 401 || estado === 403) return SESION_VENCIDA;
    if (t.indexOf('no autorizado') >= 0) return 'Tu usuario entró bien, pero no está en la lista de dueños. Pídele a Claude que lo agregue.';
    if (t.indexOf('invalid_grant') >= 0 || t.indexOf('Invalid login') >= 0) return 'El correo o la contraseña no coinciden.';
    if (t.indexOf('Email logins are disabled') >= 0) return 'La entrada por correo está apagada en tu nube. Pídele a Claude que la prenda.';
    if (estado === 429) return 'Hubo muchos intentos seguidos. Espera unos minutos y vuelve a probar.';
    return 'La nube no pudo atender esto ahora. Espera un momento y vuelve a intentar.';
  }
  function pedir(url, opciones, quien) {
    if (typeof fetch !== 'function') return Promise.reject(fallo('Este navegador no puede hablar con la nube.'));
    if (typeof navigator === 'object' && navigator && navigator.onLine === false) return Promise.reject(fallo(SIN_RED, { sin_red: true }));
    return fetch(url, opciones).then(function (r) {
      return r.text().then(function (t) {
        var cuerpo = null;
        try { cuerpo = t ? JSON.parse(t) : null; } catch (e) { cuerpo = t; }
        if (r.ok) return cuerpo;
        throw fallo(motivoDe(r.status, t), { estado: r.status, cuerpo: cuerpo, que: quien });
      });
    }, function () {
      /* fetch solo rechaza cuando no hubo respuesta: sin red, DNS caído, CORS.
         Para el que está en la calle es siempre lo mismo, y lo que necesita
         saber es que no perdió nada. */
      throw fallo(SIN_RED, { sin_red: true });
    });
  }

  /* --------------------------------------------------------------- sesión */
  function sesion() {
    var s = leerJSON(LLAVE_SESION, null);
    if (!s || !s.access_token) return null;
    return s;
  }
  function guardarSesion(datos, correo) {
    var d = objeto(datos);
    if (!d.access_token) return null;
    var s = {
      access_token: d.access_token,
      refresh_token: d.refresh_token || (sesion() || {}).refresh_token || '',
      /* Se guarda el instante de vencimiento y no los segundos que faltaban:
         un `expires_in` guardado tal cual envejece en el disco y a la hora
         siguiente miente. */
      expira_en: Date.now() + (num(d.expires_in) || 3600) * 1000,
      correo: correo || (objeto(d.user).email) || (sesion() || {}).correo || ''
    };
    escribirJSON(LLAVE_SESION, s);
    return s;
  }
  function borrarSesion() {
    var a = almacen();
    if (a) { try { a.removeItem(LLAVE_SESION); } catch (e) { /* nada que hacer */ } }
  }
  function conectado() {
    var s = sesion();
    return !!(s && s.access_token && hayConexion());
  }

  function entrar(correo, contrasena) {
    var c = config();
    if (!c.url || !c.anon) return Promise.reject(fallo('Falta la conexión: la dirección y la llave pública de tu nube.'));
    return pedir(c.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.anon },
      body: JSON.stringify({ email: texto(correo).trim(), password: texto(contrasena) })
    }, 'entrar').then(function (r) {
      var s = guardarSesion(r, texto(correo).trim());
      if (!s) throw fallo('La nube no devolvió la sesión. Vuelve a intentar.');
      return s;
    });
  }

  function refrescar() {
    var c = config(), s = sesion();
    if (!s || !s.refresh_token) return Promise.reject(fallo(SESION_VENCIDA));
    return pedir(c.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.anon },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }, 'refrescar').then(function (r) {
      var n = guardarSesion(r, s.correo);
      if (!n) throw fallo(SESION_VENCIDA);
      return n;
    }, function (e) {
      /* 24-nov-2026 — SOLO SE BORRA SI EL SERVIDOR DIJO QUE NO. Antes se borraba
         ante CUALQUIER fallo de esta llamada: la señal que se cae justo entre
         el 401 y la renovación (un túnel, un ascensor), un 429 o un 5xx de
         Supabase dejaban el teléfono sin sesión y pidiendo la contraseña, sin
         que nadie la hubiera cerrado. Joan pidió el CRM «siempre abierto… como
         cuando tu abres whatsapp»: la sesión se queda mientras nadie haya dicho
         que ya no vale, y el fallo sale tal cual (con su `sin_red` o su estado)
         para que quien llamó reintente en vez de mandar a la puerta.
         Es el mismo arreglo de la sesión del cliente (app/sesion-socio.js, v160). */
      if (noEsUnNoDelServidor(e)) throw e;
      /* Si el refresh no sirve, la sesión local ya no vale para nada: dejarla
         puesta solo consigue que cada acción falle con un error distinto. */
      borrarSesion();
      throw fallo(SESION_VENCIDA);
    });
  }
  /* ¿El fallo NO es el servidor negando la sesión? Sin respuesta (sin_red), o
     una respuesta que habla del servidor y no de la sesión: 408 (tardó), 429
     (muchas llamadas) y los 5xx. Un 400/401/403 sí es un «no». */
  function noEsUnNoDelServidor(e) {
    if (!e) return false;
    if (e.sin_red) return true;
    var st = Number(e.estado) || 0;
    return st === 408 || st === 429 || st >= 500;
  }

  function salir() {
    var c = config(), s = sesion();
    var terminar = function () { borrarSesion(); return true; };
    if (!s || !c.url) return Promise.resolve(terminar());
    return pedir(c.url + '/auth/v1/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.anon, Authorization: 'Bearer ' + s.access_token },
      body: '{}'
    }, 'salir').then(terminar, terminar);   // salir SIEMPRE sale, haya red o no
  }

  /* ------------------------------------------------------------------ rpc */
  /**
   * La única puerta hacia las funciones de la base. Un 401 se reintenta UNA
   * vez, refrescando la sesión: el token de Supabase dura una hora y a Joan no
   * se le puede pedir que vuelva a escribir la contraseña en la mitad de un
   * cobro. Si el segundo intento también falla, se lo dice claro y se acabó —
   * reintentar en bucle solo esconde el problema.
   */
  function rpc(fn, cuerpo) {
    var c = config();
    if (!c.url || !c.anon) return Promise.reject(fallo('Todavía no conectaste la nube (su dirección y su llave pública).'));
    var s = sesion();
    if (!s) return Promise.reject(fallo('Todavía no entraste con tu correo y contraseña.'));

    function intentar(tok) {
      return pedir(c.url + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: c.anon,
          Authorization: 'Bearer ' + tok
        },
        body: JSON.stringify(cuerpo || {})
      }, fn);
    }

    return intentar(s.access_token).catch(function (e) {
      if (!e || e.estado !== 401) throw e;
      return refrescar().then(function (n) { return intentar(n.access_token); });
    });
  }

  function traer(desde) {
    return rpc('panel_traer', { p_desde: desde || null });
  }
  function empujar(dispositivo, lote) {
    return rpc('panel_empujar', { p_dispositivo: texto(dispositivo) || 'sin nombre', p_lote: loteLimpio(lote) });
  }
  function siguienteNumero(nombre) {
    return rpc('panel_siguiente_numero', { p_nombre: texto(nombre) });
  }
  /** Solo para la primera subida: pone el contador en el máximo entre lo que
      hay y lo que trae el Panel, para que el celular no emita un número de
      cliente que ya existe en el computador. Nunca lo baja. */
  function sembrarContador(nombre, valor) {
    return rpc('panel_sembrar_contador', { p_nombre: texto(nombre), p_valor: num(valor) });
  }

  /* ============================================================ disco local */

  /** La caché del celular: el espejo (para el diff) y el db (para pintar).
      NUNCA en 'joan_socios_v1'. En el computador comparten origen y esa llave
      es la cartera de verdad de Joan. */
  function leerLocal() {
    var g = objeto(leerJSON(LLAVE_ESPEJO, null));
    return {
      espejo: normalizarEspejo(g.espejo),
      db: g.db ? g.db : null,
      guardado_en: g.guardado_en || null
    };
  }
  function guardarLocal(datos) {
    var d = objeto(datos), actual = leerLocal();
    return escribirJSON(LLAVE_ESPEJO, {
      v: 1,
      espejo: d.espejo !== undefined ? d.espejo : actual.espejo,
      db: d.db !== undefined ? d.db : actual.db,
      guardado_en: new Date().toISOString()
    });
  }
  function leerCola() { return lista(leerJSON(LLAVE_COLA, [])); }
  function guardarCola(cola) { return escribirJSON(LLAVE_COLA, lista(cola)); }
  /** Encolar Y GUARDAR, en la misma llamada y a propósito: si la pantalla
      encolara y guardara por separado, un cierre de pestaña en el medio
      dejaría el cambio en la memoria y no en el disco.

      DEVUELVE `{ cola, guardada }` — 23-sep-2026. Antes devolvía solo la cola y
      tiraba a la basura el false de `guardarCola`. O sea: si el navegador
      contestaba «no cupo», el cobro que Joan acababa de registrar en la calle
      se quedaba en la memoria de la pestaña, la pantalla decía «1 esperando
      subir» tan tranquila, y al cerrar la app desaparecía sin que nadie hubiera
      visto nada.

      El espejo grande ya comprobaba esto mismo (`_sinEspacio`, con su aviso).
      La COLA no, y es la que más duele: el espejo se vuelve a bajar de la nube,
      y la cola no — nunca llegó al servidor.

      `cola` sigue primero en el objeto por costumbre de lectura, pero quien
      llama tiene que mirar `guardada`. */
  function encolarYGuardar(cambio) {
    var cola = encolar(leerCola(), cambio);
    var guardada = guardarCola(cola) !== false;
    return { cola: cola, guardada: guardada };
  }
  function pendientes() { return contarPendientes(leerCola()); }

  function leerChoques() { return lista(leerJSON(LLAVE_CHOQUES, [])); }
  function guardarChoques(ch) { return escribirJSON(LLAVE_CHOQUES, lista(ch)); }
  function agregarChoques(nuevos) {
    var todos = leerChoques();
    lista(nuevos).forEach(function (ch) {
      var i = -1;
      todos.forEach(function (v, k) { if (v && v.tabla === ch.tabla && v.id === ch.id && !v.resuelto_como) i = k; });
      if (i >= 0) todos[i] = ch; else todos.push(ch);
    });
    guardarChoques(todos);
    return todos;
  }

  /* ================================================ subir y bajar completos */

  /**
   * Sube lo que hay en la cola, por pedazos, y deja el disco coherente pase lo
   * que pase:
   *   · lo confirmado sale de la cola y entra al espejo;
   *   · lo que chocó se queda en la cola marcado, y las DOS versiones quedan
   *     guardadas en 'joan_panel_choques' ANTES de que ninguna pantalla
   *     pregunte nada;
   *   · si se cae la red en la mitad, lo que ya se confirmó no se vuelve a
   *     mandar y lo que no, sigue esperando.
   *
   * @returns {Promise<{aplicados:number, choques:Array, pendientes:number}>}
   */
  function subirCola(dispositivo, opciones) {
    var o = objeto(opciones);
    var cola = leerCola();
    if (!cola.length) return Promise.resolve({ aplicados: 0, choques: [], pendientes: 0 });
    var pedazos = partirLote(loteDeCola(cola), o.porLote || 200);
    var resultado = { aplicados: 0, choques: [], pendientes: 0 };

    var cadena = Promise.resolve();
    pedazos.forEach(function (pedazo) {
      cadena = cadena.then(function () {
        return empujar(dispositivo, pedazo).then(function (r) {
          var resp = objeto(r);
          resultado.aplicados += num(resp.aplicados);
          var ch = choquesDe(pedazo, resp, dispositivo);
          if (ch.length) { agregarChoques(ch); resultado.choques = resultado.choques.concat(ch); }
          guardarLocal({ espejo: espejoTrasEmpujar(leerLocal().espejo, pedazo, resp) });
          /* `pedazo` es lo que acaba de viajar. Sin él, quitarDeCola no puede
             distinguir una fila confirmada de una fila confirmada Y tocada
             mientras viajaba, y se lleva por delante el trabajo del viaje. */
          guardarCola(quitarDeCola(leerCola(), resp, pedazo));
          if (typeof o.avance === 'function') o.avance(resultado.aplicados, contarPendientes(leerCola()));
        });
      });
    });

    return cadena.then(function () {
      resultado.pendientes = pendientes();
      return resultado;
    });
  }

  /**
   * Trae lo que hay en la nube y lo deja aplicado en la caché local.
   *
   * `desde` sale del espejo (la hora DEL SERVIDOR de la última vez), así que en
   * la calle se baja solo lo que cambió. Sin espejo, se baja todo.
   *
   * Lo que quedó en la cola se vuelve a poner ENCIMA de lo que trajo la nube:
   * Joan tiene que seguir viendo en pantalla lo que hizo hace diez minutos
   * aunque todavía no haya subido. Si eso además chocó, el aviso rojo ya está
   * guardado y se lo va a mostrar la pantalla; lo que no puede pasar es que su
   * trabajo desaparezca solo.
   */
  function bajar(opciones) {
    var o = objeto(opciones);
    var local = leerLocal();
    var desde = o.completo === true ? null : (local.espejo.servidor_ahora || null);
    return traer(desde).then(function (paquete) {
      var p = objeto(paquete);
      var base = p.completo ? null : local.db;
      var r = aplicarPaquete(base, p);
      var cola = leerCola();
      var db = cola.length ? aplicarPaquete(r.db, paqueteDeLote(loteDeCola(cola), { completo: false })).db : r.db;
      var espejo = espejoDe(p, local.espejo);
      guardarLocal({ espejo: espejo, db: db });
      return { db: db, cambios: r.cambios, paquete: p, espejo: espejo, pendientes: contarPendientes(cola) };
    });
  }

  /** El ciclo completo, en el orden que no pierde nada: PRIMERO subir (ahí
      salen los choques, con las dos versiones a salvo) y DESPUÉS bajar. Al
      revés, lo de la nube pisa lo que este aparato todavía no había mandado. */
  function sincronizar(dispositivo, opciones) {
    return subirCola(dispositivo, opciones).then(function (s) {
      return bajar(opciones).then(function (b) {
        return { subida: s, bajada: b, choques: s.choques, pendientes: pendientes() };
      });
    });
  }

  /* Una suposición, no un dato: sirve para rellenar el campo "actualizado_por"
     con algo útil sin preguntarle nada a Joan. Cada pantalla puede mandar el
     nombre que quiera. */
  function dispositivoPorDefecto() {
    try {
      var ua = (typeof navigator === 'object' && navigator && navigator.userAgent) || '';
      return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ? 'celular' : 'computador';
    } catch (e) { return 'computador'; }
  }

  /** Cuánto pesa, en KB, lo que se va a mandar. Medido sobre el JSON de
      verdad —el mismo texto que viaja—, no estimado. */
  function pesoKB(valor) {
    var t = JSON.stringify(valor === undefined ? null : valor) || '';
    if (typeof TextEncoder === 'function') {
      try { return Math.round(new TextEncoder().encode(t).length / 102.4) / 10; } catch (e) { /* sigue abajo */ }
    }
    /* Sin TextEncoder (node viejo) se cuenta por byte de UTF-8 a mano: las
       tildes y las eñes ocupan dos, y este proyecto está entero en español. */
    var n = 0;
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      n += c < 0x80 ? 1 : (c < 0x800 ? 2 : 3);
    }
    return Math.round(n / 102.4) / 10;
  }

  /* =========================================================================
   * LA SIEMBRA DEL ESPEJO — 15-sep-2026
   *
   * Sin espejo, armarLote manda TODAS las filas con revision_base null, que
   * quiere decir «esta fila la creé yo y el servidor no la tiene». El servidor
   * las encuentra y contesta CHOQUE en cada una. Eso es lo que pasa hoy en un
   * computador nuevo: traer.html no escribe espejo, y subir.html nunca escribe
   * servidor_ahora.
   *
   * La cura no es adivinar: es ADOPTAR. Si la fila de acá y la de allá dicen lo
   * mismo, el espejo puede afirmarlo sin mentir, y la subida siguiente sale
   * contra la revisión buena. Si difieren, NO se adopta: se congela y lo mira
   * Joan. La regla que ordena todo esto es una sola —
   *
   *     el espejo nunca puede afirmar algo que la cartera no dice
   *
   * — porque cada vez que esas dos cosas se separan, el diff deja de ser una
   * subida y se convierte en una lista de borrados con la bendición del control
   * de revisiones.
   * ======================================================================== */

  /**
   * ¿Todo lo que dice `servidor`, lo dice `local` igual?
   *
   * Los arrays se comparan ENTEROS: un abono de más del lado del servidor NO es
   * superconjunto, porque adoptarlo perdería ese abono en la subida siguiente.
   * Usa jsonCanonico y no JSON.stringify porque al otro lado hay datos que
   * volvieron de un jsonb con las llaves reordenadas.
   *
   * 1-oct-2026 — UN null DE LA NUBE ES UN DATO. Hasta hoy la primera línea
   * devolvía true para todo `null` del servidor —«eso no lo dice»—, y así se
   * adoptaba una ficha donde la nube dice `fechaPagado: null` y la cartera
   * dice «15-sep»: la subida siguiente mandaba el 15-sep contra la revisión
   * buena y lo que dijo el otro aparato se perdía sin choque. La receta lo pide
   * por jsonCanonico para todo primitivo, y null es un primitivo. Lo encontró
   * el generador de pruebas/adopcion-sin-mentir.test.js al primer intento.
   * Ausente y null siguen siendo el mismo dato (jsonCanonico escribe «null»
   * para los dos). 4-nov-2026: las fotos ya no pasan por aquí: espejoDeAdopcion
   * les quita los punteros a los dos lados antes de preguntar.
   */
  function esSuperconjunto(local, servidor) {
    if (servidor === null || servidor === undefined ||
        Array.isArray(servidor) || typeof servidor !== 'object') {
      return jsonCanonico(local) === jsonCanonico(servidor);
    }
    if (local === null || typeof local !== 'object' || Array.isArray(local)) return false;
    var llaves = Object.keys(servidor);
    for (var i = 0; i < llaves.length; i++) {
      if (!esSuperconjunto(local[llaves[i]], servidor[llaves[i]])) return false;
    }
    return true;
  }

  /**
   * El espejo que se puede afirmar sin mentir, comparando la cartera de acá
   * contra lo que trajo la nube.
   *
   * @returns {{espejo, adoptadas:Array, congelar:Array, soloAlla:Array, soloAca:Array}}
   *
   * NO escribe disco. `servidor_ahora` se deja en null a propósito: esta
   * función no sabe de qué momento es el paquete, y poner una hora inventada
   * haría que la próxima bajada se saltara lo que pasó en medio.
   */
  function espejoDeAdopcion(db, paquete, espejoPrevio) {
    var d = objeto(db);
    var p = objeto(paquete);
    var e = normalizarEspejo(espejoPrevio);
    var r = { espejo: e, adoptadas: [], congelar: [], soloAlla: [], soloAca: [] };

    TABLAS.forEach(function (t) {
      var locales = {};
      lista(d[CAMPO_DB[t]]).forEach(function (f) {
        var id = idDe(f); if (id) locales[id] = f;
      });
      var vistos = {};

      lista(p[t]).forEach(function (f) {
        var id = idDe(f); if (!id) return;
        vistos[id] = true;
        var local = locales[id];
        var apunte = { tabla: t, id: id };

        /* (a) borrada allá y viva acá: NO se adopta. Adoptarla haría que la
           próxima subida no dijera nada de ella y quedara borrada para todos los
           demás aparatos sin que nadie lo decidiera. */
        if (f.borrado === true && local) {
          r.congelar.push({ tabla: t, id: id, motivo: 'borrada-en-la-nube' });
          return;
        }
        /* (b) borrada allá y no está acá: nada que perder. */
        if (f.borrado === true) {
          e[t][id] = { revision: num(f.revision), json: jsonCanonico(f.datos),
                       borrado: true, actualizado_en: f.actualizado_en || null,
                       actualizado_por: f.actualizado_por || null };
          r.adoptadas.push(apunte);
          return;
        }
        /* 1-oct-2026 — las reglas van en el MISMO orden que en la receta
           (a, b, c, d, e, f). (c), (d) y (e) comparan contra la fila de acá, así
           que solo se miran si existe; sin ella es (f). Antes (f) iba antes de
           (c) y (c)/(d) iban en un solo `if`: daba lo mismo, pero leerlo contra
           la receta obligaba a hacer la cuenta. */
        var acaSinFotos = local ? sinFotos(local) : null;
        var suyo = jsonCanonico(f.datos);
        var adoptar = function () {
          e[t][id] = { revision: num(f.revision), json: suyo, borrado: false,
                       actualizado_en: f.actualizado_en || null,
                       actualizado_por: f.actualizado_por || null };
          r.adoptadas.push(apunte);
        };

        /* (c) idénticas: el espejo puede afirmar la revisión del servidor. */
        if (local && jsonCanonico(acaSinFotos) === suyo) { adoptar(); return; }
        /* (d) lo de acá contiene todo lo de allá —los campos que cargar() agrega
           al abrir—: la subida siguiente lo pisa sin perder nada del servidor.
           4-nov-2026: sin mirar las fotos. Aquí está el puntero y allá null (lo sube
           el celular, que no la tiene) o nada (una ficha de antes del puntero): eso
           no contradice a nadie, y congelarla sería poner en discusión cada ficha
           con fotos la primera vez que se empareje. */
        if (local && esSuperconjunto(sinPunterosDeFoto(acaSinFotos), sinPunterosDeFoto(f.datos))) { adoptar(); return; }
        /* (e) difieren de verdad: lo mira Joan. Si el espejo previo traía una
           entrada vieja, se QUEDA: es lo que la hace volver a chocar en vez de
           pisar. */
        if (local) { r.congelar.push({ tabla: t, id: id, motivo: 'difieren' }); return; }
        /* (f) no está acá: baja sola en la primera bajada. No entra al espejo — y
           si el espejo previo la traía, SALE (1-oct-2026): un espejo que afirma
           una fila que la cartera no tiene es justo de donde armarLote con
           marcarBorrados saca un borrado contra la revisión buena. */
        delete e[t][id];
        r.soloAlla.push(apunte);
      });

      Object.keys(locales).forEach(function (id) {
        if (!vistos[id]) r.soloAca.push({ tabla: t, id: id });
      });
    });

    e.servidor_ahora = null;
    return r;
  }

  /**
   * Las fotos vuelven a su sitio. Lo que baja de la nube NO las trae —nunca
   * suben— así que una fila que vuelve del servidor y se escribe tal cual borra
   * las fotos del aparato que SÍ las tenía, en silencio.
   *
   * Vivía en panel/subir.html y se movió acá el 15-sep-2026 porque el CRM la
   * necesita: este proyecto ya pagó una vez la tercera copia de una regla.
   *
   * 4-nov-2026 — LA MARCA CEDE ANTE LO QUE HAY AQUÍ. Desde que lo que baja trae
   * «foto:otro-aparato» donde estaba la foto, «solo si allá no hay nada» ya no
   * alcanza: la marca se comía la foto. Lo de aquí gana salvo que allá haya un
   * puntero y aquí no haya una foto de verdad. Y vuelve también el recibo de cada
   * cuota de un respaldado, que sinFotos quita y ☁ Subir, paso 6 perdía al aplicar.
   *
   * La foto de un comprobante se empareja por fecha+tipo+monto y no por
   * identidad: `foto` está FUERA de la identidad a propósito (ver LISTAS_QUE_SUMAN).
   * 4-nov-2026: si los dos traen id, además el id: dos abonos iguales del mismo día
   * son dos comprobantes, y si la nube los trae en otro orden, cada foto vuelve al
   * suyo. Si alguno no lo trae (los de antes), como siempre.
   */
  function devolverFotos(datosNube, local) {
    if (!local || !datosNube) return datosNube;
    var d = {};
    Object.keys(objeto(datosNube)).forEach(function (k) { d[k] = datosNube[k]; });
    CAMPOS_FOTO.forEach(function (k) {
      var aca = local[k], alla = d[k];
      if (!conContenido(aca)) return;
      if (!conContenido(alla) || esMarcaDeFoto(alla) || (esPunteroDeFoto(alla) && !esPunteroDeFoto(aca))) d[k] = aca;
    });
    /* 9-nov-2026 — el camino sin tarjeta tampoco revive la foto de un cruce que aquí se
       deshizo (ver fotoSoltadaPorCruces). */
    if (Array.isArray(d.cruces) || Array.isArray(local.cruces)) {
      var soltada = fotoSoltadaPorCruces([d.cruces, local.cruces]);
      CAMPOS_FOTO.forEach(function (k) { if (soltada(d[k])) delete d[k]; });
    }
    if (Array.isArray(d.cuotas) && Array.isArray(local.cuotas)) {
      d.cuotas = d.cuotas.map(function (c, i) {
        if (!c || typeof c !== 'object' || conContenido(c.comprobante)) return c;
        /* Por su número: es lo que no cambia. Sin número, por su posición. */
        var x = c.n != null ? local.cuotas.filter(function (l) { return !!l && String(l.n) === String(c.n); })[0] : local.cuotas[i];
        if (!x || !conContenido(x.comprobante)) return c;
        var copia = {};
        Object.keys(c).forEach(function (k) { copia[k] = c[k]; });
        copia.comprobante = x.comprobante;
        return copia;
      });
    }
    if (Array.isArray(d.comprobantes) && Array.isArray(local.comprobantes)) {
      /* CADA FOTO SE ENTREGA UNA SOLA VEZ — 15-sep-2026. Sin esto, dos abonos
         del mismo monto el mismo dia (y los comprobantes nacen con la fecha de
         HOY, panel/crm.html:4339, asi que colisionan siempre) recibian los dos
         la foto del primero: la segunda foto desaparecia y en su lugar la
         galeria enseñaba la del otro pago, rotulada con el monto equivocado.
         Eso es peor que una foto que falta — es un recibo que dice lo que no es. */
      var usados = {};
      d.comprobantes = d.comprobantes.map(function (c) {
        if (!c || c.foto) return c;
        for (var i = 0; i < local.comprobantes.length; i++) {
          if (usados[i]) continue;
          var x = local.comprobantes[i];
          if (x && x.foto && x.fecha === c.fecha && x.tipo === c.tipo &&
              num(x.monto) === num(c.monto) &&
              (x.id == null || c.id == null || String(x.id) === String(c.id))) {
            var copia = {};
            Object.keys(c).forEach(function (k) { copia[k] = c[k]; });
            copia.foto = x.foto;
            usados[i] = true;
            return copia;
          }
        }
        return c;
      });
    }
    return d;
  }

  /* =========================================================================
   * LO QUE SE EXPORTA
   * =======================================================================*/
  return {
    VERSION: '2026-08-11',
    /* 23-oct-2026 — QUÉ REGLA DEL PAGO ACORDADO CONOCE ESTE ARCHIVO.
       VERSION se quedó en '2026-08-11' en main y en esta rama, así que una
       página no tenía cómo notar que le llegó el nube.js de antes de los
       pactos (el de main, 8323fc0): con señal floja el sw.js v138 contesta de
       su caché, y una página nueva corre con ese archivo hasta que se
       recargue. Su fusionarFila copia a «lo mío» el pago acordado del otro
       lado y le suma los abonos y las prórrogas que el pacto no conocía:
       675.000 de capital por 625.000 prestados con «Mandar lo mío encima».
       espejo.html y subir.html preguntan por esto antes de resolver un choque
       con un pago acordado y, sin él, no lo resuelven: piden recargar.
       Es un número y no un sí/no: si la regla del pacto vuelve a cambiar de
       una forma que un nube.js con PACTOS 1 fusione mal, se sube a 2, y con
       él el PACTOS_QUE_PIDO de las dos páginas. */
    PACTOS: 1,

    /* constantes, para que las pantallas no las escriban a mano */
    LLAVE_CONFIG: LLAVE_CONFIG,
    LLAVE_SESION: LLAVE_SESION,
    LLAVE_ESPEJO: LLAVE_ESPEJO,
    LLAVE_COLA: LLAVE_COLA,
    LLAVE_CHOQUES: LLAVE_CHOQUES,
    TABLAS: TABLAS,
    CAMPO_DB: CAMPO_DB,
    CLAVES_AJUSTES: CLAVES_AJUSTES,
    CLAVES_AJUSTES_SIN_PAPELERA: CLAVES_AJUSTES_SIN_PAPELERA,
    CAMPOS_FOTO: CAMPOS_FOTO,
    MARCA_OTRO_APARATO: MARCA_OTRO_APARATO,
    MARCA_SE_PERDIO: MARCA_SE_PERDIO,
    esPunteroDeFoto: esPunteroDeFoto,
    esMarcaDeFoto: esMarcaDeFoto,
    sinPunterosDeFoto: sinPunterosDeFoto,
    esFaltaDeEspacio: esFaltaDeEspacio,
    LISTAS_SOCIO: LISTAS_SOCIO,
    LISTAS_CREDITO: LISTAS_CREDITO,
    LISTAS_RESPALDADO: LISTAS_RESPALDADO,
    LISTAS_QUE_SUMAN: LISTAS_QUE_SUMAN,
    LISTAS_DE_AJUSTES: LISTAS_DE_AJUSTES,
    fusionarAjuste: fusionarAjuste,
    configQueViaja: configQueViaja,
    /* La siembra del espejo (15-sep-2026) */
    esSuperconjunto: esSuperconjunto,
    espejoDeAdopcion: espejoDeAdopcion,
    devolverFotos: devolverFotos,
    CAMPOS_PISABLES_TIPICOS: CAMPOS_PISABLES_TIPICOS,

    /* --- parte pura (lo que prueban pruebas/nube.test.js) --- */
    /* jsonCanonico se exporta porque subir.html tiene que comparar con la MISMA
       regla que usa el espejo. Dos formas de serializar en el mismo flujo es
       otra vez una segunda verdad, y de esa ya sabemos cómo termina. */
    jsonCanonico: jsonCanonico,
    sinFotos: sinFotos,
    dbSinFotos: dbSinFotos,
    espejoVacio: espejoVacio,
    espejoDe: espejoDe,
    espejoTrasEmpujar: espejoTrasEmpujar,
    armarLote: armarLote,
    loteLimpio: loteLimpio,
    partirLote: partirLote,
    tamanoLote: tamanoLote,
    aplicarPaquete: aplicarPaquete,
    paqueteDeLote: paqueteDeLote,
    fusionarListas: fusionarListas,
    fusionarFila: fusionarFila,
    colaVacia: colaVacia,
    encolar: encolar,
    loteDeCola: loteDeCola,
    quitarDeCola: quitarDeCola,
    frenoDeBorrados: frenoDeBorrados,
    contarPendientes: contarPendientes,
    choquesDe: choquesDe,
    dbBase: dbBase,
    pesoKB: pesoKB,

    /* --- parte con red y disco (solo navegador) --- */
    config: config,
    guardarConfig: guardarConfig,
    esTuNube: esTuNube,
    NO_ES_TU_NUBE: NO_ES_TU_NUBE,
    hayConexion: hayConexion,
    entrar: entrar,
    refrescar: refrescar,
    salir: salir,
    sesion: sesion,
    conectado: conectado,
    rpc: rpc,
    traer: traer,
    empujar: empujar,
    siguienteNumero: siguienteNumero,
    sembrarContador: sembrarContador,
    leerLocal: leerLocal,
    guardarLocal: guardarLocal,
    leerCola: leerCola,
    guardarCola: guardarCola,
    encolarYGuardar: encolarYGuardar,
    pendientes: pendientes,
    leerChoques: leerChoques,
    guardarChoques: guardarChoques,
    agregarChoques: agregarChoques,
    subirCola: subirCola,
    bajar: bajar,
    sincronizar: sincronizar,
    dispositivoPorDefecto: dispositivoPorDefecto
  };
});
