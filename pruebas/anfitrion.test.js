/* ============================================================================
 * EL ANFITRIÓN: LO QUE GANA QUIEN INVITA Y LO QUE VE — 27 de noviembre de 2026
 *
 *   node --test pruebas/anfitrion.test.js
 *
 * Joan (26-nov): «Sí, pago fijo», «Sí, así» y «Arranca ya». Lo que aquí se
 * vigila, en el motor y en el puente (la base va aparte:
 * pruebas/anfitrion-postgres.test.js):
 *
 *   · el día de pago es el primer lunes HÁBIL del mes siguiente a que la
 *     persona pagó (el primero, el lun 4-ene-2027), y noviembre se corre;
 *   · gana $10.000 por cada persona que pagó completo y a tiempo su PRIMER
 *     crédito ($5.000 si fue de menos de $100.000), una sola vez, solo si esa
 *     persona autorizó que se sepa, y nunca por los invitados de otro;
 *   · «a tiempo» es sin prórroga ni plan de pagos: es plata de verdad;
 *   · ve el primer nombre y qué le falta SOLO de quien marcó la casilla, nunca
 *     un valor, ni la cara, ni el mapa, ni si alguien debe o va tarde;
 *   · la lista vieja (referidos.lista) sigue vacía, y el paquete nunca lanza.
 * Los nombres y los números son de mentira.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/motor.js');
const P = require('../app/puente.js');

/* ------------------------------------------------------- la cartera de mostrador */
const socio = (id, numero, nombre, telefono, extra) => Object.assign({ id, numero, nombre, telefono, gestiones: [] }, extra || {});
let _n = 0;
const credito = (socioId, extra) => Object.assign({ id: 'P' + (++_n), numero: _n, socioId, capital: 100000, costoPct: 35,
  fechaDesembolso: '2026-12-12', cicloActual: '2026-12-20', prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false }, extra || {});
const pagado = (socioId, fecha, extra) => credito(socioId, Object.assign({ pagado: true, fechaPagado: fecha, cicloPago: '2026-12-20',
  gananciaPago: 35000, cobroRegistrado: true }, extra || {}));
/* Una ficha que entró con el código de Laura (C1), como la deja el CRM. */
const deLaura = (extra, de) => Object.assign({ celular: '3101110000', codigo: 'LAURA-7K2M', de: de || 'C1', deCod: 'CL-0001',
  en: '2026-12-10', autoriza: true, verNombre: true, eraCliente: false, activa: true, activaPor: 'fotos', activadaEn: '2026-12-11', pago: null }, extra || {});
const invitada = (id, numero, nombre, inv, extra) => socio(id, numero, nombre, '310111' + String(numero).padStart(4, '0'),
  Object.assign({ referidoPor: (inv && inv.de) || 'C1', invitacion: inv || deLaura() }, extra || {}));
/* Todos los datos menos los que se digan. */
const COMPLETA = { cedula: '1012345678', email: 'alguien@correo.co', ciudad: 'Mosquera', barrio: 'Centro', direccion: 'Calle 1 # 2-3',
  tipoVivienda: 'arriendo', numeroVivienda: '2', nequi: '3101119999', telefono2: '6011234567', whatsappIgual: true,
  referencia: { nombre: 'Tía Rosa', telefono: '3209998877' }, ubicacion: { lat: 4.7, lng: -74.2 },
  cedulaFrenteFoto: 'f1', cedulaReversoFoto: 'f2', selfieFoto: 'f3' };
const sin = (...claves) => { const o = JSON.parse(JSON.stringify(COMPLETA)); claves.forEach(k => { delete o[k]; }); return o; };
const laura = extra => socio('C1', 1, 'Laura Gómez', '310 111 2233', extra);

