/* ============================================================================
 * EL LABORATORIO DEL CHAT — 20 de noviembre de 2026
 *
 * Joan: «desde el crm habilítame en la pestaña de chat dos pantallas de
 * celular y dos cuentas para probar el chat de la app, que al momento de usar
 * una pantalla para enviar un mensaje también pueda ver cómo lo vería la otra
 * parte y así poder ir viendo lo que toca arreglar o ajustar».
 *
 * Dos celulares dentro de 💬 Chat, uno al lado del otro:
 *
 *   IZQUIERDA — un CLIENTE DE PRUEBA dentro de la app de verdad. Por defecto
 *   app/socio.html, que es la que abre el APK (android/LEEME.md, 18-ago); con
 *   el selector, play/ o platachat/. No es una copia ni un dibujo: es la misma
 *   página que tiene el cliente, traída del sitio en ese momento.
 *
 *   DERECHA — «Tu celular»: panel/espejo.html tal cual, con la conexión de
 *   este computador. Decisión de Joan (20-nov): la otra parte es ÉL, no un
 *   asesor de prueba. Por eso hace falta UNA sola cuenta nueva.
 *
 * EL AISLAMIENTO ES LO ÚNICO DELICADO. Las tres apps y el CRM viven en el
 * mismo origen (tugarantia.net) y comparten el localStorage. Si el cliente de
 * prueba guardara su sesión donde la guarda un cliente de verdad
 * (socio_cuenta, play_sesion), al abrir la app en este computador Joan
 * entraría como el cliente de prueba, y lo que la app escriba caería encima
 * de lo suyo. Por eso el celular izquierdo NO se carga con src=: se trae el
 * HTML, se le pone delante un guión que cambia localStorage y sessionStorage
 * por un almacén con el prefijo «lab:cliente:» (sobre el almacenamiento de
 * verdad, para que la sesión de prueba sobreviva a una recarga), se le apaga
 * IndexedDB y se carga con srcdoc, que hereda el origen. El celular derecho
 * NO lleva nada de eso: ES la vista de Joan, con su clave.
 *
 * Lo que este archivo NO hace, a propósito:
 *   - No guarda la contraseña del cliente de prueba en ninguna parte. Se ve
 *     en pantalla mientras el CRM está abierto, y la sesión sigue viva en
 *     «lab:cliente:» aunque se recargue.
 *   - No acepta como cliente de prueba un celular que no empiece por 399:
 *     ningún móvil colombiano empieza así (es la costumbre de las
 *     migraciones), y «Borrar todo lo de prueba» llama a
 *     borrar_cuenta_de_pruebas, que borra cualquier número que empiece por 3.
 *     Con un número de verdad borraría a un cliente.
 *   - No toca la base por su cuenta: crea la cuenta con el mismo
 *     /auth/v1/signup abierto que usan los clientes, y borra con la función
 *     que ya existe (base/20260922e) y, antes, con la misma limpieza de la
 *     historia laboral de pensiones que hace «🧪 Borrar y repetir» del CRM
 *     (borrarPensionAntes). Ningún SQL nuevo.
 *
 * Funciona como módulo de Node (las pruebas) y como window.LaboratorioChat en
 * el CRM. Las piezas puras van arriba; la pantalla, abajo, en abrir().
 * ==========================================================================*/
