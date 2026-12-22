'use strict';
/* ==========================================================================
 * LA POLÍTICA Y LOS TÉRMINOS DEL 22-DIC — 22-dic-2026
 *
 *   node --test pruebas/la-politica-del-22-dic.test.js
 *
 * Desde la v188, quien olvida su contraseña la cambia con un código por mensaje
 * de texto (app/clave-por-sms.js, base/20261223_clave_por_sms.sql). La política
 * no nombraba los mensajes de texto, y tres cosas son nuevas para el cliente:
 * otra empresa recibe su celular, queda anotado cuándo pidió el código, y para
 * dejar un recado hay que tocar un botón más. Lo que cuidan estas pruebas:
 *
 *   1. LA FECHA ES LA DE PUBLICACIÓN (regla del 15-oct), en los dos documentos.
 *      Si sale otro día, se mueve PUBLICACION y las fechas de los dos.
 *   2. LO QUE PROMETE EL TEXTO ES LO QUE HACE LA BASE: los plazos de borrado y
 *      lo que se guarda se leen del SQL, no de aquí.
 *   3. EL CAMINO DEL RECADO nombra los botones como se llaman. Es la puerta de
 *      quien no tiene cuenta y quiere pedir algo sobre sus datos.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const U = require('../app/cuenta.js');

const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const visible = h => h.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;:»)])/g, '$1').replace(/« /g, '«');

const PUBLICACION = '22 de diciembre de 2026';
const HP = leer('legal/privacidad.html'), HT = leer('legal/terminos.html');
const P = visible(HP), T = visible(HT);
const punto = (h, id) => visible((h.match(new RegExp('<section id="' + id + '">([\\s\\S]*?)</section>')) || [])[1] || '');
const lista = d => (d.split('Lo que cambió el ' + PUBLICACION + ':')[1] || '').split('Lo que cambió el')[0];
const fila = nombre => (HP.split('<tr>').map(visible).find(f => f.includes(nombre)) || '');
const SQL = leer('base/20261223_clave_por_sms.sql').replace(/--[^\n]*/g, '');

describe('1 · la fecha y qué cambió', () => {
  test('los dos dicen el día en que sale, con su lista de primera', () => {
    [['la política', P], ['los términos', T]].forEach(([q, d]) => {
      assert.equal((d.match(/Última actualización: (\d{1,2} de \w+ de \d{4})/) || [])[1], PUBLICACION, q);
      assert.equal((d.match(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/) || [])[1], PUBLICACION, q + ': lo más nuevo va primero');
    });
    assert.match(P, new RegExp('Esta versión rige desde el ' + PUBLICACION + '; la anterior rigió desde el 30 de noviembre de 2026, otra desde el 25 de noviembre de 2026'));
  });
  test('para qué se usan los datos no cambió: por eso no se vuelve a pedir la autorización', () => {
    assert.match(lista(P), /Para qué usamos tus datos no cambió/);
    assert.equal(U.VERSION_AUTORIZACION, '2026-10-19');
  });
});

describe('2 · lo que dice es lo que hace la base', () => {
  test('la tabla de datos dice qué se guarda al pedir un código, y que el código no', () => {
    const f = fila('Lo que anotamos cuando pides un código');
    assert.match(f, /mensaje de texto/); assert.match(f, /tu celular/);
    assert.match(f, /El código no queda escrito/);
    assert.match(SQL, /huella\s+text/, 'la base guarda la huella, y no el código');
    assert.doesNotMatch(P, /huella (cifrada|del código)/, '«huella», en una política de datos, se lee como la del dedo');
    assert.match(f, /recado/, 'a quien no se le puede mandar, la base le deja un recado sin que lo pida');
    assert.match(SQL, /insert into public\.ayudas_clave/);
  });
  test('los plazos para borrarlo son los de la base', () => {
    const c = punto(HP, 'cuanto');
    assert.match(SQL, /when c\.usado_en is null then interval '30 days' else interval '1 year' end/, 'la base cambió los plazos: hay que cambiar el punto 6');
    assert.match(c, /código para cambiar tu contraseña.{0,40}se borra a los 30 días/);
    assert.match(c, /queda un año/);
    assert.match(c, /Si se borra tu cuenta, se borra también/);
    assert.match(SQL, /after delete on auth\.users/, 'el punto 6 promete borrarlo con la cuenta');
  });
  test('quién más recibe el celular, qué recibe, y que puede estar fuera de Colombia', () => {
    const d = punto(HP, 'donde');
    assert.match(d, /Cocom.{0,120}Infobip.{0,60}reciben tu celular y el texto de ese mensaje, y nada más/);
    assert.match(d, /Infobip[^.]{0,60}también pueden estarlo/);
    const cuerpo = (SQL.split('function public.codigo_clave_mandar(')[1] || '').split('$$')[1] || '';
    assert.equal(/nombre|cedula|socios_historial/.test(cuerpo), false, 'el mensaje lleva algo más que el celular y el texto');
  });
});

describe('3 · el camino del recado nombra los botones como se llaman', () => {
  const boton = (leer('app/socio.html').match(/salida: '([^']+)'/) || [])[1];
  const otro = (leer('app/clave-por-sms.js').match(/'(Ya no tengo ese celular[^']*)'/) || [])[1];
  test('los botones existen', () => { assert.ok(boton && otro, boton + ' · ' + otro); });
  test('los dos documentos los nombran, y dicen que sirve aunque sí tenga el celular', () => {
    [['privacidad, arriba', (P.match(/Para tus datos(.*?)En esta página/) || [])[1]], ['privacidad, punto 1', punto(HP, 'quien')],
     ['términos, arriba', (T.match(/Para hablar con nosotros(.*?)En esta página/) || [])[1]]].forEach(([q, t]) => {
      assert.match(t || '', /«Olvidé mi contraseña»/, q);
      assert.ok((t || '').includes('«' + otro + '»'), q + ' no nombra «' + otro + '»: con lo que dice, no llega a la nota');
      assert.match(t, /aunque sí lo tengas/, q);
    });
  });
  test('los términos dicen cómo se recupera hoy, y que el código no se le da a nadie', () => {
    const t = (T.split('Si la olvidas,')[1] || '').slice(0, 330);
    assert.match(t, /código.{0,40}mensaje de texto/);
    assert.match(t, /No se lo des a nadie, ni a nosotros/);
    assert.match(t, /recado/);
  });
});
