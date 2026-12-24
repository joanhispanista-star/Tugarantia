/* ===========================================================================
 * EL CRM DE JOAN YA NO FRENA EL ENVÍO: INFORMA — 18 de diciembre de 2026
 *
 * Hasta la v181 el CRM de Joan le cerraba el envío de noche, los domingos y los
 * festivos, y a quien ya se le había escrito lo dejaba sin casilla (un día, o
 * siete). Desde la v182 no: muestra a todos, dice lo que sabe («hoy ya le
 * escribiste») y quien cobra decide a quién le escribe, cuándo y cuántas veces.
 *
 * Los demás archivos de Cobranzas prueban la lista, el «✉️ SMS» de cada fila,
 * el chat y «Anotar». Este prueba lo que ninguno de ellos EJECUTABA:
 *
 *   1. el envío en tanda («Enviar texto», «Enviar voz») un domingo a las 11 de
 *      la noche, de madrugada y en festivo: sale, y queda anotado;
 *   2. si la nube todavía tiene su horario (falta correr
 *      base/20261218_envio_sin_horario.sql), el aviso lo dice tal cual, dice
 *      cómo se quita, y no se anota un contacto que no salió;
 *   3. el cuadro de «Anotar» dice lo que pasa hoy, y ya no habla de siete días;
 *   4. el Panel del bolsillo (panel/espejo.html): de noche ofrece WhatsApp
 *      igual, y a quien ya se contactó hoy lo DICE, sin quitarle el botón.
 *
 * Los frenos del EQUIPO (el modo asesor, y en la base asesor_enviar y
 * chat_responder_equipo) no se tocaron: los cuidan gestion-asesor.test.js y las
 * pruebas de la base.
 *
 * Todas EJECUTAN la página, con el reloj puesto: una prueba que leyera el
 * reloj de la máquina pasaría de día y fallaría de noche (ver reloj.js).
 * ========================================================================= */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { TECNICO } = require('./textos-de-pantalla.js');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const { abrirEspejo } = require('./banco-espejo.js');

const RAIZ = path.join(__dirname, '..');
const plano = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const asentar = async n => { for (let i = 0; i < (n || 40); i++) await new Promise(r => setImmediate(r)); };

/* El día `d` días después (o antes) del de `ahora`, en texto. Al mediodía, para
   que ni el huso ni el cambio de hora corran la fecha. */
function dia(ahora, d) {
  const [a, m, x] = ahora.slice(0, 10).split('-').map(Number);
  const f = new Date(a, m - 1, x + d, 12);
  return f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
}

/* Cuándo NO dejaba escribir el CRM hasta la v181, y un control que siempre pudo. */
const DOMINGO_NOCHE = '2026-12-20T23:00:00';
const MOMENTOS = [
  ['un domingo a las 11 de la noche', DOMINGO_NOCHE],
  ['un martes a las 3:15 de la madrugada', '2026-12-15T03:15:00'],
  ['el martes 8 de diciembre, festivo', '2026-12-08T10:30:00'],
  ['un sábado a las 6 de la tarde', '2026-12-19T18:00:00'],
  ['un martes a las 11:30 de la mañana (el control)', '2026-12-15T11:30:00']
];
/* Lo que la pantalla decía cuando frenaba. Nada de esto puede volver a salir. */
const FRENO = /Ley 2300|fuera de horario|horario de cobr|no se le puede escribir|no se puede contactar|ya lo contactaste esta semana|máximo uno al día|🔒/i;

/* Gente inventada. Ana lleva diez días vencida; Luis vence hoy. Las fechas salen
   de `ahora`, para que la lista sea la misma en cada uno de los momentos. */
