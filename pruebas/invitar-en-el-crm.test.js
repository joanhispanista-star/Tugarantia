/* ============================================================================
 * 🎟 INVITACIONES EN EL CRM DE JOAN — 25 de noviembre de 2026
 *
 *   node --test pruebas/invitar-en-el-crm.test.js
 *
 * Joan (24-nov): «quiero que para invitar pueda yo ver en el admin quien invitó
 * a quien». Lo que aquí se vigila:
 *
 *   · la tabla dice en qué va cada persona con las reglas de siempre (el puente),
 *     y lo que se le paga a quien invita (27-nov; antes era un descuento) lo
 *     decide PUENTE.pagoPorInvitado, la misma regla que arma su app: SOLO si esa
 *     persona pagó completo y a tiempo su primer crédito y autorizó que se supiera;
 *   · «💸 Pagos a quien invita» junta por día de pago y por persona, con su
 *     Nequi; «Ya le pagué» solo anota (la plata la manda Joan);
 *   · la casilla del nombre llega de la base después de la lista, sin frenarla;
 *   · sin ese permiso tampoco suman los $5.000 de garantía: la garantía misma
 *     contaría que pagó;
 *   · a quien ya era cliente su código no le cuenta, y nadie se invita a sí mismo;
 *   · los $50.000 de cupo se prenden con la cédula y la cara, o los prende Joan;
 *   · lo que Joan puso en «Referido por» manda siempre;
 *   · el celular solo mira (con su sesión, nunca con la clave) y el equipo no ve
 *     nada;
 *   · ningún texto de afuera llega a un onclick, ni a una fórmula del Excel;
 *   · si la base todavía no tiene esto, se dice qué falta y no se insiste.
 * La base va aparte: pruebas/invitar-con-codigo-postgres.test.js.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { TECNICO } = require('./textos-de-pantalla.js');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');
const SITIO = require('./sitio-publico.js');

const RAIZ = path.join(__dirname, '..');
const LEER = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const X = require('../panel/invitaciones-crm.js');
const I = require('../app/invitar.js');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const G = require('../app/gente.js');
const NUBE = require('../panel/nube.js');

const plano = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const copia = x => JSON.parse(JSON.stringify(x));
const COP = n => '$' + Number(n || 0).toLocaleString('es-CO');

/* ------------------------------------------------------- la cartera de mostrador */
const socio = (id, numero, nombre, telefono, extra) => Object.assign({ id, numero, nombre, telefono, gestiones: [] }, extra || {});
let _n = 0;
/* Con la forma de los de verdad: `cobroRegistrado` es un cobro de este sistema
   (el puente no le migra la fecha) y la garantía sale de `gananciaPago`. */
const credito = (socioId, extra) => Object.assign({ id: 'P' + (++_n), numero: _n, socioId, capital: 80000, costoPct: 20,
  fechaDesembolso: '2026-12-12', cicloActual: '2026-12-30', prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false }, extra || {});
const pagado = (socioId, fecha, extra) => credito(socioId, Object.assign({ pagado: true, fechaPagado: fecha, cicloPago: '2026-12-30',
  gananciaPago: 16000, cobroRegistrado: true }, extra || {}));
const invitado = (celular, codigo, extra) => Object.assign({ celular, codigo, en: '2026-12-10T15:00:00Z', autoriza: false, autoriza_en: null,
  autoriza_version: null, ya_era_cliente: false, cuenta_de: null, corregido_en: null, nombre: null, registro: null, registro_en: null, registro_estado: null }, extra || {});
const CODIGOS = [
  { codigo: 'LAURA-7K2M', socio: 'CL-0001', activo: true, por: 'app', creado_en: '2026-12-09T12:00:00Z' },
  { codigo: 'PEDRO-4H6T', socio: 'CL-0002', activo: true, por: 'joan', creado_en: '2026-12-09T13:00:00Z' },
  { codigo: 'AMIGO-2B3C', socio: 'CL-0099', activo: false, por: 'app', creado_en: '2026-12-09T14:00:00Z' }
];
const datos = (invitados, extra) => Object.assign({ ok: true, ahora: '2026-12-20T15:00:00Z', codigos: copia(CODIGOS), invitados, solos: 4 }, extra || {});
const laura = extra => socio('C1', 1, 'Laura Gómez', '310 111 2233', extra);
const pedro = extra => socio('C2', 2, 'Pedro Ruiz', '3102223344', extra);
const O = extra => Object.assign({ motor: M, puente: P, hoy: () => '2026-12-20', diasMora: p => (p.atrasado || 0),
  fotoQueFalta: v => !v || v === 'sin', celularDeRegistro: s => (s.huellaRegistro ? String(s.telefono).replace(/\D/g, '').slice(-10) : ''),
  faltaCedula: id => (id === 71 ? 'frente' : '') }, extra || {});
const una = (db, d, o) => { const l = X.filas(db, d, o || O()); assert.equal(l.length, 1); return l[0]; };
const enlazada = (cel, extra) => Object.assign({ celular: cel, codigo: 'LAURA-7K2M', de: 'C1', deCod: 'CL-0001', en: '2026-12-10', autoriza: true,
  verNombre: false, eraCliente: false, activa: true, activaPor: 'fotos', activadaEn: '2026-12-11', pago: null }, extra || {});
const PAGO = { valor: 5000, dia: '2027-01-04', en: '2027-01-04' };

describe('el código y el enlace: los mismos de la app', () => {
  test('la forma, el nombre y la dirección salen iguales que en app/invitar.js', () => {
    ['LAURA-7K2M', 'MARIAJOSE-0Z9X', 'AMIGO-2B3C', 'JO-7K2M'].forEach(c => {
      assert.ok(X.esCodigo(c), c);
      assert.equal(X.enlace(c), I.enlace(c), c);
      assert.equal(X.nombreDelCodigo(c), I.nombreDelCodigo(c), c);
      assert.equal(I.normalizar(c), c);
    });
    ['laura-7k2m', 'LAURA7K2M', 'LAURA-7K2I', 'LAURA-7K2O', 'L-7K2M', "LAURA-7K2M');alert(1)//", '', null, undefined, 7].forEach(c => {
      assert.equal(X.esCodigo(c), false, String(c));
      assert.equal(X.enlace(c), '');
    });
  });
  test('un día de acá no se corre a la víspera, y otro año lo dice', () => {
    assert.equal(X.dia('2026-12-01'), '2026-12-01');
    assert.equal(X.corta('2026-12-01', '2026-12-20'), '1 dic');
    assert.equal(X.corta('2026-12-01', '2027-01-04'), '1 dic 2026');
    assert.equal(X.corta('nada'), ''); assert.equal(X.dia(null), '');
  });
});

describe('en qué va cada persona', () => {
  const base = () => ({ socios: [laura(), pedro()], prestamos: [] });

  test('sin ficha todavía: sin terminar, por revisar, sin cédula, no aprobado, atendido', () => {
    const caso = (extra, clave, texto) => {
      const f = una(base(), datos([invitado('3101110003', 'LAURA-7K2M', extra)]));
      assert.equal(f.estado.clave, clave); assert.equal(f.estado.texto, texto);
      assert.equal(f.pago.clave, 'aun_no'); assert.equal(f.invita.nombre, 'Laura Gómez');
    };
    caso({}, 'sin_registro', 'Sin terminar su registro');
    caso({ registro: 70, registro_en: '2026-12-11T10:00:00Z', registro_estado: 'nuevo' }, 'por_revisar', 'Por revisar');
    caso({ registro: 71, registro_en: '2026-12-11T10:00:00Z', registro_estado: 'nuevo' }, 'sin_cedula', 'Sin cédula todavía');
    caso({ registro: 70, registro_estado: 'descartado' }, 'no_aprobado', 'No aprobado');
    caso({ registro: 70, registro_estado: 'atendido' }, 'atendido', 'Atendido, sin ficha aquí');
  });

  test('con ficha: sin crédito, con crédito, atrasado, pagó a tiempo, tarde y cerró con pérdida', () => {
    const caso = (p, clave, texto) => {
      const db = base();
      db.socios.push(socio('C3', 3, 'Marta Díaz', '3101110001', { referidoPor: 'C1', invitacion: enlazada('3101110001') }));
      if (p) db.prestamos.push(p);
      const f = una(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]));
      assert.equal(f.estado.clave, clave, texto); assert.equal(f.estado.texto, texto);
      return f;
    };
    caso(null, 'ficha', 'Con ficha, sin crédito');
    caso(credito('C3'), 'con_credito', 'Con crédito');
    caso(credito('C3', { atrasado: 3 }), 'en_mora', 'Con crédito, atrasado');
    caso(pagado('C3', '2026-12-30'), 'a_tiempo', 'Pagó a tiempo');
    caso(pagado('C3', '2026-12-31'), 'tarde', 'Pagó tarde');
  });

  test('el que cuenta es su PRIMER crédito, no el que le convenga', () => {
    const db = base();
    db.socios.push(socio('C3', 3, 'Marta Díaz', '3101110001', { referidoPor: 'C1', invitacion: enlazada('3101110001') }));
    db.prestamos.push(pagado('C3', '2027-02-14', { fechaDesembolso: '2027-02-01', cicloPago: '2027-02-15', capital: 300000 }));
    db.prestamos.push(pagado('C3', '2027-01-20', { fechaDesembolso: '2026-12-12', cicloPago: '2026-12-30' }));
    const f = una(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]));
    assert.equal(f.estado.clave, 'tarde'); assert.equal(f.pago.clave, 'no_toca');
  });

  test('un cierre con pérdida de capital no es «pagó a tiempo» aunque fuera en fecha', () => {
    const db = base();
    db.socios.push(socio('C3', 3, 'Marta Díaz', '3101110001', { referidoPor: 'C1', invitacion: enlazada('3101110001') }));
    /* Una pérdida de verdad, con la forma que lee el puente: pagó el día de su ciclo,
       pero sin ganancia y con el capital perdido. Antes se fingía con un puente de
       mentira; pagoPorInvitado no lo vería, porque la regla vive adentro del puente
       (la misma para la app y para el CRM), y así debe ser. */
    const p = pagado('C3', '2026-12-30', { gananciaPago: 0, montoRecibido: 0, capitalPerdido: 80000 });
    db.prestamos.push(p);
    assert.equal(P.cerroConPerdida(p), true, 'control: para el puente es una pérdida');
    const f = una(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]));
    assert.equal(f.estado.clave, 'perdida'); assert.equal(f.estado.texto, 'Cerró con pérdida');
    assert.equal(f.pago.clave, 'no_toca'); assert.equal(f.pago.porque, 'Su primer crédito se cerró con pérdida.');
  });

  test('ya era cliente: lo dice la base, o un crédito de antes de usar el código', () => {
    const ficha = socio('C3', 3, 'Rosa', '3101110005');
    const inv = e => invitado('3101110005', 'LAURA-7K2M', e);
    const db = { socios: [laura(), ficha], prestamos: [credito('C3', { fechaDesembolso: '2026-12-09' })] };
    assert.equal(X.eraCliente(db, ficha, inv({})), true);
    assert.equal(X.eraCliente({ socios: [], prestamos: [] }, ficha, inv({ ya_era_cliente: true })), true);
    /* Entra hoy y le prestan hoy: es nuevo. */
    assert.equal(X.eraCliente({ socios: [], prestamos: [credito('C3', { fechaDesembolso: '2026-12-10' })] }, ficha, inv({})), false);
    /* Joan anotó el código a mano días después de prestarle: manda su registro. */
    const tarde = inv({ en: '2026-12-18T15:00:00Z', corregido_en: '2026-12-18T15:00:00Z', registro_en: '2026-12-10T15:00:00Z' });
    assert.equal(X.eraCliente({ socios: [], prestamos: [credito('C3', { fechaDesembolso: '2026-12-12' })] }, ficha, tarde), false);
    const f = una(db, datos([inv({})]));
    assert.equal(f.estado.texto, 'Ya era cliente'); assert.equal(f.pago.clave, 'no_toca'); assert.match(f.pago.porque, /Ya era cliente/);
  });

  test('cada persona con su ficha: su invitación, su cuenta, su registro y por último el teléfono', () => {
    const cel = '3101110001', inv = invitado(cel, 'LAURA-7K2M', { registro: 70 });
    const db = l => ({ socios: l, prestamos: [] });
    const viejo = socio('T', 9, 'Dueño de antes del número', '310 111 0001');
    assert.equal(X.fichaDeInvitado(db([viejo]), inv, O()).por, 'telefono');
    const reg = socio('R', 8, 'La del registro', '310 111 0001', { huellaRegistro: {} });
    assert.deepEqual(Object.values(X.fichaDeInvitado(db([viejo, reg]), inv, O())).map(x => x.id || x), ['R', 'registro']);
    const cuenta = socio('Q', 7, 'La de la cuenta', '3000000000', { cuentaJunta: { celular: '+57 310 111 0001' } });
    assert.equal(X.fichaDeInvitado(db([viejo, reg, cuenta]), inv, O()).ficha.id, 'Q');
    const porJuntar = socio('J', 6, 'Por juntar', '3000000001', { cuentaPorJuntar: { registro_id: 70 } });
    assert.equal(X.fichaDeInvitado(db([viejo, reg, porJuntar]), inv, O()).ficha.id, 'J');
    const suya = socio('S', 5, 'La enlazada', '3000000002', { invitacion: { celular: cel } });
    assert.equal(X.fichaDeInvitado(db([viejo, reg, cuenta, porJuntar, suya]), inv, O()).ficha.id, 'S');
    assert.equal(X.fichaDeInvitado(db([viejo]), invitado('123', 'LAURA-7K2M'), O()), null);
    /* Una ficha sin número (CL-0000) no es de nadie: no puede ser quien invita. */
    const sinNumero = { socios: [socio('Z', 0, 'Sin número', '1')], prestamos: [] };
    assert.equal(X.quienInvita(sinNumero, { codigos: [{ codigo: 'LAURA-7K2M', socio: 'CL-0000' }] }, 'LAURA-7K2M', O()).ficha, null);
    /* Ni puede tener código: el de CL-0000 lo mostrarían todas las que no tienen número. */
    assert.equal(X.codigoDeLaFicha({ codigos: [{ codigo: 'LAURA-7K2M', socio: 'CL-0000' }] }, sinNumero.socios[0], O()), null);
    assert.equal(X.codigoDeLaFicha({ codigos: [{ codigo: 'LAURA-7K2M', socio: 'CL-0001' }] }, laura(), O()).codigo, 'LAURA-7K2M');
  });

  test('los grupos: primero el código con la invitación más nueva, y adentro la más nueva', () => {
    const d = datos([
      invitado('3100000001', 'PEDRO-4H6T', { en: '2026-12-15T10:00:00Z' }),
      invitado('3100000002', 'LAURA-7K2M', { en: '2026-12-11T10:00:00Z' }),
      invitado('3100000003', 'LAURA-7K2M', { en: '2026-12-16T10:00:00Z' })
    ]);
    assert.deepEqual(X.filas(base(), d, O()).map(f => f.celular), ['3100000003', '3100000002', '3100000001']);
  });

  test('un código que no es de esta cartera: se ve, y no hay a quién pagarle', () => {
    const db = base();
    db.socios.push(socio('C3', 3, 'Marta', '3101110001'));
    db.prestamos.push(pagado('C3', '2026-12-30'));
    const f = una(db, datos([invitado('3101110001', 'AMIGO-2B3C', { autoriza: true })]));
    assert.equal(f.invita.ficha, null); assert.equal(f.invita.cod, 'CL-0099'); assert.equal(f.invita.nombre, '');
    assert.equal(f.pago.clave, 'no_toca'); assert.match(f.pago.porque, /no es de una ficha/);
  });

  test('las marcas: cuenta vieja, corregido a mano, su propio código, y cuando Joan puso a otro', () => {
    const txt = f => f.marcas.map(m => m.texto).join(' | ');
    assert.match(txt(una(base(), datos([invitado('3101110003', 'LAURA-7K2M', { cuenta_de: '2026-12-01T10:00:00Z' })]))), /Su cuenta ya tenía 9 días/);
    assert.equal(txt(una(base(), datos([invitado('3101110003', 'LAURA-7K2M', { cuenta_de: '2026-12-09T10:00:00Z' })]))), '', 'un día de diferencia no es una cuenta vieja');
    assert.match(txt(una(base(), datos([invitado('3101110003', 'LAURA-7K2M', { corregido_en: '2026-12-12T10:00:00Z' })]))), /Corregido a mano/);
    const propio = una(base(), datos([invitado('3101112233', 'LAURA-7K2M', { autoriza: true })]));
    assert.match(txt(propio), /Es su propio código/); assert.equal(propio.pago.clave, 'no_toca'); assert.match(propio.pago.porque, /propio código/);
    const conFicha = ref => {
      const db = base();
      db.socios.push(socio('C3', 3, 'Marta Díaz', '3101110001', { referidoPor: ref, invitacion: enlazada('3101110001') }));
      db.prestamos.push(pagado('C3', '2026-12-30'));
      return una(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]));
    };
    assert.match(txt(conFicha('C2')), /En su ficha pusiste a Pedro Ruiz/);
    assert.match(txt(conFicha(null)), /En su ficha pusiste que llegó solo/);
    ['C2', null].forEach(r => { const c = conFicha(r).pago; assert.equal(c.clave, 'no_toca'); assert.match(c.porque, /pusiste a otra persona/); });
    assert.equal(conFicha('C1').pago.clave, 'por_pagar');
  });
});

