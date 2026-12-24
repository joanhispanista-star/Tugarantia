/* ============================================================================
 * TUMIPAY: LA ÚNICA PIEZA QUE HABLA CON ELLOS — 16 de diciembre de 2026
 *
 * Joan: «conecta el crm con tumipay para no tener que hacer las dispersiones
 * manualmente […] los payin que se reflejen en tumipay también se puedan
 * reflejar en el crm […] desde la app del cliente aparezca un botón de pago».
 *
 * QUÉ ATIENDE
 *   POST /tumipay            { accion: … }
 *     · del cliente, con SU sesión:   pagar · estado
 *     · de Joan, con su clave:        crm_al_dia · crm_cotejar · crm_enviar
 *   POST /tumipay/aviso      el aviso que manda TumiPay cuando algo cambia, con SU firma
 *
 * QUIÉN DECIDE QUÉ. Aquí no se decide nada de la plata: cuánto se puede cobrar,
 * si ya hay un envío para ese crédito, los topes y el PIN los decide la base
 * (base/20261216_tumipay.sql). Esta pieza traduce y pregunta.
 *
 * LO QUE NO ES OBVIO
 *
 *   1. EL AVISO SOLO DESPIERTA. La firma de TumiPay cubre el ticket y la
 *      referencia, no el estado ni el monto: un aviso viejo y bien firmado se
 *      podría repetir cambiándole el valor. Lo que se anota sale de
 *      preguntarle a TumiPay, siempre. Y sin firma buena ni siquiera despierta
 *      (24-dic-2026): queda anotado y a TumiPay no se le pregunta nada. Un pago
 *      no se pierde por eso: se confirma cuando el cliente vuelve a la app o
 *      cuando Joan abre la pestaña.
 *
 *   2. «NO SUPIMOS» NO ES «NO». Si al enviar plata se corta la conexión, puede
 *      que TumiPay la haya recibido. Ese envío queda vivo (y el crédito,
 *      ocupado) hasta saber: se pregunta por NUESTRA referencia, que va en cada
 *      envío justo para eso. Solo cuando pasan quince minutos y la lista de
 *      TumiPay dice que esa referencia no existe, se da por no enviado y se
 *      puede intentar otra vez. Nunca se reintenta solo.
 *
 *   3. LA LLAVE BRE-B SE VUELVE A MIRAR AL ENVIAR, aunque la pantalla de Joan ya
 *      la haya mostrado: si la cédula del titular no es la del cliente, no sale.
 *
 *   4. LAS LLAVES DE TUMIPAY entran por el entorno y no salen: ni en una
 *      respuesta, ni en un error, ni en el registro del servidor. Aquí no hay un
 *      solo console.log, a propósito.
 *
 *   5. Este archivo no sabe de Deno: recibe de afuera cómo se llega a la red.
 *      Por eso las pruebas lo corren entero contra un TumiPay de mentira
 *      (pruebas/tumipay-funcion.test.js) y contra la base de verdad
 *      (pruebas/tumipay-postgres.test.js).
 * ==========================================================================*/

/* La dirección de pruebas es pública (está en sus documentos). La de verdad la
   entrega TumiPay y la pega Joan en el secreto TUMIPAY_URL: sin eso, pruebas. */
const URL_DE_PRUEBAS = 'https://api-empresas.uat.topup.com.co/production';
const PAGINA = 'https://tugarantia.net/app/socio.html';

const ESPERA_BASE_MS = 12000;
const ESPERA_TUMIPAY_MS = 20000;
const LIMITE_CUERPO = 40000;
const LIMITE_AVISO = 20000;
/* Cuánto se espera antes de creerle a un «no existe» de un envío. */
const PRUDENCIA_MS = 15 * 60 * 1000;

/* Cómo llama TumiPay a cada entidad. A la izquierda, el código de la
   Superfinanciera que guarda app/bancos-colombia.js. La que no está aquí es
   porque TumiPay no la tiene en su lista: ahí se usa una llave Bre-B. */
