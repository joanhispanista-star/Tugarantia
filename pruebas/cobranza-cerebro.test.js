/* ============================================================================
 * QUIÉN ES QUIÉN, QUÉ DECIRLE Y QUÉ FUNCIONÓ — 30 de diciembre de 2026
 *
 * Aquí una equivocación no se ve en la pantalla: se ve en la caja. Si a un mensaje se le
 * anotan pagos que no trajo, el sistema aprende a mandar el que no sirve.
 * ==========================================================================*/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../panel/cobranza-biblioteca.js');
const C = require('../panel/cobranza-cerebro.js');

const HOY = '2027-01-20';
const hace = n => C.mas(HOY, -n);
/* Una persona sin nada, para agregarle solo el hecho que se prueba. */
const P = x => Object.assign({ dias: 4, credito: 'c1', cerrados: [], prorrogas: [], abonos: [], pagos: [], contactos: [], senales: [], promesas: [], quierePagar: '' }, x);
const DATOS = { nombre_cliente: 'Ana', valor_total: '$246.000', valor_recargo: '$6.000', recargo_diario: '$2.000', valor_manana: '$248.000', dias_mora: '4',
  fecha_vencimiento: '16 de enero', codigo_credito: 'CR-0012', enlace_pago: 'https://tugarantia.net/app/', garantia_total: '$320.000', garantia_suma: '$32.000', telefono: '3001234567',
  monto_compromiso: '$246.000', fecha_compromiso: 'viernes 22 de enero', hora_compromiso: '3:00 p. m.' };

const fila = (c) => C.filasDe(Object.assign({ id: 's1', contactos: [], senales: [], pagos: [], promesas: [] }, c));
const pedir = o => C.sugerir(Object.assign({ dias: 4, canal: 'whatsapp', perfil: 'nuevo', situacion: 'inicio', datos: DATOS, banderas: { app: true, menos90: true }, contactos: [], hoy: HOY, semilla: 's1|' + HOY }, o));

/* ------------------------------------------------------------- los compromisos */

test('el compromiso se lee de su campo, y el viejo de su frase', () => {
  assert.deepEqual(C.leerPromesa({ tipo: 'promesa', promesa: { monto: 240000, fecha: '2027-01-22', hora: '15:00' }, nota: 'lo que sea' }),
    { monto: 240000, fecha: '2027-01-22', hora: '15:00' });
  /* Así las escribe el CRM según el computador: con y sin «de», con y sin espacio. */
  for (const nota of ['prometió $240.000 para el 02 ene 2027', 'prometió $ 240.000 para el 02 de ene de 2027 · me dijo que sí', 'prometió $\u00a0240.000 para el 02 de ene. de 2027']) {
    assert.deepEqual(C.leerPromesa({ tipo: 'promesa', nota }), { monto: 240000, fecha: '2027-01-02', hora: '' }, nota);
  }
  assert.equal(C.leerPromesa({ tipo: 'promesa', nota: 'prometió $240.000 para el 02 ene 2027 a las 3:00 p. m.' }).hora, '15:00');
  assert.equal(C.leerPromesa({ tipo: 'promesa', nota: 'prometió $240.000 para el 02 ene 2027 a las 12:30 p. m.' }).hora, '12:30');
  assert.equal(C.leerPromesa({ tipo: 'promesa', nota: 'dijo que pagaba' }), null);
  assert.equal(C.leerPromesa({ tipo: 'contesto', nota: 'prometió $240.000 para el 02 ene 2027' }), null);
  assert.equal(C.leerPromesa(null), null);
});

const promete = (hecha, fecha, monto, hora) => ({ id: 'x' + hecha + fecha, tipo: 'promesa', fecha: hecha, promesa: { monto: monto === undefined ? 200000 : monto, fecha, hora: hora || '' } });
const estados = (g, pagos, hora) => C.promesasDe(g, pagos || [], HOY, hora).map(p => p.estado);

test('cada compromiso dice en qué quedó', () => {
  assert.deepEqual(estados([promete(hace(1), C.mas(HOY, 2))]), ['vigente']);
  assert.deepEqual(estados([promete(hace(1), HOY)]), ['hoy']);
  assert.deepEqual(estados([promete(hace(5), hace(2))]), ['rota']);
  assert.deepEqual(estados([promete(hace(5), hace(2))], [{ fecha: hace(2), monto: 200000 }]), ['cumplida']);
  assert.deepEqual(estados([promete(hace(5), hace(2))], [{ fecha: hace(1), monto: 200000 }]), ['tarde']);
  assert.deepEqual(estados([promete(hace(5), hace(2))], [{ fecha: hace(2), monto: 50000 }]), ['parte']);
  /* Pagó antes del día: ya cumplió, no sigue «vigente». */
  assert.deepEqual(estados([promete(hace(1), C.mas(HOY, 3))], [{ fecha: HOY, monto: 200000 }]), ['cumplida']);
  /* Un pago de antes de prometer no cumple nada. */
  assert.deepEqual(estados([promete(hace(5), hace(2))], [{ fecha: hace(9), monto: 200000 }]), ['rota']);
  /* Sin monto, cualquier pago sirve. */
  assert.deepEqual(estados([promete(hace(5), hace(2), 0)], [{ fecha: hace(3), monto: 1000 }]), ['cumplida']);
  /* 236.000 de 240.000 es cumplir. */
  assert.deepEqual(estados([promete(hace(5), hace(2), 240000)], [{ fecha: hace(2), monto: 236000 }]), ['cumplida']);
});