describe('el pago a quien invitó: la regla del puente', () => {
  const con = (p, inv, ficha) => {
    const db = { socios: [laura(), socio('C3', 3, 'Marta Díaz', '3101110001', Object.assign({ referidoPor: 'C1', invitacion: enlazada('3101110001') }, ficha || {}))], prestamos: [] };
    if (p) db.prestamos.push(p);
    return una(db, datos([invitado('3101110001', 'LAURA-7K2M', Object.assign({ autoriza: true }, inv || {}))])).pago;
  };
  test('5.000 con un primer crédito menor de 100.000, y 10.000 desde ahí; nunca más; el primer lunes hábil del mes siguiente', () => {
    assert.deepEqual(con(pagado('C3', '2026-12-30', { capital: 99999 })), { clave: 'por_pagar', valor: 5000, dia: '2027-01-04' });
    assert.deepEqual(con(pagado('C3', '2026-12-30', { capital: 100000 })), { clave: 'por_pagar', valor: 10000, dia: '2027-01-04' });
    assert.deepEqual(con(pagado('C3', '2026-12-30', { capital: 900000 })), { clave: 'por_pagar', valor: 10000, dia: '2027-01-04' });
  });
  test('sin permiso no sale, y dice por qué; sin pagar, tarde, abierto o con prórroga, tampoco', () => {
    assert.equal(con(pagado('C3', '2026-12-30'), { autoriza: false }).clave, 'no_autorizo');
    assert.match(con(pagado('C3', '2026-12-30'), { autoriza: false }).porque, /No autorizó/);
    assert.equal(con(pagado('C3', '2026-12-30'), { autoriza: 'true' }).clave, 'no_autorizo', 'un «true» en letras no es un permiso');
    assert.equal(con(credito('C3')).clave, 'aun_no');
    assert.equal(con(null).clave, 'aun_no');
    assert.equal(con(pagado('C3', '2026-12-31')).clave, 'no_toca');
    const prorroga = con(pagado('C3', '2026-12-30', { cicloPago: '2027-01-04', prorrogas: [{ fecha: '2026-12-20', dias: 15 }] }));
    assert.equal(prorroga.clave, 'no_toca'); assert.match(prorroga.porque, /prórroga o plan de pagos/);
  });
  test('manda lo último que dijo la base, para los dos lados; y si coinciden, es lo mismo que dice el puente', () => {
    /* La ficha (enlazada) dice que sí autorizó; la base, que lo retiró hace un minuto. */
    assert.equal(con(pagado('C3', '2026-12-30'), { autoriza: false }).clave, 'no_autorizo');
    /* Y al revés: la ficha todavía dice que no; la base, que sí. */
    assert.equal(con(pagado('C3', '2026-12-30'), {}, { invitacion: enlazada('3101110001', { autoriza: false }) }).clave, 'por_pagar');
    const db = { socios: [laura(), socio('C3', 3, 'Marta Díaz', '3101110001', { referidoPor: 'C1', invitacion: enlazada('3101110001') })], prestamos: [pagado('C3', '2026-12-30')] };
    assert.deepEqual(una(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })])).pago, P.pagoPorInvitado(db, db.socios[1]));
  });
  test('ya pagado: «Pagado» con lo que se mandó, aunque después cambie la regla o el permiso', () => {
    const c = con(pagado('C3', '2026-12-30'), { autoriza: false }, { invitacion: enlazada('3101110001', { pago: PAGO }) });
    assert.deepEqual(c, { clave: 'pagado', valor: 5000, dia: '2027-01-04', en: '2027-01-04' });
  });
  test('el número del menú sale de la cartera y coincide con la tabla', () => {
    const fichas = [
      socio('C3', 3, 'A', '3101110001', { referidoPor: 'C1', invitacion: enlazada('3101110001') }),
      socio('C4', 4, 'B', '3101110002', { referidoPor: 'C1', invitacion: enlazada('3101110002', { autoriza: false }) }),
      socio('C5', 5, 'C', '3101110003', { referidoPor: 'C1', invitacion: enlazada('3101110003', { pago: PAGO }) }),
      socio('C6', 6, 'D', '3101110004', { referidoPor: 'C2', invitacion: enlazada('3101110004') }),
      socio('C7', 7, 'E', '3101110005', { referidoPor: 'C1', invitacion: enlazada('3101110005') }),
      socio('C8', 8, 'F', '3101110006', { referidoPor: 'C1', invitacion: enlazada('3101110006') })
    ];
    const db = { socios: [laura(), pedro()].concat(fichas), prestamos: ['C3', 'C4', 'C5', 'C6', 'C7'].map(i => pagado(i, '2026-12-30')).concat([credito('C8')]) };
    db.prestamos.filter(p => p.socioId === 'C7')[0].fechaPagado = '2026-12-31';
    const d = datos(fichas.map(s => invitado(s.telefono, 'LAURA-7K2M', { autoriza: s.invitacion.autoriza })));
    const fs_ = X.filas(db, d, O());
    assert.deepEqual(fs_.map(f => f.ficha.id + ':' + f.pago.clave).sort(), ['C3:por_pagar', 'C4:no_autorizo', 'C5:pagado', 'C6:no_toca', 'C7:no_toca', 'C8:aun_no']);
    assert.equal(X.porPagarEnLaCartera(db, O()), 1);
    assert.equal(X.porPagarEnLaCartera(db, O(), d), 1, 'con lo que dice la base, lo mismo');
    assert.equal(X.resumen(fs_).porPagar, 1);
    const r = X.resumen(fs_);
    assert.deepEqual([r.entraron, r.codigos, r.conCredito, r.aTiempo, r.valorPorPagar, r.pagados, r.valorPagado], [6, 1, 1, 4, 5000, 1, 5000]);
    /* Si quien invitó ya no está en la cartera, no hay a quién pagarle. */
    assert.equal(X.porPagarEnLaCartera({ socios: fichas, prestamos: db.prestamos }, O()), 0);
  });
  test('más de cinco en una semana con un código: se avisa; corregidos y viejos no cuentan', () => {
    const l = n => Array.from({ length: n }, (_, i) => invitado('31011100' + (10 + i), 'LAURA-7K2M', { en: '2026-12-18T10:00:00Z' }));
    assert.deepEqual(X.codigosConAfan(datos(l(5)), '2026-12-20T15:00:00Z'), []);
    assert.deepEqual(X.codigosConAfan(datos(l(6)), '2026-12-20T15:00:00Z'), [{ codigo: 'LAURA-7K2M', n: 6 }]);
    assert.deepEqual(X.codigosConAfan(datos(l(6)), '2026-12-30T15:00:00Z'), [], 'los de hace doce días siguen asustando');
    const mano = l(6); mano[0].corregido_en = '2026-12-19T10:00:00Z';
    assert.deepEqual(X.codigosConAfan(datos(mano), '2026-12-20T15:00:00Z'), []);
  });
});

describe('💸 Pagos a quien invita: por día de pago y por persona', () => {
  const ficha = (id, n, nombre, cel, extra) => socio(id, n, nombre, cel, Object.assign({ referidoPor: 'C1', invitacion: enlazada(cel) }, extra || {}));
  test('se juntan por quien invitó y por el lunes, con su Nequi; quien no autorizó se dice y no suma', () => {
    const db = { socios: [laura(), pedro(),
      ficha('C3', 3, 'Marta Díaz', '3101110001'),
      ficha('C4', 4, 'Nubia Castro', '3101110002'),
      ficha('C5', 5, 'Juliana Mora', '3101110003', { referidoPor: 'C2', invitacion: enlazada('3101110003', { codigo: 'PEDRO-4H6T', de: 'C2', deCod: 'CL-0002', autoriza: false }) }),
      ficha('C6', 6, 'Andrés Peña', '3101110004')],
    prestamos: [pagado('C3', '2026-12-18', { capital: 100000, cicloPago: '2026-12-18' }), pagado('C4', '2026-12-15', { capital: 100000, cicloPago: '2026-12-15' }),
      pagado('C5', '2026-12-20', { cicloPago: '2026-12-20' }),
      pagado('C6', '2027-01-10', { fechaDesembolso: '2026-12-28', cicloActual: '2027-01-10', cicloPago: '2027-01-10' })] };
    const g = X.gruposDePago(db, null, O());
    assert.deepEqual(g.map(x => [x.dia, x.total]), [['2027-01-04', 20000], ['2027-02-01', 5000]]);
    const [deLaura, dePedro] = g[0].anfitriones;
    assert.deepEqual([deLaura.ficha.id, deLaura.nequi, deLaura.total], ['C1', '3101112233', 20000]);
    assert.deepEqual(deLaura.filas.map(f => [f.ficha.id, f.pago.valor, f.credito.fechaPagado]), [['C3', 10000, '2026-12-18'], ['C4', 10000, '2026-12-15']]);
    assert.deepEqual([dePedro.ficha.id, dePedro.total, dePedro.filas.length], ['C2', 0, 0]);
    assert.deepEqual(dePedro.callados.map(f => f.ficha.id), ['C5']);
    assert.deepEqual(g[1].anfitriones.map(a => [a.ficha.id, a.total]), [['C1', 5000]]);
    /* El Nequi de su ficha va primero; si no es un celular, el celular. */
    db.socios[0].nequi = '300 555 6677';
    assert.equal(X.gruposDePago(db, null, O())[0].anfitriones[0].nequi, '3005556677');
    db.socios[0].nequi = '12'; db.socios[0].telefono = '';
    assert.equal(X.gruposDePago(db, null, O())[0].anfitriones[0].nequi, '');
  });
  test('manda la base: lo retirado sale ya, y con otro código en la base, a nadie hasta conciliar', () => {
    const db = { socios: [laura(), ficha('C3', 3, 'Marta Díaz', '3101110001')], prestamos: [pagado('C3', '2026-12-18', { cicloPago: '2026-12-18' })] };
    assert.equal(X.gruposDePago(db, null, O()).length, 1);
    assert.equal(X.gruposDePago(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: false })]), O()).length, 0);
    assert.equal(X.gruposDePago(db, datos([invitado('3101110001', 'PEDRO-4H6T', { autoriza: true })]), O()).length, 0);
    assert.equal(X.gruposDePago(db, datos([]), O()).length, 1, 'lo que la base ya no trae: manda la ficha');
    /* Lo ya pagado no vuelve a la lista, y un pago de otro día no la cambia. */
    db.socios[1].invitacion.pago = PAGO;
    assert.deepEqual(X.gruposDePago(db, null, O()), []);
  });
  test('los días: «lunes 4 de enero», «lun 4-ene», y lo que se paga es lo del mes anterior', () => {
    assert.equal(X.diaLargo('2027-01-04'), 'lunes 4 de enero');
    assert.equal(X.diaCorto('2027-01-04'), 'lun 4-ene');
    assert.equal(X.diaCorto('2027-02-01'), 'lun 1-feb');
    assert.deepEqual([X.mesAntes('2027-01-04'), X.mesAntes('2027-02-01')], ['diciembre', 'enero']);
    assert.equal(X.diaLargo('nada'), ''); assert.equal(X.diaCorto(null), '');
  });
});

