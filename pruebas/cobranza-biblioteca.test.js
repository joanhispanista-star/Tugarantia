/* ============================================================================
 * LA BIBLIOTECA DE MENSAJES DE COBRO — 30 de diciembre de 2026
 *
 * Son más de doscientos textos y los lee un cliente que debe plata. Aquí se vigila lo
 * que un ojo cansado no ve en el número 140: una palabra que asusta, una llave que no
 * existe, un SMS que se paga doble, o una afirmación que solo es cierta a veces.
 * ==========================================================================*/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../panel/cobranza-biblioteca.js');
const E = require('../app/cobranza-envio.js');

/* Un caso con todo: el nombre largo y la plata grande, que es donde se rompe el largo. */
const DATOS = { nombre_cliente: 'Alejandra', valor_total: '$1.246.000', monto_pendiente: '$1.200.000', saldo_pendiente: '$646.000',
  valor_recargo: '$46.000', recargo_diario: '$10.000', valor_manana: '$1.256.000', dias_mora: '12', fecha_vencimiento: '31 de diciembre',
  fecha_siguiente: '15 de enero', valor_prorroga: '$246.000', garantia_suma: '$160.000', garantia_total: '$1.320.000',
  beneficio_al_dia: 'puedes tener dos créditos a la vez', pagos_a_tiempo: '4', monto_pagado: '$600.000', monto_compromiso: '$300.000',
  fecha_compromiso: 'viernes 2 de enero', hora_compromiso: '3:00 p. m.', veces_corrida: '2', codigo_credito: 'CR-0012',
  enlace_pago: 'https://tugarantia.net/app/', telefono: '3001234567', nombre_asesor: 'Camila' };
const DATOS_SMS = Object.assign({}, DATOS, { fecha_vencimiento: '31 dic', fecha_siguiente: '15 ene', monto_compromiso: '$1.300.000', fecha_compromiso: 'vie 2 ene' });
const lleno = m => B.rellenar(m.texto, m.canal === 'sms' ? DATOS_SMS : DATOS);
const pelado = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* Lo que dice la llamada también lo oye el cliente. */
const LLAMADA = [B.LLAMADA.quien, B.LLAMADA.despedida]
  .concat(Object.values(B.LLAMADA.etapas).concat(Object.values(B.LLAMADA.casos)).flatMap(e => [e.abrir, e.pregunta].concat(e.salidas)))
  .concat(B.LLAMADA.si_dice.map(x => x.di));

/* Las diez que Joan pidió, y cuatro que se agregaron: esas no se parten por etapa. */
const LAS_DIEZ = Object.keys(B.SITUACIONES).filter(s => !B.SITUACIONES[s].extra);

test('hay al menos dos WhatsApp distintos en cada etapa y cada situación', () => {
  assert.equal(LAS_DIEZ.length, 10);
  for (const s of Object.keys(B.SITUACIONES).filter(x => B.SITUACIONES[x].extra)) assert.ok(B.TODOS.filter(m => m.situacion === s && m.etapa === '*').length >= 2, s);
  for (const e of B.ETAPAS) for (const s of LAS_DIEZ) {
    const n = B.TODOS.filter(m => m.canal === 'whatsapp' && !m.perfil && m.etapa === e.id && m.situacion === s);
    assert.ok(n.length >= 2, e.id + '/' + s + ' tiene ' + n.length);
  }
});

test('cada situación tiene al menos un mensaje que sirve siempre, sin condición', () => {
  /* Si los dos llevaran condición, a un crédito a cuotas no habría qué mandarle. */
  for (const e of B.ETAPAS) for (const s of LAS_DIEZ) {
    const n = B.TODOS.filter(m => m.canal === 'whatsapp' && !m.perfil && m.etapa === e.id && m.situacion === s && !m.si);
    assert.ok(n.length >= 1, e.id + '/' + s);
  }
});

test('SMS, voz y aviso de la app: en todas las etapas', () => {
  for (const e of B.ETAPAS) {
    assert.ok(B.TODOS.filter(m => m.canal === 'sms' && m.etapa === e.id).length >= 5, 'sms ' + e.id);
    assert.ok(B.TODOS.filter(m => m.canal === 'voz' && m.etapa === e.id).length >= 2, 'voz ' + e.id);
    assert.ok(B.TODOS.filter(m => m.canal === 'app' && m.etapa === e.id).length >= 2, 'app ' + e.id);
    const g = B.LLAMADA.etapas[e.id];
    assert.ok(g && g.abrir && g.pregunta && g.salidas.length >= 2, 'llamada ' + e.id);
  }
});

