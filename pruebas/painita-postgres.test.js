/* ============================================================================
 * LA CARTERA DE PAINITA, EN LA BASE — 22 de diciembre de 2026
 *
 *   TG_PG_BIN="C:\Program Files\PostgreSQL\17\bin" node --test pruebas/painita-postgres.test.js
 *
 * base/20261222_cartera_painita.sql en un PostgreSQL con TODAS las migraciones de
 * base/ en orden, corrido DOS veces, y llamado como lo llaman el CRM del
 * computador (con la clave), el del celular (con la sesión del dueño) y la
 * función que entrega las fotos. Cada quien con SU rol: así se miden los
 * permisos de verdad.
 *
 * Lo que tiene que aguantar, porque son cédulas y caras de personas:
 *   · nadie lee una tabla ni una foto de frente: ni la llave pública, ni la
 *     sesión de un cliente o del equipo, aunque alguien abra otra política;
 *   · la lista no trae ni una cédula completa, ni una dirección, ni un banco;
 *   · mirar un lote no guarda nada, y guardarlo dos veces no repite a nadie;
 *   · un lote cortado o viejo no borra a nadie, ni una llamada anotada;
 *   · el saldo que muestra el panel de Painita no tiene dónde guardarse;
 *   · la pestaña y la base sacan las mismas cuentas de la misma gente.
 *
 * Sin TG_PG_BIN se salta (la parte que lee el archivo corre siempre). Toda la
 * gente de aquí es inventada: los celulares empiezan por 399, que no es de nadie.
 * ==========================================================================*/
'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { arrancarEnUnPuerto } = require('./pg-de-prueba.js');
const PESTANA = require('../panel/cartera-painita.js');

const BIN = process.env.TG_PG_BIN || '';
const RAIZ = path.join(__dirname, '..');
const exe = n => path.join(BIN, process.platform === 'win32' ? n + '.exe' : n);
const STUB = fs.readFileSync(path.join(__dirname, 'una-puerta-postgres.test.js'), 'utf8')
  .match(/const STUB = `([\s\S]*?)`;/)[1];
/* Lo que Supabase trae de fábrica para guardar archivos: las dos tablas, con RLS
   encendido y permisos para todos (lo que cierra es la RLS, no el permiso). */
const DEPOSITO = `
  do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if; end $$;
  grant usage on schema public to service_role;
  alter default privileges in schema public grant execute on functions to service_role;
  create schema if not exists storage;
  create table storage.buckets (id text primary key, name text not null unique, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, metadata jsonb, created_at timestamptz default now(), unique (bucket_id, name));
  alter table storage.buckets enable row level security;
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated, service_role;
  grant all on storage.buckets, storage.objects to anon, authenticated, service_role;
`;
const NOMBRE = '20261222_cartera_painita.sql';
const COMPROBAR = 'comprobar_20261222_cartera_painita.sql';
const SQL = fs.readFileSync(path.join(RAIZ, 'base', NOMBRE), 'utf8');
const CLAVE = 'clave-de-prueba-larga-123';
const DUENO = '00000000-0000-4000-8000-0000000000a1', OTRO = '00000000-0000-4000-8000-0000000000b2';

const cel = n => '399' + String(n).padStart(7, '0');
const HERNAN = cel(11), DIANA = cel(12), GLORIA = cel(13), CAMILO = cel(14), SINNOMBRE = cel(15);
const TABLAS = ['lotes', 'clientes', 'creditos', 'contactos', 'fotos'];
const copia = x => JSON.parse(JSON.stringify(x));
/* Contado desde hoy, en hora de Bogotá: una promesa con fecha fija haría fallar esta
   prueba el día en que esa fecha pase. */
const enDias = n => new Date(Date.now() - 5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);

/* Cinco personas: Hernán debe y ya había pagado uno; Diana debe y abonó la mitad;
   Gloria pagó y no debe; Camilo tiene uno por confirmar, sin valor; y uno que dejó
   el registro a medias (sin nombre, sin cédula, sin créditos). */
function unLote(o) {
  return Object.assign({
    formato: 'painita-1', corte: '2026-12-21',
    clientes: [
      { celular: HERNAN, nombre: 'Hernán Quiroga Peña', cedula: '79.100.200', correo: 'hernan@ejemplo.com', desde: '2025-10-11', bloqueado: false,
        datos: { direccion: 'Calle Inventada 12 # 3-45', banco: 'Banco Inventado', numero_cuenta: '000111222333', ingresos: 'Entre 1 y 2 salarios' },
        referencias: [{ nombre: 'Rosa Inventada', parentesco: 'Hermana', celular: cel(91) }] },
      { celular: DIANA, nombre: 'Diana Ospina Rengifo', cedula: '52300400', correo: 'diana@ejemplo.com', desde: '2025-10-11' },
      { celular: GLORIA, nombre: 'Gloria Arce Bermúdez', cedula: '41500600', desde: '2025-11-02' },
      { celular: CAMILO, nombre: 'Camilo Rozo Quintero', cedula: null, desde: '2025-12-01' },
      { celular: SINNOMBRE, nombre: '', desde: '2026-03-04' }],
    creditos: [
      { codigo: 'S101', celular: HERNAN, estado: 'Pagado', desembolsado_en: '2025-10-15', debia_pagar_en: '2025-11-14', prestado: 300000, abonado: null, debe: false, por_confirmar: false, datos: { pago_anotado: false } },
      { codigo: 'S712', celular: HERNAN, estado: 'Desembolsado', desembolsado_en: '2025-11-28', debia_pagar_en: '2025-12-28', prestado: 1500000, abonado: 0, debe: true, por_confirmar: false },
      { codigo: 'S801', celular: DIANA, estado: 'Desembolsado', desembolsado_en: '2025-12-09', debia_pagar_en: '2026-01-08', prestado: 600000, abonado: 300000, debe: true, por_confirmar: false },
      { codigo: 'S455', celular: GLORIA, estado: 'Pagado', desembolsado_en: '2025-10-20', debia_pagar_en: '2025-11-19', prestado: 200000, abonado: null, debe: false, por_confirmar: false, datos: { pago_anotado: true } },
      { codigo: 'S990', celular: CAMILO, estado: 'Desembolsado', desembolsado_en: null, debia_pagar_en: null, prestado: null, abonado: 0, debe: false, por_confirmar: true }],
    contactos: [
      { celular: DIANA, credito: 'S801', cuando: '2026-12-18T20:19:00Z', medio: 'sms', resultado: 'enviado', nota: 'Recordatorio de mora', senia: 'sms-0001' }]
  }, o);
}

