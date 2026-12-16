'use strict';
/* ============================================================================
 * UN TUMIPAY DE MENTIRA — 16 de diciembre de 2026
 *
 * Contesta como dicen los documentos de TumiPay (leídos el 16-dic-2026), para
 * probar la función del servidor sin red, sin llaves y sin un peso. Lo usan
 * pruebas/tumipay-funcion.test.js y pruebas/tumipay-postgres.test.js.
 *
 * Es más malo que el de verdad, a propósito:
 *   · ACEPTA DOS VECES LA MISMA REFERENCIA. No sabemos si el de verdad la
 *     rechaza; si la función la mandara dos veces, aquí se verían dos envíos.
 *   · Puede perder la respuesta DESPUÉS de recibir el envío (`corta_despues`),
 *     que es como se paga dos veces sin querer.
 *
 * Las fallas se piden antes y se gastan una por una:
 *   t.fallar(/payout/, 'corta_despues')
 *   corta          no llega nada allá
 *   corta_despues  llegó y se procesó, pero la respuesta se perdió
 *   500 · html     contesta un 500 · contesta una página en vez de datos
 * ==========================================================================*/

const URL_PRUEBAS = 'https://api-empresas.uat.topup.com.co/production';
const USUARIO = 'usuario-de-mentira', CLAVE_API = 'clave/de+mentira=9', TOKEN = 'token/de/mentira+123';

