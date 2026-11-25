-- ===========================================================================
-- INVITAR CON CÓDIGO: QUIÉN TRAJO A QUIÉN
-- 25 de noviembre de 2026. Rama invitar-codigo.
--
-- PARA JOAN: Supabase → SQL Editor → New query → pegar TODO este archivo →
-- Run. Se puede correr dos veces: crea dos tablas nuevas, sus funciones y un
-- disparador; no toca ninguna fila ni ninguna función que ya exista. Al final
-- sale UNA TABLA con una fila por comprobación y una columna «ok»: todas
-- tienen que decir true. Después: Settings → API → «Reload schema».
-- Para volver a mirar otro día sin cambiar nada:
-- base/comprobar_20261125c_invitar_con_codigo.sql.
--
-- Va DESPUÉS de base/20261007_una_puerta.sql (cuenta_de_celular,
-- celular_es_de_una_ficha) y de base/20261022d. Se puede correr antes o después
-- de las cadenas (20261115 a 20261117) y de base/TODO-PENDIENTE-25-NOV.sql (los
-- extractos, las solicitudes en el celular y el chat con la sesión): no comparte
-- nada con ellos.
--
-- ---------------------------------------------------------------------------
-- LO QUE PIDIÓ JOAN (24-nov-2026, y «Sí, constrúyelo» el 25)
--
-- «que para invitar pueda yo ver en el admin quién invitó a quién; quiero que
-- el link de invitación o un código que le dé una persona, para que se le
-- active al nuevo cliente 50.000 de cupo automáticamente».
--
-- ---------------------------------------------------------------------------
-- LO QUE YA HABÍA, Y POR QUÉ NO SERVÍA
--
-- Los códigos TG-XXXX-XXXX de base/supabase.sql (invitaciones) son de UN SOLO
-- USO, los crea Joan uno por uno, y desde el 7-oct no se canjean (una sola
-- puerta). No dicen de quién son. Esto es otra cosa: un código POR CLIENTE, que
-- sirve varias veces, con su primer nombre adelante (LAURA-7K2M) para que se
-- pueda dictar por teléfono y para que la persona nueva vea de parte de quién
-- viene. Se dejan las dos tablas viejas como están.
--
-- POR QUÉ EL CÓDIGO NO VIAJA EN EL REGISTRO. registrar_abierto guarda a lo sumo
-- 40 pares de p_datos, y play/ ya manda 39: el 41 se pierde EN SILENCIO, y el
-- último hoy es autorizacion_version. Por eso el código se anota aparte, con
-- la sesión de la persona, después de que su cuenta existe.
--
-- A QUIÉN SE ATA UN CÓDIGO. Al número de la ficha del CRM (CL-0001), que el
-- paquete de la nube ya trae en datos->'socio'->>'codigo' y que no se reusa
-- nunca (el contador solo suma). No a la cédula ni al celular de la fila: esa
-- llave cambia el día que Joan le carga la cédula a una ficha que subía por
-- celular, y el código se habría quedado atado a nadie.
--
-- ---------------------------------------------------------------------------
-- LO QUE ESTO NO LE DICE A NADIE
--
--   · A quien invita: ni nombres, ni si pagaron, ni si los aprobaron. Solo
--     cuántas personas terminaron su registro con su código (decisión del
--     29-sep y del 13-nov; Ley 2300, art. 4).
--   · A quien tiene una cuenta y prueba códigos: si un celular ya es de un
--     cliente. A quien ya era cliente se le contesta LO MISMO que a uno nuevo, y
--     la cuenta de quien invita sube igual; la marca (ya_era_cliente) solo la
--     ve Joan. Sin eso, mandarle el código a un conocido servía para averiguar
--     si ya le debe a alguien.
--   · A la llave pública: nada. codigo_de_invitar_vale contesta sí o no, con
--     freno, y no dice de quién es el código.
--
-- EL FRENO. Adivinar un código es probar 4 caracteres de 32 con el primer
-- nombre bien puesto. Se cuentan los fallos de TODOS juntos (60 cada 15
-- minutos, como canjear_invitacion) y además los de cada cuenta (8 cada 15
-- minutos). Y acertar no da plata: los $50.000 son cupo, y la plata la entrega
-- Joan después de mirar.
--
-- EL PERMISO DE LA PERSONA NUEVA (autoriza) es aparte, opcional y sin marcar:
-- «Autorizo que Laura sepa que ya pagué mi primer crédito, para que reciba su
-- descuento». Sin él, quien invita no recibe descuento por esa persona; el
-- crédito de la persona no cambia. Se guarda con su versión y su fecha, y Joan
-- lo puede QUITAR si la persona lo pide; nunca ponerlo por ella (Ley 1581,
-- art. 9: lo da el titular).
--
-- PARA APAGAR UN CÓDIGO (si alguien lo publica en un grupo):
-- codigo_de_invitar_apagar_joan. Apagado contesta igual que uno que no existe.
-- ===========================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
-- Antes de crear nada. Si falta algo, se para aquí y no se crea nada.
do $$
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null then
    raise exception 'Primero corre base/20261022d_el_equipo_con_la_clave_de_joan.sql. Este archivo va después. No se tocó nada.';
  end if;
  if to_regprocedure('public.celular_de_sesion()') is null then
    raise exception 'Falta public.celular_de_sesion (base/20260911_gerente_y_whatsapp.sql). No se tocó nada.';
  end if;
  if to_regprocedure('public.cuenta_de_celular(text)') is null
     or to_regprocedure('public.celular_es_de_una_ficha(text)') is null then
    raise exception 'Faltan cuenta_de_celular o celular_es_de_una_ficha (base/20261007_una_puerta.sql). No se tocó nada.';
  end if;
  if to_regprocedure('public.panel_es_dueno()') is null then
    raise exception 'Falta public.panel_es_dueno (base/20260811_panel_nube.sql). No se tocó nada.';
  end if;
  if to_regprocedure('public.clave_ok(text)') is null
     or to_regprocedure('public.puede_intentar_tope(text, integer)') is null
     or to_regprocedure('public.anotar_fallo(text)') is null
     or to_regprocedure('public.solo_digitos(text)') is null
     or to_regclass('public.registros') is null
     or to_regclass('public.socios_historial') is null then
    raise exception 'Falta algo de base/supabase.sql (clave_ok, puede_intentar_tope, anotar_fallo, solo_digitos, registros o socios_historial). No se tocó nada.';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'socios_historial'
                    and column_name = 'auth_celular') then
    raise exception 'Falta la columna socios_historial.auth_celular (base/20260914b_tres_canales.sql). No se tocó nada.';
  end if;
