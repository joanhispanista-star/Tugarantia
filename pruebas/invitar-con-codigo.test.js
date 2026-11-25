/* ============================================================================
 * INVITAR CON CÓDIGO: EL MOTOR, EL PUENTE Y LO QUE DICE LA APP — 25-nov-2026
 *
 *   node --test pruebas/invitar-con-codigo.test.js
 *
 * Joan (24-nov): un código por cliente, $50.000 de cupo para el que llega con
 * él, y ver en el CRM quién invitó a quién. Las reglas que aquí se vigilan:
 *
 *   · los $50.000 son un PISO del cupón de sus datos (el mayor, no la suma), y
 *     solo si Joan los activó en la ficha; sin código nada cambia, peso a peso;
 *   · ninguna pantalla dice «+X» de un dato que el piso se traga;
 *   · el descuento de quien invita: 5.000 con un primer crédito menor de
 *     100.000, y 10.000 desde ahí;
 *   · quien invita no ve nombres ni si pagaron, y ninguna frase habla de
 *     ganar, plata o ahorro.
 * La base va aparte: pruebas/invitar-con-codigo-postgres.test.js.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const LEER = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const I = require('../app/invitar.js');

/* Lo de un cliente de mostrador: nombre, cédula, celular y WhatsApp = 20.000. */
const POCO = { nombre: 'Marta', cedula: '1', celular: '3101110001', whatsapp: true };

describe('el motor: los $50.000 del código son un piso, no una suma', () => {
  test('sin código, todo igual; con código, el mayor entre sus datos y 50.000', () => {
    assert.equal(M.CUPO_POR_CODIGO, 50000);
    assert.equal(M.partesDeGarantia({ datos: POCO }).cupon, 20000);
    assert.equal(M.partesDeGarantia({ datos: POCO, cupo_por_codigo: 0 }).cupon, 20000);
    assert.equal(M.partesDeGarantia({ datos: POCO, cupo_por_codigo: 50000 }).cupon, 50000);
    const todo = {}; M.DATOS_KYC.forEach(d => { todo[d.id] = 'x'; });
    assert.equal(M.partesDeGarantia({ datos: todo, cupo_por_codigo: 50000 }).cupon, 100000, 'sumó en vez de tomar el mayor');
    assert.ok(M.partesDeGarantia({ datos: todo, cupo_por_codigo: 50000 }).cupon <= M.CUPON_KYC_MAXIMO);
  });

  test('es garantía PRESTADA: entra al cupo, no respalda el préstamo con garantía', () => {
    const g = M.desglosarGarantia({ datos: POCO, cupo_por_codigo: 50000 });
    assert.equal(g.prestada, 50000); assert.equal(g.ganada, 0); assert.equal(g.total, 50000); assert.equal(g.base_cupo, 50000);
    assert.equal(M.maximoRespaldado({ datos: POCO, cupo_por_codigo: 50000 }), 0);
  });

  test('lo que de verdad sube un dato: 0 mientras el piso lo tape, y solo lo que pasa de él', () => {
    const selfie = { foto_selfie: true };                    // 18.000
    const casi = Object.assign({}, POCO, { referencia: 'x', foto_cedula_frente: true });  // 40.000
    assert.equal(M.loQueSubenLosDatos(POCO, selfie, 0), 18000);
    assert.equal(M.loQueSubenLosDatos(POCO, selfie, 50000), 0, 'prometería +18.000 que no suben');
    assert.equal(M.loQueSubenLosDatos(casi, selfie, 50000), 8000, '40.000 + 18.000 = 58.000: sube 8.000 sobre los 50.000');
    assert.equal(M.loQueSubenLosDatos(casi, {}, 50000), 0);
    assert.equal(M.loQueSubenLosDatos(casi, { foto_selfie: '' }, 0), 0, 'un dato vacío no sube');
    /* Y es exactamente lo que cambia el cupón de verdad, dato por dato. */
    M.DATOS_KYC.forEach(d => [0, 50000].forEach(piso => {
      const con = Object.assign({}, POCO, { [d.id]: 'x' });
      const antes = M.partesDeGarantia({ datos: POCO, cupo_por_codigo: piso }).cupon;
      const despues = M.partesDeGarantia({ datos: con, cupo_por_codigo: piso }).cupon;
      assert.equal(M.loQueSubenLosDatos(POCO, { [d.id]: 'x' }, piso), despues - antes, d.id + ' con piso ' + piso);
    }));
  });

  test('el descuento de quien invita va por el primer crédito, no por el que más sirva', () => {
    assert.equal(M.cuponPorInvitado(0), 0);
    assert.equal(M.cuponPorInvitado(50000), 5000);
    assert.equal(M.cuponPorInvitado(99999), 5000);
    assert.equal(M.cuponPorInvitado(100000), 10000);
    assert.equal(M.cuponPorInvitado(500000), 10000, 'más crédito no da más descuento: nadie gana por que el otro pida más');
    assert.throws(() => M.cuponPorInvitado(-1));
  });
});

