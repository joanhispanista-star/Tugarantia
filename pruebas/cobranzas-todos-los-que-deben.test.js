/* ============================================================================
 * COBRANZAS: UNA SOLA LISTA CON TODOS LOS QUE DEBEN — 17 de diciembre de 2026
 *                             …Y SIN CANDADOS — 18 de diciembre de 2026
 *
 *   node --test pruebas/cobranzas-todos-los-que-deben.test.js
 *
 * Joan, el jueves 17-dic: «algo se rompió porque no me aparecen clientes que me
 * deben plata […] quiero tener una visual de todos». Nombró a uno; aquí se llama
 * Dario y es inventado, como todos los de estas pruebas. Ese día la tarjeta pasó
 * a ser UNA lista con todos: con casilla quien «hoy podía recibir mensaje», y con
 * un candado y su motivo quien no (ya contactado en la semana, o fuera de hora).
 *
 * El viernes 18-dic, al ver los candados, Joan pidió que el CRM no lo frenara:
 * que le muestre todo y él decida. Se quitaron.
 * Estas pruebas cuidaban que el candado «no fuera un
 * adorno»; ahora cuidan lo contrario:
 *   · que TODO el que debe se vea, en UNA tabla;
 *   · que NADIE se quede sin casilla por la hora, por el día, ni por haberle
 *     escrito ayer o esta semana: con un celular válido, tiene casilla siempre;
 *   · que a quien ya se le escribió HOY la casilla le nazca sin marcar —para no
 *     pagar el mismo mensaje dos veces— y que se pueda marcar;
 *   · que los tres casos que quedan sin casilla (acuerdo de pago vigente, marcado
 *     «respondió SALIR», sin celular) no entren al envío en tanda por ningún
 *     camino. Eso no es la Ley 2300: el envío en tanda habla de mora, y a esos
 *     tres o no les corresponde ese texto o no hay a dónde mandarlo.
 *
 * Las cifras se le preguntan a la página en vez de escribirse a mano: los días
 * de mora dependen de la zona horaria del computador que corre la prueba.
 * ========================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');

/* El momento del primer pedido: jueves 17-dic-2026 a media mañana. */
const JUEVES = '2026-12-17T10:00:00';
const AYER = [{ fecha: '2026-12-16', hora: '2026-12-16T15:00:00', canal: 'sms', tipo: 'cobro' }];
const hoyPor = canal => [{ fecha: '2026-12-17', hora: '2026-12-17T09:15:00', canal, tipo: 'cobro' }];
const CASILLA = /type\s*=\s*["']?checkbox/i;
const CRM = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');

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
/* 25-dic-2026 — el puente se carga fuera de la página, y contaba los días de mora con el reloj del
   computador mientras la página seguía parada en el 17-dic: desde el 26, Luis (vence el 10) pasaba
   de quince días y la suite se ponía roja sola. Cuenta con el mismo día que la página. */
function pintar(datos, ahora) {
  const cuando = ahora || JUEVES, dia = cuando.slice(0, 10);
  const P = abrirPanel({ ahora: cuando, puente: Q => Object.assign({}, Q, { liquidarCiclo: (p, fecha) => Q.liquidarCiclo(p, fecha || dia) }) });
  P.cargarCartera(datos || cartera());
  P.ev('renderCobranzas()');
  return P;
}
const caja = P => String(P.elems['tblCobranzas'].innerHTML);
const cuadros = P => String(P.elems['kpiCobranzas'].innerHTML);
const titulo = P => String((P.elems['tituloCob'] || {}).textContent || '');
const etiqueta = P => String((P.elems['tagCob'] || {}).textContent || '');
const visible = h => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const marcadas = P => P.ev('filasMarcadas().map(function (f) { return f.socio_id; }).join(",")');
const enLaLista = P => P.ev('_cob.filas.map(function (f) { return f.socio_id; }).join(",")');
/* Las filas del cuerpo de la tabla, en orden:
   [{ html, celdas, casilla, marcada, dibujo, porque, nombre }]. `dibujo` y `porque` solo
   los trae la fila que va SIN casilla. */
function filas(h) {
  const t = /<tbody>([\s\S]*?)<\/tbody>/.exec(h);
  if (!t) return [];
  return Array.from(t[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)).map(m => {
    const sin = /^<td title="Sin casilla: ([^"]*)">([^<]*)<\/td>/.exec(m[1]);
    const con = /^<td><input type="checkbox" data-socio="([^"]+)" (checked)?/.exec(m[1]);
    return {
      html: m[1],
      celdas: (m[1].match(/<td\b/g) || []).length,
      casilla: con ? con[1] : '',
      marcada: !!(con && con[2]),
      dibujo: sin ? sin[2] : '',
      porque: sin ? sin[1] : '',
      nombre: (/<td><b>([^<]*)<\/b>/.exec(m[1]) || [])[1] || ''
    };
  });
}
const filaDe = (P, nombre) => filas(caja(P)).find(x => x.nombre === nombre);
/* Lo que la página dice que debe hoy cada crédito, ya con su formato de pesos. */
const debe = (P, ...ids) => P.ev('COP(' + ids.map(id =>
  "vencidoHoy(DB.prestamos.find(function (p) { return p.id === '" + id + "'; }))").join(' + ') + ')');
/* Lo que la pantalla le dice a Joan, sin los comentarios del código. */
const sinComentarios = s => String(s).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

const PACTO = { acuerdo: { pactadaPara: '2026-12-22', monto: 450000 } };
/* Dario con acuerdo de pago, Rosa marcada «respondió SALIR» y Tito sin celular. Luis, normal. */
function conLosTres() {
  return cartera({
    creditoDario: PACTO, sinEscribirle: true,
    masSocios: [socio('S4', 4, 'Rosa Pidio Salir', { noSMS: true }), socio('S5', 5, 'Tito Sin Celular', { telefono: '123' })],
    masCreditos: [credito('P4', 'S4', 250000, '2026-11-22', '2026-12-08'),
                  credito('P5', 'S5', 150000, '2026-11-25', '2026-12-12')] });
}

