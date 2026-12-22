-- ===========================================================================
-- LA CARTERA DE PAINITA, APARTE Y CON LLAVE — 22 de diciembre de 2026
--
-- PARA JOAN: Supabase → SQL Editor → New query → pegar TODO este archivo → Run.
-- Se puede correr dos veces: la segunda no cambia nada. Va DESPUÉS de todo lo
-- de base/ (el último antes de este es 20261218_envio_sin_horario.sql). Al final
-- sale UNA TABLA: cada fila es una comprobación y TODAS tienen que decir true.
-- Después: Settings → API → «Reload schema». Para mirarla otro día sin cambiar
-- nada: base/comprobar_20261222_cartera_painita.sql.
--
-- NO TRAE A NADIE. Con este archivo corrido quedan los cajones vacíos: la gente
-- entra después, con el botón «Traer la cartera» del CRM, que primero muestra
-- cuántos son y cuánta plata, y solo guarda si dices que sí.
--
-- ---------------------------------------------------------------------------
-- PARA QUÉ: que Joan atienda y cobre a los clientes de su otra app desde este
-- mismo CRM, sin abrir dos paneles.
--
-- LAS REGLAS, Y DÓNDE SE CUMPLEN
--
--   1. APARTE. Todo vive en un esquema propio, `painita`, que la API no publica.
--      Ninguna tabla de Tu Garantía cambia: ni su cartera, ni sus cupos, ni su
--      garantía saben que esto existe.
--   2. NADIE LO LEE DE FRENTE. Las tablas están cerradas a la llave pública y a
--      cualquier sesión, y además llevan escrita una política que dice que no:
--      si un día alguien abre el esquema por error, sigue sin verse una fila.
--   3. DOS PUERTAS. El CRM del computador entra con la clave de siempre; el del
--      celular, con la sesión de Joan. El equipo y los clientes, por ninguna.
--   4. LA LISTA NO TRAE LA CÉDULA, solo los cuatro últimos números. La cédula
--      completa, la dirección, el banco, las referencias y las fotos salen de UNA
--      persona, cuando se abre su ficha.
--   5. LAS FOTOS van a un depósito PRIVADO, y ni una política ajena lo abre. Entran
--      y salen de a una por la función del servidor (supabase/functions/painita-foto):
--      no existe un enlace que se pueda copiar y que abra sin clave.
--   6. UN LOTE NUNCA BORRA. Lo que no vino se queda como estaba, y lo que Joan
--      anotó de una llamada no lo toca ningún lote. Uno más viejo no entra.
--   7. EL SALDO QUE MUESTRA EL PANEL DE PAINITA NO SE GUARDA. Aquí va lo prestado
--      y lo abonado; lo que se cobra lo dice el abogado.
--   8. ESTE REPOSITORIO ES PÚBLICO. Aquí no se escribe ni un nombre, ni una cifra
--      del negocio, ni la dirección de su panel: esa viaja en el lote.
--
-- LO QUE NO HACE: no le presta a nadie, no pasa a nadie a Tu Garantía y no le
-- escribe a nadie. Para eso falta el permiso de cada persona.
-- ===========================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
do $$
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null
     or to_regprocedure('public.panel_es_dueno()') is null
     or to_regprocedure('public.clave_ok(text)') is null then
    raise exception 'Primero corre base/20261022d_el_equipo_con_la_clave_de_joan.sql y lo que va después. Este archivo va al final. No se tocó nada.';
  end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise exception 'Esta base no tiene dónde guardar fotos (falta storage). Este archivo se corre en Supabase. No se tocó nada.';
  end if;
end $$;

-- ====== 1. LOS CAJONES ======
create schema if not exists painita;
revoke all on schema painita from public, anon, authenticated;

-- Cada vez que se trajo la cartera: de qué día era y qué cuentas daba.
create table if not exists painita.lotes (
  id          bigint generated always as identity primary key,
  corte       date not null,
  cuenta      jsonb not null,
  panel       text,
  guardado_en timestamptz not null default now()
);

-- Una persona. El celular es la llave: en Painita no se repite. En `datos` va todo
-- lo demás que Painita le preguntó, con el nombre que traiga, para no perder nada.
create table if not exists painita.clientes (
  id             bigint generated always as identity primary key,
  celular        text not null unique check (celular ~ '^3\d{9}$'),
  nombre         text,
  cedula         text,
  correo         text,
  desde          date,
  bloqueado      boolean,
  datos          jsonb not null default '{}'::jsonb,
  referencias    jsonb not null default '[]'::jsonb,
  actualizado_en timestamptz not null default now()
);

