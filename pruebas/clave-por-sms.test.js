/* ============================================================================
 * EL CÓDIGO POR MENSAJE, DEL LADO DEL CELULAR — 22 de diciembre de 2026
 *
 *   node --test pruebas/clave-por-sms.test.js
 *
 * app/clave-por-sms.js es lo que comparten las tres puertas (Tu Garantía, el
 * registro y PlataChat): las tres llamadas, lo que se le dice al cliente en
 * cada caso, y recordar que ya pidió uno. Lo de la base lo prueba
 * pruebas/clave-por-sms-base.test.js.
 * ==========================================================================*/
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const CS = require('../app/clave-por-sms.js');
const U = require('../app/cuenta.js');

const SQL = fs.readFileSync(path.join(__dirname, '..', 'base', '20261223_clave_por_sms.sql'), 'utf8').replace(/--[^\n]*/g, '');
const CFG = o => Object.assign({ url: 'https://nube.de.mentira/', anon: 'llave-publica' }, o);
/* Una red de mentira: contesta lo que se le diga y anota lo que le pidieron. */
const red = (estado, cuerpo) => { const pedidas = []; return { pedidas, fetch: (url, o) => { pedidas.push({ url, o, cuerpo: JSON.parse(o.body) });
  return estado === 'sin red' ? Promise.reject(new Error('sin red')) : Promise.resolve({ ok: estado < 300, status: estado, text: () => Promise.resolve(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) }); } }; };
const cajon = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m }; };

describe('las tres llamadas', () => {
  test('van con la llave pública y sin sesión: quien olvidó la contraseña no tiene ninguna', async () => {
    const r = red(200, { ok: true, minutos: 15, otra_vez_en: 60 });
    assert.deepEqual(await CS.pedir(CFG(r), '300 123 4567'), { ok: true, minutos: 15, otra_vez_en: 60 });
    await CS.revisar(CFG(r), '+57 3001234567', '482 915');
    await CS.cambiar(CFG(r), '3001234567', '482915', ' mi perro Tobi 7');
    await CS.pedir(CFG(r), '3001234567', 'platachat');
    assert.deepEqual(r.pedidas.map(p => [p.url, p.cuerpo]), [
      ['https://nube.de.mentira/rest/v1/rpc/pedir_codigo_clave', { p_celular: '3001234567' }],
      ['https://nube.de.mentira/rest/v1/rpc/revisar_codigo_clave', { p_celular: '3001234567', p_codigo: '482915' }],
      ['https://nube.de.mentira/rest/v1/rpc/clave_con_codigo', { p_celular: '3001234567', p_codigo: '482915', p_clave: ' mi perro Tobi 7' }],
      ['https://nube.de.mentira/rest/v1/rpc/pedir_codigo_clave', { p_celular: '3001234567', p_app: 'platachat' }]]);
    r.pedidas.forEach(p => assert.equal(p.o.headers.Authorization, 'Bearer llave-publica'));
  });
  test('los nombres casan con los de la base', () => {
    ['pedir_codigo_clave(p_celular text, p_app text default null)', 'revisar_codigo_clave(p_celular text, p_codigo text)', 'clave_con_codigo(p_celular text, p_codigo text, p_clave text)']
      .forEach(f => assert.ok(SQL.includes('function public.' + f), f));
  });
  test('lo mal escrito no gasta un viaje ni un intento', async () => {
    const r = red(200, { ok: true });
    assert.equal((await CS.pedir(CFG(r), '300')).motivo, 'celular');
    assert.equal((await CS.revisar(CFG(r), '3001234567', '12345')).motivo, 'codigo');
    assert.equal((await CS.cambiar(CFG(r), '3001234567', '', 'mi perro Tobi 7')).motivo, 'codigo');
    assert.equal((await CS.cambiar(CFG(r), '3001234567', '482915', 'corta')).motivo, 'clave_corta');
    assert.equal(r.pedidas.length, 0);
  });
  test('sin red, con la nube caída o sin el SQL puesto, siempre contesta algo que se puede decir', async () => {
    const con = async (e, c) => (await CS.pedir(CFG(red(e, c)), '3001234567')).motivo;
    assert.equal(await con('sin red'), 'red');
    assert.equal(await con(500, 'se cayó'), 'red');
    assert.equal(await con(200, '<html>'), 'red');
    assert.equal(await con(404, '{}'), 'apagado', 'sin la función en la base se ofrece el recado, no se culpa al internet');
    assert.equal((await CS.pedir({ url: '', anon: '' }, '3001234567')).motivo, 'red');
  });
});

describe('el código como lo escribe la gente', () => {
  test('con espacios, con guion o pegando el mensaje entero', () => {
    ['482915', ' 482 915 ', '482-915', 'Tu Garantia: tu codigo es 482915. Vence en 15 minutos. No se lo des a nadie, ni a nosotros.\n\n@tugarantia.net #482915']
      .forEach(t => assert.equal(CS.codigoLimpio(t), '482915', t));
    ['', null, '48291', '4829155', 'hola'].forEach(t => assert.equal(CS.codigoLimpio(t), '', String(t)));
  });
});

