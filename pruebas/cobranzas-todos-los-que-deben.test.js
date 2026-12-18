/* ============================================================================
 * COBRANZAS: UNA SOLA LISTA CON TODOS LOS QUE DEBEN — 17 de diciembre de 2026
 *
 *   node --test pruebas/cobranzas-todos-los-que-deben.test.js
 *
 * Joan, el jueves 17-dic: «algo se rompió porque no me aparecen clientes que me
 * deben plata […] quiero tener una visual de todos». Nombró a uno; aquí se llama
 * Dario y es inventado, como todos los de estas pruebas.
 *
 * No se había roto nada: era la pantalla como quedó el 2-dic, cuando se quitó la
 * tarjeta «🚫 Quién no, y por qué». Desde ese día, a quien ya se le había escrito
 * esta semana (o tenía un acuerdo, o pidió SALIR, o no tenía celular) no se le
 * pintaba en ninguna parte mientras hubiera UNA persona a quien sí se le pudiera
 * escribir. Con el «✉️ SMS» de cada fila (v179, 15-dic) se notó en el acto: se
 * le escribe a uno, y ese uno desaparece siete días con todo y deuda.
 *
 * Estas pruebas cuidan las dos mitades:
 *   · que TODO el que debe se vea: con casilla quien hoy puede recibir mensaje,
 *     con candado y su motivo quien no, en UNA tabla;
 *   · que el candado no sea un adorno: quien lo lleva no entra al envío por
 *     ningún camino (la Ley 2300 no tiene casilla de «yo autorizo»).
 *
 * Las cifras se le preguntan a la página en vez de escribirse a mano: los días
 * de mora dependen de la zona horaria del computador que corre la prueba.
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const E = require('../app/cobranza-envio.js');

/* El momento del pedido: jueves 17-dic-2026 a media mañana, dentro del horario. */
const JUEVES = '2026-12-17T10:00:00';
const AYER = [{ fecha: '2026-12-16', hora: '2026-12-16T15:00:00', canal: 'sms', tipo: 'cobro' }];
const CASILLA = /type\s*=\s*["']?checkbox/i;

function socio(id, n, nombre, extra) {
  return Object.assign({ id, numero: n, nombre, cedula: String(n), telefono: '300000000' + n,
                         whatsappIgual: true, gestiones: [] }, extra || {});
}
/* Con capital y costo, no con `monto`: con `monto` solo la deuda sale en $0. */
function credito(id, socioId, capital, desembolso, corte, extra) {
  return Object.assign({ id, socioId, capital, costoPct: 20,
                         fechaDesembolso: desembolso, cicloActual: corte }, extra || {});
}
/* Dario: en mora desde el 30-nov, y ayer se le mandó un SMS. Luis: en mora desde el
   10-dic, sin escribirle. Marta: al día, vence el 30-dic. */
function cartera(o) {
  const x = o || {};
  return {
    socios: [socio('S1', 1, 'Dario Prueba', Object.assign({ gestiones: x.sinEscribirle ? [] : AYER }, x.dario)),
             socio('S2', 2, 'Luis Mora', x.luis), socio('S3', 3, 'Marta Al Dia')].concat(x.masSocios || []),
    prestamos: [credito('P1', 'S1', 400000, '2026-11-14', '2026-11-30', x.creditoDario),
                credito('P2', 'S2', 300000, '2026-11-20', '2026-12-10'),
                credito('P3', 'S3', 200000, '2026-12-10', '2026-12-30')].concat(x.masCreditos || []),
    config: { pin: '1234', whatsapp: '3009999999' }
  };
}
function pintar(datos, ahora) {
  const P = abrirPanel({ ahora: ahora || JUEVES });
  P.cargarCartera(datos || cartera());
  P.ev('renderCobranzas()');
  return P;
}
const caja = P => String(P.elems['tblCobranzas'].innerHTML);
const cuadros = P => String(P.elems['kpiCobranzas'].innerHTML);
const titulo = P => String((P.elems['tituloCob'] || {}).textContent || '');
const etiqueta = P => String((P.elems['tagCob'] || {}).textContent || '');
const visible = h => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
/* Las filas del cuerpo de la tabla, en orden: [{ html, celdas, casilla, candado, nombre }]. */
function filas(h) {
  const t = /<tbody>([\s\S]*?)<\/tbody>/.exec(h);
  if (!t) return [];
  return Array.from(t[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)).map(m => ({
    html: m[1],
    celdas: (m[1].match(/<td\b/g) || []).length,
    casilla: (/data-socio="([^"]+)"/.exec(m[1]) || [])[1] || '',
    candado: m[1].startsWith('<td title="Hoy no se le puede escribir">🔒</td>'),
    nombre: (/<td><b>([^<]*)<\/b>/.exec(m[1]) || [])[1] || ''
  }));
}
/* Lo que la página dice que debe hoy cada crédito, ya con su formato de pesos. */
const debe = (P, ...ids) => P.ev('COP(' + ids.map(id =>
  "vencidoHoy(DB.prestamos.find(function (p) { return p.id === '" + id + "'; }))").join(' + ') + ')');