-- Un crédito de Painita, con su código.
create table if not exists painita.creditos (
  codigo          text primary key,
  cliente         bigint not null references painita.clientes (id),
  estado          text not null,
  prestado        bigint check (prestado >= 0),
  abonado         bigint not null default 0 check (abonado >= 0),
  desembolsado_en date,
  debia_pagar_en  date,
  debe            boolean not null default false,
  por_confirmar   boolean not null default false,
  datos           jsonb not null default '{}'::jsonb
);
create index if not exists creditos_de_un_cliente on painita.creditos (cliente);

-- Lo que se habló con cada quien: los SMS que ya salieron (los trae el lote) y lo
-- que Joan anota en el CRM. Quitar una nota la esconde; no la borra.
create table if not exists painita.contactos (
  id         bigint generated always as identity primary key,
  cliente    bigint not null references painita.clientes (id),
  credito    text references painita.creditos (codigo),
  cuando     timestamptz not null default now(),
  medio      text not null check (medio in ('sms', 'llamada', 'nota')),
  resultado  text check (resultado in ('enviado', 'rechazado', 'contesto', 'no_contesto', 'promesa', 'equivocado', 'ya_pago', 'llego', 'no_llego')),
  promete_el date,
  monto      bigint check (monto > 0),
  nota       text check (length(nota) <= 500),
  origen     text not null check (origen in ('lote', 'crm')),
  senia      text unique,
  borrado_en timestamptz
);
create index if not exists contactos_de_un_cliente on painita.contactos (cliente);

-- Dónde está cada foto en el depósito privado. La foto no está aquí.
create table if not exists painita.fotos (
  id        bigint generated always as identity primary key,
  cliente   bigint not null references painita.clientes (id),
  tipo      text not null check (tipo in ('frente', 'atras', 'selfie')),
  ruta      text not null,
  puesta_en timestamptz not null default now(),
  unique (cliente, tipo)
);

alter table painita.lotes     enable row level security;
alter table painita.clientes  enable row level security;
alter table painita.creditos  enable row level security;
alter table painita.contactos enable row level security;
alter table painita.fotos     enable row level security;

revoke all on all tables    in schema painita from public, anon, authenticated;
revoke all on all sequences in schema painita from public, anon, authenticated;

-- «Restrictiva» quiere decir que manda sobre cualquier otra política que se agregue.
drop policy if exists nadie_de_frente on painita.lotes;
drop policy if exists nadie_de_frente on painita.clientes;
drop policy if exists nadie_de_frente on painita.creditos;
drop policy if exists nadie_de_frente on painita.contactos;
drop policy if exists nadie_de_frente on painita.fotos;
create policy nadie_de_frente on painita.lotes     as restrictive for all to public using (false) with check (false);
create policy nadie_de_frente on painita.clientes  as restrictive for all to public using (false) with check (false);
create policy nadie_de_frente on painita.creditos  as restrictive for all to public using (false) with check (false);
create policy nadie_de_frente on painita.contactos as restrictive for all to public using (false) with check (false);
create policy nadie_de_frente on painita.fotos     as restrictive for all to public using (false) with check (false);

-- ====== 2. EL DEPÓSITO DE LAS FOTOS ======
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('painita', 'painita', false, 10485760, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Hoy ninguna política abre el depósito. Esta es para mañana: si alguien crea una
-- que abra «todos los archivos» para otra cosa, las fotos de Painita siguen cerradas.
drop policy if exists painita_nadie_de_frente on storage.objects;
create policy painita_nadie_de_frente on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id is distinct from 'painita') with check (bucket_id is distinct from 'painita');

-- ====== 3. LAS PIEZAS DE ADENTRO (no las llama nadie de afuera) ======

-- Una fecha que existe, o nada. El 31 de febrero es nada.
create or replace function painita.fecha(t text)
returns date language sql stable set search_path = public as $$
  select case when t ~ '^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then
    case when substr(t, 9, 2)::int <= extract(day from (substr(t, 1, 7) || '-01')::date + interval '1 month' - interval '1 day')
      then t::date end end
$$;

-- Un texto sin espacios de sobra; vacío es nada.
create or replace function painita.limpio(t text)
returns text language sql immutable set search_path = public as $$
  select nullif(btrim(regexp_replace(t, '\s+', ' ', 'g')), '')
$$;

