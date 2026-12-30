/* ============================================================================
 * LOS VIDEOS, DENTRO DE LA APP Y DEL REGISTRO — 30 de diciembre de 2026
 *
 * «¿Para qué sirve?» y «Cómo funciona» vivían solo en la página pública. Quien
 * llega por el enlace del registro no pasa por ella, y quien ya tiene su cuenta
 * tampoco vuelve: no los veían nunca. Aquí se ofrecen también en play/ y en
 * app/socio.html. Son LOS MISMOS archivos (medios/, herramientas/videos/) y los
 * pone a andar el mismo app/videos.js; esto solo pone las miniaturas y el cuadro
 * donde se ven.
 *
 *   tarjeta({ altas })   las dos miniaturas, una al lado de la otra. Echadas, o
 *                        paradas en el celular (`altas`) donde hay que convencer.
 *   renglon(cual, dicho) una sola, chiquita, donde no cabe más o no hay que
 *                        distraer.
 *   crear({ … })         el que oye los toques y abre el cuadro. Uno por página.
 *
 * LO QUE NO SE DESHACE:
 *
 *   · NO GASTA DATOS SIN PERMISO. Se baja la foto, y solo cuando la persona se
 *     acerca a ella. El video, cuando lo toca.
 *   · UN CUADRO QUE TAPA TODO, y no el video metido en la tarjeta como en la
 *     página pública: ahí la columna mide 320 px y lo que el video trae escrito
 *     no se alcanza a leer. Es un <dialog> del navegador: tapa hasta la barra de
 *     abajo, y lo de atrás no recibe toques ni lo lee el lector de pantalla.
 *   · LA FLECHA DE ATRÁS DEL CELULAR CIERRA EL VIDEO, NO LA APP. Al abrirlo se
 *     anota un paso en el historial, y volver lo gasta. «Cerrar» también lo
 *     gasta: si se quedara, el siguiente «atrás» no haría nada.
 *   · EL BOTÓN DEL FINAL ESPERA A QUE EL HISTORIAL VUELVA antes de llevar a
 *     ninguna parte. history.back() no es en el acto: si el registro se abriera
 *     primero, la vuelta se llevaría su «#registro» de la dirección, y una
 *     recarga (la cámara de un teléfono barato la provoca) sacaría a la persona
 *     del registro.
 *   · MIENTRAS ESTÁ ABIERTO, `abierto()` dice que sí, y la página no se recarga
 *     sola debajo (SE ACTUALIZA SOLA).
 *   · SIN ESTO NO SE PIERDE NADA. Si este archivo no llega, no hay miniaturas. Si
 *     el navegador no tiene <dialog> o no pasa MP4, la miniatura es un enlace al
 *     archivo, en otra pestaña: el registro puede ir por la mitad.
 *
 * No guarda nada en el teléfono ni le cuenta a nadie quién lo vio.
 *
 * Vigila: pruebas/los-videos-en-la-app.test.js — que duren y digan lo mismo que
 * la página, dónde salen, y cada manera de cerrarlo.
 * ==========================================================================*/
