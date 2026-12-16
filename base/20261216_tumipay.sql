-- ===========================================================================
-- TUMIPAY: LA PLATA QUE ENTRA Y LA QUE SALE, ANOTADA AQUÍ — 16 de diciembre de 2026
--
-- PARA JOAN: Supabase → SQL Editor → New query → pegar TODO este archivo → Run.
-- Se puede correr dos veces: la segunda no cambia nada. Va DESPUÉS de todo lo
-- de base/ (el último antes de este es 20261127_anfitrion.sql). Al final sale
-- UNA TABLA: cada fila es una comprobación y TODAS tienen que decir true.
-- Después: Settings → API → «Reload schema». Para mirarla otro día sin cambiar
-- nada: base/comprobar_20261216_tumipay.sql.
--
-- NO ENCIENDE NADA. Con este archivo corrido y nada más:
--   · ningún cliente ve el botón de pagar (empieza en «nadie»);
--   · no sale ni un peso: para enviar hace falta además la función del servidor
--     (supabase/functions/tumipay), las llaves de TumiPay puestas por ti en
--     Edge Functions → Secrets, y tu PIN de envíos, que creas en el CRM.
--
-- ---------------------------------------------------------------------------
-- LO QUE PIDIÓ JOAN, con sus palabras (16-dic-2026)
--
-- «conecta el crm con tumipay para no tener que hacer las dispersiones
-- manualmente con copiar y pegar si no que sea automatico, aparte los payin que
-- se reflejen en tumipay tambien se puedan reflejar en el crm, tambien quiero
-- que desde la app del cliente aparezca un boton de pago y que puedan pagar
-- directamente desde ahi».
--
-- QUIÉN HACE QUÉ
--
--   · La BASE (este archivo) guarda cada movimiento y decide: quién puede pagar,
--     cuánto, si ya hay un pago en camino, si un crédito ya tiene su envío, los
--     topes y el PIN. Nunca habla con TumiPay.
--   · La FUNCIÓN del servidor (supabase/functions/tumipay) es la única que habla
--     con TumiPay. Las llaves viven solo en sus secretos: no están aquí, ni en
--     el repositorio, ni en el CRM, ni en la app.
--   · El CRM anota el pago en el crédito con SU motor, como si Joan lo
--     registrara a mano. La base no calcula deudas.
--
-- LAS REGLAS DE LA PLATA, Y DÓNDE SE CUMPLEN
--
--   1. UN PAGO ES UN PAGO CUANDO TUMIPAY LO CONFIRMA. El teléfono propone un
--      monto; lo que se anota es lo que TumiPay contestó al preguntarle. El
--      aviso que manda TumiPay solo despierta a la función: su firma no cubre
--      ni el estado ni el monto, así que se vuelve a preguntar siempre.
--   2. CUENTA LA HORA EN QUE PAGÓ, no la hora en que el CRM lo anota
--      (pagado_en). Quien pagó el 30 a las 11 de la noche pagó el 30, aunque el
--      CRM se abra el 2.
--   3. «APROBADO» NO SE DEVUELVE. Un aviso atrasado que diga «pendiente» o
--      «rechazado» no puede borrar un pago confirmado. Al revés sí: una llave
--      que figuraba vencida y sí se pagó queda aprobada.
--   4. UN ENVÍO POR CRÉDITO. Lo garantiza un índice único, no una pantalla: ni
--      dos computadores ni dos toques seguidos pueden abrir dos envíos vivos
--      para el mismo crédito.
--   5. EL ENVÍO PIDE LA CLAVE Y ADEMÁS EL PIN DE ENVÍOS, que se comprueba aquí
--      y no en la pantalla, se guarda cifrado (bcrypt) y solo aguanta cinco
--      intentos cada 15 minutos. Es OTRO PIN, distinto del que abre el CRM.
--   6. DOS TOPES que el CRM no puede subir: por envío y por día. Se cambian solo
--      aquí, en el editor de SQL (las dos líneas están al final).
--   7. MIENTRAS SEAN LLAVES DE PRUEBA, los clientes de verdad no ven nada: solo
--      el cliente de laboratorio. La función dice en qué ambiente está y la base
--      lo recuerda.
--
-- LO QUE VE CADA QUIEN
--   · El cliente: solo lo suyo, con su sesión (pagos_de_mi_cuenta). No ve lo que
--     cobra TumiPay.
--   · Joan: todo, con la clave de sincronización (tumipay_panel).
--   · El equipo: nada. Ninguna función de este archivo se abre con su sesión.
--
-- LO QUE NO HACE: no suma garantía, no cierra créditos y no calcula mora. Eso es
-- del motor, en el CRM.
-- ===========================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
do $$
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null then
    raise exception 'Primero corre base/20261022d_el_equipo_con_la_clave_de_joan.sql y lo que va después. Este archivo va al final. No se tocó nada.';
  end if;
  if to_regprocedure('public.celular_de_sesion()') is null
     or to_regprocedure('public.clave_ok(text)') is null
     or to_regprocedure('public.solo_digitos(text)') is null
     or to_regprocedure('public.puede_intentar_tope(text, integer)') is null
     or to_regprocedure('public.anotar_fallo(text)') is null
     or to_regprocedure('public.limpiar_fallos(text)') is null
     or to_regclass('public.config_privada') is null then
    raise exception 'Falta lo de base/supabase.sql o de 20260911 (celular_de_sesion, clave_ok, el freno). No se tocó nada.';
  end if;
  if to_regclass('public.vinculos') is null or to_regclass('public.registros') is null then
    raise exception 'Falta lo de base/20261007_una_puerta.sql o la tabla de registros. No se tocó nada.';
  end if;
end $$;

create extension if not exists pgcrypto with schema extensions;

-- ====== 1. LAS DOS TABLAS ======
create table if not exists public.movimientos_tumipay (
  id               bigint generated always as identity primary key,
  tipo             text        not null check (tipo in ('cobro', 'desembolso')),
  ambiente         text        not null check (ambiente in ('pruebas', 'real')),
  -- app: lo pidió el cliente. crm: lo envió Joan. hub: se hizo en la página de
  -- TumiPay (un enlace a mano) y se trajo con la lista.
  origen           text        not null check (origen in ('app', 'crm', 'hub')),
  -- La nuestra: única por movimiento, y la misma en cada reintento.
  referencia       text        not null unique check (length(referencia) between 1 and 255),
  ticket           text        unique,          -- la de TumiPay
  llave            text,                        -- la ficha del cliente en la nube
  celular          text,
  nombre           text,
  documento        text,
  tipo_doc         text,
  correo           text,
  credito          text,                        -- CR-0042
  credito_id       text,                        -- el id del crédito en el CRM (solo envíos)
  que              text        check (que in ('todo', 'cuota', 'abono')),
  cuota            integer,
  monto            bigint      not null check (monto > 0),
  medio            text,
  estado           text        not null default 'creado'
                   check (estado in ('creado', 'pendiente', 'aprobado', 'rechazado', 'vencido', 'error')),
  monto_confirmado bigint,                      -- lo que TumiPay dijo que entró
  monto_final      numeric,                     -- después de lo que cobra TumiPay
  instrucciones    jsonb,                       -- la llave, el código o el enlace para pagar
  vence_en         timestamptz,
  pagado_en        timestamptz,                 -- LA HORA QUE CUENTA
  destino          jsonb,                       -- solo envíos: a dónde va la plata
  titular          jsonb,                       -- solo envíos: de quién dijo TumiPay que es
  ojo              text,                        -- por qué no se puede anotar solo
  detalle          text,                        -- lo que contestó TumiPay, en corto
  anotado_en       timestamptz,                 -- cuándo quedó en el crédito, en el CRM
  anotado_credito  text,
  anotado_como     text        check (anotado_como in ('solo', 'joan', 'aparte', 'antes')),
  tomado_por       text,                        -- el computador que lo está anotando ahora mismo
  tomado_en        timestamptz,
  revisado_en      timestamptz,                 -- la última vez que se le preguntó a TumiPay
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);
create index if not exists movimientos_tumipay_por_llave on public.movimientos_tumipay (llave, creado_en desc);
create index if not exists movimientos_tumipay_vivos on public.movimientos_tumipay (creado_en)
  where estado in ('creado', 'pendiente');
