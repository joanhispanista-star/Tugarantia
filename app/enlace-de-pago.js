/* ============================================================================
 * PAGAR CON UN ENLACE — 24 de diciembre de 2026
 *
 * LO QUE PIDIÓ JOAN: «el cliente aún no puede pagar desde la app, quiero que
 * tengan un botón de pago». El botón que cobra solo (app/pagar.js) está hecho y
 * espera las credenciales de producción de TumiPay. Mientras llegan, Joan escogió
 * «Enlaces de TumiPay»: él crea el enlace de ese cliente en la página de TumiPay,
 * lo pega en el CRM (panel/enlaces-pago-crm.js) y el cliente paga desde aquí.
 *
 * 30-dic-2026 — EL BOTÓN DICE «PAGAR CRÉDITO», SIEMPRE. Al que no tenía enlace le salía
 * «Pedir el enlace para pagar». Joan: «no quiero que diga pedir enlace, quiero que diga
 * pagar». Ahora es un solo botón, tenga o no su enlace puesto. Con el enlace, abre la
 * pantalla de pagar. Sin él, la misma pantalla le avisa a Joan, dice que toca esperar y
 * cambia sola cuando él lo pone; si pasan 15 minutos, ofrece el WhatsApp de servicio al
 * cliente, con la regla del chat (app/sin-respuesta.js). La palabra «enlace» es de Joan:
 * el cliente no la lee en ninguna parte.
 *
 * LO QUE NO SE PUEDE ROMPER:
 *   · Solo se abre una página de TumiPay. La dirección se revisa al pegarla en el
 *     CRM y otra vez aquí, antes de pintarla (revisar).
 *   · Un enlace es por UN valor y dura unas horas. Si lo que debe hoy ya no es lo
 *     que debía cuando Joan lo puso (abonó, corrió otro día de recargo), o si se
 *     venció, no se muestra: pagar de menos, o dos veces, es peor que pedir otro. Y
 *     si después le anotaron un pago, ni siquiera viaja (puente.enlaceDePago).
 *   · LA APP NO SABE SI EL PAGO LLEGÓ. La plata entra a la cuenta de TumiPay y la
 *     anota Joan. «Ya pagué» solo le avisa, y ninguna frase de aquí dice «recibimos
 *     tu pago»: eso lo dice app/pagar.js, que sí se lo pregunta a TumiPay.
 *   · A QUIEN LE TOCA ESPERAR SE LE DICE. Sin enlace no se puede pagar todavía: la
 *     pantalla no lo disimula ni promete una hora, y no muestra nada que se pueda abrir.
 *   · Quien avisó que pagó no vuelve a ver el botón de pagar hasta que su cuenta cambie,
 *     Joan le ponga otro enlace o pasen tres días, el mismo freno de app/pagar.js.
 *   · Cuando a alguien le salga el botón que cobra solo, este se calla (automatico):
 *     dos botones de pagar son dos cobros.
 *   · Joan, mirando con «Ver como», ve lo mismo que su cliente y no le escribe a
 *     nadie en su nombre.
 *
 * ESTE ARCHIVO NO DECIDE NADA DE LA PLATA: cuánto se debe hoy lo trae la página, ya
 * hecho. La mitad de arriba (revisar, estado, los textos) también la usa el CRM:
 * los dos lados tienen que contestar lo mismo sobre el mismo enlace.
 *
 * Vigila: pruebas/enlace-de-pago.test.js
 * ==========================================================================*/
