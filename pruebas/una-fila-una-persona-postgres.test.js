'use strict';
/* ============================================================================
 * UNA FILA, UNA PERSONA, CONTRA UN POSTGRESQL DE VERDAD — 24-dic-2026
 *
 *   TG_PG_BIN="C:\Program Files\PostgreSQL\17\bin" node --test pruebas/una-fila-una-persona-postgres.test.js
 *
 * base/20261224_una_fila_una_persona.sql con todas las migraciones puestas: qué ve
 * cada cuenta —su ficha, su chat, sus solicitudes— cuando una ficha cambia de
 * llave o un número pasa de una persona a otra. Lo que contesta la app se pide
 * con el permiso de una sesión, no con el de la base. Todo va dos veces: con el
 * repositorio entero y con lo que tiene la base de verdad (SIN_ESTRENAR). Con
 * TG_SIN_FILA=1 no corre ese archivo, y se ve qué tapa. Sin TG_PG_BIN se salta. Toda la gente es
 * inventada: los celulares empiezan por 399, que no es de nadie.
 * ==========================================================================*/
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { levantar, CLAVE, SIN_ESTRENAR, SIN_BASE } = require('./pg-entero.js');

const MIGRACION = '20261224_una_fila_una_persona.sql';
const SIN_ELLA = process.env.TG_SIN_FILA === '1';
const K = "'" + CLAVE + "'";
const cel = n => '399' + String(n).padStart(7, '0');
const lit = v => v == null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'";

test('la comparación de nombres es la de base/20260915, letra por letra, y la migración no cuenta con nada sin estrenar', () => {
  const leer = f => fs.readFileSync(path.join(__dirname, '..', 'base', f), 'utf8').replace(/\r\n/g, '\n');
  const una = (t, n) => { const i = t.indexOf('create or replace function public.' + n + '('); assert.ok(i >= 0, 'no está ' + n); return t.slice(i, t.indexOf('\n$$;\n', i)); };
  const hoy = leer(MIGRACION);
  ['nombre_normalizado', 'nombres_se_parecen'].forEach(n => assert.equal(una(hoy, n), una(leer('20260915_ficha_y_calendario.sql'), n), n));
  assert.ok(hoy.indexOf('function public.nombres_se_parecen(') < hoy.indexOf('function public.es_la_misma_ficha('), 'la usa antes de crearla');
});