test('los nombres no se repiten y tienen siempre la misma forma', () => {
  const vistos = new Set();
  for (const m of B.TODOS) {
    assert.ok(!vistos.has(m.id), 'repetido ' + m.id); vistos.add(m.id);
    assert.match(m.id, /^(wa|sms|voz|app)\.[a-z0-9_*]+\.[a-z_]+\.[a-j]$/);
    assert.equal(B.porId(m.id), m);
  }
});

test('cada mensaje dice qué busca, con un principio y un objetivo que existen', () => {
  for (const m of B.TODOS) {
    assert.ok(B.PRINCIPIOS[m.principio], m.id + ' principio ' + m.principio);
    assert.ok(B.OBJETIVOS[m.objetivo], m.id + ' objetivo ' + m.objetivo);
    assert.ok(B.SITUACIONES[m.situacion], m.id + ' situación ' + m.situacion);
    assert.ok(!m.perfil || B.PERFILES[m.perfil], m.id + ' perfil ' + m.perfil);
  }
  /* Los diez principios del encargo se usan de verdad. */
  for (const p of Object.keys(B.PRINCIPIOS)) assert.ok(B.TODOS.some(m => m.principio === p), 'nadie usa ' + p);
});

test('solo usa llaves que existen', () => {
  for (const m of B.TODOS) for (const k of m.llaves) assert.ok(B.LLAVES[k], m.id + ' pide {' + k + '}');
  for (const t of LLAMADA) for (const k of B.llavesDe(t)) assert.ok(B.LLAVES[k], 'la llamada pide {' + k + '}');
  for (const a of Object.values(B.ALIAS)) assert.ok(B.LLAVES[a], 'alias a ' + a);
});

test('las once llaves que pidió Joan existen con su nombre', () => {
  for (const k of ['nombre_cliente', 'monto_pendiente', 'dias_mora', 'fecha_vencimiento', 'valor_recargo', 'valor_total', 'enlace_pago',
    'hora_compromiso', 'fecha_compromiso', 'nombre_asesor', 'saldo_pendiente']) assert.ok(B.LLAVES[k], k);
});

test('con un dato que falta el mensaje no se ofrece, y nunca sale un hueco', () => {
  const sinProrroga = Object.assign({}, DATOS, { valor_prorroga: null });
  const r = B.elegibles({ canal: 'whatsapp', etapa: 'd2', datos: sinProrroga, banderas: {} });
  assert.ok(r.length > 10);
  assert.ok(r.every(m => m.llaves.indexOf('valor_prorroga') < 0));
  for (const v of [undefined, null, '', '   ']) assert.deepEqual(B.faltantes('Hola {nombre_cliente}', { nombre_cliente: v }), ['nombre_cliente']);
  /* La llave sin dato se queda a la vista, para que nadie la mande sin verla. */
  assert.equal(B.rellenar('Son {valor_total}, {nombre_cliente}', { nombre_cliente: 'Ana' }), 'Son {valor_total}, Ana');
  /* Y las de los textos viejos también se llenan. */
  assert.equal(B.rellenar('{nombre}: {saldo}', { nombre_cliente: 'Ana', valor_total: '$1' }), 'Ana: $1');
});

test('a quien no tiene la app no se le manda a la app', () => {
  assert.equal(B.pideApp('Paga en tugarantia.net'), true); assert.equal(B.pideApp('Lo haces en «Pagar crédito»'), true); assert.equal(B.pideApp('Míralo en tu app'), true);
  assert.equal(B.pideApp('Está en nuestra página, tugarantia.net'), false); assert.equal(B.pideApp('Aplica hoy'), false);
  const todo = Object.assign({}, DATOS); let con = 0;
  for (const e of B.ETAPAS) for (const canal of ['whatsapp', 'sms', 'voz']) {
    for (const m of B.elegibles({ canal, etapa: e.id, datos: todo, banderas: { pactado: true, cierra: true, menos90: true } })) assert.doesNotMatch(m.texto.replace(/nuestra página, tugarantia\.net/, ''), /\bapp\b|aplicación|tugarantia\.net|«Pagar/, m.id);
    con += B.elegibles({ canal, etapa: e.id, datos: todo, banderas: { app: true } }).length - B.elegibles({ canal, etapa: e.id, datos: todo, banderas: {} }).length;
  }
  assert.ok(con > 20, 'a quien sí la tiene, esos sí se le ofrecen: ' + con);
  /* En su propio canal no se mira: si no la tiene, la pantalla lo dice. */
  assert.ok(B.TODOS.filter(m => m.canal === 'app').every(m => !m.app));
  /* La llamada la oye cualquiera. */
  for (const t of LLAMADA) assert.equal(B.pideApp(t.replace('las condiciones de tugarantia.net', '')), false, t);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'legal', 'terminos.html'), 'utf8'), /<dt>Teléfono<\/dt>/, 'los textos dicen que el teléfono está en las condiciones');
});