describe('jueves 17-dic a las 10 a. m.: a Dario se le escribió ayer y a Luis no', () => {

  test('Dario sigue en la lista: debajo de Luis, con candado, cuánto debe y por qué hoy no', () => {
    const P = pintar();
    const f = filas(caja(P));
    assert.deepEqual(f.map(x => x.nombre), ['Luis Mora', 'Dario Prueba'],
      'Dario debe y no sale en Cobranzas: es lo que Joan reportó');
    assert.equal(f[0].casilla, 'S2', 'el escenario ya no prueba nada: a Luis sí se le puede escribir');
    const dario = f[1];
    assert.equal(dario.candado, true, 'la fila de Dario no empieza con el candado');
    assert.ok(dario.html.includes('<td class="num">' + debe(P, 'P1') + '</td>'), 'no dice cuánto debe Dario');
    assert.match(dario.html, /3000000001/, 'no trae su celular');
    assert.match(dario.html, /ya lo contactaste esta semana \(Ley 2300\)/, 'no dice por qué hoy no se le puede escribir');
    assert.ok(dario.html.includes('<div class="muted" style="font-size:12px">Ayer, por mensaje de texto. ' +
      'Se le puede volver a escribir el mié 23-dic a las 7:00 a. m.</div>'), 'no dice desde cuándo se le puede volver a escribir');
    const dias = P.ev("diasMora(DB.prestamos.find(function (p) { return p.id === 'P1'; }))");
    assert.ok(dias > 1, 'el escenario ya no prueba nada: Dario no está en mora');
    assert.ok(dario.html.includes(dias + ' días de mora'), 'no dice desde cuándo está en mora');
  });

  test('a Dario se le puede mirar la historia, anotar y registrar un pago: eso no es escribirle', () => {
    const dario = filas(caja(pintar()))[1].html;
    assert.ok(dario.includes("verHistoriaCobro('S1')"), 'falta «Su historia»');
    assert.ok(dario.includes("anotarCobro('S1','P1',1)"), 'falta «Anotar»');
    assert.ok(dario.includes("pagoDesdeCobro('S1','P1',1)"), 'falta «Pago»');
    assert.match(dario, /title="Ahora no se puede: ya lo contactaste esta semana[^"]*">🔒 SMS<\/button>/,
      'su botón de SMS no sale con candado');
  });

  test('es UNA tabla, con siete celdas por fila y los títulos de siempre', () => {
    /* crm-movil.css arma la ficha del teléfono por POSICIÓN de columna dentro de
       #tblCobranzas: una celda de más o de menos corre todos los rótulos. Y una
       segunda tabla sería la tarjeta aparte que Joan quitó el 2-dic. */
    const h = caja(pintar());
    assert.equal((h.match(/<table/g) || []).length, 1, 'hay dos tablas: volvió «Quién no, y por qué»');
    const th = /<thead>([\s\S]*?)<\/thead>/.exec(h)[1];
    assert.equal(visible(th), 'Cliente Debe Créditos Vence Mensaje Gestión');
    assert.equal((th.match(/<th\b/g) || []).length, 7);
    filas(h).forEach(x => assert.equal(x.celdas, 7, 'la fila de ' + x.nombre + ' no trae siete celdas'));
  });

  test('los de la casilla van primero y los del candado después, sin mezclarse', () => {
    const P = pintar(cartera({
      masSocios: [socio('S4', 4, 'Rosa Vence Hoy'), socio('S5', 5, 'Tito Escrito Ayer', { gestiones: AYER })],
      masCreditos: [credito('P4', 'S4', 250000, '2026-12-02', '2026-12-17'),
                    credito('P5', 'S5', 150000, '2026-11-25', '2026-12-12')] }));
    const f = filas(caja(P));
    assert.equal(f.length, 4);
    const primerCandado = f.findIndex(x => x.candado);
    assert.equal(primerCandado, 2, 'los candados no empiezan donde terminan las casillas');
    f.forEach((x, i) => {
      assert.equal(x.candado, i >= primerCandado, 'candados y casillas quedaron mezclados');
      assert.equal(!!x.casilla, i < primerCandado, x.nombre + ': o tiene casilla y candado, o ninguno');
    });
    assert.deepEqual(f.filter(x => x.candado).map(x => x.nombre).sort(), ['Dario Prueba', 'Tito Escrito Ayer']);
  });
});

