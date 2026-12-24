

-- ===========================================================================
-- UNA FILA, UNA PERSONA: LA CUENTA DE LA APP SIGUE A SU FICHA
-- 24 de diciembre de 2026.
--
-- PARA JOAN: Supabase → SQL Editor → New query → pegar TODO este archivo →
-- Run. Se puede correr dos veces. No borra ni cambia a ningún cliente: le enseña
-- a sincronizar_socios (la función que recibe los historiales del CRM) a mirar de
-- quién es cada fila antes de escribirla y a borrar_cuenta_de_pruebas a llevarse
-- todo lo de la cuenta, y le quita el permiso público a lo que ninguna pantalla
-- usa. Al final sale UNA TABLA con una fila por comprobación:
-- todas las de la columna «ok» tienen que decir true.
--
-- ---------------------------------------------------------------------------
-- QUÉ CAMBIA
--
-- Cada cliente vive en la nube en una fila cuya llave es su cédula o, si no
-- tiene, su celular; con ESA fila queda junta la cuenta de su app, y por esa
-- llave se guardan su chat y sus solicitudes. Las llaves cambian: Joan le carga
-- la cédula a alguien, le corrige el número, o un número pasa de una persona a
-- otra. Desde hoy, al subir un historial:
--
--   1. LA FICHA SE MUDA ENTERA. El CRM manda, además de la llave de hoy, la de
--      la última vez (llave_anterior). Si esa fila —o la de su celular— es de la
--      misma ficha, se muda con su cuenta, su chat y sus solicitudes.
--   2. NADIE HEREDA LO DE OTRO. Si la fila que va a recibir a un cliente era de
--      otra persona, primero se retira: su cuenta queda suelta —anotada, con su
--      nombre, en «🔗 Cuentas juntas»— y su chat se va con su cuenta. Si no
--      tenía cuenta, el chat queda guardado aparte (la llave con «00» delante):
--      lo ve Joan, y nadie más.
--   3. BORRAR UNA CUENTA PARA VOLVER A PROBAR SE LLEVA TODO LO SUYO, también la
--      conversación y la solicitud que tenía sin juntar con ninguna ficha: quien
--      abra cuenta después con ese número empieza en blanco.
--
-- «La misma ficha» (es_la_misma_ficha) es la del mismo número de cliente
-- (CL-0007, que va adentro del historial), la del mismo nombre con la regla de
-- siempre (mismo_nombre) o, si la llave es la cédula, la del mismo celular o la de
-- un nombre parecido: corregirle el nombre a un cliente no lo desjunta. Con la duda
-- se suelta, y Joan la vuelve a juntar con un toque.
--
-- Un CRM viejo que no manda llave_anterior sigue funcionando.
-- ===========================================================================

-- ====== 0. LO QUE TIENE QUE EXISTIR ANTES ======
do $$
declare src text;
begin
  if to_regprocedure('public.celular_del_equipo_de_sesion()') is null then
    raise exception 'Falta base/20261022d_el_equipo_con_la_clave_de_joan.sql. No se tocó nada.';
  end if;
  if to_regprocedure('public.union_que_no_viaja(text, text, timestamptz)') is null
     or to_regprocedure('public.fila_vieja_es_de(text, text)') is null then
    raise exception 'Primero corre base/20261007c_una_puerta_cierres.sql. Este archivo va después. No se tocó nada.';
  end if;
  if to_regprocedure('public.mismo_nombre(text, text)') is null
     or to_regprocedure('public.celular_es_de_una_ficha(text)') is null
     or to_regclass('public.vinculos') is null then
    raise exception 'Falta base/20261007_una_puerta.sql. No se tocó nada.';
  end if;
  if to_regprocedure('public.sincronizar_socios(text, jsonb)') is null then
    raise exception 'Falta sincronizar_socios. No se tocó nada.';
  end if;
  select p.prosrc into src from pg_proc p where p.oid = 'public.sincronizar_socios(text, jsonb)'::regprocedure;
  if src !~ 'fila_vieja_es_de' then
    raise exception 'sincronizar_socios no tiene lo de base/20261007c_una_puerta_cierres.sql: córrelo primero. No se tocó nada.';
  end if;
end $$;


