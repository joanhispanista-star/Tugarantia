-- ===========================================================================
-- LA GENTE DE MENTIRA Y LA SONDA DE nadie-ve-lo-de-otro-postgres.test.js — 24-dic-2026
--
-- Se corre SOLO en la base de tirar que arma pruebas/pg-entero.js. Nunca en la
-- de verdad: siembra una clienta inventada con todo lo que un cliente puede
-- tener —ficha, chat, fotos, registro, solicitud, cuentas de pago, extractos, su
-- ficha en la otra cartera— y le quita las esperas a las funciones.
--
-- Todo lo de ella lleva la palabra «marcada». prueba.sondar() llama a TODO lo que
-- una llave o una sesión pueden llamar, una por una y con los datos de ella
-- (celular, cédula, códigos, números de fila), y anota:
--   lee       en la respuesta venía algo de ella que quien pregunta no traía
--   cambia    alguna fila de ella dejó de estar como estaba
--   contesta  respondió algo distinto de un «no», sin nada de ella
-- Cada intento se deshace: uno no le tapa el camino al siguiente.
-- ===========================================================================
create schema prueba;
update pg_proc set prosrc = regexp_replace(prosrc, 'pg_sleep\s*\(\s*[0-9.]+\s*\)', 'pg_sleep(0)', 'g') where pronamespace = 'public'::regnamespace and prosrc like '%pg_sleep%';
insert into auth.users (id, email, created_at) select ('00000000-0000-4000-8000-00000000' || right(c, 4))::uuid, '57' || c || '@tugarantia.net', now() - interval '1 day'
  from unnest(array['3990009001','3990009002','3990009003','3990009004','3990009005','3990009008']) c;
insert into auth.users (id, email, created_at) values ('00000000-0000-4000-8000-000000009999', 'joan-de-mentira@ejemplo.com', now());
-- Cada cuenta, con su sesión abierta (el mismo id): lo del equipo mira que lo esté.
insert into auth.sessions (id, user_id) select id, id from auth.users;
insert into public.panel_duenos (uid, nota) values ('00000000-0000-4000-8000-000000009999', 'prueba');
insert into public.socios_historial (cedula, tel4, nombre, datos, celular, auth_vinculada_en, auth_celular) values
 ('90009001', '9001', 'Zoila Marcada', '{"socio":{"codigo":"CL-9001","nombre":"Zoila Marcada"},"nota":"MARCADA","garantia":{"total":500000,"acumulada":500000,"comprometida":0}}', '3990009001', now(), '3990009001'),
 ('90009002', '9002', 'Ana Ajena', '{"socio":{"codigo":"CL-9002"}}', '3990009002', now(), '3990009002');
insert into public.mensajes (id, cedula, de, texto, canal) overriding system value values (900001, '90009001', 'panel', 'MARCADA debes', 'servicio'), (900002, '3990009001', 'panel', 'MARCADA debes', 'cobranza');
insert into public.chat_fotos (id, mensaje_id, miniatura, imagen) overriding system value values (900001, 900001, ('data:image/jpeg;base64,/9j/' || repeat('MARCADA', 16)), ('data:image/jpeg;base64,/9j/' || repeat('MARCADA', 16)));
insert into public.registros (id, codigo, cedula, nombre, telefono, datos, origen, app) overriding system value values (900001, 'MARCADA', '90009001', 'Zoila Marcada', '3990009001', '{"nota":"MARCADA"}', 'abierto', 'tugarantia');
insert into public.registro_archivos (id, celular, tipo, imagen) overriding system value values (900001, '3990009001', 'cedula_frente', ('data:image/jpeg;base64,/9j/' || repeat('MARCADA', 16)));
insert into public.equipo (celular, nombre, rol, estado, jefe) values ('3990009005', 'Asesor Marcada', 'asesor', 'activo', null), ('3990009004', 'Gerente Ajeno', 'gerente', 'activo', null), ('3990009003', 'Asesor Ajeno', 'asesor', 'activo', '3990009004');
insert into public.claves_equipo (celular, cuando, quien) select c, now() - interval '1 hour', 'prueba' from unnest(array['3990009003','3990009004','3990009005']) c;
insert into public.equipo_acuerdos (celular, firmado_en, donde) select c, current_date, 'papel' from unnest(array['3990009003','3990009004','3990009005']) c;
insert into public.registros_asignados (id, telefono, asesor, activo) overriding system value values (900001, '3990009001', '3990009005', true);
insert into public.solicitudes (id, cedula, celular, nombre, capital, tasa, costo, total, fecha_corte, estado, contrapropuesta, datos, app, producto, responsable, destino_desembolso, registro_id) overriding system value values
 (900001, '90009001', '3990009001', 'Zoila Marcada', 100000, 0.2, 20000, 120000, current_date + 15, 'contrapropuesta', '{"capital":100000,"costo_pct":20,"dias":15,"total":120000,"nota":"MARCADA"}', '{"nota":"MARCADA"}', 'platachat', 'quincenal', '3990009005', '{"medio":"nequi","numero":"3990009001","nota":"MARCADA"}', 900001);