export const BANCOS = {
  '4-130': 'NEQUI', '1-7': 'BANCOLOMBIA', '1-39': 'DAVIVIENDA', '1-1': 'BANCO_BOGOTA', '4-128': 'NU', '1-13': 'BBVA_COLOMBIA',
  '1-30': 'BANCO_CAJA_SOCIAL', '128-1': 'MOVII', '1-49': 'BANCO_AV_VILLAS', '1-52': 'BANCAMIA', '1-43': 'BANCO_AGRARIO',
  '1-58': 'BANCO_COOPERATIVO_COOPCENTRAL', '1-23': 'BANCO_DE_OCCIDENTE', '1-56': 'BANCO_FALABELLA', '1-55': 'BANCO_FINANDINA',
  '1-12': 'BANCO_GNB_SUDAMERIS', '1-60': 'BANCO_MUNDO_MUJER', '1-57': 'BANCO_PICHINCHA', '1-2': 'BANCO_POPULAR',
  '1-63': 'BANCO_SERFINANZA', '1-53': 'BANCO_W', '1-54': 'BANCOOMEVA', '4-127': 'BOLD', '4-46': 'COLTEFINANCIERA',
  '32-5': 'CONFIAR_COOPERATIVA_FINANCIERA', '32-1': 'CFA_COOPERATIVA_FINANCIERA', '32-4': 'COOTRAFA_COOPERATIVA_FINANCIERA',
  '4-118': 'BANCO_CREZCAMOS', '1-42': 'SCOTIABANK_COLPATRIA', '1-6': 'ITAU', '1-65': 'LULO_BANK', '128-2': 'POWWI', '4-124': 'RAPPIPAY'
};