test('lo que cada perfil pide evitar, el sistema sabe reconocerlo, y sus propios mensajes no lo hacen', () => {
  const con = B.TODOS.filter(m => m.perfil); let reglas = 0;
  for (const p of Object.keys(B.PERFILES)) {
    if (B.PERFILES[p].no) { reglas++; assert.ok(B.TODOS.some(m => B.choca(m, p)), p + ': la regla no reconoce nada'); }
    for (const m of con.filter(m => m.perfil === p)) assert.equal(B.choca(m, p, m.situacion), false, m.id);
  }
  assert.ok(reglas >= 8, 'reglas: ' + reglas);
  const de = id => B.porId(id);
  assert.equal(B.choca(de('wa.d1.sigue.b'), 'olvida'), true, 'le habla de recargo'); assert.equal(B.choca(de('wa.d1.corto.a'), 'olvida'), false);
  assert.equal(B.choca(de('wa.d1.corto.a'), 'nuevo', 'sin_plata'), true, 'le pide todo'); assert.equal(B.choca(de('wa.d1.sin_plata.b'), 'nuevo', 'sin_plata'), false);
});

test('sin enlace y sin la app hay con qué empezar y con qué animar, en cada etapa', () => {
  for (const e of B.ETAPAS) for (const s of ['inicio', 'persuade', 'sigue', 'corto', 'sin_plata', 'rompio']) assert.ok(B.TODOS.some(m => m.canal === 'whatsapp' && !m.perfil && m.etapa === e.id && m.situacion === s && !m.si && !m.app && !m.llaves.includes('enlace_pago')), e.id + ' / ' + s);
});

test('a quien no tiene la app, ni un recargo que valga la pena decir, también hay qué mandarle', () => {
  const poco = { nombre_cliente: 'Ana', valor_total: '$150.000', monto_pendiente: '$150.000', fecha_vencimiento: '16 de enero', dias_mora: '4', telefono: '3001234567' };
  for (const e of B.ETAPAS) for (const canal of ['whatsapp', 'sms', 'voz']) {
    const L = B.elegibles({ canal, etapa: e.id, datos: poco, banderas: {} }).filter(m => !m.perfil && ['inicio', 'sigue', 'persuade', 'corto'].includes(m.situacion));
    assert.ok(L.length >= (canal === 'voz' ? 1 : 2), e.id + '/' + canal + ': ' + L.length);
  }
});

test('una hora al final de la frase no deja dos puntos seguidos', () => {
  assert.equal(B.rellenar('Quedamos a las {hora_compromiso}. ¿Sigue en pie?', { hora_compromiso: '3:00 p. m.' }), 'Quedamos a las 3:00 p. m. ¿Sigue en pie?');
  assert.equal(B.rellenar('Espera... {nombre_cliente}', { nombre_cliente: 'Ana' }), 'Espera... Ana');
});

test('lleno, ninguno deja una llave ni un espacio doble', () => {
  for (const m of B.TODOS) {
    assert.doesNotMatch(lleno(m), /[{}]/, m.id);
    assert.doesNotMatch(lleno(m), / {2}| ,| \./, m.id);
  }
});

test('antes de la fecha y ese día no se habla de días de atraso ni de recargo causado', () => {
  for (const m of B.TODOS.filter(x => x.etapa === 'antes' || x.etapa === 'hoy')) {
    for (const k of ['dias_mora', 'valor_recargo', 'recargo_diario']) assert.ok(m.llaves.indexOf(k) < 0, m.id + ' usa ' + k);
  }
  /* «1 días»: el primer día no puede decir cuántos van. */
  for (const m of B.TODOS.filter(x => x.etapa === 'd1' || x.etapa === 'mora')) assert.ok(m.llaves.indexOf('dias_mora') < 0, m.id);
});

