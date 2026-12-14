/* ============================================================================
 * EL ANFITRIÓN, EN LA BASE — 27 de noviembre de 2026
 *
 *   TG_PG_BIN="C:\Program Files\PostgreSQL\17\bin" node --test pruebas/anfitrion-postgres.test.js
 *
 * base/20261127_anfitrion.sql, en un PostgreSQL con todas las migraciones de
 * base/ en orden (20261125c incluida), corrida DOS veces, y llamando lo que
 * llaman el registro y el CRM:
 *
 *   · la casilla «que vea mi primer nombre y qué me falta» la marca la persona,
 *     con su sesión, después de usar el código, y solo para ESE código;
 *   · queda con su versión y su fecha; marcarla otra vez no cambia nada;
 *   · si Joan cambia quién la trajo, se apaga, y volver no la resucita;
 *   · Joan la ve con su clave o su sesión, y la quita si la persona lo pide;
 *   · quien invita sigue recibiendo de la base solo cuántos;
 *   · lo de 20261125c no cambia: su comprobación sigue en true y sigue habiendo
 *     UNA usar_codigo_de_invitar (una sobrecarga dejaría a la app sin código).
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
const { arrancarEnUnPuerto } = require('./pg-de-prueba.js');

const BIN = process.env.TG_PG_BIN || '';
const RAIZ = path.join(__dirname, '..');
const exe = n => path.join(BIN, process.platform === 'win32' ? n + '.exe' : n);
const STUB = fs.readFileSync(path.join(__dirname, 'una-puerta-postgres.test.js'), 'utf8')
  .match(/const STUB = `([\s\S]*?)`;/)[1];
const NOMBRE = '20261127_anfitrion.sql';
const DEL_CODIGO = '20261125c_invitar_con_codigo.sql';
const SQL = fs.readFileSync(path.join(RAIZ, 'base', NOMBRE), 'utf8');
const COMPROBAR = fs.readFileSync(path.join(RAIZ, 'base', 'comprobar_' + NOMBRE), 'utf8');
const sinComentarios = t => t.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const CLAVE = 'clave-de-prueba-larga-123';
const VERSION = 'invitar-2026-11-30';

describe('el archivo de la migración', () => {
  const T = sinComentarios(SQL);
  const FUNCIONES = ['invitado_cambia_quien_lo_trajo', 'dejar_ver_mi_nombre', 'permisos_de_nombre_interna',
    'permisos_de_nombre_joan', 'panel_permisos_de_nombre', 'quitar_permiso_de_nombre_joan'];

  test('crea solo funciones nuevas, y a cada una le revoca los tres y le pone search_path', () => {
    const creadas = [...T.matchAll(/create\s+or\s+replace\s+function\s+public\.(\w+)/gi)].map(m => m[1]);
    assert.deepEqual(creadas.slice().sort(), FUNCIONES.slice().sort());
    FUNCIONES.forEach(f => assert.match(T, new RegExp('revoke all on function public\\.' + f + '\\([^)]*\\)\\s+from public, anon, authenticated;'), f + ' no se le quita a los tres'));
    T.split(/create\s+or\s+replace\s+function/i).slice(1).forEach(t => assert.match(t.slice(0, t.indexOf('as $$')), /set search_path = public/, t.slice(0, 60)));
    /* Ninguna existía: ni en 20261125c ni en otro archivo. */
    fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /\.sql$/.test(f) && f !== NOMBRE && !/^comprobar/.test(f)).forEach(f => {
      const otro = fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8');
      FUNCIONES.forEach(n => assert.equal(new RegExp('function public\\.' + n + '\\(').test(otro), false, n + ' ya existe en ' + f));
    });
  });

  test('no reescribe ni sobrecarga nada de 20261125c, y no tira nada', () => {
    const delCodigo = sinComentarios(fs.readFileSync(path.join(RAIZ, 'base', DEL_CODIGO), 'utf8'));
    const suyas = [...delCodigo.matchAll(/create\s+or\s+replace\s+function\s+public\.(\w+)/gi)].map(m => m[1]);
    assert.ok(suyas.length >= 10, 'no encontré las funciones de 20261125c: ' + suyas.length);
    suyas.forEach(n => assert.equal(new RegExp('function public\\.' + n + '\\b').test(T), false, 'toca ' + n));
    assert.equal(/\bdrop\s+(function|table|column|view)\b/i.test(T), false);
    assert.equal(/create\s+policy/i.test(T), false, 'una política abriría la tabla');
  });

  test('a la llave pública solo le da lo de Joan (que pide la clave), y a la sesión lo suyo', () => {
    const grants = [...T.matchAll(/grant execute on function public\.(\w+)\([^)]*\)\s+to ([^;]+);/g)];
    const a = rol => grants.filter(m => new RegExp('\\b' + rol + '\\b').test(m[2])).map(m => m[1]).sort();
    assert.deepEqual(a('anon'), ['permisos_de_nombre_joan', 'quitar_permiso_de_nombre_joan']);
    assert.deepEqual(a('authenticated'), ['dejar_ver_mi_nombre', 'panel_permisos_de_nombre']);
    ['permisos_de_nombre_joan', 'quitar_permiso_de_nombre_joan'].forEach(f => {
      const cuerpo = T.slice(T.indexOf('function public.' + f + '('), T.indexOf('$$;', T.indexOf('function public.' + f + '(')));
      assert.match(cuerpo, /if not public\.clave_ok\(p_clave\) then\s+perform pg_sleep\(1\);\s+raise exception 'clave de sincronización incorrecta';/, f);
    });
    assert.match(T, /function public\.panel_permisos_de_nombre[\s\S]*?if not public\.panel_es_dueno\(\) then\s+raise exception 'no autorizado';/);
  });

  test('la persona nueva nunca recibe un error, y solo toca SU fila', () => {
    const dejar = T.slice(T.indexOf('function public.dejar_ver_mi_nombre'), T.indexOf('function public.permisos_de_nombre_interna'));
    assert.equal(/raise exception/.test(dejar), false);
    assert.match(dejar, /v_cel := public\.celular_de_sesion\(\);/);
    assert.match(dejar, /where celular = v_cel;/);
    assert.equal(/p_celular/.test(dejar), false, 'una sesión no puede decir de quién es la casilla');
  });

  test('el paso 0 va antes de crear, pide 22d y 20261125c, y termina en la tabla que Joan ve (la misma de comprobar)', () => {
    const paso0 = T.slice(0, T.indexOf('end $$;') + 7);
    assert.match(paso0, /celular_del_equipo_de_sesion\(\)'\) is null[\s\S]*?raise exception/);
    assert.match(paso0, /to_regclass\('public\.invitados_con_codigo'\) is null[\s\S]*?raise exception 'Primero corre base\/20261125c_invitar_con_codigo\.sql/);
    assert.ok(T.indexOf('do $$') < T.search(/alter table|create (table|or replace function|index|trigger)/));
    const base = fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /^\d{8}.*\.sql$/.test(f)).sort();
    assert.ok(base.indexOf(DEL_CODIGO) >= 0 && base.indexOf(DEL_CODIGO) < base.indexOf(NOMBRE), 'va antes del código');
    assert.match(T, /select 1 as n, '[^']+' as comprobacion,[\s\S]*order by 1;\s*$/);
    assert.equal((SQL.match(/^select \d/gm) || []).length, 8);
    assert.equal((COMPROBAR.match(/^select \d/gm) || []).length, 8);
    /* Las mismas comprobaciones, renglón por renglón (comprobar trae además el detalle). */
    const titulos = t => [...t.matchAll(/^select (\d+)(?: as n)?, '([^']+)'/gm)].map(m => m[1] + ' ' + m[2]);
    assert.deepEqual(titulos(COMPROBAR), titulos(SQL));
  });
});

