/* ============================================================================
 * INVITAR CON CÓDIGO, EN LA APP DEL CLIENTE — 25-nov-2026
 *
 *   node --test pruebas/invitar-en-la-app.test.js
 *
 * app/socio.html arrancada de verdad (banco-socio.js), con una nube de mentira.
 * Lo que se cuida aquí, en orden de lo que más cuesta si se rompe:
 *
 *   1. El código de una persona no se le muestra a otra, y quien invita ve
 *      CUÁNTOS entraron: ni nombres, ni si los aprobaron, ni si pagaron.
 *      (27-nov: los nombres de quien lo autorizó y lo ganado los prueba
 *      pruebas/anfitrion-en-la-app.test.js.)
 *   2. Con su código (se suma a sus datos sin pasar de $100.000, 26-nov)
 *      ninguna pantalla promete un «+» que no sube.
 *   3. Sin base (404), sin señal, mirando Joan, o sin el archivo, la app sigue
 *      y no promete un código.
 *   4. Lo que quedó en la cola del registro se manda con la sesión de SU
 *      celular, y de nadie más.
 * Las reglas de la tarjeta, sin página: pruebas/invitar-con-codigo.test.js.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../app/puente.js');
const M = require('../app/motor.js');
const { abrirSocio, RAIZ } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');

const plano = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const DIA = '2026-12-09';
const AHORA = Date.parse(DIA + 'T15:00:00Z');
const CEL = '3001112233';

/* Una clienta armada como la arma el CRM y empaquetada por el puente. */
function cartera(extra) {
  const s = Object.assign({ id: 's1', numero: 7, nombre: 'Clienta Prueba', cedula: '52111222', telefono: CEL,
    whatsappIgual: true, gestiones: [], ajusteGarantia: 0 }, extra || {});
  return { socios: [s], prestamos: [], respaldados: [], config: { negocio: 'Tu Garantía' } };
}
function paqueteDe(extra) { const db = cartera(extra); return P.migrarSocio(db, db.socios[0], DIA); }

async function abrir(o) {
  o = o || {};
  const pedidas = [];
  const red = (url, cuerpo) => {
    const fn = (/\/rpc\/([a-z_]+)$/.exec(url) || [])[1] || url;
    pedidas.push([fn, cuerpo]);
    if (o.sinRed && o.sinRed.includes(fn)) return null;
    if (fn === 'mi_cuenta') {
      return { status: 200, cuerpo: o.sinJuntar ? { ok: true, vinculada: false }
        : { ok: true, vinculada: true, nombre: 'Clienta Prueba', datos: o.paquete || paqueteDe(), actualizado_en: DIA + 'T14:00:00Z' } };
    }
    if (fn === 'mi_registro') return { status: 200, cuerpo: { ok: true, registro: { estado: 'nuevo', creado_en: DIA + 'T14:00:00Z' } } };
    if (fn === 'chat_leer_sesion') return { status: 200, cuerpo: { ok: true, canal: cuerpo.p_canal, mensajes: [] } };
    if (fn === 'mi_codigo_de_invitar') return o.codigo === undefined ? { status: 200, cuerpo: { ok: true, codigo: 'LAURA-7K2M', activo: true, entraron: 2 } } : o.codigo;
    if (fn === 'usar_codigo_de_invitar') return o.usar || { status: 200, cuerpo: { ok: true, codigo: cuerpo.p_codigo } };
    return { status: 404, cuerpo: { message: 'no existe' } };
  };
  const local = Object.assign({ socio_cuenta: JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: AHORA + 3600000, celular: CEL }) }, o.local || {});
  const A = abrirSocio({ local, ahora: AHORA, red, navegador: o.navegador, sin: o.sin });
  await asentar(24);
  A.pedidas = pedidas;
  return A;
}
const garantia = A => { A.ev("irA('garantia')"); return String(A.elem('cuerpo').innerHTML); };