describe('jueves 17-dic a las 10 a. m.: a Dario se le escribió ayer y a Luis no', () => {

  test('Dario tiene su casilla, marcada, igual que Luis: haberle escrito ayer ya no lo saca', () => {
    const P = pintar();
    const f = filas(caja(P));
    assert.deepEqual(f.map(x => x.nombre).sort(), ['Dario Prueba', 'Luis Mora'],
      'Dario debe y no sale en Cobranzas: es lo que Joan reportó el 17-dic');
    const dario = f.find(x => x.nombre === 'Dario Prueba'), luis = f.find(x => x.nombre === 'Luis Mora');
    assert.equal(dario.casilla, 'S1', 'Dario se quedó sin casilla por haberle escrito ayer: volvió el candado');
    assert.equal(dario.marcada, true, 'su casilla no nace marcada, y ayer no es hoy');
    assert.equal(luis.casilla, 'S2');
    assert.equal(luis.marcada, true);
    assert.ok(dario.html.includes('<td class="num">' + debe(P, 'P1') + '</td>'), 'no dice cuánto debe Dario');
    assert.match(dario.html, /3000000001/, 'no trae su celular');
    assert.match(dario.html, /<span class="chip">/, 'no dice qué mensaje le toca');
    const dias = P.ev("diasMora(DB.prestamos.find(function (p) { return p.id === 'P1'; }))");
    assert.ok(dias > 1, 'el escenario ya no prueba nada: Dario no está en mora');
    assert.ok(dario.html.includes(dias + ' días de mora'), 'no dice desde cuándo está en mora');
    assert.equal(enLaLista(P), 'S1,S2', 'Dario no entró a la lista de envío');
  });

  test('en toda la tarjeta no queda un candado, ni la ley, ni una fecha «desde la que se puede»', () => {
    const P = pintar();
    const todo = caja(P) + cuadros(P) + String(P.elems['estrategiaCob'].innerHTML) + etiqueta(P);
    assert.doesNotMatch(todo, /🔒/, 'volvió el candado');
    assert.doesNotMatch(todo, /Ley 2300|la ley/i, 'la pantalla volvió a nombrar la ley');
    assert.doesNotMatch(todo, /ya lo contactaste esta semana|Se le puede volver a escribir|no se les? puede escribir|no pueden? recibir/,
      'la pantalla volvió a decir que a alguien no se le puede escribir');
  });

  test('a Dario se le puede mandar el SMS, mirar la historia, anotar y registrar un pago', () => {
    const dario = filaDe(pintar(), 'Dario Prueba').html;
    assert.ok(dario.includes('<button class="btn btn-azul btn-sm" onclick="abrirSMS(\'S1\',\'P1\')" ' +
      'title="Mandarle un mensaje de texto">✉️ SMS</button>'), 'su botón de SMS no sale encendido');
    assert.ok(dario.includes("verHistoriaCobro('S1')"), 'falta «Su historia»');
    assert.ok(dario.includes("anotarCobro('S1','P1',1)"), 'falta «Anotar»');
    assert.ok(dario.includes("pagoDesdeCobro('S1','P1',1)"), 'falta «Pago»');
  });

  test('es UNA tabla, con siete celdas por fila y los títulos de siempre', () => {
    /* crm-movil.css arma la ficha del teléfono por POSICIÓN de columna dentro de
       #tblCobranzas: una celda de más o de menos corre todos los rótulos. Y una
       segunda tabla sería la tarjeta aparte que Joan quitó el 2-dic. */
    for (const datos of [cartera(), conLosTres()]) {
      const h = caja(pintar(datos));
      assert.equal((h.match(/<table/g) || []).length, 1, 'hay dos tablas: volvió «Quién no, y por qué»');
      const th = /<thead>([\s\S]*?)<\/thead>/.exec(h)[1];
      assert.equal(visible(th), 'Cliente Debe Créditos Vence Mensaje Gestión');
      assert.equal((th.match(/<th\b/g) || []).length, 7);
      filas(h).forEach(x => assert.equal(x.celdas, 7, 'la fila de ' + x.nombre + ' no trae siete celdas'));
    }
  });

  test('los de la casilla van primero y los que van sin ella después, sin mezclarse', () => {
    const datos = conLosTres();
    datos.socios.push(socio('S6', 6, 'Elsa Escrita Ayer', { gestiones: AYER }));
    datos.prestamos.push(credito('P6', 'S6', 150000, '2026-11-25', '2026-12-12'));
    const f = filas(caja(pintar(datos)));
    assert.equal(f.length, 5);
    const primeraSin = f.findIndex(x => !x.casilla);
    assert.equal(primeraSin, 2, 'las filas sin casilla no empiezan donde terminan las de la casilla');
    f.forEach((x, i) => {
      assert.equal(!!x.casilla, i < primeraSin, 'casillas y filas sin casilla quedaron mezcladas');
      assert.equal(!!x.dibujo, i >= primeraSin, x.nombre + ': o tiene casilla o tiene su dibujo, no las dos ni ninguna');
    });
    assert.deepEqual(f.filter(x => x.casilla).map(x => x.nombre).sort(), ['Elsa Escrita Ayer', 'Luis Mora']);
  });
});

