/* ============================================================================
 * Tu Garantía — Motor de reglas v1
 * Fase 2 del orden de build (§12): motor puro. Sin UI, sin base de datos,
 * sin dependencias externas.
 *
 * Moneda: COP en enteros (sin centavos). Zona horaria de referencia:
 * America/Bogota. Las fechas se manejan como "YYYY-MM-DD" o Date local y
 * NUNCA se convierten a UTC, así que no hay corrimiento de día.
 *
 * Todas las funciones son puras: mismos argumentos → mismo resultado. No leen
 * el reloj ni mutan lo que reciben. Si algo necesita "hoy", se pasa por
 * parámetro.
 *
 * ---------------------------------------------------------------------------
 * CAMBIO DE REGLA — 26-jul-2026, pedido de Joan. MANDA sobre el §1 y el §4 del
 * documento, que quedan desactualizados:
 *
 *   1. La garantía ya NO depende de la puntualidad. Acumula el 90% de TODO
 *      costo que el socio pague: costo del crédito, prórrogas, recargo de mora
 *      y los costos del plan de pagos.
 *   2. Cada día de mora cobra un 1% adicional sobre el capital, y ese recargo
 *      también acumula garantía.
 *
 * ---------------------------------------------------------------------------
 * LA MORA NO CASTIGA — 27-jul-2026, pedido de Joan. Deroga el §5 (la mora baja
 * un nivel), el §9 (suspensión de solicitudes desde el día 1) y suaviza el §4:
 *
 *   El mensaje al socio es "así pagues en mora, Joan siempre te va a prestar".
 *   Por eso: el nivel NUNCA baja, la mora no bloquea pedir de nuevo, y la
 *   garantía ya ganada no se borra jamás.
 *
 *   Lo único que queda es el castigo del §6 para el que a los 90 días no ha
 *   abonado NI UN PESO: ahí el socio queda suspendido y su garantía se
 *   CONGELA (no se pierde) hasta que vuelva a pagar. Un socio que abona algo,
 *   aunque sea tarde y aunque sea poco, nunca cae ahí.
 *
 * Lo que sí sigue premiando la puntualidad es la SUBIDA de nivel: la racha
 * cuenta pagos puntuales seguidos, y sin racha simplemente se sube más lento.
 * Nadie retrocede.
 * ---------------------------------------------------------------------------
 * PRECIO FIJO — 29-jul-2026, pedido de Joan. Deroga el §5 entero:
 *
 *   El costo es SIEMPRE el 20% del capital. Se acabaron los escalones por
 *   cobertura (20/12/5/3%). La garantía ya no fija el PRECIO, solo el CUPO.
 *
 *   Consecuencia que hubo que arreglar en el mismo movimiento: con el precio
 *   clavado y la mora sumando garantía, pagar tarde acumulaba MÁS que pagar en
 *   fecha (el atrasado paga costo + recargo, y todo sumaba igual). La app le
 *   estaba enseñando al socio que atrasarse convenía. Se corrigió con un BONO,
 *   no con un castigo: lo pagado con mora sigue sumando, pero al 50%; lo pagado
 *   en fecha suma al 100%. Nadie pierde garantía ni baja de nivel.
 *
 *   Y para que el cupo crezca rápido: FACTOR_GARANTIA de 0,90 a 1,00, factores
 *   de cupo de 1/1,25/1,5/2 a 1,5/2/2,5/3, y umbrales de nivel de 3/8/20 pagos
 *   a 2/5/10. Un socio que arranca con 200.000 llega al techo de 20 millones en
 *   11 créditos (5,5 meses) en vez de 28 (14 meses).
 * ---------------------------------------------------------------------------
 * DOS PRODUCTOS Y DOS GARANTÍAS — 2-ago-2026, pedido de Joan:
 *
 *   1. Aparece el PRÉSTAMO CON GARANTÍA: 5% mensual plano, de 1 a 6 meses,
 *      hasta el monto de la garantía que el socio YA se ganó pagando, uno a
 *      uno. El crédito quincenal al 20% sigue siendo el producto por defecto.
 *   2. La garantía se parte en dos que no valen lo mismo: la PRESTADA (el
 *      cupón por los datos, que se la regala la plataforma) y la GANADA (la que
 *      salió de pagar costos). Las dos suman para el cupo quincenal; solo la
 *      ganada respalda el préstamo con garantía.
 *      (6-ago-2026: y aparece una TERCERA, la de los referidos, que suma para el
 *      cupo, no es exposición y no respalda. Ver TOPE_REFERIDOS.)
 *   3. FACTOR_GARANTIA baja de 1,00 a 0,90 y el cupón de datos de 200.000 a
 *      100.000. El 10% que ya no va a garantía se reparte 7% operativo y 3%
 *      para ir devolviendo el cupón regalado (REPARTO_COSTO). Ese reparto es
 *      contabilidad interna de Joan: el socio ve su 90% y nada más.
 *   4. Entrada solo por invitación: códigos TG-XXXX-XXXX con dígito de
 *      control, uno por persona.
 *
 *   El corazón del producto es que el socio ELIGE: el respaldado cuesta menos
 *   pero deja el 20% del costo de garantía; el quincenal cuesta más pero deja
 *   el 75% y le sube el cupo rápido. Plata barata o crecer.
 * ---------------------------------------------------------------------------
 * EL CUPO ES LA GARANTÍA, UNO A UNO — 5-ago-2026, pedido de Joan. Es el cambio
 * más grande que se le ha hecho al motor y deroga dos cosas:
 *
 *   1. EL REPARTO pasa de 90/7/3 a 75/10/15. La garantía del socio baja al 75%
 *      del costo, el operativo sube al 10% y el 15% amortiza el cupón regalado.
 *      Pagado tarde el socio sigue recibiendo la mitad (37,5%) y la diferencia
 *      va entera a operativo: 37,5 / 47,5 / 15. El 15% del cupón se cobra
 *      igual, atrasado o no — hay que recuperarlo igual.
 *   2. MUERE FACTOR_CUPO. El cupo era garantía × factor de nivel (1,5 a 3);
 *      ahora es la garantía y nada más, topada por CUPO_MAXIMO. El segundo
 *      crédito de un socio que pidió 100.000 y pagó da 115.000 exactos, no
 *      230.000.
 *
 *   LOS NIVELES SE QUEDAN, y es una decisión explícita: siguen siendo el
 *   reconocimiento del que paga y siguen mandando el tope de prórrogas
 *   (PRORROGAS_POR_NIVEL) y sus requisitos. Lo único que pierden es influencia
 *   sobre el cupo. Y el nivel sigue sin bajar nunca.
 *
 *   POR QUÉ. Con el reparto viejo la exposición de Joan CRECÍA: prestaba
 *   177.000 contra 118.000 de garantía de la cual 100.000 la había puesto él
 *   —arriesgaba 159.000 y subiendo—. Ahora presta 115.000 contra 115.000 y de
 *   eso solo el cupón no está respaldado por lo que el socio pagó: arriesga
 *   97.000 y BAJANDO, porque el 15% de cada costo va amortizando ese cupón.
 *   Al crédito 13 arriesga cero (ver amortizarCupon).
 *
 *   La regla en una frase: cada crédito pagado en fecha te sube el cupo un 15%
 *   (0,20 × 0,75). Duplica en cinco créditos.
 *
 *   Y VA UN FRENO PREPARADO Y APAGADO: el 15% compone, así que el cupo se va a
 *   millones antes del crédito 24. FRENO_INGRESO topa la cuota a una fracción de
 *   la quincena del socio, viene en false y solo lo enciende Joan desde Ajustes
 *   del Panel (ver frenarPorIngreso).
 *
 *   LA PREGUNTA PARA LOS CASOS RAROS que el motor no tiene escritos: ¿esto hace
 *   que la exposición de Joan CREZCA? Si la respuesta es sí, está mal.
 * ---------------------------------------------------------------------------
 * DECISIONES tomadas donde el documento no era explícito (revisar con Joan):
 *
 * D1. La ventana mínima de 5 días (§7.3) se mide contra la fecha de corte YA
 *     corrida por domingo/festivo, no contra la nominal. Es la fecha en que el
 *     socio realmente tiene que pagar, y favorece al cliente.
 * D2. "Siguiente día hábil" (§7.1) = saltar domingos y festivos. El SÁBADO se
 *     acepta como día de corte, porque la regla solo dispara con "domingo o
 *     festivo" y en tu operación el sábado se trabaja (8am–3pm en el CRM).
 * D3. RESUELTA el 27-jul-2026: el §5 decía "una mora baja un nivel". Ya no baja
 *     nada. evaluarNivel() acepta un 4º parámetro `nivelAlcanzado` que hace de
 *     piso, y la capa de datos guarda ahí el nivel más alto que el socio haya
 *     tenido.
 * D4. Platino se evalúa literal como dice la tabla (20 pagos + 6 meses sin
 *     mora); no le exige la racha ≥ 4 de Oro. Gana el nivel más alto cuyos
 *     propios requisitos se cumplan.
 * D5. El costo de la prórroga se cobra APARTE (movimiento propio), no se suma
 *     al total_a_pagar del crédito: el socio paga el costo y sigue debiendo el
 *     mismo total en el corte nuevo. Ese movimiento SÍ genera garantía.
 * D6. El crédito prorrogado y pagado en su corte nuevo también acumula, como
 *     cualquier otro pago.
 * D7. El plan de pagos reparte el CAPITAL en 3 cortes (literal §8) y sus costos
 *     del 5% también generan garantía. Qué pasa con el costo original impago
 *     sigue pendiente.
 * D8. calcularCupo redondea hacia abajo (Math.floor): nunca ofrecer más cupo
 *     del que da la fórmula.
 * D9. El 1% diario de mora corre sobre el CAPITAL (igual que la prórroga, §8),
 *     es SIMPLE —no compuesto— y no tiene tope por defecto.
 *     Ojo con el número: 1% diario ≈ 3.678% efectivo anual. Está muy por encima
 *     de la tasa de usura colombiana. El motor lo calcula porque así se pidió;
 *     el tope, si se pone, se decide arriba y se pasa por opciones.topeDias.
 * D10. Los días de mora se cuentan calendario, de la fecha de corte a la fecha
 *     de pago. Pagar el mismo día del corte es puntual: 0 días, 0 recargo.
 * D11. §9 solapa M2 (46–90) con castigo (90+). Acá M2 llega hasta 89 y desde
 *     el día 90 es castigo.
 * D12. (27-jul-2026, actualizada el 2-ago-2026) El §3 queda reemplazado: el
 *     cupón ya no es una tabla de tres niveles de KYC sino un puntaje DATO POR
 *     DATO (DATOS_KYC) que suma 100.000 exactos al completarlo todo. El reparto
 *     por dato es criterio nuestro: pesa más lo que más baja el riesgo (selfie
 *     18.000, fotos de la cédula 10.000 cada una, referencia 10.000) y menos lo
 *     barato de falsear. Si Joan quiere mover un valor, tiene que compensarlo
 *     en otro: hay una prueba que exige que los 15 sumen 100.000 clavados.
 * D13. Techo de la plataforma: CUPO_MAXIMO = 20 millones. calcularCupo nunca
 *     devuelve más, por alta que sea la garantía.
 * D14. (27-jul-2026 · topada el 6-ago-2026 · SACADA DE LA PRESTADA el 6-ago-2026,
 *     tarde) Un referido suma 5.000 SOLO cuando ya pagó un crédito. Esos 5.000
 *     eran garantía PRESTADA, o sea exposición de Joan, y el tope de la mañana
 *     —techo de 100.000 compartido con el cupón— topaba la exposición pero no la
 *     dejaba de subir para el cliente de mostrador, que es la mayoría: con la
 *     ficha a medias (20.000 de cupón) el techo no muerde nunca y un socio ya
 *     SALDADO volvía a expuesto 46.000 con diez referidos. Ahora los referidos
 *     son su propia parte de la garantía: SUBEN EL CUPO Y NO SON EXPOSICIÓN, y no
 *     respaldan el préstamo con garantía. Ver TOPE_REFERIDOS.
 * D15. (6-ago-2026) El cupo descuenta TODO el capital que ya está afuera, de los
 *     dos productos y con la misma regla: la garantía que sostiene un quincenal
 *     vigente no puede volver a dar cupo. Ver desglosarGarantia (`comprometida`
 *     y `capital_quincenal`).
 * ==========================================================================*/

