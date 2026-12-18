/* ============================================================================
 * COBRANZAS: QUIÉN TE DEBE, AUNQUE HOY NO SE LE PUEDA ESCRIBIR — 5-dic-2026
 *
 *   node --test pruebas/cobranzas-quien-debe.test.js
 *
 * Joan, el sábado 5-dic a las 7 p. m., con la pestaña vacía: «quita la ley 2300
 * del crm para poder ver quien me debe».
 *
 * La ley NO se quitó: prohíbe ESCRIBIR fuera de horario, no MIRAR, y le aplica
 * a él en persona. Lo que se arregló es que desde el 2-dic (se quitó «🚫 Quién
 * no, y por qué») fuera de horario Cobranzas no mostraba a nadie en mora,
 * mientras el aviso le decía «Puedes mirar la lista». Estas pruebas cuidan las
 * dos mitades:
 *   · que de noche, el domingo o el festivo Joan VEA quién le debe, cuánto y
 *     desde cuándo, con su historia, anotar y pago;
 *   · que esa lista NO pueda mandar nada: sin casillas, sin «Enviar», sin CSV.
 * Y que el «hasta cuándo» salga de la misma regla que bloquea.
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');

/* El momento del pedido: sábado 5-dic-2026, 7:10 p. m. El sábado solo se cobra
   de 8 a. m. a 3 p. m.; el domingo, nunca; el lunes 7-dic, desde las 7 a. m. */
const SABADO_NOCHE = '2026-12-05T19:10:00';
/* Un viernes a media mañana: dentro del horario. */
const VIERNES = '2026-12-04T10:00:00';

function socio(id, n, nombre, gestiones) {
  return { id, numero: n, nombre, cedula: String(n), telefono: '300000000' + n,
           whatsappIgual: true, gestiones: gestiones || [] };
}
/* Créditos con capital y costo, NO con `monto`: con `monto` solo la deuda sale
   en $0 —medido—, y una prueba de «cuánto te deben» no mediría nada. */