-- ¿Es una cantidad de plata que tiene sentido? No decirla también vale.
create or replace function painita.es_plata(v jsonb)
returns boolean language sql immutable set search_path = public as $$
  select case coalesce(jsonb_typeof(v), 'null') when 'null' then true when 'number' then v::numeric between 0 and 1e9 else false end
$$;

-- El «no se pudo», con dónde. Nunca con quién: ese texto puede quedar en un registro.
create or replace function painita.mal(p_motivo text, p_donde text default null, p_fila bigint default null)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object('ok', false, 'motivo', p_motivo, 'donde', p_donde, 'fila', p_fila))
$$;

-- Las cuentas de lo que hay guardado en este momento.
create or replace function painita.cuenta()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'clientes', (select count(*) from painita.clientes),
    'con_cedula', (select count(*) from painita.clientes where cedula is not null),
    'con_fotos', (select count(distinct cliente) from painita.fotos),
    'creditos', count(*),
    'deben', count(distinct cliente) filter (where debe),
    'prestado', coalesce(sum(prestado) filter (where debe), 0),
    'abonado', coalesce(sum(abonado) filter (where debe), 0),
    'falta', coalesce(sum(greatest(prestado - abonado, 0)) filter (where debe), 0),
    'por_confirmar', count(*) filter (where por_confirmar),
    'pagaron_y_no_deben', (select count(*) from (select from painita.creditos group by cliente having bool_or(estado = 'Pagado') and not bool_or(debe)) x),
    'sms', (select count(*) from painita.contactos where medio = 'sms' and borrado_en is null))
    from painita.creditos
$$;

create or replace function painita.un_contacto(c painita.contactos)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', c.id, 'cliente', c.cliente, 'credito', c.credito, 'cuando', c.cuando, 'medio', c.medio,
    'resultado', c.resultado, 'promete_el', c.promete_el, 'monto', c.monto, 'nota', c.nota, 'origen', c.origen)
$$;

-- LA LISTA: lo justo para cobrar. De la cédula, cuatro números.
create or replace function painita.lista()
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('ok', true, 'ahora', now(),
    'lote', (select jsonb_build_object('corte', l.corte, 'guardado_en', l.guardado_en, 'cuenta', l.cuenta,
        'panel', (select p.panel from painita.lotes p where p.panel is not null order by p.id desc limit 1)) from painita.lotes l order by l.id desc limit 1),
    'clientes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'celular', c.celular,
        'cc4', case when length(c.cedula) > 4 then right(c.cedula, 4) end, 'desde', c.desde, 'bloqueado', coalesce(c.bloqueado, false),
        'fotos', (select count(*) from painita.fotos f where f.cliente = c.id)) order by c.id) from painita.clientes c), '[]'::jsonb),
    'creditos', coalesce((select jsonb_agg(jsonb_build_object('codigo', k.codigo, 'cliente', k.cliente, 'estado', k.estado, 'prestado', k.prestado,
        'abonado', k.abonado, 'desembolsado_en', k.desembolsado_en, 'debia_pagar_en', k.debia_pagar_en, 'debe', k.debe, 'por_confirmar', k.por_confirmar,
        'pago', k.datos -> 'pago_anotado')   -- marcado «Pagado» no es lo mismo que con la plata anotada
        order by k.codigo) from painita.creditos k), '[]'::jsonb),
    'contactos', coalesce((select jsonb_agg(painita.un_contacto(x) order by x.cuando, x.id) from painita.contactos x where x.borrado_en is null), '[]'::jsonb))
$$;

-- LA FICHA: todo lo de una persona, y de nadie más.
create or replace function painita.una_ficha(p_cliente bigint)
returns jsonb language sql stable set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'ficha', jsonb_build_object(
      'id', c.id, 'nombre', c.nombre, 'celular', c.celular, 'cedula', c.cedula, 'correo', c.correo, 'desde', c.desde,
      'bloqueado', coalesce(c.bloqueado, false), 'datos', c.datos, 'referencias', c.referencias,
      'creditos', coalesce((select jsonb_agg(jsonb_build_object('codigo', k.codigo, 'datos', k.datos) order by k.codigo)
         from painita.creditos k where k.cliente = c.id and k.datos <> '{}'::jsonb), '[]'::jsonb),
      'fotos', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'tipo', f.tipo) order by array_position(array['frente', 'atras', 'selfie'], f.tipo))
         from painita.fotos f where f.cliente = c.id), '[]'::jsonb)))
      from painita.clientes c where c.id = p_cliente), painita.mal('no_esta'))
$$;

create or replace function painita.ruta_de_foto(p_foto bigint)
returns jsonb language sql stable set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'ruta', ruta) from painita.fotos where id = p_foto), painita.mal('no_esta'))
$$;

