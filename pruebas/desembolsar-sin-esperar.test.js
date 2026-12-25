'use strict';
/* ============================================================================
 * DESEMBOLSAR SIN ESPERAR, Y BUSCAR A QUIEN NO TIENE FICHA — 19-dic-2026 (v183)
 *
 *   node --test pruebas/desembolsar-sin-esperar.test.js
 *
 * Joan, con una propuesta suya esperando respuesta: «no aparece el botón de
 * desembolsar […] agrégalo, no siempre voy a esperar a que acepte, la busco en
 * cliente y tampoco aparece».
 *
 * Lo que se prueba, con el CRM de verdad corriendo (banco-panel.js), el reloj
 * quieto en el 18-dic-2026 y una nube de mentira que anota cada llamada:
 *   1. «✓ Desembolsar sin esperar» sale en la propuesta de un solo pago que
 *      espera respuesta, y en ninguna otra.
 *   2. Antes del sí dice lo que falta; con el sí registra LO PROPUESTO, con el
 *      techo legal del recargo de hoy y la marca `sinAceptar`, y cierra la
 *      solicitud en la nube. Con el no, nada cambia.
 *   3. Quien todavía no tiene ficha: la ficha nace y el crédito también, sin
 *      perder la orden por el camino.
 *   4. La puerta de atrás sigue cerrada: sin la orden, o si ya no aplica.
 *   5. El crédito dice que se desembolsó sin aceptación, y su recargo no dice
 *      «aceptado».
 *   6. Los dos buscadores encuentran a quien pidió o se registró y sigue sin
 *      ficha, y dicen dónde están los demás.
 *
 * Todos los nombres, celulares y cédulas son inventados.
 * ==========================================================================*/
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const CLAVE = 'clave-de-prueba-bien-larga';
const AHORA = '2026-12-18T17:10:00-05:00';
const CEL = '3009990001';          // tiene ficha
const CEL_NUEVA = '3009990002';    // se registró y pidió: sin ficha
const CEL_REG = '3009990003';      // se registró y no ha pedido nada
const CREADA = '2026-12-18T20:00:00Z';
const plano = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const FICHA = () => ({ id: 'C1', numero: 1, nombre: 'Clienta Inventada', telefono: CEL, whatsappIgual: true,
  referencia: { nombre: '', telefono: '' }, gestiones: [], fechaRegistro: '2026-11-01T10:00:00Z' });
const PROPUESTA = extra => Object.assign({ por: 'joan', capital: 400000, costo_pct: 20, dias: 15, costo: 80000, total: 480000,
  fecha_pago: '2027-01-02', texto: '', creada_en: CREADA }, extra || {});
/* La que espera: pidió $400.000 a 30 días, su app le estimó $8.000 y la
   propuesta le cobra $80.000 a 15 días. */
const SOL = (id, extra) => Object.assign({ id, origen: 'nube', nombre: 'Clienta Inventada', cedula: CEL, celular: CEL,
  estado: 'contrapropuesta', app: 'tugarantia', capital: 400000, pedido_monto: 400000, producto: 'quincenal',
  registro_id: null, fecha_corte: '2027-01-17', creada_en: '2026-12-18T19:00:00Z',
  pedido: { origen: 'play', capital: 400000, fecha_pago: '2027-01-17', dias: 30,
    estimado: { costo: 8000, total: 408000, tasa: 0.02, cuando: '2026-12-18T19:00:00Z' } },
  contrapropuesta: PROPUESTA() }, extra || {});
const ACEPTADA = id => {
  const s = SOL(id, { estado: 'aceptada', aceptada_en: '2026-12-18T21:00:00Z' });
  s.contrapropuesta.condiciones = { version: '2026-10-22', aceptadas_en: '2026-12-18T21:00:00Z',
    lineas: [{ clave: 'recibes', k: 'Recibes', v: '$400.000' }, { clave: 'total', k: 'Total a pagar', v: '$480.000' }],
    tope_mora: null, base: { capital: 400000, total: 480000, fecha_pago: '2027-01-02', creada_en: CREADA } };
  s.destino_desembolso = { medio: 'nequi', numero: CEL, es_mia: true, propuesta: CREADA };
  return s;
};
/* La que no tiene ficha: la solicitud trae copiado lo que declaró. Sin cédula. */
const NUEVA = extra => SOL(52, Object.assign({ nombre: 'Nueva Inventada', cedula: CEL_NUEVA, celular: CEL_NUEVA, registro_id: 9,
  datos: { nombres: 'Nueva', apellidos: 'Inventada', celular: CEL_NUEVA, ciudad: 'Bogotá', correo: 'nueva@ejemplo.co' } }, extra || {}));