describe('enlazar con la ficha', () => {
  const FOTOS = { cedulaFrenteFoto: 'reg:a', cedulaReversoFoto: 'reg:b', selfieFoto: 'reg:c' };
  const nueva = extra => socio('C3', 3, 'Marta Díaz', '3101110001', extra);
  const enlaza = (s, inv, o, l) => {
    const db = { socios: [laura(), pedro(), s].concat(l || []), prestamos: [] };
    const d = datos([inv]);
    return { ok: X.enlazar(db, d, s, inv, o || O()), s, db, d };
  };
  test('queda quién, con qué código, cuándo y si autorizó; y «Referido por» se llena una vez', () => {
    const r = enlaza(nueva(), invitado('3101110001', 'LAURA-7K2M', { autoriza: true }));
    assert.equal(r.ok, true);
    assert.deepEqual(r.s.invitacion, { celular: '3101110001', codigo: 'LAURA-7K2M', de: 'C1', deCod: 'CL-0001', en: '2026-12-10', autoriza: true,
      verNombre: false, eraCliente: false, activa: false, activaPor: null, activadaEn: null, pago: null });
    assert.equal(r.s.referidoPor, 'C1');
    const s2 = nueva({ referidoPor: 'C2' });
    enlaza(s2, invitado('3101110001', 'LAURA-7K2M'));
    assert.equal(s2.referidoPor, 'C2', 'pisó lo que Joan había puesto');
    assert.equal(s2.invitacion.de, 'C1');
    /* Y una segunda vez no hace nada. */
    const antes = JSON.stringify(r.s);
    assert.equal(X.enlazar(r.db, r.d, r.s, invitado('3101110001', 'PEDRO-4H6T'), O()), false);
    assert.equal(JSON.stringify(r.s), antes);
  });
  test('los $50.000 se prenden solos solo con la cédula por los dos lados y la cara', () => {
    const con = extra => enlaza(nueva(extra), invitado('3101110001', 'LAURA-7K2M'), O({ conFotos: true })).s.invitacion;
    assert.deepEqual([con(FOTOS).activa, con(FOTOS).activaPor, con(FOTOS).activadaEn], [true, 'fotos', '2026-12-20']);
    ['cedulaFrenteFoto', 'cedulaReversoFoto', 'selfieFoto'].forEach(k => assert.equal(con(Object.assign({}, FOTOS, { [k]: null })).activa, false, k));
    assert.equal(con(Object.assign({}, FOTOS, { selfieFoto: 'sin' })).activa, false, 'una marca de «no llegó» contó como foto');
    assert.equal(enlaza(nueva(FOTOS), invitado('3101110001', 'LAURA-7K2M')).s.invitacion.activa, false, 'sin pedirlo no se prende');
  });
  test('ya era cliente, su propio código, o un código con otra forma: no se enlaza nada', () => {
    const no = (s, inv, prestamos) => { const db = { socios: [laura(), s], prestamos: prestamos || [] }; assert.equal(X.enlazar(db, datos([inv]), s, inv, O()), false); assert.equal(s.invitacion, undefined); assert.equal(s.referidoPor, undefined); };
    no(nueva(), invitado('3101110001', 'LAURA-7K2M', { ya_era_cliente: true }));
    no(nueva(), invitado('3101110001', 'LAURA-7K2M'), [credito('C3', { fechaDesembolso: '2026-11-01' })]);
    no(nueva(), invitado('3101110001', "LAURA-7K2M');alert(1)//"));
    no(nueva(), invitado('12', 'LAURA-7K2M'));
    const l = laura(), db = { socios: [l], prestamos: [] }, inv = invitado('3101112233', 'LAURA-7K2M');
    assert.equal(X.enlazar(db, datos([inv]), l, inv, O()), false); assert.equal(l.invitacion, undefined);
  });
  test('conciliar: enlaza, y por puro teléfono no prende el cupo', () => {
    const s = nueva(FOTOS), db = { socios: [laura(), s], prestamos: [] }, d = datos([invitado('3101110001', 'LAURA-7K2M')]);
    assert.equal(X.conciliar(db, d, O()), 1);
    assert.equal(s.invitacion.activa, false, 'un número puede haber cambiado de dueño');
    const r = nueva(Object.assign({ huellaRegistro: {} }, FOTOS)), db2 = { socios: [laura(), r], prestamos: [] };
    assert.equal(X.conciliar(db2, d, O()), 1);
    assert.equal(r.invitacion.activa, true);
    assert.equal(X.conciliar(db2, d, O()), 0, 'sin nada nuevo no toca la cartera');
  });
  test('conciliar: el permiso retirado, el código corregido y quien invitó que abrió su ficha después', () => {
    const s = nueva(), db = { socios: [laura(), pedro(), s], prestamos: [] };
    X.conciliar(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]), O());
    assert.equal(s.invitacion.autoriza, true);
    assert.equal(X.conciliar(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: false })]), O()), 1);
    assert.equal(s.invitacion.autoriza, false, 'el permiso retirado sigue valiendo en el CRM');
    X.conciliar(db, datos([invitado('3101110001', 'PEDRO-4H6T')]), O());
    assert.deepEqual([s.invitacion.codigo, s.invitacion.de, s.invitacion.deCod, s.referidoPor], ['PEDRO-4H6T', 'C2', 'CL-0002', 'C2']);
    /* Si Joan escogió a otro en la ficha, corregir el código no se lo quita. */
    s.referidoPor = null; s.referidoPor = 'C9';
    X.conciliar(db, datos([invitado('3101110001', 'LAURA-7K2M')]), O());
    assert.deepEqual([s.invitacion.de, s.referidoPor], ['C1', 'C9']);
    /* Quien invitó todavía no tenía ficha. */
    const t = nueva(), db3 = { socios: [t], prestamos: [] };
    X.conciliar(db3, datos([invitado('3101110001', 'LAURA-7K2M')]), O());
    assert.deepEqual([t.invitacion.de, t.referidoPor], [null, undefined]);
    db3.socios.push(laura());
    assert.equal(X.conciliar(db3, datos([invitado('3101110001', 'LAURA-7K2M')]), O()), 1);
    assert.deepEqual([t.invitacion.de, t.referidoPor], ['C1', 'C1']);
  });
  test('la casilla del nombre: la pone la base, solo si contestó esa parte, y con el mismo código', () => {
    const s = nueva(), db = { socios: [laura(), pedro(), s], prestamos: [] };
    const con = (inv, nombres) => Object.assign(datos([inv]), nombres === undefined ? {} : { nombres });
    X.conciliar(db, con(invitado('3101110001', 'LAURA-7K2M'), [{ celular: '310 111 0001', codigo: 'LAURA-7K2M' }]), O());
    assert.equal(s.invitacion.verNombre, true, 'al enlazar');
    assert.equal(X.conciliar(db, con(invitado('3101110001', 'LAURA-7K2M')), O()), 0, 'sin respuesta de esa parte no se toca');
    assert.equal(s.invitacion.verNombre, true);
    assert.equal(X.conciliar(db, con(invitado('3101110001', 'LAURA-7K2M'), []), O()), 1);
    assert.equal(s.invitacion.verNombre, false, 'lo retiró');
    X.conciliar(db, con(invitado('3101110001', 'LAURA-7K2M'), [{ celular: '3101110001', codigo: 'PEDRO-4H6T' }]), O());
    assert.equal(s.invitacion.verNombre, false, 'un permiso con otro código era para otra persona');
  });
  test('conciliar no borra: lo que la base ya no trae, o lo de otro celular, se queda como está', () => {
    const s = nueva({ invitacion: enlazada('3101110001'), referidoPor: 'C1' }), db = { socios: [laura(), pedro(), s], prestamos: [] };
    const antes = JSON.stringify(s);
    assert.equal(X.conciliar(db, datos([]), O()), 0);
    assert.equal(JSON.stringify(s), antes);
    const cruzada = nueva({ invitacion: enlazada('3109990000'), cuentaJunta: { celular: '3101110001' } });
    assert.equal(X.conciliar({ socios: [laura(), cruzada], prestamos: [] }, datos([invitado('3101110001', 'PEDRO-4H6T')]), O()), 0);
    assert.equal(cruzada.invitacion.codigo, 'LAURA-7K2M');
    [null, {}, { invitados: null }, { invitados: [null, 7, {}] }].forEach(d => assert.equal(X.conciliar(db, d, O()), 0));
  });
  test('viaja a la nube con la ficha y vuelve igual (respaldo, «⬇ Traer» y el celular)', () => {
    const s = nueva({ invitacion: enlazada('3101110001', { pago: PAGO, verNombre: true }), referidoPor: 'C1' });
    const lote = NUBE.armarLote({ socios: [laura(), s], prestamos: [], respaldados: [] }, NUBE.espejoVacio(), {});
    const vuelta = NUBE.aplicarPaquete(null, NUBE.paqueteDeLote(lote)).db;
    const suya = vuelta.socios.filter(x => x.id === 'C3')[0];
    assert.deepEqual(copia(suya.invitacion), copia(s.invitacion));
    assert.equal(suya.referidoPor, 'C1');
    assert.equal(P.cupoPorCodigoDe(suya), 50000);
  });
});

describe('sin permiso, nada que cuente que pagó', () => {
  const db = (autoriza, extra) => ({ socios: [laura(), pedro(), socio('C3', 3, 'Marta Díaz', '3101110001', Object.assign({ referidoPor: 'C1',
    invitacion: enlazada('3101110001', { autoriza }) }, extra || {}))], prestamos: [pagado('C3', '2026-12-30'), pagado('C1', '2026-11-30', { fechaDesembolso: '2026-11-12', cicloActual: '2026-11-30', cicloPago: '2026-11-30', gananciaPago: 60000 })], respaldados: [], config: {} });
  const paquete = d => P.migrarSocio(d, d.socios[0]);

  test('autorizó: 1 pagó y sus 5.000. No autorizó: 0 y nada, en la garantía, el cupo y lo que viaja a su app', () => {
    const si = paquete(db(true)), no = paquete(db(false));
    assert.equal(si.referidos.total, 1); assert.equal(si.referidos.pagaron, 1);
    assert.equal(no.referidos.total, 1, 'cuántos entraron sí lo ve'); assert.equal(no.referidos.pagaron, 0);
    assert.equal(si.garantia.referidos - no.garantia.referidos, M.GARANTIA_POR_REFERIDO);
    assert.equal(no.garantia.referidos, 0);
    assert.deepEqual(no.referidos.lista, []);
    assert.equal(P.cupoDelSocio(db(false), db(false).socios[0], 'hierro').cupo, P.cupoDelSocio(Object.assign(db(false), { prestamos: db(false).prestamos.slice(1) }), db(false).socios[0], 'hierro').cupo,
      'el cupo de quien invitó cambia cuando paga alguien que no autorizó');
    /* Nada de `callado` (ni su `porque`) sale del CRM. */
    assert.doesNotMatch(JSON.stringify(no), /callado|porque|Marta/);
  });
  test('«undefined», null o un texto no son un permiso', () => {
    [undefined, null, 'true', 1].forEach(a => assert.equal(P.referidosDe(db(a), db(a).socios[0])[0].pago, false, String(a)));
  });
  test('lo que Joan puso a mano sigue como siempre, y el código de OTRO no estorba', () => {
    const mano = db(false); delete mano.socios[2].invitacion;
    assert.deepEqual(P.referidosDe(mano, mano.socios[0]), [{ nombre: 'Marta Díaz', pago: true }]);
    const otro = db(false, { referidoPor: 'C2' });   // entró con el de Laura, Joan dijo que la trajo Pedro
    assert.deepEqual(P.referidosDe(otro, otro.socios[1]), [{ nombre: 'Marta Díaz', pago: true }]);
  });
  test('en el CRM sí se sabe: `callado`, y «Tu gente» explica por qué no suma', () => {
    const d = db(false);
    assert.deepEqual(P.referidosDe(d, d.socios[0]), [{ nombre: 'Marta Díaz', pago: false, callado: true, porque: 'permiso' }]);
    d.prestamos.shift();
    assert.deepEqual(P.referidosDe(d, d.socios[0]), [{ nombre: 'Marta Díaz', pago: false }], 'sin pagar no hay nada que callar');
    const g = G.tuGente(db(false), { hoy: '2026-12-31' }).padrinos[0];
    assert.equal(g.creditos_pagados, 1); assert.equal(g.garantia_acreditada, 0);
    assert.deepEqual(g.alertas, ['Una persona que entró con su código ya pagó y no autorizó que se sepa: no le suma garantía.']);
    assert.deepEqual(G.tuGente(db(true), { hoy: '2026-12-31' }).padrinos[0].alertas, []);
  });
});

describe('con el código, los 5.000 de garantía piden lo mismo que el pago en plata (27-nov)', () => {
  /* Joan, el 27-nov, «Sí, lo mismo». La casilla dice «Autorizo que Laura sepa cuando
     pague a tiempo mi primer crédito». Si los 5.000 subieran también con un pago
     tarde, Laura vería subir su garantía sin que le llegara el pago en plata, y por
     la diferencia sabría lo que la casilla no autoriza: que Marta pagó, pero tarde. */
  const db = (creditos, inv, ficha) => ({ socios: [laura(), pedro(), socio('C3', 3, 'Marta Díaz', '3101110001', Object.assign({ referidoPor: 'C1',
    invitacion: enlazada('3101110001', inv || {}) }, ficha || {}))],
    prestamos: copia(creditos).concat([pagado('C1', '2026-11-30', { fechaDesembolso: '2026-11-12', cicloActual: '2026-11-30', cicloPago: '2026-11-30', gananciaPago: 60000 })]),
    respaldados: [], config: {} });
  const DESPUES = { fechaDesembolso: '2027-01-02', cicloActual: '2027-01-15', cicloPago: '2027-01-15' };
  const A_TIEMPO = pagado('C3', '2026-12-30'), TARDE = pagado('C3', '2026-12-31');
  const PRORROGA = pagado('C3', '2026-12-30', { cicloPago: '2027-01-04', prorrogas: [{ fecha: '2026-12-20', dias: 15 }] });
  const SEGUNDO = pagado('C3', '2027-01-14', DESPUES);
  const ella = d => P.referidosDe(d, d.socios[0]);

  test('el primero completo y a tiempo, y con permiso: suma sus 5.000, y le toca el pago en plata', () => {
    const d = db([A_TIEMPO]);
    assert.deepEqual(ella(d), [{ nombre: 'Marta Díaz', pago: true }]);
    const pk = P.migrarSocio(d, d.socios[0]);
    assert.equal(pk.referidos.pagaron, 1);
    assert.equal(pk.garantia.referidos, M.GARANTIA_POR_REFERIDO);
    assert.equal(P.pagoPorInvitado(d, d.socios[2]).clave, 'por_pagar');
  });
  test('pagó tarde: no suma, y a la app de Laura le llega lo mismo que si Marta no hubiera pagado', () => {
    const tarde = db([TARDE]), nada = db([credito('C3')]);
    assert.deepEqual(ella(tarde), [{ nombre: 'Marta Díaz', pago: false, callado: true, porque: 'a_tiempo' }]);
    const a = P.migrarSocio(tarde, tarde.socios[0]), b = P.migrarSocio(nada, nada.socios[0]);
    assert.equal(a.referidos.pagaron, 0); assert.equal(a.garantia.referidos, 0);
    assert.deepEqual(a.referidos, b.referidos);
    assert.deepEqual(a.garantia, b.garantia);
    assert.deepEqual(a.invitar, b.invitar);
    assert.equal(P.cupoDelSocio(tarde, tarde.socios[0], 'hierro').cupo, P.cupoDelSocio(nada, nada.socios[0], 'hierro').cupo);
    assert.doesNotMatch(JSON.stringify(a), /callado|porque|Marta/);
    assert.equal(P.pagoPorInvitado(tarde, tarde.socios[2]).clave, 'no_toca');
  });
  test('con prórroga tampoco: no fue a tiempo, como en el nivel y en el pago', () => {
    assert.deepEqual(ella(db([PRORROGA])), [{ nombre: 'Marta Díaz', pago: false, callado: true, porque: 'a_tiempo' }]);
  });
  test('cuenta el PRIMERO: tarde el primero y a tiempo el segundo, no suma; abierto el primero y pagado otro, todavía no', () => {
    assert.deepEqual(ella(db([TARDE, SEGUNDO])), [{ nombre: 'Marta Díaz', pago: false, callado: true, porque: 'a_tiempo' }]);
    assert.deepEqual(ella(db([credito('C3'), SEGUNDO])), [{ nombre: 'Marta Díaz', pago: false, callado: true, porque: 'aun_no' }]);
    assert.deepEqual(ella(db([A_TIEMPO, pagado('C3', '2027-01-20', DESPUES)])), [{ nombre: 'Marta Díaz', pago: true }],
      'un segundo crédito tarde no le quita lo que ya ganó con el primero');
  });
  test('sin permiso, aunque haya pagado a tiempo, sigue sin sumar (25-nov)', () => {
    assert.deepEqual(ella(db([A_TIEMPO], { autoriza: false })), [{ nombre: 'Marta Díaz', pago: false, callado: true, porque: 'permiso' }]);
  });
  test('lo que Joan puso a mano sigue con la regla del 6-ago: pagar tarde también suma', () => {
    const d = db([TARDE]); delete d.socios[2].invitacion;
    assert.deepEqual(ella(d), [{ nombre: 'Marta Díaz', pago: true }]);
    assert.equal(P.migrarSocio(d, d.socios[0]).garantia.referidos, M.GARANTIA_POR_REFERIDO);
    const otro = db([TARDE], {}, { referidoPor: 'C2' });   // entró con el de Laura, Joan dijo que la trajo Pedro
    assert.deepEqual(P.referidosDe(otro, otro.socios[1]), [{ nombre: 'Marta Díaz', pago: true }]);
  });
  test('con el código suma justo cuando le toca el pago en plata, en todos los casos', () => {
    const casos = {
      'sin crédito': [], 'abierto': [credito('C3')], 'a tiempo': [A_TIEMPO],
      'a tiempo, menor de 100.000': [pagado('C3', '2026-12-30', { capital: 99999 })],
      'tarde': [TARDE], 'con prórroga': [PRORROGA],
      'el primero tarde, el segundo a tiempo': [TARDE, SEGUNDO], 'el primero abierto, otro pagado': [credito('C3'), SEGUNDO]
    };
    Object.keys(casos).forEach(k => [true, false].forEach(autoriza => {
      const d = db(casos[k], { autoriza });
      assert.equal(ella(d)[0].pago, P.pagoPorInvitado(d, d.socios[2]).clave === 'por_pagar', k + (autoriza ? '' : ', sin permiso'));
    }));
  });
  test('«Tu gente» le dice a Joan cuál de las tres le faltó', () => {
    const alertas = d => G.tuGente(d, { hoy: '2027-01-20' }).padrinos[0].alertas;
    assert.deepEqual(alertas(db([TARDE])), ['Una persona que entró con su código pagó, pero no completo y a tiempo su primer crédito: no le suma garantía.']);
    assert.deepEqual(alertas(db([credito('C3'), SEGUNDO])), ['Una persona que entró con su código pagó otro crédito, pero no el primero: todavía no le suma garantía.']);
    assert.deepEqual(alertas(db([A_TIEMPO])), []);
    const dos = db([TARDE]);
    dos.socios.push(socio('C4', 4, 'Ana Ruiz', '3101110002', { referidoPor: 'C1', invitacion: enlazada('3101110002') }));
    dos.prestamos.push(pagado('C4', '2026-12-31'));
    assert.deepEqual(alertas(dos), ['2 personas que entraron con su código pagaron, pero no completo y a tiempo su primer crédito: no le suman garantía.']);
  });
  test('la pantalla de reglas («Y crece trayendo gente», del motor) dice las dos: a mano y con el código', () => {
    const t = M.reglasResumen().referidos.texto;
    assert.match(t, /desde que esa persona pague su crédito/);
    assert.match(t, /Si entró con tu código, te suma desde que pague completo y a tiempo su primer crédito y autorice que lo sepas\./);
  });
});