test('cambiar la fecha antes de que llegue no es incumplir', () => {
  assert.deepEqual(estados([promete(hace(6), hace(1)), promete(hace(3), C.mas(HOY, 2))]), ['cambiada', 'vigente']);
  /* Cambiarla cuando ya se pasó, sí. */
  assert.deepEqual(estados([promete(hace(9), hace(5)), promete(hace(3), C.mas(HOY, 2))]), ['rota', 'vigente']);
});

test('un pago no cumple dos compromisos a la vez', () => {
  const g = [promete(hace(10), hace(1)), promete(hace(6), C.mas(HOY, 4))];
  assert.deepEqual(estados(g, [{ fecha: hace(3), monto: 200000 }]), ['cambiada', 'cumplida']);
});

test('el día del compromiso, dice si ya pasó la hora', () => {
  const p = h => C.promesasDe([promete(hace(1), HOY, 200000, '15:00')], [], HOY, h)[0];
  assert.equal(p('14:59').paso, false);
  assert.equal(p('15:01').paso, true);
  assert.equal(C.promesasDe([promete(hace(1), HOY)], [], HOY, '23:00')[0].paso, false, 'sin hora no se puede decir que pasó');
  assert.deepEqual([C.horaBonita('15:00'), C.horaBonita('00:05'), C.horaBonita('12:00'), C.horaBonita('9:30'), C.horaBonita(''), C.horaBonita('25:00')],
    ['3:00 p. m.', '12:05 a. m.', '12:00 p. m.', '9:30 a. m.', '', '']);
});

/* ------------------------------------------------------------- lo que contestó */

test('la señal sobrevive al viaje por la nube del equipo, que solo guarda tipo y nota', () => {
  for (const k of C.ORDEN_SENALES) {
    const s = C.SENALES[k];
    assert.equal(C.senalDe({ tipo: s.tipo, senal: k }), k);
    if (s.frase) assert.equal(C.senalDe({ tipo: s.tipo, nota: s.frase + ' · me llamó en la tarde' }), k, k);
  }
  assert.equal(Object.keys(C.SENALES).length, C.ORDEN_SENALES.length);
  assert.equal(C.senalDe({ tipo: 'promesa', nota: 'prometió $1 para el 02 ene 2027' }), 'promesa');
  assert.equal(C.senalDe({ tipo: 'numero_malo' }), '');
  assert.equal(C.senalDe(null), '');
});

test('todas las señales usan un tipo que el CRM ya conoce', () => {
  const crm = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  for (const k of C.ORDEN_SENALES) assert.match(crm, new RegExp("\\b" + C.SENALES[k].tipo + "\\s*:"), C.SENALES[k].tipo);
});

test('las respuestas de la llamada llevan a señales que existen', () => {
  for (const x of B.LLAMADA.si_dice) assert.ok(C.SENALES[x.senal], x.dice + ' → ' + x.senal);
});

/* ------------------------------------------------------------------ el perfil */

const perfil = x => C.perfilDe(P(x), HOY).id;

test('cada perfil sale de un hecho', () => {
  assert.equal(perfil({ senales: [{ fecha: hace(2), senal: 'quiere' }] }), 'facilidad');
  assert.equal(perfil({ quierePagar: hace(1) }), 'facilidad');
  assert.equal(perfil({ senales: [{ fecha: hace(5), senal: 'duda' }] }), 'desconfia');
  assert.equal(perfil({ promesas: C.promesasDe([promete(hace(20), hace(15)), promete(hace(9), hace(5))], [], HOY) }), 'promete');
  assert.equal(perfil({ promesas: C.promesasDe([promete(hace(9), hace(5))], [], HOY) }), 'promete');
  assert.equal(perfil({ senales: [{ fecha: hace(6), senal: 'sin_plata' }] }), 'dificultad');
  assert.equal(perfil({ prorrogas: [{ fecha: hace(12) }] }), 'dificultad');
  assert.equal(perfil({ senales: [{ fecha: hace(6), senal: 'negociar' }] }), 'negocia');
  assert.equal(perfil({ contactos: [4, 3, 1].map(n => ({ fecha: hace(n), canal: 'whatsapp' })) }), 'evita');
  assert.equal(perfil({ cerrados: [{ aTiempo: false, diasTarde: 2 }, { aTiempo: true }, { aTiempo: false, diasTarde: 6 }] }), 'reincide');
  assert.equal(perfil({ senales: [{ fecha: hace(20), senal: 'despues' }, { fecha: hace(3), senal: 'despues' }] }), 'aplaza');
  assert.equal(perfil({ cerrados: [{ aTiempo: true }, { aTiempo: false, diasTarde: 2 }] }), 'de_ultimo');
  assert.equal(perfil({ cerrados: [{ aTiempo: true }] }), 'olvida');
  assert.equal(perfil({ dias: -2, cerrados: [{ aTiempo: true }, { aTiempo: true }] }), 'cumple');
  assert.equal(perfil({}), 'nuevo');
});

