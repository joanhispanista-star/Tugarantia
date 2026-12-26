/* ============================================================================
 * LA PISTA EN 3D — 26 de diciembre de 2026
 *
 *   node --test pruebas/pista-3d.test.js
 *
 * Joan: «sigue puliendo pista, los graficos y que se vean mas interactivos
 * como un juego». Vio el boceto y dijo «Sí, en 3D».
 *
 * Un juego encima de un CRÉDITO es fácil de hacer mal. Lo que cuidan estas
 * pruebas, en el orden en que importa:
 *   · QUE JUGAR NO SUME. Quien corre llega hasta donde llega su garantía de
 *     verdad y ahí frena, por mucho que hunda el pedal; un turbo no da nada y
 *     nadie corre más rápido por ser quien es.
 *   · QUE NADA SE FINJA. El corredor azul es el pago que YA tiene pendiente,
 *     con la cifra de Inicio, y se para en el sitio exacto.
 *   · QUE LA PISTA NUNCA QUEDE EN BLANCO. Si el teléfono no puede con el 3D, si
 *     un archivo no llega o si algo se rompe a mitad de carrera, vuelve el
 *     dibujo de siempre.
 *   · QUE NO DEJE NADA PUESTO: ni oyentes, ni relojes, ni la tarjeta gráfica
 *     ocupada, ni la app escondida detrás de la carrera.
 *   · QUE PESE LO QUE PUEDE BAJAR UN TELÉFONO BARATO, y solo si abre la Pista.
 *
 * Todo se prueba CORRIENDO el juego (banco-pista-3d.js), no leyéndolo.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const M = require('../app/motor.js');
const P = require('../app/puente.js');
const { abrirBanco, plano, fuente } = require('./banco-pista-3d.js');
const { abrirSocio } = require('./banco-socio.js');
const { asentar } = require('./esperar.js');

const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const SOCIO = leer('app/socio.html');
const SW = leer('sw.js');
const JS = ['pista-3d.js', 'pista-3d-motor.js', 'pista-3d-mundos.js', 'pista-3d-personajes.js', 'pista-3d-juego.js'];
const CSS = leer('app/pista-3d.css');
const COP = n => '$' + Math.round(n).toLocaleString('es-CO');
const DIA = 864e5;

const cred = (codigo, garantia, pago, corte) => ({ codigo, pagado: true, fecha_pagado: pago, corte: corte || pago, garantia });
/* Una clienta en Bronce, con $620.000: tres pagos en este mundo, tres en
   Aluminio y uno en Hierro. Uno se pagó tarde. */
const LAURA = { nombre: 'Laura Gómez', cuenta: '1', hoy: '2026-12-25', racha: 3, perfil: {}, garantia: 620000, creditos: [
  cred('TG-9', 60000, '2026-12-15'), cred('TG-8', 80000, '2026-11-30'), cred('TG-7', 90000, '2026-11-15'), cred('TG-6', 80000, '2026-11-03', '2026-10-30'),
  cred('TG-5', 90000, '2026-10-15'), cred('TG-4', 100000, '2026-09-30'), cred('TG-3', 100000, '2026-09-15')], pendiente: { suma: 25600, fecha: '2026-12-31' } };
const con = x => Object.assign({}, LAURA, x);
/* un banco con la isla ya puesta y quien corre quieto en su sitio */
function puesta(d, o) {
  const B = abrirBanco(o); B.abre(d || LAURA); const t = B.lista(6);
  assert.ok(B.hero.classList.contains('j3-ya'), 'la isla en 3D no llegó a ponerse: la prueba no estaría mirando nada (' + t + ' s, ' + B.errores + ')');
  B.corre(25, () => !B.estado.solo); return B;
}
/* hunde el pedal, como un dedo, y corre hasta que pase algo */
function dedo(B, tipo, x) { return B.caja.querySelector('.j3-pedal').dispara(tipo, { pointerId: 1, clientX: x || 0, clientY: 0 }); }
const limpio = B => { assert.deepEqual(B.gl.cuenta.malos.slice(0, 3), [], 'le llegó un número roto a la tarjeta gráfica'); assert.deepEqual(B.errores.map(String), []); };

/* ======================================================================== */
describe('1 · quien corre llega hasta su garantía, y ni un metro más', () => {

  [0, 6400, 297600, 620000, 799999, 1590000, 24900000, 31000000].forEach(garantia => {
    test('con ' + COP(garantia) + ' y el pedal hundido un minuto, frena en su sitio exacto', () => {
      const B = puesta(con({ garantia, creditos: garantia > 300000 ? LAURA.creditos : LAURA.creditos.slice(0, 1).map(c => Object.assign({}, c, { garantia: Math.round(garantia / 2) })) }));
      const e = B.PN.donde(garantia); let max = 0;
      dedo(B, 'pointerdown'); assert.equal(B.estado.modo, 'corre'); assert.equal(B.estado.mundo, e.i);
      B.corre(60, () => { max = Math.max(max, B.estado.f); return B.estado.modo !== 'corre'; });
      assert.equal(B.estado.modo, 'llego', 'nunca llegó: se quedó andando');
      assert.equal(B.estado.f, e.fraccion, 'no paró donde llega su garantía'); assert.ok(max <= e.fraccion, 'se pasó de su garantía');
      B.corre(3); assert.equal(B.estado.mundo, e.i, 'pasó de mundo jugando'); assert.equal(B.estado.f, e.fraccion, 'siguió andando después de llegar');
      assert.ok(plano(B.caja).includes(COP(garantia) + ' de garantía hoy')); limpio(B);
    });
  });

  test('los turbos corren más rápido, pero llegan al mismo sitio y no dan nada', () => {
    const vuelta = lado => {
      const B = puesta(con({ garantia: 780000 })); let v = 0, t; const antes = plano(B.caja.querySelector('.j3-tablero'));
      dedo(B, 'pointerdown', 0); dedo(B, 'pointermove', lado * 60);
      t = B.corre(60, () => { v = Math.max(v, B.estado.v); return B.estado.modo !== 'corre'; });
      return { t, v, f: B.estado.f, dice: plano(B.caja.querySelector('.j3-tablero')), antes };
    };
    const lados = [vuelta(0), vuelta(1), vuelta(-1)];
    assert.ok(lados.some(x => x.v > 11), 'en ninguna vuelta cogió un turbo: esta prueba no estaría mirando nada');
    lados.forEach(x => { assert.equal(x.f, lados[0].f); assert.equal(x.dice, lados[0].dice, 'el tablero dice otra cosa según cómo se maneje'); });
  });

  test('los cinco corren igual: escoger uno no adelanta a nadie', () => {
    const t = ['carro', 'moto', 'bici', 'bus', 'pie'].map(personaje => {
      const B = puesta(LAURA, { guardado: { tg_misiones_1: JSON.stringify({ personaje }) } });
      assert.equal(B.estado.quien, personaje); dedo(B, 'pointerdown');
      const s = B.corre(60, () => B.estado.modo !== 'corre'); limpio(B); return s;
    });
    assert.ok(Math.max(...t) - Math.min(...t) < 0.05, 'uno corre más que otro: ' + t.map(x => x.toFixed(2)));
  });

  test('un mundo que ya pasó se corre entero y sigue en el de adelante, hasta el de hoy', () => {
    const B = puesta(); B.caja.querySelector('.j3-tira [data-i="1"]').click(); B.corre(3); assert.equal(B.estado.mundo, 1); assert.equal(B.estado.modo, 'isla');
    dedo(B, 'pointerdown'); const paso = [];
    B.corre(90, () => { const e = B.estado; if (paso[paso.length - 1] !== e.mundo) paso.push(e.mundo); return e.modo === 'llego'; });
    assert.deepEqual(paso, [1, 2], 'corriendo no pasó de Aluminio a Bronce, o pasó de Bronce'); assert.equal(B.estado.f, B.PN.donde(620000).fraccion); limpio(B);
  });

  test('los mundos de adelante se miran, no se corren', () => {
    const B = puesta(); [3, 5, 8].forEach(i => {
      B.caja.querySelector('.j3-tira [data-i="' + i + '"]').click(); B.corre(3); assert.equal(B.estado.mundo, i);
      assert.equal(B.caja.querySelector('.j3-pedal').disabled, true, 'el pedal está puesto en un mundo al que no ha llegado');
      dedo(B, 'pointerdown'); B.juego.empezar(); B.corre(1); assert.equal(B.estado.modo, 'isla', 'arrancó en un mundo al que no ha llegado');
      const d = B.PN.donde(620000).filas[i]; assert.ok(plano(B.caja).includes('Empieza en ' + COP(d.desde) + ' de garantía.'));
      assert.equal(/te faltan/i.test(plano(B.caja)), false, 'de un mundo lejano se dice dónde empieza, no cuánto falta: eso empuja a pedir');
    });
    B.caja.querySelector('.j3-volver').click(); B.corre(3); assert.equal(B.estado.mundo, 2); limpio(B);
  });
});

