/* ============================================================================
 * LA SESIÓN DE PLATACHAT — 14 de septiembre de 2026
 *
 * PlataChat entra con celular + contraseña (Supabase Auth, el mismo correo
 * sintético 57<celular>@tugarantia.net que ya usa play/), y desde ahí habla
 * con la base SIEMPRE con la sesión: `Authorization: Bearer <access_token>`.
 * Esto NO es lo que hace app/chat.js, que manda el anon como Bearer y por eso
 * no sirve para mi_cuenta, chat_leer_sesion ni nada que lea celular_de_sesion.
 *
 * POR QUÉ ESTÁ EN UN ARCHIVO APARTE Y SIN DOM
 * Para poder probarlo en Node con un fetch de mentira. La entrada de play/ vive
 * dentro de su HTML y por eso nadie la prueba: se descubrió en producción que
 * la conexión vacía dejaba la app muerta en todo teléfono nuevo. Acá el fetch
 * entra por `cfg.fetch` (o el del navegador si nadie lo pasa), y el
 * almacenamiento se busca al momento de usarlo, no al cargar el archivo.
 *
 * LA SESIÓN SE GUARDA A PROPÓSITO
 * Un chat que pide contraseña cada vez que se abre no se abre. Se guarda en
 * localStorage (bajo LLAVE) el access_token, el refresh_token y el celular —
 * NUNCA la contraseña, que se manda una sola vez y no se retiene en ninguna
 * variable de este archivo. «Salir» la borra (ver borrar) y, desde el
 * 21-oct-2026, le avisa al servidor (ver cerrar y soltar); y si la nube dice
 * que el refresh ya no vale, la página la borra también: la base manda, la
 * sesión solo recuerda.
 * 21-oct-2026 — I2: QUIÉN GUARDA ES LA PÁGINA, Y SOLO LO QUE SIGUE SIENDO
 * SUYO. entrar() ya no guarda por su cuenta (la página guarda después de
 * comprobar que el toque sigue vigente), y una sesión que la página soltó
 * (soltar, marca `cerrada`) no se vuelve a guardar ni a refrescar para nadie:
 * ver refrescar, rpc y guardar.
 *
 * QUÉ NO HAY, A PROPÓSITO
 *   · Ninguna pantalla, ningún texto pintado. Los `motivo` que salen de acá
 *     están escritos para el cliente, y la página los muestra tal cual.
 *   · Ningún «ese celular existe pero la contraseña no»: la entrada contesta
 *     lo mismo en todas las ramas malas, para no ser un oráculo de quién es
 *     cliente (la misma regla que play/index.html).
 * ==========================================================================*/

