/* ============================================================================
 * EL CÓDIGO POR MENSAJE DE TEXTO, EN LA BASE — 22 de diciembre de 2026
 *
 *   TG_PGLITE="C:/…/node_modules/@electric-sql/pglite" node --test pruebas/clave-por-sms-base.test.js
 *
 * base/20261223_clave_por_sms.sql sobre la base COMPLETA, corrido dos veces, y
 * llamando lo que llama la app con SU permiso (la llave pública, sin sesión).
 *
 * Lo que tiene que aguantar, porque detrás hay una cuenta con plata:
 *   · el código sale solo al celular de quien ya tiene su cuenta junta con su
 *     ficha, y solo si ese celular es el de la ficha;
 *   · desde afuera no se distingue quién es cliente: se contesta lo mismo;
 *   · adivinar no sirve: cinco intentos por código, diez al día por celular,
 *     cien al día en toda la casa;
 *   · el código no queda escrito en ninguna parte;
 *   · al cambiar la contraseña salen las sesiones viejas y se cierra el recado;
 *   · nadie gasta la plata de los mensajes: hay topes.
 * Los celulares, nombres y cédulas son de mentira.
 * ==========================================================================*/
'use strict';
const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirBase, CLAVE, SALTAR } = require('./base-en-memoria.js');

const RAIZ = path.join(__dirname, '..');
const NOMBRE = '20261223_clave_por_sms.sql';
const COMPROBAR = 'comprobar_20261223_clave_por_sms.sql';
const leer = f => { try { return fs.readFileSync(path.join(RAIZ, f), 'utf8'); } catch (e) { return ''; } };
const SQL = leer('base/' + NOMBRE);
const codigoSql = SQL.replace(/--[^\n]*/g, '');

const ANA = '3001223101';        // cuenta junta, mismo celular de su ficha
const SUELTA = '3001223102';     // tiene cuenta, nadie la ha juntado
const MUDADA = '3001223103';     // cuenta junta, pero su ficha ya tiene otro número
const GERENTE = '3001223104';    // del equipo, y también con ficha
const DUENO = '3001223105';      // la cuenta de Joan en el Panel
const NADIE = '3001223199';      // no tiene cuenta

