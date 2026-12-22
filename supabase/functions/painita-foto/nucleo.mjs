/* ============================================================================
 * LAS FOTOS DE PAINITA, DE A UNA Y DETRÁS DE LA CLAVE — 22 de diciembre de 2026
 *
 * QUÉ ATIENDE
 *   POST /painita-foto  { accion: 'ver', foto, clave }      desde el computador
 *                       { accion: 'ver', foto }             desde el celular, con la sesión de Joan
 *                       { accion: 'subir', clave, celular, tipo, imagen }   solo desde el computador
 *
 * LO QUE NO ES OBVIO
 *
 *   1. CONTESTA LA FOTO, NUNCA UN ENLACE. Un enlace se copia, se reenvía y queda
 *      en el historial; aquí no hay ninguno que copiar.
 *
 *   2. QUIÉN PUEDE VER LO DECIDE LA BASE (base/20261222_cartera_painita.sql), y
 *      se le pregunta antes de tocar el depósito. La sesión del celular se
 *      comprueba con esa misma sesión, no con la llave del servidor.
 *
 *   3. NADA PERSONAL VA EN UNA DIRECCIÓN: ni la clave, ni el celular. Las
 *      direcciones quedan escritas en los registros; los cuerpos, no.
 *
 *   4. LO QUE NO ES UNA FOTO NO ENTRA NI SALE. Se mira cómo empieza el archivo,
 *      no lo que dice ser. El CRM las manda siempre en JPG.
 *
 *   5. Aquí no hay un solo console.log, a propósito, y ningún error cuenta por
 *      qué falló: solo qué hacer.
 *
 * Este archivo no sabe de Deno: recibe de afuera cómo se llega a la red. Por eso
 * pruebas/painita-foto.test.js lo corre entero.
 * ==========================================================================*/

const ESPERA_MS = 20000;
/* Lo que puede pesar una foto. El CRM las achica antes de mandarlas: rara vez pasan de 500 KB. */
export const PESO_MAXIMO = 4 * 1024 * 1024;
const LIMITE_CUERPO = Math.ceil(PESO_MAXIMO * 4 / 3) + 2000;

