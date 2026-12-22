-- ===========================================================================
-- ¿QUEDÓ PUESTO LO DE PAINITA EN LA BASE? — 22-dic-2026
--
-- PARA JOAN: después de correr base/20261222_cartera_painita.sql y de «Reload
-- schema», pega ESTO en una consulta nueva → Run. No cambia nada: solo mira. Los
-- renglones 1 a 5 tienen que decir ok = true; si uno dice false, el «detalle»
-- dice qué falta. El 6 no es un examen: cuenta cuánta gente hay guardada, sin
-- nombrar a nadie.
--
-- No empieza con la fecha a propósito: todo lo que empieza con ocho dígitos es
-- una migración (las pruebas de PostgreSQL las corren todas, en orden).
-- ===========================================================================
with
f(firma, quien) as (values
  ('public.painita_cartera(text)', 'anon'),
  ('public.painita_ficha(text, bigint)', 'anon'),
  ('public.painita_anotar(text, bigint, jsonb)', 'anon'),
  ('public.painita_borrar_nota(text, bigint)', 'anon'),
  ('public.painita_lote(text, jsonb, boolean)', 'anon'),
  ('public.painita_foto(text, bigint)', 'service_role'),
  ('public.painita_foto_poner(text, text, text, boolean)', 'service_role'),
  ('public.panel_painita_cartera()', 'authenticated'),
  ('public.panel_painita_ficha(bigint)', 'authenticated'),
  ('public.panel_painita_anotar(bigint, jsonb)', 'authenticated'),
  ('public.panel_painita_borrar_nota(bigint)', 'authenticated'),
  ('public.panel_painita_foto(bigint)', 'authenticated')),
p as (select firma, quien, to_regprocedure(firma) as oid from f),
q as (
  select p.firma, p.quien, p.oid, r.rol, has_function_privilege(r.rol, p.oid, 'execute') as puede
    from p, (values ('anon'), ('authenticated'), ('service_role')) r(rol) where p.oid is not null),
t(tabla) as (values ('painita.lotes'), ('painita.clientes'), ('painita.creditos'), ('painita.contactos'), ('painita.fotos'))
select 1 as n, 'Están las doce funciones' as que,
       (select bool_and(oid is not null) from p) as ok,
       coalesce('faltan: ' || (select string_agg(firma, ', ') from p where oid is null), 'todas') as detalle
union all
select 2, 'Las cinco tablas, con RLS, con su política que dice que no, y cerradas',
       (select count(*) = 5 and bool_and(c.relrowsecurity and exists (select 1 from pg_policy x where x.polrelid = c.oid and not x.polpermissive)
                 and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')
                 and not has_table_privilege('authenticated', c.oid, 'select, insert, update, delete'))
          from t join pg_class c on c.oid = to_regclass(t.tabla)),
       'nadie las lee de frente: ni la app, ni el equipo, ni la llave pública'
union all
select 3, 'Cada puerta se abre solo con lo suyo: la clave, tu sesión o el servidor',
       coalesce((select bool_and(puede = (rol = quien)) from q where rol <> 'service_role' or quien = 'service_role'), false),
       coalesce('mal: ' || (select string_agg(firma || ' con ' || rol, ', ') from q where (rol <> 'service_role' or quien = 'service_role') and puede <> (rol = quien)), 'como tiene que ser')
union all
select 4, 'El depósito de las fotos es privado',
       coalesce((select not public from storage.buckets where id = 'painita'), false),
       coalesce((select case when public then 'ESTÁ PÚBLICO: corre otra vez base/20261222_cartera_painita.sql' else 'privado' end from storage.buckets where id = 'painita'), 'no existe')
union all
select 5, 'Y ninguna otra política lo abre',
       exists (select 1 from pg_policy where polrelid = to_regclass('storage.objects') and polname = 'painita_nadie_de_frente' and not polpermissive),
       'aunque un día se abran los archivos de otra cosa, estas fotos siguen cerradas'
union all
select 6, 'Lo que hay guardado', true,
       (select count(*) from painita.clientes) || ' personas · ' || (select count(*) from painita.creditos) || ' créditos · ' ||
       (select count(distinct cliente) from painita.creditos where debe) || ' deben · ' || (select count(*) from painita.fotos) || ' fotos · último lote: ' ||
       coalesce((select to_char(corte, 'YYYY-MM-DD') from painita.lotes order by id desc limit 1), 'ninguno')
order by n;
