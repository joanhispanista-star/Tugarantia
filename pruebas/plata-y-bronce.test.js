/* ============================================================================
 * PLATA Y BRONCE: LO QUE ABRE EL NIVEL — 1 de diciembre de 2026
 *
 *   node --test pruebas/plata-y-bronce.test.js
 *
 * Joan, el 1-dic: «quiero que cuando el cliente llegue al nivel plata de la
 * pista pueda tener acceso a creditos con solo el 15% del costo y que sea el
 * premio de llegar a plata, en el nivel anterior broce que el cliente puede
 * acceder a creditos A Y B osea 2 creditos a la vez».
 *
 * Con «Sí, lo recomendado» escogió:
 *   · el 15 % es el costo que baja de 20 a 15 por cada 100;
 *   · Hierro y Aluminio, un crédito a la vez; desde Bronce, hasta dos. Es un
 *     tope para todos los niveles, y rige una semana después de publicar;
 *   · las dos cosas piden estar al día, y el nivel no baja;
 *   · la calculadora dice «Costo · precio Plata», sin tachar nada.
 *
 * Lo que vigila este archivo, en orden de lo que más cuesta si se rompe:
 *   1. EL MOTOR COBRA LO QUE SE DICE. El precio sale de tasaDelNivel y se pasa
 *      explícito; sin él todo queda como siempre (PlataChat, créditos viejos).
 *   2. EL TOPE RIGE DESDE SU FECHA, una semana después de la de las reglas, y
 *      puedePedirOtro dice por qué no.
 *   3. LA APP NO DEJA PEDIR LO QUE EL TOPE NO DA, por ninguna de sus puertas,
 *      y el aviso de Inicio sale el día en que sale y se va.
 *   4. LA PISTA LO DICE CON SU CONDICIÓN, y Bronce no se celebra.
 *   5. EL CRM PREGUNTA, NO FRENA: arranca en el precio de su nivel, avisa del
 *      tope, y deja a PlataChat como estaba.
 *   6. LOS TÉRMINOS LO DICEN SIN CIFRAS (la regla del 8-oct), con la fecha del
 *      día en que sale, y la fracción que dicen es la del motor.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const M = require('../app/motor.js');
const P = require('../app/puente.js');
const PN = require('../app/pista-niveles.js');
const { abrirSocio } = require('./banco-socio.js');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const plano = h => String(h).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/* Lo que lee el cliente de una página: sin comentarios (citan frases viejas),
   sin estilos (el CSS trae «100%») y sin guiones. */
