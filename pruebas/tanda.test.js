/* ============================================================================
 * Pruebas de la tanda — panel/tanda.js
 *
 *   cd pruebas && node --test tanda.test.js
 *
 * QUÉ CUIDAN, Y POR QUÉ MERECEN EXISTIR.
 * Una tanda es una máquina de contactar gente en orden. Lo que se prueba acá
 * no es que la lista salga bonita: es que salga UNA persona UNA vez, en el
 * orden que toca, y que nadie desaparezca de ella sin que alguien lo decida.
 *
 * 18-dic-2026 — HASTA ESE DÍA ESTAS PRUEBAS CUIDABAN «LA COMPUERTA LEGAL»: que
 * nadie entrara a la lista fuera del horario de la Ley 2300, ni contactado ya
 * ese día o esa semana. Esos topes ya no están en el CRM (informa, y quien
 * cobra decide), y ahora estas pruebas cuidan lo contrario: que no
 * vuelvan. Los contactos ya hechos se siguen contando —son el dato que la
 * pantalla muestra— pero ya no sacan a nadie.
 * ==========================================================================*/

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../panel/tanda.js');

const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const HOY = '2026-08-14';           // viernes
const ABIERTO = { ok: true };
const CERRADO = { ok: false, motivo: 'domingo' };

/* Un socio de mentira con las gestiones que le pongamos. */
function socio(id, gestiones, extra) {
  return Object.assign({ id, nombre: 'Socio ' + id, gestiones: gestiones || [] }, extra || {});
}
function caso(s, tel) {
  return { id: 'p' + s.id, socioId: s.id, socio: s, telefono: tel === undefined ? '3001234567' : tel };
}
function g(fecha, canal, extra) {
  return Object.assign({ fecha, canal: canal || 'whatsapp', plantilla: 'mora' }, extra || {});
}

/* ==========================================================================
 * 1 · LOS CONTACTOS YA HECHOS: SE CUENTAN, Y YA NO FRENAN
 * ======================================================================== */