/* ======================================================================== */
describe('2 · las cifras son las de la app', () => {

  test('al entrar recorre los pagos de este mundo, cada uno una vez y con lo que dejó', () => {
    const B = abrirBanco(); B.abre(LAURA); B.lista(6); const vistos = [];
    B.corre(25, () => { B.caja.querySelectorAll('.j3-salta').forEach(n => { if (!n.visto) { n.visto = 1; vistos.push(plano(n)); } }); return !B.estado.solo; });
    const suyos = B.PN.planRepaso(B.PN.donde(620000), B.PN.recorrido(620000, LAURA.creditos)).mundos.find(m => m.hoy).pagos;
    assert.ok(suyos.length >= 2); assert.deepEqual(vistos, suyos.map(p => '+' + COP(p.dejo)));
    assert.equal(B.estado.f, B.PN.donde(620000).fraccion); limpio(B);
  });

  test('«Verlo en la pista» va del mundo de su primer pago al de hoy, con todos los pagos', () => {
    const B = puesta(); B.corre(2); assert.equal(B.PN.repasar(true), true); const mundos = [], vistos = [];
    B.corre(120, () => { const e = B.estado; if (e.modo === 'corre' && mundos[mundos.length - 1] !== e.mundo) mundos.push(e.mundo); B.caja.querySelectorAll('.j3-salta').forEach(n => { if (!n.visto) { n.visto = 1; vistos.push(plano(n)); } }); return e.modo === 'llego'; });
    const plan = B.PN.planRepaso(B.PN.donde(620000), B.PN.recorrido(620000, LAURA.creditos));
    assert.equal(plan.pagos, 7); assert.deepEqual(vistos, plan.mundos.flatMap(m => m.pagos).map(p => '+' + COP(p.dejo)), 'faltó o se repitió un pago');
    assert.deepEqual(mundos, [0, 1, 2]); assert.equal(B.PN.repasando(), false, 'el carrito del dibujo corre por detrás'); limpio(B);
  });

  test('el corredor azul se para donde queda con el pago que viene, y lo dice con su fecha', () => {
    const B = puesta(), PN = B.PN, f = d => B.puerta.datos({ d, e: PN.donde(d.garantia), rec: PN.recorrido(d.garantia, d.creditos), mi: null }).fantasma;
    assert.deepEqual({ ...f(LAURA) }, { mundo: 2, f: PN.donde(645600).fraccion, suma: 25600, fecha: '2026-12-31', pasa: '' });
    B.corre(1); assert.ok(plano(B.caja).includes('+$25.600 con tu pago del 31-dic'));
    /* si con ese pago cambia de mundo espera junto a la meta, sin cruzarla */
    const g = f(con({ garantia: 790000 })); assert.equal(g.pasa, 'Plata'); assert.equal(g.f, 0.985); assert.equal(g.mundo, 2);
    assert.match(plano(puesta(con({ garantia: 790000 })).caja), /\+\$25\.600 con tu pago del 31-dic y pasas a Plata/);
    /* atrasado no hay fecha que decir: la suya ya pasó */
    assert.match(plano(puesta(con({ pendiente: { suma: 12000, fecha: '' } })).caja), /\+\$12\.000 con tu pago(?! del)/);
    /* y sin nada pendiente, o sin cuánto suma, no hay corredor azul */
    [null, undefined, { suma: 0, fecha: '2026-12-31' }, { suma: NaN }, { suma: -5000 }, { suma: 'x' }].forEach(p => assert.equal(f(con({ pendiente: p })), null));
    assert.equal(f(con({ garantia: 26000000 })), null, 'en el último mundo no hay a dónde más llegar');
  });

  test('en un mundo grande un pago mueve poco: queda el aro en el sitio exacto, no un corredor corrido', () => {
    /* 25.600 son medio milímetro en un mundo de tres millones. Correr al azul
       a un lado para que se vea diría que avanza más de lo que avanza. */
    const B = puesta(con({ garantia: 7000000 })); B.corre(1); const dibuja = [], pin = B.juego.prueba.pintor, de = pin.cuadro;
    pin.cuadro = function (c, a, piezas, luces) { dibuja.push(piezas.filter(p => p.velo === 0.72 && p.g !== B.juego.prueba.mundo().venir).length); return de.apply(this, arguments); };
    B.corre(0.1); assert.equal(dibuja[0], 0, 'el corredor azul cayó encima del suyo'); assert.ok(plano(B.caja).includes('+$25.600')); limpio(B);
    const C = puesta(); C.corre(1); let azules = 0; const pc = C.juego.prueba.pintor, dc = pc.cuadro; pc.cuadro = function (c, a, piezas) { azules = piezas.filter(p => p.velo === 0.72 && p.g !== C.juego.prueba.mundo().venir).length; return dc.apply(this, arguments); }; C.corre(0.1); assert.ok(azules > 0, 'donde sí cabe, no salió');
  });

  test('lo que construyen las estrellas es lo de las misiones, y la que sigue se ve solo en el mundo de hoy', () => {
    const B = puesta(), PN = B.PN; B.abre(LAURA, false); B.corre(1);
    const mi = B.v.Misiones.ultimo(), D = B.puerta.datos({ d: LAURA, e: PN.donde(620000), rec: PN.recorrido(620000, LAURA.creditos), mi });
    D.mundos.forEach((m, i) => { const s = mi.por_mundo[m.nivel] || { total: 0, cosas: 0 }; assert.equal(m.cosas, s.cosas); assert.equal(m.estrellas, s.total); if (i !== 2) { assert.equal(m.falta, false); assert.equal(m.frase, ''); } });
    assert.ok(D.mundos[2].estrellas > 0, 'la historia de la prueba ya no da estrellas: no estaría mirando nada');
    assert.equal(D.mundos[2].frase, B.v.Misiones.loQueSigue(mi)); assert.ok(plano(B.cuerpo).includes(B.v.Misiones.loQueSigue(mi)), 'la isla y la página dicen cosas distintas de lo que sigue');
  });
});

/* ========================================================================
   Con la página de verdad: lo que suma el pago que viene lo contesta la misma
   liquidación de Inicio. */
describe('3 · el pago que viene, preguntado a la página', () => {
  const HOY = '2026-12-20';
  let n = 100;
  const prestamo = (id, capital, sale, corte, pago) => Object.assign({ id, numero: n++, socioId: 's1', socioNombre: 'Laura Gómez', capital, costoPct: 20, fechaDesembolso: sale, cicloActual: corte,
    prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false }, pago ? { pagado: true, fechaPagado: pago, cicloPago: corte, gananciaPago: Math.round(capital * 0.2), cobroRegistrado: true } : {});
  async function app(prestamos, hoy) {
    const dia = hoy || HOY, db = { socios: [{ id: 's1', numero: 1, nombre: 'Laura Gómez', cedula: '52111222', telefono: '3001112233', whatsappIgual: true, gestiones: [], ajusteGarantia: 0 }], prestamos, config: { negocio: 'Tu Garantía' } };
    const datos = P.migrarSocio(db, db.socios[0], dia), ahora = new Date(dia + 'T10:30:00').getTime();
    const A = abrirSocio({ ahora, local: { socio_cuenta: JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: ahora + 3600000, celular: '3001112233', paquete: { nombre: 'Laura Gómez', datos, actualizado_en: dia + 'T10:00:00Z', origen: 'nube', cedula: '3001112233' } }) } });
    await asentar(16); assert.ok(A.visible('pCuenta')); return A;
  }
  const texto = A => String(A.elem('cuerpo').innerHTML).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

  test('es la cifra que Inicio ya le dice de ese crédito, con su fecha', async () => {
    const A = await app([prestamo('c1', 100000, '2026-11-16', '2026-11-30', '2026-11-30'), prestamo('c2', 160000, '2026-12-16', '2026-12-31')]);
    const p = A.ev('pagoQueViene()'); assert.equal(p.fecha, '2026-12-31'); assert.ok(p.suma > 0);
    assert.equal(p.suma, A.ev('liquidacion(S.activos[0]).garantia_si_puntual'));
    A.ev("irA('inicio')"); const deInicio = texto(A); A.ev("irA('historial')");
    assert.ok((deInicio + texto(A)).includes(COP(p.suma)), 'el corredor azul dice una cifra que ninguna otra pantalla dice: ' + COP(p.suma));
  });

  test('dos créditos para el mismo día se suman; si son de días distintos, el que viene primero', async () => {
    const A = await app([prestamo('c1', 100000, '2026-12-16', '2026-12-31'), prestamo('c2', 160000, '2026-12-17', '2026-12-31')]);
    assert.equal(A.ev('S.activos.length'), 2); assert.equal(A.ev('pagoQueViene().suma'), A.ev('S.activos.reduce(function (t, c) { return t + liquidacion(c).garantia_si_puntual; }, 0)'));
    const B = await app([prestamo('c1', 100000, '2026-12-16', '2026-12-31'), prestamo('c2', 160000, '2026-12-17', '2027-01-15')]);
    assert.equal(B.ev('pagoQueViene().fecha'), '2026-12-31'); assert.equal(B.ev('pagoQueViene().suma'), B.ev("liquidacion(S.activos.filter(function (c) { return c.corte === '2026-12-31'; })[0]).garantia_si_puntual"));
  });

  test('atrasado: lo que le deja si paga hoy, y sin fecha', async () => {
    const A = await app([prestamo('c1', 100000, '2026-11-16', '2026-11-30', '2026-11-30'), prestamo('c2', 160000, '2026-12-01', '2026-12-15')]);
    const p = A.ev('pagoQueViene()'); assert.equal(p.fecha, ''); assert.equal(p.suma, Math.round(A.ev('liquidacion(S.activos[0]).garantia_generada')));
  });

  test('sin crédito por pagar no hay nada: no se inventa uno', async () => {
    const A = await app([prestamo('c1', 100000, '2026-11-16', '2026-11-30', '2026-11-30')]); assert.equal(A.ev('pagoQueViene()'), null);
  });

  test('y en un navegador sin nada de esto (este banco) la Pista abre con su dibujo', async () => {
    const A = await app([prestamo('c1', 100000, '2026-11-16', '2026-11-30', '2026-11-30')]);
    assert.equal(A.ev('Pista3D.puede()'), false); A.ev("irA('pista')"); assert.ok(texto(A).includes('Aquí estás')); assert.deepEqual(A.avisos, []);
  });
});