describe('el candado no es un adorno: Dario no entra al envío por ningún camino', () => {

  test('su fila no tiene casilla, ni la lista de envío lo trae', () => {
    const P = pintar();
    assert.doesNotMatch(filas(caja(P))[1].html, CASILLA, 'la fila de Dario tiene una casilla');
    assert.doesNotMatch(caja(P), /data-socio="S1"/);
    assert.equal(P.ev('_cob.filas.map(function (f) { return f.socio_id; }).join(",")'), 'S2',
      'Dario entró a la lista de envío: esta semana ya se le escribió');
  });

  test('«Marcar todos» y «solo los primeros N» marcan a los de la casilla, no a él', () => {
    const P = pintar();
    P.ev('marcarTodoCob(true)');
    assert.equal(P.ev('filasMarcadas().map(function (f) { return f.socio_id; }).join(",")'), 'S2');
    assert.equal(P.ev('!!_cob.marcados.S1'), false, 'Dario quedó marcado para el envío');
    P.ev('soloLosPrimeros(5)');
    assert.equal(P.ev('filasMarcadas().map(function (f) { return f.socio_id; }).join(",")'), 'S2');
  });

  test('el archivo que se baja para la plataforma tampoco lo trae', () => {
    const P = pintar();
    const csv = P.ev('window.CobranzaEnvio.aCSV(filasMarcadas())');
    assert.match(csv, /3000000002/, 'el escenario ya no prueba nada: Luis no va en el archivo');
    assert.doesNotMatch(csv, /3000000001|Dario/, 'Dario va en el archivo: le llegaría un segundo mensaje esta semana');
  });

  test('las filas del candado viven en el tramo que vigila el centinela de las casillas', () => {
    /* cobranza-envio.test.js revisa que de pintarNoLesToca a marcarCob no haya una
       sola casilla. Si filasConCandado se muda fuera de ese tramo, nadie vigila
       que siga sin casillas; y si renderCobranzas arma esas filas por su cuenta,
       tampoco. */
    const crm = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
    const a = crm.indexOf('function pintarNoLesToca'), b = crm.indexOf('function filasConCandado'),
          c = crm.indexOf('function marcarCob'), r = crm.indexOf('function renderCobranzas');
    assert.ok(a > -1 && b > a && c > b, 'filasConCandado quedó fuera del tramo que vigila el centinela');
    const render = crm.slice(r, a);
    assert.ok(render.includes('filasConCandado(fuera)'), 'renderCobranzas ya no pinta a los del candado');
    assert.doesNotMatch(render, /Hoy no se le puede escribir">🔒/,
      'renderCobranzas arma filas de candado por su cuenta, fuera del tramo vigilado');
    assert.doesNotMatch(crm.slice(b, crm.indexOf('\n}\n', b)), CASILLA, 'filasConCandado escribe una casilla');
  });
});