describe('el anfitrión, en un PostgreSQL de verdad', { skip: !BIN && 'sin TG_PG_BIN no hay PostgreSQL a mano' }, () => {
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
  const ficha = (llave, celular, socio, nombre) => sql(
    'insert into public.socios_historial (cedula, celular, tel4, nombre, datos, actualizado_en, auth_vinculada_en, auth_celular) values (' +
    [q(llave), q(celular), q(String(celular).slice(-4)), q(nombre), jb({ socio: { codigo: socio } }), 'now()', 'now()', q(celular)].join(', ') + ')');
  const comoLaSesion = cel => "select set_config('request.jwt.claims', '{\"sub\":\"' || " + uid(cel) + " || '\",\"email\":\"57" + cel + "@tugarantia.net\",\"role\":\"authenticated\"}', false); ";
  const yo = (cel, llamada) => JSON.parse(sql(comoLaSesion(cel) + 'select public.' + llamada + '::text').split('\n').pop());
  const joan = llamada => JSON.parse(sql('select public.' + llamada + '::text'));
  const fila = cel => sql("select ver_nombre || '|' || coalesce(ver_nombre_version, '-') || '|' || (ver_nombre_en is not null) || '|' || autoriza || '|' || codigo" +
    " from public.invitados_con_codigo where celular = '" + cel + "'");
  const nombres = () => joan('permisos_de_nombre_joan(' + q(CLAVE) + ')').nombres;
  const tablaEnTrue = (r, cuantas, cual) => {
    assert.equal(r.status, 0, cual + ' no corrió limpio: ' + r.stderr);
    assert.doesNotMatch(r.stderr, /FALLA:|FALTA:/, r.stderr);
    const filas = r.stdout.trim().split(/\r?\n/).filter(l => /^\d+\|.*\|[tf](\|.*)?$/.test(l));
    assert.equal(filas.length, cuantas, cual + ': la tabla no salió entera: ' + r.stdout);
    filas.forEach(l => assert.match(l, /^\d+\|[^|]*\|t(\|.*)?$/, cual + ': una comprobación salió en false: ' + l));
  };
  let LAURA, CARLOS;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pg-anfitrion-'));
    execFileSync(exe('initdb'), ['-D', path.join(dir, 'datos'), '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' });
    /* 30100-30479: el rango de esta prueba. Por qué por debajo de 32768, y por qué reintenta: pruebas/pg-de-prueba.js. */
    puerto = arrancarEnUnPuerto(30100, 380, p => execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-o', '-p ' + p + ' -c listen_addresses=localhost -c shared_buffers=32MB',
      '-l', path.join(dir, 'pg.log'), '-w', 'start'], { stdio: 'ignore' }), path.join(dir, 'pg.log'));
    sql("create database tg template template0 encoding 'UTF8' locale_provider icu icu_locale 'es-CO' locale 'C'", 'postgres');
    fs.writeFileSync(path.join(dir, 'stub.sql'), STUB);
    archivo(path.join(dir, 'stub.sql'));
    const migs = ['supabase.sql'].concat(fs.readdirSync(path.join(RAIZ, 'base'))
      .filter(f => /^\d{8}.*\.sql$/.test(f) && f !== NOMBRE).sort());
    migs.forEach(f => {
      const t = fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8').replace(/^\s*create extension if not exists pg_net[^;]*;/im, '');
      const copia = path.join(dir, f); fs.writeFileSync(copia, t);
      const r = archivo(copia, true);   // las que dependen de Supabase de verdad fallan solas
      if (f === DEL_CODIGO) assert.equal(r.status, 0, 'el código no corrió: ' + r.stderr);
      if (f === 'supabase.sql') sql("update public.config_privada set valor = '" + CLAVE + "' where clave = 'clave_sync'");
    });
    [1, 2].forEach(i => tablaEnTrue(archivo(path.join(RAIZ, 'base', NOMBRE), true), 8, 'la migración, vez ' + i));
    tablaEnTrue(archivo(path.join(RAIZ, 'base', 'comprobar_' + NOMBRE)), 8, 'comprobar');

    /* Laura (CL-0001) y Carlos (CL-0002), con su cuenta junta a su ficha. */
    cuenta('3009990001', '60 days'); ficha('52000001', '3009990001', 'CL-0001', 'Laura Gómez');
    cuenta('3009990002', '40 days'); ficha('52000002', '3009990002', 'CL-0002', 'Carlos Díaz');
    LAURA = yo('3009990001', 'mi_codigo_de_invitar()').codigo;
    CARLOS = yo('3009990002', 'mi_codigo_de_invitar()').codigo;
    assert.match(LAURA, /^LAURA-/); assert.match(CARLOS, /^CARLOS-/);
  });

  after(() => {
    try { execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-m', 'fast', 'stop'], { stdio: 'ignore' }); } catch (e) { /* nada */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  });

  test('lo de 20261125c sigue igual: su comprobación en true y UNA usar_codigo_de_invitar', () => {
    tablaEnTrue(archivo(path.join(RAIZ, 'base', 'comprobar_' + DEL_CODIGO)), 8, 'comprobar el código');
    assert.equal(sql("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'usar_codigo_de_invitar'"), '1');
    assert.equal(sql("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'dejar_ver_mi_nombre'"), '1');
  });

  test('sin sesión no se deja ver nada; con sesión pero sin código, tampoco; la llave pública no la llama', () => {
    assert.deepEqual(joan('dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')'), { ok: false, motivo: 'sesion' });
    cuenta('3101110090');
    assert.deepEqual(yo('3101110090', 'dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')'), { ok: false, motivo: 'sin_codigo' });
    assert.equal(sql("select has_function_privilege('anon', 'public.dejar_ver_mi_nombre(text, text)', 'execute')"), 'f');
    assert.equal(sql("select has_function_privilege('authenticated', 'public.permisos_de_nombre_joan(text)', 'execute')"), 'f');
    assert.equal(sql("select has_function_privilege('authenticated', 'public.quitar_permiso_de_nombre_joan(text, text)', 'execute')"), 'f');
  });

  test('la persona nueva usa el código y marca la casilla: queda con su versión y su fecha; otra vez no cambia nada', () => {
    const CEL = '3101110001';
    cuenta(CEL); registro(CEL, 'Marta P.');
    assert.equal(yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ', false, ' + q(VERSION) + ')').ok, true);
    assert.equal(fila(CEL), 'false|-|false|false|' + LAURA, 'nace apagada');
    assert.deepEqual(yo(CEL, 'dejar_ver_mi_nombre(' + q(LAURA.toLowerCase()) + ', ' + q(VERSION) + ')'), { ok: true, ver_nombre: true });
    assert.equal(fila(CEL), 'true|' + VERSION + '|true|false|' + LAURA, 'el otro permiso es aparte: sigue sin darlo');
    const en = sql("select ver_nombre_en from public.invitados_con_codigo where celular = '" + CEL + "'");
    assert.deepEqual(yo(CEL, 'dejar_ver_mi_nombre(' + q(LAURA) + ", 'otra-version')"), { ok: true, ver_nombre: true });
    assert.equal(sql("select ver_nombre_en || ' ' || ver_nombre_version from public.invitados_con_codigo where celular = '" + CEL + "'"), en + ' ' + VERSION,
      'marcarla otra vez le cambió la fecha o la frase con que la dio');
    assert.deepEqual(nombres().map(x => [x.celular, x.codigo, x.version]), [[CEL, LAURA, VERSION]]);
  });

  test('las dos casillas a la vez: cada una queda por su lado', () => {
    const CEL = '3101110002';
    cuenta(CEL); registro(CEL, 'Julián R.');
    assert.equal(yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ', true, ' + q(VERSION) + ')').autoriza, true);
    assert.equal(yo(CEL, 'dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')').ok, true);
    assert.equal(fila(CEL), 'true|' + VERSION + '|true|true|' + LAURA);
  });

  test('la casilla es para quien dice ESE código: si ya había entrado con otro, no se le pasa', () => {
    const CEL = '3101110003';
    cuenta(CEL); registro(CEL, 'Andrea L.');
    assert.equal(yo(CEL, 'usar_codigo_de_invitar(' + q(CARLOS) + ')').ok, true);
    const r = yo(CEL, 'usar_codigo_de_invitar(' + q(LAURA) + ', false, ' + q(VERSION) + ')');
    assert.equal(r.codigo, CARLOS); assert.equal(r.ya_tenia_otro, true);
    assert.deepEqual(yo(CEL, 'dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')'), { ok: false, motivo: 'otro_codigo' });
    assert.deepEqual(yo(CEL, "dejar_ver_mi_nombre('cualquier cosa', null)"), { ok: false, motivo: 'otro_codigo' });
    assert.deepEqual(yo(CEL, 'dejar_ver_mi_nombre(null, null)'), { ok: false, motivo: 'otro_codigo' });
    assert.equal(fila(CEL), 'false|-|false|false|' + CARLOS);
  });

  test('una sesión solo toca su fila: marcar la propia no le cambia nada a otra', () => {
    const antes = fila('3101110003');
    yo('3101110001', 'dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')');
    assert.equal(fila('3101110003'), antes);
  });

  test('quien invita sigue recibiendo de la base solo cuántos, nunca quién', () => {
    const m = yo('3009990001', 'mi_codigo_de_invitar()');
    assert.deepEqual(Object.keys(m).sort(), ['activo', 'codigo', 'entraron', 'ok']);
    assert.equal(m.entraron, 2);
    /* Como la sesión de verdad (no como postgres, que todo lo puede). */
    assert.throws(() => sql('set role authenticated; select public.permisos_de_nombre_interna()'), /permission denied|permiso denegado/);
    assert.throws(() => sql('set role authenticated; select public.permisos_de_nombre_joan(' + q(CLAVE) + ')'), /permission denied|permiso denegado/);
  });

  test('Joan lo ve con su clave o con la sesión del dueño; sin ellas, nada', () => {
    const j = joan('permisos_de_nombre_joan(' + q(CLAVE) + ')');
    assert.equal(j.ok, true);
    assert.deepEqual(j.nombres.map(x => x.celular), ['3101110001', '3101110002']);
    assert.ok(j.nombres.every(x => x.en && x.version === VERSION && x.codigo === LAURA));
    assert.throws(() => joan("permisos_de_nombre_joan('clave-mala-pero-larga')"), /clave de sincronización incorrecta/);
    assert.throws(() => yo('3009990001', 'panel_permisos_de_nombre()'), /no autorizado/);
    sql('insert into public.panel_duenos (uid) values (' + uid('3009990001') + ') on conflict do nothing');
    assert.deepEqual(yo('3009990001', 'panel_permisos_de_nombre()'), j);
    sql('delete from public.panel_duenos where uid = ' + uid('3009990001'));
    assert.throws(() => yo('3009990001', 'panel_permisos_de_nombre()'), /no autorizado/);
  });

  test('si Joan cambia quién la trajo, la casilla se apaga, y volver no la resucita', () => {
    const CEL = '3101110001';
    assert.equal(joan('invitado_corregir_joan(' + q(CLAVE) + ', ' + q(CEL) + ', ' + q(CARLOS) + ')').ok, true);
    assert.equal(fila(CEL), 'false|-|false|false|' + CARLOS, 'el nombre era para que lo viera Laura');
    joan('invitado_corregir_joan(' + q(CLAVE) + ', ' + q(CEL) + ', ' + q(LAURA) + ')');
    assert.equal(fila(CEL), 'false|-|false|false|' + LAURA);
    assert.deepEqual(nombres().map(x => x.celular), ['3101110002']);
    /* Con el mismo código, corregir no la apaga: no cambió quién la trajo. */
    assert.equal(yo(CEL, 'dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')').ok, true);
    joan('invitado_corregir_joan(' + q(CLAVE) + ', ' + q(CEL) + ', ' + q(LAURA) + ')');
    assert.equal(fila(CEL).split('|')[0], 'true');
  });

  test('los dos permisos se quitan cada uno por su lado, y solo si la persona lo pide', () => {
    const CEL = '3101110002';
    /* Retirar el de «que sepa cuando pague» no se lleva el del nombre. */
    joan('invitado_corregir_joan(' + q(CLAVE) + ', ' + q(CEL) + ', ' + q(LAURA) + ', true)');
    assert.equal(fila(CEL), 'true|' + VERSION + '|true|false|' + LAURA);
    assert.deepEqual(joan('quitar_permiso_de_nombre_joan(' + q(CLAVE) + ', ' + q('+57 310 111 0002') + ')'), { ok: true, quitado: true });
    assert.equal(fila(CEL), 'false|-|false|false|' + LAURA);
    assert.ok(sql("select corregido_en is not null from public.invitados_con_codigo where celular = '" + CEL + "'") === 't');
    assert.deepEqual(joan('quitar_permiso_de_nombre_joan(' + q(CLAVE) + ', ' + q(CEL) + ')'), { ok: true, quitado: false });
    assert.deepEqual(joan('quitar_permiso_de_nombre_joan(' + q(CLAVE) + ", '123')"), { ok: false, motivo: 'celular' });
    assert.throws(() => joan("quitar_permiso_de_nombre_joan('clave-mala-pero-larga', '3101110002')"), /clave de sincronización incorrecta/);
    /* Y vuelve a marcarla ella, si quiere. */
    assert.equal(yo(CEL, 'dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')').ok, true);
    assert.equal(fila(CEL).split('|')[0], 'true');
  });

  test('quitarle el código o borrar la cuenta se llevan también la casilla', () => {
    const CEL = '3101110002';
    assert.deepEqual(joan('invitado_corregir_joan(' + q(CLAVE) + ', ' + q(CEL) + ", '')"), { ok: true, quitado: true });
    assert.equal(nombres().some(x => x.celular === CEL), false);
    const OTRO = '3101110004';
    cuenta(OTRO); registro(OTRO, 'Pedro S.');
    yo(OTRO, 'usar_codigo_de_invitar(' + q(LAURA) + ')');
    yo(OTRO, 'dejar_ver_mi_nombre(' + q(LAURA) + ', ' + q(VERSION) + ')');
    assert.ok(nombres().some(x => x.celular === OTRO));
    sql('delete from auth.users where id = ' + uid(OTRO));
    assert.equal(nombres().some(x => x.celular === OTRO), false, 'quien reciba el número heredaría el permiso');
  });

  test('la tabla no se lee ni con la llave pública ni con una sesión', () => {
    ['anon', 'authenticated'].forEach(rol =>
      assert.throws(() => sql('set role ' + rol + '; select ver_nombre from public.invitados_con_codigo'), /permission denied|permiso denegado/, rol));
  });
});
