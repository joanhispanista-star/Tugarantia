'use strict';
/* ============================================================================
 * UNA FILA DE LA NUBE ES DE UNA SOLA PERSONA — 14-nov-2026; cerrado el 24-dic-2026
 *
 * Cada cliente vive en la nube en la fila de su cédula o, si no tiene, en la de
 * su celular, y la cuenta de su app queda junta con esa fila. Un número pasa de
 * una persona a otra y a alguien se le carga la cédula: aquí se prueba que, pase
 * lo que pase, la cuenta de uno nunca muestra la ficha de otro.
 *   · El CRM (planDeSubida y subirUna, panel/historiales-auto.js) hace esperar a
 *     la ficha que caería en la fila donde otra vive, y le dice a la nube dónde
 *     vivía la que cambia de llave (llave_anterior).
 *   · La nube (base/20261224_una_fila_una_persona.sql) mira de quién es cada fila
 *     antes de tocarla, aunque el CRM no lo sepa.
 *
 * Nombres y números de mentira. Se corre con el crm.html de verdad (banco-
 * panel.js) y historiales-auto.js de verdad. La NUBE de aquí es un MODELO en JS
 * de sincronizar_socios y de mi_cuenta: los mismos casos, contra el SQL de verdad
 * y un PostgreSQL de verdad, en una-fila-una-persona-postgres.test.js.
 * ==========================================================================*/
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { abrirPanel } = require('./banco-panel.js');
const { RAIZ, cartera } = require('./banco-nube-crm.js');
const { crear } = require('../panel/historiales-auto.js');
const UP = require('../panel/una-puerta.js');

const FUENTE_HIST = fs.readFileSync(path.join(RAIZ, 'panel/historiales-auto.js'), 'utf8');
const tick = () => new Promise(r => setImmediate(r));
async function ticks(n) { for (let i = 0; i < (n || 8); i++) await tick(); }
const dig = v => String(v == null ? '' : v).replace(/\D/g, '');

/* ---------------------------------------------------------- la nube (modelo) */
function nubeSQL(filas) {
  const N = { filas: {}, cortes: [], reloj: 0 };
  (filas || []).forEach(f => { N.filas[f.cedula] = Object.assign({ actualizado_en: ++N.reloj }, f); });
  const numero = d => { const c = String(((d || {}).socio || {}).codigo || ''); return /^CL-\d*[1-9]\d*$/.test(c) ? c : ''; };
  /* es_la_misma_ficha (base/20261224 §1), sin lo que mira por la cédula (el mismo celular, un nombre parecido), que aquí no hace falta. */
  const esLaMisma = (f, item) => UP.mismoNombre(f.nombre, item.nombre || 'Socio') ||
    (!!numero(f.datos) && numero(f.datos) === numero(item.datos));
  const suelta = f => { if (f.auth_vinculada_en != null) N.cortes.push({ fila: f.cedula, celular: f.auth_celular }); };
  /* preparar_fila_de_ficha (base/20261224 §2): la fila de esta llave, la de su celular y la de la última vez. */
  const preparar = (ident, cel, item) => {
    const ant = dig(item.llave_anterior) || null;
    [...new Set([ident, cel, ant])].filter(k => k && N.filas[k]).forEach(k => {
      const f = N.filas[k];
      if (esLaMisma(f, item)) {
        if (k === ident) return;
        delete N.filas[k];
        const alla = N.filas[ident];
        if (!alla) { N.filas[ident] = Object.assign(f, { cedula: ident }); return; }
        if (f.auth_vinculada_en != null && alla.auth_vinculada_en == null) {
          alla.auth_vinculada_en = f.auth_vinculada_en; alla.auth_celular = f.auth_celular; return;
        }
        suelta(f);
      } else if (k === ident || k === cel) { delete N.filas[k]; suelta(f); }
    });
  };
  N.sincronizar = lote => {
    let n = 0;
    for (const item of lote) {
      const cel = dig(item.telefono) || null;
      const ident = dig(item.cedula) || cel;
      if (!ident) continue;
      preparar(ident, cel, item);
      const nueva = { cedula: ident, celular: cel, nombre: item.nombre || 'Socio', datos: item.datos || {}, actualizado_en: ++N.reloj };
      N.filas[ident] = Object.assign({ auth_vinculada_en: null, auth_celular: null }, N.filas[ident], nueva);
      n++;
    }
    return n;
  };
  /* mi_cuenta (20260914b 180-205): la fila junta con el celular de la sesión. */
  N.miCuenta = cel => {
    const f = Object.values(N.filas).filter(x => x.auth_vinculada_en != null && x.auth_celular === cel)
      .sort((a, b) => b.actualizado_en - a.actualizado_en)[0];
    return f ? { vinculada: true, nombre: f.nombre } : { vinculada: false };
  };
  return N;
}

