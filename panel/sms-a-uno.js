/* ============================================================================
 * UN MENSAJE DE TEXTO A UN SOLO CLIENTE — 15 de diciembre de 2026
 *
 * Joan: «agrega un botón al lado de cada cliente en cobranzas para poder enviar
 * mensajes de texto».
 *
 * Hasta hoy el CRM solo mandaba SMS en tanda (los marcados de la lista). Esto es
 * lo que hay detrás de «✉️ SMS» en cada fila de Cobranzas: armar el texto, medir
 * lo que cuesta, mandarlo y DECIR LA VERDAD de cómo le fue.
 *
 * LO QUE ESTE ARCHIVO ARREGLA, Y POR QUÉ NO ES SOLO UN BOTÓN. La nube manda con
 * pg_net, que es asíncrono: enviar_mensajes() contesta «ok» apenas ENCOLA la
 * petición, antes de que Cocom la haya visto. Si la llave ya no sirve o se acabó
 * el saldo, ese «ok» sale igual. El envío en tanda se queda con él y anota a todo
 * el mundo como contactado. Aquí se sigue preguntando (estado_envio) hasta que
 * Cocom conteste, y hay cuatro finales distintos:
 *
 *   salio     Cocom lo recibió. Se anota en la historia de esa persona.
 *   rechazo   Cocom (o la nube) dijo que no. NO se anota: a esa persona no le
 *             llegó nada, y anotarlo sería mentirle al CRM.
 *   duda      la nube lo mandó y Cocom no contestó a tiempo. SE ANOTA: si sí
 *             salió y no se anota, su historia no lo muestra y se le termina
 *             escribiendo dos veces sin saberlo.
 *   sinred    se cayó el internet de este computador en medio de la llamada. No
 *             se sabe, y lo decide Joan, que es el que ve si tenía señal.
 *
 * «Cocom lo recibió» no es «le llegó»: el registro de Cocom se queda en
 * pendiente aunque el SMS llegue (medido el 3-oct-2026), así que la pantalla no
 * promete la entrega.
 *
 * Aquí no hay ni una llave: la de Cocom vive en la nube (config_privada) y el
 * navegador nunca la ve. Tampoco decide A QUIÉN se le manda: eso lo arma
 * crm.html (smsDe). Desde el 18-dic-2026 ni este archivo ni ese miran la hora
 * ni cuántas veces se le ha escrito: el CRM informa y quien cobra decide.
 *
 * Vigila: pruebas/sms-a-uno.test.js
 * ========================================================================== */