end $$;

-- ====== 1. LAS DOS TABLAS ======
-- Un código por ficha, y una fila por persona que entró con uno. RLS encendida
-- y CERO políticas: nadie las lee ni las escribe directamente, ni con la llave
-- pública ni con una sesión. Todo pasa por las funciones de abajo.
create table if not exists public.codigos_de_invitar (
  codigo     text primary key,                 -- LAURA-7K2M, siempre normalizado
  socio      text not null unique,             -- CL-0001, el número de su ficha
  activo     boolean not null default true,
  creado_por text not null default 'cliente',  -- 'cliente' (lo pidió en la app) o 'joan' (desde el CRM)
  creado_en  timestamptz not null default now()
);

create table if not exists public.invitados_con_codigo (
  celular          text primary key,           -- el de la sesión: diez dígitos
  codigo           text not null references public.codigos_de_invitar (codigo) on update cascade,
  en               timestamptz not null default now(),
  autoriza         boolean not null default false,  -- que quien invitó sepa que pagó el primero
  autoriza_version text,
  autoriza_en      timestamptz,
  ya_era_cliente   boolean not null default false,  -- solo la ve Joan
  cuenta_de        timestamptz,                     -- cuándo se abrió su cuenta: si es de días antes, Joan lo ve
  corregido_en     timestamptz,                     -- la puso o la cambió Joan a mano
  constraint invitado_celular_bien check (celular ~ '^3[0-9]{9}$')
);
create index if not exists invitados_con_codigo_por_codigo on public.invitados_con_codigo (codigo, en desc);

alter table public.codigos_de_invitar    enable row level security;
alter table public.invitados_con_codigo  enable row level security;
revoke all on public.codigos_de_invitar   from public, anon, authenticated;
revoke all on public.invitados_con_codigo from public, anon, authenticated;

