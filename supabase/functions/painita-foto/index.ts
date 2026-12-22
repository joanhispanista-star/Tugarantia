// supabase/functions/painita-foto/index.ts
// LAS FOTOS DE PAINITA: la puerta. 22 de diciembre de 2026.
//
// Este archivo es lo único que sabe de Deno. Todo lo que se hace está en
// nucleo.mjs, que las pruebas corren entero sin red.
//
// No pide ninguna llave nueva: SUPABASE_URL, la llave pública y la del servidor
// las pone Supabase solo en toda función. Con la del servidor se llama NADA MÁS
// lo que base/20261222_cartera_painita.sql le abrió a service_role, y el
// depósito privado «painita».
//
// config.toml -> [functions.painita-foto] verify_jwt = false. El porqué está allá.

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
  },
}));