/* 28-oct-2026 (arreglador final, R1) — LA FIRMA DE LLEGADA, la misma de
   app/puente.js. Este archivo ya estaba publicado sin versión en la dirección,
   y cambia en v141 (el tramo M1 de TRAMOS_MORA, abajo): desde ahora las siete
   páginas que lo cargan lo piden con …?v=141 y, antes de arrancar su bloque
   grande, miran que haya firmado aquí. Sin la firma, lo que corrió no es este
   archivo (no llegó, o una caché dio el de antes) y la página dice que se
   recargue en vez de cobrar con las reglas de dos versiones. Va PRIMERO por la
   razón que explica puente.js. En Node no hay document y no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.MotorReglas = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------------------------------------------------------- reglas */

  /* DESDE CUÁNDO RIGEN ESTAS REGLAS — 6-ago-2026.
   *
   * El 6 de agosto Joan abrió la app y vio que podía pedir 308.000 cuando el
   * número correcto era 145.000. No había ningún error de cuenta: estaba
   * mirando una copia publicada el 4, con el 90% de garantía por costo y el
   * cupo multiplicado por el factor de nivel. Las dos reglas se derogaron el 5
   * (ver REPARTO_COSTO y calcularCupo). Los dos motores se veían iguales por
   * fuera y contestaban distinto, y no había forma de saber cuál era cuál sin
   * abrir el archivo.
   *
   * Esta constante es esa forma: la app la pinta en el pie de cada pantalla. Si
   * una cifra vuelve a no cuadrar, lo primero que hay que mirar es esta fecha,
   * antes de tocar una sola línea de la cuenta.
   *
   * SE SUBE CUANDO CAMBIA UNA REGLA DE PLATA —tasa, reparto, cupo, garantía,
   * mora—, no cuando se arregla una pantalla: para eso está VERSION_APP en
   * socio.html. Si esta fecha cambia, el cupo de alguien pudo haber cambiado. */
  /* 27-sep-2026: el 80/20 de Joan (del COSTO, pague cuando pague) y la mora
     sin garantía en los créditos pedidos desde FECHA_MORA_SIN_GARANTIA.
     7-dic-2026: el precio de Plata (TASA_PLATA) y el tope de créditos a la vez
     (FECHA_TOPE_CREDITOS). Es el día en que SALE: si la publicación se corre,
     esta fecha se corre con ella (RECETA-PLATA-BRONCE.md, «Mover fechas»). */
  var REGLAS_VIGENTES_DESDE = '2026-12-07';

  /* 2-sep-2026 — LOS NIVELES CAMBIAN DE NATURALEZA, por decision de Joan:
     ya no se ganan por puntualidad, son EL TRAMO DE LA GARANTIA de hoy. Nueve
     nombres, en orden; el nombre es la llave de todo diccionario, asi que va
     UNA vez aunque el tramo de hierro cubra dos escalones de la escala que
     Joan dicto (0-100 y 100-200: ambos hierro). Los cuatro nombres viejos
     siguen adentro a proposito: un paquete guardado con nivel:'plata' no puede
     reventar la app nueva. */
  var NIVELES = ['hierro', 'aluminio', 'bronce', 'plata', 'oro', 'platino',
                 'diamante', 'materia oscura pro', 'misterio'];

  /* El tramo en pesos de cada nivel. `desde` INCLUSIVO: 200.000 exactos ya son
     aluminio — la convencion esta clavada en pruebas por los dos lados de cada
     frontera. La escala duplica en cada salto (decision de Joan, 2-sep). */
  var TRAMOS_NIVEL = [
    { desde: 0,        nivel: 'hierro' },
    { desde: 200000,   nivel: 'aluminio' },
    { desde: 400000,   nivel: 'bronce' },
    { desde: 800000,   nivel: 'plata' },
    { desde: 1600000,  nivel: 'oro' },
    { desde: 3200000,  nivel: 'platino' },
    { desde: 6400000,  nivel: 'diamante' },
    { desde: 12800000, nivel: 'materia oscura pro' },
    { desde: 25000000, nivel: 'misterio' }
  ];

  /* El nombre como se PINTA. 'materia oscura pro' capitalizado a lo bruto
     saldria "Materia oscura pro"; el PRO va en mayusculas porque asi lo bautizo
     Joan. Las pantallas usan esto, nunca text-transform. */
  var NOMBRE_NIVEL = { 'materia oscura pro': 'Materia Oscura PRO' };
  function nombreNivel(nivel) {
    var n = normalizarNivel(nivel, 'nivel');
    if (NOMBRE_NIVEL[n]) return NOMBRE_NIVEL[n];
    return n.charAt(0).toUpperCase() + n.slice(1);
  }

  /* §5 DEROGADO (29-jul-2026): ya no hay escalones de tasa por cobertura.
     El costo es SIEMPRE el 20% del capital. La garantía dejó de fijar el
     PRECIO y ahora fija solo el CUPO: cuánto puede pedir. */
  var TASA_CREDITO = 0.20;
  /* 8-sep-2026 — EL TECHO SE SEPARÓ DEL ESTÁNDAR, por decisión de Joan. Lo pidió
     dos veces («que se pueda modificar, incluso incrementar») después de leer
     el letrero completo: el techo legal de usura de sep-2026 es 29,24% E.A.;
     el 20% por quincena equivale a 8.348% E.A. y el 50% a 1.926.925% E.A.;
     cobrar por encima del tope es el delito del art. 305 del Código Penal y el
     responsable es él como persona natural; y como el 75% del costo se vuelve
     garantía —cupo uno a uno—, al 50% el cupo del socio sube 37,5% por crédito
     y su exposición crece. Se le recomendó dejar el 20%. Decidió subirlo.
     Lo que cambia acá es UNA reja: calcularCosto acepta hasta el 50%. El 20%
     sigue siendo la tasa por defecto (TASA_CREDITO) en todo el motor. */
  var TASA_CREDITO_MAXIMA = 0.50;

  /* 1-dic-2026 — LO QUE ABRE EL NIVEL: PLATA CUESTA MENOS Y BRONCE ABRE DOS.
     Decisión de Joan:

       «quiero que cuando el cliente llegue al nivel plata de la pista pueda
        tener acceso a creditos con solo el 15% del costo y que sea el premio
        de llegar a plata, en el nivel anterior broce que el cliente puede
        acceder a creditos A Y B osea 2 creditos a la vez»

     Y sus cuatro respuestas («Sí, lo recomendado»):
     1. «15 %» es el costo: de 20 a 15 por cada 100. $300.000 cuestan $45.000.
     2. Hierro y Aluminio, un crédito a la vez; desde Bronce, hasta dos. Es un
        tope NUEVO para todos —hasta hoy cualquiera tenía los que quisiera—, y
        sin él Bronce no abría nada. Quien ya tenga más abiertos los conserva.
     3. Las dos cosas piden estar AL DÍA: ningún crédito abierto con el corte
        vencido. El nivel no baja, que los términos lo prometen: mientras dure
        el atraso se pierden el precio y el segundo crédito, no el nivel.
     4. El cliente ve pesos: «Costo · precio Plata $45.000». Nunca el 15 %.

     TASA_CREDITO NO SE TOCA: los créditos sin tasa_aplicada caen a ella, y si
     bajara se recalcularían los viejos. El 15 % se pone en el ALTA y queda
     guardado en el crédito: uno abierto al 20 % sigue al 20 % aunque el
     cliente llegue a Plata, y uno de Plata sigue al 15 % —sus prórrogas
     también— aunque después se atrase.

     LO QUE CUESTA, y se le dijo a Joan con el plan: en Plata su parte de un
     crédito de $300.000 baja de $12.000 a $9.000, y el cliente suma $36.000
     de garantía en vez de $48.000 (el 80 % de un costo más chico). De Plata a
     Oro, pidiendo $300.000 cada quincena, son 23 créditos en vez de 17.

     EL PRECIO SE PIDE EXPLÍCITO. simularCredito no lo deduce del nivel,
     porque PlataChat también le manda nivelSocio y no entra en esto: quien lo
     quiere pregunta tasaDelNivel(nivel, alDia) y lo pasa en `opciones.tasa`. */
  var TASA_PLATA = 0.15;
  var NIVEL_PRECIO_PLATA = 'plata';
  var NIVEL_DOS_CREDITOS = 'bronce';
  /* El tope rige 7 días después de publicar, con aviso en la app desde el día
     en que sale: los términos (punto 11) prometen avisar ANTES de que rija.
     Hasta esta fecha no hay tope, que es la regla de siempre. SI LA
     PUBLICACIÓN SE CORRE, ESTA FECHA SE CORRE CON ELLA. */
  var FECHA_TOPE_CREDITOS = '2026-12-14';
  // El ejemplo en pesos de las pantallas: «por cada $300.000, $45.000 en vez de $60.000».
  var CAPITAL_EJEMPLO_PRECIO = 300000;
  /* 8-sep-2026 — EL PRIMER CRÉDITO DEL NUEVO. Lo que se le ofrece a todo el que
     se registra, hasta que Joan lo cambie desde Ajustes (vive en la base,
     politica_nuevos; esto es el valor por defecto y la cuenta). Pedido de Joan:
     «100.000 pesos con un 35% en costos a los 8 días». */
  var POLITICA_NUEVOS_DEF = {
    capital: 100000, costo_pct: 35, dias: 8,
    texto: 'Por ser cliente nuevo todavía no puedes acceder a los créditos premium. ' +
           'Este es tu primer crédito: si lo pagas en fecha, el siguiente será mayor.'
  };

  /* §3 REEMPLAZADO (27-jul-2026): el cupón ya no es una tabla de tres escalones.
     La plataforma presta garantía DATO POR DATO: cada cosa que el socio entrega
     le sube el cupón. Así el que quiere crédito tiene un motivo concreto para
     darnos información.

     2-ago-2026: el cupón completo baja de 200.000 a 100.000 exactos. La razón
     es que ahora la garantía tiene dos partes que NO valen lo mismo: la
     PRESTADA (este cupón, que se la regalamos nosotros) y la GANADA (la que
     sale de pagar costos). Solo la ganada respalda el préstamo con garantía,
     porque prestar contra el cupón sería prestar contra plata nuestra. Con el
     cupón en 100.000 el riesgo inicial por socio queda a la mitad y el 3% de
     cada costo lo va devolviendo (ver REPARTO_COSTO).

     El reparto entre los 15 datos sigue el mismo criterio: pesa más lo que más
     baja el riesgo y menos lo barato de falsear. */
  var DATOS_KYC = [
    { id: 'nombre', etiqueta: 'Tu nombre completo', ayuda: 'Como aparece en la cédula', tipo: 'texto', valor: 5000 },
    { id: 'cedula', etiqueta: 'Número de cédula', ayuda: 'Solo los números', tipo: 'numero', valor: 8000 },
    { id: 'celular', etiqueta: 'Tu celular', ayuda: 'Al que te podamos escribir', tipo: 'numero', valor: 5000 },
    { id: 'whatsapp', etiqueta: 'Ese celular tiene WhatsApp', ayuda: 'Para avisarte de tus pagos', tipo: 'si', valor: 2000 },
    { id: 'correo', etiqueta: 'Tu correo', ayuda: 'Opcional pero suma', tipo: 'texto', valor: 2000 },
    { id: 'ciudad', etiqueta: 'Ciudad y barrio', ayuda: 'Dónde vives', tipo: 'texto', valor: 5000 },
    { id: 'direccion', etiqueta: 'Dirección de tu casa', ayuda: 'Calle, carrera y número', tipo: 'texto', valor: 5000 },
    { id: 'vivienda', etiqueta: 'Tipo de vivienda', ayuda: 'Propia, arriendo, familiar…', tipo: 'texto', valor: 5000 },
    { id: 'pago', etiqueta: 'Tu Nequi o llave', ayuda: 'Por donde recibes la plata', tipo: 'texto', valor: 5000 },
    { id: 'celular2', etiqueta: 'Un segundo teléfono', ayuda: 'De la casa o del trabajo', tipo: 'numero', valor: 2000 },
    { id: 'referencia', etiqueta: 'Una referencia', ayuda: 'Nombre y teléfono de alguien que te conozca', tipo: 'texto', valor: 10000 },
    { id: 'ubicacion', etiqueta: 'Tu ubicación en el mapa', ayuda: 'Se toma una sola vez', tipo: 'mapa', valor: 8000 },
    { id: 'foto_cedula_frente', etiqueta: 'Cédula por delante', ayuda: 'Una foto que se lea bien', tipo: 'foto', valor: 10000 },
    { id: 'foto_cedula_reverso', etiqueta: 'Cédula por detrás', ayuda: 'La otra cara', tipo: 'foto', valor: 10000 },
    { id: 'foto_selfie', etiqueta: 'Selfie con tu cédula', ayuda: 'Tú sosteniéndola al lado de tu cara', tipo: 'foto', valor: 18000 }
  ];
  var CUPON_KYC_MAXIMO = 100000;   // suma exacta de los 15 datos de arriba

  var GARANTIA_POR_REFERIDO = 5000; // pero solo cuando el referido ya pagó

  /* 25-nov-2026 — EL CUPO POR CÓDIGO DE INVITACIÓN. Joan: «para que se le active
     al nuevo cliente 50.000 de cupo automaticamente», y «Sí, constrúyelo» sobre
     el boceto, que dice «Cupo para empezar $50.000».
     26-nov-2026 — SE SUMA A LO DE SUS DATOS, SIN PASAR DEL TECHO DEL CUPÓN
     (CUPON_KYC_MAXIMO): ver cuponConCodigo. Se construyó como piso (el mayor
     entre sus datos y 50.000) y, medido con lo que el registro pide hoy, no le
     cambiaba nada a quien mandaba la cédula y la cara: sus datos ya daban
     80.000. Joan: «Sí, que sumen». Con el techo nadie pasa de lo que puede tener
     cualquiera con todos sus datos; sin él serían 150.000 de salida a quien no
     ha pagado un peso.
     Como es cupón, es garantía PRESTADA: entra a lo expuesto y no respalda el
     préstamo con garantía. Quién lo tiene no lo decide el motor: llega en
     entrada.cupo_por_codigo, y el puente lo manda solo si Joan lo activó en la
     ficha (s.invitacion.activa). */
  var CUPO_POR_CODIGO = 50000;
  /* Y EL DESCUENTO DE QUIEN INVITA, según el PRIMER crédito de la persona que
     trajo, y solo cuando ella lo pagó a tiempo y autorizó que se sepa. Con un
     primer crédito de 50.000 son 5.000; desde 100.000, 10.000 (lo del piloto).
     La cuenta de Joan es de noviembre: con 10.000 sobre un crédito de 50.000 el
     negocio aguanta 13 de cada 100 que no paguen; con 5.000, 20.
     27-nov-2026 — YA NO ES UN DESCUENTO: ES LO QUE JOAN LE PAGA a quien invitó,
     a su Nequi, una vez por persona (el anfitrión: «Sí, pago fijo» y «Sí, así»
     el 26-nov). Los mismos números: cuesta lo mismo que el descuento, más el
     envío. El día lo da diaDePagoInvitar; quién cuenta, el puente
     (pagoPorInvitado). */
  var CUPON_POR_INVITADO = [{ desde: 0, valor: 5000 }, { desde: 100000, valor: 10000 }];
  var CUPO_MAXIMO = 20000000;       // techo de la plataforma: 20 millones

  /* ==========================================================================
   * LOS REFERIDOS SON SU PROPIA PARTE DE LA GARANTÍA — 6-ago-2026 (tarde), y
   * este es el segundo intento sobre el mismo defecto. El primero está abajo,
   * completo, porque explica por qué este es distinto.
   *
   * EL PRIMER INTENTO (misma mañana). Los 5.000 de cada referido eran garantía
   * PRESTADA —los pone la plataforma, igual que el cupón por los datos—, así que
   * eran exposición de Joan y sin tope un socio que NUNCA PAGÓ UN PESO llegaba a
   * 2.600.000 de cupo con 500 referidos, y un socio ya SALDADO volvía a quedar
   * expuesto con cada referido nuevo. Se topó la prestada COMPLETA (cupón +
   * referidos) en 100.000, más un segundo tope hasta la garantía ganada.
   *
   * POR QUÉ NO ALCANZÓ, MEDIDO. Ese techo tapa la exposición del socio de ficha
   * COMPLETA, que es el único que llena los 100.000. El cliente de mostrador
   * —nombre + cédula + celular + WhatsApp, 20.000 de cupón— tiene 80.000 de hueco
   * bajo el techo y ahí no muerde nunca:
   *
   *     refs  créd 0    1       2       3       4       8
   *        0  20.000  17.000  14.000  11.000   8.000   0 (saldado)
   *       10  20.000  32.000  44.000  56.000  58.000  46.000
   *       40  20.000  32.000  44.000  56.000  68.000  76.000
   *
   *   Un socio SALDADO volvía a expuesto 46.000 con diez referidos, y `saldado`
   *   pasaba de true a false: exactamente el defecto que el tope venía a cerrar.
   *   La raíz es que cada referido acredita 0,75 pesos de tope nuevo por cada peso
   *   de costo que el padrino paga (FACTOR_GARANTIA), mientras el 15% solo devuelve
   *   0,15: la exposición nueva entra más rápido que la vieja se va.
   *
   * LO QUE SE ELIGIÓ AHORA. Los referidos salen de la PRESTADA y pasan a ser una
   * tercera parte de la garantía: suman para el CUPO quincenal, NO son exposición
   * (no entran al cupón que hay que recuperar) y NO respaldan el préstamo con
   * garantía. La exposición vuelve a ser una sola cosa —el cupón por los datos
   * menos lo recuperado— y por eso ahora es ESTRUCTURAL que no suba: no hay número
   * de referidos que la mueva, con cualquier ficha. Ya no es un tope que hay que
   * elegir bien; es que los referidos no viven más de ese lado.
   *
   * POR QUÉ NO ACREDITAN GANADA A SECAS, que era la forma más corta de decirlo:
   * la GANADA respalda el préstamo con garantía UNO A UNO (maximoRespaldado), y eso
   * sí es plata de Joan saliendo. Con 40 referidos serían 200.000 de respaldado
   * contra algo que el padrino no pagó, y encima invisible: `expuesto` mira el
   * cupón, no el capital del respaldado. Habríamos cambiado una exposición que se
   * ve por una que no. Por eso es una parte aparte y no un alias de la ganada.
   *
   * Y NO ES GRATIS, dicho de frente: el cupo quincenal que dan los referidos SÍ es
   * capital de Joan saliendo, aunque no lo cuente `expuesto`. Lo que lo sostiene es
   * el tope de acá abajo —no pasan de la garantía que el socio se ganó pagando—, o
   * sea que solo cobra el que ya demostró que paga, y que el referido pagó su
   * crédito antes de contar. El día que Joan quiera premiar más fuerte, el premio
   * tiene que salir de la ganancia (el 10% operativo), no del cupo.
   *
   * CONFIGURABLE, una sola palanca ahora, para que Joan la pueda mover sin tocar
   * una cuenta:
   *   hasta_la_ganada true = los referidos no pasan de la garantía ganada.
   *                   false = sin tope (el comportamiento viejo, para comparar).
   * `techo_prestada` QUEDÓ DEROGADO y no se lee más: era el techo de la prestada
   * compartido con el cupón de datos, y los referidos ya no son prestada. Si
   * quedara vivo, movería un tope que no aplica y el número no cambiaría.
   * ========================================================================*/
  var TOPE_REFERIDOS = {
    hasta_la_ganada: true
  };

  /* 3-ago-2026, pedido de Joan. Dos números que hasta hoy vivían escritos a mano
     dentro de la pantalla de la calculadora, cada producto con el suyo y sin
     ninguna razón: el quincenal pedía un mínimo de 100.000 y el préstamo con
     garantía, 50.000.

     MONTO_MINIMO manda en los DOS productos y también en el Panel: por debajo de
     50.000 el trabajo de desembolsar y cobrar se come la ganancia.

     MONTO_MAXIMO_CALCULADORA es otra cosa y no hay que confundirlos: es hasta
     dónde llega lo que el socio puede pedirse SOLO, desde el teléfono. El techo
     del negocio sigue siendo CUPO_MAXIMO; de 5 millones para arriba se habla con
     Joan. Por eso son dos constantes y no una. */
  var MONTO_MINIMO = 50000;
  var MONTO_MAXIMO_CALCULADORA = 5000000;

  /* §5 — FACTOR_CUPO ESTÁ DEROGADO (5-ago-2026), y no queda como dato muerto a
     propósito: era { bronce: 1,5 · plata: 2,0 · oro: 2,5 · platino: 3,0 } y
     multiplicaba la garantía para dar el cupo. Dejarlo escrito acá habría hecho
     que la próxima pantalla lo volviera a pintar ("×2 tu garantía") y eso ya no
     es verdad: el cupo es la garantía, uno a uno (calcularCupo).
     Lo que la garantía NO es, y por eso el factor era peligroso: no es plata
     depositada, es un puntaje. Con factor 2,5 se le prestaba dos veces y media
     lo que el socio había pagado en toda su historia, y la mitad de esa garantía
     la había puesto la plataforma con el cupón.

     2-sep-2026 — TODOS LOS NIVELES DAN DOS PRÓRROGAS, por decisión de Joan
     («todos inician con 2 prórrogas»). El nivel deja de decidir prórrogas y
     queda como el título del tamaño de la garantía. La tabla se conserva —y no
     una constante— porque prorrogasPermitidas() y sus llamadores ya la leen
     por nombre, y porque el día que Joan quiera diferenciar de nuevo, el sitio
     es este. Los bronce de ayer (1 prórroga) GANAN una; nadie pierde: por eso
     este cambio no exige congelar nivel_socio en los créditos abiertos. */
  var PRORROGAS_POR_NIVEL = { hierro: 2, aluminio: 2, bronce: 2, plata: 2,
    oro: 2, platino: 2, diamante: 2, 'materia oscura pro': 2, misterio: 2 };
  var TOPE_DURO_PRORROGAS = 2; // §8, tope duro por encima del nivel

  /* Cuánta garantía deja cada peso de costo pagado.
     5-ago-2026: baja de 0,90 a 0,75 (antes había bajado de 1,00 a 0,90 el
     2-ago). El otro 25% no se pierde: es lo que sostiene la plataforma (10% de
     costo operativo). Desde el 23-sep-2026 no hay tercera parte: el cupón de
     100.000 se sigue regalando pero ya no se amortiza con un pedazo del costo,
     así que sale del 20% de la empresa y no está separado en ningún sitio.

     El BONO POR PUNTUALIDAD se retiró el 23-sep-2026: en fecha y tarde suman
     lo mismo. Ver FACTOR_GARANTIA_MORA. */
  /* ---- 23-SEP-2026: EL REPARTO PASA A 80/20, Y EL BONO POR PUNTUALIDAD SE VA.
     Decisión de Joan, con las consecuencias puestas delante y aceptadas:

       «de lo que paga adicional el cliente fuera del capital son las ganancias,
        pero de esas ganancias un 80% va para sumarle a la garantía del cliente
        y el 20% para la empresa. así de sencillo»

     Lo que esto DEROGA, y conviene tenerlo escrito porque son tres cosas:

     1. El 75/10/15 entero. Ya no hay tres pedazos: hay dos.
     2. La línea del cupón. El 15% que iba devolviendo los 100.000 regalados
        desaparece del reparto. El cupón SE SIGUE REGALANDO — Joan lo decidió
        sabiendo que con 200 clientes son 20 millones que salen y no vuelven a
        entrar por esa puerta. Ahora es costo de adquisición puro y sale de su
        20%: al 20% de un costo de 60.000 lo recupera en nueve créditos, pero
        ya no está separado en ningún sitio, y por eso queda dicho acá.
     3. EL BONO POR PUNTUALIDAD. Antes pagar tarde valía la mitad (37,5%).
        Ahora es 80% pague cuando pague. Joan lo eligió a sabiendas de que su
        marca es «tu historial es tu garantía»: pagar a tiempo deja de tener
        premio y solo evita la mora. Si algún día se quiere volver a premiar,
        se mueve FACTOR_GARANTIA_MORA y NADA MÁS — todas las pantallas leen
        estas constantes, ninguna las escribe a mano.

     Y ES RETROACTIVO, porque la garantía se deriva del historial cada vez que
     se calcula, no se guarda. Los clientes de hoy van a ver su garantía subir
     sola: los cumplidos del 75 al 80, y el que pagó tarde del 37,5 al 80. Es
     más cupo del que tenían ayer con la misma historia. */
  var FACTOR_GARANTIA = 0.80;        // pagó en la fecha de corte o antes
  var FACTOR_GARANTIA_MORA = 0.80;   // pagó tarde: 23-sep-2026, suma lo mismo
  /* 26-sep-2026 — LA MORA YA NO SUMA, PERO LO QUE YA SUMÓ SE QUEDA.
     Desde el 23-sep la mora es toda de la empresa (decisión de Joan). Pero la
     garantía no se guarda: se recalcula desde el historial cada vez, así que
     quitarle la garantía a la mora se la quitaba TAMBIÉN hacia atrás, y los
     términos que firmaron los socios (versión del 6-ago) dicen que la parte de
     cada pago que se vuelve garantía «queda fija el día en que pagas». Medido
     sobre la cartera lavada de pruebas/motor.test.js: el socio perdía 56.250 de
     garantía sin haber hecho nada.
     Joan eligió el 26-sep que se quede, y lo afinó el mismo día: la llave es
     el día en que se PIDIÓ el crédito, no el día en que se paga la mora,
     porque el punto 12 de los términos dice que «un crédito se rige por las
     reglas que estaban vigentes el día que lo pediste». Así:
       · crédito pedido ANTES de esta fecha: toda su mora —la ya pagada y la
         que pague hasta terminarlo— suma como siempre: 0,375 en el quincenal
         (la «mitad» de entonces) y 0,10 en el de garantía;
       · crédito pedido desde esta fecha: su mora no suma nada.
     Son de quince días, así que en pocas semanas casi no quedan de los viejos.
     La fecha es la de la versión de los términos que lo dice: si se publica
     más tarde, se mueven las dos juntas
     (pruebas/la-mora-vieja-se-queda.test.js lo vigila). */
  var FECHA_MORA_SIN_GARANTIA = '2026-09-27';
  var FACTOR_GARANTIA_MORA_VIEJA = 0.375;
  var DIAS_VENTANA_MINIMA = 5;     // §7.3
  var DIAS_CORTE_FIJO = 15;        // §7 — día 15 y último del mes
  var CUOTAS_PLAN_DE_PAGOS = 3;    // §8
  var TASA_PLAN_DE_PAGOS = 0.05;   // §8 — costo fijo reducido sobre saldo insoluto
  /* El crédito a cuotas que Joan pacta al desembolsar (16-oct-2026; ver
     construirPlanACuotas). Seis cuotas y seis meses son el borde de lo que
     todavía es un crédito de quincena partido en pagos: más allá ya es el
     préstamo con garantía, que tiene sus propias reglas y su propia usura. */
  var CUOTAS_ALTA_MIN = 2;
  var CUOTAS_ALTA_MAX = 6;
  var DIAS_ALTA_MAX = 186;         // la última cuota, a no más de ~6 meses del desembolso
  var TASA_MORA_DIARIA = 0.01;     // 1% diario sobre el capital (cambio 26-jul-2026)
  var DIAS_CASTIGO = 90;           // §6 — en_mora → castigado

  // §9 — tramos de mora. `desde`/`hasta` en días corridos desde la fecha de
  // corte (negativo = todavía falta para el corte). D11: sin solapamiento.
  /* 28-oct-2026 (arreglador final, R1) — EL M1 YA NO MANDA A LAS REFERENCIAS.
     Decía «gestión con referencias», y el CRM lo enseña en «Cartera por tramo
     › Qué toca hacer»: le decía a Joan que desde el día 16 de atraso tocaba
     cobrar a través de las referencias. La Ley 2300 de 2023, art. 4, lo
     prohíbe sin excepción, y la política y los términos lo dicen desde su
     versión del 8-oct («A tus referencias no las llamamos para cobrarte»). Lo que toca en
     el M1 es lo mismo que en el D2, con el cliente, y se dice el porqué en la
     misma celda para que nadie lo «corrija» de vuelta. */
  var TRAMOS_MORA = [
    { tramo: 'vigente', desde: -Infinity, hasta: -3, accion: 'ninguna', canal: '—' },
    { tramo: 'preventivo', desde: -2, hasta: 0, accion: 'recordatorio amable', canal: 'push + WhatsApp' },
    { tramo: 'D1', desde: 1, hasta: 5, accion: 'recordatorio, oferta de prórroga', canal: 'WhatsApp' },
    { tramo: 'D2', desde: 6, hasta: 15, accion: 'contacto directo, oferta de plan de pagos', canal: 'llamada' },
    { tramo: 'M1', desde: 16, hasta: 45, accion: 'contacto directo con el cliente; nunca a sus referencias (Ley 2300, art. 4)', canal: 'llamada' },
    { tramo: 'M2', desde: 46, hasta: 89, accion: 'última instancia antes de castigo', canal: 'llamada' },
    // La garantía NO se pone en cero: se congela (ver evaluarCastigo).
    { tramo: 'castigo', desde: 90, hasta: Infinity, accion: 'suspender y congelar la garantía', canal: '—' }
  ];

  // Estados desde los que NO tiene sentido prorrogar (§6)
  var ESTADOS_SIN_PRORROGA = ['solicitado', 'aprobado', 'pagado', 'castigado', 'plan_de_pagos'];

  /* ---- Producto 2: préstamo con garantía (2-ago-2026) ----
     5% mensual PLANO sobre el capital original, igual que el 20% quincenal:
     no corre sobre saldo insoluto. De 1 a 6 meses, lo elige el socio.
     Se presta uno a uno contra la garantía GANADA: nunca contra la prestada,
     que sería prestar contra plata que le prestamos nosotros. */
  /* 2% MENSUAL SOBRE EL SALDO. No sobre el capital original: ver la cabecera de
     simularPrestamoRespaldado. Cobrado sobre el saldo, un crédito a 6 meses da
     26,8% efectivo anual y cabe debajo del techo de usura; cobrado plano sobre
     el millón daba 48,3% y no cabía. El número que ve el socio es el mismo. */
  var TASA_RESPALDADO_MENSUAL = 0.02;

  /* El piso del producto, por decisión de Joan (11-sep-2026): los préstamos con
     garantía son de un millón para arriba. Debajo de eso está el quincenal. */
  var MONTO_MINIMO_RESPALDADO = 1000000;
  var PLAZO_RESPALDADO_MIN = 1;
  var PLAZO_RESPALDADO_MAX = 6;
  var FACTOR_GARANTIA_RESPALDADO = 0.20;       // pagó en fecha
  var FACTOR_GARANTIA_RESPALDADO_MORA = 0.10;  // pagó tarde: la mitad
  var CORTES_POR_MES = 2;                      // 15 y último: un mes = dos cortes

  /* CUANTOS CORTES SE PUEDE CORRER EL ARRANQUE — 15-sep-2026, a peticion de
     Joan: «quiero ver la opcion para yo escoger el numero de cuotas y las
     fechas de pago». Uno solo, y no es una cifra de adorno: correr un corte
     mueve la primera cuota unos 15 dias, y con eso la efectiva anual BAJA.
     Es la misma palanca que arreglaria el hallazgo de usura del producto a 3
     meses —la primera cuota cae a 20 dias del desembolso, no a 30— solo que
     aca la mueve el socio, no Joan, y por eso cada opcion se cotiza aparte: la
     que no cabe debajo del techo no se ofrece. Dos cortes serian mes y medio
     sin pagar nada, que ya no es elegir cuando pagas sino otro producto. */
  var CORTES_ARRANQUE_MAX = 1;

  /* ---- El reparto de cada peso de costo ----
     23-sep-2026: de 75/10/15 a 80/20. Quedan derogados el 90/7/3 (5-ago) y el
     75/10/15 (5-ago a 23-sep).

       80% garantía del socio · 20% empresa · y nada más.

     `cupon` se queda en CERO en vez de desaparecer del objeto, y es a propósito:
     `repartirCosto` sigue devolviendo `amortiza_cupon` y `ganancia_cupon`, que
     valen 0 y no rompen a las nueve pantallas que los leen. Borrar la clave las
     dejaría con `undefined` haciendo cuentas — que es como se fabrica un NaN
     que nadie ve hasta que sale impreso al lado de un peso.

     Lo mismo vale para pagar tarde: ya no hay dos repartos. Es 80/20 siempre.
     El bono por puntualidad vivía en FACTOR_GARANTIA_MORA y ahí está dicho lo
     que se perdió al quitarlo. */
  var REPARTO_COSTO = { garantia: 0.80, operativo: 0.20, cupon: 0 };

  /* ---- EL FRENO POR INGRESO, PREPARADO Y APAGADO (5-ago-2026) ----
     El 15% compone. MEDIDO sobre la escalera de este motor, arrancando con el
     cupón de 100.000 y pagando todo en fecha: al crédito 24 el cupo llega a
     2.489.146 y solo el COSTO de esa quincena es 497.829 —más de lo que un
     asalariado gana en una quincena—, con una cuota total de 2.986.975. El freno
     topa la cuota a una fracción del ingreso quincenal del socio.

     VIENE APAGADO Y ASÍ SE QUEDA hasta que Joan lo encienda desde Ajustes del
     Panel. `activo:false` es la decisión, no un descuido: encenderlo le baja el
     cupo a socios que hoy ya lo tienen, y eso lo decide él.

     La fracción es configurable por la misma razón. 0,30 es el número de
     arranque —tres de cada diez pesos de la quincena— y no está medido contra
     nada todavía. */
  var FRENO_INGRESO = { activo: false, fraccion_quincena: 0.30 };

  /* ---- Códigos de invitación ----
     Crockford-32 sin confusables (no van I, L, O ni U). 7 al azar + 1 de
     verificación, para que un código mal dictado por WhatsApp se caiga en el
     celular y no le haga perder el tiempo a Joan. */
  var ALFABETO_CODIGO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  var LARGO_CODIGO = 8;         // 7 al azar + 1 de verificación
  var PREFIJO_CODIGO = 'TG';    // 'Tu Garantía' (antes 'QNC', de Quincena)

  /* ----------------------------------------------------------- validación */

  function esNumero(v) {
    return typeof v === 'number' && isFinite(v);
  }

  // Admite negativos: solo se usa para el ajuste manual de la migración.
  function numeroFinito(v, nombre) {
    if (!esNumero(v)) throw new TypeError(nombre + ': se esperaba un número, llegó ' + describir(v));
    return v;
  }

  function numeroNoNegativo(v, nombre) {
    if (!esNumero(v)) throw new TypeError(nombre + ': se esperaba un número, llegó ' + describir(v));
    if (v < 0) throw new RangeError(nombre + ': no puede ser negativo (' + v + ')');
    return v;
  }

  function numeroPositivo(v, nombre) {
    numeroNoNegativo(v, nombre);
    if (v === 0) throw new RangeError(nombre + ': debe ser mayor que cero');
    return v;
  }

  function enteroNoNegativo(v, nombre) {
    numeroNoNegativo(v, nombre);
    if (Math.floor(v) !== v) throw new RangeError(nombre + ': debe ser entero (' + v + ')');
    return v;
  }

  function describir(v) {
    if (v === null) return 'null';
    if (typeof v === 'string') return 'la cadena "' + v + '"';
    if (typeof v === 'number') return String(v);
    return typeof v;
  }

  function normalizarNivel(nivel, nombre) {
    nombre = nombre || 'nivelSocio';
    if (typeof nivel !== 'string') throw new TypeError(nombre + ': se esperaba texto, llegó ' + describir(nivel));
    var n = nivel.trim().toLowerCase();
    if (NIVELES.indexOf(n) === -1) {
      throw new RangeError(nombre + ': nivel desconocido "' + nivel + '". Válidos: ' + NIVELES.join(', '));
    }
    return n;
  }

  /* ---------------------------------------------------------------- fechas */

  var RE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

  // Acepta Date o "YYYY-MM-DD" y devuelve un Date local a medianoche.
  // Ojo: new Date("2026-07-15") parsea en UTC y en Bogotá cae el día 14; por eso
  // se arma a mano.
  function aFechaLocal(valor, nombre) {
    nombre = nombre || 'fecha';
    if (valor instanceof Date) {
      if (isNaN(valor.getTime())) throw new RangeError(nombre + ': Date inválida');
      return new Date(valor.getFullYear(), valor.getMonth(), valor.getDate());
    }
    if (typeof valor === 'string') {
      var m = RE_ISO.exec(valor.trim());
      if (!m) throw new TypeError(nombre + ': se esperaba "YYYY-MM-DD" o Date, llegó "' + valor + '"');
      var a = +m[1], mes = +m[2] - 1, d = +m[3];
      var f = new Date(a, mes, d);
      if (f.getFullYear() !== a || f.getMonth() !== mes || f.getDate() !== d) {
        throw new RangeError(nombre + ': esa fecha no existe (' + valor + ')');
      }
      return f;
    }
    throw new TypeError(nombre + ': se esperaba "YYYY-MM-DD" o Date, llegó ' + describir(valor));
  }

  function iso(fecha) {
    var m = fecha.getMonth() + 1, d = fecha.getDate();
    return fecha.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }

  // Diferencia en días calendario. Se pasa por UTC solo para el cálculo, así el
  // horario de verano de otras zonas no mete medio día de error.
  function diasEntre(desde, hasta) {
    var a = Date.UTC(desde.getFullYear(), desde.getMonth(), desde.getDate());
    var b = Date.UTC(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
    return Math.round((b - a) / 86400000);
  }

  function sumarDias(fecha, n) {
    return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + n);
  }

  function ultimoDiaDelMes(anio, mes) {
    return new Date(anio, mes + 1, 0).getDate(); // día 0 del mes siguiente
  }

  /* ------------------------------------------------- festivos colombianos */
  /* Mismo algoritmo del CRM de cobranzas (§7.2): Ley Emiliani + Pascua. */

  function pascua(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100,
      d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7,
      m = Math.floor((a + 11 * h + 22 * l) / 451),
      mes = Math.floor((h + l - 7 * m + 114) / 31),
      dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mes - 1, dia);
  }

  function sigLunes(f) {
    var x = new Date(f.getFullYear(), f.getMonth(), f.getDate()), w = x.getDay();
    if (w !== 1) x.setDate(x.getDate() + ((8 - w) % 7 || 7));
    return x;
  }

  var _cacheFestivos = {};

  // Set con los festivos del año en formato "YYYY-MM-DD".
  function festivosDelAnio(anio) {
    enteroNoNegativo(anio, 'anio');
    if (_cacheFestivos[anio]) return _cacheFestivos[anio];
    var set = {};
    var agregar = function (f) { set[iso(f)] = true; };

    // Fijos: Año Nuevo, Trabajo, Independencia, Boyacá, Inmaculada, Navidad.
    [[0, 1], [4, 1], [6, 20], [7, 7], [11, 8], [11, 25]].forEach(function (p) {
      agregar(new Date(anio, p[0], p[1]));
    });
    // Ley Emiliani (se corren al lunes): Reyes, San José, San Pedro y San Pablo,
    // Asunción, Día de la Raza, Todos los Santos, Independencia de Cartagena.
    [[0, 6], [2, 19], [5, 29], [7, 15], [9, 12], [10, 1], [10, 11]].forEach(function (p) {
      agregar(sigLunes(new Date(anio, p[0], p[1])));
    });
    // Móviles por Pascua: Jueves y Viernes Santo (no se corren) + Ascensión,
    // Corpus Christi y Sagrado Corazón (ya corridos al lunes).
    var p = pascua(anio);
    [-3, -2, 43, 64, 71].forEach(function (n) { agregar(sumarDias(p, n)); });

    _cacheFestivos[anio] = set;
    return set;
  }

  function esFestivo(fecha) {
    var f = aFechaLocal(fecha, 'fecha');
    return festivosDelAnio(f.getFullYear())[iso(f)] === true;
  }

  function esDomingo(fecha) {
    return aFechaLocal(fecha, 'fecha').getDay() === 0;
  }

  // D2: para efectos del corte, hábil = ni domingo ni festivo (sábado sí vale).
  function esDiaHabilDeCorte(fecha) {
    var f = aFechaLocal(fecha, 'fecha');
    return f.getDay() !== 0 && !esFestivo(f);
  }

  function siguienteDiaHabilDeCorte(fecha) {
    var f = aFechaLocal(fecha, 'fecha');
    for (var i = 0; i < 15; i++) {
      if (esDiaHabilDeCorte(f)) return f;
      f = sumarDias(f, 1);
    }
    throw new Error('siguienteDiaHabilDeCorte: 15 días seguidos no hábiles, revisar el calendario');
  }

  /* ------------------------------------------------ §7 calendario de cortes */

  // Cortes nominales de un mes: día 15 y último día (mes 0-based).
  function cortesNominalesDelMes(anio, mes) {
    return [
      new Date(anio, mes, DIAS_CORTE_FIJO),
      new Date(anio, mes, ultimoDiaDelMes(anio, mes))
    ];
  }

  /**
   * §7 — Fecha de corte de un crédito desembolsado en `fechaDesembolso`.
   * Toma el próximo corte fijo (15 o último día), lo corre al siguiente día
   * hábil si cae domingo o festivo, y lo descarta si quedan menos de 5 días
   * calendario (ventana mínima, §7.3), pasando al corte siguiente.
   *
   * @param {Date|string} fechaDesembolso  Date o "YYYY-MM-DD".
   * @returns {string} fecha de corte en "YYYY-MM-DD".
   */
  function calcularFechaCorte(fechaDesembolso) {
    return detalleFechaCorte(fechaDesembolso).fecha_corte;
  }

  /**
   * Igual que calcularFechaCorte pero con el detalle que la pantalla 3
   * necesita mostrar (§10): por qué se corrió y cuántos cortes se saltaron.
   */
  function detalleFechaCorte(fechaDesembolso) {
    var base = aFechaLocal(fechaDesembolso, 'fechaDesembolso');
    var anio = base.getFullYear(), mes = base.getMonth();
    var saltados = [];

    for (var vuelta = 0; vuelta < 24; vuelta++) {
      var candidatos = cortesNominalesDelMes(anio, mes);
      for (var i = 0; i < candidatos.length; i++) {
        var nominal = candidatos[i];
        var efectiva = siguienteDiaHabilDeCorte(nominal);
        var dias = diasEntre(base, efectiva); // D1: contra la fecha ya corrida

        if (dias >= DIAS_VENTANA_MINIMA) {
          var corrido = diasEntre(nominal, efectiva);
          return {
            fecha_corte: iso(efectiva),
            fecha_corte_nominal: iso(nominal),
            dias_corridos: corrido,
            corrido_por: corrido === 0 ? null : (esDomingo(nominal) ? 'domingo' : 'festivo'),
            dias_al_corte: dias,
            cortes_saltados: saltados
          };
        }
        if (dias >= 0) saltados.push(iso(efectiva)); // se saltó por ventana mínima
      }
      mes++;
      if (mes > 11) { mes = 0; anio++; }
    }
    throw new Error('detalleFechaCorte: no se encontró corte válido en 24 meses');
  }

  /** Cortes consecutivos a partir de (y sin incluir) una fecha dada. */
  function cortesSiguientes(fechaBase, cantidad) {
    enteroNoNegativo(cantidad, 'cantidad');
    var fechas = [], cursor = fechaBase;
    for (var i = 0; i < cantidad; i++) {
      cursor = calcularFechaCorte(cursor);
      fechas.push(cursor);
    }
    return fechas;
  }

  /* ------------------------------------------------------ §5 tasa y cupo */

  /**
   * Costo del crédito: SIEMPRE el 20% del capital (cambio 29-jul-2026).
   *
   * Conserva los dos parámetros y sus validaciones porque hay llamadores y
   * pruebas que cuentan con que reviente si el capital es cero o negativo.
   * La garantía ya no influye en el precio: ahora solo abre cupo.
   *
   * @returns {number} siempre 0.20
   */
  function calcularTasa(garantiaTotal, capitalSolicitado) {
    numeroNoNegativo(garantiaTotal == null ? 0 : garantiaTotal, 'garantiaTotal');
    numeroPositivo(capitalSolicitado, 'capitalSolicitado');
    return TASA_CREDITO;
  }

  /** Costo en pesos de un capital. Al 20% de siempre — o a la tasa PACTADA, si
   *  el crédito se cierra con otra.
   *
   *  29-ago-2026, pedido de Joan: poder bajar el porcentaje cuando el préstamo
   *  es de muy pocos días. El resto del sistema ya estaba listo —K(p) del
   *  puente cobra con p.costoPct y tasaDeProrroga respeta tasa_aplicada—; lo
   *  único clavado al 20% era esta función, que es la que cotiza en el alta.
   *
   *  Dos rejas, y las dos son deliberadas:
   *  · El techo es TASA_CREDITO_MAXIMA (50% desde el 8-sep-2026; era el 20%
   *    hasta ese día, y el 20% sigue siendo el ESTÁNDAR). Por encima revienta,
   *    no se topa en silencio: toparlo callado dejaría a Joan creyendo que
   *    cobró una cosa cuando cobró otra. La historia de esta línea y el
   *    letrero legal están arriba, junto a la constante.
   *  · Nunca cero. tasaDeProrroga hace numeroPositivo(tasa): un crédito
   *    pactado al 0% quedaría SIN PODER PRORROGARSE, y eso se descubriría el
   *    día que el cliente no pueda pagar — el peor día para descubrir algo.
   *
   *  La tasa llega DECIMAL (0.10 = 10%), como tasa_aplicada en todo el motor. */
  function calcularCosto(capital, tasaPactada) {
    var tasa = tasaPactada == null ? TASA_CREDITO : tasaPactada;
    numeroPositivo(tasa, 'tasaPactada');
    if (tasa > TASA_CREDITO_MAXIMA) {
      throw new RangeError('tasaPactada: el ' + Math.round(TASA_CREDITO_MAXIMA * 100) +
        '% es el techo, llegó ' + tasa);
    }
    return Math.round(numeroPositivo(capital, 'capital') * tasa);
  }

  /**
   * LA CONTRAPROPUESTA AL NUEVO, en números (8-sep-2026). Es la MISMA cuenta que
   * hace la base al instante en que el cliente pide (contrapropuesta_de en
   * base/20260908_primer_credito.sql): costo = capital × porcentaje, redondeado,
   * y la fecha de pago es hoy más los días. Acá vive para que el CRM la pueda
   * previsualizar y para probarla; si un día difieren, hay una prueba que grita.
   *
   * @param {object} politica {capital, costo_pct, dias, texto}
   * @param {string} hoyISO  el día en que se ofrece
   */
  function contrapropuestaNuevo(politica, hoyISO) {
    var p = politica || POLITICA_NUEVOS_DEF;
    var capital = Math.round(numeroPositivo(p.capital, 'politica.capital'));
    var pct = Math.round(numeroPositivo(p.costo_pct, 'politica.costo_pct'));
    if (pct > Math.round(TASA_CREDITO_MAXIMA * 100)) {
      throw new RangeError('politica.costo_pct: el ' + Math.round(TASA_CREDITO_MAXIMA * 100) + '% es el techo, llegó ' + pct);
    }
    var dias = Math.round(numeroPositivo(p.dias, 'politica.dias'));
    if (dias > 60) throw new RangeError('politica.dias: más de 60 días ya no es un primer crédito quincenal, llegó ' + dias);
    var costo = calcularCosto(capital, pct / 100);
    /* hoyISO llega como texto AAAA-MM-DD; iso() espera una fecha. */
    var f = new Date(String(hoyISO).slice(0, 10) + 'T00:00:00');
    f.setDate(f.getDate() + dias);
    return {
      capital: capital, costo_pct: pct, dias: dias, costo: costo, total: capital + costo,
      fecha_pago: iso(f), texto: String(p.texto || POLITICA_NUEVOS_DEF.texto)
    };
  }

  /**
   * §5 — Cupo máximo solicitable = LA GARANTÍA, UNO A UNO (5-ago-2026).
   *
   * El factor de nivel está derogado: multiplicaba la garantía por 1,5 a 3 y
   * con eso la exposición de Joan crecía crédito a crédito. Ahora el socio puede
   * pedir exactamente lo que respalda, y lo único que no está respaldado por
   * plata que él haya pagado es el cupón, que el 15% de cada costo va
   * devolviendo.
   *
   * `nivelSocio` se sigue recibiendo Y SE SIGUE VALIDANDO —un nivel inventado es
   * un error, no un cero silencioso— pero ya no mueve el resultado. Se conserva
   * en la firma porque el nivel sigue existiendo y porque hay llamadores y
   * pruebas que lo pasan; el día que se le quite, se le quita a todos a la vez.
   *
   * Redondea hacia abajo (D8) y no pasa del techo de la plataforma (D13).
   */
  function calcularCupo(garantiaTotal, nivelSocio) {
    var g = numeroNoNegativo(garantiaTotal, 'garantiaTotal');
    normalizarNivel(nivelSocio == null ? 'bronce' : nivelSocio);
    return Math.min(Math.floor(g), CUPO_MAXIMO);
  }

  /** Garantía que hace falta para poder pedir `cupo`. Uno a uno: es el mismo
     número. Se conserva la función porque la calculadora pregunta "cuánto me
     falta" y ese cálculo tiene que salir de un solo lado. */
  function garantiaNecesariaPara(cupo, nivelSocio) {
    var c = numeroNoNegativo(cupo, 'cupo');
    normalizarNivel(nivelSocio == null ? 'bronce' : nivelSocio);
    return Math.ceil(Math.min(c, CUPO_MAXIMO));
  }

  /**
   * QUÉ SE GANA SUBIENDO DE NIVEL, ahora que no es cupo (5-ago-2026).
   *
   * Esta función existía para vender "subí de nivel y pedí más", y eso dejó de
   * ser cierto el día que el cupo pasó a ser la garantía uno a uno: el cupo es
   * EL MISMO en los cuatro niveles y por eso viaja igual en los cuatro, para que
   * ninguna pantalla pueda insinuar una diferencia que no existe. Lo que de
   * verdad cambia por nivel son las PRÓRROGAS —cuántas veces puede aplazar un
   * corte— y el reconocimiento.
   *
   * 1-dic-2026 — y dos cosas más, que cada fila trae para que la Pista las lea
   * en vez de afirmarlas: `tasa` (el precio de un crédito nuevo estando al día:
   * el de Plata desde Plata) y `creditos_a_la_vez` (el tope del día
   * `opciones.hoy`; null sin fecha o antes de FECHA_TOPE_CREDITOS). El cupo
   * sigue sin moverse: Bronce reparte el mismo cupo entre dos.
   *
   * `factor` ya no viaja: era el número que la UI pintaba como "×2 tu garantía".
   * Si alguna pantalla lo lee, va a leer undefined, y es mejor que siga
   * prometiendo el doble.
   */
  function proyeccionNiveles(garantiaTotal, nivelActual, opciones) {
    var g = numeroNoNegativo(garantiaTotal, 'garantiaTotal');
    var actual = nivelActual == null ? null : normalizarNivel(nivelActual, 'nivelActual');
    /* Sin `hoy` no se sabe si el tope ya rige, y en la duda la fila no lo
       anuncia (null): una pantalla que olvida la fecha calla una regla, no
       inventa una. */
    var hoy = opciones && opciones.hoy != null ? opciones.hoy : null;
    /* 2-sep-2026: cada fila trae SU TRAMO en pesos (desde/hasta), que es lo
       que las pantallas necesitan para decir «te faltan $X para aluminio».
       `hasta` del último es null: misterio queda abierto por arriba. */
    return TRAMOS_NIVEL.map(function (t, i) {
      var n = t.nivel;
      return {
        nivel: n,
        nombre: nombreNivel(n),
        desde: t.desde,
        hasta: i + 1 < TRAMOS_NIVEL.length ? TRAMOS_NIVEL[i + 1].desde : null,
        // El mismo cupo en todos: el nivel no lo mueve.
        cupo: calcularCupo(g, n),
        mueve_el_cupo: false,
        prorrogas: Math.min(PRORROGAS_POR_NIVEL[n], TOPE_DURO_PRORROGAS),
        tasa: tasaDelNivel(n, true),
        creditos_a_la_vez: hoy == null ? null : creditosALaVez(n, hoy),
        actual: n === actual,
        alcanzado: actual != null && NIVELES.indexOf(n) <= NIVELES.indexOf(actual)
      };
    });
  }

  /* ==========================================================================
   * EL FRENO POR INGRESO — preparado y APAGADO (5-ago-2026, pedido de Joan)
   *
   * El 15% compone y no se detiene solo: 100.000 de cupo en el crédito 1 y
   * 2.489.146 en el 24, donde el costo de la quincena solo ya es 497.829. Un
   * asalariado colombiano no gana eso en una quincena, así que a partir de cierto
   * punto el cupo deja de ser una oportunidad y pasa a ser una trampa — para el
   * socio y para la cartera de Joan.
   *
   * El freno topa el cupo a lo que el socio pueda pagar con su quincena: la
   * CUOTA (capital + el 20% de costo) no puede pasar de una fracción de su
   * ingreso quincenal.
   *
   * VIENE APAGADO. `FRENO_INGRESO.activo` es false y estas funciones no se
   * aplican solas en ningún lado: `cupoQuincenal` solo las llama si quien
   * pregunta le pasa `opciones.freno.activo === true`. Joan lo enciende desde
   * Ajustes del Panel cuando quiera, con la fracción que quiera.
   * ========================================================================*/

  /** Configuración del freno, con los defaults aplicados y validada. */
  function configFreno(opciones) {
    var o = opciones || {};
    var fraccion = o.fraccion_quincena == null
      ? FRENO_INGRESO.fraccion_quincena
      : numeroPositivo(o.fraccion_quincena, 'freno.fraccion_quincena');
    if (fraccion > 1) throw new RangeError('freno.fraccion_quincena: se esperaba decimal (0.30), llegó ' + fraccion);
    return {
      activo: o.activo === true,
      fraccion_quincena: fraccion,
      ingreso_quincenal: o.ingreso_quincenal == null
        ? 0 : numeroNoNegativo(o.ingreso_quincenal, 'freno.ingreso_quincenal')
    };
  }

  /**
   * El capital más grande cuya cuota quincenal (capital + 20%) entra en la
   * fracción del ingreso. Sin ingreso declarado no hay freno posible: devuelve
   * null, que quiere decir "no sé", no "cero".
   */
  function cupoPorIngreso(ingresoQuincenal, opciones) {
    var c = configFreno(opciones);
    var ingreso = ingresoQuincenal == null
      ? c.ingreso_quincenal : numeroNoNegativo(ingresoQuincenal, 'ingresoQuincenal');
    if (!ingreso) return null;
    return Math.floor(ingreso * c.fraccion_quincena / (1 + TASA_CREDITO));
  }

  /**
   * Aplica el freno a un cupo ya calculado. Apagado —o sin ingreso declarado—
   * devuelve el cupo intacto y `aplicado:false`. Nunca sube un cupo: solo topa.
   *
   * @param {number} cupo
   * @param {object} [opciones] {activo, fraccion_quincena, ingreso_quincenal}
   */
  function frenarPorIngreso(cupo, opciones) {
    var c = configFreno(opciones);
    var base = numeroNoNegativo(cupo, 'cupo');
    var tope = c.activo ? cupoPorIngreso(c.ingreso_quincenal, c) : null;
    var final = (tope == null) ? base : Math.min(base, tope);
    return {
      cupo: final,
      cupo_sin_freno: base,
      aplicado: tope != null && final < base,
      activo: c.activo,
      tope_por_ingreso: tope,
      fraccion_quincena: c.fraccion_quincena,
      ingreso_quincenal: c.ingreso_quincenal,
      // calcularCosto revienta con capital cero, y acá el cero es un dato
      // posible (ingreso declarado ínfimo): la cuota se arma a mano.
      cuota_maxima: tope == null ? null : tope + Math.round(tope * TASA_CREDITO)
    };
  }

  /**
   * Las reglas del acuerdo, en datos, para que la pantalla que se las muestra
   * al socio salga de las MISMAS constantes que hacen las cuentas. Si algún
   * día se cambia un número, la explicación cambia sola: no puede quedar
   * prometiendo una cosa mientras el motor hace otra.
   */
  function reglasResumen() {
    var ej = ejemploPrecioPlata();
    return {
      costo: {
        tasa: TASA_CREDITO,
        tasa_plata: TASA_PLATA,
        /* 29-ago-2026: «siempre» pasa a «nunca más». Desde hoy un crédito se
           puede pactar por DEBAJO del estándar (préstamos de muy pocos días);
           lo que sigue siendo inamovible es el techo. Decir «siempre» con un
           socio pagando el 10% pactado sería mentirle al resto. */
        /* 8-sep-2026: EL SOCIO NO VE PORCENTAJES, SOLO PESOS (pedido de Joan), y
           el costo se pacta crédito por crédito (de 1% a 50%; el 20% es el
           estándar). Lo que se le promete es lo que sí es cierto siempre: el
           valor en pesos se le dice ANTES de pedir y no cambia después. */
        texto: 'El costo de cada crédito te lo decimos en pesos antes de pedir, y no cambia ' +
               'después: es todo lo que pagas, sin cuotas de manejo ni sorpresas. ' +
               /* 1-dic-2026 — el precio de Plata, en pesos y con su condición,
                  de las mismas constantes que lo cobran. */
               'Desde el nivel Plata, si estás al día, tus créditos cuestan menos: por cada ' +
               pesos(ej.capital) + ', ' + pesos(ej.costo_plata) + ' en vez de ' +
               pesos(ej.costo_estandar) + '.'
      },
      garantia: {
        factor_puntual: FACTOR_GARANTIA,
        factor_mora: FACTOR_GARANTIA_MORA,
        /* Los centavos salen de la constante y no escritos a mano: cuando el
           factor bajó de 90 a 75 esta frase seguía diciendo 90 y la app le
           prometía al socio un número que el motor ya no daba.
           26-sep-2026 — y le pasó OTRA VEZ con el 80/20: seguía diciendo
           «pagando tarde suma la mitad» cuando desde el 23-sep suma lo mismo.
           Por eso la segunda frase también sale de las constantes: si un día se
           separan de nuevo, dice lo que haya. Lo que ya no suma en ningún caso
           es el recargo por atraso (FECHA_MORA_SIN_GARANTIA). */
        texto: 'De cada peso de costo que pagas, ' + Math.round(FACTOR_GARANTIA * 100) +
               ' centavos se te vuelven garantía, y la garantía es tu cupo. ' +
               (FACTOR_GARANTIA_MORA === FACTOR_GARANTIA
                 ? 'Suma lo mismo si pagas en la fecha o después. '
                 : 'Pagando en la fecha suma completo; pagando tarde suma ' +
                   Math.round(FACTOR_GARANTIA_MORA * 100) + ' centavos por peso, pero suma. ') +
               /* La fecha va escrita: es la de FECHA_MORA_SIN_GARANTIA, y
                  pruebas/la-mora-vieja-se-queda.test.js exige que las dos coincidan. */
               'En los créditos que pidas desde el 27 de septiembre de 2026, el recargo por ' +
               'atraso no suma: ese no se vuelve garantía.'
      },
      /* 5-ago-2026 — EL CUPO, dicho de una vez, porque es lo que más se
         preguntó y lo que estaba repartido en dos pantallas: tu cupo es tu
         garantía, uno a uno. Ni factores ni niveles de por medio. */
      cupo: {
        uno_a_uno: true,
        // Redondeado a cuatro decimales porque el producto en punto flotante
        // (0,20 × 0,75 daba 0.15000000000000002) terminaba impreso en una pantalla.
        crecimiento_por_credito: Math.round(TASA_CREDITO * FACTOR_GARANTIA * 10000) / 10000,
        /* 26-sep-2026: decía «tres cuartas partes» (el 75%) y «que pagas en
           fecha». Los centavos salen de la constante, y desde el 23-sep sube
           igual pague cuando pague. */
        texto: 'Tu cupo es tu garantía: puedes pedir exactamente lo que tienes. Y cada ' +
               'crédito que pagas te lo sube: ' + Math.round(FACTOR_GARANTIA * 100) +
               ' centavos de cada peso de costo se te vuelven garantía tuya.'
      },
      cupon: {
        maximo: CUPON_KYC_MAXIMO,
        datos: DATOS_KYC.length,
        texto: 'Por cada dato tuyo que tengamos cargado te prestamos garantía. Con los ' +
               DATOS_KYC.length + ' completos son ' + CUPON_KYC_MAXIMO.toLocaleString('es-CO') +
               ' de cupo, sin haber pagado todavía nada.'
      },
      /* El producto 2 (2-ago-2026). Va acá porque esta función es la que
         alimenta las pantallas del socio: lo que se le promete sale de las
         mismas constantes que hacen la cuenta. El reparto 75/10/15 NO entra
         nunca acá: eso es contabilidad de Joan, no una regla del acuerdo. */
      respaldado: {
        tasa_mensual: TASA_RESPALDADO_MENSUAL,
        plazo_max: PLAZO_RESPALDADO_MAX,
        factor_garantia: FACTOR_GARANTIA_RESPALDADO,
        texto: 'Con la garantía que YA te ganaste pagando puedes pedir un préstamo más ' +
               'barato: cuotas mensuales fijas, y el costo en pesos antes de pedir, hasta ' +
               PLAZO_RESPALDADO_MAX + ' meses, hasta el monto de tu garantía ganada. ' +
               'Cuesta menos, pero te hace crecer el cupo mucho más despacio.'
      },
      /* 6-ago-2026 — acá decía "cada persona que traigas te suma 5.000" y punto,
         y el tope de la mañana lo volvió mentira con la ficha completa. Desde la
         tarde los referidos ya no comparten techo con el cupón —son su propia
         parte de la garantía— y lo único que hay que decirle al socio es lo que
         de verdad lo topa: su propia garantía ganada. Con las mismas constantes
         que hacen la cuenta, para que la app no prometa un cupo que no aparece. */
      referidos: {
        por_cada_uno: GARANTIA_POR_REFERIDO,
        tope: TOPE_REFERIDOS,
        texto: 'Cada persona que traigas te suma ' + GARANTIA_POR_REFERIDO.toLocaleString('es-CO') +
               ' de cupo, desde que esa persona pague su crédito' +
               (TOPE_REFERIDOS.hasta_la_ganada
                 ? ', y hasta la garantía que ya te ganaste pagando: el premio de traer gente ' +
                   'lo cobra quien también paga lo suyo.'
                 : '.') +
               /* 27-nov-2026 — con el código, lo mismo que el pago en plata (puente.js,
                  referidosDe): sin esta frase la regla prometía cupo por un pago tarde. */
               ' Si entró con tu código, te suma desde que pague completo y a tiempo su primer ' +
               'crédito y autorice que lo sepas.' +
               ' Esa parte te sube el cupo quincenal; el préstamo con garantía se apoya solo ' +
               'en lo que pagaste tú.'
      },
      /* 2-sep-2026 — el nivel es el TRAMO de la garantía. Va la frase acá
         para que ninguna pantalla tenga que inventarla. */
      niveles: TRAMOS_NIVEL.map(function (t, i) {
        return { nivel: t.nivel, nombre: nombreNivel(t.nivel), desde: t.desde,
                 hasta: i + 1 < TRAMOS_NIVEL.length ? TRAMOS_NIVEL[i + 1].desde : null,
                 mueve_el_cupo: false,
                 prorrogas: Math.min(PRORROGAS_POR_NIVEL[t.nivel], TOPE_DURO_PRORROGAS),
                 tasa: tasaDelNivel(t.nivel, true) };
      }),
      niveles_texto: 'Tu nivel cuenta el tamaño de tu garantía: cada vez que la doblas, ' +
                     'subes de nombre. Todos los niveles pueden aplazar hasta ' +
                     TOPE_DURO_PRORROGAS + ' veces por crédito, y el cupo no depende del ' +
                     'nivel: es tu garantía, uno a uno. ' +
                     /* 1-dic-2026 — lo que sí abre el nivel. La fecha del tope va
                        escrita: antes de ella nadie tiene tope, y una regla sin
                        fecha se leería como vigente desde ya. */
                     'Desde Plata, tus créditos cuestan menos. Y desde el ' +
                     fechaEnLetras(FECHA_TOPE_CREDITOS) + ', hasta Aluminio se tiene un ' +
                     'crédito a la vez y desde Bronce, dos. Las dos cosas piden estar al día.',
      tope: {
        cupo: CUPO_MAXIMO,
        texto: 'Lo máximo que se presta son ' + CUPO_MAXIMO.toLocaleString('es-CO') + '.'
      },
      mora: {
        diaria: TASA_MORA_DIARIA,
        dias_castigo: DIAS_CASTIGO,
        texto: 'Si te atrasas se cobra un recargo diario sobre el capital, que ves en pesos en ' +
               'la app. Pero atrasarte NO te baja de nivel, NO te borra la ' +
               'garantía y NO te cierra la puerta: pagado lo atrasado, puedes volver a pedir. Lo único que pasa a los ' +
               DIAS_CASTIGO + ' días es si no abonaste ni un peso, y ni ahí se pierde la garantía: ' +
               'se congela hasta que vuelvas.'
      },
      /* 4-ago-2026 — acá decía "se puede aplazar pagando el costo", y ya no es
         verdad: desde que la prórroga dejó de borrar el recargo, lo que se paga
         es el costo de la quincena MÁS el 1% diario que se haya causado hasta
         ese día. Que la app diga lo que de verdad va a pasar, con los mismos
         números que hacen la cuenta. */
      prorroga: {
        texto: 'Si llegado el día no puedes pagar todo, se puede aplazar: pagas el costo de la ' +
               'quincena y, si ya venías atrasado, el recargo diario que se haya causado hasta ' +
               'ese día. Con eso tu pago pasa al siguiente corte, que siempre queda adelante en ' +
               'el calendario. También se puede pasar a un plan de pagos en ' +
               CUOTAS_PLAN_DE_PAGOS + ' cortes con un costo reducido, que ves en pesos antes.'
      }
    };
  }

  /* ------------------------------------------- §3 garantía por tus datos */

  function hayDato(v) {
    if (v == null || v === false) return false;
    if (typeof v === 'string') return v.trim() !== '';
    if (typeof v === 'object') return Object.keys(v).length > 0;
    return true;
  }

  /**
   * §3 (nueva versión) — Cupón que la plataforma le presta al socio según la
   * información que ya entregó. Completando los 15 datos llega a 200.000.
   *
   * @param {object} datos  claves de DATOS_KYC con lo que el socio haya dado
   * @returns {{total:number, maximo:number, porcentaje:number,
   *            completos:Array, faltantes:Array, siguiente:object|null}}
   */
  function garantiaPorDatos(datos) {
    datos = datos || {};
    if (typeof datos !== 'object') throw new TypeError('datos: se esperaba un objeto');
    var total = 0, completos = [], faltantes = [];
    DATOS_KYC.forEach(function (d) {
      var item = { id: d.id, etiqueta: d.etiqueta, ayuda: d.ayuda, tipo: d.tipo, valor: d.valor };
      if (hayDato(datos[d.id])) { total += d.valor; completos.push(item); }
      else faltantes.push(item);
    });
    // El que más garantía suelta va primero: es el que conviene pedirle.
    var orden = faltantes.slice().sort(function (a, b) { return b.valor - a.valor; });
    return {
      total: total,
      maximo: CUPON_KYC_MAXIMO,
      porcentaje: Math.round(total / CUPON_KYC_MAXIMO * 100),
      completos: completos,
      faltantes: faltantes,
      siguiente: orden.length ? orden[0] : null
    };
  }

  /**
   * 26-nov-2026 — EL CUPÓN CON EL CÓDIGO: lo de sus datos MÁS lo que pone su
   * código, sin pasar del techo (CUPON_KYC_MAXIMO). `codigo` es lo que el código
   * pone de verdad: 50.000 mientras quepan, menos cerca del techo (con 80.000 de
   * datos, 20.000) y nada en él. Es la única cuenta: partesDeGarantia,
   * loQueSubenLosDatos, el CRM y la app salen de aquí, y ninguna pantalla dice
   * «por tu código» de un código que no puso nada.
   *
   * @param {number} deDatos lo que dan sus datos (garantiaPorDatos(...).total)
   * @param {number} [cupoPorCodigo] lo activado en su ficha; 0 o nada, sin código
   * @returns {{total: number, datos: number, codigo: number}}
   */
  function cuponConCodigo(deDatos, cupoPorCodigo) {
    var datos = numeroNoNegativo(deDatos == null ? 0 : deDatos, 'deDatos');
    var c = numeroNoNegativo(cupoPorCodigo == null ? 0 : cupoPorCodigo, 'cupo_por_codigo');
    var pone = Math.max(0, Math.min(c, CUPON_KYC_MAXIMO - datos));
    return { total: datos + pone, datos: datos, codigo: pone };
  }

  /**
   * 25-nov-2026 — LO QUE DE VERDAD SUBE EL CUPO CUANDO ENTREGA UN DATO. Sin
   * código, el valor del dato, como siempre. Con código (26-nov: se suma), lo
   * mismo hasta el techo: alguien con 40.000 de datos y el código está en
   * 90.000, y la selfie (18.000) le sube 10.000; con 50.000 de datos o más ya
   * está en 100.000 y ningún dato le sube nada. Ninguna pantalla puede decir
   * «+18.000» ahí.
   *
   * @param {object} datos  lo que ya entregó (claves de DATOS_KYC)
   * @param {object} nuevos lo que entregaría
   * @param {number} [cupoPorCodigo]
   */
  function loQueSubenLosDatos(datos, nuevos, cupoPorCodigo) {
    var antes = garantiaPorDatos(datos).total, junto = {};
    Object.keys(datos || {}).forEach(function (k) { junto[k] = datos[k]; });
    Object.keys(nuevos || {}).forEach(function (k) { if (hayDato(nuevos[k])) junto[k] = nuevos[k]; });
    return cuponConCodigo(garantiaPorDatos(junto).total, cupoPorCodigo).total - cuponConCodigo(antes, cupoPorCodigo).total;
  }

  /** Lo que le toca a quien invitó, por el capital del PRIMER crédito de la
   *  persona que trajo. 0 si no hay crédito. Desde el 27-nov es lo que Joan le
   *  PAGA a su Nequi, no un descuento: la tabla es la misma. */
  function cuponPorInvitado(capital) {
    var c = numeroNoNegativo(capital == null ? 0 : capital, 'capital');
    if (!(c > 0)) return 0;
    return CUPON_POR_INVITADO.reduce(function (v, t) { return c >= t.desde ? t.valor : v; }, 0);
  }

  /* 27-nov-2026 — EL DÍA EN QUE JOAN LE PAGA A QUIEN INVITÓ. Joan (26-nov): una
     vez al mes, a su Nequi, el primer lunes hábil del mes siguiente a que la
     persona pagó. «Hábil» es que no sea festivo, y no es de adorno: el primer
     lunes de noviembre lo es SIEMPRE (Todos los Santos se corre a ese lunes), y
     algunos años también el de mayo, junio, julio o agosto. Ese mes se paga el
     lunes siguiente.
     Recibe el día en que la persona terminó de pagar ("YYYY-MM-DD" o Date) y
     devuelve "YYYY-MM-DD". */
  function diaDePagoInvitar(fecha) {
    var f = aFechaLocal(fecha, 'fecha');
    var d = new Date(f.getFullYear(), f.getMonth() + 1, 1);
    while (d.getDay() !== 1 || esFestivo(d)) d = sumarDias(d, 1);
    return iso(d);
  }

  /**
   * Garantía por referidos: 5.000 por cada uno, pero SOLO cuando ese referido
   * ya pagó un crédito. Traer gente que no paga no suma.
   *
   * LA CONDICIÓN ES "PAGÓ", NO "PAGÓ PUNTUAL", y conviene decirlo con el nombre
   * bien puesto (6-ago-2026): el puente marca al referido con `p.pagado`, sin
   * mirar la fecha, y así es la promesa que le hace la app ("desde que esa persona
   * pague su crédito"). La clave vieja `pago_puntual` se sigue aceptando porque
   * había datos escritos con ella, pero prometía una puntualidad que nunca se
   * midió. Y está bien que sea "pagó": el que pagó tarde dejó MÁS plata (costo +
   * 1% diario), así que exigirle puntualidad al referido premiaría menos donde
   * entró más.
   *
   * 27-nov-2026 — SALVO QUIEN ENTRÓ CON EL CÓDIGO de quien lo invitó: a ese el
   * puente (referidosDe) lo marca con `pago` solo si pagó completo y a tiempo su
   * primer crédito y autorizó que se sepa. No es por la plata: su casilla dice
   * «a tiempo», y una garantía que sube con un pago tarde le contaría a quien
   * invita lo que la casilla no autoriza. Esta cuenta no cambia: cuenta `pago`.
   *
   * @param {Array} referidos  [{nombre, pago|pago_puntual}]  o un número de
   *        referidos que ya pagaron.
   */
  function garantiaPorReferidos(referidos) {
    if (esNumero(referidos)) {
      return enteroNoNegativo(referidos, 'referidos') * GARANTIA_POR_REFERIDO;
    }
    if (!Array.isArray(referidos)) {
      if (referidos == null) return 0;
      throw new TypeError('referidos: se esperaba una lista o un número, llegó ' + describir(referidos));
    }
    var cuentan = referidos.filter(function (r) {
      return !!(r && (r.pago === true || r.pago_puntual === true));
    });
    return cuentan.length * GARANTIA_POR_REFERIDO;
  }

  /**
   * EL TOPE de la garantía por referidos, en pesos. Lo que los referidos VALEN
   * lo dice garantiaPorReferidos; lo que se le puede ACREDITAR lo dice esto.
   *
   * Un solo tope desde el 6-ago-2026 (tarde): la garantía que el socio ya se ganó
   * pagando. No hay techo compartido con el cupón porque los referidos ya no son
   * garantía prestada — ver TOPE_REFERIDOS.
   *
   * @param {number} ganada  la garantía que el socio se ganó pagando
   * @param {object} [config] {hasta_la_ganada}; por defecto TOPE_REFERIDOS.
   * @returns {number} Infinity si Joan apagó el tope.
   */
  function topeGarantiaPorReferidos(ganada, config) {
    if (config != null && typeof config !== 'object') {
      throw new TypeError('tope_referidos: se esperaba un objeto, llegó ' + describir(config));
    }
    var c = config || {};
    var haciaLaGanada = c.hasta_la_ganada === undefined
      ? TOPE_REFERIDOS.hasta_la_ganada : c.hasta_la_ganada;
    if (haciaLaGanada === false) return Infinity;
    return Math.max(0, numeroNoNegativo(ganada, 'ganada'));
  }

  /**
   * LAS PARTES DE LA GARANTÍA, en un solo lugar. `garantiaTotal` y
   * `desglosarGarantia` salen las dos de acá y por eso no pueden divergir: son
   * la misma cuenta mirada con más o menos detalle, no dos cuentas.
   *
   * (6-ago-2026: antes cada una hacía su propia suma y una prueba tenía que
   * vigilar que los totales coincidieran. El tope de los referidos habría sido
   * la tercera cosa que hay que acordarse de escribir en los dos lados.)
   */
  function partesDeGarantia(entrada) {
    if (entrada == null) entrada = {};
    if (typeof entrada !== 'object') throw new TypeError('entrada: se esperaba un objeto');

    /* 25-nov-2026 — sus datos y su código, si lo tiene (26-nov: se suman sin
       pasar del techo; ver cuponConCodigo). Sin código, la cuenta de siempre,
       peso a peso. */
    var cupon = cuponConCodigo(garantiaPorDatos(entrada.datos).total, entrada.cupo_por_codigo).total;
    var valenLosReferidos = garantiaPorReferidos(entrada.referidos);
    var acumulada = numeroNoNegativo(entrada.acumulada == null ? 0 : entrada.acumulada, 'acumulada');
    // Ajuste a mano de Joan al migrar (§13): puede sumar o restar, pero la
    // garantía total nunca queda negativa.
    var ajuste = entrada.ajuste == null ? 0 : numeroFinito(entrada.ajuste, 'ajuste');

    /* El ajuste negativo se come PRIMERO la ganada y recién después la prestada,
       así las tres partes siempre suman el mismo total. */
    var bruto = acumulada + ajuste;
    var ganada = Math.max(0, bruto);
    /* Y acá se topa: lo que los referidos valen no siempre es lo que se puede
       acreditar (ver TOPE_REFERIDOS). */
    var referidos = Math.min(valenLosReferidos,
                             topeGarantiaPorReferidos(ganada, entrada.tope_referidos));
    /* LA PRESTADA ES EL CUPÓN POR LOS DATOS Y NADA MÁS (6-ago-2026, tarde). Los
       referidos salieron de acá: la prestada es lo que Joan tiene expuesto
       —contabilidadCupon la amortiza peso a peso— y los referidos no pueden
       subirla, porque entonces traer gente le agranda el riesgo. Van aparte. */
    var prestada = Math.max(0, cupon + Math.min(0, bruto));

    return {
      cupon: cupon,
      referidos: referidos,
      // Cuánto habrían valido sin tope, para que el Panel pueda explicar la resta
      // en vez de que el socio vea un número que no cuadra con "5.000 por cada uno".
      referidos_sin_tope: valenLosReferidos,
      acumulada: acumulada,
      ajuste: ajuste,
      ganada: ganada,
      prestada: prestada,
      total: ganada + prestada + referidos
    };
  }

  /**
   * Garantía total del socio, con sus tres fuentes a la vista. Es lo que la
   * app le muestra desglosado para que entienda de dónde le sale cada peso.
   */
  function garantiaTotal(entrada) {
    var g = partesDeGarantia(entrada);
    return {
      cupon: g.cupon,
      referidos: g.referidos,
      acumulada: g.acumulada,
      ajuste: g.ajuste,
      total: g.total
    };
  }

  /* ------------------------------------------------------- §4 garantía */

  /**
   * Garantía que deja un costo pagado.
   *
   * Todo COSTO que el socio paga suma —crédito, prórroga, cuotas del plan de
   * pagos—, esté al día o atrasado. El §4 original (donde la mora congelaba la
   * acumulación) sigue derogado: nadie deja de sumar.
   *
   * El recargo de mora NO pasa por aquí: tiene su propia regla
   * (garantiaDeMoraPagada) — nada desde el 27-sep-2026, y lo que ya dejaba si
   * se pagó antes.
   *
   * Historia del factor: 29-jul-2026, en fecha completo y tarde la mitad;
   * 5-ago, 0,75 y 0,375; 23-sep (decisión de Joan), 0,80 en los dos.
   *
   * @param {number} costoPagado
   * @param {boolean} [pagoFueATiempo]  si se omite, se asume puntual.
   * @returns {number} incremento de garantia_acumulada (entero, COP).
   */
  function acumularGarantia(costoPagado, pagoFueATiempo) {
    var costo = numeroNoNegativo(costoPagado, 'costoPagado');
    if (pagoFueATiempo !== undefined && typeof pagoFueATiempo !== 'boolean') {
      throw new TypeError('pagoFueATiempo: se esperaba true o false, llegó ' + describir(pagoFueATiempo));
    }
    var factor = pagoFueATiempo === false ? FACTOR_GARANTIA_MORA : FACTOR_GARANTIA;
    return Math.round(costo * factor);
  }

  /**
   * Garantía que deja un recargo de mora pagado, según el día en que se PIDIÓ
   * el crédito (ver FECHA_MORA_SIN_GARANTIA arriba).
   *
   * Crédito pedido desde FECHA_MORA_SIN_GARANTIA: cero, la mora es de la
   * empresa. Pedido antes: 0,375 (0,10 en el de garantía), en toda su mora.
   *
   * Sin una fecha legible se lee como crédito de ANTES: todo crédito que crean
   * el Panel, el espejo o una solicitud graba su fechaDesembolso, así que solo
   * llega sin ella un registro viejo. La contracara: quien liquide un crédito
   * nuevo TIENE que pasar su fecha, o le promete garantía por la mora
   * (creditoMotor, socio.html y el reparto la pasan; hay pruebas que lo vigilan).
   *
   * @param {number} moraPagada
   * @param {string|Date} [fechaDelCredito]  el día en que se pidió, 'AAAA-MM-DD'.
   * @param {string} [producto]  'quincenal' (por defecto) o 'respaldado'.
   * @returns {number} entero, COP.
   */
  function garantiaDeMoraPagada(moraPagada, fechaDelCredito, producto) {
    var mora = numeroNoNegativo(moraPagada, 'moraPagada');
    var f = fechaDelCredito instanceof Date ? iso(fechaDelCredito)
      : (fechaDelCredito == null ? '' : String(fechaDelCredito).slice(0, 10));
    if (/^\d{4}-\d{2}-\d{2}$/.test(f) && f >= FECHA_MORA_SIN_GARANTIA) return 0;
    var factor = producto === 'respaldado' ? FACTOR_GARANTIA_RESPALDADO_MORA : FACTOR_GARANTIA_MORA_VIEJA;
    return Math.round(mora * factor);
  }

  /**
   * LA ESCALERA, EN UN SOLO REDONDEO — 5-ago-2026.
   *
   * Cuánto cupo le deja un crédito quincenal del tamaño `capital` pagado en
   * fecha: el 15% del capital (0,20 de costo × 0,75 de garantía).
   *
   * ¿Por qué no `acumularGarantia(calcularCosto(capital))`? Porque encadena dos
   * redondeos y se desvía. Medido en la escalera que Joan fijó: el crédito 4 pide
   * 152.088, el costo redondea 30.417,60 a 30.418 y el 75% de eso redondea otra
   * vez, 22.813,50 a 22.814. Un peso de más, y la escalera prometida
   * (174.901) daba 174.902 desde ahí para siempre. Un solo redondeo sobre el
   * capital da 22.813 y la escalera cierra peso a peso.
   *
   * La regla se dice como un porcentaje del capital —"cada crédito puntual te
   * sube el cupo un 15%"—, así que se calcula como un porcentaje del capital.
   * `acumularGarantia` sigue siendo la regla de la plata YA COBRADA (un costo
   * concreto, una prórroga, un recargo), donde el peso redondeado es el que el
   * socio de verdad pagó.
   *
   * @param {number} capital
   * @param {boolean} [pagoFueATiempo] si se omite, se asume puntual.
   * @param {number} [tasa] la del crédito (decimal); si se omite, el estándar.
   */
  function garantiaQueDejaUnCredito(capital, pagoFueATiempo, tasa) {
    var c = numeroPositivo(capital, 'capital');
    if (pagoFueATiempo !== undefined && typeof pagoFueATiempo !== 'boolean') {
      throw new TypeError('pagoFueATiempo: se esperaba true o false, llegó ' + describir(pagoFueATiempo));
    }
    /* 1-dic-2026 — con el precio del crédito. Multiplicar siempre por el
       estándar le prometía a un crédito de Plata la garantía de uno al 20 %. */
    var t = tasa == null ? TASA_CREDITO : numeroPositivo(tasa, 'tasa');
    var factor = pagoFueATiempo === false ? FACTOR_GARANTIA_MORA : FACTOR_GARANTIA;
    return Math.round(c * t * factor);
  }

  /**
   * §4-bis — EL FACTOR COMPLETO ES DEL QUE NO SE ATRASÓ, Y UNA PRÓRROGA NO SE
   * LO REPONE (5-ago-2026).
   *
   * OJO CON LOS PORCENTAJES DE ESTE BLOQUE: son los de la mañana en que se
   * midió, cuando el factor era 90% en fecha y 45% tarde. Ese mismo día, más
   * tarde, pasaron a 75% y 37,5%. La regla no cambió ni un ápice —el factor
   * COMPLETO contra LA MITAD— y las cifras medidas se dejan como quedaron para
   * no borrar la evidencia de por qué existe esta función.
   *
   * MEDIDO con el código de ayer: socio con 10 quincenas limpias y el crédito
   * 11 de 200.000 vencido desde el 31-mar. Saldar la deuda cuesta 494.000 y
   * acredita el 45% de los 294.000 de costos: 132.300. Prorrogar cuesta 294.000
   * y acredita exactamente lo mismo… pero la prórroga PONE EL RELOJ DE MORA EN
   * CERO, así que la quincena SIGUIENTE se cobra "en fecha" y se acredita al
   * 90%. Encadenando dos prórrogas: 334.000 de plata contra 494.000, garantía
   * 528.300 contra 492.300, 90.000 más de cupo y el capital todavía en la mano.
   * Por peso pagado, no pagar rendía el 50,4% contra el 45% del que salda.
   *
   * LA REGLA JUSTA, y es una sola: el factor completo premia al crédito que
   * NUNCA se atrasó. Desde que un crédito cae en mora, todo lo que se pague
   * sobre él —prórrogas, cuotas del plan de pagos, el saldo final— acredita al
   * 45%, aunque el corte se haya movido y el pago llegue "en fecha" del corte
   * nuevo. La prórroga compra TIEMPO, que es lo que el socio necesita y lo que
   * está pagando; no compra la puntualidad que ya no tuvo.
   *
   * Y NO BORRA NADA. El factor de cada pago se congela el día en que se paga y
   * mira solo lo que YA había pasado: los 132.300 de la prórroga que curó la
   * mora son 132.300 para siempre. Lo que deja de existir es el factor completo
   * del ciclo que vino DESPUÉS de la mora. La promesa sigue entera por los dos lados: no
   * se le quita lo ganado, y atrasarse no puede rendir más que pagar.
   *
   * El dato histórico no lo adivina el motor: quien liquida lo trae en
   * `credito.estuvo_en_mora` (el puente lo saca de la línea de tiempo del
   * crédito, que es la única que sabe qué corte regía cada día). Sin el dato se
   * asume que no hubo mora, que es el crédito recién desembolsado.
   *
   * @param {object} pago {pagado_en_fecha, credito_estuvo_en_mora}
   * @returns {boolean} true → acredita al FACTOR_GARANTIA completo
   */
  function cuentaComoPuntualParaGarantia(pago) {
    if (!pago || typeof pago !== 'object') {
      throw new TypeError('pago: se esperaba el objeto del pago');
    }
    if (pago.pagado_en_fecha !== true) return false;
    return pago.credito_estuvo_en_mora !== true;
  }

  /** Atajo interno: ¿este crédito ya venía de una mora? (§4-bis) */
  function veniaDeMora(credito) {
    return !!credito && credito.estuvo_en_mora === true;
  }

  /* ------------------------------------------------------------ §9 mora */

  /** Días corridos de mora. Negativo = todavía falta para el corte. */
  function diasDeMora(fechaCorte, fechaPago) {
    return diasEntre(
      aFechaLocal(fechaCorte, 'fechaCorte'),
      aFechaLocal(fechaPago, 'fechaPago')
    );
  }

  /** §9 — Tramo de gestión según los días corridos desde el corte. */
  function tramoDeMora(dias) {
    if (!esNumero(dias)) throw new TypeError('dias: se esperaba un número, llegó ' + describir(dias));
    for (var i = TRAMOS_MORA.length - 1; i >= 0; i--) {
      if (dias >= TRAMOS_MORA[i].desde) return TRAMOS_MORA[i];
    }
    return TRAMOS_MORA[0];
  }

  /**
   * Recargo por mora: 1% diario simple sobre la base (por defecto el capital).
   * Días negativos o cero → 0. No compone y no tiene tope propio: el tope, si
   * se quiere, entra por `topeDias` (D9).
   */
  function recargoPorMora(base, dias, opciones) {
    opciones = opciones || {};
    var b = numeroNoNegativo(base, 'base');
    if (!esNumero(dias)) throw new TypeError('dias: se esperaba un número, llegó ' + describir(dias));
    var d = dias;
    if (d <= 0) return 0;
    if (opciones.topeDias != null) d = Math.min(d, numeroNoNegativo(opciones.topeDias, 'topeDias'));
    var tasa = opciones.tasaDiaria != null ? numeroNoNegativo(opciones.tasaDiaria, 'tasaDiaria') : TASA_MORA_DIARIA;
    return Math.round(b * tasa * d);
  }

  /**
   * §9-bis — EL RECARGO YA CAUSADO NO SE RECALCULA (4-ago-2026).
   *
   * El 1% diario se apoya en el capital vigente. Si dentro del ciclo entra un
   * ABONO A CAPITAL, ese capital baja, y recalcular el recargo entero sobre lo
   * que QUEDÓ borra hacia atrás los días que ya corrieron sobre el capital que
   * HABÍA: con 200.000 a 20 días, abonar 199.999 dejaba el recargo en cero
   * (1% × 1 peso × 20 días = 0,2 → 0).
   *
   * Lo causado ya está causado: hasta `diasCausados` vale `recargoCausado`, y
   * de ahí en adelante corre el 1% diario sobre la base que quedó. Es justo en
   * las dos direcciones: no se borra lo corrido, y tampoco se le cobra mora al
   * socio sobre plata que ya devolvió.
   *
   * @param {number} recargoCausado  recargo ya corrido, congelado
   * @param {number} diasCausados    días de mora que ese recargo ya cubre
   * @param {number} base            capital que quedó vigente
   * @param {number} dias            días de mora totales a la fecha de pago
   */
  function recargoPorMoraDesde(recargoCausado, diasCausados, base, dias, opciones) {
    var causado = numeroNoNegativo(recargoCausado, 'recargoCausado');
    var dc = numeroNoNegativo(diasCausados, 'diasCausados');
    if (!esNumero(dias)) throw new TypeError('dias: se esperaba un número, llegó ' + describir(dias));
    return Math.round(causado) + recargoPorMora(base, Math.max(0, dias - dc), opciones);
  }

  /**
   * Liquida un crédito en la fecha en que el socio paga: días de mora, recargo
   * del 1% diario, total a pagar y garantía generada por todo eso.
   *
   * @param {object} credito   {capital, tasa_aplicada, costo, fecha_corte}
   * @param {Date|string} fechaPago
   * @param {object} [opciones] {baseMora, topeDias, tasaDiaria, recargoCausado,
   *   diasCausados}. `recargoCausado`/`diasCausados` son para el crédito que
   *   recibió abonos a capital dentro del ciclo (ver recargoPorMoraDesde).
   */
  function liquidarCredito(credito, fechaPago, opciones) {
    opciones = opciones || {};
    if (!credito || typeof credito !== 'object') {
      throw new TypeError('credito: se esperaba el objeto del crédito');
    }
    var capital = numeroPositivo(credito.capital, 'credito.capital');
    var costo = credito.costo != null
      ? numeroNoNegativo(credito.costo, 'credito.costo')
      : Math.round(capital * numeroPositivo(credito.tasa_aplicada, 'credito.tasa_aplicada'));

    var corte = aFechaLocal(credito.fecha_corte, 'credito.fecha_corte');
    var pago = aFechaLocal(fechaPago, 'fechaPago');
    var dias = diasEntre(corte, pago);
    var diasMora = Math.max(0, dias);

    var base = opciones.baseMora != null
      ? numeroNoNegativo(opciones.baseMora, 'opciones.baseMora')
      : capital; // D9
    var recargo = opciones.recargoCausado != null
      ? recargoPorMoraDesde(opciones.recargoCausado,
          opciones.diasCausados == null ? 0 : opciones.diasCausados, base, diasMora, opciones)
      : recargoPorMora(base, diasMora, opciones);
    var costoTotal = costo + recargo;
    var aTiempo = diasMora === 0;
    /* §4-bis — el factor completo es del crédito que NUNCA se atrasó. Si este ya
       estuvo en mora (el corte se movió con una prórroga o con un plan), pagar
       "en fecha" del corte nuevo acredita a la mitad: la prórroga compró tiempo,
       no puntualidad. */
    var acredita = cuentaComoPuntualParaGarantia({
      pagado_en_fecha: aTiempo, credito_estuvo_en_mora: veniaDeMora(credito) });

    return {
      fecha_corte: iso(corte),
      fecha_pago: iso(pago),
      dias_mora: diasMora,
      pago_a_tiempo: aTiempo,
      // Llegar en fecha y acreditar el factor completo dejaron de ser lo mismo
      // (§4-bis).
      acredita_en_fecha: acredita,
      tramo: tramoDeMora(dias).tramo,
      capital: capital,
      costo: costo,
      recargo_mora: recargo,
      tasa_mora_diaria: opciones.tasaDiaria != null ? opciones.tasaDiaria : TASA_MORA_DIARIA,
      base_mora: base,
      costo_total_pagado: costoTotal,
      total_a_pagar: capital + costoTotal,
      /* ==================================================================
       * LA GARANTIA SALE DEL COSTO PACTADO, NO DE LA MORA — 23-sep-2026
       *
       * Aca decia `costoTotal`, que es costo + recargo. Con el reparto viejo
       * daba igual de puro milagro: pagar tarde acreditaba al 37,5% y ese
       * factor a la mitad compensaba la mora de mas.
       *
       * Al pasar a 80% siempre, el milagro se acabo y salio esto —lo cazo la
       * prueba llamada «EL BUG QUE SE ARREGLO», al primer intento—:
       *
       *   credito de 300.000 al 20%, mismo credito, solo cambia cuando paga
       *     en fecha      paga 60.000   gana 48.000 de cupo
       *     20 dias tarde paga 120.000  gana 96.000 de cupo   <-- EL DOBLE
       *
       * O sea que atrasarse pagaba. En una app cuya marca es «tu historial es
       * tu garantia», eso no es un detalle contable: es ensenarle al cliente
       * que le conviene lo contrario de lo que le pides.
       *
       * Decision de Joan con el numero delante: el 80% sale del COSTO PACTADO
       * —el 20%, el 35%, lo que se haya pactado— y la mora va INTEGRA a la
       * empresa. Es coherente con lo que la mora es: una sancion, no un precio.
       * Y sigue siendo una sola regla de explicar: 80/20 de lo que cobras.
       * ================================================================== */
      /* 26-sep-2026: más lo que deja la mora si el crédito se pidió antes del
         27-sep; en los pedidos desde ese día, cero. */
      garantia_generada: acumularGarantia(costo, acredita) +
                         garantiaDeMoraPagada(recargo, credito.fecha_desembolso),
      // Lo que habría ganado pagando en fecha, para poder mostrárselo. Si el
      // crédito ya venía de una mora, el factor completo ya no está disponible ni
      // pagando hoy: el techo honesto es la mitad.
      garantia_si_puntual: acumularGarantia(costo, cuentaComoPuntualParaGarantia({
        pagado_en_fecha: true, credito_estuvo_en_mora: veniaDeMora(credito) })),
      supera_dias_castigo: diasMora >= DIAS_CASTIGO // §6: a los 90 días se castiga
    };
  }

  /* --------------------------------------------------------- §5 niveles */

  /**
   * §5 (2-sep-2026) — EL NIVEL ES EL TRAMO DE LA GARANTÍA, y nada más.
   *
   * Decisión de Joan, con sus tres letras: el nivel se deriva del monto de la
   * garantía de HOY (no de la puntualidad), a TODOS se les re-tituló al tramo
   * real, y la promesa «tu nivel nunca baja» quedó DEROGADA: si la garantía
   * baja (un ajuste manual, un pago editado), el nivel baja con ella. Por eso
   * esta función NO acepta piso — aceptar uno resucitaría la promesa por la
   * puerta de atrás, con los niveles viejos guardados en la nube ganando sin
   * que nadie lo note.
   *
   * 26-sep-2026 — decía que la puntualidad «sigue pagando EN PESOS» (0,75
   * contra 0,375). Ya no: desde el 23-sep en fecha y tarde valen lo mismo
   * (0,80), por decisión de Joan. Lo que separa hoy al puntual del tardío es
   * la plata, no la escalera: el tardío paga un recargo que no le sube nada.
   *
   * Entra `garantia.total` — lo que el socio ve como «tu garantía»—, no
   * base_cupo: base_cupo descuenta el capital en la calle y haría oscilar el
   * título con cada desembolso.
   *
   * @param {number} garantiaTotal pesos de garantía (cupón + acumulada + referidos)
   * @returns {string} uno de NIVELES
   */
  function nivelPorGarantia(garantiaTotal) {
    var g = numeroNoNegativo(garantiaTotal, 'garantiaTotal');
    var nivel = TRAMOS_NIVEL[0].nivel;
    for (var i = 0; i < TRAMOS_NIVEL.length; i++) {
      if (g >= TRAMOS_NIVEL[i].desde) nivel = TRAMOS_NIVEL[i].nivel;
    }
    return nivel;
  }

  /* ------------------------------------ lo que abre el nivel (1-dic-2026) */

  /** ¿`nivel` es `desde` o uno más alto? */
  function nivelDesde(nivel, desde) {
    return NIVELES.indexOf(normalizarNivel(nivel == null ? 'hierro' : nivel, 'nivel')) >=
      NIVELES.indexOf(desde);
  }

  /**
   * El precio de un crédito NUEVO pedido hoy: el de Plata si el socio está en
   * Plata o más arriba Y al día; si no, el estándar. Un crédito ya abierto no
   * pregunta esto: se cobra con SU tasa_aplicada, la que se pactó al darlo.
   *
   * @param {string} nivel el de la garantía total (nivelPorGarantia)
   * @param {boolean} alDia ningún crédito abierto con el corte vencido. Se exige
   *   true o false: sin el dato no se adivina, porque adivinar «al día» regala
   *   el precio y adivinar «atrasado» se lo quita a quien se lo ganó.
   */
  function tasaDelNivel(nivel, alDia) {
    if (alDia !== true && alDia !== false) {
      throw new TypeError('alDia: se esperaba true o false, llegó ' + describir(alDia));
    }
    return alDia && nivelDesde(nivel, NIVEL_PRECIO_PLATA) ? TASA_PLATA : TASA_CREDITO;
  }

  /** ¿Ya rige el tope de créditos a la vez el día `hoy`? */
  function topeDeCreditosRige(hoy) {
    return diasEntre(aFechaLocal(FECHA_TOPE_CREDITOS, 'FECHA_TOPE_CREDITOS'),
      aFechaLocal(hoy, 'hoy')) >= 0;
  }

  /**
   * Cuántos créditos puede tener ABIERTOS a la vez, el día `hoy`: uno hasta
   * Aluminio, dos desde Bronce. null antes de FECHA_TOPE_CREDITOS: sin tope,
   * que es la regla de siempre hasta ese día.
   */
  function creditosALaVez(nivel, hoy) {
    var n = normalizarNivel(nivel == null ? 'hierro' : nivel, 'nivel');
    if (!topeDeCreditosRige(hoy)) return null;
    return nivelDesde(n, NIVEL_DOS_CREDITOS) ? 2 : 1;
  }

  /**
   * ¿Puede abrir OTRO crédito hoy? Mira el tope de su nivel y, para el
   * segundo, que esté al día. No mira el cupo ni el KYC: eso lo contestan el
   * cupo libre y puedeSolicitar. Quien pinta un botón de pedir pregunta aquí.
   *
   * Quien el día que rige ya tenga más abiertos que su tope los conserva: esto
   * solo frena el SIGUIENTE.
   *
   * @param {object} p {nivel, abiertos, al_dia, hoy}
   * @returns {{ok:boolean, motivo:(null|'tope'|'no_al_dia'), tope:(number|null)}}
   */
  function puedePedirOtro(p) {
    if (!p || typeof p !== 'object') {
      throw new TypeError('se esperaba {nivel, abiertos, al_dia, hoy}, llegó ' + describir(p));
    }
    var abiertos = enteroNoNegativo(p.abiertos == null ? 0 : p.abiertos, 'abiertos');
    if (p.al_dia !== true && p.al_dia !== false) {
      throw new TypeError('al_dia: se esperaba true o false, llegó ' + describir(p.al_dia));
    }
    var tope = creditosALaVez(p.nivel, p.hoy);
    if (tope == null) return { ok: true, motivo: null, tope: null };
    if (abiertos >= tope) return { ok: false, motivo: 'tope', tope: tope };
    if (abiertos >= 1 && !p.al_dia) return { ok: false, motivo: 'no_al_dia', tope: tope };
    return { ok: true, motivo: null, tope: tope };
  }

  /** El ejemplo en pesos que dicen las pantallas: una sola cuenta para la
      Pista, la app y las reglas, de las mismas constantes que cobran. */
  function ejemploPrecioPlata() {
    return { capital: CAPITAL_EJEMPLO_PRECIO,
             costo_plata: calcularCosto(CAPITAL_EJEMPLO_PRECIO, TASA_PLATA),
             costo_estandar: calcularCosto(CAPITAL_EJEMPLO_PRECIO, TASA_CREDITO) };
  }

  var MESES_EN_LETRAS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  /** «14 de diciembre de 2026». */
  function fechaEnLetras(valor) {
    var f = aFechaLocal(valor, 'fecha');
    return f.getDate() + ' de ' + MESES_EN_LETRAS[f.getMonth()] + ' de ' + f.getFullYear();
  }
  function pesos(n) { return '$' + Math.round(n).toLocaleString('es-CO'); }

  /**
   * "Así pagues en mora, Joan siempre te va a prestar" (27-jul-2026).
   * Estar en mora YA NO bloquea pedir de nuevo — el §9 queda derogado en ese
   * punto. Lo único que frena ACÁ es no tener KYC o estar suspendido por castigo.
   *
   * 1-dic-2026: desde FECHA_TOPE_CREDITOS hay además un tope de créditos
   * ABIERTOS por nivel, y el segundo pide estar al día. Eso vive en
   * puedePedirOtro(), porque necesita lo que esta función no recibe (cuántos
   * tiene abiertos, si alguno está vencido, qué día es). La promesa de julio
   * queda con una precisión: atrasarse no cierra la puerta; pagado lo
   * atrasado, se vuelve a pedir.
   *
   * @param {object} socio {nivel_kyc, estado, garantia_total, nivel_socio}
   * @returns {{ok:boolean, motivo:string|null, cupo:number}}
   */
  function puedeSolicitar(socio) {
    if (!socio || typeof socio !== 'object') {
      throw new TypeError('socio: se esperaba el objeto del socio');
    }
    var kyc = enteroNoNegativo(socio.nivel_kyc == null ? 0 : socio.nivel_kyc, 'socio.nivel_kyc');
    var estado = socio.estado == null ? 'activo' : socio.estado;
    var garantia = numeroNoNegativo(socio.garantia_total == null ? 0 : socio.garantia_total, 'socio.garantia_total');
    var nivel = normalizarNivel(socio.nivel_socio || 'hierro', 'socio.nivel_socio');

    if (kyc < 1) {
      return { ok: false, motivo: 'kyc_incompleto', cupo: 0 };
    }
    if (estado === 'suspendido' || estado === 'vetado') {
      return { ok: false, motivo: 'castigo_sin_abonos', cupo: 0 };
    }
    return { ok: true, motivo: null, cupo: calcularCupo(garantia, nivel) };
  }

  /**
   * §6 — Castigo, ya solo para el que NO ha abonado nada a los 90 días.
   * La garantía no se borra nunca: se congela hasta que el socio vuelva.
   *
   * @param {object} credito {capital, fecha_corte, abonado}
   * @param {Date|string} fechaEvaluacion
   */
  function evaluarCastigo(credito, fechaEvaluacion, opciones) {
    opciones = opciones || {};
    if (!credito || typeof credito !== 'object') {
      throw new TypeError('credito: se esperaba el objeto del crédito');
    }
    var dias = Math.max(0, diasDeMora(credito.fecha_corte, fechaEvaluacion));
    var abonado = numeroNoNegativo(credito.abonado == null ? 0 : credito.abonado, 'credito.abonado');
    var topeDias = opciones.diasCastigo != null
      ? numeroNoNegativo(opciones.diasCastigo, 'opciones.diasCastigo') : DIAS_CASTIGO;

    var castigado = dias >= topeDias && abonado === 0;
    return {
      castigado: castigado,
      dias_mora: dias,
      abonado: abonado,
      // Nunca 'a_cero': la garantía ganada es del historial del socio.
      garantia: castigado ? 'congelada' : 'activa',
      estado_sugerido: castigado ? 'suspendido' : (dias > 0 ? 'en_mora' : 'vigente'),
      motivo: castigado
        ? 'Sin ningún abono a los ' + dias + ' días. Garantía congelada, no perdida.'
        : (abonado > 0 && dias >= topeDias
          ? 'Lleva ' + dias + ' días pero ha abonado: no se castiga.'
          : null)
    };
  }

  /* ------------------------------------------------ simulador de crédito */

  /**
   * Simula un crédito. Con el costo fijo en 20% ya no hay tasas que comparar:
   * lo único que la garantía decide es CUÁNTO puede pedir. Así que la
   * simulación responde otra pregunta — ¿le alcanza el cupo?, ¿cuánto le falta
   * de garantía si no?, ¿cuánto le sube el cupo al pagarlo?
   *
   * @param {number} capital            lo que quiere pedir
   * @param {number} garantiaDisponible su garantía de hoy
   * @param {object} [opciones] {nivelSocio, fechaDesembolso}
   */
  function simularCredito(capital, garantiaDisponible, opciones) {
    opciones = opciones || {};
    var c = numeroPositivo(capital, 'capital');
    var g = numeroNoNegativo(garantiaDisponible, 'garantiaDisponible');
    var nivel = normalizarNivel(opciones.nivelSocio || 'hierro', 'opciones.nivelSocio');

    /* 1-dic-2026 — el precio va EXPLÍCITO: `opciones.tasa`, o el estándar.
       Nunca se deduce del nivel acá (ver TASA_PLATA: PlataChat también manda
       nivelSocio). La app pregunta tasaDelNivel(nivel, alDia) y lo pasa. */
    var tasa = opciones.tasa == null ? TASA_CREDITO : opciones.tasa;
    var costo = calcularCosto(c, tasa);
    // El costo vuelto garantía en un solo redondeo, que es la escalera que se
    // le promete al socio (ver garantiaQueDejaUnCredito). La calculadora y la
    // proyección tienen que dar el MISMO peso, y al MISMO precio: con el de
    // Plata, $300.000 dejan $36.000 y no $48.000.
    var deja = garantiaQueDejaUnCredito(c, true, tasa);
    var cupo = calcularCupo(g, nivel);
    var necesaria = garantiaNecesariaPara(c, nivel);

    return {
      capital: c,
      tasa: tasa,
      costo: costo,
      total_a_pagar: c + costo,
      garantia_disponible: g,
      cupo: cupo,
      dentro_del_cupo: c <= cupo,
      // Si se pasa: cuánta garantía necesitaría para que le alcanzara.
      garantia_necesaria: necesaria,
      falta_garantia: Math.max(0, necesaria - g),
      // Lo que el crédito le devuelve al pagarlo.
      garantia_que_deja: deja,
      garantia_despues: g + deja,
      cupo_despues: calcularCupo(g + deja, nivel),
      fecha_corte: opciones.fechaDesembolso ? calcularFechaCorte(opciones.fechaDesembolso) : null
    };
  }

  /**
   * Cómo crece la garantía si el socio repite un crédito del mismo tamaño.
   * Sirve para mostrarle el camino en vez de pedirle que se lo imagine.
   *
   * 1-dic-2026 — EL PRECIO PUEDE CAMBIAR A MITAD DE CAMINO. Con
   * `precioPorNivel: true`, cada vuelta cobra el precio del nivel que el socio
   * tendría en ESE momento: una escalera que cruza los $800.000 de Plata sigue
   * al precio de Plata, y desde ahí suma menos garantía por crédito (el 80 % de
   * un costo más chico). Sin esto la escalera de un Bronce prometía, ya en
   * Plata, $48.000 por cada $300.000 donde el motor da $36.000. El nivel sale
   * de la garantía TOTAL (`garantiaTotal`, por defecto la inicial), que no es
   * la base del cupo cuando hay créditos afuera. La primera vuelta usa `alDia`
   * (por defecto true); las demás, al día, porque la escalera es «pagando en
   * fecha». Sin la opción: `tasa` fija, o el estándar, como siempre.
   */
  function proyectarCrecimiento(garantiaInicial, capital, vueltas, nivelSocio, opcionesCrecimiento) {
    opcionesCrecimiento = opcionesCrecimiento || {};
    var g = numeroNoNegativo(garantiaInicial, 'garantiaInicial');
    var c = numeroPositivo(capital, 'capital');
    var n = enteroNoNegativo(vueltas == null ? 6 : vueltas, 'vueltas');
    var nivel = normalizarNivel(nivelSocio || 'hierro');
    var porNivel = opcionesCrecimiento.precioPorNivel === true;
    var total = opcionesCrecimiento.garantiaTotal == null ? g
      : numeroNoNegativo(opcionesCrecimiento.garantiaTotal, 'garantiaTotal');
    var alDiaHoy = opcionesCrecimiento.alDia == null ? true : opcionesCrecimiento.alDia;
    var fija = opcionesCrecimiento.tasa == null ? TASA_CREDITO : opcionesCrecimiento.tasa;
    var pasos = [];
    for (var i = 1; i <= n; i++) {
      // Cada vuelta pide todo el cupo que tiene en ese momento: así se ve la
      // escalera de verdad, no un crédito del mismo tamaño repetido.
      var pide = opcionesCrecimiento.pideElCupo ? Math.max(c, calcularCupo(g, nivel)) : c;
      var tasa = porNivel ? tasaDelNivel(nivelPorGarantia(total), i === 1 ? alDiaHoy : true) : fija;
      var costo = calcularCosto(pide, tasa);
      var gana = garantiaQueDejaUnCredito(pide, true, tasa);
      g += gana;
      total += gana;
      pasos.push({
        credito: i, capital: pide, costo: costo, tasa: tasa,
        garantia_ganada: gana, garantia: g, cupo: calcularCupo(g, nivel)
      });
    }
    return pasos;
  }

  /* ------------------------------------------------------- §8 prórrogas */

  /**
   * §8 — Plan de pagos: el capital repartido en 3 cortes, con costo fijo del
   * 5% sobre el saldo insoluto de cada corte. El primer corte del plan es el
   * siguiente al corte actual del crédito.
   */
  function construirPlanDePagos(credito, opciones) {
    opciones = opciones || {};
    if (!credito || typeof credito !== 'object') {
      throw new TypeError('credito: se esperaba el objeto del crédito');
    }
    var base = opciones.saldoCapital != null ? opciones.saldoCapital
      : (credito.saldo_capital != null ? credito.saldo_capital : credito.capital);
    numeroPositivo(base, 'saldoCapital');

    var n = CUOTAS_PLAN_DE_PAGOS;
    /* 4-ago-2026 — DESDE DÓNDE ARRANCA EL PLAN.
       Las fechas salían siempre del corte del crédito. A un crédito con 35 días
       de mora eso le armaba un plan cuya primera —y a veces segunda— cuota ya
       había vencido: nacía vencido y con recargo corriendo desde el día uno.
       `opciones.desde` deja que quien lo ofrece diga en qué fecha se está
       pactando; sin ella se conserva el comportamiento de siempre. */
    var desde = opciones.desde != null ? opciones.desde : credito.fecha_corte;
    var fechas = cortesSiguientes(desde, n);
    var cuotaBase = Math.floor(base / n);
    var cuotas = [], saldo = base, totalCosto = 0, totalPagar = 0, totalGarantia = 0;
    /* 5-ago-2026 §4-bis — las cuotas del plan se acreditaban SIEMPRE al factor
       completo,
       y un plan de pagos existe justamente porque el crédito ya se atrasó: era
       el mismo regalo de la prórroga encadenada por otra puerta. Pagar la cuota
       el día de su corte es lo que se espera del plan; el factor completo es del
       ciclo que nunca se atrasó. */
    var acredita = cuentaComoPuntualParaGarantia({
      pagado_en_fecha: true, credito_estuvo_en_mora: veniaDeMora(credito) });

    for (var i = 0; i < n; i++) {
      // La última cuota absorbe el resto de la división, para no perder pesos.
      var capital = (i === n - 1) ? saldo : cuotaBase;
      var costo = Math.round(saldo * TASA_PLAN_DE_PAGOS);
      var gana = acumularGarantia(costo, acredita);
      cuotas.push({
        numero: i + 1,
        fecha_corte: fechas[i],
        saldo_insoluto: saldo,
        capital: capital,
        costo: costo,
        total: capital + costo,
        garantia_generada: gana
      });
      totalCosto += costo;
      totalPagar += capital + costo;
      totalGarantia += gana;
      saldo -= capital;
    }

    return {
      tasa_por_corte: TASA_PLAN_DE_PAGOS,
      cuotas: cuotas,
      total_capital: base,
      total_costo: totalCosto,
      total_a_pagar: totalPagar,
      genera_garantia: true,          // cambio 26-jul-2026: el plan también acumula
      total_garantia: totalGarantia
    };
  }

  /* ----------------------------------- el crédito a cuotas, pactado al alta --
     16-oct-2026 — PEDIDO DE JOAN, con su caso: «un préstamo a cuotas de
     650.000: paga la primera cuota el 30 de este mes, el 20% de 650.000 y la
     mitad del capital (455.000), y los 325.000 restantes para el 15 de
     noviembre más el 20% (390.000). Quiero poder tener la opción de un
     registro a cuotas y que el porcentaje y las fechas de pago de cada cuota
     lo pueda modificar yo».

     La regla del costo es la del plan de pagos del §8 —cada cuota cuesta su %
     sobre lo que se debe al empezarla— y con ella salen exactas sus cifras:
     20% de 650.000 = 130.000 y 20% de 325.000 = 65.000. Pero es otra función
     y no un parámetro de construirPlanDePagos, por tres diferencias: el % va
     por cuota, las fechas las pone Joan, y no nace de una mora (no tiene
     entrada). Aquella se queda como está: la fijan sus pruebas y la frase
     «tres pagos» de los términos.

     LAS FECHAS NO SE CORREN, y es decisión de Joan del 16-oct: una cuota que él
     pone en domingo o festivo se queda ahí, y si el cliente paga el primer día
     hábil le corre la mora de los días del medio (el 15-nov-2026 es domingo y
     el 16 festivo: pagando el martes 17 son dos días). Los cortes quincenales
     SÍ se corren (§7.1); esto es otra cosa, y este párrafo está para que nadie
     lo «arregle». Lo que sí se hace es no callarlo: las fechas que no son
     hábiles salen en `inhabiles`, para que la pantalla lo diga con la cifra
     antes de guardar.

     Revienta —no topa en silencio, como calcularCosto— con lo que no cuadra:
       · un % que no sea entero de 1 al techo: el costo de cada cuota sale de
         calcularCosto, así que hereda sus dos rejas (ni 0% ni más del 50%);
       · una cuota de capital CERO: el recargo corre sobre el capital de la
         cuota, y una cuota de puro costo se podría atrasar sin mora para
         siempre;
       · fechas que no crecen, una primera cuota el mismo día del desembolso o
         antes, o una última a más de DIAS_ALTA_MAX días;
       · capitales que no suman el crédito.
     Los capitales que no vengan se reparten en partes iguales entre las
     cuotas que no los traen, y la última de ellas se queda con el resto de la
     división: no se pierde un peso.

     19-dic-2026 — LA PRÓRROGA DE UNA CUOTA ES UNA FILA MÁS DEL PLAN. Joan
     pidió dos veces (el 1-dic y hoy, con una clienta que le había abonado
     «para una prórroga») poder prorrogar una cuota, y los términos (punto 5)
     la prometen para todo crédito. Para el cliente y para las pantallas la
     cuota sigue siendo la misma —conserva su número y pasa a otra fecha—, y
     el puente guarda aparte la quincena que se cerró (`planPagos.prorrogas`,
     PUENTE.prorrogaDeCuota). Para ESTA cuenta, en cambio, son dos filas
     seguidas: la quincena cerrada, con lo que ya devolvió de capital, y la
     cuota en su fecha nueva, con el capital que quedó y el costo de la
     quincena que se compra. La fila cerrada llega acá marcada
     `prorroga: true`, y por eso tres rejas la miran aparte:
       · puede traer capital CERO (o lo que se haya abonado): la reja del cero
         existe porque una cuota de puro costo se atrasaría sin mora, y esta
         ya está pagada cuando nace;
       · no cuenta para el tope de cuotas: un crédito de dos cuotas con una
         prórroga sigue siendo de dos cuotas;
       · el tope de días se mide desde la última: cada prórroga compra una
         fecha nueva, y el crédito no puede quedarse sin horizonte por haberla
         usado.
     Y no puede ser la última fila: una prórroga siempre deja una cuota viva.
     Lo demás no cambia, y es lo que importa: el costo de la cuota en su fecha
     nueva sale de la MISMA cuenta —su % sobre el saldo que se debe cuando
     empieza—, así que la quincena que se compra se cobra sobre todo lo que
     todavía se debe.

     @param {number} capital  el crédito entero, en pesos
     @param {Array<{fecha, pct, capital?, prorroga?}>} cuotas  pct ENTERO (20 = 20%)
     @param {object} opciones {fechaDesembolso} — obligatoria
     @returns {object} la forma de construirPlanDePagos, más el % de cada
       cuota, `inhabiles` y `flujo`. La efectiva anual NO se calcula aquí —el
       motor no depende de nadie—: `flujo` es lo que necesita
       CreditosPublicables.efectivoAnualPorFechas.
  */
  function construirPlanACuotas(capital, cuotas, opciones) {
    opciones = opciones || {};
    var total = numeroPositivo(capital, 'capital');
    if (Math.floor(total) !== total) throw new RangeError('capital: debe ser entero (' + total + ')');
    if (total > CUPO_MAXIMO) throw new RangeError('capital: lo máximo que se presta es ' + CUPO_MAXIMO + ', llegó ' + total);
    if (!Array.isArray(cuotas)) throw new TypeError('cuotas: se esperaba la lista de cuotas');
    var n = cuotas.length;
    var deProrroga = cuotas.map(function (q) { return !!(q && typeof q === 'object' && q.prorroga); });
    var vivas = deProrroga.filter(function (x) { return !x; }).length;
    if (vivas < CUOTAS_ALTA_MIN || vivas > CUOTAS_ALTA_MAX) {
      throw new RangeError('cuotas: van de ' + CUOTAS_ALTA_MIN + ' a ' + CUOTAS_ALTA_MAX + ', llegaron ' + vivas);
    }
    if (n && deProrroga[n - 1]) {
      throw new RangeError('cuotas: la última no puede ser una prórroga: siempre deja una cuota por pagar');
    }
    var desembolso = aFechaLocal(opciones.fechaDesembolso, 'fechaDesembolso');
    var techo = Math.round(TASA_CREDITO_MAXIMA * 100);

    var fechas = [], pcts = [];
    for (var i = 0; i < n; i++) {
      var q = cuotas[i];
      if (!q || typeof q !== 'object') throw new TypeError('cuotas[' + i + ']: se esperaba {fecha, pct}');
      var f = aFechaLocal(q.fecha, 'cuotas[' + i + '].fecha');
      var antes = i === 0 ? desembolso : fechas[i - 1];
      if (diasEntre(antes, f) < 1) {
        throw new RangeError('cuotas[' + i + '].fecha: el ' + iso(f) + (i === 0
          ? ' no es después del desembolso (' + iso(desembolso) + ')'
          : ' no es después de la cuota anterior (' + iso(antes) + ')'));
      }
      var pct = numeroPositivo(q.pct, 'cuotas[' + i + '].pct');
      if (Math.floor(pct) !== pct) throw new RangeError('cuotas[' + i + '].pct: el % va entero, llegó ' + pct);
      if (pct > techo) throw new RangeError('cuotas[' + i + '].pct: el ' + techo + '% es el techo, llegó ' + pct);
      fechas.push(f); pcts.push(pct);
    }
    var ancla = desembolso, deDonde = 'del desembolso';
    for (var a = 0; a < n; a++) if (deProrroga[a]) { ancla = fechas[a]; deDonde = 'de la última prórroga'; }
    var alUltimo = diasEntre(ancla, fechas[n - 1]);
    if (alUltimo > DIAS_ALTA_MAX) {
      throw new RangeError('cuotas: la última cae a ' + alUltimo + ' días ' + deDonde + '; el tope es ' + DIAS_ALTA_MAX);
    }

    var dados = 0, faltan = [];
    var caps = cuotas.map(function (q, i) {
      if (q.capital == null || q.capital === '') {
        if (deProrroga[i]) return 0;
        faltan.push(i); return null;
      }
      var c = deProrroga[i] ? numeroNoNegativo(q.capital, 'cuotas[' + i + '].capital')
                            : numeroPositivo(q.capital, 'cuotas[' + i + '].capital');
      if (Math.floor(c) !== c) throw new RangeError('cuotas[' + i + '].capital: debe ser entero (' + c + ')');
      dados += c;
      return c;
    });
    var resto = total - dados;
    if (faltan.length) {
      var parte = Math.floor(resto / faltan.length);
      if (parte < 1) {
        throw new RangeError('cuotas: después de los capitales escritos (' + dados + ') no queda con qué repartir ' +
          faltan.length + ' cuota(s) de un crédito de ' + total);
      }
      faltan.forEach(function (i, k) {
        caps[i] = k === faltan.length - 1 ? resto - parte * (faltan.length - 1) : parte;
      });
    } else if (resto !== 0) {
      throw new RangeError('cuotas: los capitales suman ' + dados + ' y el crédito es de ' + total);
    }

    var salida = [], saldo = total, totalCosto = 0, totalGarantia = 0, inhabiles = [], flujo = [], marcas = [];
    for (var j = 0; j < n; j++) {
      var tasa = pcts[j] / 100;
      var costo = calcularCosto(saldo, tasa);
      var gana = acumularGarantia(costo, true);
      var fIso = iso(fechas[j]);
      var habil = esDiaHabilDeCorte(fechas[j]);
      /* La fila de una prórroga ya se pagó: avisar de su domingo es hablar en
         futuro de un día que ya pasó. */
      if (!habil && !deProrroga[j]) {
        inhabiles.push({ numero: j + 1, fecha: fIso, motivo: esDomingo(fechas[j]) ? 'domingo' : 'festivo',
                         siguiente_habil: iso(siguienteDiaHabilDeCorte(fechas[j])) });
      }
      /* La marca va solo cuando es cierta: las filas de siempre conservan la
         forma de siempre. */
      if (deProrroga[j]) marcas.push(j);
      salida.push({
        numero: j + 1,
        fecha_corte: fIso,
        pct: pcts[j],
        tasa: tasa,
        saldo_insoluto: saldo,
        capital: caps[j],
        costo: costo,
        total: caps[j] + costo,
        garantia_generada: gana,
        dias_desde_anterior: diasEntre(j === 0 ? desembolso : fechas[j - 1], fechas[j]),
        habil: habil
      });
      flujo.push({ fecha: fIso, total: caps[j] + costo });
      totalCosto += costo;
      totalGarantia += gana;
      saldo -= caps[j];
    }
    marcas.forEach(function (j) { salida[j].prorroga = true; });
    var mayor = Math.max.apply(null, pcts);
    return {
      origen: 'alta',
      fecha_desembolso: iso(desembolso),
      // Decimal, como en construirPlanDePagos: el Panel lo multiplica por 100.
      tasa_por_corte: pcts[0] / 100,
      pct_mayor: mayor,
      sobre_estandar: mayor > Math.round(TASA_CREDITO * 100),
      cuotas: salida,
      total_capital: total,
      total_costo: totalCosto,
      total_a_pagar: total + totalCosto,
      total_garantia: totalGarantia,
      genera_garantia: true,
      dias_al_ultimo: alUltimo,
      inhabiles: inhabiles,
      flujo: flujo
    };
  }

  /* --------------------------------------------------------------------------
     4-ago-2026, tarde — LAS TRES PREGUNTAS DE LA PRÓRROGA, EN EL MOTOR.

     El Panel se había escrito su propia versión de esto: su `proximaQuincena`
     no conoce la ventana mínima de 5 días (§7.3) ni el corrimiento por domingo
     o festivo (§7.1). Medido sobre los 24 cortes de 2026 contra los 365 días
     del año: el Panel y el motor daban fechas DISTINTAS en 2.283 de las 8.760
     combinaciones, repartidas en 330 de los 365 días. Y en 92 de esos días la
     prórroga ni siquiera compraba la ventana mínima: registrada un día 14
     cobraba el 20% del capital y compraba UN día.
     Ahora las tres cosas que hay que saber para prorrogar —a qué fecha pasa,
     cuántas le quedan y cuánto se cobra— viven acá, y el Panel las PREGUNTA.
     ------------------------------------------------------------------------ */

  /**
   * §8 — A qué corte pasa un crédito al prorrogarlo.
   *
   * Es el MÁS LEJANO de los dos candidatos: el corte que sigue al corte viejo
   * (para que prorrogar antes de tiempo igual corra el corte) y el que sigue al
   * día en que se registra la prórroga (para que el corte nuevo caiga siempre
   * en el futuro, que es lo único que el socio está comprando). Las dos salen
   * de calcularFechaCorte, así que las dos respetan la ventana mínima, los
   * domingos y los festivos.
   *
   * @param {Date|string} fechaCorteActual
   * @param {Date|string} [fechaProrroga]  si se omite, el propio corte.
   * @returns {string} "YYYY-MM-DD"
   */
  function fechaCorteProrroga(fechaCorteActual, fechaProrroga) {
    var corte = aFechaLocal(fechaCorteActual, 'fechaCorteActual');
    var nuevo = calcularFechaCorte(corte);
    if (fechaProrroga != null) {
      var desdeLaProrroga = calcularFechaCorte(aFechaLocal(fechaProrroga, 'fechaProrroga'));
      if (desdeLaProrroga > nuevo) nuevo = desdeLaProrroga;
    }
    return nuevo;
  }

  /** §5 y §8 — cuántas prórrogas admite un nivel, con el tope duro aplicado. */
  function prorrogasPermitidas(nivelSocio) {
    return Math.min(PRORROGAS_POR_NIVEL[normalizarNivel(nivelSocio)], TOPE_DURO_PRORROGAS);
  }

  /* La tasa y el nivel de una prórroga se resuelven en un solo lugar, para que
     aplicarProrroga y liquidarProrroga no puedan contestar cosas distintas. */
  function tasaDeProrroga(credito, opciones) {
    /* La prórroga cuesta lo mismo que el crédito. Los créditos nuevos van todos
       al 20%; a los que se pactaron con otra tasa se les respeta la suya, que
       para eso se guardó (subirles el precio a mitad de camino sería cambiarles
       las reglas después de haberles prestado). */
    var tasa = opciones.tasaVigente != null ? opciones.tasaVigente
             : (credito.tasa_aplicada != null ? credito.tasa_aplicada : TASA_CREDITO);
    numeroPositivo(tasa, 'credito.tasa_aplicada');
    if (tasa > 1) throw new RangeError('credito.tasa_aplicada: se esperaba decimal (0.20), llegó ' + tasa);
    return tasa;
  }

  function nivelDeProrroga(credito, opciones) {
    return normalizarNivel(opciones.nivelSocio || credito.nivel_socio || 'hierro', 'nivelSocio');
  }

  /**
   * §8 — TODO lo que hay que saber para cobrar una prórroga en una fecha dada.
   *
   * aplicarProrroga contesta qué le pasa al CRÉDITO; esta contesta qué le pasa
   * a la PLATA, que es lo que el Panel tiene que poner en la pantalla y en el
   * mensaje al socio: el costo del ciclo, el recargo del 1% diario ya causado
   * (que la prórroga no borra), el total que se cobra hoy y la garantía que le
   * deja, cada parte con su propio factor de puntualidad (§4).
   *
   * Cuando ya no le quedan prórrogas devuelve ok:false CON las cuentas igual
   * hechas y con el plan de pagos armado desde la fecha en que se está
   * pactando, que es la salida obligatoria del §8.
   *
   * @param {object} credito {capital, tasa_aplicada, costo, fecha_corte, estado,
   *                          prorrogas_usadas, nivel_socio, id}. `costo` manda
   *                          sobre capital × tasa cuando el ciclo ya tenía un
   *                          costo causado (abonos a capital de por medio).
   * @param {Date|string} [fechaProrroga] el día en que se registra; por defecto
   *                                      el propio corte (o sea, puntual).
   * @param {object} [opciones] {tasaVigente, nivelSocio, topeDias, tasaDiaria,
   *                             recargoCausado, diasCausados}
   */
  function liquidarProrroga(credito, fechaProrroga, opciones) {
    opciones = opciones || {};
    if (!credito || typeof credito !== 'object') {
      throw new TypeError('credito: se esperaba el objeto del crédito');
    }
    var capital = numeroPositivo(credito.capital, 'credito.capital');
    var corte = aFechaLocal(credito.fecha_corte, 'credito.fecha_corte');
    var fecha = fechaProrroga != null
      ? aFechaLocal(fechaProrroga, 'fechaProrroga') : corte;

    var opc = {};
    for (var k in opciones) if (Object.prototype.hasOwnProperty.call(opciones, k)) opc[k] = opciones[k];
    opc.fecha = iso(fecha);
    // El plan, si hace falta, arranca en el corte siguiente a la fecha en que
    // se está pactando: nunca en cuotas que ya vencieron.
    if (opc.desde == null) opc.desde = iso(fecha) > iso(corte) ? iso(fecha) : iso(corte);

    var r = aplicarProrroga(credito, opc);

    var tasa = tasaDeProrroga(credito, opciones);
    var nivel = nivelDeProrroga(credito, opciones);
    var usadas = enteroNoNegativo(
      credito.prorrogas_usadas == null ? 0 : credito.prorrogas_usadas, 'credito.prorrogas_usadas');
    var permitidas = prorrogasPermitidas(nivel);

    /* 4-ago-2026 — el costo del ciclo y el recargo pueden venir DADOS, y por la
       misma razón que en liquidarCredito: si dentro del ciclo entró un abono a
       capital, las dos cosas ya estaban causadas y no pueden recalcularse sobre
       el capital que quedó. Sin esto, abonar el capital menos un peso dejaba la
       prórroga en CERO y, al mover el corte, se llevaba por delante el costo y
       la mora del ciclo viejo. */
    var costo = credito.costo != null
      ? Math.round(numeroNoNegativo(credito.costo, 'credito.costo'))
      : Math.round(capital * tasa);
    var dias = Math.max(0, diasEntre(corte, fecha));
    var recargo = opciones.recargoCausado != null
      ? recargoPorMoraDesde(opciones.recargoCausado,
          opciones.diasCausados == null ? 0 : opciones.diasCausados, capital, dias, opciones)
      : recargoPorMora(capital, dias, opciones);
    var aTiempo = dias === 0;
    /* El costo con su factor de puntualidad, y el recargo de mora FUERA de la
       garantía (26-sep-2026). Decía «el recargo SIEMPRE a la mitad»; con el 80/20
       de Joan eso pasó a acreditar el 80% de la mora, y una prórroga tardía
       dejaba el DOBLE de garantía que saldar ese mismo día con la misma plata.
       La mora es una sanción, no un precio: va entera a la empresa. Es la misma
       cuenta que hace el puente sobre la prórroga ya guardada, y a propósito.
       5-ago-2026 §4-bis: y el factor del costo mira además si el crédito YA
       venía de una mora. Si viene, esta prórroga acredita a la mitad aunque se
       registre el mismísimo día del corte nuevo — es el ciclo que la prórroga
       anterior le compró, no una quincena limpia. */
    var acredita = cuentaComoPuntualParaGarantia({
      pagado_en_fecha: aTiempo, credito_estuvo_en_mora: veniaDeMora(credito) });
    var garantia = acumularGarantia(costo, acredita) +
                   garantiaDeMoraPagada(recargo, credito.fecha_desembolso);
    var total = costo + recargo;

    return {
      ok: r.ok,
      motivo: r.ok ? null : r.motivo,
      detalle: r.ok ? null : r.detalle,
      capital: capital,
      tasa: tasa,
      nivel_socio: nivel,
      fecha: iso(fecha),
      fecha_corte_anterior: iso(corte),
      fecha_corte_nueva: r.ok ? r.fecha_corte_nueva : null,
      dias_mora: dias,
      a_tiempo: aTiempo,
      // Registrarla en fecha y acreditarla al factor completo dejaron de ser lo
      // mismo: un crédito que ya estuvo en mora acredita a la mitad (§4-bis).
      acredita_en_fecha: acredita,
      costo_prorroga: costo,
      recargo_mora: recargo,
      total_a_pagar: total,
      garantia_generada: garantia,
      prorrogas_usadas: usadas,
      prorrogas_permitidas: permitidas,
      prorrogas_restantes: r.ok ? r.prorrogas_restantes : 0,
      credito: r.credito,
      plan_de_pagos: r.ok ? null : r.plan_de_pagos,
      // El movimiento que se guarda, con el recargo aparte para que después se
      // pueda acreditar a la mitad sin degradar el costo.
      movimiento: {
        credito_id: credito.id == null ? null : credito.id,
        tipo: r.ok ? 'costo_prorroga' : 'entrada_plan_de_pagos',
        fecha: iso(fecha),
        ciclo: iso(corte),
        monto: total,
        mora: recargo,
        aTiempo: aTiempo,
        diasMora: dias,
        nuevoCiclo: r.ok ? r.fecha_corte_nueva : null,
        garantia_generada: garantia
      }
    };
  }

  /**
   * §5 — ¿Este crédito cuenta como "pagado a tiempo" para SUBIR DE NIVEL?
   *
   * 4-ago-2026. La prórroga corre el corte al futuro, así que el que pagaba al
   * día siguiente de prorrogar quedaba registrado como PAGADO EN FECHA por muy
   * atrasado que estuviera. Medido: cinco créditos pagados 15 días tarde cada
   * uno, lavados con prórroga, subían al socio de bronce (367.500 de cupo) a
   * ORO (1.062.500). Tres veces más plata en la calle por el mismo
   * comportamiento de pago.
   *
   * La regla separa "no te castigo" de "no te premio", que es justo lo que pide
   * la promesa del producto:
   *   · NO SE LE QUITA NADA — la garantía que pagó suma igual (con su factor de
   *     puntualidad, §4), el nivel no baja nunca y puede volver a pedir.
   *   · NO SE LE REGALA NADA — el premio del que pagó en fecha (el escalón de
   *     nivel) es del que pagó en fecha. Un crédito que necesitó prórroga o
   *     plan de pagos no lo gana.
   *
   * @param {object} credito {pagado_en_fecha, prorrogas_usadas, plan_de_pagos}
   */
  function cuentaComoPuntual(credito) {
    if (!credito || typeof credito !== 'object') {
      throw new TypeError('credito: se esperaba el objeto del crédito');
    }
    var usadas = enteroNoNegativo(
      credito.prorrogas_usadas == null ? 0 : credito.prorrogas_usadas,
      'credito.prorrogas_usadas');
    if (credito.pagado_en_fecha !== true) return false;
    if (usadas > 0) return false;
    return credito.plan_de_pagos !== true;
  }

  /**
   * §8 — Aplica una prórroga a un crédito.
   *
   * Costo = capital × tasa vigente, cobrado aparte (D5) y sin generar
   * garantía. El corte se mueve al siguiente. Máximo por nivel (§5) con tope
   * duro de 2 (§8); al agotarlas devuelve ok:false con el plan de pagos ya
   * armado, que es la salida obligatoria del documento.
   *
   * No muta el crédito recibido: devuelve una copia actualizada.
   *
   * @param {object} credito  {capital, tasa_aplicada, fecha_corte, estado,
   *                           prorrogas_usadas, nivel_socio, id}
   * @param {object} [opciones] {tasaVigente, nivelSocio, fecha}
   * @returns {{ok:boolean}} ok:true  → {credito, movimiento, costo_prorroga, prorrogas_restantes}
   *                         ok:false → {motivo, plan_de_pagos, credito}
   */
  function aplicarProrroga(credito, opciones) {
    opciones = opciones || {};
    if (!credito || typeof credito !== 'object') {
      throw new TypeError('credito: se esperaba el objeto del crédito');
    }

    var capital = numeroPositivo(credito.capital, 'credito.capital');
    var tasa = tasaDeProrroga(credito, opciones);
    var nivel = nivelDeProrroga(credito, opciones);
    var usadas = enteroNoNegativo(
      credito.prorrogas_usadas == null ? 0 : credito.prorrogas_usadas,
      'credito.prorrogas_usadas'
    );
    var estado = credito.estado == null ? 'en_corte' : credito.estado;
    if (ESTADOS_SIN_PRORROGA.indexOf(estado) !== -1) {
      throw new Error('No se puede prorrogar un crédito en estado "' + estado + '"');
    }

    var corteActual = aFechaLocal(credito.fecha_corte, 'credito.fecha_corte');
    var permitidas = prorrogasPermitidas(nivel);

    if (usadas >= permitidas) {
      return {
        ok: false,
        motivo: 'prorrogas_agotadas',
        detalle: 'Nivel ' + nivel + ': ' + permitidas + ' prórroga(s). Pasa a plan de pagos (§8).',
        prorrogas_usadas: usadas,
        prorrogas_permitidas: permitidas,
        credito: credito, // intacto
        plan_de_pagos: construirPlanDePagos(credito, opciones)
      };
    }

    var costo = Math.round(capital * tasa);
    var fechaMovimiento = opciones.fecha != null
      ? iso(aFechaLocal(opciones.fecha, 'opciones.fecha'))
      : iso(corteActual);

    /* 4-ago-2026 — UNA PRÓRROGA TIENE QUE COMPRAR TIEMPO DE VERDAD.
       El corte nuevo salía de calcularFechaCorte(corteActual): el corte
       siguiente al corte VIEJO. Con más de una quincena de atraso ese corte ya
       había pasado, así que el socio pagaba la prórroga y quedaba en mora en el
       mismo instante, con recargo nuevo corriendo sobre días que acababa de
       pagar. Compraba cero días y pagaba dos veces los mismos.
       El corte nuevo es el MÁS LEJANO de los dos candidatos: el que sigue al
       corte viejo y el que sigue al día en que se registra la prórroga. Así
       siempre cae en el futuro (calcularFechaCorte ya respeta la ventana
       mínima) y el recargo nuevo arranca donde terminó el que ya se cobró: ni
       un día repetido, ni un día regalado.
       La regla vive en fechaCorteProrroga, que es la que también consulta el
       Panel: si estuviera escrita acá adentro, el Panel tendría que copiarla. */
    var nuevoCorte = fechaCorteProrroga(corteActual, fechaMovimiento);

    /* 4-ago-2026 — y el costo acredita con el MISMO factor de puntualidad que
       cualquier otro pago (§4). Acreditarlo siempre al factor completo, incluso registrado
       con veinte días de atraso, hacía que DEJAR la prórroga dejara más
       garantía que SALDAR la deuda ese mismo día: plata prestada al peor
       pagador y una lección al revés. Lo ya ganado no se toca —el factor se
       congela el día en que se paga y nada posterior lo baja—, pero pagar
       tarde no puede rendir más que pagar a tiempo. */
    var prorrogaATiempo = fechaMovimiento <= iso(corteActual);
    /* 5-ago-2026 §4-bis — y no alcanza con llegar en fecha: si el crédito YA
       venía de una mora, el factor completo ya no está. Encadenar prórrogas se
       acreditaba completo a partir de la segunda, porque la primera le ponía el reloj de
       mora en cero: 334.000 pagados rendían más garantía que saldar 494.000. */
    var prorrogaAcredita = cuentaComoPuntualParaGarantia({
      pagado_en_fecha: prorrogaATiempo, credito_estuvo_en_mora: veniaDeMora(credito) });

    var actualizado = {};
    for (var k in credito) if (Object.prototype.hasOwnProperty.call(credito, k)) actualizado[k] = credito[k];
    actualizado.estado = 'vigente';            // §6: en_corte → prorrogado → vigente
    actualizado.fecha_corte = nuevoCorte;
    actualizado.fecha_corte_anterior = iso(corteActual);
    actualizado.prorrogas_usadas = usadas + 1;

    return {
      ok: true,
      credito: actualizado,
      costo_prorroga: costo,
      // cambio 26-jul-2026: sí acumula · 4-ago-2026: con su factor de puntualidad
      // 5-ago-2026: y completo solo si el crédito no venía de una mora (§4-bis)
      garantia_generada: acumularGarantia(costo, prorrogaAcredita),
      prorroga_a_tiempo: prorrogaATiempo,
      prorroga_acredita_en_fecha: prorrogaAcredita,
      fecha_corte_anterior: iso(corteActual),
      fecha_corte_nueva: nuevoCorte,
      prorrogas_restantes: permitidas - (usadas + 1),
      movimiento: {
        credito_id: credito.id == null ? null : credito.id,
        tipo: 'costo_prorroga',
        monto: costo,
        fecha: fechaMovimiento,
        nota: 'Prórroga ' + (usadas + 1) + '/' + permitidas + ': corte ' +
          iso(corteActual) + ' → ' + nuevoCorte,
        genera_garantia: true,
        garantia_generada: acumularGarantia(costo, prorrogaAcredita)
      },
      plan_de_pagos: null
    };
  }

  /* ==========================================================================
   * PRODUCTO 2 — préstamo con garantía (2-ago-2026, pedido de Joan)
   *
   * La garantía deja de ser un solo número y pasa a tener partes que NO valen lo
   * mismo:
   *
   *   PRESTADA  el cupón por los datos. Se la presta la plataforma para que
   *             arranque. Sirve para el CUPO quincenal y para nada más, y es lo
   *             único que cuenta como exposición de Joan.
   *   GANADA    la que salió de pagar costos. ESTA es la única que respalda un
   *             préstamo con garantía, porque prestar contra la prestada sería
   *             prestar contra plata nuestra.
   *   REFERIDOS (6-ago-2026) 5.000 por cada referido que pagó, topados por la
   *             ganada. Suman al cupo quincenal, no son exposición y no respaldan.
   *
   * Y aparece una idea más: la garantía COMPROMETIDA. Mientras haya capital
   * afuera, esa parte de la garantía está sosteniendo algo y no puede sostener dos
   * cosas a la vez: no da cupo quincenal ni respalda otro préstamo. Al terminar de
   * pagar se libera sola.
   *
   * 6-ago-2026 — COMPROMETIDA SON LOS DOS PRODUCTOS, no solo el respaldado. Antes
   * `comprometida` era únicamente el capital de los préstamos con garantía
   * abiertos, así que el capital QUINCENAL vigente no bajaba el cupo nunca y cada
   * prórroga se lo subía sin que el socio devolviera un peso:
   *
   *     créd  prórrogas  ganada   comprometida  cupo    afuera   en la calle
   *        0          0        0             0  20.000  100.000  120.000
   *        0          2   30.000             0  50.000  100.000  150.000
   *       14          2  240.000             0 260.000  100.000  360.000
   *
   * Y era una asimetría literal: para el préstamo con garantía sí se descontaba
   * (maximoRespaldado daba 0 donde el quincenal daba 37.500). El mismo concepto con
   * dos comportamientos. Ahora es un solo concepto —CAPITAL AFUERA— y la regla
   * vive acá: `comprometida` (lo que sostiene respaldados) + `capital_quincenal`
   * (el capital quincenal vigente). El Panel avisaba con un confirm() que se podía
   * saltar; el número que se le promete al socio ya viene descontado.
   * ========================================================================*/

  /**
   * Las garantías y lo que está sosteniendo capital afuera, en un solo objeto.
   * Es la fuente única: cupo quincenal, máximo respaldado y las pantallas del
   * socio salen de acá, para que no haya dos verdades sobre el mismo peso.
   *
   * `comprometida` y `capital_quincenal` son dos CANALES del mismo dato y se
   * suman: quien ya trae el quincenal metido en `comprometida` (el Panel lo hace
   * para el respaldado) no manda `capital_quincenal`, y no se cuenta dos veces.
   *
   * @param {object} [entrada] {datos, referidos, acumulada, ajuste, comprometida,
   *        capital_quincenal}
   */
  function desglosarGarantia(entrada) {
    /* Las partes salen de partesDeGarantia —la MISMA cuenta que garantiaTotal—,
       así que el total de acá nunca puede diferir del de allá. Lo único que se
       agrega es el capital afuera, que garantiaTotal no necesita saber. */
    var g = partesDeGarantia(entrada);
    var pedida = numeroNoNegativo(
      (entrada && entrada.comprometida) == null ? 0 : entrada.comprometida, 'comprometida');
    var quincenal = numeroNoNegativo(
      (entrada && entrada.capital_quincenal) == null ? 0 : entrada.capital_quincenal,
      'capital_quincenal');
    var afuera = pedida + quincenal;
    /* No se puede tener sosteniendo más garantía de la que existe: si el dato
       viene sucio —o si Joan prestó por encima del cupo, que puede— se recorta en
       vez de reventar, que es plata que el socio ya ve en pantalla. El recorte va
       contra el TOTAL y no contra la ganada: el capital afuera se come también la
       prestada, que es justamente la que le dio el cupo para pedirlo. */
    var comprometida = Math.min(afuera, g.total);

    return {
      cupon: g.cupon,
      referidos: g.referidos,
      referidos_sin_tope: g.referidos_sin_tope,
      acumulada: g.acumulada,
      ajuste: g.ajuste,
      prestada: g.prestada,
      ganada: g.ganada,
      comprometida: comprometida,
      // Las dos mitades del capital afuera, para que el Panel pueda explicarlo.
      capital_quincenal: quincenal,
      capital_afuera: afuera,
      /* Lo que queda para respaldar: la GANADA menos TODO el capital afuera. Un
         quincenal abierto se come garantía ganada igual que un respaldado; si no,
         la misma garantía respalda dos créditos y el orden en que se piden decide
         cuánto se presta. */
      ganada_libre: Math.max(0, g.ganada - afuera),
      total: g.total,
      base_cupo: Math.max(0, g.total - afuera)
    };
  }

  /**
   * Lo máximo que se le puede prestar en un préstamo con garantía: su garantía
   * GANADA libre, uno a uno, sin factor de nivel.
   *
   * REGLA DE ORO: esta es la única función que produce ese número, y nunca
   * recibe `total` ni `base_cupo`. El día que alguien le pase el total, le está
   * prestando al socio contra el cupón que nosotros le regalamos.
   */
  function maximoRespaldado(entrada) {
    var d = desglosarGarantia(entrada);
    return Math.min(Math.floor(d.ganada_libre), CUPO_MAXIMO);
  }

  /**
   * El cupo del crédito quincenal, con la comprometida ya descontada.
   * `calcularCupo` y `garantiaTotal` no cambian su contrato: esta función es la
   * que sabe de las dos garantías y les pasa la base correcta.
   *
   * 5-ago-2026: el cupo es la base uno a uno —el nivel ya no lo mueve— y `factor`
   * dejó de viajar. Y acá entra el FRENO POR INGRESO, apagado por defecto: solo
   * topa si quien pregunta le pasa `opciones.freno.activo === true`.
   *
   * @param {object} [entrada]  la forma de desglosarGarantia
   * @param {string} [nivelSocio]
   * @param {object} [opciones] {freno:{activo, fraccion_quincena, ingreso_quincenal}}
   */
  function cupoQuincenal(entrada, nivelSocio, opciones) {
    opciones = opciones || {};
    var d = desglosarGarantia(entrada);
    var nivel = normalizarNivel(nivelSocio == null ? 'hierro' : nivelSocio, 'nivelSocio');
    var freno = frenarPorIngreso(calcularCupo(d.base_cupo, nivel), opciones.freno);
    return {
      cupo: freno.cupo,
      base: d.base_cupo,
      total: d.total,
      ganada: d.ganada,
      prestada: d.prestada,
      comprometida: d.comprometida,
      // El capital afuera ya está descontado del cupo: viaja para que el Panel lo
      // pueda decir con el mismo número, no para que lo reste otra vez.
      capital_quincenal: d.capital_quincenal,
      capital_afuera: d.capital_afuera,
      ganada_libre: d.ganada_libre,
      respaldo_disponible: maximoRespaldado(entrada),
      nivel: nivel,
      // El nivel viaja porque sigue existiendo (prórrogas, reconocimiento), no
      // porque mueva este número.
      nivel_mueve_el_cupo: false,
      freno: freno
    };
  }

  /**
   * Garantía que deja un costo pagado del préstamo con garantía: solo el 20%.
   * Es a propósito que sea tan poco. El socio elige entre plata barata y
   * crecer: el quincenal cuesta más pero le sube el cupo cuatro veces más
   * rápido por cada peso de costo (0,80 contra 0,20).
   *
   * Aquí SÍ sigue el bono por puntualidad: tarde suma la mitad. El 23-sep Joan
   * lo quitó del quincenal; este es otro producto y su regla no se tocó.
   */
  function acumularGarantiaRespaldada(costoPagado, pagoFueATiempo) {
    var costo = numeroNoNegativo(costoPagado, 'costoPagado');
    if (pagoFueATiempo !== undefined && typeof pagoFueATiempo !== 'boolean') {
      throw new TypeError('pagoFueATiempo: se esperaba true o false, llegó ' + describir(pagoFueATiempo));
    }
    var factor = pagoFueATiempo === false ? FACTOR_GARANTIA_RESPALDADO_MORA : FACTOR_GARANTIA_RESPALDADO;
    return Math.round(costo * factor);
  }

  function plazoRespaldadoValido(v) {
    if (!esNumero(v) || Math.floor(v) !== v || v < PLAZO_RESPALDADO_MIN || v > PLAZO_RESPALDADO_MAX) {
      throw new RangeError('plazoMeses: se esperaba un entero entre ' + PLAZO_RESPALDADO_MIN +
        ' y ' + PLAZO_RESPALDADO_MAX + ' (' + v + ')');
    }
    return v;
  }

  /**
   * Las fechas de las cuotas mensuales de un préstamo con garantía.
   *
   * No se suman 30 días ni se avanza el número del mes: se pide el doble de
   * cortes y se toma uno de cada dos. Así cada cuota cae en un corte REAL —ni
   * domingo ni festivo, y con la ventana mínima de 5 días respetada— y queda a
   * un mes de la anterior, que es cuando al socio le pagan.
   *
   * @returns {string[]} tantas fechas ISO como meses de plazo.
   */
  function calendarioRespaldado(fechaDesembolso, plazoMeses, saltar) {
    var n = plazoRespaldadoValido(plazoMeses);
    var s = enteroNoNegativo(saltar == null ? 0 : saltar, 'saltar');
    if (s > CORTES_ARRANQUE_MAX) {
      throw new Error('calendarioRespaldado: saltar va de 0 a ' + CORTES_ARRANQUE_MAX + ' (' + s + ')');
    }
    var todos = cortesSiguientes(fechaDesembolso, n * CORTES_POR_MES + s);
    var fechas = [];
    for (var i = CORTES_POR_MES - 1 + s; i < todos.length; i += CORTES_POR_MES) fechas.push(todos[i]);
    return fechas;
  }

  /**
   * Las fechas que el socio PUEDE elegir para su primera cuota, ya calculadas.
   *
   * Existe porque la pantalla no debe saber que un mes tiene dos cortes ni como
   * se corren por domingo o festivo: pide las opciones, las pinta con su fecha
   * real y devuelve la que el dedo toco. Cada opcion es un calendario COMPLETO,
   * no solo la primera fecha, porque lo que cambia el precio es el reparto
   * entero — y quien pinta el precio necesita el mismo calendario con el que se
   * calculo, no uno parecido.
   *
   * @returns {Array} [{saltar, fechas, primera, dias_a_la_primera}]
   */
  function opcionesDeArranque(fechaDesembolso, plazoMeses) {
    var base = aFechaLocal(fechaDesembolso, 'fechaDesembolso');
    var salida = [];
    for (var s = 0; s <= CORTES_ARRANQUE_MAX; s++) {
      var fechas = calendarioRespaldado(fechaDesembolso, plazoMeses, s);
      salida.push({
        saltar: s,
        fechas: fechas,
        primera: fechas[0],
        dias_a_la_primera: diasEntre(base, aFechaLocal(fechas[0], 'fechas[0]'))
      });
    }
    return salida;
  }

  /**
   * Simula un préstamo con garantía: cuánto sale, en cuántas cuotas, en qué
   * fechas, cuánta garantía deja y qué pasa con su cupo quincenal mientras lo
   * está pagando.
   *
   * Nunca lanza porque el capital se pase del respaldo: devuelve la simulación
   * igual con `dentro_del_respaldo:false` y cuánta garantía le falta. Al socio
   * hay que mostrarle POR QUÉ no llega, no esconderle el producto.
   *
   * @param {number} capital
   * @param {number} plazoMeses  1 a 6
   * @param {object} [entrada]   la misma forma de desglosarGarantia
   * @param {object} [opciones]  {fechaDesembolso, nivelSocio}
   */
  function simularPrestamoRespaldado(capital, plazoMeses, entrada, opciones) {
    opciones = opciones || {};
    var c = numeroPositivo(capital, 'capital');
    var n = plazoRespaldadoValido(plazoMeses);
    var d = desglosarGarantia(entrada);
    var nivel = normalizarNivel(opciones.nivelSocio || 'hierro', 'opciones.nivelSocio');

    /* SOBRE EL SALDO QUE DEBE, no sobre el capital original. Es la diferencia
       entre 26,8% y 48,3% efectivo anual — o sea, entre caber debajo del techo
       de usura y no caber. Con lo plano, la última cuota de un millón cobraba
       $20.000 de costo sobre un saldo de $166.670: un 12% ese mes.

       Cuota FIJA (amortización francesa): las seis son iguales, así que el
       socio verifica la cuenta con la cabeza mejor que antes. Lo que cambia mes
       a mes es el reparto: al principio casi todo es costo, al final casi todo
       es capital. */
    var rMes = TASA_RESPALDADO_MENSUAL;
    var cuotaFija = Math.round(c * rMes / (1 - Math.pow(1 + rMes, -n)));
    var fechas = opciones.fechaDesembolso
      ? calendarioRespaldado(opciones.fechaDesembolso, n, opciones.saltarCortes) : null;

    var cuotas = [], saldo = c, deja = 0, costoTotal = 0;
    for (var i = 0; i < n; i++) {
      var ultima = (i === n - 1);
      var cos = Math.round(saldo * rMes);
      /* La última liquida el saldo entero: así la suma de capitales da EXACTO el
         capital prestado, sin un peso suelto ni de más ni de menos. */
      var cap = ultima ? saldo : Math.max(0, Math.min(saldo, cuotaFija - cos));
      costoTotal += cos;
      var gana = acumularGarantiaRespaldada(cos, true);
      saldo -= cap;
      cuotas.push({
        numero: i + 1,
        fecha_corte: fechas ? fechas[i] : null,
        capital: cap,
        costo: cos,
        total: cap + cos,
        saldo_despues: saldo,
        garantia_generada: gana
      });
      deja += gana;
    }

    var disponible = maximoRespaldado(entrada);
    return {
      producto: 'respaldado',
      capital: c,
      plazo_meses: n,
      tasa_mensual: TASA_RESPALDADO_MENSUAL,
      /* Ya no hay «costo mensual»: el costo baja cada mes porque el saldo baja.
         Se publica el de la PRIMERA cuota, que es el más alto, y se dice así.
         Llamarlo «mensual» sería el nombre mintiendo. */
      costo_primera_cuota: cuotas.length ? cuotas[0].costo : 0,
      costo_total: costoTotal,
      total_a_pagar: c + costoTotal,
      /* Ahora sí es típica: las seis son iguales (la última ajusta unos pesos
         al liquidar el saldo). */
      cuota_tipica: cuotaFija,
      cuota_fija: cuotaFija,
      monto_minimo: MONTO_MINIMO_RESPALDADO,
      cumple_minimo: c >= MONTO_MINIMO_RESPALDADO,
      cuotas: cuotas,
      garantia_que_deja: deja,
      respaldo_disponible: disponible,
      dentro_del_respaldo: c <= disponible,
      falta_garantia_ganada: Math.max(0, c - disponible),
      garantia_comprometida: c,   // al desembolsar se compromete todo el capital
      garantia_despues: d.total + deja,
      /* Ojo con este número: se calcula sobre base_cupo (con la comprometida ya
         restada) MÁS lo que deja el respaldado, porque al terminar de pagarlo la
         comprometida vuelve a cero. Es el cupo del final del camino, y así hay
         que llamarlo en la UI: "cuando lo termines de pagar". */
      cupo_despues: calcularCupo(d.base_cupo + deja, nivel),
      primera_fecha: fechas ? fechas[0] : null,
      ultima_fecha: fechas ? fechas[n - 1] : null
    };
  }

  /**
   * Liquida UNA cuota del préstamo con garantía en la fecha en que el socio
   * paga. Espejo de liquidarCredito, para que el Panel cobre mes a mes con la
   * misma mora y la misma forma de salida.
   *
   * La base de la mora por defecto es la cuota entera (capital + costo), no el
   * capital del préstamo: lo que venció ese día es la cuota.
   *
   * @param {object} cuota {capital, costo, fecha_corte}
   * @param {Date|string} fechaPago
   * @param {object} [opciones] {tasaDiaria, topeDias, baseMora}
   */
  function liquidarCuotaRespaldada(cuota, fechaPago, opciones) {
    opciones = opciones || {};
    if (!cuota || typeof cuota !== 'object') {
      throw new TypeError('cuota: se esperaba el objeto de la cuota');
    }
    var capital = numeroPositivo(cuota.capital, 'cuota.capital');
    var costo = numeroNoNegativo(cuota.costo, 'cuota.costo');
    var corte = aFechaLocal(cuota.fecha_corte, 'cuota.fecha_corte');
    var pago = aFechaLocal(fechaPago, 'fechaPago');
    var dias = diasEntre(corte, pago);
    var diasMora = Math.max(0, dias);

    var base = opciones.baseMora != null
      ? numeroNoNegativo(opciones.baseMora, 'opciones.baseMora')
      : capital + costo;
    var recargo = recargoPorMora(base, diasMora, opciones);
    var costoTotal = costo + recargo;
    var aTiempo = diasMora === 0;

    return {
      fecha_corte: iso(corte),
      fecha_pago: iso(pago),
      dias_mora: diasMora,
      pago_a_tiempo: aTiempo,
      tramo: tramoDeMora(dias).tramo,
      capital: capital,
      costo: costo,
      recargo_mora: recargo,
      base_mora: base,
      tasa_mora_diaria: opciones.tasaDiaria != null ? opciones.tasaDiaria : TASA_MORA_DIARIA,
      costo_total_pagado: costoTotal,
      total_a_pagar: capital + costoTotal,
      /* Misma cura que en el quincenal, y por el mismo motivo: la mora no puede
         generar cupo. El respaldado NO cambio de factores el 23-sep —sigue con
         su 20% y su mitad por pagar tarde, porque es otro producto y la regla
         que dio Joan hablaba del credito quincenal— pero el defecto de la base
         era el mismo y se arregla igual. */
      // La mora, solo si el préstamo se pidió antes del 27-sep (opciones.fechaDelCredito).
      garantia_generada: acumularGarantiaRespaldada(costo, aTiempo) +
        garantiaDeMoraPagada(recargo, opciones.fechaDelCredito, 'respaldado'),
      garantia_si_puntual: acumularGarantiaRespaldada(costo, true)
    };
  }

  /**
   * EL REPARTO 75/10/15 — contabilidad de Joan, no del socio (5-ago-2026).
   *
   * Cada peso de costo que entra se parte en tres: 75% se le vuelve garantía al
   * socio, 10% sostiene la plataforma y 15% va amortizando el cupón de 100.000
   * que se le REGALÓ para arrancar. El 90/7/3 queda derogado: con el 3% el cupón
   * tardaba una vida en volver y la exposición de Joan crecía mientras tanto.
   * Con el 15% se salda en el crédito 13 y desde ahí es ganancia.
   *
   * PAGADO TARDE queda 37,5 / 47,5 / 15. El cupón se cobra igual —es plata que
   * hay que recuperar igual— y el bono que el socio no se ganó va entero a
   * operativo, que es de donde salió el descuento.
   *
   * El socio no ve esto por ningún lado: para él su garantía es el 75% y punto.
   * Si esto aparece alguna vez en una pantalla del socio o en lo que sube a la
   * nube, está mal.
   *
   * @param {number} costoPagado
   * @param {object} [opciones] {aTiempo=true, producto='quincenal', cuponPendiente=Infinity}
   * @returns {{total, garantia_socio, amortiza_cupon, operativo,
   *            cupon_nominal, ganancia_cupon}}
   */
  function repartirCosto(costoPagado, opciones) {
    opciones = opciones || {};
    var total = Math.round(numeroNoNegativo(costoPagado, 'costoPagado'));
    var aTiempo = opciones.aTiempo === undefined ? true : opciones.aTiempo;
    var producto = opciones.producto == null ? 'quincenal' : opciones.producto;
    if (producto !== 'quincenal' && producto !== 'respaldado') {
      throw new RangeError('producto: se esperaba "quincenal" o "respaldado", llegó ' + describir(producto));
    }
    var pendiente = opciones.cuponPendiente == null ? Infinity : opciones.cuponPendiente;
    if (pendiente !== Infinity) numeroFinito(pendiente, 'cuponPendiente');
    /* 26-sep-2026 — LA MORA VA APARTE, Y ES TODA DE LA EMPRESA. Decisión de Joan
       del 23-sep: la garantía sale del COSTO PACTADO y la mora es una sanción, no
       un precio. Hasta hoy cada pantalla le pasaba a esta función costo+mora en
       un solo número y la mora salía repartida 80/20 como si fuera costo — el
       cobro prometía garantía que después no se acreditaba, y los tableros de
       Joan contaban como garantía del socio plata que era suya.
       Ahora la regla vive AQUÍ, una vez: `mora` no toca la garantía ni el cupón y
       entra entera a `operativo`. Quien llama pasa los dos pedazos por separado. */
    var mora = opciones.mora == null ? 0 : Math.round(numeroNoNegativo(opciones.mora, 'mora'));

    var garantia = producto === 'respaldado'
      ? acumularGarantiaRespaldada(total, aTiempo)
      : acumularGarantia(total, aTiempo);
    /* La excepción, también aquí: la mora de un crédito pedido antes del
       27-sep sigue dejando garantía (`opciones.fechaDelCredito`). Sale de la
       mora, no del costo. */
    var garantiaMora = mora > 0 ? garantiaDeMoraPagada(mora, opciones.fechaDelCredito, producto) : 0;

    /* El 15% se deja de cobrar cuando ese socio ya devolvió todo su cupón. Lo
       que sobra de ese 15% NO desaparece: pasa a ganancia, y va aparte en
       `ganancia_cupon` para que el Panel pueda decir de dónde salió. */
    var nominal = Math.round(total * REPARTO_COSTO.cupon);
    var cupon = Math.min(nominal, Math.max(0, pendiente));
    /* Operativo absorbe TODO el redondeo, para que los tres pedazos sumen el
       costo exacto siempre — con costos feos (1, 7, 13, 99, 101) y en los dos
       casos de puntualidad. */
    var operativo = total - garantia - cupon;
    if (operativo < 0) { cupon = Math.max(0, cupon + operativo); operativo = total - garantia - cupon; }
    if (operativo < 0) operativo = 0;

    return {
      // `total` es TODA la plata que entró: costo más mora. Los tres pedazos de
      // abajo siguen sumándolo exacto.
      total: total + mora,
      garantia_socio: garantia + garantiaMora,
      amortiza_cupon: cupon,
      operativo: operativo + mora - garantiaMora,
      mora: mora,
      // Cuánto de `garantia_socio` salió de la mora: solo en créditos pedidos antes del 27-sep.
      garantia_mora: garantiaMora,
      // Cuánto habría ido al cupón si quedara algo por recuperar, y cuánto de
      // ese pedazo ya es ganancia porque no quedaba. `operativo` los contiene.
      cupon_nominal: nominal,
      ganancia_cupon: Math.min(Math.max(0, nominal - cupon), operativo)
    };
  }

  /**
   * EL CUPÓN AMORTIZADO Y LA GANANCIA LIBRE — 5-ago-2026, contabilidad del Panel.
   *
   * Recorre los costos que un socio YA PAGÓ, en orden, y va descontando el 15%
   * de cada uno del cupón que la plataforma le regaló. Contesta las tres
   * preguntas del Panel: cuánto queda por recuperar, cuánto ya se recuperó y
   * cuánto de lo cobrado es ganancia libre.
   *
   * SE DERIVA, NO SE GUARDA, y es la misma decisión que ya se tomó con el nivel
   * (que es un máximo histórico derivado) y con el costo del ciclo (que se
   * reconstruye del historial): un contador guardado se desincroniza el día que
   * Joan edita un pago, y desde ahí miente para siempre sin que nadie lo note.
   * Acá se vuelve a sumar desde los hechos cada vez que se pregunta.
   *
   * EL ORDEN IMPORTA y por eso la lista se recibe ya ordenada: el 15% del
   * crédito 13 se parte en dos —una parte termina de saldar el cupón y el resto
   * ya es ganancia—, y eso solo se sabe habiendo pasado por los 12 anteriores.
   *
   * @param {Array} costos  [{monto, aTiempo, producto, fecha, tipo}] cronológico.
   *                        `monto` es el costo COBRADO (sin capital).
   * @param {object} [opciones] {cuponPrestado} lo que la plataforma le regaló;
   *                            por defecto CUPON_KYC_MAXIMO.
   */
  function amortizarCupon(costos, opciones) {
    opciones = opciones || {};
    if (costos != null && !Array.isArray(costos)) {
      throw new TypeError('costos: se esperaba una lista, llegó ' + describir(costos));
    }
    var prestado = numeroNoNegativo(
      opciones.cuponPrestado == null ? CUPON_KYC_MAXIMO : opciones.cuponPrestado, 'cuponPrestado');

    var pendiente = prestado, movimientos = [], saldadoEn = null;
    var cobrado = 0, garantia = 0, recuperado = 0, operativo = 0, gananciaCupon = 0;

    (costos || []).forEach(function (c, i) {
      if (!c || typeof c !== 'object') {
        throw new TypeError('costos[' + i + ']: se esperaba un objeto {monto, aTiempo}');
      }
      /* Los movimientos de mora llegan etiquetados (`tipo: 'recargo_mora'`,
         puente.movimientosCobradosCredito): entran enteros a operativo, sin
         garantía ni cupón. Sin esto los tableros de Joan contaban el 80% de su
         mora como garantía del socio y le subestimaban la ganancia. */
      var esMora = c.tipo === 'recargo_mora';
      var monto = c.monto == null ? 0 : c.monto;
      var r = repartirCosto(esMora ? 0 : monto, {
        aTiempo: c.aTiempo !== false,
        producto: c.producto == null ? 'quincenal' : c.producto,
        cuponPendiente: pendiente,
        mora: esMora ? monto : 0,
        fechaDelCredito: c.fechaDelCredito
      });
      pendiente = Math.max(0, pendiente - r.amortiza_cupon);
      cobrado += r.total;
      garantia += r.garantia_socio;
      recuperado += r.amortiza_cupon;
      operativo += r.operativo;
      gananciaCupon += r.ganancia_cupon;
      if (saldadoEn === null && pendiente === 0) saldadoEn = i;
      movimientos.push({
        indice: i,
        fecha: c.fecha == null ? null : c.fecha,
        tipo: c.tipo == null ? null : c.tipo,
        producto: c.producto == null ? 'quincenal' : c.producto,
        monto: r.total,
        garantia_socio: r.garantia_socio,
        amortiza_cupon: r.amortiza_cupon,
        operativo: r.operativo,
        ganancia_cupon: r.ganancia_cupon,
        cupon_pendiente_despues: pendiente
      });
    });

    return {
      cupon_prestado: prestado,
      cupon_recuperado: recuperado,
      cupon_pendiente: pendiente,
      saldado: pendiente === 0,
      // En qué movimiento quedó saldado (0-based), o null si todavía no.
      saldado_en: saldadoEn,
      cobrado: cobrado,
      garantia_socio: garantia,
      operativo: operativo,
      /* Lo cobrado que ya no es ni garantía del socio ni recuperación de
         capital: es ganancia libre. `operativo` la contiene entera —el 15% que
         se liberó cae ahí— y `ganancia_cupon` dice cuánto de ella viene de ese
         15%, que es el número que Joan pidió ver. */
      ganancia_libre: operativo,
      ganancia_cupon: gananciaCupon,
      // Lo que todavía está en riesgo: el cupón que no se ha recuperado.
      expuesto: pendiente,
      movimientos: movimientos
    };
  }

  /**
   * Los dos productos, lado a lado, por el mismo monto.
   *
   * Es la única fuente de la pieza de comparación de la UI: los dos lados y las
   * dos frases salen de acá, para que no se puedan desincronizar nunca.
   *
   * EL HORIZONTE ES UNO SOLO. Comparar los 64.800 del quincenal contra los
   * 97.200 del respaldado sería comparar quince días contra seis meses. El
   * quincenal cuesta 20% CADA CORTE; para tener la plata los mismos meses hay
   * que renovarlo en cada corte, y ahí el respaldado es mucho más barato. Por
   * eso el bloque `quincenal` trae DOS juegos de números:
   *   - los de una vuelta (`costo`, `garantia_que_deja`, `cupo_despues`), que
   *     son los del producto en sí y sirven para el detalle de cada lado;
   *   - los `*_en_el_plazo`, que son los ÚNICOS comparables contra el
   *     respaldado y los que la UI pone arriba, en grande, de los dos lados.
   * `diferencias` es todo del mismo horizonte: si un número de ahí se leyera
   * contra una cifra de una sola vuelta, la pantalla diría lo contrario de lo
   * que dice el veredicto. Eso ya pasó una vez.
   */
  function compararProductos(capital, plazoMeses, entrada, opciones) {
    opciones = opciones || {};
    var n = plazoRespaldadoValido(plazoMeses);
    var d = desglosarGarantia(entrada);
    var nivel = normalizarNivel(opciones.nivelSocio || 'hierro', 'opciones.nivelSocio');

    // 1-dic-2026: al precio que le toca (opciones.tasa), el de la calculadora.
    var q = simularCredito(capital, d.base_cupo, {
      nivelSocio: nivel, fechaDesembolso: opciones.fechaDesembolso, tasa: opciones.tasa
    });
    var r = simularPrestamoRespaldado(capital, n, entrada, opciones);

    /* Renovarlo corte a corte: se suma vuelta por vuelta, no se recalcula
       sobre el total, porque cada vuelta es un crédito y redondea lo suyo. */
    var cortes = CORTES_POR_MES * n;
    var costoEnElPlazo = q.costo * cortes;
    var garantiaEnElPlazo = q.garantia_que_deja * cortes;
    var costoUltimo = q.costo;
    /* 1-dic-2026 (revisión) — Y CADA VUELTA AL PRECIO DE ESE MOMENTO, con
       `precioPorNivel: true` (como proyectarCrecimiento). Cada vuelta es un
       crédito nuevo, y una clienta que cruza a Plata a mitad de camino paga
       desde ahí el precio de Plata y suma menos garantía por crédito: a una de
       Bronce con $790.000, con $300.000 a 3 meses, se le prometían $288.000 de
       garantía donde el motor da $228.000. La primera vuelta es la de la
       calculadora (`opciones.tasa`); las demás, al día, porque renovar en cada
       corte es pagar en fecha. El nivel sale de la garantía TOTAL
       (`garantiaTotal`, por defecto la base del cupo). Sin la opción, el precio
       de hoy en todo el plazo, como siempre. */
    if (opciones.precioPorNivel === true) {
      var total = (opciones.garantiaTotal == null ? d.base_cupo
        : numeroNoNegativo(opciones.garantiaTotal, 'opciones.garantiaTotal')) + q.garantia_que_deja;
      costoEnElPlazo = q.costo;
      garantiaEnElPlazo = q.garantia_que_deja;
      for (var i = 2; i <= cortes; i++) {
        var t = tasaDelNivel(nivelPorGarantia(total), true);
        var gana = garantiaQueDejaUnCredito(q.capital, true, t);
        costoUltimo = calcularCosto(q.capital, t);
        costoEnElPlazo += costoUltimo;
        garantiaEnElPlazo += gana;
        total += gana;
      }
    }

    var difCosto = costoEnElPlazo - r.costo_total;
    var difGarantia = garantiaEnElPlazo - r.garantia_que_deja;
    var masBarato = difCosto > 0 ? 'respaldado' : (difCosto < 0 ? 'quincenal' : 'igual');

    return {
      capital: q.capital,
      plazo_meses: n,
      quincenal: {
        costo: q.costo,
        total_a_pagar: q.total_a_pagar,
        garantia_que_deja: q.garantia_que_deja,
        cupo_despues: q.cupo_despues,
        dentro_del_cupo: q.dentro_del_cupo,
        fecha_corte: q.fecha_corte,
        plazo_texto: 'hasta el corte',
        // Renovándolo en cada corte hasta cubrir los mismos n meses.
        cortes_en_el_plazo: cortes,
        // El de la última vuelta: distinto de `costo` si cruza a Plata en el camino.
        costo_ultimo_corte: costoUltimo,
        costo_en_el_plazo: costoEnElPlazo,
        garantia_en_el_plazo: garantiaEnElPlazo,
        cupo_en_el_plazo: calcularCupo(d.base_cupo + garantiaEnElPlazo, nivel)
      },
      respaldado: {
        costo_total: r.costo_total,
        total_a_pagar: r.total_a_pagar,
        cuota_tipica: r.cuota_tipica,
        garantia_que_deja: r.garantia_que_deja,
        cupo_despues: r.cupo_despues,
        dentro_del_respaldo: r.dentro_del_respaldo,
        ultima_fecha: r.ultima_fecha,
        plazo_texto: n + (n === 1 ? ' mes' : ' meses')
      },
      // Todo esto es del mismo horizonte: los n meses. Ni un número de acá
      // sale de una sola vuelta del quincenal.
      diferencias: {
        costo_extra_quincenal: difCosto,
        garantia_extra_quincenal: difGarantia,
        veces_mas_garantia: r.garantia_que_deja > 0
          ? Math.round(garantiaEnElPlazo / r.garantia_que_deja * 10) / 10 : 0,
        cual_es_mas_barato: masBarato,
        cual_hace_crecer_mas: difGarantia > 0 ? 'quincenal' : (difGarantia < 0 ? 'respaldado' : 'igual')
      }
    };
  }

  /* ------------------------------------------------- códigos de invitación */
  /* Nadie crea cuenta solo: Joan manda un código y sin ese código no se entra.
     Un código sirve para UNA persona. Acá vive solo la FORMA del código —
     generarlo, limpiarlo y verificar el dígito de control—. Si existe y si ya
     se usó lo sabe el Panel o la nube, nunca el motor. */

  var CONFUSABLES_CODIGO = { I: '1', L: '1', O: '0', U: 'V' };

  // El 8º carácter: suma ponderada de los 7 primeros, módulo 32. Con esto un
  // código mal dictado por WhatsApp se cae en el celular del socio y no le
  // hace perder el tiempo a Joan buscándolo en una lista.
  function digitoControlCodigo(cuerpo) {
    var suma = 0;
    for (var i = 0; i < LARGO_CODIGO - 1; i++) {
      suma += ALFABETO_CODIGO.indexOf(cuerpo.charAt(i)) * (i + 1);
    }
    return ALFABETO_CODIGO.charAt(suma % ALFABETO_CODIGO.length);
  }

  function formatearCodigo(cuerpo) {
    return PREFIJO_CODIGO + '-' + cuerpo.slice(0, 4) + '-' + cuerpo.slice(4, LARGO_CODIGO);
  }

  /**
   * @param {function} [azar] función sin argumentos que devuelve [0,1).
   *        El Panel le pasa una basada en crypto.getRandomValues; el motor no
   *        depende de crypto para poder correr en node pelado.
   */
  function generarCodigoInvitacion(azar) {
    var f = typeof azar === 'function' ? azar : Math.random;
    var cuerpo = '';
    for (var i = 0; i < LARGO_CODIGO - 1; i++) {
      var x = f();
      if (!esNumero(x) || x < 0 || x >= 1) {
        throw new RangeError('azar: se esperaba un número en [0,1), llegó ' + describir(x));
      }
      cuerpo += ALFABETO_CODIGO.charAt(Math.floor(x * ALFABETO_CODIGO.length));
    }
    return formatearCodigo(cuerpo + digitoControlCodigo(cuerpo));
  }

  /**
   * Limpia lo que el socio tecleó y lo devuelve como 'TG-XXXX-XXXX', o null si
   * no quedan 8 caracteres. Perdona guiones, espacios, minúsculas, el prefijo
   * escrito o no, y los confusables que la gente igual va a teclear.
   */
  function normalizarCodigoInvitacion(texto) {
    if (typeof texto !== 'string') return null;
    var t = texto.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (t.indexOf(PREFIJO_CODIGO) === 0 && t.length > LARGO_CODIGO) {
      t = t.slice(PREFIJO_CODIGO.length);
    }
    var cuerpo = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i);
      if (Object.prototype.hasOwnProperty.call(CONFUSABLES_CODIGO, c)) c = CONFUSABLES_CODIGO[c];
      if (ALFABETO_CODIGO.indexOf(c) !== -1) cuerpo += c;
    }
    if (cuerpo.length !== LARGO_CODIGO) return null;
    return formatearCodigo(cuerpo);
  }

  /** Formato + dígito de control. NO dice si el código existe ni si ya se usó. */
  function codigoInvitacionValido(texto) {
    var n = normalizarCodigoInvitacion(texto);
    if (!n) return false;
    // Los cortes salen del largo del prefijo, no de números a mano: 'QNC' medía
    // 3 y 'TG' mide 2, y con los índices fijos el código quedaba corrido.
    var p = PREFIJO_CODIGO.length + 1;                       // saltar 'TG-'
    var cuerpo = n.slice(p, p + 4) + n.slice(p + 5, p + 9);  // y el guión del medio
    return digitoControlCodigo(cuerpo) === cuerpo.charAt(LARGO_CODIGO - 1);
  }

  /* ------------------------------------------- código de acceso del socio ---
   * 10-ago-2026. La llave con la que el cliente entra a SU cuenta. No confundir
   * con el de invitación de arriba: aquel sirve una vez para entrar al club,
   * este es de por vida y es lo que reemplaza a "los últimos 4 del celular".
   *
   * POR QUÉ REEMPLAZA A LOS 4 DÍGITOS. Los últimos 4 del celular son un secreto
   * que el cliente le da a cualquiera que se los pida, y que está escrito en
   * media docena de grupos de WhatsApp. Cualquiera con la cédula ajena —que en
   * Colombia está en cada factura— y esos cuatro números veía la dirección de la
   * casa, el teléfono y la foto de la cédula de otra persona.
   *
   * Y POR QUÉ NO SIRVE EL CL-0001 QUE YA EXISTÍA: ese es el número de orden del
   * cliente con ceros adelante (codCliente, en el puente). Es la lista de
   * llegada. Como contraseña se adivina contando.
   *
   * CINCO CARACTERES, PEDIDO DE JOAN, Y LA CUENTA QUE LO SOSTIENE.
   * Alfabeto Crockford-32 sin confundibles (no van I, L, O ni U): 32^5 =
   * 33.554.432 combinaciones. El freno de la nube deja 8 intentos cada 15
   * minutos por cédula, o sea 768 al día: probarlas todas son 120 años, y la
   * mitad, 60. Contra un cliente concreto y elegido a dedo, eso alcanza.
   *
   * Con cinco dígitos DECIMALES —que es lo que suena al decir "5 dígitos"— serían
   * 100.000, y el mismo freno las agota en 130 días. Por eso son cinco
   * CARACTERES y no cinco números: se teclean igual de rápido y son 335 veces
   * más difíciles de adivinar.
   *
   * Y POR QUÉ NO LLEVA DÍGITO DE VERIFICACIÓN, que el de invitación sí lleva:
   * con solo cinco, gastar uno en verificar deja 32^4 = 1.048.576, treinta y dos
   * veces menos, y el freno las agota en tres años. No vale ese precio. Lo que
   * el dígito de control compraba —que un código mal dictado se caiga en el
   * celular y no gaste intento— lo compran igual, y gratis, otras dos cosas que
   * ya están: el mapa de confundibles de arriba (la O que en realidad es cero,
   * la I que es uno) y que normalizarCodigoAcceso devuelva null si no quedan
   * exactamente cinco. Un carácter cambiado por otro del mismo alfabeto sí pasa
   * a ser un intento, y eso es lo que se aceptó a cambio.
   *
   * VA SIN PREFIJO Y SIN GUIONES. Joan pidió sencillo: 'K7QP3' se dicta de un
   * tirón y se copia de un WhatsApp sin pensar. Aun así normalizarCodigoAcceso
   * perdona minúsculas, espacios y guiones, porque la gente los va a poner. */

  var LARGO_CODIGO_ACCESO = 5;

  /**
   * Un código nuevo. NO comprueba que no exista ya: eso lo sabe el Panel, que es
   * el que tiene la lista (nuevoCodigoAccesoUnico, en crm.html).
   *
   * @param {function} [azar] función sin argumentos que devuelve [0,1). El Panel
   *        le pasa una basada en crypto.getRandomValues. El motor no depende de
   *        crypto para poder correr en node pelado — pero un código de acceso
   *        hecho con Math.random es adivinable si alguien conoce la semilla, así
   *        que quien lo llame en serio le pasa la buena.
   */
  function generarCodigoAcceso(azar) {
    var f = typeof azar === 'function' ? azar : Math.random;
    var cuerpo = '';
    for (var i = 0; i < LARGO_CODIGO_ACCESO; i++) {
      var x = f();
      if (!esNumero(x) || x < 0 || x >= 1) {
        throw new RangeError('azar: se esperaba un número en [0,1), llegó ' + describir(x));
      }
      cuerpo += ALFABETO_CODIGO.charAt(Math.floor(x * ALFABETO_CODIGO.length));
    }
    return cuerpo;
  }

  /**
   * Endereza lo que el cliente tecleó, SIN exigirle largo: mayúsculas, fuera lo
   * que no es del alfabeto, y los confundibles a su verdadero carácter (la O que
   * en realidad es cero, la I y la L que son uno, la U que es V).
   *
   * Existe aparte de normalizarCodigoAcceso porque el campo de la app lo llama en
   * cada tecla, cuando todavía no hay cinco caracteres. Escrito dos veces —una
   * acá y otra en la pantalla— sería otra pareja de copias que se separan el día
   * que alguien toque una: es el defecto que este proyecto lleva semanas
   * quitándose, y en un código de entrada significaría que la app acepta algo que
   * el Panel no reconoce.
   */
  function limpiarCodigoAcceso(texto) {
    if (typeof texto !== 'string') return '';
    var t = texto.toUpperCase();
    var cuerpo = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i);
      if (Object.prototype.hasOwnProperty.call(CONFUSABLES_CODIGO, c)) c = CONFUSABLES_CODIGO[c];
      if (ALFABETO_CODIGO.indexOf(c) !== -1) cuerpo += c;
    }
    return cuerpo;
  }

  /**
   * El código completo, o null. Cinco caracteres exactos: ni cuatro ni seis.
   * Perdona minúsculas, espacios, guiones y los confundibles.
   */
  function normalizarCodigoAcceso(texto) {
    var cuerpo = limpiarCodigoAcceso(texto);
    return cuerpo.length === LARGO_CODIGO_ACCESO ? cuerpo : null;
  }

  /** Solo la FORMA. No dice si el código es de alguien: eso lo sabe el Panel. */
  function codigoAccesoValido(texto) {
    return normalizarCodigoAcceso(texto) !== null;
  }

  /* ----------------------------------------------------------- exports */

  return {
    // Fase 2 — las seis del documento (§12)
    calcularFechaCorte: calcularFechaCorte,
    calcularTasa: calcularTasa,
    calcularCosto: calcularCosto,
    calcularCupo: calcularCupo,
    acumularGarantia: acumularGarantia,
    garantiaDeMoraPagada: garantiaDeMoraPagada,
    nivelPorGarantia: nivelPorGarantia,
    TRAMOS_NIVEL: TRAMOS_NIVEL,
    nombreNivel: nombreNivel,
    aplicarProrroga: aplicarProrroga,

    // §8 — lo que el Panel PREGUNTA en vez de calcular (4-ago-2026)
    liquidarProrroga: liquidarProrroga,
    fechaCorteProrroga: fechaCorteProrroga,
    prorrogasPermitidas: prorrogasPermitidas,
    cuentaComoPuntual: cuentaComoPuntual,
    cuentaComoPuntualParaGarantia: cuentaComoPuntualParaGarantia,

    // Mora: 1% diario (cambio 26-jul-2026) y tramos del §9
    liquidarCredito: liquidarCredito,
    recargoPorMora: recargoPorMora,
    // El recargo ya causado no se recalcula cuando entra un abono a capital
    recargoPorMoraDesde: recargoPorMoraDesde,
    diasDeMora: diasDeMora,
    tramoDeMora: tramoDeMora,

    // La mora no castiga (cambio 27-jul-2026)
    puedeSolicitar: puedeSolicitar,
    evaluarCastigo: evaluarCastigo,

    // §3 nuevo: garantía que se gana entregando datos, y por referidos
    garantiaPorDatos: garantiaPorDatos,
    garantiaPorReferidos: garantiaPorReferidos,
    /* 25-nov-2026 — el cupo del código de invitación y lo que se le paga a quien
       invita (27-nov; antes era un descuento). */
    cuponConCodigo: cuponConCodigo,
    loQueSubenLosDatos: loQueSubenLosDatos,
    cuponPorInvitado: cuponPorInvitado,
    /* 27-nov-2026 — el anfitrión: el lunes en que Joan le paga a quien invitó. */
    diaDePagoInvitar: diaDePagoInvitar,
    /* El tope de los referidos (6-ago-2026): lo que valen vs. lo que se acredita.
       Firma nueva desde la tarde del 6-ago: (ganada, config). Ya no recibe el
       cupón, porque los referidos dejaron de compartir techo con él. */
    topeGarantiaPorReferidos: topeGarantiaPorReferidos,
    partesDeGarantia: partesDeGarantia,
    garantiaTotal: garantiaTotal,
    reglasResumen: reglasResumen,

    // Calculadora y proyecciones
    simularCredito: simularCredito,
    proyectarCrecimiento: proyectarCrecimiento,
    proyeccionNiveles: proyeccionNiveles,
    garantiaNecesariaPara: garantiaNecesariaPara,
    // La escalera del 15%, en un solo redondeo (5-ago-2026)
    garantiaQueDejaUnCredito: garantiaQueDejaUnCredito,
    // El freno por ingreso, APAGADO por defecto (5-ago-2026)
    cupoPorIngreso: cupoPorIngreso,
    frenarPorIngreso: frenarPorIngreso,

    // Auxiliares que usan las anteriores (y que la UI va a necesitar)
    detalleFechaCorte: detalleFechaCorte,
    cortesSiguientes: cortesSiguientes,
    cortesNominalesDelMes: cortesNominalesDelMes,
    construirPlanDePagos: construirPlanDePagos,
    // El crédito a cuotas pactado al desembolsar (16-oct-2026)
    construirPlanACuotas: construirPlanACuotas,

    // Calendario
    festivosDelAnio: festivosDelAnio,
    esFestivo: esFestivo,
    esDiaHabilDeCorte: esDiaHabilDeCorte,
    siguienteDiaHabilDeCorte: siguienteDiaHabilDeCorte,
    pascua: pascua,

    // Utilidades de fecha (sin trampa de UTC)
    aFechaLocal: aFechaLocal,
    iso: iso,
    diasEntre: diasEntre,
    sumarDias: sumarDias,

    // Constantes de negocio, para que la UI no las repita a mano
    /* La fecha de las reglas viaja para que la app la pueda mostrar: es lo que
       distingue este motor de una copia vieja que se ve igual (6-ago-2026). */
    REGLAS_VIGENTES_DESDE: REGLAS_VIGENTES_DESDE,
    NIVELES: NIVELES,
    TASA_CREDITO: TASA_CREDITO,
    TASA_CREDITO_MAXIMA: TASA_CREDITO_MAXIMA,
    /* Lo que abre el nivel (1-dic-2026): el precio de Plata y el tope de
       créditos a la vez, con la fecha desde la que rige el tope. */
    TASA_PLATA: TASA_PLATA,
    NIVEL_PRECIO_PLATA: NIVEL_PRECIO_PLATA,
    NIVEL_DOS_CREDITOS: NIVEL_DOS_CREDITOS,
    FECHA_TOPE_CREDITOS: FECHA_TOPE_CREDITOS,
    tasaDelNivel: tasaDelNivel,
    creditosALaVez: creditosALaVez,
    topeDeCreditosRige: topeDeCreditosRige,
    puedePedirOtro: puedePedirOtro,
    ejemploPrecioPlata: ejemploPrecioPlata,
    fechaEnLetras: fechaEnLetras,
    POLITICA_NUEVOS_DEF: POLITICA_NUEVOS_DEF,
    contrapropuestaNuevo: contrapropuestaNuevo,
    DATOS_KYC: DATOS_KYC,
    CUPON_KYC_MAXIMO: CUPON_KYC_MAXIMO,
    GARANTIA_POR_REFERIDO: GARANTIA_POR_REFERIDO,
    CUPO_POR_CODIGO: CUPO_POR_CODIGO,
    CUPON_POR_INVITADO: CUPON_POR_INVITADO,
    /* El tope de los referidos —hasta la garantía ganada—, para que Joan lo pueda
       mover desde un solo lugar (6-ago-2026). Se pasa por entrada.tope_referidos. */
    TOPE_REFERIDOS: TOPE_REFERIDOS,
    CUPO_MAXIMO: CUPO_MAXIMO,
    MONTO_MINIMO: MONTO_MINIMO,
    MONTO_MAXIMO_CALCULADORA: MONTO_MAXIMO_CALCULADORA,
    /* FACTOR_CUPO NO SE EXPORTA MÁS (5-ago-2026): el cupo es la garantía uno a
       uno y ese factor ya no existe. Si una pantalla lo lee va a leer undefined,
       que es infinitamente mejor que seguir pintando "×2 tu garantía". */
    PRORROGAS_POR_NIVEL: PRORROGAS_POR_NIVEL,
    TOPE_DURO_PRORROGAS: TOPE_DURO_PRORROGAS,
    FACTOR_GARANTIA: FACTOR_GARANTIA,
    FACTOR_GARANTIA_MORA: FACTOR_GARANTIA_MORA,
    FECHA_MORA_SIN_GARANTIA: FECHA_MORA_SIN_GARANTIA,
    FACTOR_GARANTIA_MORA_VIEJA: FACTOR_GARANTIA_MORA_VIEJA,
    DIAS_VENTANA_MINIMA: DIAS_VENTANA_MINIMA,
    CUOTAS_PLAN_DE_PAGOS: CUOTAS_PLAN_DE_PAGOS,
    TASA_PLAN_DE_PAGOS: TASA_PLAN_DE_PAGOS,
    CUOTAS_ALTA_MIN: CUOTAS_ALTA_MIN,
    CUOTAS_ALTA_MAX: CUOTAS_ALTA_MAX,
    DIAS_ALTA_MAX: DIAS_ALTA_MAX,
    TASA_MORA_DIARIA: TASA_MORA_DIARIA,
    DIAS_CASTIGO: DIAS_CASTIGO,
    TRAMOS_MORA: TRAMOS_MORA,
    ESTADOS_SIN_PRORROGA: ESTADOS_SIN_PRORROGA,

    // Producto 2 y contabilidad interna (2-ago-2026)
    desglosarGarantia: desglosarGarantia,
    maximoRespaldado: maximoRespaldado,
    cupoQuincenal: cupoQuincenal,
    acumularGarantiaRespaldada: acumularGarantiaRespaldada,
    calendarioRespaldado: calendarioRespaldado,
    opcionesDeArranque: opcionesDeArranque,
    simularPrestamoRespaldado: simularPrestamoRespaldado,
    liquidarCuotaRespaldada: liquidarCuotaRespaldada,
    repartirCosto: repartirCosto,
    // El cupón amortizado y la ganancia libre, DERIVADOS (5-ago-2026)
    amortizarCupon: amortizarCupon,
    compararProductos: compararProductos,
    generarCodigoInvitacion: generarCodigoInvitacion,
    normalizarCodigoInvitacion: normalizarCodigoInvitacion,
    codigoInvitacionValido: codigoInvitacionValido,
    /* El código con el que el cliente entra a su cuenta (10-ago-2026). Es la
       llave: el Panel la genera, la app la pide y la nube guarda su huella. */
    generarCodigoAcceso: generarCodigoAcceso,
    limpiarCodigoAcceso: limpiarCodigoAcceso,
    normalizarCodigoAcceso: normalizarCodigoAcceso,
    codigoAccesoValido: codigoAccesoValido,
    LARGO_CODIGO_ACCESO: LARGO_CODIGO_ACCESO,
    TASA_RESPALDADO_MENSUAL: TASA_RESPALDADO_MENSUAL,
    MONTO_MINIMO_RESPALDADO: MONTO_MINIMO_RESPALDADO,
    PLAZO_RESPALDADO_MIN: PLAZO_RESPALDADO_MIN,
    PLAZO_RESPALDADO_MAX: PLAZO_RESPALDADO_MAX,
    FACTOR_GARANTIA_RESPALDADO: FACTOR_GARANTIA_RESPALDADO,
    FACTOR_GARANTIA_RESPALDADO_MORA: FACTOR_GARANTIA_RESPALDADO_MORA,
    CORTES_POR_MES: CORTES_POR_MES,
    REPARTO_COSTO: REPARTO_COSTO,
    FRENO_INGRESO: FRENO_INGRESO,
    ALFABETO_CODIGO: ALFABETO_CODIGO,
    LARGO_CODIGO: LARGO_CODIGO,
    PREFIJO_CODIGO: PREFIJO_CODIGO
  };
});