describe('el día de pago: el primer lunes hábil del mes siguiente', () => {
  test('todo lo que se pague en diciembre se paga el lunes 4 de enero de 2027', () => {
    for (let d = 1; d <= 31; d++) assert.equal(M.diaDePagoInvitar('2026-12-' + String(d).padStart(2, '0')), '2027-01-04', 'dic ' + d);
    assert.equal(M.diaDePagoInvitar(new Date(2026, 11, 15, 22, 30)), '2027-01-04', 'con un Date de la noche');
  });

  test('el primer lunes de noviembre es festivo siempre: se paga el siguiente', () => {
    assert.equal(M.diaDePagoInvitar('2026-10-20'), '2026-11-09');
    [2026, 2027, 2028, 2029, 2030].forEach(a => {
      const d = M.diaDePagoInvitar(a + '-10-15');
      assert.ok(Number(d.slice(8)) > 7, 'noviembre de ' + a + ' cayó en su primer lunes: ' + d);
    });
    assert.equal(M.diaDePagoInvitar('2027-05-31'), '2027-06-14', 'el 7 de junio de 2027 es festivo');
    assert.equal(M.diaDePagoInvitar('2027-06-10'), '2027-07-12', 'el 5 de julio de 2027 es festivo');
  });

  test('cinco años: siempre lunes, nunca festivo, del mes siguiente, y el primero que se puede', () => {
    for (let a = 2026; a <= 2030; a++) for (let m = 1; m <= 12; m++) {
      const desde = a + '-' + String(m).padStart(2, '0') + '-28';
      const d = M.diaDePagoInvitar(desde);
      const f = new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8)));
      assert.equal(f.getDay(), 1, d + ' no es lunes');
      assert.equal(M.esFestivo(d), false, d + ' es festivo');
      assert.equal((f.getMonth() + 12 - (m - 1)) % 12, 1, d + ' no es del mes siguiente a ' + desde);
      for (let x = 1; x < f.getDate(); x++) {
        const antes = new Date(f.getFullYear(), f.getMonth(), x);
        assert.ok(antes.getDay() !== 1 || M.esFestivo(antes), 'había un lunes hábil antes: ' + M.iso(antes));
      }
    }
  });

  test('lo raro no pasa callado', () => {
    assert.throws(() => M.diaDePagoInvitar('30/12/2026'), TypeError);
    assert.throws(() => M.diaDePagoInvitar('2026-02-30'), RangeError);
    assert.throws(() => M.diaDePagoInvitar(null), TypeError);
  });

  test('la tabla de lo que gana no cambió: $5.000, y $10.000 desde $100.000', () => {
    assert.equal(M.cuponPorInvitado(50000), 5000);
    assert.equal(M.cuponPorInvitado(99999), 5000);
    assert.equal(M.cuponPorInvitado(100000), 10000);
    assert.equal(M.cuponPorInvitado(300000), 10000);
    assert.equal(M.cuponPorInvitado(0), 0);
  });
});

