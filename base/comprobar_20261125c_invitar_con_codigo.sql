-- ===========================================================================
-- ¿QUEDÓ PUESTO «INVITAR CON CÓDIGO»? — 25-nov-2026
--
-- PARA JOAN: después de correr base/20261125c_invitar_con_codigo.sql y de
-- «Reload schema», pega ESTO en una consulta nueva → Run. No cambia nada:
-- solo mira. Todos los renglones tienen que decir ok = true; si uno dice
-- false, el «detalle» dice qué. Mándale a Claude la tabla.
--
-- Existe porque en esta casa ya hubo migraciones «corridas» que nunca
-- llegaron a la base y nadie se enteró en semanas: lo que se comprueba es la
-- base, no el recuerdo de haberla pegado. Sin ella, la app no muestra ningún
-- código y el CRM lo dice en la sección «Invitaciones».
--
-- No empieza con la fecha a propósito: todo lo que empieza con ocho dígitos es
-- una migración (las pruebas de PostgreSQL las corren todas, en orden). Esto no
-- crea nada y se puede pegar cuantas veces se quiera.
-- ===========================================================================
select 1 as n, 'Las dos tablas existen, con RLS y sin ninguna política' as que,
       coalesce((select bool_and(c.relrowsecurity) and count(*) = 2
                   from pg_class c join pg_namespace s on s.oid = c.relnamespace
                  where s.nspname = 'public' and c.relname in ('codigos_de_invitar', 'invitados_con_codigo')), false)
       and not exists (select 1 from pg_policies p
                        where p.schemaname = 'public' and p.tablename in ('codigos_de_invitar', 'invitados_con_codigo')) as ok,
       'sin RLS, cualquiera con la llave pública podría leer quién invitó a quién' as detalle
union all
select 2, 'Nadie lee ni escribe esas tablas directamente (ni la llave pública ni una sesión)',
       case when to_regclass('public.codigos_de_invitar') is null or to_regclass('public.invitados_con_codigo') is null then false
            else not has_table_privilege('anon', 'public.codigos_de_invitar', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.codigos_de_invitar', 'select, insert, update, delete')
             and not has_table_privilege('anon', 'public.invitados_con_codigo', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.invitados_con_codigo', 'select, insert, update, delete') end,
       'todo pasa por las funciones, que preguntan quién es'
union all
select 3, 'Usar un código y ver el propio: solo con sesión de cliente',
       case when to_regprocedure('public.usar_codigo_de_invitar(text, boolean, text)') is null
              or to_regprocedure('public.mi_codigo_de_invitar()') is null
              or to_regprocedure('public.mi_invitacion()') is null then false
            else has_function_privilege('authenticated', 'public.usar_codigo_de_invitar(text, boolean, text)', 'execute')
             and has_function_privilege('authenticated', 'public.mi_codigo_de_invitar()', 'execute')
             and has_function_privilege('authenticated', 'public.mi_invitacion()', 'execute')
             and not has_function_privilege('anon', 'public.usar_codigo_de_invitar(text, boolean, text)', 'execute')
             and not has_function_privilege('anon', 'public.mi_codigo_de_invitar()', 'execute')
             and not has_function_privilege('anon', 'public.mi_invitacion()', 'execute') end,
       'sin sesión, alguien podría anotar a otra persona como su invitada'
union all
select 4, 'Lo de Joan pide la clave del CRM o la sesión del dueño',
       coalesce((select bool_and(position('clave_ok' in p.prosrc) > 0) and count(*) = 4
                   from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public'
                    and p.proname in ('invitaciones_joan', 'codigos_de_invitar_joan',
                                      'codigo_de_invitar_apagar_joan', 'invitado_corregir_joan')), false)
       and coalesce((select position('panel_es_dueno' in p.prosrc) > 0
                       from pg_proc p where p.oid = to_regprocedure('public.panel_invitaciones()')), false)
       and case when to_regprocedure('public.invitaciones_interna()') is null then false
                else not has_function_privilege('anon', 'public.invitaciones_interna()', 'execute')
                 and not has_function_privilege('authenticated', 'public.invitaciones_interna()', 'execute') end,
       'la lista de quién trajo a quién es solo de Joan'
union all
select 5, 'El código se lee igual con minúsculas, tildes, espacios o sin guion',
       case when to_regprocedure('public.codigo_de_cliente_normalizado(text)') is null then false
            else public.codigo_de_cliente_normalizado('laura 7k2m')  is not distinct from 'LAURA-7K2M'
             and public.codigo_de_cliente_normalizado('ÁNGELA-O1LK') is not distinct from 'ANGELA-011K'
             and public.codigo_de_cliente_normalizado('7K2M')        is null
             and public.codigo_de_cliente_normalizado('LAURA-7K2M9') is null end,
       'si sale false se pegó otra versión: la página y la base leerían códigos distintos'
union all
select 6, 'Sin sesión no se usa ningún código (y compila)',
       case when to_regprocedure('public.usar_codigo_de_invitar(text, boolean, text)') is null then false
            else coalesce((public.usar_codigo_de_invitar('LAURA-7K2M', false, null) ->> 'motivo') = 'sesion', false) end,
       'si da error en vez de false, el cuerpo no compila: avísale a Claude con el mensaje'
union all
select 7, 'A quien invita se le dice cuántos, nunca quién ni si pagó',
       coalesce((select position('nombre''' in p.prosrc) = 0 and position('registros' in p.prosrc) = 0
                        and position('ya_era_cliente' in p.prosrc) = 0 and position('''entraron''' in p.prosrc) > 0
                   from pg_proc p where p.oid = to_regprocedure('public.mi_codigo_de_invitar()')), false),
       'decisión del 13-nov y Ley 2300: el invitado no le cuenta su crédito a nadie'
union all
select 8, 'Al borrar una cuenta se borra quién la trajo',
       exists (select 1 from pg_trigger t
                where t.tgname = 'soltar_invitacion_al_borrar' and not t.tgisinternal),
       'sin el disparador, quien reciba ese número después heredaría el código del anterior'
order by 1;
