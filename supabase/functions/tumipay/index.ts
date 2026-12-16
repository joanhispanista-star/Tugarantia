// supabase/functions/tumipay/index.ts
// TUMIPAY: la puerta. 16 de diciembre de 2026.
//
// Este archivo es lo único que sabe de Deno. Todo lo que se hace está en
// nucleo.mjs, que las pruebas corren entero sin red.
//
// LAS LLAVES DE TUMIPAY las pega Joan en Supabase → Edge Functions → Secrets, y
// solo ahí. No están en el repositorio (que es público), ni en el CRM, ni en la
// app, ni se mandan por chat:
//   TUMIPAY_USUARIO     el usuario de la API
//   TUMIPAY_CLAVE       la contraseña de la API
//   TUMIPAY_TOKEN_TOP   el Token-Top
//   TUMIPAY_URL         solo cuando TumiPay entregue la dirección de producción;
//                       sin él, se habla con el ambiente de pruebas
//
// SUPABASE_URL, SUPABASE_ANON_KEY y la llave del servidor los pone Supabase solo
// en toda función. Con la del servidor se llama NADA MÁS lo que
// base/20261216_tumipay.sql le abrió a service_role; lo del cliente va siempre
// con la sesión del cliente.
//
// config.toml -> [functions.tumipay] verify_jwt = false. El porqué está allá.

import { crearAtencion } from "./nucleo.mjs";

// Supabase está cambiando el nombre de sus llaves: las nuevas llegan como un
// JSON. Se usa la de siempre, y si un día no está, la nueva.
function llaveDeSupabase(vieja: string, nuevas: string): string {
  const v = Deno.env.get(vieja);
  if (v) return v;
  try {
    const n = JSON.parse(Deno.env.get(nuevas) ?? "{}");
    return String(n.default ?? Object.values(n)[0] ?? "");
  } catch {
    return "";
  }
}

Deno.serve(crearAtencion({
  fetch: (direccion: string, opciones: RequestInit) => fetch(direccion, opciones),
  entorno: {
    base: Deno.env.get("SUPABASE_URL") ?? "",
    publica: llaveDeSupabase("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS"),
    servidor: llaveDeSupabase("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS"),
    usuario: Deno.env.get("TUMIPAY_USUARIO") ?? "",
    clave: Deno.env.get("TUMIPAY_CLAVE") ?? "",
    token: Deno.env.get("TUMIPAY_TOKEN_TOP") ?? "",
    url: Deno.env.get("TUMIPAY_URL") ?? "",
  },
}));