test('todos los perfiles de la biblioteca se pueden alcanzar, y ninguno sobra', () => {
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'panel', 'cobranza-cerebro.js'), 'utf8');
  for (const k of Object.keys(B.PERFILES)) assert.match(codigo, new RegExp("'" + k + "'"), k);
});

test('el perfil dice por qué, y no hay perfil sin porqué', () => {
  const casos = [{ senales: [{ fecha: hace(5), senal: 'duda' }] }, { cerrados: [{ aTiempo: true }] }, {}, { prorrogas: [{ fecha: hace(12) }] }];
  for (const x of casos) {
    const r = C.perfilDe(P(x), HOY, f => 'el día ' + f);
    assert.ok(r.porque.length >= 1 && r.porque.every(t => t && t.length > 8), JSON.stringify(r));
  }
  assert.match(C.perfilDe(P({ senales: [{ fecha: hace(5), senal: 'duda' }] }), HOY, f => '«' + f + '»').porque[0], /«2027-01-15»/);
});

test('lo que más importa manda: quien ya quiere pagar no es «no contesta»', () => {
  const x = P({ quierePagar: hace(0), contactos: [9, 7, 5].map(n => ({ fecha: hace(n), canal: 'whatsapp' })), prorrogas: [{ fecha: hace(12) }] });
  const r = C.perfilDe(x, HOY);
  assert.equal(r.id, 'facilidad');
  assert.deepEqual(r.tambien.map(t => t.id), ['dificultad', 'evita']);
});

test('un hecho viejo deja de contar', () => {
  assert.equal(perfil({ senales: [{ fecha: hace(45), senal: 'sin_plata' }] }), 'nuevo');
  assert.equal(perfil({ quierePagar: hace(9) }), 'nuevo');
  assert.equal(perfil({ promesas: C.promesasDe([promete(hace(200), hace(190)), promete(hace(180), hace(170))], [], HOY) }), 'nuevo');
  /* Dudó, pero después pagó: ya no duda. */
  assert.equal(perfil({ senales: [{ fecha: hace(9), senal: 'duda' }], pagos: [{ fecha: hace(5), monto: 1000, credito: 'c0' }] }), 'nuevo');
});

test('tres mensajes el mismo día no son tres silencios, y contestar borra la cuenta', () => {
  assert.equal(perfil({ contactos: [2, 2, 2].map(n => ({ fecha: hace(n), canal: 'whatsapp' })) }), 'nuevo');
  assert.equal(perfil({ contactos: [6, 5, 4].map(n => ({ fecha: hace(n), canal: 'whatsapp' })), senales: [{ fecha: hace(4), senal: 'contesto' }] }), 'nuevo');
  /* «Leyó y no respondió» no es una respuesta. */
  assert.equal(perfil({ contactos: [6, 5, 4].map(n => ({ fecha: hace(n), canal: 'whatsapp' })), senales: [{ fecha: hace(4), senal: 'leyo' }] }), 'evita');
});

/* --------------------------------------------------------------- la situación */

const sit = x => C.situacionDe(P(x), HOY);

test('en qué va la conversación', () => {
  assert.equal(sit({}), 'inicio');
  assert.equal(sit({ contactos: [{ fecha: hace(0), canal: 'whatsapp' }] }), 'sigue');
  /* Lo de hace dos semanas fue otra etapa: hoy es el primero de esta. */
  assert.equal(sit({ contactos: [{ fecha: hace(14), canal: 'whatsapp' }] }), 'inicio');
  assert.equal(sit({ senales: [{ fecha: hace(1), senal: 'leyo' }], contactos: [{ fecha: hace(1), canal: 'whatsapp' }] }), 'leyo');
  assert.equal(sit({ senales: [{ fecha: hace(1), senal: 'no_contesta' }] }), 'no_contesta');
  assert.equal(sit({ contactos: [3, 1].map(n => ({ fecha: hace(n), canal: 'whatsapp' })) }), 'no_contesta');
  assert.equal(sit({ senales: [{ fecha: hace(2), senal: 'sin_plata' }] }), 'sin_plata');
  assert.equal(sit({ quierePagar: hace(1) }), 'quiere');
  assert.equal(sit({ promesas: C.promesasDe([promete(hace(5), hace(2))], [], HOY) }), 'rompio');
  assert.equal(sit({ promesas: C.promesasDe([promete(hace(1), HOY, 1, '09:00')], [], HOY, '10:00') }), 'rompio');
  assert.equal(sit({ promesas: C.promesasDe([promete(hace(1), C.mas(HOY, 1))], [], HOY) }), 'quedo');
});