describe('los contactos ya hechos salen de una sola cuenta', () => {

  test('sin gestiones, no hay contacto que contar', () => {
    const s = socio('a');
    assert.equal(T.contactadoHoy(s, HOY), false);
    assert.equal(T.contactadoEstaSemana(s, HOY).si, false);
  });

  test('contactado hoy: es de hoy Y de la semana', () => {
    const s = socio('a', [g(HOY)]);
    assert.equal(T.contactadoHoy(s, HOY), true);
    assert.equal(T.contactadoEstaSemana(s, HOY).si, true);
  });

  test('contactado ayer: no es de hoy, y sí es de la semana', () => {
    /* Es el dato con el que la pantalla dice «Último contacto: ayer». Hasta el
       18-dic-2026 esto era el tope semanal de la Ley 2300 y dejaba a la persona
       fuera de la tanda; hoy solo se muestra. */
    const s = socio('a', [g('2026-08-13')]);
    assert.equal(T.contactadoHoy(s, HOY), false, 'ayer no es hoy');
    assert.equal(T.contactadoEstaSemana(s, HOY).si, true, 'ayer sí es de esta semana');
  });

  test('la semana son 7 días MÓVILES: al séptimo día ya no cuenta', () => {
    const seis = socio('a', [g('2026-08-08')]);   // hace 6 días
    const siete = socio('b', [g('2026-08-07')]);  // hace 7 días
    assert.equal(T.contactadoEstaSemana(seis, HOY).si, true, 'a los 6 días todavía cuenta');
    assert.equal(T.contactadoEstaSemana(siete, HOY).si, false, 'a los 7 ya no');
  });

  test('dice CUÁNDO fue y POR QUÉ CANAL', () => {
    /* Un «ya lo contactaste» sin fecha ni canal es un dato en el que Joan no
       confía, y termina abriendo WhatsApp para mirar el chat. */
    const s = socio('a', [g('2026-08-11', 'llamada')]);
    const r = T.contactadoEstaSemana(s, HOY);
    assert.equal(r.dias, 3);
    assert.equal(r.gestion.canal, 'llamada');
    assert.equal(T.canalUsadoEstaSemana(s, HOY), 'llamada');
  });

  test('con varias gestiones en la semana manda LA MÁS RECIENTE', () => {
    const s = socio('a', [g('2026-08-09'), g('2026-08-12'), g('2026-08-10')]);
    assert.equal(T.contactadoEstaSemana(s, HOY).dias, 2);
  });

  test('NINGÚN CONTACTO ANTERIOR SACA A NADIE DE LA LISTA (18-dic-2026)', () => {
    /* El CRM informa y quien cobra decide: no hay candados.
       Contactado hoy, ayer o hace tres días: todos siguen en la lista. Eran
       «ya lo contactaste hoy» y «ya lo contactaste esta semana». */
    const t = T.armarTanda([caso(socio('a', [g(HOY)])), caso(socio('b', [g('2026-08-13')])),
                            caso(socio('c', [g('2026-08-11', 'llamada')])), caso(socio('d'))],
      { hoy: HOY, tipo: 'cobro' });
    assert.deepEqual(t.pendientes.map(c => c.socioId).sort(), ['a', 'b', 'c', 'd']);
    assert.deepEqual(t.fuera, []);
  });

  test('y sigue siendo UNA persona aunque deba dos créditos y ya se le haya escrito hoy', () => {
    const s = socio('a', [g(HOY)]);
    const t = T.armarTanda([caso(s), Object.assign(caso(s), { id: 'p2' })], { hoy: HOY, tipo: 'cobro' });
    assert.equal(t.pendientes.length, 1, 'la misma persona no puede salir dos veces por tener dos créditos');
    assert.equal(t.fuera.length, 0);
  });

  test('un socio con dos créditos aparece UNA vez, no dos', () => {
    /* Si apareciera dos veces, la caja de arriba diría «faltan 9 por escribir»
       contando a la misma persona dos veces, y le llegarían dos mensajes. */
    const s = socio('a');
    const t = T.armarTanda(
      [Object.assign(caso(s), { id: 'p1', orden: '2026-08-14' }),
       Object.assign(caso(s), { id: 'p2', orden: '2026-08-20' })],
      { hoy: HOY, horario: ABIERTO, tipo: 'cobro' });
    assert.equal(t.pendientes.length, 1);
    assert.equal(t.pendientes[0].id, 'p1', 'se queda el más urgente');
    assert.equal(t.pendientes[0].otrosDelMismoSocio, 1, 'y dice cuántos más tiene esa persona');
  });

  test('una gestión sin fecha se ignora, no bloquea para siempre', () => {
    const s = socio('a', [{ canal: 'whatsapp' }]);
    assert.equal(T.contactadoEstaSemana(s, HOY).si, false);
  });

  test('una gestión con fecha futura SÍ cuenta', () => {
    /* Es un reloj mal puesto: se cuenta como de hoy, no se pierde. */
    const s = socio('a', [g('2026-08-20')]);
    assert.equal(T.contactadoHoy(s, HOY), true);
  });

  test('la fecha no se corre por la zona horaria', () => {
    /* Colombia es UTC-5: `new Date('2026-08-14')` a secas es el 13 a las 7pm.
       Si eso se colara, todo el tope estaría un día desplazado. */
    const s = socio('a', [g('2026-08-14')]);
    assert.equal(T.contactosEnVentana(s, '2026-08-14', 1).length, 1);
    assert.equal(T.contactosEnVentana(s, '2026-08-15', 1).length, 0);
  });
});

/* ==========================================================================
 * 2 · QUIÉN SE QUEDA FUERA Y POR QUÉ
 * ======================================================================== */

