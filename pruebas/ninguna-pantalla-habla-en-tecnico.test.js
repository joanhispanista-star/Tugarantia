/* ============================================================================
 * NINGUNA PANTALLA HABLA EN TÉCNICO — 23 de diciembre de 2026
 *
 *   node --test pruebas/ninguna-pantalla-habla-en-tecnico.test.js
 *
 * Quien abre una pantalla —un cliente, alguien del equipo o Joan— lee qué pasó y
 * qué puede hacer. Nunca el nombre de un archivo, una consulta, el nombre de una
 * función, ni lo que contestó el servidor por dentro. Aquí se barre TODO lo que
 * el sitio carga en una pantalla (las páginas se leen del disco, así que una
 * nueva queda vigilada sola) y se prueba, con las pantallas de verdad, que lo que
 * llega de la nube se traduce antes de pintarlo.
 *
 * Si esta prueba cae por un texto nuevo: la frase va en palabras de quien la lee, y
 * el detalle se guarda en el error (`detalle`, `estado`) para quien programa.
 * ========================================================================== */
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { TECNICO, limpiar, limpiarJS, frases, paginas, leer } = require('./textos-de-pantalla');

/* Lo que el barrido encuentra y NO se pinta: cada cosa con su porqué. */
const PERMITIDO = [
  ['app/chat.js', /_sin_leer_sesion\.sql'|'Falta correr base\/'/, 'lo cambian chatHumano y humanoDelChat antes de pintarlo (abajo se prueba)'],
  ['app/misiones.js', /del\('PistaNiveles'/, 'es un require'],
  ['app/pista-3d.js', /var ARCHIVOS = \['pista-3d-motor\.js'/, 'direcciones de archivos que se cargan'],
  ['app/revision-fotos.js', /AQUI \+ '/, 'la dirección de un archivo que se carga'],
  ['app/rostro-en-vivo.js', /cargar\(base \+ '\/face-api\.js'/, 'la dirección de un archivo que se carga'],
  ['play/index.html', /var URL_[A-Z_]+ = '|\[URL_ROSTRO_VIVO, BASE_ROSTRO/, 'direcciones de archivos que se cargan'],
  ['panel/crm.html', /const URL_[A-Z_]+='/, 'direcciones de archivos que se cargan'],
  ['panel/crm.html', /j\.code === 'PGRST\d+'/, 'se compara, no se pinta'],
  ['panel/crm.html', /return 'select public\.equipo_poner_clave\('/, 'va al portapapeles y a ningún otro lado (el-equipo-con-la-clave-de-joan)'],
  ['panel/nube-crm.js', /throw new Error\('nube-crm\.js no escribe nunca/, 'el freno de la cartera, para quien programa'],
  ['panel/historiales-auto.js', /throw new Error\('historiales-auto\.js no escribe nunca/, 'el freno de la cartera, para quien programa'],
  ['panel/laboratorio-chat.js', /<script>\/\* laboratorio del chat/, 'un comentario del código que mete en su propio marco']
];

const PAGINAS = paginas();
const LIMPIAS = new Map(PAGINAS.map(f => [f, limpiar(f, leer(f))]));

describe('ningún texto del sitio nombra las cosas de adentro', () => {

  test('el barrido mira todo lo que se abre o se carga en una pantalla', () => {
    ['index.html', 'play/index.html', 'app/socio.html', 'platachat/index.html', 'panel/crm.html', 'panel/espejo.html',
      'panel/revision.html', 'panel/subir.html', 'panel/traer.html', 'legal/terminos.html', 'app/chat.js', 'panel/nube.js']
      .forEach(f => assert.ok(PAGINAS.includes(f), 'el barrido no mira ' + f));
    assert.ok(PAGINAS.length > 80, 'el barrido solo mira ' + PAGINAS.length + ' archivos');
  });

  test('ni archivos, ni consultas, ni códigos del servidor', () => {
    const malos = [], usados = new Set(), re = new RegExp(TECNICO.source, 'gi');
    for (const [f, t] of LIMPIAS) {
      /* Pedir un archivo (<script src>, <link>, require) no es decirle nada a nadie. */
      const s = t.replace(/<script\b[^>]*\bsrc=[^>]*>|<link\b[^>]*>/gi, m => m.replace(/[^\n]/g, ' '))
        .replace(/require\(\s*['"][^'"]+['"]\s*\)/g, '');
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(s))) {
        const a = s.lastIndexOf('\n', m.index) + 1, b = s.indexOf('\n', m.index);
        const renglon = s.slice(a, b < 0 ? s.length : b);
        const i = PERMITIDO.findIndex(p => p[0] === f && p[1].test(renglon));
        if (i >= 0) { usados.add(i); continue; }
        malos.push(f + ':' + s.slice(0, m.index).split('\n').length + ' «' + m[0] + '» en: ' + renglon.trim().slice(0, 160));
      }
    }
    assert.deepEqual(malos, [], 'esto lo puede leer alguien en una pantalla:\n' + malos.join('\n'));
    PERMITIDO.forEach((p, i) => assert.ok(usados.has(i), 'sobra en PERMITIDO: ' + p[0] + ' ' + p[1]));
  });

  test('ni nombres de funciones o de campos dentro de una frase', () => {
    const malos = [];
    for (const f of PAGINAS) {
      if (f === 'app/motor.js') continue;   /* sus frases con nombres las traduce quien las pinta: abajo */
      for (const x of frases(f, leer(f))) {
        if (/===|=>/.test(x.texto)) continue;   /* código, no una frase */
        const m = /(^|[\s«("'])([a-z]{2,}_[a-z][a-z_0-9]*)/.exec(x.texto);
        if (m) malos.push(f + ':' + x.linea + ' «' + m[2] + '» en: ' + x.texto.slice(0, 160));
      }
    }
    assert.deepEqual(malos, [], malos.join('\n'));
  });

  test('ningún dato se pide con la ventanita del navegador', () => {
    const malos = [];
    for (const [f, t] of LIMPIAS) t.split('\n').forEach((l, i) => {
      /* ev.prompt() es otra cosa: el «Instalar la app» del navegador. */
      if (/(^|[^.\w])prompt\s*\(|\b(window|self|top|globalThis)\.prompt\b/.test(l)) malos.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 140));
    });
    assert.deepEqual(malos, [], 'se pide con CuadroPropio.pedir (panel/cuadro-propio.js):\n' + malos.join('\n'));
  });

  test('el mensaje de un tropiezo del programa no se pinta en ninguna parte', () => {
    const malos = [];
    for (const [f, t] of LIMPIAS) t.split('\n').forEach((l, i) => {
      if (!/\.(message|stack)\b/.test(l)) return;
      if (/alert\(|innerHTML|textContent|innerText|insertAdjacentHTML|\.value\s*=|confirm\(/.test(l)) malos.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 160));
    });
    assert.deepEqual(malos, [], malos.join('\n'));
  });
});

/* ======================================================================== */
describe('lo que llega de adentro se traduce antes de pintarlo', () => {
  const { abrirPanel } = require('./banco-panel');
  const DEL_CHAT = { humano: 'El chat todavía no está encendido en la base. Falta correr base/20260828b_chat.sql.' };
  const deLaPagina = (pagina, nombre) => {
    const t = limpiar(pagina, leer(pagina)), i = t.indexOf('function ' + nombre + '(');
    assert.ok(i >= 0, pagina + ' ya no tiene ' + nombre);
    return new Function('faltaEncender', 'return (' + t.slice(i, t.indexOf('\n}', i) + 2) + ')')();
  };

  test('el 404 del chat: Joan sabe a quién pedírselo, y el cliente que vuelva más tarde', () => {
    const P = abrirPanel();
    P.ctx._e = DEL_CHAT;
    assert.equal(P.ev('humanoDelChat(_e)'), 'Tu nube todavía no tiene encendida esta parte: el chat. Pídele a Claude que la encienda.');
    assert.equal(P.ev("enClaro(_e,'no pude')"), P.ev('humanoDelChat(_e)'));
    assert.match(deLaPagina('panel/espejo.html', 'humanoDelChat')(DEL_CHAT), /^Tu nube todavía no tiene encendido el chat\. Pídele a Claude que lo encienda\.$/);
    assert.match(deLaPagina('app/socio.html', 'chatHumano')(DEL_CHAT), /^El chat todavía no está disponible\. Vuelve a intentar más tarde\.$/);
    /* Lo demás que dice el chat ya está en claro, y pasa igual. */
    ['panel/espejo.html:humanoDelChat', 'app/socio.html:chatHumano'].forEach(x => {
      const [p, n] = x.split(':'), f = deLaPagina(p, n);
      assert.equal(f({ humano: 'Tu sesión venció.' }), 'Tu sesión venció.');
      assert.equal(f(null), '');
    });
  });

  test('ninguna de esas tres páginas pinta el «humano» del chat sin pasarlo por ahí', () => {
    const malos = [];
    [['panel/crm.html', 'humanoDelChat'], ['panel/espejo.html', 'humanoDelChat'], ['app/socio.html', 'chatHumano']].forEach(([f, nombre]) => {
      LIMPIAS.get(f).split('\n').forEach((l, i) => {
        if (!/\.humano\b/.test(l)) return;
        /* La puerta misma, y quien solo lo mira o lo cambia por otra frase. */
        if (/String\(\(e ?&& ?e\.humano\) ?\|\| ?''\)|\.test\([^)]*e\.humano|^\s*e\.humano = '/.test(l)) return;
        malos.push(f + ':' + (i + 1) + ' (falta ' + nombre + ') ' + l.trim().slice(0, 160));
      });
    });
    assert.deepEqual(malos, [], malos.join('\n'));
  });

  test('lo que dice el motor sale con las palabras del formulario, y un tropiezo, con qué hacer', () => {
    const P = abrirPanel();
    const dice = m => { P.ctx._e = new Error(m); return P.ev('loQueDijoElMotor(_e)'); };
    assert.equal(dice('politica.costo_pct: el 50% es el techo, llegó 60'), 'El porcentaje: el 50% es el techo, llegó 60');
    assert.equal(dice('politica.capital: debe ser mayor que cero'), 'El monto: debe ser mayor que cero');
    assert.equal(dice('cuotas[1].fecha: se esperaba "YYYY-MM-DD" o Date, llegó ""'), 'Cuota 2: falta la fecha, o no es una fecha');
    assert.equal(dice('cuotas[0].pct: el 50% es el techo, llegó 51'), 'Cuota 1: el 50% es el techo, llegó 51');
    ['L.x is not a function', "Cannot read properties of undefined (reading 'a')", 'al_dia: se esperaba true o false, llegó 3', ''].forEach(m =>
      assert.match(dice(m), /^Esta página no cargó completa\. Recárgala \(Ctrl\+Shift\+R\)/, m));
  });

  test('todo lo que el motor le dice a Joan cuando algo no cuadra queda sin nombres de adentro', () => {
    const P = abrirPanel(), M = P.ctx.MotorReglas, HOY = '2026-12-23', malos = [];
    const casos = [
      () => M.contrapropuestaNuevo({ capital: 0, costo_pct: 20, dias: 15 }, HOY), () => M.contrapropuestaNuevo({ capital: 'x', costo_pct: 20, dias: 15 }, HOY),
      () => M.contrapropuestaNuevo({ capital: 1e5, costo_pct: 90, dias: 15 }, HOY), () => M.contrapropuestaNuevo({ capital: 1e5, costo_pct: 20, dias: 90 }, HOY),
      () => M.contrapropuestaNuevo({ capital: 1e5, costo_pct: -3, dias: 15 }, HOY), () => M.contrapropuestaNuevo({ capital: 1e5, costo_pct: 20, dias: 0 }, HOY),
      () => M.simularPrestamoRespaldado(-1, 3, {}, { fechaDesembolso: HOY }), () => M.simularPrestamoRespaldado(1e6, 99, {}, { fechaDesembolso: HOY }),
      () => M.simularPrestamoRespaldado(1e6, 3, {}, { fechaDesembolso: 'ayer' })
    ];
    let lanzaron = 0;
    casos.forEach((c, i) => {
      try { c(); } catch (e) {
        lanzaron++;
        P.ctx._e = e;
        const t = P.ev('loQueDijoElMotor(_e)');
        if (/\w_\w|\w\.\w+:|\[\d|se esperaba|YYYY/.test(t) || TECNICO.test(t)) malos.push(i + ' · ' + e.message + ' → ' + t);
      }
    });
    assert.ok(lanzaron >= 6, 'el motor ya no se niega a estos casos: la prueba no mide nada (' + lanzaron + ')');
    assert.deepEqual(malos, [], malos.join('\n'));
  });

  test('la nube, dicha como la diría una persona: qué pasó y qué hacer', () => {
    const P = abrirPanel();
    const dice = (e, t, q) => P.ev('motivoDeNube(' + JSON.stringify(e) + ',' + JSON.stringify(t) + ',' + JSON.stringify(q || '') + ')');
    [[404, '{"code":"PGRST202","message":"Could not find the function public.x(p_clave) in the schema cache"}'],
      [500, '{"message":"canceling statement due to statement timeout"}'], [400, 'permission denied for table socios'], [0, '']].forEach(([e, t]) => {
      const x = dice(e, t);
      assert.doesNotMatch(x, TECNICO);
      assert.doesNotMatch(x, /[a-z]_[a-z]|\b\d{3}\b|function|table|denied/i, x);
      assert.match(x, /Pídele a Claude|Vuelve a intentar/, 'no dice qué hacer: ' + x);
    });
    /* Y un motivo que es una seña del servidor no se pinta tal cual. */
    assert.equal(P.ev("motivoEnClaro('solo_gerente','No se pudo.')"), 'No se pudo.');
    assert.equal(P.ev("motivoEnClaro('permission denied for function x()','No se pudo.')"), 'No se pudo.');
    assert.equal(P.ev("motivoEnClaro('Ese celular ya es de otro asesor.','No se pudo.')"), 'Ese celular ya es de otro asesor.');
  });
});

/* ======================================================================== */
describe('EL ARNÉS: el barrido sí ve lo que tiene que ver', () => {
  test('caza los textos que había, y no se confunde con los comentarios', () => {
    ['Falta un paso: corre base/20261125b_x.sql', 'No cargó panel/mi-clave.js', 'Supabase respondió 500', 'Pégalo en el SQL Editor',
      'La nube contestó PGRST202', 'HTTP 503'].forEach(t => assert.match(t, TECNICO, t));
    ['Tu nube todavía no tiene encendida esta parte.', 'Abre tu cuenta de Supabase', 'Vuelve a intentar en un momento.'].forEach(t => assert.doesNotMatch(t, TECNICO, t));
    assert.doesNotMatch(limpiarJS("/* corre base/x.sql */ var a = 'hola'; // panel/mi-clave.js"), TECNICO);
    assert.match(limpiarJS("var a = 'corre base/x.sql'; // nada"), TECNICO);
    assert.doesNotMatch(limpiar('x.html', '<!-- base/x.sql --><p>hola</p>'), TECNICO);
    assert.deepEqual(frases('x.html', '<p>una frase que se lee</p>\n<script>var a="otra frase que se lee"; // y esta no se lee nunca\n</script>').map(x => x.texto),
      ['una frase que se lee', 'otra frase que se lee']);
  });
});