describe('el puente: solo si Joan lo activó', () => {
  const cliente = inv => Object.assign({ id: 's1', numero: 7, nombre: 'Marta', cedula: '1', telefono: '3101110001', whatsappIgual: true }, inv ? { invitacion: inv } : {});
  const db = s => ({ socios: [s], prestamos: [], respaldados: [], config: {} });

  test('sin invitación, o sin activar, no viaja nada: la entrada es la de siempre', () => {
    [undefined, { codigo: 'LAURA-7K2M' }, { codigo: 'LAURA-7K2M', activa: false }, { codigo: 'LAURA-7K2M', activa: 'true' }, 'x'].forEach(inv => {
      const s = cliente(inv), e = P.entradaGarantia(db(s), s);
      assert.equal('cupo_por_codigo' in e, false, JSON.stringify(inv));
      assert.equal(P.cupoPorCodigoDe(s), 0);
      assert.equal(P.migrarSocio(db(s), s).garantia.por_codigo, 0);
      assert.equal(P.migrarSocio(db(s), s).garantia.cupon, 20000);
    });
  });

  test('activada: el cupo del CRM y lo que ve el cliente en su app son el mismo número', () => {
    const s = cliente({ codigo: 'LAURA-7K2M', activa: true });
    const d = db(s);
    assert.equal(P.entradaGarantia(d, s).cupo_por_codigo, 50000);
    assert.equal(P.entradaCupo(d, s).cupo_por_codigo, 50000);
    assert.equal(P.cupoDelSocio(d, s, 'hierro').cupo, 50000);
    const paq = P.migrarSocio(d, s);
    assert.equal(paq.garantia.cupon, 50000); assert.equal(paq.garantia.por_codigo, 50000); assert.equal(paq.garantia.total, 50000);
    assert.equal(P.contabilidadCupon(d, s).expuesto, 50000, 'el piso también es plata expuesta de Joan');
  });

  test('con todos los datos el código no le suma: sigue en 100.000', () => {
    const s = Object.assign(cliente({ activa: true }), { email: 'a', ciudad: 'a', direccion: 'a', tipoVivienda: 'a', nequi: '1', telefono2: '2',
      referencia: { nombre: 'a', telefono: '1' }, ubicacion: { lat: 1 }, cedulaFrenteFoto: 'a', cedulaReversoFoto: 'a', selfieFoto: 'a' });
    assert.equal(P.migrarSocio(db(s), s).garantia.cupon, 100000);
    delete s.invitacion;
    assert.equal(P.migrarSocio(db(s), s).garantia.cupon, 100000);
  });

  test('la llave a la que se ata el código es el número de la ficha, que viaja en el paquete', () => {
    const s = cliente();
    assert.equal(P.migrarSocio(db(s), s).socio.codigo, 'CL-0007');
  });
});