describe('el Excel', () => {
  test('una celda que una hoja de cálculo tomaría por fórmula, o con comillas y ;', () => {
    ['=HYPERLINK("http://malo")', '+573101110001', '-1', '@SUM(A1)', '\tx', '\rx'].forEach(t => {
      const c = X.celda(t);
      assert.equal(c.slice(0, 2), '"\'', t);
    });
    assert.equal(X.celda('Ana "la ñera"; 2'), '"Ana ""la ñera""; 2"');
    assert.equal(X.celda(null), '""'); assert.equal(X.celda(0), '"0"');
  });
  test('todas las columnas en su sitio, con la marca de acentos', () => {
    const db = { socios: [laura(), socio('C3', 3, '=CMD()', '3101110001', { referidoPor: 'C1', invitacion: enlazada('3101110001') })], prestamos: [pagado('C3', '2026-12-30')] };
    const t = X.csv(X.filas(db, datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true, registro_en: '2026-12-11T15:00:00Z', registro: 70 })]), O()));
    assert.equal(t.charCodeAt(0), 0xFEFF);
    const l = t.slice(1).split('\r\n').map(x => x.split(';'));
    assert.equal(l.length, 2); assert.equal(l[0].length, l[1].length);
    const v = k => l[1][l[0].indexOf('"' + k + '"')];
    assert.deepEqual(['Invito', 'Codigo', 'Invitado', 'Celular', 'Uso el codigo', 'Registro', 'Estado', 'Primer credito', 'Autorizo que se sepa',
      'Autorizo que vea su nombre', 'Cupo por codigo', 'Pago a quien invito', 'Valor', 'Dia de pago', 'Pagado el'].map(v),
    ['"Laura Gómez"', '"LAURA-7K2M"', '"\'=CMD()"', '"3101110001"', '"2026-12-10"', '"2026-12-11"', '"Pagó a tiempo"', '"80000"', '"si"',
      '"no"', '"activo"', '"Por pagar"', '"5000"', '"2027-01-04"', '""']);
  });
});

/* ==========================================================================
 * EN LA PÁGINA DE VERDAD (crm.html en el banco)
 * ========================================================================*/
function joan(resp, opc) {
  const o = Object.assign({ ahora: '2026-12-20T10:00:00' }, opc || {});
  const p = abrirPanel(o);
  if (!o.sinNube) p.almacen.joan_socios_sb = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave', clave: 'clave-larga-de-prueba' });
  p.ctx._resp = resp || {};
  p.ctx._llamadas = []; p.ctx._avisos = []; p.ctx._preguntas = [];
  p.ev(`rpc = function (fn, args) {
    _llamadas.push({ fn: fn, args: JSON.parse(JSON.stringify(args || {})) });
    var r = _resp[fn]; if (typeof r === 'function') r = r(args);
    if (r && r.falla) return Promise.reject(r.falla);
    return Promise.resolve(r === undefined ? null : JSON.parse(JSON.stringify(r)));
  };
  confirm = function (m) { _preguntas.push(String(m)); return true; };
  alert = function (m) { _avisos.push(String(m)); };`);
  /* El cuadro del banco no sabe si está abierto: sin esto, estoyOcupado() diría
     que siempre, y el CRM no pondría al día ninguna ficha. */
  p.elems.modal.classList.contains = () => !!p.ctx._cuadro;
  p.ctx._cuadro = false;
  return p;
}
const llamadas = (p, fn) => p.ctx._llamadas.filter(x => !fn || x.fn === fn);
/* El reloj del banco está quieto: así pasan los minutos. */
const pasan = (p, minutos) => p.ev('(function () { var a = Date.now() + ' + (minutos * 60000) + '; Date.now = function () { return a; }; })()');
const html = (p, id) => (p.elems[id] ? p.elems[id].innerHTML : '');
const libro = p => JSON.parse(p.almacen.joan_socios_v1);
const suya = (p, id) => libro(p).socios.filter(s => s.id === id)[0];
const FICHA_M = extra => socio('C3', 3, 'Marta Díaz', '3101110001', Object.assign({ huellaRegistro: { v: 1 } }, extra || {}));
const CARTERA = (fichas, prestamos) => ({ socios: [laura(), pedro()].concat(fichas || []), prestamos: prestamos || [], respaldados: [] });

