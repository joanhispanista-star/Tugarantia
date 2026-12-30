/* ============================================================================
 * TUMIPAY, EN LA BASE — 16 de diciembre de 2026
 *
 *   TG_PG_BIN="C:\Program Files\PostgreSQL\17\bin" node --test pruebas/tumipay-postgres.test.js
 *
 * base/20261216_tumipay.sql en un PostgreSQL con TODAS las migraciones de base/
 * en orden, corrido DOS veces, y llamando lo que llaman la app del cliente, la
 * función del servidor y el CRM de Joan. Cada quien con SU rol: así se miden los
 * permisos de verdad.
 *
 * Lo que tiene que aguantar, porque es plata:
 *   · con llaves de prueba, un cliente de verdad no ve el botón;
 *   · nadie más que la función puede dar un pago por hecho ni abrir un envío;
 *   · un pago aprobado no se devuelve, y cuenta la hora en que se pagó;
 *   · un crédito no puede tener dos envíos vivos, ni pidiéndolos a la vez;
 *   · el PIN de envíos aguanta cinco intentos; los topes, por envío y por día;
 *   · dos computadores no anotan el mismo pago;
 *   · el cliente nunca ve lo que cobra TumiPay.
 *
 * Al final, DE PUNTA A PUNTA: la función del servidor de verdad
 * (supabase/functions/tumipay/nucleo.mjs) contra esta base y un TumiPay de
 * mentira. Es la que ve si un nombre de parámetro no casa entre las dos. Y la
 * última, LA VUELTA ENTERA, con las dos pantallas de verdad encima: crm.html
 * presta y sube la cuenta, socio.html la muestra y la paga, crm.html lo anota,
 * y la app lo sabe.
 *
 * Sin TG_PG_BIN se salta (la parte que lee el archivo corre siempre). Los
 * celulares, nombres y documentos son de mentira.
 * ==========================================================================*/
'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync, spawn } = require('node:child_process');
const { arrancarEnUnPuerto } = require('./pg-de-prueba.js');
const { tumipayDeMentira, USUARIO, CLAVE_API, TOKEN } = require('./tumipay-de-mentira.js');
const { abrirPanel } = require('./banco-panel.js');
const { abrirSocio } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');

const BIN = process.env.TG_PG_BIN || '';
const RAIZ = path.join(__dirname, '..');
const exe = n => path.join(BIN, process.platform === 'win32' ? n + '.exe' : n);
const STUB = fs.readFileSync(path.join(__dirname, 'una-puerta-postgres.test.js'), 'utf8')
  .match(/const STUB = `([\s\S]*?)`;/)[1];
const NOMBRE = '20261216_tumipay.sql';
const COMPROBAR = 'comprobar_20261216_tumipay.sql';
const SQL = fs.readFileSync(path.join(RAIZ, 'base', NOMBRE), 'utf8');
const CLAVE = 'clave-de-prueba-larga-123';
const PIN = '482913';
const ANA = '3001216301', BETO = '3001216302', SUELTA = '3001216303', GER = '3001216399', LAB = '399' + '1216300';

