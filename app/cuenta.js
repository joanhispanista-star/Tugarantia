/* ============================================================================
 * LA CUENTA DEL SOCIO — entrar con teléfono y contraseña
 * Etapa 2 del rediseño. 11 de agosto de 2026.
 *
 * Decisión de Joan: el TELÉFONO es el usuario, y el código de WhatsApp se usa
 * para recuperar la contraseña y para confirmar el número al aprobar — no en el
 * registro, porque el registro es público y hasta que Joan apruebe ese socio
 * tiene cupo cero: una cuenta sin verificar no puede hacer nada más que mandar
 * una solicitud.
 *
 * ---------------------------------------------------------------------------
 * POR QUÉ EL TELÉFONO SE CONVIERTE EN UN CORREO POR DENTRO
 *
 * Supabase Auth sabe autenticar por teléfono, pero exige mandar un SMS con
 * código —Twilio, cuenta aparte, y se paga cada mensaje, también los de los que
 * se equivocan y reintentan—. Autenticar por correo es gratis y trae lo mismo
 * que hace falta: hasheo del lado del servidor (bcrypt), freno de intentos y
 * sesiones que no viven en localStorage.
 *
 * Así que el socio escribe su celular y nunca ve un correo; por dentro se arma
 * uno sintético y estable. La contraseña la hashea Supabase, no este archivo:
 * si alguna vez ves una función de hash acá, algo se hizo mal.
 *
 * LO QUE ESTO CUESTA, dicho de frente: el número no queda verificado en el
 * registro. Es aceptable porque una cuenta nueva no puede pedir plata —cupo
 * cero hasta que Joan apruebe— y porque Joan confirma el número por WhatsApp
 * justo antes de asignarle cupo, que es el momento en que empieza a importar.
 *
 * ---------------------------------------------------------------------------
 * LOS PERMISOS QUE ESTA APP NO PIDE, Y POR QUÉ ESTÁ ESCRITO EN CÓDIGO
 *
 * SMS, registro de llamadas, contactos, ubicación precisa, galería. Ninguno.
 *
 * No es una preferencia de estilo: es el filtro con el que Google identifica
 * apps de préstamo abusivas, y pedir uno solo es rechazo automático en Play.
 * En Colombia además son datos de TERCEROS —los que le escribieron a esa
 * persona— que nunca autorizaron nada, y es la conducta por la que la SIC
 * cerró cuatro apps de crédito en abril de 2026.
 *
 * Está como lista y con prueba (PERMISOS_PROHIBIDOS) porque la idea vuelve. Ya
 * volvió una vez. La próxima que alguien —Joan, yo, otra sesión— quiera "pedir
 * los mensajes del banco para conocer mejor al cliente", la prueba se cae y el
 * porqué está escrito acá, en vez de tener otra vez la conversación.
 *
 * Lo que sí se pide: la CÁMARA, y solo en el instante de tomar la foto.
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
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.CuentaSocio = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function describir(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'un arreglo';
    return typeof v;
  }

  /* ==========================================================================
   * EL TELÉFONO, QUE ES EL USUARIO
   * ======================================================================== */

  var INDICATIVO = '57';
  var LARGO_CELULAR = 10;          // en Colombia, y siempre empieza por 3

  /* EL DOMINIO TIENE QUE EXISTIR DE VERDAD — 28-ago-2026, y esto tenía el
     registro abierto ROTO sin que nadie lo supiera.

     Era 'socios.tugarantia.co': un dominio que no existe (y encima .co, cuando
     el de la casa es .net). Supabase valida el dominio del correo antes de
     crear la cuenta y devolvía `email_address_invalid`, así que TODO registro
     nuevo moría ahí. Medido llamando al signup de verdad: con
     @socios.tugarantia.co rechaza, con @socios.tugarantia.net también —el
     subdominio tampoco existe— y con @tugarantia.net pasa, porque ese sí
     resuelve.

     Nadie se rompe al cambiarlo: se comprobó en auth.users que había CERO
     cuentas con el dominio viejo, justamente porque ninguna se pudo crear.

     El buzón sigue sin existir y da igual: el socio nunca ve este correo, es
     solo la forma de que Supabase identifique la cuenta. Lo único que hace
     falta es que el DOMINIO resuelva. */
  var DOMINIO_INTERNO = 'tugarantia.net';

  /**
   * Deja el celular en diez dígitos, o null. Perdona el +57, el 57 pegado
   * adelante, espacios, guiones y paréntesis — que es como la gente lo escribe
   * y como lo copia de WhatsApp.
   *
   * Exige que empiece por 3 a propósito: un fijo de Bogotá (601...) no recibe
   * WhatsApp, y este número ES por donde le va a llegar su código. Dejarlo pasar
   * sería crear una cuenta que nunca se puede recuperar.
   */
  function normalizarTelefono(texto) {
    if (typeof texto !== 'string' && typeof texto !== 'number') return null;
    var d = String(texto).replace(/\D/g, '');
    if (d.length === LARGO_CELULAR + INDICATIVO.length && d.indexOf(INDICATIVO) === 0) {
      d = d.slice(INDICATIVO.length);
    }
    if (d.length !== LARGO_CELULAR) return null;
    if (d.charAt(0) !== '3') return null;
    return d;
  }

  function telefonoValido(texto) { return normalizarTelefono(texto) !== null; }

  /**
   * El correo sintético con el que vive la cuenta en Supabase Auth. El socio no
   * lo ve nunca ni lo necesita.
   *
   * Es estable: sale solo del número, sin fecha ni azar. Si cambiara, el socio
   * perdería su cuenta al volver a entrar con el mismo teléfono.
   */
  function correoDeTelefono(texto) {
    var t = normalizarTelefono(texto);
    if (!t) return null;
    return INDICATIVO + t + '@' + DOMINIO_INTERNO;
  }

  /** El camino de vuelta, para que el Panel pueda leer a quién pertenece. */
  function telefonoDeCorreo(correo) {
    if (typeof correo !== 'string') return null;
    var m = new RegExp('^' + INDICATIVO + '(\\d{' + LARGO_CELULAR + '})@' +
                       DOMINIO_INTERNO.replace(/\./g, '\\.') + '$').exec(correo.trim().toLowerCase());
    return m ? m[1] : null;
  }

  /** Para mostrarlo: 300 111 2233. Se lee y se dicta mejor que diez pegados. */
  function telefonoBonito(texto) {
    var t = normalizarTelefono(texto);
    return t ? t.slice(0, 3) + ' ' + t.slice(3, 6) + ' ' + t.slice(6) : '';
  }

  /* ==========================================================================
   * LA CONTRASEÑA
   *
   * Ocho caracteres y tres prohibiciones concretas. No se piden mayúsculas ni
   * símbolos: esas reglas producen "Joan123!" en todos lados, que no es más
   * fuerte y sí es más fácil de olvidar — y acá el que la olvide tiene que
   * escribirle a Joan por WhatsApp, o sea que cada olvido le cuesta tiempo a él.
   *
   * Lo que sí se prohíbe es lo que de verdad se adivina primero: el propio
   * teléfono, la cédula, y el puñado de contraseñas que abren la mitad de las
   * cuentas del mundo.
   * ======================================================================== */

  var LARGO_MINIMO_CLAVE = 8;
  var CLAVES_OBVIAS = [
    '12345678', '123456789', '1234567890', 'contrasena', 'contraseña',
    'password', 'qwertyui', 'colombia', 'tugarantia', '11111111', '00000000',
    'abcd1234', 'iloveyou', 'bogota123'
  ];

  /**
   * @returns {object} {ok, motivo} — el motivo es el texto que ve el socio, así
   *          que está escrito para él y no para un programador.
   */
  function revisarContrasena(clave, datos) {
    var d = datos || {};
    if (typeof clave !== 'string' || clave.length === 0) {
      return { ok: false, motivo: 'Escribe una contraseña.' };
    }
    if (clave.length < LARGO_MINIMO_CLAVE) {
      return { ok: false, motivo: 'Tu contraseña necesita al menos ' + LARGO_MINIMO_CLAVE + ' caracteres.' };
    }
    var plana = clave.toLowerCase();
    if (CLAVES_OBVIAS.indexOf(plana) !== -1) {
      return { ok: false, motivo: 'Esa contraseña es de las que más se prueban. Escoge otra.' };
    }
    /* Un solo carácter repetido pasa el largo mínimo y no protege nada. */
    if (/^(.)\1+$/.test(clave)) {
      return { ok: false, motivo: 'No repitas el mismo carácter: escoge algo que solo sepas tú.' };
    }
    var tel = normalizarTelefono(d.telefono);
    if (tel && clave.replace(/\D/g, '').indexOf(tel) !== -1) {
      return { ok: false, motivo: 'No uses tu número de celular: es lo primero que alguien probaría.' };
    }
    var ced = String(d.cedula || '').replace(/\D/g, '');
    if (ced.length >= 5 && clave.replace(/\D/g, '').indexOf(ced) !== -1) {
      return { ok: false, motivo: 'No uses tu número de cédula: está en cualquier recibo.' };
    }
    return { ok: true, motivo: '' };
  }

  /* ==========================================================================
   * LO QUE CONTESTA SUPABASE AL CAMBIAR LA CONTRASEÑA, EN ESPAÑOL
   *
   * 19-oct-2026 — las tres pantallas donde se cambia una contraseña (la app
   * del cliente con app/sesion-socio.js, la puerta pública play/ y «Mi
   * contraseña» del equipo en el Panel con panel/mi-clave.js) mostraban el
   * rechazo de Supabase Auth tal cual llegaba: «Password update requires
   * reauthentication», «New password should be different from the old
   * password.». Se reprodujo con las respuestas reales. Quien lee eso no sabe
   * qué hacer, y el primero que se topó con el callejón no fue un cliente: fue
   * el gerente, tratando de cambiar la clave de su Panel.
   *
   * Vive AQUÍ, y no una copia en cada pantalla, porque las tres ya cargan este
   * archivo y porque es UNA sola cuenta: la contraseña del Panel de alguien del
   * equipo es la de su app de cliente. Si cada pantalla tradujera por su lado,
   * el mismo rechazo diría dos cosas según dónde lo intente.
   *
   * Se lee el código (`error_code`, o `code` cuando Supabase contesta con la
   * forma nueva) y, si no viene, el mensaje: las versiones viejas de GoTrue
   * solo mandan el mensaje. `estado` es el código HTTP; sin respuesta y sin
   * estado es que no hubo red.
   * ======================================================================== */
  var TEXTOS_AUTH = {
    datos: 'Esa no es tu contraseña de ahora. Escríbela otra vez, despacio.',
    misma: 'La nueva es igual a la que ya tienes. Escoge una distinta.',
    /* «Secure password change» de Supabase: con una sesión de más de un día
       pide un código que iría a un buzón que no existe (el correo de la cuenta
       es inventado, ver DOMINIO_INTERNO). La salida real es entrar de nuevo,
       que deja una sesión recién hecha. */
    reautenticar: 'Por seguridad, la contraseña solo se puede cambiar poco después de entrar. Sal de tu cuenta, ' +
      'entra otra vez con la contraseña de ahora y cámbiala enseguida.',
    muchos: 'Hubo muchos intentos seguidos. Espera unos minutos y vuelve a probar.',
    sesion: 'Tu sesión se venció. Entra otra vez con tu celular y tu contraseña, y vuelve a intentarlo.',
    red: 'No pude conectarme. Revisa tu internet y vuelve a intentar.',
    servidor: 'El sistema no contestó bien. No es tu teléfono: vuelve a intentar en un momento.',
    otro: 'No pude cambiar tu contraseña. Vuelve a intentar en un momento.'
  };

  function codigoDeAuth(x) {
    if (!x || typeof x !== 'object') return '';
    return String(x.error_code || (typeof x.code === 'string' ? x.code : '') || x.error || '').toLowerCase();
  }
  function mensajeDeAuth(x) {
    if (!x || typeof x !== 'object') return '';
    return String(x.msg || x.message || x.error_description || '');
  }

  /** La causa, como palabra: datos, misma, debil, reautenticar, muchos,
   *  sesion, servidor, red u otro. */
  function causaErrorAuth(j, estado) {
    var e = Number(estado) || 0;
    var x = (j && typeof j === 'object') ? j : null;
    if (!x && !e) return 'red';
    var codigo = codigoDeAuth(x), msg = mensajeDeAuth(x);
    /* invalid_grant también es «ese token de renovar ya no sirve»: eso es una
       sesión vencida, no una contraseña mal escrita. */
    if (codigo === 'invalid_credentials' || /invalid login credentials/i.test(msg) ||
        (codigo === 'invalid_grant' && !/refresh/i.test(msg))) return 'datos';
    if (codigo === 'same_password' || /different from the old password/i.test(msg)) return 'misma';
    if (codigo === 'weak_password' || (x && x.weak_password) ||
        /^password should|known to be weak/i.test(msg)) return 'debil';
    if (/^reauth/.test(codigo) || /reauthenticat/i.test(msg)) return 'reautenticar';
    if (e === 429 || /rate_limit/.test(codigo) || /rate limit/i.test(msg)) return 'muchos';
    if (e === 401 || e === 403 || codigo === 'invalid_grant' ||
        /^(session_not_found|session_expired|bad_jwt|no_authorization|refresh_token_not_found)$/.test(codigo)) return 'sesion';
    if (e >= 500) return 'servidor';
    return 'otro';
  }

  function enLista(xs) {
    return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1];
  }

  /* La política de contraseñas se pone en el panel de Supabase y puede ser
     más estricta que revisarContrasena (8 caracteres). Por eso la clave puede
     pasar aquí y rebotar allá, y el rechazo tiene que decir QUÉ pide, que
     viene escrito en el mensaje: los juegos de caracteres y el largo. */
  function textoClaveDebil(x, msg) {
    var razones = (x && x.weak_password && Array.isArray(x.weak_password.reasons)) ? x.weak_password.reasons : [];
    var partes = [];
    var largo = /at least (\d+) characters/i.exec(msg);
    if (largo) partes.push('tener al menos ' + largo[1] + ' caracteres');
    else if (razones.indexOf('length') >= 0) partes.push('ser más larga');
    var tipos = [];
    var juegos = msg.split(':').slice(1).join(':');
    if (/abcdefghijklmnopqrstuvwxyz/.test(juegos)) tipos.push('una minúscula');
    if (/ABCDEFGHIJKLMNOPQRSTUVWXYZ/.test(juegos)) tipos.push('una mayúscula');
    if (/0123456789/.test(juegos)) tipos.push('un número');
    if (/[!@#$%^&*]/.test(juegos)) tipos.push('un símbolo (como ! o #)');
    if (tipos.length) partes.push('llevar al menos ' + enLista(tipos));
    else if (razones.indexOf('characters') >= 0) partes.push('mezclar distintos tipos de caracteres (letras, números o símbolos)');
    var t = partes.length ? 'Por seguridad, la contraseña tiene que ' + partes.join(' y ') + '.' : '';
    if (razones.indexOf('pwned') >= 0 || /known to be weak/i.test(msg)) {
      t += (t ? ' ' : '') + 'Esa contraseña aparece en listas de claves filtradas en internet: escoge otra que solo sepas tú.';
    }
    return t || 'Esa contraseña es muy fácil de adivinar. Escoge otra más larga, que mezcle letras y números.';
  }

  /** El texto para la persona. Nunca devuelve el mensaje del servidor, y desde el
   *  23-dic-2026 tampoco su código: la causa que no se conoce dice qué hacer, y el
   *  código se saca con codigoDeAuth para el programa. */
  function traducirErrorAuth(j, estado) {
    var causa = causaErrorAuth(j, estado);
    if (causa === 'debil') return textoClaveDebil(j, mensajeDeAuth(j));
    return TEXTOS_AUTH[causa];
  }

  /* ==========================================================================
   * EL FORMULARIO DE VINCULACIÓN
   *
   * Cada campo lleva `porque`. NO es documentación: es el filtro. Joan pidió "no
   * pidas datos que no vayas a usar para decidir", y la única forma de que eso
   * se cumpla dentro de un año es que agregar un campo obligue a escribir para
   * qué sirve. Hay una prueba que falla si un campo llega sin `porque`.
   *
   * Y los `sensible: true` son los que la Ley 1581 trata aparte: piden su propia
   * casilla, separada y opcional, y no se puede condicionar el servicio a que
   * los entregue.
   *
   * 8-oct-2026 — EL `porque` YA NO SE PINTA DEBAJO DE CADA PREGUNTA. Joan: «en
   * cada pregunta hay un comentario y creo que no son necesarios». Se quitó de
   * la pantalla (play/index.html, pasoCampos) y NO del código: sigue siendo el
   * filtro de «no pidas lo que no vas a usar», y la prueba que exige que cada
   * campo lo tenga sigue en pie. Lo que el cliente necesita saber por ley —para
   * qué se usan sus datos— está en la casilla de autorización del último paso
   * y en la política de privacidad, que es donde la Ley 1581 lo pide.
   * ======================================================================== */

  var CAMPOS = [
    /* --- quién es --- */
    { id: 'nombres',      etiqueta: 'Tus nombres',            grupo: 'identidad', tipo: 'texto',  obligatorio: true,
      porque: 'Es a nombre de quién queda el crédito y el contrato.' },
    { id: 'apellidos',    etiqueta: 'Tus apellidos',          grupo: 'identidad', tipo: 'texto',  obligatorio: true,
      porque: 'Lo mismo: el contrato lleva nombre completo.' },
    { id: 'tipo_doc',     etiqueta: 'Tipo de documento',      grupo: 'identidad', tipo: 'opcion', obligatorio: true,
      opciones: ['Cédula de ciudadanía', 'Cédula de extranjería', 'Pasaporte'],
      porque: 'Cambia cómo se valida el número y qué dice el contrato.' },
    { id: 'documento',    etiqueta: 'Número de documento',    grupo: 'identidad', tipo: 'numero', obligatorio: true,
      porque: 'Identifica la cuenta y es con lo que entra a la app.' },
    { id: 'expedicion',   etiqueta: 'Fecha de expedición',    grupo: 'identidad', tipo: 'fecha',  obligatorio: true,
      porque: 'Es el dato que piden las centrales de riesgo para confirmar que la cédula es de quien dice.' },

    /* --- cómo se le habla --- */
    /* 8-oct-2026 (segunda vuelta) — «con el que entras»: sin los comentarios
       de debajo de cada pregunta, nada decía que este celular es el usuario, y
       en play/ se ve de solo lectura (es el del paso 1). */
    { id: 'celular',      etiqueta: 'Tu celular (con el que entras)', grupo: 'contacto', tipo: 'celular', obligatorio: true,
      porque: 'Es tu usuario para entrar, y por ahí te llegan los avisos de pago.' },
    { id: 'celular2',     etiqueta: 'Otro celular',           grupo: 'contacto',  tipo: 'celular', obligatorio: false,
      porque: 'Para poder ubicarte si el primero falla. Opcional.' },
    /* 8-oct-2026 — EL CORREO PASA A SER OBLIGATORIO, decisión de Joan («el
       correo es opcional, quiero que sea un requisito»). Es por donde viajan el
       contrato y los comprobantes, y desde hoy las condiciones de cada crédito
       que el cliente acepta: un papel que no le llega a nadie no le sirve a
       nadie. Se valida la forma (revisarVinculacion) y nada más: no se manda
       ningún correo de prueba, así que la pantalla no puede decir «verificado». */
    { id: 'correo',       etiqueta: 'Tu correo',              grupo: 'contacto',  tipo: 'correo',  obligatorio: true,
      porque: 'Para mandarte el contrato, los comprobantes y las condiciones de cada crédito.' },

    /* --- dónde vive --- */
    { id: 'ciudad',       etiqueta: 'Ciudad',                 grupo: 'domicilio', tipo: 'texto',  obligatorio: true,
      porque: 'Define a qué corte y a qué gestión perteneces.' },
    { id: 'barrio',       etiqueta: 'Barrio',                 grupo: 'domicilio', tipo: 'texto',  obligatorio: true,
      porque: 'Lo mismo, y ayuda a ubicarte si hay que visitarte.' },
    /* 8-oct-2026 — OPCIONAL, decisión de Joan: «no es necesario preguntar por
       la dirección, mejor con la dirección IP validamos una ubicación
       aproximada». Se quitó también la frase «es la dirección del contrato y a
       donde se notifica»: sin el campo obligatorio, decirlo era prometer un
       domicilio de notificación que muchos no van a dar. La ubicación
       aproximada la busca el CRM de Joan desde SU navegador con la IP que ya
       guarda la huella del registro; nada de eso pasa por este teléfono. */
    { id: 'direccion',    etiqueta: 'Dirección',              grupo: 'domicilio', tipo: 'texto',  obligatorio: false,
      porque: 'Opcional. Con la ciudad y el barrio nos basta para saber por dónde vives.' },
    { id: 'tipo_vivienda', etiqueta: 'Tu vivienda es',        grupo: 'domicilio', tipo: 'opcion', obligatorio: true,
      opciones: ['Propia', 'Arriendo', 'Familiar', 'Otra'],
      porque: 'Vivienda propia y arriendo pesan distinto al evaluar cuánto te queda libre al mes.' },
    { id: 'anos_direccion', etiqueta: 'Cuánto llevas ahí',    grupo: 'domicilio', tipo: 'opcion', obligatorio: true,
      opciones: ['Menos de 1 año', '1 a 3 años', '3 a 5 años', 'Más de 5 años'],
      porque: 'Cuánto tiempo llevas en un mismo sitio es de los datos que mejor predicen si te vamos a poder ubicar.' },

    /* --- de qué vive --- */
    { id: 'ocupacion',    etiqueta: 'A qué te dedicas',       grupo: 'ingresos',  tipo: 'opcion', obligatorio: true,
      opciones: ['Empleado', 'Independiente', 'Pensionado', 'Otra'],
      porque: 'Decide qué más te preguntamos y cómo se mira la estabilidad de tu ingreso.' },
    { id: 'empresa',      etiqueta: 'Dónde trabajas',         grupo: 'ingresos',  tipo: 'texto',  obligatorio: false,
      porque: 'Para confirmar el ingreso si hace falta. Opcional si eres independiente.' },
    { id: 'cargo',        etiqueta: 'Tu cargo',               grupo: 'ingresos',  tipo: 'texto',  obligatorio: false,
      porque: 'Da contexto al ingreso que declaras. Opcional.' },
    { id: 'antiguedad',   etiqueta: 'Cuánto llevas ahí',      grupo: 'ingresos',  tipo: 'opcion', obligatorio: false,
      opciones: ['Menos de 6 meses', '6 meses a 1 año', '1 a 3 años', 'Más de 3 años'],
      porque: 'La antigüedad es lo que separa un ingreso estable de uno que puede parar el mes que viene.' },
    /* 8-oct-2026 (segunda vuelta) — cada pregunta de plata con SU ejemplo
       (`ejemplo`, en la forma de escribir de Joan): los gastos repetían el del
       ingreso, y eso sugería que se te va todo lo que ganas. */
    { id: 'ingreso_mes',  etiqueta: 'Cuánto ganas al mes',    grupo: 'ingresos',  tipo: 'pesos',  obligatorio: true,
      ejemplo: '1,500.000',
      porque: 'Es la mitad de la cuenta de cuánto puedes pagar sin ahogarte.' },
    /* Y aquí el cero VALE: quien vive con su familia y no paga arriendo ni
       cuotas existe, y «Escribe un valor en pesos» con un 0 escrito lo dejaba
       sin salida (ceroVale, revisarVinculacion). Obligatorio sigue siendo:
       vacío no es lo mismo que cero. */
    { id: 'gastos_mes',   etiqueta: 'Cuánto se te va fijo al mes', grupo: 'ingresos', tipo: 'pesos', obligatorio: true,
      ejemplo: '600.000', ceroVale: true,
      porque: 'La otra mitad. Sin esto, el ingreso solo no dice nada.' },
    /* 24-nov-2026 — «DIARIO» Y «OTRO», Y «OTRO» ABRE LOS DÍAS DEL MES. Joan: «si
       el cliente selecciona otro entonses que automaticamente el cliente
       seleccione la fecha o las fechas en un calendario, tambien deja la opcion
       semanal o la opcion diaria ya que hay clientes que trabajan en la
       informalidad al diario». «Semanal» ya estaba.
       · Las cuatro de antes NO cambian de nombre: hay registros guardados y
         doce pruebas con «Quincenal (15 y 30)».
       · Los días van DENTRO del mismo valor («Otro: 5 y 20»), no en un campo
         nuevo: registrar_abierto guarda como mucho 40 pares y ya viajan 39; el
         par 41 se bota callado y se llevaría la versión de la autorización.
       · Pregunta cuándo le llega la plata a la persona. NO promete un crédito
         semanal ni diario: el plazo lo dice la propuesta, no este campo. */
    { id: 'dia_pago',     etiqueta: 'Qué día te pagan',       grupo: 'ingresos',  tipo: 'opcion', obligatorio: true,
      opciones: ['Quincenal (15 y 30)', 'Mensual, fin de mes', 'Semanal', 'Diario', 'Otro', 'No es fijo'],
      conDias: 'Otro',
      porque: 'Para que la fecha de tu cuota caiga después de que te paguen, y no antes.' },

    /* --- quién lo conoce ---
       28-oct-2026 (arreglador final, R1) — PARA QUÉ SON LAS REFERENCIAS, COMO
       LO DICE LA POLÍTICA. El `porque` de la primera decía «con quien podamos
       hablar si no te ubicamos» y el de la segunda «el día que haga falta»: es
       la promesa que la política y los términos quitaron el 8-oct («se las
       contactaba si no logramos comunicarnos contigo»), porque la Ley 2300 de
       2023, art. 4, prohíbe gestionar el cobro con referencias. Este `porque`
       es el «para qué» que la ficha de Play declara de cada dato
       (Cumplimiento.datosQueRecoge → PLAY-FICHA.md): tiene que decir lo mismo
       que la política, «saber, al evaluar tu solicitud, que hay gente que te
       conoce». */
    { id: 'ref1_nombre',  etiqueta: 'Nombre de una referencia', grupo: 'referencias', tipo: 'texto', obligatorio: true,
      porque: 'Alguien que te conozca: la miramos al evaluar tu solicitud. Nunca la llamamos para cobrarte (Ley 2300).' },
    /* 8-oct-2026 (segunda vuelta) — sin el comentario de debajo, «Qué es tuyo»
       se leía como «¿qué cosa es tuya?». El ejemplo va en la etiqueta. */
    { id: 'ref1_parentesco', etiqueta: 'Qué es tuyo (mamá, amigo, compañero…)', grupo: 'referencias', tipo: 'texto', obligatorio: true,
      porque: 'Un familiar y un compañero de trabajo no dan la misma información.' },
    { id: 'ref1_celular', etiqueta: 'Su celular',             grupo: 'referencias', tipo: 'celular', obligatorio: true,
      porque: 'Sin número, la referencia no sirve de nada.' },
    { id: 'ref2_nombre',  etiqueta: 'Nombre de otra referencia', grupo: 'referencias', tipo: 'texto', obligatorio: true,
      porque: 'Una segunda persona que te conozca: al evaluar tu solicitud, dos dicen más que una.' },
    { id: 'ref2_parentesco', etiqueta: 'Qué es tuyo (mamá, amigo, compañero…)', grupo: 'referencias', tipo: 'texto', obligatorio: true,
      porque: 'Dos referencias del mismo hogar no son dos: conviene que una sea de fuera.' },
    { id: 'ref2_celular', etiqueta: 'Su celular',             grupo: 'referencias', tipo: 'celular', obligatorio: true,
      porque: 'Sin número, la segunda referencia tampoco sirve de nada.' }
  ];

  var GRUPOS = [
    { id: 'identidad',   titulo: 'Quién eres' },
    { id: 'contacto',    titulo: 'Cómo te contactamos' },
    { id: 'domicilio',   titulo: 'Dónde vives' },
    { id: 'ingresos',    titulo: 'De qué vives' },
    /* 28-oct-2026 (arreglador final, R1) — decía «Quién puede responder por
       ti»: «responder por» alguien es hacerse cargo de lo suyo, y en una app
       de crédito se lee como que la referencia responde por la deuda (y que
       se le va a cobrar). Las referencias no responden por nada: son gente que
       te conoce (legal/privacidad.html, y la Ley 2300, art. 4). El mismo
       título está en PASOS de play/index.html. */
    { id: 'referencias', titulo: 'Quién te conoce' }
  ];

  function camposDelGrupo(id) {
    return CAMPOS.filter(function (c) { return c.grupo === id; });
  }
  function camposObligatorios() {
    return CAMPOS.filter(function (c) { return c.obligatorio; });
  }

  /* ==========================================================================
   * EL CORREO Y LOS PESOS — 8 de octubre de 2026
   * ======================================================================== */

  /** Forma de correo: algo, una @, algo, un punto y algo. Sin espacios. No
   *  dice que el buzón exista: eso solo lo sabe quien escriba a ese buzón. */
  function correoValido(texto) {
    var t = String(texto == null ? '' : texto).trim();
    /* 8-oct-2026 (segunda vuelta) — y sin puntos de sobra: «juan@gmail.com.»
       (el punto final que pone el teclado) y «juan..perez@gmail.com» pasaban,
       y a ese buzón no llega nada. Tampoco un punto pegado a la @. */
    if (/\.\.|\.$|^\.|\.@|@\./.test(t)) return false;
    return t.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t);
  }

  /**
   * Los pesos como los pidió Joan: «separados con punto cuando es mil y con la
   * coma cuando pase del millón, para que sea más claro y no se vea ese poco de
   * ceros juntos». 850.000 · 1,500.000 · 12,350.000.
   *
   * Es la costumbre colombiana de escribir a mano (el apóstrofo de los millones
   * hecho coma), y por eso los separadores se ALTERNAN de derecha a izquierda:
   * punto para los miles, coma para los millones, punto otra vez para los miles
   * de millones. Un ingreso de esos no llega, pero un dedo de más sí, y la
   * cifra tiene que seguir leyéndose.
   *
   * Solo pinta. Lo que se guarda y viaja al CRM son los dígitos solos
   * (leerPesos): una coma guardada se leería como decimal en cualquier hoja de
   * cálculo, y el CRM ya lee estos campos quitando todo lo que no es dígito.
   */
  function pesosConSeparadores(valor) {
    var d = String(valor == null ? '' : valor).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    if (!d) return '';
    var grupos = [];
    for (var i = d.length; i > 0; i -= 3) grupos.unshift(d.slice(Math.max(0, i - 3), i));
    var salida = grupos[0];
    for (var g = 1; g < grupos.length; g++) {
      /* El separador que va ANTES del grupo g, contado desde la derecha: el
         último grupo lleva punto (miles), el penúltimo coma (millones)… */
      var desdeLaDerecha = grupos.length - g;          // 1 = miles, 2 = millones, 3 = miles de millones
      salida += (desdeLaDerecha % 2 === 1 ? '.' : ',') + grupos[g];
    }
    return salida;
  }

  /** El camino de vuelta: lo que la persona tecleó, con o sin separadores, a
   *  un número. Cadena vacía o sin dígitos → 0. */
  function leerPesos(texto) {
    var d = String(texto == null ? '' : texto).replace(/\D/g, '');
    return d ? Number(d) : 0;
  }

  /**
   * Qué falta para poder mandar el registro.
   * @returns {object} {ok, faltan:[{id, etiqueta}], errores:[{id, motivo}]}
   */
  /* ------------------------------------------------- los días del mes («Otro»)
     «Otro: 5, 12 y 20» ⇄ [5, 12, 20]. Un solo formato, hecho aquí: lo arma el
     calendario del registro, lo valida revisarVinculacion y lo lee el CRM tal
     cual, como texto. Días del 1 al 31, sin repetir y en orden. */
  function diasDePago(valor) {
    var m = /^Otro:\s*(.+)$/.exec(String(valor == null ? '' : valor).trim());
    if (!m) return [];
    var vistos = {}, dias = [];
    m[1].split(/\s*(?:,|\sy\s)\s*/).forEach(function (t) {
      if (!/^\d{1,2}$/.test(t)) return;
      var n = Number(t);
      if (n >= 1 && n <= 31 && !vistos[n]) { vistos[n] = true; dias.push(n); }
    });
    return dias.sort(function (a, b) { return a - b; });
  }
  function textoDeDias(dias) {
    var d = diasDePago('Otro: ' + (Array.isArray(dias) ? dias.join(', ') : ''));
    if (!d.length) return 'Otro';
    if (d.length === 1) return 'Otro: ' + d[0];
    return 'Otro: ' + d.slice(0, -1).join(', ') + ' y ' + d[d.length - 1];
  }
  /** Quita o pone un día y devuelve el valor nuevo del campo. */
  function alternarDiaDePago(valor, dia) {
    var d = diasDePago(valor), n = Number(dia), i = d.indexOf(n);
    if (!(n >= 1 && n <= 31)) return textoDeDias(d);
    if (i >= 0) d.splice(i, 1); else d.push(n);
    return textoDeDias(d);
  }

  function revisarVinculacion(datos) {
    var d = datos || {};
    var faltan = [], errores = [];
    CAMPOS.forEach(function (c) {
      var v = d[c.id];
      var vacio = v === undefined || v === null || String(v).trim() === '';
      if (vacio) {
        if (c.obligatorio) faltan.push({ id: c.id, etiqueta: c.etiqueta });
        return;
      }
      if (c.tipo === 'celular' && !telefonoValido(v)) {
        errores.push({ id: c.id, motivo: 'Ese celular no parece de Colombia: son 10 dígitos y empiezan por 3.' });
      }
      var pesosLeidos = Number(String(v).replace(/\D/g, ''));
      if (c.tipo === 'pesos' && !(pesosLeidos > 0 || (c.ceroVale && /\d/.test(String(v)) && pesosLeidos === 0))) {
        errores.push({ id: c.id, motivo: 'Escribe un valor en pesos.' });
      }
      /* 8-oct-2026 — con el correo obligatorio, «a» o «juan@» no pueden pasar
         por un correo: el contrato y las condiciones irían a ninguna parte. */
      if (c.tipo === 'correo' && !correoValido(v)) {
        errores.push({ id: c.id, motivo: 'Ese correo no parece completo: revisa que tenga @ y un punto después, como nombre@gmail.com.' });
      }
      /* «Otro» pide sus días: solo, o con algo que no sea el formato de
         textoDeDias, no pasa. Así no llega al CRM un «Otro» que no dice nada. */
      if (c.tipo === 'opcion' && c.conDias && String(v).indexOf(c.conDias) === 0) {
        var dias = diasDePago(v);
        if (!dias.length || textoDeDias(dias) !== String(v)) {
          errores.push({ id: c.id, motivo: 'Marca el día o los días del mes en que te pagan.' });
        }
      } else if (c.tipo === 'opcion' && c.opciones && c.opciones.indexOf(String(v)) === -1) {
        errores.push({ id: c.id, motivo: 'Escoge una de las opciones.' });
      }
    });
    return { ok: faltan.length === 0 && errores.length === 0, faltan: faltan, errores: errores };
  }

  /* ==========================================================================
   * LA AUTORIZACIÓN DE DATOS (Ley 1581)
   * ======================================================================== */

  /* 8-oct-2026 — la fecha de legal/privacidad.html nueva (responsable NEXECO
     S.A.S., correo obligatorio, ubicación aproximada por IP, selfie automática).
     El que se registra desde hoy queda constando que aceptó ESE texto, no el de
     agosto. pruebas/responsable-nexeco.test.js amarra las dos fechas. */
  /* 15-oct-2026 — la fecha en que la política nueva SALIÓ al sitio. Es la regla
     de esta casa: lo que se estampa al aceptar es la fecha que dice la política,
     y la política dice el 15 porque el 15 fue cuando alguien pudo leerla. Las
     comparaciones con '2026-10-08' (ubicacion-ip.js, crm.html) son «mayor o
     igual» y siguen separando bien: la app vieja estampaba 2026-08-11. */
  /* 19-oct-2026 — la política dice lo que hace el registro con la cédula primero
     (el botón «Autorizo y escaneo mi cédula» en vez de la casilla, el avance
     desde el paso del celular, la ubicación en el del rostro) y que el teléfono
     informa su modelo (app/aparato.js). Quien se registre desde que salga acepta
     ESE texto. Si sale otro día, esta fecha se mueve con la de la política. */
  var VERSION_AUTORIZACION = '2026-10-19';

  /**
   * Guarda fecha, hora y VERSIÓN del texto aceptado. La versión es lo que
   * permite volver a pedirla el día que cambie la política, en vez de suponer
   * que quien aceptó en agosto aceptó algo que se escribió en octubre.
   */
  function armarAutorizacion(fechaHoraISO, aceptoSensibles) {
    if (typeof fechaHoraISO !== 'string' || !fechaHoraISO) {
      throw new TypeError('fechaHoraISO: se esperaba el momento de la aceptación, llegó ' + describir(fechaHoraISO));
    }
    return {
      version: VERSION_AUTORIZACION,
      momento: fechaHoraISO,
      general: true,
      sensibles: !!aceptoSensibles
    };
  }

  /** ¿Sigue valiendo, o hay que volver a pedirla porque cambió el texto? */
  function autorizacionAlDia(a) {
    return !!(a && a.general === true && a.version === VERSION_AUTORIZACION && a.momento);
  }

  /* ==========================================================================
   * LOS PERMISOS QUE NO SE PIDEN
   * ======================================================================== */

  var PERMISOS_PROHIBIDOS = [
    { permiso: 'READ_SMS',        porque: 'Leer los mensajes es LA firma de las apps de préstamo abusivas. Rechazo automático en Play, y trae datos de terceros que nunca autorizaron nada.' },
    { permiso: 'RECEIVE_SMS',     porque: 'Recibir mensajes es la otra mitad de leerlos, y Play los trata igual: rechazo automático en apps de préstamos.' },
    { permiso: 'READ_CALL_LOG',   porque: 'Play lo prohíbe en apps de préstamos, y no aporta nada a decidir si alguien paga.' },
    { permiso: 'READ_CONTACTS',   porque: 'La agenda es de terceros. Es lo que usan las apps que cobran llamando a los conocidos del deudor.' },
    { permiso: 'ACCESS_FINE_LOCATION', porque: 'Ubicación precisa y continua. Distinto de la ubicación puntual del formulario, que el socio da una vez y a sabiendas.' },
    { permiso: 'READ_EXTERNAL_STORAGE', porque: 'Da acceso a toda la galería. Para una foto de cédula alcanza la cámara, en el instante.' },
    { permiso: 'QUERY_ALL_PACKAGES', porque: 'Saber qué apps tiene instaladas. No decide nada y es vigilancia.' }
  ];

  var PERMISOS_QUE_SI = [
    { permiso: 'CAMERA', porque: 'La foto de la cédula y la del rostro. Se pide en el momento de tomarla, no al abrir la app.' }
  ];

  /* ==========================================================================
   * LA CÉDULA LEÍDA DEL CÓDIGO DE BARRAS — 8-sep-2026
   *
   * Pedido de Joan: «únicamente tomando la foto de la cédula, el sistema rellene
   * los datos automáticamente». La cédula amarilla trae al respaldo un código
   * PDF417 con el número, los apellidos, los nombres, el sexo y la fecha de
   * nacimiento, en campos de ancho fijo. La app lo decodifica en el teléfono
   * (ZXing) y esto lo convierte en datos del formulario. NO trae la fecha de
   * expedición: esa la escribe la persona.
   *
   * Dos lecturas, en orden: los anchos fijos que usa la Registraduría, y si no
   * cuadran, una lectura tolerante por tokens. Si ninguna encuentra un número
   * de documento válido, se devuelve null y el formulario se llena a mano —
   * nunca se inventa un dato.
   * ======================================================================== */
  function limpiarNombre(t) {
    return String(t || '').replace(/\u0000/g, ' ').replace(/[^A-ZÁÉÍÓÚÜÑ ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function fechaDeOcho(t) {
    var m = /^(19|20)(\d{2})(\d{2})(\d{2})$/.exec(String(t || '').trim());
    if (!m) return '';
    var mes = Number(m[3]), dia = Number(m[4]);
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return '';
    return m[1] + m[2] + '-' + m[3] + '-' + m[4];
  }
  function leerCedulaPDF417(texto) {
    var t = String(texto || '');
    if (t.length < 60) return null;
    var s = t.replace(/\u0000/g, ' ');
    var salida = null;

    /* 1. los anchos fijos: número en 48..58, luego cuatro campos de 23. */
    var doc = (s.substr(48, 10) || '').replace(/\D/g, '').replace(/^0+/, '');
    if (/^\d{5,10}$/.test(doc)) {
      var ap1 = limpiarNombre(s.substr(58, 23)), ap2 = limpiarNombre(s.substr(81, 23));
      var n1 = limpiarNombre(s.substr(104, 23)), n2 = limpiarNombre(s.substr(127, 23));
      if (ap1 && n1) {
        salida = {
          documento: doc,
          apellidos: (ap1 + ' ' + ap2).trim(),
          nombres: (n1 + ' ' + n2).trim(),
          sexo: /^[MF]$/.test(s.substr(150, 1)) ? s.substr(150, 1) : '',
          /* Después del sexo viene la fecha (8 dígitos), un código de localidad
             de 5 dígitos y el RH. Entre versiones del formato hay una columna de
             diferencia, así que en la cola se BUSCA, no se mide.

             21-sep-2026 — ESE CÓDIGO NO ES «el municipio de expedición», que es
             lo que este comentario afirmó desde que se escribió, y era el cuarto
             documento de este repo diciendo algo que nadie comprobó.
             Lo que SÍ se sabe: son 2 dígitos de DEPARTAMENTO + 3 de MUNICIPIO
             (los parsers públicos más citados lo rotulan al revés), y no es la
             numeración del DANE sino la DIVIPOL de la Registraduría —Antioquia
             01, Bogotá 16, Valle 31, donde el DANE diría 05, 11 y 76—, así que
             cruzarlo contra una tabla del DANE devuelve otra ciudad sin avisar.
             Lo que NO se sabe: si es el municipio de NACIMIENTO o el de
             EXPEDICIÓN. Nadie lo documenta y el único indicio apunta a
             nacimiento. Por eso se descarta: rotularlo mal sería escribirle al
             cliente un lugar de expedición que no es el suyo.
             Y la fecha de expedición NO viene en este código, en ninguna
             versión del formato: está impresa en el respaldo de la cédula. */
          nacimiento: fechaDeOcho((s.substr(150, 14).match(/(19|20)\d{6}/) || [''])[0]),
          rh: ((s.substr(158, 16).match(/(AB|A|B|O)[+-]/) || [''])[0]),
          lectura: 'anchos_fijos'
        };
      }
    }
    if (salida) return salida;

    /* 2. por tokens: un número de 5 a 10 dígitos, y después las palabras en
       mayúscula que lo siguen (apellidos y nombres), el sexo y la fecha. */
    var tokens = s.split(/[\s\u0000]+/).filter(Boolean);
    var i = -1;
    for (var k = 0; k < tokens.length; k++) {
      if (/^\d{5,10}$/.test(tokens[k].replace(/^0+/, '')) && tokens[k].length >= 5) { i = k; break; }
    }
    if (i < 0) return null;
    var palabras = [], sexo = '', nac = '';
    for (var j = i + 1; j < tokens.length && palabras.length < 6; j++) {
      var tk = tokens[j];
      if (/^[MF]$/.test(tk)) { sexo = tk; continue; }
      if (fechaDeOcho(tk)) { nac = fechaDeOcho(tk); continue; }
      if (/^\d+$/.test(tk)) { if (palabras.length) break; else continue; }
      var lp = limpiarNombre(tk);
      if (lp) palabras.push(lp);
    }
    if (palabras.length < 2) return null;
    var mitad = Math.min(2, palabras.length - 1);
    return {
      documento: tokens[i].replace(/^0+/, ''),
      apellidos: palabras.slice(0, mitad).join(' '),
      nombres: palabras.slice(mitad).join(' '),
      sexo: sexo, nacimiento: nac, rh: '', lectura: 'tokens'
    };
  }

  /* ==========================================================================
   * EL APARATO, EN PALABRAS — 8-sep-2026, rehecho el 19-oct-2026
   *
   * La huella del registro guarda el user-agent que llegó con la petición
   * (base/20260922c_verificacion_cedula.sql) y esto lo traduce para la ficha.
   *
   * 19-oct-2026 — LA FICHA DECÍA «Android 10 · K · Chrome» PARA TODOS LOS
   * ANDROID, Y LO DECÍA COMO DATO. Desde 2023 (Chrome 110) Chrome en Android
   * manda la MISMA cadena congelada en todos los teléfonos:
   *     Mozilla/5.0 (Linux; Android 10; K) … Chrome/129.0.0.0 Mobile Safari/537.36
   * Ni el «10» es la versión ni la «K» es el modelo: un Galaxy A15 con Android
   * 14 y un Redmi con Android 13 se ven idénticos. La app de Android también,
   * porque es una TWA (Chrome por dentro); y Samsung Internet hace lo mismo.
   * El regex de antes estaba escrito para el formato de 2022 y leía «10» y
   * «K» sin pestañear. app/revision-registro.js ya lo sabía (por eso no usa
   * esa cadena para el fraude); la pantalla seguía mostrándola.
   * Lo mismo con el iPhone: Safari 26 congeló la cifra del sistema en
   * «iPhone OS 18_6» (y 18_7 desde la 26.2) aunque el teléfono tenga iOS 26;
   * la pista buena es «Version/26». Sin Version/ (Chrome, o el navegador de
   * otra app) una cifra 18.6 o mayor puede ser la congelada, y se dice
   * «o más nuevo» en vez de afirmar una versión que quizá no es.
   * Y «(app)» engañaba: salía cuando la página iba DENTRO de Facebook,
   * Instagram o TikTok —los únicos casos en que sí llega un modelo— y Joan lo
   * leía como «nuestra app», que es justo lo contrario. Ahora se dice dentro de
   * cuál. Nuestra app no se puede reconocer por el user-agent: eso lo averigua
   * el teléfono (app/aparato.js) y lo manda aparte.
   *
   * UN SOLO LECTOR. leerUserAgent es el único sitio de la casa que parte un
   * user-agent; app/aparato.js lo usa también para lo que manda el teléfono
   * cuando el navegador no da más. Dos lectores con reglas distintas dirían
   * dos teléfonos distintos para la misma cadena.
   * ======================================================================== */

  /* Lo que va dentro del paréntesis y NO es el modelo. «K» es el modelo de
     mentira de la cadena congelada. */
  var NO_ES_MODELO = /^(linux|u|wv|k|mobile|tablet|harmonyos|x11|cros\b.*|android\b.*|hmscore\b.*|rv:.*|[a-z]{2}([-_][a-z]{2,4})?|(arm|aarch|x86|i686).*)$/i;
  /* La forma de un modelo: lo mismo que acepta la base (aparato_anotar, en
     base/20261019_aparato_del_telefono.sql). Lo que no la tiene no se muestra. */
  var MODELO_VALIDO = /^[A-Za-z0-9][A-Za-z0-9 ._()+\/-]{0,59}$/;

  var NAVEGADORES_UA = [
    [/EdgA\/(\d+)|EdgiOS\/(\d+)|Edg\/(\d+)/, 'Edge'],
    [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
    [/OPR\/(\d+)|OPT\/(\d+)|OPiOS\/(\d+)/, 'Opera'],
    [/HuaweiBrowser\/(\d+)/, 'Navegador Huawei'],
    [/MiuiBrowser\/(\d+)/, 'Navegador Xiaomi'],
    [/Firefox\/(\d+)|FxiOS\/(\d+)/, 'Firefox'],
    [/CriOS\/(\d+)/, 'Chrome'],
    [/Chrome\/(\d+)/, 'Chrome'],
    [/Version\/(\d+)[\d.]*(?:\s+Mobile\/\w+)?\s+Safari\//, 'Safari']
  ];

  /* Las palabras, en un solo sitio: app/aparato.js las toma de aquí. */
  var PALABRAS_APARATO = {
    plataforma: { windows: 'Windows', mac: 'Mac o iPad', linux: 'Linux', chromeos: 'Chromebook' },
    dentro_de: { facebook: 'dentro de Facebook', instagram: 'dentro de Instagram',
                 tiktok: 'dentro de TikTok', otra_app: 'dentro de otra app' },
    congelado: 'el navegador oculta el modelo y la versión'
  };

  /** El user-agent, partido en sus piezas. Nunca inventa: lo que no viene, o
   *  viene congelado, queda vacío. */
  function leerUserAgent(ua) {
    var u = String(ua || '');
    var r = { plataforma: '', aparato: '', sistema_version: '', sistema_o_mas: false, modelo: '',
              navegador: '', navegador_version: '', dentro_de: '', congelado: false };
    if (!u) return r;
    var m;
    /* El paréntesis del principio, hasta el que va antes de «AppleWebKit» o
       «Gecko»: un Motorola se anuncia «moto g(60)», con paréntesis adentro. */
    var par = ((/\((.*?)\)\s+(?:AppleWebKit|Gecko\/|like Gecko)/.exec(u) || /\(([^)]*)\)/.exec(u) || [])[1]) || '';

    if ((m = /\b(iPhone|iPad|iPod)\b/.exec(u))) {
      r.aparato = m[1];
      r.plataforma = m[1] === 'iPad' ? 'ipados' : 'ios';
      var ver = /Version\/(\d+)(?:\.(\d+))?/.exec(u);
      var os = /OS (\d+)[_.](\d+)/.exec(u);
      if (ver && Number(ver[1]) >= 26) {
        r.sistema_version = ver[1] + (ver[2] && ver[2] !== '0' ? '.' + ver[2] : '');
      } else if (os) {
        r.sistema_version = os[1] + '.' + os[2];
        if (!ver && Number(os[1]) === 18 && Number(os[2]) >= 6) r.sistema_o_mas = true;
      }
    } else if (/Android/.test(u)) {
      r.plataforma = 'android';
      r.aparato = 'Android';
      r.congelado = /\(Linux; Android 10; K\)/.test(u);
      if (!r.congelado) {
        if ((m = /Android (\d+(?:\.\d+)?)/.exec(u))) r.sistema_version = m[1];
        var trozos = par.split(';');
        for (var i = 0; i < trozos.length; i++) {
          var t = trozos[i].replace(/\s+Build\/.*$/i, '').trim();
          if (!t || NO_ES_MODELO.test(t)) continue;
          if (MODELO_VALIDO.test(t)) { r.modelo = t; break; }
        }
      }
    } else if (/Windows/.test(u)) {
      r.plataforma = 'windows'; r.aparato = 'Windows';
    } else if (/Macintosh|Mac OS X/.test(u)) {
      /* Un iPad con iPadOS 13 o más pide la página «de escritorio» y se anuncia
         como Mac. Desde la cadena sola no se distinguen. */
      r.plataforma = 'mac'; r.aparato = 'Mac o iPad';
    } else if (/CrOS/.test(u)) {
      r.plataforma = 'chromeos'; r.aparato = 'Chromebook';
    } else if (/Linux/.test(u)) {
      r.plataforma = 'linux'; r.aparato = 'Linux';
    } else {
      r.plataforma = 'otro';
    }

    for (var k = 0; k < NAVEGADORES_UA.length; k++) {
      var n = NAVEGADORES_UA[k][0].exec(u);
      if (!n) continue;
      r.navegador = NAVEGADORES_UA[k][1];
      for (var j = 1; j < n.length; j++) if (n[j]) { r.navegador_version = n[j]; break; }
      break;
    }

    if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A/.test(u)) r.dentro_de = 'facebook';
    else if (/Instagram/.test(u)) r.dentro_de = 'instagram';
    else if (/musical_ly|Bytedance|TikTok|trill_/i.test(u)) r.dentro_de = 'tiktok';
    /* «Version/4.0 Chrome/» es la firma del navegador incrustado; el de Xiaomi
       la copia y sí es un navegador, por eso cuenta solo si no hubo otro nombre. */
    else if (r.plataforma === 'android' &&
             (/; wv\)/.test(u) || (/Version\/[\d.]+ Chrome\//.test(u) && r.navegador === 'Chrome'))) r.dentro_de = 'otra_app';
    /* En iPhone el navegador de otra app no dice «Safari/». */
    else if ((r.plataforma === 'ios' || r.plataforma === 'ipados') && /AppleWebKit/.test(u) && !/Safari\//.test(u)) r.dentro_de = 'otra_app';
    return r;
  }

  /** El user-agent en palabras para la ficha:
   *    «SM-A155M · Android 14 · dentro de Facebook»
   *    «Android · el navegador oculta el modelo y la versión · Chrome 129»
   *    «iPhone · iOS 26 · Safari»
   *  Dentro de otra app no se nombra el navegador: es el de esa app. */
  function dispositivoDe(ua) {
    var u = String(ua || '');
    if (!u) return '';
    var L = leerUserAgent(u);
    var partes = [];
    if (L.modelo) partes.push(L.modelo);
    if (L.plataforma === 'android') {
      partes.push(L.congelado ? 'Android · ' + PALABRAS_APARATO.congelado
                              : 'Android' + (L.sistema_version ? ' ' + L.sistema_version : ''));
    } else if (L.plataforma === 'ios' || L.plataforma === 'ipados') {
      partes.push(L.aparato);
      if (L.sistema_version) {
        partes.push((L.plataforma === 'ipados' ? 'iPadOS ' : 'iOS ') + L.sistema_version +
                    (L.sistema_o_mas ? ' o más nuevo' : ''));
      }
    } else if (PALABRAS_APARATO.plataforma[L.plataforma]) {
      partes.push(PALABRAS_APARATO.plataforma[L.plataforma]);
    }
    if (L.dentro_de) partes.push(PALABRAS_APARATO.dentro_de[L.dentro_de]);
    else if (L.navegador) {
      partes.push(L.navegador + (L.navegador_version && L.navegador !== 'Safari' ? ' ' + L.navegador_version : ''));
    }
    return partes.join(' · ') || u.slice(0, 60);
  }


  /* ==========================================================================
   * ¿ESTÁ LA CARA EN EL ÓVALO Y QUIETA? — 9 de septiembre de 2026
   *
   * Joan: «quiero que cuando la cara esté centrada la página haga como si
   * escaneara la cara y tome la foto automáticamente, que se vea muy futurista».
   *
   * HASTA HOY LA PANTALLA MENTÍA. El escáner del 8-sep decía «la foto se toma
   * sola cuando tu rostro está quieto y centrado» y disparaba con un reloj: a
   * los 3,2 segundos, mirara la persona a la cámara o al techo. La regla de la
   * casa es que la interfaz no promete lo que el código no hace, así que o se
   * quitaba la frase o se hacía la comprobación. Se hizo la comprobación.
   *
   * LO QUE SE MIDE, Y LO QUE NO. Esto NO reconoce a nadie: no saca un vector
   * facial, no compara con la cédula, no distingue una cara de un cuadro
   * colgado en la pared. Mira cuatro cosas del fotograma —hay luz, hay detalle
   * en el centro, el detalle está DENTRO del óvalo y no afuera, y no se mueve—
   * y con eso decide cuándo apretar el obturador.
   *
   * ES UNA DECISIÓN LEGAL, NO UN ATAJO TÉCNICO. Un detector de rostros de
   * verdad (face-api) en el teléfono convierte la foto en dato BIOMÉTRICO
   * —sensible bajo la Ley 1581— y obliga a rehacer la ficha de Data Safety que
   * hoy declara la selfie como una foto y nada más (app/cumplimiento.js). El
   * parecido con la cédula lo sigue calculando el CRM de Joan, en su
   * computador, donde ese tratamiento sí está declarado. Acá se mide un
   * ENCUADRE, que es lo que hace la cámara de cualquier celular.
   *
   * Y POR ESO LA PANTALLA DICE «ENCUADRE», NO «TE RECONOCÍ». Un cartón con una
   * foto impresa pasaría esta prueba. Quien verifica que la persona es la de la
   * cédula es Joan, mirando las dos fotos en su CRM.
   *
   * 8-oct-2026 — JOAN PIDIÓ QUE EL TELÉFONO BUSQUE LA CARA, y se hizo sin
   * cruzar la línea de arriba en lo que importa. Ahora un DETECTOR (solo el
   * modelo que dice dónde hay una cara, app/rostro-en-vivo.js) decide cuándo
   * disparar; no saca puntos de la cara ni ningún vector, no compara con nada
   * y lo que mira no sale del teléfono: sigue llegando solo la foto. Corre
   * únicamente con la autorización de datos sensibles, que es la que ya cubre
   * la foto del rostro, y la política lo cuenta («La foto de tu cara, que se
   * toma sola»). La ficha de Data Safety no cambia: lo que se procesa dentro
   * del teléfono y no sale de él no es un dato «recogido».
   * Este encuadre se queda como respaldo: si el detector no baja (señal
   * floja, un teléfono sin WebGL), la selfie se dispara como hasta hoy.
   *
   * 22-oct-2026 — el detector ahora también ubica los OJOS (el modelo chico de
   * los puntos de la cara, del que se copian solo los doce de los ojos) para
   * DIBUJARLOS mientras escanea. Sigue sin decidir nada con ellos, sin vector
   * y sin comparar, y lo que ve sigue sin salir del teléfono: la política lo
   * dice en «La foto de tu cara, que se toma sola».
   * ======================================================================== */

  /* Los umbrales, juntos y con nombre, porque son lo único de esto que hay que
     calibrar mirando teléfonos de verdad. Si quedan estrictos, la persona se
     atasca en el paso 3 con el celular en la cara; si quedan flojos, la foto
     sale del techo. Por eso el botón manual nunca desaparece. */
  var ENCUADRE = {
    LUZ_MIN: 32,        // más oscuro que esto es un bolsillo
    LUZ_MAX: 238,       // más claro es una ventana a contraluz
    TEXTURA_MIN: 240,   // varianza del centro: una pared lisa da casi cero
    /* 22-oct-2026 — era 1,25 («el centro con MÁS detalle que el borde») y con
       una cabeza de verdad no se cumplía nunca: el pelo y la ropa caen en el
       borde del óvalo y tienen más contraste que la cara. Medido con la
       selfie de mentira (pruebas/imagenes-de-mentira.js, que trae pelo), el
       centro da entre el 36 % y el 50 % del borde: el respaldo de la selfie
       —el que corre cuando el detector no llega, que en un iPhone con señal
       floja es lo normal— no disparaba con nadie. Con 0,3 dispara con la
       cabeza y sigue diciendo «Céntrate» cuando casi todo el detalle está
       afuera (la prueba «ladeado» de cuenta.test.js da 0,065). */
    VENTAJA_CENTRO: 0.3, // el centro no puede tener mucho MENOS detalle que el borde
    /* 22-oct-2026 (segunda vuelta) — PERO BAJAR EL UMBRAL HASTA 0,3 ABRIÓ LA
       PUERTA A LO QUE NO ES UNA CARA. Una textura pareja —baldosas, una
       camisa a rayas, una persiana, un teclado, una tela— tiene el MISMO
       detalle en el centro que en el borde (centro/borde entre 0,89 y 1,10,
       medido), y con 0,3 todas disparaban; con 1,25 ninguna. La cabeza con pelo
       cae entre 0,36 y 0,5 a los tres tamaños de la prueba, y hasta 0,95 muy
       corrida. Entre PAREJO_MIN y CARA_DE_CERCA se lee como textura
       ('parejo') y no dispara: se pierden unas pocas caras muy corridas (para
       eso está el botón) y se cierran las texturas. Lo que la banda NO cierra:
       la misma textura con un degradado de luz baja de 0,8, y un cuarto quieto
       puede caer en cualquier parte. El encuadre no ve caras; por eso la
       pantalla, cuando dispara él, le pide a la persona mirar su foto. */
    PAREJO_MIN: 0.8,    // desde aquí el detalle es el mismo adentro y afuera: una textura
    CARA_DE_CERCA: 1.25, // el centro con claramente MÁS detalle: la cara que llena el óvalo (el umbral de antes)
    MOVIMIENTO_MAX: 7,  // diferencia media entre dos fotogramas seguidos
    CUADROS: 10         // seguidos en verde antes de disparar (~0,8 s)
  };

  function promedio(v, desde, hasta) {
    var t = 0, n = 0;
    for (var i = desde; i < hasta; i++) { t += v[i]; n++; }
    return n ? t / n : 0;
  }

  /**
   * Mide el encuadre de un fotograma ya reducido a gris.
   *
   * @param gris   valores 0..255 de un cuadro de lado×lado (el interior del óvalo)
   * @param previa el mismo arreglo del fotograma anterior, o null
   * @param lado   cuántos pixeles de lado (por defecto, la raíz de la longitud)
   * @returns {luz, textura, centro, borde, movimiento, ok, falla}
   *          `falla` dice QUÉ falta, para que la pantalla lo diga en castellano
   *          en vez de quedarse muda: 'luz' | 'poca_luz' | 'mucha_luz' |
   *          'lejos' | 'ladeado' | 'parejo' | 'movimiento' | ''
   */
  function medirEncuadre(gris, previa, lado) {
    var g = gris || [];
    var n = g.length;
    var L = lado || Math.round(Math.sqrt(n));
    if (!n || L < 8) return { luz: 0, textura: 0, centro: 0, borde: 0, movimiento: 999, ok: false, falla: 'lejos' };

    var luz = promedio(g, 0, n);
    if (luz < ENCUADRE.LUZ_MIN) return { luz: luz, textura: 0, centro: 0, borde: 0, movimiento: 999, ok: false, falla: 'poca_luz' };
    if (luz > ENCUADRE.LUZ_MAX) return { luz: luz, textura: 0, centro: 0, borde: 0, movimiento: 999, ok: false, falla: 'mucha_luz' };

    /* El centro es el cuadrado del medio (la mitad del lado); el borde es todo
       lo demás. Una cara mete su detalle —ojos, cejas, boca, el filo de la
       nariz— en el centro; una pared, un techo o un hombro no. */
    var d0 = Math.floor(L * 0.25), d1 = Math.ceil(L * 0.75);
    var sc = 0, sc2 = 0, nc = 0, sb = 0, sb2 = 0, nb = 0;
    for (var y = 0; y < L; y++) {
      for (var x = 0; x < L; x++) {
        var v = g[y * L + x];
        if (y >= d0 && y < d1 && x >= d0 && x < d1) { sc += v; sc2 += v * v; nc++; }
        else { sb += v; sb2 += v * v; nb++; }
      }
    }
    var centro = nc ? (sc2 / nc) - (sc / nc) * (sc / nc) : 0;
    var borde = nb ? (sb2 / nb) - (sb / nb) * (sb / nb) : 0;

    /* Poco detalle en el centro: o no hay nadie, o está muy lejos. */
    if (centro < ENCUADRE.TEXTURA_MIN) {
      return { luz: luz, textura: centro, centro: centro, borde: borde, movimiento: 999, ok: false, falla: 'lejos' };
    }
    /* Hay detalle, pero el borde tiene mucho más (22-oct-2026: antes, «tanto
       o más», y ahí caía cualquier cabeza con pelo; ver VENTAJA_CENTRO): la
       persona está a un lado, o lo que se ve es el cuarto entero y no una cara. */
    if (centro < borde * ENCUADRE.VENTAJA_CENTRO) {
      return { luz: luz, textura: centro, centro: centro, borde: borde, movimiento: 999, ok: false, falla: 'ladeado' };
    }
    /* 22-oct-2026 — el mismo detalle adentro y afuera del óvalo: una tela, un
       piso, una repisa. No una cara (ver PAREJO_MIN). */
    if (centro >= borde * ENCUADRE.PAREJO_MIN && centro < borde * ENCUADRE.CARA_DE_CERCA) {
      return { luz: luz, textura: centro, centro: centro, borde: borde, movimiento: 999, ok: false, falla: 'parejo' };
    }

    /* Sin fotograma anterior no se puede decir si está quieto: no es un fallo,
       es que todavía no se sabe. */
    if (!previa || previa.length !== n) {
      return { luz: luz, textura: centro, centro: centro, borde: borde, movimiento: 999, ok: false, falla: 'movimiento' };
    }
    var dif = 0;
    for (var i = 0; i < n; i++) dif += Math.abs(g[i] - previa[i]);
    var mov = dif / n;
    if (mov > ENCUADRE.MOVIMIENTO_MAX) {
      return { luz: luz, textura: centro, centro: centro, borde: borde, movimiento: mov, ok: false, falla: 'movimiento' };
    }
    return { luz: luz, textura: centro, centro: centro, borde: borde, movimiento: mov, ok: true, falla: '' };
  }

  /* Lo que la persona lee en pantalla. Cada frase dice qué hacer, no qué pasó:
     «No te veo» no le sirve a nadie; «acércate un poco» sí. */
  var TEXTO_ENCUADRE = {
    poca_luz: 'Busca un sitio con más luz',
    mucha_luz: 'Demasiada luz atrás: date la vuelta',
    lejos: 'Acerca tu cara a la silueta',
    ladeado: 'Céntrate en la silueta',
    parejo: 'Pon tu cara dentro de la silueta',   // 22-oct-2026: lo que se ve es una textura, no una cara (26-oct: la silueta reemplazó al óvalo)
    movimiento: 'Quieto…',
    '': 'Listo'
  };
  function textoDeEncuadre(m) {
    if (!m) return TEXTO_ENCUADRE.lejos;
    return TEXTO_ENCUADRE[m.falla] !== undefined ? TEXTO_ENCUADRE[m.falla] : TEXTO_ENCUADRE.lejos;
  }

  /* 24-dic-2026 — «SALIR» TAMPOCO DEJA QUIÉN ENTRÓ. Lo que el teléfono recuerda de cada
     persona (los avisos que ya leyó, su autorización, su personaje) lleva su cédula o su
     celular en el NOMBRE de la llave, para no mezclar a dos en el mismo teléfono. La
     sesión se borraba al salir y esos nombres no: en un teléfono prestado quedaba la
     lista de quiénes habían entrado. Al volver a entrar, lo que se pierde es leer un aviso
     otra vez. `quienes`: cédula, código o celular de quien sale. */
  function barrerLlavesDe(almacen, quienes) {
    var suyas = (quienes || []).map(function (q) { return '_' + String(q || '').replace(/[^\w-]/g, ''); })
      .filter(function (q) { return q.length > 4; });
    var sobran = [];
    try {
      for (var i = 0; i < almacen.length; i++) {
        var k = String(almacen.key(i));
        if (suyas.some(function (q) { return k.slice(-q.length) === q; })) sobran.push(k);
      }
      sobran.forEach(function (k) { almacen.removeItem(k); });
    } catch (e) { /* un teléfono que no deja mirar lo guardado no puede frenar la salida */ }
    return sobran.length;
  }

  return {
    VERSION: '2026-08-11',
    barrerLlavesDe: barrerLlavesDe,

    /* el teléfono */
    INDICATIVO: INDICATIVO,
    LARGO_CELULAR: LARGO_CELULAR,
    DOMINIO_INTERNO: DOMINIO_INTERNO,
    normalizarTelefono: normalizarTelefono,
    telefonoValido: telefonoValido,
    correoDeTelefono: correoDeTelefono,
    telefonoDeCorreo: telefonoDeCorreo,
    telefonoBonito: telefonoBonito,

    /* la contraseña */
    LARGO_MINIMO_CLAVE: LARGO_MINIMO_CLAVE,
    revisarContrasena: revisarContrasena,
    /* lo que contesta Supabase al cambiarla, en español (19-oct-2026) */
    TEXTOS_AUTH: TEXTOS_AUTH,
    causaErrorAuth: causaErrorAuth,
    traducirErrorAuth: traducirErrorAuth,

    /* la cédula leída y el aparato (8-sep-2026) */
    leerCedulaPDF417: leerCedulaPDF417,
    dispositivoDe: dispositivoDe,
    /* 19-oct-2026 — el lector del user-agent, para app/aparato.js */
    leerUserAgent: leerUserAgent,
    PALABRAS_APARATO: PALABRAS_APARATO,

    /* el encuadre del rostro (9-sep-2026): la decision de cuando disparar,
       fuera de la pantalla para poder probarla con fotogramas de mentira. */
    medirEncuadre: medirEncuadre,
    textoDeEncuadre: textoDeEncuadre,
    ENCUADRE: ENCUADRE,

    /* el formulario */
    CAMPOS: CAMPOS,
    GRUPOS: GRUPOS,
    camposDelGrupo: camposDelGrupo,
    diasDePago: diasDePago, textoDeDias: textoDeDias, alternarDiaDePago: alternarDiaDePago,
    camposObligatorios: camposObligatorios,
    revisarVinculacion: revisarVinculacion,

    /* el correo y los pesos (8-oct-2026) */
    correoValido: correoValido,
    pesosConSeparadores: pesosConSeparadores,
    leerPesos: leerPesos,

    /* habeas data */
    VERSION_AUTORIZACION: VERSION_AUTORIZACION,
    armarAutorizacion: armarAutorizacion,
    autorizacionAlDia: autorizacionAlDia,

    /* los permisos */
    PERMISOS_PROHIBIDOS: PERMISOS_PROHIBIDOS,
    PERMISOS_QUE_SI: PERMISOS_QUE_SI
  };
});
