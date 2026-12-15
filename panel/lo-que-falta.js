/* ============================================================================
 * LO QUE EL CLIENTE DEJÓ EN BLANCO — 15 de diciembre de 2026
 *
 * Joan: «quiero que también al yo ver la información del cliente me muestres lo
 * que le falta por diligenciar… que me muestres o lo dejes en blanco, para yo
 * saber qué más le faltó».
 *
 * POR QUÉ NO SE VEÍA. La ficha y «👁 Ver datos» botaban el renglón vacío: lo que
 * faltaba no salía como faltante, no salía. Lo único que se avisaba eran las
 * fotos. Y había algo peor en la ficha: a qué se dedica, sus gastos, qué día le
 * pagan y su segunda referencia se guardaban (s.vinculacion) y no se pintaban en
 * ninguna parte, así que Joan no tenía cómo saber si los había llenado.
 *
 * LAS REGLAS DE ESTE ARCHIVO:
 *  1. La lista de lo que se pregunta NO se copia: es CAMPOS de app/cuenta.js, la
 *     del formulario. Una pregunta nueva del registro sale aquí sola.
 *  2. Lo vacío se ve, con su nombre, y arriba se dice cuánto es.
 *  3. Lo obligatorio y lo opcional no se mezclan: un «cargo» en blanco no es lo
 *     mismo que no tener a dónde consignarle.
 *  4. No se inventa el motivo. «Sin llenar» es lo que se sabe; «no quiso», no.
 *  5. De una ficha que no guarda un registro no se dice que «dejó en blanco» lo
 *     que esa ficha nunca pregunta: se dice que esos datos no están aquí.
 *
 * Solo arma texto: no le pregunta a la nube, no guarda nada y no le escribe a
 * nadie. Todo lo que escribió el cliente pasa por escapar().
 * ========================================================================== */