/* ------------------------------------------------- el CRM de verdad, montado */
function relojes(P) {
  const cola = []; let n = 0;
  P.ctx.setTimeout = (f, ms) => { const id = ++n; cola.push({ id, f, ms }); return id; };
  P.ctx.clearTimeout = id => { const i = cola.findIndex(x => x.id === id); if (i >= 0) cola.splice(i, 1); };
  P.ctx.setInterval = (f, ms) => { const id = ++n; cola.push({ id, f, ms, intervalo: true }); return id; };
  P.ctx.clearInterval = P.ctx.clearTimeout;
  return {
    disparar(ms) {
      const toca = cola.filter(x => x.ms === ms && !x.intervalo);
      toca.forEach(x => { cola.splice(cola.indexOf(x), 1); x.f(); });
      return toca.length;
    }
  };
}
function montar(o) {
  const N = o.nube, S = { lotes: [] };
  /* o.crmViejo: la página de antes del 24-dic-2026, que no decía dónde vivía cada ficha. */
  const comoLlega = l => o.crmViejo ? l.map(x => { const y = Object.assign({}, x); delete y.llave_anterior; return y; }) : l;
  const resp = (status, texto) => ({ ok: status >= 200 && status < 300, status, text: () => Promise.resolve(texto) });
  const red = (url, cfg) => {
    if (!/\/rest\/v1\/rpc\/sincronizar_socios$/.test(url)) return Promise.reject(new Error('sin red en el banco'));
    const cuerpo = JSON.parse(cfg.body);
    S.lotes.push(cuerpo.p_lote);
    return Promise.resolve(resp(200, String(N.sincronizar(comoLlega(cuerpo.p_lote)))));
  };
  const P = abrirPanel({ red });
  const t = relojes(P);
  P.cargarCartera(o.cartera);
  P.ev('_selloDesdeDisco(false)');
  P.almacen['joan_socios_sb'] = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: 'clave-de-prueba-bien-larga' });
  if (o.estado) P.almacen['joan_crm_historiales'] = JSON.stringify(o.estado);
  P.elems.modal.classList.contains = () => false;
  P.ctx._libro = o.libro;
  P.ctx._porCliente = o.porCliente || null;
  P.ev(`window.NubeCRM = { configurar: function () {}, apagar: function () {}, algoCambio: function () {}, accion: function () {},
    estado: function () { return { fase: 'lista', cinta: { fase: 'al-dia', clase: 'calma', l1: 'x', l2: '' } }; },
    libroAlDia: function () { return _libro; }, libroPorCliente: function () { return _porCliente; } };`);
  vm.runInContext(FUENTE_HIST, P.ctx, { filename: 'historiales-auto.js' });
  P.ev('document.getElementById("pinInput").value = (DB.config.pin = "482915")');
  P.ev('entrar()');
  return { P, S, t, N };
}
const listo = m => m.P.ev('HistorialesAuto.listo()');
async function primera(m) { m.t.disparar(5000); await listo(m); await ticks(); }
async function otraVuelta(m) { await m.P.ev('HistorialesAuto.vuelta(true)'); await listo(m); await ticks(); }
const llaves = m => m.S.lotes.flat().map(x => dig(x.cedula) || dig(x.telefono));

/* ------------------------------------------------------------ el escenario */
/* Socio 1 vivía en la nube con la llave 3000000002 (su celular de entonces,
   sin cédula) y su cuenta (la del 3000000002) está junta con ESA fila. Joan le
   cargó la cédula 1000001 y su celular nuevo 3000000009. Socio 2, sin cédula,
   tiene hoy el 3000000002 (la línea que compartían, o la que le quedó). */
function carteraCaraA() {
  const c = cartera(3, 1);
  c.socios[1].telefono = '3000000009';
  c.socios[2].cedula = '';
  c.socios[2].telefono = '3000000002';
  return c;
}
function carteraCaraB() {     // lo mismo, pero Socio 2 CON cédula
  const c = cartera(3, 1);
  c.socios[1].telefono = '3000000009';
  return c;
}
const ESTADO_C1_EN_R = { v: 1, socios: { C1: { h: 'vieja', c: '', g: '', k: '3000000002' } } };
const FILA_DE_SOCIO1 = () => nubeSQL([{ cedula: '3000000002', celular: '3000000002', nombre: 'Socio 1',
  datos: { de: 'Socio 1' }, auth_vinculada_en: '2026-11-01T15:00:00Z', auth_celular: '3000000002' }]);
const DISCUSION_C1 = { ok: false, motivo: 'en-discusion', congeladas: 2, clientes: { C1: { enDiscusion: true } } };
const UN_AJUSTE = { ok: false, motivo: 'en-discusion', congeladas: 1, clientes: {}, sinCliente: 1 };

