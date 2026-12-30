/* ============================================================================
 * 🧠 QUÉ LE DIGO — LA PANTALLA DE LA COBRANZA — 30 de diciembre de 2026
 *
 * Joan pidió que quien cobra escoja el día de mora, el perfil y el objetivo, y que el
 * sistema sugiera el mensaje; que sepa qué se prometió y si se cumplió; y que diga qué
 * mensajes traen más pagos. Esto es lo que se ve. Los textos están en
 * cobranza-biblioteca.js y las decisiones en cobranza-cerebro.js.
 *
 * CÓMO ENTRA EN EL CRM. No reemplaza nada: «✉️ SMS», «📝 Anotar», las plantillas de
 * siempre y el envío en tanda siguen igual. Si este archivo no llega, el CRM es el de
 * antes. No saca cuentas: cuánto debe, cuánto sube mañana y en cuánto sale la prórroga se
 * lo pregunta al puente, que es quien se lo dice también a la app del cliente.
 *
 * DÓNDE QUEDA LO QUE SE HACE. En los dos libros que ya existían, que solo suman:
 *   s.gestiones ... lo que se le mandó, ahora con el nombre del mensaje, el día de mora y
 *                   el perfil que tenía ese día
 *   DB.gestiones .. lo que contestó, con `senal`, y el compromiso con `promesa`
 * «Cumplió» no se guarda en ninguna parte: se saca de los pagos, cada vez.
 *
 * Vigila: pruebas/cobranza-asistente.test.js
 * ========================================================================== */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./cobranza-biblioteca.js'), require('./cobranza-cerebro.js'));
  else raiz.CobranzaAsistente = raiz.CobranzaBiblioteca && raiz.CobranzaCerebro ? fabrica(raiz.CobranzaBiblioteca, raiz.CobranzaCerebro) : null;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B, X) {
  'use strict';

  let C = null;      // lo que presta crm.html
  let V = null;      // el cuadro abierto con un cliente
  let L = null;      // la biblioteca abierta
  let M = null;      // lo que se está midiendo

  const texto = v => v === null || v === undefined ? '' : String(v);
  const esc = v => texto(v).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const lista = v => Array.isArray(v) ? v : [];
  const objeto = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  const seguro = (fn, si) => { try { const r = fn(); return r === undefined ? si : r; } catch (e) { return si; } };
  /* Lo único de la cartera que entra en un onclick. */
  const idBueno = v => /^[A-Za-z0-9_-]{1,60}$/.test(texto(v)) ? texto(v) : '';
  const gris = t => '<span class="muted">' + t + '</span>';
  const alerta = (clase, html) => '<div class="alerta ' + clase + '">' + html + '</div>';
  const boton = (clase, accion, t, extra) => '<button type="button" class="btn ' + clase + '" onclick="CobranzaAsistente.' + accion + '"' + (extra || '') + '>' + t + '</button>';
  const cuantos = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
  const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, texto(k));

  /* -------------------------------------------------------------- las fechas */
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const partes = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto(iso)); return m ? { a: +m[1], m: +m[2], d: +m[3], s: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() } : null; };
  const fechaLarga = iso => { const p = partes(iso); return p ? p.d + ' de ' + MESES[p.m - 1] : ''; };
  const conDia = iso => { const p = partes(iso); return p ? DIAS[p.s] + ' ' + p.d + ' de ' + MESES[p.m - 1] : ''; };
  /* «hoy», «mañana» o «el viernes 2 de enero»: así se dice en una frase. */
  const enPalabras = iso => { const d = X.entre(C.hoy(), iso); return d === 0 ? 'hoy' : d === 1 ? 'mañana' : d === -1 ? 'ayer' : 'el ' + conDia(iso); };
  /* «a las 3:00 p. m.» ya trae su punto. */
  const conPunto = t => /\.(<\/b>)?$/.test(t) ? t : t + '.';
  const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
  const dos = n => (n < 10 ? '0' : '') + n;
  /* La fecha de acá, no la de Londres: a las 8 p. m. en Bogotá, en UTC ya es mañana. */
  const diaDe = v => { const t = texto(v); if (!/T\d\d:/.test(t)) return t.slice(0, 10); const d = new Date(t); return isNaN(d.getTime()) ? t.slice(0, 10) : d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); };
  const horaDeAhora = () => { const d = new Date(C.ahora()); return dos(d.getHours()) + ':' + dos(d.getMinutes()); };

  /* =============================================================== los hechos */
  const db = () => objeto(C.db());
  const socio = id => lista(db().socios).find(s => s && s.id === id) || null;
  const creditosDe = id => lista(db().prestamos).filter(p => p && p.socioId === id);
  const corte = p => texto(seguro(() => C.puente.corteDelCredito(p), '')).slice(0, 10);
  const primero = s => C.nombre(texto(s && s.nombre)) || '';

  /**
   * Lo que entró de un crédito, con su día. No hay un libro de caja: el costo y el
   * recargo salen de movimientosCobradosCredito, el capital de los abonos, y lo que
   * falte para completar lo recibido entró el día del cierre. Por eso la suma da siempre
   * lo mismo que recibidoDelCredito (hay una prueba que lo cuida).
   */
  function pagosDe(p) {
    const dia = {}, poner = (f, m) => { f = texto(f).slice(0, 10); m = num(m); if (f && m > 0) dia[f] = (dia[f] || 0) + m; };
    lista(seguro(() => C.puente.movimientosCobradosCredito(p), [])).forEach(m => poner(m.fecha, m.monto));
    lista(p.abonosCapital).forEach(a => { if (a) poner(a.fecha, a.monto); });
    const suma = Object.keys(dia).reduce((t, f) => t + dia[f], 0), total = num(seguro(() => C.puente.recibidoDelCredito(p), suma));
    if (p.pagado && p.fechaPagado && total - suma >= 1) poner(p.fechaPagado, total - suma);
    return Object.keys(dia).sort().map(f => ({ fecha: f, monto: Math.round(dia[f]), credito: p.id }));
  }
  const todosLosPagos = ps => [].concat.apply([], ps.map(pagosDe)).sort((x, y) => x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : 0);

  /** Los créditos y las cuotas que ya pagó, el más nuevo primero. El que se cerró
      perdonándole capital no cuenta ni a favor ni en contra (decisión de octubre). */
  function yaPagados(ps) {
    const r = [];
    ps.forEach(p => {
      lista(p.planPagos && p.planPagos.cuotas).forEach(c => { if (c && c.pagado && c.fechaPagado && c.fecha) { const t = X.entre(c.fecha, c.fechaPagado); r.push({ fecha: c.fechaPagado, aTiempo: !(t > 0), diasTarde: Math.max(0, t || 0) }); } });
      if (!p.pagado || !p.fechaPagado || lista(p.planPagos && p.planPagos.cuotas).length || seguro(() => C.puente.cerroConPerdida(p), false)) return;
      const t = X.entre(p.cicloPago || corte(p), p.fechaPagado);
      r.push({ fecha: p.fechaPagado, aTiempo: seguro(() => C.puente.esPuntual(p), !(t > 0)), diasTarde: Math.max(0, t || 0) });
    });
    return r.sort((a, b) => texto(b.fecha).localeCompare(texto(a.fecha)));
  }

  /* Los mensajes de siempre que son para cobrar. Una bienvenida, un recibo o una
     invitación no lo son: contarlos haría ver a todos como «no contesta». */
  const DE_COBRO = { recordatorio1: 1, recordatorio2: 1, venceHoy: 1, moraTemprana: 1, mora: 1, variasHoy: 1, variasMora: 1 };
  const DE_GRACIAS = { recibo: 1, cierre: 1, prorroga: 1, abonoProrroga: 1 };
  function claseDe(g) {
    const m = B.porId(g.plantilla);
    if (m) return m.situacion === 'gracias' ? 'gracias' : '';
    if (DE_GRACIAS[g.plantilla]) return 'gracias';
    if (DE_COBRO[g.plantilla] || g.tipo === 'cobro') return '';
    return 'otro';
  }
  /* Cuántos días de atraso tenía ese día: sin esto, la historia de agosto a hoy no
     serviría para medir por etapa. */
  function diasEse(ps, fecha) {
    let r = null;
    ps.forEach(p => {
      if (texto(p.fechaDesembolso) > fecha || (p.pagado && texto(p.fechaPagado) < fecha)) return;
      const c = texto(seguro(() => C.puente.corteVigenteEn(p, fecha), '')).slice(0, 10); if (!c) return;
      const d = X.entre(c, fecha); if (r === null || d > r) r = d;
    });
    return r;
  }

  /** La historia de una persona, en la forma que lee el cerebro. */
  function historiaDe(s) {
    const ps = creditosDe(s.id), cambiados = objeto(objeto(db().config).cobranzaTextos);
    const dichos = lista(C.gestionesDe(s.id)).filter(g => g && g.tipo);
    const contactos = lista(s.gestiones).filter(g => g && g.fecha).map(g => {
      const f = texto(g.fecha).slice(0, 10), k = objeto(cambiados[g.plantilla]);
      return { fecha: f, cuando: g.hora || f, canal: texto(g.canal).toLowerCase() || 'whatsapp', clase: claseDe(g), perfil: g.perfil || '',
        /* Lo que se mandó antes de que Joan le cambiara el texto fue otro mensaje. */
        id: k.desde && f < k.desde ? '' : texto(g.plantilla), dias: g.dias === undefined ? diasEse(ps, f) : g.dias };
    });
    /* La llamada que nadie contestó también es un intento, y vive solo en el otro libro. */
    dichos.forEach(g => { if (g.tipo === 'no_contesta' && (g.senal ? g.canal === 'llamada' : true) && g.origen !== 'joan-entrada') { const f = diaDe(g.cuando); contactos.push({ fecha: f, cuando: g.cuando, canal: 'llamada', clase: '', id: '', perfil: g.perfil || '', dias: diasEse(ps, f) }); } });
    const pagos = todosLosPagos(ps);
    const senales = dichos.map(g => ({ fecha: diaDe(g.cuando), cuando: g.cuando, senal: X.senalDe(g) })).filter(x => x.senal);
    /* El acuerdo de siempre (el que congela el precio) también es alguien que dijo cuándo paga. */
    const pactos = ps.filter(p => !p.pagado && p.acuerdo && p.acuerdo.pactadaPara).map(p => ({ id: 'acuerdo-' + p.id, tipo: 'promesa', fecha: texto(p.acuerdo.pactadoEl).slice(0, 10), cuando: texto(p.acuerdo.pactadoEl), promesa: { monto: p.acuerdo.monto, fecha: p.acuerdo.pactadaPara, hora: '' } }));
    const promesas = X.promesasDe(dichos.map(g => Object.assign({}, g, { fecha: diaDe(g.cuando) })).concat(pactos), pagos, C.hoy(), horaDeAhora());
    return { ps, contactos, senales, pagos, promesas, cerrados: yaPagados(ps),
      prorrogas: [].concat.apply([], ps.map(p => lista(p.prorrogas).map(x => ({ fecha: x.fecha })).concat(lista(p.planPagos && p.planPagos.prorrogas).map(x => ({ fecha: x.fechaPagado })))))
        .filter(x => x.fecha).sort((a, b) => texto(a.fecha).localeCompare(texto(b.fecha))),
      abonos: [].concat.apply([], ps.map(p => lista(p.abonosCapital).filter(a => a && (a.cuotaPlan === null || a.cuotaPlan === undefined || a.parcial)).map(a => ({ fecha: a.fecha })))) };
  }

  /** Los que alguna vez dijeron cuándo pagaban. Se pregunta en cada vuelta del reloj del
      CRM: sin esto habría que armar la historia entera de todos cada 45 segundos. */
  function losQuePrometieron() {
    const si = {};
    lista(db().gestiones).forEach(g => { if (g && g.tipo === 'promesa') si[g.persona_id] = true; });
    lista(db().prestamos).forEach(p => { if (p && !p.pagado && p.acuerdo && p.acuerdo.pactadaPara) si[p.socioId] = true; });
    return lista(db().socios).filter(s => s && idBueno(s.id) && si[s.id]);
  }

  /** Lo que debe hoy, junto: a quien debe tres créditos se le escribe una vez. */
  function deudaDe(s, creditoId) {
    const hoy = C.hoy(), manana = X.mas(hoy, 1);
    const abiertos = creditosDe(s.id).filter(p => !p.pagado && corte(p)).map(p => ({ p, corte: corte(p), dias: X.entre(corte(p), hoy), pacto: seguro(() => C.acuerdo(p), null) }));
    if (!abiertos.length) return null;
    const conPacto = abiertos.find(x => x.p.id === creditoId && x.pacto);
    if (conPacto) return { pacto: conPacto.pacto, principal: conPacto, cobra: [conPacto], despues: [], dias: X.entre(texto(conPacto.pacto.pactadaPara), hoy), serian: () => num(conPacto.pacto.monto) };
    const sinPacto = abiertos.filter(x => !x.pacto).sort((a, b) => b.dias - a.dias);
    if (!sinPacto.length) return deudaDe(s, abiertos[0].p.id);
    /* Se cobra lo vencido y lo de hoy. Si nada ha vencido, el que se pidió (o el primero). */
    const vencidos = sinPacto.filter(x => x.dias >= 0);
    const cobra = vencidos.length ? vencidos : [sinPacto.find(x => x.p.id === creditoId) || sinPacto[0]];
    const principal = cobra[0];
    const vale = (x, f) => x.dias < 0 ? num(C.enSuFecha(x.p)) : num(seguro(() => C.puente.aPagarHoy(x.p, f), 0));
    const total = cobra.reduce((t, x) => t + vale(x, hoy), 0);
    const recargo = cobra.reduce((t, x) => t + (x.dias <= 0 ? 0 : seguro(() => lista(x.p.planPagos && x.p.planPagos.cuotas).length
      ? lista(C.puente.cuotasVencidas(x.p, hoy)).reduce((n, v) => n + num(v.mora), 0) : num(C.puente.liquidarCiclo(x.p, hoy).recargo_mora), 0)), 0);
    /* Mañana puede vencerse otra cuota, y entonces la diferencia no es recargo: si pasa
       del 5 % no se dice. Y si son $210 tampoco: ese argumento no mueve a nadie. */
    let sube = principal.dias < 0 ? 0 : cobra.reduce((t, x) => t + vale(x, manana), 0) - total;
    if (sube < 500 || sube > total * 0.05) sube = 0;
    /* Lo que va a deber el día que diga: si queda en pagar el viernes, el viernes es más. */
    const serian = f => f <= hoy ? total : cobra.reduce((t, x) => t + (f <= x.corte ? num(C.enSuFecha(x.p)) : num(seguro(() => C.puente.aPagarHoy(x.p, f), 0))), 0);
    return { principal, cobra, despues: sinPacto.filter(x => cobra.indexOf(x) < 0), dias: principal.dias, total, recargo, sube, serian };
  }

  /** ¿Entró a su app a pagar? Lo sabe el módulo de los enlaces, por el chat. */
  const pidio = id => seguro(() => C.pidieron()[id], null) || null;

  /**
   * Todo lo que se sabe de una persona para hablarle hoy: sus hechos, su perfil, en qué
   * va, y los datos que llenan el mensaje. El dato que no aplica va en null, y entonces
   * ningún mensaje que lo use se ofrece.
   */
  function mirar(s, creditoId) {
    const hoy = C.hoy(), h = historiaDe(s), D = deudaDe(s, creditoId), cfg = objeto(db().config);
    const p = D ? D.principal.p : (h.ps.find(x => x.id === creditoId) || h.ps[h.ps.length - 1] || null);
    const viva = X.ultima(h.promesas, ['vigente', 'hoy']), rota = X.ultima(h.promesas, ['rota', 'parte']);
    const quiso = D && D.cobra.map(x => { const q = pidio(x.p.id); return q && Object.assign({ id: x.p.id }, q); }).filter(Boolean)[0] || null, espera = !!quiso && quiso.que === 'pide';
    Object.assign(h, { dias: D ? D.dias : 0, credito: p ? p.id : '', quierePagar: espera ? diaDe(new Date(quiso.en).toISOString()) : '' });
    if (quiso && quiso.que === 'avisa') h.senales = h.senales.concat([{ fecha: diaDe(new Date(quiso.en).toISOString()), cuando: new Date(quiso.en).toISOString(), senal: 'ya_pago' }]);
    const perfil = X.perfilDe(h, hoy, fechaLarga), sit = D || h.pagos.length ? X.situacionDe(h, hoy) : 'inicio';

    const uno = D && D.cobra.length === 1, mismaFecha = D && D.cobra.every(x => x.corte === D.principal.corte);
    const ult = h.pagos[h.pagos.length - 1], reciente = ult && X.entre(ult.fecha, hoy) >= 0 && X.entre(ult.fecha, hoy) <= 3
      ? { fecha: ult.fecha, monto: h.pagos.filter(y => y.fecha === ult.fecha).reduce((t, y) => t + y.monto, 0) } : null;
    const cerrado = reciente && h.ps.find(x => x.pagado && texto(x.fechaPagado).slice(0, 10) === reciente.fecha);
    const liq = uno && !D.pacto ? seguro(() => C.puente.liquidarCiclo(p, D.dias < 0 ? D.principal.corte : hoy), null) : null;
    const garantia = seguro(() => C.garantia(s), {}) || {};
    const prorroga = uno && !D.pacto ? num(seguro(() => C.prorroga(p), 0)) : 0;
    const promesa = viva || (sit === 'rompio' ? rota : null), corridas = h.promesas.filter(x => (x.estado === 'rota' || x.estado === 'parte') && X.entre(x.fecha, hoy) <= 90).length;
    const plan = p && lista(p.planPagos && p.planPagos.cuotas), ultimaCuota = !plan || !plan.length || plan.filter(c => c && !c.pagado).length === 1;
    const plata = D && D.pacto ? num(D.pacto.monto) : D ? D.total : 0;
    const enlace = p ? seguro(() => C.enlace(p), '') : '';
    const aTiempo = h.cerrados.filter(c => c.aTiempo).length;

    return { s, h, D, p, perfil, sit, viva, rota, hoy, plata, quiso, app: !!s.cuentaJunta, celular: texto(C.celular(s)).replace(/\D/g, '').slice(-10),
      banderas: { app: !!s.cuentaJunta, espera, con_enlace: !!enlace, cierra: !!(uno && !D.pacto && ultimaCuota), menos90: !!D && D.dias < 90, pactado: !!viva, cerro: !!cerrado, abono: !!reciente && !cerrado && !!D && plata > 0,
        cumplio: !!reciente && h.promesas.some(x => x.estado === 'cumplida' && X.entre(x.fecha, hoy) <= 3 && reciente.fecha >= x.hecha) },
      crudo: { nombre_cliente: primero(s), valor_total: plata || null, monto_pendiente: D && !D.pacto ? D.total - D.recargo || null : null, valor_recargo: D && D.recargo >= 1000 ? D.recargo : null,
        recargo_diario: D && D.sube ? D.sube : null, valor_manana: D && D.sube ? D.total + D.sube : null, valor_prorroga: prorroga > 0 && prorroga < plata ? prorroga : null,
        garantia_suma: liq && !lista(plan).length && num(liq.garantia_generada) >= 1000 ? num(liq.garantia_generada) : null, garantia_total: num(garantia.total) >= 1000 ? num(garantia.total) : null,
        monto_pagado: reciente ? reciente.monto : null, saldo_pendiente: reciente && D && plata ? plata : null, monto_compromiso: promesa && promesa.monto ? promesa.monto : D && D.pacto ? num(D.pacto.monto) : null },
      suelto: { dias_mora: D && D.dias > 0 && mismaFecha ? String(D.dias) : null, veces_corrida: corridas >= 2 ? String(corridas) : null, pagos_a_tiempo: aTiempo >= 2 ? String(aTiempo) : null,
        beneficio_al_dia: D && D.dias <= 0 ? seguro(() => C.beneficio(s), '') || null : null, codigo_credito: uno && p ? texto(C.codigo(p)) : null,
        hora_compromiso: promesa && X.horaBonita(promesa.hora) || null, telefono: texto(cfg.whatsapp || cfg.telefono).replace(/\D/g, '') || null, nombre_asesor: C.quien(),
        enlace_pago: enlace || (s.cuentaJunta && !espera ? C.app() : null) },
      fechas: { fecha_vencimiento: D && D.pacto ? texto(D.pacto.pactadaPara).slice(0, 10) : D && mismaFecha ? D.principal.corte : null, fecha_compromiso: promesa ? promesa.fecha : null,
        fecha_siguiente: reciente && D && D.principal.corte > hoy ? D.principal.corte : null } };
  }
  const PLATA_VOZ = v => C.hablado(v);
  const fechaCorta = iso => { const p = partes(iso); return p ? p.d + ' ' + MESES[p.m - 1].slice(0, 3) : ''; };
  /** Los datos ya escritos como van en ese canal. */
  function datosPara(x, canal) {
    const r = Object.assign({}, x.suelto), plata = canal === 'voz' ? PLATA_VOZ : C.COP;
    Object.keys(x.crudo).forEach(k => { const v = x.crudo[k]; r[k] = k === 'nombre_cliente' ? v : v ? plata(v) : null; });
    Object.keys(x.fechas).forEach(k => { r[k] = x.fechas[k] ? (canal === 'sms' ? (k === 'fecha_compromiso' ? DIAS[partes(x.fechas[k]).s].slice(0, 3).replace('á', 'a').replace('é', 'e') + ' ' : '') + fechaCorta(x.fechas[k]) : k === 'fecha_compromiso' ? conDia(x.fechas[k]) : fechaLarga(x.fechas[k])) : null; });
    /* «tu pago era el 16» suena a hoy si ya cambió el año. */
    const f = partes(x.fechas.fecha_vencimiento), hoy = partes(x.hoy); if (f && hoy && Math.abs(X.entre(x.fechas.fecha_vencimiento, x.hoy)) > 300) r.fecha_vencimiento += (canal === 'sms' ? ' ' : ' de ') + f.a;
    return r;
  }

  /* ============================================== los textos que Joan cambió */
  const cambios = () => objeto(objeto(db().config).cobranzaTextos);
  const elTexto = m => { const k = objeto(cambios()[m.id]); return texto(k.texto) || m.texto; };
  /** Los mensajes de hoy: con los cambios de Joan puestos y sin los que quitó. */
  const vigente = m => !objeto(cambios()[m.id]).no;

  let SABE = null;   // lo aprendido se saca una vez por cuadro abierto
  function todasLasFilas() {
    let F = [];
    lista(db().socios).forEach(s => { if (!s || !s.id) return; const h = historiaDe(s); if (h.contactos.length) F = F.concat(X.filasDe({ id: s.id, contactos: h.contactos, senales: h.senales, pagos: h.pagos, promesas: h.promesas })); });
    return F;
  }
  const loQueSabe = () => SABE || (SABE = X.aprender(todasLasFilas(), C.hoy()));

  function pedir(x, o) {
    const datos = datosPara(x, o.canal), quitados = B.TODOS.filter(m => !vigente(m)).map(m => m.id);
    const r = X.sugerir({ dias: x.D ? x.D.dias : 0, canal: o.canal, perfil: o.perfil || x.perfil.id, situacion: o.situacion || x.sit, objetivo: o.objetivo, datos,
      banderas: x.banderas, contactos: x.h.contactos, hoy: x.hoy, sabe: loQueSabe(), semilla: x.s.id + '|' + x.hoy + '|' + o.canal, saltar: lista(o.saltar).concat(quitados) });
    /* Un texto cambiado por Joan puede pedir un dato que el de la casa no pedía. */
    return r.map(q => { const t = elTexto(q.m); return t === q.m.texto ? q : Object.assign({}, q, { texto: B.rellenar(t, datos), falta: B.faltantes(t, datos).concat(o.canal !== 'app' && !x.app && B.pideApp(t) ? ['app'] : []) }); }).filter(q => !lista(q.falta).length);
  }

  /* ================================================= el cuadro con un cliente */
  const TITULO = s => '🧠 Qué decirle a ' + (primero(s) || 'este cliente');
  function abrir(socioId, creditoId) {
    const s = C && socio(socioId); if (!s) return;
    SABE = null;
    V = { socioId: s.id, creditoId: idBueno(creditoId), canal: 'whatsapp', perfil: '', situacion: '', objetivo: '', saltar: [], cual: 0, escrito: null, dicho: '', promesa: null, mandado: '' };
    pintar(true);
  }
  function deudaEnPalabras(x) {
    if (!x.D) return 'No tiene nada por pagar hoy.';
    if (x.D.pacto) return 'Tiene un acuerdo: paga <b>' + C.COP(x.plata) + '</b> ' + esc(enPalabras(texto(x.D.pacto.pactadaPara).slice(0, 10))) + '.';
    const d = x.D.dias, n = x.D.cobra.length;
    return 'Debe <b>' + C.COP(x.plata) + '</b>' + (n > 1 ? ' en ' + n + ' créditos' : '') + (d > 0 ? ', hace ' + cuantos(d, 'día', 'días') : d === 0 ? ', y es hoy' : ', para ' + esc(enPalabras(x.D.principal.corte))) + '.' +
      (x.D.despues.length ? ' ' + gris('Tiene otro para el ' + esc(fechaLarga(x.D.despues[0].corte)) + '.') : '');
  }
  function quienEs(x) {
    const id = V.perfil || x.perfil.id, P = B.PERFILES[id], suyo = !V.perfil || V.perfil === x.perfil.id;
    return '<div class="ca-quien"><b>' + esc(P.et) + '</b>' + (suyo ? '<div class="muted">' + x.perfil.porque.map(esc).join(' · ') + '</div>' : '<div class="muted">Lo escogiste tú. Por lo que ha hecho: ' + esc(B.PERFILES[x.perfil.id].et.toLowerCase()) + '.</div>') +
      '<div style="margin-top:6px">' + esc(P.estrategia) + '</div><div class="muted"><b>Evita:</b> ' + esc(P.evita.charAt(0).toLowerCase() + P.evita.slice(1)) + '</div></div>';
  }
  const opciones = (o, val, vacio) => (vacio ? '<option value="">' + esc(vacio) + '</option>' : '') + Object.keys(o).map(k => '<option value="' + k + '"' + (k === val ? ' selected' : '') + '>' + esc(o[k].et) + '</option>').join('');
  const campo = (et, id, cual, ops) => '<div class="field"><label for="' + id + '">' + et + '</label><select id="' + id + '" onchange="CobranzaAsistente.' + cual + '">' + ops + '</select></div>';
  const pestanas = (val, accion) => '<div class="ca-canales" role="group" aria-label="Por dónde">' + Object.keys(B.CANALES).map(k => boton('btn-sm ' + (k === val ? 'btn-negro' : 'btn-ghost'), accion + "('canal','" + k + "')", B.CANALES[k].ic + ' ' + esc(B.CANALES[k].corto), ' title="' + esc(B.CANALES[k].et) + '" aria-pressed="' + (k === val) + '"')).join('') + '</div>';

  /* A veces lo que falta no es un mensaje: es que le pongan la página, o que le registren
     el pago. Eso va de primero, con su botón. */
  function loPrimero(x) {
    const q = x.quiso; if (!q) return '';
    const ir = (fn, t) => '<br><button type="button" class="btn btn-rojo btn-sm" style="margin-top:8px" onclick="EnlacesPagoCRM.' + fn + "('" + idBueno(q.id) + "')\">" + t + '</button>';
    return q.que === 'pide' ? alerta('info', '<b>Está esperando su página de pago.</b> Con el enlace puesto, paga desde su app.' + ir('cuadro', '🔗 Ponerle el enlace'))
      : alerta('info', '<b>Dice que ya pagó' + (num(q.monto) ? ' ' + C.COP(q.monto) : '') + '.</b> Míralo en TumiPay y regístralo.' + ir('cobrar', '💵 Registrar el pago'));
  }
  /* Las llaves que quedaron en lo que se va a mandar. Con una sola, no sale. */
  const sinLlenar = t => (texto(t).match(/\{\w+\}/g) || []);
  function porQueNo(x, canal, t) {
    if (!texto(t).trim()) return 'Escribe el mensaje.';
    const k = sinLlenar(t); if (k.length) return 'Falta cambiar ' + k.map(esc).join(', ') + ' por el dato.';
    if (canal === 'app') return x.app ? '' : 'Esta persona no tiene la app junta con su ficha: no lo vería.';
    if (canal === 'sms' && x.s.noSMS) return 'Respondió SALIR: no se le mandan mensajes de texto.';
    return /^3\d{9}$/.test(x.celular) ? '' : 'No tiene un celular válido en su ficha.';
  }
  function botonDeMandar(x, t) {
    const no = porQueNo(x, V.canal, t), ANCHO = ' style="width:100%;justify-content:center"';
    if (V.canal === 'voz') return boton('btn-negro', "copiar(this)", '⧉ Copiar el texto', ANCHO) + '<div class="help" style="margin-top:6px">Léelo en una nota de voz desde tu WhatsApp. Son unos ' + Math.max(8, Math.round(texto(t).split(/\s+/).length / 2.6)) + ' segundos. ' +
      '<a href="#" onclick="CobranzaAsistente.mandado();return false">Ya se la mandé</a></div>';
    if (no) return '<button type="button" class="btn btn-ghost" disabled' + ANCHO + '>' + (V.canal === 'sms' ? '✉️ Mandar SMS' : V.canal === 'app' ? '🔔 Mandar por la app' : '💬 Abrir WhatsApp') + '</button><div class="help" style="margin-top:6px;color:var(--rojo)">' + no + '</div>';
    if (V.canal === 'sms') return boton('btn-azul', 'mandarSMS()', '✉️ Revisar y mandar el SMS', ANCHO) + '<div class="help" style="margin-top:6px">Se manda por Cocom y tiene costo. En la siguiente pantalla ves cómo le llega.</div>';
    if (V.canal === 'app') return boton('btn-azul', 'mandarApp()', '🔔 Abrir su chat con este texto', ANCHO) + '<div class="help" style="margin-top:6px">Le llega al chat de su app. Hoy no le suena si la tiene cerrada: lo ve cuando entre.</div>';
    return '<a class="btn btn-wa" id="caWa" target="_blank" rel="noopener noreferrer"' + ANCHO.replace('"', '"text-decoration:none;') + ' href="' + esc(C.wa(x.celular, t)) + '" onclick="CobranzaAsistente.mandado()">💬 Abrir WhatsApp</a>' +
      '<div class="help" style="margin-top:6px">Al abrirlo queda anotado en su historia. Tú presionas enviar.</div>';
  }
  /** Para lo que se busca no siempre hay uno que le sirva a ese caso (agradecer, a quien no ha
      pagado). Salen los de siempre, y se dice: si no, la lista contradice lo escogido. */
  const sinEse = (ob, S) => ob && S.length && !S.some(q => q.m.objetivo === ob) ? '<p class="muted" style="margin:0 0 8px">Para eso no hay un mensaje en este caso. Estos son los que más le sirven hoy.</p>' : '';
  function mensajes(x) {
    if (V.canal === 'llamada') return guion(x);
    if (V.mandado) return '<div class="ca-op"><b>Le mandaste</b><div class="ca-texto">' + esc(V.enviado) + '</div><div class="ca-pie">' +
      (V.mandado === 'whatsapp' ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(C.wa(x.celular, V.enviado)) + '">Abrir WhatsApp otra vez</a> · ' : '') +
      '<a href="#" onclick="CobranzaAsistente.otroMensaje();return false">Escoger otro mensaje</a></div></div>';
    const S = V.sugeridos; if (!S.length) return alerta('info', x.banderas.espera && !V.situacion ? 'Mientras espera su página no hay qué mandarle por aquí.' : 'No hay un mensaje de estos para hoy con los datos que tiene. Cambia lo que buscas, o el canal.');
    const t = V.escrito === null ? S[V.cual].texto : V.escrito;
    return sinEse(V.objetivo, S) + '<div class="ca-lista" role="radiogroup" aria-label="Mensajes sugeridos">' + S.map((q, i) => {
      const si = i === V.cual, P = B.PRINCIPIOS[q.m.principio];
      return '<div class="ca-op' + (si ? ' on' : '') + '"><label><input type="radio" name="caCual" ' + (si ? 'checked ' : '') + 'onchange="CobranzaAsistente.escoger(' + i + ')"><span><b>' + esc(P.et) + '</b> ' + gris(esc(P.que)) + '</span></label>' +
        (si ? '<textarea id="caTexto" rows="' + Math.min(9, 1 + Math.ceil(t.length / 72) + (t.match(/\n/g) || []).length) + '" oninput="CobranzaAsistente.escribir(this.value)" aria-label="El mensaje, lo puedes cambiar">' + esc(t) + '</textarea>'
          : '<div class="ca-texto" onclick="CobranzaAsistente.escoger(' + i + ')">' + esc(q.texto) + '</div>') +
        '<div class="ca-pie">' + (q.repetido ? 'Ya se lo mandaste el ' + esc(fechaLarga(q.repetido)) + '. ' : '') + esc(q.porque.join(' · ')) + '</div></div>';
    }).join('') + '</div><div id="caMandar">' + botonDeMandar(x, t) + '</div>' +
      (V.saltar.length || pedir(x, Object.assign({}, V, { saltar: S.map(q => q.m.id) })).length ? '<div style="text-align:center;margin-top:8px">' + boton('btn-ghost btn-sm', 'otras()', '↻ Ver otros') + '</div>' : '');
  }
  function guion(x) {
    if (!x.D) return alerta('info', 'No tiene nada por pagar hoy: no hay para qué llamarle a cobrar.');
    return '<div class="muted">' + (x.celular ? 'Su celular: <b>' + esc(x.celular.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')) + '</b>' : 'No tiene celular en su ficha.') + '</div>' + guionPara(x.D.dias, datosPara(x, 'llamada'), true, V.situacion || x.sit);
  }
  function guionPara(dias, d, anota, sit) {
    const G = B.LLAMADA, caso = tiene(G.casos, sit) && !B.faltantes(G.casos[sit].abrir, d).length ? G.casos[sit] : null, g = caso || G.etapas[B.etapaDe(dias).id];
    /* Lo que se llena mientras se habla (el día, la hora, el valor) va entre paréntesis. */
    const van = Object.assign({}, d, { monto_compromiso: d.monto_compromiso || '(valor)', fecha_compromiso: d.fecha_compromiso || '(día)', hora_compromiso: d.hora_compromiso || '(hora)' }), va = t => esc(B.rellenar(t, van));
    /* Sin prórroga disponible, esa salida no se dice. */
    const salidas = g.salidas.filter(t => !B.faltantes(t, van).length), abre = [g.abrir, g.pregunta].map(t => B.faltantes(t, van).length ? '' : t);
    return '<div class="ca-guion"><ol><li>' + va(G.quien) + '<div class="muted">' + esc(G.otro) + '</div></li>' + (abre[0] ? '<li>' + va(abre[0]) + '</li>' : '') + (abre[1] ? '<li><b>' + va(abre[1]) + '</b></li>' : '') +
      (salidas.length ? '<li>' + salidas.map(t => '<div>' + va(t) + '</div>').join('') + '</li>' : '') + '<li>' + va(G.repetir) + '</li></ol>' +
      '<div class="alerta info" style="margin:0 0 10px">' + esc(G.no_se_dice) + '</div>' +
      G.si_dice.filter(r => !B.faltantes(r.di, van).length).map(r => '<details><summary>' + dicho(r) + '</summary><div>' + va(r.di) + (anota ? '<div style="margin-top:6px">' + boton('btn-ghost btn-sm', "marcar('" + r.senal + "')", 'Anotar: ' + esc(X.SENALES[r.senal].et.toLowerCase())) + '</div>' : '') + '</div></details>').join('') + '</div>';
  }
  /** Entre comillas va lo que la persona dice. Lo que hace (se enoja) no es una frase suya. */
  function dicho(r) { return r.gesto ? esc(r.dice) : '«' + esc(r.dice) + '»'; }
  function quePaso(x) {
    const ya = x.h.senales[x.h.senales.length - 1], hoy = ya && X.entre(ya.fecha, x.hoy) === 0;
    return '<div class="sub-h">¿Qué contestó?</div>' + (V.promesa ? formaPromesa(x) :
      '<div class="ca-senales">' + X.ORDEN_SENALES.map(k => boton('btn-ghost btn-sm', "marcar('" + k + "')", X.SENALES[k].ic + ' ' + esc(X.SENALES[k].et))).join('') + '</div>' +
      '<div class="help" style="margin-top:8px">' + (hoy && !V.dicho ? 'Hoy ya anotaste: ' + esc(X.SENALES[ya.senal].et.toLowerCase()) + '. ' : '') + 'Un toque, y las sugerencias cambian a lo que contestó.</div>');
  }
  /* Con menos de lo que va a deber ese día no queda al día, y eso se dice antes de anotarlo. */
  function leQuedarian(x, P) {
    const d = x.D && P.fecha ? x.D.serian(P.fecha) : 0;
    return d > 0 && P.monto > 0 && d - P.monto >= 500 ? 'Ese día debe ' + C.COP(d) + ': con ' + C.COP(P.monto) + ' le quedan ' + C.COP(d - P.monto) + '.' : '';
  }
  function formaPromesa(x) {
    const P = V.promesa, hoy = x.hoy, dia = (f, t) => boton('btn-sm ' + (P.fecha === f ? 'btn-negro' : 'btn-ghost'), "promesaPon('fecha','" + f + "')", t);
    return '<div class="ca-promesa"><div class="two"><div class="field"><label for="caMonto">Cuánto</label><input id="caMonto" type="text" inputmode="numeric" value="' + (P.monto ? C.COP(P.monto) : '') + '" onchange="CobranzaAsistente.promesaPon(\'monto\',this.value)"></div>' +
      '<div class="field"><label for="caHora">A qué hora</label><input id="caHora" type="time" value="' + esc(P.hora) + '" onchange="CobranzaAsistente.promesaPon(\'hora\',this.value)"></div></div>' +
      '<div class="field"><label for="caFecha">Qué día</label><div style="display:flex;gap:6px;flex-wrap:wrap">' + dia(hoy, 'Hoy') + dia(X.mas(hoy, 1), 'Mañana') + dia(X.mas(hoy, 2), esc(mayuscula(conDia(X.mas(hoy, 2)).split(' ')[0]))) +
      '<input id="caFecha" type="date" min="' + hoy + '" value="' + esc(P.fecha) + '" style="flex:1;min-width:140px" onchange="CobranzaAsistente.promesaPon(\'fecha\',this.value)"></div></div>' +
      (P.error ? '<div class="help" style="color:var(--rojo);margin-bottom:8px">' + esc(P.error) + '</div>' : leQuedarian(x, P) ? '<div class="help" style="margin-bottom:8px">' + leQuedarian(x, P) + '</div>' : '') +
      '<div style="display:flex;gap:8px">' + boton('btn-rojo', 'guardarPromesa()', '🤝 Anotar el compromiso') + boton('btn-ghost', 'noPromesa()', 'Volver') + '</div>' +
      '<div class="help" style="margin-top:8px">Ese día sale en tu Tablero, y el sistema mira solo si pagó. No le congela el precio: eso es un acuerdo, y va en «📝 Anotar».</div></div>';
  }
  function pintar(nuevo) {
    const s = V && socio(V.socioId); if (!s) return;
    const x = mirar(s, V.creditoId), M2 = V.situacion || x.sit;
    V.sugeridos = V.canal === 'llamada' ? [] : pedir(x, V);
    if (!V.sugeridos.length && V.saltar.length) { V.saltar = []; V.sugeridos = pedir(x, V); }
    if (V.cual >= V.sugeridos.length) V.cual = 0;
    const promesa = x.viva ? alerta('info', conPunto('🤝 Quedó en pagar' + (x.viva.monto ? ' <b>' + C.COP(x.viva.monto) + '</b>' : '') + ' <b>' + esc(enPalabras(x.viva.fecha)) + '</b>' + (x.viva.hora ? ' a las ' + esc(X.horaBonita(x.viva.hora)) : '') + (x.viva.paso ? ', y ya pasó la hora' : ''))) : '';
    const hoyYa = C.yaHoy(s.id);
    const html = '<div class="ca ca-ancho ca-dos"><div class="ca-quien-es"><p style="margin:0 0 10px">' + deudaEnPalabras(x) + (hoyYa && !V.mandado ? ' ' + gris(esc(hoyYa) + '.') : '') + '</p>' + promesa + quienEs(x) +
      '<div class="ca-campos">' + campo('Cómo es', 'caPerfil', "elegir('perfil',this.value)", opciones(B.PERFILES, V.perfil || x.perfil.id)) +
        campo('En qué va', 'caSit', "elegir('situacion',this.value)", opciones(B.SITUACIONES, M2)) +
        /* El guion de una llamada no cambia con lo que se busca: ahí no sale. */
        (V.canal === 'llamada' ? '' : campo('Qué buscas', 'caObj', "elegir('objetivo',this.value)", opciones(B.OBJETIVOS, V.objetivo, 'Lo que mejor funcione'))) + '</div></div>' +
      '<div class="ca-que-decir">' + (V.dicho ? alerta('ok', esc(V.dicho)) : '') + loPrimero(x) + pestanas(V.canal, 'elegir') + mensajes(x) + '</div><div class="ca-contesto">' + quePaso(x) + '</div></div>';
    C.pintar(TITULO(s), html, !!nuevo);
  }

  /* ------------------------------------------------------- lo que se toca ahí */
  function elegir(que, v) {
    if (!V) return;
    if (que === 'canal' ? !tiene(B.CANALES, v) : que === 'perfil' ? !tiene(B.PERFILES, v) : que === 'situacion' ? !tiene(B.SITUACIONES, v) : que !== 'objetivo' || (v && !tiene(B.OBJETIVOS, v))) return;
    V[que] = v; V.saltar = []; V.cual = 0; V.escrito = null; V.mandado = '';
    pintar();
  }
  function escoger(i) { if (!V || !V.sugeridos[i]) return; V.cual = i; V.escrito = null; pintar(); }
  function escribir(t) { if (!V) return; V.escrito = texto(t); const s = socio(V.socioId), caja = C.el('caMandar'); if (s && caja) caja.innerHTML = botonDeMandar(mirar(s, V.creditoId), V.escrito); }
  function otras() { if (!V) return; V.saltar = V.saltar.concat(V.sugeridos.map(q => q.m.id)); V.cual = 0; V.escrito = null; pintar(); }
  const elegido = () => { const q = V && V.sugeridos[V.cual]; return q ? { q, t: V.escrito === null ? q.texto : V.escrito } : null; };
  function copiar(b) { const e = elegido(); if (e) C.copiar(e.t, b); }

  /** Lo que se le mandó, en su historia. Con el mismo mensaje dos veces el mismo día
      queda una vez: la nube junta por fecha, canal y mensaje. */
  function rastro(x, q, t, canal) {
    const mismo = X.sigueSiendo(q.texto, t), id = mismo ? q.m.id : 'personal';
    return { fecha: x.hoy, hora: new Date(C.ahora()).toISOString(), canal, plantilla: id, nombre: mismo ? B.nombreDe(id) : 'Escrito por ti', tipo: 'cobro', grupo: 'cobranzas', origen: 'crm',
      credito: x.p ? x.p.id : '', dias: x.D ? x.D.dias : null, perfil: V.perfil || x.perfil.id, situacion: V.situacion || x.sit, texto: texto(t) };
  }
  function anotarEnvio(canal) {
    const s = V && socio(V.socioId), e = elegido(); if (!s || !e) return false;
    const g = rastro(mirar(s, V.creditoId), e.q, e.t, canal);
    s.gestiones = lista(s.gestiones);
    if (s.gestiones.some(y => y && y.fecha === g.fecha && y.canal === g.canal && y.plantilla === g.plantilla)) return true;
    s.gestiones.push(g);
    if (C.guardar()) return true;
    s.gestiones.pop(); C.avisar('No quedó anotado. Recarga la página antes de seguir.'); return false;
  }
  function mandado() {
    if (!V || V.mandado) return;
    const e = elegido(); if (!e || !anotarEnvio(V.canal === 'voz' ? 'voz' : 'whatsapp')) return;
    V.mandado = V.canal; V.enviado = e.t; V.dicho = V.canal === 'voz' ? 'Anotado. Cuando conteste, toca abajo qué dijo.' : 'Quedó anotado. Cuando conteste, toca abajo qué dijo.';
    /* Un momento después: si el cuadro se repinta ya, el navegador pierde el enlace que
       acaba de tocar y WhatsApp no abre. */
    C.despues(() => { if (V) pintar(); C.repintar(); });
  }
  function otroMensaje() { if (!V) return; V.mandado = ''; V.dicho = ''; V.escrito = null; V.cual = 0; pintar(); }
  function mandarSMS() {
    const s = V && socio(V.socioId), e = elegido(); if (!s || !e) return;
    const x = mirar(s, V.creditoId), g = rastro(x, e.q, e.t, 'sms'), v = V; V = null;
    C.sms(s.id, v.creditoId || (x.p && x.p.id) || '', e.t, { plantilla: g.plantilla, nombre: g.nombre, credito: g.credito, dias: g.dias, perfil: g.perfil, situacion: g.situacion });
  }
  function mandarApp() {
    const s = V && socio(V.socioId), e = elegido(); if (!s || !e || !anotarEnvio('app')) return;
    V = null; C.chat(s.id, e.t);
  }

  /** Lo que contestó, de un toque. */
  function marcar(k) {
    if (!V || !tiene(X.SENALES, k)) return;
    if (k === 'promesa') { const s = socio(V.socioId), x = s && mirar(s, V.creditoId); V.promesa = { monto: x ? x.plata : 0, fecha: '', hora: '', error: '', suyo: false }; V.dicho = ''; return pintar(); }
    if (!anotarDicho(k, '')) return;
    V.dicho = 'Anotado: ' + X.SENALES[k].et.toLowerCase() + '.' + (k === 'leyo' || k === 'no_contesta' ? '' : ' Respóndele con uno de estos.');
    /* Lo que dijo manda sobre lo que estaba escogido a mano. */
    V.situacion = ''; V.perfil = ''; V.objetivo = ''; V.saltar = []; V.cual = 0; V.escrito = null; V.mandado = '';
    if (V.canal === 'llamada' && k === 'no_contesta') V.canal = 'whatsapp';
    pintar(); C.repintar();
  }
  function anotarDicho(k, frase, promesa) {
    const s = V && socio(V.socioId); if (!s) return false;
    const S = X.SENALES[k], x = mirar(s, V.creditoId), ahora = new Date(C.ahora()).toISOString(), canal = V.canal === 'sms' || V.canal === 'voz' ? '' : V.canal;
    const g = { id: 'loc-' + C.ahora() + '-' + C.azar(), persona_id: s.id, tipo: S.tipo, nota: frase || S.frase || '', cuando: ahora, quien: C.quien(), desde: C.desde(), origen: 'joan-salida',
      senal: k, canal, credito: x.p ? x.p.id : '', perfil: V.perfil || x.perfil.id };
    if (promesa) g.promesa = promesa;
    const otros = C.gestiones(); otros.push(g);
    /* Si fue hablando por teléfono y hubo alguien del otro lado, también es un contacto. */
    let c = null;
    if (canal === 'llamada' && S.responde) { c = { fecha: x.hoy, hora: ahora, canal: 'llamada', plantilla: '', tipo: 'cobro', grupo: 'cobranzas', origen: 'crm', credito: g.credito, dias: x.D ? x.D.dias : null, perfil: g.perfil }; s.gestiones = lista(s.gestiones); s.gestiones.push(c); }
    if (C.guardar()) return true;
    otros.pop(); if (c) s.gestiones.pop();
    C.avisar('No quedó anotado. Recarga la página y vuelve a intentar.'); return false;
  }
  function promesaPon(que, v) {
    if (!V || !V.promesa) return;
    recoger();
    const P = V.promesa;
    if (que === 'monto') { P.monto = num(texto(v).replace(/\D/g, '').slice(0, 9)); P.suyo = true; } else P[que] = texto(v);
    /* Mientras nadie escriba otra cosa, el valor es el de ese día. */
    if (que === 'fecha' && !P.suyo) { const s = socio(V.socioId), x = s && mirar(s, V.creditoId); if (x && x.D) P.monto = x.D.serian(P.fecha); }
    P.error = ''; pintar();
  }
  /* Lo que haya en las casillas, aunque no haya salido de ellas. */
  function recoger() {
    const m = C.el('caMonto'), f = C.el('caFecha'), h = C.el('caHora');
    if (m && m.value) { const n = num(texto(m.value).replace(/\D/g, '').slice(0, 9)); if (n !== V.promesa.monto) { V.promesa.monto = n; V.promesa.suyo = true; } } if (f && f.value) V.promesa.fecha = f.value; if (h && h.value) V.promesa.hora = h.value;
  }
  function noPromesa() { if (V) { V.promesa = null; pintar(); } }
  function guardarPromesa() {
    if (!V || !V.promesa) return;
    recoger();
    const P = V.promesa, hoy = C.hoy();
    P.error = !P.monto ? 'Falta cuánto.' : !/^\d{4}-\d{2}-\d{2}$/.test(P.fecha) ? 'Falta el día.' : P.fecha < hoy ? 'Ese día ya pasó.' : X.entre(hoy, P.fecha) > 60 ? 'Son más de dos meses. Pon una fecha más cercana.' : '';
    if (P.error) return pintar();
    const hora = X.horaBonita(P.hora);
    /* La frase es la de siempre («prometió $X para el …»): la leen las pantallas de antes. */
    if (!anotarDicho('promesa', 'prometió ' + C.COP(P.monto) + ' para el ' + C.fecha(P.fecha) + (hora ? ' a las ' + hora : ''), { monto: P.monto, fecha: P.fecha, hora: P.hora })) return;
    const s = socio(V.socioId), falta = leQuedarian(mirar(s, V.creditoId), P);
    V.promesa = null; V.dicho = conPunto('Compromiso anotado: ' + C.COP(P.monto) + ', ' + enPalabras(P.fecha) + (hora ? ' a las ' + hora : '')) + ' ' + (falta ? falta + ' ' : '') + 'Mándaselo por escrito con uno de estos.';
    V.situacion = ''; V.perfil = ''; V.objetivo = ''; V.saltar = []; V.cual = 0; V.escrito = null; if (V.canal === 'llamada') V.canal = 'whatsapp';
    pintar(); C.repintar();
  }

  /* ======================================================= los compromisos
     Lo que le faltaba a «prometió pagar»: que alguien avise ese día. */
  function compromisos() {
    const hoy = C.hoy(), r = [];
    losQuePrometieron().forEach(s => {
      const D = deudaDe(s, ''); if (!D) return;
      const L2 = historiaDe(s).promesas, p = L2[L2.length - 1];
      if (!p || ['hoy', 'vigente', 'rota', 'parte'].indexOf(p.estado) < 0 || X.entre(p.fecha, hoy) > 15) return;
      r.push({ s, p, credito: D.principal.p.id });
    });
    const peso = x => x.p.estado === 'hoy' ? (x.p.paso ? 0 : 1) : x.p.estado === 'vigente' ? 3 : 2;
    return r.sort((a, b) => peso(a) - peso(b) || (peso(a) === 2 ? b.p.fecha.localeCompare(a.p.fecha) : (a.p.fecha + a.p.hora).localeCompare(b.p.fecha + b.p.hora)));
  }
  /** Quién tiene un compromiso que todavía no se vence: a ese no hace falta escribirle. */
  function prometido(socioId) {
    const s = C && losQuePrometieron().find(x => x.id === socioId); if (!s) return '';
    const p = X.ultima(historiaDe(s).promesas, ['vigente', 'hoy']);
    return p && !p.paso ? 'Quedó en pagar ' + enPalabras(p.fecha) + (p.hora ? ' a las ' + X.horaBonita(p.hora) : '') : '';
  }
  const ESTADO = p => p.estado === 'hoy' ? (p.paso ? ['mora', 'Ya pasó la hora'] : ['hoy', 'Es hoy']) : p.estado === 'vigente' ? ['al-dia', /^acuerdo-/.test(p.id) ? 'Con acuerdo' : 'En pie'] : p.estado === 'parte' ? ['prorroga', 'Pagó ' + C.COP(p.pagado)] : ['mora', 'No llegó el pago'];
  function pintarCompromisos() {
    const caja = C && C.el('cardCompromisos'); if (!caja) return;
    const R = compromisos(); caja.style.display = R.length ? '' : 'none';
    const cuerpo = C.el('tblCompromisos'); if (!cuerpo) return;
    cuerpo.innerHTML = R.map(x => { const e = ESTADO(x.p), id = idBueno(x.s.id);
      return '<div class="ca-comp"><div><b>' + esc(x.s.nombre) + '</b><div class="muted">' + (x.p.monto ? C.COP(x.p.monto) + ', ' : '') + esc(enPalabras(x.p.fecha)) + (x.p.hora ? ' a las ' + esc(X.horaBonita(x.p.hora)) : '') + '</div></div>' +
        '<span class="chip ' + e[0] + '">' + esc(e[1]) + '</span>' + (C.mirando() ? '' : '<div class="ca-comp-b">' + boton('btn-ghost btn-sm', "abrir('" + id + "','" + idBueno(x.credito) + "')", '🧠 Qué le digo') + ' ' +
        '<button type="button" class="btn btn-ghost btn-sm" onclick="pagoDesdeCobro(\'' + id + "','" + idBueno(x.credito) + "',1)\">💵 Pago</button></div>") + '</div>'; }).join('');
  }
  /** Arriba, en el Tablero: solo lo de hoy y lo que se venció ayer. */
  function pintarAviso() {
    const caja = C && C.el('avisoCompromisos'); if (!caja) return;
    if (C.vista() === 'cobranzas') pintarCompromisos();
    const R = compromisos().filter(x => x.p.estado === 'hoy' || (x.p.estado !== 'vigente' && X.entre(x.p.fecha, C.hoy()) <= 1));
    if (!R.length) { caja.innerHTML = ''; return; }
    const uno = x => '<b>' + esc(primero(x.s)) + '</b>' + (x.p.estado !== 'hoy' ? ' (era ayer)' : x.p.hora ? ' a las ' + esc(X.horaBonita(x.p.hora)) + (x.p.paso ? ', ya pasó' : '') : '');
    caja.innerHTML = alerta(R.some(x => x.p.paso || x.p.estado !== 'hoy') ? 'warn' : 'info', conPunto('🤝 ' + (R.length === 1 ? 'Quedó en pagar' : 'Quedaron en pagar') + ': ' + R.slice(0, 4).map(uno).join(', ') + (R.length > 4 ? ' y ' + (R.length - 4) + ' más' : '')) + ' <a href="#" class="enlace-alerta" onclick="irA(\'cobranzas\');return false">Ver</a>');
  }

  /* ========================================================== la biblioteca */
  const conLlaves = t => esc(t).replace(/\{(\w+)\}/g, (_, k) => '<span class="ca-llave" title="' + esc(B.LLAVES[B.ALIAS[k] || k] || '') + '">' + k + '</span>');
  function biblioteca() { if (!C) return; SABE = null; L = { canal: 'whatsapp', etapa: 'd1', perfil: '', objetivo: '', editar: '', escrito: '', error: '' }; pintarBiblioteca(true); }
  function pintarBiblioteca(nuevo) {
    const e = B.ETAPAS.find(x => x.id === L.etapa), P = L.perfil && B.PERFILES[L.perfil], sabe = loQueSabe();
    let M2 = B.TODOS.filter(m => m.canal === L.canal && B.sirveEn(m, L.etapa) && (!m.perfil || m.perfil === L.perfil) && (!L.objetivo || m.objetivo === L.objetivo));
    /* Con un perfil escogido, primero lo que le va a ese perfil. */
    if (P) { const v = m => (m.perfil ? 0 : 10) + (P.situaciones.indexOf(m.situacion) + 1 || 9) * 2 + (P.principios.indexOf(m.principio) + 1 || 9); M2 = M2.slice().sort((a, b) => v(a) - v(b)); }
    const fila = m => {
      const k = objeto(cambios()[m.id]), r = sabe.de(m, L.etapa);
      if (L.editar === m.id) return '<div class="ca-op on"><b>' + esc(B.SITUACIONES[m.situacion].et) + '</b><textarea id="caNuevo" rows="5" oninput="CobranzaAsistente.bibEscribir(this.value)">' + esc(L.escrito) + '</textarea>' +
        '<div class="help">Lo que va entre llaves lo llena el sistema: ' + m.llaves.map(x => '{' + x + '}').join(' ') + '</div>' + (L.error ? '<div class="help" style="color:var(--rojo)">' + esc(L.error) + '</div>' : '') +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + boton('btn-rojo btn-sm', 'bibGuardar()', 'Guardar') + (k.texto ? boton('btn-ghost btn-sm', 'bibOriginal()', 'Volver al original') : '') + boton('btn-ghost btn-sm', "bibEditar('')", 'Cancelar') + '</div></div>';
      return '<div class="ca-op' + (k.no ? ' ca-no' : '') + '"><div><b>' + esc(m.perfil ? B.PERFILES[m.perfil].et : B.SITUACIONES[m.situacion].et) + '</b> ' + gris(esc(B.PRINCIPIOS[m.principio].et + ', para ' + B.OBJETIVOS[m.objetivo].et.charAt(0).toLowerCase() + B.OBJETIVOS[m.objetivo].et.slice(1))) + '</div>' +
        '<div class="ca-texto">' + conLlaves(elTexto(m)) + '</div><div class="ca-pie">' + (k.no ? 'No se ofrece. ' : '') + (k.texto ? 'Lo cambiaste tú. ' : '') + (r.n ? 'Mandado ' + cuantos(r.n, 'vez', 'veces') + ', pagaron ' + r.pagaron + '. ' : '') +
        (C.mirando() ? '' : '<a href="#" onclick="CobranzaAsistente.bibEditar(\'' + m.id + '\');return false">Cambiarlo</a> · <a href="#" onclick="CobranzaAsistente.bibCallar(\'' + m.id + '\');return false">' + (k.no ? 'Volver a ofrecerlo' : 'No ofrecerlo') + '</a>') + '</div></div>';
    };
    const G = B.LLAMADA, g = G.etapas[L.etapa];
    const etapas = {}; B.ETAPAS.forEach(x => { etapas[x.id] = { et: x.et + ' (' + x.corto + ')' }; });
    C.pintar('📚 Biblioteca de mensajes', '<div class="ca ca-ancho">' + pestanas(L.canal, 'bib') + '<div class="ca-campos">' + campo('Día', 'caBEtapa', "bib('etapa',this.value)", opciones(etapas, L.etapa)) +
      campo('Cliente', 'caBPerfil', "bib('perfil',this.value)", opciones(B.PERFILES, L.perfil, 'Cualquiera')) + campo('Qué buscas', 'caBObj', "bib('objetivo',this.value)", opciones(B.OBJETIVOS, L.objetivo, 'Todo')) + '</div>' +
      '<div class="ca-consejos"><div class="ca-quien"><b>' + esc(e.meta) + '</b><div style="margin-top:4px">' + esc(e.como) + '</div><div class="muted"><b>Evita:</b> ' + esc(e.evita.charAt(0).toLowerCase() + e.evita.slice(1)) + '</div></div>' +
      (P ? '<div class="ca-quien"><b>' + esc(P.et) + '</b><div class="muted">' + esc(P.hecho) + '</div><div style="margin-top:4px">' + esc(P.estrategia) + '</div><div class="muted"><b>Tono:</b> ' + esc(P.tono.charAt(0).toLowerCase() + P.tono.slice(1)) + ' <b>Evita:</b> ' + esc(P.evita.charAt(0).toLowerCase() + P.evita.slice(1)) + '</div></div>' : '') + '</div>' +
      (L.canal === 'llamada'
        ? '<div class="ca-guion"><ol><li>' + conLlaves(G.quien) + '<div class="muted">' + esc(G.otro) + '</div></li><li>' + conLlaves(g.abrir) + '</li><li><b>' + conLlaves(g.pregunta) + '</b></li><li>' + g.salidas.map(t => '<div>' + conLlaves(t) + '</div>').join('') + '</li><li>' + conLlaves(G.repetir) + '</li><li>' + conLlaves(G.despedida) + '</li></ol>' +
          alerta('info', esc(G.no_se_dice)) + G.si_dice.map(r => '<details><summary>' + dicho(r) + '</summary><div>' + conLlaves(r.di) + '</div></details>').join('') + '</div>'
        : M2.length ? '<div class="help" style="margin-bottom:8px">' + cuantos(M2.length, 'mensaje', 'mensajes') + '. Para mandar uno, toca «🧠 Qué le digo» al lado del cliente: sale con sus datos.</div><div class="ca-muchos">' + M2.map(fila).join('') + '</div>' : alerta('info', 'No hay mensajes con eso. Cambia lo que buscas.')) + '</div>', !!nuevo);
  }
  function bib(que, v) {
    if (!L) return;
    if (que === 'canal' ? !tiene(B.CANALES, v) : que === 'etapa' ? !B.ETAPAS.some(e => e.id === v) : que === 'perfil' ? v && !tiene(B.PERFILES, v) : que !== 'objetivo' || (v && !tiene(B.OBJETIVOS, v))) return;
    L[que] = v; L.editar = ''; pintarBiblioteca();
  }
  function bibEditar(id) { if (!L || C.mirando()) return; const m = B.porId(id); L.editar = m ? id : ''; L.escrito = m ? elTexto(m) : ''; L.error = ''; pintarBiblioteca(); }
  function bibEscribir(t) { if (L) L.escrito = texto(t); }
  function guardarCambio(id, k) {
    const d = db(); d.config = objeto(d.config); const antes = d.config.cobranzaTextos, van = Object.assign({}, objeto(antes));
    if (k) van[id] = k; else delete van[id];
    d.config.cobranzaTextos = van;
    if (C.guardar()) { SABE = null; return true; }
    d.config.cobranzaTextos = antes; C.avisar('No quedó guardado. Recarga la página y vuelve a intentar.'); return false;
  }
  function bibGuardar() {
    const m = L && B.porId(L.editar); if (!m) return;
    const t = texto(L.escrito).trim(), raras = B.llavesDe(t).filter(k => !B.LLAVES[k]);
    L.error = !t ? 'Escribe el mensaje. Si no lo quieres, usa «No ofrecerlo».' : raras.length ? 'No conozco {' + raras[0] + '}. Usa las de abajo.' : m.canal === 'sms' && C.pedazos(B.rellenar(t, EJEMPLO)) > 1 ? 'Ese SMS se pagaría doble. Acórtalo.' : '';
    if (L.error) return pintarBiblioteca();
    const igual = t === m.texto;
    if (guardarCambio(m.id, igual ? null : { texto: t, desde: C.hoy() })) { L.editar = ''; pintarBiblioteca(); }
  }
  function bibOriginal() { if (L && guardarCambio(L.editar, null)) { L.editar = ''; pintarBiblioteca(); } }
  function bibCallar(id) { const m = L && !C.mirando() && B.porId(id); if (!m) return; const k = objeto(cambios()[id]); if (guardarCambio(id, k.no ? (k.texto ? { texto: k.texto, desde: k.desde } : null) : Object.assign({}, k, { no: true }))) pintarBiblioteca(); }
  /* Con qué se mide el largo de un SMS: un nombre y unas cifras más bien grandes. */
  const EJEMPLO = { nombre_cliente: 'Alejandra', valor_total: '$1.246.000', monto_pendiente: '$1.200.000', saldo_pendiente: '$646.000', valor_recargo: '$46.000', recargo_diario: '$10.000', valor_manana: '$1.256.000', dias_mora: '12',
    fecha_vencimiento: '31 dic', fecha_siguiente: '15 ene', valor_prorroga: '$246.000', garantia_suma: '$160.000', garantia_total: '$1.320.000', monto_pagado: '$600.000', monto_compromiso: '$1.300.000', fecha_compromiso: 'vie 2 ene',
    hora_compromiso: '3:00 p. m.', telefono: '3001234567', enlace_pago: 'tugarantia.net' };

  /* ================================================================== medir */
  function medir() { if (!C) return; M = { dias: 90 }; pintarMedida(true); }
  const POCOS = 10;
  function pintarMedida(nuevo) {
    const hoy = C.hoy(), desde = M.dias ? X.mas(hoy, -M.dias) : '0000', costos = objeto(objeto(db().config).cobranzaCostos);
    const F = todasLasFilas().filter(f => f.fecha >= desde); let pr = [];
    losQuePrometieron().forEach(s => { pr = pr.concat(historiaDe(s).promesas.filter(p => p.fecha >= desde)); });
    const R = X.resumen(F, pr, hoy, costos), pct = v => v === null ? '—' : Math.round(v * 100) + ' %';
    /* «2 de 3» no es un 67 %: con pocos casos se dicen los casos, no el porcentaje. */
    const dato = u => '<div class="ca-dato"><div class="et">' + esc(u.et) + '</div><div class="nm">' + (u.b ? (u.b < POCOS ? u.a + ' de ' + u.b : pct(u.pct)) : '—') + '</div><div class="x">' + (u.b ? (u.b < POCOS ? 'todavía son pocos' : u.a + ' de ' + u.b) : 'todavía no hay') + '</div></div>';
    const tabla = (titulo, filas, nombre, orden, texto2) => { const L3 = filas.filter(f => nombre(f.clave)); if (orden) L3.sort((a, b) => orden.indexOf(a.clave) - orden.indexOf(b.clave));
      return '<div><div class="sub-h">' + titulo + '</div>' + (!L3.length ? '<p class="muted">Todavía no hay.</p>' : '<table class="ca-tabla"><thead><tr><th></th><th class="num">Mandados</th><th class="num">Pagaron</th><th class="num">Entró</th></tr></thead><tbody>' +
        L3.slice(0, 12).map(f => '<tr><td>' + esc(nombre(f.clave)) + (texto2 ? texto2(f.clave) : '') + '</td><td class="num">' + f.n + '</td><td class="num">' + f.pagaron + (f.n >= POCOS ? ' ' + gris('(' + pct(f.pagaron / f.n) + ')') : '') + '</td><td class="num">' + C.COP(f.monto) + '</td></tr>').join('') + '</tbody></table>') + '</div>'; };
    const AB = X.pruebasAB(R.porMensaje).slice(0, 6), ver = q => '<div><div class="ca-texto">' + conLlaves(elTexto(q.m)) + '</div><div class="ca-pie">Pagaron ' + q.r.pagaron + ' de ' + q.r.n + '</div></div>';
    const juicio = (a, b, j) => j.gana ? '<b>Funciona mejor ' + (j.gana === 'a' ? 'el primero' : 'el segundo') + '.</b> Quita el otro en la biblioteca.' : j.faltanA || j.faltanB ? 'Falta mandar ' + (j.faltanA ? cuantos(j.faltanA, 'vez', 'veces') + ' el primero' : '') + (j.faltanA && j.faltanB ? ' y ' : '') + (j.faltanB ? cuantos(j.faltanB, 'vez', 'veces') + ' el segundo' : '') + ' para saber cuál funciona mejor.' : 'Van parejos: la diferencia puede ser suerte.';
    const etapa = k => { const e = B.ETAPAS.find(x => x.id === k); return e ? e.et : ''; };
    /* «Primer mensaje · Compromiso» hay uno por etapa: se dice de cuál, y qué dice. */
    const suNombre = k => { const m = B.porId(k), e = m && etapa(m.etapa); return (e ? e + ': ' : '') + (e ? C.nombreDeMensaje(k).charAt(0).toLowerCase() + C.nombreDeMensaje(k).slice(1) : C.nombreDeMensaje(k)); };
    const loQueDice = k => { const m = B.porId(k); return m ? '<div class="muted">' + esc(elTexto(m).replace(/\{(\w+)\}/g, (_, q) => '[' + q.replace(/_/g, ' ') + ']')) + '</div>' : ''; };
    C.pintar('📊 Qué mensajes funcionan', '<div class="ca ca-ancho"><div class="ca-canales">' + [[30, '30 días'], [90, '90 días'], [0, 'Desde siempre']].map(d => boton('btn-sm ' + (M.dias === d[0] ? 'btn-negro' : 'btn-ghost'), 'medirPor(' + d[0] + ')', d[1])).join('') + '</div>' +
      (!R.medidos ? alerta('info', 'Todavía no hay mensajes que medir en ese tiempo. Se cuentan los de hace más de ' + X.DIAS_PAGO + ' días, que ya tuvieron tiempo de traer un pago.') :
        '<p class="muted" style="margin:0 0 10px">' + cuantos(R.medidos, 'mensaje o llamada', 'mensajes y llamadas') + '. Un pago cuenta para el último mensaje que recibió en los ' + X.DIAS_PAGO + ' días de antes, o para el que consiguió el compromiso.</p>') +
      '<div class="ca-datos">' + [R.respondieron, R.comprometieron, R.cumplieron, R.pagoWhatsapp, R.pagoSms, R.pagoLlamada].map(dato).join('') +
        '<div class="ca-dato"><div class="et">Mensajes por cada pago</div><div class="nm">' + (R.mensajesPorPago === null ? '—' : R.mensajesPorPago.toLocaleString('es-CO', { maximumFractionDigits: 1 })) + '</div><div class="x">' + cuantos(R.pagos, 'pago', 'pagos') + '</div></div>' +
        '<div class="ca-dato"><div class="et">Entró después de cobrar</div><div class="nm">' + C.COP(R.recuperado) + '</div><div class="x">' + (R.costoPorPeso === null ? 'pon abajo lo que cuesta cobrar' : 'cobrar cada $1.000 cuesta ' + C.COP(R.costoPorPeso * 1000)) + '</div></div></div>' +
      '<div class="ca-tablas">' + tabla('Por día de atraso', R.porEtapa, etapa, B.ETAPAS.map(e => e.id)) + tabla('Por tipo de cliente', R.porPerfil, k => B.PERFILES[k] ? B.PERFILES[k].et : '') + tabla('Por lo que busca el mensaje', R.porPrincipio, k => B.PRINCIPIOS[k] ? B.PRINCIPIOS[k].et : '') + tabla('Por mensaje', R.porMensaje, suNombre, null, loQueDice) + '</div>' +
      '<div class="sub-h">Uno contra otro</div>' + (AB.length ? AB.map(q => '<div class="ca-op"><b>' + esc(etapa(q.a.m.etapa) + ': ' + B.SITUACIONES[q.a.m.situacion].et.toLowerCase()) + '</b><div class="ca-ab">' + ver(q.a) + ver(q.b) + '</div><div style="margin-top:8px">' + juicio(q.a, q.b, q.juicio) + '</div></div>').join('') :
        '<p class="muted">Cada situación tiene dos mensajes con enfoques distintos, y el sistema los va repartiendo. Cuando los dos se hayan mandado, aquí sale cuál va ganando. Hacen falta ' + X.MINIMO_POR_LADO + ' envíos de cada uno para que no sea suerte.</p>') +
      '<div class="sub-h">Lo que te cuesta cobrar</div><div class="two"><div class="field"><label for="caCSms">Un SMS</label><input id="caCSms" type="text" inputmode="numeric" placeholder="$" value="' + (num(costos.sms) || '') + '"></div><div class="field"><label for="caCHora">Una hora de quien cobra</label><input id="caCHora" type="text" inputmode="numeric" placeholder="$" value="' + (num(costos.hora) || '') + '"></div></div>' +
      (C.mirando() ? '' : boton('btn-ghost btn-sm', 'guardarCostos()', 'Guardar')) + '<div class="help" style="margin-top:6px">Se cuentan 2 minutos por mensaje y 5 por llamada.</div></div>', !!nuevo);
  }
  function medirPor(d) { if (M) { M.dias = num(d); pintarMedida(); } }
  function guardarCostos() {
    const leer = id => { const e = C.el(id); return num(texto(e && e.value).replace(/\D/g, '').slice(0, 7)); }, d = db(); d.config = objeto(d.config);
    const antes = d.config.cobranzaCostos; d.config.cobranzaCostos = { sms: leer('caCSms'), hora: leer('caCHora') };
    if (!C.guardar()) { d.config.cobranzaCostos = antes; C.avisar('No quedó guardado. Recarga la página y vuelve a intentar.'); }
    pintarMedida();
  }

  /* ============================================================ para el equipo
     El asesor no tiene la cartera de Joan: ve lo que se le publicó (cuánto, qué día y en
     qué etapa va). Con eso alcanza para casi todos; el mensaje que pida otro dato no sale.
     Sus frenos de hora y de contactos siguen donde estaban: esto solo propone texto. */
  let Q = null;
  function deEquipo(p, o) {
    if (!p || p.tipo !== 'cliente' || !p.fecha_pago) return null;
    const hoy = o.hoy, f = texto(p.fecha_pago).slice(0, 10), dias = X.entre(f, hoy), varios = num(p.creditos) > 1;
    /* Con varios créditos la suma trae también lo que no ha vencido: se habla del primero,
       y la suma se le dice al asesor. */
    const suma = num(p.saldo_total !== null && p.saldo_total !== undefined ? p.saldo_total : p.saldo), plata = varios ? num(p.saldo) : suma;
    if (!isFinite(dias) || plata <= 0 || dias < -2) return null;
    /* La cifra es la del día en que se publicó. Vencido, sube cada día: la de ayer ya no es
       cierta y no se pone en un mensaje. Antes de la fecha no cambia. */
    const vieja = dias > 0 && diaDe(p.al_dia_de) !== hoy;
    const g = objeto(p.gestion), s = X.senalDe(g), senales = s && g.cuando ? [{ fecha: diaDe(g.cuando), senal: s }] : [];
    const h = { dias, credito: '', contactos: [], senales, pagos: [], promesas: X.promesasDe(g.tipo === 'promesa' && g.cuando ? [Object.assign({}, g, { fecha: diaDe(g.cuando) })] : [], [], hoy, o.hora), cerrados: [], prorrogas: [], abonos: [], quierePagar: '' };
    const pr = X.ultima(h.promesas, ['vigente', 'hoy', 'rota']);
    return { dias, vieja, al_dia: diaDe(p.al_dia_de), varios: varios ? { n: num(p.creditos), suma } : null, perfil: X.perfilDe(h, hoy, fechaLarga), sit: X.situacionDe(h, hoy), banderas: { menos90: dias < 90, pactado: !!pr && pr.estado !== 'rota' },
      /* No sabe si tiene la app: sin eso no se le manda un enlace que no pueda abrir. */
      datos: { nombre_cliente: o.nombre, valor_total: vieja ? null : o.COP(plata), dias_mora: dias > 0 ? String(dias) : null, fecha_vencimiento: fechaLarga(f), nombre_asesor: o.asesor, enlace_pago: null,
        monto_compromiso: pr && pr.monto ? o.COP(pr.monto) : null, fecha_compromiso: pr ? conDia(pr.fecha) : null, hora_compromiso: pr && X.horaBonita(pr.hora) || null } };
  }
  /** El bloque de arriba en «Escribirle a …» del asesor, y el primer texto. Vacío si no hay
      nada que cobrarle: entonces la pantalla es la de siempre. */
  function paraElEquipo(p, o) {
    const x = deEquipo(p, o); Q = null; if (!x) return null;
    Q = { x, o, id: texto(p.id), perfil: x.perfil.id, situacion: x.sit, objetivo: '', saltar: [] };
    sugerirEq();
    return { html: '<div id="caEquipo">' + vistaEq() + '</div>', llamar: '<div id="caEquipoLlamar" style="margin-top:14px">' + llamarEq() + '</div>', texto: Q.S.length ? Q.S[0].texto : '' };
  }
  const pedirEq = saltar => X.sugerir({ dias: Q.x.dias, canal: 'whatsapp', perfil: Q.perfil, situacion: Q.situacion, objetivo: Q.objetivo, datos: Q.x.datos, banderas: Q.x.banderas, contactos: [], hoy: Q.o.hoy, semilla: Q.id + '|' + Q.o.hoy, saltar });
  function sugerirEq() { Q.S = pedirEq(Q.saltar); if (!Q.S.length && Q.saltar.length) { Q.saltar = []; Q.S = pedirEq([]); } }
  /* La llamada va aparte y debajo del botón: en el celular, entre el mensaje escogido y
     «Abrir WhatsApp» no puede haber una pantalla de por medio. */
  const llamarEq = () => '<div class="ca"><details><summary>📞 Si prefieres llamar</summary>' + guionPara(Q.x.dias, Q.x.datos, false, Q.situacion) + '</details></div>';
  function pintarEq() { const c = Q.o.el('caEquipo'), l = Q.o.el('caEquipoLlamar'); if (c) c.innerHTML = vistaEq(); if (l) l.innerHTML = llamarEq(); if (Q.S[0]) ponerEq(Q.S[0].texto); }
  function vistaEq() {
    const P = B.PERFILES[Q.perfil], x = Q.x;
    const ojo = [x.vieja ? 'La cifra que tienes es del ' + fechaLarga(x.al_dia) + ' y ha subido desde entonces: estos mensajes no la dicen. Confírmala antes de cobrar.' : '',
      x.varios ? 'Tiene ' + x.varios.n + ' créditos. Esto habla del que vence primero; en total son ' + Q.o.COP(x.varios.suma) + '.' : ''].filter(Boolean);
    return '<div class="ca"><div class="sub-h" style="margin-top:0;border-top:0;padding-top:0">🧠 Para cobrarle hoy</div>' + (ojo.length ? alerta('info', ojo.map(esc).join('<br>')) : '') + '<div class="ca-campos ca-corto">' + campo('Cómo es', 'caEPerfil', "equipo('perfil',this.value)", opciones(B.PERFILES, Q.perfil)) + campo('En qué va', 'caESit', "equipo('situacion',this.value)", opciones(B.SITUACIONES, Q.situacion)) +
        campo('Qué buscas', 'caEObj', "equipo('objetivo',this.value)", opciones(B.OBJETIVOS, Q.objetivo, 'Lo que mejor funcione')) + '</div>' +
      '<div class="muted" style="margin-bottom:8px;font-size:12.5px">' + esc(P.estrategia) + '</div>' +
      (Q.S.length ? '' : '<p class="muted">Con los datos que tienes no hay un mensaje de estos para hoy. Usa uno de los de abajo.</p>') + sinEse(Q.objetivo, Q.S) +
      Q.S.map((q, i) => '<label class="permiso"><input type="radio" name="plEq" value="ca' + i + '"' + (i === 0 ? ' checked' : '') + ' onchange="CobranzaAsistente.equipoPon(' + i + ')"><span><b>' + esc(B.PRINCIPIOS[q.m.principio].et) + '</b><div class="muted" style="white-space:pre-line">' + esc(q.texto) + '</div></span></label>').join('') +
      (Q.saltar.length || pedirEq(Q.S.map(q => q.m.id)).length ? '<p style="margin:0 0 6px">' + boton('btn-ghost btn-sm', 'equipoOtros()', '↻ Ver otros') + '</p>' : '') + '</div>';
  }
  function ponerEq(t) { const c = Q && Q.o.el('txtEq'); if (c) c.value = t; }
  function equipo(que, v) {
    if (!Q || (que === 'perfil' ? !tiene(B.PERFILES, v) : que === 'situacion' ? !tiene(B.SITUACIONES, v) : que !== 'objetivo' || (v && !tiene(B.OBJETIVOS, v)))) return;
    Q[que] = v; Q.saltar = []; sugerirEq(); pintarEq();
  }
  function equipoOtros() { if (!Q) return; Q.saltar = Q.saltar.concat(Q.S.map(q => q.m.id)); sugerirEq(); pintarEq(); }
  function equipoPon(i) { if (Q && Q.S[i]) ponerEq(Q.S[i].texto); }

  function configurar(prestado) { C = prestado && prestado.puente && typeof prestado.puente.recibidoDelCredito === 'function' ? prestado : null; V = L = M = SABE = null; }
  return { configurar, abrir, elegir, escoger, escribir, otras, otroMensaje, copiar, mandado, mandarSMS, mandarApp, marcar, promesaPon, noPromesa, guardarPromesa,
    compromisos, prometido, pintarCompromisos, pintarAviso, biblioteca, bib, bibEditar, bibEscribir, bibGuardar, bibOriginal, bibCallar, medir, medirPor, guardarCostos,
    paraElEquipo, equipo, equipoPon, equipoOtros, alCerrar: () => { V = null; L = null; M = null; Q = null; }, listo: () => !!C,
    paraProbar: { pagosDe, historiaDe, mirar: (id, c) => mirar(socio(id), c), datosPara, estado: () => V, filas: todasLasFilas } };
});