function socio(id, n, nombre, extra) {
  return Object.assign({ id, numero: n, nombre, cedula: String(n), telefono: '300000000' + n, whatsappIgual: true, gestiones: [] }, extra || {});
}
function credito(id, socioId, capital, desembolso, corte) {
  return { id, socioId, capital, costoPct: 20, fechaDesembolso: desembolso, cicloActual: corte };
}
function cartera(ahora, extraAna, otros) {
  return {
    socios: [socio('S1', 1, 'Ana Mora', extraAna), socio('S2', 2, 'Luis Hoy')].concat((otros || []).map(o => o.socio)),
    prestamos: [credito('P1', 'S1', 400000, dia(ahora, -26), dia(ahora, -10)),
                credito('P2', 'S2', 300000, dia(ahora, -15), dia(ahora, 0))].concat((otros || []).map(o => o.credito)),
    config: { pin: '1234', whatsapp: '3009999999' },
    plantillas: { mora: 'Hola {nombre}, tu pago está vencido.', hoy: 'Hola {nombre}, tu pago vence hoy.' }
  };
}

/* ============================================================================
 * EN EL COMPUTADOR
 * ========================================================================== */
function abrirCRM(ahora, nube, extraAna, otros) {
  const llamadas = [], avisos = [], preguntas = [];
  const P = abrirPanel({ ahora, red: (url, cfg) => {
    const fn = url.split('/rpc/')[1], cuerpo = JSON.parse(cfg.body);
    llamadas.push([fn, cuerpo]);
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify((nube || (() => ({ ok: true, aceptados: 2, pedidos: 2 })))(fn, cuerpo))) });
  } });
  P.almacen[P.ev('SB_KEY')] = JSON.stringify({ url: 'https://x.test', anon: 'publica', clave: 'la-clave' });
  P.cargarCartera(cartera(ahora, extraAna, otros));
  P.ctx.alert = m => avisos.push(String(m));
  P.ctx.confirm = m => { preguntas.push(String(m)); return true; };
  P.ev('renderCobranzas()');
  llamadas.length = 0;
  return { P, llamadas, avisos, preguntas,
    lista: () => String(P.elems.tblCobranzas.innerHTML),
    cuadro: () => ({ titulo: String((P.elems.mTitle || {}).textContent || ''), texto: plano((P.elems.mBody || {}).innerHTML) }),
    gestiones: () => JSON.parse(P.ev('JSON.stringify(DB.socios.map(function(s){ return s.gestiones || []; }))')) };
}