describe('la pestaña', () => {
  test('abre, pregunta UNA vez con la clave, y pinta quién invitó a quién', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true, registro: 70, registro_en: '2026-12-11T15:00:00Z' }),
      invitado('3101110003', 'LAURA-7K2M', { nombre: 'Sonia', registro: 72, registro_estado: 'nuevo', registro_en: '2026-12-12T15:00:00Z' })]), listar_registros: [] });
    p.cargarCartera(CARTERA([FICHA_M()], [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' })]));
    p.ev("irA('invitaciones')");
    await asentar(20);
    assert.deepEqual(llamadas(p, 'invitaciones_joan').map(x => x.args), [{ p_clave: 'clave-larga-de-prueba' }]);
    const t = plano(html(p, 'tblInvitaciones'));
    assert.match(t, /Invitó Invitado Registro Estado Pago a quien invitó/);
    assert.match(t, /Laura Gómez LAURA-7K2M · 2 invitados/);
    assert.match(t, /Marta Díaz 310 111 0001 · cupo sin activar 11 dic Pagó a tiempo Por pagar \$5\.000 el lun 4-ene/);
    assert.match(t, /Sonia 310 111 0003 12 dic Por revisar —/);
    /* En el celular la raya no gasta un renglón (la hoja esconde .inv-nada). */
    assert.deepEqual(html(p, 'tblInvitaciones').match(/<td data-e="Pago"[^>]*>/g),
      ['<td data-e="Pago">', '<td data-e="Pago" class="inv-nada">'], 'a Laura se le paga por Marta; por Sonia, una raya');
    assert.match(html(p, 'tblInvitaciones'), /<div class="inv-sub"><span class="mono">LAURA-7K2M<\/span><span class="inv-cuantos"> · 2 invitados<\/span><\/div>/);
    assert.match(plano(html(p, 'invKpis')), /Entraron con código 2 con 1 código Con crédito 0 .*Pagaron a tiempo 1 .*💸 Por pagar el lun 4-ene \$5\.000 a 1 persona · \$2\.142 de envío/);
    assert.match(html(p, 'invPie') || '', /Llegaron solos: 4 · Código corregido a mano: 0/);
    /* Arriba, lo que Joan manda el lunes (el boceto 4). */
    const pg = plano(html(p, 'invPagos'));
    assert.match(pg, /^💸 Pagos a quien invita · diciembre Se pagan el lunes 4 de enero, a su Nequi Quién invitó Su Nequi Por quién Le pagas Envío por TumiPay /);
    assert.match(pg, /Laura Gómez LAURA-7K2M · CL-0001 310 111 2233 Marta Díaz · \$5\.000 pagó a tiempo su primer crédito de \$80\.000, el 19-dic \$5\.000 \$2\.142 Ya le pagué/);
    assert.match(pg, /Diciembre: \$5\.000 a 1 persona, más \$2\.142 de envío si lo mandas por TumiPay\. Lo mandas tú y aquí marcas «Ya le pagué»: solo entonces su app dice que ya se lo pagamos\.$/);
    const regla = plano(html(p, 'invRegla'));
    assert.match(regla, /Solo tú ves esta tabla/); assert.match(regla, /su primer nombre, lo que le falta y si pagó, solo de quien lo autorizó/);
    assert.match(regla, /\$5\.000, o \$10\.000 si ese crédito fue de \$100\.000 o más/);
    assert.match(regla, /completo y a tiempo su primer crédito \(sin prórroga ni plan de pagos\)/);
    assert.match(regla, /Una sola vez por persona, el primer lunes hábil del mes siguiente, a su Nequi/);
    assert.match(regla, /y lo puedes corregir\./); assert.match(regla, /y aquí marcas «Ya le pagué»\.$/);
    const c = plano(html(p, 'tblCodigosInv'));
    assert.match(c, /Laura Gómez CL-0001 LAURA-7K2M 2 📋 Enlace Pausar/);
    assert.match(c, /CL-0099 AMIGO-2B3C En pausa 0 📋 Enlace Encender/);
    assert.equal(html(p, 'invAvisos'), '');
  });

  test('al llegar la lista pone al día las fichas (y guarda), y el menú dice por cuántos falta pagar', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]), listar_registros: [] });
    p.cargarCartera(CARTERA([FICHA_M()], [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' })]));
    p.ev("irA('invitaciones')");
    await asentar(20);
    assert.equal(suya(p, 'C3').referidoPor, 'C1');
    assert.equal(suya(p, 'C3').invitacion.codigo, 'LAURA-7K2M');
    assert.equal(p.ev('invCRM().porPagar()'), 1);
    assert.match(String(p.elems.navInvitaciones.innerHTML || p.elems.navInvitaciones.textContent), /1/);
    assert.match(p.elems.navInvitaciones.title, /^1 persona\(s\) invitada\(s\) por las que falta pagarle a quien invitó$/);
  });

  test('con un cuadro abierto no toca la cartera: se guardaría encima lo que el cuadro pintó antes', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M')]), listar_registros: [] });
    p.cargarCartera(CARTERA([FICHA_M()]));
    p.ctx._cuadro = true;
    p.ev('InvitacionesCRM.traer(true)');
    await asentar(20);
    assert.equal(suya(p, 'C3').invitacion, undefined);
    assert.match(plano(html(p, 'tblInvitaciones')), /Marta Díaz/, 'la tabla sí se pinta');
  });

  test('no vuelve a preguntar cada vez: una por minuto, y ↻ cuando Joan quiere', async () => {
    const p = joan({ invitaciones_joan: datos([]), listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ev('InvitacionesCRM.traer(false)'); await asentar(10);
    p.ev('InvitacionesCRM.traer(false)'); await asentar(10);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 1);
    p.ev('InvitacionesCRM.traer(true)'); await asentar(10);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 2);
    assert.match(plano(html(p, 'tblInvitaciones')), /Todavía nadie ha entrado con un código/);
  });

  test('la base todavía no lo tiene: lo dice, no inventa ceros y no insiste sola', async () => {
    const p = joan({ invitaciones_joan: { falla: { estado: 404, motivo: 'La base todavía no tiene la función invitaciones_joan.' } }, listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ev("irA('invitaciones')"); await asentar(20);
    assert.match(plano(html(p, 'invAvisos')), /Tu nube todavía no tiene encendida esta parte\. Pídele a Claude que la encienda\./);
    assert.equal(html(p, 'invKpis'), ''); assert.match(plano(html(p, 'tblInvitaciones')), /Sin datos todavía/);
    p.ev('traerInvitaciones()'); await asentar(10);
    pasan(p, 10);
    p.ev('traerInvitaciones()'); await asentar(10);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 1, 'insistió contra una función que no existe');
    p.ev('InvitacionesCRM.traer(true)'); await asentar(10);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 2);
    assert.doesNotMatch(plano(html(p, 'invAvisos')), require('./textos-de-pantalla').TECNICO);
  });

  test('se fue la señal la primera vez: al minuto vuelve a intentar sola, y no antes', async () => {
    let cae = true;
    const p = joan({ invitaciones_joan: () => (cae ? { falla: { motivo: 'No hubo conexión con la nube.' } } : datos([invitado('3101110001', 'LAURA-7K2M')])), listar_registros: [] });
    p.cargarCartera(CARTERA([FICHA_M()]));
    p.ev('traerInvitaciones()'); await asentar(10);
    cae = false;
    p.ev('traerInvitaciones()'); await asentar(10);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 1, 'insistió antes del minuto');
    assert.equal(suya(p, 'C3').invitacion, undefined);
    pasan(p, 2);
    p.ev('traerInvitaciones()'); await asentar(20);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 2, 'se quedó esperando a que Joan abriera la pestaña');
    assert.equal(suya(p, 'C3').invitacion.codigo, 'LAURA-7K2M');
    assert.doesNotMatch(plano(html(p, 'invAvisos')), /No pude preguntarle/);
  });

  test('mientras una pregunta va en camino no sale otra', async () => {
    const p = joan({ listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ctx._sueltas = [];
    p.ev("rpc = function (fn) { _llamadas.push({ fn: fn }); return new Promise(function (si) { _sueltas.push(si); }); }");
    p.ev('traerInvitaciones()'); await asentar(5);
    pasan(p, 5);
    p.ev('traerInvitaciones()'); await asentar(5);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 1);
    p.ctx._sueltas[0](datos([])); await asentar(10);
    assert.match(plano(html(p, 'tblInvitaciones')), /Todavía nadie ha entrado con un código/);
  });

  test('un error lo dice; y si ya había lista, sigue a la vista y dice de qué hora es', async () => {
    let cae = false;
    const p = joan({ invitaciones_joan: () => (cae ? { falla: { sin_red: true } } : datos([invitado('3101110003', 'LAURA-7K2M', { nombre: 'Sonia' })])), listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ev('InvitacionesCRM.traer(true)'); await asentar(10);
    cae = true;
    p.ev('InvitacionesCRM.traer(true)'); await asentar(10);
    assert.match(plano(html(p, 'invAvisos')), /No pude preguntarle a la nube\. No hay señal.*Lo de abajo es de las/);
    assert.match(plano(html(p, 'tblInvitaciones')), /Sonia/);
  });

  test('una respuesta que no es una lista no se toma por «nadie»', async () => {
    const p = joan({ invitaciones_joan: { ok: true }, listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ev('InvitacionesCRM.traer(true)'); await asentar(10);
    assert.match(plano(html(p, 'invAvisos')), /contestó algo que no entiendo/);
    assert.doesNotMatch(plano(html(p, 'tblInvitaciones')), /Todavía nadie/);
  });

  test('sin la nube conectada: lo dice, y no pregunta', async () => {
    const p = joan({}, { sinNube: true });
    p.cargarCartera(CARTERA());
    p.ev("irA('invitaciones')"); await asentar(10);
    assert.match(plano(html(p, 'invAvisos')), /vive en la nube\. Conéctala en Ajustes/);
    assert.deepEqual(llamadas(p, 'invitaciones_joan'), []);
  });

  test('más de cinco en una semana: el aviso, con nombre y código', async () => {
    const p = joan({ invitaciones_joan: datos(Array.from({ length: 6 }, (_, i) => invitado('310111001' + i, 'LAURA-7K2M', { en: '2026-12-18T10:00:00Z' }))), listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ev('InvitacionesCRM.traer(true)'); await asentar(10);
    assert.match(plano(html(p, 'invAvisos')), /LAURA-7K2M \(Laura Gómez\) trajo 6 personas en 7 días\. Míralas una por una/);
  });

  test('si el archivo no llegó, el CRM sigue y la pestaña lo dice', async () => {
    const p = joan({ listar_registros: [] }, { sinInvitaciones: true });
    p.cargarCartera(CARTERA([FICHA_M({ invitacion: enlazada('3101110001') })]));
    p.ev("render(); irA('invitaciones'); verCliente('C3'); editarCliente('C3'); traerInvitaciones()");
    await asentar(10);
    assert.match(html(p, 'invAvisos'), /Esta pestaña no cargó completa\. Recarga la página/);
    assert.doesNotMatch(html(p, 'invAvisos'), TECNICO);
    assert.deepEqual(llamadas(p, 'invitaciones_joan'), []);
  });

  test('el equipo no ve ni pregunta nada', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M')]) });
    p.cargarCartera(CARTERA([FICHA_M()]));
    p.ev("CARTERA_EQUIPO={ok:true,yo:{rol:'asesor'}}");
    p.ev('InvitacionesCRM.traer(true); InvitacionesCRM.abrir(); InvitacionesCRM.pintar(); InvitacionesCRM.excel()');
    await asentar(10);
    assert.deepEqual(llamadas(p), []);
    assert.equal(html(p, 'tblInvitaciones'), '');
    assert.equal(p.ev("invCRM()"), null);
    assert.equal(p.ev("InvitacionesCRM.bloqueFicha(DB.socios[2])"), '');
    assert.equal(p.ev("chipInvitacion({telefono:'3101110001'})"), '');
  });
});

describe('en el celular, que solo mira', () => {
  function celular(resp, cartera) {
    const p = joan(resp);
    p.cargarCartera(cartera || CARTERA([FICHA_M({ cedulaFrenteFoto: 'a', cedulaReversoFoto: 'b', selfieFoto: 'c' })]));
    p.ctx._nube = [];
    p.ctx.NubeTuGarantia = Object.assign({}, p.ctx.NubeTuGarantia, { rpc: (fn, x) => { p.ctx._nube.push({ fn, x }); return Promise.resolve(resp[fn] === undefined ? null : copia(resp[fn])); } });
    p.ctx.CrmRemoto = { activo: () => true, alRepintar() {}, paraCargar: () => null, alGuardar: () => false };
    return p;
  }
  test('pregunta con la SESIÓN, nunca con la clave, y no escribe la cartera', async () => {
    const p = celular({ panel_invitaciones: datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]) });
    const antes = p.ev('JSON.stringify(DB)');
    p.ev("irA('invitaciones')"); await asentar(20);
    /* Y después, la casilla del nombre: también con la sesión. */
    assert.deepEqual(p.ctx._nube.map(x => x.fn), ['panel_invitaciones', 'panel_permisos_de_nombre']);
    assert.deepEqual(copia(p.ctx._nube[0].x), {}); assert.deepEqual(copia(p.ctx._nube[1].x), {});
    assert.deepEqual(llamadas(p, 'invitaciones_joan'), []);
    assert.match(plano(html(p, 'tblInvitaciones')), /Marta Díaz/);
    assert.equal(p.ev('JSON.stringify(DB)'), antes, 'el celular que solo mira cambió la cartera');
    /* Y no promete lo que ahí no se puede: ni corregir ni anotar. */
    const regla = plano(html(p, 'invRegla'));
    assert.match(regla, /y lo marcas en el computador\.$/); assert.doesNotMatch(regla, /lo puedes corregir|aquí marcas/);
    p.ev("InvitacionesCRM.activar('C3'); InvitacionesCRM.quitar('C3'); InvitacionesCRM.yaLePague('C1','2027-01-04'); InvitacionesCRM.deshacerPago('C3'); InvitacionesCRM.crearCodigo('C3');" +
      "InvitacionesCRM.pausar('LAURA-7K2M'); InvitacionesCRM.encender('LAURA-7K2M'); InvitacionesCRM.corregir('3101110001'); InvitacionesCRM.guardarCorreccion('3101110001');" +
      "InvitacionesCRM.quitarPermiso('3101110001'); InvitacionesCRM.quitarNombre('3101110001'); InvitacionesCRM.quitarCodigo('3101110001'); InvitacionesCRM.suprimir('3101110001'); InvitacionesCRM.prellenar({},{telefono:'3101110001'}); InvitacionesCRM.alCrear(DB.socios[2],'3101110001')");
    await asentar(10);
    assert.deepEqual(llamadas(p).filter(x => /invita|codigo|nombre/.test(x.fn)), [], 'un botón del celular llamó a la nube con la clave');
    assert.equal(p.ev('JSON.stringify(DB)'), antes);
  });
  test('«💸 Pagos a quien invita» se ve, sin «Ya le pagué» ni «↺»: eso se marca en el computador', async () => {
    const p = celular({ panel_invitaciones: datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true }), invitado('3101110002', 'LAURA-7K2M', { autoriza: true })]) },
      CARTERA([FICHA_M({ referidoPor: 'C1', invitacion: enlazada('3101110001') }), socio('C4', 4, 'Nubia Castro', '3101110002', { referidoPor: 'C1', invitacion: enlazada('3101110002', { pago: PAGO }) })],
        [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' }), pagado('C4', '2026-12-15', { cicloPago: '2026-12-15' })]));
    p.ev("irA('invitaciones')"); await asentar(20);
    const pg = plano(html(p, 'invPagos'));
    assert.match(pg, /Laura Gómez LAURA-7K2M · CL-0001 310 111 2233 Marta Díaz · \$5\.000/);
    assert.match(pg, /Lo mandas tú y lo marcas en el computador: solo entonces su app dice que ya se lo pagamos\./);
    assert.doesNotMatch(html(p, 'invPagos') + html(p, 'tblInvitaciones'), /yaLePague|deshacerPago/);
    assert.match(plano(html(p, 'tblInvitaciones')), /Nubia Castro .*Pagado 4 ene 2027/);
  });
});

describe('los botones de la tabla', () => {
  async function abierta(extraInv, ficha, prestamos, resp) {
    const p = joan(Object.assign({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M', Object.assign({ autoriza: true }, extraInv || {}))]), listar_registros: [],
      codigos_de_invitar_joan: { ok: true, codigos: [{ socio: 'CL-0003', codigo: 'MARTA-8Q2W' }] }, codigo_de_invitar_apagar_joan: { ok: true }, invitado_corregir_joan: { ok: true } }, resp || {}));
    p.cargarCartera(CARTERA([FICHA_M(ficha)], prestamos || [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' })]));
    p.ev("irA('invitaciones')"); await asentar(20);
    return p;
  }
  test('«Ya le pagué» anota lo de esa persona y ese lunes, y «↺» lo borra; sin mover plata ni tocar un crédito', async () => {
    const p = await abierta();
    const antes = JSON.stringify(libro(p).prestamos);
    p.ev("InvitacionesCRM.yaLePague('C1','2027-01-04')");
    assert.deepEqual(suya(p, 'C3').invitacion.pago, { valor: 5000, dia: '2027-01-04', en: '2026-12-20' });
    assert.match(p.ctx._preguntas[0], /^Anoto que ya le mandaste a Laura Gómez \$5\.000 al Nequi 310 111 2233, por Marta Díaz \(lo del lunes 4 de enero\)\.\n\nEsto NO manda plata: la mandas tú, desde Nequi o TumiPay\./);
    assert.match(plano(html(p, 'tblInvitaciones')), /Pagado 20 dic/);
    assert.equal(html(p, 'invPagos'), '', 'ya no queda nada por pagar');
    assert.equal(p.ev('invCRM().porPagar()'), 0);
    assert.deepEqual(copia(p.ev('migrarSocio(DB.socios[0]).invitar.ganado.pagado')).map(x => [x.valor, x.dia, x.en]), [[5000, '2027-01-04', '2026-12-20']], 'su app no dice que se lo pagamos');
    p.ev("InvitacionesCRM.deshacerPago('C3')");
    assert.match(p.ctx._preguntas[1], /^Se borra la anotación de que le pagaste a Laura Gómez \$5\.000 por Marta Díaz\.\n\nSi de verdad se lo mandaste, eso no se devuelve/);
    assert.equal(suya(p, 'C3').invitacion.pago, null);
    assert.equal(p.ev('invCRM().porPagar()'), 1);
    assert.equal(JSON.stringify(libro(p).prestamos), antes, 'anotar el pago tocó un crédito');
  });
  test('«Ya le pagué» no hace nada si no toca: sin permiso, sin pagar, otro día u otra persona, o si Joan dice que no', async () => {
    for (const [inv, pr] of [[{ autoriza: false }, null], [{}, [credito('C3')]]]) {
      const p = await abierta(inv, null, pr || undefined);
      p.ev("InvitacionesCRM.yaLePague('C1','2027-01-04')");
      assert.equal(suya(p, 'C3').invitacion.pago, null);
      assert.deepEqual(p.ctx._preguntas, []);
      assert.equal(html(p, 'invPagos'), '');
    }
    const p = await abierta();
    p.ev("InvitacionesCRM.yaLePague('C1','2027-02-01'); InvitacionesCRM.yaLePague('C2','2027-01-04'); InvitacionesCRM.yaLePague('C1','4-ene'); InvitacionesCRM.yaLePague(\"C1');alert(1)//\",'2027-01-04')");
    assert.deepEqual(p.ctx._preguntas, []);
    p.ev('confirm = function () { return false; }');
    p.ev("InvitacionesCRM.yaLePague('C1','2027-01-04')");
    assert.equal(suya(p, 'C3').invitacion.pago, null);
  });
  test('sin Nequi ni celular en su ficha: no sale el botón, y si lo tocan lo dice', async () => {
    const p = await abierta();
    p.ev("DB.socios[0].telefono = ''; InvitacionesCRM.pintar()");
    assert.match(plano(html(p, 'invPagos')), /Sin Nequi: ponlo en su ficha/);
    assert.doesNotMatch(html(p, 'invPagos'), /yaLePague/);
    p.ev("InvitacionesCRM.yaLePague('C1','2027-01-04')");
    assert.match(p.ctx._avisos.pop(), /No tiene Nequi ni celular en su ficha/);
    assert.equal(suya(p, 'C3').invitacion.pago, null);
  });
  test('activar y quitar el cupo: lo pregunta, lo guarda y lo que mira el motor cambia', async () => {
    const p = await abierta();
    assert.equal(p.ev('PUENTE.cupoPorCodigoDe(DB.socios[2])'), 0);
    p.ev("InvitacionesCRM.activar('C3')");
    assert.match(p.ctx._preguntas[0], /\$50\.000 de cupo por su código[\s\S]*Es cupo, no plata/);
    assert.deepEqual([suya(p, 'C3').invitacion.activa, suya(p, 'C3').invitacion.activaPor, suya(p, 'C3').invitacion.activadaEn], [true, 'joan', '2026-12-20']);
    assert.equal(p.ev('PUENTE.cupoPorCodigoDe(DB.socios[2])'), 50000);
    p.ev("InvitacionesCRM.quitar('C3')");
    assert.equal(suya(p, 'C3').invitacion.activa, false);
    assert.equal(p.ev('PUENTE.cupoPorCodigoDe(DB.socios[2])'), 0);
  });
  test('crear, pausar y encender un código: con la clave, y vuelve a traer', async () => {
    const p = await abierta();
    p.ev("InvitacionesCRM.crearCodigo('C3')"); await asentar(10);
    assert.deepEqual(llamadas(p, 'codigos_de_invitar_joan')[0].args, { p_clave: 'clave-larga-de-prueba', p_socios: [{ socio: 'CL-0003', nombre: 'Marta Díaz' }] });
    p.ev("InvitacionesCRM.pausar('LAURA-7K2M')"); await asentar(10);
    assert.match(p.ctx._preguntas.join('\n'), /LAURA-7K2M deja de servir/);
    p.ev("InvitacionesCRM.encender('LAURA-7K2M')"); await asentar(10);
    assert.deepEqual(llamadas(p, 'codigo_de_invitar_apagar_joan').map(x => [x.args.p_codigo, x.args.p_activo]), [['LAURA-7K2M', false], ['LAURA-7K2M', true]]);
    assert.equal(llamadas(p, 'invitaciones_joan').length, 4);
    p.ev("InvitacionesCRM.pausar(\"x');alert(1)//\")"); await asentar(5);
    assert.equal(llamadas(p, 'codigo_de_invitar_apagar_joan').length, 2, 'mandó a la nube un código que no tiene forma de código');
  });
  test('corregir: cambia la base y la ficha se pone al día con lo que conteste', async () => {
    const p = await abierta();
    p.ev("InvitacionesCRM.corregir('3101110001')");
    assert.match(p.elems.mTitle.textContent, /Quién invitó a Marta Díaz/);
    assert.match(plano(p.elems.mBody.innerHTML), /Hoy figura con LAURA-7K2M , de Laura Gómez\. .*Si cambias el código, deja de valer lo que autorizó: era para Laura Gómez\./);
    p.elems.invCorCod = Object.assign(p.ctx.document.getElementById('invCorCod'), { value: ' pedro-4h6t ' });
    p.ctx._resp.invitaciones_joan = datos([invitado('3101110001', 'PEDRO-4H6T')]);
    p.ev("InvitacionesCRM.guardarCorreccion('3101110001')"); await asentar(20);
    assert.deepEqual(llamadas(p, 'invitado_corregir_joan')[0].args, { p_clave: 'clave-larga-de-prueba', p_celular: '3101110001', p_codigo: 'pedro-4h6t', p_quitar_permiso: false });
    assert.deepEqual([suya(p, 'C3').invitacion.codigo, suya(p, 'C3').referidoPor, suya(p, 'C3').invitacion.autoriza], ['PEDRO-4H6T', 'C2', false]);
  });
  test('un código que no existe lo dice y no cierra; vacío no borra por accidente', async () => {
    const p = await abierta();
    p.ctx._resp.invitado_corregir_joan = { ok: false, motivo: 'codigo' };
    p.ev("InvitacionesCRM.corregir('3101110001')");
    const campo = p.ctx.document.getElementById('invCorCod');
    campo.value = '';
    p.ev("InvitacionesCRM.guardarCorreccion('3101110001')"); await asentar(5);
    assert.equal(llamadas(p, 'invitado_corregir_joan').length, 0);
    assert.match(p.ctx._avisos.pop(), /Para dejarlo sin código usa «Quitarle el código»/);
    campo.value = 'NADIE-0000';
    p.ev("InvitacionesCRM.guardarCorreccion('3101110001')"); await asentar(10);
    assert.match(p.ctx._avisos.pop(), /Ese código no existe/);
    assert.equal(suya(p, 'C3').invitacion.codigo, 'LAURA-7K2M');
  });
  test('retirar su permiso: la base manda, y con eso se van el pago a quien invitó y los $5.000', async () => {
    const p = await abierta();
    p.ctx._resp.invitaciones_joan = datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: false })]);
    p.ev("InvitacionesCRM.quitarPermiso('3101110001')"); await asentar(20);
    assert.match(p.ctx._preguntas[0], /A quien lo invitó no se le paga por esta persona \(lo que ya le pagaste queda anotado\), ni le suman los \$5\.000 de garantía/);
    assert.deepEqual(llamadas(p, 'invitado_corregir_joan')[0].args, { p_clave: 'clave-larga-de-prueba', p_celular: '3101110001', p_codigo: 'LAURA-7K2M', p_quitar_permiso: true });
    assert.equal(suya(p, 'C3').invitacion.autoriza, false);
    assert.match(plano(html(p, 'tblInvitaciones')), /No autorizó/);
    assert.equal(p.ev('migrarSocio(DB.socios[0]).referidos.pagaron'), 0);
    assert.equal(html(p, 'invPagos'), '');
  });
  test('quitar que vea su nombre: la base lo apaga, la ficha también, y la app de quien invitó ya no lo lleva', async () => {
    const SI = { ok: true, nombres: [{ celular: '3101110001', codigo: 'LAURA-7K2M', en: '2026-12-10T15:00:00Z', version: 'invitar-2026-11-30' }] };
    const p = await abierta(null, null, null, { permisos_de_nombre_joan: SI, quitar_permiso_de_nombre_joan: { ok: true, quitado: true } });
    assert.equal(suya(p, 'C3').invitacion.verNombre, true, 'la base dijo que sí');
    assert.deepEqual(copia(p.ev('migrarSocio(DB.socios[0]).invitar.gente')).map(g => g.nombre), ['Marta']);
    p.ev("verCliente('C3')"); await asentar(5);
    assert.match(plano(p.elems.mBody.innerHTML), /¿Que Laura sepa que ya pagó\? Sí, lo autorizó ¿Que Laura vea su primer nombre y qué le falta\? Sí, lo autorizó Quitar Pago a quien invitó Por pagar \$5\.000 el lunes 4 de enero, a su Nequi/);
    p.ctx._resp.permisos_de_nombre_joan = { ok: true, nombres: [] };
    p.ev("InvitacionesCRM.quitarNombre('3101110001')"); await asentar(20);
    assert.match(p.ctx._preguntas.pop(), /^Retiras el permiso que dio para que Laura Gómez vea su primer nombre y qué le falta\./);
    assert.deepEqual(llamadas(p, 'quitar_permiso_de_nombre_joan').map(x => x.args), [{ p_clave: 'clave-larga-de-prueba', p_celular: '3101110001' }]);
    assert.equal(suya(p, 'C3').invitacion.verNombre, false);
    assert.deepEqual(copia(p.ev('migrarSocio(DB.socios[0]).invitar.gente')), []);
    /* Sin la base nueva lo dice, y no toca la ficha. */
    const q = await abierta(null, null, null, { permisos_de_nombre_joan: SI, quitar_permiso_de_nombre_joan: { falla: { estado: 404 } } });
    q.ev("InvitacionesCRM.quitarNombre('3101110001')"); await asentar(20);
    assert.match(q.ctx._avisos.pop(), /Tu nube todavía no tiene encendida esta parte/);
    assert.equal(suya(q, 'C3').invitacion.verNombre, true);
  });
  test('quitarle el código: se va de la base y de la ficha; «Referido por» solo si era por ese código', async () => {
    const p = await abierta();
    p.ctx._resp.invitaciones_joan = datos([]);
    p.ev("InvitacionesCRM.quitarCodigo('3101110001')"); await asentar(20);
    assert.deepEqual(llamadas(p, 'invitado_corregir_joan')[0].args, { p_clave: 'clave-larga-de-prueba', p_celular: '3101110001', p_codigo: '', p_quitar_permiso: false });
    assert.equal(suya(p, 'C3').invitacion, undefined); assert.equal(suya(p, 'C3').referidoPor, null);
    const q = await abierta(null, { referidoPor: 'C2' });
    q.ctx._resp.invitaciones_joan = datos([]);
    q.ev("InvitacionesCRM.quitarCodigo('3101110001')"); await asentar(20);
    assert.equal(suya(q, 'C3').invitacion, undefined); assert.equal(suya(q, 'C3').referidoPor, 'C2');
  });
  test('quitarle el código y que se caiga la señal: la lista vieja no se lo devuelve', async () => {
    const p = await abierta();
    p.ctx._resp.invitaciones_joan = { falla: { sin_red: true } };
    p.ev("InvitacionesCRM.quitarCodigo('3101110001')"); await asentar(20);
    p.ev('InvitacionesCRM.abrir()'); await asentar(20);
    assert.equal(suya(p, 'C3').invitacion, undefined);
    assert.doesNotMatch(plano(html(p, 'tblInvitaciones')), /Marta Díaz/);
  });
  test('si la nube no aceptó, en la ficha no cambia nada', async () => {
    const p = await abierta();
    p.ctx._resp.invitado_corregir_joan = { falla: { sin_red: true } };
    p.ev("InvitacionesCRM.quitarCodigo('3101110001')"); await asentar(20);
    assert.equal(suya(p, 'C3').invitacion.codigo, 'LAURA-7K2M');
    assert.match(p.ctx._avisos.pop(), /No quedó: No hay señal/);
  });
  test('«📋 Enlace» dice «Copiado» solo si se copió', async () => {
    const p = await abierta();
    const b = { textContent: '📋 Enlace' };
    p.ctx._b = b; p.ctx._copiado = '';
    p.ctx.navigator.clipboard.writeText = t => { p.ctx._copiado = t; return Promise.resolve(); };
    p.ev("InvitacionesCRM.copiarEnlace('LAURA-7K2M', _b)"); await asentar(5);
    assert.equal(p.ctx._copiado, 'https://tugarantia.net/play/?i=LAURA-7K2M'); assert.equal(b.textContent, '✓ Copiado');
    const c = { textContent: '📋 Enlace' }; p.ctx._c = c;
    p.ctx.navigator.clipboard.writeText = () => Promise.reject(new Error('no'));
    p.ev("InvitacionesCRM.copiarEnlace('LAURA-7K2M', _c)"); await asentar(5);
    assert.equal(c.textContent, '📋 Enlace');
  });
  test('el Excel baja con la fecha, y sin lista lo dice en vez de bajar uno vacío', async () => {
    const p = await abierta();
    p.ev('InvitacionesCRM.excel()');
    assert.equal(p.ctx._clics.pop().nombre, 'invitaciones-2026-12-20.csv');
    const q = joan({ listar_registros: [] }); q.cargarCartera(CARTERA());
    q.ev('InvitacionesCRM.excel()');
    assert.match(q.ctx._avisos.pop(), /Todavía no he traído la lista/);
    assert.equal((q.ctx._clics || []).length, 0);
  });
});