describe('nadie se queda sin casilla por la hora, por el día ni por haberle escrito (18-dic-2026)', () => {

  for (const [cuando, hora] of [['un jueves a las 10 a. m.', JUEVES],
                                ['un jueves a las 11:30 p. m.', '2026-12-17T23:30:00'],
                                ['de madrugada', '2026-12-18T03:10:00'],
                                ['un sábado a las 4 p. m.', '2026-12-19T16:00:00'],
                                ['un domingo', '2026-12-20T11:00:00'],
                                ['el 25 de diciembre', '2026-12-25T10:00:00']]) {
    test(cuando + ': los dos con casilla marcada, y los botones de enviar puestos y encendidos', () => {
      const P = pintar(cartera(), hora);
      const h = caja(P);
      const f = filas(h);
      assert.deepEqual(f.map(x => x.casilla).sort(), ['S1', 'S2'], 'a esta hora alguien se quedó sin casilla');
      f.forEach(x => assert.equal(x.marcada, true, x.nombre + ' no nace marcado'));
      assert.equal(enLaLista(P), 'S1,S2', 'a esta hora la lista de envío no trae a los dos');
      const sms = /<button[^>]*id="btnEnvSMS"[^>]*>/.exec(h), voz = /<button[^>]*id="btnEnvVoz"[^>]*>/.exec(h);
      assert.ok(sms && voz, 'a esta hora no salen los botones de enviar');
      assert.doesNotMatch(sms[0] + voz[0], /disabled/, 'un botón de enviar nace apagado');
      assert.match(sms[0], /onclick="enviarCobranzas\('sms'\)"/);
      assert.match(voz[0], /onclick="enviarCobranzas\('voz'\)"/);
      assert.match(h, /marcarTodoCob\(true\)/);
      assert.match(h, /bajarCSVCobranzas\(\)/);
      assert.doesNotMatch(h + cuadros(P), /🔒|Ahora no se puede|fuera del horario|bloqueado|Ley 2300|festivo|domingo/i,
        'la pantalla volvió a hablar del horario');
      assert.equal(etiqueta(P), 'Vencido, o que vence hoy o en dos días');
    });
  }

  test('escrito ayer, hace tres días y hace seis, por tres canales distintos: los tres con casilla marcada', () => {
    const P = pintar(cartera({
      sinEscribirle: true,
      dario: { gestiones: AYER },
      luis: { gestiones: [{ fecha: '2026-12-14', hora: '2026-12-14T10:00:00', canal: 'whatsapp', tipo: 'cobro' }] },
      masSocios: [socio('S4', 4, 'Rosa Llamada', { gestiones: [
        { fecha: '2026-12-11', hora: '2026-12-11T10:00:00', canal: 'llamada', tipo: 'cobro' },
        { fecha: '2026-12-13', hora: '2026-12-13T10:00:00', canal: 'sms', tipo: 'cobro' },
        { fecha: '2026-12-15', hora: '2026-12-15T10:00:00', canal: 'whatsapp', tipo: 'cobro' }] })],
      masCreditos: [credito('P4', 'S4', 250000, '2026-11-22', '2026-12-08')] }));
    const f = filas(caja(P));
    assert.deepEqual(f.map(x => x.casilla).sort(), ['S1', 'S2', 'S4']);
    f.forEach(x => assert.equal(x.marcada, true, x.nombre + ': un contacto de otro día le quitó la marca'));
    assert.equal(P.ev('_cob.fuera.length'), 0, 'alguien quedó fuera por un contacto anterior');
    assert.deepEqual(marcadas(P).split(',').sort(), ['S1', 'S2', 'S4']);
  });

  test('la lista se arma sin horario, sin grupo y sin que nadie le pregunte la hora a nada', () => {
    const i = CRM.indexOf('function cobranzasListas'), j = CRM.indexOf('function pintarNoLesToca');
    assert.ok(i > -1 && j > i);
    const codigo = sinComentarios(CRM.slice(i, j));
    assert.ok(codigo.includes("T.armarTanda(casos, { hoy: hoyISO(), tipo: 'cobro', saltados: [] })"),
      'cobranzasListas ya no arma la lista como se esperaba: ¿volvió «horario» o «grupo»?');
    assert.doesNotMatch(codigo, /horario|\bhor\b|disabled|🔒/, 'la pestaña volvió a mirar la hora, o a apagar algo');
    /* Y las funciones que solo servían para eso no vuelven. */
    const todo = sinComentarios(CRM);
    ['horarioLegalHoy', 'horarioPermitido', 'renderHorario', 'cuandoSePuedeEscribir', 'filasConCandado',
     'detalleDelCandado', 'motivoDeLaPersona', 'candadoCobranzaChat', 'pintarCandadoChat'].forEach(n =>
      assert.equal(todo.includes(n), false, 'volvió «' + n + '» al CRM de Joan'));
  });
});