/* ======================================================================== */
describe('su código, en «Mi garantía»', () => {

  test('lo muestra, con su enlace, cuántos entraron y que no responde por nadie', async () => {
    const A = await abrir();
    const h = garantia(A), t = plano(h);
    assert.match(h, /<div id="invCodigo">/);
    assert.match(t, /Tu código de invitación .*LAURA-7K2M Compartir mi enlace Copiar el código/);
    /* 27-nov-2026 — el paquete del puente ya trae `invitar`: la tarjeta es «Tu gente». */
    assert.match(t, /Tu gente 2 entraron con tu código/);
    assert.match(t, /Solo ves a quien lo autorizó, después de que revisemos su registro\. Nunca lo que escribió\./);
    assert.match(t, /Invitar no te hace responsable del crédito de nadie/);
    assert.match(t, /Garantía que te dieron/);
    /* 27-nov-2026 — con el código, lo mismo que el pago en plata: el PRIMER crédito, completo y a tiempo. */
    assert.match(t, new RegExp('Cada persona que traigas te suma \\$5\\.000 de garantía, desde que esa persona pague completo y a tiempo su primer crédito y si autorizó que se sepa\\. Si no, no suma\\.'));
    /* Al lado de «entraron» no va «Gente que has traído»: la resta diría cuántos no se aprobaron. */
    assert.equal(/Gente que has traído/.test(t), false);
    /* La llamada no lleva nada de nadie: quién es lo sabe la sesión. */
    const p = A.pedidas.filter(x => x[0] === 'mi_codigo_de_invitar');
    assert.equal(p.length, 1, 'se pregunta una vez al abrir'); assert.deepEqual(p[0][1], {});
  });

  test('compartir manda SU enlace, y el botón de la Pista hace lo mismo', async () => {
    const A = await abrir();
    A.ev("irA('garantia')"); A.ev('INV.compartir()');
    A.ev('invitar()');
    assert.equal(A.ctx._abiertos.length, 2);
    A.ctx._abiertos.forEach(u => {
      const x = decodeURIComponent(u);
      assert.match(x, /https:\/\/tugarantia\.net\/play\/\?i=LAURA-7K2M$/);
      assert.match(x, /\$50\.000 de cupo cuando revisen tus datos \(pueden no aprobarlo\)/);
      assert.equal(/a los dos nos sirve|socio|ganas|regal|bono/i.test(x), false, x);
    });
  });

  test('en la comunidad, la misma cuenta que su código y no otra', async () => {
    const A = await abrir();
    A.ev('verComunidad()');
    const t = plano(A.elem('cuerpo').innerHTML);
    assert.match(t, /Entraron con tu código 2/); assert.equal(/Gente que trajiste/.test(t), false);
  });

  test('en pausa: lo dice, sin botones', async () => {
    const A = await abrir({ codigo: { status: 200, cuerpo: { ok: true, codigo: 'LAURA-7K2M', activo: false, entraron: 2 } } });
    const t = plano(garantia(A));
    assert.match(t, /en pausa/); assert.equal(/LAURA-7K2M|Compartir mi enlace/.test(t), false);
  });
});

/* ======================================================================== */
describe('sin código que mostrar, la app sigue y no lo promete', () => {

  for (const [nombre, o] of [
    ['la base todavía no tiene la función (404)', { codigo: { status: 404, cuerpo: {} } }],
    ['sin señal para esa llamada', { sinRed: ['mi_codigo_de_invitar'] }],
    ['la cuenta no tiene ficha', { codigo: { status: 200, cuerpo: { ok: false, motivo: 'sin_ficha' } } }],
    ['no llegó app/invitar.js', { sin: ['invitar.js'] }]
  ]) {
    test(nombre, async () => {
      const A = await abrir(o);
      assert.ok(A.visible('pCuenta'), 'la cuenta no abrió');
      const t = plano(garantia(A));
      assert.match(t, /Invita a alguien de confianza/); assert.match(t, /Invitar a alguien/); assert.match(t, /Garantía que te dieron/);
      assert.equal(/Tu código de invitación|Compartir mi enlace|LAURA/.test(t), false, t);
      A.ev('invitar()');
      const x = decodeURIComponent(A.ctx._abiertos[0]);
      assert.match(x, /di que vas de mi parte/); assert.match(x, /https:\/\/tugarantia\.net\/play\/$/);
      assert.equal(/nos sirve|50\.000|\?i=/.test(x), false, x);
    });
  }

  test('Joan mirando la app como la ve el cliente: no se pregunta con ninguna sesión', async () => {
    const A = await abrir();
    A.ev("S.origen = 'panel'");
    const t = plano(garantia(A));
    assert.match(t, /Con su propia sesión, esta persona ve aquí su código de invitación/);
    assert.equal(/LAURA-7K2M/.test(t), false);
    A.ev('invitar()');
    assert.equal(/LAURA/.test(decodeURIComponent(A.ctx._abiertos[0])), false, 'Joan compartió el código de la sesión que tenía guardada este navegador');
  });

  test('salió y entró otra persona: el código de la primera no se ve', async () => {
    const A = await abrir();
    garantia(A);
    A.ev("SESION = { access_token: 'b', refresh_token: 'r', expira_en: " + (AHORA + 3600000) + ", celular: '3009998888' }");
    assert.equal(/LAURA-7K2M/.test(garantia(A)), false);
  });
});

