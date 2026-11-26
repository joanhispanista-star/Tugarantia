/* ============================================================================
 * 🎟 INVITACIONES, EN EL CRM DE JOAN — 25 de noviembre de 2026
 *
 * Joan (24-nov): «quiero que para invitar pueda yo ver en el admin quien invitó
 * a quien», y el 25-nov «Sí, constrúyelo» sobre el boceto. Esta es la tabla:
 * quién invitó, con qué código, a quién, y en qué va esa persona; y el
 * descuento que le toca a quien invitó. SOLO en el CRM de Joan: en el modo
 * equipo este archivo no pinta ni pregunta nada, y la base tampoco le
 * contestaría a una sesión del equipo.
 *
 * DE DÓNDE SALE CADA COSA:
 *   · quién entró con qué código: la base (base/20261125c_invitar_con_codigo.sql).
 *     En el computador, con la clave de sincronización (invitaciones_joan). En
 *     el celular, con la sesión del dueño (panel_invitaciones), NUNCA con la
 *     clave: los intentos fallidos de clave se cuentan entre todos los aparatos.
 *   · en qué va: SU FICHA y SU PRIMER CRÉDITO en esta cartera, con las reglas
 *     de siempre (PUENTE.esPuntual, PUENTE.cerroConPerdida). Aquí no se calcula
 *     ninguna: se preguntan.
 *
 * LO QUE ESCRIBE EN LA CARTERA (solo en el computador, y con nadie tecleando):
 *   s.invitacion = { celular, codigo, de, deCod, en, autoriza, eraCliente,
 *                    activa, activaPor, activadaEn, cupon }
 *   · de      la ficha de quien lo invitó (o null si ese código no es de una
 *             ficha de esta cartera); deCod, su CL-0001.
 *   · activa  los $50.000 de cupo por el código (MotorReglas.CUPO_POR_CODIGO),
 *             que se suman a los de sus datos sin pasar de CUPON_KYC_MAXIMO
 *             (26-nov; MotorReglas.cuponConCodigo). Lo único que mira el motor
 *             (PUENTE.cupoPorCodigoDe). Se prende al
 *             abrirle la ficha si llegaron la cédula y la cara; si no, lo prende
 *             Joan. Es CUPO, no plata: cada crédito lo aprueba él.
 *   · cupon   { valor, en }: Joan ya le dio el descuento a quien invitó. Se lo
 *             da él al cobrarle, con «Se lo perdoné»; esto solo lo anota.
 *   Y «Referido por» (s.referidoPor) se llena UNA vez, al enlazar, si estaba en
 *   blanco: después manda lo que Joan ponga en la ficha.
 *
 * LAS REGLAS QUE NO SE DESHACEN:
 *   · El descuento sale SOLO si la persona pagó A TIEMPO su primer crédito Y
 *     autorizó que se supiera. Sin permiso no hay descuento (ni los $5.000 de
 *     garantía: PUENTE.referidosDe), porque el descuento mismo lo contaría.
 *   · A quien ya era cliente su código no le cuenta: ni cupo ni descuento.
 *   · Quien invita no recibe nada por los invitados de sus invitados (Ley 1700).
 *   · El celular que solo mira no escribe nada.
 *
 * NINGÚN TEXTO DE AFUERA VA DENTRO DE UN onclick (regla del 27-oct): los
 * argumentos son códigos con su forma comprobada, diez dígitos o el id de una
 * ficha. Los nombres se pintan escapados, y el Excel les quita lo que una hoja
 * de cálculo tomaría por fórmula.
 *
 * Si este archivo no llega, el CRM sigue igual, sin la pestaña.
 * ==========================================================================*/