describe('1 · el envío en tanda sale a cualquier hora', () => {

  for (const [que, ahora] of MOMENTOS) {
    test(que + ': «Enviar texto» les manda a los marcados y los deja anotados', async () => {
      const c = abrirCRM(ahora);
      assert.equal(c.P.ev('filasMarcadas().length'), 2, 'Ana y Luis no nacieron con su casilla marcada');
      assert.doesNotMatch(plano(c.lista()), FRENO, 'la lista avisa de un freno');
      c.P.ev("enviarCobranzas('sms')"); await asentar();
      assert.deepEqual(c.avisos, [], 'en vez de mandar, avisó: ' + c.avisos.join(' | '));
      assert.equal(c.preguntas.length, 1, 'tiene que preguntar UNA vez antes de gastar plata');
      assert.match(c.preguntas[0], /Enviar MENSAJE DE TEXTO a 2 cliente\(s\)\.[\s\S]*Se paga\(n\) 2 SMS\.\n\nEsto SALE DE VERDAD y se cobra\. ¿Seguro\?$/);
      assert.doesNotMatch(c.preguntas[0], FRENO);
      assert.doesNotMatch(c.preguntas[0], /contactaste/, 'la pregunta dice que ya los contactó hoy, y a ninguno se le ha escrito');
      assert.deepEqual(c.llamadas.map(l => [l[0], l[1].p_canal, l[1].p_mensajes.map(m => m.celular)]),
        [['enviar_mensajes', 'sms', ['3000000001', '3000000002']]], 'no le pidió a la nube que mandara los dos mensajes');
      assert.equal(c.cuadro().titulo, 'Enviado');
      assert.doesNotMatch(c.cuadro().texto, FRENO);
      /* Y queda escrito, con el día de aquí. */
      const g = c.gestiones();
      assert.deepEqual(g.map(x => x.length), [1, 1], 'lo que salió no quedó en la historia de cada uno');
      g.forEach(x => { assert.equal(x[0].fecha, dia(ahora, 0)); assert.equal(x[0].canal, 'sms'); });
      /* Lo que el CRM hace ahora con ese dato: sus casillas quedan sin marcar, con el
         porqué al lado. Siguen teniendo casilla: si Joan quiere mandarles otro, las marca. */
      assert.equal(c.P.ev('filasMarcadas().length'), 0, 'después de mandarles siguen marcados: otro clic y se paga el mismo SMS dos veces');
      assert.equal((c.lista().match(/<input type="checkbox"/g) || []).length, 2, 'por haberles escrito se quedaron sin casilla');
      assert.equal((plano(c.lista()).match(/Hoy ya le mandaste un mensaje de texto/g) || []).length, 2);
      assert.doesNotMatch(plano(c.lista()), FRENO);
    });
  }

  test('y «Enviar voz», un domingo a las 11 de la noche, también', async () => {
    const c = abrirCRM(DOMINGO_NOCHE);
    c.P.ev("enviarCobranzas('voz')"); await asentar();
    assert.deepEqual(c.avisos, []);
    assert.match(c.preguntas[0], /Enviar MENSAJE DE VOZ a 2 cliente\(s\)/);
    assert.deepEqual(c.llamadas.map(l => [l[0], l[1].p_canal, l[1].p_mensajes.length]), [['enviar_mensajes', 'voz', 2]]);
    assert.equal(c.cuadro().titulo, 'Enviado');
    assert.equal((plano(c.lista()).match(/Hoy ya le mandaste un mensaje de voz/g) || []).length, 2);
  });

  test('a quien ya se le mandó hoy se le puede mandar OTRO: se marca su casilla, y sale', async () => {
    const c = abrirCRM(DOMINGO_NOCHE);
    c.P.ev("enviarCobranzas('sms')"); await asentar();
    c.llamadas.length = 0; c.preguntas.length = 0;
    /* Nadie quedó marcado: sin marcar a nadie no sale nada, y lo dice. */
    c.P.ev("enviarCobranzas('sms')"); await asentar();
    assert.deepEqual(c.llamadas, [], 'sin nadie marcado salió un mensaje');
    assert.deepEqual(c.avisos, ['No hay nadie marcado.']);
    /* Joan marca a Ana a propósito. */
    c.P.ev("marcarCob('S1', true)");
    assert.equal(c.P.ev('filasMarcadas().length'), 1);
    c.P.ev("enviarCobranzas('sms')"); await asentar();
    assert.deepEqual(c.llamadas.map(l => l[1].p_mensajes.map(m => m.celular)), [['3000000001']], 'no dejó mandarle el segundo mensaje del día');
    assert.equal(c.gestiones()[0].length, 2, 'el segundo mensaje no quedó en su historia');
    /* Y antes de pagarlo se lo dijo. */
    assert.match(c.preguntas[0], /Se paga\(n\) 1 SMS\.\nHoy ya lo contactaste: este sería otro mensaje\.\n\nEsto SALE DE VERDAD y se cobra\. ¿Seguro\?$/);
  });

  test('la pregunta antes de pagar dice a cuántos de los marcados ya se contactó hoy — y con «Aceptar», sale', async () => {
    /* En la lista esas casillas nacen sin marcar, pero «Marcar todos» se las lleva: la pregunta
       es el último sitio donde el dato sirve. Informa; no frena. */
    const ahora = '2026-12-15T11:30:00';
    const yaHoy = () => ({ gestiones: [contacto(ahora, 0, 'sms')] });
    const marcados = c => JSON.parse(c.P.ev('JSON.stringify(filasMarcadas().map(function (f) { return f.socio_id; }).sort())'));
    const celulares = c => c.llamadas.map(l => l[1].p_mensajes.map(m => m.celular).sort());

    /* Uno de dos. */
    let c = abrirCRM(ahora, null, yaHoy());
    assert.deepEqual(marcados(c), ['S2'], 'a Ana ya se le escribió hoy: su casilla tenía que nacer sin marcar');
    c.P.ev("marcarCob('S1', true)");
    c.P.ev("enviarCobranzas('sms')"); await asentar();
    assert.match(c.preguntas[0], /Se paga\(n\) 2 SMS\.\nA 1 de ellos ya lo contactaste hoy: este sería otro mensaje\.\n\nEsto SALE DE VERDAD y se cobra\. ¿Seguro\?$/);
    assert.deepEqual(celulares(c), [['3000000001', '3000000002']], 'avisó y además frenó: no salieron los dos');

    /* Dos de tres; después uno solo, y después todos. */
    c = abrirCRM(ahora, null, yaHoy(), [{ socio: socio('S3', 3, 'Rosa Tres', yaHoy()), credito: credito('P3', 'S3', 200000, dia(ahora, -21), dia(ahora, -5)) }]);
    assert.deepEqual(marcados(c), ['S2']);
    c.P.ev("marcarCob('S1', true); marcarCob('S3', true)");
    c.P.ev("enviarCobranzas('sms')"); await asentar();
    assert.match(c.preguntas[0], /Se paga\(n\) 3 SMS\.\nA 2 de ellos ya los contactaste hoy: este sería otro mensaje\.\n\nEsto SALE DE VERDAD/);
    assert.deepEqual(celulares(c), [['3000000001', '3000000002', '3000000003']]);
    assert.deepEqual(marcados(c), [], 'después de mandarles a los tres, alguno siguió marcado');

    c.preguntas.length = 0; c.llamadas.length = 0;
    c.P.ev("marcarCob('S1', true); marcarCob('S2', true); marcarCob('S3', true)");
    c.P.ev("enviarCobranzas('voz')"); await asentar();
    assert.match(c.preguntas[0], /Enviar MENSAJE DE VOZ a 3 cliente\(s\)\.[\s\S]*Se paga\(n\) 3 llamada\(s\)\.\nHoy ya los contactaste a todos: este sería otro mensaje\.\n\nEsto SALE DE VERDAD/);
    assert.deepEqual(c.llamadas.map(l => [l[1].p_canal, l[1].p_mensajes.length]), [['voz', 3]]);
    assert.deepEqual(c.avisos, []);
  });
});