/* ======================================================================== */
describe('con su código (se suma, sin pasar de $100.000), ninguna pantalla promete lo que no sube', () => {
  const CON = { invitacion: { codigo: 'LAURA-7K2M', activa: true } };
  /* 20.000 de datos + las dos caras de la cédula y la selfie = 58.000: con el código, 100.000. */
  const TECHO = Object.assign({ cedulaFrenteFoto: 'x', cedulaReversoFoto: 'x', selfieFoto: 'x' }, CON);
  const AUTORIZA = "localStorage.setItem(llaveAutorizacion(), JSON.stringify({ version: VERSION_AUTORIZACION, fecha: hoyISO(), general: true, sensibles: true }))";
  const chips = h => [...h.matchAll(/class="vl">\+([^<]+)</g)].map(m => m[1]);

  test('la prestada dice de dónde sale, y el cupo es el del paquete', async () => {
    const A = await abrir({ paquete: paqueteDe(CON) });
    assert.equal(A.ev('S.gd.por_codigo'), 50000); assert.equal(A.ev('S.cupo'), 70000, 'tomó el mayor en vez de sumar');
    const t = plano(garantia(A));
    assert.match(t, /Prestada por tus datos y tu código, para arrancar/);
    assert.match(t, /Tu código te suma \$50\.000\. Con tus datos llegas hasta \$100\.000\./);
    assert.match(t, /Completar y ganar \$30\.000/, 'de 70.000 a 100.000 son 30.000, no los 80.000 que valen');
    assert.equal(/Completar y ganar \$80\.000/.test(t), false);
    /* Sin código: lo de siempre. */
    const B = plano(garantia(await abrir()));
    assert.match(B, /Prestada por tus datos, para arrancar/); assert.match(B, /Completar y ganar \$80\.000/);
    assert.equal(/Tu código te suma/.test(B), false);
  });

  test('cada dato lleva el «+» de lo que de verdad sube, y en el techo ninguno', async () => {
    /* 20.000 de datos y 50.000 de código = 70.000: cualquier dato, solo, cabe entero. */
    const A = await abrir({ paquete: paqueteDe(CON) });
    const a = chips(garantia(A));
    assert.equal(a.length, A.ev('M.garantiaPorDatos(S.perfil).faltantes.length'), a.join());
    assert.ok(a.includes('$18k'), a.join());
    /* Con 40.000 de datos son 90.000: la selfie (18.000) solo sube 10.000. */
    const B = await abrir({ paquete: paqueteDe(Object.assign({ cedulaFrenteFoto: 'x', direccion: 'Calle 1', tipoVivienda: 'Propia' }, CON)) });
    assert.equal(B.ev('M.garantiaPorDatos(S.perfil).total'), 40000);
    assert.equal(B.ev("loQueSubeUno('foto_selfie')"), 10000);
    const b = chips(garantia(B));
    assert.ok(b.includes('$10k') && !b.includes('$18k'), b.join());
    /* En el techo: ni un «+», el botón no dice «ganar $0», y la nota dice por qué. */
    const T = await abrir({ paquete: paqueteDe(TECHO) });
    assert.equal(T.ev('M.garantiaPorDatos(S.perfil).total'), 58000); assert.equal(T.ev('S.cupo'), 100000);
    const h = garantia(T), tt = plano(h);
    assert.equal(chips(h).length, 0, chips(h).join());
    assert.match(tt, /Tu código te suma \$42\.000 y ya llegas a lo máximo, \$100\.000: tus datos no lo suben más\./);
    assert.match(tt, /Completar mis datos/); assert.equal(/Completar y ganar/.test(tt), false);
  });

  test('lo que va escribiendo, y el mensaje que manda, dicen lo que de verdad sube', async () => {
    const A = await abrir({ paquete: paqueteDe(CON) });
    A.ev(AUTORIZA);
    A.ev('abrirPerfil()');
    const h = String(A.elem('cuerpo').innerHTML);
    assert.match(plano(h), /Tu código te suma \$50\.000\. Con tus datos llegas hasta \$100\.000\./);
    assert.match(plano(h), /ahí tu cupo sube de verdad/);
    assert.match(h, /<span class="muted">\+\$5\.000<\/span>/, 'cada dato cabe entero: su «+» es lo que vale');
    A.ev("tocarDato({ dataset: { kyc: 'ciudad' }, value: 'Bogotá' })");
    assert.match(A.elem('perfilSuma').innerHTML, /tu garantía sube <b>\$5\.000<\/b>/);
    A.ev('mandarPerfil()');
    assert.match(decodeURIComponent(A.ctx._abiertos[0]), /Con esto mi garantía sube \$5\.000\./);
    /* Todo lo que falta: de 70.000 a 100.000, no los 80.000 que valen. */
    A.ev("M.garantiaPorDatos(S.perfil).faltantes.forEach(function (d) { NUEVOS[d.id] = 'x'; })");
    A.ev("tocarDato({ dataset: { kyc: 'ciudad' }, value: 'Bogotá' })");
    assert.match(A.elem('perfilSuma').innerHTML, /tu garantía sube <b>\$30\.000<\/b>/);
  });

  test('en el techo, el formulario no promete que suba, y lo que escribe tampoco', async () => {
    const T = await abrir({ paquete: paqueteDe(TECHO) });
    T.ev(AUTORIZA);
    T.ev('abrirPerfil()');
    const h = String(T.elem('cuerpo').innerHTML);
    assert.equal(/ahí tu cupo sube/.test(plano(h)), false, 'promete que el cupo sube y no sube');
    assert.equal(/<span class="muted">\+/.test(h), false);
    assert.match(plano(h), /ya llegas a lo máximo, \$100\.000/);
    T.ev("tocarDato({ dataset: { kyc: 'ciudad' }, value: 'Bogotá' })");
    assert.equal(T.elem('perfilSuma').innerHTML, 'Con lo que llevas escrito tu perfil avanza, pero con tu código ya tienes lo máximo, $100.000.');
    T.ev('mandarPerfil()');
    assert.equal(/mi garantía sube/.test(decodeURIComponent(T.ctx._abiertos[0])), false, 'le dice a Joan que sube algo que no sube');
    T.ev("tocarDato({ dataset: { kyc: 'ciudad' }, value: '' })");
    assert.equal(T.elem('perfilSuma').innerHTML, 'Todavía no has escrito nada.');
  });

  test('sin código, los textos del perfil son los de siempre', async () => {
    const A = await abrir();
    A.ev(AUTORIZA);
    A.ev('abrirPerfil()');
    A.ev("tocarDato({ dataset: { kyc: 'ciudad' }, value: 'Bogotá' })");
    assert.match(A.elem('perfilSuma').innerHTML, /tu garantía sube <b>\$5\.000<\/b>/);
    A.ev("tocarDato({ dataset: { kyc: 'ciudad' }, value: '' })");
    assert.equal(A.elem('perfilSuma').innerHTML, 'Todavía no has escrito nada.');
    A.ev("tocarDato({ dataset: { kyc: 'ciudad' }, value: 'Bogotá' })");
    A.ev('mandarPerfil()');
    assert.match(decodeURIComponent(A.ctx._abiertos[0]), /Con esto mi garantía sube \$5\.000\./);
  });

  test('en la Pista, «Completa tus datos» dice lo que de verdad sube, y en el techo no sale', () => {
    const PN = require('../app/pista-niveles.js');
    const perfil = { nombre: 'x', cedula: '1', celular: '3', whatsapp: true };
    const sin = plano(PN.comoSubir({ perfil, centavos: 80 })), con = plano(PN.comoSubir({ perfil, centavos: 80, porCodigo: 50000 }));
    assert.match(sin, /Te faltan 9 y valen \$54\.000 de garantía, una sola vez\. Tu ubicación y la selfie suman \$26\.000 más/);
    /* 20.000 + 50.000 = 70.000: los 54.000 de los 9 solo caben con 30.000, y para los otros dos no queda nada. */
    assert.match(con, /Te faltan 9 y suben \$30\.000 de garantía, una sola vez\./);
    assert.equal(/Tu ubicación y la selfie suman/.test(con), false, 'promete lo que el techo se traga');
    const uno = {}; M.DATOS_KYC.forEach(d => { if (!['correo', 'foto_selfie', 'ubicacion', 'foto_cedula_frente', 'foto_cedula_reverso', 'referencia', 'direccion', 'vivienda', 'ciudad'].includes(d.id)) uno[d.id] = 'x'; });
    /* 37.000 + 50.000 = 87.000: de los 37.000 que valen los 5 que faltan, suben 13.000. */
    const casi = plano(PN.comoSubir({ perfil: Object.assign({}, uno, { ciudad: 'x', direccion: 'x' }), centavos: 80, porCodigo: 50000 }));
    assert.match(casi, /Te faltan 5 y suben \$13\.000 de garantía/);
    assert.equal(/valen \$/.test(casi), false, casi);
    /* 58.000 + 50.000: ya en el techo, la fila no sale; las demás, sí. */
    const techo = Object.assign({}, perfil, { foto_cedula_frente: 'x', foto_cedula_reverso: 'x', foto_selfie: 'x' });
    const enTecho = plano(PN.comoSubir({ perfil: techo, centavos: 80, porCodigo: 50000 }));
    assert.equal(/Completa tus datos/.test(enTecho), false, enTecho);
    assert.match(enTecho, /Paga cada crédito/);
  });
});

