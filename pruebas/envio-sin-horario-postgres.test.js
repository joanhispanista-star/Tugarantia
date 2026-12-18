/* ============================================================================
 * EL ENVÍO DE SMS Y DE VOZ YA NO MIRA EL HORARIO, EN LA BASE — 18-dic-2026
 *
 *   TG_PG_BIN="C:\Program Files\PostgreSQL\17\bin" node --test pruebas/envio-sin-horario-postgres.test.js
 *
 * Desde el 18-dic-2026 el CRM de Joan no frena el envío por la hora: informa, y
 * cuándo escribe lo decide él. Faltaba quitarle la misma reja a la nube.
 *
 * base/20261218_envio_sin_horario.sql en un PostgreSQL con TODAS las migraciones
 * de base/ en orden. Ese archivo no reescribe public.enviar_mensajes: lee la que
 * está instalada, le quita la reja del horario y la ventana que se le pegaba a
 * cada mensaje, y la vuelve a instalar. Un parche así se puede equivocar de tres
 * maneras, y las tres están aquí:
 *
 *   · no quitar lo que dice que quita (por eso aquí SIEMPRE es domingo: la
 *     ventana de cobro de la prueba contesta que no a cualquier hora, y antes
 *     del archivo la función se niega);
 *   · llevarse algo más (la clave, el tope de 500, el rastro, los permisos, el
 *     horario del EQUIPO, que se queda);
 *   · «casi» casar con una función que no es la que conoce. Ahí no debe cambiar
 *     nada, y debe decirlo.
 *
 * Lo que se le «manda al proveedor» cae en una tabla: no sale nada de este PC.
 * Sin TG_PG_BIN se salta (la parte que lee el archivo corre siempre). Los
 * celulares y los nombres son de mentira.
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
const NOMBRE = '20261218_envio_sin_horario.sql';
const SQL = fs.readFileSync(path.join(RAIZ, 'base', NOMBRE), 'utf8');
const INFOBIP = fs.readFileSync(path.join(RAIZ, 'base', '20260918_infobip.sql'), 'utf8').replace(/\r/g, '');
const CLAVE = 'clave-de-prueba-larga-123';
const FIRMA = 'public.enviar_mensajes(text,text,jsonb)';

/* La función de la casa, tal como la trae la migración del 18-sep: de «create or replace» a su «end $$;». */
const ORIGINAL = (() => {
  const i = INFOBIP.indexOf('create or replace function public.enviar_mensajes');
  return INFOBIP.slice(i, INFOBIP.indexOf('end $$;', i) + 'end $$;'.length);
})();

describe('el archivo de la migración', () => {
  const codigo = SQL.replace(/--[^\n]*/g, '');
  test('la función que parcha es la que conoce: la del 18-sep trae la reja y la ventana por mensaje', () => {
    assert.ok(ORIGINAL.length > 3000, 'no encontré enviar_mensajes en 20260918_infobip.sql');
    assert.match(ORIGINAL, /ventana := public\.ventana_de_cobro\(\);/);
    assert.match(ORIGINAL, /'motivo', 'fuera de horario'/);
    assert.match(ORIGINAL, /deliveryTimeWindow/);
  });
  test('no reescribe ninguna función a mano, ni borra ninguna: solo vuelve a instalar la que leyó', () => {
    assert.equal(/create\s+or\s+replace\s+function/i.test(codigo), false, 'trae una función escrita entera');
    assert.equal(/drop\s+(function|table|policy)/i.test(codigo), false);
    assert.match(codigo, /pg_get_functiondef\(to_regprocedure\(firma\)\)/);
    assert.match(codigo, /execute def;/);
  });
  test('no toca los permisos, ni las funciones del equipo, ni la ventana de cobro', () => {
    assert.equal(/\b(grant|revoke)\b/i.test(codigo), false, 'cambia permisos');
    assert.equal(/alter\s+function/i.test(codigo), false);
    /* A asesor_enviar y a ventana_de_cobro solo las MIRA, en la tabla de comprobaciones. */
    assert.equal(/regexp_replace\([^)]*asesor_enviar/.test(codigo), false);
    assert.equal(/chat_responder_equipo/.test(codigo), false);
  });
  test('si la función no es la que espera, lo dice con «NO se cambio nada» y no instala', () => {
    const i = codigo.indexOf("raise exception 'envio sin horario: NO se cambio nada"), j = codigo.indexOf('execute def;');
    assert.ok(i > -1 && j > i, 'la comprobación tiene que ir ANTES de instalar');
  });
  test('el repositorio es público: ni llaves ni direcciones del proveedor', () => {
    assert.equal(/https?:\/\/|App\s+[a-f0-9]{16}|infobip_llave'\s*,\s*'/i.test(SQL), false);
  });
});

