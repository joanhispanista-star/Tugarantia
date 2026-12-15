/* ============================================================================
 * INVITAR CON CÓDIGO, EN LA BASE — 25 de noviembre de 2026
 *
 *   TG_PG_BIN="C:\Program Files\PostgreSQL\17\bin" node --test pruebas/invitar-con-codigo-postgres.test.js
 *
 * base/20261125c_invitar_con_codigo.sql, en un PostgreSQL con todas las
 * migraciones de base/ en orden (el andamio de Supabase de las otras pruebas),
 * corrida DOS veces, y llamando lo que llaman la app, el registro y el CRM:
 *
 *   · cada ficha tiene UN código, el mismo siempre, con su primer nombre;
 *   · la persona nueva lo usa con su sesión: el primero gana, reintentar no
 *     cambia nada, y el propio no sirve;
 *   · quien ya era cliente recibe LA MISMA respuesta que uno nuevo, y el
 *     contador de quien invita sube igual (si no, sería un oráculo);
 *   · el permiso se guarda con su versión, no lo pone Joan, y se cae si cambia
 *     quién trajo a quién;
 *   · quien invita ve cuántos y nada más; Joan ve todo, con su clave o su sesión;
 *   · los frenos, apagar un código, corregir a mano, y borrar la cuenta.
 * Sin TG_PG_BIN se salta (la parte que lee el archivo corre siempre). Sin el
 * archivo, todas las de PostgreSQL fallan: las funciones no existen.
 * Los celulares y los nombres son de mentira.
 * ==========================================================================*/
'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const BIN = process.env.TG_PG_BIN || '';
const RAIZ = path.join(__dirname, '..');
const INV = require('../app/invitar.js');
const { arrancarEnUnPuerto } = require('./pg-de-prueba.js');
const exe = n => path.join(BIN, process.platform === 'win32' ? n + '.exe' : n);
const STUB = fs.readFileSync(path.join(__dirname, 'una-puerta-postgres.test.js'), 'utf8')
  .match(/const STUB = `([\s\S]*?)`;/)[1];
const NOMBRE = '20261125c_invitar_con_codigo.sql';
const SQL = fs.readFileSync(path.join(RAIZ, 'base', NOMBRE), 'utf8');
const COMPROBAR = fs.readFileSync(path.join(RAIZ, 'base', 'comprobar_' + NOMBRE), 'utf8');
const sinComentarios = t => t.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const CLAVE = 'clave-de-prueba-larga-123';

/* Los casos de la normalización: los mismos para el JS y para la base. */
const CASOS = [
  ['LAURA-7K2M', 'LAURA-7K2M'],
  ['laura-7k2m', 'LAURA-7K2M'],
  ['  Laura 7K2M ', 'LAURA-7K2M'],
  ['laura–7k2m', 'LAURA-7K2M'],      // guion largo
  ['LAURA7K2M', 'LAURA-7K2M'],
  ['ÁNGELA-O1LK', 'ANGELA-011K'],    // O es 0, L es 1
  ['ñusta-u9ab', 'NUSTA-V9AB'],      // U es V, y la ñ es N
  ['ED-12A4', 'ED-12A4'],
  ['ED-1234', ''], ['ED-OIL1', ''],  // la cola lleva letra y número
  ['MARGARITAX-4T9Q', 'MARGARITAX-4T9Q'],
  ['MARGARITAXY-4T9Q', ''],          // once letras: no
  ['7K2M', ''], ['', ''], ['LAURA', ''], ['LAURA-7K2M9', ''],
  ['L4URA-7K2M', ''],                // un número en el nombre
  ['TG-ABCD-EFGH', ''],              // los códigos viejos no son estos
  ['¿laura-7k2m?', 'LAURA-7K2M']
];

