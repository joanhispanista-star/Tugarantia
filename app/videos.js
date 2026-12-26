/* ============================================================================
 * LOS VIDEOS QUE EXPLICAN — 25 de diciembre de 2026
 *
 * LO QUE PIDIÓ JOAN: «quiero que Tu Garantía tenga videos explicativos de cómo
 * funciona y para qué sirve». Son dos, de menos de un minuto: «¿Para qué
 * sirve?» en la portada y «Cómo funciona» en su pestaña. Cómo se hacen está en
 * herramientas/videos/armar.js; aquí solo se ponen a andar.
 *
 * CÓMO ES. En la página va un ENLACE al archivo, con su foto encima:
 *
 *   <a class="cine" data-video href="medios/x-celular.mp4" data-pide="play/#registro"
 *      data-celular="medios/x-celular.mp4" data-computador="medios/x-computador.mp4">
 *
 * Tocarlo cambia el enlace por el video, en el mismo sitio y ya andando. Si este
 * archivo no llega, el enlace sigue siendo un enlace: abre el video solo, en el
 * reproductor del teléfono. Nadie se queda sin verlo.
 *
 *   · NO GASTA DATOS SIN PERMISO. Hasta que alguien toca, lo único que bajó es la
 *     foto. Por eso no hay <video> escrito en la página ni arranca solo.
 *   · PARADO O ACOSTADO. En el celular va el parado, que llena la pantalla; en
 *     el computador, el acostado. Es la misma película en dos formas.
 *   · CON SONIDO, porque lo pidió quien tocó. Las palabras van escritas dentro del
 *     video: mudo se entiende igual.
 *   · AL FINAL, UN BOTÓN DE VERDAD. El video termina con un botón rojo dibujado,
 *     y un dibujo no se puede tocar: encima sale uno que sí. Y se quitan los
 *     botones del navegador, que se pintan sobre la letra chiquita («No somos un
 *     banco…»): para repetirlo queda «Verlo otra vez». Si lo estaban viendo en
 *     pantalla completa, se sale: ahí no se ve ningún botón de la página.
 *   · SI NO CARGA, lo dice y vuelve a dejar la foto, para tocarla otra vez.
 *
 * «Mira para qué sirve» (data-mirar="#video"), en la primera pantalla de la
 * portada, baja hasta el video y lo pone a andar. Sin este archivo, solo baja.
 *
 * No guarda nada en el teléfono ni le cuenta a nadie quién lo vio.
 * ==========================================================================*/