/* ======================================================================== */
describe('4 · la Pista nunca queda en blanco: si no se puede, el dibujo', () => {
  /* el dibujo en su sitio y nada del 3D puesto */
  const dibujo = (B, que) => {
    assert.ok(B.hero.querySelector('.pn-lienzo'), que); assert.equal(B.caja, null, que + ': quedó el lienzo del 3D');
    ['j3-ya', 'j3-entra'].forEach(c => assert.equal(B.hero.classList.contains(c), false, que + ': el dibujo sigue escondido (' + c + ')'));
    ['pista-abierta', 'j3-corriendo'].forEach(c => assert.equal(B.clase(c), false, que + ': la página quedó con ' + c));
  };
  const recuerdo = B => JSON.parse(B.local.tg_pista3d || 'null');

  test('todo bien: el dibujo se ve mientras baja, y se cambia cuando la isla ya está pintada', () => {
    const B = abrirBanco(); B.abre(LAURA); assert.ok(B.clase('pista-abierta')); assert.deepEqual(B.pedidos, [], 'pidió los archivos antes de que se pintara la pestaña'); assert.equal(B.PN.repasando(), false);
    B.corre(5, () => B.hero.classList.contains('j3-entra')); assert.ok(B.estado.listo, 'quitó el dibujo antes de tener la isla'); assert.ok(B.gl.cuenta.cuadros > 0, 'la mostró sin haber pintado un cuadro');
    B.corre(1); assert.ok(B.hero.classList.contains('j3-ya')); assert.equal(B.hero.classList.contains('j3-entra'), false); assert.deepEqual(B.pedidos.slice().sort(), JS.slice(1).concat('pista-3d.css').sort());
  });

  /* la primera vez pudo ser mala suerte: un día. Si se repite, ya es el teléfono */
  const dura = (B, porque, dias, que) => { const r = recuerdo(B); assert.equal(r.no, porque); assert.ok(Math.abs(r.hasta - Date.now() - dias * DIA) < DIA / 24, que + ': lo dejó sin 3D ' + ((r.hasta - Date.now()) / DIA).toFixed(1) + ' días'); return r; };
  const alOtroDia = r => ({ tg_pista3d: JSON.stringify(Object.assign({}, r, { hasta: Date.now() - 1 })) });

  test('un teléfono sin tarjeta gráfica: el dibujo con su repaso; prueba al otro día y, si se repite, en un mes', () => {
    const B = abrirBanco({ sinTarjeta: true }); B.abre(LAURA); B.corre(2); dibujo(B, 'sin tarjeta'); assert.equal(B.PN.repasando(), true, 'el carrito no recorrió');
    const r = dura(B, 'sin-tarjeta', 1, 'la primera vez');
    const C = abrirBanco({ sinTarjeta: true, guardado: alOtroDia(r) }); C.abre(LAURA); C.corre(2); dibujo(C, 'al otro día'); dura(C, 'sin-tarjeta', 30, 'la segunda vez');
    /* y si al otro día sí la tenía, aquello fue pasajero: no se le guarda */
    const D = abrirBanco({ guardado: alOtroDia(r) }); D.abre(LAURA); D.lista(6); assert.ok(D.hero.classList.contains('j3-ya')); assert.equal(recuerdo(D), null, 'le quedó contada una falla que ya pasó');
    B.sale(); const pidio = B.pedidos.length; B.abre(LAURA); assert.equal(B.clase('pista-abierta'), false); assert.equal(B.PN.repasando(), true); B.corre(1); assert.equal(B.pedidos.length, pidio);
    /* pasado el mes, o con una versión nueva, sí */
    assert.equal(abrirBanco({ guardado: { tg_pista3d: JSON.stringify(Object.assign({}, r, { hasta: Date.now() - 1 })) } }).puerta.puede(), true);
    assert.equal(abrirBanco({ guardado: { tg_pista3d: JSON.stringify(Object.assign({}, r, { v: '2020-01-01' })) } }).puerta.puede(), true);
    assert.equal(abrirBanco({ guardado: { tg_pista3d: '{esto no es' } }).puerta.puede(), true, 'una memoria dañada no puede dejarlo sin 3D');
  });

  JS.slice(1).concat('pista-3d.css').forEach(f => test('no llegó ' + f + ': el dibujo, sin anotarlo; la próxima vez lo vuelve a pedir', () => {
    const o = { sin: [f] }, B = abrirBanco(o); B.abre(LAURA); B.corre(2); dibujo(B, f); assert.equal(B.PN.repasando(), true); assert.equal(recuerdo(B), null, 'castigó al teléfono por una mala señal'); assert.deepEqual(B.errores, []);
    assert.equal(B.doc.head.children.length, 0, 'dejó en la página los pedidos a medias');
    B.sale(); o.sin = []; B.abre(LAURA); B.lista(6); assert.ok(B.hero.classList.contains('j3-ya'), 'con señal tampoco volvió a intentarlo');
  }));

  JS.slice(1).forEach(f => test('llegó ' + f + ' de otra versión: no se arma nada', () => {
    const B = abrirBanco({ version: { [f]: '2027-01-01' } }); B.abre(LAURA); B.corre(2); dibujo(B, f); assert.equal(B.PN.repasando(), true);
  }));

  test('con mala señal espera cuatro segundos, no más; y lo que llega tarde no aparece de golpe', () => {
    const B = abrirBanco({ tarda: { 'pista-3d-mundos.js': 9000 } }); B.abre(LAURA); B.corre(3.4); assert.equal(B.PN.repasando(), false); assert.ok(B.clase('pista-abierta'));
    B.corre(1.4); dibujo(B, 'a los 4 s'); assert.equal(B.PN.repasando(), true); B.corre(8); dibujo(B, 'a los 12 s'); assert.equal(recuerdo(B), null);
    B.sale(); B.abre(LAURA); B.lista(2); assert.ok(B.hero.classList.contains('j3-ya'), 'la siguiente vez ya estaba todo y no la puso');
  });

  test('el teléfono le quita la tarjeta gráfica: vuelve el dibujo; la segunda vez ya no insiste', () => {
    const B = puesta(); B.caja.querySelector('canvas').dispara('webglcontextlost'); dibujo(B, 'la primera'); assert.equal(recuerdo(B), null);
    B.sale(); B.abre(LAURA); B.lista(6); assert.ok(B.hero.classList.contains('j3-ya'));
    /* a media carrera, con la app escondida detrás: todo vuelve a su sitio */
    B.corre(20, () => !B.estado.solo); B.juego.empezar(); B.corre(0.5); assert.ok(B.clase('j3-corriendo'));
    B.caja.querySelector('canvas').dispara('webglcontextlost'); dibujo(B, 'la segunda'); B.pasan(5); assert.equal(B.v.history.largo, 1, 'dejó un «atrás» de más');
    B.sale(); B.abre(LAURA); assert.equal(B.clase('pista-abierta'), false, 'volvió a insistir'); assert.equal(B.PN.repasando(), true);
  });

  test('va a saltos: se rinde, pero nunca a media carrera; prueba al otro día y, si se repite, en dos semanas', () => {
    const lento = guardado => { const B = puesta(LAURA, { guardado }); B.juego.empezar(); B.corre(0.5); B.corre(12, () => B.estado.modo !== 'corre' && B.estado.modo !== 'llego', 0.12);
    assert.ok(B.juego && B.juego.prueba.pintor.rendido, 'a 8 cuadros por segundo no se rindió'); assert.ok(B.clase('j3-corriendo'), 'le quitó el juego a media carrera');
    B.juego.salir(); B.corre(0.3, null, 0.12); dibujo(B, 'al salir'); return B; };
    dura(lento(alOtroDia(dura(lento(), 'lento', 1, 'la primera vez'))), 'lento', 14, 'la segunda vez');
  });

  test('va pésimo, un cuadro cada dos segundos: devuelve el dibujo en segundos, no en medio minuto', () => {
    const B = puesta(), t = B.corre(60, () => !B.hero.classList.contains('j3-ya'), 2);
    assert.ok(t <= 14, 'con la isla trabada tardó ' + t + ' s en volver al dibujo'); dibujo(B, 'a los ' + t + ' s'); dura(B, 'lento', 1, 'trabada');
    /* y un solo cuadro eterno no decide nada: ni que va lento, ni que bajar la nitidez no sirvió */
    const p = { ms40: [], suma: 0, malos: 0, lentos: 0, dpr: 2, rendido: false }, cuida = (n, ms) => { for (let i = 0; i < n; i++) B.v.Motor3D.Pintor.prototype.cuidar.call(p, ms); };
    cuida(1, 9000); cuida(40, 16); assert.equal(p.malos, 0, 'un cuadro eterno contó como lentitud'); assert.equal(p.dpr, 2);
    for (let i = 0; i < 200 && !p.prueba; i++) cuida(1, 30); assert.ok(p.prueba && p.dpr < 2, 'a 33 cuadros por segundo no probó a bajar la nitidez'); const baja = p.dpr;
    cuida(1, 4000); cuida(80, 16); assert.equal(p.dpr, baja, 'un tropezón le devolvió la nitidez a un teléfono que con menos iba bien'); assert.ok(!p.quieta && !p.rendido);
  });

  test('un tropezón no es ir lento: un segundo trabado, o volver de otra app, no la quita', () => {
    const B = puesta(); B.corre(2, null, 1); B.corre(3); assert.ok(B.juego && !B.juego.prueba.pintor.rendido);
    B.doc.hidden = true; B.corre(60, null, 5); B.doc.hidden = false; B.corre(3); assert.ok(B.juego && !B.juego.prueba.pintor.rendido, 'contó como lentitud el rato que la app estuvo en el fondo'); assert.ok(B.hero.classList.contains('j3-ya'));
  });

  test('si algo se rompe pintando: el dibujo, el error a la consola, y no insiste hasta recargar', () => {
    const B = puesta(); B.juego.prueba.mundo().globos = null; B.corre(0.2); dibujo(B, 'roto'); assert.equal(B.errores.length, 1); assert.equal(recuerdo(B), null);
    B.sale(); B.abre(LAURA); assert.equal(B.clase('pista-abierta'), false); assert.equal(B.PN.repasando(), true);
  });

  test('sin su puerta, o en un navegador viejo, la Pista es la de siempre', () => {
    [{ sinPuerta: true }, { sinCuadros: true }].forEach(o => { const B = abrirBanco(o); B.abre(LAURA); B.corre(1); assert.equal(B.clase('pista-abierta'), false); assert.ok(B.hero.querySelector('.pn-lienzo')); assert.deepEqual(B.pedidos, []); });
    const B = abrirBanco(); delete B.v.WebGLRenderingContext; assert.equal(B.puerta.puede(), false); const C = abrirBanco(); delete C.v.PointerEvent; assert.equal(C.puerta.puede(), false);
  });
});