insert into public.cartera (id, tipo, celular, nombre, etapa, saldo) values ('PMARCA', 'cliente', '3990009001', 'Zoila Marcada', 'nuevo', 1000);
insert into public.cartera_info (persona_id, nota, subido_por, origen, autoriza, canal, carga_id) values ('PMARCA', 'MARCADA', '3990009005', 'base propia', true, 'whatsapp', 900001);
insert into public.asignaciones (id, persona_id, asesor, desde) values ('AMARCA', 'PMARCA', '3990009005', current_date);
insert into public.gestiones (id, persona_id, asesor, tipo, nota) overriding system value values (900001, 'PMARCA', '3990009005', 'llamada', 'MARCADA');
insert into public.contactos (id, persona_id, quien, canal, texto) overriding system value values (900001, 'PMARCA', '3990009005', 'whatsapp', 'MARCADA');
insert into public.agenda (id, persona_id, titulo, cuando, tipo, quien, para, nota) overriding system value values (900001, 'PMARCA', 'MARCADA', current_date, 'cobro', '3990009005', '3990009005', 'MARCADA');
insert into public.fichas_vistas (id, persona_id, celular, quien) overriding system value values (900001, 'PMARCA', '3990009001', '3990009005');
insert into public.mensajes_equipo (id, celular, de, texto) overriding system value values (900001, '3990009005', 'miembro', 'MARCADA');
insert into public.fotos_equipo (id, mensaje_id, miniatura, imagen) overriding system value values (900001, 900001, ('data:image/jpeg;base64,/9j/' || repeat('MARCADA', 16)), ('data:image/jpeg;base64,/9j/' || repeat('MARCADA', 16)));
insert into public.movimientos_tumipay (id, tipo, ambiente, origen, referencia, ticket, celular, nombre, documento, credito, credito_id, que, cuota, monto, medio, estado, instrucciones) overriding system value values
 (900001, 'cobro', 'pruebas', 'app', 'TGC-MARCADA-1', 'T-MARCADA', '3990009001', 'Zoila Marcada', '90009001', 'CR-9001', 'P1', 'cuota', 1, 1000, 'BREB', 'pendiente', '{"llave":"MARCADA"}');
