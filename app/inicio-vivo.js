/* ============================================================================
 * INICIO VIVO — 1 de diciembre de 2026
 *
 * Lo que se mueve en el Inicio de la app (app/socio.html). Los estilos están
 * en inicio-brillo.css; aquí solo lo que necesita guion:
 *
 *   · LA MARCA DE AGUA (todo el año). Joan: «que tenga una marquilla de agua
 *     que muestre el nombre del cliente de forma muy sutil y que sea
 *     interactiva osea que este en constante movimiento». Se teje un azulejo
 *     con el nombre (un SVG en una máscara: el color lo pone la hoja, así que
 *     en oscuro se aclara sola) y se pone en el papel perla de las tarjetas de
 *     crédito de Inicio. Anda sola en diagonal (la hoja) y además se corre un
 *     poco hacia el dedo, al bajar la pantalla y, en Android, al inclinar el
 *     teléfono. En iPhone inclinar pide un permiso: no se pide (sería una
 *     ventana por un adorno), así que allá solo responde al dedo y a la
 *     pantalla.
 *
 *   · PAPÁ NOEL (solo con la Navidad prendida: html.tg-navidad, que pone
 *     temporada.js del 20-nov al 7-ene). Joan: «papa noel en version mini
 *     caminando por encima del boton saltando y escalando por la montaña
 *     botando [cajas] de una bolsa que tiene, y por donde pasa deja un destello
 *     de escarcha dorada y que cada 30 segundos saque [una caja] que cuando lo
 *     agita empieza a crecer y crecer hasta que explota y sale el nombre dl
 *     cliente brillando como una nube dorada deseando feliz navidad».
 *     Camina, salta dos veces, escala el monte, bota tres cajas desde la cima,
 *     baja deslizándose y vuelve. Cada 30 s se detiene, saca una caja, la
 *     agita, la caja crece hasta estallar en oro y queda la nube con
 *     «¡Feliz Navidad,» y el nombre.
 *     DÓNDE: en la cabecera, por el borde de abajo, debajo del nombre y del
 *     nivel. Joan lo escogió el 1-dic con las dos fotos delante (A, la
 *     cabecera; B, encima del botón «Calcular y pedir», que era lo que había
 *     pedido): «la a». Así los botones de pedir siguen sin adorno, como los
 *     dejó la Navidad del 18-nov (lo cuida temporada.test.js), y el velo de la
 *     nube oscurece solo la cabecera: la cuota se lee siempre.
 *
 * LO QUE NO HACE, y es a propósito:
 *   · No promete nada. Las cajas son dibujo: no se tocan (pointer-events:none),
 *     no traen nada y el único texto es el saludo con el nombre. Nada de
 *     premios ni sorteos (Ley 643), igual que temporada.js.
 *   · No estorba: nada de esto recibe toques, todo va con aria-hidden, y el
 *     botón de debajo sigue funcionando aunque Papá Noel esté encima.
 *   · No traba el teléfono: lo que se mueve va con transform y opacity (Web
 *     Animations, que corren fuera del hilo de la página), la escarcha tiene
 *     tope (MAX_CHISPAS), todo se detiene con la app en segundo plano, y la
 *     caja grande espera a que la tarjeta se vea en pantalla.
 *   · Con «menos movimiento» (el ajuste del teléfono): la marca de agua y
 *     Papá Noel quedan quietos (él, parado en la cima), sin escarcha, sin cajas.
 *   · No pide nada a la red ni guarda nada en el teléfono.
 *   · No sale sin su hoja: si inicio-brillo.css no llegó, o el teléfono no
 *     sabe color-mix() y la hoja se apagó entera (@supports), no monta nada:
 *     el guion solo pintaría un Papá Noel del ancho de la pantalla. La hoja
 *     deja un testigo, --ib-listo, como temporada.css y la Pista.
 *   · Se va cuando se va Inicio: al cambiar de pestaña (irA → desmontar) y
 *     también cuando otra pantalla reemplaza #cuerpo sin pasar por irA (la
 *     comunidad, las reglas, «Cambiar mi contraseña»): lo vigila un
 *     MutationObserver. Con él se van el sitio de la cabecera y los oyentes.
 *
 * CÓMO SE USA (socio.html, montarInicioVivo, cada vez que pinta Inicio):
 *   InicioVivo.montar({ cuerpo, cabecera, nombre, navidad, menosMovimiento })
 *   InicioVivo.desmontar()   — al salir de Inicio
 * Cada montar desmonta lo anterior: Inicio se repinta entero (SE ACTUALIZA
 * SOLA) y los nodos viejos se van con su Papá Noel. La cuenta de los 30 s es
 * del módulo, no del montaje: un repintado no la vuelve a empezar.
 * ==========================================================================*/
