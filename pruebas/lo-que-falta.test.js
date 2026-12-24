/* ============================================================================
 * LO QUE EL CLIENTE DEJÓ EN BLANCO — 15 de diciembre de 2026
 *
 *   node --test pruebas/lo-que-falta.test.js
 *
 * Joan: «quiero que también al yo ver la información del cliente me muestres lo
 * que le falta por diligenciar… que me muestres o lo dejes en blanco, para yo
 * saber qué más le faltó».
 *
 * Lo que vigila:
 *   · que NADA de lo que pregunta el registro se pueda callar: cada pregunta de
 *     app/cuenta.js sale en la ficha y en «👁 Ver datos», llena o «sin llenar»; y
 *     una pregunta nueva sale sola;
 *   · que arriba se diga cuánto falta y qué, con nombres que se entienden sueltos,
 *     y sin mezclar lo obligatorio con lo opcional;
 *   · que no se afirme lo que no se sabe: una foto que la nube no contestó no es
 *     una foto que falta; lo que está en su registro y no en la ficha no es un dato
 *     en blanco; y de una ficha hecha a mano no se dice que el cliente dejó vacío
 *     lo que nadie le preguntó;
 *   · que nada de lo que escribió el cliente llegue a la pantalla como código.
 *
 * Nada sale a internet: la nube es de mentira.
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..');
const L = require('../panel/lo-que-falta.js');
const U = require('../app/cuenta.js');
const CP = require('../app/cuentas-pago.js');
const R = require('../panel/crm-remoto.js');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const CRM = fs.readFileSync(path.join(RAIZ, 'panel', 'crm.html'), 'utf8').replace(/\r\n/g, '\n');
const visible = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/* Los nombres con que el CRM llama cada pregunta, sacados del CRM y no copiados. */
const ETIQUETAS = new Function('return ' + /const ETIQUETAS_VINCULACION=(\{[\s\S]*?\n?[^\n]*\});\n/.exec(CRM)[1])();
const COP = n => '$' + Math.round(n).toLocaleString('es-CO');
const E = { campos: U.CAMPOS, etiquetas: ETIQUETAS, pesos: COP };

const LLENO = {
  nombres: 'Ana Maria', apellidos: 'Prueba Mora', tipo_doc: 'Cédula de ciudadanía', documento: '1000000001', expedicion: '2012-05-18',
  celular: '3001112201', celular2: '3009998877', correo: 'ana@ejemplo.com',
  ciudad: 'Bogotá', barrio: 'Centro', direccion: 'Calle 1 # 2-3', tipo_vivienda: 'Arriendo', anos_direccion: '1 a 3 años',
  ocupacion: 'Empleado', empresa: 'Tienda de ejemplo', cargo: 'Vendedora', antiguedad: '1 a 3 años',
  ingreso_mes: '2000000', gastos_mes: '800000', dia_pago: 'Quincenal (15 y 30)',
  ref1_nombre: 'Luz Prueba', ref1_parentesco: 'Hermana', ref1_celular: '3002223344',
  ref2_nombre: 'Juan Prueba', ref2_parentesco: 'Amigo', ref2_celular: '3004445566',
  nequi: '3001112201', cuentas_mias: 'si', cuentas_sello: 'a'.repeat(32), autorizacion_version: '2026-10-19',
  fotos_tomadas: 'cedula_reverso,cedula_frente,selfie', cedula_leida_con: 'codigo'
};
const sin = (d, ...ks) => { const o = Object.assign({}, d); ks.forEach(k => { delete o[k]; }); return o; };
const blancoDe = datos => L.enBlanco(L.delRegistro({ datos }, E));
const aviso = x => L.aviso(Object.assign({ blanco: { obligatorios: [], opcionales: [] } }, x));

/* ============================================================================
 * 1. NADA SE CALLA
 * ========================================================================== */
