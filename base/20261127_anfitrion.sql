-- ===========================================================================
-- EL ANFITRIÓN: LA CASILLA «QUE VEA MI PRIMER NOMBRE Y QUÉ ME FALTA»
-- 27 de noviembre de 2026. Rama anfitrion (encima de invitar-codigo).
--
-- PARA JOAN: Supabase → SQL Editor → New query → pegar TODO este archivo →
-- Run. Va DESPUÉS de base/20261125c_invitar_con_codigo.sql: se corren el mismo
-- día, primero aquel y luego este. Se puede correr dos veces: agrega tres
-- columnas a la tabla de los invitados, un disparador y seis funciones nuevas;
-- no reescribe ninguna función que ya exista y no toca ninguna fila. Al final
-- sale UNA TABLA con una fila por comprobación y una columna «ok»: todas
-- tienen que decir true. Después: Settings → API → «Reload schema».
-- Para volver a mirar otro día sin cambiar nada:
-- base/comprobar_20261127_anfitrion.sql.
--
-- ---------------------------------------------------------------------------
-- LO QUE PIDIÓ JOAN (26-nov-2026: «Sí, pago fijo», «Sí, así», «Arranca ya»)
--
-- Que quien invita sea «anfitrión»: que vea a su gente y gane por ella. Quedó
-- así: $10.000 por cada persona que entró con su código y pagó completo y a
-- tiempo su primer crédito ($5.000 si fue de menos de $100.000), UNA vez por
-- persona, a su Nequi el primer lunes hábil del mes siguiente. Y que vea, de
-- quien lo autorizó, su primer nombre, qué le falta (nunca lo que escribió) y
-- si pagó a tiempo su primer crédito: nunca si debe ni si va tarde.
--
-- ---------------------------------------------------------------------------
-- LO QUE ESTO TRAE: LA SEGUNDA CASILLA DEL REGISTRO
--
-- Aparte, opcional y sin marcar: «Autorizo que Laura vea mi primer nombre y qué
-- datos me faltan. Nunca ve lo que escribí.» Se guarda con su versión y su
-- fecha (ver_nombre, ver_nombre_version, ver_nombre_en). La otra casilla (que
-- sepa cuando pague a tiempo mi primer crédito, para que le paguen) es la de
-- 20261125c (autoriza) y aquí no cambia.
--
-- LO QUE NO ESTÁ EN LA BASE, A PROPÓSITO:
--   · El pago. Lo manda Joan a mano (Nequi o TumiPay) y lo marca en su CRM:
--     vive en la ficha de la persona invitada. Aquí no hay saldo de nadie.
--   · Lo que ve quien invita. La base le sigue diciendo SOLO cuántos
--     (mi_codigo_de_invitar no cambia). El primer nombre y lo que falta los
--     arma el CRM de Joan con la ficha de cada persona, solo de quien marcó
--     esta casilla, y viajan en el paquete de quien invitó, como su garantía.
--
-- POR QUÉ FUNCIONES APARTE y no un cuarto parámetro de usar_codigo_de_invitar:
-- una firma nueva sobre el mismo nombre es una sobrecarga que PostgREST no sabe
-- resolver (lo que dicen 20260921_platachat_app y 20261019_el_estimado_viaja),
-- y reescribir las de 20261125c pisaría lo que tengan el día que esto se
-- corra. La página usa primero el código (funciona con o sin este archivo) y
-- después, si la persona marcó la casilla, llama a dejar_ver_mi_nombre. Si
-- algún día se vuelve a correr 20261125c, esto sigue igual: no comparte
-- ninguna función con él.
--
-- EL PERMISO LO DA LA PERSONA (Ley 1581, art. 9). Joan lo puede QUITAR si ella
-- lo pide, nunca ponerlo. Y si cambia quién la trajo, se apaga solo: era para
-- que la viera OTRA persona.
-- ===========================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
-- Antes de crear nada. Si falta algo, se para aquí y no se crea nada.
do $$
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null then
    raise exception 'Primero corre base/20261022d_el_equipo_con_la_clave_de_joan.sql. Este archivo va después. No se tocó nada.';
  end if;
  if to_regclass('public.invitados_con_codigo') is null
     or to_regclass('public.codigos_de_invitar') is null
     or to_regprocedure('public.usar_codigo_de_invitar(text, boolean, text)') is null
     or to_regprocedure('public.codigo_de_cliente_normalizado(text)') is null
     or to_regprocedure('public.invitado_corregir_joan(text, text, text, boolean)') is null then
    raise exception 'Primero corre base/20261125c_invitar_con_codigo.sql (el código de invitar). Este archivo va después. No se tocó nada.';
  end if;
  if to_regprocedure('public.celular_de_sesion()') is null
     or to_regprocedure('public.panel_es_dueno()') is null
     or to_regprocedure('public.clave_ok(text)') is null
     or to_regprocedure('public.solo_digitos(text)') is null then
    raise exception 'Falta celular_de_sesion, panel_es_dueno, clave_ok o solo_digitos. No se tocó nada.';
  end if;