const visible = h => plano(String(h).replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' '));
const COP = n => '$' + Math.round(n).toLocaleString('es-CO');
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const isoDe = t => { const m = String(t).match(/(\d{1,2}) de (\w+) de (\d{4})/); return m ? m[3] + '-' + String(MESES.indexOf(m[2]) + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0') : ''; };
/* Un día más o menos, en fecha local y sin pasar por UTC. */
const dia = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

const FILAS = M.proyeccionNiveles(0, null);
const NIVELES = FILAS.map(f => f.nivel);
const desde = n => FILAS.find(f => f.nivel === n).desde;
/* El ajuste que pone a una clienta sin créditos pagados en un nivel. */
const EN = { hierro: 0, bronce: desde('bronce') + 50000, plata: desde('plata') + 100000 };

/* ======================================================================== */
describe('1 · el precio de Plata lo pone el motor, y solo cuando se lo piden', () => {
  test('el estándar no se movió: los créditos viejos sin tasa caen en él', () => {
    assert.equal(M.TASA_CREDITO, 0.20);
    assert.equal(M.TASA_PLATA, 0.15);
    assert.equal(M.NIVEL_PRECIO_PLATA, 'plata');
  });

  test('desde Plata y al día, el precio de Plata; atrasado o más abajo, el de siempre', () => {
    NIVELES.forEach(n => {
      const arriba = desde(n) >= desde('plata');
      assert.equal(M.tasaDelNivel(n, true), arriba ? M.TASA_PLATA : M.TASA_CREDITO, n + ' al día');
      assert.equal(M.tasaDelNivel(n, false), M.TASA_CREDITO, n + ' atrasado');
    });
    assert.throws(() => M.tasaDelNivel('plata'), 'sin decir si está al día, el motor adivinaría');
  });

  test('la calculadora cobra y deja con la tasa que se le pasa; sin ella, como siempre', () => {
    const op = { fechaDesembolso: M.REGLAS_VIGENTES_DESDE };
    const plata = M.simularCredito(300000, 0, Object.assign({ tasa: M.TASA_PLATA }, op));
    const siempre = M.simularCredito(300000, 0, op);
    assert.deepEqual([plata.costo, plata.garantia_que_deja, plata.tasa], [45000, 36000, M.TASA_PLATA]);
    assert.deepEqual([siempre.costo, siempre.garantia_que_deja, siempre.tasa], [60000, 48000, M.TASA_CREDITO],
      'sin tasa cambió el precio: PlataChat y los créditos viejos cobrarían otra cosa');
    assert.equal(M.garantiaQueDejaUnCredito(300000, true, M.TASA_PLATA), 36000, 'prometería $48.000 donde se ganan $36.000');
    assert.deepEqual(M.ejemploPrecioPlata(), { capital: 300000, costo_plata: 45000, costo_estandar: 60000 });
  });

  test('la escalera cambia de precio al cruzar a Plata, no antes', () => {
    const g = desde('plata') - 100000;
    const pasos = M.proyectarCrecimiento(g, 300000, 6, 'bronce', { precioPorNivel: true, garantiaTotal: g, alDia: true });
    const cruza = pasos.findIndex(p => p.tasa === M.TASA_PLATA);
    assert.ok(cruza > 0, 'nunca llegó al precio de Plata');
    pasos.forEach((p, i) => {
      const antes = i === 0 ? g : pasos[i - 1].garantia;
      assert.equal(p.tasa, antes >= desde('plata') ? M.TASA_PLATA : M.TASA_CREDITO, 'paso ' + (i + 1));
      assert.equal(p.costo, M.calcularCosto(p.capital, p.tasa));
    });
    /* Atrasada hoy, el primero sale al de siempre; los que siguen suponen que paga. */
    const atrasada = M.proyectarCrecimiento(EN.plata, 300000, 2, 'plata', { precioPorNivel: true, garantiaTotal: EN.plata, alDia: false });
    assert.deepEqual(atrasada.map(p => p.tasa), [M.TASA_CREDITO, M.TASA_PLATA]);
  });

  test('cada fila de la Pista trae su precio, y el tope solo si se le dice el día', () => {
    FILAS.forEach(f => {
      assert.equal(f.tasa, M.tasaDelNivel(f.nivel, true), f.nivel);
      assert.equal(f.creditos_a_la_vez, null, f.nivel + ': sin día, la fila inventaría un tope');
    });
  });
});

/* ======================================================================== */
describe('2 · el tope rige desde su fecha, una semana después de la de las reglas', () => {
  test('la semana de aviso', () => {
    assert.equal(dia(M.REGLAS_VIGENTES_DESDE, 7), M.FECHA_TOPE_CREDITOS,
      'el tope quita algo que hoy todos tienen: rige una semana después del día en que sale');
  });

  test('antes de su fecha no hay tope para nadie', () => {
    const antes = dia(M.FECHA_TOPE_CREDITOS, -1);
    NIVELES.forEach(n => {
      assert.equal(M.creditosALaVez(n, antes), null, n);
      assert.deepEqual(M.puedePedirOtro({ nivel: n, abiertos: 3, al_dia: false, hoy: antes }), { ok: true, motivo: null, tope: null }, n);
    });
  });

  test('desde su fecha: uno hasta Aluminio, dos desde Bronce', () => {
    assert.equal(M.NIVEL_DOS_CREDITOS, 'bronce');
    NIVELES.forEach(n => assert.equal(M.creditosALaVez(n, M.FECHA_TOPE_CREDITOS), desde(n) >= desde('bronce') ? 2 : 1, n));
    assert.deepEqual(M.proyeccionNiveles(0, null, { hoy: M.FECHA_TOPE_CREDITOS }).map(f => f.creditos_a_la_vez),
      NIVELES.map(n => M.creditosALaVez(n, M.FECHA_TOPE_CREDITOS)));
  });

  test('puedePedirOtro dice por qué no, y el segundo pide estar al día', () => {
    const hoy = M.FECHA_TOPE_CREDITOS, p = (nivel, abiertos, al_dia) => M.puedePedirOtro({ nivel, abiertos, al_dia, hoy });
    assert.deepEqual(p('hierro', 0, true), { ok: true, motivo: null, tope: 1 });
    assert.deepEqual(p('aluminio', 1, true), { ok: false, motivo: 'tope', tope: 1 });
    assert.deepEqual(p('bronce', 1, true), { ok: true, motivo: null, tope: 2 });
    assert.deepEqual(p('bronce', 1, false), { ok: false, motivo: 'no_al_dia', tope: 2 });
    assert.deepEqual(p('misterio', 2, true), { ok: false, motivo: 'tope', tope: 2 });
    assert.throws(() => M.puedePedirOtro({ nivel: 'bronce', abiertos: 1, hoy }), 'sin al_dia el motor adivinaría');
  });

  test('las reglas de la app lo dicen en pesos, con la fecha en letras y la puerta abierta al que se atrasó', () => {
    const r = JSON.stringify(M.reglasResumen()), ej = M.ejemploPrecioPlata();
    assert.ok(r.includes('por cada ' + COP(ej.capital) + ', ' + COP(ej.costo_plata) + ' en vez de ' + COP(ej.costo_estandar)), 'el precio de Plata no está en pesos');
    assert.ok(r.includes(M.fechaEnLetras(M.FECHA_TOPE_CREDITOS)), 'la fecha del tope no es la del motor');
    assert.match(r, /pagado lo atrasado, puedes volver a pedir/);
    assert.equal(M.fechaEnLetras('2026-12-14'), '14 de diciembre de 2026');
  });
});

/* ======================================================================== */
const SOCIA = { id: 's1', numero: 1, nombre: 'Clienta De Prueba', cedula: '52111222', telefono: '3001112233',
  whatsappIgual: true, gestiones: [], ajusteGarantia: 0 };
function credito(id, numero, capital, desembolso, corte) {
  return { id, numero, socioId: 's1', socioNombre: SOCIA.nombre, capital, costoPct: 20,
    fechaDesembolso: desembolso, cicloActual: corte, prorrogas: [], abonosCapital: [], comprobantes: [], pagado: false };
}
const socia = ajuste => Object.assign(JSON.parse(JSON.stringify(SOCIA)), { ajusteGarantia: ajuste || 0 });
/* Uno pagado el día de su corte. El ajuste a mano no respalda el préstamo con
   garantía (maximoRespaldado solo mira la ganada): para mirar esa pantalla, la
   clienta necesita historia de verdad. */
const pagado = (id, numero, capital, desembolso, corte) => Object.assign(credito(id, numero, capital, desembolso, corte),
  { pagado: true, fechaPagado: corte, cicloPago: corte, cobroRegistrado: true, gananciaPago: Math.round(capital * 0.2) });

async function app(hoy, ajuste, prestamos, local, respaldados) {
  const db = { socios: [socia(ajuste)], prestamos: prestamos || [], config: { negocio: 'Tu Garantía' } };
  if (respaldados) db.respaldados = respaldados;
  const paquete = P.migrarSocio(db, db.socios[0], hoy);
  const ahora = new Date(hoy + 'T10:30:00').getTime();
  const sesion = JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: ahora + 3600000,
    celular: SOCIA.telefono, paquete: { nombre: SOCIA.nombre, datos: paquete,
      actualizado_en: hoy + 'T10:00:00Z', origen: 'nube', cedula: SOCIA.cedula } });
  const A = abrirSocio({ local: Object.assign({ socio_cuenta: sesion }, local || {}), ahora });
  await asentar(16);
  assert.ok(A.visible('pCuenta'), 'la app no abrió la cuenta: la prueba no estaría mirando nada');
  return A;
}
const cuerpo = A => A.elem('cuerpo').innerHTML;
/* La calculadora pinta su salida (el precio y el botón de pedir) en su propia
   caja; en el banco, cada caja es un elemento aparte del cuerpo. */
