/* ============================================================================
 * COBRANZAS: QUIÉN TE DEBE, A CUALQUIER HORA — 5-dic-2026, y sin la Ley 2300 desde el 18
 *
 *   node --test pruebas/cobranzas-quien-debe.test.js
 *
 * Joan, el sábado 5-dic a las 7 p. m., con la pestaña vacía: «quita la ley 2300
 * del crm para poder ver quien me debe».
 *
 * Ese día la ley NO se quitó. Se arregló que de noche, el domingo o el festivo
 * la lista se viera, pero sin poder mandar nada: sin casillas, sin «Enviar», sin
 * CSV, y con el aviso «Ahora no se puede cobrar… el envío queda bloqueado hasta
 * el lun 7-dic a las 7:00 a. m.».
 *
 * El viernes 18-dic Joan pidió que el CRM no lo frenara: que le muestre todo y
 * él decida. Desde ese día su CRM no mira la hora ni cuenta contactos para
 * dejarlo escribir. Estas pruebas vuelven al mismo sábado a las 7:10 p. m.
 * y cuidan:
 *   · que Joan VEA quién le debe, cuánto y desde cuándo (lo del 5-dic);
 *   · que a esa hora —y el domingo, y el festivo— pueda marcar y mandar:
 *     casillas, «Enviar texto», «Enviar voz» y CSV;
 *   · que la pantalla no diga «hasta cuándo»: ya no hay hasta cuándo.
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');

/* El momento del primer pedido: sábado 5-dic-2026, 7:10 p. m. */
const SABADO_NOCHE = '2026-12-05T19:10:00';
/* Un viernes a media mañana. */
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
const marcadas = P => P.ev('filasMarcadas().map(function (f) { return f.socio_id; }).sort().join(",")');
const CASILLA = /type\s*=\s*["']?checkbox/i;
const casillaDe = (h, id) => (new RegExp('<input type="checkbox" data-socio="' + id + '" (checked)?').exec(h) || null);

function tabla(h) {
  const t = /<table[^>]*>\s*<thead>([\s\S]*?)<\/thead>\s*<tbody>([\s\S]*?)<\/tbody>/.exec(h);
  assert.ok(t, 'la caja no pintó tabla');
  return {
    thead: t[1],
    th: (t[1].match(/<th\b/g) || []).length,
    filas: Array.from(t[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)).map(m => (m[1].match(/<td\b/g) || []).length)
  };
}

describe('el sábado 5-dic a las 7:10 p. m., el momento del primer pedido', () => {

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
    assert.equal(titulo(P), '💵 Quién te debe');
    assert.equal(etiqueta(P), 'Vencido, o que vence hoy o en dos días');
  });

  test('y SÍ puede mandar: casillas marcadas, «Enviar texto», «Enviar voz» y CSV', () => {
    /* Hasta el 18-dic esta prueba decía lo contrario («ni casillas, ni Enviar, ni CSV»):
       era el horario de cobranza, que el CRM ya no mira. */
    const P = pintar(SABADO_NOCHE);
    const h = caja(P);
    for (const id of ['S1', 'S2']) {
      const c = casillaDe(h, id);
      assert.ok(c, 'de noche ' + id + ' se quedó sin casilla');
      assert.equal(c[1], 'checked', 'de noche la casilla de ' + id + ' no nace marcada');
    }
    const sms = /<button[^>]*id="btnEnvSMS"[^>]*>✉️ Enviar texto<\/button>/.exec(h);
    const voz = /<button[^>]*id="btnEnvVoz"[^>]*>📞 Enviar voz<\/button>/.exec(h);
    assert.ok(sms && voz, 'de noche no salen los botones de enviar');
    assert.doesNotMatch(sms[0] + voz[0], /disabled/, 'de noche un botón de enviar nace apagado');
    assert.match(h, /bajarCSVCobranzas\(\)/, 'de noche no se puede bajar la base');
    assert.match(h, /marcarTodoCob\(true\)/);
    assert.equal(marcadas(P), 'S1,S2', 'de noche no quedan los dos marcados para el envío');
    assert.match(P.ev('window.CobranzaEnvio.aCSV(filasMarcadas())'), /3000000001[\s\S]*3000000002|3000000002[\s\S]*3000000001/);
    assert.doesNotMatch(h, /Ya les escribí por fuera/, 'sin lote bajado no hay nada que anotar como enviado');
  });

  test('con su «✉️ SMS», su historia, anotar y pago en cada fila', () => {
    const h = caja(pintar(SABADO_NOCHE));
    [['S1', 'P1'], ['S2', 'P2']].forEach(([id, p]) => {
      assert.ok(h.includes('<button class="btn btn-azul btn-sm" onclick="abrirSMS(\'' + id + '\',\'' + p + '\')" ' +
        'title="Mandarle un mensaje de texto">✉️ SMS</button>'), 'de noche el «✉️ SMS» de ' + id + ' no sale encendido');
      assert.ok(h.includes("verHistoriaCobro('" + id + "')"), 'falta «Su historia» de ' + id);
      assert.ok(h.includes("anotarCobro('" + id + "'"), 'falta «Anotar» de ' + id);
      assert.ok(h.includes("pagoDesdeCobro('" + id + "'"), 'falta «Pago» de ' + id);
    });
  });

  test('no hay aviso de horario, ni candado, ni «hasta cuándo»', () => {
    const P = pintar(SABADO_NOCHE);
    const todo = caja(P) + String(P.elems['kpiCobranzas'].innerHTML) + String(P.elems['estrategiaCob'].innerHTML);
    assert.doesNotMatch(todo, /Ahora no se puede|bloqueado|solo se puede de|hasta <b>|eso no es escribirles/,
      'volvió el aviso de «Ahora no se puede cobrar»');
    assert.doesNotMatch(todo, /🔒|Ley 2300|la ley|fuera del horario|festivo/i);
  });

  test('cada fila trae siete celdas, y la tabla de noche es la misma que la de día', () => {
    /* crm-movil.css arma la ficha del teléfono por POSICIÓN de columna dentro de
       #tblCobranzas: una columna de más o de menos corre todos los rótulos. */
    const noche = tabla(caja(pintar(SABADO_NOCHE)));
    const dia = tabla(caja(pintar(VIERNES)));
    assert.equal(noche.th, 7);
    assert.equal(noche.filas.length, 2);
    noche.filas.forEach(n => assert.equal(n, 7, 'una fila no trae siete celdas'));
    assert.equal(noche.thead, dia.thead, 'los títulos de la tabla de noche no son los de día');
    assert.deepEqual(noche.filas, dia.filas);
  });

  test('los cuadros cuentan lo mismo de noche: cuántos son, cuánto deben y que todos tienen casilla', () => {
    const kpi = String(pintar(SABADO_NOCHE).elems['kpiCobranzas'].innerHTML);
    assert.match(kpi, /💵 Te deben<\/div><div class="nm">\$860\.000<\/div><div class="x">2 personas: /,
      'de noche el total decía $0');
    assert.match(kpi, /📣 Con casilla<\/div><div class="nm">2<\/div><div class="x">entran al envío en tanda · suman \$860\.000<\/div>/);
    assert.match(kpi, /🕘 Ya contactados hoy<\/div><div class="nm">0<\/div>/);
    assert.doesNotMatch(kpi, /🔒|Hoy no se les puede|Se les puede escribir/);
  });

  test('el del acuerdo sale con su pacto, no con un mensaje de mora, y sin casilla', () => {
    const P = pintar(SABADO_NOCHE, cartera({ extraAna: { acuerdo: { pactadaPara: '2026-12-10', monto: 450000 } } }));
    const h = caja(P);
    const fila = (h.split('<tr>').find(x => x.includes('Ana Mora')) || '');
    assert.ok(fila, 'Ana, con acuerdo, no sale');
    assert.ok(fila.startsWith('<td title="Sin casilla: tiene un acuerdo de pago vigente">🤝</td>'), fila.slice(0, 120));
    assert.match(fila, /tiene un acuerdo de pago vigente/, 'no dice que tiene acuerdo');
    assert.match(fila, /\$450\.000/, 'no dice lo que pactó');
    assert.doesNotMatch(fila, /class="chip"/, 'le pone el mensaje de cobro a quien tiene un pacto');
    assert.doesNotMatch(fila, CASILLA, 'una casilla la metería en el envío en tanda, que habla de mora');
    /* La fecha del pacto vive en `pactadaPara`: hasta el 5-dic la fila leía
       `a.fecha`, que no existe, y nunca decía cuándo paga. */
    const fecha = P.ev("fmtFecha('2026-12-10')");
    assert.ok(fila.includes('Paga $450.000 el ' + fecha + '. No entra al envío en tanda, que habla de mora.'),
      'no dice cuándo paga ni cuánto');
    assert.ok(fila.includes('<td style="white-space:nowrap">' + fecha + '</td>'), '«Vence» no trae la fecha del pacto');
    assert.doesNotMatch(fila, /hay un pacto: escribirle de mora lo rompe|🔒/);
    /* Y Luis, que no tiene acuerdo, sigue con su casilla. */
    assert.ok(casillaDe(h, 'S2'));
    assert.equal(marcadas(P), 'S2');
  });
});

