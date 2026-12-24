'use strict';
/* ==========================================================================
 * «🧪 BORRAR Y REPETIR» MIRA LA CÉDULA ANTES DE BORRAR — 3 de diciembre de 2026
 *
 * El botón de cada fila de Registrados (panel/crm.html, borrarParaProbar)
 * llama a borrar_cuenta_de_pruebas (base/20260922e). Esa función no borra
 * solo lo del celular: toma la cédula del registro MÁS RECIENTE de ese
 * celular y se lleva también el chat y las solicitudes de esa cédula. Y
 * registrar_abierto acepta una cédula que ya es de otra persona (solo la
 * marca). Así que, sin revisar, un registro hecho con la cédula de un cliente
 * de la cartera le borraba a ese cliente su chat (que es prueba de cobranza)
 * y sus solicitudes, mientras la pregunta decía «su chat», como si fuera de
 * quien se borraba.
 *
 * Desde la v174, «Borrar todo lo de prueba» del laboratorio del chat revisa
 * eso antes. Este botón usa LA MISMA revisión (LaboratorioChat.revisarCedulaDelCelular),
 * sin copiarla. Lo que vigila este archivo es el botón de verdad: crm.html
 * entero en el banco (banco-panel.js), con una nube de mentira que contesta
 * listar_registros, chat_conversaciones y borrar_cuenta_de_pruebas, y la
 * cartera cargada. El número no es un 399: el botón existe para que Joan
 * repita el registro con un número de verdad, y eso tiene que seguir
 * funcionando.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { TECNICO } = require('./textos-de-pantalla.js');
const { abrirPanel } = require('./banco-panel.js');

const CEL = '3101234567';
const CARTERA = {
  socios: [{ id: 's1', nombre: 'María Pérez', telefono: '3001112233', whatsappIgual: true, cedula: '52111222' }],
  prestamos: [], config: { negocio: 'Tu Garantía' }
};
const registro = (cedula, extra) => Object.assign(
  { id: 1, telefono: CEL, cedula, nombre: 'Ana Prueba', creado_en: '2026-12-02T10:00:00Z' }, extra || {});

/* Espera a que se asienten las promesas de la página. El banco no corre
   temporizadores (setTimeout no hace nada), así que bastan unas vueltas. */
const asentar = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); };

/* `o.registros(estado, vuelta)`: lo que contesta listar_registros para ese
   estado; `vuelta` es cuántas preguntas se le han hecho a Joan (0 antes de la
   pregunta, 1 después). `o.conversaciones`: lo que contesta chat_conversaciones.
   `o.usada`: la cédula que la base dice que usó. `o.responde`: lo que Joan
   contesta a la pregunta. `o.falla`: la función que contesta un 500. */
function montar(o) {
  const op = o || {};
  const almacen = { joan_socios_sb: JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'a', clave: 'k' }) };
  const llamadas = [], preguntas = [];
  const contesta = (estado, cuerpo) => ({
    ok: estado < 400, status: estado,
    text: () => Promise.resolve(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)),
    json: () => Promise.resolve(cuerpo)
  });
  const P = abrirPanel(Object.assign({ almacen, red: (url, cfg) => {
    const fn = String(url).split('/rpc/')[1] || String(url);
    let cuerpo = null;
    try { cuerpo = JSON.parse((cfg && cfg.body) || 'null'); } catch (e) { cuerpo = null; }
    llamadas.push({ fn, cuerpo });
    if (op.falla === fn) return Promise.resolve(contesta(500, 'se cayó'));
    if (fn === 'listar_registros') {
      return Promise.resolve(contesta(200, op.registros ? op.registros(cuerpo.p_estado, preguntas.length) : []));
    }
    if (fn === 'chat_conversaciones') return Promise.resolve(contesta(200, op.conversaciones || []));
    if (fn === 'pension_borrar') return Promise.resolve(contesta(200, { ok: true, archivos: 0 }));
    if (fn === 'borrar_cuenta_de_pruebas') {
      return Promise.resolve(contesta(200, { ok: true, celular: CEL, cedula: op.usada || '', cuenta: 1, fotos: 2,
        registros: 1, solicitudes: 0, mensajes: 3, desvinculados: 0 }));
    }
    return Promise.resolve(contesta(200, []));
  } }, op.banco || {}));
  P.cargarCartera(CARTERA);
  P.ctx.confirm = t => { preguntas.push(String(t)); return op.responde !== false; };
  P.ctx._avisos = [];
  return {
    P, preguntas,
    /* Solo lo que pasó desde que se tocó el botón (el arranque también habla con la nube). */
    tocar: async (cel, nombre) => {
      llamadas.length = 0;
      P.ev('borrarParaProbar(' + JSON.stringify(cel || CEL) + ', ' + JSON.stringify(nombre == null ? 'Ana Prueba' : nombre) + ')');
      await asentar();
    },
    llamadas: () => llamadas.map(x => x.fn),
    borro: () => llamadas.some(x => x.fn === 'borrar_cuenta_de_pruebas'),
    avisos: () => P.ctx._avisos.slice()
  };
}