/* ======================================================================== */
describe('5 · entrar, salir, y no dejar nada puesto', () => {

  test('salir de la pestaña antes de que llegue: no aparece en otra pantalla', () => {
    [0, 60, 200].forEach(ms => { const B = abrirBanco(); B.abre(LAURA); B.pasan(ms); B.sale(); B.corre(3); assert.equal(B.clase('pista-abierta'), false); assert.equal(B.cuerpo.querySelector('canvas'), null); assert.equal(plano(B.cuerpo), 'Inicio'); assert.deepEqual(B.errores, []); });
  });

  test('volver pronto: la misma isla, al instante y recorriendo otra vez', () => {
    const B = puesta(), J = B.juego; B.sale(); assert.equal(B.estado.viva, false); B.corre(5); B.abre(LAURA); assert.equal(B.juego, J); assert.ok(B.hero.classList.contains('j3-ya')); B.corre(0.3); assert.equal(B.estado.solo, true);
    /* y si la dejó mirando otro mundo, vuelve al suyo */
    B.corre(20, () => !B.estado.solo); J.viajar(4); B.corre(3); assert.equal(B.estado.mundo, 4); B.sale(); B.abre(LAURA); B.corre(1); assert.equal(B.estado.mundo, 2); limpio(B);
  });

  test('con otra garantía no se reutiliza la vieja: es otra isla', () => {
    const B = puesta(), J = B.juego; B.sale(); B.abre(con({ garantia: 645600, creditos: [cred('TG-10', 25600, '2026-12-31')].concat(LAURA.creditos) })); B.lista(6); assert.notEqual(B.juego, J); B.corre(20, () => !B.estado.solo); assert.equal(B.estado.f, B.PN.donde(645600).fraccion);
  });

  test('a los 15 segundos de haber salido suelta todo: oyentes, relojes y la tarjeta gráfica', () => {
    const B = abrirBanco(), v0 = B.oyentesVentana.length, d0 = B.oyentesDoc.length; B.abre(LAURA); B.lista(6); B.juego.empezar(); B.corre(1); const gl = B.gl;
    assert.ok(B.oyentesVentana.length > v0 && B.oyentesDoc.length > d0); B.sale(); assert.equal(gl.cuenta.perdida, false); B.corre(16);
    assert.equal(B.juego, null); assert.equal(gl.cuenta.perdida, true, 'no le devolvió la tarjeta al teléfono'); assert.equal(B.oyentesVentana.length, v0); assert.equal(B.oyentesDoc.length, d0); assert.deepEqual(B.mirones, []); assert.equal(B.v.history.largo, 1);
  });

  test('visitar los nueve mundos no llena la memoria: guarda tres y bota los demás', () => {
    const B = puesta(con({ garantia: 26000000 })), vivos = []; for (let i = 0; i < 9; i++) { B.juego.viajar(i); B.corre(2.2); assert.equal(B.estado.mundo, i); vivos.push(B.gl.cuenta.vivos); }
    assert.ok(Math.max(...vivos.slice(4)) <= vivos[3] + 8, 'cada mundo que mira se queda en la memoria: ' + vivos); limpio(B);
  });

  test('cambiar de personaje se hace en la misma isla, sin volver a armarla', () => {
    const B = puesta(), J = B.juego, letrero = B.caja.querySelector('.j3-chip').innerHTML; assert.equal(B.estado.quien, 'carro');
    B.local.tg_misiones_1 = JSON.stringify(Object.assign(JSON.parse(B.local.tg_misiones_1 || '{}'), { personaje: 'bus' })); B.abre(LAURA, false);
    assert.equal(B.juego, J, 'armó otra isla por cambiar de personaje'); assert.equal(B.estado.quien, 'bus'); assert.ok(B.hero.classList.contains('j3-ya')); assert.notEqual(B.caja.querySelector('.j3-chip').innerHTML, letrero); B.corre(1); assert.equal(B.estado.solo, false, 'repintar no es volver a entrar'); limpio(B);
  });

  test('el botón de su título no repite el id del que quedó debajo, en el dibujo', () => {
    const B = puesta(); assert.equal(B.cuerpo.querySelectorAll('#miTitulo').length, 1); assert.equal(B.cuerpo.querySelectorAll('#miTitulo3d').length, 1); assert.ok(B.caja.querySelector('#miTitulo3d'));
  });
});