/* Ley 1581: quien pide que lo borren se lleva también con qué código entró y el
   permiso que dio. Va con los extractos y la historia laboral, y se dice en el «Listo». */
describe('🚫 Borrar a alguien que lo pidió', () => {
  const MARTA = '3101110001';
  async function pedida(resp, invitados, ficha) {
    const p = joan(Object.assign({ invitaciones_joan: datos(invitados || [invitado(MARTA, 'LAURA-7K2M', { autoriza: true })]), listar_registros: [],
      invitado_corregir_joan: { ok: true, quitado: true }, equipo_suprimir: { ok: true, es_cliente: false, del_equipo: 0, de_joan: 1, copias_pendientes: 0 },
      pension_borrar: { ok: true, archivos: 0, autorizaciones: 0 }, extracto_borrar: { ok: true, archivos: 0, autorizaciones: 0 }, equipo_agregados: {} }, resp || {}));
    p.cargarCartera(CARTERA([FICHA_M(ficha)], [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' })]));
    p.ev("irA('invitaciones')"); await asentar(20);
    return p;
  }
  async function borrar(p, cel) {
    p.ev('suprimirDesdeBases()');
    p.ctx._cuadroDeBorrar = plano(p.elems.mBody.innerHTML);
    p.ev("document.getElementById('supCel').value = " + JSON.stringify(cel) + "; document.getElementById('supComo').value = 'por el chat de la app el 19-dic';");
    p.ev('confirmarSuprimir()'); await asentar(60);
    const l = p.ctx._avisos.filter(a => /^Listo|^Es cliente/.test(a));
    assert.equal(l.length, 1, 'el «Listo» salió ' + l.length + ' veces');
    return l[0];
  }

  test('se va de la base y de la lista, en su ficha se apaga el permiso, y el «Listo» lo dice', async () => {
    const p = await pedida();
    assert.equal(p.ev('migrarSocio(DB.socios[0]).referidos.pagaron'), 1, 'control: con su permiso, Laura sabe que pagó');
    p.ctx._resp.invitaciones_joan = { falla: { sin_red: true } };   // y la pregunta que sigue se cae
    const listo = await borrar(p, '310 111 0001');
    assert.match(p.ctx._cuadroDeBorrar, /en cualquier ficha con ese celular\. Y con qué código de invitación llegó, con los permisos que dio\./);
    assert.deepEqual(llamadas(p).map(x => x.fn).filter(f => /suprimir|corregir/.test(f)), ['equipo_suprimir', 'invitado_corregir_joan']);
    assert.deepEqual(llamadas(p, 'invitado_corregir_joan')[0].args, { p_clave: 'clave-larga-de-prueba', p_celular: MARTA, p_codigo: '', p_quitar_permiso: false });
    assert.match(listo, /También borré con qué código llegó\.\n\nEn su ficha retiré los permisos que dio a quien lo invitó\./);
    /* Lo demás de la ficha se queda con su historial; y la lista vieja no se lo devuelve. */
    p.ev('InvitacionesCRM.abrir()'); await asentar(20);
    const i = suya(p, 'C3').invitacion;
    assert.equal(i.autoriza, false); assert.equal(i.codigo, 'LAURA-7K2M'); assert.equal(suya(p, 'C3').referidoPor, 'C1');
    assert.equal(p.ev('migrarSocio(DB.socios[0]).referidos.pagaron'), 0);
    assert.equal(p.ev('invCRM().porPagar()'), 0);
    assert.doesNotMatch(plano(html(p, 'tblInvitaciones')), /Marta Díaz/);
  });
  test('también se apaga lo de su nombre; lo que ya se le pagó a quien invitó se queda anotado, sin su nombre', async () => {
    const p = await pedida(null, null, { referidoPor: 'C1', invitacion: enlazada(MARTA, { verNombre: true, pago: PAGO }) });
    assert.deepEqual(copia(p.ev('migrarSocio(DB.socios[0]).invitar')).ganado.pagado.map(x => x.nombre), ['Marta'], 'control: antes se ve su nombre');
    p.ctx._resp.invitaciones_joan = datos([]);   // como la base de verdad: su fila ya no está
    await borrar(p, MARTA);
    const i = suya(p, 'C3').invitacion;
    assert.deepEqual([i.autoriza, i.verNombre], [false, false]);
    assert.deepEqual(i.pago, PAGO, 'es plata que salió: la contabilidad de Joan la necesita');
    const inv = copia(p.ev('migrarSocio(DB.socios[0]).invitar'));
    assert.deepEqual(inv.gente, []);
    assert.deepEqual(inv.ganado.pagado, [{ nombre: null, valor: 5000, dia: '2027-01-04', en: '2027-01-04' }]);
  });
  test('si su cuenta ya se había borrado (la base no tiene nada), el permiso de la ficha se retira igual', async () => {
    const p = await pedida({ invitado_corregir_joan: { ok: true, quitado: false } });
    p.ctx._resp.invitaciones_joan = datos([]);
    const listo = await borrar(p, MARTA);
    assert.doesNotMatch(listo, /También borré con qué código/);
    assert.match(listo, /En su ficha retiré los permisos/);
    assert.equal(suya(p, 'C3').invitacion.autoriza, false);
  });
  test('no llegó con código, o la base todavía no tiene esto: no se dice nada', async () => {
    for (const r of [{ ok: true, quitado: false }, { falla: { estado: 404 } }, { falla: { motivo: 'Tu base todavía no tiene «invitado_corregir_joan». Vuelve a correr base/supabase.sql.' } }]) {
      const p = await pedida({ invitado_corregir_joan: r }, []);
      assert.doesNotMatch(await borrar(p, MARTA), /código|permiso/, JSON.stringify(r));
    }
  });
  test('si la nube no deja, el «Listo» dice que NO y qué hacer; en la ficha no cambia nada', async () => {
    for (const r of [{ falla: { motivo: 'Supabase respondió 500: nada.' } }, { falla: {} }, { ok: false, motivo: 'celular' }, null]) {
      const p = await pedida({ invitado_corregir_joan: r });
      assert.match(await borrar(p, MARTA), /Con qué código llegó, si llegó con uno, NO se borró \([^)]+[^.]\)\. Vuelve a tocar «🚫 Borrar a alguien que lo pidió» con el mismo celular\./, JSON.stringify(r));
      assert.equal(suya(p, 'C3').invitacion.autoriza, true);
    }
  });
  test('otra pestaña guardó antes: no dice que el permiso quedó retirado', async () => {
    const p = await pedida();
    p.ev('quedoEnDisco = function () { return false; }');
    const listo = await borrar(p, MARTA);
    assert.match(listo, /Los permisos de su ficha NO quedaron retirados: otra pestaña guardó antes\. Recarga\. Vuelve a tocar/);
    assert.doesNotMatch(listo, /En su ficha retiré los permisos/);
  });
  test('a un cliente también; y si tiene su propio código encendido, dice dónde se pausa', async () => {
    const cliente = { equipo_suprimir: { ok: true, es_cliente: true } }, con = [invitado('3101112233', 'PEDRO-4H6T')];
    const p = await pedida(cliente, con);
    assert.match(await borrar(p, '310 111 2233'), /^Es cliente: [\s\S]*También borré con qué código llegó\.\n\nSu código para invitar \(LAURA-7K2M\) sigue sirviendo: si también pidió eso, páusalo en 🎟 Invitaciones\./);
    const q = await pedida(cliente, con);
    q.ev("InvitacionesCRM.datos().codigos[0].activo = false");
    q.ctx._resp.invitaciones_joan = { falla: { sin_red: true } };
    assert.doesNotMatch(await borrar(q, '310 111 2233'), /sigue sirviendo/);
  });
  test('sin el archivo el «Listo» lo dice; el equipo y un número que no es no mandan nada', async () => {
    const p = await pedida();
    p.ev('window.InvitacionesCRM = null');
    assert.match(await borrar(p, MARTA), /Con qué código llegó, si llegó con uno, NO se borró: no cargó la parte de las invitaciones de este CRM\. Recarga y vuelve a tocar/);
    const q = await pedida();
    assert.equal(await q.ev("InvitacionesCRM.suprimir('123')"), '');
    assert.equal(await q.ev('InvitacionesCRM.suprimir()'), '');
    q.ev("CARTERA_EQUIPO={ok:true,yo:{rol:'asesor'}}");
    assert.equal(await q.ev("InvitacionesCRM.suprimir('3101110001')"), '');
    assert.deepEqual(llamadas(q, 'invitado_corregir_joan'), []);
    assert.equal(suya(q, 'C3').invitacion.autoriza, true);
  });
});

describe('en 📥 Registrados y al abrirle la ficha', () => {
  const REG = extra => Object.assign({ id: 70, nombre: 'Marta Díaz', telefono: '310 111 0001', cedula: '3101110001', origen: 'abierto', creado_en: '2026-12-11T14:00:00Z', datos: { documento: '52123456' }, estado: 'nuevo' }, extra || {});
  async function bandeja(inv, fotos, reg) {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M', Object.assign({ autoriza: true, registro: 70, registro_estado: 'nuevo', registro_en: '2026-12-11T14:00:00Z' }, inv || {}))]),
      listar_registros: [REG(reg)], archivos_de_registro: { fotos: fotos || {}, huella: null }, marcar_registro: { ok: true } });
    p.cargarCartera(CARTERA());
    p.ev('traerRegistros()'); await asentar(20);
    return p;
  }
  const TODAS = { cedula_frente: 'data:a', cedula_reverso: 'data:b', selfie: 'data:c' };
  function abrirla(p) {
    /* El banco no lee el HTML del cuadro: se le pone lo que el cuadro traería. */
    p.ctx.document.getElementById('fInvActiva').checked = false;
    p.ev("fichaDesdeRegistro('70')");
  }
  function llenar(p, ref) {
    const v = { fNombre: 'Marta Díaz', fTel: '310 111 0001', fCedula: '52123456', fWaIgual: 'si', fRefPor: ref === undefined ? 'C1' : ref, fCodInv: '' };
    Object.keys(v).forEach(k => { p.ctx.document.getElementById(k).value = v[k]; });
  }
  const nuevaFicha = p => libro(p).socios.filter(s => s.cedula === '52123456')[0];

  test('la marca dice quién la invitó, con el código; y «Ya era cliente» si lo era', async () => {
    const p = await bandeja();
    assert.match(plano(html(p, 'tblRegistros')), /🎟 Invitó Laura Gómez · LAURA-7K2M/);
    const q = await bandeja({ ya_era_cliente: true });
    assert.match(plano(html(q, 'tblRegistros')), /🎟 Invitó Laura Gómez · LAURA-7K2M Ya era cliente/);
    /* Sin la función en la nube la bandeja se ve igual. */
    const r = joan({ invitaciones_joan: { falla: { estado: 404 } }, listar_registros: [REG()] });
    r.cargarCartera(CARTERA()); r.ev('traerRegistros()'); await asentar(20);
    assert.match(plano(html(r, 'tblRegistros')), /Marta Díaz/); assert.doesNotMatch(html(r, 'tblRegistros'), /🎟 Invitó/);
  });

  test('con la cédula y la cara: «Referido por» puesto, la casilla marcada, y al guardar nace con el cupo', async () => {
    const p = await bandeja(null, TODAS);
    abrirla(p);
    assert.match(p.elems.mBody.innerHTML, /<option value="C1" selected>/);
    assert.match(plano(p.elems.mBody.innerHTML), /Entró con el código LAURA-7K2M, de Laura Gómez\. Activarle los \$50\.000 de cupo de su código Es cupo para empezar, no plata/);
    assert.match(plano(p.elems.mBody.innerHTML), /cuando este cliente pague su primer crédito y haya autorizado que se sepa/);
    await asentar(20);
    assert.equal(p.elems.fInvActiva.checked, true);
    assert.match(p.elems.fInvFotos.textContent, /llegaron su cédula y su cara: míralas/);
    llenar(p); p.ev('guardarCliente(null)');
    const s = nuevaFicha(p);
    assert.deepEqual([s.referidoPor, s.invitacion.codigo, s.invitacion.de, s.invitacion.activa, s.invitacion.activaPor, s.invitacion.autoriza], ['C1', 'LAURA-7K2M', 'C1', true, 'fotos', true]);
    assert.equal(s._invitacion, undefined, 'quedó en la ficha lo que era del cuadro');
    assert.equal(P.cupoPorCodigoDe(s), 50000);
  });

  test('sin todas las fotos no se marca sola; y si Joan la marca, queda que fue él', async () => {
    for (const falta of ['cedula_frente', 'cedula_reverso', 'selfie']) {
      const f = Object.assign({}, TODAS); delete f[falta];
      const p = await bandeja(null, f);
      abrirla(p); await asentar(20);
      assert.equal(p.elems.fInvActiva.checked, false, falta);
      assert.match(p.elems.fInvFotos.textContent, /No llegaron todas las fotos/);
      llenar(p); p.ev('guardarCliente(null)');
      assert.equal(nuevaFicha(p).invitacion.activa, false);
    }
    const p = await bandeja(null, {});
    abrirla(p); await asentar(20);
    p.elems.fInvActiva.checked = true; p.ev('InvitacionesCRM.tocoLaCasilla()');
    llenar(p); p.ev('guardarCliente(null)');
    assert.deepEqual([nuevaFicha(p).invitacion.activa, nuevaFicha(p).invitacion.activaPor], [true, 'joan']);
  });

  test('con pasaporte basta la foto del documento y la cara', async () => {
    const p = await bandeja(null, { cedula_frente: 'data:a', selfie: 'data:c' }, { datos: { documento: 'AB123', tipo_doc: 'Pasaporte' } });
    abrirla(p); await asentar(20);
    assert.equal(p.elems.fInvActiva.checked, true);
  });

  test('si las fotos no se pudieron pedir, no se marca ni se dice que no llegaron', async () => {
    const p = await bandeja();
    p.ctx._resp.archivos_de_registro = { falla: { sin_red: true } };
    abrirla(p); await asentar(20);
    assert.equal(p.elems.fInvActiva.checked, false);
    assert.doesNotMatch(String((p.elems.fInvFotos || {}).textContent || ''), /No llegaron/);
  });

  test('lo que Joan toca en la casilla no lo cambian las fotos que llegan después', async () => {
    const p = await bandeja(null, TODAS);
    abrirla(p);
    p.ev('InvitacionesCRM.tocoLaCasilla()');      // la dejó sin marcar, antes de que llegaran
    await asentar(20);
    assert.equal(p.elems.fInvActiva.checked, false);
  });

  test('si Joan pone a otro en «Referido por», manda él; el código queda anotado', async () => {
    const p = await bandeja(null, TODAS);
    abrirla(p); await asentar(20);
    llenar(p, 'C2'); p.ev('guardarCliente(null)');
    assert.deepEqual([nuevaFicha(p).referidoPor, nuevaFicha(p).invitacion.codigo, nuevaFicha(p).invitacion.de], ['C2', 'LAURA-7K2M', 'C1']);
    const q = await bandeja(null, TODAS);
    abrirla(q); await asentar(20);
    llenar(q, ''); q.ev('guardarCliente(null)');
    assert.equal(nuevaFicha(q).referidoPor, null, 'la puso de vuelta después de que Joan la quitó');
  });

  test('ya era cliente: ni casilla, ni «Referido por», ni nada en la ficha', async () => {
    const p = await bandeja({ ya_era_cliente: true }, TODAS);
    abrirla(p); await asentar(20);
    assert.doesNotMatch(p.elems.mBody.innerHTML, /fInvActiva/);
    assert.doesNotMatch(p.elems.mBody.innerHTML, /<option value="C1" selected>/);
    llenar(p, ''); p.ev('guardarCliente(null)');
    assert.equal(nuevaFicha(p).invitacion, undefined);
  });

  test('cerrar ese cuadro y abrir otro no le pega el código de ella a otra persona', async () => {
    const p = await bandeja(null, TODAS);
    abrirla(p); await asentar(20);
    p.ev('cerrarModal()');
    p.ctx.document.getElementById('fInvActiva').checked = true;   // el banco no borra los elementos
    p.ev('editarCliente(null)');
    const v = { fNombre: 'Otro', fTel: '3150000000', fCedula: '999', fWaIgual: 'si', fRefPor: '', fCodInv: '' };
    Object.keys(v).forEach(k => { p.ctx.document.getElementById(k).value = v[k]; });
    p.ev('guardarCliente(null)');
    const otro = libro(p).socios.filter(s => s.nombre === 'Otro')[0];
    assert.equal(otro.invitacion, undefined); assert.equal(otro.referidoPor, null);
  });

  test('una ficha nacida de un toque en 📨 Solicitudes también queda enlazada', async () => {
    const p = await bandeja();
    const s = { id: 'N', numero: 9, nombre: 'Marta', telefono: '3101110001', cedulaFrenteFoto: 'a', cedulaReversoFoto: 'b', selfieFoto: 'c' };
    p.ctx._s = s;
    assert.equal(p.ev("InvitacionesCRM.alCrear(_s,'310 111 0001')"), true);
    assert.deepEqual([s.invitacion.codigo, s.invitacion.activa, s.referidoPor], ['LAURA-7K2M', true, 'C1']);
    const t = { id: 'N2', numero: 10, nombre: 'Otra', telefono: '3150000000' }; p.ctx._t = t;
    assert.equal(p.ev("InvitacionesCRM.alCrear(_t,'3150000000')"), false); assert.equal(t.invitacion, undefined);
    assert.match(LEER('panel/crm.html'), /if\(invCRM\(\)\) invCRM\(\)\.alCrear\(nuevo,telDeSolicitud\(s\)\);/);
  });
});

