'use strict';
/* ============================================================================
 * NADIE VE LO DE OTRO, EN TODA LA BASE — 24-dic-2026
 *
 *   TG_PG_BIN="C:\Program Files\PostgreSQL\17\bin" node --test pruebas/nadie-ve-lo-de-otro-postgres.test.js
 *
 * Las otras pruebas miran función por función. Esta no conoce ninguna: le pregunta
 * a la base qué puede llamar cada llave y cada sesión, y las llama TODAS con los
 * datos de una clienta inventada (sonda-de-permisos.sql). Una función nueva que
 * conteste lo de otro cae aquí sin que nadie se acuerde de escribirle su prueba.
 *
 * Lo que se exige:
 *   · un cliente, una cuenta sin ficha, el asesor y el gerente de OTRO equipo, quien
 *     abrió una cuenta con el número de un asesor, un correo cualquiera y una sesión
 *     anónima no leen ni cambian nada de ella;
 *   · la llave pública sin la clave de Joan, tampoco, y solo contesta lo que es de una
 *     pantalla del público;
 *   · a las tablas no se entra directo;
 *   · y la dueña, su asesor y Joan sí ven lo suyo: si no, la sonda estaría ciega.
 * Sin TG_PG_BIN se salta.
 * ==========================================================================*/
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { levantar, CLAVE, SIN_BASE } = require('./pg-entero.js');

const COMPROBAR = 'base/comprobar_20261224_una_fila_una_persona.sql';
const MALA = 'una clave que no es la buena';

