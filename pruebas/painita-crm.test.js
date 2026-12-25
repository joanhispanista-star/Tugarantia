/* ============================================================================
 * 💎 CARTERA PAINITA EN EL CRM — 22 de diciembre de 2026
 *
 *   node --test pruebas/painita-crm.test.js
 *
 * Arranca crm.html de verdad (banco-panel.js) contra una nube de mentira que
 * contesta con la misma forma de base/20261222_cartera_painita.sql y de la función
 * supabase/functions/painita-foto, que tienen sus propias pruebas. (Que la nube de
 * mentira y la de verdad cuenten igual lo mide pruebas/painita-postgres.test.js.)
 * Aquí se vigila lo que hace la PANTALLA:
 *
 *   · que las cuentas den: quién debe, cuánto falta, desde cuándo, y el tope;
 *   · que la cédula, la dirección y las fotos se pidan de a UNA persona, y que nada
 *     de Painita quede guardado en el computador ni en el celular;
 *   · que un nombre con código adentro se pinte como texto;
 *   · que una llamada no se anote dos veces, y que sin internet no se pierda lo escrito;
 *   · que traer la cartera muestre antes y después, y solo guarde con el sí de Joan;
 *   · que la cartera, los cupos y el tablero de Tu Garantía den lo mismo con y sin esto.
 *
 * Toda la gente es inventada (los celulares empiezan por 399, que no es de nadie).
 * Nada sale a internet.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');
const RAIZ = path.join(__dirname, '..');
const LEER = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const PIEZA = path.join(RAIZ, 'panel', 'cartera-painita.js');
const CP = fs.existsSync(PIEZA) ? require(PIEZA) : {};
const R = require(path.join(RAIZ, 'panel', 'crm-remoto.js'));

const HOY = '2026-12-29', AHORA = HOY + 'T10:30:00-05:00';      // un martes, en horario
const TASA = 0.2927;
const CLAVE = 'clave-de-prueba-bien-larga';
const copia = x => JSON.parse(JSON.stringify(x));
const cel = n => '399' + String(n).padStart(7, '0');
const conEspacios = c => c.replace(/^(\d{3})(\d{3})/, '$1 $2 ');
const visible = h => String(h || '').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/* Lo que haría un toque: el código de cada onclick, onchange y oninput. */
const acciones = h => [...String(h || '').matchAll(/\bon(?:click|change|input)="([^"]*)"/g)].map(m => m[1].replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'));

/* ------------------------------------------------------------- la gente */
const persona = (id, nombre, cc4, desde, o) => Object.assign({ id, nombre, celular: cel(id + 10), cc4, desde, bloqueado: false, fotos: 0 }, o);
const credito = (codigo, cliente, estado, prestado, abonado, dio, vencia, o) =>
  Object.assign({ codigo, cliente, estado, prestado, abonado, desembolsado_en: dio, debia_pagar_en: vencia, debe: false, por_confirmar: false }, o);
const DEBE = { debe: true }, DUDA = { por_confirmar: true };
function painita() {
  return {
    ok: true, ahora: '2026-12-29T15:30:00Z',
    lote: { corte: '2026-12-28', guardado_en: '2026-12-28T23:40:00Z', cuenta: {}, panel: 'https://panel.ejemplo.com/entrar' },
    clientes: [
      persona(1, 'Hernán Quiroga Peña', '7310', '2025-10-11', { fotos: 3 }),
      persona(2, 'Yuliana Castaño Ruiz', '2291', '2025-11-10'),
      persona(3, 'Rodrigo Lemus Achury', '8854', '2025-09-20'),
      persona(4, 'Diana Ospina Rengifo', '5127', '2025-10-11', { fotos: 1 }),
      persona(5, 'Karen Barrios Lozada', '1904', '2025-12-30', { bloqueado: true }),
      persona(6, 'Jhon Salcedo Murcia', '3382', '2025-10-28'),
      persona(7, 'Camilo Rozo Quintero', null, '2025-12-01'),
      persona(8, 'Wilson Montaño Ibarra', '6648', '2025-10-20'),
      persona(9, 'Gloria Arce Bermúdez', '9273', '2025-11-02'),
      persona(10, 'Mariela Vergara Tovar', '7045', '2025-10-05'),
      persona(11, null, null, '2026-03-04'),
      persona(12, 'José Ñúñez Ávila', '0412', '2026-02-02')],
    creditos: [
      credito('S101', 1, 'Pagado', 300000, 0, '2025-10-15', '2025-11-14', { pago: false }),
      credito('S712', 1, 'Desembolsado', 1500000, 0, '2025-11-28', '2025-12-28', DEBE),
      credito('S655', 2, 'Desembolsado', 1200000, 0, '2025-11-14', '2025-12-14', DEBE),
      credito('S201', 3, 'Pagado', 200000, 0, '2025-09-21', '2025-10-06', { pago: false }),
      credito('S202', 3, 'Pagado', 300000, 0, '2025-10-08', '2025-11-01', { pago: true }),
      credito('S590', 3, 'Aprobado', 800000, 0, '2025-11-03', '2025-12-03', DEBE),
      credito('S801', 4, 'Desembolsado', 600000, 300000, '2025-12-09', '2026-01-08', DEBE),
      credito('S869', 5, 'Desembolsado', 400000, 0, '2026-01-15', '2026-02-14', DEBE),
      credito('S507', 6, 'Desembolsado', 300000, 0, null, null, DEBE),
      credito('S990', 7, 'Desembolsado', null, 0, null, null, DUDA),
      credito('S433', 8, 'Desembolsado', 500000, 0, '2025-10-24', '2025-11-23', DUDA),
      credito('S455', 9, 'Pagado', 200000, 0, '2025-10-20', '2025-11-19', { pago: true }),
      credito('S301', 10, 'Pagado', 250000, 0, '2025-10-06', '2025-11-05', { pago: false }),
      credito('S942', 10, 'Desembolsado', 250000, 0, '2026-02-20', '2026-03-22', DUDA),
      credito('S77', 12, 'En espera', null, 0, null, null)],
    contactos: [
      { id: 1, cliente: 4, credito: 'S801', cuando: '2026-12-18T17:20:00Z', medio: 'sms', resultado: 'enviado', promete_el: null, monto: null, nota: 'Oferta de Navidad', origen: 'lote' },
      { id: 2, cliente: 5, credito: 'S869', cuando: '2026-12-18T17:20:00Z', medio: 'sms', resultado: 'rechazado', promete_el: null, monto: null, nota: 'Está en la lista de no molestar', origen: 'lote' },
      { id: 3, cliente: 4, credito: 'S801', cuando: '2026-12-18T20:19:00Z', medio: 'sms', resultado: 'enviado', promete_el: null, monto: null, nota: 'Recordatorio de mora', origen: 'lote' }]
  };
}
const FICHAS = {
  1: { id: 1, nombre: 'Hernán Quiroga Peña', celular: cel(11), cedula: '79107310', correo: 'hernan@ejemplo.com', desde: '2025-10-11', bloqueado: false,
    datos: { ciudad: 'Soacha', direccion: 'Calle Inventada 12 # 3-45', banco: 'Banco Inventado', tipo_de_cuenta: 'Ahorros', numero_de_cuenta: '000111222333', nacio_el: '1990-04-02', dato_que_nadie_previo: 'Azul' },
    referencias: [{ nombre: 'Rosa Inventada', parentesco: 'Hermana', celular: cel(91) }],
    creditos: [{ codigo: 'S712', datos: { acepto: 'Sí', 'pidió': 1500000, valor_en_painita: 400000, 'plazo_en_días': 30 } }], fotos: [{ id: 101, tipo: 'frente' }, { id: 102, tipo: 'atras' }, { id: 103, tipo: 'selfie' }] },
  4: { id: 4, nombre: 'Diana Ospina Rengifo', celular: cel(14), cedula: '52305127', correo: 'diana@ejemplo.com', desde: '2025-10-11', bloqueado: false, datos: { ciudad: 'Cali' }, referencias: [], creditos: [], fotos: [{ id: 104, tipo: 'frente' }] },
  11: { id: 11, nombre: null, celular: cel(21), cedula: null, correo: null, desde: '2026-03-04', bloqueado: false, datos: {}, referencias: [], creditos: [], fotos: [] }
};