describe('la lista sale de las preguntas del registro, no de una copia', () => {
  test('cada pregunta del formulario sale, llena o en blanco, y con el mismo «obligatorio»', () => {
    for (const datos of [LLENO, {}, null]) {
      const rs = L.delRegistro({ nombre: datos ? '' : '', datos }, E);
      for (const c of U.CAMPOS) {
        const r = rs.find(x => x.id === c.id);
        assert.ok(r, 'se calló ' + c.id);
        assert.equal(r.obligatorio, c.obligatorio, c.id);
        assert.equal(r.grupo, c.grupo, c.id);
        assert.equal(!!r.v, !!(datos && datos[c.id]), c.id);
      }
      const h = visible(L.pintar(rs));
      U.CAMPOS.forEach(c => assert.ok(h.includes(ETIQUETAS[c.id] || c.etiqueta), 'no se pintó ' + c.id));
    }
  });

  test('una pregunta nueva del registro sale sola, aunque el CRM todavía no le tenga nombre', () => {
    const campos = U.CAMPOS.concat([{ id: 'mascota', etiqueta: 'Tienes mascota', grupo: 'domicilio', tipo: 'texto', obligatorio: true },
                                    { id: 'signo', etiqueta: 'Tu signo', grupo: 'un_grupo_nuevo', tipo: 'texto', obligatorio: true }]);
    const rs = L.delRegistro({ datos: LLENO }, Object.assign({}, E, { campos }));
    assert.deepEqual(L.enBlanco(rs).obligatorios, ['Tienes mascota', 'Tu signo']);
    assert.match(visible(L.pintar(rs)), /Tienes mascota sin llenar/);
    assert.match(visible(L.pintar(rs)), /Tu signo sin llenar/, 'un grupo que aquí no se conoce también se pinta');
  });

  test('los grupos y las ocho llaves de cobro son los del registro', () => {
    const grupos = L.GRUPOS.map(g => g.id);
    U.GRUPOS.forEach(g => assert.ok(grupos.includes(g.id), 'falta el grupo ' + g.id));
    assert.deepEqual(L.DE_COBRO, CP.LLAVES_DEL_REGISTRO);
  });

  test('lo que no escribió la persona no se pinta: el sello y lo que anotó su teléfono de las fotos', () => {
    const h = visible(L.pintar(L.delRegistro({ datos: LLENO }, E)));
    assert.ok(!h.includes('a'.repeat(32)));
    assert.ok(!/cedula_reverso|codigo\b/.test(h), h);
    assert.match(h, /Versión de la política que aceptó 2026-10-19/);
  });

  test('una llave que nadie conoce se sigue viendo, y vacía no es un faltante', () => {
    const rs = L.delRegistro({ datos: Object.assign({}, LLENO, { algo_nuevo: 'hola', otra_cosa: '' }) }, E);
    assert.match(visible(L.pintar(rs)), /Además .*algo nuevo hola/);
    assert.deepEqual(L.enBlanco(rs), { obligatorios: [], opcionales: [] });
  });
});

/* ============================================================================
 * 2. QUÉ ES ESTAR EN BLANCO
 * ========================================================================== */
