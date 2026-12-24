'use strict';
/* ============================================================================
 * LA PUERTA DE UNA FUNCIÓN DE SUPABASE, EN CUALQUIER NODE — 24-dic-2026
 *
 * supabase/functions/<nombre>/index.ts es TypeScript y lo corre Deno. Node abre un
 * .ts desde la 22.18; en uno más viejo las pruebas que arrancan la puerta de verdad
 * se caían antes de mirar nada. Aquí el archivo se corre en todos por el mismo
 * camino: se le quitan los tipos, se escribe como .mjs en una carpeta de paso, al
 * lado de su nucleo.mjs, y se importa.
 *
 * sinTipos conoce los únicos tipos que esos archivos usan (`string` y
 * `RequestInit`, en los argumentos y en lo que devuelven). Si un día aparece otro,
 * la importación revienta con el renglón, y tumipay-funcion.test.js, que la compara
 * con la que trae Node, lo dice también.
 * ==========================================================================*/
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const sinTipos = ts => ts.replace(/([\w$])\s*:\s*(?:string|RequestInit)(?=\s*[,)])/g, '$1').replace(/\)\s*:\s*string(?=\s*\{)/g, ')');

/** Corre el .ts como lo correría Deno: quien llama ya puso su globalThis.Deno de mentira. */
async function importarPuerta(archivo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-puerta-'));
  try {
    const nucleo = path.join(path.dirname(archivo), 'nucleo.mjs');
    if (fs.existsSync(nucleo)) fs.copyFileSync(nucleo, path.join(dir, 'nucleo.mjs'));
    fs.writeFileSync(path.join(dir, 'puerta.mjs'), sinTipos(fs.readFileSync(archivo, 'utf8')));
    await import(pathToFileURL(path.join(dir, 'puerta.mjs')).href);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

module.exports = { importarPuerta, sinTipos };
