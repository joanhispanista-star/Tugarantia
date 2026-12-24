/* ============================================================================
 * 💳 TUMIPAY EN EL CRM — 16 de diciembre de 2026
 *
 * Joan: «conecta el CRM con TumiPay para no tener que hacer las dispersiones
 * manualmente con copiar y pegar, si no que sea automático; aparte, los payin
 * que se reflejen en TumiPay también se puedan reflejar en el CRM».
 *
 * NADA DE ESTO HABLA CON TUMIPAY. Las llaves viven en la nube; este archivo le
 * pregunta a la base (tumipay_panel y sus hermanas, base/20261216_tumipay.sql) y
 * a la pieza del servidor (supabase/functions/tumipay). Las dos piden la clave
 * de sincronización del computador.
 *
 * LO QUE ENTRA: CUÁNDO SE ANOTA SOLO
 *   Solo cuando la cuenta da EXACTA para el día en que pagó, hecha con las
 *   mismas funciones de «Registrar cobro»: todo el crédito, la cuota que sigue,
 *   o un abono a esa cuota. En cualquier otro caso no se adivina: queda en
 *   «Decides tú», con la razón. Un pago mal anotado le cambia a un cliente lo
 *   que debe, y nadie lo estaría mirando.
 *   Vale el día en que PAGÓ, no el día en que se anotó. Y si pidió la llave antes
 *   de la medianoche y pagó minutos después, vale el día en que la pidió: es el
 *   valor que la app le mostró.
 *
 * NUNCA DOS VECES. Tres seguros, porque cada uno falla distinto:
 *   1. se toma en la base antes de anotarlo (tumipay_tomar): dos computadores, o
 *      dos pestañas, no lo anotan a la vez;
 *   2. la seña del pago se guarda EN el crédito, en la misma escritura que el
 *      cobro (p.pagosTumipay). Si se cae el internet antes de avisarle a la base,
 *      la próxima vez se ve la seña y solo se avisa;
 *   3. el abono lleva la referencia como id: al juntar dos aparatos
 *      (panel/nube.js), el mismo id es un solo abono.
 *
 * LO QUE SALE: LA PLATA LA ENVÍA JOAN, UNA POR UNA, CON SU PIN. Esta pantalla
 *   arma el envío y lo pide; quien decide si se puede (el PIN, los topes, que ese
 *   crédito no tenga otro envío vivo) es la base. Dos reglas:
 *   · «no supe si salió» NO es «no salió». Con la duda, el cuadro lo dice, no deja
 *     reintentar y no ofrece enviarla por otro lado: sigue preguntando.
 *   · el crédito dice «Desembolsado» solo cuando TumiPay lo confirma.
 *
 * EN EL CELULAR, NO: ese CRM solo mira, y la clave del computador no está ahí.
 *
 * Lo que cobra TumiPay sale de sus respuestas, nunca de un número escrito aquí.
 *
 * Vigila: pruebas/tumipay-crm.test.js
 * ==========================================================================*/
