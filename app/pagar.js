/* ============================================================================
 * PAGAR DESDE LA APP — 16 de diciembre de 2026
 *
 * LO QUE PIDIÓ JOAN: «quiero que desde la app del cliente aparezca un botón de
 * pago y que puedan pagar directamente desde ahí».
 *
 * QUÉ HACE: debajo de lo que el cliente debe hoy sale «Pagar crédito». Escoge
 * cuánto (toda la cuota, todo el crédito o un abono) y desde dónde (Bre-B, PSE,
 * Efecty o tarjeta), y paga por TumiPay, el proveedor de pagos. Los bocetos son
 * los del 3 y el 4 de diciembre.
 *
 * LO QUE NO SE PUEDE ROMPER:
 *   · «Recibimos tu pago» lo dice TumiPay, no la app: ni porque la persona diga
 *     que ya pagó, ni porque haya vuelto de la página de su banco. Lo pregunta
 *     el servidor (supabase/functions/tumipay), y aquí solo se pinta.
 *   · Que el pago haya llegado no es que ya esté anotado: la cuenta la lleva el
 *     CRM de Joan. Las dos cosas se dicen por separado, y mientras tanto no se
 *     le vuelve a cobrar lo mismo.
 *   · Los pesos no se calculan aquí: los trae la página ya hechos (la misma
 *     cuenta de Inicio y del CRM) y la base revisa que no sean un disparate.
 *   · Sin la base (404), sin señal, apagado desde el CRM, o mirando Joan con
 *     «Ver como»: no hay botón, y la app es la de siempre.
 *
 * ESTE ARCHIVO NO DECIDE, y lo pone la página: cómo se llama a la base (rpc) y
 * al servidor (credenciales), cómo se cuenta una escritura en camino, de quién
 * es la sesión (quien: el celular), qué créditos hay y cuánto se debe en cada
 * uno (creditos), y dónde se pinta. Así se prueba en Node sin navegador.
 * ==========================================================================*/