const REGISTRO = (id, nombre, tel, extra) => Object.assign({ id, nombre, cedula: '', telefono: tel, origen: 'abierto', estado: 'nuevo',
  creado_en: '2026-12-18T18:00:00Z', datos: { nombres: nombre.split(' ')[0], celular: tel, fotos_tomadas: 'selfie' }, huella: {} }, extra || {});

function nube(lista) {
  const marcas = [], vistas = [];
  const resp = (status, cuerpo) => ({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(cuerpo === undefined ? '' : JSON.stringify(cuerpo)), json: () => Promise.resolve(cuerpo) });
  const red = (url, cfg) => {
    const fn = (/\/rpc\/([a-z_]+)$/.exec(String(url)) || [])[1];
    let c = null; try { c = cfg && cfg.body ? JSON.parse(cfg.body) : null; } catch (e) { c = null; }
    vistas.push(fn);
    if (fn === 'listar_solicitudes_abiertas') return Promise.resolve(resp(200, lista().map(x => JSON.parse(JSON.stringify(x)))));
    if (fn === 'marcar_solicitud' || fn === 'marcar_registro') { marcas.push({ fn, c }); return Promise.resolve(resp(200, 1)); }
    if (fn === 'archivos_de_registro') return Promise.resolve(resp(200, { fotos: {}, huella: null }));
    if (/^listar_/.test(fn || '')) return Promise.resolve(resp(200, []));
    return Promise.resolve(resp(404, { message: 'no existe' }));
  };
  return { red, marcas, vistas };
}
async function montar(lista, cartera) {
  const N = nube(() => lista);
  const P = abrirPanel({ red: N.red, ahora: AHORA });
  P.almacen.joan_socios_sb = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: CLAVE });
  P.cargarCartera(Object.assign({ socios: [FICHA()], prestamos: [], config: { negocio: 'Tu Garantía' } }, cartera || {}));
  P.ev('traerSolicitudes(true)'); await asentar();
  const dicho = [];
  P.ctx.alert = m => { dicho.push('ALERT ' + String(m)); };
  return { P, N, dicho };
}
/* El confirm de mentira: anota cada pregunta y contesta con `responde(texto)`. */
const contestar = (P, dicho, responde) => { P.ctx.confirm = m => { dicho.push(String(m)); return responde(String(m)); }; };
const creditos = P => JSON.parse(P.ev('JSON.stringify(DB.prestamos)'));
const bandeja = P => P.elems.bandeja.innerHTML;
const filaDe = (P, id) => {
  const h = bandeja(P), fin = h.indexOf("descartarSolicitud('" + id + "')");
  assert.ok(fin > 0, 'no salió la fila de ' + id);
  return h.slice(h.lastIndexOf('<tr>', fin), h.indexOf('</tr>', fin));
};
const ORDEN = id => "crearDesdeSolicitud('" + id + "',null,{sinEsperar:true})";
const BOTON = id => new RegExp("crearDesdeSolicitud\\('" + id + "',null,\\{sinEsperar:true\\}\\)\"[^>]*>✓ Desembolsar sin esperar<");
const sinBienvenida = t => t.indexOf('bienvenida') < 0;