describe('qué cuenta como en blanco', () => {
  test('vacío, espacios, null y sin la llave: en blanco. Un cero escrito, no', () => {
    for (const v of ['', '   ', null, undefined]) assert.deepEqual(blancoDe(Object.assign({}, LLENO, { barrio: v })).obligatorios, ['Barrio']);
    const rs = L.delRegistro({ datos: Object.assign({}, LLENO, { gastos_mes: '0' }) }, E);
    assert.deepEqual(L.enBlanco(rs).obligatorios, [], 'quien vive con su familia y no paga nada contestó: cero');
    assert.equal(rs.find(r => r.id === 'gastos_mes').v, '$0');
  });

  test('lo obligatorio y lo opcional van aparte', () => {
    const b = blancoDe(sin(LLENO, 'correo', 'cargo', 'direccion'));
    assert.deepEqual(b, { obligatorios: ['Correo'], opcionales: ['Dirección', 'Su cargo'] });
    const h = L.pintar(L.delRegistro({ datos: sin(LLENO, 'correo', 'cargo') }, E));
    assert.match(h, /Correo<\/span><span class="vv"><span class="en-blanco">sin llenar<\/span>/);
    assert.match(h, /Su cargo<\/span><span class="vv"><span class="en-blanco opcional">en blanco · opcional<\/span>/);
  });

  test('una referencia entera en blanco es UNA cosa; a medias, se dice qué parte', () => {
    assert.deepEqual(blancoDe(sin(LLENO, 'ref2_nombre', 'ref2_parentesco', 'ref2_celular')).obligatorios, ['Segunda referencia']);
    assert.deepEqual(blancoDe(sin(LLENO, 'ref1_celular')).obligatorios, ['Celular de la primera referencia']);
    assert.deepEqual(blancoDe(sin(LLENO, 'ref2_nombre', 'ref2_parentesco')).obligatorios, ['Nombre de la segunda referencia', 'Parentesco de la segunda referencia']);
  });

  test('con una forma de recibir la plata basta; sin ninguna es UN dato en blanco', () => {
    for (const d of [{ nequi: '3001112201' }, { daviplata: '3001112201' }, { llave_breb: '@ANA12345' }, { banco: 'Banco X', banco_tipo: 'Ahorros', banco_numero: '123456' }]) {
      assert.deepEqual(blancoDe(Object.assign(sin(LLENO, 'nequi'), d)).obligatorios, [], JSON.stringify(d));
    }
    assert.deepEqual(blancoDe(sin(LLENO, 'nequi', 'cuentas_mias')).obligatorios, ['Dónde recibe la plata']);
    assert.deepEqual(blancoDe(sin(LLENO, 'nequi')).obligatorios, ['Dónde recibe la plata'], '«son mías» sin ninguna cuenta no es una cuenta');
    assert.match(visible(L.pintar(L.delRegistro({ datos: sin(LLENO, 'nequi') }, E))), /Dónde recibe la plata Nequi, Daviplata, Bre-B o banco sin llenar/);
  });

  test('cada dato se llama distinto en el resumen: nada de «Cuánto lleva ahí» dos veces', () => {
    const b = blancoDe({}), todos = b.obligatorios.concat(b.opcionales);
    assert.equal(new Set(todos).size, todos.length);
    /* 26 preguntas + la cuenta; las 6 de las referencias se leen como 2. */
    assert.equal(todos.length, U.CAMPOS.length - 6 + 2 + 1);
    ['Cuánto lleva ahí', 'Qué es suyo', 'Su celular', 'Su vivienda es'].forEach(x => assert.ok(!todos.includes(x), '«' + x + '» suelto no dice de qué'));
  });

  test('la plata se lee como plata, y lo que no es un número queda como lo escribió', () => {
    const v = x => L.delRegistro({ datos: Object.assign({}, LLENO, { ingreso_mes: x }) }, E).find(r => r.id === 'ingreso_mes').v;
    for (const x of ['2000000', '2,000.000', '2.000.000', '$ 2.000.000']) assert.equal(v(x), COP(2000000), x);
    for (const x of ['como dos millones', '2 millones', '1500000.50', '2000000 más propinas']) assert.equal(v(x), x);
  });
});

/* ============================================================================
 * 3. LO QUE ESCRIBIÓ EL CLIENTE NO ES CÓDIGO
 * ========================================================================== */
describe('todo lo del cliente pasa escapado', () => {
  const MALO = '<img src=x onerror=alert(1)>"\'&';
  test('en los valores, en las llaves que nadie conoce y en el nombre', () => {
    const datos = Object.assign({}, LLENO, { barrio: MALO, ingreso_mes: MALO, nequi: MALO, ['<b>raro</b>']: MALO });
    const h = L.pintar(L.delRegistro({ datos }, E)) + L.pintar(L.delRegistro({ nombre: MALO, cedula: MALO, telefono: MALO, datos: null }, E)) +
      L.pintar(L.delCliente({ nombre: 'X', cedula: MALO, barrio: MALO, referencia: { nombre: MALO }, llave: MALO, vinculacion: datos }, Object.assign({ celular: MALO, banco: MALO }, E)).renglones) +
      aviso({ blanco: { obligatorios: [MALO], opcionales: [MALO, MALO] }, fotos: [MALO], nota: MALO, verTodo: MALO }) + aviso({ notaFotos: MALO, sinRegistro: [MALO] });
    assert.ok(!h.includes('<img'), 'se coló una etiqueta');
    assert.ok(!/<b>raro/.test(h));
    assert.ok(!/onclick="[^"]*'[^']*'[^']*'/.test(h), 'una comilla suelta cierra el onclick');
  });
});

/* ============================================================================
 * 4. EL RESUMEN
 * ========================================================================== */