/* 2-dic-2026 — la firma de llegada, como cada .js que una página pide con
   ?v=. Desde que «🧪 Borrar y repetir» de Registrados usa la revisión de la
   cédula de este archivo, el CRM nuevo con el laboratorio-chat.js de la v174
   (caché HTTP de 10 min o el service worker anterior) ya no es inofensivo:
   por eso crm.html lo pide con ?v= y, si no llega ESTE, no arranca. Va
   PRIMERO a propósito: firma que llegó este archivo; si más abajo algo
   revienta en algún teléfono, eso no es mezclar versiones. En Node no hay
   document y no hace nada. Ver «¿LLEGÓ LO QUE PEDÍ?» en las páginas y la nota
   de v139 en sw.js. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  var M = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else raiz.LaboratorioChat = M;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Todo lo del laboratorio en el almacenamiento de verdad empieza por «lab:».
     Así «Borrar todo lo de prueba» puede barrerlo sin saber qué llaves usa
     cada app, y nada de una app real empieza así. */
  var RAIZ_LAB = 'lab:';
  var PREFIJO = 'lab:cliente:';
  var LLAVE_ESTADO = 'lab:estado';

  /* Las tres puertas del cliente. Los id son los de la tarjeta «Entrar» de
     cada app (pintarEntrar en socio.html y en play/; platachat/index.html). */
  /* `dondeChat`: dónde le queda el chat a un cliente de prueba (una cuenta
     sin juntar) en cada app. En la del APK no hay pestaña: socio.html le pinta
     la pantalla «sin juntar» con el chat debajo (pintarSinJuntar). */
  var APPS = {
    socio: { nombre: 'La app del APK', ruta: '../app/socio.html',
             cel: 'inCel', clave: 'inClave', boton: 'btnEntrar',
             dondeChat: 'su chat sale en su misma pantalla, bajando' },
    play: { nombre: 'El registro abierto (play/)', ruta: '../play/index.html',
            cel: 'inTel', clave: 'inClave', boton: 'btnEntrar',
            dondeChat: 'su chat está en la pestaña «Chat»' },
    platachat: { nombre: 'PlataChat', ruta: '../platachat/index.html',
                 cel: 'inCelular', clave: 'inClave', boton: 'btnEntrar',
                 dondeChat: 'su chat está en la pestaña «Chats»' }
  };

  /* ---------------------------------------------------------------------
     EL CELULAR DE PRUEBA
     ------------------------------------------------------------------- */
  /** El celular de prueba en 10 dígitos, o null si no es de prueba. Acepta
      el 57 delante, como el resto del sitio. */
  function celularDePrueba(texto) {
    var d = String(texto == null ? '' : texto).replace(/\D/g, '');
    if (d.length === 12 && d.indexOf('57') === 0) d = d.slice(2);
    return /^399\d{7}$/.test(d) ? d : null;
  }

  /** Uno nuevo al azar: 399 y siete cifras. `azar` es para las pruebas. */
  function celularNuevo(azar) {
    var r = typeof azar === 'function' ? azar : Math.random;
    var c = '399';
    for (var i = 0; i < 7; i++) c += String(Math.min(9, Math.floor(r() * 10)));
    return c;
  }

  /* ---------------------------------------------------------------------
     EL ALMACÉN CON PREFIJO. Tiene la forma de un Storage (getItem, setItem,
     removeItem, clear, key, length) y escribe en el de verdad con el prefijo
     delante. clear() borra SOLO lo suyo: si la app del cliente llama a
     localStorage.clear() —«Salir» lo hace en algunas apps—, no se lleva la
     cartera de Joan.
     ------------------------------------------------------------------- */
  function almacenConPrefijo(real, prefijo) {
    function propias() {
      var ks = [];
      for (var i = 0; i < real.length; i++) {
        var k = real.key(i);
        if (k != null && k.indexOf(prefijo) === 0) ks.push(k);
      }
      return ks;
    }
    var a = {
      getItem: function (k) { return real.getItem(prefijo + String(k)); },
      setItem: function (k, v) { real.setItem(prefijo + String(k), String(v)); },
      removeItem: function (k) { real.removeItem(prefijo + String(k)); },
      clear: function () { propias().forEach(function (k) { real.removeItem(k); }); },
      key: function (i) { var k = propias()[i]; return k == null ? null : k.slice(prefijo.length); }
    };
    Object.defineProperty(a, 'length', { get: function () { return propias().length; } });
    return a;
  }

  /* ---------------------------------------------------------------------
     LO QUE CORRE DENTRO DEL CELULAR IZQUIERDO, antes que cualquier guión de
     la app. Se manda como texto (toString), así que no puede usar nada de
     este archivo que no reciba por parámetro.

     - localStorage y sessionStorage: con prefijo (cada uno sobre el suyo).
     - IndexedDB: apagado. socio.html y play/ barren ahí, al abrir, la cola de
       la historia laboral de CUALQUIER cuenta del aparato (HL.guardadero); el
       cliente de prueba no tiene por qué tocar la de nadie. Las dos apps ya
       saben andar sin IndexedDB (lo leen con try y aceptan null).
     - Los enlaces: con <base> puesto, un href="#algo" ya no es «este mismo
       documento» sino la CARPETA de verdad (/app/#algo), y seguirlo sacaría al
       cliente de prueba del laboratorio CON el almacenamiento de verdad. Se
       atajan: el # se queda aquí, y otra página del sitio se le pide al
       laboratorio para que la traiga igual de aislada.
       2-dic-2026 (revisión de la v174) — SE ATAJAN DESPUÉS DE LA APP, no
       antes. Hasta hoy el guardián escuchaba en captura: corría antes que el
       onclick de la app, comparaba la carpeta con el archivo, y «Salir» y
       «Cambiar mi contraseña» de socio.html (<a href="#" onclick="salir();
       return false">) se tomaban por OTRA página: el laboratorio quitaba el
       celular antes de que salir() corriera, y pedía /app/, que no existe
       (404, con «Revisa el internet»). Ahora escucha en burbuja, en la
       ventana: si el onclick de la app ya decidió (return false), se respeta.
       Y la carpeta cuenta como «aquí».
     - Lo que no es un enlace (location.href = …, un formulario) se ataja con
       la Navigation API donde la hay (Chrome y Edge desde la 102). Donde no,
       alCargarIzquierdo trae la página de vuelta después, y lo dice.
     - El # con el que se pidió la página (play/#registro) se pone a mano: un
       srcdoc no tiene dirección propia.
     ------------------------------------------------------------------- */
  function instalar(win, prefijo, hacerAlmacen, hash) {
    var L = null, S = null;
    try { L = hacerAlmacen(win.localStorage, prefijo); } catch (e) { L = null; }
    try { S = hacerAlmacen(win.sessionStorage, prefijo); } catch (e) { S = null; }
    try { Object.defineProperty(win, 'localStorage', { configurable: true, get: function () { return L; } }); } catch (e) {}
    try { Object.defineProperty(win, 'sessionStorage', { configurable: true, get: function () { return S; } }); } catch (e) {}
    try { Object.defineProperty(win, 'indexedDB', { configurable: true, get: function () { return null; } }); } catch (e) {}
    win.__LAB_CHAT__ = { prefijo: prefijo };
    if (hash) {
      try { win.history.replaceState(null, '', 'about:srcdoc' + hash); } catch (e) {}
    }
    var d = win.document;
    if (!d || !win.addEventListener) return;
    /* Adónde lleva una dirección vista desde este celular: 'fuera' (otro
       sitio: wa.me, tiendas; que salga como siempre), 'aqui' (este mismo
       documento: solo cambia el #) u 'otra' (otra página del sitio, que el
       laboratorio trae aislada). La carpeta del <base> es «aquí»: es adonde
       resuelve un href="#…", y en play/ la carpeta ES la página. */
    function destino(href) {
      var u, casa;
      try { u = new win.URL(href, d.baseURI); casa = new win.URL(d.baseURI); } catch (e) { return null; }
      if (u.origin !== casa.origin) return { tipo: 'fuera' };
      var sin = u.href.split('#')[0];
      var aqui = d.documentElement && d.documentElement.getAttribute('data-lab-pagina');
      if (sin === aqui || sin === casa.href.split('#')[0]) return { tipo: 'aqui', hash: u.hash };
      return { tipo: 'otra', href: u.href };
    }
    function irA(x) {
      if (x.tipo === 'aqui') {
        if (x.hash && x.hash !== '#') win.location.hash = x.hash;
        return;
      }
      var lab = null;
      try { lab = win.parent && win.parent.LaboratorioChat; } catch (e) { lab = null; }
      if (lab && lab.navegar) lab.navegar(x.href);
    }
    win.addEventListener('click', function (ev) {
      if (ev.defaultPrevented || ev.button) return;      // la app ya decidió (return false)
      var t = ev.target, a = null;
      while (t && t !== d) { if (t.tagName === 'A' && t.getAttribute('href') != null) { a = t; break; } t = t.parentNode; }
      if (!a) return;
      var objetivo = (a.getAttribute('target') || '').toLowerCase();
      if (objetivo && objetivo !== '_self') return;      // otra pestaña: no es este celular
      var x = destino(a.getAttribute('href'));
      if (!x || x.tipo === 'fuera') return;
      ev.preventDefault();
      irA(x);
    }, false);
    var nav = win.navigation;
    if (nav && typeof nav.addEventListener === 'function') {
      nav.addEventListener('navigate', function (e) {
        try {
          /* Lo del mismo documento (el #, pushState) y lo que no se puede
             frenar sigue su camino; recargar el srcdoc es 'fuera' (about:). */
          if (!e.cancelable || e.downloadRequest || !e.destination || e.destination.sameDocument) return;
          var x = destino(e.destination.url);
          if (!x || x.tipo === 'fuera') return;
          e.preventDefault();
          irA(x);
        } catch (er) {}
      });
    }
  }

  /* ---------------------------------------------------------------------
     «TU CELULAR» (espejo.html), con el almacenamiento DE VERDAD salvo una
     llave: la sesión de la nube del Panel ('joan_panel_sesion').
     2-dic-2026 (revisión de la v174) — con esa sesión, espejo.html, al abrir,
     baja la nube entera a 'joan_panel_espejo' (dos copias de la cartera), en
     el mismo cajón de unos 5 millones de caracteres donde el CRM guarda la
     suya. Si el cajón se llena, el CRM guarda sin las fotos (guardarSinFotos),
     y las que Joan toma con su cámara no están en la nube. Para el chat no
     hace falta: en este computador espejo usa la clave (chatCfg), que es lo
     que el CRM ya tiene. Así que aquí no ve esa sesión: ni la lee, ni la
     escribe, ni la borra. Lo demás pasa tal cual, como hasta hoy.
     ------------------------------------------------------------------- */
  var LLAVES_QUE_TU_CELULAR_NO_VE = ['joan_panel_sesion'];
  function almacenSinLlaves(real, ocultas) {
    function oculta(k) { return ocultas.indexOf(String(k)) >= 0; }
    function visibles() {
      var ks = [];
      for (var i = 0; i < real.length; i++) {
        var k = real.key(i);
        if (k != null && !oculta(k)) ks.push(k);
      }
      return ks;
    }
    var a = {
      getItem: function (k) { return oculta(k) ? null : real.getItem(k); },
      setItem: function (k, v) { if (!oculta(k)) real.setItem(k, v); },
      removeItem: function (k) { if (!oculta(k)) real.removeItem(k); },
      /* Nunca se borra todo: es el almacenamiento de Joan. Solo lo visible. */
      clear: function () { visibles().forEach(function (k) { real.removeItem(k); }); },
      key: function (i) { var k = visibles()[i]; return k == null ? null : k; }
    };
    Object.defineProperty(a, 'length', { get: function () { return visibles().length; } });
    return a;
  }
  function instalarTuCelular(win, ocultas, hacerAlmacen) {
    var L = null;
    try { L = hacerAlmacen(win.localStorage, ocultas); } catch (e) { L = null; }
    if (L) { try { Object.defineProperty(win, 'localStorage', { configurable: true, get: function () { return L; } }); } catch (e) {} }
    win.__LAB_TU_CELULAR__ = { ocultas: ocultas.slice() };
  }
  function guionDeTuCelular() {
    return '<script>/* laboratorio del chat, tu celular (panel/laboratorio-chat.js) */(function(){' +
      'var hacerAlmacen=' + almacenSinLlaves.toString() + ';' +
      '(' + instalarTuCelular.toString() + ')(window,' + JSON.stringify(LLAVES_QUE_TU_CELULAR_NO_VE) + ',hacerAlmacen);' +
      '})();<\/script>';
  }

  function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  /** El guión de arriba, listo para ir dentro de la página. */
  function guionDelLaboratorio(prefijo, hash) {
    var h = (hash && hash !== '#') ? String(hash) : '';
    return '<script>/* laboratorio del chat (panel/laboratorio-chat.js) */(function(){' +
      'var hacerAlmacen=' + almacenConPrefijo.toString() + ';' +
      '(' + instalar.toString() + ')(window,' + JSON.stringify(prefijo) + ',hacerAlmacen,' +
      JSON.stringify(h).replace(/</g, '\\u003c') + ');' +
      '})();<\/script>';
  }

  /** La página de verdad con el <base> y el guión metidos justo después de
      <head>, antes que su primer guión (el de la «s» de https, en las tres). */
  function armarPagina(html, urlPagina, prefijo, hash) {
    return meterEnCabeza(html, urlPagina, guionDelLaboratorio(prefijo, hash));
  }
  /** espejo.html para el celular derecho: su <base> y su guión, igual de
      temprano (ver «TU CELULAR», arriba). */
  function armarTuCelular(html, urlPagina) {
    return meterEnCabeza(html, urlPagina, guionDeTuCelular());
  }
  function meterEnCabeza(html, urlPagina, guion) {
    var t = String(html || '');
    var limpia = String(urlPagina || '').split('#')[0];
    var base = limpia.slice(0, limpia.lastIndexOf('/') + 1);
    var cabeza = '<base href="' + escAttr(base) + '">' + guion;
    var marca = function (s) {
      /* La dirección de la página, para que el guión sepa qué # es «aquí». */
      return s.replace(/<html\b/i, '<html data-lab-pagina="' + escAttr(limpia) + '"');
    };
    var m = /<head\b[^>]*>/i.exec(t);
    if (m) {
      var i = m.index + m[0].length;
      return marca(t.slice(0, i)) + cabeza + t.slice(i);
    }
    return cabeza + t;
  }

  /* ---------------------------------------------------------------------
     LA MARCA «PRUEBA» EN LA LISTA DE CHATS DEL CRM. El hilo de una cuenta sin
     juntar se llama por su celular (llave_de_sesion), o '0' + celular si el
     número es el de una ficha. Se marca la fila de app/chat.js listaHTML por
     la llave que lleva su onclick, no por el nombre: el nombre lo cambia
     bandejaConNombres, la llave no.
     ------------------------------------------------------------------- */
  var RE_FILA_PRUEBA = /(\('0?399\d{7}'\)"><span class="ch-conv-quien">)/g;
  /* El estilo va EN la marca y no en una hoja que este archivo pegue al
     cargar: el CRM vigila lo que se le agrega a la página al arrancar (la
     guardia de ¿LLEGÓ LO QUE PEDÍ?), y una <style> puesta de entrada se
     contaba como el aviso de recargar. La hoja de abajo se pone solo al
     abrir el laboratorio. */
  var ESTILO_PRUEBA = 'display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.06em;' +
    'padding:1px 6px;border-radius:6px;background:var(--ambar-tinte);color:var(--ambar);' +
    'border:1px solid var(--ambar-medio);margin-right:4px;vertical-align:1px';
  function marcarPrueba(html) {
    return String(html == null ? '' : html).replace(RE_FILA_PRUEBA,
      '$1<span class="lab-prueba" style="' + ESTILO_PRUEBA + '" ' +
      'title="Cliente de prueba del laboratorio: su celular empieza por 399">PRUEBA</span> ');
  }

  /* ---------------------------------------------------------------------
     CREAR Y BORRAR. Reciben lo que necesitan (fetch, rpc, la conexión) para
     poder probarse sin red.
     ------------------------------------------------------------------- */
  /** El mismo /auth/v1/signup que usan los clientes, con la llave pública. */
  function crearCuenta(d, celular, clave) {
    var cel = celularDePrueba(celular);
    if (!cel) return Promise.resolve({ ok: false, motivo: 'celular' });
    if (String(clave || '').length < 8) return Promise.resolve({ ok: false, motivo: 'clave' });
    if (!d || !d.url || !d.anon || typeof d.fetch !== 'function') return Promise.resolve({ ok: false, motivo: 'nube' });
    var correo = d.correoDeTelefono ? d.correoDeTelefono(cel) : null;
    if (!correo) return Promise.resolve({ ok: false, motivo: 'nube', detalle: 'esta página no cargó completa. Recárgala (Ctrl+Shift+R)' });
    return d.fetch(d.url + '/auth/v1/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: d.anon },
      body: JSON.stringify({ email: correo, password: String(clave) })
    }).then(function (r) {
      return r.json().then(null, function () { return {}; }).then(function (j) {
        if (r.ok) return { ok: true, celular: cel, conSesion: !!(j && j.access_token) };
        var ya = /registered|already/i.test(JSON.stringify(j || {}));
        return { ok: false, motivo: ya ? 'existe' : 'nube',
                 detalle: r.status === 429 ? 'hubo muchos intentos seguidos. Espera unos minutos' : 'la nube no la aceptó. Vuelve a intentar en un momento' };
      });
    }, function () {
      return { ok: false, motivo: 'red', detalle: 'no hubo conexión. Revisa el internet' };
    });
  }

  /** Las llaves «lab:» de un Storage de verdad. */
  function llavesDelLab(almacen) {
    var ks = [];
    if (!almacen) return ks;
    for (var i = 0; i < almacen.length; i++) {
      var k = almacen.key(i);
      if (k != null && k.indexOf(RAIZ_LAB) === 0) ks.push(k);
    }
    return ks;
  }
  function limpiarLab(almacenes) {
    var n = 0;
    (almacenes || []).forEach(function (a) {
      llavesDelLab(a).forEach(function (k) { try { a.removeItem(k); n++; } catch (e) {} });
    });
    return n;
  }

  /** borrar_cuenta_de_pruebas con el celular de prueba y con NINGUNO más, y
      después lo de este computador. Si la nube dice que no, lo local se
      queda: sin el celular anotado no habría cómo volver a intentarlo.
      2-dic-2026 — `d.antes(cel)`, si viene, corre PRIMERO: es la limpieza de
      la historia laboral de pensiones (base/20261103), que
      borrar_cuenta_de_pruebas no conoce porque es de después. El CRM la
      corre antes en «🧪 Borrar y repetir» y aquí se respeta ese orden. Si
      falla, se cuenta (`pension`) y la cuenta se borra igual. */
  function borrarTodo(d, celular) {
    var cel = celularDePrueba(celular);
    if (!cel) return Promise.resolve({ ok: false, motivo: 'Ese celular no es de prueba (empieza por 399). No se borra.' });
    if (!d || typeof d.rpc !== 'function' || !d.clave) {
      return Promise.resolve({ ok: false, motivo: 'La nube no está conectada en este computador (Ajustes).' });
    }
    var pension = null;
    return Promise.resolve().then(function () {
      return typeof d.antes === 'function' ? d.antes(cel) : null;
    }).then(null, function (e) {
      return { error: (e && e.motivo) || 'la nube no contestó' };
    }).then(function (hp) {
      pension = hp || null;
      return d.rpc('borrar_cuenta_de_pruebas', { p_clave: d.clave, p_celular: cel });
    }).then(function (j) {
      if (!j || j.ok !== true) return { ok: false, motivo: (j && j.motivo) || 'La nube contestó que no.', respuesta: j, pension: pension };
      var locales = limpiarLab(d.almacenes);
      return { ok: true, respuesta: j, locales: locales, pension: pension };
    });
  }

  /* 2-dic-2026 (revisión de la v174) — ANTES DE BORRAR, LA CÉDULA.
     borrar_cuenta_de_pruebas no borra solo lo del celular: toma la cédula del
     registro más reciente de ese celular y borra TAMBIÉN las solicitudes y el
     chat que cuelgan de esa cédula (base/20260922e, pasos 3 y 4). Un cliente
     de prueba puede tener registro: desde el laboratorio se llega a play/ y a
     su «Registrarme», y registrar_abierto acepta una cédula que ya es de otra
     persona (solo la marca). Si Joan probó el registro con su cédula o con la
     de un cliente, «Borrar todo» se llevaba para siempre el chat y las
     solicitudes de esa persona, y el aviso decía «no se toca nada de ningún
     cliente de verdad».
     Se revisa con lo que ya hay, sin SQL nuevo, MIRANDO LO MISMO QUE LA BASE:
     · LA CÉDULA QUE USARÍA, Y SOLO ESA: la del registro más reciente de ese
       celular que tenga cédula («order by r.creado_en desc, r.id desc limit
       1»). Segunda vuelta de la revisión: con dos registros (uno descartado
       con la cédula de alguien y otro nuevo con una inventada), la base usa la
       nueva; negarse por la vieja decía algo falso y dejaba al cliente de
       prueba imborrable para siempre.
     · Si es el mismo 399, no hay nada aparte: eso ya se borra por el celular.
     · Si tiene forma de celular (3 y nueve dígitos, con 0 o 57 delante o
       sin nada; ninguna cédula colombiana es así), no se borra: en una
       cuenta sin juntar, el chat y las solicitudes cuelgan del CELULAR
       (llave_de_sesion), y ese número puede ser el de alguien.
     · Si es de alguien: de la cartera de este computador (fichaPorLlaveDelChat
       del CRM), de otro registro de la nube (otro celular con esa cédula), de
       la marca que la base le pone al registro cuya cédula ya estaba en otro
       (cedula_repetida_al_registrarse, base/20261020), o si YA HAY UNA
       CONVERSACIÓN con esa llave en el chat (chat_conversaciones: todas, sin
       tope, y sin marcar nada como visto; chat_de sí marca, por eso no se
       usa). Lo último ve lo que la cartera no: el chat de un cliente que se
       borró de la cartera, o una cartera vacía en un navegador que solo tiene
       la clave.
     · Lo que no se puede mirar sin SQL nuevo: las solicitudes de esa cédula
       (listar_solicitudes tiene tope y no busca por cédula). Por eso el
       aviso dice qué se revisó, no «no es de nadie».
     Ante la duda, no se borra: la prueba se queda y lo de la persona también.
     EL TOPE DE 200. listar_registros trae los 200 más nuevos de cada estado
     (base/supabase.sql, «limit 200»), no todos. Con una lista llena, lo que no
     vino puede ser justo un registro más reciente del cliente de prueba, o el
     de la persona con esa cédula. Entonces: el cliente de prueba tiene que ser
     más nuevo que lo más viejo que vino (con un día de holgura por el reloj
     de este computador), porque un registro suyo no puede ser anterior a él;
     y si se registró con una cédula, no se borra (no se puede asegurar que no
     sea de nadie). */
  var ESTADOS_DE_REGISTRO = ['nuevo', 'atendido', 'descartado'];
  var TOPE_REGISTROS = 200;
  var HOLGURA_DEL_RELOJ = 24 * 3600 * 1000;
  var FORMA_DE_CELULAR = /^(0|57)?3\d{9}$/;
  /* El mismo 399 escrito con 0 o 57 delante no es de nadie más: lo que cuelga
     de él es del cliente de prueba. Sin esto, la revisión le decía a Joan que
     su propio número de prueba «puede ser el de alguien». */
  function esElMismoCelular(x, cel) { return x === cel || (FORMA_DE_CELULAR.test(x) && x.slice(-10) === cel); }
  function revisarCedula(d, celular) {
    var cel = celularDePrueba(celular);
    if (!cel) return Promise.resolve({ ok: false, motivo: 'celular' });
    return revisarCedulaDelCelular(d, cel);
  }
  /* 2-dic-2026 — LA MISMA REVISIÓN, PARA CUALQUIER CELULAR. «🧪 Borrar y
     repetir» de Registrados (panel/crm.html, borrarParaProbar) llama a la
     misma función de la base que «Borrar todo lo de prueba», y no revisaba
     nada. Allá el número es el de una persona de verdad (Joan prueba el
     registro con el suyo o con el de alguien conocido), no un 399: la
     revisión no puede empezar exigiendo el 399. Acepta lo mismo que la base
     (los últimos 10 dígitos, y que empiecen por 3). Lo demás es idéntico, y
     por eso vive en un solo sitio: si mañana se revisa algo más, lo revisan
     los dos botones. */
  function revisarCedulaDelCelular(d, celular) {
    var cel = String(celular == null ? '' : celular).replace(/\D/g, '').slice(-10);
    if (!/^3\d{9}$/.test(cel)) return Promise.resolve({ ok: false, motivo: 'celular' });
    if (!d || typeof d.rpc !== 'function' || !d.clave) {
      return Promise.resolve({ ok: false, motivo: 'nube', detalle: 'la nube no está conectada en este computador: Ajustes' });
    }
    var diez = function (t) { return String(t == null ? '' : t).replace(/\D/g, '').slice(-10); };
    var digitos = function (t) { return String(t == null ? '' : t).replace(/\D/g, ''); };
    var tiempo = function (r) { var t = Date.parse(r && r.creado_en); return isFinite(t) ? t : -Infinity; };
    var marcada = function (r) {
      var h = r && r.huella;
      if (typeof h === 'string') { try { h = JSON.parse(h); } catch (e) { h = null; } }
      return !!(h && typeof h === 'object' && h.cedula_repetida_al_registrarse);
    };
    var pedidos = ESTADOS_DE_REGISTRO.map(function (est) {
      return d.rpc('listar_registros', { p_clave: d.clave, p_estado: est });
    });
    pedidos.push(d.rpc('chat_conversaciones', { p_clave: d.clave }));
    return Promise.all(pedidos).then(function (resp) {
      var n = ESTADOS_DE_REGISTRO.length, convs = resp[n], todos = [], llenas = [];
      for (var i = 0; i < n; i++) {
        if (!Array.isArray(resp[i])) return { ok: false, motivo: 'nube', detalle: 'la nube no devolvió la lista de registros' };
        todos = todos.concat(resp[i]);
        if (resp[i].length >= TOPE_REGISTROS) llenas.push({ estado: ESTADOS_DE_REGISTRO[i], filas: resp[i] });
      }
      if (!Array.isArray(convs)) return { ok: false, motivo: 'nube', detalle: 'la nube no devolvió la lista de conversaciones' };
      /* Tercera vuelta de la revisión — LO QUE ESTE BOTÓN NO ALCANZA. Si Joan
         le hizo al 399 una ficha en su cartera (para probar a un cliente con
         ficha), el chat del cliente de prueba cuelga de otra llave: '0' + el
         celular (cuenta sin juntar con el número de una ficha, ver
         llave_de_sesion) o la cédula de esa ficha (la subida del CRM le muda
         el hilo; chat_conversaciones trae el celular de la ficha). La base
         solo borra por el 399 y por la cédula del registro: esas
         conversaciones sobreviven. Desde aquí no se borran (la cédula de esa
         ficha la puso Joan, y puede ser cualquiera): se dicen, para que no
         crea que se fueron. */
      var bien = function (c) {
        var r = { ok: true, cedula: c };
        var restos = convs.filter(function (x) {
          var k = digitos(x && x.cedula);
          return k && k !== cel && k !== c && (k === '0' + cel || diez(x.celular) === cel);
        }).map(function (x) {
          /* Con su nombre: la lista de 💬 Chat no muestra llaves (ver quedan, en borrar). */
          return { llave: digitos(x.cedula), nombre: String(x.nombre || '').replace(/\s+/g, ' ').trim() };
        });
        if (restos.length) r.restos = restos;
        return r;
      };
      /* Los registros de ese celular que tienen cédula, del más reciente al
         más viejo, con el mismo desempate que la base. */
      var propios = todos.filter(function (r) { return r && diez(r.telefono) === cel && digitos(r.cedula); });
      propios.sort(function (a, b) { return (tiempo(b) - tiempo(a)) || ((Number(b.id) || 0) - (Number(a.id) || 0)); });
      var estados = llenas.map(function (x) { return x.estado; });
      if (llenas.length) {
        var creado = Number(d.creado) || 0;
        var cubierto = creado > 0 && llenas.every(function (x) {
          var masViejo = Infinity;
          x.filas.forEach(function (r) { var t = Date.parse(r && r.creado_en); if (t < masViejo) masViejo = t; });
          return masViejo < creado - HOLGURA_DEL_RELOJ;
        });
        var vista = propios.length ? digitos(propios[0].cedula) : '';
        if (!cubierto) return { ok: false, motivo: 'tope', cedula: esElMismoCelular(vista, cel) ? '' : vista, estados: estados };
      }
      if (!propios.length) return bien('');
      var c = digitos(propios[0].cedula);
      if (esElMismoCelular(c, cel)) return bien('');
      if (FORMA_DE_CELULAR.test(c)) return { ok: false, motivo: 'ajena', cedula: c, de: 'celular' };
      if (typeof d.fichaPorLlave !== 'function') return { ok: false, motivo: 'cartera', cedula: c };
      var ficha = null;
      try { ficha = d.fichaPorLlave(c); } catch (e) { return { ok: false, motivo: 'cartera', cedula: c }; }
      if (ficha) return { ok: false, motivo: 'ajena', cedula: c, de: 'tu cartera', quien: String(ficha.nombre || '').trim() };
      var otro = todos.filter(function (r) { return r && digitos(r.cedula) === c && diez(r.telefono) !== cel; })[0];
      if (otro) return { ok: false, motivo: 'ajena', cedula: c, de: 'otro registro', quien: String(otro.nombre || '').trim(), celular: diez(otro.telefono) };
      if (propios.some(function (r) { return digitos(r.cedula) === c && marcada(r); })) return { ok: false, motivo: 'ajena', cedula: c, de: 'marca' };
      var hilo = convs.filter(function (x) { return x && digitos(x.cedula) === c; })[0];
      if (hilo) return { ok: false, motivo: 'ajena', cedula: c, de: 'chat', quien: String(hilo.nombre || hilo.nombre_registro || '').trim() };
      if (llenas.length) return { ok: false, motivo: 'tope', cedula: c, estados: estados };
      return bien(c);
    }, function (e) {
      return { ok: false, motivo: 'nube', detalle: (e && e.motivo) || 'la nube no contestó' };
    });
  }
  /* Por qué no se borró, dicho para Joan. Segunda vuelta de la revisión de
     la v174: el aviso lo mandaba a Registrados sin más, y ahí, en la misma
     fila, estaba «🧪 Borrar y repetir», que llamaba a la MISMA función de la
     base sin mirar ninguna cédula; se decía cuál botón sí (✕) y cuál no.
     Desde el 2-dic ese botón revisa lo mismo que este (revisarCedulaDelCelular)
     y se negaría igual: queda solo el ✕, y decir «sin revisar» sería falso. */
  var NO_EN_REGISTRADOS = 'Si quieres quitar su registro de la lista, en Registrados tócale ✕.';
  /* Las conversaciones que quedan (r.restos de la revisión), nombradas como
     salen en la lista de 💬 Chat, que no muestra llaves: con nombre de ficha,
     el nombre (quienEs de app/chat.js); el hilo '0' + celular, por el número
     sin el 0 y «sin juntar» (quienEs, y quienEscribeLocal del CRM). Cuarta
     vuelta de la revisión de la v174: decía «03991234567 y 1098765», números
     que no salen en ninguna fila. La usan «Borrar todo lo de prueba» y, desde
     el 2-dic, «🧪 Borrar y repetir»: cada uno arma su frase alrededor. */
  function nombresDeLoQueQueda(restos, celular) {
    var cel = String(celular == null ? '' : celular).replace(/\D/g, '').slice(-10);
    var nombres = (restos || []).map(function (x) {
      if (x.nombre) return '«' + x.nombre + '»';
      if (x.llave === '0' + cel) return 'la del número ' + cel + ' que sale «sin juntar»';
      return '«Socio nuevo · ' + x.llave + '»';
    });
    return nombres.length > 1
      ? nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1]
      : (nombres[0] || '');
  }
  /* 2-dic-2026 — `o` deja que «🧪 Borrar y repetir» use estos mismos textos:
     allá no es «el cliente de prueba» sino la persona del registro (sujeto),
     lo que se queda es otra cosa (quedarse) y la otra salida es el ✕ de su
     propia fila (otraVia). Sin `o`, dice lo del laboratorio, palabra por
     palabra. Las piezas se juntan con un espacio y las vacías se saltan. */
  function textoDeRevision(r, o) {
    if (!r || r.ok) return '';
    var op = o || {};
    var sujeto = op.sujeto || 'el cliente de prueba';
    var quedarse = op.quedarse != null ? op.quedarse : 'El cliente de prueba se puede quedar: no le escribe a nadie.';
    var otraVia = op.otraVia != null ? op.otraVia : NO_EN_REGISTRADOS;
    var junto = function () {
      return Array.prototype.slice.call(arguments).filter(function (x) { return x; }).join(' ');
    };
    if (r.motivo === 'ajena' && r.de === 'celular') {
      return junto('No lo borro: ' + sujeto + ' se registró con el documento ' + r.cedula + ', que tiene forma de celular.',
        'En las cuentas que todavía no están juntas, el chat y las solicitudes cuelgan del celular: borrarlo podría ' +
        'llevarse lo de quien tenga ese número.', quedarse, otraVia);
    }
    if (r.motivo === 'ajena') {
      var dueno = r.de === 'marca'
        ? 'que ya estaba en el registro de otra persona cuando se registró (la nube lo marcó)'
        : r.de === 'chat'
          ? 'que ya tiene una conversación en tu chat' + (r.quien ? ' (' + r.quien + ')' : '')
          : 'que es de ' + (r.quien || 'alguien') + ' (' + r.de + (r.celular ? ', celular ' + r.celular : '') + ')';
      return junto('No lo borro: ' + sujeto + ' se registró con la cédula ' + r.cedula + ', ' + dueno + '.',
        'Borrarlo en la nube se llevaría también el chat y las solicitudes de esa cédula.', quedarse, otraVia);
    }
    if (r.motivo === 'tope') {
      var donde = (r.estados || []).map(function (e) { return '«' + e + '»'; }).join(' y ');
      var arranque = 'No lo borro: tienes más registros en ' + (donde || 'Registrados') + ' de los que la nube me deja ' +
        'revisar de una vez (' + TOPE_REGISTROS + ' por estado), ';
      return r.cedula
        ? junto(arranque + 'y ' + sujeto + ' se registró con la cédula ' + r.cedula + ': no puedo asegurar que no sea ' +
            'de alguien más, y borrarlo se llevaría también el chat y las solicitudes de esa cédula.', quedarse, otraVia)
        : junto(arranque + 'y no alcanzo a ver si ' + sujeto + ' se registró con la cédula de alguien.', quedarse);
    }
    if (r.motivo === 'cartera') {
      return 'No lo borro: se registró con la cédula ' + r.cedula + ' y no pude revisar tu cartera en este computador ' +
        'para saber si es de alguien. Recarga el CRM y vuelve a intentarlo.';
    }
    if (r.motivo === 'celular') return op.celular || 'Ese celular no es de prueba (empieza por 399). No se borra.';
    return 'No lo borro: no pude revisar con qué cédula se registró' + (r.detalle ? ' (' + r.detalle + ')' : '') +
      ', y sin eso podría llevarme lo de otra persona. Revisa la conexión y vuelve a intentarlo.';
  }

  /* Qué decir cuando no se pudo traer una página. Segunda vuelta de la
     revisión: cualquier respuesta que no fuera 200 decía «no está en el
     sitio», también un 503 pasajero de GitHub Pages (sw.js lo cuenta), y Joan
     podía creer que la publicación había borrado la app. Un 404 es «no está»;
     otro número, «el sitio falló»; sin número, la red. */
  function textoDeFalloAlTraer(e, paraVolver) {
    var http = e && e.http;
    if (http === 404) return 'Esa página no está en el sitio. Toca «↻ Recargar los dos»' + (paraVolver ? ' para volver a la app.' : '.');
    if (http) return 'El sitio falló un momento. Toca «↻ Recargar los dos» para intentar otra vez.';
    return 'Revisa el internet y toca «↻ Recargar los dos».';
  }

  /* Lo que la limpieza de pensiones contestó, en una línea. Las mismas tres
     salidas que lineaPensionBorrada del CRM: la base sin esa parte, un error
     (que se dice), o cuántos archivos se fueron. Sin respuesta, nada. */
  function lineaPension(hp) {
    if (!hp) return '';
    if (hp.falta) return ' · historia laboral de pensiones: tu base todavía no tiene esa parte';
    if (hp.error) return ' · historia laboral de pensiones: NO se borró (' + hp.error + ')';
    return ' · historia laboral de pensiones: ' + Number(hp.archivos || 0) + ' archivo(s)' +
      (Number(hp.autorizaciones || 0) ? ' y su autorización' : '');
  }

  /* `creado` (cuándo se creó el cliente de prueba, en milisegundos) solo sale
     si es un número de verdad: lo usa revisarCedula con las listas llenas. */
  function leerEstado(almacen) {
    try {
      var e = JSON.parse((almacen && almacen.getItem(LLAVE_ESTADO)) || '{}') || {};
      var r = { celular: celularDePrueba(e.celular), app: APPS[e.app] ? e.app : 'socio' };
      if (r.celular && Number(e.creado) > 0) r.creado = Number(e.creado);
      return r;
    } catch (x) { return { celular: null, app: 'socio' }; }
  }
  /* Solo el celular, la app y cuándo se creó. La contraseña, nunca (ver la
     cabecera). */
  function guardarEstado(almacen, e) {
    try {
      var g = { celular: celularDePrueba(e.celular), app: APPS[e.app] ? e.app : 'socio' };
      if (g.celular && Number(e.creado) > 0) g.creado = Number(e.creado);
      almacen.setItem(LLAVE_ESTADO, JSON.stringify(g));
    } catch (x) {}
  }

  /* =====================================================================
     LA PANTALLA. Solo en el navegador; las pruebas la arrancan con el CRM
     de verdad (pruebas/banco-panel.js).
     =================================================================== */
  var E = { celular: null, creado: null, app: 'socio', clave: '', abierto: false, pausado: false, vigia: null, pagina: '',
            borrando: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fn(nombre) { return (typeof window !== 'undefined' && typeof window[nombre] === 'function') ? window[nombre] : null; }
  function cfgNube() { var f = fn('sbCfg'); try { return f ? (f() || {}) : {}; } catch (e) { return {}; } }
  function nubeLista() { var c = cfgNube(); return !!(c.url && c.anon && c.clave); }

  function avisar(texto, tono) {
    var a = $('labAviso'); if (!a) return;
    a.className = 'lab-aviso' + (tono ? ' lab-' + tono : '');
    a.innerHTML = texto || '';
    a.hidden = !texto;
  }

  function estilo() {
    if (typeof document === 'undefined' || document.getElementById('labChatEstilo')) return;
    var s = document.createElement('style');
    s.id = 'labChatEstilo';
    s.textContent =
      '#labChat .lab-prueba{' + ESTILO_PRUEBA + '}' +
      '#labChat{margin-bottom:16px}' +
      '#labChat .lab-ctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}' +
      '#labChat .lab-ctl label{font-size:13px;font-weight:700;display:flex;gap:6px;align-items:center}' +
      '#labChat select,#labChat input{font:inherit;font-size:13px;padding:7px 10px;border-radius:8px;border:1px solid var(--linea);background:var(--papel)}' +
      '#labChat .lab-aviso{font-size:13px;padding:9px 12px;border-radius:9px;background:var(--azul-tinte);color:var(--tinta);margin:6px 0}' +
      '#labChat .lab-aviso.lab-ambar{background:var(--ambar-tinte);color:var(--ambar)}' +
      '#labChat .lab-celulares{display:flex;gap:22px;flex-wrap:wrap;justify-content:center;margin-top:8px}' +
      '#labChat figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:6px}' +
      '#labChat figcaption{font-size:12.5px;font-weight:700;color:var(--tinta-2)}' +
      '#labChat .lab-marco{width:375px;max-width:100%;height:740px;max-height:82vh;border-radius:34px;' +
        'background:var(--laca);padding:12px;box-shadow:0 8px 28px rgba(0,0,0,.18)}' +
      '#labChat .lab-marco iframe{width:100%;height:100%;border:0;border-radius:24px;background:var(--papel)}' +
      '#labChat .lab-pausa{display:flex;align-items:center;justify-content:center;height:100%;' +
        'color:var(--papel);font-size:13px;text-align:center;padding:20px}' +
      '#labChat .lab-nota{font-size:12.5px;color:var(--gris);margin-top:12px;line-height:1.5}' +
      '#labChat .lab-pie{font-size:12px;color:var(--ambar);max-width:375px;line-height:1.4;text-align:center}';
    (document.head || document.documentElement).appendChild(s);
  }

  function opcionesApp() {
    return Object.keys(APPS).map(function (k) {
      return '<option value="' + k + '"' + (k === E.app ? ' selected' : '') + '>' + esc(APPS[k].nombre) + '</option>';
    }).join('');
  }

  function pintarControles() {
    var c = $('labCtl'); if (!c) return;
    var sug = fn('claveSugerida');
    if (!E.celular) {
      c.innerHTML =
        '<label>App del cliente <select id="labApp" onchange="LaboratorioChat.cambiarApp(this.value)">' + opcionesApp() + '</select></label>' +
        '<label>Contraseña del cliente de prueba <input id="labClave" autocomplete="off" spellcheck="false" ' +
          'value="' + esc(E.clave || (sug ? sug() : '')) + '" placeholder="mínimo 8"></label>' +
        '<button class="btn btn-rojo btn-sm" type="button" onclick="LaboratorioChat.crear()">Crear el cliente de prueba</button>' +
        /* Siempre a la vista: los avisos de «no pude traer la app» lo nombran. */
        '<button class="btn btn-ghost btn-sm" type="button" onclick="LaboratorioChat.recargar()">↻ Recargar los dos</button>';
      return;
    }
    c.innerHTML =
      '<label>App del cliente <select id="labApp" onchange="LaboratorioChat.cambiarApp(this.value)">' + opcionesApp() + '</select></label>' +
      '<span style="font-size:13px">Cliente de prueba: <b class="mono">' + esc(E.celular) + '</b></span>' +
      '<label>Contraseña <input id="labClave" autocomplete="off" spellcheck="false" value="' + esc(E.clave) + '" ' +
        'placeholder="la que le pusiste"></label>' +
      '<button class="btn btn-negro btn-sm" type="button" onclick="LaboratorioChat.entrar()">Entrar en su celular</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" onclick="LaboratorioChat.abrirSuHilo()">Abrir su chat en tu celular</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" onclick="LaboratorioChat.recargar()">↻ Recargar los dos</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" onclick="LaboratorioChat.borrar()">Borrar todo lo de prueba</button>';
  }

  function abrir() {
    if (typeof document === 'undefined') return;
    var vista = $('v-mensajes'); if (!vista) return;
    /* 24-dic-2026 — con la puerta del CRM puesta no hay laboratorio. El botón ya queda
       tapado; esto es para la función, que se podía llamar igual. */
    var puerta = $('gate'); if (puerta && puerta.style.display !== 'none') return;
    estilo();
    var est = leerEstado(window.localStorage);
    E.celular = est.celular; E.creado = est.creado || null; E.app = est.app;
    var caja = $('labChat');
    if (caja) {
      try { caja.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
      /* El aviso de «la nube no está conectada» dice «vuelve a abrir el
         laboratorio»: volver a tocar el botón tiene que volver a mirar. */
      if (E.sinNube) avisoDeEntrada();
      return;
    }
    caja = document.createElement('div');
    caja.id = 'labChat';
    caja.className = 'card';
    caja.innerHTML =
      '<div class="card-h"><h3>🧪 Probar el chat</h3>' +
        '<button class="btn btn-ghost btn-sm" type="button" onclick="LaboratorioChat.cerrar()">Cerrar</button></div>' +
      '<p class="sub" style="font-size:13.5px;color:var(--tinta-2)">A la izquierda, un cliente de prueba dentro de la app de verdad. ' +
        'A la derecha, tu celular. Escribe en uno y mira cómo le llega al otro.</p>' +
      '<div class="lab-ctl" id="labCtl"></div>' +
      '<div id="labAviso" class="lab-aviso" hidden></div>' +
      '<div class="lab-celulares">' +
        '<figure><figcaption id="labIzqNombre">El cliente de prueba</figcaption>' +
          '<div class="lab-marco" id="labIzqMarco"></div>' +
          '<div class="lab-pie" id="labIzqPie" hidden></div></figure>' +
        '<figure><figcaption>Tu celular</figcaption>' +
          '<div class="lab-marco" id="labDerMarco"></div></figure>' +
      '</div>' +
      '<p class="lab-nota">' +
        '<b>Lo que se escribe aquí va a tu base de verdad</b>, como el chat de cualquier cliente: por eso su ' +
        'conversación sale en tu lista con la marca <span class="lab-prueba">PRUEBA</span>, y te puede sonar el timbre. ' +
        'La sesión del cliente de prueba se guarda aparte en este computador: no se mezcla con la tuya ni con la app ' +
        'si la abres aquí. Su contraseña no se guarda en ninguna parte. ' +
        'Tu celular, aquí, contesta con la clave de este computador y no entra a tu nube con el correo (bajaría tu ' +
        'cartera al espacio donde el CRM guarda la suya): por eso dice «Sin conectar a la nube», y aunque entres ' +
        'ahí no se queda conectado. Sus otras pestañas pueden verse vacías o viejas. ' +
        'Ojo con la hora: aquí, tu celular no te frena por horario (a su chat todavía le falta el candado de ' +
        'Cobranzas que sí tiene el CRM), pero la Ley 2300 te aplica a ti. Con el cliente de prueba da igual; a un ' +
        'cliente de verdad, por Cobranzas, contéstale solo en el horario de la ley. Al terminar, «Borrar todo lo de ' +
        'prueba» se lleva su cuenta, su chat y lo que dejó en este computador. Si le hiciste una ficha en tu ' +
        'cartera con su número, su chat puede quedar colgando de esa ficha, y eso no lo alcanza: al borrar te dice ' +
        'qué conversación queda y cómo quitarla. Antes mira con qué cédula se ' +
        'registró: si la encuentra en la cartera de este computador, en tus conversaciones o en otro registro, no ' +
        'borra. Las solicitudes de esa cédula no las alcanza a mirar: regístralo con una cédula inventada.</p>';
    var ph = vista.querySelector('.ph');
    vista.insertBefore(caja, ph ? ph.nextSibling : vista.firstChild);
    E.abierto = true;
    pintarControles();
    avisoDeEntrada();
    cargarIzquierdo();
    cargarDerecho();
    vigilar();
  }

  /* El aviso con que abre: sin nube no hay nada que probar; sin cliente de
     prueba, cómo crearlo. Lo vuelve a mirar abrir() con el laboratorio ya
     abierto y vigilar() cada vuelta, para que el de «sin nube» no se quede
     pegado cuando Joan ya la conectó en Ajustes. */
  function avisoDeEntrada() {
    if (!nubeLista()) {
      E.sinNube = true;
      return avisar('Esto vive en la nube y este computador no la tiene conectada. Conéctala en Ajustes → 📲 Compartir con mis clientes, y vuelve a abrir el laboratorio.', 'ambar');
    }
    var venia = E.sinNube; E.sinNube = false;
    if (!E.celular) {
      return avisar('Todavía no hay cliente de prueba. Revisa la contraseña (puedes cambiarla) y toca «Crear el cliente de prueba»: ' +
        'su celular será un número que empieza por 399, que no es de nadie.');
    }
    if (venia) avisar('');
  }

  function cerrar() {
    var caja = $('labChat'); if (caja && caja.parentNode) caja.parentNode.removeChild(caja);
    E.abierto = false;
    if (E.vigia) { clearInterval(E.vigia); E.vigia = null; }
  }

  /* El celular izquierdo, con la página que toca: la app elegida, o la que
     pidió un enlace de adentro (navegar). */
  function cargarIzquierdo(url) {
    var marco = $('labIzqMarco'); if (!marco) return Promise.resolve();
    var app = APPS[E.app] || APPS.socio;
    var destino = url || new URL(app.ruta, location.href).href;
    var nombre = $('labIzqNombre');
    /* Si un enlace de adentro lo llevó a otra página (socio.html →
       play/#registro), el letrero dice cuál: si no, seguiría diciendo «La app
       del APK» con el registro de play/ a la vista. */
    var otra = '';
    if (url) { try { otra = new URL(url).pathname.replace(/index\.html$/, ''); } catch (e) { otra = ''; } }
    if (nombre) nombre.textContent = 'El cliente de prueba · ' + (otra || app.nombre);
    marco.innerHTML = '<div class="lab-pausa">Trayendo la app…</div>';
    var limpia = destino.split('#')[0], hash = destino.indexOf('#') >= 0 ? destino.slice(destino.indexOf('#')) : '';
    /* 2-dic-2026 (revisión de la v174) — LO QUE VA DESPUÉS DEL «?» NO LLEGA.
       Un srcdoc no tiene dirección propia, y su location.search es '' (el
       navegador no deja ponérselo: solo el #). play/?marca=platachat#registro
       sale como Tu Garantía —piel y registro—, y PlataChat lo manda así. Se
       dice, en vez de dejar que parezca el registro de PlataChat. */
    var pregunta = '', ruta = '';
    try { pregunta = new URL(limpia).search; ruta = new URL(limpia).pathname; } catch (e) { pregunta = ''; }
    /* Segunda vuelta de la revisión — EN EL REGISTRO DE play/, LA CÁMARA NO
       LEE LAS LETRAS DE LA CÉDULA. Lo que las lee (Tesseract, app/lib/ocr)
       arma sus rutas con window.location.href, y aquí adentro es
       about:srcdoc, que no sirve de base: falla, y play/ dice «escríbela tú».
       Se avisa antes de que parezca un daño. Solo play/ la usa. */
    var pie = $('labIzqPie'), conCamara = /\/play\/(index\.html)?$/.test(ruta);
    if (pie) {
      /* En su propio renglón, debajo del celular: con avisar() taparía el de
         «no hay cliente de prueba» o el de «sin nube», que van primero. */
      pie.textContent = conCamara
        ? 'En este registro, aquí adentro la cámara no alcanza a leer las letras de la cédula (lo que las lee necesita ' +
          'la dirección propia de la página, y aquí no la hay): si te las pide, escríbelas a mano. En el teléfono de ' +
          'verdad sí las lee.'
        : '';
      pie.hidden = !conCamara;
    }
    if (pregunta) {
      avisar('Ojo: esta página pide <span class="mono">' + esc(pregunta) + '</span>, y dentro del laboratorio ' +
        'no le llega (una página aquí adentro no tiene dirección propia). ' +
        (/marca=platachat/.test(pregunta)
          ? 'Por eso el registro sale como Tu Garantía y no como PlataChat: el de PlataChat no se puede probar aquí.'
          : 'Puede portarse distinto que afuera.'), 'ambar');
    }
    return fetch(limpia, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) { var er = new Error('el sitio contestó ' + r.status); er.http = r.status; throw er; }
      return r.text();
    }).then(function (html) {
      if (!$('labIzqMarco')) return;
      var f = document.createElement('iframe');
      f.id = 'labIzq';
      f.title = 'El cliente de prueba, en ' + app.nombre;
      f.addEventListener('load', function () { alCargarIzquierdo(f); });
      E.pagina = limpia;
      f.srcdoc = armarPagina(html, limpia, PREFIJO, hash);
      marco.innerHTML = '';
      marco.appendChild(f);
    }).catch(function (e) {
      /* Un 404 no es falta de internet: el sitio contestó. Se dice cuál de
         las dos fue, y el botón de «↻ Recargar los dos» está siempre a la
         vista (pintarControles), así que nombrarlo es cierto. */
      marco.innerHTML = '<div class="lab-pausa">No pude traer la app.<br>' +
        esc(textoDeFalloAlTraer(e, true)) + '</div>';
    });
  }

  /* LA RED DE ABAJO. Donde hay Navigation API (Chrome y Edge desde la 102,
     que es lo que Joan usa), el guardián de adentro ya ataja el
     location.href = … de la app (socio.html en «Registrarme» por código;
     play/ al pasar a PlataChat) ANTES de que la página se vaya, y se la pide
     al laboratorio. Donde no la hay, la página ya cargó con el almacenamiento
     de verdad cuando esto se entera, y desde afuera no se puede impedir: se
     trae de vuelta, aislada, y se dice. */
  function alCargarIzquierdo(f) {
    var href = '';
    try { href = f.contentWindow.location.href; } catch (e) { href = ''; }
    if (/^about:srcdoc/.test(href) || /^about:blank/.test(href)) return;
    avisar('La app se fue sola a otra página' + (href ? ' (<span class="mono">' + esc(href) + '</span>)' : '') +
      ' y la traje de vuelta al laboratorio. Esa página alcanzó a abrirse un momento con el almacenamiento de ' +
      'este computador; si ves algo raro en tu app, recárgala.', 'ambar');
    cargarIzquierdo(href && /^https?:/.test(href) ? href : undefined);
  }

  function navegar(url) { return cargarIzquierdo(url); }

  /* «Tu celular»: espejo.html de verdad, con su <base> y sin la sesión de la
     nube del Panel (ver «TU CELULAR», arriba). Se trae y se pone por srcdoc,
     como el izquierdo: con src= cargaría antes de que nada la pudiera
     esconder. */
  function cargarDerecho() {
    var marco = $('labDerMarco'); if (!marco) return Promise.resolve();
    var url = new URL('espejo.html', location.href).href;
    marco.innerHTML = '<div class="lab-pausa">Trayendo tu celular…</div>';
    return fetch(url, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) { var er = new Error('el sitio contestó ' + r.status); er.http = r.status; throw er; }
      return r.text();
    }).then(function (html) {
      if (!$('labDerMarco')) return;
      var f = document.createElement('iframe');
      f.id = 'labDer';
      f.title = 'Tu celular';
      f.addEventListener('load', function () {
        try { var w = f.contentWindow; if (w && typeof w.ir === 'function') w.ir('mensajes'); } catch (e) {}
      });
      f.srcdoc = armarTuCelular(html, url);
      marco.innerHTML = '';
      marco.appendChild(f);
    }).catch(function (e) {
      marco.innerHTML = '<div class="lab-pausa">No pude traer tu celular.<br>' +
        esc(textoDeFalloAlTraer(e, false)) + '</div>';
    });
  }

  /* Con el laboratorio fuera de la vista (Joan se fue a otra pestaña del
     CRM), los dos celulares se apagan. No es ahorro: app/chat-vivo.js pide el
     hilo abierto cuando su página se ve, y para un iframe escondido el
     navegador sigue diciendo «se ve». Pedirlo lo marca «visto»: el «Lo vio»
     saldría sin que nadie lo hubiera mirado, que es justo lo que se viene a
     probar aquí. */
  function vigilar() {
    if (E.vigia) clearInterval(E.vigia);
    E.vigia = setInterval(function () {
      var caja = $('labChat');
      if (!caja) { clearInterval(E.vigia); E.vigia = null; return; }
      if (E.sinNube && nubeLista()) avisoDeEntrada();
      var oculto = caja.offsetParent === null;
      if (oculto && !E.pausado) {
        E.pausado = true;
        ['labIzqMarco', 'labDerMarco'].forEach(function (id) {
          var m = $(id); if (m) m.innerHTML = '<div class="lab-pausa">En pausa mientras no lo miras.</div>';
        });
      } else if (!oculto && E.pausado) {
        E.pausado = false;
        cargarIzquierdo(); cargarDerecho();
      }
    }, 1500);
  }

  function claveEscrita() { var i = $('labClave'); return i ? String(i.value || '').trim() : ''; }

  function crear() {
    if (!nubeLista()) return avisar('Conecta la nube en Ajustes primero: la cuenta se crea allá.', 'ambar');
    var clave = claveEscrita();
    if (clave.length < 8) return avisar('La contraseña necesita al menos 8 caracteres.', 'ambar');
    var c = cfgNube(), U = window.CuentaSocio;
    var cel = celularNuevo();
    avisar('Creando el cliente de prueba ' + esc(cel) + '…');
    return crearCuenta({ fetch: window.fetch.bind(window), url: c.url, anon: c.anon,
                         correoDeTelefono: U && U.correoDeTelefono }, cel, clave).then(function (r) {
      if (!r.ok) {
        if (r.motivo === 'existe') return avisar('Ese número al azar (' + esc(cel) + ') ya tenía cuenta. Toca «Crear» otra vez y sale otro.', 'ambar');
        return avisar('No pude crear la cuenta: ' + esc(r.detalle || r.motivo) + '.', 'ambar');
      }
      E.celular = r.celular; E.clave = clave; E.creado = Date.now();
      guardarEstado(window.localStorage, E);
      pintarControles();
      avisar('Listo: el cliente de prueba es el <b class="mono">' + esc(r.celular) + '</b>. Lo entro en su celular. ' +
        'Su contraseña está en la casilla de arriba mientras tengas el CRM abierto; no se guarda.' +
        (r.conSesion ? '' : ' Ojo: la nube no devolvió sesión; si no entra, puede que pida confirmar el correo.'));
      return entrar();
    });
  }

  function cambiarApp(v) {
    if (!APPS[v]) return;
    E.clave = claveEscrita() || E.clave;
    E.app = v;
    guardarEstado(window.localStorage, E);
    pintarControles();
    avisar(E.celular ? 'Cambié la app. Cada app guarda su propia sesión: toca «Entrar en su celular» si te pide entrar.' : '');
    return cargarIzquierdo();
  }

  /* Escribe el celular y la contraseña en la puerta de la app de la
     izquierda y toca su «Entrar», como lo haría el cliente. Espera unos
     segundos a que la puerta aparezca. */
  function entrar() {
    if (!E.celular) return Promise.resolve(avisar('Primero crea el cliente de prueba.', 'ambar'));
    var clave = claveEscrita() || E.clave;
    if (!clave) return Promise.resolve(avisar('Escribe la contraseña del cliente de prueba en la casilla de arriba.', 'ambar'));
    E.clave = clave;
    var app = APPS[E.app] || APPS.socio;
    var inicio = Date.now();
    return new Promise(function (listo) {
      (function intentar() {
        var f = $('labIzq'), d = null, w = null;
        try { w = f && f.contentWindow; d = w && w.document; } catch (e) { d = null; }
        var c = d && d.getElementById(app.cel), k = d && d.getElementById(app.clave), b = d && d.getElementById(app.boton);
        if (c && k && b) {
          c.value = E.celular;
          try { c.dispatchEvent(new w.Event('input', { bubbles: true })); } catch (e) {}
          k.value = clave;
          try { k.dispatchEvent(new w.Event('input', { bubbles: true })); } catch (e) {}
          b.click();
          /* Lo que pasó es que se tocó «Entrar», no que entró: si la nube
             dice que no, lo dice la app de la izquierda con sus palabras. */
          avisar('Escribí el celular ' + esc(E.celular) + ' y su contraseña en la app de la izquierda y toqué «Entrar». ' +
            'Si entra, ' + esc(app.dondeChat || 'su chat está en su app') + '; si no, la app dice por qué.');
          return listo(true);
        }
        if (Date.now() - inicio > 9000) {
          avisar('No encontré dónde escribir el celular en la app de la izquierda: o ya está adentro, o todavía no ' +
            'llega a la puerta. Mírala; si está adentro, no hace falta entrar.', 'ambar');
          return listo(false);
        }
        setTimeout(intentar, 300);
      })();
    });
  }

  /* El hilo del cliente de prueba en tu celular. Sin juntar, su hilo se
     llama por su celular (llave_de_sesion).
     2-dic-2026 (revisión de la v174) — CON OTRA CONVERSACIÓN ABIERTA, PRIMERO
     SE CIERRA Y SE ESPERA. Cerrarla (soltarHilo, en espejo.html) hace
     history.back(), y el navegador lo hace DESPUÉS: si se abría la nueva en el
     acto, ese «atrás» llegaba encima de ella y su popstate la cerraba. Se
     espera el popstate (o un momento, si no llega) y entonces se abre. */
  function abrirSuHilo() {
    if (!E.celular) return avisar('Primero crea el cliente de prueba.', 'ambar');
    var f = $('labDer'), w = null;
    try { w = f && f.contentWindow; } catch (e) { w = null; }
    if (!w || typeof w.abrirHilo !== 'function') return avisar('Tu celular todavía no termina de abrir. Espera un segundo y vuelve a tocar.', 'ambar');
    var abrirYa = function () {
      try { if (typeof w.ir === 'function') w.ir('mensajes'); w.abrirHilo(E.celular); }
      catch (e) { return avisar('Tu celular no pudo abrir el hilo. Toca «↻ Recargar los dos» y vuelve a intentar.', 'ambar'); }
      avisar('');
    };
    var abierta = null, enHistoria = false;
    try { abierta = w._msj && w._msj.ident; enHistoria = !!w._charlaEnHistoria; } catch (e) {}
    if (abierta != null && String(abierta) === String(E.celular)) return avisar('');   // ya está abierta
    if (!enHistoria || typeof w.cerrarHilo !== 'function') return abrirYa();
    var hecho = false;
    var seguir = function () {
      if (hecho) return; hecho = true;
      try { w.removeEventListener('popstate', seguir); } catch (e) {}
      abrirYa();
    };
    try { w.addEventListener('popstate', seguir); } catch (e) {}
    try { w.cerrarHilo(); } catch (e) { return seguir(); }
    setTimeout(seguir, 800);
  }

  function recargar() { avisar(''); cargarDerecho(); return cargarIzquierdo(); }

  function borrar() {
    var cel = E.celular;
    var almacenes = [];
    try { almacenes.push(window.localStorage); } catch (e) {}
    try { almacenes.push(window.sessionStorage); } catch (e) {}
    if (!cel) {
      var n = limpiarLab(almacenes);
      return Promise.resolve(avisar(n ? 'Borré lo que el laboratorio había dejado en este computador.' : 'No hay nada de prueba que borrar.'));
    }
    /* Tercera vuelta de la revisión — UN BORRADO A LA VEZ. Antes de la
       pregunta van cuatro consultas a la nube, y lo único que cambia en
       pantalla es «reviso…»: un segundo toque lanzaba otro borrado, que
       llegaba de último con todo en cero («cuenta no había») y tapaba lo que
       de verdad se borró. Mientras uno corre, el botón no hace nada más. */
    if (E.borrando) return Promise.resolve();
    E.borrando = true;
    var c = cfgNube();
    var d = { rpc: fn('rpc'), clave: c.clave, almacenes: almacenes,
              antes: fn('borrarPensionAntes'), fichaPorLlave: fn('fichaPorLlaveDelChat'), creado: E.creado };
    /* Lo que este botón no alcanza (ver LO QUE ESTE BOTÓN NO ALCANZA),
       nombrado como sale en la lista de 💬 Chat (ver nombresDeLoQueQueda).
       Cuarta vuelta de la revisión: en singular («ábrela») Joan borraba la
       fila que reconocía, la de la marca PRUEBA, y dejaba la de la ficha, que
       es adonde la subida del CRM muda casi todo el chat de prueba. */
    var quedan = function (r) {
      var lista = (r && r.restos) || [];
      if (!lista.length) return '';
      var cuales = nombresDeLoQueQueda(lista, cel);
      return lista.length > 1
        ? 'En 💬 Chat quedan ' + lista.length + ' conversaciones suyas que este botón no alcanza (por la ficha ' +
          'que le hiciste en tu cartera con este celular): ' + cuales + '. Tampoco alcanza lo que haya pedido desde ' +
          'ellas. Para quitarlas, ábrelas en 💬 Chat una por una y toca «🗑 Borrar la conversación» en cada una.'
        : 'En 💬 Chat queda una conversación suya que este botón no alcanza (por la ficha que le hiciste en tu ' +
          'cartera con este celular): ' + cuales + '. Tampoco alcanza lo que haya pedido desde ella. Para quitarla, ' +
          'ábrela en 💬 Chat y toca «🗑 Borrar la conversación».';
    };
    avisar('Antes de borrar, reviso con qué cédula se registró el cliente de prueba…');
    return revisarCedula(d, cel).then(function (rev) {
      if (!rev.ok) return avisar(esc(textoDeRevision(rev)), 'ambar');
      /* Lo que se borra, dicho con lo que se acaba de revisar (ver ANTES DE
         BORRAR, LA CÉDULA): sin cédula, todo cuelga del número 399. Con
         cédula se dice QUÉ se revisó, no «no es de nadie»: las solicitudes
         de esa cédula no se pueden mirar desde aquí, y la cartera es la de
         ESTE computador (fichaPorLlaveDelChat mira DB.socios). */
      var queSeToca = rev.cedula
        ? 'Se registró con la cédula ' + rev.cedula + ': también se va lo que cuelga de ella en la nube (chat y ' +
          'solicitudes). No la encontré en la cartera de este computador, ni en tus conversaciones, ni en otro ' +
          'registro de la nube; sus solicitudes no las alcanzo a revisar. Si no es una cédula que inventaste tú, ' +
          'no lo borres.'
        : 'No se toca nada de ningún cliente de verdad: todo lo que se borra cuelga del número ' + cel + '.';
      if (!confirm('BORRAR el cliente de prueba ' + cel + '.\n\n' +
        'Se van, para siempre: su cuenta, su chat (con las fotos), su registro y sus solicitudes si los hizo, ' +
        'su historia laboral de pensiones si la subió, y lo que el laboratorio dejó en este computador.\n' +
        queSeToca + (quedan(rev) ? '\n' + quedan(rev) : '') + '\n\n¿Lo borro?')) return avisar('');
      avisar('Borrando…');
      /* Segunda vuelta de la revisión — SE VUELVE A MIRAR JUSTO ANTES. La
         pregunta la lee una persona, y mientras tanto pudo llegar un registro
         del cliente de prueba (play/ no aborta su envío cuando se cansa de
         esperar: «EL TOPE DESBLOQUEA, NO ABORTA»). Si la cédula cambió, no se
         borra. Y después se compara con la que la base dice que usó. */
      return revisarCedula(d, cel).then(function (otra) {
        if (!otra.ok) return avisar(esc(textoDeRevision(otra)), 'ambar');
        if (otra.cedula !== rev.cedula) {
          return avisar('No lo borro: mientras te preguntaba cambió el registro del cliente de prueba (ahora la cédula es ' +
            esc(otra.cedula || 'ninguna') + '). Vuelve a tocar «Borrar todo lo de prueba» y te pregunto con lo de ahora.', 'ambar');
        }
        return borrarTodo(d, cel).then(function (r) {
          var j = r.respuesta || {};
          if (!r.ok) {
            /* La base pudo borrar casi todo y fallar solo en la cuenta de acceso
               (base/20260922e, paso 7): manda sus cifras y «lo demás sí se
               borró». Se dicen, como en «🧪 Borrar y repetir» del CRM. */
            var hecho = (j && j.mensajes != null)
              ? ' Lo demás sí se borró: mensajes del chat ' + Number(j.mensajes || 0) +
                ' · solicitudes ' + Number(j.solicitudes || 0) + ' · registros ' + Number(j.registros || 0) + '.'
              : '';
            return avisar('No se pudo borrar: ' + esc(r.motivo) + '.' + esc(hecho) + esc(lineaPension(r.pension)), 'ambar');
          }
          /* Lo que el SERVIDOR dice que borró, no lo que esta pantalla supone.
             Y la cédula con la que borró: si no es la que se revisó (llegó algo
             entre la última mirada y el borrado), se dice, en ámbar. */
          var usada = String((j && j.cedula) || '').replace(/\D/g, '');
          var otraCedula = usada && !esElMismoCelular(usada, cel) && usada !== rev.cedula;
          var resto = quedan(otra);
          avisar('Borrado. Se fueron: cuenta ' + (Number(j.cuenta || 0) ? 'sí' : 'no había') +
            ' · mensajes del chat ' + Number(j.mensajes || 0) +
            ' · solicitudes ' + Number(j.solicitudes || 0) +
            ' · registros ' + Number(j.registros || 0) + esc(lineaPension(r.pension)) + '. ' +
            (otraCedula
              ? 'OJO: para borrar, la nube usó la cédula ' + esc(usada) + ', que no es la que revisé. Si es de alguien, ' +
                'con ella se fueron su chat y sus solicitudes (están en las cifras de arriba). '
              : '') +
            (resto ? esc(resto) + ' ' : '') +
            'Para seguir probando, crea otro cliente de prueba.', (otraCedula || resto) ? 'ambar' : '');
          /* Solo si nadie creó otro cliente de prueba mientras se borraba
             este: el estado nuevo no es de este borrado. */
          if (E.celular === cel) { E.celular = null; E.clave = ''; E.creado = null; }
          pintarControles();
          cargarIzquierdo();
          var t = fn('traerConversaciones'); if (t) { try { t(); } catch (e) {} }
        });
      });
    }).then(null, function (e) {
      avisar('No se pudo borrar. ' + esc((e && e.motivo) || 'Recarga la página y vuelve a intentar.'), 'ambar');
    }).then(function () { E.borrando = false; }, function () { E.borrando = false; });
  }

  return {
    PREFIJO: PREFIJO, LLAVE_ESTADO: LLAVE_ESTADO, APPS: APPS,
    celularDePrueba: celularDePrueba, celularNuevo: celularNuevo,
    almacenConPrefijo: almacenConPrefijo, instalar: instalar,
    guionDelLaboratorio: guionDelLaboratorio, armarPagina: armarPagina,
    marcarPrueba: marcarPrueba, crearCuenta: crearCuenta, borrarTodo: borrarTodo,
    revisarCedula: revisarCedula, textoDeRevision: textoDeRevision, textoDeFalloAlTraer: textoDeFalloAlTraer,
    revisarCedulaDelCelular: revisarCedulaDelCelular, nombresDeLoQueQueda: nombresDeLoQueQueda,
    esElMismoCelular: esElMismoCelular,
    LLAVES_QUE_TU_CELULAR_NO_VE: LLAVES_QUE_TU_CELULAR_NO_VE, almacenSinLlaves: almacenSinLlaves,
    instalarTuCelular: instalarTuCelular, guionDeTuCelular: guionDeTuCelular, armarTuCelular: armarTuCelular,
    lineaPension: lineaPension, limpiarLab: limpiarLab, leerEstado: leerEstado, guardarEstado: guardarEstado,
    abrir: abrir, cerrar: cerrar, crear: crear, entrar: entrar, cambiarApp: cambiarApp,
    abrirSuHilo: abrirSuHilo, recargar: recargar, borrar: borrar, navegar: navegar
  };
});