/* ======================================================================== */
describe('6 · los mandos', () => {

  test('con una hoja encima la isla se queda quieta, y sigue al cerrarla', () => {
    const B = puesta(); B.PN.abrir('plata'); assert.equal(B.estado.viva, false); const T = B.estado.T; B.corre(2); assert.equal(B.estado.T, T); B.PN.cerrar(); B.corre(1); assert.ok(B.estado.T > T);
    /* y si la hoja ya estaba abierta cuando la isla llegó, espera */
    const C = abrirBanco(); C.abre(LAURA); C.PN.abrir('plata'); C.corre(2); assert.ok(C.hero.classList.contains('j3-ya')); assert.equal(C.estado.viva, false); C.PN.cerrar(); C.corre(0.3); assert.equal(C.estado.solo, true, 'al cerrar la hoja no recorrió');
  });

  test('corriendo, «atrás» sale de la carrera y no de la app; la equis y Escape también', () => {
    const salidas = [B => B.v.history.back(), B => B.caja.querySelector('.j3-salir').click(), B => B.doc.body.dispara('keydown', { key: 'Escape' })];
    salidas.forEach((sal, i) => { const B = puesta(); B.juego.empezar(); assert.equal(B.v.history.largo, 2); assert.ok(B.clase('j3-corriendo')); B.corre(0.5); sal(B); B.pasan(5); assert.equal(B.estado.modo, 'isla', 'no salió (' + i + ')'); assert.equal(B.clase('j3-corriendo'), false); assert.equal(B.v.history.largo, 1, 'la próxima vez que toque «atrás» no pasaría nada (' + i + ')'); assert.equal(B.estado.f, B.PN.donde(620000).fraccion); });
    /* en la isla, «atrás» es de la app: el juego no lo mira */
    const B = puesta(); B.v.dispara('popstate', {}); assert.equal(B.estado.modo, 'isla');
  });

  test('«Verlo en la pista» antes de que la isla llegue: corre apenas llega, y el del dibujo no arranca', () => {
    const B = abrirBanco({ tarda: { 'pista-3d-juego.js': 1500 } }); B.abre(LAURA); B.corre(0.2); assert.equal(B.PN.repasar(true), true); assert.equal(B.PN.repasando(), false); B.lista(6); B.corre(5, () => B.estado.modo === 'corre'); assert.equal(B.estado.modo, 'corre'); assert.equal(B.estado.mundo, 0);
    /* y si al final no llega, lo corre el dibujo: lo pidió */
    const C = abrirBanco({ sin: ['pista-3d-juego.js'] }); C.abre(LAURA, false); C.pasan(45); assert.equal(C.PN.repasar(true), true); C.corre(1); assert.equal(C.PN.repasando(), true);
  });

  test('las flechas son de la página, hasta que esté jugando', () => {
    const B = puesta(), t = (key, x) => B.doc.body.dispara('keydown', Object.assign({ key }, x)); assert.ok(!t('ArrowUp').parado); assert.equal(B.estado.modo, 'isla', 'bajar la página con el teclado arrancó la carrera');
    B.caja.dispara('pointerenter', { pointerType: 'mouse' }); assert.ok(t('ArrowUp').parado); assert.equal(B.estado.modo, 'corre'); B.corre(1); t('ArrowLeft'); B.corre(0.4); assert.ok(B.estado.lat < 0); B.doc.body.dispara('keyup', { key: 'ArrowLeft' });
    /* escribiendo en un campo, las letras son letras */
    const C = puesta(); C.caja.dispara('pointerenter', { pointerType: 'mouse' }); t.call(null, 'w'); C.doc.body.dispara('keydown', { key: 'w', target: { tagName: 'INPUT' } }); assert.equal(C.estado.modo, 'isla');
  });

  test('con teclado o lector de pantalla un solo toque corre la vuelta entera', () => {
    const B = puesta(), b = B.caja.querySelector('.j3-pedal'); assert.match(b.getAttribute('aria-label'), /^Acelera/); b.dispara('click', { detail: 0 }); assert.equal(B.estado.auto, true); B.corre(60, () => B.estado.modo === 'llego'); assert.equal(B.estado.modo, 'llego');
    /* el toque de un dedo ya lo atendió pointerdown: no cuenta dos veces */
    const C = puesta(); C.caja.querySelector('.j3-pedal').dispara('click', { detail: 1 }); assert.equal(C.estado.modo, 'isla');
    B.caja.querySelectorAll('button').forEach(x => assert.ok(x.getAttribute('aria-label') || plano(x), 'un botón sin nombre: ' + x.className)); assert.match(B.caja.querySelector('canvas').getAttribute('aria-label'), /Bronce/);
  });

  test('quien toca el pedal y lo suelta se entera de que hay que dejarlo hundido', () => {
    const dice = B => { const n = B.caja.querySelector('.j3-grito'); return n.classList.contains('j3-si') ? plano(n) : ''; };
    const B = puesta(); dedo(B, 'pointerdown'); B.corre(0.1); dedo(B, 'pointerup'); assert.equal(B.estado.modo, 'corre'); let vio = '';
    B.corre(4, () => { if (/Deja el dedo puesto en «Acelera»/.test(dice(B))) vio = dice(B); return !!vio; }); assert.ok(vio, 'se quedó quieto sin decirle nada');
    dedo(B, 'pointerdown'); B.corre(3.2); assert.equal(dice(B).includes('Deja'), false, 'ya va andando y se lo sigue diciendo');
    /* a quien lo deja hundido desde el comienzo no se le dice nunca */
    const C = puesta(); let mal = false; dedo(C, 'pointerdown'); C.corre(60, () => { mal = mal || /Deja el dedo/.test(dice(C)); return C.estado.modo === 'llego'; }); assert.equal(mal, false); limpio(C);
    /* con ratón, las palabras del ratón */
    const D = puesta(LAURA, { raton: true, ancho: 1000, alto: 900 }); let raton = ''; dedo(D, 'pointerdown'); D.corre(0.1); dedo(D, 'pointerup'); D.corre(4, () => { if (/Deja/.test(dice(D))) raton = dice(D); return !!raton; }); assert.equal(raton, 'Deja hundido «Acelera», o la flecha ↑');
  });

  test('en un teléfono bajito, al entrar la página baja lo justo para que se vea el pedal; si ya la movieron, no', () => {
    /* la isla mide el 60 % del alto (así la mide el banco) y arriba tiene el nombre y las pestañas */
    const queda = (alto, arriba, antes, entrando) => { const B = abrirBanco({ ancho: 360, alto, arriba }); B.v.scrollY = antes; B.abre(LAURA, entrando); B.lista(6); assert.ok(B.hero.classList.contains('j3-ya')); return B.v.scrollY; };
    assert.equal(queda(568, 300, 0, true), 300 + 341 - (568 - 8)); assert.equal(queda(844, 212, 0, true), 0, 'donde ya cabe no se mueve nada'); assert.equal(queda(568, 300, 40, true), 40, 'ya la había movido la persona'); assert.equal(queda(568, 300, 0, false), 0, 'al repintarla (cambió de personaje, cerró una hoja) no se mueve');
    /* acostado no cabe entera: sube hasta el borde de arriba, y no se pasa */
    const B = abrirBanco({ ancho: 700, alto: 300, arriba: 215 }); B.abre(LAURA, true); B.lista(6); assert.equal(B.v.scrollY, Math.round(Math.min(215 + 180 - 292, 207)));
    /* y volver a la pestaña, con la isla ya armada, también la acomoda */
    const C = abrirBanco({ ancho: 360, alto: 568, arriba: 300 }); C.abre(LAURA); C.lista(6); C.sale(); C.v.scrollY = 0; C.abre(LAURA); C.pasan(60); assert.ok(C.v.scrollY > 0, 'al volver quedó el pedal debajo de la barra');
  });

  test('la rueda del ratón mueve la página; solo el pellizco del portátil acerca la isla', () => {
    const B = puesta(LAURA, { raton: true, ancho: 1000, alto: 900 }), l = B.caja.querySelector('canvas'), o = B.juego.prueba.orbita, z = o.z; assert.ok(!l.dispara('wheel', { deltaY: 200, ctrlKey: false }).parado); assert.equal(o.z, z); assert.ok(l.dispara('wheel', { deltaY: -200, ctrlKey: true }).parado); assert.ok(o.z < z); for (let i = 0; i < 40; i++) l.dispara('wheel', { deltaY: -900, ctrlKey: true }); assert.ok(o.z >= 0.5, 'se metió dentro de la isla');
  });

  test('si la ventana pierde el foco con el pedal hundido, no sigue acelerando sola', () => {
    const B = puesta(); dedo(B, 'pointerdown'); B.corre(1.6); const v = B.estado.v; assert.ok(v > 3); B.v.dispara('blur'); B.corre(1); assert.ok(B.estado.v < v);
  });

  test('tocar las cosas hace algo, y nunca cambia dónde va', () => {
    const B = puesta(), f = B.estado.f, J = B.juego.prueba; for (let x = 10; x < 390; x += 38) for (let y = 60; y < 460; y += 40) { if (B.estado.mundo !== 2 || B.estado.modo !== 'isla') { B.juego.salir(); B.juego.viajar(2); B.corre(2); } J.tocar(x, y); B.corre(0.1); }
    B.corre(3); if (B.estado.mundo !== 2) { B.juego.viajar(2); B.corre(2); } assert.equal(B.estado.f, f); limpio(B);
  });
});