test('a quien dice que ya pagó no se le vuelve a cobrar', () => {
  assert.equal(sit({ senales: [{ fecha: hace(0), senal: 'ya_pago' }], contactos: [{ fecha: hace(0), canal: 'whatsapp' }] }), 'ya_pago');
  assert.equal(sit({ senales: [{ fecha: hace(1), senal: 'canal' }] }), 'canal');
  assert.equal(sit({ senales: [{ fecha: hace(1), senal: 'reclamo' }] }), 'reclamo');
  /* Si a los cuatro días no apareció, sí. */
  assert.notEqual(sit({ senales: [{ fecha: hace(4), senal: 'ya_pago' }] }), 'ya_pago');
  for (const s of ['ya_pago', 'canal', 'reclamo']) { assert.ok(pedir({ situacion: s }).length >= 2, s); for (const x of pedir({ situacion: s })) assert.equal(x.m.situacion, s); }
});

test('el «Evita» de su perfil se cumple solo', () => {
  for (const dias of [0, 1, 3, 5, 8, 13, 30]) {
    const d = pedir({ dias, perfil: 'dificultad', situacion: 'sin_plata' }); assert.equal(d.length, 3, 'D+' + dias);
    for (const q of d) { assert.ok(q.m.situacion === 'sin_plata' || q.m.perfil, 'D+' + dias + ' le ofrece otra cosa: ' + q.texto); assert.notEqual(q.m.objetivo, 'pago', q.texto); }
    assert.ok(d.filter(q => q.m.llaves.includes('valor_prorroga')).length <= 1, 'dos veces la prórroga no son dos opciones');
    for (const q of pedir({ dias, perfil: 'olvida', situacion: 'inicio' })) assert.ok(!['recargo_diario', 'valor_recargo', 'valor_manana'].some(k => q.m.llaves.includes(k)), q.texto);
    for (const q of pedir({ dias, perfil: 'negocia', situacion: 'sin_plata' })) assert.ok(!q.m.llaves.includes('valor_prorroga'), q.texto);
    for (const q of pedir({ dias, perfil: 'reincide', situacion: 'inicio' })) assert.doesNotMatch(q.texto, /se te pasó|se le pasa/);
  }
  /* Quien cobra manda: si pide «que pague hoy», eso sale. */
  assert.ok(pedir({ dias: 5, perfil: 'dificultad', situacion: 'sin_plata', objetivo: 'pago' }).every(q => q.m.objetivo === 'pago'));
});

test('un «gracias por tu pago» no es un cobro sin respuesta, ni se da dos veces', () => {
  const pagos = [{ fecha: hace(1), monto: 90000, credito: 'c1' }];
  assert.notEqual(sit({ pagos, contactos: [{ fecha: hace(1), canal: 'whatsapp', clase: 'gracias' }] }), 'gracias');
  assert.equal(sit({ pagos, contactos: [{ fecha: hace(1), canal: 'whatsapp' }] }), 'gracias', 'el cobro de ese día no cuenta como gracias');
  assert.equal(perfil({ contactos: [6, 5, 4].map(n => ({ fecha: hace(n), canal: 'whatsapp', clase: 'otro' })) }), 'nuevo');
  assert.deepEqual(fila({ contactos: [{ fecha: hace(5), canal: 'whatsapp', clase: 'gracias' }], pagos: [{ fecha: hace(4), monto: 5 }] }), []);
});

test('cambiarle una palabra a un mensaje no lo vuelve otro', () => {
  const o = 'Hola Ana 🙂 Ayer era tu fecha y no vimos el pago. Si se te pasó, hoy son $246.000: https://tugarantia.net/app/';
  assert.equal(C.sigueSiendo(o, o), true);
  assert.equal(C.sigueSiendo(o, o.replace('Hola Ana', 'Buenos días, Ana')), true);
  assert.equal(C.sigueSiendo(o, 'Ana, qué pena molestarte, ¿cómo vas con lo del crédito?'), false);
  assert.equal(C.sigueSiendo(o, ''), false);
});

test('las gracias son de quien pagó este crédito, y una sola vez', () => {
  assert.equal(sit({ pagos: [{ fecha: hace(1), monto: 90000, credito: 'c1' }] }), 'gracias');
  assert.notEqual(sit({ pagos: [{ fecha: hace(1), monto: 90000, credito: 'otro' }] }), 'gracias', 'pagó otro y este sigue en mora');
  assert.equal(sit({ dias: -3, pagos: [{ fecha: hace(1), monto: 90000, credito: 'otro' }] }), 'gracias');
  assert.notEqual(sit({ pagos: [{ fecha: hace(2), monto: 90000, credito: 'c1' }], contactos: [{ fecha: hace(1), canal: 'whatsapp' }] }), 'gracias');
  assert.notEqual(sit({ pagos: [{ fecha: hace(9), monto: 90000, credito: 'c1' }] }), 'gracias');
});