/* 30-dic-2026 — LA FIRMA DE LLEGADA, la misma de app/puente.js (ver su nota del 23-oct).
   Este archivo cambió y las páginas lo piden con la versión en la dirección (…?v=199).
   Va PRIMERO a propósito, y en Node no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  var x = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = x;
  else raiz.EnlaceDePago = x;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MINUTO = 60 * 1000, HORA = 60 * MINUTO, DIA = 24 * HORA;
  /* Los mismos tres días de app/pagar.js y de la base (pago_iniciar). */
  var FRENO_MS = 3 * DIA;
  /* Lo que se pidió ayer y no llegó se puede volver a pedir hoy. */
  var PIDIO_MS = 12 * HORA;
  /* A quien está esperando con la app abierta le llega solo: se mira
     cada tanto, y no para siempre. A los demás se les mira al volver a Inicio, si hace
     más de un minuto que se miró: la app solo pide la cuenta al abrirla, y sin esto el
     enlace que Joan puso (o el pago que ya anotó) no se veía hasta cerrarla. */
  var CADA_MS = 45 * 1000, ESPERA_MS = 30 * MINUTO, RATO_MS = MINUTO;
  /* Lo más que recibe TumiPay en un solo pago, según su documentación. */
  var MAXIMO = 2000000;
  /* Las casas de TumiPay. Un enlace de cualquier otra parte no se abre. */
  var CASAS = ['topup.com.co', 'tumipay.co', 'tumipay.com'];
  var CODIGO = /^[A-Za-z0-9-]{1,20}$/;

  var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function texto(v) { return v == null ? '' : String(v); }
  function entero(v) { var n = Math.round(Number(v)); return isFinite(n) && n > 0 ? n : 0; }
  function lista(v) { return Array.isArray(v) ? v : []; }
  function sonDe(iso) { var t = typeof iso === 'number' ? iso : Date.parse(texto(iso)); return isFinite(t) ? t : 0; }
  /* La hora de Colombia, sin pedirle la zona al teléfono: siempre son cinco horas.
     Ya termina en punto («p. m.»): si cierra la frase, no se le pone otro. */
  function cuando(iso) {
    var t = sonDe(iso); if (!t) return '';
    var d = new Date(t - 5 * HORA), h = d.getUTCHours(), m = d.getUTCMinutes();
    return DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MESES[d.getUTCMonth()] + ', ' + (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' a. m.' : ' p. m.');
  }

  /* ========================================================================
   * EL ENLACE — lo mismo para la app y para el CRM
   * ====================================================================== */
  /**
   * ¿Es una página de pago de TumiPay? Acepta el enlace solo o dentro de un texto
   * copiado («Paga aquí: https://…»).
   * @returns {{ok:boolean, url:string, casa:string, prueba:boolean, motivo:string}}
   *   motivo: vacio · no_es · sin_candado · otra_casa · portada
   */
  function revisar(v) {
    var no = function (motivo, casa) { return { ok: false, url: '', casa: casa || '', prueba: false, motivo: motivo }; };
    var t = texto(v).trim(); if (!t) return no('vacio');
    var hallado = /https?:\/\/[^\s<>"'`\\]+/i.exec(t); if (!hallado) return no('no_es');
    var u; try { u = new URL(hallado[0]); } catch (e) { return no('no_es'); }
    var casa = texto(u.hostname).toLowerCase();
    if (u.protocol !== 'https:') return no('sin_candado', casa);
    /* «https://topup.com.co@otra.com» abre otra.com: ni usuario, ni puerto raro. */
    if (u.username || u.password || u.port || u.href.length > 600) return no('no_es', casa);
    var suya = CASAS.some(function (c) { return casa === c || casa.slice(-(c.length + 1)) === '.' + c; });
    if (!suya) return no('otra_casa', casa);
    /* La portada y la documentación no son la página de un cobro. */
    if (/^(www|docs|api)\b/.test(casa) || (u.pathname + u.search + u.hash).length < 3) return no('portada', casa);
    return { ok: true, url: u.href, casa: casa, prueba: /(^|[.-])uat([.-]|$)/.test(casa), motivo: '' };
  }
  /**
   * ¿Se le puede mostrar hoy? 'no_hay' · 'mal' · 'vencido' · 'cambio' · 'sirve'.
   * @param {object} e  {url, monto, que, debe, vence}: `debe` es lo que debía cuando se
   *   puso, y `que` qué paga: 'todo', 'prorroga' u 'otro'. El de una parte ('otro') no
   *   depende de cuánto crezca el recargo: sirve mientras no deba menos.
   * @param {number} debe  lo que debe hoy
   */
  function estado(e, debe, ahora) {
    if (!e || !e.url) return 'no_hay';
    if (!revisar(e.url).ok || !entero(e.monto)) return 'mal';
    if (sonDe(e.vence) <= ahora) return 'vencido';
    var antes = entero(e.debe), hoy = entero(debe);
    return hoy === antes || (e.que === 'otro' && hoy > antes) ? 'sirve' : 'cambio';
  }

  /* LO QUE LE LLEGA A JOAN POR EL CHAT. Lo escribe la app y lo lee el CRM, para
     ponerlo de primero en su lista (leer). Si cambia aquí, cambia allá. El cliente lo ve
     en su conversación como suyo. leer() entiende también cómo lo decía la app antes del
     30-dic-2026: esos mensajes siguen en las conversaciones. */
  function pide(monto, credito) { return 'Quiero pagar ' + monto + ' de mi crédito ' + credito + '.'; }
  function avisa(monto, credito) { return 'Ya pagué ' + monto + ' de mi crédito ' + credito + ' por TumiPay.'; }
  function leer(mensaje) {
    var m = /^(?:(Quiero pagar)|Ya pagué) \$\s?([\d.,]+) de mi crédito ([A-Za-z0-9-]{1,20})(\.$|\. ¿Me mandan el enlace| por TumiPay| con el enlace)/.exec(texto(mensaje).trim());
    if (!m || !!m[1] !== (m[4].charAt(0) === '.')) return null;
    return { que: m[1] ? 'pide' : 'avisa', monto: entero(m[2].replace(/\D/g, '')), credito: m[3] };
  }

  /* ========================================================================
   * EN LA APP
   * ====================================================================== */
  /**
   * @param {object} o  lo que pone la página:
   *   nombre        el nombre global con que lo llaman los botones ('EP')
   *   quien()       el celular de la sesión; '' si no hay sesión propia
   *   mirando()     true si es Joan con «Ver como»
   *   creditos()    lo de PG (boton, hoy, cuota, cuotas, pacto, todo, desde, letra, garantia)
   *                 y además enlace (lo que trae el paquete) y huella (cambia cuando le
   *                 anotan algo). `boton` es como se llama el botón: «Pagar crédito»
   *   cuenta()      la cuenta que se está viendo: otro objeto cada vez que se vuelve a pedir
   *   seOfrece()    true si el botón le sale también a quien no tiene enlace (negocio.pide_enlace)
   *   automatico(codigo)  true si a ese crédito ya le sale el botón que cobra solo
   *   escribir(t)   le escribe a Joan por el chat, con la sesión: promesa de '' si le
   *                 llegó, o de lo que hay que decirle a la persona
   *   escritura(p)  cuenta una escritura en camino (la app no recarga encima)
   *   cambio()      promesa: true si la nube ya tiene algo distinto de lo que se ve
   *   tranquila()   true si la página se puede volver a pintar sin quitarle nada a nadie
   *   socorro(caja, desde)  pone en `caja` el WhatsApp de servicio al cliente si lleva
   *                 mucho esperando (o la deja vacía)
   *   guardar(t), leer()  lo que se queda en este teléfono, en texto
   *   pantalla(h, nueva), enPantalla(), enInicio(), inicio(recargar), chat()
   *   porId, COP, esc, ahora(), reloj, documento
   */
  function crear(o) {
    var N = o.nombre || 'EP', COP = o.COP, esc = o.esc;
    var E = limpio(), tic = null;

    /* `va` (el mensaje que va en camino), `mal` (por qué no salió) y `avisado` son de un
       crédito, no de la pantalla: con dos, lo de uno no se le puede pegar al otro. */
    function limpio() { return { de: '', cuenta: null, visto: 0, credito: '', va: {}, mal: {}, avisado: '', mirando: false, toco: false, dice: '', pintado: '', sigue: null, notas: null }; }
    /* Lo de una cuenta no se le queda a la siguiente en el mismo teléfono. */
    function mio() {
      var q = texto(o.quien()) || (o.mirando() ? 'mirando' : ''), cuenta = o.cuenta();
      if (E.de !== q) { E = limpio(); E.de = q; parar(); }
      if (E.cuenta !== cuenta) { E.cuenta = cuenta; E.visto = o.ahora(); }   // recién pedida: ya se miró
      return !!q;
    }
    function elCredito(codigo) {
      return lista(o.creditos()).filter(function (c) { return c && texto(c.codigo) === texto(codigo) && CODIGO.test(texto(c.codigo)); })[0] || null;
    }

    /* ---------------- lo que se acuerda este teléfono ----------------
       Qué quiso pagar y qué pago avisó, por crédito. `huella` es cómo estaba el
       crédito ese día: si Joan le anotó algo después, lo de antes ya no cuenta. `con`
       es el enlace que tenía: si Joan le pone otro, es para que pague. */
    function notas() {
      if (o.mirando()) return {};
      var x = null; try { x = JSON.parse(o.leer() || 'null'); } catch (e) { x = null; }
      return x && typeof x === 'object' && !Array.isArray(x) ? x : E.notas || {};
    }
    function anotar(c, que, monto) {
      var x = notas(), n = x[c.codigo] && typeof x[c.codigo] === 'object' ? x[c.codigo] : {};
      n[que] = { monto: monto, en: o.ahora(), huella: c.huella, con: texto(c.enlace && c.enlace.url) };
      if (que === 'avisa') delete n.pide;
      x[c.codigo] = n; E.notas = x;
      try { o.guardar(JSON.stringify(x)); } catch (e) { /* modo privado: se acuerda hasta que cierre la app */ }
    }
    function nota(c, que, dura) {
      var x = notas()[c.codigo], n = x && x[que];
      return n && n.huella === c.huella && o.ahora() - Number(n.en) < dura && o.ahora() >= Number(n.en) - DIA ? n : null;
    }
    function yaAviso(c) { var n = nota(c, 'avisa', FRENO_MS); return n && (!c.enlace || texto(c.enlace.url) === n.con) ? n : null; }
    function yaPidio(c) { var n = nota(c, 'pide', PIDIO_MS); return n && entero(n.monto) === entero(c.hoy) ? n : null; }
    function sirve(c) { return estado(c.enlace, c.hoy, o.ahora()) === 'sirve'; }
    /* Quiso pagar y su página no está. Si Joan ya le puso una después, ese aviso se
       atendió: aunque se haya vencido sin usarla, toca avisarle otra vez. */
    function espera(c) { var n = !sirve(c) && yaPidio(c); return n && (!c.enlace || texto(c.enlace.url) === n.con) ? n : null; }

    /* ---------------- en Inicio, debajo de lo que debe ---------------- */
    function boton(accion, dice, clases, apagado) {
      return '<button type="button" class="btn ' + clases + '" onclick="' + N + '.' + accion + '"' + (apagado ? ' disabled' : '') + '>' + esc(dice) + '</button>';
    }
    /** Siempre el mismo botón, esté o no la página de pago: quien contesta es pagar(). */
    function html(codigo) {
      var c = mio() && elCredito(codigo); if (!c || !entero(c.hoy) || o.automatico(c.codigo)) return '';
      var aviso = yaAviso(c), puesta = sirve(c), suma = puesta ? entero(c.enlace.monto) : entero(c.hoy);
      if (aviso) {
        return '<div class="aviso info pg-llego"><b>Nos avisaste que pagaste ' + esc(COP(aviso.monto)) + '.</b><br>Fue el ' + esc(cuando(aviso.en)) +
          ' Miramos que haya llegado y lo anotamos: cuando quede, cambia lo que ves aquí.</div>' +
          (puesta ? boton("abrir('" + c.codigo + "')", 'Ver otra vez la página de pago', 'sec sm arriba') : '');
      }
      if (!puesta && !sePide(c)) return '';
      var parte = suma !== entero(c.hoy);
      return boton("pagar('" + c.codigo + "')", parte ? 'Pagar ' + COP(suma) : nombre(c), 'arriba') + '<div class="muted pg-pie">' +
        (espera(c) ? 'Te estamos alistando la página de pago' : puesta && !parte && yaPidio(c) ? '<b>Ya está lista tu página de pago</b>' :
          esc(parte ? deQue(c, c.enlace) : c.garantia && !c.letra ? 'Son los ' + COP(suma) + ' de tu crédito. ' + APARTE + '.' : 'Con Bre-B desde tu banco o Nequi, o con otro medio')) + '</div>';
    }
    function nombre(c) { return texto(c.boton) || 'Pagar crédito'; }
    /* Una cuota que todavía no empieza no se ofrece pagar: su costo no existe. */
    function sePide(c) { return o.seOfrece() && !c.desde; }
    function pintarCajas() {
      lista(o.creditos()).forEach(function (c) {
        var caja = c && o.porId('epCaja-' + c.codigo);
        if (caja) caja.innerHTML = html(c.codigo);
      });
      vigilar();
    }

    /* ---------------- la pantalla ---------------- */
    var APARTE = 'La cuota de tu préstamo con garantía se paga aparte';
    function deQue(c, e) {
      var monto = entero(e.monto), hoy = entero(c.hoy), del = c.letra ? ' del crédito ' + c.letra : '';
      if (e.que === 'prorroga') return 'Es tu prórroga: lo demás pasa a la otra quincena, con su costo.';
      if (monto === hoy) {
        if (c.pacto) return 'Es lo que acordamos.';
        if (entero(c.cuotas)) return 'Es tu cuota ' + c.cuota + ' de ' + c.cuotas + del + '.';
        return c.garantia && !del ? 'Es lo de tu crédito. ' + APARTE + ': escríbenos por el chat.' : 'Es todo lo que debes hoy' + del + '.';
      }
      if (monto === entero(c.todo)) return 'Con esto terminas de pagar el crédito.';
      return 'Es ' + (monto < hoy ? 'una parte: h' : 'lo que hablamos. H') + 'oy debes ' + COP(hoy) + '.';
    }
    /* La espera se vuelve a pintar cada tanto: si dice lo mismo, no se toca. */
    function poner(h, nueva) {
      h = '<div class="pg">' + h + '</div>';
      if (nueva || h !== E.pintado) { E.pintado = h; o.pantalla(h, nueva); }
    }
    function pintar(nueva) {
      var c = mio() && elCredito(E.credito); if (!c) return volver();
      var va = E.va[c.codigo], error = E.mal[c.codigo], avisado = E.avisado === c.codigo;
      var h = '<div class="pg-cab"><button type="button" class="pg-atras" onclick="' + N + '.volver()" aria-label="Volver a Inicio">‹</button><h2>' +
        esc(avisado ? 'Gracias por avisar' : nombre(c)) + '</h2></div>';
      if (avisado) {
        return poner(h + '<div class="card"><p class="sub">Miramos que tu pago haya llegado y lo anotamos. Cuando quede, cambia lo que ves en Inicio.</p>' +
          boton('volver()', 'Volver a Inicio', 'arriba') + '</div>' +
          '<div class="aviso">¿Tienes el comprobante? Mándanos la foto por el chat y lo encontramos más rápido.</div>' + boton('escribenos()', 'Mandar el comprobante', 'sec sm arriba'), nueva);
      }
      var puesta = sirve(c), n = espera(c);
      if (!puesta && !n && !va && !error && !o.mirando()) return volver();   // se venció, o cambió lo que debe: Inicio lo dice
      var e = puesta ? c.enlace : { monto: c.hoy }, v = esc(COP(entero(e.monto))), mal = error ? '<div class="aviso ambar" role="alert">' + esc(error) + '</div>' : '';
      h += (puesta && revisar(e.url).prueba ? '<div class="aviso ambar">Página de prueba: aquí no se mueve plata de verdad.</div>' : '') +
        (puesta && yaAviso(c) ? '<div class="aviso ambar"><b>Ya nos avisaste que pagaste.</b> Si fue así, no pagues otra vez.</div>' : '') +
        '<div class="card pg-centro"><div class="etq">Vas a pagar</div><div class="cifra">' + v + '</div><div class="muted">' + esc(deQue(c, e)) + '</div>' +
          (puesta ? '<a class="btn arriba" href="' + esc(revisar(e.url).url) + '" target="_blank" rel="noopener noreferrer">Pagar ' + v + '</a>' +
            '<div class="pg-reloj">Vale hasta el ' + esc(cuando(e.vence)) + '</div>' : '') + '</div>';
      if (puesta) {
        h += '<ol class="pg-pasos"><li>Toca «Pagar ' + v + '»: se abre la página de TumiPay.</li>' +
            '<li>Escoge <b>Bre-B</b>. Te sale una llave que dura 15 minutos: cópiala y transfiere <b>' + v + '</b> desde tu banco o Nequi.</li><li>Vuelve aquí y toca «Ya pagué».</li></ol>' +
          mal + boton('yaPague()', va ? 'Avisando…' : 'Ya pagué', 'sec arriba', !!va) +
          '<p class="muted pg-legal">Si tu banco te muestra el nombre de TumiPay, está bien: recibe el pago por nosotros. Nunca te pedimos la clave de tu banco.</p>';
      } else if (mal) {
        h += mal + boton("pagar('" + c.codigo + "')", 'Intentar otra vez', 'arriba');
      } else {
        h += '<div class="pg-espera" role="status"><i aria-hidden="true"></i><span>' + (va ? 'Un momento…' :
            '<b>Te estamos alistando la página de pago.</b> La pone una persona y puede tardar un rato. Sale aquí mismo: puedes cerrar la app y volver.') + '</span></div>' +
          (n ? '<div class="muted pg-pie">Esperando desde el ' + esc(cuando(n.en)) + '</div>' + boton('mirar()', E.mirando ? 'Mirando…' : 'Mirar si ya está', 'sec sm arriba', E.mirando) +
            (E.dice ? '<div class="muted pg-pie" role="status">' + esc(E.dice) + '</div>' : '') + '<div id="epSocorro"></div>' : '') +
          (o.mirando() ? '<div class="aviso info">Estás viendo la app como tu cliente: desde aquí no se le escribe a nadie en su nombre. Esto es lo que ve hasta que le pongas su enlace en el CRM.</div>' : '');
      }
      poner(h, nueva);
      var caja = n && o.socorro && o.porId('epSocorro'); if (caja) o.socorro(caja, Number(n.en));
    }

    /* ---------------- lo que toca la persona ---------------- */
    function entrar(c) { E.credito = c.codigo; E.avisado = ''; E.dice = ''; delete E.mal[c.codigo]; parar(); }
    /** La pantalla de pagar: lista, o esperando. false si no hay ninguna de las dos. */
    function abrir(codigo) {
      var c = mio() && elCredito(codigo);
      if (!c || !entero(c.hoy) || o.automatico(c.codigo) || !(sirve(c) || espera(c))) { if (o.enInicio()) pintarCajas(); return false; }
      entrar(c); pintar(true); vigilar();
      return true;
    }
    /** El botón de Inicio. Con la página lista, abre la pantalla de pagar. Si no, la abre
        igual, le avisa a Joan y la persona espera ahí. */
    function pagar(codigo) {
      var c = mio() && elCredito(codigo); if (!c) return Promise.resolve(false);
      if (E.va[c.codigo]) { if (o.enInicio()) { entrar(c); pintar(true); } return Promise.resolve(false); }   // ya va en camino
      if (abrir(c.codigo)) return Promise.resolve(true);
      if (!entero(c.hoy) || o.automatico(c.codigo) || !sePide(c)) return Promise.resolve(false);
      var e = E; entrar(c);
      if (o.mirando()) { pintar(true); return Promise.resolve(false); }
      e.va[c.codigo] = 'pide'; pintar(true);
      /* Joan se la pudo poner con la app ya abierta: antes de avisarle, se mira. */
      return (o.ahora() - e.visto > RATO_MS ? Promise.resolve().then(function () { return o.cambio(); }).catch(function () { return false; }) : Promise.resolve(false)).then(function (hay) {
        if (e !== E) return false;
        delete e.va[c.codigo];
        if (!o.enPantalla() || e.credito !== c.codigo) return false;   // se devolvió: todavía no se le ha avisado a nadie
        if (hay) { recargar(c.codigo, true); return true; }
        return escribir(c, 'pide', entero(c.hoy)).then(function (si) { contar(c, false); return si; });
      });
    }
    /* Llegó la respuesta: se ve donde esté la persona, que ya pudo irse a otra parte. */
    function contar(c, nueva) {
      if (o.enInicio()) pintarCajas();
      else if (o.enPantalla() && E.credito === c.codigo) { pintar(nueva); vigilar(); }
    }
    /* La cuenta se vuelve a pedir entera, y eso termina en Inicio. A quien estaba en la
       pantalla de pagar se le devuelve a ella (seguir). `pide`: iba a avisarle a Joan. */
    function recargar(codigo, pide) { E.sigue = { codigo: codigo, pide: pide, en: o.ahora() }; parar(); o.inicio(true); }
    function seguir() {
      var s = E.sigue; if (!s || !o.enInicio()) return;
      E.sigue = null;
      /* Cuando Inicio termine de pintarse, como si la persona lo volviera a tocar. */
      if (o.ahora() - s.en < RATO_MS) Promise.resolve().then(function () { if (o.enInicio()) (s.pide ? pagar : abrir)(s.codigo); });
    }
    function volver() { E.credito = ''; E.avisado = ''; E.dice = ''; o.inicio(false); return true; }
    function escribenos() { E.credito = ''; E.avisado = ''; o.chat(); return true; }

    var MIRANDO = 'Estás viendo la app como tu cliente: desde aquí no se le escribe a nadie en su nombre.';
    /* Le escribe a Joan. El teléfono solo se acuerda si el mensaje llegó: si no,
       la persona creería que avisó. */
    function escribir(c, que, monto) {
      var e = E; delete e.mal[c.codigo]; e.dice = '';
      if (o.mirando()) { e.mal[c.codigo] = MIRANDO; return Promise.resolve(false); }
      e.va[c.codigo] = que;
      var p = Promise.resolve().then(function () { return o.escribir(que === 'avisa' ? avisa(COP(monto), c.codigo) : pide(COP(monto), c.codigo)); });
      o.escritura(p);
      return p.then(function (r) { return texto(r); }, function () { return 'No pudimos mandarlo. Revisa tu internet y vuelve a intentar.'; }).then(function (mal) {
        if (e !== E) return false;                     // salió de su cuenta mientras tanto
        delete e.va[c.codigo];
        if (!mal) { anotar(c, que, monto); return true; }
        e.mal[c.codigo] = mal;
        return false;
      });
    }
    function yaPague() {
      var c = mio() && elCredito(E.credito); if (!c || !c.enlace || E.va[c.codigo] || E.avisado) return Promise.resolve(false);
      var e = E, p = escribir(c, 'avisa', entero(c.enlace.monto)); if (o.enPantalla()) pintar(false);
      return p.then(function (si) {
        if (e !== E) return si;
        if (si && o.enPantalla() && e.credito === c.codigo) e.avisado = c.codigo;
        contar(c, si);
        return si;
      });
    }

    /* ---------------- enterarse sin que la persona haga nada ---------------- */
    function oculta() { return !!(o.documento && o.documento.hidden); }
    function elQueEspera() {
      if (!mio() || o.mirando() || !(o.enInicio() || o.enPantalla())) return null;
      return lista(o.creditos()).filter(function (c) {
        return c && entero(c.hoy) && sePide(c) && !yaAviso(c) && !o.automatico(c.codigo) && espera(c) && (o.enInicio() || c.codigo === E.credito);
      }).sort(function (a, b) { return yaPidio(b).en - yaPidio(a).en; })[0] || null;   // el último que tocó
    }
    /** Le pregunta a la nube si hay algo nuevo. `solo`: lo hizo el reloj, no la persona. */
    function mirar(solo) {
      if (!mio() || o.mirando()) return Promise.resolve(false);
      var e = E, cuenta = o.cuenta(), donde = o.enPantalla(), iba = e.mirando, repinta = function () { if (donde && !e.avisado) pintar(false); };
      e.mirando = true; if (!solo) { e.toco = true; e.dice = ''; repinta(); }
      if (iba) return Promise.resolve(false);          // el reloj ya estaba en eso: contesta esa misma vuelta
      return Promise.resolve().then(function () { return o.cambio(); }).then(function (si) { return si ? 'si' : 'no'; }, function () { return 'red'; }).then(function (r) {
        var toco = e.toco; e.mirando = e.toco = false;
        /* Se fue a otra parte, salió, o la cuenta ya se volvió a pedir por otro lado. */
        if (e !== E || cuenta !== o.cuenta() || donde !== o.enPantalla() || (!donde && !o.enInicio())) return false;
        if (r === 'si') {
          /* Algo cambió, pero va un mensaje en camino o se le quitaría lo que está leyendo:
             `visto` queda como estaba, y se mira otra vez apenas se pueda. */
          if (Object.keys(e.va).length || (donde ? e.avisado : !toco && !o.tranquila())) { repinta(); return false; }
          if (donde) recargar(e.credito, false); else { parar(); o.inicio(true); }
          return true;
        }
        if (r === 'no') e.visto = o.ahora();
        if (toco) e.dice = r === 'red' ? 'No pudimos mirar. Revisa tu internet.' : 'Todavía no está.';
        repinta();                                     // y al rato de esperar, el WhatsApp
        return false;
      });
    }
    function latir() {
      var c = elQueEspera(); if (!c || o.ahora() - Number(yaPidio(c).en) > ESPERA_MS) return parar();
      if (!oculta()) mirar(true);
    }
    /* Al llegar a Inicio o a la pantalla de pagar, o al volver a la app. */
    function vigilar() {
      if (!mio()) return parar();
      seguir();
      var c = elQueEspera();
      if (!c) parar();
      else if (tic == null && o.ahora() - Number(yaPidio(c).en) <= ESPERA_MS) tic = o.reloj.setInterval(latir, CADA_MS);
      /* En «Gracias por avisar» no: se le cambiaría la pantalla. Se mira cuando vuelva a Inicio. */
      if (!oculta() && (o.enInicio() || (o.enPantalla() && !E.avisado)) && o.ahora() - E.visto > RATO_MS &&
          lista(o.creditos()).some(function (x) { return x && entero(x.hoy) && !o.automatico(x.codigo); })) mirar(true);
    }
    function parar() { if (tic != null) { o.reloj.clearInterval(tic); tic = null; } }
    if (o.documento && o.documento.addEventListener) {
      o.documento.addEventListener('visibilitychange', function () {
        if (oculta() || !mio()) return;
        if (o.enInicio()) pintarCajas();               // pudo vencerse mientras no miraba; y pregunta
        else if (o.enPantalla()) {
          var c = elCredito(E.credito);
          if (E.avisado || !c) return;
          if (E.va[c.codigo] || E.mal[c.codigo] || o.mirando() || sirve(c) || espera(c)) { pintar(false); vigilar(); } else volver();
        }
      });
    }

    return { html: html, pintarCajas: pintarCajas, vigilar: vigilar, pagar: pagar, abrir: abrir, volver: volver, escribenos: escribenos,
             yaPague: yaPague, mirar: function () { return mirar(false); }, latir: latir,
             soltar: function () { E = limpio(); parar(); }, estado: function () { return E; } };
  }

  return { crear: crear, revisar: revisar, estado: estado, leer: leer, pide: pide, avisa: avisa, cuando: cuando, CASAS: CASAS, MAXIMO: MAXIMO };
});