/* ======================================================================== */
describe('6b · la llegada se ve en cualquier pantalla', () => {
  /* Corre el último pedacito y deja pasar la fiesta: queda «Te faltan…», con quien
     corre y, más adelante, dónde queda con el pago que viene. */
  function llegada(ancho, alto, garantia, suma) {
    const B = puesta(con({ garantia, pendiente: { suma, fecha: '2026-12-31' } }), { ancho, alto }), J = B.juego.prueba;
    B.juego.empezar(); J.pone(Math.max(0.004, B.PN.donde(garantia).fraccion - 0.02)); J.pedal(true); B.corre(30, () => B.estado.modo === 'llego'); J.pedal(false); B.corre(8);
    assert.equal(B.estado.modo, 'llego'); assert.match(plano(B.caja.querySelector('.j3-grito')), /^Te faltan/); return B;
  }
  /* bajito, de los comunes, acostado, y dos computadores */
  const PANTALLAS = [[320, 568], [360, 640], [390, 844], [844, 390], [1024, 768], [1440, 900]];
  /* al salir, a media curva, casi en la meta, y en un mundo donde el pago mueve poco */
  [[20000, 16000], [470000, 40000], [620000, 25600], [790000, 25600], [5300000, 240000]].forEach(([garantia, suma]) => test('con ' + COP(garantia) + ' se ve quien corre, a dónde llega con su pago y las dos cifras, sin taparse', () => {
    PANTALLAS.forEach(([ancho, alto]) => {
      const B = llegada(ancho, alto, garantia, suma), J = B.juego.prueba, yo = J.yo(), donde = ancho + '×' + alto, W = B.v.Mundos3D, R = J.mundo().ruta, D = B.v.Pista3D.datos({ d: con({ garantia, pendiente: { suma, fecha: '2026-12-31' } }), e: B.PN.donde(garantia), rec: [], mi: null });
      const s = J.pantalla([yo.p[0], yo.p[1] + 0.7, yo.p[2]]); assert.ok(s[2] > 0 && s[0] > ancho * 0.12 && s[0] < ancho * 0.88 && s[1] > alto * 0.3 && s[1] < alto * 0.92, 'quien corre se salió de la pantalla en ' + donde + ': ' + s);
      const q = W.enRuta(R, D.fantasma.f).p, g = J.pantalla([q[0], q[1] + 0.7, q[2]]); assert.ok(g[2] > 0 && g[0] > 6 && g[0] < ancho - 6 && g[1] > 90 && g[1] < alto, 'no se ve a dónde llega con su pago en ' + donde + ': ' + g);
      /* la etiqueta azul va debajo de la cifra: 86 de arriba, 110 de alto, 28 ella y un respiro */
      const azul = B.caja.querySelector('.j3-azul'), y = /px,(-?[\d.]+)px/.exec(azul.style.transform); assert.ok(azul.style.opacity !== 0 && y && +y[1] >= 86 + 110 + 28, 'la etiqueta azul tapa la cifra en ' + donde + ': ' + azul.style.transform);
      /* en el teléfono, su placa (con su nombre) no queda debajo del pedal, un círculo de 112 a 44 del borde, ni de «Otra vuelta» */
      if (ancho < alto) [-0.8, -0.4, 0, 0.4, 0.8].forEach(l => [0.55, 0.9, 1.25].forEach(h => {
        const z = J.pantalla([0, 1, 2].map(n => yo.p[n] - yo.t[n] * 1.3 + yo.l[n] * l + (n === 1 ? h : 0))), x = z[0] - (ancho - 100), y = z[1] - (alto - 90);
        assert.ok(Math.hypot(x, y) > 56 && !(Math.abs(x) < 46 && y > -84 && y < -64), 'el pedal tapa su nombre en ' + donde + ': ' + z.map(Math.round));
      }));
      limpio(B);
    });
  }));
});

/* ======================================================================== */
describe('6c · ningún letrero se lee encima de otro', () => {
  /* Casi todos dicen plata: «+$20.000» sobre «+$25.600» se lee como una cifra que no
     existe. Lo que sube y lo que crece la que salta se lee de la hoja, no de aquí. */
  const SALTO = /@keyframes j3-salta\{(.*)\}/.exec(CSS)[1], mayor = re => Math.max(...[...SALTO.matchAll(re)].map(m => +m[1]));
  const SUBE = mayor(/translate\(-50%,-(\d+)%\)/g) / 100, CRECE = mayor(/scale\(([\d.]+)\)/g);
  const choca = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1;

  /* todo lo que se alcanza a leer en este cuadro: [qué dice, su caja, si es fijo] */
  function seLee(B, desde) {
    const L = [], c = B.caja, T = B.estado.T, centro = (e, fijo) => { const m = B.ancho / 2, a = e.offsetWidth / 2; L.push([plano(e), [m - a, e.offsetTop, m + a, e.offsetTop + e.offsetHeight], fijo]); };
    c.querySelectorAll('.j3-marca').forEach(m => { if (+m.style.opacity !== 1) return; const t = /translate\((-?[\d.]+)px,(-?[\d.]+)px\)( translateY\(-100%\))?/.exec(m.style.transform), x = +t[1], y = +t[2] - (t[3] ? m.offsetHeight : 0); L.push([plano(m), [x, y, x + m.offsetWidth, y + m.offsetHeight]]); });
    c.querySelectorAll('.j3-salta').forEach(e => { if (!desde.has(e)) desde.set(e, T); if (e.classList.contains('j3-va') || T - desde.get(e) > 0.8) return; const x = parseFloat(e.style.left), y = parseFloat(e.style.top), a = e.offsetWidth * CRECE / 2; L.push([plano(e), [x - a, y - e.offsetHeight * SUBE, x + a, y]]); });
    if (B.estado.modo === 'corre') centro(c.querySelector('.j3-tablero'), true);
    const g = c.querySelector('.j3-grito'); if (g.classList.contains('j3-si')) centro(g, true);
    if (B.estado.modo !== 'isla') { const p = c.querySelector('.j3-pedal').getBoundingClientRect(); L.push(['el pedal', [p.left, p.top, p.right, p.bottom], true]); }
    return L;
  }

  /* Del común, chiquito, y acostado. Una con todo lo que puede salir a la vez; otra a un pago de Plata, con el
     letrero azul de dos renglones; y una que apenas entró a Bronce: recoge pagos mientras sigue el aviso de cómo se maneja */
  const APENAS = con({ garantia: 460000, creditos: LAURA.creditos.map(x => Object.assign({}, x, { garantia: 10000 })) });
  [[390, 780], [320, 568], [844, 390]].forEach(([ancho, alto]) => test('en ' + ancho + '×' + alto + ': girando la isla, corriendo hasta el final y de vuelta', () => {
    let esperaron = 0, juntos = 0;
    [LAURA, con({ garantia: 790000 }), APENAS].forEach(d => {
      const B = puesta(d, { ancho, alto }), J = B.juego.prueba, desde = new Map(), antes = new Map();
      let modo = B.estado.modo, cambio = -9;
      const mira = () => {
        const L = seLee(B, desde); if (L.length > 1) juntos++;
        /* al entrar a la carrera y al volver, el pedal y la cabeza van resbalando a su sitio: mientras tanto, ninguno */
        if (B.estado.modo !== modo) { modo = B.estado.modo; cambio = B.estado.T; }
        if (modo !== 'llego' && B.estado.T - cambio < 0.4) assert.equal(B.caja.querySelectorAll('.j3-marca').filter(m => +m.style.opacity === 1).length, 0, 'salió un letrero con la pantalla todavía acomodándose, al pasar a «' + modo + '»');
        L.forEach((a, i) => L.slice(i + 1).forEach(b => { if (!(a[2] && b[2])) assert.ok(!choca(a[1], b[1]), ancho + '×' + alto + ', ' + B.estado.modo + ': «' + a[0] + '» y «' + b[0] + '» uno encima del otro · ' + JSON.stringify([a[1], b[1]].map(x => x.map(Math.round)))); }));
        /* el que espera sigue andando, escondido */
        B.caja.querySelectorAll('.j3-marca').forEach(m => { const t = m.style.transform; if (m.style.opacity === 0 && antes.has(m) && antes.get(m) !== t) esperaron++; antes.set(m, t); });
      };
      B.corre(6, () => { J.orbita.g += 0.045; J.orbita.sueltoEn = 1e9; mira(); });
      B.juego.empezar(); J.pedal(true); B.corre(60, () => { mira(); return B.estado.modo === 'llego'; }); assert.equal(B.estado.modo, 'llego'); J.pedal(false); B.corre(6, mira);
      B.juego.salir(); B.corre(3, mira); limpio(B);
    });
    assert.ok(juntos > 300, 'casi nunca hubo dos a la vez: no está mirando nada (' + juntos + ')'); assert.ok(esperaron > 0, 'ninguno tuvo que esperar: no está mirando nada');
  }));

  test('y al tocar un pago en la isla, gírela como la gire, su cifra no pasa por el nombre del mundo', () => {
    [[390, 780], [844, 390]].forEach(([ancho, alto]) => {
      const B = puesta(LAURA, { ancho, alto }), J = B.juego.prueba, c = B.caja.querySelector('.j3-cual').getBoundingClientRect(), piso = c.bottom - B.caja.getBoundingClientRect().top; let vio = 0, pasaba = 0;
      for (let g = 0; g < 6.3; g += 0.35) {
        J.orbita.g = g; J.orbita.sueltoEn = 1e9; B.corre(1.6);   // que la cámara llegue, y que se vaya la de antes
        for (let i = 0; J.piedra(i); i++) {
          const p = J.piedra(i), s = J.pantalla([p[0], p[1] + 0.2, p[2]]), n = J.pantalla([p[0], p[1] + 1.6, p[2]]); J.tocar(s[0], s[1]);
          const e = B.caja.querySelectorAll('.j3-salta').pop(); if (!e || !/^\+/.test(plano(e))) continue; vio++;
          const a = e.offsetWidth * CRECE / 2, sube = e.offsetHeight * SUBE; if (n[0] - a < c.right && n[1] - sube < piso) pasaba++;
          assert.ok(parseFloat(e.style.left) - a >= c.right || parseFloat(e.style.top) - sube >= piso, ancho + '×' + alto + ', girada ' + g.toFixed(2) + ': ' + plano(e) + ' sube hasta ' + Math.round(parseFloat(e.style.top) - sube));
        }
      }
      assert.ok(vio > 20 && pasaba > 0, 'ninguna iba a pasar por ahí: no está mirando nada (' + vio + ', ' + pasaba + ')');
    });
  });
});

