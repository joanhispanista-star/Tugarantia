/* ============================================================================
 * Pruebas del motor de reglas — Tu Garantía v1
 * Sin dependencias: corredor de pruebas nativo de Node.
 *
 *   node --test
 *
 * Las fechas esperadas están calculadas a mano contra el calendario real
 * colombiano (no salieron del propio motor), para que la prueba valga.
 * ==========================================================================*/

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/motor.js');

/* ==========================================================================
 * §7 — calcularFechaCorte
 * ======================================================================== */

describe('calcularFechaCorte — cortes fijos (§7)', () => {

  test('corta el 15 cuando hay margen de sobra', () => {
    assert.equal(M.calcularFechaCorte('2026-07-01'), '2026-07-15');
  });

  test('corta el último día del mes si el 15 ya pasó', () => {
    assert.equal(M.calcularFechaCorte('2026-07-16'), '2026-07-31');
  });

  test('acepta Date y "YYYY-MM-DD" indistintamente', () => {
    const conTexto = M.calcularFechaCorte('2026-07-01');
    const conDate = M.calcularFechaCorte(new Date(2026, 6, 1));
    assert.equal(conTexto, conDate);
  });

  test('no se cuelga con la trampa de UTC (new Date("...") caería un día antes)', () => {
    // Si se parseara en UTC, el 2026-07-01 sería 30-jun en Bogotá y el corte
    // seguiría siendo el 15, pero el desembolso del 2026-07-16 daría 2026-07-31
    // por accidente. Este par lo detecta.
    assert.equal(M.calcularFechaCorte('2026-07-10'), '2026-07-15'); // 5 días justos
    assert.equal(M.calcularFechaCorte('2026-07-11'), '2026-07-31'); // 4 días
  });

  test('el corte nominal siempre es un 15 o un último día de mes — barrido de 2026', () => {
    const f = new Date(2026, 0, 1);
    while (f.getFullYear() === 2026) {
      const d = M.detalleFechaCorte(f);
      const n = M.aFechaLocal(d.fecha_corte_nominal);
      const ultimo = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
      assert.ok(n.getDate() === 15 || n.getDate() === ultimo,
        `${M.iso(f)} → nominal ${d.fecha_corte_nominal}, que no es 15 ni fin de mes`);
      f.setDate(f.getDate() + 1);
    }
  });
});

describe('calcularFechaCorte — ventana mínima de 5 días (§7.3)', () => {

  test('5 días exactos: se queda en ese corte', () => {
    const d = M.detalleFechaCorte('2026-07-10');
    assert.equal(d.fecha_corte, '2026-07-15');
    assert.equal(d.dias_al_corte, 5);
    assert.deepEqual(d.cortes_saltados, []);
  });

  test('4 días: se pasa al corte siguiente', () => {
    const d = M.detalleFechaCorte('2026-07-11');
    assert.equal(d.fecha_corte, '2026-07-31');
    assert.equal(d.dias_al_corte, 20);
    assert.deepEqual(d.cortes_saltados, ['2026-07-15']);
  });

  test('desembolso el mismo día del corte: se va al siguiente', () => {
    assert.equal(M.calcularFechaCorte('2026-07-15'), '2026-07-31');
  });

  test('1 día antes del corte: se va al siguiente', () => {
    assert.equal(M.calcularFechaCorte('2026-07-14'), '2026-07-31');
  });

  test('la ventana se mide contra la fecha YA corrida por festivo (D1)', () => {
    // 15-nov-2026 es domingo y el 16 es festivo (Cartagena, Ley Emiliani):
    // el corte real es el martes 17. Del 12 al 17 hay 5 días → se conserva.
    // Si se midiera contra el 15 nominal (3 días) se saltaría al 30.
    const d = M.detalleFechaCorte('2026-11-12');
    assert.equal(d.fecha_corte, '2026-11-17');
    assert.equal(d.dias_al_corte, 5);
  });

  test('nunca devuelve un corte a menos de 5 días — barrido de todo 2026', () => {
    const f = new Date(2026, 0, 1);
    while (f.getFullYear() === 2026) {
      const corte = M.aFechaLocal(M.calcularFechaCorte(f));
      const dias = M.diasEntre(f, corte);
      assert.ok(dias >= 5, `${M.iso(f)} → ${M.iso(corte)} son ${dias} días`);
      assert.notEqual(corte.getDay(), 0, `${M.iso(corte)} cayó domingo`);
      assert.equal(M.esFestivo(corte), false, `${M.iso(corte)} es festivo`);
      f.setDate(f.getDate() + 1);
    }
  });
});

describe('calcularFechaCorte — domingos y festivos (§7.1)', () => {

  test('corte en domingo → lunes siguiente (31-may-2026 es domingo)', () => {
    const d = M.detalleFechaCorte('2026-05-18');
    assert.equal(d.fecha_corte_nominal, '2026-05-31');
    assert.equal(d.fecha_corte, '2026-06-01');
    assert.equal(d.corrido_por, 'domingo');
    assert.equal(d.dias_corridos, 1);
  });

  test('corte en festivo entre semana → día siguiente (Corpus Christi, 31-may-2027, lunes)', () => {
    const d = M.detalleFechaCorte('2027-05-20');
    assert.equal(d.fecha_corte_nominal, '2027-05-31');
    assert.equal(M.esFestivo('2027-05-31'), true);
    assert.equal(d.fecha_corte, '2027-06-01');
    assert.equal(d.corrido_por, 'festivo');
  });

  test('corte en festivo del 15 → 15-ago-2022 fue lunes y festivo (Asunción)', () => {
    const d = M.detalleFechaCorte('2022-08-01');
    assert.equal(d.fecha_corte_nominal, '2022-08-15');
    assert.equal(d.fecha_corte, '2022-08-16');
    assert.equal(d.corrido_por, 'festivo');
  });

  test('domingo + festivo seguidos → salta los dos (15-nov-2026 dom, 16 festivo)', () => {
    const d = M.detalleFechaCorte('2026-11-01');
    assert.equal(d.fecha_corte_nominal, '2026-11-15');
    assert.equal(d.fecha_corte, '2026-11-17');
    assert.equal(d.dias_corridos, 2);
    assert.equal(d.corrido_por, 'domingo');
  });

  test('el sábado SÍ es día de corte, no se corre (D2)', () => {
    const d = M.detalleFechaCorte('2026-02-20');
    assert.equal(d.fecha_corte, '2026-02-28');           // sábado
    assert.equal(M.aFechaLocal('2026-02-28').getDay(), 6);
    assert.equal(d.dias_corridos, 0);
  });

  test('el corte puede empujar al mes (y al año) siguiente: 31-dic-2028 es domingo y el 1-ene es festivo', () => {
    const d = M.detalleFechaCorte('2028-12-18');
    assert.equal(d.fecha_corte_nominal, '2028-12-31');
    assert.equal(d.fecha_corte, '2029-01-02');
    assert.equal(d.dias_corridos, 2);
  });
});

describe('calcularFechaCorte — febrero', () => {

  test('febrero común: el último día es el 28 (2026)', () => {
    assert.equal(M.calcularFechaCorte('2026-02-20'), '2026-02-28');
  });

  test('febrero bisiesto: el último día es el 29 (2028, martes)', () => {
    assert.equal(M.calcularFechaCorte('2028-02-20'), '2028-02-29');
  });

  test('febrero bisiesto: nunca aparece un 30 de febrero', () => {
    for (let dia = 1; dia <= 29; dia++) {
      const corte = M.calcularFechaCorte(new Date(2028, 1, dia));
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(corte));
      assert.doesNotThrow(() => M.aFechaLocal(corte));
    }
  });

  test('febrero + domingo + ventana mínima: 28-feb-2027 es domingo, corre al 1-mar y ya no alcanza', () => {
    const d = M.detalleFechaCorte('2027-02-25');
    assert.equal(d.fecha_corte_nominal, '2027-03-15');
    assert.equal(d.fecha_corte, '2027-03-15');
    assert.deepEqual(d.cortes_saltados, ['2027-03-01']);
  });

  test('febrero corto no rompe el cruce desde enero', () => {
    // 31-ene-2026 queda a 3 días (no alcanza) y el 15-feb es domingo → lunes 16.
    const d = M.detalleFechaCorte('2026-01-28');
    assert.deepEqual(d.cortes_saltados, ['2026-01-31']);
    assert.equal(d.fecha_corte_nominal, '2026-02-15');
    assert.equal(d.fecha_corte, '2026-02-16');
  });

  test('cruce de año: 28-dic no alcanza el 31, se va al 15 de enero', () => {
    const d = M.detalleFechaCorte('2026-12-28');
    assert.equal(d.fecha_corte, '2027-01-15');
    assert.deepEqual(d.cortes_saltados, ['2026-12-31']);
  });
});

describe('calcularFechaCorte — entradas inválidas', () => {
  test('rechaza fechas que no existen', () => {
    assert.throws(() => M.calcularFechaCorte('2026-02-30'), /no existe/);
  });
  test('rechaza formatos raros', () => {
    assert.throws(() => M.calcularFechaCorte('15/07/2026'), /YYYY-MM-DD/);
    assert.throws(() => M.calcularFechaCorte('ayer'), /YYYY-MM-DD/);
    assert.throws(() => M.calcularFechaCorte(20260715), /YYYY-MM-DD/);
    assert.throws(() => M.calcularFechaCorte(null), /YYYY-MM-DD/);
  });
});

/* ==========================================================================
 * Festivos colombianos (§7.2) — validación independiente del calendario
 * ======================================================================== */

describe('festivos colombianos', () => {

  test('2026 tiene los 18 festivos de ley', () => {
    assert.equal(Object.keys(M.festivosDelAnio(2026)).length, 18);
  });

  test('fijos que no se corren', () => {
    ['2026-01-01', '2026-05-01', '2026-07-20', '2026-08-07', '2026-12-08', '2026-12-25']
      .forEach(f => assert.equal(M.esFestivo(f), true, f));
  });

  test('Ley Emiliani: se corren al lunes', () => {
    assert.equal(M.esFestivo('2026-01-06'), false); // martes
    assert.equal(M.esFestivo('2026-01-12'), true);  // Reyes, lunes
    assert.equal(M.esFestivo('2026-03-19'), false); // jueves
    assert.equal(M.esFestivo('2026-03-23'), true);  // San José, lunes
    assert.equal(M.esFestivo('2026-08-15'), false); // sábado
    assert.equal(M.esFestivo('2026-08-17'), true);  // Asunción, lunes
    assert.equal(M.esFestivo('2026-11-16'), true);  // Cartagena, lunes
  });

  test('Ley Emiliani: si ya cae lunes, se queda quieto', () => {
    assert.equal(M.aFechaLocal('2026-06-29').getDay(), 1);
    assert.equal(M.esFestivo('2026-06-29'), true);  // San Pedro
    assert.equal(M.esFestivo('2026-10-12'), true);  // Día de la Raza
  });

  test('Pascua 2026 = 5 de abril, y los móviles que dependen de ella', () => {
    assert.equal(M.iso(M.pascua(2026)), '2026-04-05');
    assert.equal(M.esFestivo('2026-04-02'), true); // Jueves Santo
    assert.equal(M.esFestivo('2026-04-03'), true); // Viernes Santo
    assert.equal(M.esFestivo('2026-05-18'), true); // Ascensión
    assert.equal(M.esFestivo('2026-06-08'), true); // Corpus Christi
    assert.equal(M.esFestivo('2026-06-15'), true); // Sagrado Corazón
    assert.equal(M.esFestivo('2026-04-05'), false); // el domingo de Pascua no es festivo de ley
  });

  test('Pascua 2027 = 28 de marzo', () => {
    assert.equal(M.iso(M.pascua(2027)), '2027-03-28');
    assert.equal(M.esFestivo('2027-03-25'), true); // Jueves Santo
    assert.equal(M.esFestivo('2027-05-31'), true); // Corpus Christi
  });

  test('siguienteDiaHabilDeCorte salta domingos y festivos, no sábados', () => {
    assert.equal(M.iso(M.siguienteDiaHabilDeCorte('2026-11-15')), '2026-11-17');
    assert.equal(M.iso(M.siguienteDiaHabilDeCorte('2026-02-28')), '2026-02-28'); // sábado
  });
});

/* ==========================================================================
 * §5 — calcularTasa
 * ======================================================================== */

describe('calcularTasa — el costo es SIEMPRE 20% (29-jul-2026)', () => {

  test('EL COSTO NO DEPENDE DE NADA: siempre 20%', () => {
    assert.equal(M.TASA_CREDITO, 0.20);
    assert.equal(M.calcularTasa(0, 500000), 0.20);
    assert.equal(M.calcularTasa(250000, 500000), 0.20);
    assert.equal(M.calcularTasa(500000, 500000), 0.20);
    assert.equal(M.calcularTasa(50000000, 500000), 0.20);
  });

  test('por más garantía que tenga, paga lo mismo: la garantía ya no compra precio', () => {
    const capital = 1000000;
    const tasas = [0, 500000, 1000000, 5000000, 99000000].map(g => M.calcularTasa(g, capital));
    assert.equal(new Set(tasas).size, 1, 'una sola tasa para todos');
    assert.equal(tasas[0], 0.20);
  });

  test('calcularCosto da el 20% en pesos, redondeado', () => {
    assert.equal(M.calcularCosto(500000), 100000);
    assert.equal(M.calcularCosto(333333), 66667);   // 66.666,6
    assert.equal(M.calcularCosto(1), 0);            // 0,2 → 0
  });

  test('capital cero o negativo sigue siendo un error, no un cálculo raro', () => {
    assert.throws(() => M.calcularTasa(100000, 0), /mayor que cero/);
    assert.throws(() => M.calcularTasa(100000, -1), /negativo/);
    assert.throws(() => M.calcularTasa(-1, 100000), /negativo/);
    assert.throws(() => M.calcularCosto(0), /mayor que cero/);
  });

  test('los escalones viejos ya no existen ni por accidente', () => {
    assert.equal(M.ESCALONES_TASA, undefined);
    assert.equal(M.siguienteEscalon, undefined);
    assert.equal(M.calcularCobertura, undefined);
  });
});

/* ==========================================================================
 * §5 — calcularCupo
 * ======================================================================== */

describe('calcularCupo — LA GARANTÍA, UNO A UNO (5-ago-2026)', () => {

  /* Esta suite comprobaba los cuatro factores de nivel (1,5 · 2 · 2,5 · 3).
     Ya no hay factores: el cupo es la garantía y nada más, así que lo que
     comprueba ahora es justamente que el nivel NO lo mueva. */
  test('el mismo cupo en los cuatro niveles: el nivel ya no lo multiplica', () => {
    assert.equal(M.calcularCupo(500000, 'bronce'), 500000);
    assert.equal(M.calcularCupo(500000, 'plata'), 500000);
    assert.equal(M.calcularCupo(500000, 'oro'), 500000);
    assert.equal(M.calcularCupo(500000, 'platino'), 500000);
  });

  test('EL FACTOR DE CUPO NO EXISTE MÁS, ni como dato suelto', () => {
    assert.equal(M.FACTOR_CUPO, undefined,
      'exportarlo dejaría a una pantalla pintando "×2 tu garantía"');
  });

  test('puede pedir exactamente lo que respalda, ni un peso más', () => {
    assert.equal(M.calcularCupo(200000, 'bronce'), 200000);
    assert.equal(M.calcularCupo(115000, 'plata'), 115000);
  });

  test('sin garantía no hay cupo', () => {
    assert.equal(M.calcularCupo(0, 'platino'), 0);
  });

  test('redondea hacia abajo, nunca regala pesos (D8)', () => {
    assert.equal(M.calcularCupo(100001, 'plata'), 100001);
    assert.equal(M.calcularCupo(33333.75, 'oro'), 33333);
  });

  test('acepta el nivel con espacios o mayúsculas', () => {
    assert.equal(M.calcularCupo(100000, ' Oro '), 100000);
    assert.equal(M.calcularCupo(100000, 'PLATINO'), 100000);
  });

  test('un nivel inventado sigue siendo error, aunque ya no mueva el cupo', () => {
    /* 2-sep-2026: 'diamante' dejó de servir como inventado — ahora es un
       nivel de verdad. El nombre imposible de las pruebas es kriptonita. */
    assert.throws(() => M.calcularCupo(100000, 'kriptonita'), /nivel desconocido/);
    assert.throws(() => M.calcularCupo(100000, ''), /nivel desconocido/);
  });

  test('sin nivel funciona: el cupo no depende de él', () => {
    assert.equal(M.calcularCupo(100000), 100000);
    assert.equal(M.calcularCupo(100000, undefined), 100000);
  });

  test('EL SEGUNDO CRÉDITO DA 115.000 EXACTOS, que es el número que pidió Joan', () => {
    // Cupón lleno, 100.000 pedidos y pagados en fecha: 20.000 de costo, 15.000
    // de garantía. Con el factor de plata daba 230.000, y por eso el factor se fue.
    const gana = M.garantiaQueDejaUnCredito(100000, true);
    assert.equal(gana, 16000);
    assert.equal(M.calcularCupo(100000 + gana, 'plata'), 116000);
  });

  test('la plataforma llega hasta 20 millones y ahí se planta', () => {
    assert.equal(M.CUPO_MAXIMO, 20000000);
    assert.equal(M.calcularCupo(20000000, 'platino'), 20000000);
    assert.equal(M.calcularCupo(50000000, 'platino'), 20000000, 'no pasa del techo');
    assert.equal(M.calcularCupo(6000000, 'platino'), 6000000, 'debajo del techo, la fórmula manda');
  });
});

describe('proyeccionNiveles — los tramos, para que la pantalla no los invente', () => {

  test('nueve filas, cada una con su tramo en pesos', () => {
    const p = M.proyeccionNiveles(1000000, 'plata');
    assert.equal(p.length, M.TRAMOS_NIVEL.length);
    assert.deepEqual(p.map(x => x.nivel), M.NIVELES);
    p.forEach((x, i) => {
      assert.equal(x.desde, M.TRAMOS_NIVEL[i].desde);
      assert.equal(x.hasta, i + 1 < M.TRAMOS_NIVEL.length ? M.TRAMOS_NIVEL[i + 1].desde : null,
        x.nivel + ': el tramo no cierra donde abre el siguiente');
      assert.equal(x.nombre, M.nombreNivel(x.nivel));
    });
  });

  test('el cupo es el MISMO en todas: el nivel no lo mueve', () => {
    const p = M.proyeccionNiveles(1000000, 'plata');
    assert.ok(p.every(x => x.cupo === 1000000));
    assert.ok(p.every(x => x.mueve_el_cupo === false));
  });

  test('`factor` ya no viaja: ninguna pantalla puede prometer un múltiplo', () => {
    M.proyeccionNiveles(1000000, 'plata').forEach(x => assert.equal(x.factor, undefined));
    M.reglasResumen().niveles.forEach(n => assert.equal(n.factor, undefined));
  });

  test('TODOS los niveles dan dos prórrogas — decisión de Joan del 2-sep', () => {
    /* «todos inician con 2 prórrogas»: el nivel dejó de decidir prórrogas y
       quedó como título del tamaño de la garantía. Los bronce de ayer (1)
       GANARON una; nadie perdió. Si esta prueba falla porque alguien
       diferenció de nuevo, que sea a sabiendas y con la letra de los términos
       cambiada primero. */
    M.proyeccionNiveles(0).forEach(x => assert.equal(x.prorrogas, 2, x.nivel));
  });

  test('marca en cuál está parado y cuáles ya pasó', () => {
    const p = M.proyeccionNiveles(500000, 'oro');
    assert.deepEqual(p.map(x => x.actual),
      [false, false, false, false, true, false, false, false, false]);
    assert.deepEqual(p.map(x => x.alcanzado),
      [true, true, true, true, true, false, false, false, false]);
  });
});

describe('el freno por ingreso viene APAGADO (5-ago-2026)', () => {

  test('la constante está en false, y eso es la decisión de Joan', () => {
    assert.equal(M.FRENO_INGRESO.activo, false);
    assert.equal(M.FRENO_INGRESO.fraccion_quincena, 0.30);
  });

  test('apagado no toca nada, tenga el socio el ingreso que tenga', () => {
    const r = M.frenarPorIngreso(1000000, { ingreso_quincenal: 100000 });
    assert.equal(r.cupo, 1000000);
    assert.equal(r.aplicado, false);
    assert.equal(r.activo, false);
    assert.equal(r.tope_por_ingreso, null);
  });

  test('encendido topa la cuota a la fracción de la quincena', () => {
    // Quincena de 2.000.000, fracción 0,30 → cuota máxima 600.000 → capital
    // 500.000, porque la cuota es capital + el 20% de costo.
    const r = M.frenarPorIngreso(1000000, { activo: true, ingreso_quincenal: 2000000 });
    assert.equal(r.tope_por_ingreso, 500000);
    assert.equal(r.cupo, 500000);
    assert.equal(r.aplicado, true);
    assert.equal(r.cuota_maxima, 600000);
    assert.ok(r.cuota_maxima <= 2000000 * 0.30);
  });

  test('encendido nunca SUBE un cupo: solo topa', () => {
    const r = M.frenarPorIngreso(100000, { activo: true, ingreso_quincenal: 5000000 });
    assert.equal(r.cupo, 100000);
    assert.equal(r.aplicado, false);
  });

  test('encendido pero sin ingreso declarado no topa: no se castiga al que no contestó', () => {
    const r = M.frenarPorIngreso(1000000, { activo: true });
    assert.equal(r.cupo, 1000000);
    assert.equal(r.tope_por_ingreso, null);
    assert.equal(M.cupoPorIngreso(0), null);
  });

  test('la fracción se puede mover desde Ajustes', () => {
    assert.equal(M.cupoPorIngreso(1200000, { fraccion_quincena: 0.50 }), 500000);
    assert.throws(() => M.cupoPorIngreso(1200000, { fraccion_quincena: 30 }), /decimal/);
  });

  test('EL FRENO EXISTE PORQUE EL 15% COMPONE: al crédito 24 la cuota es absurda', () => {
    let g = 100000, pide = 0, costo = 0;
    for (let i = 1; i <= 24; i++) {
      pide = M.calcularCupo(g, 'bronce');
      costo = M.calcularCosto(pide);
      g += M.garantiaQueDejaUnCredito(pide, true);
    }
    assert.equal(pide, 3037608);
    assert.equal(costo, 607522, 'solo el costo de la quincena');
    assert.equal(pide + costo, 3645130, 'la cuota entera');
    // Y con el freno encendido para una quincena de 3.000.000 no pasa de ahí.
    const r = M.frenarPorIngreso(pide, { activo: true, ingreso_quincenal: 3000000 });
    assert.equal(r.cupo, 750000);
    assert.equal(r.aplicado, true);
  });
});

/* ==========================================================================
 * §3 nuevo — la garantía se gana dato por dato (27-jul-2026)
 * ======================================================================== */

function datosCompletos() {
  const d = {};
  M.DATOS_KYC.forEach(x => { d[x.id] = x.tipo === 'si' ? true : 'algo'; });
  return d;
}

describe('garantiaPorDatos — el cupón se gana entregando información', () => {

  test('COMPLETAR TODO DA EXACTAMENTE 100.000', () => {
    const r = M.garantiaPorDatos(datosCompletos());
    assert.equal(r.total, 100000);
    assert.equal(r.total, M.CUPON_KYC_MAXIMO);
    assert.equal(r.porcentaje, 100);
    assert.equal(r.faltantes.length, 0);
    assert.equal(r.siguiente, null);
  });

  test('la suma de los 15 datos da 100.000, ni uno de más ni de menos', () => {
    const suma = M.DATOS_KYC.reduce((t, d) => t + d.valor, 0);
    assert.equal(suma, 100000);
    assert.equal(M.DATOS_KYC.length, 15);
  });

  test('sin dar nada, no hay cupón', () => {
    const r = M.garantiaPorDatos({});
    assert.equal(r.total, 0);
    assert.equal(r.porcentaje, 0);
    assert.equal(r.completos.length, 0);
    assert.equal(r.faltantes.length, 15);
  });

  test('cada dato que entrega le sube la garantía, uno por uno', () => {
    const d = {};
    let anterior = 0;
    M.DATOS_KYC.forEach(x => {
      d[x.id] = x.tipo === 'si' ? true : 'algo';
      const r = M.garantiaPorDatos(d);
      assert.ok(r.total > anterior, 'el dato ' + x.id + ' no sumó nada');
      assert.equal(r.total - anterior, x.valor, 'el dato ' + x.id + ' sumó distinto de lo que dice');
      anterior = r.total;
    });
    assert.equal(anterior, 100000);
  });

  test('le sugiere primero el dato que más garantía le suelta', () => {
    const r = M.garantiaPorDatos({});
    assert.equal(r.siguiente.id, 'foto_selfie');
    assert.equal(r.siguiente.valor, 18000);
  });

  test('un dato vacío o en blanco no cuenta como entregado', () => {
    assert.equal(M.garantiaPorDatos({ nombre: '' }).total, 0);
    assert.equal(M.garantiaPorDatos({ nombre: '   ' }).total, 0);
    assert.equal(M.garantiaPorDatos({ nombre: null }).total, 0);
    assert.equal(M.garantiaPorDatos({ whatsapp: false }).total, 0);
    assert.equal(M.garantiaPorDatos({ nombre: 'Ana' }).total, 5000);
  });

  test('la selfie y las fotos son lo que más pesa, que es lo que más baja el riesgo', () => {
    const porId = {};
    M.DATOS_KYC.forEach(d => { porId[d.id] = d.valor; });
    assert.ok(porId.foto_selfie > porId.referencia);
    assert.ok(porId.foto_cedula_frente > porId.correo);
    assert.ok(porId.referencia > porId.celular2);
  });

  test('entradas raras no rompen', () => {
    assert.equal(M.garantiaPorDatos(null).total, 0);
    assert.equal(M.garantiaPorDatos(undefined).total, 0);
    assert.throws(() => M.garantiaPorDatos('hola'), /se esperaba un objeto/);
  });
});

describe('garantiaPorReferidos — 5.000, pero solo si el referido paga', () => {

  test('un referido que ya pagó suma 5.000', () => {
    assert.equal(M.garantiaPorReferidos([{ nombre: 'Luis', pago_puntual: true }]), 5000);
    assert.equal(M.GARANTIA_POR_REFERIDO, 5000);
  });

  test('EL REFERIDO QUE NO HA PAGADO NO SUMA NADA', () => {
    assert.equal(M.garantiaPorReferidos([{ nombre: 'Luis', pago_puntual: false }]), 0);
    assert.equal(M.garantiaPorReferidos([{ nombre: 'Luis' }]), 0);
    assert.equal(M.garantiaPorReferidos([{}, {}, {}]), 0);
  });

  test('cuenta solo los que pagaron, de una lista mezclada', () => {
    const lista = [
      { nombre: 'A', pago_puntual: true }, { nombre: 'B', pago_puntual: false },
      { nombre: 'C', pago_puntual: true }, { nombre: 'D' }
    ];
    assert.equal(M.garantiaPorReferidos(lista), 10000);
  });

  test('traer diez que pagan son 50.000', () => {
    const diez = Array.from({ length: 10 }, (_, i) => ({ nombre: 'R' + i, pago_puntual: true }));
    assert.equal(M.garantiaPorReferidos(diez), 50000);
  });

  test('también acepta que le pasen el número de los que ya pagaron', () => {
    assert.equal(M.garantiaPorReferidos(3), 15000);
    assert.equal(M.garantiaPorReferidos(0), 0);
  });

  test('sin referidos, cero', () => {
    assert.equal(M.garantiaPorReferidos([]), 0);
    assert.equal(M.garantiaPorReferidos(null), 0);
    assert.equal(M.garantiaPorReferidos(undefined), 0);
    assert.throws(() => M.garantiaPorReferidos('dos'), /se esperaba una lista/);
  });
});

describe('garantiaTotal — de dónde sale cada peso', () => {

  test('suma las tres fuentes y las deja separadas', () => {
    /* 6-ago-2026: la ficha va A MEDIAS a propósito. Con la ficha completa el
       cupón ya ocupa todo el techo de la garantía prestada y los referidos no
       tienen dónde entrar (ver el tope, más abajo): este caso mide que las tres
       fuentes se sumen y se muestren por separado, así que necesita el hueco. */
    const g = M.garantiaTotal({
      datos: { nombre: 'Ana', cedula: '123', celular: '300' },   // 18.000
      referidos: [{ pago_puntual: true }, { pago_puntual: true }],
      acumulada: 300000
    });
    assert.deepEqual(g, { cupon: 18000, referidos: 10000, acumulada: 300000, ajuste: 0, total: 328000 });
  });

  test('el socio recién llegado que no ha dado nada arranca en cero', () => {
    assert.equal(M.garantiaTotal({}).total, 0);
  });

  test('el que llena todo el perfil ya puede pedir sin haber pagado nunca', () => {
    const g = M.garantiaTotal({ datos: datosCompletos() });
    assert.equal(g.total, 100000);
    // 5-ago-2026: el cupo es la garantía uno a uno. Con la ficha completa el
    // socio arranca con 100.000 —"todos inician con 100.000", dijo Joan— y no
    // con los 150.000 que le regalaba el factor de bronce.
    assert.equal(M.calcularCupo(g.total, 'bronce'), 100000);
  });

  test('AJUSTE DE MIGRACIÓN: Joan puede reconocerle de más a un cliente viejo (§13)', () => {
    const g = M.garantiaTotal({ acumulada: 100000, ajuste: 250000 });
    assert.equal(g.ajuste, 250000);
    assert.equal(g.total, 350000);
  });

  test('el ajuste también puede restar, si el cálculo quedó generoso', () => {
    const g = M.garantiaTotal({ acumulada: 300000, ajuste: -100000 });
    assert.equal(g.total, 200000);
  });

  test('pero la garantía nunca queda negativa por un ajuste', () => {
    const g = M.garantiaTotal({ acumulada: 50000, ajuste: -900000 });
    assert.equal(g.total, 0);
    assert.equal(g.ajuste, -900000, 'el ajuste queda registrado tal cual, para poder auditarlo');
  });

  test('sin ajuste, todo sigue igual que antes', () => {
    const sin = M.garantiaTotal({ datos: datosCompletos(), acumulada: 100000 });
    const cero = M.garantiaTotal({ datos: datosCompletos(), acumulada: 100000, ajuste: 0 });
    assert.equal(sin.total, cero.total);
    assert.equal(sin.ajuste, 0);
  });

  test('un ajuste que no es número es error, no un cero silencioso', () => {
    assert.throws(() => M.garantiaTotal({ ajuste: 'mucho' }), /se esperaba un número/);
  });
});

/* ==========================================================================
 * §4 — acumularGarantia
 * ======================================================================== */

describe('acumularGarantia — el 80% del costo, pague cuando pague (23-sep-2026)', () => {

  /* HISTORIA DEL FACTOR, que es lo que da sentido a estas pruebas:
       29-jul-2026  0,90 en fecha · la mitad tarde
        5-ago-2026  0,75 en fecha · 0,375 tarde  (el resto: 10% operativo,
                    15% amortizando el cupón regalado)
       23-sep-2026  0,80 SIEMPRE. Decisión de Joan: «de lo que paga adicional
                    el cliente fuera del capital son las ganancias, pero de esas
                    ganancias un 80% va para sumarle a la garantía del cliente y
                    el 20% para la empresa. así de sencillo».

     Y con eso se fue EL BONO POR PUNTUALIDAD. Joan lo eligió a sabiendas —se le
     puso delante que su marca es «tu historial es tu garantía» y que pagar a
     tiempo dejaba de tener premio—. Las pruebas que exigían que el atrasado
     acumulara la mitad no se «arreglaron»: se derogaron, y quedan nombradas
     acá abajo para que nadie las reponga creyendo que faltaban. */
  test('PAGANDO EN FECHA: cada peso de costo deja 80 centavos de cupo', () => {
    assert.equal(M.FACTOR_GARANTIA, 0.80);
    assert.equal(M.acumularGarantia(20000, true), 16000);
    assert.equal(M.acumularGarantia(100000, true), 80000);
    assert.equal(M.acumularGarantia(20000), 16000, 'sin el flag se asume puntual');
  });

  test('PAGANDO TARDE suma EXACTAMENTE LO MISMO (deroga el bono por puntualidad)', () => {
    assert.equal(M.FACTOR_GARANTIA_MORA, 0.80);
    assert.equal(M.acumularGarantia(20000, false), 16000);
    assert.equal(M.acumularGarantia(5000000, false), 4000000);
  });

  test('y eso es lo que se derogó: ya NO acumula menos que el puntual', () => {
    /* Esta prueba existía al revés («pero menos que el puntual») y era cierta
       hasta el 23-sep. Se deja dada la vuelta en vez de borrada, porque el día
       que alguien vuelva a separar los dos factores tiene que caerse ACÁ y no
       en la garantía de un cliente. */
    for (const costo of [999, 20000, 123456]) {
      assert.ok(M.acumularGarantia(costo, false) > 0, 'el atrasado igual suma');
      assert.equal(M.acumularGarantia(costo, false), M.acumularGarantia(costo, true),
        'volvió el bono por puntualidad: si es a propósito, hay que cambiar ' +
        'también el texto que le promete al socio que da igual cuándo pague');
    }
  });

  test('lo único que la mora cambia es el recargo, no la garantía', () => {
    /* La diferencia entre pagar a tiempo y tarde sigue existiendo: es el 1%
       diario de mora, que el socio paga. Lo que ya no cambia es lo que ESE
       costo le deja de cupo. */
    for (const costo of [456780, 3, 7, 13, 99, 101, 12345, 999999]) {
      assert.equal(M.acumularGarantia(costo, false), M.acumularGarantia(costo, true),
        costo + ': el factor volvió a depender de la puntualidad');
    }
  });

  test('nunca devuelve negativo', () => {
    for (const costo of [0, 1, 999, 123456]) {
      assert.ok(M.acumularGarantia(costo) >= 0);
      assert.ok(M.acumularGarantia(costo, false) >= 0);
    }
  });

  test('redondea al peso', () => {
    assert.equal(M.acumularGarantia(15001, false), 12001);  // 12.000,8 → 12.001
    assert.equal(M.acumularGarantia(5, false), 4);          // 4 exacto
    assert.equal(M.acumularGarantia(3, false), 2);          // 2,4 → 2
    assert.equal(M.acumularGarantia(1, false), 1);          // 0,8 → 1
  });

  test('costo cero acumula cero', () => {
    assert.equal(M.acumularGarantia(0, true), 0);
    assert.equal(M.acumularGarantia(0, false), 0);
  });

  test('acumula sobre el costo, no sobre el total del crédito', () => {
    const capital = 300000;
    const costo = M.calcularCosto(capital);
    assert.equal(costo, 60000);
    /* 23-sep-2026 (decisión de Joan): el 80% del costo, no el 75%. Decía 45.000. */
    assert.equal(M.acumularGarantia(costo, true), 48000);
    // Y el 16% del capital (80% de un 20%), que es la misma cuenta dicha como la dice Joan.
    assert.equal(M.garantiaQueDejaUnCredito(capital, true), 48000);
  });

  test('si se pasa el flag, tiene que ser booleano de verdad', () => {
    assert.throws(() => M.acumularGarantia(20000, 'si'), /true o false/);
    assert.throws(() => M.acumularGarantia(20000, 1), /true o false/);
    assert.doesNotThrow(() => M.acumularGarantia(20000));
    assert.throws(() => M.acumularGarantia(-100), /negativo/);
  });
});

/* ==========================================================================
 * Mora — 1% diario (cambio 26-jul-2026) y tramos del §9
 * ======================================================================== */

describe('recargoPorMora — 1% diario simple sobre el capital', () => {

  test('un día de mora cuesta el 1% del capital', () => {
    assert.equal(M.recargoPorMora(300000, 1), 3000);
  });

  test('es simple, no compuesto: 10 días = 10%', () => {
    assert.equal(M.recargoPorMora(300000, 10), 30000);
    assert.equal(M.recargoPorMora(300000, 10), M.recargoPorMora(300000, 1) * 10);
  });

  test('sin mora no hay recargo, y los días negativos tampoco cobran', () => {
    assert.equal(M.recargoPorMora(300000, 0), 0);
    assert.equal(M.recargoPorMora(300000, -4), 0);
  });

  test('a los 100 días el recargo ya pasó al capital (por eso conviene un tope)', () => {
    assert.equal(M.recargoPorMora(300000, 100), 300000);
    assert.equal(M.recargoPorMora(300000, 100, { topeDias: 90 }), 270000);
  });

  test('se puede cambiar la tasa diaria desde arriba', () => {
    assert.equal(M.recargoPorMora(300000, 10, { tasaDiaria: 0.005 }), 15000);
  });

  test('redondea al peso', () => {
    assert.equal(M.recargoPorMora(33333, 1), 333);          // 333,33
  });

  test('entradas inválidas', () => {
    assert.throws(() => M.recargoPorMora(-1, 5), /negativo/);
    assert.throws(() => M.recargoPorMora(300000, 'cinco'), /se esperaba un número/);
  });
});

describe('tramoDeMora — §9', () => {

  test('los seis tramos por sus bordes exactos', () => {
    const t = d => M.tramoDeMora(d).tramo;
    assert.equal(t(-30), 'vigente');
    assert.equal(t(-3), 'vigente');
    assert.equal(t(-2), 'preventivo');   // recordatorio a -2 días
    assert.equal(t(0), 'preventivo');
    assert.equal(t(1), 'D1');
    assert.equal(t(5), 'D1');
    assert.equal(t(6), 'D2');
    assert.equal(t(15), 'D2');
    assert.equal(t(16), 'M1');
    assert.equal(t(45), 'M1');
    assert.equal(t(46), 'M2');
    assert.equal(t(89), 'M2');
    assert.equal(t(90), 'castigo');      // D11: el 90 es castigo, no M2
    assert.equal(t(500), 'castigo');
  });

  test('trae la acción y el canal del documento', () => {
    assert.equal(M.tramoDeMora(3).canal, 'WhatsApp');
    assert.match(M.tramoDeMora(10).accion, /plan de pagos/);
    assert.equal(M.tramoDeMora(20).canal, 'llamada');
  });

  test('los tramos cubren toda la recta, sin huecos ni solapes', () => {
    for (let d = -10; d <= 120; d++) {
      const t = M.tramoDeMora(d);
      assert.ok(d >= t.desde && d <= t.hasta, `día ${d} cayó en ${t.tramo}`);
    }
    // Contiguos: donde termina uno arranca el siguiente, ni un día de más.
    for (let i = 1; i < M.TRAMOS_MORA.length; i++) {
      assert.equal(M.TRAMOS_MORA[i].desde, M.TRAMOS_MORA[i - 1].hasta + 1,
        `${M.TRAMOS_MORA[i - 1].tramo} y ${M.TRAMOS_MORA[i].tramo} no pegan`);
    }
  });
});

describe('liquidarCredito — cuánto paga y cuánta garantía deja', () => {

  /* 26-sep-2026 — LAS CUENTAS DE LA MORA EN ESTE BLOQUE SON LAS DE HOY EN
     ADELANTE. Desde el 27-sep la mora no deja garantía, pero la pagada ANTES
     conserva la suya (decisión de Joan: lo ganado no se toca; ver
     MotorReglas.FECHA_MORA_SIN_GARANTIA). Estas pruebas nacieron con fechas de
     julio, que ahora caen del lado viejo; las que fijan la regla nueva corren
     con el mismo crédito corrido a octubre, y lo que conserva julio va aparte,
     en su propia prueba. */
  const OCT = { fecha_desembolso: '2026-10-01', fecha_corte: '2026-10-15' };

  test('pago puntual: sin recargo, y el 80% del costo se vuelve garantía', () => {
    const l = M.liquidarCredito(creditoBase(), '2026-07-15');
    assert.equal(l.dias_mora, 0);
    assert.equal(l.pago_a_tiempo, true);
    assert.equal(l.recargo_mora, 0);
    assert.equal(l.total_a_pagar, 360000);
    assert.equal(l.garantia_generada, 48000);   // 80% de 60.000
    assert.equal(l.tramo, 'preventivo');
  });

  test('pagar antes del corte no cobra mora ni acumula menos', () => {
    const l = M.liquidarCredito(creditoBase(), '2026-07-08');
    assert.equal(l.dias_mora, 0);
    assert.equal(l.recargo_mora, 0);
    assert.equal(l.garantia_generada, 48000);
    assert.equal(l.tramo, 'vigente');
  });

  test('10 días de mora: paga el 1% diario, y la mora no suma garantía', () => {
    const l = M.liquidarCredito(creditoBase(OCT), '2026-10-25');
    assert.equal(l.dias_mora, 10);
    assert.equal(l.recargo_mora, 30000);           // 300.000 × 1% × 10
    assert.equal(l.costo_total_pagado, 90000);     // 60.000 + 30.000
    assert.equal(l.total_a_pagar, 390000);
    assert.equal(l.garantia_generada, 48000);      // 80% de los 60.000 de costo; la mora, nada
    assert.equal(l.tramo, 'D2');
  });

  test('EL CRÉDITO PEDIDO ANTES DEL 27-SEP SIGUE CON SU REGLA, y el borde es exacto', () => {
    /* El mismo atraso de 10 días en el crédito de julio: los 30.000 de mora
       dejan su 0,375 de siempre, 11.250 encima de los 48.000 del costo. La
       llave es el día en que se PIDIÓ el crédito (punto 12 de los términos), no
       el día del pago: por eso el mismo crédito pagado en noviembre, también. */
    const julio = M.liquidarCredito(creditoBase(), '2026-07-25');
    assert.equal(julio.recargo_mora, 30000);
    assert.equal(julio.garantia_generada, 48000 + 11250);
    const pagadoEnNoviembre = M.liquidarCredito(creditoBase({ fecha_corte: '2026-11-05' }), '2026-11-15');
    assert.equal(pagadoEnNoviembre.garantia_generada, 48000 + 11250,
      'el crédito es de julio: su mora sigue su regla aunque se pague después del 27-sep');
    // El borde: el mismo crédito pedido el 26 y el 27 de septiembre.
    const pidio26 = M.liquidarCredito(creditoBase({ fecha_desembolso: '2026-09-26', fecha_corte: '2026-10-15' }), '2026-10-25');
    const pidio27 = M.liquidarCredito(creditoBase({ fecha_desembolso: '2026-09-27', fecha_corte: '2026-10-15' }), '2026-10-25');
    assert.equal(pidio26.recargo_mora, 30000);
    assert.equal(pidio27.recargo_mora, 30000);
    assert.equal(pidio26.garantia_generada, 59250, 'pedido el 26: la regla de antes');
    assert.equal(pidio27.garantia_generada, 48000, 'pedido desde el 27: la mora no suma');
    assert.equal(M.FECHA_MORA_SIN_GARANTIA, '2026-09-27');
  });

  const enDias = d => {
    const f = new Date(2026, 9, 15 + d);
    return f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
  };

  test('EL BUG QUE SE ARREGLÓ: en el atraso normal ya no acumula más que el puntual', () => {
    const puntual = M.liquidarCredito(creditoBase(OCT), '2026-10-15');
    // 1 a 20 días es donde de verdad se atrasa la gente (tramos D1, D2 y M1).
    for (let d = 1; d <= 20; d++) {
      const tarde = M.liquidarCredito(creditoBase(OCT), enDias(d));
      assert.ok(tarde.garantia_generada <= puntual.garantia_generada,
        'a ' + d + ' días acumula ' + tarde.garantia_generada + ' vs ' + puntual.garantia_generada);
      assert.ok(tarde.total_a_pagar > puntual.total_a_pagar, 'y paga más plata');
    }
  });

  test('ya no hay punto de equilibrio: ningún atraso acumula más ni menos que el puntual', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: esta prueba afirmaba que a
       los 20 días el recargo igualaba al costo y que desde el 21 el atrasado
       volvía a acumular más. Eso existía porque la mora generaba garantía (a la
       mitad). Ahora la garantía sale SOLO del costo pactado y la mora va íntegra
       a la empresa: no hay día de atraso en que convenga atrasarse. Que nadie
       reponga el «punto de equilibrio»: con el 80% sobre costo+mora, pagar 20
       días tarde daba el DOBLE de cupo que pagar en fecha. */
    const puntual = M.liquidarCredito(creditoBase(OCT), '2026-10-15');
    for (let d = 1; d <= 120; d++) {
      const tarde = M.liquidarCredito(creditoBase(OCT), enDias(d));
      assert.equal(tarde.garantia_generada, puntual.garantia_generada,
        'a ' + d + ' días la mora movió la garantía: ' + tarde.garantia_generada);
      // Lo único que cambia es la plata: el atraso se paga, no se premia.
      assert.ok(tarde.total_a_pagar > puntual.total_a_pagar, 'a ' + d + ' días no pagó más');
    }
  });

  test('le dice cuánto habría ganado pagando en fecha, para poder mostrárselo', () => {
    /* 23-sep-2026 — el número se sigue mostrando, pero ya no es mayor que el
       del atrasado: Joan retiró el bono por puntualidad en la garantía y la mora
       no genera garantía, así que en fecha y tarde dejan lo mismo. Antes esta
       prueba exigía `>`; decisión de Joan, no descuido. */
    const l = M.liquidarCredito(creditoBase(OCT), '2026-10-25');
    assert.equal(l.garantia_si_puntual, 48000);   // 80% de los 60.000 de costo
    assert.equal(l.garantia_si_puntual, l.garantia_generada,
      'pagar 10 días tarde no le quitó garantía: solo le cobró la mora');
  });

  test('la mora corre sobre el capital, no sobre el total (D9)', () => {
    const l = M.liquidarCredito(creditoBase(), '2026-07-25');
    assert.equal(l.base_mora, 300000);
    const otra = M.liquidarCredito(creditoBase(), '2026-07-25', { baseMora: 360000 });
    assert.equal(otra.recargo_mora, 36000);
  });

  test('a 31 días paga mucho más y acumula lo MISMO que el puntual: la mora no genera garantía', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: antes la mora sumaba a la
       mitad y a los 31 días el atrasado PASABA al puntual («el bono es del 50%,
       no un bloqueo»). Ahora la garantía sale del costo pactado y los 93.000 de
       mora van enteros a la empresa. Que nadie vuelva a acreditar la mora: con
       el factor único del 80% eso convierte atrasarse en negocio. */
    const aTiempo = M.liquidarCredito(creditoBase(OCT), '2026-10-15');
    const tarde = M.liquidarCredito(creditoBase(OCT), '2026-11-15');
    assert.equal(tarde.dias_mora, 31);
    assert.equal(tarde.recargo_mora, 93000);
    assert.equal(tarde.garantia_generada, 48000);  // 80% de los 60.000 de costo, sin la mora
    assert.notEqual(tarde.garantia_generada, 122400,
      'el 80% de costo+mora (153.000) es exactamente lo que no puede volver');
    assert.ok(tarde.total_a_pagar > aTiempo.total_a_pagar * 1.25, 'le costó bastante más');
    assert.equal(tarde.garantia_generada, aTiempo.garantia_generada,
      'ni más ni menos que el puntual: la puntualidad ya no se paga en garantía');
  });

  test('marca cuándo se cruzó el umbral de castigo de 90 días (§6)', () => {
    const dia89 = M.liquidarCredito(creditoBase(), '2026-10-12');
    assert.equal(dia89.dias_mora, 89);
    assert.equal(dia89.tramo, 'M2');
    assert.equal(dia89.supera_dias_castigo, false);

    const dia90 = M.liquidarCredito(creditoBase(), '2026-10-13');
    assert.equal(dia90.dias_mora, 90);
    assert.equal(dia90.tramo, 'castigo');
    assert.equal(dia90.supera_dias_castigo, true);
  });

  test('si el crédito no trae costo, lo deduce de la tasa', () => {
    const c = creditoBase();
    delete c.costo;
    const l = M.liquidarCredito(c, '2026-07-15');
    assert.equal(l.costo, 60000);
  });

  test('entradas inválidas', () => {
    assert.throws(() => M.liquidarCredito(null, '2026-07-15'), /objeto del crédito/);
    assert.throws(() => M.liquidarCredito(creditoBase(), 'pasado mañana'), /YYYY-MM-DD/);
  });
});

/* ==========================================================================
 * Calculadora: qué paga con garantía y qué pagaría sin ella
 * ======================================================================== */

describe('simularCredito — con precio fijo, la pregunta es el CUPO', () => {

  test('el costo es el 20%, tenga la garantía que tenga', () => {
    const sin = M.simularCredito(500000, 0);
    const con = M.simularCredito(500000, 5000000, { nivelSocio: 'platino' });
    assert.equal(sin.costo, 100000);
    assert.equal(con.costo, 100000);
    assert.equal(sin.total_a_pagar, 600000);
    assert.equal(con.total_a_pagar, 600000);
  });

  test('LO QUE CAMBIA ES SI LE ALCANZA EL CUPO', () => {
    // 5-ago-2026: el cupo es la garantía uno a uno, así que con 250.000 de
    // garantía puede pedir 250.000 —antes bronce le abría 375.000—.
    const alcanza = M.simularCredito(250000, 250000, { nivelSocio: 'bronce' });
    assert.equal(alcanza.cupo, 250000);
    assert.equal(alcanza.dentro_del_cupo, true);
    assert.equal(alcanza.falta_garantia, 0);

    const no = M.simularCredito(300000, 250000, { nivelSocio: 'bronce' });
    assert.equal(no.dentro_del_cupo, false, 'un peso de más que su garantía ya no entra');
    assert.equal(no.falta_garantia, 50000);
  });

  test('dice cuánta garantía le falta para poder pedir ese monto', () => {
    const s = M.simularCredito(1000000, 250000, { nivelSocio: 'bronce' });
    assert.equal(s.garantia_necesaria, M.garantiaNecesariaPara(1000000, 'bronce'));
    assert.equal(s.garantia_necesaria, 1000000, 'lo que hace falta es el monto mismo');
    assert.equal(s.falta_garantia, 1000000 - 250000);
    // y con esa garantía, efectivamente le alcanza
    assert.equal(M.simularCredito(1000000, s.garantia_necesaria, { nivelSocio: 'bronce' }).dentro_del_cupo, true);
  });

  /* Esta prueba comprobaba que "el mismo monto le alcanza antes si sube de
     nivel". Ya no es verdad y era justamente lo que Joan mandó derogar: lo que
     comprueba ahora es que el nivel NO adelante nada. Lo único que adelanta el
     cupo es pagar. */
  test('subir de nivel NO le alcanza para pedir más: solo pagar lo hace', () => {
    const bronce = M.simularCredito(1000000, 400000, { nivelSocio: 'bronce' });
    const oro = M.simularCredito(1000000, 400000, { nivelSocio: 'oro' });
    assert.equal(bronce.dentro_del_cupo, false);
    assert.equal(oro.dentro_del_cupo, false, 'oro no le abre ni un peso más');
    assert.equal(oro.cupo, bronce.cupo);
    assert.equal(oro.falta_garantia, bronce.falta_garantia);
    // Con la garantía ganada sí: 1.000.000 pagados le dejan 150.000 de cupo nuevo.
    assert.equal(bronce.garantia_que_deja, 160000);
  });

  test('muestra cuánta garantía le deja y a cuánto le sube el cupo', () => {
    const s = M.simularCredito(500000, 250000, { nivelSocio: 'bronce' });
    // 23-sep-2026: el 16% del capital (80% de un costo del 20%); antes era el 15%.
    assert.equal(s.garantia_que_deja, 80000);
    assert.equal(s.garantia_despues, 330000);         // 250.000 + 80.000
    assert.equal(s.cupo_despues, 330000);
    assert.ok(s.cupo_despues > s.cupo, 'el cupo sube por pagar');
  });

  test('ya no hay comparación de tasas que mostrar', () => {
    const s = M.simularCredito(500000, 250000);
    assert.equal(s.ahorro, undefined);
    assert.equal(s.sin_garantia, undefined);
    assert.equal(s.siguiente_escalon, undefined);
    assert.equal(s.cubierto, undefined);
  });

  test('puede calcular también la fecha de pago', () => {
    const s = M.simularCredito(300000, 0, { fechaDesembolso: '2026-07-01' });
    assert.equal(s.fecha_corte, '2026-07-15');
  });

  test('sirve para montos grandes, hasta el techo de la plataforma', () => {
    const s = M.simularCredito(20000000, 40000000, { nivelSocio: 'platino' });
    assert.equal(s.costo, 4000000);
    assert.equal(s.total_a_pagar, 24000000);
    assert.equal(s.cupo, M.CUPO_MAXIMO);
    assert.equal(s.dentro_del_cupo, true);
  });

  test('un monto de cero o negativo es error, no un cálculo raro', () => {
    assert.throws(() => M.simularCredito(0, 100000), /mayor que cero/);
    assert.throws(() => M.simularCredito(-5, 100000), /negativo/);
  });
});

describe('proyectarCrecimiento — cómo sube la garantía crédito a crédito', () => {

  test('cada vuelta suma garantía y sube el cupo', () => {
    const p = M.proyectarCrecimiento(200000, 300000, 5, 'bronce');
    assert.equal(p.length, 5);
    for (let i = 1; i < p.length; i++) {
      assert.ok(p[i].garantia > p[i - 1].garantia, 'la garantía sube en la vuelta ' + i);
      assert.ok(p[i].cupo >= p[i - 1].cupo);
    }
  });

  test('LA ESCALERA DE VERDAD: pidiendo todo el cupo cada vuelta', () => {
    const p = M.proyectarCrecimiento(200000, 200000, 6, 'bronce', { pideElCupo: true });
    assert.equal(p[0].capital, 200000, 'pide su cupo, que ahora es su garantía');
    for (let i = 1; i < p.length; i++) {
      assert.ok(p[i].capital > p[i - 1].capital, 'cada vuelta puede pedir más');
    }
    // Un 15% por vuelta duplica en cinco: a la sexta está arriba del doble.
    assert.ok(p[5].cupo > p[0].cupo * 2, 'a la sexta vuelta el cupo se duplicó');
  });

  test('LA ESCALERA DE LA WEB PÚBLICA, PESO A PESO (5-ago-2026)', () => {
    /* La tabla que Joan fijó y que index.html tiene que mostrar. Arranca con el
       cupón de 100.000 completo y paga todo en fecha. Si un solo peso de esta
       tabla se mueve, la web pública queda prometiendo algo que el motor no da. */
    const p = M.proyectarCrecimiento(100000, 100000, 5, 'bronce', { pideElCupo: true });
    /* 23-sep-2026 (decisión de Joan: 80% del costo, antes 75%): la escalera se
       recalculó ENTERA, porque el cupo de cada crédito es el capital del
       siguiente. La de antes era 115.000 / 132.250 / 152.088 / 174.901 / 201.136.
       Cada paso: gana = 16% del capital (80% de un 20%), redondeado al peso. */
    const esperado = [
      { capital: 100000, costo: 20000, gana: 16000, garantia: 116000 },
      { capital: 116000, costo: 23200, gana: 18560, garantia: 134560 },
      { capital: 134560, costo: 26912, gana: 21530, garantia: 156090 },
      { capital: 156090, costo: 31218, gana: 24974, garantia: 181064 },
      { capital: 181064, costo: 36213, gana: 28970, garantia: 210034 }
    ];
    p.forEach((paso, i) => {
      assert.equal(paso.capital, esperado[i].capital, 'pide, crédito ' + (i + 1));
      assert.equal(paso.costo, esperado[i].costo, 'costo, crédito ' + (i + 1));
      assert.equal(paso.garantia_ganada, esperado[i].gana, '+garantía, crédito ' + (i + 1));
      assert.equal(paso.garantia, esperado[i].garantia, 'garantía total, crédito ' + (i + 1));
      assert.equal(paso.cupo, esperado[i].garantia, 'ya puede pedir, crédito ' + (i + 1));
    });
    // Y la regla en una frase: el cupo se duplica en cinco créditos.
    assert.ok(p[4].cupo >= 200000);
  });

  /* 23-sep-2026: se llamaba "DA 115.000". Joan subió la garantía al 80% del
     costo, así que el segundo crédito da 116.000. Lo que protege no cambia: el
     cupo NO se duplica (el 230.000 de antes del 5-ago). */
  test('EL SEGUNDO CRÉDITO DA 116.000, no 230.000', () => {
    const p = M.proyectarCrecimiento(100000, 100000, 2, 'bronce', { pideElCupo: true });
    assert.equal(p[0].cupo, 116000, '100.000 de cupón + el 80% de 20.000 de costo');
    assert.equal(p[1].capital, 116000);
    assert.ok(p[0].cupo < 230000, 'el cupo no se multiplica');
  });

  test('sin pedir el cupo, repite el mismo monto y aun así crece', () => {
    const p = M.proyectarCrecimiento(200000, 300000, 6, 'bronce');
    assert.ok(p.every(x => x.capital === 300000));
    assert.ok(p[5].garantia > p[0].garantia);
  });

  test('la primera vuelta coincide con lo que dice la calculadora', () => {
    const s = M.simularCredito(300000, 200000, { nivelSocio: 'bronce' });
    const p = M.proyectarCrecimiento(200000, 300000, 1, 'bronce')[0];
    assert.equal(p.costo, s.costo);
    assert.equal(p.garantia_ganada, s.garantia_que_deja);
    assert.equal(p.garantia, s.garantia_despues);
    assert.equal(p.cupo, s.cupo_despues);
  });

  test('EL PESO DEL DOBLE REDONDEO: la escalera y el cobro real se rozan en 1', () => {
    /* La escalera promete el 15% del capital en un solo redondeo; lo que se
       acredita el día del cobro sale del costo YA redondeado, y eso puede
       desviarse un peso (152.088 → 22.813 prometidos, 22.814 cobrados). Queda
       escrito como decisión y no como sorpresa: la escalera es la promesa, el
       cobro es la plata, y la diferencia nunca pasa de un peso. */
    for (const cap of [100000, 115000, 132250, 152088, 174901, 17, 99999, 1234567]) {
      const prometido = M.garantiaQueDejaUnCredito(cap, true);
      const cobrado = M.acumularGarantia(M.calcularCosto(cap), true);
      assert.ok(Math.abs(prometido - cobrado) <= 1,
        cap + ': la escalera dice ' + prometido + ' y el cobro deja ' + cobrado);
    }
  });

  test('cero vueltas devuelve una lista vacía, sin reventar', () => {
    assert.deepEqual(M.proyectarCrecimiento(100000, 100000, 0), []);
  });
});

/* ==========================================================================
 * §5 — nivelPorGarantia (2-sep-2026)
 *
 * El nivel dejó de ganarse por puntualidad: es el TRAMO de la garantía, por
 * decisión de Joan de este día (con sus otras dos letras: se re-tituló a
 * todos, y «nunca baja» quedó derogado — la función ni siquiera acepta piso).
 * La puntualidad sigue pagando EN PESOS (factor 0,75 contra 0,375), así que a
 * igual capital el puntual llega antes al mismo nombre: esa guarda vive más
 * abajo, en el bloque de la garantía.
 * ======================================================================== */

describe('nivelPorGarantia — el tramo de la garantía (2-sep-2026)', () => {

  test('el socio nuevo arranca en hierro, y la cartera típica también', () => {
    assert.equal(M.nivelPorGarantia(0), 'hierro');
    /* La cuenta histórica de prueba: 145.000 de garantía. Era plata por
       puntualidad; por garantía es hierro — y así lo decidió Joan, avisado. */
    assert.equal(M.nivelPorGarantia(145000), 'hierro');
  });

  test('BARRIDO DE BORDES, generado desde la tabla — no de números copiados', () => {
    /* `desde` es INCLUSIVO: en la frontera ya se es del nivel de arriba. El
       barrido sale de TRAMOS_NIVEL para que un tramo corrido mañana no deje
       esta prueba vigilando fronteras que ya no existen. */
    M.TRAMOS_NIVEL.forEach((t, i) => {
      assert.equal(M.nivelPorGarantia(t.desde), t.nivel,
        t.desde + ' exactos tienen que ser ' + t.nivel);
      if (i > 0) {
        assert.equal(M.nivelPorGarantia(t.desde - 1), M.TRAMOS_NIVEL[i - 1].nivel,
          (t.desde - 1) + ' tiene que ser todavía ' + M.TRAMOS_NIVEL[i - 1].nivel);
      }
    });
  });

  test('y el arnés del barrido sirve: una frontera corrida se caza', () => {
    /* Desconfiar del medidor: si el barrido de arriba comparara mal, pasaría
       en verde para siempre. Un nivel calculado a mano lo ancla. */
    assert.equal(M.nivelPorGarantia(799999), 'bronce');
    assert.equal(M.nivelPorGarantia(800000), 'plata');
    assert.equal(M.nivelPorGarantia(3199999), 'oro');
  });

  test('misterio queda abierto por arriba', () => {
    assert.equal(M.nivelPorGarantia(25000000), 'misterio');
    assert.equal(M.nivelPorGarantia(50000001), 'misterio');
    assert.equal(M.nivelPorGarantia(999999999), 'misterio');
  });

  test('NO HAY PISO: la promesa «nunca baja» quedó derogada a sabiendas', () => {
    /* Si alguien le devuelve el segundo parámetro a esta función, resucita la
       promesa por la puerta de atrás (los niveles viejos guardados en la nube
       ganarían sin aviso). La función debe IGNORAR argumentos extra. */
    assert.equal(M.nivelPorGarantia(145000, 'platino'), 'hierro',
      'un segundo argumento revivió el piso');
    assert.equal(M.nivelPorGarantia.length, 1,
      'la firma creció: revisar que no haya vuelto el piso');
  });

  test('siempre devuelve un nivel de la tabla', () => {
    for (let g = 0; g <= 60000000; g += 1234567) {
      assert.ok(M.NIVELES.includes(M.nivelPorGarantia(g)), g + ' dio un nivel de fuera');
    }
  });

  test('lo sucio es error, no un nivel inventado', () => {
    assert.throws(() => M.nivelPorGarantia(-1), /negativo/);
    assert.throws(() => M.nivelPorGarantia('mucho'), /se esperaba un número/);
  });

  test('los nueve nombres están en orden y sin repetirse', () => {
    assert.deepEqual(M.NIVELES, ['hierro', 'aluminio', 'bronce', 'plata', 'oro',
      'platino', 'diamante', 'materia oscura pro', 'misterio']);
    assert.equal(new Set(M.NIVELES).size, M.NIVELES.length);
    /* La tabla se ancla LITERAL a la escala que dictó Joan el 2-sep — que
       dobla en casi todos los saltos pero no en el último (12,8M → 25M, no
       25,6M): así la dijo él, y una fórmula «bonita» que lo corrija sería
       cambiarle la regla sin permiso. */
    assert.deepEqual(M.TRAMOS_NIVEL.map(t => t.desde),
      [0, 200000, 400000, 800000, 1600000, 3200000, 6400000, 12800000, 25000000]);
  });

  test('el nombre de pantalla respeta el bautizo de Joan', () => {
    assert.equal(M.nombreNivel('materia oscura pro'), 'Materia Oscura PRO');
    assert.equal(M.nombreNivel('hierro'), 'Hierro');
    assert.equal(M.nombreNivel(' ORO '), 'Oro');
    assert.throws(() => M.nombreNivel('kriptonita'), /nivel desconocido/);
  });

  test('evaluarNivel y REQUISITOS_NIVEL ya no existen — que nadie los reviva', () => {
    assert.equal(M.evaluarNivel, undefined);
    assert.equal(M.REQUISITOS_NIVEL, undefined);
  });
});

/* ==========================================================================
 * La mora no castiga (27-jul-2026)
 * ======================================================================== */

describe('puedeSolicitar — "así pagues en mora, Joan siempre te va a prestar"', () => {

  test('estar en mora NO bloquea pedir otro crédito (deroga el §9)', () => {
    const r = M.puedeSolicitar({ nivel_kyc: 1, estado: 'en_mora', garantia_total: 200000, nivel_socio: 'plata' });
    assert.equal(r.ok, true);
    assert.equal(r.motivo, null);
    assert.equal(r.cupo, 200000);   // su garantía, uno a uno (5-ago-2026)
  });

  test('el socio al día también, obvio', () => {
    assert.equal(M.puedeSolicitar({ nivel_kyc: 2, garantia_total: 100000 }).ok, true);
  });

  test('lo único que frena: sin KYC, o suspendido por no haber abonado nada', () => {
    assert.deepEqual(
      M.puedeSolicitar({ nivel_kyc: 0, garantia_total: 500000 }),
      { ok: false, motivo: 'kyc_incompleto', cupo: 0 });
    assert.equal(M.puedeSolicitar({ nivel_kyc: 3, estado: 'suspendido', garantia_total: 500000 }).motivo,
      'castigo_sin_abonos');
  });

  /* Se llamaba "el cupo que devuelve es el del nivel alcanzado" y comprobaba el
     ×2,5 de oro. Ahora comprueba lo contrario, que es la regla nueva: el cupo
     que devuelve es la garantía, y el nivel no lo toca. */
  test('el cupo que devuelve es la garantía, en cualquier nivel', () => {
    const oro = M.puedeSolicitar({ nivel_kyc: 1, garantia_total: 400000, nivel_socio: 'oro' });
    const bronce = M.puedeSolicitar({ nivel_kyc: 1, garantia_total: 400000, nivel_socio: 'bronce' });
    assert.equal(oro.cupo, 400000);
    assert.equal(bronce.cupo, 400000);
  });
});

describe('evaluarCastigo — solo para el que no ha abonado nada', () => {

  const enMora = extra => Object.assign({ capital: 300000, fecha_corte: '2026-07-15', abonado: 0 }, extra);

  test('a los 90 días sin un solo abono: suspendido, pero la garantía se CONGELA, no se borra', () => {
    const r = M.evaluarCastigo(enMora(), '2026-10-13');
    assert.equal(r.dias_mora, 90);
    assert.equal(r.castigado, true);
    assert.equal(r.garantia, 'congelada');
    assert.notEqual(r.garantia, 'a_cero');
    assert.equal(r.estado_sugerido, 'suspendido');
  });

  test('con un abono, por chico y tardío que sea, NO se castiga nunca', () => {
    const r = M.evaluarCastigo(enMora({ abonado: 10000 }), '2026-12-31');
    assert.equal(r.dias_mora, 169);
    assert.equal(r.castigado, false);
    assert.equal(r.garantia, 'activa');
    assert.match(r.motivo, /ha abonado/);
  });

  test('antes de los 90 días no hay castigo aunque no haya abonado', () => {
    const r = M.evaluarCastigo(enMora(), '2026-10-12'); // 89 días
    assert.equal(r.castigado, false);
    assert.equal(r.estado_sugerido, 'en_mora');
  });

  test('al día: ni mora ni castigo', () => {
    const r = M.evaluarCastigo(enMora(), '2026-07-15');
    assert.equal(r.dias_mora, 0);
    assert.equal(r.castigado, false);
    assert.equal(r.estado_sugerido, 'vigente');
  });

  test('el umbral de días se puede mover desde arriba', () => {
    assert.equal(M.evaluarCastigo(enMora(), '2026-08-15', { diasCastigo: 30 }).castigado, true);
    assert.equal(M.evaluarCastigo(enMora(), '2026-08-15', { diasCastigo: 120 }).castigado, false);
  });

  test('un socio castigado que vuelve a abonar deja de estarlo', () => {
    assert.equal(M.evaluarCastigo(enMora(), '2027-01-15').castigado, true);
    assert.equal(M.evaluarCastigo(enMora({ abonado: 1 }), '2027-01-15').castigado, false);
  });
});

/* ==========================================================================
 * §8 — aplicarProrroga
 * ======================================================================== */

function creditoBase(extra) {
  return Object.assign({
    id: 'CR-0001',
    cliente_id: 'CL-0001',
    capital: 300000,
    tasa_aplicada: 0.20,
    costo: 60000,
    total_a_pagar: 360000,
    fecha_desembolso: '2026-07-01',
    fecha_corte: '2026-07-15',
    estado: 'en_corte',
    prorrogas_usadas: 0,
    nivel_socio: 'bronce'
  }, extra || {});
}

describe('aplicarProrroga — costo y corrimiento (§8)', () => {

  test('cobra la tasa vigente sobre el capital y mueve el corte al siguiente', () => {
    const r = M.aplicarProrroga(creditoBase());
    assert.equal(r.ok, true);
    assert.equal(r.costo_prorroga, 60000);            // 300.000 × 20%
    assert.equal(r.credito.fecha_corte, '2026-07-31');
    assert.equal(r.credito.fecha_corte_anterior, '2026-07-15');
    assert.equal(r.credito.prorrogas_usadas, 1);
    assert.equal(r.credito.estado, 'vigente');
  });

  test('el costo sigue la tasa del socio, no un 20% fijo', () => {
    assert.equal(M.aplicarProrroga(creditoBase({ tasa_aplicada: 0.05 })).costo_prorroga, 15000);
    assert.equal(M.aplicarProrroga(creditoBase({ tasa_aplicada: 0.03 })).costo_prorroga, 9000);
    assert.equal(M.aplicarProrroga(creditoBase({ tasa_aplicada: 0.12 })).costo_prorroga, 36000);
  });

  test('la prórroga SÍ genera garantía (cambio 26-jul-2026)', () => {
    const r = M.aplicarProrroga(creditoBase());
    assert.equal(r.movimiento.tipo, 'costo_prorroga');
    assert.equal(r.movimiento.monto, 60000);
    assert.equal(r.movimiento.genera_garantia, true);
    // 23-sep-2026: el 80% de los 60.000 de costo (antes 75% = 45.000).
    assert.equal(r.movimiento.garantia_generada, 48000);
    assert.equal(r.garantia_generada, 48000);
    assert.equal(r.credito.total_a_pagar, 360000, 'el costo de la prórroga se cobra aparte (D5)');
  });

  test('prorrogar dos veces acumula dos veces', () => {
    const uno = M.aplicarProrroga(creditoBase({ nivel_socio: 'plata' }));
    const dos = M.aplicarProrroga(uno.credito);
    assert.equal(uno.garantia_generada + dos.garantia_generada, 96000);
  });

  test('no muta el crédito recibido', () => {
    const original = creditoBase();
    const copia = JSON.parse(JSON.stringify(original));
    M.aplicarProrroga(original);
    assert.deepEqual(original, copia);
  });

  test('el corte nuevo también respeta domingos y festivos', () => {
    // corte 31-oct-2026 → siguiente nominal 15-nov (domingo) → 16 (festivo) → 17
    const r = M.aplicarProrroga(creditoBase({ fecha_corte: '2026-10-31' }));
    assert.equal(r.credito.fecha_corte, '2026-11-17');
  });

  test('el movimiento queda fechado en el corte que se está prorrogando', () => {
    const r = M.aplicarProrroga(creditoBase());
    assert.equal(r.movimiento.fecha, '2026-07-15');
    const r2 = M.aplicarProrroga(creditoBase(), { fecha: '2026-07-16' });
    assert.equal(r2.movimiento.fecha, '2026-07-16');
  });
});

describe('aplicarProrroga — topes por nivel (§5 y §8)', () => {

  test('TODOS los niveles dan 2 prórrogas — decisión de Joan del 2-sep', () => {
    /* Antes bronce daba 1. Joan lo igualó: «todos inician con 2 prórrogas».
       El default del crédito de prueba (hierro) también da 2. */
    const primera = M.aplicarProrroga(creditoBase());
    assert.equal(primera.ok, true);
    assert.equal(primera.prorrogas_restantes, 1);

    const segunda = M.aplicarProrroga(primera.credito);
    assert.equal(segunda.ok, true);
    assert.equal(segunda.prorrogas_restantes, 0);

    const tercera = M.aplicarProrroga(segunda.credito);
    assert.equal(tercera.ok, false);
    assert.equal(tercera.motivo, 'prorrogas_agotadas');
  });

  test('plata, oro y platino tienen 2', () => {
    for (const nivel of ['plata', 'oro', 'platino']) {
      const uno = M.aplicarProrroga(creditoBase({ nivel_socio: nivel }));
      assert.equal(uno.ok, true, nivel);
      assert.equal(uno.prorrogas_restantes, 1, nivel);

      const dos = M.aplicarProrroga(uno.credito);
      assert.equal(dos.ok, true, nivel);
      assert.equal(dos.prorrogas_restantes, 0, nivel);

      const tres = M.aplicarProrroga(dos.credito);
      assert.equal(tres.ok, false, nivel);
    }
  });

  test('tope duro de 2: ningún nivel pasa de ahí', () => {
    const r = M.aplicarProrroga(creditoBase({ nivel_socio: 'platino', prorrogas_usadas: 2 }));
    assert.equal(r.ok, false);
    assert.equal(r.prorrogas_permitidas, M.TOPE_DURO_PRORROGAS);
  });

  test('al rechazar, el crédito vuelve intacto', () => {
    const c = creditoBase({ prorrogas_usadas: 2 });
    const r = M.aplicarProrroga(c);
    assert.equal(r.ok, false);
    assert.equal(r.credito, c);
    assert.equal(r.credito.prorrogas_usadas, 2);
  });
});

describe('aplicarProrroga — salida obligatoria a plan de pagos (§8)', () => {

  test('al agotar prórrogas devuelve el plan ya armado', () => {
    const r = M.aplicarProrroga(creditoBase({ prorrogas_usadas: 2, fecha_corte: '2026-07-31' }));
    assert.equal(r.ok, false);
    const plan = r.plan_de_pagos;
    assert.equal(plan.cuotas.length, 3);
    assert.equal(plan.tasa_por_corte, 0.05);
    assert.equal(plan.genera_garantia, true); // cambio 26-jul-2026
  });

  /* 23-sep-2026: se llamaba "el 75% de su costo". Joan subió el reparto al 80%. */
  test('cada cuota del plan deja de garantía el 80% de su costo', () => {
    const plan = M.construirPlanDePagos(creditoBase({ fecha_corte: '2026-07-31' }));
    // Costos 15.000 / 10.000 / 5.000 → 12.000 / 8.000 / 4.000.
    assert.deepEqual(plan.cuotas.map(c => c.garantia_generada), [12000, 8000, 4000]);
    assert.equal(plan.total_garantia, 24000);
  });

  test('reparte el capital en 3 cortes con 5% sobre saldo insoluto', () => {
    const plan = M.construirPlanDePagos(creditoBase({ fecha_corte: '2026-07-31' }));
    assert.deepEqual(plan.cuotas.map(c => c.capital), [100000, 100000, 100000]);
    assert.deepEqual(plan.cuotas.map(c => c.saldo_insoluto), [300000, 200000, 100000]);
    assert.deepEqual(plan.cuotas.map(c => c.costo), [15000, 10000, 5000]);
    assert.deepEqual(plan.cuotas.map(c => c.total), [115000, 110000, 105000]);
    assert.equal(plan.total_capital, 300000);
    assert.equal(plan.total_costo, 30000);
    assert.equal(plan.total_a_pagar, 330000);
  });

  test('las 3 cuotas caen en cortes consecutivos y válidos', () => {
    const plan = M.construirPlanDePagos(creditoBase({ fecha_corte: '2026-07-31' }));
    assert.deepEqual(plan.cuotas.map(c => c.fecha_corte),
      ['2026-08-15', '2026-08-31', '2026-09-15']);
  });

  test('la división que no da exacta no pierde ni un peso', () => {
    const plan = M.construirPlanDePagos(creditoBase({ capital: 100000, fecha_corte: '2026-07-31' }));
    assert.deepEqual(plan.cuotas.map(c => c.capital), [33333, 33333, 33334]);
    assert.equal(plan.cuotas.reduce((s, c) => s + c.capital, 0), 100000);
  });

  test('el plan sale más barato que seguir prorrogando (esa es la idea)', () => {
    const c = creditoBase({ fecha_corte: '2026-07-31' });
    const costoTresProrrogas = Math.round(c.capital * c.tasa_aplicada) * 3;
    const plan = M.construirPlanDePagos(c);
    assert.ok(plan.total_costo < costoTresProrrogas,
      `plan ${plan.total_costo} vs prórrogas ${costoTresProrrogas}`);
  });
});

describe('aplicarProrroga — entradas inválidas', () => {

  test('no se prorroga un crédito pagado, castigado o ya en plan', () => {
    for (const estado of M.ESTADOS_SIN_PRORROGA) {
      assert.throws(() => M.aplicarProrroga(creditoBase({ estado: estado })),
        /No se puede prorrogar/, estado);
    }
  });

  test('sí se prorroga en corte, vigente o en mora D1 (§9)', () => {
    for (const estado of ['en_corte', 'vigente', 'en_mora']) {
      assert.equal(M.aplicarProrroga(creditoBase({ estado: estado })).ok, true, estado);
    }
  });

  test('datos incompletos son error, no un cero silencioso', () => {
    assert.throws(() => M.aplicarProrroga(null), /objeto del crédito/);
    assert.throws(() => M.aplicarProrroga(creditoBase({ capital: 0 })), /mayor que cero/);
    assert.throws(() => M.aplicarProrroga(creditoBase({ tasa_aplicada: 20 })), /decimal/);
    assert.throws(() => M.aplicarProrroga(creditoBase({ fecha_corte: 'mañana' })), /YYYY-MM-DD/);
    assert.throws(() => M.aplicarProrroga(creditoBase({ nivel_socio: 'kriptonita' })), /nivel desconocido/);
  });
});

/* ==========================================================================
 * Recorrido completo: un socio de bronce a oro
 * ======================================================================== */

describe('recorrido de un socio (§1: la garantía solo crece pagando a tiempo)', () => {

  test('LA ESCALERA: de 200.000 al techo de 20 millones, crédito a crédito', () => {
    let garantia = 200000;      // perfil completo (100.000) más un par de créditos ya pagados
    let pagos = 0, racha = 0;
    let nivel = M.nivelPorGarantia(garantia);
    const paso = [];

    /* 5-ago-2026 — EL CAMINO AL TECHO SE ALARGÓ, Y A PROPÓSITO. Con el factor de
       nivel se llegaba a los 20 millones en 11 créditos: se prestaba tres veces
       lo que el socio había pagado. Ahora el cupo sube 15% por crédito y llegar
       al techo toma unos 34, cinco veces más. Eso NO es un defecto: es lo que
       hace que la exposición de Joan baje en vez de subir. */
    for (let i = 1; i <= 40 && garantia < 20000000; i++) {
      const cupo = M.calcularCupo(garantia, nivel);
      const costo = M.calcularCosto(cupo);
      garantia += M.garantiaQueDejaUnCredito(cupo, true);
      pagos++; racha++;
      nivel = M.nivelPorGarantia(garantia);
      paso.push({ i, cupo, nivel });
    }

    // Arranca pudiendo pedir exactamente lo que respalda.
    assert.equal(paso[0].cupo, 200000);
    // Los nombres ahora son tramos: a los tres pagos cruza los 300 mil
    // (aluminio) y a los seis los 400 mil (bronce). La escalera es la misma;
    // cambió el letrero de cada peldano.
    assert.equal(paso[2].nivel, 'aluminio');
    assert.equal(paso[5].nivel, 'bronce');
    // Y el cupo crece siempre, un 15% cada vez.
    for (let i = 1; i < paso.length; i++) assert.ok(paso[i].cupo > paso[i - 1].cupo);
    assert.equal(paso[1].cupo, 232000, '200.000 + el 15%');
    // Se duplica en cinco créditos.
    assert.ok(paso[5].cupo >= 400000, 'a los cinco créditos ya duplicó: ' + paso[5].cupo);
    // Y el techo llega, pero despacio.
    assert.ok(paso.length > 25, 'antes llegaba en 11: ' + paso.length);
    assert.ok(paso.length <= 40, 'llegó en ' + paso.length + ' créditos');
    assert.ok(M.calcularCupo(garantia, nivel) >= 15000000, 'quedó cerca del techo');
    // Y con esa garantía el título ya es de los altos de la escala nueva.
    assert.ok(M.NIVELES.indexOf(nivel) >= M.NIVELES.indexOf('diamante'),
      'con ~20M de garantía el nivel es ' + nivel);
  });

  test('el precio nunca cambia en toda la escalera', () => {
    [200000, 1000000, 5000000, 20000000].forEach(cap => {
      assert.equal(M.calcularTasa(999999999, cap), 0.20);
      assert.equal(M.calcularCosto(cap), Math.round(cap * 0.20));
    });
  });

  test('el socio que se atrasa no pierde NADA y sigue pudiendo pedir', () => {
    let garantia = 250000;
    let nivel = M.nivelPorGarantia(garantia);
    assert.equal(nivel, 'aluminio');

    /* Un crédito pedido en octubre: es la regla de hoy en adelante. En uno de
       antes del 27-sep la mora todavía deja su 0,375 y el tardío acumularía
       11.250 más (ver «EL CRÉDITO PEDIDO ANTES DEL 27-SEP SIGUE CON SU REGLA»). */
    const credito = { capital: 300000, tasa_aplicada: M.TASA_CREDITO, fecha_corte: '2026-10-15',
                      fecha_desembolso: '2026-10-01' };
    const puntual = M.liquidarCredito(credito, '2026-10-15');
    const tarde = M.liquidarCredito(credito, '2026-10-25');

    /* 23-sep-2026 — antes: «pagó 30.000 de recargo y aun así acumuló MENOS que
       el puntual». Joan retiró el bono por puntualidad en la garantía y la mora
       no genera garantía, así que ahora acumula EXACTAMENTE lo mismo que el
       puntual; lo único que le costó el atraso son los 30.000 de mora, que van
       enteros a la empresa. Decisión de Joan, no una prueba que se aflojó. */
    assert.ok(tarde.total_a_pagar > puntual.total_a_pagar);
    assert.equal(tarde.recargo_mora, 30000);
    assert.equal(tarde.garantia_generada, puntual.garantia_generada,
      'no pierde nada, y tampoco gana por la mora que pagó');
    assert.ok(tarde.garantia_generada > 0, 'igual suma');

    garantia += tarde.garantia_generada;
    nivel = M.nivelPorGarantia(garantia);
    assert.ok(garantia > 250000, 'la garantía subió');
    assert.equal(nivel, 'aluminio', 'sigue en su tramo: atrasarse no le restó nada');

    const solicitud = M.puedeSolicitar({
      nivel_kyc: 2, estado: 'en_mora', garantia_total: garantia, nivel_socio: nivel
    });
    assert.equal(solicitud.ok, true, 'aunque venga de mora, Joan le presta');
    assert.ok(solicitud.cupo > M.calcularCupo(250000, 'oro'), 'y con más cupo que antes');
    assert.equal(solicitud.cupo, garantia, 'el cupo es su garantía, uno a uno');
  });

  test('el que nunca abona queda suspendido, pero su garantía lo espera', () => {
    const c = { capital: 300000, fecha_corte: '2026-07-15', abonado: 0 };
    const r = M.evaluarCastigo(c, '2026-11-15');
    assert.equal(r.castigado, true);
    assert.equal(r.garantia, 'congelada');

    // Vuelve y abona: deja de estar castigado y recupera el acceso intacto.
    const vuelve = M.evaluarCastigo(Object.assign({}, c, { abonado: 50000 }), '2026-11-15');
    assert.equal(vuelve.castigado, false);
    assert.equal(M.puedeSolicitar({ nivel_kyc: 2, estado: 'en_mora', garantia_total: 300000, nivel_socio: 'oro' }).ok, true);
  });
});

/* ==========================================================================
 * PRODUCTO 2 — préstamo con garantía, y las dos garantías (2-ago-2026)
 * ======================================================================== */

describe('desglosarGarantia — ganada, prestada y comprometida', () => {

  test('perfil completo y cero pagos: TODO lo que tiene es prestado', () => {
    const d = M.desglosarGarantia({ datos: datosCompletos() });
    assert.equal(d.cupon, 100000);
    assert.equal(d.ganada, 0);
    assert.equal(d.prestada, 100000);
    assert.equal(d.total, 100000);
    assert.equal(d.ganada_libre, 0);
  });

  test('LO PRESTADO NO RESPALDA NADA: con el cupón lleno el respaldado sigue en cero', () => {
    // Prestarle contra el cupón sería prestarle contra plata nuestra.
    assert.equal(M.maximoRespaldado({ datos: datosCompletos(), referidos: 2 }), 0);
    assert.equal(M.maximoRespaldado({}), 0);
    /* Y el cupo quincenal sí suma la prestada y la ganada: son cosas distintas.
       6-ago-2026 — ACÁ DECÍA 110.000 (100.000 de cupón + 10.000 de dos referidos)
       y ese era el número del defecto: con la ficha completa el cupón ya ocupa
       todo el techo de la prestada, así que dos referidos no pueden agregar
       10.000 de cupo puro sin subirle la exposición a Joan. Los referidos suman
       dentro del techo y hasta la garantía ganada, no encima. */
    assert.equal(M.cupoQuincenal({ datos: datosCompletos(), referidos: 2 }, 'bronce').cupo, 100000);
    const d = M.desglosarGarantia({ datos: datosCompletos(), referidos: 2 });
    assert.equal(d.referidos, 0, 'no había hueco bajo el techo');
    assert.equal(d.referidos_sin_tope, 10000, 'pero se sabe cuánto valían, para poder explicarlo');
    assert.equal(d.prestada, M.CUPON_KYC_MAXIMO);
  });

  test('pagando costos aparece la garantía GANADA, y esa sí respalda', () => {
    // 400.000 de costos pagados en fecha dejan 320.000 (el 80% desde el
    // 23-sep-2026, decisión de Joan; con el 75% eran 300.000).
    const acumulada = M.acumularGarantia(400000, true);
    assert.equal(acumulada, 320000);
    const d = M.desglosarGarantia({ datos: datosCompletos(), acumulada: acumulada });
    assert.equal(d.ganada, 320000);
    assert.equal(d.prestada, 100000);
    assert.equal(d.total, 420000);
    // Solo la ganada respalda: el cupón no entra al respaldado.
    assert.equal(M.maximoRespaldado({ datos: datosCompletos(), acumulada: acumulada }), 320000);
  });

  test('lo comprometido sale del cupo quincenal mientras el respaldado esté abierto', () => {
    const e = { datos: datosCompletos(), acumulada: 360000, comprometida: 100000 };
    const d = M.desglosarGarantia(e);
    assert.equal(d.comprometida, 100000);
    assert.equal(d.ganada_libre, 260000);
    assert.equal(d.base_cupo, d.total - 100000);
    assert.equal(M.maximoRespaldado(e), 260000);
  });

  test('comprometer más de lo ganado se recorta, no revienta', () => {
    const d = M.desglosarGarantia({ acumulada: 50000, comprometida: 900000 });
    assert.equal(d.comprometida, 50000);
    assert.equal(d.ganada_libre, 0);
    assert.equal(d.base_cupo, 0);
  });

  test('EL TOTAL ES SIEMPRE EL MISMO QUE EL DE garantiaTotal: no hay dos verdades', () => {
    const casos = [
      {},
      { datos: datosCompletos() },
      { datos: datosCompletos(), referidos: 3, acumulada: 250000 },
      { acumulada: 300000, ajuste: -100000 },
      { datos: datosCompletos(), acumulada: 50000, ajuste: -900000 },
      { datos: datosCompletos(), referidos: 2, acumulada: 10000, ajuste: -60000 }
    ];
    casos.forEach(c => {
      assert.equal(M.desglosarGarantia(c).total, M.garantiaTotal(c).total, JSON.stringify(c));
    });
  });

  test('el ajuste negativo se come primero la ganada y después la prestada', () => {
    const d = M.desglosarGarantia({ datos: datosCompletos(), acumulada: 10000, ajuste: -60000 });
    assert.equal(d.ganada, 0, 'la ganada se agotó');
    assert.equal(d.prestada, 50000, 'y el resto salió del cupón');
    assert.equal(d.total, 50000);
  });

  test('entradas raras', () => {
    assert.equal(M.desglosarGarantia().total, 0);
    assert.equal(M.desglosarGarantia(null).total, 0);
    assert.throws(() => M.desglosarGarantia('hola'), /se esperaba un objeto/);
    assert.throws(() => M.desglosarGarantia({ comprometida: -1 }), /negativo/);
    assert.throws(() => M.desglosarGarantia({ ajuste: 'mucho' }), /se esperaba un número/);
  });
});

describe('cupoQuincenal — la comprometida no cuenta', () => {

  test('424.000 de garantía dan 424.000 de cupo, en platino y en bronce', () => {
    const c = M.cupoQuincenal({ datos: datosCompletos(), acumulada: 324000 }, 'platino');
    assert.equal(c.total, 424000);
    assert.equal(c.ganada, 324000);
    assert.equal(c.prestada, 100000);
    assert.equal(c.cupo, 424000);
    assert.equal(c.respaldo_disponible, 324000);
    assert.equal(c.factor, undefined, '`factor` ya no viaja: no multiplica nada');
    assert.equal(c.nivel_mueve_el_cupo, false);
    assert.equal(
      M.cupoQuincenal({ datos: datosCompletos(), acumulada: 324000 }, 'bronce').cupo, 424000);
  });

  test('con esos 324.000 comprometidos el cupo baja a lo prestado', () => {
    const c = M.cupoQuincenal(
      { datos: datosCompletos(), acumulada: 324000, comprometida: 324000 }, 'platino');
    assert.equal(c.base, 100000);
    assert.equal(c.cupo, 100000);
    assert.equal(c.respaldo_disponible, 0, 'no puede pedir dos respaldados contra la misma garantía');
    assert.equal(c.total, 424000, 'la garantía no desapareció: está respaldando algo');
  });

  test('sin nivel arranca en hierro, y un nivel inventado es error', () => {
    assert.equal(M.cupoQuincenal({ acumulada: 100000 }).nivel, 'hierro');
    assert.equal(M.cupoQuincenal({ acumulada: 100000 }).cupo, 100000);
    assert.throws(() => M.cupoQuincenal({}, 'kriptonita'), /nivel desconocido/);
  });

  test('EL FRENO POR INGRESO NO SE APLICA SI NADIE LO PIDE (5-ago-2026)', () => {
    const e = { datos: datosCompletos(), acumulada: 900000 };
    // Sin opciones: el cupo entero, como siempre.
    assert.equal(M.cupoQuincenal(e, 'bronce').cupo, 1000000);
    assert.equal(M.cupoQuincenal(e, 'bronce').freno.activo, false);
    // Con la config de un socio que declaró ingreso, pero el freno apagado:
    // tampoco. Encenderlo es una decisión de Joan y de nadie más.
    assert.equal(M.cupoQuincenal(e, 'bronce', { freno: { ingreso_quincenal: 1000000 } }).cupo, 1000000);
    // Y encendido, topa.
    const con = M.cupoQuincenal(e, 'bronce', {
      freno: { activo: true, ingreso_quincenal: 1000000 } });
    assert.equal(con.cupo, 250000);
    assert.equal(con.freno.aplicado, true);
    assert.equal(con.base, 1000000, 'la garantía no cambia: lo que se topa es el cupo');
  });
});

describe('acumularGarantiaRespaldada — el respaldado deja mucho menos', () => {

  test('solo el 20% del costo, contra el 75% del quincenal', () => {
    assert.equal(M.FACTOR_GARANTIA_RESPALDADO, 0.20);
    assert.equal(M.acumularGarantiaRespaldada(16200, true), 3240);
    assert.equal(M.acumularGarantiaRespaldada(16200), 3240, 'sin el flag se asume puntual');
    assert.ok(M.acumularGarantiaRespaldada(100000, true) < M.acumularGarantia(100000, true));
  });

  test('tarde también suma, la mitad', () => {
    assert.equal(M.FACTOR_GARANTIA_RESPALDADO_MORA, 0.10);
    assert.equal(M.acumularGarantiaRespaldada(16200, false), 1620);
    assert.equal(M.acumularGarantiaRespaldada(20000, true), M.acumularGarantiaRespaldada(20000, false) * 2);
  });

  test('mismas validaciones que la del quincenal', () => {
    assert.equal(M.acumularGarantiaRespaldada(0), 0);
    assert.throws(() => M.acumularGarantiaRespaldada(-1), /negativo/);
    assert.throws(() => M.acumularGarantiaRespaldada(20000, 'si'), /true o false/);
  });
});

describe('calendarioRespaldado — una cuota por mes, siempre en un corte real', () => {

  test('seis meses son seis fechas, una cada mes', () => {
    const f = M.calendarioRespaldado('2026-08-02', 6);
    assert.equal(f.length, 6);
    assert.deepEqual(f, ['2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31', '2027-02-01']);
  });

  test('ninguna cuota cae en domingo ni en festivo, y van creciendo', () => {
    for (const desde of ['2026-01-05', '2026-04-01', '2026-11-10', '2027-02-20']) {
      const f = M.calendarioRespaldado(desde, 6);
      for (let i = 0; i < f.length; i++) {
        assert.notEqual(M.aFechaLocal(f[i]).getDay(), 0, f[i] + ' cayó domingo');
        assert.equal(M.esFestivo(f[i]), false, f[i] + ' es festivo');
        if (i) assert.ok(M.aFechaLocal(f[i]) > M.aFechaLocal(f[i - 1]), 'las fechas no crecen');
      }
      assert.ok(M.diasEntre(M.aFechaLocal(desde), M.aFechaLocal(f[0])) >= M.DIAS_VENTANA_MINIMA);
    }
  });

  test('un mes es una sola fecha, y es el segundo corte (no el de la semana que viene)', () => {
    const uno = M.calendarioRespaldado('2026-08-02', 1);
    assert.equal(uno.length, 1);
    assert.equal(uno[0], '2026-08-31');
  });

  test('el plazo tiene que estar entre 1 y 6', () => {
    assert.throws(() => M.calendarioRespaldado('2026-08-02', 0), /entre 1 y 6/);
    assert.throws(() => M.calendarioRespaldado('2026-08-02', 7), /entre 1 y 6/);
    assert.throws(() => M.calendarioRespaldado('2026-08-02', 2.5), /entre 1 y 6/);
  });
});

describe('simularPrestamoRespaldado', () => {

  /* 11-sep-2026 — EL PRECIO CAMBIÓ, Y NO POR GUSTO. El 2% mensual se cobraba
     PLANO sobre el capital original: en la última cuota de un millón eso era
     $20.000 de costo sobre un saldo de $166.670, o sea un 12% ESE MES, y el
     producto entero daba 48,3% efectivo anual contra un techo de usura de
     29,24%. Ahora el 2% se cobra SOBRE EL SALDO QUE DEBE, que es lo que «2%
     mensual» significa en todas partes, y da 26,8%: cabe. */
  test('EL EJEMPLO DE JOAN: 90.000 a 6 meses con la garantía que se ganó', () => {
    const s = M.simularPrestamoRespaldado(90000, 6, { acumulada: 100000 });
    assert.equal(s.producto, 'respaldado');
    assert.equal(s.tasa_mensual, 0.02);
    assert.equal(s.cuota_fija, 16067);           // 90.000 × 0,02 ÷ (1 − 1,02⁻⁶)
    assert.equal(s.costo_total, 6405);
    assert.equal(s.total_a_pagar, 96405);
    assert.equal(s.cuotas.length, 6);
    /* El costo BAJA cada mes porque el saldo baja: 2% de lo que todavía debe.
       Y la garantía es el 20% del costo, así que baja con él. */
    assert.deepEqual(s.cuotas.map(c => c.costo), [1800, 1515, 1224, 927, 624, 315]);
    assert.deepEqual(s.cuotas.map(c => c.garantia_generada), [360, 303, 245, 185, 125, 63]);
    assert.equal(s.garantia_que_deja, 1281);
    assert.equal(s.dentro_del_respaldo, true);
    assert.equal(s.cumple_minimo, false, '90.000 está por debajo del millón');
  });

  test('LA CUENTA DEMO: 324.000 a 6 meses', () => {
    const s = M.simularPrestamoRespaldado(324000, 6, { datos: datosCompletos(), acumulada: 324000 });
    assert.equal(s.costo_total, 23054);
    assert.equal(s.cuota_tipica, 57842);         // seis cuotas iguales
    assert.equal(s.total_a_pagar, 347054);
    assert.equal(s.garantia_que_deja, 4611);
    assert.equal(s.respaldo_disponible, 324000);
    assert.equal(s.garantia_comprometida, 324000, 'al desembolsar se compromete todo');
  });

  test('no se pierde ni un peso: la última cuota absorbe el resto', () => {
    for (const [cap, n] of [[100000, 3], [90000, 6], [333333, 4], [55555, 6], [1000000, 5]]) {
      const s = M.simularPrestamoRespaldado(cap, n, { acumulada: 5000000 });
      assert.equal(s.cuotas.reduce((t, c) => t + c.capital, 0), cap, `capital ${cap}/${n}`);
      assert.equal(s.cuotas.reduce((t, c) => t + c.costo, 0), s.costo_total, `costo ${cap}/${n}`);
      assert.equal(s.cuotas[s.cuotas.length - 1].saldo_despues, 0, 'la última deja saldo cero');
    }
  });

  test('a un mes es una sola cuota y el costo es el 2% pelado', () => {
    /* A un solo mes no hay saldo que baje, así que plano y sobre saldo dan lo
       mismo: el 2% del capital, una vez. */
    const s = M.simularPrestamoRespaldado(200000, 1, { acumulada: 200000 });
    assert.equal(s.cuotas.length, 1);
    assert.equal(s.costo_total, 4000);
    assert.equal(s.cuotas[0].capital, 200000);
    assert.equal(s.cuotas[0].total, 204000);
  });

  /* ---------------------------------------------------------------------
     EL PRODUCTO CON GARANTÍA TIENE QUE CABER DEBAJO DEL TECHO DE USURA.

     En Colombia pasarse no es una multa: el artículo 305 del Código Penal lo
     castiga con 32 a 90 meses de prisión, «cualquiera sea la forma utilizada
     para hacer constar la operación, ocultarla o disimularla».

     Y el techo SE MUEVE: la Superfinanciera lo certifica cada mes (julio 2026
     fue 28,79%, agosto 29,66%, septiembre 29,24%). Un producto puesto al filo
     del techo de hoy queda ilegal el mes que baje, SIN QUE NADIE TOQUE UNA
     LÍNEA. Por eso esta prueba mide contra el techo MÁS BAJO que haya tenido
     la tabla, no contra el de hoy.

     Se mide con la TIR del flujo real de cuotas, que es como lo mide la ley.
     La fórmula del Panel —(1+costo)^(365/días)−1— vale para el quincenal, que
     se paga todo de una vez; en cuotas subestima más del doble.

     El 11-sep-2026 esta prueba habría cazado el precio viejo: 5% plano daba
     153,3% y 2% plano daba 48,3%. Ahora el 2% se cobra sobre el saldo y da
     26,8%.
     --------------------------------------------------------------------- */
  test('NUNCA SE OFRECE UN PRECIO POR ENCIMA DEL TECHO — con las fechas de verdad', () => {
    /* 16-sep-2026 — ESTA PRUEBA MEDÍA UN PRODUCTO QUE NO SE VENDE.

       Cotizaba SIN fechaDesembolso —las cuotas salían sin fecha— y medía con
       efectivoAnual, que supone treinta días parejos. El producto de verdad paga
       en los CORTES: el 15 y el fin de mes. Con desembolso el 10, la primera
       cuota cae a VEINTE días y el crédito de «tres meses» dura 81. La plata
       vuelve antes, así que la tasa es más alta.

       Medido sobre septiembre, un millón, los treinta días de desembolso: DOCE
       quedan por encima del techo a tres meses, y el peor da 33,07% donde este
       centinela veía 26,8%. La prueba que existe para impedir el artículo 305
       estaba en verde mientras la puerta pública publicaba una tasa por encima
       del techo un tercio de los días del mes.

       LO QUE SE EXIGE AHORA. No «el producto cabe siempre» —hoy no cabe
       siempre, y cambiar eso es una decisión de producto de Joan: bajar el 2%,
       no ofrecer tres meses, o poner la primera cuota a un mes completo—. Se
       exige lo que de verdad protege: QUE NUNCA SE OFREZCA UNO QUE NO QUEPA.
       Si la tasa real se pasa, la app tiene que negarse ese día. */
    const CR = require(path.join(__dirname, '..', 'app', 'creditos.js'));
    const K = require(path.join(__dirname, '..', 'app', 'cumplimiento.js'));
    const masBajo = CR.TOPES.reduce((m, t) => Math.min(m, t.consumo_ordinario), Infinity);
    assert.ok(masBajo > 0.2 && masBajo < 0.4, 'la tabla de topes no trae nada creíble: ' + masBajo);

    /* Un mes entero de días de desembolso, que es lo que mueve las fechas de
       corte. Se barre el mes certificado más reciente, no una fecha suelta. */
    const ult = CR.TOPES[CR.TOPES.length - 1];
    const montos = [1000000, 2000000, 3000000, 8000000];
    const vacia = { datos: {}, referidos: 0, acumulada: 20000000, ajuste: 0, comprometida: 0 };
    let ofrecidos = 0, negados = 0, peorOfrecida = 0, medidos = 0;

    for (let dia = 1; dia <= 28; dia++) {
      const desembolso = ult.desde.slice(0, 8) + String(dia).padStart(2, '0');
      /* ¿Se ofrece ese día? Lo decide la divulgación, que es la que autoriza a
         publicar un precio: sin ella la puerta pública no pinta ni una cifra. */
      const hayLetra = K.divulgacionRespaldado(desembolso).puede === true;
      [1, 2, 3, 4, 5, 6].forEach(n => {
        /* Y el plazo tiene que ser de los que la puerta pública ofrece. El motor
           acepta desde UN mes —Joan lo usa así en su CRM— pero la página declara
           el piso de 90 días, y a un mes la tasa real llega a 29,45% contra el
           techo histórico de 28,79%. Ese plazo no se ofrece acá; el que lo manda
           desde el CRM pasa por su propia reja, que también mide con fechas
           desde el 16-sep (ver planDeCuotas en panel/crm.html). */
        const se_ofrece = hayLetra && n >= Math.ceil(CR.PLAZO_MINIMO_DIAS / 30);
        montos.forEach(cap => {
          const sim = M.simularPrestamoRespaldado(cap, n, vacia, { fechaDesembolso: desembolso });
          const ea = CR.efectivoAnualPorFechas(desembolso, sim.capital,
            sim.cuotas.map(q => ({ fecha: q.fecha_corte, total: q.total })));
          assert.ok(ea != null,
            'no se pudo medir la tasa de ' + cap + ' a ' + n + ' meses el ' + desembolso +
            ': una tasa que no se puede medir no se puede comparar con el techo');
          medidos++;
          if (!se_ofrece) { negados++; return; }
          ofrecidos++;
          if (ea > peorOfrecida) peorOfrecida = ea;
          /* Contra el techo DE ESE DÍA, que es el que manda legalmente: un
             crédito se juzga con el techo que regía cuando se desembolsó. El
             techo más bajo de la historia es otra pregunta —cuánto aire le queda
             al producto— y va en la prueba de abajo, porque negarse a prestar
             hoy por un techo de julio sería rechazar negocio legal. */
          const techoDelDia = CR.topeVigente(desembolso);
          assert.ok(techoDelDia, 'no hay techo certificado para ' + desembolso);
          assert.ok(ea <= techoDelDia.consumo_ordinario,
            'el ' + desembolso + ', a ' + n + ' meses sobre ' + cap.toLocaleString('es-CO') +
            ', el producto SE OFRECE y da ' + (ea * 100).toFixed(2) + '% efectivo anual ' +
            'contra el techo de ese día, ' + (techoDelDia.consumo_ordinario * 100).toFixed(2) +
            '%. Eso es usura: artículo 305, de 32 a 90 meses de prisión. O baja la ' +
            'tasa, o que la app se niegue a cotizar ese día.');
        });
      });
    }

    /* Que la prueba esté midiendo algo: si el producto saliera en 3%, o si la
       app se negara SIEMPRE, nadie se enteraría de que el centinela dejó de
       mirar el producto de verdad. */
    assert.ok(medidos > 500, 'el barrido midió solo ' + medidos + ' casos');
    assert.ok(ofrecidos > 0,
      'la app se niega a cotizar el producto TODOS los días del mes: o el precio ' +
      'subió, o algo se rompió en la divulgación. El centinela dejó de medir.');
    assert.ok(peorOfrecida > 0.15,
      'lo más caro que se llega a ofrecer es ' + (peorOfrecida * 100).toFixed(1) +
      '%: o cambió mucho el producto, o esta prueba dejó de medirlo');
  });

  test('CUÁNTO AIRE LE QUEDA AL PRODUCTO CONTRA EL TECHO MÁS BAJO DE LA HISTORIA', () => {
    /* 16-sep-2026 — ESTA PRUEBA AFIRMA UN HECHO INCÓMODO A PROPÓSITO, y hay que
       leerla entera antes de tocarla.

       La prueba de arriba mide contra el techo DEL DÍA, que es el que manda
       legalmente. Ésta hace la otra pregunta: ¿seguiría siendo legal si el techo
       volviera al más bajo que ha tenido la tabla? Julio de 2026 fue 28,79% y
       septiembre 29,24%: el techo se mueve, y un producto puesto al filo del de
       hoy queda ilegal el mes que baje, SIN QUE NADIE TOQUE UNA LÍNEA.

       LA RESPUESTA HOY ES NO, y por eso esto está escrito como está. Con el 2%
       mensual sobre saldo y las cuotas cayendo en los cortes, hay días del mes
       —a tres meses— en que la tasa real pasa de 29%. Con el techo de septiembre
       caben; con el de julio, no.

       ESO ES UNA DECISIÓN DE JOAN, no mía: bajar el 2%, no ofrecer tres meses, o
       poner la primera cuota a un mes completo del desembolso en vez de al
       corte siguiente. Mientras no la tome, esta prueba deja constancia de que
       el producto NO tiene aire, para que nadie lo descubra el mes que la
       Superfinanciera baje el techo.

       CUANDO SE ARREGLE, esta prueba va a fallar diciendo que ya hay aire. Ese
       día se borra y la de arriba se cambia a medir contra `masBajo`. */
    const CR = require(path.join(__dirname, '..', 'app', 'creditos.js'));
    const masBajo = CR.TOPES.reduce((m, t) => Math.min(m, t.consumo_ordinario), Infinity);
    const ult = CR.TOPES[CR.TOPES.length - 1];
    const vacia = { datos: {}, referidos: 0, acumulada: 20000000, ajuste: 0, comprometida: 0 };
    const minMeses = Math.ceil(CR.PLAZO_MINIMO_DIAS / 30);

    /* 1-oct-2026 — SE MIDEN TODOS LOS DÍAS, NO SOLO LOS QUE SE OFRECEN. Medir
       solo lo que la divulgación deja ofrecer era una pregunta circular el mes en
       que el techo vigente ES el más bajo de la tabla (octubre, 28,59%): todo lo
       ofrecido cabe en el techo del día, que es `masBajo`, y la prueba gritaba
       «YA HAY AIRE» justo cuando hay menos. Medido ese día: la puerta pública se
       niega a cotizar 14 de los 31 días de octubre (del 4 al 10 y del 20 al 26),
       con tasas reales de hasta 32,81%. La pregunta de esta prueba es si el
       PRODUCTO cabe en el techo más bajo, y eso se contesta con todos los días. */
    let sinAire = 0, conAire = 0, peor = 0, peorDia = '';
    for (let dia = 1; dia <= 28; dia++) {
      const desembolso = ult.desde.slice(0, 8) + String(dia).padStart(2, '0');
      for (let n = minMeses; n <= M.PLAZO_RESPALDADO_MAX; n++) {
        const sim = M.simularPrestamoRespaldado(1000000, n, vacia, { fechaDesembolso: desembolso });
        const ea = CR.efectivoAnualPorFechas(desembolso, sim.capital,
          sim.cuotas.map(q => ({ fecha: q.fecha_corte, total: q.total })));
        if (ea > peor) { peor = ea; peorDia = desembolso + ' a ' + n + ' meses'; }
        if (ea > masBajo) sinAire++; else conAire++;
      }
    }
    assert.ok(conAire + sinAire > 0, 'no se midió ni un caso: el centinela dejó de mirar');
    assert.ok(sinAire > 0,
      'YA HAY AIRE: ninguna combinación que se ofrece se pasaría del techo más bajo ' +
      'de la tabla (' + (masBajo * 100).toFixed(2) + '%). Eso es una buena noticia y ' +
      'quiere decir que alguien arregló el precio o el calendario. BORRA ESTA PRUEBA ' +
      'y cambia la de arriba para que mida contra `masBajo` en vez del techo del día.');
    /* Y se deja escrito cuánto falta, para que la decisión se pueda tomar con un
       número y no con una sensación. */
    assert.ok(peor > masBajo,
      'lo peor que se ofrece da ' + (peor * 100).toFixed(2) + '% (' + peorDia + ') y el ' +
      'techo más bajo es ' + (masBajo * 100).toFixed(2) + '%');
  });

  test('LA TASA QUE SE PUBLICA ES LA DEL PLAN QUE SE IMPRIME AL LADO', () => {
    /* La otra mitad del mismo defecto. No basta con no pasarse del techo: la
       cifra que el cliente lee tiene que ser la de SU plan de pagos, el que
       tiene tres renglones más abajo con sus fechas. Publicar 26,82% al lado de
       un flujo que rinde 33,07% es lo que el artículo 305 llama «ocultarla o
       disimularla», aunque el número publicado quepa debajo del techo. */
    const CR = require(path.join(__dirname, '..', 'app', 'creditos.js'));
    const K = require(path.join(__dirname, '..', 'app', 'cumplimiento.js'));
    const ult = CR.TOPES[CR.TOPES.length - 1];
    const vacia = { datos: {}, referidos: 0, acumulada: 20000000, ajuste: 0, comprometida: 0 };
    let mirados = 0;
    for (let dia = 1; dia <= 28; dia += 3) {
      const desembolso = ult.desde.slice(0, 8) + String(dia).padStart(2, '0');
      const d = K.divulgacionRespaldado(desembolso);
      if (!d.puede) continue;
      /* La «máxima» que publica la divulgación tiene que ser de verdad la más
         alta de los plazos que se ofrecen, medida con fechas. */
      let peor = 0;
      for (let n = Math.ceil(CR.PLAZO_MINIMO_DIAS / 30); n <= M.PLAZO_RESPALDADO_MAX; n++) {
        const sim = M.simularPrestamoRespaldado(M.MONTO_MINIMO_RESPALDADO, n, vacia,
                                                { fechaDesembolso: desembolso });
        const ea = CR.efectivoAnualPorFechas(desembolso, sim.capital,
          sim.cuotas.map(q => ({ fecha: q.fecha_corte, total: q.total })));
        if (ea > peor) peor = ea;
      }
      mirados++;
      assert.ok(Math.abs(d.tae_maxima - peor) < 1e-9,
        'el ' + desembolso + ' la divulgación publica ' + (d.tae_maxima * 100).toFixed(2) +
        '% como máxima y el plazo más caro que se ofrece da ' + (peor * 100).toFixed(2) + '%');
    }
    assert.ok(mirados > 0, 'no se pudo mirar ningún día: la divulgación se niega siempre');
  });

  test('el mínimo del producto con garantía es un millón, y se dice en vez de esconderse', () => {
    /* No lanza: devuelve la simulación con cumple_minimo en false, igual que
       hace con dentro_del_respaldo. Al socio hay que mostrarle POR QUÉ no
       llega, no esconderle el producto. */
    const chico = M.simularPrestamoRespaldado(900000, 6, { acumulada: 5000000 });
    assert.equal(chico.cumple_minimo, false);
    assert.equal(chico.monto_minimo, 1000000);
    assert.equal(chico.cuotas.length, 6, 'se calcula igual, solo avisa');
    const justo = M.simularPrestamoRespaldado(1000000, 6, { acumulada: 5000000 });
    assert.equal(justo.cumple_minimo, true);
    assert.equal(justo.cuota_fija, 178526);
    assert.equal(justo.costo_total, 71154);
  });

  test('la suma de los capitales da EXACTO el capital prestado', () => {
    /* Con cuota fija, el reparto capital/costo cambia mes a mes y el redondeo
       tiene dónde esconderse. La última cuota liquida el saldo entero. */
    [1000000, 1234567, 3000000, 7999999].forEach(cap => {
      [1, 3, 6].forEach(n => {
        const s = M.simularPrestamoRespaldado(cap, n, { acumulada: cap * 2 });
        assert.equal(s.cuotas.reduce((a, c) => a + c.capital, 0), cap,
          cap + ' a ' + n + ' meses: los capitales no suman el capital');
        assert.equal(s.cuotas.reduce((a, c) => a + c.total, 0), s.total_a_pagar,
          cap + ' a ' + n + ' meses: las cuotas no suman el total prometido');
        assert.equal(s.cuotas[s.cuotas.length - 1].saldo_despues, 0);
      });
    });
  });

  test('el plazo va de 1 a 6, nada más', () => {
    assert.throws(() => M.simularPrestamoRespaldado(100000, 0, {}), /entre 1 y 6/);
    assert.throws(() => M.simularPrestamoRespaldado(100000, 7, {}), /entre 1 y 6/);
    assert.throws(() => M.simularPrestamoRespaldado(0, 3, {}), /mayor que cero/);
  });

  test('con fecha de desembolso, las cuotas caen en cortes válidos', () => {
    const s = M.simularPrestamoRespaldado(300000, 4, { acumulada: 400000 },
      { fechaDesembolso: '2026-08-02' });
    assert.equal(s.primera_fecha, s.cuotas[0].fecha_corte);
    assert.equal(s.ultima_fecha, s.cuotas[3].fecha_corte);
    s.cuotas.forEach(c => {
      assert.notEqual(M.aFechaLocal(c.fecha_corte).getDay(), 0);
      assert.equal(M.esFestivo(c.fecha_corte), false);
    });
  });

  test('sin fecha de desembolso no inventa fechas', () => {
    const s = M.simularPrestamoRespaldado(300000, 3, { acumulada: 400000 });
    assert.equal(s.primera_fecha, null);
    assert.equal(s.ultima_fecha, null);
    assert.deepEqual(s.cuotas.map(c => c.fecha_corte), [null, null, null]);
  });

  test('PEDIR MÁS DE LO GANADO NO LANZA: dice cuánto le falta y se lo muestra igual', () => {
    const s = M.simularPrestamoRespaldado(500000, 6, { datos: datosCompletos(), acumulada: 200000 });
    assert.equal(s.respaldo_disponible, 200000);
    assert.equal(s.dentro_del_respaldo, false);
    assert.equal(s.falta_garantia_ganada, 300000);
    assert.equal(s.costo_total, 35577, 'la simulación se calcula igual');
  });

  test('el cupo de después es el del final del camino, con la comprometida ya liberada', () => {
    const e = { datos: datosCompletos(), acumulada: 324000 };
    const s = M.simularPrestamoRespaldado(324000, 6, e, { nivelSocio: 'platino' });
    const d = M.desglosarGarantia(e);
    assert.equal(s.cupo_despues, M.calcularCupo(d.base_cupo + s.garantia_que_deja, 'platino'));
    assert.equal(s.garantia_despues, d.total + s.garantia_que_deja);
  });
});

describe('liquidarCuotaRespaldada — el mes a mes del Panel', () => {

  const cuota = extra => Object.assign(
    { capital: 54000, costo: 16200, fecha_corte: '2026-08-31' }, extra || {});

  test('cuota puntual: sin recargo y deja el 20% del costo', () => {
    const l = M.liquidarCuotaRespaldada(cuota(), '2026-08-31');
    assert.equal(l.dias_mora, 0);
    assert.equal(l.pago_a_tiempo, true);
    assert.equal(l.recargo_mora, 0);
    assert.equal(l.total_a_pagar, 70200);
    assert.equal(l.garantia_generada, 3240);
    assert.equal(l.garantia_si_puntual, 3240);
  });

  test('la mora corre sobre la cuota entera, que es lo que venció ese día', () => {
    const l = M.liquidarCuotaRespaldada(cuota({ fecha_corte: '2026-10-31' }), '2026-11-10',
      { fechaDelCredito: '2026-10-01' });
    assert.equal(l.dias_mora, 10);
    assert.equal(l.base_mora, 70200);
    assert.equal(l.recargo_mora, 7020);
    assert.equal(l.costo_total_pagado, 23220);
    assert.equal(l.total_a_pagar, 77220);
    assert.equal(l.garantia_generada, 1620);   // 10% de los 16.200 de costo; la mora, nada
    assert.ok(l.garantia_si_puntual > l.garantia_generada);
  });

  test('en un préstamo pedido antes del 27-sep, la mora de la cuota conserva su 10% (26-sep-2026)', () => {
    /* Es lo que el Panel ya guardó en `garantiaGenerada` para las cuotas que
       cobró: 10% del costo más 10% de la mora. El préstamo se rige por las
       reglas del día en que se pidió (punto 12 de los términos). */
    const l = M.liquidarCuotaRespaldada(cuota(), '2026-09-10', { fechaDelCredito: '2026-08-01' });
    assert.equal(l.recargo_mora, 7020);
    assert.equal(l.garantia_generada, 1620 + 702);
  });

  test('la base de la mora se puede mover desde arriba', () => {
    assert.equal(M.liquidarCuotaRespaldada(cuota(), '2026-09-10', { baseMora: 54000 }).recargo_mora, 5400);
    assert.equal(M.liquidarCuotaRespaldada(cuota(), '2026-09-10', { tasaDiaria: 0.005 }).recargo_mora, 3510);
  });

  test('entradas inválidas', () => {
    assert.throws(() => M.liquidarCuotaRespaldada(null, '2026-08-31'), /objeto de la cuota/);
    assert.throws(() => M.liquidarCuotaRespaldada(cuota({ capital: 0 }), '2026-08-31'), /mayor que cero/);
    assert.throws(() => M.liquidarCuotaRespaldada(cuota(), 'mañana'), /YYYY-MM-DD/);
  });
});

describe('repartirCosto — 80/20, y ya no hay tercera parte (23-sep-2026)', () => {

  test('de 20.000 de costo: 16.000 al socio y 4.000 a la empresa', () => {
    const r = M.repartirCosto(20000);
    assert.equal(r.total, 20000);
    assert.equal(r.garantia_socio, 16000);
    assert.equal(r.operativo, 4000);
    assert.equal(r.amortiza_cupon, 0, 'la línea del cupón se derogó el 23-sep-2026');
    assert.deepEqual(M.REPARTO_COSTO, { garantia: 0.80, operativo: 0.20, cupon: 0 });
  });

  test('la clave `cupon` sigue existiendo aunque valga cero, y es a propósito', () => {
    /* Nueve pantallas leen `amortiza_cupon` y `ganancia_cupon`. Borrar la clave
       las dejaría con `undefined` haciendo cuentas, que es como se fabrica un
       NaN que nadie ve hasta que sale impreso al lado de un peso. */
    const r = M.repartirCosto(20000, { cuponPendiente: 100000 });
    assert.equal(typeof r.amortiza_cupon, 'number');
    assert.equal(typeof r.ganancia_cupon, 'number');
    assert.equal(typeof r.cupon_nominal, 'number');
    assert.ok(!Number.isNaN(r.amortiza_cupon + r.ganancia_cupon + r.cupon_nominal));
  });

  test('EL REPARTO SUMA 100% EXACTO, en los dos casos y con costos feos', () => {
    const feos = [0, 1, 3, 7, 13, 99, 101, 999, 12345, 20000, 20001, 123457, 999999, 5000000];
    for (const costo of feos) {
      for (const aTiempo of [true, false]) {
        for (const producto of ['quincenal', 'respaldado']) {
          for (const pendiente of [undefined, 0, 1, 250, 100000]) {
            const r = M.repartirCosto(costo,
              { aTiempo: aTiempo, producto: producto, cuponPendiente: pendiente });
            assert.equal(r.garantia_socio + r.amortiza_cupon + r.operativo, r.total,
              `${costo} ${producto} ${aTiempo} pend=${pendiente}`);
            assert.ok(r.garantia_socio >= 0 && r.amortiza_cupon >= 0 && r.operativo >= 0,
              `${costo} ${producto} ${aTiempo} pend=${pendiente} dio un pedazo negativo`);
          }
        }
      }
    }
  });

  test('BARRIDO: ni un peso perdido ni un pedazo negativo en 3.000 costos seguidos', () => {
    for (let costo = 0; costo <= 3000; costo++) {
      for (const aTiempo of [true, false]) {
        const r = M.repartirCosto(costo, { aTiempo: aTiempo });
        assert.equal(r.garantia_socio + r.amortiza_cupon + r.operativo, costo, costo + ' ' + aTiempo);
        assert.ok(r.operativo >= 0, costo + ' ' + aTiempo);
      }
    }
  });

  test('el cupón pendiente YA NO CAMBIA NADA del reparto', () => {
    /* Era la pieza central del 75/10/15: mientras el socio debiera cupón, el 15%
       iba a recuperarlo, y al saldarlo pasaba a ganancia. Joan lo derogó el
       23-sep sabiendo lo que costaba: el cupón de 100.000 SE SIGUE REGALANDO y
       ahora sale entero de su 20%, sin quedar separado en ningún sitio.
       Por eso el reparto ya no mira `cuponPendiente`: da igual lo que valga. */
    const debiendo = M.repartirCosto(20000, { cuponPendiente: 100000 });
    const saldado  = M.repartirCosto(20000, { cuponPendiente: 0 });
    assert.deepEqual(
      { g: debiendo.garantia_socio, o: debiendo.operativo, c: debiendo.amortiza_cupon },
      { g: saldado.garantia_socio,  o: saldado.operativo,  c: saldado.amortiza_cupon },
      'el cupón pendiente volvió a mover el reparto: si es a propósito, hay que ' +
      'revisar también lo que el Panel le dice a Joan sobre su exposición');
    assert.equal(saldado.garantia_socio, 16000);
    assert.equal(saldado.operativo, 4000);
  });

  test('pagando tarde el reparto es EL MISMO 80/20 (deroga el bono)', () => {
    const r = M.repartirCosto(20000, { aTiempo: false });
    assert.equal(r.garantia_socio, 16000);
    assert.equal(r.operativo, 4000);
    assert.equal(r.amortiza_cupon, 0);
    assert.equal(r.garantia_socio + r.amortiza_cupon + r.operativo, 20000);
    assert.equal(r.garantia_socio, M.repartirCosto(20000).garantia_socio,
      'volvió a haber dos repartos según la puntualidad');
  });

  test('el RESPALDADO no se tocó: sigue con su 20%, que es otro producto', () => {
    /* La regla que dio Joan el 23-sep habla de «lo que paga adicional el cliente
       fuera del capital» en el crédito quincenal. El respaldado es otra figura
       —2% mensual sobre saldo— y su factor se dejó donde estaba a propósito. Si
       algún día tiene que moverse, se mueve aparte y sabiendo que es aparte. */
    const r = M.repartirCosto(16200, { producto: 'respaldado' });
    assert.equal(M.FACTOR_GARANTIA_RESPALDADO, 0.20);
    assert.equal(r.garantia_socio, 3240);
    assert.equal(r.amortiza_cupon, 0, 'acá tampoco hay línea de cupón ya');
    assert.equal(r.operativo, 16200 - 3240);
  });

  test('entradas inválidas', () => {
    assert.throws(() => M.repartirCosto(-1), /negativo/);
    assert.throws(() => M.repartirCosto(20000, { producto: 'otro' }), /quincenal/);
    assert.throws(() => M.repartirCosto(20000, { aTiempo: 'si' }), /true o false/);
  });
});

describe('amortizarCupon — el cupón se salda en el crédito 13 (5-ago-2026)', () => {

  /* La escalera normal: cupón de 100.000 completo, pide todo su cupo cada vez y
     paga en fecha. El 15% de cada costo va devolviendo el cupón. */
  function escalera(n) {
    let g = 100000;
    const costos = [];
    for (let i = 1; i <= n; i++) {
      const pide = M.calcularCupo(g, 'bronce');
      costos.push({ monto: M.calcularCosto(pide), aTiempo: true, tipo: 'credito', fecha: null });
      g += M.garantiaQueDejaUnCredito(pide, true);
    }
    return costos;
  }

  test('EL CUPÓN YA NO SE SALDA: ni en el crédito 13 ni en el 40', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: esta prueba afirmaba que el 15%
       de cada costo devolvía el cupón y que el crédito 13 lo saldaba. Joan pasó a
       80/20 sabiendo lo que costaba: el cupón de 100.000 SE SIGUE REGALANDO, pero
       ya no se amortiza; sale de su 20%. No se repone el «saldado en el 13»: ya no
       hay de dónde salga. Si vuelve a saldarse, alguien reintrodujo una línea de
       cupón en REPARTO_COSTO, y eso le cambia a Joan la cuenta de su exposición. */
    assert.equal(M.REPARTO_COSTO.cupon, 0, 'la clave sigue existiendo, en cero');
    [12, 13, 40].forEach(n => {
      const c = M.amortizarCupon(escalera(n), { cuponPrestado: 100000 });
      assert.equal(c.saldado, false, n + ' créditos: volvió a saldarse');
      assert.equal(c.cupon_pendiente, 100000, n + ' créditos: el cupón entero sigue en la calle');
      assert.equal(c.cupon_recuperado, 0, n + ' créditos: se recuperó cupón');
      assert.equal(c.saldado_en, null);
    });
  });

  test('EL 20% DE LA EMPRESA ES TODO OPERATIVO: no hay 15% que liberar', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: antes el crédito 13 partía su
       15% en dos (lo que terminaba de saldar y lo que ya era ganancia) y desde el
       14 ese 15% entero se liberaba como `ganancia_cupon`. Con el 80/20 no hay
       línea de cupón: cada costo se parte en garantía del socio y operativo, y
       nada más. Lo que sigue protegiendo es que no se pierda ni un peso y que el
       Panel no muestre una «ganancia del cupón» que ya no existe. */
    const c = M.amortizarCupon(escalera(14), { cuponPrestado: 100000 });
    c.movimientos.forEach(m => {
      const donde = 'movimiento ' + (m.indice + 1) + ': ';
      assert.equal(m.amortiza_cupon, 0, donde + 'amortizó cupón');
      assert.equal(m.ganancia_cupon, 0, donde + 'apareció ganancia del cupón');
      assert.equal(m.garantia_socio, Math.round(m.monto * M.REPARTO_COSTO.garantia), donde + 'garantía');
      assert.equal(m.operativo, Math.round(m.monto * M.REPARTO_COSTO.operativo), donde + 'operativo');
      assert.equal(m.garantia_socio + m.operativo, m.monto, donde + 'se perdió plata en el reparto');
      assert.equal(m.cupon_pendiente_despues, 100000);
    });
    assert.equal(c.ganancia_cupon, 0);
    assert.equal(c.ganancia_libre, c.operativo);
  });

  test('LA EXPOSICIÓN DE JOAN BAJA CRÉDITO A CRÉDITO, nunca sube', () => {
    const c = M.amortizarCupon(escalera(13), { cuponPrestado: 100000 });
    let anterior = 100000;
    c.movimientos.forEach(m => {
      assert.ok(m.cupon_pendiente_despues <= anterior,
        'el pendiente subió en el movimiento ' + m.indice);
      anterior = m.cupon_pendiente_despues;
    });
    assert.equal(c.expuesto, 100000, 'al crédito 13 no arriesga nada');
  });

  test('lo cobrado se reparte entero: garantía + cupón + ganancia libre', () => {
    const c = M.amortizarCupon(escalera(13), { cuponPrestado: 100000 });
    assert.equal(c.garantia_socio + c.cupon_recuperado + c.ganancia_libre, c.cobrado);
    assert.ok(c.garantia_socio > 0 && c.ganancia_libre > 0);
  });

  test('pagar tarde no cambia el reparto: ni cupón (que ya no vuelve) ni garantía', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: esta prueba afirmaba que pagar
       tarde bajaba la garantía del socio y que esa diferencia iba a operativo
       (0,375 contra 0,75). Joan retiró el bono por puntualidad EN LA GARANTÍA
       (FACTOR_GARANTIA_MORA = FACTOR_GARANTIA) y dejó de amortizar el cupón.
       La puntualidad sigue decidiendo el recargo de mora y la racha, pero NO
       cuánto de un mismo costo pactado le queda al socio. */
    assert.equal(M.FACTOR_GARANTIA_MORA, M.FACTOR_GARANTIA);
    const puntual = M.amortizarCupon(escalera(13), { cuponPrestado: 100000 });
    const tarde = M.amortizarCupon(
      escalera(13).map(c => Object.assign({}, c, { aTiempo: false })), { cuponPrestado: 100000 });
    assert.equal(tarde.cupon_recuperado, 0);
    assert.equal(puntual.cupon_recuperado, 0);
    assert.equal(tarde.garantia_socio, puntual.garantia_socio, 'volvió el castigo en la garantía');
    assert.equal(tarde.ganancia_libre, puntual.ganancia_libre);
    assert.equal(tarde.cupon_pendiente, 100000);
  });

  test('sin costos pagados, todo el cupón sigue en la calle', () => {
    const c = M.amortizarCupon([], { cuponPrestado: 100000 });
    assert.equal(c.cupon_pendiente, 100000);
    assert.equal(c.cobrado, 0);
    assert.equal(c.ganancia_libre, 0);
    assert.equal(c.saldado_en, null);
    assert.equal(M.amortizarCupon(null).cupon_prestado, M.CUPON_KYC_MAXIMO);
  });

  test('un socio con la ficha a medias arriesga menos', () => {
    // El cupón es por dato: media ficha es medio riesgo, y con dos créditos ya
    // recuperó una parte mayor de lo que se le regaló.
    const medio = M.amortizarCupon(escalera(2), { cuponPrestado: 50000 });
    const lleno = M.amortizarCupon(escalera(2), { cuponPrestado: 100000 });
    assert.ok(medio.cupon_pendiente < lleno.cupon_pendiente);
  });

  test('entradas inválidas', () => {
    assert.throws(() => M.amortizarCupon('costos'), /se esperaba una lista/);
    assert.throws(() => M.amortizarCupon([1, 2]), /se esperaba un objeto/);
    assert.throws(() => M.amortizarCupon([], { cuponPrestado: -1 }), /negativo/);
  });
});

describe('compararProductos — plata barata o crecer', () => {

  const perfil = { datos: datosCompletos(), acumulada: 324000 };

  test('324.000 a 6 meses: una vuelta y el plazo entero, cada cosa en su lugar', () => {
    const c = M.compararProductos(324000, 6, perfil, { nivelSocio: 'platino' });
    assert.equal(c.capital, 324000);
    assert.equal(c.plazo_meses, 6);
    // Una vuelta: lo que cuesta el producto hasta el corte.
    assert.equal(c.quincenal.costo, 64800);
    assert.equal(c.quincenal.garantia_que_deja, 51840);      // el 15% del capital
    // Los mismos 6 meses: renovándolo en los 12 cortes.
    assert.equal(c.quincenal.cortes_en_el_plazo, 12);
    assert.equal(c.quincenal.costo_en_el_plazo, 777600);     // 64.800 × 12
    assert.equal(c.quincenal.garantia_en_el_plazo, 622080);  // 48.600 × 12
    assert.equal(c.respaldado.costo_total, 23054);
    assert.equal(c.respaldado.cuota_tipica, 57842);
    assert.equal(c.respaldado.garantia_que_deja, 4611);
    // Las diferencias son del plazo entero, nunca de una vuelta contra 6 meses.
    assert.equal(c.diferencias.costo_extra_quincenal, 754546);    // 777.600 − 23.054
    assert.equal(c.diferencias.garantia_extra_quincenal, 617469); // 583.200 − 4.611
    assert.equal(c.diferencias.veces_mas_garantia, 134.9);        // 583.200 / 4.611
    assert.equal(c.diferencias.cual_es_mas_barato, 'respaldado');
    assert.equal(c.diferencias.cual_hace_crecer_mas, 'quincenal');
    assert.equal(c.respaldado.plazo_texto, '6 meses');
    assert.equal(c.quincenal.plazo_texto, 'hasta el corte');
  });

  /* Esto es lo que se rompió una vez: la pantalla ponía los 64.800 de UNA
     quincena al lado de los 97.200 de seis meses y debajo dictaminaba que el
     de 97.200 era el barato. Cada dato era cierto y el conjunto mentía. */
  test('LA CIFRA QUE SE MUESTRA NUNCA CONTRADICE EL VEREDICTO', () => {
    for (const meses of [1, 2, 3, 4, 5, 6]) {
      for (const monto of [80000, 324000, 900000]) {
        const c = M.compararProductos(monto, meses, perfil, { nivelSocio: 'platino' });
        const q = c.quincenal, r = c.respaldado, d = c.diferencias;
        const donde = monto + ' a ' + meses + ' meses';

        // Los dos números grandes miden el mismo tiempo...
        assert.equal(q.cortes_en_el_plazo, meses * 2, donde);
        assert.equal(q.costo_en_el_plazo, q.costo * meses * 2, donde);
        assert.equal(q.garantia_en_el_plazo, q.garantia_que_deja * meses * 2, donde);

        // ...y restarlos da exactamente lo que dice el veredicto.
        assert.equal(d.costo_extra_quincenal, q.costo_en_el_plazo - r.costo_total, donde);
        assert.equal(d.garantia_extra_quincenal, q.garantia_en_el_plazo - r.garantia_que_deja, donde);
        assert.equal(d.cual_es_mas_barato,
          d.costo_extra_quincenal > 0 ? 'respaldado' : (d.costo_extra_quincenal < 0 ? 'quincenal' : 'igual'), donde);
        assert.equal(d.cual_hace_crecer_mas,
          d.garantia_extra_quincenal > 0 ? 'quincenal' : (d.garantia_extra_quincenal < 0 ? 'respaldado' : 'igual'), donde);

        // Y el más barato es, de verdad, el que menos plata cuesta.
        if (d.cual_es_mas_barato === 'respaldado') {
          assert.ok(r.costo_total < q.costo_en_el_plazo, 'el barato cuesta menos: ' + donde);
        }
      }
    }
  });

  test('el cupo del quincenal también es del plazo entero, no de una vuelta', () => {
    const c = M.compararProductos(324000, 6, perfil, { nivelSocio: 'platino' });
    const base = M.desglosarGarantia(perfil).base_cupo;
    /* 23-sep-2026: 324.000 al 20% = 64.800 de costo; al 80% deja 51.840 por
       vuelta (con el 75% eran 48.600), y en 6 meses son 12 vueltas: 622.080. */
    assert.equal(c.quincenal.cupo_despues, M.calcularCupo(base + 51840, 'platino'));
    assert.equal(c.quincenal.cupo_en_el_plazo, M.calcularCupo(base + 622080, 'platino'));
    assert.ok(c.quincenal.cupo_en_el_plazo > c.quincenal.cupo_despues);
  });

  test('a un mes el texto va en singular: se lee dos veces, una por lado', () => {
    assert.equal(M.compararProductos(100000, 1, perfil, { nivelSocio: 'oro' }).respaldado.plazo_texto, '1 mes');
    assert.equal(M.compararProductos(100000, 2, perfil, { nivelSocio: 'oro' }).respaldado.plazo_texto, '2 meses');
  });

  test('LOS DOS LADOS SALEN DE LOS MISMOS SIMULADORES: no se pueden desincronizar', () => {
    const c = M.compararProductos(200000, 3, perfil, { nivelSocio: 'oro', fechaDesembolso: '2026-08-02' });
    const q = M.simularCredito(200000, M.desglosarGarantia(perfil).base_cupo,
      { nivelSocio: 'oro', fechaDesembolso: '2026-08-02' });
    const r = M.simularPrestamoRespaldado(200000, 3, perfil,
      { nivelSocio: 'oro', fechaDesembolso: '2026-08-02' });
    assert.equal(c.quincenal.costo, q.costo);
    assert.equal(c.quincenal.cupo_despues, q.cupo_despues);
    assert.equal(c.quincenal.fecha_corte, q.fecha_corte);
    assert.equal(c.respaldado.total_a_pagar, r.total_a_pagar);
    assert.equal(c.respaldado.ultima_fecha, r.ultima_fecha);
  });

  test('el quincenal SIEMPRE hace crecer más, por caro que parezca', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const c = M.compararProductos(300000, n, perfil, { nivelSocio: 'platino' });
      assert.equal(c.diferencias.cual_hace_crecer_mas, 'quincenal', n + ' meses');
      assert.equal(c.diferencias.cual_es_mas_barato, 'respaldado', n + ' meses');
    }
  });

  test('si no le alcanza la garantía ganada, igual muestra los dos lados', () => {
    const c = M.compararProductos(900000, 6, perfil, { nivelSocio: 'platino' });
    assert.equal(c.respaldado.dentro_del_respaldo, false);
    assert.ok(c.respaldado.costo_total > 0, 'no se esconde el producto');
    // 5-ago-2026: con el cupo uno a uno, 900.000 tampoco entran en el quincenal
    // —el perfil tiene 424.000 de garantía— y los dos lados se muestran igual.
    assert.equal(c.quincenal.dentro_del_cupo, false);
    assert.ok(c.quincenal.costo > 0);
  });
});

describe('códigos de invitación', () => {

  test('200 códigos seguidos: todos con el formato y todos válidos', () => {
    for (let i = 0; i < 200; i++) {
      const c = M.generarCodigoInvitacion();
      assert.match(c, /^TG-[0-9A-Z]{4}-[0-9A-Z]{4}$/, c);
      assert.equal(M.codigoInvitacionValido(c), true, c);
      assert.equal(/[ILOU]/.test(c.slice(3)), false, c + ' trae un confusable');
    }
  });

  test('acepta una fuente de azar propia (el Panel le pasa la de crypto)', () => {
    let n = 0;
    const azar = () => ((n++ * 7) % 32) / 32;
    const a = M.generarCodigoInvitacion(azar);
    n = 0;
    assert.equal(M.generarCodigoInvitacion(azar), a, 'misma semilla, mismo código');
    assert.equal(M.codigoInvitacionValido(a), true);
  });

  test('EL DÍGITO DE CONTROL ATAJA EL CÓDIGO MAL DICTADO', () => {
    assert.equal(M.codigoInvitacionValido('TG-ABCD-EFG8'), true);
    assert.equal(M.codigoInvitacionValido('TG-ABCD-EFG1'), false, 'control cambiado');
    assert.equal(M.codigoInvitacionValido('TG-ABDC-EFG8'), false, 'dos letras al revés');
    assert.equal(M.codigoInvitacionValido('TG-ABCD-EF8'), false, 'le falta una');
  });

  test('perdona guiones, espacios, minúsculas y el prefijo escrito o no', () => {
    const esperado = 'TG-ABCD-EFGH';
    ['tg abcd efgh', 'TGABCDEFGH', 'tg-abcd-efgh', 'ABCDEFGH', '  abcd efgh  ']
      .forEach(t => assert.equal(M.normalizarCodigoInvitacion(t), esperado, t));
  });

  test('mapea los confusables que la gente igual va a teclear', () => {
    assert.equal(M.normalizarCodigoInvitacion('TG-ABCI-LOUD'), 'TG-ABC1-10VD');
    assert.equal(M.normalizarCodigoInvitacion('ABC1EFGH'), 'TG-ABC1-EFGH');
    assert.equal(M.normalizarCodigoInvitacion('ABCIEFGH'), 'TG-ABC1-EFGH', 'la I entra como 1');
    assert.equal(M.normalizarCodigoInvitacion('ABCOEFGH'), 'TG-ABC0-EFGH', 'la O entra como 0');
    assert.equal(M.normalizarCodigoInvitacion('ABCUEFGH'), 'TG-ABCV-EFGH', 'la U entra como V');
  });

  test('lo que no llega a 8 caracteres es null, no un código inventado', () => {
    assert.equal(M.normalizarCodigoInvitacion('hola'), null);
    assert.equal(M.normalizarCodigoInvitacion(''), null);
    assert.equal(M.normalizarCodigoInvitacion('TG-ABC'), null);
    assert.equal(M.normalizarCodigoInvitacion(null), null);
    assert.equal(M.normalizarCodigoInvitacion(12345678), null);
    assert.equal(M.codigoInvitacionValido('hola'), false);
    assert.equal(M.codigoInvitacionValido(undefined), false);
  });
});

/* ==========================================================================
 * Los dos ejemplos con los que Joan explicó el producto (2-ago-2026)
 * ======================================================================== */

describe('las cuentas de Joan, con el motor de verdad', () => {

  /* 23-sep-2026 (decisión de Joan): se llamaba "DEJAN 75.000". El reparto del
     costo pasó de 75/10/15 a 80/20/0: el 80% es garantía del socio y el 20% es
     de la empresa. El cupón de 100.000 se sigue regalando pero YA NO SE
     AMORTIZA (sale del 20% de la empresa), así que amortiza_cupon es 0. */
  test('CINCO CRÉDITOS DE 100.000 DEJAN 80.000 DE GARANTÍA GANADA', () => {
    let ganada = 0, costos = 0;
    for (let i = 0; i < 5; i++) {
      const costo = M.calcularCosto(100000);
      assert.equal(costo, 20000);
      costos += costo;
      ganada += M.acumularGarantia(costo, true);
    }
    assert.equal(costos, 100000, 'pagó 100.000 en costos');
    assert.equal(ganada, 80000, 'el 80% se le volvió garantía');

    // El otro 20% es de la empresa, entero: ya no hay tajada para el cupón.
    const reparto = M.repartirCosto(costos);
    assert.equal(reparto.garantia_socio, 80000);
    assert.equal(reparto.amortiza_cupon, 0, 'el cupón ya no se amortiza (23-sep-2026)');
    assert.equal(reparto.operativo, 20000);
    assert.equal(reparto.garantia_socio + reparto.amortiza_cupon + reparto.operativo, costos);

    // Y con esos 80.000 puede pedir un respaldado de hasta 80.000.
    const e = { datos: datosCompletos(), acumulada: ganada };
    assert.equal(M.maximoRespaldado(e), 80000);
    const s = M.simularPrestamoRespaldado(80000, 6, e);
    assert.equal(s.dentro_del_respaldo, true);
    assert.equal(s.costo_total, 5693);
  });

  /* 23-sep-2026 (decisión de Joan): se llamaba "dan 370.000 y cupo 370.000".
     Con el 80% del costo los mismos 10 créditos dejan 288.000 de ganada (antes
     270.000) y 388.000 con el cupón. */
  test('LA CUENTA DEMO: 10 créditos pagados en fecha dan 388.000 y cupo 388.000', () => {
    const montos = [100000, 100000, 100000, 100000, 200000, 200000, 200000, 200000, 300000, 300000];
    let capital = 0, costos = 0, ganada = 0;
    montos.forEach(m => {
      const costo = M.calcularCosto(m);
      capital += m; costos += costo;
      ganada += M.acumularGarantia(costo, true);
    });
    assert.equal(capital, 1800000);
    assert.equal(costos, 360000);
    assert.equal(ganada, 288000, 'el 80% de 360.000');
    // Acreditar crédito por crédito da lo mismo que acreditar el total de una.
    assert.equal(ganada, M.acumularGarantia(costos, true), 'sin arrastre de redondeo');

    /* 2-sep-2026: el nivel sale de la garantía; con 388.000 el tramo es
       aluminio. 23-sep-2026: ACÁ DECÍA que al factor tardío la misma historia
       habría dejado 135.000 (hierro). Joan retiró el bono por puntualidad en la
       garantía: pagando tarde, el costo pactado acredita lo mismo (la mora va
       entera a la empresa), así que el mismo historial tarde deja la misma
       garantía y el mismo tramo. */
    assert.equal(M.acumularGarantia(costos, false), ganada, 'tarde acredita lo mismo');
    const nivel = M.nivelPorGarantia(M.CUPON_KYC_MAXIMO + ganada);
    assert.equal(nivel, 'aluminio');

    const e = { datos: datosCompletos(), acumulada: ganada };
    const c = M.cupoQuincenal(e, nivel);
    assert.equal(c.prestada, 100000, 'el cupón de datos');
    assert.equal(c.ganada, 288000);
    assert.equal(c.total, 388000);
    // 5-ago-2026: platino ya no multiplica. El cupo es la garantía —que es
    // exactamente lo que él respalda—.
    assert.equal(c.cupo, 388000);
    assert.equal(c.respaldo_disponible, 288000);

    // Y la comparación que se le muestra en la calculadora.
    const cmp = M.compararProductos(288000, 6, e, { nivelSocio: nivel });
    assert.equal(cmp.quincenal.costo, 57600);
    assert.equal(cmp.respaldado.costo_total, 20494);
    assert.equal(cmp.respaldado.total_a_pagar, 308494);
    // Lo que se le muestra en grande: los mismos 6 meses de los dos lados.
    assert.equal(cmp.quincenal.costo_en_el_plazo, 691200);
    assert.equal(cmp.diferencias.cual_es_mas_barato, 'respaldado');
    assert.equal(cmp.diferencias.veces_mas_garantia, 134.9);
  });
});

/* ==========================================================================
 * EL PUENTE — una sola verdad entre el Panel y la app del socio
 *
 * El Panel (crm.html) y la app (socio.html) muestran los mismos números del
 * mismo cliente por dos caminos distintos: el enlace de WhatsApp y el modo
 * Panel. Mientras cada uno tuvo su copia de las cuentas, los dos caminos se
 * separaron sin que nadie se enterara. Estas pruebas cierran las dos puertas:
 * que el puente calcule bien, y que el Panel no vuelva a escribir lo mismo.
 * ======================================================================== */

const fs = require('node:fs');
const path = require('node:path');
const P = require('../app/puente.js');
const SITIO = require('./sitio-publico.js');

function dbDePrueba() {
  const credito = (id, socioId, capital, fecha, fechaPagado) => ({
    id: id, numero: Number(id.slice(1)), socioId: socioId, capital: capital,
    costoPct: 20, fechaDesembolso: fecha, cicloActual: fecha,
    pagado: !!fechaPagado, fechaPagado: fechaPagado || null,
    cicloPago: fechaPagado ? fecha : null,
    gananciaPago: fechaPagado ? capital * 0.2 : 0,
    prorrogas: [], abonosCapital: [], comprobantes: []
  });
  const datos = datosCompletos();
  return {
    config: { negocio: 'Tu Garantía', whatsapp: '573001112233' },
    socios: [{
      id: 'a', numero: 1, nombre: 'Ana Perez', cedula: '1020304050',
      telefono: '3001112233', whatsappIgual: true, email: datos.correo,
      ciudad: datos.ciudad, direccion: datos.direccion, tipoVivienda: datos.vivienda,
      nequi: datos.pago, telefono2: datos.celular2, ubicacion: datos.ubicacion,
      referencia: { nombre: 'Luz', telefono: '3009998877' },
      cedulaFrenteFoto: 'x', cedulaReversoFoto: 'y', selfieFoto: 'z',
      ajusteGarantia: 0, nivelSocio: 'bronce'
    }],
    prestamos: [
      credito('c1', 'a', 100000, '2026-01-15', '2026-01-15'),
      credito('c2', 'a', 200000, '2026-02-15', '2026-02-15')
    ],
    respaldados: [], invitaciones: [],
    contadores: { cliente: 1, credito: 2, respaldado: 0 }
  };
}

describe('el puente — el Panel y la app no pueden dar dos números', () => {

  test('EL AJUSTE A MANO VIAJA DENTRO DE LA GARANTÍA GANADA DEL SOCIO', () => {
    // El bug: el Panel armaba el paquete con garantiaTotal(), que devuelve la
    // acumulada tal como entró. Con un ajuste de -50.000, el socio veía el
    // total ya descontado pero una "ganada" de 50.000 más, y con esa ganada
    // fantasma se le ofrecía un préstamo con garantía que no tenía respaldo.
    const db = dbDePrueba();
    db.socios[0].ajusteGarantia = -50000;
    const s = db.socios[0];

    const bruta = P.garantiaGanadaDe(db, s);
    assert.equal(bruta, 48000, 'el 75% de los 60.000 de costo');

    const m = P.migrarSocio(db, s);
    assert.equal(m.garantia.acumulada, 0, 'la ganada llega con el ajuste puesto, y no baja de cero');
    assert.equal(m.garantia.total, 98000, 'el ajuste se comió la ganada y siguió por el cupón');
    // Y lo que respalda un préstamo con garantía es esa ganada, no la bruta.
    assert.equal(M.maximoRespaldado(P.entradaGarantia(db, s)), 0);
  });

  test('LA GARANTÍA DE LA COMUNIDAD LLEVA EL FACTOR, NO EL COSTO PELADO', () => {
    // El bug: el Panel sumaba gananciaCobrada() a secas. Desde que
    // FACTOR_GARANTIA bajó a 0,90 eso dejó de ser garantía y pasó a ser el
    // costo cobrado: al socio se le anunciaba un 11% más de lo construido.
    const db = dbDePrueba();
    const foto = P.fotoComunidad(db);
    const costoPelado = db.prestamos.reduce((t, p) => t + P.gananciaCobrada(p), 0);
    assert.equal(costoPelado, 60000);
    assert.equal(foto.garantia_construida, 48000, 'el 75%, no los 60.000');
    assert.equal(foto.garantia_construida, P.garantiaGanadaDe(db, db.socios[0]));
  });

  test('los dos caminos dan el mismo número para el mismo cliente', () => {
    const db = dbDePrueba();
    db.socios[0].ajusteGarantia = 15000;
    db.respaldados.push({
      id: 'r1', numero: 1, socioId: 'a', capital: 60000, plazoMeses: 2, pagado: false,
      cuotas: [
        { n: 1, fecha: '2026-05-02', capital: 30000, costo: 3000, total: 33000, pagado: true, garantiaGenerada: 600 },
        { n: 2, fecha: '2026-06-02', capital: 30000, costo: 3000, total: 33000, pagado: false }
      ]
    });
    const s = db.socios[0];
    const entrada = P.entradaGarantia(db, s);   // el camino del Panel
    const m = P.migrarSocio(db, s);             // el camino del socio
    const d = M.desglosarGarantia(entrada);

    assert.equal(m.garantia.total, d.total);
    assert.equal(m.garantia.acumulada, d.ganada);
    assert.equal(m.garantia.comprometida, d.comprometida);
    assert.equal(m.garantia.cupon, d.cupon);
    assert.equal(m.garantia.referidos, d.referidos);
    // El detalle crédito por crédito suma la ganada bruta, sin arrastres.
    const detalle = m.creditos.reduce((t, c) => t + c.garantia, 0)
      + P.respaldadosDe(db, s).reduce((t, r) => t + P.garantiaGanadaRespaldado(r), 0);
    assert.equal(detalle, entrada.acumulada);
  });

  test('un socio nulo o un respaldo viejo no revientan el puente', () => {
    assert.deepEqual(P.respaldadosDe(dbDePrueba(), null), []);
    assert.doesNotThrow(() => P.migrarSocio(P.normalizar(null), { id: 'x', nombre: 'Sin nada' }));
  });
});

/* ==========================================================================
 * LA FECHA DE PAGO FALSA QUE DEJÓ EL PANEL VIEJO
 *
 * El Panel archivado del 17-jul estampaba `p.fechaPagado = isoLocal(new Date())`
 * dentro de su propio cargar(), y el primer guardar() lo persistió. Los créditos
 * viejos de Joan quedaron con pagado:true y una fechaPagado que es el día en que
 * él abrió el Panel, no el día en que el cliente pagó. El arreglo del 3-ago vivía
 * dentro de `if (p.pagado === undefined)` y encima preguntaba `if (!p.fechaPagado)`:
 * las dos puertas cerradas justo para esa población. Las 225 pruebas de entonces
 * pasaban porque ninguna la cubría. Estas cuatro sí.
 * ======================================================================== */

describe('la migración de fechas — la fecha falsa del Panel viejo (3-ago-2026)', () => {

  // El día que Joan abrió el Panel viejo y se le grabó a todo el mundo.
  const DIA_DEL_PANEL = '2026-07-17';
  const CORTE = '2026-05-15';

  // Tal cual quedó un crédito del Panel VIEJO: esquema con `abonos` y `total`,
  // pagado:true ya escrito, y la fechaPagado falsa encima.
  const viejo = (fechaAbono, fechaPagado) => ({
    id: 'v1', numero: 1, socioId: 'a', capital: 200000, costoPct: 20,
    total: 240000, fechaDesembolso: '2026-05-01', cicloActual: CORTE,
    cicloPago: CORTE, pagado: true, fechaPagado: fechaPagado, gananciaPago: 40000,
    abonos: [{ fecha: '2026-05-05', monto: 100000 }, { fecha: fechaAbono, monto: 140000 }],
    prorrogas: [], abonosCapital: [], comprobantes: []
  });

  // Uno del Panel de HOY: nunca trae `abonos` (crea `abonosCapital`), y su
  // fechaPagado la escribió pagarTotal() el día real del pago.
  const nuevo = (fechaPagado) => ({
    id: 'n1', numero: 2, socioId: 'a', capital: 200000, costoPct: 20,
    fechaDesembolso: '2026-05-01', cicloActual: CORTE, cicloPago: CORTE,
    pagado: true, fechaPagado: fechaPagado, gananciaPago: 40000,
    prorrogas: [], abonosCapital: [], comprobantes: []
  });

  const normalizado = p => P.normalizar({ socios: [], prestamos: [p] }).prestamos[0];

  test('VIEJO PAGADO EN FECHA — recupera el factor completo, que es lo que se ganó', () => {
    // Pagó el mismo día del corte; la fecha falsa dice dos meses después.
    const p = normalizado(viejo(CORTE, DIA_DEL_PANEL));
    assert.equal(p.fechaPagado, CORTE, 'la fecha del último abono, no la del Panel');
    assert.equal(P.esPuntual(p), true);
    assert.equal(P.garantiaGanadaCredito(p), 32000, 'el 75% de los 40.000 de costo');
    // El número exacto del defecto: acreditaba la mitad.
    assert.notEqual(P.garantiaGanadaCredito(p), 15000);
  });

  test('VIEJO PAGADO TARDE DE VERDAD — sigue dando la mitad, no se le regala nada', () => {
    // Pagó cinco días después del corte. La fecha falsa también hay que
    // corregirla, pero al corregirla SIGUE siendo posterior al corte.
    const p = normalizado(viejo('2026-05-20', DIA_DEL_PANEL));
    assert.equal(p.fechaPagado, '2026-05-20', 'la fecha real del pago, no la del Panel');
    assert.equal(P.esPuntual(p), false, 'el 20-may sigue siendo después del 15-may');
    assert.equal(P.garantiaGanadaCredito(p), 32000, 'el 37,5%: pagó tarde y eso no cambió');
  });

  test('NUEVO PAGADO EN FECHA — la fecha buena no se toca', () => {
    const p = normalizado(nuevo(CORTE));
    assert.equal(p.fechaPagado, CORTE);
    assert.equal(P.esPuntual(p), true);
    assert.equal(P.garantiaGanadaCredito(p), 32000);
  });

  test('NUEVO PAGADO TARDE — tampoco se toca, y sigue siendo tarde', () => {
    const p = normalizado(nuevo('2026-05-20'));
    assert.equal(p.fechaPagado, '2026-05-20');
    assert.equal(P.esPuntual(p), false);
    assert.equal(P.garantiaGanadaCredito(p), 32000);
  });

  test('el criterio: no se pudo pagar DESPUÉS del abono que lo cerró', () => {
    // Es la única regla, y se puede leer suelta.
    assert.equal(P.fechaPagadoCorregida(viejo(CORTE, DIA_DEL_PANEL)), CORTE);
    assert.equal(P.fechaPagadoCorregida(viejo(CORTE, CORTE)), CORTE, 'ya era buena');
    assert.equal(P.fechaPagadoCorregida(nuevo(DIA_DEL_PANEL)), DIA_DEL_PANEL,
      'sin abonos no hay con qué comparar: se respeta la que trae');
  });

  test('un crédito pagado sin ningún abono no se inventa una fecha', () => {
    // Sin evidencia no se deduce nada: deducirle el corte lo haría puntual de
    // oficio, y eso sería inventar garantía en vez de rescatarla.
    const sinAbonos = nuevo('2026-06-30');
    sinAbonos.abonos = [];
    assert.equal(P.fechaPagadoCorregida(sinAbonos), '2026-06-30');
    assert.equal(P.esPuntual(normalizado(sinAbonos)), false);
  });

  test('el que no trae fechaPagado sigue deduciéndola (el arreglo original)', () => {
    const p = viejo(CORTE, null);
    delete p.pagado;              // como llega de un respaldo viejo de verdad
    delete p.fechaPagado;
    assert.equal(normalizado(p).fechaPagado, CORTE);
  });

  test('el socio ve la fecha corregida, no la del día que Joan abrió el Panel', () => {
    const db = P.normalizar({
      socios: [{ id: 'a', numero: 1, nombre: 'Ana', cedula: '1020304050', telefono: '3001112233' }],
      prestamos: [viejo(CORTE, DIA_DEL_PANEL)]
    });
    const m = P.migrarSocio(db, db.socios[0]);
    assert.equal(m.creditos[0].fecha_pagado, CORTE);
    assert.equal(m.creditos[0].garantia, 32000);
    assert.equal(m.garantia.pagados_a_tiempo, 1, 'y le cuenta para el nivel');
  });
});

/* ==========================================================================
 * LA CORRECCIÓN DE FECHAS NO PUEDE INVENTAR GARANTÍA — 3-ago-2026
 *
 * La segunda pasada del arreglo de arriba sacó la corrección del
 * `if (p.pagado === undefined)` y la dejó corriendo como REGLA PERMANENTE: en
 * cada carga del Panel, sobre cada crédito pagado. El criterio ("un crédito no
 * se pudo pagar después del abono que LO CERRÓ") supone que el último abono
 * cerró el crédito, y en el esquema viejo `abonos` guarda también PARCIALES.
 *
 * Medido, y es el caso que se coló: crédito de 200.000 al 20%, corte 15-may,
 * UN abono parcial de 100.000 el 15-may que no cerró nada. Joan lo cobra hoy,
 * con 80 días de mora: 40.000 de costo + 160.000 de recargo, 90.000 de
 * garantía. Cierra el Panel, lo vuelve a abrir, y la fecha se reescribía al
 * 15-may: el crédito pasaba a PUNTUAL y la garantía saltaba a 180.000, el
 * doble, por un historial que no existe. Y estable: en la tercera carga ya no
 * se movía, así que ni Joan ni el socio tenían cómo notarlo.
 *
 * El arreglo son dos cosas: el criterio solo se aplica si los abonos SUMAN el
 * total (única forma de saber que el último cerró el crédito), y es una
 * MIGRACIÓN —una vez por crédito, con constancia— y no una regla.
 * ======================================================================== */

describe('la migración de fechas corre UNA vez y no inventa garantía', () => {

  const CORTE = '2026-05-15';
  const DIA_DEL_PANEL = '2026-07-17';
  const HOY = '2026-08-03';           // el día que Joan lo cobró, 80 días tarde

  // Crédito VIEJO (esquema con `abonos` y `total`) con UN abono PARCIAL que no
  // cerró nada, cobrado por el Panel de HOY: pagarTotal() le dejó la fecha real
  // que tecleó Joan y la huella `cobroRegistrado`.
  const parcialCobradoHoy = () => ({
    id: 'v1', numero: 1, socioId: 'a', capital: 200000, costoPct: 20,
    total: 240000, fechaDesembolso: '2026-05-01', cicloActual: CORTE,
    cicloPago: CORTE, pagado: true, fechaPagado: HOY, cobroRegistrado: true,
    gananciaPago: 200000, recargoMora: 160000,      // 40.000 de costo + 160.000
    abonos: [{ fecha: CORTE, monto: 100000 }],      // PARCIAL: 100.000 de 240.000
    prorrogas: [], abonosCapital: [], comprobantes: []
  });

  const normalizado = p => P.normalizar({ socios: [], prestamos: [p] }).prestamos[0];

  /* 26-sep-2026 — este cobro es del 3-ago: su mora de 160.000 se pagó ANTES del
     27-sep y conserva el 0,375 que ya dejaba (60.000), además de los 32.000 del
     80% del costo. Es garantía que el socio ya tenía, y la regla nueva no la
     toca (decisión de Joan; MotorReglas.FECHA_MORA_SIN_GARANTIA). Lo que este
     bloque vigila no cambió: que la fecha no se reescriba, y que nunca se
     acredite el factor COMPLETO sobre costo+mora (160.000). */
  const GARANTIA_DEL_COBRO = 32000 + M.garantiaDeMoraPagada(160000, HOY);

  test('la garantía de este cobro: 32.000 del costo y 60.000 de su mora de agosto', () => {
    assert.equal(GARANTIA_DEL_COBRO, 92000);
    // El mismo cobro hecho desde el 27-sep solo dejaría el costo.
    assert.equal(32000 + M.garantiaDeMoraPagada(160000, '2026-09-27'), 32000);
  });

  test('EL NÚMERO DEL DEFECTO: 32.000 de garantía, nunca 160.000', () => {
    /* 23-sep-2026 — las cifras cambiaron por decisión de Joan: 80% en fecha y
       tarde, y la mora NO genera garantía. Antes: 75.000 (el 37,5% de costo+
       mora) contra los 150.000 de la regresión. Hoy lo que le corresponde es el
       80% de los 40.000 de costo PACTADO; los 160.000 de mora van enteros a la
       empresa. El defecto que esta prueba vigila sigue siendo el mismo —
       acreditar el factor completo sobre costo+MORA— y hoy vale 160.000. */
    const liq = M.liquidarCredito(
      { capital: 200000, costo: 40000, fecha_corte: CORTE }, HOY);
    assert.equal(liq.dias_mora, 80);
    assert.equal(liq.recargo_mora, 160000, '1% diario sobre los 200.000');
    assert.equal(liq.costo_total_pagado, 200000);
    assert.equal(liq.garantia_generada, GARANTIA_DEL_COBRO,
      'el 80% de los 40.000 de costo, y la mora con el 0,375 de antes del 27-sep');

    const p = parcialCobradoHoy();
    assert.equal(P.esPuntual(p), false);
    assert.equal(P.garantiaGanadaCredito(p), GARANTIA_DEL_COBRO);
    assert.notEqual(P.garantiaGanadaCredito(p), 160000,
      'el 80% sobre costo+mora (200.000) es lo que no puede acreditarse nunca');
  });

  test('VOLVER A ABRIR EL PANEL NO LE MUEVE LA FECHA NI LA GARANTÍA', () => {
    // La segunda carga es donde se corrompía: acá tiene que quedar igual.
    /* 23-sep-2026: 75.000 → 32.000 (80% del costo pactado; la mora no genera
       garantía, decisión de Joan). Desde que en fecha y tarde acreditan lo
       mismo, la fecha corrupta ya no se ve en la garantía sino en esPuntual:
       por eso esa comprobación es la que manda acá. */
    let p = normalizado(parcialCobradoHoy());
    assert.equal(p.fechaPagado, HOY, 'la fecha que tecleó Joan al cobrar');
    assert.equal(P.esPuntual(p), false);
    assert.equal(P.garantiaGanadaCredito(p), GARANTIA_DEL_COBRO);
    // Y la tercera, y la cuarta: no hay deriva.
    for (let i = 0; i < 3; i++) p = normalizado(parcialCobradoHoy());
    assert.equal(p.fechaPagado, HOY);
    assert.equal(P.esPuntual(p), false, 'la migración no lo vuelve puntual de oficio');
    assert.equal(P.garantiaGanadaCredito(p), GARANTIA_DEL_COBRO);
  });

  test('el cobro de este sistema NO se toca, tenga los abonos que tenga', () => {
    const p = parcialCobradoHoy();
    assert.equal(P.migrarFechaPagado(p), false, 'ni se lo mira: trae cobroRegistrado');
    assert.equal(p.fechaPagado, HOY);
    assert.equal(p.fechaPagadoMigrada, undefined, 'no hace falta marcarlo');
    // Ni siquiera cuando los abonos SÍ cierran el crédito: la fecha de un cobro
    // real gana siempre, porque es la que tecleó Joan.
    const cerrado = parcialCobradoHoy();
    cerrado.abonos = [{ fecha: CORTE, monto: 240000 }];
    assert.equal(P.migrarFechaPagado(cerrado), false);
    assert.equal(cerrado.fechaPagado, HOY);
  });

  test('abonos que no cierran el crédito no son evidencia de nada', () => {
    // El mismo crédito SIN la huella del cobro (así quedó lo que Joan cobró con
    // el Panel de ayer). Como los abonos no suman el total, la fecha se respeta:
    // deducirla sería inventar puntualidad.
    const p = parcialCobradoHoy();
    delete p.cobroRegistrado;
    assert.equal(P.abonosCierranElCredito(p), false, '100.000 de 240.000');
    assert.equal(P.fechaPagadoCorregida(p), HOY);
    assert.equal(P.migrarFechaPagado(p), true, 'pasa por la migración…');
    assert.equal(p.fechaPagado, HOY, '…y no le cambia nada');
    assert.equal(P.garantiaGanadaCredito(p), GARANTIA_DEL_COBRO);
  });

  test('varios abonos parciales que tampoco cierran: lo mismo', () => {
    const p = parcialCobradoHoy();
    delete p.cobroRegistrado;
    p.abonos = [{ fecha: '2026-05-05', monto: 60000 },
                { fecha: CORTE, monto: 40000 }];
    assert.equal(P.abonosCierranElCredito(p), false, '100.000 de 240.000, en dos');
    assert.equal(P.fechaPagadoCorregida(p), HOY);
  });

  test('y los abonos que SÍ suman el total siguen rescatando al cliente viejo', () => {
    // Esta es la población que el arreglo vino a salvar y no se puede perder.
    const p = {
      id: 'v2', numero: 2, socioId: 'a', capital: 200000, costoPct: 20,
      total: 240000, fechaDesembolso: '2026-05-01', cicloActual: CORTE,
      cicloPago: CORTE, pagado: true, fechaPagado: DIA_DEL_PANEL,
      gananciaPago: 40000,
      abonos: [{ fecha: '2026-05-05', monto: 100000 },
               { fecha: CORTE, monto: 140000 }],   // 240.000: cierran
      prorrogas: [], abonosCapital: [], comprobantes: []
    };
    assert.equal(P.abonosCierranElCredito(p), true);
    assert.equal(P.migrarFechaPagado(p), true);
    assert.equal(p.fechaPagado, CORTE, 'la fecha del abono que lo cerró');
    assert.equal(P.esPuntual(p), true);
    assert.equal(P.garantiaGanadaCredito(p), 32000, 'el 80% que se ganó');
  });

  test('LA MIGRACIÓN CORRE UNA SOLA VEZ Y DEJA CONSTANCIA', () => {
    const p = {
      id: 'v3', numero: 3, socioId: 'a', capital: 200000, costoPct: 20,
      total: 240000, fechaDesembolso: '2026-05-01', cicloActual: CORTE,
      cicloPago: CORTE, pagado: true, fechaPagado: DIA_DEL_PANEL,
      gananciaPago: 40000,
      abonos: [{ fecha: CORTE, monto: 240000 }],
      prorrogas: [], abonosCapital: [], comprobantes: []
    };
    assert.equal(P.migrarFechaPagado(p), true, 'la primera vez sí');
    assert.match(String(p.fechaPagadoMigrada), /^\d{4}-\d{2}-\d{2}$/,
      'la constancia es el día en que corrió');
    assert.equal(P.migrarFechaPagado(p), false, 'la segunda ya no');

    // Y con la marca puesta, aunque después se le escriba otra fecha —un cobro
    // corregido a mano, un import— la migración no se la vuelve a pisar.
    p.fechaPagado = '2026-06-30';
    assert.equal(P.migrarFechaPagado(p), false);
    assert.equal(p.fechaPagado, '2026-06-30');
    assert.equal(P.fechaPagadoCorregida(p), '2026-06-30');
  });

  test('un crédito abierto ni entra a la migración', () => {
    const p = parcialCobradoHoy();
    p.pagado = false;
    assert.equal(P.migrarFechaPagado(p), false);
  });

  test('el socio ve lo mismo que Joan, en las dos pantallas', () => {
    /* 23-sep-2026: 75.000 → 32.000 por decisión de Joan (80% del costo pactado;
       los 160.000 de mora no generan garantía). Lo que se protege no cambió: el
       mismo número en el detalle del crédito y en la garantía del socio. */
    const db = P.normalizar({
      socios: [{ id: 'a', numero: 1, nombre: 'Ana', cedula: '1020304050', telefono: '3001112233' }],
      prestamos: [parcialCobradoHoy()]
    });
    const s = db.socios[0];
    const m = P.migrarSocio(db, s);
    assert.equal(m.creditos[0].fecha_pagado, HOY);
    assert.equal(m.creditos[0].garantia, GARANTIA_DEL_COBRO);
    assert.equal(P.garantiaGanadaDe(db, s), GARANTIA_DEL_COBRO);
    assert.equal(m.garantia.pagados_a_tiempo, 0,
      'no se le regala un pago puntual que no existió: era lo que le subía el nivel');
  });
});

/* ==========================================================================
 * LAS PRÓRROGAS YA COBRADAS NO SE DEGRADAN HACIA ATRÁS
 *
 * garantiaGanadaDe aplicaba esPuntual(p) —que solo mira el pago FINAL— a todo
 * gananciaCobrada(p), que incluye los costos de las prórrogas ya pagadas. Una
 * prórroga pagada puntualmente hace meses caía del 90% al 45% el día que el
 * crédito terminaba pagándose tarde. El motor dice lo contrario: aplicarProrroga
 * acredita con acumularGarantia(costo, true), siempre, y la decisión D6 lo dice
 * explícito.
 * ======================================================================== */

describe('las prórrogas ya cobradas conservan su factor siempre (3-ago-2026)', () => {

  const CORTE = '2026-05-15';
  const conProrroga = (fechaPagado, pagado) => ({
    id: 'p1', numero: 1, socioId: 'a', capital: 200000, costoPct: 20,
    fechaDesembolso: '2026-04-01', cicloActual: CORTE,
    cicloPago: pagado === false ? null : CORTE,
    pagado: pagado !== false, fechaPagado: fechaPagado,
    gananciaPago: pagado === false ? 0 : 40000,
    prorrogas: [{ fecha: '2026-04-30', monto: 40000 }],
    abonosCapital: [], comprobantes: []
  });

  test('EL PAGO FINAL TARDE NO LE BAJA EL FACTOR A LA PRÓRROGA YA PAGADA', () => {
    const p = conProrroga('2026-05-20');
    assert.equal(P.esPuntual(p), false, 'el final sí se pagó tarde');
    // Prórroga 40.000 al 75% = 30.000 · costo final 40.000 al 37,5% = 15.000.
    assert.equal(P.garantiaGanadaCredito(p), 64000);
    // El defecto: 80.000 enteros a la mitad = 30.000. Le comía 15.000 ya ganados.
    assert.notEqual(P.garantiaGanadaCredito(p), 30000);
  });

  test('y la prórroga acredita lo mismo que le acreditó el motor el día que se pagó', () => {
    assert.equal(M.aplicarProrroga({
      capital: 200000, fecha_corte: CORTE, estado: 'en_corte',
      prorrogas_usadas: 0, nivel_socio: 'bronce', id: 'p1'
    }, { fecha: '2026-04-30' }).garantia_generada, M.acumularGarantia(40000, true));
    /* Lo que el motor acreditó el día de la prórroga, y lo mismo dos meses
       después: no se mueve. 23-sep-2026: decía 45.000 - 15.000 (75% y 37,5%);
       con el 80% pague cuando pague es 64.000 - 32.000 = 32.000. Se deriva de
       acumularGarantia para que lo que se pruebe sea la regla, no la cifra. */
    assert.equal(P.garantiaGanadaCredito(conProrroga('2026-05-20')) -
                 M.acumularGarantia(40000, false), M.acumularGarantia(40000, true));
  });

  test('todo puntual: prórroga y costo final, los dos al factor completo', () => {
    assert.equal(P.garantiaGanadaCredito(conProrroga(CORTE)), 64000);
  });

  test('la prórroga ya suma aunque el crédito siga abierto', () => {
    const abierto = conProrroga(null, false);
    assert.equal(abierto.pagado, false);
    assert.equal(P.garantiaGanadaCredito(abierto), 32000, 'solo la prórroga, al 75%');
  });

  test('la garantía del socio y el detalle crédito por crédito no se separan', () => {
    const db = P.normalizar({
      socios: [{ id: 'a', numero: 1, nombre: 'Ana', cedula: '1020304050', telefono: '3001112233' }],
      prestamos: [conProrroga('2026-05-20')]
    });
    const s = db.socios[0];
    /* 23-sep-2026: 32.000 de la prórroga + 32.000 del costo final pagado tarde
       (el 80% de 40.000 cada uno; decía 45.000 con el 75%/37,5%). */
    assert.equal(P.garantiaGanadaDe(db, s), 64000);
    assert.equal(P.migrarSocio(db, s).creditos[0].garantia, 64000);
    assert.equal(P.fotoComunidad(db).garantia_construida, 64000);
  });

  test('sin prórrogas nada cambia: el crédito de siempre sigue dando lo mismo', () => {
    const db = dbDePrueba();
    assert.equal(P.garantiaGanadaDe(db, db.socios[0]), 48000);
  });
});

describe('el Panel usa el puente, no una copia suya', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');

  test('crm.html carga ../app/puente.js', () => {
    /* 23-oct-2026 — con la versión en la dirección (ver sw.js, v139). */
    assert.match(CRM, /<script src="\.\.\/app\/puente\.js\?v=\d+"><\/script>/,
      'sin esa línea el Panel se queda con su propia copia de las cuentas');
  });

  test('NINGUNA CUENTA DEL PUENTE SE VUELVE A ESCRIBIR EN crm.html', () => {
    // El defecto original: crm.html tenía su propio migrarSocio, datosKycDe,
    // referidosDe, fotoComunidad y esPuntual. Si alguien vuelve a escribir el
    // cuerpo de una de estas en el Panel, esta prueba lo caza el mismo día.
    const compartidas = [
      'codCliente', 'codCredito', 'codRespaldado', 'capitalActual', 'K',
      'gananciaCobrada', 'capitalRecuperadoDe', 'esPuntual', 'respaldadosDe',
      'saldoCapitalRespaldado', 'garantiaGanadaRespaldado', 'comprometidaDe',
      'garantiaGanadaDe', 'datosKycDe', 'referidosDe', 'fotoComunidad', 'migrarSocio'
    ];
    compartidas.forEach(nombre => {
      // cuerpoEnCRM exige además que la declaración sea ÚNICA: ver el porqué en
      // el bloque grande de abajo (la copia nueva se pega al final y gana).
      assert.match(cuerpoEnCRM(nombre), /PUENTE\./,
        nombre + ' volvió a escribirse dentro de crm.html — ahí nacen las dos verdades');
    });

    /* Y la alarma general, para los nombres que no están en ninguna lista: en
       crm.html NINGUNA función se declara dos veces. Un archivo de 3.000 líneas
       con dos `function capitalActual(` no tiene una copia de más: tiene una
       que corre y otra que engaña al que la lee. */
    const re = /(^|[^\w.$])function\s+([A-Za-z_$][\w$]*)\s*\(/g;
    const cuantas = {}; let m;
    while ((m = re.exec(CRM)) !== null) cuantas[m[2]] = (cuantas[m[2]] || 0) + 1;
    const repetidas = Object.keys(cuantas).filter(n => cuantas[n] > 1);
    assert.deepEqual(repetidas, [],
      'crm.html declara dos veces: ' + repetidas.join(', ') + '. Por hoisting corre '
      + 'la ÚLTIMA, así que la de arriba —la que se lee y la que revisan las '
      + 'pruebas— no es la que usa el Panel');
  });

  test('la llave del localStorage también sale del puente', () => {
    assert.equal(P.LLAVE_PANEL, 'joan_socios_v1');
    assert.match(CRM, /const KEY\s*=\s*PUENTE\.LLAVE_PANEL;/,
      'si el Panel y la app apuntan a llaves distintas, la app no ve nada');
  });

  /* ========================================================================
   * 5-ago-2026 — LAS DOCE CUENTAS HISTÓRICAS, Y NINGUNA SE VUELVE A ESCRIBIR
   *
   * La prueba de acá arriba caza las copias por NOMBRE: mira solo la primera
   * línea de la declaración y exige que diga `PUENTE.`. Eso alcanzaba mientras
   * las copias se llamaban igual que la función del puente. Estas doce no: se
   * llaman `diasMora`, `estadoPrestamo`, `tramoDe`, `eventosDia`… y cada una
   * escribía a mano una cuenta que el puente ya sabía hacer —restar
   * `hoy - p.cicloActual`, comparar cortes, partir el monto de una prórroga.
   *
   * `p.cicloActual` es EL PRESENTE. Una prórroga lo corre al futuro y un plan de
   * pagos lo pone en la primera cuota, así que TODA pregunta sobre el pasado
   * contestada con él contesta distinto que el puente. Y dos de las doce salían
   * por WhatsApp al celular del cliente (ver el bloque siguiente).
   *
   * Por eso acá se lee el cuerpo COMPLETO (llaves balanceadas) y se piden dos
   * cosas: que la respuesta la PIDA al puente, y que la cuenta vieja no esté.
   *
   * 5-ago-2026 (noche) — Y LA PRUEBA MIRABA LA PRIMERA; LA QUE CORRE ES LA
   * ÚLTIMA. Esta alarma no sonaba. Comprobado: se pegaron al final de crm.html
   * tres declaraciones nuevas de `estadoPrestamo`, `diasMora` y `tramoDe`, con
   * la cuenta vieja escrita a mano, y las 404 pruebas pasaron en verde mientras
   * el navegador, por hoisting, corría ESAS. La causa es de una línea:
   * `search()` devuelve la PRIMERA coincidencia y JavaScript se queda con la
   * ÚLTIMA declaración del mismo nombre. La copia no hacía falta esconderla:
   * bastaba con pegarla más abajo.
   *
   * Por eso ahora se buscan TODAS las declaraciones del nombre y dos ya es el
   * defecto —aunque las dos digan `PUENTE.`—: en un archivo así, la de arriba
   * es la que se lee y la de abajo la que cobra.
   * ====================================================================== */
  function declaracionesEnCRM(nombre) {
    // El prefijo evita que `obj.function` o un nombre más largo cuenten como
    // declaración; el escaneo es global, de la primera línea a la última.
    const re = new RegExp(String.raw`(^|[^\w.$])function\s+${nombre}\s*\(`, 'g');
    const cuerpos = []; let m;
    while ((m = re.exec(CRM)) !== null) {
      const i = m.index + m[1].length;
      let n = 0;
      for (let k = CRM.indexOf('{', i); k < CRM.length; k++) {
        if (CRM[k] === '{') n++;
        else if (CRM[k] === '}' && --n === 0) { cuerpos.push(CRM.slice(i, k + 1)); break; }
      }
      re.lastIndex = i + 1;
    }
    return cuerpos;
  }
  function cuerpoEnCRM(nombre) {
    const todas = declaracionesEnCRM(nombre);
    assert.ok(todas.length > 0, 'crm.html ya no declara ' + nombre + ': revisá quién lo usa');
    assert.equal(todas.length, 1,
      'crm.html declara ' + nombre + ' ' + todas.length + ' veces. Por hoisting corre '
      + 'la ÚLTIMA: la copia nueva se pega al final del archivo y gana sin tocar '
      + 'una sola línea de la buena');
    return todas[0];
  }

  /* Las doce, con la puerta del puente que tiene que usar cada una y la cuenta
     vieja que no puede volver a aparecer. */
  const LAS_DOCE = [
    // ¿Está vencido? La declara el puente, que recorre la línea de tiempo.
    { f: 'estadoPrestamo', pide: ['PUENTE.estabaVencido', 'PUENTE.corteDelCredito'],
      prohibido: [/86400000/, /v\s*<\s*h/] },
    // Cuántos días de atraso: los del paquete que también cobra la pantalla.
    { f: 'diasMora', pide: ['PUENTE.liquidarCiclo'], prohibido: [/86400000/] },
    // Cuántos faltan: contra el corte que el PUENTE dice que rige.
    { f: 'diasPara', pide: ['PUENTE.corteDelCredito'], prohibido: [] },
    // El tramo del §9, con los días de atraso del puente y no una segunda resta.
    { f: 'tramoDe', pide: ['PUENTE.liquidarCiclo'], prohibido: [/86400000/] },
    // El crédito en idioma del motor: el corte y el §4-bis salen del puente.
    { f: 'creditoMotor', pide: ['PUENTE.corteDelCredito', 'PUENTE.liquidarCiclo',
                                'estuvo_en_mora'], prohibido: [] },
    // A qué corte pasa una prórroga: desde el corte que rige, no desde el campo.
    { f: 'nuevoCicloProrroga', pide: ['PUENTE.corteDelCredito'], prohibido: [] },
    // La garantía de una prórroga, CON el crédito (§4-bis).
    { f: 'garantiaDeProrroga', pide: ['PUENTE.garantiaGanadaProrroga(pr,p)'],
      prohibido: [/acumularGarantia/] },
    // De qué está hecho su monto: lo parte el puente, no una resta de acá.
    { f: 'costoDeProrroga', pide: ['PUENTE.costoDeProrroga'], prohibido: [/monto\s*-/] },
    { f: 'moraDeProrroga', pide: ['PUENTE.moraDeProrroga'], prohibido: [/monto\s*-/] },
    // Qué había en la calle en una quincena PASADA: capital y corte de ese día.
    { f: 'invertidoEnQuincena', pide: ['PUENTE.capitalVigenteEn', 'PUENTE.corteVigenteEn'],
      prohibido: [/capitalActual/] },
    { f: 'porCobrarEnQuincena', pide: ['PUENTE.corteDelCredito'], prohibido: [] },
    // Qué vencía ESE día del calendario, no qué vence hoy.
    { f: 'eventosDia', pide: ['PUENTE.corteVigenteEn'], prohibido: [] }
  ];

  test('LAS DOCE CUENTAS HISTÓRICAS SE PREGUNTAN AL PUENTE, NO SE ESCRIBEN', () => {
    assert.equal(LAS_DOCE.length, 12, 'eran doce: si aparece otra, va a esta lista');
    LAS_DOCE.forEach(c => {
      const cuerpo = cuerpoEnCRM(c.f);
      c.pide.forEach(puerta => {
        assert.ok(cuerpo.replace(/\s+/g, '').indexOf(puerta.replace(/\s+/g, '')) >= 0,
          c.f + ' tiene que preguntarle ' + puerta + ' al puente: si lo calcula acá, '
          + 'el Panel y el celular del socio vuelven a decir dos cosas del mismo crédito');
      });
      c.prohibido.forEach(re => {
        assert.doesNotMatch(cuerpo, re,
          c.f + ' volvió a escribir la cuenta vieja (' + re + ') dentro de crm.html');
      });
      /* Y la regla de fondo, para las doce: ninguna contesta leyendo el corte de
         HOY. `p.cicloActual` es un resumen del presente; el pasado lo tiene la
         línea de tiempo del puente. */
      assert.doesNotMatch(cuerpo, /cicloActual/,
        c.f + ' volvió a leer p.cicloActual — ahí nacen las dos verdades');
    });
  });

  /* Y las dos que YA contestaban distinto, las que salían por WhatsApp. */
  test('el WhatsApp no puede decir un número y la pantalla de cobro otro', () => {
    const vars = cuerpoEnCRM('aplicarVars');
    /* {dias_mora}: salía de una resta contra p.cicloActual. Medido — un crédito
       cobrado el 15-jul (pago EN FECHA), mirado el 5-ago: el mensaje de mora
       decía «Tu pago de $0 sigue pendiente (21 días)» y el puente dice 0. */
    assert.match(vars, /\{dias_mora\}'\s*,\s*p\s*\?\s*String\(diasMora\(p\)\)/,
      '{dias_mora} tiene que salir de diasMora(), que ahora es el puente');
    /* {prorroga}: salía de totalProrroga(p), que devuelve 0 cuando el crédito
       está en PLAN DE PAGOS y devuelve el precio del PLAN cuando ya no le
       quedan prórrogas. El WhatsApp decía «puedes dejar la prórroga de $0»
       mientras la pantalla del mismo crédito decía «de acá no se sale
       prorrogando». Ahora se ofrece solo cuando el motor dice que se puede. */
    assert.doesNotMatch(vars, /totalProrroga/,
      '{prorroga} no puede salir de totalProrroga: contesta 0 con plan de pagos');
    assert.match(vars, /prorrogaOfrecida\(p\)/,
      '{prorroga} sale de prorrogaOfrecida(), que exige el ok del motor');
    assert.match(vars, /of==null\?'—'/,
      'el token nunca puede volver a imprimir $0');
    assert.match(vars, /sinFraseProrroga\(txt\)/,
      'sin prórroga que ofrecer, la frase que la ofrecía se cae del mensaje');
    // {fecha_pago} también: con plan de pagos el corte es la cuota que sigue.
    assert.match(vars, /\{fecha_pago\}'[^\n]*PUENTE\.corteDelCredito\(p\)/,
      '{fecha_pago} tiene que salir del corte que el puente dice que rige');
    const ofrecida = cuerpoEnCRM('prorrogaOfrecida');
    assert.match(ofrecida, /r\s*&&\s*r\.ok/,
      'sin r.ok, el mensaje ofrece una prórroga que el motor ya negó');
    assert.match(ofrecida, /null/,
      'cuando no hay prórroga que ofrecer la respuesta es null, no 0');
  });

  /* Lo que el puente contesta de verdad para el crédito de la medición: si esto
     falla, la copia del Panel no era el único problema. */
  test('el crédito cobrado EN FECHA no tiene ni un día de mora (la medición)', () => {
    const p = { id: 'm1', numero: 1, socioId: 'a', capital: 200000, costoPct: 20,
      fechaDesembolso: '2026-07-03', cicloActual: '2026-07-15', cicloPago: '2026-07-15',
      pagado: true, fechaPagado: '2026-07-15', gananciaPago: 40000, cobroRegistrado: true,
      prorrogas: [], abonosCapital: [], comprobantes: [] };
    assert.equal(P.esPuntual(p), true);
    assert.equal(P.estabaVencido(p, '2026-08-05'), false, 'pagó el día del corte');
    assert.equal(P.liquidarCiclo(p, '2026-08-05').dias_mora, 0, 'la resta decía 21');
    assert.equal(P.liquidarCiclo(p, '2026-08-05').total_a_pagar, 0);
  });

  /* Y el crédito con plan de pagos: el motor NIEGA la prórroga, así que no hay
     número que ofrecer. El Panel decía $0; la pantalla, «de acá no se sale». */
  test('con plan de pagos no hay prórroga que ofrecer (la otra medición)', () => {
    const p = { id: 'm2', numero: 1, socioId: 'a', capital: 200000, costoPct: 20,
      fechaDesembolso: '2026-06-20', cicloActual: '2026-08-15', pagado: false,
      prorrogas: [
        { fecha: '2026-06-30', ciclo: '2026-06-30', monto: 40000, mora: 0,
          aTiempo: true, diasMora: 0, nuevoCiclo: '2026-07-15' },
        { fecha: '2026-07-15', ciclo: '2026-07-15', monto: 40000, mora: 0,
          aTiempo: true, diasMora: 0, nuevoCiclo: '2026-07-31' }
      ],
      planPagos: { creado: '2026-07-31', tasa_por_corte: 0.05,
        entrada: { fecha: '2026-07-31', ciclo: '2026-07-31', monto: 40000, mora: 0,
                   aTiempo: true, diasMora: 0 },
        total_capital: 200000, total_costo: 20000, total_a_pagar: 220000,
        cuotas: [{ n: 1, fecha: '2026-08-15', capital: 66667, costo: 10000, total: 76667,
                   pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 }] },
      abonosCapital: [], comprobantes: [] };
    assert.equal(P.tienePlan(p), true);
    /* El motor NIEGA la pregunta —no contesta ok:false, se niega—, que es por lo
       que liqProrroga devuelve null y calcPago no pinta el botón de prórroga.
       Con null, `totalProrroga` daba 0 y el WhatsApp ofrecía «la prórroga de $0».
       Ahora `prorrogaOfrecida` devuelve null y la frase se cae del mensaje. */
    assert.throws(() => M.liquidarProrroga({ id: p.id, capital: P.capitalActual(p),
      tasa_aplicada: 0.20, costo: Math.round(P.K(p)), fecha_corte: P.corteDelCredito(p),
      estado: 'plan_de_pagos', prorrogas_usadas: 2, nivel_socio: 'oro' }, '2026-08-05'),
      /plan_de_pagos/, 'de un plan de pagos no se sale prorrogando');
    // Y el corte que rige es la cuota que sigue, no el corte que compró el plan.
    assert.equal(P.corteDelCredito(p), '2026-08-15');
  });
});

/* ==========================================================================
 * LA BANDEJA NO DECIDE CON NÚMEROS DEL CELULAR DEL CLIENTE
 *
 * El defecto: crearDesdeSolicitud avisaba "está sobre su cupo" leyendo
 * s.sobre_cupo y s.cupo, y registraba el crédito con s.costo, s.total y
 * s.fecha_corte. Esos cinco números los calcula el celular del socio
 * (socio.html → codigoSolicitud) y viajan en un base64 dentro del texto de
 * WhatsApp, o en el p_datos que la app le manda a crear_solicitud. O sea que
 * fallaban de dos maneras:
 *   (a) el socio edita esa cadena antes de mandarla y el Panel no chista;
 *   (b) sin ninguna mala fe, el número es una foto vieja: pidió el lunes, el
 *       martes le dieron un préstamo con garantía, y el cupo del lunes ya no
 *       existe.
 * El Panel tiene el cliente en la mano y la regla en el motor: tiene que
 * recalcular. Estas pruebas son de fuente, como las del puente de arriba: no
 * hay DOM que correr, pero sí hay una línea que no puede volver.
 * ======================================================================== */

describe('la bandeja de solicitudes recalcula, no le cree al cliente', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const cuerpo = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre + ': revisá quién lo usa');
    // Hasta la próxima función de primer nivel: alcanza y sobra para el cuerpo.
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };

  // Los cinco números que nacen en el celular del socio.
  const DEL_CELULAR = ['sobre_cupo', 'cupo', 'costo', 'total', 'fecha_corte'];

  test('crearDesdeSolicitud no lee ni uno de los números que mandó el celular', () => {
    const f = cuerpo('crearDesdeSolicitud');
    DEL_CELULAR.forEach(campo => {
      assert.ok(!new RegExp(String.raw`\bs\.${campo}\b`).test(f),
        'crearDesdeSolicitud volvió a leer s.' + campo + ' — ese número lo calculó ' +
        'el celular del socio; sacalo de tus datos de hoy');
    });
  });

  test('el aviso de cupo sale de revisarCupo, contra el DB', () => {
    const f = cuerpo('crearDesdeSolicitud');
    assert.match(f, /revisarCupo\(\s*cli\s*,/,
      'el cupo se vuelve a sacar acá, con el cliente real y la garantía de hoy');
    assert.match(f, /textoCupo\(/,
      'y el aviso lo arma el mismo texto que usa el alta a mano: una sola verdad');
  });

  test('el crédito se registra con el costo y el corte que calcula el Panel', () => {
    const f = cuerpo('crearDesdeSolicitud');
    assert.match(f, /costoPct\s*:\s*q\.pct/,
      'la tasa es la fija del motor, no la que venga en la solicitud');
    assert.match(f, /cicloActual\s*:\s*q\.corte/,
      'la fecha de corte se calcula desde hoy: si no, una solicitud del 14 abierta ' +
      'el 16 nace vencida, y una editada a mano se regala plazo');
  });

  test('quincenalDeSolicitud toma el monto y nada más, y el costo sale del motor', () => {
    const f = cuerpo('quincenalDeSolicitud');
    assert.match(f, /MotorReglas\.calcularCosto/,
      'el 20% vive en el motor; si se escribe otra vez acá nacen dos verdades');
    DEL_CELULAR.filter(c => c !== 'cupo').forEach(campo => {
      assert.ok(!new RegExp(String.raw`s\s*&&\s*s\.${campo}\b`).test(f),
        'quincenalDeSolicitud solo puede leer s.capital');
    });
    /* 5-ago-2026: el corte ya no sale de la copia del Panel (`quincenaQueAplica`,
       que no conocía la ventana mínima ni corría domingos y festivos) sino del
       motor, que es el mismo que le mostró la fecha al socio en su celular. */
    assert.match(f, /MotorReglas\.calcularFechaCorte\(\s*hoyISO\(\)\s*\)/,
      'el corte se calcula desde hoy, con la regla del motor: si no, una solicitud '
      + 'abierta un día 14 nace con un día de plazo y el corte puede caer domingo');
  });

  /* 13-nov-2026 — la fila salió de renderBandeja a filaDeSolicitud cuando la
     bandeja se agrupó (📨 Solicitudes): se mira la fila donde vive ahora, y que
     renderBandeja pinte con ella y no con otra. */
  test('la fila de la bandeja muestra lo que el Panel va a registrar', () => {
    assert.match(cuerpo('renderBandeja'), /filaDeSolicitud\(s\)/, 'la bandeja ya no pinta sus filas con filaDeSolicitud');
    const f = cuerpo('renderBandeja') + cuerpo('filaDeSolicitud');
    assert.ok(!/\bs\.sobre_cupo\b/.test(f),
      'la fila volvió a pintar el aviso con el sobre_cupo del celular');
    assert.match(f, /revisarCupo\(\s*cli\s*,\s*q\.capital\s*\)/,
      'el aviso de la fila y el del confirm tienen que salir del mismo cálculo');
  });
});

/* ==========================================================================
 * EL PANEL COBRA LA MORA — 3-ago-2026
 *
 * El defecto: pagarTotal cobraba totalCiclo(p) = capital + costo, sin mora, y
 * guardaba gananciaPago = K(p), también sin mora. Nunca llamaba al motor. Con
 * 600.000 a 9 días de atraso la app del socio y la cartera por tramo decían
 * 774.000, pero la pantalla de cobro decía 720.000 y el botón "Pagó todo
 * (720.000)". Los 54.000 del recargo no se cobraban, no entraban a la ganancia
 * de Joan y no le dejaban garantía al socio: le tocaban 78.300 (el 45% de los
 * 174.000 de costo total) y se le acreditaban 54.000.
 *
 * El producto principal tiene que liquidar como el préstamo con garantía, que
 * sí lo hacía bien: por el motor, con el desglose a la vista.
 * ======================================================================== */

describe('el quincenal se liquida por el motor, con la mora adentro', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const cuerpoCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre + ': revisá quién lo usa');
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };

  // El caso exacto del defecto, hecho con el motor.
  const liq = M.liquidarCredito(
    { capital: 600000, costo: 120000, fecha_corte: '2026-07-25' }, '2026-08-03');

  test('EL NÚMERO DEL DEFECTO: 774.000, no 720.000', () => {
    assert.equal(liq.dias_mora, 9);
    assert.equal(liq.recargo_mora, 54000, '1% diario sobre los 600.000 de capital');
    assert.equal(liq.total_a_pagar, 774000);
    assert.notEqual(liq.total_a_pagar, 720000, 'eso era lo que decía el botón');
  });

  test('LA GARANTÍA: el costo al 80%, y el recargo solo si se pagó antes del 27-sep', () => {
    assert.equal(liq.costo_total_pagado, 174000, 'costo + recargo');
    /* 26-sep-2026 — este crédito no trae fecha de desembolso, y sin ella se lee
       como de antes del 27-sep: sus 54.000 de recargo dejan el 0,375 de
       siempre (20.250). El mismo cobro en un crédito pedido desde el 27-sep
       deja solo el 80% del costo: la mora es de la empresa (decisión de Joan). */
    assert.equal(liq.garantia_generada, M.acumularGarantia(120000, false) + 20250);
    const enOctubre = M.liquidarCredito(
      { capital: 600000, costo: 120000, fecha_corte: '2026-10-15', fecha_desembolso: '2026-10-01' },
      '2026-10-24');
    assert.equal(enOctubre.recargo_mora, 54000, 'los mismos 9 días');
    assert.equal(enOctubre.garantia_generada, 96000, 'crédito pedido desde el 27-sep: solo el costo');
  });

  test('pagarTotal guarda el costo TOTAL como ganancia, no K(p)', () => {
    const f = cuerpoCRM('pagarTotal');
    assert.match(f, /liqCredito\(/,
      'pagarTotal volvió a cobrar sin pasar por el motor');
    /* 2-sep-2026 — con los descuentos de mora, «el costo total» pasó a ser LA
       PLATA QUE ENTRÓ: costo_total_pagado menos el perdón (`entro`). Sin
       descuento son el mismo peso; con descuento, guardar el nominal le
       acuñaría al socio cupo que su plata no respalda (la «opción B» prohibida
       de cuentasDelCobro en el espejo). */
    /* 7-sep-2026 — la letra cambió otra vez, y a propósito: el cobro con monto
       real trae perdón de COSTO además de mora, y la cuenta de «lo que entró»
       ya no se escribe en crm.html: la contesta el puente (cuentasDelCobro),
       que es la misma ley del espejo. `entro` es q.ganancia_pago —costo
       cobrado + mora cobrada, los dos ya con su perdón restado—. Lo prohibido
       sigue siendo lo mismo: gananciaPago con el nominal o con K(p). */
    assert.match(f, /const q=PUENTE\.cuentasDelCobro\(DB,p,liq,o\)/,
      'pagarTotal dejó de preguntarle la cuenta del cobro al puente');
    assert.match(f, /const entro=q\.ganancia_pago/,
      'entro dejó de ser lo que ENTRÓ según el puente (q.ganancia_pago)');
    assert.ok(!/p\.gananciaPago\s*=\s*liq\.costo_total_pagado/.test(f),
      'gananciaPago volvió a llenarse con el NOMINAL: el socio acuña cupo sin respaldo');
    assert.match(f, /p\.gananciaPago\s*=\s*entro/,
      'la ganancia del ciclo es la plata que ENTRÓ (costo + recargo − perdón); ' +
      'con K(p) el recargo se regala dos veces, y con el nominal el socio acuña ' +
      'cupo sin respaldo');
    assert.ok(!/p\.gananciaPago\s*=\s*K\(p\)/.test(f),
      'volvió el gananciaPago = K(p) sin mora');
    assert.match(f, /p\.fechaPagado\s*=\s*f\b/,
      'la fecha del pago es la que registra Joan: es la que decide si esPuntual()');
  });

  /* 5-ago-2026 — la puerta sigue siendo una, pero ahora es la MISMA que la de
     la app del socio: PUENTE.liquidarCiclo. Mientras el Panel llamaba al motor
     por su cuenta —con el capital y el costo que él mismo armaba— y la app leía
     el paquete del puente, el mismo crédito el mismo día valía dos cosas. */
  test('liqCredito es la única puerta, y es la del puente', () => {
    assert.match(cuerpoCRM('liqCredito'), /PUENTE\.liquidarCiclo\(p,fecha\)/,
      'si el Panel se arma la liquidación por su cuenta, nacen dos verdades');
    assert.ok(!/MotorReglas\.liquidarCredito/.test(CRM),
      'el Panel volvió a liquidar el quincenal por fuera del puente');
    assert.ok(!/MotorReglas\.recargoPorMora/.test(CRM),
      'el recargo se está volviendo a multiplicar a mano en crm.html');
  });

  test('la pantalla de cobro muestra capital, costo y mora, y el botón dice la verdad', () => {
    const f = cuerpoCRM('calcPago');
    assert.match(f, /liq\.recargo_mora/, 'el recargo tiene que estar a la vista');
    assert.match(f, /liq\.dias_mora/, 'y cuántos días son');
    /* 2-sep-2026 — «lo que de verdad se va a cobrar» resta el descuento de
       mora que Joan tenga escrito. 7-sep-2026 — y desde el cobro con monto
       real, ese «de verdad» lo contesta el puente: q.total_a_recibir sale de
       cuentasDelCobro con el perdón EFECTIVO (el del % o el del monto tecleado,
       de mora o de costo). La letra cambió; la regla es la misma: el botón no
       puede decir un número que no sea el que se va a registrar. */
    assert.match(f, /const q=PUENTE\.cuentasDelCobro\(DB,p,liq,/,
      'calcPago dejó de preguntarle la cuenta al puente');
    assert.match(f, /const total=c\?liq\.total_a_pagar:q\.total_a_recibir/,
      'el total de la hoja tiene que ser el que devuelve el puente con el perdón efectivo');
    assert.match(f, /Pagó todo \(\$\{COP\(total\)\}\)/,
      'el botón tiene que decir lo que de verdad se va a cobrar, descuento incluido');
    assert.ok(!/Pagó todo \(\$\{COP\(totalCiclo\(p\)\)\}/.test(CRM),
      'el botón volvió a salir de una cuenta que no es la del motor');
  });

  test('totalCiclo lleva la mora: una sola cifra en todo el Panel', () => {
    assert.match(cuerpoCRM('totalCiclo'), /liqCredito\(p\)\.total_a_pagar/,
      'la cola, el KPI de mora y la cartera por tramo tienen que decir lo mismo ' +
      'que la pantalla de cobro y que la app del socio');
    // Ni el total ni el recargo se vuelven a sumar acá: los dos salen del mismo
    // paquete, así que no pueden discrepar ni por un peso ni por un día.
    assert.match(cuerpoCRM('moraDe'), /liqCredito\(p\)\.recargo_mora/);
    assert.ok(!/function\s+moraPorDias\s*\(/.test(CRM),
      'volvió la copia del 1% diario que vivía solo en el Panel');
    assert.ok(!/function\s+causadoDelCiclo\s*\(/.test(CRM),
      'volvió la copia de lo causado que vivía solo en el Panel: es la enfermedad ' +
      'de este proyecto, dos verdades sobre el mismo crédito');
    // Y la cartera por tramo ya no puede sumarlo aparte: sería contarlo dos veces.
    assert.ok(!/totalCiclo\(p\)\s*\+\s*MotorReglas\.recargoPorMora/.test(CRM),
      'la cartera por tramo está sumando el recargo dos veces');
  });
});

/* ==========================================================================
 * LA PRÓRROGA NO BORRA EL RECARGO DE MORA — 3-ago-2026
 *
 * Arreglado el cobro total, quedaba abierta la otra puerta, y es justo por la
 * que paga el socio atrasado: registrarProrroga cobraba solo K(p) —el costo
 * pelado— y acto seguido movía p.cicloActual a la quincena siguiente. Como
 * moraDe() calcula el recargo contra cicloActual, TODO el recargo ya causado
 * se borraba: no se cobraba, no quedaba en ningún campo y no le dejaba
 * garantía al socio. Y la pantalla ya le prometía por escrito lo contrario.
 *
 * Medido: 600.000 de capital, 9 días de mora. Antes la prórroga cobraba
 * 120.000 y se evaporaban 54.000. Ahora cobra 174.000 y el recargo queda
 * guardado aparte para que acredite al 45%, sin degradar el costo, que va al
 * 90%.
 * ======================================================================== */

describe('la prórroga cobra el recargo ya causado (3-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const cuerpoCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre + ': revisá quién lo usa');
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };

  test('EL NÚMERO DEL DEFECTO: 174.000, no 120.000', () => {
    assert.equal(M.recargoPorMora(600000, 9), 54000);
    assert.equal(120000 + M.recargoPorMora(600000, 9), 174000);
  });

  /* 4-ago-2026 (tarde): estas tres miraban el texto de una cuenta escrita a mano
     dentro de crm.html. Esa cuenta ya no existe: la hace el motor. Lo que hay
     que seguir defendiendo no es CÓMO se escribe, es que el recargo se cobre y
     quede guardado aparte — y eso ahora se puede probar ejecutando. */
  test('el motor cobra costo + recargo en una sola respuesta', () => {
    const r = M.liquidarProrroga(
      { id: 'x', capital: 600000, tasa_aplicada: 0.20, fecha_corte: '2026-07-25',
        estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata' }, '2026-08-03');
    assert.equal(r.costo_prorroga, 120000);
    assert.equal(r.dias_mora, 9);
    assert.equal(r.recargo_mora, 54000);
    assert.equal(r.total_a_pagar, 174000, 'el costo pelado se llevaba 54.000 puestos');
  });

  test('y el recargo viaja APARTE en el movimiento que el Panel guarda', () => {
    const r = M.liquidarProrroga(
      { id: 'x', capital: 600000, tasa_aplicada: 0.20, fecha_corte: '2026-07-25',
        estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata' }, '2026-08-03');
    assert.equal(r.movimiento.monto, 174000);
    assert.equal(r.movimiento.mora, 54000,
      'sin `mora` aparte, el puente acreditaría los 174.000 al 90%: garantía regalada');
    assert.equal(r.movimiento.aTiempo, false);
    assert.equal(r.movimiento.nuevoCiclo, r.fecha_corte_nueva);
    // Y el Panel guarda ESE movimiento, no una copia recalculada.
    const f = cuerpoCRM('registrarProrroga');
    assert.match(f, /monto:\s*r\.total_a_pagar/);
    assert.match(f, /mora:\s*r\.recargo_mora/);
    assert.match(f, /aTiempo:\s*r\.a_tiempo/);
    assert.ok(!/moraDe\(p\)/.test(f),
      'volvió a calcular el recargo por su cuenta dentro de registrarProrroga');
  });

  test('la pantalla le dice a Joan lo que de verdad le van a cobrar', () => {
    const f = cuerpoCRM('registrarProrroga');
    assert.match(f, /Costo del ciclo/, 'el desglose tiene que estar a la vista');
    assert.match(f, /r\.dias_mora/);
    /* 2-sep-2026 — el confirm dice los días desde lo CAUSADO (liq), porque con
       un descuento el desglose muestra la mora nominal y aparte lo perdonado.
       Son los mismos días: liqProrroga entrega diasCausados=liq.dias_mora a la
       misma fecha y el motor los devuelve tal cual. */
    assert.match(f, /Recargo por \$\{liq\.dias_mora\}/, 'y cuántos días de recargo son');
  });

  test('EL PUENTE PARTE LA PRÓRROGA: cada parte con su factor', () => {
    const conMora = {
      id: 'x1', numero: 1, socioId: 'a', capital: 600000, costoPct: 20,
      fechaDesembolso: '2026-07-01', cicloActual: '2026-08-15',
      pagado: false, prorrogas: [{ fecha: '2026-08-03', ciclo: '2026-07-25',
                                   monto: 174000, mora: 54000 }],
      abonosCapital: [], comprobantes: []
    };
    /* 4-ago-2026: esta prueba decía el costo al factor COMPLETO aunque la
       prórroga se hubiera dejado con nueve días de atraso. Ese era el defecto nº2
       clavado por escrito. El recargo sigue a la mitad —eso estaba bien—, pero
       el costo también, porque esa prórroga se pagó tarde. */
    /* 26-sep-2026 — y la mora con su propia regla: no suma en los créditos
       pedidos desde el 27-sep, y en los de antes deja el 0,375 de siempre.
       Este crédito es de julio, así que sus 54.000 dejan 20.250. Partir la
       prórroga es lo que lo permite. */
    assert.equal(P.garantiaGanadaCredito(conMora),
      M.acumularGarantia(120000, false) + M.garantiaDeMoraPagada(54000, conMora.fechaDesembolso));
    assert.equal(P.garantiaGanadaCredito(conMora), 116250);
    // El mismo crédito pedido desde el 27-sep: solo el costo.
    const nuevo = JSON.parse(JSON.stringify(conMora));
    nuevo.fechaDesembolso = '2026-10-01';
    assert.equal(P.garantiaGanadaCredito(nuevo), 96000);
  });

  test('las prórrogas VIEJAS no traen `mora`: son todas costo, al factor completo', () => {
    const vieja = {
      id: 'x2', numero: 2, socioId: 'a', capital: 200000, costoPct: 20,
      fechaDesembolso: '2026-04-01', cicloActual: '2026-05-15',
      pagado: false, prorrogas: [{ fecha: '2026-04-30', monto: 40000 }],
      abonosCapital: [], comprobantes: []
    };
    assert.equal(P.garantiaGanadaCredito(vieja), 32000);
  });

  test('un `mora` imposible no puede acreditar de más', () => {
    // Defensivo: la mora nunca puede pasar del monto ni ser negativa, o el
    // reparto dejaría de sumar lo que se cobró.
    /* 26-sep-2026 — una mora mayor que el monto se recorta al monto: los
       40.000 se leen como mora entera, y como el crédito es de abril dejan el
       0,375 de antes (15.000), no el 80% de un costo que no hubo. Nunca más de
       lo que dejaría el monto entero como costo. */
    const raro = {
      id: 'x3', numero: 3, socioId: 'a', capital: 200000, costoPct: 20,
      fechaDesembolso: '2026-04-01', cicloActual: '2026-05-15', pagado: false,
      prorrogas: [{ fecha: '2026-04-30', monto: 40000, mora: 999999 }],
      abonosCapital: [], comprobantes: []
    };
    assert.equal(P.garantiaGanadaCredito(raro), M.garantiaDeMoraPagada(40000, raro.fechaDesembolso));
    assert.ok(P.garantiaGanadaCredito(raro) <= M.acumularGarantia(40000, true));
    raro.prorrogas[0].mora = -5000;
    assert.equal(P.garantiaGanadaCredito(raro), M.acumularGarantia(40000, true));
  });
});

/* ==========================================================================
 * DECIR QUE NO NO PUEDE REGISTRAR NADA — 3-ago-2026
 *
 * En abonarCapital, cuando el abono cubre todo el capital se pregunta si se
 * marca el ciclo como pagado. Si Joan decía que NO, faltaba el `return` y la
 * ejecución caía igual al push del abono: el crédito quedaba con capitalActual
 * 0 y, como K(p) y moraDe() se calculan sobre el capital vigente, el costo del
 * ciclo y el recargo ya causados se volvían cero y desaparecían. El crédito
 * seguía figurando abierto sin deber nada.
 * ======================================================================== */

describe('abonarCapital: decir que no no registra nada (3-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const F = CRM.slice(CRM.indexOf('function abonarCapital('),
                      CRM.indexOf('/* ===== CONFIG ====='));

  test('EL `return` QUE FALTABA', () => {
    const iPreg = F.indexOf('¿Marcar como pagado el ciclo completo?');
    const iRet = F.indexOf('return;', iPreg);
    const iPush = F.indexOf('abonosCapital.push');
    assert.ok(iPreg >= 0 && iPush > iPreg, 'no encontré las dos líneas');
    assert.ok(iRet >= 0 && iRet < iPush,
      'sin el return, decir que NO igual empuja el abono y el crédito queda ' +
      'abierto sin costo, sin recargo y sin capital');
  });

  test('y se le explica a Joan por qué no se registró', () => {
    assert.match(F, /No registré nada/,
      'un botón que no hace nada y no dice nada se aprieta dos veces');
  });

  test('el costo y el recargo que se borraban salen del capital vigente', () => {
    // Es la razón por la que dejar el capital en cero sin cerrar el crédito
    // borra la deuda: las dos cuentas se apoyan en capitalActual.
    assert.equal(P.K({ capital: 600000, costoPct: 20, abonosCapital: [] }), 120000);
    assert.equal(P.K({ capital: 600000, costoPct: 20,
                       abonosCapital: [{ fecha: '2026-08-03', monto: 600000 }] }), 0);
    assert.equal(M.recargoPorMora(0, 9), 0, 'y el recargo del 1% diario, también');
  });
});

/* ==========================================================================
 * LA MARCA NO HACE DE SUJETO — 3-ago-2026
 *
 * "Te escribe Tu Garantía… tu pago de $480.000" se lee "te escribe TU
 * garantía": el nombre del negocio se confunde con el saldo que el socio
 * construyó, y en la misma frase donde está el saldo. socio.html ya pasó a
 * primera persona del plural ("te escribimos", "lo revisamos"); el Panel manda
 * los mensajes que de verdad le llegan al cliente, así que acá pesa más.
 * ======================================================================== */

describe('las plantillas del Panel no ponen la marca de sujeto (3-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const DEF = CRM.slice(CRM.indexOf('const PLANTILLAS_DEF'),
                        CRM.indexOf('let _fechasMigradas'));

  test('ninguna plantilla recomendada dice "Te escribe Tu Garantía"', () => {
    // Se mira solo dentro de comillas de mensaje: los comentarios que explican
    // el defecto sí citan la frase vieja, y tienen que poder hacerlo.
    const mensajes = DEF.match(/m:'(?:[^'\\]|\\.)*'/g) || [];
    assert.ok(mensajes.length >= 10, 'no encontré las plantillas: cambió el formato');
    mensajes.forEach(m => {
      assert.ok(!/[Tt]e escribe (\{negocio\}|Tu Garantía)/.test(m),
        'la marca volvió a hacer de sujeto: ' + m.slice(0, 90));
    });
  });

  test('tampoco el mensaje de "pedirle datos", que va junto a la garantía', () => {
    // Solo el mensaje: el comentario de al lado cita la frase vieja a propósito.
    const cuerpo = CRM.slice(CRM.indexOf('function pedirDatos('),
                             CRM.indexOf('function exportarSocios('));
    const f = cuerpo.slice(cuerpo.indexOf('const msg='), cuerpo.indexOf('openModal('));
    assert.ok(f.length > 100, 'no encontré el mensaje de pedirDatos');
    assert.ok(!/[Tt]e escribe (\{negocio\}|Tu Garantía)/.test(f),
      '"Te escribe Tu Garantía… llevas $100.000 de garantía" es el peor de todos');
    assert.match(f, /Te escribimos/, 'la primera persona del plural, como socio.html');
  });

  test('y lo que Joan ya tenga GUARDADO también se corrige', () => {
    // Arreglar PLANTILLAS_DEF no alcanza: lo del disco le gana al recomendado,
    // y basta un "Guardar plantillas" viejo para congelar la versión mala.
    const CARGAR = CRM.slice(CRM.indexOf('function cargar()'),
                             CRM.indexOf('function nextNumCliente'));
    assert.match(CARGAR, /e escribe \(\\\{negocio\\\}\|Tu Garantía\)/,
      'las plantillas guardadas se quedan con la frase vieja');
    assert.match(CARGAR, /\$1e escribimos/);

    // Y la corrección es idempotente y quirúrgica: solo esa construcción.
    const arreglar = t => t.replace(/([Tt])e escribe (\{negocio\}|Tu Garantía)/g, '$1e escribimos');
    const antes = 'Hola {nombre}, ¿cómo va todo? Te escribe {negocio} 🙂 Solo para ' +
                  'recordarte que tu pago de {saldo} es el {fecha_pago}.';
    const despues = arreglar(antes);
    assert.match(despues, /Te escribimos 🙂/);
    assert.ok(!/Te escribe/.test(despues));
    assert.equal(arreglar(despues), despues, 'correrla dos veces no cambia nada más');
    // Lo que Joan escribió de su puño y letra no se toca.
    const suyo = 'Hola {nombre}, te escribe Joan del barrio. Tu pago de {saldo}.';
    assert.equal(arreglar(suyo), suyo);
  });
});

/* ==========================================================================
 * LA MISMA GARANTÍA NO RESPALDA DOS CRÉDITOS — 3-ago-2026
 *
 * El defecto: maxRespaldadoDe salía de maximoRespaldado(entradaGarantiaDe(s)),
 * y esa entrada solo descuenta lo comprometido en OTROS préstamos con garantía.
 * El capital QUINCENAL abierto no se descontaba nunca, y guardarRespaldado es un
 * bloqueo duro que Joan cree.
 * Medido con 424.000 de garantía (100.000 de cupón + 324.000 ganada, bronce):
 *   · pidiendo el respaldado primero → 324.000 + 150.000 de cupo, y revisarCupo
 *     avisa si se pasa;
 *   · pidiendo el quincenal primero → 636.000 de cupo Y 324.000 de respaldado
 *     encima, sin un solo aviso en ninguno de los dos pasos.
 * El resultado no puede depender del orden.
 * ======================================================================== */

describe('el respaldo descuenta el quincenal abierto (se pida en el orden que se pida)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const cuerpoCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre + ': revisá quién lo usa');
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };

  const GANADA = 324000, CUPON = 100000, TOTAL = GANADA + CUPON;   // 424.000
  // La entrada del motor, con el cupón ya sumado a mano para no depender del
  // KYC: lo que se prueba acá es la aritmética del cupo, no de dónde sale.
  const entrada = comprometida => ({
    acumulada: GANADA, ajuste: 0, comprometida: comprometida, datos: {}, referidos: []
  });
  const cupoDe = comprometida =>
    M.calcularCupo(Math.max(0, TOTAL - Math.min(comprometida, GANADA)), 'bronce');

  test('ORDEN A — primero el respaldado: consume los 424.000 y ni uno más', () => {
    const respaldado = M.maximoRespaldado(entrada(0));
    assert.equal(respaldado, GANADA, 'se lleva toda la ganada libre');
    const cupo = cupoDe(respaldado);
    assert.equal(cupo, 100000, 'le quedan los 100.000 prestados, uno a uno');
    // Garantía consumida = respaldado (uno a uno) + la que sostiene el quincenal.
    assert.equal(respaldado + M.garantiaNecesariaPara(cupo, 'bronce'), TOTAL);
  });

  test('ORDEN B — primero el quincenal: ya no queda respaldo que dar', () => {
    const cupo = cupoDe(0);
    assert.equal(cupo, 424000, 'los 424.000, uno a uno');
    // ESTA es la cuenta que faltaba: lo que ese quincenal se está comiendo.
    const enUso = M.garantiaNecesariaPara(cupo, 'bronce');
    assert.equal(enUso, TOTAL, 'el cupo apalancado se come la garantía entera');
    assert.equal(M.maximoRespaldado(entrada(enUso)), 0, 'no queda nada libre');
    // Lo que pasaba antes: la entrada sin el quincenal adentro.
    assert.equal(M.maximoRespaldado(entrada(0)), GANADA,
      'sin descontarlo se le prestaban 324.000 contra garantía ya comprometida');
  });

  test('los dos órdenes consumen la MISMA garantía: 424.000', () => {
    const a = M.maximoRespaldado(entrada(0));
    const consumidaA = a + M.garantiaNecesariaPara(cupoDe(a), 'bronce');
    const enUso = M.garantiaNecesariaPara(cupoDe(0), 'bronce');
    const consumidaB = enUso + M.maximoRespaldado(entrada(enUso));
    assert.equal(consumidaA, TOTAL);
    assert.equal(consumidaB, TOTAL);
    assert.equal(consumidaA, consumidaB, 'el límite no puede depender del orden');
  });

  test('el Panel descuenta el quincenal abierto, y con la inversa del motor', () => {
    const f = cuerpoCRM('garantiaEnUsoQuincenal');
    assert.match(f, /MotorReglas\.garantiaNecesariaPara/,
      'el cupo va apalancado: cada peso abierto se come 1/factor de garantía, y ' +
      'esa inversa vive en el motor. Si se divide a mano acá, nacen dos verdades');
    assert.match(f, /!p\.pagado/, 'solo el capital que sigue en la calle');
    assert.match(cuerpoCRM('maxRespaldadoDe'), /entradaRespaldoDe/,
      'maxRespaldadoDe volvió a mirar solo los otros préstamos con garantía');
    assert.match(cuerpoCRM('entradaRespaldoDe'), /garantiaEnUsoQuincenal/);
  });

  test('el bloqueo duro de guardarRespaldado ve lo mismo que el tope', () => {
    assert.match(cuerpoCRM('simRespaldado'),
      /simularPrestamoRespaldado\([^)]*entradaRespaldoDe\(s\)/,
      'dentro_del_respaldo es el bloqueo duro: si simula con la entrada vieja, ' +
      'el tope avisa una cosa y el botón deja pasar otra');
  });

  test('y el quincenal se descuenta UNA vez, aunque haya dos canales', () => {
    /* 6-ago-2026 — ACÁ DECÍA "el cupo quincenal NO descuenta dos veces lo suyo", y
       el razonamiento se dio vuelta: entonces el cupo NO tenía que descontar el
       quincenal abierto (revisarCupo lo contaba aparte, en r.abierto) y hoy SÍ,
       porque ese número es el que se le promete al socio. Lo que no cambió es el
       riesgo de contarlo dos veces, y por eso hay dos entradas en el puente:

         entradaGarantia  sin el quincenal. La que consume el RESPALDADO, y a la
                          que crm.html le suma el quincenal por su cuenta
                          (entradaRespaldoDe, con la inversa del motor).
         entradaCupo      con el quincenal. La que consume el CUPO.

       Si crm.html pudiera tocarse, entradaRespaldoDe se borraría y quedaría una
       sola. Mientras exista, entradaGarantia NO puede traer el quincenal adentro. */
    assert.ok(!/function entradaGarantiaDe[^\n]*garantiaEnUsoQuincenal/.test(CRM),
      'entradaGarantiaDe es el canal del respaldado: si le entra el quincenal, ' +
      'entradaRespaldoDe lo suma otra vez y el respaldado queda topado de menos');
    const PUENTE_SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'puente.js'), 'utf8');
    const cuerpo = nombre => {
      const i = PUENTE_SRC.indexOf('function ' + nombre + '(');
      assert.ok(i >= 0, 'el puente ya no declara ' + nombre);
      return PUENTE_SRC.slice(i, PUENTE_SRC.indexOf('\n  }', i));
    };
    assert.ok(!/capital_quincenal/.test(cuerpo('entradaGarantia')),
      'entradaGarantia tiene que quedarse sin el quincenal mientras viva entradaRespaldoDe');
    assert.match(cuerpo('entradaCupo'), /capital_quincenal/);
    assert.match(cuerpo('cupoDelSocio'), /entradaCupo/,
      'el cupo se pregunta con la entrada que descuenta todo lo que está afuera');
    assert.match(cuerpo('migrarSocio'), /entradaCupo/,
      'y el paquete del socio con la misma, o la app le promete otro número');
    /* Y el aviso del Panel sigue sumando el abierto por su lado: ahora avisa DE
       MÁS, no de menos, porque el cupo ya viene neto. Es conservador y es un
       confirm(), así que se queda hasta que crm.html se pueda tocar. */
    assert.match(cuerpoCRM('revisarCupo'), /abierto\s*\+\s*cap/);
  });
});

/* ==========================================================================
 * EL PANEL NO SE INVENTA SU PROPIO CRITERIO DE FECHAS — 3-ago-2026
 *
 * El criterio que rescata la fechaPagado falsa del Panel viejo vive en el
 * puente (fechaPagadoCorregida) y está probado más arriba con las cuatro
 * poblaciones. Lo que se cierra acá es la otra mitad: que crm.html lo APLIQUE y
 * no escriba el suyo. Si cada archivo dedujera la fecha a su manera, el Panel y
 * el celular del socio mostrarían dos garantías del mismo cliente el mismo día.
 * ======================================================================== */

describe('el Panel y la app usan el MISMO criterio de fecha', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const CARGAR = CRM.slice(CRM.indexOf('function cargar()'),
                           CRM.indexOf('function nextNumCliente'));

  test('cargar() aplica el criterio del puente', () => {
    assert.match(CARGAR, /PUENTE\.migrarFechaPagado\(p\)/,
      'sin esta línea los créditos del Panel viejo se quedan con la fecha falsa');
    // Y lo aplica como MIGRACIÓN, no escribiendo la fecha a mano: la versión
    // anterior hacía `p.fechaPagado = PUENTE.fechaPagadoCorregida(p)` en cada
    // carga, que es exactamente la regresión del 3-ago (ver el bloque de abajo).
    assert.ok(!/p\.fechaPagado\s*=\s*PUENTE\.fechaPagadoCorregida/.test(CARGAR),
      'volvió la corrección como REGLA PERMANENTE: pisa la fecha en cada carga');
  });

  test('Y LO APLICA FUERA DEL `if (p.pagado === undefined)`', () => {
    // Ahí estaba el defecto original: la población a rescatar ya viene con
    // pagado:true grabado en el disco, así que adentro del `if` no se la
    // alcanza nunca.
    const i = CARGAR.indexOf('if(p.pagado===undefined)');
    const j = CARGAR.indexOf('PUENTE.migrarFechaPagado');
    assert.ok(i >= 0 && j > i, 'no encontré las dos líneas');
    const enMedio = CARGAR.slice(i, j);
    // El bloque del `if` tiene que estar cerrado antes de llegar a la migración.
    assert.equal((enMedio.match(/\{/g) || []).length,
                 (enMedio.match(/\}/g) || []).length,
      'la corrección quedó DENTRO del if: es exactamente la puerta que dejaba ' +
      'afuera a los créditos que el Panel viejo ya marcó como pagados');
    assert.match(CARGAR, /if\(p\.pagado&&PUENTE\.migrarFechaPagado\(p\)\)/);
  });

  test('y la constancia se GRABA en la misma carga que la escribió', () => {
    // Si la marca `fechaPagadoMigrada` se quedara solo en memoria hasta el
    // próximo guardar(), la "migración de una sola vez" volvería a correr en
    // cada apertura del Panel: sería la regla permanente otra vez, con otro
    // nombre.
    assert.match(CRM, /if\(_fechasMigradas\)\s*guardar\(\)/,
      'la constancia de la migración nunca llega al disco');
    assert.match(CARGAR, /_fechasMigradas\s*=\s*0/,
      'el contador tiene que arrancar en cero en cada carga; si no, un import ' +
      'posterior graba por lo que tocó la carga anterior o no graba nada');
    // El import reemplaza el localStorage entero: trae justo la población vieja.
    const IMP = CRM.slice(CRM.indexOf('function importar('),
                          CRM.indexOf('/* ===== NAV / MODAL / PIN'));
    assert.match(IMP, /DB=cargar\(\);\s*if\(_fechasMigradas\)\s*guardar\(\)/,
      'después de importar un respaldo la migración corre y no deja constancia');
  });

  test('y no vuelve a deducir la fecha por su cuenta', () => {
    assert.ok(!/isoLocal\(new Date\(\)\)/.test(CARGAR),
      'esa era la línea del Panel VIEJO: estampaba hoy como fecha de pago');
    assert.ok(!/fechaPagado\s*=\s*hoyISO\(\)/.test(CARGAR),
      'lo mismo escrito de otra manera');
  });
});

/* ==========================================================================
 * LA MARCA DE AGUA DE LA BARRA SE VE — 3-ago-2026
 *
 * Con transform:rotate(-90deg) y transform-origin:left bottom la caja rotada se
 * va ENTERA hacia la izquierda del anclaje. Medido a 1280x800: la barra ocupa
 * x 0..228 con overflow:hidden y la marca de agua ocupaba x −147..−6. Cero
 * píxeles visibles. Se comprueba con getBoundingClientRect —offsetWidth no ve la
 * transformación, y por eso el informe anterior la dio por buena—; ya arreglada
 * quedó medida en x 4..66, y 272..718: dentro de la barra y en una sola línea.
 * Acá se deja clavado que la regla que la escondía no vuelva.
 * ======================================================================== */

describe('la marca de agua del Panel no se sale de la barra', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const REGLA = CRM.slice(CRM.indexOf('.side .marcagua{'),
                          CRM.indexOf('}', CRM.indexOf('.side .marcagua{')));

  test('no vuelve el rotate(-90deg) con origen en la esquina', () => {
    assert.ok(!/transform-origin:\s*left bottom/.test(REGLA),
      'con ese origen la caja rotada se va entera a las x negativas');
    assert.ok(!/rotate\(-90deg\)/.test(REGLA));
  });

  test('el texto se compone vertical y no puede partirse en dos líneas', () => {
    assert.match(REGLA, /writing-mode:\s*vertical-rl/,
      'corre a lo alto de la barra (800px) y no a lo ancho (228px), donde el ' +
      'nombre nuevo mide 339px y partía en dos');
    assert.match(REGLA, /white-space:\s*nowrap/);
  });

  test('queda anclada dentro de la barra, no en x negativa', () => {
    assert.match(REGLA, /left:\s*\d+px/);
    assert.ok(!/left:\s*-/.test(REGLA), 'left negativo la saca de la barra');
  });
});

/* ==========================================================================
 * LA PRÓRROGA TIENE QUE COMPRAR TIEMPO DE VERDAD — 4-ago-2026
 *
 * Arreglado que la prórroga cobrara el recargo (3-ago), quedaron a la vista dos
 * defectos que ese cobro destapó, y los dos pasaban las 280 pruebas:
 *
 *   1. APLAZABA A UNA FECHA QUE YA HABÍA PASADO. El corte nuevo salía de
 *      proximaQuincena(cicloActual): la quincena siguiente al corte VIEJO. Con
 *      más de 16 días de mora esa quincena ya pasó. Medido, hoy 4-ago con corte
 *      del 15-jul y 600.000 de capital: el socio pagaba 240.000, el corte
 *      quedaba en 31-jul —hace cuatro días— y el crédito volvía a figurar en
 *      mora en el mismo instante. Y la mora nueva volvía a correr del 31-jul al
 *      4-ago: días que el socio acababa de pagar, cobrados dos veces.
 *      Pagaba hasta 204.000 por una prórroga que no le compraba un solo día.
 *
 *   2. DEJAR LA PRÓRROGA PAGABA MÁS QUE PAGAR LA DEUDA. El costo acreditaba
 *      siempre al 90%, también con veinte días de atraso. Con los mismos
 *      240.000 de costos: dejar la prórroga 162.000 de garantía, saldar todo
 *      108.000. 54.000 de regalo al que no paga —162.000 más de cupo en
 *      platino— y una lección al revés justo para el socio ahogado.
 * ======================================================================== */

describe('la prórroga aplaza a una fecha del FUTURO (4-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const fnCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre);
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };
  /* La función del Panel se ejecuta DE VERDAD, no se le mira el texto: un
     source-scan no habría cazado ninguno de los dos defectos de arriba.
     4-ago-2026 (tarde): desde que la fecha la contesta el motor, al sandbox hay
     que pasarle MotorReglas. Que HAGA FALTA pasárselo ya es media prueba.
     5-ago-2026: y ahora también PUENTE, porque el corte del que arranca la
     prórroga ya no lo lee del campo `p.cicloActual` sino que se lo pregunta al
     puente. Que haga falta pasárselo es, otra vez, media prueba. */
  const nuevoCicloProrroga = new Function('MotorReglas', 'PUENTE',
    fnCRM('isoLocal') + '\n' + fnCRM('hoyISO') + '\n' +
    fnCRM('proximaQuincena') + '\n' + fnCRM('nuevoCicloProrroga') + '\n' +
    'return nuevoCicloProrroga;')(M, P);

  const HOY = '2026-08-04';
  const conCorte = corte => ({ cicloActual: corte });

  test('EL DEFECTO, EN UNA LÍNEA: la quincena siguiente al corte VIEJO ya pasó', () => {
    // Esto es exactamente lo que hacía registrarProrroga, y por qué dolía.
    const viejo = new Function(fnCRM('isoLocal') + '\n' + fnCRM('proximaQuincena') +
      '\nreturn proximaQuincena;')();
    assert.equal(viejo('2026-07-15'), '2026-07-31');
    assert.ok(viejo('2026-07-15') < HOY, 'aplazaba a cuatro días ATRÁS');
    assert.ok(viejo('2026-06-30') < HOY, 'con 35 días de mora, a veinte días atrás');
  });

  test('3, 20 y 35 días de mora: el corte nuevo SIEMPRE queda adelante de hoy', () => {
    // Los tres cortes de la prueba de navegador, medidos contra el mismo día.
    [['2026-08-01', 3], ['2026-07-15', 20], ['2026-06-30', 35]].forEach(([corte, dias]) => {
      const nuevo = nuevoCicloProrroga(conCorte(corte), HOY);
      assert.ok(nuevo > HOY,
        'con ' + dias + ' días de mora el corte nuevo (' + nuevo + ') no compra un solo día');
      assert.ok(nuevo > corte, 'y tiene que correr el corte, no dejarlo donde estaba');
    });
  });

  test('con 20 y con 35 días compra hasta el 15-ago, no hasta un corte que ya pasó', () => {
    assert.equal(nuevoCicloProrroga(conCorte('2026-07-15'), HOY), '2026-08-15');
    assert.equal(nuevoCicloProrroga(conCorte('2026-06-30'), HOY), '2026-08-15');
  });

  test('NO SE RECOBRAN DÍAS: el recargo nuevo arranca después del que se cobró', () => {
    /* El recargo que cobra la prórroga cubre [corte viejo → hoy]. Si el corte
       nuevo quedara antes de hoy, la mora nueva volvería a correr sobre días ya
       pagados. Como el corte nuevo es posterior a hoy, no se repite ninguno. */
    const CAP = 600000;
    assert.equal(M.recargoPorMora(CAP, 20), 120000, 'lo que se cobra hoy');

    const antes = '2026-07-31';                       // lo que hacía el Panel
    const diasRecobrados = Math.round(
      (new Date(HOY + 'T00:00:00') - new Date(antes + 'T00:00:00')) / 86400000);
    assert.equal(diasRecobrados, 4);
    assert.equal(M.recargoPorMora(CAP, diasRecobrados), 24000,
      '24.000 de recargo nuevo sobre cuatro días que el socio acababa de pagar');

    const ahora = nuevoCicloProrroga(conCorte('2026-07-15'), HOY);
    const diasDesdeElNuevo = Math.round(
      (new Date(HOY + 'T00:00:00') - new Date(ahora + 'T00:00:00')) / 86400000);
    assert.ok(diasDesdeElNuevo < 0, 'el corte nuevo todavía no llega');
    assert.equal(M.recargoPorMora(CAP, Math.max(0, diasDesdeElNuevo)), 0,
      'la prórroga tiene que dejar el crédito SIN recargo corriendo');
  });

  test('sin mora sigue haciendo lo de siempre: corre el corte una quincena', () => {
    // El día del corte (0 días de mora).
    assert.equal(nuevoCicloProrroga(conCorte('2026-08-15'), '2026-08-15'), '2026-08-31');
    // Y anticipada: prorrogar el 10 con corte el 15 tiene que correr igual el
    // corte. Por eso la fecha es la MÁS LEJANA de las dos, no la de hoy a secas.
    assert.equal(nuevoCicloProrroga(conCorte('2026-08-15'), '2026-08-10'), '2026-08-31',
      'con proximaQuincena(hoy) a secas la prórroga anticipada no movía nada');
  });

  test('el Panel usa esa fecha en los tres lugares donde la dice', () => {
    const reg = fnCRM('registrarProrroga');
    assert.match(reg, /p\.cicloActual\s*=\s*r\.fecha_corte_nueva/, 'el corte que se graba');
    assert.match(reg, /pasa a la quincena del \$\{fmtFecha\(r\.fecha_corte_nueva\)\}/,
      'lo que dice el confirm');
    assert.ok(!/proximaQuincena\(p\.cicloActual\)/.test(reg),
      'volvió la quincena siguiente al corte VIEJO');
    assert.match(fnCRM('calcPago'), /fmtFecha\(pr\.fecha_corte_nueva\)/,
      'la pantalla de cobro promete una fecha y el confirm registra otra');
    // Y queda guardado a qué corte pasó de verdad, para el historial.
    assert.match(reg, /nuevoCiclo:\s*r\.fecha_corte_nueva/);
  });

  test('el motor hace lo mismo con su propia prórroga', () => {
    const credito = {
      id: 'CR-9', capital: 600000, tasa_aplicada: 0.20, fecha_corte: '2026-07-15',
      estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata'
    };
    const r = M.aplicarProrroga(credito, { fecha: HOY });
    assert.equal(r.ok, true);
    assert.ok(r.credito.fecha_corte > HOY,
      'aplicarProrroga movía el corte al siguiente del VIEJO: ' + r.credito.fecha_corte);
    assert.equal(r.credito.fecha_corte, '2026-08-15');
    // Sin fecha (el caso puntual de siempre) no cambia nada.
    assert.equal(M.aplicarProrroga(credito).credito.fecha_corte, '2026-07-31');
  });
});

describe('dejar la prórroga NO puede rendir más que pagar (4-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const CAP = 600000, COSTO = 120000, DIAS = 20;
  const MORA = M.recargoPorMora(CAP, DIAS);            // 120.000
  /* 26-sep-2026: el caso corre en octubre. Esto vigila la regla de hoy en
     adelante, y desde el 27-sep la mora no deja garantía; la de antes conserva
     su 0,375 (ver la última comprobación de «AHORA LOS DOS CAMINOS»). */
  const CORTE = '2026-10-15', HOY = '2026-11-04';
  const PIDIO = '2026-10-01';   // crédito pedido desde el 27-sep: su mora no suma

  test('EL NÚMERO DEL DEFECTO: 192.000 contra 96.000 si la mora de la prórroga sumara', () => {
    /* 23-sep-2026 — el defecto que se midió el 4-ago (135.000 contra 90.000)
       era la prórroga TARDÍA acreditando su costo al factor completo. Joan
       retiró el bono por puntualidad: completo y tardío valen lo mismo (0,80) y
       ese agujero ya no puede abrirse. El que queda por esta misma puerta es la
       MORA: Joan decidió que no genera garantía, y si la prórroga la acreditara,
       dejar la prórroga rendiría el DOBLE que saldar con la misma plata. Estas
       son sus cifras de hoy; el nombre viejo se cambió para que nadie crea que
       el 75% sigue vivo. */
    assert.equal(MORA, 120000);
    assert.equal(COSTO + MORA, 240000, 'los mismos 240.000 en los dos caminos');
    assert.equal(M.FACTOR_GARANTIA_MORA, M.FACTOR_GARANTIA,
      'el bono por puntualidad se retiró: el defecto del 4-ago ya no existe');
    // Lo que dejaría la prórroga si su mora generara garantía.
    assert.equal(M.acumularGarantia(COSTO, false) + M.acumularGarantia(MORA, false), 192000);
    // Lo que deja saldar todo ese mismo día: el 80% del costo pactado, nada de la mora.
    assert.equal(M.liquidarCredito({ capital: CAP, costo: COSTO, fecha_corte: CORTE, fecha_desembolso: PIDIO }, HOY)
      .garantia_generada, 96000);
    assert.equal(192000 - 96000, 96000, 'el regalo al que no paga: su mora, vuelta cupo');
  });

  test('AHORA LOS DOS CAMINOS DEJAN LO MISMO', () => {
    /* 23-sep-2026 — la cifra pasa de 90.000 a 96.000 (80% de los 120.000 de
       costo). La regla es la de Joan: la mora no genera garantía en NINGÚN
       camino, así que dejar la prórroga y saldar acreditan solo el costo. */
    const prorroga = { fecha: HOY, ciclo: CORTE, monto: COSTO + MORA, mora: MORA,
                       aTiempo: false, diasMora: DIAS };
    const dejarLaProrroga = P.garantiaGanadaProrroga(prorroga,
      { capital: CAP, cicloActual: CORTE, prorrogas: [], abonosCapital: [], fechaDesembolso: PIDIO });
    const saldarTodo = M.liquidarCredito({ capital: CAP, costo: COSTO, fecha_corte: CORTE, fecha_desembolso: PIDIO }, HOY)
      .garantia_generada;
    assert.equal(saldarTodo, 96000);
    assert.equal(dejarLaProrroga, saldarTodo,
      'el que no paga no puede llevarse más garantía que el que paga');
    assert.ok(dejarLaProrroga <= saldarTodo);
    /* Y el mismo par en un crédito pedido en julio, que sigue con su regla: los
       dos caminos siguen empatados, porque la mora vieja cuenta igual en los
       dos (120.000 × 0,375 = 45.000 encima del costo). */
    const agosto = { fecha: '2026-08-04', ciclo: '2026-07-15', monto: COSTO + MORA, mora: MORA,
                     aTiempo: false, diasMora: DIAS };
    const saldarEnAgosto = M.liquidarCredito({ capital: CAP, costo: COSTO, fecha_corte: '2026-07-15',
      fecha_desembolso: '2026-07-01' }, '2026-08-04').garantia_generada;
    assert.equal(saldarEnAgosto, 96000 + 45000);
    assert.equal(P.garantiaGanadaProrroga(agosto,
      { capital: CAP, cicloActual: '2026-07-15', prorrogas: [], abonosCapital: [], fechaDesembolso: '2026-07-01' }),
      saldarEnAgosto);
  });

  test('y ninguna de las dos rinde más que haber pagado a tiempo', () => {
    /* 23-sep-2026 — decidido por Joan: prórroga contra saldar se compara POR
       PESO DE COSTO, no por peso pagado. La mora es una sanción, no un precio:
       no compra garantía en ningún camino. Por peso de costo los tres caminos
       rinden el 80%; por peso PAGADO el atrasado rinde menos, porque la mora
       que pagó fue entera a la empresa. */
    const aTiempo = M.acumularGarantia(COSTO, true);   // 96.000 por 120.000 de costo
    const prorroga = { monto: COSTO + MORA, mora: MORA, aTiempo: false };
    assert.equal(P.garantiaGanadaProrroga(prorroga), aTiempo,
      'la prórroga tardía deja lo mismo que pagar en fecha: ni un peso por su mora');
    assert.equal(P.garantiaGanadaProrroga(prorroga) / COSTO, M.FACTOR_GARANTIA,
      'por peso de costo rinde el factor, ni más ni menos');
    assert.ok(P.garantiaGanadaProrroga(prorroga) / (COSTO + MORA) <
              aTiempo / COSTO, 'por peso pagado, atrasarse tiene que rendir menos');
  });

  test('LO YA GANADO NO SE BORRA: la prórroga puntual conserva su factor completo', () => {
    const puntual = { fecha: '2026-08-15', ciclo: '2026-08-15', monto: COSTO,
                      mora: 0, aTiempo: true };
    assert.equal(P.garantiaGanadaProrroga(puntual), M.acumularGarantia(COSTO, true));
    // Y sigue valiendo lo mismo aunque el crédito termine pagándose tarde.
    const credito = {
      id: 'z1', numero: 1, socioId: 'a', capital: CAP, costoPct: 20,
      fechaDesembolso: '2026-07-20', cicloActual: '2026-08-31',
      pagado: true, fechaPagado: '2026-09-10', cicloPago: '2026-08-31',
      gananciaPago: COSTO, prorrogas: [puntual], abonosCapital: [], comprobantes: []
    };
    assert.equal(P.garantiaGanadaCredito(credito),
      M.acumularGarantia(COSTO, true) + M.acumularGarantia(COSTO, false));
  });

  test('las prórrogas VIEJAS (sin `mora` ni `aTiempo`) se leen puntuales', () => {
    // No hay dato para decir otra cosa, y quitarles garantía ya acreditada sería
    // romper la promesa por el otro lado.
    assert.equal(P.prorrogaFueATiempo({ fecha: '2026-04-30', monto: 40000 }), true);
    assert.equal(P.garantiaGanadaProrroga({ fecha: '2026-04-30', monto: 40000 }), 32000);
  });

  test('la puntualidad se congela en el dato, no se recalcula', () => {
    // `aTiempo` manda sobre la deducción: si un día cambia cómo se guarda el
    // recargo, la garantía ya acreditada no se mueve.
    assert.equal(P.prorrogaFueATiempo({ monto: 100, mora: 50, aTiempo: true }), true);
    assert.equal(P.prorrogaFueATiempo({ monto: 100, mora: 0, aTiempo: false }), false);
    // Sin el campo, se deduce del recargo: si trajo mora, el corte ya había pasado.
    assert.equal(P.prorrogaFueATiempo({ monto: 100, mora: 50 }), false);
    assert.equal(P.prorrogaFueATiempo({ monto: 100, mora: 0 }), true);
  });

  test('el Panel graba la puntualidad y se la dice a Joan', () => {
    const i = CRM.indexOf('function registrarProrroga(');
    const f = CRM.slice(i, CRM.indexOf('\nfunction ', i + 1));
    assert.match(f, /aTiempo:\s*r\.a_tiempo/,
      'sin esto GRABADO en la prórroga, el puente tiene que adivinar el factor');
    // Punto 3: era el único cobro del Panel que no decía cuánta garantía deja.
    assert.match(f, /Le deja \$\{COP\(r\.garantia_generada\)\} de garantía/,
      'el confirm de la prórroga no le dice a Joan cuánta garantía deja');
    /* 5-ago-2026 §4-bis — la firma cambió: ahora va CON EL CRÉDITO. Sin él el
       puente solo puede mirar la puntualidad congelada en el movimiento, y una
       prórroga registrada en fecha sobre un crédito que YA venía de mora se leía
       al 90%. El número del socio (garantiaGanadaCredito) ya la llamaba así;
       faltaba que el Panel hiciera lo mismo, que es de lo que se trata la
       ronda de crm.html. */
    assert.match(CRM, /function garantiaDeProrroga\(pr,p\)\{ return PUENTE\.garantiaGanadaProrroga\(pr,p\); \}/,
      'la cuenta tiene que salir del puente, o Joan ve un número y el socio otro');
    // Y el número del motor y el del puente tienen que ser EL MISMO: es el que
    // ve Joan en el confirm y el que ve el socio en su celular.
    /* 26-sep-2026: con el crédito, y a los dos lados del 27-sep — la mora de la
       prórroga suma o no según el día en que se pidió el crédito. */
    for (const pidio of ['2026-07-01', '2026-10-01']) {
      const r = M.liquidarProrroga(
        { id: 'x', capital: 600000, tasa_aplicada: 0.20, fecha_corte: '2026-07-15',
          estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata', fecha_desembolso: pidio },
        '2026-08-04');
      const credito = { id: 'x', capital: 600000, costoPct: 20, fechaDesembolso: pidio,
        cicloActual: '2026-07-15', prorrogas: [], abonosCapital: [] };
      assert.equal(P.garantiaGanadaProrroga(r.movimiento, credito), r.garantia_generada, 'pedido ' + pidio);
    }
  });

  test('el motor acredita su prórroga con el mismo criterio', () => {
    const credito = {
      id: 'CR-8', capital: 300000, tasa_aplicada: 0.20, fecha_corte: '2026-07-15',
      estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata'
    };
    const tarde = M.aplicarProrroga(credito, { fecha: '2026-08-04' });
    assert.equal(tarde.prorroga_a_tiempo, false);
    assert.equal(tarde.garantia_generada, M.acumularGarantia(60000, false));
    assert.equal(tarde.movimiento.garantia_generada, tarde.garantia_generada);
    const puntual = M.aplicarProrroga(credito, { fecha: '2026-07-15' });
    assert.equal(puntual.prorroga_a_tiempo, true);
    assert.equal(puntual.garantia_generada, M.acumularGarantia(60000, true));
  });
});

/* ==========================================================================
 * LAS DOS PLANTILLAS QUE QUEDARON — 4-ago-2026
 *
 * La corrección del 3-ago solo cazaba "Te escribe {negocio}". Quedaron vivas
 * las dos donde la marca se pega a la garantía del socio o al saldo:
 *   · bienvenida — "gracias por confiar en Tu Garantía… tu primera cuota de
 *     $480.000";
 *   · historial  — "tu historial con Tu Garantía… la garantía que llevas
 *     acumulada", las dos garantías en la misma frase.
 * ======================================================================== */

describe('la marca no se pega a la garantía del socio ni al saldo (4-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const DEF = CRM.slice(CRM.indexOf('const PLANTILLAS_DEF'),
                        CRM.indexOf('let _fechasMigradas'));
  const plantilla = k => {
    const i = DEF.indexOf('\n  ' + k + ':{');
    assert.ok(i >= 0, 'no encontré la plantilla ' + k);
    const m = DEF.slice(i).match(/m:'((?:[^'\\]|\\.)*)'/);
    assert.ok(m, 'no encontré el mensaje de ' + k);
    return m[1];
  };

  test('bienvenida: ni {negocio} ni la marca, y va en primera persona del plural', () => {
    const m = plantilla('bienvenida');
    assert.ok(!/\{negocio\}|Tu Garantía/.test(m),
      '"gracias por confiar en Tu Garantía" + "{monto}" + "{saldo}" en la misma ' +
      'frase: se lee "gracias por confiar en tu garantía"');
    assert.match(m, /\{monto\}/, 'y sigue diciendo lo que tiene que decir');
    assert.match(m, /\{saldo\}/);
    assert.match(m, /te recordamos/, 'primera persona del plural, como las otras');
  });

  test('historial: la garantía del socio no comparte frase con la marca', () => {
    const m = plantilla('historial');
    assert.ok(!/\{negocio\}|Tu Garantía/.test(m),
      '"tu historial con Tu Garantía… la garantía que llevas acumulada"');
    assert.match(m, /la garantía que llevas acumulada/, 'lo suyo se queda');
    assert.match(m, /Te compartimos/);
    assert.match(m, /queremos que tengas claro/);
    assert.match(m, /\{enlace\}/, 'sin el enlace el mensaje no sirve para nada');
  });

  test('NINGUNA plantilla recomendada pone {negocio} junto al saldo o a la garantía', () => {
    const mensajes = DEF.match(/m:'(?:[^'\\]|\\.)*'/g) || [];
    assert.ok(mensajes.length >= 10, 'no encontré las plantillas: cambió el formato');
    mensajes.forEach(m => {
      if (!/\{negocio\}|Tu Garantía/.test(m)) return;
      assert.ok(!/\{saldo\}|garantía/.test(m),
        'la marca vuelve a compartir frase con lo que el socio construyó: ' + m.slice(0, 90));
    });
  });

  test('y lo que Joan ya tenga GUARDADO también se corrige', () => {
    const CARGAR = CRM.slice(CRM.indexOf('function cargar()'),
                             CRM.indexOf('function nextNumCliente'));
    assert.match(CARGAR, /gracias por confiar en/, 'la de bienvenida se queda con la marca');
    assert.match(CARGAR, /historial con/, 'la de historial se queda con la marca');

    // Las tres correcciones, idempotentes y quirúrgicas.
    const arreglar = t => t
      .replace(/([Tt])e escribe (\{negocio\}|Tu Garantía)/g, '$1e escribimos')
      .replace(/gracias por confiar en (\{negocio\}|Tu Garantía)/g, 'gracias por la confianza')
      .replace(/([Tt]u|[Ss]u|[Ee]l) historial con (\{negocio\}|Tu Garantía)/g, '$1 historial de socio');

    const bienv = '¡Hola {nombre}! De corazón, gracias por confiar en {negocio} 🙂 ' +
                  'Ya te quedó entregado tu crédito de {monto}.';
    assert.match(arreglar(bienv), /gracias por la confianza 🙂/);
    assert.ok(!/\{negocio\}/.test(arreglar(bienv)));

    const hist = 'Hola {nombre} 🙂 Te comparto tu historial con Tu Garantía, para que lo veas.';
    assert.match(arreglar(hist), /tu historial de socio, para que lo veas/);
    assert.ok(!/Tu Garantía/.test(arreglar(hist)));

    // Correrlas dos veces no cambia nada más.
    assert.equal(arreglar(arreglar(bienv)), arreglar(bienv));
    assert.equal(arreglar(arreglar(hist)), arreglar(hist));
    // Y lo que Joan escribió de su puño y letra no se toca.
    const suyo = 'Hola {nombre}, gracias por confiar en mí. Tu historial con nosotros es bueno.';
    assert.equal(arreglar(suyo), suyo);
  });
});

/* ==========================================================================
 * LA APP DICE LO QUE DE VERDAD PASA — 4-ago-2026
 *
 * socio.html le seguía prometiendo al socio que la prórroga se aplica "pagando
 * el costo", cuando el Panel cobra costo + recargo desde el 3-ago. El texto sale
 * de reglasResumen(), que es la única fuente de las reglas que ve el socio.
 * ======================================================================== */

describe('la app no le promete al socio una prórroga que no existe', () => {

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
  const r = M.reglasResumen();

  test('ya no dice "aplazar pagando el costo" a secas', () => {
    assert.ok(!/aplazar pagando el costo/.test(r.prorroga.texto),
      'el Panel cobra costo + recargo: eso era una promesa que ya no se cumple');
  });

  test('dice el recargo — y desde el 8-sep-2026, SIN porcentaje: el socio ve pesos', () => {
    /* Hasta el 8-sep el texto traía «1% diario» sacado de la constante. Joan
       pidió que el cliente no vea porcentajes: la regla se nombra (recargo
       diario) y el valor lo ve en pesos en la app. Lo que se vigila ahora es
       que la regla siga dicha y que no vuelva un número. */
    assert.match(r.prorroga.texto, /recargo diario/, 'la prórroga tiene que decir que el recargo se paga');
    assert.ok(!/\d\s?%/.test(r.prorroga.texto), 'volvió un porcentaje al texto del socio');
    assert.match(r.prorroga.texto, /costo de la quincena/);
    assert.match(r.prorroga.texto, /siguiente corte/,
      'y que el corte nuevo queda adelante, que es lo que compra la prórroga');
  });

  test('sigue nombrando la salida al plan de pagos', () => {
    assert.match(r.prorroga.texto, new RegExp(M.CUOTAS_PLAN_DE_PAGOS + ' cortes'));
    /* 8-sep-2026: el costo reducido del plan ya no va en %, lo ve en pesos. */
    assert.match(r.prorroga.texto, /costo reducido/);
  });

  test('y es la app la que lo muestra, sin escribir su propia versión', () => {
    assert.match(SOCIO, /esc\(r\.prorroga\.texto\)/,
      'si socio.html escribiera el texto a mano, volverían las dos verdades');
    assert.ok(!/aplazar pagando el costo/.test(SOCIO));
  });
});

/* ==========================================================================
 * LA PRÓRROGA DEL PANEL PASA POR EL MOTOR — 4-ago-2026 (tarde)
 *
 * ARREGLO ESTRUCTURAL, no un parche. Era la tercera vez seguida que tocar
 * registrarProrroga a mano abría un agujero nuevo, y la causa fue siempre la
 * misma: crm.html tenía su propia copia de reglas que el motor YA sabía hacer.
 *
 * `proximaQuincena` no conoce la ventana mínima de 5 días (§7.3) ni corre el
 * corte por domingo o festivo (§7.1). Medido sobre los 24 cortes de 2026 contra
 * los 365 días del año (8.760 combinaciones): daban fechas DISTINTAS en 2.283,
 * y esas caían en 330 de los 365 días. En 92 días del año la prórroga del Panel
 * ni siquiera compraba la ventana mínima: con el corte del 31-jul, una prórroga
 * registrada el 14-ago cobraba el 20% del capital y compraba UN día (pasaba al
 * 15-ago); el motor dice 31-ago, diecisiete días.
 *
 * Las 303 pruebas pasaban con esto vivo porque probaban el motor, y el Panel no
 * lo usaba. Por eso estas pruebas EJECUTAN el código del Panel.
 * ======================================================================== */

describe('el Panel pregunta la fecha de la prórroga, no la calcula (4-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const fnCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre + ': revisá quién lo usa');
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };
  /* La función del Panel, ejecutándose de verdad. Desde el 5-ago-2026 el corte
     de partida sale de PUENTE.corteDelCredito y no del campo `p.cicloActual`:
     por eso el sandbox recibe también el puente. */
  const delPanel = new Function('MotorReglas', 'PUENTE',
    fnCRM('isoLocal') + '\n' + fnCRM('hoyISO') + '\n' +
    fnCRM('proximaQuincena') + '\n' + fnCRM('nuevoCicloProrroga') + '\n' +
    'return {nuevoCicloProrroga: nuevoCicloProrroga, proximaQuincena: proximaQuincena};')(M, P);

  // La copia que el Panel tenía: la más lejana de las dos quincenas ingenuas.
  const comoAntes = (corte, hoy) => {
    const a = delPanel.proximaQuincena(corte), b = delPanel.proximaQuincena(hoy);
    return a > b ? a : b;
  };
  const dias = (desde, hasta) =>
    Math.round((new Date(hasta + 'T00:00:00') - new Date(desde + 'T00:00:00')) / 86400000);

  const DIAS_2026 = (() => {
    const out = [], f = new Date(2026, 0, 1);
    while (f.getFullYear() === 2026) { out.push(M.iso(f)); f.setDate(f.getDate() + 1); }
    return out;
  })();

  // Los 24 cortes nominales de 2026 (el 15 y el último día de cada mes).
  const CORTES_2026 = [0,1,2,3,4,5,6,7,8,9,10,11].reduce((acc, m) =>
    acc.concat(M.cortesNominalesDelMes(2026, m).map(M.iso)), []);

  test('LOS 365 DÍAS: el Panel y el motor dan EXACTAMENTE la misma fecha', () => {
    assert.equal(DIAS_2026.length, 365);
    assert.equal(CORTES_2026.length, 24);
    let pares = 0;
    CORTES_2026.forEach(corte => {
      DIAS_2026.forEach(hoy => {
        pares++;
        assert.equal(delPanel.nuevoCicloProrroga({ cicloActual: corte }, hoy),
          M.fechaCorteProrroga(corte, hoy),
          'corte ' + corte + ', prórroga el ' + hoy + ': el Panel volvió a calcular por su cuenta');
      });
    });
    assert.equal(pares, 24 * 365);
  });

  test('LA MEDIDA DEL DEFECTO: 330 de los 365 días daban otra fecha', () => {
    let difieren = 0, total = 0, corto = 0;
    const diasMalos = new Set(), diasCortos = new Set();
    CORTES_2026.forEach(corte => {
      DIAS_2026.forEach(hoy => {
        total++;
        if (comoAntes(corte, hoy) !== M.fechaCorteProrroga(corte, hoy)) {
          difieren++; diasMalos.add(hoy);
        }
        // Y lo que de verdad dolía: prórrogas que no compraban ni la ventana
        // mínima de 5 días, o sea que nacían casi vencidas.
        if (dias(hoy, comoAntes(corte, hoy)) < M.DIAS_VENTANA_MINIMA) {
          corto++; diasCortos.add(hoy);
        }
      });
    });
    assert.equal(total, 8760, 'los 24 cortes de 2026 contra los 365 días');
    assert.equal(difieren, 2283, 'el 26% de los pares (corte, día) daba otra fecha');
    assert.equal(diasMalos.size, 330, 'y tocaba 330 de los 365 días del año');
    assert.equal(corto, 1104);
    assert.equal(diasCortos.size, 92,
      'en 92 días del año la prórroga del Panel compraba menos de la ventana mínima');
    // El motor no deja pasar ninguna de esas.
    CORTES_2026.forEach(corte => DIAS_2026.forEach(hoy =>
      assert.ok(dias(hoy, M.fechaCorteProrroga(corte, hoy)) >= M.DIAS_VENTANA_MINIMA)));
  });

  test('EL CASO QUE DUELE: prorrogar un día 14 compraba UN día', () => {
    // Corte del 31-jul, el socio prorroga el 14-ago: paga el 20% del capital.
    assert.equal(comoAntes('2026-07-31', '2026-08-14'), '2026-08-15');
    assert.equal(dias('2026-08-14', comoAntes('2026-07-31', '2026-08-14')), 1,
      'un día de plazo por el 20% del capital');
    assert.equal(M.fechaCorteProrroga('2026-07-31', '2026-08-14'), '2026-08-31');
    assert.equal(dias('2026-08-14', M.fechaCorteProrroga('2026-07-31', '2026-08-14')), 17);
    // Y el Panel de hoy contesta lo del motor.
    assert.equal(delPanel.nuevoCicloProrroga({ cicloActual: '2026-07-31' }, '2026-08-14'),
      '2026-08-31');
  });

  test('la fecha nueva siempre respeta la ventana mínima y el calendario', () => {
    CORTES_2026.forEach(corte => {
      DIAS_2026.forEach(hoy => {
        const nueva = M.fechaCorteProrroga(corte, hoy);
        assert.ok(nueva > corte, 'no corrió el corte: ' + corte + ' → ' + nueva);
        assert.ok(dias(hoy, nueva) >= M.DIAS_VENTANA_MINIMA,
          'compró menos de ' + M.DIAS_VENTANA_MINIMA + ' días: ' + hoy + ' → ' + nueva);
        assert.ok(M.esDiaHabilDeCorte(nueva), nueva + ' cae domingo o festivo');
      });
    });
  });

  test('y el mismo motor la usa para su propia prórroga: una sola respuesta', () => {
    CORTES_2026.forEach(corte => {
      ['2026-01-07', '2026-04-14', '2026-08-04', '2026-12-29'].forEach(hoy => {
        const r = M.aplicarProrroga(
          { id: 'x', capital: 500000, tasa_aplicada: 0.20, fecha_corte: corte,
            estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata' }, { fecha: hoy });
        assert.equal(r.fecha_corte_nueva, M.fechaCorteProrroga(corte, hoy));
        assert.equal(r.credito.fecha_corte,
          delPanel.nuevoCicloProrroga({ cicloActual: corte }, hoy));
      });
    });
  });

  test('crm.html no vuelve a escribir ninguna de las tres cuentas', () => {
    assert.match(fnCRM('nuevoCicloProrroga'), /MotorReglas\.fechaCorteProrroga/,
      'volvió proximaQuincena adentro de la prórroga');
    assert.match(fnCRM('liqProrroga'), /MotorReglas\.liquidarProrroga/);
    assert.match(fnCRM('totalProrroga'), /liqProrroga\(/,
      'el precio de la prórroga volvió a sumarse a mano en el Panel');
    assert.match(fnCRM('registrarProrroga'), /liqProrroga\(p,\s*f\)/,
      'registrarProrroga tiene que preguntar, no calcular');
    // Y el crédito se traduce al idioma del motor en un solo lugar.
    assert.match(fnCRM('creditoMotor'), /prorrogas_usadas/);
    assert.match(fnCRM('creditoMotor'), /nivel_socio/);
  });
});

/* ==========================================================================
 * EL TOPE DE PRÓRROGAS Y LA SALIDA OBLIGATORIA — 4-ago-2026
 *
 * El motor limita las prórrogas a min(PRORROGAS_POR_NIVEL, TOPE_DURO) — 1 en
 * bronce, 2 en el resto — y al agotarlas devuelve ok:false CON el plan de pagos
 * armado. El Panel lo ignoraba: se podían encadenar prórrogas infinitas, y la
 * app del socio le prometía al cliente un plan de pagos que Joan no tenía dónde
 * anotar.
 * ======================================================================== */

describe('el tope de prórrogas por nivel y el plan de pagos (§5 y §8)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const fnCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre);
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };
  const credito = extra => Object.assign({
    id: 'CR-1', capital: 600000, tasa_aplicada: 0.20, fecha_corte: '2026-06-30',
    estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'bronce'
  }, extra);

  test('TODOS los niveles dan 2, y el tope duro manda (2-sep-2026)', () => {
    /* Decisión de Joan: «todos inician con 2 prórrogas». Los bronce de ayer
       tenían 1 y GANARON una; nadie perdió, y por eso no hizo falta congelar
       nivel_socio en los créditos abiertos. */
    M.NIVELES.forEach(n => {
      assert.equal(M.prorrogasPermitidas(n), 2, n);
      assert.ok(M.prorrogasPermitidas(n) <= M.TOPE_DURO_PRORROGAS);
    });
  });

  test('la TERCERA prórroga no se registra: se le ofrece el plan', () => {
    const r = M.liquidarProrroga(credito({ prorrogas_usadas: 2 }), '2026-08-04');
    assert.equal(r.ok, false);
    assert.equal(r.motivo, 'prorrogas_agotadas');
    assert.equal(r.prorrogas_permitidas, 2);
    assert.equal(r.prorrogas_restantes, 0);
    assert.ok(r.plan_de_pagos, 'el ok:false tiene que traer la salida, no solo el no');
    assert.equal(r.plan_de_pagos.cuotas.length, M.CUOTAS_PLAN_DE_PAGOS);
  });

  test('con una usada sí tiene la segunda, y ahí se le acaban', () => {
    const uno = M.liquidarProrroga(credito({ nivel_socio: 'plata', prorrogas_usadas: 1 }), '2026-08-04');
    assert.equal(uno.ok, true);
    assert.equal(uno.prorrogas_restantes, 0);
    const dos = M.liquidarProrroga(credito({ nivel_socio: 'plata', prorrogas_usadas: 2 }), '2026-08-04');
    assert.equal(dos.ok, false);
  });

  test('EL PLAN NO NACE VENCIDO: arranca en el corte siguiente a HOY', () => {
    // Corte del 30-jun y hoy 4-ago: las dos primeras cuotas del plan armado
    // desde el corte (15-jul y 31-jul) ya habían pasado.
    const desdeElCorte = M.construirPlanDePagos({ capital: 600000, fecha_corte: '2026-06-30' });
    assert.deepEqual(desdeElCorte.cuotas.map(c => c.fecha_corte),
      ['2026-07-15', '2026-07-31', '2026-08-15']);
    const r = M.liquidarProrroga(credito({ prorrogas_usadas: 2 }), '2026-08-04');
    r.plan_de_pagos.cuotas.forEach(c =>
      assert.ok(c.fecha_corte > '2026-08-04', 'cuota vencida al nacer: ' + c.fecha_corte));
    assert.deepEqual(r.plan_de_pagos.cuotas.map(c => c.fecha_corte),
      ['2026-08-15', '2026-08-31', '2026-09-15']);
  });

  test('y lo ya causado se cobra al pactarlo: el plan tampoco borra el recargo', () => {
    const r = M.liquidarProrroga(credito({ prorrogas_usadas: 2 }), '2026-08-04');
    assert.equal(r.dias_mora, 35);
    assert.equal(r.costo_prorroga, 120000);
    assert.equal(r.recargo_mora, 210000, '1% diario sobre 600.000 por 35 días');
    assert.equal(r.total_a_pagar, 330000);
    // El plan sale más barato que seguir prorrogando: esa es la idea del §8.
    assert.ok(r.plan_de_pagos.total_costo < r.costo_prorroga);
  });

  test('el Panel ofrece el plan y lo REGISTRA (antes ignoraba el ok:false)', () => {
    const reg = fnCRM('registrarProrroga');
    /* 2-sep-2026 — al plan se entra SIN el descuento de mora que hubiera en la
       hoja: la entrada del plan la arma otro flujo que no anota perdones, y una
       mora rebajada sin registro es plata que desaparece en silencio. Por eso
       se re-liquida limpio antes de ofrecerlo. */
    assert.match(reg, /if\(!r\.ok\)\s*return ofrecerPlanDePagos\(p,liqProrroga\(p,f\)\|\|r\)/,
      'el Panel volvió a ignorar que se acabaron las prórrogas (o el plan entró con un descuento que nadie anota)');
    const ofr = fnCRM('ofrecerPlanDePagos');
    assert.match(ofr, /r\.plan_de_pagos/, 'el plan que se muestra es el del motor');
    assert.match(ofr, /registrarPlanDePagos/, 'y tiene que haber dónde registrarlo');
    const rp = fnCRM('registrarPlanDePagos');
    assert.match(rp, /p\.planPagos=/, 'sin esto el plan sigue sin poder anotarse');
    assert.match(rp, /plan\.cuotas\.map/, 'las cuotas quedan materializadas, no se recalculan');
    assert.match(rp, /entrada:\{/, 'lo cobrado al pactarlo tiene que quedar guardado');
    assert.match(rp, /p\.cicloActual=p\.planPagos\.cuotas\[0\]\.fecha/,
      'el crédito tiene que vencer en la primera cuota del plan');
    // Y de un plan no se sale prorrogando.
    assert.match(fnCRM('creditoMotor'), /plan_de_pagos/);
    assert.ok(M.ESTADOS_SIN_PRORROGA.indexOf('plan_de_pagos') >= 0);
  });

  test('EL PUENTE SABE COBRAR EL PLAN: cada cuota con su propio factor', () => {
    const entrada = { fecha: '2026-08-04', ciclo: '2026-06-30', monto: 330000,
                      mora: 210000, aTiempo: false, diasMora: 35 };
    const p = {
      id: 'pp1', numero: 1, socioId: 'a', capital: 600000, costoPct: 20,
      fechaDesembolso: '2026-06-01', cicloActual: '2026-08-31', pagado: false,
      prorrogas: [{ fecha: '2026-07-10', ciclo: '2026-06-30', monto: 120000, mora: 0, aTiempo: true }],
      abonosCapital: [{ fecha: '2026-08-15', monto: 200000, cuotaPlan: 1 }],
      comprobantes: [],
      planPagos: { creado: '2026-08-04', tasa_por_corte: 0.05, entrada: entrada,
        cuotas: [
          { n: 1, fecha: '2026-08-15', capital: 200000, costo: 30000, total: 230000,
            pagado: true, fechaPagado: '2026-08-15', recargo: 0, garantiaGenerada: 27000 },
          { n: 2, fecha: '2026-08-31', capital: 200000, costo: 20000, total: 220000,
            pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 },
          { n: 3, fecha: '2026-09-15', capital: 200000, costo: 10000, total: 210000,
            pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 }
        ] }
    };
    assert.equal(P.tienePlan(p), true);
    assert.equal(P.cuotaPlanActual(p).n, 2, 'la que sigue es la 2');
    // El "ciclo" del crédito es la cuota, no todo el capital.
    assert.equal(P.capitalDelCiclo(p), 200000);
    assert.equal(P.K(p), 20000, 'el costo del ciclo es el de la cuota, no el 20% del saldo');
    assert.equal(P.capitalActual(p), 400000, 'el saldo sí bajó con la cuota 1');
    // Lo cobrado: la prórroga de antes + la entrada del plan + la cuota pagada.
    assert.equal(P.gananciaCobrada(p), 120000 + 330000 + 30000);
    // Y la garantía, cada parte con su factor congelado.
    /* 5-ago-2026 §4-bis — la cuota 1 se pagó el día de su corte y ANTES daba
       27.000 (el 90%). Pero este crédito estuvo vencido desde el 1-jul: un plan
       de pagos existe porque el crédito ya se atrasó, y el 90% es del ciclo que
       nunca se atrasó. La prórroga de julio conserva su 90%: su puntualidad está
       congelada en su propio dato y esto no la recalcula. */
    /* 26-sep-2026 — desde el 23-sep en fecha y tarde valen lo mismo (0,80), y
       la mora de la entrada tiene su propia regla: esta es del 4-ago, antes del
       27-sep, así que sus 210.000 conservan el 0,375 que ya dejaban. */
    assert.equal(P.garantiaGanadaCredito(p),
      M.acumularGarantia(120000, true)                                        // prórroga puntual
      + M.acumularGarantia(120000, false)                                     // entrada: su costo
      + M.garantiaDeMoraPagada(210000, '2026-08-04')                          // entrada: su mora de agosto
      + M.acumularGarantia(30000, false));                                    // cuota 1
    assert.equal(P.garantiaGanadaCredito(p), 96000 + 96000 + 78750 + 24000);
    assert.equal(P.estuvoEnMora(p, '2026-08-03'), true, 'venía de un mes vencido');
  });

  test('un crédito sin plan no cambia en nada (la regla nueva no se cuela)', () => {
    const p = { capital: 600000, costoPct: 20, abonosCapital: [], prorrogas: [], pagado: false };
    assert.equal(P.tienePlan(p), false);
    assert.equal(P.cuotaPlanActual(p), null);
    assert.equal(P.capitalDelCiclo(p), 600000);
    assert.equal(P.K(p), 120000);
    assert.equal(P.gananciaCobrada(p), 0);
    assert.equal(P.garantiaGanadaCredito(p), 0);
  });
});

/* ==========================================================================
 * LA PRÓRROGA NO LAVA EL HISTORIAL — 4-ago-2026
 *
 * El defecto: la prórroga corre el corte al FUTURO, y esPuntual() compara la
 * fecha de pago contra el corte. O sea que el que prorrogaba y pagaba al día
 * siguiente quedaba registrado como PAGADO EN FECHA por muy atrasado que
 * estuviera. No es un detalle de contabilidad: de ahí salen la racha, los pagos
 * a tiempo y el nivel, y del nivel sale cuánta plata se le presta.
 *
 * MEDIDO — cinco créditos de 200.000 pagados 15 días tarde cada uno, lavados
 * con prórroga: el socio subía a ORO con 893.750 de cupo. Con el mismo
 * comportamiento de pago y sin lavar: bronce, 536.250.
 *
 * LA REGLA: un crédito que necesitó prórroga (o plan de pagos) NO cuenta como
 * "pagado a tiempo" para SUBIR DE NIVEL. Respeta la promesa por los dos lados:
 * no se le quita nada (la garantía que pagó suma igual y el nivel no baja) y no
 * se le regala nada (el premio del puntual es del puntual).
 * ======================================================================== */

describe('la prórroga NO puede lavar el historial (4-ago-2026)', () => {

  test('cuentaComoPuntual: el crédito limpio sí, el prorrogado no', () => {
    assert.equal(M.cuentaComoPuntual({ pagado_en_fecha: true, prorrogas_usadas: 0 }), true);
    assert.equal(M.cuentaComoPuntual({ pagado_en_fecha: true, prorrogas_usadas: 1 }), false);
    assert.equal(M.cuentaComoPuntual({ pagado_en_fecha: true, prorrogas_usadas: 2 }), false);
    assert.equal(M.cuentaComoPuntual({ pagado_en_fecha: false, prorrogas_usadas: 0 }), false);
    // El plan de pagos tampoco: es la misma puerta, un escalón más abajo.
    assert.equal(M.cuentaComoPuntual(
      { pagado_en_fecha: true, prorrogas_usadas: 0, plan_de_pagos: true }), false);
    // Sin datos, no es puntual: no se regala por omisión.
    assert.equal(M.cuentaComoPuntual({}), false);
    assert.throws(() => M.cuentaComoPuntual(null), TypeError);
  });

  const CAP = 200000, COSTO = 40000;
  const socio = () => ({ id: 's1', nombre: 'Ana', cedula: '123456', telefono: '3001112222',
    whatsappIgual: true, referencia: { nombre: '', telefono: '' }, gestiones: [], ajusteGarantia: 0 });
  // Cinco créditos pagados 15 días tarde, lavados con prórroga el día 15 de mora.
  /* 26-sep-2026 — con año. La de 2026 es de enero a mayo: la mora de sus
     prórrogas se pagó antes del 27-sep y conserva su 0,375 (5 × 11.250 =
     56.250), porque lo ganado no se toca. La de 2027 es la misma trampa con la
     regla de hoy en adelante, donde la mora ya no deja nada. */
  const carteraLavada = (anio = 2026) => {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    ['-01-15', '-02-15', '-03-15', '-04-15', '-05-15'].map(d => anio + d).forEach((c, i) => {
      const tarde = M.iso(M.sumarDias(M.aFechaLocal(c), 15));
      const nuevo = M.fechaCorteProrroga(c, tarde);
      const lp = M.liquidarProrroga({ id: 'q' + i, capital: CAP, tasa_aplicada: 0.20,
        fecha_corte: c, estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'bronce' }, tarde);
      db.prestamos.push({ id: 'q' + i, numero: i + 1, socioId: 's1', capital: CAP, costoPct: 20,
        fechaDesembolso: anio + '-0' + (i + 1) + '-01', cicloActual: nuevo, cicloPago: nuevo,
        pagado: true, fechaPagado: M.iso(M.sumarDias(M.aFechaLocal(nuevo), -1)),
        gananciaPago: COSTO, prorrogas: [lp.movimiento], abonosCapital: [], comprobantes: [],
        cobroRegistrado: true });
    });
    return { db: db, s: s };
  };

  test('EL NÚMERO DEL DEFECTO: ORO de oficio, pagando 15 días tarde cinco veces', () => {
    const { db, s } = carteraLavada();
    // Los cinco figuran "pagados en fecha": el corte se había movido al futuro.
    assert.equal(db.prestamos.filter(P.esPuntual).length, 5,
      'la prórroga los dejó a todos leyéndose puntuales');
    // Lo que salía con el criterio viejo (esPuntual a secas).
    let racha = 0;
    for (let i = db.prestamos.length - 1; i >= 0; i--) {
      if (P.esPuntual(db.prestamos[i])) racha++; else break;
    }
    /* 2-sep-2026: la escalera por contadores murió; el lavado ya no puede
       comprar nombre porque el nombre sale de PESOS, y los pesos de una
       cartera lavada son los que son. Se conserva la medición del cupo, que
       es la que vigila la plata. */
    const nivelViejo = 'oro';
    /* 5-ago-2026 — EL DEFECTO YA NO SE MIDE EN CUPO, y hay que decir por qué: el
       cupo dejó de depender del nivel (es la garantía, uno a uno), así que subir
       de nivel con trampa ya no abre un peso de crédito. Lo que seguía regalando
       era el ESCALÓN —y con él las prórrogas, que es lo único material que hoy
       da el nivel— y eso es lo que esta prueba fija. */
    /* 23-sep-2026 — 226.250 → 340.000 por decisión de Joan (80% en fecha y
       tarde; la mora NO genera garantía). A mano: cada crédito paga 40.000 de
       costo en la prórroga y 40.000 en el pago final = 64.000 de garantía; cinco
       son 320.000, más los 20.000 del cupón de datos de esta ficha. Los 30.000 de
       mora de cada prórroga van enteros a la empresa y no suman.
       26-sep-2026 — eso es desde el 27-sep (la cartera de 2027). Esta es de
       enero a mayo de 2026, y su mora conserva el 0,375 de entonces: 56.250
       más, 396.250. */
    assert.equal(M.cupoQuincenal(P.entradaGarantia(db, s), nivelViejo).cupo, 396250);
    assert.equal(M.cupoQuincenal(P.entradaGarantia(db, s), 'bronce').cupo, 396250,
      'con trampa o sin trampa, el cupo es el mismo: el nivel no lo mueve');
    const hoy = carteraLavada(2027);
    assert.equal(M.cupoQuincenal(P.entradaGarantia(hoy.db, hoy.s), 'bronce').cupo, 340000,
      'la misma trampa desde el 27-sep: la mora ya no deja nada');
    /* 2-sep-2026: hasta el premio de las prórrogas desapareció — Joan las
       igualó en 2 para todos, así que la trampa ya no regala NADA: ni cupo,
       ni nombre (sale de pesos), ni prórrogas. */
    assert.equal(M.prorrogasPermitidas(nivelViejo), 2);
    assert.equal(M.prorrogasPermitidas('bronce'), 2);
  });

  test('AHORA: ninguno cuenta para subir, y el socio se queda en aluminio', () => {
    const { db, s } = carteraLavada();
    assert.equal(db.prestamos.filter(P.esPuntualParaNivel).length, 0);
    const m = P.migrarSocio(db, s);
    assert.equal(m.garantia.pagados_a_tiempo, 0);
    assert.equal(m.garantia.racha, 0);
    /* 2-sep-2026: el nombre sale de los PESOS de la cartera lavada, no de
       contadores que la trampa pueda vestir.
       23-sep-2026 (decisión de Joan: 80% del COSTO PACTADO, pague cuando pague,
       y la mora íntegra a la empresa) — la cifra pasa de 226.250 a 340.000, a
       mano: cada crédito lavado pagó 40.000 de costo en la prórroga y 40.000 en
       el pago final, 80.000 × 0,80 = 64.000; por cinco, 320.000; más los 20.000
       de cupón de la ficha de mostrador. Los 30.000 de mora de cada prórroga NO
       suman: si esto da 460.000 (bronce), la mora de la prórroga volvió a
       acreditar garantía, y con ella la trampa vuelve a comprar un escalón.
       26-sep-2026 — eso vale para la mora pagada desde el 27-sep. Esta cartera
       es de enero a mayo: su mora conserva el 0,375 que ya dejaba (56.250), y
       queda en 396.250 — sigue en aluminio, que es lo que esta prueba protege. */
    assert.equal(m.garantia.total, 396250);
    assert.equal(m.garantia.nivel, M.nivelPorGarantia(396250));
    assert.equal(m.garantia.nivel, 'aluminio');
    assert.equal(M.cupoQuincenal(P.entradaGarantia(db, s), m.garantia.nivel).cupo, 396250);
    const hoy = carteraLavada(2027);
    const m27 = P.migrarSocio(hoy.db, hoy.s);
    assert.equal(m27.garantia.total, 340000, 'desde el 27-sep, la mora no suma');
    assert.equal(m27.garantia.nivel, 'aluminio');
    assert.equal(M.prorrogasPermitidas(m.garantia.nivel), 2,
      'todas las prórrogas son 2 desde el 2-sep: la trampa no regala ninguna');
  });

  test('NO SE LE QUITA NADA: lo que pagó le sigue sumando, crédito por crédito', () => {
    const { db, s } = carteraLavada();
    /* 5-ago-2026 §4-bis — el pago final de un crédito que se atrasó 15 días y se
       prorrogó NO acredita el factor completo aunque caiga dentro del corte
       nuevo: ese ciclo lo compró la prórroga, no es una quincena limpia. Los tres
       pagos de cada crédito acreditan a la mitad, y siguen acreditando: ni uno
       queda en cero, que es lo que la promesa protege. */
    /* 26-sep-2026 — cada crédito deja el 80% de sus dos pagos de costo (64.000)
       y la mora de su prórroga, que es de enero a mayo, conserva su 0,375
       (11.250): 75.250 por cinco. Ninguno queda en cero. */
    assert.equal(P.garantiaGanadaDe(db, s), 5 * (64000 + 11250));
    const porCredito = db.prestamos.map(P.garantiaGanadaCredito);
    porCredito.forEach(g => assert.ok(g > 0, 'a un crédito prorrogado no se le borra la garantía'));
    assert.equal(porCredito[0],
      M.acumularGarantia(COSTO, false)
      + M.garantiaDeMoraPagada(M.recargoPorMora(CAP, 15), db.prestamos[0].prorrogas[0].fecha)
      + M.acumularGarantia(COSTO, false));
    // Y el que NUNCA se atrasó cuenta como en fecha: la regla mira la mora, no
    // la prórroga. (Desde el 23-sep eso ya no mueve pesos: 0,80 en los dos.)
    const c = db.prestamos[0];
    assert.equal(P.estuvoEnMora(c, '2026-01-20'), true, 'este sí estuvo vencido');
    assert.equal(P.prorrogaAcreditaEnFecha({ ciclo: '2026-08-15', fecha: '2026-08-15',
      monto: COSTO, mora: 0, aTiempo: true }, { capital: CAP, cicloActual: '2026-08-31',
      prorrogas: [], abonosCapital: [] }), true);
  });

  /* 4-ago-2026 — ESTA PRUEBA SE INVENTABA EL DATO DE ENTRADA.
     Decía `s.nivelSocio = 'oro'` y comprobaba que el nivel no bajara. Pero
     `nivelSocio` NO LO ESCRIBE NADIE en todo el producto: ni el Panel, ni el
     puente, ni la app. O sea que la prueba pasaba con un campo que en la cartera
     real de Joan no existe, y por eso el defecto —el nivel BAJABA— vivió debajo
     de ella sin que nadie lo viera. Ahora el oro se GANA con historial, que es
     la única forma en que un socio de verdad puede llegar a tenerlo. */
  /* 2-sep-2026 — LA PROMESA «NUNCA BAJA» QUEDÓ DEROGADA por decisión de
     Joan: el nivel es el tramo de la garantía de HOY. Lo que esta prueba
     fija ahora es lo que SÍ sigue siendo verdad: atrasarse no baja el nivel,
     porque atrasarse NO RESTA GARANTÍA — pagar tarde suma menos, nunca quita. */
  test('atrasarse no baja el nivel, porque no resta garantía (2-sep-2026)', () => {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    // Cinco créditos limpios seguidos: 5 pagos a tiempo y racha 5 → ORO (§5).
    ['2026-01-15', '2026-01-31', '2026-02-15', '2026-02-28', '2026-03-15'].forEach((c, i) => {
      db.prestamos.push({ id: 'b' + i, numero: i + 1, socioId: 's1', capital: CAP, costoPct: 20,
        fechaDesembolso: M.iso(M.sumarDias(M.aFechaLocal(c), -12)), cicloActual: c, cicloPago: c,
        pagado: true, fechaPagado: c, gananciaPago: COSTO, prorrogas: [],
        abonosCapital: [], comprobantes: [], cobroRegistrado: true });
    });
    const antes = P.migrarSocio(db, s).garantia;
    assert.equal(antes.nivel, M.nivelPorGarantia(antes.total), 'el nombre sale de los pesos');
    assert.equal(s.nivelSocio, undefined, 'y sin que nadie le escriba ningún campo');

    // Ahora se atrasa tres veces seguidas: racha 0 y meses sin mora en cero.
    ['2026-03-31', '2026-04-15', '2026-04-30'].forEach((c, i) => {
      db.prestamos.push({ id: 'm' + i, numero: 6 + i, socioId: 's1', capital: CAP, costoPct: 20,
        fechaDesembolso: M.iso(M.sumarDias(M.aFechaLocal(c), -12)), cicloActual: c, cicloPago: c,
        pagado: true, fechaPagado: M.iso(M.sumarDias(M.aFechaLocal(c), 12)),
        gananciaPago: COSTO, prorrogas: [], abonosCapital: [], comprobantes: [],
        cobroRegistrado: true });
    });
    const m = P.migrarSocio(db, s);
    assert.equal(m.garantia.racha, 0, 'la racha de hoy sí se rompe');
    assert.ok(m.garantia.total > antes.total,
      'los pagos tardíos SUMARON garantía (menos, pero sumaron)');
    assert.ok(M.NIVELES.indexOf(m.garantia.nivel) >= M.NIVELES.indexOf(antes.nivel),
      'y por eso el nivel no pudo bajar: ' + antes.nivel + ' → ' + m.garantia.nivel);
    assert.equal(s.nivelSocio, undefined, 'el puente no escribe nada: es puro');
  });

  test('el nivel NO puede depender de un campo que nadie escribe', () => {
    // La prueba que faltaba: `nivelSocio` era el piso del nivel y ningún archivo
    // del producto lo escribe jamás. Si alguien vuelve a apoyarse en él, que
    // primero tenga que escribirlo de verdad.
    ['panel/crm.html', 'app/socio.html', 'app/puente.js'].forEach(f => {
      const src = fs.readFileSync(path.join(__dirname, '..', ...f.split('/')), 'utf8');
      assert.ok(!/\.nivelSocio\s*=[^=]/.test(src),
        f + ' escribe nivelSocio: si de verdad se persiste, esta prueba se cambia');
    });
    // Y el nivel sale igual sin él.
    /* 23-sep-2026: sigue siendo aluminio con el 80/20 de Joan — 340.000 de
       garantía, porque la mora de las prórrogas no suma. Si da bronce, no es
       este campo: es la mora de la prórroga acreditando otra vez. */
    const { db, s } = carteraLavada();
    assert.equal(s.nivelSocio, undefined);
    assert.equal(P.migrarSocio(db, s).garantia.nivel, 'aluminio');
  });

  test('el crédito limpio sigue subiendo igual de rápido', () => {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    ['2026-01-15', '2026-02-15'].forEach((c, i) => {
      db.prestamos.push({ id: 'l' + i, numero: i + 1, socioId: 's1', capital: CAP, costoPct: 20,
        fechaDesembolso: '2026-0' + (i + 1) + '-01', cicloActual: c, cicloPago: c,
        pagado: true, fechaPagado: c, gananciaPago: COSTO, prorrogas: [],
        abonosCapital: [], comprobantes: [], cobroRegistrado: true });
    });
    const m = P.migrarSocio(db, s);
    assert.equal(m.garantia.pagados_a_tiempo, 2);
    assert.equal(m.garantia.racha, 2);
    /* 2-sep-2026: dos pagos limpios de 200.000 dejan 60.000 de garantía —
       hierro todavía. El premio del limpio está en el ritmo: acumula al doble
       que el tardío, así que llega a cada tramo en la mitad de créditos. */
    assert.equal(m.garantia.nivel, M.nivelPorGarantia(m.garantia.total));
  });

  test('la regla vive en el motor y el puente la consulta, no la reescribe', () => {
    const PUENTE_SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'puente.js'), 'utf8');
    const i = PUENTE_SRC.indexOf('function esPuntualParaNivel(');
    assert.ok(i >= 0, 'el puente ya no expone el criterio de nivel');
    const cuerpo = PUENTE_SRC.slice(i, PUENTE_SRC.indexOf('\n  }', i));
    assert.match(cuerpo, /M\.cuentaComoPuntual/,
      'si el puente se escribe su propia versión, vuelven las dos verdades');
    /* Y los TRES contadores del nivel tienen que salir de UNA regla.
       5-ago-2026: hasta hoy esta prueba exigía tres llamadas a
       esPuntualParaNivel dentro de contadoresDeNivel, y eso era justamente la
       forma del defecto: cada contador con su propio criterio, y el guardián de
       la mora puesto en uno solo de los tres (meses_sin_mora), que es por lo que
       la racha y los pagos a tiempo premiaban al que no paga. Ahora la regla es
       estadoParaNivel —'gana' / 'rompe' / 'abierto'— y los tres contadores leen
       ese estado. Lo que se exige acá es eso: que ninguno se escriba su propio
       criterio de puntualidad ni de mora. */
    const j = PUENTE_SRC.indexOf('function contadoresDeNivel(');
    assert.ok(j >= 0, 'el puente ya no tiene un solo lugar donde se cuentan los pagos');
    const cont = PUENTE_SRC.slice(j, PUENTE_SRC.indexOf('\n  }', j));
    assert.match(cont, /estadoParaNivel/, 'los contadores dejaron de salir de la regla única');
    assert.ok(!/esPuntual/.test(cont),
      'un contador se escribió su propio criterio de puntualidad');
    assert.ok(!/estabaVencido/.test(cont),
      'un contador se escribió su propio guardián de mora: eso es el parche por requisito');
    const e = PUENTE_SRC.indexOf('function estadoParaNivel(');
    assert.ok(e >= 0, 'la regla única tiene que existir y tener nombre');
    const est = PUENTE_SRC.slice(e, PUENTE_SRC.indexOf('\n  }', e));
    assert.match(est, /esPuntualParaNivel/, 'la regla única consulta el criterio del motor');
    assert.match(est, /estuvoEnMora/, 'y la mora, que es la mitad que faltaba');
    // Y el nivel se deriva con nivelPorGarantia del motor, no con una tabla propia.
    const k = PUENTE_SRC.indexOf('function nivelDelSocio(');
    assert.ok(k >= 0);
    assert.match(PUENTE_SRC.slice(k, PUENTE_SRC.indexOf('\n  }', k)), /M\.nivelPorGarantia/);
  });
});

/* ==========================================================================
 * EL RECIBO QUE LE QUEDA AL SOCIO EN EL CELULAR — 4-ago-2026
 *
 * registrarProrroga movía p.cicloActual y RECIÉN DESPUÉS llamaba a
 * gestionar(id,'prorroga'). La plantilla resuelve {prorroga} con
 * totalProrroga(p) = costo + recargo, y el recargo ya valía cero porque el
 * ciclo se había movido al futuro.
 *
 * MEDIDO: capital 600.000, corte 30-jun, prórroga el 4-ago. El socio entrega
 * 330.000 y le llegaba "Listo Ana, ya registré tu prórroga de $120.000".
 * Faltaban 210.000. El confirm que veía Joan sí traía el número bueno.
 * ======================================================================== */

describe('el WhatsApp de la prórroga dice lo que el socio pagó (4-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const fnCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre);
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };
  const COP = n => '$' + Math.round(n || 0).toLocaleString('es-CO');
  // La función del Panel que decide el monto, ejecutándose de verdad.
  const varsDePlantilla = new Function('COP', 'PUENTE',
    fnCRM('ultimaProrroga') + '\n' + fnCRM('varsDePlantilla') +
    '\nreturn varsDePlantilla;')(COP, P);

  const CAP = 600000, CORTE = '2026-06-30', HOY = '2026-08-04';
  const r = M.liquidarProrroga(
    { id: 'x', capital: CAP, tasa_aplicada: 0.20, fecha_corte: CORTE,
      estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata' }, HOY);

  test('EL NÚMERO DEL DEFECTO: 330.000 pagados, 120.000 en el mensaje', () => {
    assert.equal(r.total_a_pagar, 330000, 'lo que el socio entrega');
    assert.equal(r.costo_prorroga, 120000, 'lo que decía el WhatsApp');
    assert.equal(r.recargo_mora, 210000);
    // Después de mover el ciclo, recalcular daba solo el costo: el corte nuevo
    // está en el futuro, así que la mora vale cero.
    assert.equal(M.recargoPorMora(CAP, M.diasDeMora(r.fecha_corte_nueva, HOY)), 0);
    assert.equal(330000 - 120000, 210000, 'lo que el mensaje se comía');
  });

  test('el monto sale de la prórroga GRABADA, no de recalcularla', () => {
    const p = { prorrogas: [r.movimiento], cicloActual: r.fecha_corte_nueva };
    assert.deepEqual(varsDePlantilla(p, 'prorroga'), { prorroga: COP(330000) });
    // Y sigue diciendo la verdad mañana, o cuando Joan reabra la gestión.
    assert.equal(varsDePlantilla(p, 'prorroga').prorroga, '$330.000');
  });

  test('en los OTROS mensajes {prorroga} sigue siendo lo que costaría prorrogar', () => {
    const p = { prorrogas: [r.movimiento], cicloActual: r.fecha_corte_nueva };
    assert.deepEqual(varsDePlantilla(p, 'venceHoy'), {},
      '"si no alcanzas, puedes dejar la prórroga de X" habla del futuro, no del pasado');
    assert.deepEqual(varsDePlantilla(p, 'moraTemprana'), {});
  });

  test('si se pasó a plan de pagos, el mensaje cita la entrada del plan', () => {
    const p = { prorrogas: [],
      planPagos: { entrada: { monto: 330000, mora: 210000, aTiempo: false }, cuotas: [] } };
    assert.equal(varsDePlantilla(p, 'prorroga').prorroga, '$330.000');
  });

  test('y un crédito sin prórrogas no inventa ningún monto', () => {
    assert.deepEqual(varsDePlantilla({ prorrogas: [] }, 'prorroga'), {});
    assert.deepEqual(varsDePlantilla(null, 'prorroga'), {});
  });

  test('aplicarVars respeta el monto que le llega, y gestionar se lo pasa', () => {
    const av = fnCRM('aplicarVars');
    assert.match(av, /e\.prorroga!=null\?e\.prorroga:/,
      'volvió a recalcular {prorroga} ignorando lo que se cobró');
    assert.match(fnCRM('gestionar'), /varsDePlantilla\(p,plantKey\)/,
      'el mensaje que se manda no está pidiendo el monto real');
    assert.match(fnCRM('recalcGestion'), /varsDePlantilla\(p,k\)/,
      'al cambiar de plantilla en el desplegable volvía el número viejo');
  });
});

/* ==========================================================================
 * ABONAR EL CAPITAL MENOS UN PESO BORRABA TODA LA DEUDA — 4-ago-2026
 *
 * El costo de la quincena (PUENTE.K) y el recargo del 1% diario salen los dos
 * del capital VIGENTE. Un abono a capital baja ese capital, y con él bajaban
 * las dos cuentas HACIA ATRÁS.
 *
 * MEDIDO: 200.000 de capital, corte 15-jul, cobro el 4-ago (20 días de mora).
 * Costo 40.000 + recargo 40.000 = 80.000 de ganancia. Abonando 199.999 el
 * capital queda en 1 peso: el costo pasa a 1 × 20% = 0,2 → 0 y el recargo a
 * 1% × 1 × 20 = 0,2 → 0. El crédito seguía ABIERTO y ya no debía nada. Joan
 * pasaba de cobrar 80.000 a cobrar CERO. Y el alert de la propia pantalla
 * decía "abona un peso menos": el defecto venía con instrucciones.
 *
 * El arreglo no prohíbe el abono: cada abono CONGELA lo ya causado (costo del
 * ciclo, recargo corrido y a qué corte pertenecen). Lo causado ya está causado.
 * ======================================================================== */

describe('lo causado no depende de cuánto capital quede después (4-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const fnCRM = nombre => {
    const i = CRM.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, 'crm.html ya no declara ' + nombre + ': revisá quién lo usa');
    const j = CRM.indexOf('\nfunction ', i + 1);
    return CRM.slice(i, j < 0 ? CRM.length : j);
  };
  /* Las funciones del Panel, ejecutándose de verdad contra el motor y el puente.
     5-ago-2026: la lista se acortó porque el Panel dejó de tener copia propia de
     causadoDelCiclo y moraPorDias. Ahora todo entra por liqCredito, que es
     PUENTE.liquidarCiclo — la misma cuenta que la app le muestra al socio. */
  const panel = new Function('MotorReglas', 'PUENTE',
    ['isoLocal', 'hoy0', 'hoyISO', 'capitalActual', 'K',
     'capitalDelCiclo', 'cuotasPlan', 'cuotaPlan', 'tienePlan',
     'moraDe', 'totalCiclo', 'diasMora', 'liqCredito']
      .map(fnCRM).join('\n') +
    '\nreturn {K:K, moraDe:moraDe, totalCiclo:totalCiclo,' +
    ' liqCredito:liqCredito, capitalActual:capitalActual};')(M, P);

  const CAP = 200000, CORTE = '2026-07-15', COBRO = '2026-08-04';   // 20 días
  const dia = n => M.iso(new Date(2026, 6, 15 + n));   // n días después del corte
  const credito = () => ({ id: 'x', socioId: 'a', capital: CAP, costoPct: 20,
    fechaDesembolso: '2026-07-01', cicloActual: CORTE, pagado: false,
    prorrogas: [], abonosCapital: [], comprobantes: [] });

  /* El abono tal como lo graba abonarCapital: una sola liquidación, la del
     puente, congelada ANTES de tocar el capital. `dias` son los días de mora
     que llevaba el crédito ese día, y el abono queda fechado ESE día — que es
     lo que hace el Panel de verdad, y lo que después recorre moraDelCiclo. */
  const abonar = (p, monto, dias) => {
    const f = dia(dias), liq = panel.liqCredito(p, f);
    p.abonosCapital.push({ fecha: f, monto: monto, ciclo: p.cicloActual,
      costoCausado: liq.costo, moraCausada: liq.recargo_mora,
      diasMoraCausada: liq.dias_mora });
    return p;
  };

  test('EL NÚMERO DEL DEFECTO: 80.000 de ganancia contra 0', () => {
    assert.equal(M.diasDeMora(CORTE, COBRO), 20);
    const limpio = panel.liqCredito(credito(), COBRO);
    assert.equal(limpio.costo, 40000, 'el 20% de la quincena');
    assert.equal(limpio.recargo_mora, 40000, '1% diario × 20 días');
    assert.equal(limpio.costo_total_pagado, 80000, 'la ganancia de Joan');
    assert.equal(limpio.total_a_pagar, 280000);

    // Cómo quedaba ANTES: el capital en 1 peso arrastraba las dos cuentas.
    assert.equal(M.recargoPorMora(1, 20), 0, '1% × 1 peso × 20 días redondea a 0');
    assert.equal(Math.round(1 * 20 / 100), 0, 'y el 20% de 1 peso, también');
    /* 5-ago-2026 — acá esta prueba certificaba el defecto: P.K devolvía 0,2.
       El costo del ciclo se causó el día que el ciclo empezó, sobre el capital
       que se debía ESE día, y ningún abono posterior lo puede bajar. */
    const conAbono = credito();
    conAbono.abonosCapital.push({ fecha: COBRO, monto: CAP - 1 });
    assert.equal(P.K(conAbono), 40000,
      'el costo del ciclo ya no sale del capital que QUEDA');
    assert.equal(P.capitalActual(conAbono), 1, 'y el capital sí baja, como debe');
  });

  test('ABONANDO EL CAPITAL MENOS UN PESO ya no se borra nada', () => {
    const p = abonar(credito(), CAP - 1, 20);
    assert.equal(panel.capitalActual(p), 1, 'el capital sí baja: eso está bien');
    const liq = panel.liqCredito(p, COBRO);
    assert.equal(liq.capital, 1);
    assert.equal(liq.costo, 40000, 'el costo de la quincena ya estaba causado');
    assert.equal(liq.recargo_mora, 40000, 'y los 20 días de recargo, también');
    assert.equal(liq.costo_total_pagado, 80000, 'Joan cobra sus 80.000');
    assert.equal(liq.total_a_pagar, 80001);
    // Y la cuenta cierra: el abono más lo que queda es la deuda entera.
    assert.equal((CAP - 1) + liq.total_a_pagar, 280000);
  });

  test('el crédito abierto tampoco MUESTRA cero: la cola dice lo mismo', () => {
    const p = abonar(credito(), CAP - 1, 20);
    assert.equal(panel.K(p), 40000);
    assert.equal(panel.liqCredito(p, COBRO).recargo_mora, 40000);
    assert.equal(panel.liqCredito(p, COBRO).total_a_pagar, 80001);
    // Y la cifra que pinta la cola sale del mismo paquete, no de otra suma.
    assert.equal(panel.totalCiclo(p), panel.liqCredito(p).total_a_pagar);
    assert.equal(panel.moraDe(p), panel.liqCredito(p).recargo_mora);
  });

  test('un abono PARCIAL: no borra lo corrido y no cobra mora sobre lo devuelto', () => {
    // Abona 100.000 el día 20 y salda el día 30.
    const p = abonar(credito(), 100000, 20);
    const liq = panel.liqCredito(p, '2026-08-14');
    assert.equal(liq.dias_mora, 30);
    assert.equal(liq.costo, 40000, 'el costo del ciclo no baja al bajar el capital');
    assert.equal(liq.recargo_mora, 50000,
      '40.000 congelados + 1% × 100.000 × los 10 días que faltaban');
    assert.equal(liq.total_a_pagar, 190000);
    // Sin abonar habría debido 300.000 el día 30. Pagando 100.000 el día 20
    // paga 290.000 en total: los 10.000 que se ahorró son EXACTAMENTE la mora
    // de esos 100.000 durante los 10 días que ya no los debía.
    assert.equal(panel.liqCredito(credito(), '2026-08-14').total_a_pagar, 300000);
    assert.equal(100000 + liq.total_a_pagar, 290000);
    assert.equal(300000 - 290000, M.recargoPorMora(100000, 10));
  });

  test('LA PREGUNTA DE ORO: ¿se puede salir ganando por no pagar?', () => {
    // Barrido: cualquier abono, cualquier día del abono, cualquier día de cobro.
    // Pagar antes NUNCA puede salir más caro que no pagar, y un abono NUNCA
    // puede dejar cobrado menos que lo ya causado el día en que se abonó.
    let pares = 0;
    for (let abono = 1000; abono < CAP; abono += 1000) {
      for (let dAbono = 0; dAbono <= 30; dAbono += 5) {
        const p = abonar(credito(), abono, dAbono);
        const causado = CAP + 40000 + M.recargoPorMora(CAP, dAbono);
        for (let dCobro = dAbono; dCobro <= 60; dCobro += 5) {
          const f = M.iso(new Date(2026, 6, 15 + dCobro));
          const conAbono = abono + panel.liqCredito(p, f).total_a_pagar;
          const sinAbono = panel.liqCredito(credito(), f).total_a_pagar;
          pares++;
          assert.ok(conAbono <= sinAbono + 1,
            'abonar salía más caro que no abonar (' + abono + ' el día ' + dAbono + ')');
          assert.ok(conAbono >= causado - 1,
            'abonando ' + abono + ' el día ' + dAbono + ' se borró parte de lo ya causado');
        }
      }
    }
    assert.ok(pares > 5000, 'el barrido se quedó corto: ' + pares);
  });

  test('la ganancia de Joan nunca baja de la que ya estaba causada', () => {
    [1, 100, 5000, 50000, 100000, 150000, 199000, 199998, 199999].forEach(abono => {
      const p = abonar(credito(), abono, 20);
      assert.ok(panel.liqCredito(p, COBRO).costo_total_pagado >= 80000,
        'abonando ' + abono + ' se evaporó parte de los 80.000');
    });
  });

  test('cuando el ciclo se mueve, lo congelado se queda en el corte viejo', () => {
    // La prórroga ya cobró costo + recargo de ese corte: arrastrarlo al corte
    // nuevo sería cobrarlo dos veces.
    const p = abonar(credito(), 100000, 20);
    assert.equal(panel.K(p), 40000, 'mientras el corte es el viejo, manda lo causado');
    /* 5-ago-2026 — el ciclo se mueve REGISTRANDO LA PRÓRROGA, que es lo que
       hace registrarProrroga(): mover `cicloActual` a mano y no dejar el hecho
       escrito era un estado que la cartera real nunca tiene, y ahora el costo
       del ciclo nuevo se deduce de CUÁNDO empezó ese ciclo. */
    p.prorrogas.push({ fecha: COBRO, ciclo: CORTE, monto: 80000, mora: 40000,
                       aTiempo: false, diasMora: 20, nuevoCiclo: '2026-08-15' });
    p.cicloActual = '2026-08-15';
    assert.equal(P.causadoDelCiclo(p).tiene, false);
    assert.equal(panel.K(p), 20000, 'el corte nuevo cuesta el 20% de lo que queda');
    assert.equal(panel.liqCredito(p, '2026-08-20').recargo_mora,
      M.recargoPorMora(100000, 5), 'el 1% del corte NUEVO, sobre lo que quedó');
  });

  /* 5-ago-2026 — LA DIVERGENCIA QUE FALTABA CERRAR.
     Un abono VIEJO (sin costoCausado/moraCausada) no tiene nada congelado, así
     que hasta ayer el Panel corría el 1% diario sobre el capital que QUEDÓ desde
     el día cero: 100.000 × 1% × 20 = 20.000, y le regalaba 5.000 al día. La app
     del socio, que ya preguntaba al puente, decía 25.000. Ahora los dos dicen
     25.000, que es lo que de verdad corrió: 200.000 durante los 5 días que se
     debían enteros, y 100.000 durante los 15 que siguieron.
     No se le quita nada al socio (el costo del ciclo no se mueve) y no se le
     regala nada (los días que corrieron sobre el capital entero, corrieron). */
  test('los abonos VIEJOS: el recargo se recorre tramo por tramo', () => {
    const p = credito();
    p.abonosCapital.push({ fecha: '2026-07-20', monto: 100000 });
    assert.equal(P.causadoDelCiclo(p).tiene, false, 'no hay nada congelado');
    assert.equal(panel.K(p), 40000, 'el costo del ciclo no depende del abono');
    assert.equal(panel.liqCredito(p, COBRO).recargo_mora, 25000,
      '1% × 200.000 × 5 días + 1% × 100.000 × 15 días');
    assert.equal(M.recargoPorMora(CAP, 5) + M.recargoPorMora(100000, 15), 25000);
    // Lo que decía el Panel viejo, y por qué era un regalo de 5.000.
    assert.equal(M.recargoPorMora(100000, 20), 20000);
    // Y las cuotas del plan de pagos, que también empujan a abonosCapital, no
    // se cuelan: no traen `ciclo`.
    const q = credito();
    q.abonosCapital.push({ fecha: '2026-07-20', monto: 50000, cuotaPlan: 1 });
    assert.equal(P.causadoDelCiclo(q).tiene, false);
    // Un crédito legado tiene que CARGAR, no reventar: sin abonos, sin
    // prórrogas y sin plan, la cuenta es la de siempre.
    const viejo = { id: 'v', capital: CAP, costoPct: 20, cicloActual: CORTE,
                    fechaDesembolso: '2026-07-01', pagado: false };
    assert.equal(panel.liqCredito(viejo, COBRO).total_a_pagar, 280000);
  });

  test('con el capital en cero (dato sucio) lo causado se sigue debiendo', () => {
    // Con el capital en cero no queda capital que liquidar, pero lo YA CAUSADO
    // se sigue debiendo; antes esta rama devolvía CEROS y borraba la deuda de
    // un crédito abierto.
    const p = credito();
    p.abonosCapital.push({ fecha: COBRO, monto: CAP, ciclo: CORTE,
      costoCausado: 40000, moraCausada: 40000, diasMoraCausada: 20 });
    const liq = panel.liqCredito(p, COBRO);
    assert.equal(liq.capital, 0);
    assert.equal(liq.costo, 40000);
    assert.equal(liq.recargo_mora, 40000);
    assert.equal(liq.total_a_pagar, 80000);
    /* 26-sep-2026: el costo al 80%, y la mora solo porque este cobro es del
       4-ago (antes del 27-sep conserva su 0,375; desde ese día no deja nada). */
    assert.equal(liq.garantia_generada,
      M.acumularGarantia(40000, false) + M.garantiaDeMoraPagada(40000, COBRO),
      'y le deja garantía al socio: pagó tarde, pero pagó');
  });

  test('EL MOTOR: el recargo ya causado no se recalcula', () => {
    assert.equal(typeof M.recargoPorMoraDesde, 'function',
      'la regla vive en el motor, no en una multiplicación del Panel');
    assert.equal(M.recargoPorMoraDesde(40000, 20, 1, 20), 40000, 'nada nuevo corrió');
    assert.equal(M.recargoPorMoraDesde(40000, 20, 100000, 30), 50000);
    assert.equal(M.recargoPorMoraDesde(0, 0, CAP, 20), M.recargoPorMora(CAP, 20),
      'sin nada causado es el 1% diario de siempre');
    assert.equal(M.recargoPorMoraDesde(40000, 20, 100000, 10), 40000,
      'cobrar antes del día del abono no descuenta lo causado');
    // Y entra por liquidarCredito, que es por donde cobra el Panel.
    const liq = M.liquidarCredito({ capital: 1, costo: 40000, fecha_corte: CORTE },
      COBRO, { recargoCausado: 40000, diasCausados: 20 });
    assert.equal(liq.recargo_mora, 40000);
    assert.equal(liq.total_a_pagar, 80001);
    // Sin las opciones, el motor sigue contestando como siempre.
    assert.equal(M.liquidarCredito({ capital: 1, costo: 0, fecha_corte: CORTE }, COBRO)
      .total_a_pagar, 1);
  });

  /* ------------------------------------------------------------------------
     LA PUERTA DE AL LADO. Tapar el cobro no alcanzaba: la PRÓRROGA cobraba
     capital × tasa y 1% × capital, o sea CERO sobre el peso que quedaba, y al
     correr el corte lo congelado dejaba de aplicar (pertenece al corte viejo).
     Abonar 199.999 → prorrogar por $0 → los 80.000 desaparecían igual, un
     movimiento más allá. Es exactamente el patrón que ya pasó cuatro veces en
     este archivo: se cierra un camino por donde se pierde plata y se abre otro
     por donde se regala. -------------------------------------------------- */

  test('LA PUERTA DE AL LADO: la prórroga tampoco puede costar $0', () => {
    const panelPr = new Function('MotorReglas', 'PUENTE', 'DB',
      ['isoLocal', 'hoy0', 'hoyISO', 'capitalActual', 'K', 'liqCredito',
       'capitalDelCiclo', 'cuotasPlan', 'cuotaPlan', 'tienePlan',
       'moraDe', 'diasMora', 'migrarSocio', 'creditoMotor', 'liqProrroga']
        .map(fnCRM).join('\n') +
      '\nreturn liqProrroga;')(M, P,
        { socios: [{ id: 'a', nombre: 'Ana' }], prestamos: [], respaldados: [] });

    const p = abonar(credito(), CAP - 1, 20);
    const pr = panelPr(p, COBRO);
    assert.equal(pr.costo_prorroga, 40000, 'el costo del ciclo ya estaba causado');
    assert.equal(pr.recargo_mora, 40000, 'y los 20 días de recargo, también');
    assert.equal(pr.total_a_pagar, 80000, 'antes eran $0 y el corte se movía gratis');
    assert.ok(pr.fecha_corte_nueva > CORTE, 'y sí mueve el corte, como siempre');
    /* 26-sep-2026: el costo al 80%; el recargo, porque esta prórroga es del
       4-ago, conserva su 0,375. Desde el 27-sep el recargo no deja nada. */
    assert.equal(pr.garantia_generada,
      M.acumularGarantia(40000, false) + M.garantiaDeMoraPagada(40000, COBRO),
      'el costo y la mora de antes del 27-sep: se pagó, pero se pagó tarde');
    // Sin abonos de por medio, la prórroga contesta lo de siempre.
    assert.equal(panelPr(credito(), COBRO).total_a_pagar, 80000);
  });

  test('EL MOTOR: liquidarProrroga acepta el costo y el recargo ya causados', () => {
    const base = { id: 'x', capital: 1, tasa_aplicada: 0.20, fecha_corte: CORTE,
      estado: 'en_mora', prorrogas_usadas: 0, nivel_socio: 'plata' };
    const sin = M.liquidarProrroga(base, COBRO);
    assert.equal(sin.total_a_pagar, 0, 'la cuenta cruda sobre 1 peso: cero');
    const con = M.liquidarProrroga(Object.assign({}, base, { costo: 40000 }), COBRO,
      { recargoCausado: 40000, diasCausados: 20 });
    assert.equal(con.costo_prorroga, 40000);
    assert.equal(con.recargo_mora, 40000);
    assert.equal(con.total_a_pagar, 80000);
    assert.equal(con.movimiento.monto, 80000, 'y así queda grabado el movimiento');
    assert.equal(con.movimiento.mora, 40000, 'con el recargo aparte, como siempre');
    // El costo dado no cambia nada cuando no hay abonos: capital × tasa.
    assert.equal(M.liquidarProrroga(Object.assign({}, base,
      { capital: CAP, costo: 40000 }), COBRO).total_a_pagar,
      M.liquidarProrroga(Object.assign({}, base, { capital: CAP }), COBRO).total_a_pagar);
  });

  test('abonarCapital congela ANTES de empujar el abono', () => {
    const F = fnCRM('abonarCapital');
    const iCongela = F.indexOf('costoCausado');
    const iPush = F.indexOf('abonosCapital.push');
    assert.ok(iCongela > iPush, 'el congelado va dentro del propio push');
    assert.match(F, /ciclo:p\.cicloActual/, 'sin el corte no se sabe a qué ciclo pertenece');
    /* 5-ago-2026 — los tres congelados salen de UNA sola liquidación del
       puente. Calculados por separado podían caer en dos días distintos y
       guardar un recargo que no correspondía a los días guardados. */
    /* 8-sep-2026 — la fecha es la que Joan escribió en la hoja de cobro
       (abonarCapital(id, fecha)); sin ella, la hoja decía la mora de un día y el
       abono se congelaba con la de hoy. Los tres congelados siguen saliendo de
       UNA sola liquidación, a esa fecha. */
    assert.match(F, /const hoy=fecha\|\|hoyISO\(\),\s*liq=liqCredito\(p,hoy\)/);
    assert.match(F, /costoCausado:liq\.costo/);
    assert.match(F, /moraCausada:liq\.recargo_mora/);
    assert.match(F, /diasMoraCausada:liq\.dias_mora/);
    // Y sigue en pie el `return` del 3-ago.
    const iRet = F.indexOf('return;', F.indexOf('¿Marcar como pagado el ciclo completo?'));
    assert.ok(iRet >= 0 && iRet < iPush);
  });

  test('EL ALERT YA NO ENSEÑA LA JUGADA', () => {
    const F = fnCRM('abonarCapital');
    assert.ok(!/un peso menos/.test(F),
      'el aviso le explicaba al usuario cómo borrar la deuda');
    assert.ok(!/borraría el costo del ciclo/.test(F),
      'y describía el premio de hacerlo');
    assert.match(F, /No registré nada/, 'pero sigue diciendo por qué no pasó nada');
    assert.match(F, /Pagó todo/, 'y por dónde es');
    // En todo el Panel, no solo en esta función.
    assert.ok(!/abona un peso menos/i.test(CRM));
  });
});

/* ==========================================================================
 * UNA SOLA VOZ EN LAS DOCE PLANTILLAS — 4-ago-2026
 *
 * Cinco hablaban en plural y siete en singular, y no son grupos separados: se
 * entrelazan dentro del mismo crédito. En 48 horas al socio le llegaba
 * "Te escribimos 🙂 tu pago es el 15" → "espero que estés muy bien… me avisas
 * y entre los dos lo cuadramos" → "Te recuerdo que hoy es tu pago". Tres
 * mensajes, dos remitentes.
 *
 * Queda el PLURAL: es lo que ya eligieron las correcciones del 3 y 4 de agosto
 * y lo que habla socio.html, y es lo único que sigue siendo verdad el día que
 * conteste alguien que no sea Joan. Y "Tu obligación de $X" se va: es jerga de
 * cobranza bancaria, justo lo que este producto no quiere sonar.
 * ======================================================================== */

describe('las plantillas hablan con una sola voz (4-ago-2026)', () => {

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const DEF = CRM.slice(CRM.indexOf('const PLANTILLAS_DEF'),
                        CRM.indexOf('let _fechasMigradas'));
  const mensajes = () => (DEF.match(/m:'((?:[^'\\]|\\.)*)'/g) || [])
    .map(s => s.slice(3, -1));
  const plantilla = k => {
    const i = DEF.indexOf('\n  ' + k + ':{');
    assert.ok(i >= 0, 'no encontré la plantilla ' + k);
    return DEF.slice(i).match(/m:'((?:[^'\\]|\\.)*)'/)[1];
  };
  const VOZ = new Function(CRM.slice(CRM.indexOf('const VOZ_UNICA=['),
                                     CRM.indexOf('const PLANTILLAS_DEF')) +
                           '\nreturn VOZ_UNICA;')();
  const migrar = t => VOZ.reduce((s, r) => s.replace(r[0], r[1]), t);

  test('son diecisiete y ninguna dice "obligación"', () => {
    /* El número sube cuando se agrega una plantilla, y a propósito rompe la
       prueba cuando pasa: quien agregue una tiene que leer esta batería antes
       de escribirla. La decimotercera es la del código de acceso (10-ago-2026);
       la decimocuarta, el enlace corregido (28-ago-2026); la decimoquinta, el acuerdo de prórroga (29-ago-2026) — leída y pasada por
       esta batería, como manda el comentario de arriba.
       La decimosexta es el recibo del abono + prórroga (abonoProrroga,
       3-oct-2026): «recibimos tu abono… cualquier cosa nos cuentas». Leída
       contra esta batería: plural, con «nosotros» de remitente, sin
       «obligación» y sin ninguna de las construcciones en singular.
       7-oct-2026 — quedan QUINCE: la del código de acceso pasó a ser «Cómo
       entrar a la app» (comoEntrar: celular y contraseña) y la del enlace
       corregido se fue con los códigos. Leída contra esta batería: «Ya puedes
       ver tus números… Cuando confirmemos que eres tú», plural y sin
       «obligación».
       8-oct-2026 — DIECISÉIS: el aviso de la responsable nueva
       (cambioResponsable: «desde el 8 de octubre de 2026, la responsable de tus
       datos es NEXECO S.A.S.»). Leída contra esta batería: «Te escribimos…
       Cualquier duda nos cuentas», plural, sin «obligación», sin singular y sin
       ninguna dirección pegada.
       31-oct-2026 — DIECISIETE: el aviso de un crédito cerrado con «Se lo
       perdoné» sin devolver todo el capital (cierre: «Te confirmamos que tu
       crédito quedó cerrado: de ese crédito ya no nos debes nada»), que
       reemplaza al recibo de «gracias por tu cumplimiento» cuando no hubo
       pago. Leída contra esta batería: plural («confirmamos», «nos debes»,
       «nos cuentas»), sin «obligación», sin singular, sin la marca y sin
       ninguna dirección pegada.
       23-nov-2026 — DIECIOCHO: la bienvenida de un crédito a cuotas
       (bienvenidaCuotas: «Ya te quedó entregado tu crédito de {monto}. Lo pagas
       en {n_cuotas} cuotas: … Aquí estamos para acompañarte»), que dice todas
       las cuotas y no solo la primera. Leída contra esta batería: plural
       («estamos»), sin «obligación», sin singular, sin la marca y sin ninguna
       dirección pegada. El título de la prueba se quedó en «diecisiete». */
    assert.equal(mensajes().length, 18, 'cambió el número de plantillas: revisá la voz');
    // En ninguna plantilla recomendada, y en ningún texto que le llegue al
    // socio. La palabra solo puede quedar viva en la regla que la borra.
    mensajes().forEach(m => assert.ok(!/obligaci[oó]n/i.test(m),
      'jerga de cobranza bancaria: en la app del socio se dice "tu pago" — ' + m.slice(0, 60)));
    assert.equal(migrar('Tu obligación de {saldo} sigue pendiente'),
      'Tu pago de {saldo} sigue pendiente', 'y la guardada también se corrige');
    assert.match(plantilla('mora'), /Tu pago de \{saldo\} sigue pendiente/);
  });

  test('NINGUNA habla en singular', () => {
    // Las construcciones exactas que traían las siete plantillas en singular.
    const singular = [
      /\bespero que est[ée]s\b/i, /\bme avisas y entre los dos\b/i,
      /\bte recuerdo que\b/i, /\bquer[ií]a saber c[óo]mo va\b/i,
      /\baqu[íi] estoy para apoyarte\b/i, /\bquiero ayudarte\b/i,
      /\bcu[ée]ntame\b/i, /\baqu[íi] me tienes\b/i, /\bregistr[ée] tu\b/i,
      /\bavisarme\b/i, /\bme cuentas\b/i, /\bte aviso cuando\b/i,
      /\bquedo pendiente\b/i
    ];
    mensajes().forEach(m => singular.forEach(re => {
      assert.ok(!re.test(m), 'volvió el singular (' + re + '): ' + m.slice(0, 80));
    }));
  });

  test('y todas tienen a "nosotros" de remitente', () => {
    mensajes().forEach(m => {
      assert.ok(/(?:amos|emos|imos)\b|\bnos\b|\bnuestr/i.test(m),
        'esta no dice quién escribe: ' + m.slice(0, 80));
    });
  });

  test('las que ya estaban en plural no se tocaron', () => {
    assert.match(plantilla('recordatorio2'), /Te escribimos/);
    assert.match(plantilla('bienvenida'), /te recordamos/);
    assert.match(plantilla('historial'), /Te compartimos/);
    assert.match(plantilla('invitacion'), /te escribimos/);
    assert.match(plantilla('recordatorioRespaldado'), /Te escribimos/);
  });

  test('LO QUE JOAN TENGA GUARDADO: la migración lo lleva al mismo texto', () => {
    const VIEJAS = {
      recordatorio1: 'Hola {nombre}, espero que estés muy bien. Mañana {fecha_pago} es tu pago de {saldo}. Si necesitas algo, me avisas y entre los dos lo cuadramos con gusto.',
      venceHoy: 'Hola {nombre}, ¿cómo estás hoy? Te recuerdo que hoy es tu pago de {saldo}. Si no alcanzas a cubrir todo, no te preocupes: puedes dejar la prórroga de {prorroga} y seguimos en la otra quincena. Quedo pendiente para lo que necesites.',
      moraTemprana: 'Hola {nombre}, espero que estés bien. Tu pago de {saldo} quedó pendiente desde el {fecha_pago} y quería saber cómo va todo por allá. ¿Lo coordinamos hoy con calma? Si te sirve, también puedes dejar la prórroga de {prorroga}. Aquí estoy para apoyarte.',
      mora: 'Hola {nombre}, ¿cómo has estado? Tu obligación de {saldo} sigue pendiente ({dias_mora} días) y de verdad quiero ayudarte a resolverlo. Cuéntame cómo está tu situación y buscamos juntos un acuerdo que te sirva. Lo importante eres tú.',
      recibo: '¡Recibido, {nombre}! Tu pago quedó registrado. De corazón, muchas gracias por tu cumplimiento y por la confianza. Cuando necesites, aquí me tienes 🙂',
      prorroga: 'Listo {nombre}, ya registré tu prórroga de {prorroga}, no te preocupes por nada. Tu pago de {saldo} pasa tranquilo para la quincena del {fecha_pago}. Gracias por avisarme; cualquier cosa me cuentas.',
      reciboRespaldado: '¡Recibido, {nombre}! Ya quedó registrada tu cuota {n} de {plazo} por {cuota}. Gracias por tu cumplimiento 🙂 Te aviso cuando se acerque la siguiente.'
    };
    Object.keys(VIEJAS).forEach(k => {
      assert.equal(migrar(VIEJAS[k]), plantilla(k),
        'la plantilla guardada de ' + k + ' no llega al texto nuevo');
      assert.equal(migrar(migrar(VIEJAS[k])), migrar(VIEJAS[k]),
        'la migración de ' + k + ' no es idempotente: cada carga la volvería a tocar');
      assert.equal(migrar(plantilla(k)), plantilla(k),
        'correrla sobre el texto nuevo lo cambia otra vez');
    });
  });

  test('y lo que Joan escribió DE SU PUÑO Y LETRA no se pisa', () => {
    const suyas = [
      'Hola {nombre}, paso el martes por tu casa. Me avisas si no estás.',
      'Vecino, espero que te sirva la platica. Cualquier cosa por acá.',
      'Don {nombre}, le recuerdo el favor que quedamos.',
      '{nombre}, ya registré la consignación que me mandó.'
    ];
    suyas.forEach(t => assert.equal(migrar(t), t, 'le pisó un texto suyo: ' + t));
  });

  test('la migración corre en cargar(), donde ya corren las otras tres', () => {
    const CARGAR = CRM.slice(CRM.indexOf('function cargar()'),
                             CRM.indexOf('function nextNumCliente'));
    assert.match(CARGAR, /VOZ_UNICA\.forEach/,
      'arreglar PLANTILLAS_DEF no alcanza: lo del disco le gana a lo recomendado');
  });
});

/* ==========================================================================
 * EL NIVEL SALE DE LA GARANTÍA Y EL PAQUETE LO LLEVA (2-sep-2026)
 *
 * Aquí vivía «el nivel es un máximo histórico y nunca baja», con su
 * recorrido por instantes. Joan derogó la promesa el 2-sep: el nivel es el
 * tramo de la garantía de HOY — y puede bajar si la garantía baja. Estas
 * pruebas fijan la naturaleza nueva y la única desigualdad que sobrevive de
 * la vieja: la puntualidad paga EN PESOS, así que a igual capital el puntual
 * nunca queda con menos nombre que el tardío.
 * ======================================================================== */

describe('el nivel sale de la garantía y el paquete lo lleva (2-sep-2026)', () => {

  const CAP = 200000, COSTO = 40000;
  const socio = () => ({ id: 's1', numero: 1, nombre: 'Ana', cedula: '123456',
    telefono: '3001112222', whatsappIgual: true, referencia: { nombre: '', telefono: '' },
    gestiones: [], ajusteGarantia: 0 });
  const dbVacia = s => ({ socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} });
  const cerrado = (id, n, corte, pagado, extra) => Object.assign({
    id: id, numero: n, socioId: 's1', capital: CAP, costoPct: 20,
    fechaDesembolso: M.iso(M.sumarDias(M.aFechaLocal(corte), -12)),
    cicloActual: corte, cicloPago: corte, pagado: true, fechaPagado: pagado || corte,
    gananciaPago: COSTO, prorrogas: [], abonosCapital: [], comprobantes: [],
    cobroRegistrado: true }, extra || {});
  const diezLimpios = () => {
    const s = socio(), db = dbVacia(s);
    let d = M.aFechaLocal('2026-01-15');
    for (let i = 0; i < 10; i++) {
      db.prestamos.push(cerrado('q' + i, i + 1, M.iso(d)));
      d = M.aFechaLocal(M.calcularFechaCorte(d));
    }
    return { db, s };
  };

  test('el paquete deriva el nivel del TOTAL, con la tabla del motor', () => {
    const { db, s } = diezLimpios();
    const g = P.migrarSocio(db, s).garantia;
    assert.equal(g.nivel, M.nivelPorGarantia(g.total),
      'el puente y el motor tienen que decir el mismo nombre');
    assert.ok(M.NIVELES.includes(g.nivel));
  });

  test('el socio sin nada no revienta y arranca en hierro', () => {
    const s = socio();
    const g = P.migrarSocio(dbVacia(s), s).garantia;
    assert.equal(g.nivel, 'hierro');
    assert.equal(g.total >= 0, true);
  });

  test('LA DEROGACIÓN, PROBADA: si la garantía baja, el nivel baja', () => {
    /* Es la decisión explícita de Joan y hay que poder verla en una prueba:
       un ajuste manual negativo (crm lo ofrece) tumba el total, y el título
       sigue al total. Si esto empieza a fallar, alguien devolvió el piso. */
    const { db, s } = diezLimpios();
    const antes = P.migrarSocio(db, s).garantia;
    s.ajusteGarantia = -(antes.total - 50000);   // lo deja en ~50.000
    const despues = P.migrarSocio(db, s).garantia;
    assert.ok(despues.total < antes.total);
    assert.equal(despues.nivel, 'hierro',
      'la garantía bajó a ' + despues.total + ' y el nivel tiene que bajar con ella');
    assert.ok(M.NIVELES.indexOf(despues.nivel) < M.NIVELES.indexOf(antes.nivel) ||
              antes.nivel === 'hierro');
  });

  test('a igual capital, puntual y tardío quedan con el mismo nombre: la mora no compra pesos', () => {
    /* 23-sep-2026 — DEROGADO «la puntualidad paga en pesos», por decisión de
       Joan: se retiró el bono por puntualidad (FACTOR_GARANTIA_MORA ===
       FACTOR_GARANTIA) y la mora ya no genera garantía, va íntegra a la
       empresa. Antes la misma historia en fecha acreditaba al 75% y tarde al
       37,5%; ahora las dos acreditan lo mismo sobre el costo pactado. No se
       borra la prueba porque la mitad que protege sigue viva: el puntual NUNCA
       queda con menos nombre. Y la otra mitad cambió de signo: el tardío paga
       10 días de mora y esos pesos no le compran ni un peso de garantía. */
    assert.equal(M.FACTOR_GARANTIA_MORA, M.FACTOR_GARANTIA,
      'si vuelve el bono por puntualidad, esta prueba se reescribe, no se afloja');
    const sA = socio(), dbA = dbVacia(sA);
    const sB = socio(), dbB = dbVacia(sB);
    const mora = M.recargoPorMora(CAP, 10);
    /* 26-sep-2026: desde octubre. Es la regla de hoy en adelante; la mora
       pagada antes del 27-sep conserva el 0,375 que ya dejaba, y con esa
       historia el tardío sí sumaría más (lo que ya ganó no se le quita). */
    let d = M.aFechaLocal('2026-10-15');
    for (let i = 0; i < 10; i++) {
      const corte = M.iso(d);
      dbA.prestamos.push(cerrado('a' + i, i + 1, corte));
      // El tardío, con los MISMOS campos que graba pagarTotal(): la mora viene
      // dentro de gananciaPago y aparte en recargoMora.
      dbB.prestamos.push(cerrado('b' + i, i + 1, corte,
        M.iso(M.sumarDias(M.aFechaLocal(corte), 10)),
        { gananciaPago: COSTO + mora, recargoMora: mora }));
      d = M.aFechaLocal(M.calcularFechaCorte(d));
    }
    const gA = P.migrarSocio(dbA, sA).garantia, gB = P.migrarSocio(dbB, sB).garantia;
    assert.ok(mora > 0, 'el tardío sí pagó mora: 1% diario del capital');
    assert.equal(gA.total, gB.total, 'la mora no genera garantía y la puntualidad ya no la bonifica');
    assert.equal(gA.nivel, gB.nivel);
    assert.ok(M.NIVELES.indexOf(gA.nivel) >= M.NIVELES.indexOf(gB.nivel),
      'el puntual nunca tiene menos nombre: ' + gA.nivel + ' vs ' + gB.nivel);
  });
});

/* ==========================================================================
 * CON PLAN DE PAGOS, LA APP LE MOSTRABA AL SOCIO EL CAPITAL ENTERO (4-ago-2026)
 *
 * migrarSocio mandaba `capital: capitalActual(p)` —todo el capital vigente—
 * mientras `costo` ya salía de K(p), que con plan devuelve el de la CUOTA. Dos
 * mitades de dos ciclos distintos en la misma línea. Y como la app calcula el
 * 1% diario sobre ese `capital`, la mora salía sobre el capital entero.
 *
 * MEDIDO: capital 600.000, plan de 3 cuotas. El Panel cobra 230.000 y la app
 * mostraba 630.000 del mismo crédito el mismo día. Con 10 días de mora sobre la
 * cuota: Panel 250.000, app 690.000.
 * ======================================================================== */

describe('el plan de pagos: el Panel y la app cobran lo mismo (4-ago-2026)', () => {

  const CAP = 600000, CORTE = '2026-06-30', PACTADO = '2026-08-04';
  const socio = () => ({ id: 's1', numero: 1, nombre: 'Ana', cedula: '123456',
    telefono: '3001112222', whatsappIgual: true, referencia: { nombre: '', telefono: '' },
    gestiones: [], ajusteGarantia: 0 });

  // Un crédito pasado a plan de pagos, con la MISMA forma que graba crm.html.
  function conPlan() {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    const r = M.liquidarProrroga({ id: 'p1', capital: CAP, tasa_aplicada: 0.20,
      fecha_corte: CORTE, estado: 'en_mora', prorrogas_usadas: 2, nivel_socio: 'oro' }, PACTADO);
    assert.equal(r.ok, false, 'sin prórrogas: la salida es el plan');
    const plan = r.plan_de_pagos;
    const p = { id: 'p1', numero: 1, socioId: 's1', capital: CAP, costoPct: 20,
      fechaDesembolso: '2026-06-16', cicloActual: plan.cuotas[0].fecha_corte, pagado: false,
      prorrogas: [], abonosCapital: [], comprobantes: [],
      planPagos: { creado: PACTADO, tasa_por_corte: plan.tasa_por_corte,
        entrada: { fecha: PACTADO, ciclo: CORTE, monto: r.total_a_pagar,
                   mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora },
        total_capital: plan.total_capital, total_costo: plan.total_costo,
        total_a_pagar: plan.total_a_pagar,
        cuotas: plan.cuotas.map(q => ({ n: q.numero, fecha: q.fecha_corte, capital: q.capital,
          costo: q.costo, total: q.total, pagado: false, fechaPagado: null,
          recargo: 0, garantiaGenerada: 0 })) } };
    db.prestamos.push(p);
    return { db, s, p, plan };
  }

  // Lo que cobra el Panel: capitalDelCiclo + K + 1% diario sobre el capital del
  // ciclo (crm.html: moraDe / totalCiclo, línea por línea).
  const totalPanel = (p, dias) =>
    P.capitalDelCiclo(p) + P.K(p) + M.recargoPorMora(P.capitalDelCiclo(p), dias || 0);
  // Lo que muestra la app: lo hace el motor con lo que le llega en el paquete
  // (socio.html: liquidacion()).
  const totalApp = (c, dias) =>
    Number(c.capital) + Number(c.costo) + M.recargoPorMora(Number(c.capital), dias || 0);

  test('EL NÚMERO DEL DEFECTO: 230.000 en el Panel, 630.000 en la app', () => {
    const { db, s, p } = conPlan();
    const c = P.migrarSocio(db, s).creditos[0];
    assert.equal(totalPanel(p, 0), 230000, 'la cuota 1: 200.000 de capital + 30.000 de costo');
    assert.equal(totalApp(c, 0), 230000, 'y la app dice lo mismo');
    assert.equal(600000 + 30000, 630000, 'lo que mostraba antes: capital entero + costo de la cuota');
    // Con 10 días de mora, la base del 1% es la CUOTA, no el capital entero.
    assert.equal(totalPanel(p, 10), 250000);
    assert.equal(totalApp(c, 10), 250000);
    assert.equal(600000 + 30000 + M.recargoPorMora(600000, 10), 690000, 'lo que mostraba antes');
  });

  test('viaja la cuota vigente entera: capital, costo, fecha y tasa', () => {
    const { db, s, p } = conPlan();
    const c = P.migrarSocio(db, s).creditos[0];
    const cuota = P.cuotaPlanActual(p);
    assert.equal(c.capital, cuota.capital);
    assert.equal(c.costo, cuota.costo);
    assert.equal(c.corte, cuota.fecha, 'el corte que rige es el de la cuota');
    assert.equal(c.tasa, M.TASA_PLAN_DE_PAGOS, '5% sobre el saldo, no el 20% del quincenal');
    assert.equal(c.plan_cuotas, 3);
    assert.equal(c.plan_cuotas_pagadas, 0);
    // Y lo que le falta del crédito COMPLETO va aparte: la cuota no es la deuda.
    assert.equal(c.saldo_capital, CAP);
  });

  test('al pagar una cuota, la app pasa a la siguiente sin que nadie recalcule', () => {
    const { db, s, p } = conPlan();
    const c1 = P.cuotaPlanActual(p);
    // Lo mismo que hace cobrarCuotaDelPlan() en el Panel.
    c1.pagado = true; c1.fechaPagado = c1.fecha; c1.recargo = 0;
    c1.garantiaGenerada = M.acumularGarantia(c1.costo, true);
    p.abonosCapital.push({ fecha: c1.fecha, monto: c1.capital, cuotaPlan: c1.n });
    p.cicloActual = P.cuotaPlanActual(p).fecha;

    const c = P.migrarSocio(db, s).creditos[0];
    const cuota2 = P.cuotaPlanActual(p);
    assert.equal(cuota2.n, 2);
    assert.equal(c.capital, cuota2.capital);
    assert.equal(c.costo, cuota2.costo, '5% del saldo, que ya bajó');
    assert.equal(c.saldo_capital, CAP - c1.capital);
    assert.equal(totalApp(c, 0), totalPanel(p, 0));
    assert.equal(c.plan_cuotas_pagadas, 1);
  });

  test('un crédito SIN plan no cambia ni un peso', () => {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    const p = { id: 'n1', numero: 1, socioId: 's1', capital: 300000, costoPct: 20,
      fechaDesembolso: '2026-07-20', cicloActual: '2026-07-31', pagado: false,
      prorrogas: [], abonosCapital: [], comprobantes: [] };
    db.prestamos.push(p);
    const c = P.migrarSocio(db, s).creditos[0];
    assert.equal(c.capital, 300000);
    assert.equal(c.costo, 60000);
    assert.equal(c.saldo_capital, 300000);
    assert.equal(c.tasa, M.TASA_CREDITO);
    assert.equal(totalApp(c, 0), totalPanel(p, 0));
    assert.equal(totalApp(c, 7), totalPanel(p, 7));
  });

  test('con abono a capital, la mora corre sobre lo que DE VERDAD se debe hoy', () => {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    const p = { id: 'n2', numero: 1, socioId: 's1', capital: 400000, costoPct: 20,
      fechaDesembolso: '2026-07-05', cicloActual: '2026-07-15', pagado: false,
      prorrogas: [], abonosCapital: [{ fecha: '2026-07-15', monto: 150000 }], comprobantes: [] };
    db.prestamos.push(p);
    const c = P.migrarSocio(db, s).creditos[0];
    assert.equal(c.capital, 250000, 'lo que queda, no lo que pidió');
    assert.equal(totalApp(c, 20), totalPanel(p, 20));
  });

  test('un crédito ya pagado cuenta su historia, no un ciclo que ya no existe', () => {
    const { db, s, p } = conPlan();
    let cobrado = 0;
    P.cuotasPlan(p).forEach(q => {
      q.pagado = true; q.fechaPagado = q.fecha; q.recargo = 0;
      q.garantiaGenerada = M.acumularGarantia(q.costo, true);
      p.abonosCapital.push({ fecha: q.fecha, monto: q.capital, cuotaPlan: q.n });
      cobrado += q.costo;
    });
    p.pagado = true; p.fechaPagado = P.cuotasPlan(p)[2].fecha;
    p.cicloPago = p.fechaPagado; p.cobroRegistrado = true; p.gananciaPago = 0;

    const c = P.migrarSocio(db, s).creditos[0];
    assert.equal(c.capital, CAP,
      'antes viajaba capital menos abonos: un crédito de 600.000 aparecía como $0');
    assert.equal(c.saldo_capital, 0);
    assert.equal(c.costo, Math.round(cobrado + p.planPagos.entrada.monto),
      'lo que le costó: las tres cuotas más la entrada del plan');
    assert.equal(c.abonado, Math.round(P.gananciaCobrada(p) + CAP));
    assert.equal(c.garantia, P.garantiaGanadaCredito(p), 'la garantía no la toca nadie');
  });
});

/* ==========================================================================
 * LAS PREGUNTAS DEL PASADO SE CONTESTAN CON EL PASADO — 5-ago-2026
 *
 * Seis rondas de arreglos sobre el mismo sitio, y siempre el mismo defecto de
 * diseño debajo: las cuentas preguntaban por el PASADO y buscaban la respuesta
 * en el PRESENTE. `estabaVencido` leía `cicloActual`, que la prórroga mueve al
 * futuro; `K` leía `capitalActual`, que el abono baja. Un campo que se
 * sobrescribe no puede contestar una pregunta sobre el pasado.
 *
 * Estas pruebas no miran un síntoma: exigen la propiedad. Una respuesta sobre
 * una fecha pasada NO PUEDE CAMBIAR por algo que se registre después.
 * ======================================================================== */

describe('estabaVencido no cambia de respuesta por lo que pase después (5-ago-2026)', () => {

  const CAP = 200000;
  const abierto = () => ({ id: 'x1', numero: 1, socioId: 's1', capital: CAP, costoPct: 20,
    fechaDesembolso: '2026-03-20', cicloActual: '2026-03-31', pagado: false,
    prorrogas: [], abonosCapital: [], comprobantes: [] });
  // Lo que graba registrarProrroga(), tal cual.
  const prorrogar = (p, fecha) => {
    const r = M.liquidarProrroga({ id: p.id, capital: P.capitalActual(p), tasa_aplicada: 0.20,
      costo: Math.round(P.K(p)), fecha_corte: p.cicloActual, estado: 'en_corte',
      prorrogas_usadas: p.prorrogas.length, nivel_socio: 'oro' }, fecha);
    assert.ok(r.ok, 'la prórroga se pudo registrar');
    p.prorrogas.push({ fecha: r.fecha, ciclo: r.fecha_corte_anterior, monto: r.total_a_pagar,
      mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora,
      nuevoCiclo: r.fecha_corte_nueva });
    p.cicloActual = r.fecha_corte_nueva;
    return r;
  };

  // Las fechas que se preguntan: antes del corte, el día del corte y toda la mora.
  const INSTANTES = ['2026-03-15', '2026-03-31', '2026-04-01', '2026-05-01',
                     '2026-06-01', '2026-07-15', '2026-08-04'];

  test('EL NÚMERO DEL DEFECTO: la prórroga borraba la mora hacia atrás', () => {
    const p = abierto();
    assert.equal(P.estabaVencido(p, '2026-06-01'), true, 'el 1-jun estaba vencido');
    prorrogar(p, '2026-08-05');
    assert.equal(p.cicloActual, '2026-08-15', 'el corte se fue al futuro, como debe');
    assert.equal(P.estabaVencido(p, '2026-06-01'), true,
      'ANTES pasaba a false: la mora del 1-jun se borraba por algo hecho en agosto');
  });

  test('ninguno de los instantes cambia de respuesta al registrar la prórroga', () => {
    const p = abierto();
    const antes = INSTANTES.map(i => P.estabaVencido(p, i));
    prorrogar(p, '2026-08-05');
    assert.deepEqual(INSTANTES.map(i => P.estabaVencido(p, i)), antes,
      'una prórroga de agosto no puede reescribir marzo, abril, mayo ni junio');
    // Y el presente sí se mueve: eso es lo que el socio compró.
    assert.equal(P.estabaVencido(p, '2026-08-05'), false, 'hoy ya no está vencido');
  });

  test('tampoco cambia con DOS prórrogas encadenadas', () => {
    const p = abierto();
    const antes = INSTANTES.map(i => P.estabaVencido(p, i));
    prorrogar(p, '2026-08-05');
    prorrogar(p, '2026-08-15');
    assert.deepEqual(INSTANTES.map(i => P.estabaVencido(p, i)), antes);
    assert.equal(P.cortesDelCredito(p).length, 3, 'los tres cortes que tuvo');
  });

  test('ni al pasar a plan de pagos, ni al ir pagando sus cuotas', () => {
    const p = abierto();
    const antes = INSTANTES.map(i => P.estabaVencido(p, i));
    const PACTADO = '2026-08-05';
    const r = M.liquidarProrroga({ id: p.id, capital: CAP, tasa_aplicada: 0.20,
      fecha_corte: p.cicloActual, estado: 'en_mora', prorrogas_usadas: 2,
      nivel_socio: 'oro' }, PACTADO);
    assert.equal(r.ok, false);
    const plan = r.plan_de_pagos;
    p.planPagos = { creado: PACTADO, tasa_por_corte: plan.tasa_por_corte,
      entrada: { fecha: PACTADO, ciclo: r.fecha_corte_anterior, monto: r.total_a_pagar,
                 mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora },
      total_capital: plan.total_capital, total_costo: plan.total_costo,
      total_a_pagar: plan.total_a_pagar,
      cuotas: plan.cuotas.map(q => ({ n: q.numero, fecha: q.fecha_corte, capital: q.capital,
        costo: q.costo, total: q.total, pagado: false, fechaPagado: null,
        recargo: 0, garantiaGenerada: 0 })) };
    p.cicloActual = p.planPagos.cuotas[0].fecha;
    assert.deepEqual(INSTANTES.map(i => P.estabaVencido(p, i)), antes,
      'el plan tampoco reescribe la mora que ya había corrido');

    // Y cobrando la primera cuota, igual (cobrarCuotaDelPlan del Panel).
    const c1 = P.cuotaPlanActual(p);
    c1.pagado = true; c1.fechaPagado = c1.fecha; c1.recargo = 0;
    p.abonosCapital.push({ fecha: c1.fecha, monto: c1.capital, cuotaPlan: c1.n });
    p.cicloActual = P.cuotaPlanActual(p).fecha;
    assert.deepEqual(INSTANTES.map(i => P.estabaVencido(p, i)), antes);
  });

  test('la línea de tiempo dice qué corte regía en cada momento', () => {
    const p = abierto();
    prorrogar(p, '2026-08-05');
    assert.equal(P.corteOriginal(p), '2026-03-31', 'el corte con el que nació');
    assert.equal(P.corteVigenteEn(p, '2026-06-01'), '2026-03-31');
    assert.equal(P.corteVigenteEn(p, '2026-08-04'), '2026-03-31');
    assert.equal(P.corteVigenteEn(p, '2026-08-05'), '2026-08-15', 'desde el día que se pactó');
    assert.equal(P.corteDelCredito(p), '2026-08-15', 'y el resumen de hoy sigue siendo hoy');
  });

  test('una prórroga VIEJA sin `nuevoCiclo` igual reconstruye la historia', () => {
    // El Panel del 17-jul no guardaba a qué corte pasaba: el dato está en el
    // `ciclo` del cambio siguiente, y en el último, en el corte de hoy.
    const p = abierto();
    p.prorrogas.push({ fecha: '2026-05-04', ciclo: '2026-03-31', monto: 40000 });
    p.prorrogas.push({ fecha: '2026-06-05', ciclo: '2026-05-15', monto: 40000 });
    p.cicloActual = '2026-06-30';
    assert.deepEqual(P.cortesDelCredito(p), [
      { desde: '', corte: '2026-03-31' },
      { desde: '2026-05-04', corte: '2026-05-15' },
      { desde: '2026-06-05', corte: '2026-06-30' }
    ]);
    assert.equal(P.estabaVencido(p, '2026-04-20'), true);
    assert.equal(P.estabaVencido(p, '2026-05-10'), false, 'esos días los había comprado');
    assert.equal(P.estabaVencido(p, '2026-05-20'), true);
  });

  test('el crédito sin prórrogas ni plan se lee igual que siempre', () => {
    const p = abierto();
    assert.deepEqual(P.cortesDelCredito(p), [{ desde: '', corte: '2026-03-31' }]);
    assert.equal(P.estabaVencido(p, '2026-03-31'), false, 'el día del corte no es mora');
    assert.equal(P.estabaVencido(p, '2026-04-01'), true);
    p.pagado = true; p.fechaPagado = '2026-04-10'; p.cicloPago = '2026-03-31';
    assert.equal(P.estabaVencido(p, '2026-04-05'), true, 'el 5-abr todavía no había pagado');
    assert.equal(P.estabaVencido(p, '2026-04-10'), false, 'el día que pagó, ya no');
  });

  test('meses_sin_mora: la mora tapada con prórroga sí dejó huella', () => {
    /* El agujero de fondo: `meses_sin_mora` se medía desde el último atraso
       CURADO POR UN PAGO. Cuatro meses de mora tapados con una prórroga no
       reseteaban nada, así que esos meses de atraso EMPUJABAN al socio hacia
       platino. Una mora termina el día en que el corte se mueve, y eso también
       es un hecho guardado. */
    const p = abierto();
    prorrogar(p, '2026-08-05');
    assert.equal(P.ultimoDiaDeMora(p, '2026-08-05'), '2026-08-04',
      'estuvo vencido hasta el día anterior a la prórroga');
    assert.equal(P.contadoresDeNivel([p], '2026-08-05').meses_sin_mora, 0);
    // Y el que nunca se atrasó no arrastra ningún hito.
    const limpio = abierto();
    limpio.pagado = true; limpio.fechaPagado = '2026-03-31'; limpio.cicloPago = '2026-03-31';
    assert.equal(P.ultimoDiaDeMora(limpio, '2026-08-05'), '');
  });
});

/* ==========================================================================
 * DEJAR LA PRÓRROGA NO PUEDE RENDIR MÁS QUE SALDAR LA DEUDA — 5-ago-2026
 *
 * MEDIDO con el código de ayer: socio con 10 créditos limpios y el crédito 11
 * de 200.000 vencido desde el 31-mar. Pagando TODO quedaba en oro con 1.280.750
 * de cupo; dejando solo la prórroga —quedándose los 200.000 de capital— saltaba
 * a PLATINO con 1.536.900. Misma plata cobrada, misma garantía: 256.150 más de
 * cupo por no devolver el capital.
 * ======================================================================== */

describe('pagar no puede rendir menos que no pagar (5-ago-2026)', () => {

  const HOY = '2026-08-05', CAP = 200000;
  /* El día en que este socio entra al plan de pagos. La foto de los caminos
     encadenados hay que tomarla ese día o después: antes el plan no existe. */
  const DIA_DEL_PLAN = '2026-08-31';
  const socio = () => ({ id: 's1', numero: 1, nombre: 'Ana', cedula: '123456',
    telefono: '3001112222', whatsappIgual: true, referencia: { nombre: '', telefono: '' },
    gestiones: [], ajusteGarantia: 0 });

  // Diez quincenas limpias (2-ene a 15-mar) y el crédito 11 vencido el 31-mar.
  function partida() {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    ['2026-01-02', '2026-01-09', '2026-01-16', '2026-01-23', '2026-01-30',
     '2026-02-06', '2026-02-13', '2026-02-20', '2026-02-27', '2026-03-15']
      .forEach((f, i) => {
        const c = M.calcularFechaCorte(f);
        db.prestamos.push({ id: 'q' + i, numero: i + 1, socioId: 's1', capital: CAP,
          costoPct: 20, fechaDesembolso: f, cicloActual: c, cicloPago: c, pagado: true,
          fechaPagado: c, gananciaPago: 40000, cobroRegistrado: true,
          prorrogas: [], abonosCapital: [], comprobantes: [] });
      });
    const p11 = { id: 'q10', numero: 11, socioId: 's1', capital: CAP, costoPct: 20,
      fechaDesembolso: '2026-03-20', cicloActual: '2026-03-31', pagado: false,
      prorrogas: [], abonosCapital: [], comprobantes: [] };
    db.prestamos.push(p11);
    return { db, s, p11 };
  }
  /* 3-sep-2026 — LA FOTO SE TOMA UN DÍA FIJO, y no es cosmético: hasta hoy
     `migrarSocio` leía el reloj de pared, así que estas cuatro pruebas medían
     el almanaque. `meses_sin_mora` es floor(días/30) contados desde el último
     día de mora —el 4-ago en este fixture—, o sea que la suite pasó 29 días en
     verde y se puso roja sola la madrugada del 3-sep, sin que nadie tocara una
     línea de código. El porqué largo está en migrarSocio (app/puente.js). */
  const foto = (db, s, dia) => {
    const m = P.migrarSocio(db, s, dia || HOY);
    const q = M.cupoQuincenal(P.entradaGarantia(db, s), m.garantia.nivel);
    return { nivel: m.garantia.nivel, cupo: q.cupo, garantia: q.total,
             cont: { a_tiempo: m.garantia.pagados_a_tiempo, racha: m.garantia.racha,
                     meses: m.garantia.meses_sin_mora } };
  };

  // pagarTotal() del Panel: cobra la liquidación del ciclo y cierra el crédito.
  function pagarTodo(p) {
    const l = P.liquidarCiclo(p, HOY);
    p.pagado = true; p.fechaPagado = HOY; p.cicloPago = p.cicloActual;
    p.cobroRegistrado = true; p.gananciaPago = l.costo_total_pagado;
    p.recargoMora = l.recargo_mora;
    return l;
  }
  // registrarProrroga() del Panel: cobra lo mismo de costos y NO devuelve capital.
  function dejarProrroga(p, fecha) {
    const r = M.liquidarProrroga({ id: p.id, capital: P.capitalActual(p), tasa_aplicada: 0.20,
      costo: Math.round(P.K(p)), fecha_corte: p.cicloActual, estado: 'en_corte',
      prorrogas_usadas: p.prorrogas.length, nivel_socio: 'oro' }, fecha || HOY);
    assert.ok(r.ok);
    p.prorrogas.push({ fecha: r.fecha, ciclo: r.fecha_corte_anterior, monto: r.total_a_pagar,
      mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora,
      nuevoCiclo: r.fecha_corte_nueva });
    p.cicloActual = r.fecha_corte_nueva;
    return r;
  }

  test('LOS DOS CAMINOS COBRAN LA MISMA PLATA DE COSTOS', () => {
    const a = partida(), b = partida();
    const pago = pagarTodo(a.p11);
    const pro = dejarProrroga(b.p11);
    assert.equal(pago.costo_total_pagado, pro.total_a_pagar,
      'el mismo costo y el mismo recargo: lo único distinto es el capital');
    assert.equal(pago.total_a_pagar, pro.total_a_pagar + CAP,
      'el que paga todo devuelve además los 200.000');
  });

  test('EL DEFECTO: platino y 256.150 de cupo de más por no devolver el capital', () => {
    const a = partida(), b = partida();
    pagarTodo(a.p11);
    dejarProrroga(b.p11);
    const paga = foto(a.db, a.s), deja = foto(b.db, b.s);

    /* 23-sep-2026 — la igualdad de abajo descansa en la decisión de Joan de que
       LA MORA NO GENERA GARANTÍA: los dos caminos pagan 40.000 de costo y
       254.000 de mora, y solo el costo acredita. Si la mora de la prórroga
       acreditara y la del pago final no, prorrogar quedaría 203.200 arriba
       (575.200 contra 372.000) y un escalón más alto: este mismo defecto con
       otra cara. */
    assert.equal(paga.garantia, deja.garantia, 'la garantía es la misma en los dos caminos');
    assert.equal(deja.cont.meses, 0,
      'ANTES daba 7: la prórroga borraba la mora y el contador corría por encima');
    assert.notEqual(deja.nivel, 'platino', 'ANTES saltaba a platino por no pagar');
    assert.equal(paga.nivel, deja.nivel);
    assert.equal(paga.cupo, deja.cupo);
    assert.ok(paga.cupo >= deja.cupo, 'pagar no puede rendir MENOS que no pagar');
  });

  test('con DOS prórrogas más plan de pagos tampoco rinde más', () => {
    const a = partida(), b = partida();
    pagarTodo(a.p11);

    const p = b.p11;
    let cobradoDeja = 0, moraDeja = 0;
    [dejarProrroga(p, '2026-08-05'), dejarProrroga(p, '2026-08-15')].forEach(x => {
      cobradoDeja += x.total_a_pagar; moraDeja += x.recargo_mora;
    });
    const r = M.liquidarProrroga({ id: p.id, capital: CAP, tasa_aplicada: 0.20,
      fecha_corte: p.cicloActual, estado: 'en_mora', prorrogas_usadas: 2,
      nivel_socio: 'oro' }, '2026-08-31');
    assert.equal(r.ok, false, 'se le acabaron: la salida es el plan de pagos');
    cobradoDeja += r.total_a_pagar; moraDeja += r.recargo_mora;
    const plan = r.plan_de_pagos;
    p.planPagos = { creado: '2026-08-31', tasa_por_corte: plan.tasa_por_corte,
      entrada: { fecha: '2026-08-31', ciclo: r.fecha_corte_anterior, monto: r.total_a_pagar,
                 mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora },
      total_capital: plan.total_capital, total_costo: plan.total_costo,
      total_a_pagar: plan.total_a_pagar,
      cuotas: plan.cuotas.map(q => ({ n: q.numero, fecha: q.fecha_corte, capital: q.capital,
        costo: q.costo, total: q.total, pagado: false, fechaPagado: null,
        recargo: 0, garantiaGenerada: 0 })) };
    p.cicloActual = p.planPagos.cuotas[0].fecha;

    /* Los dos caminos, medidos el MISMO instante y un instante ESCRITO: el día
       en que el que encadena entra al plan. */
    const paga = foto(a.db, a.s, DIA_DEL_PLAN), deja = foto(b.db, b.s, DIA_DEL_PLAN);
    // ANTES la cadena lo dejaba en platino sin haber devuelto un peso de capital.
    assert.notEqual(deja.nivel, 'platino');
    assert.equal(deja.cont.meses, 0, 'y los meses sin mora siguen en cero');
    /* 23-sep-2026 — DEROGADO «encadenar plazo no le compra un escalón» y la
       comparación POR PESO PAGADO, por decisión de Joan. El nivel mide PESOS
       de garantía desde el 2-sep, y el que encadena pagó tres ciclos de costo
       (120.000) contra uno (40.000): esos 80.000 de costo de más le suman
       64.000 y lo pasan de aluminio a bronce, comprando el nombre —que es lo
       que el nombre significa ahora. La mora (254.000 en los dos caminos) es
       una sanción, no un precio, y no compra nada.
       Lo que la prueba fija ahora es que ese escalón NO es un regalo: la
       diferencia de garantía entre los dos caminos es EXACTAMENTE el 80% del
       costo extra, ni un peso de la mora. Por peso de costo, encadenar y saldar
       rinden lo mismo; TOPE_DURO_PRORROGAS acota cuántos ciclos se encadenan. */
    const costoPaga = a.p11.gananciaPago - a.p11.recargoMora;
    const costoDeja = cobradoDeja - moraDeja;
    assert.equal(costoPaga, 40000, 'saldar paga un solo ciclo de costo');
    assert.equal(costoDeja, 120000, 'la cadena paga tres: dos prórrogas y la entrada al plan');
    assert.ok(cobradoDeja > 294000, 'el que encadena pagó más plata, no menos');
    assert.equal(deja.garantia - paga.garantia, M.acumularGarantia(costoDeja - costoPaga),
      'la cadena solo puede sumar el 80% del costo EXTRA que pagó; la mora no cuenta');
    /* 26-sep-2026 — la mora de los dos caminos es de agosto y conserva el 0,375
       de antes del 27-sep. Es la misma en los dos (254.000) y no la compró
       ningún costo, así que se quita de los dos lados para medir lo que rinde
       cada peso de COSTO. */
    const deSuMora = m => M.garantiaDeMoraPagada(m, DIA_DEL_PLAN);
    assert.equal(moraDeja, a.p11.recargoMora, 'la misma mora en los dos caminos');
    assert.equal((P.garantiaGanadaCredito(p) - deSuMora(moraDeja)) / costoDeja,
                 (P.garantiaGanadaCredito(a.p11) - deSuMora(a.p11.recargoMora)) / costoPaga,
      'por peso de costo, encadenar prórrogas rinde lo mismo que saldar, no más');
  });

  test('y el que paga EN FECHA sí gana el escalón: no se premia atrasarse', () => {
    // Mismo socio, pero el crédito 11 se paga puntual el día del corte.
    const c = partida();
    c.p11.pagado = true; c.p11.fechaPagado = '2026-03-31';
    c.p11.cicloPago = '2026-03-31'; c.p11.gananciaPago = 40000; c.p11.cobroRegistrado = true;
    const puntual = foto(c.db, c.s);
    const a = partida(); const l = pagarTodo(a.p11);
    const tarde = foto(a.db, a.s);
    assert.equal(puntual.cont.a_tiempo, 11, 'los once escalones');
    assert.equal(tarde.cont.a_tiempo, 10, 'el que pagó tarde no gana el suyo');
    /* 2-sep-2026: aquí NO aplica «el puntual no queda con menos nombre» —
       en este fixture el tardío pagó 294.000 (multa incluida) contra 40.000
       del puntual, y la multa acredita garantía a mitad: compró más pesos, y
       los pesos SON el nombre ahora. La desigualdad que sobrevive es la de
       abajo: POR PESO PAGADO, atrasarse rinde menos. */
    /* Y por peso pagado no hay comparación: el puntual llegó a platino pagando
       40.000; el atrasado pagó 294.000 para quedarse en oro. */
    assert.ok(puntual.cupo / 40000 > tarde.cupo / l.costo_total_pagado,
      'por peso pagado, atrasarse tiene que rendir menos');
  });

  /* ======================= EL CENTINELA DEL CENTINELA =======================
     3-sep-2026. Esta suite —la que vigila que pagar nunca rinda menos que no
     pagar— estuvo 29 días en verde y se puso roja sola una madrugada, sin que
     nadie tocara una línea. No había ninguna regresión: `meses_sin_mora` es
     floor(días/30) desde el último día de mora, y el fixture cruzó su día 30.
     Peor todavía, se habría curado sola el 16-sep (cuando la primera cuota del
     plan vence y el socio vuelve a estar en mora), así que el rojo aparecía y
     desaparecía por el almanaque.

     Lo que lo hacía posible era que `migrarSocio` dedujera «hoy» por dentro sin
     dejar fijarlo. Esta prueba exige que se le pueda preguntar por un día y que
     la respuesta CAMBIE con el día: si alguien vuelve a ignorar el parámetro,
     las dos llamadas darían lo mismo —lo que diga el reloj de la máquina— y se
     cae aquí, con este texto al lado, y no dentro de seis meses con otra cara.

     Para barrer el resto de la suite buscando esta misma clase de trampa:
         node herramientas/reloj-falso.js 2027-06-01
     ======================================================================== */
  test('a migrarSocio se le puede fijar el día, y lo respeta', () => {
    const b = partida();

    const enEnero = P.migrarSocio(b.db, b.s, '2026-01-05').garantia;
    const enAgosto = P.migrarSocio(b.db, b.s, HOY).garantia;

    assert.equal(enEnero.pagados_a_tiempo, 0,
      'el 5-ene la primera quincena todavía no había llegado a su corte');
    assert.equal(enAgosto.pagados_a_tiempo, 10,
      'el 5-ago ya eran diez quincenas limpias');
    assert.notEqual(enEnero.pagados_a_tiempo, enAgosto.pagados_a_tiempo,
      'migrarSocio está ignorando la fecha que se le pasa y contestando con hoy');
  });
});

/* ==========================================================================
 * LO CAUSADO NO BAJA AL ABONAR, Y HAY UNA SOLA CUENTA — 5-ago-2026
 *
 * `K` y `capitalDelCiclo` salían del capital VIGENTE, así que el paquete que
 * viaja a la app se armaba con cifras que ya se habían borrado. MEDIDO: 200.000
 * a 20 días, abono de 199.999 → el Panel cobraba 80.001 y la app mostraba
 * "Total para saldar hoy $1". Con la mitad abonada: Panel 180.000, app 140.000.
 *
 * Y el congelado que sí funcionaba vivía SOLO en crm.html: dos verdades otra
 * vez. La cuenta es ahora PUENTE.liquidarCiclo, una sola, y el paquete la trae
 * hecha.
 * ======================================================================== */

describe('lo causado no se evapora al abonar, y la cuenta es una sola (5-ago-2026)', () => {

  const CAP = 200000, CORTE = '2026-07-15', COBRO = '2026-08-04';   // 20 días
  const credito = () => ({ id: 'x', numero: 1, socioId: 's1', capital: CAP, costoPct: 20,
    fechaDesembolso: '2026-07-01', cicloActual: CORTE, pagado: false,
    prorrogas: [], abonosCapital: [], comprobantes: [] });
  // Un abono LEGADO: sin ninguno de los campos congelados del Panel.
  const abonarViejo = (p, monto, fecha) => {
    p.abonosCapital.push({ fecha: fecha || COBRO, monto: monto });
    return p;
  };

  test('EL NÚMERO DEL DEFECTO: el Panel cobraba 80.001 y la app decía $1', () => {
    const p = abonarViejo(credito(), CAP - 1);
    assert.equal(P.capitalActual(p), 1, 'el capital sí baja: eso está bien');
    const l = P.liquidarCiclo(p, COBRO);
    assert.equal(l.costo, 40000, 'el costo del ciclo se causó sobre los 200.000');
    assert.equal(l.recargo_mora, 40000, 'y los 20 días corrieron sobre los 200.000');
    assert.equal(l.total_a_pagar, 80001, 'lo mismo que cobra el Panel');
    // Lo que salía antes, con el capital vigente de base:
    assert.equal(Math.round(1 * 20 / 100), 0);
    assert.equal(M.recargoPorMora(1, 20), 0);
  });

  test('con la mitad abonada: 180.000, no 140.000', () => {
    const p = abonarViejo(credito(), 100000);
    const l = P.liquidarCiclo(p, COBRO);
    assert.equal(l.capital, 100000);
    assert.equal(l.costo, 40000);
    assert.equal(l.recargo_mora, 40000, 'los 20 días ya habían corrido sobre 200.000');
    assert.equal(l.total_a_pagar, 180000);
  });

  test('con el capital entero cubierto, lo causado se sigue debiendo', () => {
    const p = abonarViejo(credito(), CAP);
    const l = P.liquidarCiclo(p, COBRO);
    assert.equal(l.capital, 0);
    assert.equal(l.total_a_pagar, 80000, 'ANTES la app mostraba $0');
    // El costo al 80%, y la mora de este cobro de agosto con su 0,375 de antes.
    assert.equal(l.garantia_generada,
      M.acumularGarantia(40000, false) + M.garantiaDeMoraPagada(40000, COBRO));
  });

  test('el abono posterior tampoco baja el recargo del día en que se abonó', () => {
    // Abona 100.000 el día 20 y salda el día 30: los 20 primeros días corrieron
    // sobre 200.000 y los 10 siguientes sobre los 100.000 que quedaron.
    const p = abonarViejo(credito(), 100000, COBRO);
    const l = P.liquidarCiclo(p, '2026-08-14');
    assert.equal(l.dias_mora, 30);
    assert.equal(l.recargo_mora, 50000, '40.000 corridos + 1% × 100.000 × 10 días');
    assert.equal(l.total_a_pagar, 190000);
    // Y no se le cobra mora sobre plata que ya devolvió: sin abonar habría
    // debido 300.000 el día 30, y los 10.000 de diferencia son exactamente la
    // mora de esos 100.000 durante los 10 días que ya no los debía.
    assert.equal(P.liquidarCiclo(credito(), '2026-08-14').total_a_pagar, 300000);
    assert.equal(100000 + l.total_a_pagar, 290000);
    assert.equal(300000 - 290000, M.recargoPorMora(100000, 10));
  });

  test('BARRIDO: ningún abono, en ningún día, borra un peso de lo ya causado', () => {
    let pares = 0;
    for (let abono = 1000; abono < CAP; abono += 1000) {
      for (let dAbono = 0; dAbono <= 30; dAbono += 5) {
        const f = M.iso(new Date(2026, 6, 15 + dAbono));
        const p = abonarViejo(credito(), abono, f);
        // Lo que ya estaba causado el día del abono: costo del ciclo + el 1%
        // diario corrido sobre el capital que había hasta ese día.
        const causado = 40000 + M.recargoPorMora(CAP, dAbono);
        for (let dCobro = dAbono; dCobro <= 60; dCobro += 5) {
          const g = M.iso(new Date(2026, 6, 15 + dCobro));
          const liq = P.liquidarCiclo(p, g);
          const conAbono = abono + liq.total_a_pagar;
          const sinAbono = P.liquidarCiclo(credito(), g).total_a_pagar;
          pares++;
          assert.ok(liq.costo_total_pagado >= causado - 1,
            'abonando ' + abono + ' el día ' + dAbono + ' se borró lo ya causado');
          assert.ok(conAbono <= sinAbono + 1,
            'abonar salía más caro que no abonar (' + abono + ' el día ' + dAbono + ')');
        }
      }
    }
    assert.ok(pares > 5000, 'el barrido se quedó corto: ' + pares);
  });

  test('el costo del ciclo NUEVO sí sale del capital que quedó', () => {
    // Lo contrario también tiene que valer: una vez que el ciclo se movió, lo
    // del corte viejo ya se cobró y el ciclo nuevo cuesta el 20% de lo que hay.
    const p = abonarViejo(credito(), 100000);
    assert.equal(P.K(p), 40000, 'mientras el corte es el viejo, manda lo causado');
    p.prorrogas.push({ fecha: COBRO, ciclo: CORTE, monto: 80000, mora: 40000,
                       aTiempo: false, diasMora: 20, nuevoCiclo: '2026-08-15' });
    p.cicloActual = '2026-08-15';
    assert.equal(P.inicioDelCiclo(p), COBRO, 'el ciclo nuevo empezó el día de la prórroga');
    assert.equal(P.capitalBaseDelCiclo(p), 100000);
    assert.equal(P.K(p), 20000, 'el 20% de lo que queda');
    assert.equal(P.moraDelCiclo(p, '2026-08-20'), M.recargoPorMora(100000, 5));
  });

  test('EL PANEL Y LA APP PREGUNTAN LA MISMA CUENTA, NO CADA UNO LA SUYA', () => {
    /* El paquete que viaja a la app trae la liquidación YA HECHA. Antes traía
       capital y costo sueltos y la app volvía a sumar capital + costo + 1% ×
       capital por su lado: con un abono de por medio, dos totales distintos del
       mismo crédito el mismo día. */
    const s = { id: 's1', numero: 1, nombre: 'Ana', cedula: '123456', telefono: '3001112222',
      whatsappIgual: true, referencia: { nombre: '', telefono: '' }, gestiones: [],
      ajusteGarantia: 0 };
    const hoy = M.iso(new Date());
    const corte = M.iso(M.sumarDias(M.aFechaLocal(hoy), -20));
    const p = { id: 'z', numero: 1, socioId: 's1', capital: CAP, costoPct: 20,
      fechaDesembolso: M.iso(M.sumarDias(M.aFechaLocal(corte), -10)),
      cicloActual: corte, pagado: false,
      prorrogas: [], abonosCapital: [{ fecha: hoy, monto: CAP - 1 }], comprobantes: [] };
    const db = { socios: [s], prestamos: [p], respaldados: [], config: {}, contadores: {} };

    const panel = P.liquidarCiclo(p, hoy);
    const c = P.migrarSocio(db, s).creditos[0];
    assert.equal(c.capital, panel.capital);
    assert.equal(c.costo, panel.costo);
    assert.equal(c.mora, panel.recargo_mora);
    assert.equal(c.dias_mora, panel.dias_mora);
    assert.equal(c.total_hoy, panel.total_a_pagar, 'un solo total para los dos');
    assert.equal(c.total_hoy, 80001, 'y es el que cobra el Panel, no $1');
    // Y con `causado` la app puede liquidar en OTRO día sin recalcular el 1%
    // desde cero: se lo pasa al motor tal cual.
    const dentroDeCinco = M.iso(M.sumarDias(M.aFechaLocal(hoy), 5));
    assert.equal(
      M.liquidarCredito({ capital: c.capital, costo: c.costo, fecha_corte: c.corte },
        dentroDeCinco, { recargoCausado: c.causado.mora, diasCausados: c.causado.dias })
        .total_a_pagar,
      P.liquidarCiclo(p, dentroDeCinco).total_a_pagar);
  });

  test('la cuenta vive en el puente, no en una copia de cada pantalla', () => {
    ['liquidarCiclo', 'moraDelCiclo', 'causadoDelCiclo', 'capitalBaseDelCiclo',
     'cortesDelCredito', 'corteVigenteEn', 'ultimoDiaDeMora', 'inicioDelCiclo']
      .forEach(f => assert.equal(typeof P[f], 'function',
        'el puente tiene que exportar ' + f + ': si no, cada pantalla se la reescribe'));
  });

  test('un crédito sin abonos no se mueve ni un peso', () => {
    const l = P.liquidarCiclo(credito(), COBRO);
    assert.equal(l.costo, 40000);
    assert.equal(l.recargo_mora, 40000);
    assert.equal(l.total_a_pagar, 280000);
    assert.equal(P.liquidarCiclo(credito(), CORTE).recargo_mora, 0, 'el día del corte, cero');
    assert.equal(P.liquidarCiclo(credito(), CORTE).pago_a_tiempo, true);
  });
});

/* ==========================================================================
 * EL NIVEL PREMIABA AL QUE NO PAGA — 5-ago-2026
 *
 * `contadoresDeNivel` calculaba la racha y los pagos a tiempo recorriendo SOLO
 * LOS CRÉDITOS PAGADOS. Un crédito vencido y sin pagar no está en esa lista, así
 * que no podía romper nada; uno pagado tarde sí.
 *
 * MEDIDO — socio con 10 quincenas limpias y el crédito 11 de 200.000 vencido
 * desde el 31-mar (127 días). Pagando los 494.000: racha 0. Dejando la prórroga
 * y quedándose el capital (294.000): racha 10. Las cuatro salidas (garantía,
 * nivel, cupo, respaldado) eran IDÉNTICAS: devolver 200.000 de capital no
 * compraba un peso, y en la racha dejaba PEOR al que paga.
 *
 * Y el nivel entero se daba vuelta: 4 puntuales + el 5 vencido + 2 puntuales
 * después. Pagando el 5 → racha 2 → PLATA. Prorrogándolo → racha 6 → ORO: un
 * escalón y 162.100 de cupo por NO devolver el capital.
 *
 * El guardián que había (`enMora`) apagaba solo `meses_sin_mora` —requisito de
 * platino— y no tocaba `racha` (oro) ni `a_tiempo`: un parche por requisito, y
 * por eso tapaba uno de los tres y dejaba dos. Ahora hay UNA regla
 * (estadoParaNivel) y los tres contadores salen de ella.
 *
 * Y la segunda mitad: la prórroga ponía el reloj de mora en cero, así que el
 * ciclo SIGUIENTE se acreditaba al 90% mientras que saldar la deuda vencida
 * acredita al 45%. Encadenar prórrogas rendía 50,4% por peso pagado contra el
 * 45% de saldar. El §4-bis del motor lo cierra: el 90% es del crédito que nunca
 * se atrasó.
 * ======================================================================== */

describe('el nivel no puede premiar al que no paga (5-ago-2026)', () => {

  const CAP = 200000;
  const socio = () => ({ id: 's1', numero: 1, nombre: 'Ana', cedula: '123456',
    telefono: '3001112222', whatsappIgual: true, referencia: { nombre: '', telefono: '' },
    gestiones: [], ajusteGarantia: 0 });
  const menos12 = c => M.iso(M.sumarDias(M.aFechaLocal(c), -12));
  const limpio = (id, n, corte) => ({ id: id, numero: n, socioId: 's1', capital: CAP,
    costoPct: 20, fechaDesembolso: menos12(corte), cicloActual: corte, cicloPago: corte,
    pagado: true, fechaPagado: corte, gananciaPago: 40000, cobroRegistrado: true,
    prorrogas: [], abonosCapital: [], comprobantes: [] });
  const abierto = (id, n, corte) => ({ id: id, numero: n, socioId: 's1', capital: CAP,
    costoPct: 20, fechaDesembolso: menos12(corte), cicloActual: corte, pagado: false,
    prorrogas: [], abonosCapital: [], comprobantes: [] });

  /* La cartera de la decisión: `antes` quincenas limpias, después el crédito que
     se vence, y `despues` quincenas limpias posteriores al día de la decisión.
     Devuelve el crédito vencido y el día en que hay que decidir. */
  /* 26-sep-2026: `inicio` corre la cartera entera. Por defecto enero de 2026,
     donde el crédito de la decisión es de antes del 27-sep y su mora sigue su
     regla vieja; las pruebas de la regla de hoy la arrancan después. */
  function partida(antes, diasMora, despues, inicio) {
    const s = socio();
    const db = { socios: [s], prestamos: [], respaldados: [], config: {}, contadores: {} };
    let d = M.aFechaLocal(inicio || '2026-01-15');
    for (let i = 0; i < antes; i++) {
      db.prestamos.push(limpio('a' + i, i + 1, M.iso(d)));
      d = M.aFechaLocal(M.calcularFechaCorte(d));
    }
    const corte = M.iso(d);
    const p = abierto('x', antes + 1, corte);
    db.prestamos.push(p);
    const dia = M.iso(M.sumarDias(M.aFechaLocal(corte), diasMora));
    return { db: db, s: s, p: p, corte: corte, dia: dia,
      /* Las quincenas limpias de después se agregan CUANDO ya se decidió, para
         que los dos caminos tengan exactamente la misma cartera posterior. */
      seguir: function () {
        let e = M.aFechaLocal(M.calcularFechaCorte(M.aFechaLocal(dia)));
        for (let i = 0; i < despues; i++) {
          db.prestamos.push(limpio('z' + i, antes + 2 + i, M.iso(e)));
          e = M.aFechaLocal(M.calcularFechaCorte(e));
        }
      } };
  }

  // Las cuatro salidas que ve el socio, más la racha, en un solo objeto.
  function foto(db, s) {
    const m = P.migrarSocio(db, s);
    const e = P.entradaGarantia(db, s);
    const q = M.cupoQuincenal(e, m.garantia.nivel);
    return { garantia: P.garantiaGanadaDe(db, s), nivel: m.garantia.nivel,
      cupo: q.cupo, respaldado: M.maximoRespaldado(e),
      racha: m.garantia.racha, a_tiempo: m.garantia.pagados_a_tiempo,
      meses: m.garantia.meses_sin_mora };
  }
  const escalon = n => M.NIVELES.indexOf(n);

  /* Los cuatro caminos, cada uno devolviendo la plata de COSTOS que le cobra al
     socio: el capital que devuelve no es costo y nunca generó garantía. */
  function pagarTodo(t) {
    const l = P.liquidarCiclo(t.p, t.dia);
    t.p.pagado = true; t.p.fechaPagado = t.dia; t.p.cicloPago = t.p.cicloActual;
    t.p.cobroRegistrado = true; t.p.gananciaPago = l.costo_total_pagado;
    t.p.recargoMora = l.recargo_mora;
    return l.costo_total_pagado;
  }
  function prorrogar(t, fecha) {
    const r = M.liquidarProrroga({ id: t.p.id, capital: P.capitalActual(t.p),
      tasa_aplicada: 0.20, costo: Math.round(P.K(t.p)), fecha_corte: t.p.cicloActual,
      estado: 'en_corte', prorrogas_usadas: t.p.prorrogas.length,
      nivel_socio: 'oro' }, fecha || t.dia);
    assert.ok(r.ok, 'la prórroga tenía que poderse registrar');
    t.p.prorrogas.push({ fecha: r.fecha, ciclo: r.fecha_corte_anterior, monto: r.total_a_pagar,
      mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora,
      nuevoCiclo: r.fecha_corte_nueva });
    t.p.cicloActual = r.fecha_corte_nueva;
    return r.total_a_pagar;
  }
  function pasarAPlan(t, fecha) {
    const r = M.liquidarProrroga({ id: t.p.id, capital: P.capitalActual(t.p),
      tasa_aplicada: 0.20, costo: Math.round(P.K(t.p)), fecha_corte: t.p.cicloActual,
      estado: 'en_mora', prorrogas_usadas: 2, nivel_socio: 'oro' }, fecha || t.dia);
    assert.equal(r.ok, false, 'con dos usadas la salida es el plan');
    const plan = r.plan_de_pagos;
    t.p.planPagos = { creado: r.fecha, tasa_por_corte: plan.tasa_por_corte,
      entrada: { fecha: r.fecha, ciclo: r.fecha_corte_anterior, monto: r.total_a_pagar,
                 mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora },
      total_capital: plan.total_capital, total_costo: plan.total_costo,
      total_a_pagar: plan.total_a_pagar,
      cuotas: plan.cuotas.map(q => ({ n: q.numero, fecha: q.fecha_corte, capital: q.capital,
        costo: q.costo, total: q.total, pagado: false, fechaPagado: null,
        recargo: 0, garantiaGenerada: 0 })) };
    t.p.cicloActual = t.p.planPagos.cuotas[0].fecha;
    return r.total_a_pagar;
  }

  test('EL NÚMERO DEL DEFECTO: la racha premiaba al que se queda el capital', () => {
    // 10 limpias y el 11 vencido 127 días: pagar dejaba racha 0, prorrogar 10.
    const a = partida(10, 127, 0), b = partida(10, 127, 0);
    const cobradoPaga = pagarTodo(a);
    const cobradoDeja = prorrogar(b);
    assert.equal(cobradoPaga, cobradoDeja, 'la misma plata de costos en los dos');
    const paga = foto(a.db, a.s), deja = foto(b.db, b.s);

    /* Las cuatro salidas eran (y siguen siendo) idénticas: el capital devuelto
       no compra garantía. Lo que estaba al revés era la racha.
       23-sep-2026: y la mora TAMPOCO compra garantía, por decisión de Joan, en
       ninguna de las dos puertas. Los dos caminos pagan 254.000 de mora; si la
       de la prórroga acreditara y la del pago no, prorrogar quedaría 203.200
       arriba (555.200 contra 352.000) y estas igualdades se caen. */
    assert.equal(paga.garantia, deja.garantia);
    assert.equal(paga.nivel, deja.nivel);
    assert.equal(paga.cupo, deja.cupo);
    assert.equal(paga.respaldado, deja.respaldado);
    assert.equal(deja.racha, 0, 'ANTES daba 10: el vencido sin pagar no rompía nada');
    assert.equal(paga.racha, deja.racha, 'y pagar no puede dejar la racha PEOR');
  });

  test('EL CASO DEL ESCALÓN: pagar dejaba un nivel abajo y menos cupo', () => {
    // 4 puntuales, el 5 vencido, y 2 puntuales después.
    const a = partida(4, 78, 2), b = partida(4, 78, 2);
    pagarTodo(a); a.seguir();
    prorrogar(b); b.seguir();
    const paga = foto(a.db, a.s), deja = foto(b.db, b.s);
    assert.equal(paga.a_tiempo, 6); assert.equal(deja.a_tiempo, 6);
    assert.equal(deja.racha, 2, 'ANTES daba 6: los 4 de antes se pegaban con los 2 de después');
    /* 2-sep-2026: el nombre sale de pesos. Lo que no puede pasar es que NO
       pagar deje más nombre o más cupo que pagar.
       23-sep-2026: con el 80/20 de Joan los dos caminos pagan el mismo costo
       y la misma mora (78 días), y la mora no genera garantía en ninguno: por
       eso tienen que quedar IGUALES en pesos, no solo «pagar no menos». */
    assert.equal(paga.garantia, deja.garantia, 'la mora de la prórroga no puede sumar garantía');
    assert.ok(escalon(paga.nivel) >= escalon(deja.nivel),
      'no pagar dejó más nombre que pagar');
    assert.ok(paga.cupo >= deja.cupo);
  });

  test('BARRIDO: pagar no deja PEOR en ninguna de las cuatro salidas, ni en la racha', () => {
    /* 23-sep-2026 — el barrido no cambia con el 80/20 de Joan, y es a
       propósito: la invariante no depende de los factores sino de que la MORA
       NO GENERE GARANTÍA por ninguna puerta (pago final, prórroga, entrada al
       plan o cuota). Pagar y prorrogar cobran la misma mora; si solo la del
       pago final se excluye, prorrogar queda arriba en garantía, cupo y
       respaldado desde el primer día de atraso. */
    let casos = 0;
    const peores = [];
    [0, 1, 2, 3, 4, 10].forEach(antes => {
      // `0` es el caso sin un día de atraso: prorrogar EN FECHA tampoco puede
      // dejar mejor que pagar. Los demás son moras de 1 día a 127.
      [0, 1, 5, 20, 60, 127].forEach(dias => {
        [0, 1, 2].forEach(despues => {
          // PAGA: entrega capital + costos y cierra el crédito.
          const a = partida(antes, dias, despues);
          pagarTodo(a); a.seguir();
          const paga = foto(a.db, a.s);
          // NO PAGA, tres formas: dejarlo vencido, prorrogar, pasar a plan.
          const otros = {};
          const b = partida(antes, dias, despues); b.seguir();
          otros.vencido = foto(b.db, b.s);
          const c = partida(antes, dias, despues);
          prorrogar(c); c.seguir();
          otros.prorroga = foto(c.db, c.s);
          const d = partida(antes, dias, despues);
          pasarAPlan(d); d.seguir();
          otros.plan = foto(d.db, d.s);

          Object.keys(otros).forEach(k => {
            const otro = otros[k];
            casos++;
            const donde = antes + '/' + dias + '/' + despues + ' vs ' + k + ': ';
            if (paga.garantia < otro.garantia) peores.push(donde + 'garantía');
            if (escalon(paga.nivel) < escalon(otro.nivel)) peores.push(donde + 'nivel');
            if (paga.cupo < otro.cupo) peores.push(donde + 'cupo');
            if (paga.respaldado < otro.respaldado) peores.push(donde + 'respaldado');
            if (paga.racha < otro.racha) peores.push(donde + 'racha');
            if (paga.meses < otro.meses) peores.push(donde + 'meses sin mora');
          });
        });
      });
    });
    assert.equal(casos, 324, 'el barrido se quedó corto: ' + casos);
    assert.deepEqual(peores, [], 'pagar quedó peor que no pagar en ' + peores.length +
      ' salidas: ' + peores.join(' · '));
  });

  test('BARRIDO: encadenar prórrogas nunca DOMINA a saldar la deuda', () => {
    /* La comparación honesta es POR PESO DE COSTO, porque el que encadena sigue
       pagando ciclos: si cada peso rindiera lo mismo, pagar más ciclos daría más
       garantía y eso es correcto. Lo que no puede pasar —y era lo que pasaba— es
       que el peso del que NO paga rinda MÁS: la primera prórroga ponía el reloj
       de mora en cero y la segunda cobraba el 90% del que nunca se atrasó (50,4%
       por peso pagado contra el 45% del que salda).
       23-sep-2026 — DECIDIDO por Joan: se compara por peso de COSTO PACTADO, ya
       no por peso pagado. La mora es una sanción, no un precio: va íntegra a la
       empresa y no genera garantía, así que meterla en el divisor castigaba al
       que salda por la mora que ya pagó. Medido así,
       encadenar y saldar rinden lo mismo, el 80% (FACTOR_GARANTIA), y
       TOPE_DURO_PRORROGAS acota cuántos ciclos se pueden encadenar. Se mide la
       garantía DEL CRÉDITO de la decisión: la cartera de antes es idéntica en
       los caminos y solo diluiría la cuenta. */
    // El costo pactado que pagó un crédito: lo cobrado menos la mora, por cada puerta.
    const costoPagado = p =>
      p.prorrogas.reduce((t, pr) => t + P.costoDeProrroga(pr), 0) +
      (p.planPagos ? P.costoDeProrroga(p.planPagos.entrada) : 0) +
      (p.pagado ? p.gananciaPago - p.recargoMora : 0);
    /* 26-sep-2026 — estos créditos son de enero a junio, y la mora de un crédito
       pedido antes del 27-sep sigue dejando su 0,375. Esa garantía no la compró
       ningún peso de costo, así que se quita, por la misma regla que usa el
       puente, para medir lo que rinde CADA PESO DE COSTO. */
    const deSuMora = p => {
      const f = P.fechaDelCredito(p);
      return p.prorrogas.reduce((t, pr) => t + M.garantiaDeMoraPagada(P.moraDeProrroga(pr), f), 0) +
        (p.planPagos ? M.garantiaDeMoraPagada(P.moraDeProrroga(p.planPagos.entrada), f) : 0) +
        (p.pagado ? M.garantiaDeMoraPagada(Math.min(p.recargoMora, p.gananciaPago), f) : 0);
    };
    const porPeso = p => (P.garantiaGanadaCredito(p) - deSuMora(p)) / costoPagado(p);
    let casos = 0;
    [0, 2, 5, 10].forEach(antes => {
      // Con y sin atraso: encadenar en fecha tampoco puede rendir más por peso.
      [0, 1, 20, 60, 127].forEach(dias => {
        const a = partida(antes, dias, 0);
        const cobradoPaga = pagarTodo(a);
        const paga = foto(a.db, a.s);

        const b = partida(antes, dias, 0);
        let cobradoCadena = prorrogar(b);
        cobradoCadena += prorrogar(b, b.p.cicloActual);      // la segunda, EN FECHA
        const cadena = foto(b.db, b.s);

        // Con el plan de pagos encima, lo mismo.
        const c = partida(antes, dias, 0);
        prorrogar(c);
        prorrogar(c, c.p.cicloActual);
        pasarAPlan(c, c.p.cicloActual);

        casos++;
        const donde = antes + '/' + dias + ': ';
        assert.ok(cobradoCadena > cobradoPaga, donde + 'la cadena pagó más ciclos, no menos');
        assert.ok(costoPagado(b.p) > costoPagado(a.p), donde + 'y más costo pactado');
        assert.ok(porPeso(a.p) >= porPeso(b.p) - 1e-9,
          donde + 'por peso de costo, encadenar rinde MÁS que saldar');
        assert.ok(porPeso(a.p) >= porPeso(c.p) - 1e-9,
          donde + 'por peso de costo, el plan rinde MÁS que saldar');
        // Y la cifra de la decisión: los tres caminos rinden el 80%, ni más ni menos.
        [a, b, c].forEach(t => assert.ok(Math.abs(porPeso(t.p) - M.FACTOR_GARANTIA) < 1e-9,
          donde + 'un camino no rinde el FACTOR_GARANTIA por peso de costo: ' + porPeso(t.p)));
        assert.ok(cadena.garantia >= paga.garantia,
          donde + 'la cadena pagó más costo y no puede tener menos garantía');
        /* 2-sep-2026 — DEROGADO «la cadena no compra nivel»: el nivel ahora
           mide PESOS de garantía, y la cadena paga más ciclos (la primera
           línea de este caso lo afirma), así que puede acumular más pesos y
           más nombre — comprando, literalmente, que es lo que el nombre
           significa ahora. La guarda viva es POR PESO DE COSTO (arriba, desde
           el 23-sep) y la racha, que sigue siendo puntualidad: */
        assert.ok(paga.racha >= cadena.racha, donde + 'la cadena compró racha');
      });
    });
    assert.equal(casos, 20);
  });

  test('EL NÚMERO DE LA CADENA: 384.000 con 334.000 pagados contra 352.000 con 494.000', () => {
    /* 23-sep-2026 — cifras nuevas por decisión de Joan (80% del COSTO PACTADO,
       sin bono por puntualidad, la mora íntegra a la empresa). Con los factores
       de la mañana del 5-ago esto se medía 528.300 contra 492.300; con el
       75/37,5 de esa tarde, 425.250 contra 410.250. Ahora, a mano:
         saldar:   10 limpias × 32.000 + el crédito 11 (40.000 × 0,80) = 352.000;
                   los 254.000 de mora no suman nada.
         encadenar: las mismas 320.000 + 32.000 de la primera prórroga (su mora
                   tampoco suma) + 32.000 del ciclo que compró = 384.000.
       DEROGADO «el ciclo que compró la prórroga va a la mitad»: sin bono por
       puntualidad no hay mitad, y los 32.000 de diferencia son exactamente el
       80% del ciclo de costo que la cadena pagó de más. Por peso de costo los
       dos caminos rinden lo mismo (decisión de Joan). */
    /* 26-sep-2026: la cartera arranca en octubre, para que el crédito de la
       decisión sea de los pedidos desde el 27-sep. Con uno de antes, su mora
       seguiría sumando el 0,375 de siempre en los dos caminos (95.250 más en
       cada uno, la misma diferencia). */
    const a = partida(10, 127, 0, '2026-10-15');
    assert.equal(pagarTodo(a), 294000, 'costo 40.000 + 127 días de recargo');
    assert.equal(foto(a.db, a.s).garantia, 352000);

    const b = partida(10, 127, 0, '2026-10-15');
    let cadena = prorrogar(b);
    cadena += prorrogar(b, b.p.cicloActual);
    assert.equal(cadena, 334000, 'los 294.000 y un ciclo más de 40.000');
    assert.equal(foto(b.db, b.s).garantia, 384000,
      'si da 587.200, la mora de la prórroga está acreditando garantía');
    assert.equal(384000 - 352000, M.acumularGarantia(40000),
      'el 80% de los 40.000 del ciclo nuevo, y nada de la mora');
  });

  test('Y EL NIVEL SIGUE SIN BAJAR NUNCA, en los cuatro caminos', () => {
    let casos = 0;
    [2, 5, 10].forEach(antes => {
      [1, 20, 127].forEach(dias => {
        [0, 2].forEach(despues => {
          const base = partida(antes, dias, despues);
          // El nivel que ya tenía el día de la decisión, con lo que tenía ese día.
          const antesDeDecidir = P.nivelDelSocio(base.db.prestamos, base.dia);
          [pagarTodo, t => prorrogar(t), t => pasarAPlan(t), () => 0].forEach(camino => {
            const t = partida(antes, dias, despues);
            camino(t); t.seguir();
            const despuesDeDecidir = P.migrarSocio(t.db, t.s).garantia.nivel;
            casos++;
            assert.ok(escalon(despuesDeDecidir) >= escalon(antesDeDecidir),
              'el nivel BAJÓ (' + antes + '/' + dias + '/' + despues + '): ' +
              antesDeDecidir + ' → ' + despuesDeDecidir);
          });
        });
      });
    });
    assert.equal(casos, 72);
  });

  test('LA REGLA ES UNA SOLA: el vencido sin pagar rompe igual que el pagado tarde', () => {
    const t = partida(3, 40, 0);
    // Vencido y sin pagar: rompe.
    assert.equal(P.estadoParaNivel(t.p, t.dia), 'rompe');
    assert.equal(P.contadoresDeNivel(t.db.prestamos, t.dia).racha, 0);
    // Y los tres de antes siguen ganando su escalón: no se le quita nada.
    assert.equal(P.contadoresDeNivel(t.db.prestamos, t.dia).a_tiempo, 3);
    // El mismo crédito pagado TARDE rompe exactamente igual, ni más ni menos.
    const u = partida(3, 40, 0);
    pagarTodo(u);
    assert.equal(P.estadoParaNivel(u.p, u.dia), 'rompe');
    assert.deepEqual(P.contadoresDeNivel(u.db.prestamos, u.dia),
                     P.contadoresDeNivel(t.db.prestamos, t.dia));
  });

  test('un crédito al día no le rompe la racha a nadie', () => {
    const t = partida(3, 0, 0);          // el día del corte todavía no es mora
    assert.equal(P.estadoParaNivel(t.p, t.corte), 'abierto');
    assert.equal(P.contadoresDeNivel(t.db.prestamos, t.corte).racha, 3,
      'un crédito al día no puede costarle la racha al que viene pagando');
    // Al día siguiente del corte sí: ahí ya debe.
    const uno = M.iso(M.sumarDias(M.aFechaLocal(t.corte), 1));
    assert.equal(P.estadoParaNivel(t.p, uno), 'rompe');
    assert.equal(P.contadoresDeNivel(t.db.prestamos, uno).racha, 0);
  });

  test('la mora tapada con una prórroga sigue rompiendo: no se cura sola', () => {
    /* El agujero que quedaría si la regla mirara solo el instante: la prórroga
       corre el corte al futuro, así que al día siguiente el crédito volvía a
       estar "al día" y la racha se recomponía sola. */
    const t = partida(3, 40, 0);
    prorrogar(t);
    const despues = M.iso(M.sumarDias(M.aFechaLocal(t.p.cicloActual), -1));
    assert.equal(P.estabaVencido(t.p, despues), false, 'ese día ya no debía: lo compró');
    assert.equal(P.estuvoEnMora(t.p, despues), true, 'pero estuvo vencido 40 días');
    assert.equal(P.estadoParaNivel(t.p, despues), 'rompe');
    assert.equal(P.contadoresDeNivel(t.db.prestamos, despues).racha, 0);
  });

  test('prorrogar EN FECHA no se castiga con la garantía: la mora es la que cuenta', () => {
    /* El §4-bis mira la MORA, no la prórroga: sin un día de atraso la prórroga
       sigue acreditando al 90%, igual que antes. */
    const t = partida(2, 0, 0);
    assert.equal(prorrogar(t, t.corte), 40000, 'sin recargo: se registró el día del corte');
    assert.equal(P.garantiaGanadaCredito(t.p), M.acumularGarantia(40000, true));
    // Pero el escalón no lo gana: esa es la regla del 4-ago y sigue en pie.
    assert.equal(P.estadoParaNivel(t.p, t.corte), 'rompe');
  });

  test('en el plan de pagos, una cuota tarde no le devuelve el 90% a la siguiente', () => {
    /* El plan tiene su propio calendario, y cada cuota que vence es un corte
       nuevo: sin el §4-bis, atrasarse en la cuota 1 y pagar la 2 en fecha volvía
       a cobrar el 90%, que es el mismo reloj de mora puesto en cero. */
    const p = { id: 'q', numero: 1, socioId: 's1', capital: 600000, costoPct: 20,
      fechaDesembolso: '2026-06-01', cicloActual: '2026-08-31', pagado: false,
      prorrogas: [], abonosCapital: [], comprobantes: [],
      planPagos: { creado: '2026-06-30', tasa_por_corte: 0.05,
        // Pactado EN FECHA: la entrada conserva su 90%, no hubo mora antes.
        entrada: { fecha: '2026-06-30', ciclo: '2026-06-30', monto: 120000,
                   mora: 0, aTiempo: true },
        cuotas: [
          { n: 1, fecha: '2026-07-15', capital: 200000, costo: 30000, total: 230000,
            pagado: true, fechaPagado: '2026-07-25', recargo: 20000, garantiaGenerada: 22500 },
          { n: 2, fecha: '2026-07-31', capital: 200000, costo: 20000, total: 220000,
            pagado: true, fechaPagado: '2026-07-31', recargo: 0, garantiaGenerada: 18000 },
          { n: 3, fecha: '2026-08-31', capital: 200000, costo: 10000, total: 210000,
            pagado: false, fechaPagado: null, recargo: 0, garantiaGenerada: 0 }
        ] } };
    assert.equal(P.prorrogaAcreditaEnFecha(p.planPagos.entrada, p), true,
      'el plan se pactó sin un día de mora: la entrada conserva su 90%');
    assert.equal(P.estuvoEnMora(p, '2026-07-30'), true, 'la cuota 1 se pagó 10 días tarde');
    /* 26-sep-2026 — el recargo de la cuota 1 se pagó el 25-jul, antes del
       27-sep: conserva el 0,375 que ya dejaba. Desde el 27-sep no dejaría nada.
       Y desde el 23-sep en fecha y tarde valen lo mismo (0,80), así que la
       diferencia de factor que dio origen a esta prueba ya no se ve en pesos:
       lo que sigue vigilando es que el recargo tenga su propia regla. */
    assert.equal(P.garantiaGanadaCredito(p),
      M.acumularGarantia(120000, true)                                        // entrada
      + M.acumularGarantia(30000, false)                                      // cuota 1, su costo
      + M.garantiaDeMoraPagada(20000, '2026-07-25')                           // cuota 1, su recargo de julio
      + M.acumularGarantia(20000, false));                                    // cuota 2
    assert.equal(P.garantiaGanadaCredito(p), 96000 + 24000 + 7500 + 16000);
  });

  test('LA REGLA DEL 90% VIVE EN EL MOTOR, y el dato histórico lo trae el puente', () => {
    // El motor no adivina la historia: la recibe. Sin el dato, el crédito nuevo.
    assert.equal(M.cuentaComoPuntualParaGarantia({ pagado_en_fecha: true }), true);
    assert.equal(M.cuentaComoPuntualParaGarantia(
      { pagado_en_fecha: true, credito_estuvo_en_mora: true }), false);
    assert.equal(M.cuentaComoPuntualParaGarantia(
      { pagado_en_fecha: false, credito_estuvo_en_mora: false }), false);
    assert.throws(() => M.cuentaComoPuntualParaGarantia(null), TypeError);
    // Y el motor lo lee de `credito.estuvo_en_mora` en sus tres liquidaciones.
    const c = { capital: 200000, costo: 40000, fecha_corte: '2026-08-15' };
    const limpia = M.liquidarCredito(c, '2026-08-15');
    const conMora = M.liquidarCredito(Object.assign({ estuvo_en_mora: true }, c), '2026-08-15');
    assert.equal(limpia.acredita_en_fecha, true);
    assert.equal(conMora.acredita_en_fecha, false);
    assert.equal(limpia.garantia_generada, M.acumularGarantia(40000, true));
    assert.equal(conMora.garantia_generada, M.acumularGarantia(40000, false));
    const pr = { id: 'y', capital: 200000, tasa_aplicada: 0.20, fecha_corte: '2026-08-15',
      estado: 'en_corte', prorrogas_usadas: 0, nivel_socio: 'oro' };
    assert.equal(M.liquidarProrroga(pr, '2026-08-15').garantia_generada,
                 M.acumularGarantia(40000, true));
    assert.equal(M.liquidarProrroga(Object.assign({ estuvo_en_mora: true }, pr), '2026-08-15')
                 .garantia_generada, M.acumularGarantia(40000, false));
    assert.equal(M.aplicarProrroga(pr, { fecha: '2026-08-15' }).prorroga_acredita_en_fecha, true);
    assert.equal(M.aplicarProrroga(Object.assign({ estuvo_en_mora: true }, pr),
                 { fecha: '2026-08-15' }).prorroga_acredita_en_fecha, false);

    /* Y el puente lo publica ya calculado, para que las dos pantallas puedan
       preguntarlo en vez de deducirlo. Lo que falta —y es la ronda siguiente,
       porque hoy no se tocan crm.html ni socio.html:
         · crm.html: `creditoMotor(p)` tiene que pasar estuvo_en_mora, y
           `garantiaDeProrroga(pr)` tiene que llamar PUENTE.garantiaGanadaProrroga(pr, p).
         · socio.html: su `liquidacion()` tiene que pasarle c.estuvo_en_mora al motor.
       Hasta entonces el número del socio (que sale del puente) es el bueno y el
       del confirm del Panel puede quedar optimista en el caso de la mora tapada. */
    assert.equal(typeof P.estuvoEnMora, 'function');
    assert.equal(typeof P.prorrogaAcreditaEnFecha, 'function');
    const t = partida(1, 40, 0);
    prorrogar(t);
    const liq = P.liquidarCiclo(t.p, t.p.cicloActual);
    assert.equal(liq.estuvo_en_mora, true, 'el paquete tiene que traer el dato');
    assert.equal(liq.acredita_en_fecha, false, 'y el factor ya resuelto');
    assert.equal(liq.garantia_generada, M.acumularGarantia(liq.costo_total_pagado, false));
    const enviado = P.migrarSocio(t.db, t.s).creditos[0];
    assert.equal(enviado.estuvo_en_mora, true, 'y la app tiene que recibirlo');
  });
});

/* ==========================================================================
 * LA APP DEL SOCIO NO SOLO RECIBE EL §4-bis: LO LEE — 5-ago-2026
 *
 * EL DEFECTO. `liquidacion()` de socio.html nunca leía `c.estuvo_en_mora`,
 * aunque el puente se lo mandaba hecho desde el 5-ago
 * (migrarSocio(...).creditos[].estuvo_en_mora). Sus tres salidas daban el 90%
 * incondicional: dos lo tenían escrito a mano —M.acumularGarantia(costo, true)—
 * y la del medio llamaba a M.liquidarCredito sin el dato, así que el motor
 * asumía el crédito recién desembolsado.
 *
 * MEDIDO: crédito de 200.000 que estuvo en mora, prorrogado, pagado EN FECHA
 * del corte nuevo. El Panel y el puente acreditan 18.000. La tarjeta del socio
 * y el recordatorio del calendario decían 36.000. EL DOBLE, y del lado
 * optimista: el socio paga creyendo una cosa y le entra otra.
 *
 * POR QUÉ LAS 404 PRUEBAS PASABAN CON ESTO VIVO: la prueba de la ronda anterior
 * comprobaba que el dato VIAJARA (liq.estuvo_en_mora, enviado.estuvo_en_mora),
 * no que alguien lo leyera del otro lado. Por eso estas EJECUTAN la función de
 * socio.html, igual que las del Panel ejecutan la suya.
 * ======================================================================== */

describe('socio.html liquida con el §4-bis, no contra él (5-ago-2026)', () => {

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
  const fnSocio = nombre => {
    const i = SOCIO.indexOf('\nfunction ' + nombre + '(');
    assert.ok(i >= 0, 'socio.html ya no declara ' + nombre + ': revisá quién lo usa');
    const j = SOCIO.indexOf('\nfunction ', i + 1);
    return SOCIO.slice(i, j < 0 ? SOCIO.length : j);
  };
  /* La función de la app, ejecutándose de verdad. Solo necesita el motor: todo
     lo demás que toca son sus dos ayudas de fecha. */
  const app = new Function('M',
    fnSocio('hoyISO') + '\n' + fnSocio('fechaRel') + '\n' + fnSocio('liquidacion') +
    '\nreturn { liquidacion: liquidacion, hoyISO: hoyISO };')(M);

  const CAP = 200000, COSTO = 40000;
  /* Los nombres quedaron de cuando los factores eran 90% y 45%. Los números son
     los de hoy (75% y 37,5%) y salen del motor, no escritos a mano: lo que la
     prueba fija es la RELACIÓN —el completo es el doble de la mitad—, que es el
     error que la app cometía. */
  const NOVENTA = M.acumularGarantia(COSTO, true);   // 30.000
  const CUARENTA = M.acumularGarantia(COSTO, false); // 15.000

  test('los dos números del reclamo ya son uno solo: 32.000 en fecha y tarde', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: el reclamo era que la app
       prometía el factor completo (el doble) a un crédito que ya se había
       atrasado. Joan retiró el bono por puntualidad en la garantía: en fecha y
       tarde acreditan el mismo 80%, así que «el doble» ya no existe y esta
       prueba afirma lo contrario de lo que afirmaba. Que nadie reponga el
       `NOVENTA === CUARENTA * 2`: sería reponer el bono. */
    assert.equal(NOVENTA, 32000);    // 80% de los 40.000 de costo
    assert.equal(CUARENTA, 32000);
    assert.equal(NOVENTA, CUARENTA, 'el completo y el de mora son el mismo número');
  });

  /* --- ruta 1: HOY, con el paquete al día (la que pinta la tarjeta) --- */
  test('RUTA "hoy": la tarjeta del socio no promete el 90% de un crédito que se atrasó', () => {
    const hoy = app.hoyISO();
    const paquete = mora => ({ capital: CAP, costo: COSTO, corte: hoy,
      causado: { costo: COSTO, mora: 0, dias: 0 }, dias_mora: 0, mora: 0,
      total_hoy: CAP + COSTO, estuvo_en_mora: mora });

    const sucio = app.liquidacion(paquete(true));
    const limpio = app.liquidacion(paquete(false));
    // `tramo` solo lo devuelve el motor: si no está, esta ES la ruta corta.
    assert.equal(sucio.tramo, undefined, 'no estoy probando la ruta que creo');
    assert.equal(limpio.tramo, undefined);

    assert.equal(sucio.pago_a_tiempo, true, 'el pago SÍ llega dentro del corte');
    assert.equal(sucio.acredita_en_fecha, false, 'pero no acredita al 90% (§4-bis)');
    assert.equal(sucio.garantia_generada, CUARENTA);
    assert.equal(sucio.garantia_si_puntual, CUARENTA,
      'ni pagando hoy en fecha vuelve el 90%: el techo honesto es el 45%');

    assert.equal(limpio.acredita_en_fecha, true);
    assert.equal(limpio.garantia_generada, NOVENTA);
    assert.equal(limpio.garantia_si_puntual, NOVENTA);
  });

  /* --- ruta 2: otra fecha, con capital vigente (la del motor) --- */
  test('RUTA "otra fecha": el dato entra al motor DENTRO del crédito', () => {
    const CORTE = '2026-08-15';
    const paquete = mora => ({ capital: CAP, costo: COSTO, corte: CORTE,
      causado: { costo: COSTO, mora: 0, dias: 0 }, dias_mora: 0, mora: 0,
      total_hoy: CAP + COSTO, estuvo_en_mora: mora });

    const sucio = app.liquidacion(paquete(true), CORTE);
    const limpio = app.liquidacion(paquete(false), CORTE);
    assert.equal(sucio.tramo, M.tramoDeMora(0).tramo, 'esta sí tiene que ser la del motor');

    assert.equal(sucio.dias_mora, 0);
    assert.equal(sucio.acredita_en_fecha, false);
    assert.equal(sucio.garantia_generada, CUARENTA);
    assert.equal(sucio.garantia_si_puntual, CUARENTA);
    assert.equal(limpio.garantia_generada, NOVENTA);
    assert.equal(limpio.garantia_si_puntual, NOVENTA);

    /* Y con mora encima. 23-sep-2026 — antes la garantía era la mitad de
       costo+recargo; por decisión de Joan la mora NO genera garantía, así que la
       app tiene que acreditar solo el costo pactado aunque haya cobrado 20.000
       de recargo. Si socio.html volviera a sumar el recargo, le prometería al
       socio cupo que el Panel no le va a dar. */
    /* 26-sep-2026: en octubre, que es la regla de hoy en adelante. */
    const tarde = app.liquidacion(Object.assign(paquete(true), { corte: '2026-10-15', desembolso: '2026-10-01' }),
      '2026-10-25');
    assert.equal(tarde.dias_mora, 10);
    assert.equal(tarde.recargo_mora, 20000);
    assert.equal(tarde.garantia_generada, M.acumularGarantia(COSTO, false));
    assert.notEqual(tarde.garantia_generada,
      M.acumularGarantia(COSTO + tarde.recargo_mora, false), 'la mora no compra cupo');
    // Y en un crédito pedido antes del 27-sep: ese recargo deja el 0,375 de siempre.
    const viejo = app.liquidacion(Object.assign(paquete(true), { desembolso: '2026-08-01' }), '2026-08-25');
    assert.equal(viejo.garantia_generada,
      M.acumularGarantia(COSTO, false) + M.garantiaDeMoraPagada(20000, '2026-08-01'));
    assert.equal(viejo.garantia_generada, M.acumularGarantia(COSTO, false) + 7500);
  });

  /* --- ruta 3: sin capital vigente (todo abonado) o sin corte --- */
  test('RUTA "sin capital": el crédito con el capital ya abonado tampoco vuelve al 90%', () => {
    const paquete = mora => ({ capital: 0, costo: COSTO, corte: '2026-08-15',
      estuvo_en_mora: mora });
    const sucio = app.liquidacion(paquete(true), '2026-08-15');
    const limpio = app.liquidacion(paquete(false), '2026-08-15');
    assert.equal(sucio.tramo, undefined, 'no estoy probando la ruta que creo');
    assert.equal(sucio.pago_a_tiempo, true);
    assert.equal(sucio.acredita_en_fecha, false);
    assert.equal(sucio.garantia_generada, CUARENTA);
    assert.equal(sucio.garantia_si_puntual, CUARENTA);
    assert.equal(limpio.garantia_generada, NOVENTA);
    assert.equal(limpio.garantia_si_puntual, NOVENTA);
  });

  test('LAS TRES RUTAS contestan lo mismo que M.cuentaComoPuntualParaGarantia', () => {
    const hoy = app.hoyISO();
    [true, false].forEach(mora => {
      const esperado = M.cuentaComoPuntualParaGarantia(
        { pagado_en_fecha: true, credito_estuvo_en_mora: mora });
      const rutas = [
        app.liquidacion({ capital: CAP, costo: COSTO, corte: hoy, dias_mora: 0, mora: 0,
          causado: { costo: COSTO, mora: 0, dias: 0 }, total_hoy: CAP + COSTO,
          estuvo_en_mora: mora }),
        app.liquidacion({ capital: CAP, costo: COSTO, corte: '2026-08-15',
          estuvo_en_mora: mora }, '2026-08-15'),
        app.liquidacion({ capital: 0, costo: COSTO, corte: '2026-08-15',
          estuvo_en_mora: mora }, '2026-08-15')
      ];
      rutas.forEach((q, i) => {
        assert.equal(q.acredita_en_fecha, esperado, 'ruta ' + (i + 1));
        assert.equal(q.garantia_si_puntual, M.acumularGarantia(COSTO, esperado),
          'ruta ' + (i + 1) + ' con estuvo_en_mora=' + mora);
      });
    });
  });

  test('sin el dato —paquete viejo— se sigue asumiendo el crédito limpio', () => {
    // La misma regla que el motor: sin `estuvo_en_mora` no se inventa una mora.
    const q = app.liquidacion({ capital: CAP, costo: COSTO, corte: '2026-08-15' }, '2026-08-15');
    assert.equal(q.acredita_en_fecha, true);
    assert.equal(q.garantia_si_puntual, NOVENTA);
  });

  /* ---------- EL CASO DEL RECLAMO, de punta a punta ---------- */
  test('EL PANEL Y EL CELULAR DICEN LA MISMA GARANTÍA (la mora tapada por una prórroga)', () => {
    const p = { id: 'x', numero: 1, socioId: 's1', capital: CAP, costoPct: 20,
      fechaDesembolso: '2026-07-20', cicloActual: '2026-08-15', pagado: false,
      abonosCapital: [], comprobantes: [],
      // Prorrogado con 5 días de atraso encima: el corte se movió, la mora no.
      prorrogas: [{ fecha: '2026-08-05', ciclo: '2026-07-31', monto: 50000, mora: 10000,
                    aTiempo: false, diasMora: 5, nuevoCiclo: '2026-08-15' }] };

    // Lo que el Panel y el puente acreditan pagando EN FECHA del corte nuevo.
    const liq = P.liquidarCiclo(p, '2026-08-15');
    assert.equal(liq.estuvo_en_mora, true);
    assert.equal(liq.pago_a_tiempo, true, 'el 15-ago es su corte: el pago llega en fecha');
    assert.equal(liq.acredita_en_fecha, false, 'y aun así no cuenta como puntual (§4-bis)');
    assert.equal(liq.garantia_generada, CUARENTA);

    // El paquete tal como viaja a la app (migrarSocio arma estos mismos campos).
    const c = { capital: liq.capital, costo: liq.costo, corte: liq.corte,
      dias_mora: liq.dias_mora, mora: liq.recargo_mora, total_hoy: liq.total_a_pagar,
      causado: liq.causado, estuvo_en_mora: liq.estuvo_en_mora };

    const q = app.liquidacion(c, '2026-08-15');
    assert.equal(q.garantia_generada, liq.garantia_generada,
      'la app y el Panel no pueden acreditar dos garantías del mismo pago');
    /* 23-sep-2026 — acá se exigía que la promesa NO fuera el factor completo
       (`notEqual(…, NOVENTA)`). Joan retiró el bono por puntualidad: completo y
       tardío son el mismo 80%, así que la promesa y lo que entra coinciden por
       regla, no por casualidad. Lo que la mora tapada sigue decidiendo es la
       PUNTUALIDAD (acredita_en_fecha, la racha, «pagados a tiempo»), y eso ya
       lo afirma arriba `liq.acredita_en_fecha === false`. */
    assert.equal(q.acredita_en_fecha, false, 'la app tampoco lo cuenta como puntual');
    assert.equal(q.garantia_si_puntual, CUARENTA,
      'la tarjeta promete exactamente lo que va a entrar');
    assert.equal(q.garantia_si_puntual, q.garantia_generada);
  });

  test('el defecto no puede volver: las tres salidas dejaron de tener el 90% escrito a mano', () => {
    const cuerpo = fnSocio('liquidacion');
    assert.match(cuerpo, /c\.estuvo_en_mora/,
      'si liquidacion() no lee el dato, vuelve a prometer el doble');
    assert.ok(!/acumularGarantia\(costo,\s*true\)/.test(cuerpo),
      'el 90% incondicional volvió a escribirse a mano en socio.html');
    assert.ok(!/acumularGarantia\([^()]*,\s*dias(Causados)?\s*===\s*0\)/.test(cuerpo),
      'el factor no puede salir de los días: sale de cuentaComoPuntualParaGarantia');
    assert.match(cuerpo, /cuentaComoPuntualParaGarantia/,
      'la regla vive en el motor; la app la pregunta');
  });
});

/* ==========================================================================
 * Y LA APP LO DICE — el texto que dejó de ser cierto (5-ago-2026)
 *
 * "Si pagas en fecha, sumas el doble" es verdad del crédito que nunca se
 * atrasó. Con el §4-bis, el que ya se atrasó suma el 45% aunque el corte nuevo
 * se pague puntual. Un número correcto debajo de una frase falsa sigue siendo
 * un reclamo: el socio lee la frase.
 *
 * 26-sep-2026 — Y DEJÓ DE SER CIERTO OTRA VEZ. Con el 80/20 de Joan (23-sep) en
 * fecha y tarde suman lo mismo, y el recargo de los créditos pedidos desde el
 * 27-sep no suma nada. Las frases que estas pruebas exigían —«tres cuartas
 * partes», «la mitad de eso», «el doble de lo que sube pagando tarde»— pasaron
 * a ser las falsas, y la app las dijo tres días. Ahora exigen lo contrario, y
 * leen solo el CÓDIGO: los comentarios que cuentan el cambio citan las frases
 * viejas, y un centinela que lee la prosa se caza a sí mismo.
 * ======================================================================== */

describe('la app dice la regla de hoy: lo mismo en fecha y tarde, y el recargo aparte (26-sep-2026)', () => {

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
  const sinComentarios = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/mg, '');
  const CODIGO = sinComentarios(SOCIO);
  const cuerpoEnSocio = nombre => {
    const i = SOCIO.indexOf('\nfunction ' + nombre + '(');
    assert.ok(i >= 0, 'socio.html ya no declara ' + nombre);
    const j = SOCIO.indexOf('\nfunction ', i + 1);
    return sinComentarios(SOCIO.slice(i, j < 0 ? SOCIO.length : j));
  };

  test('las promesas viejas ya no están en ninguna pantalla', () => {
    [/Si pagas en fecha, sumas el doble/, /Si te atrasas igual suma, pero la mitad\./,
     /tres cuartas partes/, /la mitad de eso/, /el doble de lo que sube pagando tarde/,
     /al doble de velocidad/, /suma la mitad/].forEach(re =>
      assert.ok(!re.test(CODIGO), 'socio.html le sigue diciendo al socio ' + re));
  });

  test('la tarjeta del crédito da las cifras de la liquidación y dice qué pasa con el recargo', () => {
    const cuerpo = cuerpoEnSocio('tarjetaActivo');
    assert.match(cuerpo, /q\.garantia_si_puntual/, 'la cifra sale de la liquidación, no de la frase');
    assert.match(cuerpo, /recargoSumaEn\(c\)/,
      'el recargo suma o no según el día en que se pidió el crédito: la tarjeta lo pregunta');
    assert.match(cuerpo, /ese recargo no te suma garantía/);
  });

  test('el recordatorio del calendario dice lo mismo que la tarjeta', () => {
    const cuerpo = cuerpoEnSocio('armarICS');
    assert.match(cuerpo, /q\.garantia_si_puntual/);
    assert.match(cuerpo, /recargoSumaEn\(c\)/);
    assert.match(cuerpo, /no te suma/);
  });

  test('la pantalla de las reglas dice la regla con su fecha y los centavos del motor', () => {
    const cuerpo = cuerpoEnSocio('verReglas');
    assert.match(cuerpo, /r\.garantia\.texto/, 'la regla sale del motor');
    assert.match(cuerpo, /27 de septiembre de 2026/, 'desde cuándo el recargo no suma');
    assert.match(cuerpo, /siguen con su regla/, 'y que los créditos de antes siguen con la suya');
    assert.ok(!/\b(90|45|75|37,5|80)\s?%/.test(cuerpo),
      'ningún porcentaje escrito a mano en la pantalla del acuerdo');
  });

  test('donde se ofrece el préstamo con garantía, los centavos salen del motor', () => {
    assert.match(cuerpoEnSocio('setModo'), /centavosDeGarantia\(\)/);
  });

  test('el plan de pagos dice los centavos, y el recargo según el crédito', () => {
    assert.ok(!/igual que cualquier otro pago/.test(CODIGO));
    const cuerpo = cuerpoEnSocio('bloquePlanDePagos');
    assert.match(cuerpo, /centavosDeGarantia\(\)/);
    assert.match(cuerpo, /recargoSumaEn\(c\)/);
  });

  test('y la prórroga se ofrece diciendo lo que NO hace', () => {
    assert.match(cuerpoEnSocio('verReglas'), /no<\/b> hace es volver garantía el recargo/,
      'la prórroga se decide en esa pantalla: ahí tiene que estar la letra');
  });

  test('los centavos salen de la constante, y el recargo de la fecha del crédito', () => {
    assert.match(CODIGO, /centavosDeGarantia = function \(\) \{ return Math\.round\(M\.FACTOR_GARANTIA \* 100\); \}/);
    assert.match(CODIGO, /M\.garantiaDeMoraPagada\(100000, c\.desembolso \|\| null\)/);
  });
});

/* ==========================================================================
 * EL CAMBIO DE REGLAS DEL 5-ago-2026, VISTO DESDE ARRIBA
 *
 * Las cifras exactas que Joan pidió y la contabilidad que sale de ellas. Si una
 * sola de estas se mueve, el cambio de reglas dejó de estar hecho.
 * ======================================================================== */

describe('EL CASO DE 3 CRÉDITOS DE 100.000 con las reglas nuevas', () => {

  /* 10-ago-2026 — ESTA BATERÍA SE LLAMABA "LA CUENTA DE PRUEBA (79111000 / 2026)"
     y medía la cuenta demo que vivía dentro de socio.html. Esa cuenta se borró:
     con clientes de verdad entrando, una inventada solo sirve para que alguien
     crea que esos números son suyos.

     Lo que medía NO se borra, porque no era la cuenta: era el enunciado con el
     que Joan pidió el cambio de reglas del 5 de agosto. Tres créditos de 100.000
     pagados en fecha y la ficha completa siguen teniendo que dar 145.000, y
     siguen sin poder dar los 308.000 de antes. Solo cambia de dónde salen los
     datos: del motor, y ya no de un bloque de la app. */

  /* Tres créditos de 100.000, todos en fecha, y la ficha de KYC completa. */
  function cuentaDePrueba() {
    const montos = [100000, 100000, 100000];
    let ganada = 0, costos = 0;
    montos.forEach(m => {
      const costo = M.calcularCosto(m);
      costos += costo;
      ganada += M.acumularGarantia(costo, true);
    });
    return { ganada, costos, montos };
  }

  /* 23-sep-2026 (decisión de Joan): se llamaba "45.000 ... total 145.000". Con
     el 80% del costo, tres créditos de 100.000 dejan 48.000 y el total es 148.000. */
  test('48.000 de garantía ganada, cupón 100.000, total 148.000, cupo 148.000', () => {
    const { ganada, costos } = cuentaDePrueba();
    assert.equal(costos, 60000, '3 créditos de 100.000 al 20%');
    assert.equal(ganada, 48000, 'el 80% de los 60.000');

    const e = { datos: datosCompletos(), acumulada: ganada };
    const c = M.cupoQuincenal(e, 'plata');
    assert.equal(c.cupon, undefined, 'cupoQuincenal no publica `cupon`: eso es del desglose');
    assert.equal(M.desglosarGarantia(e).cupon, 100000);
    assert.equal(c.ganada, 48000);
    assert.equal(c.total, 148000);
    assert.equal(c.cupo, 148000);
    assert.equal(c.respaldo_disponible, 48000, 'el respaldado se apoya solo en la ganada');
  });

  test('LO QUE DABA ANTES, para que se vea el tamaño del cambio', () => {
    // Con 90/7/3 y el factor de plata: 54.000 / 154.000 / 308.000 / 54.000.
    const { ganada } = cuentaDePrueba();
    assert.notEqual(ganada, 54000);
    assert.equal(Math.round(60000 * 0.90), 54000, 'el 90% de entonces');
    assert.equal(Math.round(60000 * 0.75), 45000, 'el 75% de ahora');
    // Y el cupo ya no se multiplica por 2: 145.000, no 308.000.
    assert.equal(M.calcularCupo(145000, 'plata'), 145000);
  });

  test('y la app no trae ninguna cifra de esas escrita a mano', () => {
    /* El centinela cambió de forma con la cuenta demo. Antes exigía que la app
       SACARA esas cifras del motor; ahora exige que no las tenga.

       Se mide sobre el archivo SIN COMENTARIOS, y eso no es un atajo: 145.000 y
       308.000 aparecen tres veces en socio.html contando por qué se cambiaron
       las reglas, y esa historia es justo lo que hay que conservar. Lo que no
       puede volver es una cifra de socio viva en el código. */
    const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
    const sinComentarios = SOCIO.replace(/\/\*[\s\S]*?\*\//g, ' ');
    // El arnés primero: si el borrado de comentarios se comiera el archivo, todo
    // lo de abajo pasaría sin medir nada.
    assert.ok(sinComentarios.length > SOCIO.length * 0.5,
      'el borrado de comentarios se llevó medio archivo: la prueba no está midiendo');
    assert.match(sinComentarios, /function vistaInicio/, 'y el código sigue ahí');

    ['145000', '145.000', '308000', '308.000', 'montosJoan', 'ganadaJoan', 'cuponJoan',
     'credJoan', 'datosJoan', 'nivelJoan']
      .forEach(t => assert.ok(sinComentarios.indexOf(t) === -1,
        'quedó «' + t + '» vivo en el código de la app: los números del socio ' +
        'salen de su historial, no de un literal'));
  });
});

describe('el puente le cuenta a Joan el cupón y la ganancia (5-ago-2026)', () => {

  const CORTE = '2026-01-15';
  /* Un socio con n créditos de 100.000 pagados en fecha, como los registra el
     Panel.

     LA FICHA ES UN PARÁMETRO (6-ago-2026) y no siempre la completa. Ese era el
     agujero de esta batería: todo se medía con el cupón lleno en 100.000, que es
     justo el caso donde el techo de la prestada muerde. El cliente de mostrador
     —nombre, cédula, celular y WhatsApp, 20.000 de cupón— es la mayoría de los
     reales, y ahí el techo no llegaba a tocar nunca. Ver socioConFicha. */
  function socioConFicha(ficha) {
    const d = datosCompletos();
    // 'mostrador': lo que se carga en el mostrador. 5.000 + 8.000 + 5.000 + 2.000.
    const base = { id: 'a', numero: 1, nombre: 'Ana Perez', cedula: '1020304050',
      telefono: '3001112233', whatsappIgual: true, ajusteGarantia: 0,
      referencia: { nombre: '', telefono: '' } };
    // 'pelada': ni cédula ni teléfono. Lo que normalizar da por sentado: 7.000.
    if (ficha === 'pelada') {
      return Object.assign({}, base, { cedula: '', telefono: '' });
    }
    if (ficha === 'mostrador') return base;
    return Object.assign({}, base, { email: d.correo, ciudad: d.ciudad,
      direccion: d.direccion, tipoVivienda: d.vivienda, nequi: d.pago,
      telefono2: d.celular2, ubicacion: d.ubicacion,
      referencia: { nombre: 'Luz', telefono: '3009998877' },
      cedulaFrenteFoto: 'x', cedulaReversoFoto: 'y', selfieFoto: 'z' });
  }
  function dbCon(n, tarde, ficha, nRefs) {
    const s = socioConFicha(ficha);
    const db = P.normalizar({ socios: [s], prestamos: [], respaldados: [],
      config: { negocio: 'Tu Garantía', whatsapp: '' } });
    for (let i = 0; i < n; i++) {
      const corte = M.iso(M.sumarDias(M.aFechaLocal(CORTE), 15 * i));
      db.prestamos.push({ id: 'c' + i, numero: i + 1, socioId: 'a', capital: 100000,
        costoPct: 20, fechaDesembolso: M.iso(M.sumarDias(M.aFechaLocal(corte), -12)),
        cicloActual: corte, cicloPago: corte, pagado: true,
        fechaPagado: tarde ? M.iso(M.sumarDias(M.aFechaLocal(corte), 5)) : corte,
        gananciaPago: 20000, cobroRegistrado: true,
        prorrogas: [], abonosCapital: [], comprobantes: [] });
    }
    // Ahijados que YA PAGARON, que es lo único que los hace contar (6-ago-2026).
    for (let j = 0; j < (nRefs || 0); j++) {
      db.socios.push({ id: 'r' + j, numero: 100 + j, nombre: 'Ref' + j, cedula: '90' + j,
        telefono: '3000000000', referidoPor: 'a', ajusteGarantia: 0,
        referencia: { nombre: '', telefono: '' } });
      db.prestamos.push({ id: 'rp' + j, numero: 200 + j, socioId: 'r' + j, capital: 100000,
        costoPct: 20, fechaDesembolso: M.iso(M.sumarDias(M.aFechaLocal(CORTE), -12)),
        cicloActual: CORTE, cicloPago: CORTE, pagado: true, fechaPagado: CORTE,
        gananciaPago: 20000, cobroRegistrado: true,
        prorrogas: [], abonosCapital: [], comprobantes: [] });
    }
    return { db, s };
  }

  test('LA GARANTÍA QUE VE EL SOCIO Y EL REPARTO DE JOAN SON LA MISMA PLATA', () => {
    const { db, s } = dbCon(3);
    const c = P.contabilidadCupon(db, s);
    // El mismo número por los dos caminos: si se separan, uno de los dos miente.
    assert.equal(c.garantia_socio, P.garantiaGanadaDe(db, s));
    assert.equal(c.garantia_socio, 48000);
    assert.equal(c.cobrado, 60000, 'los 60.000 de costos que pagó');
    assert.equal(c.garantia_socio + c.cupon_recuperado + c.ganancia_libre, c.cobrado);
  });

  test('tres créditos no devuelven nada del cupón: quedan los 100.000 en la calle', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: antes el 15% de los 60.000
       devolvía 9.000 y dejaba 91.000 expuestos. Con el 80/20 el cupón se sigue
       regalando pero no se amortiza, así que la exposición de Joan por este socio
       NO baja por esta vía: es el cupón entero. Los 12.000 que quedan son el 20%
       de 60.000, todo operativo. */
    const { db, s } = dbCon(3);
    const c = P.contabilidadCupon(db, s);
    assert.equal(c.cupon_prestado, 100000, 'la ficha completa');
    assert.equal(c.cupon_recuperado, 0, 'ya no hay línea de cupón en el reparto');
    assert.equal(c.cupon_pendiente, 100000);
    assert.equal(c.expuesto, 100000, 'lo único que Joan tiene de verdad en riesgo');
    assert.equal(c.saldado, false);
    assert.equal(c.ganancia_libre, 12000, 'el 20% de los 60.000');
    assert.equal(c.ganancia_cupon, 0, 'no hay 15% que liberar');
  });

  test('LA EXPOSICIÓN YA NO BAJA, PERO TAMPOCO SUBE: CON CUALQUIER FICHA Y CON REFERIDOS', () => {
    /* 6-ago-2026 — ESTA PRUEBA EJERCITABA SOLO LA FICHA COMPLETA Y SIN REFERIDOS,
       y por eso las 473 pasaban con el defecto vivo: con el cupón lleno el techo de
       la prestada muerde y los referidos no entran, así que la exposición bajaba
       igual. El cliente de mostrador —la mayoría de los reales— tenía 80.000 de
       hueco libre debajo de ese techo, y ahí cada referido le sumaba exposición.

       23-sep-2026 — DEROGADA LA MITAD de «baja crédito a crédito», por decisión de
       Joan: el cupón ya no se amortiza, así que la exposición se queda en el cupón
       de la ficha para siempre. Lo que NO se deroga es la otra mitad, la que cazó
       el defecto: ni créditos ni referidos la pueden SUBIR por encima del arranque. */
    const expo = (n, ficha, refs) => {
      const { db, s } = dbCon(n, false, ficha, refs);
      return P.contabilidadCupon(db, s);
    };
    let casos = 0;
    ['completa', 'mostrador', 'pelada'].forEach(ficha => {
      const arranque = expo(0, ficha, 0).cupon_prestado;
      [0, 1, 10, 40].forEach(refs => {
        for (let n = 0; n <= 8; n++) {
          const c = expo(n, ficha, refs);
          const donde = ficha + '/' + refs + ' refs/' + n + ' créditos: ';
          casos++;
          assert.equal(c.expuesto, arranque, donde + 'la exposición se movió del cupón ' + arranque);
          // Y el número es EL MISMO que sin referidos: no son exposición.
          assert.equal(c.expuesto, expo(n, ficha, 0).expuesto, donde + 'los referidos la movieron');
        }
      });
    });
    assert.equal(casos, 108, 'el barrido se quedó corto: ' + casos);
    // Y el arranque de cada ficha es su cupón, ni un peso más: 100.000 / 20.000 / 7.000.
    assert.equal(expo(0, 'completa', 40).cupon_prestado, 100000);
    assert.equal(expo(0, 'mostrador', 40).cupon_prestado, 20000,
      'nombre + cédula + celular + WhatsApp');
    assert.equal(expo(0, 'pelada', 40).cupon_prestado, 7000);
    // Los referidos existen y le suman cupo: lo que no suben es el riesgo.
    assert.equal(P.migrarSocio(dbCon(4, false, 'mostrador', 10).db,
                               dbCon(4, false, 'mostrador', 10).s).garantia.referidos, 50000);
    assert.equal(expo(4, 'mostrador', 10).expuesto, 20000,
      'ANTES del 6-ago: 58.000; hasta el 23-sep: 8.000');
    assert.equal(expo(8, 'mostrador', 10).saldado, false, 'el cupón ya no se salda (23-sep-2026)');
  });

  test('pagar TARDE no cambia la cuenta del cupón: misma garantía, misma ganancia', () => {
    /* 23-sep-2026 — DEROGADO por decisión de Joan: esta prueba afirmaba que el
       tarde dejaba menos garantía y más ganancia libre (el bono por puntualidad
       vivía en la garantía). Joan igualó los factores en 0,80 y dejó de amortizar
       el cupón. Estos créditos registran el mismo `gananciaPago` en los dos casos,
       así que el mismo costo tiene que dar la misma cuenta, pague cuando pague. */
    const puntualDb = dbCon(3);
    const puntual = P.contabilidadCupon(puntualDb.db, puntualDb.s);
    const tardeDb = dbCon(3, true);
    const tarde = P.contabilidadCupon(tardeDb.db, tardeDb.s);
    assert.equal(tarde.cupon_recuperado, 0);
    assert.equal(tarde.cupon_recuperado, puntual.cupon_recuperado);
    assert.equal(tarde.garantia_socio, puntual.garantia_socio);
    assert.equal(tarde.ganancia_libre, puntual.ganancia_libre);
    assert.equal(tarde.expuesto, puntual.expuesto);
  });

  test('SE DERIVA DE LOS PAGOS: borrar un pago cambia la cuenta, no la desincroniza', () => {
    /* 23-sep-2026 — el cupón ya no se amortiza (decisión de Joan), así que
       `cupon_recuperado` vale 0 antes y después y ya no sirve para ver un
       contador pegado. La invariante sigue igual de viva con lo que SÍ sale de
       los pagos: lo cobrado, la garantía del socio y la ganancia libre. */
    const { db, s } = dbCon(3);
    const antes = P.contabilidadCupon(db, s);
    // Joan corrige un cobro que no era: el crédito vuelve a estar abierto.
    db.prestamos[2].pagado = false;
    db.prestamos[2].gananciaPago = 0;
    const despues = P.contabilidadCupon(db, s);
    assert.ok(despues.cobrado < antes.cobrado,
      'un contador guardado se habría quedado con los 60.000 para siempre');
    assert.equal(despues.cobrado, 40000);
    assert.equal(despues.ganancia_libre, 8000, 'el 20% de los 40.000');
    assert.equal(despues.cupon_recuperado, 0);
    assert.equal(despues.garantia_socio, P.garantiaGanadaDe(db, s));
  });

  test('la cartera es la suma socio por socio, no una bolsa común', () => {
    const { db, s } = dbCon(3);
    // Un segundo socio sin créditos: su cupón entero sigue en riesgo.
    db.socios.push({ id: 'b', numero: 2, nombre: 'Beto', cedula: '9080706050',
      telefono: '3004445566', whatsappIgual: true, ajusteGarantia: 0,
      referencia: { nombre: '', telefono: '' } });
    const t = P.contabilidadCartera(db);
    assert.equal(t.socios, 2);
    assert.equal(t.por_socio.length, 2);
    assert.equal(t.cupon_recuperado, 0, 'lo que pagó Ana no devuelve el cupón de Beto');
    assert.equal(t.cupon_prestado, P.contabilidadCupon(db, s).cupon_prestado
      + P.contabilidadCupon(db, db.socios[1]).cupon_prestado);
    assert.equal(t.socios_saldados, 0);
  });

  test('el paquete del socio NO lleva ni una palabra de esto', () => {
    const { db, s } = dbCon(3);
    const m = P.migrarSocio(db, s);
    const texto = JSON.stringify(m);
    ['cupon_pendiente', 'cupon_recuperado', 'ganancia', 'operativo', 'amortiza']
      .forEach(k => assert.ok(texto.indexOf(k) === -1, 'al socio le viajó "' + k + '"'));
    // Su cupón sí viaja —es su garantía prestada—, pero no lo que se recuperó.
    assert.equal(m.garantia.cupon, 100000);
  });

  test('un socio sin nada no revienta la contabilidad', () => {
    const db = P.normalizar({ socios: [{ id: 'z', numero: 9, nombre: 'Nadie' }] });
    assert.doesNotThrow(() => P.contabilidadCupon(db, db.socios[0]));
    const c = P.contabilidadCupon(db, db.socios[0]);
    /* 7.000: los 5.000 del nombre y los 2.000 del WhatsApp que normalizar() da
       por sentado. El cupón es DATO POR DATO, así que una ficha casi vacía
       arriesga casi nada —que es exactamente para lo que sirve. */
    assert.equal(c.cupon_prestado, 7000, 'lo poco que da una ficha vacía');
    assert.equal(c.cobrado, 0);
    assert.doesNotThrow(() => P.contabilidadCartera(P.normalizar(null)));
  });
});

describe('el freno por ingreso, expuesto y apagado en el puente (5-ago-2026)', () => {

  function dbConIngreso(ingreso, freno) {
    const d = datosCompletos();
    const s = { id: 'a', numero: 1, nombre: 'Ana', cedula: '1020304050',
      telefono: '3001112233', whatsappIgual: true, email: d.correo, ciudad: d.ciudad,
      direccion: d.direccion, tipoVivienda: d.vivienda, nequi: d.pago,
      telefono2: d.celular2, ubicacion: d.ubicacion,
      referencia: { nombre: 'Luz', telefono: '3009998877' },
      cedulaFrenteFoto: 'x', cedulaReversoFoto: 'y', selfieFoto: 'z',
      ajusteGarantia: 0, ingresoQuincenal: ingreso };
    const config = { negocio: 'Tu Garantía', whatsapp: '' };
    if (freno) config.freno = freno;
    return P.normalizar({ socios: [s], prestamos: [], respaldados: [], config: config });
  }

  test('normalizar deja la casilla de Ajustes lista y APAGADA', () => {
    const db = dbConIngreso(0);
    assert.equal(db.config.freno.activo, false);
    assert.equal(db.config.freno.fraccion_quincena, M.FRENO_INGRESO.fraccion_quincena);
    assert.equal(db.socios[0].ingresoQuincenal, 0);
  });

  test('APAGADO el cupo no se mueve, aunque el socio haya declarado su quincena', () => {
    const db = dbConIngreso(500000);
    assert.equal(P.frenoDe(db, db.socios[0]).activo, false);
    assert.equal(P.cupoDelSocio(db, db.socios[0], 'bronce').cupo, 100000,
      'el cupón completo, sin topar');
  });

  test('ENCENDIDO topa la cuota a la fracción de la quincena', () => {
    const db = dbConIngreso(200000, { activo: true, fraccion_quincena: 0.30 });
    const c = P.cupoDelSocio(db, db.socios[0], 'bronce');
    assert.equal(c.freno.activo, true);
    assert.equal(c.freno.tope_por_ingreso, 50000, '60.000 de cuota máxima / 1,20');
    assert.equal(c.cupo, 50000);
    assert.equal(c.base, 100000, 'la garantía no se toca: lo que se topa es el cupo');
  });

  test('ENCENDIDO pero sin ingreso declarado no le baja el cupo a nadie', () => {
    const db = dbConIngreso(0, { activo: true });
    const c = P.cupoDelSocio(db, db.socios[0], 'bronce');
    assert.equal(c.cupo, 100000);
    assert.equal(c.freno.aplicado, false);
  });

  test('lo enciende Joan, no el motor: nadie más puede prenderlo por accidente', () => {
    // Ni migrarSocio ni el cupo del socio lo activan solos.
    const db = dbConIngreso(200000);
    assert.equal(P.cupoDelSocio(db, db.socios[0]).freno.activo, false);
    assert.equal(M.cupoQuincenal({ acumulada: 500000 }, 'bronce').freno.activo, false);
    assert.equal(M.FRENO_INGRESO.activo, false, 'la constante manda, y está en false');
  });
});

/* ==========================================================================
 * EL PUNTO CIEGO DE UN DÍA — 6-ago-2026
 *
 * `estuvoEnMora` era solo `!!ultimoDiaDeMora`, y la línea de tiempo NO PUEDE VER
 * el tramo vencido cuando la prórroga se registra el mismo día en que la mora
 * arranca: el día del corte no es mora y el día siguiente ya rige el corte
 * nuevo, así que el tramo queda vacío —aunque el socio haya pagado el 1% de ese
 * día.
 *
 * Ese punto ciego YA ESTABA TAPADO para el factor de la garantía (veniaDeMora
 * sumaba `moraYaCobrada`) y ABIERTO para los contadores del nivel, que solo
 * llamaban a estuvoEnMora / ultimoDiaDeMora. Dos caminos para la misma pregunta,
 * y el que había que acordarse de mantener igual se quedó atrás.
 *
 * MEDIDO. Socio con un crédito sucio inicial, 9 quincenas limpias, y el crédito
 * de la decisión con UN día de mora. Pagar cuesta 42.000 y devolver 200.000 de
 * capital → meses_sin_mora 1, ORO. Prorrogar cuesta LOS MISMOS 42.000 y se queda
 * los 200.000 → PLATINO en la primera quincena limpia de después, en vez de en la
 * sexta. Con DOS días de mora se cerraba solo, y eso es justo lo que prueba que
 * era un defecto y no una política. Y como el nivel nunca baja, la ventaja era
 * permanente.
 * ======================================================================== */

describe('un día de mora se comporta igual que dos (6-ago-2026)', () => {

  const CAP = 200000, PCT = 20, COSTO = CAP * PCT / 100;
  const corteDe = f => M.calcularFechaCorte(f);
  const mas = (f, n) => M.iso(M.sumarDias(M.aFechaLocal(f), n));

  const socioBase = () => ({ id: 'S1', numero: 1, nombre: 'Ana', cedula: '123456',
    telefono: '3001112222', whatsappIgual: true, referencia: { nombre: '', telefono: '' },
    gestiones: [], ajusteGarantia: 0 });
  const credito = (id, desembolso, corte) => ({ id: id, numero: 1, socioId: 'S1',
    capital: CAP, costoPct: PCT, fechaDesembolso: desembolso, cicloActual: corte,
    pagado: false, prorrogas: [], abonosCapital: [], comprobantes: [] });

  /* Los dos caminos, con los MISMOS campos que graba crm.html: pagarTotal() y
     registrarProrroga(). */
  function pagar(p, f) {
    const mora = P.moraDelCiclo(p, f);
    p.pagado = true; p.fechaPagado = f; p.cicloPago = P.corteDelCredito(p);
    p.cobroRegistrado = true; p.gananciaPago = COSTO + mora; p.recargoMora = mora;
    return COSTO + mora;
  }
  function prorrogar(p, f) {
    const r = M.liquidarProrroga({ id: p.id, capital: P.capitalActual(p), tasa_aplicada: 0.20,
      costo: Math.round(P.K(p)), fecha_corte: p.cicloActual, estado: 'en_corte',
      prorrogas_usadas: p.prorrogas.length, nivel_socio: 'oro' }, f);
    assert.ok(r.ok, 'la prórroga se tenía que poder registrar');
    p.prorrogas.push({ fecha: r.fecha, ciclo: r.fecha_corte_anterior, monto: r.total_a_pagar,
      mora: r.recargo_mora, aTiempo: r.a_tiempo, diasMora: r.dias_mora,
      nuevoCiclo: r.fecha_corte_nueva });
    p.cicloActual = r.fecha_corte_nueva;
    return r.total_a_pagar;
  }

  /* La cartera de la decisión: un crédito pagado TARDE (para que el reloj de
     meses tenga de dónde arrancar), `limpias` quincenas puntuales, y el crédito
     de la decisión con `dias` de mora. Después, ocho quincenas limpias que se
     agregan de a una para poder mirar el nivel en cada instante posterior. */
  function partida(limpias, dias, modo) {
    const ps = [];
    let f = '2026-01-05';
    const sucio = credito('P0', f, corteDe(f));
    pagar(sucio, mas(sucio.cicloActual, 3));
    ps.push(sucio);
    f = mas(sucio.fechaPagado, 1);
    for (let i = 1; i <= limpias; i++) {
      const c = credito('P' + i, f, corteDe(f));
      pagar(c, c.cicloActual);
      ps.push(c);
      f = mas(c.cicloActual, 1);
    }
    const d = credito('PD', f, corteDe(f));
    const dia = mas(d.cicloActual, dias);
    const cobrado = modo === 'paga' ? pagar(d, dia)
                  : modo === 'prorroga' ? prorrogar(d, dia) : 0;
    ps.push(d);
    // Las quincenas de después son IDÉNTICAS en los dos caminos.
    const post = [];
    let g = mas(dia, 1);
    for (let n = 1; n <= 8; n++) {
      const c = credito('PN' + n, g, corteDe(g));
      pagar(c, c.cicloActual);
      post.push(c);
      g = mas(c.cicloActual, 1);
    }
    return { ps: ps, post: post, decision: d, dia: dia, cobrado: cobrado };
  }
  const escalon = n => M.NIVELES.indexOf(n);
  /* La foto en un instante: los contadores y el nivel con los créditos que el
     socio tenía ESE día. `n` es cuántas quincenas limpias posteriores pasaron. */
  function foto(e, n) {
    const ps = e.ps.concat(e.post.slice(0, n));
    const hoy = n === 0 ? mas(e.dia, 1) : e.post[n - 1].fechaPagado;
    return { hoy: hoy, cont: P.contadoresDeNivel(ps, hoy), nivel: P.nivelDelSocio(ps, hoy),
             garantia: ps.reduce((t, p) => t + P.garantiaGanadaCredito(p), 0) };
  }

  test('EL NÚMERO DEL DEFECTO: con UN día, prorrogar compraba platino y pagar no', () => {
    const paga = partida(9, 1, 'paga'), deja = partida(9, 1, 'prorroga');
    assert.equal(paga.cobrado, 42000, 'costo 40.000 + un día de recargo');
    assert.equal(deja.cobrado, 42000, 'la prórroga cuesta exactamente lo mismo…');
    // …y el que prorroga se queda además con los 200.000 de capital.
    assert.equal(paga.decision.pagado, true);
    assert.equal(deja.decision.pagado, false);
    assert.equal(P.capitalActual(deja.decision), CAP);

    // La mora de ese único día existe, está cobrada, y ahora las DOS preguntas
    // la ven: la de la garantía y la del nivel.
    assert.equal(P.moraDeProrroga(deja.decision.prorrogas[0]), 2000);
    assert.equal(P.estuvoEnMora(deja.decision, mas(deja.dia, 1)), true,
      'ANTES daba false: el tramo vencido de un solo día no se veía');
    assert.equal(P.ultimoDiaDeMora(deja.decision, mas(deja.dia, 1)), deja.dia,
      'el único día que pudo ser mora es el día en que se prorrogó');
    assert.equal(P.veniaDeMora(deja.decision, deja.decision.cicloActual), true,
      'y el §4-bis la seguía viendo, como antes');

    /* El nivel, quincena limpia por quincena limpia. ANTES: el que prorrogó
       llegaba a PLATINO en la primera (meses_sin_mora se había quedado en 5) y el
       que pagó recién en la sexta. */
    const compro = [];
    for (let n = 0; n <= 8; n++) {
      const a = foto(paga, n), b = foto(deja, n);
      if (escalon(b.nivel) > escalon(a.nivel)) compro.push('N=' + n + ' ' + b.nivel + '>' + a.nivel);
      assert.ok(b.cont.meses_sin_mora <= a.cont.meses_sin_mora,
        'N=' + n + ': prorrogar dejó el reloj de meses MÁS alto que pagar');
    }
    assert.deepEqual(compro, [], 'prorrogar compró nivel antes que pagar: ' + compro.join(' · '));
    /* 2-sep-2026: los nombres exactos ('oro' en N=1, 'platino' en N=6) eran de
       la escalera por contadores. La desigualdad de arriba —prorrogar nunca
       llega ANTES que pagar— es la que sobrevive, ahora medida en pesos. */
  });

  test('UN día y DOS días se comportan igual: la trayectoria del nivel es la misma', () => {
    /* Que el defecto se cerrara solo con 2 días es lo que probaba que era un
       defecto. Ahora las dos trayectorias del que prorroga son idénticas. */
    const trayectoria = e => {
      const t = [];
      for (let n = 0; n <= 8; n++) t.push(foto(e, n).nivel);
      return t;
    };
    const uno = trayectoria(partida(9, 1, 'prorroga'));
    assert.deepEqual(uno, trayectoria(partida(9, 2, 'prorroga')));
    /* 2-sep-2026: el literal de nueve 'oro' era de la escalera por contadores;
       lo que se fija es que las dos trayectorias son IDÉNTICAS y de niveles
       reales — un día más de mora no puede torcer el camino del nombre. */
    uno.forEach(n => assert.ok(M.NIVELES.includes(n)));
    // Y el que pagó sí llega, en los dos casos, y en el mismo instante.
    assert.deepEqual(trayectoria(partida(9, 1, 'paga')), trayectoria(partida(9, 2, 'paga')));
  });

  test('prorrogar EN FECHA sigue sin ser mora: no se castiga al que no se atrasó', () => {
    const t = partida(9, 0, 'prorroga');
    assert.equal(t.cobrado, 40000, 'sin un peso de recargo');
    assert.equal(P.estuvoEnMora(t.decision, mas(t.dia, 5)), false,
      'no hubo mora, así que el arreglo no puede inventarla');
    assert.equal(P.garantiaGanadaCredito(t.decision), M.acumularGarantia(40000, true),
      'y la garantía se le acredita al factor completo, como siempre');
  });

  test('BARRIDO GRANDE DE INCENTIVOS: cero inversiones, y ahora también con 1 día', () => {
    /* La comparación es contra los caminos de NO pagar y en TODOS los instantes
       posteriores, que es donde vivía el defecto: mirando solo el día de la
       decisión los dos caminos daban lo mismo y el barrido pasaba. */
    let comparaciones = 0;
    const peores = [];
    [0, 1, 2, 4, 9, 10].forEach(limpias => {
      [0, 1, 2, 3, 4, 5, 10, 20, 60, 127].forEach(dias => {
        const paga = partida(limpias, dias, 'paga');
        const otros = { vencido: partida(limpias, dias, 'vencido'),
                        prorroga: partida(limpias, dias, 'prorroga') };
        for (let n = 0; n <= 8; n++) {
          const a = foto(paga, n);
          Object.keys(otros).forEach(k => {
            const b = foto(otros[k], n);
            const donde = limpias + '/' + dias + '/N=' + n + ' vs ' + k + ': ';
            comparaciones += 4;
            if (escalon(b.nivel) > escalon(a.nivel)) peores.push(donde + 'nivel');
            if (b.cont.meses_sin_mora > a.cont.meses_sin_mora) peores.push(donde + 'meses');
            if (b.cont.racha > a.cont.racha) peores.push(donde + 'racha');
            if (b.cont.a_tiempo > a.cont.a_tiempo) peores.push(donde + 'a_tiempo');
            /* Y por peso de COSTO PACTADO, no pagar nunca puede rendir más.
               23-sep-2026, decisión de Joan: el divisor es el costo, no lo
               cobrado — la mora es sanción, no precio, y no genera garantía.
               Se mide el crédito de la decisión: lo demás es igual en los dos. */
            if (otros[k].cobrado > 0) {
              comparaciones++;
              const costoDe = e => e.decision.pagado
                ? e.decision.gananciaPago - e.decision.recargoMora
                : e.decision.prorrogas.reduce((t, pr) => t + P.costoDeProrroga(pr), 0);
              const porPeso = e => P.garantiaGanadaCredito(e.decision) / costoDe(e);
              if (porPeso(otros[k]) > porPeso(paga) + 1e-9) {
                peores.push(donde + 'garantía por peso de costo');
              }
            }
          });
        }
      });
    });
    /* 4.860 = 6 historiales × 10 moras × 9 instantes × 2 caminos de no pagar × 4
       salidas, más una comparación de garantía por peso en el camino que sí paga
       algo (la prórroga). Si el barrido se encoge, esta cuenta lo dice. */
    assert.equal(comparaciones, 4860, 'el barrido se quedó corto: ' + comparaciones);
    assert.deepEqual(peores, [], 'no pagar quedó MEJOR que pagar en ' + peores.length +
      ' salidas: ' + peores.slice(0, 12).join(' · '));
  });

  test('LA MORA ES UNA SOLA VERDAD: no quedan dos caminos que mantener iguales', () => {
    const PUENTE_SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'puente.js'), 'utf8');
    const i = PUENTE_SRC.indexOf('function ultimoDiaDeMora(');
    assert.ok(i >= 0, 'la verdad única tiene que existir y tener nombre');
    const cuerpo = PUENTE_SRC.slice(i, PUENTE_SRC.indexOf('\n  }', i));
    assert.match(cuerpo, /ultimoDiaDeMoraEnLaLinea/, 'le falta la línea de tiempo');
    assert.match(cuerpo, /ultimoDiaDeMoraCobrada/, 'le falta el recargo ya cobrado');
    // Y el §4-bis pregunta lo mismo que el nivel, sin sumarle nada aparte.
    const j = PUENTE_SRC.indexOf('function veniaDeMora(');
    assert.ok(j >= 0);
    const venia = PUENTE_SRC.slice(j, PUENTE_SRC.indexOf('\n  }', j));
    assert.match(venia, /estuvoEnMora/, 'el §4-bis se escribió su propia versión de la mora');
    assert.ok(!/\|\|/.test(venia),
      'el §4-bis volvió a sumarle una segunda prueba con un ||: esa era la forma del defecto');
    assert.ok(!/function\s+moraYaCobrada/.test(PUENTE_SRC),
      'el segundo camino tiene que haber desaparecido, no quedar al lado');
    ['ultimoDiaDeMora', 'ultimoDiaDeMoraCobrada', 'estuvoEnMora', 'veniaDeMora',
     'estadoParaNivel', 'contadoresDeNivel'].forEach(f =>
      assert.equal(typeof P[f], 'function', 'el puente tiene que exportar ' + f));
  });
});

/* ==========================================================================
 * LOS REFERIDOS SALIERON DE LA GARANTÍA PRESTADA — 6-ago-2026 (tarde)
 *
 * Segundo intento sobre el mismo defecto, y el primero está acá porque explica
 * por qué hacía falta un segundo.
 *
 * POR LA MAÑANA se topó la garantía prestada COMPLETA (cupón por datos +
 * referidos) en 100.000, más un segundo tope hasta la garantía ganada. Eso clava
 * la exposición por socio en 100.000 —lo que Joan pidió literalmente— y arregla al
 * socio de ficha COMPLETA, que es el único que llena los 100.000.
 *
 * PERO EL CLIENTE DE MOSTRADOR es la mayoría de los reales: nombre + cédula +
 * celular + WhatsApp, 20.000 de cupón, y 80.000 de hueco libre bajo el techo donde
 * el tope no muerde nunca. Medido, exposición por referidos y créditos pagados:
 *
 *     refs  créd 0    1       2       3       4       8
 *        0  20.000  17.000  14.000  11.000   8.000   0 (saldado)
 *       10  20.000  32.000  44.000  56.000  58.000  46.000
 *       40  20.000  32.000  44.000  56.000  68.000  76.000
 *
 * Un socio YA SALDADO volvía a expuesto 46.000 con diez referidos, y `saldado`
 * pasaba de true a false. La raíz: cada peso de costo que paga el padrino le
 * acredita 0,75 de tope nuevo (FACTOR_GARANTIA) mientras el 15% solo devuelve
 * 0,15. La exposición nueva entra cinco veces más rápido que la vieja se va.
 *
 * LO QUE SE HIZO: los referidos dejan de ser garantía PRESTADA y pasan a ser su
 * propia parte. Suben el CUPO, no son exposición y no respaldan el préstamo con
 * garantía (eso último importa: la ganada se presta uno a uno, así que acreditarlos
 * como ganada habría cambiado una exposición que se ve por una que no).
 *
 * Por eso ahora es ESTRUCTURAL y no un tope bien elegido: no hay número de
 * referidos, ni ficha, ni historia que mueva la exposición.
 * ======================================================================== */

describe('los referidos no pueden subirle la exposición a Joan (6-ago-2026)', () => {

  const refs = n => Array.from({ length: n }, (_, i) => ({ nombre: 'R' + i, pago: true }));
  const CANTIDADES = [0, 1, 2, 5, 13, 40, 100, 500, 5000];

  /* Las tres fichas que de verdad hay en el mostrador, con su cupón al lado. La
     de mostrador es la que el tope de la mañana no llegaba a tocar. */
  const FICHAS = {
    completa: datosCompletos(),                                              // 100.000
    mostrador: { nombre: 'Ana', cedula: '1020304050', celular: '3001112233',
                 whatsapp: true },                                           //  20.000
    pelada: { nombre: 'Ana' }                                                //   5.000
  };

  /* Los costos que deja un socio con n créditos de 100.000 pagados en fecha, tal
     como los arma el puente para amortizarCupon: costo 20.000, garantía 15.000 y
     3.000 que devuelven cupón. Es la escalera con la que se midió la tabla. */
  const costosDe = (n, nProrrogas) => {
    const c = [];
    for (let i = 0; i < n; i++) {
      c.push({ monto: 20000, aTiempo: true, producto: 'quincenal', tipo: 'pago_final',
               fecha: '2026-01-' + String(i + 1).padStart(2, '0') });
    }
    for (let k = 0; k < (nProrrogas || 0); k++) {
      c.push({ monto: 20000, aTiempo: true, producto: 'quincenal', tipo: 'costo_prorroga',
               fecha: '2026-02-' + String(k + 1).padStart(2, '0') });
    }
    return c;
  };
  // La garantía ganada que dejan esos mismos costos: el 75% de cada uno.
  const ganadaDe = (n, nProrrogas) =>
    costosDe(n, nProrrogas).reduce((t, c) => t + M.acumularGarantia(c.monto, true), 0);

  // Lo que Joan tiene de verdad en riesgo por un socio: el cupón que no volvió.
  function expuesto(entrada, costos) {
    const d = M.desglosarGarantia(entrada);
    return M.amortizarCupon(costos || [], { cuponPrestado: d.prestada });
  }
  const caso = (ficha, nRefs, nCreditos, nProrrogas) => ({
    entrada: { datos: FICHAS[ficha], referidos: refs(nRefs),
               acumulada: ganadaDe(nCreditos, nProrrogas) },
    costos: costosDe(nCreditos, nProrrogas)
  });
  const expuestoDe = (ficha, nRefs, nCreditos, nProrrogas) => {
    const c = caso(ficha, nRefs, nCreditos, nProrrogas);
    return expuesto(c.entrada, c.costos).expuesto;
  };

  test('LA TABLA DEL DEFECTO, CELDA POR CELDA: el de mostrador ya no sube', () => {
    /* 23-sep-2026 — DEROGADA la fila que bajaba (20.000, 17.000 … 0, saldado en
       el crédito 8), por decisión de Joan: el cupón SE SIGUE REGALANDO pero YA
       NO SE AMORTIZA (REPARTO_COSTO.cupon = 0); sale del 20% de la empresa. La
       exposición del de mostrador es su cupón de 20.000 y ningún crédito la
       baja. Lo que esta tabla vigila sigue intacto: que NADA la suba. */
    assert.equal(M.REPARTO_COSTO.cupon, 0, 'si el cupón vuelve a amortizarse, la fila vuelve a bajar');
    const plana = [20000, 20000, 20000, 20000, 20000, 20000];
    assert.deepEqual([0, 1, 2, 3, 4, 8].map(n => expuestoDe('mostrador', 0, n, 0)), plana,
      'los créditos pagados ya no bajan la exposición: el cupón no se amortiza');
    // Y las otras dos filas son IDÉNTICAS a la primera, no una escalera hacia arriba.
    [10, 40].forEach(nRefs => {
      assert.deepEqual([0, 1, 2, 3, 4, 8].map(n => expuestoDe('mostrador', nRefs, n, 0)),
        plana, nRefs + ' referidos movieron la exposición');
    });
    /* Los números viejos, escritos para que se vea el tamaño del arreglo: con diez
       referidos, el socio del crédito 4 estaba en 58.000 y el SALDADO en 46.000. */
    [58000, 46000, 68000, 76000].forEach(viejo => {
      assert.ok(![expuestoDe('mostrador', 10, 4, 0), expuestoDe('mostrador', 10, 8, 0),
                  expuestoDe('mostrador', 40, 4, 0), expuestoDe('mostrador', 40, 8, 0)]
        .includes(viejo), 'volvió un número de la tabla vieja: ' + viejo);
    });
  });

  test('LOS REFERIDOS NO MUEVEN LA EXPOSICIÓN NI LA GANANCIA, con cualquier ficha y cualquier número', () => {
    /* 23-sep-2026 — DEROGADO «el socio saldado sigue saldado», por decisión de
       Joan: el cupón ya no se amortiza, así que nadie se salda, ni con 40
       créditos. La invariante que esta prueba cuidaba era otra y sigue viva:
       ningún número de referidos le devuelve exposición a Joan ni le encoge la
       ganancia libre (el defecto viejo la llevaba de 71.758 a 68.701). */
    Object.keys(FICHAS).forEach(ficha => {
      const cero = expuesto(caso(ficha, 0, 40, 0).entrada, costosDe(40, 0));
      const cupon = M.desglosarGarantia(caso(ficha, 0, 40, 0).entrada).cupon;
      assert.equal(cero.expuesto, cupon, ficha + ': la exposición no es el cupón entero');
      assert.equal(cero.saldado, false, ficha + ': se saldó sin línea de cupón');
      const peores = [];
      CANTIDADES.forEach(n => {
        const x = expuesto(caso(ficha, n, 40, 0).entrada, costosDe(40, 0));
        if (x.expuesto !== cero.expuesto) peores.push(ficha + '/' + n + ' → expuesto ' + x.expuesto);
        if (x.saldado) peores.push(ficha + '/' + n + ' → apareció saldado');
        if (x.ganancia_libre !== cero.ganancia_libre) {
          peores.push(ficha + '/' + n + ' → ganancia libre ' + x.ganancia_libre);
        }
      });
      assert.deepEqual(peores, [], 'los referidos movieron la cuenta: ' + peores.join(' · '));
    });
  });

  test('EL SOCIO QUE NO HA PAGADO NADA: ni un peso de exposición por referidos', () => {
    const peores = [];
    Object.keys(FICHAS).forEach(ficha => {
      const solo = expuestoDe(ficha, 0, 0, 0);
      CANTIDADES.forEach(n => {
        const e = caso(ficha, n, 0, 0).entrada;
        const d = M.desglosarGarantia(e);
        if (expuestoDe(ficha, n, 0, 0) !== solo) peores.push(ficha + '/' + n + ' exposición');
        if (d.prestada !== d.cupon) peores.push(ficha + '/' + n + ' prestada ≠ cupón');
        // Sin un peso ganado los referidos tampoco le suben el cupo: el tope los frena.
        if (d.referidos !== 0) peores.push(ficha + '/' + n + ' cupo por referidos');
      });
    });
    assert.deepEqual(peores, [], 'se movió algo: ' + peores.join(' · '));
    // El número del defecto del primer intento: 500 referidos y 2.600.000 de cupo.
    const con500 = { datos: datosCompletos(), referidos: 500, acumulada: 0 };
    assert.equal(M.garantiaPorReferidos(500), 2500000, 'valen 2.500.000…');
    assert.equal(M.desglosarGarantia(con500).referidos, 0, '…y no se le acreditan');
    assert.equal(M.desglosarGarantia(con500).referidos_sin_tope, 2500000,
      'pero el Panel puede explicar la resta, no mostrar un número que no cuadra');
    assert.equal(M.cupoQuincenal(con500, 'bronce').cupo, 100000, 'ANTES: 2.600.000');
    assert.equal(expuesto(con500).expuesto, 100000, 'ANTES: 2.600.000 de exposición');
  });

  test('BARRIDO: la exposición NUNCA sube — ficha × referidos × créditos × prórrogas', () => {
    /* Las cuatro dimensiones juntas, que es lo que faltaba: la batería vieja
       barría referidos e historia pero SIEMPRE con la ficha completa, y ahí el
       techo de la prestada tapaba el agujero. */
    const FICHAS_ORDEN = Object.keys(FICHAS);
    const REFS = [0, 1, 2, 5, 13, 40];
    const PRORROGAS = [0, 1, 2];
    let casos = 0;
    const peores = [];
    FICHAS_ORDEN.forEach(ficha => {
      const cupon = M.garantiaPorDatos(FICHAS[ficha]).total;
      PRORROGAS.forEach(pr => {
        REFS.forEach(nRefs => {
          let anterior = Infinity;
          let saldadoYa = false;
          for (let n = 0; n <= 15; n++) {
            const c = caso(ficha, nRefs, n, pr);
            const x = expuesto(c.entrada, c.costos);
            const d = M.desglosarGarantia(c.entrada);
            const donde = ficha + '/' + nRefs + ' refs/' + n + ' créd/' + pr + ' pró: ';
            casos++;
            // 1. Nunca sube al avanzar la historia del socio.
            if (x.expuesto > anterior) {
              peores.push(donde + 'subió ' + anterior + ' → ' + x.expuesto);
            }
            // 2. Nunca pasa del cupón por los datos, que es el arranque.
            if (x.expuesto > cupon) peores.push(donde + 'se pasó del cupón ' + cupon);
            // 3. Un referido más no la mueve NI UN PESO, con todo lo demás igual.
            if (x.expuesto !== expuestoDe(ficha, 0, n, pr)) {
              peores.push(donde + 'los referidos la movieron');
            }
            // 4. Y saldado no se des-salda.
            if (saldadoYa && !x.saldado) peores.push(donde + 'dejó de estar saldado');
            if (x.saldado) saldadoYa = true;
            // 5. La prestada es el cupón y nada más: es de dónde sale todo esto.
            if (d.prestada !== d.cupon) peores.push(donde + 'la prestada creció');
            anterior = x.expuesto;
          }
        });
      });
    });
    // 3 fichas × 3 prórrogas × 6 cantidades de referidos × 16 historias.
    assert.equal(casos, 864, 'el barrido se quedó corto: ' + casos);
    assert.deepEqual(peores, [], 'la exposición se movió en ' + peores.length +
      ' casos: ' + peores.slice(0, 10).join(' · '));
  });

  test('los referidos SÍ suben el cupo, y hasta la garantía que el socio se ganó', () => {
    /* El premio no se murió: al que ya viene pagando, cada referido le sigue
       sumando 5.000 de cupo. Lo que se murió es que eso fuera plata expuesta. */
    const e = n => ({ datos: FICHAS.mostrador, referidos: n, acumulada: 300000 });
    assert.equal(M.desglosarGarantia(e(0)).referidos, 0);
    assert.equal(M.desglosarGarantia(e(1)).referidos, 5000);
    assert.equal(M.desglosarGarantia(e(4)).referidos, 20000);
    assert.equal(M.cupoQuincenal(e(4), 'bronce').cupo, 20000 + 300000 + 20000);
    // Con la ficha COMPLETA también suman: ya no comparten techo con el cupón.
    const f = n => ({ datos: datosCompletos(), referidos: n, acumulada: 300000 });
    assert.equal(M.desglosarGarantia(f(2)).referidos, 10000,
      'ANTES daban 0: el cupón lleno ocupaba todo el techo de la prestada');
    assert.equal(M.cupoQuincenal(f(2), 'bronce').cupo, 410000);
    // Y el tope: no pasan de lo que el socio se ganó pagando.
    assert.equal(M.desglosarGarantia({ datos: FICHAS.pelada, referidos: 100,
      acumulada: 3000 }).referidos, 3000, 'hasta lo que se ganó y ni un peso más');
    assert.equal(M.desglosarGarantia({ datos: FICHAS.pelada, referidos: 100,
      acumulada: 1000000 }).referidos, 500000, 'y hasta lo que valen');
  });

  test('LOS REFERIDOS NO RESPALDAN: el préstamo con garantía solo mira lo que pagó él', () => {
    /* Acá está la razón por la que NO acreditan garantía ganada a secas, que era la
       forma más corta de decir "no son exposición": la ganada se presta uno a uno
       (maximoRespaldado), así que con 40 referidos serían 200.000 de capital de
       Joan saliendo contra algo que el padrino no pagó. Y encima invisible, porque
       `expuesto` mira el cupón y no el capital del respaldado. */
    const sinRefs = { datos: FICHAS.mostrador, referidos: 0, acumulada: 300000 };
    const conRefs = { datos: FICHAS.mostrador, referidos: 40, acumulada: 300000 };
    assert.equal(M.desglosarGarantia(conRefs).referidos, 200000, 'le suman 200.000 de cupo…');
    assert.equal(M.maximoRespaldado(conRefs), M.maximoRespaldado(sinRefs),
      '…y NI UNO de respaldo: eso habría sido plata de Joan contra nada');
    assert.equal(M.maximoRespaldado(conRefs), 300000, 'solo la ganada, uno a uno');
    assert.equal(M.desglosarGarantia(conRefs).ganada, 300000,
      'la ganada no se toca: los referidos son otra parte, no un alias suyo');
    // Y sin nada pagado, cuarenta referidos no abren un peso de respaldado.
    assert.equal(M.maximoRespaldado({ datos: datosCompletos(), referidos: 40 }), 0);
  });

  test('EL TOPE ES UNA SOLA PALANCA, y `techo_prestada` quedó derogado', () => {
    const e = extra => Object.assign({ datos: datosCompletos(), referidos: 10,
                                       acumulada: 500000 }, extra);
    assert.deepEqual(M.TOPE_REFERIDOS, { hasta_la_ganada: true },
      'la única palanca que queda: hasta la garantía ganada');
    assert.equal(M.desglosarGarantia(e()).referidos, 50000,
      'los diez completos, porque ya se ganó medio millón');
    // Apagada: sin tope, el comportamiento viejo, para poder compararlo.
    assert.equal(M.desglosarGarantia(e({ tope_referidos: { hasta_la_ganada: false },
      referidos: 500 })).referidos, 2500000);
    /* Y AUNQUE SE APAGUE, la exposición no se mueve: eso es la diferencia con el
       primer intento. Antes el tope era lo único que la sostenía. */
    assert.equal(M.desglosarGarantia(e({ tope_referidos: { hasta_la_ganada: false },
      referidos: 500 })).prestada, M.CUPON_KYC_MAXIMO);
    assert.equal(expuesto(e({ tope_referidos: { hasta_la_ganada: false }, referidos: 500 }))
      .expuesto, M.CUPON_KYC_MAXIMO, 'ANTES: 2.600.000');
    // `techo_prestada` era el techo compartido con el cupón. Ya no se lee.
    assert.equal(M.desglosarGarantia(e({ tope_referidos: { techo_prestada: 0 } })).referidos,
      50000, 'un techo en cero no puede frenar lo que ya no es prestada');
    assert.equal(M.desglosarGarantia(e({ tope_referidos: { techo_prestada: 130000 } })).referidos,
      50000);
    assert.throws(() => M.desglosarGarantia(e({ tope_referidos: 'mucho' })),
      /se esperaba un objeto/);
    // La firma nueva: el tope solo depende de la ganada.
    assert.equal(M.topeGarantiaPorReferidos(80000), 80000);
    assert.equal(M.topeGarantiaPorReferidos(0), 0);
    assert.equal(M.topeGarantiaPorReferidos(0, { hasta_la_ganada: false }), Infinity);
  });

  test('LA CUENTA ES UNA SOLA: garantiaTotal y desglosarGarantia no pueden divergir', () => {
    const casos = [
      {}, { datos: datosCompletos() },
      { datos: datosCompletos(), referidos: 3, acumulada: 250000 },
      { datos: FICHAS.pelada, referidos: 40, acumulada: 0 },
      { datos: FICHAS.pelada, referidos: 40, acumulada: 12000 },
      { datos: datosCompletos(), referidos: 500, acumulada: 800000, ajuste: -900000 },
      { referidos: 9, acumulada: 30000, tope_referidos: { hasta_la_ganada: false } }
    ];
    casos.forEach(c => {
      const t = M.garantiaTotal(c), d = M.desglosarGarantia(c);
      assert.equal(t.total, d.total, JSON.stringify(c));
      assert.equal(t.referidos, d.referidos, 'el tope se aplica en las dos: ' + JSON.stringify(c));
      assert.equal(t.cupon, d.cupon);
      // Y el total son las TRES partes, sin un peso perdido en el medio.
      assert.equal(d.total, d.ganada + d.prestada + d.referidos, JSON.stringify(c));
    });
    // Y las dos salen de la misma función, no de dos sumas parecidas.
    const MOTOR_SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'motor.js'), 'utf8');
    const src = MOTOR_SRC.slice(MOTOR_SRC.indexOf('function garantiaTotal('));
    assert.match(src.slice(0, src.indexOf('\n  }')), /partesDeGarantia/,
      'garantiaTotal se volvió a escribir su propia suma');
  });

  test('EL PUENTE LO PASA, y el tope de Ajustes mueve el cupo pero nunca el riesgo', () => {
    const d = datosCompletos();
    const s = { id: 'a', numero: 1, nombre: 'Ana', cedula: '1020304050',
      telefono: '3001112233', whatsappIgual: true, email: d.correo, ciudad: d.ciudad,
      direccion: d.direccion, tipoVivienda: d.vivienda, nequi: d.pago,
      telefono2: d.celular2, ubicacion: d.ubicacion,
      referencia: { nombre: 'Luz', telefono: '3009998877' },
      cedulaFrenteFoto: 'x', cedulaReversoFoto: 'y', selfieFoto: 'z', ajusteGarantia: 0 };
    const ahijados = [1, 2, 3].map(i => ({ id: 'r' + i, numero: 10 + i, nombre: 'Ref' + i,
      cedula: '90' + i, telefono: '300', referidoPor: 'a' }));
    const prestamos = ahijados.map((r, i) => ({ id: 'p' + i, numero: 1, socioId: r.id,
      capital: 200000, costoPct: 20, fechaDesembolso: '2026-01-05', cicloActual: '2026-01-15',
      cicloPago: '2026-01-15', pagado: true, fechaPagado: '2026-01-15', gananciaPago: 40000,
      prorrogas: [], abonosCapital: [] }));
    const db = P.normalizar({ socios: [s].concat(ahijados), prestamos: prestamos,
      respaldados: [], config: {} });

    assert.equal(P.referidosDe(db, s).length, 3, 'los tres ahijados');
    assert.equal(P.referidosDe(db, s).filter(r => r.pago).length, 3,
      'la clave es `pago`: lo que se mira es que pagaron, no que pagaran puntual');
    assert.equal(P.topeReferidosDe(db), undefined, 'sin dato en Ajustes manda el motor');
    // Ficha completa y cero pagos propios: los tres referidos no le suben el cupo.
    assert.equal(P.cupoDelSocio(db, s, 'bronce').cupo, 100000);
    assert.equal(P.contabilidadCupon(db, s).expuesto, 100000);
    // Joan apaga el tope en Ajustes: el cupo sube 15.000 y la exposición NO se mueve.
    db.config.topeReferidos = { hasta_la_ganada: false };
    assert.deepEqual(P.topeReferidosDe(db), db.config.topeReferidos);
    assert.equal(P.cupoDelSocio(db, s, 'bronce').cupo, 115000);
    assert.equal(P.migrarSocio(db, s).garantia.referidos, 15000);
    assert.equal(P.contabilidadCupon(db, s).expuesto, 100000,
      'ANTES 115.000: el cupo de los referidos era exposición');
    assert.equal(P.migrarSocio(db, s).referidos.pagaron, 3, 'y el paquete los cuenta');
  });
});

/* ==========================================================================
 * EL CUPO NO DESCONTABA EL CAPITAL QUE YA ESTÁ AFUERA — 6-ago-2026
 *
 * `comprometidaDe` contaba solo respaldados abiertos, así que cupoDelSocio —y el
 * cupo que la app le promete al socio— no descontaba el capital QUINCENAL
 * vigente. Cada prórroga le subía el cupo sin que devolviera un peso. Medido, con
 * un crédito de 100.000 abierto y la ficha de mostrador:
 *
 *   créditos previos  prórrogas  ganada   comprometida  cupo     en la calle
 *                  0          0        0             0  20.000      120.000
 *                  0          2   30.000             0  50.000      150.000
 *                 14          2  240.000             0 260.000      360.000
 *
 * Y era una asimetría literal: para el préstamo con garantía sí se descontaba
 * (maximoRespaldado daba 0 donde el quincenal daba 37.500). El Panel avisaba con
 * `revisarCupo.pasaSumando`, pero es un confirm() que se puede saltar y la app ya
 * le había prometido el número al socio.
 *
 * Ahora la regla vive en el motor y es una sola para los dos productos: el capital
 * afuera —respaldados MÁS quincenales— se descuenta de la garantía antes de dar
 * cupo. Ver desglosarGarantia y entradaCupo del puente.
 * ======================================================================== */

describe('el cupo descuenta el capital que ya está afuera (6-ago-2026)', () => {

  const CORTE = '2026-01-15';
  const mas = (f, d) => M.iso(M.sumarDias(M.aFechaLocal(f), d));

  /* Un socio de mostrador (cupón 20.000) con `previos` créditos de 100.000 ya
     pagados en fecha y, si se pide, uno de 100.000 TODAVÍA ABIERTO con
     `nProrrogas` prórrogas pagadas en fecha. Es la escalera de la tabla. */
  function dbCalle(previos, nProrrogas, sinAbierto) {
    const s = { id: 'a', numero: 1, nombre: 'Ana Perez', cedula: '1020304050',
      telefono: '3001112233', whatsappIgual: true, ajusteGarantia: 0,
      referencia: { nombre: '', telefono: '' } };
    const db = P.normalizar({ socios: [s], prestamos: [], respaldados: [], config: {} });
    for (let i = 0; i < previos; i++) {
      const corte = mas(CORTE, 15 * i);
      db.prestamos.push({ id: 'c' + i, numero: i + 1, socioId: 'a', capital: 100000,
        costoPct: 20, fechaDesembolso: mas(corte, -12), cicloActual: corte, cicloPago: corte,
        pagado: true, fechaPagado: corte, gananciaPago: 20000, cobroRegistrado: true,
        prorrogas: [], abonosCapital: [], comprobantes: [] });
    }
    if (!sinAbierto) {
      const corte = mas(CORTE, 15 * previos);
      const prs = [];
      for (let k = 0; k < (nProrrogas || 0); k++) {
        prs.push({ fecha: mas(corte, 15 * k), ciclo: mas(corte, 15 * k),
                   monto: 20000, mora: 0, aTiempo: true });
      }
      db.prestamos.push({ id: 'abierto', numero: previos + 1, socioId: 'a', capital: 100000,
        costoPct: 20, fechaDesembolso: mas(corte, -12),
        cicloActual: mas(corte, 15 * (nProrrogas || 0)), pagado: false, gananciaPago: 0,
        prorrogas: prs, abonosCapital: [], comprobantes: [] });
    }
    return { db, s };
  }
  const afueraDe = (db, s) => P.capitalQuincenalDe(db, s) + P.comprometidaDe(db, s);

  test('LA TABLA DEL DEFECTO: el cupo ya no sube con cada prórroga', () => {
    const fila = (previos, pr) => {
      const { db, s } = dbCalle(previos, pr);
      const q = P.cupoDelSocio(db, s, 'bronce');
      return { ganada: P.garantiaGanadaDe(db, s), comprometida: q.comprometida,
               cupo: q.cupo, afuera: afueraDe(db, s), calle: q.cupo + afueraDe(db, s) };
    };
    const a = fila(0, 0), b = fila(0, 2), c = fila(14, 2);
    /* 23-sep-2026 — cifras nuevas por el 80/20 de Joan (antes 75%: 30.000 y
       240.000). A mano: cada costo de 20.000 deja 16.000; dos prórrogas,
       32.000; catorce créditos más esas dos, 256.000. La tabla de la cabecera
       es la del 6-ago y se deja como quedó: es la evidencia del defecto. */
    assert.deepEqual([a.ganada, b.ganada, c.ganada], [0, 32000, 256000]);
    // Los 100.000 abiertos, que antes no contaban para nada.
    assert.deepEqual([a.afuera, b.afuera, c.afuera], [100000, 100000, 100000]);
    // Lo comprometido es lo que el capital afuera se come de la garantía:
    // 20.000 de cupón; 20.000 + 32.000; y los 100.000 enteros.
    assert.deepEqual([a.comprometida, b.comprometida, c.comprometida],
      [20000, 52000, 100000], 'ANTES: 0, 0 y 0');
    // La prórroga sigue sin subir el cupo mientras el capital esté afuera, y en
    // la fila de 14 créditos el cupo es la garantía (276.000) menos los 100.000.
    assert.deepEqual([a.cupo, b.cupo, c.cupo], [0, 0, 176000], 'ANTES: 20.000, 50.000 y 260.000');
    assert.deepEqual([a.calle, b.calle, c.calle], [100000, 100000, 276000],
      'ANTES: 120.000, 150.000 y 360.000');
  });

  test('una prórroga no puede subirle el cupo: paga costo, no devuelve capital', () => {
    const cupo = pr => P.cupoDelSocio(dbCalle(14, pr).db, dbCalle(14, pr).s, 'bronce').cupo;
    /* Cada prórroga le suma garantía ganada porque paga 20.000 de costo —eso
       está bien y es la regla— pero el capital sigue afuera, así que lo que puede
       pedir DE NUEVO sube exactamente esa garantía, no esa garantía más los
       100.000 que ya tiene. 23-sep-2026: al 80% son 16.000 por prórroga (antes
       15.000), y LAS DOS suben lo mismo: la cifra vieja decía que la segunda no
       subía, lo que contradecía este mismo comentario. */
    const porProrroga = M.acumularGarantia(20000, true);
    // 20.000 del cupón de mostrador + 14 créditos al 80% de 20.000, menos los
    // 100.000 abiertos.
    assert.equal(cupo(0), 20000 + 14 * porProrroga - 100000);
    assert.equal(cupo(1) - cupo(0), porProrroga, 'la primera prórroga');
    assert.equal(cupo(2) - cupo(1), porProrroga, 'la segunda sube lo mismo');
    const enLaCalle = pr => cupo(pr) + afueraDe(dbCalle(14, pr).db, dbCalle(14, pr).s);
    [0, 1, 2].forEach(pr => {
      const g = P.cupoDelSocio(dbCalle(14, pr).db, dbCalle(14, pr).s, 'bronce').total;
      assert.equal(enLaCalle(pr), g, pr + ' prórrogas: la calle se pasó de la garantía');
    });
  });

  test('LA MISMA REGLA EN LOS DOS PRODUCTOS: la asimetría se cerró', () => {
    /* El número de la asimetría: con 37.500 de garantía ganada y capital abierto,
       maximoRespaldado daba 0 y el cupo quincenal daba 37.500. Mismo concepto, dos
       comportamientos. Ahora el capital afuera se descuenta en los dos. */
    const e = { datos: {}, referidos: [], acumulada: 37500, capital_quincenal: 100000 };
    assert.equal(M.maximoRespaldado(e), 0);
    assert.equal(M.cupoQuincenal(e, 'bronce').cupo, 0, 'ANTES: 37.500');
    // Y por los dos canales da lo mismo: el que ya lo metió en `comprometida` no
    // lo cuenta dos veces (es lo que hace el Panel para el respaldado).
    const porComprometida = { datos: {}, referidos: [], acumulada: 37500, comprometida: 100000 };
    assert.equal(M.cupoQuincenal(porComprometida, 'bronce').cupo,
                 M.cupoQuincenal(e, 'bronce').cupo);
    assert.equal(M.maximoRespaldado(porComprometida), M.maximoRespaldado(e));
    // Los dos canales SE SUMAN cuando de verdad son dos cosas distintas.
    const d = M.desglosarGarantia({ acumulada: 500000, comprometida: 100000,
                                    capital_quincenal: 50000 });
    assert.equal(d.capital_afuera, 150000);
    assert.equal(d.comprometida, 150000);
    assert.equal(d.ganada_libre, 350000);
    assert.equal(d.base_cupo, 350000);
    assert.throws(() => M.desglosarGarantia({ capital_quincenal: -1 }), /negativo/);
  });

  test('BARRIDO: el cupo más el capital afuera NUNCA pasa de la garantía', () => {
    const FICHAS = [{}, { nombre: 'A', cedula: '1', celular: '3', whatsapp: true },
                    datosCompletos()];
    let casos = 0;
    const peores = [];
    FICHAS.forEach((datos, iF) => {
      [0, 5, 40].forEach(nRefs => {
        [0, 15000, 45000, 240000].forEach(acumulada => {
          [0, 50000, 300000].forEach(comprometida => {
            [0, 37500, 100000, 500000].forEach(quincenal => {
              const e = { datos: datos, referidos: nRefs, acumulada: acumulada,
                          comprometida: comprometida, capital_quincenal: quincenal };
              const d = M.desglosarGarantia(e);
              const q = M.cupoQuincenal(e, 'bronce');
              const resp = M.maximoRespaldado(e);
              const afuera = comprometida + quincenal;
              const donde = 'ficha' + iF + '/' + nRefs + ' refs/' + acumulada + ' ganada/' +
                            comprometida + '+' + quincenal + ' afuera: ';
              casos++;
              if (d.capital_afuera !== afuera) peores.push(donde + 'capital_afuera');
              // LO QUE PUEDE PEDIR MÁS LO QUE YA TIENE ≤ SU GARANTÍA. Si el capital
              // afuera ya se pasó solo, el cupo tiene que ser cero.
              if (q.cupo + afuera > Math.max(d.total, afuera)) {
                peores.push(donde + 'cupo ' + q.cupo + ' + afuera ' + afuera + ' > ' + d.total);
              }
              if (q.cupo > Math.max(0, d.total - afuera)) peores.push(donde + 'cupo de más');
              // Y el respaldado, contra la GANADA, con la misma cuenta.
              if (resp + afuera > Math.max(d.ganada, afuera)) peores.push(donde + 'respaldo');
              if (resp > Math.max(0, d.ganada - afuera)) peores.push(donde + 'respaldo de más');
              // Los referidos no abren respaldo por ningún camino.
              if (resp > Math.max(0, acumulada - afuera)) peores.push(donde + 'respaldo por refs');
            });
          });
        });
      });
    });
    assert.equal(casos, 3 * 3 * 4 * 3 * 4, 'el barrido se quedó corto: ' + casos);
    assert.deepEqual(peores, [], peores.length + ' casos en la calle de más: ' +
      peores.slice(0, 10).join(' · '));
  });

  test('BARRIDO EN EL PUENTE: con dbs de verdad, y con el respaldado en el medio', () => {
    let casos = 0;
    const peores = [];
    [0, 1, 2, 5, 14].forEach(previos => {
      [0, 1, 2].forEach(pr => {
        [false, true].forEach(sinAbierto => {
          const { db, s } = dbCalle(previos, pr, sinAbierto);
          /* Y un préstamo con garantía abierto encima, cuando la ganada alcanza:
             es el caso en que los dos productos se pisan. */
          const ganada = P.garantiaGanadaDe(db, s);
          if (ganada >= 50000) {
            db.respaldados.push({ id: 'r1', numero: 1, socioId: 'a', capital: 50000,
              plazoMeses: 2, pagado: false,
              cuotas: [{ n: 1, fecha: '2026-03-15', capital: 25000, costo: 2500,
                         total: 27500, pagado: false },
                       { n: 2, fecha: '2026-04-15', capital: 25000, costo: 2500,
                         total: 27500, pagado: false }] });
          }
          const q = P.cupoDelSocio(db, s, 'bronce');
          const afuera = afueraDe(db, s);
          const donde = previos + ' previos/' + pr + ' pró/' + (sinAbierto ? 'sin' : 'con') +
                        ' abierto: ';
          casos++;
          if (q.cupo + afuera > Math.max(q.total, afuera)) {
            peores.push(donde + 'cupo ' + q.cupo + ' + afuera ' + afuera + ' > ' + q.total);
          }
          if (q.capital_afuera !== afuera) peores.push(donde + 'el motor no vio todo el capital');
          if (q.respaldo_disponible + afuera > Math.max(q.ganada, afuera)) {
            peores.push(donde + 'respaldo');
          }
          /* Y EL PAQUETE DEL SOCIO DICE LO MISMO: la app arma su cupo con
             `total` menos `comprometida`, así que la comprometida que viaja tiene
             que ser TODO el capital afuera y no solo el del respaldado. */
          const g = P.migrarSocio(db, s).garantia;
          if (g.comprometida !== Math.min(afuera, g.total)) {
            peores.push(donde + 'el paquete llevó ' + g.comprometida + ' y afuera hay ' + afuera);
          }
          if (g.capital_afuera !== afuera) peores.push(donde + 'paquete: capital_afuera');
        });
      });
    });
    assert.equal(casos, 30, 'el barrido se quedó corto: ' + casos);
    assert.deepEqual(peores, [], peores.join(' · '));
  });

  test('LO QUE FALTA ESTÁ EN socio.html, y es UNA línea: el recorte a la ganada', () => {
    /* HONESTIDAD SOBRE EL RESTO. El paquete ya lleva el capital afuera completo,
       pero socio.html lo vuelve a recortar contra la garantía GANADA antes de
       usarlo (abrir(), `comprometida: Math.min(comprometidaCruda, ganada)`). Ese
       recorte era correcto cuando la comprometida solo podía venir de un
       respaldado —que está topado por la ganada— y deja de serlo ahora: el capital
       quincenal SÍ puede pasarse de la ganada, y ahí la app sigue mostrando un cupo
       más alto que el del Panel.

       MEDIDO, con 100.000 de capital afuera y la ficha de mostrador:

         previos  pró  garantía  cupo Panel  cupo app  brecha
               0    0    20.000           0    20.000  20.000
               0    2    50.000           0    20.000  20.000   (antes: 50.000)
              14    2   260.000     160.000   160.000       0   (antes: 100.000)

       La brecha es exactamente `max(0, capital afuera − garantía ganada)` y por
       eso desaparece sola en cuanto el socio tiene historia. El arreglo es cambiar
       ese Math.min para que recorte contra el TOTAL, como hace el motor; no se hizo
       acá porque socio.html no se toca en este cambio.

       El respaldado NO tiene brecha: ahí el recorte a la ganada da lo mismo que la
       cuenta del motor, y se comprueba abajo. */
    const cupoDeLaApp = paq => {
      const g = paq.garantia, ganada = Math.max(0, Number(g.acumulada || 0));
      const comprometida = Math.min(Number(g.comprometida || 0), ganada);
      return { cupo: M.calcularCupo(Math.max(0, Number(g.total || 0) - comprometida), 'bronce'),
               respaldo: M.maximoRespaldado({ datos: {}, referidos: 0, acumulada: ganada,
                                              ajuste: 0, comprometida: comprometida }) };
    };
    const peores = [];
    [0, 1, 2, 5, 14].forEach(previos => {
      [0, 1, 2].forEach(pr => {
        const { db, s } = dbCalle(previos, pr);
        const q = P.cupoDelSocio(db, s, 'bronce');
        const app = cupoDeLaApp(P.migrarSocio(db, s));
        const afuera = afueraDe(db, s);
        const donde = previos + '/' + pr + ': ';
        // La app nunca puede mostrar MENOS que el Panel, ni más que la brecha conocida.
        if (app.cupo < q.cupo) peores.push(donde + 'la app quedó por debajo del Panel');
        if (app.cupo - q.cupo > Math.max(0, afuera - q.ganada)) {
          peores.push(donde + 'brecha ' + (app.cupo - q.cupo) + ' mayor que la conocida');
        }
        // Y en el respaldado no hay brecha ninguna: el recorte da la misma cuenta.
        if (app.respaldo !== q.respaldo_disponible) {
          peores.push(donde + 'respaldo ' + app.respaldo + ' ≠ ' + q.respaldo_disponible);
        }
      });
    });
    assert.deepEqual(peores, [], peores.join(' · '));
    /* Las tres cifras de la tabla van en el comentario y NO en un assert: si se
       clavaran acá, arreglar socio.html rompería esta prueba y el arreglo parecería
       el error. Lo que se exige es lo que tiene que valer antes y después: la app
       nunca por debajo del Panel, y nunca por encima de la brecha conocida. Con
       socio.html arreglado las tres brechas son cero y estos asserts siguen verdes. */
    const brecha = (previos, pr) => {
      const { db, s } = dbCalle(previos, pr);
      return cupoDeLaApp(P.migrarSocio(db, s)).cupo - P.cupoDelSocio(db, s, 'bronce').cupo;
    };
    [[0, 0], [0, 2], [14, 2]].forEach(([p, pr]) => {
      assert.ok(brecha(p, pr) >= 0 && brecha(p, pr) <= 20000,
        p + '/' + pr + ': la brecha se agrandó a ' + brecha(p, pr) +
        ' (antes del arreglo del cupo iba hasta 100.000)');
    });
  });

  test('el puente no cuenta dos veces: `comprometidaDe` y `capitalQuincenalDe` son distintos', () => {
    /* Son dos funciones y no una a propósito: el Panel necesita el respaldado solo
       (le suma el quincenal por su cuenta, con la inversa del motor, para el tope
       del préstamo con garantía) y el CUPO necesita los dos. Si `comprometidaDe`
       devolviera los dos, crm.html los restaría dos veces y el respaldado de un
       socio con quincenal abierto quedaría en menos de lo que le toca. */
    const { db, s } = dbCalle(14, 0);
    assert.equal(P.comprometidaDe(db, s), 0, 'no tiene respaldados abiertos');
    assert.equal(P.capitalQuincenalDe(db, s), 100000, 'y tiene 100.000 en la calle');
    // entradaGarantia NO lleva el quincenal; entradaCupo SÍ. Es toda la diferencia.
    assert.equal(P.entradaGarantia(db, s).capital_quincenal, undefined);
    assert.equal(P.entradaCupo(db, s).capital_quincenal, 100000);
    assert.equal(P.entradaCupo(db, s).comprometida, 0);
    /* Y un abono a capital baja lo que está afuera, peso a peso: es la otra mitad
       de la promesa. Si el capital afuera resta cupo, devolver capital tiene que
       devolverlo. Garantía 244.000 (20.000 de cupón + 224.000 de catorce créditos
       al 80% de 20.000; decía 230.000 con el 75%, cambio del 23-sep-2026)
       menos los 60.000 que le quedan afuera. */
    assert.equal(P.cupoDelSocio(db, s, 'bronce').total, 244000);
    db.prestamos[db.prestamos.length - 1].abonosCapital = [{ fecha: '2026-02-01', monto: 40000 }];
    assert.equal(P.capitalQuincenalDe(db, s), 60000);
    assert.equal(P.cupoDelSocio(db, s, 'bronce').cupo, 244000 - 60000);
  });
});

/* ==========================================================================
 * LA BIENVENIDA Y EL SELLO DE VERSIÓN — 6-ago-2026
 *
 * Los dos salieron del mismo día y del mismo susto. Joan abrió la app, vio que
 * podía pedir 308.000 donde este motor da 145.000, y no era un error de cuenta:
 * era una copia publicada el 4 de agosto, con el 90% de garantía por costo y el
 * cupo multiplicado por el factor de nivel. Dos apps con la misma cara y dos
 * respuestas distintas, sin forma de saber cuál se estaba mirando.
 *
 * Estas pruebas fijan las dos cosas que quedaron de ahí: que la bienvenida dura
 * lo que se decidió que durara —y que la animación cabe dentro de ese tiempo— y
 * que la versión y la fecha de las reglas salen de UNA constante cada una, no
 * de un literal repetido en cada pantalla.
 * ======================================================================== */

describe('la bienvenida dura lo que se pidió, y la animación le cabe adentro', () => {

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');

  /* 28-ago-2026 — ESTAS DOS BÚSQUEDAS ESTABAN EN EL CUERPO DEL describe Y CON
     assert DENTRO, y eso es una trampa peor que el fallo que vigilan: cuando la
     búsqueda falla, el assert lanza ANTES de que se registre ninguna prueba, y
     las seis de este bloque NO FALLAN — DESAPARECEN. El total baja de 854 a 848
     y en verde. Pasó de verdad hoy: bastó meter un <script> nuevo en el <head>.

     Ahora las dos devuelven null si no encuentran nada, y quien se queja es una
     prueba de verdad, la primera de abajo. Una prueba que se borra sola no
     vigila nada. */

  /* El mínimo que la bienvenida se queda en pantalla, declarado en ARRANQUE. */
  const minimo = (() => {
    const m = /var MINIMO_BIENVENIDA = (\d+);/.exec(SOCIO);
    return m ? Number(m[1]) : null;
  })();

  /* El plazo de seguridad: el que quita la bienvenida cuando el script grande
     revienta y nadie más la va a quitar.

     Se busca POR CONTENIDO, no por «el primer </script>». Antes se cortaba el
     archivo en el primer cierre y se daba por hecho que ese era el splash; el
     día que entró la guarda de HTTPS por delante, esa cuenta dejó de valer. Lo
     que identifica a este script es lo que hace, no dónde está. */
  const plazo = (() => {
    const bloques = [...SOCIO.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
      .map(m => m[1].trim());
    for (const b of bloques) {
      const m = /\}, (\d+)\);$/.exec(b);
      if (m) return Number(m[1]);
    }
    return null;
  })();

  test('las dos medidas se encuentran — si no, esto se queda sin vigilar', () => {
    assert.ok(minimo !== null, 'socio.html ya no declara MINIMO_BIENVENIDA');
    assert.ok(plazo !== null,
      'el splash se quedó sin plazo de seguridad: eso es una app que no abre');
  });

  test('ya no es un parpadeo: se queda al menos segundo y medio', () => {
    assert.ok(minimo >= 1500,
      'la bienvenida bajó a ' + minimo + ' ms; a 700 ms Joan pidió expresamente verla más');
  });

  test('pero no se vuelve una espera: no pasa de tres segundos', () => {
    assert.ok(minimo <= 3000,
      minimo + ' ms de logo es una app lenta, y eso lo paga el socio en cada apertura');
  });

  test('el plazo de seguridad no puede ser el que la quita', () => {
    /* Si el plazo quedara por debajo del mínimo —o pegado a él— sería él quien
       decide, y el mínimo no serviría de nada: la bienvenida se iría igual de
       rápido en el caso bueno y en el caso roto. */
    assert.ok(plazo >= minimo + 1000,
      'el plazo (' + plazo + ') tiene que quedar claramente por encima del mínimo (' + minimo + ')');
    assert.ok(plazo <= 6000,
      'con el script muerto, ' + plazo + ' ms mirando el logo es demasiado');
  });

  test('la animación termina ANTES del mínimo: nada se corta a la mitad', () => {
    /* Esta es la prueba que de verdad justifica el número. Cada pieza de la
       bienvenida entra con retardo propio; si la última terminara después del
       mínimo, la bienvenida se iría con algo a medio aparecer, que es peor que
       no animar. Se miden solo las de ENTRADA (hola-sello y hola-sube): el
       lustre, el halo y el aura son bucles y a propósito no terminan. */
    const css = SOCIO.slice(SOCIO.indexOf('/* ---------------- la bienvenida'),
                            SOCIO.indexOf('</style>'));
    const re = /animation:hola-(sube|sello)\s+([\d.]+)s\s+(?:ease|cubic-bezier\([^)]*\))\s*(?:([\d.]+)s)?\s*both/g;
    const finales = [];
    let m;
    while ((m = re.exec(css))) finales.push(parseFloat(m[2]) + (m[3] ? parseFloat(m[3]) : 0));

    assert.ok(finales.length >= 4,
      'se encontraron ' + finales.length + ' animaciones de entrada: el barrido no está midiendo nada');
    const ultima = Math.max.apply(null, finales);
    assert.ok(ultima * 1000 <= minimo,
      'la última pieza aparece a los ' + ultima + ' s y la bienvenida se va a los ' +
      (minimo / 1000) + ' s');
  });

  test('`sube` no está declarado dos veces: el de las pestañas se lo comía', () => {
    /* Vivió así un tiempo: la bienvenida declaraba su propio @keyframes sube y,
       al ser el último del archivo, pisaba el de .panel. Dos reglas con el mismo
       nombre no conviven, y la que perdía era la que anima cada cambio de
       pestaña — o sea, la que se ve cien veces más. */
    const veces = (SOCIO.match(/@keyframes sube\b/g) || []).length;
    assert.equal(veces, 1, '@keyframes sube aparece ' + veces + ' veces');
  });

  test('sigue respetando a quien pidió menos movimiento', () => {
    const bloque = SOCIO.slice(SOCIO.indexOf('/* ---------------- la bienvenida'),
                               SOCIO.indexOf('</style>'));
    const i = bloque.lastIndexOf('@media (prefers-reduced-motion:reduce)');
    assert.ok(i >= 0, 'la bienvenida se quedó sin su regla de movimiento reducido');
    const regla = bloque.slice(i);
    /* 23-oct-2026 — la bienvenida nueva (la G de oro, propuesta A) cambió el
       filete por el anillo que gira (.giro) y suma el destello y la chispa:
       todo lo que se mueve tiene que estar en la regla. */
    ['#hola .sello', '#hola .aura', '#hola .halo', '#hola .giro', '#hola .destello', '#hola .chispa'].forEach(sel => {
      assert.ok(regla.indexOf(sel) >= 0,
        sel + ' se anima y nadie lo apaga con el movimiento reducido');
    });
  });
});

describe('la app dice qué versión es y de cuándo son sus reglas', () => {

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');

  test('el motor publica la fecha de sus reglas', () => {
    assert.match(M.REGLAS_VIGENTES_DESDE, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(M.REGLAS_VIGENTES_DESDE >= '2026-08-05',
      'las reglas del reparto 75/10/15 y el cupo uno a uno son del 5-ago-2026');
  });

  test('la fecha no es un adorno: el motor que la lleva es el que da 145.000', () => {
    /* Si alguien sube la fecha sin cambiar las reglas —o al revés— el sello del
       pie vuelve a mentir, y entonces no sirve para nada. Estas cuatro son las
       reglas que separan este motor de la copia que daba 308.000. */
    assert.equal(M.REPARTO_COSTO.garantia, 0.8, 'era 0,90 en la copia vieja');
    assert.equal(M.acumularGarantia(60000, true), 48000, 'eran 54.000');
    assert.equal(M.calcularCupo(145000, 'plata'), 145000, 'eran 308.000, garantía × 2');
    assert.equal(M.FACTOR_CUPO, undefined, 'el factor de cupo está derogado');
  });

  test('VERSION_APP se declara una sola vez, y antes del pie que la lee', () => {
    const veces = (SOCIO.match(/var VERSION_APP = /g) || []).length;
    assert.equal(veces, 1, 'VERSION_APP declarado ' + veces + ' veces: eso son dos verdades');
    assert.match(SOCIO, /var VERSION_APP = '\d{4}-\d{2}-\d{2}';/);
    assert.ok(SOCIO.indexOf('var VERSION_APP') < SOCIO.indexOf('function pie('),
      'el pie la lee: tiene que estar declarada antes');
  });

  test('el pie no escribe la versión a mano: la lee de las dos constantes', () => {
    const i = SOCIO.indexOf('\nfunction selloDeVersion(');
    assert.ok(i >= 0, 'socio.html ya no declara selloDeVersion');
    const cuerpo = SOCIO.slice(i, SOCIO.indexOf('\nfunction ', i + 1));
    assert.match(cuerpo, /VERSION_APP/);
    assert.match(cuerpo, /M\.REGLAS_VIGENTES_DESDE/);
    assert.ok(!/\d{4}-\d{2}-\d{2}/.test(cuerpo),
      'hay una fecha escrita a mano en selloDeVersion: ese es justo el defecto que cura');
  });

  test('y el sello sale en las dos formas del pie, no solo en una', () => {
    /* El socio que entra por el enlace de WhatsApp ve el otro pie, y es
       precisamente el que más probable tiene una copia vieja en el teléfono. */
    const i = SOCIO.indexOf('\nfunction pie(');
    const cuerpo = SOCIO.slice(i, SOCIO.indexOf('\nfunction ', i + 1));
    const veces = (cuerpo.match(/selloDeVersion\(\)/g) || []).length;
    assert.equal(veces, 2, 'pie() llama a selloDeVersion ' + veces + ' veces: son dos ramas');
  });

  test('la bienvenida la pinta desde esa misma constante', () => {
    assert.match(SOCIO, /id="holaVersion"/, 'la bienvenida ya no tiene dónde poner la versión');
    assert.match(SOCIO, /v\.textContent = 'Versión ' \+ VERSION_APP/,
      'si se escribe a mano en el HTML, la del splash y la del pie se separan el primer día');
  });

  test('el service worker subió de número con esta versión', () => {
    /* Un teléfono con la app instalada y sin señal sirve lo que tenga guardado.
       Si el número no sube, `activate` no borra la caché anterior y ese teléfono
       se queda con la app del 4 de agosto: exactamente el caso que empezó todo. */
    const SW = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    const m = /const CACHE = 'tugarantia-v(\d+)';/.exec(SW);
    assert.ok(m, 'sw.js ya no declara CACHE con la forma tugarantia-vN');
    assert.ok(Number(m[1]) >= 2, 'la caché sigue en v' + m[1] + ', la de antes de este cambio');
  });
});

describe('la hoja de estilos de la app no tiene comentarios rotos', () => {

  /* POR QUÉ EXISTE ESTA PRUEBA — 6-ago-2026.
     Al escribir la bienvenida nueva quedó un cierre de comentario de más entre
     dos comentarios. CSS no avisa: el navegador se traga la regla siguiente y
     sigue como si nada. La regla que se perdió era el color del sello de
     versión, así que el texto salió en el color heredado y quedó a 1:1 contra
     el fondo — invisible. Nadie lo habría notado sin medir el píxel.

     Un cierre suelto es de las poquísimas cosas de CSS que se pueden comprobar
     leyendo el archivo, y cuesta veinte líneas. Vale la pena tenerla.

     (Y sí: escribir el par de caracteres dentro de este mismo comentario cerró
     el comentario de JavaScript y tumbó el archivo entero de pruebas. El mismo
     defecto, en el otro lenguaje, media hora después.) */

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');

  const estilos = (() => {
    const i = SOCIO.indexOf('<style>');
    const j = SOCIO.indexOf('</style>');
    assert.ok(i >= 0 && j > i, 'socio.html se quedó sin bloque <style>');
    return SOCIO.slice(i + 7, j);
  })();

  test('cada /* se cierra, y ningún */ anda suelto', () => {
    let dentro = false, linea = 1, abrioEn = 0;
    for (let k = 0; k < estilos.length - 1; k++) {
      if (estilos[k] === '\n') { linea++; continue; }
      if (!dentro && estilos[k] === '/' && estilos[k + 1] === '*') { dentro = true; abrioEn = linea; k++; continue; }
      if (dentro && estilos[k] === '*' && estilos[k + 1] === '/') { dentro = false; k++; continue; }
      assert.ok(!(!dentro && estilos[k] === '*' && estilos[k + 1] === '/'),
        'hay un */ suelto cerca de la línea ' + linea + ' del <style>');
    }
    assert.equal(dentro, false,
      'quedó un comentario sin cerrar, abierto en la línea ' + abrioEn + ' del <style>');
  });

  test('las llaves cuadran: ninguna regla se quedó abierta', () => {
    /* Sin los comentarios, que llevan llaves adentro a propósito. */
    const limpio = estilos.replace(/\/\*[\s\S]*?\*\//g, '');
    const abre = (limpio.match(/\{/g) || []).length;
    const cierra = (limpio.match(/\}/g) || []).length;
    assert.equal(abre, cierra, abre + ' llaves abiertas contra ' + cierra + ' cerradas');
  });

  test('y la bienvenida no se quedó sin ninguna de sus capas', () => {
    /* Si una capa desaparece del HTML, la pantalla sigue abriendo y se ve
       "bien": simplemente pierde el material y vuelve a ser un rectángulo negro
       con un logo. Eso es justo lo que se acaba de cambiar. */
    /* 23-oct-2026 — el filete se volvió el anillo (.orbita) y entró la G de oro. */
    ['class="placa"', 'class="aura"', 'class="grano"', 'class="vineta"',
     'class="halo"', 'class="sello"', 'class="lema"', 'class="orbita"', 'class="g-grande"']
      .forEach(m => assert.ok(SOCIO.indexOf(m) >= 0, 'la bienvenida perdió ' + m));
  });
});

/* ==========================================================================
 * EL CÓDIGO DE ACCESO — 10-ago-2026
 *
 * El cliente entra con su cédula y un código de 5 caracteres que le manda Joan,
 * no con los últimos 4 de su celular. Estas pruebas fijan las tres cosas que
 * hacen que eso sea una mejora y no un cambio de forma: que el código no se
 * pueda adivinar, que la app y el Panel entiendan exactamente lo mismo por
 * "código", y que nadie entre sin uno.
 * ======================================================================== */

describe('el código de acceso: forma y azar', () => {

  /* Un azar de mentira pero determinista, para poder exigir el código exacto. */
  const azarFijo = xs => { let i = 0; return () => xs[i++ % xs.length]; };

  test('son 5 caracteres del alfabeto sin confundibles', () => {
    assert.equal(M.LARGO_CODIGO_ACCESO, 5);
    const c = M.generarCodigoAcceso(azarFijo([0, 0.5, 0.99, 0.25, 0.75]));
    assert.equal(c.length, 5);
    assert.match(c, /^[0-9A-HJKMNP-TV-Z]{5}$/);
    for (const ch of c) assert.ok(M.ALFABETO_CODIGO.indexOf(ch) >= 0, ch + ' no es del alfabeto');
  });

  test('nunca salen I, L, O ni U: son las que se dictan mal por WhatsApp', () => {
    /* Barrido del alfabeto entero por cada posición, no tres casos sueltos. */
    for (let k = 0; k < M.ALFABETO_CODIGO.length; k++) {
      const c = M.generarCodigoAcceso(() => k / M.ALFABETO_CODIGO.length);
      assert.ok(!/[ILOU]/.test(c), 'salió ' + c);
    }
  });

  test('usa el azar que le pasan, y revienta si le pasan basura', () => {
    // Si ignorara el azar y usara Math.random, el Panel no podría darle uno
    // criptográfico y el código sería adivinable conociendo la semilla.
    assert.equal(M.generarCodigoAcceso(() => 0), '00000');
    assert.equal(M.generarCodigoAcceso(() => 0.999999), 'ZZZZZ');
    assert.throws(() => M.generarCodigoAcceso(() => 1), /azar/);
    assert.throws(() => M.generarCodigoAcceso(() => -0.1), /azar/);
    assert.throws(() => M.generarCodigoAcceso(() => 'x'), /azar/);
  });

  test('reparte parejo: 32 valores del azar dan los 32 caracteres, sin repetir', () => {
    /* Si el reparto estuviera sesgado —un Math.round de más, un off-by-one— el
       espacio real de códigos sería menor que los 33 millones que promete el
       comentario del motor, y toda la seguridad de esto es ese número. */
    const vistos = new Set();
    for (let k = 0; k < 32; k++) vistos.add(M.generarCodigoAcceso(() => (k + 0.5) / 32).charAt(0));
    assert.equal(vistos.size, 32, 'el alfabeto no se usa entero: ' + vistos.size + ' de 32');
  });
});

describe('el código de acceso: lo que el cliente teclea', () => {

  test('perdona minúsculas, espacios y guiones', () => {
    assert.equal(M.normalizarCodigoAcceso('k7qp3'), 'K7QP3');
    assert.equal(M.normalizarCodigoAcceso(' K7 QP3 '), 'K7QP3');
    assert.equal(M.normalizarCodigoAcceso('K7-QP-3'), 'K7QP3');
  });

  test('endereza los confundibles: la O que es cero, la I que es uno', () => {
    assert.equal(M.normalizarCodigoAcceso('OK7Q3'), '0K7Q3');
    assert.equal(M.normalizarCodigoAcceso('IK7Q3'), '1K7Q3');
    assert.equal(M.normalizarCodigoAcceso('LK7Q3'), '1K7Q3');
    assert.equal(M.normalizarCodigoAcceso('UK7Q3'), 'VK7Q3');
    // Y el resultado de enderezar es un código válido, no un intermedio raro.
    assert.ok(M.codigoAccesoValido('ok7q3'));
  });

  test('cuatro no alcanzan y seis sobran', () => {
    assert.equal(M.normalizarCodigoAcceso('K7QP'), null);
    assert.equal(M.normalizarCodigoAcceso('K7QP33'), null);
    assert.equal(M.normalizarCodigoAcceso(''), null);
    assert.equal(M.normalizarCodigoAcceso(null), null);
    assert.equal(M.normalizarCodigoAcceso(12345), null);
  });

  test('todo lo que genera se puede volver a leer — barrido de 3.000', () => {
    /* El defecto clásico de este par de funciones es que generar y normalizar se
       separen: un carácter que sale del generador y que el normalizador tira. */
    let n = 0;
    for (let i = 0; i < 3000; i++) {
      const c = M.generarCodigoAcceso(() => ((i * 37 + n++ * 11) % 1000) / 1000);
      assert.equal(M.normalizarCodigoAcceso(c), c, c + ' se genera pero no se puede leer');
      assert.equal(M.normalizarCodigoAcceso(c.toLowerCase()), c);
    }
  });

  test('limpiarCodigoAcceso es la MISMA cuenta, sin exigir largo', () => {
    /* La app la llama en cada tecla. Si limpiara distinto, el cliente vería su
       código escrito bien en pantalla y la app le diría que no existe. */
    assert.equal(M.limpiarCodigoAcceso('k7'), 'K7');
    assert.equal(M.limpiarCodigoAcceso('o-i'), '01');
    assert.equal(M.limpiarCodigoAcceso(''), '');
    for (const t of ['k7qp3', ' K7 QP3 ', 'ok7q3', 'K7QP', 'K7QP33']) {
      const limpio = M.limpiarCodigoAcceso(t);
      const norm = M.normalizarCodigoAcceso(t);
      assert.equal(norm, limpio.length === 5 ? limpio : null, 'se separaron con ' + t);
    }
  });

  test('no es el CL-0001: ese es el número de orden y se adivina contando', () => {
    /* El centinela del cambio. Si alguien vuelve a usar el código de cliente
       como llave, esto se cae. */
    assert.equal(M.normalizarCodigoAcceso('CL-0001'), null,
      'CL-0001 no puede pasar por código de acceso: es la lista de llegada');
  });
});

describe('entrar con código: el puente', () => {

  const socio = (id, ced, cod) => ({ id: id, numero: 1, nombre: 'Ana', cedula: ced,
    telefono: '3001112233', codigoAcceso: cod, ajusteGarantia: 0,
    referencia: { nombre: '', telefono: '' } });

  const dbCon = socios => P.normalizar({ socios: socios, prestamos: [], respaldados: [],
    config: { negocio: 'Tu Garantía', whatsapp: '' } });

  test('entra con su cédula y su código', () => {
    const db = dbCon([socio('a', '52111222', 'K7QP3')]);
    assert.equal(P.buscarSocio(db, '52111222', 'K7QP3').id, 'a');
    assert.equal(P.buscarSocio(db, '52.111.222', 'k7qp3').id, 'a', 'puntos y minúsculas');
    assert.equal(P.buscarSocio(db, '52111222', 'K7-QP-3').id, 'a', 'guiones');
    assert.equal(P.buscarSocio(db, '52111222', 'K7QP4'), null, 'código de otro');
    assert.equal(P.buscarSocio(db, '52111223', 'K7QP3'), null, 'cédula de otro');
  });

  test('los últimos 4 del celular YA NO ABREN NADA', () => {
    /* Es el cambio entero. Si esta prueba se cae, la puerta vieja volvió. */
    const db = dbCon([socio('a', '52111222', 'K7QP3')]);
    assert.equal(P.buscarSocio(db, '52111222', '2233'), null);
    assert.equal(P.buscarSocio(db, '52111222', '3001112233'), null);
  });

  test('también entra con su CELULAR y su código (20-ago-2026)', () => {
    /* El primer cliente real del APK no pudo entrar: su ficha no tiene cédula,
       como 11 de 16 ese día — el CRM conoce a la gente por el celular. OJO: el
       secreto sigue siendo el código; el celular solo identifica. Los últimos
       4 solos siguen sin abrir nada (la prueba de arriba lo vigila). */
    const db = dbCon([socio('a', '', 'K7QP3')]);          // ficha SIN cédula
    assert.equal(P.buscarSocio(db, '3001112233', 'K7QP3').id, 'a');
    assert.equal(P.buscarSocio(db, '573001112233', 'K7QP3').id, 'a', 'con el 57 de adelante');
    assert.equal(P.buscarSocio(db, '300 111 2233', 'K7QP3').id, 'a', 'con espacios');
    assert.equal(P.buscarSocio(db, '3001112233', 'K7QP4'), null, 'celular bien, código de otro');
    assert.equal(P.buscarSocio(db, '3001112234', 'K7QP3'), null, 'celular de otro');
    assert.equal(P.buscarSocio(db, '1112233', 'K7QP3'), null,
      'un pedazo del celular no identifica: 10 dígitos o nada');
  });

  test('con cédula Y celular en la ficha, entra por cualquiera de los dos', () => {
    const db = dbCon([socio('a', '52111222', 'K7QP3')]);
    assert.equal(P.buscarSocio(db, '52111222', 'K7QP3').id, 'a', 'por cédula');
    assert.equal(P.buscarSocio(db, '3001112233', 'K7QP3').id, 'a', 'por celular');
  });

  test('el que todavía no tiene código NO entra, ni con el campo vacío', () => {
    /* Si "sin código" dejara pasar, sería la contraseña de todos los clientes a
       los que Joan aún no se lo generó — o sea, de la cartera entera el día 1. */
    const db = dbCon([socio('a', '52111222', '')]);
    assert.equal(P.buscarSocio(db, '52111222', ''), null);
    assert.equal(P.buscarSocio(db, '52111222', '     '), null);
    assert.equal(P.buscarSocio(db, '52111222', 'K7QP3'), null);
    assert.equal(P.buscarSocio(db, '52111222', null), null);
    assert.equal(P.buscarSocio(db, '52111222', undefined), null);
  });

  test('el código de uno no abre la cuenta del otro', () => {
    const db = dbCon([socio('a', '52111222', 'K7QP3'),
                      Object.assign(socio('b', '79000111', 'M4XZ8'), { numero: 2 })]);
    assert.equal(P.buscarSocio(db, '52111222', 'M4XZ8'), null,
      'el código de b con la cédula de a no puede entrar a ninguna de las dos');
    assert.equal(P.buscarSocio(db, '79000111', 'M4XZ8').id, 'b');
  });

  test('sinCodigoAcceso dice exactamente a quiénes les falta', () => {
    const db = dbCon([socio('a', '52111222', 'K7QP3'),
                      Object.assign(socio('b', '79000111', ''), { numero: 2 }),
                      Object.assign(socio('c', '80000222', 'CL-0001'), { numero: 3 })]);
    const faltan = P.sinCodigoAcceso(db).map(s => s.id).sort();
    assert.deepEqual(faltan, ['b', 'c'],
      'el que tiene CL-0001 en el campo cuenta como SIN código: eso no es un código');
  });

  test('normalizar le pone el campo vacío al cliente viejo, no un código', () => {
    /* Un Panel de antes del 10-ago no tiene codigoAcceso. Si normalizar se lo
       inventara, dos clientes podrían nacer con el mismo o —peor— con uno que
       Joan nunca vio y que nadie le mandó. Nace vacío y lo crea él. */
    const db = P.normalizar({ socios: [{ id: 'a', numero: 1, nombre: 'Viejo',
      cedula: '52111222', telefono: '3001112233' }] });
    assert.equal(db.socios[0].codigoAcceso, '');
    assert.equal(db.socios[0].codigoEnviadoEn, null);
    assert.equal(P.codigoAccesoDe(db.socios[0]), '');
  });
});

describe('la app y el Panel, después del cambio', () => {

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');

  test('no quedan cuentas de prueba en la app', () => {
    /* Joan las mandó borrar el 10-ago: con clientes de verdad entrando, una
       cuenta inventada solo sirve para que alguien crea que esos números son
       suyos. */
    assert.ok(!/var DEMOS\s*=/.test(SOCIO), 'volvió el bloque DEMOS');
    assert.ok(!/function buscarDemo/.test(SOCIO), 'volvió buscarDemo');
    assert.ok(!/79111000/.test(SOCIO), 'quedó la cédula de la cuenta demo escrita en la app');
    assert.ok(!/esDemo/.test(SOCIO), 'quedó viva la bandera esDemo');
    assert.ok(!/Joan Hispanista/.test(SOCIO), 'quedó el nombre de la cuenta demo');
  });

  test('la app ya no pide ni manda los 4 dígitos del celular', () => {
    /* Se mide sobre el CÓDIGO, no sobre los comentarios. El 11-ago esta prueba
       se cayó por un comentario que contaba por qué se había quitado p_tel4:
       la prohibición es sobre lo que la app ejecuta, y borrar la historia para
       que pase una prueba es exactamente al revés de para qué sirve. */
    const codigo = SOCIO.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    assert.ok(!/p_tel4/.test(codigo), 'la app todavía le manda tel4 a la nube');
    assert.ok(!/Últimos 4 números de tu celular/.test(codigo), 'quedó el campo viejo');
    assert.ok(!/S\.tel4/.test(codigo), 'quedó el tel4 en el estado de la sesión');
    /* 7-oct-2026 — y tampoco el CÓDIGO: Joan lo apagó. La app entra con la
       cuenta (celular y contraseña, app/sesion-socio.js). */
    assert.ok(!/historial_socio_por_codigo|crear_solicitud_por_codigo|cambiar_codigo_acceso/.test(codigo),
      'la app todavía llama a la puerta del código, que la nube cerró');
    assert.match(codigo, /SS\.entrar\(CFG, cel, clave\)/, 'la app tiene que entrar con la cuenta');
  });

  test('ya no hay campo de código: la contraseña la revisa cuenta.js, la misma del registro', () => {
    assert.ok(SOCIO.indexOf('\nfunction tecleaAcceso(') < 0, 'socio.html volvió a declarar tecleaAcceso');
    assert.ok(!/id="inCodigo2"|id=\\?"inCodigo2/.test(SOCIO) && SOCIO.indexOf("'inCodigo2'") < 0,
      'volvió el campo del código a la puerta');
    const SS = fs.readFileSync(path.join(__dirname, '..', 'app', 'sesion-socio.js'), 'utf8');
    assert.match(SS, /U\.revisarContrasena\(nueva/,
      'el cambio de contraseña tiene que pasar por las reglas de cuenta.js, no por unas propias');
  });

  test('el Panel ya no genera códigos, ni con su propio generador', () => {
    /* El centinela de la casa sigue: nada de alfabetos propios. Y desde el
       7-oct el Panel ni siquiera le pide códigos al motor: se apagaron. */
    assert.ok(!/MotorReglas\.generarCodigoAcceso/.test(CRM), 'el Panel volvió a generar códigos de acceso');
    assert.ok(!/PUENTE\.sinCodigoAcceso/.test(CRM), 'volvió el aviso de los códigos que faltan');
    assert.ok(!/function generarCodigoAcceso\s*\(/.test(CRM),
      'el Panel volvió a declarar su propio generador de códigos');
    assert.ok(!/ALFABETO/.test(CRM),
      'el alfabeto del código está escrito en el Panel: tiene que salir del motor');
  });

  test('el pase de «Ver la app como la ve él» sale de azar criptográfico, no de Math.random', () => {
    const VC = fs.readFileSync(path.join(__dirname, '..', 'app', 'ver-como.js'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ');   // el comentario cuenta por qué NO se usa Math.random
    assert.match(VC, /crypto\.getRandomValues\(b\)/);
    assert.ok(!/Math\.random/.test(VC), 'un pase con Math.random se adivina');
    assert.match(CRM, /function azarSeguro\(\)\{[^}]*getRandomValues/);
  });

  test('ningún código viaja en el lote que sube a la nube', () => {
    const i = CRM.indexOf('function loteMigracion(');
    const cuerpo = CRM.slice(i, CRM.indexOf('\n}', i));
    assert.match(cuerpo, /codigo:null/, 'el lote volvió a mandar el código de acceso');
    assert.match(cuerpo, /codigo_forzar:false/);
    assert.ok(!/codigoAccesoDe/.test(cuerpo));
  });

  test('deshacer una unión equivocada pregunta antes', () => {
    const i = CRM.indexOf('function deshacerUnion(');
    assert.ok(i >= 0);
    const cuerpo = CRM.slice(i, CRM.indexOf('\n}', i));
    assert.match(cuerpo, /confirm\(/,
      'deshacerla le quita el historial a esa cuenta en el acto: no puede ser un clic');
  });
});

describe('la migración de la nube dice lo que la app espera', () => {

  const SQL = fs.readFileSync(path.join(__dirname, '..', 'base', '20260810_codigo_acceso.sql'), 'utf8');

  test('crea la función que la app llama, con el nombre exacto', () => {
    assert.match(SQL, /create or replace function public\.historial_socio_por_codigo\(p_cedula text, p_codigo text\)/);
    assert.match(SQL, /grant execute on function public\.historial_socio_por_codigo\(text, text\) to anon/);
  });

  test('el código NO se guarda en claro: se guarda su huella', () => {
    assert.match(SQL, /add column if not exists codigo_hash text/);
    assert.match(SQL, /digest\(cod \|\| pepper, 'sha256'\)/);
    assert.ok(!/add column if not exists codigo text/.test(SQL),
      'una columna con el código en claro convierte un volcado de la base en la llave de todos');
  });

  test('el pepper no se pisa si ya existe', () => {
    /* Cambiarlo deja a TODOS los clientes afuera de un golpe: las huellas
       guardadas dejan de coincidir con lo que teclean. */
    assert.match(SQL, /where not exists \(select 1 from public\.config_privada where clave = 'pepper_codigo'\)/);
  });

  test('una sincronización sin código no le borra el suyo a nadie', () => {
    assert.match(SQL, /codigo_hash\s*=\s*coalesce\(excluded\.codigo_hash, socios_historial\.codigo_hash\)/);
  });

  test('el freno cuenta el intento aunque el código venga mal formado', () => {
    /* Si un código de 4 caracteres saliera gratis, tantear el largo sería
       gratis, y el freno de 8 por 15 minutos dejaría de medir lo que importa. */
    const i = SQL.indexOf('function public.historial_socio_por_codigo');
    const cuerpo = SQL.slice(i, SQL.indexOf('$$;', i));
    const antes = cuerpo.indexOf('if h is null then');
    assert.ok(antes >= 0, 'no valida la forma del código');
    assert.match(cuerpo.slice(antes, antes + 160), /anotar_fallo/);
  });

  test('cierra las dos puertas viejas', () => {
    assert.match(SQL, /drop function if exists public\.historial_socio\(text, text\)/);
    assert.match(SQL, /drop function if exists public\.crear_solicitud\(text, text, jsonb, text, integer\)/);
  });

  test('endereza los confundibles igual que el motor', () => {
    /* Si la nube y el motor normalizaran distinto, el mismo código entraría por
       el Panel y no por el celular, que es el peor de los errores posibles acá:
       Joan vería que "sí funciona" en su computador. */
    assert.match(SQL, /translate\(upper\(coalesce\(t, ''\)\), 'ILOU', '110V'\)/);
    assert.match(SQL, /\[\^0-9A-HJKMNP-TV-Z\]/);
  });

  test('y ese enderezado da lo mismo que el del motor — barrido', () => {
    /* La misma cuenta, hecha en JavaScript, sobre los casos que de verdad
       aparecen: confundibles, minúsculas, guiones y basura. No reemplaza correr
       el SQL, pero caza la divergencia que se puede cazar sin base. */
    const comoSQL = t => {
      const trad = { I: '1', L: '1', O: '0', U: 'V' };
      const arriba = String(t == null ? '' : t).toUpperCase()
        .split('').map(c => trad[c] || c).join('');
      const limpio = arriba.replace(/[^0-9A-HJKMNP-TV-Z]/g, '');
      return limpio === '' ? null : limpio;
    };
    ['k7qp3', 'OK7Q3', 'i-l-o-u', 'K7 QP3', 'CL-0001', '', '  ', 'ñññ', 'K7QP33']
      .forEach(t => {
        const sql = comoSQL(t);
        const motor = M.limpiarCodigoAcceso(t);
        assert.equal(sql === null ? '' : sql, motor, 'difieren con «' + t + '»');
      });
  });
});

describe('las dos apps compilan: nada de sintaxis rota', () => {

  /* POR QUÉ EXISTE — 10-ago-2026.
     Añadiendo la plantilla del código de acceso quedó un salto de línea de
     verdad dentro de una cadena con comillas simples. Eso es un error de
     sintaxis, y un error de sintaxis en el bloque grande de crm.html no rompe
     una función: **no ejecuta ni una línea del archivo**. El Panel abrió en la
     pantalla del PIN y ahí se quedó, sin DB, sin PUENTE, sin nada.

     Las 527 pruebas de este archivo pasaron todas mientras tanto. Leen crm.html
     y socio.html como TEXTO —buscan una frase, un nombre de función, un
     patrón— y el texto estaba perfecto. Ninguna lo compilaba.

     Cuesta quince líneas y caza la clase de fallo más cara que tiene este
     proyecto: la que deja la app en blanco en el celular de un cliente. */

  const vm = require('node:vm');

  const bloquesDe = archivo => {
    const t = fs.readFileSync(path.join(__dirname, '..', archivo), 'utf8');
    const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
    const out = [];
    let m;
    while ((m = re.exec(t))) out.push({ cuerpo: m[1], linea: t.slice(0, m.index).split('\n').length });
    return out;
  };

  /* 28-ago-2026 — ENTRA EL ESPEJO, y llevaba fuera desde que existe. Es el
     Panel que Joan usa en la calle: si su JavaScript no compila, la pantalla
     se queda muerta el día de cobro y con el cliente delante. Se descubrió al
     tocarlo para arreglar el enlace del cliente — el archivo se editaba sin
     red que lo cazara.

     9-sep-2026 — ENTRA play/index.html, y era la deuda más cara de esta lista.
     Es la PUERTA PÚBLICA: el único enlace que Joan reparte, el que abre el
     desconocido y el que abre el cliente que perdió su código. Y es peor que
     los otros tres, porque su cuerpo es un <div id="cuerpo"></div> vacío que se
     llena con JavaScript: un error de sintaxis ahí no deja una función rota,
     deja la PÁGINA EN BLANCO. Se editaba sin red desde que existe.
     (traer.html sigue fuera; es la última deuda de esta prueba.) */
  /* 10-sep-2026 — panel/equipo.html salió de esta lista porque dejó de tener
     JavaScript: es un redirector al Panel. Joan pidió un solo enlace, y el
     gerente y el asesor entran por crm.html con su celular. */
  ['panel/crm.html', 'app/socio.html', 'panel/espejo.html', 'play/index.html'].forEach(archivo => {
    test(archivo + ' — todo su JavaScript compila', () => {
      const bloques = bloquesDe(archivo);
      assert.ok(bloques.length >= 1, archivo + ' no tiene scripts embebidos: el barrido no mide nada');
      bloques.forEach((b, i) => {
        assert.ok(b.cuerpo.length > 0, 'bloque ' + i + ' vacío');
        try {
          new vm.Script(b.cuerpo, { filename: archivo + '#' + i });
        } catch (e) {
          assert.fail(archivo + ', bloque ' + i + ' (empieza en la línea ' + b.linea + '): ' +
            e.message + '\nUn error de sintaxis acá no rompe una función: no ejecuta el archivo entero.');
        }
      });
    });
  });

  test('y los módulos sueltos también', () => {
    /* 28-ago-2026: entra chat.js. Lo cargan las TRES páginas con <script src>,
       así que un error de sintaxis suyo no rompe una función: deja sin arrancar
       el bloque que lo usa en cada una. */
    ['app/motor.js', 'app/puente.js', 'app/chat.js'].forEach(f => {
      const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
      try { new vm.Script(src, { filename: f }); }
      catch (e) { assert.fail(f + ': ' + e.message); }
    });
  });

  test('el arnés sirve: una cadena partida en dos líneas se caza', () => {
    /* Desconfiar del medidor antes que de la página. Si el barrido de arriba
       tuviera la regex mal y no encontrara nada, pasaría en verde para siempre. */
    assert.throws(() => new vm.Script("var m='hola\nmundo';"), /SyntaxError|Invalid/);
    assert.doesNotThrow(() => new vm.Script("var m='hola\\nmundo';"));
  });
});

describe('el APK y la app web dicen lo mismo (10-ago-2026)', () => {

  /* El APK es un envoltorio (TWA) que abre el sitio. Su configuración vive en
     android/twa-manifest.json y REPITE cosas que ya están en app.webmanifest y
     en socio.html: los colores, el modo de pantalla, la dirección de arranque.

     Repetido es sinónimo de que se van a separar. Y cuando se separan no se cae
     nada: la app arranca en un color y pinta en otro, o abre fuera de su propio
     alcance y le sale al cliente la barra del navegador encima. Defectos que
     solo se ven en un teléfono de verdad, o sea tarde y en el de un cliente. */

  const leer = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
  const TWA = leer('android/twa-manifest.json');

  /* 11-ago-2026 — EL MANIFEST A COMPARAR SE DERIVA DEL PROPIO TWA.
     Antes estaba escrito a mano: 'app/app.webmanifest'. El día que el TWA pasó a
     envolver play/ en vez de app/, estas pruebas SIGUIERON PASANDO comparando
     contra el manifest de la app que ya no se empaqueta. No se cayeron: dejaron
     de medir, que es peor, porque en verde nadie las mira. Derivarlo del
     webManifestUrl hace imposible esa deriva. */
  const sinRepo = ruta => ruta.replace(/^\/Tugarantia\//, '');
  const RUTA_WEB = sinRepo(new URL(TWA.webManifestUrl).pathname);
  const WEB = leer(RUTA_WEB);
  const RUTA_PAGINA = sinRepo(TWA.startUrl);
  const PAGINA = fs.readFileSync(path.join(__dirname, '..', RUTA_PAGINA), 'utf8');

  test('los colores son el mismo negro en los tres sitios', () => {
    const meta = /<meta name="theme-color" content="([^"]+)"/.exec(PAGINA);
    assert.ok(meta, 'socio.html se quedó sin theme-color');
    /* Si no coinciden, entre que Android abre y que la página pinta se ve un
       parpadeo de otro color. Es el defecto que se nota y que nadie sabe nombrar. */
    [TWA.themeColor, TWA.backgroundColor, TWA.navigationColor, WEB.theme_color,
     WEB.background_color, meta[1]].forEach(c =>
      assert.equal(String(c).toUpperCase(), '#0C0A0B', 'este no es la laca: ' + c));
  });

  test('el modo de pantalla y la orientación coinciden', () => {
    assert.equal(TWA.display, WEB.display);
    assert.equal(TWA.orientation, WEB.orientation);
  });

  test('la dirección de arranque cae dentro del alcance', () => {
    /* Fuera del alcance, el TWA abre en una pestaña de Chrome con barra de
       direcciones. Se ve como una página web, no como una app. */
    const scope = new URL(TWA.fullScopeUrl).pathname;
    assert.ok(TWA.startUrl.startsWith(scope),
      TWA.startUrl + ' está fuera de ' + scope);
    assert.equal(new URL(TWA.webManifestUrl).host, TWA.host);
    assert.equal(new URL(TWA.iconUrl).host, TWA.host);
  });

  test('LO QUE SE EMPAQUETA ES LA APP DEL SOCIO — Y ESTE APK NO VA A PLAY', () => {
    /* 18-ago-2026 — LA FRONTERA SE INVIRTIÓ, a sabiendas. Hasta hoy este
       centinela exigía el alcance en /play/: el APK iba camino a la tienda, y
       envolver el quincenal era un rechazo asegurado (la política de préstamos
       personales de Play prohíbe el pago total en 60 días o menos). Play quedó
       descartado como canal —12 probadores × 14 días, más los huecos de
       legal/— y el APK pasó a repartirse DIRECTO por enlace, desde
       descargas/. Fuera de la tienda esa política no aplica.

       Lo que se vigila ahora es lo contrario: que el envoltorio traiga la app
       que los clientes de verdad usan. Repartir directo el producto de 6 meses
       sería entregarle a cada cliente una app en la que su cuenta no existe.

       Y quede escrito lo que sigue siendo prohibido: ESTE APK, con este
       alcance, no puede subirse a Play nunca. Si la tienda se retoma, el
       alcance vuelve a /play/ y este centinela se invierte otra vez — a mano
       y a sabiendas, como hoy. */
    /* 24-ago-2026: con dominio propio el sitio vive en la RAÍZ, así que el
       alcance es / entero — mismo espíritu que el /Tugarantia/ de antes. */
    assert.equal(TWA.host, 'tugarantia.net',
      'el TWA apunta a ' + TWA.host + ': el dominio de la casa es tugarantia.net');
    const alcance = new URL(TWA.fullScopeUrl).pathname;
    assert.equal(alcance, '/',
      'el alcance del TWA es ' + alcance + ' y debería ser la raíz entera del ' +
      'dominio, para que legal/ y la web pública abran dentro de la app y no ' +
      'en un navegador aparte');
    assert.ok(TWA.startUrl.indexOf('app/socio.html') >= 0,
      'el TWA arranca en ' + TWA.startUrl + ', que no es la app del socio');
    assert.ok(TWA.appVersionCode >= 2,
      'el versionCode bajó a ' + TWA.appVersionCode + ': el 2 ya se usó en el ' +
      'giro del 18-ago y Android no deja pisar una versión con el mismo número');
  });

  test('el packageId es válido y sigue siendo el mismo', () => {
    /* Android identifica la app por este texto. Cambiarlo después de la primera
       instalación deja la app instalada muerta al lado de una nueva, sin aviso
       y sin forma de migrar. Es tan irreversible como el `id` del webmanifest. */
    assert.match(TWA.packageId, /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
    assert.equal(TWA.packageId, 'co.tugarantia.socio',
      'si de verdad hay que cambiarlo, borra esta prueba a mano y a sabiendas');
  });

  test('no pide permisos que la app no usa', () => {
    /* Las notificaciones están apagadas porque hoy no se manda ninguna: los
       avisos de pago van por WhatsApp. Pedir un permiso sin usarlo es pedirle
       algo al cliente a cambio de nada, y quema el permiso para cuando sirva. */
    assert.equal(TWA.enableNotifications, false);
    const avisa = /new Notification\(|showNotification\(|Notification\.requestPermission/.test(PAGINA);
    assert.equal(avisa, false,
      'la app empezó a mandar notificaciones: entonces sí hay que encender el permiso en el APK');
  });

  test('el splash de Android no se pisa con la bienvenida de la app', () => {
    /* Dos pantallas de carga seguidas con el mismo logo se sienten como que la
       app arrancó dos veces. La bienvenida de verdad la dibuja socio.html. */
    assert.ok(TWA.splashScreenFadeOutDuration <= 500,
      'el splash de Android dura ' + TWA.splashScreenFadeOutDuration + ' ms, encima de los 2 s de la bienvenida');
  });

  test('los iconos que declara el APK existen en el repositorio', () => {
    [TWA.iconUrl, TWA.maskableIconUrl].forEach(u => {
      const rel = new URL(u).pathname.replace(/^\/Tugarantia\//, '');
      assert.ok(fs.existsSync(path.join(__dirname, '..', rel)), 'no existe ' + rel);
    });
  });

  test('la llave de firma no se puede subir por accidente', () => {
    /* Es la identidad de la app y el repositorio es público. Perderla impide
       actualizar; publicarla permite que un tercero firme algo que Android
       acepta como si fuera de Joan. */
    const ig = fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8');
    ['*.keystore', '*.apk', '*.aab'].forEach(p =>
      assert.ok(ig.indexOf(p) >= 0, '.gitignore no cubre ' + p));
    assert.ok(ig.indexOf('android/app/') >= 0, 'el proyecto generado no está ignorado');
  });
});

describe('LA APP SIRVE EN UN APARATO RECIÉN ESTRENADO (18-ago-2026)', () => {

  /* EL DEFECTO QUE ESTA BATERÍA EXISTE PARA QUE NO VUELVA, y estuvo a horas de
     llegarle a los clientes: `CFG_POR_DEFECTO` en socio.html venía con la url y
     la llave VACÍAS. Con el cajón vacío, `buscarEnNube` se corta en su primera
     línea sin preguntarle nada a la base; el único respaldo es el Panel de ese
     mismo equipo —que en el teléfono de un cliente no existe— y la app le
     contesta «No encontré esa cédula con ese código» a un socio que existe y
     escribió bien.

     POR QUÉ NINGUNA PRUEBA LO VIO, que es lo que de verdad hay que arreglar:
     las 771 de antes medían el MOTOR y los TEXTOS, y aquí no fallaba ni una
     regla ni una palabra. Fallaba el estado del aparato, y el único aparato
     donde nunca se reproducía era el de Joan: su navegador tenía la conexión
     guardada de pruebas viejas, así que en el computador todo andaba. El
     defecto solo aparecía en un teléfono recién estrenado — o sea, en el de
     TODOS los clientes, y justo el día que estrenan la app.

     Es el mismo defecto que la mañana del 18-ago se arregló en espejo.html,
     traer.html y subir.html; socio.html se quedó fuera de aquel commit, y es
     la única de las cuatro que abren los clientes. */

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');

  /* Se lee el objeto tal como está escrito en el archivo. No se ejecuta la
     página: lo que se vigila es lo que viaja al teléfono. */
  function configDeFabrica() {
    const m = /var\s+CFG_POR_DEFECTO\s*=\s*\{([\s\S]*?)\}\s*;/.exec(SOCIO);
    assert.ok(m, 'socio.html ya no declara CFG_POR_DEFECTO: revisá quién configura la conexión');
    const url = /url\s*:\s*'([^']*)'/.exec(m[1]);
    const anon = /anon\s*:\s*'([^']*)'/.exec(m[1]);
    return { url: url ? url[1] : '', anon: anon ? anon[1] : '' };
  }

  test('LA CONEXIÓN VIENE PUESTA: sin esto el cliente no entra el primer día', () => {
    const c = configDeFabrica();
    assert.ok(c.url && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url),
      'la url de fábrica es «' + c.url + '». Vacía o mal formada, la app no le ' +
      'pregunta nada a la base y todo cliente nuevo se queda afuera.');
    assert.ok(c.anon && c.anon.length > 20,
      'la llave de fábrica está vacía: mismo resultado, el cliente no entra.');
  });

  test('la llave de fábrica es la PUBLISHABLE, nunca la de servicio', () => {
    /* La publishable es pública por diseño y el RLS es lo que protege los
       datos. La service_role se salta el RLS entero: dentro de una página, en
       un repositorio público, sería la cartera completa de Joan al aire. */
    const c = configDeFabrica();
    assert.ok(!/service[_-]?role/i.test(c.anon),
      'eso parece una clave de servicio: se salta el RLS y no puede vivir en la página');
    assert.ok(!/^eyJ/.test(c.anon) || !/service_role/.test(
      Buffer.from((c.anon.split('.')[1] || ''), 'base64').toString('utf8')),
      'el JWT declara service_role: se salta el RLS y no puede vivir en la página');
  });

  test('la app y las pantallas de la nube apuntan al MISMO proyecto', () => {
    /* Dos proyectos distintos serían dos verdades: Joan cobrando en uno y el
       cliente mirando el otro, cada uno convencido de tener razón.

       Se busca la conexión ESCRITA (`url: '…'`), no cualquier dirección del
       archivo: las cuatro pantallas llevan además un `placeholder` de ejemplo
       (https://xxxx.supabase.co) que no es la conexión de nadie. La primera
       versión de esta prueba cazó ese ejemplo y acusó a traer.html de apuntar a
       otro proyecto — un falso positivo que habría mandado a alguien a buscar
       un problema inexistente. */
    const c = configDeFabrica();
    ['panel/espejo.html', 'panel/traer.html', 'panel/subir.html'].forEach(f => {
      const ruta = path.join(__dirname, '..', f);
      if (!fs.existsSync(ruta)) return;          // si alguna se retira, no se inventa un fallo
      const t = fs.readFileSync(ruta, 'utf8');
      const encontradas = (t.match(/url:\s*'https:\/\/[a-z0-9-]+\.supabase\.co'/g) || [])
        .map(x => /'(.*)'/.exec(x)[1]);
      if (!encontradas.length) return;           // esa pantalla no trae conexión de fábrica
      encontradas.forEach(u =>
        assert.equal(u, c.url, f + ' apunta a otro proyecto que la app del socio'));
    });
  });

  test('la fachada publicable también viene conectada, y al MISMO proyecto', () => {
    /* 24-ago-2026: play/index.html estrenó registro abierto y le pasaba lo
       mismo que a socio.html el 20-ago — CFG vacío, y en un teléfono nuevo
       nadie podía registrarse. Dos proyectos distintos serían dos verdades:
       el registro cayendo en una base y el Panel leyendo otra. */
    const PLAY = fs.readFileSync(path.join(__dirname, '..', 'play', 'index.html'), 'utf8');
    const m = /var CFG = \{\s*url: '(https:\/\/[a-z0-9-]+\.supabase\.co)'/.exec(PLAY);
    assert.ok(m, 'play/index.html volvió al CFG vacío: en un aparato nuevo nadie se registra');
    assert.equal(m[1], configDeFabrica().url,
      'la fachada apunta a otro proyecto que la app del socio');
  });

  /* 23-dic-2026 — decía «una conexión ya guardada no se pisa con la de fábrica», y exigía que
     mandara la guardada a mano. En un sitio público esa puerta sobra: la app de un cliente
     habla con la nube de Tu Garantía y con ninguna otra (la-cuenta-no-queda-abierta.test.js). */
  test('la de fábrica es la única: ninguna de las tres apps lee una conexión guardada en el teléfono', () => {
    for (const f of ['app/socio.html', 'platachat/index.html', 'play/index.html']) {
      const t = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
      assert.doesNotMatch(t, /getItem\(\s*['"](?:socio|play)_cfg/, f + ' vuelve a leer una conexión guardada a mano');
      assert.doesNotMatch(t, /setItem\(\s*['"](?:socio|play)_cfg/, f + ' vuelve a guardarla');
    }
  });

  test('el sello de versión se movió con el cambio', () => {
    /* La regla de la casa: al cambiar la app sube VERSION_APP, y sube el CACHE
       del service worker. Sin lo segundo, el teléfono que ya abrió la versión
       rota se queda con ella guardada. */
    const v = /var\s+VERSION_APP\s*=\s*'(\d{4}-\d{2}-\d{2})'/.exec(SOCIO);
    assert.ok(v, 'socio.html se quedó sin VERSION_APP');
    assert.ok(v[1] >= '2026-08-18',
      'VERSION_APP dice ' + v[1] + ', anterior al arreglo de la conexión: el ' +
      'sello del pie le diría al cliente que está viendo una versión que no es');
    const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    const c = /const\s+CACHE\s*=\s*'tugarantia-v(\d+)'/.exec(sw);
    assert.ok(c, 'sw.js se quedó sin número de caché');
    assert.ok(Number(c[1]) >= 6,
      'el caché va en v' + c[1] + ': no suelta la copia guardada de la app rota');
  });
});

describe('EL PANEL NO REGISTRA PLATA SIN MOSTRARLA (20-ago-2026)', () => {

  /* EL CASO QUE ESTO IMPIDE REPETIR: CR-0043 entró con capital $29.961 — un
     número que nadie teclea. El cuadro de pegar del formulario rápido toma EL
     NÚMERO MÁS GRANDE del texto pegado como capital; un comprobante traía otra
     cifra encima del monto real; y guardarRapido registraba SIN mostrar nunca
     el monto (el camino de solicitudes sí confirmaba con cifras, el manual no).
     Se descubrió porque Joan se sabía la cifra de memoria, que no es un
     mecanismo: es suerte.

     Son centinelas de TEXTO sobre crm.html, como los demás de este archivo:
     leen el fuente y exigen que la confirmación exista y esté ANTES del
     registro. Si alguien la quita "para agilizar", esto se cae y cuenta por qué. */

  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  function cuerpoDe(nombre) {
    /* [^)]* y no \(\): crearDesdeSolicitud recibe (id) y la primera versión de
       este centinela solo aceptaba funciones sin parámetros — se cayó él. */
    const m = new RegExp('function ' + nombre + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}').exec(CRM);
    assert.ok(m, 'crm.html ya no declara ' + nombre + '(): revisá quién registra créditos ahora');
    return m[0];
  }

  test('el formulario rápido confirma el monto ANTES de registrar', () => {
    const f = cuerpoDe('guardarRapido');
    const confirma = f.indexOf('¿Lo registro?');
    const registra = f.indexOf('DB.prestamos.push');
    assert.ok(confirma >= 0, 'guardarRapido ya no confirma con el monto a la vista');
    assert.ok(registra >= 0, 'guardarRapido ya no registra por el camino conocido');
    assert.ok(confirma < registra,
      'la confirmación quedó DESPUÉS del registro: para frenar un monto malo tiene que ir antes');
    assert.ok(f.indexOf('CIFRA REDONDA') >= 0,
      'se perdió el aviso de cifra no redonda: así entró el $29.961');
  });

  test('el camino de solicitudes también avisa la cifra no redonda', () => {
    /* Las solicitudes vienen de la app del cliente, que calcula cupos con
       porcentajes: es el otro camino por donde puede entrar un monto raro. */
    const f = cuerpoDe('crearDesdeSolicitud');
    assert.ok(f.indexOf('CIFRA REDONDA') >= 0,
      'crearDesdeSolicitud perdió el aviso de cifra no redonda');
  });

  test('la revisión de cartera existe y tiene su botón', () => {
    assert.ok(/function revisarCartera\(\)/.test(CRM),
      'crm.html se quedó sin revisarCartera(): era la red que detecta lo que ya entró mal');
    assert.ok(CRM.indexOf('revisarCartera()') !== CRM.lastIndexOf('revisarCartera()'),
      'revisarCartera existe pero ningún botón la llama: una revisión que no se puede correr no revisa nada');
  });
});

describe('LOS DOCUMENTOS LEGALES IDENTIFICAN AL RESPONSABLE (27-ago-2026)', () => {

  /* Estos dos documentos estuvieron PUBLICADOS a medias, con marcadores
     [NOMBRE], [CÉDULA O NIT], [CORREO] a la vista y un recuadro rojo que decía
     «JOAN, ESTO HAY QUE COMPLETARLO ANTES DE PUBLICAR». Los veía todo el que se
     registraba por la puerta abierta. No era un detalle de forma: la Ley 1581
     exige un responsable identificado, y una política sin responsable cierto no
     protege a nadie — ni al cliente ni a Joan.

     El NIT sigue marcado a propósito y tiene su propio aviso: no se puso uno
     encontrado por internet porque hay varias empresas de nombre parecido, y un
     NIT equivocado señalaría a un tercero. Cuando llegue, esta prueba lo exige. */

  const PRIV = fs.readFileSync(path.join(__dirname, '..', 'legal', 'privacidad.html'), 'utf8');
  const TERM = fs.readFileSync(path.join(__dirname, '..', 'legal', 'terminos.html'), 'utf8');
  const BORRAR = fs.readFileSync(path.join(__dirname, '..', 'play', 'borrar-cuenta.html'), 'utf8');

  test('la política de privacidad ya no tiene ningún hueco', () => {
    ['[NOMBRE', '[CÉDULA', '[DIRECCIÓN', '[CORREO', '[CELULAR', 'HAY QUE COMPLETARLO']
      .forEach(m => assert.ok(PRIV.indexOf(m) === -1,
        'legal/privacidad.html volvió a tener «' + m + '», y está publicada en vivo'));
    /* 28-ago-2026: el responsable pasó de NEXECO S.A.S. a Joan como persona
       natural, para no esperar los 30 días del D-U-N-S y publicar en Play ya.
       Cuando la operación se mueva a la sociedad hay que cambiarlo AQUÍ y en
       los dos documentos a la vez — y avisarles a los socios, porque cambiar
       de responsable del tratamiento es un cambio que la Ley 1581 obliga a
       comunicar, no un ajuste de redacción.
       8-oct-2026 — SE MOVIÓ. Joan: «quiero que quites mi información de ahí y
       mi dirección», y decidió que la responsable sea NEXECO S.A.S. Esta prueba
       se da vuelta: ya no exige sus datos, exige que NO estén. El NIT, la
       dirección y el correo de la sociedad viven en UN bloque por documento
       (id="responsable") y los vigila pruebas/responsable-nexeco.test.js; el
       aviso a los socios es avisoResponsable (socio.html) y la plantilla
       cambioResponsable del CRM. */
    /* 8-oct-2026 (segunda vuelta) — sus datos ya no se escriben aquí: esta
       prueba los publicaba (el repositorio se sirve en tugarantia.net). La
       lista vive en pruebas/privado/datos-de-joan.json, que no se sube (ver
       pruebas/datos-privados.js); sin ella, responsable-nexeco.test.js avisa. */
    (require('./datos-privados.js').patronesLocales() || [])
      .forEach(re => assert.ok(!re.test(PRIV),
        'volvió un dato personal de Joan a la política: ' + re));
    assert.ok(PRIV.indexOf('NEXECO S.A.S.') >= 0, 'la política no nombra a la responsable');
    /* 22-sep-2026 — el celular de Joan SALIÓ de la política. Era el cuarto dato
       de esta lista hasta hoy. Decisión suya: «nada de compartir mi numero».
       Lo que la Ley 1581 exige no es un teléfono: es un canal por donde de
       verdad se puedan ejercer los derechos, y el correo lo es. Así que esto
       deja de comprobar que el número esté y pasa a comprobar las dos cosas
       que sí importan: que no esté, y que siga habiendo por dónde escribir. */
    /* 9-oct-2026 — Joan dio el 324 537 4784 como el teléfono de NEXECO S.A.S.
       (el Decreto 1377, art. 13, lo pide). Vale SOLO dentro de la fila
       data-dato="telefono" del bloque de la empresa: un celular en cualquier
       otra parte de la política sigue siendo un dato que se coló. */
    const sinTelefonoDeLaEmpresa = PRIV.replace(/<dd data-dato="telefono"[^>]*>[\s\S]*?<\/dd>/, '')
      .replace(/<!--[\s\S]*?-->/g, '');
    assert.ok(!/3\d{2}[\s.-]?\d{3}[\s.-]?\d{4}/.test(sinTelefonoDeLaEmpresa),
      'volvió un celular a la política de privacidad, que está publicada en vivo');
    assert.ok(/chat de la app/i.test(PRIV),
      'la política quitó el número pero no nombró el canal que lo reemplaza: ' +
      'sin un canal, el habeas data del artículo 8 de la Ley 1581 no se puede ejercer');
  });

  test('los términos identifican al prestamista, sin huecos', () => {
    /* 8-oct-2026 — el prestamista es NEXECO S.A.S.; los datos de Joan como
       persona natural salieron por pedido suyo (ver la prueba de arriba). */
    (require('./datos-privados.js').patronesLocales() || []).forEach(re =>
      assert.ok(!re.test(TERM), 'volvió un dato personal de Joan a los términos: ' + re));
    ['[NOMBRE', '[DIRECCIÓN', '[NIT', '[CÉDULA', 'HAY QUE COMPLETARLO'].forEach(m =>
      assert.ok(TERM.indexOf(m) === -1, 'volvió el marcador «' + m + '» a los términos'));
    /* Los dos documentos tienen que nombrar al MISMO responsable: si uno dice
       la sociedad y el otro la persona, ninguno de los dos sirve. */
    assert.ok(PRIV.indexOf('NEXECO S.A.S.') >= 0 && TERM.indexOf('NEXECO S.A.S.') >= 0,
      'la política y los términos nombran responsables distintos');
  });

  test('el borrado de cuenta llega a alguien (Google lo verifica de oficio)', () => {
    assert.ok(/wa\.me\/57\d{10}/.test(BORRAR),
      'play/borrar-cuenta.html volvió a abrir WhatsApp SIN destinatario: la solicitud ' +
      'de borrado no le llega a nadie, y es de lo poco que Google comprueba antes de aprobar');
  });

  /* 22-sep-2026 — ESTA PRUEBA SE DIO VUELTA, y conviene saber por qué antes de
     volver a darle vuelta a ella. Hasta hoy exigía que el número de Joan
     estuviera en las dos apps; hoy exige que NO esté en play/.

     Joan: «no quiero que me escriban por whatsapp, desde el chat de la
     plataforma que el cliente pueda hablar conmigo, nada de compartir mi
     numero». Y play/ ya tiene el chat encendido, con sus tres canales, así que
     el cliente no se queda sin por dónde hablar.

     app/socio.html SÍ lo conserva, y es a propósito: es la otra app, la de los
     socios del quincenal, y quitarle el número es una decisión distinta que
     Joan no ha tomado. Si algún día la toma, esta prueba es el sitio donde se
     anota.

     24-nov-2026 — SE ANOTA: JOAN ABRIÓ UNA RENDIJA, NO LA PUERTA. «quiero que
     pongas mi numero de telefono para garantia como numero de contacto de
     servicio al cliente por ahora, en caso de que no le den respuesta desde la
     aplicacion entonses que exista el boton que lo redirija a mi whatsapp».
     El número vuelve a play/, pero en UN solo sitio (la constante WA_SERVICIO)
     y para UNA sola cosa: el botón de «¿Aún sin respuesta?», que sale cuando la
     persona escribió por el chat y nadie de la casa le contestó en un rato
     (app/sin-respuesta.js). Sigue sin estar escrito en ninguna frase, y el chat
     sigue siendo la puerta. El detalle lo cuidan canal-unico.test.js y
     sin-respuesta-whatsapp.test.js. */
  test('play/ no reparte el número de Joan (solo el botón de «¿Aún sin respuesta?»), y socio.html todavía sí', () => {
    const SOC = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
    const PL = fs.readFileSync(path.join(__dirname, '..', 'play', 'index.html'), 'utf8');
    assert.ok(/whatsapp:\s*'57\d{10}'/.test(SOC),
      'app/socio.html se quedó sin número: los botones «escríbenos» abren WhatsApp sin destino');
    /* La ASIGNACIÓN, no la palabra: el comentario que cuenta por qué se quitó
       vale más que el hueco, y nombrar la variable ahí no reparte ningún
       número. */
    assert.ok(!/WA_NEGOCIO\s*=/.test(PL),
      'volvió WA_NEGOCIO a play/index.html: el cliente nuevo no tiene que ver el celular de Joan');
    const veces = PL.match(/310[\s.-]?360[\s.-]?6348/g) || [];
    assert.equal(veces.length, 1,
      'el celular de Joan está ' + veces.length + ' veces en play/index.html: solo puede estar en la constante del botón de «¿Aún sin respuesta?»');
    assert.ok(/var WA_SERVICIO = '573103606348';/.test(PL),
      'el celular de Joan está en play/index.html, pero escrito a mano en otra parte y no en WA_SERVICIO');
    /* Y el reemplazo tiene que existir: quitar el botón sin poner el otro es
       dejar al que olvidó la contraseña sin ninguna puerta, que es peor que el
       WhatsApp. pedir_ayuda_clave es la única función que se llama sin sesión. */
    assert.ok(/pedir_ayuda_clave/.test(PL),
      '«Olvidé mi contraseña» se quedó sin destino: quitaron el WhatsApp y no ' +
      'quedó el recado de ayudas_clave, así que el botón no hace nada');
  });
});

describe('EL REGISTRO ABIERTO LLEGA AL CRM (24-ago-2026)', () => {

  /* Decisión de Joan: el cliente nuevo se registra SOLO en la fachada
     publicable y le aparece en el apartado «Registrados», separado de sus
     clientes hasta el primer crédito. Hasta hoy el registro caía en Supabase
     Auth y nadie lo leía: el registrado era invisible. Estos centinelas
     vigilan las tres piezas del puente y el ORDEN que lo hace confiable. */

  const PLAY = fs.readFileSync(path.join(__dirname, '..', 'play', 'index.html'), 'utf8');
  const CRM_R = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
  const MIG = path.join(__dirname, '..', 'base', '20260824_registro_abierto.sql');

  test('la bandeja va PRIMERO y la cuenta después — el orden es la garantía', () => {
    /* Si la cuenta se creara primero y la bandeja fallara, el registrado
       quedaría con cuenta pero invisible para Joan — y sin reintento posible,
       porque el signup repetido contesta «ya hay una cuenta». */
    const bandeja = PLAY.indexOf('rpc/registrar_abierto');
    const cuenta = PLAY.indexOf('/auth/v1/signup');
    assert.ok(bandeja >= 0, 'la fachada ya no llama a registrar_abierto: el registro vuelve a ser invisible');
    assert.ok(cuenta >= 0, 'la fachada ya no crea la cuenta');
    assert.ok(bandeja < cuenta, 'el signup quedó ANTES que la bandeja: un fallo de bandeja deja registrados invisibles');
  });

  test('la migración del registro abierto existe y trae sus tres defensas', () => {
    assert.ok(fs.existsSync(MIG), 'falta base/20260824_registro_abierto.sql');
    const sql = fs.readFileSync(MIG, 'utf8');
    assert.ok(sql.indexOf("puede_intentar_tope('reg:*'") >= 0,
      'sin el freno GLOBAL, el atacante inventa un celular nuevo por intento y llena la bandeja');
    assert.ok(/revoke all on function public\.registrar_abierto[\s\S]{0,80}from public/.test(sql),
      'sin el revoke, la función nace con EXECUTE para PUBLIC (ya pasó dos veces)');
    assert.ok(sql.indexOf('registrar_abierto') >= 0 && sql.indexOf('play_solicitar') >= 0,
      'la migración perdió una de sus dos funciones');
    assert.ok(!/raise exception/.test(sql.split('registrar_abierto')[2] || ''),
      'registrar_abierto no puede lanzar: una excepción borra su propio contador de fallos');
  });

  test('la verificación es por WhatsApp, gratis, y con su código propio', () => {
    /* Decisión de Joan del 24-ago: nada de SMS pagos. El registrado manda su
       código V-##### por WhatsApp desde su propio número; el remitente lo pone
       WhatsApp, no él, así que número + código cuadrando en la bandeja = celular
       verificado. La forma V- es distinta A PROPÓSITO de los otros tres códigos
       de la casa (TG- invita, 5 letras abre, CL- numera): ya son tres. */
    assert.ok(PLAY.indexOf('REGISTRO.verificacion = VERIF_ULTIMA') >= 0,
      'el código de verificación ya no viaja en la vinculación: la bandeja no tendrá con qué comparar');
    assert.ok(/'V-' \+ String/.test(PLAY),
      'la forma V-##### cambió: revisá que no se confunda con los otros tres códigos');
    assert.ok(PLAY.indexOf('verificarPorWhatsApp') >= 0,
      'la pantalla de registrado perdió el botón de mandar el código');
    /* 7-oct-2026 (segunda vuelta) — AL REVÉS. play/ dejó de pedir que se mande
       el código por WhatsApp el 8-sep (verificarPorWhatsApp se retiró), así que
       el CRM ya no puede presentarlo como prueba: el código nace en el navegador
       del que se registra y viaja en sus datos. La prueba ahora es llamar al
       número de la ficha (panel/una-puerta.js). */
    assert.ok(!/Si te llegó por WhatsApp desde ese número/.test(CRM_R) && !/Me llegó el código/.test(CRM_R),
      'el CRM sigue presentando el código de verificación como prueba de que el celular es suyo');
  });

  test('LAS TRES PUERTAS PREGUNTAN ANTES DE PEDIR (25-ago-2026)', () => {
    /* Joan lo pidió con estas palabras: «al inicio me indique si eres nuevo
       regístrate, si ya tienes código ingresa». El defecto que arregla: el
       desconocido que instalaba el APK caía en un formulario que le pedía un
       código que no tenía, bajo un cartel que decía «se entra solo por
       invitación» — falso desde el 24-ago. Se iba, y Joan nunca sabía que
       había llegado. */
    const WEB = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

    /* 7-oct-2026 — la pregunta ya no es «¿tienes código?»: es «Entrar» (con
       la cuenta) o «¿Todavía no te has registrado?». Lo que se protege es lo
       mismo: que el nuevo vea su salida en la misma pantalla. */
    assert.ok(SOCIO.indexOf("'<h3 class=\"tit\">Entrar</h3>'") >= 0 && SOCIO.indexOf('¿Todavía no te has registrado?') >= 0,
      'la app del socio dejó de preguntar: el nuevo vuelve a caer en una puerta cerrada');
    /* 8-sep-2026: la salida va DIRECTO al formulario (play/#registro), para que
       el nuevo no pase por la portada del producto a 6 meses ni por su login. */
    assert.ok(/href="\.\.\/play\/#registro"/.test(SOCIO),
      'la app del socio perdió la salida al registro: el que no tiene código se queda sin camino');
    /* 14-sep-2026 — se vigila el ORDEN y no el texto. Decía «¿Eres nuevo? Abre
       tu cuenta»; hoy dice «Abre tu cuenta» a secas, porque la puerta es una
       sola y el cliente de toda la vida entra por la misma. Lo que había que
       proteger nunca fue la frase: era que el registro vaya ANTES del login en
       la puerta del desconocido. El orden es el mensaje. */
    const reg = PLAY.indexOf('Abre tu cuenta</h3>');
    const log = PLAY.indexOf('¿Ya abriste tu cuenta?</h3>');
    assert.ok(reg > 0, 'la fachada perdió la tarjeta de abrir cuenta');
    assert.ok(log > 0, 'la fachada perdió la tarjeta de entrar');
    assert.ok(reg < log,
      'la fachada puso el login antes del registro — es la puerta del desconocido');
    /* Y el que ya era cliente tiene que encontrar su camino en esa misma
       tarjeta: sin esta línea vuelve a buscar una segunda entrada que ya no
       existe. */
    assert.match(PLAY.slice(reg, log), /Ya eras cliente/,
      'la puerta única no le dice al cliente antiguo que entre por aquí');

    /* Y que NINGUNA de las tres siga afirmando que hace falta invitación. Se
       busca la frase entera, no la palabra: «código de invitación» sigue siendo
       legítimo como camino secundario. */
    /* 21-dic-2026 (v185) — la web pública son cinco páginas (pruebas/sitio-publico.js):
       ninguna puede decirlo. */
    assert.ok(WEB.length > 0);
    SITIO.todas().map(p => [p.pagina, p.html]).concat([['app/socio.html', SOCIO], ['play/index.html', PLAY]]).forEach(([f, t]) => {
      const limpio = t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
      ['Solo con invitación', 'No hay registro abierto', 'Se entra solo por invitación']
        .forEach(frase => assert.ok(limpio.indexOf(frase) === -1,
          f + ' todavía dice «' + frase + '», y el registro abierto existe desde el 24-ago'));
    });
  });

  test('EL ENVOLTORIO DE PLAY ENVUELVE SOLO /play/ (27-ago-2026)', () => {
    /* Son DOS artefactos y no se pueden confundir: twa-manifest.json hace el
       APK de reparto directo (envuelve el quincenal, prohibido en Play) y
       twa-play.json hace el .aab publicable. Si el de Play heredara el alcance
       del otro, subiría a la tienda el crédito de 15 días — que no es un
       rechazo sino terminación de cuenta, y Google vincula cuentas por
       identidad: caerían también las otras apps de Joan.

       Y los packageId TIENEN que ser distintos: Play no admite dos apps con el
       mismo id, y compartirlo haría que publicar en la tienda pisara la app que
       los clientes ya tienen instalada por el enlace directo. */
    const ruta = path.join(__dirname, '..', 'android', 'twa-play.json');
    assert.ok(fs.existsSync(ruta), 'falta android/twa-play.json: sin él no hay app publicable');
    const P = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'android', 'twa-manifest.json'), 'utf8'));

    assert.equal(new URL(P.fullScopeUrl).pathname, '/play/',
      'el alcance del envoltorio de Play es ' + P.fullScopeUrl + ': tiene que ser /play/ y ' +
      'nada más, o la app de la tienda se traga el crédito quincenal');
    assert.ok(P.startUrl.indexOf('/play/') === 0,
      'el envoltorio de Play arranca en ' + P.startUrl + ', fuera de /play/');
    assert.ok(P.startUrl.indexOf('socio.html') === -1,
      'el envoltorio de Play apunta a socio.html: ese es el producto que la política prohíbe');
    assert.notEqual(P.packageId, D.packageId,
      'los dos envoltorios comparten packageId (' + P.packageId + '): publicar en Play ' +
      'pisaría la app que los clientes ya tienen instalada');
    assert.equal(P.enableNotifications, false,
      'el envoltorio de Play pide notificaciones sin usarlas: permiso sin uso en una app ' +
      'de préstamos es de lo primero que mira el revisor');
  });

  test('la fachada NO enlaza a la app del quincenal (la frontera de Play)', () => {
    /* La asimetría es deliberada: socio.html → play/ sí (para que el nuevo se
       registre), play/ → socio.html JAMÁS. Una app publicable que lleva al
       producto que la política prohíbe es exactamente el patrón que Google
       suspende, y no se arregla pidiendo perdón. */
    const limpio = PLAY.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    assert.ok(limpio.indexOf('socio.html') === -1,
      'play/index.html enlaza a socio.html: eso rompe la frontera de Play');
  });

  test('el CRM tiene el apartado Registrados, separado y con su nav', () => {
    assert.ok(CRM_R.indexOf('id="v-registrados"') >= 0, 'se perdió la sección v-registrados');
    assert.ok(CRM_R.indexOf('data-v="registrados"') >= 0, 'el nav ya no llega a Registrados');
    assert.ok(/function editarCliente\(id,pre\)\{[\s\S]{0,200}_vinculacionPendiente=null/.test(CRM_R),
      'editarCliente ya no limpia la vinculación pendiente: una ficha cancelada se la pega al próximo cliente');
  });
});

describe('LA SESIÓN SE QUEDA Y EL CÓDIGO ES DEL SOCIO (20-ago-2026)', () => {

  /* Los dos pedidos de Joan del día del primer cliente real: entrar UNA vez y
     quedarse adentro, y que cada socio pueda ponerse su propia clave. Son
     centinelas de texto porque lo que protegen son decisiones de seguridad
     escritas en el fuente, no cálculos:

     · La sesión SOLO se recuerda con origen 'nube' (el teléfono del cliente).
       Si alguien la guardara también con origen 'panel', el navegador de Joan
       abriría solo con la cuenta del último cliente que revisó.
     · Salir borra la sesión: un botón de salir que no suelta la llave es
       mentirle al que presta el teléfono.
     · El cambio de código exige el ACTUAL y pasa por la nube: sin eso,
       cualquiera con el teléfono desbloqueado un minuto se queda la cuenta.
     · Y el Panel lleva la marca codigo_forzar: sin ella, la subida de Joan
       pisaría la clave que el socio se puso, y él quedaría afuera sin aviso
       creyendo que su clave nueva "no sirve". */

  const SOCIO = fs.readFileSync(path.join(__dirname, '..', 'app', 'socio.html'), 'utf8');
  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');

  /* 7-oct-2026 — lo que se recuerda es la SESIÓN DE LA CUENTA (celular y
     contraseña), y solo en la cuenta junta: Joan mirando la app ('panel') o
     un enlace congelado no tienen sesión. Salir le avisa al servidor y borra
     la sesión de esta app y la de play/ en la pestaña (es la misma cuenta). */
  test('la sesión solo se guarda desde la cuenta, y salir la suelta entera', () => {
    const m = /function cargarCuenta\(\)[\s\S]*?\n\}/.exec(SOCIO);
    assert.ok(m, 'socio.html ya no declara cargarCuenta');
    assert.match(m[0], /origen: 'nube'/);
    const a = /function abrir\(resp\)[\s\S]*?\n\}/.exec(SOCIO);
    assert.ok(a && !/guardarSesion/.test(a[0]),
      'abrir() volvió a guardar sesión: el Panel de Joan recordaría clientes ajenos');
    assert.ok(/function salir\(\)[\s\S]{0,300}cerrarSesionLocal\(\)/.test(SOCIO),
      'salir() ya no borra la sesión: el botón mentiría');
    assert.ok(/function salir\(\)[\s\S]{0,200}avisarSalida/.test(SOCIO),
      'salir() no le avisa al servidor: el token seguiría vivo hasta vencer');
    const cierra = (/function cerrarSesionLocal\(\) \{[\s\S]*?\n\}/.exec(SOCIO) || [''])[0];
    assert.ok(/borrarDeAqui\(localStorage, sessionStorage\)/.test(cierra) && /sessionStorage\.removeItem\(/.test(cierra),
      'la sesión de play/ de la pestaña se quedaba: al recargar volvía a entrar sola');
  });

  test('cambiar la contraseña manda SOLO la contraseña, con la sesión', () => {
    const SSJ = fs.readFileSync(path.join(__dirname, '..', 'app', 'sesion-socio.js'), 'utf8');
    const m = /function cambiarClave\([\s\S]*?\n  \}/.exec(SSJ);
    assert.ok(m, 'sesion-socio.js ya no declara cambiarClave');
    assert.match(m[0], /auth\(cfg, 'user', 'PUT', \{ password: String\(nueva\) \}, x\.access_token\)/,
      'el cambio tiene que ir a /auth/v1/user con la sesión y solo con la contraseña');
    assert.ok(!/email/.test(m[0]), 'el cambio de contraseña manda el correo: la base lo niega y es la identidad');
  });

  test('el lote ya no fuerza códigos, y la marca vieja se limpia igual al subir', () => {
    assert.ok(/codigo_forzar:false/.test(CRM), 'loteMigracion volvió a forzar códigos');
    assert.ok(/delete s\.codigoForzar/.test(CRM),
      'la marca vieja de forzar ya no se limpia: quedaría como dato muerto en la ficha');
    const mig = path.join(__dirname, '..', 'base', '20260820b_codigo_propio.sql');
    assert.ok(fs.existsSync(mig), 'falta base/20260820b_codigo_propio.sql');
    const sql = fs.readFileSync(mig, 'utf8');
    assert.ok(sql.indexOf('codigo_propio') >= 0 && sql.indexOf('cambiar_codigo_acceso') >= 0,
      'la migración del código propio no declara lo que su nombre promete');
  });
});

describe('ninguna pantalla llama a una función que la migración tiró (11-ago-2026)', () => {

  /* POR QUÉ EXISTE — y son tres defectos del mismo día, no uno.
     La migración del código de acceso tira `historial_socio` y `crear_solicitud`
     y las reemplaza por las versiones `_por_codigo`. Se cambiaron los PARÁMETROS
     en las pantallas pero no los NOMBRES, así que:

       · socio.html seguía llamando a crear_solicitud — y esa llamada va dentro
         de un .catch vacío a propósito, para que una solicitud que no sube no
         le tumbe la pantalla al socio. O sea que habría fallado EN SILENCIO: el
         socio ve "listo, te respondemos" y en la bandeja de Joan no entra nada.
       · crm.html probaba la conexión contra historial_socio, así que el botón
         habría dicho "no has corrido el SQL" justo después de correrlo.
       · el chat seguía autenticando con los 4 del celular, la puerta que esa
         misma migración cierra veinte líneas más arriba.

     Ninguna prueba lo vio, porque las pruebas leen los archivos por separado y
     nadie cruzaba "lo que la pantalla pide" contra "lo que la base ofrece".
     Esto lo cruza. */

  const sinComentarios = txt => txt
    .replace(/\/\*[\s\S]*?\*\//g, ' ')     // bloque, en JS y en CSS
    .replace(/^\s*--.*$/gm, ' ')           // línea, en SQL
    .replace(/<!--[\s\S]*?-->/g, ' ');     // bloque, en HTML

  const leer = f => sinComentarios(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));

  const BASE = leer('base/supabase.sql');
  /* 20-ago-2026: la lista era a mano y solo traía la migración del 10-ago; la
     del celular y la del código propio no entraban, así que este barrido acusó
     a cambiar_codigo_acceso de no existir. Ahora se leen TODAS las de base/ en
     orden de nombre — que es el orden de aplicación, por la convención de
     nombrarlas con la fecha. Una migración que no esté aquí no existe para el
     barrido, y eso es exactamente lo que debe pasar. */
  const MIGS = fs.readdirSync(path.join(__dirname, '..', 'base'))
    .filter(f => /^\d{8}.*\.sql$/.test(f)).sort()
    .map(f => leer('base/' + f));

  /* Las funciones que quedan vivas después de correr base + migraciones, en
     orden. Una que se tira y se vuelve a crear después, queda viva. */
  const vivas = (() => {
    const set = new Set([...BASE.matchAll(/create or replace function public\.(\w+)/g)].map(m => m[1]));
    for (const mig of MIGS) {
      const eventos = [...mig.matchAll(/(drop function if exists|create or replace function) public\.(\w+)/g)];
      for (const e of eventos) e[1].startsWith('drop') ? set.delete(e[2]) : set.add(e[2]);
    }
    return set;
  })();

  const llamadasDe = archivo => {
    const t = leer(archivo);
    return [...new Set([
      ...[...t.matchAll(/rpc\/([a-z_]+)/g)].map(m => m[1]),
      /* `rpc\w*` y no `rpc`: el modo equipo llama por `rpcEquipo(...)`, que es
         otro camino a la misma nube. Con el patrón cerrado, mi_cartera,
         mi_rol, gestion_anotar y gestiones_de quedaban FUERA del barrido —
         llamadas y sin comprobar que existan, que es justo el defecto que este
         barrido nació para cazar. */
      ...[...t.matchAll(/rpc\w*\(\s*['"]([a-z_]+)['"]/g)].map(m => m[1]),
      /* 7-oct-2026 — la app del socio llama con su sesión por
         SesionSocio.conSesion(cfg, sesion, 'función', …): otro camino a la
         misma nube, que el barrido también tiene que mirar. */
      ...[...t.matchAll(/conSesion\(\s*\w+\s*,\s*\w+\s*,\s*['"]([a-z_]+)['"]/g)].map(m => m[1])
    ])];
  };

  /* play/index.html entra al barrido el 24-ago-2026: su play_solicitar estuvo
     LLAMADO Y SIN EXISTIR desde el 11-ago y nadie lo vio — exactamente el
     defecto que este barrido existe para cazar. */
  ['app/socio.html', 'app/sesion-socio.js', 'panel/crm.html', 'play/index.html'].forEach(archivo => {
    test(archivo + ' — todas sus RPC existen después de la migración', () => {
      const usa = llamadasDe(archivo);
      assert.ok(usa.length > 0, archivo + ' no llama a ninguna RPC: el barrido no está midiendo nada');
      const muertas = usa.filter(f => !vivas.has(f));
      assert.deepEqual(muertas, [],
        archivo + ' llama a ' + muertas.join(', ') + ', que la migración tira. ' +
        'Si va dentro de un .catch vacío, falla en silencio.');
    });
  });

  /* 10-sep-2026 — LOS $$ DE CADA MIGRACIÓN, EN PAREJA.
     Un cuerpo de función en PostgreSQL va entre $$ … $$. Si falta uno, el
     pegado no da un error donde se rompió: se lo traga como texto y revienta
     doscientas líneas más abajo con un mensaje que no dice nada. Pasó hoy: un
     guion de parcheo escribió el reemplazo con String.replace, donde `$$`
     significa «un signo de dólar», y las cuatro funciones nuevas entraron con
     un solo $. Compilar no es ejecutar — y una migración ni siquiera compila
     acá: la corre Joan pegándola, y el error le sale a él. */
  test('cada migración tiene los $$ en pareja', () => {
    const crudas = fs.readdirSync(path.join(__dirname, '..', 'base'))
      .filter(f => /\.sql$/.test(f));
    assert.ok(crudas.length > 0, 'no hay migraciones: el barrido no mide nada');
    crudas.forEach(f => {
      const txt = fs.readFileSync(path.join(__dirname, '..', 'base', f), 'utf8');
      const n = (txt.match(/\$\$/g) || []).length;
      assert.equal(n % 2, 0,
        'base/' + f + ' tiene ' + n + ' delimitadores $$: uno quedó suelto y el ' +
        'pegado va a reventar lejos de donde está el error');
      /* El conteo par no basta: si se parten DOS, vuelve a ser par otra vez.
         Cada función y cada bloque `do` lleva exactamente dos, así que la
         cuenta tiene que cuadrar contra ellos. */
      const funcs = (txt.match(/create or replace function/g) || []).length;
      const dos = (txt.match(/do [$][$]/g) || []).length;
      assert.equal(n, 2 * (funcs + dos),
        'base/' + f + ' tiene ' + n + ' delimitadores para ' + funcs +
        ' funciones y ' + dos + ' bloques do: alguno entró partido');
    });
  });

  /* 10-sep-2026 — UNA FUNCIÓN 'stable' NO PUEDE ESCRIBIR, Y POSTGREST NO PERDONA.
     PostgREST corre las funciones declaradas stable o immutable dentro de una
     transacción de SOLO LECTURA. Si el cuerpo escribe algo —una fila, o la
     secuencia del freno anti-fuerza-bruta que usa clave_ok— revienta con

         405 {"code":"25006","message":"cannot execute nextval() in a read-only transaction"}

     y revienta ANTES de llegar al negocio. O sea que la función no falla a
     veces: no funciona NUNCA, ni con la clave correcta.

     Esto no es teoría. El 8-sep salieron a la nube dos funciones así y
     estuvieron muertas dos días sin que nadie lo viera:
       · politica_nuevos_leer  — la política del primer crédito.
       · archivos_de_registro  — las FOTOS DE LA CÉDULA de quien se registra.
         El Panel se tragaba el error en un .catch y la ficha de cada persona
         registrada decía «No subió fotos (o no autorizó)». Las fotos estaban
         en la nube todo el tiempo.
     Comprobado el 10-sep llamándolas contra la nube de verdad: 405 25006 las
     dos, mientras listar_registros (volátil, misma clave_ok) contestaba 400
     con su error de negocio.

     Una migración no se compila acá: la corre Joan pegándola, y el error le
     sale a él. Este barrido es lo único que mira antes. */
  test('ninguna función stable escribe: PostgREST las corre en solo lectura', () => {
    const DD = '$' + '$';
    /* Lo que ESCRIBE. clave_ok entra porque incrementa la secuencia del freno. */
    const ESCRIBE = /\b(insert\s+into|update\s+\w|delete\s+from|nextval\s*\(|clave_ok)/i;
    const culpables = [];
    fs.readdirSync(path.join(__dirname, '..', 'base'))
      .filter(f => /\.sql$/.test(f))
      .forEach(f => {
        const t = fs.readFileSync(path.join(__dirname, '..', 'base', f), 'utf8');
        let i = 0;
        for (;;) {
          const a = t.indexOf('create or replace function public.', i);
          if (a < 0) break;
          const abre = t.indexOf(DD, a);
          if (abre < 0) break;
          const cierra = t.indexOf(DD, abre + 2);
          if (cierra < 0) break;
          i = cierra + 2;
          const nombre = (t.slice(a + 34).match(/^(\w+)/) || [, '?'])[1];
          const cabeza = t.slice(a, abre);
          /* Sin comentarios: un «-- aquí NO se hace update» no es una escritura. */
          const cuerpo = t.slice(abre, cierra).replace(/^\s*--.*$/gm, ' ');
          if (!/^\s*(stable|immutable)\s*$/mi.test(cabeza)) continue;
          if (ESCRIBE.test(cuerpo)) culpables.push('base/' + f + ' → ' + nombre + '()');
        }
      });
    assert.deepEqual(culpables, [],
      'estas funciones son stable y escriben, así que PostgREST las mata con 25006 ' +
      'antes de llegar al negocio — no sirven NUNCA:\n  ' + culpables.join('\n  ') +
      '\nQuítales la línea stable.');
  });

  /* 10-sep-2026 — QUIÉN SOY SE COMPRUEBA CON UNA EXPRESIÓN ANCLADA, NO CON LIKE.
     celular_de_sesion() es el ÚNICO sitio donde este sistema decide quién eres:
     de ahí salen el rol, la cartera, las solicitudes y las fotos de la cédula.
     Del 8 al 10 de septiembre comprobaba el correo así:

         if correo not like '57%@tugarantia.net' then return null; end if;
         return substring(solo_digitos(split_part(correo,'@',1)) from 3);

     El % de LIKE acepta cualquier cantidad de caracteres y el substring solo
     quitaba dos, así que con las demás funciones haciendo right(cel,10):

         570003994445566@tugarantia.net  ->  3994445566

     ...el celular de otra persona. Y crear esa cuenta no costaba nada:
     /auth/v1/signup está abierto con la llave pública (tiene que estarlo, es
     como se registran los clientes) y el proyecto tiene la confirmación por
     correo apagada. Cualquiera que supiera un celular pasaba por esa persona:
     su cartera, su solicitud, y las fotos de su cédula.

     Lo encontró un agente al que se le pidió ROMPER un diseño, no revisarlo. */
  test('celular_de_sesion exige el correo EXACTO, no un LIKE con comodín', () => {
    const archivos = fs.readdirSync(path.join(__dirname, '..', 'base'))
      .filter(f => /\.sql$/.test(f));
    let vistas = 0;
    archivos.forEach(f => {
      /* SIN COMENTARIOS: el propio arreglo lleva escrito arriba el LIKE viejo
         para explicar el agujero, y un centinela que lee prosa se caza a si
         mismo. Ya paso hoy con la comprobacion de la migracion. */
      const t = leer('base/' + f);
      let i = t.indexOf('create or replace function public.celular_de_sesion');
      while (i >= 0) {
        const cuerpo = t.slice(i, i + 1400);
        vistas++;
        assert.ok(!/not\s+like\s+'57%/.test(cuerpo),
          'base/' + f + ': celular_de_sesion comprueba el correo con LIKE. El % acepta ' +
          'cualquier cosa, y con right(cel,10) más abajo eso deja que ' +
          '570003994445566@tugarantia.net se vuelva el celular 3994445566.');
        assert.match(cuerpo, /\^57\[0-9\]\{10\}@tugarantia/,
          'base/' + f + ': celular_de_sesion no exige 57 + diez dígitos exactos');
        assert.match(cuerpo, /net\$/,
          'base/' + f + ': la expresión no está anclada al final, así que ' +
          '57xxxxxxxxxx@tugarantia.net.otracosa.com también pasaría');
        i = t.indexOf('create or replace function public.celular_de_sesion', i + 1);
      }
    });
    assert.ok(vistas >= 2, 'el barrido no encontró celular_de_sesion: no está midiendo nada');
  });

  /* 14-sep-2026 — LO QUE SE RESCATA EN UN LOOP SE REINICIA EN CADA VUELTA.
     En plpgsql las variables del DECLARE viven toda la función, no cada vuelta.
     sincronizar_socios recorre el lote de socios y, SOLO cuando uno cambia de
     llave (de celular a cédula), lee sus datos viejos a unas variables para
     rescatarlos del delete+insert.

     Si esas variables no se reinician al empezar cada socio, el que NO cambia
     de llave hereda lo del anterior que sí cambió. Con el código eso ya estaba
     resuelto (h_viejo := null; propio := false). Con las dos columnas de la
     vinculación —auth_vinculada_en, auth_celular, agregadas el 14-sep— se me
     olvidó, y el daño no era un dato feo:

         el auth_celular del socio N quedaba pegado al socio N+1
         → mi_cuenta busca «where auth_celular = cel»
         → esa sesión veía la ficha de OTRA PERSONA, y su chat.

     Exactamente el daño que el candado venía a impedir, entrando por la puerta
     del arreglo. Lo cazó una segunda lectura de otra sesión, no la primera.

     Esta prueba vale para cualquier variable de rescate que se agregue después:
     si se lee dentro del `if` del cambio de llave, tiene que reiniciarse arriba. */
  test('sincronizar_socios reinicia TODO lo que rescata, en cada vuelta del lote', () => {
    const t = leer('base/20260914b_tres_canales.sql');
    const i = t.indexOf('create or replace function public.sincronizar_socios');
    assert.ok(i > 0, 'no encontré sincronizar_socios en la migración del 14-sep');
    const cuerpo = t.slice(i, t.indexOf('\n$$;', i));

    /* Lo que se lee DENTRO del if del cambio de llave: son las que rescatan. */
    const dentro = cuerpo.slice(cuerpo.indexOf('if cel is not null and cel <> ident'));
    const into = dentro.match(/into\s+([a-z_,\s]+)\s*\n?\s*from/i);
    assert.ok(into, 'no encontré el «select ... into» del rescate');
    const rescatadas = into[1].split(',').map(x => x.trim()).filter(Boolean);
    assert.ok(rescatadas.length >= 4,
      'esperaba al menos cuatro variables de rescate, encontré ' + rescatadas.join(', '));

    /* Y el trozo de arriba del loop, donde se reinician. */
    const arriba = cuerpo.slice(cuerpo.indexOf('continue when ident is null'),
                                cuerpo.indexOf('if cel is not null and cel <> ident'));
    const sinReiniciar = rescatadas.filter(v =>
      !new RegExp('\\b' + v + '\\s*:=', 'i').test(arriba));

    assert.deepEqual(sinReiniciar, [],
      'estas variables se rescatan dentro del «if» del cambio de llave pero NO se ' +
      'reinician al empezar cada socio: ' + sinReiniciar.join(', ') + '.\n' +
      'En plpgsql las variables del declare viven toda la función, así que el socio ' +
      'que no cambia de llave hereda lo del anterior que sí cambió. Con auth_celular ' +
      'eso le pega la vinculación de un socio a otro, y mi_cuenta le devuelve a esa ' +
      'sesión la ficha de otra persona.');
  });

  /* 14-sep-2026 — EL DESPLIEGUE QUE NO LLEGA Y NO AVISA.

     Publiqué, abrí tugarantia.net en un navegador que ya había estado ahí, y dos
     recargas después seguía mostrando la versión anterior con la caché vieja. El
     servidor servía lo nuevo —comprobado con curl—; el teléfono no se enteraba.

     La causa: el navegador comprueba si sw.js cambió, pero esa comprobación pasa
     por SU PROPIA caché HTTP, y GitHub Pages manda max-age=600 en todo. Durante
     diez minutos el navegador se contesta a sí mismo con el sw.js viejo, ve que
     no cambió, y no instala nada. skipWaiting y clients.claim no ayudan: están
     bien puestos, pero nunca llegan a ejecutarse.

     updateViaCache:'none' obliga a ir a la red. Es una palabra por registro y es
     la diferencia entre que una corrección de plata llegue hoy o mañana. */
  test('los cuatro registros del service worker van a la RED a comprobar', () => {
    const sitios = ['app/socio.html', 'panel/crm.html', 'panel/espejo.html', 'play/index.html'];
    sitios.forEach(f => {
      const t = leer(f);
      const regs = [...t.matchAll(/serviceWorker\.register\(([^)]*)\)/g)].map(m => m[1]);
      assert.ok(regs.length >= 1, f + ' dejó de registrar el service worker');
      regs.forEach(r => assert.match(r, /updateViaCache\s*:\s*['"]none['"]/,
        f + ' registra el service worker sin updateViaCache:none — una publicación ' +
        'puede tardar un día en llegarle al cliente y nadie se entera de que no llegó'));
    });
  });

  test('el precache va a la RED, no a la caché del navegador', () => {
    /* 14-sep-2026 — la mitad que faltaba, y la que de verdad dolía. Con
       updateViaCache:'none' el navegador ya se entera de que hay un service
       worker nuevo y lo instala. Pero `cache.add(f)` hace una petición NORMAL, y
       una petición normal pasa por la caché HTTP del navegador, que con
       max-age=600 de GitHub Pages tiene la versión anterior.

       O sea: el service worker nuevo se instalaba y llenaba su caché flamante
       CON LOS ARCHIVOS VIEJOS. Y ahí se quedaban hasta el siguiente cambio de
       número — no diez minutos: hasta la próxima publicación. Comprobado en vivo
       en tugarantia.net: la caché pasó a v41 y la página seguía diciendo
       «Versión 2026-09-09».

       El respaldo a `c.add(f)` a secas es deliberado: si un navegador viejo no
       entiende cache:'reload', vale más una caché con algo que ninguna.

       21-oct-2026 — 'no-cache' en vez de 'reload'. Los dos van al servidor y
       ninguno acepta la copia de la caché HTTP sin preguntar (el defecto de
       arriba); 'no-cache' pregunta con la ETag y lo que no cambió baja como un
       304, en vez de los ~1,9 MB que 'reload' le costaba a cada teléfono en cada
       publicación. Lo que esta prueba no deja volver es 'default' o
       'force-cache': ver pruebas/se-actualiza-sola.test.js. */
    const SW = leer('sw.js');
    const inst = SW.slice(SW.indexOf("addEventListener('install'"),
                          SW.indexOf("addEventListener('activate'"));
    assert.match(inst, /new Request\([^)]*cache:\s*['\"]no-cache['\"]/,
      'el precache del service worker vuelve a pasar por la caché del navegador: ' +
      'la instalación nueva se llena con los archivos viejos y se queda así hasta ' +
      'la próxima publicación');
  });

  test('el service worker toma el mando sin esperar a que cierren las pestañas', () => {
    /* La otra mitad: aunque se entere de que hay uno nuevo, sin skipWaiting se
       queda esperando a que se cierren TODAS las pestañas del sitio, y en un
       celular eso puede no pasar en semanas. */
    const SW = leer('sw.js');
    assert.match(SW, /self\.skipWaiting\(\)/, 'el service worker nuevo se queda esperando turno');
    assert.match(SW, /self\.clients\.claim\(\)/, 'el service worker nuevo no toma las pestañas abiertas');
  });

  test('nadie sigue mandando p_tel4: esa puerta se cerró', () => {
    ['app/socio.html', 'panel/crm.html'].forEach(f =>
      assert.ok(leer(f).indexOf('p_tel4') === -1,
        f + ' todavía manda p_tel4 en alguna llamada'));
  });

  test('el chat autentica con el código, no con los 4 del celular', () => {
    /* Las dos del lado del cliente. Las cuatro del lado de Joan se autentican
       con la clave de sincronización y no cambian. */
    const mig = MIGS[0];
    ['chat_escribir', 'chat_leer'].forEach(f => {
      assert.match(mig, new RegExp('drop function if exists public\\.' + f),
        f + ' cambia de firma: hace falta el drop o quedan dos funciones y la llamada revienta');
      assert.match(mig, new RegExp('create or replace function public\\.' + f + '\\(p_cedula text, p_codigo text'),
        f + ' tiene que recibir p_codigo');
    });
    /* Y que de verdad compare contra la huella, no contra tel4. */
    const bloque = mig.slice(mig.indexOf('function public.chat_escribir'));
    assert.match(bloque, /codigo_hash = h/);
    assert.ok(!/tel4\s*=\s*right/.test(bloque),
      'el chat sigue comparando contra tel4');
  });

  test('el chat usa columnas que existen en la tabla mensajes', () => {
    /* La primera versión de este arreglo inventó `nombre` y `de_socio`, que no
       existen: la tabla tiene `de` con check ('socio','panel'). En SQL eso no se
       cae al escribirlo, se cae al correrlo contra la base de Joan. */
    const def = /create table if not exists public\.mensajes \(([\s\S]*?)\n\);/.exec(BASE);
    assert.ok(def, 'no encontré la tabla mensajes');
    const cols = def[1];
    ['cedula', 'de', 'texto', 'visto', 'creado_en'].forEach(c =>
      assert.ok(cols.indexOf(c) >= 0, 'mensajes no tiene ' + c));
    const bloque = MIGS[0].slice(MIGS[0].indexOf('function public.chat_escribir'));
    assert.ok(!/de_socio|m\.nombre/.test(bloque),
      'la migración usa columnas que la tabla mensajes no tiene');
    assert.match(bloque, /insert into public\.mensajes \(cedula, de, texto\)/);
    assert.match(bloque, /left\(btrim\(p_texto\), 1000\)/,
      'el texto va topado en 1000: la tabla tiene un check que lo exige');
  });

  test('y el arnés sirve: una función inventada se caza', () => {
    assert.equal(vivas.has('funcion_que_no_existe'), false);
    assert.equal(vivas.has('historial_socio'), false, 'esa la tira la migración');
    assert.equal(vivas.has('historial_socio_por_codigo'), true);
    assert.equal(vivas.has('sincronizar_socios'), true, 'esa se reemplaza, no se tira');
  });
});

/* ==========================================================================
 * EL ENLACE QUE SE LE MANDA AL CLIENTE (28-ago-2026)
 *
 * El defecto que se cierra acá: Joan mandó códigos de acceso con la dirección
 * vieja y el cliente que abre ese enlace NO ENTRA — la copia de agosto no trae
 * la conexión a la nube de fábrica ni la entrada por celular. Desde el lado del
 * cliente eso se ve igual que "la app no sirve", y el que se queda afuera no
 * vuelve a intentar.
 *
 * Había tres caminos por los que salía una dirección muerta, y los tres estaban
 * calladitos: (1) `DB.config.urlApp`, que vive en el localStorage y le gana a
 * la del archivo para siempre; (2) el espejo, que la calculaba desde DONDE
 * ESTUVIERA ABIERTO; (3) una dirección pegada a mano dentro de una plantilla.
 * Ninguno de los tres se ve mirando el código: hay que probarlos.
 * ======================================================================== */
describe('EL ENLACE QUE SE LE MANDA AL CLIENTE (28-ago-2026)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
  const ESPEJO = fs.readFileSync(path.join(__dirname, '..', 'panel', 'espejo.html'), 'utf8');

  const CASA = 'https://tugarantia.net/app/socio.html';

  /* Las direcciones que un día sirvieron y hoy dejan al cliente afuera. Se
     escriben acá enteras a propósito: son las que de verdad salieron en un
     WhatsApp, no un ejemplo inventado. */
  const MUERTAS = [
    'http://localhost:8899/app/socio.html',
    'http://localhost:8126/app/socio.html',
    'https://joanhispanista-star.github.io/Tugarantia/app/socio.html',
    'https://joanhispanista-star.github.io/joan-te-presta/tg/app/socio.html',
    'https://tugarantia.co/app/socio.html',
    'http://tugarantia.net/app/socio.html'   // sin HTTPS no se instala en el teléfono
  ];

  test('el Panel manda la dirección de casa, escrita entera', () => {
    const def = /const URL_APP_DEF *= *'([^']+)'/.exec(CRM);
    assert.ok(def, 'URL_APP_DEF ya no es una dirección escrita entera en crm.html');
    assert.equal(def[1], CASA);
    const desc = /const URL_DESCARGA_APP *= *'([^']+)'/.exec(CRM);
    assert.ok(desc, 'URL_DESCARGA_APP ya no es una dirección escrita entera');
    assert.equal(new URL(desc[1]).host, 'tugarantia.net');
    assert.equal(new URL(desc[1]).protocol, 'https:');
  });

  test('EL ESPEJO MANDA LA MISMA, y no la de donde esté abierto', () => {
    /* El espejo se abre en el celular desde donde Joan lo tenga guardado: un
       acceso directo de agosto, la copia muerta de joan-te-presta, localhost.
       Derivarla de location.href convertía cada uno de esos en un enlace muerto
       dentro del WhatsApp de un cliente. crm.html se curó de esto el 20-ago;
       el espejo se quedó atrás ocho días y nadie lo notó. */
    const esp = /var URL_APP_ESPEJO *= *'([^']+)'/.exec(ESPEJO);
    assert.ok(esp, 'URL_APP_ESPEJO volvió a calcularse sola en espejo.html');
    assert.equal(esp[1], CASA, 'el espejo y el CRM mandan direcciones distintas');
    assert.ok(!/new URL\('\.\.\/app\/socio\.html', *location\.href\)/.test(ESPEJO),
      'espejo.html volvió a derivar el enlace del cliente de location.href');
    assert.ok(!/new URL\('\.\.\/app\/socio\.html', *location\.href\)/.test(CRM),
      'crm.html volvió a derivar el enlace del cliente de location.href');
  });

  /* enlaceServible() se saca del HTML y se corre de verdad. Leer que "filtra
     localhost" no prueba nada: lo que importa es qué contesta. */
  const i = CRM.indexOf('function enlaceServible(');
  const j = CRM.indexOf('function urlApp(', i);
  assert.ok(i >= 0 && j > i,
    'crm.html ya no declara enlaceServible antes de urlApp: revisá quién lo usa');
  const enlaceServible = new Function(CRM.slice(i, j) + ' return enlaceServible;')();

  test('una dirección guardada solo gana si HOY sirve para entrar', () => {
    assert.equal(enlaceServible(CASA), true);
    assert.equal(enlaceServible('https://tugarantia.net/descargas/'), true);
    MUERTAS.forEach(u => assert.equal(enlaceServible(u), false,
      u + ' pasó el filtro, y esa dirección deja al cliente afuera'));
    /* Lo que no es una dirección tampoco pasa: un campo vacío o a medio
       escribir mandaría un mensaje con un enlace roto. */
    [undefined, null, '', '   ', 'socio.html', 'file:///C:/tg/app/socio.html']
      .forEach(u => assert.equal(enlaceServible(u), false, String(u) + ' pasó el filtro'));
  });

  test('urlApp() ya no confía a ciegas en lo guardado', () => {
    assert.ok(!/function urlApp\(\)\{ *return DB\.config\.urlApp\|\|/.test(CRM),
      'urlApp volvió al `||` de antes: una dirección muerta guardada le gana ' +
      'otra vez a la del archivo, y no hay pantalla donde verla');
    assert.match(CRM, /function urlApp\(\)\{ *return enlaceServible\(DB\.config\.urlApp\)/);
    /* Y la migración que la borra al cargar: sin ella el aviso saldría cada vez
       y la dirección muerta seguiría viajando en el lote de la nube. */
    assert.match(CRM, /delete d\.config\.urlApp/,
      'cargar() ya no limpia la dirección guardada que dejó de servir');
  });

  test('ninguna plantilla recomendada lleva una dirección escrita a mano', () => {
    /* Las recomendadas usan {enlace}, que se resuelve al mandar. Una dirección
       dentro del texto no la mueve ningún cambio de código. */
    const bloque = CRM.slice(CRM.indexOf('const PLANTILLAS_DEF={'),
                             CRM.indexOf('let _fechasMigradas'));
    const urls = bloque.match(/https?:\/\/[^\s'"]+/g) || [];
    assert.deepEqual(urls, [],
      'PLANTILLAS_DEF trae direcciones pegadas: ' + urls.join(', '));
    /* 7-oct-2026: la del código pasó a ser «Cómo entrar» (comoEntrar). */
    const linea = bloque.split('\n').find(l => l.trim().startsWith('comoEntrar:'));
    assert.ok(linea, 'no encontré la plantilla comoEntrar');
    assert.ok(linea.indexOf('{enlace}') >= 0,
      'el mensaje de cómo entrar dejó de usar {enlace}');
  });

  test('el reenvío del enlace corregido se fue con los códigos', () => {
    /* Hasta el 7-oct había una lista de «mandarles el enlace bueno» a quien
       recibió su código con la dirección vieja. Sin códigos, el enlace de hoy
       va en «Cómo entrar», armado por urlApp() cada vez que se manda. */
    assert.ok(!/enlaceCorregido:\{/.test(CRM), 'volvió la plantilla de la corrección');
    assert.ok(!/function pudoRecibirEnlaceViejo\(/.test(CRM));
    assert.match(CRM, /function mensajeComoEntrar\(s\)\{\s*return aplicarVars\([^)]*urlApp\(\)/,
      '«Cómo entrar» tiene que armar el enlace con urlApp() al mandarlo');
  });
});

/* ==========================================================================
 * LA TASA PACTADA POR CRÉDITO (29-ago-2026)
 *
 * Pedido de Joan: poder bajar el porcentaje cuando el préstamo es de muy pocos
 * días. El sistema entero ya respetaba la tasa por crédito (K del puente,
 * tasaDeProrroga, el paquete del socio); lo único clavado era calcularCosto,
 * que es quien cotiza en el alta. Estas pruebas fijan las dos rejas.
 * ======================================================================== */
describe('la tasa pactada por crédito (29-ago-2026)', () => {

  test('el default no se movió: sin tasa, cotiza al 20% de siempre', () => {
    assert.equal(M.calcularCosto(1000000), 200000);
    assert.equal(M.calcularCosto(300000), 60000);
  });

  test('con tasa pactada, cotiza a la pactada', () => {
    assert.equal(M.calcularCosto(1000000, 0.10), 100000);
    assert.equal(M.calcularCosto(300000, 0.05), 15000);
    assert.equal(M.calcularCosto(1000000, M.TASA_CREDITO), 200000);
  });

  test('EL TECHO ES EL 50% (8-sep-2026); el 20% es el ESTÁNDAR', () => {
    /* Decisión de Joan, reafirmada con el letrero legal leído (ver el comentario
       junto a TASA_CREDITO_MAXIMA en app/motor.js). Por encima revienta, no se
       topa en silencio: toparlo callado dejaría a Joan creyendo que cobró 55
       cuando cobró 50 — dos verdades sobre el mismo crédito. */
    assert.equal(M.TASA_CREDITO, 0.20, 'el estándar sigue siendo el 20%');
    assert.equal(M.TASA_CREDITO_MAXIMA, 0.50);
    assert.equal(M.calcularCosto(1000000, 0.25), 250000, 'por encima del estándar y debajo del techo: se cobra');
    assert.equal(M.calcularCosto(1000000, 0.50), 500000, 'el techo, incluido');
    assert.throws(() => M.calcularCosto(1000000, 0.51), RangeError);
    /* Y quien mande el porcentaje ENTERO (10 en vez de 0.10) se entera aquí,
       no en el bolsillo del cliente: 10 > 0.20 revienta. */
    assert.throws(() => M.calcularCosto(1000000, 10), RangeError);
  });

  test('ni cero ni negativa: un crédito al 0% no podría prorrogarse', () => {
    /* tasaDeProrroga hace numeroPositivo(tasa): la reja de acá evita crear el
       crédito que reventaría allá — el día que el cliente no pueda pagar. */
    assert.throws(() => M.calcularCosto(1000000, 0));
    assert.throws(() => M.calcularCosto(1000000, -0.1));
  });

  test('y la fecha de las reglas subió con este cambio', () => {
    /* 29-ago: la tasa pactable. 2-sep: los niveles por garantía. 8-sep: el
       techo del costo pasa al 50%, decisión de Joan. 27-sep: el 80/20 del
       costo y la mora sin garantía en los créditos nuevos. Cada regla de plata
       sube la fecha, y esta prueba obliga a subirla a sabiendas. 7-dic: el
       precio de Plata y el tope de créditos a la vez (decisión de Joan del
       1-dic). Es el día en que sale: si sale otro, se mueve con los términos. */
    assert.equal(M.REGLAS_VIGENTES_DESDE, '2026-12-07',
      'cambió una regla de plata sin subir la fecha: el sello de la app miente');
  });
});
/* ==========================================================================
 * LO PERDONADO, POR QUINCENA — 4-sep-2026
 *
 * Desde el 2-sep Joan puede perdonar el 100% de la mora y esa plata no salía en
 * ningún informe: `p.condonaciones` se leía solo por socio, de a un cliente por
 * vez. `descuentosDeQuincena` es la contra-cuenta de `gananciaDeQuincena`, y por
 * eso lo único que de verdad hay que probar es que las dos IMPUTAN IGUAL: si un
 * perdón cae en una fila y la ganancia que rebajó en otra, la resta no cuadra en
 * ninguna de las dos y el informe miente en los dos sentidos a la vez.
 *
 * Las tres trampas de la fecha están medidas una por una acá abajo.
 * ======================================================================== */
describe('los descuentos de una quincena se imputan como la ganancia', () => {

  const C1 = '2026-07-31';          // el corte que la prórroga pagó
  const C2 = '2026-08-15';          // el corte al que pasó el crédito
  const DIA_PRORROGA = '2026-07-31';
  const DIA_CIERRE = '2026-08-15';

  /* Un crédito que se prorroga (con perdón) y después se cierra (con otro
     perdón). Es el caso que junta las dos rutas en un solo crédito. */
  function credito(extra) {
    return Object.assign({
      id: 'p1', numero: 1, socioId: 's1', socioNombre: 'Ana', capital: 400000,
      costoPct: 20, fechaDesembolso: '2026-07-20', cicloActual: C2,
      prorrogas: [{ fecha: DIA_PRORROGA, ciclo: C1, monto: 80000, mora: 0,
                    aTiempo: false, diasMora: 3, nuevoCiclo: C2 }],
      condonaciones: [
        { fecha: DIA_PRORROGA, costo: 0, mora: 40000, motivo: 'se le mojó la moto',
          quien: 'computador', sobre: 'prorroga' }
      ],
      abonosCapital: [], comprobantes: [], pagado: false
    }, extra || {});
  }
  const conDb = (...ps) => ({ socios: [{ id: 's1', nombre: 'Ana' }, { id: 's2', nombre: 'Beto' }],
                              prestamos: ps, respaldados: [], config: {}, contadores: {} });

  test('el perdón de una PRÓRROGA cae en la quincena que la prórroga pagó', () => {
    const db = conDb(credito());
    assert.equal(P.descuentosDeQuincena(db, C1).mora, 40000);
    /* Y NO en la siguiente. Ésta es la trampa de corteVigenteEn: cambiosDeCorte
       escribe `desde: pr.fecha` y la comparación es `desde <= h`, así que EL
       MISMO DÍA de la prórroga ya rige el corte nuevo. Preguntar por la fecha
       en vez de por el movimiento mandaba el descuento acá. */
    assert.equal(P.descuentosDeQuincena(db, C2).mora, 0,
      'el descuento se fue a la quincena siguiente: separado de la ganancia que rebajó');
  });

  test('y aparece aunque el crédito siga VIVO, sin fecha de pago', () => {
    /* La trampa de p.fechaPagado: un perdón de prórroga ocurre con el crédito
       abierto. Si la quincena se dedujera del cierre, este descuento no existiría
       en ningún informe hasta que el socio pagara — o nunca. */
    const db = conDb(credito());
    assert.equal(db.prestamos[0].pagado, false);
    assert.equal(db.prestamos[0].fechaPagado, undefined);
    assert.equal(P.descuentosDeQuincena(db, C1).total, 40000);
    assert.equal(P.descuentosDeQuincena(db, C1).clientes, 1);
  });

  test('el perdón del CIERRE cae en la quincena del pago', () => {
    const p = credito({ pagado: true, fechaPagado: DIA_CIERRE, cicloPago: C2,
                        gananciaPago: 60000 });
    p.condonaciones.push({ fecha: DIA_CIERRE, costo: 0, mora: 25000,
                           motivo: 'cliente viejo', quien: 'computador' });
    const db = conDb(p);
    assert.equal(P.descuentosDeQuincena(db, C1).mora, 40000, 'el de la prórroga no se mueve');
    assert.equal(P.descuentosDeQuincena(db, C2).mora, 25000, 'y el del cierre va con el pago');
  });

  test('prorrogar por la mañana y cerrar por la tarde: cada perdón en su fila', () => {
    /* Caso real y la razón de que `sobre` se mire ANTES que la fecha: los dos
       movimientos llevan LA MISMA fecha y pertenecen a quincenas distintas. */
    const p = credito({ pagado: true, fechaPagado: DIA_PRORROGA, cicloPago: C2,
                        gananciaPago: 60000 });
    p.condonaciones.push({ fecha: DIA_PRORROGA, costo: 0, mora: 15000,
                           motivo: 'cerró el mismo día', quien: 'computador' });
    const db = conDb(p);
    assert.equal(P.descuentosDeQuincena(db, C1).mora, 40000, 'el de la prórroga, en el corte que pagó');
    assert.equal(P.descuentosDeQuincena(db, C2).mora, 15000, 'el del cierre, en el corte del pago');
  });

  test('el desglose separa mora de costo, que cuestan cosas distintas', () => {
    /* El costo perdonado es tres cuartas partes cupo del socio; la mora es casi
       toda ganancia de Joan. Sumarlos en un solo número borra esa diferencia.
       Hoy el computador SIEMPRE perdona costo:0 —solo el espejo perdona costo—,
       así que este caso viene del celular. */
    const p = credito();
    p.condonaciones = [{ fecha: DIA_PRORROGA, costo: 12000, mora: 40000,
                         motivo: 'del celular', sobre: 'prorroga' }];
    const d = P.descuentosDeQuincena(conDb(p), C1);
    assert.deepEqual({ mora: d.mora, costo: d.costo, total: d.total },
                     { mora: 40000, costo: 12000, total: 52000 });
  });

  test('«clientes» son socios distintos, no entradas ni créditos', () => {
    /* Contar entradas infla justo el número que más duele mirar. */
    const a = credito(), b = credito({ id: 'p2', numero: 2 });   // dos créditos, MISMO socio
    const uno = P.descuentosDeQuincena(conDb(a, b), C1);
    assert.equal(uno.veces, 2, 'fueron dos perdones');
    assert.equal(uno.clientes, 1, 'pero un solo cliente');
    assert.equal(uno.total, 80000);

    const c = credito({ id: 'p3', numero: 3, socioId: 's2', socioNombre: 'Beto' });
    assert.equal(P.descuentosDeQuincena(conDb(a, c), C1).clientes, 2);
  });

  test('CUADRE: ninguna condonación se pierde ni se cuenta dos veces', () => {
    /* La prueba que importa cuando alguien toque la regla de imputación: cada
       perdón tiene que caer en UNA quincena y en una sola, y la suma de todas
       las quincenas tiene que dar exactamente la suma cruda de la lista. */
    const p1 = credito({ pagado: true, fechaPagado: DIA_CIERRE, cicloPago: C2 });
    p1.condonaciones.push({ fecha: DIA_CIERRE, costo: 0, mora: 25000, motivo: 'x' });
    const p2 = credito({ id: 'p2', numero: 2, socioId: 's2' });
    const db = conDb(p1, p2);

    const crudo = db.prestamos.reduce((s, p) =>
      s + (p.condonaciones || []).reduce((t, c) => t + (c.mora || 0) + (c.costo || 0), 0), 0);
    assert.equal(crudo, 105000);

    const quincenas = new Set();
    db.prestamos.forEach(p => (p.condonaciones || []).forEach(c => {
      const q = P.quincenaDeCondonacion(p, c);
      assert.ok(q, 'una condonación quedó sin quincena y desaparecería del informe: '
        + JSON.stringify(c));
      quincenas.add(q);
    }));
    const sumado = [...quincenas].reduce((s, q) => s + P.descuentosDeQuincena(db, q).total, 0);
    assert.equal(sumado, crudo, 'la suma por quincenas no cuadra con la lista cruda');
  });

  test('un crédito sin perdones no inventa una fila, y nada revienta con basura', () => {
    const limpio = credito({ condonaciones: [] });
    assert.deepEqual(P.descuentosDeQuincena(conDb(limpio), C1),
      { mora: 0, costo: 0, total: 0, veces: 0, clientes: 0 });
    /* Y no puede lanzar NUNCA: es la regla del archivo entero. */
    assert.doesNotThrow(() => P.descuentosDeQuincena(null, C1));
    assert.doesNotThrow(() => P.descuentosDeQuincena({ prestamos: [null, {}] }, C1));
    assert.doesNotThrow(() => P.descuentosDeQuincena(conDb(credito()), ''));
    /* Una condonación sin fecha no se puede ubicar, y no puede colarse en la
       quincena vacía: por eso descuentosDeQuincena devuelve ceros si `q` no es
       una fecha. */
    const sinFecha = credito({ condonaciones: [{ costo: 0, mora: 9000 }] });
    assert.equal(P.quincenaDeCondonacion(sinFecha, sinFecha.condonaciones[0]), '');
    assert.equal(P.descuentosDeQuincena(conDb(sinFecha), '').total, 0);
  });
});

/* ==========================================================================
 * EL SOCIO NO VE PORCENTAJES: SOLO PESOS — 8-sep-2026, pedido de Joan
 *
 * Desde hoy el costo se pacta por crédito (de 1% a 50%), así que un «20%»
 * escrito en la app, en la web o en los términos sería mentira para muchos
 * créditos. Y Joan lo pidió literal: que el cliente vea valores, no
 * porcentajes. Esta prueba lee el texto VISIBLE (sin CSS ni comentarios) de
 * los tres archivos que lee el cliente y los textos que el motor le manda, y
 * no acepta ni un porcentaje. Las excepciones que quedan son de forma (anchos
 * de barras en CSS), nunca de precio.
 *
 * 21-dic-2026 (v185) — LA ÚNICA EXCEPCIÓN DE TEXTO, Y POR QUÉ VA ESCRITA. La
 * portada nueva dice «100 % en línea»: no es un precio, dice que el trámite
 * entero se hace por internet, y es lo que Joan escogió para la portada ese
 * día. Hasta hoy esta prueba no la habría visto (va escrita «100&nbsp;%» y el
 * filtro no entendía &nbsp;): habría pasado por un descuido y no por una
 * decisión. Ahora el filtro sí entiende &nbsp;, y la frase se perdona por su
 * nombre: UNA vez, en la portada, con esas palabras. Cualquier otro porcentaje
 * —en la portada o en una de sus pestañas— tumba la prueba, y si la frase se
 * quita o se repite, la prueba pide revisar la excepción. De paso la lista
 * crece: «la web pública» ya son cinco páginas (pruebas/sitio-publico.js).
 * ======================================================================== */
describe('el socio no ve porcentajes: solo pesos (8-sep-2026)', () => {
  const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const blanquear = (s, re) => s.replace(re, m => m.replace(/[^\n]/g, ' '));
  /* 'texto': para probar el filtro con una página cambiada, sin escribirla en el disco. */
  function visibles(f, texto) {
    let s = (texto == null ? leer(f) : texto).replace(/\r\n/g, '\n');
    s = blanquear(s, /<style[\s\S]*?<\/style>/g);
    s = blanquear(s, /\/\*[\s\S]*?\*\//g);
    s = blanquear(s, /<!--[\s\S]*?-->/g);
    s = blanquear(s, /^\s*\/\/.*$/mg);
    /* Los atributos style="…" también se blanquean: un «5% al mes» dentro de un
       <p> con font-size se le coló al primer filtro (8-sep-2026). Lo único que
       se perdona es el ancho de las barras, que sí es un porcentaje de forma. */
    s = blanquear(s, /style="[^"]*"/g);
    /* 25-dic-2026 — el mensaje de un enlace de WhatsApp se lee como lo va a leer la persona: ya
       traducido. En la dirección, «Garantía» se escribe «Garant%C3%ADa», y eso no es un
       porcentaje; un «2 %» de verdad se sigue viendo. */
    s = s.replace(/https:\/\/wa\.me\/[^"'\s]*/g, u => { try { return decodeURIComponent(u).replace(/\n/g, ' '); } catch (e) { return u; } });
    /* Lo perdonado por su nombre (ver arriba): tiene que estar, y una sola vez. */
    (PERDONADO[f] || []).forEach(frase => {
      assert.equal(s.split(frase).length - 1, 1, f + ': «' + frase + '» ya no está una vez: revisar la excepción de esta prueba');
      s = s.split(frase).join(' '.repeat(frase.length));
    });
    /* «20&nbsp;%» se lee «20 %»: el espacio duro no esconde un porcentaje. */
    s = s.replace(/&nbsp;|&#160;|&#xa0;|\u00a0/gi, ' ');
    const CSS = /width:|height:/;
    return s.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /\d\s?%|pct\(/.test(l) && !CSS.test(l));
  }
  const PERDONADO = { 'index.html': ['100&nbsp;% en línea'] };

  test('app del socio, web pública y términos: ni un porcentaje de precio', () => {
    ['app/socio.html', 'legal/terminos.html'].concat(SITIO.PAGINAS).forEach(f => {
      const v = visibles(f);
      assert.equal(v.length, 0, f + ' le muestra porcentajes al cliente: ' +
        v.map(([n, l]) => n + ': ' + l.trim().slice(0, 90)).join(' | '));
    });
  });

  test('la excepción no es una rendija: un porcentaje con espacio duro, o la frase repetida, tumban la prueba', () => {
    const con = (texto, f) => visibles(f, texto);
    const portada = leer('index.html');
    assert.equal(con(portada, 'index.html').length, 0);
    assert.equal(con(portada.replace('</h1>', '</h1>\n<p>Solo el 20&nbsp;% al mes</p>'), 'index.html').length, 1, 'un «20&nbsp;%» pasó sin verse');
    assert.equal(con(portada.replace('</h1>', '</h1>\n<p>Desde el 2 % mensual</p>'), 'index.html').length, 1);
    assert.throws(() => con(portada.replace('100&nbsp;% en línea', 'En línea'), 'index.html'), /revisar la excepción/);
    assert.throws(() => con(portada.replace('</h1>', '</h1>\n<p>100&nbsp;% en línea</p>'), 'index.html'), /revisar la excepción/);
    /* El mensaje que se manda por WhatsApp: sus tildes no son porcentajes, y un porcentaje sí. */
    const manda = t => portada.replace('</h1>', '</h1>\n<a href="https://wa.me/?text=' + encodeURIComponent(t) + '">x</a>');
    assert.equal(con(manda('Así sirve Tu Garantía'), 'index.html').length, 0);
    assert.equal(con(manda('Solo el 2 % mensual'), 'index.html').length, 1, 'un porcentaje mandado por WhatsApp pasó sin verse');
    /* Y en una pestaña no hay nada perdonado. */
    assert.equal(con(leer('preguntas.html').replace('</h1>', '</h1>\n<p>100&nbsp;% en línea</p>'), 'preguntas.html').length, 1);
  });

  test('y los textos que el motor le manda al socio (reglasResumen) tampoco', () => {
    const textos = [];
    (function junta(o) {
      Object.keys(o || {}).forEach(k => {
        const v = o[k];
        if (typeof v === 'string' && /texto/.test(k)) textos.push(v);
        else if (v && typeof v === 'object') junta(v);
      });
    })(M.reglasResumen());
    assert.ok(textos.length >= 6, 'reglasResumen dejó de traer sus textos');
    textos.forEach(t => assert.ok(!/\d\s?%/.test(t), 'el motor le manda un porcentaje al socio: ' + t.slice(0, 100)));
  });
});

/* ==========================================================================
 * UN SOLO ENLACE PARA NUEVOS Y ANTIGUOS — 8-sep-2026, pedido de Joan
 *
 * «¿Por qué el enlace para los nuevos no es el mismo que para los antiguos?»
 * El enlace es app/socio.html: el que tiene código entra; el nuevo toca
 * «Registrarme» y cae directo en el formulario (play/#registro). La frontera
 * de Play sigue en pie: play/ NO enlaza de vuelta al quincenal — se vuelve por
 * WhatsApp, con el código que manda Joan.
 * ======================================================================== */
describe('el sello de versión de la puerta pública (9-sep-2026)', () => {
  const leerA = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

  test('VERSION_PLAY se mueve cuando play/index.html se mueve', () => {
    /* El sello se pinta en el pie de la página (play/index.html: «Versión …»).
       Sirve para UNA cosa concreta: que Joan le pregunte al cliente por WhatsApp
       qué versión dice abajo y eso signifique algo. Congelado, miente — y con un
       service worker cacheando, «ya lo arreglé» y «a mí no me aparece» pueden
       ser las dos ciertas a la vez.
       La regla es simple: el sello no puede ser anterior a la fecha del cambio
       más reciente anotado en el propio archivo. */
    const PLAY = leerA('play/index.html');
    const sello = (PLAY.match(/var VERSION_PLAY = '(\d{4}-\d{2}-\d{2})'/) || [])[1];
    assert.ok(sello, 'play/index.html perdió su sello de versión');
    /* Las fechas que el propio archivo declara en sus comentarios («9-sep-2026»). */
    const MESES = { ene: '01', feb: '02', mar: '03', abr: '04', may: '05', jun: '06',
                    jul: '07', ago: '08', sep: '09', oct: '10', nov: '11', dic: '12' };
    const fechas = [...PLAY.matchAll(/(\d{1,2})-(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)-(\d{4})/g)]
      .map(m => m[3] + '-' + MESES[m[2]] + '-' + String(m[1]).padStart(2, '0'));
    if (!fechas.length) return;
    const ultima = fechas.sort()[fechas.length - 1];
    assert.ok(sello >= ultima,
      'VERSION_PLAY dice ' + sello + ' pero el archivo declara cambios hasta el ' + ultima +
      '. Súbelo: es lo único con lo que Joan puede saber si el cliente está viendo una copia vieja.');
  });
});

describe('un solo enlace para nuevos y antiguos (8-sep-2026)', () => {
  const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const SOCIO = leer('app/socio.html'), PLAY = leer('play/index.html');

  test('la entrada de la app ofrece las dos puertas, y la del nuevo va directo al formulario', () => {
    const i = SOCIO.indexOf('function pintarEntrar(');
    assert.ok(i >= 0, 'socio.html ya no declara pintarEntrar');
    const cuerpo = SOCIO.slice(i, SOCIO.indexOf('\nfunction ', i + 1));
    /* 7-oct-2026 — una sola puerta: «Entrar» con la cuenta (nuevos y antiguos
       igual) y «Registrarme» para el que todavía no tiene cuenta. */
    assert.match(cuerpo, /<h3 class="tit">Entrar<\/h3>/, 'la puerta del que ya tiene cuenta');
    assert.match(cuerpo, /type="password"/, 'la puerta pide la contraseña');
    assert.match(cuerpo, /¿Todavía no te has registrado\?/, 'la puerta del que no tiene cuenta');
    assert.match(cuerpo, /href="\.\.\/play\/#registro">Registrarme/,
      '«Registrarme» tiene que caer en el formulario, no en la portada del producto a 6 meses');
  });

  test('play/ abre el formulario al ver #registro, y le dice al recién registrado cómo vuelve', () => {
    assert.match(PLAY, /location\.hash === '#registro'/,
      'el enlace que Joan reparte tiene que caer en el formulario');
    /* 9-sep-2026 — Y TIENE QUE VOLVER DONDE IBA, no al paso 1. La cámara del
       sistema hace que el teléfono recargue esta página, y arrancar siempre en
       pintarRegistro(0) dejaba a la persona dando vueltas: tecleaba, tocaba la
       foto de la cédula, el teléfono descartaba la pestaña por falta de memoria,
       y aparecía otra vez en el paso 1 con la contraseña perdida y sin la foto.
       Es el defecto que Joan describió como «el sistema los devuelve y no pueden
       continuar», y está reproducido en el navegador. */
    assert.match(PLAY, /pintarRegistro\(donde\)/,
      'el registro volvió a arrancar en un paso fijo: el que abra la cámara se pierde otra vez');
    assert.match(PLAY, /sessionStorage\.setItem\(LLAVE_CLAVE/,
      'la contraseña a medio escribir tiene que sobrevivir la recarga, o la persona vuelve a empezar');
    assert.ok(!/localStorage\.setItem\(LLAVE_CLAVE/.test(PLAY),
      'la contraseña NUNCA va a localStorage: ahí se queda en el teléfono hasta que alguien lo limpie');
    /* 22-sep-2026 — esto miraba dónde partía la línea de JavaScript
       («: ' + 'con él entras…»), así que un reacomodo del texto la rompía sin
       que el cliente viera nada distinto. Ahora mira la IDEA, que es lo que hay
       que garantizarle.
       7-oct-2026 — Y LA IDEA CAMBIÓ: Joan apagó los códigos de acceso. Antes
       se exigía «te mandamos tu código de acceso: con él entras por el mismo
       enlace de siempre»; hoy esa frase es la pantalla prometiendo algo que ya
       nadie le va a mandar. El aceptado vuelve como entró, con su celular y su
       contraseña, y lo que se le garantiza es POR DÓNDE se entera: el chat de
       la app. Se mira el aviso entero, no una palabra suelta. */
    const i = PLAY.indexOf('<b>Listo: aceptaste ');
    assert.ok(i >= 0, 'play/ ya no le dice al cliente que aceptó');
    const aviso = PLAY.slice(i, PLAY.indexOf("</div>'", i));
    assert.match(aviso, /Te avisamos <b>en el chat de la app<\/b> cuándo y por dónde recibes la plata/,
      'el que aceptó tiene que saber por dónde le avisan');
    assert.ok(!/c(o|ó)digo/i.test(aviso),
      'el aviso de aceptada volvió a prometer un código que Joan apagó el 7-oct');
    assert.ok(!/con él entras por el mismo enlace/.test(PLAY), 'volvió «con él entras», el código de acceso');
  });

  test('LA FRONTERA DE PLAY SIGUE EN PIE: play/ no enlaza de vuelta al quincenal', () => {
    /* Google Play prohíbe los créditos a menos de 60 días. Si play/ se vuelve a
       publicar, un enlace de ahí al quincenal es motivo de suspensión de por
       vida. Se vuelve por WhatsApp, con el código, nunca con un botón.
       7-oct-2026 — ya sin código (Joan los apagó): se vuelve con el celular y
       la contraseña. Si esta frontera sigue haciendo falta, con Play
       descartado el 18-ago, es una decisión de Joan que está pendiente
       (RECETA-UNA-PUERTA-PLAY.md); mientras no la tome, la prueba no se toca. */
    assert.ok(!/href=["'][^"']*socio\.html|location\.(href|assign|replace)[^;]*socio\.html/.test(PLAY),
      'play/ enlaza al quincenal: la frontera de Play se rompió');
  });
});

/* ==========================================================================
 * EL PRIMER CRÉDITO DEL CLIENTE NUEVO — 8-sep-2026, pedido de Joan
 *
 * «100.000 pesos con un 35% en costos a los 8 días.» La cuenta vive en el
 * motor (contrapropuestaNuevo) y en la base (contrapropuesta_de, en
 * base/20260908_primer_credito.sql), y las dos tienen que dar lo mismo: costo =
 * capital × porcentaje redondeado, fecha de pago = hoy + días.
 * ======================================================================== */
describe('el primer crédito del nuevo: la contrapropuesta (8-sep-2026)', () => {
  test('la política por defecto es la que pidió Joan', () => {
    assert.deepEqual({ capital: M.POLITICA_NUEVOS_DEF.capital, pct: M.POLITICA_NUEVOS_DEF.costo_pct, dias: M.POLITICA_NUEVOS_DEF.dias },
      { capital: 100000, pct: 35, dias: 8 });
    assert.match(M.POLITICA_NUEVOS_DEF.texto, /cliente nuevo/);
    assert.match(M.POLITICA_NUEVOS_DEF.texto, /premium/);
    assert.ok(!/\d\s?%/.test(M.POLITICA_NUEVOS_DEF.texto), 'el texto que lee el cliente no lleva porcentajes');
  });

  test('100.000 al 35% a 8 días: cuesta 35.000, devuelve 135.000, el 16 de septiembre', () => {
    const r = M.contrapropuestaNuevo(M.POLITICA_NUEVOS_DEF, '2026-09-08');
    assert.deepEqual({ capital: r.capital, costo: r.costo, total: r.total, fecha: r.fecha_pago, dias: r.dias, pct: r.costo_pct },
      { capital: 100000, costo: 35000, total: 135000, fecha: '2026-09-16', dias: 8, pct: 35 });
    /* Y es la cuenta del motor, no una copia: calcularCosto con el porcentaje. */
    assert.equal(r.costo, M.calcularCosto(100000, 0.35));
  });

  test('cruza el fin de mes y el año sin tropezar', () => {
    assert.equal(M.contrapropuestaNuevo({ capital: 100000, costo_pct: 35, dias: 8 }, '2026-09-28').fecha_pago, '2026-10-06');
    assert.equal(M.contrapropuestaNuevo({ capital: 100000, costo_pct: 35, dias: 8 }, '2026-12-28').fecha_pago, '2027-01-05');
  });

  test('las rejas: el techo del costo, los días, y nada en cero', () => {
    assert.equal(M.contrapropuestaNuevo({ capital: 200000, costo_pct: 50, dias: 15 }, '2026-09-08').costo, 100000, 'el techo, incluido');
    assert.throws(() => M.contrapropuestaNuevo({ capital: 100000, costo_pct: 51, dias: 8 }, '2026-09-08'), RangeError);
    assert.throws(() => M.contrapropuestaNuevo({ capital: 100000, costo_pct: 35, dias: 61 }, '2026-09-08'), RangeError);
    assert.throws(() => M.contrapropuestaNuevo({ capital: 0, costo_pct: 35, dias: 8 }, '2026-09-08'));
    assert.throws(() => M.contrapropuestaNuevo({ capital: 100000, costo_pct: 0, dias: 8 }, '2026-09-08'));
    assert.throws(() => M.contrapropuestaNuevo({ capital: 100000, costo_pct: 35, dias: 0 }, '2026-09-08'));
  });

  test('la migración arma la MISMA cuenta que el motor (la letra del SQL)', () => {
    const SQL = fs.readFileSync(path.join(__dirname, '..', 'base', '20260908_primer_credito.sql'), 'utf8');
    assert.match(SQL, /round\(p_capital \* p_pct \/ 100\.0\)::bigint/, 'el costo en SQL dejó de ser capital × porcentaje redondeado');
    assert.match(SQL, /current_date \+ p_dias/, 'la fecha de pago en SQL dejó de ser hoy + días');
    assert.match(SQL, /capital\s+bigint\s+not null default 100000/);
    assert.match(SQL, /costo_pct\s+integer\s+not null default 35/);
    assert.match(SQL, /dias\s+integer\s+not null default 8/);
    /* Aceptar no crea nada, y una propuesta cambiada vuelve a esperar aceptación. */
    assert.match(SQL, /set estado = 'aceptada'/);
    assert.match(SQL, /estado\s+= 'contrapropuesta',\s*aceptada_en = null/);
  });

  test('la app del nuevo pide de una, muestra la propuesta en pesos y ya no manda a WhatsApp', () => {
    const PLAY = fs.readFileSync(path.join(__dirname, '..', 'play', 'index.html'), 'utf8');
    const i = PLAY.indexOf('function pintarRegistrado()'), cuerpo = PLAY.slice(i, PLAY.indexOf('\nfunction ', i + 1));
    assert.match(cuerpo, /pedirPrimerCredito\(\)/, 'el recién registrado tiene que poder pedir de una');
    assert.ok(!/verificarPorWhatsApp/.test(cuerpo), 'la pantalla del registrado volvió a mandar a WhatsApp con un código');
    assert.ok(!/function verificarPorWhatsApp\(/.test(PLAY), 'verificarPorWhatsApp tenía que retirarse');
    /* 17-sep-2026 — se medía el renglón exacto y ahora son dos: la sesión del
       signup no solo se toma, TAMBIÉN se guarda en sessionStorage. Sin eso, una
       recarga entre «tu cuenta quedó abierta» y la propuesta devolvía a la
       persona al formulario de nueve pasos, vacío, con la cuenta ya creada. Lo
       que esta línea protege sigue siendo lo mismo: que el recién registrado
       pueda pedir. */
    assert.match(PLAY, /if \(res\.j && res\.j\.access_token\) \{ SESION = res\.j;/,
      'la sesión del signup no se toma: no podría pedir');
    assert.match(PLAY, /if \(res\.j && res\.j\.access_token\) \{ SESION = res\.j; guardarSesionEnCurso\(SESION\); \}/,
      'la sesión del signup no se guarda: una recarga ahí devuelve al formulario vacío');
    const j = PLAY.indexOf('function tarjetaContrapropuesta('), tarjeta = PLAY.slice(j, PLAY.indexOf('\nfunction ', j + 1));
    assert.match(tarjeta, /COP\(cp\.capital\)/); assert.match(tarjeta, /COP\(cp\.total\)/);
    /* 14-sep-2026 — LA PROPUESTA SE VE SEGMENTADA. Joan: «cuando yo envíe la
       contrapropuesta le aparezca segmentado la fecha y monto a pagar para
       mejorar la cobranza y dar claridad». La fecha ya no se pinta en la
       tarjeta: la pinta cuotasDePropuesta, que sabe hacer las dos formas —una
       lista de cuotas cuando las hay, y el pago único con su fecha cuando no. */
    assert.match(tarjeta, /cuotasDePropuesta\(cp\)/,
      'la propuesta dejó de mostrar cuándo se paga');
    const k = PLAY.indexOf('function cuotasDePropuesta(');
    const seg = PLAY.slice(k, PLAY.indexOf('\nfunction ', k + 1));
    assert.match(seg, /cuadroCuotas\(cp\.cuotas\)/,
      'una propuesta con cuotas ya no se pinta cuota por cuota');
    assert.match(seg, /fmtFecha\(cp\.fecha_pago\)/,
      'el pago único perdió su fecha');
    /* Y NO se inventan cuotas donde hay un pago único: partir un total en tres
       renglones con fechas fabricadas sería la pantalla afirmando un acuerdo que
       nadie hizo. */
    assert.match(seg, /Pago único/,
      'el pago único tiene que decirse pago único, no disfrazarse de cuotas');
    assert.ok(!/costo_pct|%/.test(tarjeta.replace(/\/\*[\s\S]*?\*\//g, '')), 'la propuesta le muestra un porcentaje al cliente');
    assert.match(tarjeta, /Aceptar todavía no te entrega la plata|Aceptar no te entrega la plata todavía/,
      'tiene que decir que aceptar no es recibir');
    /* 8-oct-2026 — el recién registrado ya no pide con solicitar_primer_credito
       (que no recibe nada y contesta con la propuesta automática del nuevo): pide
       con solicitar_a_la_medida —el monto y la fecha que escogió— y Joan propone.
       Acepta con aceptar_condiciones (lo que leyó viaja con la aceptación) y,
       si esa migración no está, con aceptar_contrapropuesta, que por eso sigue. */
    ['solicitar_a_la_medida', 'mi_solicitud', 'aceptar_condiciones', 'aceptar_contrapropuesta'].forEach(fn =>
      assert.ok(PLAY.indexOf("'" + fn + "'") >= 0, 'play/ no llama a ' + fn));
    assert.ok(PLAY.indexOf("rpcSesion('solicitar_primer_credito'") === -1,
      'play/ volvió a pedir la propuesta automática en vez de dejar pedir lo que se quiere');
  });
});