describe('el archivo de la migración', () => {
  const codigo = SQL.replace(/--[^\n]*/g, '');
  test('no reescribe ninguna función que ya viva, ni toca cuentas de acceso', () => {
    const nombres = [...codigo.matchAll(/create or replace function public\.(\w+)/g)].map(m => m[1]);
    assert.ok(nombres.length >= 20, 'salieron ' + nombres.length);
    nombres.forEach(n => assert.match(n, /^(tumipay_\w+|pagos_de_mi_cuenta|pago_iniciar|pago_de_mi_cuenta)$/, 'reescribe ' + n));
    const otras = fs.readdirSync(path.join(RAIZ, 'base')).filter(f => f.endsWith('.sql') && f !== NOMBRE && f !== COMPROBAR)
      .map(f => fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8')).join('\n');
    nombres.forEach(n => assert.equal(otras.includes('function public.' + n + '('), false, n + ' ya existía en otro archivo'));
    assert.equal(/(insert\s+into|update|delete\s+from)\s+auth\./i.test(codigo), false);
  });
  test('el repositorio es público: ni tarifas, ni llaves, ni el número de laboratorio', () => {
    assert.equal(/tarifa|comisi[oó]n|\b1[.,]19\b|\biva\b/i.test(SQL), false, 'habla de tarifas');
    assert.equal(/Token-Top|Basic |api-empresas/i.test(SQL), false, 'nombra las llaves o la dirección de TumiPay');
    assert.equal(/\b399\d{7}\b/.test(SQL), false, 'lleva un celular de laboratorio entero');
  });
  test('toda función con permisos de dueño fija su search_path', () => {
    const trozos = codigo.split(/create or replace function /).slice(1);
    trozos.forEach(t => assert.match(t.split('$$')[0], /set search_path = public/, t.slice(0, 60)));
  });
});

describe('TumiPay en un PostgreSQL de verdad', { skip: !BIN && 'sin TG_PG_BIN no hay PostgreSQL a mano' }, () => {
  let dir, puerto, n = 0;
  const argumentos = f => ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', 'tg', '-At', '-v', 'ON_ERROR_STOP=1', '-f', f];
  const entorno = Object.assign({}, process.env, { PGCLIENTENCODING: 'UTF8' });
  const aArchivo = consulta => { const f = path.join(dir, 'q' + (++n) + '.sql'); fs.writeFileSync(f, consulta, 'utf8'); return f; };
  const sql = (consulta, db) => execFileSync(exe('psql'),
    ['-h', 'localhost', '-p', String(puerto), '-U', 'postgres', '-d', db || 'tg', '-At', '-v', 'ON_ERROR_STOP=1', '-f', aArchivo(consulta)],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: entorno, maxBuffer: 64 * 1024 * 1024 }).trim();
  const archivo = (f, una) => spawnSync(exe('psql'), argumentos(f).slice(0, -2).concat(una ? ['-1'] : []).concat(['-f', f]),
    { encoding: 'utf8', env: entorno });
  const lit = s => s === null ? 'null' : "'" + String(s).replace(/'/g, "''") + "'";
  const comoTexto = (rol, cel, q) =>
    (cel ? "select set_config('request.jwt.claims', '{\"sub\":\"' || md5('cuenta-" + cel + "')::uuid || '\",\"email\":\"57" + cel +
      "@tugarantia.net\",\"role\":\"authenticated\",\"iat\":' || (floor(extract(epoch from now())) + 5) || '}', false);"
      : "select set_config('request.jwt.claims', '', false);") + ' set role ' + rol + '; select (' + q + ')::text;';
  const comoRol = (rol, cel, q) => spawnSync(exe('psql'), argumentos(aArchivo(comoTexto(rol, cel, q))), { encoding: 'utf8', env: entorno });
  const json = (rol, cel, q) => {
    const r = comoRol(rol, cel, q);
    assert.equal(r.status, 0, 'la llamada falló (' + q.slice(0, 90) + '): ' + r.stderr);
    return JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  };
  const cliente = (cel, q) => json('authenticated', cel, 'public.' + q);
  const servidor = q => json('service_role', null, 'public.' + q);
  const joan = q => json('anon', null, 'public.' + q);
  const ajustar = c => sql("update public.config_privada set valor = (valor::jsonb || '" + JSON.stringify(c) + "'::jsonb)::text where clave = 'tumipay'");
  const limpiar = () => sql("truncate public.movimientos_tumipay, public.avisos_tumipay restart identity; delete from public.intentos_fallidos;" +
    " delete from public.config_privada where clave = 'tumipay_pin'; alter sequence public.freno_clave restart");
  const iniciar = (cel, o) => cliente(cel, 'pago_iniciar(' + [lit(o.credito || 'CR-0001'), o.monto, lit(o.medio || 'BREB'), lit(o.que || 'cuota'),
    o.cuota === undefined ? 'null' : o.cuota, o.correo === undefined ? 'null' : lit(o.correo)].join(', ') + ')');
  const anotar = (ref, c) => servidor('tumipay_anotar(' + lit(ref) + ', ' + lit(JSON.stringify(c)) + '::jsonb)');
  const aviso = (c, firma) => servidor('tumipay_guardar_aviso(' + lit(JSON.stringify(c)) + '::jsonb, ' + (firma !== false) + ')');
  const soltarLosPagados = () => sql("delete from public.intentos_fallidos; update public.movimientos_tumipay set anotado_en = now(), anotado_como = 'aparte' where estado = 'aprobado' and tipo = 'cobro' and anotado_en is null");
  const fila = ref => JSON.parse(sql('select to_jsonb(m) from public.movimientos_tumipay m where referencia = ' + lit(ref)));
  const historial = (cedula, cel, datos) => sql("insert into public.socios_historial (cedula, celular, tel4, nombre, datos, auth_vinculada_en, auth_celular) values (" +
    [lit(cedula), lit(cel), lit(cel.slice(-4)), lit('Cliente De Mentira'), lit(JSON.stringify(datos)) + '::jsonb', 'now()', lit(cel)].join(', ') +
    ") on conflict (cedula) do update set datos = excluded.datos, actualizado_en = now()");
  const CREDITOS = [
    { codigo: 'CR-0001', pagado: false, total_hoy: 120000, saldo_plan: null, saldar_hoy: null },
    { codigo: 'CR-0002', pagado: false, total_hoy: 180000, saldo_plan: 600000, saldar_hoy: 480000 },
    { codigo: 'CR-0003', pagado: true, total_hoy: 0 },
    { codigo: 'CR-0004', pagado: false, total_hoy: 12000 },
    { codigo: 'CR-0005', pagado: false, total_hoy: 1900000, saldo_plan: 5000000 },
    { codigo: 'CR-0007', pagado: true, total_hoy: 120000, saldar_hoy: 120000 }];      // pagado, con cifras viejas al lado
  const ENVIO = { credito_id: 'P1', credito: 'CR-0009', monto: 300000, nombre: 'Ana De Mentira', documento: '52.000.111', tipo_doc: 'CC',
    celular: ANA, correo: 'ana@ejemplo.com', destino: { medio: 'breb', llave: '@anita123' } };
  const abrir = (cambios, pin, amb) => servidor('tumipay_envio_abrir(' + lit(CLAVE) + ', ' + lit(pin === undefined ? PIN : pin) + ', ' + lit(amb || 'real') + ', ' +
    lit(JSON.stringify(Object.assign({}, ENVIO, cambios || {}))) + '::jsonb)');

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-pg-tumipay-'));
    execFileSync(exe('initdb'), ['-D', path.join(dir, 'datos'), '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' });
    puerto = arrancarEnUnPuerto(31000, 380, p => execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-o', '-p ' + p + ' -c listen_addresses=localhost -c shared_buffers=32MB',
      '-l', path.join(dir, 'pg.log'), '-w', 'start'], { stdio: 'ignore' }), path.join(dir, 'pg.log'));
    sql("create database tg template template0 encoding 'UTF8' locale_provider icu icu_locale 'es-CO' locale 'C'", 'postgres');
    fs.writeFileSync(path.join(dir, 'stub.sql'), STUB);
    archivo(path.join(dir, 'stub.sql'));
    sql(`do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end $$;
         grant usage on schema public to service_role;
         alter default privileges in schema public grant execute on functions to service_role;
         alter table auth.users add column if not exists banned_until timestamptz;
         alter table auth.users add column if not exists email_confirmed_at timestamptz;`);
    ['supabase.sql'].concat(fs.readdirSync(path.join(RAIZ, 'base')).filter(f => /^\d{8}.*\.sql$/.test(f) && f !== NOMBRE).sort()).forEach(f => {
      const t = fs.readFileSync(path.join(RAIZ, 'base', f), 'utf8').replace(/^\s*create extension if not exists pg_net[^;]*;/im, '');
      const copia = path.join(dir, f); fs.writeFileSync(copia, t);
      archivo(copia, true);   // las que dependen de Supabase de verdad fallan solas
      if (f === 'supabase.sql') sql("update public.config_privada set valor = '" + CLAVE + "' where clave = 'clave_sync'");
    });
    /* El archivo de hoy, DOS veces: la tabla de comprobaciones sale entera y en true las dos. */
    [1, 2].forEach(i => {
      const r = archivo(path.join(RAIZ, 'base', NOMBRE), true);
      assert.equal(r.status, 0, 'la migración no corrió limpia la vez ' + i + ': ' + r.stderr);
      const comp = r.stdout.trim().split(/\r?\n/).filter(l => /^\d+\|.*\|[tf]?$/.test(l));
      assert.equal(comp.length, 10, 'la tabla de comprobaciones no salió entera: ' + r.stdout);
      comp.forEach(l => assert.match(l, /\|t$/, 'una comprobación salió en false: ' + l));
    });
    const c = archivo(path.join(RAIZ, 'base', COMPROBAR));
    assert.equal(c.status, 0, c.stderr);
    const comp = c.stdout.trim().split(/\r?\n/).filter(l => /^\d+\|/.test(l));
    assert.equal(comp.length, 7, c.stdout);
    comp.forEach(l => assert.match(l, /\|t\|/, 'comprobar dice false: ' + l));

    sql("select public.equipo_publicar('" + CLAVE + "', '[{\"celular\":\"" + GER + "\",\"nombre\":\"GERENTE DE MENTIRA\",\"rol\":\"gerente\"}]'::jsonb, '[]'::jsonb, '[]'::jsonb)");
    historial('52000111', ANA, { creditos: CREDITOS });
    historial('79000222', BETO, { creditos: CREDITOS });
    historial('10000399', LAB, { creditos: CREDITOS });
    sql("insert into public.registros (codigo, cedula, nombre, telefono, datos) values " +
      [[ANA, '52000111', 'ana@ejemplo.com', 'Cédula de ciudadanía'], [LAB, '10000399', 'lab@ejemplo.com', 'Cédula de extranjería']]
        .map(x => "('', '" + x[1] + "', 'De Mentira', '" + x[0] + "', '" + JSON.stringify({ documento: x[1], correo: x[2], tipo_doc: x[3] }) + "'::jsonb)").join(', '));
  });
  after(() => {
    try { execFileSync(exe('pg_ctl'), ['-D', path.join(dir, 'datos'), '-m', 'fast', 'stop'], { stdio: 'ignore' }); } catch (e) { /* nada */ }
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  });

  describe('quién ve el botón', () => {
    test('recién puesto, nadie: ni el de laboratorio; y no se abre ningún cobro', () => {
      [ANA, LAB].forEach(c => {
        const p = cliente(c, 'pagos_de_mi_cuenta()');
        assert.equal(p.ok, true); assert.equal(p.encendido, false, c);
        assert.equal(iniciar(c, { monto: 120000 }).motivo, 'apagado');
      });
      assert.equal(sql('select count(*) from public.movimientos_tumipay'), '0');
    });
    test('con llaves de prueba, «todos» no se puede encender; y aunque estuviera escrito, un cliente de verdad no lo ve', () => {
      assert.equal(joan("tumipay_configurar('" + CLAVE + "', '{\"quien\":\"todos\"}'::jsonb)").motivo, 'en_pruebas');
      ajustar({ quien: 'todos', ambiente: 'pruebas' });
      assert.equal(cliente(ANA, 'pagos_de_mi_cuenta()').encendido, false, 'un cliente real vio el botón de prueba');
      assert.equal(iniciar(ANA, { monto: 120000 }).motivo, 'apagado');
      const lab = cliente(LAB, 'pagos_de_mi_cuenta()');
      assert.equal(lab.encendido, true); assert.equal(lab.pruebas, true);
    });
    test('en real, «prueba» es solo el de laboratorio y «todos» son todos', () => {
      ajustar({ quien: 'prueba', ambiente: 'real' });
      assert.equal(cliente(ANA, 'pagos_de_mi_cuenta()').encendido, false);
      assert.equal(cliente(LAB, 'pagos_de_mi_cuenta()').encendido, true);
      assert.equal(joan("tumipay_configurar('" + CLAVE + "', '{\"quien\":\"todos\"}'::jsonb)").ok, true);
      assert.equal(cliente(ANA, 'pagos_de_mi_cuenta()').encendido, true);
      assert.equal(cliente(ANA, 'pagos_de_mi_cuenta()').pruebas, false);
    });
    test('cambiar de ambiente apaga el botón: pasar a real no se lo enciende solo a los clientes', () => {
      ajustar({ quien: 'todos', ambiente: 'real' });
      servidor("tumipay_decir_ambiente('real')");
      assert.equal(cliente(ANA, 'pagos_de_mi_cuenta()').encendido, true, 'decir el mismo ambiente no apaga nada');
      servidor("tumipay_decir_ambiente('pruebas')");
      assert.equal(cliente(LAB, 'pagos_de_mi_cuenta()').encendido, false);
      servidor("tumipay_decir_ambiente('real')");
      assert.equal(cliente(ANA, 'pagos_de_mi_cuenta()').encendido, false);
      assert.equal(servidor("tumipay_decir_ambiente('otro')").ok, false);
    });
    test('un celular sin ficha juntada no paga', () => {
      ajustar({ quien: 'todos', ambiente: 'real' });
      assert.equal(cliente(SUELTA, 'pagos_de_mi_cuenta()').motivo, 'sin_vincular');
      assert.equal(iniciar(SUELTA, { monto: 120000 }).motivo, 'sin_vincular');
    });
  });

  describe('quién puede llamar qué', () => {
    const CLIENTE = ['pagos_de_mi_cuenta()', "pago_iniciar('CR-0001', 120000, 'BREB', 'cuota')", "pago_de_mi_cuenta('x')"];
    const SERVIDOR = ["tumipay_decir_ambiente('real')", "tumipay_anotar('x', '{\"estado\":\"aprobado\"}'::jsonb)", "tumipay_guardar_aviso('{}'::jsonb, true)",
      "tumipay_por_revisar('real', 5)", "tumipay_importar('real', '[]'::jsonb)", "tumipay_envio_abrir('" + CLAVE + "', '" + PIN + "', 'real', '{}'::jsonb)", "tumipay_clave('" + CLAVE + "')"];
    const JOAN = ["tumipay_panel('" + CLAVE + "', 30)", "tumipay_tomar('" + CLAVE + "', 1, 'x')", "tumipay_marcar('" + CLAVE + "', 1, 'CR-0001', 'joan')",
      "tumipay_configurar('" + CLAVE + "', '{}'::jsonb)", "tumipay_poner_pin('" + CLAVE + "', '482913')"];
    const negado = (rol, cel, q) => {
      const r = comoRol(rol, cel, 'public.' + q);
      assert.notEqual(r.status, 0, rol + ' ' + (cel || '') + ' pudo llamar ' + q);
      assert.match(r.stderr, /permission denied/i, q);
    };
    test('sin sesión no se llama lo del cliente', () => CLIENTE.forEach(q => negado('anon', null, q)));
    test('lo que confirma pagos y abre envíos no lo llama ni la llave pública, ni un cliente, ni el gerente, aunque tengan la clave', () =>
      SERVIDOR.forEach(q => { negado('anon', null, q); negado('authenticated', ANA, q); negado('authenticated', GER, q); }));
    test('lo de Joan no lo llama la sesión de nadie', () =>
      JOAN.forEach(q => { negado('authenticated', ANA, q); negado('authenticated', GER, q); }));
    test('las tablas no las lee ni las escribe nadie de frente', () => {
      ['anon', 'authenticated'].forEach(rol => ['movimientos_tumipay', 'avisos_tumipay'].forEach(t => {
        const r = comoRol(rol, rol === 'anon' ? null : ANA, '(select count(*) from public.' + t + ')');
        assert.match(r.stderr, /permission denied/i, rol + ' leyó ' + t);
      }));
    });
    test('sin la clave buena, lo de Joan contesta «clave» y no dice nada más', () => {
      ["tumipay_panel('otra-clave-larga-9', 30)", "tumipay_tomar('otra-clave-larga-9', 1, 'x')", "tumipay_marcar('otra-clave-larga-9', 1, 'a', 'joan')",
        "tumipay_configurar('otra-clave-larga-9', '{\"quien\":\"todos\"}'::jsonb)", "tumipay_poner_pin('otra-clave-larga-9', '482913')"].forEach(q =>
        assert.deepEqual(joan(q), { ok: false, motivo: 'clave' }, q));
      sql('alter sequence public.freno_clave restart');
    });
  });

  describe('abrir un cobro', () => {
    before(() => { limpiar(); ajustar({ quien: 'todos', ambiente: 'real', apagados: [] }); });
    const ok = (o, cel) => { sql('delete from public.intentos_fallidos'); return iniciar(cel || ANA, o); };
    test('lo que no se puede: crédito ajeno, pagado o inventado; montos fuera de lugar; medios que no están', () => {
      assert.equal(ok({ monto: 120000, credito: 'CR-0003' }).motivo, 'credito', 'ya estaba pagado');
      assert.equal(ok({ monto: 120000, credito: 'CR-0007' }).motivo, 'credito', 'pagado es pagado, diga lo que diga la cifra');
      assert.equal(ok({ monto: 120000, credito: 'CR-9999' }).motivo, 'credito');
      assert.equal(ok({ monto: 19999 }).motivo, 'minimo');
      assert.equal(ok({ monto: 0 }).motivo, 'minimo');
      assert.equal(ok({ monto: -50000 }).motivo, 'minimo');
      assert.equal(ok({ monto: 'null' }).motivo, 'minimo');
      assert.equal(ok({ monto: 240001 }).motivo, 'de_mas');
      assert.equal(ok({ monto: 2000001, credito: 'CR-0005' }).motivo, 'maximo');
      assert.equal(ok({ monto: 120000, medio: 'NEQUI_PUSH' }).motivo, 'medio');
      assert.equal(ok({ monto: 120000, que: 'regalo' }).motivo, 'datos');
      assert.equal(ok({ monto: 11999, credito: 'CR-0004' }).motivo, 'minimo', 'debiendo 12.000, menos que eso no');
      assert.equal(sql('select count(*) from public.movimientos_tumipay'), '0', 'quedó una fila de algo que no se podía');
    });
    test('quien debe menos de 20.000 puede pagarlo todo', () => {
      const r = ok({ monto: 12000, credito: 'CR-0004', que: 'todo' });
      assert.equal(r.ok, true); assert.equal(r.para_tumipay.monto, 12000);
    });
    test('y quien ya abonó casi toda la cuota puede pagar lo que le falta, aunque deba más del crédito', () => {
      const c = (cuanto, que) => ok({ monto: cuanto, credito: 'CR-0006', que });
      historial('52000111', ANA, { creditos: CREDITOS.concat({ codigo: 'CR-0006', pagado: false, total_hoy: 8000, saldo_plan: 300000 }) });
      assert.equal(c(7999, 'cuota').motivo, 'minimo');
      assert.equal(c(8000, 'abono').motivo, 'minimo', 'un abono suelto sí es desde 20.000');
      assert.equal(ok({ monto: 8000, credito: 'CR-0006', medio: 'EFECTY' }).motivo, 'minimo_efecty', 'Efecty no recibe menos de 10.000');
      assert.equal(c(8000, 'cuota').ok, true);
      historial('52000111', ANA, { creditos: CREDITOS });
    });
    test('a cuotas el techo es lo que falta del plan, no la cuota', () => {
      assert.equal(ok({ monto: 600000, credito: 'CR-0002', que: 'todo' }).ok, true);
    });
    test('lo que viaja a TumiPay sale de su ficha y de su registro, no del teléfono', () => {
      const r = ok({ monto: 120000, cuota: 2 });
      assert.equal(r.ok, true);
      assert.match(r.para_tumipay.referencia, /^TGC-\d{6}-[0-9A-F]{12}$/);
      assert.deepEqual([r.para_tumipay.documento, r.para_tumipay.tipo_doc, r.para_tumipay.celular, r.para_tumipay.correo, r.para_tumipay.nombre],
        ['52000111', 'CC', ANA, 'ana@ejemplo.com', 'Cliente De Mentira']);
      assert.equal(r.ambiente, 'real');
      assert.equal(r.minutos, 15, 'la llave Bre-B vale 15 minutos');
      assert.equal(ok({ monto: 120000 }, LAB).para_tumipay.tipo_doc, 'CE', 'cédula de extranjería');
    });
    test('ni la llave ni el código valen más allá de hoy: mañana el valor puede ser otro', () => {
      for (const medio of ['BREB', 'PSE', 'EFECTY', 'CARD']) {
        const v = Date.parse(ok({ monto: 120000, medio }).movimiento.vence_en);
        const hoyAcaba = 1000 * Number(sql("select floor(extract(epoch from (((now() at time zone 'America/Bogota')::date + 1)::timestamp at time zone 'America/Bogota')))"));
        assert.ok(v > Date.now() + 13 * 60e3, medio + ': vence antes de que alcance a pagar');
        assert.ok(v < Math.max(hoyAcaba, Date.now() + 16 * 60e3), medio + ': vale hasta ' + new Date(v).toISOString());
      }
    });
    test('sin correo en el registro lo pide; si escribe uno malo, no pasa; con uno bueno, sí, y la próxima vez no lo pide', () => {
      assert.equal(cliente(BETO, 'pagos_de_mi_cuenta()').pide_correo, true);
      assert.equal(ok({ monto: 120000 }, BETO).motivo, 'correo');
      assert.equal(ok({ monto: 120000, correo: 'beto@' }, BETO).motivo, 'correo');
      assert.equal(ok({ monto: 120000, correo: ' Beto@Ejemplo.com ' }, BETO).para_tumipay.correo, 'beto@ejemplo.com');
      assert.equal(cliente(BETO, 'pagos_de_mi_cuenta()').pide_correo, false);
    });
    test('un medio apagado por Joan no aparece ni se acepta; y no los puede apagar todos', () => {
      joan("tumipay_configurar('" + CLAVE + "', '{\"apagados\":[\"CARD\",\"OTRO\"]}'::jsonb)");
      assert.deepEqual(cliente(ANA, 'pagos_de_mi_cuenta()').medios, [{ hasta: null, orden: ['BREB', 'PSE', 'EFECTY'] }]);
      assert.equal(ok({ monto: 120000, medio: 'CARD' }).motivo, 'medio');
      assert.equal(joan("tumipay_configurar('" + CLAVE + "', '{\"apagados\":[\"CARD\",\"BREB\",\"PSE\",\"EFECTY\"]}'::jsonb)").motivo, 'sin_medios');
      joan("tumipay_configurar('" + CLAVE + "', '{\"apagados\":[]}'::jsonb)");
    });
    test('el orden por tramos de monto llega tal cual se puso, sin una sola tarifa', () => {
      ajustar({ orden: [{ hasta: 50000, orden: ['PSE', 'BREB'] }, { orden: ['BREB', 'PSE', 'EFECTY', 'CARD'] }] });
      assert.deepEqual(cliente(ANA, 'pagos_de_mi_cuenta()').medios,
        [{ hasta: 50000, orden: ['PSE', 'BREB'] }, { hasta: null, orden: ['BREB', 'PSE', 'EFECTY', 'CARD'] }]);
      ajustar({ orden: [{ orden: ['BREB', 'PSE', 'EFECTY', 'CARD'] }] });
    });
    test('el freno: doce cobros abiertos en quince minutos, y ya', () => {
      sql('delete from public.intentos_fallidos');
      const r = []; for (let i = 0; i < 13; i++) r.push(iniciar(ANA, { monto: 60000 + i, que: 'abono' }));
      assert.equal(r.slice(0, 12).every(x => x.ok), true, JSON.stringify(r.find(x => !x.ok)));
      assert.equal(r[12].motivo, 'freno');
      sql('delete from public.intentos_fallidos');
    });
  });

  describe('la misma llave otra vez, y no pagar dos veces', () => {
    before(() => { limpiar(); ajustar({ quien: 'todos', ambiente: 'real', apagados: [] }); historial('52000111', ANA, { creditos: CREDITOS }); });
    let ref;
    test('si ya pidió una llave por ese valor y sigue viva, se le devuelve esa; por otro valor, otra', () => {
      ref = iniciar(ANA, { monto: 120000 }).movimiento.referencia;
      anotar(ref, { estado: 'pendiente', ticket: 'T1', instrucciones: { llave: '@TUMI1' } });
      const r = iniciar(ANA, { monto: 120000 });
      assert.equal(r.ya, true); assert.equal(r.movimiento.referencia, ref); assert.deepEqual(r.movimiento.instrucciones, { llave: '@TUMI1' });
      assert.equal(iniciar(ANA, { monto: 50000, que: 'abono' }).ya, false);
      assert.equal(iniciar(ANA, { monto: 120000, medio: 'PSE' }).ya, false, 'otro medio es otro cobro');
    });
    test('vencida, se le da una nueva', () => {
      sql("update public.movimientos_tumipay set vence_en = now() + interval '1 minute' where referencia = " + lit(ref));
      assert.equal(iniciar(ANA, { monto: 120000 }).ya, false);
    });
    test('ya pagó la cuota y su cuenta no lo muestra todavía: no se le cobra otra vez, con ningún valor', () => {
      anotar(ref, { estado: 'aprobado', monto: 120000 });
      sql('delete from public.intentos_fallidos');
      const r = iniciar(ANA, { monto: 120000 });
      assert.equal(r.motivo, 'ya_pago'); assert.equal(r.movimiento.referencia, ref);
      assert.equal(iniciar(ANA, { monto: 50000, que: 'abono' }).motivo, 'ya_pago');
      assert.equal(iniciar(ANA, { monto: 180000, credito: 'CR-0002' }).ok, true, 'otro crédito sí puede pagarse');
    });
    test('anotado en el CRM, sigue frenado hasta que su cuenta traiga esa referencia; con un paquete viejo que llega después, también', () => {
      joan("tumipay_marcar('" + CLAVE + "', " + fila(ref).id + ", 'CR-0001', 'solo')");
      historial('52000111', ANA, { creditos: CREDITOS });          // el paquete viejo, subido DESPUÉS de anotar
      assert.equal(iniciar(ANA, { monto: 120000 }).motivo, 'ya_pago');
      const antes = cliente(ANA, 'pagos_de_mi_cuenta()').movimientos.find(m => m.referencia === ref);
      assert.equal(antes.en_tu_cuenta, false);
      historial('52000111', ANA, { creditos: CREDITOS, tumipay: [ref] });
      assert.equal(cliente(ANA, 'pagos_de_mi_cuenta()').movimientos.find(m => m.referencia === ref).en_tu_cuenta, true);
      sql('delete from public.intentos_fallidos');
      assert.equal(iniciar(ANA, { monto: 120000 }).ok, true);
    });
    test('si Joan lo dejó aparte, deja de frenar; y a los tres días, en cualquier caso', () => {
      const otra = iniciar(ANA, { monto: 119000 }).movimiento.referencia;
      anotar(otra, { estado: 'aprobado', monto: 119000 });
      sql('delete from public.intentos_fallidos');
      assert.equal(iniciar(ANA, { monto: 120000 }).motivo, 'ya_pago');
      joan("tumipay_marcar('" + CLAVE + "', " + fila(otra).id + ", null, 'aparte')");
      assert.equal(iniciar(ANA, { monto: 120000 }).ok, true);
      joan("tumipay_marcar('" + CLAVE + "', " + fila(otra).id + ", null, null)");
      assert.equal(iniciar(ANA, { monto: 120000 }).motivo, 'ya_pago');
      sql("update public.movimientos_tumipay set pagado_en = now() - interval '73 hours' where referencia = " + lit(otra));
      assert.equal(iniciar(ANA, { monto: 120000 }).ok, true);
    });
    test('un abono sin anotar también frena: lo que la app muestra todavía no lo descuenta, y pagaría de más', () => {
      limpiar(); historial('52000111', ANA, { creditos: CREDITOS });
      const ab = iniciar(ANA, { monto: 30000, que: 'abono' }).movimiento.referencia;
      anotar(ab, { estado: 'aprobado', monto: 30000 });
      assert.equal(iniciar(ANA, { monto: 120000 }).motivo, 'ya_pago');
      historial('52000111', ANA, { creditos: [Object.assign({}, CREDITOS[0], { total_hoy: 90000 })], tumipay: [ab] });
      joan("tumipay_marcar('" + CLAVE + "', " + fila(ab).id + ", 'CR-0001', 'solo')");
      assert.equal(iniciar(ANA, { monto: 90000 }).ok, true, 'anotado y en su cuenta: paga lo que falta');
      historial('52000111', ANA, { creditos: CREDITOS });
    });
  });

  describe('lo que contesta TumiPay', () => {
    before(() => { limpiar(); ajustar({ quien: 'todos', ambiente: 'real', apagados: [] }); historial('52000111', ANA, { creditos: CREDITOS }); });
    const nuevo = monto => { soltarLosPagados(); return iniciar(ANA, { monto, que: 'abono' }).movimiento.referencia; };
    test('aprobado no se devuelve: ni un «pendiente» atrasado ni un «rechazado» borran un pago', () => {
      const r = nuevo(70001);
      anotar(r, { estado: 'aprobado', monto: 70001, ticket: 'A1' });
      ['pendiente', 'rechazado', 'vencido', 'error', 'cualquier cosa'].forEach(e => assert.equal(anotar(r, { estado: e }).movimiento.estado, 'aprobado', e));
      assert.equal(fila(r).monto_confirmado, 70001);
    });
    test('lo que terminó mal no vuelve a «pendiente», pero una llave vencida que sí se pagó queda aprobada', () => {
      const r = nuevo(70002);
      anotar(r, { estado: 'vencido' });
      assert.equal(anotar(r, { estado: 'pendiente' }).movimiento.estado, 'vencido');
      assert.equal(anotar(r, { estado: 'aprobado', monto: 70002 }).movimiento.estado, 'aprobado');
    });
    test('cuenta la hora del aviso firmado, no la hora en que se preguntó', () => {
      const r = nuevo(70003);
      aviso({ top_status: 'APPROVED', top_ticket: 'H1', top_reference: r, top_amount: 70003 });
      sql("update public.avisos_tumipay set recibido_en = now() - interval '5 hours' where referencia = " + lit(r));
      anotar(r, { estado: 'aprobado', monto: 70003 });
      const horas = Number(sql('select round(extract(epoch from now() - pagado_en) / 3600) from public.movimientos_tumipay where referencia = ' + lit(r)));
      assert.equal(horas, 5);
    });
    test('sin aviso, nunca después de que la llave venciera; y el aviso sin firma no pone la hora', () => {
      const r = nuevo(70004);
      sql("update public.movimientos_tumipay set vence_en = now() - interval '2 hours' where referencia = " + lit(r));
      aviso({ top_status: 'APPROVED', top_ticket: 'F1', top_reference: r }, false);
      sql("update public.avisos_tumipay set recibido_en = now() - interval '9 hours' where referencia = " + lit(r));
      anotar(r, { estado: 'aprobado', monto: 70004 });
      assert.equal(sql('select pagado_en = vence_en from public.movimientos_tumipay where referencia = ' + lit(r)), 't');
    });
    test('entró otro valor: se guarda lo que entró y se avisa', () => {
      const r = nuevo(70005);
      const m = anotar(r, { estado: 'aprobado', monto: 65000 }).movimiento;
      assert.equal(m.monto_confirmado, 65000); assert.match(m.ojo, /70005.*65000/);
      const visto = cliente(ANA, 'pagos_de_mi_cuenta()').movimientos.find(x => x.referencia === r);
      assert.equal(visto.monto, 65000); assert.equal(visto.pedido, 70005, 'así la app puede decir que faltó');
      assert.ok(Math.abs(Date.parse(visto.ahora) - Date.now()) < 60000, 'la hora del servidor viaja con el pago');
    });
    test('el cliente ve en qué va lo suyo, nunca lo de otro, y nunca lo que cobra TumiPay', () => {
      const r = nuevo(70006);
      anotar(r, { estado: 'aprobado', monto: 70006, monto_final: 68000, detalle: 'cosas de adentro' });
      const m = cliente(ANA, 'pago_de_mi_cuenta(' + lit(r) + ')');
      assert.equal(m.movimiento.estado, 'aprobado');
      assert.deepEqual(Object.keys(m.movimiento).sort(), ['ahora', 'creado_en', 'credito', 'cuota', 'en_tu_cuenta', 'estado', 'instrucciones', 'medio', 'monto', 'pagado_en', 'pedido', 'que', 'referencia', 'vence_en']);
      assert.equal(/68000|adentro/.test(JSON.stringify(m) + JSON.stringify(cliente(ANA, 'pagos_de_mi_cuenta()'))), false);
      assert.equal(cliente(BETO, 'pago_de_mi_cuenta(' + lit(r) + ')').motivo, 'no_esta');
    });
    test('toca preguntar de nuevo como mucho cada 15 segundos', () => {
      const r = nuevo(70007);
      anotar(r, { estado: 'pendiente', ticket: 'Q1', revisado: true });
      assert.equal(cliente(ANA, 'pago_de_mi_cuenta(' + lit(r) + ')').revisar, false);
      sql("update public.movimientos_tumipay set revisado_en = now() - interval '16 seconds' where referencia = " + lit(r));
      assert.equal(cliente(ANA, 'pago_de_mi_cuenta(' + lit(r) + ')').revisar, true);
    });
  });

  describe('los avisos que llegan de internet', () => {
    let ref;
    before(() => { limpiar(); ref = iniciar(ANA, { monto: 80000, que: 'abono' }).movimiento.referencia; });
    const cuantos = () => Number(sql('select count(*) from public.avisos_tumipay'));
    test('sin firma y de nadie conocido, no se guarda', () => {
      assert.deepEqual(aviso({ top_status: 'APPROVED', top_ticket: 'X', top_reference: 'de-otro' }, false), { ok: true, guardado: false, conocido: false });
      assert.equal(cuantos(), 0);
    });
    test('firmado se guarda completo; repetido, suma una vez y no otra fila', () => {
      const c = { top_status: 'APPROVED', top_ticket: 'T9', top_reference: ref, top_amount: 80000, top_user: { nombre: 'x' } };
      const r = aviso(c); aviso(c); aviso(c);
      assert.equal(r.conocido, true); assert.equal(r.referencia, ref); assert.equal(r.revisar, true);
      assert.equal(cuantos(), 1);
      assert.equal(sql('select veces from public.avisos_tumipay'), '3');
      assert.equal(sql("select cuerpo -> 'top_user' ->> 'nombre' from public.avisos_tumipay"), 'x');
    });
    test('guardar un aviso que dice «aprobado» no aprueba nada', () => assert.equal(fila(ref).estado, 'creado'));
    test('sin firma de una referencia conocida: cinco, y no más', () => {
      for (let i = 0; i < 9; i++) aviso({ top_status: 'APPROVED', top_ticket: 'FALSO' + i, top_reference: ref }, false);
      assert.equal(cuantos(), 6);
    });
    test('de un pago ya aprobado, un aviso no manda a preguntar otra vez', () => {
      anotar(ref, { estado: 'aprobado', monto: 80000 });
      assert.equal(aviso({ top_status: 'REJECTED', top_ticket: 'T9', top_reference: ref }).revisar, false);
      assert.equal(fila(ref).estado, 'aprobado');
    });
  });

  describe('traer la lista de TumiPay', () => {
    before(() => { limpiar(); ajustar({ quien: 'todos', ambiente: 'real', apagados: [], desde: '2026-12-16T00:00:00Z' }); });
    const traer = (items, amb) => servidor('tumipay_importar(' + lit(amb || 'real') + ', ' + lit(JSON.stringify(items)) + '::jsonb)');
    const item = o => Object.assign({ referencia: 'ENLACE-1', ticket: 'K1', tipo: 'cobro', estado: 'aprobado', monto: 90000, monto_final: 88000, medio: 'PSE',
      nombre: 'Ana De Mentira', documento: '52.000.111', tipo_doc: 'CC', creado: '2026-12-16T15:00:00Z' }, o || {});
    test('a lo nuestro le completa lo que cobró; y si ya estaba pagado allá, queda aprobado', () => {
      soltarLosPagados(); const r = iniciar(ANA, { monto: 81000, que: 'abono' }).movimiento.referencia;
      anotar(r, { estado: 'pendiente', ticket: 'N1' });
      assert.deepEqual(traer([item({ referencia: r, ticket: 'N1', monto: 81000, monto_final: 79500 })]), { ok: true, nuevos: 0, puestos: 1 });
      const f = fila(r);
      assert.deepEqual([f.estado, f.monto_confirmado, f.monto_final, f.origen], ['aprobado', 81000, 79500, 'app']);
    });
    test('un enlace hecho en la página de TumiPay entra una vez, con la cédula para buscar al cliente, y pide el ojo de Joan', () => {
      assert.equal(traer([item()]).nuevos, 1); assert.equal(traer([item()]).nuevos, 0);
      const f = fila('ENLACE-1');
      assert.deepEqual([f.origen, f.documento, f.llave, f.anotado_en, f.estado], ['hub', '52000111', '52000111', null, 'aprobado']);
      assert.match(f.ojo, /por fuera de la app/);
    });
    test('lo de antes de conectar ya lo anotó Joan a mano: se ve, no se vuelve a anotar', () => {
      traer([item({ referencia: 'VIEJO', ticket: 'K2', creado: '2026-12-10T15:00:00Z' })]);
      const f = fila('VIEJO');
      assert.equal(f.anotado_como, 'antes');
      assert.ok(f.anotado_en, 'sin fecha de anotado, el CRM lo vuelve a anotar');
    });
    test('lo pendiente o rechazado de afuera no entra, y lo de pruebas no toca lo real', () => {
      traer([item({ referencia: 'PEND', ticket: 'K3', estado: 'pendiente' }), item({ referencia: 'RECH', ticket: 'K4', estado: 'rechazado' })]);
      assert.equal(sql("select count(*) from public.movimientos_tumipay where referencia in ('PEND', 'RECH')"), '0');
      soltarLosPagados(); const r = iniciar(ANA, { monto: 82000, que: 'abono' }).movimiento.referencia;
      traer([item({ referencia: r, ticket: 'K5', monto: 82000 })], 'pruebas');
      assert.equal(fila(r).estado, 'creado', 'una lista de pruebas aprobó un cobro real');
    });
    test('con basura no se cae', () => {
      assert.equal(traer([{}, { referencia: '', ticket: 'x' }, { referencia: 'a', ticket: 'b', tipo: 'otro', monto: 5 }, item({ referencia: 'CERO', ticket: 'z', monto: 0 })]).nuevos, 0);
      assert.equal(servidor("tumipay_importar('real', '{}'::jsonb)").ok, false);
    });
  });

  describe('el envío de la plata', () => {
    before(() => { limpiar(); ajustar({ quien: 'todos', ambiente: 'real', tope_envio: 3000000, tope_dia: 10000000 }); });
    const poner = (nuevo, viejo) => joan('tumipay_poner_pin(' + [lit(CLAVE), lit(nuevo), viejo === undefined ? 'null' : lit(viejo)].join(', ') + ')');
    test('sin PIN creado no sale nada; y el PIN no puede ser corto ni fácil', () => {
      assert.equal(abrir().motivo, 'pin_sin_poner');
      assert.equal(poner('1234').motivo, 'corto'); assert.equal(poner('abcdef').motivo, 'corto');
      assert.equal(poner('777777').motivo, 'facil'); assert.equal(poner('123456').motivo, 'facil');
      assert.equal(poner(PIN).ok, true);
      assert.equal(/482913/.test(sql("select valor from public.config_privada where clave = 'tumipay_pin'")), false, 'el PIN quedó escrito en claro');
    });
    test('para cambiarlo hace falta el de antes', () => {
      assert.equal(poner('591827').motivo, 'pin'); assert.equal(poner('591827', '000001').motivo, 'pin');
      assert.equal(poner('591827', PIN).ok, true); assert.equal(poner(PIN, '591827').ok, true);
    });
    test('sin la clave buena, ni con el PIN', () => {
      assert.equal(servidor('tumipay_envio_abrir(' + lit('otra-clave-larga-9') + ', ' + lit(PIN) + ", 'real', '{}'::jsonb)").motivo, 'clave');
      sql('alter sequence public.freno_clave restart');
    });
    test('cada dato que falta se dice por su nombre, y no queda ninguna fila', () => {
      [[{ credito_id: '' }, 'el crédito'], [{ monto: 0 }, 'el monto'], [{ monto: 300000.5 }, 'el monto'], [{ monto: 'mucho' }, 'el monto'], [{ documento: '' }, 'la cédula'],
        [{ nombre: ' ' }, 'el nombre'], [{ celular: '300' }, 'el celular'], [{ correo: '' }, 'el correo'], [{ destino: {} }, 'la cuenta a la que se consigna'],
        [{ destino: { medio: 'nequi', numero: '123' } }, 'la cuenta a la que se consigna'], [{ destino: { medio: 'banco', numero: '123456789' } }, 'la cuenta a la que se consigna']]
        .forEach(([c, falta]) => { const r = abrir(c); assert.equal(r.motivo, 'datos', JSON.stringify(c)); assert.equal(r.falta, falta); });
      assert.equal(sql('select count(*) from public.movimientos_tumipay'), '0');
    });
    test('los topes: por envío, y por día sumando lo que ya salió', () => {
      assert.equal(abrir({ monto: 3000001 }).motivo, 'tope_envio');
      ['T1', 'T2', 'T3'].forEach(id => assert.equal(abrir({ credito_id: id, monto: 3000000 }).ok, true));
      const r = abrir({ credito_id: 'T4', monto: 1000001 });
      assert.deepEqual([r.motivo, r.van, r.tope], ['tope_dia', 9000000, 10000000]);
      assert.equal(abrir({ credito_id: 'T4', monto: 1000000 }).ok, true);
      sql("update public.movimientos_tumipay set creado_en = now() - interval '25 hours'");
      assert.equal(abrir({ credito_id: 'T5', monto: 3000000 }).ok, true, 'al otro día vuelve a empezar');
      sql('truncate public.movimientos_tumipay');
    });
    test('el CRM no puede subir los topes', () => {
      joan("tumipay_configurar('" + CLAVE + "', '{\"tope_envio\":99000000,\"tope_dia\":99000000,\"ambiente\":\"pruebas\"}'::jsonb)");
      const a = joan("tumipay_panel('" + CLAVE + "', 5)").ajustes;
      assert.deepEqual([a.tope_envio, a.tope_dia, a.ambiente], [3000000, 10000000, 'real']);
    });
    test('el mismo crédito otra vez devuelve el envío que ya está, no abre otro', () => {
      const a = abrir(); assert.equal(a.ya, false); assert.match(a.movimiento.referencia, /^TGD-\d{6}-[0-9A-F]{12}$/);
      assert.deepEqual([a.movimiento.documento, a.movimiento.medio, a.movimiento.destino], ['52000111', 'BREB', { llave: '@anita123', medio: 'breb' }]);
      const b = abrir({ monto: 500000 }); assert.equal(b.ya, true); assert.equal(b.movimiento.referencia, a.movimiento.referencia); assert.equal(b.movimiento.monto, 300000);
    });
    test('rechazado, se puede volver a enviar (con otra referencia); aprobado, nunca más', () => {
      const a = abrir().movimiento.referencia;
      anotar(a, { estado: 'rechazado', detalle: 'La cuenta no existe' });
      const b = abrir(); assert.equal(b.ya, false); assert.notEqual(b.movimiento.referencia, a);
      anotar(b.movimiento.referencia, { estado: 'aprobado', monto: 300000 });
      const c = abrir(); assert.equal(c.ya, true); assert.equal(c.movimiento.estado, 'aprobado');
      assert.equal(sql("select count(*) from public.movimientos_tumipay where credito_id = 'P1' and estado in ('creado', 'pendiente', 'aprobado')"), '1');
    });
    test('ni escribiendo en la tabla caben dos envíos vivos del mismo crédito', () => {
      const r = spawnSync(exe('psql'), argumentos(aArchivo("insert into public.movimientos_tumipay (tipo, ambiente, origen, referencia, credito_id, monto) values ('desembolso', 'real', 'crm', 'COLADO', 'P1', 1000)")), { encoding: 'utf8', env: entorno });
      assert.match(r.stderr, /movimientos_tumipay_un_envio_real/);
    });
    test('pedidos a la vez desde cinco lados: sale uno solo', async () => {
      const q = comoTexto('service_role', null, 'public.tumipay_envio_abrir(' + lit(CLAVE) + ', ' + lit(PIN) + ", 'real', " + lit(JSON.stringify(Object.assign({}, ENVIO, { credito_id: 'JUNTOS' }))) + '::jsonb)');
      const rs = await Promise.all([1, 2, 3, 4, 5].map(() => new Promise((si, no) => {
        const p = spawn(exe('psql'), argumentos(aArchivo(q)), { env: entorno }); let s = '', e = '';
        p.stdout.on('data', d => { s += d; }); p.stderr.on('data', d => { e += d; });
        p.on('close', c => c === 0 ? si(JSON.parse(s.trim().split(/\r?\n/).pop())) : no(new Error(e)));
      })));
      assert.equal(rs.filter(x => x.ok && !x.ya).length, 1);
      assert.equal(new Set(rs.map(x => x.movimiento.referencia)).size, 1);
    });
    test('en pruebas, un envío aprobado sí deja probar otra vez; y no ocupa el crédito de verdad', () => {
      const a = abrir({ credito_id: 'LAB' }, PIN, 'pruebas'); anotar(a.movimiento.referencia, { estado: 'aprobado', monto: 300000 });
      assert.equal(abrir({ credito_id: 'LAB' }, PIN, 'pruebas').ya, false);
      assert.equal(abrir({ credito_id: 'LAB' }, PIN, 'real').ya, false);
    });
    test('cinco PIN malos y se cierra un rato, también para el bueno', () => {
      sql('delete from public.intentos_fallidos');
      for (let i = 0; i < 5; i++) assert.equal(abrir({ credito_id: 'Z' }, '00000' + i).motivo, 'pin', 'intento ' + i);
      assert.equal(abrir({ credito_id: 'Z' }, PIN).motivo, 'pin_bloqueado');
      assert.equal(poner('591827', PIN).motivo, 'pin_bloqueado', 'cambiar el PIN era la puerta de atrás');
      assert.equal(sql("select count(*) from public.movimientos_tumipay where credito_id = 'Z'"), '0');
      sql('delete from public.intentos_fallidos');
      assert.equal(abrir({ credito_id: 'Z' }, PIN).ok, true);
    });
    test('lo que falta preguntar: lo vivo de ESTE ambiente, lo menos mirado primero', () => {
      sql('truncate public.movimientos_tumipay');
      const a = abrir({ credito_id: 'A' }).movimiento.referencia, b = abrir({ credito_id: 'B' }).movimiento.referencia;
      abrir({ credito_id: 'C' }, PIN, 'pruebas');
      anotar(a, { estado: 'pendiente', revisado: true });
      assert.deepEqual(servidor("tumipay_por_revisar('real', 10)").map(x => x.referencia), [b, a]);
      anotar(b, { estado: 'aprobado', monto: 300000 });
      assert.deepEqual(servidor("tumipay_por_revisar('real', 10)").map(x => x.referencia), [a]);
    });
  });

  describe('lo que ve y anota Joan', () => {
    let id, ref;
    before(() => { limpiar(); ajustar({ quien: 'todos', ambiente: 'real', apagados: [] }); historial('52000111', ANA, { creditos: CREDITOS });
      ref = iniciar(ANA, { monto: 120000, cuota: 1 }).movimiento.referencia; anotar(ref, { estado: 'aprobado', monto: 120000, monto_final: 118000 }); id = fila(ref).id; });
    const panel = dias => joan("tumipay_panel('" + CLAVE + "', " + (dias || 35) + ')');
    test('el panel trae lo suyo con el día en Colombia y lo que cobró TumiPay', () => {
      sql("update public.movimientos_tumipay set pagado_en = '2026-12-31T03:30:00Z' where id = " + id);   // las 10:30 p. m. del 30 en Bogotá
      const m = panel().movimientos.find(x => x.referencia === ref);
      assert.equal(m.pagado_dia, '2026-12-30'); assert.equal(m.monto_final, 118000); assert.equal(m.llave, '52000111');
      assert.equal(panel().ajustes.tiene_pin, false);
    });
    test('lo que falta por anotar sale aunque sea viejo; lo de pruebas no se mezcla', () => {
      sql("update public.movimientos_tumipay set creado_en = now() - interval '90 days' where id = " + id);
      assert.equal(panel(5).movimientos.length, 1);
      ajustar({ ambiente: 'pruebas' });
      assert.equal(panel(5).movimientos.length, 0);
      ajustar({ ambiente: 'real' });
    });
    test('dos computadores: lo anota el que lo tome, y el otro espera', () => {
      const tomar = quien => joan("tumipay_tomar('" + CLAVE + "', " + id + ', ' + lit(quien) + ')');
      assert.equal(tomar('pc-1').ok, true); assert.equal(tomar('pc-1').ok, true, 'el mismo puede seguir');
      assert.equal(tomar('pc-2').motivo, 'otro_lo_tiene');
      sql("update public.movimientos_tumipay set tomado_en = now() - interval '11 minutes' where id = " + id);
      assert.equal(tomar('pc-2').ok, true, 'si el primero se apagó, a los diez minutos sigue el otro');
      joan("tumipay_marcar('" + CLAVE + "', " + id + ", 'CR-0001', 'solo')");
      assert.equal(tomar('pc-1').motivo, 'ya_anotado'); assert.equal(tomar('pc-2').motivo, 'ya_anotado');
      assert.equal(joan("tumipay_tomar('" + CLAVE + "', 99999, 'pc-1')").motivo, 'no_esta');
    });
    test('solo se marca un cobro aprobado, y se puede deshacer', () => {
      const otro = iniciar(ANA, { monto: 180000, credito: 'CR-0002' }).movimiento.referencia;
      assert.equal(joan("tumipay_marcar('" + CLAVE + "', " + fila(otro).id + ", 'CR-0002', 'joan')").motivo, 'no_esta');
      assert.equal(joan("tumipay_marcar('" + CLAVE + "', " + id + ", 'CR-0001', 'otra')").motivo, 'datos');
      assert.equal(joan("tumipay_marcar('" + CLAVE + "', " + id + ', null, null)').movimiento.anotado_en, null);
    });
  });

  describe('de punta a punta: el teléfono, la función, esta base y TumiPay', () => {
    const BASE = 'https://proyecto.supabase.co';
    let N, tumi, s;
    const valor = v => v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : typeof v === 'object' ? lit(JSON.stringify(v)) + '::jsonb' : lit(v);
    /* Como PostgREST: parámetros por nombre, y el rol según la llave que traiga. */
    const enPostgres = async (url, o) => {
      const f = url.split('/rpc/')[1], a = JSON.parse(o.body), quien = new Headers(o.headers).get('authorization');
      const cel = (/^Bearer sesion-(\d{10})$/.exec(quien) || [])[1];
      const rol = cel ? 'authenticated' : quien === 'Bearer llave-del-servidor' ? 'service_role' : 'anon';
      const r = comoRol(rol, cel || null, 'public.' + f + '(' + Object.keys(a).map(k => k + ' => ' + valor(a[k])).join(', ') + ')');
      if (r.status !== 0) { fallos.push(f + ': ' + r.stderr.trim().split('\n')[0]); return new Response('{"message":"' + f + '"}', { status: /permission denied/.test(r.stderr) ? 403 : 400 }); }
      return new Response(r.stdout.trim().split(/\r?\n/).pop(), { status: 200 });
    };
    const fallos = [];
    const armar = (url, op) => {
      tumi = tumipayDeMentira(op);
      const atender = N.crearAtencion({ dormir: async () => {}, fetch: (u, o) => u.startsWith(BASE) ? enPostgres(u, o) : tumi.red(u, o),
        entorno: { base: BASE, publica: 'publica', servidor: 'llave-del-servidor', usuario: USUARIO, clave: CLAVE_API, token: TOKEN, url: url || '' } });
      const llamar = async (c, h, camino) => { const r = await atender(new Request(BASE + '/' + (camino || 'tumipay'), { method: 'POST', body: JSON.stringify(c), headers: h || {} })); return Object.assign({ http: r.status }, await r.json()); };
      /* Lo que manda una pantalla, tal cual: su dirección, sus cabeceras y su cuerpo. */
      const deLaPantalla = (u, o) => atender(new Request(u.replace('/functions/v1/', '/'), { method: o.method, headers: o.headers, body: o.body }));
      return { llamar, deLaPantalla, cliente: (cel, c) => llamar(c, { authorization: 'Bearer sesion-' + cel }), joan: c => llamar(Object.assign({ clave: CLAVE }, c)),
        aviso: (ref, c, mal) => { const a = tumi.aviso(ref, c, mal); return llamar(a.cuerpo, { 'x-trx-signature': a.firma }, 'tumipay/aviso'); } };
    };
    const envio = c => ({ accion: 'crm_enviar', pin: PIN, datos: Object.assign({}, ENVIO, c || {}) });
    before(async () => {
      N = await import('file:///' + path.join(RAIZ, 'supabase', 'functions', 'tumipay', 'nucleo.mjs').replace(/\\/g, '/'));
      limpiar(); ajustar({ quien: 'prueba', ambiente: 'pruebas', apagados: [], desde: '2026-01-01T00:00:00Z' }); historial('10000399', LAB, { creditos: CREDITOS });
      s = armar();
    });
    after(() => assert.deepEqual(fallos, [], 'la base rechazó llamadas de la función'));

    test('el de laboratorio pide la llave, paga, TumiPay avisa, Joan lo ve y lo anota, y su app lo sabe', async () => {
      const p = await s.cliente(LAB, { accion: 'pagar', credito: 'CR-0001', monto: 120000, medio: 'BREB', que: 'cuota', cuota: 2 });
      assert.equal(p.ok, true, JSON.stringify(p)); assert.match(p.movimiento.instrucciones.llave, /^@TUMI/);
      const ref = p.movimiento.referencia;
      assert.equal((await s.cliente(LAB, { accion: 'pagar', credito: 'CR-0001', monto: 120000, medio: 'BREB', que: 'cuota', cuota: 2 })).ya, true);
      assert.equal(tumi.tx.length, 1, 'pidió dos llaves por lo mismo');
      assert.equal((await s.aviso(ref, { top_status: 'APPROVED' })).http, 200);
      assert.equal(fila(ref).estado, 'pendiente', 'el aviso aprobó sin preguntar');
      tumi.pasar(ref, 'APPROVED');
      assert.equal((await s.aviso(ref)).http, 200);
      assert.equal((await s.cliente(LAB, { accion: 'estado', referencia: ref })).movimiento.estado, 'aprobado');
      const al = await s.joan({ accion: 'crm_al_dia', dias: 3 });
      assert.deepEqual([al.ok, al.ambiente, al.saldo, al.lista.completa], [true, 'pruebas', 5000000.4, true]);
      const m = joan("tumipay_panel('" + CLAVE + "', 5)").movimientos.find(x => x.referencia === ref);
      assert.deepEqual([m.estado, m.monto_confirmado, m.monto_final, m.credito, m.que, m.cuota, m.anotado_en], ['aprobado', 120000, 118500, 'CR-0001', 'cuota', 2, null]);
      assert.equal(m.pagado_dia, sql("select to_char(now() at time zone 'America/Bogota', 'YYYY-MM-DD')"));
      assert.equal((await s.cliente(LAB, { accion: 'pagar', credito: 'CR-0001', monto: 120000, medio: 'PSE', que: 'cuota' })).motivo, 'ya_pago');
      joan("tumipay_marcar('" + CLAVE + "', " + m.id + ", 'CR-0001', 'solo')");
      historial('10000399', LAB, { creditos: CREDITOS, tumipay: [ref] });
      assert.equal((await s.cliente(LAB, { accion: 'pagar', credito: 'CR-0001', monto: 120000, medio: 'PSE', que: 'cuota' })).ok, true);
    });
    test('con llaves de prueba, a un cliente de verdad ni se le abre', async () => {
      const antes = tumi.pedidos.length;
      assert.equal((await s.cliente(ANA, { accion: 'pagar', credito: 'CR-0001', monto: 120000, medio: 'BREB', que: 'cuota' })).motivo, 'apagado');
      assert.equal(tumi.pedidos.length, antes);
    });
    test('la plata sale una vez: a la vez, otra vez, y con la respuesta perdida', async () => {
      joan("tumipay_poner_pin('" + CLAVE + "', '" + PIN + "')");
      const rs = await Promise.all([1, 2, 3].map(() => s.joan(envio({ credito_id: 'PP1' }))));
      assert.equal(tumi.envios().length, 1); assert.equal(rs.every(r => r.ok), true);
      tumi.fallar(/payout/, 'corta_despues');
      const r = await s.joan(envio({ credito_id: 'PP2' })); assert.equal(r.duda, true);
      const ref = r.movimiento.referencia; tumi.pasar(ref, 'APPROVED');
      const otra = await s.joan(envio({ credito_id: 'PP2' }));
      assert.deepEqual([otra.ya, otra.movimiento.estado, otra.movimiento.referencia], [true, 'aprobado', ref]);
      assert.equal(tumi.envios().length, 2);
      assert.equal(fila(ref).titular.documento_fin, '0111');
    });
    test('a otra cédula no sale, y sin el PIN tampoco; nada queda en la base', async () => {
      const cuantas = () => sql("select count(*) from public.movimientos_tumipay where credito_id = 'PP3'");
      assert.equal((await s.joan(envio({ credito_id: 'PP3', destino: { medio: 'breb', llave: '@deotro99' } }))).motivo, 'otra_cedula');
      assert.equal((await s.joan(Object.assign(envio({ credito_id: 'PP3' }), { pin: '111222' }))).motivo, 'pin');
      assert.equal(cuantas(), '0');
    });
    test('un enlace cobrado por fuera entra solo con su aviso, para que Joan diga de qué crédito es', async () => {
      tumi.deAfuera({ reference: 'ENLACE-9', amount: 90000, customer: { full_name: 'Ana De Mentira', legal_doc: '52000111', legal_doc_type: 'CC' } });
      assert.equal((await s.aviso('ENLACE-9')).http, 200);
      const f = fila('ENLACE-9'); assert.deepEqual([f.origen, f.estado, f.documento, f.monto_final, f.anotado_en], ['hub', 'aprobado', '52000111', 88500, null]);
    });
    test('el día que se ponga la dirección de verdad, el botón se apaga solo y lo de pruebas no se ve', async () => {
      ajustar({ quien: 'todos' });
      const real = armar('https://api-empresas.topup.com.co/production');
      assert.equal((await real.joan({ accion: 'crm_al_dia' })).ambiente, 'real');
      const p = joan("tumipay_panel('" + CLAVE + "', 35)"); assert.deepEqual([p.ajustes.quien, p.ajustes.ambiente, p.movimientos.length], ['nadie', 'real', 0]);
    });

    test('LA VUELTA ENTERA: Joan presta, la app lo muestra y lo paga, el CRM lo anota solo, la app lo sabe, y la plata del siguiente sale desde el CRM', async () => {
      limpiar(); ajustar({ quien: 'prueba', ambiente: 'pruebas', apagados: [], desde: '2026-01-01T00:00:00Z' });
      joan("tumipay_poner_pin('" + CLAVE + "', '" + PIN + "')");
      s = armar('', { llaves: { '@delab': { full_name: 'CLIENTE DE PRUEBA', legal_doc_type: 'CC', legal_doc: '10000399', bank: 'NEQUI', account_type: 'AHORRO' } } });
      const MIAS = /\/rpc\/(tumipay_\w+|pago\w*_mi_cuenta|mi_cuenta|sincronizar_socios)$/;
      const red = async (u, o) => /\/functions\/v1\/tumipay$/.test(u) ? s.deLaPantalla(u, o) : MIAS.test(u) ? enPostgres(u, o) : new Response('{"message":"no está en esta prueba"}', { status: 404 });
      const plano = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

      /* ---- EL CRM de Joan, con el crédito de su cliente de prueba */
      const P = abrirPanel({ red }), hoy = P.ev('hoyISO()'), corte = P.ev('MotorReglas.calcularFechaCorte(hoyISO())');
      const credito = (id, numero, capital, extra) => Object.assign({ id, numero, socioId: 'L1', socioNombre: 'Cliente De Prueba', telefono: LAB, capital, costoPct: 20, fechaDesembolso: hoy, cicloActual: corte,
        prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false, fechaCreacion: new Date().toISOString() }, extra || {});
      /* 24-dic-2026 — con su PIN: el de fábrica ya no abre un CRM con clientes (pin-de-fabrica). */
      P.cargarCartera({ config: { negocio: 'Tu Garantía', pin: '4826' }, respaldados: [], prestamos: [credito('P1', 1, 200000)],
        socios: [{ id: 'L1', numero: 1, nombre: 'Cliente De Prueba', cedula: '10000399', telefono: LAB, email: 'lab@ejemplo.com', gestiones: [], ajusteGarantia: 0 }] });
      P.ev('_selloDesdeDisco(false)');
      P.almacen['joan_socios_sb'] = JSON.stringify({ url: BASE, anon: 'publica', clave: CLAVE });
      let abierto = false;
      P.ev('1'); P.elems.modal.classList = { add() { abierto = true; }, remove() { abierto = false; }, contains: () => abierto, toggle() {} };
      P.ev("window.NubeCRM = { configurar(){}, apagar(){}, algoCambio(){}, accion(){}, estado(){ return { fase:'lista', cinta:{ fase:'al-dia', clase:'calma', l1:'', l2:'' } }; }, libroAlDia(){ return { ok:true, motivo:'al-dia' }; }, libroPorCliente(){ return { ok:true, motivo:'al-dia' }; } };");
      /* El cuadro de enviar espera la respuesta unos segundos y vuelve a preguntar: aquí, cuando se le diga. */
      const T = P.ctx.TumiPayCRM, esperas = []; T.esperar = () => new Promise(ok => esperas.push(ok));
      const pregunta = async () => { const e = esperas.shift(); assert.ok(e, 'el cuadro no está esperando nada'); e(); await asentar(60); };
      P.ev('document.getElementById("pinInput").value = DB.config.pin; entrar()'); await asentar(60);
      const subir = async () => assert.ok(await P.ev("rpc('sincronizar_socios', { p_clave: sbCfg().clave, p_lote: loteMigracion() })") >= 1);
      const enCRM = id => JSON.parse(P.ev("JSON.stringify(DB.prestamos.find(p => p.id === '" + id + "'))"));
      await subir();

      /* ---- LA APP del cliente: ve lo que debe y lo paga */
      const tel = { ahora: Date.now(), red: async (u, c, o) => { const r = await red(u, o || {}); return { status: r.status, cuerpo: await r.text() }; } };
      tel.local = { socio_cuenta: JSON.stringify({ access_token: 'sesion-' + LAB, refresh_token: 'r', expira_en: tel.ahora + 9e7, celular: LAB }) };
      const A = abrirSocio(tel), cuerpo = () => plano(A.elem('cuerpo').innerHTML);
      const pasan = async ms => { tel.ahora += ms; A.intervalos.filter(r => r.vivo && r.ms === 1000).forEach(r => r.fn()); await asentar(40); };
      await asentar(60); A.ev("irA('inicio')");
      const codigo = A.ev('S.activo.codigo');
      assert.match(cuerpo(), /tienes que pagar \$240\.000 .*Pagar crédito/);
      A.ev("PG.abrir('" + codigo + "'); PG.medio('BREB'); PG.continuar()"); await asentar(60);
      assert.match(cuerpo(), /Modo de prueba.*Transfiere exactamente \$240\.000 a esta llave @TUMI/);
      const ref = A.ev('PG.estado().mov.referencia');

      /* ---- TUMIPAY lo recibe y avisa; la app lo dice sin que nadie la toque */
      tumi.pasar(ref, 'APPROVED'); assert.equal((await s.aviso(ref)).http, 200);
      await pasan(6000);
      assert.match(cuerpo(), /¡Recibimos tu pago! \$240\.000/);
      A.ev('PG.volver()'); await asentar(60); A.ev("irA('inicio')");
      assert.match(cuerpo(), /Recibimos tu pago de \$240\.000 con Bre-B.*Lo estamos anotando/); assert.doesNotMatch(cuerpo(), /Pagar crédito/);

      /* ---- EL CRM lo anota solo, una vez, y sube la cuenta */
      await T.vuelta(true); await asentar(60);
      assert.deepEqual([enCRM('P1').pagado, enCRM('P1').fechaPagado, enCRM('P1').pagosTumipay.map(x => x.ref)], [true, hoy, [ref]]);
      assert.deepEqual([fila(ref).anotado_como, fila(ref).anotado_credito], ['solo', codigo]);
      await T.vuelta(true); await asentar(60);
      assert.equal(enCRM('P1').pagosTumipay.length, 1);
      await subir();

      /* ---- LA APP ya no debe nada, ni dice que está por anotar */
      A.ev('cargarCuenta()'); await asentar(60); A.ev("irA('inicio')");
      assert.doesNotMatch(cuerpo(), /tienes que pagar|Pagar crédito|Lo estamos anotando/);

      /* ---- EL SIGUIENTE CRÉDITO: la plata sale desde el CRM, con el PIN, una vez */
      P.ctx._nuevo = credito('P2', 2, 300000, { consignarA: { medio: 'breb', llave: '@delab', llave_tipo: 'alias', es_mia: true } });
      P.ev('DB.prestamos.push(_nuevo); quedoEnDisco(); ofrecerEnviarla("P2")'); await asentar(60);
      assert.match(plano(P.ev('document.getElementById("mBody")').innerHTML), /\$300\.000/);
      P.ev('document.getElementById("tpPin")').value = PIN; T.pintarBoton();
      assert.equal(P.ev('document.getElementById("tpEnviar")').disabled, false, P.ev('document.getElementById("tpEnviar")').textContent);
      T.enviar(); T.enviar(); await asentar(80);
      assert.deepEqual(tumi.envios().map(t => [t.amount, t.status, t.customer.account_number]), [[300000, 'PENDING', '@delab']], 'salió una vez, a su llave');
      const envioRef = tumi.envios()[0].reference;
      await pregunta();
      assert.equal(enCRM('P2').desembolsoTumipay, undefined, 'lo dio por desembolsado sin que TumiPay lo confirmara');
      tumi.pasar(envioRef, 'APPROVED'); assert.equal((await s.aviso(envioRef)).http, 200);
      await pregunta();
      assert.deepEqual([enCRM('P2').desembolsoTumipay.ref, enCRM('P2').desembolsoTumipay.monto], [envioRef, 300000]);
      assert.equal(fila(envioRef).estado, 'aprobado');

      /* ---- Y la app muestra el nuevo, con su botón */
      await subir(); A.ev('cargarCuenta()'); await asentar(60); A.ev("irA('inicio')");
      assert.match(cuerpo(), /tienes que pagar \$360\.000 .*Pagar crédito/);
      assert.deepEqual(P.ctx._avisos || [], []);
    });
  });
});
