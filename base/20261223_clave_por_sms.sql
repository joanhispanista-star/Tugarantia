-- ===========================================================================
-- EL CÓDIGO POR MENSAJE DE TEXTO PARA PONER UNA CONTRASEÑA NUEVA
-- 23 de diciembre de 2026. Rama clave-por-sms.
--
-- PARA JOAN: Supabase → SQL Editor → New query → pegar TODO este archivo →
-- Run. Se puede correr dos veces: crea una tabla, once funciones y un
-- disparador, no reescribe nada que ya exista y no toca ninguna fila. Al final
-- sale UNA TABLA con una fila por comprobación y una columna «ok»: todas tienen
-- que decir true. Para volver a mirar otro día, y para saber a cuántos clientes
-- les sirve: base/comprobar_20261223_clave_por_sms.sql.
--
-- ---------------------------------------------------------------------------
-- LO QUE PIDIÓ JOAN (22-dic-2026: «que podemos hacer para que ellos puedan
-- recuperar contraseña» → «Botón y código SMS»)
--
-- Hasta hoy, quien olvidaba su contraseña dejaba un recado y esperaba a que
-- Joan le mandara otra por WhatsApp. El correo de recuperación de Supabase no
-- sirve: el correo de cada cuenta es inventado (57…@tugarantia.net). Desde hoy:
-- escribe su celular, le llega un mensaje de texto con seis números, y con
-- ellos pone la suya. Joan no toca nada.
--
-- ---------------------------------------------------------------------------
-- A QUIÉN SE LE MANDA, Y POR QUÉ NO A TODOS
--
-- El código abre una cuenta que puede pedir plata. Solo sale si las tres cosas
-- son ciertas (codigo_clave_destino):
--   · la cuenta está JUNTA con una ficha: Joan ya dijo que es esa persona;
--   · el celular de la cuenta es el que tiene HOY la ficha. Si el cliente
--     cambió de número, el viejo ya puede ser de otra persona (los operadores
--     los vuelven a repartir) y el código le llegaría a ella;
--   · no es del equipo ni de Joan, igual que en clave_temporal_interna.
-- A los demás les sigue sirviendo el recado, y a los que sí tienen cuenta se
-- los anota solos en los recados de Joan: si no, se quedarían esperando un
-- mensaje que no va a llegar y nadie se enteraría.
--
-- DESDE AFUERA NO SE NOTA. A todo celular bien escrito se le contesta lo mismo,
-- tenga cuenta o no: que una persona le deba a alguien no se le cuenta a quien
-- escriba su número (Ley 1581). Por eso también se anota una fila cuando no se
-- manda nada: para que los topes se comporten igual.
--
-- ---------------------------------------------------------------------------
-- LOS TOPES
--   · un minuto entre pedidos, 3 por hora y 6 por día, por celular;
--   · 5 intentos por código y 10 fallos al día por celular: con seis números,
--     acertarle así es de 3 en 100.000;
--   · 100 fallos y 100 mensajes al día en toda la casa. Lo primero es para
--     quien pruebe suerte con muchos celulares; lo segundo, para que nadie le
--     gaste la plata de los mensajes a Joan. Si se llega, se contesta «apagado»
--     a todos y la app ofrece el recado de siempre.
-- NO usa puede_intentar/anotar_fallo: ese contador es el del recado, y
-- compartirlo le cerraría la otra puerta a quien ya no le funcionó esta.
--
-- VENCE A LOS 15 MINUTOS y no a los 5 de costumbre, porque se midió el 18-dic
-- con el mismo proveedor: casi todos llegaron en dos minutos, y uno tardó 24.
-- Y si pidió dos, sirve cualquiera: con la demora, el que llega primero no
-- siempre es el último que pidió.
--
-- EL CÓDIGO NO QUEDA ESCRITO: se guarda su huella (bcrypt). Por eso no sale por
-- enviar_mensajes, que anota el texto entero en envios_mensajes; ese es además
-- el rastro de los contactos de cobranza, y esto no es un cobro. Tampoco lleva
-- la ventana horaria de la Ley 2300: lo pide el cliente, en ese momento.
--
-- Y LO ANOTADO SE BORRA, como lo promete legal/privacidad.html (punto 6): a los
-- 30 días; a quien cambió su contraseña, al año; y con la cuenta, si se borra.
--
-- LO QUE NO ATRAPA: a quien le robaron la SIM, o le contestó el código a un
-- estafador. Para eso el CRM dice quién cambió su contraseña hace poco
-- (claves_por_sms_joan), y Joan llama antes de mandar la plata.
-- ===========================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
do $$
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null then
    raise exception 'Primero corre base/20261022d_el_equipo_con_la_clave_de_joan.sql. Este archivo va después. No se tocó nada.';
  end if;
  if to_regprocedure('public.cuenta_de_celular(text)') is null or to_regclass('public.ayudas_clave') is null then
    raise exception 'Falta base/20261007_una_puerta.sql. No se tocó nada.';
  end if;
  if to_regprocedure('public.clave_ok(text)') is null or to_regprocedure('public.solo_digitos(text)') is null
     or to_regclass('public.equipo') is null or to_regclass('public.panel_duenos') is null then
    raise exception 'Falta clave_ok, solo_digitos, equipo o panel_duenos. No se tocó nada.';
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'net' and p.proname = 'http_post') then
    raise exception 'Falta pg_net (base/20260918_infobip.sql): sin él la base no puede mandar mensajes. No se tocó nada.';
  end if;
