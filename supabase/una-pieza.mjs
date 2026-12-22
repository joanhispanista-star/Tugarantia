/* UNA FUNCIÓN EN UN SOLO ARCHIVO, para pegarla en el editor de Supabase
 * (Edge Functions → tumipay → Code). 16 de diciembre de 2026.
 *
 *   node supabase/una-pieza.mjs tumipay > tumipay.ts          (o painita-foto > painita-foto.ts)
 *
 * En este computador no está la herramienta de Supabase, así que la función se
 * instala desde la página, donde es más fácil pegar un archivo que dos. Este se
 * ARMA: lo que se cambia es supabase/functions/<nombre>, y se vuelve a armar.
 * Lo vigila pruebas/tumipay-funcion.test.js, que lo corre tal como sale de aquí.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

export function unaPieza(nombre) {
  const leer = f => fs.readFileSync(path.join(AQUI, 'functions', nombre, f), 'utf8').replace(/\r\n/g, '\n');
  const nucleo = leer('nucleo.mjs').replace(/^export (?=(?:async )?function |const |class )/gm, '');
  const puerta = leer('index.ts').replace(/^import \{[^}]*\} from "\.\/nucleo\.mjs";\n/m, '');
  if (/^\s*(?:import|export)\b/m.test(nucleo + puerta)) throw new Error('Quedó un import o un export: este archivo no arrancaría solo.');
  return '// ARMADO con supabase/una-pieza.mjs. No se edita aquí: se cambia supabase/functions/' + nombre + ' y se vuelve a armar.\n\n' + nucleo + '\n' + puerta;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.stdout.write(unaPieza(process.argv[2] || 'tumipay'));