-- PONER una foto. La función del servidor pregunta primero dónde va, la sube, y solo
-- entonces avisa que ya quedó (p_lista): antes de eso no aparece en la ficha. Una por
-- tipo: subirla otra vez la cambia. La ruta lleva un número, no un nombre ni un celular.
create or replace function painita.poner_foto(p_celular text, p_tipo text, p_lista boolean)
returns jsonb language plpgsql volatile set search_path = public as $$
declare
  v_cliente bigint;
  v_ruta    text;
begin
  if coalesce(p_tipo, '') not in ('frente', 'atras', 'selfie') then return painita.mal('datos'); end if;
  select id into v_cliente from painita.clientes where celular = p_celular;
  if v_cliente is null then return painita.mal('no_esta'); end if;
  v_ruta := 'clientes/' || v_cliente || '/' || p_tipo || '.jpg';
  if p_lista then
    insert into painita.fotos (cliente, tipo, ruta) values (v_cliente, p_tipo, v_ruta)
    on conflict (cliente, tipo) do update set ruta = excluded.ruta, puesta_en = now();
  end if;
  return jsonb_build_object('ok', true, 'ruta', v_ruta);
end $$;

-- ANOTAR una llamada, una nota, o la respuesta a «¿le llegó la plata?».
create or replace function painita.anotar(p_cliente bigint, p_nota jsonb)
returns jsonb language plpgsql volatile set search_path = public as $$
declare
  v_medio text := p_nota ->> 'medio';
  v_res   text := p_nota ->> 'resultado';
  v_nota  text := nullif(regexp_replace(p_nota ->> 'nota', '^\s+|\s+$', '', 'g'), '');
  v_cod   text := nullif(p_nota ->> 'credito', '');
  v_dia   date := painita.fecha(p_nota ->> 'promete_el');
  v_hoy   date := (now() at time zone 'America/Bogota')::date;
  v_monto numeric;
  v_cred  painita.creditos;
  v_fila  painita.contactos;
begin
  if jsonb_typeof(p_nota) is distinct from 'object' then return painita.mal('datos'); end if;
  if not exists (select 1 from painita.clientes where id = p_cliente) then return painita.mal('no_esta'); end if;
  if length(v_nota) > 500 then return painita.mal('larga'); end if;
  if v_cod is not null then
    select * into v_cred from painita.creditos where codigo = v_cod and cliente = p_cliente;
    if not found then return painita.mal('datos'); end if;
  end if;

  if v_medio = 'llamada' and v_res in ('contesto', 'no_contesto', 'promesa', 'equivocado', 'ya_pago') then
    null;
  elsif v_medio = 'nota' and v_res is null and v_nota is not null then
    null;
  elsif v_medio = 'nota' and v_res in ('llego', 'no_llego') and v_cred.por_confirmar then
    null;
  else
    return painita.mal('datos');
  end if;

  if v_res = 'promesa' and (v_dia is null or v_dia < v_hoy or v_dia > v_hoy + 366) then return painita.mal('fecha'); end if;
  if v_res in ('promesa', 'llego') then
    if not painita.es_plata(p_nota -> 'monto') then return painita.mal('monto'); end if;
    v_monto := nullif(round((p_nota ->> 'monto')::numeric), 0);
    -- «Sí le llegó» sin decir cuánto no sirve para cobrar, salvo que Painita ya lo sepa.
    if v_res = 'llego' then v_monto := coalesce(v_monto, v_cred.prestado); end if;
    if v_res = 'llego' and coalesce(v_monto, 0) <= 0 then return painita.mal('monto'); end if;
  end if;

  insert into painita.contactos (cliente, credito, medio, resultado, promete_el, monto, nota, origen)
  values (p_cliente, v_cod, v_medio, v_res, case when v_res = 'promesa' then v_dia end, v_monto, v_nota, 'crm')
  returning * into v_fila;
  return jsonb_build_object('ok', true, 'contacto', painita.un_contacto(v_fila));
end $$;