end $$;

-- ====== 1. LA CASILLA, EN LA TABLA DE LOS INVITADOS ======
-- Apagada para todos los que ya estaban: nadie la marcó.
alter table public.invitados_con_codigo
  add column if not exists ver_nombre         boolean not null default false,  -- que quien invitó vea su primer nombre y qué le falta
  add column if not exists ver_nombre_version text,
  add column if not exists ver_nombre_en      timestamptz;

-- La tabla sigue como la dejó 20261125c: RLS encendida y CERO políticas.
alter table public.invitados_con_codigo enable row level security;
revoke all on public.invitados_con_codigo from public, anon, authenticated;

-- ====== 2. SI CAMBIA QUIÉN LA TRAJO, LA CASILLA SE APAGA SOLA ======
-- En la tabla y no en cada función: cualquier camino que cambie el código
-- (Joan corrigiéndolo a mano, o un código que cambie de nombre) la apaga, y no
-- hay que acordarse de hacerlo en cada lugar. 20261125c ya hace lo mismo con
-- el otro permiso dentro de invitado_corregir_joan.
create or replace function public.invitado_cambia_quien_lo_trajo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.codigo is distinct from old.codigo then
    new.ver_nombre         := false;
    new.ver_nombre_version := null;
    new.ver_nombre_en      := null;
  end if;
  return new;
end
$$;

drop trigger if exists apagar_nombre_si_cambia_quien_lo_trajo on public.invitados_con_codigo;
create trigger apagar_nombre_si_cambia_quien_lo_trajo
  before update of codigo on public.invitados_con_codigo
  for each row execute function public.invitado_cambia_quien_lo_trajo();

-- ====== 3. LO QUE HACE LA PERSONA NUEVA, CON SU CUENTA YA ABIERTA ======
-- Después de usar el código. Solo sobre su propia fila: no hay nada que
-- adivinar, así que no gasta el freno. Marcarla dos veces no cambia nada;
-- desmarcarla aquí no se puede (se pide, y lo hace Joan).
create or replace function public.dejar_ver_mi_nombre(p_codigo text, p_version text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_cel    text;
  v_codigo text;
  v_fila   public.invitados_con_codigo;
begin
  v_cel := public.celular_de_sesion();
  if v_cel is null or v_cel !~ '^3[0-9]{9}$' then
    return jsonb_build_object('ok', false, 'motivo', 'sesion');
  end if;
  select * into v_fila from public.invitados_con_codigo i where i.celular = v_cel;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'sin_codigo');
  end if;
  /* La casilla nombra a quien invitó. Si esta cuenta ya había entrado con el
     código de otra persona (gana el primero), el permiso no se le pasa a esa
     otra: no fue a ella a quien se lo dio. */
  v_codigo := public.codigo_de_cliente_normalizado(left(coalesce(p_codigo, ''), 200));
  if v_codigo is distinct from v_fila.codigo then
    return jsonb_build_object('ok', false, 'motivo', 'otro_codigo');
  end if;
  if not v_fila.ver_nombre then
    update public.invitados_con_codigo
       set ver_nombre = true, ver_nombre_version = left(coalesce(p_version, ''), 40), ver_nombre_en = now()
     where celular = v_cel;
  end if;
  return jsonb_build_object('ok', true, 'ver_nombre', true);
