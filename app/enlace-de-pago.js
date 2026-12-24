/* ============================================================================
 * PAGAR CON UN ENLACE — 24 de diciembre de 2026
 *
 * LO QUE PIDIÓ JOAN: «el cliente aún no puede pagar desde la app, quiero que
 * tengan un botón de pago». El botón que cobra solo (app/pagar.js) está hecho y
 * espera las credenciales de producción de TumiPay. Mientras llegan, Joan escogió
 * «Enlaces de TumiPay»: él crea el enlace de ese cliente en la página de TumiPay,
 * lo pega en el CRM (panel/enlaces-pago-crm.js) y al cliente le sale «Pagar ahora»
 * debajo de lo que debe. El que no tiene enlace lo pide con un toque.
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
 *   · Quien avisó que pagó no vuelve a ver «Pagar ahora» hasta que su cuenta cambie,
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
  /* Quien está esperando su enlace con la app abierta lo ve llegar solo: se mira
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
     ponerlo de primero en su lista (leer). Si cambia aquí, cambia allá. */
  function pide(monto, credito) { return 'Quiero pagar ' + monto + ' de mi crédito ' + credito + '. ¿Me mandan el enlace de pago?'; }
  function avisa(monto, credito) { return 'Ya pagué ' + monto + ' de mi crédito ' + credito + ' con el enlace de TumiPay.'; }
  function leer(mensaje) {
    var m = /^(Quiero pagar|Ya pagué) \$\s?([\d.,]+) de mi crédito ([A-Za-z0-9-]{1,20})(?:\. ¿Me mandan el enlace| con el enlace)/.exec(texto(mensaje).trim());
    return m ? { que: m[1] === 'Ya pagué' ? 'avisa' : 'pide', monto: entero(m[2].replace(/\D/g, '')), credito: m[3] } : null;
  }

  /* ========================================================================
   * EN LA APP
   * ====================================================================== */
  /**
   * @param {object} o  lo que pone la página:
   *   nombre        el nombre global con que lo llaman los botones ('EP')
   *   quien()       el celular de la sesión; '' si no hay sesión propia
   *   mirando()     true si es Joan con «Ver como»
   *   creditos()    lo de PG (hoy, cuota, cuotas, pacto, todo, desde, letra) y además
   *                 enlace (lo que trae el paquete) y huella (cambia cuando le anotan algo)
   *   cuenta()      la cuenta que se está viendo: otro objeto cada vez que se vuelve a pedir
   *   seOfrece()    true si Joan deja que lo pidan (negocio.pide_enlace)
   *   automatico(codigo)  true si a ese crédito ya le sale el botón que cobra solo
   *   escribir(t)   le escribe a Joan por el chat, con la sesión: promesa de '' si le
   *                 llegó, o de lo que hay que decirle a la persona
   *   escritura(p)  cuenta una escritura en camino (la app no recarga encima)
   *   cambio()      promesa: true si la nube ya tiene algo distinto de lo que se ve
   *   tranquila()   true si la página se puede volver a pintar sin quitarle nada a nadie
   *   guardar(t), leer()  lo que se queda en este teléfono, en texto
   *   pantalla(h, nueva), enPantalla(), enInicio(), inicio(recargar), chat()
   *   porId, COP, esc, ahora(), reloj, documento
   */
  function crear(o) {
    var N = o.nombre || 'EP', COP = o.COP, esc = o.esc;
    var E = limpio(), tic = null;

    function limpio() { return { de: '', cuenta: null, visto: 0, credito: '', ocupado: '', error: '', avisado: false, mirando: false, dice: '' }; }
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
       Qué enlace pidió y qué pago avisó, por crédito. `huella` es cómo estaba el
       crédito ese día: si Joan le anotó algo después, lo de antes ya no cuenta. `con`
       es el enlace con que dijo que pagó: si Joan le pone otro, es para que pague. */
    function notas() {
      if (o.mirando()) return {};
      var x = null; try { x = JSON.parse(o.leer() || '{}'); } catch (e) { x = null; }
      return x && typeof x === 'object' && !Array.isArray(x) ? x : {};
    }
    function anotar(c, que, monto) {
      var x = notas(), n = x[c.codigo] && typeof x[c.codigo] === 'object' ? x[c.codigo] : {};
      n[que] = { monto: monto, en: o.ahora(), huella: c.huella, con: texto(c.enlace && c.enlace.url) };
      if (que === 'avisa') delete n.pide;
      x[c.codigo] = n;
      try { o.guardar(JSON.stringify(x)); } catch (e) { /* modo privado: queda en el chat */ }
    }
    function nota(c, que, dura) {
      var x = notas()[c.codigo], n = x && x[que];
      return n && n.huella === c.huella && o.ahora() - Number(n.en) < dura && o.ahora() >= Number(n.en) - DIA ? n : null;
    }
    function yaAviso(c) { var n = nota(c, 'avisa', FRENO_MS); return n && (!c.enlace || texto(c.enlace.url) === n.con) ? n : null; }
    function yaPidio(c) { var n = nota(c, 'pide', PIDIO_MS); return n && entero(n.monto) === entero(c.hoy) ? n : null; }
    function sirve(c) { return estado(c.enlace, c.hoy, o.ahora()) === 'sirve'; }

    /* ---------------- en Inicio, debajo de lo que debe ---------------- */
    function boton(accion, dice, clases, apagado) {
      return '<button type="button" class="btn ' + clases + '" onclick="' + N + '.' + accion + '"' + (apagado ? ' disabled' : '') + '>' + esc(dice) + '</button>';
    }
    function html(codigo) {
      var c = mio() && elCredito(codigo); if (!c || !entero(c.hoy) || o.automatico(c.codigo)) return '';
      var aviso = yaAviso(c), pidio = yaPidio(c), mal = E.credito === c.codigo && E.error ? '<div class="aviso ambar" role="alert">' + esc(E.error) + '</div>' : '';
      if (aviso) {
        return '<div class="aviso info pg-llego"><b>Nos avisaste que pagaste ' + esc(COP(aviso.monto)) + '.</b><br>Fue el ' + esc(cuando(aviso.en)) +
          ' Miramos que haya llegado y lo anotamos: cuando quede, cambia lo que ves aquí.</div>' +
          (sirve(c) ? boton("abrir('" + c.codigo + "')", 'Ver el enlace otra vez', 'sec sm arriba') : '');
      }
      if (sirve(c)) {
        return boton("abrir('" + c.codigo + "')", 'Pagar ahora ' + COP(entero(c.enlace.monto)), 'arriba') +
          '<div class="muted pg-pie">' + esc(entero(c.enlace.monto) === entero(c.hoy) ? 'Con Bre-B desde tu banco o Nequi, o con otro medio' : deQue(c, c.enlace)) + '</div>';
      }
      if (!o.seOfrece() || c.desde) return '';
      if (pidio) {
        return '<div class="aviso info pg-llego"><b>Ya pediste el enlace para pagar ' + esc(COP(pidio.monto)) + '.</b><br>Fue el ' + esc(cuando(pidio.en)) +
          ' Cuando esté listo te sale aquí «Pagar ahora».</div>' +
          boton("mirar('" + c.codigo + "')", E.mirando ? 'Mirando…' : 'Mirar si ya está', 'sec sm arriba', E.mirando) +
          (E.credito === c.codigo && E.dice ? '<div class="muted pg-pie" role="status">' + esc(E.dice) + '</div>' : '');
      }
      return mal + boton("pedir('" + c.codigo + "')", E.ocupado === c.codigo ? 'Pidiéndolo…' : 'Pedir el enlace para pagar', 'arriba', E.ocupado === c.codigo) +
        '<div class="muted pg-pie">Te sale aquí mismo, por los ' + esc(COP(entero(c.hoy))) + ' de hoy</div>';
    }
    function pintarCajas() {
      lista(o.creditos()).forEach(function (c) {
        var caja = c && o.porId('epCaja-' + c.codigo);
        if (caja) caja.innerHTML = html(c.codigo);
      });
      vigilar();
    }

    /* ---------------- la pantalla ---------------- */
    function deQue(c, e) {
      var monto = entero(e.monto), hoy = entero(c.hoy);
      if (e.que === 'prorroga') return 'Es tu prórroga: lo demás pasa a la otra quincena, con su costo.';
      if (monto === hoy) {
        return entero(c.cuotas) && !c.pacto ? 'Es tu cuota ' + c.cuota + ' de ' + c.cuotas + '.' : c.pacto ? 'Es lo que acordamos.' : 'Es todo lo que debes hoy' + (c.letra ? ' del crédito ' + c.letra : '') + '.';
      }
      if (monto === entero(c.todo)) return 'Con esto terminas de pagar el crédito.';
      return 'Es ' + (monto < hoy ? 'una parte: h' : 'lo que hablamos. H') + 'oy debes ' + COP(hoy) + '.';
    }
    function pintar(nueva) {
      var c = mio() && elCredito(E.credito); if (!c) return volver();
      var h = '<div class="pg-cab"><button type="button" class="pg-atras" onclick="' + N + '.volver()" aria-label="Volver a Inicio">‹</button><h2>' +
        (E.avisado ? 'Gracias por avisar' : c.letra ? 'Pagar el crédito ' + esc(c.letra) : 'Pagar') + '</h2></div>';
      if (E.avisado) {
        h += '<div class="card"><p class="sub">Miramos que tu pago haya llegado y lo anotamos. Cuando quede, cambia lo que ves en Inicio.</p>' +
          boton('volver()', 'Volver a Inicio', 'arriba') + '</div>' +
          '<div class="aviso">¿Tienes el comprobante? Mándanos la foto por el chat y lo encontramos más rápido.</div>' + boton('escribenos()', 'Mandar el comprobante', 'sec sm arriba');
        return o.pantalla('<div class="pg">' + h + '</div>', nueva);
      }
      if (!sirve(c)) return volver();                  // se venció, o cambió lo que debe: Inicio lo dice
      var e = c.enlace, v = esc(COP(entero(e.monto)));
      h += (revisar(e.url).prueba ? '<div class="aviso ambar">Enlace de prueba: aquí no se mueve plata de verdad.</div>' : '') +
        '<div class="card pg-centro"><div class="etq">Vas a pagar</div><div class="cifra">' + v + '</div><div class="muted">' + esc(deQue(c, e)) + '</div>' +
          '<a class="btn arriba" href="' + esc(revisar(e.url).url) + '" target="_blank" rel="noopener noreferrer">Abrir la página de pago</a>' +
          '<div class="pg-reloj">Vale hasta el ' + esc(cuando(e.vence)) + '</div></div>' +
        '<ol class="pg-pasos"><li>En esa página escoge <b>Bre-B</b>: te sale una llave que dura 15 minutos.</li>' +
          '<li>Cópiala y transfiere <b>' + v + '</b> desde la app de tu banco o de Nequi.</li><li>Vuelve aquí y toca «Ya pagué».</li></ol>' +
        (E.error ? '<div class="aviso ambar" role="alert">' + esc(E.error) + '</div>' : '') +
        boton('yaPague()', E.ocupado ? 'Avisando…' : 'Ya pagué', 'sec arriba', !!E.ocupado) +
        '<p class="muted pg-legal">Si tu banco te muestra el nombre de TumiPay, está bien: recibe el pago por nosotros. Nunca te pedimos la clave de tu banco.</p>';
      o.pantalla('<div class="pg">' + h + '</div>', nueva);
    }

    /* ---------------- lo que toca la persona ---------------- */
    function abrir(codigo) {
      var c = mio() && elCredito(codigo); if (!c || !sirve(c) || o.automatico(c.codigo)) { pintarCajas(); return false; }
      E.credito = c.codigo; E.error = ''; E.avisado = false; E.ocupado = ''; parar();
      pintar(true);
      return true;
    }
    function volver() { E.credito = ''; E.error = ''; E.avisado = false; E.dice = ''; o.inicio(false); return true; }
    function escribenos() { E.credito = ''; E.avisado = false; o.chat(); return true; }

    var MIRANDO = 'Estás viendo la app como tu cliente. Este botón solo le sirve a él: desde aquí no se le escribe a nadie en su nombre.';
    /* Le escribe a Joan. El teléfono solo se acuerda si el mensaje llegó: si no,
       la persona creería que avisó. */
    function escribir(c, que, monto) {
      var e = E; e.credito = c.codigo; e.error = ''; e.dice = '';
      if (o.mirando()) { e.error = MIRANDO; return Promise.resolve(false); }
      e.ocupado = c.codigo;
      var p = Promise.resolve().then(function () { return o.escribir(que === 'avisa' ? avisa(COP(monto), c.codigo) : pide(COP(monto), c.codigo)); });
      o.escritura(p);
      return p.then(function (r) { return texto(r); }, function () { return 'No pudimos mandarlo. Revisa tu internet y vuelve a intentar.'; }).then(function (mal) {
        if (e !== E) return false;                     // salió de su cuenta mientras tanto
        e.ocupado = '';
        if (!mal) { anotar(c, que, monto); return true; }
        e.error = mal;
        return false;
      });
    }
    function pedir(codigo) {
      var c = mio() && elCredito(codigo); if (!c || E.ocupado || !entero(c.hoy)) return Promise.resolve(false);
      var p = escribir(c, 'pide', entero(c.hoy)); if (o.enInicio()) pintarCajas();
      return p.then(function (si) { if (o.enInicio()) pintarCajas(); return si; });
    }
    function yaPague() {
      var c = mio() && elCredito(E.credito); if (!c || !c.enlace || E.ocupado || E.avisado) return Promise.resolve(false);
      var p = escribir(c, 'avisa', entero(c.enlace.monto)); if (o.enPantalla()) pintar(false);
      return p.then(function (si) { E.avisado = si; if (o.enPantalla()) pintar(si); return si; });
    }

    /* ---------------- enterarse sin que la persona haga nada ---------------- */
    function oculta() { return !!(o.documento && o.documento.hidden); }
    function elQueEspera() {
      if (!mio() || o.mirando() || !o.enInicio() || !o.seOfrece()) return null;
      return lista(o.creditos()).filter(function (c) { return c && entero(c.hoy) && !c.desde && !sirve(c) && !yaAviso(c) && !o.automatico(c.codigo) && yaPidio(c); })[0] || null;
    }
    /** Le pregunta a la nube si hay algo nuevo. `solo`: lo hizo el reloj, no la persona. */
    function mirar(codigo, solo) {
      if (!mio() || o.mirando() || E.mirando) return Promise.resolve(false);
      var e = E, cuenta = o.cuenta(), donde = o.enPantalla();
      e.mirando = true; if (!solo) { e.credito = texto(codigo); e.dice = ''; pintarCajas(); }
      return Promise.resolve().then(function () { return o.cambio(); }).then(function (si) { return si ? 'si' : 'no'; }, function () { return 'red'; }).then(function (r) {
        e.mirando = false;
        /* Se fue a otra parte, salió, o la cuenta ya se volvió a pedir por otro lado. */
        if (e !== E || cuenta !== o.cuenta() || donde !== o.enPantalla() || (!donde && !o.enInicio())) return false;
        if (r !== 'red') e.visto = o.ahora();
        if (r === 'si' && !e.ocupado && !e.avisado && (!solo || donde || o.tranquila())) { parar(); o.inicio(true); return true; }
        if (!solo) { e.dice = r === 'red' ? 'No pudimos mirar. Revisa tu internet.' : 'Todavía no está.'; pintarCajas(); }
        return false;
      });
    }
    function latir() {
      var c = elQueEspera(); if (!c || o.ahora() - Number(yaPidio(c).en) > ESPERA_MS) return parar();
      if (!oculta()) mirar(c.codigo, true);
    }
    /* Al llegar a Inicio, o al volver a la app. */
    function vigilar() {
      var c = elQueEspera();
      if (!c) parar();
      else if (tic == null && o.ahora() - Number(yaPidio(c).en) <= ESPERA_MS) tic = o.reloj.setInterval(latir, CADA_MS);
      if (mio() && !oculta() && (o.enInicio() || o.enPantalla()) && o.ahora() - E.visto > RATO_MS &&
          lista(o.creditos()).some(function (x) { return x && entero(x.hoy) && !o.automatico(x.codigo); })) mirar('', true);
    }
    function parar() { if (tic != null) { o.reloj.clearInterval(tic); tic = null; } }
    if (o.documento && o.documento.addEventListener) {
      o.documento.addEventListener('visibilitychange', function () {
        if (oculta() || !mio()) return;
        if (o.enInicio()) pintarCajas();               // pudo vencerse mientras no miraba; y pregunta
        else if (o.enPantalla()) { var c = elCredito(E.credito); if (!E.avisado && !E.ocupado && !(c && sirve(c))) volver(); else vigilar(); }
      });
    }

    return { html: html, pintarCajas: pintarCajas, vigilar: vigilar, abrir: abrir, volver: volver, escribenos: escribenos,
             pedir: pedir, yaPague: yaPague, mirar: mirar, latir: latir,
             soltar: function () { E = limpio(); parar(); }, estado: function () { return E; } };
  }

  return { crear: crear, revisar: revisar, estado: estado, leer: leer, pide: pide, avisa: avisa, cuando: cuando, CASAS: CASAS, MAXIMO: MAXIMO };
});