function tumipayDeMentira(op) {
  const o = op || {};
  const reloj = o.ahora || (() => Date.now());
  const tx = [];                // todas las transacciones, en orden
  const pedidos = [];           // todo lo que le llegó: {metodo, camino, cuerpo}
  const fallas = [];
  let n = 0;
  const llaves = Object.assign({
    '@anita123': { full_name: 'Ana De Mentira', legal_doc_type: 'CC', legal_doc: '52000111', bank: 'NEQUI', account_type: 'AHORRO' },
    '@deotro99': { full_name: 'Otra Persona', legal_doc_type: 'CC', legal_doc: '79999888', bank: 'BANCOLOMBIA', account_type: 'AHORRO' },
    '@tapada77': { full_name: 'An*** De M***', legal_doc_type: 'CC', legal_doc: '52***111', bank: 'NU', account_type: 'AHORRO' },
    '@inactiva': { full_name: 'Ana De Mentira', legal_doc_type: 'CC', legal_doc: '52000111', bank: 'NEQUI', account_type: 'AHORRO', estado: 'SUSPENDED' }
  }, o.llaves || {});
  const fecha = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const responder = (estado, cuerpo) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status: estado });
  const no = (estado, error, message) => responder(estado, { code: '00', status: 'ERROR', error, message });
  const buscar = x => tx.find(t => t.ticket === x) || tx.find(t => t.reference === x);

  async function atender(url, op2) {
    const u = new URL(url), camino = u.pathname.replace(/^\/production/, ''), h = new Headers(op2.headers);
    const cuerpo = op2.body ? JSON.parse(op2.body) : null;
    pedidos.push({ metodo: op2.method, camino, consulta: u.search, cuerpo });
    if (h.get('authorization') !== 'Basic ' + Buffer.from(USUARIO + ':' + CLAVE_API).toString('base64')) return no(401, 'CREDENTIALS_INVALID', 'El usuario y/o password no son correctos');
    if (h.get('token-top') !== TOKEN) return no(401, 'TOKEN_INVALID', 'El token no es válido');

    if (camino === '/api/v1/merchant/balance') return responder(200, { code: '01', status: 'SUCCESS', message: '', data: { currency: 'COP', balance: o.saldo === undefined ? 5000000.4 : o.saldo } });

    const llave = /^\/api\/v1\/breb\/key\/([^/]+)\/resolve$/.exec(camino);
    if (llave) {
      const d = llaves[decodeURIComponent(llave[1])];
      if (!d) return no(422, 'VALIDATION_ERROR', 'La llave no existe');
      const c = Object.assign({}, d, { account_number: decodeURIComponent(llave[1]) }); delete c.estado;
      return responder(200, { success: true, data: { key_status: d.estado || 'ACTIVE', key_type: 'ALPHANUMERIC', customer_data: c } });
    }
    const guardar = tipo => {
      const c = cuerpo.customer_data;
      const t = { ticket: 'TK' + (++n), reference: cuerpo.reference, amount: cuerpo.amount, tipo, metodo: cuerpo.payment_method, status: 'PENDING', detalle: 'PROCESSING',
        creado: reloj(), customer: c, final_amount: tipo === 'PAYIN_TRANSACTION' ? cuerpo.amount - 1500 : cuerpo.amount + 2000 };
      tx.push(t); return t;
    };
    if (camino === '/api/v2/payin' && op2.method === 'POST') {
      if (!/^(BREB|PSE|EFECTY|CARD)$/.test(cuerpo.payment_method)) return no(422, 'VALIDATION_ERROR', 'The payment method is invalid.');
      const t = guardar('PAYIN_TRANSACTION'), vence = fecha(reloj() + (cuerpo.expiration_time || 720) * 60000);
      t.llave = '@TUMI' + String(1000000000000 + n);
      return responder(200, { code: '01', status: 'SUCCESS', message: 'Operacion exitosa', data: { ticket: t.ticket, date: fecha(reloj()),
        payment_url: 'https://link.uat.topup.com.co/pago?s=' + t.ticket,
        payment_information: cuerpo.payment_method === 'BREB' ? { key_value: t.llave, expiration_date: vence }
          : cuerpo.payment_method === 'EFECTY' ? { reference: '990' + n, convenio: '112806', expiration_date: vence } : undefined,
        transaction: { reference: t.reference, amount: t.amount, currency: 'COP', payment_method: t.metodo } } });
    }
    if (camino === '/api/v1/payout' && op2.method === 'POST') {
      const c = cuerpo.customer_data || {};
      const faltan = ['reference', 'amount', 'currency', 'country', 'ipn_url', 'payment_method'].filter(k => !cuerpo[k])
        .concat(['legal_doc', 'legal_doc_type', 'phone_code', 'phone_number', 'email', 'full_name', 'bank', 'account_number', 'account_type'].filter(k => !c[k]));
      if (faltan.length) return no(422, 'VALIDATION_ERROR', 'Falta ' + faltan.join(', '));
      if (c.account_number === '3000000000') return no(422, 'VALIDATION_ERROR', 'La cuenta no existe');
      const t = guardar('PAYOUT_TRANSACTION');
      return responder(200, { code: '01', status: 'SUCCESS', message: 'Operacion exitosa', data: { ticket: t.ticket, date: fecha(reloj()), transaction: { reference: t.reference, amount: t.amount } } });
    }
    const una = /^\/api\/v1\/transaction\/([^/]+)$/.exec(camino);
    if (una) {
      if (o.contestaPorOtra) { const x = o.contestaPorOtra; return responder(200, { code: '01', status: 'SUCCESS', data: x }); }
      const t = buscar(decodeURIComponent(una[1]));
      if (!t) return no(404, 'NOT_FOUND', 'Transacción no encontrada');
      return responder(200, { code: '01', status: 'SUCCESS', data: { ticket: t.ticket, reference: t.reference, amount: t.amount, currency: 'COP', status: t.status, response_message: t.mensaje || '', date: fecha(t.creado) } });
    }
    if (camino === '/api/v1/transactions') {
      const q = u.searchParams, de = Date.parse(q.get('from_date')), a = Date.parse(q.get('to_date'));
      if (!/Z$/.test(q.get('from_date') || '') || !/Z$/.test(q.get('to_date') || '') || /\.\d/.test(q.get('from_date')) || a < de || a - de > 90 * 86400e3) {
        return responder(400, { code: 'VALIDATION_ERROR', status: 'ERROR', message: 'fechas' });
      }
      let l = tx.filter(t => t.creado >= de && t.creado <= a).reverse();
      if (q.get('reference_id')) l = l.filter(t => t.reference === q.get('reference_id'));
      const desde = Number(q.get('cursor') || 0), cuantas = o.porPagina || Number(q.get('limit') || 20);
      const items = l.slice(desde, desde + cuantas).map(t => ({ transaction_id: t.ticket, reference_id: t.reference, transaction_type: t.tipo, status: t.status,
        status_detail: t.detalle, payment_method: t.metodo === 'EFECTY' ? 'CASH' : t.metodo, country: 'CO', currency: 'COP', amount: t.amount, final_amount: t.final_amount,
        customer: { full_name: t.customer && t.customer.full_name, document: { document_type: t.customer && t.customer.legal_doc_type, document_number: t.customer && t.customer.legal_doc }, bank_name: null },
        created_at: new Date(t.creado).toISOString().slice(0, 19) + 'Z' }));
      const mas = desde + cuantas < l.length;
      return responder(200, { code: 'PROCESS_COMPLETED', status: 'SUCCESS', message: 'ok', data: { items, limit: cuantas, has_next: mas, next_cursor: mas ? String(desde + cuantas) : null } });
    }
    return no(404, 'NOT_FOUND', 'no hay ' + camino);
  }

  async function red(url, op2) {
    const i = fallas.findIndex(f => f.donde.test(url));
    const f = i >= 0 ? fallas.splice(i, 1)[0] : null;
    if (f && f.que === 'corta') throw new Error('ECONNRESET');
    if (f && f.que === '500') return responder(500, { message: 'Server Error' });
    if (f && f.que === 'html') return responder(200, '<html>mantenimiento</html>');
    const r = await atender(url, op2);
    if (f && f.que === 'corta_despues') throw new Error('ETIMEDOUT');
    return r;
  }
  /* Lo que pasa allá afuera: alguien pagó, el banco rechazó, venció. */
  const pasar = (ref, estado, mas) => {
    const t = buscar(ref);
    if (!t) throw new Error('no hay transacción ' + ref);
    Object.assign(t, { status: estado === 'EXPIRED' ? 'REJECTED' : estado, detalle: estado }, mas || {});
    return t;
  };
  const deAfuera = x => { const t = Object.assign({ ticket: 'TK' + (++n), tipo: 'PAYIN_TRANSACTION', metodo: 'PSE', status: 'APPROVED', detalle: 'APPROVED', creado: reloj(), final_amount: x.amount - 1500 }, x); tx.push(t); return t; };
  const crypto = require('node:crypto');
  /* El aviso, firmado como firma el de verdad. */
  const aviso = (ref, cambios, mal) => {
    const t = buscar(ref) || {};
    const cuerpo = Object.assign({ top_status: t.status, top_ticket: t.ticket, top_reference: t.reference, top_amount: t.amount, top_currency: 'COP', top_payment_method: t.metodo,
      top_user: { full_name: 'x' } }, cambios || {});
    const m = JSON.stringify({ token: mal === 'otro_token' ? 'otro' : TOKEN, ticket: cuerpo.top_ticket, reference: cuerpo.top_reference });
    const firma = crypto.createHash('sha256').update(mal === 'php' ? m.replace(/\//g, '\\/') : m).digest('hex');
    return { cuerpo, firma: mal === 'sin_firma' ? '' : firma };
  };
  return { red, tx, pedidos, pasar, aviso, deAfuera, fallar: (donde, que) => fallas.push({ donde, que }), envios: () => tx.filter(t => t.tipo === 'PAYOUT_TRANSACTION'), op: o };
}

module.exports = { tumipayDeMentira, URL_PRUEBAS, USUARIO, CLAVE_API, TOKEN };