describe('los cuadros y los rótulos cuentan a todos, no solo a los que hoy reciben mensaje', () => {

  test('«💵 Te deben» suma a Dario y a Luis, y no baja cuando se le escribe a uno', () => {
    const P = pintar();
    const total = debe(P, 'P1', 'P2');
    assert.ok(cuadros(P).includes('<div class="et">💵 Te deben</div><div class="nm">' + total +
      '</div><div class="x">2 personas: vencido, hoy o en 2 días</div>'), cuadros(P));
    /* Antes de escribirle a Dario el cuadro decía lo mismo: escribirle no es cobrarle. */
    const antes = pintar(cartera({ sinEscribirle: true }));
    assert.ok(cuadros(antes).includes('<div class="et">💵 Te deben</div><div class="nm">' + total + '</div>'),
      'el total cambia al escribirle a alguien, como si hubiera pagado');
  });

  test('«Se les puede escribir» y «Hoy no se les puede» suman las filas de la lista', () => {
    const P = pintar();
    const k = cuadros(P);
    assert.ok(k.includes('<div class="et">📣 Se les puede escribir</div><div class="nm">1</div><div class="x">hoy · suman ' +
      debe(P, 'P2') + '</div>'), k);
    assert.match(k, /<div class="et">🔒 Hoy no se les puede<\/div><div class="nm">1<\/div><div class="x">salen en la lista, con el porqué<\/div>/);
    assert.doesNotMatch(k, /Fuera hoy|Lo que suman|todos sus créditos vencidos/, 'quedó un rótulo de antes');
    const f = filas(caja(P));
    assert.equal(f.filter(x => x.casilla).length, 1);
    assert.equal(f.filter(x => x.candado).length, 1);
  });

  test('si nadie quedó con candado, el cuadro lo dice y la lista no habla de candados', () => {
    const P = pintar(cartera({ sinEscribirle: true }));
    assert.match(cuadros(P), /🔒 Hoy no se les puede<\/div><div class="nm">0<\/div><div class="x">nadie quedó sin poder recibir<\/div>/);
    assert.doesNotMatch(caja(P), /🔒/, 'hay un candado y a todos se les puede escribir');
    assert.match(caja(P), /Destilda a quien no quieras\.<\/div>/);
    assert.equal(etiqueta(P), 'Hoy se les puede escribir a todos');
  });

  test('el título es uno solo, y la etiqueta dice a cuántos se les puede escribir', () => {
    const P = pintar();
    assert.equal(titulo(P), '💵 Quién te debe');
    assert.equal(etiqueta(P), 'Hoy se le puede escribir a 1 de 2');
    const uno = cartera({ sinEscribirle: true });
    uno.prestamos = uno.prestamos.filter(p => p.id !== 'P2');
    assert.equal(etiqueta(pintar(uno)), 'Hoy se le puede escribir');
    const crm = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
    assert.match(crm, /<h3 id="tituloCob">💵 Quién te debe<\/h3>/, 'antes de pintar, la tarjeta dice otro título');
    assert.doesNotMatch(crm, /Quién puede recibir mensaje hoy<\/h3>/);
  });

  test('la frase de arriba dice cuántos deben, cuánto, y qué significa el candado', () => {
    const P = pintar();
    const h = caja(P);
    assert.ok(h.includes('Te deben <b>2</b> personas, <b>' + debe(P, 'P1', 'P2') + '</b> en total. Destilda a quien no quieras.'), h.slice(0, 900));
    assert.match(visible(h), /Con 🔒 van los que hoy no pueden recibir mensaje, y al lado dice por qué: no se pueden agregar al envío, pero sí puedes mirar su historia, anotar y registrarles un pago\./);
    assert.doesNotMatch(h, /tabla de abajo/, 'manda a buscar una tabla que no está desde el 2-dic');
  });
});

