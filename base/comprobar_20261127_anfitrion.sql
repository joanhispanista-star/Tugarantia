-- ===========================================================================
-- ¿QUEDÓ PUESTA LA CASILLA DEL ANFITRIÓN? — 27-nov-2026
--
-- PARA JOAN: después de correr base/20261125c_invitar_con_codigo.sql, luego
-- base/20261127_anfitrion.sql y de «Reload schema», pega ESTO en una consulta
-- nueva → Run. No cambia nada: solo mira. Todos los renglones tienen que decir
-- ok = true; si uno dice false, el «detalle» dice qué. Mándale a Claude la
-- tabla.
--
-- Existe porque en esta casa ya hubo migraciones «corridas» que nunca
-- llegaron a la base y nadie se enteró en semanas: lo que se comprueba es la
-- base, no el recuerdo de haberla pegado. Sin ella, quien invita ve solo
-- cuántos entraron con su código (como antes), y el CRM lo dice en la sección
-- «Invitaciones».
--
-- No empieza con la fecha a propósito: todo lo que empieza con ocho dígitos es
-- una migración (las pruebas de PostgreSQL las corren todas, en orden). Esto no
-- crea nada y se puede pegar cuantas veces se quiera.
-- ===========================================================================
select 1 as n, 'La casilla del nombre está en la tabla, y empieza apagada' as que,
       coalesce((select count(*) = 3 from information_schema.columns
                  where table_schema = 'public' and table_name = 'invitados_con_codigo'
                    and column_name in ('ver_nombre', 'ver_nombre_version', 'ver_nombre_en')), false)
       and coalesce((select c.is_nullable = 'NO' and c.column_default = 'false' from information_schema.columns c
                       where c.table_schema = 'public' and c.table_name = 'invitados_con_codigo'
                         and c.column_name = 'ver_nombre'), false) as ok,
       'sin las tres columnas no se guarda quién autorizó que vean su nombre' as detalle
union all
select 2, 'La tabla sigue con RLS, sin ninguna política, y nadie la lee directamente',
       case when to_regclass('public.invitados_con_codigo') is null then false
            else coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.invitados_con_codigo')), false)
             and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = 'invitados_con_codigo')
             and not has_table_privilege('anon', 'public.invitados_con_codigo', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.invitados_con_codigo', 'select, insert, update, delete') end,
       'sin RLS, cualquiera con la llave pública podría leer quién invitó a quién'
union all
select 3, 'Dejar ver el nombre: solo con sesión de cliente',
       case when to_regprocedure('public.dejar_ver_mi_nombre(text, text)') is null then false
            else has_function_privilege('authenticated', 'public.dejar_ver_mi_nombre(text, text)', 'execute')
             and not has_function_privilege('anon', 'public.dejar_ver_mi_nombre(text, text)', 'execute') end,
       'sin sesión, alguien podría marcar la casilla por otra persona'
union all
select 4, 'Lo de Joan pide la clave del CRM o la sesión del dueño',
       coalesce((select bool_and(position('clave_ok' in p.prosrc) > 0) and count(*) = 2
                   from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public'
                    and p.proname in ('permisos_de_nombre_joan', 'quitar_permiso_de_nombre_joan')), false)
       and coalesce((select position('panel_es_dueno' in p.prosrc) > 0
                       from pg_proc p where p.oid = to_regprocedure('public.panel_permisos_de_nombre()')), false)
       and case when to_regprocedure('public.permisos_de_nombre_interna()') is null
                  or to_regprocedure('public.panel_permisos_de_nombre()') is null then false
                else not has_function_privilege('anon', 'public.permisos_de_nombre_interna()', 'execute')
                 and not has_function_privilege('authenticated', 'public.permisos_de_nombre_interna()', 'execute')
                 and not has_function_privilege('anon', 'public.panel_permisos_de_nombre()', 'execute') end,
       'la lista de quién autorizó es solo de Joan'
union all
select 5, 'Sin sesión no se deja ver ningún nombre (y compila)',
       case when to_regprocedure('public.dejar_ver_mi_nombre(text, text)') is null then false
            else coalesce((public.dejar_ver_mi_nombre('LAURA-7K2M', null) ->> 'motivo') = 'sesion', false) end,
       'si da error en vez de false, el cuerpo no compila: avísale a Claude con el mensaje'
union all
select 6, 'Si cambia quién lo trajo, la casilla se apaga sola',
       exists (select 1 from pg_trigger t
                where t.tgname = 'apagar_nombre_si_cambia_quien_lo_trajo' and not t.tgisinternal
                  and t.tgrelid = to_regclass('public.invitados_con_codigo') and t.tgenabled <> 'D'),
       'sin el disparador, al corregir quién invitó a alguien su nombre le saldría a otra persona'
union all
select 7, 'A quien invita la base le sigue diciendo solo cuántos',
       coalesce((select position('ver_nombre' in p.prosrc) = 0 and position('nombre''' in p.prosrc) = 0
                        and position('registros' in p.prosrc) = 0 and position('''entraron''' in p.prosrc) > 0
                   from pg_proc p where p.oid = to_regprocedure('public.mi_codigo_de_invitar()')), false),
       'los nombres los arma el CRM, solo de quien lo autorizó; la base no se los da a nadie'
union all
select 8, 'Una sola función con cada nombre (PostgREST no escoge entre dos)',
       coalesce((select count(*) = 6 and count(distinct p.proname) = 6
                   from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public'
                    and p.proname in ('usar_codigo_de_invitar', 'dejar_ver_mi_nombre', 'permisos_de_nombre_interna',
                                      'permisos_de_nombre_joan', 'panel_permisos_de_nombre', 'quitar_permiso_de_nombre_joan')), false),
       'con dos versiones de una, la app no puede usar el código: avísale a Claude'
order by 1;
