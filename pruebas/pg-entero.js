'use strict';
/* ============================================================================
 * UN POSTGRESQL DE TIRAR CON TODAS LAS MIGRACIONES — 24-dic-2026
 *
 * levantar(desde, cuantos) arranca una base vacía en un puerto de ese rango
 * (pg-de-prueba.js), le pone el andamio de Supabase —el mismo de
 * una-puerta-postgres y painita-postgres, leído de ahí— y corre base/supabase.sql
 * y todas las migraciones, en orden y cada una en su transacción, con UN solo
 * psql. Devuelve cómo preguntarle. Sin ventanas.
 *
 *   sql(consulta)            texto, como postgres
 *   comoCuenta(cel, expr)    el JSON que le contesta la app a esa cuenta, con el
 *                            permiso de una sesión (authenticated), no el de postgres
 *   comoPublico(expr)        lo mismo con la llave pública (anon)
 *   archivo(ruta)            corre un .sql entero en una transacción; sus filas
 *   noCorrieron              las migraciones que no corrieron, con su error
 *   apagar()
 *
 * SIN_ESTRENAR son las que la base de verdad no tiene puestas (24-dic-2026): lo que
 * traen no se ha estrenado. Una migración nueva no puede contar con ellas, y con todas
 * puestas eso no se ve: levantar(…, { sin: SIN_ESTRENAR }).
 * ==========================================================================*/
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { arrancarEnUnPuerto } = require('./pg-de-prueba.js');

const BIN = process.env.TG_PG_BIN || '';
const RAIZ = path.join(__dirname, '..');
const CLAVE = 'clave-de-prueba-larga-123';
const SIN_ESTRENAR = ['20260915_ficha_y_calendario.sql', '20260916_contrapropuesta_a_cuotas.sql', '20260917_ruleta.sql', '20261113c_los_extractos.sql',
  '20261124_plataformas_del_extracto.sql', '20261125_solicitudes_en_el_celular.sql', '20261125b_el_chat_con_tu_sesion.sql'];
const exe = n => path.join(BIN, process.platform === 'win32' ? n + '.exe' : n);
const trozo = (f, re) => fs.readFileSync(path.join(__dirname, f), 'utf8').match(re)[1];

function levantar(desde, cuantos, op) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pg-e-'));
  const mudo = { stdio: 'ignore', windowsHide: true };
  execFileSync(exe('initdb'), ['-D', path.join(dir, 'datos'), '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], mudo);
  const puerto = arrancarEnUnPuerto(desde, cuantos, p => execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-o', '-p ' + p + ' -c listen_addresses=localhost',
    '-l', path.join(dir, 'pg.log'), '-w', 'start'], mudo), path.join(dir, 'pg.log'));
  /* La consulta va por la entrada y no como argumento: en Windows los argumentos llegan en otra
     codificación, y «María» no entraba a la base. */
  const psql = (args, db, entrada) => {
    const r = spawnSync(exe('psql'), ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', db || 'tg', '-At', '-q'].concat(args),
      { encoding: 'utf8', input: entrada || '', env: Object.assign({}, process.env, { PGCLIENTENCODING: 'UTF8' }), windowsHide: true, maxBuffer: 1 << 28 });
    if (r.error) throw r.error;
    return r;
  };
  const sql = (consulta, db) => {
    const r = psql(['-v', 'ON_ERROR_STOP=1', '-f', '-'], db, consulta + ';\n');
    if (r.status !== 0) throw new Error(r.stderr.trim());
    return r.stdout.trim();
  };
  const apagar = () => {
    try { execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-m', 'fast', 'stop'], mudo); } catch (e) { /* ya estaba apagada */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  };
  try {
    sql("create database tg template template0 encoding 'UTF8' locale_provider icu icu_locale 'es-CO' locale 'C'", 'postgres');
    const sin = (op && op.sin) || [];
    const migs = fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /^\d{8}.*\.sql$/.test(f) && !sin.includes(f)).sort();
    /* Dos renglones que aquí no se pueden correr: pg_net solo existe en Supabase, y 20260922p le quita permisos a una
       función que ella misma acaba de borrar. En la base de verdad se corrió sin él; aquí, su copia también. */
    const copia = f => {
      const a = path.join(dir, f);
      fs.writeFileSync(a, fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8').replace(/^\s*create extension if not exists pg_net[^;]*;/im, '')
        .replace(f.startsWith('20260922p') ? /^revoke all on function public\.asesor_retirar\(text\) +from [^;]*;/m : /$^/, ''));
      return a.replace(/\\/g, '/');
    };
    const una = f => "begin;\n\\i '" + copia(f) + "'\ncommit;\n";
    fs.writeFileSync(path.join(dir, 'todo.sql'), '\\set ON_ERROR_STOP off\n\\o ' + (process.platform === 'win32' ? 'NUL' : '/dev/null') + '\n' +
      trozo('una-puerta-postgres.test.js', /const STUB = `([\s\S]*?)`;/) + '\n' + trozo('painita-postgres.test.js', /const DEPOSITO = `([\s\S]*?)`;/) + '\n' +
      'alter table auth.users add column if not exists banned_until timestamptz;\nalter table auth.users add column if not exists email_confirmed_at timestamptz;\n' +
      'alter table auth.sessions add column if not exists created_at timestamptz default now();\n' +
      una('supabase.sql') + "update public.config_privada set valor = '" + CLAVE + "' where clave = 'clave_sync';\n" + migs.map(una).join(''));
    const r = psql(['-f', path.join(dir, 'todo.sql')]);
    const errores = {};
    r.stderr.split(/\r?\n/).forEach(l => { const m = /([\w.-]+\.sql):\d+: ERROR: +(.*)$/.exec(l); if (m && !errores[m[1]]) errores[m[1]] = m[2]; });
    const conSesion = (rol, claims, expr) => {
      const s = sql("begin; set local role " + rol + "; select set_config('request.jwt.claims', '" + JSON.stringify(claims).replace(/'/g, "''") + "', true); select (" + expr + ")::text; commit");
      return JSON.parse(s.split(/\r?\n/).pop());
    };
    return {
      puerto, sql, apagar, noCorrieron: errores, migraciones: migs,
      comoCuenta: (cel, expr) => {
        const u = sql("select id from auth.users where email = '57" + cel + "@tugarantia.net'");
        return conSesion('authenticated', { sub: u || undefined, role: 'authenticated', email: '57' + cel + '@tugarantia.net' }, expr);
      },
      comoPublico: expr => conSesion('anon', { role: 'anon' }, expr),
      archivo: ruta => {
        const x = psql(['-v', 'ON_ERROR_STOP=1', '-1', '-f', path.join(RAIZ, ruta)]);
        if (x.status !== 0) throw new Error(x.stderr.trim());
        return x.stdout.trim().split(/\r?\n/).filter(l => l.includes('|')).map(l => l.split('|'));
      }
    };
  } catch (e) { apagar(); throw e; }
}

module.exports = { levantar, CLAVE, SIN_ESTRENAR, SIN_BASE: !BIN && 'sin TG_PG_BIN no hay PostgreSQL a mano' };
