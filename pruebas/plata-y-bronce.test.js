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
 *      tope, y deja a PlataChat como estaba. Y lo que Joan ve al proponer es lo
 *      que ella lee (5b, lo que cazó la revisión del 1-dic).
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
const { abrirEspejo } = require('./banco-espejo.js');
const { asentar } = require('./esperar.js');
const SITIO = require('./sitio-publico.js');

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
describe('3b · lo que cazó la revisión del 1-dic en la app', () => {
  /* Un préstamo con garantía de $150.000 a tres meses: `atraso` días después
     de su primera cuota, sin pagar ninguna. */
  const conGarantia = (id, hoy, atraso) => ({ id, socioId: 's1', capital: 150000, plazoMeses: 3,
    fechaDesembolso: dia(hoy, -30 - atraso),
    cuotas: [1, 2, 3].map(n => ({ n, fecha: dia(hoy, 30 * (n - 1) - atraso), capital: 50000, total: 60000, pagado: false })) });

  test('«al día» mira TODOS sus préstamos con garantía, como el CRM', async () => {
    /* Solo miraba el primero (S.respaldadoActivo): con el segundo atrasado, la
       app le cotizaba el precio de Plata que el CRM ya no le daba. */
    const hoy = M.REGLAS_VIGENTES_DESDE;
    let A = await app(hoy, EN.plata, [], null, [conGarantia('r1', hoy, -10), conGarantia('r2', hoy, 7)]);
    assert.equal(A.ev('S.nivel'), 'plata');
    assert.equal(A.ev('(S.respaldados || []).length'), 2, 'la prueba necesita los dos préstamos con garantía');
    assert.equal(A.ev('alDiaSocio()'), false, 'el segundo debe una cuota de hace una semana');
    assert.doesNotMatch(plano(calculadora(A)), /precio Plata/);
    A = await app(hoy, EN.plata, [], null, [conGarantia('r1', hoy, -10)]);
    assert.equal(A.ev('alDiaSocio()'), true);
    assert.match(plano(calculadora(A)), /precio Plata/);
  });

  test('con el tope lleno y algo atrasado, la frase pide también ponerse al día', async () => {
    /* «Cuando pagues uno, pides otro»: si paga el que iba al día, le sale
       «Ponte al día primero», y la promesa no se cumplió. */
    const hoy = dia(M.FECHA_TOPE_CREDITOS, 6);
    const alDia = credito('p1', 1, 100000, dia(hoy, -5), dia(hoy, 10));
    const tarde = credito('p2', 2, 100000, dia(hoy, -20), dia(hoy, -4));
    const otro = credito('p3', 3, 100000, dia(hoy, -3), dia(hoy, 10));
    let t = plano(calculadora(await app(hoy, EN.bronce, [alDia, tarde])));
    assert.match(t, /Ya tienes dos créditos/);
    assert.match(t, /Es el máximo\. Cuando pagues uno y estés al día, pides otro\./);
    t = plano(calculadora(await app(hoy, EN.bronce, [alDia, otro])));
    assert.match(t, /Es el máximo\. Cuando pagues uno, pides otro\./, 'al día, la de siempre');
    t = plano(calculadora(await app(hoy, EN.bronce, [alDia, tarde, otro])));
    assert.match(t, /Dos a la vez es el máximo\. Cuando te quede uno y estés al día, pides otro\./);
    t = plano(calculadora(await app(hoy, EN.bronce, [alDia, otro, credito('p4', 4, 100000, dia(hoy, -2), dia(hoy, 10))])));
    assert.match(t, /Dos a la vez es el máximo\. Cuando te quede uno, pides otro\./, 'al día, la de siempre');
  });

  test('la tarjeta de un crédito atrasado dice lo mismo que las reglas: pagado lo atrasado, puedes volver a pedir', async () => {
    const hoy = dia(M.FECHA_TOPE_CREDITOS, 2);
    const A = await app(hoy, EN.hierro, [credito('p1', 1, 100000, dia(hoy, -20), dia(hoy, -3))]);
    A.ev("irA('inicio')");
    const t = plano(cuerpo(A));
    assert.match(t, /Aunque te atrases, sigues siendo socio/, 'la prueba necesita la tarjeta del atraso');
    assert.match(t, /No pierdes garantía y, pagado lo atrasado, puedes volver a pedir/);
    assert.doesNotMatch(t, /No pierdes garantía y puedes volver a pedir/);
  });

  test('la comparación cobra cada corte al precio de ese momento: un Bronce que cruza a Plata a mitad de camino', () => {
    /* A una clienta de Bronce con $790.000 le decía «6 cortes de $60.000 … te
       deja $288.000 de garantía». Después del primer corte ya es Plata, y el
       motor cobra $45.000 y suma $36.000 por corte. */
    const g = desde('plata') - 10000;
    const c = M.compararProductos(300000, 3, { acumulada: g },
      { nivelSocio: M.nivelPorGarantia(g), tasa: M.TASA_CREDITO, precioPorNivel: true, garantiaTotal: g });
    let total = g, costo = 0, gana = 0;
    const costos = [];
    for (let i = 1; i <= 6; i++) {
      const t = M.tasaDelNivel(M.nivelPorGarantia(total), true);
      const k = M.calcularCosto(300000, t), d = M.garantiaQueDejaUnCredito(300000, true, t);
      costos.push(k); costo += k; gana += d; total += d;
    }
    assert.deepEqual(costos, [60000, 45000, 45000, 45000, 45000, 45000], 'cruza a Plata después del primero');
    assert.equal(c.quincenal.costo_en_el_plazo, costo);
    assert.equal(c.quincenal.garantia_en_el_plazo, gana);
    assert.equal(c.quincenal.cupo_en_el_plazo, M.calcularCupo(g + gana, M.nivelPorGarantia(g)));
    assert.deepEqual([c.quincenal.costo, c.quincenal.costo_ultimo_corte], [60000, 45000]);
    assert.equal(c.diferencias.costo_extra_quincenal, costo - c.respaldado.costo_total, 'el veredicto, del mismo horizonte');
    /* Sin la opción, como siempre: el precio de hoy en todo el plazo. */
    const fija = M.compararProductos(300000, 3, { acumulada: g }, { nivelSocio: M.nivelPorGarantia(g), tasa: M.TASA_CREDITO });
    assert.equal(fija.quincenal.costo_en_el_plazo, 6 * 60000);
  });

  test('y la pantalla lo dice: de $60.000 a $45.000, con la garantía que de verdad deja', async () => {
    /* Su ficha ya suma garantía por sus datos: el ajuste la completa hasta
       $10.000 debajo de Plata. */
    const base0 = (await app(M.REGLAS_VIGENTES_DESDE, 0)).ev('S.garantia');
    const A = await app(M.REGLAS_VIGENTES_DESDE, desde('plata') - 10000 - base0);
    assert.deepEqual([A.ev('S.nivel'), A.ev('S.garantia')], ['bronce', desde('plata') - 10000]);
    A.ev("irA('calc')"); A.ev('PLAZO = 3; setMonto(300000)');
    let t = plano(A.elem('calcComparar').innerHTML);
    assert.match(t, /6 cortes, de \$60\.000 a \$45\.000 renovándolo cada quincena/);
    assert.match(t, /Te deja \$228\.000 de garantía/);
    /* En Plata desde el principio, un solo precio. */
    const B2 = await app(M.REGLAS_VIGENTES_DESDE, EN.plata);
    B2.ev("irA('calc')"); B2.ev('PLAZO = 3; setMonto(300000)');
    t = plano(B2.elem('calcComparar').innerHTML);
    assert.match(t, /6 cortes de \$45\.000 renovándolo/);
  });

  test('«Cómo funciona esto», con su propia deuda de Plata, cobra la entrada a la tasa de su crédito', async () => {
    /* La entrada de un plan de pagos es el costo de la quincena que no se
       pagó: la de su crédito al 15 %, no la del estándar. */
    const hoy = dia(M.REGLAS_VIGENTES_DESDE, 3);
    const A = await app(hoy, EN.plata, [Object.assign(credito('p1', 1, 300000, dia(hoy, -5), dia(hoy, 8)), { costoPct: 15 })]);
    A.ev('verReglas()');
    const r = plano(cuerpo(A)), k = r.indexOf('El plan de pagos, con todo');
    assert.ok(k >= 0, 'la prueba necesita el bloque del plan de pagos');
    const bloque = r.slice(k, k + 600);
    const plan = M.construirPlanDePagos({ capital: 300000, fecha_corte: hoy }, { desde: hoy });
    const entrada = M.calcularCosto(300000, 0.15);
    assert.ok(bloque.includes(COP(entrada)), 'la entrada de su crédito: ' + bloque);
    assert.ok(bloque.includes(COP(entrada + plan.total_costo)), 'y el total con ella: ' + bloque);
    assert.ok(!bloque.includes(COP(M.calcularCosto(300000))), 'no la del estándar: ' + bloque);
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
/* Lo que Joan ve en sus preguntas y lo que viaja a la base: el banco contesta
   «sí» a todo y anota las dos cosas. */
function conPreguntas(p) {
  p.ctx._confirms = [];
  p.ctx.confirm = m => { p.ctx._confirms.push(String(m)); return true; };
  p.ctx._rpcs = [];
  p.ev('rpc = function (n, a) { _rpcs.push({ n: n, a: a }); return Promise.resolve({ ok: true }); }');
  return p;
}
const ultimaPregunta = (p, re) => p.ctx._confirms.filter(m => re.test(m)).slice(-1)[0] || '';
const poner = (p, id, v) => { p.ctx.document.getElementById(id).value = String(v); };
/* El banco no lee innerHTML: lo que el navegador pondría en los campos de «Un
   solo pago» al abrir el modal se copia de sus value="" y del textarea. */
function llenarUnico(p) {
  const html = p.ctx.document.getElementById('mBody').innerHTML;
  for (const id of ['cpCap', 'cpPct', 'cpDias']) {
    const m = html.match(new RegExp('id="' + id + '"[^>]*?value="([^"]*)"'));
    poner(p, id, m ? m[1] : '');
  }
  const t = html.match(/<textarea id="cpTexto"[^>]*>([\s\S]*?)<\/textarea>/);
  poner(p, 'cpTexto', t ? t[1] : '');
  return html;
}
const SOL = (id, extra) => Object.assign({ id, cedula: SOCIA.cedula, nombre: SOCIA.nombre, capital: 300000,
  tasa: 0.2, producto: 'quincenal', estado: 'nueva' }, extra || {});

describe('5b · lo que cazó la revisión del 1-dic: lo que Joan ve es lo que ella lee', () => {
  test('«Proponer» a una clienta en Plata no le manda el texto del cliente nuevo: viaja el que Joan ve', async () => {
    /* El motor rellena un texto vacío con el del primer crédito («Por ser
       cliente nuevo…»), y la app lo pinta junto al precio de Plata. Joan no lo
       veía ni en el formulario, ni en la vista previa, ni en la pregunta. */
    const hoy = M.REGLAS_VIGENTES_DESDE;
    const p = conPreguntas(crm(hoy, EN.plata));
    p.ctx._sols = [SOL('88', { fecha_corte: M.calcularFechaCorte(hoy) })];
    p.ev('_solicitudes = _sols');
    p.ev("editarContrapropuesta('88')");
    llenarUnico(p);
    const E = id => p.ctx.document.getElementById(id);
    assert.deepEqual([E('cpCap').value, E('cpPct').value, E('cpTexto').value], ['300000', '15', '']);
    p.ev("guardarContrapropuesta('88')");
    await asentar(8);
    let ida = p.ctx._rpcs.filter(x => x.n === 'contrapropuesta_solicitud');
    assert.equal(ida.length, 1, 'la propuesta salió');
    assert.equal(ida[0].a.p_costo_pct, 15);
    assert.equal(ida[0].a.p_texto, '', 'vacío en el formulario, vacío en su app');
    /* Y al cambiarla, lo que Joan escribe viaja tal cual. */
    p.ev('_solicitudes = _sols');
    E('cpTexto').value = 'Lo que escribió Joan.';
    p.ev("guardarContrapropuesta('88')");
    await asentar(8);
    ida = p.ctx._rpcs.filter(x => x.n === 'contrapropuesta_solicitud');
    assert.equal(ida.length, 2);
    assert.equal(ida[1].a.p_texto, 'Lo que escribió Joan.');
    assert.doesNotMatch(JSON.stringify(p.ctx._rpcs), /cliente nuevo/i);
  });

  test('«Crear el crédito» de una propuesta aceptada compara su costo con el precio de su nivel de hoy', () => {
    /* Joan se la propuso al 20 % cuando estaba atrasada; ella se puso al día y
       aceptó. El alta a mano lo pregunta («POR ENCIMA DE SU PRECIO PLATA»), y la
       bandeja lo registraba callada. */
    const hoy = M.REGLAS_VIGENTES_DESDE;
    const crear = (ajuste, pct, extra) => {
      const p = conPreguntas(crm(hoy, ajuste));
      const costo = M.calcularCosto(300000, pct / 100);
      p.ctx._sols = [SOL('77', Object.assign({ estado: 'aceptada', contrapropuesta: { capital: 300000, costo_pct: pct,
        dias: 10, fecha_pago: dia(hoy, 10), costo, total: 300000 + costo, texto: '', creada_en: hoy + 'T09:00:00Z',
        condiciones: { aceptadas_en: hoy + 'T09:30:00Z' } } }, extra))];
      p.ev('_solicitudes = _sols');
      p.ev("crearDesdeSolicitud('77')");
      const c = ultimaPregunta(p, /^Crear el crédito/);
      assert.ok(c, 'llegó a la pregunta: ' + JSON.stringify(p.ctx._avisos || []));
      return c;
    };
    assert.match(crear(EN.plata, 20), /Costo: 20% ⚠️ POR ENCIMA DE SU PRECIO PLATA \(15%\)/);
    assert.match(crear(EN.plata, 15), /Costo: 15% · precio Plata \(su nivel, al día\) \(/);
    assert.doesNotMatch(crear(EN.plata, 20, { app: 'platachat' }), /PRECIO PLATA|precio Plata/, 'PlataChat no cambia');
    assert.doesNotMatch(crear(EN.bronce, 35), /⚠️ POR|precio Plata/, 'la política del primer crédito no se marca');
  });

  test('la de cuotas aceptada nombra igual el precio de cada cuota', () => {
    const p = crm(M.REGLAS_VIGENTES_DESDE, EN.plata);
    assert.equal(p.ev('etiquetaPlataDeLaBandeja(15, DB.socios[0])'), ' · precio Plata (su nivel, al día)');
    assert.equal(p.ev('etiquetaPlataDeLaBandeja(20, DB.socios[0])'), ' ⚠️ POR ENCIMA DE SU PRECIO PLATA (15%)');
    assert.equal(p.ev('etiquetaPlataDeLaBandeja(35, null)'), '');
    /* Armar una propuesta a cuotas aceptada pide la cadena entera de la app
       (propuesta-a-cuotas.test.js); aquí basta ver que cada cuota la usa. */
    const src = leer('panel/crm.html'), i = src.indexOf('function desembolsarQuincenalACuotas(');
    const cuerpo = src.slice(i, src.indexOf('\nfunction ', i + 10));
    assert.match(cuerpo, /q\.pct\+'%'\+etiquetaPlataDeLaBandeja\(q\.pct,/);
  });

  test('una solicitud de préstamo con garantía contestada con un crédito quincenal arranca en su precio', () => {
    /* Al guardar la propuesta la base la vuelve quincenal, y ese crédito sí va
       al precio de su nivel. Abría con 100.000 al 35 %, y «A cuotas» al 20. */
    const p = crm(M.REGLAS_VIGENTES_DESDE, EN.plata);
    p.ctx._sols = [SOL('r1', { producto: 'respaldado', tasa: 0.02, plazo_meses: 3 })];
    p.ev('_solicitudes = _sols');
    p.ev("editarContrapropuesta('r1')");
    const html = llenarUnico(p);
    assert.deepEqual([p.ctx.document.getElementById('cpCap').value, p.ctx.document.getElementById('cpPct').value], ['300000', '15']);
    assert.match(plano(html), /su precio es el 15%/);
    assert.equal(p.ev('pctDeLaPropuesta()'), 15, 'y cada cuota nueva de «A cuotas»');
    assert.equal(p.ev('fichaConPrecioDeNivel(_sols[0])'), null, 'el préstamo con garantía sigue con su propio costo');
  });

  test('el tope se pregunta también al proponer, antes de que ella acepte, y nunca a PlataChat', async () => {
    const hoy = M.FECHA_TOPE_CREDITOS, abierto = [credito('p1', 1, 100000, dia(hoy, -5), dia(hoy, 10))];
    const TOPE = /hasta Aluminio es uno a la vez/;
    const p = conPreguntas(crm(hoy, EN.hierro, abierto));
    p.ctx._sols = [SOL('90', { fecha_corte: M.calcularFechaCorte(hoy) }),
      SOL('91', { app: 'platachat', fecha_corte: M.calcularFechaCorte(hoy) })];
    p.ev('_solicitudes = _sols');
    p.ev("editarContrapropuesta('90')");
    assert.match(plano(llenarUnico(p)), TOPE, 'arriba del formulario');
    p.ev("guardarContrapropuesta('90')");
    await asentar(8);
    assert.match(ultimaPregunta(p, /^Mandarle a/), /hasta Aluminio es uno a la vez[\s\S]*¿La mando\?$/);
    /* «A cuotas», la quincenal: la misma pregunta. */
    p.ev('_solicitudes = _sols');
    p.ev("editarContrapropuesta('90','quincenal')");
    poner(p, 'pqCap', 300000); poner(p, 'pqN', 2);
    p.ev('filasQuincenalACuotas()');
    [[dia(hoy, 16), 20], [dia(hoy, 31), 20]].forEach(([f, pct], i) => {
      poner(p, 'pqF' + (i + 1), f); poner(p, 'pqP' + (i + 1), pct); poner(p, 'pqK' + (i + 1), '');
    });
    p.ev('_pq.tocadas=true; previsualizarQuincenalACuotas()');
    const antes = p.ctx._confirms.length;
    p.ev("guardarQuincenalACuotas('90')");
    assert.ok(p.ctx._confirms.length > antes, 'llegó a preguntar: ' + JSON.stringify((p.ctx._avisos || []).slice(-1)));
    assert.match(ultimaPregunta(p, /^Mandarle a/), TOPE);
    /* Y la del préstamo con garantía: el tope cuenta los dos productos. */
    p.ev('_solicitudes = _sols');
    p.ev('entradaRespaldoDe = function () { return { datos: {}, referidos: 0, acumulada: 3000000, ajuste: 0, comprometida: 0 }; };');
    p.ev("editarContrapropuesta('90','cuotas')");
    poner(p, 'cqCap', 2000000); poner(p, 'cqMeses', 6);
    const antes2 = p.ctx._confirms.length;
    p.ev("guardarContrapropuestaCuotas('90')");
    assert.ok(p.ctx._confirms.length > antes2, 'llegó a preguntar: ' + JSON.stringify((p.ctx._avisos || []).slice(-1)));
    assert.match(ultimaPregunta(p, /^Mandarle a/), TOPE);
    await asentar(8);
    /* PlataChat: nadie le dijo el tope. */
    p.ev('_solicitudes = _sols');
    p.ev("editarContrapropuesta('91')");
    assert.doesNotMatch(plano(llenarUnico(p)), /uno a la vez/);
  });

  test('una pegada con un «t» imposible en el código se registra con el precio de hoy, sin reventar', () => {
    /* El código SOL se edita a mano en dos minutos: con t = 0,9 o −0,2, armar
       «En su app le salió con el…» reventaba antes de preguntar nada. */
    const hoy = M.REGLAS_VIGENTES_DESDE;
    for (const t of [0.9, -0.2]) {
      const p = conPreguntas(crm(hoy, EN.hierro));
      p.ctx._sols = [{ origen: 'pegada', id: 'peg-1', nombre: SOCIA.nombre, codigo: '', cedula: SOCIA.cedula,
        capital: 300000, tasa: t, costo: 0, total: 0, fecha_corte: null, producto: 'quincenal', creada_en: hoy }];
      p.ev('_solicitudes = _sols');
      assert.equal(p.ev('quincenalDeSolicitud(_sols[0]).visto'), 0, 't = ' + t);
      p.ev("crearDesdeSolicitud('peg-1')");
      assert.doesNotMatch(ultimaPregunta(p, /^Crear el crédito/), /En su app le salió/);
      assert.equal(p.ev('DB.prestamos.length'), 1, 't = ' + t + ': lo registró');
    }
  });

  test('el alta a mano de un crédito de antes de que rigiera el precio de Plata va al estándar, y no lo llama Plata', () => {
    const hoy = dia(M.REGLAS_VIGENTES_DESDE, 1), antes = dia(M.REGLAS_VIGENTES_DESDE, -9);
    const p = conPreguntas(crm(hoy, EN.plata));
    p.ev("nuevoCredito('s1', true)");
    const E = id => p.ctx.document.getElementById(id);
    E('qCap').value = '300000'; E('qNombre').value = SOCIA.nombre; E('qTel').value = SOCIA.telefono;
    E('qFecha').value = M.REGLAS_VIGENTES_DESDE;
    p.ev('calcRapido()');
    assert.equal(E('qCosto').value, '15', 'desde el día en que rige, su precio');
    E('qFecha').value = antes;
    p.ev('calcRapido()');
    assert.equal(E('qCosto').value, '20', 'un trato de antes se pactó al estándar');
    assert.doesNotMatch(plano(E('qCalc').innerHTML), /su precio es el/);
    p.ev('guardarRapido()');
    assert.match(ultimaPregunta(p, /^Registrar el crédito/), /Costo: 20% \(/);
    assert.equal(p.ev('DB.prestamos.slice(-1)[0].costoPct'), 20);
    /* 16-dic-2026 — sin ese crédito: lo que sigue mira la FECHA del trato, no si va al
       día. La página vive el 8-dic, pero el puente lee el reloj de este computador, y
       desde el 16-dic lo veía vencido (corte 15-dic) y la prueba se puso roja sola. */
    p.ev('DB.prestamos.length = 0');
    assert.equal(p.ev("etiquetaCosto(15, DB.socios[0], '" + antes + "')"), ' ⚠️ PACTADO POR DEBAJO DEL ESTÁNDAR');
    assert.equal(p.ev("etiquetaCosto(15, DB.socios[0], '" + M.REGLAS_VIGENTES_DESDE + "')"), ' · precio Plata (su nivel, al día)');
  });

  test('y a cuotas: con un desembolso de antes, cada cuota arranca en el estándar y no se llama Plata', () => {
    const hoy = dia(M.REGLAS_VIGENTES_DESDE, 1), antes = dia(M.REGLAS_VIGENTES_DESDE, -9);
    const p = conPreguntas(crm(hoy, EN.plata));
    p.ev("nuevoCredito('s1', true)");
    poner(p, 'qCap', 300000); poner(p, 'qNombre', SOCIA.nombre); poner(p, 'qTel', SOCIA.telefono); poner(p, 'qFecha', antes);
    p.ev("modoAlta('cuotas')");
    assert.equal(p.ctx.document.getElementById('qaP1').value, '20');
    poner(p, 'qaF1', dia(antes, 14)); poner(p, 'qaF2', dia(antes, 30));
    p.ev('_alta.tocadas=true; calcAltaCuotas()');
    p.ev('guardarRapido()');
    const c = ultimaPregunta(p, /^Registrar el crédito A CUOTAS/);
    assert.ok(c, 'llegó a preguntar: ' + JSON.stringify((p.ctx._avisos || []).slice(-1)));
    assert.doesNotMatch(c, /precio Plata|PRECIO PLATA/);
  });

  test('la propuesta de Plata no abre a un día: si su corte ya pasó o está encima, arranca en el corte de hoy', () => {
    /* Pidió con corte el 15 y Joan le propone el 16: abría a 1 día, y ella
       habría pagado el costo de una quincena por un día. */
    const hoy = dia(M.REGLAS_VIGENTES_DESDE, 9);
    const p = crm(hoy, EN.plata);
    const diasA = f => Math.round((new Date(f + 'T00:00:00') - new Date(hoy + 'T00:00:00')) / 86400000);
    const dias = corte => {
      p.ctx._sols = [SOL('95', { fecha_corte: corte })];
      p.ev('_solicitudes = _sols');
      p.ev("editarContrapropuesta('95')");
      llenarUnico(p);
      return Number(p.ctx.document.getElementById('cpDias').value);
    };
    const deHoy = diasA(M.calcularFechaCorte(hoy));
    assert.ok(deHoy >= 5, 'el corte de hoy deja al menos cinco días');
    assert.equal(dias(dia(hoy, -1)), deHoy, 'su corte ya pasó');
    assert.equal(dias(dia(hoy, 1)), deHoy, 'su corte está encima');
    assert.equal(dias(dia(hoy, deHoy + 15)), deHoy + 15, 'si escogió uno más lejos, ese');
  });
});

/* ======================================================================== */
describe('5c · el Panel en el bolsillo presta al precio de su nivel, como el CRM', () => {
  /* Joan también presta desde el celular (espejo.html, «Prestar» en la ficha).
     Abría en el 20 % a una clienta de Plata y llamaba al 15 «POR DEBAJO DEL
     ESTÁNDAR». */
  async function espejo(hoy, ajuste, prestamos, respaldados) {
    const db = { socios: [socia(ajuste)], prestamos: prestamos || [], respaldados: respaldados || [],
      config: { negocio: 'Tu Garantía' } };
    const E = abrirEspejo({ cartera: db, ahora: hoy + 'T10:00:00', sesion: true });
    await asentar(8);
    /* abrirHoja sube la hoja al principio; el banco no tiene esa caja. */
    E.ctx.document.querySelector = () => ({ scrollTop: 0, style: {},
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } });
    E.ctx._confirms = [];
    /* Sí al cupo; no a la última: así se lee la pregunta sin ir a pedirle el
       número a la nube. */
    E.ctx.confirm = m => { E.ctx._confirms.push(String(m)); return !/^Registrar el crédito/.test(String(m)); };
    return E;
  }
  /* Lo que el navegador pondría en «Costo pactado» al abrir la hoja. */
  const costoDeLaHoja = E => (E.elems.hojaCuerpo.innerHTML.match(/id="crCosto"[^>]*value="(\d+)"/) || [])[1];
  const registrar = (E, fecha, costo) => {
    E.ctx.document.getElementById('crCap').value = '300000';
    E.ctx.document.getElementById('crCosto').value = String(costo);
    E.ctx.document.getElementById('crFecha').value = fecha;
    E.ev('alTeclearCredito(); crearCredito()');
    const r = E.ctx._confirms.filter(m => /^Registrar el crédito/.test(m)).slice(-1)[0];
    assert.ok(r, 'llegó a preguntar: ' + JSON.stringify(E.avisos ? E.avisos.slice(-1) : E.ctx._confirms.slice(-1)));
    return r;
  };

  test('una ficha en Plata y al día abre en su precio, y la pregunta lo nombra como suyo', async () => {
    const hoy = dia(M.REGLAS_VIGENTES_DESDE, 1);
    const E = await espejo(hoy, EN.plata);
    E.ev("abrirNuevoCredito('s1')");
    assert.equal(costoDeLaHoja(E), '15');
    assert.match(plano(E.elems.hojaCuerpo.innerHTML), /su precio es el 15%/);
    assert.match(registrar(E, hoy, 15), /Costo: 15% · precio Plata \(su nivel, al día\) \(/);
    assert.match(registrar(E, hoy, 20), /Costo: 20% ⚠️ POR ENCIMA DE SU PRECIO PLATA \(15%\)/);
    assert.match(registrar(E, dia(M.REGLAS_VIGENTES_DESDE, -9), 15), /Costo: 15% ⚠️ POR DEBAJO DEL ESTÁNDAR/,
      'un trato de antes del día en que rige no tuvo ese precio');
  });

  test('atrasada o en Bronce: el estándar, como siempre', async () => {
    const hoy = dia(M.REGLAS_VIGENTES_DESDE, 1);
    let E = await espejo(hoy, EN.plata, [credito('p1', 1, 100000, dia(hoy, -30), dia(hoy, -15))]);
    E.ev("abrirNuevoCredito('s1')");
    assert.equal(costoDeLaHoja(E), '20', 'atrasada');
    /* Y atrasada en una cuota del préstamo con garantía, sin quincenal: la hoja
       le dice a Joan por qué no es el 15. */
    const conGarantia = { id: 'r1', socioId: 's1', capital: 150000, plazoMeses: 3, fechaDesembolso: dia(hoy, -35),
      cuotas: [1, 2, 3].map(n => ({ n, fecha: dia(hoy, 30 * (n - 1) - 5), capital: 50000, total: 60000, pagado: false })) };
    E = await espejo(hoy, EN.plata, [], [conGarantia]);
    E.ev("abrirNuevoCredito('s1')");
    assert.equal(costoDeLaHoja(E), '20', 'atrasada en el préstamo con garantía');
    assert.match(plano(E.elems.hojaCuerpo.innerHTML), /Está en Plata, pero atrasado: el 15% vuelve cuando se ponga al día/);
    E = await espejo(hoy, EN.bronce);
    E.ev("abrirNuevoCredito('s1')");
    assert.equal(costoDeLaHoja(E), '20', 'Bronce');
    assert.doesNotMatch(plano(E.elems.hojaCuerpo.innerHTML), /su precio es el/);
    assert.match(registrar(E, hoy, 15), /Costo: 15% ⚠️ POR DEBAJO DEL ESTÁNDAR/);
  });

  /* 2-dic-2026 (Joan: «Sí, agrégala») — el CRM preguntaba el tope y el celular
     no: desde el 14-dic, Joan le prestaba desde la calle un segundo crédito a una
     clienta de Aluminio sin que nada se lo dijera. Va DENTRO del mismo «¿Lo
     registro?», como en el alta a mano del CRM. */
  const ALU = desde('aluminio') + 50000;
  const abierto = (id, n, corte) => credito(id, n, 100000, dia(corte, -14), corte);
  const conGarantiaAlDia = hoy => ({ id: 'r1', socioId: 's1', capital: 150000, plazoMeses: 3, fechaDesembolso: dia(hoy, -10),
    cuotas: [1, 2, 3].map(n => ({ n, fecha: dia(hoy, 30 * n - 10), capital: 50000, total: 60000, pagado: false })) });
  async function preguntaDelCelular(ajuste, prestamos, respaldados, cuando) {
    const hoy = cuando || M.FECHA_TOPE_CREDITOS;
    const E = await espejo(hoy, ajuste, prestamos, respaldados);
    E.ev("abrirNuevoCredito('s1')");
    return registrar(E, hoy, 20);
  }

  test('desde el 14-dic, el «¿Lo registro?» del celular dice si el crédito pasa el tope', async () => {
    const hoy = M.FECHA_TOPE_CREDITOS;
    assert.match(await preguntaDelCelular(ALU, [abierto('p1', 1, dia(hoy, 1))]),
      /• Paga el: [^\n]+\n\n⚠️ Clienta De Prueba \(Aluminio\) ya tiene 1 crédito abierto, y hasta Aluminio es uno a la vez\. En la app de Tu Garantía no le sale el botón de pedir\.\n\n¿Lo registro\?$/);
    assert.match(await preguntaDelCelular(EN.bronce, [abierto('p1', 1, dia(hoy, 1)), abierto('p2', 2, dia(hoy, 1))]),
      /⚠️ Clienta De Prueba \(Bronce\) ya tiene 2 créditos abiertos, y desde Bronce el máximo es dos\./);
    assert.match(await preguntaDelCelular(EN.bronce, [abierto('p1', 1, dia(hoy, -5))]),
      /⚠️ Clienta De Prueba \(Bronce\) ya tiene un crédito abierto y está atrasado: el segundo es para quien va al día\./);
    /* El préstamo con garantía también es un crédito abierto, como en el CRM. */
    assert.match(await preguntaDelCelular(ALU, [], [conGarantiaAlDia(hoy)]),
      /⚠️ Clienta De Prueba \(Aluminio\) ya tiene 1 crédito abierto, y hasta Aluminio es uno a la vez\./);
  });

  test('sin pasar el tope, o antes del 14-dic, la pregunta de siempre, sin una línea de más', async () => {
    const hoy = M.FECHA_TOPE_CREDITOS;
    const casos = {
      'Bronce con uno, al día': await preguntaDelCelular(EN.bronce, [abierto('p1', 1, dia(hoy, 1))]),
      'Aluminio sin nada abierto': await preguntaDelCelular(ALU, []),
      'Aluminio con uno, el 13-dic': await preguntaDelCelular(ALU, [abierto('p1', 1, dia(hoy, 1))], [], dia(hoy, -1)),
      'un pagado no cuenta': await preguntaDelCelular(ALU, [Object.assign(abierto('p1', 1, dia(hoy, -1)), { pagado: true, fechaPagado: dia(hoy, -1) })])
    };
    for (const [caso, r] of Object.entries(casos)) {
      assert.doesNotMatch(r, /ya tiene/, caso);
      assert.match(r, /• Paga el: [^\n]+\n\n¿Lo registro\?$/, caso);
    }
  });

  test('pregunta, no frena: si Joan dice que sí, el crédito se registra igual', async () => {
    /* Quien decide prestar es Joan, como en el CRM. */
    const hoy = M.FECHA_TOPE_CREDITOS;
    const E = await espejo(hoy, ALU, [abierto('p1', 1, dia(hoy, 1))]);
    E.ev("NUBE.siguienteNumero = function () { return Promise.resolve(41); }");
    E.ev("abrirNuevoCredito('s1')");
    E.ctx.confirm = m => { E.ctx._confirms.push(String(m)); return true; };
    E.ctx.document.getElementById('crCap').value = '300000';
    E.ctx.document.getElementById('crCosto').value = '20';
    E.ctx.document.getElementById('crFecha').value = hoy;
    E.ev('alTeclearCredito(); crearCredito()');
    await asentar(8);
    assert.ok(E.ctx._confirms.some(m => /ya tiene 1 crédito abierto/.test(m)), 'no preguntó por el tope');
    const nuevos = E.json("DB.prestamos.filter(function (p) { return p.id !== 'p1'; }).map(function (p) { return [p.numero, p.capital, p.pagado]; })");
    assert.deepEqual(nuevos, [[41, 300000, false]]);
  });
});

/* ======================================================================== */
describe('6 · los términos lo dicen sin cifras, con la fecha del día en que sale', () => {
  const HT = leer('legal/terminos.html'), T = visible(HT);
  const seccion = id => visible((HT.match(new RegExp('<section id="' + id + '">([\\s\\S]*?)</section>')) || [])[1] || '');

  test('tienen la lista de REGLAS_VIGENTES_DESDE, y encima de ella solo las más nuevas', () => {
    /* 22-dic-2026 — LA DEL 7-DIC YA NO ES LA MÁS NUEVA: el código por mensaje de
       texto sale el 22-dic (pruebas/la-politica-del-22-dic.test.js amarra sus
       fechas). Se cuida lo mismo: que el día de las reglas tenga su lista, y que
       arriba no haya una fecha anterior. */
    const listas = [...T.matchAll(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/g)].map(m => isoDe(m[1]));
    const i = listas.indexOf(M.REGLAS_VIGENTES_DESDE);
    assert.ok(i >= 0, 'los términos no tienen la lista del día en que rigen las reglas');
    assert.ok(listas.slice(0, i).every(l => l > M.REGLAS_VIGENTES_DESDE), 'encima hay una lista que no es más nueva');
    assert.ok(isoDe((T.match(/Última actualización: (\d{1,2} de \w+ de \d{4})/) || [])[1]) >= M.REGLAS_VIGENTES_DESDE);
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

  test('ni los comentarios del código: la página se publica entera', () => {
    /* Revisión del 1-dic (#17): el comentario que citaba a Joan decía la cifra,
       y cualquiera la lee con «ver código fuente». */
    const comentarios = (HT.match(/<!--[\s\S]*?-->/g) || []).join('\n');
    assert.ok(comentarios.length > 1000, 'no encontró los comentarios');
    assert.ok(!/\d\s?%/.test(comentarios), 'un porcentaje en un comentario de los términos');
  });

  /* 21-dic-2026 (v185) — el párrafo de los niveles vivía en la portada (index.html) y se
     mudó, entero, a la pestaña «Cómo funciona». La frase que el punto 7 desmiente no la
     dice ninguna de las cinco páginas del sitio. */
  /* 21-dic-2026 (v186) — Joan pidió dejar «Cómo funciona» en lo mínimo y el párrafo de los
     niveles salió del sitio: la regla se la dice la app a quien ya es cliente (el aviso de
     Inicio y el punto 7, que cuidan las pruebas de arriba). Aquí queda que, si una página
     del sitio vuelve a hablar de lo que cambia con el nivel, lo diga como el punto 7. */
  test('si el sitio habla de lo que cambia con el nivel, dice lo mismo que el punto 7', () => {
    SITIO.todas().forEach(({ pagina, html }) => {
      const h = visible(html);
      assert.doesNotMatch(h, /el nivel es el nombre de lo que llevas construido/, pagina);
      if (/créditos cuestan menos|cuesta menos/.test(h)) {
        assert.match(h, /desde plata, si vas al día, tus créditos cuestan menos/, pagina + ' habla de pagar menos y no dice la regla del punto 7');
      }
      /* Revisión del 1-dic (#16): el segundo pide estar al día, como el punto 7. */
      if (/abiertos a la vez|desde bronce/.test(h)) {
        assert.match(h, /uno hasta aluminio, y desde bronce dos, el segundo si vas al día/, pagina + ' habla de cuántos créditos y no dice la regla del punto 7');
      }
    });
  });
});

/* ======================================================================== */
describe('7 · la fecha del día en que sale se mueve junta', () => {
  test('VERSION_APP de la app es la de las reglas, o una más nueva', () => {
    /* 22-dic-2026 — decía «es la de las reglas»: el 22-dic la app sale otra vez
       (el código por mensaje de texto) y las reglas no cambian. */
    const app = (leer('app/socio.html').match(/var VERSION_APP = '([\d-]+)'/) || [])[1];
    assert.ok(app >= M.REGLAS_VIGENTES_DESDE, 'la app dice «' + app + '», antes del día en que rigen las reglas');
  });
  test('la llave del aviso de Inicio es la del día en que sale', () => {
    const llave = (leer('app/socio.html').match(/llave: 'tg_aviso_niveles_(\d{8})_'/) || [])[1];
    assert.equal(llave, M.REGLAS_VIGENTES_DESDE.replace(/-/g, ''), 'si sale otro día, la llave del aviso también se mueve');
  });
});