(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.InvitacionesCRM = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SITIO = 'https://tugarantia.net/play/';
  var MIGRACION = 'base/20261125c_invitar_con_codigo.sql';
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  /* Cuántos en una semana con un solo código ya piden mirarlos uno por uno. */
  var MUCHOS = 5, DIAS_MUCHOS = 7;
  /* Sin que nadie lo pida se pregunta como mucho cada tanto. */
  var CADA_MS = 60000;

  /* ------------------------------------------------------------ lo menudo */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  function lista(x) { return Array.isArray(x) ? x : []; }
  function objeto(x) { return x && typeof x === 'object' ? x : {}; }
  function diez(t) { return String(t === null || t === undefined ? '' : t).replace(/\D/g, '').slice(-10); }
  function esCelular(t) { return /^3\d{9}$/.test(String(t || '')); }
  function esCodigo(c) { return /^[A-Z]{2,10}-[0-9A-HJKMNP-TV-Z]{4}$/.test(String(c || '')); }
  function esId(v) { return /^[A-Za-z0-9-]{1,40}$/.test(String(v === null || v === undefined ? '' : v)); }
  function enlace(codigo) { return esCodigo(codigo) ? SITIO + '?i=' + codigo : ''; }
  function nombreDelCodigo(codigo) {
    if (!esCodigo(codigo)) return '';
    var n = String(codigo).split('-')[0];
    return n === 'AMIGO' ? '' : n.charAt(0) + n.slice(1).toLowerCase();
  }
  function bonito(cel) {
    var d = diez(cel);
    return d.length === 10 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : d;
  }
  /* «AAAA-MM-DD» es un DÍA de acá; lo demás, un instante. Leer el día como
     instante lo corre a la tarde anterior en Colombia. */
  function aFecha(t) {
    if (t === null || t === undefined || t === '') return null;
    var s = String(t);
    var d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function dia(t) {
    var d = aFecha(t);
    return d ? d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()) : '';
  }
  function corta(t, hoy) {
    var d = aFecha(t);
    if (!d) return '';
    var s = d.getDate() + ' ' + MESES[d.getMonth()];
    return hoy && String(hoy).slice(0, 4) !== String(d.getFullYear()) ? s + ' ' + d.getFullYear() : s;
  }
  function diasEntre(a, b) {
    var x = aFecha(dia(a)), y = aFecha(dia(b));
    return x && y ? Math.round((y.getTime() - x.getTime()) / 86400000) : 0;
  }
  function plural(n, uno, varios) { return n === 1 ? uno : varios; }

  /* ================================================================ LO PURO
     Reciben la cartera y lo que contestó la base, y no tocan la pantalla. `o`
     trae lo que vive en crm.html: el motor, el puente y tres preguntas. */

  function socios(db) { return lista(objeto(db).socios); }

  /** { 'LAURA-7K2M': {codigo, socio, activo, por, creado_en} } */
  function codigosDe(datos) {
    var m = {};
    lista(objeto(datos).codigos).forEach(function (c) { if (c && esCodigo(c.codigo)) m[c.codigo] = c; });
    return m;
  }
  /** La ficha de un CL-0001. Una ficha sin número no es de nadie (CL-0000). */
  function fichaDeCod(db, cod, o) {
    var c = String(cod || '');
    if (!/^CL-\d{4,}$/.test(c) || c === 'CL-0000') return null;
    var l = socios(db);
    for (var i = 0; i < l.length; i++) if (l[i] && o.puente.codCliente(l[i]) === c) return l[i];
    return null;
  }
  function codigoDeLaFicha(datos, s, o) {
    var cod = o.puente.codCliente(s);
    if (cod === 'CL-0000') return null;
    return lista(objeto(datos).codigos).filter(function (c) { return c && c.socio === cod && esCodigo(c.codigo); })[0] || null;
  }
  function quienInvita(db, datos, codigo, o) {
    var c = codigosDe(datos)[codigo] || null;
    var f = c ? fichaDeCod(db, c.socio, o) : null;
    return { codigo: codigo, cod: c ? String(c.socio || '') : '', ficha: f,
      nombre: f ? String(f.nombre || '') : nombreDelCodigo(codigo) };
  }

  /** La ficha de la persona invitada, y por qué es ella: lo más seguro primero.
   *  «telefono» es lo más débil (un número puede haber cambiado de dueño): sirve
   *  para mostrar y enlazar, nunca para prender el cupo sin que Joan lo mire. */
  function fichaDeInvitado(db, inv, o) {
    var cel = diez(objeto(inv).celular), l = socios(db), hallado = null, por = '';
    if (!esCelular(cel)) return null;
    function buscar(quien, f) {
      if (hallado) return;
      for (var i = 0; i < l.length; i++) if (l[i] && f(l[i])) { hallado = l[i]; por = quien; return; }
    }
    buscar('invitacion', function (s) { return s.invitacion && diez(s.invitacion.celular) === cel; });
    buscar('cuenta', function (s) { return s.cuentaJunta && diez(s.cuentaJunta.celular) === cel; });
    if (inv.registro !== null && inv.registro !== undefined) {
      buscar('cuenta', function (s) { return s.cuentaPorJuntar && Number(s.cuentaPorJuntar.registro_id) === Number(inv.registro); });
    }
    buscar('registro', function (s) { return !!o.celularDeRegistro && o.celularDeRegistro(s) === cel; });
    buscar('telefono', function (s) { return diez(s.telefono) === cel; });
    return hallado ? { ficha: hallado, por: por } : null;
  }

  function creditosDe(db, s) {
    return lista(objeto(db).prestamos).filter(function (p) { return p && s && p.socioId === s.id; })
      .sort(function (a, b) {
        var x = String(a.fechaDesembolso || ''), y = String(b.fechaDesembolso || '');
        return x < y ? -1 : x > y ? 1 : (Number(a.numero) || 0) - (Number(b.numero) || 0);
      });
  }
  function primerCredito(db, s) { return creditosDe(db, s)[0] || null; }

  /** ¿Ya era cliente cuando entró con el código? Lo dice la base (tenía
   *  historial) o la cartera (un crédito de antes de ese día). El día que cuenta
   *  es el primero que se sepa: si Joan anotó el código a mano después de prestarle,
   *  manda el del registro. */
  function eraCliente(db, s, inv) {
    var i = objeto(inv);
    if (i.ya_era_cliente === true) return true;
    if (!s) return false;
    var desde = dia(i.en), reg = dia(i.registro_en);
    if (reg && (!desde || reg < desde)) desde = reg;
    if (!desde) return false;
    return creditosDe(db, s).some(function (p) { return p.fechaDesembolso && String(p.fechaDesembolso).slice(0, 10) < desde; });
  }

  function estadoDelCredito(p, o) {
    if (!p.pagado) {
      var tarde = 0;
      try { tarde = o.diasMora ? Number(o.diasMora(p)) || 0 : 0; } catch (e) { tarde = 0; }
      return tarde > 0
        ? { clave: 'en_mora', texto: 'Con crédito, atrasado', tono: 'ojo' }
        : { clave: 'con_credito', texto: 'Con crédito', tono: 'azul' };
    }
    if (o.puente.cerroConPerdida && o.puente.cerroConPerdida(p)) return { clave: 'perdida', texto: 'Cerró con pérdida', tono: 'gris' };
    return o.puente.esPuntual(p)
      ? { clave: 'a_tiempo', texto: 'Pagó a tiempo', tono: 'bien' }
      : { clave: 'tarde', texto: 'Pagó tarde', tono: 'gris' };
  }
  function estadoSinFicha(inv, o) {
    if (inv.registro === null || inv.registro === undefined) return { clave: 'sin_registro', texto: 'Sin terminar su registro', tono: 'gris' };
    if (inv.registro_estado === 'descartado') return { clave: 'no_aprobado', texto: 'No aprobado', tono: 'gris' };
    if (inv.registro_estado === 'atendido') return { clave: 'atendido', texto: 'Atendido, sin ficha aquí', tono: 'gris' };
    var falta = '';
    try { falta = o.faltaCedula ? String(o.faltaCedula(inv.registro) || '') : ''; } catch (e) { falta = ''; }
    return falta
      ? { clave: 'sin_cedula', texto: 'Sin cédula todavía', tono: 'gris', porque: falta }
      : { clave: 'por_revisar', texto: 'Por revisar', tono: 'azul' };
  }

  /** Todas las personas que entraron con un código, cada una con su historia.
   *  Se agrupan por código: primero el grupo con la invitación más nueva. */
  function filas(db, datos, o) {
    var hoy = o.hoy ? o.hoy() : '';
    var l = lista(objeto(datos).invitados).filter(function (i) { return i && esCelular(diez(i.celular)); }).map(function (inv) {
      var quien = quienInvita(db, datos, inv.codigo, o);
      var h = fichaDeInvitado(db, inv, o), s = h ? h.ficha : null;
      var viejo = eraCliente(db, s, inv);
      var propio = !!(s && quien.ficha && quien.ficha.id === s.id);
      var credito = s && !viejo ? primerCredito(db, s) : null;
      var estado = !s ? estadoSinFicha(inv, o)
        : viejo ? { clave: 'era_cliente', texto: 'Ya era cliente', tono: 'gris' }
        : credito ? estadoDelCredito(credito, o)
        : { clave: 'ficha', texto: 'Con ficha, sin crédito', tono: 'gris' };
      var marcas = [];
      if (viejo && estado.clave !== 'era_cliente') marcas.push({ clave: 'era_cliente', texto: 'Ya era cliente' });
      if (propio) marcas.push({ clave: 'propio', texto: 'Es su propio código' });
      /* La cuenta de la app nació días antes de usar el código: no es
         necesariamente alguien que LLEGÓ con él. Solo se dice. */
      var antes = inv.cuenta_de ? diasEntre(inv.cuenta_de, inv.en) : 0;
      if (antes >= 2 && !inv.corregido_en) marcas.push({ clave: 'cuenta', texto: 'Su cuenta ya tenía ' + antes + ' días' });
      if (inv.corregido_en) marcas.push({ clave: 'corregido', texto: 'Corregido a mano' });
      /* Joan puso en la ficha a otra persona (o a nadie): manda la ficha. */
      var otro = null, i = s && objeto(s.invitacion);
      if (s && i && i.codigo === inv.codigo && quien.ficha && !propio && !viejo && (s.referidoPor || null) !== quien.ficha.id) {
        var f = s.referidoPor ? socios(db).filter(function (x) { return x && x.id === s.referidoPor; })[0] : null;
        otro = { id: s.referidoPor || null, nombre: f ? String(f.nombre || '') : '' };
        marcas.push({ clave: 'otro', texto: otro.id ? 'En su ficha pusiste a ' + (otro.nombre || 'otra persona') : 'En su ficha pusiste que llegó solo' });
      }
      var fila = { inv: inv, codigo: inv.codigo, celular: diez(inv.celular), invita: quien, ficha: s, por: h ? h.por : '',
        nombre: String((s && s.nombre) || inv.nombre || ''), registro: inv.registro_en || null, credito: credito,
        estado: estado, marcas: marcas, eraCliente: viejo, propio: propio, otro: otro,
        autoriza: inv.autoriza === true, cupo: !!(s && objeto(s.invitacion).activa === true) };
      fila.cupon = cuponDe(fila, o);
      return fila;
    });
    /* Los grupos, por la invitación más nueva de cada código. */
    var nuevo = {};
    l.forEach(function (f) { var t = String(f.inv.en || ''); if (!nuevo[f.codigo] || t > nuevo[f.codigo]) nuevo[f.codigo] = t; });
    return l.sort(function (a, b) {
      if (a.codigo !== b.codigo) {
        if (nuevo[a.codigo] !== nuevo[b.codigo]) return nuevo[a.codigo] < nuevo[b.codigo] ? 1 : -1;
        return a.codigo < b.codigo ? -1 : 1;
      }
      var x = String(a.inv.en || ''), y = String(b.inv.en || '');
      return x < y ? 1 : x > y ? -1 : (a.celular < b.celular ? -1 : 1);
    });
  }

  /** El descuento de quien invitó, por esta persona.
   *  por_entregar · entregado · no_autorizo · no_toca (con su porqué) · aun_no */
  function cuponDe(f, o) {
    var i = f.ficha ? objeto(f.ficha.invitacion) : {};
    if (i.cupon && Number(i.cupon.valor) > 0) return { clave: 'entregado', valor: Number(i.cupon.valor), en: i.cupon.en || '' };
    if (f.eraCliente) return { clave: 'no_toca', valor: 0, porque: 'Ya era cliente cuando usó el código.' };
    if (f.propio) return { clave: 'no_toca', valor: 0, porque: 'Es su propio código.' };
    if (!f.ficha || !f.credito) return { clave: 'aun_no', valor: 0, porque: 'Todavía no tiene su primer crédito.' };
    if (!f.invita.ficha) return { clave: 'no_toca', valor: 0, porque: 'Ese código no es de una ficha de esta cartera.' };
    if (f.otro) return { clave: 'no_toca', valor: 0, porque: 'En su ficha pusiste a otra persona.' };
    if (f.estado.clave !== 'a_tiempo') {
      return f.credito.pagado
        ? { clave: 'no_toca', valor: 0, porque: 'No pagó a tiempo su primer crédito.' }
        : { clave: 'aun_no', valor: 0, porque: 'Sale cuando pague a tiempo su primer crédito.' };
    }
    if (!f.autoriza) return { clave: 'no_autorizo', valor: 0, porque: 'No autorizó que se supiera que ya pagó. El descuento lo contaría: por eso no sale.' };
    var v = o.motor && o.motor.cuponPorInvitado ? Number(o.motor.cuponPorInvitado(f.credito.capital)) || 0 : 0;
    return v > 0 ? { clave: 'por_entregar', valor: v } : { clave: 'no_toca', valor: 0, porque: 'Su primer crédito no tiene capital.' };
  }

  function resumen(fs) {
    var r = { entraron: fs.length, codigos: 0, conCredito: 0, aTiempo: 0, porEntregar: 0, valorPorEntregar: 0, entregados: 0, valorEntregado: 0, corregidos: 0 };
    var vistos = {};
    fs.forEach(function (f) {
      if (!vistos[f.codigo]) { vistos[f.codigo] = 1; r.codigos++; }
      if (f.estado.clave === 'con_credito' || f.estado.clave === 'en_mora') r.conCredito++;
      if (f.estado.clave === 'a_tiempo') r.aTiempo++;
      if (f.cupon.clave === 'por_entregar') { r.porEntregar++; r.valorPorEntregar += f.cupon.valor; }
      if (f.cupon.clave === 'entregado') { r.entregados++; r.valorEntregado += f.cupon.valor; }
      if (f.inv.corregido_en) r.corregidos++;
    });
    return r;
  }

  /** Los códigos que trajeron a más de MUCHOS en los últimos DIAS_MUCHOS días. */
  function codigosConAfan(datos, ahora) {
    var fin = aFecha(ahora), m = {};
    if (!fin) return [];
    lista(objeto(datos).invitados).forEach(function (i) {
      var d = i && !i.corregido_en ? aFecha(i.en) : null;
      if (!d || fin.getTime() - d.getTime() > DIAS_MUCHOS * 86400000) return;
      m[i.codigo] = (m[i.codigo] || 0) + 1;
    });
    return Object.keys(m).filter(function (c) { return m[c] > MUCHOS; }).sort()
      .map(function (c) { return { codigo: c, n: m[c] }; });
  }

  /** Cuántos descuentos hay por entregar mirando SOLO la cartera (el número del
   *  menú): no depende de que la nube haya contestado. */
  function porEntregarEnLaCartera(db, o) {
    var n = 0;
    socios(db).forEach(function (s) {
      var i = s && s.invitacion;
      if (!i || typeof i !== 'object' || (i.cupon && Number(i.cupon.valor) > 0)) return;
      if (i.eraCliente === true || i.autoriza !== true || !i.de || i.de === s.id || s.referidoPor !== i.de) return;
      if (!socios(db).some(function (x) { return x && x.id === i.de; })) return;
      var p = primerCredito(db, s);
      if (p && estadoDelCredito(p, o).clave === 'a_tiempo' && o.motor && o.motor.cuponPorInvitado(p.capital) > 0) n++;
    });
    return n;
  }

  /* ------------------------------------------------- enlazar con la ficha */
  function tieneFotos(s, o) {
    function hay(v) { return !!v && !(o.fotoQueFalta && o.fotoQueFalta(v)); }
    return hay(s.cedulaFrenteFoto) && hay(s.cedulaReversoFoto) && hay(s.selfieFoto);
  }
  /** Le pone la invitación a una ficha. `o.conFotos`: prender el cupo si tiene
   *  la cédula por los dos lados y la cara. Devuelve true si la enlazó. */
  function enlazar(db, datos, s, inv, o) {
    if (!s || !inv || !esCodigo(inv.codigo) || !esCelular(diez(inv.celular))) return false;
    if (s.invitacion && typeof s.invitacion === 'object') return false;
    if (eraCliente(db, s, inv)) return false;
    var quien = quienInvita(db, datos, inv.codigo, o), de = quien.ficha ? quien.ficha.id : null;
    if (de && de === s.id) return false;
    s.invitacion = { celular: diez(inv.celular), codigo: inv.codigo, de: de, deCod: quien.cod || null, en: dia(inv.en),
      autoriza: inv.autoriza === true, eraCliente: false, activa: false, activaPor: null, activadaEn: null, cupon: null };
    if (de && !s.referidoPor) s.referidoPor = de;
    if (o.conFotos === true && tieneFotos(s, o)) prender(s, 'fotos', o);
    return true;
  }
  function prender(s, por, o) {
    s.invitacion.activa = true; s.invitacion.activaPor = por; s.invitacion.activadaEn = o.hoy ? o.hoy() : '';
  }
  /** Pone al día las fichas con lo que dice la base. Devuelve cuántas cambió.
   *  Lo que Joan haya corregido en la ficha no se toca. */
  function conciliar(db, datos, o) {
    var n = 0;
    lista(objeto(datos).invitados).forEach(function (inv) {
      if (!inv || !esCodigo(inv.codigo) || !esCelular(diez(inv.celular))) return;
      var h = fichaDeInvitado(db, inv, o);
      if (!h) return;
      var s = h.ficha, i = s.invitacion;
      if (!i || typeof i !== 'object') {
        if (enlazar(db, datos, s, inv, { puente: o.puente, fotoQueFalta: o.fotoQueFalta, hoy: o.hoy, conFotos: h.por !== 'telefono' })) n++;
        return;
      }
      if (diez(i.celular) !== diez(inv.celular)) return;      // enlazada por otro celular: no se toca
      var quien = quienInvita(db, datos, inv.codigo, o), de = quien.ficha ? quien.ficha.id : null;
      if (de === s.id) de = null;
      var aut = inv.autoriza === true, cambio = false;
      if (i.codigo !== inv.codigo) {
        /* Corregido a mano en la base. El «Referido por» se mueve solo si era el
           que había puesto el código; si Joan escogió otro, se queda. */
        if (!s.referidoPor || s.referidoPor === i.de) s.referidoPor = de;
        i.codigo = inv.codigo; i.de = de; i.deCod = quien.cod || null; cambio = true;
      } else if (de && !i.de) {
        /* La ficha de quien invitó se abrió después. */
        if (!s.referidoPor) s.referidoPor = de;
        i.de = de; i.deCod = quien.cod || null; cambio = true;
      }
      if (i.autoriza !== aut) { i.autoriza = aut; cambio = true; }
      if (cambio) n++;
    });
    return n;
  }

  /* ------------------------------------------------------------- el Excel */
  /** Una celda. Lo que empieza por = + - @ lo ejecutaría la hoja de cálculo, y
   *  el nombre lo escribió un desconocido: va con un apóstrofo delante. */
  function celda(v) {
    var t = String(v === null || v === undefined ? '' : v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  }
  var TEXTO_CUPON = { por_entregar: 'Por entregar', entregado: 'Entregado', no_autorizo: 'No autorizó', no_toca: 'No le toca', aun_no: '' };
  function csv(fs) {
    var cab = ['Invito', 'Codigo', 'Invitado', 'Celular', 'Uso el codigo', 'Registro', 'Estado', 'Primer credito',
      'Autorizo que se sepa', 'Cupo por codigo', 'Descuento', 'Valor', 'Entregado el', 'Notas'];
    var l = fs.map(function (f) {
      return [f.invita.nombre || f.invita.cod, f.codigo, f.nombre, f.celular, dia(f.inv.en), dia(f.registro), f.estado.texto,
        f.credito ? Number(f.credito.capital) || 0 : '', f.autoriza ? 'si' : 'no', f.cupo ? 'activo' : '',
        TEXTO_CUPON[f.cupon.clave] || '', f.cupon.valor || '', f.cupon.clave === 'entregado' ? f.cupon.en : '',
        f.marcas.map(function (m) { return m.texto; }).join(' · ')].map(celda).join(';');
    });
    return '﻿' + [cab.map(celda).join(';')].concat(l).join('\r\n');
  }

  /* ============================================================ LA PANTALLA
     Todo lo de crm.html entra por configurar(): este archivo no conoce su DOM,
     ni su almacén, ni su nube. */
  var C = null, D = null, ESTADO = 'nada', MOTIVO = '', HORA = '', PEDIDO = 0, VUELTA = 0;

  function configurar(ganchos) { C = ganchos || null; D = null; ESTADO = 'nada'; MOTIVO = ''; HORA = ''; PEDIDO = 0; VUELTA++; }
  function si(nombre) { try { return !!(C && C[nombre] && C[nombre]()); } catch (e) { return false; } }
  function aqui() { return !!C && !si('equipo'); }
  function mirando() { return si('soloMirar'); }
  function opc() {
    return { motor: C.motor, puente: C.puente, diasMora: C.diasMora, faltaCedula: C.faltaCedula,
      celularDeRegistro: C.celularDeRegistro, fotoQueFalta: C.fotoQueFalta, hoy: C.hoy };
  }
  function pesos(n) { return C.pesos(n); }
  function el(id) { try { return C.el(id); } catch (e) { return null; } }
  function poner(id, html) { var e = el(id); if (e) e.innerHTML = html; }
  function cupoDelCodigo() { return Number(C && C.motor && C.motor.CUPO_POR_CODIGO) || 0; }
  function techo() { return Number(C && C.motor && C.motor.CUPON_KYC_MAXIMO) || 0; }
  /* Lo que el código le pone de verdad a esta ficha: se suma a sus datos sin
     pasar del techo (26-nov). Cerca del techo es menos de 50.000. */
  function leSuma(s) {
    var m = C.motor, deDatos = 0;
    try { deDatos = m.garantiaPorDatos(C.puente.datosKycDe(s)).total; } catch (e) { deDatos = 0; }
    return typeof m.cuponConCodigo === 'function' ? m.cuponConCodigo(deDatos, cupoDelCodigo()) : { total: deDatos, datos: deDatos, codigo: 0 };
  }
  function invitadoDe(cel) {
    var c = diez(cel);
    return D && esCelular(c) ? lista(D.invitados).filter(function (i) { return i && diez(i.celular) === c; })[0] || null : null;
  }
  function fichaPorId(id) { return socios(C.db()).filter(function (s) { return s && String(s.id) === String(id); })[0] || null; }

  /* ---------------------------------------------------- preguntarle a la base */
  function preguntar() {
    if (mirando()) return C.nube('panel_invitaciones', {});
    return C.rpc('invitaciones_joan', { p_clave: C.clave() });
  }
  function enPalabras(e) {
    var x = objeto(e);
    if (x.sin_red) return 'No hay señal. Revisa el internet y vuelve a intentar.';
    if (x.estado === 401 || x.estado === 403) return 'Tu sesión se venció: sal y vuelve a entrar.';
    return String(x.motivo || 'No pude hablar con la nube.');
  }
  function falta(e) { var x = objeto(e); return x.estado === 404 || /todavía no tiene/.test(String(x.motivo || '')); }

  /** Trae la lista. Sin `forzar` pregunta como mucho una vez por minuto, y deja
   *  de preguntar sola si la base todavía no la tiene. Un error cualquiera (se fue
   *  la señal) sí se reintenta al minuto: sola solo la llama la bandeja de
   *  Registrados cuando la nube acaba de contestar, así que aquí nadie insiste
   *  con una clave mala. */
  function traer(forzar) {
    if (!aqui()) return Promise.resolve(false);
    if (!mirando() && !si('listo')) { ESTADO = 'sin_nube'; pintar(); return Promise.resolve(false); }
    var t = C.ahora();
    if (!forzar && (ESTADO === 'trayendo' || ESTADO === 'falta' || t - PEDIDO < CADA_MS)) return Promise.resolve(false);
    PEDIDO = t;
    var antes = ESTADO, vuelta = ++VUELTA;
    ESTADO = 'trayendo';
    if (forzar) pintar();
    return Promise.resolve().then(preguntar).then(function (j) {
      if (vuelta !== VUELTA) return false;
      if (!j || j.ok !== true || !Array.isArray(j.invitados)) {
        ESTADO = 'error'; MOTIVO = 'La nube contestó algo que no entiendo.'; pintarTodo(); return false;
      }
      D = j; ESTADO = 'ok'; MOTIVO = ''; HORA = C.hora ? C.hora() : '';
      alDia();
      pintarTodo();
      return true;
    }, function (e) {
      if (vuelta !== VUELTA) return false;
      ESTADO = falta(e) ? 'falta' : 'error';
      MOTIVO = enPalabras(e);
      if (antes === 'ok' && ESTADO === 'error' && !forzar) ESTADO = 'ok';   // lo que ya estaba sigue sirviendo
      pintarTodo();
      return false;
    });
  }
  /** Pone al día las fichas, si se puede escribir y nadie está tecleando: un
   *  cuadro abierto guardaría encima lo que pintó antes. */
  function alDia() {
    if (!D || !aqui() || mirando() || si('ocupado')) return 0;
    var n = 0;
    try { n = conciliar(C.db(), D, opc()); } catch (e) { n = 0; }
    if (n) { C.guardar('de-fondo'); if (C.avisos) C.avisos(); }
    return n;
  }
  function abrir() { if (!aqui()) return; alDia(); pintar(); traer(true); }
  function pintarTodo() {
    pintar();
    if (C.alLlegar) { try { C.alLlegar(); } catch (e) { /* la bandeja sigue sin la marca */ } }
    var caja = el('fichaInvita');
    if (caja && C.fichaVista) {
      var s = null;
      try { s = fichaPorId(C.fichaVista()); } catch (e) { s = null; }
      if (s) caja.innerHTML = fichaHTML(s);
    }
  }

  /* -------------------------------------------------------------- la vista */
  var TONO = { bien: 'inv-bien', azul: 'inv-azul', ojo: 'riesgo-medio', gris: 'al-dia' };
  function chip(texto, tono, porque) {
    return '<span class="chip ' + (TONO[tono] || 'al-dia') + '"' + (porque ? ' title="' + esc(porque) + '"' : '') + '>' + esc(texto) + '</span>';
  }
  function enlaceFicha(s, texto) {
    return s && esId(s.id)
      ? '<button type="button" class="inv-ficha" onclick="verCliente(\'' + esId_(s.id) + '\')">' + esc(texto) + '</button>'
      : '<b>' + esc(texto) + '</b>';
  }
  function esId_(v) { return esId(v) ? String(v) : ''; }

  function avisoDeLaNube() {
    if (ESTADO === 'sin_nube') return '<div class="alerta info">Quién entró con qué código vive en la nube. Conéctala en Ajustes para verlo.</div>';
    if (ESTADO === 'falta') {
      return '<div class="alerta warn"><b>Tu base todavía no tiene esta parte.</b> Corre ' + MIGRACION +
        ' en el SQL Editor de Supabase, y después Settings → API → Reload schema. Mientras tanto nadie puede usar un código.</div>';
    }
    if (ESTADO === 'error') {
      return '<div class="alerta mal"><b>No pude preguntarle a la nube.</b> ' + esc(MOTIVO) +
        (D && HORA ? ' Lo de abajo es de las ' + esc(HORA) + '.' : '') + '</div>';
    }
    return '';
  }
  function avisoDeAfan() {
    var l = D ? codigosConAfan(D, D.ahora || new Date(C.ahora()).toISOString()) : [];
    return l.map(function (a) {
      var q = quienInvita(C.db(), D, a.codigo, opc());
      return '<div class="alerta warn"><b>' + esc(a.codigo) + (q.nombre ? ' (' + esc(q.nombre) + ')' : '') + ' trajo ' + a.n +
        ' personas en ' + DIAS_MUCHOS + ' días.</b> Míralas una por una antes de abrirles la ficha: la misma dirección, el mismo aparato o la misma cara.</div>';
    }).join('');
  }
  function kpisHTML(r) {
    function k(clase, et, nm, x) {
      return '<div class="kpi' + (clase ? ' ' + clase : '') + '"><div class="et">' + et + '</div><div class="nm">' + nm + '</div><div class="x">' + x + '</div></div>';
    }
    return k('', '🎟 Entraron con código', r.entraron, r.codigos ? 'con ' + r.codigos + ' ' + plural(r.codigos, 'código', 'códigos') : 'nadie todavía') +
      k('azul', 'Con crédito', r.conCredito, 'el primero, todavía abierto') +
      k('gan', 'Pagaron a tiempo', r.aTiempo, 'su primer crédito') +
      k(r.porEntregar ? 'alert' : '', 'En descuentos', pesos(r.valorPorEntregar + r.valorEntregado),
        pesos(r.valorPorEntregar) + ' por entregar · ' + pesos(r.valorEntregado) + ' entregados');
  }
  /* Lo que en la columna del descuento es algo y no una raya. */
  function seDice(c) { return c.clave === 'por_entregar' || c.clave === 'entregado' || c.clave === 'no_autorizo'; }
  function cuponHTML(f, hoy) {
    var c = f.cupon;
    if (c.clave === 'por_entregar') {
      return chip('Por entregar ' + pesos(c.valor), 'ojo', 'Se lo das al cobrarle a ' + (f.invita.nombre || 'quien invitó') + ', con «Se lo perdoné». Después lo anotas aquí.') +
        ' <button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.yaSeLoDi(\'' + esId_(f.ficha.id) + '\')">Ya se lo di</button>';
    }
    if (c.clave === 'entregado') {
      return chip('Entregado' + (c.en ? ' ' + corta(c.en, hoy) : ''), 'bien', pesos(c.valor)) +
        ' <button class="btn btn-ghost btn-sm" title="Lo anoté por error" onclick="InvitacionesCRM.deshacerCupon(\'' + esId_(f.ficha.id) + '\')">↺</button>';
    }
    if (c.clave === 'no_autorizo') return chip('No autorizó', 'gris', c.porque);
    return '<span class="muted"' + (c.porque ? ' title="' + esc(c.porque) + '"' : '') + '>—</span>';
  }
  function tablaHTML(fs, hoy) {
    if (!fs.length) {
      return '<div class="muted" style="padding:16px 18px">Todavía nadie ha entrado con un código. Cada cliente ve el suyo en su app, en «Invitar»; también se lo puedes crear y copiar desde su ficha.</div>';
    }
    var cuantos = {};
    fs.forEach(function (f) { cuantos[f.codigo] = (cuantos[f.codigo] || 0) + 1; });
    var ult = null;
    return '<table><thead><tr><th>Invitó</th><th>Invitado</th><th>Registro</th><th>Estado</th><th>Descuento</th><th></th></tr></thead><tbody>' +
      fs.map(function (f) {
        var primera = f.codigo !== ult; ult = f.codigo;
        var n = cuantos[f.codigo], quien = f.invita.nombre || f.invita.cod || 'Alguien';
        var invito = '<div' + (primera ? '' : ' class="inv-rep"') + '>' + enlaceFicha(f.invita.ficha, quien) +
          '<div class="inv-sub"><span class="mono">' + esc(f.codigo) + '</span>' + (primera ? '<span class="inv-cuantos"> · ' + n + ' ' + plural(n, 'invitado', 'invitados') + '</span>' : '') + '</div>' +
          (primera && !f.invita.ficha ? '<div class="inv-sub">' + esc(f.invita.cod || '') + ': no está en esta cartera</div>' : '') + '</div>';
        var det = [bonito(f.celular)];
        if (f.ficha && !f.eraCliente && !f.propio) det.push(f.cupo ? 'cupo activo' : 'cupo sin activar');
        var invitado = enlaceFicha(f.ficha, f.nombre || bonito(f.celular)) +
          '<div class="inv-sub">' + esc(det.join(' · ')) + '</div>' +
          f.marcas.map(function (m) { return '<div class="inv-sub">' + esc(m.texto) + '</div>'; }).join('');
        return '<tr' + (primera ? ' class="inv-grupo"' : '') + '><td data-e="Invitó">' + invito + '</td><td data-e="Invitado">' + invitado + '</td>' +
          '<td data-e="Registro"' + (f.registro ? '' : ' class="inv-nada"') + '>' + (f.registro ? esc(corta(f.registro, hoy)) : '<span class="muted">—</span>') + '</td>' +
          '<td data-e="Estado">' + chip(f.estado.texto, f.estado.tono, f.estado.porque) + '</td>' +
          '<td data-e="Descuento"' + (seDice(f.cupon) ? '' : ' class="inv-nada"') + '>' + cuponHTML(f, hoy) + '</td>' +
          '<td class="inv-lapiz"><button class="btn btn-ghost btn-sm" title="Corregir quién lo invitó" onclick="InvitacionesCRM.corregir(\'' + f.celular + '\')">✎</button></td></tr>';
      }).join('') + '</tbody></table>';
  }
  function codigosHTML() {
    var m = {}, o = opc(), db = C.db();
    lista(D.invitados).forEach(function (i) { if (i) m[i.codigo] = (m[i.codigo] || 0) + 1; });
    var l = lista(D.codigos).filter(function (c) { return c && esCodigo(c.codigo); });
    if (!l.length) return '<div class="muted" style="padding:16px 18px">Todavía no hay códigos. El de cada cliente nace cuando entra a «Invitar» en su app, o cuando se lo creas desde su ficha.</div>';
    return '<table><thead><tr><th>Cliente</th><th>Código</th><th class="num">Entraron</th><th></th></tr></thead><tbody>' + l.map(function (c) {
      var s = fichaDeCod(db, c.socio, o), activo = c.activo !== false;
      return '<tr><td>' + enlaceFicha(s, s ? s.nombre : (nombreDelCodigo(c.codigo) || c.socio)) + '<div class="inv-sub">' + esc(c.socio || '') + '</div></td>' +
        '<td class="mono">' + esc(c.codigo) + (activo ? '' : ' ' + chip('En pausa', 'gris')) + '</td>' +
        '<td class="num" data-e="Entraron">' + (m[c.codigo] || 0) + '</td>' +
        '<td style="text-align:right"><span data-cr="1"><button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.copiarEnlace(\'' + c.codigo + '\',this)">📋 Enlace</button></span> ' +
        (activo
          ? '<button class="btn btn-ghost btn-sm" title="Deja de servir para entrar. Los que ya entraron con él se quedan." onclick="InvitacionesCRM.pausar(\'' + c.codigo + '\')">Pausar</button>'
          : '<button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.encender(\'' + c.codigo + '\')">Encender</button>') + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  /* La regla, con las cifras del motor: aquí no se escribe ninguna. En el celular
     que solo mira no se anota ni se corrige nada: ahí dice dónde. */
  function reglaHTML() {
    var t = lista(C.motor && C.motor.CUPON_POR_INVITADO), a = t[0], b = t[1], solo = mirando();
    return '<b>Solo tú ves esta tabla.</b> «Referido por» se llena solo en la ficha con el código' + (solo ? '. ' : ', y lo puedes corregir. ') +
      'Quien invita ve cuántos entraron con su código: ni nombres, ni si pagaron.' +
      (a ? '<br>El descuento sale cuando esa persona paga a tiempo su primer crédito y autorizó que se sepa: ' + pesos(a.valor) +
        (b ? ', o ' + pesos(b.valor) + ' si ese crédito fue de ' + pesos(b.desde) + ' o más' : '') +
        '. Se lo das tú al cobrarle a quien invitó, con «Se lo perdoné» (motivo: cupón, sin el nombre de nadie), y ' +
        (solo ? 'lo anotas en el computador.' : 'aquí lo anotas.') : '');
  }
  function pintar() {
    if (!aqui() || !el('tblInvitaciones')) return;
    poner('invRegla', reglaHTML());
    poner('invAvisos', avisoDeLaNube() + avisoDeAfan());
    if (!D) {
      poner('invKpis', '');
      poner('tblInvitaciones', '<div class="muted" style="padding:16px 18px">' + (ESTADO === 'trayendo' ? 'Buscando…' : ESTADO === 'nada' ? '' : 'Sin datos todavía.') + '</div>');
      poner('invPie', ''); poner('tblCodigosInv', '');
      return;
    }
    var fs = filas(C.db(), D, opc()), r = resumen(fs), hoy = C.hoy();
    poner('invKpis', kpisHTML(r));
    poner('tblInvitaciones', tablaHTML(fs, hoy));
    poner('invPie', 'Llegaron solos: ' + (Number(D.solos) || 0) + ' · Código corregido a mano: ' + r.corregidos +
      (ESTADO === 'trayendo' ? ' · Buscando…' : ''));
    poner('tblCodigosInv', codigosHTML());
  }

  /* --------------------------------------- en 📥 Registrados y en las fichas */
  function chipRegistro(r) {
    if (!aqui() || !D) return '';
    var i = invitadoDe(r && (r.telefono || r.cedula));
    if (!i) return '';
    var q = quienInvita(C.db(), D, i.codigo, opc());
    return '<div style="margin-top:4px"><span class="chip inv-azul">🎟 Invitó ' + esc(q.nombre || q.cod || 'alguien') + ' · ' + esc(i.codigo) + '</span>' +
      (i.ya_era_cliente === true ? ' <span class="chip al-dia">Ya era cliente</span>' : '') + '</div>';
  }
  /** Al abrir la ficha de un registro: deja «Referido por» puesto y devuelve la
   *  invitación para que guardarCliente la enlace. null si no entró con código. */
  function prellenar(pre, r) {
    if (!aqui() || mirando() || !D) return null;
    var i = invitadoDe(r && (r.telefono || r.cedula));
    if (!i || !esCodigo(i.codigo) || i.ya_era_cliente === true) return null;
    var q = quienInvita(C.db(), D, i.codigo, opc());
    if (q.ficha && !pre.referidoPor) pre.referidoPor = q.ficha.id;
    return { inv: i, tocada: false };
  }
  /** La casilla de los $50.000, en el cuadro de abrirle la ficha. */
  function campoFicha(p) {
    var v = cupoDelCodigo();
    if (!aqui() || !p || !p.inv || !esCodigo(p.inv.codigo) || !v) return '';
    var q = quienInvita(C.db(), D, p.inv.codigo, opc());
    return '<div class="alerta info" id="fInvCaja"><b>🎟 Entró con el código ' + esc(p.inv.codigo) + (q.nombre ? ', de ' + esc(q.nombre) : '') + '.</b>' +
      '<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-weight:700"><input type="checkbox" id="fInvActiva" onchange="InvitacionesCRM.tocoLaCasilla()"> ' +
      'Activarle los ' + pesos(v) + ' de cupo de su código</label>' +
      '<div class="muted" style="margin-top:6px">Es cupo para empezar, no plata: lo que le entregas lo apruebas tú, crédito por crédito. Se suma a lo de sus datos, sin pasar de ' + pesos(techo()) + '. ' +
      '<span id="fInvFotos">Se marca sola si llegaron su cédula y su cara; si no, la marcas tú cuando hayas mirado quién es.</span></div></div>';
  }
  var PENDIENTE = null;
  function esperarFicha(p) { PENDIENTE = p || null; }
  function olvidarFicha() { PENDIENTE = null; }
  function tocoLaCasilla() { if (PENDIENTE) PENDIENTE.tocada = true; }
  /** Llegaron (o no) las fotos del registro que se está abriendo. */
  function fotosLlegaron(todas) {
    if (!PENDIENTE || PENDIENTE.tocada) return;
    var c = el('fInvActiva');
    if (c) c.checked = todas === true;
    PENDIENTE.porFotos = todas === true;
    var n = el('fInvFotos');
    if (n) n.textContent = todas === true
      ? 'Quedó marcada porque llegaron su cédula y su cara: míralas antes de crear la ficha.'
      : 'No llegaron todas las fotos de su cédula y su cara. No son obligatorias: márcala tú cuando hayas mirado quién es.';
  }
  /** guardarCliente, con la ficha ya creada y ANTES de ir al disco. */
  function alGuardarFicha(s) {
    var p = PENDIENTE; PENDIENTE = null;
    if (!aqui() || mirando() || !p || !s) return false;
    var c = el('fInvActiva'), marcada = !!(c && c.checked === true);
    var refDeJoan = s.referidoPor || null;
    if (!enlazar(C.db(), D, s, p.inv, opc())) return false;
    s.referidoPor = refDeJoan;                       // manda lo que quedó en el cuadro
    if (marcada) prender(s, p.porFotos && !p.tocada ? 'fotos' : 'joan', { hoy: C.hoy });
    return true;
  }
  /** Una ficha creada de un toque desde 📨 Solicitudes. */
  function alCrear(s, celular) {
    if (!aqui() || mirando() || !D || !s) return false;
    var i = invitadoDe(celular);
    if (!i) return false;
    var o = opc(); o.conFotos = true;
    return enlazar(C.db(), D, s, i, o);
  }

  function renglon(k, v) { return '<div class="info-row"><span class="k">' + k + '</span><span class="vv">' + v + '</span></div>'; }
  function bloqueFicha(s) {
    if (!aqui() || !s) return '';
    if (ESTADO === 'nada') { try { traer(false); } catch (e) { /* sin la lista, sale lo de la ficha */ } }
    return '<div id="fichaInvita">' + fichaHTML(s) + '</div>';
  }
  function fichaHTML(s) {
    if (!aqui() || !s) return '';
    var o = opc(), db = C.db(), i = s.invitacion && typeof s.invitacion === 'object' ? s.invitacion : null, h = '', hoy = C.hoy();
    var viva = i ? invitadoDe(i.celular) : null;
    if (!i && D) {
      /* Entró con código y todavía no está enlazada (o ya era cliente). */
      lista(D.invitados).some(function (x) {
        var f = x && fichaDeInvitado(db, x, o);
        if (f && f.ficha === s) { viva = x; return true; }
        return false;
      });
    }
    var codigo = i ? i.codigo : viva ? viva.codigo : '';
    if (codigo) {
      var q = D ? quienInvita(db, D, codigo, o)
        : { nombre: (function () { var f = i && i.de ? fichaPorId(i.de) : null; return f ? f.nombre : nombreDelCodigo(codigo); })(), ficha: i && i.de ? fichaPorId(i.de) : null };
      var cuando = i ? i.en : dia(viva.en), cel = i ? i.celular : diez(viva.celular);
      h += renglon('Entró con el código', '<span class="mono">' + esc(codigo) + '</span>' + (q.nombre ? ', de ' + enlaceFicha(q.ficha, q.nombre) : '') +
        (cuando ? ' · ' + esc(corta(cuando, hoy)) : '') +
        (esCelular(cel) ? ' <button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.corregir(\'' + cel + '\')">✎ Corregir</button>' : ''));
      if (!i && viva && eraCliente(db, s, viva)) {
        h += renglon('Su código', 'No le cuenta: ya era cliente cuando lo usó.');
      } else if (cupoDelCodigo() && esId(s.id)) {
        var pone = i && i.activa === true ? leSuma(s).codigo : 0;
        h += renglon('Cupo por su código', i && i.activa === true
          ? pesos(cupoDelCodigo()) + ' activo' + (pone <= 0 ? ' · no le suma: sus datos ya dan lo máximo'
            : pone < cupoDelCodigo() ? ' · le suma ' + pesos(pone) + ', sin pasar de ' + pesos(techo()) : '') +
            ' <button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.quitar(\'' + esId_(s.id) + '\')">Quitar</button>'
          : 'Sin activar <button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.activar(\'' + esId_(s.id) + '\')">Activar ' + pesos(cupoDelCodigo()) + '</button>');
        var aut = viva ? viva.autoriza === true : !!(i && i.autoriza === true);
        h += renglon('¿Que ' + esc(q.nombre ? String(q.nombre).split(' ')[0] : 'quien lo invitó') + ' sepa que ya pagó?', aut ? 'Sí, lo autorizó' : 'No lo autorizó');
      }
    }
    if (D && !codigo && !primerCredito(db, s)) {
      var suyo = diez((o.celularDeRegistro && o.celularDeRegistro(s)) || s.telefono);
      if (esCelular(suyo)) h += renglon('Entró con un código', 'No <button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.corregir(\'' + suyo + '\')">Anotar uno</button>');
    }
    if (D) {
      var c = codigoDeLaFicha(D, s, o), n = c ? lista(D.invitados).filter(function (x) { return x && x.codigo === c.codigo; }).length : 0;
      if (c) {
        var debe = filas(db, D, o).filter(function (f) { return f.codigo === c.codigo && f.cupon.clave === 'por_entregar'; });
        h += renglon('Su código para invitar', '<span class="mono">' + esc(c.codigo) + '</span>' + (c.activo === false ? ' ' + chip('En pausa', 'gris') : '') +
          ' · ' + (n ? plural(n, 'entró 1', 'entraron ' + n) : 'nadie todavía') +
          ' <span data-cr="1"><button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.copiarEnlace(\'' + c.codigo + '\',this)">📋 Copiar enlace</button></span>');
        if (debe.length) {
          h += renglon('Descuentos por entregarle', chip(pesos(debe.reduce(function (t, f) { return t + f.cupon.valor; }, 0)), 'ojo') +
            ' por ' + debe.length + ' ' + plural(debe.length, 'invitado que pagó', 'invitados que pagaron') + ' a tiempo');
        }
      } else if (esId(s.id) && o.puente.codCliente(s) !== 'CL-0000') {
        h += renglon('Su código para invitar', 'Todavía no tiene <button class="btn btn-ghost btn-sm" onclick="InvitacionesCRM.crearCodigo(\'' + esId_(s.id) + '\')">Crear su código</button>');
      }
    }
    return h ? '<div class="sub-h">🎟 Invitaciones</div>' + h : '';
  }

  /* ------------------------------------------------------- lo que hace Joan */
  function puedeEscribir() { return aqui() && !mirando(); }
  function trasCambiar(id) {
    var ok = C.quedoEnDisco ? C.quedoEnDisco() : (C.guardar(), true);
    if (ok && C.render) { try { C.render(); } catch (e) { /* ya quedó guardado */ } }
    pintar();
    if (ok && id && C.reabrir) C.reabrir(id);
    return ok;
  }
  /* La ficha ya enlazada, o enlazada en este momento con lo que dijo la base. */
  function conInvitacion(id) {
    var s = fichaPorId(id);
    if (!s) return null;
    if (!s.invitacion && D) {
      var o = opc(), db = C.db();
      lista(D.invitados).some(function (x) {
        var f = x && fichaDeInvitado(db, x, o);
        if (f && f.ficha === s) { enlazar(db, D, s, x, o); return true; }
        return false;
      });
    }
    return s.invitacion && typeof s.invitacion === 'object' ? s : null;
  }
  function activar(id) {
    if (!puedeEscribir() || !cupoDelCodigo()) return;
    var f = fichaPorId(id);
    if (!f) return;
    var pone = leSuma(f).codigo;
    if (!C.confirmar('Le activas a ' + f.nombre + ' ' + pesos(cupoDelCodigo()) + ' de cupo por su código.\n\nEs cupo, no plata: lo que le entregas lo apruebas tú, crédito por crédito. Se suma a lo de sus datos, sin pasar de ' +
      pesos(techo()) + (pone <= 0 ? ': a esta persona no le sube nada, sus datos ya dan lo máximo'
        : pone < cupoDelCodigo() ? ': a esta persona le sube ' + pesos(pone) : '') + '.\n\n¿Lo activo?')) return;
    var s = conInvitacion(id);
    if (!s) { C.avisar('No encuentro con qué código entró. Ábrelo desde 🎟 Invitaciones y vuelve a intentar.'); return; }
    prender(s, 'joan', { hoy: C.hoy });
    trasCambiar(id);
  }
  function quitar(id) {
    if (!puedeEscribir()) return;
    var s = conInvitacion(id);
    if (!s || s.invitacion.activa !== true) return;
    if (!C.confirmar('Le quitas a ' + s.nombre + ' el cupo por su código. Le queda el de sus datos y lo que haya ganado pagando; lo que ya le prestaste no cambia.\n\n¿Lo quito?')) return;
    s.invitacion.activa = false; s.invitacion.activaPor = null; s.invitacion.activadaEn = null;
    trasCambiar(id);
  }
  function filaDeFicha(id) {
    return D ? filas(C.db(), D, opc()).filter(function (f) { return f.ficha && String(f.ficha.id) === String(id); })[0] || null : null;
  }
  function yaSeLoDi(id) {
    if (!puedeEscribir()) return;
    var f = filaDeFicha(id);
    if (!f || f.cupon.clave !== 'por_entregar') return;
    var quien = f.invita.nombre || 'quien lo invitó';
    if (!C.confirmar('Anoto que ya le diste a ' + quien + ' ' + pesos(f.cupon.valor) + ' de descuento por traer a ' + f.nombre +
      '.\n\nEsto NO se lo descuenta: se lo das tú al cobrarle, con «Se lo perdoné» y el motivo «cupón», sin el nombre de nadie. ¿Ya se lo diste?')) return;
    var s = conInvitacion(id);
    if (!s) return;
    s.invitacion.cupon = { valor: f.cupon.valor, en: C.hoy() };
    trasCambiar('');
  }
  function deshacerCupon(id) {
    if (!puedeEscribir()) return;
    var s = fichaPorId(id), i = s && s.invitacion;
    if (!i || !i.cupon) return;
    if (!C.confirmar('Vuelve a quedar «Por entregar». Si de verdad le hiciste el descuento, ese no se toca: esto es solo la anotación.\n\n¿Lo devuelvo?')) return;
    i.cupon = null;
    trasCambiar('');
  }
  /* El botón dice «Copiado» solo si de verdad se copió. */
  function copiarEnlace(codigo, boton) {
    if (!aqui() || !esCodigo(codigo)) return Promise.resolve(false);
    return Promise.resolve(C.copiar(enlace(codigo))).then(function (ok) {
      if (ok !== true || !boton) return ok === true;
      var antes = boton.textContent;
      boton.textContent = '✓ Copiado';
      if (C.despues) C.despues(function () { boton.textContent = antes; }, 2000);
      return true;
    });
  }
  function nubeNo(e) { C.avisar(falta(e) ? 'Tu base todavía no tiene esta parte: corre ' + MIGRACION + ' en el SQL Editor.' : 'No quedó: ' + enPalabras(e)); }
  function crearCodigo(id) {
    if (!puedeEscribir()) return Promise.resolve(false);
    var s = fichaPorId(id);
    if (!s) return Promise.resolve(false);
    return C.rpc('codigos_de_invitar_joan', { p_clave: C.clave(), p_socios: [{ socio: C.puente.codCliente(s), nombre: s.nombre || '' }] }).then(function (j) {
      if (!j || j.ok !== true || !lista(j.codigos).length) { C.avisar('No se creó. Su ficha necesita un número de cliente y un nombre.'); return false; }
      return traer(true);
    }, function (e) { nubeNo(e); return false; });
  }
  function ponerActivo(codigo, activo) {
    if (!puedeEscribir() || !esCodigo(codigo)) return Promise.resolve(false);
    if (!activo && !C.confirmar('El código ' + codigo + ' deja de servir para entrar, y su dueño lee en la app que está en pausa. Los que ya entraron con él se quedan.\n\n¿Lo pauso?')) return Promise.resolve(false);
    return C.rpc('codigo_de_invitar_apagar_joan', { p_clave: C.clave(), p_codigo: codigo, p_activo: activo }).then(function (j) {
      if (!j || j.ok !== true) { C.avisar('No quedó: ese código ya no existe.'); return false; }
      return traer(true);
    }, function (e) { nubeNo(e); return false; });
  }
  function pausar(codigo) { return ponerActivo(codigo, false); }
  function encender(codigo) { return ponerActivo(codigo, true); }

  /* Corregir quién invitó a quién: cambia la BASE (lo que ven la app y esta
     tabla); la ficha se pone al día sola cuando vuelve la respuesta. */
  function corregir(celular) {
    var cel = diez(celular);
    if (!puedeEscribir() || !esCelular(cel)) return;
    var i = invitadoDe(cel), f = null;
    if (D) f = filas(C.db(), D, opc()).filter(function (x) { return x.celular === cel; })[0] || null;
    var nombre = (f && f.nombre) || bonito(cel), q = i ? quienInvita(C.db(), D, i.codigo, opc()) : null;
    C.modal('🎟 Quién invitó a ' + nombre,
      '<p class="muted" style="margin-bottom:12px">' + esc(bonito(cel)) + (i ? '. Hoy figura con <b class="mono">' + esc(i.codigo) + '</b>' + (q.nombre ? ', de ' + esc(q.nombre) : '') + '.' : '. No figura con ningún código.') + '</p>' +
      '<div class="field"><label>Código de quien lo invitó</label><input id="invCorCod" value="' + esc(i ? i.codigo : '') + '" autocapitalize="characters" autocomplete="off" maxlength="60" placeholder="LAURA-7K2M">' +
      '<div class="help">Se corrige en la nube. ' + (i && i.autoriza === true
        ? 'Si cambias el código, deja de valer el permiso que dio: era para que lo supiera ' + esc(q.nombre || 'esa persona') + '.'
        : 'El permiso para que se sepa que ya pagó solo lo puede dar esa persona.') + '</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-rojo" onclick="InvitacionesCRM.guardarCorreccion(\'' + cel + '\')">Guardar</button>' +
      (i && i.autoriza === true ? '<button class="btn btn-ghost" onclick="InvitacionesCRM.quitarPermiso(\'' + cel + '\')">Retirar su permiso</button>' : '') +
      (i ? '<button class="btn btn-ghost" onclick="InvitacionesCRM.quitarCodigo(\'' + cel + '\')">Quitarle el código</button>' : '') + '</div>');
  }
  /* Lo que se acaba de borrar en la base sale YA de la lista que hay aquí: si la
     pregunta que sigue se cae, alDia() no lo puede volver a enlazar. */
  function sacarDeLaLista(cel) {
    if (D) D.invitados = lista(D.invitados).filter(function (i) { return !i || diez(i.celular) !== cel; });
  }
  function mandarCorreccion(cel, codigo, quitarElPermiso) {
    return C.rpc('invitado_corregir_joan', { p_clave: C.clave(), p_celular: cel, p_codigo: codigo, p_quitar_permiso: quitarElPermiso }).then(function (j) {
      if (j && j.ok === true) return true;
      C.avisar(j && j.motivo === 'codigo' ? 'Ese código no existe. Míralo en la lista de códigos, abajo en 🎟 Invitaciones.'
        : j && j.motivo === 'celular' ? 'Ese celular no sirve: son diez números y empieza por 3.' : 'No quedó. Vuelve a intentar.');
      return false;
    }, function (e) { nubeNo(e); return false; });
  }
  function guardarCorreccion(celular) {
    var cel = diez(celular);
    if (!puedeEscribir() || !esCelular(cel)) return Promise.resolve(false);
    var cod = String(C.valor('invCorCod') || '').trim();
    if (!cod) { C.avisar('Escribe el código de quien lo invitó. Para dejarlo sin código usa «Quitarle el código».'); return Promise.resolve(false); }
    return mandarCorreccion(cel, cod, false).then(function (ok) { if (!ok) return false; C.cerrar(); return traer(true); });
  }
  function quitarPermiso(celular) {
    var cel = diez(celular), i = invitadoDe(cel);
    if (!puedeEscribir() || !i) return Promise.resolve(false);
    if (!C.confirmar('Retiras el permiso que dio para que se sepa que ya pagó. Quien lo invitó no recibe descuento por esta persona, ni los ' +
      pesos(C.motor.GARANTIA_POR_REFERIDO) + ' de garantía. Es lo que se hace si te lo pide por el chat.\n\n¿Lo retiro?')) return Promise.resolve(false);
    return mandarCorreccion(cel, i.codigo, true).then(function (ok) { if (!ok) return false; C.cerrar(); return traer(true); });
  }
  function quitarCodigo(celular) {
    var cel = diez(celular), i = invitadoDe(cel);
    if (!puedeEscribir() || !i) return Promise.resolve(false);
    var f = fichaDeInvitado(C.db(), i, opc()), s = f ? f.ficha : null;
    if (!C.confirmar('Se borra que entró con ' + i.codigo + ': no cuenta para quien lo invitó y no hay descuento.' +
      (s && s.invitacion ? ' En su ficha se quita el cupo de su código, y «Referido por» queda en blanco si era por ese código.' : '') + '\n\n¿Lo borro?')) return Promise.resolve(false);
    return mandarCorreccion(cel, '', false).then(function (ok) {
      if (!ok) return false;
      sacarDeLaLista(cel);
      /* La ficha se busca OTRA VEZ: mientras la nube contestaba pudo entrar otra
         cartera (dos pestañas, un respaldo). */
      var f2 = fichaDeInvitado(C.db(), i, opc()), s2 = f2 ? f2.ficha : null;
      if (s2 && s2.invitacion && diez(s2.invitacion.celular) === cel) {
        if (s2.referidoPor && s2.referidoPor === s2.invitacion.de) s2.referidoPor = null;
        delete s2.invitacion;
        trasCambiar('');
      }
      C.cerrar();
      return traer(true);
    });
  }
  /** Para «🚫 Borrar a alguien que lo pidió» (confirmarSuprimir, en crm.html). Se va de
   *  la base con qué código entró y el permiso que dio; en su ficha ese permiso se
   *  apaga, y lo demás se queda con el resto de su historial. Nunca rechaza:
   *  devuelve la línea que va en el «Listo». */
  function suprimir(celular) {
    var cel = diez(celular);
    if (!aqui() || mirando() || !esCelular(cel)) return Promise.resolve('');
    var otraVez = ' Vuelve a tocar «🚫 Borrar a alguien que lo pidió» con el mismo celular.';
    function no(porque) { return '\n\nCon qué código llegó, si llegó con uno, NO se borró (' + String(porque).replace(/\.$/, '') + ').' + otraVez; }
    if (!si('listo')) return Promise.resolve(no('la nube no está conectada'));
    return C.rpc('invitado_corregir_joan', { p_clave: C.clave(), p_celular: cel, p_codigo: '', p_quitar_permiso: false }).then(function (j) {
      if (!j || j.ok !== true) return no('la nube dijo que no');
      sacarDeLaLista(cel);
      var conPermiso = socios(C.db()).filter(function (s) {
        return s && s.invitacion && s.invitacion.autoriza === true && diez(s.invitacion.celular) === cel;
      });
      conPermiso.forEach(function (s) { s.invitacion.autoriza = false; });
      var quedo = conPermiso.length ? trasCambiar('') : true;
      if (j.quitado === true || conPermiso.length) traer(true);
      /* Si además invita, su código sigue mostrando su nombre a quien entre con él. */
      var suyo = D ? socios(C.db()).filter(function (s) { return s && diez(s.telefono) === cel; })
        .map(function (s) { return codigoDeLaFicha(D, s, opc()); }).filter(function (c) { return c && c.activo === true; })[0] : null;
      return (j.quitado === true ? '\n\nTambién borré con qué código llegó.' : '') +
        (!conPermiso.length ? '' : quedo ? '\n\nEn su ficha retiré el permiso para que se sepa que ya pagó.'
          : '\n\nEl permiso de su ficha NO quedó retirado: otra pestaña guardó antes. Recarga.' + otraVez) +
        (suyo ? '\n\nSu código para invitar (' + suyo.codigo + ') sigue sirviendo: si también pidió eso, páusalo en 🎟 Invitaciones.' : '');
    }).then(null, function (e) { return falta(e) ? '' : no(enPalabras(e)); });
  }
  function excel() {
    if (!aqui() || !D) { if (C && C.avisar) C.avisar('Todavía no he traído la lista de la nube.'); return; }
    C.descargar('invitaciones-' + C.hoy() + '.csv', csv(filas(C.db(), D, opc())));
  }

  return {
    /* lo puro, para las pruebas y para crm.html */
    MUCHOS: MUCHOS, DIAS_MUCHOS: DIAS_MUCHOS, MIGRACION: MIGRACION, SITIO: SITIO,
    esCodigo: esCodigo, enlace: enlace, nombreDelCodigo: nombreDelCodigo, dia: dia, corta: corta,
    fichaDeInvitado: fichaDeInvitado, quienInvita: quienInvita, codigoDeLaFicha: codigoDeLaFicha,
    primerCredito: primerCredito, eraCliente: eraCliente, filas: filas, cuponDe: cuponDe, resumen: resumen,
    codigosConAfan: codigosConAfan, porEntregarEnLaCartera: porEntregarEnLaCartera,
    enlazar: enlazar, conciliar: conciliar, celda: celda, csv: csv,
    /* la pantalla */
    configurar: configurar, traer: traer, abrir: abrir, pintar: pintar, alDia: alDia,
    estado: function () { return ESTADO; }, datos: function () { return D; },
    porEntregar: function () { return aqui() ? porEntregarEnLaCartera(C.db(), opc()) : 0; },
    chipRegistro: chipRegistro, prellenar: prellenar, campoFicha: campoFicha, esperarFicha: esperarFicha, olvidarFicha: olvidarFicha,
    tocoLaCasilla: tocoLaCasilla, fotosLlegaron: fotosLlegaron, alGuardarFicha: alGuardarFicha, alCrear: alCrear,
    bloqueFicha: bloqueFicha, fichaHTML: fichaHTML,
    /* lo que tocan los botones */
    activar: activar, quitar: quitar, yaSeLoDi: yaSeLoDi, deshacerCupon: deshacerCupon, copiarEnlace: copiarEnlace,
    crearCodigo: crearCodigo, pausar: pausar, encender: encender, corregir: corregir, guardarCorreccion: guardarCorreccion,
    quitarPermiso: quitarPermiso, quitarCodigo: quitarCodigo, suprimir: suprimir, excel: excel
  };
});
