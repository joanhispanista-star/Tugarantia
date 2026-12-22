'use strict';
/* ============================================================================
 * LA BASE COMPLETA, EN MEMORIA Y SIN ABRIR VENTANAS — 22-dic-2026
 *
 * Es PostgreSQL de verdad (PGlite: el mismo programa, compilado para correr
 * dentro de Node) con TODAS las migraciones de base/ en orden. Existe porque el
 * PostgreSQL de TG_PG_BIN abre consolas negras en el PC de Joan mientras él
 * trabaja, y por eso esas pruebas casi nunca se corrían de día. Esta arranca en
 * unos 8 segundos y no se ve.
 *
 *   TG_PGLITE="C:/…/node_modules/@electric-sql/pglite" node --test pruebas/clave-por-sms-base.test.js
 *
 * Sin TG_PGLITE se salta, como las otras sin TG_PG_BIN: el proyecto no tiene
 * node_modules y así se queda.
 *
 * LO QUE NO PUEDE: dos conexiones a la vez (es una sola). Lo que dependa de que
 * dos personas entren al mismo tiempo hay que probarlo con TG_PG_BIN.
 * ==========================================================================*/
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const RAIZ = path.join(__dirname, '..');
const PGLITE = process.env.TG_PGLITE || '';
const CLAVE = 'clave-de-prueba-larga-123';

/** Levanta la base. `sin`: los archivos de base/ que la prueba quiere correr por su cuenta. */
async function abrirBase({ sin = [] } = {}) {
  const traer = f => import(pathToFileURL(path.join(PGLITE, 'dist', f)).href);
  const { PGlite } = await traer('index.js');
  const { pgcrypto } = await traer('contrib/pgcrypto.js');
  const db = await PGlite.create({ extensions: { pgcrypto } });
  const stub = fs.readFileSync(path.join(__dirname, 'una-puerta-postgres.test.js'), 'utf8').match(/const STUB = `([\s\S]*?)`;/)[1];
  await db.exec(stub);
  await db.exec(`do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;
    grant usage on schema public to service_role;
    alter default privileges in schema public grant execute on functions to service_role;
    alter table auth.users add column if not exists banned_until timestamptz;
    alter table auth.users add column if not exists email_confirmed_at timestamptz;`);
  const correr = async f => {
    const t = fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8').replace(/^\s*create extension if not exists pg_net[^;]*;/im, '');
    try { const r = await db.exec('begin;\n' + t + '\ncommit;'); await db.exec('reset role'); return { ok: true, tablas: r }; }
    catch (e) { await db.exec('rollback; reset role'); return { ok: false, error: e.message }; }
  };
  const lista = ['supabase.sql'].concat(fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /^\d{8}.*\.sql$/.test(f) && !sin.includes(f)).sort());
  for (const f of lista) {
    await correr(f);   // las que dependen de Supabase de verdad fallan solas
    if (f === 'supabase.sql') await db.query("update public.config_privada set valor = $1 where clave = 'clave_sync'", [CLAVE]);
  }
  /** Como la llama la página: con el permiso de cada quien, no con el del dueño de la base. */
  const como = async (rol, q, datos) => {
    await db.exec('set role ' + rol);
    try { return (await db.query('select ' + q + ' as r', datos)).rows[0].r; } finally { await db.exec('reset role'); }
  };
  const filas = async (q, datos) => (await db.query(q, datos)).rows;
  return { db, correr, como, filas, uno: async (q, datos) => Object.values((await filas(q, datos))[0] || {})[0], cerrar: () => db.close() };
}

module.exports = { abrirBase, PGLITE, CLAVE, SALTAR: !PGLITE && 'sin TG_PGLITE no hay base en memoria' };