describe('ya no hay «hasta cuándo»: a cualquier hora y cualquier día se puede marcar y mandar', () => {
  /* Los mismos siete momentos en los que el aviso decía «el envío queda bloqueado hasta…». */
  const CASOS = [
    ['sábado 7:10 p. m.', SABADO_NOCHE],
    ['domingo al mediodía', '2026-12-06T12:00:00'],
    ['lunes 7-dic, 7:30 p. m.', '2026-12-07T19:30:00'],
    ['martes 8-dic, festivo, al mediodía', '2026-12-08T12:00:00'],
    ['sábado 6:30 a. m.', '2026-12-12T06:30:00'],
    ['viernes 7 p. m.', '2026-12-11T19:00:00'],
    ['jueves 24-dic, 8 p. m.', '2026-12-24T20:00:00'],
    ['Navidad, 9 a. m.', '2026-12-25T09:00:00'],
    ['1 de enero, 2 a. m.', '2027-01-01T02:00:00']
  ];
  CASOS.forEach(([nombre, ahora]) => {
    test(nombre, () => {
      const P = pintar(ahora);
      const h = caja(P);
      assert.ok(casillaDe(h, 'S1') && casillaDe(h, 'S2'), 'a esta hora alguien se quedó sin casilla');
      assert.equal(marcadas(P), 'S1,S2');
      assert.match(h, /id="btnEnvSMS" onclick="enviarCobranzas\('sms'\)"/);
      assert.match(h, /id="btnEnvVoz" onclick="enviarCobranzas\('voz'\)"/);
      assert.doesNotMatch(h, /disabled|Ahora no se puede|bloqueado|🔒/);
    });
  });

  test('las funciones del horario ya no existen en el CRM de Joan', () => {
    const P = pintar(SABADO_NOCHE);
    for (const n of ['horarioLegalHoy', 'cuandoSePuedeEscribir', 'horarioPermitido', 'renderHorario'])
      assert.equal(P.ev('typeof ' + n), 'undefined', 'volvió «' + n + '»');
  });
});