-- QUITAR una nota de Joan. Un SMS que sí salió no se puede quitar.
create or replace function painita.quitar_nota(p_id bigint)
returns jsonb language plpgsql volatile set search_path = public as $$
begin
  update painita.contactos set borrado_en = now() where id = p_id and origen = 'crm' and borrado_en is null;
  if not found then return painita.mal('no_esta'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- EL LOTE. Primero mira que todo esté bien escrito; después suma y corrige, sin
-- borrar. Devuelve las cuentas de antes y de después, y cuántos no vinieron.
create or replace function painita.meter_lote(p_lote jsonb)
returns jsonb language plpgsql volatile set search_path = public as $$
declare
  v_corte   date  := painita.fecha(p_lote ->> 'corte');
  v_clis    jsonb := p_lote -> 'clientes';
  v_creds   jsonb := coalesce(nullif(p_lote -> 'creditos', 'null'::jsonb), '[]'::jsonb);
  v_conts   jsonb := coalesce(nullif(p_lote -> 'contactos', 'null'::jsonb), '[]'::jsonb);
  v_ultimo  date;
  v_donde   text;
  v_fila    bigint;
  v_antes   jsonb;
  v_despues jsonb;
  v_faltan  jsonb;
begin
  if p_lote ->> 'formato' is distinct from 'painita-1' then return painita.mal('formato'); end if;
  if v_corte is null then return painita.mal('datos', 'corte'); end if;
  if v_corte > (now() at time zone 'America/Bogota')::date then return painita.mal('futuro', 'corte'); end if;
  if jsonb_typeof(v_clis) is distinct from 'array' then return painita.mal('datos', 'clientes'); end if;
  if jsonb_typeof(v_creds) <> 'array' then return painita.mal('datos', 'creditos'); end if;
  if jsonb_typeof(v_conts) <> 'array' then return painita.mal('datos', 'contactos'); end if;
  if jsonb_array_length(v_clis) = 0 then return painita.mal('vacio', 'clientes'); end if;
  if p_lote ->> 'panel' is not null and p_lote ->> 'panel' !~ '^https://[A-Za-z0-9.-]+(/[^\s"<>]*)?$' then return painita.mal('datos', 'panel'); end if;
  select max(corte) into v_ultimo from painita.lotes;
  if v_corte < v_ultimo then return painita.mal('viejo', 'corte') || jsonb_build_object('ultimo', v_ultimo); end if;

  -- ¿Está bien escrito?
  select n into v_fila from jsonb_array_elements(v_clis) with ordinality as x(c, n)
   where coalesce(c ->> 'celular', '') !~ '^3\d{9}$'
      or (c ->> 'desde' is not null and painita.fecha(c ->> 'desde') is null)
      or length(c ->> 'nombre') > 200 or length(c ->> 'cedula') > 40 or length(c ->> 'correo') > 200
      or coalesce(jsonb_typeof(c -> 'bloqueado'), 'null') not in ('boolean', 'null')
      or coalesce(jsonb_typeof(c -> 'datos'), 'null') not in ('object', 'null')
      or coalesce(jsonb_typeof(c -> 'referencias'), 'null') not in ('array', 'null')
   order by n limit 1;
  if v_fila is not null then return painita.mal('datos', 'clientes', v_fila); end if;

  select n into v_fila from jsonb_array_elements(v_creds) with ordinality as x(c, n)
   where coalesce(c ->> 'codigo', '') !~ '^[A-Z]{1,3}\d{1,8}$'
      or coalesce(c ->> 'celular', '') !~ '^3\d{9}$'
      or painita.limpio(c ->> 'estado') is null or length(c ->> 'estado') > 60
      or (c ->> 'desembolsado_en' is not null and painita.fecha(c ->> 'desembolsado_en') is null)
      or (c ->> 'debia_pagar_en' is not null and painita.fecha(c ->> 'debia_pagar_en') is null)
      or not painita.es_plata(c -> 'prestado') or not painita.es_plata(c -> 'abonado')
      or jsonb_typeof(c -> 'debe') is distinct from 'boolean' or jsonb_typeof(c -> 'por_confirmar') is distinct from 'boolean'
      or (c ->> 'debe' = 'true' and (c ->> 'prestado' is null or c ->> 'por_confirmar' = 'true'))
      or coalesce(jsonb_typeof(c -> 'datos'), 'null') not in ('object', 'null')
   order by n limit 1;
  if v_fila is not null then return painita.mal('datos', 'creditos', v_fila); end if;

  select n into v_fila from jsonb_array_elements(v_conts) with ordinality as x(c, n)
   where coalesce(c ->> 'celular', '') !~ '^3\d{9}$'
      or c ->> 'medio' is distinct from 'sms' or coalesce(c ->> 'resultado', '') not in ('enviado', 'rechazado')
      or coalesce(c ->> 'cuando', '') !~ '^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-][01]\d:[0-5]\d)$'
      or painita.fecha(left(c ->> 'cuando', 10)) is null
      or painita.limpio(c ->> 'senia') is null or length(c ->> 'nota') > 500
   order by n limit 1;
  if v_fila is not null then return painita.mal('datos', 'contactos', v_fila); end if;

  -- ¿Alguien viene dos veces?
  select donde into v_donde from (
    select 1 as orden, 'clientes' as donde, count(*) > count(distinct c ->> 'celular') as si from jsonb_array_elements(v_clis) x(c) union all
    select 2, 'creditos', count(*) > count(distinct c ->> 'codigo') from jsonb_array_elements(v_creds) x(c) union all
    select 3, 'contactos', count(*) > count(distinct c ->> 'senia') from jsonb_array_elements(v_conts) x(c)) r
   where si order by orden limit 1;
  if v_donde is not null then return painita.mal('repetidos', v_donde); end if;

  -- Cuántos de los que ya estaban no vinieron esta vez. Se quedan; solo se dice.
  v_antes := painita.cuenta();
  v_faltan := jsonb_build_object(
    'clientes', (select count(*) from (select celular from painita.clientes except select c ->> 'celular' from jsonb_array_elements(v_clis) x(c)) q),
    'creditos', (select count(*) from (select codigo from painita.creditos except select c ->> 'codigo' from jsonb_array_elements(v_creds) x(c)) q));

  insert into painita.clientes as k (celular, nombre, cedula, correo, desde, bloqueado, datos, referencias)
  select c ->> 'celular', painita.limpio(c ->> 'nombre'), nullif(upper(regexp_replace(c ->> 'cedula', '[^0-9A-Za-z]', '', 'g')), ''),
         lower(painita.limpio(c ->> 'correo')), painita.fecha(c ->> 'desde'), (c ->> 'bloqueado')::boolean,
         jsonb_strip_nulls(coalesce(nullif(c -> 'datos', 'null'::jsonb), '{}'::jsonb)), coalesce(nullif(c -> 'referencias', 'null'::jsonb), '[]'::jsonb)
    from jsonb_array_elements(v_clis) with ordinality as x(c, n) order by n
  on conflict (celular) do update set
    nombre = coalesce(excluded.nombre, k.nombre), cedula = coalesce(excluded.cedula, k.cedula), correo = coalesce(excluded.correo, k.correo),
    desde = coalesce(excluded.desde, k.desde), bloqueado = coalesce(excluded.bloqueado, k.bloqueado), datos = k.datos || excluded.datos,
    referencias = case when excluded.referencias = '[]'::jsonb then k.referencias else excluded.referencias end, actualizado_en = now();

  select d.donde, x.n into v_donde, v_fila
    from (values ('creditos', v_creds), ('contactos', v_conts)) as d(donde, lista), jsonb_array_elements(d.lista) with ordinality as x(c, n)
   where not exists (select 1 from painita.clientes k where k.celular = x.c ->> 'celular') limit 1;
  if v_donde is not null then return painita.mal('sin_cliente', v_donde, v_fila); end if;

  insert into painita.creditos as k (codigo, cliente, estado, prestado, abonado, desembolsado_en, debia_pagar_en, debe, por_confirmar, datos)
  select c ->> 'codigo', p.id, painita.limpio(c ->> 'estado'), round((c ->> 'prestado')::numeric), coalesce(round((c ->> 'abonado')::numeric), 0),
         painita.fecha(c ->> 'desembolsado_en'), painita.fecha(c ->> 'debia_pagar_en'), (c ->> 'debe')::boolean, (c ->> 'por_confirmar')::boolean,
         jsonb_strip_nulls(coalesce(nullif(c -> 'datos', 'null'::jsonb), '{}'::jsonb))
    from jsonb_array_elements(v_creds) as x(c) join painita.clientes p on p.celular = c ->> 'celular'
  on conflict (codigo) do update set
    cliente = excluded.cliente, estado = excluded.estado, prestado = coalesce(excluded.prestado, k.prestado), abonado = excluded.abonado,
    desembolsado_en = coalesce(excluded.desembolsado_en, k.desembolsado_en), debia_pagar_en = coalesce(excluded.debia_pagar_en, k.debia_pagar_en),
    debe = excluded.debe, por_confirmar = excluded.por_confirmar, datos = k.datos || excluded.datos;

  select n into v_fila from jsonb_array_elements(v_conts) with ordinality as x(c, n) join painita.clientes p on p.celular = c ->> 'celular'
   where c ->> 'credito' is not null and not exists (select 1 from painita.creditos k where k.codigo = c ->> 'credito' and k.cliente = p.id)
   order by n limit 1;
  if v_fila is not null then return painita.mal('sin_credito', 'contactos', v_fila); end if;

  insert into painita.contactos (cliente, credito, cuando, medio, resultado, nota, origen, senia)
  select p.id, c ->> 'credito', (c ->> 'cuando')::timestamptz, 'sms', c ->> 'resultado', painita.limpio(c ->> 'nota'), 'lote', painita.limpio(c ->> 'senia')
    from jsonb_array_elements(v_conts) as x(c) join painita.clientes p on p.celular = c ->> 'celular'
  on conflict (senia) do update set resultado = excluded.resultado, nota = excluded.nota;

  v_despues := painita.cuenta();
  insert into painita.lotes (corte, cuenta, panel) values (v_corte, v_despues, p_lote ->> 'panel');
  return jsonb_build_object('ok', true, 'antes', v_antes, 'despues', v_despues, 'no_vinieron', v_faltan);
end $$;

-- MIRAR Y GUARDAR CORREN EL MISMO CÓDIGO: mirar lo hace todo y después lo devuelve.
-- Así, lo que Joan ve antes de decir que sí es exactamente lo que queda. Si algo
-- viene mal, también se devuelve todo: nunca queda un lote a medias.
create or replace function painita.lote(p_lote jsonb, p_guardar boolean)
returns jsonb language plpgsql volatile set search_path = public as $$
declare r jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('painita.lote'));
  begin
    r := painita.meter_lote(p_lote);
    if not p_guardar or not (r ->> 'ok')::boolean then raise exception using errcode = 'TG001'; end if;
  exception when sqlstate 'TG001' then
    null;   -- se devolvió lo escrito; la cuenta quedó en r
  end;
  return r || jsonb_build_object('guardado', p_guardar and (r ->> 'ok')::boolean);
