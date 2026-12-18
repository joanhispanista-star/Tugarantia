-- ============================================================================
-- EL ENVÍO DE SMS Y DE VOZ YA NO MIRA EL HORARIO — 18 de diciembre de 2026
--
-- Desde ese día el CRM de Joan no frena el envío por la hora: informa, y cuándo
-- escribe lo decide él, que es quien responde por su cobranza.
--
-- El CRM dejó de mirar la hora en la versión 182 (panel/tanda.js, panel/crm.html,
-- panel/espejo.html). Faltaba la nube: public.enviar_mensajes —la función con la
-- que el CRM de Joan manda los mensajes de texto y de voz— tenía dos cerrojos
-- del 18-sep-2026 (base/20260918_infobip.sql):
--
--   1. LA REJA. Antes que nada preguntaba public.ventana_de_cobro(), y fuera de
--      ella contestaba {ok:false, motivo:'fuera de horario'} sin mandar nada.
--   2. EL SEGUNDO CERROJO. A cada mensaje le pegaba `deliveryTimeWindow`, para
--      que el proveedor tampoco lo entregara fuera de esa ventana.
--
-- Este archivo le quita los dos, y nada más.
--
-- LO QUE NO TOCA, A PROPÓSITO
--   · public.ventana_de_cobro() sigue existiendo: la usa asesor_enviar, la
--     función del EQUIPO. Los frenos del equipo (esa, y chat_responder_equipo)
--     no se quitaron: el cambio es solo para el envío del dueño.
--   · La clave, el tope de 500 por tanda, el rastro en envios_mensajes y los
--     permisos de la función quedan como estaban.
--   · Cada envío sigue quedando anotado con su fecha y su hora en
--     envios_mensajes.
--
-- CÓMO LO HACE, Y POR QUÉ ASÍ
-- No reescribe la función entera: la lee como está instalada
-- (pg_get_functiondef), le quita los dos trozos y la vuelve a instalar.
-- Reescribirla entera desde el repositorio pisaría en silencio cualquier arreglo
-- que se le haya hecho en el panel y no haya llegado aquí. Si no encuentra los
-- dos trozos como los espera, NO cambia nada y lo dice (raise exception): un
-- parche que «casi» casa es peor que ninguno.
--
-- Se puede correr dos veces: la segunda encuentra que ya no hay horario y no
-- hace nada. Lo que se instaló por el editor SQL del panel pudo quedar con
-- CR LF: se los quita antes de buscar.
--
-- Al final sale una tabla de comprobaciones: todas tienen que decir «t».
-- ============================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
-- La regla de la casa para todo archivo posterior al del equipo (22-oct): si
-- aquel falta, este se para aquí y no toca nada.
do $$
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null then
    raise exception 'Primero corre base/20261022d_el_equipo_con_la_clave_de_joan.sql y lo que va después. Este archivo va al final. No se tocó nada.';
  end if;
end $$;

-- ====== 1. EL PARCHE ======
do $parche$
declare
  firma  constant text := 'public.enviar_mensajes(text,text,jsonb)';
  def    text;
  limpio text;
  falta  text := '';