describe('2 · si la nube todavía tiene su horario, se dice tal cual', () => {
  const NO = () => ({ ok: false, motivo: 'fuera de horario', detalle: 'es domingo' });

  test('el aviso dice que fue la nube, dice a quién pedírselo, y no anota lo que no salió', async () => {
    /* Pasa solo mientras no se haya corrido base/20261218_envio_sin_horario.sql. Antes
       de la v182 el CRM no llegaba a preguntarle a la nube: se frenaba él primero. */
    const c = abrirCRM(DOMINGO_NOCHE, NO);
    c.P.ev("enviarCobranzas('sms')"); await asentar();
    assert.equal(c.llamadas.length, 1, 'el CRM se frenó solo, sin preguntarle a la nube');
    assert.equal(c.cuadro().titulo, 'No salió');
    assert.match(c.cuadro().texto, /No se envió nada\. La nube dice que a esta hora no se manda\./);
    assert.match(c.cuadro().texto, /Tu CRM ya no mira la hora, pero tu nube todavía tiene puesto el horario de cobranza\. Pídele a Claude que lo quite\./);
    assert.doesNotMatch(c.cuadro().texto, TECNICO);
    assert.ok(fs.existsSync(path.join(RAIZ, 'base', '20261218_envio_sin_horario.sql')), 'no hay con qué quitarle el horario a la nube');
    assert.deepEqual(c.gestiones().map(x => x.length), [0, 0], 'anotó como enviado un mensaje que la nube no dejó salir');
    assert.equal(c.P.ev('filasMarcadas().length'), 2, 'les quitó la marca sin haberles mandado nada');
    assert.doesNotMatch(plano(c.lista()), /Hoy ya le mandaste/);
  });

  test('otro «no» de la nube no le echa la culpa al horario', async () => {
    const c = abrirCRM(DOMINGO_NOCHE, () => ({ ok: false, motivo: 'sin llave' }));
    c.P.ev("enviarCobranzas('sms')"); await asentar();
    assert.equal(c.cuadro().titulo, 'No salió');
    assert.match(c.cuadro().texto, /Falta la llave de la plataforma de mensajes en tu nube\./);
    assert.doesNotMatch(c.cuadro().texto, /horario|envio_sin_horario/);
  });
});