-- ====== 2. EL CÓDIGO: CÓMO SE ESCRIBE Y CÓMO NACE ======
-- La MISMA normalización que app/invitar.js (normalizar): una prueba las
-- compara. Se quitan tildes, espacios, guiones de cualquier clase y
-- minúsculas; los últimos cuatro caracteres son la cola, y en la cola se
-- traducen los que la gente confunde al dictar (I y L son 1, O es 0, U es V).
-- La cola lleva al menos un número y una letra, como las que nacen abajo.
-- Las tildes se quitan ANTES de upper(): con la intercalación «C» upper() no
-- sube la á, y el mismo código daría dos respuestas según el servidor.
create or replace function public.codigo_de_cliente_normalizado(t text)
returns text
language sql
immutable
set search_path = public
as $$
  with limpio as (
    select regexp_replace(
             upper(translate(coalesce(t, ''),
               'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
               'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC')),
             '[^A-Z0-9]', '', 'g') as x
  ), partes as (
    select left(x, length(x) - 4)                 as v_nombre,
           translate(right(x, 4), 'ILOU', '110V') as v_cola
      from limpio
     where length(x) between 6 and 14
  )
  select case when v_nombre ~ '^[A-Z]{2,10}$' and v_cola ~ '^[0-9A-HJKMNP-TV-Z]{4}$'
               and v_cola ~ '[0-9]' and v_cola ~ '[A-Z]'
              then v_nombre || '-' || v_cola end
    from partes
$$;

-- Un código nuevo para ese nombre. INTERNA. El azar es gen_random_uuid
-- (criptográfico, como codigo_invitacion_nuevo) y se usan sus cuatro primeros
-- bytes, que no traen bits fijos; 256 es múltiplo de 32, así que ninguna letra
-- sale más que otra. Con al menos un número y una letra, para que la cola no
-- forme una palabra ni parezca un año.
create or replace function public.codigo_de_cliente_nuevo(p_nombre text)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_alfabeto constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_nombre   text;
  v_pedazo   text;
  v_bytes    bytea;
  v_cola     text;
  v_codigo   text;
begin
  foreach v_pedazo in array regexp_split_to_array(
      btrim(translate(coalesce(p_nombre, ''),
        'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
        'aaaaaeeeeiiiiooooouuuuncAAAAAEEEEIIIIOOOOOUUUUNC')), '\s+')
  loop
    v_pedazo := regexp_replace(upper(v_pedazo), '[^A-Z]', '', 'g');
    if length(v_pedazo) >= 2 then
      v_nombre := left(v_pedazo, 10);
      exit;
    end if;
  end loop;
  v_nombre := coalesce(v_nombre, 'AMIGO');   -- una ficha sin nombre legible

  for i in 1..80 loop
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_cola := '';
    for k in 0..3 loop
      v_cola := v_cola || substr(v_alfabeto, (get_byte(v_bytes, k) % 32) + 1, 1);
    end loop;
    continue when v_cola !~ '[0-9]' or v_cola !~ '[A-Z]';
    v_codigo := v_nombre || '-' || v_cola;
    if not exists (select 1 from public.codigos_de_invitar c where c.codigo = v_codigo) then
      return v_codigo;
    end if;
  end loop;
  return null;
end
$$;

-- El código de esa ficha; si no tiene, se crea. INTERNA. Con dos llamadas a la
-- vez gana una sola (socio es único) y las dos contestan el mismo código.
create or replace function public.codigo_de_la_ficha(p_socio text, p_nombre text, p_por text)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if coalesce(p_socio, '') !~ '^CL-[0-9]{4,6}$' or p_socio ~ '^CL-0+$' then
    return null;
  end if;
  select c.codigo into v_codigo from public.codigos_de_invitar c where c.socio = p_socio;
  if found then return v_codigo; end if;

  for i in 1..5 loop
    v_codigo := public.codigo_de_cliente_nuevo(p_nombre);
    exit when v_codigo is null;
    insert into public.codigos_de_invitar (codigo, socio, creado_por)
    values (v_codigo, p_socio, case when p_por = 'joan' then 'joan' else 'cliente' end)
    on conflict do nothing;
    select c.codigo into v_codigo from public.codigos_de_invitar c where c.socio = p_socio;
    if found then return v_codigo; end if;
  end loop;
  return null;
end
$$;