describe('en la ficha', () => {
  async function ficha(inv, extra, prestamos, id) {
    const p = joan({ invitaciones_joan: datos(inv ? [inv] : []), listar_registros: [], archivos_de_registro: { fotos: {}, huella: null } });
    p.cargarCartera(CARTERA([FICHA_M(extra)], prestamos));
    p.ev('InvitacionesCRM.traer(true)'); await asentar(20);
    p.ev("verCliente('" + (id || 'C3') + "')"); await asentar(10);
    return p;
  }
  test('la persona invitada: con qué código, su cupo y si autorizó', async () => {
    const p = await ficha(invitado('3101110001', 'LAURA-7K2M', { autoriza: true }));
    const t = plano(p.elems.mBody.innerHTML);
    assert.match(t, /🎟 Invitaciones Entró con el código LAURA-7K2M , de Laura Gómez · 10 dic ✎ Corregir/);
    assert.match(t, /Cupo por su código Sin activar Activar \$50\.000/);
    assert.match(t, /¿Que Laura sepa que ya pagó\? Sí, lo autorizó ¿Que Laura vea su primer nombre y qué le falta\? No lo autorizó Pago a quien invitó Todavía no tiene su primer crédito\./);
    /* Después de «Ganancia generada»: antes, ese renglón parecía parte de este bloque. */
    const h = p.elems.mBody.innerHTML;
    assert.ok(h.indexOf('Ganancia generada') > 0 && h.indexOf('Ganancia generada') < h.indexOf('id="fichaInvita"'));
  });
  test('quien invita: su código, cuántos entraron, lo que gana y a qué Nequi', async () => {
    const p = await ficha(invitado('3101110001', 'LAURA-7K2M', { autoriza: true }), null, [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' })], 'C1');
    const t = plano(p.elems.mBody.innerHTML);
    assert.match(t, /Su código para invitar LAURA-7K2M · entró 1 📋 Copiar enlace/);
    assert.match(t, /Lo que gana invitando Por pagarle \$5\.000 por 1 invitado que pagó a tiempo, el lunes 4 de enero/);
    assert.match(t, /Nequi para lo que gana invitando 310 111 2233 · su celular\. Si es otro, cámbialo en «Nequi» al editar la ficha\./);
    /* Ya pagado: lo dice, y el Nequi de su ficha manda sobre su celular. */
    p.ev("DB.socios.filter(function (s) { return s.id === 'C3'; })[0].invitacion.pago = { valor: 5000, dia: '2027-01-04', en: '2027-01-04' }; DB.socios[0].nequi = '3005556677'; verCliente('C1')");
    await asentar(5);
    const u = plano(p.elems.mBody.innerHTML);
    assert.match(u, /Lo que gana invitando ya le pagaste \$5\.000/);
    assert.match(u, /Nequi para lo que gana invitando 300 555 6677 · el de su ficha\./);
  });
  test('sin código propio: «Crear su código»; sin haber entrado con uno: «Anotar uno»', async () => {
    const p = await ficha(null);
    const t = plano(p.elems.mBody.innerHTML);
    assert.match(t, /Entró con un código No Anotar uno/);
    assert.match(t, /Su código para invitar Todavía no tiene Crear su código/);
    const q = await ficha(null, null, [credito('C3')]);
    assert.doesNotMatch(plano(q.elems.mBody.innerHTML), /Anotar uno/, 'con crédito ya no es nuevo');
  });
  test('ya era cliente: lo dice, y no ofrece activar nada', async () => {
    const p = await ficha(invitado('3101110001', 'LAURA-7K2M', { ya_era_cliente: true }));
    const t = plano(p.elems.mBody.innerHTML);
    assert.match(t, /No le cuenta: ya era cliente cuando lo usó/);
    assert.doesNotMatch(t, /Activar \$50\.000/);
  });
  test('sin haber traído la lista, la ficha enlazada igual dice con qué código entró', async () => {
    const p = joan({ invitaciones_joan: { falla: { sin_red: true } } });
    p.cargarCartera(CARTERA([FICHA_M({ invitacion: enlazada('3101110001') })]));
    p.ev("verCliente('C3')"); await asentar(10);
    const t = plano(p.elems.mBody.innerHTML);
    assert.match(t, /Entró con el código LAURA-7K2M , de Laura Gómez/); assert.match(t, /\$50\.000 activo Quitar/);
  });
});

describe('los $50.000 del código en lo que el CRM dice: se suman, sin pasar de $100.000', () => {
  const POCO = { cedula: '52123456', whatsappIgual: true };
  const conCodigo = extra => FICHA_M(Object.assign({}, POCO, { invitacion: enlazada('3101110001') }, extra || {}));
  /* 20.000 de datos + las dos caras de la cédula y la selfie (38.000) = 58.000: el código solo cabe con 42.000. */
  const CERCA = { cedulaFrenteFoto: 'a', cedulaReversoFoto: 'b', selfieFoto: 'c' };
  function abre(f) { const p = joan({}); p.cargarCartera(CARTERA([f])); return p; }
  const suFoto = p => p.ev('fotoSocios()').filter(x => x.s.id === 'C3')[0];
  const todo = p => plano(Object.keys(p.elems).map(k => html(p, k)).join('\n'));
  test('Socios: lo que falta se cuenta con el código encima, y dice cuánto puso', () => {
    const p = abre(conCodigo());
    const f = suFoto(p);
    assert.equal(f.kyc.total, 20000); assert.equal(f.porCodigo, 50000); assert.equal(f.pendiente, 30000);
    assert.equal(f.m.garantia.cupon, 70000, 'tomó el mayor en vez de sumar');
    const sin = suFoto(abre(FICHA_M(POCO)));
    assert.equal(sin.porCodigo, 0); assert.equal(sin.pendiente, 80000); assert.equal(sin.m.garantia.cupon, 20000);
    p.ev('renderSocios()');
    assert.match(plano(html(p, 'kpiSocios')), /Prestada por sus datos y su código/);
    const t = todo(p);
    assert.match(t, /\$70\.000 \$50\.000 de su código/);
    assert.match(t, /\$30\.000 con su código, hasta \$100\.000/);
  });
  test('cerca del techo el código pone menos, y en el techo no hay garantía que pedirle', () => {
    const p = abre(conCodigo(CERCA));
    const f = suFoto(p);
    assert.equal(f.kyc.total, 58000); assert.equal(f.porCodigo, 42000); assert.equal(f.m.garantia.cupon, 100000); assert.equal(f.pendiente, 0);
    p.ev('renderSocios()');
    assert.doesNotMatch(plano(html(p, 'socPerfiles')), /Marta/, 'su código ya la dejó en el máximo: sus datos no le suben nada');
    /* Si es la única a la que le faltan datos, la tabla no dice que todos tienen el perfil completo. */
    p.ev("DB.socios = DB.socios.filter(s => s.id === 'C3'); renderSocios()");
    assert.match(plano(html(p, 'socPerfiles')), /Nadie tiene garantía por completar/);
    assert.doesNotMatch(plano(html(p, 'socPerfiles')), /perfil completo/);
    p.ev("pedirDatos('C3')");
    assert.match((p.ctx._avisos || []).join('\n'), /Marta Díaz ya tiene lo máximo de garantía prestada con su código/);
    const q = joan({}); q.cargarCartera(CARTERA([conCodigo(CERCA)], [credito('C3')]));
    q.ev("mandarHistorial('C3')");
    const h = plano(q.elems.mBody.innerHTML);
    assert.match(h, /· prestada por sus datos y su código \$100\.000 \(\$42\.000 de su código\)/);
    assert.doesNotMatch(h, /Completarlos le sumaría/);
  });
  test('«Pedírselos» suma lo de sus datos y lo del código, y solo promete hasta el techo', () => {
    const p = abre(conCodigo());
    p.ev("pedirDatos('C3')");
    const t = plano(p.elems.mBody.innerHTML);
    assert.match(t, /con tus datos y el código con el que entraste llevas \$70\.000 de garantía, y si nos pasas lo que falta te subimos \$30\.000 más/);
    assert.match(t, /Garantía que tiene \(con su código\) \$70\.000/);
    assert.doesNotMatch(t, /Cédula \(frente\)[^•]*\(\$10\.000\)/, 'lo que vale cada dato suma más de lo que sube');
    const q = abre(FICHA_M(POCO));
    q.ev("pedirDatos('C3')");
    assert.match(plano(q.elems.mBody.innerHTML), /con los datos que ya tienes cargados llevas \$20\.000 de garantía, y si nos pasas lo que falta te subimos \$80\.000 más/);
  });
  test('el historial que se le manda y su ficha de migración dicen de dónde sale', () => {
    const p = joan({}); p.cargarCartera(CARTERA([conCodigo()], [credito('C3')]));
    p.ev("mandarHistorial('C3')");
    const h = plano(p.elems.mBody.innerHTML);
    assert.match(h, /· prestada por sus datos y su código \$70\.000 \(\$50\.000 de su código\)/);
    assert.match(h, /Completarlos le sumaría \$30\.000 más de garantía/);
    p.ev("revisarMigracion('C3')");
    assert.match(plano(p.elems.mBody.innerHTML), /Prestada por sus datos y su código \(20% del perfil y \$50\.000 de su código\) \$70\.000/);
  });
  test('con todos sus datos el código ya no pone nada, y no aparece', () => {
    const p = abre(conCodigo({ email: 'a', ciudad: 'a', direccion: 'a', tipoVivienda: 'a', nequi: '1', telefono2: '2',
      referencia: { nombre: 'a', telefono: '1' }, ubicacion: { lat: 1 }, cedulaFrenteFoto: 'a', cedulaReversoFoto: 'a', selfieFoto: 'a' }));
    const f = suFoto(p);
    assert.equal(f.kyc.total, 100000); assert.equal(f.porCodigo, 0); assert.equal(f.m.garantia.cupon, 100000); assert.equal(f.pendiente, 0);
  });
  test('activar, y su ficha, dicen cuánto le sube de verdad', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]), listar_registros: [] });
    p.cargarCartera(CARTERA([conCodigo(Object.assign({}, CERCA, { invitacion: enlazada('3101110001', { activa: false }) }))]));
    p.ev("irA('invitaciones')"); await asentar(20);
    p.ev("InvitacionesCRM.activar('C3')");
    assert.match(p.ctx._preguntas[0], /Se suma a lo de sus datos, sin pasar de \$100\.000: a esta persona le sube \$42\.000\./);
    p.ev("verCliente('C3')"); await asentar(5);
    assert.match(plano(p.elems.mBody.innerHTML), /Cupo por su código \$50\.000 activo · le suma \$42\.000, sin pasar de \$100\.000 Quitar/);
  });
  test('con el puente o el motor viejos de la caché, el código no pone nada y todo queda como antes', () => {
    const p = abrirPanel({ puente: Q => { const c = Object.assign({}, Q); delete c.cupoPorCodigoDe; return c; } });
    p.cargarCartera(CARTERA([conCodigo()]));
    assert.equal(p.ev('cupoDelCodigo(DB.socios[2])'), 0);
    assert.equal(p.ev('conSuCodigo(DB.socios[2], 20000).codigo'), 0);
    p.ev('render()');
    const q = abrirPanel({ motor: N => { const c = Object.assign({}, N); delete c.cuponConCodigo; return c; } });
    q.cargarCartera(CARTERA([conCodigo()]));
    assert.equal(q.ev('cupoDelCodigo(DB.socios[2])'), 50000);
    assert.equal(q.ev('conSuCodigo(DB.socios[2], 20000).codigo'), 0);
    assert.equal(q.ev('conSuCodigo(DB.socios[2], 20000).total'), 20000);
    q.ev('render()');
  });
  test('«Quién trae gente»: al que no autorizó lo dice, y no suma', () => {
    const p = joan({});
    p.cargarCartera(CARTERA([FICHA_M({ referidoPor: 'C1', invitacion: enlazada('3101110001', { autoriza: false }) })], [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' })]));
    p.ev('renderSocios()');
    const t = Object.keys(p.elems).map(k => html(p, k)).join('\n');
    assert.match(plano(t), /Marta ✓ \(no autorizó: no suma\)/);
  });
  test('«Quién trae gente»: al que pagó tarde su primer crédito lo dice, y no suma (27-nov)', () => {
    const p = joan({});
    p.cargarCartera(CARTERA([FICHA_M({ referidoPor: 'C1', invitacion: enlazada('3101110001', { autoriza: true }) })], [pagado('C3', '2026-12-20', { cicloPago: '2026-12-19' })]));
    p.ev('renderSocios()');
    const t = Object.keys(p.elems).map(k => html(p, k)).join('\n');
    assert.match(plano(t), /Marta ✓ \(el primero no fue completo y a tiempo: no suma\)/);
  });
});

describe('texto de afuera', () => {
  const MALO = "');alert(1)//<img src=x onerror=alert(2)>\"`=cmd";
  test('ningún onclick recibe otra cosa que un código, diez dígitos o el id de una ficha', async () => {
    const inv = [
      invitado('3101110001', 'LAURA-7K2M', { nombre: MALO, autoriza: true }),
      invitado('3101110002', "X');alert(1)//", { nombre: 'Nadie' }),
      invitado("310');alert(1)", 'LAURA-7K2M', { nombre: 'Nadie' }),
      invitado('3101110004', 'PEDRO-4H6T', { nombre: MALO, registro: 72, registro_estado: 'nuevo' })
    ];
    const d = datos(inv);
    d.codigos.push({ codigo: "A');alert(1)//", socio: "CL-0001');alert(1)//", activo: true }, { codigo: 'MALO-7K2M', socio: MALO, activo: true });
    const p = joan({ invitaciones_joan: d, listar_registros: [], permisos_de_nombre_joan: { ok: true, nombres: [{ celular: '3101110001', codigo: 'LAURA-7K2M' }] } });
    const c = CARTERA([FICHA_M({ nombre: MALO })], [pagado('C3', '2026-12-19', { cicloPago: '2026-12-19' })]);
    c.socios[0].nombre = MALO;
    p.cargarCartera(c);
    p.ev("irA('invitaciones')"); await asentar(20);
    p.ev("verCliente('C3')"); await asentar(5);
    /* Lo de 🎟 Invitaciones en la ficha de cada una (la de quien invita y la invitada). */
    const fichas = p.ev("DB.socios.map(function (s) { return InvitacionesCRM.fichaHTML(s); }).join('\\n')");
    assert.match(fichas, /quitarNombre\('3101110001'\)/, 'la prueba no vio el botón del nombre');
    p.ev("InvitacionesCRM.corregir('3101110001')");
    const cuadro = p.elems.mBody.innerHTML;
    assert.match(cuadro, /Quitar que vea su nombre/);
    const campo = p.ev("InvitacionesCRM.campoFicha({inv:{codigo:'LAURA-7K2M',celular:'3101110001'}})");
    const chip = p.ev("InvitacionesCRM.chipRegistro({telefono:'3101110001'})");
    assert.match(html(p, 'invPagos'), /yaLePague/, 'la prueba no vio «Ya le pagué»');
    const todo = ['tblInvitaciones', 'tblCodigosInv', 'invAvisos', 'invKpis', 'invRegla', 'invPagos'].map(k => html(p, k)).join('\n') + fichas + cuadro + campo + chip;
    const clics = [...todo.matchAll(/\bon\w+="([^"]*)"/g)].map(m => m[1]);
    assert.ok(clics.length > 10, 'la prueba no encontró botones que mirar');
    /* Un código, diez dígitos o el id de una ficha; y «Ya le pagué», además, un día AAAA-MM-DD. */
    clics.forEach(x => assert.match(x, /^(InvitacionesCRM\.\w+\((?:'(?:[A-Z]{2,10}-[0-9A-Z]{4}|\d{10}|[A-Za-z0-9-]{1,40})'(?:,this|,'\d{4}-\d{2}-\d{2}')?)?\)|verCliente\('[A-Za-z0-9-]{1,40}'\))$/, x));
    assert.doesNotMatch(todo, /<img/i);
    assert.doesNotMatch(todo, /A'\);alert/);
    assert.equal(X.filas(c, d, O()).length, 3, 'un celular que no es celular entró a la tabla');
  });
  test('una ficha con un id raro no llega a ningún botón', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M')]), listar_registros: [] });
    p.cargarCartera(CARTERA([FICHA_M({ id: "C3');alert(1)//" })]));
    p.ev("irA('invitaciones')"); await asentar(20);
    assert.doesNotMatch(html(p, 'tblInvitaciones'), /alert\(1\)/);
    assert.match(plano(html(p, 'tblInvitaciones')), /Marta Díaz/);
  });
});

describe('la casilla del nombre llega de la base (20261127)', () => {
  const SI = { ok: true, nombres: [{ celular: '3101110001', codigo: 'LAURA-7K2M', en: '2026-12-10T15:00:00Z', version: 'invitar-2026-11-30' },
    { celular: "310');alert(1)", codigo: 'LAURA-7K2M' }, { celular: '3101110009', codigo: "X');alert(1)//" }] };
  test('se pregunta DESPUÉS de la lista, con la clave, y pone la casilla en la ficha', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]), listar_registros: [], permisos_de_nombre_joan: SI });
    p.cargarCartera(CARTERA([FICHA_M()]));
    p.ev("irA('invitaciones')"); await asentar(20);
    assert.deepEqual(llamadas(p).map(x => x.fn).filter(f => /invita|nombre/.test(f)), ['invitaciones_joan', 'permisos_de_nombre_joan']);
    assert.deepEqual(llamadas(p, 'permisos_de_nombre_joan')[0].args, { p_clave: 'clave-larga-de-prueba' });
    assert.equal(suya(p, 'C3').invitacion.verNombre, true);
    assert.deepEqual(copia(p.ev('InvitacionesCRM.datos().nombres')), [{ celular: '3101110001', codigo: 'LAURA-7K2M' }], 'entró algo sin forma de celular o de código');
    assert.match(X.csv(X.filas(libro(p), copia(p.ev('InvitacionesCRM.datos()')), O())), /"Autorizo que vea su nombre"[\s\S]*"si";"activo"|"si";"si"/);
  });
  test('con la clave mala no se gasta un segundo intento', async () => {
    const p = joan({ invitaciones_joan: { falla: { motivo: 'clave de sincronización incorrecta' } }, listar_registros: [], permisos_de_nombre_joan: SI });
    p.cargarCartera(CARTERA());
    p.ev("irA('invitaciones')"); await asentar(20);
    assert.deepEqual(llamadas(p, 'permisos_de_nombre_joan'), []);
  });
  test('la base todavía sin 20261127: lo dice, la tabla sale igual y la ficha no se toca', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110001', 'LAURA-7K2M', { autoriza: true })]), listar_registros: [],
      permisos_de_nombre_joan: { falla: { estado: 404, motivo: 'La base todavía no tiene la función permisos_de_nombre_joan.' } } });
    p.cargarCartera(CARTERA([FICHA_M({ referidoPor: 'C1', invitacion: enlazada('3101110001', { verNombre: true }) })]));
    p.ev("irA('invitaciones')"); await asentar(20);
    assert.match(plano(html(p, 'invAvisos')), /Tu nube todavía no tiene encendida la casilla del nombre\. Pídele a Claude que la encienda\./);
    assert.match(plano(html(p, 'tblInvitaciones')), /Marta Díaz/);
    assert.equal(suya(p, 'C3').invitacion.verNombre, true, 'sin respuesta se apagó lo que había');
    assert.doesNotMatch(plano(html(p, 'invAvisos')), require('./textos-de-pantalla').TECNICO);
  });
  test('si los nombres no contestan, la tabla no los espera', async () => {
    const p = joan({ invitaciones_joan: datos([invitado('3101110003', 'LAURA-7K2M', { nombre: 'Sonia' })]), listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ev("var rpcDeAntes = rpc; rpc = function (fn, x) { if (fn === 'permisos_de_nombre_joan') { _llamadas.push({ fn: fn }); return new Promise(function () {}); } return rpcDeAntes(fn, x); }");
    p.ev("irA('invitaciones')"); await asentar(20);
    assert.equal(llamadas(p, 'permisos_de_nombre_joan').length, 1);
    assert.match(plano(html(p, 'tblInvitaciones')), /Sonia/);
  });
});