describe('la exclusión dice un motivo, y el motivo correcto', () => {

  test('con el horario «cerrado» entra todo el que tenga teléfono: la tanda ya no mira la hora', () => {
    const t = T.armarTanda([caso(socio('a')), caso(socio('b'), '')],
      { hoy: HOY, horario: CERRADO, tipo: 'cobro' });
    assert.deepEqual(t.pendientes.map(c => c.socioId), ['a']);
    assert.deepEqual(t.fuera.map(f => f.motivo.clave), ['sinTel']);
  });

  test('los motivos que quedan son cuatro, y ninguno es de la hora ni de un contacto anterior', () => {
    assert.deepEqual(Object.keys(T.MOTIVOS).sort(), ['baja', 'sinAutorizacion', 'sinTel', 'yaEnGrupo']);
    assert.equal(/horario|semana|\bley\b/i.test(Object.values(T.MOTIVOS).join(' ')), false);
  });

  test('quien todavía le pase el horario no rompe nada: se ignora', () => {
    assert.equal(T.motivoDeExclusion(caso(socio('a')), { hoy: HOY, horario: CERRADO, tipo: 'cobro' }), null);
    assert.equal(T.motivoDeExclusion(caso(socio('a')), { hoy: HOY, horario: null, tipo: 'cobro' }), null);
    assert.equal(T.motivoDeExclusion(caso(socio('a')), { hoy: HOY, tipo: 'cobro' }), null);
  });

  test('sin teléfono en la ficha no hay chat que abrir', () => {
    const m = T.motivoDeExclusion(caso(socio('a'), ''), { hoy: HOY, horario: ABIERTO, tipo: 'cobro' });
    assert.equal(m.clave, 'sinTel');
  });

  test('los motivos se cuentan por separado, con nombre', () => {
    const casos = [
      caso(socio('a')),                                          // sin contactos
      caso(socio('b', [g(HOY)])),                                // contactado hoy, por fuera de la tanda
      caso(socio('c', [g('2026-08-12')])),                       // contactado esta semana
      caso(socio('d'), ''),                                      // sin teléfono
      caso(socio('e', [g(HOY, 'whatsapp', { grupo: 'mora', origen: 'tanda' })]))   // ya tocado hoy desde ESTA tanda
    ];
    const r = T.resumenDeTanda(T.armarTanda(casos, { hoy: HOY, tipo: 'cobro', grupo: 'mora' }));
    assert.equal(r.total, 5);
    assert.equal(r.puedes, 3, 'a, b y c: un contacto anterior ya no saca a nadie');
    assert.equal(r.fuera, 2);
    const porClave = Object.fromEntries(r.porMotivo.map(m => [m.clave, m.cuantos]));
    assert.deepEqual(porClave, { yaEnGrupo: 1, sinTel: 1 });
  });

  test('la suma cuadra siempre: puedes + fuera + saltados = total', () => {
    const casos = [caso(socio('a')), caso(socio('b', [g(HOY)])), caso(socio('c'))];
    const t = T.armarTanda(casos, { hoy: HOY, horario: ABIERTO, tipo: 'cobro', saltados: [{ socioId: 'c', motivo: 'prometió pagar' }] });
    const r = T.resumenDeTanda(t);
    assert.equal(r.puedes + r.fuera + r.saltados, r.total,
      'si la suma no cuadra, alguien desapareció de la lista sin que nadie decidiera nada');
  });

  test('y también cuadra cuando un socio tiene varios créditos', () => {
    /* Acá es donde se rompía si la deduplicación fuera después del filtro: el
       total contaría créditos y los motivos contarían personas. */
    const dos = socio('a', [g(HOY, 'whatsapp', { grupo: 'mora', origen: 'tanda' })]);
    const casos = [caso(dos), Object.assign(caso(dos), { id: 'p2' }), caso(socio('b'))];
    const r = T.resumenDeTanda(T.armarTanda(casos, { hoy: HOY, tipo: 'cobro', grupo: 'mora' }));
    assert.equal(r.total, 2, 'el total son PERSONAS');
    assert.equal(r.puedes + r.fuera + r.saltados, r.total);
    assert.equal(r.porMotivo.find(m => m.clave === 'yaEnGrupo').cuantos, 1,
      'la señora con dos créditos es UNA persona ya tocada, no dos');
    assert.equal(r.creditosAgrupados, 1, 'y el crédito que se agrupó tampoco se calla');
  });
});

/* ==========================================================================
 * 3 · LO QUE HACE AVANZAR UNA TANDA
 * ======================================================================== */