describe('el resumen de arriba', () => {
  test('un título y una lista, en singular y en plural, con las fotos contadas aparte', () => {
    const t = (ob, fotos, mas) => visible(aviso(Object.assign({ blanco: { obligatorios: ob, opcionales: [] }, fotos }, mas)));
    assert.equal(t(['Correo'], []), '📋 Le falta 1 dato: Correo');
    assert.equal(t(['Correo', 'Barrio'], []), '📋 Le faltan 2 datos: Correo Barrio');
    assert.equal(t([], ['Su cara']), '📋 Le falta 1 foto: 📷 Su cara');
    assert.equal(t(['Correo'], ['Su cara']), '📋 Le faltan 1 dato y 1 foto: Correo 📷 Su cara');
    assert.equal(t(['Correo', 'Barrio'], ['A', 'B'], { deFicha: true }), '📋 A esta ficha le faltan 2 datos y 2 fotos: Correo Barrio 📷 A 📷 B');
  });

  test('lo opcional va en una frase, y no pone el aviso en ámbar', () => {
    const uno = aviso({ blanco: { obligatorios: [], opcionales: ['Otro celular'] } });
    assert.equal(visible(uno), '📋 Llenó todos los datos obligatorios. En blanco quedó uno opcional: otro celular.');
    assert.match(uno, /class="alerta info /);
    const varios = aviso({ blanco: { obligatorios: ['Correo'], opcionales: ['Otro celular', 'Dirección', 'Su cargo'] } });
    assert.match(visible(varios), /También en blanco, pero son opcionales: otro celular, dirección y su cargo\.$/);
    assert.match(varios, /class="alerta warn /);
  });

  test('sin nada en blanco lo dice; y con las fotos sin saber, no promete que estén', () => {
    assert.equal(visible(aviso({})), '✅ No dejó ningún dato en blanco.');
    assert.match(aviso({}), /class="alerta ok /);
    const h = visible(aviso({ notaFotos: 'No pude preguntar por sus fotos: eso no quiere decir que falten.' }));
    assert.equal(h, '✅ No dejó ningún dato en blanco. 📷 No pude preguntar por sus fotos: eso no quiere decir que falten.');
  });
});

/* ============================================================================
 * 5. SU FICHA
 * ========================================================================== */
const SOCIO = { id: 's1', numero: 1, nombre: 'Ana Maria Prueba', cedula: '1000000001', telefono: '3001112201', whatsappIgual: true, gestiones: [] };
const FOTOS = { cedulaFrenteFoto: 'data:image/jpeg;base64,QQ==', cedulaReversoFoto: 'data:image/jpeg;base64,QQ==', selfieFoto: 'data:image/jpeg;base64,QQ==' };
const COMPLETA = Object.assign({}, SOCIO, FOTOS, { email: 'ana@ejemplo.com', telefono2: '3009998877', ciudad: 'Bogotá', barrio: 'Centro', direccion: 'Calle 1 # 2-3',
  tipoVivienda: 'arriendo', ingresoQuincenal: 1000000, nequi: '3001112201', referencia: { nombre: 'Luz Prueba', telefono: '3002223344' }, vinculacion: LLENO });
function ficha(x, op) {
  const P = abrirPanel(Object.assign({ ahora: '2026-12-15T11:30:00' }, op));
  P.cargarCartera({ socios: [Object.assign({}, SOCIO, x)], prestamos: [] });
  P.ev("verCliente('s1')");
  const h = P.elems.mBody.innerHTML;
  return { P, h, t: visible(h), aviso: visible((/<div id="fichaFaltan">[\s\S]*?<\/div><\/div>(?=\s*<div style="margin:8px 0">|\s*<div class="alerta warn"><b>Pidió)/.exec(h) || [''])[0]) };
}

describe('la ficha del cliente', () => {
  test('lo que declaró y la ficha nunca mostraba, ahora se ve', () => {
    const { t } = ficha(COMPLETA);
    for (const x of ['A qué se dedica Empleado', 'Dónde trabaja Tienda de ejemplo', 'Su cargo Vendedora', 'Se le va fijo al mes ' + COP(800000),
      'Qué día le pagan Quincenal (15 y 30)', 'Fecha de expedición 2012-05-18', 'Referencia 2 Juan Prueba', 'Qué es suyo Amigo', 'Su vivienda es Arriendo',
      'Ingreso por quincena ' + COP(1000000), 'Gana al mes ' + COP(2000000), 'Celular 3001112201 (es WhatsApp)', 'Nequi 3001112201']) {
      assert.ok(t.includes(x), 'no sale «' + x + '»');
    }
    assert.match(t, /✅ No dejó ningún dato en blanco\./);
    assert.ok(!/sin llenar|en blanco ·/.test(t));
  });

  test('el caso de Joan: con datos en blanco y sin la selfie, dice TODO lo que falta y no solo la foto', () => {
    const { t, aviso } = ficha(Object.assign({}, COMPLETA, { email: '', telefono2: '', nequi: '', selfieFoto: null,
      vinculacion: sin(LLENO, 'correo', 'celular2', 'nequi', 'gastos_mes', 'ref2_nombre', 'ref2_parentesco', 'ref2_celular') }));
    assert.equal(aviso, '📋 Le faltan 4 datos y 1 foto: Correo Cuánto se le va fijo al mes Segunda referencia Dónde recibe la plata 📷 Su cara (la selfie) ' +
      'También en blanco, pero es opcional: otro celular. Ver todos sus datos ↓');
    assert.match(t, /Correo sin llenar/);
    assert.match(t, /Otro celular en blanco · opcional/);
    assert.match(t, /Referencia 2 sin llenar Qué es suyo sin llenar Su celular sin llenar/);
  });

  test('el resumen va arriba, antes de la plata, y «Ver todos» baja a la lista; en el celular también se puede', () => {
    const { h } = ficha(COMPLETA);
    const arriba = h.indexOf('en-blanco-aviso'), plata = h.indexOf('Ganancia generada'), lista = h.indexOf('id="fichaSusDatos"');
    assert.ok(h.indexOf('Su cuenta en la app') < arriba && arriba < plata && plata < lista, [arriba, plata, lista].join());
    const boton = /<button class="en-blanco-ver" onclick="([^"]+)">/.exec(h)[1];
    assert.equal(boton, "irATarjetaChat('fichaSusDatos')");
    assert.equal(R.queHacerConElControl({ etiqueta: 'BUTTON', onclick: boton }), '', 'en el CRM del celular se escondería');
  });

  test('lo que está en su registro y no en la ficha no es un faltante, y se dice de dónde sale', () => {
    const { t, aviso } = ficha(Object.assign({}, COMPLETA, { barrio: '', email: '', ingresoQuincenal: 0, nequi: '', referencia: null }));
    assert.match(aviso, /^✅ No dejó ningún dato en blanco/);
    for (const x of ['Barrio Centro', 'Correo ana@ejemplo.com', 'Gana al mes ' + COP(2000000), 'Nequi 3001112201', 'Referencia 1 Luz Prueba']) {
      assert.ok(t.includes(x + ' · está en su registro, no en la ficha'), x);
    }
    assert.ok(!/Fecha de expedición 2012-05-18 · está/.test(t), 'eso la ficha nunca lo guarda: no hay nada que aclarar');
  });

  test('manda lo que dice la ficha: Joan pudo corregirlo', () => {
    const { t } = ficha(Object.assign({}, COMPLETA, { barrio: 'La Candelaria' }));
    assert.ok(t.includes('Barrio La Candelaria') && !t.includes('Barrio Centro'));
  });

  test('una ficha hecha a mano: lo que le falta a la ficha, y aparte lo que solo pregunta el registro', () => {
    const { t, aviso } = ficha({ ciudad: 'Soacha', nequi: '3001112201' });
    assert.match(aviso, /^📋 A esta ficha le faltan 5 datos y 3 fotos: Correo Barrio Si la vivienda es propia o en arriendo Cuánto gana Primera referencia 📷 El frente de la cédula 📷 El respaldo de la cédula 📷 Su cara \(la selfie\)/);
    assert.match(aviso, /Los datos que solo pregunta el registro de la app no están en esta ficha: tipo de documento, fecha de expedición, cuánto lleva en esa vivienda, a qué se dedica, cuánto se le va fijo al mes, qué día le pagan, parentesco de la primera referencia y segunda referencia\./);
    assert.ok(!/A qué se dedica sin llenar/.test(t), 'nadie se lo preguntó: no lo «dejó» sin llenar');
    assert.ok(!/Dejó|Llenó/.test(aviso));
  });

  test('con lo que gana por quincena ya se sabe cuánto gana: no se le pide el mes', () => {
    const { t, aviso } = ficha({ ciudad: 'Soacha', nequi: '3001112201', ingresoQuincenal: 900000 });
    assert.ok(t.includes('Ingreso por quincena ' + COP(900000)));
    assert.ok(!/Cuánto gana/.test(aviso) && !/Gana al mes/.test(t), aviso);
  });

  test('una ficha sin celular ni nombre lo dice, y no escribe «(es WhatsApp)» de un número que no hay', () => {
    const { t, aviso } = ficha(Object.assign({}, COMPLETA, { telefono: '', nombre: '', vinculacion: null }));
    assert.match(aviso, /Nombre Celular /);
    assert.match(t, /Celular sin llenar/);
    assert.ok(!/\(es WhatsApp\)/.test(t));
  });

  test('con otro número de WhatsApp salen los dos: antes el celular se perdía', () => {
    const { t } = ficha(Object.assign({}, COMPLETA, { whatsappIgual: false, whatsappNumero: '3105556677' }));
    assert.match(t, /Celular 3001112201 · WA: 3105556677/);
  });

  test('las fotos: con pasaporte basta una; la que vive en otro aparato no es una que falta', () => {
    const pasaporte = Object.assign({}, LLENO, { tipo_doc: 'Pasaporte' });
    assert.match(ficha(Object.assign({}, COMPLETA, { cedulaReversoFoto: null, vinculacion: pasaporte })).aviso, /^✅/);
    assert.match(ficha(Object.assign({}, COMPLETA, { cedulaFrenteFoto: null, cedulaReversoFoto: null, vinculacion: pasaporte })).aviso, /^📋 Le falta 1 foto: 📷 Su pasaporte/);
    assert.match(ficha(Object.assign({}, COMPLETA, { cedulaReversoFoto: null })).aviso, /^📋 Le falta 1 foto: 📷 El respaldo de la cédula/);
    assert.match(ficha(Object.assign({}, COMPLETA, { selfieFoto: 'foto:otro-aparato' })).aviso, /^✅/);
  });

  /* De quien se registró, la foto que no está en la ficha puede haber llegado después a la nube:
     la ficha se lo pregunta al abrirse (traerFotosTardias), y el resumen espera esa respuesta. */
  const REGISTRADO = { huellaRegistro: { momento: '2026-12-01T10:00:00Z' }, selfieFoto: null };
  function fichaConNube(x, r) {
    const red = u => String(u).includes('archivos_de_registro')
      ? (r === 'caida' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ fotos: r, huella: null })) }))
      : Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('null') });
    const P = abrirPanel({ red, ahora: '2026-12-15T11:30:00' });
    P.ev('localStorage.setItem(SB_KEY, JSON.stringify({url:"https://x.supabase.co",anon:"llave",clave:"clave-de-prueba-larga"}))');
    P.cargarCartera({ socios: [Object.assign({}, COMPLETA, REGISTRADO, x)], prestamos: [] });
    P.ev("verCliente('s1')");
    return P;
  }
  test('mientras la nube no contesta por la foto, no se dice que falte; si no la tiene, ahí sí', async () => {
    const P = fichaConNube({}, {});
    assert.match(visible(P.elems.mBody.innerHTML), /✅ No dejó ningún dato en blanco\. 📷 Preguntándole a la nube por las fotos que no están en esta ficha…/);
    await asentar();
    assert.equal(visible(P.elems.fichaFaltan.innerHTML), '📋 Le falta 1 foto: 📷 Su cara (la selfie) Ver todos sus datos ↓');
  });
  test('si la foto había llegado a la nube, la ficha la trae y el aviso queda en orden', async () => {
    const P = fichaConNube({}, { selfie: 'data:image/jpeg;base64,Q0FSQQ==' });
    await asentar();
    assert.match(visible(P.elems.mBody.innerHTML), /✅ No dejó ningún dato en blanco\. Ver todos sus datos ↓/);
  });
  test('si la nube no contesta o no está conectada, se dice eso y no que falte', async () => {
    const P = fichaConNube({}, 'caida'); await asentar();
    assert.equal(visible(P.elems.fichaFaltan.innerHTML), '✅ No dejó ningún dato en blanco. 📷 No pude preguntar por las fotos que no están en esta ficha: eso no quiere decir que falten. Ver todos sus datos ↓');
    assert.match(ficha(Object.assign({}, COMPLETA, REGISTRADO)).aviso, /^✅ No dejó ningún dato en blanco\. 📷 No sé si le faltan fotos: viven en la nube, y aquí no está conectada\./);
  });
  test('con todas las fotos en la ficha no se habla de la nube', () => {
    const P = fichaConNube({ selfieFoto: FOTOS.selfieFoto }, {});
    assert.match(visible(P.elems.mBody.innerHTML), /✅ No dejó ningún dato en blanco\. Ver todos sus datos ↓/);
  });

  test('el enlace del mapa sigue, en «Dónde vive», y la nota de riesgo también', () => {
    const { h, t } = ficha(Object.assign({}, COMPLETA, { ubicacion: { lat: 4.6, lng: -74.1, acc: 12, fecha: '2026-12-01' }, notaRiesgo: 'paga bien' }));
    assert.match(h, /📍 Ubicación GPS<\/span><span class="vv"><a target="_blank" rel="noopener noreferrer" href="https:\/\/[^"]*4\.6/);
    assert.ok(t.indexOf('Dónde vive') < t.indexOf('Ubicación GPS') && t.indexOf('Ubicación GPS') < t.indexOf('De qué vive'));
    assert.match(t, /Nota de riesgo \(manual\) paga bien/);
  });

  test('si lo-que-falta.js no llegó, la ficha sale como antes', () => {
    const { h, t } = ficha(Object.assign({}, COMPLETA, { barrio: '' }), { sinFaltan: true });
    assert.ok(!/en-blanco|fichaSusDatos/.test(h));
    assert.match(t, /Celular 3001112201 \(es WhatsApp\)/);
    assert.match(t, /Correo ana@ejemplo\.com/);
    assert.match(t, /Ciudad \/ barrio Bogotá/);
  });
});