describe('cara (a): la ficha SIN cédula cae en la fila (y la unión) de otra', () => {
  test('pura: con Socio 1 esperando (o.fuera), planDeSubida no deja viajar a Socio 2', () => {
    const H = crear({});
    const lote = [
      { socioId: 'C1', cedula: '1000001', telefono: '3000000009', nombre: 'Socio 1', datos: { a: 1 } },
      { socioId: 'C2', cedula: '', telefono: '3000000002', nombre: 'Socio 2', datos: { a: 2 } }
    ];
    const p = H._puro.planDeSubida(lote, ESTADO_C1_EN_R.socios, { fuera: { C1: true } });
    assert.deepEqual(p.enviar.map(e => e.id), [], 'Socio 2 viaja con la llave 3000000002, la fila donde vive Socio 1');
    assert.ok(p.chocan.some(c => c.id === 'C2' && c.motivo === 'fila'));
  });

  test('la vuelta real (23 en discusión, subida sin encender): la cuenta de Socio 1 no ve la ficha de Socio 2', async () => {
    const m = montar({ cartera: carteraCaraA(), estado: ESTADO_C1_EN_R, nube: FILA_DE_SOCIO1(),
      libro: { ok: false, motivo: 'en-discusion', congeladas: 2 }, porCliente: DISCUSION_C1 });
    await primera(m);
    assert.ok(m.S.lotes.length >= 1, 'precondición: la vuelta subió a los demás (cliente por cliente)');
    const ve = m.N.miCuenta('3000000002');
    assert.equal(ve.nombre, 'Socio 1', 'la cuenta de Socio 1 ve ahora la ficha de ' + ve.nombre + ' (su nombre, su deuda, su historial); subió: ' + llaves(m).join(','));
    assert.ok(!llaves(m).includes('3000000002'), 'subió un paquete con la llave 3000000002: ' + llaves(m).join(','));
    const c = m.P.ev('HistorialesAuto.estado()');
    assert.equal(c.plan.chocan, 1, 'la línea no cuenta a la que espera por la fila');
  });

  test('subirUna(Socio 2) (Joan la junta o le da clave nueva): no sube sobre la fila de Socio 1, y dice por qué', async () => {
    const m = montar({ cartera: carteraCaraA(), estado: ESTADO_C1_EN_R, nube: FILA_DE_SOCIO1(),
      libro: { ok: false, motivo: 'en-discusion', congeladas: 1 }, porCliente: UN_AJUSTE });
    await primera(m);
    assert.equal(m.S.lotes.length, 0, 'precondición: con un ajuste en discusión no sube nadie en la vuelta');
    const r = await m.P.ev("HistorialesAuto.subirUna('C2')");
    assert.equal(r.ok, false, 'subió: ' + JSON.stringify(r));
    assert.equal(r.fase, 'fila');
    assert.match(r.motivo, /Su celular es todavía la llave con que Socio 1 vive en la nube/);
    assert.equal(m.N.miCuenta('3000000002').nombre, 'Socio 1');
  });

  test('con la cartera ya comprobada (todos viajan, dos vueltas): la cuenta de Socio 1 se muda con él', async () => {
    const m = montar({ cartera: carteraCaraA(), estado: ESTADO_C1_EN_R, nube: FILA_DE_SOCIO1(),
      libro: { ok: true, motivo: 'al-dia' } });
    await primera(m);
    assert.equal(m.S.lotes.flat().find(x => dig(x.cedula) === '1000001').llave_anterior, '3000000002', 'no dijo dónde vivía');
    await otraVuelta(m);
    assert.ok(llaves(m).includes('3000000002'), 'precondición: en la segunda vuelta Socio 2 sí subió');
    assert.equal(m.N.miCuenta('3000000002').nombre, 'Socio 1', 'la cuenta de Socio 1 ve la ficha de Socio 2');
    assert.deepEqual(m.N.cortes, [], 'le soltó la cuenta, y era la misma persona');
    assert.equal(m.S.lotes[m.S.lotes.length - 1].some(x => x.llave_anterior), false, 'con la llave nueva confirmada no la vuelve a decir');
  });

  test('sin la huella de Socio 1 en este computador (un respaldo importado la borra): su cuenta queda suelta, no ve a Socio 2', async () => {
    const m = montar({ cartera: carteraCaraA(), nube: FILA_DE_SOCIO1(),
      libro: { ok: false, motivo: 'en-discusion', congeladas: 2 }, porCliente: DISCUSION_C1 });
    await primera(m);
    assert.ok(llaves(m).includes('3000000002'), 'precondición: Socio 2 subió');
    assert.deepEqual(m.N.miCuenta('3000000002'), { vinculada: false }, 'la cuenta de Socio 1 ve la ficha de Socio 2');
    assert.deepEqual(m.N.cortes, [{ fila: '3000000002', celular: '3000000002' }], 'no quedó anotado a quién se le soltó');
  });

  test('con el CRM de antes, que no dice dónde vivía cada ficha: igual', async () => {
    const m = montar({ cartera: carteraCaraA(), estado: ESTADO_C1_EN_R, nube: FILA_DE_SOCIO1(), crmViejo: true,
      libro: { ok: true, motivo: 'al-dia' } });
    await primera(m);
    await otraVuelta(m);
    assert.ok(llaves(m).includes('3000000002'), 'precondición: en la segunda vuelta Socio 2 sí subió');
    assert.deepEqual(m.N.miCuenta('3000000002'), { vinculada: false });
    assert.deepEqual(m.N.cortes, [{ fila: '3000000002', celular: '3000000002' }]);
  });

  test('pura: dónde vivía solo se dice al estrenar llave, y no cambia la huella del paquete', () => {
    const H = crear({});
    const lote = [{ socioId: 'C1', cedula: '1000001', telefono: '3000000009', nombre: 'Socio 1', datos: { a: 1 } }];
    const plan = regs => H._puro.planDeSubida(lote, regs, {});
    const primeraVez = plan({}).enviar[0], muda = plan(ESTADO_C1_EN_R.socios).enviar[0];
    assert.deepEqual(Object.keys(primeraVez.item).sort(), ['cedula', 'codigo', 'codigo_forzar', 'datos', 'nombre', 'telefono']);
    assert.equal(muda.item.llave_anterior, '3000000002');
    assert.equal(muda.rec.h, primeraVez.rec.h);
    assert.equal(muda.rec.k, '1000001');
    assert.equal('llave_anterior' in H._puro.planDeSubida(lote, { C1: muda.rec }, { manual: true }).enviar[0].item, false);
  });
});