describe('a quien ya se le escribió HOY: casilla sin marcar, para no pagar el mismo mensaje dos veces', () => {

  test('nace sin marcar, dice por qué, y no entra al envío mientras Joan no la marque', () => {
    const P = pintar(cartera({ dario: { gestiones: hoyPor('llamada') } }));
    const dario = filaDe(P, 'Dario Prueba');
    assert.equal(dario.casilla, 'S1', 'se quedó sin casilla: eso es un candado, y no una marca');
    assert.equal(dario.marcada, false, 'nace marcado: un segundo clic en «Enviar texto» le manda otro, y se paga');
    assert.ok(dario.html.includes('<div class="muted" style="font-size:12px">Hoy ya hablaste con esta persona</div>'),
      'no dice por qué su casilla nace sin marcar');
    assert.equal(filaDe(P, 'Luis Mora').marcada, true);
    assert.equal(marcadas(P), 'S2');
    assert.equal(enLaLista(P), 'S1,S2', 'salió de la lista: tiene que seguir ahí, con su casilla');
    assert.doesNotMatch(P.ev('window.CobranzaEnvio.aCSV(filasMarcadas())'), /3000000001/, 'va en el archivo sin que Joan lo marcara');
  });

  test('y Joan lo puede marcar: uno por uno, con «Marcar todos» y con «solo los primeros N»', () => {
    const P = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }));
    assert.equal(marcadas(P), 'S2');
    P.ev("marcarCob('S1', true)");
    assert.equal(marcadas(P), 'S1,S2', 'la casilla de quien ya fue contactado hoy no se deja marcar');
    assert.match(P.ev('window.CobranzaEnvio.aCSV(filasMarcadas())'), /3000000001/);
    const Q = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }));
    Q.ev('marcarTodoCob(true)');
    assert.equal(marcadas(Q), 'S1,S2', '«Marcar todos» se saltó a quien ya fue contactado hoy');
    const R = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }));
    R.ev('soloLosPrimeros(2)');
    assert.equal(marcadas(R), 'S1,S2', '«solo los primeros N» se saltó a quien ya fue contactado hoy');
  });

  test('cada canal dice lo suyo', () => {
    for (const [canal, frase] of [['llamada', 'Hoy ya hablaste con esta persona'],
                                  ['voz', 'Hoy ya le mandaste un mensaje de voz'],
                                  ['whatsapp', 'Hoy ya le escribiste por WhatsApp'],
                                  ['sms', 'Hoy ya le mandaste un mensaje de texto'],
                                  ['visita', 'Hoy ya lo contactaste']]) {
      const P = pintar(cartera({ dario: { gestiones: hoyPor(canal) } }));
      assert.ok(filaDe(P, 'Dario Prueba').html.includes('<div class="muted" style="font-size:12px">' + frase + '</div>'),
        'con «' + canal + '» no dice «' + frase + '»');
      assert.equal(P.ev('_cob.yaHoy.S1'), frase);
    }
  });

  test('la frase de arriba y el cuadro lo cuentan, en singular y en plural', () => {
    const uno = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }));
    assert.ok(caja(uno).includes('Destilda a quien no quieras. A <b>1</b> ya lo contactaste hoy y sale sin marcar: ' +
      'si igual quieres escribirle, márcalo.'), caja(uno).slice(0, 1400));
    assert.ok(cuadros(uno).includes('<div class="et">🕘 Ya contactados hoy</div><div class="nm">1</div>' +
      '<div class="x">salen sin marcar, para no pagar doble</div>'), cuadros(uno));
    const dos = pintar(cartera({ dario: { gestiones: hoyPor('sms') }, luis: { gestiones: hoyPor('whatsapp') } }));
    assert.ok(caja(dos).includes('A <b>2</b> ya los contactaste hoy y salen sin marcar: si igual quieres escribirles, márcalos.'));
    assert.match(cuadros(dos), /🕘 Ya contactados hoy<\/div><div class="nm">2<\/div>/);
    assert.equal(marcadas(dos), '', 'con los dos ya contactados hoy, alguno nace marcado');
    /* Sin nadie contactado hoy, ni la frase ni el cuadro hablan de eso. */
    const nadie = pintar();
    assert.doesNotMatch(caja(nadie), /ya lo contactaste hoy|ya los contactaste hoy/);
    assert.ok(cuadros(nadie).includes('<div class="et">🕘 Ya contactados hoy</div><div class="nm">0</div>' +
      '<div class="x">a nadie todavía</div>'), cuadros(nadie));
  });

  test('una marca puesta a propósito no se pierde cuando la pantalla se vuelve a pintar', () => {
    /* Después de mandarle un «✉️ SMS» a otro cliente la pestaña se repinta
       (repintarSinPerderMarcas). Si ahí se le volviera a quitar la marca a Dario, Joan
       la habría puesto para nada; y si a Luis se le volviera a poner, tampoco. */
    const P = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }));
    P.ev("marcarCob('S1', true)");
    P.ev("marcarCob('S2', false)");
    P.ev('repintarSinPerderMarcas()');
    assert.equal(marcadas(P), 'S1', 'al repintar se perdió lo que Joan había marcado y desmarcado');
    /* Y a quien se le acaba de escribir sí se le quita: su «ya hoy» es nuevo. */
    const Q = pintar(cartera({ sinEscribirle: true }));
    assert.equal(marcadas(Q), 'S1,S2');
    Q.ev("DB.socios.find(function (s) { return s.id === 'S1'; }).gestiones.push(" +
      "{ fecha: '2026-12-17', hora: '2026-12-17T10:01:00', canal: 'sms', tipo: 'cobro' })");
    Q.ev('repintarSinPerderMarcas()');
    assert.equal(marcadas(Q), 'S2', 'se le acaba de mandar un SMS y su casilla sigue marcada para el envío en tanda');
    assert.equal(filaDe(Q, 'Dario Prueba').casilla, 'S1', 'y no por eso se queda sin casilla');
  });

  test('al otro día vuelve a nacer marcada', () => {
    const P = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }), '2026-12-18T08:00:00');
    assert.equal(filaDe(P, 'Dario Prueba').marcada, true);
    assert.doesNotMatch(filaDe(P, 'Dario Prueba').html, /Hoy ya/);
  });
});