describe('el archivo de la migración', () => {
  test('existe, y no reescribe ninguna función que ya viva', () => {
    const nombres = [...codigoSql.matchAll(/create or replace function public\.(\w+)/g)].map(m => m[1]);
    assert.ok(nombres.length >= 5, 'salieron ' + nombres.length + ' funciones');
    const otras = fs.readdirSync(path.join(RAIZ, 'base')).filter(f => f.endsWith('.sql') && f !== NOMBRE && f !== COMPROBAR)
      .map(f => leer('base/' + f)).join('\n');
    nombres.forEach(n => assert.equal(otras.includes('function public.' + n + '('), false, n + ' ya existía en otro archivo'));
  });
  test('toda función fija su search_path, y lo de cifrar va con su esquema escrito', () => {
    const trozos = codigoSql.split(/create or replace function /).slice(1);
    assert.ok(trozos.length);
    trozos.forEach(t => assert.match(t.split('$$')[0], /set search_path = public/, t.slice(0, 60)));
    assert.equal(/(?<!extensions\.)\b(crypt|gen_salt|gen_random_bytes)\s*\(/.test(codigoSql), false,
      'crypt, gen_salt y gen_random_bytes van como extensions.…: si no, cualquiera que cree una función con ese nombre la reemplaza');
  });
  test('el envío no pasa por el rastro de cobranza: ahí quedaría el código escrito', () => {
    assert.ok(codigoSql.length > 0, 'falta el archivo');
    assert.equal(/envios_mensajes|enviar_mensajes/.test(codigoSql), false);
  });
  test('dos pedidos a la vez del mismo celular hacen fila ANTES de contar', () => {
    /* La base en memoria tiene una sola conexión: esto se vigila leyendo el orden. */
    ['pedir_codigo_clave', 'codigo_clave_mirar'].forEach(fn => {
      const c = (codigoSql.split('function public.' + fn + '(')[1] || '').split('$$')[1] || '';
      const candado = c.indexOf('pg_advisory_xact_lock'), cuenta = c.search(/celular = (p_)?cel/);
      assert.ok(candado > 0 && cuenta > 0 && candado < cuenta, fn + ': el candado va antes de mirar los intentos de ese celular');
    });
  });
  test('las contraseñas prohibidas son las mismas de la app', () => {
    const app = leer('app/cuenta.js').match(/var CLAVES_OBVIAS = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).sort();
    const base = ((codigoSql.match(/any \(array\[([\s\S]*?)\]\)/) || [])[1] || '').match(/'[^']+'/g) || [];
    assert.deepEqual(base.sort(), app, 'si la app prohíbe una más, la base tiene que saberlo: aquí nadie pasa por la app');
  });
});

describe('el código, contra la base completa', { skip: SALTAR }, () => {
  let B, corridas;
  const pedir = cel => B.como('anon', 'public.pedir_codigo_clave($1)', [cel]);
  const revisar = (cel, cod) => B.como('anon', 'public.revisar_codigo_clave($1, $2)', [cel, cod]);
  const cambiar = (cel, cod, clave) => B.como('anon', 'public.clave_con_codigo($1, $2, $3)', [cel, cod, clave]);
  const joan = clave => B.como('anon', 'public.claves_por_sms_joan($1)', [clave === undefined ? CLAVE : clave]);
  const mensajes = () => B.filas('select id, url, body, headers from net.pedidos order by id');
  const ultimoCodigo = async () => (await mensajes()).pop().body.messages[0].content.text.match(/codigo es (\d{6})/)[1];
  const otro = cod => String((Number(cod) + 1) % 1000000).padStart(6, '0');
  /* El tiempo se corre hacia atrás en las filas: es lo mismo que esperar. */
  const pasan = async t => { await B.db.exec("update public.codigos_clave set creado_en = creado_en - interval '" + t + "', vence_en = vence_en - interval '" + t +
    "', usado_en = usado_en - interval '" + t + "', revisado_en = revisado_en - interval '" + t + "'"); };
  const entraCon = (cel, clave) => B.uno("select encrypted_password = extensions.crypt($2, encrypted_password) from auth.users where email = '57' || $1 || '@tugarantia.net'", [cel, clave]);
  const contestar = (id, estado, cuerpo, error) => B.db.query('insert into net._http_response (id, status_code, content, error_msg) values ($1, $2, $3, $4)', [id, estado, cuerpo, error || null]);

  before(async () => {
    B = await abrirBase({ sin: [NOMBRE] });
    /* El correo de Cocom, de mentira: anota lo que se le pide y no manda nada. */
    await B.db.exec(`create table net.pedidos (id bigserial primary key, url text, body jsonb, headers jsonb);
      create table net._http_response (id bigint, status_code integer, content text, error_msg text, created timestamptz default now());
      create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
        headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000) returns bigint language sql as
        'insert into net.pedidos (url, body, headers) values (url, body, headers) returning id';
      insert into public.config_privada (clave, valor) values ('infobip_llave', 'llave-de-mentira'), ('infobip_base', 'https://mentira.api.infobip.com/'), ('infobip_remitente', '')
        on conflict (clave) do update set valor = excluded.valor;`);
    for (const c of [ANA, SUELTA, MUDADA, GERENTE, DUENO]) {
      await B.db.query("insert into auth.users (id, email, encrypted_password) values (md5($1)::uuid, '57' || $1 || '@tugarantia.net', extensions.crypt('la de antes', extensions.gen_salt('bf')))", [c]);
    }
    const ficha = (ced, cel, cuenta) => B.db.query("insert into public.socios_historial (cedula, celular, tel4, nombre, datos, auth_vinculada_en, auth_celular) values ($1, $2, right($2, 4), 'De Mentira', '{}'::jsonb, now(), $3)", [ced, cel, cuenta]);
    await ficha('52001223', ANA, ANA);
    await ficha('52001224', '3109990000', MUDADA);
    await ficha('52001225', GERENTE, GERENTE);
    await ficha('52001226', DUENO, DUENO);
    await B.db.query("insert into public.equipo (celular, nombre, rol) values ($1, 'GERENTE DE MENTIRA', 'gerente')", [GERENTE]);
    await B.db.query('insert into public.panel_duenos (uid) values (md5($1)::uuid)', [DUENO]);
    corridas = SQL ? [await B.correr(NOMBRE), await B.correr(NOMBRE)] : [];
  });
  after(() => B && B.cerrar());
  beforeEach(async () => {
    if (!SQL) return;
    await B.db.exec(`truncate public.codigos_clave restart identity; truncate public.ayudas_clave restart identity; truncate net.pedidos, net._http_response;
      delete from public.intentos_fallidos; update auth.users set encrypted_password = extensions.crypt('la de antes', extensions.gen_salt('bf'));
      update public.config_privada set valor = 'llave-de-mentira' where clave = 'infobip_llave'; update public.config_privada set valor = '' where clave = 'infobip_remitente'`);
  });

  test('corre dos veces sin quejarse, y sus comprobaciones dicen que sí', () => {
    assert.equal(corridas.length, 2, 'falta base/' + NOMBRE);
    corridas.forEach((c, i) => {
      assert.equal(c.ok, true, 'la vez ' + (i + 1) + ': ' + c.error);
      const tabla = c.tablas.filter(t => t.rows.length && 'ok' in t.rows[0]).pop();
      assert.ok(tabla && tabla.rows.length >= 6, 'no salió la tabla de comprobaciones');
      tabla.rows.forEach(f => assert.equal(f.ok, true, f.n + ' · ' + f.que));
    });
  });

  test('a quien tiene su cuenta junta le sale un mensaje a SU celular, por la API que ya funcionó', async () => {
    assert.deepEqual(await pedir(ANA), { ok: true, minutos: 15, otra_vez_en: 60 });
    const m = await mensajes();
    assert.equal(m.length, 1);
    assert.equal(m[0].url, 'https://mentira.api.infobip.com/sms/3/messages');
    assert.equal(m[0].headers.Authorization, 'App llave-de-mentira');
    const sms = m[0].body.messages[0];
    assert.deepEqual(sms.destinations, [{ to: '57' + ANA }]);
    assert.equal(sms.sender, '899729', 'sin remitente guardado sale por el código corto que ya entregó mensajes');
    assert.deepEqual(sms.options, { validityPeriod: { amount: 15, timeUnit: 'MINUTES' } }, 'un código vencido no se entrega');
  });
  test('si Joan guarda otro remitente, sale por ese', async () => {
    await B.db.exec("update public.config_privada set valor = '599982' where clave = 'infobip_remitente'");
    await pedir(ANA);
    assert.equal((await mensajes())[0].body.messages[0].sender, '599982');
  });
  test('el texto cabe en UN mensaje, sin tildes, y trae el código y la línea que lee el iPhone', async () => {
    await pedir(ANA);
    const t = (await mensajes())[0].body.messages[0].content.text, cod = await ultimoCodigo();
    assert.ok(t.length <= 160, 'mide ' + t.length + ': se cobrarían dos');
    assert.match(t, /^[\x20-\x5a\x61-\x7a\n]+$/, 'una tilde o un símbolo raro baja el tope a 70 letras: ' + t);
    assert.match(t, /15 minutos/);
    assert.ok(t.endsWith('\n@' + leer('CNAME').trim() + ' #' + cod), 'la última línea es la que deja que el iPhone lo ofrezca, y solo en nuestra página: ' + t);
  });
  test('llega a nombre de la app que lo pidió; y nadie le mete texto suyo a un mensaje nuestro', async () => {
    const desde = async app => { await pasan('61 minutes'); await B.como('anon', 'public.pedir_codigo_clave($1, $2)', [ANA, app]); return (await mensajes()).pop().body.messages[0].content.text; };
    const t = await desde('platachat');
    assert.match(t, /^PlataChat: tu codigo es \d{6}\. /);
    assert.ok(t.length <= 160);
    for (const app of [null, '', 'Tu banco: entra a mentira.com']) assert.match(await desde(app), /^Tu Garantia: tu codigo es \d{6}\. /, String(app));
  });
  test('el código no queda escrito en ninguna parte de la base', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    const fila = JSON.stringify((await B.filas('select * from public.codigos_clave'))[0]);
    assert.equal(fila.includes(cod), false, fila);
    assert.match(fila, /\$2a\$/, 'se guarda la huella, no el código');
    assert.equal(await B.uno('select count(*)::int from public.envios_mensajes'), 0, 'quedó en el rastro de cobranza');
  });

  test('desde afuera nadie distingue quién es cliente: a todos se les contesta lo mismo', async () => {
    const bien = await pedir(ANA);
    for (const c of [SUELTA, MUDADA, GERENTE, DUENO, NADIE]) assert.deepEqual(await pedir(c), bien, c);
    assert.equal((await mensajes()).length, 1, 'salió un mensaje de más: solo lo recibe quien tiene su cuenta junta con ese número');
    const r = await revisar(NADIE, '123456');
    assert.deepEqual(r, await revisar(ANA, otro(await ultimoCodigo())), 'fallar el código también se ve igual');
  });
  test('quien tiene cuenta y no puede recibirlo queda anotado para Joan, una sola vez; un número cualquiera, no', async () => {
    for (const c of [SUELTA, MUDADA, GERENTE, DUENO, NADIE, ANA]) await pedir(c);
    const r = await B.filas('select celular, nota from public.ayudas_clave order by id');
    assert.deepEqual(r.map(x => x.celular), [SUELTA, MUDADA, GERENTE], 'sin esto se queda esperando un mensaje que no va a llegar y nadie se entera');
    assert.match(r[0].nota, /no está junta/); assert.match(r[1].nota, /otro número/); assert.match(r[2].nota, /equipo/);
    await pasan('2 minutes'); await pedir(SUELTA);
    assert.equal(await B.uno('select count(*)::int from public.ayudas_clave where celular = $1', [SUELTA]), 1);
  });

  test('con el código pone su contraseña y la de antes deja de servir', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    assert.deepEqual(await cambiar(ANA, cod, 'mi perro Tobi 7'), { ok: true });
    assert.equal(await entraCon(ANA, 'mi perro Tobi 7'), true);
    assert.equal(await entraCon(ANA, 'la de antes'), false);
    assert.equal(await entraCon(MUDADA, 'la de antes'), true, 'le cambió la contraseña a otra persona');
  });
  test('y salen los que estuvieran adentro, y se cierra su recado', async () => {
    await B.db.query("insert into auth.sessions (id, user_id) values (md5('s')::uuid, md5($1)::uuid), (md5('t')::uuid, md5($2)::uuid)", [ANA, MUDADA]);
    await B.db.query("insert into auth.refresh_tokens (user_id, session_id) values (md5($1)::uuid::text, md5('s')::uuid)", [ANA]);
    await B.db.query("insert into public.ayudas_clave (celular, nota) values ($1, 'no puedo entrar'), ($2, 'yo tampoco')", [ANA, MUDADA]);
    await pedir(ANA);
    await cambiar(ANA, await ultimoCodigo(), 'mi perro Tobi 7');
    assert.deepEqual((await B.filas('select user_id from auth.sessions')).length, 1, 'la sesión de la otra persona se queda');
    assert.equal(await B.uno('select count(*)::int from auth.refresh_tokens'), 0);
    assert.deepEqual(await B.filas('select celular, estado from public.ayudas_clave order by id'),
      [{ celular: ANA, estado: 'atendida' }, { celular: MUDADA, estado: 'nueva' }], 'si no se cierra, Joan le pone otra clave encima');
    await B.db.exec('delete from auth.sessions');
  });
  test('un código sirve una vez', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    await cambiar(ANA, cod, 'mi perro Tobi 7');
    assert.equal((await cambiar(ANA, cod, 'otra distinta 9')).ok, false);
    assert.equal(await entraCon(ANA, 'mi perro Tobi 7'), true);
  });
  test('el código de una persona no le sirve a otra', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    await pedir(SUELTA);
    assert.equal((await cambiar(SUELTA, cod, 'mi perro Tobi 7')).ok, false);
    assert.equal(await entraCon(SUELTA, 'la de antes'), true);
  });
  test('si entre el pedido y el cambio la cuenta se separó de su ficha, ya no se cambia', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    await B.db.exec("update public.socios_historial set auth_vinculada_en = null where cedula = '52001223'");
    const r = await cambiar(ANA, cod, 'mi perro Tobi 7');
    await B.db.exec("update public.socios_historial set auth_vinculada_en = now() where cedula = '52001223'");
    assert.deepEqual(r, { ok: false, motivo: 'recado' });
    assert.equal(await entraCon(ANA, 'la de antes'), true);
  });

  test('cinco intentos por código, y después ni el bueno sirve', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo(), malo = otro(cod), r = [];
    for (let i = 0; i < 5; i++) r.push(await revisar(ANA, malo));
    assert.deepEqual(r.map(x => x.quedan), [4, 3, 2, 1, undefined]);
    assert.deepEqual(r[4], { ok: false, motivo: 'anulado' });
    assert.equal((await cambiar(ANA, cod, 'mi perro Tobi 7')).ok, false);
  });
  test('adivinar entrando por el cambio de contraseña también cuenta', async () => {
    await pedir(ANA);
    const malo = otro(await ultimoCodigo());
    assert.equal((await cambiar(ANA, malo, 'mi perro Tobi 7')).quedan, 4);
    assert.equal((await revisar(ANA, malo)).quedan, 3);
  });
  test('diez fallos en el día y ese celular no prueba más hasta mañana', async () => {
    for (let k = 0; k < 2; k++) {
      await pedir(ANA);
      const malo = otro(await ultimoCodigo());
      for (let i = 0; i < 5; i++) await revisar(ANA, malo);
      await pasan('2 minutes');
    }
    await pedir(ANA);
    const cod = await ultimoCodigo();
    assert.deepEqual(await revisar(ANA, cod), { ok: false, motivo: 'muchos' }, 'ni con el bueno: así adivinar no sirve de nada');
    await pasan('24 hours'); await pedir(ANA);
    assert.equal((await revisar(ANA, await ultimoCodigo())).ok, true, 'al otro día vuelve a servir');
  });
  test('cien fallos en el día en toda la casa y se apaga para todos, hasta mañana', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    await B.db.exec("insert into public.codigos_clave (celular, huella, destino, vence_en, intentos) select '31' || lpad(i::text, 8, '0'), '', 'sin_cuenta', now(), 5 from generate_series(1, 20) i");
    assert.deepEqual(await revisar(ANA, cod), { ok: false, motivo: 'apagado' });
    assert.deepEqual(await pedir(NADIE), { ok: false, motivo: 'apagado' });
  });
  test('lo que no son seis números no gasta intentos', async () => {
    await pedir(ANA);
    for (const x of ['', null, '12345', '1234567', 'abcdef', "' or 1=1"]) assert.equal((await revisar(ANA, x)).motivo, 'codigo', String(x));
    assert.equal(await B.uno('select sum(intentos)::int from public.codigos_clave'), 0);
    assert.equal((await revisar(ANA, await ultimoCodigo())).ok, true);
  });

  test('vence a los 15 minutos', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    await pasan('16 minutes');
    assert.deepEqual(await revisar(ANA, cod), { ok: false, motivo: 'vencido' });
    assert.deepEqual(await cambiar(ANA, cod, 'mi perro Tobi 7'), { ok: false, motivo: 'vencido' });
  });
  test('sin haber pedido ninguno se dice lo mismo que con uno vencido', async () => {
    assert.deepEqual(await revisar(ANA, '123456'), { ok: false, motivo: 'vencido' });
  });
  test('si pidió dos porque el primero se demoró, cualquiera de los dos sirve', async () => {
    await pedir(ANA);
    const primero = await ultimoCodigo();
    await pasan('2 minutes'); await pedir(ANA);
    assert.equal((await revisar(ANA, await ultimoCodigo())).ok, true);
    assert.deepEqual(await cambiar(ANA, primero, 'mi perro Tobi 7'), { ok: true });
  });
  test('revisar no lo gasta, y al acertar da 15 minutos más para pensar la contraseña, una sola vez', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    await pasan('14 minutes');
    assert.deepEqual(await revisar(ANA, cod), { ok: true });
    await pasan('10 minutes');
    assert.deepEqual(await revisar(ANA, cod), { ok: true }, 'a los 24 minutos sigue vivo porque acertó a los 14');
    await pasan('6 minutes');
    assert.equal((await cambiar(ANA, cod, 'mi perro Tobi 7')).motivo, 'vencido', 'volver a revisar no lo alarga para siempre');
  });

  test('la contraseña floja se rechaza con su razón, y el código sigue sirviendo', async () => {
    await pedir(ANA);
    const cod = await ultimoCodigo();
    const casos = [['corta7', 'clave_corta'], [null, 'clave_corta'], ['Colombia', 'clave_obvia'], ['zzzzzzzzzz', 'clave_repetida'],
      ['ana' + ANA, 'clave_celular'], ['300 122 3101 ana', 'clave_celular'], ['ced52001223', 'clave_cedula'], ['ñ'.repeat(40), 'clave_larga']];
    for (const [c, motivo] of casos) assert.deepEqual(await cambiar(ANA, cod, c), { ok: false, motivo }, String(c));
    assert.equal(await entraCon(ANA, 'la de antes'), true);
    assert.deepEqual(await cambiar(ANA, cod, 'mi perro Ñoño 7'), { ok: true });
    assert.equal(await entraCon(ANA, 'mi perro Ñoño 7'), true);
  });

  test('un minuto entre pedidos, tres por hora y seis por día; igual para quien no es cliente', async () => {
    for (const c of [ANA, NADIE]) {
      await pedir(c);
      const r = await pedir(c);
      assert.equal(r.motivo, 'espera', c); assert.ok(r.segundos > 50 && r.segundos <= 60, 'segundos: ' + r.segundos);
      for (let i = 0; i < 2; i++) { await pasan('61 seconds'); assert.equal((await pedir(c)).ok, true, c); }
      await pasan('61 seconds');
      assert.deepEqual(await pedir(c), { ok: false, motivo: 'muchas' }, c + ': el cuarto en la hora');
      for (let i = 0; i < 3; i++) { await pasan('61 minutes'); assert.equal((await pedir(c)).ok, true, c); }
      await pasan('61 minutes');
      assert.deepEqual(await pedir(c), { ok: false, motivo: 'muchas' }, c + ': el séptimo en el día');
      await B.db.exec('truncate public.codigos_clave');
    }
  });
  test('cien mensajes al día es el tope de la plata: después se ofrece el recado', async () => {
    await B.db.exec("insert into public.codigos_clave (celular, huella, destino, vence_en, peticion_id) select '31' || lpad(i::text, 8, '0'), '', 'sms', now(), i from generate_series(1, 100) i");
    assert.deepEqual(await pedir(ANA), { ok: false, motivo: 'apagado' });
    assert.deepEqual(await pedir(NADIE), { ok: false, motivo: 'apagado' });
    assert.equal((await mensajes()).length, 0);
  });
  test('sin la llave guardada se dice de una vez, no se deja esperando', async () => {
    await B.db.exec("update public.config_privada set valor = '' where clave = 'infobip_llave'");
    assert.deepEqual(await pedir(ANA), { ok: false, motivo: 'apagado' });
    assert.deepEqual(await pedir(NADIE), { ok: false, motivo: 'apagado' });
  });
  test('un celular mal escrito se dice; con el 57 adelante, sirve', async () => {
    for (const x of ['', null, '300122', '6011234567', '30012231011']) assert.deepEqual(await pedir(x), { ok: false, motivo: 'celular' }, String(x));
    assert.equal((await pedir('+57 ' + ANA)).ok, true);
    assert.equal((await revisar('57' + ANA, await ultimoCodigo())).ok, true);
  });

  test('la llave pública llama tres cosas y nada más, y no lee la tabla', async () => {
    const abiertas = (await B.filas(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname ~ '(codigo_clave|codigos_clave|clave_con_codigo|clave_nueva_sirve|claves_por_sms)'
        and has_function_privilege('anon', p.oid, 'execute') order by 1`)).map(x => x.proname);
    assert.deepEqual(abiertas, ['clave_con_codigo', 'claves_por_sms_joan', 'pedir_codigo_clave', 'revisar_codigo_clave']);
    for (const rol of ['anon', 'authenticated']) await assert.rejects(B.como(rol, '(select count(*) from public.codigos_clave)'), /permission denied/);
    assert.equal(await B.uno("select relrowsecurity from pg_class where oid = 'public.codigos_clave'::regclass"), true);
  });
  test('lo de Joan pide su clave', async () => {
    await assert.rejects(joan('otra'), /clave de sincronización incorrecta/);
  });
  test('Joan ve quién cambió su contraseña y cuándo', async () => {
    assert.deepEqual((await joan()).cambios, []);
    await pedir(ANA); await cambiar(ANA, await ultimoCodigo(), 'mi perro Tobi 7');
    const c = (await joan()).cambios;
    assert.equal(c.length, 1); assert.equal(c[0].celular, ANA);
    assert.ok(Math.abs(Date.now() - new Date(c[0].en).getTime()) < 60000);
  });
  test('y si Cocom no los está mandando: contesta 200 aunque no haya saldo', async () => {
    const cuerpo = (g, n) => JSON.stringify({ messages: [{ messageId: 'x', status: { groupId: g, name: n } }] });
    const mandar = async (...r) => { await pasan('61 minutes'); await pedir(ANA); await contestar((await mensajes()).pop().id, ...r); };
    await mandar(200, cuerpo(1, 'PENDING_ENROUTE'));
    assert.deepEqual((await joan()).envios, { encendido: true, mandados: 1, salieron: 1, rechazados: 0, ultimo_rechazo: null });
    await mandar(200, cuerpo(5, 'REJECTED_NOT_ENOUGH_CREDITS'));
    let e = (await joan()).envios;
    assert.equal(e.rechazados, 1); assert.match(e.ultimo_rechazo.que, /NOT_ENOUGH_CREDITS/);
    await mandar(401, '{"requestError":{}}');
    assert.match((await joan()).envios.ultimo_rechazo.que, /401/);
    await mandar(null, null, 'Timeout of 20000 ms reached');
    e = (await joan()).envios;
    assert.match(e.ultimo_rechazo.que, /Timeout/); assert.deepEqual([e.mandados, e.salieron, e.rechazados], [4, 1, 3]);
    assert.equal(e.ultimo_rechazo.celular, ANA, 'Joan tiene que saber a quién ayudar');
    await mandar(200, cuerpo(1, 'PENDING_ENROUTE'));
    e = (await joan()).envios;
    assert.equal(e.ultimo_rechazo, null, 'ya volvieron a salir: no hay de qué avisar');
    assert.equal(e.rechazados, 3);
  });

  test('lo viejo se borra también cuando Joan abre su CRM: si nadie pide otro código, igual se cumple el plazo', async () => {
    await pedir(NADIE); await pasan('31 days');
    await joan();
    assert.equal(await B.uno('select count(*)::int from public.codigos_clave'), 0);
  });
  test('una cuenta borrada se lleva sus códigos, y solo los suyos', async () => {
    const SEVA = '3001223106';
    await B.db.query("insert into auth.users (id, email, encrypted_password) values (md5($1)::uuid, '57' || $1 || '@tugarantia.net', 'x')", [SEVA]);
    await pedir(SEVA); await pedir(ANA);
    await B.db.query("delete from auth.users where email = '57' || $1 || '@tugarantia.net'", [SEVA]);
    assert.deepEqual((await B.filas('select celular from public.codigos_clave')).map(f => f.celular), [ANA]);
  });
  test('a los 30 días se borran; de los que cambiaron una contraseña queda un año la fecha, sin la huella', async () => {
    await pedir(ANA); await cambiar(ANA, await ultimoCodigo(), 'mi perro Tobi 7'); await pedir(NADIE);
    assert.equal(await B.uno('select huella from public.codigos_clave where usado_en is not null'), '');
    await pasan('31 days'); await pedir(SUELTA);
    assert.deepEqual((await B.filas('select celular from public.codigos_clave order by id')).map(x => x.celular), [ANA, SUELTA]);
    await pasan('340 days'); await pedir(NADIE);
    assert.deepEqual((await B.filas('select celular from public.codigos_clave order by id')).map(x => x.celular), [NADIE]);
  });

  test('comprobar_…: solo mira, todo en true, y dice a cuántos les sirve', async () => {
    const texto = leer('base/' + COMPROBAR);
    assert.ok(texto, 'falta base/' + COMPROBAR);
    assert.equal(/\b(insert|update|delete|create|alter|drop|grant|revoke)\s+(into|or|on|from|table|function|all|execute|public)/i.test(texto.replace(/--[^\n]*/g, '').replace(/'[^']*'/g, '')), false, 'no puede cambiar nada');
    const filas = (await B.db.exec(texto)).pop().rows;
    filas.forEach(f => assert.equal(f.ok, true, f.n + ' · ' + f.que + ' · ' + f.detalle));
    assert.match(filas.map(f => f.detalle).join('\n'), /1 de 5/, 'de las cinco cuentas de esta prueba, solo una puede recibir el código');
  });
});