/* ---------------------------------------------------------- la nube de mentira */
function nube(o) {
  const N = { base: o.base || painita(), fichas: copia(FICHAS), clave: CLAVE, pedidos: [], antes: {}, fotos: {}, siguiente: 500 };
  const contesta = (estado, cuerpo) => { const t = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo); return { ok: estado < 400, status: estado, text: async () => t, json: async () => JSON.parse(t), blob: async () => ({ bytes: t, type: N.tipoDeFoto || 'image/jpeg' }) }; };
  const hace = {
    cartera: () => copia(N.base),
    ficha: c => N.fichas[c.p_cliente] ? { ok: true, ficha: copia(N.fichas[c.p_cliente]) } : { ok: false, motivo: 'no_esta' },
    anotar: c => { const x = Object.assign({ credito: null, resultado: null, promete_el: null, monto: null, nota: null }, c.p_nota);
      if (x.resultado === 'promesa' && !(x.promete_el >= HOY)) return { ok: false, motivo: 'fecha' };
      const fila = { id: N.siguiente++, cliente: c.p_cliente, credito: x.credito, cuando: '2026-12-29T15:30:00Z', medio: x.medio, resultado: x.resultado, promete_el: x.promete_el, monto: x.monto, nota: x.nota, origen: 'crm' };
      N.base.contactos.push(fila); return { ok: true, contacto: copia(fila) }; },
    borrar_nota: c => { const i = N.base.contactos.findIndex(x => x.id === c.p_id && x.origen === 'crm'); if (i < 0) return { ok: false, motivo: 'no_esta' }; N.base.contactos.splice(i, 1); return { ok: true }; },
    lote: c => { const antes = { clientes: 12, con_cedula: 0, con_fotos: 2, creditos: 15, deben: 6, prestado: 4800000, abonado: 300000, falta: 4500000, por_confirmar: 3, pagaron_y_no_deben: 2, sms: 3 };
      return { ok: true, guardado: c.p_guardar, antes, despues: Object.assign({}, antes, { clientes: 13, con_cedula: 9, deben: 5, falta: 3000000 }), no_vinieron: { clientes: 2, creditos: 0 } }; }
  };
  N.pedir = (nombre, cuerpo, conClave) => {
    N.pedidos.push({ nombre, cuerpo, conClave });
    const falla = N.antes[nombre] && N.antes[nombre](cuerpo);
    if (falla) return falla;
    if (conClave && cuerpo.p_clave !== N.clave) return { ok: false, motivo: 'clave' };
    return hace[nombre](cuerpo);
  };
  N.red = async (url, cfg) => {
    const cuerpo = cfg && cfg.body ? JSON.parse(cfg.body) : {}, f = /\/rpc\/painita_(\w+)$/.exec(url);
    if (/\/functions\/v1\/painita-foto$/.test(url)) {
      N.pedidos.push({ nombre: 'foto', cuerpo, cfg, url });
      const falla = N.antes.foto && await N.antes.foto(cuerpo, cfg);
      if (falla === 'red') throw new TypeError('Failed to fetch');
      if (falla) return contesta(falla.estado, falla.cuerpo || {});
      if (cuerpo.accion === 'subir') { N.fotos[cuerpo.celular + '-' + cuerpo.tipo] = cuerpo.imagen; return contesta(200, { ok: true }); }
      return contesta(200, 'bytes-de-' + cuerpo.foto);
    }
    if (!f) return contesta(200, '[]');
    const r = N.pedir(f[1], cuerpo, true);
    if (r === 'red') throw new TypeError('Failed to fetch');
    if (r === 404) return contesta(404, '{"message":"no existe"}');
    return contesta(200, r);
  };
  N.cuantos = n => N.pedidos.filter(p => p.nombre === n).length;
  N.ultimo = n => (N.pedidos.filter(p => p.nombre === n).pop() || {}).cuerpo;
  return N;
}

/* Lo que queda pintado de la foto n: lo que contestó la nube, como imagen. */
const FOTO_DE = n => 'data:image/jpeg;base64,' + Buffer.from('bytes-de-' + n).toString('base64');

/* ------------------------------------------------------- el CRM abierto */
const SOCIO = { id: 'C1', numero: 1, nombre: 'Carlos Rincón', telefono: '3112457788', cedula: '1010101010', gestiones: [] };
const PRESTAMO = { id: 'P1', numero: 1, socioId: 'C1', socioNombre: 'Carlos Rincón', telefono: '3112457788', capital: 200000, costoPct: 20, fechaDesembolso: '2026-12-16', cicloActual: '2026-12-30',
  prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, fechaCreacion: '2026-12-16T15:00:00.000Z' };
async function abrir(o) {
  o = o || {};
  const N = nube(o), P = abrirPanel({ ahora: o.ahora || AHORA, red: N.red, sinPainita: o.sinPainita, sinTumipay: true });
  P.cargarCartera(copia({ socios: [SOCIO], prestamos: [PRESTAMO], config: { negocio: 'Tu Garantía' } }));
  if (!o.sinNube && !o.celular) P.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: o.clave || CLAVE });
  const T = { P, N, abierto: false, preguntas: [], dice: true };
  P.ev('1');
  P.elems.modal.classList = { add() { T.abierto = true; }, remove() { T.abierto = false; }, contains: () => T.abierto, toggle() {} };
  P.ctx.confirm = t => { T.preguntas.push(String(t)); return T.dice; };
  if (o.celular) {
    P.ctx.CrmRemoto = { activo: () => true, paraCargar: () => copia({ socios: [SOCIO], prestamos: [PRESTAMO] }), alGuardar: () => false, puertaDeCorreo: () => false, pintarPuerta: () => false };
    T.token = 'sesion-1';
    P.ctx.NubeTuGarantia = Object.assign({}, P.ctx.NubeTuGarantia, {
      config: () => ({ url: 'https://prueba.supabase.co', anon: 'llave-anon' }), sesion: () => ({ access_token: T.token }),
      refrescar: async () => { T.token = 'sesion-2'; return { access_token: T.token }; },
      rpc: async (fn, cuerpo) => { const m = /^panel_painita_(\w+)$/.exec(fn); if (!m) return []; const r = N.pedir(m[1], cuerpo, false);
        if (r === 'red') throw { motivo: 'Sin señal.', sin_red: true }; if (r === 404) throw { motivo: 'Tu base todavía no tiene «' + fn + '».', estado: 404 }; if (r === 401) throw { motivo: 'Se venció la sesión.', estado: 401 }; return r; }
    });
  }
  Object.assign(T, {
    ev: c => P.ev(c), pt: P.ctx.CarteraPainita,
    de: id => P.ev('document.getElementById(' + JSON.stringify(id) + ')'),
    h: id => String(T.de(id).innerHTML || ''), ve: id => visible(T.h(id)),
    poner: (id, v) => { T.de(id).value = v; },
    pestana: () => ['ptCuerpo', 'ptAvisos', 'ptKpis', 'ptFiltros', 'ptDeQue', 'ptLista'].map(T.h).join('\n'),
    ficha: () => ['mBody', 'ptDebe', 'ptAnota', 'ptHistoria', 'ptContactos', 'ptDatos', 'ptFotos'].map(T.h).join('\n'),
    /* Un toque de verdad: el código del botón que dice eso, corrido en la página. */
    toca: async (html, dice) => {
      const b = [...html.matchAll(/<(button|a|label)\b([^>]*)>([\s\S]*?)<\/\1>/g)].find(m => dice.test(visible(m[3])) && /onclick="/.test(m[2]));
      assert.ok(b, 'no hay un botón que diga ' + dice + ' en: ' + visible(html).slice(0, 300));
      P.ev(acciones('<x ' + b[2] + '>')[0]); await asentar(12);
    },
    abrirFicha: async id => { P.ev('ptFicha(' + id + ')'); await asentar(12); },
    filas: () => [...T.h('ptLista').matchAll(/<tr[^>]*onclick="ptFicha\((\d+)\)"/g)].map(m => Number(m[1])),
    avisos: () => P.ctx._avisos || []
  });
  if (o.celular) P.ev('abrirSoloMirar()');
  else if (!o.sinEntrar) { P.ev('document.getElementById("pinInput").value = (DB.config.pin = "482915")'); P.ev('entrar()'); }
  await asentar(20);
  if (T.pt) T.pt.esperar = () => Promise.resolve();
  if (!o.sinAbrir) { P.ev("irA('painita')"); await asentar(20); }
  return T;
}

/* ============================================================================
 * 1. LAS CUENTAS (sin pantalla)
 * ========================================================================== */
