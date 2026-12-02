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
  var APPS = {
    socio: { nombre: 'La app del APK', ruta: '../app/socio.html',
             cel: 'inCel', clave: 'inClave', boton: 'btnEntrar' },
    play: { nombre: 'El registro abierto (play/)', ruta: '../play/index.html',
            cel: 'inTel', clave: 'inClave', boton: 'btnEntrar' },
    platachat: { nombre: 'PlataChat', ruta: '../platachat/index.html',
                 cel: 'inCelular', clave: 'inClave', boton: 'btnEntrar' }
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
       documento» sino la página de verdad (/app/#algo), y seguirlo sacaría al
       cliente de prueba del laboratorio CON el almacenamiento de verdad. Se
       atajan: el # se queda aquí, y otra página del sitio se le pide al
       laboratorio para que la traiga igual de aislada.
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
    if (!d || !d.addEventListener) return;
    d.addEventListener('click', function (ev) {
      if (ev.defaultPrevented || ev.button) return;
      var t = ev.target, a = null;
      while (t && t !== d) { if (t.tagName === 'A' && t.getAttribute('href') != null) { a = t; break; } t = t.parentNode; }
      if (!a) return;
      var destino = (a.getAttribute('target') || '').toLowerCase();
      if (destino && destino !== '_self') return;        // otra pestaña: no es este celular
      var u;
      try { u = new win.URL(a.getAttribute('href'), d.baseURI); } catch (e) { return; }
      var casa;
      try { casa = new win.URL(d.baseURI).origin; } catch (e) { return; }
      if (u.origin !== casa) return;                     // wa.me, tiendas: que salga como siempre
      ev.preventDefault();
      var lab = null;
      try { lab = win.parent && win.parent.LaboratorioChat; } catch (e) { lab = null; }
      var aqui = d.documentElement && d.documentElement.getAttribute('data-lab-pagina');
      if (aqui && u.href.split('#')[0] === aqui) {
        win.location.hash = u.hash;                      // el mismo documento: solo el #
        return;
      }
      if (lab && lab.navegar) lab.navegar(u.href);
    }, true);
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
    var t = String(html || '');
    var limpia = String(urlPagina || '').split('#')[0];
    var base = limpia.slice(0, limpia.lastIndexOf('/') + 1);
    var cabeza = '<base href="' + escAttr(base) + '">' + guionDelLaboratorio(prefijo, hash);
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
    if (!correo) return Promise.resolve({ ok: false, motivo: 'nube', detalle: 'no cargó app/cuenta.js' });
    return d.fetch(d.url + '/auth/v1/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: d.anon },
      body: JSON.stringify({ email: correo, password: String(clave) })
    }).then(function (r) {
      return r.json().then(null, function () { return {}; }).then(function (j) {
        if (r.ok) return { ok: true, celular: cel, conSesion: !!(j && j.access_token) };
        var ya = /registered|already/i.test(JSON.stringify(j || {}));
        return { ok: false, motivo: ya ? 'existe' : 'nube',
                 detalle: (j && (j.msg || j.error_description || j.message)) || ('la nube contestó ' + r.status) };
      });
    }, function (e) {
      return { ok: false, motivo: 'red', detalle: String((e && e.message) || e) };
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
      return { error: (e && (e.motivo || e.message)) || String(e) };
    }).then(function (hp) {
      pension = hp || null;
      return d.rpc('borrar_cuenta_de_pruebas', { p_clave: d.clave, p_celular: cel });
    }).then(function (j) {
      if (!j || j.ok !== true) return { ok: false, motivo: (j && j.motivo) || 'La nube contestó que no.', respuesta: j, pension: pension };
      var locales = limpiarLab(d.almacenes);
      return { ok: true, respuesta: j, locales: locales, pension: pension };
    });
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

  function leerEstado(almacen) {
    try {
      var e = JSON.parse((almacen && almacen.getItem(LLAVE_ESTADO)) || '{}') || {};
      return { celular: celularDePrueba(e.celular), app: APPS[e.app] ? e.app : 'socio' };
    } catch (x) { return { celular: null, app: 'socio' }; }
  }
  /* Solo el celular y la app. La contraseña, nunca (ver la cabecera). */
  function guardarEstado(almacen, e) {
    try {
      almacen.setItem(LLAVE_ESTADO, JSON.stringify({ celular: celularDePrueba(e.celular), app: APPS[e.app] ? e.app : 'socio' }));
    } catch (x) {}
  }

  /* =====================================================================
     LA PANTALLA. Solo en el navegador; las pruebas la arrancan con el CRM
     de verdad (pruebas/banco-panel.js).
     =================================================================== */
  var E = { celular: null, app: 'socio', clave: '', abierto: false, pausado: false, vigia: null, pagina: '' };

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
      '#labChat .lab-nota{font-size:12.5px;color:var(--gris);margin-top:12px;line-height:1.5}';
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
        '<button class="btn btn-rojo btn-sm" type="button" onclick="LaboratorioChat.crear()">Crear el cliente de prueba</button>';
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
    estilo();
    var est = leerEstado(window.localStorage);
    E.celular = est.celular; E.app = est.app;
    var caja = $('labChat');
    if (caja) { try { caja.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} return; }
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
          '<div class="lab-marco" id="labIzqMarco"></div></figure>' +
        '<figure><figcaption>Tu celular</figcaption>' +
          '<div class="lab-marco" id="labDerMarco"></div></figure>' +
      '</div>' +
      '<p class="lab-nota">' +
        '<b>Lo que se escribe aquí va a tu base de verdad</b>, como el chat de cualquier cliente: por eso su ' +
        'conversación sale en tu lista con la marca <span class="lab-prueba">PRUEBA</span>, y te puede sonar el timbre. ' +
        'La sesión del cliente de prueba se guarda aparte en este computador: no se mezcla con la tuya ni con la app ' +
        'si la abres aquí. Su contraseña no se guarda en ninguna parte. ' +
        'Desde tu celular se contesta a cualquier hora: tu respuesta, con tu clave, no pasa por el horario de la ' +
        'Ley 2300; la de tu equipo sí. Al terminar, «Borrar todo lo de prueba» se lleva su cuenta, su chat y lo ' +
        'que dejó en este computador.</p>';
    var ph = vista.querySelector('.ph');
    vista.insertBefore(caja, ph ? ph.nextSibling : vista.firstChild);
    E.abierto = true;
    pintarControles();
    if (!nubeLista()) {
      avisar('Esto vive en la nube y este computador no la tiene conectada. Conéctala en Ajustes → 📲 Compartir con mis clientes, y vuelve a abrir el laboratorio.', 'ambar');
    } else if (!E.celular) {
      avisar('Todavía no hay cliente de prueba. Revisa la contraseña (puedes cambiarla) y toca «Crear el cliente de prueba»: ' +
        'su celular será un número que empieza por 399, que no es de nadie.');
    }
    cargarIzquierdo();
    cargarDerecho();
    vigilar();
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
    return fetch(limpia, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('el sitio contestó ' + r.status);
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
      marco.innerHTML = '<div class="lab-pausa">No pude traer la app: ' + esc((e && e.message) || e) +
        '.<br>Revisa el internet y toca «↻ Recargar los dos».</div>';
    });
  }

  /* Si la app se fue sola a otra página con location.href (socio.html lo hace
     en «Registrarme» por código; play/ al pasar a PlataChat), esa página ya
     cargó con el almacenamiento de verdad: no hay forma de atajar eso desde
     afuera. Se trae de vuelta, aislada, y se dice. */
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

  function cargarDerecho() {
    var marco = $('labDerMarco'); if (!marco) return;
    var f = document.createElement('iframe');
    f.id = 'labDer';
    f.title = 'Tu celular';
    f.addEventListener('load', function () {
      try { var w = f.contentWindow; if (w && typeof w.ir === 'function') w.ir('mensajes'); } catch (e) {}
    });
    f.src = 'espejo.html';
    marco.innerHTML = '';
    marco.appendChild(f);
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
      E.celular = r.celular; E.clave = clave;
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
            'Si entra, su chat está en la pestaña «Chat» de su app; si no, la app dice por qué.');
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
     llama por su celular (llave_de_sesion). */
  function abrirSuHilo() {
    if (!E.celular) return avisar('Primero crea el cliente de prueba.', 'ambar');
    var f = $('labDer'), w = null;
    try { w = f && f.contentWindow; } catch (e) { w = null; }
    if (!w || typeof w.abrirHilo !== 'function') return avisar('Tu celular todavía no termina de abrir. Espera un segundo y vuelve a tocar.', 'ambar');
    try { if (typeof w.ir === 'function') w.ir('mensajes'); w.abrirHilo(E.celular); }
    catch (e) { return avisar('Tu celular no pudo abrir el hilo: ' + esc((e && e.message) || e), 'ambar'); }
    avisar('');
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
    if (!confirm('BORRAR el cliente de prueba ' + cel + '.\n\n' +
      'Se van, para siempre: su cuenta, su chat (con las fotos), su registro y sus solicitudes si los hizo, ' +
      'su historia laboral de pensiones si la subió, y lo que el laboratorio dejó en este computador.\n' +
      'No se toca nada de ningún cliente de verdad: solo números que empiezan por 399.\n\n¿Lo borro?')) return Promise.resolve();
    var c = cfgNube();
    avisar('Borrando…');
    return borrarTodo({ rpc: fn('rpc'), clave: c.clave, almacenes: almacenes, antes: fn('borrarPensionAntes') }, cel).then(function (r) {
      if (!r.ok) return avisar('No se pudo borrar: ' + esc(r.motivo) + esc(lineaPension(r.pension)), 'ambar');
      var j = r.respuesta || {};
      /* Lo que el SERVIDOR dice que borró, no lo que esta pantalla supone. */
      avisar('Borrado. Se fueron: cuenta ' + (Number(j.cuenta || 0) ? 'sí' : 'no había') +
        ' · mensajes del chat ' + Number(j.mensajes || 0) +
        ' · solicitudes ' + Number(j.solicitudes || 0) +
        ' · registros ' + Number(j.registros || 0) + esc(lineaPension(r.pension)) + '. ' +
        'Para seguir probando, crea otro cliente de prueba.');
      E.celular = null; E.clave = '';
      pintarControles();
      cargarIzquierdo();
      var t = fn('traerConversaciones'); if (t) { try { t(); } catch (e) {} }
    }, function (e) {
      avisar('No se pudo borrar: ' + esc((e && (e.motivo || e.message)) || e) + '.', 'ambar');
    });
  }

  return {
    PREFIJO: PREFIJO, LLAVE_ESTADO: LLAVE_ESTADO, APPS: APPS,
    celularDePrueba: celularDePrueba, celularNuevo: celularNuevo,
    almacenConPrefijo: almacenConPrefijo, instalar: instalar,
    guionDelLaboratorio: guionDelLaboratorio, armarPagina: armarPagina,
    marcarPrueba: marcarPrueba, crearCuenta: crearCuenta, borrarTodo: borrarTodo,
    lineaPension: lineaPension, limpiarLab: limpiarLab, leerEstado: leerEstado, guardarEstado: guardarEstado,
    abrir: abrir, cerrar: cerrar, crear: crear, entrar: entrar, cambiarApp: cambiarApp,
    abrirSuHilo: abrirSuHilo, recargar: recargar, borrar: borrar, navegar: navegar
  };
});
