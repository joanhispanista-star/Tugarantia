'use strict';
/* ===========================================================================
 * LO ESCRITO EN EL REGISTRO TAMBIÉN VENCE — 24 de diciembre de 2026
 *
 * Las fotos de un registro a medias se van al día. Lo escrito no se iba nunca: en un
 * teléfono que se presta, el número de la cédula y las cuentas de pago de quien no
 * terminó seguían guardados meses después.
 *
 *   · Pasado un día: se van el número y la fecha de la cédula, y las cuentas de pago.
 *     Lo demás se queda, y la página pregunta «¿Es tuyo?».
 *   · Pasada una semana: se va todo, menos el código de invitación.
 *
 * Se mide contra TODO lo que quede en el teléfono (cualquier llave), no contra la
 * llave del borrador: una copia en otra parte es el mismo dato.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const B = require('./banco-registro.js');
B.sinExtractos();

const HORA = 3600e3, DIA = 24 * HORA;
const T0 = new Date(2026, 10, 9, 10, 0, 0).getTime();   // un lunes cualquiera, a las 10

/* Las cuentas de María, con números que no se parecen a ningún otro dato suyo. */
const CUENTAS = { nequi: '3117770001', daviplata: '3117770002', llave_breb: '@mariallave', banco_codigo: '1007',
  banco: 'Bancolombia', banco_tipo: 'ahorros', banco_numero: '00987654321', cuentas_mias: 'si' };

function relojEn(t) {
  const r = { t };
  r.Date = class extends Date {
    constructor(...a) { if (a.length) super(...a); else super(r.t); }
    static now() { return r.t; }
  };
  return r;
}

/* El teléfono después de que María llegó a «Tu autorización» y soltó la página, a T0. */
function telefonoDeMaria(antes) {
  const almacen = Object.assign({}, antes), r = relojEn(T0);
  const P = B.abrir({ almacen, Date: r.Date });
  B.mariaHastaElPermiso(P, false);
  P.ev('Object.assign(REGISTRO, ' + JSON.stringify(CUENTAS) + '); guardarBorrador(REGISTRO);');
  return almacen;
}
const abrirEn = (almacen, t, opc) => B.abrir(Object.assign({ almacen, sesion: {}, Date: relojEn(t).Date }, opc));
const borrador = a => JSON.parse(a.play_registro_borrador || '{}');
const enElTelefono = (a, dato) => Object.keys(a).filter(k => String(a[k]).includes(dato));

const DE_UN_DIA = [B.DATOS_MARIA.documento, B.DATOS_MARIA.expedicion, CUENTAS.nequi, CUENTAS.daviplata, CUENTAS.llave_breb, CUENTAS.banco_numero];

describe('lo que queda en el teléfono de quien no terminó', () => {
  test('el mismo día no se toca nada: la persona sigue donde iba', () => {
    const a = telefonoDeMaria();
    DE_UN_DIA.forEach(d => assert.ok(enElTelefono(a, d).length, 'el banco no dejó escrito «' + d + '»: esta prueba no miraría nada'));
    const antes = a.play_registro_borrador;
    abrirEn(a, T0 + 23 * HORA);
    assert.equal(a.play_registro_borrador, antes);
  });

  test('pasado un día se van el número de la cédula y las cuentas de pago, de todo el teléfono', () => {
    const a = telefonoDeMaria();
    abrirEn(a, T0 + 25 * HORA, { hash: '' });
    DE_UN_DIA.forEach(d => assert.deepEqual(enElTelefono(a, d), [], '«' + d + '» sigue en el teléfono un día después'));
    const b = borrador(a);
    Object.keys(CUENTAS).concat(['documento', 'expedicion']).forEach(k => assert.equal(k in b, false, 'quedó «' + k + '»'));
    assert.equal(b.nombres, B.DATOS_MARIA.nombres, 'lo demás no se pierde: si es ella, solo repite la cédula y la cuenta');
    assert.equal(b.correo, B.CONTACTO_MARIA.correo);
  });

  test('y borrar eso no cuenta como un toque: la semana corre desde que ella lo dejó', () => {
    const a = telefonoDeMaria(), toque = a.play_registro_toque;
    assert.ok(Number(toque) > 0);
    abrirEn(a, T0 + 25 * HORA, { hash: '' });
    assert.equal(a.play_registro_toque, toque);
  });

  test('pasada una semana no queda nada suyo', () => {
    const a = telefonoDeMaria();
    abrirEn(a, T0 + 7 * DIA + HORA, { hash: '' });
    DE_UN_DIA.concat([B.DATOS_MARIA.nombres, B.CONTACTO_MARIA.correo, B.CEL_MARIA, B.CONTACTO_MARIA.celular2, B.RESTO.ref1_celular, B.RESTO.ingreso_mes])
      .forEach(d => assert.deepEqual(enElTelefono(a, d), [], '«' + d + '» sigue en el teléfono una semana después'));
    assert.equal(a.play_registro_borrador, undefined);
  });

  test('el código de invitación sí se queda: no es un dato de nadie, y sin él se pierde quién invitó', () => {
    const a = telefonoDeMaria();
    const b = borrador(a); b.invito = 'AMIGA7'; a.play_registro_borrador = JSON.stringify(b);
    abrirEn(a, T0 + 30 * DIA, { hash: '' });
    assert.deepEqual(borrador(a), { invito: 'AMIGA7' });
  });

  test('sin la hora del último toque, o con una de mañana, no se sabe de cuándo es: se va', () => {
    for (const hora of [undefined, String(T0 + 30 * DIA), 'ayer']) {
      const a = telefonoDeMaria();
      Object.keys(a).forEach(k => { if (k !== 'play_registro_borrador') delete a[k]; });   // ni el toque ni el paso
      if (hora) a.play_registro_toque = hora;
      abrirEn(a, T0 + HORA, { hash: '' });
      assert.equal(a.play_registro_borrador, undefined, 'con la hora «' + hora + '» quedó escrito');
    }
  });

  test('el celular de la cuenta que acaba de quedar creada también se va, al día', () => {
    const marca = JSON.stringify({ celular: B.CEL_MARIA, t: T0 });
    const a = { play_cuenta_creada: marca };
    abrirEn(a, T0 + HORA, { hash: '' });
    assert.equal(a.play_cuenta_creada, marca, 'recién creada, la portada todavía la necesita');
    abrirEn(a, T0 + 25 * HORA, { hash: '' });
    assert.equal(a.play_cuenta_creada, undefined);
  });
});