describe('todos los motivos del candado salen en la lista', () => {
  const PACTO = { acuerdo: { pactadaPara: '2026-12-22', monto: 450000 } };
  function conTodos() {
    return cartera({
      creditoDario: PACTO, sinEscribirle: true,
      masSocios: [socio('S4', 4, 'Rosa Pidio Salir', { noSMS: true }), socio('S5', 5, 'Tito Sin Celular', { telefono: '123' })],
      masCreditos: [credito('P4', 'S4', 250000, '2026-11-22', '2026-12-08'),
                    credito('P5', 'S5', 150000, '2026-11-25', '2026-12-12')] });
  }

  test('el del acuerdo, la que pidió SALIR y el que no tiene celular: los tres, con su porqué', () => {
    const P = pintar(conTodos());
    const f = filas(caja(P));
    assert.deepEqual(f.filter(x => x.casilla).map(x => x.nombre), ['Luis Mora']);
    const porNombre = Object.fromEntries(f.filter(x => x.candado).map(x => [x.nombre, x.html]));
    assert.deepEqual(Object.keys(porNombre).sort(), ['Dario Prueba', 'Rosa Pidio Salir', 'Tito Sin Celular']);
    assert.match(porNombre['Dario Prueba'], /tiene un acuerdo de pago vigente/);
    assert.ok(porNombre['Dario Prueba'].includes('paga $450.000 el ' + P.ev("fmtFecha('2026-12-22')") + '. Escribirle de mora rompe el pacto.'));
    assert.match(porNombre['Rosa Pidio Salir'], /pidió no recibir mensajes \(respondió SALIR\)/);
    assert.match(porNombre['Tito Sin Celular'], /no tiene un celular válido en su ficha/);
    f.forEach(x => assert.equal(x.celdas, 7));
    assert.match(cuadros(P), /🔒 Hoy no se les puede<\/div><div class="nm">3<\/div>/, 'el cuadro no cuenta las mismas filas que la lista');
    assert.match(cuadros(P), /<div class="x">4 personas: vencido, hoy o en 2 días<\/div>/);
    assert.equal(etiqueta(P), 'Hoy se le puede escribir a 1 de 4');
  });

  test('con una estrategia escogida, los del candado también se filtran y la frase cuadra con las filas', () => {
    /* Rosa vence hoy y se le puede escribir; a Tito, que también vence hoy, se le
       escribió ayer. Dario tiene acuerdo y Luis está en mora: no «vencen hoy». */
    const datos = cartera({
      creditoDario: PACTO, sinEscribirle: true,
      masSocios: [socio('S4', 4, 'Rosa Vence Hoy'), socio('S5', 5, 'Tito Vence Hoy', { gestiones: AYER })],
      masCreditos: [credito('P4', 'S4', 250000, '2026-12-02', '2026-12-17'),
                    credito('P5', 'S5', 150000, '2026-12-02', '2026-12-17')] });
    const P = pintar(datos);
    assert.deepEqual(filas(caja(P)).map(x => x.nombre).sort(), ['Dario Prueba', 'Luis Mora', 'Rosa Vence Hoy', 'Tito Vence Hoy'],
      'el escenario ya no prueba nada: sin estrategia no salen los cuatro');
    assert.equal(P.ev('_cob.cumplen'), 4);
    P.ev('elegirEstrategia("hoy")');
    const f = filas(caja(P));
    assert.deepEqual(f.map(x => [x.nombre, x.candado]), [['Rosa Vence Hoy', false], ['Tito Vence Hoy', true]],
      'debajo de «Vencen hoy» sale alguien que no vence hoy, o falta el que sí pero hoy no recibe mensaje');
    assert.equal(P.ev('_cob.cumplen'), 2, 'los que cumplen no son los que la lista muestra');
    const txt = String(P.elems['estrategiaCob'].innerHTML);
    assert.match(txt, /De los <b>2<\/b> que cumplen esta estrategia, hoy se le puede escribir a <b>1<\/b>\. Al otro hoy no se le puede escribir: sale en la lista con 🔒\./);
    assert.doesNotMatch(txt, /abajo/);
  });

  test('si nadie cumple la estrategia, no dice que nadie debe', () => {
    const P = pintar();
    P.ev('elegirEstrategia("rompieron")');
    assert.match(caja(P), /Nadie cumple esta estrategia hoy\./);
    assert.doesNotMatch(caja(P), /Nadie tiene un crédito vencido/, 'dice que nadie debe, y deben dos');
    assert.equal(etiqueta(P), 'Nadie por cobrar hoy');
  });

  test('«Los que más deben» ordena también a los del candado', () => {
    const datos = cartera({
      masSocios: [socio('S5', 5, 'Tito Debe Poco', { gestiones: AYER })],
      masCreditos: [credito('P5', 'S5', 100000, '2026-11-25', '2026-12-12')] });
    const P = pintar(datos);
    P.ev('elegirEstrategia("gordos")');
    assert.deepEqual(filas(caja(P)).filter(x => x.candado).map(x => x.nombre), ['Dario Prueba', 'Tito Debe Poco']);
    datos.prestamos.find(p => p.id === 'P5').capital = 900000;
    const Q = pintar(datos);
    Q.ev('elegirEstrategia("gordos")');
    assert.deepEqual(filas(caja(Q)).filter(x => x.candado).map(x => x.nombre), ['Tito Debe Poco', 'Dario Prueba']);
    /* Y el del acuerdo entra al mismo orden, con lo que pactó: $450.000 van antes que
       lo que debe Tito con un crédito de $100.000. */
    const conPacto = cartera({ creditoDario: PACTO, sinEscribirle: true,
      masSocios: [socio('S5', 5, 'Tito Debe Poco', { gestiones: AYER })],
      masCreditos: [credito('P5', 'S5', 100000, '2026-11-25', '2026-12-12')] });
    const R = pintar(conPacto);
    R.ev('elegirEstrategia("gordos")');
    const candados = filas(caja(R)).filter(x => x.candado);
    assert.deepEqual(candados.map(x => x.nombre), ['Dario Prueba', 'Tito Debe Poco'],
      'el del acuerdo queda al final aunque sea el que más debe');
    assert.match(candados[0].html, /tiene un acuerdo de pago vigente/, 'el escenario ya no prueba nada: Dario no sale por su acuerdo');
  });
});

