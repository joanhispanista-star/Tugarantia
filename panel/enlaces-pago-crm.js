/* ============================================================================
 * 🔗 ENLACES DE PAGO EN EL CRM — 24 de diciembre de 2026
 *
 * Joan: «el cliente aún no puede pagar desde la app, quiero que tengan un botón de
 * pago». Escogió «Enlaces de TumiPay» mientras el botón que cobra solo (app/pagar.js)
 * espera las credenciales de producción. El camino:
 *
 *   1. Joan le pone su enlace a cada cliente, por el valor que este cuadro le deja
 *      copiar, y el cliente paga con el botón de su app;
 *   2. al que toca «Pagar crédito» y todavía no lo tiene, su app le dice que espere y a
 *      Joan le llega por 💬 Chat. Cuando lo pega aquí, la pantalla del cliente cambia sola;
 *   3. Joan ve el pago en TumiPay y lo registra como siempre.
 *
 * 30-dic-2026 — el botón de la app se llamaba «Pedir el enlace para pagar» cuando no
 * había enlace. Ahora dice «Pagar crédito» siempre, y el cliente no lee la palabra
 * «enlace»: por eso aquí ya nadie «pide su enlace», quiere pagar y está esperando.
 *
 * LO QUE ESTE ARCHIVO NO HACE: no habla con TumiPay, no sabe si pagaron y no anota
 * ningún cobro. Eso lo dice la pantalla, para que nadie espere que un pago hecho con
 * un enlace aparezca registrado solo.
 *
 * QUÉ ESCRIBE: un campo del crédito, `enlacePago` {url, monto, que, debe, recibido,
 * puesto, vence}. No es plata: ni la cuenta, ni el cupo, ni la ganancia lo miran.
 *   debe      lo que debía cuando se puso. Si hoy debe otra cosa, el enlace deja de
 *             mostrarse (app/enlace-de-pago.js, que decide lo mismo en los dos lados);
 *   recibido  lo que ese crédito llevaba pagado: si después hay más, ya se registró un
 *             pago, y el enlace no viaja más (puente.enlaceDePago).
 * Viaja en el paquete de ese cliente (puente.migrarSocio) y al juntar dos aparatos
 * manda el último que se puso (nube.fusionarFila).
 *
 * EN EL CELULAR, SOLO MIRA, como todo ese CRM.
 *
 * Vigila: pruebas/enlaces-pago-crm.test.js
 * ==========================================================================*/