test('ni una palabra que asuste, avergüence o amenace', () => {
  const NO = /deudor|moros[oa]|\bobligacion|juridic|\bembarg|carcel|\bpreso|demand|denunci|abogad|juzgad|datacredito|central(es)? de riesgo|report(ar|e|ad)|lista negra|ultim[ao] (oportunidad|aviso|llamado|plazo)|\burgente|inmediat|de lo contrario|consecuencia|vecin|\bjefe|tu familia|tus referencias|verguenza|visitar|\bir a tu casa|cobro coactivo|castig|incumplid|irresponsab|\bmora\b|cartera/;
  for (const m of B.TODOS) assert.doesNotMatch(pelado(lleno(m)), NO, m.id + ': ' + m.texto);
  for (const t of LLAMADA) assert.doesNotMatch(pelado(t), NO, t);
});

test('no se pregunta por qué no ha pagado (Ley 2300, artículo 7)', () => {
  const NO = /por que no|por que (te|se)|\bmotivo|\brazon|(¿|^)que (te )?paso|que (te )?sucedio|cual fue el problema|cuentanos (como|que)|como (estas|va todo)/;
  for (const m of B.TODOS) assert.doesNotMatch(pelado(lleno(m)), NO, m.id + ': ' + m.texto);
  for (const t of LLAMADA) assert.doesNotMatch(pelado(t), NO, t);
});

test('no le dice al cliente que vimos que leyó', () => {
  for (const m of B.TODOS) assert.doesNotMatch(pelado(lleno(m)), /leiste|has leido|vimos que (lo )?(leiste|viste)|en visto|abriste el mensaje/, m.id);
});

test('no dice lo que hicieron otros clientes, ni porcentajes', () => {
  for (const m of B.TODOS) {
    assert.doesNotMatch(pelado(lleno(m)), /otros clientes|la mayoria|todos (nuestros )?los? clientes|nadie mas|\d+ de cada/, m.id);
    assert.doesNotMatch(lleno(m), /%|por ciento/, m.id);
  }
});

test('la voz de la casa: tuteo, plural y «aquí»', () => {
  for (const m of B.TODOS) {
    const t = pelado(lleno(m));
    assert.doesNotMatch(t, /\busted|\bsu pago|\bsu fecha|\baca\b|\bcontacteme|\bestimad/, m.id);
    /* Quien escribe es Tu Garantía: nada en singular. En la llamada sí habla una persona. */
    assert.doesNotMatch(t, /\bte escribo\b|\bme avisas\b|\bme confirmas\b|\bquiero que\b|\bnecesito que\b|\bte espero\b/, m.id);
  }
});

test('no supone si es hombre o mujer', () => {
  for (const m of B.TODOS) assert.doesNotMatch(pelado(lleno(m)), /\btranquil[oa]\b|\bbienvenid[oa]\b|\btu mism[oa]\b|\bapretad[oa] de\b|\bpreocupad[oa]\b|\binteresad[oa]\b|\bocupad[oa]\b/, m.id);
});

test('lo que solo es cierto a veces lleva su condición', () => {
  for (const m of B.TODOS) {
    const t = pelado(m.texto);
    if (m.situacion !== 'gracias' && /cierras este credito|credito queda cerrado|este se cierra|cerrar este credito|lo cierras hoy|cuando cierras/.test(t)) assert.equal(m.si, 'cierra', m.id);
    if (m.situacion === 'gracias' && /quedo cerrado|cerraste/.test(t)) assert.equal(m.si, 'cerro', m.id);
    if (m.situacion === 'gracias' && m.llaves.indexOf('saldo_pendiente') >= 0) assert.equal(m.si, 'abono', m.id);
    if (/no borra tu garantia|tu garantia esta donde/.test(t)) assert.equal(m.si, 'menos90', m.id);
    /* Hablar de una fecha que todavía no llega pide que exista; de la que se cayó, no. */
    if (m.llaves.indexOf('fecha_compromiso') >= 0) assert.equal(m.si === 'pactado', m.situacion === 'quedo', m.id);
    if (m.situacion === 'quedo') assert.equal(m.si, 'pactado', m.id);
  }
});