describe('los tres que van sin casilla: acuerdo de pago, «respondió SALIR» y sin celular', () => {

  test('los tres salen en la lista, cada uno con su dibujo y su porqué', () => {
    const P = pintar(conLosTres());
    const f = filas(caja(P));
    assert.deepEqual(f.filter(x => x.casilla).map(x => x.nombre), ['Luis Mora']);
    const sin = Object.fromEntries(f.filter(x => !x.casilla).map(x => [x.nombre, x]));
    assert.deepEqual(Object.keys(sin).sort(), ['Dario Prueba', 'Rosa Pidio Salir', 'Tito Sin Celular']);
    assert.equal(sin['Dario Prueba'].dibujo, '🤝');
    assert.equal(sin['Dario Prueba'].porque, 'tiene un acuerdo de pago vigente');
    assert.ok(sin['Dario Prueba'].html.includes('Paga $450.000 el ' + P.ev("fmtFecha('2026-12-22')") +
      '. No entra al envío en tanda, que habla de mora.'), sin['Dario Prueba'].html);
    assert.equal(sin['Rosa Pidio Salir'].dibujo, '🔕');
    assert.match(sin['Rosa Pidio Salir'].html, /pidió no recibir mensajes \(respondió SALIR\)/);
    assert.match(sin['Rosa Pidio Salir'].html, /Lo marcaste tú en su ficha\. Si volvió a aceptarlos, allá se cambia\./);
    assert.equal(sin['Tito Sin Celular'].dibujo, '📵');
    assert.match(sin['Tito Sin Celular'].html, /no tiene un celular válido en su ficha/);
    f.forEach(x => assert.equal(x.celdas, 7));
    assert.doesNotMatch(caja(P), /🔒|Ley 2300/, 'un motivo volvió a salir como candado o a nombrar la ley');
    assert.ok(caja(P).includes('Sin casilla van los que el envío en tanda no atiende, y al lado dice por qué.'));
    assert.match(cuadros(P), /📣 Con casilla<\/div><div class="nm">1<\/div>/, 'el cuadro no cuenta las mismas casillas que la lista');
    assert.match(cuadros(P), /<div class="x">4 personas: vencido, hoy o en 2 días<\/div>/);
  });

  test('sus filas no tienen casilla, ni la lista de envío los trae', () => {
    const P = pintar(conLosTres());
    filas(caja(P)).filter(x => x.dibujo).forEach(x =>
      assert.doesNotMatch(x.html, CASILLA, 'la fila de ' + x.nombre + ' tiene una casilla'));
    assert.doesNotMatch(caja(P), /data-socio="S[145]"/);
    assert.equal(enLaLista(P), 'S2');
    assert.deepEqual(P.ev('_cob.fuera.map(function (f) { return f.caso.socioId + ":" + f.motivo.clave; }).join(",")').split(',').sort(),
      ['S1:acuerdo', 'S4:salida', 'S5:sinCelular']);
  });

  test('«Marcar todos» y «solo los primeros N» marcan a los de la casilla, no a ellos', () => {
    const P = pintar(conLosTres());
    P.ev('marcarTodoCob(true)');
    assert.equal(marcadas(P), 'S2');
    ['S1', 'S4', 'S5'].forEach(id => assert.equal(P.ev('!!_cob.marcados.' + id), false, id + ' quedó marcado para el envío'));
    P.ev('soloLosPrimeros(5)');
    assert.equal(marcadas(P), 'S2');
  });

  test('el archivo que se baja para la plataforma tampoco los trae', () => {
    const P = pintar(conLosTres());
    const csv = P.ev('window.CobranzaEnvio.aCSV(filasMarcadas())');
    assert.match(csv, /3000000002/, 'el escenario ya no prueba nada: Luis no va en el archivo');
    assert.doesNotMatch(csv, /3000000001|3000000004|Dario|Rosa|Tito/, 'va en el archivo alguien que no tiene casilla');
  });

  test('al del acuerdo su «✉️ SMS» sí le sale encendido; a los otros dos, apagado y diciendo por qué', () => {
    const P = pintar(conLosTres());
    assert.ok(filaDe(P, 'Dario Prueba').html.includes('<button class="btn btn-azul btn-sm" onclick="abrirSMS(\'S1\',\'P1\')" ' +
      'title="Mandarle un mensaje de texto">✉️ SMS</button>'), 'con acuerdo ya no se le puede mandar su SMS');
    assert.ok(filaDe(P, 'Rosa Pidio Salir').html.includes('<button class="btn btn-ghost btn-sm" onclick="abrirSMS(\'S4\',\'P4\')" ' +
      'title="No se le puede mandar: pidió no recibir mensajes (respondió SALIR)">✉️ SMS</button>'));
    assert.ok(filaDe(P, 'Tito Sin Celular').html.includes('<button class="btn btn-ghost btn-sm" onclick="abrirSMS(\'S5\',\'P5\')" ' +
      'title="No se le puede mandar: no tiene un celular válido en su ficha">✉️ SMS</button>'));
    /* Y a los tres se les puede mirar la historia, anotar y registrar un pago. */
    for (const [n, s, p] of [['Dario Prueba', 'S1', 'P1'], ['Rosa Pidio Salir', 'S4', 'P4'], ['Tito Sin Celular', 'S5', 'P5']]) {
      const h = filaDe(P, n).html;
      assert.ok(h.includes("verHistoriaCobro('" + s + "')") && h.includes("anotarCobro('" + s + "','" + p + "',1)") &&
        h.includes("pagoDesdeCobro('" + s + "','" + p + "',1)"), 'a ' + n + ' le falta un botón de su fila');
    }
  });

  test('si los únicos que deben van sin casilla, la tabla sale igual y no ofrece un envío vacío', () => {
    const datos = conLosTres();
    datos.prestamos = datos.prestamos.filter(p => p.id !== 'P2');
    const P = pintar(datos);
    const f = filas(caja(P));
    assert.deepEqual(f.map(x => x.nombre).sort(), ['Dario Prueba', 'Rosa Pidio Salir', 'Tito Sin Celular']);
    f.forEach(x => assert.ok(x.dibujo && !x.casilla && x.celdas === 7, x.nombre));
    assert.match(visible(caja(P)), /Te deben 3 personas, \S+ en total\. Ninguno entra al envío en tanda: en «Mensaje» dice por qué\. Los botones de su fila sí funcionan\./);
    assert.doesNotMatch(caja(P), /enviarCobranzas|bajarCSVCobranzas|marcarTodoCob/, 'ofrece un envío en tanda sin nadie a quien mandárselo');
    assert.doesNotMatch(caja(P), CASILLA);
    assert.equal(etiqueta(P), 'Vencido, o que vence hoy o en dos días');
  });

  test('las filas sin casilla viven en el tramo que vigila el centinela de las casillas', () => {
    /* cobranza-envio.test.js revisa que de pintarNoLesToca a marcarCob no haya una
       sola casilla. Si filasSinCasilla se muda fuera de ese tramo, nadie vigila
       que siga sin casillas; y si renderCobranzas arma esas filas por su cuenta,
       tampoco. */
    const a = CRM.indexOf('function pintarNoLesToca'), b = CRM.indexOf('function filasSinCasilla'),
          c = CRM.indexOf('function marcarCob'), r = CRM.indexOf('function renderCobranzas');
    assert.ok(a > -1 && b > a && c > b, 'filasSinCasilla quedó fuera del tramo que vigila el centinela');
    const render = CRM.slice(r, a);
    assert.ok(render.includes('filasSinCasilla(fuera)'), 'renderCobranzas ya no pinta a los que van sin casilla');
    assert.doesNotMatch(sinComentarios(render), /Sin casilla: /,
      'renderCobranzas arma filas sin casilla por su cuenta, fuera del tramo vigilado');
    const fin = CRM.slice(b).search(/\r?\n\}\r?\n/);
    assert.ok(fin > 0 && fin < 4000, 'no encuentro dónde acaba filasSinCasilla');
    assert.doesNotMatch(CRM.slice(b, b + fin), CASILLA, 'filasSinCasilla escribe una casilla');
  });
});