describe('se dice, y se mira también en la página que se quedó abierta', () => {
  const SE_BORRO = /por seguridad ya borramos de aquí el número de la cédula y las cuentas de pago/;

  test('la pregunta «¿Es tuyo?» dice que se borró, solo cuando se borró, y sin decir de quién era', () => {
    const a = telefonoDeMaria();
    const Q = abrirEn(a, T0 + 25 * HORA);
    assert.equal(B.pasoActual(Q), 'pregunta');
    assert.match(B.texto(B.cuerpo(Q)), SE_BORRO);
    [B.DATOS_MARIA.nombres, B.DATOS_MARIA.documento, B.CEL_MARIA, '456'].forEach(d => assert.equal(B.cuerpo(Q).includes(d), false, 'la pregunta muestra «' + d + '»'));

    const b = telefonoDeMaria();
    const R = abrirEn(b, T0 + 2 * HORA);
    assert.equal(B.pasoActual(R), 'pregunta');
    assert.doesNotMatch(B.texto(B.cuerpo(R)), SE_BORRO);
  });

  test('si dice que es suyo, sigue; y antes de abrir la cuenta le vuelve a pedir lo que se borró', () => {
    const a = telefonoDeMaria();
    const Q = abrirEn(a, T0 + 25 * HORA);
    B.tocar(Q, 'Seguir');
    assert.equal(Q.ev('VISTA + PASO'), 'registro0', 'empieza por el paso donde se da la cédula');
    assert.equal(Q.ev('REGISTRO.nombres'), B.DATOS_MARIA.nombres);
    const llamadas = B.nube(Q);
    Q.ev("pintarRegistro(indiceDe('permiso')); enviarRegistro(false);");
    assert.match(B.texto(B.caja(Q)), /nos falta: [^.]*documento/i);
    assert.equal(llamadas().some(x => /signup|vincul/.test(x.url)), false, 'salió un registro sin cédula');
  });

  test('la portada que se quedó abierta una semana: al tocar «Abrir mi cuenta» empieza de cero', () => {
    const a = telefonoDeMaria(), r = relojEn(T0 + HORA);
    const Q = B.abrir({ almacen: a, sesion: {}, hash: '', Date: r.Date });
    assert.ok(a.play_registro_borrador);
    r.t = T0 + 8 * DIA;
    Q.ev('abrirRegistro()');
    assert.equal(a.play_registro_borrador, undefined);
    assert.equal(Q.ev('VISTA'), 'registro');
    assert.equal(Q.ev('REGISTRO.nombres'), undefined);
  });

  function pestana(r) {
    const Q = B.abrir({ almacen: {}, Date: r.Date });
    Q.ev('window.__veces = 0; location.reload = function () { window.__veces++; };');
    const ver = si => Q.ev("document.hidden = " + !si + "; document.visibilityState = '" + (si ? 'visible' : 'hidden') + "'; " +
      "(document._oyentes && document._oyentes.visibilitychange || window._oyentes.visibilitychange || []).forEach(function (f) { f({}); });");
    return { Q, ver, veces: () => Q.ev('window.__veces') };
  }

  test('el paso que se quedó abierto más de un día se vuelve a abrir al mirarlo; al rato, no', () => {
    const r = relojEn(T0), p = pestana(r);
    p.ver(false); r.t += 10 * 60e3; p.ver(true);
    assert.equal(p.veces(), 0, 'se recargó a los diez minutos: así vuelve la gente de la cámara');
    p.ver(false); r.t += 25 * HORA; p.ver(true);
    assert.equal(p.veces(), 1);
  });

  test('un visor que avisa «ya se ve» al nacer no la pone a recargarse sin parar', () => {
    const r = relojEn(T0), p = pestana(r);
    p.Q.almacen.play_registro_toque = String(T0 - 3 * DIA);
    p.ver(true); p.ver(true);
    assert.equal(p.veces(), 0);
  });
});
