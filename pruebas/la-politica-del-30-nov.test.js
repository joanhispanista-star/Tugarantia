/* ============================================================================
 * LA POLÍTICA Y LOS TÉRMINOS DEL 30-NOV — 27-nov-2026 (salieron el 30-nov,
 * el día en que entró su base; hasta entonces este archivo decía 27)
 *
 *   node --test pruebas/la-politica-del-30-nov.test.js
 *
 * POR QUÉ EXISTE. Invitar con código (app/invitar.js) y el pago a quien invita
 * (pagoPorInvitado, app/puente.js) salen con textos nuevos en la política
 * (legal/privacidad.html: dos filas en el punto 2, dos usos en el 4, la
 * excepción del 5 y su «Lo que cambió») y en los términos (legal/terminos.html:
 * los puntos 2 y 6, el 12 nuevo y su «Lo que cambió» en el 11). El abogado los
 * vio palabra por palabra y dio el visto bueno el 27-nov.
 *
 * Lo que cuidan estas pruebas:
 *   1. LA FECHA. Es la de PUBLICACIÓN (regla del 15-oct), y es la misma en los
 *      dos documentos y en la versión que se guarda con cada casilla
 *      (VERSION_PERMISO). Si el lote sale otro día, se mueven las tres juntas,
 *      y esta prueba falla hasta que se muevan.
 *   2. LA GENERAL NO SUBE. A quien no marca las casillas no le cambia nada: por
 *      eso VERSION_AUTORIZACION (app/cuenta.js) sigue en la del 19-oct y «Lo
 *      que cambió» lo dice. Si subiera, a cada cliente se le volvería a pedir.
 *   3. LAS CIFRAS SON LAS DEL MOTOR. Lo que los textos prometen en pesos se
 *      arma aquí con las constantes del motor: si alguien cambia una, esta
 *      prueba le dice qué texto mover (y que lo vea el abogado antes).
 *   4. LO QUE PROMETE CADA TEXTO, y que el punto 12 está en el índice.
 * Lo que ve quien invita (solo lo de cada casilla) lo cuidan
 * pruebas/invitar-en-el-crm.test.js y pruebas/el-que-invita-no-ve-quien-pago.test.js.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const M = require('../app/motor.js');
const PU = require('../app/puente.js');
const I = require('../app/invitar.js');
const U = require('../app/cuenta.js');

const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
/* Lo que lee el cliente: sin comentarios (citan frases viejas) ni etiquetas. */
const visible = h => h.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const isoDe = t => { const m = String(t).match(/(\d{1,2}) de (\w+) de (\d{4})/); return m ? m[3] + '-' + String(MESES.indexOf(m[2]) + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0') : ''; };
/* Pesos como los escriben los textos: $50.000. Sin toLocaleString: un Node sin
   ICU completo pone comas y la prueba fallaría por el formato, no por la cifra. */
const COP = n => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const PUBLICACION = '2026-11-30';
const PUBLICACION_EN_PALABRAS = '30 de noviembre de 2026';

const HP = leer('legal/privacidad.html'), HT = leer('legal/terminos.html');
const P = visible(HP), T = visible(HT);
const seccion = (h, id) => visible((h.match(new RegExp('<section id="' + id + '">([\\s\\S]*?)</section>')) || [])[1] || '');
/* La lista «Lo que cambió» de un día, hasta la siguiente. */
const listaDel = (d, dia) => ((d.split('Lo que cambió el ' + dia + ':')[1] || '').split('Lo que cambió el')[0]);

/* ======================================================================== */
describe('1 · la fecha: el día en que sale, en los dos documentos y en la casilla', () => {
  test('las casillas firman la versión de ese día, y la autorización general no sube', () => {
    assert.equal(I.VERSION_PERMISO, 'invitar-' + PUBLICACION, 'las casillas firman otro día que el de los textos');
    assert.equal(U.VERSION_AUTORIZACION, '2026-10-19', 'la general subió: a cada cliente se le volvería a pedir');
  });

  test('arriba, en su primer «Lo que cambió» y en «rige desde» dicen ese día; ninguna fecha es posterior', () => {
    const fechas = { 'la política, «Última actualización»': (P.match(/Última actualización: (\d{1,2} de \w+ de \d{4})/) || [])[1],
                     'la política, su primer «Lo que cambió»': (P.match(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/) || [])[1],
                     'la política, «Esta versión rige desde»': (P.match(/Esta versión rige desde el (\d{1,2} de \w+ de \d{4})/) || [])[1] };
    /* 22-dic-2026 — EN LA POLÍTICA TAMPOCO: la del 22-dic (el código por mensaje
       de texto, pruebas/la-politica-del-22-dic.test.js amarra sus fechas) va
       encima, y la del 30-nov es «la anterior». Se cuida lo mismo que en los
       términos, abajo; y el tope es el día de la app que sale. */
    Object.keys(fechas).forEach(k => assert.ok(isoDe(fechas[k]) >= PUBLICACION, k + ' dice «' + fechas[k] + '», antes del 30-nov'));
    assert.ok([...P.matchAll(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/g)].some(m => isoDe(m[1]) === PUBLICACION),
      'la política perdió la lista del 30-nov');
    /* 1-dic-2026 — EN LOS TÉRMINOS, LA DEL 30-NOV YA NO ES LA MÁS NUEVA: lo que
       abre el nivel sale con su propia versión (el 7-dic, REGLAS_VIGENTES_DESDE;
       pruebas/plata-y-bronce.test.js amarra sus fechas), y la del 30 pasó a ser
       la de abajo. La política no cambia ese día. En los términos se cuida lo
       que cuidaron las versiones de antes (pruebas/los-extractos.test.js): la
       lista del 30 sigue, arriba no hay una fecha anterior, y ninguna pasa de
       la versión más nueva. Con los textos de antes de mover la versión, sigue
       fallando. */
    const MAS_NUEVA = [PUBLICACION, M.REGLAS_VIGENTES_DESDE, (leer('app/socio.html').match(/VERSION_APP = '([\d-]+)'/) || [])[1]].sort().pop();
    const arribaT = { 'los términos, «Última actualización»': (T.match(/Última actualización: (\d{1,2} de \w+ de \d{4})/) || [])[1],
                      'los términos, su primer «Lo que cambió»': (T.match(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/) || [])[1] };
    Object.keys(arribaT).forEach(k => assert.ok(isoDe(arribaT[k]) >= PUBLICACION, k + ' dice «' + arribaT[k] + '», antes del 30-nov'));
    assert.ok([...T.matchAll(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/g)].some(m => isoDe(m[1]) === PUBLICACION),
      'los términos perdieron la lista del 30-nov');
    [['legal/privacidad.html', P, MAS_NUEVA], ['legal/terminos.html', T, MAS_NUEVA]].forEach(([f, d, tope]) =>
      [...d.matchAll(/(?:Última actualización:|Lo que cambió el|rige desde el|rigió desde el|otra desde el) (\d{1,2} de \w+ de \d{4})/g)].forEach(m =>
        assert.ok(isoDe(m[1]) <= tope, f + ' tiene una versión del ' + m[1] + ', después del día en que sale')));
    assert.match(P, /la anterior rigió desde el 30 de noviembre de 2026, otra desde el 25 de noviembre de 2026, otra desde el 29 de octubre de 2026/);
  });

  test('una sola lista de ese día en cada documento, y encima de ella solo las más nuevas', () => {
    /* 1-dic-2026 — en los términos, encima va la del 7-dic (ver la prueba de
       arriba). 22-dic-2026 — y en los dos, la del 22-dic. */
    [['la política', P], ['los términos', T]].forEach(([q, d]) => {
      const listas = [...d.matchAll(/Lo que cambió el (\d{1,2} de \w+ de \d{4}):/g)].map(m => m[1]);
      const i = listas.indexOf(PUBLICACION_EN_PALABRAS);
      assert.ok(i >= 0, q + ': no tiene la lista de ese día');
      assert.ok(listas.slice(0, i).every(l => isoDe(l) > PUBLICACION), q + ': encima de la del 30-nov hay una lista que no es más nueva');
      assert.equal(listas.filter(l => l === PUBLICACION_EN_PALABRAS).length, 1, q + ': hay más de una lista de ese día');
      assert.equal(listas[i + 1], '25 de noviembre de 2026', q + ': la del 25-nov no quedó justo debajo');
    });
  });

  test('en la política, «Lo que cambió» dice que para qué se usan los datos no cambió para quien no marca las casillas', () => {
    const l = listaDel(P, PUBLICACION_EN_PALABRAS);
    assert.match(l, /Para qué usamos tus datos no cambió para quien no marca esas casillas/);
    assert.match(l, /dos casillas aparte, que nunca vienen marcadas/);
    assert.match(l, /Puedes marcar una, las dos o ninguna, y retirarlas por el chat/);
  });
});

/* ======================================================================== */
describe('2 · las cifras de los textos son las del motor', () => {
  test('entrar con código: $50.000 más, sin pasar de los $100.000, y el motor hace eso', () => {
    assert.ok(T.includes('te sumamos ' + COP(M.CUPO_POR_CODIGO) + ' más, sin pasar de los ' + COP(M.CUPON_KYC_MAXIMO) + '.'),
      'el punto 6 no dice la cifra del código o el techo que usa el motor');
    assert.ok(listaDel(T, PUBLICACION_EN_PALABRAS).includes('sube ' + COP(M.CUPO_POR_CODIGO) + ', sin pasar de ' + COP(M.CUPON_KYC_MAXIMO)),
      '«Lo que cambió» de los términos no dice la cifra del código');
    /* «Más» y «sin pasar de»: se suma a lo de los datos, hasta el techo. */
    assert.equal(M.cuponConCodigo(0, M.CUPO_POR_CODIGO).total, M.CUPO_POR_CODIGO);
    assert.equal(M.cuponConCodigo(30000, M.CUPO_POR_CODIGO).total, 30000 + M.CUPO_POR_CODIGO);
    assert.equal(M.cuponConCodigo(80000, M.CUPO_POR_CODIGO).total, M.CUPON_KYC_MAXIMO);
    assert.equal(M.cuponConCodigo(M.CUPON_KYC_MAXIMO, M.CUPO_POR_CODIGO).total, M.CUPON_KYC_MAXIMO);
  });

  test('el pago a quien invita: $10.000 desde un primer crédito de $100.000, $5.000 si fue menor', () => {
    const tabla = M.CUPON_POR_INVITADO;
    assert.equal(tabla.length, 2, 'el punto 12 describe dos escalones y el motor tiene otros');
    const bajo = tabla.find(t => t.desde === 0), alto = tabla.find(t => t.desde > 0);
    assert.ok(bajo && alto, 'la tabla del motor no tiene un escalón desde 0 y otro más arriba');
    assert.ok(T.includes('te pagamos ' + COP(alto.valor) + ' si ese crédito fue de ' + COP(alto.desde) + ' o más, y ' + COP(bajo.valor) + ' si fue menor'),
      'el punto 12 no dice las cifras del motor');
    assert.ok(listaDel(T, PUBLICACION_EN_PALABRAS).includes('te pagamos ' + COP(alto.valor) + ' (' + COP(bajo.valor) + ' si fue de menos de ' + COP(alto.desde) + ')'),
      '«Lo que cambió» de los términos no dice las cifras del motor');
    assert.equal(M.cuponPorInvitado(alto.desde), alto.valor);
    assert.equal(M.cuponPorInvitado(alto.desde - 1), bajo.valor);
  });

  test('los $5.000 de garantía por cada persona que traes', () => {
    assert.ok(T.includes('te sumamos ' + COP(M.GARANTIA_POR_REFERIDO) + ' por cada persona que invites'), 'el punto 6 no dice la cifra del motor');
    assert.ok(listaDel(T, PUBLICACION_EN_PALABRAS).includes('Los ' + COP(M.GARANTIA_POR_REFERIDO) + ' de garantía por cada persona que traes'),
      '«Lo que cambió» de los términos no dice la cifra del motor');
  });

  test('el día del pago: el primer lunes hábil del mes siguiente', () => {
    assert.match(T, /Te lo mandamos el primer lunes hábil del mes siguiente a ese pago/);
    assert.equal(M.diaDePagoInvitar('2026-11-30'), '2026-12-07', 'diciembre: el 1 es martes, el primer lunes es el 7');
    assert.equal(M.diaDePagoInvitar('2026-12-15'), '2027-01-04', 'enero: el primer pago, el lunes 4');
    assert.equal(M.diaDePagoInvitar('2026-10-20'), '2026-11-09', 'noviembre: el lunes 2 es festivo (Todos los Santos), se paga el 9');
  });

  test('el Nequi: el de su ficha, y si no tiene uno, su celular', () => {
    assert.match(P, /al Nequi que tienes registrado con nosotros \(si no tienes uno, al número de tu celular\)/);
    assert.match(T, /al Nequi que tienes registrado con nosotros \(si no tienes uno, al número de tu celular\)/);
    assert.equal(PU.nequiParaInvitarDe({ nequi: '3001112222', telefono: '3109998888' }), '3001112222');
    assert.equal(PU.nequiParaInvitarDe({ nequi: '', telefono: '3109998888' }), '3109998888');
  });

  test('«No cuenta quien ya era cliente nuestro, ni una cuenta tuya»', () => {
    assert.match(T, /No cuenta quien ya era cliente nuestro, ni una cuenta tuya/);
    const db = { socios: [{ id: 'laura' }, { id: 'pedro' }], prestamos: [] };
    assert.equal(PU.pagoPorInvitado(db, { id: 'pedro', referidoPor: 'laura', invitacion: { de: 'laura', eraCliente: true } }).clave, 'no_toca');
    assert.equal(PU.pagoPorInvitado(db, { id: 'laura', referidoPor: 'laura', invitacion: { de: 'laura' } }).clave, 'no_toca');
  });
});

/* ======================================================================== */
describe('3 · lo que promete cada texto, y dónde está', () => {
  test('la política: dos filas en el punto 2, dos usos en el 4 y la excepción del 5', () => {
    const que = seccion(HP, 'que'), para = seccion(HP, 'para'), donde = seccion(HP, 'donde');
    ['El código con el que llegaste, si llegaste con uno, y lo que marcaste en sus dos casillas', 'nunca lo que escribiste',
     'Guardamos qué marcaste, cuándo y con qué versión del texto, y puedes retirar cada una por el chat',
     'Lo que te pagamos por invitar', 'lo que ya te pagamos queda anotado sin su nombre, porque es plata que salió']
      .forEach(f => assert.ok(que.includes(f), 'el punto 2 no dice «' + f + '»'));
    ['Solo si llegaste con el código de otro cliente y marcaste esas casillas aparte',
     'Si invitas a alguien con tu código: pagarte lo que ganes invitando']
      .forEach(f => assert.ok(para.includes(f), 'el punto 4 no dice «' + f + '»'));
    ['Ningún otro cliente puede ver los tuyos', 'La única excepción la decides tú',
     'Nunca ve lo que escribiste, tus fotos ni tu ubicación, ni si debes, si vas tarde o si te negamos un crédito.']
      .forEach(f => assert.ok(donde.includes(f), 'el punto 5 no dice «' + f + '»'));
  });

  test('los términos: el registro sigue abierto, y el código es opcional', () => {
    /* «( punto 12 )»: el enlace deja espacios al quitar las etiquetas. */
    assert.match(seccion(HT, 'quien'), /no necesitas invitación ni ningún código\. Si alguien te invitó, puedes entrar con su código \( ?punto 12 ?\)\. Tú eliges tu contraseña\./);
  });

  test('el punto 12 dice qué no es: ni socio, ni ahorro, ni una comisión por crédito, ni nada por la gente que traiga otro', () => {
    const s = seccion(HT, 'invitar');
    assert.ok(s, 'no está el punto 12');
    ['no te hace socio de Tu Garantía, ni empleado, asesor, intermediario o fiador de nadie',
     '«A tiempo» quiere decir a más tardar el día en que vencía, sin prórroga ni plan de pagos',
     'si no lo autoriza, o lo retira antes de que te paguemos, no te pagamos por ella',
     'Es una sola vez por persona: nada por sus créditos siguientes, ni por la gente que ella invite',
     'desde la app no se puede cambiar', 'No es garantía, ni saldo, ni ahorro, ni un depósito',
     'Tampoco es un sueldo ni una comisión por cada crédito', 'Si alguien que invitaste no paga, a ti no te quitamos nada ni te contamos nada',
     'Lo que ya te ganaste antes del cambio, te lo pagamos']
      .forEach(f => assert.ok(s.includes(f), 'el punto 12 no dice «' + f + '»'));
    assert.equal(/%/.test(s), false, 'el punto 12 muestra un porcentaje');
    assert.equal(/regalo|bono|rifa|sorteo/i.test(s), false, 'el punto 12 habla de regalos, bonos o sorteos');
  });

  test('el índice de los términos: un enlace por punto, en orden, con el título de cada uno', () => {
    const idx = HT.split('<div class="idx">')[1].split('</ol>')[0];
    const enlaces = [...idx.matchAll(/<li><a href="#(\w+)">([^<]+)<\/a><\/li>/g)].map(m => ({ id: m[1], titulo: m[2] }));
    const puntos = [...HT.matchAll(/<section id="(\w+)">\s*<h2>(\d+)\. ([^<]+)<\/h2>/g)].map(m => ({ id: m[1], n: Number(m[2]), titulo: m[3] }));
    assert.equal(puntos.length, 12, 'los términos no tienen doce puntos');
    assert.equal(enlaces.length, puntos.length, 'el índice no tiene un enlace por punto');
    puntos.forEach((p, i) => {
      assert.equal(p.n, i + 1, 'el punto «' + p.titulo + '» tiene otro número');
      assert.deepEqual(enlaces[i], { id: p.id, titulo: p.titulo }, 'el enlace ' + (i + 1) + ' del índice no lleva a su punto');
    });
    assert.match(HT, /El índice son doce enlaces seguidos/, 'el comentario del CSS cuenta otros enlaces');
  });
});