/* La firma de llegada (ver «¿LLEGÓ LO QUE PEDÍ?» en las páginas). */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  'use strict';
  var IV = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = IV;
  else raiz.InicioVivo = IV;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '2026-12-01';
  /* El saludo de la nube. El nombre va debajo, con su signo de cierre. */
  var SALUDO = '¡Feliz Navidad,';
  var CADA_CAJA_MS = 30000;     // «cada 30 segundos»
  var PRIMERA_CAJA_MS = 8000;   // la primera no espera medio minuto: quien entra a mirar su cuota se va antes
  var ALTO_ESCENARIO = 74;      // del suelo hacia arriba: Papá Noel, sus saltos y el monte
  var SUELO = 14;               // y del suelo hacia abajo: la escarcha que cae
  /* La cima a 28 px del suelo, no más: con Papá Noel encima son 68 px, lo que
     cabe en la cabecera por debajo del renglón del nivel (el sitio lo abre la
     hoja: «En la cabecera…» en inicio-brillo.css). La primera foto, con un
     monte de 37 px, le ponía la cabeza encima de una cifra. */
  var MONTE = { ancho: 58, alto: 32, cimaX: 27, cimaY: 28 };
  var VELOCIDAD = 46;           // px por segundo, caminando
  var MAX_CHISPAS = 34;

  /* ------------------------------------------------------------------
     Las piezas puras (se prueban sin navegador)
     ------------------------------------------------------------------ */
  function escaparXml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&apos;';
    });
  }

  /* Las dos primeras palabras, como la cabecera (#uNombre). Sin nombre no hay
     marca de agua: «Socio» o la raya de espera no son de nadie. */
  function nombreCorto(s) {
    var p = String(s == null ? '' : s).replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ');
    if (!p || /^[—\-–]+$/.test(p) || /^socio$/i.test(p)) return '';
    return p.length > 26 ? p.slice(0, 26).trim() : p;
  }

  /* El azulejo de la marca de agua: dos renglones en ladrillo. El de abajo va
     corrido media teja y se repite una teja a la izquierda, para que el nombre
     que se sale por la derecha entre por la izquierda de la teja siguiente. */
  function tejaDeAgua(nombre) {
    var n = nombreCorto(nombre);
    if (!n) return null;
    var ancho = Math.round(Math.max(200, Math.min(380, 70 + n.length * 11.5)));
    var alto = 92;
    var t = escaparXml(n);
    var x2 = Math.round(ancho * 0.52);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + ancho + '" height="' + alto +
      '" viewBox="0 0 ' + ancho + ' ' + alto + '">' +
      '<g font-family="Georgia,\'Times New Roman\',serif" font-size="17" font-weight="700" fill="#000">' +
      '<text x="6" y="30">' + t + '</text>' +
      '<text x="' + x2 + '" y="76">' + t + '</text>' +
      '<text x="' + (x2 - ancho) + '" y="76">' + t + '</text>' +
      '</g></svg>';
    return { ancho: ancho, alto: alto, url: 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")' };
  }

  /* Una caminata de `desde` a `hasta` (px, el centro de los pies), con saltos
     en las fracciones de `saltos`. Cada salto: sube frenando y cae acelerando. */
  function caminata(nombre, desde, hasta, mira, saltos) {
    var ms = Math.round(Math.abs(hasta - desde) / VELOCIDAD * 1000);
    var ALTO_SALTO = 16, ANCHO = 0.08;
    var cuadros = [{ o: 0, x: desde, y: 0, r: 0 }];
    (saltos || []).forEach(function (s) {
      var a = Math.max(0.02, s - ANCHO / 2), b = Math.min(0.98, s + ANCHO / 2);
      cuadros.push({ o: a, x: desde + (hasta - desde) * a, y: 0, r: 0, e: 'ease-out' });
      cuadros.push({ o: s, x: desde + (hasta - desde) * s, y: -ALTO_SALTO, r: 0, e: 'ease-in' });
      cuadros.push({ o: b, x: desde + (hasta - desde) * b, y: 0, r: 0 });
    });
    cuadros.push({ o: 1, x: hasta, y: 0, r: 0 });
    return { nombre: nombre, ms: ms, mira: mira, anda: true, cuadros: cuadros };
  }

  /* Una vuelta entera sobre un suelo de `ancho` px, con el monte a la derecha.
     y hacia arriba es negativo; r son grados (positivo: se inclina hacia
     adelante cuando mira a la derecha). */
  function trayecto(ancho) {
    var W = Math.max(160, Math.round(Number(ancho) || 0));
    var m0 = W - MONTE.ancho - 4;
    var cima = { x: m0 + MONTE.cimaX, y: -MONTE.cimaY };
    var x0 = 20, x1 = m0 + 2;
    var ladera = Math.sqrt(Math.pow(cima.x - x1, 2) + Math.pow(cima.y, 2));
    return [
      caminata('ida', x0, x1, 'der', [0.34, 0.7]),
      { nombre: 'sube', ms: Math.round(ladera / (VELOCIDAD * 0.5) * 1000), mira: 'der', anda: true,
        cuadros: [{ o: 0, x: x1, y: 0, r: 0 }, { o: 0.14, x: x1 + 3, y: -3.5, r: 16 }, { o: 1, x: cima.x, y: cima.y, r: 12 }] },
      { nombre: 'cima', ms: 2600, mira: 'der', anda: false, bota: 3,
        cuadros: [{ o: 0, x: cima.x, y: cima.y, r: 0 }, { o: 1, x: cima.x, y: cima.y, r: 0 }] },
      { nombre: 'baja', ms: Math.round(ladera / (VELOCIDAD * 1.7) * 1000), mira: 'izq', anda: false,
        cuadros: [{ o: 0, x: cima.x, y: cima.y, r: 0 }, { o: 0.16, x: cima.x - 2, y: cima.y + 2, r: 10, e: 'ease-in' }, { o: 1, x: x1, y: 0, r: 4 }] },
      caminata('vuelta', x1, x0, 'izq', [0.5])
    ];
  }

  /* Dónde va a una fracción f de la fase (lineal entre cuadros: alcanza para
     soltar la escarcha bajo sus pies y sacar la caja de su bolsa). */
  function posicionEn(cuadros, f) {
    f = Math.max(0, Math.min(1, Number(f) || 0));
    for (var i = 1; i < cuadros.length; i++) {
      var a = cuadros[i - 1], b = cuadros[i];
      if (f <= b.o) {
        var t = b.o > a.o ? (f - a.o) / (b.o - a.o) : 1;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, r: (a.r || 0) + ((b.r || 0) - (a.r || 0)) * t };
      }
    }
    var u = cuadros[cuadros.length - 1];
    return { x: u.x, y: u.y, r: u.r || 0 };
  }

  function cuadrosAAnimacion(cuadros) {
    return cuadros.map(function (c) {
      var k = { offset: c.o, transform: 'translate(' + c.x.toFixed(1) + 'px,' + c.y.toFixed(1) + 'px) rotate(' + (c.r || 0) + 'deg)' };
      if (c.e) k.easing = c.e;
      return k;
    });
  }

  /* El nombre de la nube: con su signo de cierre y una letra que quepa. */
  function letraDeLaNube(nombre) { var n = String(nombre || '').length; return n <= 14 ? 29 : n <= 20 ? 24 : 20; }

  /* ------------------------------------------------------------------
     El dibujo (34 × 40 px en pantalla). Mira a la derecha; a la izquierda lo
     voltea la hoja (.izq). Son tintas de muñeco, no de la marca.
     ------------------------------------------------------------------ */
  var DIBUJO_SANTA =
    '<svg viewBox="0 0 44 52" aria-hidden="true" focusable="false">' +
    '<g class="noel-pb"><rect x="17.8" y="35.6" width="5.6" height="10" rx="1.7" fill="#A50E17"/>' +
      '<path d="M16 44.4h7.8a3.2 3.2 0 0 1 3.2 3.2v1.4H16z" fill="#15110F"/></g>' +
    '<g class="noel-pa"><rect x="22.4" y="35.6" width="5.6" height="10" rx="1.7" fill="#C3111B"/>' +
      '<path d="M20.6 44.4h7.8a3.2 3.2 0 0 1 3.2 3.2v1.4H20.6z" fill="#15110F"/></g>' +
    '<g class="noel-cuerpo">' +
      '<g class="noel-bolsa">' +
        '<path d="M4.4 24.4c-1.6-5.6 1.4-10.2 6.8-10.8 5.8-.6 9.2 3.6 8.6 9.6-.5 5.6-3.4 9.6-8.6 9.8C7.4 33.2 5.5 28.8 4.4 24.4z" fill="#8A4A1C"/>' +
        '<path d="M6.6 21c.6-3.3 2.9-5.4 5.6-5.6" stroke="#B5703A" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
        '<rect x="7.6" y="9.8" width="6.8" height="5.6" rx=".9" fill="#1F8A4C"/>' +
        '<path d="M11 9.8v5.6M7.6 12.6h6.8" stroke="#F5C542" stroke-width="1.2"/>' +
        '<path d="M7.2 15.8c2.6 1.3 5.4 1.3 8.2 0" stroke="#5E3311" stroke-width="1.7" fill="none" stroke-linecap="round"/>' +
      '</g>' +
      '<path d="M15.2 23.6c1.2-2.1 3.7-3.2 6.8-3.2h3.4c3.1 0 5.6 1.4 6.4 3.8l1.7 13.6H13.6z" fill="#D7141E"/>' +
      '<path d="M28 21c2.3.8 3.5 2.1 3.9 3.3l1.7 13h-4.3z" fill="#A50E17" opacity=".55"/>' +
      '<rect x="14.2" y="30.8" width="19.4" height="3.7" fill="#15110F"/>' +
      '<rect x="22.1" y="30.2" width="4.9" height="4.9" rx=".6" fill="none" stroke="#F5C542" stroke-width="1.25"/>' +
      '<rect x="12.6" y="36" width="22" height="4.8" rx="2.4" fill="#FFFFFF"/>' +
      '<path d="M21.6 16.2c-.4 6.8 2.5 11.3 6.8 11.5 4.5.2 6.6-4.3 6.2-10.3-2.3 1.7-4.5 2.3-6.6 2.1-2.5-.2-4.5-1.2-6.4-3.3z" fill="#FFFFFF"/>' +
      '<circle cx="28" cy="14.4" r="5.7" fill="#F3C29C"/>' +
      '<circle cx="30.5" cy="16" r="1.5" fill="#EE8577" opacity=".85"/>' +
      '<ellipse cx="29.7" cy="13" rx=".85" ry="1.05" fill="#15110F"/>' +
      '<circle cx="33.3" cy="15.1" r="1.6" fill="#E8907C"/>' +
      '<path d="M27.6 17.5c1.7-1.5 3.7-1.5 5.8-.2-.4 1.7-2.7 2.1-3.5 1-1 .9-2.3.6-2.3-.8z" fill="#FFFFFF"/>' +
      '<path d="M21.8 11.2c.6-5.6 5.8-8.6 10.7-6.6 1.7.7 2.5 2.7 2.1 6.8z" fill="#D7141E"/>' +
      '<path d="M23.4 7c-2.7-.6-5.8.6-7.2 3.3" stroke="#D7141E" stroke-width="3.3" fill="none" stroke-linecap="round"/>' +
      '<rect x="21" y="9.6" width="14.8" height="3.5" rx="1.75" fill="#FFFFFF"/>' +
      '<circle cx="15.6" cy="10.6" r="2.5" fill="#FFFFFF"/>' +
      '<g class="noel-brazo">' +
        '<path d="M27.4 22.4c2.5.4 4.1 2.1 4.7 4.5l.6 2.5-3.1.8-.8-2.5c-.4-1.2-1.2-2.1-2.5-2.5z" fill="#C3111B"/>' +
        '<rect x="29.6" y="28.3" width="3.9" height="1.9" rx=".95" fill="#FFFFFF" transform="rotate(-14 31.5 29.2)"/>' +
        '<circle cx="31.9" cy="31.4" r="1.95" fill="#15110F"/>' +
      '</g>' +
    '</g></svg>';

  /* El monte: roca con nieve en la cumbre y luz de luna por la izquierda. Se
     dibuja en 64×42 con la cima en (30, 5) y se estira a MONTE.ancho×MONTE.alto
     (preserveAspectRatio="none"): la cima cae en (27,2; 3,8), o sea MONTE.cimaX
     y alto - MONTE.cimaY. */
  var DIBUJO_MONTE =
    '<svg viewBox="0 0 64 42" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
    '<path d="M0 42L30 5l9.5 11.2 5.5-6.4L64 42z" fill="#2A3142"/>' +
    '<path d="M30 5l9.5 11.2 5.5-6.4L64 42H38z" fill="#1C2130"/>' +
    '<path d="M0 42L30 5l2.4 3L4.6 42z" fill="#56637E" opacity=".7"/>' +
    '<path d="M30 5l9.5 11.2 5.5-6.4 4.6 6.3-3.2-1.4-2.4 2.6-2.2-1.9-2.8 3.2-3.4-3.4-2.8 2.2-2.6-2.6-3.1 1.6z" fill="#F4F7FB"/>' +
    '</svg>';

  /* Papel y cinta de las cajas: rojo, pino, oro y el azul del elixir. */
  var CAJAS = [['#D40000', '#F5C542'], ['#1F8A4C', '#F5C542'], ['#E3A72F', '#D40000'], ['#1D5BE3', '#FCDD7C']];

  /* ------------------------------------------------------------------
     Lo que vive entre montajes
     ------------------------------------------------------------------ */
  var ESTADO = { papa: null, proximaCaja: 0, oyentes: false, callar: null, ultimo: null, ancho: 0, oyeAncho: false,
    espera: null, vigia: null };

  function crear(doc, tag, clase, html) {
    var e = doc.createElement(tag);
    if (clase) e.className = clase;
    if (html) e.innerHTML = html;
    return e;
  }
  function quitar(e) { if (e && e.parentNode) e.parentNode.removeChild(e); }
  function acotar(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ------------------------------------------------------------------
     La marca de agua
     ------------------------------------------------------------------ */
  function montarAgua(o) {
    var t = tejaDeAgua(o.nombre);
    if (!t) return 0;
    var capas = o.cuerpo.querySelectorAll('.card.perla>.perla>.agua>i');
    for (var k = 0; k < capas.length; k++) {
      var i = capas[k];
      i.style.setProperty('--agua-w', t.ancho + 'px');
      i.style.setProperty('--agua-h', t.alto + 'px');
      i.style.webkitMaskImage = t.url;
      i.style.maskImage = t.url;
    }
    if (capas.length && !o.quieto) oirElMovimiento(o.ventana, o.doc);
    return capas.length;
  }

  /* El dedo, la pantalla y la inclinación corren la marca de agua (como el
     holograma de un billete). Un solo juego de oyentes, pasivos, y lo que
     pintan lo pinta un solo cuadro de animación. Se callan al salir de Inicio
     (desmontar → ESTADO.callar): en Android, mientras alguien oye la
     inclinación el teléfono deja prendido el giroscopio, y fuera de Inicio
     no hay marca que mover. */
  function oirElMovimiento(win, doc) {
    if (ESTADO.oyentes || !win || !win.addEventListener) return;
    ESTADO.oyentes = true;
    var dx = 0, dy = 0, px = 0, py = 0, sy = 0, pend = false, suelta = null;
    var pasivo = { passive: true }, oidos = [];
    function oir(tipo, fn) { win.addEventListener(tipo, fn, pasivo); oidos.push([tipo, fn]); }
    ESTADO.callar = function () {
      oidos.forEach(function (o) { try { win.removeEventListener(o[0], o[1], pasivo); } catch (e) {} });
      oidos = [];
      clearTimeout(suelta);
      ESTADO.oyentes = false;
    };
    function pinta() {
      pend = false;
      var x = acotar(dx + px, -18, 18), y = acotar(dy + py + sy, -18, 18);
      var as = doc.querySelectorAll('.card.perla>.perla>.agua');
      for (var k = 0; k < as.length; k++) {
        as[k].style.setProperty('--agua-x', x.toFixed(1) + 'px');
        as[k].style.setProperty('--agua-y', y.toFixed(1) + 'px');
      }
    }
    function pide() { if (!pend) { pend = true; (win.requestAnimationFrame || setTimeout)(pinta); } }
    function dedo(x, y) {
      var w = win.innerWidth || 1, h = win.innerHeight || 1;
      dx = (x / w - 0.5) * 22; dy = (y / h - 0.5) * 22;
      clearTimeout(suelta);
      suelta = setTimeout(function () { dx = 0; dy = 0; pide(); }, 1400);
      pide();
    }
    oir('scroll', function () { sy = acotar(-(win.scrollY || win.pageYOffset || 0) * 0.06, -16, 16); pide(); });
    oir('pointermove', function (e) { dedo(e.clientX, e.clientY); });
    oir('touchmove', function (e) { var t = e.touches && e.touches[0]; if (t) dedo(t.clientX, t.clientY); });
    /* Android avisa la inclinación sin preguntar; iPhone exige un permiso con
       ventana (requestPermission): por un adorno no se pide. */
    var DOE = win.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission !== 'function') {
      oir('deviceorientation', function (e) {
        if (e.gamma == null || e.beta == null) return;
        px = acotar(e.gamma, -30, 30) / 30 * 14;
        py = acotar(e.beta - 45, -30, 30) / 30 * 14;
        pide();
      });
    }
  }

  /* ------------------------------------------------------------------
     Papá Noel
     o: { doc, ventana, capa, x, piso (del suelo al borde de abajo de la
          capa), ancho, centro() → {x, y}, nombre, quieto }
     El escenario cuelga del borde de ABAJO de la capa (bottom, no top): si
     la cabecera crece después de montar (el saludo baja de renglón, llega un
     dato nuevo), Papá Noel baja con ella y no se mete en las letras. Por lo
     mismo el centro de la nube se mide al estallar, no al montar.
     ------------------------------------------------------------------ */
  function armarPapaNoel(o) {
    var doc = o.doc, win = o.ventana, capa = o.capa;
    var esc = crear(doc, 'div', 'noel-escenario');
    esc.setAttribute('aria-hidden', 'true');
    esc.style.left = o.x + 'px';
    esc.style.bottom = (o.piso - SUELO) + 'px';
    esc.style.width = o.ancho + 'px';
    esc.style.height = (ALTO_ESCENARIO + SUELO) + 'px';
    esc.style.setProperty('--noel-suelo', SUELO + 'px');
    var monte = crear(doc, 'div', 'noel-monte', DIBUJO_MONTE);
    monte.style.left = (o.ancho - MONTE.ancho - 4) + 'px';
    var santa = crear(doc, 'div', 'noel-santa', '<div class="noel-giro">' + DIBUJO_SANTA + '</div>');
    esc.appendChild(monte);
    esc.appendChild(santa);
    capa.appendChild(esc);

    var fases = trayecto(o.ancho);
    var i = 0, anim = null, vivo = true, pausado = false, oculto = !!doc.hidden;
    var chispas = 0, vuelta = 0, sueltos = [], relojes = [];
    var puedeAnimar = typeof santa.animate === 'function';

    function soltar(e) { sueltos.push(e); return e; }
    function despues(ms, fn) { var t = setTimeout(function () { if (vivo) fn(); }, ms); relojes.push(t); return t; }
    function dondeVa() {
      var f = fases[i];
      var t = anim && anim.currentTime != null ? Number(anim.currentTime) : 0;
      return posicionEn(f.cuadros, f.ms ? t / f.ms : 1);
    }

    /* Quieto: parado en la cima, sin escarcha ni cajas. */
    if (o.quieto || !puedeAnimar) {
      var c = fases[2].cuadros[0];
      santa.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px)';
      return { quitar: function () { vivo = false; quitar(esc); }, quieto: true, escenario: esc };
    }

    function jugar() {
      if (!vivo) return;
      var f = fases[i];
      santa.classList.toggle('noel-izq', f.mira === 'izq');
      santa.classList.toggle('noel-anda', !!f.anda && !pausado);
      anim = santa.animate(cuadrosAAnimacion(f.cuadros), { duration: f.ms, fill: 'forwards', easing: 'linear' });
      anim.onfinish = function () {
        if (!vivo) return;
        i = (i + 1) % fases.length;
        if (i === 0) vuelta++;
        jugar();
      };
      if (pausado || oculto) anim.pause();
      if (f.bota) for (var k = 0; k < f.bota; k++) (function (k) { despues(450 + k * 650, function () { botar(k); }); })(k);
    }

    function chispa(x, y, extra) {
      if (chispas >= MAX_CHISPAS) return;
      var c = crear(doc, 'i', 'noel-chispa' + (extra ? ' ' + extra : ''));
      c.style.left = x.toFixed(1) + 'px';
      c.style.top = y.toFixed(1) + 'px';
      chispas++;
      esc.appendChild(c);
      setTimeout(function () { chispas--; quitar(c); }, 1400);
    }
    var escarcha = setInterval(function () {
      if (!vivo || pausado || oculto || !anim) return;
      var f = fases[i];
      if (!f.anda && f.nombre !== 'baja') return;
      var p = dondeVa();
      var r = Math.random();
      chispa(p.x + (Math.random() * 12 - 6), ALTO_ESCENARIO + p.y - Math.random() * 5, r < 0.3 ? 'noel-chica' : r < 0.42 ? 'noel-punto' : '');
      if (Math.random() < 0.35) chispa(p.x + (Math.random() * 16 - 8), ALTO_ESCENARIO + p.y - 6 - Math.random() * 10, 'noel-chica');
    }, 95);

    /* Las tres cajas de la cima: saltan de la bolsa, ruedan monte abajo por
       las dos laderas y se quedan un instante al pie antes de apagarse.
       El salto es corto a propósito: nunca suben más que la cabeza de Papá
       Noel, porque encima está el renglón del nivel (en la primera foto
       subían 56 px por encima de sus pies y tapaban la cifra). */
    function botar(k) {
      if (!anim) return;
      var p = dondeVa();
      var c = soltar(crear(doc, 'i', 'noel-caja'));
      var col = CAJAS[(k + vuelta) % CAJAS.length];
      c.style.setProperty('--noel-papel', col[0]);
      c.style.setProperty('--noel-cinta', col[1]);
      var x0 = p.x - 8, y0 = ALTO_ESCENARIO + p.y - 18;   // de la mitad de la bolsa: 4 px de aire bajo las letras
      c.style.left = x0 + 'px';
      c.style.top = y0 + 'px';
      esc.appendChild(c);
      /* La primera cae para atrás (sale de la bolsa, que va a la espalda), la
         segunda para adelante y la tercera otra vez atrás: una por cada ladera.
         Para adelante no pasa del borde del escenario: en la cabecera el monte
         está pegado al borde de la pantalla y una caja de más la haría correr
         de lado. `alPie`: el centro de la caja apoyada en el suelo (mide 11). */
      var lado = k % 2 ? 1 : -1;
      var dx = lado * (26 + k * 5);
      if (lado > 0) dx = Math.min(dx, o.ancho - 6 - x0);
      var alto = 6 + k * 2, alPie = ALTO_ESCENARIO - 5.5 - y0;
      var a = c.animate([
        { transform: 'translate(0,0) rotate(0deg) scale(.4)', opacity: 0 },
        { offset: 0.14, transform: 'translate(' + (dx * 0.12).toFixed(1) + 'px,' + (-alto) + 'px) rotate(40deg) scale(1)', opacity: 1, easing: 'ease-in' },
        { offset: 0.62, transform: 'translate(' + (dx * 0.86).toFixed(1) + 'px,' + alPie.toFixed(1) + 'px) rotate(250deg) scale(1)', easing: 'ease-out' },
        { offset: 0.72, transform: 'translate(' + (dx * 0.95).toFixed(1) + 'px,' + (alPie - 3).toFixed(1) + 'px) rotate(310deg) scale(1)', easing: 'ease-in' },
        { offset: 0.8, transform: 'translate(' + dx + 'px,' + alPie.toFixed(1) + 'px) rotate(360deg) scale(1)', opacity: 1 },
        { offset: 1, transform: 'translate(' + dx + 'px,' + alPie.toFixed(1) + 'px) rotate(360deg) scale(.9)', opacity: 0 }
      ], { duration: 1800, fill: 'forwards' });
      a.onfinish = function () { quitar(c); };
    }

    /* La caja grande: la saca, la agita, crece y crece, estalla, y queda la
       nube de oro con el nombre. ~7,5 s. Mientras, Papá Noel se queda quieto. */
    function cajaGrande() {
      if (!vivo || !anim) return;
      pausado = true;
      anim.pause();
      santa.classList.remove('noel-anda');
      santa.classList.add('noel-agita');
      var f = fases[i], p = dondeVa();
      var suelo = capa.clientHeight - o.piso, centro = o.centro();
      var ox = o.x + p.x + (f.mira === 'izq' ? 9 : -9), oy = suelo + p.y - 30;
      var cx = centro.x, cy = centro.y, dx = cx - ox, dy = cy - oy;
      var col = CAJAS[vuelta % CAJAS.length];
      var caja = soltar(crear(doc, 'i', 'noel-caja noel-grande'));
      caja.style.setProperty('--noel-papel', col[0]);
      caja.style.setProperty('--noel-cinta', col[1]);
      caja.style.left = ox.toFixed(1) + 'px';
      caja.style.top = oy.toFixed(1) + 'px';
      capa.appendChild(caja);
      var kf = [{ offset: 0, transform: 'translate(0px,0px) scale(.05) rotate(0deg)', opacity: 0 },
                { offset: 0.07, transform: 'translate(0px,-8px) scale(.13) rotate(0deg)', opacity: 1 }];
      /* La agita en la mano (de 0,07 a 0,3)… */
      for (var a = 0; a < 6; a++) {
        kf.push({ offset: +(0.1 + a * 0.035).toFixed(3), transform: 'translate(0px,-8px) scale(' + (0.14 + a * 0.012).toFixed(3) + ') rotate(' + (a % 2 ? 15 : -15) + 'deg)' });
      }
      /* …y crece y crece hacia el centro, temblando cada vez más. */
      for (var k = 1; k <= 14; k++) {
        var e = Math.pow(k / 14, 1.5);
        kf.push({ offset: +(0.3 + 0.68 * k / 14).toFixed(3),
          transform: 'translate(' + (dx * e).toFixed(1) + 'px,' + (dy * e - 8 * (1 - e)).toFixed(1) + 'px) scale(' + (0.2 + 0.85 * e).toFixed(3) + ') rotate(' + ((k % 2 ? 1 : -1) * (5 + 9 * e)).toFixed(1) + 'deg)' });
      }
      kf.push({ offset: 1, transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(1.08) rotate(0deg)', opacity: 1 });
      var g = caja.animate(kf, { duration: 3400, fill: 'forwards' });
      g.onfinish = function () { if (vivo) estallar(caja, cx, cy, col); };
    }

    function estallar(caja, cx, cy, col) {
      caja.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).onfinish = function () { quitar(caja); };
      var fo = soltar(crear(doc, 'i', 'noel-fogonazo'));
      fo.style.left = cx + 'px'; fo.style.top = cy + 'px';
      capa.appendChild(fo);
      fo.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(2.7)', opacity: 0 }],
        { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).onfinish = function () { quitar(fo); };
      for (var k = 0; k < 28; k++) {
        var ang = (k / 28) * Math.PI * 2 + Math.random() * 0.25;
        var r = 70 + Math.random() * 95;
        var v = soltar(crear(doc, 'i', 'noel-vuela' + (k % 4 === 0 ? ' noel-cinta' : '')));
        if (k % 4 === 0) v.style.setProperty('--noel-cinta', k % 8 === 0 ? col[1] : col[0]);
        v.style.left = cx + 'px'; v.style.top = cy + 'px';
        capa.appendChild(v);
        (function (v) {
          v.animate([
            { transform: 'translate(0,0) scale(.6) rotate(0deg)', opacity: 1 },
            { offset: 0.7, opacity: 1 },
            { transform: 'translate(' + (Math.cos(ang) * r).toFixed(1) + 'px,' + (Math.sin(ang) * r + 26).toFixed(1) + 'px) scale(.3) rotate(' + (200 + k * 13) + 'deg)', opacity: 0 }
          ], { duration: 900 + Math.random() * 450, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' }).onfinish = function () { quitar(v); };
        })(v);
      }
      /* El velo: la tarjeta se oscurece mientras dura la nube, para que el
         nombre no compita con las cifras de debajo (en la primera foto se
         leían las dos a la vez, encimadas). Solo opacidad; se va con la nube. */
      var velo = soltar(crear(doc, 'i', 'noel-velo'));
      capa.appendChild(velo);
      velo.animate([{ opacity: 0 }, { offset: 0.06, opacity: 1 }, { offset: 0.84, opacity: 1 }, { opacity: 0 }],
        { duration: 4500, fill: 'forwards' }).onfinish = function () { quitar(velo); };
      despues(120, function () { nube(cx, cy); });
      despues(700, reanudar);
    }

    function nube(cx, cy) {
      var n = soltar(crear(doc, 'div', 'noel-nube'));
      n.setAttribute('aria-hidden', 'true');
      var s = crear(doc, 'span', 'noel-saludo'); s.textContent = SALUDO;
      var q = crear(doc, 'span', 'noel-quien'); q.textContent = (o.nombre ? o.nombre : 'de corazón') + '!';
      q.style.fontSize = letraDeLaNube(o.nombre) + 'px';
      n.appendChild(s); n.appendChild(q);
      /* Brillitos alrededor del nombre. */
      [[8, 18], [88, 14], [4, 70], [94, 66], [30, 4], [70, 90]].forEach(function (b, k) {
        var e = crear(doc, 'i', 'noel-brilla');
        e.style.left = b[0] + '%'; e.style.top = b[1] + '%';
        e.style.animationDelay = (k * 0.17).toFixed(2) + 's';
        n.appendChild(e);
      });
      n.style.left = cx + 'px'; n.style.top = cy + 'px';
      capa.appendChild(n);
      n.animate([
        { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
        { offset: 0.1, transform: 'translate(-50%,-50%) scale(1.07)', opacity: 1, easing: 'ease-out' },
        { offset: 0.18, transform: 'translate(-50%,-51%) scale(1)', opacity: 1 },
        { offset: 0.82, transform: 'translate(-50%,-58%) scale(1.02)', opacity: 1, easing: 'ease-in' },
        { offset: 1, transform: 'translate(-50%,-63%) scale(1.1)', opacity: 0 }
      ], { duration: 4200, fill: 'forwards' }).onfinish = function () { quitar(n); };
    }

    function reanudar() {
      if (!vivo) return;
      pausado = false;
      santa.classList.remove('noel-agita');
      santa.classList.toggle('noel-anda', !!fases[i].anda);
      if (anim && !oculto) anim.play();
    }

    function seVe() {
      try { var r = capa.getBoundingClientRect(); return r.bottom > 40 && r.top < (win.innerHeight || 0) - 40; }
      catch (e) { return false; }
    }
    if (!ESTADO.proximaCaja) ESTADO.proximaCaja = Date.now() + PRIMERA_CAJA_MS;
    var relojCaja = setInterval(function () {
      if (!vivo) return;
      if (!capa.isConnected) { fin(); return; }
      if (oculto || pausado || Date.now() < ESTADO.proximaCaja) return;
      var f = fases[i].nombre;
      if (f === 'cima' || f === 'baja' || !seVe()) return;
      /* Con los pies en el suelo: a mitad de un salto lo dejaría casi 4 s
         parado en el aire, agitando la caja (una de cada diez, más o menos). */
      if (dondeVa().y < -0.5) return;
      ESTADO.proximaCaja = Date.now() + CADA_CAJA_MS;
      cajaGrande();
    }, 400);

    function alCambiar() {
      oculto = !!doc.hidden;
      if (!anim) return;
      if (oculto) anim.pause(); else if (!pausado) anim.play();
    }
    doc.addEventListener('visibilitychange', alCambiar);

    function fin() {
      if (!vivo) return;
      vivo = false;
      clearInterval(escarcha); clearInterval(relojCaja);
      relojes.forEach(clearTimeout);
      doc.removeEventListener('visibilitychange', alCambiar);
      try { if (anim) anim.cancel(); } catch (e) {}
      sueltos.forEach(quitar);
      quitar(esc);
    }

    jugar();
    return {
      quitar: fin,
      quieto: false,
      escenario: esc,
      /* Para el arnés de fotos: la caja grande ya, sin esperar. */
      cajaYa: function () { ESTADO.proximaCaja = 0; }
    };
  }

  /* En la cabecera, debajo del nombre y del nivel: Papá Noel camina por el
     borde de abajo (Joan, 1-dic: «la a»). Nunca encima de un botón de pedir. */
  function montarEnCabecera(o) {
    var cab = o.cabecera;
    var wrap = cab && cab.querySelector('.wrap');
    if (!wrap || !wrap.clientWidth) return null;      // oculta: ver armarCuandoSeVea
    /* La hoja le abre sitio abajo mientras él está, y al irse la cabecera
       vuelve a su alto: es la misma en todas las pestañas, y en las otras no
       camina nadie. */
    cab.classList.add('con-papanoel');
    var cs = o.ventana.getComputedStyle(wrap);
    var izq = parseFloat(cs.paddingLeft) || 16, der = parseFloat(cs.paddingRight) || 16;
    var h = armarPapaNoel({ doc: o.doc, ventana: o.ventana, capa: cab, quieto: o.quieto, nombre: o.nombre,
      x: wrap.offsetLeft + izq, piso: 10, ancho: wrap.clientWidth - izq - der,
      centro: function () { return { x: cab.clientWidth / 2, y: cab.clientHeight / 2 + 6 }; } });
    var irse = h.quitar;
    h.quitar = function () { irse(); cab.classList.remove('con-papanoel'); };
    return h;
  }

  /* ------------------------------------------------------------------
     La puerta
     ------------------------------------------------------------------ */
  function desmontar() {
    ESTADO.ultimo = null;
    if (ESTADO.espera) { try { ESTADO.espera.ventana.cancelAnimationFrame(ESTADO.espera.id); } catch (e) {} }
    ESTADO.espera = null;
    if (ESTADO.vigia) { try { ESTADO.vigia.disconnect(); } catch (e) {} }
    ESTADO.vigia = null;
    if (ESTADO.callar) { try { ESTADO.callar(); } catch (e) {} }
    ESTADO.callar = null;
    if (ESTADO.papa) { try { ESTADO.papa.quitar(); } catch (e) {} }
    ESTADO.papa = null;
  }

  /* ¿Llegó la hoja, y sirve en este teléfono? Su testigo (--ib-listo) va
     dentro del @supports de color-mix: un teléfono que no lo sabe apaga la
     hoja entera y aquí también da que no. */
  function hojaLista(doc, win) {
    try { return String(win.getComputedStyle(doc.documentElement).getPropertyValue('--ib-listo') || '').trim() !== ''; }
    catch (e) { return false; }
  }

  /* Inicio a veces se pinta con la cuenta todavía oculta: abrir() llama a
     irA('inicio') y DESPUÉS muestra #pCuenta. Con la cabecera sin medidas,
     Papá Noel se armaba para un ancho de -32 px: el monte fuera de la
     pantalla y él subiendo por el aire (lo vio la revisión del 1-dic). Sin
     medidas no se arma: se prueba otra vez en el cuadro siguiente, que ya se
     pinta con la cuenta a la vista. Hasta 2 s; después, el próximo Inicio. */
  function armarCuandoSeVea(o, d, intento) {
    if (ESTADO.ultimo !== o || ESTADO.papa) return;
    var wrap = d.cabecera && d.cabecera.querySelector('.wrap');
    if (!wrap) return;
    if (!wrap.clientWidth) {
      if (intento < 120 && typeof d.ventana.requestAnimationFrame === 'function') {
        var id = d.ventana.requestAnimationFrame(function () { ESTADO.espera = null; armarCuandoSeVea(o, d, intento + 1); });
        ESTADO.espera = { ventana: d.ventana, id: id };
      }
      return;
    }
    try { ESTADO.papa = montarEnCabecera(d); } catch (e) { ESTADO.papa = null; }
  }

  /* Inicio se va sin pasar por irA cuando otra pantalla reemplaza #cuerpo
     (la comunidad, las reglas, «Cambiar mi contraseña»: todas cambian el
     .panel de adentro). Se nota porque el primer hijo que tenía Inicio ya no
     está ahí, y entonces se desmonta todo. Un Inicio nuevo pasa siempre por
     irA, que vuelve a montar (y este vigía se va con el desmontar de antes). */
  function vigilarSalida(o, win) {
    var testigo = o.cuerpo.firstElementChild;
    if (!testigo || typeof win.MutationObserver !== 'function') return;
    var vigia = new win.MutationObserver(function () { if (testigo.parentNode !== o.cuerpo) desmontar(); });
    vigia.observe(o.cuerpo, { childList: true });
    ESTADO.vigia = vigia;
  }

  /* Al girar el teléfono cambia el ancho, y lo que se midió al montar queda
     mal: el escenario corto o salido, el monte lejos del borde, la marca de
     agua tejida para otro ancho. Se monta otra vez con lo mismo. Solo cuando
     cambia el ANCHO: en el teléfono el alto cambia a cada rato (la barra de
     direcciones sube y baja al mover la pantalla) y eso no mueve nada. */
  function oirElAncho(win) {
    if (ESTADO.oyeAncho || typeof win.addEventListener !== 'function') return;
    ESTADO.oyeAncho = true;
    var reloj = 0;
    win.addEventListener('resize', function () {
      clearTimeout(reloj);
      reloj = setTimeout(function () {
        var u = ESTADO.ultimo;
        if (!u || (win.innerWidth || 0) === ESTADO.ancho) return;
        montar(u);
      }, 300);
    }, { passive: true });
  }

  function montar(o) {
    o = o || {};
    var doc = o.doc || (typeof document !== 'undefined' ? document : null);
    var win = o.ventana || (typeof window !== 'undefined' ? window : null);
    desmontar();
    if (!doc || !win || !o.cuerpo) return { agua: 0, papa: false };
    if (!hojaLista(doc, win)) return { agua: 0, papa: false };
    ESTADO.ultimo = o;
    ESTADO.ancho = win.innerWidth || 0;
    try { oirElAncho(win); } catch (e) {}
    try { vigilarSalida(o, win); } catch (e) {}
    var quieto = !!o.menosMovimiento;
    var nombre = nombreCorto(o.nombre);
    var agua = 0;
    try { agua = montarAgua({ doc: doc, ventana: win, cuerpo: o.cuerpo, nombre: nombre, quieto: quieto }); } catch (e) { agua = 0; }
    if (o.navidad) {
      try { armarCuandoSeVea(o, { doc: doc, ventana: win, cabecera: o.cabecera, nombre: nombre, quieto: quieto }, 0); }
      catch (e) { ESTADO.papa = null; }
    }
    return { agua: agua, papa: !!ESTADO.papa };
  }

  return {
    VERSION: VERSION, SALUDO: SALUDO, CADA_CAJA_MS: CADA_CAJA_MS, PRIMERA_CAJA_MS: PRIMERA_CAJA_MS,
    MAX_CHISPAS: MAX_CHISPAS, MONTE: MONTE,
    escaparXml: escaparXml, nombreCorto: nombreCorto, tejaDeAgua: tejaDeAgua,
    trayecto: trayecto, posicionEn: posicionEn, cuadrosAAnimacion: cuadrosAAnimacion,
    letraDeLaNube: letraDeLaNube,
    montar: montar, desmontar: desmontar,
    /* Para el arnés y las pruebas. */
    _estado: ESTADO
  };
});