-- ====== 1. ¿ES LA MISMA FICHA? ======
-- Cuánto se parecen dos nombres: las dos de base/20260915_ficha_y_calendario.sql, letra
-- por letra. Van aquí porque ese archivo puede no estar puesto; si se corre después,
-- quedan iguales.
create or replace function public.nombre_normalizado(p_nombre text)
returns text
language sql
immutable
set search_path = public
as $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p_nombre, '')),
              'áéíóúàèìòùäëïöüâêîôûñç', 'aeiouaeiouaeiouaeiounc'),
    '[^a-z0-9 ]', ' ', 'g'));
$$;

create or replace function public.nombres_se_parecen(p_a text, p_b text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  a text; b text; pa text[]; pb text[]; comunes integer;
begin
  a := regexp_replace(public.nombre_normalizado(p_a), '\s+', ' ', 'g');
  b := regexp_replace(public.nombre_normalizado(p_b), '\s+', ' ', 'g');
  if a = '' or b = '' then return 'distinto'; end if;
  if a = b then return 'igual'; end if;
  /* Uno cabe entero dentro del otro: «ana rodriguez» dentro de «ana maria
     rodriguez perez». Es la misma persona escribiendo más. */
  if position(a in b) > 0 or position(b in a) > 0 then return 'parecido'; end if;

  /* O comparten dos palabras. Una sola no basta: medio país se llama «maria». */
  pa := string_to_array(a, ' ');
  pb := string_to_array(b, ' ');
  select count(*) into comunes
    from (select unnest(pa) intersect select unnest(pb)) t
   where length(t.unnest) >= 3;
  if comunes >= 2 then return 'parecido'; end if;
  return 'distinto';
end
$$;

-- p_llave, p_celular, p_nombre y p_datos son los de la fila que ya está en la nube;
-- p_item, lo que manda el CRM. La misma cédula con el mismo celular es la misma
-- persona, se llame como se llame. El nombre parecido solo vale con la cédula: por
-- el celular no, que la mamá y la hija comparten el número y los apellidos.
create or replace function public.es_la_misma_ficha(p_llave text, p_celular text, p_nombre text, p_datos jsonb, p_item jsonb)
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(public.mismo_nombre(p_nombre, n.nombre), false)
      or coalesce(p_datos #>> '{socio,codigo}' ~ '^CL-[0-9]*[1-9][0-9]*$'
                  and p_datos #>> '{socio,codigo}' = p_item #>> '{datos,socio,codigo}', false)
      or coalesce(p_llave = nullif(public.solo_digitos(p_item ->> 'cedula'), '')
                  and right(p_celular, 10) = right(nullif(public.solo_digitos(p_item ->> 'telefono'), ''), 10), false)
      or coalesce(p_llave = nullif(public.solo_digitos(p_item ->> 'cedula'), '')
                  and public.nombres_se_parecen(p_nombre, n.nombre) <> 'distinto', false)
    from (select coalesce(p_item ->> 'nombre', 'Socio') as nombre) n
$$;


-- ====== 2. ANTES DE ESCRIBIR LA FILA DE UN CLIENTE ======
-- p_ident: la llave con que va a quedar. p_cel: su celular de hoy (o null).
-- Mira hasta tres filas: la de esa llave, la de su celular y la de la última vez.
create or replace function public.preparar_fila_de_ficha(p_ident text, p_cel text, p_item jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ant  text := nullif(public.solo_digitos(p_item ->> 'llave_anterior'), '');
  f    public.socios_historial;
  hilo text;
  txt  text;
begin
  for f in
    select * from public.socios_historial s
     where s.cedula in (p_ident, p_cel, ant)
     order by (s.cedula = p_ident) desc, s.cedula
       for update
  loop
    if public.es_la_misma_ficha(f.cedula, f.celular, f.nombre, f.datos, p_item) then
      continue when f.cedula = p_ident;
      -- LA MISMA FICHA, CON OTRA LLAVE: se muda entera.
      update public.mensajes set cedula = p_ident where cedula = f.cedula;
      update public.solicitudes set cedula = p_ident where cedula = f.cedula and celular = f.auth_celular;
      if not exists (select 1 from public.socios_historial s where s.cedula = p_ident) then
        update public.socios_historial set cedula = p_ident where cedula = f.cedula;
        continue;
      end if;
      -- Ya tenía fila con la llave de hoy: la otra sobra, y su cuenta pasa si allá no hay una.
      delete from public.socios_historial where cedula = f.cedula;
      update public.socios_historial
         set auth_vinculada_en = f.auth_vinculada_en, auth_celular = f.auth_celular
       where cedula = p_ident and auth_vinculada_en is null;
      continue when found;
      txt := '. Su ficha ya tenía otra cuenta junta, y se quedó con esa.';
    else
      -- La de la última vez que ya es de otra persona no se toca: no la necesita nadie.
      continue when f.cedula is distinct from p_ident and f.cedula is distinct from p_cel;
      -- LA FILA ES DE OTRA PERSONA: se retira. Su chat y sus solicitudes, al hilo que esa
      -- cuenta va a leer desde ahora (la regla de llave_de_sesion, con la ficha que llega puesta).
      delete from public.socios_historial where cedula = f.cedula;
      hilo := case when f.auth_vinculada_en is null then '00' || f.cedula
                   when f.auth_celular = right(p_cel, 10) or public.celular_es_de_una_ficha(f.auth_celular) then '0' || f.auth_celular
                   else f.auth_celular end;
      update public.mensajes set cedula = hilo where cedula = f.cedula;
      update public.solicitudes set cedula = hilo where cedula = f.cedula and celular = f.auth_celular;
      txt := '. Su lugar en la nube pasó a otra ficha tuya: si sigue siendo tu cliente, vuelve a juntarla con la suya.';
    end if;
    continue when f.auth_vinculada_en is null;

    -- La cuenta que quedó suelta, con el nombre de quien era: es lo que Joan lee en «🔗 Cuentas juntas».
    txt := 'Era la cuenta de ' || coalesce(nullif(left(btrim(f.nombre), 80), ''), 'un cliente') || txt;
    update public.vinculos
       set deshecho_en = now(), deshecho_por = 'subida', motivo = txt
     where celular = f.auth_celular and deshecho_en is null;
    if not found then
      insert into public.vinculos (cedula, celular, por, creado_en, deshecho_en, deshecho_por, motivo)
      values (f.cedula, f.auth_celular, 'codigo_viejo', f.auth_vinculada_en, now(), 'subida', txt);
    end if;
  end loop;
end
$$;


-- ====== 3. SINCRONIZAR_SOCIOS LA LLAMA ======
-- No se reescribe a mano: se toma la función que está puesta y se le agrega una
-- línea al empezar con cada cliente, como en base/20261007c.
do $$
declare
  src   text;
  nueva text;
begin
  select pg_get_functiondef('public.sincronizar_socios(text, jsonb)'::regprocedure) into src;
  if src ~ 'preparar_fila_de_ficha' then
    raise notice 'sincronizar_socios ya la llama: no se cambió.';
    return;
  end if;
  nueva := regexp_replace(src, '(continue\s+when\s+ident\s+is\s+null\s*;)',
    '\1

    -- 24-dic-2026 (base/20261224): ¿de quién es cada fila que va a tocar?
    perform public.preparar_fila_de_ficha(ident, cel, item);', '');
  if nueva = src then
    raise exception 'No encontré en sincronizar_socios dónde empieza con cada cliente. No se tocó nada: mándale a Claude este mensaje.';
  end if;
  execute nueva;
end
$$;


-- ====== 4. BORRAR UNA CUENTA DE PRUEBAS ======
-- El hilo de una cuenta sin juntar con el número de una ficha lleva un «0» delante
-- (llave_de_sesion). Se cambian los dos borrados que miran la llave, y nada más.
do $$
declare
  src text;
begin
  if to_regprocedure('public.borrar_cuenta_de_pruebas(text, text)') is null then
    raise notice 'borrar_cuenta_de_pruebas no está puesta: no hay nada que cambiarle.';
    return;
  end if;
  select pg_get_functiondef('public.borrar_cuenta_de_pruebas(text, text)'::regprocedure) into src;
  if position('in (cel, ''0'' || cel)' in src) > 0 then
    raise notice 'borrar_cuenta_de_pruebas ya se lleva los dos hilos: no se cambió.';
    return;
  end if;
  if (select count(*) from regexp_matches(src, 'cedula\s*=\s*cel\s+or\s*\(', 'g')) <> 2 then
    raise exception 'No encontré en borrar_cuenta_de_pruebas los dos borrados que hay que cambiar. No se tocó nada: mándale a Claude este mensaje.';
  end if;
  execute regexp_replace(src, 'cedula\s*=\s*cel\s+or\s*\(', 'cedula in (cel, ''0'' || cel) or (', 'g');
end
$$;


-- ====== 5. LAS REJAS ======
revoke all on function public.nombre_normalizado(text)                          from public, anon, authenticated;
revoke all on function public.nombres_se_parecen(text, text)                    from public, anon, authenticated;
revoke all on function public.es_la_misma_ficha(text, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.preparar_fila_de_ficha(text, text, jsonb)         from public, anon, authenticated;

-- Lo que contestaba sin clave y sin sesión, y ninguna pantalla usa: la invitación
-- vieja, dos de la ruleta que nunca se estrenó y la pregunta del horario (la base
-- la sigue usando por dentro). Volver atrás es un grant.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as firma from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and p.proname in ('canjear_invitacion', 'ruleta_premio', 'ruleta_mi_estado', 'ventana_de_cobro')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.firma);
  end loop;
end
$$;

notify pgrst, 'reload schema';


-- ====== 6. ¿QUEDÓ? ======
-- (Se llama con una llave que no es de nadie: PL/pgSQL compila al llamar.)
do $$
begin
  perform public.preparar_fila_de_ficha('0', null, '{"nombre":"Nadie","llave_anterior":"00"}'::jsonb);
end $$;

select 1 as n, 'Subir un historial mira de quién es cada fila antes de tocarla' as que,
       (select position('preparar_fila_de_ficha(ident, cel, item)' in p.prosrc) > 0
               and position('preparar_fila_de_ficha(ident, cel, item)' in p.prosrc)
                 < position('delete from public.socios_historial' in p.prosrc)
          from pg_proc p where p.oid = 'public.sincronizar_socios(text, jsonb)'::regprocedure) as ok
union all
select 2, 'Subir historiales sigue pidiendo la clave de Joan',
       (select position('clave_ok(p_clave)' in p.prosrc) > 0
          from pg_proc p where p.oid = 'public.sincronizar_socios(text, jsonb)'::regprocedure)
union all
select 3, 'Corregirle el nombre a un cliente no lo vuelve otro',
       public.es_la_misma_ficha('3000000000', '3000000000', 'Nombre Uno', '{"socio":{"codigo":"CL-0007"}}', '{"nombre":"Otro Dos","datos":{"socio":{"codigo":"CL-0007"}}}')
       and public.es_la_misma_ficha('1000001', null, 'Ana Ruiz', '{}', '{"cedula":"1.000.001","nombre":"Ana María Ruiz"}')
       and public.es_la_misma_ficha('1000001', '3000000000', 'Nombre Uno', '{}', '{"cedula":"1.000.001","telefono":"300 000 0000","nombre":"Otro Dos"}')
union all
select 4, 'Otro número y otro nombre es otra persona',
       not public.es_la_misma_ficha('3000000000', '3000000000', 'Nombre Uno', '{"socio":{"codigo":"CL-0007"}}', '{"nombre":"Otro Dos","datos":{"socio":{"codigo":"CL-0008"}}}')
       and not public.es_la_misma_ficha('3000000000', '3000000000', 'Ana Ruiz Mora', '{"socio":{"codigo":"CL-0000"}}', '{"telefono":"3000000000","nombre":"Luz Ruiz Mora","datos":{"socio":{"codigo":"CL-0000"}}}')
       and not public.es_la_misma_ficha('1000001', '3000000000', 'Nombre Uno', '{}', '{"cedula":"1000001","telefono":"3000000001","nombre":"Otro Dos"}')
       and not public.es_la_misma_ficha('1000001', null, 'Nombre Uno', '{}', '{"cedula":"1000001","telefono":"","nombre":"Otro Dos"}')
union all
select 5, 'Lo de adentro no se puede llamar desde afuera',
       (select count(*) = 4 and not bool_or(has_function_privilege('anon', p.oid, 'execute')
                                         or has_function_privilege('authenticated', p.oid, 'execute'))
          from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('nombre_normalizado', 'nombres_se_parecen', 'es_la_misma_ficha', 'preparar_fila_de_ficha'))
union all
select 6, 'Lo que ninguna pantalla usa ya no contesta',
       (select coalesce(not bool_or(has_function_privilege('anon', p.oid, 'execute')
                                 or has_function_privilege('authenticated', p.oid, 'execute')), true)
          from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('canjear_invitacion', 'ruleta_premio', 'ruleta_mi_estado', 'ventana_de_cobro'))
union all
select 7, 'Borrar una cuenta de pruebas se lleva también lo que tenía sin juntar',
       coalesce((select (select count(*) from regexp_matches(p.prosrc, 'in \(cel, ''0'' \|\| cel\)', 'g')) = 2
                    and position('clave_ok(p_clave)' in p.prosrc) > 0
          from pg_proc p where p.oid = to_regprocedure('public.borrar_cuenta_de_pruebas(text, text)')), true)
order by 1;