describe('3 · el cuadro de «Anotar» dice lo que pasa hoy', () => {

  function consecuencia(tipo) {
    const c = abrirCRM('2026-12-15T11:30:00');
    c.P.ev('anotarCobro("S1","P1",1)');
    c.P.ev('document.querySelector=function(s){ return s.indexOf("aTipo") > -1 ? { value: "' + tipo + '" } : null; }');
    c.P.ev('pintarConsecuenciaAnotar()');
    return plano((c.P.elems.aConsecuencia || {}).innerHTML);
  }

  test('«contestó»: queda en su historia como un contacto de hoy, y nada de siete días', () => {
    const t = consecuencia('contesto');
    assert.equal(t, 'Si tú lo buscaste, queda en su historia como un contacto de hoy.');
    assert.doesNotMatch(t, /siete|7 días|semana|sale de la lista|Ley 2300/);
  });

  test('«no contestó»: se anota y no cuenta como contacto', () => {
    assert.equal(consecuencia('no_contesta'), 'Queda anotado. No cuenta como contacto: no hubo nadie del otro lado.');
  });
});

/* ============================================================================
 * EN EL CELULAR (Panel del bolsillo)
 * ========================================================================== */
function abrirCelular(ahora, gestionesDeAna) {
  const e = abrirEspejo({ cartera: cartera(ahora, { gestiones: gestionesDeAna || [] }), sesion: true, ahora });
  /* El banco contesta null a todo querySelector, y la hoja le pide a '.hoja-caja'
     que vuelva arriba al abrirse. */
  e.ev("document.querySelector=function(s){ return s === '.hoja-caja' ? { scrollTop: 0 } : null; }");
  return e;
}
const hoja = e => String((e.elems.hojaCuerpo || {}).innerHTML || '');
const contacto = (ahora, haceDias, canal) => ({ fecha: dia(ahora, -haceDias), hora: dia(ahora, -haceDias) + 'T09:00:00', canal: canal || 'whatsapp', tipo: 'cobro' });
/* Lo que el celular decía cuando frenaba. */
const FRENO_CEL = /Ley 2300|Fuera de horario|no llamar ni escribir|Mejor no escribas|no se puede contactar|una comunicación al día|volver a contactarlo|esta semana/i;