const calculadora = A => {
  A.ev("irA('calc')"); A.ev('setMonto(MONTO)');
  return A.elem('calcSalida').innerHTML + A.elem('calcComparar').innerHTML;
};

describe('3 · la app: el precio en la calculadora, el tope en todas las puertas, y el aviso', () => {
  test('en Plata y al día, la calculadora dice «precio Plata» y cobra el precio de Plata', async () => {
    const A = await app(M.REGLAS_VIGENTES_DESDE, EN.plata);
    assert.equal(A.ev('S.nivel'), 'plata', 'la clienta no quedó en Plata: la prueba no miraría el precio');
    const h = calculadora(A), monto = A.ev('MONTO');
    assert.match(plano(h), /Costo · precio Plata/);
    assert.ok(plano(h).includes(COP(M.calcularCosto(monto, M.TASA_PLATA))), 'no cobra el precio de Plata');
    assert.ok(!/<s>|<del>|line-through/.test(h), 'el precio de antes no se tacha (opción A de Joan)');
  });

  test('en Plata pero atrasada: el de siempre, y su nivel no baja', async () => {
    const hoy = M.REGLAS_VIGENTES_DESDE;
    const A = await app(hoy, EN.plata, [credito('p1', 1, 100000, dia(hoy, -30), dia(hoy, -15))]);
    assert.equal(A.ev('S.nivel'), 'plata', 'atrasarse le bajó el nivel');
    const h = calculadora(A), monto = A.ev('MONTO');
    assert.doesNotMatch(plano(h), /precio Plata/);
    assert.ok(plano(h).includes(COP(M.calcularCosto(monto, M.TASA_CREDITO))));
  });

  test('desde la fecha del tope, en Hierro con uno abierto no hay pedir por ninguna puerta', async () => {
    const hoy = M.FECHA_TOPE_CREDITOS;
    const A = await app(hoy, EN.hierro, [credito('p1', 1, 100000, dia(hoy, -5), dia(hoy, 10))]);
    let h = calculadora(A);
    assert.match(plano(h), /Un crédito a la vez/);
    assert.doesNotMatch(h, /onclick="pedirCredito\(\)"/, 'la calculadora dejó el botón de pedir');
    A.ev('pedirCredito()');
    assert.match(plano(cuerpo(A)), /Un crédito a la vez/, 'pedirCredito se saltó el tope');
    const antes = A.llamadas.length;
    A.ev('mandarSolicitud(100000)');
    await asentar(8);
    assert.match(plano(cuerpo(A)), /Un crédito a la vez/, 'mandarSolicitud se saltó el tope');
    assert.equal(A.llamadas.length, antes, 'la solicitud salió hacia la nube');
  });

  test('el día antes, la misma clienta pide como siempre', async () => {
    const hoy = dia(M.FECHA_TOPE_CREDITOS, -1);
    const A = await app(hoy, EN.hierro, [credito('p1', 1, 100000, dia(hoy, -5), dia(hoy, 10))]);
    const h = calculadora(A);
    assert.match(h, /onclick="pedirCredito\(\)"/);
    assert.doesNotMatch(plano(h), /Un crédito a la vez/);
  });

  test('en Bronce: el segundo sí, atrasada no, y con dos es el máximo', async () => {
    const hoy = dia(M.FECHA_TOPE_CREDITOS, 6);
    const alDia = () => credito('p1', 1, 100000, dia(hoy, -5), dia(hoy, 10));
    let A = await app(hoy, EN.bronce, [alDia()]);
    assert.equal(A.ev('S.nivel'), 'bronce');
    assert.match(calculadora(A), /onclick="pedirCredito\(\)"/, 'en Bronce y al día, el segundo tiene que poderse pedir');
    A = await app(hoy, EN.bronce, [credito('p1', 1, 100000, dia(hoy, -20), dia(hoy, -5))]);
    let t = plano(calculadora(A));
    assert.match(t, /Ponte al día primero/);
    assert.match(t, /El segundo crédito es para quien va al día/);
    A = await app(hoy, EN.bronce, [alDia(), credito('p2', 2, 100000, dia(hoy, -3), dia(hoy, 10))]);
    t = plano(calculadora(A));
    assert.match(t, /Ya tienes dos créditos/);
    assert.match(t, /Es el máximo/);
  });

  test('desde la fecha del tope, ninguna pantalla le dice que puede pedir: Inicio, Mi garantía, la calculadora y la comparación', async () => {
    /* La calculadora ya no dejaba pedir, pero el resto de la app seguía
       diciendo que sí: Inicio «Puedes pedir hasta $X · Calcular y pedir», Mi
       garantía «Con eso puedes pedir hoy», el préstamo con garantía «Puedes
       pedir hasta» y la comparación «Puedes pedirlo igual». Lo mostró la foto
       de Marta del 14-dic. El día antes, cada pantalla tiene que decirlo: si
       no, que no lo diga el día del tope no probaría nada. */
    const hoy = M.FECHA_TOPE_CREDITOS;
    const prestamos = [1, 2, 3, 4].map(k => pagado('h' + k, k, 500000, dia(hoy, -75 + 15 * k), dia(hoy, -61 + 15 * k)))
      .concat([credito('p5', 5, 100000, dia(hoy, -5), dia(hoy, 10))]);
    const pantallas = async cuando => {
      const A = await app(cuando, 0, prestamos);
      A.ev("irA('inicio')"); const inicio = plano(cuerpo(A));
      A.ev("irA('garantia')"); const garantia = plano(cuerpo(A));
      A.ev("irA('calc')"); A.ev("setModo('quincenal')"); A.ev('setMonto(2000000)');
      const quincenal = plano(A.elem('calcAviso').innerHTML + A.elem('calcSalida').innerHTML);
      const comparar = plano(A.elem('calcComparar').innerHTML);
      A.ev("setModo('respaldado')"); A.ev('setMonto(100000)');
      const respaldado = plano(A.elem('calcAviso').innerHTML + A.elem('calcSalida').innerHTML);
      return { nivel: A.ev('S.nivel'), inicio, garantia, quincenal, comparar, respaldado };
    };
    const PROMESA = /Puedes pedir hasta|pedirlo igual|Calcular y pedir|Con eso puedes pedir/;
    const PANTALLAS = ['inicio', 'garantia', 'quincenal', 'comparar', 'respaldado'];
    const antes = await pantallas(dia(hoy, -1));
    assert.equal(antes.nivel, 'aluminio', 'la clienta no quedó en Aluminio: la prueba no miraría el tope');
    PANTALLAS.forEach(k => assert.match(antes[k], PROMESA, 'el día antes, «' + k + '» no dice que puede pedir: esta prueba no miraría nada ahí'));
    const ya = await pantallas(hoy);
    PANTALLAS.forEach(k => assert.doesNotMatch(ya[k], PROMESA, '«' + k + '» le dice que puede pedir con el tope lleno'));
    assert.ok(ya.inicio.includes('Un crédito a la vez. Hasta llegar a Bronce. Cuando pagues el que tienes, pides el siguiente.'),
      'Inicio no dice por qué no puede pedir');
    assert.match(ya.garantia, /Tu cupo/);
  });

  test('con dos abiertos de antes del tope, Inicio lo dice en su tarjeta de varios créditos', async () => {
    const hoy = M.FECHA_TOPE_CREDITOS;
    const A = await app(hoy, EN.hierro, [credito('p1', 1, 100000, dia(hoy, -9), dia(hoy, 10)),
                                         credito('p2', 2, 50000, dia(hoy, -8), dia(hoy, 10))]);
    A.ev("irA('inicio')");
    const t = plano(cuerpo(A));
    assert.match(t, /Entre tus 2 créditos tienes que pagar/);
    assert.ok(t.includes('Un crédito a la vez. Hasta llegar a Bronce. Cuando pagues los que tienes, pides el siguiente.'), t.slice(0, 600));
    assert.doesNotMatch(t, /Puedes pedir hasta|Calcular y pedir/);
  });

  test('sin crédito quincenal y con un préstamo con garantía abierto, la tarjeta negra de Inicio tampoco promete pedir', async () => {
    /* El préstamo con garantía cuenta como crédito abierto. Sin quincenal,
       Inicio pinta la tarjeta negra «Puedes pedir hasta $X · Calcular y
       pedir», y esa no pasaba por el tope: en Aluminio, el 14-dic, prometía lo
       que la calculadora negaba. Lo vio la junta con v173, no una prueba. */
    const hoy = M.FECHA_TOPE_CREDITOS;
    const pagados = [1, 2, 3, 4].map(k => pagado('h' + k, k, 500000, dia(hoy, -75 + 15 * k), dia(hoy, -61 + 15 * k)));
    const resp = { id: 'r1', socioId: 's1', capital: 150000, plazoMeses: 3, fechaDesembolso: dia(hoy, -10),
      cuotas: [1, 2, 3].map(n => ({ n, fecha: dia(hoy, 30 * n - 10), capital: 50000, total: 60000, pagado: false })) };
    const inicio = async cuando => {
      const A = await app(cuando, 0, pagados, null, [resp]);
      A.ev("irA('inicio')");
      return { nivel: A.ev('S.nivel'), abiertos: A.ev('creditosAbiertosHoy()'), quincenal: A.ev('!!S.activo'), t: plano(cuerpo(A)) };
    };
    /* Sin distinguir mayúsculas: «Y con la garantía que ya te ganaste puedes
       pedir hasta…» también es una promesa, y «Tu cupo te está esperando para
       cuando lo necesites», de la tarjeta «Tu crédito», también. */
    const PROMESA = /puedes pedir hasta|pedirlo igual|calcular y pedir|con eso puedes pedir|te está esperando/i;
    const antes = await inicio(dia(hoy, -1));
    assert.equal(antes.nivel, 'aluminio', 'la clienta no quedó en Aluminio: la prueba no miraría el tope');
    assert.equal(antes.abiertos, 1, 'el préstamo con garantía no quedó abierto: la prueba no miraría nada');
    assert.equal(antes.quincenal, false, 'tiene un quincenal abierto: esa es otra tarjeta');
    assert.match(antes.t, PROMESA, 'el día antes, Inicio no dice que puede pedir: esta prueba no miraría nada');
    const ya = await inicio(hoy);
    assert.doesNotMatch(ya.t, PROMESA, 'la tarjeta negra le dice que puede pedir con el tope lleno');
    assert.ok(ya.t.includes('Un crédito a la vez. Hasta llegar a Bronce. Cuando pagues el que tienes, pides el siguiente.'), ya.t.slice(0, 700));
    /* Y «Tu crédito» no dice que no tiene ninguno: la tarjeta de arriba dice
       «el que tienes», y el préstamo con garantía está ahí debajo. */
    [antes, ya].forEach(x => {
      assert.doesNotMatch(x.t, /No tienes ningún crédito abierto/);
      assert.match(x.t, /No tienes ningún crédito quincenal abierto/);
    });
    /* Sin préstamo con garantía, esa tarjeta queda como estaba. */
    const A = await app(hoy, 0, pagados);
    A.ev("irA('inicio')");
    const solo = plano(cuerpo(A));
    assert.match(solo, /No tienes ningún crédito abierto\./);
    assert.match(solo, /Tu cupo te está esperando para cuando lo necesites\./);
  });

  test('el aviso de Inicio sale el día en que sale, con pesos y el enlace a lo que cambió, y se cierra', async () => {
    const A = await app(M.REGLAS_VIGENTES_DESDE, EN.hierro);
    A.ev("irA('inicio')");
    let h = cuerpo(A), t = plano(h);
    assert.match(t, /Cambia lo que abre tu nivel/);
    assert.match(h, /terminos\.html#cambios/);
    const ej = M.ejemploPrecioPlata();
    assert.ok(t.includes(COP(ej.costo_plata) + ' por cada ' + COP(ej.capital)), 'el aviso no dice el precio en pesos');
    assert.match(t, /Los créditos que ya tienes no cambian/);
    assert.doesNotMatch(t.slice(t.indexOf('Cambia lo que abre'), t.indexOf('Cambia lo que abre') + 400), /\d\s?%/, 'el cliente no ve porcentajes');
    A.ev('cerrarAvisoNiveles()');
    A.ev("irA('inicio')");
    assert.doesNotMatch(plano(cuerpo(A)), /Cambia lo que abre tu nivel/, 'cerrado, volvió a salir');
  });

  test('y un mes después del tope se va solo', async () => {
    const A = await app(dia(M.FECHA_TOPE_CREDITOS, 31), EN.hierro);
    A.ev("irA('inicio')");
    assert.doesNotMatch(plano(cuerpo(A)), /Cambia lo que abre tu nivel/);
  });
});

/* ======================================================================== */
describe('4 · la Pista lo dice con su condición, y Bronce no se celebra', () => {
  const filasEn = hoy => M.proyeccionNiveles(0, null, { hoy });
  const fila = (F, n) => F.find(f => f.nivel === n);

  test('desde la fecha del tope, llegar a Bronce dice dos créditos y que el cupo no crece', () => {
    const F = filasEn(M.FECHA_TOPE_CREDITOS);
    assert.equal(PN.queCambia(fila(F, 'aluminio'), fila(F, 'bronce')),
      'Tu mundo y el nombre de tu nivel. Y además puedes tener dos créditos a la vez. Tu cupo no crece: se reparte entre los dos. Siempre que estés al día.');
  });

  test('antes de esa fecha, Bronce no promete lo que el motor todavía no da', () => {
    const F = filasEn(M.REGLAS_VIGENTES_DESDE);
    assert.match(PN.queCambia(fila(F, 'aluminio'), fila(F, 'bronce')), /Tu crédito no:/);
  });

  test('de Hierro a Plata, las dos cosas y una sola condición', () => {
    const F = filasEn(M.FECHA_TOPE_CREDITOS), t = PN.queCambia(fila(F, 'hierro'), fila(F, 'plata'));
    assert.match(t, /dos créditos a la vez/);
    assert.match(t, /cuestan menos/);
    assert.ok(t.endsWith(' Las dos, siempre que estés al día.'), t);
  });

  test('ninguna frase trae porcentajes ni signos de celebración', () => {
    const F = filasEn(M.FECHA_TOPE_CREDITOS);
    F.slice(1).forEach((f, i) => {
      const t = PN.queCambia(F[i], f);
      assert.ok(!/%|¡|!/.test(t), f.nivel + ': ' + t);
      assert.deepEqual(PN.loQueAbre(f, f), [], f.nivel + ': un mundo no abre nada frente a sí mismo');
    });
  });

  test('la hoja dice «Desde aquí» en su mundo y en los que pasó, no en los de adelante', () => {
    PN.vista({ nombre: 'X', garantia: EN.plata, creditos: [], hoy: M.FECHA_TOPE_CREDITOS });
    assert.match(plano(PN.hoja('plata')), /Desde aquí, tus créditos cuestan menos/);
    assert.match(plano(PN.hoja('bronce')), /Desde aquí, puedes tener dos créditos a la vez\. Tu cupo no crece/);
    assert.doesNotMatch(plano(PN.hoja('oro')), /Desde aquí/);
  });
});

/* ======================================================================== */
function crm(hoy, ajuste, prestamos, opc) {
  const p = abrirPanel(Object.assign({ ahora: hoy + 'T10:00:00' }, opc || {}));
  p.cargarCartera({ socios: [socia(ajuste)], prestamos: prestamos || [], config: { negocio: 'Tu Garantía' } });
  return p;
}
const SOLICITUD = { id: 'sol1', cedula: SOCIA.cedula, capital: 300000, tasa: 0.2 };

describe('5 · el CRM arranca en el precio de su nivel y pregunta antes del tope', () => {
  test('Plata y al día: su precio, nombrado como suyo; más que eso, se dice', () => {
    const p = crm(M.REGLAS_VIGENTES_DESDE, EN.plata);
    assert.equal(p.ev('precioDelNivelPct(DB.socios[0])'), 15);
    assert.equal(p.ev('etiquetaCosto(15, DB.socios[0])'), ' · precio Plata (su nivel, al día)');
    assert.match(p.ev('etiquetaCosto(20, DB.socios[0])'), /POR ENCIMA DE SU PRECIO PLATA \(15%\)/);
    assert.match(p.ev('textoPrecioNivel(DB.socios[0])'), /y al día: su precio es el 15%/);
  });

  test('Plata pero atrasada: el estándar, y el CRM dice cuándo vuelve', () => {
    const hoy = M.REGLAS_VIGENTES_DESDE;
    const p = crm(hoy, EN.plata, [credito('p1', 1, 100000, dia(hoy, -30), dia(hoy, -15))]);
    assert.equal(p.ev('precioDelNivelPct(DB.socios[0])'), 20);
    assert.match(p.ev('textoPrecioNivel(DB.socios[0])'), /pero atrasado: el 15% vuelve cuando se ponga al día/);
  });

  test('Bronce: el estándar, y el 15 es «por debajo del estándar»', () => {
    const p = crm(M.REGLAS_VIGENTES_DESDE, EN.bronce);
    assert.equal(p.ev('precioDelNivelPct(DB.socios[0])'), 20);
    assert.match(p.ev('etiquetaCosto(15, DB.socios[0])'), /PACTADO POR DEBAJO DEL ESTÁNDAR/);
    assert.equal(p.ev('textoPrecioNivel(DB.socios[0])'), '');
  });

  test('la bandeja: su precio con los datos de hoy, lo que vio en su app, y PlataChat como siempre', () => {
    const p = crm(M.REGLAS_VIGENTES_DESDE, EN.plata);
    p.ctx._sol = SOLICITUD;
    const q = p.ev('quincenalDeSolicitud(_sol)');
    assert.deepEqual([q.pct, q.plata, q.costo, q.visto], [15, true, 45000, 20]);
    p.ctx._sol = Object.assign({}, SOLICITUD, { app: 'platachat' });
    const pc = p.ev('quincenalDeSolicitud(_sol)');
    assert.deepEqual([pc.pct, pc.plata, pc.costo], [20, false, 60000], 'PlataChat no cambia');
    p.ctx._sol = Object.assign({}, SOLICITUD, { producto: 'respaldado' });
    assert.equal(p.ev('fichaConPrecioDeNivel(_sol)'), null, 'el préstamo con garantía tiene su propio costo');
  });

  test('las cuotas nuevas arrancan en su precio, en la propuesta y en el alta', () => {
    const p = crm(M.REGLAS_VIGENTES_DESDE, EN.plata);
    p.ctx._sols = [SOLICITUD, Object.assign({}, SOLICITUD, { id: 'sol2', app: 'platachat' })];
    assert.equal(p.ev("_solicitudes = _sols; _cpSolId = 'sol1'; pctDeLaPropuesta()"), 15);
    assert.equal(p.ev("_cpSolId = 'sol2'; pctDeLaPropuesta()"), 20, 'PlataChat no cambia');
    p.elems.qTel = Object.assign(p.elems.qTel || {}, { value: SOCIA.telefono });
    assert.equal(p.ev('pctDelAltaPorDefecto()'), 15);
  });

  test('el alta a mano, por el camino de verdad: el costo sigue al celular, y lo que Joan escribe manda', () => {
    /* La de arriba llama a pctDelAltaPorDefecto suelta. Esta recorre
       nuevoCredito → calcRapido → precioDelAlta, que escribía un número en el
       campo y reventaba gv() en 25 pruebas del alta. */
    const p = crm(M.REGLAS_VIGENTES_DESDE, EN.plata);
    p.ev('nuevoCredito()');
    assert.equal(p.elems.qCosto.value, '20', 'sin celular, el estándar');
    p.elems.qTel.value = SOCIA.telefono;
    p.ev('calcRapido()');
    assert.equal(p.elems.qCosto.value, '15', 'el celular de una ficha en Plata y al día trae su precio');
    p.elems.qTel.value = '3009998877';
    p.ev('calcRapido()');
    assert.equal(p.elems.qCosto.value, '20', 'un celular de nadie vuelve al estándar');
    p.elems.qTel.value = SOCIA.telefono;
    p.elems.qCosto.value = '18';
    p.ev('_alta.costoTocado = true; calcRapido()');   // lo que hace el oninput del campo
    assert.equal(p.elems.qCosto.value, '18', 'lo que Joan escribe no se pisa');
  });

  test('el tope: pregunta desde su fecha, nunca a PlataChat, y dice en qué app no sale el botón', () => {
    const hoy = M.FECHA_TOPE_CREDITOS, abierto = [credito('p1', 1, 100000, dia(hoy, -5), dia(hoy, 10))];
    const p = crm(hoy, EN.hierro, abierto);
    const t = p.ev('textoTope(DB.socios[0])');
    assert.match(t, /hasta Aluminio es uno a la vez/);
    assert.match(t, /En la app de Tu Garantía no le sale el botón de pedir/);
    assert.equal(p.ev("textoTope(DB.socios[0], 'platachat')"), '', 'a PlataChat nadie le dijo el tope');
    assert.equal(crm(dia(hoy, -1), EN.hierro, abierto).ev('textoTope(DB.socios[0])'), '', 'el día antes ya preguntaba');
  });

  test('con el motor viejo de la caché, todo queda como siempre', () => {
    const viejo = N => { const c = Object.assign({}, N); delete c.tasaDelNivel; delete c.puedePedirOtro; return c; };
    const hoy = M.FECHA_TOPE_CREDITOS;
    const p = crm(hoy, EN.plata, [credito('p1', 1, 100000, dia(hoy, -5), dia(hoy, 10))], { motor: viejo });
    assert.equal(p.ev('precioDelNivelPct(DB.socios[0])'), 20);
    assert.equal(p.ev('textoTope(DB.socios[0])'), '');
    assert.equal(p.ev('textoPrecioNivel(DB.socios[0])'), '');
  });
});

/* ======================================================================== */
describe('6 · los términos lo dicen sin cifras, con la fecha del día en que sale', () => {
  const HT = leer('legal/terminos.html'), T = visible(HT);
  const seccion = id => visible((HT.match(new RegExp('<section id="' + id + '">([\\s\\S]*?)</section>')) || [])[1] || '');

  test('la fecha de arriba y su primera lista son las de REGLAS_VIGENTES_DESDE', () => {
    assert.equal(isoDe((T.match(/Última actualización: (\d{1,2} de \w+ de \d{4})/) || [])[1]), M.REGLAS_VIGENTES_DESDE);
    assert.equal(isoDe((T.match(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/) || [])[1]), M.REGLAS_VIGENTES_DESDE);
  });

  test('la parte que baja es la del motor', () => {
    assert.equal(Math.round((1 - M.TASA_PLATA / M.TASA_CREDITO) * 100), 25,
      'el precio de Plata ya no baja una cuarta parte: reescribir los puntos 3, 7 y 11 de los términos');
    assert.match(seccion('cupo'), /el costo de cada crédito nuevo baja una cuarta parte/);
    const lista = T.split('Lo que cambió el ' + M.fechaEnLetras(M.REGLAS_VIGENTES_DESDE) + ':')[1].split('Lo que cambió el')[0];
    assert.match(lista, /baja una cuarta parte/);
    assert.ok(lista.includes('Desde el ' + M.fechaEnLetras(M.FECHA_TOPE_CREDITOS) + ', hasta aluminio se tiene un crédito abierto a la vez'),
      'la lista no dice la fecha del tope del motor');
  });

  test('punto 7: lo que decide, su condición, que el cupo no crece, y PlataChat', () => {
    const s = seccion('cupo');
    assert.doesNotMatch(s, /es el nombre de lo que llevas construido/, 'el punto 7 volvió a decir que el nivel es solo un nombre');
    assert.ok(s.includes('desde el ' + M.fechaEnLetras(M.FECHA_TOPE_CREDITOS) + ': uno, hasta aluminio; desde bronce, hasta dos'));
    assert.match(s, /Tu cupo no crece/);
    assert.match(s, /Estar al día es no tener ninguna fecha de pago vencida sin pagar/);
    assert.match(s, /Atrasarte no te baja el nivel/);
    assert.match(s, /un crédito más barato también te suma menos/);
    assert.match(s, /El préstamo con garantía tiene su propio costo, y ese no cambia/);
    assert.match(s, /en PlataChat no cambia nada/);
  });

  test('los puntos 3 y 4 lo nombran, y nada publica precio ni porcentaje', () => {
    assert.match(seccion('condiciones'), /ni porque subas de nivel/);
    assert.match(seccion('atraso'), /Puedes volver a pedir aunque vengas de un atraso\. Lo que sí pide estar al día es lo que abre tu nivel/);
    assert.ok(!/\d\s?%/.test(T), 'un porcentaje en los términos');
    assert.ok(!/45\.000|60\.000 en vez|300\.000/.test(seccion('cupo')), 'el punto 7 publica un precio (regla del 8-oct)');
  });

  test('la portada dice lo mismo que el punto 7', () => {
    const h = visible(leer('index.html'));
    assert.doesNotMatch(h, /el nivel es el nombre de lo que llevas construido/);
    assert.match(h, /desde plata, si vas al día, tus créditos cuestan menos/);
    assert.match(h, /uno hasta aluminio, dos desde bronce/);
  });
});

/* ======================================================================== */
describe('7 · la fecha del día en que sale se mueve junta', () => {
  test('VERSION_APP de la app es la de las reglas', () => {
    assert.equal((leer('app/socio.html').match(/var VERSION_APP = '([\d-]+)'/) || [])[1], M.REGLAS_VIGENTES_DESDE);
  });
  test('la llave del aviso de Inicio es la del día en que sale', () => {
    const llave = (leer('app/socio.html').match(/llave: 'tg_aviso_niveles_(\d{8})_'/) || [])[1];
    assert.equal(llave, M.REGLAS_VIGENTES_DESDE.replace(/-/g, ''), 'si sale otro día, la llave del aviso también se mueve');
  });
});