/* ============================================================================
 * 6. 📥 REGISTRADOS Y SU «👁 VER DATOS»
 * ========================================================================== */
const FOTO = 'data:image/jpeg;base64,RlJFTlRF';
function bandeja(fila, nube, op) {
  const red = u => String(u).includes('archivos_de_registro')
    ? (nube === 'caida' ? Promise.reject(new TypeError('Failed to fetch'))
      : Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify({ fotos: nube || {}, huella: null })) }))
    : Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('null') });
  const P = abrirPanel(Object.assign({ red, ahora: '2026-12-15T11:30:00' }, op));
  if (nube !== 'sin-conectar') P.ev('localStorage.setItem(SB_KEY, JSON.stringify({url:"https://x.supabase.co",anon:"llave",clave:"clave-de-prueba-larga"}))');
  P.cargarCartera({ socios: [], prestamos: [] });
  P.ctx.__r = [Object.assign({ id: 17, nombre: 'Ana Maria Prueba Mora', cedula: '1000000001', telefono: '3001112201', estado: 'nuevo', origen: 'abierto', datos: LLENO, creado_en: '2026-12-14T15:00:00Z' }, fila)];
  P.ev('_registros=__r');
  return P;
}
const INVITADO = { nombre: 'Pedro Invitado', cedula: '1000000010', telefono: '3001112299', origen: 'invitacion', codigo: 'TG-ABCD', datos: null };