-- ====== 3. LO QUE PREGUNTA LA PÁGINA (sin sesión): ¿ESE CÓDIGO SIRVE? ======
-- Solo sí o no. Con el freno de todos juntos: 60 fallos cada 15 minutos. Pasado
-- el freno contesta 'espera' y no mira la tabla; la página lo guarda y lo
-- comprueba al terminar el registro, con la cuenta ya abierta.
create or replace function public.codigo_de_invitar_vale(p_codigo text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if not public.puede_intentar_tope('invc:*', 60) then
    return jsonb_build_object('ok', false, 'motivo', 'espera');
  end if;
  v_codigo := public.codigo_de_cliente_normalizado(left(coalesce(p_codigo, ''), 200));
  if v_codigo is not null
     and exists (select 1 from public.codigos_de_invitar c where c.codigo = v_codigo and c.activo) then
    return jsonb_build_object('ok', true, 'vale', true);
  end if;
  perform public.anotar_fallo('invc:*');
  return jsonb_build_object('ok', true, 'vale', false);
end
$$;

-- ====== 4. LO QUE HACE LA PERSONA NUEVA, CON SU CUENTA YA ABIERTA ======
-- Gana el PRIMER código: si vuelve a llamarse (la red se cayó y el teléfono
-- reintenta, o escribió otro) no cambia nada y contesta ok. Nunca lanza un
-- error después de anotar un fallo: un raise desharía el fallo.
create or replace function public.usar_codigo_de_invitar(
  p_codigo text, p_autoriza boolean default false, p_version text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_cel     text;
  v_codigo  text;
  v_socio   text;
  v_mi      text;
  v_junta   boolean := false;
  v_cuenta  timestamptz;
  v_fila    public.invitados_con_codigo;
  v_nueva   boolean := false;
begin
  v_cel := public.celular_de_sesion();
  if v_cel is null or v_cel !~ '^3[0-9]{9}$' then
    return jsonb_build_object('ok', false, 'motivo', 'sesion');
  end if;

  /* Lo que ya tenía se mira ANTES que el freno: quien reintenta lo suyo no
     tiene por qué esperar a que se le pase el freno a otro. */
  select * into v_fila from public.invitados_con_codigo i where i.celular = v_cel;

  if not found then
    if not public.puede_intentar_tope('invu:' || v_cel, 8)
       or not public.puede_intentar_tope('invc:*', 60) then
      return jsonb_build_object('ok', false, 'motivo', 'espera');
    end if;
  end if;

  v_codigo := public.codigo_de_cliente_normalizado(left(coalesce(p_codigo, ''), 200));

  if v_fila.celular is null then
    if v_codigo is not null then
      select c.socio into v_socio
        from public.codigos_de_invitar c
       where c.codigo = v_codigo and c.activo;
    end if;
    if v_socio is null then
      perform public.anotar_fallo('invu:' || v_cel);
      perform public.anotar_fallo('invc:*');
      return jsonb_build_object('ok', false, 'motivo', 'codigo');
    end if;

    /* El código propio no sirve: ni con la cuenta junta a esa ficha, ni con el
       celular de esa ficha aunque todavía no esté junta. */
    select s.datos -> 'socio' ->> 'codigo' into v_mi
      from public.socios_historial s
     where s.auth_vinculada_en is not null and s.auth_celular = v_cel
     order by s.actualizado_en desc
     limit 1;
    v_junta := found;
    if v_mi = v_socio or exists (
         select 1 from public.socios_historial s
          where s.datos -> 'socio' ->> 'codigo' = v_socio
            and (s.cedula = v_cel or right(coalesce(s.celular, ''), 10) = v_cel)) then
      return jsonb_build_object('ok', false, 'motivo', 'propio');
    end if;

    select c.creada_en into v_cuenta from public.cuenta_de_celular(v_cel) c;

    insert into public.invitados_con_codigo
      (celular, codigo, autoriza, autoriza_version, autoriza_en, ya_era_cliente, cuenta_de)
    values
      (v_cel, v_codigo, coalesce(p_autoriza, false),
       case when coalesce(p_autoriza, false) then left(coalesce(p_version, ''), 40) end,
       case when coalesce(p_autoriza, false) then now() end,
       v_junta or public.celular_es_de_una_ficha(v_cel),
       v_cuenta)
    on conflict (celular) do nothing;
    v_nueva := found;

    select * into v_fila from public.invitados_con_codigo i where i.celular = v_cel;
  end if;

  /* El mismo código otra vez, ahora con el permiso: se anota. Al revés no: no
     marcar la casilla en un reintento no quita un permiso ya dado (para
     quitarlo se pide, y lo hace Joan). */
  if not v_nueva and coalesce(p_autoriza, false) and not v_fila.autoriza and v_fila.codigo = v_codigo then
    update public.invitados_con_codigo
       set autoriza = true, autoriza_version = left(coalesce(p_version, ''), 40), autoriza_en = now()
     where celular = v_cel;
    v_fila.autoriza := true;
  end if;

  return jsonb_build_object('ok', true, 'codigo', v_fila.codigo, 'autoriza', v_fila.autoriza,
                            'nueva', v_nueva,
                            'ya_tenia_otro', v_codigo is distinct from v_fila.codigo);
end
$$;

-- Lo que quedó de ESA cuenta, para pintarlo. Nada de otra persona.
create or replace function public.mi_invitacion()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cel  text;
  v_fila public.invitados_con_codigo;
begin
  v_cel := public.celular_de_sesion();
  if v_cel is null then
    return jsonb_build_object('ok', false);
  end if;
  select * into v_fila from public.invitados_con_codigo i where i.celular = v_cel;
  if not found then
    return jsonb_build_object('ok', true, 'invitacion', null);
  end if;
  return jsonb_build_object('ok', true, 'invitacion', jsonb_build_object(
    'codigo', v_fila.codigo, 'autoriza', v_fila.autoriza, 'en', v_fila.en));
end
$$;

-- ====== 5. LO QUE VE QUIEN INVITA: SU CÓDIGO Y CUÁNTOS ENTRARON ======
-- Solo con la cuenta junta a su ficha (sin ficha no hay a quién atar el
-- código). Cuenta a TODOS los que terminaron con su código, también a los que
-- ya eran clientes: si no los contara, el número le diría quién ya lo era.
create or replace function public.mi_codigo_de_invitar()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_cel    text;
  v_socio  text;
  v_nombre text;
  v_codigo text;
  v_activo boolean;
  v_n      integer := 0;
begin
  v_cel := public.celular_de_sesion();
  if v_cel is null then
    return jsonb_build_object('ok', false, 'motivo', 'sesion');
  end if;
  select s.datos -> 'socio' ->> 'codigo', s.nombre into v_socio, v_nombre
    from public.socios_historial s
   where s.auth_vinculada_en is not null and s.auth_celular = v_cel
   order by s.actualizado_en desc
   limit 1;
  v_codigo := public.codigo_de_la_ficha(v_socio, v_nombre, 'cliente');
  if v_codigo is null then
    return jsonb_build_object('ok', false, 'motivo', 'sin_ficha');
  end if;
  select c.activo into v_activo from public.codigos_de_invitar c where c.codigo = v_codigo;
  select count(*) into v_n from public.invitados_con_codigo i where i.codigo = v_codigo;
  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'activo', coalesce(v_activo, true), 'entraron', v_n);
end
$$;

-- ====== 6. LO QUE VE Y HACE JOAN ======
-- La misma respuesta por las dos puertas (la clave del CRM del computador y la
-- sesión del dueño en el celular), escrita una sola vez.
create or replace function public.invitaciones_interna()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ok', true,
    'ahora', now(),
    'codigos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'codigo', c.codigo, 'socio', c.socio, 'activo', c.activo,
               'por', c.creado_por, 'creado_en', c.creado_en) order by c.creado_en desc, c.codigo)
        from public.codigos_de_invitar c), '[]'::jsonb),
    'invitados', coalesce((
      select jsonb_agg(jsonb_build_object(
               'celular', i.celular, 'codigo', i.codigo, 'en', i.en,
               'autoriza', i.autoriza, 'autoriza_en', i.autoriza_en,
               'autoriza_version', i.autoriza_version,
               'ya_era_cliente', i.ya_era_cliente, 'cuenta_de', i.cuenta_de,
               'corregido_en', i.corregido_en,
               'nombre', r.nombre, 'registro', r.id, 'registro_en', r.creado_en,
               'registro_estado', r.estado) order by i.en desc, i.celular)
        from public.invitados_con_codigo i
        left join lateral (
          select g.id, g.nombre, g.creado_en, g.estado
            from public.registros g
           where right(public.solo_digitos(coalesce(g.telefono, '')), 10) = i.celular
           order by g.creado_en desc, g.id desc
           limit 1) r on true), '[]'::jsonb),
    -- Cuántas personas distintas se registraron sin código desde que nació el
    -- primero. Cada celular una vez: los reintentos no inflan.
    'solos', coalesce((
      select count(distinct right(public.solo_digitos(coalesce(g.telefono, '')), 10))
        from public.registros g
       where g.creado_en >= (select min(c.creado_en) from public.codigos_de_invitar c)
         and not exists (select 1 from public.invitados_con_codigo i
                          where i.celular = right(public.solo_digitos(coalesce(g.telefono, '')), 10))), 0))