create index if not exists movimientos_tumipay_por_anotar on public.movimientos_tumipay (pagado_en)
  where tipo = 'cobro' and estado = 'aprobado' and anotado_en is null;
-- LA REGLA 4. En real, un envío aprobado también ocupa el crédito para siempre.
-- En pruebas no: si no, el crédito de laboratorio serviría para una sola prueba.
create unique index if not exists movimientos_tumipay_un_envio_real
  on public.movimientos_tumipay (credito_id)
  where tipo = 'desembolso' and ambiente = 'real' and estado in ('creado', 'pendiente', 'aprobado');
create unique index if not exists movimientos_tumipay_un_envio_de_prueba
  on public.movimientos_tumipay (credito_id)
  where tipo = 'desembolso' and ambiente = 'pruebas' and estado in ('creado', 'pendiente');

-- Cada aviso de TumiPay, completo, tal como llegó.
create table if not exists public.avisos_tumipay (
  id          bigint generated always as identity primary key,
  recibido_en timestamptz not null default now(),
  ticket      text,
  referencia  text,
  estado      text,
  firma_ok    boolean     not null default false,
  cuerpo      jsonb       not null,
  veces       integer     not null default 1
);
create unique index if not exists avisos_tumipay_uno
  on public.avisos_tumipay (coalesce(ticket, ''), coalesce(referencia, ''), coalesce(estado, ''), firma_ok);

alter table public.movimientos_tumipay enable row level security;
alter table public.avisos_tumipay enable row level security;
revoke all on table public.movimientos_tumipay from public, anon, authenticated;
revoke all on table public.avisos_tumipay from public, anon, authenticated;
do $$
begin
  execute 'revoke all on sequence public.movimientos_tumipay_id_seq from public, anon, authenticated';
  execute 'revoke all on sequence public.avisos_tumipay_id_seq from public, anon, authenticated';
exception when others then
  raise notice 'No encontré las secuencias (%): las tablas siguen cerradas igual.', sqlerrm;
end $$;

-- ====== 2. LOS AJUSTES ======
-- «desde»: lo que se haya cobrado en la página de TumiPay ANTES de conectar ya
-- lo anotó Joan a mano. Se trae para verlo, no para volverlo a anotar.
insert into public.config_privada (clave, valor)
values ('tumipay', jsonb_build_object(
  'quien', 'nadie', 'ambiente', 'pruebas', 'desde', now(),
  'orden', '[{"orden":["BREB","PSE","EFECTY","CARD"]}]'::jsonb, 'apagados', '[]'::jsonb,
  'tope_envio', 3000000, 'tope_dia', 10000000)::text)
on conflict (clave) do nothing;

create or replace function public.tumipay_cfg()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare c jsonb;
begin
  begin
    select valor::jsonb into c from public.config_privada where clave = 'tumipay';
  exception when others then
    c := null;      -- un ajuste mal escrito apaga, no enciende
  end;
  return jsonb_build_object('quien', 'nadie', 'ambiente', 'pruebas',
    'orden', '[{"orden":["BREB","PSE","EFECTY","CARD"]}]'::jsonb, 'apagados', '[]'::jsonb,
    'tope_envio', 3000000, 'tope_dia', 10000000) || coalesce(c, '{}'::jsonb);
end
$$;

-- El día en Colombia de una hora: la fecha con la que se anota un pago.
create or replace function public.tumipay_dia(p_cuando timestamptz)
returns text
language sql
immutable
set search_path = public
as $$ select to_char(p_cuando at time zone 'America/Bogota', 'YYYY-MM-DD') $$;

-- El cliente de laboratorio: ningún celular de Colombia empieza por 399.
create or replace function public.tumipay_es_de_prueba(p_cel text)
returns boolean
language sql
immutable
set search_path = public
as $$ select coalesce(p_cel, '') ~ '^399[0-9]{7}$' $$;