function credito(id, socioId, capital, desembolso, corte, extra) {
  return Object.assign({ id, socioId, capital, costoPct: 20,
                         fechaDesembolso: desembolso, cicloActual: corte }, extra || {});
}
/* Ana: venció el 30-nov (5 días de mora el sábado). Luis: vence el 5-dic. */
function cartera(o) {
  const x = o || {};
  return {
    socios: [socio('S1', 1, 'Ana Mora', x.gestionesAna), socio('S2', 2, 'Luis Vence Hoy', x.gestionesLuis)],
    prestamos: [credito('P1', 'S1', 400000, '2026-11-14', '2026-11-30', x.extraAna),
                credito('P2', 'S2', 300000, '2026-11-20', '2026-12-05')],
    config: { pin: '1234', whatsapp: '3009999999' }
  };
}
function pintar(ahora, datos) {
  const P = abrirPanel({ ahora });
  P.cargarCartera(datos || cartera());
  P.ev('renderCobranzas()');
  return P;
}
const caja = P => String(P.elems['tblCobranzas'].innerHTML);
const titulo = P => String((P.elems['tituloCob'] || {}).textContent || '');
const etiqueta = P => String((P.elems['tagCob'] || {}).textContent || '');
const CASILLA = /type\s*=\s*["']?checkbox/i;

function tabla(h) {
  const t = /<table[^>]*>\s*<thead>([\s\S]*?)<\/thead>\s*<tbody>([\s\S]*?)<\/tbody>/.exec(h);
  assert.ok(t, 'la caja no pintó tabla');
  return {
    thead: t[1],
    th: (t[1].match(/<th\b/g) || []).length,
    filas: Array.from(t[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)).map(m => (m[1].match(/<td\b/g) || []).length)
  };
}

describe('el sábado 5-dic a las 7:10 p. m., el momento del pedido', () => {

  test('la tarjeta muestra quién te debe, cuánto y desde cuándo', () => {
    const P = pintar(SABADO_NOCHE);
    const h = caja(P);
    assert.match(h, /Ana Mora/, 'Ana no sale: de noche la pestaña sigue sin mostrar a nadie en mora');
    assert.match(h, /Luis Vence Hoy/, 'Luis no sale');
    assert.match(h, /Te deben <b>2<\/b> personas, <b>\$860\.000<\/b> en total/, 'no dice cuántos ni cuánto suman');
    assert.match(h, /<td class="num">\$500\.000<\/td>/, 'no dice cuánto debe Ana');
    assert.match(h, /<td class="num">\$360\.000<\/td>/, 'no dice cuánto debe Luis');
    /* Los días salen de diasMora, la cuenta de siempre del CRM, y se le preguntan
       a la página en vez de escribirlos a mano: diasMora depende de la zona
       horaria. En Bogotá, Ana lleva 5; en UTC, donde corre el CI, la misma cuenta
       da 6, y el «5» escrito a mano dejó a Vigilar en rojo con la v177. Lo que se
       prueba aquí es que la fila MUESTRE los días, no cuántos son. */
    const dias = P.ev("diasMora(DB.prestamos.find(function (p) { return p.id === 'P1'; }))");
    assert.ok(dias > 1, 'el escenario ya no prueba nada: Ana no está en mora (o lleva 1 día y la palabra sería «día»)');
    assert.ok(h.includes('<div class="muted" style="font-size:12px">' + dias + ' días de mora</div>'),
      'no dice desde cuándo está en mora');
    assert.doesNotMatch(h, /Nadie a quien escribirle/, 'dice que no hay nadie y sí hay');
    assert.equal(titulo(P), '💵 Quién te debe',
      'el título sigue diciendo «Quién puede recibir mensaje hoy» encima de gente que hoy no puede');
    assert.equal(etiqueta(P), 'Hoy no se les puede escribir');
  });

  test('y no puede mandar nada: ni casillas, ni «Enviar», ni CSV', () => {
    const P = pintar(SABADO_NOCHE);
    const h = caja(P);
    assert.doesNotMatch(h, CASILLA, 'una casilla aquí metería en el envío a quien la ley dejó fuera');
    assert.doesNotMatch(h, /enviarCobranzas|bajarCSVCobranzas|marcarTodoCob/, 'de noche hay botón de enviar o de bajar la base');
    assert.equal(P.ev('filasMarcadas().length'), 0, 'hay alguien marcado para el envío');
    assert.doesNotMatch(h, /Ya les escribí por fuera/, 'sin lote bajado no hay nada que anotar como enviado');
  });

  test('con su historia, anotar y pago en cada fila: eso no es escribirles', () => {
    const h = caja(pintar(SABADO_NOCHE));
    ['S1', 'S2'].forEach(id => {
      assert.ok(h.includes("verHistoriaCobro('" + id + "')"), 'falta «Su historia» de ' + id);
      assert.ok(h.includes("anotarCobro('" + id + "'"), 'falta «Anotar» de ' + id);
      assert.ok(h.includes("pagoDesdeCobro('" + id + "'"), 'falta «Pago» de ' + id);
    });
    assert.match(h, /eso no es escribirles\./);
  });

  test('el aviso dice hasta cuándo: el lun 7-dic a las 7:00 a. m.', () => {
    const h = caja(pintar(SABADO_NOCHE));
    assert.match(h, /Ahora no se puede cobrar: el sabado solo se puede de 8am a 3pm\./);
    assert.ok(h.includes('Puedes mirar la lista, pero el envío queda bloqueado hasta <b>el lun 7-dic a las 7:00 a. m.</b></div>'),
      'el aviso no dice hasta cuándo, o lo dice mal');
    assert.doesNotMatch(h, /a\. m\.<\/b>\./, 'el aviso termina en «a. m..»');
  });

  test('cada fila trae siete celdas, con los mismos títulos que la lista de envío', () => {
    /* crm-movil.css arma la ficha del teléfono por POSICIÓN de columna dentro de
       #tblCobranzas: una columna de más o de menos corre todos los rótulos. */
    const noche = tabla(caja(pintar(SABADO_NOCHE)));
    const dia = tabla(caja(pintar(VIERNES)));
    assert.equal(noche.th, 7);
    assert.equal(noche.filas.length, 2);
    noche.filas.forEach(n => assert.equal(n, 7, 'una fila no trae siete celdas'));
    assert.equal(noche.thead, dia.thead, 'los títulos de la tabla de noche no son los de la lista de envío');
  });

  test('los cuadros los siguen contando: cuántos son y cuánto deben', () => {
    const kpi = String(pintar(SABADO_NOCHE).elems['kpiCobranzas'].innerHTML);
    assert.match(kpi, /🔒 Hoy no se les puede<\/div><div class="nm">2<\/div>/);
    assert.match(kpi, /💵 Te deben<\/div><div class="nm">\$860\.000<\/div><div class="x">2 personas: /,
      'de noche el total decía $0: nadie puede recibir mensaje, pero deben lo mismo');
    assert.match(kpi, /📣 Se les puede escribir<\/div><div class="nm">0<\/div>/);
  });

  test('el del acuerdo sale con su pacto, no con un mensaje', () => {
    const P = pintar(SABADO_NOCHE, cartera({ extraAna: { acuerdo: { pactadaPara: '2026-12-10', monto: 450000 } } }));
    const h = caja(P);
    const fila = (h.split('<tr>').find(x => x.includes('Ana Mora')) || '');
    assert.ok(fila, 'Ana, con acuerdo, no sale');
    assert.match(fila, /tiene un acuerdo de pago vigente/, 'no dice que tiene acuerdo');
    assert.match(fila, /\$450\.000/, 'no dice lo que pactó');
    assert.doesNotMatch(fila, /class="chip"/, 'le pone el mensaje de cobro a quien tiene un pacto');
    /* La fecha del pacto vive en `pactadaPara`: hasta el 5-dic la fila leía
       `a.fecha`, que no existe, y nunca decía cuándo paga. */
    const fecha = P.ev("fmtFecha('2026-12-10')");
    assert.ok(fila.includes('paga $450.000 el ' + fecha + '. Escribirle de mora rompe el pacto.'),
      'no dice cuándo paga ni cuánto');
    assert.ok(fila.includes('<td style="white-space:nowrap">' + fecha + '</td>'), '«Vence» no trae la fecha del pacto');
    assert.doesNotMatch(fila, /hay un pacto: escribirle de mora lo rompe/);
  });
});

describe('hasta cuándo — la misma regla que bloquea, con domingos y festivos', () => {
  const CASOS = [
    ['sábado 7:10 p. m.', SABADO_NOCHE, 'el lun 7-dic a las 7:00 a. m.'],
    ['domingo al mediodía', '2026-12-06T12:00:00', 'el lun 7-dic a las 7:00 a. m.'],
    ['lunes 7-dic, 7:30 p. m.: el martes 8 es festivo', '2026-12-07T19:30:00', 'el mié 9-dic a las 7:00 a. m.'],
    ['martes 8-dic, festivo, al mediodía', '2026-12-08T12:00:00', 'el mié 9-dic a las 7:00 a. m.'],
    ['sábado 6:30 a. m.: abre el mismo día', '2026-12-12T06:30:00', 'hoy a las 8:00 a. m.'],
    ['viernes 7 p. m.: el sábado abre a las 8', '2026-12-11T19:00:00', 'el sáb 12-dic a las 8:00 a. m.'],
    ['jueves 24-dic, 8 p. m.: Navidad es festivo', '2026-12-24T20:00:00', 'el sáb 26-dic a las 8:00 a. m.']
  ];
  CASOS.forEach(([nombre, ahora, espera]) => {
    test(nombre + ' → ' + espera, () => {
      const P = abrirPanel({ ahora });
      P.cargarCartera(cartera());
      assert.equal(P.ev('horarioLegalHoy().ok'), false, 'el escenario ya no prueba nada: a esa hora sí se puede cobrar');
      assert.equal(P.ev('cuandoSePuedeEscribir(new Date()).texto'), espera);
      /* Es la PRIMERA hora en que se puede: una hora antes, no. */
      assert.equal(P.ev('horarioLegalHoy(cuandoSePuedeEscribir(new Date()).fecha).ok'), true);
      assert.equal(P.ev('horarioLegalHoy(new Date(cuandoSePuedeEscribir(new Date()).fecha.getTime() - 3600000)).ok'), false);
    });
  });
});

describe('dentro del horario', () => {

  test('si alguien puede recibir mensaje, los que no salen debajo, en la misma lista (17-dic)', () => {
    /* A Ana le escribieron ayer (la reja de la semana); a Luis se le puede.
       Del 2 al 16-dic Ana no salía: la tarjeta era solo la lista de envío. Las
       pruebas de esa lista entera están en cobranzas-todos-los-que-deben.test.js. */
    const P = pintar(VIERNES, cartera({
      gestionesAna: [{ fecha: '2026-12-03', hora: '2026-12-03T15:00:00Z', canal: 'sms', tipo: 'cobro' }] }));
    const h = caja(P);
    assert.match(h, /data-socio="S2"/, 'el escenario ya no prueba nada: Luis no salió en la lista de envío');
    assert.match(h, /Ana Mora/, 'Ana debe y no sale: es lo que Joan reportó el 17-dic');
    assert.doesNotMatch(h, /data-socio="S1"/, 'Ana tiene casilla, y esta semana ya se le escribió');
    assert.equal((h.match(/<table/g) || []).length, 1, 'volvió la tabla aparte de «Quién no, y por qué»: Joan la quitó el 2-dic');
    /* El viernes Ana lleva un día menos de mora que el sábado de arriba: la cifra se le
       pregunta a la página. */
    const total = P.ev('COP(DB.prestamos.reduce(function (n, p) { return n + vencidoHoy(p); }, 0))');
    assert.ok(h.includes('Te deben <b>2</b> personas, <b>' + total + '</b> en total.'), 'no dice cuántos deben ni cuánto suman');
    assert.doesNotMatch(h, /Ahora no se puede cobrar/);
    assert.equal(titulo(P), '💵 Quién te debe');
    assert.equal(etiqueta(P), 'Hoy se le puede escribir a 1 de 2');
  });

  test('si a todos ya se les escribió esta semana, muestra quién debe y cuándo se libera', () => {
    const ayer = [{ fecha: '2026-12-03', hora: '2026-12-03T15:00:00Z', canal: 'sms', tipo: 'cobro' }];
    const P = pintar(VIERNES, cartera({ gestionesAna: ayer, gestionesLuis: ayer }));
    const h = caja(P);
    assert.match(h, /Ana Mora/);
    assert.match(h, /Luis Vence Hoy/);
    /* 17-dic-2026 — con fecha: se les escribió el jueves 3, y el día siete es el jueves 10. */
    assert.match(h, /Ayer, por mensaje de texto\. Se le puede volver a escribir el jue 10-dic a las 7:00 a\. m\./,
      'no dice cuándo se le puede volver a escribir');
    assert.doesNotMatch(h, /día\(s\)/, 'quedó la cuenta en días, sin fecha');
    assert.doesNotMatch(h, CASILLA);
    assert.doesNotMatch(h, /Ahora no se puede cobrar/, 'dice que es la hora, y no es la hora');
    assert.equal(titulo(P), '💵 Quién te debe');
  });
});

describe('si nadie debe', () => {
  test('dice que nadie tiene nada vencido ni por vencer, y no manda a buscar abajo', () => {
    const datos = cartera();
    datos.prestamos = [];
    const P = pintar(SABADO_NOCHE, datos);
    const h = caja(P);
    assert.match(h, /Nadie tiene un crédito vencido, ni que venza hoy o en dos días\./);
    assert.doesNotMatch(h, /Mira abajo/, 'manda a buscar abajo «Quién no, y por qué», que no está desde el 2-dic');
    assert.equal(titulo(P), '💵 Quién te debe');
    assert.equal(etiqueta(P), 'Nadie por cobrar hoy');
  });
});

describe('lo que el código promete', () => {
  test('la tabla vive dentro del tramo que vigila el centinela de las casillas', () => {
    /* cobranza-envio.test.js revisa que de pintarNoLesToca a marcarCob no haya
       una sola casilla. Si tablaQuienDebe se muda fuera de ese tramo, nadie
       vigila que siga sin casillas. */
    const crm = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
    const a = crm.indexOf('function pintarNoLesToca'), b = crm.indexOf('function tablaQuienDebe'),
          c = crm.indexOf('function marcarCob');
    assert.ok(a > -1 && b > a && c > b, 'tablaQuienDebe quedó fuera del tramo que vigila el centinela');
  });
});