describe('la tanda avanza: a quien ya se tocó hoy desde ese grupo no se le vuelve a ofrecer', () => {

  test('en la de servicio («pagaron ayer»): un contacto de hoy por otra cosa no le quita el agradecimiento', () => {
    const s = socio('a', [g(HOY)]);
    const m = T.motivoDeExclusion(caso(s), { hoy: HOY, tipo: 'servicio', grupo: 'pagaron-ayer' });
    assert.equal(m, null);
  });

  test('pero NO agradece dos veces el mismo día', () => {
    /* Sin esto la tanda de servicio es una máquina de mandar dos «gracias por
       tu pago» seguidos: nada más la saca de la lista después de escribirle. */
    const s = socio('a', [g(HOY, 'whatsapp', { grupo: 'pagaron-ayer', origen: 'tanda' })]);
    const ctx = { hoy: HOY, tipo: 'servicio', grupo: 'pagaron-ayer' };
    assert.equal(T.motivoDeExclusion(caso(s), ctx).clave, 'yaEnGrupo');
    assert.equal(T.armarTanda([caso(s)], ctx).pendientes.length, 0);
  });

  test('y un contacto de COBRO de hoy no le impide agradecerle', () => {
    /* Son cosas distintas: le cobré en la mañana y pagó al mediodía. */
    const s = socio('a', [g(HOY, 'whatsapp', { grupo: 'mora', origen: 'tanda' })]);
    const m = T.motivoDeExclusion(caso(s), { hoy: HOY, tipo: 'servicio', grupo: 'pagaron-ayer' });
    assert.equal(m, null);
  });

  test('el horario ya no la gobierna (18-dic-2026)', () => {
    assert.equal(T.motivoDeExclusion(caso(socio('a')), { hoy: HOY, horario: CERRADO, tipo: 'servicio' }), null);
  });

  test('LA DE COBRO AVANZA IGUAL: lo que antes hacía el tope diario, ahora lo hace el grupo', () => {
    /* Sin esto, al quitar los topes la cola del celular se quedaba pegada en la
       misma persona: se le abría el chat, se anotaba, y volvía a salir primera. */
    const s = socio('a', [g(HOY, 'whatsapp', { grupo: 'mora', origen: 'tanda' })]);
    const ctx = { hoy: HOY, tipo: 'cobro', grupo: 'mora' };
    assert.equal(T.motivoDeExclusion(caso(s), ctx).clave, 'yaEnGrupo');
    const t = T.armarTanda([caso(s), caso(socio('b'))], ctx);
    assert.deepEqual(t.pendientes.map(c => c.socioId), ['b']);
  });

  test('pero solo desde ESE grupo y solo HOY: desde otro, sin grupo, o mañana, sigue en la lista', () => {
    const s = socio('a', [g(HOY, 'whatsapp', { grupo: 'mora', origen: 'tanda' })]);
    assert.equal(T.motivoDeExclusion(caso(s), { hoy: HOY, tipo: 'cobro', grupo: 'hoy' }), null, 'otro grupo');
    assert.equal(T.motivoDeExclusion(caso(s), { hoy: HOY, tipo: 'cobro' }), null, 'sin grupo: la lista de Cobranzas del computador');
    assert.equal(T.motivoDeExclusion(caso(s), { hoy: '2026-08-15', tipo: 'cobro', grupo: 'mora' }), null, 'al otro día');
  });
});

/* ==========================================================================
 * 4 · PUBLICIDAD — BLOQUEADA, Y CON LOS MOTIVOS ESCRITOS
 * ======================================================================== */