test('las condiciones publicadas dicen lo que estos textos afirman', () => {
  /* Si un día cambia legal/terminos.html, esta prueba avisa que hay mensajes por revisar. */
  const t = fs.readFileSync(path.join(__dirname, '..', 'legal', 'terminos.html'), 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(t, /recargo se puede negociar/i);
  assert.match(t, /por escrito/i);
  assert.match(t, /pr[oó]rroga/i);
  assert.match(t, /Tu cupo es tu garant[ií]a, uno a uno/i);
});

test('cada SMS cabe en uno solo, con la salida puesta y sin tildes', () => {
  for (const m of B.TODOS.filter(x => x.canal === 'sms')) {
    const t = lleno(m) + (/[.!?]$/.test(lleno(m)) ? '' : '.') + E.SALIDA_SMS;
    assert.equal(E.sinTildes(t), t, m.id + ' trae tildes o signos que lo encarecen: ' + t);
    assert.equal(E.pedazosSMS(t).pedazos, 1, m.id + ' mide ' + t.length + ': ' + t);
    assert.match(t, /^Tu Garantia: /, m.id);
  }
});

test('un SMS no se puede contestar: si pide algo, dice a dónde', () => {
  for (const m of B.TODOS.filter(x => x.canal === 'sms' && x.objetivo !== 'agradecer')) {
    assert.match(m.texto, /tugarantia\.net|\{telefono\}/, m.id);
  }
});

test('los WhatsApp son cortos, y los «cortos» lo son de verdad', () => {
  for (const m of B.TODOS.filter(x => x.canal === 'whatsapp')) {
    const t = lleno(m).replace(DATOS.enlace_pago, '');
    assert.ok(t.length <= 260, m.id + ' mide ' + t.length);
    if (m.situacion === 'corto') assert.ok(t.length <= 135, m.id + ' «corto» mide ' + t.length);
    assert.ok((t.match(/\?/g) || []).length <= 2, m.id + ' hace muchas preguntas');
  }
  for (const m of B.TODOS.filter(x => x.canal === 'app')) assert.ok(lleno(m).length <= 170, m.id + ' mide ' + lleno(m).length);
  for (const m of B.TODOS.filter(x => x.canal === 'voz')) assert.doesNotMatch(m.texto, /\{enlace_pago\}|http|\n/, m.id);
});

test('no hay dos mensajes que digan casi lo mismo', () => {
  const palabras = t => new Set(pelado(t).replace(/\{\w+\}/g, ' ').split(/[^a-z0-9]+/).filter(p => p.length > 3));
  const L = B.TODOS.filter(m => m.canal === 'whatsapp').map(m => ({ id: m.id, p: palabras(m.texto) }));
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j]; let dos = 0; a.p.forEach(x => { if (b.p.has(x)) dos++; });
    const todas = a.p.size + b.p.size - dos;
    assert.ok(dos / todas < 0.72, a.id + ' y ' + b.id + ' se parecen demasiado');
  }
});

test('las etapas no dejan ningún día por fuera', () => {
  const de = d => (B.etapaDe(d) || {}).id;
  assert.deepEqual([-2, -1, 0, 1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 200].map(de),
    ['antes', 'antes', 'hoy', 'd1', 'd2', 'd2', 'd4', 'd4', 'd6', 'd6', 'd11', 'd11', 'd16', 'd16']);
  assert.equal(B.etapaDe('x'), null);
});

test('los diez perfiles del encargo están, y cada uno describe un hecho', () => {
  const pedidos = ['olvidadizo', 'procrastinador', 'evita las comunicaciones', 'capacidad de pago', 'dificultades', 'desconfiado',
    'promete constantemente', 'reincidente', 'necesita negociar', 'facilidades'];
  const suyos = Object.values(B.PERFILES).map(p => p.encargo).join(' | ');
  for (const p of pedidos) assert.match(suyos, new RegExp(p), p);
  for (const [k, p] of Object.entries(B.PERFILES)) {
    for (const c of ['et', 'hecho', 'estrategia', 'tono', 'evita']) assert.ok(p[c], k + ' sin ' + c);
    for (const s of p.situaciones) assert.ok(B.SITUACIONES[s], k + ': ' + s);
    for (const x of p.principios) assert.ok(B.PRINCIPIOS[x], k + ': ' + x);
    if (k !== 'nuevo') assert.ok(B.TODOS.filter(m => m.perfil === k).length >= 3, k + ' no tiene tres mensajes propios');
    /* El nombre no califica a la persona: es lo que se podría mostrar si pide sus datos. */
    assert.doesNotMatch(pelado(p.et), /olvidadiz|perezos|mala paga|desconfiad|mentiros|vago|problematic/, k);
  }
});

test('el nombre de un mensaje se entiende en la historia del cliente', () => {
  assert.equal(B.nombreDe('wa.d4.rompio.a'), 'Se comprometió y no cumplió · Compromiso');
  assert.equal(B.nombreDe('mora'), '');
});