end
$$;

-- ====== 4. LO QUE VE JOAN: QUIÉN MARCÓ LA CASILLA ======
-- La misma respuesta por las dos puertas (la clave del CRM del computador y la
-- sesión del dueño en el celular), escrita una sola vez. Solo los que la
-- marcaron; el CRM las junta con la lista de 20261125c por el celular.
create or replace function public.permisos_de_nombre_interna()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ok', true,
    'nombres', coalesce((
      select jsonb_agg(jsonb_build_object(
               'celular', i.celular, 'codigo', i.codigo,
               'en', i.ver_nombre_en, 'version', i.ver_nombre_version) order by i.celular)
        from public.invitados_con_codigo i
       where i.ver_nombre), '[]'::jsonb))
$$;

create or replace function public.permisos_de_nombre_joan(p_clave text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.clave_ok(p_clave) then
    perform pg_sleep(1);
    raise exception 'clave de sincronización incorrecta';
  end if;
  return public.permisos_de_nombre_interna();
end
$$;

create or replace function public.panel_permisos_de_nombre()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.panel_es_dueno() then
    raise exception 'no autorizado';
  end if;
  return public.permisos_de_nombre_interna();
end
$$;

-- ====== 5. SI LA PERSONA PIDE QUITARLO ======
-- Lo hace Joan, con la clave del CRM. Ponerlo no se puede desde aquí: lo da
-- ella. El otro permiso (que sepa cuando pague) se quita con
-- invitado_corregir_joan, como antes.
create or replace function public.quitar_permiso_de_nombre_joan(p_clave text, p_celular text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_cel text;
begin
  if not public.clave_ok(p_clave) then
    perform pg_sleep(1);
    raise exception 'clave de sincronización incorrecta';
  end if;
  v_cel := right(public.solo_digitos(coalesce(p_celular, '')), 10);
  if v_cel !~ '^3[0-9]{9}$' then
    return jsonb_build_object('ok', false, 'motivo', 'celular');
  end if;
  update public.invitados_con_codigo
     set ver_nombre = false, ver_nombre_version = null, ver_nombre_en = null, corregido_en = now()
   where celular = v_cel and ver_nombre;
  return jsonb_build_object('ok', true, 'quitado', found);
end
$$;

-- ====== 6. LOS PERMISOS ======
-- Dos tiempos: revoke nombrando a public, anon y authenticated (Supabase le
-- concede EXECUTE a cada función nueva de public por su cuenta) y después el
-- grant justo.
revoke all on function public.invitado_cambia_quien_lo_trajo()          from public, anon, authenticated;
revoke all on function public.dejar_ver_mi_nombre(text, text)           from public, anon, authenticated;
revoke all on function public.permisos_de_nombre_interna()              from public, anon, authenticated;
revoke all on function public.permisos_de_nombre_joan(text)             from public, anon, authenticated;
revoke all on function public.panel_permisos_de_nombre()                from public, anon, authenticated;
revoke all on function public.quitar_permiso_de_nombre_joan(text, text) from public, anon, authenticated;

grant execute on function public.dejar_ver_mi_nombre(text, text)           to authenticated;
grant execute on function public.panel_permisos_de_nombre()                to authenticated;
grant execute on function public.permisos_de_nombre_joan(text)             to anon;
grant execute on function public.quitar_permiso_de_nombre_joan(text, text) to anon;

notify pgrst, 'reload schema';

-- ====== 7. LLAMARLAS UNA VEZ ======
-- PL/pgSQL compila el cuerpo en la PRIMERA LLAMADA: un error de escritura sale
-- hoy y no en el teléfono de una clienta. NUNCA raise exception aquí: el editor
-- corre el archivo en UNA transacción y eso revertiría lo de arriba.
do $$
declare
  j jsonb;
begin
  begin
    j := public.dejar_ver_mi_nombre('LAURA-7K2M', null);
    if (j ->> 'motivo') is distinct from 'sesion' then raise notice 'FALLA: dejar_ver_mi_nombre sin sesión contestó %', j; end if;
    j := public.permisos_de_nombre_interna();
    if jsonb_typeof(j -> 'nombres') is distinct from 'array' then raise notice 'FALLA: permisos_de_nombre_interna contestó %', j; end if;
  exception when others then
    raise notice 'FALLA: una función nueva no corre: %', sqlerrm;
  end;
end $$;

-- ====== 8. LA TABLA PARA JOAN ======
-- El editor no muestra los avisos: esto sí. Todas las filas en true. Es la
-- misma consulta de base/comprobar_20261127_anfitrion.sql.
select 1 as n, 'La casilla del nombre está en la tabla, y empieza apagada' as comprobacion,
       coalesce((select count(*) = 3 from information_schema.columns
                  where table_schema = 'public' and table_name = 'invitados_con_codigo'
                    and column_name in ('ver_nombre', 'ver_nombre_version', 'ver_nombre_en')), false)
       and coalesce((select c.is_nullable = 'NO' and c.column_default = 'false' from information_schema.columns c
                       where c.table_schema = 'public' and c.table_name = 'invitados_con_codigo'
                         and c.column_name = 'ver_nombre'), false) as ok
union all
select 2, 'La tabla sigue con RLS, sin ninguna política, y nadie la lee directamente',
       case when to_regclass('public.invitados_con_codigo') is null then false
            else coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.invitados_con_codigo')), false)
             and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = 'invitados_con_codigo')
             and not has_table_privilege('anon', 'public.invitados_con_codigo', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.invitados_con_codigo', 'select, insert, update, delete') end
union all
select 3, 'Dejar ver el nombre: solo con sesión de cliente',
       case when to_regprocedure('public.dejar_ver_mi_nombre(text, text)') is null then false
            else has_function_privilege('authenticated', 'public.dejar_ver_mi_nombre(text, text)', 'execute')
             and not has_function_privilege('anon', 'public.dejar_ver_mi_nombre(text, text)', 'execute') end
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
                 and not has_function_privilege('anon', 'public.panel_permisos_de_nombre()', 'execute') end
union all
select 5, 'Sin sesión no se deja ver ningún nombre (y compila)',
       case when to_regprocedure('public.dejar_ver_mi_nombre(text, text)') is null then false
            else coalesce((public.dejar_ver_mi_nombre('LAURA-7K2M', null) ->> 'motivo') = 'sesion', false) end
union all
select 6, 'Si cambia quién lo trajo, la casilla se apaga sola',
       exists (select 1 from pg_trigger t
                where t.tgname = 'apagar_nombre_si_cambia_quien_lo_trajo' and not t.tgisinternal
                  and t.tgrelid = to_regclass('public.invitados_con_codigo') and t.tgenabled <> 'D')
union all
select 7, 'A quien invita la base le sigue diciendo solo cuántos',
       coalesce((select position('ver_nombre' in p.prosrc) = 0 and position('nombre''' in p.prosrc) = 0
                        and position('registros' in p.prosrc) = 0 and position('''entraron''' in p.prosrc) > 0
                   from pg_proc p where p.oid = to_regprocedure('public.mi_codigo_de_invitar()')), false)
union all
select 8, 'Una sola función con cada nombre (PostgREST no escoge entre dos)',
       coalesce((select count(*) = 6 and count(distinct p.proname) = 6
                   from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public'
                    and p.proname in ('usar_codigo_de_invitar', 'dejar_ver_mi_nombre', 'permisos_de_nombre_interna',
                                      'permisos_de_nombre_joan', 'panel_permisos_de_nombre', 'quitar_permiso_de_nombre_joan')), false)
order by 1;
