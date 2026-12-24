'use strict';
/* ===========================================================================
 * «VER LA APP COMO LA VE ÉL» MIRA Y NO TOCA — 24 de diciembre de 2026
 *
 * Joan abre desde su CRM la app con la cuenta de un cliente. El pase sirve una vez, un
 * minuto y en este mismo navegador; lo que se vigila aquí es lo demás: que desde esa vista
 * no se escriba la cartera ni salga nada a nombre del cliente. En vez de confiar en una
 * lista de botones escrita a mano, se recogen los que la app pinta y se tocan todos.
 * Lo del CRM en el celular (tampoco escribe la cartera) está en crm-remoto.test.js.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { abrirSocio } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');
const VC = require('../app/ver-como.js');

const dia = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const CARTERA = JSON.stringify({
  socios: [{ id: 'C2', numero: 8, nombre: 'Beto Comparte', cedula: '52111222', telefono: '3005556666' }],
  prestamos: [{ id: 'P1', socioId: 'C2', monto: 200000, capital: 200000, fechaInicio: dia(-5), fecha: dia(-5), corte: dia(10), estado: 'activo', tipo: 'quincenal', pagos: [] }]
});
const PESTANAS = ['inicio', 'calc', 'pista', 'garantia', 'historial', 'chat'];

async function abrir(mas) {
  const local = Object.assign({ joan_socios_v1: CARTERA }, mas);
  const pase = VC.crear({ setItem: (k, v) => { local[k] = v; } }, 'C2', Date.now());
  const A = abrirSocio({ hash: '#v=' + pase, local, red: () => ({ status: 200, cuerpo: { ok: true } }) });
  await asentar();
  assert.equal(A.ev('S && S.origen'), 'panel', 'el pase no abrió la vista: esta prueba no miraría nada');
  return A;
}
/* Lo que haría un toque: todo lo que la app pintó con onclick, onchange, oninput u onsubmit. */
function toques(A) {
  const t = new Set();
  Object.keys(A.elems).forEach(id => {
    for (const m of String(A.elems[id].innerHTML || '').matchAll(/\bon(?:click|change|input|submit)="([^"]+)"/g)) {
      t.add(m[1].replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    }
  });
  return [...t];
}
async function tocar(A, codigo) {
  try { A.ev('(function () { ' + codigo + ' }).call({ value: "1", checked: true, files: [] })'); } catch (e) { /* le faltó una casilla: igual no escribió */ }
  await asentar();
}
function nadaCambio(A, tras) {
  assert.equal(A.local.d.joan_socios_v1, CARTERA, 'cambió la cartera de Joan con «' + tras + '»');
  assert.deepEqual(A.llamadas.map(x => x.metodo + ' ' + x.url), [], 'salió algo a la nube con «' + tras + '»');
}

describe('desde la vista de Joan', () => {
  test('ningún botón de ninguna pestaña escribe la cartera ni manda nada', async () => {
    let A = await abrir(), tocados = 0;
    nadaCambio(A, 'abrir');
    for (const p of PESTANAS) {
      const ir = async () => {
        if (!A.ev('!!S')) A = await abrir();   // el toque de antes cerró la vista («Salir»)
        A.ev("irA('" + p + "')"); await asentar();
        nadaCambio(A, p);
      };
      await ir();
      for (const codigo of toques(A)) {
        await ir();
        await tocar(A, codigo);
        nadaCambio(A, p + ': ' + codigo);
        tocados++;
      }
    }
    assert.ok(tocados >= 15, 'solo encontró ' + tocados + ' botones: algo no se pintó');
  });

  test('ni llamando de frente a lo que pide, escribe, acepta o cambia', async () => {
    for (const f of ['pedirCredito()', 'mandarSolicitud(200000)', 'pedirDesdeInicio()', 'pedirDesdeLaApp()', 'mandarPerfil()', 'chatEnviar()', 'cambiarClave()', 'cerrarAvisoResponsable()', 'aceptarAutorizacion()']) {
      const A = await abrir();
      ['pcVieja', 'pcNueva', 'pcNueva2', 'chTexto', 'chatTexto'].forEach(id => { A.elem(id).value = 'Una.Clave9'; });
      assert.equal(A.ev('typeof ' + f.split('(')[0]), 'function', f + ' ya no existe: corrige la lista');
      await tocar(A, f);
      nadaCambio(A, f);
    }
  });

  test('si en este computador quedó abierta la cuenta de otro cliente, la vista no la usa', async () => {
    const otra = JSON.stringify({ access_token: 'tok-otra', refresh_token: 'ref-otra', expira_en: Date.now() + 3600e3, celular: '3000000999' });
    const A = await abrir({ socio_cuenta: otra });
    assert.equal(A.ev('SESION'), null, 'la vista de Joan cargó la sesión de otra persona');
    await tocar(A, 'mandarSolicitud(200000)');
    nadaCambio(A, 'mandarSolicitud');
  });

  test('el pase dura un minuto justo, y mirarlo lo gasta aunque no sirva', () => {
    const d = {}, a = { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = v; }, removeItem: k => { delete d[k]; } };
    assert.equal(VC.VIGENCIA_MS, 60000);
    const p1 = VC.crear(a, 'C2', 1000);
    assert.equal(VC.consumir(a, '#v=' + p1, 1000 + 59999), 'C2');
    assert.equal(VC.consumir(a, '#v=' + p1, 1000 + 1), null, 'sirvió dos veces');
    const p2 = VC.crear(a, 'C2', 1000);
    assert.equal(VC.consumir(a, '#v=' + p2, 1000 + 60000), null, 'sirvió pasado el minuto');
    assert.equal(d.joan_ver_como, undefined, 'el pase vencido se quedó guardado');
  });
});
