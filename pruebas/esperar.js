/* ===========================================================================
 * ESPERAR A QUE LA PANTALLA TERMINE
 * 15-sep-2026.
 *
 * Por qué existe: dieciocho pruebas de este repositorio esperaban así —
 *
 *     return new Promise(r => setImmediate(r)).then(() => { ... })
 *
 * — es decir, UN solo tic. Alcanza cuando la pantalla resuelve su fetch en un
 * `.then()` y pinta. No alcanza si la cadena tiene un salto más, y entonces la
 * prueba falla A VECES: verde catorce corridas seguidas y roja la quince.
 *
 * Eso pasó hoy, y una prueba intermitente es peor que ninguna — enseña a mirar
 * el rojo y encogerse de hombros. Ya hubo otra hoy (el rayo) que sí escondía un
 * defecto real, y se habría perdido entre los falsos.
 *
 * `asentar()` drena varios tics en vez de uno. `hasta()` es mejor todavía:
 * espera a que la CONDICIÓN se cumpla y devuelve en cuanto pase, así que no
 * alarga las pruebas que ya iban rápido.
 *
 * 21-dic-2026 — Y `hastaQue()`, PARA LO QUE NO DEPENDE SOLO DE PROMESAS.
 * El tope de `hasta()` son VUELTAS, no tiempo: `hasta(cond, 2000)` se lee
 * «hasta dos segundos» y son dos mil vueltas de setImmediate, que en el
 * computador de Joan duran entre 6 y 24 milisegundos (medido). Alcanza si lo
 * que se espera es una cadena de promesas. No alcanza si por el camino hay
 * trabajo que Node hace en OTRO hilo —la huella SHA-256 de crypto.subtle, leer
 * un archivo, comprimir— o un reloj: eso vuelve cuando el sistema le da turno,
 * y en una máquina cargada pueden ser más milisegundos que los que duran las
 * vueltas. Así salió roja en GitHub, el 18-dic, una prueba del fondo de
 * pensiones que aquí pasó 220 veces de 220: esperaba tres huellas seguidas
 * (con 5 ms por huella falla 10 de 10; es la misma causa que ya había tenido
 * otra del mismo archivo el 14-nov). El producto estaba bien: lo decía, unos
 * milisegundos después de que la prueba dejara de mirar.
 * ========================================================================= */

/** Drena `veces` tics de macrotarea. Por defecto 8: de sobra para cualquier
    cadena de promesas razonable, y sigue siendo instantáneo. */
function asentar(veces) {
  var n = veces == null ? 8 : veces;
  var p = Promise.resolve();
  for (var i = 0; i < n; i++) {
    p = p.then(function () { return new Promise(function (r) { setImmediate(r); }); });
  }
  return p;
}

/**
 * Espera a que `condicion()` devuelva algo verdadero, mirando entre tic y tic.
 * Se rinde a los `max` tics y devuelve igual, para que sea la PRUEBA la que
 * diga qué faltaba —con su propio mensaje— y no un tiempo de espera agotado
 * que no explica nada.
 */
function hasta(condicion, max) {
  var n = max == null ? 40 : max;
  return new Promise(function (listo) {
    var i = 0;
    (function tic() {
      var ok = false;
      try { ok = !!condicion(); } catch (e) { ok = false; }
      if (ok || i++ >= n) return listo(ok);
      setImmediate(tic);
    }());
  });
}

/**
 * Como `hasta`, pero se rinde por TIEMPO (milisegundos de verdad) y no por
 * vueltas: para esperar algo que pasa por otro hilo o por un reloj. Devuelve
 * en cuanto la condición se cumple, así que una prueba que pasa no tarda más;
 * solo la que falla tarda `ms` en decirlo (15 segundos si no se dice otro).
 *
 * Mira seguido las primeras 2.000 vueltas —lo mismo que hacía `hasta(cond, 2000)`,
 * así que lo que ya pasaba pasa igual de rápido— y después cada pocos
 * milisegundos SOLTANDO el procesador: una espera que da vueltas sin parar le
 * quita el turno al mismo hilo por el que está esperando.
 *
 * No sirve para «esperar un rato y ver que NO pasó»: para eso, `asentar(n)` o
 * `hasta(() => false, n)`, que no dependen del reloj.
 */
var VUELTAS_SEGUIDAS = 2000;
function hastaQue(condicion, ms) {
  var tope = Date.now() + (ms == null ? 15000 : ms);
  return new Promise(function (listo) {
    var i = 0;
    (function mirar() {
      var ok = false;
      try { ok = !!condicion(); } catch (e) { ok = false; }
      if (ok || Date.now() >= tope) return listo(ok);
      if (i++ < VUELTAS_SEGUIDAS) setImmediate(mirar); else setTimeout(mirar, 4);
    }());
  });
}

module.exports = { asentar: asentar, hasta: hasta, hastaQue: hastaQue };