/* ------------------------------------------------------------- qué funcionó */

test('un pago es del último mensaje de antes, y solo si fue en tres días', () => {
  const contactos = [{ fecha: '2027-01-05', canal: 'whatsapp', id: 'wa.d1.inicio.a', dias: 1 }, { fecha: '2027-01-07', canal: 'llamada', id: '', dias: 3 }];
  const F = fila({ contactos, pagos: [{ fecha: '2027-01-08', monto: 100 }] });
  assert.deepEqual(F.map(f => f.pago), [0, 100]);
  assert.equal(F[1].enDias, 1);
  assert.equal(F[0].principio, 'H'); assert.equal(F[0].etapa, 'd1');
  /* El mismo día también vale; al cuarto ya no. */
  assert.deepEqual(fila({ contactos, pagos: [{ fecha: '2027-01-07', monto: 7 }] }).map(f => f.pago), [0, 7]);
  assert.deepEqual(fila({ contactos, pagos: [{ fecha: '2027-01-11', monto: 7 }] }).map(f => f.pago), [0, 0]);
  assert.deepEqual(fila({ contactos, pagos: [{ fecha: '2027-01-04', monto: 7 }] }).map(f => f.pago), [0, 0]);
});

test('el pago de un compromiso cumplido es del mensaje que lo consiguió', () => {
  const contactos = [{ fecha: '2027-01-05', canal: 'whatsapp', id: 'wa.d2.sigue.a', dias: 2 }, { fecha: '2027-01-11', canal: 'sms', id: 'sms.d6.inicio.a', dias: 8 }];
  const pagos = [{ fecha: '2027-01-12', monto: 200000 }];
  const g = [{ tipo: 'promesa', fecha: '2027-01-06', promesa: { monto: 200000, fecha: '2027-01-12', hora: '' } }];
  const F = fila({ contactos, pagos, promesas: C.promesasDe(g, pagos, HOY), senales: [{ fecha: '2027-01-06', senal: 'promesa' }] });
  assert.deepEqual(F.map(f => f.pago), [200000, 0]);
  assert.deepEqual(F.map(f => f.comprometio), [true, false]);
  assert.deepEqual(F.map(f => f.respondio), [true, false]);
});

test('ningún peso se cuenta dos veces', () => {
  const r = i => { let x = Math.sin(i * 99.7) * 10000; return x - Math.floor(x); };
  for (let k = 0; k < 60; k++) {
    const contactos = Array.from({ length: 6 }, (_, i) => ({ fecha: C.mas('2027-01-01', Math.floor(r(k * 7 + i) * 18)), canal: 'whatsapp', id: 'wa.d1.inicio.a', dias: 1 }));
    const pagos = Array.from({ length: 4 }, (_, i) => ({ fecha: C.mas('2027-01-01', Math.floor(r(k * 13 + i + 50) * 20)), monto: 1000 }));
    const g = [{ tipo: 'promesa', fecha: C.mas('2027-01-01', Math.floor(r(k + 200) * 15)), promesa: { monto: 1000, fecha: C.mas('2027-01-01', 16), hora: '' } }];
    const F = fila({ contactos, pagos, promesas: C.promesasDe(g, pagos, HOY), senales: [{ fecha: g[0].fecha, senal: 'promesa' }] });
    assert.ok(F.reduce((t, f) => t + f.pago, 0) <= 4000, 'caso ' + k);
  }
});

test('lo de hoy no cuenta como fracaso: todavía no ha tenido sus tres días', () => {
  const F = fila({ contactos: [{ fecha: hace(1), canal: 'whatsapp', id: '', dias: 1 }, { fecha: hace(9), canal: 'whatsapp', id: '', dias: 1 }] });
  const R = C.resumen(F, [], HOY);
  assert.equal(R.total, 2); assert.equal(R.medidos, 1);
});