describe('la publicidad no puede salir habilitada como si nada', () => {

  test('está bloqueada aunque la cartera esté llena', () => {
    const b = T.bloqueoDePublicidad([socio('a'), socio('b'), socio('c')]);
    assert.equal(b.bloqueada, true);
    assert.equal(b.autorizados, 0, 'nadie ha autorizado: el consentimiento no se presume');
    assert.equal(b.total, 3, 'el total sí se dice, para que el cero se entienda');
  });

  test('sigue bloqueada aunque alguien tuviera la casilla marcada', () => {
    /* Marcar una casilla hoy no sería una autorización válida: la política
       publicada no declara la finalidad publicitaria. El bloqueo NO depende del
       dato del socio, y esta prueba es la que impide que alguien lo "arregle"
       marcando fichas. */
    const b = T.bloqueoDePublicidad([socio('a', [], { autorizaPublicidad: { valor: true, fecha: HOY } })]);
    assert.equal(b.bloqueada, true);
    assert.equal(b.autorizados, 1, 'se cuenta, pero no desbloquea');
  });

  test('los cuatro impedimentos están nombrados, con quién los resuelve', () => {
    const claves = T.FALTA_PUBLICIDAD.map(f => f.clave);
    ['autorizacion', 'baja', 'rne', 'responsable'].forEach(k =>
      assert.ok(claves.includes(k), 'falta explicar el impedimento «' + k + '»'));
    T.FALTA_PUBLICIDAD.forEach(f => {
      assert.ok(f.titulo && f.texto && f.quien, 'un impedimento sin dueño no lo resuelve nadie');
      assert.ok(f.texto.length > 80, '«' + f.clave + '»: el motivo es demasiado corto para explicar nada');
    });
  });

  test('a nadie en mora se le manda publicidad: está en la definición del grupo', () => {
    /* Ofrecerle un crédito nuevo a quien está atrasado es cobranza disfrazada y
       hace CRECER la exposición de Joan. Si algún día alguien quita `sinDeuda`,
       esta prueba se cae. */
    T.gruposDeTipo('publicidad').forEach(gr =>
      assert.equal(gr.sinDeuda, true, 'el grupo «' + gr.clave + '» podría escribirle a alguien que debe'));
  });

  test('la autorización por defecto es NO, y una baja pesa más que un sí', () => {
    const ctx = { hoy: HOY, horario: ABIERTO, tipo: 'publicidad' };
    assert.equal(T.motivoDeExclusion(caso(socio('a')), ctx).clave, 'sinAutorizacion');
    const conBaja = socio('b', [], { autorizaPublicidad: { valor: true, baja: '2026-08-01' } });
    assert.equal(T.motivoDeExclusion(caso(conBaja), ctx).clave, 'baja');
  });
});

/* ==========================================================================
 * 5 · LO QUE LA PANTALLA PROMETE
 * ======================================================================== */

