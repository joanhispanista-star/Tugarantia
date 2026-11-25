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
 *   · Quien invita ve CUÁNTOS entraron con su código. Ni nombres, ni si los
 *     aprobaron, ni si pagaron (29-sep, 13-nov; Ley 2300).
 *   · «Invitar no te hace responsable del crédito de nadie», siempre a la vista.
 *   · Los $50.000 son CUPO, no plata, y reemplazan lo que tengan por sus datos
 *     si es menos: se toma el mayor, no la suma. La plata la entrega Joan
 *     después de mirar. Ninguna frase los promete sin «podemos no aprobarlo».
 *   · Las fotos de la cédula y la cara NO son condición (Decreto 1377, art. 6).
 *     Ayudan a que se revise antes; sin ellas lo revisa una persona.
 *   · El permiso «que Laura sepa que ya pagué» es aparte, opcional y sin
 *     marcar. Sin él, quien invita no recibe descuento por esa persona.
 *   · Nada de ganar por pedir más, ni por traer a muchos, ni por lo que hagan
 *     los invitados de otro (Ley 1700).
 *
 * ESTE ARCHIVO NO LLAMA A NADIE por su cuenta: escribe el código, lo lee, dice
 * las frases y lleva la cola del teléfono. La llamada la pone cada página
 * (play/ y socio.html), con su propia sesión.
 *
 * La normalización es LA MISMA de base/20261125_invitar_con_codigo.sql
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
  /* La versión de la frase del permiso: se guarda con él. Si la frase cambia,
     cambia esto (y lo mira el abogado). */
  var VERSION_PERMISO = 'invitar-2026-11-25';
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

  /** La frase del permiso. Aparte, opcional y sin marcar. */
  function frasePermiso(codigo) {
    var n = nombreDelCodigo(codigo) || 'quien me invitó';
    return 'Autorizo que ' + n + ' sepa que ya pagué mi primer crédito, para que reciba su descuento. ' +
      'Puedo decir que no: no cambia mi crédito.';
  }

  var TEXTOS = {
    /* En la app de quien invita. */
    titulo: 'Tu código de invitación',
    sub: 'Se lo das a alguien de confianza, o le mandas tu enlace.',
    no_responde: 'Invitar no te hace responsable del crédito de nadie. El crédito de cada persona se estudia como todos.',
    descuento: 'Cuando alguien que invitaste paga su primer crédito y nos autorizó a contarlo, te llega un descuento con tu corte, sin nombres.',
    apagado: 'Tu código está en pausa por ahora. Los que ya entraron con él se quedan.',
    /* En el registro de la persona nueva. */
    no_existe: 'Ese código no existe o ya no sirve. Revísalo con quien te lo dio, o sigue sin código: tu registro es igual.',
    propio: 'Ese es tu propio código. Sirve para invitar a otra persona.',
    sin_comprobar: 'Guardamos el código. Lo comprobamos cuando abras tu cuenta.',
    espera: 'Se probaron muchos códigos seguidos. Guardamos el tuyo y lo comprobamos cuando abras tu cuenta.',
    condicion: 'Es tu cupo para empezar, no dinero. Se abre cuando revisemos tus datos, y podemos no aprobarlo.',
    fotos: 'Las fotos de tu cédula y de tu cara son opcionales: con ellas se revisa antes.'
  };

  /* --------------------------------------------------------- LA COLA --------
     Si al abrir la cuenta no hay señal, el código se queda en el teléfono
     ATADO AL CELULAR de esa cuenta y se vuelve a intentar cuando ella entre.
     Nunca suelto: en un teléfono prestado, el código de María no puede caer en
     la cuenta de Pedro. Se guarda lo mínimo: celular, código y si autorizó. */
  function leerCola(almacen) {
    try {
      var j = JSON.parse((almacen && almacen.getItem(LLAVE_COLA)) || 'null');
      if (!j || typeof j !== 'object' || !/^3\d{9}$/.test(String(j.celular || '')) || !normalizar(j.codigo)) return null;
      return { celular: String(j.celular), codigo: normalizar(j.codigo), autoriza: j.autoriza === true };
    } catch (e) { return null; }
  }
  function encolar(almacen, celular, codigo, autoriza) {
    var c = normalizar(codigo), cel = String(celular || '');
    if (!c || !/^3\d{9}$/.test(cel)) return null;
    var fila = { celular: cel, codigo: c, autoriza: autoriza === true };
    try { almacen.setItem(LLAVE_COLA, JSON.stringify(fila)); } catch (e) { /* sin espacio: se intenta ahora igual */ }
    return fila;
  }
  function soltar(almacen) { try { almacen.removeItem(LLAVE_COLA); } catch (e) { /* nada */ } }

  /** Qué hacer con lo que contestó usar_codigo_de_invitar:
   *  'listo' (quedó), 'no' (no va a quedar: se suelta) o 'despues' (reintentar). */
  function quePaso(respuesta) {
    if (!respuesta || typeof respuesta !== 'object') return 'despues';
    if (respuesta.ok === true) return 'listo';
    if (respuesta.motivo === 'codigo' || respuesta.motivo === 'propio') return 'no';
    return 'despues';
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
    leerCola: leerCola,
    encolar: encolar,
    soltar: soltar,
    quePaso: quePaso,
    esc: esc
  };
});