/* La firma de llegada (ver «¿LLEGÓ LO QUE PEDÍ?» en las páginas). */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./videos.js'));
  else raiz.VideosApp = fabrica(raiz.VideosTG || null);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (VT) {
  'use strict';

  /* play/ y app/ están a un piso de medios/: la misma dirección sirve en las dos. */
  var MEDIOS = '../medios/';
  var REGISTRO = '../play/#registro';
  /* Cuánto se espera a que el navegador avise que ya volvió. Los de siempre
     tardan unos milisegundos; el de adentro de otra app puede no avisar nunca. */
  var ESPERA_MS = 400;

  var VIDEOS = {
    'para-que-sirve': {
      titulo: '¿Para qué sirve?', entero: '¿Para qué sirve Tu Garantía?', segundos: 47,
      texto: 'Mira para qué sirve Tu Garantía: https://tugarantia.net/#video'
    },
    'como-funciona': {
      titulo: 'Cómo funciona', entero: 'Cómo funciona Tu Garantía', segundos: 51,
      texto: 'Mira cómo funciona Tu Garantía: https://tugarantia.net/como-funciona.html#video'
    }
  };
  var ORDEN = ['para-que-sirve', 'como-funciona'];

  function archivo(cual, forma, tipo) { return MEDIOS + cual + '-' + forma + '.' + tipo; }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  /* ------------------------------------------------------------ lo que se pinta */
  function dura(v) { return v.segundos + ' segundos'; }
  /* A quien no ve la pantalla se le dice que es un video, cuánto dura y que suena. */
  function dichoEntero(v) {
    return 'Ver el video: ' + v.entero + (/[?.!]$/.test(v.entero) ? ' ' : '. ') + 'Dura ' + dura(v) + ', con voz y música';
  }
  function foto(cual, forma, enCelular) {
    var img = '<img src="' + archivo(cual, forma, 'webp') + '" ' +
      (forma === 'celular' ? 'width="720" height="1280"' : 'width="1280" height="720"') +
      ' alt="" loading="lazy" decoding="async">';
    return enCelular
      ? '<picture><source media="(max-width:700px)" srcset="' + archivo(cual, 'celular', 'webp') + '">' + img + '</picture>'
      : img;
  }
  function enlaceMini(cual, clase, dentro) {
    return '<a class="' + clase + '" data-vt="' + cual + '" href="' + archivo(cual, 'celular', 'mp4') + '" ' +
      'target="_blank" rel="noopener noreferrer" aria-label="' + esc(dichoEntero(VIDEOS[cual])) + '">' + dentro + '</a>';
  }
  var ANDAR = '<span class="vt-play" aria-hidden="true"></span>';

  /** Las dos miniaturas. `altas`: paradas en el celular. */
  function tarjeta(o) {
    var altas = !!(o && o.altas);
    return '<div class="card"><h3 class="tit">Míralo en video</h3>' +
      '<div class="vt-dos' + (altas ? ' vt-altas' : '') + '">' + ORDEN.map(function (cual) {
        var v = VIDEOS[cual];
        return enlaceMini(cual, 'vt-mini',
          '<span class="vt-foto">' + foto(cual, 'computador', altas) + ANDAR + '</span>' +
          '<b>' + esc(v.titulo) + '</b><small>' + dura(v) + '</small>');
      }).join('') + '</div></div>';
  }

  /** Una sola, en un renglón. `dicho`: con qué palabras se ofrece ahí. */
  function renglon(cual, dicho) {
    var v = VIDEOS[cual];
    if (!v) return '';
    return enlaceMini(cual, 'card vt-renglon',
      '<span class="vt-foto">' + foto(cual, 'celular') + ANDAR + '</span>' +
      '<span class="vt-dicho"><b>' + esc(dicho || v.titulo) + '</b><small>Video de ' + dura(v) + '</small></span>');
  }

  /* Un toque con Ctrl, con la rueda o en otra pestaña es de la persona: que lo abra ella. */
  function esToqueSencillo(e) {
    return !e.defaultPrevented && !e.button && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  }
  /* El primero, del toque para arriba, que cumple. Sin closest(): el toque puede caer en un texto. */
  function subiendo(desde, hasta, cumple) {
    for (var n = desde; n && n !== hasta; n = n.parentNode) if (cumple(n)) return n;
    return null;
  }
  function tieneClase(n, clase) { return typeof n.className === 'string' && (' ' + n.className + ' ').indexOf(' ' + clase + ' ') >= 0; }

  /**
   * El que oye los toques y abre el cuadro. Uno por página.
   *   doc, ventana   los de la página
   *   pedir(cual)    a dónde lleva el botón del final, con el cuadro ya cerrado
   *   mandar(video)  el texto para WhatsApp; sin esto, el de la página pública
   *   videos         app/videos.js (para las pruebas)
   */
  function crear(o) {
    o = o || {};
    var doc = o.doc, ventana = o.ventana, V = 'videos' in o ? o.videos : VT;
    var d = null;   // lo que está abierto: { caja, cual, parado, de, anotado, cerrando, luego, reloj }

    /* Se pregunta al tocar y no al abrir la página: crear un <video> de más en cada
       arranque no le sirve a quien nunca toca uno. */
    function sePuede() {
      if (!V || typeof V.poner !== 'function' || !doc || !doc.body) return false;
      var c = doc.createElement('dialog'), v = doc.createElement('video');
      return !!c && typeof c.showModal === 'function' && !!v && typeof v.canPlayType === 'function' && !!v.canPlayType('video/mp4');
    }
    /* Más alta que ancha, parado: en un celular o en una tableta de pie. Se decide una
       sola vez, al abrir: si el teléfono se voltea, el video no puede cambiar de archivo
       por la mitad. */
    function vaParado() { return !((ventana.innerWidth || 0) > (ventana.innerHeight || 0)); }

    function el(etiqueta, clase, atributos, texto) {
      var e = doc.createElement(etiqueta), n;
      if (clase) e.className = clase;
      for (n in atributos || {}) e.setAttribute(n, atributos[n]);
      if (texto) e.textContent = texto;
      return e;
    }

    function armar(cual, parado) {
      var v = VIDEOS[cual], forma = parado ? 'celular' : 'computador';
      var caja = el('dialog', 'vt ' + (parado ? 'vt-parado' : 'vt-acostado') + ' vt-' + cual, { 'aria-labelledby': 'vtTitulo' });
      var barra = caja.appendChild(el('div', 'vt-barra'));
      barra.appendChild(el('h2', '', { id: 'vtTitulo' }, v.titulo));
      barra.appendChild(el('button', 'vt-cerrar', { type: 'button' }, 'Cerrar'));
      /* El mismo enlace con foto de la página pública: app/videos.js lo cambia por el
         video, y si no carga lo devuelve con su aviso. `data-pide` es lo que hace salir
         el botón de verdad al final; a dónde lleva lo decide la página (pedir). */
      var marco = caja.appendChild(el('div', 'vt-marco'));
      var enlace = marco.appendChild(el('a', 'cine', {
        href: archivo(cual, 'celular', 'mp4'), 'data-celular': archivo(cual, 'celular', 'mp4'),
        'data-computador': archivo(cual, 'computador', 'mp4'), 'data-titulo': v.entero, 'data-pide': REGISTRO,
        'aria-label': dichoEntero(v)
      }));
      enlace.appendChild(el('img', '', { src: archivo(cual, forma, 'webp'), alt: '' }));
      enlace.appendChild(el('span', 'vt-play', { 'aria-hidden': 'true' }));
      caja.appendChild(el('a', 'vt-mandar', {
        target: '_blank', rel: 'noopener noreferrer',
        href: 'https://wa.me/?text=' + encodeURIComponent((typeof o.mandar === 'function' && o.mandar(v)) || v.texto)
      }, 'Mandarlo por WhatsApp'));
      return caja;
    }

    /* Pone el video en su sitio y lo echa a andar. Dentro del toque: un teléfono solo
       deja sonar lo que la persona acaba de pedir. */
    function andar() {
      var enlace = d.caja.querySelector('.cine'), parado = d.parado;
      V.poner(enlace, doc, { matchMedia: function () { return { matches: parado }; } });
    }

    function abrir(cual, de) {
      if (d) return true;                 // ya hay uno, o se está cerrando: ese toque no abre nada más
      if (!VIDEOS[cual] || !sePuede()) return false;
      var parado = vaParado(), caja = armar(cual, parado);
      doc.body.appendChild(caja);
      try { caja.showModal(); } catch (e) { doc.body.removeChild(caja); return false; }
      d = { caja: caja, cual: cual, parado: parado, de: de || null, anotado: false, cerrando: false, luego: null, reloj: 0 };
      caja.addEventListener('click', alTocarAdentro);
      caja.addEventListener('close', alCerrarlo);
      quieta(true);
      try {
        ventana.history.pushState({ video: 1 }, '');
        d.anotado = true;
        ventana.addEventListener('popstate', alVolver);
      } catch (e) { /* sin historial: queda «Cerrar» */ }
      andar();
      return true;
    }

    /* Lo de atrás no se corre con el dedo mientras el cuadro está encima. */
    function quieta(si) {
      var h = doc.documentElement, suyas;
      if (!h) return;
      suyas = String(h.className || '').split(/\s+/).filter(function (c) { return c && c !== 'vt-abierto'; });
      if (si) suyas.push('vt-abierto');
      h.className = suyas.join(' ');
    }

    function alTocarAdentro(e) {
      if (!d || !esToqueSencillo(e)) return;
      var caja = d.caja, en = e.target;
      if (subiendo(en, caja, function (n) { return tieneClase(n, 'vt-cerrar'); })) { e.preventDefault(); return cerrar(); }
      if (subiendo(en, caja, function (n) { return tieneClase(n, 'cine-pide'); })) {
        var cual = d.cual;
        e.preventDefault();
        return cerrar(function () { if (typeof o.pedir === 'function') o.pedir(cual); });
      }
      /* La foto que volvió porque no cargó: otra vez, sin salir del cuadro. */
      if (subiendo(en, caja, function (n) { return tieneClase(n, 'cine') && n.getAttribute('data-pide'); })) { e.preventDefault(); return andar(); }
      /* Afuera del video, en el computador. En el celular no: ahí cae el dedo sin querer. */
      if (en === caja && !d.parado) cerrar();
    }

    /* Lo cerró el navegador: Esc, o la flecha de atrás en un Android que ya cierra
       los cuadros solo (y entonces NO gasta el paso que se anotó). */
    function alCerrarlo() { cerrar(); }

    function alVolver() {
      if (!d) return;
      d.anotado = false;
      if (d.cerrando) return acabar();
      cerrar();
    }

    /** Cierra. `luego` corre cuando la página ya está otra vez en su sitio. */
    function cerrar(luego) {
      if (!d || d.cerrando) return;
      d.cerrando = true;
      d.luego = luego || null;
      callar(d.caja);
      quieta(false);
      if (!d.anotado) return acabar();
      d.reloj = ventana.setTimeout(acabar, ESPERA_MS);
      try { ventana.history.back(); } catch (e) { acabar(); }
    }

    /* El sonido se corta YA, y el video se deja de bajar: quitar el cuadro no basta,
       un <video> suelto puede seguir sonando y gastando datos. */
    function callar(caja) {
      var v = caja.querySelector('video');
      if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { /* ya no se ve ni se oye */ } }
      caja.removeEventListener('close', alCerrarlo);
      try { if (caja.open) caja.close(); } catch (e) { /* se quita igual */ }
      if (caja.parentNode) caja.parentNode.removeChild(caja);
    }

    function acabar() {
      var era = d;
      if (!era) return;
      d = null;
      ventana.clearTimeout(era.reloj);
      ventana.removeEventListener('popstate', alVolver);
      if (era.luego) return era.luego();
      /* El teclado vuelve a la miniatura, si la pantalla de atrás no cambió. */
      try { if (era.de && doc.contains(era.de)) era.de.focus({ preventScroll: true }); } catch (e) { /* sin foco se sigue igual */ }
    }

    /* Un solo oído para toda la página: las miniaturas se pintan y se borran con cada
       pantalla, y engancharlas una por una dejaría sin video a la que se pinte después. */
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('click', function (e) {
        if (!esToqueSencillo(e)) return;
        var a = subiendo(e.target, doc, function (n) { return typeof n.getAttribute === 'function' && !!n.getAttribute('data-vt'); });
        if (a && abrir(a.getAttribute('data-vt'), a)) e.preventDefault();
      });
    }

    return { abrir: abrir, cerrar: cerrar, abierto: function () { return !!d; } };
  }

  return { VIDEOS: VIDEOS, tarjeta: tarjeta, renglon: renglon, crear: crear };
});
