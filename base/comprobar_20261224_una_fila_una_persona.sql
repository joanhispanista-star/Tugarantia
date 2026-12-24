

-- ===========================================================================
-- ¿SIGUE PUESTO «UNA FILA, UNA PERSONA», Y CÓMO ESTÁN LAS REJAS? — 24-dic-2026
--
-- PARA JOAN: pega ESTO en una consulta nueva → Run. No cambia nada: solo mira.
-- Todos los renglones tienen que decir ok = true. No sale ningún nombre, número
-- ni cédula. Sirve cualquier día, y más después de correr otra migración. No
-- empieza con la fecha a propósito: lo que empieza con ocho dígitos es una
-- migración.
-- ===========================================================================
with f as (
  select p.oid, p.proname, p.prosrc, p.prosecdef, p.proconfig, p.proargnames,
         has_function_privilege('anon', p.oid, 'execute') as publica
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
), t as (
  select c.relname, c.relrowsecurity from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
)
select 1 as n, 'Subir un historial mira de quién es cada fila antes de tocarla' as que,
       coalesce((select position('preparar_fila_de_ficha(ident, cel, item)' in f.prosrc) > 0 from f where f.proname = 'sincronizar_socios'), false) as ok,
       'si dice false, corre base/20261224_una_fila_una_persona.sql' as detalle
union all
select 2, 'Todas las tablas tienen su reja (RLS)', not exists (select 1 from t where not relrowsecurity),
       coalesce('sin reja: ' || (select string_agg(relname, ', ') from t where not relrowsecurity), (select count(*) from t) || ' tablas')
union all
select 3, 'Ninguna tabla le abre sus filas a la llave pública',
       not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.roles && array['anon', 'public']::name[]),
       'a los datos se entra solo por las funciones'
union all
select 4, 'Las funciones con permiso de dueño fijan dónde buscan',
       not exists (select 1 from f where prosecdef and not exists (select 1 from unnest(coalesce(proconfig, '{}')) c where c like 'search_path=%')),
       coalesce('les falta a: ' || (select string_agg(proname, ', ') from f where prosecdef
          and not exists (select 1 from unnest(coalesce(proconfig, '{}')) c where c like 'search_path=%')), (select count(*) from f where prosecdef) || ' funciones')
union all
select 5, 'Lo que contesta con la llave pública pide la clave de Joan, o es de una pantalla del público',
       not exists (select 1 from f where publica and proname not in
         ('registrar_abierto', 'registrar_abierto_app', 'registro_vivo_publicar', 'registro_vivo_borrar', 'pedir_ayuda_clave',
          'codigo_de_invitar_vale', 'pedir_codigo_clave', 'revisar_codigo_clave', 'clave_con_codigo')
         and not (coalesce(proargnames[1], '') = 'p_clave' and prosrc ~ 'clave_ok\s*\(\s*p_clave')),
       coalesce('mirar con Claude: ' || (select string_agg(proname, ', ') from f where publica and proname not in
         ('registrar_abierto', 'registrar_abierto_app', 'registro_vivo_publicar', 'registro_vivo_borrar', 'pedir_ayuda_clave',
          'codigo_de_invitar_vale', 'pedir_codigo_clave', 'revisar_codigo_clave', 'clave_con_codigo')
         and not (coalesce(proargnames[1], '') = 'p_clave' and prosrc ~ 'clave_ok\s*\(\s*p_clave')), 'ninguna suelta')
union all
select 6, 'Ningún cliente vive en dos filas', r.n = 0,
       case when r.n = 0 then 'ninguno' else r.n || ' con una fila de más: dile a Claude' end
  from (select count(*) as n from (
          select 1 from public.socios_historial
           where datos #>> '{socio,codigo}' ~ '^CL-[0-9]*[1-9][0-9]*$'
           group by datos #>> '{socio,codigo}', public.nombre_plano(nombre) having count(*) > 1) x) r
order by 1;