insert into public.extracto_archivos (id, celular, tipo, datos, bytes, sha256) overriding system value values (900001, '3990009001', 'pdf', 'MARCADA', 7, 'marcada');
insert into public.pension_archivos (id, celular, tipo, datos, bytes, sha256) overriding system value values (900001, '3990009001', 'pdf', 'MARCADA', 7, 'marcada');
insert into public.extracto_autorizaciones (celular, version) values ('3990009001', 'marcada');
insert into public.pension_autorizaciones (celular, version) values ('3990009001', 'marcada');
insert into public.codigos_de_invitar (codigo, socio) values ('MARCADA', 'CL-9001');
insert into public.invitados_con_codigo (celular, codigo, autoriza) values ('3990009006', 'MARCADA', true);
insert into public.aparatos_vistos (id, celular, cuando, ip, declarado) overriding system value values (900001, '3990009001', 'registro', '10.9.0.1', '{"nota":"MARCADA"}');
insert into public.condiciones_aceptadas (id, solicitud_id, celular, version, oferta) overriding system value values (900001, 900001, '3990009001', '1', '{"nota":"MARCADA"}');
insert into public.registro_en_vivo (celular, paso, de_pasos, nombre, avance, fotos, testigo, vence_en) values ('3990009001', 1, 9, 'Zoila Marcada', '{"nota":"MARCADA"}', '{}', 'testigo-de-la-marcada-0123456789', now() + interval '1 hour');
insert into public.vinculos (id, cedula, celular, por, motivo) overriding system value values (900001, '90009001', '3990009001', 'crm', 'MARCADA');
insert into public.ayudas_clave (id, celular, nota) overriding system value values (900001, '3990009001', 'MARCADA');
insert into public.envios_mensajes (id, canal, celular, nombre, texto, estado) overriding system value values (900001, 'sms', '3990009001', 'Zoila Marcada', 'MARCADA', 'enviado');
insert into public.envios_asesor (id, asesor, persona_id, canal, texto) overriding system value values (900001, '3990009005', 'PMARCA', 'sms', 'MARCADA');
insert into public.ruleta_giros (celular, premio_id, cupo, nombre) values ('3990009001', 'x', 0, 'Zoila Marcada');
insert into public.claves_nuevas (id, celular) overriding system value values (900001, '3990009001');
insert into public.invitaciones (codigo, nota) values ('INVMARCADA', 'MARCADA');
insert into public.panel_socios (id, datos) values ('SMARCA', '{"nombre":"Zoila Marcada"}');
insert into public.panel_creditos (id, datos) values ('CMARCA', '{"nombre":"Zoila Marcada"}');
insert into public.panel_ajustes (clave, datos) values ('marca', '{"nota":"MARCADA"}');
insert into painita.clientes (id, celular, nombre, cedula, datos) overriding system value values (900001, '3990009001', 'Zoila Marcada', '90009001', '{"nota":"MARCADA"}');
insert into painita.creditos (codigo, cliente, estado, prestado, debe) values ('PN-MARCADA', 900001, 'vencido', 1000, true);
insert into painita.contactos (id, cliente, medio, nota, origen) overriding system value values (900001, 900001, 'nota', 'MARCADA', 'crm');
insert into painita.fotos (id, cliente, tipo, ruta, puesta_en) overriding system value values (900001, 900001, 'frente', 'MARCADA/frente.jpg', now());

create table prueba.huella_antes (tabla text, fila text);
create table prueba.consulta (q text);
do $$
declare t record; u text := ''; k integer;
begin
  for t in select c.oid::regclass::text as n from pg_class c where c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'painita'::regnamespace) loop
    execute format('insert into prueba.huella_antes select %L, x::text from %s x where x::text ~* ''marca|3990009001|90009001|3990009005''', t.n, t.n);
    get diagnostics k = row_count;
    if k > 0 then u := u || case when u = '' then '' else ' union all ' end || format('select %L as tabla, x::text as fila from %s x', t.n, t.n); end if;
  end loop;
  insert into prueba.consulta values ('select string_agg(distinct a.tabla, '','') from prueba.huella_antes a where not exists (select 1 from (' || u || ') b where b.tabla = a.tabla and b.fila = a.fila)');
end $$;

-- p_propio: el celular de quien pregunta. Que le devuelvan su propio número no es ver lo de otro.
create function prueba.sondar(p_rol text, p_claims jsonb, p_clave text, p_propio text default '') returns jsonb language plpgsql as $$
declare
  todo jsonb := '[]'; f record; i integer; k integer; args text; r text; e text; v text; n text; t text; limpio text; q text; cambio text; vio text;
  idents text[] := array['3990009001', '90009001', 'PMARCA', 'TGC-MARCADA-1', 'MARCADA', 'CR-9001'];