-- ¿A este celular se le muestra el botón? Con llaves de prueba, solo al de
-- laboratorio, diga lo que diga el interruptor.
create or replace function public.tumipay_encendido(p_cel text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare c jsonb;
begin
  c := public.tumipay_cfg();
  if c ->> 'quien' = 'todos' and c ->> 'ambiente' = 'real' then return true; end if;
  return coalesce(c ->> 'quien', 'nadie') in ('prueba', 'todos') and public.tumipay_es_de_prueba(p_cel);
end
$$;

-- Los medios que ve el cliente, en orden, por tramos de monto. El primero es el
-- recomendado.
create or replace function public.tumipay_medios()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare c jsonb; r jsonb;
begin
  c := public.tumipay_cfg();
  select coalesce(jsonb_agg(jsonb_build_object('hasta', t.tramo -> 'hasta', 'orden',
           (select coalesce(jsonb_agg(m.medio order by m.n), '[]'::jsonb)
              from jsonb_array_elements_text(t.tramo -> 'orden') with ordinality as m(medio, n)
             where m.medio in ('BREB', 'PSE', 'EFECTY', 'CARD')
               and not coalesce(c -> 'apagados', '[]'::jsonb) ? m.medio)) order by t.n), '[]'::jsonb)
    into r
    from jsonb_array_elements(c -> 'orden') with ordinality as t(tramo, n);
  return r;
exception when others then
  return '[{"hasta":null,"orden":["BREB","PSE"]}]'::jsonb;
end
$$;

-- ¿LA CUENTA QUE EL CLIENTE TIENE EN PANTALLA YA TRAE ESTE PAGO? El CRM mete en su
-- paquete las referencias que anotó (datos.tumipay). No se compara por horas: un
-- paquete que iba subiendo justo cuando se anotó el pago llega DESPUÉS y trae la
-- deuda vieja, y la app le diría «paga» a quien acaba de pagar. Lo que Joan dejó
-- aparte nunca va a estar en un crédito: eso ya está resuelto.
create or replace function public.tumipay_en_la_cuenta(m public.movimientos_tumipay, p_datos jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select m.anotado_en is not null
     and (coalesce(m.anotado_como, '') in ('aparte', 'antes')
          or coalesce(case when jsonb_typeof(p_datos -> 'tumipay') = 'array' then (p_datos -> 'tumipay') ? m.referencia end, false))
$$;

-- Un movimiento como lo ve su dueño. Sin lo que cobra TumiPay.
create or replace function public.tumipay_para_el_cliente(m public.movimientos_tumipay, p_datos jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('referencia', m.referencia, 'credito', m.credito, 'que', m.que, 'cuota', m.cuota,
    'monto', coalesce(m.monto_confirmado, m.monto), 'pedido', m.monto, 'medio', m.medio, 'estado', m.estado,
    'creado_en', m.creado_en, 'vence_en', m.vence_en, 'pagado_en', m.pagado_en,
    'ahora', now(),                       -- el «Vence en 14:32» no puede salir del reloj del teléfono
    'instrucciones', case when m.estado = 'pendiente' then m.instrucciones end,
    'en_tu_cuenta', public.tumipay_en_la_cuenta(m, p_datos))
$$;

-- ====== 3. LO DEL CLIENTE, CON SU SESIÓN ======

-- 3a. ¿Veo el botón? ¿Con qué puedo pagar? ¿Qué he pagado?
create or replace function public.pagos_de_mi_cuenta()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare cel text; r public.socios_historial; tiene_correo boolean;
begin
  cel := public.celular_de_sesion();
  if cel is null then return jsonb_build_object('ok', false, 'motivo', 'sin_sesion'); end if;
  select * into r from public.socios_historial
   where auth_vinculada_en is not null and auth_celular = cel
   order by actualizado_en desc limit 1;
  if not found then
    return jsonb_build_object('ok', true, 'encendido', false, 'motivo', 'sin_vincular', 'movimientos', '[]'::jsonb);
  end if;
  tiene_correo := public.tumipay_correo(cel, r.cedula, null) is not null;
  return jsonb_build_object('ok', true,
    'encendido', public.tumipay_encendido(cel),
    'pruebas', (public.tumipay_cfg() ->> 'ambiente') is distinct from 'real',
    'minimo', 20000, 'maximo', 2000000,
    'medios', public.tumipay_medios(),
    'pide_correo', not tiene_correo,
    'movimientos', coalesce((
      select jsonb_agg(public.tumipay_para_el_cliente(x, r.datos) order by x.id desc)
        from (select * from public.movimientos_tumipay m
               where m.tipo = 'cobro' and m.llave = r.cedula and m.origen = 'app'
                 and m.estado in ('pendiente', 'aprobado', 'rechazado', 'vencido')
                 and m.creado_en > now() - interval '60 days'
               order by m.id desc limit 12) x), '[]'::jsonb));
end
$$;

-- 3b. El correo que pide TumiPay: el que escriba ahora, el del registro, o el de
-- su último pago. No se inventa uno.
create or replace function public.tumipay_correo(p_cel text, p_llave text, p_escrito text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare c text; forma text := '^[^@[:space:]]{1,64}@[^@[:space:]]+\.[A-Za-z]{2,}$';
begin
  c := lower(btrim(coalesce(p_escrito, '')));
  if c <> '' then
    return case when length(c) <= 120 and c ~ forma then c end;
  end if;
  select lower(btrim(g.datos ->> 'correo')) into c from public.registros g
   where public.solo_digitos(g.telefono) in (p_cel, '57' || p_cel) and g.estado <> 'descartado'
     and lower(btrim(coalesce(g.datos ->> 'correo', ''))) ~ forma and length(g.datos ->> 'correo') <= 120
   order by g.id desc limit 1;
  if c is not null then return c; end if;
  select m.correo into c from public.movimientos_tumipay m
   where m.tipo = 'cobro' and m.llave = p_llave and m.correo is not null order by m.id desc limit 1;
  return c;
end
$$;

-- 3c. ABRIR UN COBRO. La llama la función del servidor con la sesión del cliente.
-- Aquí se decide si se puede; hablar con TumiPay viene después. Quien la llame
-- sin la función solo deja una fila «creado» que nunca se aprueba.
create or replace function public.pago_iniciar(p_credito text, p_monto bigint, p_medio text, p_que text,
                                               p_cuota integer default null, p_correo text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cel     text;
  r       public.socios_historial;
  cred    jsonb;
  m       public.movimientos_tumipay;
  debe    numeric;
  v_medio text := upper(btrim(coalesce(p_medio, '')));
  v_que   text := lower(btrim(coalesce(p_que, '')));
  v_doc   text;
  v_tipo  text;
  v_corr  text;
  v_min   integer;
  amb     text;
begin
  cel := public.celular_de_sesion();
  if cel is null then
    perform pg_sleep(0.3);
    return jsonb_build_object('ok', false, 'motivo', 'sin_sesion');
  end if;
  if not public.tumipay_encendido(cel) then return jsonb_build_object('ok', false, 'motivo', 'apagado'); end if;
  if not public.puede_intentar_tope('tp:' || cel, 12) then return jsonb_build_object('ok', false, 'motivo', 'freno'); end if;
  perform public.anotar_fallo('tp:' || cel);

  select * into r from public.socios_historial
   where auth_vinculada_en is not null and auth_celular = cel
   order by actualizado_en desc limit 1;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin_vincular'); end if;
  -- Uno a la vez por cliente: dos toques seguidos no abren dos cobros.
  perform pg_advisory_xact_lock(hashtext('tumipay_pago:' || r.cedula));

  if not exists (select 1 from jsonb_array_elements(public.tumipay_medios()) t where t -> 'orden' ? v_medio) then
    return jsonb_build_object('ok', false, 'motivo', 'medio');
  end if;
  if v_que not in ('todo', 'cuota', 'abono') then return jsonb_build_object('ok', false, 'motivo', 'datos'); end if;

  select c into cred
    from jsonb_array_elements(case when jsonb_typeof(r.datos -> 'creditos') = 'array' then r.datos -> 'creditos' else '[]'::jsonb end) c
   where c ->> 'codigo' = p_credito and coalesce(c ->> 'pagado', 'false') <> 'true'
   limit 1;
  if cred is null then return jsonb_build_object('ok', false, 'motivo', 'credito'); end if;

  -- LO MÁS QUE PUEDE DEBER. No es la cuenta (esa la hacen la app y el CRM con el
  -- motor): es un techo para que un error de dedo no cobre diez veces la cuota.
  -- El doble, porque el paquete puede ser de hace días y el recargo corre.
  debe := greatest(coalesce((cred ->> 'total_hoy')::numeric, 0), coalesce((cred ->> 'saldo_plan')::numeric, 0),
                   coalesce((cred ->> 'saldar_hoy')::numeric, 0));
  if debe <= 0 then return jsonb_build_object('ok', false, 'motivo', 'credito'); end if;
  -- El mínimo son 20.000, o lo que falte si es menos: de todo el crédito, o de la
  -- cuota que corre (a quien ya le abonó casi todo le quedan 12.000 por pagar).
  if p_monto is null or p_monto < least(20000, ceil(debe), case when v_que in ('cuota', 'todo') and (cred ->> 'total_hoy')::numeric > 0
       then ceil((cred ->> 'total_hoy')::numeric) else 20000 end) then return jsonb_build_object('ok', false, 'motivo', 'minimo'); end if;
  if v_medio = 'EFECTY' and p_monto < 10000 then return jsonb_build_object('ok', false, 'motivo', 'minimo_efecty'); end if;
  if v_medio = 'PSE' and p_monto < 2000 then return jsonb_build_object('ok', false, 'motivo', 'minimo'); end if;
  if p_monto > 2000000 then return jsonb_build_object('ok', false, 'motivo', 'maximo'); end if;
  if p_monto > debe * 2 then return jsonb_build_object('ok', false, 'motivo', 'de_mas'); end if;

  -- YA PAGÓ Y TODAVÍA NO SE VE EN SU CUENTA: no se le cobra otra vez. Un abono
  -- también frena: lo que la app le muestra todavía no lo descuenta, y pagaría de
  -- más. El freno dura tres días, para que un CRM sin abrir no le impida pagar la
  -- cuota siguiente.
  select * into m from public.movimientos_tumipay x
   where x.tipo = 'cobro' and x.llave = r.cedula and x.credito = p_credito and x.estado = 'aprobado'
     and x.origen = 'app' and x.pagado_en > now() - interval '3 days'
     and not public.tumipay_en_la_cuenta(x, r.datos)
   order by x.id desc limit 1;
  if found then
    return jsonb_build_object('ok', false, 'motivo', 'ya_pago', 'movimiento', public.tumipay_para_el_cliente(m, r.datos));
  end if;

  amb := case when (public.tumipay_cfg() ->> 'ambiente') = 'real' then 'real' else 'pruebas' end;
  -- LA MISMA LLAVE, OTRA VEZ. Si ya pidió una llave o un código por este mismo
  -- valor y sigue viva, se le devuelve esa: con dos llaves podría pagar las dos.
  if v_medio in ('BREB', 'EFECTY') then
    select * into m from public.movimientos_tumipay x
     where x.tipo = 'cobro' and x.llave = r.cedula and x.credito = p_credito and x.monto = p_monto and x.medio = v_medio
       and x.ambiente = amb and x.estado = 'pendiente' and x.instrucciones is not null
       and x.vence_en > now() + interval '2 minutes'
     order by x.id desc limit 1;
    if found then
      return jsonb_build_object('ok', true, 'ya', true, 'movimiento', public.tumipay_para_el_cliente(m, r.datos));
    end if;
  end if;

  -- El documento: la cédula de su ficha; si la ficha va por celular, el del registro.
  v_doc := public.solo_digitos(r.cedula);
  if v_doc = cel or v_doc = '' or length(v_doc) not between 4 and 15 then v_doc := null; end if;
  select coalesce(v_doc, nullif(public.solo_digitos(coalesce(g.datos ->> 'documento', '')), '')),
         case g.datos ->> 'tipo_doc' when 'Cédula de extranjería' then 'CE' when 'Pasaporte' then 'PPN' else 'CC' end
    into v_doc, v_tipo
    from public.registros g
   where public.solo_digitos(g.telefono) in (cel, '57' || cel) and g.estado <> 'descartado'
     and (v_doc is null or public.solo_digitos(coalesce(g.datos ->> 'documento', '')) = v_doc)
   order by g.id desc limit 1;
  if not found then
    v_doc := public.solo_digitos(r.cedula);
    if v_doc = cel or v_doc = '' or length(v_doc) not between 4 and 15 then v_doc := null; end if;
    v_tipo := 'CC';
  end if;
  if v_doc is null then return jsonb_build_object('ok', false, 'motivo', 'documento'); end if;

  v_corr := public.tumipay_correo(cel, r.cedula, p_correo);
  if v_corr is null then return jsonb_build_object('ok', false, 'motivo', 'correo'); end if;

  -- HASTA CUÁNDO VALE: nunca más allá de las 11:59 p. m. de hoy. El valor es el
  -- de HOY; mañana puede correr un día más de recargo, y un código que siguiera
  -- vivo dejaría al cliente pagando una cifra que ya no es.
  v_min := greatest(15, floor(extract(epoch from
             (((now() at time zone 'America/Bogota')::date + 1)::timestamp at time zone 'America/Bogota') - now()) / 60)::integer - 1);
  v_min := least(v_min, case v_medio when 'BREB' then 15 when 'EFECTY' then 1440 else 720 end);

  insert into public.movimientos_tumipay (tipo, ambiente, origen, referencia, llave, celular, nombre, documento, tipo_doc,
      correo, credito, que, cuota, monto, medio, vence_en)
  values ('cobro', amb, 'app',
      'TGC-' || to_char(now() at time zone 'America/Bogota', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
      r.cedula, cel, left(btrim(r.nombre), 120), v_doc, v_tipo, v_corr, p_credito, v_que,
      case when v_que in ('cuota', 'abono') and p_cuota between 1 and 120 then p_cuota end, p_monto, v_medio,
      now() + make_interval(mins => v_min))
  returning * into m;
  return jsonb_build_object('ok', true, 'ya', false, 'minutos', v_min, 'ambiente', amb,
    'para_tumipay', jsonb_build_object('referencia', m.referencia, 'monto', m.monto, 'medio', m.medio, 'nombre', m.nombre,
      'documento', m.documento, 'tipo_doc', m.tipo_doc, 'celular', m.celular, 'correo', m.correo, 'credito', m.credito),
    'movimiento', public.tumipay_para_el_cliente(m, r.datos));
end
$$;

-- 3d. ¿En qué va este pago? Solo el suyo. «revisar» dice si toca preguntarle otra
-- vez a TumiPay: cada 15 segundos como mucho, aunque la pantalla pregunte más.
create or replace function public.pago_de_mi_cuenta(p_referencia text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare cel text; r public.socios_historial; m public.movimientos_tumipay;
begin
  cel := public.celular_de_sesion();
  if cel is null then return jsonb_build_object('ok', false, 'motivo', 'sin_sesion'); end if;
  select * into r from public.socios_historial
   where auth_vinculada_en is not null and auth_celular = cel
   order by actualizado_en desc limit 1;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin_vincular'); end if;
  select * into m from public.movimientos_tumipay
   where referencia = p_referencia and tipo = 'cobro' and llave = r.cedula and origen = 'app';
  if not found then return jsonb_build_object('ok', false, 'motivo', 'no_esta'); end if;
  return jsonb_build_object('ok', true, 'movimiento', public.tumipay_para_el_cliente(m, r.datos),
    'revisar', m.estado in ('creado', 'pendiente', 'vencido')
               and (m.revisado_en is null or m.revisado_en < now() - interval '15 seconds'),
    'ticket', m.ticket, 'ambiente', m.ambiente);
end
$$;

-- ====== 4. LO DE LA FUNCIÓN DEL SERVIDOR (service_role, nadie más) ======

-- 4a. El ambiente lo sabe ella, por la dirección que tiene en sus secretos.
create or replace function public.tumipay_decir_ambiente(p_ambiente text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c jsonb;
begin
  if p_ambiente not in ('pruebas', 'real') then return jsonb_build_object('ok', false); end if;
  c := public.tumipay_cfg();
  if c ->> 'ambiente' is distinct from p_ambiente then
    -- AL CAMBIAR DE AMBIENTE, EL BOTÓN SE APAGA. Pasar de pruebas a real con el
    -- interruptor en «todos» se lo encendería a los clientes sin que Joan lo decida.
    insert into public.config_privada (clave, valor)
    values ('tumipay', (c || jsonb_build_object('ambiente', p_ambiente, 'quien', 'nadie'))::text)
    on conflict (clave) do update set valor = excluded.valor;
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- 4b. ANOTAR lo que contestó TumiPay. Las reglas 1, 2 y 3 de arriba.
create or replace function public.tumipay_anotar(p_referencia text, p_c jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  m      public.movimientos_tumipay;
  e      text := coalesce(p_c ->> 'estado', '');
  cuando timestamptz;
  entro  bigint;
begin
  select * into m from public.movimientos_tumipay where referencia = p_referencia for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'no_esta'); end if;
  if e not in ('creado', 'pendiente', 'aprobado', 'rechazado', 'vencido', 'error') then e := m.estado; end if;

  -- Aprobado no se devuelve.
  if m.estado = 'aprobado' then e := 'aprobado'; end if;
  -- Y lo que ya terminó mal no vuelve a «pendiente» por un aviso atrasado.
  if m.estado in ('rechazado', 'vencido', 'error') and e in ('creado', 'pendiente') then e := m.estado; end if;

  cuando := m.pagado_en;
  entro  := m.monto_confirmado;
  if e = 'aprobado' and m.estado <> 'aprobado' then
    select min(a.recibido_en) into cuando from public.avisos_tumipay a
     where a.referencia = m.referencia and a.estado = 'APPROVED' and a.firma_ok;
    -- Sin el aviso, la hora es la de ahora, pero nunca después de que la llave
    -- venciera: si se pagó, se pagó antes de eso.
    cuando := coalesce(cuando, least(now(), coalesce(m.vence_en, now())));
    entro  := coalesce(round((p_c ->> 'monto')::numeric)::bigint, m.monto);
  end if;

  update public.movimientos_tumipay set
    estado           = e,
    ticket           = coalesce(ticket, nullif(p_c ->> 'ticket', '')),
    monto_confirmado = entro,
    monto_final      = coalesce(round((p_c ->> 'monto_final')::numeric, 2), monto_final),
    instrucciones    = coalesce(p_c -> 'instrucciones', instrucciones),
    vence_en         = coalesce((p_c ->> 'vence_en')::timestamptz, vence_en),
    pagado_en        = cuando,
    titular          = coalesce(p_c -> 'titular', titular),
    ojo              = case when e = 'aprobado' and entro is distinct from monto and tipo = 'cobro'
                            then 'Pidió pagar ' || monto || ' y TumiPay confirmó ' || entro || '.'
                            else coalesce(left(p_c ->> 'ojo', 300), ojo) end,
    detalle          = coalesce(left(p_c ->> 'detalle', 300), detalle),
    revisado_en      = case when coalesce((p_c ->> 'revisado')::boolean, false) then now() else revisado_en end,
    actualizado_en   = now()
   where id = m.id
   returning * into m;
  return jsonb_build_object('ok', true, 'movimiento', to_jsonb(m));
end
$$;

-- 4c. GUARDAR UN AVISO, completo. Solo si la firma es buena o si es de un
-- movimiento nuestro: la puerta de los avisos está en internet, y guardar todo
-- lo que llegue dejaría que cualquiera llenara la base. Repetido, suma una vez.
create or replace function public.tumipay_guardar_aviso(p_cuerpo jsonb, p_firma_ok boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare t text; f text; e text; m public.movimientos_tumipay;
begin
  t := nullif(left(p_cuerpo ->> 'top_ticket', 120), '');
  f := nullif(left(p_cuerpo ->> 'top_reference', 255), '');
  e := upper(left(coalesce(p_cuerpo ->> 'top_status', ''), 30));
  select * into m from public.movimientos_tumipay where referencia = f or (t is not null and ticket = t) order by id limit 1;
  if not coalesce(p_firma_ok, false) and m.id is null then
    return jsonb_build_object('ok', true, 'guardado', false, 'conocido', false);
  end if;
  -- El cortacircuito de la casa: pasados 20 MB, no se guarda el cuerpo. El aviso
  -- igual despierta la consulta, que es lo que importa. Y sin firma, cinco por
  -- movimiento: quien pagó conoce su referencia y podría mandar miles.
  if pg_total_relation_size('public.avisos_tumipay') < 20 * 1024 * 1024 and length(p_cuerpo::text) < 20000
     and (coalesce(p_firma_ok, false)
          or (select count(*) < 5 from public.avisos_tumipay a where a.referencia = f and not a.firma_ok)) then
    insert into public.avisos_tumipay (ticket, referencia, estado, firma_ok, cuerpo)
    values (t, f, e, coalesce(p_firma_ok, false), p_cuerpo)
    on conflict (coalesce(ticket, ''), coalesce(referencia, ''), coalesce(estado, ''), firma_ok)
      do update set veces = public.avisos_tumipay.veces + 1;
  end if;
  return jsonb_build_object('ok', true, 'guardado', true, 'conocido', m.id is not null,
    'referencia', m.referencia, 'ticket', m.ticket, 'estado', m.estado, 'tipo', m.tipo, 'creado_en', m.creado_en,
    'ambiente', m.ambiente,
    -- ¿Toca preguntarle a TumiPay? Lo aprobado ya no cambia; y sin firma, como
    -- mucho cada diez segundos.
    'revisar', m.id is not null and m.estado <> 'aprobado'
               and (coalesce(p_firma_ok, false) or m.revisado_en is null or m.revisado_en < now() - interval '10 seconds'));
end
$$;

-- 4d. LO QUE FALTA PREGUNTAR: lo que sigue en el aire. También los cobros que
-- figuran vencidos hace poco: un banco puede confirmar tarde.
create or replace function public.tumipay_por_revisar(p_ambiente text, p_limite integer default 20)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('referencia', x.referencia, 'ticket', x.ticket, 'tipo', x.tipo,
           'estado', x.estado, 'ambiente', x.ambiente, 'creado_en', x.creado_en)), '[]'::jsonb)
    from (select * from public.movimientos_tumipay m
           where m.ambiente = p_ambiente
             and ((m.estado in ('creado', 'pendiente') and m.creado_en > now() - interval '30 days')
               or (m.estado = 'vencido' and m.creado_en > now() - interval '2 days'))
           order by m.revisado_en asc nulls first, m.id
           limit least(greatest(coalesce(p_limite, 20), 1), 50)) x
$$;

-- 4e. TRAER LO QUE HAY EN TUMIPAY. De lo nuestro, completa lo que cobró TumiPay;
-- lo que se cobró por fuera de la app (un enlace hecho en su página) entra como
-- «hub», para anotarlo con un toque. Nada se anota solo por venir en esta lista.
create or replace function public.tumipay_importar(p_ambiente text, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare i jsonb; m public.movimientos_tumipay; nuevos integer := 0; puestos integer := 0; desde timestamptz; cuando timestamptz;
begin
  if p_ambiente not in ('pruebas', 'real') or jsonb_typeof(p_items) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'motivo', 'datos');
  end if;
  begin desde := (public.tumipay_cfg() ->> 'desde')::timestamptz; exception when others then desde := null; end;
  for i in select * from jsonb_array_elements(p_items) loop
    continue when nullif(i ->> 'referencia', '') is null or nullif(i ->> 'ticket', '') is null
               or i ->> 'tipo' not in ('cobro', 'desembolso') or coalesce((i ->> 'monto')::numeric, 0) < 1;
    select * into m from public.movimientos_tumipay where ticket = i ->> 'ticket' or referencia = i ->> 'referencia'
     order by (ticket = i ->> 'ticket') desc nulls last limit 1;
    if found then
      continue when m.tipo <> i ->> 'tipo' or m.ambiente <> p_ambiente;
      perform public.tumipay_anotar(m.referencia, jsonb_build_object('estado', i ->> 'estado', 'ticket', i ->> 'ticket',
        'monto', i -> 'monto', 'monto_final', i -> 'monto_final', 'ojo', i ->> 'ojo'));
      puestos := puestos + 1;
    elsif i ->> 'estado' = 'aprobado' then
      cuando := coalesce((i ->> 'creado')::timestamptz, now());
      insert into public.movimientos_tumipay (tipo, ambiente, origen, referencia, ticket, llave, nombre, documento, tipo_doc,
          monto, medio, estado, monto_confirmado, monto_final, pagado_en, creado_en, ojo, anotado_en, anotado_como)
      values (i ->> 'tipo', p_ambiente, 'hub', i ->> 'referencia', i ->> 'ticket',
          nullif(public.solo_digitos(coalesce(i ->> 'documento', '')), ''), left(i ->> 'nombre', 120),
          nullif(public.solo_digitos(coalesce(i ->> 'documento', '')), ''), left(i ->> 'tipo_doc', 10),
          round((i ->> 'monto')::numeric)::bigint, left(i ->> 'medio', 40), 'aprobado',
          round((i ->> 'monto')::numeric)::bigint, round((i ->> 'monto_final')::numeric, 2), cuando, cuando,
          case when i ->> 'tipo' = 'cobro' then 'Se cobró por fuera de la app: la hora es la que da TumiPay para el cobro.' end,
          case when desde is not null and cuando < desde then now() end,
          case when desde is not null and cuando < desde then 'antes' end)
      on conflict do nothing;
      if found then nuevos := nuevos + 1; end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'nuevos', nuevos, 'puestos', puestos);
end
$$;

-- 4f. ABRIR UN ENVÍO. Pide la clave, el PIN, los datos completos, los topes y
-- que ese crédito no tenga otro envío vivo. Todavía no sale plata: devuelve la
-- fila con la que la función le habla a TumiPay.
create or replace function public.tumipay_envio_abrir(p_clave text, p_pin text, p_ambiente text, p_datos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c       jsonb;
  huella  text;
  m       public.movimientos_tumipay;
  d       jsonb := coalesce(p_datos, '{}'::jsonb);
  dst     jsonb := coalesce(p_datos -> 'destino', '{}'::jsonb);
  v_monto numeric;
  hoy     numeric;
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  if p_ambiente not in ('pruebas', 'real') then return jsonb_build_object('ok', false, 'motivo', 'datos'); end if;
  select valor into huella from public.config_privada where clave = 'tumipay_pin';
  if huella is null then return jsonb_build_object('ok', false, 'motivo', 'pin_sin_poner'); end if;
  if not public.puede_intentar_tope('tumipay:pin', 5) then return jsonb_build_object('ok', false, 'motivo', 'pin_bloqueado'); end if;
  if coalesce(p_pin, '') = '' or extensions.crypt(p_pin, huella) <> huella then
    perform public.anotar_fallo('tumipay:pin');
    return jsonb_build_object('ok', false, 'motivo', 'pin');
  end if;
  perform public.limpiar_fallos('tumipay:pin');

  -- En fila: dos envíos a la vez no pueden pasar los dos por debajo del tope del día.
  perform pg_advisory_xact_lock(hashtext('tumipay_envio'));

  if coalesce(btrim(d ->> 'credito_id'), '') = '' or coalesce(btrim(d ->> 'credito'), '') = '' then
    return jsonb_build_object('ok', false, 'motivo', 'datos', 'falta', 'el crédito');
  end if;
  -- ¿YA HAY UNO? Se devuelve ese, y la función no le pide nada a TumiPay.
  select * into m from public.movimientos_tumipay x
   where x.tipo = 'desembolso' and x.credito_id = d ->> 'credito_id' and x.ambiente = p_ambiente
     and (x.estado in ('creado', 'pendiente') or (x.estado = 'aprobado' and p_ambiente = 'real'))
   order by x.id desc limit 1;
  if found then return jsonb_build_object('ok', true, 'ya', true, 'movimiento', to_jsonb(m)); end if;

  begin v_monto := (d ->> 'monto')::numeric; exception when others then v_monto := null; end;
  if v_monto is null or v_monto < 1000 or v_monto <> trunc(v_monto) then
    return jsonb_build_object('ok', false, 'motivo', 'datos', 'falta', 'el monto');
  end if;
  if length(public.solo_digitos(coalesce(d ->> 'documento', ''))) not between 4 and 15 then
    return jsonb_build_object('ok', false, 'motivo', 'datos', 'falta', 'la cédula');
  end if;
  if length(btrim(coalesce(d ->> 'nombre', ''))) < 3 then return jsonb_build_object('ok', false, 'motivo', 'datos', 'falta', 'el nombre'); end if;
  if coalesce(d ->> 'celular', '') !~ '^3[0-9]{9}$' then return jsonb_build_object('ok', false, 'motivo', 'datos', 'falta', 'el celular'); end if;
  if lower(btrim(coalesce(d ->> 'correo', ''))) !~ '^[^@[:space:]]{1,64}@[^@[:space:]]+\.[A-Za-z]{2,}$' then
    return jsonb_build_object('ok', false, 'motivo', 'datos', 'falta', 'el correo');
  end if;
  if not ((dst ->> 'medio' = 'breb' and length(btrim(coalesce(dst ->> 'llave', ''))) between 1 and 95)
       or (dst ->> 'medio' in ('nequi', 'daviplata') and coalesce(dst ->> 'numero', '') ~ '^3[0-9]{9}$')
       or (dst ->> 'medio' = 'banco' and coalesce(dst ->> 'numero', '') ~ '^[0-9]{6,20}$' and coalesce(dst ->> 'banco', '') <> '')) then
    return jsonb_build_object('ok', false, 'motivo', 'datos', 'falta', 'la cuenta a la que se consigna');
  end if;

  c := public.tumipay_cfg();
  if v_monto > (c ->> 'tope_envio')::numeric then
    return jsonb_build_object('ok', false, 'motivo', 'tope_envio', 'tope', (c ->> 'tope_envio')::numeric);
  end if;
  select coalesce(sum(x.monto), 0) into hoy from public.movimientos_tumipay x
   where x.tipo = 'desembolso' and x.origen = 'crm' and x.ambiente = p_ambiente and x.estado in ('creado', 'pendiente', 'aprobado')
     and public.tumipay_dia(x.creado_en) = public.tumipay_dia(now());
  if hoy + v_monto > (c ->> 'tope_dia')::numeric then
    return jsonb_build_object('ok', false, 'motivo', 'tope_dia', 'tope', (c ->> 'tope_dia')::numeric, 'van', hoy);
  end if;

  insert into public.movimientos_tumipay (tipo, ambiente, origen, referencia, llave, celular, nombre, documento, tipo_doc, correo,
      credito, credito_id, monto, medio, destino)
  values ('desembolso', p_ambiente, 'crm',
      'TGD-' || to_char(now() at time zone 'America/Bogota', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
      public.solo_digitos(d ->> 'documento'), d ->> 'celular', left(btrim(d ->> 'nombre'), 120), public.solo_digitos(d ->> 'documento'),
      case when d ->> 'tipo_doc' in ('CC', 'CE', 'PPN', 'NIT') then d ->> 'tipo_doc' else 'CC' end, lower(btrim(d ->> 'correo')),
      left(btrim(d ->> 'credito'), 30), left(btrim(d ->> 'credito_id'), 60), v_monto::bigint,
      case dst ->> 'medio' when 'breb' then 'BREB' else 'BANK_TRANSFER' end,
      jsonb_strip_nulls(jsonb_build_object('medio', dst ->> 'medio', 'llave', dst ->> 'llave', 'numero', dst ->> 'numero',
        'banco', dst ->> 'banco', 'banco_codigo', dst ->> 'banco_codigo', 'banco_tipo', dst ->> 'banco_tipo')))
  returning * into m;
  return jsonb_build_object('ok', true, 'ya', false, 'movimiento', to_jsonb(m));
end
$$;

-- 4g. ¿Es Joan? Para lo que la función contesta sin tocar la base (el saldo, de
-- quién es una llave Bre-B).
create or replace function public.tumipay_clave(p_clave text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return jsonb_build_object('ok', public.clave_ok(p_clave));
end
$$;

-- ====== 5. LO DE JOAN, CON SU CLAVE ======

-- 5a. Todo, para la pestaña 💳 TumiPay. Lo que falta por anotar sale siempre,
-- sin importar de cuándo sea.
create or replace function public.tumipay_panel(p_clave text, p_dias integer default 35)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c jsonb;
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  c := public.tumipay_cfg();
  return jsonb_build_object('ok', true,
    'ajustes', jsonb_build_object('quien', c ->> 'quien', 'ambiente', c ->> 'ambiente', 'apagados', c -> 'apagados',
      'tope_envio', c -> 'tope_envio', 'tope_dia', c -> 'tope_dia',
      'tiene_pin', exists (select 1 from public.config_privada where clave = 'tumipay_pin')),
    'ahora', now(),
    'movimientos', coalesce((
      select jsonb_agg(to_jsonb(x) || jsonb_build_object('pagado_dia', public.tumipay_dia(x.pagado_en),
               'creado_dia', public.tumipay_dia(x.creado_en)) order by coalesce(x.pagado_en, x.creado_en) desc)
        from (select * from public.movimientos_tumipay m
               where m.ambiente = c ->> 'ambiente'      -- lo de pruebas no se mezcla con lo de verdad
                 and (m.creado_en > now() - make_interval(days => least(greatest(coalesce(p_dias, 35), 1), 120))
                   or (m.tipo = 'cobro' and m.estado = 'aprobado' and m.anotado_en is null)
                   or m.estado in ('creado', 'pendiente'))
               order by m.id desc limit 600) x), '[]'::jsonb));
end
$$;

-- 5b. TOMARLO ANTES DE ANOTARLO. Con el CRM abierto en dos computadores, los dos
-- ven el pago a la vez, y un abono anotado dos veces es plata regalada. Lo anota
-- el que lo tome; el otro espera diez minutos, por si el primero se apagó.
create or replace function public.tumipay_tomar(p_clave text, p_id bigint, p_aparato text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare m public.movimientos_tumipay;
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  if coalesce(btrim(p_aparato), '') = '' then return jsonb_build_object('ok', false, 'motivo', 'datos'); end if;
  update public.movimientos_tumipay set tomado_por = left(p_aparato, 60), tomado_en = now()
   where id = p_id and tipo = 'cobro' and estado = 'aprobado' and anotado_en is null
     and (tomado_en is null or tomado_por = left(p_aparato, 60) or tomado_en < now() - interval '10 minutes')
   returning * into m;
  if found then return jsonb_build_object('ok', true); end if;
  select * into m from public.movimientos_tumipay where id = p_id;
  return jsonb_build_object('ok', false, 'motivo',
    case when m.id is null then 'no_esta' when m.anotado_en is not null then 'ya_anotado' else 'otro_lo_tiene' end);
end
$$;

-- 5c. «Este pago ya está en el crédito tal». `p_como`: solo (lo anotó el CRM),
-- joan (él, con un toque), aparte (no va a ningún crédito). null deshace.
create or replace function public.tumipay_marcar(p_clave text, p_id bigint, p_credito text, p_como text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare m public.movimientos_tumipay;
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  if p_como is not null and p_como not in ('solo', 'joan', 'aparte') then return jsonb_build_object('ok', false, 'motivo', 'datos'); end if;
  update public.movimientos_tumipay set
    anotado_en      = case when p_como is null then null else coalesce(anotado_en, now()) end,
    anotado_credito = case when p_como is null then null else left(p_credito, 30) end,
    anotado_como    = p_como,
    actualizado_en  = now()
   where id = p_id and tipo = 'cobro' and estado = 'aprobado'
   returning * into m;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'no_esta'); end if;
  return jsonb_build_object('ok', true, 'movimiento', to_jsonb(m));
end
$$;

-- 5d. El interruptor y los medios. Los topes NO se cambian por aquí.
create or replace function public.tumipay_configurar(p_clave text, p_cambios jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c jsonb; q text := p_cambios ->> 'quien'; a jsonb := p_cambios -> 'apagados';
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  c := public.tumipay_cfg();
  if q is not null then
    if q not in ('nadie', 'prueba', 'todos') then return jsonb_build_object('ok', false, 'motivo', 'datos'); end if;
    if q = 'todos' and c ->> 'ambiente' <> 'real' then return jsonb_build_object('ok', false, 'motivo', 'en_pruebas'); end if;
    c := c || jsonb_build_object('quien', q);
  end if;
  if a is not null then
    if jsonb_typeof(a) <> 'array' then return jsonb_build_object('ok', false, 'motivo', 'datos'); end if;
    select coalesce(jsonb_agg(x), '[]'::jsonb) into a from jsonb_array_elements_text(a) x where x in ('BREB', 'PSE', 'EFECTY', 'CARD');
    if jsonb_array_length(a) >= 4 then return jsonb_build_object('ok', false, 'motivo', 'sin_medios'); end if;
    c := c || jsonb_build_object('apagados', a);
  end if;
  insert into public.config_privada (clave, valor) values ('tumipay', c::text)
  on conflict (clave) do update set valor = excluded.valor;
  return jsonb_build_object('ok', true, 'quien', c ->> 'quien', 'apagados', c -> 'apagados');
end
$$;

-- 5e. EL PIN DE ENVÍOS. La primera vez basta la clave; para cambiarlo hace falta
-- el de antes. Si se olvida, se borra aquí (la línea está al final).
create or replace function public.tumipay_poner_pin(p_clave text, p_nuevo text, p_viejo text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare huella text;
begin
  if not public.clave_ok(p_clave) then return jsonb_build_object('ok', false, 'motivo', 'clave'); end if;
  if coalesce(p_nuevo, '') !~ '^[0-9]{6,12}$' then return jsonb_build_object('ok', false, 'motivo', 'corto'); end if;
  if p_nuevo ~ '^(.)\1*$' or p_nuevo in ('123456', '1234567', '12345678', '654321', '012345') then
    return jsonb_build_object('ok', false, 'motivo', 'facil');
  end if;
  select valor into huella from public.config_privada where clave = 'tumipay_pin';
  if huella is not null then
    if not public.puede_intentar_tope('tumipay:pin', 5) then return jsonb_build_object('ok', false, 'motivo', 'pin_bloqueado'); end if;
    if coalesce(p_viejo, '') = '' or extensions.crypt(p_viejo, huella) <> huella then
      perform public.anotar_fallo('tumipay:pin');
      return jsonb_build_object('ok', false, 'motivo', 'pin');
    end if;
    perform public.limpiar_fallos('tumipay:pin');
  end if;
  insert into public.config_privada (clave, valor) values ('tumipay_pin', extensions.crypt(p_nuevo, extensions.gen_salt('bf', 10)))
  on conflict (clave) do update set valor = excluded.valor;
  return jsonb_build_object('ok', true);
end
$$;

-- ====== 6. QUIÉN PUEDE LLAMAR QUÉ ======
revoke all on function public.tumipay_cfg() from public, anon, authenticated;
revoke all on function public.tumipay_dia(timestamptz) from public, anon, authenticated;
revoke all on function public.tumipay_es_de_prueba(text) from public, anon, authenticated;
revoke all on function public.tumipay_encendido(text) from public, anon, authenticated;
revoke all on function public.tumipay_medios() from public, anon, authenticated;
revoke all on function public.tumipay_para_el_cliente(public.movimientos_tumipay, jsonb) from public, anon, authenticated;
revoke all on function public.tumipay_en_la_cuenta(public.movimientos_tumipay, jsonb) from public, anon, authenticated;
revoke all on function public.tumipay_correo(text, text, text) from public, anon, authenticated;

revoke all on function public.pagos_de_mi_cuenta() from public, anon, authenticated;
revoke all on function public.pago_iniciar(text, bigint, text, text, integer, text) from public, anon, authenticated;
revoke all on function public.pago_de_mi_cuenta(text) from public, anon, authenticated;
grant execute on function public.pagos_de_mi_cuenta() to authenticated;
grant execute on function public.pago_iniciar(text, bigint, text, text, integer, text) to authenticated;
grant execute on function public.pago_de_mi_cuenta(text) to authenticated;

revoke all on function public.tumipay_decir_ambiente(text) from public, anon, authenticated;
revoke all on function public.tumipay_anotar(text, jsonb) from public, anon, authenticated;
revoke all on function public.tumipay_guardar_aviso(jsonb, boolean) from public, anon, authenticated;
revoke all on function public.tumipay_por_revisar(text, integer) from public, anon, authenticated;
revoke all on function public.tumipay_importar(text, jsonb) from public, anon, authenticated;
revoke all on function public.tumipay_envio_abrir(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.tumipay_clave(text) from public, anon, authenticated;
grant execute on function public.tumipay_decir_ambiente(text) to service_role;
grant execute on function public.tumipay_anotar(text, jsonb) to service_role;
grant execute on function public.tumipay_guardar_aviso(jsonb, boolean) to service_role;
grant execute on function public.tumipay_por_revisar(text, integer) to service_role;
grant execute on function public.tumipay_importar(text, jsonb) to service_role;
grant execute on function public.tumipay_envio_abrir(text, text, text, jsonb) to service_role;
grant execute on function public.tumipay_clave(text) to service_role;

revoke all on function public.tumipay_panel(text, integer) from public, anon, authenticated;
revoke all on function public.tumipay_tomar(text, bigint, text) from public, anon, authenticated;
revoke all on function public.tumipay_marcar(text, bigint, text, text) from public, anon, authenticated;
revoke all on function public.tumipay_configurar(text, jsonb) from public, anon, authenticated;
revoke all on function public.tumipay_poner_pin(text, text, text) from public, anon, authenticated;
grant execute on function public.tumipay_panel(text, integer) to anon;
grant execute on function public.tumipay_tomar(text, bigint, text) to anon;
grant execute on function public.tumipay_marcar(text, bigint, text, text) to anon;
grant execute on function public.tumipay_configurar(text, jsonb) to anon;
grant execute on function public.tumipay_poner_pin(text, text, text) to anon;

notify pgrst, 'reload schema';

-- ===========================================================================
-- LO QUE SOLO SE CAMBIA AQUÍ (quitar los dos guiones, poner tu número y correr
-- esa línea sola en una consulta nueva):
--
--   El tope de UN envío (hoy $3.000.000):
--   update public.config_privada set valor = (valor::jsonb || '{"tope_envio": 3000000}')::text where clave = 'tumipay';
--
--   El tope de TODOS los envíos de un día (hoy $10.000.000):
--   update public.config_privada set valor = (valor::jsonb || '{"tope_dia": 10000000}')::text where clave = 'tumipay';
--
--   Si olvidaste el PIN de envíos (después creas otro en el CRM):
--   delete from public.config_privada where clave = 'tumipay_pin';
-- ===========================================================================

-- ====== 7. ¿QUEDÓ? ======
with
cliente(firma) as (values ('public.pagos_de_mi_cuenta()'), ('public.pago_iniciar(text, bigint, text, text, integer, text)'),
  ('public.pago_de_mi_cuenta(text)')),
servidor(firma) as (values ('public.tumipay_decir_ambiente(text)'), ('public.tumipay_anotar(text, jsonb)'),
  ('public.tumipay_guardar_aviso(jsonb, boolean)'), ('public.tumipay_por_revisar(text, integer)'),
  ('public.tumipay_importar(text, jsonb)'), ('public.tumipay_envio_abrir(text, text, text, jsonb)'), ('public.tumipay_clave(text)')),
joan(firma) as (values ('public.tumipay_panel(text, integer)'), ('public.tumipay_tomar(text, bigint, text)'), ('public.tumipay_marcar(text, bigint, text, text)'),
  ('public.tumipay_configurar(text, jsonb)'), ('public.tumipay_poner_pin(text, text, text)')),
adentro(firma) as (values ('public.tumipay_cfg()'), ('public.tumipay_encendido(text)'), ('public.tumipay_medios()'),
  ('public.tumipay_correo(text, text, text)'), ('public.tumipay_para_el_cliente(public.movimientos_tumipay, jsonb)'), ('public.tumipay_en_la_cuenta(public.movimientos_tumipay, jsonb)'))
select 1 as n, 'Las dos tablas existen, con RLS, sin políticas y cerradas a todo el mundo' as comprobacion,
       (select count(*) = 2 and bool_and(c.relrowsecurity) from pg_class c
         where c.oid in ('public.movimientos_tumipay'::regclass, 'public.avisos_tumipay'::regclass))
       and not exists (select 1 from information_schema.table_privileges where table_schema = 'public'
                        and table_name in ('movimientos_tumipay', 'avisos_tumipay') and grantee in ('anon', 'authenticated', 'PUBLIC'))
       and not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('movimientos_tumipay', 'avisos_tumipay')) as ok
union all
select 2, 'El cliente paga con su sesión, nunca sin ella',
       (select bool_and(has_function_privilege('authenticated', firma, 'execute') and not has_function_privilege('anon', firma, 'execute')) from cliente)
union all
select 3, 'Confirmar un pago y abrir un envío: solo la función del servidor',
       (select bool_and(has_function_privilege('service_role', firma, 'execute') and not has_function_privilege('anon', firma, 'execute')
                        and not has_function_privilege('authenticated', firma, 'execute')) from servidor)
union all
select 4, 'Lo de Joan: con su clave, nunca con la sesión de un cliente ni del equipo',
       (select bool_and(has_function_privilege('anon', firma, 'execute') and not has_function_privilege('authenticated', firma, 'execute')) from joan)
union all
select 5, 'Lo de adentro no lo llama nadie de afuera',
       (select bool_and(not has_function_privilege('anon', firma, 'execute') and not has_function_privilege('authenticated', firma, 'execute')) from adentro)
union all
select 6, 'Un crédito no puede tener dos envíos vivos (el índice existe y es único)',
       (select count(*) = 2 and bool_and(i.indisunique) from pg_index i join pg_class c on c.oid = i.indexrelid
         where c.relname in ('movimientos_tumipay_un_envio_real', 'movimientos_tumipay_un_envio_de_prueba'))
union all
select 7, 'Quién ve hoy el botón de pagar: «' || coalesce(public.tumipay_cfg() ->> 'quien', '?') || '» (empieza en «nadie»; lo enciendes tú en el CRM)',
       coalesce(public.tumipay_cfg() ->> 'quien', '?') in ('nadie', 'prueba', 'todos')
union all
select 8, 'Con llaves de prueba, un cliente de verdad no lo ve aunque lo enciendas',
       (public.tumipay_cfg() ->> 'ambiente' = 'real') or not public.tumipay_encendido('3001112233')
union all
select 9, 'Sin sesión no se abre ningún cobro, y sin la clave no se ve nada',
       (public.pago_iniciar('CR-0001', 50000, 'BREB', 'cuota') ->> 'motivo') = 'sin_sesion'
       and (public.tumipay_panel('esta-no-es-la-clave', 1) ->> 'motivo') = 'clave'
union all
select 10, 'Los dos topes de los envíos están puestos',
       coalesce((public.tumipay_cfg() ->> 'tope_envio')::numeric, 0) > 0 and coalesce((public.tumipay_cfg() ->> 'tope_dia')::numeric, 0) > 0
order by 1;