/* 30-dic-2026 — LA FIRMA DE LLEGADA, la misma de app/puente.js (ver su nota del 23-oct).
   Este archivo cambió y las páginas lo piden con la versión en la dirección (…?v=200).
   Va PRIMERO a propósito, y en Node no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  var x = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = x;
  else raiz.PagarTG = x;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEGUNDO = 1000, MINUTO = 60 * SEGUNDO;
  /* Cada cuánto se pregunta si ya llegó: seguido los primeros minutos, que es
     cuando la persona está mirando, y después con calma. */
  var CADA_MS = 5 * SEGUNDO, CON_CALMA_MS = 20 * SEGUNDO, MIRANDO_MS = 4 * MINUTO;
  /* Vencida la llave se sigue preguntando un rato: quien transfirió en el último
     segundo ya pagó, aunque la respuesta llegue después. */
  var TRAS_VENCER_MS = 10 * MINUTO;
  var LIMITE_MS = 45 * SEGUNDO;
  /* El mismo freno de la base (pago_iniciar): tres días sin volver a cobrar lo
     que ya se pagó y no se ha anotado. */
  var FRENO_MS = 3 * 24 * 60 * MINUTO;
  /* Lo único que entra en un onclick: sin comillas ni nada que cierre la llamada. */
  var REFERENCIA = /^TGC-\d{6}-[0-9A-F]{12}$/, CODIGO = /^[A-Za-z0-9-]{1,20}$/;

  var MEDIOS = {
    BREB: { nombre: 'Bre-B', pie: 'Bre-B desde tu banco o Nequi', dice: 'Transfieres con una llave desde la app de tu banco o de Nequi, y llega al instante' },
    PSE: { nombre: 'PSE', pie: 'PSE', dice: 'Débito desde tu cuenta, en la página de tu banco' },
    EFECTY: { nombre: 'Efecty', pie: 'Efecty', dice: 'En efectivo, con un código, en un punto Efecty' },
    CARD: { nombre: 'Tarjeta', pie: 'tarjeta', dice: 'Débito o crédito, en la página de pagos de TumiPay' }
  };

  var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function texto(v) { return v == null ? '' : String(v); }
  function entero(v) { var n = Math.round(Number(v)); return isFinite(n) && n > 0 ? n : 0; }
  function lista(v) { return Array.isArray(v) ? v : []; }
  function sonDe(ms) { var t = Date.parse(texto(ms)); return isFinite(t) ? t : 0; }
  /* La hora de Colombia, sin pedirle la zona al teléfono (no tiene horario de
     verano: siempre son cinco horas). */
  function enBogota(iso) { var t = sonDe(iso); return t ? new Date(t - 5 * 60 * MINUTO) : null; }
  function dosCifras(n) { return (n < 10 ? '0' : '') + n; }
  function horaDe(d) { var h = d.getUTCHours(); return (h % 12 || 12) + ':' + dosCifras(d.getUTCMinutes()) + (h < 12 ? ' a. m.' : ' p. m.'); }
  function cuando(iso) {
    var d = enBogota(iso);
    return d ? DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MESES[d.getUTCMonth()] + ', ' + horaDe(d) : '';
  }
  function diaDe(iso) { var d = enBogota(iso); return d ? d.toISOString().slice(0, 10) : ''; }
  function unir(nombres) {
    return nombres.length < 2 ? nombres.join('') : nombres.slice(0, -1).join(', ') + ' o ' + nombres[nombres.length - 1];
  }

  /**
   * @param {object} o  lo que pone la página:
   *   nombre        el nombre global con que lo llaman los botones ('PG')
   *   rpc(fn, c)    una función de la base con la sesión del cliente
   *   credenciales()  promesa de { url, anon, token }, con la sesión vigente
   *   red(url, cfg)   fetch
   *   escritura(p)  cuenta una escritura en camino (la app no recarga encima)
   *   quien()       el celular de la sesión; '' si no hay sesión propia
   *   creditos()    [{ codigo, nombre, letra, corte, cuota, cuotas, pacto, ultima, abonado,
   *                    hoy, todo, tope, desde, solo, garantia, a_cuotas }], la cuenta de HOY.
   *                    `letra`: cuál es, si hay varios abiertos;
   *                    `tope`: lo más que se puede abonar; `desde`: el día en que
   *                    empieza una cuota que todavía no se puede cerrar
   *   pantalla(h, nueva)  pinta la pantalla de pagar (nueva: desde arriba); enPantalla(), enInicio()
   *   inicio(recargar), chat()
   *   porId, COP, esc, fecha, ahora(), reloj, documento, portapapeles()
   */
  function crear(o) {
    var N = o.nombre || 'PG', COP = o.COP, esc = o.esc;
    var E = limpio(), tic = null;

    function limpio() {
      return { de: '', cuenta: null, credito: '', que: '', otro: '', medio: '', eligio: false, correo: '', mov: null, vistos: null,
               error: '', nota: '', enviando: false, mirando: false, copiado: '', desfase: 0, miradoEn: 0, desdeEn: 0, vista: '' };
    }
    /* Lo de una cuenta no se le queda a la siguiente en el mismo teléfono. */
    function mio() {
      var q = texto(o.quien());
      if (E.de !== q) { E = limpio(); E.de = q; parar(); }
      return !!q;
    }

    /* ---------------- lo que sabe ---------------- */
    function poner(m) {
      if (!m || !E.cuenta) return;
      var t = sonDe(m.ahora);
      if (t) E.desfase = t - o.ahora();      // el reloj del teléfono puede andar mal
      var ms = lista(E.cuenta.movimientos), i;
      for (i = 0; i < ms.length; i++) if (ms[i].referencia === m.referencia) { ms[i] = m; return; }
      E.cuenta.movimientos = [m].concat(ms);
    }
    function enElServidor() { return o.ahora() + E.desfase; }
    function falta(m) { return sonDe(m.vence_en) - enElServidor(); }
    function vivo(m) { return m.estado === 'pendiente' && !!m.instrucciones && falta(m) > 0; }
    function seSigue(m) { return (m.estado === 'pendiente' || m.estado === 'vencido') && falta(m) > -TRAS_VENCER_MS; }
    function movimientos(codigo) {
      return lista(E.cuenta && E.cuenta.movimientos).filter(function (m) { return m && (!codigo || m.credito === codigo); });
    }
    function sinAnotar(codigo) {
      return movimientos(codigo).filter(function (m) { return m.estado === 'aprobado' && !m.en_tu_cuenta; });
    }
    function yaPago(codigo) {
      return sinAnotar(codigo).some(function (m) { return sonDe(m.pagado_en) > enElServidor() - FRENO_MS; });
    }
    function elCredito(codigo) {
      return lista(o.creditos()).filter(function (c) { return c && texto(c.codigo) === texto(codigo) && CODIGO.test(texto(c.codigo)); })[0] || null;
    }
    function minimo() { return entero(E.cuenta && E.cuenta.minimo) || 20000; }
    function maximo() { return entero(E.cuenta && E.cuenta.maximo) || 2000000; }
    /* Los medios que Joan tiene prendidos, en su orden, para ese valor: el primero
       es el que se recomienda. El orden lo manda la base; aquí no hay tarifas. */
    function mediosPara(monto) {
      var tramos = lista(E.cuenta && E.cuenta.medios), i, hasta;
      for (i = 0; i < tramos.length; i++) {
        hasta = tramos[i] && tramos[i].hasta;
        if (hasta == null || monto <= Number(hasta)) return lista(tramos[i].orden).filter(function (m) { return !!MEDIOS[m]; });
      }
      return [];
    }

    /* ---------------- cuánto ---------------- */
    function techo(c) { return entero(c.tope) || entero(c.hoy); }
    function opcionesDe(c) {
      var r = [], hoy = entero(c.hoy), todo = entero(c.todo), deCuotas = entero(c.cuotas) > 0 && !c.pacto;
      if (hoy && !c.desde) {
        r.push(deCuotas
          ? { que: 'cuota', monto: hoy, tit: entero(c.abonado) ? 'Lo que falta de la cuota' : 'Toda la cuota',
              dice: 'Cuota ' + c.cuota + ' de ' + c.cuotas + (c.ultima ? ', la última' : '') }
          : { que: c.pacto ? 'cuota' : 'todo', monto: hoy, tit: c.pacto ? 'El pago que acordamos' : c.solo ? 'Todo lo que debes hoy' : 'Todo este crédito', dice: texto(c.nombre) });
      }
      if (todo && todo !== hoy) r.push({ que: 'todo', monto: todo, tit: 'Todo el crédito', dice: 'Con esto terminas de pagarlo' });
      if (techo(c) > minimo()) r.push({ que: 'abono', monto: 0, tit: 'Otro valor (un abono)', dice: 'Desde ' + COP(minimo()) });
      return r;
    }
    function escogida(c) {
      var ops = opcionesDe(c);
      return ops.filter(function (x) { return x.que === E.que; })[0] || ops[0] || null;
    }
    /* Lo que va a pagar, tal como se le manda a la base. Quien escribe como abono
       el valor justo de la cuota, está pagando la cuota. */
    function loQuePaga(c) {
      var x = escogida(c); if (!x) return null;
      if (x.que !== 'abono') return x;
      var n = entero(E.otro), justa = opcionesDe(c).filter(function (y) { return y.monto === n && y.que !== 'abono'; })[0];
      return justa || { que: 'abono', monto: n, tit: x.tit, dice: x.dice };
    }
    function reparo(c, x) {
      if (!x) return 'Ese crédito no tiene nada por pagar hoy.';
      if (x.que === 'abono') {
        if (!x.monto) return 'Escribe cuánto vas a abonar.';
        if (x.monto < minimo()) return 'El abono es desde ' + COP(minimo()) + '.';
        if (x.monto > techo(c)) {
          return c.desde ? 'Por ahora puedes adelantar hasta ' + COP(techo(c)) + ' de esa cuota.'
            : entero(c.cuotas) > 0 && !c.pacto && !c.ultima
              ? 'Con ' + COP(techo(c)) + ' pagas toda la cuota. ' + (entero(c.todo) ? 'Si quieres pagar más, escoge «Todo el crédito».' : 'Si quieres adelantar más, escríbenos por el chat.')
              : 'Con ' + COP(techo(c)) + ' pagas todo lo que debes: no hace falta más.';
        }
      }
      if (x.monto > maximo()) return 'Por aquí se pagan hasta ' + COP(maximo()) + ' de una vez. Paga una parte como abono, o escríbenos por el chat.';
      return '';
    }

    /* ======================================================================
     * EN INICIO, DEBAJO DE LO QUE DEBE
     * ==================================================================== */
    function resumen(m) { return COP(m.monto) + ' con ' + (MEDIOS[m.medio] || { nombre: 'TumiPay' }).nombre; }
    function html(codigo) {
      if (!mio() || !E.cuenta || !CODIGO.test(texto(codigo))) return '';
      var h = '', c = elCredito(codigo), abierto = movimientos(codigo).filter(vivo)[0], freno = yaPago(codigo);
      sinAnotar(codigo).slice().reverse().forEach(function (m) {
        h += '<div class="aviso info pg-llego"><b>Recibimos tu pago de ' + esc(resumen(m)) + '.</b><br>Fue el ' + esc(cuando(m.pagado_en)) +
          ', y esa hora es la que cuenta. Lo estamos anotando: cuando quede en tu cuenta cambia lo que ves aquí' +
          (freno ? ', y si te falta algo lo puedes pagar' : '') + '.</div>';
      });
      if (abierto && REFERENCIA.test(texto(abierto.referencia))) {
        h += '<div class="aviso pg-abierto"><b>Tienes un pago sin terminar: ' + esc(resumen(abierto)) + '.</b><br>' + esc(hastaCuando(abierto)) + '</div>' +
          boton("ver('" + abierto.referencia + "')", abierto.medio === 'BREB' ? 'Ver la llave' : abierto.medio === 'EFECTY' ? 'Ver el código' : 'Seguir con ese pago', 'arriba');
      }
      if (E.cuenta.encendido === true && c && !freno && opcionesDe(c).length && nombresDeMedios().length) {
        h += boton("abrir('" + c.codigo + "')", abierto ? 'Pagar de otra forma' : texto(c.boton) || 'Pagar crédito', abierto ? 'sec sm' : 'arriba') +
          (abierto ? '' : '<div class="muted pg-pie">Con ' + esc(unir(nombresDeMedios())) + '</div>');
      }
      return h;
    }
    function nombresDeMedios() {
      var vistos = [];
      lista(E.cuenta && E.cuenta.medios).forEach(function (t) {
        lista(t && t.orden).forEach(function (m) { if (MEDIOS[m] && vistos.indexOf(MEDIOS[m].pie) < 0) vistos.push(MEDIOS[m].pie); });
      });
      return vistos;
    }
    function boton(accion, dice, clases) {
      return '<button type="button" class="btn ' + clases + '" onclick="' + N + '.' + accion + '">' + esc(dice) + '</button>';
    }
    function hastaCuando(m) {
      return m.medio === 'BREB' ? 'La llave vale hasta las ' + horaDe(enBogota(m.vence_en)) : 'Vale hasta el ' + cuando(m.vence_en);   // «p. m.» ya trae su punto
    }
    function pintarCajas() {
      lista(o.creditos()).forEach(function (c) {
        var caja = o.porId('pgCaja-' + c.codigo);
        if (caja) caja.innerHTML = html(c.codigo);
      });
    }

    /* ======================================================================
     * LA PANTALLA DE PAGAR
     * ==================================================================== */
    function cabecera(tit) {
      return '<div class="pg-cab"><button type="button" class="pg-atras" onclick="' + N + '.volver()" aria-label="Volver a Inicio">‹</button><h2>' + esc(tit) + '</h2></div>' +
        (E.cuenta && E.cuenta.pruebas ? '<div class="aviso ambar">Modo de prueba: aquí no se mueve plata de verdad.</div>' : '');
    }
    function opcion(grupo, valor, puesta, accion, tit, dice, derecha, sello) {
      return '<label class="pg-op"><input type="radio" name="' + grupo + '" value="' + esc(valor) + '"' + (puesta ? ' checked' : '') +
        ' onchange="' + N + '.' + accion + '(this.value)"><span class="pg-tx"><b>' + esc(tit) + (sello ? ' <i class="pg-sello">' + esc(sello) + '</i>' : '') +
        '</b><small>' + esc(dice) + '</small></span>' + (derecha ? '<span class="pg-v">' + esc(derecha) + '</span>' : '') + '</label>';
    }
    function mediosHtml(c) {
      var x = loQuePaga(c), orden = mediosPara(x ? x.monto : 0);
      if (!E.eligio || orden.indexOf(E.medio) < 0) { E.medio = orden[0] || ''; E.eligio = false; }   // el recomendado, mientras no escoja otro
      return orden.map(function (m, i) {
        return opcion('pgMedio', m, m === E.medio, 'medio', MEDIOS[m].nombre, MEDIOS[m].dice, '', i === 0 && orden.length > 1 ? 'Recomendado' : '');
      }).join('');
    }
    function loQueVa(c) {
      var x = loQuePaga(c);
      return x && x.monto && MEDIOS[E.medio] && !reparo(c, x) ? 'Vas a pagar ' + COP(x.monto) + ' con ' + MEDIOS[E.medio].nombre + '.' : '';
    }
    function escoger(c) {
      var x = escogida(c);
      return cabecera(c.letra ? 'Pagar el crédito ' + c.letra : 'Pagar') +
        (E.nota ? '<div class="aviso info" role="status">' + esc(E.nota) + '</div>' : '') +
        '<div class="card"><div class="etq">¿Cuánto vas a pagar?</div><div role="radiogroup" aria-label="Cuánto vas a pagar">' +
          opcionesDe(c).map(function (y) { return opcion('pgQue', y.que, x && y.que === x.que, 'elegir', y.tit, y.dice, y.monto ? COP(y.monto) : ''); }).join('') + '</div>' +
          (x && x.que === 'abono'
            ? '<input id="pgOtro" class="pg-otro" type="text" inputmode="numeric" autocomplete="off" aria-label="Cuánto vas a abonar" placeholder="Desde ' + esc(COP(minimo())) + '" value="' +
                esc(E.otro ? COP(entero(E.otro)) : '') + '" oninput="' + N + '.escribir(\'otro\',this)">' +
              '<div class="muted pg-chico">' + (c.a_cuotas ? 'Lo que abonas baja lo que te falta de esta cuota.' : 'Lo recibimos de una vez; cómo queda tu cuenta te lo confirmamos nosotros.') + '</div>' : '') +
          (c.desde ? '<div class="aviso">La cuota ' + esc(c.cuota) + ' de ' + esc(c.cuotas) + ' se paga desde el ' + esc(o.fecha(c.desde)) +
            '. Si quieres adelantar, haz un abono: baja lo que esa cuota te va a costar.</div>' : '') +
          (c.garantia ? '<div class="muted pg-chico">La cuota de tu préstamo con garantía se paga aparte: escríbenos por el chat.</div>' : '') +
        '</div>' +
        '<div class="card"><div class="etq">¿Desde dónde?</div><div id="pgMedios" role="radiogroup" aria-label="Desde dónde vas a pagar">' + mediosHtml(c) + '</div></div>' +
        (E.cuenta.pide_correo ? '<div class="card"><label for="pgCorreo">Tu correo</label><input id="pgCorreo" type="email" inputmode="email" autocomplete="email" placeholder="nombre@correo.com" value="' +
            esc(E.correo) + '" oninput="' + N + '.escribir(\'correo\',this)"><div class="muted pg-chico">Lo pide la plataforma de pagos. No te mandamos publicidad.</div></div>' : '') +
        '<div id="pgVa" class="pg-va">' + esc(loQueVa(c)) + '</div>' +
        '<div id="pgError" class="aviso ambar' + (E.error ? '' : ' oculto') + '" role="alert">' + esc(E.error) + '</div>' +
        '<button type="button" id="pgSeguir" class="btn arriba" onclick="' + N + '.continuar()"' + (E.enviando ? ' disabled' : '') + '>' + (E.enviando ? 'Abriendo el pago…' : 'Continuar') + '</button>' +
        '<p class="muted pg-legal">Los pagos los procesa TumiPay, nuestro proveedor de pagos. Nunca te pedimos la clave de tu banco.</p>';
    }
    /* En los textos del pago va su propio valor, no el de la cuenta de hoy: la
       llave se pidió por ese. */
    function comoPagar(m) {
      var i = m.instrucciones || {}, v = esc(COP(m.monto)), medio = MEDIOS[m.medio] || { nombre: 'TumiPay' };
      var enlace = /^https:\/\//i.test(texto(i.enlace)) ? texto(i.enlace) : '';
      var aLaPagina = function (dice, clases) { return '<a class="btn ' + clases + '" href="' + esc(enlace) + '" target="_blank" rel="noopener noreferrer">' + esc(dice) + '</a>'; };
      var h = cabecera('Pagar con ' + medio.nombre), pasos, espera;
      if (i.llave) {
        h += '<div class="card pg-centro"><div class="etq">Transfiere exactamente</div><div class="cifra">' + v + '</div><div class="muted">a esta llave</div>' +
          '<div class="pg-llave">' + esc(i.llave) + '</div>' + copiable('llave', 'Copiar la llave') + vence(m) + '</div>';
        pasos = ['Abre la app de tu banco o de Nequi.', 'Entra a <b>Bre-B</b> o <b>Llaves</b>.', 'Pega la llave y escribe <b>' + v + '</b>.'];
        espera = 'Esperando tu transferencia.';
      } else if (i.codigo) {
        h += '<div class="card pg-centro"><div class="etq">Lleva en efectivo</div><div class="cifra">' + v + '</div><div class="muted">y da este código' + (i.convenio ? ', convenio ' + esc(i.convenio) : '') + '</div>' +
          '<div class="pg-llave">' + esc(i.codigo) + '</div>' + copiable('codigo', 'Copiar el código') + vence(m) + '</div>';
        pasos = ['Ve a un punto Efecty.', 'Di que vas a hacer un pago' + (i.convenio ? ' al convenio <b>' + esc(i.convenio) + '</b>' : '') + ' y da el código.', 'Paga <b>' + v + '</b> en efectivo y guarda el recibo.'];
        espera = 'Esperando que Efecty nos confirme.';
      } else {
        h += '<div class="card pg-centro"><div class="etq">Vas a pagar</div><div class="cifra">' + v + '</div><div class="muted">en la página de pagos de TumiPay</div>' +
          (enlace ? aLaPagina('Abrir la página de pago', 'arriba') : '') + vence(m) + '</div>';
        pasos = ['Toca «Abrir la página de pago».', m.medio === 'PSE' ? 'Escoge tu banco y aprueba <b>' + v + '</b>.' : 'Escribe los datos de tu tarjeta y aprueba <b>' + v + '</b>.', 'Vuelve aquí: te avisamos cuando llegue.'];
        espera = m.medio === 'PSE' ? 'Esperando la respuesta de tu banco.' : 'Esperando la respuesta de la página de pago.';
      }
      return h + '<ol class="pg-pasos"><li>' + pasos.join('</li><li>') + '</li></ol>' +
        (i.llave ? '<p class="muted pg-legal">Si tu banco te muestra el nombre de TumiPay, está bien: recibe el pago por nosotros.</p>' : '') +
        '<div class="pg-espera" role="status"><i aria-hidden="true"></i><span>' + espera + ' Puedes cerrar la app: el pago no se pierde.</span></div>' +
        (enlace && i.llave ? aLaPagina('Verlo en la página de TumiPay', 'sec sm') : '');
    }
    function copiable(que, dice) {
      return '<button type="button" class="btn sec" id="pgCopiar" onclick="' + N + '.copiar(\'' + que + '\')">' + esc(E.copiado === que ? 'Copiado' : dice) + '</button>';
    }
    function vence(m) { return '<div class="pg-reloj" id="pgReloj">' + esc(reloj(m)) + '</div>'; }
    function reloj(m) {
      var s = Math.max(0, Math.floor(falta(m) / SEGUNDO));
      if (s >= 3600) return 'Vale hasta el ' + cuando(m.vence_en);
      return 'Vence en ' + Math.floor(s / 60) + ':' + dosCifras(s % 60);
    }
    function seVencio(m) {
      var llave = m.medio === 'BREB' ? 'La llave se venció' : m.medio === 'EFECTY' ? 'El código se venció' : 'Ese pago se venció';
      return cabecera('Pagar con ' + (MEDIOS[m.medio] || {}).nombre) +
        '<div class="card pg-centro"><h3 class="tit">' + llave + '</h3><p class="sub">Todavía no nos ha llegado el pago de ' + esc(COP(m.monto)) + '.</p>' +
          boton('otraVez()', m.medio === 'BREB' ? 'Pedir otra llave' : 'Intentar otra vez', 'arriba') + '</div>' +
        '<div class="aviso"><b>¿Alcanzaste a pagar?</b><br>No pagues otra vez. Si tu banco ya te descontó, espera unos minutos: el pago aparece aquí solo. Si no aparece, escríbenos con esta referencia: ' + esc(m.referencia) + '.</div>' +
        boton('escribenos()', 'Escribirnos por el chat', 'sec sm arriba');
    }
    function noPaso(m) {
      return cabecera('El pago no pasó') +
        '<div class="card"><h3 class="tit">Tu pago de ' + esc(resumen(m)) + ' no pasó</h3><p class="sub">El banco o la plataforma de pagos no lo aprobó, así que no abonó nada a tu crédito. Puedes intentar otra vez o escoger otro medio.</p>' +
          boton('otraVez()', 'Intentar otra vez', 'arriba') + '</div>' +
        '<div class="aviso">Si tu banco te descontó la plata, escríbenos con esta referencia: ' + esc(m.referencia) + '.</div>' +
        boton('escribenos()', 'Escribirnos por el chat', 'sec sm arriba');
    }
    function recibido(m) {
      /* «A tiempo» se mira contra la fecha del crédito que pagó; si ya quedó anotado, el
         crédito que trae la cuenta va en la cuota siguiente, y su fecha es otra. */
      var c = elCredito(m.credito), dia = diaDe(m.pagado_en), aTiempo = c && !m.en_tu_cuenta && c.corte && dia && dia <= texto(c.corte).slice(0, 10);
      var cual = c && c.letra ? ' del crédito ' + c.letra : '';
      var faltan = entero(m.pedido) - entero(m.monto);    // transfirió menos de lo que se le pidió
      var fila = function (k, v) { return '<div class="fila"><span class="k">' + k + '</span><span class="v">' + esc(v) + '</span></div>'; };
      var que = faltan > 0 ? 'Ibas a pagar ' + COP(m.pedido) + ' y llegaron ' + COP(m.monto) + ': faltan ' + COP(faltan) + '.'
        : m.que === 'abono' ? 'Es un abono a tu crédito' + (c && c.letra ? ' ' + c.letra : '') + '.'
        : 'Con esto pagaste ' + (m.que === 'todo' ? 'todo lo que debías ' + (cual || 'de este crédito').trim() : c && c.pacto ? 'lo que acordamos' + cual
            : (m.cuota ? 'tu cuota ' + m.cuota + (c && c.cuotas ? ' de ' + c.cuotas : '') : 'tu cuota') + cual) + (aTiempo ? ', a tiempo.' : '.');
      return (E.cuenta && E.cuenta.pruebas ? '<div class="aviso ambar">Modo de prueba: aquí no se mueve plata de verdad.</div>' : '') +
        '<div class="card pg-centro pg-listo" role="status"><div class="pg-chulo" aria-hidden="true"></div><h2>¡Recibimos tu pago!</h2><div class="cifra">' + esc(COP(m.monto)) + '</div>' +
          '<div class="pg-filas">' + fila('Cuándo', cuando(m.pagado_en)) + fila('Cómo', (MEDIOS[m.medio] || { nombre: 'TumiPay' }).nombre) + fila('Referencia', m.referencia) + '</div></div>' +
        (E.nota ? '<div class="aviso">' + esc(E.nota) + '</div>' : '') +
        '<div class="aviso info"><b>' + esc(que) + '</b><br>Cuenta la hora en que pagaste, no la hora en que lo anotamos. En Inicio cambia cuando quede anotado en tu cuenta.</div>' +
        boton('volver()', 'Volver a Inicio', 'azul arriba');
    }
    function pintar() {
      if (!mio() || !E.cuenta) return;
      var m = E.mov, c = m ? null : elCredito(E.credito);
      if (!m && !c) return volver();
      var vista = !m ? 'escoger ' + c.codigo : m.referencia + ' ' + (m.estado === 'pendiente' && vivo(m) ? 'vivo' : m.estado), nueva = vista !== E.vista || !o.enPantalla();
      E.vista = vista;
      /* Solo una pantalla nueva empieza desde arriba: repintar la misma no la mueve. */
      o.pantalla('<div class="pg">' + (!m ? escoger(c) : m.estado === 'aprobado' ? recibido(m) : m.estado === 'rechazado' ? noPaso(m)
        : vivo(m) ? comoPagar(m) : seVencio(m)) + '</div>', nueva);
      var e = E.error && o.porId('pgError');
      if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' });
    }

    /* ---------------- lo que toca la persona ---------------- */
    function abrir(codigo) {
      if (!mio() || !E.cuenta) return false;
      var c = elCredito(codigo), ops = c ? opcionesDe(c) : [];
      if (!ops.length) { volver(); return false; }       // ya no está abierto: Inicio lo dice
      E.credito = c.codigo; E.mov = null; E.error = ''; E.nota = ''; E.copiado = ''; E.otro = ''; E.eligio = false; E.enviando = false;
      E.que = ops[0].que; E.vistos = entero(c.hoy) + '/' + entero(c.todo);
      pintar(); vigilar();
      return true;
    }
    function ver(referencia) {
      var m = mio() && movimientos().filter(function (x) { return x.referencia === referencia; })[0]; if (!m) return false;
      E.credito = m.credito; E.mov = m; E.error = ''; E.nota = ''; E.copiado = ''; E.desdeEn = o.ahora();
      pintar(); vigilar(); mirar();
      return true;
    }
    function elegir(que) {
      E.que = que; E.error = ''; pintar();
      if (que === 'abono') { var i = o.porId('pgOtro'); if (i && i.focus) i.focus(); }
    }
    function medio(m) { if (MEDIOS[m]) { E.medio = m; E.eligio = true; } E.error = ''; retocar(); }
    /* Mientras escribe no se repinta la pantalla: se le iría el teclado. */
    function escribir(campo, el) {
      if (campo === 'correo') { E.correo = texto(el && el.value).trim(); return; }
      var n = entero(texto(el && el.value).replace(/\D/g, '').slice(0, 9));
      E.otro = n ? String(n) : '';
      if (el) el.value = n ? COP(n) : '';
      E.error = ''; retocar();
    }
    function retocar() {
      var c = elCredito(E.credito), a = o.porId('pgMedios'), b = o.porId('pgVa'), e = o.porId('pgError');
      if (!c) return;
      if (a) a.innerHTML = mediosHtml(c);
      if (b) b.textContent = loQueVa(c);
      if (e && e.classList) e.classList.add('oculto');
    }
    function fallar(dice) { E.enviando = false; E.error = dice; pintar(); return false; }

    var DICE = {
      sin_sesion: 'Tu sesión se venció. Sal y vuelve a entrar con tu celular y tu contraseña.',
      apagado: 'Los pagos por la app están en pausa en este momento. Escríbenos por el chat y te decimos cómo pagar.',
      freno: 'Abriste muchos pagos seguidos. Espera unos 15 minutos, o escríbenos por el chat.',
      medio: 'Ese medio no está disponible ahora. Escoge otro.',
      credito: 'Ese crédito ya no aparece abierto en tu cuenta. Vuelve a Inicio y míralo de nuevo.',
      documento: 'Nos falta tu número de cédula para poder cobrarte por aquí. Escríbenos por el chat.',
      correo: 'Revisa tu correo: lo pide la plataforma de pagos.',
      de_mas: 'Ese valor es mucho más de lo que debes. Revísalo.',
      tumipay: 'La plataforma de pagos no contestó, así que no se abrió ningún cobro. Intenta otra vez en un momento, o con otro medio.',
      red: 'No pudimos abrir el pago. Revisa tu internet e intenta otra vez.'
    };
    function motivo(r) {
      var k = texto(r && r.motivo);
      if (k === 'minimo') return 'El mínimo para pagar por aquí es ' + COP(minimo()) + '.';
      if (k === 'minimo_efecty') return 'En Efecty se paga desde ' + COP(10000) + '. Escoge otro medio.';
      if (k === 'maximo') return 'Por aquí se pagan hasta ' + COP(maximo()) + ' de una vez.';
      return DICE[k === 'sin_vincular' ? 'apagado' : k] || DICE.red;
    }
    function continuar() {
      var c = mio() && E.cuenta && elCredito(E.credito); if (!c || E.enviando) return Promise.resolve(false);
      var ahora = entero(c.hoy) + '/' + entero(c.todo), x = loQuePaga(c);
      /* La pantalla quedó abierta y cambió el día: la cuenta de hoy es otra. */
      if (E.vistos !== ahora) {
        E.vistos = ahora; E.nota = 'Cambió el día y con él lo que debes. Mira el valor antes de seguir.'; E.error = ''; pintar();
        return Promise.resolve(false);
      }
      var mal = reparo(c, x) || (!MEDIOS[E.medio] ? DICE.medio : '') ||
        (E.cuenta.pide_correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(E.correo) ? 'Escribe tu correo completo: lo pide la plataforma de pagos.' : '');
      if (mal) return Promise.resolve(fallar(mal));
      var e = E; e.enviando = true; e.error = ''; e.nota = ''; pintar();
      var p = pedir({ accion: 'pagar', credito: c.codigo, monto: x.monto, medio: e.medio, que: x.que,
                      cuota: entero(c.cuota) || null, correo: e.cuenta.pide_correo ? e.correo : null });
      o.escritura(p);
      return p.then(function (r) {
        if (e !== E) return false;                       // salió de su cuenta mientras tanto
        e.enviando = false;
        var m = r && r.movimiento;
        if (r && m && (r.ok || r.motivo === 'ya_pago')) {
          poner(m); e.mov = m; e.copiado = ''; e.desdeEn = e.miradoEn = o.ahora();   // recién abierto, nadie lo ha pagado
          if (r.ok) e.cuenta.pide_correo = false;        // ya quedó guardado
          if (!r.ok) e.nota = 'Ya habías pagado esto: no abrimos otro cobro.';
          if (o.enPantalla()) pintar(); else pintarCajas();
          vigilar();
          return true;
        }
        if (r && r.motivo === 'apagado') e.cuenta.encendido = false;
        if (r && r.motivo === 'correo') e.cuenta.pide_correo = true;
        e.error = motivo(r);
        if (o.enPantalla()) pintar();
        return false;
      });
    }
    /* La llave se venció: otra, por lo mismo y con la cuenta de hoy. */
    function otraVez() {
      var m = E.mov; if (!m || !abrir(m.credito)) return Promise.resolve(false);
      if (MEDIOS[m.medio]) { E.medio = m.medio; E.eligio = true; }
      E.que = m.que; if (m.que === 'abono') E.otro = String(entero(m.monto));
      pintar();
      return m.medio === 'BREB' ? continuar() : Promise.resolve(false);
    }
    function copiar(que) {
      var dato = E.mov && E.mov.instrucciones && texto(E.mov.instrucciones[que]); if (!dato) return Promise.resolve(false);
      var e = E, listo = function (ok) {
        var b = e === E && o.porId('pgCopiar');
        e.copiado = ok ? que : '';
        if (b) b.textContent = ok ? 'Copiado' : 'No se pudo copiar: mantenla oprimida';
        return ok;
      };
      var pp = null; try { pp = o.portapapeles(); } catch (x) { pp = null; }
      if (!pp || typeof pp.writeText !== 'function') return Promise.resolve(listo(false));
      return Promise.resolve().then(function () { return pp.writeText(dato); }).then(function () { return listo(true); }, function () { return listo(false); });
    }
    function volver() {
      var llego = !!(E.mov && E.mov.estado === 'aprobado');
      E.mov = null; o.inicio(llego);
      return true;
    }
    function escribenos() { E.mov = null; o.chat(); return true; }

    /* ======================================================================
     * HABLAR CON LA NUBE
     * ==================================================================== */
    function cargar() {
      if (!mio()) return Promise.resolve(false);
      var e = E;
      return o.rpc('pagos_de_mi_cuenta', {}).then(function (r) {
        if (e !== E) return false;
        e.cuenta = r && r.ok === true && Array.isArray(r.movimientos) ? r : null;
        if (e.cuenta) e.cuenta.movimientos.slice().forEach(poner);
        return !!e.cuenta;
      }, function () { return false; });                 // 404 o sin señal: la app de siempre
    }
    function conLimite(p) {
      return new Promise(function (bien) {
        var r = o.reloj, t = r && r.setTimeout ? r.setTimeout(function () { bien({ ok: false, motivo: 'red' }); }, LIMITE_MS) : null;
        p.then(function (x) { if (t != null && r.clearTimeout) r.clearTimeout(t); bien(x); });
      });
    }
    /** La pieza del servidor (supabase/functions/tumipay). Nunca rechaza. */
    function pedir(cuerpo) {
      return conLimite(Promise.resolve().then(o.credenciales).then(function (c) {
        if (!c || !c.token) return { ok: false, motivo: 'sin_sesion' };
        return o.red(texto(c.url).replace(/\/+$/, '') + '/functions/v1/tumipay', {
          method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.anon, Authorization: 'Bearer ' + c.token }, body: JSON.stringify(cuerpo)
        }).then(function (r) {
          return r.text().then(function (t) {
            var j = null; try { j = JSON.parse(t); } catch (x) { j = null; }
            return j && typeof j === 'object' && 'ok' in j ? j : { ok: false, motivo: r.status === 401 || r.status === 403 ? 'sin_sesion' : 'red' };
          });
        });
      }).then(null, function (x) { return { ok: false, motivo: x && x.causa === 'sesion' ? 'sin_sesion' : 'red' }; }));
    }

    /* ---------------- esperar a que llegue ---------------- */
    function elQueSeSigue() {
      if (!mio() || !E.cuenta) return null;
      if (o.enPantalla()) return E.mov && seSigue(E.mov) ? E.mov : null;
      return o.enInicio() ? movimientos().filter(seSigue)[0] || null : null;
    }
    /** Le pregunta al servidor por el pago que se está esperando. */
    function mirar() {
      var m = elQueSeSigue(); if (!m || E.mirando) return Promise.resolve(false);
      var e = E; e.mirando = true; e.miradoEn = o.ahora();
      return pedir({ accion: 'estado', referencia: m.referencia }).then(function (r) {
        e.mirando = false;
        var n = r && r.ok && r.movimiento;
        if (e !== E || !n || n.referencia !== m.referencia) return false;
        poner(n);
        var suyo = e.mov && e.mov.referencia === n.referencia;
        if (suyo) e.mov = n;
        if (n.estado === m.estado) return false;
        if (o.enPantalla()) { if (suyo) pintar(); } else if (o.enInicio()) pintarCajas();
        return true;
      });
    }
    function latir() {
      var m = elQueSeSigue(); if (!m) return parar();
      if (o.documento && o.documento.hidden) return;
      var en = o.enPantalla(), caja = en && o.porId('pgReloj');
      if (en && m.estado === 'pendiente') {
        /* Se venció mientras la miraba: se dice, y se sigue preguntando un rato. */
        if (caja) { if (falta(m) > 0) caja.textContent = reloj(m); else pintar(); }
      }
      var cada = en && o.ahora() - E.desdeEn < MIRANDO_MS ? CADA_MS : CON_CALMA_MS;
      if (o.ahora() - E.miradoEn >= cada) mirar();
    }
    function vigilar() {
      if (tic != null || !elQueSeSigue()) return;
      tic = o.reloj.setInterval(latir, SEGUNDO);
    }
    function parar() { if (tic != null) { o.reloj.clearInterval(tic); tic = null; } }
    if (o.documento && o.documento.addEventListener) {
      /* Volvió de la app del banco: se pregunta ya, sin esperar el turno. */
      o.documento.addEventListener('visibilitychange', function () { if (!o.documento.hidden) mirar(); });
    }
    /** Volvió de la página del banco (…/socio.html?pago=TGC-…). */
    function alVolver(referencia) {
      if (!REFERENCIA.test(texto(referencia)) || !mio() || !E.cuenta) return false;
      return ver(referencia);
    }

    return {
      cargar: cargar, html: html, pintarCajas: pintarCajas, vigilar: vigilar, mirar: mirar, alVolver: alVolver,
      abrir: abrir, ver: ver, elegir: elegir, medio: medio, escribir: escribir, continuar: continuar, otraVez: otraVez,
      copiar: copiar, volver: volver, escribenos: escribenos,
      soltar: function () { E = limpio(); parar(); },
      latir: latir, estado: function () { return E; }
    };
  }

  return { crear: crear, MEDIOS: MEDIOS, cuando: cuando, REFERENCIA: REFERENCIA };
});