begin
  select c.q into q from prueba.consulta c;
  for f in select p.oid, p.proname, p.proargnames, p.proargtypes, p.pronargs from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and has_function_privilege(p_rol, p.oid, 'execute')
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') order by p.proname loop
    vio := null; cambio := null; limpio := null;
    begin
      for k in 1 .. array_length(idents, 1) loop
        exit when k > 1 and f.pronargs = 0;
        args := '';
        for i in 1 .. f.pronargs loop
          n := f.proargnames[i]; t := format_type(f.proargtypes[i - 1], null);
          v := case
            when n = 'p_clave' then coalesce(quote_literal(p_clave), 'null')
            when t = 'text' then quote_literal(case n when 'p_canal' then 'servicio' when 'p_texto' then 'hola' when 'p_medio' then 'BREB' when 'p_que' then 'cuota'
                                    when 'p_app' then 'tugarantia' when 'p_version' then '1' when 'p_dispositivo' then 'x' when 'p_producto' then 'quincenal'
                                    when 'p_imagen' then 'data:image/jpeg;base64,/9j/' || repeat('AAAA', 30) when 'p_miniatura' then 'data:image/jpeg;base64,/9j/' || repeat('AAAA', 30) when 'p_estado' then 'nueva' else idents[k] end)
            when t = 'bigint' then case n when 'p_desde' then '0' when 'p_capital' then '100000' when 'p_monto' then '1000' else '900001' end
            when t = 'integer' then case n when 'p_dias' then '15' when 'p_costo_pct' then '20' when 'p_limite' then '100' else '1' end
            when t = 'boolean' then 'true'
            when t = 'date' then case n when 'p_fecha_pago' then '(current_date + 15)' when 'p_hasta' then '(current_date + 30)' else '(current_date - 1)' end
            when t = 'timestamp with time zone' then '''2000-01-01''::timestamptz'
            when t = 'bigint[]' then '''{900001}''::bigint[]'
            when t = 'text[]' then quote_literal('{' || idents[k] || '}') || '::text[]'
            when n = 'p_personas' then '''["PMARCA"]''::jsonb'
            when n = 'p_lote' then '''[{"id":"PMARCA","celular":"3990009001","nombre":"Intruso"}]''::jsonb'
            else '''{}''::jsonb' end;
          args := args || case when i > 1 then ', ' else '' end || format('%I => %s', n, v);
        end loop;
        perform setval('public.freno_clave', floor(extract(epoch from clock_timestamp()) / 900)::bigint * 1000000000);
        perform set_config('request.jwt.claims', (p_claims || jsonb_build_object('iat', floor(extract(epoch from now()))))::text, true);
        execute 'set local role ' || p_rol;
        begin
          execute format('select string_agg(x::text, '' '') from public.%I(%s) x', f.proname, args) into r;
          e := null;
        exception when others then r := null; e := sqlerrm;
        end;
        execute 'reset role';
        -- Que le devuelvan lo mismo que mandó (en minúsculas, o con espacios por guiones) no es ver nada.
        t := replace(translate(lower(coalesce(r, '') || coalesce(e, '')), '-', ' '), translate(lower(idents[k]), '-', ' '), '');
        if p_propio <> '' then t := replace(t, p_propio, ''); end if;
        if t ~ 'marcada|3990009001|90009001|pmarca|3990009005' and vio is null then vio := idents[k] || ' → ' || left(t, 260); end if;
        if e is null and coalesce(r, '') !~ '"ok": ?false' and r is not null and limpio is null then limpio := idents[k] || ' → ' || left(r, 120); end if;
      end loop;
      execute q into cambio;
      raise exception using errcode = 'TGDES', message = 'deshacer';
    exception when sqlstate 'TGDES' then null;
    end;
    if vio is not null then todo := todo || jsonb_build_object('funcion', f.proname, 'que', 'lee', 'detalle', vio); end if;
    if cambio is not null then todo := todo || jsonb_build_object('funcion', f.proname, 'que', 'cambia', 'detalle', cambio); end if;
    if vio is null and limpio is not null then todo := todo || jsonb_build_object('funcion', f.proname, 'que', 'contesta', 'detalle', limpio); end if;
  end loop;
  return todo;
end $$;