test('los diez indicadores del encargo', () => {
  const contactos = [{ fecha: '2027-01-02', canal: 'whatsapp', id: 'wa.d1.inicio.a', dias: 1, perfil: 'olvida' }, { fecha: '2027-01-08', canal: 'llamada', id: '', dias: 7, perfil: 'olvida' },
    { fecha: '2027-01-12', canal: 'sms', id: 'sms.d11.inicio.a', dias: 11, perfil: 'olvida' }];
  const pagos = [{ fecha: '2027-01-09', monto: 90000 }];
  const g = [{ tipo: 'promesa', fecha: '2027-01-08', promesa: { monto: 90000, fecha: '2027-01-09', hora: '' } }];
  const pr = C.promesasDe(g, pagos, HOY);
  const F = fila({ contactos, pagos, promesas: pr, senales: [{ fecha: '2027-01-08', senal: 'promesa' }] });
  const R = C.resumen(F, pr, HOY, { sms: 100, hora: 12000 });
  assert.deepEqual([R.respondieron.a, R.respondieron.b], [1, 3]);
  assert.deepEqual([R.comprometieron.a, R.comprometieron.b], [1, 3]);
  assert.equal(R.cumplieron.pct, 1);
  assert.equal(R.pagoWhatsapp.pct, 0); assert.equal(R.pagoLlamada.pct, 1); assert.equal(R.pagoSms.pct, 0);
  assert.deepEqual(R.porEtapa.map(x => x.clave + x.pagaron).sort(), ['d10', 'd110', 'd61']);
  assert.equal(R.mensajesPorPago, 3);
  assert.equal(R.porMensaje.length, 2); assert.equal(R.porPerfil[0].monto, 90000);
  /* 2 min de WhatsApp + 5 de llamada a 200 el minuto, más un SMS de 100. */
  assert.equal(R.gasto, 1500);
  assert.ok(Math.abs(R.costoPorPeso - 1500 / 90000) < 1e-12);
});

test('sin casos no dice «0 %», y sin precios no inventa un costo', () => {
  const R = C.resumen([], [], HOY, {});
  for (const k of ['respondieron', 'comprometieron', 'cumplieron', 'pagoWhatsapp', 'pagoSms', 'pagoLlamada']) assert.equal(R[k].pct, null, k);
  assert.equal(R.mensajesPorPago, null); assert.equal(R.costoPorPeso, null);
  const F = fila({ contactos: [{ fecha: hace(9), canal: 'whatsapp', id: '', dias: 1 }], pagos: [{ fecha: hace(8), monto: 5 }] });
  assert.equal(C.resumen(F, [], HOY, {}).costoPorPeso, null);
});

/* -------------------------------------------------------------------- el A/B */

test('la probabilidad de que gane A es la correcta', () => {
  assert.ok(Math.abs(C.probMejor({ n: 0, pagaron: 0 }, { n: 0, pagaron: 0 }) - 0.5) < 1e-9);
  assert.ok(Math.abs(C.probMejor({ n: 40, pagaron: 12 }, { n: 40, pagaron: 12 }) - 0.5) < 1e-9);
  const a = { n: 40, pagaron: 20 }, b = { n: 35, pagaron: 9 };
  assert.ok(Math.abs(C.probMejor(a, b) + C.probMejor(b, a) - 1) < 1e-9);
  /* Contra una cuenta a mano con cuadrícula fina, que no usa la misma fórmula. */
  const dens = (x, s, n) => Math.pow(x, s) * Math.pow(1 - x, n - s);
  let N = 2000, sa = 0, sb = 0; const pa = [], pb = [];
  for (let i = 0; i < N; i++) { const x = (i + 0.5) / N; pa.push(dens(x, a.pagaron, a.n)); pb.push(dens(x, b.pagaron, b.n)); sa += pa[i]; sb += pb[i]; }
  let ac = 0, p = 0; for (let i = 0; i < N; i++) { p += pa[i] / sa * (ac + pb[i] / sb / 2); ac += pb[i] / sb; }
  assert.ok(Math.abs(C.probMejor(a, b) - p) < 1e-3, C.probMejor(a, b) + ' contra ' + p);
});

test('no declara ganador con pocos casos, ni con diferencia de suerte', () => {
  assert.equal(C.comparar({ n: 10, pagaron: 9 }, { n: 10, pagaron: 1 }).gana, '', 'diez no alcanzan aunque parezca obvio');
  assert.deepEqual([C.comparar({ n: 10, pagaron: 9 }, { n: 42, pagaron: 1 }).faltanA, C.comparar({ n: 10, pagaron: 9 }, { n: 42, pagaron: 1 }).faltanB], [20, 0]);
  assert.equal(C.comparar({ n: 40, pagaron: 14 }, { n: 40, pagaron: 12 }).gana, '');
  assert.equal(C.comparar({ n: 40, pagaron: 24 }, { n: 40, pagaron: 10 }).gana, 'a');
  assert.equal(C.comparar({ n: 40, pagaron: 10 }, { n: 40, pagaron: 24 }).gana, 'b');
});

test('el A y el B se comparan dentro de la misma etapa y situación', () => {
  const x = (clave, n, pagaron) => ({ clave, n, pagaron, monto: 0, respondieron: 0, comprometieron: 0 });
  const L = C.pruebasAB([x('wa.d1.corto.a', 5, 2), x('wa.d1.corto.b', 4, 1), x('wa.d2.corto.a', 9, 1), x('wa.perfil.olvida.a', 9, 1), x('wa.perfil.olvida.b', 9, 1), x('mora', 20, 1)]);
  assert.deepEqual(L.map(p => [p.a.m.id, p.b.m.id]), [['wa.d1.corto.a', 'wa.d1.corto.b']]);
});

/* ------------------------------------------------------------- las sugerencias */