describe('app/invitar.js', () => {
  test('el código, escrito como sea, y el enlace pegado entero', () => {
    ['LAURA-7K2M', 'laura 7k2m', ' Laura-7K2M ', 'https://tugarantia.net/play/?i=LAURA-7K2M', 'entra aquí: tugarantia.net/play/?i=laura-7k2m#registro',
      '?a=1&i=LAURA%2D7K2M'].forEach(t => assert.equal(I.normalizar(t), 'LAURA-7K2M', t));
    ['', null, undefined, '7K2M', 'hola', 'https://tugarantia.net/play/', 'LAURA-AAAA', 'TG-7K2M-4T9Q'].forEach(t => assert.equal(I.normalizar(t), '', String(t)));
  });

  test('del enlace sale el código, y nada más que el código', () => {
    assert.equal(I.delEnlace('?i=LAURA-7K2M'), 'LAURA-7K2M');
    assert.equal(I.delEnlace('?utm=x&i=laura-7k2m&z=1'), 'LAURA-7K2M');
    assert.equal(I.delEnlace('?i='), ''); assert.equal(I.delEnlace(''), ''); assert.equal(I.delEnlace('?id=LAURA-7K2M'), '');
    assert.equal(I.delEnlace('?i=%3Cscript%3Ealert(1)%3C/script%3E'), '', 'algo que no es un código no pasa a la pantalla');
  });

  test('el nombre sale del código y solo de ahí; el de relleno no es un nombre', () => {
    assert.equal(I.nombreDelCodigo('LAURA-7K2M'), 'Laura');
    assert.equal(I.nombreDelCodigo('AMIGO-7K2M'), '');
    assert.equal(I.deParteDe('LAURA-7K2M'), 'de parte de Laura');
    assert.equal(I.deParteDe('AMIGO-7K2M'), 'con un código de invitación');
    assert.match(I.frasePermiso('LAURA-7K2M'), /^Autorizo que Laura sepa que ya pagué mi primer crédito, para que reciba su descuento\. Puedo decir que no: no cambia mi crédito\.$/);
    assert.match(I.frasePermiso('AMIGO-7K2M'), /quien me invitó/);
  });

  test('lo que se comparte: el código, el enlace y la condición pegada a la cifra', () => {
    const t = I.textoParaCompartir('LAURA-7K2M', '$50.000');
    assert.match(t, /LAURA-7K2M/); assert.match(t, /https:\/\/tugarantia\.net\/play\/\?i=LAURA-7K2M$/);
    assert.match(t, /\$50\.000 de cupo cuando revisen tus datos \(pueden no aprobarlo\)/);
    assert.equal(/ganas|gano|regal|bono|premio|plata|ahorr|socio/i.test(t), false, t);
    assert.equal(/\$/.test(I.textoParaCompartir('LAURA-7K2M')), false);
  });

  test('ninguna frase habla de plata, ahorro, ganar, regalos ni de si el otro pagó o debe', () => {
    Object.keys(I.TEXTOS).forEach(k => {
      assert.equal(/\bplata\b|ahorr|riquez|regal|\bbono|premio|ganas|ganar|socio de lujo|en mora|no pag[oó]/i.test(I.TEXTOS[k]), false, k + ': ' + I.TEXTOS[k]);
    });
    assert.match(I.TEXTOS.no_responde, /no te hace responsable del crédito de nadie/);
    assert.match(I.TEXTOS.condicion, /no dinero/); assert.match(I.TEXTOS.condicion, /podemos no aprobarlo/);
    assert.match(I.TEXTOS.fotos, /opcionales/);
    assert.match(I.TEXTOS.descuento, /sin nombres/);
  });

  test('la cola del teléfono va atada al celular, y lo que no es un código no entra', () => {
    const al = {}; const almacen = { getItem: k => (k in al ? al[k] : null), setItem: (k, v) => { al[k] = String(v); }, removeItem: k => { delete al[k]; } };
    assert.equal(I.leerCola(almacen), null);
    assert.deepEqual(I.encolar(almacen, '3101110001', 'laura-7k2m', true), { celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: true });
    assert.deepEqual(I.leerCola(almacen), { celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: true });
    assert.equal(I.encolar(almacen, '123', 'LAURA-7K2M'), null); assert.equal(I.encolar(almacen, '3101110001', 'nada'), null);
    al[I.LLAVE_COLA] = '{"celular":"x"}'; assert.equal(I.leerCola(almacen), null);
    al[I.LLAVE_COLA] = 'roto{'; assert.equal(I.leerCola(almacen), null);
    I.soltar(almacen); assert.equal(I.LLAVE_COLA in al, false);
    /* Un teléfono que no deja guardar: se intenta igual, y no revienta. */
    const malo = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
    assert.equal(I.leerCola(malo), null);
    assert.equal(I.encolar(malo, '3101110001', 'LAURA-7K2M', false).codigo, 'LAURA-7K2M');
    I.soltar(malo);
  });

  test('qué se hace con cada respuesta: queda, se suelta, o se reintenta', () => {
    assert.equal(I.quePaso({ ok: true, codigo: 'LAURA-7K2M' }), 'listo');
    assert.equal(I.quePaso({ ok: false, motivo: 'codigo' }), 'no');
    assert.equal(I.quePaso({ ok: false, motivo: 'propio' }), 'no');
    ['espera', 'sesion', 'otra'].forEach(m => assert.equal(I.quePaso({ ok: false, motivo: m }), 'despues', m));
    [null, undefined, 'x', {}].forEach(r => assert.equal(I.quePaso(r), 'despues'));
  });

  test('no llama a nadie: ni fetch, ni rpc, ni guarda nada que no sea su cola', () => {
    const t = LEER('app/invitar.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.equal(/fetch\(|XMLHttpRequest|rpc\(|sessionStorage|document\.cookie/.test(t), false);
    assert.match(LEER('app/invitar.js'), /\(function \(\) \{ try \{ var s = document\.currentScript;/);
  });
});