/* 23-oct-2026 — LA FIRMA DE LLEGADA. Las páginas piden este archivo con la
   versión en la dirección (…?v=139) y, antes de arrancar su bloque grande,
   miran que haya firmado aquí. Sin la firma, lo que corrió no es este archivo:
   no llegó, o el service worker contestó otra cosa (el v138, sin señal,
   contesta index.html a lo que no guardó), o una caché dio el de antes, que
   no tiene esta línea. Entonces la página dice que se recargue en vez de
   escribir con piezas de dos versiones.
   Va PRIMERO a propósito: firma que llegó ESTE archivo. Si más abajo algo
   revienta en algún teléfono, eso no es mezclar versiones, y la página sigue
   como siempre (cada una se protege sola sin el módulo); con la firma al
   final, ese teléfono quedaría frenado en «recarga» para siempre. En Node no
   hay document y no hace nada. Ver «¿LLEGÓ LO QUE PEDÍ?» en las páginas y la
   nota de v139 en sw.js. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrica(require('../app/cuenta.js'));
  } else {
    raiz.SesionPlataChat = fabrica(raiz.CuentaSocio);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Cuenta) {
  'use strict';

  var LLAVE = 'platachat_sesion';
  var APP = 'platachat';

  /* Cuánto antes de que venza el token se refresca solo. Un minuto: un token
     que vence a mitad de un pedido daría 401 y obligaría a la segunda vuelta,
     que existe pero es la excepción, no el camino. */
  var MARGEN_VENCIMIENTO_S = 60;

  var SIN_RED = 'No pude conectarme. Revisa tu internet y vuelve a intentar.';
  var DATOS_MALOS = 'No pudimos entrar con esos datos. Revísalos y vuelve a intentar.';
  /* La nube CONTESTÓ, pero no pudo atender (5xx) o frenó (429). No es la señal
     del cliente ni sus datos: decirle «revisa tu internet» lo manda a mirar el
     wifi, y «revísalos» a cambiar una contraseña que estaba bien (hallazgo
     del 14-sep). Cada rama mala distingue las tres cosas. */
  var NUBE_CAIDA = 'La nube no pudo atender ahora mismo. Vuelve a intentar en un minuto.';
  function nubeCaida(estado) { return estado >= 500 || estado === 429; }
  /* 23-dic-2026 — el número del error va en `estado`, que es para el programa; la persona lee qué hacer. */
  var NUBE_RECHAZO = 'Algo falló de nuestro lado. Vuelve a intentar en un momento.';

  function base(cfg) { return String((cfg && cfg.url) || '').replace(/\/+$/, ''); }
  function pedidor(cfg) {
    if (cfg && typeof cfg.fetch === 'function') return cfg.fetch;
    return typeof fetch === 'function' ? fetch : null;
  }
  function conectada(cfg) { return !!(cfg && cfg.url && cfg.anon && pedidor(cfg)); }

  /* El almacenamiento se busca CADA VEZ: en Node no existe al cargar el
     archivo y en el navegador puede estar bloqueado (modo privado). Sin
     almacén, la app funciona igual — solo no recuerda. */
  function almacen() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; }
    catch (e) { return null; }
  }
  function pestana() {
    try { return typeof sessionStorage !== 'undefined' ? sessionStorage : null; }
    catch (e) { return null; }
  }

  function correoDe(celular) {
    return (Cuenta && Cuenta.correoDeTelefono) ? Cuenta.correoDeTelefono(celular) : null;
  }
  function normalizar(celular) {
    return (Cuenta && Cuenta.normalizarTelefono) ? Cuenta.normalizarTelefono(celular) : null;
  }

  /* Lee el cuerpo como texto y lo intenta como JSON: Supabase Auth contesta
     JSON siempre, pero un proxy caído contesta HTML, y un `r.json()` a secas
     reventaría con un error que no dice nada. */
  function leerCuerpo(r) {
    return r.text().then(function (t) {
      var j = null;
      try { j = t === '' ? null : JSON.parse(t); } catch (e) { j = null; }
      return { ok: r.ok, estado: r.status, j: j, texto: t };
    });
  }

  /* Lo que se guarda de la respuesta de Auth. Se recorta a propósito: el
     `user` entero trae metadatos que nadie lee acá, y lo que se guarda en el
     teléfono debe ser lo mínimo que hace falta para volver a entrar. */
  function sesionDe(j, celular, extra) {
    var ahora = Math.floor(Date.now() / 1000);
    var meta = (j && j.user && j.user.user_metadata) || {};
    var s = {
      access_token: j.access_token,
      refresh_token: j.refresh_token || null,
      expires_at: Number(j.expires_at) || (ahora + (Number(j.expires_in) || 3600)),
      celular: celular,
      nombre: (extra && extra.nombre) || meta.nombre || '',
      guardadoEl: new Date().toISOString()
    };
    return s;
  }

  function vencida(sesion, ahoraS) {
    if (!sesion || !sesion.expires_at) return false;
    var ahora = ahoraS != null ? ahoraS : Math.floor(Date.now() / 1000);
    return Number(sesion.expires_at) - MARGEN_VENCIMIENTO_S <= ahora;
  }

  /* ------------------------------------------------------------------------
     ENTRAR. Devuelve siempre un objeto, nunca rechaza: la página no tiene que
     distinguir un catch de un {ok:false} — solo pinta el motivo.
     21-oct-2026 — I2: Y NO GUARDA. Guardaba la sesión en el teléfono antes de
     devolverla, así que aunque la página la descartara (la respuesta de Pedro
     que llegó cuando María ya había entrado a la suya), el siguiente arranque
     abría la cuenta de Pedro. Ahora devuelve la sesión y la página la guarda
     (guardar) solo después de comprobar que ese «Entrar» sigue siendo el de
     quien tiene el teléfono; si no, la cierra en el servidor (cerrar).
     ---------------------------------------------------------------------- */
  function entrar(cfg, celular, clave) {
    var cel = normalizar(celular);
    if (!cel) return Promise.resolve({ ok: false, motivo: 'Escribe tu celular completo: son 10 números y empiezan por 3.' });
    if (!clave) return Promise.resolve({ ok: false, motivo: 'Escribe tu contraseña.' });
    if (!conectada(cfg)) return Promise.resolve({ ok: false, motivo: 'Todavía no hay conexión con la nube.', red: true });

    return pedidor(cfg)(base(cfg) + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anon },
      body: JSON.stringify({ email: correoDe(cel), password: String(clave) })
    }).then(leerCuerpo).then(function (r) {
      if (nubeCaida(r.estado)) return { ok: false, motivo: NUBE_CAIDA, estado: r.estado };
      if (!r.ok || !r.j || !r.j.access_token) return { ok: false, motivo: DATOS_MALOS };
      return { ok: true, sesion: sesionDe(r.j, cel) };
    }).catch(function () {
      return { ok: false, motivo: SIN_RED, red: true };
    });
  }

  /* 1-oct-2026 — AQUÍ ESTABA registrar(): el alta con cuatro cajas, sin cédula ni
     permiso de fotos. El alta de PlataChat es ahora el registro de play/ con
     ?marca=platachat, que al terminar guarda la sesión con sesionDe() y
     guardar() de este mismo archivo. Se quitó para que no quede una segunda
     puerta de registro más pobre que alguien vuelva a enchufar. */

  /* ------------------------------------------------------------------------
     EL RECADO (26-sep-2026). Quien olvidó la contraseña o no logra entrar
     deja su celular y una nota, y cae en la bandeja de recados del CRM.
     Es la ÚNICA llamada de PlataChat que va con la llave pública y SIN
     sesión, y por eso no pasa por rpc(), que exige sesión: si algún día se
     metiera ahí, dejaría de funcionar para el único que la necesita. La
     función de la base (pedir_ayuda_clave, 20260922) es la de play/, con su
     freno. Reemplaza al WhatsApp de Joan, que él quitó el 21-sep.
     Resuelve SIEMPRE: {ok} o {ok:false, motivo} con motivo 'celular',
     'muchas', 'apagado' (404: la función sin pegar), o el texto de
     NUBE_CAIDA / SIN_RED, con red:true solo cuando no se llegó a la nube.
     ---------------------------------------------------------------------- */
  function recado(cfg, celular, nota) {
    var cel = normalizar(celular);
    if (!cel) return Promise.resolve({ ok: false, motivo: 'celular' });
    if (!conectada(cfg)) return Promise.resolve({ ok: false, motivo: SIN_RED, red: true });
    return pedidor(cfg)(base(cfg) + '/rest/v1/rpc/pedir_ayuda_clave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anon, Authorization: 'Bearer ' + cfg.anon },
      body: JSON.stringify({ p_celular: cel, p_nota: String(nota || '').slice(0, 300) })
    }).then(leerCuerpo).then(function (r) {
      if (r.estado === 404) return { ok: false, motivo: 'apagado', estado: 404 };
      if (nubeCaida(r.estado)) return { ok: false, motivo: NUBE_CAIDA, estado: r.estado };
      if (!r.ok || !r.j) return { ok: false, motivo: '', estado: r.estado };
      return r.j.ok === true ? { ok: true, celular: cel } : { ok: false, motivo: r.j.motivo || '' };
    }).catch(function () {
      return { ok: false, motivo: SIN_RED, red: true };
    });
  }

  /* ------------------------------------------------------------------------
     REFRESCAR. Resuelve con la sesión nueva, o con null si la nube dice que
     ese refresh ya no vale (sesión cerrada desde otro lado, cuenta borrada).
     Rechaza SOLO por red: null y «sin red» son cosas distintas y la página
     hace cosas distintas con cada una — borrar la sesión, o mostrar lo último
     guardado.

     Muta la sesión que recibe además de devolverla: la página guarda una sola
     referencia (SES) y así no tiene que acordarse de reasignarla en cada sitio
     desde donde llama a rpc(). Se persiste acá mismo por la misma razón.
     21-oct-2026 — I2: SALVO QUE LA PÁGINA YA LA HAYA SOLTADO. María estaba en
     Chats con el token vencido; chatTraer salía a refrescar con la señal
     lenta, ella tocaba «Salir» (el logout iba con el token vencido: GoTrue lo
     rechaza y no cierra nada) y, al llegar el refresco, esto mutaba la sesión
     vieja y la volvía a escribir en el teléfono, con un refresh_token vivo:
     el siguiente que abría PlataChat entraba a la cuenta de María. Ahora, si
     al volver la sesión está marcada `cerrada` (soltar), no se toca, no se
     guarda y no se devuelve; y el token NUEVO, que es el único que el
     servidor todavía acepta, se usa para cerrarla allá (scope=local).
     ---------------------------------------------------------------------- */
  function refrescar(cfg, sesion) {
    if (!sesion || !sesion.refresh_token) return Promise.resolve(null);
    if (!conectada(cfg)) return Promise.reject({ humano: SIN_RED, red: true });
    return pedidor(cfg)(base(cfg) + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anon },
      body: JSON.stringify({ refresh_token: sesion.refresh_token })
    }).then(leerCuerpo, function () { throw { humano: SIN_RED, red: true }; })
      .then(function (r) {
        if (!r.ok || !r.j || !r.j.access_token) return null;
        /* 21-oct-2026 (verificación del lote 1, R3) — el cierre va DENTRO de
           la promesa: quien la cuente como escritura en camino (el «Salir» de
           la página) la cuenta hasta que el servidor la cerró. */
        if (sesion.cerrada) return cerrar(cfg, r.j.access_token).then(function () { return null; });
        var nueva = sesionDe(r.j, sesion.celular, { nombre: sesion.nombre });
        Object.keys(nueva).forEach(function (k) { sesion[k] = nueva[k]; });
        guardar(sesion);
        return sesion;
      });
  }

  /* ------------------------------------------------------------------------
     RPC CON SESIÓN. Una sola forma de armar el pedido para toda la página.
       · Sin token: rechaza {sinSesion:true} sin tocar la red.
       · Token vencido según el reloj: refresca ANTES de pedir.
       · 401 de la base: refresca UNA vez y repite. Si el refresh tampoco
         vale, rechaza {sinSesion:true} — la página vuelve a la puerta.
       · 404: la función no existe en la base; se dice cuál falta.
       · 5xx o 429: la nube no pudo atender; se dice eso, no «revisa tu
         internet». Y cualquier otro estado: la nube rechazó el pedido, con el
         número. Solo el fetch que rechaza lleva red:true — la página pinta
         «sin conexión» ÚNICAMENTE con esa marca.
     ---------------------------------------------------------------------- */
  function rpc(cfg, sesion, fn, cuerpo) {
    /* 21-oct-2026 — I2: una sesión soltada no pide nada más (ni refresca). */
    if (!sesion || !sesion.access_token || sesion.cerrada) return Promise.reject({ sinSesion: true, humano: 'Entra de nuevo para seguir.' });
    if (!conectada(cfg)) return Promise.reject({ humano: 'Todavía no hay conexión con la nube.', red: true });
    var pedir = pedidor(cfg);

    function llamar() {
      return pedir(base(cfg) + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anon,
                   Authorization: 'Bearer ' + sesion.access_token },
        body: JSON.stringify(cuerpo || {})
      }).then(leerCuerpo, function () { throw { humano: SIN_RED, red: true }; });
    }
    function traducir(r) {
      if (r.ok) return r.j;
      if (r.estado === 404) {
        throw { humano: 'Esta parte todavía no está disponible. Vuelve a intentar más tarde.',
                estado: 404, fn: fn };
      }
      throw { humano: nubeCaida(r.estado) ? NUBE_CAIDA : NUBE_RECHAZO,
              estado: r.estado, detalle: String(r.texto || '').slice(0, 200), fn: fn };
    }
    function sinSesion() {
      throw { sinSesion: true, humano: 'Tu sesión venció. Entra de nuevo con tu celular y tu contraseña.' };
    }

    var antes = vencida(sesion) ? refrescar(cfg, sesion) : Promise.resolve(sesion);
    return antes.then(function (s) {
      if (s === null) sinSesion();
      return llamar();
    }).then(function (r) {
      if (r.estado !== 401) return traducir(r);
      return refrescar(cfg, sesion).then(function (s) {
        if (s === null) sinSesion();
        return llamar().then(function (r2) {
          if (r2.estado === 401) sinSesion();
          return traducir(r2);
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     22-oct-2026 — CAMBIAR LA CONTRASEÑA. Joan: «los clientes deben de tener la
     opcion de cambiar contraseña y olvide contraseña». El WhatsApp de la clave
     nueva (panel/una-puerta.js, mensajeClaveNueva) le dice al cliente que la
     cambie «en "Cambiar mi contraseña"», y en PlataChat esa pantalla no
     existía: quien solo usa PlataChat se quedaba con la clave que Joan vio
     (y que viajó por un chat) para siempre.
     Es el mismo camino de la app del socio (app/sesion-socio.js, cambiarClave)
     y del Perfil de play/: PUT /auth/v1/user con el token de la sesión y SOLO
     la contraseña —el correo es la identidad de la cuenta y la base niega
     cambiarlo (20260914_el_correo_no_se_cambia.sql)—, con las reglas del
     registro (U.revisarContrasena: 8 caracteres, ni el celular) y el «no» de
     Supabase en español (U.traducirErrorAuth). Vive acá y no en la página
     por la misma razón que entrar(): sin DOM se prueba en Node.
     La sesión se trata como en rpc(): vencida según el reloj, se refresca
     antes; un 401 refresca UNA vez y repite; si el refresh ya no vale, sale
     {sinSesion:true} y la página vuelve a la puerta. Resuelve SIEMPRE.
     ---------------------------------------------------------------------- */
  function cambiarClave(cfg, sesion, nueva) {
    if (!sesion || !sesion.access_token || sesion.cerrada) {
      return Promise.resolve({ ok: false, sinSesion: true, motivo: 'Entra de nuevo para seguir.' });
    }
    var revisa = (Cuenta && Cuenta.revisarContrasena)
      ? Cuenta.revisarContrasena(nueva, { telefono: sesion.celular })
      : (String(nueva || '').length >= 8 ? { ok: true }
        : { ok: false, motivo: 'Tu contraseña necesita al menos 8 caracteres.' });
    if (!revisa.ok) return Promise.resolve({ ok: false, motivo: revisa.motivo });
    if (!conectada(cfg)) return Promise.resolve({ ok: false, motivo: 'Todavía no hay conexión con la nube.', red: true });
    var pedir = pedidor(cfg);
    var vencio = { ok: false, sinSesion: true,
      motivo: 'Tu sesión venció. Entra de nuevo con tu celular y tu contraseña, y vuelve a cambiarla.' };

    function poner() {
      return pedir(base(cfg) + '/auth/v1/user', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anon,
                   Authorization: 'Bearer ' + sesion.access_token },
        body: JSON.stringify({ password: String(nueva) })
      }).then(leerCuerpo, function () { throw { humano: SIN_RED, red: true }; });
    }
    function traducir(r) {
      if (r.ok) return { ok: true };
      /* Una sesión que el servidor ya cerró (la clave temporal de Joan cierra
         las sesiones de esa cuenta: clave_temporal_interna) contesta 403
         «session_not_found» aunque el token siga firmado. Eso no se arregla
         escribiendo otra contraseña: se arregla entrando, y la página lleva a
         la puerta solo con sinSesion. */
      if (Cuenta && Cuenta.causaErrorAuth && Cuenta.causaErrorAuth(r.j, r.estado) === 'sesion') return vencio;
      return { ok: false, estado: r.estado, motivo: (Cuenta && Cuenta.traducirErrorAuth)
        ? Cuenta.traducirErrorAuth(r.j, r.estado)
        : (nubeCaida(r.estado) ? NUBE_CAIDA : 'No pude cambiar tu contraseña. Vuelve a intentar en un momento.') };
    }

    var antes = vencida(sesion) ? refrescar(cfg, sesion) : Promise.resolve(sesion);
    return antes.then(function (s) {
      if (s === null) return vencio;
      return poner().then(function (r) {
        if (r.estado !== 401) return traducir(r);
        return refrescar(cfg, sesion).then(function (s2) {
          if (s2 === null) return vencio;
          return poner().then(function (r2) { return r2.estado === 401 ? vencio : traducir(r2); });
        });
      });
    }).catch(function (e) {
      return { ok: false, motivo: (e && e.humano) || SIN_RED, red: true };
    });
  }

  /* ------------------------------------------------------------------------
     LO QUE SE RECUERDA. Sin almacén (Node, modo privado, cuota llena) no
     revienta: guardar no hace nada y leer devuelve null.
     ---------------------------------------------------------------------- */
  /* 23-dic-2026 — «DEJAR MI CUENTA ABIERTA EN ESTE TELÉFONO», la misma llave y la misma regla
     de play/ (app/cuenta-abierta.js) y de la app del socio (app/sesion-socio.js): es el mismo
     teléfono y la misma respuesta. Con «sí», la sesión va al teléfono; con «no», a la pestaña,
     que se borra al cerrarla, y lo que hubiera en el teléfono se quita. */
  var LLAVE_PREFERENCIA = 'play_dejar_abierta';
  function quiere() {
    var a = almacen();
    try { return !a || a.getItem(LLAVE_PREFERENCIA) !== '0'; } catch (e) { return true; }
  }
  function decir(si) {
    var a = almacen(); if (!a) return;
    try {
      if (si) { a.removeItem(LLAVE_PREFERENCIA); return; }
      a.setItem(LLAVE_PREFERENCIA, '0');
      /* Quien dice que no, no deja nada: tampoco la cuenta que play/ tenía abierta ni su número. */
      [LLAVE, 'play_cuenta_abierta', 'play_celular_recordado'].forEach(function (k) { a.removeItem(k); });
    } catch (e) { /* un teléfono que no deja escribir no puede frenar la entrada */ }
  }
  function leerEn(a) {
    try {
      var s = JSON.parse((a && a.getItem(LLAVE)) || 'null');
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }
  function quitarEn(a) { try { if (a) a.removeItem(LLAVE); } catch (e) {} }
  function guardar(sesion) {
    /* 21-oct-2026 — I2: lo soltado no vuelve al teléfono, venga de donde venga. */
    if (!sesion || sesion.cerrada) return false;
    var si = quiere(), a = si ? almacen() : pestana();
    quitarEn(si ? pestana() : almacen());
    if (!a) return false;
    try { a.setItem(LLAVE, JSON.stringify(sesion)); return true; } catch (e) { return false; }
  }
  function leer() {
    if (!quiere()) { quitarEn(almacen()); return leerEn(pestana()); }
    return leerEn(almacen()) || leerEn(pestana());
  }
  function borrar() { quitarEn(almacen()); quitarEn(pestana()); }

  /* ------------------------------------------------------------------------
     21-oct-2026 — H3: «SALIR» TAMBIÉN LE AVISA AL SERVIDOR. borrar() solo
     quita la llave del teléfono, y el refresh_token seguía vivo: la sesión
     quedaba abierta con el candado puesto por fuera (la misma razón del
     «Salir» de play/ y de app/socio.html). scope=local cierra ESA sesión, y
     no las de otros teléfonos de la persona: es el scope del «Salir» de la
     app del socio (app/sesion-socio.js, avisarSalida). Sin esperar y sin
     mirar la respuesta: si no llega, igual se sale; quedarse adentro porque
     falló la red sería lo peor de los dos mundos.
     ---------------------------------------------------------------------- */
  /* 21-oct-2026 (verificación del lote 1, R3) — devuelve una promesa que nunca
     falla: nadie la espera para salir, pero la página la cuenta como
     escritura en camino y SE ACTUALIZA SOLA no recarga encima de ella. */
  function cerrar(cfg, token) {
    if (!token || !conectada(cfg)) return Promise.resolve();
    try {
      var p = pedidor(cfg)(base(cfg) + '/auth/v1/logout?scope=local', {
        method: 'POST',
        headers: { apikey: cfg.anon, Authorization: 'Bearer ' + token }
      });
      if (p && p['catch']) return p['catch'](function () {});
    } catch (e) { /* salir no depende de la red */ }
    return Promise.resolve();
  }

  /* ------------------------------------------------------------------------
     21-oct-2026 — I2: SOLTAR. Lo que hace «Salir» con la sesión que deja: la
     marca `cerrada` (refrescar, rpc y guardar ya no la tocan), y la cierra en
     el servidor. Con el token que tenga, si todavía vale; y si ya venció
     —un logout con un token vencido es un 401 que no cierra nada, y el
     refresh_token seguía vivo— se refresca para tener uno que el servidor
     acepte, y refrescar, al verla cerrada, cierra con ese token nuevo. Un
     refresco que ya iba en camino termina igual: cierra y no guarda.
     `sinAvisar`: la nube ya dijo que esa sesión no vale; solo se marca.
     Sin esperar y sin mirar la respuesta, como cerrar.
     ---------------------------------------------------------------------- */
  /* 21-oct-2026 (verificación del lote 1, R3) — y devuelve una promesa que
     nunca falla y termina cuando terminó todo lo que salió (ver cerrar). */
  function soltar(cfg, sesion, sinAvisar) {
    if (!sesion) return Promise.resolve();
    sesion.cerrada = true;
    if (sinAvisar) return Promise.resolve();
    var todo = [cerrar(cfg, sesion.access_token)];
    if (vencida(sesion) && sesion.refresh_token && conectada(cfg)) {
      try {
        var p = refrescar(cfg, sesion);
        if (p && p['catch']) todo.push(p['catch'](function () {}));
      } catch (e) { /* salir no depende de la red */ }
    }
    return Promise.all(todo).then(function () {});
  }

  return {
    LLAVE: LLAVE,
    /* La copia que deja el registro de play/ en la pestaña (app/sesion-socio.js
       la llama igual): «Salir» la borra también. */
    LLAVE_PLAY: 'play_sesion',
    LLAVE_PREFERENCIA: LLAVE_PREFERENCIA, quiere: quiere, decir: decir,
    cerrar: cerrar,
    soltar: soltar,
    APP: APP,
    NUBE_CAIDA: NUBE_CAIDA,
    MARGEN_VENCIMIENTO_S: MARGEN_VENCIMIENTO_S,
    entrar: entrar,
    recado: recado,
    cambiarClave: cambiarClave,
    refrescar: refrescar,
    rpc: rpc,
    guardar: guardar,
    leer: leer,
    borrar: borrar,
    correoDe: correoDe,
    vencida: vencida,
    sesionDe: sesionDe
  };
});
