-- ===========================================================================
-- LA SESIÓN DEL EQUIPO DURA 24 HORAS, TAMBIÉN EN LA NUBE
-- 24 de diciembre de 2026.
--
-- PARA JOAN: Supabase → SQL Editor → New query → pegar TODO este archivo →
-- Run. Se puede correr dos veces. No cambia ningún dato ni saca a nadie que
-- haya entrado hoy. Al final sale UNA TABLA: todas las filas de la columna «ok»
-- tienen que decir true.
--
-- ---------------------------------------------------------------------------
-- QUÉ CAMBIA
--
-- La puerta del equipo cuenta 24 horas desde que la persona escribe su
-- contraseña (panel/crm.html, «LA SESIÓN DURA 24 HORAS»). Desde hoy la nube
-- cuenta las mismas: las funciones del equipo contestan mientras ESA sesión siga
-- abierta en Supabase y no hayan pasado las 24 horas. Con «Salir ahora», o cuando
-- Joan le pone otra clave, dejan de contestar en el acto.
--
-- Se mira la sesión (auth.sessions, por el session_id del permiso) y no la hora
-- del permiso: renovarlo no la alarga. Van 15 minutos de margen para que la
-- puerta del CRM, que avisa con palabras, llegue siempre primero.
--
-- Contesta 401 (PT401), que es lo que el CRM ya entiende por «se cerró tu sesión».
-- Lo de los clientes no se toca: quien además es cliente sigue con su cuenta.
-- ===========================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
do $$
declare src text;
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null then
    raise exception 'Falta base/20261022d_el_equipo_con_la_clave_de_joan.sql. No se tocó nada.';
  end if;
  select p.prosrc into src from pg_proc p where p.oid = 'public.celular_del_equipo_de_sesion()'::regprocedure;
  if position('claves_equipo' in src) = 0 or position('30 seconds' in src) = 0 then
    raise exception 'celular_del_equipo_de_sesion no es la que este archivo espera: avísale a Claude. No se tocó nada.';
  end if;
  if (select count(*) from pg_attribute a where a.attrelid = to_regclass('auth.sessions') and a.attname in ('id', 'user_id', 'created_at') and not a.attisdropped) <> 3 then
    raise exception 'La tabla de sesiones de Supabase cambió de forma: avísale a Claude. No se tocó nada.';
  end if;
end $$;

-- ====== 1. QUIÉN ES DEL EQUIPO EN ESTA SESIÓN ======
-- La de base/20261022d §1, letra por letra, y al final lo nuevo.
create or replace function public.celular_del_equipo_de_sesion()
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  cel     text;
  creada  timestamptz;
  clave   timestamptz;
  emitido timestamptz;
  abierta timestamptz;
begin
  cel := public.celular_de_sesion();
  if cel is null then return null; end if;
  -- No es de nadie del equipo: nada cambia (las funciones del equipo no le
  -- encuentran puesto, como siempre).
  if not exists (select 1 from public.equipo e where e.celular = right(cel, 10)) then
    return cel;
  end if;
  -- Es de un puesto: la cuenta de ESTA sesión (por su id, no por el correo
  -- del token) y cuándo nació.
  select u.created_at into creada
    from auth.users u
   where u.id = auth.uid()
     and lower(u.email) = '57' || right(cel, 10) || '@tugarantia.net';
  if creada is null then return null; end if;
  -- La última clave de Joan para ese celular, y tiene que ser de DESPUÉS de
  -- que naciera esta cuenta.
  select max(c.cuando) into clave from public.claves_equipo c where c.celular = right(cel, 10);
  if clave is null or clave < creada then return null; end if;
  -- Y la sesión, de después de esa clave. 30 segundos de gracia por la
  -- diferencia de relojes entre Auth y la base.
  begin
    emitido := to_timestamp(nullif(auth.jwt() ->> 'iat', '')::double precision);
  exception when others then
    emitido := null;
  end;
  if emitido is null or emitido < clave - interval '30 seconds' then return null; end if;
  -- 24-dic-2026 — abierta todavía, y de hoy.
  begin
    select s.created_at into abierta
      from auth.sessions s
     where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
       and s.user_id = auth.uid();
  exception when invalid_text_representation then
    abierta := null;
  end;
  if abierta is null or abierta < now() - interval '24 hours 15 minutes' then
    raise sqlstate 'PT401' using message = 'JWT expired',
      detail = 'La sesión del equipo dura 24 horas: vuelve a entrar con tu celular y tu contraseña.';
  end if;
  return cel;
end
$$;
comment on function public.celular_del_equipo_de_sesion() is
  '24-dic-2026: el celular de la sesión para las funciones del equipo. Si es de alguien del equipo, solo con la clave de Joan (claves_equipo) puesta después de crear la cuenta, y con esa sesión abierta y de menos de 24 horas.';
revoke all on function public.celular_del_equipo_de_sesion() from public, anon, authenticated;

-- ====== 2. LA COMPROBACIÓN ======
with f as (
  select p.oid, p.prosrc, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '') as conf
    from pg_proc p where p.oid = 'public.celular_del_equipo_de_sesion()'::regprocedure
)
select * from (
  select 1 as n, 'La nube mira que la sesión del equipo siga abierta y sea de hoy' as que,
         position('auth.sessions' in f.prosrc) > 0 and position('24 hours 15 minutes' in f.prosrc) > 0 as ok from f
  union all
  select 2, 'Sigue pidiendo la clave de Joan, puesta después de crear la cuenta',
         position('claves_equipo' in f.prosrc) > 0 and position('clave < creada' in f.prosrc) > 0 from f
  union all
  select 3, 'Corre con el permiso de su dueño y con las carpetas fijas', f.prosecdef and f.conf like 'search_path=%' from f
  union all
  select 4, 'Nadie la puede llamar desde afuera',
         not has_function_privilege('anon', f.oid, 'execute') and not has_function_privilege('authenticated', f.oid, 'execute') from f
  union all
  select 5, 'Puede leer la tabla de sesiones de Supabase',
         has_table_privilege((select p.proowner from pg_proc p where p.oid = f.oid), 'auth.sessions', 'select') from f
) t order by n;