describe('«👁 Ver datos» de un registrado', () => {
  test('dice lo que dejó en blanco, y las fotos que faltan cuando la nube contesta', async () => {
    const P = bandeja({ datos: sin(LLENO, 'correo', 'cargo') }, { cedula_frente: FOTO });
    P.ev('verDatosRegistro(17)');
    const antes = visible(P.elems.mBody.innerHTML);
    assert.match(antes, /^📋 Le falta 1 dato: Correo También en blanco, pero es opcional: su cargo\. 📷 Buscando sus fotos…/);
    assert.match(antes, /Correo sin llenar/);
    assert.match(antes, /Su cargo en blanco · opcional/);
    await asentar();
    assert.equal(visible(P.elems.regFaltan.innerHTML), '📋 Le faltan 1 dato y 2 fotos: Correo 📷 El respaldo de la cédula 📷 Su cara (la selfie) También en blanco, pero es opcional: su cargo.');
  });

  test('con todo, lo dice; y se van las «buscando»', async () => {
    const P = bandeja({}, { cedula_frente: FOTO, cedula_reverso: FOTO, selfie: FOTO });
    P.ev('verDatosRegistro(17)'); await asentar();
    assert.equal(visible(P.elems.regFaltan.innerHTML), '✅ No dejó ningún dato en blanco.');
  });

  test('si la nube no contesta, o no está conectada, no se dice que falten fotos', async () => {
    const caida = bandeja({}, 'caida'); caida.ev('verDatosRegistro(17)'); await asentar();
    assert.equal(visible(caida.elems.regFaltan.innerHTML), '✅ No dejó ningún dato en blanco. 📷 No pude preguntar por sus fotos: eso no quiere decir que falten.');
    const sola = bandeja({}, 'sin-conectar'); sola.ev('verDatosRegistro(17)'); await asentar();
    assert.match(visible(sola.elems.regFaltan.innerHTML), /No sé si le faltan fotos: viven en la nube, y aquí no está conectada\.$/);
  });

  test('un archivo raro en lugar de foto sí llegó: no se cuenta como que falta', async () => {
    const P = bandeja({}, { cedula_frente: 'javascript:alert(1)', cedula_reverso: FOTO, selfie: FOTO });
    P.ev('verDatosRegistro(17)'); await asentar();
    assert.match(visible(P.elems.regFaltan.innerHTML), /^✅/);
    assert.match(visible(P.elems.regFotos.innerHTML), /no es una imagen/);
  });

  test('quien entró con invitación ya tiene su botón, y se abre con todo lo que le falta', async () => {
    const P = bandeja(INVITADO, {});
    P.ev('renderRegistros()');
    assert.match(P.elems.tblRegistros.innerHTML, /verDatosRegistro\('17'\)">👁 Ver datos/);
    P.ev("verDatosRegistro('17')"); await asentar();
    const t = visible(P.elems.mBody.innerHTML), a = visible(P.elems.regFaltan.innerHTML);
    assert.match(t, /Nombre Pedro Invitado/); assert.match(t, /Número de documento 1000000010/); assert.match(t, /Celular 3001112299/);
    assert.match(a, /^📋 Le faltan 14 datos y 3 fotos: Tipo de documento /);
    assert.match(a, /Entró con un código de invitación, que solo pide el nombre, la cédula y el celular\.$/);
    assert.ok(!/Nombres|Apellidos/.test(a), 'su nombre sí está');
  });

  test('desde el chat, el que entró con invitación también dice lo que le falta', () => {
    const P = bandeja(INVITADO, {});
    P.ev("_chatAbierta='3001112299'; verRegistroDesdeChat('17')");
    const t = visible(P.elems.mBody.innerHTML);
    assert.match(t, /Le faltan 14 datos:/);
    assert.ok(!/📷/.test(t), 'ahí no se preguntó por las fotos: no se habla de ellas');
  });

  test('de PlataChat se dice lo que falta, sin instrucción ni botón en la tarjeta de fotos', async () => {
    const P = bandeja({ app: 'platachat', datos: sin(LLENO, 'correo') }, { selfie: FOTO });
    P.ev('verDatosRegistro(17)'); await asentar();
    assert.match(visible(P.elems.regFaltan.innerHTML), /^📋 Le faltan 1 dato y 2 fotos: Correo 📷 El frente de la cédula 📷 El respaldo de la cédula/);
    assert.ok(!/pedirFotosPorElChat/.test(P.elems.mBody.innerHTML + P.elems.regFotos.innerHTML + P.elems.regFaltan.innerHTML));
  });

  test('si lo-que-falta.js no llegó, todo como antes: sin resumen, y la invitación sin botón', async () => {
    const P = bandeja({ datos: sin(LLENO, 'correo') }, {}, { sinFaltan: true });
    P.ev('verDatosRegistro(17)'); await asentar();
    const h = P.elems.mBody.innerHTML;
    assert.ok(!/regFaltan|en-blanco|sin llenar/.test(h));
    assert.match(visible(h), /Barrio Centro/);
    const I = bandeja(INVITADO, {}, { sinFaltan: true });
    I.ev('renderRegistros()');
    assert.ok(!/Ver datos/.test(I.elems.tblRegistros.innerHTML));
    I.ev("openModal=function(){ throw new Error('no se abre'); }; verDatosRegistro('17')");
  });
});

/* ============================================================================
 * 7. QUE LLEGUE
 * ========================================================================== */
describe('la pieza llega al navegador', () => {
  test('crm.html la pide después de la lista de preguntas, y sw.js la guarda', () => {
    const i = CRM.indexOf('<script src="lo-que-falta.js"></script>'), c = CRM.indexOf('<script src="../app/cuenta.js?v=');
    assert.ok(c > 0 && i > c, 'sin cuenta.js antes, no hay preguntas');
    assert.ok(i < CRM.indexOf('const LQF=window.LoQueFalta||null;'));
    assert.match(fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8'), /^\s*'panel\/lo-que-falta\.js',/m);
  });
});