describe('el archivo de la migración', () => {
  const T = sinComentarios(SQL);
  const FUNCIONES = ['codigo_de_cliente_normalizado', 'codigo_de_cliente_nuevo', 'codigo_de_la_ficha',
    'codigo_de_invitar_vale', 'usar_codigo_de_invitar', 'mi_invitacion', 'mi_codigo_de_invitar',
    'invitaciones_interna', 'invitaciones_joan', 'panel_invitaciones', 'codigos_de_invitar_joan',
    'codigo_de_invitar_apagar_joan', 'invitado_corregir_joan', 'cuenta_borrada_suelta_invitacion'];

  test('crea solo funciones nuevas, y a cada una le revoca los tres y le pone search_path', () => {
    const creadas = [...T.matchAll(/create\s+or\s+replace\s+function\s+public\.(\w+)/gi)].map(m => m[1]);
    assert.deepEqual(creadas.slice().sort(), FUNCIONES.slice().sort());
    FUNCIONES.forEach(f => assert.match(T, new RegExp('revoke all on function public\\.' + f + '\\([^)]*\\)\\s+from public, anon, authenticated;'), f + ' no se le quita a los tres'));
    T.split(/create\s+or\s+replace\s+function/i).slice(1).forEach(t => assert.match(t.slice(0, t.indexOf('as $$')), /set search_path = public/, t.slice(0, 60)));
    /* Ninguna función que ya existía se reescribe: los nombres no están en otro archivo. */
    fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /\.sql$/.test(f) && f !== NOMBRE && !/^comprobar/.test(f)).forEach(f => {
      const otro = fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8');
      FUNCIONES.forEach(n => assert.equal(new RegExp('function public\\.' + n + '\\(').test(otro), false, n + ' ya existe en ' + f));
    });
  });

  test('a la llave pública solo se le da preguntar si un código sirve, y lo de Joan (que pide la clave)', () => {
    const aAnon = [...T.matchAll(/grant execute on function public\.(\w+)\([^)]*\)\s+to ([^;]+);/g)]
      .filter(m => /\banon\b/.test(m[2])).map(m => m[1]).sort();
    assert.deepEqual(aAnon, ['codigo_de_invitar_apagar_joan', 'codigo_de_invitar_vale', 'codigos_de_invitar_joan',
      'invitaciones_joan', 'invitado_corregir_joan']);
    ['invitaciones_joan', 'codigos_de_invitar_joan', 'codigo_de_invitar_apagar_joan', 'invitado_corregir_joan'].forEach(f => {
      const cuerpo = T.slice(T.indexOf('function public.' + f + '('), T.indexOf('$$;', T.indexOf('function public.' + f + '(')));
      assert.match(cuerpo, /if not public\.clave_ok\(p_clave\) then\s+perform pg_sleep\(1\);\s+raise exception 'clave de sincronización incorrecta';/, f);
    });
    assert.match(T, /function public\.panel_invitaciones[\s\S]*?if not public\.panel_es_dueno\(\) then\s+raise exception 'no autorizado';/);
  });

  test('después de anotar un fallo no hay raise (lo desharía), y quien invita no recibe nombres ni estados', () => {
    const usar = T.slice(T.indexOf('function public.usar_codigo_de_invitar'), T.indexOf('function public.mi_invitacion'));
    assert.match(usar, /anotar_fallo/);
    assert.equal(/raise exception/.test(usar), false);
    const mio = T.slice(T.indexOf('function public.mi_codigo_de_invitar'), T.indexOf('function public.invitaciones_interna'));
    assert.equal(/registros|ya_era_cliente|autoriza|'nombre'/.test(mio), false, 'le cuenta algo de los invitados');
  });

  test('el paso 0 va antes de crear, y termina en la tabla que Joan ve (la misma de comprobar)', () => {
    assert.match(T.slice(0, T.indexOf('end $$;')), /celular_del_equipo_de_sesion\(\)'\) is null[\s\S]*?raise exception/);
    assert.ok(T.indexOf('raise exception') < T.indexOf('create table'));
    assert.match(T, /select 1 as n, '[^']+' as comprobacion,[\s\S]*order by 1;\s*$/);
    assert.equal((SQL.match(/^select \d/gm) || []).length, 8);
    assert.equal((COMPROBAR.match(/^select \d/gm) || []).length, 8);
  });

  test('app/invitar.js lee los mismos códigos', () => {
    CASOS.forEach(([e, s]) => assert.equal(INV.normalizar(e), s, JSON.stringify(e)));
  });
});

