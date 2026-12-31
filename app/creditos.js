/* ============================================================================
 * CRÉDITOS PUBLICABLES — el catálogo del producto a 6 meses, pensado para Play
 * Etapa 1 del rediseño. 11 de agosto de 2026.
 * (18-ago-2026: Play quedó descartado como canal — ver android/LEEME.md — y el
 * APK reparte directo la app quincenal. Este catálogo queda en reserva por si
 * la tienda se retoma; sus reglas valen por sí mismas de todas formas.)
 *
 * ESTE ARCHIVO NO REEMPLAZA A motor.js. Son dos productos distintos y conviven:
 *
 *   motor.js      el crédito quincenal y el préstamo con garantía. Lo que Joan
 *                 opera hoy con sus clientes. Cobra 20% a 15 días. NO puede ir a
 *                 Google Play: la política de préstamos personales prohíbe los
 *                 créditos que se paguen completos en 60 días o menos.
 *   creditos.js   lo que sí puede ir. Plazo de 6 meses en cuotas mensuales, y
 *                 precio por debajo del techo de usura del mes.
 *
 * Están aparte a propósito y no mezclados: el día que alguien meta un producto
 * de 15 días en este catálogo, la app entera deja de ser publicable. Acá el
 * plazo mínimo es una regla del archivo, no una costumbre.
 *
 * ---------------------------------------------------------------------------
 * LAS TRES REGLAS QUE MANDAN, y por qué cada una
 *
 * 1. PLAZO MÍNIMO 90 DÍAS. La regla de Google es "más de 60 días" y es de
 *    PLAZO, no de precio: no hay tasa lo bastante baja que salve a un crédito
 *    de 15 días. Se toma 90 y no 61 para no vivir pegado a la raya: un mes de
 *    28 días y un desembolso a fin de mes acercan la cuenta más de lo que
 *    parece.
 *
 * 2. NUNCA POR ENCIMA DEL TECHO DE USURA DEL MES. En Colombia pasarse no es una
 *    multa: el artículo 305 del Código Penal lo castiga con 32 a 90 meses de
 *    prisión, y dice expresamente "cualquiera sea la forma utilizada para hacer
 *    constar la operación, ocultarla o disimularla". Por eso el tope vive en
 *    una TABLA CON FECHA (TOPES) y no en una constante: la Superfinanciera lo
 *    certifica cada mes y se mueve. Julio 2026 fue 28,79% y agosto 29,66%.
 *    Un producto puesto exacto en el techo de agosto queda ilegal en septiembre
 *    sin que nadie toque una línea.
 *
 * 3. NINGÚN CARGO APARTE. Ni plataforma, ni administración, ni estudio, ni
 *    seguro. El artículo 68 de la Ley 45 de 1990 los reputa intereses —"aun
 *    cuando las mismas se justifiquen por concepto de honorarios, comisiones u
 *    otros semejantes"— así que sumarlos aparte no baja la tasa, la sube y la
 *    esconde. Lo que se anuncia es lo que se cobra, y es UN solo número.
 *
 * ---------------------------------------------------------------------------
 * POR QUÉ LA TASA SE MIDE CON TIR Y NO CON LA FÓRMULA DE crm.html
 *
 * El Panel calcula la equivalente anual así: (1 + costo)^(365/días) − 1. Eso
 * supone que el socio paga TODO DE UNA VEZ al final, que es exactamente lo que
 * pasa con el quincenal — ahí la fórmula es correcta.
 *
 * En un crédito que se paga en cuotas NO es correcta, porque el socio va
 * devolviendo capital y sigue pagando costo calculado sobre el original. Medido
 * contra el préstamo con garantía de hoy:
 *
 *     6 meses al 5% mensual   →  la fórmula del Panel dice 70,2%
 *                             →  la TIR real es 153,3%    (subestima 2,2 veces)
 *
 * Un producto diseñado con esa fórmula creería estar en 29% estando en 56%. Por
 * eso acá la tasa se saca de la TIR del flujo real de cuotas, y por eso esa
 * cuenta está en este archivo y no copiada en una pantalla.
 * ==========================================================================*/