describe('las cuentas', () => {
  const con = (cambio, hoy, tasa) => { const b = painita(); if (cambio) cambio(b); return CP.cuentas(b, hoy || HOY, tasa === undefined ? TASA : tasa); };
  const nota = (b, o) => b.contactos.push(Object.assign({ id: 900 + b.contactos.length, cliente: 1, credito: null, cuando: '2026-12-29T12:00:00Z', medio: 'llamada', resultado: 'contesto', promete_el: null, monto: null, nota: null, origen: 'crm' }, o));

  test('quién debe, cuánto le prestaron, cuánto abonó, cuánto falta y hace cuántos días venció', () => {
    const c = con(), h = c.porId[1], d = c.porId[4];
    assert.deepEqual([h.prestado, h.abonado, h.falta, h.dias, h.pagados], [1500000, 0, 1500000, 366, 1]);
    assert.deepEqual([d.prestado, d.abonado, d.falta, d.dias, d.pagados], [600000, 300000, 300000, 355, 0]);
    assert.deepEqual([c.total.clientes, c.total.deben, c.total.prestado, c.total.abonado, c.total.falta], [12, 6, 4800000, 300000, 4500000]);
    assert.equal(c.porId[9].falta, 0, 'quien pagó no debe'); assert.equal(c.porId[8].falta, 0, 'lo que está por confirmar todavía no es una deuda');
  });
  test('el tope de referencia es lo prestado con la tasa desde el día en que se entregó, menos lo abonado', () => {
    const c = con();                                   // hechas aparte: 1.500.000 × 1,2927^(396/365)
    assert.deepEqual([1, 2, 3, 4, 5].map(i => c.porId[i].tope), [1981795, 1601125, 1075708, 486608, 510934]);
    assert.equal(c.porId[6].tope, null, 'sin la fecha en que se entregó no se inventa');
    assert.deepEqual([c.total.tope, c.total.sinTope], [1981795 + 1601125 + 1075708 + 486608 + 510934, 1]);
    assert.equal(con(null, HOY, null).porId[1].tope, null, 'sin tasa no hay tope'); assert.equal(con(null, HOY, null).total.tope, null);
  });
  test('un abono más grande que lo prestado no deja una deuda negativa', () => {
    const c = con(b => { b.creditos.find(x => x.codigo === 'S712').abonado = 9e6; });
    assert.equal(c.porId[1].falta, 0); assert.equal(c.porId[1].tope, 0);
  });
  test('«sí le llegó la plata» lo vuelve deuda; «no le llegó» lo saca; manda la última respuesta, y una de otro crédito no cuenta', () => {
    const si = { cliente: 7, medio: 'nota', credito: 'S990', resultado: 'llego', monto: 350000 }, no = { cliente: 7, medio: 'nota', credito: 'S990', resultado: 'no_llego', cuando: '2026-12-29T13:00:00Z' };
    let c = con(b => nota(b, si));
    assert.equal(c.porId[7].falta, 350000); assert.equal(c.porId[7].porConfirmar.length, 0); assert.equal(c.total.deben, 7); assert.equal(c.total.falta, 4850000);
    c = con(b => { nota(b, si); nota(b, no); });
    assert.equal(c.porId[7].falta, 0); assert.equal(c.porId[7].porConfirmar.length, 0); assert.equal(c.total.deben, 6);
    c = con(b => nota(b, { cliente: 7, medio: 'nota', credito: 'S77', resultado: 'llego', monto: 1 }));
    assert.equal(c.porId[7].porConfirmar.length, 1);
    c = con(b => { nota(b, si); const k = b.creditos.find(x => x.codigo === 'S990'); k.por_confirmar = false; k.estado = 'Negado'; });
    assert.equal(c.porId[7].falta, 0, 'si Painita ya lo aclaró, manda Painita');
  });
  test('una promesa vale hasta que haga otra, diga que ya pagó o deje de deber; que después no conteste no la borra', () => {
    const p = o => Object.assign({ resultado: 'promesa', promete_el: '2026-12-31', monto: 500000 }, o), luego = '2026-12-29T14:00:00Z';
    assert.deepEqual([con(b => nota(b, p())).porId[1].promesa.dia, con(b => nota(b, p())).porId[1].promesa.monto], ['2026-12-31', 500000]);
    assert.equal(con(b => { nota(b, p()); nota(b, p({ promete_el: '2027-01-05', cuando: luego })); }).porId[1].promesa.dia, '2027-01-05');
    assert.equal(con(b => { nota(b, p()); nota(b, { resultado: 'no_contesto', cuando: luego }); }).porId[1].promesa.dia, '2026-12-31');
    assert.equal(con(b => { nota(b, p()); nota(b, { resultado: 'ya_pago', cuando: luego }); }).porId[1].promesa, null);
    assert.equal(con(b => { nota(b, p()); b.creditos.find(x => x.codigo === 'S712').debe = false; }).porId[1].promesa, null);
    assert.equal(con(b => nota(b, p({ promete_el: '2026-12-27' }))).porId[1].promesa.faltan, -2, 'la fecha que pasó se cuenta, no se esconde');
  });
  test('cada filtro trae a los suyos, con lo que más falta de primero', () => {
    const c = con(), de = k => CP.filas(c, k, '').map(x => x.id);
    assert.deepEqual(de('deben'), [1, 2, 3, 5, 4, 6], 'por lo que falta; a igual plata, el que lleva más días');
    assert.deepEqual(de('grandes'), [1, 2, 3]); assert.deepEqual(de('abonaron'), [4]);
    assert.deepEqual(de('confirmar'), [8, 10, 7]); assert.deepEqual(de('prometieron'), []);
    assert.deepEqual(de('pagaron').sort((a, b) => a - b), [9, 10], 'pagó y no debe, aunque tenga otro por confirmar');
    assert.equal(de('todos').length, 12);
    assert.deepEqual([c.total.grandes, c.total.abonaron, c.total.confirmar, c.total.prometieron, c.total.pagaron], [3, 1, 3, 0, 2]);
  });
  test('de los que pagaron, los que no tienen la plata anotada se cuentan aparte y van de últimos', () => {
    const c = con(b => { b.creditos.push(credito('S302', 10, 'Pagado', 250000, 0, null, null, { pago: false })); });
    assert.deepEqual(CP.filas(c, 'pagaron', '').map(x => x.id), [9, 10], 'dos marcados sin plata valen menos que uno con ella');
    assert.deepEqual([c.total.sinPago, c.porId[1].sinPago, c.porId[3].sinPago], [1, true, false], 'solo cuenta a los que no deben; y con uno anotado basta');
    assert.equal(con(b => { b.creditos.forEach(k => { delete k.pago; }); }).total.sinPago, 0, 'si la base no lo dice, no se acusa a nadie');
  });
  test('los que prometieron salen por la fecha: primero la que ya pasó', () => {
    const c = con(b => { nota(b, { cliente: 1, resultado: 'promesa', promete_el: '2026-12-31' }); nota(b, { cliente: 5, resultado: 'promesa', promete_el: '2026-12-26' }); });
    assert.deepEqual(CP.filas(c, 'prometieron', '').map(x => x.id), [5, 1]);
  });
  test('el buscador encuentra en todos, sin tildes, por el celular o por la cédula, aunque el filtro sea otro', () => {
    const c = con(), b = t => CP.filas(c, 'deben', t).map(x => x.id);
    assert.deepEqual(b('nunez'), [12]); assert.deepEqual(b('  AVILA   jose '), [12]); assert.deepEqual(b('peña'), [1]); assert.deepEqual(b('gloria'), [9]);
    assert.deepEqual(b(cel(14)), [4]); assert.deepEqual(b('+57 ' + cel(14).slice(0, 3) + ' ' + cel(14).slice(3)), [4]);
    assert.deepEqual(b('9273'), [9], 'los cuatro últimos de la cédula'); assert.deepEqual(b('41.509.273'), [9], 'la cédula entera');
    assert.deepEqual(b('S801'), [4], 'el código del crédito'); assert.deepEqual(b('nadie se llama asi'), []);
    assert.deepEqual(b('3129995127'), [], 'un celular que no está no trae al que tiene esa cédula');
  });
  test('los datos a medias no tumban nada', () => {
    const c = con(b => { b.creditos.push(credito('S1', 999, 'Pagado', 1, 1, null, null)); b.contactos.push({ id: 77, cliente: 999, cuando: null, medio: 'sms' }); b.clientes.push(persona(13, '   ', null, null)); });
    assert.equal(c.porId[11].nombre, 'Sin nombre'); assert.equal(c.porId[13].nombre, 'Sin nombre'); assert.equal(c.total.clientes, 13);
    ['', null, undefined, {}, { clientes: null }].forEach(x => assert.equal(CP.cuentas(x, HOY, TASA).total.clientes, 0));
  });
});

/* ============================================================================
 * 2. LA PESTAÑA
 * ========================================================================== */
describe('la pestaña', () => {
  test('no pregunta nada hasta que se abre; al abrirla pregunta una vez y dice las cuentas', async () => {
    const T = await abrir({ sinAbrir: true });
    assert.equal(T.N.pedidos.length, 0, 'el CRM arranca sin pedir la cartera de Painita');
    T.ev("irA('painita')"); await asentar(20);
    assert.deepEqual(T.N.pedidos.map(p => p.nombre), ['cartera']); assert.equal(T.N.ultimo('cartera').p_clave, CLAVE);
    const k = T.ve('ptKpis');
    assert.match(k, /te deben 6 de 12 clientes/i); assert.match(k, /\$4\.800\.000/); assert.match(k, /\$300\.000/); assert.match(k, /\$4\.500\.000/);
    assert.match(k, /Tope de referencia ≈ \$5\.660\.000/); assert.match(k, /no es una liquidación/i);
  });
  test('la lista sale con los que deben: nombre, 4 números de la cédula, crédito, días, plata y último contacto', async () => {
    const T = await abrir(), l = T.ve('ptLista');
    assert.deepEqual(T.filas(), [1, 2, 3, 5, 4, 6]);
    assert.match(l, /Hernán Quiroga Peña CC •••• 7310/); assert.match(l, /S712/); assert.match(l, /366 días/); assert.match(l, /\$1\.981\.795/);
    assert.match(l, /1 pagado sin plata anotada/); assert.match(l, /Primer crédito/); assert.match(l, /Pagó 2 antes/);
    assert.match(l, /SMS · 18-dic-2026/); assert.match(l, /Recordatorio de mora/); assert.match(l, /No le entró el SMS/); assert.match(l, /Para llamar/);
    assert.match(T.ve('ptDeQue'), /6 de 6/);
  });
  test('los filtros dicen cuántos hay en cada uno, y tocarlos cambia la lista', async () => {
    const T = await abrir(), f = T.ve('ptFiltros');
    ['Te deben · 6', '$800.000 o más · 3', 'Abonaron algo · 1', 'Por confirmar · 3', 'Pagaron y no deben · 2', 'Todos · 12'].forEach(t => assert.ok(f.includes(t), t + ' en ' + f));
    assert.doesNotMatch(f, /Prometieron/, 'sin promesas no sale un filtro vacío');
    await T.toca(T.h('ptFiltros'), /Pagaron y no deben/);
    assert.deepEqual(T.filas().sort((a, b) => a - b), [9, 10]);
    assert.match(T.pestana(), /permiso de cada persona/i, 'para ofrecerles crédito hace falta su permiso, y se dice');
    await T.toca(T.h('ptFiltros'), /Todos/); assert.equal(T.filas().length, 12);
    assert.equal(T.N.cuantos('cartera'), 1, 'filtrar no vuelve a preguntar');
  });
  test('antes de ofrecerle crédito a alguien se ve si Painita anotó la plata o solo lo marcó pagado', async () => {
    const T = await abrir(); await T.toca(T.h('ptFiltros'), /Pagaron y no deben/);
    assert.deepEqual(T.filas(), [9, 10]);
    assert.match(T.ve('ptLista'), /De 1 no quedó anotada la plata/); assert.match(T.ve('ptLista'), /Gloria Arce Bermúdez CC •••• 9273 Pagó 1 /); assert.match(T.ve('ptLista'), /1 pagado sin plata anotada/);
    await T.abrirFicha(10); assert.match(T.ve('ptHistoria'), /S301 Pagado \$250\.000 [^S]*sin plata anotada/);
    await T.abrirFicha(9); assert.doesNotMatch(T.ve('ptHistoria'), /sin plata anotada/);
  });
  test('buscar cambia la lista sin tocar el campo donde se escribe', async () => {
    const T = await abrir(), marco = T.h('ptCuerpo');
    T.poner('ptBusca', 'nunez'); T.ev('ptBuscar()');
    assert.deepEqual(T.filas(), [12]); assert.equal(T.h('ptCuerpo'), marco, 'se rehizo el marco: se pierde el cursor'); assert.match(T.ve('ptDeQue'), /1 de 12/);
    T.poner('ptBusca', 'zzz'); T.ev('ptBuscar()'); assert.match(T.ve('ptLista'), /Nadie/);
    T.poner('ptBusca', ''); T.ev('ptBuscar()'); assert.equal(T.filas().length, 6, 'vuelve al filtro en el que estaba');
  });
  test('con mucha gente pinta de a 50 y «Ver más» trae los siguientes', async () => {
    const b = painita(); for (let i = 100; i < 220; i++) { b.clientes.push(persona(i, 'Persona Inventada ' + i, null, null)); b.creditos.push(credito('T' + i, i, 'Desembolsado', 1000 + i, 0, '2026-01-01', '2026-02-01', DEBE)); }
    const T = await abrir({ base: b });
    assert.equal(T.filas().length, 50); assert.match(T.ve('ptDeQue'), /50 de 126/);
    await T.toca(T.h('ptLista'), /Ver 50 más/); assert.equal(T.filas().length, 100);
    await T.toca(T.h('ptLista'), /Ver 26 más/); assert.equal(T.filas().length, 126); assert.doesNotMatch(T.ve('ptLista'), /Ver \d+ más/);
    await T.toca(T.h('ptFiltros'), /Todos/); assert.equal(T.filas().length, 50, 'otro filtro empieza de arriba');
  });
  test('dice de qué día son los datos, y avisa cuando ya están viejos', async () => {
    let T = await abrir(); assert.match(T.ve('ptAvisos') + T.ve('ptCabeza'), /28-dic-2026/); assert.doesNotMatch(T.ve('ptAvisos'), /hace \d+ días/);
    const b = painita(); b.lote.corte = '2026-12-17'; T = await abrir({ base: b });
    assert.match(T.ve('ptAvisos'), /hace 12 días/); assert.match(T.ve('ptAvisos'), /pagado después/);
  });
  test('dice que el saldo del panel de Painita no está aquí, y con qué mes sale el tope', async () => {
    let T = await abrir(); assert.match(T.ve('ptAvisos'), /Aquí no está el saldo que muestra el panel de Painita/); assert.match(T.ve('ptAvisos'), /abogado/);
    T = await abrir({ ahora: '2099-01-15T10:30:00-05:00' });
    assert.match(T.ve('ptKpis'), /diciembre|\d{4}/, 'dice con la tasa de qué mes'); assert.match(T.ve('ptAvisos'), /falta .*tasa/i, 'una tasa vencida se dice');
  });
  test('un nombre con código adentro se ve como texto, en la lista y en la ficha', async () => {
    const b = painita(), malo = '<img src=x onerror=alert(1)>"\'><script>x</script>';
    b.clientes[0].nombre = malo; b.contactos.push({ id: 9, cliente: 1, credito: null, cuando: '2026-12-20T15:00:00Z', medio: 'nota', resultado: null, promete_el: null, monto: null, nota: malo, origen: 'crm' });
    b.creditos[1].estado = malo; b.lote.panel = 'javascript:alert(1)';
    const T = await abrir({ base: b }); T.N.fichas[1] = Object.assign(copia(FICHAS[1]), { nombre: malo, cedula: malo, correo: malo, datos: { [malo]: malo }, referencias: [{ nombre: malo, parentesco: malo, celular: malo }] });
    await T.abrirFicha(1); await T.toca(T.ficha(), /Ver todos sus datos/);
    const todo = T.pestana() + T.ficha() + T.h('ptCabeza');
    assert.doesNotMatch(todo, /<img src=x|<script>|javascript:/); assert.ok((todo.match(/&lt;img src=x/g) || []).length >= 6);
    assert.equal(T.de('mTitle').textContent, malo, 'el título es textContent: entero y sin riesgo');
  });
  test('nada de Painita queda guardado en este navegador', async () => {
    const T = await abrir(); await T.abrirFicha(1); await T.toca(T.ficha(), /Ver todos sus datos/); await T.toca(T.ficha(), /Fotos/);
    const disco = JSON.stringify(T.P.almacen);
    ['Quiroga', 'Ospina', '7310', '79107310', cel(11), 'Calle Inventada', 'S712', 'Rosa Inventada'].forEach(x => assert.equal(disco.includes(x), false, x + ' quedó en el disco'));
  });
  test('todavía sin cartera: lo dice y ofrece traerla', async () => {
    const T = await abrir({ base: { ok: true, ahora: '2026-12-29T15:30:00Z', lote: null, clientes: [], creditos: [], contactos: [] } });
    assert.match(T.pestana(), /Todavía no has traído la cartera/); assert.ok(acciones(T.pestana() + T.h('ptCabeza')).includes('CarteraPainita.abrirLote()'));
  });
});