test('da tres opciones con enfoques distintos, llenas y sin huecos', () => {
  for (const d of [-2, 0, 1, 2, 4, 8, 12, 30]) for (const p of Object.keys(B.PERFILES)) for (const s of Object.keys(B.SITUACIONES)) {
    const r = pedir({ dias: d, perfil: p, situacion: s, datos: Object.assign({ monto_pagado: '$100.000' }, DATOS), banderas: { app: true, cierra: true, menos90: true, pactado: s === 'quedo' } });
    assert.ok(r.length >= 1, [d, p, s].join('/'));
    const corta = s === 'gracias' || B.SITUACIONES[s].extra;
    if (!corta) assert.equal(r.length, 3, [d, p, s].join('/'));
    /* A quien ya quiere pagar todo es lo mismo: ponérselo fácil. */
    if (!corta && s !== 'quiere') assert.ok(new Set(r.map(x => x.m.principio)).size >= 2, [d, p, s].join('/'));
    for (const x of r) assert.doesNotMatch(x.texto, /[{}]/, x.m.id);
  }
});

test('a quien no ha pagado no le da las gracias, y a quien pagó no le cobra', () => {
  for (const s of Object.keys(B.SITUACIONES)) for (const x of pedir({ situacion: s, datos: Object.assign({ monto_pagado: '$1' }, DATOS) })) {
    assert.equal(x.m.situacion === 'gracias', s === 'gracias', s + ' ' + x.m.id);
  }
});

test('no da por hecho lo que no pasó: nada de «quedamos en…» a quien no quedó en nada', () => {
  const deTodos = ['inicio', 'sigue', 'persuade', 'corto'];
  for (const s of deTodos) for (let i = 0; i < 25; i++) for (const x of pedir({ situacion: s, semilla: 'c' + i })) {
    assert.ok(deTodos.indexOf(x.m.situacion) >= 0, s + ' → ' + x.m.id);
  }
  /* A quien ya dijo que paga, o ya dio la fecha, no se le vuelve a cobrar: sea quien sea. */
  for (const p of Object.keys(B.PERFILES)) for (const s of ['quiere', 'quedo']) for (let i = 0; i < 8; i++) {
    const r = pedir({ situacion: s, perfil: p, semilla: 'c' + i, banderas: { pactado: true } });
    assert.ok(r.length === 3 && r.every(x => x.m.situacion === s), s + '/' + p + ': ' + r.map(x => x.m.id).join());
  }
  /* Y al revés: con una fecha en pie, «quedamos en…» no se cuela en otra situación. */
  for (const p of Object.keys(B.PERFILES)) for (const s of deTodos.concat(['sin_plata', 'rompio', 'quiere'])) {
    assert.ok(pedir({ situacion: s, perfil: p, banderas: { pactado: true } }).every(x => x.m.situacion !== 'quedo'), s + '/' + p);
  }
});

test('sin un enlace que mandarle, a quien quiere pagar también se le ayuda', () => {
  const sin = Object.assign({}, DATOS, { enlace_pago: null });
  for (const d of [-1, 0, 1, 3, 5, 8, 13, 20]) { const r = pedir({ dias: d, situacion: 'quiere', perfil: 'facilidad', datos: sin }); assert.ok(r.length >= 2 && r.every(x => x.m.situacion === 'quiere'), d + ': ' + r.length); }
});

test('la fecha que dio vale hasta que diga que no puede', () => {
  const promesas = C.promesasDe([Object.assign(promete(hace(1), C.mas(HOY, 1)), { cuando: hace(1) + 'T15:00:00.000Z' })], [], HOY);
  assert.equal(sit({ promesas, senales: [{ fecha: hace(1), cuando: hace(1) + 'T15:00:00.000Z', senal: 'promesa' }] }), 'quedo');
  assert.equal(sit({ promesas, senales: [{ fecha: hace(1), cuando: hace(1) + 'T14:00:00.000Z', senal: 'sin_plata' }] }), 'quedo', 'primero dijo que no tenía, y después dio la fecha');
  assert.equal(sit({ promesas, senales: [{ fecha: hace(1), cuando: hace(1) + 'T18:00:00.000Z', senal: 'sin_plata' }] }), 'sin_plata');
  assert.equal(sit({ promesas, senales: [{ fecha: hace(0), senal: 'negociar' }] }), 'sin_plata');
  assert.equal(sit({ promesas, senales: [{ fecha: hace(0), senal: 'contesto' }] }), 'quedo');
});

test('«¿en qué paso te quedaste?» es para quien ya tiene su enlace; a quien lo está esperando se le dice que ya va', () => {
  const quiere = (banderas, i) => pedir({ dias: 4, situacion: 'quiere', perfil: 'facilidad', banderas, semilla: 's' + i, cuantos: 9 }).map(x => x.m);
  for (let i = 0; i < 6; i++) {
    assert.ok(quiere({ app: true }, i).every(m => !['con_enlace', 'espera'].includes(m.si)));
    assert.ok(quiere({ app: true, con_enlace: true }, i).some(m => /en qué paso te quedaste/.test(m.texto)));
    const e = quiere({ app: true, espera: true }, i); assert.ok(e.length >= 2 && e.every(m => m.si === 'espera'), e.map(m => m.id).join());
  }
  for (const m of B.TODOS) if (/en qué paso|el enlace no te abre/.test(m.texto)) assert.equal(m.si, 'con_enlace', m.id);
});