describe('los cuadros y los rótulos cuentan a todos', () => {

  test('«💵 Te deben» suma a Dario y a Luis, y no baja cuando se le escribe a uno', () => {
    const P = pintar();
    const total = debe(P, 'P1', 'P2');
    assert.ok(cuadros(P).includes('<div class="et">💵 Te deben</div><div class="nm">' + total +
      '</div><div class="x">2 personas: vencido, hoy o en 2 días</div>'), cuadros(P));
    /* Antes de escribirle a Dario el cuadro decía lo mismo: escribirle no es cobrarle. */
    const antes = pintar(cartera({ sinEscribirle: true }));
    assert.ok(cuadros(antes).includes('<div class="et">💵 Te deben</div><div class="nm">' + total + '</div>'),
      'el total cambia al escribirle a alguien, como si hubiera pagado');
    const hoy = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }));
    assert.ok(cuadros(hoy).includes('<div class="et">💵 Te deben</div><div class="nm">' + total + '</div>'),
      'el total cambia al escribirle HOY a alguien');
  });

  test('«Con casilla» y «SMS que se pagan» cuentan a todos los de la casilla', () => {
    const P = pintar();
    const k = cuadros(P);
    assert.ok(k.includes('<div class="et">📣 Con casilla</div><div class="nm">2</div><div class="x">entran al envío en tanda · suman ' +
      debe(P, 'P1', 'P2') + '</div>'), k);
    assert.ok(k.includes('<div class="et">✉️ SMS que se pagan</div><div class="nm">2</div><div class="x">si les mandas a todos los de la casilla</div>'), k);
    assert.equal((k.match(/class="kpi"/g) || []).length, 4, 'ya no son cuatro cuadros');
    assert.doesNotMatch(k, /Fuera hoy|Lo que suman|todos sus créditos vencidos|Hoy no se les puede|Se les puede escribir|🔒/, 'quedó un rótulo de antes');
  });

  test('los cuadros no se quedan viejos: marcar y desmarcar no los cambia', () => {
    /* Las casillas se marcan sin volver a pintar los cuadros. Si un cuadro dijera «marcados
       para enviar», a la primera casilla que Joan tocara ya estaría mintiendo. */
    const P = pintar(cartera({ dario: { gestiones: hoyPor('sms') } }));
    const antes = cuadros(P);
    assert.match(antes, /📣 Con casilla<\/div><div class="nm">2<\/div>/, 'el cuadro cuenta las marcadas y no las casillas');
    assert.match(antes, /✉️ SMS que se pagan<\/div><div class="nm">2<\/div>/);
    P.ev("marcarCob('S1', true)"); P.ev("marcarCob('S2', false)");
    assert.equal(cuadros(P), antes);
    assert.doesNotMatch(antes, /[Mm]arcad[oa]s para enviar/);
  });

  test('el título es uno solo, y la etiqueta dice qué trae la lista', () => {
    const P = pintar();
    assert.equal(titulo(P), '💵 Quién te debe');
    assert.equal(etiqueta(P), 'Vencido, o que vence hoy o en dos días');
    assert.match(CRM, /<h3 id="tituloCob">💵 Quién te debe<\/h3>/, 'antes de pintar, la tarjeta dice otro título');
    assert.match(CRM, /<span class="tag" id="tagCob">Vencido, o que vence hoy o en dos días<\/span>/);
    assert.doesNotMatch(CRM, /Quién puede recibir mensaje hoy<\/h3>/);
    assert.doesNotMatch(sinComentarios(CRM), /Hoy se les? puede escribir|Hoy no se les puede escribir/, 'quedó una etiqueta de antes');
  });

  test('la frase de arriba dice cuántos deben y cuánto, y no habla de candados', () => {
    const P = pintar();
    const h = caja(P);
    assert.ok(h.includes('Te deben <b>2</b> personas, <b>' + debe(P, 'P1', 'P2') + '</b> en total. Destilda a quien no quieras.</div>'), h.slice(0, 1400));
    assert.doesNotMatch(h, /tabla de abajo/, 'manda a buscar una tabla que no está desde el 2-dic');
    assert.doesNotMatch(h, /Sin casilla van/, 'habla de filas sin casilla y no hay ninguna');
  });

  test('la primera estrategia se llama «Todos»: ya no hay un «los que puedo hoy»', () => {
    const P = pintar();
    assert.equal(P.ev('ESTRATEGIAS[0].id + "|" + ESTRATEGIAS[0].et'), 'todos|Todos');
    assert.doesNotMatch(String(P.elems['estrategiaCob'].innerHTML), /puedo hoy/);
  });
});