/* 30-dic-2026 — LA FIRMA DE LLEGADA, la misma de app/puente.js (ver su nota del 23-oct).
   Este archivo cambió y las páginas lo piden con la versión en la dirección (…?v=200).
   Va PRIMERO a propósito, y en Node no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('../app/enlace-de-pago.js'));
  else raiz.EnlacesPagoCRM = fabrica(raiz.EnlaceDePago);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (X) {
  'use strict';

  const HORA = 3600e3;
  /* Se da por vencido un cuarto de hora antes: entre crearlo allá y pegarlo aquí pasan
     unos minutos, y abrirle al cliente uno recién vencido es peor que pedir otro. */
  const MARGEN_MS = 15 * 60e3;
  const DURA = [[12, '12 horas (así sale de TumiPay)'], [24, '1 día'], [48, '2 días'], [72, '3 días'], [168, '7 días']];
  /* Lo que dijo hace más de tres días ya se habló por otro lado. */
  const PEDIDO_MS = 72 * HORA;

  let C = null;      // lo que presta crm.html (prestadoAEnlaces)
  let V = null;      // el cuadro abierto
  let DICHO = {};    // lo último que cada cliente dijo de su pago, mientras esta página esté abierta

  /* ------------------------------------------------------------- herramientas */
  const texto = v => v === null || v === undefined ? '' : String(v);
  const esc = v => texto(v).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const lista = v => Array.isArray(v) ? v : [];
  const objeto = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const sonDe = iso => { const t = Date.parse(texto(iso)); return isFinite(t) ? t : 0; };
  const digitos = v => texto(v).replace(/\D/g, '');
  /* Lo que contesta la subida viene escrito para la cinta del CRM: puede traer un <a>. */
  const enPlano = v => texto(v).replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|#39|amp);/g, (t, n) => ({ lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' }[n])).replace(/\s*[.:]?\s*$/, '');
  /* Lo único de la cartera que entra en un onclick. */
  const idBueno = v => /^[A-Za-z0-9_-]{1,60}$/.test(texto(v)) ? texto(v) : '';
  const gris = t => '<span class="muted">' + t + '</span>';
  const alerta = (clase, html) => '<div class="alerta ' + clase + '">' + html + '</div>';
  const boton = (clase, accion, t, extra) => '<button type="button" class="btn ' + clase + '" onclick="EnlacesPagoCRM.' + accion + '"' + (extra || '') + '>' + t + '</button>';
  const ANCHO = ' style="width:100%;justify-content:center;margin-top:10px;text-decoration:none"';

  /* ------------------------------------------------------------- la cartera */
  const credito = id => lista(C.db().prestamos).find(p => p && p.id === id) || null;
  const socioDe = p => lista(C.db().socios).find(s => s && s.id === p.socioId) || null;
  const nombreDe = p => { const s = socioDe(p); return texto((s && s.nombre) || p.socioNombre) || 'Sin nombre'; };
  const corto = p => nombreDe(p).trim().split(/\s+/)[0];
  const debe = p => { try { return Math.max(0, Math.round(Number(C.debe(p)) || 0)); } catch (e) { return 0; } };
  const prorroga = p => { try { return Math.max(0, Math.round(Number(C.prorroga(p)) || 0)); } catch (e) { return 0; } };
  const abiertos = () => lista(C.db().prestamos).filter(p => p && !p.pagado && idBueno(p.id) && debe(p) > 0);
  const conApp = p => { const s = socioDe(p); return !!(s && s.cuentaJunta); };
  /* El cliente de prueba, un celular 399 que no es de nadie: el único al que se le
     puede poner un enlace de prueba. */
  const esLab = p => { const s = socioDe(p); return !!s && [s.celular, s.telefono].some(t => /^399\d{7}$/.test(digitos(t).slice(-10))); };
  /* 'anotado': después de ponérselo se le registró un pago, y ya no viaja. */
  const estado = p => {
    if (!objeto(p.enlacePago).url) return 'no_hay';
    const viaja = C.puente.enlaceDePago(p);
    return viaja ? X.estado(viaja, debe(p), C.ahora()) : 'anotado';
  };

  /* Lo que ese cliente mandó con los botones de su app («Pagar crédito», «Ya pagué»).
     El crédito que nombra tiene que ser suyo: el texto lo manda un teléfono, y puede
     decir cualquier cosa. La lista de conversaciones solo trae el último mensaje de cada
     una, así que lo leído se recuerda: después de tocar el botón puede escribir «¿hola?». */
  function leer(p, de, mensaje, en) {
    const m = de === 'socio' ? X.leer(mensaje) : null, t = sonDe(en);
    if (m && t && m.credito === C.codCredito(p) && !(DICHO[p.id] && DICHO[p.id].en >= t)) DICHO[p.id] = Object.assign(m, { en: t });
  }
  function loQueDijo(p) {
    const s = socioDe(p), llave = s && texto(C.puente.llaveEnLaNube(s)); if (!llave) return null;
    const c = lista(C.conversaciones()).find(x => x && texto(x.cedula) === llave); if (c) leer(p, c.ultimo_de, c.ultimo, c.ultimo_en);
    return DICHO[p.id] || null;
  }
  function mirar(p) {
    const e = objeto(p.enlacePago), m = loQueDijo(p), est = estado(p), despues = !!m && m.en > sonDe(e.puesto) && C.ahora() - m.en < PEDIDO_MS;
    return { p, e, est, hoy: debe(p), avisa: despues && m.que === 'avisa' && est !== 'anotado' && !!e.url ? m : null, pide: despues && m.que === 'pide' && est !== 'sirve' ? m : null };
  }
  const corte = p => texto(C.corte(p)).slice(0, 10) || '9999';
  /** Primero el que dice que pagó, después el que espera para pagar, y los demás por su fecha. */
  function losDeHoy() {
    const puesto = x => x.avisa ? 0 : x.pide ? 1 : 2;
    return abiertos().map(mirar).sort((a, b) => puesto(a) - puesto(b) || (corte(a.p) < corte(b.p) ? -1 : corte(a.p) > corte(b.p) ? 1 : 0));
  }

  /* ------------------------------------------------- la tarjeta de 💳 TumiPay */
  const cuando = t => esc(X.cuando(t)), ESPERA = 'Está esperando en la app.';
  function enPalabras(x) {
    const e = x.e, porque = { cambio: 'Ya no le sale: desde que lo pusiste cambió lo que debe.', anotado: 'Ya no le sale: después de ponérselo le registraste un pago.', mal: 'Ya no le sale: el enlace quedó dañado.' };
    if (x.avisa) return '<b>👉 Dice que ya pagó ' + C.COP(x.avisa.monto) + '</b><br>' + gris(cuando(x.avisa.en) + ' Míralo en TumiPay y regístralo.');
    if (x.pide) return '<b>👉 Quiere pagar ' + C.COP(x.pide.monto) + '</b><br>' + gris(cuando(x.pide.en) + ' ' + ESPERA);
    if (x.est === 'sirve') return '✓ Puesto por ' + C.COP(e.monto) + '<br>' + gris('hasta el ' + cuando(e.vence));
    if (x.est === 'vencido') return gris('Se venció el ' + cuando(e.vence));
    return gris(porque[x.est] || 'Sin enlace');
  }
  function fila(x) {
    const p = x.p, id = idBueno(p.id), c = v => '<td>' + v + '</td>';
    const b = C.mirando() ? '' : (x.avisa ? boton('btn-rojo btn-sm', 'cobrar(\'' + id + '\')', 'Registrar el pago') + ' ' : '') +
      boton((x.pide ? 'btn-rojo' : 'btn-ghost') + ' btn-sm', 'cuadro(\'' + id + '\')', x.est === 'sirve' ? 'Cambiarlo' : 'Ponerle el enlace', ' style="white-space:nowrap"');
    return '<tr>' + c('<b>' + esc(nombreDe(p)) + '</b>' + (conApp(p) ? '' : '<div class="muted">sin la app: no lo va a ver</div>')) + c('<span style="white-space:nowrap">' + esc(C.codCredito(p)) + '</span>') +
      '<td class="num"><b>' + C.COP(x.hoy) + '</b></td>' + c('<span style="white-space:nowrap">' + esc(C.fecha(C.corte(p))) + '</span>') + c(enPalabras(x)) + c(b) + '</tr>';
  }
  function tarjeta() {
    const l = losDeHoy(), se = C.db().config && C.db().config.pideEnlace === false ? false : true, sinApp = l.filter(x => !conApp(x.p)).length;
    return '<div class="card"><div class="card-h"><h3>🔗 Enlaces de pago</h3><span class="tag">Para que te paguen desde la app mientras llega el botón que cobra solo</span></div>' +
      '<div style="padding:12px 18px 4px"><label style="display:flex;gap:10px;' + (C.mirando() ? 'opacity:.6' : 'cursor:pointer') + '"><input type="checkbox" ' + (se ? 'checked ' : '') + (C.mirando() ? 'disabled ' : '') +
        'onchange="EnlacesPagoCRM.ofrecer(this.checked)"><span><b>Que a todos les salga «Pagar crédito»</b><br>' + gris('El que ya tiene su enlace paga de una vez. El que no, espera en la app a que se lo pongas, y te llega por 💬 Chat. Apagado, solo lo ve quien ya tiene su enlace.') + '</span></label>' +
      '<p class="muted" style="margin:12px 0 8px">Lo que paguen con un enlace lo ves en la página de TumiPay y lo registras tú, como un pago de siempre.' +
        (C.enPruebas() ? ' Con estos enlaces sí te llega plata de verdad: el aviso de «estás en pruebas» de abajo es del botón que cobra solo.' : '') +
        (sinApp ? ' A ' + (sinApp === 1 ? 'uno le falta' : sinApp + ' les falta') + ' juntar su cuenta de la app con la ficha: hasta entonces no ve' + (sinApp === 1 ? '' : 'n') + ' el botón.' : '') + '</p></div>' +
      (l.length ? '<div style="overflow-x:auto"><table><thead><tr><th>Cliente</th><th>Crédito</th><th class="num">Debe hoy</th><th>Su fecha</th><th>Enlace</th><th></th></tr></thead><tbody>' + l.map(fila).join('') + '</tbody></table></div>'
        : '<p class="muted" style="padding:14px 18px;margin:0">Hoy nadie te debe un crédito quincenal.</p>') + '</div>';
  }
  function pintar() {
    const caja = C && C.vista() === 'tumipay' && C.el('enlacesPago'); if (caja) caja.innerHTML = tarjeta();
  }
  function abrir() { pintar(); if (C) C.preguntar(); }
  /** Cuántos esperan algo de Joan: el número de 💳 TumiPay en el menú. */
  function cuenta() {
    const l = C ? losDeHoy() : [], piden = l.filter(x => x.pide).length, avisan = l.filter(x => x.avisa).length;
    return { n: piden + avisan, que: [piden && (piden === 1 ? 'uno quiere pagar y espera' : piden + ' quieren pagar y esperan') + ' su enlace', avisan && (avisan === 1 ? 'uno dice que ya pagó' : avisan + ' dicen que ya pagaron')].filter(Boolean).join(' y ') };
  }
  /** Arriba en el Tablero, con nombre: es alguien que quiere pagar y está esperando. */
  function pintarAviso() {
    const caja = C && C.el('avisoEnlaces'); if (!caja) return;
    const ver = (p, accion, t) => C.mirando() ? '' : ' <a href="#" class="enlace-alerta" onclick="EnlacesPagoCRM.' + accion + '(\'' + idBueno(p.id) + '\');return false">' + t + '</a>';
    caja.innerHTML = losDeHoy().filter(x => x.avisa || x.pide).map(x => x.avisa
      ? alerta('info', '<b>' + esc(nombreDe(x.p)) + ' dice que ya pagó ' + C.COP(x.avisa.monto) + '.</b> Míralo en TumiPay y regístralo.' + ver(x.p, 'cobrar', 'Registrar el pago'))
      : alerta('info', '<b>' + esc(nombreDe(x.p)) + ' quiere pagar ' + C.COP(x.pide.monto) + '.</b> ' + ESPERA + ver(x.p, 'cuadro', 'Ponerle el enlace'))).join('');
  }
  function ofrecer(si) {
    if (C.mirando()) return pintar();
    const db = C.db(); db.config = db.config || {}; const antes = db.config.pideEnlace;
    db.config.pideEnlace = !!si;
    if (!C.guardar()) { db.config.pideEnlace = antes; C.avisar('No quedó guardado. Recarga la página y vuelve a intentar.'); }
    pintar();
  }

  /* ----------------------------------------------- en la ficha del crédito */
  function enLaFicha(id) {
    const p = C && credito(id), i = idBueno(id); if (!p || !i || p.pagado || !debe(p)) return '';
    const x = mirar(p), dice = x.avisa || x.pide || x.est !== 'no_hay' ? '<div class="info-row"><span class="k">🔗 Enlace de pago</span><span class="vv">' + enPalabras(x) + '</span></div>' : '';
    return dice + (C.mirando() ? '' : boton('btn-ghost', 'cuadro(\'' + i + '\')', x.est === 'sirve' ? '🔗 Cambiar su enlace de pago' : '🔗 Ponerle el enlace para pagar en la app', ANCHO));
  }

  /* --------------------------------------------- debajo de la conversación */
  /** Se contesta donde Joan lo lee. `mensajes`: los del hilo abierto. */
  function enElChat(llave, mensajes) {
    if (!C || C.mirando() || !texto(llave)) return '';
    return abiertos().filter(p => texto(C.puente.llaveEnLaNube(socioDe(p))) === texto(llave)).map(p => {
      lista(mensajes).forEach(m => { if (m) leer(p, m.de, m.texto, m.creado_en); });
      const x = mirar(p), id = idBueno(p.id), cual = esc(C.codCredito(p));
      return x.avisa ? alerta('info', '<b>Dice que ya pagó ' + C.COP(x.avisa.monto) + '</b> (' + cual + '). Míralo en TumiPay y regístralo.<br>' + boton('btn-rojo btn-sm', 'cobrar(\'' + id + '\')', 'Registrar el pago', ' style="margin-top:8px"'))
        : x.pide ? alerta('info', '<b>Quiere pagar ' + C.COP(x.pide.monto) + '</b> (' + cual + '). ' + ESPERA + '<br>' + boton('btn-rojo btn-sm', 'cuadro(\'' + id + '\')', '🔗 Ponerle el enlace', ' style="margin-top:8px"')) : '';
    }).join('');
  }

  /* ------------------------------------------------------ ponerle el enlace */
  function cuadro(id) {
    const p = C && credito(id); if (!p || p.pagado || C.mirando()) return;
    /* Lo que hubiera abierto se cierra primero: el reloj de una conversación muere con
       su cuadro, y si no, seguiría marcando «Lo vio» en lo que ya nadie mira. */
    C.cerrarModal();
    V = { id: p.id, que: 'todo', otro: '', url: '', dura: DURA[0][0], error: '', listo: null, subida: '', puesto: false };
    pintarCuadro();
  }
  function elMonto(p) { return V.que === 'prorroga' ? prorroga(p) : V.que === 'otro' ? Number(digitos(V.otro).slice(0, 9)) || 0 : debe(p); }
  /* Lo escrito, antes de repintar: si no, al tocar otra opción se borraría. */
  function recoger() {
    const v = (id, x) => { const e = C.el(id); return e && e.value !== undefined ? texto(e.value) : x; };
    V.url = v('epUrl', V.url); V.otro = v('epOtro', V.otro); V.dura = Number(v('epDura', V.dura)) || DURA[0][0];
  }
  function elegir(que) { if (!V) return; recoger(); V.que = que; V.error = ''; pintarCuadro(); if (que === 'otro') { const e = C.el('epOtro'); if (e && e.focus) e.focus(); } }
  function escribir(e) {
    if (!V) return;
    const n = Number(digitos(e.value).slice(0, 9)) || 0; V.otro = n ? String(n) : ''; e.value = n ? C.COP(n) : '';
    const p = credito(V.id), c = C.el('epMonto'); if (c && p) c.textContent = C.COP(elMonto(p));
  }
  const DATOS = {
    monto: p => String(elMonto(p)),
    descripcion: p => 'Tu Garantía ' + C.codCredito(p),
    nombre: p => nombreDe(p), cedula: p => digitos(objeto(socioDe(p)).cedula),
    celular: p => { const s = objeto(socioDe(p)); return digitos(s.celular || s.telefono).slice(-10); }, correo: p => texto(objeto(socioDe(p)).email).trim(),
    mensaje: p => mensaje(p)
  };
  function copiar(que, b) {
    const p = V && credito(V.id); if (p) recoger();
    const t = p && DATOS[que] ? DATOS[que](p) : ''; if (!t) return Promise.resolve(false);
    return Promise.resolve(C.copiar(t)).then(si => { if (si && b) b.textContent = '✓ Copiado'; return !!si; });
  }

  function pintarCuadro() {
    const p = V && credito(V.id); if (!p) return;
    const h = V.listo ? yaQuedo(p) : aPonerlo(p), caja = V.puesto && C.el('epCuadro');
    if (caja) { caja.innerHTML = h; return; }          // sin devolver la hoja al comienzo
    V.puesto = true;
    C.abrirModal('Enlace de pago · ' + nombreDe(p), '<div id="epCuadro">' + h + '</div>');
  }
  function aPonerlo(p) {
    const hoy = debe(p), pr = prorroga(p), x = mirar(p), monto = elMonto(p);
    const op = (v, t, n) => '<label style="display:flex;gap:10px;align-items:center;padding:7px 0;cursor:pointer"><input type="radio" name="epQue" ' + (V.que === v ? 'checked ' : '') + 'onchange="EnlacesPagoCRM.elegir(\'' + v + '\')"><span style="flex:1">' + t + '</span>' + (n ? '<b>' + C.COP(n) + '</b>' : '') + '</label>';
    const dato = (que, t) => DATOS[que](p) ? boton('btn-ghost btn-sm', 'copiar(\'' + que + '\',this)', t) : '';
    const suyos = [dato('nombre', 'Nombre'), dato('cedula', 'Cédula'), dato('celular', 'Celular'), dato('correo', 'Correo')].join(' ');
    const paso = (n, t) => '<div class="sub-h">' + n + '. ' + t + '</div>';
    return (conApp(p) ? '' : alerta('warn', '<b>' + esc(corto(p)) + ' todavía no tiene su cuenta de la app junta con esta ficha.</b> No va a ver el botón: cuando lo pongas te dejo copiar el mensaje para mandárselo.')) +
      (x.est === 'sirve' ? alerta('info', 'Ya tiene uno por ' + C.COP(x.e.monto) + ', hasta el ' + cuando(x.e.vence) + ' El que pongas ahora lo reemplaza. <a href="#" onclick="EnlacesPagoCRM.quitar(\'' + idBueno(p.id) + '\');return false">Quitarlo</a>') : '') +
      paso(1, '¿Cuánto va a pagar?') + op('todo', 'Lo que debe hoy', hoy) + (pr && pr !== hoy ? op('prorroga', 'Solo la prórroga', pr) : '') + op('otro', 'Otro valor') +
      (V.que === 'otro' ? '<div class="field"><input id="epOtro" inputmode="numeric" autocomplete="off" aria-label="Cuánto va a pagar" placeholder="$100.000" value="' + (V.otro ? esc(C.COP(Number(V.otro))) : '') + '" oninput="EnlacesPagoCRM.escribir(this)"></div>' : '') +
      paso(2, 'Crea el enlace en la página de TumiPay') + '<p style="margin:0 0 8px">Por <b id="epMonto">' + C.COP(monto) + '</b>, exactos.</p><div style="display:flex;gap:8px;flex-wrap:wrap">' +
        boton('btn-negro btn-sm', 'copiar(\'monto\',this)', 'Copiar el valor') + boton('btn-ghost btn-sm', 'copiar(\'descripcion\',this)', 'Copiar la descripción') + '</div>' +
        (suyos.trim() ? '<p class="muted" style="margin:10px 0 6px">Si TumiPay te exige datos del cliente, dale solo los obligatorios:</p><div style="display:flex;gap:8px;flex-wrap:wrap">' + suyos + '</div>' : '') +
      paso(3, 'Pega aquí el enlace') + '<div class="field"><input id="epUrl" type="url" autocomplete="off" aria-label="El enlace de TumiPay" placeholder="https://…" value="' + esc(V.url) + '"></div>' +
      '<div class="field"><label for="epDura">¿Cuánto dura?</label><select id="epDura">' + DURA.map(d => '<option value="' + d[0] + '"' + (d[0] === V.dura ? ' selected' : '') + '>' + d[1] + '</option>').join('') + '</select></div>' +
      (V.error ? '<div role="alert">' + alerta('mal', esc(V.error)) + '</div>' : '') + boton('btn-rojo', 'poner()', 'Ponérselo en la app', ANCHO);
  }
  /* Lo que se le manda por fuera al que no tiene la app. */
  function mensaje(p) {
    const e = objeto(p.enlacePago);
    return 'Hola, ' + corto(p) + '. Paga aquí los ' + C.COP(e.monto) + ': ' + e.url + '\nEscoge Bre-B: te sale una llave que dura 15 minutos, la copias y la pagas desde tu banco o desde Nequi. ' +
      'Si tu banco te muestra el nombre de TumiPay, está bien: recibe el pago por nosotros. Sirve hasta el ' + X.cuando(e.vence);
  }
  function yaQuedo(p) {
    const e = objeto(p.enlacePago), app = conApp(p);
    return alerta('info', '<b>✓ Quedó puesto.</b> ' + (app ? esc(corto(p)) + ' ya puede pagar ' + C.COP(e.monto) + ' desde la app, hasta el ' + cuando(e.vence) : 'Vale hasta el ' + cuando(e.vence)) + (app && V.subida ? '<br>' + esc(V.subida) : '')) +
      '<p style="margin:12px 0 6px"><b>Ábrelo y mira que diga ' + C.COP(e.monto) + '.</b> Si dice otro valor, haz otro: aquí no se puede saber por cuánto lo creaste.</p>' +
      '<a class="btn btn-ghost" href="' + esc(e.url) + '" target="_blank" rel="noopener noreferrer"' + ANCHO + '>Abrir el enlace</a>' +
      (app ? boton('btn-ghost', 'avisarle()', '💬 Avisarle por el chat', ANCHO) : boton('btn-ghost', 'copiar(\'mensaje\',this)', 'Copiar el mensaje para mandárselo', ANCHO)) +
      boton('btn-negro', 'listo()', 'Listo', ANCHO) +
      '<p class="muted" style="margin:12px 0 0">Cuando te pague lo ves en la página de TumiPay. Regístralo aquí como siempre, con el día en que pagó.</p>';
  }

  function porQueNo(p, r, monto) {
    if (!monto) return 'Escribe cuánto va a pagar.';
    if (monto > X.MAXIMO) return 'TumiPay recibe hasta ' + C.COP(X.MAXIMO) + ' en un solo pago. Ponle uno por una parte y, cuando lo pague, otro por el resto.';
    if (!r.ok) {
      return { vacio: 'Pega el enlace que te dio TumiPay.', no_es: 'Eso no es un enlace. Cópialo completo: empieza por https://', sin_candado: 'Ese enlace empieza por http, sin la «s»: no es seguro. Vuelve a copiarlo de TumiPay.',
        portada: 'Esa es una página general de TumiPay, no la de este cobro. Copia el enlace del pago que creaste.',
        otra_casa: 'Ese enlace es de «' + r.casa + '», y esa no es una página de TumiPay que yo conozca. Mira que sea el que copiaste de allá. Si lo es, dile a Claude cómo empieza y lo agrega.' }[r.motivo] || 'Ese enlace no sirve.';
    }
    if (r.prueba && !esLab(p)) return 'Ese enlace es de prueba: tu cliente pagaría y a ti no te llegaría nada. Créalo en tu cuenta de verdad de TumiPay.';
    const otro = abiertos().find(x => x.id !== p.id && objeto(x.enlacePago).url === r.url);
    if (otro) return 'Ese mismo enlace ya se lo pusiste a ' + nombreDe(otro) + ' (' + C.codCredito(otro) + '). Cada cliente lleva el suyo.';
    if (objeto(p.enlacePago).url === r.url && estado(p) === 'vencido') return 'Ese es el enlace anterior, que ya se venció. Crea uno nuevo.';
    return '';
  }
  function poner() {
    const p = V && credito(V.id); if (!p || p.pagado) return Promise.resolve(false);
    recoger();
    const r = X.revisar(V.url), monto = elMonto(p);
    V.error = porQueNo(p, r, monto);
    if (V.error) { pintarCuadro(); return Promise.resolve(false); }
    const t = C.ahora(), antes = p.enlacePago;
    p.enlacePago = { url: r.url, monto: monto, que: V.que, debe: debe(p), recibido: C.puente.recibidoDelCredito(p), puesto: new Date(t).toISOString(), vence: new Date(t + V.dura * HORA - MARGEN_MS).toISOString() };
    if (!C.guardar()) {
      if (antes === undefined) delete p.enlacePago; else p.enlacePago = antes;
      V.error = 'No quedó guardado en este computador, así que tu cliente no lo va a ver. Recarga la página y vuelve a intentar.'; pintarCuadro();
      return Promise.resolve(false);
    }
    V.listo = p.id; V.subida = conApp(p) ? 'Mandándoselo a su app…' : '';
    pintarCuadro(); C.contar();
    return subir(p).then(() => true);
  }
  /* La cartera sube sola a los dos minutos; a quien está esperando para pagar se le
     manda lo suyo de una vez. */
  function subir(p) {
    const v = V;
    return Promise.resolve().then(() => C.subir(p.socioId)).catch(() => null).then(r => {
      if (!v || V !== v) return;
      if (conApp(p)) v.subida = r && r.ok ? 'Ya está en su app, en Inicio.' : 'Todavía no llega a su app' + (r && enPlano(r.motivo) ? ': ' + enPlano(r.motivo) + '.' : '. Sube sola en unos minutos.');
      if (v.listo && C.el('epCuadro')) pintarCuadro();
    });
  }
  /* Queda una marca y no un hueco: al juntar dos aparatos, un hueco no le gana al
     enlace que el otro todavía tiene. */
  function quitar(id) {
    const p = C && credito(id); if (!p || C.mirando()) return;
    const antes = p.enlacePago;
    p.enlacePago = { quitado: true, puesto: new Date(C.ahora()).toISOString() };
    if (!C.guardar()) { p.enlacePago = antes; return C.avisar('No quedó guardado. Recarga la página y vuelve a intentar.'); }
    C.contar(); if (V) pintarCuadro();
    return Promise.resolve().then(() => C.subir(p.socioId)).catch(() => null);
  }
  function avisarle() {
    const p = V && credito(V.id); if (!p) return;
    const e = objeto(p.enlacePago), s = p.socioId, t = 'Hola, ' + corto(p) + '. Ya puedes pagar ' + C.COP(e.monto) + ' desde la app: entra a Inicio y toca el botón de pagar. Sirve hasta el ' + X.cuando(e.vence);
    C.cerrarModal();
    return C.escribirle(s, t);
  }
  function listo() { C.cerrarModal(); C.repintar(); }
  /* El cobro de siempre, con el día y el valor que dijo. Joan los mira contra TumiPay. */
  function cobrar(id) {
    const p = C && credito(id); if (!p || p.pagado || C.mirando()) return;
    const x = mirar(p); C.cerrarModal();
    C.cobrar(p.id, x.avisa ? new Date(x.avisa.en - 5 * HORA).toISOString().slice(0, 10) : C.hoy(), x.avisa ? x.avisa.monto : debe(p));
  }

  /* Sin app/enlace-de-pago.js, o con un puente viejo de la caché, esto no se enciende:
     el CRM sigue como siempre. */
  function configurar(prestado) { C = X && prestado && typeof prestado.puente.enlaceDePago === 'function' ? prestado : null; V = null; DICHO = {}; }
  return { configurar, abrir, pintar, pintarAviso, cuenta, enLaFicha, enElChat, cuadro, elegir, escribir, copiar, poner, quitar, avisarle, listo, cobrar, ofrecer, alCerrar: () => { V = null; }, losDeHoy, estadoDelCuadro: () => V };
});
