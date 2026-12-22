-- ===========================================================================
-- ¿QUEDÓ PUESTO EL CÓDIGO POR MENSAJE, Y A CUÁNTOS LES SIRVE? — 23-dic-2026
--
-- PARA JOAN: después de correr base/20261223_clave_por_sms.sql, pega ESTO en
-- una consulta nueva → Run. No cambia nada: solo mira. Todos los renglones
-- tienen que decir ok = true; el «detalle» dice qué significa cada uno. No sale
-- ningún nombre ni ningún número de cliente.
--
-- Se puede correr cuando se quiera: es la forma de saber, sin suponerlo, que la
-- base de verdad tiene lo que dice el repositorio. No empieza con la fecha a
-- propósito: lo que empieza con ocho dígitos es una migración.
-- ===========================================================================
with cuentas as (
  select public.codigo_clave_destino(substr(split_part(lower(u.email), '@', 1), 3)) as a_donde
    from auth.users u where lower(u.email) ~ '^573[0-9]{9}@tugarantia\.net$'
)
select 1 as n, 'Las tres funciones de la app están y se pueden llamar' as que,
       (select count(*) = 3 and bool_and(has_function_privilege('anon', p.oid, 'execute')) from pg_proc p
         where p.pronamespace = 'public'::regnamespace
           and p.proname in ('pedir_codigo_clave', 'revisar_codigo_clave', 'clave_con_codigo')) as ok,
       'si dice false, la app contesta que no se puede y ofrece el recado' as detalle
union all
select 2, 'La tabla de los códigos no se lee desde afuera',
       coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.codigos_clave')), false)
       and not has_table_privilege('anon', 'public.codigos_clave', 'select')
       and not has_table_privilege('authenticated', 'public.codigos_clave', 'select'),
       'ahí queda qué celulares pidieron código'
union all
select 3, 'Está la llave de los mensajes',
       (select count(*) = 2 from public.config_privada
         where clave in ('infobip_llave', 'infobip_base') and btrim(coalesce(valor, '')) <> ''),
       'sin ella no sale ningún mensaje; que esté no quiere decir que todavía sirva: eso lo dice la prueba con tu celular'
union all
select 4, 'A cuántos les sirve',
       count(*) filter (where a_donde = 'sms') > 0,
       count(*) filter (where a_donde = 'sms') || ' de ' || count(*) || ' cuentas pueden recibir el código. ' ||
       'Sin juntar con su ficha: ' || count(*) filter (where a_donde = 'sin_juntar') || '. ' ||
       'Con otro número en la ficha: ' || count(*) filter (where a_donde = 'otro_numero') || '. ' ||
       'Del equipo o tuyas: ' || count(*) filter (where a_donde in ('equipo', 'dueno')) || '.'
  from cuentas
order by 1;