/* 24-dic-2026 — LA FIRMA DE LLEGADA, la misma de app/puente.js (ver su nota del 23-oct).
   Este archivo cambió y las páginas lo piden con la versión en la dirección (…?v=190).
   Va PRIMERO a propósito, y en Node no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.TumiPayCRM = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CADA_MS = 60e3, TUMIPAY_CADA_MS = 10 * 60e3, ESCONDIDA_MS = 5 * 60e3, SIN_BASE_MS = 30 * 60e3;
  /* Pagó pasada la medianoche con la llave que pidió antes: la llave dura 15
     minutos, y TumiPay puede tardar otros tantos en avisar. */
  const GRACIA_MS = 30 * 60e3;
  /* Por aquí se envía lo recién hecho. A un crédito de hace un mes ya se le giró a
     mano, y un botón de «enviar» ahí es un giro doble esperando. */
  const DIAS_PARA_ENVIAR = 7;
  /* Lo más que puede tardar el servidor en dejar escrito un envío antes de pedírselo
     a TumiPay. Pasado esto sin nada en la base, el pedido no llegó. */
  const NO_LLEGO_MS = 2 * 60e3;
  /* Lo que se le da a otro computador para subir lo que acaba de anotar. */
  const SUBIENDO_MS = 15 * 60e3;

  let C = null;         // lo que presta crm.html (prestadoATumiPay)
  let E = nuevo();      // lo que se sabe de TumiPay
  let V = null;         // el cuadro de enviar la plata, si está abierto
  let enCurso = null;   // el pago que Joan está anotando a mano
  let volver = null;    // el envío que esperaba a que creara el PIN
  /* De esta PESTAÑA, no del navegador: dos pestañas también se pueden pisar. */
  const APARATO = 'crm-' + Math.random().toString(36).slice(2, 12);

  function nuevo() {
    return { estado: 'nada', detalle: '', ajustes: null, movs: [], traidoEn: 0, miradoEn: 0, fn: null, fnEn: 0, fnVeces: 0,
             claveMala: false, enVuelta: false, anotando: false, preguntando: false, espera: '', pintado: '' };
  }

  /* ------------------------------------------------------------- herramientas */
  const texto = v => v === null || v === undefined ? '' : String(v);
  const digitos = v => texto(v).replace(/\D/g, '');
  const esc = v => texto(v).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const lista = v => Array.isArray(v) ? v : [];
  const suma = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  /* Lo único de afuera que entra en un onclick. */
  const idBueno = v => /^[A-Za-z0-9-]{1,40}$/.test(texto(v)) ? texto(v) : '';
  const ahora = () => C.ahora();
  const valor = id => { const e = C.el(id); return e ? texto(e.value).trim() : ''; };
  const corto = n => texto(n).trim().split(/\s+/)[0] || 'el cliente';
  const MEDIOS = { BREB: 'Bre-B', PSE: 'PSE', EFECTY: 'Efecty', CARD: 'Tarjeta', BREB_QR: 'QR Bre-B', NEQUI_PUSH: 'Nequi', NEQUI: 'Nequi', BANK_TRANSFER: 'Cuenta de banco' };
  const nombreMedio = m => MEDIOS[texto(m).toUpperCase()] || texto(m) || '—';
  const montoDe = m => Number(m.monto_confirmado) || Number(m.monto) || 0;
  /* Lo que se quedó TumiPay, según TumiPay. null: todavía no lo ha dicho. */
  const costoDe = m => texto(m.monto_final) === '' ? null : Math.abs(Math.round(montoDe(m) - Number(m.monto_final)));
  const esperar = ms => (api.esperar || C.esperar)(ms);

  /* ------------------------------------------------------------ la cartera */
  const creditoPorId = id => lista(C.db().prestamos).find(p => p.id === id) || lista(C.db().respaldados).find(r => r.id === id) || null;
  const esRespaldado = x => Array.isArray(x.cuotas);
  const codigoDe = x => esRespaldado(x) ? C.codRespaldado(x) : C.codCredito(x);
  const socioDe = x => lista(C.db().socios).find(s => s.id === (x && x.socioId)) || null;
  const celularDe = s => digitos(C.celular(s)).slice(-10);
  const creditoDelPago = m => m.credito ? lista(C.db().prestamos).find(p => C.codCredito(p) === m.credito) || null : null;
  function socioDelPago(m) {
    const p = creditoDelPago(m); if (p) return socioDe(p);
    const doc = digitos(m.documento || m.llave), cel = digitos(m.celular).slice(-10), todos = lista(C.db().socios);
    return (doc.length >= 5 && todos.find(s => digitos(s.cedula) === doc)) ||
      (cel.length === 10 && todos.find(s => celularDe(s) === cel || digitos(s.telefono).slice(-10) === cel)) || null;
  }
  const abiertosDe = s => s ? lista(C.db().prestamos).filter(p => p.socioId === s.id && !p.pagado) : [];
  function quienPago(m) { const s = socioDelPago(m), p = creditoDelPago(m); return (s && s.nombre) || (p && p.socioNombre) || m.nombre || 'Sin nombre'; }
  function quienRecibe(m) { const x = creditoPorId(m.credito_id); return (x && x.socioNombre) || m.nombre || 'un cliente'; }
  const yaLoTiene = (p, m) => lista(p.pagosTumipay).some(x => x && x.ref === m.referencia);
  /* El cliente de prueba: un celular 399, que no es de nadie. */
  const esLab = s => !!s && /^399\d{7}$/.test(celularDe(s));

  /* =========================================================================
   * DECIDIR A DÓNDE VA UN PAGO — sin tocar nada.
   *   { como:'solo', que:'total'|'cuota'|'todo'|'abono', p, f, ab }
   *   { como:'remarcar', p }   ya está en el crédito: solo falta avisarle a la base
   *   { como:'tu', porque, p, f }
   *   { como:'espera', porque, p }   otro computador anotó algo suyo que aquí no ha llegado
   *   { como:'prueba' }        plata de mentira de un cliente de verdad: no se toca
   * ======================================================================= */
  function fechasDe(m) {
    const f = [texto(m.pagado_dia)];
    if (m.creado_dia && m.creado_dia !== m.pagado_dia && Date.parse(m.pagado_en) <= Date.parse(m.vence_en) + GRACIA_MS) f.push(texto(m.creado_dia));
    return f.filter(Boolean);
  }
  /* Algo anotado después del día del pago: anotarlo ahora sería meterlo en la mitad
     de la historia. En los de cuotas lo mira el puente; aquí, los demás. */
  const hayDespues = (p, f) => lista(p.prorrogas).concat(lista(p.abonosCapital)).some(x => texto(x.fecha) > f);
  function yaHayUnoIgual(p, m, f) {
    const monto = montoDe(m);
    return lista(p.abonosCapital).some(a => texto(a.fecha) === f && (Number(a.recibido) === monto || Number(a.monto) === monto) && !/^tp-/.test(texto(a.id))) ||
      lista(p.prorrogas).some(x => texto(x.fecha) === f && Number(x.monto) === monto);
  }
  /** ¿Encaja exacto en este crédito, con fecha f? { que, ab } o { porque, falta }. */
  function encaja(p, m, f) {
    const monto = montoDe(m), c = C.cuota(p);
    if (yaHayUnoIgual(p, m, f)) return { porque: 'Ese día el crédito ya tiene anotado un pago de ' + C.COP(monto) + '. ¿Es este mismo?' };
    if (!c) {
      if (hayDespues(p, f)) return { porque: 'El crédito ya tiene algo anotado después de ese día.' };
      const total = Math.round(C.liquidar(p, f).total_a_pagar), dif = total - monto;
      if (!dif) return { que: 'total' };
      return { falta: Math.abs(dif), porque: 'Ese día debía ' + C.COP(total) + (dif > 0
        ? ': faltan ' + C.COP(dif) + '. ¿Abona y el resto pasa a la otra quincena, o se lo perdonas?'
        : ': sobran ' + C.COP(-dif) + '.') };
    }
    if (m.cuota && Number(m.cuota) !== Number(c.n)) {
      return { porque: 'Pagó la cuota ' + m.cuota + ' y el crédito va por la ' + c.n + '. ¿Esa cuota la anotaste a mano con este mismo pago?' };
    }
    if (!C.puente.esPlanDeAlta(p)) {       // el plan de pagos de una mora: cuotas cerradas, sin abonos sueltos
      const t = Math.round(C.liquidar(p, f).total_a_pagar);
      return monto === t ? { que: 'cuota' } : { falta: Math.abs(t - monto), porque: 'La cuota ' + c.n + ' era de ' + C.COP(t) + ' ese día.' };
    }
    const d = C.decidir(p, f, { monto, vacio: false });
    if (!d.listo) return { porque: texto(d.detalle || d.txt) };
    /* Él tocó «Toda la cuota» o «Todo el crédito» y no alcanzó: anotarlo callado
       como un abono le deja un saldo que él no sabe que tiene. */
    if (d.tipo === 'abono' && m.que !== 'abono') {
      const q = d.ab.queda.total;
      return { falta: q, porque: 'Quiso pagar ' + (m.que === 'todo' ? 'todo el crédito' : 'la cuota completa') + ' y no alcanzó: de la cuota ' + d.ab.n + ' quedan ' + C.COP(q) + '.' };
    }
    return { que: d.tipo, ab: d.ab };
  }
  function decidirPago(m) {
    const p = creditoDelPago(m);
    if (p && yaLoTiene(p, m)) return { como: 'remarcar', p };
    /* La nube dice que otro pago de este crédito ya se anotó, y aquí no está: este
       computador está haciendo la cuenta con un saldo que ya no es. */
    const otro = p && E.movs.find(y => y.tipo === 'cobro' && /^(solo|joan)$/.test(texto(y.anotado_como)) && y.anotado_credito === C.codCredito(p) && !yaLoTiene(p, y));
    if (otro) {
      const cual = 'el pago de ' + C.COP(montoDe(otro)) + ' del ' + C.fecha(otro.pagado_dia);
      return ahora() - Date.parse(otro.anotado_en) < SUBIENDO_MS ? { como: 'espera', p, porque: 'Otro computador acaba de anotar ' + cual + ' en ese mismo crédito. Cuando llegue aquí, sigue este.' }
        : { como: 'tu', p, porque: 'La nube dice que ' + cual + ' ya se anotó en este crédito, pero en este computador no aparece. Mira primero ese (¿restauraste una copia vieja?).' };
    }
    if (m.origen !== 'app') return { como: 'tu', p, porque: texto(m.ojo) || 'Se cobró desde la página de TumiPay, no desde la app.' };
    if (!p) return { como: 'tu', porque: 'El crédito ' + texto(m.credito) + ' no está en este computador.' };
    if (p.pagado) return { como: 'tu', p, porque: 'Ese crédito ya está cerrado' + (p.fechaPagado ? ', con fecha ' + C.fecha(p.fechaPagado) : '') + '. ¿Lo cerraste con este mismo pago?' };
    if (m.ojo) return { como: 'tu', p, porque: texto(m.ojo) };
    const r = fechasDe(m).map(f => Object.assign({ f }, encaja(p, m, f)));
    if (!r.length) return { como: 'tu', p, porque: 'TumiPay no dijo qué día pagó.' };
    const bien = r.find(x => x.que);
    if (bien) return { como: 'solo', p, que: bien.que, f: bien.f, ab: bien.ab };
    /* Ninguno de los dos días cuadra: la razón del que más se acerca. */
    const cerca = r.sort((a, b) => (a.falta || 0) - (b.falta || 0))[0];
    return { como: 'tu', p, porque: cerca.porque, f: cerca.f };
  }
  /** Los pagos sin anotar, del más viejo al más nuevo, cada uno con su decisión. En un
   *  mismo crédito manda el orden: si uno espera por Joan, los de después también. */
  function porAnotar() {
    const enPruebas = !E.ajustes || E.ajustes.ambiente !== 'real', frenados = {};
    return E.movs.filter(m => m.tipo === 'cobro' && m.estado === 'aprobado' && !m.anotado_en)
      .sort((a, b) => Date.parse(a.pagado_en) - Date.parse(b.pagado_en) || a.id - b.id)
      .map(m => {
        if (enPruebas && !esLab(socioDelPago(m))) return { m, d: { como: 'prueba' } };
        let d; try { d = decidirPago(m); } catch (e) { d = { como: 'tu', p: creditoDelPago(m), porque: 'No pude hacer la cuenta de este pago.' }; }
        const k = d.p && d.p.id;
        if (k && frenados[k] && d.como === 'solo') d = { como: frenados[k], p: d.p, f: d.f, porque: 'Antes de este hay otro pago del mismo crédito esperando: primero ese.' };
        if (k && (d.como === 'tu' || d.como === 'espera')) frenados[k] = d.como;
        return { m, d };
      });
  }
  const porDecidir = () => porAnotar().filter(x => x.d.como === 'tu');

  /* =========================================================================
   * HABLAR CON LA NUBE
   * ======================================================================= */
  const conClave = (fn, cuerpo) => C.rpc(fn, Object.assign({ p_clave: C.conexion().clave }, cuerpo));
  /* Con la clave mala no se insiste: la base cuenta los intentos malos de todos los
     aparatos, y a los diez la cierra un rato para todos. */
  function claveMala() { E.claveMala = true; E.estado = 'clave'; }

  /** La pieza del servidor. Nunca lanza. `enElAire`: pudo haberlo hecho y no contestó. */
  async function pieza(accion, cuerpo) {
    const c = C.conexion(); let r, j = null;
    try {
      r = await C.red(texto(c.url).replace(/\/+$/, '') + '/functions/v1/tumipay', { method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: c.anon }, body: JSON.stringify(Object.assign({ accion, clave: c.clave }, cuerpo)) });
      j = JSON.parse(await r.text());
    } catch (e) { if (!r) return { ok: false, motivo: 'sin_red', enElAire: true }; }
    if (j && typeof j === 'object' && 'ok' in j) {
      if (j.motivo === 'clave') claveMala();
      if (j.motivo === 'base') j.enElAire = true;      // pudo fallar al final, con la plata ya pedida
      return j;
    }
    /* Contestó la puerta de Supabase y no la pieza: no existe, o pide un JWT. */
    return { ok: false, motivo: r.status === 401 || r.status === 403 ? 'verify_jwt' : 'sin_pieza', enElAire: r.ok || r.status >= 500 };
  }
  async function traer() {
    const e = E; e.miradoEn = ahora();
    try {
      const r = await conClave('tumipay_panel', { p_dias: 45 });
      if (!r || r.ok !== true) { if (r && r.motivo === 'clave') claveMala(); else { e.estado = 'sin_red'; e.detalle = 'La base contestó algo que no entiendo.'; } return false; }
      e.ajustes = r.ajustes || {}; e.movs = lista(r.movimientos); e.traidoEn = ahora(); e.estado = 'ok'; e.detalle = '';
      return true;
    } catch (x) {
      e.detalle = texto(x && x.motivo); e.estado = /todavía no tiene/.test(e.detalle) ? 'sin_base' : 'sin_red';
      if (/clave de sincronización/.test(e.detalle)) claveMala();
      return false;
    }
  }
  /** Que la pieza le pregunte a TumiPay: el saldo, lo pendiente y la lista de pagos. */
  async function alDia() {
    const e = E; e.fnEn = ahora();
    const r = await pieza('crm_al_dia', { dias: e.fnVeces ? 3 : 45 });
    e.fn = r; if (r.ok) e.fnVeces++;
  }
  async function vuelta(forzar) {
    if (!C || C.mirando() || !C.lista() || E.claveMala || E.enVuelta) return;
    const e = E, cada = e.estado === 'sin_base' ? SIN_BASE_MS : C.escondida() ? ESCONDIDA_MS : 0;
    if (!forzar && e.miradoEn && ahora() - e.miradoEn < cada) return;
    e.enVuelta = true;
    try {
      if (await traer() && (forzar || ahora() - e.fnEn > TUMIPAY_CADA_MS)) { pintar(); await alDia(); if (!e.claveMala) await traer(); }
      if (e.estado === 'ok') { await anotarSolos(); anotarEnvios(); }
    } catch (x) { /* la próxima vuelta lo intenta otra vez */ }
    e.enVuelta = false;
    pintar(); C.pintarNumeros();
  }

  /* =========================================================================
   * ANOTAR SOLO
   * ======================================================================= */
  /** ¿Se puede escribir ahora en la cartera? '' es que sí; si no, por qué espera. */
  function porQueEspera(x) {
    if (C.sinGuardar() || C.otraPestana()) return 'Otra pestaña del CRM guardó algo: recarga esta página y se anota solo.';
    if (C.ocupado()) return 'Se anota solo en cuanto cierres el cuadro o dejes de escribir.';
    const l = C.libroPorCliente() || {};
    if (l.ok) return '';
    /* La nube tiene algo más nuevo, pero de otros clientes: a este sí se le puede. */
    if (l.clientes && !l.sinCliente && !l.clientes[x.socioId]) return '';
    return l.motivo === 'comparando' || l.motivo === 'sin-comparar' ? 'Comparando tu cartera con la de la nube antes de anotarlo.'
      : 'La ficha de este cliente no está al día en este computador (mira la línea ☁ de la barra): se anota solo cuando se junte.';
  }
  const marcaDe = (m, f) => ({ ref: m.referencia, ticket: m.ticket || null, monto: montoDe(m), medio: m.medio || null, fecha: f, pagado_en: m.pagado_en || null });
  async function avisarle(m, p, como) {
    const r = await conClave('tumipay_marcar', { p_id: m.id, p_credito: p ? codigoDe(p) : null, p_como: como }).catch(() => null);
    if (!r || !r.ok) return false;
    Object.assign(m, { anotado_en: como ? new Date(ahora()).toISOString() : null, anotado_como: como, anotado_credito: p ? codigoDe(p) : null });
    return true;
  }
  async function anotarSolos() {
    const e = E; if (e.anotando) return 0;
    e.anotando = true; e.espera = ''; let hechos = 0;
    /* Un crédito que no se pudo en esta vuelta no se vuelve a mirar en ella: su
       pago siguiente se calcularía sin el anterior. */
    const visto = {}, parado = {};
    const espera = p => { const q = porQueEspera(p); e.espera = e.espera || q; if (q) parado[p.id] = true; return !!q; };
    const seAnotaSolo = x => (x.d.como === 'solo' || x.d.como === 'remarcar') && !parado[x.d.p.id];
    try {
      for (;;) {
        /* Se decide otra vez en cada paso: el abono de la mañana es lo que hace que
           el pago de la tarde dé exacto. */
        let x = porAnotar().find(y => !visto[y.m.id] && seAnotaSolo(y)); if (!x) break;
        const id = x.m.id; visto[id] = true;
        if (x.d.como === 'solo') {
          if (espera(x.d.p)) continue;
          const t = await conClave('tumipay_tomar', { p_id: id, p_aparato: APARATO });
          if (!t || !t.ok) { parado[x.d.p.id] = true; continue; }
          /* Mientras la base contestaba pudo pasar de todo: Joan abrió un cuadro,
             otra pestaña guardó, o él mismo lo anotó. */
          x = porAnotar().find(y => y.m.id === id && seAnotaSolo(y)); if (!x) continue;
        }
        if (x.d.como === 'solo') {
          if (espera(x.d.p)) continue;
          const no = escribir(x.m, x.d);
          if (no) { parado[x.d.p.id] = true; e.espera = 'No pude anotar el pago de ' + quienPago(x.m) + ': ' + no; continue; }
          hechos++;
        }
        await avisarle(x.m, x.d.p, 'solo');
      }
      const q = porAnotar().find(x => x.d.como === 'espera'); if (q) e.espera = e.espera || q.d.porque;
    } catch (err) { /* se cayó la red a mitad: la seña ya está en el crédito, y la próxima vuelta solo avisa */ }
    e.anotando = false;
    return hechos;
  }
  /** El registro, con las funciones de crm.html. '' si quedó en el disco; si no, la razón. */
  function escribir(m, d) {
    const op = { callado: true, fecha: d.f, id: 'tp-' + m.referencia, marca: marcaDe(m, d.f) };
    const quedo = d.que === 'total' ? C.pagarTotal(d.p.id, { montoRecibido: montoDe(m) }, op)
      : d.que === 'cuota' ? C.cobrarCuota(d.p, d.f, op)
      : d.que === 'todo' ? C.pagarTodo(d.p.id, d.f, op)
      : d.que === 'abono' ? C.abonar(d.p, d.ab, op) : false;
    return quedo === true ? '' : op.porque || 'la cuenta no cuadró.';
  }
  /** Los envíos que TumiPay ya confirmó quedan escritos en su crédito. */
  function anotarEnvios() {
    const l = E.movs.filter(m => m.tipo === 'desembolso' && m.origen === 'crm' && m.estado === 'aprobado').map(m => ({ m, x: creditoPorId(m.credito_id) }))
      .filter(o => o.x && !o.x.desembolsoTumipay && !porQueEspera(o.x));
    if (!l.length) return;
    l.forEach(o => ponerEnvio(o.x, o.m));
    C.guardar(); C.repintar();
  }
  function ponerEnvio(x, m) {
    x.desembolsoTumipay = { ref: m.referencia, ticket: m.ticket || null, monto: montoDe(m), fecha: m.pagado_dia || C.hoy(), pagado_en: m.pagado_en || null, destino: m.destino || null };
    delete x.desembolsoAMano;
  }

  /* =========================================================================
   * LO QUE JOAN DECIDE
   * ======================================================================= */
  const pagoPorId = id => E.movs.find(m => Number(m.id) === Number(id));
  /* Lo escrito en un crédito: si cambió mientras el cuadro estuvo abierto, algo se registró. */
  const huella = p => JSON.stringify([p.pagado, p.cicloActual, lista(p.abonosCapital).length, lista(p.prorrogas).length, C.puente.cuotasPlan(p).map(c => !!c.pagado)]);
  const pagoYCredito = (id, cual) => { const m = pagoPorId(id), p = creditoPorId(cual); return m && p ? { m, p } : null; };

  async function registrarlo(id, cual) {
    const o = pagoYCredito(id, cual); if (!o) return;
    const t = await conClave('tumipay_tomar', { p_id: o.m.id, p_aparato: APARATO }).catch(() => null);
    if (!t || !t.ok) {
      return C.avisar(!t ? 'No hubo conexión con la nube. Vuelve a intentarlo.' : t.motivo === 'ya_anotado' ? 'Ese pago ya quedó anotado.'
        : 'Otro computador, u otra pestaña, lo está anotando en este momento.');
    }
    const d = (porAnotar().find(x => x.m.id === o.m.id) || { d: {} }).d, f = d.f || o.m.pagado_dia || C.hoy();
    C.abrirCobro(o.p.id, f, montoDe(o.m));
    enCurso = { m: o.m, id: o.p.id, f, antes: huella(o.p) };
  }
  /** Se cerró un cuadro cualquiera del CRM. */
  function alCerrar() {
    if (!C) return;
    if (V) { const p = C.el('tpPin'); if (p) p.value = ''; }
    V = null; pintar();
    const x = enCurso; enCurso = null;
    const p = x && creditoPorId(x.id);
    if (!p || huella(p) === x.antes || C.sinGuardar()) return;
    ponerSena(p, x.m, x.f); avisarle(x.m, p, 'joan').then(() => { pintar(); C.pintarNumeros(); });
  }
  function ponerSena(p, m, f) {
    if (esRespaldado(p) || yaLoTiene(p, m)) return;
    p.pagosTumipay = lista(p.pagosTumipay).concat(marcaDe(m, f || m.pagado_dia)); C.guardar();
  }
  async function yaEstaba(id, cual) {
    const o = pagoYCredito(id, cual); if (!o) return;
    if (!C.preguntar('¿Este pago de ' + C.COP(montoDe(o.m)) + ' ya lo tenías anotado en el crédito ' + codigoDe(o.p) + '?\n\nNo cambio ninguna cuenta: solo dejo de preguntarte por él.')) return;
    ponerSena(o.p, o.m); await marcar(o.m, o.p, 'joan');
  }
  async function aparte(id) {
    const m = pagoPorId(id); if (!m) return;
    if (C.preguntar('Este pago de ' + C.COP(montoDe(m)) + ' no se anota en ningún crédito (por ejemplo, te pagaron otra cosa).\n\n¿Seguro?')) await marcar(m, null, 'aparte');
  }
  async function deshacer(id) { const m = pagoPorId(id); if (m) await marcar(m, null, null); }
  async function marcar(m, p, como) {
    if (!await avisarle(m, p, como)) C.avisar('No quedó guardado en la nube. Vuelve a intentarlo.');
    pintar(); C.pintarNumeros();
  }

  /* =========================================================================
   * ENVIAR LA PLATA
   * ======================================================================= */
  const enviosDe = id => E.movs.filter(m => m.tipo === 'desembolso' && m.credito_id === id);
  const salioMal = m => m.estado === 'rechazado' || m.estado === 'error' || m.estado === 'vencido';
  const vivoDe = id => enviosDe(id).find(m => !salioMal(m)) || null;
  const conDuda = m => !!m && !salioMal(m) && /No supimos/.test(texto(m.detalle));
  /* Sin un solo pago: si ya pagó algo, la plata hace rato que le llegó. */
  const sinEstrenar = x => !x.pagado && !lista(x.prorrogas).length && !lista(x.abonosCapital).length && !lista(x.pagosTumipay).length &&
    !(esRespaldado(x) ? x.cuotas : C.puente.cuotasPlan(x)).some(c => c && c.pagado);
  const haceDias = dia => Math.round((Date.parse(C.hoy()) - Date.parse(texto(dia).slice(0, 10))) / 86400e3);

  /** ¿Se le puede ofrecer a Joan enviar la plata de este crédito por aquí?
   *  `recien`: para abrir el cuadro SOLO, al registrarlo. Si la fecha que puso Joan ya
   *  pasó, está pasando a limpio un crédito que ya giró: no se le ofrece girarlo. */
  function puedeEnviar(id, recien) {
    if (!C || C.mirando() || !C.cuentas || E.estado !== 'ok' || !E.fn || !E.fn.ok || E.fn.problema) return false;
    const x = creditoPorId(id); if (!x || x.desembolsoTumipay || !sinEstrenar(x)) return false;
    if (!(haceDias(x.fechaDesembolso || x.fechaCreacion) < (recien ? 1 : DIAS_PARA_ENVIAR))) return false;
    /* Con las llaves de prueba no sale plata: solo para el cliente de prueba. */
    return E.fn.ambiente === 'real' || esLab(socioDe(x));
  }

  const CORREO = /^[^@\s]{1,64}@[^@\s]+\.[A-Za-z]{2,}$/, CELULAR = /^3\d{9}$/;
  const TIPO_DOC = { 'Cédula de extranjería': 'CE', 'Pasaporte': 'PPN' };
  const correoDe = s => texto(s.email || (s.vinculacion && s.vinculacion.correo)).trim().toLowerCase();

  function destinosDe(x, s) {
    const l = [], vistos = {};
    function pon(d, de) {
      const r = d ? C.cuentas.revisarDestino(Object.assign({}, d, { es_mia: true })) : { ok: false }; if (!r.ok) return;
      const k = C.cuentas.describirDestino(r.destino, true);
      if (!vistos[k]) { vistos[k] = true; l.push({ d: r.destino, de, k }); }
    }
    pon(x.consignarA, 'La del crédito');
    if (s.llaveBreb) pon({ medio: 'breb', llave: s.llaveBreb }, 'La llave de su ficha');
    if (s.nequi) pon({ medio: 'nequi', numero: s.nequi }, 'El Nequi de su ficha');
    if (s.daviplata) pon({ medio: 'daviplata', numero: s.daviplata }, 'El Daviplata de su ficha');
    if (s.bancoNumero) pon({ medio: 'banco', banco: s.banco, banco_codigo: s.bancoCodigo, banco_tipo: s.bancoTipo, numero: s.bancoNumero }, 'El banco de su ficha');
    return l;
  }

  /** `nota`: lo que el aviso del registro le habría dicho a Joan («su app todavía no lo muestra»). */
  function abrirEnvio(id, nota) {
    const x = creditoPorId(id), s = x && socioDe(x); if (!x) return;
    if (!s) return C.avisar('Este crédito no tiene ficha de cliente.');
    const v = V = { id, nota: texto(nota).trim(), m: vivoDe(id), destinos: destinosDe(x, s), cual: 0, otra: 'breb', escrito: {}, cotejo: null, acepto: false, error: '', n: 0, desde: ahora() };
    v.paso = v.m ? 'seguir' : 'llenar';
    if (!v.destinos.length) { v.cual = 'otra'; v.lista = true; }
    pintarEnvio();
    if (v.m) return seguir();
    if (ahora() - E.fnEn > CADA_MS) alDia().then(() => { if (V === v) pintarCotejo(); });      // el saldo, fresco
    return cotejar();
  }
  function destinoElegido() {
    V.malDestino = '';
    if (V.cual !== 'otra') return (V.destinos[V.cual] || {}).d || null;
    const n = valor('tpNumero'), r = C.cuentas.revisarDestino({ medio: V.otra, llave: n, numero: n, banco_codigo: valor('tpBanco'), banco_tipo: valor('tpTipo') || 'Ahorros', es_mia: true });
    if (!r.ok && n) V.malDestino = r.motivo;
    return r.ok ? r.destino : null;
  }
  const cedulaDe = s => digitos(s.cedula) || digitos(valor('tpCedula'));
  const deQuien = (d, doc) => JSON.stringify([d, doc]);

  async function cotejar() {
    const v = V; if (!v || v.paso !== 'llenar') return;
    const d = destinoElegido(), doc = cedulaDe(socioDe(creditoPorId(v.id))), n = ++v.n;
    v.acepto = false; v.error = ''; v.cotejo = null;
    if (!d || doc.length < 4) return pintarCotejo();
    v.cotejo = { mirando: true }; pintarCotejo();
    const r = await pieza('crm_cotejar', { destino: d, documento: doc });
    if (V !== v || v.n !== n || v.paso !== 'llenar') return;      // eligió otra, o cerró el cuadro
    v.cotejo = r; v.cotejado = deQuien(d, doc);
    if (!r.ok && !v.lista) { v.lista = true; pintarEnvio(); } else pintarCotejo();
  }
  function elegir(i) { if (!V) return; V.cual = i === 'otra' ? 'otra' : Number(i); pintarEnvio(); return cotejar(); }
  function otroMedio(m) { if (!V) return; V.otra = m; pintarEnvio(); return cotejar(); }
  function cambiar() { if (V) { V.lista = true; pintarEnvio(); } }
  function aceptar(si) { if (V) { V.acepto = !!si; pintarBoton(); } }

  const saldo = () => E.fn && E.fn.ok && texto(E.fn.saldo) !== '' ? Number(E.fn.saldo) : null;
  const noAlcanza = x => saldo() !== null && saldo() < Number(x.capital);
  /** Lo que falta para poder enviar. '' es que nada. */
  function faltaParaEnviar() {
    const x = creditoPorId(V.id), s = socioDe(x), c = V.cotejo, d = destinoElegido();
    if (C.sinGuardar() || C.otraPestana()) return 'Recarga la página antes de enviar';
    if (noAlcanza(x)) return 'No alcanza el saldo en TumiPay';
    if (cedulaDe(s).length < 4) return 'Falta la cédula';
    if (!CELULAR.test(celularDe(s)) && !CELULAR.test(digitos(valor('tpCelular')).slice(-10))) return 'Falta el celular';
    if (!CORREO.test(correoDe(s)) && !CORREO.test(valor('tpCorreo'))) return 'Falta el correo';
    if (!d) return 'Falta la cuenta a la que va';
    if (!c || c.mirando || V.cotejado !== deQuien(d, cedulaDe(s))) return 'Mirando de quién es la cuenta…';
    if (!c.ok) return 'A esa cuenta no se puede enviar';
    if (c.coincide !== true && !V.acepto) return 'Comprueba de quién es y marca la casilla';
    if (E.ajustes && !E.ajustes.tiene_pin) return 'Primero crea tu PIN de envíos';
    return /^\d{6,12}$/.test(valor('tpPin')) ? '' : 'Escribe tu PIN';
  }

  async function enviar() {
    const v = V; if (!v || v.paso !== 'llenar' || faltaParaEnviar()) return;
    const x = creditoPorId(v.id), s = socioDe(x), d = destinoElegido(), pin = valor('tpPin');
    /* Lo que faltaba en la ficha se queda en la ficha: la próxima vez ya está. */
    let cambio = false;
    if (!digitos(s.cedula)) { s.cedula = cedulaDe(s); cambio = true; }
    if (!CORREO.test(correoDe(s))) { s.email = valor('tpCorreo').toLowerCase(); cambio = true; }
    if (!CELULAR.test(celularDe(s))) { s.telefono = digitos(valor('tpCelular')).slice(-10); s.whatsappIgual = true; cambio = true; }
    if (v.cual === 'otra') { x.consignarA = d; cambio = true; }
    if (cambio && !C.guardar()) return C.avisar('No pude guardar los datos en este computador, así que no envié nada. Recarga la página y vuelve a intentarlo.');
    Object.assign(v, { paso: 'enviando', desde: ahora(), viejos: enviosDe(x.id).map(m => m.referencia) }); pintarEnvio();

    const r = await pieza('crm_enviar', { pin, sin_cotejar: v.acepto === true, datos: {
      credito_id: x.id, credito: codigoDe(x), monto: Math.round(Number(x.capital)), nombre: s.nombre, documento: digitos(s.cedula),
      tipo_doc: TIPO_DOC[s.vinculacion && s.vinculacion.tipo_doc] || 'CC', celular: celularDe(s), correo: correoDe(s), destino: d } });
    if (V !== v) return vuelta(true);                  // cerró el cuadro: sigue en la pestaña
    v.m = r.movimiento || null;
    if (r.ok || r.enElAire) {
      /* No contestó DESPUÉS de mandarle el envío: puede que sí lo haya hecho. Lo dice
         la base, que lo deja escrito antes de pedírselo a TumiPay. */
      v.paso = 'seguir'; v.ya = !!r.ya; v.duda = !!r.duda || !r.ok;
      pintarEnvio(); return seguir();
    }
    if (r.motivo === 'rechazado') { v.paso = 'no'; v.error = porQueNo(r); pintarEnvio(); return vuelta(true); }
    v.paso = 'llenar'; v.error = porQueNo(r) + ' No salió nada.';
    if (v.cual === 'otra') { v.destinos = destinosDe(x, s); v.cual = 0; }
    if (r.motivo === 'sin_cotejar') { v.cotejo = { ok: true, coincide: null, titular: r.titular }; v.acepto = false; }
    else if (/^(otra_cedula|llave_|banco)/.test(texto(r.motivo))) { v.cotejo = r; v.lista = true; }
    pintarEnvio();
  }
  /** El envío está en manos de TumiPay: se pregunta hasta saber, o hasta que Joan cierre. */
  async function seguir() {
    const v = V, pausas = [3, 4, 5, 8, 10, 15, 20, 30];
    for (let i = 0; ; i++) {
      await esperar((pausas[i] || 60) * 1000); if (V !== v) return;
      if (i % 2) await alDia();
      const bien = !E.claveMala && await traer(); if (V !== v) return;
      if (E.claveMala) { v.paso = 'perdido'; return pintarEnvio(); }
      if (!bien) continue;
      const m = enviosDe(v.id).find(y => v.m ? y.referencia === v.m.referencia : lista(v.viejos).indexOf(y.referencia) < 0) || v.m;
      if (!m && ahora() - v.desde > NO_LLEGO_MS) {
        v.paso = 'llenar'; pintarEnvio(); await cotejar(); if (V !== v) return;
        v.error = 'El pedido no alcanzó a llegar a la nube: no salió nada. Puedes intentarlo otra vez.'; return pintarCotejo();
      }
      v.m = m; if (!m) continue;
      if (m.estado === 'aprobado') {
        v.paso = 'listo';
        /* Este sí se escribe con el cuadro abierto: es el cuadro el que lo está contando. */
        v.guardado = !C.otraPestana() && !C.sinGuardar(); if (v.guardado) { ponerEnvio(creditoPorId(v.id), m); v.guardado = C.guardar(); }
        pintarEnvio(); return C.repintar();
      }
      if (salioMal(m)) { v.paso = 'no'; v.error = texto(m.detalle) || 'TumiPay no lo aceptó.'; pintarEnvio(); return C.pintarNumeros(); }
      pintarEnvio();
    }
  }
  function porQueNo(r) {
    return { pin: 'Ese no es tu PIN de envíos.', pin_bloqueado: 'Van cinco PIN malos: quedó cerrado unos 15 minutos.', pin_sin_poner: 'Todavía no has creado tu PIN de envíos.',
      tope_envio: 'Pasa el tope por envío, que es ' + C.COP(r.tope) + '.', tope_dia: 'Pasa el tope del día: es ' + C.COP(r.tope) + ' y hoy van ' + C.COP(r.van) + '.',
      datos: 'Falta ' + (r.falta || 'un dato') + ', o está mal escrito.', otra_cedula: 'Esa cuenta está a nombre de otra cédula.', llave_no_sirve: 'Esa llave Bre-B no existe o está apagada.',
      llave_sin_comprobar: 'TumiPay no contestó de quién es la llave.', banco: 'TumiPay no le envía a ese banco. Pídele una llave Bre-B a su nombre.',
      sin_cotejar: 'TumiPay no dice de quién es la cuenta: compruébalo tú y marca la casilla.', sin_llaves: 'Faltan llaves de TumiPay en tu nube. Pídele a Claude que te muestre dónde se pegan.',
      clave: 'La clave de sincronización de este computador no es la de la nube.', verify_jwt: 'Un ajuste de tu nube no deja pasar los pagos de TumiPay. Pídele a Claude que lo revise contigo.',
      sin_pieza: 'La parte de tu nube que habla con TumiPay no contesta. Pídele a Claude que la revise.', sin_red: 'No hubo conexión con la nube.', base: 'La nube no contestó a tiempo.',
      rechazado: texto(r.movimiento && r.movimiento.detalle) || 'TumiPay no lo aceptó.' }[texto(r.motivo)] || 'No se pudo.';
  }
  function aMano() { const x = V && creditoPorId(V.id); if (!x) return; porOtroLado(x.id); C.girarAMano(x.id); }
  function porOtroLado(id) {
    const x = creditoPorId(id); if (!x) return;
    x.desembolsoAMano = C.hoy(); C.guardar(); C.cerrarModal(); C.repintar(); pintar();
  }
  function darBienvenida() { const x = V && creditoPorId(V.id); if (!x) return; C.cerrarModal(); C.bienvenida(x.id); }

  /* =========================================================================
   * LO QUE SE VE
   * ======================================================================= */
  const alerta = (clase, html) => '<div class="alerta ' + clase + '">' + html + '</div>';
  const fila = (k, v) => '<div class="info-row"><span class="k">' + k + '</span><span class="vv">' + v + '</span></div>';
  const gris = t => '<span class="muted">' + t + '</span>';
  const campo = (id, et, extra, v) => '<div class="field" style="margin-top:12px"><label for="' + id + '">' + et + '</label><input id="' + id + '" ' + extra + (v ? ' value="' + esc(v) + '"' : '') + '></div>';
  const boton = (clase, accion, t, extra) => '<button class="btn ' + clase + '" onclick="TumiPayCRM.' + accion + '"' + (extra || '') + '>' + t + '</button>';
  const enlace = (accion, t) => '<a href="#" onclick="TumiPayCRM.' + accion + ';return false">' + t + '</a>';
  const ANCHO = ' style="width:100%;justify-content:center;margin-top:10px"', DE_UNA = ' style="white-space:nowrap"';
  const enPalabras = (d, todo) => d && C.cuentas ? esc(C.cuentas.describirDestino(d, todo)) : '—';

  /* ------------------------------------------------- el cuadro de enviar */
  function pintarEnvio() {
    const v = V, x = v && creditoPorId(v.id); if (!x) return;
    const s = socioDe(x), n = esc(corto(s.nombre)), monto = C.COP(x.capital), nota = v.nota ? alerta('info', esc(v.nota)) : '';
    const mostrar = h => { C.abrirModal('Desembolsar por TumiPay', (E.fn && E.fn.ok && E.fn.ambiente !== 'real' ? alerta('warn', '<b>PRUEBAS: aquí no se mueve plata de verdad.</b>') : '') + h); };
    const dice = (clase, h) => '<div role="status">' + alerta(clase, h) + '</div>';
    if (v.paso === 'enviando') return mostrar(dice('info', '<b>Enviando ' + monto + ' a ' + n + '…</b><br>No cierres el CRM.'));
    if (v.paso === 'seguir') return mostrar((v.duda || conDuda(v.m)
      ? dice('warn', '<b>⏳ No supe si alcanzó a salir.</b><br><b>No la envíes por otro lado.</b> Le sigo preguntando a TumiPay, y aquí te digo si salió o no.')
      : dice('info', '<b>⏳ ' + (v.ya ? 'Ese envío ya estaba pedido' : 'Enviado') + ', esperando a TumiPay.</b><br>Pasa a «Desembolsado» solo cuando TumiPay lo confirme.')) +
      (v.m ? datosDelEnvio(v.m) : '') + '<p class="muted" style="margin:12px 0 0">Puedes cerrar este cuadro: queda en 💳 TumiPay, y ahí te dice cómo terminó.</p>');
    if (v.paso === 'perdido') return mostrar(dice('mal', '<b>No pude saber cómo terminó.</b> La clave de sincronización de este computador dejó de servir. Mira en la página de TumiPay si salió, antes de enviarla otra vez.'));
    if (v.paso === 'listo') return mostrar(dice('ok', '<b>✓ Desembolsado.</b> TumiPay confirmó los ' + monto + ' a ' + n + '.') + datosDelEnvio(v.m) + nota +
      (v.guardado ? '' : alerta('warn', 'La plata sí salió, pero otra pestaña del CRM guardó algo y no pude escribirlo en el crédito. Recarga la página y se escribe solo.')) +
      (esRespaldado(x) ? '' : boton('btn-wa', 'darBienvenida()', '💬 Mandarle la bienvenida por WhatsApp', ANCHO)));
    if (v.paso === 'no') return mostrar(dice('mal', '<b>La plata NO salió.</b><br>' + esc(v.error)) + (v.m ? datosDelEnvio(v.m) : '') +
      boton('btn-rojo', 'abrirEnvio(\'' + idBueno(x.id) + '\')', 'Intentar otra vez', ANCHO) + boton('btn-ghost btn-sm', 'aMano()', 'La envío yo por otro lado', ANCHO));

    /* Lo escrito se conserva al repintar. Solo lo de ESTE cuadro: al cerrar uno, sus
       campos siguen en la página, y la cédula de uno no puede pasar a la ficha de otro. */
    if (v.abierto) ['tpCedula', 'tpCelular', 'tpCorreo', 'tpNumero', 'tpBanco', 'tpTipo'].forEach(id => { v.escrito[id] = valor(id) || v.escrito[id]; });
    v.abierto = true;
    const w = v.escrito, o = v.destinos[v.cual], cel = celularDe(s), cor = correoDe(s), ini = texto(s.nombre).trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0)).join('').toUpperCase();
    const ultimo = E.movs.find(m => m.tipo === 'desembolso' && m.estado === 'aprobado' && costoDe(m) !== null); v.costo = ultimo ? costoDe(ultimo) : null;
    mostrar(nota + '<div style="display:flex;align-items:center;gap:12px;margin:0 0 12px"><div aria-hidden="true" style="flex:none;width:40px;height:40px;border-radius:50%;background:var(--papel-2);display:flex;align-items:center;justify-content:center;font-weight:700">' + esc(ini) + '</div>' +
        '<div><b>' + esc(s.nombre) + '</b><div class="muted">' + esc([s.cedula && 'CC ' + s.cedula, cel, cor].filter(Boolean).join(' · ')) + '</div></div></div>' +
      (x.desembolsoAMano ? alerta('warn', '<b>Ojo:</b> el ' + esc(C.fecha(x.desembolsoAMano)) + ' dijiste que esta plata la enviabas tú por otro lado. Si ya salió, esto la manda <b>otra vez</b>.') : '') +
      fila('Crédito', esc(codigoDe(x)) + ' ' + gris('· del ' + esc(C.fecha(x.fechaDesembolso)))) +
      (v.lista ? '' : fila(o.de === 'La del crédito' ? 'Destino que dio al aceptar' : 'Destino ' + gris('(' + esc(o.de.charAt(0).toLowerCase() + o.de.slice(1)) + ')'), '<b>' + esc(o.k) + '</b> ' + enlace('cambiar()', 'Cambiar'))) +
      fila('Monto', '<b>' + monto + '</b>') +
      fila('Costo de TumiPay ' + gris('(lo pagas tú)'), v.costo !== null ? C.COP(v.costo) + ' ' + gris('en el último envío') : gris('lo dice cuando sale')) +
      '<div id="tpSaldo"></div>' +
      (digitos(s.cedula) ? '' : campo('tpCedula', 'Cédula de ' + n + ' ' + gris('(queda en su ficha)'), 'inputmode="numeric" onchange="TumiPayCRM.cotejar()"', w.tpCedula)) +
      (CELULAR.test(cel) ? '' : campo('tpCelular', 'Celular de ' + n + ' ' + gris('(queda en su ficha)'), 'inputmode="numeric" oninput="TumiPayCRM.pintarBoton()"', w.tpCelular)) +
      (CORREO.test(cor) ? '' : campo('tpCorreo', 'Correo de ' + n + ': TumiPay lo pide ' + gris('(queda en su ficha)'), 'type="email" oninput="TumiPayCRM.pintarBoton()"', w.tpCorreo)) +
      (v.lista ? '<div class="sub-h">¿A dónde va?</div>' + v.destinos.map((d, i) => opcion(i, '<b>' + esc(d.k) + '</b><br>' + gris(esc(d.de)))).join('') + opcion('otra', 'Otra cuenta a nombre de ' + n) + (v.cual === 'otra' ? otraCuenta(w) : '') : '') +
      '<div id="tpCotejo" role="status" style="margin-top:10px"></div>' +
      (!E.ajustes || E.ajustes.tiene_pin ? campo('tpPin', 'Tu PIN de envíos', 'type="password" inputmode="numeric" maxlength="12" autocomplete="one-time-code" oninput="TumiPayCRM.pintarBoton()"')
        : alerta('warn', 'Para enviar plata necesitas un PIN que solo sabes tú. ' + boton('btn-sm btn-negro', 'abrirPin(\'' + idBueno(x.id) + '\')', 'Crear mi PIN'))) +
      '<div id="tpMal"></div>' + boton('btn-rojo', 'enviar()', '', ' id="tpEnviar" style="width:100%;justify-content:center;opacity:.5" disabled') + boton('btn-ghost btn-sm', 'aMano()', 'La envío yo por otro lado', ANCHO) +
      '<p class="muted" style="margin:12px 0 0;font-size:12.5px">Después dice «Enviado, esperando a TumiPay», y pasa a «Desembolsado» solo cuando TumiPay lo confirma.</p>');
    pintarCotejo();
  }
  function opcion(i, html) {
    return '<label style="display:flex;gap:10px;align-items:flex-start;padding:9px 0;cursor:pointer"><input type="radio" name="tpCual" ' + (String(V.cual) === String(i) ? 'checked ' : '') +
      'onchange="TumiPayCRM.elegir(\'' + i + '\')"><span>' + html + '</span></label>';
  }
  function otraCuenta(w) {
    const o = V.otra, op = (v, t, si) => '<option value="' + esc(v) + '"' + (si === v ? ' selected' : '') + '>' + esc(t) + '</option>';
    const sel = (id, et, al, dentro) => '<div class="field"><label for="' + id + '">' + et + '</label><select id="' + id + '" onchange="TumiPayCRM.' + al + '">' + dentro + '</select></div>';
    return '<div class="two">' + sel('tpMedio', 'Qué es', 'otroMedio(this.value)', [['breb', 'Llave Bre-B'], ['nequi', 'Nequi'], ['daviplata', 'Daviplata'], ['banco', 'Cuenta de banco']].map(p => op(p[0], p[1], o)).join('')) +
      '<div class="field"><label for="tpNumero">' + (o === 'breb' ? 'La llave' : o === 'banco' ? 'El número de la cuenta' : 'El celular') + '</label><input id="tpNumero" onchange="TumiPayCRM.cotejar()"' + (w.tpNumero ? ' value="' + esc(w.tpNumero) + '"' : '') + '></div></div>' +
      (o !== 'banco' ? '' : '<div class="two">' + sel('tpBanco', 'Banco', 'cotejar()', op('', 'Elige…') + C.cuentas.bancos().filter(b => b.codigo !== 'otro').map(b => op(b.codigo, b.nombre, w.tpBanco)).join('')) +
        sel('tpTipo', 'Tipo', 'cotejar()', op('Ahorros', 'Ahorros', w.tpTipo) + op('Corriente', 'Corriente', w.tpTipo)) + '</div>');
  }
  /** Lo que cambia mientras el cuadro está abierto, sin borrar lo que Joan va escribiendo. */
  function pintarCotejo() {
    if (!V || V.paso !== 'llenar') return;
    const x = creditoPorId(V.id), n = esc(corto(socioDe(x).nombre)), poner = (id, h) => { const e = C.el(id); if (e) e.innerHTML = h; }, q = saldo();
    poner('tpSaldo', fila('Saldo en TumiPay', q === null ? gris('no lo sé ahora') : '<b>' + C.COP(q) + '</b>' + (noAlcanza(x) ? '' : ' ' + gris('→ queda ' + C.COP(q - x.capital - (V.costo || 0)) + (V.costo === null ? ' menos el costo' : '')))) +
      (noAlcanza(x) ? alerta('warn', '<b>No alcanza: faltan ' + C.COP(x.capital - q) + '.</b> Tu saldo crece con lo que los clientes te pagan por TumiPay.') : ''));
    const c = V.cotejo, t = (c && c.titular) || {}, quien = esc([t.nombre, t.documento_fin && 'cédula terminada en ' + t.documento_fin, t.banco].filter(Boolean).join(' · '));
    poner('tpCotejo', !c ? (V.malDestino ? alerta('warn', esc(V.malDestino)) : '') : c.mirando ? gris('Preguntándole a TumiPay de quién es…')
      : c.ok && c.coincide === true ? alerta('ok', '<b>✓ La cédula coincide con la del cliente.</b>' + (quien ? '<br>TumiPay dice: titular ' + quien : ''))
      : c.ok ? alerta('warn', '<b>TumiPay no dice de quién es esta cuenta.</b>' + (quien ? ' Solo esto: ' + quien + '.' : '') + ' Con una llave Bre-B casi siempre lo dice.' +
          '<label style="display:flex;gap:8px;margin-top:8px;cursor:pointer"><input type="checkbox" ' + (V.acepto ? 'checked ' : '') + 'onchange="TumiPayCRM.aceptar(this.checked)"><span>Comprobé que está a nombre de ' + n + '</span></label>')
      : c.motivo === 'otra_cedula' ? alerta('mal', '<b>Esa cuenta está a nombre de otra cédula.</b>' + (quien ? '<br>TumiPay dice: titular ' + quien + '.' : '') + '<br>No se puede enviar. Pídele a ' + n + ' otra a su nombre y anótala aquí.')
      : alerta('mal', esc(porQueNo(c)) + (/^(llave_no_sirve|banco)$/.test(texto(c.motivo)) ? '' : ' ' + enlace('cotejar()', 'Preguntar otra vez'))));
    poner('tpMal', V.error ? alerta('mal', esc(V.error)) : '');
    pintarBoton();
  }
  function pintarBoton() {
    const b = V && V.paso === 'llenar' && C.el('tpEnviar'); if (!b) return;
    const x = creditoPorId(V.id), falta = faltaParaEnviar();
    b.disabled = !!falta; if (b.style) b.style.opacity = falta ? '.5' : '';      // esta página no distingue un botón apagado
    b.textContent = falta || 'Enviar ' + C.COP(x.capital) + ' a ' + socioDe(x).nombre;
  }
  function datosDelEnvio(m) {
    const t = m.titular || {}, c = costoDe(m);
    return fila('Monto', '<b>' + C.COP(montoDe(m)) + '</b>') + (m.destino ? fila('A dónde', enPalabras(m.destino, true)) : '') + (t.nombre ? fila('Titular, según TumiPay', esc(t.nombre)) : '') +
      (c !== null ? fila('Te cobró TumiPay', C.COP(c)) : '') + fila('Referencia', '<span class="mono">' + esc(m.referencia) + '</span>');
  }

  /* ------------------------------------------------- en la ficha del crédito */
  const COMO_LOS_DE_AL_LADO = ' style="width:100%;margin-top:10px"';      // los botones de esa ficha van a la izquierda
  function enLaFicha(id) {
    const x = C && creditoPorId(id), i = idBueno(id); if (!x || !i) return '';
    const d = x.desembolsoTumipay, vivo = d || C.mirando() ? null : vivoDe(id), cuando = o => esc(o.pagado_en ? C.fechaHora(o.pagado_en) : C.fecha(o.fecha));
    const filas = (d ? fila('💸 La plata salió por TumiPay', '<b>' + C.COP(d.monto) + '</b> ' + gris('· ' + cuando(d) + (d.destino ? ' · ' + enPalabras(d.destino) : ''))) : '') +
      (x.desembolsoAMano ? fila('💸 La plata la enviaste tú', gris('por otro lado · ' + esc(C.fecha(x.desembolsoAMano)))) : '') +
      lista(x.pagosTumipay).map(p => fila('💳 Pagó por TumiPay', '<b>' + C.COP(p.monto) + '</b> ' + gris('· ' + cuando(p) + (p.medio ? ' · ' + esc(nombreMedio(p.medio)) : '')))).join('');
    return (filas ? '<div class="sub-h">TumiPay</div>' + filas : '') +
      (vivo ? boton('btn-ghost', 'abrirEnvio(\'' + i + '\')', '⏳ Envío por TumiPay sin confirmar · ver en qué va', COMO_LOS_DE_AL_LADO)
        : puedeEnviar(id) ? boton(x.desembolsoAMano ? 'btn-ghost btn-sm' : 'btn-negro', 'abrirEnvio(\'' + i + '\')', '💸 Enviarle ' + C.COP(x.capital) + ' por TumiPay', COMO_LOS_DE_AL_LADO) : '');
  }

  /* --------------------------------------------------------- lo que no espera */
  /** Los créditos cuyo último envío falló, y a los que la plata todavía no les llega. */
  function fallidos() {
    const visto = {};
    return E.movs.filter(m => m.tipo === 'desembolso' && m.origen === 'crm').sort((a, b) => b.id - a.id).filter(m => {
      const x = creditoPorId(m.credito_id), ultimo = !visto[m.credito_id]; visto[m.credito_id] = true;
      return ultimo && salioMal(m) && x && sinEstrenar(x) && !x.desembolsoTumipay && !x.desembolsoAMano;
    });
  }
  const hayQueContar = () => !!C && !C.mirando() && !!E.ajustes;
  function cuenta() {
    if (!hayQueContar()) return { n: 0, falla: false, que: '' };
    const a = porDecidir().length, b = fallidos().length;
    return { n: a + b, falla: E.estado === 'clave', que: [a && a + ' pago(s) que te toca decidir', b && b + ' envío(s) que no salieron'].filter(Boolean).join(' y ') };
  }
  function pintarAviso() {
    const caja = C && C.el('avisoTumipay'); if (!caja) return;
    if (!hayQueContar()) { caja.innerHTML = ''; return; }
    const d = porDecidir(), hoy = C.hoy(), solos = E.movs.filter(m => m.tipo === 'cobro' && m.anotado_como === 'solo' && m.pagado_dia === hoy), uno = (l, a, b) => l.length === 1 ? a : b;
    const ver = ' <a href="#" class="enlace-alerta" onclick="irA(\'tumipay\');return false">Ver</a>';
    caja.innerHTML = fallidos().map(m => alerta('mal', '<b>La plata de ' + esc(quienRecibe(m)) + ' (' + C.COP(m.monto) + ') NO salió.</b> ' + esc(m.detalle) + ver)).join('') +
      (d.length ? alerta('warn', '<b>💳 ' + uno(d, 'Llegó un pago por TumiPay y te toca decidir a dónde va:', 'Llegaron ' + d.length + ' pagos por TumiPay y te toca decidir a dónde van:') + '</b> ' +
        d.slice(0, 4).map(x => esc(quienPago(x.m)) + ' ' + C.COP(montoDe(x.m))).join(' · ') + (d.length > 4 ? ' y ' + (d.length - 4) + ' más' : '') + '.' + ver) : '') +
      (solos.length ? alerta('info', '💳 Hoy ' + uno(solos, 'entró un pago', 'entraron ' + solos.length + ' pagos') + ' por TumiPay, ' + C.COP(suma(solos, montoDe)) + ', ' + uno(solos, 'y ya quedó anotado.', 'y ya quedaron anotados.') + ver) : '');
  }

  /* --------------------------------------------------------------- la pestaña */
  function pintar() {
    const caja = C && C.vista() === 'tumipay' && C.el('tumiCuerpo'); if (!caja) return;
    const h = C.mirando() ? alerta('info', 'Los pagos de TumiPay se miran en el computador: este celular no tiene la clave con la que se preguntan.')
      : !C.lista() ? alerta('warn', 'Este computador no está conectado a la nube. Conéctalo en ⚙️ Ajustes → Compartir con mis clientes.')
      : deLaConexion() + (E.ajustes ? deLaPlata() + losAjustes() : '');
    if (h !== E.pintado) { E.pintado = h; caja.innerHTML = h; }
  }
  function deLaConexion() {
    const f = E.fn, p = [];
    if (E.estado === 'nada') return '<p class="muted">Preguntándole a la nube…</p>';
    if (E.estado === 'clave') p.push(alerta('mal', '<b>La clave de sincronización de este computador no es la de la nube.</b> Escríbela en ⚙️ Ajustes → Compartir con mis clientes.'));
    if (E.estado === 'sin_base') p.push(alerta('warn', '<b>Tu nube todavía no tiene encendidos los pagos de TumiPay.</b> Pídele a Claude que los encienda.'));
    if (E.estado === 'sin_red') p.push(alerta('warn', '<b>No pude preguntarle a la nube.</b> ' + esc(E.detalle) + (E.traidoEn ? ' Lo de abajo es de ' + esc(C.fechaHora(new Date(E.traidoEn).toISOString())) + '.' : '')));
    if (f && !f.ok && E.estado === 'ok') p.push(alerta('warn', f.motivo === 'sin_llaves' ? '<b>' + (lista(f.faltan).length === 1 ? 'Falta una llave' : 'Faltan ' + (lista(f.faltan).length || 'las') + ' llaves') + ' de TumiPay en tu nube.</b> Pídele a Claude que te muestre dónde se pegan: las pegas tú, él no las ve nunca.'
      : f.motivo === 'verify_jwt' ? '<b>Un ajuste de tu nube no deja pasar los pagos de TumiPay.</b> Pídele a Claude que lo revise contigo: mientras siga así, TumiPay tampoco puede avisar de los pagos.'
      : f.motivo === 'sin_pieza' ? '<b>La parte de tu nube que habla con TumiPay no contesta.</b> Pídele a Claude que la revise.' : esc(porQueNo(f)) + ' Le vuelvo a preguntar en unos minutos.'));
    if (f && f.ok && f.problema === 'llaves') p.push(alerta('mal', '<b>TumiPay no reconoce las llaves.</b> Revisa que las tres que pegaste en tu nube estén completas y sean del mismo ambiente (pruebas o producción).'));
    else if (f && f.ok && f.problema) p.push(alerta('warn', '<b>TumiPay no contestó.</b> Lo de abajo puede estar atrasado; le vuelvo a preguntar en unos minutos.'));
    if (f && f.ok && f.ambiente !== 'real') p.push(alerta('warn', '<b style="font-size:15px">ESTÁS EN PRUEBAS: aquí no se mueve plata de verdad.</b><br>Este aviso se quita cuando pegues las llaves de producción.'));
    if (E.espera) p.push(alerta('info', '⏳ ' + esc(E.espera)));
    return p.join('') + (E.preguntando ? '<p class="muted">Preguntándole a TumiPay…</p>' : '');
  }
  const tarjeta = (titulo, dice, dentro) => '<div class="card"><div class="card-h"><h3>' + titulo + '</h3><span class="tag">' + dice + '</span></div>' + dentro + '</div>';
  /* Una cabeza que empieza por # es de números: va a la derecha. */
  const tabla = (cabezas, filas, nada) => filas.length ? '<div style="overflow-x:auto"><table><thead><tr>' + cabezas.map(c => c.charAt(0) === '#' ? '<th class="num">' + c.slice(1) + '</th>' : '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' + filas.join('') + '</tbody></table></div>'
    : '<p class="muted" style="padding:14px 18px;margin:0">' + nada + '</p>';
  function deLaPlata() {
    const hoy = C.hoy(), cobros = E.movs.filter(m => m.tipo === 'cobro'), bien = cobros.filter(m => m.estado === 'aprobado'), envios = E.movs.filter(m => m.tipo === 'desembolso');
    const deHoy = bien.filter(m => m.pagado_dia === hoy), delMes = bien.filter(m => texto(m.pagado_dia).slice(0, 7) === hoy.slice(0, 7)), sinDecir = deHoy.filter(m => costoDe(m) === null).length;
    const kpi = (et, n, x, c) => '<div class="kpi ' + (c || '') + '"><div class="et">' + et + '</div><div class="nm">' + n + '</div><div class="x">' + x + '</div></div>', pagos = l => l.length + ' pago' + (l.length === 1 ? '' : 's');
    const faltan = porAnotar(), tu = faltan.filter(x => x.d.como === 'tu'), como = {}; faltan.forEach(x => { como[x.m.id] = x.d; });
    /* Los que pidió y no pagó se van a los dos días: a la semana serían ruido. */
    const vistos = cobros.filter(m => m.estado === 'aprobado' || ahora() - Date.parse(m.creado_en) < 2 * 86400e3);
    return '<div class="kpis2">' + kpi('💰 Saldo en TumiPay', saldo() === null ? '—' : C.COP(saldo()), 'de aquí salen tus envíos') +
        kpi('📥 Recibido hoy', C.COP(suma(deHoy, montoDe)), pagos(deHoy), 'gan') +
        kpi('🧾 Te cobró TumiPay hoy', C.COP(suma(deHoy, costoDe)), sinDecir ? 'falta que diga el de ' + sinDecir : 'lo dice TumiPay, pago por pago') +
        kpi('📆 TumiPay en el mes', C.COP(suma(delMes, montoDe)), pagos(delMes) + ' · te cobró ' + C.COP(suma(delMes, costoDe))) + '</div>' +
      (tu.length ? tarjeta('👉 Decides tú', 'Llegaron, pero la cuenta no da exacta o no se sabe de qué son', '<div style="padding:0 18px 8px">' + tu.map(paraDecidir).join('') + '</div>') : '') +
      tarjeta('💳 Pagos que llegaron por TumiPay', 'Se anotan solos en cada crédito, con la fecha en que el cliente pagó',
        tabla(['Cuándo', 'Cliente', 'Crédito', '#Pagó', 'Medio', '#TumiPay te cobró', '#Te queda', 'Estado', ''], vistos.slice(0, 80).map(m => filaPago(m, como[m.id] || {})), 'Todavía no ha llegado ninguno.')) +
      tarjeta('💸 Plata que enviaste', 'La envías tú, una por una, con tu PIN',
        tabla(['Cuándo', 'Cliente', 'Crédito', '#Monto', 'A dónde', '#TumiPay te cobró', 'Estado', ''], envios.slice(0, 40).map(filaEnvio), 'Todavía no has enviado nada por aquí. Al registrar un crédito se abre solo el cuadro de enviar la plata.'));
  }
  const verElCredito = x => x && idBueno(x.id) ? boton('btn-ghost btn-sm', 'verCredito(\'' + idBueno(x.id) + '\')', 'Ver crédito', DE_UNA) : '';
  const celda = (v, num) => '<td' + (num ? ' class="num"' : '') + '>' + v + '</td>', oRaya = c => c === null ? '—' : C.COP(c);
  function filaPago(m, d) {
    const pago = m.estado === 'aprobado', c = pago ? costoDe(m) : null, p = creditoDelPago(m) || lista(C.db().prestamos).find(x => m.anotado_credito && C.codCredito(x) === m.anotado_credito);
    const que = m.que === 'todo' ? 'todo' : m.que === 'cuota' && m.cuota ? 'cuota ' + Number(m.cuota) : m.que === 'abono' ? 'abono' : '';
    const est = !pago ? (m.estado === 'vencido' ? 'No pagó: se venció' : m.estado === 'error' ? '✕ No se pudo abrir el pago' : m.estado === 'rechazado' ? '✕ No pasó'
        : '⏳ ' + (m.medio === 'BREB' ? 'Pidió la llave, no ha pagado' : m.medio === 'EFECTY' ? 'Pidió el código, no ha pagado' : 'Empezó el pago, no ha terminado'))
      : m.anotado_en ? { solo: '✓ Anotado', joan: '✓ Lo anotaste tú', antes: 'De antes de conectar' }[m.anotado_como] || 'No va a ningún crédito · ' + enlace('deshacer(' + Number(m.id) + ')', 'Deshacer')
      : d.como === 'tu' ? '👉 Decides tú' : d.como === 'prueba' ? 'De prueba: no se anota' : d.como === 'espera' ? '⏳ Espera a otro computador' : '⏳ Anotándolo';
    return '<tr>' + celda(esc(C.fechaHora(m.pagado_en || m.creado_en))) + celda(esc(quienPago(m))) + celda('<span' + DE_UNA + '>' + esc(m.credito || m.anotado_credito || '—') + '</span>' + (que ? '<div class="muted">' + que + '</div>' : '')) +
      celda('<b>' + C.COP(montoDe(m)) + '</b>', 1) + celda(esc(nombreMedio(m.medio))) + celda(oRaya(c), 1) + celda(c === null ? '—' : C.COP(montoDe(m) - c), 1) + celda(est) + celda(verElCredito(p)) + '</tr>';
  }
  function filaEnvio(m) {
    const x = creditoPorId(m.credito_id), id = x && idBueno(x.id), mal = salioMal(m), abierto = mal && fallidos().indexOf(m) >= 0;
    const est = m.estado === 'aprobado' ? '✓ Desembolsado' : mal ? '<b style="color:var(--rojo)">✕ NO salió</b><div class="muted">' + esc(m.detalle) + '</div>'
      : conDuda(m) ? '<b style="color:var(--ambar)">⏳ No se sabe si salió</b><div class="muted">No la envíes por otro lado.</div>' : '⏳ Enviado, esperando a TumiPay';
    return '<tr>' + celda(esc(C.fechaHora(m.pagado_en || m.creado_en))) + celda(esc(quienRecibe(m))) + celda(m.credito ? '<span' + DE_UNA + '>' + esc(m.credito) + '</span>' : m.origen === 'hub' ? 'Desde la página de TumiPay' : '—') + celda('<b>' + C.COP(montoDe(m)) + '</b>', 1) +
      celda(enPalabras(m.destino, true)) + celda(oRaya(costoDe(m)), 1) + celda(est) + celda(abierto && id ? (puedeEnviar(id) ? boton('btn-rojo btn-sm', 'abrirEnvio(\'' + id + '\')', 'Intentar otra vez') + ' ' : '') +
        boton('btn-ghost btn-sm', 'porOtroLado(\'' + id + '\')', 'Ya la envié por otro lado') : verElCredito(x)) + '</tr>';
  }
  function paraDecidir(o) {
    const m = o.m, s = socioDelPago(m), suyo = o.d.p, abiertos = suyo && !suyo.pagado ? [suyo] : abiertosDe(s), varios = abiertos.length > 1 || !m.credito;
    const b = (fn, p, t, c) => boton('btn-sm ' + c, fn + '(' + Number(m.id) + ',\'' + idBueno(p.id) + '\')', t);
    return '<div style="padding:14px 0;border-bottom:1px solid var(--linea-2)"><b>' + esc(quienPago(m)) + '</b> pagó <b>' + C.COP(montoDe(m)) + '</b> por ' + esc(nombreMedio(m.medio)) + ' ' + gris('· ' + esc(C.fechaHora(m.pagado_en)) + (m.credito ? ' · ' + esc(m.credito) : '')) +
      '<div style="margin:4px 0 10px">' + esc(o.d.porque) + (m.origen !== 'app' && !s ? ' No encontré a nadie con esa cédula en tu cartera.' : '') + '</div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
      (suyo && suyo.pagado ? b('yaEstaba', suyo, 'Sí, es ese', 'btn-negro') : '') +
      abiertos.filter(p => idBueno(p.id)).map(p => { const en = varios ? ' en ' + esc(C.codCredito(p)) : ''; return b('registrarlo', p, 'Registrarlo' + en, 'btn-rojo') + b('yaEstaba', p, 'Ya lo anoté' + en, 'btn-ghost'); }).join('') +
      boton('btn-sm btn-ghost', 'aparte(' + Number(m.id) + ')', 'No va a ningún crédito') + '</div></div>';
  }
  function losAjustes() {
    const a = E.ajustes, real = a.ambiente === 'real', apagados = lista(a.apagados), pagados = E.movs.filter(m => m.tipo === 'cobro' && m.estado === 'aprobado' && costoDe(m) !== null);
    const quien = (v, t, x, no) => '<label style="display:flex;gap:10px;padding:8px 0;' + (no ? 'opacity:.55' : 'cursor:pointer') + '"><input type="radio" name="tpQuien" ' + (a.quien === v ? 'checked ' : '') + (no ? 'disabled ' : '') +
      'onchange="TumiPayCRM.configurarBoton({quien:\'' + v + '\'})"><span><b>' + t + '</b><br>' + gris(x) + '</span></label>';
    const medio = m => { const l = pagados.filter(x => x.medio === m);
      return '<label style="display:flex;gap:10px;padding:6px 0;cursor:pointer"><input type="checkbox" ' + (apagados.indexOf(m) < 0 ? 'checked ' : '') + 'onchange="TumiPayCRM.prenderMedio(\'' + m + '\',this.checked)"><span>' + nombreMedio(m) +
        (l.length ? ' ' + gris('· te ha costado ' + C.COP(suma(l, costoDe) / l.length) + ' por pago') : '') + '</span></label>'; };
    return tarjeta('📱 El botón «Pagar ahora» en la app', 'Quién lo ve y con qué puede pagar', '<div style="padding:8px 18px 14px">' +
        quien('nadie', 'Nadie', 'La app queda como hoy: te pagan por fuera y tú lo anotas.') + quien('prueba', 'Solo el cliente de prueba', 'Para verlo funcionar sin que lo vea nadie más.') +
        quien('todos', 'Todos mis clientes', real ? 'Sale debajo de lo que deben, con el valor del día.' : 'Se puede cuando pegues las llaves de producción: con las de prueba, la plata no te llegaría.', !real) +
        '<div class="sub-h">Con qué pueden pagar</div>' + ['BREB', 'PSE', 'EFECTY', 'CARD'].map(medio).join('') + '</div>') +
      tarjeta('🔐 Tu PIN de envíos', 'Sin él no sale un peso', '<div style="padding:14px 18px 16px"><p style="margin:0 0 10px">' +
        (a.tiene_pin ? 'Ya lo creaste. Se te pide cada vez que envías plata.' : 'Todavía no lo has creado. Son de 6 a 12 números, distintos del PIN con el que abres el CRM.') + '</p>' + boton(a.tiene_pin ? 'btn-ghost' : 'btn-rojo', 'abrirPin()', a.tiene_pin ? 'Cambiarlo' : 'Crear mi PIN') +
        '<p class="muted" style="margin:12px 0 0">Topes: ' + C.COP(a.tope_envio) + ' por envío y ' + C.COP(a.tope_dia) + ' por día. Desde aquí no se suben, a propósito: quien entre a tu computador tampoco puede.</p></div>');
  }
  async function configurarBoton(cambios) {
    const r = await conClave('tumipay_configurar', { p_cambios: cambios }).catch(() => null);
    if (!r || !r.ok) C.avisar(r && r.motivo === 'en_pruebas' ? 'Con las llaves de prueba no se le puede mostrar a todos.' : r && r.motivo === 'sin_medios' ? 'Tiene que quedar al menos una forma de pagar.' : 'No quedó guardado. Vuelve a intentarlo.');
    await traer(); E.pintado = ''; pintar();        // lo que Joan marcó vuelve a lo que dice la base
  }
  function prenderMedio(m, si) { return configurarBoton({ apagados: lista(E.ajustes.apagados).filter(x => x !== m).concat(si ? [] : [m]) }); }

  /* ------------------------------------------------------------------- el PIN */
  const CAMPOS_PIN = ['tpPinViejo', 'tpPinNuevo', 'tpPinOtra'];
  function abrirPin(vuelveA) {
    volver = vuelveA ? { id: vuelveA, nota: V && V.nota } : null; V = null;
    const tiene = E.ajustes && E.ajustes.tiene_pin, c = (i, t) => campo(CAMPOS_PIN[i], t, 'type="password" inputmode="numeric" maxlength="12" autocomplete="one-time-code"');
    C.abrirModal(tiene ? 'Cambiar tu PIN de envíos' : 'Crear tu PIN de envíos', '<p style="margin:0">De 6 a 12 números. Se te pide cada vez que envías plata, y no queda guardado en este computador.</p>' +
      (tiene ? c(0, 'El de ahora') : '') + c(1, 'El nuevo') + c(2, 'Otra vez') + '<div id="tpPinMal" role="alert"></div>' + boton('btn-rojo', 'guardarPin()', 'Guardar', ANCHO));
  }
  async function guardarPin() {
    const n = valor('tpPinNuevo'), a = volver, mal = t => { const e = C.el('tpPinMal'); if (e) e.innerHTML = alerta('mal', esc(t)); };
    if (!/^\d{6,12}$/.test(n)) return mal('Son de 6 a 12 números.');
    if (n !== valor('tpPinOtra')) return mal('Las dos veces no quedaron iguales.');
    const r = await conClave('tumipay_poner_pin', { p_nuevo: n, p_viejo: valor('tpPinViejo') || null }).catch(() => null);
    if (!r) return mal('No hubo conexión con la nube. No cambió nada.');
    if (!r.ok) return mal({ facil: 'Ese es de los primeros que alguien probaría. Pon otro.', corto: 'Son de 6 a 12 números.', pin: 'El de ahora no es ese.', pin_bloqueado: 'Van cinco intentos malos: espera unos 15 minutos.' }[r.motivo] || 'No quedó guardado.');
    CAMPOS_PIN.forEach(id => { const e = C.el(id); if (e) e.value = ''; });
    await traer(); C.cerrarModal(); volver = null;
    if (a) return abrirEnvio(a.id, a.nota);
    C.avisar('Listo: ese es tu PIN de envíos. No se puede leer en ninguna parte; si lo olvidas, se borra y creas otro.');
  }

  /* =========================================================================
   * ARRANCAR
   * ======================================================================= */
  function configurar(prestado) {
    const primera = !C; C = prestado; E = nuevo(); V = null; enCurso = null;
    if (C.mirando()) return Promise.resolve();
    if (primera) C.cada(() => { vuelta(); }, CADA_MS);
    return vuelta();
  }
  function conexionCambio() { if (!C) return; E = nuevo(); return vuelta(true); }
  function abrir() { if (!C) return; E.pintado = ''; pintar(); return vuelta(ahora() - E.fnEn > CADA_MS); }
  async function actualizar() {
    if (!C) return;
    E.claveMala = false; E.preguntando = true; pintar();
    await vuelta(true);
    E.preguntando = false; pintar();
  }

  const api = { configurar, conexionCambio, abrir, actualizar, vuelta, cuenta, pintarAviso, enLaFicha, alCerrar, puedeEnviar,
    abrirEnvio, cambiar, elegir, otroMedio, cotejar, aceptar, pintarBoton, enviar, aMano, porOtroLado, darBienvenida,
    registrarlo, yaEstaba, aparte, deshacer, configurarBoton, prenderMedio, abrirPin, guardarPin, verCredito: id => C.verCredito(id),
    esperar: null, porAnotar, estado: () => E, cuadro: () => V };      // estas cuatro, para las pruebas
  return api;
});