describe('con una estrategia escogida', () => {

  test('los que van sin casilla también se filtran, y la frase cuadra con las filas', () => {
    /* Rosa y Tito vencen hoy; Tito no tiene celular. Dario tiene acuerdo y Luis está en
       mora: no «vencen hoy». */
    const datos = cartera({
      creditoDario: PACTO, sinEscribirle: true,
      masSocios: [socio('S4', 4, 'Rosa Vence Hoy'), socio('S5', 5, 'Tito Vence Hoy', { telefono: '123' })],
      masCreditos: [credito('P4', 'S4', 250000, '2026-12-02', '2026-12-17'),
                    credito('P5', 'S5', 150000, '2026-12-02', '2026-12-17')] });
    const P = pintar(datos);
    assert.deepEqual(filas(caja(P)).map(x => x.nombre).sort(), ['Dario Prueba', 'Luis Mora', 'Rosa Vence Hoy', 'Tito Vence Hoy'],
      'el escenario ya no prueba nada: sin estrategia no salen los cuatro');
    assert.equal(P.ev('_cob.cumplen'), 4);
    assert.ok(String(P.elems['estrategiaCob'].innerHTML).includes('Cumplen esta estrategia <b>4</b> personas: <b>2</b> con casilla y ' +
      '<b>2</b> sin casilla (acuerdo de pago, «respondió SALIR» o sin celular).'));
    P.ev('elegirEstrategia("hoy")');
    const f = filas(caja(P));
    assert.deepEqual(f.map(x => [x.nombre, x.casilla, x.dibujo]), [['Rosa Vence Hoy', 'S4', ''], ['Tito Vence Hoy', '', '📵']],
      'debajo de «Vencen hoy» sale alguien que no vence hoy, o falta el que sí pero no tiene celular');
    assert.equal(P.ev('_cob.cumplen'), 2, 'los que cumplen no son los que la lista muestra');
    const txt = String(P.elems['estrategiaCob'].innerHTML);
    assert.ok(txt.includes('Cumplen esta estrategia <b>2</b> personas: <b>1</b> con casilla y <b>1</b> sin casilla ' +
      '(acuerdo de pago, «respondió SALIR» o sin celular).'), txt.slice(-700));
    assert.doesNotMatch(txt, /abajo|🔒|no se les? puede/);
  });

  test('con todos con casilla, la frase solo dice cuántos cumplen', () => {
    const P = pintar();
    P.ev('elegirEstrategia("viejos")');
    const txt = String(P.elems['estrategiaCob'].innerHTML);
    assert.ok(txt.includes('Cumple esta estrategia <b>1</b> persona.'), txt.slice(-700));
    assert.deepEqual(filas(caja(P)).map(x => x.nombre), ['Dario Prueba']);
  });

  test('si nadie cumple la estrategia, no dice que nadie debe', () => {
    const P = pintar();
    P.ev('elegirEstrategia("rompieron")');
    assert.match(caja(P), /Nadie cumple esta estrategia hoy\./);
    assert.doesNotMatch(caja(P), /Nadie tiene un crédito vencido/, 'dice que nadie debe, y deben dos');
    assert.equal(etiqueta(P), 'Nadie por cobrar hoy');
  });

  test('«Los que más deben» ordena también a los que van sin casilla', () => {
    const datos = cartera({ sinEscribirle: true,
      masSocios: [socio('S4', 4, 'Rosa Pidio Salir', { noSMS: true }), socio('S5', 5, 'Tito Sin Celular', { telefono: '123' })],
      masCreditos: [credito('P4', 'S4', 250000, '2026-11-22', '2026-12-08'),
                    credito('P5', 'S5', 100000, '2026-11-25', '2026-12-12')] });
    const sinCasilla = P => filas(caja(P)).filter(x => !x.casilla).map(x => x.nombre);
    const P = pintar(datos);
    P.ev('elegirEstrategia("gordos")');
    assert.deepEqual(sinCasilla(P), ['Rosa Pidio Salir', 'Tito Sin Celular']);
    datos.prestamos.find(p => p.id === 'P5').capital = 900000;
    const Q = pintar(datos);
    Q.ev('elegirEstrategia("gordos")');
    assert.deepEqual(sinCasilla(Q), ['Tito Sin Celular', 'Rosa Pidio Salir']);
    /* Y el del acuerdo entra al mismo orden, con lo que pactó: $450.000 van antes que
       lo que debe Rosa con un crédito de $250.000. */
    datos.prestamos.find(p => p.id === 'P5').capital = 100000;
    Object.assign(datos.prestamos.find(p => p.id === 'P1'), PACTO);
    const R = pintar(datos);
    R.ev('elegirEstrategia("gordos")');
    assert.deepEqual(sinCasilla(R), ['Dario Prueba', 'Rosa Pidio Salir', 'Tito Sin Celular'],
      'el del acuerdo queda al final aunque sea el que más debe');
    assert.equal(filaDe(R, 'Dario Prueba').dibujo, '🤝', 'el escenario ya no prueba nada: Dario no sale por su acuerdo');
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
  const nombresDe = h => Array.from(String(h).matchAll(/<tr><td[^>]*>(?:<input[^>]*>|[^<]*)<\/td><td><b>([^<]*)<\/b>|<tr><td><b>([^<]*)<\/b>/g)).map(m => m[1] || m[2]);

  for (const [cuando, hora] of [['de día', JUEVES], ['de noche', '2026-12-17T19:30:00']]) {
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
      /* Con casilla: todo el que tiene celular válido y no tiene acuerdo ni «SALIR». */
      assert.deepEqual(filas(caja(P)).filter(x => x.casilla).map(x => x.nombre).sort(),
        ['Dario Prueba', 'Luis Mora', 'Nora Vence En Dos Dias']);
    });
  }

  test('el domingo también, con los que ese día ya vencieron', () => {
    const P = pintar(deCadaClase(), '2026-12-20T11:00:00');
    const arriba = filas(caja(P)).map(x => x.nombre);
    const abajo = nombresDe(P.elems['tblNoToca'].innerHTML);
    assert.equal(new Set(arriba.concat(abajo)).size, 8, 'el domingo alguien con crédito abierto no sale, o sale dos veces');
    assert.equal(arriba.concat(abajo).length, 8);
    assert.ok(filas(caja(P)).filter(x => x.casilla).length >= 3, 'el domingo se quedaron sin casilla');
    assert.doesNotMatch(caja(P), /🔒/);
  });
});

