/* ============================================================================
 * LA RESPUESTA LLEGA SOLA — 5 de diciembre de 2026
 *
 * Joan: «cada vez que le doy confirmar la contrapropuesta al cliente, el
 * cliente tiene que actualizar la plataforma para poder ver mi confirmación».
 * Era así: la app preguntaba por la solicitud UNA vez, al abrir la cuenta (o
 * con «Volver a mirar»). Quien pedía y se quedaba mirando la pantalla, o se
 * iba a WhatsApp y volvía, seguía leyendo «lo estamos revisando» con la
 * propuesta ya mandada, y tenía que cerrar la app para verla.
 *
 * Ahora, MIENTRAS ESPERA (pidió y todavía no hay propuesta) y con la pantalla
 * de su solicitud a la vista, la página vuelve a preguntar cada 20 s, y una
 * vez apenas vuelve a la app. Cuando la respuesta cambia, la página la pinta,
 * con «Nueva».
 *
 * Aquí solo va EL RELOJ, el mismo para app/socio.html y play/: cuándo es el
 * momento (`debeMirar`) y qué hacer con lo que llegó (`mirar`) lo decide cada
 * página, porque cada una pinta su tarjeta a su modo.
 *
 * LO QUE NO HACE, y por eso ninguna pantalla lo promete:
 *   · avisar con la app cerrada: no hay emisor de push (sw.js no escucha
 *     'push'). Para que se entere ya, Joan tiene «📲 Avisarle por WhatsApp»
 *     al mandar la propuesta (panel/crm.html, ofrecerAvisarPorElChat).
 *   · preguntar con la app escondida: el teléfono congela la pestaña de
 *     atrás, y lo que se pinta ahí no lo ve nadie. Al volver pregunta una vez.
 *   · vigilar la propuesta que ya está en pantalla: si Joan la cambia
 *     mientras la leen, lo dice «Acepto» («La propuesta cambió mientras la
 *     leías»), como siempre. Repintarla sola podría quitarle el teclado a
 *     quien escribe su cuenta.
 *   · preguntar dos veces a la vez: si una pregunta no ha vuelto, la vuelta
 *     siguiente no sale (con mala señal se apilarían).
 *
 * Por qué 20 s: es el latido que ya tiene el chat de la misma pantalla
 * (CHAT_CADA_MS). mi_solicitud solo lee, y solo se pregunta mientras alguien
 * espera con la pantalla a la vista: unos pocos clientes a la vez.
 *
 *   var v = RespuestaSola.vigilar({
 *     mirar:     function () { ... },   // Promise: pregunta y pinta si cambió
 *     debeMirar: function () { ... },   // ¿hay alguien esperando, a la vista?
 *     cadaMs:    20000,                 // opcional
 *     documento: document,              // opcional
 *     reloj: { setInterval, clearInterval }  // de la ventana de la página
 *   });
 *   v.arrancar() · v.parar() · v.latir() → Promise<bool> · v.estado()
 * ==========================================================================*/
/* La firma de llegada (ver «¿LLEGÓ LO QUE PEDÍ?» en las páginas y la nota de
   v139 en sw.js). Va primero: firma que llegó ESTE archivo. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.RespuestaSola = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CADA_MS = 20000;

  function vigilar(o) {
    o = o || {};
    var r = o.reloj || {};
    var poner = r.setInterval || (typeof setInterval === 'function' ? setInterval : null);
    var quitar = r.clearInterval || (typeof clearInterval === 'function' ? clearInterval : function () {});
    var doc = o.documento || (typeof document !== 'undefined' ? document : null);
    var cada = Number(o.cadaMs) || CADA_MS;
    var s = { vivo: false, enCurso: false, vueltas: 0, preguntas: 0 };
    var reloj = null, escuchando = false;

    function escondida() { return !!(doc && doc.hidden); }
    function debe() { try { return !!(o.debeMirar && o.debeMirar()); } catch (e) { return false; } }

    /* Una vuelta. No pregunta escondida, ni sin nada que esperar, ni con otra
       pregunta en camino. Nunca rechaza: un error de la página o de la red se
       queda aquí, y la vuelta siguiente vuelve a intentar. */
    function latir() {
      if (!s.vivo || s.enCurso || escondida() || !debe()) return Promise.resolve(false);
      s.enCurso = true; s.preguntas++;
      var p;
      try { p = o.mirar ? o.mirar() : null; } catch (e) { p = null; }
      return Promise.resolve(p).then(function () { s.enCurso = false; return true; },
                                     function () { s.enCurso = false; return true; });
    }
    function tic() { s.vueltas++; return latir(); }
    function alVolver() { if (!escondida()) latir(); }

    function arrancar() {
      if (s.vivo) return;
      s.vivo = true;
      if (poner) reloj = poner(tic, cada);
      if (doc && doc.addEventListener) {
        try { doc.addEventListener('visibilitychange', alVolver); escuchando = true; } catch (e) {}
      }
    }
    function parar() {
      s.vivo = false;
      if (reloj !== null) { try { quitar(reloj); } catch (e) {} }
      reloj = null;
      if (escuchando && doc && doc.removeEventListener) {
        try { doc.removeEventListener('visibilitychange', alVolver); } catch (e) {}
      }
      escuchando = false;
    }

    return { arrancar: arrancar, parar: parar, latir: latir,
             estado: function () { return { vivo: s.vivo, enCurso: s.enCurso, vueltas: s.vueltas, preguntas: s.preguntas, cadaMs: cada }; } };
  }

  return { VERSION: '2026-12-05', CADA_MS: CADA_MS, vigilar: vigilar };
});