describe('el envío sin horario en un PostgreSQL de verdad', { skip: !BIN && 'sin TG_PG_BIN no hay PostgreSQL a mano' }, () => {
  let dir, puerto, n = 0;
  const entorno = Object.assign({}, process.env, { PGCLIENTENCODING: 'UTF8' });
  const base = () => ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', 'tg', '-At', '-v', 'ON_ERROR_STOP=1'];
  const aArchivo = consulta => { const f = path.join(dir, 'q' + (++n) + '.sql'); fs.writeFileSync(f, consulta, 'utf8'); return f; };
  const sql = (consulta, db) => execFileSync(exe('psql'),
    ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', db || 'tg', '-At', '-v', 'ON_ERROR_STOP=1', '-f', aArchivo(consulta)],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: entorno, maxBuffer: 64 * 1024 * 1024 }).trim();
  const archivo = (f, una) => spawnSync(exe('psql'), base().concat(una ? ['-1'] : []).concat(['-f', f]), { encoding: 'utf8', env: entorno });
  const lit = s => "'" + String(s).replace(/'/g, "''") + "'";
  /* Como la llama el CRM de Joan: con la llave pública (anon) y su clave. */
  const joan = q => {
    const r = spawnSync(exe('psql'), base().concat(['-f', aArchivo('set role anon; select (public.' + q + ')::text;')]), { encoding: 'utf8', env: entorno });
    assert.equal(r.status, 0, 'la llamada falló (' + q.slice(0, 80) + '): ' + r.stderr);
    return JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  };
  const enviar = (canal, mensajes, clave) => joan('enviar_mensajes(' + lit(clave === undefined ? CLAVE : clave) + ', ' + lit(canal) + ', ' +
    lit(JSON.stringify(mensajes)) + '::jsonb)');
  const MSJ = [{ celular: '300 111 2233', nombre: 'Cliente De Mentira', texto: 'Tu Garantia: te recordamos tu pago.', monto: 120000 }];
  const peticiones = () => JSON.parse(sql("select coalesce(jsonb_agg(to_jsonb(p) order by id), '[]'::jsonb) from net.peticiones p"));
  const limpiar = () => sql('truncate net.peticiones restart identity; truncate public.envios_mensajes restart identity; delete from public.intentos_fallidos;');
  const huella = () => sql("select md5(pg_get_functiondef(to_regprocedure('" + FIRMA + "')))");
  const comoEstaba = () => sql(ORIGINAL);
  const aplicar = () => archivo(path.join(RAIZ, 'base', NOMBRE), true);
  const tabla = r => r.stdout.trim().split(/\r?\n/).filter(l => /^\d+\|.*\|[tf]?$/.test(l));
  const permisos = () => sql("select prosecdef::text || '|' || provolatile::text || '|' || coalesce(array_to_string(proconfig, ','), '') || '|' || pg_get_userbyid(proowner) || '|' || " +
    "has_function_privilege('anon', oid, 'execute')::text || '|' || has_function_privilege('authenticated', oid, 'execute')::text || '|' || coalesce(proacl::text, '') " +
    "from pg_proc where oid = to_regprocedure('" + FIRMA + "')");

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pg-sinhorario-'));
    execFileSync(exe('initdb'), ['-D', path.join(dir, 'datos'), '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' });
    puerto = arrancarEnUnPuerto(31400, 380, p => execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-o', '-p ' + p + ' -c listen_addresses=localhost -c shared_buffers=32MB',
      '-l', path.join(dir, 'pg.log'), '-w', 'start'], { stdio: 'ignore' }), path.join(dir, 'pg.log'));
    sql("create database tg template template0 encoding 'UTF8' locale_provider icu icu_locale 'es-CO' locale 'C'", 'postgres');
    fs.writeFileSync(path.join(dir, 'stub.sql'), STUB);
    archivo(path.join(dir, 'stub.sql'));
    sql(`do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;
         grant usage on schema public to service_role;
         alter default privileges in schema public grant execute on functions to service_role;
         alter table auth.users add column if not exists banned_until timestamptz;
         alter table auth.users add column if not exists email_confirmed_at timestamptz;`);
    /* Todas las migraciones, MENOS la de hoy: primero se mira cómo estaba. */
    ['supabase.sql'].concat(fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /^\d{8}.*\.sql$/.test(f) && f !== NOMBRE).sort()).forEach(f => {
      const t = fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8').replace(/^\s*create extension if not exists pg_net[^;]*;/im, '');
      const copia = path.join(dir, f); fs.writeFileSync(copia, t);
      archivo(copia, true);   // las que dependen de Supabase de verdad fallan solas
      if (f === 'supabase.sql') sql("update public.config_privada set valor = '" + CLAVE + "' where clave = 'clave_sync'");
    });
    /* El «proveedor»: lo que se le iba a mandar cae en una tabla. Nada sale de este PC. */
    sql(`create table net.peticiones (id bigserial primary key, url text, body jsonb, headers jsonb);
         create or replace function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
           headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000) returns bigint language sql as
           $f$ insert into net.peticiones (url, body, headers) values ($1, $2, $4) returning id $f$;
         insert into public.config_privada (clave, valor) values ('infobip_llave', 'llave-de-mentira'), ('infobip_base', 'proveedor.invalid/')
           on conflict (clave) do update set valor = excluded.valor;`);
    /* AQUÍ SIEMPRE ES DOMINGO: la ventana de cobro contesta que no a cualquier hora, para que
       la prueba no dependa de cuándo se corra. Es la misma función que mira el equipo. */
    sql(`create or replace function public.ventana_de_cobro(p_momento timestamptz default now()) returns jsonb
           language sql stable set search_path = public as $f$ select jsonb_build_object('ok', false, 'motivo', 'es domingo') $f$;`);
  });
  after(() => {
    try { execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-m', 'fast', 'stop'], { stdio: 'ignore' }); } catch (e) { /* nada */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  });

  test('ANTES del archivo: de domingo la nube se niega, y no manda ni anota nada', () => {
    limpiar();
    const r = enviar('sms', MSJ);
    assert.deepEqual(r, { ok: false, motivo: 'fuera de horario', detalle: 'es domingo' });
    assert.equal(peticiones().length, 0);
    assert.equal(sql('select count(*) from public.envios_mensajes'), '0');
  });

  test('el archivo corre limpio, y su tabla de comprobaciones sale entera y en «t»', () => {
    const antes = permisos();
    const r = aplicar();
    assert.equal(r.status, 0, 'la migración no corrió: ' + r.stderr);
    assert.match(r.stderr, /enviar_mensajes ya no mira el horario/);
    const comp = tabla(r);
    assert.equal(comp.length, 9, 'la tabla de comprobaciones no salió entera: ' + r.stdout);
    comp.forEach(l => assert.match(l, /\|t$/, 'una comprobación salió en false: ' + l));
    assert.equal(permisos(), antes, 'cambió el dueño, los permisos o la configuración de la función');
    assert.match(antes, /^true\|v\|search_path=public, extensions\|postgres\|true\|true\|/, 'la función ya no es la de la casa: ' + antes);
  });

  test('DESPUÉS: de domingo el mensaje de texto sale, sin ventana horaria pegada, y queda anotado', () => {
    limpiar();
    const r = enviar('sms', MSJ);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.cuantos, 1);
    const p = peticiones();
    assert.equal(p.length, 1, 'no se le mandó nada al proveedor');
    assert.equal(p[0].url, 'proveedor.invalid/sms/3/messages');
    assert.equal(p[0].headers.Authorization, 'App llave-de-mentira');
    const m = p[0].body.messages;
    assert.equal(m.length, 1);
    assert.deepEqual(Object.keys(m[0]).sort(), ['content', 'destinations'], 'el mensaje lleva algo más: ' + JSON.stringify(m[0]));
    assert.equal(m[0].destinations[0].to, '573001112233');
    assert.equal(m[0].content.text, MSJ[0].texto);
    assert.equal(JSON.stringify(p[0].body).includes('deliveryTimeWindow'), false);
    assert.deepEqual(p[0].body.options, { schedule: { bulkId: r.bulk_id }, includeSmsCountInResponse: true });
    assert.equal(sql("select canal || '|' || celular || '|' || nombre || '|' || monto || '|' || (peticion_id = " + r.peticion_id + ")::text from public.envios_mensajes"),
      'sms|3001112233|Cliente De Mentira|120000|true');
  });

  test('y el de voz también: sin ventana, por su ruta', () => {
    limpiar();
    const r = enviar('voz', MSJ);
    assert.equal(r.ok, true, JSON.stringify(r));
    const p = peticiones();
    assert.equal(p[0].url, 'proveedor.invalid/tts/3/advanced');
    assert.equal(p[0].body.messages[0].options, undefined);
    assert.equal(JSON.stringify(p[0].body).includes('deliveryTimeWindow'), false);
    assert.equal(p[0].body.messages[0].language, 'es');
  });

  test('lo demás sigue: la clave, el canal, la lista vacía, el tope de 500 y la llave del proveedor', () => {
    limpiar();
    assert.deepEqual(enviar('sms', MSJ, 'otra-clave-cualquiera-999'), { ok: false, motivo: 'clave' });
    sql('delete from public.intentos_fallidos');
    assert.equal(enviar('fax', MSJ).motivo, 'canal desconocido');
    assert.equal(enviar('sms', []).motivo, 'sin mensajes');
    assert.equal(enviar('sms', Array.from({ length: 501 }, () => MSJ[0])).motivo, 'demasiados');
    sql("update public.config_privada set valor = '' where clave = 'x-no-existe'; delete from public.config_privada where clave = 'infobip_llave'");
    assert.equal(enviar('sms', MSJ).motivo, 'sin llave');
    sql("insert into public.config_privada (clave, valor) values ('infobip_llave', 'llave-de-mentira')");
    assert.equal(peticiones().length, 0, 'un rechazo llegó al proveedor');
    assert.equal(sql('select count(*) from public.envios_mensajes'), '0');
  });

  test('correrlo otra vez no cambia nada, y lo dice', () => {
    const antes = huella();
    const r = aplicar();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /ya no mira el horario; no se toca/);
    assert.equal(huella(), antes);
    tabla(r).forEach(l => assert.match(l, /\|t$/, l));
  });

  test('el equipo conserva su horario: asesor_enviar sigue preguntando la ventana, y la ventana sigue ahí', () => {
    const c = sql("select coalesce(string_agg(prosrc, ' '), '') from pg_proc where pronamespace = 'public'::regnamespace and proname = 'asesor_enviar'");
    assert.ok(c.length > 500, 'en esta base no quedó asesor_enviar: la prueba no estaría mirando nada');
    assert.match(c, /ventana := public\.ventana_de_cobro\(\);/);
    assert.match(c, /deliveryTimeWindow/);
    assert.equal(sql("select (public.ventana_de_cobro()->>'ok')"), 'false');
  });

  test('instalada por el editor del panel (con CR LF): la parcha igual', () => {
    comoEstaba();
    sql("do $$ declare d text; begin d := replace(replace(pg_get_functiondef(to_regprocedure('" + FIRMA + "')), E'\\r', ''), E'\\n', E'\\r\\n'); execute d; end $$;");
    assert.equal(sql("select (position(E'\\r' in prosrc) > 0)::text from pg_proc where oid = to_regprocedure('" + FIRMA + "')"), 'true', 'la función no quedó con CR LF');
    limpiar();
    assert.equal(enviar('sms', MSJ).motivo, 'fuera de horario');
    const r = aplicar();
    assert.equal(r.status, 0, r.stderr);
    tabla(r).forEach(l => assert.match(l, /\|t$/, l));
    assert.equal(enviar('sms', MSJ).ok, true);
    assert.equal(JSON.stringify(peticiones()).includes('deliveryTimeWindow'), false);
  });

  test('una función que NO es la que conoce: no cambia nada, y lo dice', () => {
    /* La misma de la casa, con la reja escrita de otro modo. El parche no casa: tiene que dejarla como está. */
    const rara = ORIGINAL.replace("if (ventana->>'ok')::boolean is not true then", "if not coalesce((ventana->>'ok')::boolean, false) then");
    assert.notEqual(rara, ORIGINAL);
    sql(rara);
    const antes = huella();
    const r = aplicar();
    assert.notEqual(r.status, 0, 'corrió como si nada: ' + r.stdout);
    assert.match(r.stderr, /NO se cambio nada/);
    assert.match(r.stderr, /queda la palabra «ventana»/);
    assert.equal(huella(), antes, 'la función quedó a medio parchar');
    limpiar();
    assert.equal(enviar('sms', MSJ).motivo, 'fuera de horario');
  });

  test('y si la ventana por mensaje está escrita de otro modo, no quita solo la reja', () => {
    /* La reja es la que el archivo conoce; el trozo que le pega la ventana horaria a cada mensaje,
       no: otros nombres y las horas fijas. Quitar solo la reja dejaría una función que acepta el
       mensaje del domingo y un proveedor que lo guarda hasta el lunes: un «Enviado» que no llegó.
       Tiene que negarse entera, y decir qué quedó. */
    const FIN = '    msgs := msgs2;\n  end;';
    const k = ORIGINAL.indexOf('  declare\n    dias    jsonb'), f = ORIGINAL.indexOf(FIN, k);
    assert.ok(k > 0 && f > k, 'la función de la casa ya no trae la ventana por mensaje donde esta prueba la busca');
    sql(ORIGINAL.slice(0, k) +
      "  declare\n    conhora jsonb := '[]'::jsonb;\n    mm jsonb;\n  begin\n" +
      '    for mm in select * from jsonb_array_elements(msgs)\n    loop\n' +
      "      conhora := conhora || jsonb_build_array(mm || jsonb_build_object('options', jsonb_build_object('deliveryTimeWindow',\n" +
      "        jsonb_build_object('days', jsonb_build_array('MONDAY'), 'from', jsonb_build_object('hour', 12, 'minute', 0),\n" +
      "                           'to', jsonb_build_object('hour', 23, 'minute', 59)))));\n" +
      '    end loop;\n    msgs := conhora;\n  end;' + ORIGINAL.slice(f + FIN.length));
    const antes = huella();
    const r = aplicar();
    assert.notEqual(r.status, 0, 'corrió como si nada: ' + r.stdout);
    assert.match(r.stderr, /NO se cambio nada/);
    assert.match(r.stderr, /queda deliveryTimeWindow/);
    assert.equal(huella(), antes, 'quedó a medio parchar: sin la reja y con la ventana pegada a cada mensaje');
    limpiar();
    assert.equal(enviar('sms', MSJ).motivo, 'fuera de horario');
  });

  test('la tabla de comprobaciones mira de verdad: con la función como estaba, dice «f» donde toca', () => {
    /* Esa tabla es lo que lee quien corre el archivo en el panel de la nube. Si dijera «t» sin
       mirar, un parche que no entró pasaría por bueno. */
    const i = SQL.lastIndexOf('\nwith f as (');
    assert.ok(i > 0, 'el archivo ya no termina en su tabla de comprobaciones');
    comoEstaba();
    const filas = sql(SQL.slice(i)).split(/\r?\n/).filter(l => /^\d+\|/.test(l));
    assert.deepEqual(filas.map(l => l.split('|')[0] + l.slice(l.lastIndexOf('|') + 1)),
      ['1t', '2f', '3f', '4f', '5t', '6t', '7t', '8t', '9t'], filas.join('\n'));
  });

  test('y si alguien ya le quitó solo la reja, tampoco la deja a medias', () => {
    /* Sin la reja pero con la ventana por mensaje: el segundo trozo se quita, y sale. */
    const i = ORIGINAL.indexOf('  -- LA VENTANA, ANTES QUE NADA'), j = ORIGINAL.indexOf('end if;', i) + 'end if;'.length;
    sql(ORIGINAL.slice(0, i) + "ventana := jsonb_build_object('utc_desde', 12, 'utc_hasta', 23);" + ORIGINAL.slice(j));
    const antes = huella();
    const r = aplicar();
    /* Queda «ventana := jsonb_build_object(…)», que este archivo no conoce: se niega entera. */
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /NO se cambio nada/);
    assert.equal(huella(), antes);
    /* Se deja como la casa la tiene, parchada, para quien corra después. */
    comoEstaba();
    assert.equal(aplicar().status, 0);
    limpiar();
    assert.equal(enviar('sms', MSJ).ok, true);
  });
});