describe('lo que le toca a quien invitó, por cada persona (la regla del paquete y del CRM)', () => {
  const caso = (x, prestamos, extraDb) => P.pagoPorInvitado(Object.assign({ socios: [laura(), x], prestamos: prestamos || [] }, extraDb || {}), x);

  test('pagó completo y a tiempo su primer crédito y autorizó: $10.000, el lunes 4 de enero', () => {
    const x = invitada('C3', 3, 'Marta Díaz');
    assert.deepEqual(caso(x, [pagado('C3', '2026-12-20')]), { clave: 'por_pagar', valor: 10000, dia: '2027-01-04' });
    assert.deepEqual(caso(x, [pagado('C3', '2026-12-18', { capital: 50000 })]), { clave: 'por_pagar', valor: 5000, dia: '2027-01-04' });
  });

  test('una sola vez, por el PRIMER crédito: el segundo no cuenta, ni para ganar ni para salvar al primero', () => {
    const x = invitada('C3', 3, 'Marta Díaz');
    const primero = pagado('C3', '2026-12-20'), segundo = pagado('C3', '2027-01-15', { fechaDesembolso: '2027-01-02', cicloPago: '2027-01-20' });
    assert.deepEqual(caso(x, [segundo, primero]), { clave: 'por_pagar', valor: 10000, dia: '2027-01-04' });
    const tarde = pagado('C3', '2026-12-28');
    assert.equal(caso(x, [segundo, tarde]).clave, 'no_toca', 'el segundo a tiempo no lava el primero tarde');
  });

  test('todavía no: sin crédito, o con el crédito abierto', () => {
    const x = invitada('C3', 3, 'Marta Díaz');
    assert.equal(caso(x, []).clave, 'aun_no');
    assert.equal(caso(x, [credito('C3')]).clave, 'aun_no');
    assert.match(caso(x, [credito('C3')]).porque, /pague completo y a tiempo/);
  });

  test('no le toca: tarde, con prórroga, con plan de pagos o cerrado con pérdida', () => {
    const x = invitada('C3', 3, 'Marta Díaz');
    assert.match(caso(x, [pagado('C3', '2026-12-28')]).porque, /No pagó a tiempo/);
    const conProrroga = pagado('C3', '2026-12-30', { cicloPago: '2027-01-04', prorrogas: [{ fecha: '2026-12-20', dias: 15 }] });
    assert.equal(P.esPuntual(conProrroga), true, 'la garantía sí lo cuenta a tiempo');
    assert.deepEqual(caso(x, [conProrroga]).clave, 'no_toca');
    assert.match(caso(x, [conProrroga]).porque, /prórroga o plan de pagos/);
    const perdida = pagado('C3', '2026-12-20', { capitalPerdido: 30000, gananciaPago: 0, montoRecibido: 50000 });
    assert.equal(P.cerroConPerdida(perdida), true);
    assert.match(caso(x, [perdida]).porque, /pérdida/);
  });

  test('sin el permiso de que se sepa que pagó, no se le paga a quien la invitó', () => {
    const x = invitada('C3', 3, 'Marta Díaz', deLaura({ autoriza: false }));
    assert.equal(caso(x, [pagado('C3', '2026-12-20')]).clave, 'no_autorizo');
  });

  test('no le toca a nadie: ya era cliente, su propio código, otra persona en «Referido por», o un código sin ficha', () => {
    const p = [pagado('C3', '2026-12-20')];
    assert.match(caso(invitada('C3', 3, 'Marta', deLaura({ eraCliente: true })), p).porque, /Ya era cliente/);
    assert.match(caso(invitada('C3', 3, 'Marta', deLaura({}, 'C3')), p).porque, /propio código/);
    assert.match(caso(invitada('C3', 3, 'Marta', deLaura(), { referidoPor: 'C9' }), p).porque, /otra persona/);
    assert.match(caso(invitada('C3', 3, 'Marta', deLaura({}, 'C77')), p).porque, /no es de una ficha/);
    assert.match(caso(invitada('C3', 3, 'Marta', deLaura({ de: null })), p).porque, /no es de una ficha/);
  });

  test('lo que Joan ya pagó queda pagado, pase lo que pase después', () => {
    const x = invitada('C3', 3, 'Marta Díaz', deLaura({ pago: { valor: 10000, dia: '2027-01-04', en: '2027-01-04' } }), { referidoPor: 'C9' });
    assert.deepEqual(caso(x, []), { clave: 'pagado', valor: 10000, dia: '2027-01-04', en: '2027-01-04' });
  });

  test('quien no entró con un código no tiene nada aquí', () => {
    assert.equal(P.pagoPorInvitado({ socios: [], prestamos: [] }, socio('C5', 5, 'Sin Código', '3101115555')), null);
    assert.equal(P.pagoPorInvitado({ socios: [], prestamos: [] }, socio('C5', 5, 'Raro', '3101115555', { invitacion: 'LAURA-7K2M' })), null);
  });
});

