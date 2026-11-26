/* ============================================================================
 * EL ANFITRIÓN, EN LA APP DE QUIEN INVITA — 27 de noviembre de 2026
 *
 *   node --test pruebas/anfitrion-en-la-app.test.js
 *
 * Joan (26-nov): «Sí, pago fijo» y «Sí, así» sobre los bocetos A («Tu gente»)
 * y B («Lo que ganaste invitando»). Aquí se mira la tarjeta sola
 * (app/invitar.js) y después app/socio.html de verdad (banco-socio.js), con un
 * paquete que arma el puente como lo arma el CRM. Lo que se cuida:
 *
 *   · sale el primer nombre SOLO de quien marcó su casilla, y nunca un
 *     apellido, un teléfono, si debe o si va tarde;
 *   · lo que falta se dice con etiquetas de la app, y «Recordarle» abre
 *     WhatsApp sin el celular de nadie (quien invita escoge a quién);
 *   · ningún texto de afuera va dentro de un onclick: solo números;
 *   · lo ganado dice cuándo llega, y una fecha que ya pasó no dice «te lo
 *     mandamos» (el código no sabe si llegó);
 *   · sin la clave nueva en el paquete, la tarjeta es la de cuántos entraron.
 * Los nombres y los números son de mentira.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const I = require('../app/invitar.js');
const { abrirSocio } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');

const plano = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();
const TARIFA = { alto: '$10.000', bajo: '$5.000', desde: '$100.000' };
const onclicks = h => [...String(h).matchAll(/onclick="([^"]*)"/g)].map(m => m[1]);
const SOLO_NUMEROS = /^INV\.(compartir\(\)|copiar\(\)|otraVez\(\)|invitar\(\)|recordar\(\d+\)|escribenos\(\))$/;

/* ------------------------------------------------------------ la tarjeta sola */
describe('la tarjeta, sola', () => {
  const GENTE = () => ({
    gente: [{ nombre: 'Marta', pago: true, gana: 10000 }, { nombre: 'Carlos', falta: ['correo', 'direccion'] }, { nombre: 'Andrés' }],
    ganado: { nequi: '2233', por_pagar: [{ nombre: 'Marta', valor: 10000, dia: '2027-01-04' }, { nombre: null, valor: 5000, dia: '2027-01-04' }], pagado: [] }
  });
  async function tarjeta(o) {
    o = o || {};
    let yo = '3101112233';
    const abiertos = [];
    const inv = I.crear(Object.assign({
      nombre: 'INV', quien: () => yo,
      rpc: () => Promise.resolve({ ok: true, codigo: 'LAURA-7K2M', activo: true, entraron: o.entraron === undefined ? 5 : o.entraron }),
      filas: () => '<div class="fila"><span class="k">Garantía que te dieron</span><span class="v">$10.000</span></div>',
      invitar: () => (o.paquete === undefined ? GENTE() : o.paquete), tarifa: () => TARIFA, hoy: () => o.hoy || '2026-12-22',
      abrir: u => abiertos.push(u), chat: () => abiertos.push('chat')
    }, o.mas || {}));
    await inv.cargar();
    return { inv, abiertos, otra: () => { yo = '3109998887'; } };
  }

  test('«Tu gente» como el boceto A: el nombre, lo que pasó o lo que falta, y lo ganado a la derecha', async () => {
    const { inv } = await tarjeta();
    const t = plano(inv.html('nube'));
    assert.match(t, /Tu gente 5 entraron con tu código/);
    assert.match(t, /M Marta ✓ Pagó a tiempo su primer crédito \$10\.000 ganaste/);
    assert.match(t, /C Carlos Le falta su correo y su dirección Recordarle/);
    assert.match(t, /A Andrés Nada que recordarle/);
    assert.match(t, /Y 2 más entraron con tu código\. Solo ves a quien lo autorizó, después de que revisemos su registro\. Nunca lo que escribió\./);
    assert.match(t, /Garantía que te dieron \$10\.000/);
  });

  test('«Lo que ganaste invitando» como el boceto B, con la regla una sola vez y sin cambiar el Nequi desde la app', async () => {
    const { inv } = await tarjeta();
    const t = plano(inv.html('nube'));
    assert.match(t, /Lo que ganaste invitando \$15\.000 Te lo mandamos a tu Nequi ···2233 el lunes 4 de enero\. Por Marta \$10\.000 Por alguien que prefirió no aparecer \$5\.000/);
    assert.match(t, /Ganas \$10\.000 por cada persona que invites, que pague completo y a tiempo su primer crédito y que autorice que lo sepas \(\$5\.000 si fue de menos de \$100\.000\)\. Una sola vez por persona\./);
    assert.equal((t.match(/Una sola vez por persona/g) || []).length, 1, 'la regla salió dos veces');
    assert.match(t, /¿Es otro número\? Escríbenos/);
    assert.equal(/Cambiar mi Nequi|billetera|saldo|retirar|monedas/i.test(t), false, t);
  });

  test('en un onclick solo van números: ningún nombre ni texto de afuera', async () => {
    const { inv } = await tarjeta({ paquete: { gente: [{ nombre: 'Marta', falta: ['correo'] }], ganado: { nequi: '2233', por_pagar: [], pagado: [] } } });
    const h = inv.html('nube');
    const c = onclicks(h);
    assert.ok(c.includes('INV.recordar(0)'), c.join());
    c.forEach(x => assert.match(x, SOLO_NUMEROS, x));
    assert.equal(/onclick="[^"]*Marta/.test(h), false);
  });

  test('«Recordarle» abre WhatsApp con el mensaje y sin número: quien invita escoge a quién', async () => {
    const { inv, abiertos, otra } = await tarjeta();
    inv.html('nube');
    assert.equal(inv.recordar(1), true);
    assert.equal(abiertos.length, 1);
    assert.match(abiertos[0], /^https:\/\/wa\.me\/\?text=/, 'el enlace lleva el celular de alguien');
    assert.equal(decodeURIComponent(abiertos[0].slice('https://wa.me/?text='.length)),
      'Hola Carlos, en Tu Garantía te falta tu correo y tu dirección. Entra a tu cuenta y complétalo: https://tugarantia.net/play/');
    /* A quien no le falta nada, a quien ya pagó, y lo que no es un número: nada. */
    [0, 2, 99, -1, 1.5, '1); alert(1', null].forEach(i => assert.equal(inv.recordar(i), false, String(i)));
    assert.equal(abiertos.length, 1);
    /* Si la sesión ya es de otra persona, la gente pintada no es suya. */
    otra();
    assert.equal(inv.recordar(1), false, 'mandó el recordatorio de la gente de otra cuenta');
  });

  test('«¿Es otro número? Escríbenos» abre el chat', async () => {
    const { inv, abiertos } = await tarjeta();
    inv.html('nube');
    assert.equal(inv.escribenos(), true);
    assert.deepEqual(abiertos, ['chat']);
  });

  test('cuando la fecha ya pasó no dice «te lo mandamos»: dice que era para ese día', async () => {
    const { inv } = await tarjeta({ hoy: '2027-01-06' });
    const t = plano(inv.html('nube'));
    assert.match(t, /Era para el lunes 4 de enero\. Si todavía no te llega a tu Nequi ···2233, escríbenos\./);
    assert.equal(/Te lo mandamos/.test(t), false, t);
    const hoyMismo = plano((await tarjeta({ hoy: '2027-01-04' })).inv.html('nube'));
    assert.match(hoyMismo, /Te lo mandamos hoy a tu Nequi ···2233\./);
  });

  test('lo que Joan ya pagó dice cuándo y por quién; sin nada por pagar no hay cifra grande', async () => {
    const pagado = [1, 2, 3, 4, 5, 6].map(k => ({ nombre: k === 1 ? 'Marta' : null, valor: 10000, dia: '2027-01-04', en: '2027-01-0' + (k + 3) }));
    const { inv } = await tarjeta({ paquete: { gente: [], ganado: { nequi: '2233', por_pagar: [], pagado } } });
    const h = inv.html('nube'), t = plano(h);
    assert.match(t, /Lo que ganaste invitando Te pagamos el 4 de enero, por Marta \$10\.000 Te pagamos el 5 de enero \$10\.000/);
    assert.match(t, /Antes \$10\.000/, 'el sexto pago no se resumió');
    assert.equal(/class="cifra"/.test(h), false);
  });

  test('con dos lunes distintos, cada parte dice el suyo', async () => {
    const { inv } = await tarjeta({ hoy: '2027-01-06', paquete: { gente: [], ganado: { nequi: '2233', pagado: [],
      por_pagar: [{ nombre: 'Marta', valor: 10000, dia: '2027-01-04' }, { nombre: 'Nubia', valor: 10000, dia: '2027-02-01' }] } } });
    const t = plano(inv.html('nube'));
    assert.match(t, /\$20\.000 Te lo mandamos a tu Nequi ···2233, cada parte en su día\. Si una ya pasó y no te llega, escríbenos\./);
    assert.match(t, /Por Marta, era para el lunes 4 de enero \$10\.000 Por Nubia, el lunes 1 de febrero \$10\.000/);
  });

  test('sin nada ganado no hay tarjeta de lo ganado, y la regla va en «Tu gente»', async () => {
    const { inv } = await tarjeta({ paquete: { gente: [{ nombre: 'Carlos', falta: ['correo'] }], ganado: { nequi: '2233', por_pagar: [], pagado: [] } } });
    const t = plano(inv.html('nube'));
    assert.equal(/Lo que ganaste invitando/.test(t), false);
    assert.match(t, /Nunca lo que escribió\. Ganas \$10\.000 por cada persona/);
  });

  test('sin `invitar` en el paquete (el CRM de antes): cuántos entraron, con la regla nueva y sin el descuento', async () => {
    const { inv } = await tarjeta({ paquete: null });
    const t = plano(inv.html('nube'));
    assert.match(t, /Entraron con tu código 5 personas se registraron Ganas \$10\.000/);
    assert.equal(/Tu gente|descuento|corte/.test(t), false, t);
  });

  test('sin las cifras del motor no se promete ninguna', async () => {
    const { inv } = await tarjeta({ mas: { tarifa: () => null } });
    assert.equal(/Ganas/.test(plano(inv.html('nube'))), false);
  });

  test('Joan mirando, o el enlace: ni nombres ni lo ganado', async () => {
    const { inv } = await tarjeta();
    ['panel', 'enlace'].forEach(origen => assert.equal(/Marta|Carlos|ganaste/.test(plano(inv.html(origen))), false, origen));
  });

  test('en pausa, su gente y lo ganado siguen a la vista', async () => {
    const { inv } = await tarjeta({ mas: { rpc: () => Promise.resolve({ ok: true, codigo: 'LAURA-7K2M', activo: false, entraron: 5 }) } });
    const t = plano(inv.html('nube'));
    assert.match(t, /en pausa/); assert.match(t, /Tu gente/); assert.match(t, /Lo que ganaste invitando/);
  });

  test('las etiquetas de lo que falta son las mismas que deja salir el puente', () => {
    assert.deepEqual(Object.keys(I.FALTA).sort(), P.FALTA_QUE_SE_DICE.slice().sort());
    assert.equal(I.decirFalta(['correo', 'ciudad', 'direccion', 'vivienda', 'pago'], 0), 'su correo, su ciudad y barrio, su dirección y 2 datos más');
    assert.equal(I.decirFalta(['foto_selfie', 'ubicacion', 'foto_cedula_frente', '<b>'], 0), '');
  });

  test('lo que llega del paquete se revisa como dato de afuera', () => {
    const r = I.leerInvitar({ gente: [{ nombre: 'Marta', pago: true, gana: 10000, falta: ['correo'] }, { nombre: '<img src=x onerror=alert(1)>' },
      { nombre: 'Carlos', falta: ['correo', 'foto_selfie', 'x'] }, { nombre: 'Ana', pago: 'si', gana: 10000 }, null, 7],
      ganado: { nequi: '<2233>', por_pagar: [{ nombre: 'Marta', valor: 10000, dia: '2027-01-04' }, { valor: -5 }, { nombre: 'x1', valor: 5000, dia: 'mañana' }], pagado: 'x' } });
    assert.deepEqual(r, { gente: [{ nombre: 'Marta', pago: true, gana: 10000 }, { nombre: 'Carlos', falta: ['correo'] }, { nombre: 'Ana' }],
      ganado: { nequi: null, por_pagar: [{ nombre: 'Marta', valor: 10000, dia: '2027-01-04' }, { nombre: null, valor: 5000, dia: '' }], pagado: [] } });
    [null, undefined, 'x', {}, { gente: [] }, { gente: 'x', ganado: {} }].forEach(v => assert.equal(I.leerInvitar(v), null, JSON.stringify(v)));
  });
});