/* 24-dic-2026 — LA FIRMA DE LLEGADA, la misma de app/puente.js (ver su nota del 23-oct).
   Este archivo cambió y las páginas lo piden con la versión en la dirección (…?v=190).
   Va PRIMERO a propósito, y en Node no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.CreditosPublicables = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ----------------------------------------------------------- utilidades */
  function esNumero(v) { return typeof v === 'number' && isFinite(v); }
  function describir(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'un arreglo';
    return typeof v;
  }
  function numeroPositivo(v, nombre) {
    if (!esNumero(v) || v <= 0) {
      throw new TypeError(nombre + ': se esperaba un número mayor que cero, llegó ' + describir(v));
    }
    return v;
  }
  function fechaValida(iso, nombre) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      throw new TypeError(nombre + ': se esperaba una fecha AAAA-MM-DD, llegó ' + describir(iso));
    }
    return iso;
  }

  /* ==========================================================================
   * EL TECHO DE USURA, CERTIFICADO MES A MES
   *
   * Cada fila es una certificación real de la Superintendencia Financiera. NO se
   * interpola, NO se extrapola y NO se hereda el mes anterior: si la fecha que
   * se pregunta cae fuera de lo certificado, topeVigente devuelve null y
   * simular() se niega a cotizar.
   *
   * ESO ES DELIBERADO Y ES LO MÁS IMPORTANTE DEL ARCHIVO. La alternativa —seguir
   * usando el último tope conocido— significa que el día que nadie actualice
   * esta tabla, el sistema empieza a cotizar contra un techo que ya no existe y
   * nadie se entera. Un crédito de más se puede rehacer; una cotización por
   * encima del techo, no: ya se firmó y ya es el artículo 305.
   *
   * Preferible una app que dice "no puedo cotizar hoy, actualiza el tope" a una
   * app que cotiza mal en silencio.
   *
   * PARA ACTUALIZAR: la Superfinanciera publica la resolución a fin de mes.
   * Se agrega una fila; no se toca ninguna anterior — son historia, y un crédito
   * viejo se juzga con el techo que regía el día que se desembolsó.
   * ======================================================================== */
  var TOPES = [
    /* consumo y ordinario = interés bancario corriente × 1,5 */
    { desde: '2026-07-01', hasta: '2026-07-31', consumo_ordinario: 0.2879, ibc: 0.1919, fuente: 'Resolución SFC julio 2026' },
    { desde: '2026-08-01', hasta: '2026-08-31', consumo_ordinario: 0.2966, ibc: 0.1977, fuente: 'Resolución 1139 de 2026' },
    /* 1-sep-2026: la más baja del año. La tasa fija del producto (24% E.A.)
       queda 5,24 puntos por debajo del techo — sigue legal, con aire. */
    { desde: '2026-09-01', hasta: '2026-09-30', consumo_ordinario: 0.2924, ibc: 0.1949, fuente: 'Resolución 1260 de 2026' },
    /* 1-oct-2026: la más baja de la tabla. Verificada contra el comunicado de la
       Superfinanciera del 30-sep y la serie pare-7x5i. Con este techo la puerta
       pública se niega a cotizar el préstamo con garantía 14 de los 31 días
       (del 4 al 10 y del 20 al 26): se niega en vez de pasarse, que es lo legal. */
    { desde: '2026-10-01', hasta: '2026-10-31', consumo_ordinario: 0.2859, ibc: 0.1906, fuente: 'Resolución 1472 de 2026' },
    { desde: '2026-11-01', hasta: '2026-11-30', consumo_ordinario: 0.2834, ibc: 0.1889, fuente: 'Resolución 1707 de 2026' },
    { desde: '2026-12-01', hasta: '2026-12-31', consumo_ordinario: 0.2927, ibc: 0.1951, fuente: 'Resolución 1908 de 2026' },
    { desde: '2027-01-01', hasta: '2027-01-31', consumo_ordinario: 0.2840, ibc: 0.1893, fuente: 'Resolución 2148 de 2026' }
  ];

  /* El régimen de CONSUMO DE BAJO MONTO (que llega a 65,46%) NO está en esta
     tabla, y no es un olvido. El Decreto 1348 de 2016 lo reserva a entidades
     sobre las que la Superintendencia Financiera ejerce control y vigilancia, y
     solo para personas sin ningún producto crediticio previo en el sistema.
     Tu Garantía no es una entidad vigilada, así que ese techo no está
     disponible y ponerlo acá sería dejar cargada la posibilidad de usarlo.
     Si algún día hay licencia, se agrega la columna con su fecha. */

  /**
   * El techo vigente el día `iso`, o null si no hay certificación para esa
   * fecha. Null es una respuesta legítima y hay que manejarla, no ignorarla.
   */
  function topeVigente(iso) {
    fechaValida(iso, 'fecha');
    for (var i = 0; i < TOPES.length; i++) {
      if (iso >= TOPES[i].desde && iso <= TOPES[i].hasta) return TOPES[i];
    }
    return null;
  }

  /** Hasta cuándo alcanza la tabla. Para que el Panel pueda avisar ANTES. */
  function ultimoTopeCertificado() {
    return TOPES.length ? TOPES[TOPES.length - 1].hasta : null;
  }

  /**
   * El ÚLTIMO techo que se conoce, venza cuando venza.
   *
   * 15-sep-2026 — POR QUÉ HACE FALTA. `topeVigente` devuelve null a partir del
   * día en que la tabla se vence, y quien lo llamaba daba por bueno cualquier
   * precio: «sin techo no hay contra qué comparar». Eso valía cuando el único
   * producto publicado cobraba ~24% y ningún techo plausible baja de 28%.
   *
   * Ya no vale. El crédito con garantía llega a 32,81% en octubre si el
   * arranque no se corre, y el 1 de octubre la tabla se vence. Sin esto, ese
   * día la reja se abre sola y la página publica ese precio.
   *
   * El techo del mes que viene no se puede saber, pero se sabe que NO se mueve
   * de golpe: el más bajo de toda la tabla es 28,79% y el más alto 29,24%.
   * Usar el último conocido mientras llega el nuevo es conservador y es lo
   * único honesto que se puede hacer con la información que hay.
   */
  function topeDeReferencia(iso) {
    var t = topeVigente(iso);
    if (t) return { tope: t.consumo_ordinario, vigente: true, fuente: t.fuente };
    if (!TOPES.length) return null;
    var u = TOPES[TOPES.length - 1];
    return { tope: u.consumo_ordinario, vigente: false, fuente: u.fuente,
             vencio: u.hasta };
  }

  /* ==========================================================================
   * LA TASA, DE VERDAD
   * ======================================================================== */

  /**
   * TIR mensual de un flujo. flujo[0] es lo que recibe el socio (positivo) y el
   * resto son sus pagos (negativos), uno por mes.
   *
   * Bisección y no Newton: acá no importa la velocidad —son diez cuotas— y sí
   * importa que no se vaya a diverger nunca y devolver una tasa inventada.
   */
  function tirMensual(flujo) {
    if (!Array.isArray(flujo) || flujo.length < 2) {
      throw new TypeError('flujo: se esperaba un arreglo con al menos dos movimientos');
    }
    flujo.forEach(function (f, k) { if (!esNumero(f)) throw new TypeError('flujo[' + k + ']: no es un número'); });
    var lo = -0.9999, hi = 5;
    var vp = function (i) {
      return flujo.reduce(function (s, f, k) { return s + f / Math.pow(1 + i, k); }, 0);
    };
    /* vp crece con i (más descuento, menos pesan los pagos futuros). Si vp>0 la
       tasa se pasó. La primera versión de esta comparación estaba al revés y
       devolvía 217 mil millones por ciento: el tipo de número que hay que
       desconfiar antes que publicar. */
    for (var k = 0; k < 300; k++) {
      var m = (lo + hi) / 2;
      if (vp(m) > 0) hi = m; else lo = m;
    }
    return (lo + hi) / 2;
  }

  /** La efectiva anual que exige publicar Google Play, y que mide la usura.
   *
   *  OJO CON EL SUPUESTO: `flujo` son movimientos de PERIODOS IGUALES de un mes.
   *  Sirve para este producto —sus cuotas caen mes de calendario a mes de
   *  calendario— y NO sirve para un crédito cuyas cuotas caigan en fechas de
   *  corte. Para ese está efectivoAnualPorFechas, unas líneas más abajo, y la
   *  diferencia no es cosmética: ver el comentario de allá. */
  function efectivoAnual(flujo) {
    return Math.pow(1 + tirMensual(flujo), 12) - 1;
  }

  /**
   * La efectiva anual de un crédito cuyas cuotas caen en FECHAS DE VERDAD, no
   * en periodos iguales.
   *
   * POR QUÉ TUVO QUE EXISTIR — 16-sep-2026, y costó encontrarlo.
   *
   * El préstamo con garantía no paga «cada mes»: paga en los CORTES, el 15 y el
   * último día del mes, corridos al siguiente día hábil. Si el desembolso es el
   * 10, la primera cuota cae a VEINTE días, no a treinta, y el crédito entero de
   * «tres meses» dura 81 días. La plata vuelve antes, así que la tasa de verdad
   * es más alta — y efectivoAnual, que supone treinta días parejos, la
   * subestima.
   *
   * Medido sobre septiembre de 2026, un millón, los treinta días de desembolso:
   *   · a 3 meses, DOCE de los treinta días quedan por encima del techo de
   *     usura (29,24%), y el peor da 33,07% mientras la pantalla publicaba
   *     26,82%;
   *   · a 6 meses, seis de los treinta, el peor 29,98%.
   * O sea que la única cifra en porcentaje que el cliente ve estaba diciendo un
   * número que no era el de su propio plan de pagos, y por debajo. El artículo
   * 305 llama a eso «cualquiera sea la forma utilizada para hacer constar la
   * operación, ocultarla o disimularla».
   *
   * @param {string} desembolsoISO  el día en que sale la plata
   * @param {number} capital        lo que recibe
   * @param {Array} pagos           [{fecha:'YYYY-MM-DD', total:number}]
   * @returns {number} la efectiva anual, o null si no se puede calcular
   */
  function efectivoAnualPorFechas(desembolsoISO, capital, pagos) {
    var c = Number(capital);
    if (!esNumero(c) || c <= 0 || !Array.isArray(pagos) || !pagos.length) return null;
    var t0 = Date.parse(String(desembolsoISO) + 'T12:00:00');
    if (!isFinite(t0)) return null;

    var puntos = [];
    for (var i = 0; i < pagos.length; i++) {
      var ti = Date.parse(String(pagos[i].fecha) + 'T12:00:00');
      var v = Number(pagos[i].total);
      if (!isFinite(ti) || !esNumero(v) || v < 0) return null;
      var dias = (ti - t0) / 86400000;
      /* Una cuota el mismo día del desembolso —o antes— no es una cuota: es otra
         cosa, y descontarla haría dividir por cero o peor. */
      if (dias <= 0) return null;
      puntos.push({ d: dias, v: v });
    }

    /* La MISMA convención de signos que tirMensual, y se escribe aquí porque ya
       me la comí al revés una vez midiendo esto: el valor presente del flujo
       entero —capital menos los pagos descontados— CRECE con la tasa, porque a
       más descuento menos pesan los pagos futuros. Negativo quiere decir que la
       tasa se quedó corta. Al revés, la bisección diverge y devuelve un número
       con cien ceros, que es el tipo de número del que hay que desconfiar antes
       que publicarlo. */
    var van = function (r) {
      var s = c;
      for (var k = 0; k < puntos.length; k++) s -= puntos[k].v / Math.pow(1 + r, puntos[k].d);
      return s;
    };
    if (van(0) >= 0) return 0;          // no cobra nada: la tasa es cero, no negativa
    var lo = 0, hi = 1;                 // tasa DIARIA; 100% diario es techo de sobra
    for (var k2 = 0; k2 < 200; k2++) {
      var m = (lo + hi) / 2;
      if (van(m) < 0) lo = m; else hi = m;
    }
    return Math.pow(1 + (lo + hi) / 2, 365) - 1;
  }

  /* ==========================================================================
   * EL CATÁLOGO
   *
   * El perfil decide CUÁNTO y QUÉ TAN RÁPIDO, no cuánto cuesta. Es una decisión
   * de producto y conviene que esté escrita: con un solo techo disponible
   * (29,66%), diferenciar el precio por perfil solo serviría para cobrarle más
   * al que menos historia tiene, que es el que menos puede pagarlo. Lo que gana
   * el que construye historial es cupo y aprobación inmediata.
   *
   * ==========================================================================
   * LA TASA ES FIJA — decisión de Joan, 27-ago-2026
   *
   * Hasta hoy el precio iba pegado al techo del mes (90% de él), y eso traía
   * dos problemas que no se ven hasta que muerden:
   *
   *   1. El precio CAMBIABA solo cada mes. Un cliente que simuló el 30 de
   *      agosto y vino el 2 de septiembre veía otra cuota, sin que nadie
   *      hubiera decidido nada. No se puede explicar y no se puede vender.
   *   2. El día 1 de cada mes, sin la certificación nueva en la tabla, la app
   *      SE QUEDABA MUDA: no cotizaba nada. El 1 de septiembre de 2026 iba a
   *      pasar con el registro abierto ya funcionando.
   *
   * Ahora se cobra TASA_FIJA_EA, siempre la misma, y el techo pasa de ser el
   * precio a ser el LÍMITE: se sigue consultando, pero solo para negarse a
   * cotizar si alguna vez quedara por debajo de la tasa fija. Cobrar por
   * encima del techo es delito (artículo 305 del Código Penal), y esa
   * verificación no se delega a que alguien se acuerde.
   *
   * SIN certificación para la fecha, la app SIGUE cotizando. Es seguro porque
   * la tasa fija no depende del techo: lo único que hace el techo es poder
   * prohibir, y lo que no se puede comprobar no prohíbe. La tabla se mantiene
   * igual —es el registro de los límites y lo que hace vivo al guardián— y
   * hay un centinela en las pruebas que avisa cuando se está venciendo.
   *
   * POR QUÉ NO SE ACTUALIZA SOLA, que fue la otra opción sobre la mesa: la
   * Superfinanciera no publica una API, así que habría que leer su página con
   * un robot. Un robot que lea mal un número una vez hace cobrar por encima
   * del techo, y el modo de fallo de eso no es una página rara: es penal. Para
   * este tamaño de negocio, el riesgo no compensa.
   *
   * EL 24% LO ELIGIÓ JOAN sabiendo lo que sigue, y queda escrito porque el que
   * lo lea dentro de un año tiene que saberlo: en enero de 2026 el techo
   * estuvo en 24,36%, o sea a 0,36 puntos de esta tasa. No es holgado. Si el
   * techo vuelve a bajar así, el guardián empieza a negar cotizaciones y hay
   * que BAJAR esta constante — no subir el margen ni tocar el guardián.
   * ======================================================================== */

  var PLAZO_MINIMO_DIAS = 90;   // regla 1. No se toca sin releer el comentario de arriba.
  var PLAZO_MESES = 6;          // decisión de Joan, 11-ago-2026
  var TASA_FIJA_EA = 0.24;      // decisión de Joan, 27-ago-2026. Ver el comentario de arriba.

  var PERFILES = {
    preferente: {
      id: 'preferente',
      nombre: 'Preferente',
      color: 'verde',
      /* 9-sep-2026 — DE 2.000.000 A 8.000.000, por decisión de Joan: «queremos
         llegar a montos superiores a los 6 millones». Este número es el tope de
         TODO el producto: la calculadora de la vitrina, la escalera que ve el
         visitante y el rechazo del servidor salen de acá, y no se repite en
         ningún otro lado.
         LO QUE NO CAMBIÓ, y hay que mirarlo: el plazo sigue siendo de 3 a 6
         meses. A 8.000.000 en 6 cuotas la mensualidad es de $1.418.933. La tasa
         está muy por debajo del techo de usura (24% contra 29,24%), así que el
         freno no es legal: es que esa cuota tiene que caberle a alguien. */
      cupo_maximo: 8000000,
      aprobacion: 'inmediata',
      entra_por: 'invitacion',
      texto: 'Historial construido con nosotros. Pide y se desembolsa sin revisión.'
    },
    recurrente: {
      id: 'recurrente',
      nombre: 'Recurrente',
      color: 'ambar',
      /* Sube con el de arriba para que la escalera siga teniendo escalones: si
         el segundo se queda en 1.000.000 y el tercero salta a 8.000.000, el
         salto no lo da nadie. */
      cupo_maximo: 3000000,
      aprobacion: 'inmediata',
      entra_por: 'invitacion',
      texto: 'Ya tiene historial con nosotros. Pide y se desembolsa sin revisión.'
    },
    nuevo: {
      id: 'nuevo',
      nombre: 'Nuevo / por evaluar',
      color: 'rojo',
      /* CUPO CERO A PROPÓSITO, y no es un castigo: es lo que hace que la
         solicitud pase por Joan. El socio nuevo VE el catálogo con su costo real
         desde el primer momento —eso lo pidió Joan y es lo correcto— pero no
         puede desembolsar solo. */
      cupo_maximo: 0,
      aprobacion: 'manual',
      entra_por: 'registro_publico',
      texto: 'Todavía no lo conocemos. Puede pedir; lo revisamos y le respondemos.'
    }
  };

  var ORDEN_PERFILES = ['nuevo', 'recurrente', 'preferente'];

  function perfilValido(id) {
    return Object.prototype.hasOwnProperty.call(PERFILES, id);
  }
  function normalizarPerfil(id, nombre) {
    if (!perfilValido(id)) {
      throw new RangeError((nombre || 'perfil') + ' desconocido: ' + describir(id) +
        '. Los que hay son ' + ORDEN_PERFILES.join(', ') + '.');
    }
    return PERFILES[id];
  }

  /* ==========================================================================
   * SIMULAR
   * ======================================================================== */

  /**
   * El costo plano (sobre el capital original) más alto que cabe bajo un techo,
   * para un plazo dado en cuotas mensuales iguales.
   *
   * Se busca por bisección contra la TIR real, no con una fórmula cerrada: la
   * fórmula cerrada existe pero tendría que coincidir con tirMensual para
   * siempre, y dos cuentas del mismo número es como este proyecto se ha hecho
   * daño antes. Una sola cuenta, y la otra se deriva de ella.
   */
  /* SE RECUERDA LO QUE YA SE CALCULÓ, y no es una optimización de gusto.
     16-sep-2026, medido: una bisección son 200 vueltas y cada una llama a
     tirMensual, que hace otras 300 — unas 420.000 potencias por cotización, 22
     ms en un computador de escritorio. Y la puerta pública llama a simular() en
     CADA movimiento del dedo sobre el deslizador, decenas de veces por segundo.
     En un celular de gama baja, que es diez o veinte veces más lento, eso son
     250 a 450 ms por evento: la cifra se queda pegada y salta a tirones mientras
     el dedo ya va en otro lado.

     Lo que lo hace seguro es que el resultado NO depende del monto: solo del
     plazo y del techo. Se barrieron los 159 montos del deslizador y para cada
     plazo sale un único valor. O sea que la caché tiene, en toda la vida de la
     app, tantas entradas como plazos por techos certificados — una docena larga,
     no más. No cambia ni un decimal del resultado; cambia cuántas veces se
     recalcula el mismo número.

     Es el modo de fallar de siempre en este proyecto: invisible desde el
     computador de Joan, visible en todos los teléfonos. */
  var _cabe = {};
  function costoQueCabe(meses, techoEA) {
    var llave = meses + '|' + techoEA;
    if (_cabe[llave] !== undefined) return _cabe[llave];
    var lo = 0, hi = 1;
    for (var k = 0; k < 200; k++) {
      var c = (lo + hi) / 2;
      if (eaDeCosto(meses, c) > techoEA) hi = c; else lo = c;
    }
    /* Hacia abajo siempre: redondear hacia arriba es pasarse del techo por un
       decimal, y del techo no se pasa ni por un decimal. */
    _cabe[llave] = Math.floor((lo + hi) / 2 * 10000) / 10000;
    return _cabe[llave];
  }

  function eaDeCosto(meses, costoPlano) {
    var P = 1000000;                       // el capital no cambia la TIR; se usa uno cómodo
    var total = P * (1 + costoPlano);
    var cuota = total / meses;
    var flujo = [P];
    for (var i = 0; i < meses; i++) flujo.push(-cuota);
    return efectivoAnual(flujo);
  }

  /**
   * Un crédito completo: cuotas con fecha, total, y la efectiva anual real.
   *
   * @param {object} opciones {perfil, capital, fecha_desembolso, meses}
   * @returns {object} o lanza si el perfil no existe.
   *          `.puede` en false cuando no hay techo certificado para esa fecha o
   *          el capital no cabe en el cupo del perfil. Nunca cotiza a ciegas.
   */
  function simular(opciones) {
    var o = opciones || {};
    var perfil = normalizarPerfil(o.perfil, 'perfil');
    var capital = numeroPositivo(o.capital, 'capital');
    var fecha = fechaValida(o.fecha_desembolso, 'fecha_desembolso');
    var meses = o.meses === undefined ? PLAZO_MESES : o.meses;

    if (!esNumero(meses) || Math.floor(meses) !== meses || meses < 1) {
      throw new TypeError('meses: se esperaba un entero positivo, llegó ' + describir(o.meses));
    }
    /* La regla 1, aplicada acá y no en una pantalla: un producto que no cumpla
       el plazo mínimo no se puede ni simular. Si esto viviera en la interfaz,
       bastaría con llamar al motor desde otro sitio para saltárselo. */
    if (meses * 30 < PLAZO_MINIMO_DIAS) {
      throw new RangeError('plazo de ' + meses + ' mes(es): el mínimo publicable es ' +
        PLAZO_MINIMO_DIAS + ' días. Un crédito más corto vuelve la app entera no publicable ' +
        'en Google Play, y esa regla es de plazo, no de precio.');
    }

    /* El techo ya NO decide el precio: solo puede PROHIBIR. Sin certificación
       para la fecha se cotiza igual —la tasa fija no sale de ahí— y así la app
       no se queda muda el día 1 de cada mes. Lo que sí se comprueba, cuando
       hay techo conocido, es que la tasa fija quepa debajo. */
    var tope = topeVigente(fecha);
    if (tope && TASA_FIJA_EA >= tope.consumo_ordinario) {
      return {
        puede: false,
        motivo: 'tasa_sobre_techo',
        /* 23-dic-2026 — `mensaje` lo lee la persona que está simulando. El porqué, que es
           para nosotros, va aparte y no se pinta. */
        mensaje: 'Por ahora no podemos cotizar este préstamo: estamos actualizando el costo de este mes. ' +
                 'Vuelve a intentar más tarde.',
        detalle: 'el techo legal de este mes bajó a ' +
                 (tope.consumo_ordinario * 100).toFixed(2).replace('.', ',') + '% y la tasa fija es del ' +
                 (TASA_FIJA_EA * 100).toFixed(2).replace('.', ',') + '%: hay que bajar TASA_FIJA_EA antes de volver a prestar',
        techo_del_mes: tope.consumo_ordinario,
        tasa_fija: TASA_FIJA_EA,
        perfil: perfil.id
      };
    }

    if (capital > perfil.cupo_maximo) {
      return {
        puede: false,
        motivo: perfil.cupo_maximo === 0 ? 'sin_cupo' : 'sobre_cupo',
        mensaje: perfil.cupo_maximo === 0
          ? 'Todavía no tiene cupo asignado: la solicitud pasa a revisión.'
          : 'El cupo de un socio ' + perfil.nombre.toLowerCase() + ' llega hasta ' +
            perfil.cupo_maximo.toLocaleString('es-CO') + '.',
        cupo_maximo: perfil.cupo_maximo,
        perfil: perfil.id,
        /* Aun sin cupo se devuelve la cotización, porque Joan pidió que el socio
           nuevo VEA el costo real desde el primer momento. Lo que no puede es
           desembolsar solo. */
        cotizacion: cotizar(capital, meses, fecha, tope)
      };
    }

    var c = cotizar(capital, meses, fecha, tope);
    c.puede = true;
    c.perfil = perfil.id;
    c.aprobacion = perfil.aprobacion;
    return c;
  }

  function cotizar(capital, meses, fecha, tope) {
    /* El precio sale de la tasa FIJA, no del techo. `tope` puede llegar null
       (mes sin certificación) y la cotización se hace igual: el techo solo
       viaja al resultado como dato para la divulgación. */
    var costoPlano = costoQueCabe(meses, TASA_FIJA_EA);
    var costoTotal = Math.round(capital * costoPlano);
    var total = capital + costoTotal;

    /* La última cuota absorbe el resto, de capital Y de costo, para que la suma
       de las cuotas dé EXACTAMENTE el total prometido arriba. Ni un peso suelto:
       un peso de diferencia entre "total a pagar" y la suma de las cuotas es una
       discusión con un cliente delante, y la pierde quien la tenga que explicar. */
    var cuotaBase = Math.floor(total / meses);
    var cuotas = [], acumulado = 0;
    for (var i = 0; i < meses; i++) {
      var ultima = (i === meses - 1);
      var monto = ultima ? (total - acumulado) : cuotaBase;
      acumulado += monto;
      cuotas.push({ n: i + 1, fecha: sumarMeses(fecha, i + 1), total: monto });
    }

    var flujo = [capital].concat(cuotas.map(function (q) { return -q.total; }));
    var ea = efectivoAnual(flujo);

    return {
      capital: capital,
      meses: meses,
      fecha_desembolso: fecha,
      costo_plano: costoPlano,
      costo_total: costoTotal,
      total_a_pagar: total,
      cuotas: cuotas,
      cuota_tipica: cuotas[0].total,
      efectivo_anual: ea,
      /* Lo que hay que publicar en la ficha de Play y decir en la pantalla donde
         se pide. Viaja con la cotización para que nadie lo escriba a mano.

         El techo puede venir null si el mes todavía no tiene certificación: la
         cotización sigue siendo válida —el precio es fijo— pero quien pinte
         esto tiene que saber que el dato del techo puede faltar y NO escribir
         un número inventado en su lugar. */
      tasa_fija: TASA_FIJA_EA,
      techo_del_mes: tope ? tope.consumo_ordinario : null,
      certificacion: tope ? tope.fuente : null,
      dias_minimos: PLAZO_MINIMO_DIAS
    };
  }

  /* Sumar meses sin la trampa de UTC ni la del día 31: el 31 de enero más un
     mes es el 28 (o 29) de febrero, no el 3 de marzo. */
  function sumarMeses(iso, n) {
    var p = iso.split('-');
    var a = Number(p[0]), m = Number(p[1]) - 1, d = Number(p[2]);
    var destino = new Date(a, m + n, 1);
    var ultimoDia = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
    destino.setDate(Math.min(d, ultimoDia));
    var mm = String(destino.getMonth() + 1).padStart(2, '0');
    var dd = String(destino.getDate()).padStart(2, '0');
    return destino.getFullYear() + '-' + mm + '-' + dd;
  }

  /* ==========================================================================
   * MIGRACIÓN — de dónde sale el perfil de los clientes que ya existen
   *
   * NO ASIGNA: SUGIERE. Joan dijo que el perfil lo pone él desde el panel y que
   * el socio no lo escoge; que lo pusiera este archivo sería lo mismo con otro
   * disfraz. Lo que hace es proponer, con el motivo escrito, para que aprobar
   * cincuenta fichas sea leer cincuenta renglones y no reconstruir cincuenta
   * historias.
   * ======================================================================== */

  var PAGOS_PARA_PREFERENTE = 5;
  var PAGOS_PARA_RECURRENTE = 1;

  /**
   * @param {object} resumen {pagados_a_tiempo, creditos_total, en_mora}
   */
  function perfilSugerido(resumen) {
    var r = resumen || {};
    var aTiempo = Number(r.pagados_a_tiempo) || 0;
    var total = Number(r.creditos_total) || 0;
    var enMora = !!r.en_mora;

    if (enMora) {
      return { perfil: 'nuevo', motivo: 'Tiene un crédito en mora hoy. Revisar antes de asignarle cupo.' };
    }
    if (aTiempo >= PAGOS_PARA_PREFERENTE) {
      return { perfil: 'preferente', motivo: aTiempo + ' créditos pagados en fecha.' };
    }
    if (aTiempo >= PAGOS_PARA_RECURRENTE) {
      return { perfil: 'recurrente', motivo: aTiempo + ' crédito(s) pagado(s) en fecha de ' + total + '.' };
    }
    return { perfil: 'nuevo', motivo: total ? 'Tiene ' + total + ' crédito(s) pero ninguno pagado en fecha todavía.'
                                            : 'Sin historial con nosotros.' };
  }

  /* Los campos que la ficha de un socio necesita para este producto, y que hoy
     no existen en el Panel. `undefined` significa "no migrado"; null y '' son
     valores legítimos, así que no sirven para distinguir. */
  function camposNuevosDelSocio() {
    return {
      perfil: null,               // lo asigna Joan. null = sin asignar, y sin asignar no hay cupo.
      perfilSugerido: null,       // lo propone perfilSugerido()
      perfilMotivo: '',           // por qué se sugirió, para que Joan lo lea
      perfilAsignadoEn: null,     // fecha
      perfilHistorial: [],        // {fecha, de, a, motivo} — su spec pide saber quién cambió qué
      telefonoUsuario: '',        // el teléfono con el que entra. Es el usuario.
      registradoEn: null,         // cuándo se registró solo, si fue por registro público
      autorizacionDatos: null     // {fecha, version} de la Ley 1581
    };
  }

  return {
    VERSION: '2026-08-11',

    /* las reglas, para que ninguna pantalla las repita */
    PLAZO_MINIMO_DIAS: PLAZO_MINIMO_DIAS,
    PLAZO_MESES: PLAZO_MESES,
    TASA_FIJA_EA: TASA_FIJA_EA,
    TOPES: TOPES,
    PERFILES: PERFILES,
    ORDEN_PERFILES: ORDEN_PERFILES,

    /* el techo */
    topeVigente: topeVigente,
    ultimoTopeCertificado: ultimoTopeCertificado,
    topeDeReferencia: topeDeReferencia,

    /* la tasa */
    tirMensual: tirMensual,
    efectivoAnual: efectivoAnual,
    efectivoAnualPorFechas: efectivoAnualPorFechas,
    eaDeCosto: eaDeCosto,
    costoQueCabe: costoQueCabe,

    /* el catálogo */
    perfilValido: perfilValido,
    normalizarPerfil: normalizarPerfil,
    simular: simular,
    sumarMeses: sumarMeses,

    /* la migración */
    perfilSugerido: perfilSugerido,
    camposNuevosDelSocio: camposNuevosDelSocio,
    PAGOS_PARA_PREFERENTE: PAGOS_PARA_PREFERENTE,
    PAGOS_PARA_RECURRENTE: PAGOS_PARA_RECURRENTE
  };
});