end $$;

-- ====== 4. LAS PUERTAS DEL COMPUTADOR (con la clave del CRM) ======
create or replace function public.painita_cartera(p_clave text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  return painita.lista();
end $$;

create or replace function public.painita_ficha(p_clave text, p_cliente bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  return painita.una_ficha(p_cliente);
end $$;

create or replace function public.painita_anotar(p_clave text, p_cliente bigint, p_nota jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  return painita.anotar(p_cliente, p_nota);
end $$;

create or replace function public.painita_borrar_nota(p_clave text, p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  return painita.quitar_nota(p_id);
end $$;

-- El lote entra solo por aquí: desde el celular no se trae la cartera.
create or replace function public.painita_lote(p_clave text, p_lote jsonb, p_guardar boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  return painita.lote(p_lote, coalesce(p_guardar, false));
end $$;

-- Dónde está una foto, y dónde va una nueva. Estas dos las llama solo la función del
-- servidor (supabase/functions/painita-foto), que es la que entrega y recibe las fotos.
create or replace function public.painita_foto(p_clave text, p_foto bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  return painita.ruta_de_foto(p_foto);
end $$;

create or replace function public.painita_foto_poner(p_clave text, p_celular text, p_tipo text, p_lista boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  return painita.poner_foto(p_celular, p_tipo, coalesce(p_lista, false));
end $$;

-- ====== 5. LAS PUERTAS DEL CELULAR (con la sesión de Joan, sin clave) ======
create or replace function public.panel_painita_cartera()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.panel_es_dueno() then raise exception 'no autorizado'; end if;
  return painita.lista();
end $$;

create or replace function public.panel_painita_ficha(p_cliente bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.panel_es_dueno() then raise exception 'no autorizado'; end if;
  return painita.una_ficha(p_cliente);
end $$;

create or replace function public.panel_painita_anotar(p_cliente bigint, p_nota jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.panel_es_dueno() then raise exception 'no autorizado'; end if;
  return painita.anotar(p_cliente, p_nota);
end $$;

create or replace function public.panel_painita_borrar_nota(p_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.panel_es_dueno() then raise exception 'no autorizado'; end if;
  return painita.quitar_nota(p_id);
end $$;

create or replace function public.panel_painita_foto(p_foto bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.panel_es_dueno() then raise exception 'no autorizado'; end if;
  return painita.ruta_de_foto(p_foto);
end $$;

-- ====== 6. QUIÉN PUEDE LLAMAR QUÉ ======
revoke all on all functions in schema painita from public, anon, authenticated;

revoke all on function public.painita_cartera(text)                 from public, anon, authenticated;
revoke all on function public.painita_ficha(text, bigint)           from public, anon, authenticated;
revoke all on function public.painita_anotar(text, bigint, jsonb)   from public, anon, authenticated;
revoke all on function public.painita_borrar_nota(text, bigint)     from public, anon, authenticated;
revoke all on function public.painita_lote(text, jsonb, boolean)    from public, anon, authenticated;
revoke all on function public.painita_foto(text, bigint)            from public, anon, authenticated;
revoke all on function public.painita_foto_poner(text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.panel_painita_cartera()               from public, anon, authenticated;
revoke all on function public.panel_painita_ficha(bigint)           from public, anon, authenticated;
revoke all on function public.panel_painita_anotar(bigint, jsonb)   from public, anon, authenticated;
revoke all on function public.panel_painita_borrar_nota(bigint)     from public, anon, authenticated;
revoke all on function public.panel_painita_foto(bigint)            from public, anon, authenticated;

grant execute on function public.painita_cartera(text)               to anon;
grant execute on function public.painita_ficha(text, bigint)         to anon;
grant execute on function public.painita_anotar(text, bigint, jsonb) to anon;
grant execute on function public.painita_borrar_nota(text, bigint)   to anon;
grant execute on function public.painita_lote(text, jsonb, boolean)  to anon;
grant execute on function public.painita_foto(text, bigint)          to service_role;
grant execute on function public.painita_foto_poner(text, text, text, boolean) to service_role;
grant execute on function public.panel_painita_cartera()             to authenticated;
grant execute on function public.panel_painita_ficha(bigint)         to authenticated;
grant execute on function public.panel_painita_anotar(bigint, jsonb) to authenticated;
grant execute on function public.panel_painita_borrar_nota(bigint)   to authenticated;
grant execute on function public.panel_painita_foto(bigint)          to authenticated;

notify pgrst, 'reload schema';

-- ====== 7. ¿QUEDÓ? ======
with
tablas(t) as (values ('painita.lotes'), ('painita.clientes'), ('painita.creditos'), ('painita.contactos'), ('painita.fotos')),
computador(f) as (values ('public.painita_cartera(text)'), ('public.painita_ficha(text, bigint)'), ('public.painita_anotar(text, bigint, jsonb)'),
  ('public.painita_borrar_nota(text, bigint)'), ('public.painita_lote(text, jsonb, boolean)')),
servidor(f) as (values ('public.painita_foto(text, bigint)'), ('public.painita_foto_poner(text, text, text, boolean)')),
celular(f) as (values ('public.panel_painita_cartera()'), ('public.panel_painita_ficha(bigint)'), ('public.panel_painita_anotar(bigint, jsonb)'),
  ('public.panel_painita_borrar_nota(bigint)'), ('public.panel_painita_foto(bigint)'))
select 1 as n, 'Las cinco tablas existen, con RLS y con una política que dice que no' as comprobacion,
       (select bool_and(c.relrowsecurity and exists (select 1 from pg_policy p where p.polrelid = c.oid and not p.polpermissive))
          from tablas join pg_class c on c.oid = t::regclass) as ok
union all
select 2, 'Nadie las lee ni las escribe de frente: ni la llave pública ni una sesión',
       (select bool_and(not has_table_privilege(r, t, 'select, insert, update, delete')) from tablas, (values ('anon'), ('authenticated')) q(r))
       and not has_schema_privilege('anon', 'painita', 'usage') and not has_schema_privilege('authenticated', 'painita', 'usage')
union all
select 3, 'El computador entra con la clave y el celular con tu sesión, cada uno por su puerta',
       (select bool_and(has_function_privilege('anon', f, 'execute') and not has_function_privilege('authenticated', f, 'execute')) from computador)
       and (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')) from celular)
union all
select 4, 'El depósito de las fotos existe, es privado y ninguna otra política lo abre',
       coalesce((select not public from storage.buckets where id = 'painita'), false)
       and exists (select 1 from pg_policy where polrelid = 'storage.objects'::regclass and polname = 'painita_nadie_de_frente' and not polpermissive)
union all
select 5, 'Las fotos entran y salen solo por la función del servidor',
       (select bool_and(has_function_privilege('service_role', f, 'execute') and not has_function_privilege('anon', f, 'execute')
                        and not has_function_privilege('authenticated', f, 'execute')) from servidor)
union all
select 6, 'Las piezas de adentro no las llama nadie de afuera',
       (select bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
          from pg_proc p where p.pronamespace = 'painita'::regnamespace)
union all
select 7, 'Sin la clave no se ve nada',
       public.painita_cartera('esta-no-es-la-clave') = '{"ok": false, "motivo": "clave"}'::jsonb
order by n;
