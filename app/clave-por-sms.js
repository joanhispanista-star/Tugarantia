/* ============================================================================
 * PONER LA CONTRASEÑA CON UN CÓDIGO POR MENSAJE — 22 de diciembre de 2026
 *
 * LO QUE PIDIÓ JOAN: una clienta no podía entrar porque olvidó la contraseña,
 * y «que podemos hacer para que ellos puedan recuperar contraseña». Hasta hoy
 * la única salida era dejarle un recado a Joan y esperar a que él diera una.
 *
 * Aquí viven las tres pantallas —el celular, el código, la contraseña: una cosa
 * por pantalla, la muestra que escogió Joan— y las tres llamadas a la base. Las
 * comparten las tres puertas (app/socio.html, play/ y platachat/); cada una solo
 * dice dónde se pintan y qué pasa al salir. Las reglas de verdad (a quién se le
 * manda, los topes, los intentos) están en base/20261223_clave_por_sms.sql: lo
 * de aquí se lo puede saltar cualquiera desde el navegador.
 *
 * LO QUE LAS FRASES NO DICEN, A PROPÓSITO:
 *   · Que el mensaje salió. La base contesta lo mismo a todos los números, para
 *     que nadie averigüe quién es cliente probando celulares; decir «te lo
 *     mandamos» sería mentira para quien no lo puede recibir.
 *   · WhatsApp. Este archivo también lo usan el registro y PlataChat, donde
 *     Joan no quiere que se prometa ese canal. Tu Garantía sí lo nombra, y lo
 *     pone su página (`salida`).
 * ==========================================================================*/
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.ClavePorSms = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LARGO_MINIMO = 8;             // el mismo de app/cuenta.js
  var VIVE_MS = 15 * 60000;         // lo que dura el código en la base
  var TOPE_MS = 30000;              // sin respuesta en este rato, se suelta el botón (el mismo de «Entrar» en play/)
  var LLAVE = 'tg_codigo_pedido';

  /* Las de la contraseña son las del registro (app/cuenta.js), palabra por
     palabra: una prueba las compara. */
  var TEXTOS = {
    red: 'No pude conectarme. Revisa que tengas internet y vuelve a intentar.',
    celular: 'Nos falta tu celular completo: son 10 números y empiezan por 3.',
    apagado: 'Ahora mismo no podemos mandar códigos. Déjanos un recado y te ayudamos a entrar.',
    muchas: 'Ya pediste varios códigos. Espera un rato para pedir otro, o déjanos un recado y te ayudamos a entrar.',
    muchos: 'Hubo muchos intentos con ese celular. Déjanos un recado y te ayudamos a entrar.',
    recado: 'Con ese celular no podemos cambiar la contraseña por aquí. Déjanos un recado y te ayudamos a entrar.',
    codigo: 'Escribe los 6 números del mensaje.',
    vencido: 'Ese código ya se venció: dura 15 minutos. Pide otro.',
    anulado: 'Ese código ya no sirve: hubo demasiados intentos. Pide otro.',
    clave_corta: 'Tu contraseña necesita al menos ' + LARGO_MINIMO + ' caracteres.',
    clave_larga: 'Esa contraseña es demasiado larga. Escoge una más corta.',
    clave_obvia: 'Esa contraseña es de las que más se prueban. Escoge otra.',
    clave_repetida: 'No repitas el mismo carácter: escoge algo que solo sepas tú.',
    clave_celular: 'No uses tu número de celular: es lo primero que alguien probaría.',
    clave_cedula: 'No uses tu número de cédula: está en cualquier recibo.',
    otra: 'No se pudo. Vuelve a intentar en un momento, o déjanos un recado y te ayudamos a entrar.'
  };

  /** Lo que se le dice al cliente cuando la base no contestó que sí. */
  function aviso(r) {
    var m = (r && r.motivo) || '';
    if (m === 'espera') {
      var s = Math.max(1, Math.round(Number(r.segundos) || 60));
      return 'Espera ' + s + (s === 1 ? ' segundo' : ' segundos') + ' para pedir otro código.';
    }
    if (m === 'codigo' && Number(r.quedan) > 0) {
      return 'Ese no es el código. ' + (Number(r.quedan) === 1 ? 'Te queda 1 intento' : 'Te quedan ' + Number(r.quedan) + ' intentos') + '.';
    }
    return TEXTOS.hasOwnProperty(m) ? TEXTOS[m] : TEXTOS.otra;
  }

  /** ¿Por el código ya no hay cómo seguir? Entonces la puerta ofrece el recado. */
  function tocaRecado(r) {
    return ['apagado', 'muchas', 'muchos', 'recado'].indexOf((r && r.motivo) || '') !== -1;
  }

  function celularLimpio(t) {
    var d = String(t === null || t === undefined ? '' : t).replace(/\D/g, '');
    if (d.length === 12 && d.indexOf('57') === 0) d = d.slice(2);
    return /^3\d{9}$/.test(d) ? d : '';
  }

  /** Los 6 números, aunque vengan con espacios o hayan pegado el mensaje entero. */
  function codigoLimpio(t) {
    var s = String(t === null || t === undefined ? '' : t);
    var suelto = /(?:^|\D)(\d{6})(?!\d)/.exec(s);
    if (suelto) return suelto[1];
    var d = s.replace(/[\s.\-]/g, '');
    return /^\d{6}$/.test(d) ? d : '';
  }

  /* Nunca rechaza: contesta {ok:true,…} o {ok:false, motivo}. */
  function llamar(cfg, funcion, datos) {
    var pedir = (cfg && cfg.fetch) || (typeof fetch === 'function' ? fetch : null);
    var base = String((cfg && cfg.url) || '').replace(/\/+$/, '');
    var no = { ok: false, motivo: 'red' };
    if (!base || !cfg.anon || !pedir) return Promise.resolve(no);
    return new Promise(function (listo) {
      var reloj = setTimeout(function () { listo(no); }, TOPE_MS);
      pedir(base + '/rest/v1/rpc/' + funcion, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anon, Authorization: 'Bearer ' + cfg.anon },
        body: JSON.stringify(datos)
      }).then(function (r) {
        /* 404: la función no está en la base (falta correr el SQL). No es su internet. */
        if (r.status === 404) return { ok: false, motivo: 'apagado' };
        if (!r.ok) return no;
        return r.text().then(function (t) {
          var j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
          return (j && typeof j.ok === 'boolean') ? j : no;
        });
      }).catch(function () { return no; }).then(function (r) { clearTimeout(reloj); listo(r); });
    });
  }
  function mal(motivo) { return Promise.resolve({ ok: false, motivo: motivo }); }

  /** Pide el código. Que conteste ok no quiere decir que el mensaje haya salido.
   *  `marca`: con 'platachat', el mensaje llega a nombre de PlataChat. */
  function pedirCodigo(cfg, celular, marca) {
    var c = celularLimpio(celular), datos = { p_celular: c };
    if (marca) datos.p_app = marca;
    return c ? llamar(cfg, 'pedir_codigo_clave', datos) : mal('celular');
  }
  /** ¿Es ese el código? No lo gasta. */
  function revisar(cfg, celular, codigo) {
    var c = celularLimpio(celular), n = codigoLimpio(codigo);
    if (!c) return mal('celular');
    return n ? llamar(cfg, 'revisar_codigo_clave', { p_celular: c, p_codigo: n }) : mal('codigo');
  }
  /** Cambia la contraseña. No abre sesión: después se entra como siempre. */
  function cambiar(cfg, celular, codigo, clave) {
    var c = celularLimpio(celular), n = codigoLimpio(codigo), k = String(clave === null || clave === undefined ? '' : clave);
    if (!c) return mal('celular');
    if (!n) return mal('codigo');
    if (k.length < LARGO_MINIMO) return mal('clave_corta');
    return llamar(cfg, 'clave_con_codigo', { p_celular: c, p_codigo: n, p_clave: k });
  }

  /* -------------------------------------------------- recordar que ya lo pidió
     Al salir a leer el mensaje, un Android con poca memoria cierra la página; al
     volver, el cliente caería en la entrada con un código en la mano y sin dónde
     escribirlo. Se guarda el celular, la hora y en qué puerta lo pidió (las tres
     comparten el guardado del teléfono); nunca el código ni la contraseña. */
  function recordar(cajon, celular, puerta, ahora) {
    var c = celularLimpio(celular);
    if (!c) return;
    try { cajon.setItem(LLAVE, JSON.stringify({ celular: c, puerta: puerta, en: Number(ahora) || Date.now() })); } catch (e) { /* sin guardar también sirve */ }
  }
  function recordado(cajon, puerta, ahora) {
    try {
      var j = JSON.parse(cajon.getItem(LLAVE) || 'null');
      var c = j && j.puerta === puerta && celularLimpio(j.celular), hace = (Number(ahora) || Date.now()) - Number(j && j.en);
      if (!c || !(hace >= 0) || hace >= VIVE_MS) return null;
      return { celular: c, hace: Math.floor(hace / 1000) };
    } catch (e) { return null; }
  }
  function olvidar(cajon) { try { cajon.removeItem(LLAVE); } catch (e) { /* nada */ } }

  /* -------------------------------------------------------- las tres pantallas
     abrir(o), y la página dice en `o`:
       caja          el id de la caja donde se pintan
       cfg, cajon    la nube y el localStorage
       puerta        cómo se llama ella (para recordar lo pedido)
       marca         'platachat' si el mensaje tiene que decir PlataChat
       celular       lo que ya había escrito en la entrada
       boton, otro   las clases de sus botones: el principal y los demás
       salida        cómo se llama el recado en la pantalla del código
       pie           lo que va debajo de la tarjeta
       alPintar()    anotar que la página está aquí; aqui() dice si sigue
       enCamino(p)   su escrituraEnCamino: que no se actualice sola encima
       volver(), recado(celular)   las dos salidas
       lista(celular, clave)       la contraseña ya es otra: entrar con ella   */
  var F = null;   // lo que está abierto: {o, paso, turno, celular, codigo, otraEn, ocupado, enDuda, reloj}
  var OTRO = 'No me llegó: mandarme otro';
  var AVISO = '<div id="csAviso" class="aviso ambar oculto" role="status"></div>';

  function $(id) { return document.getElementById(id); }
  function escrito(id) { var e = $(id); return String((e && e.value) || ''); }
  function bonito(c) { return c ? c.slice(0, 3) + ' ' + c.slice(3, 6) + ' ' + c.slice(6) : ''; }
  function principal(dice) {
    return '<button type="submit" id="csMandar" class="' + F.o.boton + '" style="margin-top:var(--e4)">' + dice + '</button>';
  }
  function boton(dice, hace, id) {
    return '<button type="button"' + (id ? ' id="' + id + '"' : '') + ' class="' + F.o.otro + '" style="margin-top:var(--e3)" ' +
      'onclick="ClavePorSms.' + hace + '()">' + dice + '</button>';
  }

  function abrir(o) {
    pararReloj();
    var escribio = celularLimpio(o.celular), antes = recordado(o.cajon, o.puerta);
    F = { o: o, turno: 0, celular: escribio, codigo: '', otraEn: 0, ocupado: false, enDuda: false, reloj: null };
    if (antes && (!escribio || escribio === antes.celular)) {
      F.celular = antes.celular;
      F.otraEn = Date.now() + (60 - antes.hace) * 1000;
      return pintarCodigo();
    }
    pintarCelular();
  }

  function pintar(paso, cuerpo) {
    pararReloj();
    F.paso = paso; F.turno++;
    F.o.alPintar();
    $(F.o.caja).innerHTML = '<form class="card" autocomplete="on" onsubmit="ClavePorSms.enviar();return false">' + cuerpo + '</form>' + (F.o.pie || '');
    ocupar(false);
    try { window.scrollTo(0, 0); } catch (e) { /* nada */ }
  }

  function pintarCelular() {
    pintar('celular',
      '<h3 class="tit">Recupera tu contraseña</h3>' +
      '<p class="sub">Te mandamos un código por mensaje de texto y con él pones una contraseña nueva.</p>' +
      '<label for="csCelular">Tu celular</label>' +
      '<input id="csCelular" type="tel" inputmode="numeric" autocomplete="username" placeholder="300 123 4567" value="' + bonito(F.celular) + '">' +
      principal('Mandarme el código') + AVISO +
      boton('Ya no tengo ese celular: dejar un recado', 'recado') +
      boton('Volver', 'volver'));
  }

  function pintarCodigo(dice, bien) {
    pintar('codigo',
      '<h3 class="tit">Escribe el código</h3>' +
      '<p class="sub">Si el <b>' + bonito(F.celular) + '</b> puede recibir el código, te llega un mensaje de texto con 6 números. ' +
        'Puede tardar un par de minutos.</p>' +
      '<label for="csCodigo">El código de 6 números</label>' +
      '<input id="csCodigo" type="text" inputmode="numeric" autocomplete="one-time-code" oninput="ClavePorSms.alEscribir(this)" ' +
        'style="font-size:30px;font-weight:700;letter-spacing:.42em;text-align:center;padding:14px 0 14px .42em;font-variant-numeric:tabular-nums">' +
      principal('Seguir') + AVISO +
      boton(OTRO, 'otro', 'csOtro') +
      boton(F.o.salida, 'recado') +
      boton('Volver', 'volver'));
    if (dice) avisar(dice, bien);
    F.reloj = setInterval(contar, 1000);
    contar();
  }

  function pintarClave() {
    pintar('clave',
      '<h3 class="tit">Tu contraseña nueva</h3>' +
      '<p class="sub">Escoge una que solo sepas tú, de 8 letras o números o más. No uses tu celular ni tu cédula.</p>' +
      /* Escondido: para que el llavero del teléfono sepa de qué cuenta es la que va a guardar. */
      '<input type="text" autocomplete="username" value="' + F.celular + '" hidden>' +
      '<label for="csClave">Contraseña nueva</label>' +
      '<input id="csClave" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false">' +
      '<label style="display:flex;align-items:center;gap:10px;font-weight:400;font-size:14px;margin-top:12px">' +
        '<input id="csVer" type="checkbox" checked onchange="ClavePorSms.ver()" style="width:20px;height:20px;margin:0;flex:none;accent-color:var(--marca,var(--rojo))">' +
        ' Verla mientras la escribo</label>' +
      principal('Guardar y entrar') + AVISO);
    ver();
  }
  /* La casilla nace como contraseña y se destapa aquí: el teclado de Android trata
     como contraseña visible la que alguna vez lo fue, y así no la aprende, no la
     corrige ni le agrega espacios. */
  function ver() {
    var c = $('csClave'), v = $('csVer');
    if (c && v) c.type = v.checked ? 'text' : 'password';
  }
  /* Pegó el mensaje entero, o lo escribió «482 915»: quedan los seis números. */
  function alEscribir(campo) { var n = codigoLimpio(campo.value); if (n) campo.value = n; }

  function avisar(texto, bien, conRecado) {
    var e = $('csAviso'); if (!e) return;
    e.innerHTML = texto + (conRecado ? boton('Dejar un recado', 'recado') : '');
    e.classList.toggle('ambar', !bien);
    e.classList.remove('oculto');
    /* En un celular pequeño, con el teclado abierto, el aviso queda debajo de lo que
       se ve: el botón parece no haber hecho nada. */
    if (e.scrollIntoView) e.scrollIntoView({ block: 'nearest' });
  }
  function noSePudo(r) { avisar(aviso(r), false, tocaRecado(r)); }

  /* Apagado, y que se note: en app/socio.html un botón con `disabled` se ve igual
     que uno que sirve, y la persona lo toca sin que pase nada. */
  function apagar(b, si) { b.disabled = si; b.style.opacity = si ? '.5' : ''; }

  /* Cuánto falta para pedir otro. Con el reloj, no restando de a uno: mientras la
     persona lee el mensaje la página se duerme, y al volver tiene que ser verdad. */
  function contar() {
    var b = $('csOtro');
    if (!F || F.paso !== 'codigo' || !F.o.aqui() || !b) return pararReloj();
    var faltan = Math.ceil((F.otraEn - Date.now()) / 1000);
    b.textContent = OTRO + (faltan > 0 ? ' (en ' + faltan + ' s)' : '');
    apagar(b, F.ocupado || faltan > 0);
    if (faltan <= 0) pararReloj();
  }
  function pararReloj() { if (F && F.reloj) { clearInterval(F.reloj); F.reloj = null; } }
  function ocupar(si) {
    F.ocupado = si;
    var b = $('csMandar'); if (b) apagar(b, si);
    if (F.paso === 'codigo') contar();
  }

  /* La respuesta solo vale si la persona sigue en la pantalla desde la que la
     pidió. «Volver» no se apaga mientras viaja: nadie se queda atrapado. */
  function viajar(dice, p, seguir) {
    var mio = F, turno = F.turno;
    ocupar(true); avisar(dice, true);
    if (F.o.enCamino) F.o.enCamino(p);
    p.then(function (r) {
      if (F !== mio || F.turno !== turno || !F.o.aqui()) return;
      ocupar(false);
      seguir(r);
    });
  }
  /* ¿Hay un código pedido? También si lo pidió hace menos de un minuto: ese le sirve. */
  function pedido(celular, r) {
    if (!r.ok && r.motivo !== 'espera') return false;
    F.celular = celular;
    F.otraEn = Date.now() + (Number(r.ok ? r.otra_vez_en : r.segundos) || 60) * 1000;
    recordar(F.o.cajon, celular, F.o.puerta);
    return true;
  }

  var MANDAR = {
    celular: function () {
      var c = celularLimpio(escrito('csCelular'));
      if (!c) return avisar(TEXTOS.celular);
      viajar('Pidiendo el código…', pedirCodigo(F.o.cfg, c, F.o.marca), function (r) {
        if (pedido(c, r)) pintarCodigo(); else noSePudo(r);
      });
    },
    codigo: function () {
      var n = codigoLimpio(escrito('csCodigo'));
      if (!n) return avisar(TEXTOS.codigo);
      viajar('Revisando el código…', revisar(F.o.cfg, F.celular, n), function (r) {
        if (!r.ok) return noSePudo(r);
        F.codigo = n; pintarClave();
      });
    },
    clave: function () {
      var k = escrito('csClave').trim();   // el teclado a veces deja un espacio al final, y no se ve
      viajar('Guardando…', cambiar(F.o.cfg, F.celular, F.codigo, k), function (r) {
        /* Se cayó la señal y no se sabe si la base alcanzó a cambiarla. Si al repetir
           dice que el código ya no vale, es que sí: se entra con la nueva. */
        if (r.motivo === 'red') F.enDuda = true;
        if (r.ok || (F.enDuda && r.motivo === 'vencido')) { var o = F.o, c = F.celular; cerrar(); return o.lista(c, k); }
        if (['codigo', 'vencido', 'anulado'].indexOf(r.motivo) >= 0) return pintarCodigo(aviso(r));
        noSePudo(r);
      });
    }
  };
  function enviar() { if (F && !F.ocupado) MANDAR[F.paso](); }
  function otro() {
    if (!F || F.ocupado) return;
    viajar('Pidiendo otro código…', pedirCodigo(F.o.cfg, F.celular, F.o.marca), function (r) {
      if (!pedido(F.celular, r)) return noSePudo(r);
      pintarCodigo(r.ok ? 'Pedimos otro código. Si te llegan dos, usa el último.' : aviso(r), r.ok);
    });
  }

  function cerrar() { pararReloj(); olvidar(F.o.cajon); F = null; }
  function volver() {
    if (!F) return;
    if (F.paso === 'codigo') return pintarCelular();
    var o = F.o; cerrar(); o.volver();
  }
  function recado() {
    if (!F) return;
    var o = F.o, c = (F.paso === 'celular' && celularLimpio(escrito('csCelular'))) || F.celular;
    cerrar(); o.recado(c);
  }

  return {
    abrir: abrir, enviar: enviar, otro: otro, volver: volver, recado: recado, ver: ver, alEscribir: alEscribir,
    pedir: pedirCodigo, revisar: revisar, cambiar: cambiar,
    aviso: aviso, tocaRecado: tocaRecado, codigoLimpio: codigoLimpio,
    recordar: recordar, recordado: recordado, olvidar: olvidar,
    TEXTOS: TEXTOS, LLAVE: LLAVE
  };
});