$$;

create or replace function public.invitaciones_joan(p_clave text)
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
  return public.invitaciones_interna();
end
$$;

create or replace function public.panel_invitaciones()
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
  return public.invitaciones_interna();
end
$$;

-- El código de los clientes que Joan le diga (los que todavía no han abierto la
-- app): [{"socio":"CL-0001","nombre":"Laura Gómez"}, …]. Crea los que falten y
-- devuelve los de todos. Máximo 300 por llamada.
create or replace function public.codigos_de_invitar_joan(p_clave text, p_socios jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_fila   jsonb;
  v_salida jsonb := '[]'::jsonb;
  v_codigo text;
  v_n      integer := 0;
begin
  if not public.clave_ok(p_clave) then
    perform pg_sleep(1);
    raise exception 'clave de sincronización incorrecta';
  end if;
  if p_socios is null or jsonb_typeof(p_socios) <> 'array' then
    return jsonb_build_object('ok', false, 'motivo', 'lista');
  end if;
  for v_fila in select x from jsonb_array_elements(p_socios) x loop
    exit when v_n >= 300;
    v_n := v_n + 1;
    if jsonb_typeof(v_fila) = 'object' then
      v_codigo := public.codigo_de_la_ficha(v_fila ->> 'socio', v_fila ->> 'nombre', 'joan');
      if v_codigo is not null then
        v_salida := v_salida || jsonb_build_object('socio', v_fila ->> 'socio', 'codigo', v_codigo);
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'codigos', v_salida);
end
$$;