describe('«una visual de todos»: nadie con un crédito abierto se queda sin fila', () => {
  /* Uno de cada clase. Lo que se cuenta son PERSONAS con un crédito sin pagar: todas tienen
     que estar en «Quién te debe» o en «Todavía no les toca», y nadie en las dos por el mismo
     crédito. La que ya pagó no sale en ninguna. */
  function deCadaClase() {
    return cartera({
      masSocios: [socio('S4', 4, 'Rosa Pidio Salir', { noSMS: true }), socio('S5', 5, 'Tito Sin Celular', { telefono: '123' }),
                  socio('S6', 6, 'Elsa Con Acuerdo'), socio('S7', 7, 'Hugo Acuerdo Al Dia'),
                  socio('S8', 8, 'Nora Vence En Dos Dias'), socio('S9', 9, 'Paco Ya Pago')],
      masCreditos: [credito('P4', 'S4', 250000, '2026-11-22', '2026-12-08'),
                    credito('P5', 'S5', 150000, '2026-11-25', '2026-12-12'),
                    credito('P6', 'S6', 350000, '2026-11-10', '2026-11-28', { acuerdo: { pactadaPara: '2026-12-22', monto: 420000 } }),
                    credito('P7', 'S7', 180000, '2026-12-11', '2026-12-28', { acuerdo: { pactadaPara: '2026-12-29', monto: 216000 } }),
                    credito('P8', 'S8', 220000, '2026-12-04', '2026-12-19'),
                    credito('P9', 'S9', 300000, '2026-11-01', '2026-11-15', { pagado: true, fechaPago: '2026-11-15' })] });
  }
  const nombresDe = h => Array.from(String(h).matchAll(/<tr><td[^>]*>(?:<input[^>]*>|🔒)?<\/td><td><b>([^<]*)<\/b>|<tr><td><b>([^<]*)<\/b>/g)).map(m => m[1] || m[2]);

  for (const [cuando, hora] of [['de día', JUEVES], ['de noche', '2026-12-17T19:30:00'], ['el domingo', '2026-12-20T11:00:00']]) {
    test(cuando + ', los ocho con crédito abierto salen, cada uno una vez', () => {
      const P = pintar(deCadaClase(), hora);
      const abiertos = P.ev('DB.prestamos.filter(function (p) { return !p.pagado; }).map(function (p) { ' +
        'return DB.socios.find(function (s) { return s.id === p.socioId; }).nombre; }).sort().join("|")').split('|');
      assert.equal(abiertos.length, 8, 'el escenario ya no prueba nada: no hay ocho créditos abiertos');
      const arriba = filas(caja(P)).map(x => x.nombre);
      const abajo = nombresDe(P.elems['tblNoToca'].innerHTML);
      assert.deepEqual(arriba.concat(abajo).sort(), abiertos,
        'alguien con un crédito abierto no sale en Cobranzas, o sale dos veces');
      assert.ok(!arriba.concat(abajo).includes('Paco Ya Pago'), 'sale alguien que ya pagó');
      /* Y el cuadro de arriba cuenta exactamente a los de la lista de arriba. */
      assert.ok(cuadros(P).includes('<div class="x">' + arriba.length + ' personas: vencido, hoy o en 2 días</div>'), cuadros(P));
    });
  }
});

