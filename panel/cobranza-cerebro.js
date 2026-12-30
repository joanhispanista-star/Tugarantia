/* ============================================================================
 * QUIÉN ES QUIÉN, QUÉ DECIRLE Y QUÉ FUNCIONÓ — 30 de diciembre de 2026
 *
 * Joan pidió que el sistema clasifique a los clientes por lo que hacen, sugiera el
 * mensaje, y aprenda de los resultados. Esto es esa parte, y solo esa: entran hechos
 * (pagos, contactos, lo que contestó) y salen respuestas. Sin pantalla, sin nube, sin
 * reloj propio: el día llega por parámetro, y por eso se puede probar.
 *
 * TRES DECISIONES QUE CONVIENE NO DESHACER:
 *
 *  1. EL PERFIL SALE DE HECHOS QUE SE PUEDEN SEÑALAR, y viaja con ellos (`porque`).
 *     Si no alcanzan, dice «todavía no se sabe». Un perfil inventado es peor que
 *     ninguno: quien cobra le cree a la pantalla.
 *  2. UN PAGO SE LE ANOTA AL ÚLTIMO MENSAJE antes de él, si fue en los 3 días
 *     siguientes, o al que consiguió el compromiso, si lo cumplió. Es una convención:
 *     nadie sabe por qué paga alguien. Lo que importa es que sea la misma para todos.
 *  3. NO HAY GANADOR CON POCOS CASOS. Hasta 30 envíos de cada uno y 95 % de seguridad,
 *     se dice cuántos faltan. Con veinte clientes, el azar se disfraza de resultado.
 *
 * Vigila: pruebas/cobranza-cerebro.test.js
 * ========================================================================== */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./cobranza-biblioteca.js'));
  else raiz.CobranzaCerebro = raiz.CobranzaBiblioteca ? fabrica(raiz.CobranzaBiblioteca) : null;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B) {
  'use strict';

  var DIAS_PAGO = 3, DIAS_RESPUESTA = 7, MINIMO_POR_LADO = 30, SEGURIDAD = 0.95;

  /* --------------------------------------------------------------- las fechas
     Todo va en AAAA-MM-DD y se resta en UTC: así un día siempre mide un día. */
  function lista(v) { return Array.isArray(v) ? v : []; }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function dia(v) { var m = /^\d{4}-\d{2}-\d{2}/.exec(String(v || '')); return m ? m[0] : ''; }
  function msDe(iso) { return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); }
  function entre(a, b) { a = dia(a); b = dia(b); return a && b ? Math.round((msDe(b) - msDe(a)) / 86400000) : NaN; }
  function mas(iso, n) { return new Date(msDe(dia(iso)) + n * 86400000).toISOString().slice(0, 10); }
  function porFecha(a, b) { return String(a.cuando || a.fecha).localeCompare(String(b.cuando || b.fecha)); }

  /* ================================================== lo que contestó el cliente
     Cada señal se guarda con un `tipo` que el CRM YA conoce (TIPOS_GESTION), para que
     todas las pantallas de hoy la sigan entendiendo; lo fino va en `senal`. La nube del
     equipo solo recibe tipo y nota: ahí viaja la `frase` al comienzo de la nota, y de
     ahí se vuelve a leer. */
  var SENALES = {
    promesa:     { et: 'Se comprometió', ic: '🤝', tipo: 'promesa', responde: true },
    quiere:      { et: 'Quiere pagar, pide cómo', ic: '🙋', tipo: 'contesto', frase: 'Quiere pagar', responde: true },
    ya_pago:     { et: 'Dice que ya pagó', ic: '💵', tipo: 'ya_pago', responde: true },
    sin_plata:   { et: 'Dice que no tiene', ic: '🪙', tipo: 'contesto', frase: 'Dice que no tiene para pagar', responde: true },
    negociar:    { et: 'Pide rebaja o plazo', ic: '⚖️', tipo: 'contesto', frase: 'Pide rebaja o más plazo', responde: true },
    despues:     { et: 'Dice «después»', ic: '🔁', tipo: 'volver', frase: 'Dice que después, sin fecha', responde: true },
    duda:        { et: 'Duda que seamos nosotros', ic: '❓', tipo: 'contesto', frase: 'Duda que seamos nosotros', responde: true },
    contesto:    { et: 'Contestó otra cosa', ic: '✅', tipo: 'contesto', responde: true },
    leyo:        { et: 'Leyó y no respondió', ic: '👀', tipo: 'no_contesta', frase: 'Leyó y no respondió', responde: false },
    no_contesta: { et: 'No contestó', ic: '📵', tipo: 'no_contesta', responde: false },
    canal:       { et: 'Prefiere otro canal u hora', ic: '🕒', tipo: 'novedad', frase: 'Prefiere otro canal u otra hora', responde: true },
    reclamo:     { et: 'Reclama o no lo reconoce', ic: '⚠️', tipo: 'novedad', frase: 'Reclama o no reconoce el crédito', responde: true }
  };
  var ORDEN_SENALES = ['promesa', 'quiere', 'ya_pago', 'sin_plata', 'negociar', 'despues', 'duda', 'contesto', 'leyo', 'no_contesta', 'canal', 'reclamo'];
  var POR_TIPO = { promesa: 'promesa', ya_pago: 'ya_pago', no_contesta: 'no_contesta', contesto: 'contesto', volver: 'despues' };

  /** Qué dijo, mirando una gestión de cualquier época. Vacío si no habla de un cobro. */
  function senalDe(g) {
    if (!g) return '';
    if (g.senal && SENALES[g.senal]) return g.senal;
    var nota = String(g.nota || '');
    for (var i = 0; i < ORDEN_SENALES.length; i++) {
      var f = SENALES[ORDEN_SENALES[i]].frase;
      if (f && nota.indexOf(f) === 0) return ORDEN_SENALES[i];
    }
    return POR_TIPO[g.tipo] || '';
  }

  /* ============================================================ los compromisos
     Hasta hoy el monto y el día quedaban SOLO dentro de una frase («prometió $240.000
     para el 02 ene 2027»): nadie avisaba ese día ni sabía si cumplió. Ahora van en
     `promesa`, y los de antes se leen de su frase, que siempre la escribió el CRM. */
  var MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12 };
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function horaBonita(h) {
    var m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); if (!m) return '';
    var x = +m[1]; if (x > 23) return '';
    return (x % 12 || 12) + ':' + m[2] + (x < 12 ? ' a. m.' : ' p. m.');
  }
  function leerPromesa(g) {
    if (!g || g.tipo !== 'promesa') return null;
    if (g.promesa && dia(g.promesa.fecha)) return { monto: num(g.promesa.monto), fecha: dia(g.promesa.fecha), hora: String(g.promesa.hora || '') };
    var t = String(g.nota || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    var f = /para el (\d{1,2})\s*(?:de\s+)?([a-z]{3})[a-z]*\.?\s*(?:de\s+)?(\d{4})/.exec(t);
    if (!f || !MESES[f[2]]) return null;
    var m = /prometio\s*\$?\s*([\d.,]+)/.exec(t);
    var h = /a las (\d{1,2}):(\d{2})\s*([ap])/.exec(t), hora = '';
    if (h) { var x = (+h[1] % 12) + (h[3] === 'p' ? 12 : 0); hora = dos(x) + ':' + h[2]; }
    return { monto: m ? num(m[1].replace(/\D/g, '')) : 0, fecha: f[3] + '-' + dos(MESES[f[2]]) + '-' + dos(+f[1]), hora: hora };
  }

  /**
   * Cada compromiso con lo que pasó:
   *   vigente   todavía no llega el día
   *   hoy       es hoy (`paso` dice si ya pasó la hora)
   *   cumplida  pagó ese valor a más tardar ese día
   *   tarde     lo pagó, después
   *   parte     pagó menos de lo que dijo, y ya se pasó el día
   *   rota      se pasó el día y no pagó nada
   *   cambiada  antes de ese día acordaron otra fecha: no es un incumplimiento
   * Cuenta con holgura de 10 %: quien dijo 240.000 y pagó 236.000 cumplió.
   */
  function promesasDe(gestiones, pagos, hoy, hora) {
    var P = lista(gestiones).map(function (g) {
      var p = leerPromesa(g);
      return p ? { id: g.id || '', hecha: dia(g.fecha) || dia(g.cuando), cuando: g.cuando || g.fecha || '', monto: p.monto, fecha: p.fecha, hora: p.hora } : null;
    }).filter(Boolean).sort(porFecha);
    return P.map(function (p, i) {
      var sig = P[i + 1], entro = 0, aTiempo = 0;
      lista(pagos).forEach(function (x) {
        /* Cada pago es del último compromiso hecho hasta ese día: si no, al cambiar la
           fecha el mismo pago contaría como dos promesas cumplidas. */
        var f = dia(x.fecha); if (!f || f < p.hecha || (sig && f >= sig.hecha)) return;
        entro += num(x.monto); if (f <= p.fecha) aTiempo += num(x.monto);
      });
      var pide = p.monto > 0 ? p.monto * 0.9 : 1, estado;
      if (aTiempo >= pide) estado = 'cumplida';
      else if (sig && sig.hecha <= p.fecha) estado = 'cambiada';
      else if (p.fecha > hoy) estado = 'vigente';
      else if (p.fecha === hoy) estado = 'hoy';
      else if (entro >= pide) estado = 'tarde';
      else estado = entro > 0 ? 'parte' : 'rota';
      return { id: p.id, hecha: p.hecha, cuando: p.cuando, monto: p.monto, fecha: p.fecha, hora: p.hora, estado: estado, pagado: entro,
               paso: estado === 'hoy' && !!p.hora && !!hora && hora > p.hora };
    });
  }
  function ultima(promesas, estados) {
    var L = lista(promesas).filter(function (p) { return estados.indexOf(p.estado) >= 0; });
    return L[L.length - 1] || null;
  }

  /* ================================================================ el perfil
     `h`: los hechos de una persona. Lo arma cobranza-asistente.js desde la cartera:
       dias        días desde su fecha (negativo si no ha llegado)
       cerrados    [{aTiempo, diasTarde}] los créditos y las cuotas que ya pagó, el más nuevo primero
       credito     el de este cobro
       prorrogas   [{fecha}]   abonos [{fecha}]   pagos [{fecha, monto, credito}]
       contactos   [{fecha, canal, id, clase}] lo que se le ha escrito o llamado. clase: nada si fue
                   para cobrar; 'gracias' u 'otro' si no, y entonces no cuenta como cobro sin respuesta
       senales     [{fecha, senal}] lo que ha contestado
       promesas    lo que devuelve promesasDe
       quierePagar el día en que tocó «Pagar crédito» en su app, o vacío */
  function deCobro(x) { return !!x && !x.clase; }
  function ordenar(L) { return lista(L).slice().sort(porFecha); }
  function enDias(L, hoy, n) { return lista(L).filter(function (x) { var d = entre(x.fecha, hoy); return d >= 0 && d <= n; }); }
  function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }

  /** Los contactos, en días distintos, después de lo último que contestó o pagó. */
  function sinRespuesta(h) {
    var ult = '';
    lista(h.senales).forEach(function (s) { if (SENALES[s.senal] && SENALES[s.senal].responde && dia(s.fecha) > ult) ult = dia(s.fecha); });
    lista(h.pagos).forEach(function (p) { if (dia(p.fecha) > ult) ult = dia(p.fecha); });
    var dias = {};
    lista(h.contactos).filter(deCobro).forEach(function (c) { var f = dia(c.fecha); if (f && f > ult) dias[f] = true; });
    return Object.keys(dias).sort();
  }

  function perfilDe(h, hoy, fmt) {
    var F = fmt || function (x) { return x; };
    var S = ordenar(h.senales), ult = S[S.length - 1] || null;
    var cer = lista(h.cerrados), ult3 = cer.slice(0, 3), tarde3 = ult3.filter(function (c) { return !c.aTiempo; }).length;
    var aTiempo = cer.filter(function (c) { return c.aTiempo; }).length, tarde = cer.length - aTiempo;
    var rotas = lista(h.promesas).filter(function (p) { return p.estado === 'rota' || p.estado === 'parte'; })
      .filter(function (p) { return entre(p.fecha, hoy) <= 90; });
    var enMora = num(h.dias) > 0;
    function de(cual, n) { return enDias(S.filter(function (s) { return s.senal === cual; }), hoy, n); }
    var R = [];
    function va(id, porque) { R.push({ id: id, porque: porque.filter(Boolean) }); }

    var app = h.quierePagar && entre(h.quierePagar, hoy) >= 0 && entre(h.quierePagar, hoy) <= 3;
    var pidio = ult && ult.senal === 'quiere' && entre(ult.fecha, hoy) <= 5;
    if (app || pidio) va('facilidad', [app && 'Tocó «Pagar crédito» en la app el ' + F(dia(h.quierePagar)), pidio && 'Dijo que quiere pagar el ' + F(dia(ult.fecha))]);

    var duda = de('duda', 30).pop();
    if (duda && !lista(h.pagos).some(function (p) { return dia(p.fecha) >= dia(duda.fecha); })) va('desconfia', ['Preguntó si de verdad éramos nosotros el ' + F(dia(duda.fecha))]);

    if (rotas.length >= 2) va('promete', [rotas.length + ' compromisos vencidos sin completar en 90 días', 'El último era para el ' + F(rotas[rotas.length - 1].fecha)]);

    var no = de('sin_plata', 30).pop(), pro = enDias(h.prorrogas, hoy, 30).pop(), abo = enDias(h.abonos, hoy, 30).pop();
    if (no || pro || abo) va('dificultad', [no && 'Dijo que no tiene para pagar el ' + F(dia(no.fecha)), pro && 'Pagó una prórroga el ' + F(dia(pro.fecha)), abo && 'Abonó una parte el ' + F(dia(abo.fecha))]);

    var neg = de('negociar', 10).pop();
    if (neg) va('negocia', ['Pidió rebaja o plazo el ' + F(dia(neg.fecha))]);

    var mudos = sinRespuesta(h);
    if (mudos.length >= 3) va('evita', [mudos.length + ' contactos seguidos sin respuesta, desde el ' + F(mudos[0])]);

    if (ult3.length >= 2 && tarde3 >= 2) va('reincide', ['Pagó tarde ' + tarde3 + ' de sus últimos ' + ult3.length + ' pagos']);

    var desp = de('despues', 60);
    var siempre4 = cer.length >= 2 && cer.every(function (c) { return !c.aTiempo && num(c.diasTarde) >= 4; });
    if (desp.length >= 2 || siempre4) va('aplaza', [desp.length >= 2 && 'Dijo «después», sin fecha, ' + desp.length + ' veces en dos meses', siempre4 && 'Siempre ha pagado pasado el cuarto día']);

    if (enMora && cer.length && tarde && !de('sin_plata', 90).length) {
      va('de_ultimo', ['Ya ha hecho ' + plural(cer.length, 'pago', 'pagos') + ', y ' + (cer.length === 1 ? 'fue' : tarde === 1 ? 'uno fue' : tarde + ' fueron') + ' tarde', 'No ha dicho que no tenga']);
    }

    /* A quien siempre cumplió y hoy se pasó, lo más probable es que se le olvidó. */
    var trasAviso = lista(h.pagos).filter(function (p) {
      return lista(h.contactos).filter(deCobro).some(function (c) { var d = entre(c.fecha, p.fecha); return d >= 0 && d <= DIAS_PAGO; });
    }).length;
    if (enMora && aTiempo >= 1 && !tarde) va('olvida', ['Siempre había pagado en su fecha (' + plural(aTiempo, 'pago', 'pagos') + ')']);
    else if (trasAviso && !rotas.length) va('olvida', ['Ha pagado ' + (trasAviso === 1 ? 'una vez' : trasAviso + ' veces') + ' en los 3 días siguientes a un mensaje']);

    if (!enMora && aTiempo >= 2 && !tarde) va('cumple', ['Ha hecho ' + aTiempo + ' pagos en su fecha y ninguno tarde']);

    if (rotas.length === 1) va('promete', ['Se comprometió para el ' + F(rotas[0].fecha) + ' y no completó']);

    if (!R.length) return { id: 'nuevo', porque: [cer.length ? 'Todavía no hay un comportamiento que se repita' : 'Es su primer crédito y casi no hay historia'], tambien: [] };
    /* Al que cumple y todavía no le llega la fecha, eso es lo que más importa de él. */
    var primero = R[0];
    if (primero.id === 'olvida') primero = R.filter(function (r) { return r.id === 'cumple'; })[0] || primero;
    return { id: primero.id, porque: primero.porque, tambien: R.filter(function (r) { return r !== primero && r.id !== primero.id; }) };
  }

  /* ========================================== en qué va la conversación con él */
  function situacionDe(h, hoy) {
    var S = ordenar(h.senales), ult = S[S.length - 1] || null, C = ordenar(h.contactos);
    /* Las gracias son por este crédito: a quien pagó otro y debe este no se le dan. */
    var P = ordenar(h.pagos).filter(function (p) { return num(h.dias) <= 0 || !p.credito || !h.credito || p.credito === h.credito; });
    var pago = P[P.length - 1], hace = ult ? entre(ult.fecha, hoy) : 999;
    var et = B.etapaDe(h.dias) || B.ETAPAS[0];
    var yaSeLasDio = pago && lista(h.contactos).some(function (c) { return dia(c.fecha) > dia(pago.fecha) || (c.clase === 'gracias' && dia(c.fecha) >= dia(pago.fecha)); });
    if (pago && entre(pago.fecha, hoy) >= 0 && entre(pago.fecha, hoy) <= 3 && !yaSeLasDio && !(ult && dia(ult.fecha) > dia(pago.fecha))) return 'gracias';
    /* Lo último que dijo pide su propia respuesta, y no otro cobro. */
    if (ult && ['ya_pago', 'canal', 'reclamo'].indexOf(ult.senal) >= 0 && hace <= 3) return ult.senal;
    if ((h.quierePagar && entre(h.quierePagar, hoy) >= 0 && entre(h.quierePagar, hoy) <= 3) || (ult && ult.senal === 'quiere' && hace <= 5)) return 'quiere';
    var rota = ultima(h.promesas, ['rota', 'parte']), nueva = ultima(h.promesas, ['vigente', 'hoy']);
    /* «No tengo», dicho DESPUÉS de dar la fecha, la deja sin piso: se le ofrece otra salida
       y no se le recuerda lo que ya dijo que no puede. */
    var seEcho = nueva && ult && (ult.senal === 'sin_plata' || ult.senal === 'negociar') && hace <= 10 &&
      (dia(ult.fecha) > nueva.hecha || (/T/.test(nueva.cuando) && dia(ult.fecha) === nueva.hecha && String(ult.cuando || '') > String(nueva.cuando)));
    if (nueva && !seEcho) return nueva.paso ? 'rompio' : 'quedo';
    if (rota && entre(rota.fecha, hoy) <= 30 && !(pago && dia(pago.fecha) > rota.fecha)) return 'rompio';
    if (ult && (ult.senal === 'sin_plata' || ult.senal === 'negociar') && hace <= 10) return 'sin_plata';
    if (ult && ult.senal === 'leyo' && hace <= 7) return 'leyo';
    if ((ult && ult.senal === 'no_contesta' && hace <= 7) || sinRespuesta(h).length >= 2) return 'no_contesta';
    /* El primer mensaje de ESTA etapa: lo que se dijo en otra ya no cuenta. */
    var desde = mas(hoy, -Math.max(0, num(h.dias) - Math.max(et.desde, -2)));
    return C.some(function (c) { return deCobro(c) && dia(c.fecha) >= desde && dia(c.fecha) <= hoy; }) ? 'sigue' : 'inicio';
  }

  /* ============================================================ qué funcionó
     Una fila por contacto, con lo que pasó después. */
  function filasDe(c) {
    var C = ordenar(c.contactos).filter(deCobro), S = ordenar(c.senales), P = ordenar(c.pagos).map(function (p) { return { fecha: dia(p.fecha), monto: num(p.monto), dado: false }; });
    var F = C.map(function (x, i) {
      var f = dia(x.fecha), sig = C[i + 1] ? dia(C[i + 1].fecha) : '9999-12-31';
      /* Dos el mismo día: lo que pase es del último. */
      function mio(d, tope) { return d >= f && d < sig && entre(f, d) <= tope; }
      var dijo = S.filter(function (s) { return SENALES[s.senal] && SENALES[s.senal].responde && mio(dia(s.fecha), DIAS_RESPUESTA); });
      var pr = dijo.some(function (s) { return s.senal === 'promesa'; }) ? lista(c.promesas).filter(function (p) { return p.hecha >= f && p.hecha < sig; })[0] : null;
      var m = B.porId(x.id), et = x.dias === undefined || x.dias === null || x.dias === '' ? null : B.etapaDe(x.dias);
      return { cliente: c.id, id: x.id || '', canal: x.canal || '', fecha: f, etapa: et ? et.id : '', perfil: x.perfil || '',
        principio: m ? m.principio : '', situacion: m ? m.situacion : '', respondio: dijo.length > 0, comprometio: !!pr, _p: pr, pago: 0, enDias: null,
        _sig: sig };
    });
    /* Primero los compromisos cumplidos: ese pago es del mensaje que los consiguió. */
    F.forEach(function (x) {
      if (!x._p) return;
      P.forEach(function (p) {
        if (p.dado || p.fecha < x.fecha || p.fecha > mas(x._p.fecha, 1)) return;
        p.dado = true; x.pago += p.monto; if (x.enDias === null) x.enDias = entre(x.fecha, p.fecha);
      });
    });
    F.forEach(function (x) {
      P.forEach(function (p) {
        if (p.dado || p.fecha < x.fecha || p.fecha >= x._sig || entre(x.fecha, p.fecha) > DIAS_PAGO) return;
        p.dado = true; x.pago += p.monto; if (x.enDias === null) x.enDias = entre(x.fecha, p.fecha);
      });
      delete x._p; delete x._sig;
    });
    return F;
  }
  /** Una fila se cuenta cuando ya tuvo sus tres días, o si ya pagó. La de hoy no ha tenido
      tiempo: contarla como fracaso castigaría siempre a lo último que se mandó. */
  function madura(x, hoy) { return x.pago > 0 || entre(x.fecha, hoy) > DIAS_PAGO; }

  function contar(filas, clave) {
    var r = {};
    filas.forEach(function (x) {
      var k = clave(x); if (!k) return;
      var y = r[k] = r[k] || { clave: k, n: 0, respondieron: 0, comprometieron: 0, pagaron: 0, monto: 0 };
      y.n++; y.monto += x.pago;
      if (x.respondio) y.respondieron++;
      if (x.comprometio) y.comprometieron++;
      if (x.pago > 0) y.pagaron++;
    });
    return Object.keys(r).map(function (k) { return r[k]; }).sort(function (a, b) { return b.n - a.n; });
  }

  /**
   * Los indicadores del encargo. Cada uno dice sobre cuántos se midió; sin casos,
   * `pct` es null y la pantalla dice que todavía no hay, no «0 %».
   */
  function resumen(filas, promesas, hoy, costos) {
    var M = filas.filter(function (x) { return madura(x, hoy); });
    function pct(a, b) { return b ? a / b : null; }
    function cuantos(L, f) { return L.filter(f).length; }
    var paga = function (x) { return x.pago > 0; };
    var w = M.filter(function (x) { return x.canal === 'whatsapp'; }), ll = M.filter(function (x) { return x.canal === 'llamada'; }), sm = M.filter(function (x) { return x.canal === 'sms'; });
    var venc = lista(promesas).filter(function (p) { return ['cumplida', 'tarde', 'parte', 'rota'].indexOf(p.estado) >= 0; });
    var cumplidas = cuantos(venc, function (p) { return p.estado === 'cumplida'; });
    var recuperado = M.reduce(function (t, x) { return t + x.pago; }, 0), pagos = cuantos(M, paga);
    var k = costos || {}, hora = num(k.hora) / 60;
    var gasto = M.reduce(function (t, x) {
      return t + (x.canal === 'sms' ? num(k.sms) : x.canal === 'voz' ? num(k.voz) : x.canal === 'llamada' ? hora * (num(k.minLlamada) || 5) : hora * (num(k.minMensaje) || 2));
    }, 0);
    function uno(et, a, b, nota) { return { et: et, pct: pct(a, b), a: a, b: b, nota: nota || '' }; }
    return {
      total: filas.length, medidos: M.length,
      respondieron: uno('Contestaron', cuantos(M, function (x) { return x.respondio; }), M.length),
      comprometieron: uno('Dieron día para pagar', cuantos(M, function (x) { return x.comprometio; }), M.length),
      cumplieron: uno('Cumplieron ese día', cumplidas, venc.length),
      pagoWhatsapp: uno('Pagaron después de un WhatsApp', cuantos(w, paga), w.length),
      pagoSms: uno('Pagaron después de un SMS', cuantos(sm, paga), sm.length),
      pagoLlamada: uno('Pagaron después de una llamada', cuantos(ll, paga), ll.length),
      mensajesPorPago: pagos ? M.length / pagos : null, pagos: pagos, recuperado: recuperado,
      /* Sin precios no se inventa un costo: falta el dato y se dice. */
      costoPorPeso: recuperado > 0 && (num(k.hora) || num(k.sms)) ? gasto / recuperado : null, gasto: gasto,
      porEtapa: contar(M, function (x) { return x.etapa; }), porPerfil: contar(M, function (x) { return x.perfil; }),
      porMensaje: contar(M, function (x) { return x.id; }), porPrincipio: contar(M, function (x) { return x.principio; })
    };
  }

  /* --------------------------------------------------------- ¿cuál va ganando?
     La probabilidad de que A sea mejor que B, dadas las veces que cada uno trajo un pago.
     Cuenta exacta con dos distribuciones beta (parten iguales, 1 y 1). */
  function lgama(z) {
    var g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
    var x = z, t = z + 5.5; t -= (z + 0.5) * Math.log(t);
    var s = 1.000000000190015;
    for (var j = 0; j < 6; j++) s += g[j] / ++x;
    return -t + Math.log(2.5066282746310005 * s / z);
  }
  function lbeta(a, b) { return lgama(a) + lgama(b) - lgama(a + b); }
  function probMejor(a, b) {
    var aa = a.pagaron + 1, ba = a.n - a.pagaron + 1, ab = b.pagaron + 1, bb = b.n - b.pagaron + 1, s = 0;
    for (var i = 0; i < aa; i++) s += Math.exp(lbeta(ab + i, ba + bb) - Math.log(ba + i) - lbeta(1 + i, ba) - lbeta(ab, bb));
    return Math.min(1, Math.max(0, s));
  }
  function comparar(a, b) {
    var p = probMejor(a, b), faltanA = Math.max(0, MINIMO_POR_LADO - a.n), faltanB = Math.max(0, MINIMO_POR_LADO - b.n);
    var gana = !faltanA && !faltanB && p >= SEGURIDAD ? 'a' : !faltanA && !faltanB && 1 - p >= SEGURIDAD ? 'b' : '';
    return { prob: p, gana: gana, faltanA: faltanA, faltanB: faltanB };
  }
  /** Las parejas que ya tienen envíos de los dos lados: el A y el B de cada situación. */
  function pruebasAB(porMensaje) {
    var g = {};
    lista(porMensaje).forEach(function (x) {
      var m = B.porId(x.clave); if (!m || m.perfil) return;
      var k = m.id.replace(/\.[a-j]$/, ''); (g[k] = g[k] || []).push({ m: m, r: x });
    });
    return Object.keys(g).filter(function (k) { return g[k].length >= 2; }).map(function (k) {
      var L = g[k].sort(function (x, y) { return y.r.n - x.r.n; });
      return { a: L[0], b: L[1], juicio: comparar(L[0].r, L[1].r) };
    }).sort(function (x, y) { return (y.a.r.n + y.b.r.n) - (x.a.r.n + x.b.r.n); });
  }

  /* ================================================================ aprender
     Con pocos envíos, un mensaje casi no tiene historia propia: se le presta la de su
     enfoque en esa parte de la mora, y a ese la de todos. A medida que junta casos, pesa
     más lo suyo. Así aprende con veinte clientes y no solo con veinte mil. */
  function tramo(etapa) { return etapa === 'antes' || etapa === 'hoy' ? 'a' : etapa === 'd1' || etapa === 'd2' || etapa === 'd4' ? 'b' : 'c'; }
  function aprender(filas, hoy) {
    var M = lista(filas).filter(function (x) { return madura(x, hoy); });
    var t = { n: 0, s: 0 }, pr = {}, ms = {};
    M.forEach(function (x) {
      var ok = x.pago > 0 ? 1 : 0; t.n++; t.s += ok;
      if (x.principio) { var k = x.principio + tramo(x.etapa); (pr[k] = pr[k] || { n: 0, s: 0 }).n++; pr[k].s += ok; }
      if (x.id) { (ms[x.id] = ms[x.id] || { n: 0, s: 0 }).n++; ms[x.id].s += ok; }
    });
    var base = (t.s + 1) / (t.n + 4);
    return { base: base, n: t.n, de: function (m, etapa) {
      var p = pr[m.principio + tramo(etapa)] || { n: 0, s: 0 }, x = ms[m.id] || { n: 0, s: 0 };
      var delEnfoque = (p.s + 6 * base) / (p.n + 6);
      return { tasa: (x.s + 8 * delEnfoque) / (x.n + 8), n: x.n, pagaron: x.s, a: x.s + 8 * delEnfoque, b: x.n - x.s + 8 * (1 - delEnfoque) };
    } };
  }

  /* El azar, con semilla: el mismo cliente ve lo mismo todo el día, y entre clientes
     cambia. Eso es lo que reparte el A y el B sin que nadie tenga que acordarse. */
  function azar(semilla) {
    var h = 2166136261, s = String(semilla);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { h += 0x6D2B79F5; var t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function gama(k, r) {
    if (k < 1) return gama(k + 1, r) * Math.pow(r() || 1e-9, 1 / k);
    var d = k - 1 / 3, c = 1 / Math.sqrt(9 * d), x, v, u;
    for (var i = 0; i < 200; i++) {
      x = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r()); v = Math.pow(1 + c * x, 3);
      if (v <= 0) continue;
      u = r() || 1e-9;
      if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
    return d;
  }
  function beta(a, b, r) { var x = gama(a, r), y = gama(b, r); return x / (x + y); }

  /* ================================================================ sugerir */
  /* Estos cuatro se le pueden decir a cualquiera. Los demás dan algo por hecho («quedamos
     en…», «gracias por contarnos»), y a quien no le pasó le suenan a error: solo salen en
     su situación, o si quien cobra la escoge a mano. */
  var PARA_TODOS = ['inicio', 'sigue', 'persuade', 'corto'];
  /* «Gracias», «quedamos en…», «ya pagué»: ni salen en otro caso, ni otro sale en el suyo. */
  function propia(sit) { return sit === 'gracias' || !!B.SITUACIONES[sit].extra; }
  function cuadra(m, sit) {
    if (m.situacion === sit) return true;
    if (propia(sit) || propia(m.situacion)) return false;
    /* A quien ya dijo que paga no se le vuelve a cobrar, tampoco con los de su perfil. */
    if (sit === 'quiere') return false;
    if (m.perfil) return true;
    if ((sit === 'no_contesta' && m.situacion === 'leyo') || (sit === 'leyo' && m.situacion === 'no_contesta')) return true;
    return PARA_TODOS.indexOf(m.situacion) >= 0;
  }
  /**
   * @param o {dias, canal, perfil, situacion, objetivo, datos, banderas, contactos, hoy,
   *           sabe (lo de aprender), semilla, cuantos, saltar:[ids]}
   * @returns [{m, texto, porque:[…]}] el mejor primero, y con enfoques distintos: tres
   *          mensajes que dicen lo mismo no son tres opciones.
   */
  function sugerir(o) {
    var et = B.etapaDe(o.dias); if (!et) return [];
    var perfil = B.PERFILES[o.perfil] || B.PERFILES.nuevo, sit = o.situacion || 'inicio';
    var todos = B.elegibles({ canal: o.canal, etapa: et.id, datos: o.datos, banderas: o.banderas }).filter(function (m) { return !m.perfil || m.perfil === o.perfil; });
    var L = todos.filter(function (m) { return cuadra(m, sit); });
    /* Si en su situación no alcanzan (los SMS son pocos), se completa con los de cualquiera.
       A quien ya quiere pagar, solo si no hay ninguno: es mejor uno que otro cobro. */
    /* Y si está esperando su página de pago, quien falta es la casa: ni un cobro, ni
       mandarlo otra vez a la app donde ya la pidió. */
    if (sit === 'quiere' && o.banderas && o.banderas.espera) L = L.filter(function (m) { return m.si === 'espera'; });
    else if (L.length < (sit === 'quiere' ? 1 : 3) && !propia(sit)) L = L.concat(todos.filter(function (m) { return PARA_TODOS.indexOf(m.situacion) >= 0 && L.indexOf(m) < 0; }));
    var conObjetivo = o.objetivo ? L.filter(function (m) { return m.objetivo === o.objetivo; }) : [];
    if (conObjetivo.length) L = conObjetivo;
    /* El «Evita» de su perfil se cumple solo: esos van de últimos, y a quien acaba de decir
       que no tiene, ni de últimos. No cuando ya dijo que paga: ahí sí hay que decirle el
       valor. Y si quien cobra pidió un objetivo, manda él. */
    var suPerfil = sit === 'quiere' || propia(sit) ? '' : o.perfil, nunca = !!B.SITUACIONES[sit].no && !conObjetivo.length;
    function malo(m) { return !conObjetivo.length && B.choca(m, suPerfil, sit); }

    var usados = {}, ultPrin = '';
    ordenar(o.contactos).forEach(function (c) {
      var m = B.porId(c.id); if (!m) return;
      if (entre(c.fecha, o.hoy) <= 30) usados[c.id] = dia(c.fecha);
      ultPrin = m.principio;
    });
    var r = azar(o.semilla || ''), saltar = lista(o.saltar), sabe = o.sabe || aprender([], o.hoy);
    var P = L.map(function (m) {
      var pts = 0, porque = [];
      if (m.situacion === sit) { pts += 40; porque.push(B.SITUACIONES[sit].et); }
      if (m.perfil) { pts += 30; porque.push('Escrito para este perfil'); }
      var is = perfil.situaciones.indexOf(m.situacion); if (is >= 0) pts += 16 - 5 * is;
      var ip = perfil.principios.indexOf(m.principio); if (ip >= 0) { pts += 12 - 3 * ip; if (!m.perfil) porque.push(B.PRINCIPIOS[m.principio].et + ' le va a este perfil'); }
      var t = sabe.de(m, et.id);
      pts += Math.max(-20, Math.min(20, 60 * (beta(Math.max(0.05, t.a), Math.max(0.05, t.b), r) - sabe.base)));
      if (t.n >= 10) porque.push('Con este pagaron ' + t.pagaron + ' de ' + t.n);
      if (m.principio === ultPrin) pts -= 8;
      /* Repetirle el valor, el día y la hora es lo que hace de eso un compromiso. */
      if (sit === 'quedo' && m.llaves.indexOf('hora_compromiso') >= 0) pts += 20;
      return { m: m, pts: pts, porque: porque, visto: saltar.indexOf(m.id) >= 0, malo: malo(m) };
    }).sort(function (a, b) { return b.pts - a.pts || a.m.id.localeCompare(b.m.id); });

    /* El orden en que entran es el orden en que salen: la suerte con que aprende mueve los
       de un mismo grupo, nunca pone uno cualquiera por encima del suyo.
       Primero lo escrito para su caso o para su perfil, con enfoques distintos y que no le
       hayan mandado este mes; si no alcanza, lo que le sirve a cualquiera; y de último, uno
       que ya recibió. Dos veces la prórroga tampoco son dos opciones. */
    var van = [], n = o.cuantos || 3;
    function sirve(x) { return !usados[x.m.id] && !x.malo; }
    function suyo(x) { return sirve(x) && (x.m.situacion === sit || !!x.m.perfil) && otraSalida(x); }
    function iguales(x) { return van.filter(function (y) { return y.m.principio === x.m.principio; }).length; }
    function distinto(x) { return !iguales(x); }
    function prorroga(x) { return x.m.llaves.indexOf('valor_prorroga') >= 0; }
    function otraSalida(x) { return !prorroga(x) || !van.some(prorroga); }
    [function (x) { return suyo(x) && distinto(x); }, function (x) { return suyo(x) && iguales(x) < 2; }, function (x) { return sirve(x) && distinto(x) && otraSalida(x); }, sirve,
      function (x) { return !nunca && !usados[x.m.id]; }, function (x) { return !nunca || !x.malo; }].forEach(function (cabe) {
      P.forEach(function (x) { if (van.length < n && !x.visto && van.indexOf(x) < 0 && cabe(x)) van.push(x); });
    });
    return van.map(function (x) { return { m: x.m, texto: B.rellenar(x.m.texto, o.datos), porque: x.porque, repetido: usados[x.m.id] || '' }; });
  }

  /** ¿Lo que se mandó sigue siendo ese mensaje? Cambiarle una palabra no lo vuelve otro;
      escribirlo de nuevo sí, y entonces no se le anota ni lo bueno ni lo malo. */
  function sigueSiendo(original, enviado) {
    function palabras(t) { var r = {}; String(t || '').toLowerCase().split(/[^a-záéíóúüñ0-9]+/).forEach(function (p) { if (p) r[p] = true; }); return r; }
    var a = palabras(original), b = palabras(enviado), dos = 0, todas = 0, k;
    for (k in a) { todas++; if (b[k]) dos++; }
    for (k in b) if (!a[k]) todas++;
    return todas > 0 && dos / todas >= 0.7;
  }

  return { SENALES: SENALES, ORDEN_SENALES: ORDEN_SENALES, senalDe: senalDe, leerPromesa: leerPromesa, promesasDe: promesasDe, ultima: ultima,
    horaBonita: horaBonita, perfilDe: perfilDe, situacionDe: situacionDe, sinRespuesta: sinRespuesta, filasDe: filasDe, madura: madura, resumen: resumen,
    comparar: comparar, probMejor: probMejor, pruebasAB: pruebasAB, aprender: aprender, sugerir: sugerir, sigueSiendo: sigueSiendo, entre: entre, mas: mas,
    DIAS_PAGO: DIAS_PAGO, MINIMO_POR_LADO: MINIMO_POR_LADO };
});