describe('cara (b): la ficha CON cédula cuya mudanza lee la fila vieja de otra', () => {
  test('pura: si la otra viaja pero con OTRO celular, su mudanza no libera la fila: la ficha espera', () => {
    const H = crear({});
    const lote = [
      { socioId: 'C1', cedula: '1000001', telefono: '3000000009', nombre: 'Socio 1', datos: { a: 1 } },
      { socioId: 'C2', cedula: '1000002', telefono: '3000000002', nombre: 'Socio 2', datos: { a: 2 } }
    ];
    const p = H._puro.planDeSubida(lote, ESTADO_C1_EN_R.socios, {});
    assert.deepEqual(p.enviar.map(e => e.id), ['C1'], 'Socio 2 viaja y en la nube le corta la unión a Socio 1');
  });

  test('pura: si la otra viaja con ESE celular (su mudanza sí lee la fila), va antes aunque las dos estrenen llave', () => {
    const H = crear({});
    const lote = [
      { socioId: 'X', cedula: '1000003', telefono: '3000000002', nombre: 'Equis Uno', datos: { a: 1 } },
      { socioId: 'Y', cedula: '1000001', telefono: '3000000002', nombre: 'Ye Dos', datos: { a: 2 } }
    ];
    const regs = { X: { h: 'v', c: '', g: '', k: '3000000005' }, Y: { h: 'v', c: '', g: '', k: '3000000002' } };
    const orden = H._puro.planDeSubida(lote, regs, {}).enviar.map(e => e.id);
    assert.ok(orden.indexOf('Y') >= 0, 'Y no viajó: ' + orden.join(' -> '));
    assert.ok(orden.indexOf('X') < 0 || orden.indexOf('Y') < orden.indexOf('X'), 'X lee la fila de Y antes de que Y la mude: ' + orden.join(' -> '));
  });

  test('la vuelta real con todos viajando: a Socio 1 no se le corta la unión en la primera vuelta', async () => {
    const m = montar({ cartera: carteraCaraB(), estado: ESTADO_C1_EN_R, nube: FILA_DE_SOCIO1(),
      libro: { ok: true, motivo: 'al-dia' } });
    await primera(m);
    assert.deepEqual(m.N.cortes, [], 'la subida le cortó la unión a la cuenta de Socio 1');
  });

  test('y en la vuelta siguiente tampoco', async () => {
    const m = montar({ cartera: carteraCaraB(), estado: ESTADO_C1_EN_R, nube: FILA_DE_SOCIO1(),
      libro: { ok: true, motivo: 'al-dia' } });
    await primera(m);
    await otraVuelta(m);
    assert.deepEqual(m.N.cortes, [], 'la subida le cortó la unión a la cuenta de Socio 1');
    assert.equal(m.N.miCuenta('3000000002').nombre, 'Socio 1');
  });
});