describe('4 · el Panel del bolsillo ya no mira la hora ni cuenta la semana', () => {

  for (const [que, ahora] of MOMENTOS) {
    test(que + ': la tarjeta ofrece «Gestión», y la hoja y la ficha traen el botón de WhatsApp', () => {
      const e = abrirCelular(ahora);
      assert.match(plano(e.cuerpo()), /Ana Mora/);
      assert.match(e.cuerpo(), /data-acc="gestion" data-id="P1"/);
      assert.doesNotMatch(plano(e.cuerpo()), FRENO_CEL, 'la cola de hoy avisa de un freno');
      e.tocar('gestion', { id: 'P1' });
      assert.equal(e.elems.hojaTitulo.textContent, 'Gestionar · Ana Mora');
      assert.match(hoja(e), /<a class="btn" id="gWa"[^>]*href="https:\/\/wa\.me\/573000000001\?text=Hola%20Ana[^"]*"[^>]*>Abrir WhatsApp<\/a>/,
        'la hoja de gestión no trae el botón de WhatsApp con el mensaje');
      assert.doesNotMatch(plano(hoja(e)), FRENO_CEL, 'la hoja de gestión avisa de un freno');
      e.tocar('verficha', { id: 'S1' });
      assert.match(e.cuerpo(), /href="https:\/\/wa\.me\/573000000001"[^>]*>📲 Abrir WhatsApp<\/a>/, 'la ficha no trae el botón de WhatsApp');
      assert.doesNotMatch(plano(e.cuerpo()), FRENO_CEL, 'la ficha avisa de un freno');
    });
  }

  test('a quien ya se contactó HOY lo dice en la tarjeta, en la hoja y en la ficha — y el botón sigue ahí', () => {
    const ahora = '2026-12-15T11:30:00';
    const e = abrirCelular(ahora, [contacto(ahora, 0)]);
    assert.match(plano(e.cuerpo()), /Hoy ya lo contactaste\. Cobrar Prórroga Gestión/, 'la tarjeta no dice que hoy ya se le contactó');
    e.tocar('gestion', { id: 'P1' });
    assert.match(plano(hoja(e)), /^Hoy ya contactaste a esta persona\. Mensaje \(puedes editarlo\)/, 'la hoja no lo dice antes del mensaje');
    assert.match(hoja(e), /id="gWa"[^>]*>Abrir WhatsApp<\/a>/, 'por haberlo contactado hoy se quedó sin el botón de WhatsApp');
    assert.doesNotMatch(plano(hoja(e)), FRENO_CEL);
    e.tocar('verficha', { id: 'S1' });
    assert.match(plano(e.cuerpo()), /WhatsApp 3000000001 Hoy ya lo contactaste\. 📲 Abrir WhatsApp/);
    assert.doesNotMatch(plano(e.cuerpo()), FRENO_CEL);
  });

  test('a quien se contactó ayer, o hace tres días, no le dice nada: ya no hay cuenta de la semana', () => {
    const ahora = '2026-12-15T11:30:00';
    for (const hace of [1, 3, 6]) {
      const e = abrirCelular(ahora, [contacto(ahora, hace)]);
      assert.doesNotMatch(plano(e.cuerpo()), /Hoy ya|contactaste/, 'hace ' + hace + ' día(s): la tarjeta habla de un contacto que no es de hoy');
      e.tocar('gestion', { id: 'P1' });
      assert.match(plano(hoja(e)), /^Mensaje \(puedes editarlo\)/, 'hace ' + hace + ' día(s): la hoja pone un aviso antes del mensaje');
      assert.match(hoja(e), /id="gWa"[^>]*>Abrir WhatsApp<\/a>/);
      assert.doesNotMatch(plano(hoja(e)), FRENO_CEL);
    }
  });

  test('la tanda del celular arma su lista un domingo a las 11 de la noche', () => {
    const e = abrirCelular(DOMINGO_NOCHE);
    e.tocar('ir', { destino: 'tanda' });
    assert.equal(e.titulo(), 'Tanda de mensajes');
    assert.doesNotMatch(plano(e.cuerpo()), /Ahora no se puede contactar a nadie|Fuera de horario|Ley 2300, art\. 3/);
    assert.deepEqual(e.json("(function(){ var t = tandaDe('mora'); return [t.pendientes.length, t.fuera.length]; })()"), [1, 0],
      'la tanda de mora dejó fuera a Ana un domingo de noche');
    e.tocar('tanda-abrir', { g: 'mora' });
    assert.match(plano(e.cuerpo()), /Ana Mora/);
    assert.match(e.cuerpo(), /data-acc="tanda-abrir-wa"/, 'la tanda no ofrece abrirle WhatsApp');
  });

  test('el horario y los dos topes no vuelven al celular por otra puerta', () => {
    const fuente = fs.readFileSync(path.join(RAIZ, 'panel', 'espejo.html'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    assert.doesNotMatch(fuente, /function horarioPermitido|function avisoDeTope|horario:\s*horarioPermitido/);
    assert.doesNotMatch(fuente, /Fuera de horario|permite una comunicación al día|volver a contactarlo antes de/);
  });
});