describe('«🧪 Borrar y repetir» mira con qué cédula se registró, antes de borrar', () => {

  test('con la cédula de un cliente de la cartera: ni pregunta ni borra, y dice de quién es', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('52111222')] : []) });
    await B.tocar();
    assert.equal(B.preguntas.length, 0, 'preguntó «¿Lo borro?» con la cédula de una clienta');
    assert.ok(!B.borro(), 'borró: se llevaba el chat y las solicitudes de María Pérez');
    assert.equal(B.avisos().length, 1);
    assert.match(B.avisos()[0],
      /^No lo borro: Ana Prueba \(3101234567\) se registró con la cédula 52111222, que es de María Pérez \(tu cartera\)\./);
    assert.match(B.avisos()[0], /se llevaría también el chat y las solicitudes de esa cédula/);
    assert.match(B.avisos()[0], /Si solo quieres sacarlo de la lista, tócale ✕\.$/);
    assert.doesNotMatch(B.avisos()[0], /cliente de prueba/, 'habla del laboratorio, no de esta persona');
  });

  test('con una cédula que no es de nadie: pregunta diciendo lo que revisó, vuelve a mirar y borra', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []), usada: '777' });
    await B.tocar();
    assert.equal(B.preguntas.length, 1);
    const p = B.preguntas[0];
    assert.match(p, /BORRAR la cuenta de Ana Prueba \(3101234567\)/);
    assert.match(p, /Se registró con la cédula 777: con ella se van también el chat y las solicitudes que cuelguen de esa cédula/);
    assert.match(p, /No la encontré en la cartera de este computador, ni en tus conversaciones, ni en otro registro de la nube; sus solicitudes no las alcanzo a revisar\./);
    assert.match(p, /Si esa cédula no es de Ana Prueba, no lo borres\./);
    assert.match(p, /NO se borra su ficha de cliente/, 'se perdió lo que ya decía la pregunta');
    const i = B.llamadas().indexOf('borrar_cuenta_de_pruebas');
    assert.ok(i > 0, 'no borró');
    assert.equal(B.llamadas().slice(0, i).filter(f => f === 'chat_conversaciones').length, 2,
      'no volvió a mirar después de la pregunta');
    assert.match(B.avisos()[0], /^Listo, Ana Prueba puede volver a registrarse con el 3101234567\./);
    assert.match(B.avisos()[0], /mensajes del chat, con las fotos que llevaran: 3/);
    assert.doesNotMatch(B.avisos()[0], /OJO/);
  });

  test('sin cédula: la pregunta dice que todo lo que se borra cuelga de su número', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('')] : []) });
    await B.tocar();
    assert.match(B.preguntas[0], /Se registró sin cédula: todo lo que se borra cuelga de su número, el 3101234567\./);
    assert.ok(B.borro());
  });

  test('con la cédula del registro de OTRO celular: no borra', async () => {
    const B = montar({ registros: e => (e === 'nuevo'
      ? [registro('777'), { id: 2, telefono: '3005556666', cedula: '777', nombre: 'Otra Persona', creado_en: '2026-11-30T10:00:00Z' }]
      : []) });
    await B.tocar();
    assert.ok(!B.borro());
    assert.match(B.avisos()[0], /que es de Otra Persona \(otro registro, celular 3005556666\)/);
  });

  test('con una cédula que ya tiene conversación en el chat: no borra', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []),
                       conversaciones: [{ cedula: '777', nombre: 'Pedro Chat' }] });
    await B.tocar();
    assert.ok(!B.borro());
    assert.match(B.avisos()[0], /que ya tiene una conversación en tu chat \(Pedro Chat\)/);
  });

  test('con un documento que tiene forma de OTRO celular: no borra', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('3009998888')] : []) });
    await B.tocar();
    assert.ok(!B.borro());
    assert.match(B.avisos()[0], /se registró con el documento 3009998888, que tiene forma de celular/);
  });

  test('con más registros de los que la nube deja revisar (200 en «descartado»): no borra, y dice por qué', async () => {
    const muchos = Array.from({ length: 200 }, (_, k) => ({ id: 100 + k, telefono: '3200000' + String(k).padStart(3, '0'),
      cedula: String(9000 + k), creado_en: '2026-11-01T10:00:00Z' }));
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : e === 'descartado' ? muchos : []) });
    await B.tocar();
    assert.ok(!B.borro());
    assert.match(B.avisos()[0], /tienes más registros en «descartado» de los que la nube me deja revisar de una vez \(200 por estado\)/);
  });

  test('si mientras Joan leía cambió el registro: no borra, y lo dice', async () => {
    const B = montar({ registros: (e, vuelta) => (e === 'nuevo' ? [registro(vuelta === 0 ? '' : '888')] : []) });
    await B.tocar();
    assert.equal(B.preguntas.length, 1);
    assert.match(B.preguntas[0], /Se registró sin cédula/);
    assert.ok(!B.borro(), 'borró con una cédula que Joan no vio');
    assert.match(B.avisos()[0], /No lo borro: mientras te preguntaba cambió el registro de Ana Prueba \(ahora la cédula es 888\)/);
  });

  test('si en la segunda mirada la cédula resulta de un cliente: no borra', async () => {
    const B = montar({ registros: (e, vuelta) => (e === 'nuevo' ? [registro(vuelta === 0 ? '' : '52111222')] : []) });
    await B.tocar();
    assert.ok(!B.borro());
    assert.match(B.avisos()[0], /que es de María Pérez \(tu cartera\)/);
  });

  test('si la base dice que usó OTRA cédula, el aviso lo dice con OJO', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []), usada: '999' });
    await B.tocar();
    assert.ok(B.borro());
    assert.match(B.avisos()[0], /OJO: para borrar, la nube usó la cédula 999, que no es la que revisé/);
  });

  test('si la base usó el mismo número escrito con 57 delante, no hay OJO', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('57' + CEL)] : []), usada: '57' + CEL });
    await B.tocar();
    assert.ok(B.borro());
    assert.doesNotMatch(B.avisos()[0], /OJO/);
  });

  test('si Joan dice que no, no borra; y el botón vuelve a servir', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []), responde: false });
    await B.tocar();
    assert.ok(!B.borro());
    await B.tocar();
    assert.equal(B.preguntas.length, 2, 'después de un «no», el botón quedó muerto');
  });

  test('dos toques seguidos mientras revisa: una sola pregunta y un solo borrado', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []), usada: '777' });
    B.P.ev('borrarParaProbar(' + JSON.stringify(CEL) + ', "Ana Prueba"); borrarParaProbar(' + JSON.stringify(CEL) + ', "Ana Prueba")');
    await asentar();
    assert.equal(B.preguntas.length, 1);
    assert.equal(B.avisos().filter(a => /^Listo/.test(a)).length, 1);
  });

  test('si la nube falla al revisar: no borra', async () => {
    const B = montar({ registros: () => [], falla: 'chat_conversaciones' });
    await B.tocar();
    assert.ok(!B.borro());
    assert.equal(B.preguntas.length, 0);
    assert.match(B.avisos()[0], /^No lo borro: no pude revisar con qué cédula se registró/);
  });

  test('lo que queda en 💬 Chat con ese número se dice, sin mandar a borrarlo', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []), usada: '777',
      conversaciones: [{ cedula: '0' + CEL, nombre: '' }, { cedula: '52111222', nombre: 'María Pérez', celular: CEL }] });
    await B.tocar();
    const quedan = /En 💬 Chat se quedan 2 conversaciones con este número que este botón no alcanza: la del número 3101234567 que sale «sin juntar» y «María Pérez»\./;
    assert.match(B.preguntas[0], quedan);
    assert.match(B.avisos()[0], quedan);
    /* El número es de una persona de verdad: esas conversaciones pueden ser
       de un cliente (prueba de cobranza). No se manda a borrarlas. */
    assert.doesNotMatch(B.preguntas[0] + B.avisos()[0], /Borrar la conversación/);
  });

  test('un número que no es celular colombiano no llega a la nube', async () => {
    const B = montar({ registros: () => [] });
    await B.tocar('1234567890');
    assert.ok(!B.llamadas().includes('listar_registros'));
    assert.ok(!B.borro());
    assert.match(B.avisos()[0], /no tiene un celular colombiano/);
  });
});

describe('sin la revisión, el botón no borra', () => {

  test('si no llegó panel/laboratorio-chat.js', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []), banco: { sinLabChat: true } });
    await B.tocar();
    assert.ok(!B.borro());
    assert.equal(B.preguntas.length, 0);
    assert.match(B.avisos()[0], /^No borro: esta página no cargó completa, y falta justo la parte que revisa con qué cédula se registró\..*Recárgala/);
    assert.doesNotMatch(B.avisos()[0], TECNICO);
  });

  test('si llegó el de antes, sin la revisión para cualquier celular (la caché del primer F5)', async () => {
    const B = montar({ registros: e => (e === 'nuevo' ? [registro('777')] : []) });
    const viejo = Object.assign({}, B.P.ctx.LaboratorioChat);
    delete viejo.revisarCedulaDelCelular;
    B.P.ctx.LaboratorioChat = viejo;
    await B.tocar();
    assert.ok(!B.borro());
    assert.match(B.avisos()[0], /^No borro: esta página no cargó completa/);
    assert.doesNotMatch(B.avisos()[0], TECNICO);
  });
});