begin
  if to_regprocedure(firma) is null then
    raise notice 'envio sin horario: % no existe en esta base; no hay nada que quitar', firma;
    return;
  end if;

  def := replace(pg_get_functiondef(to_regprocedure(firma)), E'\r', '');
  limpio := regexp_replace(def, '--[^\n]*', '', 'g');

  if limpio !~ 'ventana' and limpio !~ 'deliveryTimeWindow' then
    raise notice 'envio sin horario: enviar_mensajes ya no mira el horario; no se toca';
    return;
  end if;

  -- 1. LA REJA: «ventana := public.ventana_de_cobro(); if … then return … end if;»,
  --    con el renglón de comentario que la anunciaba.
  def := regexp_replace(def,
    '(--[ \t]*LA VENTANA, ANTES QUE NADA[^\n]*\n[ \t]*)?' ||
    'ventana\s*:=\s*public\.ventana_de_cobro\(\s*\)\s*;\s*' ||
    'if\s*\(\s*ventana\s*->>\s*''ok''\s*\)::boolean\s+is\s+not\s+true\s+then\s*' ||
    'return\s+jsonb_build_object\(\s*''ok''\s*,\s*false\s*,\s*''motivo''\s*,\s*''fuera de horario''\s*,\s*' ||
    '''detalle''\s*,\s*ventana\s*->>\s*''motivo''\s*\)\s*;\s*end\s+if\s*;',
    '-- 18-dic-2026: aqui estaba la reja del horario de cobranza. Se quito: la hora la decide quien envia.');

  -- 2. EL SEGUNDO CERROJO: el bloque «declare dias … msgs := msgs2; end;» que le
  --    pegaba la ventana a cada mensaje, con los renglones de comentario pegados
  --    encima, que lo explicaban.
  def := regexp_replace(def,
    '(?:[ \t]*--[^\n]*\n)*[ \t]*declare\s+dias\s+jsonb\s*:=\s*jsonb_build_array\(\s*''MONDAY''.*' ||
    'msgs\s*:=\s*msgs2\s*;\s*end\s*;',
    '  -- 18-dic-2026: aqui se le pegaba a cada mensaje la ventana horaria del proveedor.' || E'\n' ||
    '  -- Se quito: el mensaje sale a la hora en que se manda.');

  -- 3. La variable que ya nadie usa.
  def := regexp_replace(def, '\n[ \t]*ventana[ \t]+jsonb[ \t]*;', '');

  -- LO QUE TIENE QUE HABER QUEDADO, mirado sin comentarios. Si algo no cuadra,
  -- la función instalada no es la que este archivo conoce: no se toca.
  limpio := regexp_replace(def, '--[^\n]*', '', 'g');
  if limpio ~ 'ventana'            then falta := falta || ' queda la palabra «ventana»;'; end if;
  if limpio ~ 'deliveryTimeWindow' then falta := falta || ' queda deliveryTimeWindow;'; end if;
  if limpio ~ 'msgs2'              then falta := falta || ' queda msgs2;'; end if;
  if limpio ~ 'fuera de horario'   then falta := falta || ' queda el motivo «fuera de horario»;'; end if;
  if limpio !~ 'clave_ok'          then falta := falta || ' se perdio la clave;'; end if;
  if limpio !~ 'net\.http_post'    then falta := falta || ' se perdio el envio;'; end if;
  if limpio !~ '> 500'             then falta := falta || ' se perdio el tope de 500;'; end if;
  if limpio !~ 'insert into public\.envios_mensajes' then falta := falta || ' se perdio el rastro;'; end if;
  if falta <> '' then
    raise exception 'envio sin horario: NO se cambio nada. La funcion instalada no es la que este archivo espera:%', falta;
  end if;

  execute def;
  raise notice 'envio sin horario: enviar_mensajes ya no mira el horario';
end
$parche$;

-- El comentario de la tabla decía «Es el tope semanal de la Ley 2300 y es la
-- prueba». El tope se quitó del CRM; la prueba sigue.
do $$
begin
  if to_regclass('public.envios_mensajes') is not null then
    comment on table public.envios_mensajes is
      'Lo que salió por SMS o por voz, con su fecha y su hora. Es la prueba de qué se mandó y cuándo.';
  end if;
end $$;

-- ====== LAS COMPROBACIONES: todas en «t» ======
with f as (
  select regexp_replace(replace(coalesce(
           pg_get_functiondef(to_regprocedure('public.enviar_mensajes(text,text,jsonb)')), ''), E'\r', ''),
           '--[^\n]*', '', 'g') as c
), e as (
  select coalesce((select string_agg(prosrc, ' ') from pg_proc
                    where pronamespace = 'public'::regnamespace and proname = 'asesor_enviar'), '') as c
)
select n, que, ok from (values
  (1, 'enviar_mensajes existe',                              (select c <> '' from f)),
  (2, 'ya no pregunta la ventana de cobro',                  (select c !~ 'ventana' from f)),
  (3, 'ya no le pega la ventana horaria a cada mensaje',     (select c !~ 'deliveryTimeWindow' from f)),
  (4, 'ya no contesta «fuera de horario»',                   (select c !~ 'fuera de horario' from f)),
  (5, 'sigue pidiendo la clave',                             (select c ~ 'clave_ok' from f)),
  (6, 'sigue con el tope de 500 por tanda',                  (select c ~ '> 500' from f)),
  (7, 'sigue anotando cada envio',                           (select c ~ 'insert into public\.envios_mensajes' from f)),
  (8, 'el equipo conserva su horario (asesor_enviar)',       (select c = '' or c ~ 'ventana_de_cobro' from e)),
  (9, 'ventana_de_cobro sigue existiendo para el equipo',    (select to_regprocedure('public.ventana_de_cobro(timestamptz)') is not null))
) as t(n, que, ok)
order by n;
