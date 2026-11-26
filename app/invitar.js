/* ============================================================================
 * INVITAR CON CÓDIGO — 25 de noviembre de 2026
 *
 * LO QUE PIDIÓ JOAN (24-nov): «que para invitar pueda yo ver en el admin quien
 * invitó a quien […] el link de invitacion o un codigo que le de una persona
 * para que se le active al nuevo cliente 50.000 de cupo automaticamente», y el
 * 25-nov «Sí, constrúyelo» sobre el boceto.
 *
 * EL CÓDIGO: uno por cliente (LAURA-7K2M), sirve varias veces, y se comparte
 * como enlace: https://tugarantia.net/play/?i=LAURA-7K2M. Lleva el primer
 * nombre de quien invita para poder dictarlo, y por eso la página puede decir
 * «Vienes de parte de Laura» SIN preguntarle a la base de quién es: la base
 * nunca traduce un código a un cliente (contesta sí o no).
 *
 * LAS REGLAS QUE NO SE DESHACEN:
 *   · La base le dice a quien invita CUÁNTOS entraron con su código, y nada
 *     más (29-sep, 13-nov; Ley 2300). Desde el 27-nov («Sí, así») el primer
 *     nombre y qué le falta los arma el CRM, SOLO de quien marcó su casilla,
 *     y nunca si lo aprobaron, si debe o si va tarde.
 *   · «Invitar no te hace responsable del crédito de nadie», siempre a la vista.
 *   · Los $50.000 son CUPO, no plata, y se suman a lo que tengan por sus datos
 *     sin pasar de $100.000, el techo del cupón (26-nov, «Sí, que sumen»). La
 *     plata la entrega Joan después de mirar. Ninguna frase los promete sin
 *     «podemos no aprobarlo».
 *   · Las fotos de la cédula y la cara NO son condición (Decreto 1377, art. 6).
 *     Ayudan a que se revise antes; sin ellas lo revisa una persona.
 *   · Los dos permisos van aparte, opcionales y sin marcar (27-nov): «que
 *     Laura vea mi primer nombre y qué me falta» y «que Laura sepa cuando
 *     pague a tiempo mi primer crédito». Sin el segundo, Tu Garantía no le
 *     paga a quien invita por esa persona: pagarle sería contarle que pagó.
 *   · Nada de ganar por pedir más, ni por traer a muchos, ni por lo que hagan
 *     los invitados de otro (Ley 1700).
 *
 * ESTE ARCHIVO NO LLAMA A NADIE por su cuenta: escribe el código, lo lee, dice
 * las frases, pinta la tarjeta y lleva la cola del teléfono. La llamada la pone
 * cada página (play/ y socio.html), con su propia sesión: aquí llega como
 * `o.rpc`. Si este archivo no llega, las dos páginas siguen sin el código.
 *
 * La normalización es LA MISMA de base/20261125c_invitar_con_codigo.sql
 * (codigo_de_cliente_normalizado); pruebas/invitar-con-codigo-postgres.test.js
 * las compara una contra la otra.
 * ==========================================================================*/
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.InvitarTG = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SITIO = 'https://tugarantia.net/play/';
  /* La versión de las frases de los permisos: se guarda con cada uno. Si una
     frase cambia, cambia esto (y lo mira el abogado). 27-nov-2026: llegó la
     casilla del nombre, y «para que reciba su descuento» pasó a «para que Tu
     Garantía le pague por invitarme». */
  var VERSION_PERMISO = 'invitar-2026-11-27';
  var LLAVE_COLA = 'tg_invitacion_pendiente';

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  var CON = 'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ';
  var SIN = 'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC';
  function sinTildes(t) {
    return String(t).replace(/[^\x00-\x7F]/g, function (c) {
      var i = CON.indexOf(c);
      return i >= 0 ? SIN.charAt(i) : c;
    });
  }

  /** LAURA-7K2M, o '' si eso no es un código. Entiende minúsculas, tildes,
   *  espacios, cualquier guion, y el enlace entero pegado. */
  function normalizar(texto) {
    var t = String(texto === null || texto === undefined ? '' : texto);
    var m = /[?&]i=([^&#\s]+)/.exec(t);
    if (m) { try { t = decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { t = m[1]; } }
    var x = sinTildes(t).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (x.length < 6 || x.length > 14) return '';
    var nombre = x.slice(0, -4);
    var cola = x.slice(-4).replace(/[IL]/g, '1').replace(/O/g, '0').replace(/U/g, 'V');
    return /^[A-Z]{2,10}$/.test(nombre) && /^[0-9A-HJKMNP-TV-Z]{4}$/.test(cola) &&
      /[0-9]/.test(cola) && /[A-Z]/.test(cola) ? nombre + '-' + cola : '';
  }

  /** «Laura», del código. '' si el código no trae un nombre (AMIGO-…). */
  function nombreDelCodigo(codigo) {
    var c = normalizar(codigo);
    var n = c ? c.split('-')[0] : '';
    if (!n || n === 'AMIGO') return '';
    return n.charAt(0) + n.slice(1).toLowerCase();
  }

  /** El código que trae la dirección de la página (?i=…), o ''. */
  function delEnlace(busqueda) {
    var m = /[?&]i=([^&#]+)/.exec(String(busqueda || ''));
    return m ? normalizar('?i=' + m[1]) : '';
  }

  function enlace(codigo) {
    var c = normalizar(codigo);
    return c ? SITIO + '?i=' + encodeURIComponent(c) : SITIO;
  }

  /** Lo que se manda al compartir. Sin cifras de lo que gana quien invita, y
   *  con la condición pegada a la cifra de la persona nueva. */
  function textoParaCompartir(codigo, pesos) {
    var c = normalizar(codigo);
    return 'Yo tengo mi cuenta en Tu Garantía. Si quieres abrir la tuya, entra con mi código ' + c +
      (pesos ? ': empiezas con ' + pesos + ' de cupo cuando revisen tus datos (pueden no aprobarlo)' : '') +
      '.\n' + enlace(c);
  }

  /** Cómo se llama a quien invitó dentro de una frase. */
  function deParteDe(codigo) {
    var n = nombreDelCodigo(codigo);
    return n ? 'de parte de ' + n : 'con un código de invitación';
  }

  /** Las frases de los dos permisos (27-nov, el boceto «Sí, así»), cada una en
   *  su casilla, aparte, opcional y sin marcar; la del nombre va primero. Que
   *  a quien invita le pagan se dice en la casilla misma: quien autoriza tiene
   *  que saber para qué (Ley 1581, art. 12). */
  function fraseVerNombre(codigo) {
    return 'Autorizo que ' + (nombreDelCodigo(codigo) || 'quien me invitó') +
      ' vea mi primer nombre y qué datos me faltan. Nunca ve lo que escribí.';
  }
  function frasePermiso(codigo) {
    return 'Autorizo que ' + (nombreDelCodigo(codigo) || 'quien me invitó') +
      ' sepa cuando pague a tiempo mi primer crédito, para que Tu Garantía le pague por invitarme.';
  }

  var TEXTOS = {
    /* En la app de quien invita. */
    titulo: 'Tu código de invitación',
    sub: 'Se lo das a alguien de confianza, o le mandas tu enlace.',
    no_responde: 'Invitar no te hace responsable del crédito de nadie. El crédito de cada persona se estudia como todos.',
    descuento: 'Cuando alguien paga a tiempo su primer crédito y autorizó que se sepa, tu descuento llega con el corte, sin nombres.',
    apagado: 'Tu código está en pausa por ahora. Los que ya entraron con él se quedan.',
    buscando: 'Buscando tu código…',
    sin_red: 'No pudimos traer tu código. Revisa tu señal.',
    copiado: 'Copiado. Pégalo donde quieras.',
    sin_copiar: 'No se dejó copiar. Mantén el dedo sobre el código y cópialo.',
    panel: 'Con su propia sesión, esta persona ve aquí su código de invitación.',
    enlace: 'Para ver tu código de invitación, entra con tu celular y tu contraseña.',
    /* En el registro de la persona nueva. */
    no_existe: 'Ese código no existe o ya no sirve. Revísalo con quien te lo dio, o sigue sin código: tu registro es igual.',
    propio: 'Ese es tu propio código. Sirve para invitar a otra persona.',
    anotado: 'Queda anotado quién te invitó.',
    pendiente: 'Guardamos tu código en este teléfono. Lo volvemos a intentar cuando entres a tu cuenta.',
    sin_comprobar: 'Guardamos el código. Lo comprobamos cuando abras tu cuenta.',
    espera: 'Se probaron muchos códigos seguidos. Guardamos el tuyo y lo comprobamos cuando abras tu cuenta.',
    las_dos: 'Puedo decir que no a las dos: no cambia mi crédito.',
    condicion: 'Es tu cupo para empezar, no dinero. Se abre cuando revisemos tus datos, y podemos no aprobarlo.',
    fotos: 'Las fotos de tu cédula y de tu cara son opcionales: con ellas se revisa antes.'
  };

  /* --------------------------------------------------------- LA COLA --------
     Si al abrir la cuenta no hay señal, el código se queda en el teléfono
     ATADO AL CELULAR de esa cuenta y se vuelve a intentar cuando ella entre.
     Nunca suelto: en un teléfono prestado, el código de María no puede caer en
     la cuenta de Pedro. Se guarda lo mínimo: celular, código y las dos
     casillas. `usado` (27-nov) dice que el código ya quedó y que solo falta
     la casilla del nombre. */
  function leerCola(almacen) {
    try {
      var j = JSON.parse((almacen && almacen.getItem(LLAVE_COLA)) || 'null');
      if (!j || typeof j !== 'object' || !/^3\d{9}$/.test(String(j.celular || '')) || !normalizar(j.codigo)) return null;
      var f = { celular: String(j.celular), codigo: normalizar(j.codigo), autoriza: j.autoriza === true, verNombre: j.verNombre === true };
      if (j.usado === true && f.verNombre) f.usado = true;
      return f;
    } catch (e) { return null; }
  }
  function guardarCola(almacen, fila) {
    try { almacen.setItem(LLAVE_COLA, JSON.stringify(fila)); } catch (e) { /* sin espacio: se intenta ahora igual */ }
    return fila;
  }
  function encolar(almacen, celular, codigo, autoriza, verNombre) {
    var c = normalizar(codigo), cel = String(celular || '');
    if (!c || !/^3\d{9}$/.test(cel)) return null;
    return guardarCola(almacen, { celular: cel, codigo: c, autoriza: autoriza === true, verNombre: verNombre === true });
  }
  function soltar(almacen) { try { almacen.removeItem(LLAVE_COLA); } catch (e) { /* nada */ } }

  /** Qué hacer con lo que contestó usar_codigo_de_invitar: 'listo' (quedó),
   *  'no' (ese código no existe o ya no sirve) o 'propio' (es el suyo) —los dos
   *  se sueltan, y se dice cada uno con su palabra— o 'despues' (reintentar). */
  function quePaso(respuesta) {
    if (!respuesta || typeof respuesta !== 'object') return 'despues';
    if (respuesta.ok === true) return 'listo';
    if (respuesta.motivo === 'codigo') return 'no';
    if (respuesta.motivo === 'propio') return 'propio';
    return 'despues';
  }

  /** Manda lo que quedó en la cola, si es de ESTA persona. `rpc(fn, cuerpo)` la
   *  pone la página con su sesión. Devuelve una promesa de
   *  'nada' | 'listo' | 'no' | 'propio' | 'despues'; nunca rechaza.
   *
   *  27-nov-2026 — LA CASILLA DEL NOMBRE sale en una segunda llamada
   *  (dejar_ver_mi_nombre, base/20261127_anfitrion.sql), y solo DESPUÉS de que
   *  el código quedó, y quedó ESE: si la cuenta ya tenía otro, el permiso era
   *  para otra persona y no se manda. Si esa segunda no sale (sin señal, o la
   *  base todavía sin 20261127), la cola se queda con `usado` y se vuelve a
   *  intentar al entrar, sin mandar otra vez el código. A la página se le
   *  contesta lo del código: ya quedó, y eso es lo que pinta. */
  function mandarCola(rpc, almacen, celular) {
    var c = leerCola(almacen);
    if (!c || c.celular !== String(celular || '') || typeof rpc !== 'function') return Promise.resolve('nada');
    function llamar(hacer) { try { return Promise.resolve(hacer()); } catch (e) { return Promise.reject(e); } }
    /* Solo se toca LO QUE SE MANDÓ: si mientras tanto escribió otro código o
       marcó un permiso, eso sigue en la cola. */
    function siSigue(hacer) {
      var hoy = leerCola(almacen);
      if (hoy && hoy.celular === c.celular && hoy.codigo === c.codigo && hoy.autoriza === c.autoriza &&
          hoy.verNombre === c.verNombre) hacer();
    }
    var codigo = c.usado ? Promise.resolve({ q: 'listo', ese: true }) :
      llamar(function () { return rpc('usar_codigo_de_invitar', { p_codigo: c.codigo, p_autoriza: c.autoriza,
        p_version: c.autoriza ? VERSION_PERMISO : null }); }).then(function (r) {
        return { q: quePaso(r), ese: !!(r && r.ya_tenia_otro !== true && (!r.codigo || normalizar(r.codigo) === c.codigo)) };
      }, function () { return { q: 'despues' }; });
    return codigo.then(function (x) {
      if (x.q === 'despues') return 'despues';
      if (x.q !== 'listo' || !c.verNombre || !x.ese) { siSigue(function () { soltar(almacen); }); return x.q; }
      if (!c.usado) siSigue(function () {
        guardarCola(almacen, { celular: c.celular, codigo: c.codigo, autoriza: c.autoriza, verNombre: true, usado: true });
      });
      return llamar(function () { return rpc('dejar_ver_mi_nombre', { p_codigo: c.codigo, p_version: VERSION_PERMISO }); }).then(function (r) {
        /* Quedó, o la base dice que ya no hay de quién (otro código, o la fila
           ya no está): se suelta. Sin sesión, sin la función o sin señal, se
           queda para la próxima. */
        if (r && (r.ok === true || r.motivo === 'otro_codigo' || r.motivo === 'sin_codigo')) siSigue(function () { soltar(almacen); });
        return 'listo';
      }, function () { return 'listo'; });
    });
  }

  /* ================================================ LO QUE SE VE ==========
     El estilo viaja con el módulo (como sin-respuesta.js): las dos páginas
     tienen los mismos tokens, y así no se toca la hoja de ninguna. El oro va
     solo sobre la laca. */
  var ESTILO =
    '.inv-cod{margin:var(--e3,12px) 0;padding:15px 8px;border:2px dashed color-mix(in srgb,var(--oro,#F5C542) 65%,transparent);' +
      'border-radius:14px;text-align:center;font:800 clamp(18px,6.2vw,25px)/1.15 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;' +
      'letter-spacing:.05em;color:var(--oro-claro,#FCDD7C);overflow-wrap:anywhere;-webkit-user-select:all;user-select:all}' +
    '.inv-num{display:flex;align-items:baseline;gap:8px;margin-top:6px}' +
    '.inv-num b{font-size:34px;font-weight:800;letter-spacing:-.03em;line-height:1.05;font-variant-numeric:tabular-nums}' +
    '.inv-mini{font-size:13px;line-height:1.45;margin:var(--e2,8px) 0 0}' +
    '.inv-dice{text-align:center}.inv-dice:empty{margin:0}' +
    '.inv-no-es{border-left:3px solid var(--azul-texto,#1B4FD8);background:var(--azul-tinte,#EDF2FE);border-radius:0 14px 14px 0;' +
      'padding:12px 14px;margin-top:var(--e3,12px);font-size:13.5px;line-height:1.5}' +
    '.inv-viene h3{font-size:21px;margin-top:6px;color:inherit}' +
    '.inv-viene .inv-mini{color:color-mix(in srgb,var(--blanco-laca,#FBF7F4) 72%,transparent)}' +
    '.inv-lista{list-style:none;margin:var(--e2,8px) 0 0;padding:0}' +
    '.inv-lista li{display:flex;gap:10px;align-items:center;padding:7px 0;font-size:14.5px}' +
    '.inv-lista i{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-style:normal;' +
      'font-size:12.5px;font-weight:700;border:1.5px solid var(--linea,#E9E3DD);color:var(--gris,#6E6460)}' +
    '.inv-lista li.si i{background:var(--verde,#1B7A4B);border-color:var(--verde,#1B7A4B);color:#fff}' +
    '.inv-lista .opc{color:var(--gris,#6E6460)}';
  function ponerEstilo(d) {
    try {
      if (!d || !d.getElementById || d.getElementById('invEstilo')) return;
      var s = d.createElement('style'); s.id = 'invEstilo'; s.textContent = ESTILO;
      (d.head || d.documentElement).appendChild(s);
    } catch (e) { /* sin estilo se lee igual */ }
  }

  /** La persona nueva: de parte de quién viene y qué es la cifra. `boton` es
   *  el HTML que la página quiera poner al final (ya escapado), o nada. */
  function tarjetaViene(codigo, pesos, boton) {
    var c = normalizar(codigo); if (!c || !pesos) return '';
    var n = nombreDelCodigo(c);
    return '<div class="card laca inv-viene"><div class="etq">' +
        esc(n ? 'Vienes de parte de ' + n : 'Vienes con un código de invitación') + '</div>' +
      '<h3>Cupo para empezar</h3><div class="cifra oro">' + esc(pesos) + '</div>' +
      '<p class="inv-mini">' + esc(TEXTOS.condicion) + '</p>' + (boton || '') + '</div>';
  }

  /**
   * «Para abrirlo»: lo que ya está y lo que falta, con el estado REAL de su
   * registro. Las fotos dicen que son opcionales: no se condiciona el servicio
   * a un dato sensible (Decreto 1377, art. 6).
   * @param {string} codigo
   * @param {{datos:boolean, cedula:boolean, selfie:boolean}} hay
   */
  function listaParaAbrir(codigo, hay) {
    var c = normalizar(codigo); if (!c) return '';
    var n = nombreDelCodigo(c), h = hay || {};
    var filas = [[true, n ? 'Código de ' + n : 'Tu código'], [!!h.datos, 'Tu nombre y tu celular'],
      [!!h.cedula, 'Cédula por los dos lados', 1], [!!h.selfie, 'Foto de tu cara', 1]];
    return '<div class="card"><h3 class="tit">Para abrirlo</h3><ul class="inv-lista">' + filas.map(function (f, i) {
      return '<li' + (f[0] ? ' class="si"' : '') + '><i aria-hidden="true">' + (f[0] ? '✓' : (i + 1)) + '</i><span>' + esc(f[1]) +
        (f[2] && !f[0] ? ' <span class="opc">(opcional)</span>' : '') + '</span></li>';
    }).join('') + '</ul><p class="sub inv-mini">' + esc(TEXTOS.fotos) + '</p></div>';
  }

  /**
   * LA TARJETA DE QUIEN INVITA (app/socio.html). `o`:
   *   rpc(fn, cuerpo) → promesa, con la sesión de la página; rechaza {causa};
   *   quien()         → el celular de la sesión: lo que llega cuando ya es otro
   *                     se calla, y el código de uno no se le pinta a otro;
   *   caja()          → donde se pinta (#invCodigo), o null si no está a la vista;
   *   pesos()         → '$50.000', lo que dice el motor;
   *   filas(conCodigo) → lo que la página ya decía de su gente (la garantía que
   *                     le dieron), tal cual; con su código a la vista dice además
   *                     que la persona tiene que autorizar que se sepa;
   *   sinCodigo()     → qué se comparte cuando no hay código que compartir;
   *   navegador       → navigator; abrir(url) → window.open;
   *   nombre          → el global con que la página expone el controlador.
   */
  function crear(o) {
    o = o || {};
    var NOMBRE = /^[A-Za-z_$][\w$]*$/.test(String(o.nombre || '')) ? String(o.nombre) : 'INV';
    var quien = function () { try { return String((o.quien && o.quien()) || ''); } catch (e) { return ''; } };
    var caja = function () { try { return (o.caja && o.caja()) || null; } catch (e) { return null; } };
    var pesos = function () { try { return String((o.pesos && o.pesos()) || ''); } catch (e) { return ''; } };
    var filas = function (conCodigo) { try { return String((o.filas && o.filas(conCodigo === true)) || ''); } catch (e) { return ''; } };
    var nuevo = function (estado, de) { return { estado: estado, de: de, codigo: '', activo: false, entraron: 0 }; };
    var st = nuevo('nada', ''), dice = '', turno = 0;
    /* Lo que se sabe de ESTA persona: si la sesión es de otra, nada. */
    function mio() { return st.de && st.de === quien() ? st : nuevo('nada', ''); }

    function cargar() {
      var t = ++turno, q = quien(), p;
      if (st.de !== q) { st = nuevo('cargando', q); dice = ''; }
      else if (st.estado !== 'listo') st = nuevo('cargando', q);
      try { p = o.rpc('mi_codigo_de_invitar', {}); } catch (e) { p = Promise.reject({ causa: 'red' }); }
      return Promise.resolve(p).then(function (j) {
        if (t !== turno || q !== quien()) return st;
        var c = j && j.ok === true ? normalizar(j.codigo) : '';
        if (!c) { st = nuevo(j && j.motivo === 'sin_ficha' ? 'sin_ficha' : 'red', q); return st; }
        st = { estado: 'listo', de: q, codigo: c, activo: j.activo !== false,
               entraron: Math.max(0, Math.round(Number(j.entraron) || 0)) };
        return st;
      }, function (e) {
        if (t !== turno || q !== quien()) return st;
        /* Ya lo teníamos y esta vez no hubo señal: se queda lo que se sabe. */
        if (st.estado === 'listo' && !(e && e.causa === 'apagado')) return st;
        st = nuevo(e && e.causa === 'apagado' ? 'sin_base' : 'red', q);
        return st;
      });
    }

    function noEs() { return '<div class="inv-no-es">' + esc(TEXTOS.no_responde) + '</div>'; }
    /* Sin código que mostrar (la base no está puesta, no hay señal, o es Joan
       mirando): lo de siempre, y sin prometer el código. */
    function sinCodigo(nota) {
      return '<div class="card"><h3 class="tit">Invita a alguien de confianza</h3>' + filas() +
        (nota ? '<p class="sub inv-mini">' + esc(nota) + '</p>' : '') +
        '<button type="button" class="btn sec sm" style="margin-top:var(--e3)" onclick="' + NOMBRE + '.invitar()">Invitar a alguien</button>' +
        (nota === TEXTOS.sin_red ? '<button type="button" class="btn sec sm" style="margin-top:var(--e2)" onclick="' + NOMBRE + '.otraVez()">Volver a intentar</button>' : '') +
        '</div>' + noEs();
    }
    function entraronHtml(x) {
      return '<div class="card"><h3 class="tit">Entraron con tu código</h3>' +
        '<div class="inv-num"><b>' + x.entraron + '</b><span class="muted">' +
          (x.entraron === 1 ? 'persona se registró' : 'personas se registraron') + '</span></div>' +
        '<p class="sub inv-mini">' + esc(TEXTOS.descuento) + '</p>' + filas(true) + '</div>';
    }

    /** `origen`: 'nube' (su sesión), 'panel' (Joan mirando) o 'enlace'. */
    function html(origen) {
      ponerEstilo(typeof document !== 'undefined' ? document : null);
      if (origen === 'panel') return sinCodigo(TEXTOS.panel);
      if (origen === 'enlace') return sinCodigo(TEXTOS.enlace);
      var x = mio();
      if (x.estado === 'cargando') {
        return '<div class="card laca"><h3 class="tit">' + esc(TEXTOS.titulo) + '</h3>' +
          '<p class="inv-mini muted">' + esc(TEXTOS.buscando) + '</p></div>' + noEs();
      }
      if (x.estado !== 'listo') return sinCodigo(x.estado === 'red' ? TEXTOS.sin_red : '');
      if (!x.activo) {
        return '<div class="card laca"><h3 class="tit">' + esc(TEXTOS.titulo) + '</h3>' +
          '<p class="inv-mini muted">' + esc(TEXTOS.apagado) + '</p></div>' + entraronHtml(x) + noEs();
      }
      return '<div class="card laca"><h3 class="tit">' + esc(TEXTOS.titulo) + '</h3>' +
          '<p class="inv-mini muted">' + esc(TEXTOS.sub) + '</p>' +
          '<div class="inv-cod" id="invCod">' + esc(x.codigo) + '</div>' +
          '<button type="button" class="btn" id="invCompartir" onclick="' + NOMBRE + '.compartir()">Compartir mi enlace</button>' +
          '<button type="button" class="btn sec sm" style="margin-top:var(--e2)" onclick="' + NOMBRE + '.copiar()">Copiar el código</button>' +
          '<p class="inv-mini inv-dice muted" role="status">' + esc(dice) + '</p>' +
        '</div>' + entraronHtml(x) + noEs();
    }
    function pintar() {
      var c = caja(); if (!c) return false;
      c.innerHTML = html('nube');
      return true;
    }

    function tiene() { var x = mio(); return x.estado === 'listo' && x.activo; }
    /** Comparte su enlace. Devuelve false si no hay código que compartir: la
     *  página sigue con lo de antes. Sale del toque de la persona. */
    function compartir() {
      var x = mio(); if (!tiene()) return false;
      var texto = textoParaCompartir(x.codigo, pesos()), n = o.navegador;
      var porWa = function () { try { o.abrir('https://wa.me/?text=' + encodeURIComponent(texto)); } catch (e) { /* nada */ } };
      try {
        if (n && typeof n.share === 'function') {
          Promise.resolve(n.share({ text: texto })).then(null, function (e) {
            if (e && e.name === 'AbortError') return;   // la cerró: no se insiste
            porWa();
          });
          return true;
        }
      } catch (e) { /* sin menú de compartir: por WhatsApp */ }
      porWa();
      return true;
    }
    /** «Copiado» solo cuando el portapapeles dijo que sí. */
    function copiar() {
      var x = mio(); if (!tiene()) return false;
      var listo = function (ok) { dice = ok ? TEXTOS.copiado : TEXTOS.sin_copiar; pintar(); };
      try {
        var pp = o.navegador && o.navegador.clipboard;
        if (pp && typeof pp.writeText === 'function') {
          Promise.resolve(pp.writeText(x.codigo)).then(function () { listo(true); }, function () { listo(false); });
          return true;
        }
      } catch (e) { /* cae al aviso */ }
      listo(false);
      return true;
    }
    function otraVez() { var p = cargar(); pintar(); return p.then(pintar); }

    return {
      cargar: cargar, html: html, pintar: pintar, compartir: compartir, copiar: copiar, otraVez: otraVez,
      /* El botón de «Invitar a alguien»: lo suyo si hay código, y si no, lo de la página. */
      invitar: function () { if (!compartir() && typeof o.sinCodigo === 'function') o.sinCodigo(); },
      tiene: tiene,
      estado: function () { var x = mio(); return { estado: x.estado, codigo: x.codigo, activo: x.activo, entraron: x.entraron }; }
    };
  }

  return {
    VERSION_PERMISO: VERSION_PERMISO,
    LLAVE_COLA: LLAVE_COLA,
    SITIO: SITIO,
    TEXTOS: TEXTOS,
    /* Las que solo leen: no frenan la recarga de la página. */
    LECTURAS: ['mi_invitacion', 'mi_codigo_de_invitar'],
    normalizar: normalizar,
    nombreDelCodigo: nombreDelCodigo,
    delEnlace: delEnlace,
    enlace: enlace,
    textoParaCompartir: textoParaCompartir,
    deParteDe: deParteDe,
    frasePermiso: frasePermiso,
    fraseVerNombre: fraseVerNombre,
    leerCola: leerCola,
    encolar: encolar,
    soltar: soltar,
    quePaso: quePaso,
    mandarCola: mandarCola,
    tarjetaViene: tarjetaViene,
    listaParaAbrir: listaParaAbrir,
    ponerEstilo: ponerEstilo,
    crear: crear,
    esc: esc
  };
});