/* ======================================================================== */
describe('1. el botón sale en la propuesta de un solo pago que espera, y en ninguna otra', () => {
  test('esperando que acepte: «✓ Desembolsar sin esperar», al lado de «✏️ Cambiar propuesta», y no en rojo', async () => {
    const { P } = await montar([SOL(31)]);
    const f = filaDe(P, 31);
    assert.match(plano(f), /📨 Esperando que acepte/);
    assert.match(f, BOTON(31));
    assert.match(f, /editarContrapropuesta\('31'\)">✏️ Cambiar propuesta/);
    /* Lo que te toca hacer va en rojo; aquí lo que toca es esperar, y esto es la salida. */
    assert.match(f, /class="btn btn-ghost btn-sm" onclick="crearDesdeSolicitud\('31',null/);
    assert.doesNotMatch(f, /crearDesdeSolicitud\('31'\)/, 'salió también el botón de la aceptada');
  });

  test('el título del grupo dice que el botón existe', async () => {
    const { P } = await montar([SOL(31)]);
    assert.match(plano(bandeja(P)), /Falta que la acepten en su app\. Si ya te dijeron que sí por otro lado, «✓ Desembolsar sin esperar» registra el crédito con lo que les propusiste\./);
  });

  test('ni la nueva, ni la aceptada, ni la vencida, ni la pegada', async () => {
    const pegada = { origen: 'pegada', id: 'peg-1', nombre: 'Pegada Inventada', codigo: '', cedula: '', capital: 200000, tasa: 0.2,
      costo: 40000, total: 240000, fecha_corte: null, producto: 'quincenal', creada_en: '2026-12-18' };
    const { P } = await montar([
      SOL(41, { estado: 'nueva', contrapropuesta: null }),
      ACEPTADA(42),
      SOL(43, { contrapropuesta: PROPUESTA({ fecha_pago: '2026-12-10' }) })]);
    P.ev('_solicitudes = _solicitudes.concat([' + JSON.stringify(pegada) + ']); renderBandeja()');
    [41, 42, 43, 'peg-1'].forEach(id => assert.doesNotMatch(filaDe(P, id), /sinEsperar/, 'la ' + id + ' ofreció desembolsar sin esperar'));
    assert.match(filaDe(P, 42), /crearDesdeSolicitud\('42'\)">✓ Desembolsar</, 'la aceptada perdió su botón de siempre');
    assert.match(plano(filaDe(P, 43)), /Vencida: pagaba el/);
  });

  test('ni la de cuotas, ni la de garantía, ni la de dos cortes, ni la de PlataChat sin propuesta', async () => {
    const cuotas = [{ fecha: '2026-12-31', pct: 20, capital: 200000, costo: 80000, total: 280000 },
      { fecha: '2027-01-15', pct: 20, capital: 200000, costo: 40000, total: 240000 }];
    const { P } = await montar([
      SOL(61, { contrapropuesta: PROPUESTA({ cuotas, total: 520000, costo: 120000 }) }),
      SOL(62, { producto: 'respaldado', plazo_meses: 3, tasa: 0.02 }),
      SOL(63, { contrapropuesta: PROPUESTA({ cortes: 2, total: 560000 }) }),
      SOL(64, { app: 'platachat', estado: 'nueva', contrapropuesta: null })]);
    [61, 62, 63, 64].forEach(id => assert.equal(P.ev("puedeSinEsperar(_solicitudes.find(x=>String(x.id)==='" + id + "'))"), false, 'la ' + id));
    [61, 62, 63, 64].forEach(id => assert.doesNotMatch(filaDe(P, id), /sinEsperar/, 'la ' + id + ' ofreció desembolsar sin esperar'));
  });

  test('la de una cuenta sin juntar primero se junta: sigue «🔗 Juntar su cuenta»', async () => {
    const { P } = await montar([SOL(71, { cuenta_sin_juntar: true })]);
    const f = filaDe(P, 71);
    assert.match(f, /🔗 Juntar su cuenta/);
    assert.doesNotMatch(f, /sinEsperar/);
  });

  test('es del CRM del dueño: en modo #equipo no existe', async () => {
    const { P } = await montar([SOL(31)]);
    assert.equal(P.ev('puedeSinEsperar(_solicitudes[0])'), true);
    assert.equal(P.ev('CARTERA_EQUIPO = { rol: "gerente" }; const r = puedeSinEsperar(_solicitudes[0]); CARTERA_EQUIPO = null; r'), false);
  });
});

/* ======================================================================== */
describe('2. antes del sí dice lo que falta; con el sí registra lo propuesto', () => {
  test('la pregunta: lo propuesto, el techo de hoy, lo que falta, y «¿Lo registro igual?»', async () => {
    const { P, dicho } = await montar([SOL(31)]);
    contestar(P, dicho, () => false);
    P.ev(ORDEN(31));
    assert.equal(dicho.length, 1, 'preguntó ' + dicho.length + ' veces: ' + dicho.join(' ║ '));
    const t = dicho[0];
    assert.match(t, /^Crear el crédito de Clienta Inventada SIN ESPERAR a que lo acepte en su app, con lo que le propusiste:/);
    assert.match(t, /• Capital: \$\s?400\.000/); assert.match(t, /• Costo: 20%/); assert.match(t, /• Total a devolver: \$\s?480\.000/);
    assert.match(t, /• Paga el: 02 de ene de 2027|• Paga el: 2 de ene de 2027/);
    assert.match(t, /No eligió a qué cuenta: pregúntale por el chat/);
    assert.match(t, /Recargo por atraso: con el techo legal de hoy, el que tu propuesta le muestra \(\d+,\d+% efectivo anual\)/);
    assert.match(t, /No la ha aceptado en su app: no queda guardado que leyó estas condiciones\. Si ya te dijo que sí por el chat o por WhatsApp, guarda ese mensaje/);
    assert.match(t, /El cliente vio un estimado de \$\s?8\.000 \(total \$\s?408\.000\)\. Tu propuesta \(\$\s?80\.000\) es 10 veces lo que la app le estimó/);
    assert.match(t, /Tus términos dicen que el cliente acepta las condiciones antes de recibir la plata\./);
    assert.match(t, /queda anotado que se desembolsó sin su aceptación en la app, y su app deja de ofrecerle esta propuesta\./);
    assert.match(t, /¿Lo registro igual\?$/);
    assert.doesNotMatch(t, /que aceptó|lo que aceptó/, 'dijo «aceptó» de algo que no ha aceptado');
  });

  test('con el no, nada cambia: ni crédito, ni marca en la nube, y la solicitud sigue ahí', async () => {
    const { P, N, dicho } = await montar([SOL(31)]);
    contestar(P, dicho, () => false);
    P.ev(ORDEN(31)); await asentar();
    assert.equal(creditos(P).length, 0);
    assert.equal(N.marcas.length, 0);
    assert.match(filaDe(P, 31), BOTON(31));
  });

  test('con el sí: el crédito lleva lo propuesto, el techo de hoy y la marca; la solicitud queda atendida', async () => {
    const { P, N, dicho } = await montar([SOL(31)]);
    contestar(P, dicho, sinBienvenida);
    P.ev(ORDEN(31)); await asentar();
    const cs = creditos(P);
    assert.equal(cs.length, 1, 'no registró el crédito: ' + dicho.join(' ║ '));
    /* «Hoy» es el del computador que lo registra: a las 5:10 p. m. de Bogotá ya
       es 19 en otro huso, y esta prueba corre en cuatro. */
    const p = cs[0], hoy = P.ev('hoyISO()');
    assert.match(hoy, /^2026-12-1[89]$/);
    assert.deepEqual({ socio: p.socioId, capital: p.capital, pct: p.costoPct, corte: p.cicloActual, dia: p.fechaDesembolso, origen: p.origen },
      { socio: 'C1', capital: 400000, pct: 20, corte: '2027-01-02', dia: hoy, origen: 'solicitud' });
    assert.equal(P.ev('K(DB.prestamos[0])'), 80000, 'el ciclo no cobra lo propuesto');
    assert.deepEqual({ solicitud: p.sinAceptar.solicitud, propuesta: p.sinAceptar.propuesta }, { solicitud: '31', propuesta: CREADA });
    assert.match(p.sinAceptar.en, /^2026-12-18T22:10:/, 'la marca no trae la hora');
    /* El techo del recargo: el de la tabla de usura de hoy, el que su propuesta le muestra. */
    const tope = P.ev('CreditosPublicables.topeDeReferencia(hoyISO()).tope');
    assert.ok(tope > 0.2 && tope < 0.4, 'la tabla de usura no dio un techo creíble: ' + tope);
    assert.equal(p.topeMoraEA, tope);
    assert.equal(p.condicionesDe, undefined, 'dice que tiene condiciones aceptadas, y no las hay');
    assert.equal(p.consignarA, undefined, 'no eligió cuenta: no hay a dónde consignar');
    /* La nube: atendida, como el desembolso de siempre. Y sale de la bandeja. */
    assert.deepEqual(N.marcas.map(m => [m.fn, m.c.p_id, m.c.p_estado]), [['marcar_solicitud', 31, 'atendida']]);
    assert.equal(P.ev('_solicitudes.length'), 0);
    /* Lo último que lee antes de girar. */
    const fin = dicho[dicho.length - 1];
    assert.match(fin, /✓ Crédito .* registrado para Clienta Inventada/);
    assert.match(fin, /pero no eligió a qué cuenta: pregúntale por el chat a cuál a su nombre/);
  });

  test('el recargo que cobra es el del techo, no el 1% diario; y no dice «aceptado»', async () => {
    const { P, dicho } = await montar([SOL(31)]);
    contestar(P, dicho, sinBienvenida);
    P.ev(ORDEN(31)); await asentar();
    const diaria = P.ev('PUENTE.tasaMoraDe(DB.prestamos[0], "2027-01-10")');
    assert.ok(diaria > 0 && diaria < 0.001, 'la mora diaria no es la del techo legal: ' + diaria);
    const texto = P.ev('textoTasaMora(DB.prestamos[0], "2027-01-10")');
    assert.match(texto, /^techo legal de tu propuesta, 0,\d+% diario$/);
  });

  test('sin el estimado guardado no se inventa lo que vio; y si tu propuesta no lo pasa, no se dice', async () => {
    const sinEstimado = SOL(31); delete sinEstimado.pedido.estimado;
    const A = await montar([sinEstimado]);
    contestar(A.P, A.dicho, () => false); A.P.ev(ORDEN(31));
    assert.doesNotMatch(A.dicho[0], /vio un estimado|veces lo que la app/);
    const barata = SOL(31, { contrapropuesta: PROPUESTA({ costo_pct: 2, costo: 8000, total: 408000 }) });
    const B = await montar([barata]);
    contestar(B.P, B.dicho, () => false); B.P.ev(ORDEN(31));
    assert.doesNotMatch(B.dicho[0], /vio un estimado|veces lo que la app/);
    assert.match(B.dicho[0], /No la ha aceptado en su app/);
  });

  test('la que su app no le muestra: no se promete que «su app deja de ofrecérsela»', async () => {
    /* Quedó guardada con la cédula de la ficha (la pidió desde su cuenta junta): laVeEnSuApp es falso. */
    const cartera = { socios: [Object.assign(FICHA(), { cedula: '1000000001' })] };
    const { P, dicho } = await montar([SOL(31, { cedula: '1000000001', celular: '' })], cartera);
    contestar(P, dicho, () => false); P.ev(ORDEN(31));
    assert.match(dicho[0], /queda anotado que se desembolsó sin su aceptación en la app\.\n/);
    assert.doesNotMatch(dicho[0], /su app deja de ofrecerle/);
  });
});

/* ======================================================================== */
describe('3. quien todavía no tiene ficha: nace la ficha y el crédito, sin perder la orden', () => {
  test('«nuevo · la ficha se crea al desembolsar» también tiene el botón', async () => {
    const { P } = await montar([NUEVA()]);
    const f = filaDe(P, 52);
    assert.match(plano(f), /nuevo · la ficha se crea al desembolsar/);
    assert.match(f, BOTON(52));
  });

  test('tres preguntas (la ficha, su cuenta, el crédito) y queda todo: ficha, crédito marcado y solicitud atendida', async () => {
    const { P, N, dicho } = await montar([NUEVA()]);
    contestar(P, dicho, sinBienvenida);
    await P.ev(ORDEN(52)); await asentar();
    assert.match(dicho[0], /«Nueva Inventada» todavía no tiene ficha\. La creo ahora con los datos que declaró/);
    assert.match(dicho[1], /¿Junto también su cuenta de la app/);
    assert.match(dicho[2], /^Crear el crédito de Nueva Inventada SIN ESPERAR/, 'la orden se perdió al volver a entrar: ' + dicho.slice(2).join(' ║ '));
    assert.equal(dicho.filter(x => x.indexOf('ALERT') === 0).length, 0, dicho.join(' ║ '));
    const nueva = JSON.parse(P.ev('JSON.stringify(DB.socios.find(x => x.nombre === "Nueva Inventada") || null)'));
    assert.ok(nueva, 'la ficha no nació');
    assert.equal(nueva.telefono, CEL_NUEVA);
    const cs = creditos(P);
    assert.equal(cs.length, 1);
    assert.equal(cs[0].socioId, nueva.id);
    assert.equal(cs[0].sinAceptar.solicitud, '52');
    assert.deepEqual(N.marcas.map(m => [m.fn, m.c.p_id, m.c.p_estado]).sort(),
      [['marcar_registro', 9, 'atendido'], ['marcar_solicitud', 52, 'atendida']]);
  });

  test('se registró sin la cédula y la nube no la tiene: la fila lo dice, y la pregunta también, antes de girar', async () => {
    const declarado = { nombres: 'Nueva', apellidos: 'Inventada', celular: CEL_NUEVA, ciudad: 'Bogotá', fotos_tomadas: 'selfie' };
    const { P, dicho } = await montar([NUEVA({ datos: declarado })]);
    P.ev('_registrosDeSolicitudes = ' + JSON.stringify([REGISTRO(9, 'Nueva Inventada', CEL_NUEVA, { datos: declarado })]) + '; renderBandeja()');
    await asentar();   // la fila le pregunta a la nube por sus fotos, una vez
    assert.match(plano(filaDe(P, 52)), /⚠️ Falta su cédula/);
    /* Sí a crearle la ficha y a juntar su cuenta; al crédito, no: aquí solo se lee la pregunta. */
    contestar(P, dicho, t => /todavía no tiene ficha|Junto también su cuenta/.test(t));
    await P.ev(ORDEN(52)); await asentar();
    const pregunta = dicho.find(x => /^Crear el crédito de Nueva Inventada SIN ESPERAR/.test(x));
    assert.ok(pregunta, 'no llegó a la pregunta del crédito: ' + dicho.join(' ║ '));
    assert.match(pregunta, /• Falta su cédula: pídesela antes de girar\./);
    assert.equal(creditos(P).length, 0);
  });

  test('si dices que no a crearle la ficha, no pasa nada', async () => {
    const { P, N, dicho } = await montar([NUEVA()]);
    contestar(P, dicho, () => false);
    await P.ev(ORDEN(52)); await asentar();
    assert.equal(dicho.length, 1);
    assert.equal(P.ev('DB.socios.length'), 1);
    assert.equal(creditos(P).length, 0);
    assert.equal(N.marcas.length, 0);
  });
});

/* ======================================================================== */
describe('4. la puerta de atrás sigue cerrada', () => {
  test('sin la orden, la que no ha aceptado no se desembolsa: el aviso de siempre', async () => {
    const { P, dicho } = await montar([SOL(31)]);
    contestar(P, dicho, () => true);
    P.ev("crearDesdeSolicitud('31')");
    assert.equal(creditos(P).length, 0);
    assert.match(dicho[0], /^ALERT Clienta Inventada todavía no ha aceptado la propuesta\./);
  });

  test('con la orden, pero ya no aplica (vencida, a cuotas): hablan las rejas de siempre y no se crea nada', async () => {
    const cuotas = [{ fecha: '2026-12-31', pct: 20, capital: 200000, costo: 80000, total: 280000 },
      { fecha: '2027-01-15', pct: 20, capital: 200000, costo: 40000, total: 240000 }];
    const { P, dicho } = await montar([
      SOL(43, { contrapropuesta: PROPUESTA({ fecha_pago: '2026-12-10' }) }),
      SOL(61, { contrapropuesta: PROPUESTA({ cuotas, total: 520000, costo: 120000 }) })]);
    contestar(P, dicho, () => true);
    P.ev(ORDEN(43)); P.ev(ORDEN(61));
    assert.equal(creditos(P).length, 0);
    assert.equal(dicho.filter(x => /^ALERT .*todavía no ha aceptado la propuesta/.test(x)).length, 2, dicho.join(' ║ '));
  });

  test('con la orden sobre una que YA aceptó: va por el camino de siempre, con lo que aceptó y sin la marca', async () => {
    const { P, dicho } = await montar([ACEPTADA(42)]);
    contestar(P, dicho, sinBienvenida);
    P.ev(ORDEN(42)); await asentar();
    const cs = creditos(P);
    assert.equal(cs.length, 1, dicho.join(' ║ '));
    assert.equal(cs[0].sinAceptar, undefined);
    assert.equal(cs[0].condicionesDe, '42');
    assert.equal(cs[0].consignarA.medio, 'nequi');
    assert.match(dicho.find(x => /^Crear el crédito de/.test(x)), /^Crear el crédito de Clienta Inventada:\n/);
    assert.match(dicho.find(x => /^Crear el crédito de/.test(x)), /con el techo legal que aceptó/);
    assert.match(P.ev('textoTasaMora(DB.prestamos[0], "2027-01-10")'), /^techo legal aceptado/);
  });

  test('lo que la nube le mostró no casa con el motor: no se registra, y no dice «aceptó»', async () => {
    const { P, dicho } = await montar([SOL(31, { contrapropuesta: PROPUESTA({ total: 470000 }) })]);
    contestar(P, dicho, () => true);
    P.ev(ORDEN(31));
    assert.equal(creditos(P).length, 0);
    assert.match(dicho[0], /^ALERT Ojo: lo que la nube le mostró al cliente \(\$\s?470\.000\) no coincide con lo que da el motor acá \(\$\s?480\.000\)/);
  });

  test('si la nube no alcanzó a cerrarla y vuelve a la bandeja: «con esta misma solicitud», antes del segundo', async () => {
    const lista = [SOL(31)];
    const { P, dicho } = await montar(lista);
    contestar(P, dicho, sinBienvenida);
    P.ev(ORDEN(31)); await asentar();
    assert.equal(creditos(P).length, 1);
    /* La marca no llegó: en la siguiente vuelta la solicitud sigue abierta. */
    P.ev('traerSolicitudes(true)'); await asentar();
    assert.equal(P.ev('_solicitudes.length'), 1);
    dicho.length = 0;
    contestar(P, dicho, () => false);
    P.ev(ORDEN(31));
    assert.match(dicho[0], /A Clienta Inventada ya le registraste .*, con esta misma solicitud\./);
    assert.match(dicho[0], /¿Le registro OTRO crédito además de ese\?/);
    assert.equal(creditos(P).length, 1);
  });
});

/* ======================================================================== */
describe('5. el crédito lo dice, y su ficha ofrece el mismo botón', () => {
  test('el detalle del crédito: «Se desembolsó sin esperar su aceptación en la app»; el de una aceptada, no', async () => {
    /* Cada uno en su CRM: con el reloj quieto, dos créditos del mismo instante
       nacerían con el mismo id ('P' + la hora), y verCredito abriría el primero. */
    const A = await montar([SOL(31)]);
    contestar(A.P, A.dicho, sinBienvenida);
    A.P.ev(ORDEN(31)); await asentar();
    assert.equal(creditos(A.P).length, 1, A.dicho.join(' ║ '));
    A.P.ev("verCredito('" + creditos(A.P)[0].id + "')");
    assert.match(plano(A.P.elems.mBody.innerHTML), /Se desembolsó sin esperar su aceptación en la app\. No quedó guardado que leyó y aceptó estas condiciones/);
    const B = await montar([ACEPTADA(42)]);
    contestar(B.P, B.dicho, sinBienvenida);
    B.P.ev("crearDesdeSolicitud('42')"); await asentar();
    assert.equal(creditos(B.P).length, 1, B.dicho.join(' ║ '));
    B.P.ev("verCredito('" + creditos(B.P)[0].id + "')");
    assert.match(plano(B.P.elems.mBody.innerHTML), /N° crédito/);
    assert.doesNotMatch(plano(B.P.elems.mBody.innerHTML), /sin esperar su aceptación/);
  });

  test('«Lo que pidió», en su ficha: el botón cierra la ficha y lleva la orden', async () => {
    const { P } = await montar([SOL(31)]);
    const h = P.ev("loQuePidioHTML(DB.socios.find(x => x.id === 'C1'))");
    assert.match(plano(h), /📨 Esperando que acepte/);
    assert.match(h, /onclick="cerrarModal\(\);crearDesdeSolicitud\('31',null,\{sinEsperar:true\}\)"[^>]*>✓ Desembolsar sin esperar</);
  });

  test('«Antes de registrarlo a mano» dice que hay un camino mejor', async () => {
    const { P } = await montar([SOL(31)]);
    P.ev("nuevoCredito('C1')");
    assert.match(P.elems.mTitle.textContent, /Antes de registrarlo a mano/);
    const h = P.elems.mBody.innerHTML;
    assert.match(h, /✓ Desembolsar sin esperar</);
    assert.match(plano(h), /Y si ya te dijo que sí por otro lado, «✓ Desembolsar sin esperar» \(aquí arriba\) lo registra con lo que le propusiste y cierra la propuesta/);
  });
});

/* ======================================================================== */
describe('6. los dos buscadores encuentran a quien todavía no tiene ficha', () => {
  const buscarEnBarra = (P, q) => { P.elems.buscaGlobal = P.ctx.document.getElementById('buscaGlobal'); P.elems.buscaGlobal.value = q; P.ev('pintarBusqueda()'); return P.elems.buscaRes.innerHTML; };
  const buscarEnClientes = (P, q) => { P.ctx.document.getElementById('buscaCliente').value = q; P.ev('renderClientes()'); return P.elems.tblClientes.innerHTML; };

  test('la barra: por el nombre o por el celular, con lo que pidió, debajo de las fichas', async () => {
    const { P } = await montar([NUEVA()]);
    const h = buscarEnBarra(P, 'nueva inv');
    /* Dos renglones cortos: la barra es angosta, y uno largo se cortaba antes de «pidió». */
    assert.match(plano(h), /Nueva Inventada 📥 sin ficha · pidió \$\s?400\.000 📱 3009990002 💎 Buscar en Painita «nueva inv» · va en otra pestaña$/);
    assert.match(h, /onclick="abrirSinFicha\('s','52'\)"/);
    assert.match(buscarEnBarra(P, '300 999 0002'), /abrirSinFicha\('s','52'\)/);
    /* «inventada» está en las dos: primero la ficha, después la que no tiene. */
    const dos = buscarEnBarra(P, 'inventada');
    assert.ok(dos.indexOf("abrirDesdeBusqueda('C1')") >= 0 && dos.indexOf("abrirDesdeBusqueda('C1')") < dos.indexOf('abrirSinFicha('), 'la ficha no salió primero');
    assert.match(buscarEnBarra(P, 'zzz'), /Nadie con eso/);
  });

  test('tocarla lleva a 📨 Solicitudes, y limpia la caja', async () => {
    const { P } = await montar([NUEVA()]);
    buscarEnBarra(P, 'nueva');
    P.ev("abrirSinFicha('s','52')");
    assert.equal(P.ev('_vistaCRM'), 'solicitudes');
    assert.equal(P.ctx.document.getElementById('buscaGlobal').value, '');
    assert.equal(P.elems.buscaRes.innerHTML, '');
  });

  test('quien tiene ficha no sale dos veces, aunque su registro esté a la mano', async () => {
    const { P } = await montar([SOL(31)]);
    P.ev('_registros = ' + JSON.stringify([REGISTRO(7, 'Clienta Inventada', CEL)]));
    const h = buscarEnBarra(P, 'clienta');
    assert.match(h, /abrirDesdeBusqueda\('C1'\)/);
    assert.doesNotMatch(h, /abrirSinFicha/);
  });

  test('el registrado que no ha pedido nada: sale si este computador ya lo trajo, y abre su registro', async () => {
    const { P } = await montar([]);
    assert.doesNotMatch(buscarEnBarra(P, 'registrada'), /abrirSinFicha/);
    P.ev('_registros = ' + JSON.stringify([REGISTRO(8, 'Registrada Inventada', CEL_REG)]));
    const h = buscarEnBarra(P, 'registrada');
    assert.match(h, /abrirSinFicha\('r','8'\)/);
    assert.match(plano(h), /Registrada Inventada 📥 sin ficha · solo se registró 📱 3009990003 💎 Buscar en Painita «registrada» · va en otra pestaña$/);
    P.ev("abrirSinFicha('r','8')");
    assert.equal(P.ev('_vistaCRM'), 'registrados');
    assert.match(P.elems.mTitle.textContent, /Registrada Inventada/);
  });

  test('la pestaña Clientes: «📥 Todavía sin ficha», en qué va su solicitud y a dónde ir', async () => {
    const { P } = await montar([NUEVA()]);
    P.ev('_registrosDeSolicitudes = ' + JSON.stringify([REGISTRO(9, 'Nueva Inventada', CEL_NUEVA)]));
    const h = buscarEnClientes(P, 'nueva');
    const t = plano(h);
    assert.match(t, /Nadie coincide con «nueva»/);
    assert.match(t, /📥 Todavía sin ficha/);
    assert.match(t, /Nueva Inventada sin ficha todavía 📱 3009990002 Pidió \$\s?400\.000 · esperando que acepte/);
    assert.match(h, /onclick="irA\('solicitudes'\)">📨 Ver su solicitud</);
    assert.match(h, /onclick="verDatosRegistro\('9'\)">📋 Su registro</);
    assert.match(t, /¿Buscas a alguien que se acaba de registrar\? Mientras no tenga ficha está en 📥 Registrados/);
    /* Y las comillas del aviso vacío ya son las del HTML: sale con su estilo. */
    assert.match(h, /<div class="empty"><div class="ic">🔍<\/div>/);
  });

  test('la pestaña Clientes, con fichas que coinciden: las fichas arriba y los sin ficha debajo; sin buscar, nada de esto', async () => {
    const { P } = await montar([NUEVA()]);
    const h = buscarEnClientes(P, 'inventada');
    assert.ok(h.indexOf("verCliente('C1')") > 0 && h.indexOf("verCliente('C1')") < h.indexOf('📥 Todavía sin ficha'), 'los sin ficha no quedaron debajo');
    const todo = buscarEnClientes(P, '');
    assert.doesNotMatch(todo, /Todavía sin ficha|se acaba de registrar/);
    assert.match(todo, /verCliente\('C1'\)/);
  });

  test('nadie de ningún lado: «Nadie coincide», y dónde buscar a quien se acaba de registrar', async () => {
    const { P } = await montar([NUEVA()]);
    const t = plano(buscarEnClientes(P, 'zzz'));
    assert.match(t, /Nadie coincide con «zzz»/);
    assert.doesNotMatch(t, /Todavía sin ficha/);
    assert.match(t, /Mientras no tenga ficha está en 📥 Registrados/);
  });

  test('en modo #equipo la bandeja y los registros no son suyos: el buscador no los nombra', async () => {
    const { P } = await montar([NUEVA()]);
    assert.equal(P.ev('buscarSinFicha("nueva").length'), 1);
    assert.equal(P.ev('CARTERA_EQUIPO = { rol: "gerente" }; const n = buscarSinFicha("nueva").length + pistaRegistradosHTML().length; CARTERA_EQUIPO = null; n'), 0);
  });
});