/* ======================================================================== */
describe('7 · «menos movimiento»: se corre igual, pero nada se mueve solo', () => {

  test('no recorre solo, no destella, no vibra, no sacude; y el pedal funciona', () => {
    const B = abrirBanco({ quieto: true }); B.abre(LAURA); B.lista(6); assert.equal(B.estado.solo, false); assert.equal(B.estado.f, B.PN.donde(620000).fraccion); assert.equal(B.PN.repasando(), false);
    const ojos = [], pin = B.juego.prueba.pintor, de = pin.cuadro; pin.cuadro = function (c) { ojos.push(c.ojo.map(n => n.toFixed(4)).join()); return de.apply(this, arguments); };
    B.corre(12); assert.equal(new Set(ojos).size, 1, 'la isla se mece sola');
    /* ni un globo, ni una bandera, ni el público, ni el aro de «aquí vas»: dos cuadros seguidos son el mismo */
    const cuadros = new Set(); pin.cuadro = function (c, amb, P, L, ch) { cuadros.add(JSON.stringify([c.ojo, c.t, c.fiesta, P.map(x => [Array.from(x.m), x.alfa]), L.map(x => [Array.from(x.m), x.k]), ch.map(x => [x.x, x.y, x.z, x.a])])); return de.apply(this, arguments); };
    B.corre(5); assert.equal(cuadros.size, 1, 'algo se mueve solo en la isla'); pin.cuadro = de;
    let destello = false; B.juego.viajar(1); B.corre(2, () => { destello = destello || B.caja.querySelector('.j3-destello').classList.contains('j3-si'); }); assert.equal(B.estado.mundo, 1); assert.equal(destello, false);
    dedo(B, 'pointerdown'); B.corre(60, () => { destello = destello || B.caja.querySelector('.j3-destello').classList.contains('j3-si'); return B.estado.modo === 'llego'; }); assert.equal(B.estado.modo, 'llego'); assert.equal(B.estado.mundo, 2); assert.equal(destello, false); assert.equal(B.vibro, undefined, 'vibró'); limpio(B);
  });

  test('la hoja de estilos lo respeta', () => { assert.match(CSS, /@media \(prefers-reduced-motion:reduce\)\{\.j3-hueco,\.j3 \*\{animation:none!important;transition:none!important\}\}/); });
});

/* ======================================================================== */
describe('8 · es crédito: lo que el juego no puede decir', () => {
  /* todo lo que se alcanza a leer, en todas las pantallas del juego, y lo que
     dice un lector de pantalla */
  const textos = new Set(), oye = B => { textos.add(plano(B.caja)); B.caja.todos(n => n.getAttribute('aria-label')).forEach(n => textos.add(n.getAttribute('aria-label'))); };
  [[LAURA, 'carro'], [con({ garantia: 790000 }), 'moto'], [con({ garantia: 0, creditos: [], pendiente: null }), 'bici'], [con({ garantia: 12000, creditos: [cred('TG-1', 12000, '2026-12-15')], pendiente: { suma: 9000, fecha: '' } }), 'pie'], [con({ garantia: 26000000 }), 'bus']].forEach(([d, personaje]) => {
    const B = puesta(d, { guardado: { tg_misiones_1: JSON.stringify({ personaje }) } }); oye(B);
    for (let i = 0; i < 9; i++) { B.juego.viajar(i); B.corre(2.2); oye(B); }
    B.juego.viajar(B.PN.donde(d.garantia).i); B.corre(2.2); for (let x = 20; x < 380; x += 45) for (let y = 80; y < 440; y += 50) { B.juego.prueba.tocar(x, y); oye(B); }
    B.corre(3); B.juego.viajar(Math.max(0, B.PN.donde(d.garantia).i - 1)); B.corre(3); dedo(B, 'pointerdown'); let k = 0; B.corre(90, () => { if (++k % 6 === 0) oye(B); return B.estado.modo === 'llego'; }); dedo(B, 'pointerup'); B.corre(7, () => { if (++k % 6 === 0) oye(B); }); limpio(B);
  });
  const todos = [...textos];

  test('se oyó de verdad: hay textos de la isla, de la carrera y de la llegada', () => {
    assert.ok(todos.length > 60); ['de garantía hoy', 'Te faltan', 'Aquí estás', 'Empieza en', '¡Pasaste a', 'Ya lo pasaste', 'Tu primer pago te mueve de aquí', 'Pedalea', 'Corre', 'Otra vuelta', 'en la fecha'].forEach(s => assert.ok(todos.some(t => t.includes(s)), 'no salió nunca «' + s + '»'));
  });
  test('nada invita a pedir', () => todos.forEach(t => assert.equal(/\bped[ií]|\bpide\b|\bpidas\b|solicit|pr[eé]sta|cr[eé]dito|más cupo|sube tu cupo/i.test(t), false, t)));
  test('la garantía no es plata del cliente, y el juego no reparte nada', () => todos.forEach(t => assert.equal(/\bplata\b/.test(t) || /ahorr|\bsaldo\b|moneda|billetera|dinero|premio|regalo|bono|rifa|sorteo|punto|r[eé]cord/i.test(t), false, t)));
  test('sin porcentajes, sin compararlo con nadie', () => todos.forEach(t => assert.equal(/%|por ciento|invitad|referid|ranking|puesto \d|otros clientes|mejor que/i.test(t), false, t)));
  test('«te faltan» solo sale del mundo que sigue, y es la cifra de la página', () => todos.filter(t => /Te faltan/.test(t)).forEach(t => assert.match(t, /Te faltan \$[\d.]+ de garantía para pasar a /)));
  test('ni un «undefined», ni un «NaN», ni una etiqueta a la vista', () => todos.forEach(t => assert.equal(/undefined|NaN|null|\[object|[<>]/.test(t), false, t)));
  test('nada suena', () => JS.forEach(f => assert.equal(/Audio|\.play\(|speechSynthesis/.test(fuente(f)), false, f)));

  test('un nombre con código adentro se lee, no se ejecuta', () => {
    const B = puesta(con({ nombre: '<img src=x onerror=alert(1)>"&' })); B.corre(2); assert.equal(B.caja.querySelector('img'), null); limpio(B);
  });
});

/* ======================================================================== */
describe('9 · los nueve mundos y los cinco que corren', () => {
  const B = abrirBanco(); JS.slice(1).forEach(f => { if (!B.v.Juego3D || f !== 'pista-3d-juego.js') B.correr(f); });
  const W = B.v.Mundos3D, PJ = B.v.Personajes3D, PN = B.PN, NIVELES = Object.keys(PN.MUNDOS), entero = {};
  const sanos = (que, d) => { for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) assert.fail(que + ': un número roto en ' + i); };
  NIVELES.forEach(n => { entero[n] = W.construir(n, { cosas: 12, arbol: true }); });

  test('los mundos son los del motor, y cada uno se arma con sus 12 cosas y el árbol', () => {
    assert.deepEqual(NIVELES, M.NIVELES); NIVELES.forEach(n => { const m = entero[n]; sanos(n, m.datos); sanos(n + ' (fondo)', W.fondo(n, 'plata')); assert.equal(m.cosas, 12); assert.equal(W.porVenir(m), null, 'con las doce puestas ya no sigue nada'); });
  });

  test('la tabla de cuántas cosas caben dice lo mismo que buscarlas', () => {
    NIVELES.forEach(n => assert.equal(PN.cuantosSitios(n), PN.sitios(n).length, n + ': la isla cambió y la tabla CUANTOS de pista-niveles.js no'));
  });

  test('pesan lo que mueve un teléfono barato: menos de 20.000 caras cada uno', () => {
    NIVELES.forEach(n => { const caras = entero[n].datos.length / 36; assert.ok(caras > 5000 && caras < 20000, n + ': ' + caras); });
  });

  test('nada construido queda parado en la pista, ni encima de otra cosa', () => {
    NIVELES.forEach(n => { const s = entero[n].sitios; assert.equal(s.length, 13, n); s.forEach((p, i) => { assert.ok(W.cerca(entero[n].ruta, p[0], p[2]) > W.ANCHO, n + ': la cosa ' + i + ' tapa la pista'); s.forEach((q, j) => { if (j > i) assert.ok(Math.hypot(p[0] - q[0], p[2] - q[2]) > 1.5, n + ': las cosas ' + i + ' y ' + j + ' están una encima de otra'); }); }); });
  });

  test('una estrella más pone UNA cosa más y no mueve las otras', () => {
    ['hierro', 'bronce', 'misterio'].forEach(n => { let antes = 0; for (let c = 0; c <= 12; c++) { const m = W.construir(n, { cosas: c }); assert.ok(c === 0 || m.datos.length > antes, n + ': la cosa ' + c + ' no se ve'); antes = m.datos.length; assert.deepEqual(m.sitios, entero[n].sitios); if (c < 12) sanos(n, W.porVenir(m)); } });
  });

  test('el mismo mundo sale igual todas las veces: no cambia de un día para otro', () => {
    ['aluminio', 'oro'].forEach(n => assert.deepEqual(Buffer.from(W.construir(n, { cosas: 12, arbol: true }).datos.buffer), Buffer.from(entero[n].datos.buffer)));
  });

  test('la pista se cierra, y recorrerla no da saltos', () => {
    NIVELES.forEach(n => { const R = entero[n].ruta; let largo = 0; for (let i = 0; i < 400; i++) { const a = W.enRuta(R, i / 400), b = W.enRuta(R, (i + 1) / 400), d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]); sanos(n, a.p.concat(a.t, a.l)); assert.ok(d < R.largo / 400 * 1.6, n + ': un salto en ' + i); largo += d; } assert.ok(Math.abs(largo - R.largo) < R.largo * 0.02, n + ': mide ' + largo + ' y dice ' + R.largo); });
  });

  test('los cinco caben en la pista, y su nombre se escribe venga como venga', () => {
    assert.deepEqual([...PJ.CUALES], ['carro', 'moto', 'bici', 'bus', 'pie']); assert.deepEqual([...PJ.CUALES].sort(), B.v.Misiones.PERSONAJES.map(p => p[0]).sort(), 'la hoja ofrece un personaje que la isla no sabe dibujar');
    PJ.CUALES.forEach(c => ['Laura', 'Íñigo', 'María Fernanda de los Ángeles', 'Ñ', '', null, '李伟', '😀', '<b>x</b>'].forEach(nombre => {
      const V = PJ.hacer(c, nombre); let ancho = 0; Object.keys(V.piezas).forEach(k => { const d = V.piezas[k]; sanos(c + '/' + k, d); if (k === 'cuerpo') for (let i = 0; i < d.length; i += 12) ancho = Math.max(ancho, Math.abs(d[i + 2])); });
      assert.ok(ancho * 0.94 < W.ANCHO - 0.3, c + ' se sale de la pista'); assert.equal(V.cual, c); assert.ok(V.alto > 1 && V.isla > 1);
    }));
    assert.equal(PJ.hacer('avión', 'Ana').cual, 'carro', 'un personaje que no existe deja la pista sin nadie');
  });

  test('sin motor no hay llama: ni la bici ni quien va a pie', () => { ['bici', 'pie'].forEach(c => assert.equal(PJ.hacer(c, 'Ana').fuego, null)); ['carro', 'moto', 'bus'].forEach(c => assert.ok(PJ.hacer(c, 'Ana').fuego)); });
});