-- Apagar o volver a encender un código. Apagado contesta como si no existiera:
-- los que ya entraron con él se quedan.
create or replace function public.codigo_de_invitar_apagar_joan(p_clave text, p_codigo text, p_activo boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if not public.clave_ok(p_clave) then
    perform pg_sleep(1);
    raise exception 'clave de sincronización incorrecta';
  end if;
  v_codigo := public.codigo_de_cliente_normalizado(p_codigo);
  update public.codigos_de_invitar set activo = coalesce(p_activo, true) where codigo = v_codigo;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'codigo');
  end if;
  return jsonb_build_object('ok', true, 'codigo', v_codigo, 'activo', coalesce(p_activo, true));
end
$$;

-- Corregir a mano quién trajo a quién. Con p_codigo en null o vacío se quita
-- (nadie lo trajo). p_quitar_permiso borra el permiso de la persona; ponerlo no
-- se puede desde aquí: lo da ella.
create or replace function public.invitado_corregir_joan(
  p_clave text, p_celular text, p_codigo text default null, p_quitar_permiso boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_cel    text;
  v_codigo text;
  v_cuenta timestamptz;
begin
  if not public.clave_ok(p_clave) then
    perform pg_sleep(1);
    raise exception 'clave de sincronización incorrecta';
  end if;
  v_cel := right(public.solo_digitos(coalesce(p_celular, '')), 10);
  if v_cel !~ '^3[0-9]{9}$' then
    return jsonb_build_object('ok', false, 'motivo', 'celular');
  end if;

  if btrim(coalesce(p_codigo, '')) = '' then
    delete from public.invitados_con_codigo where celular = v_cel;
    return jsonb_build_object('ok', true, 'quitado', found);
  end if;

  v_codigo := public.codigo_de_cliente_normalizado(p_codigo);
  if v_codigo is null
     or not exists (select 1 from public.codigos_de_invitar c where c.codigo = v_codigo) then
    return jsonb_build_object('ok', false, 'motivo', 'codigo');
  end if;
  select c.creada_en into v_cuenta from public.cuenta_de_celular(v_cel) c;
  insert into public.invitados_con_codigo (celular, codigo, ya_era_cliente, cuenta_de, corregido_en)
  values (v_cel, v_codigo, false, v_cuenta, now())
  on conflict (celular) do update set
    /* El permiso dado fue para que lo supiera OTRA persona: si cambia quién
       trajo a quién, ese permiso ya no vale. */
    autoriza         = case when invitados_con_codigo.codigo = excluded.codigo
                             and not coalesce(p_quitar_permiso, false)
                            then invitados_con_codigo.autoriza else false end,
    autoriza_version = case when invitados_con_codigo.codigo = excluded.codigo
                             and not coalesce(p_quitar_permiso, false)
                            then invitados_con_codigo.autoriza_version end,
    autoriza_en      = case when invitados_con_codigo.codigo = excluded.codigo
                             and not coalesce(p_quitar_permiso, false)
                            then invitados_con_codigo.autoriza_en end,
    codigo           = excluded.codigo,
    corregido_en     = now();
  return jsonb_build_object('ok', true, 'celular', v_cel, 'codigo', v_codigo);
end
$$;

-- ====== 7. UNA CUENTA BORRADA NO DEJA RASTRO DE QUIÉN LA TRAJO ======
-- Si se borra la cuenta y otra persona se registra con ese número, no puede
-- heredar el código de la anterior. Nunca impide borrar. El disparador es otro
-- (no se toca cuenta_borrada_desvincula, que está probada).
create or replace function public.cuenta_borrada_suelta_invitacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cel text;
begin
  v_cel := substring(lower(coalesce(old.email, '')) from '^57([0-9]{10})@tugarantia\.net$');
  if v_cel is not null then
    delete from public.invitados_con_codigo where celular = v_cel;
  end if;
  return old;
exception when others then
  return old;
end
$$;

do $$
begin
  execute 'drop trigger if exists soltar_invitacion_al_borrar on auth.users';
  execute 'create trigger soltar_invitacion_al_borrar after delete on auth.users '
       || 'for each row execute function public.cuenta_borrada_suelta_invitacion()';
exception when others then
  raise notice 'FALTA: no pude poner el disparador sobre auth.users (%). Lo demás quedó.', sqlerrm;
end $$;

-- ====== 8. LOS PERMISOS ======
-- Dos tiempos: revoke nombrando a public, anon y authenticated (Supabase le
-- concede EXECUTE a cada función nueva de public por su cuenta) y después el
-- grant justo.
revoke all on function public.codigo_de_cliente_normalizado(text)                  from public, anon, authenticated;
revoke all on function public.codigo_de_cliente_nuevo(text)                        from public, anon, authenticated;
revoke all on function public.codigo_de_la_ficha(text, text, text)                 from public, anon, authenticated;
revoke all on function public.invitaciones_interna()                               from public, anon, authenticated;
revoke all on function public.cuenta_borrada_suelta_invitacion()                   from public, anon, authenticated;
revoke all on function public.codigo_de_invitar_vale(text)                         from public, anon, authenticated;
revoke all on function public.usar_codigo_de_invitar(text, boolean, text)          from public, anon, authenticated;
revoke all on function public.mi_invitacion()                                      from public, anon, authenticated;
revoke all on function public.mi_codigo_de_invitar()                               from public, anon, authenticated;
revoke all on function public.invitaciones_joan(text)                              from public, anon, authenticated;
revoke all on function public.panel_invitaciones()                                 from public, anon, authenticated;
revoke all on function public.codigos_de_invitar_joan(text, jsonb)                 from public, anon, authenticated;
revoke all on function public.codigo_de_invitar_apagar_joan(text, text, boolean)   from public, anon, authenticated;
revoke all on function public.invitado_corregir_joan(text, text, text, boolean)    from public, anon, authenticated;

grant execute on function public.codigo_de_invitar_vale(text)                       to anon, authenticated;
grant execute on function public.usar_codigo_de_invitar(text, boolean, text)        to authenticated;
grant execute on function public.mi_invitacion()                                    to authenticated;
grant execute on function public.mi_codigo_de_invitar()                             to authenticated;
grant execute on function public.panel_invitaciones()                               to authenticated;
grant execute on function public.invitaciones_joan(text)                            to anon;
grant execute on function public.codigos_de_invitar_joan(text, jsonb)               to anon;
grant execute on function public.codigo_de_invitar_apagar_joan(text, text, boolean) to anon;
grant execute on function public.invitado_corregir_joan(text, text, text, boolean)  to anon;

notify pgrst, 'reload schema';

-- ====== 9. LLAMARLAS UNA VEZ ======
-- PL/pgSQL compila el cuerpo en la PRIMERA LLAMADA: un error de escritura sale
-- hoy y no en el teléfono de una clienta. NUNCA raise exception aquí: el editor
-- corre el archivo en UNA transacción y eso revertiría lo de arriba.
do $$
declare
  j jsonb;
begin
  begin
    if public.codigo_de_cliente_normalizado(' laura–7k2m ') is distinct from 'LAURA-7K2M' then
      raise notice 'FALLA: codigo_de_cliente_normalizado no normaliza bien.';
    end if;
    if public.codigo_de_cliente_normalizado(public.codigo_de_cliente_nuevo('Ángela María')) !~ '^ANGELA-' then
      raise notice 'FALLA: codigo_de_cliente_nuevo no da un código que se lea a sí mismo.';
    end if;
    j := public.usar_codigo_de_invitar('LAURA-7K2M', false, null);
    if (j ->> 'motivo') is distinct from 'sesion' then raise notice 'FALLA: usar_codigo_de_invitar sin sesión contestó %', j; end if;
    j := public.mi_invitacion();
    if (j ->> 'ok') is distinct from 'false' then raise notice 'FALLA: mi_invitacion sin sesión contestó %', j; end if;
    j := public.mi_codigo_de_invitar();
    if (j ->> 'motivo') is distinct from 'sesion' then raise notice 'FALLA: mi_codigo_de_invitar sin sesión contestó %', j; end if;
    j := public.invitaciones_interna();
    if jsonb_typeof(j -> 'invitados') is distinct from 'array' then raise notice 'FALLA: invitaciones_interna contestó %', j; end if;
  exception when others then
    raise notice 'FALLA: una función nueva no corre: %', sqlerrm;
  end;
end $$;

-- ====== 10. LA TABLA PARA JOAN ======
-- El editor no muestra los avisos: esto sí. Todas las filas en true. Es la
-- misma consulta de base/comprobar_20261125c_invitar_con_codigo.sql.
select 1 as n, 'Las dos tablas existen, con RLS y sin ninguna política' as comprobacion,
       coalesce((select bool_and(c.relrowsecurity) and count(*) = 2
                   from pg_class c join pg_namespace s on s.oid = c.relnamespace
                  where s.nspname = 'public' and c.relname in ('codigos_de_invitar', 'invitados_con_codigo')), false)
       and not exists (select 1 from pg_policies p
                        where p.schemaname = 'public' and p.tablename in ('codigos_de_invitar', 'invitados_con_codigo')) as ok
union all
select 2, 'Nadie lee ni escribe esas tablas directamente (ni la llave pública ni una sesión)',
       case when to_regclass('public.codigos_de_invitar') is null or to_regclass('public.invitados_con_codigo') is null then false
            else not has_table_privilege('anon', 'public.codigos_de_invitar', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.codigos_de_invitar', 'select, insert, update, delete')
             and not has_table_privilege('anon', 'public.invitados_con_codigo', 'select, insert, update, delete')
             and not has_table_privilege('authenticated', 'public.invitados_con_codigo', 'select, insert, update, delete') end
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
             and not has_function_privilege('anon', 'public.mi_invitacion()', 'execute') end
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
                 and not has_function_privilege('authenticated', 'public.invitaciones_interna()', 'execute') end
union all
select 5, 'El código se lee igual con minúsculas, tildes, espacios o sin guion',
       case when to_regprocedure('public.codigo_de_cliente_normalizado(text)') is null then false
            else public.codigo_de_cliente_normalizado('laura 7k2m')  is not distinct from 'LAURA-7K2M'
             and public.codigo_de_cliente_normalizado('ÁNGELA-O1LK') is not distinct from 'ANGELA-011K'
             and public.codigo_de_cliente_normalizado('7K2M')        is null
             and public.codigo_de_cliente_normalizado('LAURA-7K2M9') is null end
union all
select 6, 'Sin sesión no se usa ningún código (y compila)',
       case when to_regprocedure('public.usar_codigo_de_invitar(text, boolean, text)') is null then false
            else coalesce((public.usar_codigo_de_invitar('LAURA-7K2M', false, null) ->> 'motivo') = 'sesion', false) end
union all
select 7, 'A quien invita se le dice cuántos, nunca quién ni si pagó',
       coalesce((select position('nombre''' in p.prosrc) = 0 and position('registros' in p.prosrc) = 0
                        and position('ya_era_cliente' in p.prosrc) = 0 and position('''entraron''' in p.prosrc) > 0
                   from pg_proc p where p.oid = to_regprocedure('public.mi_codigo_de_invitar()')), false)
union all
select 8, 'Al borrar una cuenta se borra quién la trajo',
       exists (select 1 from pg_trigger t
                where t.tgname = 'soltar_invitacion_al_borrar' and not t.tgisinternal)
order by 1;