/* ============================================================================
 * 3. CUANDO ALGO FALLA
 * ========================================================================== */
describe('cuando algo falla', () => {
  test('sin encenderla en la nube lo dice, y el resto del CRM sigue', async () => {
    const T = await abrir({ sinAbrir: true }); T.N.antes.cartera = () => 404; T.ev("irA('painita')"); await asentar(20);
    assert.match(T.pestana(), /Tu nube todavía no tiene encendida la cartera de Painita/); assert.doesNotMatch(T.pestana(), require('./textos-de-pantalla').TECNICO);
    T.ev("irA('dash')"); assert.equal(T.ev('DB.prestamos.length'), 1);
  });
  test('sin internet lo dice; con la lista ya traída la deja, con la hora', async () => {
    let T = await abrir({ sinAbrir: true }); T.N.antes.cartera = () => 'red'; T.ev("irA('painita')"); await asentar(20);
    assert.match(T.pestana(), /No pude preguntarle a la nube/); assert.equal(T.filas().length, 0);
    T.N.antes.cartera = null; await T.toca(T.h('ptCabeza'), /Actualizar/); assert.equal(T.filas().length, 6);
    T.N.antes.cartera = () => 'red'; await T.toca(T.h('ptCabeza'), /Actualizar/);
    assert.equal(T.filas().length, 6, 'la lista que ya estaba no se borra'); assert.match(T.ve('ptAvisos'), /No pude preguntarle a la nube.*10:30/);
  });
  test('con la clave mala lo dice y NO insiste: la base cuenta los intentos malos de todos los aparatos', async () => {
    const T = await abrir({ clave: 'otra' }); for (let i = 0; i < 4; i++) { T.ev("irA('painita')"); await asentar(12); }
    assert.equal(T.N.cuantos('cartera'), 1); assert.match(T.pestana(), /clave de sincronización/i); assert.match(T.pestana(), /Ajustes/);
    T.P.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: CLAVE });
    T.ev('CarteraPainita.conexionCambio()'); T.ev("irA('painita')"); await asentar(20); assert.equal(T.filas().length, 6, 'con la clave nueva vuelve a preguntar');
  });
  test('sin la nube conectada lo dice y no pregunta', async () => {
    const T = await abrir({ sinNube: true }); assert.equal(T.N.pedidos.length, 0); assert.match(T.pestana(), /no está conectado a la nube/);
  });
  test('si el archivo de la pestaña no llegó, la pestaña lo dice y el CRM sigue', async () => {
    const T = await abrir({ sinPainita: true }); assert.equal(T.N.pedidos.length, 0); assert.equal(T.ev('DB.prestamos.length'), 1);
    assert.match(LEER('panel/crm.html'), /id="ptCuerpo"><div class="alerta info">Esta pestaña no cargó completa/);
    ['ptFicha(1)', "ptFiltrar('todos')", 'ptBuscar()', 'ptActualizar()'].forEach(c => assert.doesNotThrow(() => T.ev(c), c));
  });
  test('la base contesta algo que no se entiende: no se cae', async () => {
    for (const r of ['hola', [], { ok: true }, { ok: false, motivo: 'raro' }]) { const T = await abrir({ sinAbrir: true }); T.N.antes.cartera = () => r; T.ev("irA('painita')"); await asentar(20); assert.ok(T.pestana().length > 50); }
  });
});

/* ============================================================================
 * 4. LA FICHA DE UNA PERSONA
 * ========================================================================== */