/* ======================================================================== */
describe('10 · lo que llega al teléfono', () => {

  test('la página baja SOLO la puerta; lo demás lo trae ella cuando abren la Pista', () => {
    assert.equal((SOCIO.match(/<script src="pista-3d\.js(\?v=\d+)?"><\/script>/g) || []).length, 1); assert.equal(/<script[^>]+src="pista-3d-|<link[^>]+href="pista-3d/.test(SOCIO), false, 'los cuatro pesados bajan aunque nadie abra la Pista');
    assert.ok(SOCIO.indexOf('src="pista-3d.js') > SOCIO.indexOf('src="misiones.js') && SOCIO.indexOf('src="misiones.js') > SOCIO.indexOf('src="pista-niveles.js'));
    assert.ok(fs.statSync(path.join(RAIZ, 'app/pista-3d.js')).size < 16000, 'la puerta la baja todo el mundo: tiene que ser chiquita');
  });

  test('sw.js los precarga con la MISMA dirección con que se piden: sin señal también abre', () => {
    const B = abrirBanco(), lista = B.puerta.ARCHIVOS.concat(B.puerta.HOJA, /src="(pista-3d\.js[^"]*)"/.exec(SOCIO)[1]); assert.equal(lista.length, 6);
    lista.forEach(f => assert.ok(SW.includes("'app/" + f + "'"), 'sw.js no precarga app/' + f)); assert.equal((SW.match(/'app\/pista-3d[^']*'/g) || []).length, 6);
  });

  test('los cinco dicen la misma versión, y cada uno firma su llegada una vez', () => {
    const v = JS.map(f => (/var VERSION = '(\d{4}-\d\d-\d\d)'/.exec(fuente(f)) || [])[1]); assert.ok(v[0]); assert.deepEqual(new Set(v).size, 1, 'versiones distintas: ' + v + '. La puerta no armaría nada');
    JS.forEach(f => assert.equal((fuente(f).match(/window\.TG_LLEGARON = window\.TG_LLEGARON \|\| \{\}/g) || []).length, 1, f + ' no firma, o firma dos veces'));
  });

  test('pesan menos de 85 KB por la red, y no traen nada de afuera', () => {
    const todo = JS.map(fuente).concat(CSS), kb = todo.reduce((t, s) => t + zlib.gzipSync(s, { level: 9 }).length, 0) / 1024; assert.ok(kb < 85, kb.toFixed(1) + ' KB');
    todo.forEach(s => { const sin = s.replace(/\/\*[\s\S]*?\*\//g, ''); assert.equal(/https?:\/\/(?!www\.w3\.org)|\bfetch\(|XMLHttpRequest|new Image|@import|url\(|\beval\(|WebSocket|sendBeacon/.test(sin), false); });
  });

  test('los toques van con oyentes, no con onclick escrito en el HTML', () => JS.forEach(f => assert.equal(/\son[a-z]+="/.test(fuente(f)), false, f)));
});

/* ======================================================================== */
describe('11 · la hoja de estilos', () => {
  const sin = CSS.replace(/\/\*[\s\S]*?\*\//g, '');

  test('avisa que llegó, y la puerta lo pregunta', () => { assert.match(CSS, /:root\{--j3-listo:1\}/); assert.match(fuente('pista-3d.js'), /getPropertyValue\('--j3-listo'\)/); });

  test('lo que no es suyo solo lo toca con la pista abierta o corriendo', () => {
    (sin.match(/[^{}]+(?=\{)/g) || []).forEach(s => s.split(',').map(x => x.trim()).filter(x => x && !/^@|^\d+%$|^(from|to|:root)$/.test(x)).forEach(x => assert.ok(/^\.j3|^html\.(pista-abierta|j3-corriendo)/.test(x), 'una regla suelta: ' + x)));
  });

  test('toda clase j3- que sale en la pantalla tiene su regla', () => {
    const usa = new Set(), regla = new Set((sin.match(/\.j3[\w-]*/g) || []).map(c => c.slice(1))); const B = puesta(con({ garantia: 790000 })), mira = () => B.cuerpo.todos(n => /j3/.test(n.className)).forEach(n => n.className.split(/\s+/).forEach(c => { if (/^j3/.test(c)) usa.add(c); }));
    mira(); B.juego.viajar(5); B.corre(2.2, () => { mira(); }); B.juego.viajar(1); B.corre(2.2); dedo(B, 'pointerdown'); B.corre(60, () => { mira(); return B.estado.modo === 'llego'; }); B.corre(6, () => { mira(); });
    /* estas dicen en qué va, y no cambian cómo se ve */
    ['j3-meta', 'j3-paso', 'j3-tit'].forEach(c => usa.delete(c)); usa.forEach(c => assert.ok(regla.has(c), 'la clase ' + c + ' no tiene estilo'));
  });

  test('sin rojo ni ámbar, y sin lo que un teléfono viejo no entiende', () => {
    assert.equal(/--rojo|--ambar|--mora|--peligro|\bred\b|orange/i.test(sin), false); assert.equal(/\binset:|color-mix|:has\(|@container|aspect-ratio/.test(sin), false);
    /* el alto se dice primero como lo entiende cualquiera, y después con svh */
    assert.match(sin, /height:470px;height:clamp\([^;]*vh[^;]*;height:clamp\([^;]*svh/);
  });

  test('lo que se lee suelto sobre el mundo lleva su filo oscuro: el dorado sobre un templo claro se lavaba', () => {
    const regla = q => (new RegExp('(?:^|\\})\\s*' + q.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}').exec(sin) || [])[1] || '', sombra = q => (/text-shadow:([^;]*)/.exec(regla(q)) || [])[1] || '';
    /* el filo: cerrado por los ocho lados, sin difuminar, y del color más oscuro */
    const filo = (/--j3-filo:([^;]*)/.exec(sin) || [])[1] || '', lados = filo.split(',').map(x => /^(-?[\d.]+)(?:px)? (-?[\d.]+)(?:px)? var\(--laca\)$/.exec(x.trim())); assert.ok(lados.length === 8 && lados.every(Boolean), 'el filo no rodea la letra: ' + filo);
    assert.equal(new Set(lados.map(m => Math.sign(+m[1]) + ',' + Math.sign(+m[2]))).size, 8); lados.forEach(m => assert.ok(Math.hypot(+m[1], +m[2]) >= 1.5, 'muy delgado: ' + m[0]));
    assert.match(sombra('.j3-salta'), /^var\(--j3-filo\)/, 'la cifra que salta');
    ['.j3-salta small,.j3-frase', '.j3-cabeza', '.j3-tablero', '.j3-grito', '.j3-dato', '.j3-pedal b'].forEach(q => assert.match(sombra(q), /^var\(--j3-halo\)/, q + ' se lee suelto y no lleva filo'));
    /* con text-stroke, un Chrome viejo pinta el borde encima y adelgaza la letra */
    assert.equal(/text-stroke|paint-order/.test(sin), false);
  });

  test('el dibujo y la isla miden lo mismo, para que al cambiarse nada salte', () => {
    assert.match(sin, /\.j3,html\.pista-abierta \.pn-lienzo\{height:/); assert.match(sin, /html\.pista-abierta \.j3,html\.pista-abierta \.pn-lienzo\{height:/);
  });
});