describe('con contactos de otros días', () => {

  test('a quien se le escribió ayer también le sale su casilla, en la misma lista', () => {
    /* Del 2 al 16-dic Ana no salía; del 17 al 18, con candado. */
    const P = pintar(VIERNES, cartera({
      gestionesAna: [{ fecha: '2026-12-03', hora: '2026-12-03T15:00:00Z', canal: 'sms', tipo: 'cobro' }] }));
    const h = caja(P);
    assert.match(h, /data-socio="S2"/, 'el escenario ya no prueba nada: Luis no salió en la lista de envío');
    assert.match(h, /Ana Mora/, 'Ana debe y no sale: es lo que Joan reportó el 17-dic');
    assert.equal((casillaDe(h, 'S1') || [])[1], 'checked', 'Ana se quedó sin casilla (o sin marca) por haberle escrito ayer');
    assert.equal((h.match(/<table/g) || []).length, 1, 'volvió la tabla aparte de «Quién no, y por qué»: Joan la quitó el 2-dic');
    /* El viernes Ana lleva un día menos de mora que el sábado de arriba: la cifra se le
       pregunta a la página. */
    const total = P.ev('COP(DB.prestamos.reduce(function (n, p) { return n + vencidoHoy(p); }, 0))');
    assert.ok(h.includes('Te deben <b>2</b> personas, <b>' + total + '</b> en total.'), 'no dice cuántos deben ni cuánto suman');
    assert.equal(titulo(P), '💵 Quién te debe');
    assert.equal(etiqueta(P), 'Vencido, o que vence hoy o en dos días');
  });

  test('si a todos se les escribió ayer, todos con casilla marcada y sin fecha de «liberación»', () => {
    const ayer = [{ fecha: '2026-12-03', hora: '2026-12-03T15:00:00Z', canal: 'sms', tipo: 'cobro' }];
    const P = pintar(VIERNES, cartera({ gestionesAna: ayer, gestionesLuis: ayer }));
    const h = caja(P);
    assert.equal(marcadas(P), 'S1,S2');
    assert.doesNotMatch(h, /Se le puede volver a escribir|día\(s\)|Ahora no se puede|ya lo contactaste esta semana|🔒/);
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
    assert.doesNotMatch(h, /enviarCobranzas|bajarCSVCobranzas/, 'ofrece un envío sin nadie a quien mandárselo');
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