describe('lo que dice, y dónde está', () => {
  test('la pestaña está en el menú de Joan, con su vista, y el archivo va en la precarga', () => {
    const crm = LEER('panel/crm.html'), sw = LEER('sw.js');
    assert.match(crm, /<button class="navbtn" data-v="invitaciones"><span class="ic">🎟<\/span> Invitaciones<span id="navInvitaciones"><\/span><\/button>/);
    assert.match(crm, /<section class="view" id="v-invitaciones">/);
    const v = (/<script src="invitaciones-crm\.js(\?v=\d+)?"><\/script>/.exec(crm) || ['', 'no la carga'])[1] || '';
    assert.ok(sw.includes("'panel/invitaciones-crm.js" + v + "',"), 'la precarga no es la que pide el CRM: ' + v);
    /* 21-dic-2026 (v185) — la web pública son cinco páginas (pruebas/sitio-publico.js). */
    ['app/socio.html', 'play/index.html', 'platachat/index.html', 'panel/espejo.html'].concat(SITIO.PAGINAS).forEach(f =>
      assert.doesNotMatch(LEER(f), /invitaciones-crm/, f + ' no tiene por qué cargar la tabla de Joan'));
  });
  test('ni ganancias, ni sorteos, ni niveles de invitados, ni ahorro; y el verde no existe en el Panel', () => {
    const t = LEER('panel/invitaciones-crm.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(t, /\b(ahorr|rifa|sorteo|premio|bono|regal|comisi[oó]n|multinivel|riqueza|tu plata)/i);
    assert.doesNotMatch(t, /verde|green/i);
    const css = LEER('panel/crm.html').match(/\.chip\.inv-bien[\s\S]*?\.inv-sub::before\{content:" · "\}/)[0];
    assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|green|verde/i, 'los colores salen de los tokens');
  });
  test('las cifras salen del motor: ni 50.000 ni 5.000 escritos en el archivo; el envío, en UN lugar', () => {
    const t = LEER('panel/invitaciones-crm.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(t, /50\.?000|10\.?000|100\.?000|[^0-9]5\.?000/);
    assert.equal((t.match(/2\.?142/g) || []).length, 1, 'lo que cobra TumiPay está escrito en más de un lugar');
  });
  test('«💸 Pagos a quien invita» va entre los números y la tabla, como en el boceto', () => {
    const crm = LEER('panel/crm.html'), i = crm.indexOf('<div id="invPagos"></div>');
    assert.ok(i > crm.indexOf('id="invKpis"') && i < crm.indexOf('id="tblInvitaciones"'));
  });
  test('cuánto se pide, dicho por el motor: si Joan cambia la tabla, la regla cambia sola', async () => {
    const p = joan({ invitaciones_joan: datos([]), listar_registros: [] });
    p.cargarCartera(CARTERA());
    p.ev("irA('invitaciones')"); await asentar(10);
    const t = plano(html(p, 'invRegla'));
    const [a, b] = M.CUPON_POR_INVITADO;
    assert.ok(t.includes(COP(a.valor)) && t.includes(COP(b.valor)) && t.includes(COP(b.desde)));
  });
});