describe('la tanda no promete lo que no hace', () => {

  test('la cuenta de minutos es de ENVÍO y crece con la lista', () => {
    assert.deepEqual(T.minutosDeEnvio(0), { min: 0, max: 0 });
    const veinte = T.minutosDeEnvio(20);
    assert.ok(veinte.min >= 8 && veinte.max <= 14, JSON.stringify(veinte));
    assert.ok(T.minutosDeEnvio(50).max > veinte.max);
  });

  test('una sola persona nunca dice «0 minutos»', () => {
    assert.equal(T.minutosDeEnvio(1).min, 1, 'decir 0 minutos es prometer que es gratis');
  });

  test('el aviso de ritmo aparece en el tope y no antes', () => {
    const ahora = new Date('2026-08-14T10:00:00-05:00');
    const conN = n => [socio('a', Array.from({ length: n }, (_, i) =>
      g(HOY, 'whatsapp', { hora: new Date(ahora.getTime() - i * 60000).toISOString() })))];
    assert.equal(T.avisoDeRitmo(conN(T.TOPE_CHATS_HORA - 1), ahora), null);
    assert.ok(T.avisoDeRitmo(conN(T.TOPE_CHATS_HORA), ahora).chats >= T.TOPE_CHATS_HORA);
  });

  test('los chats de hace más de una hora no cuentan', () => {
    const ahora = new Date('2026-08-14T10:00:00-05:00');
    const viejo = [socio('a', [g(HOY, 'whatsapp', { hora: '2026-08-14T08:00:00-05:00' })])];
    assert.equal(T.chatsEnLaUltimaHora(viejo, ahora), 0);
  });

  test('las gestiones sin hora no se cuentan para el ritmo', () => {
    /* Son las que escribió el computador, que no guarda hora. Contarlas como
       «hace un momento» frenaría la tanda con gestiones de la mañana. */
    assert.equal(T.chatsEnLaUltimaHora([socio('a', [g(HOY)])], new Date('2026-08-14T10:00:00-05:00')), 0);
  });

  test('dice en voz alta que NO envía', () => {
    const t = T.LO_QUE_NO_HACE.join(' ');
    assert.match(t, /No envía/);
    assert.match(t, /tú tocas enviar/i);
    assert.match(t, /No sabe si enviaste/);
  });

  test('NUNCA toca la referencia personal', () => {
    /* Ley 2300 art. 4: prohibición absoluta de contactar referencias, e incluye
       expresamente a las personas naturales. Si alguien añade acá una lista de
       "a quién más llamar", esta prueba se cae. */
    const fuente = leer('panel/tanda.js').replace(/\/\*[\s\S]*?\*\//g, ' ');
    /* Lo que se prohíbe es LEER el dato, no nombrarlo: LO_QUE_NO_HACE dice en
       voz alta que no se contactan referencias, y esa frase tiene que poder
       existir. Lo que no puede existir es un acceso al campo. */
    assert.ok(!/[.\[]\s*['"]?referencia/i.test(fuente),
      'tanda.js lee el campo de la referencia: la Ley 2300 art. 4 prohíbe contactarla');
    assert.match(T.LO_QUE_NO_HACE.join(' '), /No contacta referencias/);
  });

  test('no calcula plata: ni mora, ni total, ni garantía', () => {
    /* Regla 3 de la casa. La tanda ORDENA; los números los da el puente. */
    const fuente = leer('panel/tanda.js').replace(/\/\*[\s\S]*?\*\//g, ' ');
    ['recargo', 'TASA_MORA', 'capital *', 'garantia', '0.75', '0.375', '* 0.01']
      .forEach(p => assert.ok(fuente.indexOf(p) === -1,
        'tanda.js parece estar calculando «' + p + '»: eso lo contesta el puente'));
  });

  test('es puro: ni localStorage, ni fetch, ni document', () => {
    const fuente = leer('panel/tanda.js').replace(/\/\*[\s\S]*?\*\//g, ' ')
      /* 18-dic-2026 — menos la firma de llegada, a la letra y una sola vez: desde
         que las páginas piden este archivo con ?v=182, la regla de versiones la
         exige (pruebas/la-pagina-nueva-no-corre-con-un-js-viejo.test.js). Es la
         única línea que toca la página: anota que el archivo llegó, no lee ni
         escribe nada de la tanda, y en Node no hace nada. Igual que en
         comisiones.test.js. */
      .replace('(function () { try { var s = document.currentScript; if (s && s.src) '
        + '(window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();', ' ');
    ['localStorage', 'setItem', 'fetch(', 'document.', 'window.']
      .forEach(p => assert.ok(fuente.indexOf(p) === -1, 'tanda.js usa «' + p + '»'));
  });
});

/* ==========================================================================
 * 6 · EL ORDEN Y LA REANUDACIÓN
 * ======================================================================== */

describe('el orden de la tanda y los saltados', () => {

  test('ordena por prioridad y después por fecha de corte', () => {
    const mk = (id, prioridad, orden) =>
      Object.assign(caso(socio(id)), { prioridad, orden });
    const t = T.armarTanda([mk('a', 2, '2026-08-01'), mk('b', 1, '2026-08-10'), mk('c', 1, '2026-08-05')],
      { hoy: HOY, horario: ABIERTO, tipo: 'cobro' });
    assert.deepEqual(t.pendientes.map(c => c.socioId), ['c', 'b', 'a']);
  });

  test('los saltados van AL FINAL, no desaparecen', () => {
    /* Saltar es «ahora no», no «nunca». Sacarlos de la lista los haría
       desaparecer sin que Joan decidiera nada, y al final del día no sabría a
       quién le faltó. */
    const t = T.armarTanda([caso(socio('a')), caso(socio('b'))],
      { hoy: HOY, horario: ABIERTO, tipo: 'cobro', saltados: [{ socioId: 'a', motivo: 'prometió pagar el viernes' }] });
    assert.deepEqual(t.pendientes.map(c => c.socioId), ['b']);
    assert.equal(t.saltados.length, 1);
    assert.equal(t.saltados[0].motivo, 'prometió pagar el viernes');
  });

  test('la tanda se RECALCULA: no guarda la lista de pendientes', () => {
    /* Si congelara la lista, el que pagó anoche seguiría dentro y Joan le
       cobraría a un cliente que está al día, con el cliente leyéndolo. Aquí se
       mira con lo único que hoy saca a alguien: haberlo tocado desde la tanda. */
    const s = socio('a');
    const ctx = { hoy: HOY, tipo: 'cobro', grupo: 'mora' };
    assert.equal(T.armarTanda([caso(s)], ctx).pendientes.length, 1);
    s.gestiones.push(g(HOY, 'whatsapp', { grupo: 'mora', origen: 'tanda' }));
    assert.equal(T.armarTanda([caso(s)], ctx).pendientes.length, 0, 'la tanda no se enteró de lo que se acaba de anotar');
  });

  test('y un contacto por FUERA de la tanda ya no saca a nadie (18-dic-2026)', () => {
    /* Hasta ese día lo sacaba el tope diario de la Ley 2300. Ahora la persona
       sigue en la cola, y su tarjeta dice «Último contacto: hoy». */
    const s = socio('a', [g(HOY, 'sms', { origen: 'lote' })]);
    assert.equal(T.armarTanda([caso(s)], { hoy: HOY, tipo: 'cobro', grupo: 'mora' }).pendientes.length, 1);
  });

  test('no muta lo que le dan', () => {
    const casos = [caso(socio('a'))];
    const copia = JSON.stringify(casos);
    T.armarTanda(casos, { hoy: HOY, horario: ABIERTO, tipo: 'cobro' });
    assert.equal(JSON.stringify(casos), copia);
  });
});

/* ==========================================================================
 * 6b · LOS TOPES DE LA LEY 2300 NO VUELVEN POR LA PUERTA DE ATRÁS — 18-dic-2026
 * ======================================================================== */

describe('la tanda ya no aplica el horario ni los topes', () => {
  const fuente = leer('panel/tanda.js').replace(/\/\*[\s\S]*?\*\//g, ' ');

  test('el código no lee el horario de nadie', () => {
    assert.equal(/\.horario\b/.test(fuente), false, 'tanda.js volvió a leer ctx.horario');
  });

  test('motivoDeExclusion no pregunta por «hoy» ni por «la semana» para dejar fuera a alguien', () => {
    const i = fuente.indexOf('function motivoDeExclusion'), j = fuente.indexOf('\n  }', i);
    const cuerpo = fuente.slice(i, j);
    assert.ok(i > -1 && cuerpo.length > 200, 'no encontré motivoDeExclusion');
    assert.equal(/contactadoHoy\(|contactadoEstaSemana\(|canalUsadoEstaSemana\(/.test(cuerpo), false);
    assert.match(cuerpo, /contactadoEnGrupoHoy\(/);
  });

  test('con todo en contra —domingo, contactado hoy, ayer y por otro canal— la persona sigue en la lista', () => {
    const s = socio('a', [g(HOY, 'llamada'), g('2026-08-13', 'sms'), g('2026-08-10', 'whatsapp')]);
    ['cobro', 'servicio'].forEach(tipo => {
      const t = T.armarTanda([caso(s)], { hoy: HOY, horario: CERRADO, tipo });
      assert.equal(t.pendientes.length, 1, tipo);
      assert.deepEqual(t.fuera, [], tipo);
    });
  });
});

/* ==========================================================================
 * 7 · LOS GRUPOS
 * ======================================================================== */

describe('los grupos de cobro y los de publicidad no se pueden confundir', () => {

  test('cada grupo declara su tipo, y solo hay tres tipos', () => {
    T.GRUPOS.forEach(gr => {
      assert.ok(['cobro', 'servicio', 'publicidad'].includes(gr.tipo), gr.clave + ': tipo raro');
      assert.ok(gr.titulo && gr.ayuda, gr.clave + ': sin título o sin explicación');
    });
  });

  test('ningún grupo de cobro es de publicidad ni al revés', () => {
    const cobro = T.gruposDeTipo('cobro').map(x => x.clave);
    const publi = T.gruposDeTipo('publicidad').map(x => x.clave);
    assert.ok(cobro.length >= 4 && publi.length >= 4);
    cobro.forEach(k => assert.ok(!publi.includes(k), k + ' está en los dos lados'));
  });

  test('las claves no se repiten', () => {
    const ks = T.GRUPOS.map(x => x.clave);
    assert.equal(new Set(ks).size, ks.length);
  });
});