/* La firma de llegada (ver «¿LLEGÓ LO QUE PEDÍ?» en las páginas). */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  'use strict';
  var V = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = V;
  else { raiz.VideosTG = V; try { V.arrancar(raiz.document, raiz); } catch (e) { /* queda el enlace */ } }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* El mismo corte de la hoja de las páginas: de ahí para abajo es «celular». */
  var ANGOSTA = '(max-width: 900px)';
  var NO_CARGO = 'El video no cargó. Mira si tienes señal y tócalo otra vez.';
  /* Lo mismo que dice el botón dibujado: arriba el video dejó escrito «Pide lo que necesitas
     en». A quien no ve la pantalla se le lee la frase entera. */
  var PIDE = 'tugarantia.net', PIDE_ENTERO = 'Pide lo que necesitas en tugarantia.net';
  var OTRA_VEZ = 'Verlo otra vez';

  /* Cuál de los dos archivos: el parado o el acostado. */
  function cualToca(enlace, ventana) {
    var angosta = true;
    try { angosta = ventana.matchMedia(ANGOSTA).matches; } catch (e) { /* no se deja preguntar: el parado sirve en todas */ }
    return enlace.getAttribute(angosta ? 'data-celular' : 'data-computador') || enlace.getAttribute('href');
  }

  /* Un teléfono puede negarse a arrancar: entonces quedan los botones del video. */
  function andar(v) {
    var p = v.play();
    if (p && typeof p.catch === 'function') p.catch(function () {});
  }

  /* Cambia el enlace por el video y lo pone a andar. Tiene que correr DENTRO del
     toque: un teléfono solo deja sonar lo que la persona acaba de pedir. */
  function poner(enlace, doc, ventana) {
    var caja = doc.createElement('div'), v = doc.createElement('video');
    quitarAviso(enlace);
    caja.className = 'cine anda';
    v.setAttribute('controls', '');
    v.setAttribute('playsinline', '');          // sin esto el iPhone lo abre a pantalla completa
    v.setAttribute('preload', 'auto');
    v.setAttribute('aria-label', enlace.getAttribute('data-titulo') || 'Video');
    v.addEventListener('error', function () { devolver(enlace, caja, doc); });
    v.addEventListener('ended', function () { acabar(enlace, caja, v, doc); });
    v.addEventListener('play', function () { caja.className = 'cine anda'; v.setAttribute('controls', ''); });
    v.src = cualToca(enlace, ventana);
    caja.appendChild(v);
    enlace.parentNode.insertBefore(caja, enlace);
    enlace.hidden = true;
    andar(v);
    mirarA(v);
    return v;
  }
  /* El teclado sigue en el video, y no en un enlace que ya no está. */
  function mirarA(e) { try { e.focus({ preventScroll: true }); } catch (x) { /* sin foco se ve igual */ } }

  /* Terminó: el botón de verdad, donde el video dejó el suyo dibujado, y otro para repetirlo. */
  function acabar(enlace, caja, v, doc) {
    var adonde = enlace.getAttribute('data-pide'), b = caja.querySelector('.cine-pide');
    if (!adonde) return;                         // sin adónde ir, quedan los botones del navegador
    if (!b) {
      b = doc.createElement('a');
      b.className = 'btn btn-rojo cine-pide';
      b.setAttribute('href', adonde);
      b.setAttribute('aria-label', PIDE_ENTERO);
      b.textContent = PIDE;
      caja.appendChild(b);
      var otra = doc.createElement('button');
      otra.className = 'cine-otra';
      otra.setAttribute('type', 'button');
      otra.textContent = OTRA_VEZ;
      otra.addEventListener('click', function () { andar(v); mirarA(v); });
      caja.appendChild(otra);
    }
    var estaba = doc.activeElement === v;
    achicar(v, doc);
    v.removeAttribute('controls');
    caja.className = 'cine anda acabo';
    if (estaba) mirarA(b);
  }

  /* El iPhone tiene su propia pantalla completa, y su propia manera de salir. */
  function achicar(v, doc) {
    try {
      if (doc.fullscreenElement === v) {
        var p = doc.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } else if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen();
    } catch (e) { /* se queda grande: el teléfono tiene cómo volver */ }
  }

  function devolver(enlace, caja, doc) {
    if (!caja.parentNode) return;
    caja.parentNode.removeChild(caja);
    enlace.hidden = false;
    var aviso = doc.createElement('p');
    aviso.className = 'cine-aviso';
    aviso.setAttribute('role', 'status');
    aviso.textContent = NO_CARGO;
    enlace.parentNode.insertBefore(aviso, enlace.nextSibling);
  }
  function quitarAviso(enlace) {
    var a = enlace.nextSibling;
    if (a && a.className === 'cine-aviso') a.parentNode.removeChild(a);
  }

  /* Un toque con Ctrl, con la rueda o en otra pestaña es de la persona: que lo abra ella. */
  function esToqueSencillo(e) {
    return !e.defaultPrevented && !e.button && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  }

  function arrancar(doc, ventana) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return 0;
    var enlaces = doc.querySelectorAll('a[data-video]'), atajos = doc.querySelectorAll('a[data-mirar]'), i;
    /* Un navegador que no pasa MP4 se queda con el enlace, que le ofrece bajarlo. */
    var prueba = doc.createElement('video');
    if (!prueba || typeof prueba.canPlayType !== 'function' || !prueba.canPlayType('video/mp4')) return 0;

    function alTocar(enlace) {
      enlace.addEventListener('click', function (e) {
        if (!esToqueSencillo(e)) return;
        e.preventDefault();
        poner(enlace, doc, ventana);
      });
    }
    function alMirar(atajo) {
      atajo.addEventListener('click', function (e) {
        var donde = esToqueSencillo(e) && doc.querySelector(atajo.getAttribute('data-mirar'));
        var enlace = donde && donde.querySelector('a[data-video]');
        if (!enlace) return;                     // sin video a la vista, el enlace baja como cualquier ancla
        e.preventDefault();
        var v = enlace.hidden ? donde.querySelector('.cine video') : poner(enlace, doc, ventana);
        if (!v) return;
        if (v.paused) andar(v);
        try { v.parentNode.scrollIntoView({ block: 'center' }); } catch (x) { donde.scrollIntoView(); }
      });
    }
    for (i = 0; i < enlaces.length; i++) alTocar(enlaces[i]);
    for (i = 0; i < atajos.length; i++) alMirar(atajos[i]);
    return enlaces.length;
  }

  return { arrancar: arrancar, cualToca: cualToca, poner: poner, ANGOSTA: ANGOSTA, NO_CARGO: NO_CARGO, PIDE: PIDE, PIDE_ENTERO: PIDE_ENTERO, OTRA_VEZ: OTRA_VEZ };
});