/* -------------------------------------------------- la app de verdad (socio.html) */
describe('en app/socio.html, con el paquete que arma el CRM', () => {
  const CEL = '3001112233';
  const socio = (id, numero, nombre, telefono, extra) => Object.assign({ id, numero, nombre, telefono, gestiones: [], ajusteGarantia: 0 }, extra || {});
  const pagado = (socioId, fecha, extra) => Object.assign({ id: 'P' + socioId, numero: 1, socioId, capital: 100000, costoPct: 35,
    fechaDesembolso: '2026-12-02', cicloActual: '2026-12-17', cicloPago: '2026-12-17', pagado: true, fechaPagado: fecha,
    gananciaPago: 35000, cobroRegistrado: true, prorrogas: [], abonosCapital: [], comprobantes: [] }, extra || {});
  const de = extra => Object.assign({ celular: '3101110000', codigo: 'LAURA-7K2M', de: 's1', deCod: 'CL-0001', en: '2026-12-01',
    autoriza: true, verNombre: true, eraCliente: false, activa: true, pago: null }, extra || {});
  const COMPLETA = { cedula: '1012345678', email: 'alguien@correo.co', ciudad: 'Mosquera', barrio: 'Centro', direccion: 'Calle 1 # 2-3',
    tipoVivienda: 'arriendo', nequi: '3101119999', telefono2: '6011234567', whatsappIgual: true, referencia: { nombre: 'Tía', telefono: '3209998877' } };
  function cartera() {
    return { config: { negocio: 'Tu Garantía' }, respaldados: [], socios: [
      socio('s1', 7, 'Laura Gómez', CEL, { cedula: '52111222', whatsappIgual: true }),
      socio('s3', 3, 'MARTA DÍAZ', '3101110003', Object.assign({ referidoPor: 's1', invitacion: de() }, COMPLETA)),
      socio('s4', 4, 'Carlos Peña', '3101110004', Object.assign({ referidoPor: 's1', invitacion: de({ en: '2026-12-02' }) }, COMPLETA, { email: '', direccion: '' })),
      socio('s5', 5, 'Pedro Sánchez', '3101110005', Object.assign({ referidoPor: 's1', invitacion: de({ verNombre: false }) }, COMPLETA)),
      socio('s6', 6, 'Andrés Mora', '3101110006', Object.assign({ referidoPor: 's1', invitacion: de({ en: '2026-12-03' }) }, COMPLETA))
    ], prestamos: [
      pagado('s3', '2026-12-17'),
      pagado('s5', '2026-12-16', { capital: 50000 }),
      Object.assign(pagado('s6', '2026-12-30'), { pagado: false, fechaPagado: undefined, atrasado: 5 })
    ] };
  }
  async function abrir(dia, paquete) {
    const AHORA = Date.parse(dia + 'T15:00:00Z');
    const db = cartera();
    const datos = paquete === undefined ? P.migrarSocio(db, db.socios[0], dia) : paquete;
    const red = (url) => {
      const fn = (/\/rpc\/([a-z_]+)$/.exec(url) || [])[1] || url;
      if (fn === 'mi_cuenta') return { status: 200, cuerpo: { ok: true, vinculada: true, nombre: 'Laura Gómez', datos, actualizado_en: dia + 'T14:00:00Z' } };
      if (fn === 'mi_registro') return { status: 200, cuerpo: { ok: true, registro: { estado: 'nuevo', creado_en: dia + 'T14:00:00Z' } } };
      if (fn === 'chat_leer_sesion') return { status: 200, cuerpo: { ok: true, mensajes: [] } };
      if (fn === 'mi_codigo_de_invitar') return { status: 200, cuerpo: { ok: true, codigo: 'LAURA-7K2M', activo: true, entraron: 6 } };
      return { status: 404, cuerpo: { message: 'no existe' } };
    };
    const local = { socio_cuenta: JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: AHORA + 3600000, celular: CEL }) };
    const A = abrirSocio({ local, ahora: AHORA, red });
    await asentar(24);
    return A;
  }
  const garantia = A => { A.ev("irA('garantia')"); return String(A.elem('cuerpo').innerHTML); };

  test('de punta a punta: lo que arma el puente es lo que ve Laura, sin apellidos ni teléfonos', async () => {
    const A = await abrir('2026-12-22');
    const h = garantia(A), t = plano(h);
    assert.match(t, /Tu gente 6 entraron con tu código/);
    assert.match(t, /Marta ✓ Pagó a tiempo su primer crédito \$10\.000 ganaste/);
    assert.match(t, /Carlos Le falta su correo y su dirección Recordarle/);
    assert.match(t, /Andrés Nada que recordarle/, 'de Andrés, atrasado, se dijo algo de su crédito');
    assert.match(t, /Y 3 más entraron con tu código\./);
    assert.match(t, /Lo que ganaste invitando \$15\.000 Te lo mandamos a tu Nequi ···2233 el lunes 4 de enero\. Por Marta \$10\.000 Por alguien que prefirió no aparecer \$5\.000/);
    ['Díaz', 'DÍAZ', 'Peña', 'Sánchez', 'Pedro', 'Mora', '310111', '3209998877', 'alguien@correo', 'Calle 1', 'atras', 'mora', 'debe', 'tarde']
      .forEach(x => assert.equal(h.includes(x), false, 'la pantalla dice «' + x + '»'));
    onclicks(A.elem('invCodigo').innerHTML).forEach(x => assert.match(x, SOLO_NUMEROS, x));
  });

  test('«Recordarle» y «Escríbenos», desde la app', async () => {
    const A = await abrir('2026-12-22');
    garantia(A);
    const antes = (A.ctx._abiertos || []).length;
    A.ev('INV.recordar(1)');
    const u = A.ctx._abiertos[antes];
    assert.match(u, /^https:\/\/wa\.me\/\?text=/);
    assert.match(decodeURIComponent(u), /^https:\/\/wa\.me\/\?text=Hola Carlos, en Tu Garantía te falta tu correo y tu dirección\./);
    A.ev('INV.escribenos()');
    assert.equal(A.ev('PANTALLA'), 'chat');
  });

  test('el lunes ya pasó y Joan no lo ha marcado: la app no dice que se mandó', async () => {
    const t = plano(garantia(await abrir('2027-01-06')));
    assert.match(t, /Era para el lunes 4 de enero\. Si todavía no te llega a tu Nequi ···2233, escríbenos\./);
    assert.equal(/Te lo mandamos/.test(t), false);
  });

  test('un paquete de antes (sin `invitar`): cuántos entraron, como antes', async () => {
    const db = cartera();
    const viejo = P.migrarSocio(db, db.socios[0], '2026-12-22'); delete viejo.invitar;
    const t = plano(garantia(await abrir('2026-12-22', viejo)));
    assert.match(t, /Entraron con tu código 6 personas se registraron/);
    assert.equal(/Tu gente|Marta|Carlos/.test(t), false, t);
  });

  test('Joan mirando la app como la ve Laura: ni nombres ni lo ganado', async () => {
    const A = await abrir('2026-12-22');
    A.ev("S.origen = 'panel'");
    assert.equal(/Marta|Carlos|ganaste/.test(plano(garantia(A))), false);
  });

  test('la tarifa sale del motor', async () => {
    const A = await abrir('2026-12-22');
    assert.deepEqual(JSON.parse(A.ev('JSON.stringify(tarifaDeInvitar())')), TARIFA);
    assert.equal(M.cuponPorInvitado(99999), 5000);
  });
});