describe('nadie ve lo de otro, en toda la base', { skip: SIN_BASE }, () => {
  let B;
  before(() => { B = levantar(24580, 20); B.archivo('pruebas/sonda-de-permisos.sql'); });
  after(() => { if (B) B.apagar(); });

  const lit = v => v === null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'";
  const sondar = (rol, claims, clave, propio) => JSON.parse(B.sql('select prueba.sondar(' + [lit(rol), lit(JSON.stringify(Object.assign({ role: rol }, claims))) + '::jsonb', lit(clave), lit(propio || '')].join(', ') + ')'));
  const UID = '00000000-0000-4000-8000-00000000';
  const cuenta = (cel, uid) => ({ sub: UID + (uid || cel.slice(-4)), session_id: UID + (uid || cel.slice(-4)), email: '57' + cel + '@tugarantia.net' });
  const sesion = (cel, uid) => sondar('authenticated', cuenta(cel, uid), MALA, cel);
  const nada = (hallado, quien) => assert.deepEqual(hallado.filter(x => x.que !== 'contesta').map(x => x.funcion + ' ' + x.que + ': ' + x.detalle), [], quien + ' alcanzó lo de ella');
  const cuales = (hallado, que) => hallado.filter(x => x.que === que).map(x => x.funcion);
  const vio = (hallado, esperadas) => assert.deepEqual(esperadas.filter(f => !cuales(hallado, 'lee').includes(f)), [], 'la sonda no vio lo que su dueño sí puede ver');

  test('todas las migraciones corren, una tras otra', () => {
    assert.deepEqual(B.noCorrieron, {});
    assert.ok(B.migraciones.length >= 85, 'solo ' + B.migraciones.length);
  });

  test('otro cliente no lee ni cambia nada de ella', () => nada(sesion('3990009002'), 'otro cliente'));
  test('una cuenta sin ficha, tampoco', () => nada(sesion('3990009008'), 'una cuenta sin ficha'));
  test('un asesor de otro equipo, tampoco', () => nada(sesion('3990009003'), 'un asesor ajeno'));
  test('el gerente de otro equipo, tampoco', () => nada(sesion('3990009004'), 'un gerente ajeno'));
  test('quien abrió una cuenta con el número de su asesor no es su asesor', () => nada(sesion('3990009005', '9996'), 'un impostor'));
  test('ni un correo cualquiera, ni una sesión anónima', () => {
    nada(sondar('authenticated', { sub: '00000000-0000-4000-8000-000000009998', email: 'cualquiera@ejemplo.com' }, MALA), 'un correo cualquiera');
    nada(sondar('authenticated', { sub: '00000000-0000-4000-8000-000000009997', is_anonymous: true }, MALA), 'una sesión anónima');
  });

  test('con la llave pública y sin la clave de Joan no contesta sino lo de las pantallas del público', () => {
    [MALA, '', null].forEach(clave => {
      const h = sondar('anon', {}, clave);
      nada(h, 'la llave pública');
      const publicas = ['codigo_de_invitar_vale', 'pedir_ayuda_clave', 'registrar_abierto', 'registrar_abierto_app', 'registro_vivo_borrar', 'registro_vivo_publicar',
        'pedir_codigo_clave', 'revisar_codigo_clave', 'clave_con_codigo'];
      assert.deepEqual(cuales(h, 'contesta').filter(f => !publicas.includes(f)), [], 'contestó sin la clave');
    });
  });

  test('la dueña, su asesor y Joan sí ven lo suyo: la sonda no está ciega', () => {
    vio(sesion('3990009001'), ['mi_cuenta', 'chat_leer_sesion', 'chat_foto_sesion_ver', 'mi_solicitud_platachat', 'extracto_mia', 'pension_mia', 'mi_codigo_de_invitar']);
    vio(sesion('3990009005'), ['mi_cartera', 'mi_cartera_info', 'ficha_de_mi_base', 'gestiones_de', 'contactos_de', 'agenda_mia', 'equipo_chat_leer', 'equipo_foto_ver', 'registro_vivo_mirar']);
    vio(sondar('authenticated', { sub: '00000000-0000-4000-8000-000000009999', email: 'joan-de-mentira@ejemplo.com' }, MALA),
      ['panel_traer', 'panel_solicitudes', 'panel_chat_conversaciones', 'panel_chat_de', 'panel_chat_foto_panel', 'panel_equipo_foto_panel', 'panel_painita_cartera', 'panel_painita_ficha', 'panel_painita_foto']);
    const conClave = sondar('anon', {}, CLAVE);
    vio(conClave, ['archivos_de_registro', 'chat_de', 'extracto_archivo', 'pension_archivo', 'painita_ficha', 'registro_vivo_joan', 'tumipay_panel', 'vinculos_listar']);
    assert.ok(cuales(conClave, 'lee').length >= 28, 'con la clave buena solo vio ' + cuales(conClave, 'lee').length);
    assert.ok(cuales(conClave, 'cambia').includes('olvidar_socio'), 'la sonda no vio un cambio que sí hubo');
  });

  /* base/20261224b: las mismas 24 horas de la puerta del CRM, contadas por la nube. */
  test('lo del equipo contesta solo con la sesión abierta y de menos de 24 horas; lo de los clientes no se entera', () => {
    const A = '3990009005', yo = UID + '9005';
    const pide = (fn, cambios) => B.sql("select set_config('request.jwt.claims', (" + lit(JSON.stringify(Object.assign({ role: 'authenticated' }, cuenta(A), cambios))) +
      "::jsonb || jsonb_build_object('iat', extract(epoch from now())::bigint))::text, false); set role authenticated; select public." + fn + '()').split(/\r?\n/).pop();
    const equipo = cambios => { try { return JSON.parse(pide('mi_cartera', cambios)).ok; } catch (e) { return /JWT expired/.test(e.message) ? 'se cerró' : e.message; } };
    const hace = t => B.sql("update auth.sessions set created_at = now() - interval '" + t + "' where id = '" + yo + "'");
    assert.equal(equipo(), true);
    hace('24 hours 5 minutes'); assert.equal(equipo(), true, 'la nube no puede cerrar antes que la puerta del CRM');
    hace('24 hours 16 minutes'); assert.equal(equipo(), 'se cerró', 'un permiso recién renovado no alarga la sesión');
    assert.notEqual(pide('mi_cuenta'), '', 'con esa misma cuenta, lo suyo de cliente sigue contestando');
    hace('1 hour'); assert.equal(equipo(), true);
    [{ session_id: undefined }, { session_id: '' }, { session_id: 'no-es-una-sesion' }, { session_id: UID + '9001' }].forEach(c => assert.equal(equipo(c), 'se cerró', JSON.stringify(c)));
    B.sql("delete from auth.sessions where id = '" + yo + "'");
    assert.equal(equipo(), 'se cerró', '«Salir ahora» cierra en el acto');
    B.sql("insert into auth.sessions (id, user_id) values ('" + yo + "', '" + yo + "')");
    assert.equal(equipo(), true);
    assert.deepEqual(B.archivo('base/20261224b_la_sesion_del_equipo_vence.sql').map(f => f[0] + f[2]), ['1t', '2t', '3t', '4t', '5t'], 'se puede correr otra vez');
  });

  test('una función que contesta la ficha que le pidan, sin mirar quién pide, cae en la sonda', () => {
    B.sql("create function public.prueba_abierta(p_cedula text) returns jsonb language sql security definer set search_path = public as $f$ select datos from public.socios_historial where cedula = p_cedula $f$; " +
      'revoke all on function public.prueba_abierta(text) from public, anon; grant execute on function public.prueba_abierta(text) to authenticated');
    try { assert.deepEqual(cuales(sesion('3990009002'), 'lee'), ['prueba_abierta']); }
    finally { B.sql('drop function public.prueba_abierta(text)'); }
    nada(sesion('3990009002'), 'otro cliente');
  });

  test('a las tablas no se entra directo: ni con la llave pública, ni con una sesión', () => {
    const abiertas = B.sql("select string_agg(r || ' ' || c.oid::regclass, ', ') from pg_class c, unnest(array['anon', 'authenticated']) r " +
      "where c.relnamespace in ('public'::regnamespace, 'painita'::regnamespace) and ((c.relkind in ('r', 'p', 'v', 'm') and has_table_privilege(r, c.oid, 'select, insert, update, delete, truncate')) " +
      "or (c.relkind = 'S' and has_sequence_privilege(r, c.oid, 'usage, select, update')))");
    assert.equal(abiertas, '');
    assert.equal(B.sql("select has_schema_privilege('anon', 'painita', 'usage') or has_schema_privilege('authenticated', 'painita', 'usage')"), 'f');
    ['select * from public.socios_historial', 'select * from public.config_privada', 'select * from painita.clientes', "update public.solicitudes set estado = 'aceptada'"].forEach(q =>
      ['anon', 'authenticated'].forEach(rol => assert.throws(() => B.sql('begin; set local role ' + rol + '; ' + q + '; rollback'), /permission denied/, rol + ': ' + q)));
  });

  test('la comprobación que corre Joan está en verde, y se pone en rojo si alguien abre una puerta', () => {
    const texto = fs.readFileSync(path.join(__dirname, '..', COMPROBAR), 'utf8');
    const con = antes => B.sql('begin; ' + antes + ';\n' + texto + '\n; rollback').split(/\r?\n/).filter(l => /^\d\|/.test(l)).map(l => l.split('|')).map(f => f[0] + f[2]);
    assert.deepEqual(con('select 1'), ['1t', '2t', '3t', '4t', '5t', '6t']);
    const rojo = (que, antes) => assert.deepEqual(con(antes).filter(x => /f$/.test(x)), que, antes);
    rojo(['2f'], 'create table public.prueba_sin_reja (a int)');
    rojo(['3f'], 'create policy prueba on public.registros for select to anon using (true)');
    rojo(['3f'], 'create policy prueba on public.registros for select using (true)');
    rojo(['4f'], 'create function public.prueba_suelta() returns int language sql security definer as $f$ select 1 $f$; revoke all on function public.prueba_suelta() from public, anon');
    rojo(['5f'], 'create function public.prueba_sin_clave(p_celular text) returns int language sql as $f$ select 1 $f$; grant execute on function public.prueba_sin_clave(text) to anon');
    rojo(['5f'], 'create function public.prueba_que_no_mira(p_clave text) returns int language sql as $f$ select 1 $f$; grant execute on function public.prueba_que_no_mira(text) to anon');
  });
});