describe('el archivo de la migración', () => {
  const codigo = SQL.replace(/--[^\n]*/g, '');
  test('no reescribe ninguna función que ya viva, ni toca una tabla de Tu Garantía', () => {
    const nombres = [...codigo.matchAll(/create or replace function (?:public|painita)\.(\w+)/g)].map(m => m[1]);
    assert.ok(nombres.length >= 15, 'salieron ' + nombres.length);
    const publicas = [...codigo.matchAll(/create or replace function public\.(\w+)/g)].map(m => m[1]);
    publicas.forEach(n => assert.match(n, /^(panel_)?painita_\w+$/, 'reescribe ' + n));
    const otras = fs.readdirSync(path.join(RAIZ, 'base')).filter(f => f.endsWith('.sql') && f !== NOMBRE && f !== COMPROBAR)
      .map(f => fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8')).join('\n');
    publicas.forEach(n => assert.equal(otras.includes('function public.' + n + '('), false, n + ' ya existía en otro archivo'));
    [...codigo.matchAll(/(?:insert\s+into|update|delete\s+from|truncate|alter\s+table|create\s+table(?:\s+if\s+not\s+exists)?)\s+([a-z_]+\.[a-z_]+)/gi)].map(m => m[1])
      .forEach(t => assert.match(t, /^(painita\.\w+|storage\.(buckets|objects))$/, 'escribe en ' + t));
  });
  test('el saldo del panel no tiene dónde guardarse', () => {
    assert.equal(/\bsaldo\w*/i.test(codigo), false, 'hay un sitio para el saldo del panel');
  });
  test('toda función fija su search_path, y las puertas preguntan quién es antes que nada', () => {
    codigo.split(/create or replace function /).slice(1).forEach(t => assert.match(t.split('$$')[0], /set search_path = public/, t.slice(0, 60)));
    codigo.split(/create or replace function public\./).slice(1).forEach(t => {
      const cuerpo = t.split('$$')[1].trim().split('\n').map(l => l.trim()).filter(Boolean);
      assert.equal(cuerpo[0], 'begin', t.slice(0, 40));
      if (/^panel_/.test(t)) assert.equal(cuerpo[1], "if not public.panel_es_dueno() then raise exception 'no autorizado'; end if;", t.slice(0, 40));
      else assert.equal(cuerpo[1], "if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;", t.slice(0, 40));
    });
  });
  test('el repositorio es público: ni un celular, ni una cédula, ni un correo', () => {
    [SQL, fs.readFileSync(path.join(RAIZ, 'base', COMPROBAR), 'utf8')].forEach(t => {
      assert.equal(/\b3\d{9}\b/.test(t), false, 'hay un celular');
      assert.equal(/\b\d{1,3}(\.\d{3}){2,}\b|\b\d{7,11}\b/.test(t.replace(/20\d{6}/g, '').replace(/10485760/g, '')), false, 'hay un número largo que parece una cédula');
      assert.equal(/[\w.]+@[\w.]+\.\w+/.test(t), false, 'hay un correo');
    });
  });
});

describe('Painita en un PostgreSQL de verdad', { skip: !BIN && 'sin TG_PG_BIN no hay PostgreSQL a mano' }, () => {
  let dir, puerto, n = 0;
  const entorno = Object.assign({}, process.env, { PGCLIENTENCODING: 'UTF8' });
  const base = db => ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', db || 'tg', '-At', '-v', 'ON_ERROR_STOP=1'];
  const aArchivo = consulta => { const f = path.join(dir, 'q' + (++n) + '.sql'); fs.writeFileSync(f, consulta, 'utf8'); return f; };
  const sql = (consulta, db) => execFileSync(exe('psql'), base(db).concat(['-f', aArchivo(consulta)]),
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: entorno, maxBuffer: 64 * 1024 * 1024 }).trim();
  const archivo = (f, una) => spawnSync(exe('psql'), base().concat(una ? ['-1'] : []).concat(['-f', f]), { encoding: 'utf8', env: entorno });
  const lit = s => s === null || s === undefined ? 'null' : "'" + String(s).replace(/'/g, "''") + "'";
  const j = o => lit(JSON.stringify(o)) + '::jsonb';
  const orden = (rol, uid, o) => spawnSync(exe('psql'), base().concat(['-f', aArchivo(
    "select set_config('request.jwt.claims', " + lit(uid ? JSON.stringify({ sub: uid, role: 'authenticated' }) : '') + ', false); set role ' + rol + '; ' + o + ';')]),
  { encoding: 'utf8', env: entorno });
  const comoRol = (rol, uid, q) => orden(rol, uid, 'select (' + q + ')::text');
  const json = (rol, uid, q) => {
    const r = comoRol(rol, uid, q);
    assert.equal(r.status, 0, 'la llamada falló (' + q.slice(0, 90) + '): ' + r.stderr);
    return JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  };
  const pc = q => json('anon', null, 'public.' + q);                   // el CRM del computador
  const celular = q => json('authenticated', DUENO, 'public.' + q);    // el CRM en el celular de Joan
  const servidor = q => json('service_role', null, 'public.' + q);     // la función de las fotos
  const cartera = () => pc('painita_cartera(' + lit(CLAVE) + ')');
  const mirarLote = l => pc('painita_lote(' + lit(CLAVE) + ', ' + j(l) + ', false)');
  const guardarLote = l => pc('painita_lote(' + lit(CLAVE) + ', ' + j(l) + ', true)');
  const anotar = (id, nota) => pc('painita_anotar(' + [lit(CLAVE), id, j(nota)].join(', ') + ')');
  const idDe = c => Number(sql('select id from painita.clientes where celular = ' + lit(c)));
  const cuantos = () => TABLAS.map(t => sql('select count(*) from painita.' + t)).join('/');
  const poner = (c, tipo, lista, clave) => servidor('painita_foto_poner(' + [lit(clave || CLAVE), lit(c), lit(tipo), lista].join(', ') + ')');
  const tresFotos = c => ['selfie', 'frente', 'atras'].forEach(x => assert.equal(poner(c, x, true).ok, true));
  const vaciar = () => sql('truncate painita.lotes, painita.clientes, painita.creditos, painita.contactos, painita.fotos restart identity cascade; alter sequence public.freno_clave restart');

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pg-painita-'));
    execFileSync(exe('initdb'), ['-D', path.join(dir, 'datos'), '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C', '-N'], { stdio: 'ignore' });
    puerto = arrancarEnUnPuerto(31800, 380, p => execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-o', '-p ' + p + ' -c listen_addresses=localhost -c shared_buffers=64MB -c fsync=off -c synchronous_commit=off -c full_page_writes=off',
      '-l', path.join(dir, 'pg.log'), '-w', 'start'], { stdio: 'ignore' }), path.join(dir, 'pg.log'));
    sql("create database tg template template0 encoding 'UTF8' locale_provider icu icu_locale 'es-CO' locale 'C'", 'postgres');
    sql(STUB); sql(DEPOSITO);
    /* Todas en UNA sesión de psql y cada una en su transacción (abrir un psql por archivo cuesta más que
       correrlos). Las que dependen de Supabase de verdad fallan solas y se devuelven enteras. */
    const todas = ['supabase.sql'].concat(fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /^\d{8}.*\.sql$/.test(f) && f !== NOMBRE).sort()).map(f =>
      'discard all;\nbegin;\n' + fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8').replace(/^\s*create extension if not exists pg_net[^;]*;/im, '') + '\n;commit;\n' +
      (f === 'supabase.sql' ? "update public.config_privada set valor = '" + CLAVE + "' where clave = 'clave_sync';\n" : '')).join('\n');
    spawnSync(exe('psql'), ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', 'tg', '-q', '-o', process.platform === 'win32' ? 'NUL' : '/dev/null', '-f', aArchivo(todas)],
      { encoding: 'utf8', env: entorno, maxBuffer: 64 * 1024 * 1024 });
    sql("insert into auth.users (id, email) values ('" + DUENO + "', 'duena@prueba.test'), ('" + OTRO + "', 'otro@prueba.test');" +
      "insert into public.panel_duenos (uid, nota) values ('" + DUENO + "', 'de prueba');");
    /* El archivo de hoy, DOS veces: la tabla de comprobaciones sale entera y en true las dos. */
    [1, 2].forEach(i => {
      const r = archivo(path.join(RAIZ, 'base', NOMBRE), true);
      assert.equal(r.status, 0, 'la migración no corrió limpia la vez ' + i + ': ' + r.stderr);
      const comp = r.stdout.trim().split(/\r?\n/).filter(l => /^\d+\|.*\|[tf]?$/.test(l));
      assert.equal(comp.length, 7, 'la tabla de comprobaciones no salió entera: ' + r.stdout);
      comp.forEach(l => assert.match(l, /\|t$/, 'una comprobación salió en false: ' + l));
    });
  });
  after(() => {
    try { execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-m', 'fast', 'stop'], { stdio: 'ignore' }); } catch (e) { /* nada */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  });

  test('comprobar_… dice que todo quedó puesto, y no cambia nada', () => {
    vaciar(); guardarLote(unLote());
    const antes = cuantos(), c = archivo(path.join(RAIZ, 'base', COMPROBAR));
    assert.equal(c.status, 0, c.stderr);
    const filas = c.stdout.trim().split(/\r?\n/).filter(l => /^\d+\|/.test(l));
    assert.equal(filas.length, 6, c.stdout);
    filas.forEach(l => assert.match(l, /\|t\|/, 'comprobar dice false: ' + l));
    assert.equal(cuantos(), antes);
    assert.doesNotMatch(c.stdout, /Quiroga|Ospina|79100200/, 'la comprobación enseña a una persona');
  });

  describe('quién entra', () => {
    const PUERTAS = ['painita_cartera(' + lit(CLAVE) + ')', 'painita_ficha(' + lit(CLAVE) + ', 1)', 'painita_anotar(' + lit(CLAVE) + ", 1, '{}'::jsonb)",
      'painita_borrar_nota(' + lit(CLAVE) + ', 1)', 'painita_lote(' + lit(CLAVE) + ", '{}'::jsonb, false)"];
    const DEL_CELULAR = ['panel_painita_cartera()', 'panel_painita_ficha(1)', "panel_painita_anotar(1, '{}'::jsonb)", 'panel_painita_borrar_nota(1)', 'panel_painita_foto(1)'];
    const negado = (rol, uid, q) => { const r = comoRol(rol, uid, 'public.' + q); assert.notEqual(r.status, 0, rol + ' pudo llamar ' + q); assert.match(r.stderr, /permission denied/i, q); };
    before(() => { vaciar(); guardarLote(unLote()); tresFotos(HERNAN); });

    test('las tablas no las lee nadie de frente, ni con la llave pública ni con una sesión, ni la del dueño', () => {
      [['anon', null], ['authenticated', OTRO], ['authenticated', DUENO]].forEach(([rol, uid]) => TABLAS.forEach(t => {
        const r = comoRol(rol, uid, '(select count(*) from painita.' + t + ')');
        assert.match(r.stderr, /permission denied/i, rol + ' leyó ' + t);
      }));
    });
    test('y si alguien abriera el esquema y las tablas por error, la política escrita sigue diciendo que no', () => {
      sql('grant usage on schema painita to anon, authenticated; grant select, insert, update, delete on all tables in schema painita to anon, authenticated;');
      try {
        [['anon', null], ['authenticated', DUENO]].forEach(([rol, uid]) => TABLAS.forEach(t =>
          assert.equal(json(rol, uid, '(select count(*) from painita.' + t + ')'), 0, rol + ' vio filas de ' + t)));
        assert.match(orden('anon', null, "insert into painita.lotes (corte, cuenta) values ('2026-12-01', '{}')").stderr, /row-level security/i);
      } finally {
        sql('revoke all on all tables in schema painita from anon, authenticated; revoke all on schema painita from anon, authenticated;');
      }
    });
    test('las fotos tampoco, aunque otra política abra el depósito entero', () => {
      sql("insert into storage.buckets (id, name) values ('otro', 'otro') on conflict do nothing;" +
        "insert into storage.objects (bucket_id, name) values ('painita', 'clientes/1/frente.jpg'), ('otro', 'a.jpg') on conflict do nothing;" +
        'create policy abre_todo on storage.objects for all to anon, authenticated using (true) with check (true);');
      try {
        [['anon', null], ['authenticated', OTRO], ['authenticated', DUENO]].forEach(([rol, uid]) => {
          assert.equal(json(rol, uid, "(select count(*) from storage.objects where bucket_id = 'painita')"), 0, rol + ' ve las fotos de Painita');
          assert.equal(json(rol, uid, "(select count(*) from storage.objects where bucket_id = 'otro')"), 1, 'control: lo demás sigue como estaba');
          assert.match(orden(rol, uid, "insert into storage.objects (bucket_id, name) values ('painita', 'x.jpg')").stderr, /row-level security/i);
        });
        assert.equal(json('service_role', null, "(select count(*) from storage.objects where bucket_id = 'painita')"), 1, 'la función del servidor sí');
      } finally { sql("drop policy abre_todo on storage.objects; delete from storage.objects; delete from storage.buckets where id = 'otro'"); }
      assert.equal(sql("select public::text from storage.buckets where id = 'painita'"), 'false', 'el depósito es público');
    });
    test('correr otra vez el archivo cierra el depósito si alguien lo volvió público', () => {
      sql("update storage.buckets set public = true where id = 'painita'");
      assert.equal(archivo(path.join(RAIZ, 'base', NOMBRE), true).status, 0);
      assert.equal(sql("select public::text from storage.buckets where id = 'painita'"), 'false');
    });
    test('con la clave mala contesta «clave» y nada más; ni una sesión puede usar lo del computador', () => {
      ["painita_cartera('otra-clave-larga-9')", "painita_ficha('otra-clave-larga-9', 1)", "painita_anotar('otra-clave-larga-9', 1, '{\"medio\":\"nota\",\"nota\":\"x\"}'::jsonb)",
        "painita_borrar_nota('otra-clave-larga-9', 1)", 'painita_lote(' + lit('otra-clave-larga-9') + ', ' + j(unLote()) + ', true)'].forEach(q =>
        assert.deepEqual(pc(q), { ok: false, motivo: 'clave' }, q));
      sql('alter sequence public.freno_clave restart');
      PUERTAS.forEach(q => { negado('authenticated', OTRO, q); negado('authenticated', DUENO, q); });
    });
    test('en el celular entra el dueño con su sesión; un cliente, el equipo y la llave pública, no', () => {
      assert.equal(celular('panel_painita_cartera()').clientes.length, 5);
      DEL_CELULAR.forEach(q => {
        negado('anon', null, q);
        const r = comoRol('authenticated', OTRO, 'public.' + q);
        assert.notEqual(r.status, 0, 'otra sesión pudo llamar ' + q); assert.match(r.stderr, /no autorizado/, q);
      });
    });
    test('el lote solo entra con la clave del computador: no tiene puerta en el celular', () => {
      assert.equal(sql("select count(*) from pg_proc where proname = 'panel_painita_lote'"), '0');
    });
    test('dónde está una foto lo sabe la función del servidor, o el dueño con su sesión; con la llave pública, ni con la clave', () => {
      const f = Number(sql("select id from painita.fotos where tipo = 'frente'"));
      const ruta = 'clientes/' + idDe(HERNAN) + '/frente.jpg';
      assert.deepEqual(servidor('painita_foto(' + lit(CLAVE) + ', ' + f + ')'), { ok: true, ruta });
      assert.deepEqual(servidor("painita_foto('otra-clave-larga-9', " + f + ')'), { ok: false, motivo: 'clave' });
      assert.deepEqual(servidor('painita_foto(' + lit(CLAVE) + ', 999)'), { ok: false, motivo: 'no_esta' });
      assert.deepEqual(celular('panel_painita_foto(' + f + ')'), { ok: true, ruta });
      negado('anon', null, 'painita_foto(' + lit(CLAVE) + ', ' + f + ')');
      negado('authenticated', DUENO, 'painita_foto(' + lit(CLAVE) + ', ' + f + ')');
      sql('alter sequence public.freno_clave restart');
    });
    test('poner una foto lo hace la función del servidor y nadie más: ni la llave pública con la clave, ni la sesión del dueño', () => {
      const q = 'painita_foto_poner(' + [lit(CLAVE), lit(HERNAN), "'frente'", 'true'].join(', ') + ')';
      negado('anon', null, q); negado('authenticated', DUENO, q);
      assert.deepEqual(poner(HERNAN, 'frente', true, 'otra-clave-larga-9'), { ok: false, motivo: 'clave' });
      sql('alter sequence public.freno_clave restart');
    });
  });

  describe('poner las fotos', () => {
    beforeEach(() => { vaciar(); guardarLote(unLote()); });
    test('primero dice dónde va, y solo cuando ya subió aparece en la ficha; la ruta no nombra a nadie', () => {
      const id = idDe(HERNAN), va = poner(HERNAN, 'frente', false);
      assert.deepEqual(va, { ok: true, ruta: 'clientes/' + id + '/frente.jpg' });
      assert.equal(sql('select count(*) from painita.fotos'), '0', 'preguntar dónde va ya la dio por puesta');
      assert.deepEqual(poner(HERNAN, 'frente', true), va);
      assert.equal(cartera().clientes.find(c => c.id === id).fotos, 1);
    });
    test('subirla otra vez no la repite', () => {
      tresFotos(HERNAN); tresFotos(HERNAN);
      assert.equal(sql('select count(*) from painita.fotos'), '3');
    });
    test('de alguien que no está, o de un tipo que no existe, no entra', () => {
      assert.deepEqual(poner(cel(77), 'frente', true), { ok: false, motivo: 'no_esta' });
      ['recibo', '../otro', ''].forEach(x => assert.deepEqual(poner(HERNAN, x, true), { ok: false, motivo: 'datos' }, x));
      assert.equal(sql('select count(*) from painita.fotos'), '0');
    });
  });

  describe('el lote', () => {
    beforeEach(vaciar);
    test('mirarlo dice qué trae y no guarda nada', () => {
      const r = mirarLote(unLote());
      assert.equal(r.ok, true); assert.equal(r.guardado, false);
      assert.deepEqual(r.antes, { clientes: 0, con_cedula: 0, con_fotos: 0, creditos: 0, deben: 0, prestado: 0, abonado: 0, falta: 0, por_confirmar: 0, pagaron_y_no_deben: 0, sms: 0 });
      assert.deepEqual(r.despues, { clientes: 5, con_cedula: 3, con_fotos: 0, creditos: 5, deben: 2, prestado: 2100000, abonado: 300000, falta: 1800000, por_confirmar: 1, pagaron_y_no_deben: 1, sms: 1 });
      assert.equal(cuantos(), '0/0/0/0/0', 'mirar dejó filas');
    });
    test('guardarlo deja lo mismo que se vio, y repetirlo no duplica a nadie', () => {
      const visto = mirarLote(unLote()).despues, r = guardarLote(unLote());
      assert.equal(r.guardado, true); assert.deepEqual(r.despues, visto);
      assert.equal(cuantos(), '1/5/5/1/0');
      assert.deepEqual(guardarLote(unLote()).despues, visto);
      assert.equal(cuantos(), '2/5/5/1/0', 'el segundo lote repitió algo');
      const c = cartera();
      assert.equal(c.lote.corte, '2026-12-21'); assert.deepEqual(c.lote.cuenta, visto);
    });
    test('la dirección del panel de Painita viaja en el lote, no en el código: solo https, y un lote sin ella no la borra', () => {
      guardarLote(unLote());
      assert.equal(cartera().lote.panel, null);
      guardarLote(unLote({ panel: 'https://panel.ejemplo.com/entrar' }));
      assert.equal(cartera().lote.panel, 'https://panel.ejemplo.com/entrar');
      guardarLote(unLote({ corte: '2026-12-22' }));
      assert.equal(cartera().lote.panel, 'https://panel.ejemplo.com/entrar', 'un lote sin la dirección la borró');
      ['http://panel.ejemplo.com', 'javascript:alert(1)', 'https://', 'https://a b.com', 7].forEach(panel => {
        const r = guardarLote(unLote({ corte: '2026-12-22', panel }));
        assert.deepEqual([r.ok, r.motivo, r.donde], [false, 'datos', 'panel'], String(panel));
      });
    });
    test('un lote que trae menos no borra a nadie: lo que no vino se queda como estaba, y dice cuántos son', () => {
      guardarLote(unLote());
      const corto = unLote({ corte: '2026-12-22', contactos: [] });
      corto.clientes = corto.clientes.slice(0, 1); corto.creditos = corto.creditos.slice(0, 2);
      const r = guardarLote(corto);
      assert.equal(r.no_vinieron.clientes, 4); assert.equal(r.no_vinieron.creditos, 3);
      assert.deepEqual(r.despues, r.antes, 'un lote cortado cambió las cuentas');
    });
    test('el lote del día trae solo la lista: no borra la cédula, la dirección, las referencias ni las fotos que ya estaban', () => {
      guardarLote(unLote()); tresFotos(HERNAN);
      const deLista = unLote({ corte: '2026-12-22' });
      deLista.clientes = deLista.clientes.map(c => ({ celular: c.celular, nombre: c.nombre }));
      deLista.creditos.find(c => c.codigo === 'S712').abonado = 500000;
      const r = guardarLote(deLista);
      assert.equal(r.despues.con_cedula, 3); assert.equal(r.despues.con_fotos, 1); assert.equal(r.despues.abonado, 800000);
      const f = pc('painita_ficha(' + lit(CLAVE) + ', ' + idDe(HERNAN) + ')').ficha;
      assert.equal(f.cedula, '79100200'); assert.equal(f.datos.direccion, 'Calle Inventada 12 # 3-45'); assert.equal(f.referencias.length, 1); assert.equal(f.correo, 'hernan@ejemplo.com');
      assert.equal(f.desde, '2025-10-11');
    });
    test('un nombre que ya se sabía no se borra con uno vacío, y uno corregido sí se cambia', () => {
      guardarLote(unLote());
      const l = unLote({ corte: '2026-12-22' });
      l.clientes.find(c => c.celular === HERNAN).nombre = ''; l.clientes.find(c => c.celular === SINNOMBRE).nombre = 'Ana Inventada';
      guardarLote(l);
      assert.equal(sql('select nombre from painita.clientes where celular = ' + lit(HERNAN)), 'Hernán Quiroga Peña');
      assert.equal(sql('select nombre from painita.clientes where celular = ' + lit(SINNOMBRE)), 'Ana Inventada');
    });
    test('un lote más viejo que el último no entra: devolvería abonos que ya estaban', () => {
      guardarLote(unLote());
      const r = guardarLote(unLote({ corte: '2026-12-17' }));
      assert.deepEqual([r.ok, r.motivo, r.ultimo], [false, 'viejo', '2026-12-21']);
      assert.equal(cuantos(), '1/5/5/1/0');
    });
    test('quien pagó deja de deber con el siguiente lote', () => {
      guardarLote(unLote());
      const l = unLote({ corte: '2026-12-22' });
      Object.assign(l.creditos.find(c => c.codigo === 'S801'), { estado: 'Pagado', abonado: 600000, debe: false });
      const r = guardarLote(l);
      assert.equal(r.despues.deben, 1); assert.equal(r.despues.falta, 1500000); assert.equal(r.despues.pagaron_y_no_deben, 2);
    });
    test('un lote mal hecho no entra ni a medias, y dice qué le pasa sin nombrar a nadie', () => {
      const malos = [
        [{ formato: 'otro' }, 'formato'], [{ corte: 'ayer' }, 'datos'], [{ corte: null }, 'datos'], [{ corte: '2099-01-01' }, 'futuro'],
        [{ clientes: [] }, 'vacio'], [{ creditos: 'x' }, 'datos'],
        [l => l.clientes.push(copia(l.clientes[0])), 'repetidos'], [l => l.creditos.push(copia(l.creditos[0])), 'repetidos'],
        [l => { l.creditos[1].celular = cel(77); }, 'sin_cliente'], [l => { l.contactos[0].celular = cel(77); }, 'sin_cliente'], [l => { l.contactos[0].credito = 'S712'; }, 'sin_credito'],
        [l => { l.clientes[0].celular = '123'; }, 'datos'], [l => { l.creditos[1].prestado = -5; }, 'datos'], [l => { l.creditos[1].abonado = -5; }, 'datos'],
        [l => { l.creditos[1].desembolsado_en = '2026-02-31'; }, 'datos'], [l => { l.creditos[1].prestado = null; }, 'datos'],
        [l => { l.contactos[0].medio = 'llamada'; }, 'datos'], [l => { delete l.contactos[0].senia; }, 'datos'],
        [l => { l.contactos.push(copia(l.contactos[0])); }, 'repetidos'], [l => { l.creditos[1].por_confirmar = true; }, 'datos']];
      malos.forEach(([cambio, motivo], i) => {
        const l = unLote(typeof cambio === 'function' ? {} : cambio); if (typeof cambio === 'function') cambio(l);
        const r = guardarLote(l);
        assert.deepEqual([r.ok, r.motivo], [false, motivo], 'el malo ' + i + ': ' + JSON.stringify(r));
        assert.doesNotMatch(JSON.stringify(r), /Quiroga|Ospina|Rengifo|7910|3990000/, 'el error nombra a una persona: ' + JSON.stringify(r));
        assert.equal(cuantos(), '0/0/0/0/0', 'el malo ' + i + ' dejó algo');
      });
    });
  });

  describe('la lista y la ficha', () => {
    before(() => { vaciar(); guardarLote(unLote()); tresFotos(HERNAN); });
    test('la lista trae para cobrar, y ni una cédula completa, ni direcciones, ni bancos, ni referencias, ni correos', () => {
      const t = JSON.stringify(cartera());
      assert.doesNotMatch(t, /79100200|79\.100\.200|52300400|41500600/, 'viaja una cédula completa');
      assert.doesNotMatch(t, /Calle Inventada|Banco Inventado|000111222333|Rosa Inventada|ejemplo\.com|clientes\/\d/, 'viaja algo que es de la ficha');
      assert.doesNotMatch(t, new RegExp(cel(91)), 'viaja el celular de una referencia');
      const c = cartera(), h = c.clientes.find(x => x.celular === HERNAN);
      assert.deepEqual(h, { id: h.id, nombre: 'Hernán Quiroga Peña', celular: HERNAN, cc4: '0200', desde: '2025-10-11', bloqueado: false, fotos: 3 });
      assert.deepEqual(c.creditos.find(x => x.codigo === 'S712'), { codigo: 'S712', cliente: h.id, estado: 'Desembolsado', prestado: 1500000, abonado: 0,
        desembolsado_en: '2025-11-28', debia_pagar_en: '2025-12-28', debe: true, por_confirmar: false, pago: null });
      const s = c.contactos[0];
      assert.deepEqual([s.medio, s.resultado, s.nota, s.credito, s.origen], ['sms', 'enviado', 'Recordatorio de mora', 'S801', 'lote']);
      assert.equal(c.clientes.find(x => x.celular === CAMILO).cc4, null);
    });
    test('de un crédito pagado, la lista dice si la plata quedó anotada; de los demás, nada', () => {
      guardarLote(unLote());
      const pago = Object.fromEntries(cartera().creditos.map(k => [k.codigo, k.pago]));
      assert.deepEqual([pago.S101, pago.S455, pago.S712, pago.S990], [false, true, null, null]);
    });
    test('la ficha trae todo lo de UNA persona', () => {
      const f = pc('painita_ficha(' + lit(CLAVE) + ', ' + idDe(HERNAN) + ')').ficha;
      assert.equal(f.cedula, '79100200'); assert.equal(f.datos.banco, 'Banco Inventado'); assert.equal(f.referencias[0].parentesco, 'Hermana');
      assert.deepEqual(f.fotos.map(x => x.tipo), ['frente', 'atras', 'selfie']);
      assert.equal('ruta' in f.fotos[0], false, 'la ruta de la foto no le sirve de nada a la pantalla');
      assert.doesNotMatch(JSON.stringify(f), /Ospina|Gloria/);
      assert.deepEqual(pc('painita_ficha(' + lit(CLAVE) + ', 9999)'), { ok: false, motivo: 'no_esta' });
      assert.deepEqual(celular('panel_painita_ficha(' + idDe(HERNAN) + ')').ficha, f, 'en el celular sale otra cosa');
    });
    /* La pestaña suma lo que viene en la lista, y la base suma por su lado para el «antes y después»
       del lote: si no dieran igual, Joan vería dos cifras de la misma plata. */
    test('la pestaña y la base sacan las mismas cuentas de la misma gente', () => {
      const c = cartera(), t = PESTANA.cuentas(c, enDias(0), null).total, b = c.lote.cuenta;
      assert.deepEqual([t.clientes, t.deben, t.prestado, t.abonado, t.falta, t.confirmar, t.pagaron], [5, 2, 2100000, 300000, 1800000, 1, 1]);
      assert.deepEqual([b.clientes, b.deben, b.prestado, b.abonado, b.falta, b.por_confirmar, b.pagaron_y_no_deben], [5, 2, 2100000, 300000, 1800000, 1, 1]);
    });
  });

  describe('las llamadas', () => {
    beforeEach(() => { vaciar(); guardarLote(unLote()); });
    test('«prometió pagar» lleva fecha, sale en la lista y sobrevive al siguiente lote', () => {
      const id = idDe(HERNAN), r = anotar(id, { medio: 'llamada', resultado: 'promesa', promete_el: enDias(8), monto: 500000, nota: '  Paga con la prima  ' });
      assert.equal(r.ok, true);
      assert.deepEqual([r.contacto.cliente, r.contacto.medio, r.contacto.resultado, r.contacto.promete_el, r.contacto.monto, r.contacto.nota, r.contacto.origen],
        [id, 'llamada', 'promesa', enDias(8), 500000, 'Paga con la prima', 'crm']);
      guardarLote(unLote({ corte: '2026-12-22' }));
      assert.deepEqual(cartera().contactos.filter(x => x.origen === 'crm'), [r.contacto]);
    });
    test('las otras respuestas no piden fecha; una promesa sin fecha, o con una que no puede ser, no entra', () => {
      const id = idDe(HERNAN);
      ['contesto', 'no_contesto', 'equivocado', 'ya_pago'].forEach(x => assert.equal(anotar(id, { medio: 'llamada', resultado: x }).ok, true, x));
      assert.equal(anotar(id, { medio: 'nota', nota: 'Vive en otra ciudad' }).ok, true);
      const no = (nota, motivo) => assert.deepEqual(anotar(id, nota), { ok: false, motivo }, JSON.stringify(nota));
      no({ medio: 'llamada', resultado: 'promesa' }, 'fecha'); no({ medio: 'llamada', resultado: 'promesa', promete_el: '2026-02-31' }, 'fecha');
      no({ medio: 'llamada', resultado: 'promesa', promete_el: '2020-01-01' }, 'fecha'); no({ medio: 'llamada', resultado: 'promesa', promete_el: '2226-12-30' }, 'fecha');
      no({ medio: 'llamada', resultado: 'promesa', promete_el: enDias(8), monto: -1 }, 'monto'); no({ medio: 'llamada', resultado: 'promesa', promete_el: enDias(8), monto: 'mucho' }, 'monto');
      no({ medio: 'llamada', resultado: 'inventado' }, 'datos'); no({ medio: 'llamada' }, 'datos'); no({ medio: 'sms', resultado: 'enviado' }, 'datos'); no({ medio: 'nota', nota: '   ' }, 'datos');
      no({ medio: 'nota', nota: 'x'.repeat(501) }, 'larga'); no(null, 'datos');
      assert.deepEqual(anotar(9999, { medio: 'nota', nota: 'x' }), { ok: false, motivo: 'no_esta' });
      assert.equal(sql("select count(*) from painita.contactos where origen = 'crm'"), '5');
    });
    test('lo anotado se puede quitar; un SMS que sí salió, no', () => {
      const r = anotar(idDe(HERNAN), { medio: 'llamada', resultado: 'no_contesto' }), sms = Number(sql("select id from painita.contactos where medio = 'sms'"));
      const quitar = id => pc('painita_borrar_nota(' + lit(CLAVE) + ', ' + id + ')');
      assert.deepEqual(quitar(r.contacto.id), { ok: true });
      assert.equal(cartera().contactos.length, 1); assert.deepEqual(quitar(r.contacto.id), { ok: false, motivo: 'no_esta' });
      assert.deepEqual(quitar(sms), { ok: false, motivo: 'no_esta' }); assert.equal(cartera().contactos.length, 1);
      assert.equal(sql("select count(*) from painita.contactos where borrado_en is not null"), '1', 'se quita de la vista, no de la base');
    });
    test('desde el celular se anota igual', () => {
      const id = idDe(DIANA), r = celular('panel_painita_anotar(' + id + ', ' + j({ medio: 'llamada', resultado: 'contesto' }) + ')');
      assert.equal(r.ok, true); assert.equal(cartera().contactos.some(x => x.id === r.contacto.id), true);
      assert.deepEqual(celular('panel_painita_borrar_nota(' + r.contacto.id + ')'), { ok: true });
    });
    test('«¿le llegó la plata?» se contesta sobre un crédito por confirmar de esa persona, y con cuánto', () => {
      const id = idDe(CAMILO), no = (nota, motivo) => assert.deepEqual(anotar(id, nota), { ok: false, motivo }, JSON.stringify(nota));
      no({ medio: 'nota', resultado: 'llego', monto: 400000 }, 'datos'); no({ medio: 'nota', resultado: 'llego', credito: 'S990' }, 'monto');
      no({ medio: 'nota', resultado: 'llego', credito: 'S712', monto: 400000 }, 'datos'); no({ medio: 'nota', resultado: 'no_llego', credito: 'S101' }, 'datos');
      assert.deepEqual(anotar(idDe(HERNAN), { medio: 'nota', resultado: 'llego', credito: 'S712', monto: 400000 }), { ok: false, motivo: 'datos' }, 'ese no está por confirmar');
      const r = anotar(id, { medio: 'nota', resultado: 'llego', credito: 'S990', monto: 400000 });
      assert.deepEqual([r.ok, r.contacto.credito, r.contacto.resultado, r.contacto.monto], [true, 'S990', 'llego', 400000]);
      assert.equal(anotar(id, { medio: 'nota', resultado: 'no_llego', credito: 'S990' }).ok, true);
    });
    /* Al anotar, la pestaña no vuelve a pedir la lista: le suma lo que contestó la base. */
    test('con lo que contesta la base al anotar, la pestaña queda igual que si volviera a pedir todo', () => {
      const queda = c => copia(PESTANA.cuentas(c, enDias(0), 0.29)), aMano = cartera();
      [[HERNAN, { medio: 'llamada', resultado: 'promesa', promete_el: enDias(8), monto: 500000 }], [CAMILO, { medio: 'nota', resultado: 'llego', credito: 'S990', monto: 400000 }]].forEach(([c, nota]) => {
        aMano.contactos.push(anotar(idDe(c), nota).contacto);
        assert.deepEqual(queda(aMano), queda(cartera()));
      });
      const t = queda(aMano);
      assert.deepEqual(t.porId[idDe(HERNAN)].promesa, { dia: enDias(8), monto: 500000, faltan: 8 });
      assert.deepEqual([t.total.deben, t.total.falta, t.total.confirmar], [3, 2200000, 0], 'el que dijo que sí le llegó pasa a deber');
    });
    test('si Painita sí sabe cuánto fue, no hay que volver a escribirlo', () => {
      const l = unLote({ corte: '2026-12-22' }); l.creditos.find(c => c.codigo === 'S990').prestado = 350000; guardarLote(l);
      assert.equal(anotar(idDe(CAMILO), { medio: 'nota', resultado: 'llego', credito: 'S990' }).contacto.monto, 350000);
    });
  });
});