(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.LoQueFalta = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* En el orden del registro, con la voz del CRM. «cobro» no está en CAMPOS: es
     el paso «¿Dónde te enviamos la plata?», que vive en app/cuentas-pago.js. */
  var GRUPOS = [
    { id: 'identidad', titulo: 'Quién es' },
    { id: 'contacto', titulo: 'Cómo se le contacta' },
    { id: 'domicilio', titulo: 'Dónde vive' },
    { id: 'ingresos', titulo: 'De qué vive' },
    { id: 'cobro', titulo: 'Dónde recibe la plata' },
    { id: 'referencias', titulo: 'Sus referencias' }
  ];

  /* El nombre de cada dato cuando se lee SUELTO, en el resumen de arriba: «Cuánto
     lleva ahí» sirve debajo de «Dónde vive» y solo, no dice nada. Lo que no esté
     aquí (una pregunta nueva) sale con la etiqueta de su renglón. */
  var SUELTO = {
    tipo_doc: 'Tipo de documento', documento: 'Número de documento', expedicion: 'Fecha de expedición',
    celular2: 'Otro celular', tipo_vivienda: 'Si la vivienda es propia o en arriendo',
    anos_direccion: 'Cuánto lleva en esa vivienda', antiguedad: 'Cuánto lleva en ese trabajo',
    ingreso_mes: 'Cuánto gana', gastos_mes: 'Cuánto se le va fijo al mes', cobro: 'Dónde recibe la plata'
  };

  /* Las ocho llaves del paso de cobro (LLAVES_DEL_REGISTRO, app/cuentas-pago.js;
     pruebas/lo-que-falta.test.js vigila que no se separen). */
  var DE_COBRO = ['nequi', 'daviplata', 'llave_breb', 'banco', 'banco_codigo', 'banco_tipo', 'banco_numero', 'cuentas_mias'];
  /* Lo que viaja en el registro y no lo escribió la persona: el sello, y lo que
     anotó su teléfono de las fotos (sale abajo, en palabras). */
  var NO_SON_RESPUESTAS = ['cuentas_sello', 'fotos_tomadas', 'cedula_leida_con'];

  function texto(v) { return v === undefined || v === null ? '' : String(v).trim(); }
  function objeto(v) { return v && typeof v === 'object' ? v : {}; }
  function escapar(v) {
    return texto(v).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  /* «2000000» se lee mal. Solo si TODO es un número redondo: con letras («como
     dos millones») o con centavos, queda como lo escribió. */
  function enPesos(v, pesos) {
    var t = texto(v);
    if (typeof pesos !== 'function' || !/^\$?\s*(\d+|\d{1,3}([.,]\d{3})+)$/.test(t)) return t;
    return pesos(Number(t.replace(/\D/g, '')));
  }
  function camposDe(E) { var c = objeto(E).campos; return Array.isArray(c) ? c : []; }
  function etiquetaDe(E, c) { return texto(objeto(objeto(E).etiquetas)[c.id]) || texto(c.etiqueta) || c.id; }

  /* Un renglón: {id, grupo, k, v, nota, obligatorio}. `v` vacío = en blanco. */
  function renglon(E, c, valor, nota) {
    return { id: c.id, grupo: c.grupo, k: etiquetaDe(E, c), nota: nota || '', obligatorio: !!c.obligatorio,
             v: c.tipo === 'pesos' ? enPesos(valor, E.pesos) : texto(valor) };
  }

  /* Con una forma de recibir la plata basta. Si dio alguna, salen las que dio y
     las otras no son un faltante; si no dio ninguna, es UN dato en blanco. «Dijo
     que son a su nombre» o un tipo de cuenta suelto no son una cuenta. */
  var NO_ES_CUENTA = { banco_codigo: 1, banco_tipo: 1, cuentas_mias: 1 };
  function deCobro(formas) {
    var dadas = formas.filter(function (f) { return texto(f.v); });
    if (!dadas.some(function (f) { return !NO_ES_CUENTA[f.id]; })) return [{ id: 'cobro', grupo: 'cobro', k: 'Nequi, Daviplata, Bre-B o banco', v: '', nota: '', obligatorio: true }];
    return dadas.map(function (f) {
      return { id: f.id, grupo: 'cobro', k: f.k, v: texto(f.v), nota: f.nota || '', obligatorio: false };
    });
  }

  /* --------------------------------------------------------------------------
   * LO QUE DECLARÓ AL REGISTRARSE («👁 Ver datos» de 📥 Registrados)
   *
   * r: la fila de la bandeja, {nombre, cedula, telefono, datos}. Quien entró con
   * un código de invitación no trae `datos`: su nombre, su cédula y su celular
   * están en la fila, y lo demás nunca se le preguntó o no lo llenó.
   * Devuelve la lista de renglones, o null si no llegó la lista de preguntas.
   * ------------------------------------------------------------------------ */
  function delRegistro(r, E) {
    E = objeto(E);
    var campos = camposDe(E), fila = objeto(r), d = objeto(fila.datos);
    if (!campos.length) return null;
    var enLaFila = { documento: fila.cedula, celular: fila.telefono };
    var nombreDeLaFila = !texto(d.nombres) && !texto(d.apellidos) && texto(fila.nombre);
    var rs = [], conocidas = {};
    if (nombreDeLaFila) rs.push({ id: 'nombre', grupo: 'identidad', k: 'Nombre', v: nombreDeLaFila, nota: '', obligatorio: true });
    campos.forEach(function (c) {
      conocidas[c.id] = true;
      if (nombreDeLaFila && (c.id === 'nombres' || c.id === 'apellidos')) return;
      rs.push(renglon(E, c, texto(d[c.id]) || texto(enLaFila[c.id])));
    });
    rs = rs.concat(deCobro(DE_COBRO.map(function (k) {
      conocidas[k] = true;
      return { id: k, k: etiquetaDe(E, { id: k, etiqueta: k.replace(/_/g, ' ') }), v: d[k] };
    })));
    /* Lo demás que trae el registro (la versión de la política, o una llave que
       todavía no tiene nombre) se sigue viendo, al final. Aquí vacío no es
       «faltó»: nadie se lo preguntó. */
    Object.keys(d).forEach(function (k) {
      if (conocidas[k] || NO_SON_RESPUESTAS.indexOf(k) >= 0 || !texto(d[k])) return;
      rs.push({ id: k, grupo: 'otros', k: etiquetaDe(E, { id: k, etiqueta: k.replace(/_/g, ' ') }), v: texto(d[k]), nota: '', obligatorio: false });
    });
    return rs;
  }

  /* --------------------------------------------------------------------------
   * LO QUE DICE SU FICHA
   *
   * Manda lo de la ficha (Joan pudo corregirlo); si ahí no está y en su registro
   * sí, se muestra lo del registro y se dice de dónde sale: no es un faltante,
   * pero la garantía y el resto del CRM leen la ficha.
   *
   * E.celular y E.banco llegan armados por el CRM, que ya sabe escribirlos.
   * Devuelve {renglones, hayRegistro, sinRegistro}: sinRegistro son los ids de lo
   * que solo pregunta el registro, cuando la ficha no guarda ninguno. null si no
   * llegó la lista de preguntas.
   * ------------------------------------------------------------------------ */
  function delCliente(s, E) {
    E = objeto(E);
    var campos = camposDe(E), f = objeto(s), v = objeto(f.vinculacion), ref = objeto(f.referencia);
    if (!campos.length) return null;
    var hayRegistro = campos.some(function (c) { return !!texto(v[c.id]); });
    var quincena = Number(f.ingresoQuincenal) || 0;
    var EN_SU_REGISTRO = 'está en su registro, no en la ficha';
    var ficha = {
      documento: f.cedula, celular: E.celular, celular2: f.telefono2, correo: f.email,
      ciudad: f.ciudad, barrio: f.barrio, direccion: f.direccion,
      /* La ficha lo guarda en minúscula («arriendo»); aquí se lee como en el registro. */
      tipo_vivienda: [texto(f.tipoVivienda).replace(/^./, function (l) { return l.toUpperCase(); }), texto(f.numeroVivienda)].filter(Boolean).join(' '),
      ref1_nombre: ref.nombre, ref1_celular: ref.telefono
    };
    var rs = [], sinRegistro = [];
    /* El nombre ya es el título del cuadro: solo se lista si no está. */
    if (!texto(f.nombre)) rs.push({ id: 'nombre', grupo: 'identidad', k: 'Nombre', v: '', nota: '', obligatorio: true });
    campos.forEach(function (c) {
      if (c.id === 'nombres' || c.id === 'apellidos') return;
      var suyo = texto(v[c.id]);
      /* La ficha guarda el ingreso por quincena y el registro lo pregunta al mes:
         son dos cifras, y con cualquiera de las dos ya se sabe cuánto gana. */
      if (c.id === 'ingreso_mes') {
        if (quincena > 0) rs.push({ id: 'ingreso_quincena', grupo: c.grupo, k: 'Ingreso por quincena', nota: '', obligatorio: false,
                                    v: typeof E.pesos === 'function' ? E.pesos(quincena) : String(quincena) });
        if (suyo || !(quincena > 0)) rs.push(renglon(E, c, suyo, suyo && !(quincena > 0) ? EN_SU_REGISTRO : ''));
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(ficha, c.id)) {
        if (hayRegistro) rs.push(renglon(E, c, suyo));
        else if (c.obligatorio) sinRegistro.push(c.id);
        return;
      }
      var mio = texto(ficha[c.id]);
      rs.push(renglon(E, c, mio || suyo, !mio && suyo ? EN_SU_REGISTRO : ''));
    });
    var forma = function (id, k, mio, suyo) {
      return { id: id, k: k, v: texto(mio) || texto(suyo), nota: !texto(mio) && texto(suyo) ? EN_SU_REGISTRO : '' };
    };
    rs = rs.concat(deCobro([
      forma('llave', 'Llave / transferencia', f.llave, ''),
      forma('nequi', 'Nequi', f.nequi, v.nequi),
      forma('daviplata', 'Daviplata', f.daviplata, v.daviplata),
      forma('llave_breb', 'Llave Bre-B', f.llaveBreb, v.llave_breb),
      forma('banco', 'Cuenta de banco', E.banco, [texto(v.banco), texto(v.banco_tipo).toLowerCase(), texto(v.banco_numero)].filter(Boolean).join(' · '))
    ]));
    return { renglones: rs, hayRegistro: hayRegistro, sinRegistro: sinRegistro };
  }

  /* --------------------------------------------------------------------------
   * EL RESUMEN DE ARRIBA
   * ------------------------------------------------------------------------ */
  var ORDINAL = { 1: 'primera', 2: 'segunda', 3: 'tercera' };
  var PARTE = { nombre: 'Nombre', parentesco: 'Parentesco', celular: 'Celular' };

  /** Los nombres de lo que está en blanco: {obligatorios, opcionales}. Una
   *  referencia entera en blanco (sin nombre, sin parentesco y sin celular) es
   *  UNA cosa que falta, no tres. */
  function enBlanco(rs) {
    var ob = [], op = [], refs = {};
    (Array.isArray(rs) ? rs : []).forEach(function (r) {
      var m = /^ref(\d)_/.exec(r.id);
      if (!m) return;
      var R = refs[m[1]] = refs[m[1]] || { son: 0, vacias: 0, conNombre: false };
      R.son++; if (!r.v) R.vacias++; if (/_nombre$/.test(r.id)) R.conNombre = true;
    });
    (Array.isArray(rs) ? rs : []).forEach(function (r) {
      if (r.v || r.grupo === 'otros') return;
      var lista = r.obligatorio ? ob : op, m = /^ref(\d)_(.+)$/.exec(r.id), nombre;
      if (m) {
        var cual = (ORDINAL[m[1]] || 'otra') + ' referencia', R = refs[m[1]];
        nombre = R.conNombre && R.son === R.vacias ? cual.charAt(0).toUpperCase() + cual.slice(1)
          : (PARTE[m[2]] || r.k) + ' de la ' + cual;
      } else nombre = SUELTO[r.id] || r.k;
      if (ob.indexOf(nombre) < 0 && op.indexOf(nombre) < 0) lista.push(nombre);
    });
    return { obligatorios: ob, opcionales: op };
  }

  function cuantos(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
  /* «otro celular, dirección y su cargo». */
  function enFrase(nombres) {
    var l = nombres.map(function (n) { return n.charAt(0).toLowerCase() + n.slice(1); });
    return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];
  }

  /**
   * UN título y UNA lista: los datos obligatorios y las fotos que faltan, que es lo
   * que hay que pedirle. Lo opcional va en una frase: en etiquetas, el resumen medía
   * 300 píxeles y empujaba la plata del cliente fuera de la pantalla (lo vio la foto).
   * @param {object} a
   *   blanco       lo de enBlanco()
   *   fotos        los nombres de las que faltan; sin el dato, no se habla de fotos
   *   notaFotos    lo que hay que decir de las fotos cuando no se sabe si faltan
   *   sinRegistro  (ficha) ids de lo que solo pregunta el registro y aquí no está
   *   etiquetas    para nombrar los de sinRegistro
   *   deFicha      la ficha no guarda un registro: lo que falta es de la ficha, no
   *                algo que el cliente «dejó» en blanco
   *   nota         una frase más, al final (cómo se registró)
   *   verTodo      id a donde baja «Ver todos sus datos»
   */
  function aviso(a) {
    var x = objeto(a), b = objeto(x.blanco), ob = b.obligatorios || [], op = b.opcionales || [], fotos = x.fotos || [];
    var total = ob.length + fotos.length, h;
    var linea = function (html) { return '<div class="en-blanco-t">' + html + '</div>'; };
    if (total) {
      h = '<b>📋 ' + (x.deFicha ? 'A esta ficha le ' : 'Le ') + (total === 1 ? 'falta ' : 'faltan ') +
        [ob.length ? cuantos(ob.length, 'dato', 'datos') : '', fotos.length ? cuantos(fotos.length, 'foto', 'fotos') : ''].filter(Boolean).join(' y ') + ':</b>' +
        '<div class="en-blanco-lista">' + ob.concat(fotos.map(function (f) { return '📷 ' + f; })).map(function (n) {
          return '<span class="chip">' + escapar(n) + '</span>';
        }).join('') + '</div>';
      if (op.length) h += linea('También en blanco, pero ' + (op.length === 1 ? 'es opcional: ' : 'son opcionales: ') + escapar(enFrase(op)) + '.');
    } else if (op.length) {
      h = '<b>📋 ' + (x.deFicha ? 'Esta ficha tiene los datos principales.' : 'Llenó todos los datos obligatorios.') + '</b>' +
        linea('En blanco ' + (op.length === 1 ? 'quedó uno opcional: ' : 'quedaron ' + op.length + ' opcionales: ') + escapar(enFrase(op)) + '.');
    } else {
      h = '<b>✅ ' + (x.deFicha ? 'Esta ficha no tiene datos en blanco.' : 'No dejó ningún dato en blanco.') + '</b>';
    }
    if (!fotos.length && texto(x.notaFotos)) h += linea('📷 ' + escapar(x.notaFotos));
    if (x.sinRegistro && x.sinRegistro.length) {
      h += linea('Los datos que solo pregunta el registro de la app no están en esta ficha: ' +
        escapar(enFrase(enBlanco(x.sinRegistro.map(function (id) {
          return { id: id, grupo: '', k: texto(objeto(x.etiquetas)[id]) || id, v: '', obligatorio: true };
        })).obligatorios)) + '.');
    }
    if (texto(x.nota)) h += linea(escapar(x.nota));
    if (texto(x.verTodo)) h += linea('<button class="en-blanco-ver" onclick="irATarjetaChat(\'' + escapar(x.verTodo) + '\')">Ver todos sus datos ↓</button>');
    return '<div class="alerta ' + (total ? 'warn' : op.length ? 'info' : 'ok') + ' en-blanco-aviso">' + h + '</div>';
  }

  /* --------------------------------------------------------------------------
   * LA LISTA COMPLETA, POR GRUPOS, CON LO VACÍO A LA VISTA
   *
   * extras: [{grupo, html}] — un renglón que el CRM ya sabe pintar (el enlace del
   * mapa). Es HTML de la casa, no del cliente.
   * ------------------------------------------------------------------------ */
  function pintarRenglon(r) {
    var v = r.v ? escapar(r.v) + (r.nota ? ' <span class="muted">· ' + escapar(r.nota) + '</span>' : '')
      : '<span class="en-blanco' + (r.obligatorio ? '' : ' opcional') + '">' + (r.obligatorio ? 'sin llenar' : 'en blanco · opcional') + '</span>';
    return '<div class="info-row"><span class="k">' + escapar(r.k) + '</span><span class="vv">' + v + '</span></div>';
  }
  function pintar(rs, extras) {
    var conocido = {};
    GRUPOS.forEach(function (g) { conocido[g.id] = true; });
    return GRUPOS.concat([{ id: 'otros', titulo: 'Además' }]).map(function (g) {
      var h = (Array.isArray(rs) ? rs : []).filter(function (r) { return g.id === 'otros' ? !conocido[r.grupo] : r.grupo === g.id; })
        .map(pintarRenglon).join('') +
        (extras || []).filter(function (e) { return e && e.grupo === g.id; }).map(function (e) { return e.html || ''; }).join('');
      return h ? '<div class="grupo-datos">' + g.titulo + '</div>' + h : '';
    }).join('');
  }

  return {
    GRUPOS: GRUPOS, DE_COBRO: DE_COBRO, NO_SON_RESPUESTAS: NO_SON_RESPUESTAS,
    delRegistro: delRegistro, delCliente: delCliente, enBlanco: enBlanco, aviso: aviso, pintar: pintar
  };
});