describe('lo que ve quien invita: su gente y lo que ganó', () => {
  /* La gente de Laura, como en el boceto, y más. */
  const cartera = () => ({
    config: {},
    socios: [
      laura(),
      invitada('C3', 3, 'MARTA LUCÍA DÍAZ', deLaura({ en: '2026-12-10' }), COMPLETA),
      invitada('C4', 4, 'Carlos Andrés Peña', deLaura({ en: '2026-12-11' }), sin('email', 'direccion', 'selfieFoto', 'ubicacion')),
      invitada('C5', 5, 'Andrés Mora', deLaura({ en: '2026-12-12' }), COMPLETA),
      invitada('C6', 6, 'Pedro Sánchez', deLaura({ en: '2026-12-09', verNombre: false }), COMPLETA),
      invitada('C7', 7, 'Julia Rincón', deLaura({ en: '2026-12-13', autoriza: false }), sin('telefono2')),
      invitada('C8', 8, 'Nubia Castro', deLaura({ en: '2026-12-14' }), COMPLETA),
      /* Invitada por Marta: de Laura no es nada (Ley 1700). */
      invitada('C9', 9, 'Rosa Prieto', deLaura({ de: 'C3', deCod: 'CL-0003', codigo: 'MARTA-2B3C', en: '2026-12-15' }), sin('email')),
      /* Entró con el código de Laura, pero Joan puso a otra persona. */
      invitada('C10', 10, 'Diana Ruiz', deLaura({ en: '2026-12-16' }), Object.assign({ referidoPor: 'C5' }, COMPLETA))
    ],
    prestamos: [
      pagado('C3', '2026-12-20'),                          // Marta: a tiempo, 100.000
      pagado('C6', '2026-12-19', { capital: 50000 }),       // Pedro: a tiempo, 50.000, sin casilla del nombre
      pagado('C7', '2026-12-18'),                           // Julia: a tiempo, pero no autorizó que se sepa
      pagado('C8', '2026-12-29', { fechaPagado: '2027-01-02' }), // Nubia: tarde
      credito('C5', { atrasado: 9 }),                       // Andrés: atrasado (nunca se dice)
      pagado('C9', '2026-12-20'),                           // Rosa, de Marta
      pagado('C10', '2026-12-20')                           // Diana, de otra persona
    ]
  });

  test('salen, en orden, quienes marcaron la casilla: primero quien pagó, luego a quien le falta algo', () => {
    const db = cartera();
    const inv = P.invitarDe(db, db.socios[0]);
    assert.deepEqual(inv.gente, [
      { nombre: 'Marta', pago: true, gana: 10000 },
      { nombre: 'Carlos', falta: ['correo', 'direccion'] },
      { nombre: 'Julia', falta: ['celular2'] },
      { nombre: 'Andrés' },
      { nombre: 'Nubia' }
    ]);
  });

  test('lo ganado: lo que Joan le debe, con el lunes de pago y su Nequi; sin nombre de quien no lo autorizó', () => {
    const db = cartera();
    const g = P.invitarDe(db, db.socios[0]).ganado;
    assert.deepEqual(g, { nequi: '2233', por_pagar: [
      { nombre: 'Marta', valor: 10000, dia: '2027-01-04' },
      { nombre: null, valor: 5000, dia: '2027-01-04' }
    ], pagado: [] });
  });

  test('cuando Joan le paga, pasa a «pagado», y no se le vuelve a deber', () => {
    const db = cartera();
    db.socios[1].invitacion.pago = { valor: 10000, dia: '2027-01-04', en: '2027-01-05' };
    const inv = P.invitarDe(db, db.socios[0]);
    assert.deepEqual(inv.ganado.pagado, [{ nombre: 'Marta', valor: 10000, dia: '2027-01-04', en: '2027-01-05' }]);
    assert.deepEqual(inv.ganado.por_pagar.map(x => x.valor), [5000]);
    assert.deepEqual(inv.gente[0], { nombre: 'Marta', pago: true, gana: 10000 });
  });

  test('nunca viaja un valor, una fecha, un apellido, la cara, el mapa, ni si alguien debe o va tarde', () => {
    const db = cartera();
    const t = JSON.stringify(P.invitarDe(db, db.socios[0]));
    ['Díaz', 'Peña', 'Mora', 'Sánchez', 'Pedro', 'Rincón', 'Castro', 'Lucía', 'Rosa', 'Diana', 'alguien@correo.co', 'Calle 1', '1012345678',
      '3101119999', '3209998877', 'Tía', '310111', '2026-12', '100000', '50000', 'selfie', 'foto_selfie', 'ubicacion',
      'mora', 'atras', 'tarde', 'debe', 'capital', 'credito', 'negad'].forEach(x =>
      assert.equal(t.toLowerCase().includes(x.toLowerCase()), false, 'viaja «' + x + '»: ' + t));
  });

  test('la de Marta es otra: Rosa es suya, y a Laura no le llega nada de Rosa (Ley 1700)', () => {
    const db = cartera();
    const deMarta = P.invitarDe(db, db.socios[1]);
    assert.deepEqual(deMarta.gente, [{ nombre: 'Rosa', pago: true, gana: 10000 }]);
    assert.deepEqual(deMarta.ganado.por_pagar, [{ nombre: 'Rosa', valor: 10000, dia: '2027-01-04' }]);
    assert.equal(deMarta.ganado.nequi, '9999', 'el Nequi es el de SU ficha, no el de quien la invitó');
  });

  test('en el paquete viaja como `invitar`, y la lista vieja sigue vacía', () => {
    const db = cartera();
    const pk = P.migrarSocio(db, db.socios[0], '2027-01-10');
    assert.deepEqual(pk.invitar, P.invitarDe(db, db.socios[0]));
    assert.deepEqual(pk.referidos.lista, []);
    /* Los 5.000 de garantía por referido siguen como estaban: los que pagaron y autorizaron. */
    assert.equal(pk.referidos.pagaron, P.referidosDe(db, db.socios[0]).filter(r => r.pago).length);
  });

  test('sin nadie, sale vacío; y el Nequi es el de la ficha, o el celular, o ninguno', () => {
    assert.deepEqual(P.invitarDe({ socios: [laura()], prestamos: [] }, laura()), { gente: [], ganado: { nequi: '2233', por_pagar: [], pagado: [] } });
    assert.equal(P.invitarDe({ socios: [] }, laura({ nequi: '300 555 6677' })).ganado.nequi, '6677');
    assert.equal(P.invitarDe({ socios: [] }, laura({ nequi: '@laura.llave' })).ganado.nequi, '2233');
    assert.equal(P.invitarDe({ socios: [] }, laura({ telefono: '12345' })).ganado.nequi, null);
    assert.equal(P.nequiParaInvitarDe(laura({ nequi: '+57 300 555 6677' })), '3005556677');
  });

  test('ya era cliente, o sin la casilla: no sale su nombre', () => {
    const db = { socios: [laura(), invitada('C3', 3, 'Marta Díaz', deLaura({ eraCliente: true })),
      invitada('C4', 4, 'Carlos Peña', deLaura({ verNombre: 'si' }))], prestamos: [] };
    assert.deepEqual(P.invitarDe(db, db.socios[0]).gente, []);
  });

  test('con muchísimos, salen 60 con nombre: el resto lo cuenta «N más»', () => {
    const db = { socios: [laura()], prestamos: [] };
    for (let i = 0; i < 70; i++) db.socios.push(invitada('X' + i, 100 + i, 'Persona' + String.fromCharCode(97 + (i % 26)) + ' Uno', deLaura({ en: '2026-12-' + String(10 + (i % 18)).padStart(2, '0') })));
    assert.equal(P.invitarDe(db, db.socios[0]).gente.length, 60);
  });

  test('el primer nombre, como se le dice a alguien', () => {
    [['MARTA LUCÍA PÉREZ', 'Marta'], ['M. Fernanda Ruiz', 'Fernanda'], ['ÁNGELA', 'Ángela'], ['josé-maría', 'José'],
      ['ñusta q', 'Ñusta'], ['  ', ''], ['x y', ''], [null, ''], ['Maximilianomartinez', 'Maximilianomartinez'.slice(0, 20)]]
      .forEach(([e, s]) => assert.equal(P.primerNombreDe(e), s, String(e)));
  });

  test('una cartera rota no lo tumba: el paquete no lanza nunca', () => {
    const raros = [null, undefined, {}, { socios: 'x' }, { socios: [null, 7, 'a', { id: 'C3', invitacion: { de: 'C1', verNombre: true } }] },
      { socios: [laura(), invitada('C3', 3, 'Marta', deLaura())], prestamos: [{ socioId: 'C3', pagado: true, fechaPagado: 'ayer' }] }];
    raros.forEach((db, k) => {
      const r = P.invitarDe(db, laura());
      assert.ok(Array.isArray(r.gente) && Array.isArray(r.ganado.por_pagar) && Array.isArray(r.ganado.pagado), 'caso ' + k);
    });
    assert.doesNotThrow(() => P.invitarDe({ socios: [] }, null));
  });

  test('lo que se puede decir que falta: todo menos las fotos y el mapa', () => {
    const ids = M.DATOS_KYC.map(d => d.id);
    assert.deepEqual(P.FALTA_QUE_SE_DICE.slice().sort(),
      ids.filter(id => !/^foto_/.test(id) && id !== 'ubicacion').sort());
    const db = { socios: [laura(), invitada('C3', 3, 'Marta', deLaura(), sin('cedulaFrenteFoto', 'cedulaReversoFoto', 'selfieFoto', 'ubicacion'))], prestamos: [] };
    assert.deepEqual(P.invitarDe(db, db.socios[0]).gente, [{ nombre: 'Marta' }], 'dijo que le faltan las fotos');
  });
});