describe('el candado dice hasta cuándo, con fecha, y la fecha se cumple', () => {
  const filaDe = (P, nombre) => filas(caja(P)).find(x => x.nombre === nombre);

  test('la víspera sigue con candado; el día que dice, a la hora que dice, ya tiene casilla', () => {
    /* Una fecha en pantalla es una promesa: si el candado dice «el mié 23 a las 7:00 a. m.»,
       el miércoles 23 a las 7:00 a. m. Dario tiene que poder recibir mensaje. */
    const vispera = filaDe(pintar(cartera(), '2026-12-22T18:30:00'), 'Dario Prueba');
    assert.equal(vispera.candado, true, 'el martes 22 ya no tiene candado: van seis días, no siete');
    assert.match(vispera.html, /Hace 6 días, por mensaje de texto\. Se le puede volver a escribir el mié 23-dic a las 7:00 a\. m\./);
    const elDia = filaDe(pintar(cartera(), '2026-12-23T07:00:00'), 'Dario Prueba');
    assert.equal(elDia.casilla, 'S1', 'el candado prometió el mié 23 a las 7:00 a. m. y a esa hora sigue cerrado');
    assert.equal(elDia.candado, false);
  });

  test('si el día siete cae en festivo, dice el día hábil que sigue', () => {
    /* Se le escribió el viernes 18: el día siete es el 25-dic, Navidad. */
    const viernes = [{ fecha: '2026-12-18', hora: '2026-12-18T11:00:00', canal: 'whatsapp', tipo: 'cobro' }];
    const P = pintar(cartera({ dario: { gestiones: viernes } }), '2026-12-19T10:00:00');
    assert.match(filaDe(P, 'Dario Prueba').html,
      /Ayer, por WhatsApp\. Se le puede volver a escribir el sáb 26-dic a las 8:00 a\. m\./);
    const sabado = filaDe(pintar(cartera({ dario: { gestiones: viernes } }), '2026-12-26T08:00:00'), 'Dario Prueba');
    assert.equal(sabado.casilla, 'S1', 'el sábado 26 a las 8:00 a. m. sigue con candado');
  });

  test('si se le llamó hoy mismo, lo dice y cuenta los siete días desde hoy', () => {
    const hoy = [{ fecha: '2026-12-17', hora: '2026-12-17T09:15:00', canal: 'llamada', tipo: 'cobro' }];
    const dario = filaDe(pintar(cartera({ dario: { gestiones: hoy } })), 'Dario Prueba');
    assert.equal(dario.candado, true);
    assert.match(dario.html, /ya lo contactaste hoy/);
    assert.match(dario.html, /Hoy, por llamada\. Se le puede volver a escribir el jue 24-dic a las 7:00 a\. m\./);
  });

  test('de noche a Dario le sigue diciendo lo suyo, y a Luis el mensaje que le toca', () => {
    /* De noche la hora deja fuera a todos, y tapaba el motivo de cada uno: Dario salía con
       el mensaje que «le tocaría», como si a las 7 a. m. se le pudiera escribir. */
    const P = pintar(cartera(), '2026-12-17T19:30:00');
    const dario = filaDe(P, 'Dario Prueba'), luis = filaDe(P, 'Luis Mora');
    assert.match(dario.html, /ya lo contactaste esta semana \(Ley 2300\)/, 'de noche Dario sale como si mañana se le pudiera escribir');
    assert.match(dario.html, /Ayer, por mensaje de texto\. Se le puede volver a escribir el mié 23-dic a las 7:00 a\. m\./);
    assert.doesNotMatch(dario.html, /class="chip"/);
    assert.match(luis.html, /<span class="chip">/, 'a Luis solo lo frena la hora: se le deja su mensaje');
    assert.doesNotMatch(luis.html, /fuera del horario/, 'el horario se dice una vez, en el aviso de arriba');
    /* Y es solo lo que se lee: de noche nadie entra al envío. */
    assert.equal(P.ev('_cob.filas.length'), 0);
  });

  test('«Vence» se lee igual en las dos clases de fila: la fecha y, si ya pasó, los días', () => {
    const P = pintar();
    const luis = filaDe(P, 'Luis Mora');
    const dias = P.ev("diasMora(DB.prestamos.find(function (p) { return p.id === 'P2'; }))");
    assert.ok(dias > 1, 'el escenario ya no prueba nada: Luis no está en mora');
    assert.ok(luis.html.includes('<td style="white-space:nowrap">' + P.ev("fmtFecha('2026-12-10')") +
      '<div class="muted" style="font-size:12px">' + dias + ' días de mora</div></td>'), luis.html);
    assert.doesNotMatch(luis.html, />2026-12-10</, 'la fecha de Luis sale cruda y la de Dario, escrita');
  });
});