end $$;


-- ====== 1. LA TABLA ======
create table if not exists public.codigos_clave (
  id          bigint generated always as identity primary key,
  celular     text        not null,               -- 10 dígitos
  huella      text        not null default '',    -- bcrypt del código; nunca el código
  destino     text        not null,               -- 'sms', o por qué no se mandó
  creado_en   timestamptz not null default now(),
  vence_en    timestamptz not null,
  intentos    integer     not null default 0,     -- los fallos, siempre en el código más nuevo
  revisado_en timestamptz,
  usado_en    timestamptz,                        -- cuándo cambió la contraseña
  anulado_en  timestamptz,
  peticion_id bigint,                             -- la de pg_net
  respuesta   text                                -- qué contestó Cocom; null = no se sabe todavía
);
create index if not exists codigos_clave_por_celular on public.codigos_clave (celular, creado_en desc);
create index if not exists codigos_clave_por_fecha on public.codigos_clave (creado_en);

-- RLS sin ninguna política, como ayudas_clave: se entra solo por las funciones.
alter table public.codigos_clave enable row level security;
revoke all on table public.codigos_clave from public, anon, authenticated;


-- ====== 2. LO DE ADENTRO (nadie de afuera lo llama) ======

-- ¿A este celular se le puede mandar un código? 'sms' es que sí; lo demás es por qué no.
create or replace function public.codigo_clave_destino(p_cel text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare c_uid uuid; junta boolean; mismo boolean;
begin
  select c.uid into c_uid from public.cuenta_de_celular(p_cel) c;
  if c_uid is null then return 'sin_cuenta'; end if;
  if exists (select 1 from public.panel_duenos d where d.uid = c_uid) then return 'dueno'; end if;
  if exists (select 1 from public.equipo e
              where right(public.solo_digitos(coalesce(e.celular, '')), 10) = p_cel) then return 'equipo'; end if;

  select count(*) > 0, coalesce(bool_or(right(public.solo_digitos(coalesce(f.celular, '')), 10) = p_cel), false)
    into junta, mismo
    from public.socios_historial f
   where f.auth_celular = p_cel and f.auth_vinculada_en is not null;
  if not junta then return 'sin_juntar'; end if;
  if not mismo then return 'otro_numero'; end if;
  return 'sms';
end
$$;

-- El mensaje. Sin tildes y corto para que cueste UNO (con una sola tilde el tope
-- baja de 160 letras a 70). La última línea, «@sitio #código», es la que lee el
-- iPhone: ofrece ponerlo solo, y únicamente en nuestra página, no en una copia.
--
-- El remitente. enviar_mensajes no lo manda si no hay uno guardado, y así llegó
-- la prueba del 16-sep. Aquí va escrito el código corto porque es lo medido con
-- más mensajes y hace menos: 90 entregados el 18-dic por esta misma API. Si Joan
-- guarda otro en infobip_remitente, manda ese.
create or replace function public.codigo_clave_mandar(p_cel text, p_codigo text, p_marca text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare llave text; base text; remite text; pid bigint;
begin
  select valor into llave  from public.config_privada where clave = 'infobip_llave';
  select valor into base   from public.config_privada where clave = 'infobip_base';
  select valor into remite from public.config_privada where clave = 'infobip_remitente';

  select net.http_post(
    url     := rtrim(btrim(base), '/') || '/sms/3/messages',
    body    := jsonb_build_object('messages', jsonb_build_array(jsonb_build_object(
                 'sender', coalesce(nullif(btrim(remite), ''), '899729'),
                 'destinations', jsonb_build_array(jsonb_build_object('to', '57' || p_cel)),
                 'content', jsonb_build_object(
                   'text', p_marca || ': tu codigo es ' || p_codigo ||
                           '. Vence en 15 minutos. No se lo des a nadie, ni a nosotros.' ||
                           E'\n\n@tugarantia.net #' || p_codigo,
                   'transliteration', 'COLOMBIAN'),
                 -- Un código vencido no se entrega: confundiría más que no llegar.
                 'options', jsonb_build_object('validityPeriod',
                   jsonb_build_object('amount', 15, 'timeUnit', 'MINUTES'))))),
    headers := jsonb_build_object(
                 'Authorization', 'App ' || btrim(llave),
                 'Content-Type',  'application/json',
                 'Accept',        'application/json'),
    timeout_milliseconds := 20000
  ) into pid;
  return pid;
end
$$;

-- Poner la tabla al día. Corre cada vez que alguien pide un código y cada vez
-- que Joan abre su CRM: sin pg_cron no hay quién lo haga a una hora fija, y si
-- solo corriera al pedir, lo viejo se quedaría hasta que alguien pidiera otro.
--   · Borra lo vencido.
--   · Copia qué contestó Cocom: pg_net guarda la respuesta unas horas y la borra.
--     OJO: sin saldo contestan HTTP 200. Lo que dice si salió es el grupo del
--     estado: 2, 4 y 5 son «no va a salir».
create or replace function public.codigos_clave_al_dia()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare f record; r record; grupo integer; nombre text;
begin
  delete from public.codigos_clave c
   where c.creado_en < now() - case when c.usado_en is null then interval '30 days' else interval '1 year' end;

  if to_regclass('net._http_response') is null then return; end if;
  for f in select c.id, c.peticion_id from public.codigos_clave c
            where c.peticion_id is not null and c.respuesta is null
              and c.creado_en > now() - interval '7 days'
            order by c.id desc limit 200
  loop
    select h.status_code, h.content::text as cuerpo, h.error_msg into r
      from net._http_response h where h.id = f.peticion_id;
    continue when not found;
    grupo := null; nombre := null;
    begin
      grupo  := (r.cuerpo::jsonb #>> '{messages,0,status,groupId}')::integer;
      nombre := r.cuerpo::jsonb #>> '{messages,0,status,name}';
    exception when others then null;   -- no era JSON: manda el código HTTP
    end;
    update public.codigos_clave set respuesta = case
        when r.error_msg is not null then 'error: ' || left(r.error_msg, 120)
        when r.status_code is null or r.status_code not between 200 and 299
          then 'rechazado: HTTP ' || coalesce(r.status_code::text, 'sin respuesta')
        when grupo in (2, 4, 5) then 'rechazado: ' || left(coalesce(nombre, 'grupo ' || grupo), 120)
        else 'salio' end
     where id = f.id;
  end loop;
end
$$;

-- ¿El código es el de este celular? La usan revisar_codigo_clave y
-- clave_con_codigo, para que no haya dos formas de adivinar.
create or replace function public.codigo_clave_mirar(p_cel text, p_codigo text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare f record; el_nuevo bigint; n integer; tarde boolean := false;
begin
  -- En fila: sin esto, mil intentos a la vez leerían todos el mismo contador.
  perform pg_advisory_xact_lock(hashtext('codigos_clave'), hashtext(p_cel));

  if coalesce(p_codigo, '') !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'motivo', 'codigo');
  end if;
  if (select coalesce(sum(c.intentos), 0) from public.codigos_clave c
       where c.creado_en > now() - interval '24 hours') >= 100 then
    return jsonb_build_object('ok', false, 'motivo', 'apagado');
  end if;
  if (select coalesce(sum(c.intentos), 0) from public.codigos_clave c
       where c.celular = p_cel and c.creado_en > now() - interval '24 hours') >= 10 then
    return jsonb_build_object('ok', false, 'motivo', 'muchos');
  end if;

  for f in select c.id, c.huella, c.vence_en from public.codigos_clave c
            where c.celular = p_cel and c.usado_en is null and c.anulado_en is null
              and c.creado_en > now() - interval '1 hour'
            order by c.id desc
  loop
    if f.vence_en > now() then
      el_nuevo := coalesce(el_nuevo, f.id);
      if extensions.crypt(p_codigo, f.huella) = f.huella then
        return jsonb_build_object('ok', true, 'id', f.id);
      end if;
    elsif extensions.crypt(p_codigo, f.huella) = f.huella then
      tarde := true;
    end if;
  end loop;

  -- Escribió uno que sí era suyo pero ya venció: se le dice, y no es adivinar.
  if tarde or el_nuevo is null then
    return jsonb_build_object('ok', false, 'motivo', 'vencido');
  end if;

  update public.codigos_clave set intentos = intentos + 1 where id = el_nuevo returning intentos into n;
  if n >= 5 then
    update public.codigos_clave set anulado_en = now()
     where celular = p_cel and usado_en is null and anulado_en is null;
    return jsonb_build_object('ok', false, 'motivo', 'anulado');
  end if;
  return jsonb_build_object('ok', false, 'motivo', 'codigo', 'quedan', 5 - n);
end
$$;

-- La misma regla de revisarContrasena (app/cuenta.js), aquí adentro: a esto lo
-- puede llamar cualquiera sin pasar por la app. Una prueba vigila que la lista
-- de prohibidas sea la misma. null = sirve.
create or replace function public.clave_nueva_sirve(p_clave text, p_cel text, p_cedula text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare numeros text; ced text;
begin
  if coalesce(length(p_clave), 0) < 8 then return 'clave_corta'; end if;
  if octet_length(p_clave) > 72 then return 'clave_larga'; end if;   -- bcrypt no mira más allá
  if lower(p_clave) = any (array['12345678', '123456789', '1234567890', 'contrasena', 'contraseña',
                                 'password', 'qwertyui', 'colombia', 'tugarantia', '11111111', '00000000',
                                 'abcd1234', 'iloveyou', 'bogota123']) then return 'clave_obvia'; end if;
  if p_clave ~ '^(.)\1+$' then return 'clave_repetida'; end if;
  numeros := regexp_replace(p_clave, '[^0-9]', '', 'g');
  if position(p_cel in numeros) > 0 then return 'clave_celular'; end if;
  ced := regexp_replace(coalesce(p_cedula, ''), '[^0-9]', '', 'g');
  if length(ced) >= 5 and position(ced in numeros) > 0 then return 'clave_cedula'; end if;
  return null;
end
$$;

-- El celular como lo guarda la casa: 10 dígitos que empiezan por 3. null = no sirve.
create or replace function public.codigo_clave_celular(p_celular text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when d ~ '^3[0-9]{9}$' then d when d ~ '^573[0-9]{9}$' then right(d, 10) end
    from (select regexp_replace(coalesce(p_celular, ''), '[^0-9]', '', 'g') as d) x
$$;


-- ====== 3. LO QUE LLAMA LA APP, SIN SESIÓN ======

-- «Mandarme el código». p_app = 'platachat' lo manda a nombre de PlataChat, que es
-- la app que esa persona conoce. Solo esos dos nombres: a esto lo llama cualquiera,
-- y un texto libre sería mandar mensajes ajenos con nuestro número.
create or replace function public.pedir_codigo_clave(p_celular text, p_app text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cel text := public.codigo_clave_celular(p_celular);
  mandados integer; fallos integer; ultimo timestamptz; en_hora integer; en_dia integer;
  a_donde text; codigo text; fila bigint;
begin
  if cel is null then
    return jsonb_build_object('ok', false, 'motivo', 'celular');
  end if;

  -- 1. ¿Se puede mandar hoy? Va primero y es igual para cualquier número.
  select count(*) filter (where c.peticion_id is not null), coalesce(sum(c.intentos), 0)
    into mandados, fallos
    from public.codigos_clave c where c.creado_en > now() - interval '24 hours';
  if mandados >= 100 or fallos >= 100
     or (select count(*) from public.config_privada
          where clave in ('infobip_llave', 'infobip_base') and btrim(coalesce(valor, '')) <> '') < 2 then
    return jsonb_build_object('ok', false, 'motivo', 'apagado');
  end if;

  -- 2. Los topes de este celular. En fila, para que dos toques no manden dos.
  perform pg_advisory_xact_lock(hashtext('codigos_clave'), hashtext(cel));
  select max(c.creado_en), count(*) filter (where c.creado_en > now() - interval '1 hour'), count(*)
    into ultimo, en_hora, en_dia
    from public.codigos_clave c where c.celular = cel and c.creado_en > now() - interval '24 hours';
  if ultimo > now() - interval '60 seconds' then
    return jsonb_build_object('ok', false, 'motivo', 'espera',
      'segundos', greatest(1, ceil(60 - extract(epoch from now() - ultimo))::integer));
  end if;
  if en_hora >= 3 or en_dia >= 6 then
    return jsonb_build_object('ok', false, 'motivo', 'muchas');
  end if;

  -- 3. Borrar lo viejo, y copiar lo que haya contestado Cocom antes de que se borre.
  perform public.codigos_clave_al_dia();

  -- 4. El código. La fila se anota siempre; si no se manda, su huella es la de
  --    algo que no son seis números, o sea que no hay código que la abra.
  codigo  := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  a_donde := public.codigo_clave_destino(cel);
  insert into public.codigos_clave (celular, destino, vence_en, huella)
  values (cel, a_donde, now() + interval '15 minutes',
          extensions.crypt(case when a_donde = 'sms' then codigo else encode(extensions.gen_random_bytes(12), 'hex') end,
                           extensions.gen_salt('bf')))
  returning id into fila;

  if a_donde = 'sms' then
    update public.codigos_clave
       set peticion_id = public.codigo_clave_mandar(cel, codigo, case when p_app = 'platachat' then 'PlataChat' else 'Tu Garantia' end)
     where id = fila;
  elsif a_donde in ('sin_juntar', 'otro_numero', 'equipo')
    and not exists (select 1 from public.ayudas_clave a where a.celular = cel and a.estado = 'nueva'
                       and a.creada_en > now() - interval '24 hours') then
    insert into public.ayudas_clave (celular, nota) values (cel, case a_donde
      when 'sin_juntar'  then 'Pidió el código por mensaje y no le llega: su cuenta no está junta con su ficha.'
      when 'otro_numero' then 'Pidió el código por mensaje y no le llega: su ficha tiene otro número.'
      else 'Pidió el código por mensaje y no le llega: es una cuenta del equipo.' end);
  end if;

  return jsonb_build_object('ok', true, 'minutos', 15, 'otra_vez_en', 60);
end
$$;

-- «Seguir»: ¿es ese? No lo gasta. Al acertar deja 15 minutos para escoger la
-- contraseña, una sola vez: si no, revisar a cada rato lo dejaría vivo siempre.
create or replace function public.revisar_codigo_clave(p_celular text, p_codigo text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare cel text := public.codigo_clave_celular(p_celular); r jsonb;
begin
  if cel is null then return jsonb_build_object('ok', false, 'motivo', 'celular'); end if;
  r := public.codigo_clave_mirar(cel, p_codigo);
  if (r ->> 'ok')::boolean is not true then return r; end if;
  update public.codigos_clave
     set vence_en = greatest(vence_en, now() + interval '15 minutes'), revisado_en = now()
   where id = (r ->> 'id')::bigint and revisado_en is null;
  return jsonb_build_object('ok', true);
end
$$;

-- «Guardar y entrar». Después de esto la app entra como siempre, con el celular
-- y la contraseña nueva: aquí no se abre ninguna sesión.
create or replace function public.clave_con_codigo(p_celular text, p_codigo text, p_clave text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare cel text := public.codigo_clave_celular(p_celular); r jsonb; mal text; ced text; c_uid uuid;
begin
  if cel is null then return jsonb_build_object('ok', false, 'motivo', 'celular'); end if;
  r := public.codigo_clave_mirar(cel, p_codigo);
  if (r ->> 'ok')::boolean is not true then return r; end if;

  -- Otra vez, porque desde que lo pidió Joan pudo separar la cuenta o cambiar el número.
  if public.codigo_clave_destino(cel) <> 'sms' then
    return jsonb_build_object('ok', false, 'motivo', 'recado');
  end if;

  select f.cedula into ced from public.socios_historial f
   where f.auth_celular = cel and f.auth_vinculada_en is not null limit 1;
  mal := public.clave_nueva_sirve(p_clave, cel, ced);
  if mal is not null then return jsonb_build_object('ok', false, 'motivo', mal); end if;

  select c.uid into c_uid from public.cuenta_de_celular(cel) c;
  update auth.users
     set encrypted_password = extensions.crypt(p_clave, extensions.gen_salt('bf', 10)), updated_at = now()
   where id = c_uid;
  begin
    delete from auth.refresh_tokens where user_id::text = c_uid::text;
    delete from auth.sessions where user_id::text = c_uid::text;
  exception when others then
    null;   -- la contraseña ya cambió; las sesiones viejas vencen solas en una hora
  end;

  update public.codigos_clave set usado_en = now(), huella = '' where id = (r ->> 'id')::bigint;
  update public.codigos_clave set anulado_en = now()
   where celular = cel and usado_en is null and anulado_en is null;
  -- Ya entró: si el recado siguiera abierto, Joan le pondría otra clave encima.
  update public.ayudas_clave set estado = 'atendida' where celular = cel and estado = 'nueva';
  return jsonb_build_object('ok', true);
end
$$;


-- ====== 4. LO QUE VE JOAN EN SU CRM ======
create or replace function public.claves_por_sms_joan(p_clave text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.clave_ok(p_clave) then
    perform pg_sleep(1);
    raise exception 'clave de sincronización incorrecta';
  end if;
  perform public.codigos_clave_al_dia();
  return jsonb_build_object(
    'ok', true,
    'cambios', coalesce((
      select jsonb_agg(jsonb_build_object('celular', c.celular, 'en', c.usado_en) order by c.usado_en desc)
        from public.codigos_clave c where c.usado_en > now() - interval '30 days'), '[]'::jsonb),
    'envios', (
      select jsonb_build_object(
               'encendido', (select count(*) from public.config_privada
                              where clave in ('infobip_llave', 'infobip_base') and btrim(coalesce(valor, '')) <> '') = 2,
               'mandados', count(*),
               'salieron', count(*) filter (where c.respuesta = 'salio'),
               'rechazados', count(*) filter (where c.respuesta <> 'salio'),
               -- Solo si después no salió ninguno: cuando vuelven a salir, ya no hay qué avisar.
               'ultimo_rechazo', (
                 select jsonb_build_object('celular', x.celular, 'en', x.creado_en, 'que', x.respuesta)
                   from public.codigos_clave x
                  where x.respuesta <> 'salio' and x.creado_en > now() - interval '7 days'
                    and not exists (select 1 from public.codigos_clave y where y.respuesta = 'salio' and y.id > x.id)
                  order by x.id desc limit 1))
        from public.codigos_clave c
       where c.peticion_id is not null and c.creado_en > now() - interval '7 days'));
end
$$;


-- ====== 5. UNA CUENTA BORRADA SE LLEVA SUS CÓDIGOS ======
-- Por el camino que sea, igual que la historia laboral (20261103). Nunca impide borrar.
create or replace function public.codigos_clave_al_borrar_la_cuenta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare cel text;
begin
  cel := substring(lower(coalesce(old.email, '')) from '^57([0-9]{10})@tugarantia\.net$');
  if cel is not null then delete from public.codigos_clave where celular = cel; end if;
  return old;
exception when others then
  return old;
end
$$;

do $$
begin
  execute 'drop trigger if exists codigos_clave_al_borrar_la_cuenta on auth.users';
  execute 'create trigger codigos_clave_al_borrar_la_cuenta after delete on auth.users '
       || 'for each row execute function public.codigos_clave_al_borrar_la_cuenta()';
exception when others then
  raise notice 'FALTA: no pude poner el disparador sobre auth.users (%). Lo demás quedó.', sqlerrm;
end $$;


-- ====== 6. LAS REJAS ======
-- Supabase le da permiso a la llave pública sobre toda función nueva: se quita
-- a todas y se devuelve solo donde toca.
revoke all on function public.codigo_clave_destino(text)            from public, anon, authenticated;
revoke all on function public.codigo_clave_mandar(text, text, text) from public, anon, authenticated;
revoke all on function public.codigos_clave_al_dia()                from public, anon, authenticated;
revoke all on function public.codigos_clave_al_borrar_la_cuenta()   from public, anon, authenticated;
revoke all on function public.codigo_clave_mirar(text, text)        from public, anon, authenticated;
revoke all on function public.clave_nueva_sirve(text, text, text)   from public, anon, authenticated;
revoke all on function public.codigo_clave_celular(text)            from public, anon, authenticated;
revoke all on function public.pedir_codigo_clave(text, text)        from public, anon, authenticated;
revoke all on function public.revisar_codigo_clave(text, text)      from public, anon, authenticated;
revoke all on function public.clave_con_codigo(text, text, text)    from public, anon, authenticated;
revoke all on function public.claves_por_sms_joan(text)             from public, anon, authenticated;

-- Quien olvidó su contraseña no tiene sesión; y si a la app le quedó una vieja,
-- tampoco puede estorbarle. Por eso las dos, como pedir_ayuda_clave.
grant execute on function public.pedir_codigo_clave(text, text)     to anon, authenticated;
grant execute on function public.revisar_codigo_clave(text, text)   to anon, authenticated;
grant execute on function public.clave_con_codigo(text, text, text) to anon, authenticated;
grant execute on function public.claves_por_sms_joan(text)          to anon;

notify pgrst, 'reload schema';


-- ====== 7. ¿QUEDÓ? ======
select 1 as n, 'La tabla está, con RLS y sin ninguna política' as que,
       coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.codigos_clave')), false)
       and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = 'codigos_clave') as ok
union all
select 2, 'Nadie la lee desde afuera',
       not has_table_privilege('anon', 'public.codigos_clave', 'select, insert, update, delete')
       and not has_table_privilege('authenticated', 'public.codigos_clave', 'select, insert, update, delete')
union all
select 3, 'La app puede pedir, revisar y cambiar sin sesión',
       has_function_privilege('anon', 'public.pedir_codigo_clave(text, text)', 'execute')
       and has_function_privilege('anon', 'public.revisar_codigo_clave(text, text)', 'execute')
       and has_function_privilege('anon', 'public.clave_con_codigo(text, text, text)', 'execute')
union all
select 4, 'Lo de adentro no se puede llamar desde afuera',
       (select count(*) = 7 and not bool_or(has_function_privilege('anon', p.oid, 'execute')
                                         or has_function_privilege('authenticated', p.oid, 'execute'))
          from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('codigo_clave_destino', 'codigo_clave_mandar', 'codigos_clave_al_dia',
                             'codigo_clave_mirar', 'clave_nueva_sirve', 'codigo_clave_celular',
                             'codigos_clave_al_borrar_la_cuenta'))
union all
select 5, 'Lo de Joan pide su clave',
       (select position('clave_ok' in p.prosrc) > 0 from pg_proc p
         where p.oid = 'public.claves_por_sms_joan(text)'::regprocedure)
union all
select 6, 'Un celular mal escrito se rechaza (y compila)',
       (public.pedir_codigo_clave('123') ->> 'motivo') = 'celular'
union all
select 7, 'La regla de contraseñas contesta',
       public.clave_nueva_sirve('Colombia', '3000000000', null) = 'clave_obvia'
       and public.clave_nueva_sirve('x3000000000', '3000000000', null) = 'clave_celular'
       and public.clave_nueva_sirve('mi perro Tobi 7', '3000000000', '52000000') is null
union all
select 8, 'Si se borra una cuenta, se van sus códigos',
       exists (select 1 from pg_trigger t where t.tgrelid = 'auth.users'::regclass and t.tgenabled <> 'D'
                  and t.tgname = 'codigos_clave_al_borrar_la_cuenta')
order by 1;