describe('invitar con código, en un PostgreSQL de verdad', { skip: !BIN && 'sin TG_PG_BIN no hay PostgreSQL a mano' }, () => {
  let dir, puerto, n = 0;
  const sql = (consulta, db) => {
    const f = path.join(dir, 'q' + (++n) + '.sql');
    fs.writeFileSync(f, consulta, 'utf8');
    return execFileSync(exe('psql'),
      ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', db || 'tg', '-At', '-v', 'ON_ERROR_STOP=1', '-f', f],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { PGCLIENTENCODING: 'UTF8' }) }).trim();
  };
  const archivo = (f, una) => spawnSync(exe('psql'),
    ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', 'tg', '-At', '-v', 'ON_ERROR_STOP=1'].concat(una ? ['-1'] : []).concat(['-f', f]),
    { encoding: 'utf8', env: Object.assign({}, process.env, { PGCLIENTENCODING: 'UTF8' }) });
  const q = s => "'" + String(s).replace(/'/g, "''") + "'";
  const jb = o => q(JSON.stringify(o)) + '::jsonb';
  const uid = cel => "md5('57" + cel + "')::uuid";
  const cuenta = (cel, hace) => sql('insert into auth.users (id, email, created_at) values (' + uid(cel) + ", '57" + cel + "@tugarantia.net', now() - interval '" + (hace || '1 minute') + "')" +
    ' on conflict (id) do update set created_at = excluded.created_at');
  const registro = (cel, nombre) => sql("insert into public.registros (codigo, cedula, nombre, telefono, datos, creado_en) values ('', '', " + q(nombre) + ", '" + cel + "', '{}'::jsonb, now())");
  /* Una ficha del CRM en la nube, con su número, y (o no) junta con una cuenta. */
  const ficha = (llave, celular, socio, nombre, junta) => sql(
    'insert into public.socios_historial (cedula, celular, tel4, nombre, datos, actualizado_en' + (junta ? ', auth_vinculada_en, auth_celular' : '') + ') values (' +
    [q(llave), q(celular), q(String(celular).slice(-4)), q(nombre), jb({ socio: { codigo: socio } }), 'now()'].concat(junta ? ['now()', q(celular)] : []).join(', ') + ')');
  const comoLaSesion = cel => "select set_config('request.jwt.claims', '{\"sub\":\"' || " + uid(cel) + " || '\",\"email\":\"57" + cel + "@tugarantia.net\",\"role\":\"authenticated\"}', false); ";
  const yo = (cel, llamada) => JSON.parse(sql(comoLaSesion(cel) + 'select public.' + llamada + '::text').split('\n').pop());
  const joan = llamada => JSON.parse(sql('select public.' + llamada + '::text'));
  const frenos = () => sql("select coalesce(string_agg(cedula || ':' || fallos, ' ' order by cedula), '') from public.intentos_fallidos where cedula like 'inv%'");
  const sinFrenos = () => sql("delete from public.intentos_fallidos where cedula like 'inv%'");
  let LAURA;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pg-invitar-'));
    execFileSync(exe('initdb'), ['-D', path.join(dir, 'datos'), '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' });
    puerto = arrancarEnUnPuerto(28600, 380, p => execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-o', '-p ' + p + ' -c listen_addresses=localhost -c shared_buffers=32MB',
      '-l', path.join(dir, 'pg.log'), '-w', 'start'], { stdio: 'ignore' }), path.join(dir, 'pg.log'));
    sql("create database tg template template0 encoding 'UTF8' locale_provider icu icu_locale 'es-CO' locale 'C'", 'postgres');
    fs.writeFileSync(path.join(dir, 'stub.sql'), STUB);
    archivo(path.join(dir, 'stub.sql'));
    const migs = ['supabase.sql'].concat(fs.readdirSync(path.join(RAIZ, 'base'))
      .filter(f => /^\d{8}.*\.sql$/.test(f) && f !== NOMBRE).sort());
    migs.forEach(f => {
      const t = fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8').replace(/^\s*create extension if not exists pg_net[^;]*;/im, '');
      const copia = path.join(dir, f); fs.writeFileSync(copia, t);
      archivo(copia, true);   // las que dependen de Supabase de verdad fallan solas
      if (f === 'supabase.sql') sql("update public.config_privada set valor = '" + CLAVE + "' where clave = 'clave_sync'");
    });
    [1, 2].forEach(i => {
      const r = archivo(path.join(RAIZ, 'base', NOMBRE), true);
      assert.equal(r.status, 0, 'la migración no corrió limpia la vez ' + i + ': ' + r.stderr);
      assert.doesNotMatch(r.stderr, /FALLA:|FALTA:/, r.stderr);
      const filas = r.stdout.trim().split(/\r?\n/).filter(l => /^\d+\|.*\|[tf]$/.test(l));
      assert.equal(filas.length, 8, 'la tabla final no salió entera: ' + r.stdout);
      filas.forEach(l => assert.match(l, /\|t$/, 'una comprobación salió en false: ' + l));
    });
    const c = archivo(path.join(RAIZ, 'base', 'comprobar_' + NOMBRE));
    assert.equal(c.status, 0, c.stderr);
    const filas = c.stdout.trim().split(/\r?\n/).filter(l => /\|[tf]\|/.test(l));
    assert.equal(filas.length, 8, c.stdout);
    filas.forEach(l => assert.match(l, /\|t\|/, 'comprobar dice false: ' + l));

    /* Laura: ficha CL-0001, junta con su cuenta. */
    cuenta('3009990001', '60 days');
    ficha('52000001', '3009990001', 'CL-0001', 'Laura Gómez', true);
    LAURA = yo('3009990001', 'mi_codigo_de_invitar()').codigo;
  });

  after(() => {
    try { execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-m', 'fast', 'stop'], { stdio: 'ignore' }); } catch (e) { /* nada */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  });

  test('la base y el JS leen igual los mismos códigos', () => {
    CASOS.forEach(([e, s]) => {
      const b = sql('select coalesce(public.codigo_de_cliente_normalizado(' + q(e) + "), '')");
      assert.equal(b, s, 'la base: ' + JSON.stringify(e));
    });
  });

  test('el código lleva el primer nombre, es siempre el mismo, y el enlace lo trae entero', () => {
    assert.match(LAURA, /^LAURA-[0-9A-HJKMNP-TV-Z]{4}$/);
    assert.match(LAURA.slice(-4), /[0-9]/); assert.match(LAURA.slice(-4), /[A-Z]/);
    for (let i = 0; i < 3; i++) assert.equal(yo('3009990001', 'mi_codigo_de_invitar()').codigo, LAURA);
    assert.equal(sql("select count(*) from public.codigos_de_invitar where socio = 'CL-0001'"), '1');
    assert.equal(INV.enlace(LAURA), 'https://tugarantia.net/play/?i=' + LAURA);
    assert.equal(INV.delEnlace('?i=' + LAURA), LAURA);
    assert.equal(INV.nombreDelCodigo(LAURA), 'Laura');
  });

  test('cien códigos del mismo nombre: ninguno repetido, todos con letra y número, y se leen a sí mismos', () => {
    const l = sql("select string_agg(public.codigo_de_cliente_nuevo('José Ñusta'), ',') from generate_series(1, 100)").split(',');
    assert.equal(new Set(l).size, 100);
    l.forEach(c => { assert.match(c, /^JOSE-/); assert.equal(INV.normalizar(c), c); assert.match(c.slice(-4), /[0-9]/); assert.match(c.slice(-4), /[A-Z]/); });
    assert.match(sql("select public.codigo_de_cliente_nuevo('*** 123')"), /^AMIGO-/);
    assert.match(sql("select public.codigo_de_cliente_nuevo('M. Fernanda Ruiz')"), /^FERNANDA-/);
    assert.match(sql("select public.codigo_de_cliente_nuevo('Maximilianomartin')"), /^MAXIMILIAN-/);
  });

  test('sin cuenta junta a una ficha no hay código, y una ficha sin número tampoco', () => {
    cuenta('3009990090');
    assert.deepEqual(yo('3009990090', 'mi_codigo_de_invitar()'), { ok: false, motivo: 'sin_ficha' });
    cuenta('3009990091');
    ficha('52000091', '3009990091', 'CL-0000', 'Sin Número', true);
    assert.equal(yo('3009990091', 'mi_codigo_de_invitar()').motivo, 'sin_ficha');
  });

  test('sin sesión: ¿sirve? contesta sí o no y nada más; usarlo y verlo, no', () => {
    sinFrenos();
    assert.deepEqual(joan('codigo_de_invitar_vale(' + q(LAURA.toLowerCase()) + ')'), { ok: true, vale: true });
    assert.deepEqual(joan("codigo_de_invitar_vale('LAURA-ZZZ9')"), { ok: true, vale: false });
    assert.deepEqual(joan('usar_codigo_de_invitar(' + q(LAURA) + ')'), { ok: false, motivo: 'sesion' });
    assert.deepEqual(joan('mi_invitacion()'), { ok: false });
    assert.equal(sql("select has_function_privilege('anon', 'public.usar_codigo_de_invitar(text, boolean, text)', 'execute')"), 'f');
  });

  test('la persona nueva lo usa: queda, con el permiso y su versión; reintentar no cambia nada', () => {
    sinFrenos();
    const CEL = '3101110001';
    cuenta(CEL); registro(CEL, 'Marta P.');
    const r = yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ", true, 'invitar-2026-11-25')");
    assert.deepEqual(r, { ok: true, codigo: LAURA, autoriza: true, nueva: true, ya_tenia_otro: false });
    assert.deepEqual(yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ')'), { ok: true, codigo: LAURA, autoriza: true, nueva: false, ya_tenia_otro: false },
      'el reintento sin la casilla quitó un permiso ya dado');
    assert.equal(sql("select autoriza_version || ' ' || (autoriza_en is not null) from public.invitados_con_codigo where celular = '" + CEL + "'"), 'invitar-2026-11-25 true');
    const m = yo(CEL, 'mi_invitacion()');
    assert.equal(m.invitacion.codigo, LAURA); assert.equal(m.invitacion.autoriza, true);
    /* Y quien invitó ve UNO, y nada más que eso. */
    assert.deepEqual(yo('3009990001', 'mi_codigo_de_invitar()'), { ok: true, codigo: LAURA, activo: true, entraron: 1 });
  });

  test('sin marcar la casilla: entra igual, sin permiso; y marcarla después la anota', () => {
    const CEL = '3101110002';
    cuenta(CEL); registro(CEL, 'Julián R.');
    assert.equal(yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ", false, 'invitar-2026-11-25')").autoriza, false);
    assert.equal(sql("select coalesce(autoriza_version, 'nada') from public.invitados_con_codigo where celular = '" + CEL + "'"), 'nada');
    assert.equal(yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ", true, 'invitar-2026-11-25')").autoriza, true);
  });

  test('gana el primer código: el segundo no cambia nada', () => {
    cuenta('3009990002', '40 days');
    ficha('52000002', '3009990002', 'CL-0002', 'Carlos Díaz', true);
    const CARLOS = yo('3009990002', 'mi_codigo_de_invitar()').codigo;
    const r = yo('3101110001', 'usar_codigo_de_invitar(' + q(CARLOS) + ", true, 'x')");
    assert.equal(r.ok, true); assert.equal(r.codigo, LAURA); assert.equal(r.ya_tenia_otro, true);
    assert.equal(yo('3009990002', 'mi_codigo_de_invitar()').entraron, 0);
  });

  test('el propio no sirve: con la cuenta junta, ni con el celular de la ficha aunque no esté junta', () => {
    sinFrenos();
    assert.equal(yo('3009990001', 'usar_codigo_de_invitar(' + q(LAURA) + ')').motivo, 'propio');
    ficha('52000003', '3009990003', 'CL-0003', 'Nidia Ruiz', false);
    const NIDIA = joan('codigos_de_invitar_joan(' + q(CLAVE) + ', ' + jb([{ socio: 'CL-0003', nombre: 'Nidia Ruiz' }]) + ')').codigos[0].codigo;
    cuenta('3009990003');
    assert.equal(yo('3009990003', 'usar_codigo_de_invitar(' + q(NIDIA) + ')').motivo, 'propio');
    assert.equal(frenos(), '', 'probar el propio no es tantear: no gasta el freno');
  });

  test('quien ya era cliente recibe la MISMA respuesta, cuenta igual en la app de quien invita, y solo Joan ve la marca', () => {
    const VIEJO = '3009990004', NUEVO = '3101110003';
    cuenta(VIEJO); ficha('52000004', VIEJO, 'CL-0004', 'Ya Era Cliente', false);
    cuenta(NUEVO); registro(NUEVO, 'Andrea L.');
    const antes = yo('3009990001', 'mi_codigo_de_invitar()').entraron;
    const a = yo(VIEJO, 'usar_codigo_de_invitar(' + q(LAURA) + ')'), b = yo(NUEVO, 'usar_codigo_de_invitar(' + q(LAURA) + ')');
    assert.deepEqual(a, b, 'la respuesta delata quién ya era cliente');
    assert.deepEqual(yo(VIEJO, 'mi_invitacion()').invitacion.codigo, LAURA);
    assert.equal(yo('3009990001', 'mi_codigo_de_invitar()').entraron, antes + 2, 'el contador delata quién ya era cliente');
    const j = joan('invitaciones_joan(' + q(CLAVE) + ')');
    const de = c => j.invitados.find(x => x.celular === c);
    assert.equal(de(VIEJO).ya_era_cliente, true); assert.equal(de(NUEVO).ya_era_cliente, false);
  });

  test('Joan lo ve todo, con su clave o con la sesión del dueño; sin ellas, nada', () => {
    const j = joan('invitaciones_joan(' + q(CLAVE) + ')');
    assert.equal(j.ok, true);
    const marta = j.invitados.find(x => x.celular === '3101110001');
    assert.equal(marta.nombre, 'Marta P.'); assert.equal(marta.codigo, LAURA); assert.equal(marta.autoriza, true);
    assert.ok(marta.cuenta_de && marta.registro && marta.registro_estado === 'nuevo');
    assert.ok(j.codigos.some(c => c.codigo === LAURA && c.socio === 'CL-0001' && c.por === 'cliente'));
    assert.throws(() => joan("invitaciones_joan('clave-mala-pero-larga')"), /clave de sincronización incorrecta/);
    assert.throws(() => joan('panel_invitaciones()'), /no autorizado/);
    sql('insert into public.panel_duenos (uid) values (' + uid('3009990001') + ') on conflict do nothing');
    const p = yo('3009990001', 'panel_invitaciones()');
    assert.deepEqual(p.invitados, j.invitados);
    sql('delete from public.panel_duenos where uid = ' + uid('3009990001'));
    assert.throws(() => yo('3009990001', 'panel_invitaciones()'), /no autorizado/);
  });

  test('los que llegaron solos se cuentan una vez por celular, desde que hay códigos', () => {
    const antes = joan('invitaciones_joan(' + q(CLAVE) + ')').solos;
    registro('3101119001', 'Solo Uno'); registro('3101119001', 'Solo Uno otra vez'); registro('+57 310 111 9002', 'Solo Dos');
    sql("insert into public.registros (codigo, cedula, nombre, telefono, datos, creado_en) values ('', '', 'De Antes', '3101119003', '{}'::jsonb, now() - interval '90 days')");
    assert.equal(joan('invitaciones_joan(' + q(CLAVE) + ')').solos, antes + 2);
  });

  test('los códigos que pide Joan: crea los que faltan, no cambia los que hay, y lo raro no entra', () => {
    const r = joan('codigos_de_invitar_joan(' + q(CLAVE) + ', ' + jb([
      { socio: 'CL-0001', nombre: 'Otro Nombre' }, { socio: 'CL-0010', nombre: 'Óscar Tirado' },
      { socio: 'CL-0000', nombre: 'Cero' }, { socio: "CL-1'; drop", nombre: 'X' }, 'texto', null]) + ')');
    assert.equal(r.ok, true);
    assert.deepEqual(r.codigos.map(c => c.socio), ['CL-0001', 'CL-0010']);
    assert.equal(r.codigos[0].codigo, LAURA, 'le cambió el código a Laura');
    assert.match(r.codigos[1].codigo, /^OSCAR-/);
    assert.equal(joan('codigos_de_invitar_joan(' + q(CLAVE) + ", '{}'::jsonb)").motivo, 'lista');
  });

  test('apagar un código: contesta como si no existiera, y los que ya entraron se quedan', () => {
    sinFrenos();
    assert.equal(joan('codigo_de_invitar_apagar_joan(' + q(CLAVE) + ', ' + q(LAURA) + ', false)').activo, false);
    assert.equal(joan('codigo_de_invitar_vale(' + q(LAURA) + ')').vale, false);
    cuenta('3101110050');
    assert.deepEqual(yo('3101110050', 'usar_codigo_de_invitar(' + q(LAURA) + ')'), { ok: false, motivo: 'codigo' });
    assert.equal(yo('3009990001', 'mi_codigo_de_invitar()').activo, false);
    assert.equal(yo('3101110001', 'mi_invitacion()').invitacion.codigo, LAURA);
    assert.equal(joan('codigo_de_invitar_apagar_joan(' + q(CLAVE) + ', ' + q(LAURA) + ', true)').activo, true);
    assert.equal(joan('codigo_de_invitar_vale(' + q(LAURA) + ')').vale, true);
    assert.equal(joan('codigo_de_invitar_apagar_joan(' + q(CLAVE) + ", 'LAURA-ZZZ9', false)").motivo, 'codigo');
  });

  test('corregir a mano: cambiar a quién lo trajo quita el permiso, y vacío lo borra', () => {
    const CARLOS = yo('3009990002', 'mi_codigo_de_invitar()').codigo;
    assert.equal(joan('invitado_corregir_joan(' + q(CLAVE) + ", '+57 310 111 0001', " + q(CARLOS) + ')').ok, true);
    let f = joan('invitaciones_joan(' + q(CLAVE) + ')').invitados.find(x => x.celular === '3101110001');
    assert.equal(f.codigo, CARLOS); assert.equal(f.autoriza, false, 'el permiso era para que lo supiera Laura'); assert.ok(f.corregido_en);
    /* Vuelve a Laura: el permiso no resucita. */
    joan('invitado_corregir_joan(' + q(CLAVE) + ", '3101110001', " + q(LAURA) + ')');
    assert.equal(yo('3101110001', 'mi_invitacion()').invitacion.autoriza, false);
    /* El mismo código conserva el permiso, y p_quitar_permiso lo quita. */
    yo('3101110001', 'usar_codigo_de_invitar(' + q(LAURA) + ", true, 'v')");
    joan('invitado_corregir_joan(' + q(CLAVE) + ", '3101110001', " + q(LAURA) + ')');
    assert.equal(yo('3101110001', 'mi_invitacion()').invitacion.autoriza, true);
    joan('invitado_corregir_joan(' + q(CLAVE) + ", '3101110001', " + q(LAURA) + ', true)');
    assert.equal(yo('3101110001', 'mi_invitacion()').invitacion.autoriza, false);
    /* Uno que no estaba, puesto a mano; y uno que no existe, no. */
    assert.equal(joan('invitado_corregir_joan(' + q(CLAVE) + ", '3101110077', " + q(LAURA) + ')').ok, true);
    assert.equal(joan('invitado_corregir_joan(' + q(CLAVE) + ", '3101110078', 'NADIE-9Z9Z')").motivo, 'codigo');
    assert.equal(joan('invitado_corregir_joan(' + q(CLAVE) + ", '123', " + q(LAURA) + ')').motivo, 'celular');
    /* Nadie lo trajo. */
    assert.deepEqual(joan('invitado_corregir_joan(' + q(CLAVE) + ", '3101110077', '')"), { ok: true, quitado: true });
    assert.equal(sql("select count(*) from public.invitados_con_codigo where celular = '3101110077'"), '0');
  });

  test('el freno de la cuenta: ocho códigos malos y se espera; el bueno de otro sigue entrando', () => {
    sinFrenos();
    const CEL = '3101110060';
    cuenta(CEL); cuenta('3101110061');
    for (let i = 0; i < 8; i++) assert.equal(yo(CEL, "usar_codigo_de_invitar('LAURA-ZZ" + i + "9')").motivo, 'codigo', 'vez ' + i);
    assert.equal(yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ')').motivo, 'espera');
    assert.equal(yo('3101110061', 'usar_codigo_de_invitar(' + q(LAURA) + ')').ok, true);
    /* Y quien ya tenía el suyo no espera por el freno de nadie. */
    assert.equal(yo('3101110061', 'usar_codigo_de_invitar(' + q(LAURA) + ')').ok, true);
  });

  test('el freno de todos juntos: 60 fallos y la página contesta «espera», sin mirar la tabla', () => {
    sinFrenos();
    sql("insert into public.intentos_fallidos (cedula, fallos, desde) values ('invc:*', 60, now())");
    assert.deepEqual(joan('codigo_de_invitar_vale(' + q(LAURA) + ')'), { ok: false, motivo: 'espera' });
    cuenta('3101110062');
    assert.equal(yo('3101110062', 'usar_codigo_de_invitar(' + q(LAURA) + ')').motivo, 'espera');
    sinFrenos();
    assert.equal(yo('3101110062', 'usar_codigo_de_invitar(' + q(LAURA) + ')').ok, true);
  });

  test('una cuenta borrada no deja rastro de quién la trajo', () => {
    const CEL = '3101110063';
    cuenta(CEL);
    assert.equal(yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ')').ok, true);
    sql('delete from auth.users where id = ' + uid(CEL));
    assert.equal(sql("select count(*) from public.invitados_con_codigo where celular = '" + CEL + "'"), '0');
    cuenta(CEL);
    assert.equal(yo(CEL, 'mi_invitacion()').invitacion, null, 'quien reciba el número hereda el código');
  });

  test('las tablas no se leen ni con la llave pública ni con una sesión', () => {
    ['anon', 'authenticated'].forEach(rol => ['codigos_de_invitar', 'invitados_con_codigo'].forEach(t =>
      assert.throws(() => sql('set role ' + rol + '; select * from public.' + t), /permission denied|permiso denegado/, rol + ' lee ' + t)));
  });
});
