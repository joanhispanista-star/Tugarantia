-- ===========================================================================
-- ¿QUEDÓ PUESTO LO DE TUMIPAY EN LA BASE? — 16-dic-2026
--
-- PARA JOAN: después de correr base/20261216_tumipay.sql y de «Reload schema»,
-- pega ESTO en una consulta nueva → Run. No cambia nada: solo mira. Los
-- renglones 1 a 6 tienen que decir ok = true; si uno dice false, el «detalle»
-- dice qué falta. El 7 no es un examen: cuenta en qué está hoy.
--
-- Existe porque en esta casa ya hubo migraciones «corridas» que nunca llegaron
-- a la base y nadie se enteró en semanas: lo que se comprueba es la base, no el
-- recuerdo de haberla pegado.
--
-- No empieza con la fecha a propósito: todo lo que empieza con ocho dígitos es
-- una migración (las pruebas de PostgreSQL las corren todas, en orden).
-- ===========================================================================
with
f(firma, quien) as (values
  ('public.pagos_de_mi_cuenta()', 'cliente'),
  ('public.pago_iniciar(text, bigint, text, text, integer, text)', 'cliente'),
  ('public.pago_de_mi_cuenta(text)', 'cliente'),
  ('public.tumipay_decir_ambiente(text)', 'servidor'),
  ('public.tumipay_anotar(text, jsonb)', 'servidor'),
  ('public.tumipay_guardar_aviso(jsonb, boolean)', 'servidor'),
  ('public.tumipay_por_revisar(text, integer)', 'servidor'),
  ('public.tumipay_importar(text, jsonb)', 'servidor'),
  ('public.tumipay_envio_abrir(text, text, text, jsonb)', 'servidor'),
  ('public.tumipay_clave(text)', 'servidor'),
  ('public.tumipay_panel(text, integer)', 'joan'),
  ('public.tumipay_tomar(text, bigint, text)', 'joan'),
  ('public.tumipay_marcar(text, bigint, text, text)', 'joan'),
  ('public.tumipay_configurar(text, jsonb)', 'joan'),
  ('public.tumipay_poner_pin(text, text, text)', 'joan')),
p as (
  select f.firma, f.quien, to_regprocedure(f.firma) as oid from f),
q as (
  select p.*, case when oid is null then null else has_function_privilege('anon', oid, 'execute') end as anon,
         case when oid is null then null else has_function_privilege('authenticated', oid, 'execute') end as sesion,
         case when oid is null then null else has_function_privilege('service_role', oid, 'execute') end as servidor
    from p)
select 1 as n, 'Están las quince funciones' as que,
       (select bool_and(oid is not null) from q) as ok,
       coalesce('faltan: ' || (select string_agg(firma, ', ') from q where oid is null), 'todas') as detalle
union all
select 2, 'Las dos tablas, con RLS, sin políticas y cerradas',
       coalesce((select count(*) = 2 and bool_and(c.relrowsecurity) from pg_class c join pg_namespace s on s.oid = c.relnamespace
                  where s.nspname = 'public' and c.relname in ('movimientos_tumipay', 'avisos_tumipay')), false)
       and not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('movimientos_tumipay', 'avisos_tumipay'))
       and not exists (select 1 from information_schema.table_privileges where table_schema = 'public'
                        and table_name in ('movimientos_tumipay', 'avisos_tumipay') and grantee in ('anon', 'authenticated', 'PUBLIC')),
       'nadie las lee de frente: ni la app, ni el equipo, ni la llave pública'
union all
select 3, 'El cliente paga con su sesión; sin sesión, no',
       coalesce((select bool_and(sesion and not anon) from q where quien = 'cliente'), false),
       'pagos_de_mi_cuenta, pago_iniciar y pago_de_mi_cuenta'
union all
select 4, 'Confirmar un pago y abrir un envío: solo la función del servidor',
       coalesce((select bool_and(servidor and not anon and not sesion) from q where quien = 'servidor'), false),
       'si alguien más pudiera, podría darse un pago por hecho'
union all
select 5, 'Lo de Joan se abre con su clave, nunca con la sesión de un cliente o del equipo',
       coalesce((select bool_and(anon and not sesion) from q where quien = 'joan'), false),
       'tumipay_panel, tomar, marcar, configurar y el PIN'
union all
select 6, 'Un crédito no puede tener dos envíos vivos',
       (select count(*) = 2 and bool_and(i.indisunique) from pg_index i join pg_class c on c.oid = i.indexrelid
         where c.relname in ('movimientos_tumipay_un_envio_real', 'movimientos_tumipay_un_envio_de_prueba')),
       'lo impide un índice único, no una pantalla'
union all
select 7, 'En qué está hoy',
       exists (select 1 from public.config_privada where clave = 'tumipay'),
       coalesce((select 'ven el botón: ' || coalesce(valor::jsonb ->> 'quien', '?') || ' · llaves: ' || coalesce(valor::jsonb ->> 'ambiente', '?')
                        || ' · tope por envío: ' || coalesce(valor::jsonb ->> 'tope_envio', '?') || ' · tope por día: ' || coalesce(valor::jsonb ->> 'tope_dia', '?')
                   from public.config_privada where clave = 'tumipay'), 'sin ajustes')
       || case when exists (select 1 from public.config_privada where clave = 'tumipay_pin') then ' · PIN de envíos: puesto' else ' · PIN de envíos: sin crear' end
order by 1;
