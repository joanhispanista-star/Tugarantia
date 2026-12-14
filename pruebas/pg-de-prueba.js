'use strict';
/* ============================================================================
 * EL POSTGRESQL DE UNA PRUEBA ARRANCA EN UN PUERTO QUE SÍ ABRE — 14-dic-2026
 *
 * Cada prueba que necesita una base de verdad levanta la suya, desechable, en
 * un puerto al azar de su propio rango (así pueden correr varias a la vez).
 * Hasta hoy tenía dos defectos, y los dos se veían igual: el `before` del
 * archivo fallaba y TODAS sus pruebas salían «test did not finish before its
 * parent and was cancelled», sin que nada estuviera mal.
 *
 * 1. LOS RANGOS ESTABAN DONDE WINDOWS APARTA PUERTOS. Todos caían entre 54200
 *    y 60879, dentro del rango «dinámico» de Windows (49152-65535). De ahí
 *    Windows aparta bloques de cien para sus redes virtuales, y los MUEVE: el
 *    14-dic-2026 por la mañana eran unos (54484-54583, 56320-56419,
 *    58619-58718…) y por la tarde otros (58209-58308, de 58433 a 59032 de
 *    corrido, 59133-59332). Se ven con
 *        netsh interface ipv4 show excludedportrange protocol=tcp
 *    Un puerto apartado no abre (EACCES), y PostgreSQL no arranca. Ese día,
 *    de 955 puertos sondeados entre 54200 y 60879 no abrían 129; entre 24200
 *    y 30879 no abría 1 (y era de otro programa).
 *    → Los rangos van POR DEBAJO de 32768: fuera del rango dinámico de
 *      Windows y del de Linux (32768-60999). Cada prueba conserva el suyo,
 *      30000 más abajo.
 *
 * 2. SE INTENTABA UNA SOLA VEZ. Un puerto ocupado por otro programa, o por
 *    otra prueba cuyo rango se cruza, tumbaba el archivo entero.
 *    → Si el puerto no abre, se prueba con otro del mismo rango.
 *
 * La prueba le pasa lo mismo que ya hacía (su `pg_ctl … -w start`) y recibe el
 * puerto con el que arrancó. pruebas/pg-de-prueba.test.js vigila esto, y que
 * ninguna prueba vuelva a arrancar su PostgreSQL por fuera de aquí.
 * ==========================================================================*/

const INTENTOS = 6;
/* Por encima de esto están los puertos que el sistema reparte y aparta por su cuenta. */
const TECHO = 32768;

/**
 * Arranca en un puerto al azar de [desde, desde + cuantos). Si `arrancar(puerto)` lanza, ese puerto no
 * sirvió y se prueba con otro distinto, hasta INTENTOS veces.
 *   desde, cuantos  el rango de la prueba (cada una tiene el suyo), entero y por debajo de 32768
 *   arrancar        lo que la prueba hacía: recibe el puerto y lanza si PostgreSQL no arrancó
 *   registro        dónde queda el registro de PostgreSQL, para decirlo si todos fallan
 * Devuelve el puerto con el que arrancó.
 */
function arrancarEnUnPuerto(desde, cuantos, arrancar, registro) {
  if (!(Number.isInteger(desde) && Number.isInteger(cuantos) && cuantos > 0 && desde >= 1024)) {
    throw new Error('arrancarEnUnPuerto: el rango no sirve (' + desde + ', ' + cuantos + ')');
  }
  if (desde + cuantos > TECHO) {
    throw new Error('arrancarEnUnPuerto: el rango ' + desde + '-' + (desde + cuantos - 1) + ' pasa de ' + TECHO +
      '. Por encima están los puertos que Windows y Linux reparten y apartan solos: ahí una prueba falla un día sí y otro no.');
  }
  /* Solo para probar el reintento de verdad: obliga a que el PRIMER intento sea este puerto (uno que no abra). */
  const forzado = Number(process.env.TG_PG_PRIMER_PUERTO) || 0;
  const probados = [];
  let ultimo = null;
  while (probados.length < Math.min(INTENTOS, cuantos + (forzado ? 1 : 0))) {
    const puerto = (!probados.length && forzado) ? forzado : desde + Math.floor(Math.random() * cuantos);
    if (probados.includes(puerto)) continue;
    probados.push(puerto);
    try { arrancar(puerto); return puerto; } catch (e) { ultimo = e; }
  }
  throw new Error('PostgreSQL no arrancó en ' + probados.length + ' puertos distintos (' + probados.join(', ') + '). ' +
    (registro ? 'Su registro: ' + registro + '. ' : '') + 'El último intento dijo: ' + String((ultimo && ultimo.message) || ultimo).split('\n')[0]);
}

module.exports = { arrancarEnUnPuerto, INTENTOS, TECHO };