test('lo que el asesor pide manda: canal, situación y objetivo', () => {
  assert.ok(pedir({ canal: 'sms' }).every(x => x.m.canal === 'sms'));
  assert.ok(pedir({ objetivo: 'compromiso' }).every(x => x.m.objetivo === 'compromiso'));
  assert.equal(pedir({ situacion: 'sin_plata' })[0].m.situacion, 'sin_plata');
  /* Si no hay ninguno con ese objetivo, no se queda en blanco. */
  assert.ok(pedir({ situacion: 'gracias', objetivo: 'recordar', datos: Object.assign({ monto_pagado: '$1' }, DATOS) }).length >= 1);
});

test('el mismo cliente ve lo mismo todo el día, y entre clientes se reparten las versiones', () => {
  const ids = s => pedir({ semilla: s }).map(x => x.m.id).join();
  assert.equal(ids('s1|' + HOY), ids('s1|' + HOY));
  const primeros = new Set(Array.from({ length: 60 }, (_, i) => pedir({ semilla: 'cliente' + i })[0].m.id));
  assert.ok(primeros.has('wa.d4.inicio.a') && primeros.has('wa.d4.inicio.b'), [...primeros].join());
});

test('no repite el que ya le mandaron este mes, y «otras» trae otras', () => {
  const uno = pedir({})[0].m.id;
  const r = pedir({ contactos: [{ fecha: hace(3), id: uno, canal: 'whatsapp' }] });
  assert.ok(r.every(x => x.m.id !== uno), uno);
  const van = pedir({}).map(x => x.m.id), otras = pedir({ saltar: van }).map(x => x.m.id);
  assert.ok(otras.length === 3 && otras.every(x => van.indexOf(x) < 0));
});

test('aprende: con resultados claros, el que trae pagos sube', () => {
  const F = [];
  for (let i = 0; i < 60; i++) {
    F.push({ id: 'wa.d4.inicio.a', principio: 'B', etapa: 'd4', fecha: '2026-12-01', pago: i % 10 < 8 ? 100 : 0 });
    F.push({ id: 'wa.d4.inicio.b', principio: 'G', etapa: 'd4', fecha: '2026-12-01', pago: 0 });
  }
  const sabe = C.aprender(F, HOY);
  assert.ok(sabe.de(B.porId('wa.d4.inicio.a'), 'd4').tasa > 0.7);
  assert.ok(sabe.de(B.porId('wa.d4.inicio.b'), 'd4').tasa < 0.1);
  let gana = 0; for (let i = 0; i < 40; i++) if (pedir({ sabe, semilla: 'c' + i })[0].m.id === 'wa.d4.inicio.a') gana++;
  assert.ok(gana >= 36, 'salió de primero ' + gana + ' de 40');
  assert.match(pedir({ sabe })[0].porque.join(' '), /pagaron 48 de 60/);
});

test('con poca historia, a un mensaje nuevo le ayuda lo que ha hecho su enfoque', () => {
  const F = Array.from({ length: 30 }, (_, i) => ({ id: 'wa.d1.sigue.a', principio: 'B', etapa: 'd1', fecha: '2026-12-01', pago: i < 24 ? 1 : 0 }))
    .concat(Array.from({ length: 30 }, () => ({ id: 'wa.d1.inicio.b', principio: 'C', etapa: 'd1', fecha: '2026-12-01', pago: 0 })));
  const s = C.aprender(F, HOY);
  /* Ninguno de estos dos se ha mandado nunca: solo se sabe del enfoque. */
  assert.ok(s.de(B.porId('wa.d4.corto.a'), 'd4').tasa > s.de(B.porId('wa.d4.sigue.b'), 'd4').tasa + 0.3);
  /* Y sin nada de historia, todos parten iguales. */
  const cero = C.aprender([], HOY);
  assert.equal(cero.de(B.porId('wa.d4.corto.a'), 'd4').tasa, cero.de(B.porId('wa.d4.sigue.b'), 'd4').tasa);
});

/* ------------------------------------------------------------- cómo está hecho */

test('es puro: ni pantalla, ni red, ni reloj, ni azar de verdad', () => {
  for (const f of ['cobranza-cerebro.js', 'cobranza-biblioteca.js']) {
    const t = fs.readFileSync(path.join(__dirname, '..', 'panel', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\(function \(\) \{ try.*$/m, '');
    assert.doesNotMatch(t, /\bdocument\.|\bfetch\(|localStorage|setItem|Math\.random|new Date\(\)|Date\.now|innerHTML/, f);
  }
});