describe('lo que se le dice al cliente', () => {
  test('todo motivo que puede contestar la base tiene su frase', () => {
    const motivos = [...new Set([...SQL.matchAll(/'motivo', '(\w+)'/g)].map(m => m[1]).concat([...SQL.matchAll(/return '(clave_\w+)'/g)].map(m => m[1])))];
    assert.ok(motivos.length >= 13, 'salieron ' + motivos.join(', '));
    const generica = CS.aviso({ ok: false, motivo: 'algo que no existe' });
    motivos.forEach(m => { const t = CS.aviso({ ok: false, motivo: m, segundos: 40, quedan: 3 });
      assert.ok(t && t.length > 20 && t !== generica, m + ' no tiene frase propia: ' + t); });
  });
  test('ninguna afirma que el mensaje salió, ni que ese celular es cliente: la base contesta lo mismo a todos', () => {
    Object.keys(CS.TEXTOS).forEach(k => assert.equal(/te mandamos|te enviamos|eres cliente|tienes cuenta|no tienes cuenta/i.test(CS.TEXTOS[k]), false, k + ': ' + CS.TEXTOS[k]));
    assert.match(CS.aviso({ motivo: 'espera', segundos: 40 }), /40 segundos/);
  });
  test('cuántos intentos le quedan, en singular y en plural', () => {
    assert.match(CS.aviso({ motivo: 'codigo', quedan: 3 }), /Te quedan 3 intentos\./);
    assert.match(CS.aviso({ motivo: 'codigo', quedan: 1 }), /Te queda 1 intento\./);
    assert.match(CS.aviso({ motivo: 'codigo' }), /6 números/);
  });
  test('ninguna promete WhatsApp: en el registro y en PlataChat Joan no quiere prometer ese canal', () => {
    Object.keys(CS.TEXTOS).forEach(k => assert.equal(/whatsapp/i.test(CS.TEXTOS[k]), false, k));
  });
  test('de la contraseña se dice lo mismo que en el registro', () => {
    const caso = (clave, motivo) => assert.equal(CS.aviso({ motivo }), U.revisarContrasena(clave, { telefono: '3001234567', cedula: '52001223' }).motivo, motivo);
    caso('corta', 'clave_corta'); caso('Colombia', 'clave_obvia'); caso('zzzzzzzzz', 'clave_repetida');
    caso('a3001234567', 'clave_celular'); caso('a52001223', 'clave_cedula');
  });
  test('cuándo el camino del código se acabó y toca el recado', () => {
    ['apagado', 'muchas', 'muchos', 'recado'].forEach(m => assert.equal(CS.tocaRecado({ ok: false, motivo: m }), true, m));
    ['espera', 'codigo', 'anulado', 'vencido', 'red', 'clave_corta'].forEach(m => assert.equal(CS.tocaRecado({ ok: false, motivo: m }), false, m));
  });
});

describe('recordar que ya lo pidió: al ir a leer el mensaje, el celular a veces recarga la página', () => {
  const T0 = 1766400000000;
  test('vuelve a la pantalla del código mientras el código siga vivo', () => {
    const c = cajon();
    assert.equal(CS.recordado(c, 'tugarantia', T0), null);
    CS.recordar(c, '3001234567', 'tugarantia', T0);
    assert.deepEqual(CS.recordado(c, 'tugarantia', T0 + 90000), { celular: '3001234567', hace: 90 });
    assert.equal(CS.recordado(c, 'registro', T0 + 90000), null, 'lo pidió en la app y al abrir el registro le sale el código');
    assert.equal(CS.recordado(c, 'tugarantia', T0 + 16 * 60000), null, 'pasados los 15 minutos el código ya venció');
  });
  test('no guarda el código ni la contraseña, y se olvida al terminar', () => {
    const c = cajon();
    CS.recordar(c, '3001234567', 'tugarantia', T0);
    assert.deepEqual(Object.values(c.m).map(v => Object.keys(JSON.parse(v)).sort()), [['celular', 'en', 'puerta']]);
    CS.olvidar(c);
    assert.deepEqual(c.m, {});
  });
  test('sin dónde guardar, o con basura guardada, no se rompe', () => {
    const roto = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    [null, undefined, roto].forEach(c => { CS.recordar(c, '3001234567', 'x', T0); assert.equal(CS.recordado(c, 'x', T0), null); CS.olvidar(c); });
    const c = cajon(); c.setItem(CS.LLAVE, '{mal'); assert.equal(CS.recordado(c, 'x', T0), null);
    c.setItem(CS.LLAVE, JSON.stringify({ celular: '<b>', puerta: 'x', en: T0 })); assert.equal(CS.recordado(c, 'x', T0), null);
  });
});