export function origenPermitido(origen) {
  if (!origen) return false;
  if (origen === 'https://tugarantia.net' || origen === 'https://www.tugarantia.net') return true;
  return /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(origen);
}
export function cabeceras(origen, tipo) {
  const c = { 'Content-Type': tipo || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff' };
  if (origenPermitido(origen)) {
    c['Access-Control-Allow-Origin'] = origen;
    c['Access-Control-Allow-Headers'] = 'authorization, x-client-info, apikey, content-type';
    c['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    c['Access-Control-Max-Age'] = '86400';
  }
  return c;
}

const texto = x => (typeof x === 'string') ? x.trim() : '';
/* Todo JPG empieza así, y nada más empieza así. */
const esFoto = b => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** de: { fetch, entorno: { base, publica, servidor } }. Devuelve la función que atiende cada petición. */
export function crearAtencion(de) {
  const E = de.entorno || {};
  const raiz = texto(E.base).replace(/\/+$/, '');

  class NoContesta extends Error {}
  class SinSesion extends Error {}

  function llaves(sesion) {
    if (sesion) return { apikey: E.publica, Authorization: 'Bearer ' + sesion };
    /* Las llaves nuevas de Supabase (sb_secret_…) no son una sesión: van solas, en `apikey`. */
    return /^sb_/.test(texto(E.servidor)) ? { apikey: E.servidor } : { apikey: E.servidor, Authorization: 'Bearer ' + E.servidor };
  }
  async function red(camino, o) {
    try { return await de.fetch(raiz + camino, Object.assign({ signal: AbortSignal.timeout(ESPERA_MS) }, o)); }
    catch (e) { throw new NoContesta(); }
  }
  async function base(funcion, argumentos, sesion) {
    const r = await red('/rest/v1/rpc/' + funcion, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Accept: 'application/json' }, llaves(sesion)), body: JSON.stringify(argumentos) });
    let c = null;
    try { c = await r.json(); } catch (e) { /* no era JSON */ }
    /* Con una sesión que venció, o que no es la de Joan, no hay más que hablar. */
    if (sesion && (r.status === 401 || r.status === 403 || (c && c.message === 'no autorizado'))) throw new SinSesion();
    if (!r.ok || !c || typeof c.ok !== 'boolean') throw new NoContesta();
    return c;
  }
  const enElDeposito = ruta => '/storage/v1/object/painita/' + ruta;

  async function ver(c, sesion) {
    const clave = texto(c.clave);
    if (!clave && !sesion) return { motivo: 'sin_sesion', http: 401 };
    const donde = clave ? await base('painita_foto', { p_clave: clave, p_foto: c.foto }) : await base('panel_painita_foto', { p_foto: c.foto }, sesion);
    if (!donde.ok) return { motivo: donde.motivo, http: donde.motivo === 'clave' ? 401 : 404 };
    const r = await red(enElDeposito(donde.ruta), { method: 'GET', headers: llaves() });
    /* El depósito contesta 400 (y no 404) cuando el archivo no está. */
    if (r.status === 400 || r.status === 404) return { motivo: 'no_esta', http: 404 };
    if (!r.ok) throw new NoContesta();
    const bytes = new Uint8Array(await r.arrayBuffer());
    return esFoto(bytes) ? { bytes } : { motivo: 'no_es_foto', http: 415 };
  }

  async function subir(c) {
    let bytes;
    try { bytes = Uint8Array.from(atob(texto(c.imagen)), x => x.charCodeAt(0)); } catch (e) { bytes = new Uint8Array(0); }
    if (!esFoto(bytes)) return { motivo: 'no_es_foto', http: 415 };
    if (bytes.length > PESO_MAXIMO) return { motivo: 'grande', http: 413 };
    const quien = { p_clave: texto(c.clave), p_celular: texto(c.celular), p_tipo: texto(c.tipo) };
    const donde = await base('painita_foto_poner', Object.assign({ p_lista: false }, quien));
    if (!donde.ok) return { motivo: donde.motivo, http: donde.motivo === 'clave' ? 401 : donde.motivo === 'no_esta' ? 404 : 400 };
    const r = await red(enElDeposito(donde.ruta), { method: 'POST', headers: Object.assign({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, llaves()), body: bytes });
    if (!r.ok) throw new NoContesta();
    if (!(await base('painita_foto_poner', Object.assign({ p_lista: true }, quien))).ok) throw new NoContesta();
    return {};
  }

  return async function atender(req) {
    const origen = req.headers.get('origin');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras(origen) });
    const contestar = (cuerpo, http) => new Response(JSON.stringify(cuerpo), { status: http || 200, headers: cabeceras(origen) });
    if (req.method !== 'POST') return contestar({ ok: false, motivo: 'metodo' }, 405);
    try {
      const crudo = await req.text();
      if (crudo.length > LIMITE_CUERPO) return contestar({ ok: false, motivo: 'grande' }, 413);
      let c; try { c = JSON.parse(crudo); } catch (e) { c = null; }
      const viendo = !!c && c.accion === 'ver' && Number.isInteger(c.foto) && c.foto > 0;
      if (!viendo && !(c && c.accion === 'subir')) return contestar({ ok: false, motivo: 'datos' }, 400);
      const sesion = (/^Bearer\s+(\S+)$/i.exec(texto(req.headers.get('authorization'))) || [])[1];
      const r = viendo ? await ver(c, sesion) : await subir(c);
      if (r.motivo) return contestar({ ok: false, motivo: r.motivo }, r.http);
      return r.bytes ? new Response(r.bytes, { status: 200, headers: cabeceras(origen, 'image/jpeg') }) : contestar({ ok: true });
    } catch (e) {
      if (e instanceof SinSesion) return contestar({ ok: false, motivo: 'sin_sesion' }, 401);
      return contestar({ ok: false, motivo: 'base' }, 503);
    }
  };
}