for (const [como, faltan] of [['con todas las migraciones', []], ['con las que tiene la base de verdad', SIN_ESTRENAR]]) describe('una fila de la nube es de una sola persona, ' + como, { skip: SIN_BASE }, () => {
  let B;
  before(() => { B = levantar(29800, 90, { sin: faltan.concat(SIN_ELLA ? [MIGRACION] : []) }); });
  after(() => { if (B) B.apagar(); });

  const paquete = (numero, o) => Object.assign({ cedula: '', codigo: null, codigo_forzar: false,
    datos: { socio: { codigo: numero }, debe: o.nombre } }, o);
  const subir = (...items) => assert.equal(B.sql('select public.sincronizar_socios(' + K + ', ' + lit(JSON.stringify(items)) + '::jsonb)'), String(items.length));
  const abrirCuenta = c => B.sql("insert into auth.users (id, email, created_at) values (gen_random_uuid(), '57" + c + "@tugarantia.net', now() - interval '1 minute')");
  const registro = (c, nombre) => { B.sql("insert into public.registros (codigo, cedula, nombre, telefono, origen) values ('', '', " + lit(nombre) + ', ' + lit(c) + ", 'abierto')"); return B.sql('select max(id) from public.registros'); };
  /* El toque de Joan en «¿Es la misma persona?», por su función de verdad. */
  const juntar = (c, llave, nombre) => {
    const r = JSON.parse(B.sql('select public.vincular_cuenta_joan(' + [K, registro(c, nombre), lit(llave), "'crm'", "'{}'::jsonb", lit(nombre)].join(', ') + ')'));
    assert.equal(r.ok, true, JSON.stringify(r));
  };
  const clienteConCuenta = (numero, c, nombre) => { subir(paquete(numero, { telefono: c, nombre })); abrirCuenta(c); juntar(c, c, nombre); };
  const ve = c => { const r = B.comoCuenta(c, 'public.mi_cuenta()'); return r.vinculada ? r.datos.debe : 'nada'; };
  const chat = (c, canal) => B.comoCuenta(c, "public.chat_leer_sesion('" + (canal || 'servicio') + "', 0)").mensajes.map(m => m.texto);
  const escribe = (c, texto) => assert.equal(B.comoCuenta(c, "public.chat_escribir_sesion('servicio', " + lit(texto) + ')').ok, true);
  const soltadas = c => JSON.parse(B.sql('select public.vinculos_listar(' + K + ')')).filter(v => v.celular === c && v.deshecho_por === 'subida').map(v => v.motivo);

  test('la migración corrió limpia con todas las demás, y es idempotente', { skip: SIN_ELLA && 'con TG_SIN_FILA=1 no se pone' }, () => {
    assert.deepEqual(B.noCorrieron, {});
    [1, 2].forEach(vez => {
      const t = B.archivo('base/' + MIGRACION);
      assert.deepEqual(t.map(f => f[0] + f[2]), ['1t', '2t', '3t', '4t', '5t', '6t', '7t'], 'vez ' + vez + ': ' + JSON.stringify(t));
    });
    assert.equal(B.sql("select count(*) from regexp_matches((select prosrc from pg_proc where proname = 'sincronizar_socios'), 'perform public.preparar_fila_de_ficha', 'g')"), '1');
  });

  test('una ficha que cambia de llave se muda entera, y quien llega a su número viejo no hereda nada', () => {
    const PEDRO = cel(101), NUEVO = cel(102), MARIA2 = cel(103);
    clienteConCuenta('CL-0101', PEDRO, 'Pedro Paz');
    escribe(PEDRO, 'soy Pedro');
    assert.equal(B.comoCuenta(PEDRO, 'public.solicitar_platachat(100000, null, 1)').ok, true);
    /* Joan le carga la cédula, el número nuevo y el nombre completo, todo a la vez. */
    subir(paquete('CL-0101', { cedula: '90000101', telefono: NUEVO, nombre: 'Antonio Pedro Paz Gil', llave_anterior: PEDRO }));
    assert.equal(ve(PEDRO), 'Antonio Pedro Paz Gil', 'le soltó la cuenta a la misma ficha');
    assert.ok(chat(PEDRO).includes('soy Pedro'), 'perdió su chat');
    assert.equal(B.comoCuenta(PEDRO, 'public.mi_solicitud_platachat()').solicitud.capital, 100000);
    assert.equal(B.sql("select count(*) from public.socios_historial where cedula = '" + PEDRO + "'"), '0', 'quedó una fila vieja');

    subir(paquete('CL-0102', { telefono: PEDRO, nombre: 'María Luna' }));
    assert.equal(ve(PEDRO), 'Antonio Pedro Paz Gil', 'la cuenta de Pedro ve la ficha de María');
    abrirCuenta(MARIA2); juntar(MARIA2, PEDRO, 'María Luna');
    assert.equal(ve(MARIA2), 'María Luna');
    assert.equal(chat(MARIA2).includes('soy Pedro'), false, 'María lee el chat de Pedro');
    assert.equal(B.comoCuenta(MARIA2, 'public.mi_solicitud_platachat()').solicitud, null, 'María ve la solicitud de Pedro');
    assert.deepEqual(soltadas(PEDRO), []);
  });

  test('si el CRM no dice dónde vivía: la cuenta queda suelta y anotada con su nombre, y su chat y su solicitud se van con ella', () => {
    const LUIS = cel(201), ROSA2 = cel(202);
    clienteConCuenta('CL-0201', LUIS, 'Luis Vera');
    escribe(LUIS, 'soy Luis');
    assert.equal(B.comoCuenta(LUIS, 'public.solicitar_platachat(150000, null, 1)').ok, true);
    subir(paquete('CL-0202', { telefono: LUIS, nombre: 'Rosa Niño' }));
    assert.equal(ve(LUIS), 'nada', 'la cuenta de Luis ve la ficha de Rosa');
    assert.ok(chat(LUIS).includes('soy Luis'), 'Luis perdió su chat');
    assert.equal(B.comoCuenta(LUIS, 'public.mi_solicitud_platachat()').solicitud.capital, 150000, 'Luis perdió su solicitud');
    assert.equal(soltadas(LUIS).length, 1);
    assert.match(soltadas(LUIS)[0], /^Era la cuenta de Luis Vera\. .*vuelve a juntarla con la suya\.$/);
    abrirCuenta(ROSA2); juntar(ROSA2, LUIS, 'Rosa Niño');
    assert.equal(ve(ROSA2), 'Rosa Niño');
    assert.equal(chat(ROSA2).includes('soy Luis'), false, 'Rosa lee el chat de Luis');
    assert.equal(B.comoCuenta(ROSA2, 'public.mi_solicitud_platachat()').solicitud, null, 'Rosa ve la solicitud de Luis');
    const pide = B.comoCuenta(ROSA2, 'public.solicitar_platachat(100000, null, 1)');
    assert.ok(!pide.ya_habia, 'a Rosa le contestó con la solicitud de Luis');
    assert.equal(pide.solicitud.nombre, 'Rosa Niño');
  });

  test('si el de antes no tenía cuenta, su chat queda guardado aparte: lo lee Joan y no quien llega', () => {
    const NUM = cel(301), aviso = 'Ana, te faltan $80.000 de la cuota';
    subir(paquete('CL-0301', { telefono: NUM, nombre: 'Ana Gil' }));
    B.sql('select public.chat_responder(' + [K, lit(NUM), lit(aviso), "'cobranza'"].join(', ') + ')');
    subir(paquete('CL-0302', { telefono: NUM, nombre: 'Beto Sosa' }));
    abrirCuenta(NUM); juntar(NUM, NUM, 'Beto Sosa');
    assert.equal(ve(NUM), 'Beto Sosa');
    assert.deepEqual(chat(NUM, 'cobranza'), [], 'Beto lee lo que Ana debe');
    const lista = JSON.parse(B.sql('select public.chat_conversaciones(' + K + ')'));
    assert.ok(lista.some(c => c.cedula === '00' + NUM && c.ultimo === aviso), 'Joan perdió de vista la conversación');
    const abierto = B.sql('select public.chat_de(' + [K, lit('00' + NUM), '0', "'cobranza'"].join(', ') + ')');
    assert.ok(abierto.includes(aviso), 'la lista la muestra y al abrirla sale vacía');
  });

  test('con el celular de otro y su propia cédula: la cuenta del otro queda suelta y su chat no pasa a quien llega', () => {
    const NUM = cel(401), OTRA = cel(402);
    subir(paquete('CL-0401', { telefono: NUM, nombre: 'Gina Pardo' }));
    B.sql('select public.chat_responder(' + [K, lit(NUM), "'Gina, tu saldo es de $300.000'", "'cobranza'"].join(', ') + ')');
    subir(paquete('CL-0402', { cedula: '90000402', telefono: NUM, nombre: 'Hugo Real' }));
    abrirCuenta(NUM); juntar(NUM, '90000402', 'Hugo Real');
    assert.equal(ve(NUM), 'Hugo Real');
    assert.deepEqual(chat(NUM, 'cobranza'), [], 'al juntarse, Hugo recibió el chat de Gina');

    clienteConCuenta('CL-0403', OTRA, 'Iván Mesa');
    escribe(OTRA, 'soy Iván');
    subir(paquete('CL-0404', { cedula: '90000404', telefono: OTRA, nombre: 'Julia Roa' }));
    assert.equal(ve(OTRA), 'nada');
    assert.ok(chat(OTRA).includes('soy Iván'));
    assert.equal(B.sql("select count(*) from public.mensajes where cedula = '90000404'"), '0');
    assert.match(soltadas(OTRA)[0], /^Era la cuenta de Iván Mesa\./);
  });

  test('corregirle el nombre o cargarle la cédula a un cliente no lo desjunta', () => {
    const N = cel(501);
    clienteConCuenta('CL-0501', N, 'Yeison');
    subir(paquete('CL-0501', { telefono: N, nombre: 'Jason Alberto Cruz' }));
    assert.equal(ve(N), 'Jason Alberto Cruz');
    escribe(N, 'antes de la cédula');
    subir(paquete('CL-0501', { cedula: '90000501', telefono: N, nombre: 'Alberto Jason Cruz Díaz' }));
    assert.equal(ve(N), 'Alberto Jason Cruz Díaz', 'estrenar cédula con el nombre corregido le soltó la cuenta');
    assert.ok(chat(N).includes('antes de la cédula'));
    /* Joan borró la repetida y quedó la otra ficha: otro número de cliente, la misma cédula, el nombre más completo. */
    subir(paquete('CL-0599', { cedula: '90000501', telefono: N, nombre: 'Jason Cruz' }));
    assert.equal(ve(N), 'Jason Cruz');
    assert.deepEqual(soltadas(N), []);
    /* Una fila sin número de cliente adentro: con la misma cédula y el mismo celular es la misma persona, aunque el nombre no se parezca. */
    const V = cel(503);
    subir(paquete('', { cedula: '90000503', telefono: V, nombre: 'La Mona' }));
    abrirCuenta(V); juntar(V, '90000503', 'La Mona');
    subir(paquete('CL-0503', { cedula: '90000503', telefono: V, nombre: 'Marta Lucía Ortiz' }));
    assert.equal(ve(V), 'Marta Lucía Ortiz', 'ponerle su nombre a un cliente viejo le soltó la cuenta');
    assert.deepEqual(soltadas(V), []);
  });

  test('la cédula de uno escrita en la ficha de otro: con otro celular y otro nombre, no hereda la cuenta', () => {
    const N = cel(551);
    subir(paquete('CL-0551', { cedula: '90000551', telefono: N, nombre: 'Marta Ortiz' }));
    abrirCuenta(N); juntar(N, '90000551', 'Marta Ortiz');
    subir(paquete('CL-0552', { cedula: '90000551', telefono: cel(552), nombre: 'Saúl Nieto' }));
    assert.equal(ve(N), 'nada', 'la cuenta de Marta ve la ficha de Saúl');
    assert.match(soltadas(N)[0], /^Era la cuenta de Marta Ortiz\./);
  });

  test('por el celular, un apellido compartido no alcanza: la mamá y la hija son dos personas', () => {
    const N = cel(601);
    clienteConCuenta('CL-0601', N, 'Luz Ruiz Mora');
    subir(paquete('CL-0602', { telefono: N, nombre: 'Ana Ruiz Mora' }));
    assert.equal(ve(N), 'nada', 'la mamá ve la deuda de la hija');
    subir(paquete('CL-0000', { telefono: cel(603), nombre: 'Sin Numero Uno' }));
    abrirCuenta(cel(603)); juntar(cel(603), cel(603), 'Sin Numero Uno');
    subir(paquete('CL-0000', { telefono: cel(603), nombre: 'Otro Distinto' }));
    assert.equal(ve(cel(603)), 'nada', 'dos fichas sin número pasaron por la misma');
  });

  test('la llave anterior que ya es de otra persona no se toca', () => {
    const N = cel(701);
    clienteConCuenta('CL-0701', N, 'Zoe Arias');
    subir(paquete('CL-0702', { cedula: '90000702', telefono: cel(702), nombre: 'Wilson Tapia', llave_anterior: N }));
    assert.equal(ve(N), 'Zoe Arias');
    assert.equal(B.sql("select nombre || '|' || (auth_vinculada_en is null) from public.socios_historial where cedula = '90000702'"), 'Wilson Tapia|true');
  });

  test('si la ficha ya tenía fila con la llave de hoy, sobrevive esa: la cuenta pasa si allá no hay una, y si la hay queda suelta y anotada', () => {
    const VIEJA = cel(801), OTRA = cel(802);
    clienteConCuenta('CL-0801', VIEJA, 'Nora Pinto');
    subir(paquete('CL-0801', { cedula: '90000801', telefono: cel(803), nombre: 'Nora Pinto' }));   // el CRM de antes: dejó dos filas
    assert.equal(B.sql("select count(*) from public.socios_historial where nombre = 'Nora Pinto'"), '2');
    const dos = B.archivo('base/comprobar_' + MIGRACION).find(f => f[0] === '6');
    assert.equal(dos[2], 'f', 'la comprobación no vio al cliente con dos filas');
    subir(paquete('CL-0801', { cedula: '90000801', telefono: cel(803), nombre: 'Nora Pinto', llave_anterior: VIEJA }));
    assert.equal(B.sql("select string_agg(cedula || '|' || auth_celular, ',') from public.socios_historial where nombre = 'Nora Pinto'"), '90000801|' + VIEJA);
    assert.equal(ve(VIEJA), 'Nora Pinto');

    subir(paquete('CL-0801', { telefono: OTRA, nombre: 'Nora Pinto' }));
    abrirCuenta(OTRA); juntar(OTRA, OTRA, 'Nora Pinto');
    subir(paquete('CL-0801', { cedula: '90000801', telefono: cel(803), nombre: 'Nora Pinto', llave_anterior: OTRA }));
    assert.equal(ve(VIEJA), 'Nora Pinto');
    assert.equal(ve(OTRA), 'nada');
    assert.match(soltadas(OTRA)[0], /^Era la cuenta de Nora Pinto\. Su ficha ya tenía otra cuenta junta/);
  });

  test('borrar una cuenta para volver a probar se lleva también lo que tenía sin juntar: quien abre después con ese número empieza en blanco', () => {
    const N = cel(901);
    subir(paquete('CL-0901', { telefono: N, nombre: 'Olga Lima' }));   // el número es de una ficha, y la cuenta no se ha juntado
    abrirCuenta(N);
    escribe(N, 'esto era de antes');
    assert.equal(B.comoCuenta(N, 'public.solicitar_platachat(120000, null, 1)').ok, true);
    assert.ok(chat(N).includes('esto era de antes'), 'el caso no llegó al hilo aparte');
    const r = JSON.parse(B.sql('select public.borrar_cuenta_de_pruebas(' + K + ', ' + lit(N) + ')'));
    assert.equal(r.ok, true);
    assert.equal(r.solicitudes, 1);
    assert.ok(r.mensajes >= 1);
    abrirCuenta(N);
    assert.deepEqual(chat(N), [], 'la cuenta nueva lee la conversación de la que se borró');
    assert.equal(B.comoCuenta(N, 'public.mi_solicitud_platachat()').solicitud, null, 'la cuenta nueva ve la solicitud de la que se borró');
    assert.equal(B.sql("select nombre from public.socios_historial where cedula = '" + N + "'"), 'Olga Lima', 'se llevó la ficha de la cartera');
    assert.throws(() => B.comoPublico("public.borrar_cuenta_de_pruebas('una clave que no es la buena', " + lit(N) + ')'), /clave de sincronizacion incorrecta/);
  });

  test('lo de adentro no se llama desde afuera, y subir sigue pidiendo la clave', () => {
    ['public.preparar_fila_de_ficha(' + "'1', null, '{}'::jsonb)", 'public.es_la_misma_ficha(' + "'1', '1', 'a', '{}'::jsonb, '{}'::jsonb)",
      "public.nombres_se_parecen('a', 'b')", "public.nombre_normalizado('a')"].forEach(f => {
      assert.throws(() => B.comoPublico(f), /permission denied/, f);
      assert.throws(() => B.comoCuenta(cel(101), f), /permission denied/, f);
    });
    assert.throws(() => B.comoPublico("public.sincronizar_socios('una clave que no es la buena', '[]'::jsonb)"), /clave de sincronización incorrecta/);
    assert.throws(() => B.comoPublico("public.canjear_invitacion('ABCD', '1', '1', 'a', 'b')"), /permission denied|does not exist/);
  });
});