/* ------------------------------------------------------------ quién llama */
export function origenPermitido(origen) {
  if (!origen) return false;
  if (origen === 'https://tugarantia.net' || origen === 'https://www.tugarantia.net') return true;
  return /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(origen);
}
export function cabeceras(origen) {
  const c = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vary': 'Origin' };
  if (origenPermitido(origen)) {
    c['Access-Control-Allow-Origin'] = origen;
    c['Access-Control-Allow-Headers'] = 'authorization, x-client-info, apikey, content-type';
    c['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    c['Access-Control-Max-Age'] = '86400';
  }
  return c;
}

/* ------------------------------------------------------------- traducciones */
const texto = x => (x === null || x === undefined) ? '' : String(x).trim();
const digitos = x => texto(x).replace(/\D/g, '');
const corto = (x, n) => texto(x).replace(/\s+/g, ' ').slice(0, n);
function numero(x) { const n = Number(x); return isFinite(n) ? n : null; }

/** El estado de TumiPay, en las cinco palabras de la base. Lo que no se conoce es «pendiente»: nunca «aprobado». */
export function estadoDe(s) {
  const e = texto(s).toUpperCase();
  if (e === 'APPROVED') return 'aprobado';
  if (e === 'EXPIRED') return 'vencido';
  if (e === 'REJECTED' || e === 'DECLINED' || e === 'CANCELED' || e === 'CANCELLED') return 'rechazado';
  return 'pendiente';
}
/** «2026-10-15 16:14:57» viene en UTC y sin decirlo. Con zona escrita, se respeta. */
export function aFecha(t) {
  const s = texto(t);
  if (!s) return null;
  const d = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s) ? s : s.replace(' ', 'T') + 'Z');
  return isNaN(d.getTime()) ? null : d.toISOString();
}
/** ¿La cédula que dice TumiPay es la del cliente? null: no la dijo, o la tapó. Nunca se adivina. */
export function coincide(deTumiPay, delCliente) {
  const b = digitos(delCliente), crudo = texto(deTumiPay);
  /* Con letras (un pasaporte, o «12XXX34»): la ficha guarda solo números, así
     que no hay cómo saberlo. Lo mira Joan. */
  if (!crudo || !b || /[*•a-z]/i.test(crudo)) return null;
  const a = digitos(crudo);
  if (a.length < 4) return null;
  return a.replace(/^0+/, '') === b.replace(/^0+/, '');
}
/** El destino que escogió el cliente, como lo pide TumiPay. null si no tiene ese banco. */
export function cuentaDe(dst) {
  const d = dst || {};
  if (d.medio === 'nequi') return { bank: 'NEQUI', account_type: 'AHORRO', account_number: digitos(d.numero) };
  if (d.medio === 'daviplata') return { bank: 'DAVIPLATA', account_type: 'AHORRO', account_number: digitos(d.numero) };
  if (d.medio === 'banco') {
    const banco = Object.prototype.hasOwnProperty.call(BANCOS, texto(d.banco_codigo)) ? BANCOS[texto(d.banco_codigo)] : null;
    if (!banco) return null;
    return { bank: banco, account_type: /corriente/i.test(texto(d.banco_tipo)) ? 'CORRIENTE' : 'AHORRO', account_number: digitos(d.numero) };
  }
  return null;
}
async function sha256(t) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}
function iguales(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/** La firma del aviso. Dos escrituras de lo mismo: PHP pone «\/» donde JavaScript pone «/», y sus ejemplos son de los dos. */
export async function firmaBuena(cuerpo, firma, token) {
  const f = texto(firma).toLowerCase();
  if (!token || !/^[0-9a-f]{64}$/.test(f) || !cuerpo) return false;
  const m = JSON.stringify({ token, ticket: cuerpo.top_ticket, reference: cuerpo.top_reference });
  return iguales(await sha256(m), f) || iguales(await sha256(m.replace(/\//g, '\\/')), f);
}

/* ------------------------------------------------------------ la atención */
/**
 * de: { fetch, entorno: { base, publica, servidor, usuario, clave, token, url }, ahora, dormir }
 * Devuelve la función que atiende cada petición.
 */
export function crearAtencion(de) {
  const E = de.entorno || {};
  const ahora = de.ahora || (() => Date.now());
  const dormir = de.dormir || (ms => new Promise(s => setTimeout(s, ms)));
  const raiz = (texto(E.url) || URL_DE_PRUEBAS).replace(/\/+$/, '');
  const faltan = [['usuario', 'TUMIPAY_USUARIO'], ['clave', 'TUMIPAY_CLAVE'], ['token', 'TUMIPAY_TOKEN_TOP']]
    .filter(x => !texto(E[x[0]])).map(x => x[1]);
  let ambiente = 'pruebas', urlMala = false;
  try {
    const u = new URL(raiz);
    urlMala = u.protocol !== 'https:';
    ambiente = /(?:^|[.-])uat(?:[.-]|$)/i.test(u.hostname) ? 'pruebas' : 'real';
  } catch (e) { urlMala = true; }
  if (urlMala) faltan.push('TUMIPAY_URL');
  const aviso = texto(E.base).replace(/\/+$/, '') + '/functions/v1/tumipay/aviso';

  /* ---------- la base ---------- */
  class NoHayBase extends Error {}
  class SinSesion extends Error {}
  async function base(funcion, argumentos, sesion) {
    const h = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (sesion) { h.apikey = E.publica; h.Authorization = 'Bearer ' + sesion; }
    else {
      h.apikey = E.servidor;
      /* Las llaves nuevas de Supabase (sb_secret_…) no son un JWT: van solo en `apikey`. */
      if (!/^sb_/.test(texto(E.servidor))) h.Authorization = 'Bearer ' + E.servidor;
    }
    let r;
    try {
      r = await de.fetch(texto(E.base).replace(/\/+$/, '') + '/rest/v1/rpc/' + funcion,
        { method: 'POST', headers: h, body: JSON.stringify(argumentos || {}), signal: AbortSignal.timeout(ESPERA_BASE_MS) });
    } catch (e) { throw new NoHayBase(funcion); }
    if (sesion && r.status === 401) throw new SinSesion();
    if (!r.ok) throw new NoHayBase(funcion + ' ' + r.status);
    try { return await r.json(); } catch (e) { throw new NoHayBase(funcion); }
  }
  let dicho = null;       // una vez por instancia: en qué ambiente están las llaves
  async function decirAmbiente() {
    if (!dicho) dicho = base('tumipay_decir_ambiente', { p_ambiente: ambiente }).catch(e => { dicho = null; throw e; });
    return dicho;
  }

  /* ---------- TumiPay ----------
     Tres respuestas posibles, y la tercera es la que importa:
       si    contestó que sí
       no    contestó que no (y por qué)
       duda  no se sabe: se cortó, tardó, contestó un 5xx o algo que no se entiende */
  async function tumi(camino, o) {
    const op = o || {};
    let r, t;
    try {
      const bytes = new TextEncoder().encode(E.usuario + ':' + E.clave);
      let s = ''; bytes.forEach(b => { s += String.fromCharCode(b); });
      r = await de.fetch(raiz + camino, {
        method: op.cuerpo ? 'POST' : 'GET',
        headers: { Authorization: 'Basic ' + btoa(s), 'Token-Top': E.token, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: op.cuerpo ? JSON.stringify(op.cuerpo) : undefined,
        signal: AbortSignal.timeout(op.espera || ESPERA_TUMIPAY_MS)
      });
      t = await r.text();
    } catch (e) { return { que: 'duda', por: 'sin respuesta' }; }
    let c = null;
    try { c = JSON.parse(t); } catch (e) { /* no es JSON */ }
    if (r.status >= 500 || r.status === 408 || r.status === 409) return { que: 'duda', por: 'contestó ' + r.status, http: r.status, cuerpo: c };
    const dijoNo = { que: 'no', http: r.status, cuerpo: c, error: corto(c && (c.error || c.code), 60), mensaje: corto(c && c.message, 200) };
    if (r.status >= 400) return dijoNo;
    if (!c || typeof c !== 'object') return { que: 'duda', por: 'no se entendió', http: r.status };
    if (c.code === '01' || c.code === 'PROCESS_COMPLETED' || c.success === true) return { que: 'si', cuerpo: c, data: c.data || {} };
    if (c.code === '00' || c.success === false || texto(c.status).toUpperCase() === 'ERROR') return dijoNo;
    return { que: 'duda', por: 'no se entendió', http: r.status, cuerpo: c };
  }
  const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const MALAS_LLAVES = /CREDENTIALS_INVALID|TOKEN_INVALID|TOKEN_NOT_FOUND|AUTHORIZATION/i;

  function deLaLista(i) {
    const doc = (i.customer && i.customer.document) || {};
    const detalle = texto(i.status_detail).toUpperCase();
    return {
      referencia: texto(i.reference_id), ticket: texto(i.transaction_id), tipo: i.transaction_type === 'PAYIN_TRANSACTION' ? 'cobro'
        : i.transaction_type === 'PAYOUT_TRANSACTION' ? 'desembolso' : '',
      estado: detalle === 'EXPIRED' ? 'vencido' : estadoDe(i.status), monto: numero(i.amount), monto_final: numero(i.final_amount),
      medio: texto(i.payment_method), nombre: corto(i.customer && i.customer.full_name, 120), documento: texto(doc.document_number),
      tipo_doc: texto(doc.document_type), creado: aFecha(i.created_at),
      ojo: /^(DISPUTE|FRAUD|IN_FAVOR_OF_CUSTOMER)$/.test(detalle) ? 'TumiPay lo tiene en disputa (' + detalle + '): pregúntales antes de contar con esa plata.' : null
    };
  }
  /** Por nuestra referencia, en su lista. La que dice de verdad «no existe»: búsqueda exacta, y vacía si no hay. */
  async function buscarEnLaLista(referencia, creado) {
    const c = Date.parse(creado) || ahora();
    const r = await tumi('/api/v1/transactions?limit=5&reference_id=' + encodeURIComponent(referencia) +
      '&from_date=' + iso(c - 3600e3) + '&to_date=' + iso(Math.max(ahora(), c) + 3600e3));
    if (r.que !== 'si' || !Array.isArray(r.data.items)) return { que: 'duda' };
    const i = r.data.items.map(deLaLista).find(x => x.referencia === referencia);
    return i ? { que: 'esta', x: i } : { que: 'no_esta' };
  }
  async function preguntar(m) {
    const r = await tumi('/api/v1/transaction/' + encodeURIComponent(m.ticket || m.referencia));
    const d = r.que === 'si' ? (Array.isArray(r.data) ? r.data[0] : r.data) : null;
    /* Que conteste por OTRA transacción no puede aprobar esta: solo vale si trae NUESTRA referencia. */
    if (d && d.status && texto(d.reference) === m.referencia) {
      return { que: 'esta', x: { estado: estadoDe(d.status), ticket: texto(d.ticket), monto: numero(d.amount), detalle: corto(d.response_message, 200) } };
    }
    return buscarEnLaLista(m.referencia, m.creado_en);
  }
  /** Le pregunta a TumiPay por un movimiento y deja en la base lo que contestó. Devuelve la fila, o null si no se supo. */
  async function revisar(m) {
    const r = await preguntar(m), edad = ahora() - Date.parse(m.creado_en);
    const c = { revisado: true };
    if (r.que === 'esta') {
      Object.assign(c, { estado: r.x.estado, ticket: r.x.ticket, monto: r.x.monto, detalle: r.x.detalle });
      if (r.x.monto_final !== undefined && r.x.monto_final !== null && r.x.estado === 'aprobado') c.monto_final = r.x.monto_final;
      /* Un cobro que dos días después sigue «pendiente» allá no lo va a pagar nadie. */
      if (m.tipo === 'cobro' && r.x.estado === 'pendiente' && edad > 48 * 3600e3) c.estado = 'vencido';
    } else if (r.que === 'no_esta' && edad > PRUDENCIA_MS && !m.ticket) {
      c.estado = 'error';
      c.detalle = m.tipo === 'desembolso' ? 'TumiPay no tiene este envío: la plata no salió. Puedes enviarlo otra vez.' : 'TumiPay no tiene este cobro.';
    }
    const b = await base('tumipay_anotar', { p_referencia: m.referencia, p_c: c });
    return r.que === 'duda' ? null : (b && b.movimiento) || null;
  }

  /* ---------- lo del cliente ---------- */
  function instruccionesDe(medio, data) {
    const i = data.payment_information || {}, enlace = /^https:\/\//i.test(texto(data.payment_url)) ? texto(data.payment_url) : null;
    if (medio === 'BREB' && texto(i.key_value)) return { llave: texto(i.key_value), enlace };
    if (medio === 'EFECTY' && texto(i.reference)) return { codigo: texto(i.reference), convenio: texto(i.convenio) || null, enlace };
    return enlace ? { enlace } : null;
  }
  async function pagar(c, sesion) {
    const r = await base('pago_iniciar', { p_credito: texto(c.credito), p_monto: Number.isSafeInteger(c.monto) ? c.monto : null, p_medio: texto(c.medio),
      p_que: texto(c.que), p_cuota: Number.isSafeInteger(c.cuota) ? c.cuota : null, p_correo: texto(c.correo) || null }, sesion);
    if (!r.ok || r.ya) return r;
    const t = r.para_tumipay;
    const noSePudo = async detalle => {
      await base('tumipay_anotar', { p_referencia: t.referencia, p_c: { estado: 'error', detalle } });
      return { ok: false, motivo: 'tumipay' };
    };
    if (r.ambiente !== ambiente) return noSePudo('La base y las llaves no están en el mismo ambiente.');
    const a = await tumi('/api/v2/payin', { cuerpo: {
      reference: t.referencia, amount: t.monto, currency: 'COP', country: 'CO', payment_method: t.medio,
      description: 'Pago de tu crédito ' + t.credito, expiration_time: r.minutos, ipn_url: aviso,
      redirect_url: PAGINA + '?pago=' + encodeURIComponent(t.referencia),
      customer_data: { legal_doc: t.documento, legal_doc_type: t.tipo_doc, phone_code: '57', phone_number: t.celular, email: t.correo, full_name: t.nombre }
    } });
    /* Sin instrucciones el cliente no puede pagar: aunque TumiPay lo haya abierto, ese cobro queda muerto y se abre otro. */
    const ins = a.que === 'si' ? instruccionesDe(t.medio, a.data) : null;
    if (!ins) return noSePudo(a.que === 'si' ? 'TumiPay no mandó cómo pagar.' : (a.mensaje || a.error || a.por || 'TumiPay no contestó.'));
    await base('tumipay_anotar', { p_referencia: t.referencia, p_c: { estado: 'pendiente', ticket: texto(a.data.ticket), instrucciones: ins,
      vence_en: aFecha((a.data.payment_information || {}).expiration_date) } });
    return base('pago_de_mi_cuenta', { p_referencia: t.referencia }, sesion);
  }
  async function estado(c, sesion) {
    const p = { p_referencia: texto(c.referencia) };
    let r = await base('pago_de_mi_cuenta', p, sesion);
    if (r.ok && r.revisar && r.ambiente === ambiente) {
      await revisar({ referencia: r.movimiento.referencia, ticket: r.ticket, creado_en: r.movimiento.creado_en, tipo: 'cobro' });
      r = await base('pago_de_mi_cuenta', p, sesion);
    }
    return r.ok ? { ok: true, movimiento: r.movimiento } : r;
  }

  /* ---------- lo de Joan ---------- */
  async function resolverLlave(llave) {
    const r = await tumi('/api/v1/breb/key/' + encodeURIComponent(texto(llave)) + '/resolve');
    if (r.que === 'duda') return { que: 'duda' };
    if (r.que === 'no') return MALAS_LLAVES.test(r.error) ? { que: 'duda' } : { que: 'no' };
    const d = r.data || {}, c = d.customer_data || {};
    if (texto(d.key_status) && texto(d.key_status).toUpperCase() !== 'ACTIVE') return { que: 'no' };
    return { que: 'si', nombre: corto(c.full_name, 120), documento: texto(c.legal_doc), tipo_doc: texto(c.legal_doc_type), banco: texto(c.bank),
      tipo_cuenta: texto(c.account_type) || 'AHORRO' };
  }
  const titularDe = t => ({ nombre: t.nombre || null, documento_fin: digitos(t.documento).slice(-4) || null, banco: t.banco || null });
  /** ¿A dónde va, y de quién es? Lo mismo para mirar antes y para enviar. */
  async function destino(dst, documento) {
    if (dst && dst.medio === 'breb') {
      const t = await resolverLlave(dst.llave);
      if (t.que === 'duda') return { ok: false, motivo: 'llave_sin_comprobar' };
      if (t.que === 'no') return { ok: false, motivo: 'llave_no_sirve' };
      const si = coincide(t.documento, documento);
      if (si === false) return { ok: false, motivo: 'otra_cedula', titular: titularDe(t) };
      return { ok: true, coincide: si, titular: titularDe(t),
        cuenta: { bank: t.banco || 'NEQUI', account_type: t.tipo_cuenta, account_number: texto(dst.llave) }, medio: 'BREB' };
    }
    const c = cuentaDe(dst);
    if (!c) return { ok: false, motivo: 'banco' };
    /* Nequi, Daviplata y los bancos no dicen de quién es la cuenta: eso lo decide Joan, y queda escrito que nadie lo cotejó. */
    return { ok: true, coincide: null, titular: null, cuenta: c, medio: 'BANK_TRANSFER' };
  }
  async function saldo() {
    const r = await tumi('/api/v1/merchant/balance');
    if (r.que === 'si') return { saldo: numero(r.data.balance) };
    return { saldo: null, problema: r.que === 'no' && MALAS_LLAVES.test(r.error) ? 'llaves' : 'sin_respuesta', detalle: r.error || r.por || '' };
  }
  async function traerLista(dias) {
    /* Hasta diez minutos DESPUÉS de ahora: pedida «hasta este segundo», la lista no trae lo que se pagó en este segundo, ni
       lo de un reloj de ellos que vaya adelantado. Lo permiten (solo piden que la ventana no pase de 90 días). */
    const hasta = ahora() + 600e3, desde = ahora() - Math.min(Math.max(Math.round(Number(dias)) || 7, 1), 89) * 86400e3;
    const fijo = '/api/v1/transactions?limit=500&order=DESC&from_date=' + iso(desde) + '&to_date=' + iso(hasta);
    let cursor = '', cuantos = 0;
    for (let pagina = 0; pagina < 8; pagina++) {
      const r = await tumi(fijo + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
      if (r.que !== 'si' || !Array.isArray(r.data.items)) return { cuantos, completa: false };
      const items = r.data.items.map(deLaLista).filter(i => i.tipo && i.ticket && i.referencia);
      if (items.length) await base('tumipay_importar', { p_ambiente: ambiente, p_items: items });
      cuantos += items.length;
      cursor = texto(r.data.next_cursor);
      if (!r.data.has_next || !cursor) return { cuantos, completa: true };
    }
    return { cuantos, completa: false };
  }
  async function alDia(c) {
    /* El saldo va primero porque dice, de una vez, si las llaves sirven y si TumiPay contesta. Si no, no se insiste. */
    const s = await saldo();
    if (s.problema) return { ok: true, saldo: null, problema: s.problema, detalle: s.detalle };
    const cola = await base('tumipay_por_revisar', { p_ambiente: ambiente, p_limite: 12 });
    const pendientes = Array.isArray(cola) ? cola.slice() : [];
    let revisados = 0, sinSaber = 0;
    await Promise.all([1, 2, 3, 4].map(async () => {
      while (pendientes.length) { const m = pendientes.shift(); if (await revisar(m)) revisados++; else sinSaber++; }
    }));
    const lista = await traerLista(c.dias);
    return { ok: true, saldo: s.saldo, problema: null, revisados, sin_saber: sinSaber, lista };
  }
  async function cotejar(c) {
    const r = await destino(c.destino, c.documento);
    return { ok: r.ok, motivo: r.motivo, coincide: r.coincide === undefined ? null : r.coincide, titular: r.titular || null };
  }
  async function enviar(c) {
    const d = c.datos || {};
    const a = await destino(d.destino, d.documento);
    if (!a.ok) return a;
    if (a.coincide !== true && c.sin_cotejar !== true) return { ok: false, motivo: 'sin_cotejar', titular: a.titular };
    const r = await base('tumipay_envio_abrir', { p_clave: c.clave, p_pin: texto(c.pin), p_ambiente: ambiente, p_datos: d });
    if (!r.ok) return r;
    const m = r.movimiento;
    const titular = a.coincide === true ? a.titular : Object.assign({}, a.titular, { sin_cotejar: true });
    /* YA HABÍA UNO: no se manda nada. Se pregunta en qué va ese. */
    if (r.ya) return { ok: true, ya: true, movimiento: (m.estado === 'aprobado' ? null : await revisar(m)) || m };

    const p = await tumi('/api/v1/payout', { cuerpo: {
      payment_method: a.medio, reference: m.referencia, amount: m.monto, currency: 'COP', country: 'CO', ipn_url: aviso,
      description: 'Crédito ' + m.credito,
      customer_data: Object.assign({ legal_doc: m.documento, legal_doc_type: m.tipo_doc, phone_code: '57', phone_number: m.celular, email: m.correo,
        full_name: m.nombre }, a.cuenta)
    } });
    let cambios;
    if (p.que === 'si') cambios = { estado: 'pendiente', ticket: texto(p.data.ticket), titular };
    else if (p.que === 'no') {
      /* Dijo que no. Antes de soltar el crédito se mira que de verdad no quedó nada allá. */
      const b = await buscarEnLaLista(m.referencia, m.creado_en);
      cambios = b.que === 'esta' ? { estado: b.x.estado, ticket: b.x.ticket, monto: b.x.monto, titular }
        : { estado: 'rechazado', titular, detalle: p.mensaje || p.error || 'TumiPay no lo aceptó.' };
    } else cambios = { estado: 'pendiente', titular,
      detalle: 'No supimos si TumiPay lo recibió (' + p.por + '). No lo envíes por otro lado: se lo estamos preguntando.' };
    const g = await base('tumipay_anotar', { p_referencia: m.referencia, p_c: cambios });
    return { ok: cambios.estado !== 'rechazado', motivo: cambios.estado === 'rechazado' ? 'rechazado' : undefined, duda: p.que === 'duda', movimiento: g.movimiento };
  }

  /* ---------- el aviso de TumiPay ---------- */
  async function atenderAviso(req) {
    const t = await req.text();
    if (t.length > LIMITE_AVISO) return 413;
    let c; try { c = JSON.parse(t); } catch (e) { return 400; }
    if (!c || typeof c !== 'object' || Array.isArray(c)) return 400;
    const buena = await firmaBuena(c, req.headers.get('x-trx-signature'), E.token);
    const r = await base('tumipay_guardar_aviso', { p_cuerpo: c, p_firma_ok: buena });
    if (!buena) return 401;
    if (r.revisar && r.ambiente === ambiente) {
      let m = await revisar(r);
      /* El aviso suele ganarle a su propia consulta por un segundo. */
      if (estadoDe(c.top_status) === 'aprobado' && (!m || m.estado === 'pendiente' || m.estado === 'creado')) {
        await dormir(2000);
        m = await revisar(r);
      }
      /* Sin respuesta de la consulta se contesta mal a propósito: TumiPay vuelve a avisar hasta tres veces. */
      if (!m) return 503;
    } else if (!r.conocido && estadoDe(c.top_status) === 'aprobado') {
      /* Un cobro que no salió de la app: un enlace que Joan hizo en la página de TumiPay. Se trae con la lista del día. */
      await traerLista(1);
    }
    return 200;
  }

  /* ---------- la puerta ---------- */
  return async function atender(req) {
    const origen = req.headers.get('origin');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras(origen) });
    const contestar = (cuerpo, estadoHttp) => new Response(JSON.stringify(cuerpo), { status: estadoHttp || 200, headers: cabeceras(origen) });
    if (req.method !== 'POST') return contestar({ ok: false, motivo: 'metodo' }, 405);
    try {
      if (/\/aviso\/?$/.test(new URL(req.url).pathname)) {
        if (faltan.length) return contestar({ ok: false }, 503);
        await decirAmbiente();
        const e = await atenderAviso(req);
        return contestar({ ok: e === 200 }, e);
      }
      const crudo = await req.text();
      if (crudo.length > LIMITE_CUERPO) return contestar({ ok: false, motivo: 'datos' }, 413);
      let c; try { c = JSON.parse(crudo); } catch (e) { c = null; }
      if (!c || typeof c !== 'object') return contestar({ ok: false, motivo: 'datos' }, 400);

      if (c.accion === 'pagar' || c.accion === 'estado') {
        const sesion = (/^Bearer\s+(\S+)$/i.exec(texto(req.headers.get('authorization'))) || [])[1];
        if (!sesion) return contestar({ ok: false, motivo: 'sin_sesion' }, 401);
        if (faltan.length) return contestar({ ok: false, motivo: 'tumipay' });
        await decirAmbiente();
        return contestar(await (c.accion === 'pagar' ? pagar : estado)(c, sesion));
      }
      const DE_JOAN = { crm_al_dia: alDia, crm_cotejar: cotejar, crm_enviar: enviar };
      if (Object.prototype.hasOwnProperty.call(DE_JOAN, texto(c.accion))) {
        /* La clave, lo primero: sin ella no se sabe ni qué llaves faltan. */
        if (!(await base('tumipay_clave', { p_clave: texto(c.clave) })).ok) return contestar({ ok: false, motivo: 'clave' });
        if (faltan.length) return contestar({ ok: false, motivo: 'sin_llaves', faltan });
        await decirAmbiente();
        return contestar(Object.assign({ ambiente }, await DE_JOAN[c.accion](c)));
      }
      return contestar({ ok: false, motivo: 'accion' }, 400);
    } catch (e) {
      if (e instanceof SinSesion) return contestar({ ok: false, motivo: 'sin_sesion' }, 401);
      return contestar({ ok: false, motivo: 'base' }, 503);
    }
  };
}