describe('lo que no cambia', () => {

  test('de noche la lista es solo de candados, sin casillas ni envío', () => {
    const P = pintar(cartera(), '2026-12-17T19:30:00');
    const f = filas(caja(P));
    assert.deepEqual(f.map(x => x.nombre).sort(), ['Dario Prueba', 'Luis Mora']);
    f.forEach(x => assert.equal(x.candado, true));
    assert.doesNotMatch(caja(P), CASILLA);
    assert.doesNotMatch(caja(P), /enviarCobranzas|bajarCSVCobranzas|marcarTodoCob/);
    assert.equal(etiqueta(P), 'Hoy no se les puede escribir');
    assert.match(caja(P), /Ahora no se puede cobrar/);
  });

  test('Marta, que está al día, sigue en «Todavía no les toca» y no en la lista de quién debe', () => {
    const P = pintar();
    assert.doesNotMatch(caja(P), /Marta Al Dia/);
    assert.match(String(P.elems['tblNoToca'].innerHTML), /Marta Al Dia/);
  });

  test('en un celular que solo mira, la frase no habla de casillas ni de un candado que ahí no se ve', () => {
    /* Lo que baja de la nube trae el nombre en cada crédito (el calendario lo lee). */
    const nube = cartera();
    nube.prestamos.forEach(p => { p.socioNombre = nube.socios.find(s => s.id === p.socioId).nombre; });
    const P = abrirPanel({ almacen: {}, ahora: JUEVES });
    P.ctx.CrmRemoto = { activo: () => true, paraCargar: () => JSON.parse(JSON.stringify(nube)),
      alGuardar: () => false, puertaDeCorreo: () => false, pintarPuerta: () => false };
    P.ev('abrirSoloMirar()');
    P.ev('renderCobranzas()');
    assert.equal(P.ev('soloMirar()'), true);
    const frase = visible((/<div class="muted"[^>]*>([\s\S]*?)<\/div>/.exec(caja(P)) || [])[1] || '');
    assert.match(frase, /^Te deben 2 personas, \S+ en total\. A 1 se le puede escribir hoy; de los demás, «Mensaje» dice por qué no\. Los mensajes se mandan desde tu computador\.$/);
    assert.doesNotMatch(frase, /Destilda|casilla|🔒/);
    assert.deepEqual(filas(caja(P)).map(x => x.nombre), ['Luis Mora', 'Dario Prueba'], 'en el celular también tienen que salir todos');
  });
});