describe('lo que antes era un candado con fecha, ahora es una fila con casilla', () => {

  test('la víspera del «día siete» y el día siete son iguales: Dario con su casilla marcada', () => {
    /* El candado decía «Se le puede volver a escribir el mié 23-dic a las 7:00 a. m.». */
    for (const hora of ['2026-12-22T18:30:00', '2026-12-23T06:59:00', '2026-12-23T07:00:00']) {
      const dario = filaDe(pintar(cartera(), hora), 'Dario Prueba');
      assert.equal(dario.casilla, 'S1', hora);
      assert.equal(dario.marcada, true, hora);
    }
  });

  test('de noche a Dario y a Luis les sale el mensaje que les toca, y entran al envío', () => {
    const P = pintar(cartera(), '2026-12-17T19:30:00');
    const dario = filaDe(P, 'Dario Prueba'), luis = filaDe(P, 'Luis Mora');
    assert.match(dario.html, /<span class="chip">/);
    assert.match(luis.html, /<span class="chip">/);
    assert.equal(enLaLista(P), 'S1,S2');
    assert.equal(marcadas(P), 'S1,S2');
  });

  test('«Vence» se lee igual en las dos clases de fila: la fecha y, si ya pasó, los días', () => {
    const P = pintar(conLosTres());
    const luis = filaDe(P, 'Luis Mora'), rosa = filaDe(P, 'Rosa Pidio Salir');
    const dias = id => P.ev("diasMora(DB.prestamos.find(function (p) { return p.id === '" + id + "'; }))");
    assert.ok(dias('P2') > 1 && dias('P4') > 1, 'el escenario ya no prueba nada: no están en mora');
    assert.ok(luis.html.includes('<td style="white-space:nowrap">' + P.ev("fmtFecha('2026-12-10')") +
      '<div class="muted" style="font-size:12px">' + dias('P2') + ' días de mora</div></td>'), luis.html);
    assert.ok(rosa.html.includes('<td style="white-space:nowrap">' + P.ev("fmtFecha('2026-12-08')") +
      '<div class="muted" style="font-size:12px">' + dias('P4') + ' días de mora</div></td>'), rosa.html);
    assert.doesNotMatch(luis.html + rosa.html, />2026-12-\d\d</, 'una fecha sale cruda');
  });
});

describe('lo que no cambia', () => {

  test('Marta, que está al día, sigue en «Todavía no les toca» y no en la lista de quién debe', () => {
    const P = pintar();
    assert.doesNotMatch(caja(P), /Marta Al Dia/);
    assert.match(String(P.elems['tblNoToca'].innerHTML), /Marta Al Dia/);
    assert.doesNotMatch(String(P.elems['tblNoToca'].innerHTML), CASILLA, '«Todavía no les toca» tiene casillas');
  });

  test('en un celular que solo mira, la frase no habla de casillas', () => {
    /* Lo que baja de la nube trae el nombre en cada crédito (el calendario lo lee). */
    function soloMira(datos) {
      datos.prestamos.forEach(p => { p.socioNombre = datos.socios.find(s => s.id === p.socioId).nombre; });
      const P = abrirPanel({ almacen: {}, ahora: JUEVES });
      P.ctx.CrmRemoto = { activo: () => true, paraCargar: () => JSON.parse(JSON.stringify(datos)),
        alGuardar: () => false, puertaDeCorreo: () => false, pintarPuerta: () => false };
      P.ev('abrirSoloMirar()');
      P.ev('renderCobranzas()');
      assert.equal(P.ev('soloMirar()'), true);
      return P;
    }
    const frase = P => visible((/<div class="muted"[^>]*>([\s\S]*?)<\/div>/.exec(caja(P)) || [])[1] || '');
    const P = soloMira(cartera());
    assert.match(frase(P), /^Te deben 2 personas, \S+ en total\. Los mensajes se mandan desde tu computador\.$/);
    assert.deepEqual(filas(caja(P)).map(x => x.nombre).sort(), ['Dario Prueba', 'Luis Mora'], 'en el celular también tienen que salir todos');
    /* Con gente sin casilla y con alguien ya contactado hoy, tampoco. */
    const datos = conLosTres();
    datos.socios.find(s => s.id === 'S2').gestiones = hoyPor('sms');
    const Q = soloMira(datos);
    assert.match(frase(Q), /^Te deben 4 personas, \S+ en total\. Los mensajes se mandan desde tu computador\.$/);
    assert.doesNotMatch(frase(P) + frase(Q), /Destilda|casilla|márcalo|🔒/);
  });
});