/* ======================================================================== */
describe('la cola del registro', () => {
  const COLA = { tg_invitacion_pendiente: JSON.stringify({ celular: CEL, codigo: 'LAURA-7K2M', autoriza: true }) };
  const usadas = A => A.pedidas.filter(x => x[0] === 'usar_codigo_de_invitar');

  test('cuenta sin juntar (recién registrada): se manda al abrir y se suelta', async () => {
    const A = await abrir({ sinJuntar: true, local: COLA });
    assert.equal(usadas(A).length, 1);
    assert.deepEqual(usadas(A)[0][1], { p_codigo: 'LAURA-7K2M', p_autoriza: true, p_version: 'invitar-2026-11-27' });
    assert.equal(A.local.d.tg_invitacion_pendiente, undefined);
  });

  test('cuenta junta: también', async () => {
    const A = await abrir({ local: COLA });
    assert.equal(usadas(A).length, 1); assert.equal(A.local.d.tg_invitacion_pendiente, undefined);
  });

  test('de otro celular: ni se manda ni se toca', async () => {
    const A = await abrir({ local: { tg_invitacion_pendiente: JSON.stringify({ celular: '3009998888', codigo: 'LAURA-7K2M', autoriza: true }) } });
    assert.equal(usadas(A).length, 0); assert.ok(A.local.d.tg_invitacion_pendiente);
  });

  test('sin señal o sin la función: se queda para la próxima', async () => {
    const A = await abrir({ local: COLA, sinRed: ['usar_codigo_de_invitar'] });
    assert.ok(A.local.d.tg_invitacion_pendiente);
    const B = await abrir({ local: COLA, usar: { status: 404, cuerpo: {} } });
    assert.ok(B.local.d.tg_invitacion_pendiente);
  });
});

describe('nada que delate a los invitados', () => {
  test('en lo que la app ejecuta no hay nombres de invitados ni si pagaron', () => {
    const t = (fs.readFileSync(path.join(RAIZ, 'app', 'socio.html'), 'utf8') + fs.readFileSync(path.join(RAIZ, 'app', 'invitar.js'), 'utf8'))
      .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    ['invitaciones_joan', 'panel_invitaciones', 'invitado_corregir_joan', 'codigos_de_invitar_joan'].forEach(f =>
      assert.equal(t.includes(f), false, 'la app del cliente llama a ' + f));
    assert.equal(/a los dos nos sirve/.test(t), false);
  });
});