/* 18-dic-2026 — LA FIRMA DE LLEGADA, la misma de app/puente.js (ver su nota del
   23-oct). Este archivo cambió desde lo publicado y panel/crm.html lo pide con la
   versión en la dirección (…?v=182). Va PRIMERO a propósito, y en Node no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.SmsAUno = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* Tres SMS pegados son 459 letras. Más largo no es un mensaje de texto, es una
     carta: se paga cada pedazo y en muchos teléfonos llega partido. */
  var TOPE_PEDAZOS = 3;
  /* La nube espera a Cocom hasta 20 segundos. Se le pregunta un poco más que eso. */
  var PAUSAS = [1500, 2000, 2500, 3000, 4000, 5000, 6000];

  function texto(v) { return v == null ? '' : String(v); }
  function esc(s) {
    return texto(s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function celularBonito(c) {
    var m = /^(\d{3})(\d{3})(\d{4})$/.exec(texto(c));
    return m ? m[1] + ' ' + m[2] + ' ' + m[3] : texto(c);
  }

  /* QUIÉN ESCRIBE. Colombia no admite remitentes con letras: el cliente ve un
     código corto de números, no «Tu Garantía». Un texto de Joan que no lo diga es
     un número desconocido pidiendo plata, y la CRC pide además que el mensaje
     lleve la marca. Si no la trae escrita, se pone al comienzo. */
  var MARCA = 'Tu Garantia';

  /**
   * Lo que de verdad le llega al cliente: lo que escribió Joan, sin tildes (una
   * sola pone a pagar doble), diciendo quién escribe, y con la salida obligatoria
   * al final, que no se puede quitar. `E` es app/cobranza-envio.js.
   */
  function armar(escrito, E) {
    var salida = texto(E.SALIDA_SMS).trim();
    var t = texto(escrito).replace(/\s+/g, ' ').trim();
    /* Si dejó escrita la salida (o pegó un mensaje que ya la traía), no va dos veces. */
    while (t && t.slice(-salida.length).toLowerCase() === salida.toLowerCase()) t = t.slice(0, -salida.length).trim();
    var cuerpo = E.sinTildes(t).trim();
    var conMarca = cuerpo.toLowerCase().indexOf(MARCA.toLowerCase()) >= 0 ? cuerpo : MARCA + ': ' + cuerpo;
    /* Sin punto al final, la salida se pegaba a su última palabra: «Un abrazo, Joan Responde SALIR…». */
    var final = cuerpo ? (conMarca + (/[.!?]$/.test(cuerpo) ? ' ' : '. ') + salida) : '';
    var med = E.pedazosSMS(final);
    return { cuerpo: cuerpo, final: final, largo: final.length, pedazos: final ? med.pedazos : 0,
             vacio: !cuerpo, muyLargo: !!final && med.pedazos > TOPE_PEDAZOS };
  }
  /** El mensaje de la casa sin su salida, para ponerlo en la caja donde Joan escribe. */
  function sinSalida(mensaje, E) {
    var salida = texto(E.SALIDA_SMS).trim(), t = texto(mensaje).trim();
    return t.slice(-salida.length) === salida ? t.slice(0, -salida.length).trim() : t;
  }

  /* ---------------------------------------------------------- qué contestó Cocom */
  var POR_NOMBRE = {
    REJECTED_NOT_ENOUGH_CREDITS: 'tu cuenta de Cocom se quedó sin saldo. Recárgala y vuelve a intentarlo.',
    REJECTED_PREPAID_PACKAGE_EXPIRED: 'el paquete de mensajes de tu cuenta de Cocom se venció.',
    REJECTED_DND: 'ese número pidió no recibir mensajes. Márcalo en su ficha con «🔕 Respondió SALIR».',
    REJECTED_DESTINATION: 'Cocom dice que ese número no sirve. Revisa el celular en su ficha.',
    REJECTED_INVALID_DESTINATION: 'Cocom dice que ese número no sirve. Revisa el celular en su ficha.',
    MISSING_TO: 'Cocom dice que ese número no sirve. Revisa el celular en su ficha.',
    REJECTED_SENDER: 'Cocom no reconoce el número desde el que salen tus mensajes. Pregúntales.',
    REJECTED_SOURCE: 'Cocom no reconoce el número desde el que salen tus mensajes. Pregúntales.',
    REJECTED_FLOODING_FILTER: 'Cocom lo frenó por mandar muchos mensajes iguales seguidos. Espera unos minutos.'
  };
  var POR_CODIGO = {
    401: 'la llave de Cocom que está guardada ya no sirve. Hay que crear otra en su portal y pegarla en tu nube: pídele a Claude que te muestre dónde.',
    403: 'la llave de Cocom no tiene permiso para mandar mensajes de texto. Se le da en su portal.',
    429: 'Cocom dice que van muchos mensajes seguidos. Espera un minuto.'
  };
  function comoObjeto(r) {
    if (r && typeof r === 'object') return r;
    try { return JSON.parse(texto(r)); } catch (e) { return null; }
  }

  /** La respuesta de estado_envio(), en una palabra y una frase. */
  function leer(j) {
    if (!j || typeof j !== 'object') return { clase: 'duda', texto: '' };
    if (j.estado === 'encolado') return { clase: 'espera', texto: '' };
    if (j.estado === 'error') {
      /* La petición no llegó a Cocom (no hubo con quién hablar) o se quedó sin
         respuesta. Solo lo primero es un no seguro. */
      var d = texto(j.detalle);
      return /resolve host|connect to|connection refused|failed to connect/i.test(d)
        ? { clase: 'rechazo', texto: 'la nube no pudo hablar con Cocom. Vuelve a intentarlo en un rato.' }
        : { clase: 'duda', texto: '' };
    }
    var codigo = Number(j.codigo) || 0, r = comoObjeto(j.respuesta);
    if (codigo >= 200 && codigo < 300) {
      var m = r && Array.isArray(r.messages) ? r.messages[0] : null;
      var s = (m && m.status) || {};
      var grupo = texto(s.groupName).toUpperCase();
      if (grupo === 'REJECTED' || grupo === 'UNDELIVERABLE' || grupo === 'EXPIRED') {
        return { clase: 'rechazo', texto: POR_NOMBRE[texto(s.name).toUpperCase()] ||
          'Cocom no lo aceptó. Revisa el celular en su ficha y el saldo de tu cuenta de Cocom.', detalle: texto(s.description || s.name) };
      }
      return { clase: 'salio', texto: '' };
    }
    if (codigo >= 500) return { clase: 'duda', texto: '' };   // les falló a ellos: pudo alcanzar a salir
    if (codigo >= 400) {
      var ex = r && r.requestError && r.requestError.serviceException;
      var detalle = texto((ex && ex.text) || (r && r.description)).slice(0, 140);
      return { clase: 'rechazo', texto: POR_CODIGO[codigo] ||
        'Cocom no lo aceptó. Revisa el celular en su ficha y el saldo de tu cuenta de Cocom.', codigo: codigo, detalle: detalle };
    }
    return { clase: 'duda', texto: '' };
  }

  /** Por qué la nube no quiso mandarlo (enviar_mensajes con ok: false). */
  function porQueNo(j) {
    var m = texto(j && j.motivo);
    if (m === 'clave') return 'tu clave de sincronización no coincide con la de la nube (Ajustes → Compartir con mis clientes).';
    /* 18-dic-2026 — el CRM ya no mira la hora. Si la nube contesta esto es que todavía tiene
       la reja vieja: falta correr base/20261218_envio_sin_horario.sql. Se dice tal cual. */
    if (m === 'fuera de horario') return 'la nube todavía tiene puesto el horario de cobranza y no lo dejó salir. Pídele a Claude que lo quite.';
    if (m === 'sin llave') return 'falta la llave de Cocom en tu nube. Pídele a Claude que te muestre dónde se pega: la pegas tú.';
    if (m === 'demasiados') return 'son demasiados mensajes en una sola tanda.';
    return 'la nube no lo dejó salir. Vuelve a intentar en un momento; si sigue igual, avísale a Claude.';
  }

  /* ------------------------------------------------------------------- mandarlo */
  function esperar(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

  /**
   * Lo manda y se queda preguntando hasta saber.
   *   o.rpc(fn, cuerpo)  la llamada a la nube (la del CRM)
   *   o.clave            la clave de sincronización del CRM
   *   o.mensaje          { celular, nombre, texto, monto }
   *   o.alEncolar()      la nube ya lo mandó a Cocom: desde aquí pudo haber salido
   * Nunca rechaza: devuelve { clase: 'salio'|'rechazo'|'duda'|'sinred', texto }.
   */
  function mandar(o) {
    var pausas = o.pausas || PAUSAS, pausa = o.esperar || api.esperar;
    function preguntar(i, peticion) {
      if (i >= pausas.length) return Promise.resolve({ clase: 'duda', texto: '' });
      return pausa(pausas[i]).then(function () {
        return o.rpc('estado_envio', { p_clave: o.clave, p_peticion_id: peticion });
      }).then(function (j) {
        var r = leer(j);
        return r.clase === 'espera' ? preguntar(i + 1, peticion) : r;
      }, function () { return preguntar(i + 1, peticion); });   // un corte al preguntar no dice nada del mensaje
    }
    return Promise.resolve().then(function () {
      return o.rpc('enviar_mensajes', { p_clave: o.clave, p_canal: 'sms', p_mensajes: [o.mensaje] });
    }).then(function (j) {
      if (!j || j.ok !== true) return { clase: 'rechazo', texto: porQueNo(j) };
      if (o.alEncolar) o.alEncolar(j);
      var peticion = Number(j.peticion_id);
      return peticion ? preguntar(0, peticion) : { clase: 'duda', texto: '' };
    }, function (e) {
      var m = texto(e && (e.motivo || e.message));
      return /conexi[oó]n|internet|fetch/i.test(m) ? { clase: 'sinred', texto: '' }
                                                  : { clase: 'rechazo', texto: texto(e && e.motivo) || 'no se pudo hablar con la nube.' };
    });
  }

  /* --------------------------------------------------------------- lo que se ve
   * El HTML del cuadro. Los onclick llaman funciones de crm.html; nada de lo que
   * viene de la ficha entra sin esc(). */
  function vistaMedida(a) {
    if (a.vacio) return '<span class="muted">Escribe el mensaje.</span>';
    if (a.muyLargo) return '<b style="color:var(--rojo)">Muy largo: serían ' + a.pedazos + ' SMS. Máximo ' + TOPE_PEDAZOS + '.</b>';
    return a.largo + ' letras · se paga' + (a.pedazos === 1 ? ' <b>1 SMS</b>' : 'n <b>' + a.pedazos + ' SMS</b>');
  }
  /** o: { nombre, celular, debe, escrito, armado, yaHoy } — yaHoy: «Hoy ya le mandaste un mensaje de texto», o ''. */
  function vistaEscribir(o) {
    return '<p style="margin:0 0 10px">Le llega al <b>' + esc(celularBonito(o.celular)) + '</b>. ' + o.debe + '</p>' +
      '<div class="field" style="margin-bottom:0"><label for="smsTexto">El mensaje (cámbialo como quieras)</label>' +
      '<textarea id="smsTexto" rows="4" style="width:100%" maxlength="600" oninput="medirSMS()">' + esc(o.escrito) + '</textarea></div>' +
      '<div class="muted" style="font-size:12px;margin-top:6px">El cliente ve un número corto, no tu nombre: por eso siempre dice «' + MARCA + '». Y al final lleva «' + esc(o.salida) + '», que en Colombia es obligatorio.</div>' +
      '<div id="smsMedida" style="font-size:13px;margin:10px 0">' + vistaMedida(o.armado) + '</div>' +
      '<div style="background:var(--neutro-1);border-radius:10px;padding:12px;line-height:1.5;margin-bottom:12px">' +
        '<div class="muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.06em">Así le llega</div>' +
        '<div id="smsAsi">' + esc(o.armado.final) + '</div></div>' +
      '<div id="smsAviso"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn btn-rojo" id="smsMandar" onclick="mandarSMS()">✉️ Enviar a ' + esc(o.corto || o.nombre) + '</button>' +
        '<button class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button></div>' +
      /* 18-dic-2026 — aquí decía «Gasta el contacto de esta semana… antes del 25-dic el CRM no
         deja escribirle otra vez (Ley 2300)». Ya no hay ese tope. Lo que sí se dice, porque es
         plata: si hoy ya se le escribió. */
      (o.yaHoy ? '<p class="muted" style="font-size:12px;margin:12px 0 0"><b>' + esc(o.yaHoy) + '.</b> ' +
                 'Este sería otro mensaje, y se cobra aparte.</p>' : '') +
      '<p class="muted" style="font-size:12px;margin:12px 0 0">Sale de verdad y se cobra. Queda anotado en su historia. ' +
        'Es para sus pagos: una promoción necesita que te haya dicho que sí.</p>';
  }
  /** o: { motivo, detalle } — solo cuando no hay con qué o a dónde: sin crédito abierto, sin
      celular válido, marcado «respondió SALIR», o la nube sin conectar. Nunca por la hora ni
      por haberle escrito ya (hasta el 18-dic-2026 este cuadro decía «Ahora no se le puede
      escribir» y hasta cuándo: eran los topes de la Ley 2300). */
  function vistaNoSePuede(o) {
    return '<div class="alerta warn"><b>No se le puede mandar el mensaje de texto:</b> ' + esc(o.motivo) + '.' +
      (o.detalle ? '<br>' + esc(o.detalle) : '') + '</div>' +
      '<p class="muted" style="margin:10px 0 0">Sí puedes mirar su historia, anotar y registrarle un pago.</p>';
  }
  /** Cómo terminó. `r` es lo que devuelve mandar(). */
  function vistaFinal(r, corto) {
    var n = esc(corto);
    if (r.clase === 'salio') {
      return '<div class="alerta ok"><b>✅ Salió.</b> Cocom recibió el mensaje para ' + n + ' y se lo entrega a la operadora.</div>' +
        '<p class="muted" style="margin:10px 0 14px">Quedó anotado en «🕘 Su historia».</p>' +
        '<button class="btn btn-negro" onclick="cerrarModal()">Listo</button>';
    }
    if (r.clase === 'duda') {
      return '<div class="alerta warn"><b>⏳ No supe si salió.</b> La nube se lo mandó a Cocom y Cocom no contestó a tiempo.</div>' +
        '<p class="muted" style="margin:10px 0 14px">Lo dejé anotado como enviado, para que no le llegue dos veces. En el portal de Cocom, en los registros, puedes ver si salió.</p>' +
        '<button class="btn btn-negro" onclick="cerrarModal()">Entendido</button>';
    }
    if (r.clase === 'sinred') {
      return '<div class="alerta warn"><b>Se cayó el internet en medio del envío</b> y no sé si alcanzó a salir.</div>' +
        '<p class="muted" style="margin:10px 0 14px">Si este computador no tenía internet, no salió nada.</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-rojo" onclick="volverAlSMS()">No salió: intentar otra vez</button>' +
        '<button class="btn btn-ghost" onclick="anotarSMSDeTodosModos()">Anótalo como enviado</button></div>';
    }
    return '<div class="alerta warn"><b>❌ No salió:</b> ' + esc(r.texto) + '</div>' +
      '<p class="muted" style="margin:10px 0 14px">A ' + n + ' no le llegó nada y no quedó anotado: puedes volver a intentarlo.</p>' +
      '<button class="btn btn-negro" onclick="volverAlSMS()">Volver al mensaje</button>';
  }
  function vistaMandando(corto) {
    return '<div class="alerta info" role="status" id="smsEnCurso"><b>Mandando el mensaje a ' + esc(corto) + '…</b><br>' +
      'Espero a que Cocom conteste (hasta 25 segundos). No cierres el CRM.</div>';
  }

  var api = {
    TOPE_PEDAZOS: TOPE_PEDAZOS, PAUSAS: PAUSAS, esc: esc, celularBonito: celularBonito,
    MARCA: MARCA, armar: armar, sinSalida: sinSalida, leer: leer, porQueNo: porQueNo, esperar: esperar, mandar: mandar,
    vistaMedida: vistaMedida, vistaEscribir: vistaEscribir, vistaNoSePuede: vistaNoSePuede,
    vistaFinal: vistaFinal, vistaMandando: vistaMandando
  };
  return api;
});
