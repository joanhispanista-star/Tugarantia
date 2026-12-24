/* ============================================================================
 * EL PIN DE ESTE APARATO — sus reglas, escritas una sola vez
 *
 * 23-dic-2026. El PIN no es de la persona: es del cajón de cada navegador, y un CRM
 * recién estrenado trae uno puesto, el mismo en todos los aparatos. Ese sirve para
 * estrenar un aparato vacío y para nada más.
 *
 * Cuatro páginas piden un PIN —crm.html, traer.html, subir.html y revision.html— y las
 * cuatro se contestan aquí las mismas dos preguntas:
 *
 *   · ¿hay algo que tapar?   queHay(crudo, conexion) → 'nada' | 'algo' | 'danado'
 *   · ¿sirve este PIN?       flojo(pin), nuevo(a, b) → '' si sirve, o qué decirle a Joan
 *
 * Con algo que tapar, el de fábrica no abre: crm.html lo acepta una última vez para
 * escoger el propio en la misma tarjeta, y las otras tres mandan allá. Nadie le cambia
 * el PIN a Joan: lo escoge quien está al frente, y desde ahí ese es el que vale.
 *
 * Puro: ni pantalla, ni red, ni localStorage. Quien llama lee, y quien llama pinta.
 * Se prueba en pruebas/pin-de-fabrica.test.js.
 * ==========================================================================*/
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.PinPropio = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DE_FABRICA = '1234';

  function esDeFabrica(pin) { return pin == null || pin === '' || String(pin) === DE_FABRICA; }

  /* «Algo que tapar» va por lista blanca, no por una lista de lo que hay que tapar (nació en
     traer.html el 6-nov-2026). Las fichas no cuentan prospectos, gestiones, contactos con el
     texto del WhatsApp ni un equipo con nombres y celulares, y un respaldo se los lleva
     enteros. Lo que el CRM estrene mañana nace tapado, no destapado por no estar nombrado.
     Lo que un CRM vacío guarda por su cuenta es esto y arreglos vacíos. */
  var SOLO_AJUSTES = { config: 1, plantillas: 1, contadores: 1 };
  function guardaAlgoMas(d) {
    /* El número de quien cobra vive en los ajustes, pero no es de fábrica: ahí va vacío.
       «telefono» es su nombre viejo. */
    if (d.config && (d.config.whatsapp || d.config.telefono)) return true;
    return Object.keys(d).some(function (k) {
      if (SOLO_AJUSTES[k]) return false;
      var v = d[k];
      if (Array.isArray(v)) return v.length > 0;
      if (v && typeof v === 'object') return Object.keys(v).length > 0;
      return v !== null && v !== undefined && v !== '' && v !== false && v !== 0;
    });
  }

  /* `crudo` es el texto de la cartera tal como está guardado; `conexion`, la de la nube. La
     conexión cuenta: con ella este navegador puede pedirle a la nube los registrados y sus
     fotos aunque aquí no haya una sola ficha. */
  function queHay(crudo, conexion) {
    if (crudo != null && crudo !== '') {
      var d;
      try { d = JSON.parse(crudo); } catch (e) { return 'danado'; }
      if (!d || typeof d !== 'object' || Array.isArray(d)) return 'danado';
      if (guardaAlgoMas(d)) return 'algo';
    }
    return (conexion && conexion.clave) ? 'algo' : 'nada';
  }

  /* De 4 a 6 números: 6 es lo que cabe en el campo de la puerta. */
  function flojo(pin) {
    var a = String(pin == null ? '' : pin);
    if (!/^\d{4,6}$/.test(a)) return 'El PIN son de 4 a 6 números, sin letras ni espacios.';
    if ('123456'.indexOf(a) === 0) return 'Ese es el PIN de fábrica o su continuación: es lo primero que cualquiera prueba. Escoge otro.';
    if (/^(\d)\1+$/.test(a)) return 'Un PIN con el mismo número repetido se adivina al primer intento. Escoge otro.';
    return '';
  }
  function nuevo(a, b) {
    a = String(a == null ? '' : a); b = String(b == null ? '' : b);
    if (!a) return 'Escribe el PIN que quieres usar.';
    var malo = flojo(a);
    if (malo) return malo;
    if (!b) return 'Escribe el PIN otra vez en la segunda casilla.';
    return a === b ? '' : 'Las dos casillas no dicen lo mismo. Escríbelo otra vez.';
  }

  /* Una cartera dañada casi siempre conserva su texto, y el PIN está ahí. Con él la puerta de
     traer.html sigue siendo la de Joan, en vez de una que no tiene qué pedir. */
  function rescatar(crudo) {
    var m = /"pin"\s*:\s*"(\d{4,8})"/.exec(String(crudo == null ? '' : crudo));
    return m && !esDeFabrica(m[1]) ? m[1] : '';
  }

  return { DE_FABRICA: DE_FABRICA, esDeFabrica: esDeFabrica, queHay: queHay, flojo: flojo, nuevo: nuevo, rescatar: rescatar };
});