describe('la ficha de una persona', () => {
  test('abre con lo que ya se tiene, sin pedir nada: lo que debe, su historia y sus contactos', async () => {
    const T = await abrir(); await T.abrirFicha(4); const f = T.ficha(), v = visible(f);
    assert.equal(T.abierto, true); assert.equal(T.de('mTitle').textContent, 'Diana Ospina Rengifo'); assert.equal(T.N.pedidos.length, 1);
    assert.match(v, /CC •••• 5127/); assert.match(v, /cliente de Painita desde el 11-oct-2025/); assert.match(v, /\$600\.000/); assert.match(v, /\$486\.608/); assert.match(v, /355 días/);
    assert.match(v, /18-dic-2026 · 3:19 p\. m\. SMS · Recordatorio de mora/, 'la hora es la de Bogotá'); assert.ok(v.indexOf('3:19') < v.indexOf('12:20'), 'lo último, de primero');
    assert.match(f, new RegExp('href="tel:\\+57' + cel(14) + '"')); assert.doesNotMatch(f, /wa\.me|whatsapp|sms:/i);
    assert.match(v, /no cuenta para el cupo/i);
  });
  test('sus créditos salen con su estado: el que debe, el pagado y el que nunca se entregó', async () => {
    const T = await abrir(); await T.abrirFicha(1); let h = T.ve('ptHistoria'); assert.match(h, /S712 Debe/); assert.match(h, /S101 Pagado/); assert.match(h, /15-oct-2025/);
    await T.abrirFicha(12); assert.match(T.ve('ptHistoria'), /S77 En espera/); assert.match(visible(T.ficha()), /No te debe/);
  });
  test('«Ver todos sus datos» pide los de esa persona y los muestra; las referencias, con el aviso y sin botón de llamar', async () => {
    const T = await abrir(); await T.abrirFicha(1); await T.toca(T.ficha(), /Ver todos sus datos/);
    assert.deepEqual(T.N.pedidos.map(p => p.nombre), ['cartera', 'ficha']); assert.equal(T.N.ultimo('ficha').p_cliente, 1);
    const d = T.ve('ptDatos');
    ['79107310', 'hernan@ejemplo.com', 'Calle Inventada 12 # 3-45', 'Banco Inventado', '000111222333', '2-abr-1990', 'Azul', 'Rosa Inventada', 'Hermana', 'Celular ' + conEspacios(cel(11)), 'Hermana · ' + conEspacios(cel(91))].forEach(x => assert.ok(d.includes(x), x + ' no salió: ' + d));
    assert.match(d, /Dirección Calle/); assert.match(d, /Dato que nadie previo Azul/, 'un dato que nadie previó también se ve'); assert.match(d, /referencias.*no .*llamar/i);
    assert.equal(T.h('ptDatos').includes('tel:'), false, 'a una referencia no se le ofrece llamar');
  });
  test('en todos sus datos la plata sale como plata, y lo que no es plata no', async () => {
    const T = await abrir(); await T.abrirFicha(1); await T.toca(T.ficha(), /Ver todos sus datos/); const d = T.ve('ptDatos');
    assert.match(d, /Pidió \$1\.500\.000/); assert.match(d, /Valor en Painita \$400\.000/); assert.match(d, /Plazo en días 30(?!\d)/); assert.match(d, /Número de cuenta 000111222333/);
  });
  test('mientras no haya cédulas se dice por qué, y debajo del nombre va el celular', async () => {
    const b = painita(); b.clientes.forEach(c => { c.cc4 = null; c.fotos = 0; c.desde = null; });
    const T = await abrir({ base: b }), n = conEspacios(cel(11));
    assert.match(T.ve('ptAvisos'), /Todavía no están las cédulas.*las fotos.*copia del servidor de Painita/);
    assert.ok(T.ve('ptLista').includes('Hernán Quiroga Peña ' + n), T.ve('ptLista').slice(0, 300)); assert.doesNotMatch(T.ve('ptLista'), /sin cédula/);
    T.N.fichas[1] = { id: 1, nombre: 'Hernán Quiroga Peña', celular: cel(11), cedula: null, correo: null, desde: null, bloqueado: null, datos: { 'última_actualización': '2026-11-03' }, referencias: [], creditos: [], fotos: [] };
    await T.abrirFicha(1); assert.doesNotMatch(visible(T.ficha()), /sin cédula/); await T.toca(T.ficha(), /Ver todos sus datos/);
    assert.match(T.ve('ptDatos'), /Última actualización 3-nov-2026/); assert.match(T.ve('ptDatos'), /copia del servidor de Painita/); assert.doesNotMatch(T.ve('ptDatos'), /No terminó el registro/);
    const Z = await abrir(); assert.doesNotMatch(Z.ve('ptAvisos'), /Todavía no están las cédulas/, 'con cédulas, el aviso sobra');
    await Z.abrirFicha(11); await Z.toca(Z.ficha(), /Ver todos sus datos/); assert.match(Z.ve('ptDatos'), /No terminó el registro/);
  });
  test('quien dejó el registro a medias: dice que no hay datos, no una lista vacía', async () => {
    const T = await abrir(); await T.abrirFicha(11); assert.equal(T.de('mTitle').textContent, 'Sin nombre'); await T.toca(T.ficha(), /Ver todos sus datos/);
    assert.match(T.ve('ptDatos'), /no .*(terminó|dejó|hay)/i);
  });
  test('los datos de una persona nunca caen en la ficha de otra', async () => {
    const T = await abrir(); let suelta; const espera = new Promise(ok => { suelta = ok; }), red = T.P.ctx.fetch;
    T.P.ctx.fetch = async (u, c) => { if (/painita_ficha/.test(u) && JSON.parse(c.body).p_cliente === 1) await espera; return red(u, c); };
    await T.abrirFicha(1); await T.toca(T.ficha(), /Ver todos sus datos/); await T.abrirFicha(4); T.de('ptDatos').innerHTML = '';
    suelta(); await asentar(30); assert.doesNotMatch(T.ficha(), /79107310|Calle Inventada/);
  });
  test('si los datos no llegan lo dice, y se pueden pedir otra vez', async () => {
    const T = await abrir(); await T.abrirFicha(1); T.N.antes.ficha = () => 'red'; await T.toca(T.ficha(), /Ver todos sus datos/); assert.match(T.ve('ptDatos'), /No .*nube|conexión/i);
    T.N.antes.ficha = null; await T.toca(T.ficha(), /Ver todos sus datos/); assert.match(T.ve('ptDatos'), /79107310/);
  });
  test('las fotos se piden una por una, con la clave en el cuerpo y no en la dirección, y se ven aquí mismo', async () => {
    const T = await abrir(); await T.abrirFicha(1); assert.match(visible(T.ficha()), /Fotos \(3\)/); await T.toca(T.ficha(), /Fotos/);
    const p = T.N.pedidos.filter(x => x.nombre === 'foto');
    assert.deepEqual(p.map(x => x.cuerpo), [101, 102, 103].map(foto => ({ accion: 'ver', foto, clave: CLAVE }))); p.forEach(x => assert.doesNotMatch(x.url, /101|clave|\?/));
    assert.deepEqual([...T.h('ptFotos').matchAll(/<img[^>]*src="([^"]+)"[^>]*alt="([^"]+)"/g)].map(m => m[1] + ' ' + m[2]), [[101, 'Cédula, por delante'], [102, 'Cédula, por detrás'], [103, 'Selfie']].map(x => FOTO_DE(x[0]) + ' ' + x[1]));
    assert.doesNotMatch(T.h('ptFotos'), /href=|target=|blob:/, 'la foto volvió a quedar en un enlace'); assert.equal((T.h('ptFotos').match(/onclick="verFotoGrande\(this\)"/g) || []).length, 3, 'no se puede ver en grande');
    T.ev('cerrarModal()'); await T.abrirFicha(1); assert.doesNotMatch(T.h('ptFotos'), /data:image/, 'al volver a abrir quedaron pintadas las de antes');
  });
  test('una foto que falla lo dice en su sitio y las otras se ven', async () => {
    const T = await abrir(); T.N.antes.foto = c => c.foto === 102 ? { estado: 503, cuerpo: { ok: false, motivo: 'base' } } : null; await T.abrirFicha(1); await T.toca(T.ficha(), /Fotos/);
    assert.equal((T.h('ptFotos').match(/<img/g) || []).length, 2); assert.match(T.ve('ptFotos'), /Cédula, por detrás.*no (llegó|se pudo)/i);
  });
  test('un archivo que no es una foto no se pinta, y se dice', async () => {
    const T = await abrir(); T.N.tipoDeFoto = 'text/html'; await T.abrirFicha(1); await T.toca(T.ficha(), /Fotos/);
    assert.doesNotMatch(T.h('ptFotos'), /<img/); assert.match(T.ve('ptFotos'), /no es una foto/i);
  });
  test('sin fotos guardadas no sale el botón', async () => { const T = await abrir(); await T.abrirFicha(2); assert.doesNotMatch(visible(T.ficha()), /Fotos \(/); assert.match(visible(T.ficha()), /sin fotos/i); });
  test('a quien pagó y no debe no se le pone botón de ofrecer: dice que hace falta su permiso', async () => {
    const T = await abrir(); await T.abrirFicha(9); const v = visible(T.ficha()); assert.match(v, /No te debe/); assert.match(v, /permiso/i); assert.doesNotMatch(v, /Ofrecer|Pasar a Tu Garantía/);
  });
});

/* ============================================================================
 * 5. ANOTAR
 * ========================================================================== */
describe('anotar una llamada', () => {
  const abrirNota = async (id, o) => { const T = await abrir(o); await T.abrirFicha(id); await T.toca(T.ficha(), /Anotar la llamada/); return T; };
  test('contestó: queda en la ficha y en la lista, sin volver a traer todo', async () => {
    const T = await abrirNota(1); await T.toca(T.h('ptAnota'), /^Contestó$/); T.poner('ptNota', 'Dice que la otra semana'); await T.toca(T.h('ptAnota'), /Guardar/);
    assert.deepEqual(T.N.ultimo('anotar'), { p_clave: CLAVE, p_cliente: 1, p_nota: { medio: 'llamada', resultado: 'contesto', credito: 'S712', nota: 'Dice que la otra semana' } });
    assert.match(T.ve('ptContactos'), /29-dic-2026 · 10:30 a\. m\. .*Contestó.*Dice que la otra semana/); assert.match(T.ve('ptLista'), /Contestó/); assert.match(T.ve('ptAnota'), /Anotad/); assert.equal(T.N.cuantos('cartera'), 1);
  });
  test('una promesa pide la fecha; con ella sale el filtro «Prometieron pagar»', async () => {
    const T = await abrirNota(1); assert.doesNotMatch(T.h('ptAnota'), /id="ptFecha"/); await T.toca(T.h('ptAnota'), /Prometió pagar/); assert.match(T.h('ptAnota'), /id="ptFecha"[^>]*min="2026-12-29"/);
    await T.toca(T.h('ptAnota'), /Guardar/); assert.equal(T.N.cuantos('anotar'), 0); assert.match(T.ve('ptNotaMal'), /¿Qué día prometió pagar\?/);
    for (const d of ['2026-12-28', '2027-12-31']) { T.poner('ptFecha', d); await T.toca(T.h('ptAnota'), /Guardar/); assert.equal(T.N.cuantos('anotar'), 0, d); assert.match(T.ve('ptNotaMal'), /de hoy en adelante y a menos de un año/); }
    T.poner('ptFecha', '2026-12-31'); T.poner('ptMonto', '$ 500.000'); await T.toca(T.h('ptAnota'), /Guardar/);
    assert.deepEqual(T.N.ultimo('anotar').p_nota, { medio: 'llamada', resultado: 'promesa', credito: 'S712', promete_el: '2026-12-31', monto: 500000 });
    assert.match(T.ve('ptFiltros'), /Prometieron pagar · 1/); assert.match(T.ve('ptLista'), /Prometió pagar el 31-dic-2026/); assert.match(T.ve('ptLista'), /en 2 días/);
  });
  test('lo que Joan ya escribió no se pierde al cambiar de respuesta, ni si se cae el internet', async () => {
    const T = await abrirNota(1); await T.toca(T.h('ptAnota'), /No contestó/); T.poner('ptNota', 'Buzón lleno'); await T.toca(T.h('ptAnota'), /Número equivocado/); assert.match(T.h('ptAnota'), /Buzón lleno/);
    T.poner('ptNota', 'Buzón lleno'); T.N.antes.anotar = () => 'red'; await T.toca(T.h('ptAnota'), /Guardar/);
    assert.match(T.ve('ptNotaMal'), /No hubo respuesta/); assert.match(T.ve('ptNotaMal'), /Actualizar/, 'pudo haber quedado: se mira antes de repetirla'); assert.equal(T.de('ptNota').value, 'Buzón lleno'); assert.doesNotMatch(T.ve('ptContactos'), /equivocado/i);
  });
  test('sin escoger qué pasó no se manda nada', async () => { const T = await abrirNota(1); await T.toca(T.h('ptAnota'), /Guardar/); assert.equal(T.N.cuantos('anotar'), 0); assert.match(T.ve('ptNotaMal'), /qué pasó/i); });
  test('dos toques seguidos en «Guardar» anotan una sola', async () => {
    const T = await abrirNota(1); await T.toca(T.h('ptAnota'), /^Contestó$/); T.ev('ptGuardarNota();ptGuardarNota()'); await asentar(20); assert.equal(T.N.cuantos('anotar'), 1);
  });
  test('una nota sin llamada; vacía no se guarda', async () => {
    const T = await abrirNota(9); await T.toca(T.h('ptAnota'), /Solo una nota/); await T.toca(T.h('ptAnota'), /Guardar/); assert.equal(T.N.cuantos('anotar'), 0); assert.match(T.ve('ptNotaMal'), /Escribe la nota/);
    T.poner('ptNota', 'Cambió de celular'); await T.toca(T.h('ptAnota'), /Guardar/); assert.deepEqual(T.N.ultimo('anotar').p_nota, { medio: 'nota', nota: 'Cambió de celular' }); assert.match(T.ve('ptContactos'), /Cambió de celular/);
  });
  test('una nota mía se puede quitar, preguntando antes; un SMS no', async () => {
    const T = await abrirNota(4); await T.toca(T.h('ptAnota'), /No contestó/); await T.toca(T.h('ptAnota'), /Guardar/); assert.equal((T.h('ptContactos').match(/ptBorrarNota/g) || []).length, 1, 'solo la mía');
    T.dice = false; await T.toca(T.h('ptContactos'), /Quitar/); assert.equal(T.N.cuantos('borrar_nota'), 0); assert.equal(T.preguntas.length, 1);
    T.dice = true; await T.toca(T.h('ptContactos'), /Quitar/); assert.equal(T.N.ultimo('borrar_nota').p_id, 500); assert.doesNotMatch(T.ve('ptContactos'), /No contestó/);
  });
  test('«¿le llegó la plata?»: sí, con la cifra, y pasa a deber; no, y sale de «Por confirmar»', async () => {
    const T = await abrir(); await T.abrirFicha(8); assert.match(visible(T.ficha()), /¿Le llegó la plata de S433\?/); await T.toca(T.ficha(), /Sí le llegó/); assert.equal(T.de('ptMonto').value === '' ? /value="500\.000"/.test(T.h('ptAnota')) : true, true, 'trae la cifra que ya se sabe');
    T.poner('ptMonto', '480.000'); await T.toca(T.h('ptAnota'), /Guardar/); assert.deepEqual(T.N.ultimo('anotar').p_nota, { medio: 'nota', resultado: 'llego', credito: 'S433', monto: 480000 });
    assert.match(T.ve('ptKpis'), /te deben 7 de 12/i); assert.match(T.ve('ptKpis'), /\$4\.980\.000/); assert.match(T.ve('ptFiltros'), /Por confirmar · 2/); assert.match(T.ve('ptDebe'), /\$480\.000/);
    await T.abrirFicha(7); await T.toca(T.ficha(), /No le llegó/); await T.toca(T.h('ptAnota'), /Guardar/); assert.deepEqual(T.N.ultimo('anotar').p_nota, { medio: 'nota', resultado: 'no_llego', credito: 'S990' });
    assert.match(T.ve('ptFiltros'), /Por confirmar · 1/); assert.match(T.ve('ptKpis'), /te deben 7 de 12/i);
  });
  test('si le llegó y no se sabe cuánto, la cifra es obligatoria; una cifra a medias se pregunta', async () => {
    const T = await abrir(); await T.abrirFicha(7); await T.toca(T.ficha(), /Sí le llegó/); await T.toca(T.h('ptAnota'), /Guardar/); assert.equal(T.N.cuantos('anotar'), 0); assert.match(T.ve('ptNotaMal'), /cuánta plata/i);
    T.poner('ptMonto', '500'); await T.toca(T.h('ptAnota'), /Guardar/); assert.equal(T.N.cuantos('anotar'), 0); assert.match(T.ve('ptNotaMal'), /\$500/);
  });
  test('la Ley 2300 se informa y no frena: domingo, o si ya hubo contacto esta semana', async () => {
    let T = await abrir(); await T.abrirFicha(1); assert.doesNotMatch(visible(T.ficha()), /Ley 2300|La ley deja/i, 'un martes, sin contactos: nada que avisar');
    T = await abrir({ ahora: '2026-12-27T10:30:00-05:00' }); await T.abrirFicha(1); assert.match(visible(T.ficha()), /domingo/i); assert.match(T.ficha(), /href="tel:/, 'informa, no frena');
    T = await abrir({ ahora: '2026-12-22T10:30:00-05:00' }); await T.abrirFicha(4); assert.match(visible(T.ficha()), /Esta semana ya se le escribió por SMS\. /);
    await T.abrirFicha(5); assert.doesNotMatch(visible(T.ficha()), /ya se le escribió/i, 'un SMS que no le entró no es un contacto');
  });
});

/* ============================================================================
 * 6. TRAER LA CARTERA
 * ========================================================================== */
describe('traer la cartera', () => {
  const archivo = x => ({ files: [{ name: 'lote.json', texto: typeof x === 'string' ? x : JSON.stringify(x) }], value: 'lote.json' });
  const LOTE = { formato: 'painita-1', corte: '2026-12-28', clientes: [{ celular: cel(1) }], creditos: [], contactos: [] };
  const escoger = async (T, x) => { T.P.ctx._inp = archivo(x); T.ev('CarteraPainita.leerLote(_inp)'); await asentar(20); };
  const listo = async o => { const T = await abrir(o); await T.toca(T.h('ptCabeza'), /Traer la cartera/); return T; };
  test('muestra antes y después, y no guarda hasta que Joan dice que sí', async () => {
    const T = await listo(); await escoger(T, LOTE); assert.deepEqual(T.N.pedidos.filter(p => p.nombre === 'lote').map(p => p.cuerpo.p_guardar), [false]); assert.deepEqual(T.N.ultimo('lote').p_lote, LOTE);
    const v = T.ve('ptLote'); assert.match(v, /28-dic-2026/); assert.match(v, /Clientes 12 13/); assert.match(v, /Personas que te deben 6 5/); assert.match(v, /\$4\.500\.000 \$3\.000\.000/); assert.match(v, /2 clientes .*se quedan como estaban/);
    await T.toca(T.h('ptLote'), /Sí, guardarla/); assert.deepEqual(T.N.pedidos.filter(p => p.nombre === 'lote').map(p => p.cuerpo.p_guardar), [false, true]); assert.match(T.ve('ptLote'), /Quedó guardada/); assert.equal(T.N.cuantos('cartera'), 2, 'y la lista se vuelve a traer');
  });
  test('un archivo que no es: lo dice y no lo manda', async () => {
    const T = await listo(); for (const x of ['no soy json', { otra: 'cosa' }, [], '']) { await escoger(T, x); assert.match(T.ve('ptLote'), /no es (la|una) cartera de Painita/i); assert.doesNotMatch(T.ve('ptLote'), /Sí, guardarla/); } assert.equal(T.N.cuantos('lote'), 0);
  });
  test('lo que la base rechaza se dice en palabras, con el renglón y sin guardar', async () => {
    const T = await listo(), casos = [[{ motivo: 'viejo', ultimo: '2026-12-28' }, /ya está la del 28-dic-2026/], [{ motivo: 'datos', donde: 'creditos', fila: 7 }, /créditos.*renglón 7/], [{ motivo: 'repetidos', donde: 'clientes' }, /dos veces.*clientes/i], [{ motivo: 'futuro' }, /fecha/], [{ motivo: 'sin_cliente', donde: 'creditos', fila: 3 }, /renglón 3/]];
    for (const [r, dice] of casos) { T.N.antes.lote = () => Object.assign({ ok: false }, r); await escoger(T, LOTE); assert.match(T.ve('ptLote'), dice); assert.match(T.ve('ptLote'), /No se guardó nada/); assert.doesNotMatch(T.ve('ptLote'), /Sí, guardarla/); }
  });
  test('si se cae al guardar, dice que no sabe si quedó y que repetirlo no duplica', async () => {
    const T = await listo(); await escoger(T, LOTE); T.N.antes.lote = () => 'red'; await T.toca(T.h('ptLote'), /Sí, guardarla/); assert.match(T.ve('ptLote'), /no sé si quedó/i); assert.match(T.ve('ptLote'), /no repite a nadie/i); assert.match(T.ve('ptLote'), /Sí, guardarla/, 'se puede volver a intentar');
  });
  test('dos toques en «Sí, guardarla» guardan una vez', async () => { const T = await listo(); await escoger(T, LOTE); T.ev('CarteraPainita.guardarLote();CarteraPainita.guardarLote()'); await asentar(20); assert.equal(T.N.pedidos.filter(p => p.nombre === 'lote' && p.cuerpo.p_guardar).length, 1); });
});

/* ============================================================================
 * 7. TRAER LAS FOTOS
 * ========================================================================== */
describe('traer las fotos', () => {
  const f = (ruta, o) => Object.assign({ name: ruta.split('/').pop(), webkitRelativePath: ruta }, o);
  test('entiende el celular y de qué es cada foto por el nombre, y lo que no entiende no lo adivina', () => {
    const e = CP.entenderFoto, c = cel(11);
    [[c + '-frente.jpg', 'frente'], [c + '_atras.png', 'atras'], ['fotos/' + c + '/selfie.jpeg', 'selfie'], [c + '/id_front.jpg', 'frente'], ['57' + c + '-id_back.JPG', 'atras'], ['+57 ' + c + ' cédula por detrás.jpg', 'atras']]
      .forEach(([n, tipo]) => assert.deepEqual(e(n), { celular: c, tipo }, n));
    ['foto.jpg', c + '.jpg', '12345-frente.jpg', c + '-frente-atras.jpg', c + '-' + cel(12) + '-frente.jpg', c + '-frente.pdf', '9' + c + '-frente.jpg', ''].forEach(n => assert.equal(e(n), null, n));
  });
  const abrirFotos = async (archivos, o) => { const T = await abrir(o); await T.toca(T.h('ptCabeza'), /Traer las fotos/); T.achicadas = []; T.pt.achicar = async a => { T.achicadas.push(a.name); if (a.rota) throw new Error('rota'); return 'data:image/jpeg;base64,' + Buffer.from(a.webkitRelativePath).toString('base64'); };
    T.P.ctx._inp = { files: archivos }; T.ev('CarteraPainita.escogerFotos(_inp)'); await asentar(10); return T; };
  const TANDA = [f(cel(12) + '/frente.jpg'), f(cel(12) + '/atras.jpg'), f(cel(14) + '/selfie.jpg'), f(cel(11) + '/frente.jpg'), f(cel(99) + '/frente.jpg'), f('nota.txt'), f('sin-celular.jpg')];
  test('antes de subir dice cuántas son, de cuántas personas, y qué se queda por fuera', async () => {
    const T = await abrirFotos(TANDA), v = T.ve('ptTraerFotos'); assert.equal(T.N.cuantos('foto'), 0); assert.match(v, /3 fotos de 2 personas/); assert.match(v, /1 .*ya (tiene|está)/i); assert.match(v, /1 .*no está en la cartera/i); assert.match(v, /sin-celular\.jpg/); assert.match(v, /nota\.txt/);
  });
  test('las sube achicadas, con la clave en el cuerpo, y al terminar cuenta cuántas quedaron', async () => {
    const T = await abrirFotos(TANDA); await T.toca(T.h('ptTraerFotos'), /Subir 3 fotos/); await asentar(60); const p = T.N.pedidos.filter(x => x.nombre === 'foto');
    assert.equal(p.length, 3); p.forEach(x => { assert.equal(x.cuerpo.accion, 'subir'); assert.equal(x.cuerpo.clave, CLAVE); assert.doesNotMatch(x.url, /399|\?/); });
    assert.equal(Buffer.from(T.N.fotos[cel(12) + '-atras'], 'base64').toString(), cel(12) + '/atras.jpg'); assert.match(T.ve('ptTraerFotos'), /Quedaron 3/); assert.equal(T.N.cuantos('cartera'), 2);
  });
  test('una que falla se reintenta; la que no se puede se nombra y no frena a las demás', async () => {
    const T = await abrirFotos([f(cel(12) + '/frente.jpg'), f(cel(12) + '/atras.jpg', { rota: true }), f(cel(14) + '/selfie.jpg')]); let veces = 0; T.N.antes.foto = c => c.tipo === 'frente' && ++veces === 1 ? 'red' : null;
    await T.toca(T.h('ptTraerFotos'), /Subir 3 fotos/); await asentar(80); const v = T.ve('ptTraerFotos'); assert.equal(veces, 2); assert.match(v, /Quedaron 2/); assert.match(v, /1 no se pudo/i); assert.match(v, /atras\.jpg/);
  });
  test('con la clave mala para en la primera, no en las 2.000', async () => {
    const T = await abrirFotos(Array.from({ length: 30 }, (_, i) => f(cel(i % 2 ? 12 : 14) + '/' + i + '/frente.jpg'))); T.N.antes.foto = () => ({ estado: 401, cuerpo: { ok: false, motivo: 'clave' } });
    await T.toca(T.h('ptTraerFotos'), /Subir/); await asentar(60); assert.ok(T.N.cuantos('foto') <= 3, 'insistió ' + T.N.cuantos('foto')); assert.match(T.ve('ptTraerFotos'), /clave/i);
  });
  test('sin ninguna que sirva no ofrece subir', async () => { const T = await abrirFotos([f('nota.txt')]); assert.doesNotMatch(T.ve('ptTraerFotos'), /Subir \d/); });
});

/* ============================================================================
 * 8. EN EL CELULAR DE JOAN
 * ========================================================================== */
describe('en el celular', () => {
  test('entra con la sesión, por las otras puertas y sin ninguna clave', async () => {
    const T = await abrir({ celular: true }); assert.deepEqual(T.filas(), [1, 2, 3, 5, 4, 6]); await T.abrirFicha(1); await T.toca(T.ficha(), /Ver todos sus datos/); assert.match(T.ve('ptDatos'), /79107310/);
    T.N.pedidos.forEach(p => { assert.equal(p.conClave, false); assert.equal('p_clave' in p.cuerpo, false); });
  });
  test('todo lo que se ve se puede tocar: nada queda detrás de un «aquí no»', async () => {
    const T = await abrir({ celular: true }); let todo = T.pestana() + T.h('ptCabeza'); for (const id of [1, 4, 7, 9]) { await T.abrirFicha(id); await T.toca(T.ficha(), /Anotar la llamada/); todo += T.ficha(); await T.toca(T.h('ptAnota'), /Prometió pagar/); todo += T.ficha(); }
    const a = [...new Set(acciones(todo))]; assert.ok(a.length > 10, a.join(' | ')); a.forEach(c => assert.equal(R.codigoDeMirar(c), true, c + ' no corre en el celular'));
    assert.doesNotMatch(visible(todo), /Traer la cartera|Traer las fotos/, 'eso se hace en el computador');
  });
  test('anotar sí se puede, y va a la nube de Painita, no a la cartera', async () => {
    const T = await abrir({ celular: true }); await T.abrirFicha(1); await T.toca(T.ficha(), /Anotar la llamada/); await T.toca(T.h('ptAnota'), /No contestó/); await T.toca(T.h('ptAnota'), /Guardar/);
    assert.deepEqual(T.N.ultimo('anotar'), { p_cliente: 1, p_nota: { medio: 'llamada', resultado: 'no_contesto', credito: 'S712' } }); assert.match(T.ve('ptContactos'), /No contestó/); assert.deepEqual(Object.keys(T.P.almacen).filter(k => /joan_socios_v1/.test(k)).length, 1, 'la gaveta del CRM es la que ya estaba');
  });
  test('la lista de lo que anota va aparte de la de mirar, y cada nombre existe en crm.html', () => {
    const CRM = LEER('panel/crm.html'); assert.deepEqual([...R.ANOTA_EN_PAINITA].sort(), ['ptBorrarNota', 'ptGuardarNota']);
    R.ANOTA_EN_PAINITA.forEach(n => { assert.equal(R.esDeMirar(n), false, n + ' no es de mirar'); assert.equal(R.codigoDeMirar(n + '(1)'), true); assert.match(CRM, new RegExp('function ' + n + '\\(')); });
    assert.equal(R.codigoDeMirar('ptGuardarNota();guardar()'), false, 'una de estas no abre la puerta a otra'); assert.equal(R.codigoDeMirar('CarteraPainita.abrirLote()'), false);
  });
  test('las fotos van con la sesión en la cabecera; si venció, se renueva una vez', async () => {
    const T = await abrir({ celular: true }); T.N.antes.foto = (c, cfg) => cfg.headers.Authorization === 'Bearer sesion-2' ? null : { estado: 401, cuerpo: { ok: false, motivo: 'sin_sesion' } };
    await T.abrirFicha(1); await T.toca(T.ficha(), /Fotos/); await asentar(30); assert.equal((T.h('ptFotos').match(/<img/g) || []).length, 3); T.N.pedidos.filter(p => p.nombre === 'foto').forEach(p => assert.equal('clave' in p.cuerpo, false));
  });
  test('sin señal y sin la base: lo dice con las palabras del celular', async () => {
    let T = await abrir({ celular: true, sinAbrir: true }); T.N.antes.cartera = () => 'red'; T.ev("irA('painita')"); await asentar(20); assert.match(T.pestana(), /No pude preguntarle a la nube/);
    T = await abrir({ celular: true, sinAbrir: true }); T.N.antes.cartera = () => 404; T.ev("irA('painita')"); await asentar(20); assert.match(T.pestana(), /todavía no tiene encendida la cartera de Painita/); assert.doesNotMatch(T.pestana(), require('./textos-de-pantalla').TECNICO);
    T = await abrir({ celular: true, sinAbrir: true }); T.N.antes.cartera = () => 401; T.ev("irA('painita')"); await asentar(20); assert.match(T.pestana(), /sesión/i); assert.doesNotMatch(T.pestana(), /Ajustes/);
  });
});

/* ============================================================================
 * 9. LO QUE NO SE TOCA
 * ========================================================================== */
describe('lo que no se toca', () => {
  test('la cartera, el tablero y los créditos de Tu Garantía dan lo mismo con y sin Painita', async () => {
    const con = await abrir(), sin = await abrir({ sinPainita: true }); await con.abrirFicha(1); con.ev('cerrarModal()');
    const foto = T => { T.ev("irA('dash')"); T.ev('render()'); return { db: T.ev('JSON.stringify(DB)'), pinta: Object.keys(T.P.elems).filter(k => !/^(pt|v-|nav|m(Title|Body)$|modal|nuevo|pinInput)/.test(k)).sort().map(k => k + '=' + T.P.elems[k].innerHTML + '|' + T.P.elems[k].textContent) }; };
    const a = foto(con), b = foto(sin); assert.equal(a.db, b.db); const de = l => Object.fromEntries(l.map(x => [x.split('=')[0], x])), A = de(a.pinta), B = de(b.pinta);
    Object.keys(B).forEach(k => assert.equal(A[k], B[k], k + ' cambió')); assert.ok(Object.keys(B).length > 20); assert.doesNotMatch(a.pinta.join(''), /Quiroga|Painita/);
  });
  test('el equipo no la tiene: sin la entrada de Joan no pregunta nada', async () => {
    const T = await abrir({ sinEntrar: true }); T.ev("irA('painita')"); T.ev('ptFicha(1)'); await asentar(20); assert.equal(T.N.pedidos.length, 0);
    assert.match(LEER('panel/crm.html'), /if\(window\.CarteraPainita && !CARTERA_EQUIPO\) CarteraPainita\.configurar\(prestadoAPainita\(\)\)/);
  });
  test('el módulo no escribe en el disco, no manda mensajes y no conoce el motor', () => {
    const codigo = LEER('panel/cartera-painita.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(codigo, /localStorage|sessionStorage|indexedDB|wa\.me|MotorReglas|PuenteTuGarantia|\bDB\b|console\.log/);
  });
  test('el menú la tiene después de Cobranzas, y el celular la deja en «Más»', () => {
    const CRM = LEER('panel/crm.html'), i = t => CRM.indexOf('class="navbtn" data-v="' + t + '"'); assert.ok(i('cobranzas') > 0 && i('cobranzas') < i('painita') && i('painita') < i('tumipay')); const v = (/<script src="cartera-painita\.js(\?v=\d+)?"><\/script>/.exec(CRM) || ['', 'no la carga'])[1] || ''; assert.ok(LEER('sw.js').includes("'panel/cartera-painita.js" + v + "'"), 'la precarga no es la que pide el CRM: ' + v);
  });
  test('el repositorio es público: aquí no hay direcciones de afuera, ni porcentajes, ni celulares que puedan ser de alguien', () => {
    const deBase = fs.readdirSync(path.join(RAIZ, 'base')).filter(x => /painita/.test(x)).map(x => 'base/' + x), dePruebas = fs.readdirSync(__dirname).filter(x => /^painita/.test(x)).map(x => 'pruebas/' + x), deFuncion = fs.readdirSync(path.join(RAIZ, 'supabase', 'functions', 'painita-foto')).map(x => 'supabase/functions/painita-foto/' + x);
    const todos = ['panel/cartera-painita.js'].concat(deBase, dePruebas, deFuncion); assert.ok(todos.length >= 8, todos.join(', '));
    todos.forEach(a => { const t = LEER(a);
      (t.match(/https?:\/\/[a-z0-9.-]+/gi) || []).forEach(u => assert.match(u, /^https?:\/\/([\w-]+\.)*(ejemplo\.com|tugarantia\.net|supabase\.co|localhost|127\.0\.0\.1|b\.com)$|^https?:\/\/[\w.-]*(prueba|inventad)[\w.-]*$|^https?:\/\/a$/i, a + ' lleva a ' + u));
      assert.doesNotMatch(t, /\d\s?%\s*(diari|al d|mensual|anual|efectiv)/i, a + ' escribe una tasa'); (t.match(/\b3\d{9}\b/g) || []).forEach(c => assert.match(c, /^(399|3112457788$|3129995127$|3001112233$)/, a + ' trae el celular ' + c));
      assert.doesNotMatch(t, /Joan:\s*«/, a + ' cita lo que pidió Joan'); });
    /* Lo que Joan pidió se cuenta sin citarlo, también donde se cuenta el cambio. */
    [['panel/crm.html', '💎 CARTERA PAINITA — 22-dic-2026', '</section>'], ['sw.js', '💎 CARTERA PAINITA, LOS CLIENTES', 'PARA DESHACER']].forEach(x => { const t = LEER(x[0]), i = t.indexOf(x[1]); assert.ok(i > 0, x[0]); assert.doesNotMatch(t.slice(i, t.indexOf(x[2], i)), /«/, x[0] + ' cita lo que pidió Joan'); });
  });
});

/* ============================================================================
 * 10. SE ENCUENTRA DONDE SE BUSCA — 25-dic-2026
 * La pestaña llevaba dos días publicada y el resto del CRM no la nombraba: quien
 * buscaba a alguien de Painita en 📇 Bases, en Clientes o en el buscador del menú
 * leía «nadie coincide», y era verdad a medias. Lo que no se encuentra no existe.
 * ========================================================================== */
describe('se encuentra donde se busca', () => {
  const buscar = async (T, campo, que) => { T.poner(campo, que); T.ev(campo === 'buscaGlobal' ? 'pintarBusqueda()' : 'renderClientes()'); await asentar(6); return T.h(campo === 'buscaGlobal' ? 'buscaRes' : 'tblClientes'); };
  test('📇 Bases dice dónde están, y un toque los abre', async () => {
    const T = await abrir({ sinAbrir: true }); T.ev("irA('bases')"); await asentar(6);
    assert.match(T.ve('ptEnBases'), /Los clientes de Painita no están aquí/); assert.equal(T.N.cuantos('cartera'), 0, 'mirar Bases no pregunta por Painita');
    await T.toca(T.h('ptEnBases'), /Cartera Painita/); assert.equal(T.ev('_vistaCRM'), 'painita'); assert.equal(T.N.cuantos('cartera'), 1); assert.deepEqual(T.filas(), [1, 2, 3, 5, 4, 6]);
    /* Y los muestra a todos, aunque allá hubiera quedado un nombre buscado. */
    T.poner('ptBusca', 'karen'); T.ev('ptBuscar()'); assert.deepEqual(T.filas(), [5]); T.ev("irA('bases')"); await T.toca(T.h('ptEnBases'), /Cartera Painita/);
    assert.deepEqual(T.filas(), [1, 2, 3, 5, 4, 6]); assert.equal(T.de('ptBusca').value, '');
  });
  test('en 📇 Bases está arriba, antes de los prospectos', () => {
    const CRM = LEER('panel/crm.html'), i = t => CRM.indexOf(t); assert.ok(i('id="v-bases"') < i('id="ptEnBases"') && i('id="ptEnBases"') < i('id="kpiBases"'));
  });
  test('el buscador del menú ofrece buscarlo en Painita, y llega con el nombre ya buscado', async () => {
    const T = await abrir({ sinAbrir: true }), h = await buscar(T, 'buscaGlobal', 'castaño'); assert.match(visible(h), /Nadie con eso/); assert.match(visible(h), /💎 Buscar en Painita «castaño»/); assert.equal(T.N.cuantos('cartera'), 0, 'escribir no pregunta nada');
    await T.toca(h, /en Painita/); assert.equal(T.ev('_vistaCRM'), 'painita'); assert.deepEqual(T.filas(), [2]); assert.match(T.h('ptCuerpo'), /id="ptBusca"[^>]*value="castaño"/);
    assert.equal(T.de('buscaGlobal').value, ''); assert.equal(T.h('buscaRes'), '', 'la lista del menú se cierra');
  });
  test('con la cartera ya traída no la pide otra vez, y el campo de allá queda con lo nuevo', async () => {
    const T = await abrir(); T.poner('ptBusca', 'karen'); T.ev('ptBuscar()'); assert.deepEqual(T.filas(), [5]); await T.toca(await buscar(T, 'buscaGlobal', cel(14)), /en Painita/);
    assert.deepEqual(T.filas(), [4]); assert.equal(T.de('ptBusca').value, cel(14)); assert.equal(T.N.cuantos('cartera'), 1);
  });
  test('quien sí es cliente de Tu Garantía sale de primero: Enter abre su ficha, no Painita', async () => {
    const T = await abrir({ sinAbrir: true }), h = await buscar(T, 'buscaGlobal', 'rincón'), a = acciones(h); assert.match(a[0], /abrirDesdeBusqueda\('C1'\)/); assert.match(a[a.length - 1], /irAPainita\('buscaGlobal'\)/); assert.doesNotMatch(visible(h), /Nadie con eso/);
  });
  test('en Clientes, con algo escrito, también; sin nada escrito no estorba', async () => {
    const T = await abrir({ sinAbrir: true }); assert.doesNotMatch(await buscar(T, 'buscaCliente', ''), /Painita/); assert.match(visible(await buscar(T, 'buscaCliente', 'rincón')), /Carlos Rincón.*Buscar «rincón» en Painita/);
    const h = await buscar(T, 'buscaCliente', 'lemus'); assert.match(visible(h), /Nadie coincide con «lemus»/); await T.toca(h, /en Painita/); assert.deepEqual(T.filas(), [3]);
  });
  test('si la nube no contesta, lo escrito espera: al actualizar sale esa persona', async () => {
    const T = await abrir({ sinAbrir: true }); T.N.antes.cartera = () => 'red'; await T.toca(await buscar(T, 'buscaGlobal', 'ospina'), /en Painita/); assert.match(T.pestana(), /No pude preguntarle a la nube/);
    T.N.antes.cartera = null; await T.toca(T.h('ptCabeza'), /Actualizar/); assert.deepEqual(T.filas(), [4]);
  });
  test('lo que se escribe se ve como texto y nunca entra en el botón', async () => {
    const T = await abrir({ sinAbrir: true }), malo = "<img src=x onerror=alert(1)>');alert(2);('";
    for (const campo of ['buscaGlobal', 'buscaCliente']) { const h = await buscar(T, campo, malo); assert.doesNotMatch(h, /<img/); acciones(h).filter(a => /Painita/.test(a)).forEach(a => assert.equal(a, "irAPainita('" + campo + "')")); assert.ok(acciones(h).some(a => /irAPainita/.test(a))); }
  });
  test('el equipo no la ve en ninguna parte, y sin la pieza de Painita tampoco sale un botón que no abre nada', async () => {
    const T = await abrir({ sinAbrir: true }); T.ev("CARTERA_EQUIPO = { yo: { nombre: 'Ana Inventada', rol: 'asesor' }, gente: [] }"); T.ev('renderBases()');
    const S = await abrir({ sinAbrir: true, sinPainita: true }); S.ev('renderBases()');
    for (const x of [T, S]) { assert.equal(x.h('ptEnBases'), ''); assert.doesNotMatch(await buscar(x, 'buscaGlobal', 'castaño'), /Painita/); assert.doesNotMatch(await buscar(x, 'buscaCliente', 'castaño'), /Painita/); }
  });
  test('en el celular el botón corre, y quien abre Bases allá lee que Painita sí se ve', async () => {
    assert.equal(R.codigoDeMirar("irAPainita('buscaGlobal')"), true); assert.match(R.tapaDe('bases'), /Los clientes de Painita sí se ven aquí, en «💎 Cartera Painita»/);
    const T = await abrir({ celular: true, sinAbrir: true }); await T.toca(await buscar(T, 'buscaGlobal', 'quiroga'), /en Painita/); assert.deepEqual(T.filas(), [1]);
  });
});
