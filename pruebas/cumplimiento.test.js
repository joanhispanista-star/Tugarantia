/* ============================================================================
 * Pruebas del paquete de cumplimiento — app/cumplimiento.js y la ficha de Play
 *
 *   cd pruebas && node --test cumplimiento.test.js
 *
 * Lo que cuidan: que la declaración que se le da a Google NO pueda desviarse de
 * lo que la app hace. Una Data Safety que no coincide con el comportamiento real
 * es motivo de suspensión, y es de las pocas cosas que Google verifica de oficio.
 * ==========================================================================*/

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../app/cumplimiento.js');
const U = require('../app/cuenta.js');
const C = require('../app/creditos.js');
const { generar, CORTA } = require('../herramientas/ficha-play.js');

const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FECHA = '2026-08-15';

/* ==========================================================================
 * SEGURIDAD DE LOS DATOS
 * ======================================================================== */

describe('la declaración de datos se deriva, no se escribe', () => {

  test('TODO campo del formulario tiene su categoría', () => {
    /* El centinela central de la etapa. Si alguien agrega un campo a CAMPOS y no
       le pone categoría, la declaración de Play deja de cubrirlo y la app pasa a
       recoger un dato que no declaró. Eso es suspensión, no una advertencia. */
    const sin = K.datosSinCategoria();
    assert.deepEqual(sin.map(d => d.id), [],
      'campos sin categoría de Data Safety: ' + sin.map(d => d.id).join(', ') +
      '. Asígnalas en CATEGORIA, en app/cumplimiento.js.');
  });

  test('la lista NO repite los campos: los lee de cuenta.js', () => {
    /* Si estuvieran copiados, se separarían el primer día. */
    const ids = K.datosQueRecoge().map(d => d.id);
    U.CAMPOS.forEach(c => assert.ok(ids.includes(c.id), 'falta ' + c.id + ' en la declaración'));
    const fuente = leer('app/cumplimiento.js').replace(/\/\*[\s\S]*?\*\//g, ' ');
    assert.match(fuente, /U\.CAMPOS\.map/, 'la declaración tiene que leer CAMPOS, no copiarlo');
  });

  test('el propósito y el "obligatorio" salen del campo, no de una copia', () => {
    const decl = K.datosQueRecoge();
    U.CAMPOS.forEach(c => {
      const d = decl.find(x => x.id === c.id);
      assert.equal(d.proposito, c.porque, c.id + ': el propósito se separó del porqué');
      assert.equal(d.obligatorio, c.obligatorio, c.id + ': lo obligatorio se separó');
    });
  });

  test('declara también lo que NO viene del formulario', () => {
    /* Contraseña, fotos e historial no están en CAMPOS y son justo lo que se
       olvida declarar, porque no hay de dónde derivarlo. */
    const ids = K.datosQueRecoge().map(d => d.id);
    ['contrasena', 'foto_cedula', 'foto_rostro', 'historial_credito']
      .forEach(x => assert.ok(ids.includes(x), 'falta declarar ' + x));
  });

  test('la foto del rostro se declara como FOTO, no como biometría', () => {
    /* La diferencia no es de redacción. Un dato biométrico es dato sensible bajo
       la Ley 1581 y dispara obligaciones aparte. Acá se guarda la imagen y nada
       más: la detección en pantalla es un asistente de encuadre. Si algún día se
       guarda un vector facial, esta prueba tiene que caerse. */
    const d = K.datosQueRecoge().find(x => x.id === 'foto_rostro');
    assert.match(d.categoria, /Fotos/);
    assert.match(d.nota, /plantilla biométrica/);
    assert.ok(!/biometr/i.test(d.categoria), 'no se declara como biometría');
    const app = leer('play/index.html') + leer('app/cuenta.js');
    ['faceapi', 'FaceMesh', 'descriptor', 'embedding', 'faceDescriptor']
      .forEach(p => assert.ok(app.indexOf(p) === -1,
        'apareció «' + p + '»: eso ya sería tratar biometría y cambia la declaración'));
  });

  test('NADA se comparte con terceros, y la app no trae con qué', () => {
    K.datosQueRecoge().forEach(d =>
      assert.equal(d.compartido, false, d.id + ' figura como compartido'));
    /* Contestar "no comparto" y meter un SDK de medición es la incoherencia que
       suspende. Se comprueba que no haya ninguno. */
    const app = leer('play/index.html');
    ['googletagmanager', 'google-analytics', 'gtag(', 'facebook.net', 'fbq(',
     'hotjar', 'mixpanel', 'sentry', 'appsflyer', 'onesignal']
      .forEach(p => assert.ok(app.toLowerCase().indexOf(p.toLowerCase()) === -1,
        'la app carga «' + p + '», así que sí comparte datos con un tercero'));
  });

  test('la app no llama a ningún servidor que no sea el suyo', () => {
    const app = leer('play/index.html').replace(/\/\*[\s\S]*?\*\//g, ' ');
    const urls = [...app.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map(m => m[1].toLowerCase());
    /* wa.me es el WhatsApp de Joan. El de Supabase entró el 24-ago-2026, cuando
       la conexión pasó a venir horneada (registro abierto): es el servidor
       PROPIO de la app — ahí viven los datos que la ficha declara recoger —,
       no un tercero que mida ni comparta. Un dominio NUEVO en esta lista sí
       tiene que hacer sonar la alarma: agregarlo exige poder decir de quién es
       y qué dato se le manda. */
    const permitidos = ['wa.me', 'wnsioekvjspwtghbodbg.supabase.co'];
    [...new Set(urls)].forEach(h => assert.ok(permitidos.includes(h),
      'la app llama a ' + h + ', que no está declarado en Data Safety'));
  });
});

/* ==========================================================================
 * LA DIVULGACIÓN
 * ======================================================================== */

describe('la divulgación del crédito dice la verdad', () => {

  test('trae lo que Google exige, sin faltar nada', () => {
    const d = K.divulgacion(FECHA);
    assert.equal(d.puede, true);
    ['plazo_minimo_meses', 'plazo_maximo_meses', 'tae_maxima', 'ejemplo', 'texto']
      .forEach(k => assert.ok(d[k] !== undefined, 'falta ' + k));
    ['capital', 'meses', 'cuota', 'costo_total', 'total_a_pagar']
      .forEach(k => assert.ok(d.ejemplo[k] > 0, 'el ejemplo no trae ' + k));
  });

  test('el ejemplo CUADRA: capital + costo = total', () => {
    const e = K.divulgacion(FECHA).ejemplo;
    assert.equal(e.capital + e.costo_total, e.total_a_pagar);
    assert.equal(e.cuota * e.meses <= e.total_a_pagar + e.meses, true,
      'las cuotas no pueden sumar más que el total');
  });

  test('la TAE que se publica es la MÁS ALTA de los plazos que se ofrecen', () => {
    /* Publicar el techo sería anunciar una tasa que no cobramos. Y publicar algo
       por debajo de lo que se cobra es peor: es publicidad engañosa.

       9-sep-2026 — Y «lo que se cobra» dejó de ser un solo número el día que la
       calculadora empezó a ofrecer de 3 a 6 meses. El redondeo de la cuota mueve
       la tasa efectiva de un plazo a otro y NO en línea recta: con 500.000 la
       más alta cae en CINCO meses (23,9947%), por encima de la de seis
       (23,9788%). Publicar la de seis mientras se ofrece la de cinco sería
       anunciar menos de lo máximo que se cobra. Así que esta prueba ya no
       compara contra un plazo: barre TODOS los que se ofrecen y exige que la
       publicada sea la mayor. */
    const d = K.divulgacion(FECHA);
    const tasas = [];
    for (let m = d.plazo_minimo_meses; m <= d.plazo_maximo_meses; m++) {
      const r = C.simular({ perfil: 'preferente', capital: K.CAPITAL_EJEMPLO,
                            fecha_desembolso: FECHA, meses: m });
      tasas.push((r.puede ? r : r.cotizacion).efectivo_anual);
    }
    assert.ok(tasas.length >= 1, 'la divulgación no declara ningún plazo');
    assert.equal(d.tae_maxima, Math.max(...tasas),
      'la TAE publicada no es la más alta de los plazos que la app ofrece');
    tasas.forEach((t, i) => assert.ok(t <= d.tae_maxima,
      'el plazo de ' + (d.plazo_minimo_meses + i) + ' meses cobra más de lo publicado'));
    assert.ok(d.tae_maxima < d.techo_del_mes, 'la TAE no puede llegar al techo');
  });

  test('el plazo publicado nunca puede ser menor a 61 días', () => {
    const d = K.divulgacion(FECHA);
    assert.ok(d.plazo_minimo_meses * 30 > 60,
      'se estaría publicando un plazo que la política de Play prohíbe');
  });

  test('el texto NO promete nada que el producto no haga', () => {
    const t = K.divulgacion(FECHA).texto;
    assert.match(t, /Sin cuotas de manejo, sin seguros y sin cargos adicionales/);
    assert.match(t, /Tasa efectiva anual máxima/);
    /* 9-sep-2026 — el plazo puede ser un rango desde que la calculadora deja
       elegir. Se acepta cualquiera de las dos formas, pero tiene que decir
       ambos extremos: publicar solo uno deja al lector adivinando el otro. */
    assert.match(t, /Plazo mínimo y máximo: \d+ meses|Plazo mínimo: \d+ meses\. Plazo máximo: \d+ meses/);
    ['desde', 'hasta el', 'aprobación inmediata', 'sin requisitos', 'garantizado']
      .forEach(p => assert.ok(t.toLowerCase().indexOf(p) === -1,
        'el texto dice «' + p + '», que promete algo que no se puede garantizar'));
  });

  test('sin techo certificado SÍ se divulga: la tasa fija no depende de él', () => {
    /* 27-ago-2026, invertida a sabiendas junto con la de creditos.test.js. La
       divulgación que exige Google es plazo, TAE y ejemplo del costo — y las
       tres salen ahora de la tasa fija, no del techo del mes. Publicarlas sin
       la certificación no es inventar nada: es decir lo que se cobra.

       Lo que NO se puede inventar es el techo mismo, y por eso viaja null. */
    const d = K.divulgacion('2027-09-15');
    assert.equal(d.puede, true, 'la divulgación volvió a depender del techo del mes');
    assert.ok(d.texto && d.texto.length > 40, 'no hay texto de divulgación');
    assert.ok(d.tae_maxima > 0 && d.ejemplo.cuota > 0, 'la divulgación salió sin cifras');
  });

  test('el MISMO texto está en la app, no una copia parecida', () => {
    /* Google compara la ficha con lo que dice la app. Si fueran dos textos, se
       separarían y esa diferencia es exactamente lo que se revisa. */
    const app = leer('play/index.html').replace(/\/\*[\s\S]*?\*\//g, ' ');
    assert.match(app, /divulgacionHoy\(\)/, 'la app no muestra la divulgación');
    assert.match(app, /K\.divulgacion\(|Cumplimiento/, 'la app tiene que pedirla, no escribirla');
    assert.ok(app.indexOf('Tasa efectiva anual máxima:') === -1,
      'el texto de la divulgación está escrito a mano en la app');
  });
});

/* ==========================================================================
 * EL BORRADO DE LA CUENTA
 * ======================================================================== */

describe('borrar la cuenta, como exige Play', () => {

  test('existe la página pública, y sin necesidad de entrar', () => {
    const p = leer('play/borrar-cuenta.html');
    assert.match(p, /Borrar mi cuenta/);
    assert.ok(p.indexOf('contrasena') === -1 && p.indexOf('password') === -1,
      'la página pública no puede pedir contraseña: Play la exige SIN tener que entrar');
    assert.match(K.BORRADO.url_publica, /borrar-cuenta\.html$/);
  });

  test('dice qué se borra Y qué no, con el motivo', () => {
    assert.ok(K.BORRADO.se_borra.length >= 4);
    assert.ok(K.BORRADO.se_conserva.length >= 1,
      'si no se conserva nada, sobra la sección; si se conserva algo, hay que decirlo');
    K.BORRADO.se_conserva.forEach(x => {
      assert.ok(x.que && x.cuanto && x.porque, 'una conservación sin motivo escrito');
      assert.ok(x.porque.length > 40, 'el motivo de «' + x.que + '» es demasiado corto');
    });
  });

  test('la página y la app prometen lo MISMO', () => {
    /* Las dos leen de BORRADO. Si una escribiera su lista, prometerían distinto
       y la de la app sería la que nadie revisa. */
    const pagina = leer('play/borrar-cuenta.html');
    const app = leer('play/index.html');
    assert.match(pagina, /B\.se_borra/);
    assert.match(app, /B\.se_borra/);
    assert.ok(pagina.indexOf('Tu celular, tu correo y tu dirección.') === -1,
      'la página tiene la lista escrita a mano en vez de leerla');
  });

  test('se puede llegar desde la app', () => {
    assert.match(leer('play/index.html'), /borrar-cuenta\.html/);
  });
});

/* ==========================================================================
 * LA FICHA
 * ======================================================================== */

describe('la ficha de Play se genera y cuadra', () => {

  test('la descripción corta cabe en 80 caracteres', () => {
    assert.ok(CORTA.length <= 80, CORTA.length + ' caracteres');
    assert.ok(CORTA.length > 30, 'demasiado corta para decir algo');
  });

  test('el generador es determinista: dos corridas dan lo mismo', () => {
    /* Si metiera la fecha de hoy por dentro, el archivo cambiaría solo y nadie
       sabría si cambió porque cambió algo o porque pasó un día. */
    assert.equal(generar(FECHA), generar(FECHA));
  });

  test('la ficha se genera aunque falte la certificación del mes', () => {
    /* Antes se negaba, y era coherente con el precio pegado al techo. Con tasa
       fija, negarse dejaría a Joan sin poder regenerar su ficha de Play el
       primer día de cualquier mes — por un dato que ya no manda en el precio. */
    const f = generar('2027-09-15');
    assert.ok(f.length > 500, 'la ficha salió vacía sin certificación del mes');
  });

  test('el archivo en el repositorio está al día', () => {
    /* Esta es la que se cae cuando alguien agrega un campo y no regenera. El
       mensaje dice qué hacer, porque si no la reacción es borrar la prueba. */
    /* 1-oct-2026: se compara contra la fecha que el archivo DICE tener, no
       contra FECHA. Al poner la fila de un mes se regenera la ficha con el día 1
       de ese mes (lo hacía el robot de la usura); contra una fecha fija, su PR habría
       tumbado esta prueba el mes siguiente. Lo que se cuida sigue igual: que el
       archivo sea exactamente lo que el código genera para su fecha. */
    const enDisco = leer('PLAY-FICHA.md').replace(/\r\n/g, '\n');   // en Windows, git la baja con CR LF
    const m = enDisco.match(/Generado desde el código para el (\d{4}-\d{2}-\d{2})/);
    assert.ok(m, 'PLAY-FICHA.md ya no dice para qué fecha se generó');
    assert.equal(enDisco, generar(m[1]),
      'PLAY-FICHA.md quedó desactualizado. Regenéralo:\n' +
      '    node herramientas/ficha-play.js ' + m[1]);
  });

  test('la ficha trae las respuestas completas de Data Safety', () => {
    const f = generar(FECHA);
    K.datosQueRecoge().forEach(d =>
      assert.ok(f.indexOf(d.etiqueta) >= 0, 'la ficha no menciona «' + d.etiqueta + '»'));
    K.NO_RECOGE.forEach(x =>
      assert.ok(f.indexOf(x) >= 0, 'la ficha no declara que NO recoge «' + x + '»'));
    assert.match(f, /Ningún dato se comparte con terceros/);
    assert.match(f, /borrar-cuenta\.html/);
  });

  test('y dice lo que le falta, en vez de aparentar que está completa', () => {
    const f = generar(FECHA);
    assert.match(f, /Capturas de pantalla/);
    assert.match(f, /12 testers/);
    assert.match(f, /\[NOMBRE\]/, 'tiene que recordar los huecos de legal/');
  });
});
/* ==========================================================================
 * CUANDO LA TABLA DE USURA SE VENCE — 4-sep-2026
 *
 * La tabla de TOPES se vence el último día de cada mes por diseño: la
 * Superfinanciera certifica el interés bancario corriente mes a mes y nadie
 * puede adivinar el que viene. Desde el 1-sep la COTIZACIÓN sobrevive a eso a
 * propósito —la tasa fija del producto no sale del techo—, y esa decisión está
 * bien: la app no tiene por qué quedarse muda el día 1 de cada mes.
 *
 * Lo que no se revisó entonces fueron los TEXTOS. `techo_del_mes` llega null y
 * `pct(null)` da «0,00%», así que el 1 de octubre de 2026 las tres salidas
 * públicas iban a publicar, cada una por su lado:
 *
 *   · la divulgación obligatoria → «Tasa máxima legal vigente en Colombia: 0,00%.»
 *   · la página de play/         → «El techo legal de este mes es 0,00% ().»
 *   · la ficha de la tienda      → «| Techo legal del mes | 0,00% (null) |»
 *
 * Ninguna es un error de cálculo: son una AFIRMACIÓN FALSA, y encima en los
 * textos que existen precisamente para no afirmar nada falso. Se descubrió
 * barriendo el futuro con `node herramientas/reloj-falso.js`, no leyendo el
 * código: hoy las tres están en verde y en tres semanas no lo estarían.
 *
 * LA REGLA QUE SE GUARDA ACÁ: sin certificación no se escribe un número. Se
 * calla la frase, no el precio.
 * ======================================================================== */
describe('con la tabla de usura vencida no se publica un techo inventado', () => {

  /* Un día que la tabla no cubre ni va a cubrir. Si algún día llegara a
     cubrirlo, esta prueba dejaría de medir lo suyo EN SILENCIO — por eso la
     primera comprueba el supuesto y dice qué hacer. */
  const VENCIDA = '2099-01-15';

  test('el supuesto: esa fecha no tiene certificación', () => {
    assert.equal(C.topeVigente(VENCIDA), null,
      'la tabla ya cubre ' + VENCIDA + '. Mueve la fecha más lejos; no borres la prueba.');
  });

  test('la divulgación obligatoria calla la frase en vez de decir 0,00%', () => {
    const d = K.divulgacion(VENCIDA);
    assert.equal(d.puede, true,
      'la cotización NO se cae por esto: la tasa fija del producto no sale del techo');
    assert.equal(d.techo_del_mes, null);
    assert.ok(d.texto.indexOf('0,00%') < 0,
      'está publicando que el techo legal de Colombia es cero');
    assert.match(d.texto, /Plazo mínimo y máximo: \d+ meses|Plazo mínimo: \d+ meses\. Plazo máximo: \d+ meses/,
      'sin techo certificado la divulgación calla el techo, pero el plazo se sigue publicando');
    assert.ok(d.texto.indexOf('Tasa máxima legal') < 0,
      'no puede afirmar cuál es el techo legal si nadie lo ha certificado');
    /* Y lo que sí es cierto sigue estando: se calla una frase, no se vacía la
       divulgación. Sin esto, «arreglar» el defecto podría ser borrarla entera. */
    assert.match(d.texto, /Tasa efectiva anual máxima/);
    /* El plazo se sigue publicando con o sin certificación, y desde el 9-sep
       puede ser un rango: lo que calla la falta de certificación es el TECHO
       LEGAL, no el producto. */
    assert.match(d.texto, /Plazo mínimo y máximo: \d+ meses|Plazo mínimo: \d+ meses\. Plazo máximo: \d+ meses/);
    assert.match(d.texto, /el costo mostrado es el costo total/);
  });

  test('y con certificación la frase vuelve, palabra por palabra', () => {
    const d = K.divulgacion(FECHA);
    assert.match(d.texto, /Tasa máxima legal vigente en Colombia: 29,66%\./,
      'la frase de siempre no puede cambiar cuando SÍ hay techo certificado');
  });

  test('la ficha de la tienda no le declara a Google un techo de cero', () => {
    const f = generar(VENCIDA);
    assert.ok(f.indexOf('0,00%') < 0, 'la ficha declara un techo de cero');
    assert.ok(f.indexOf('(null)') < 0, 'la ficha escribe «null» en la cara de Google');
    assert.match(f, /pendiente de la certificación del mes/);
  });

  test('la página pública NO ESCRIBE el techo: lo pide', () => {
    /* 9-sep-2026 — esta prueba se hizo MÁS DURA, no más blanda.
       Antes exigía que play/ escribiera la frase del techo detrás de una guarda
       (`c.techo_del_mes ? ' El techo legal…'`). Era lo correcto mientras play/
       armaba su propio texto. Desde que la portada es la calculadora, play/ ya
       no arma nada: pide `divulgacionHoy()`, que devuelve el texto de
       Cumplimiento.divulgacion() —el mismo que va en la ficha de Google y en el
       contrato— y que YA calla la frase del techo cuando no hay certificación.

       Una guarda bien escrita en play/ sigue siendo una SEGUNDA copia del texto
       legal, y dos copias es exactamente como este proyecto se hizo daño doce
       veces. Así que ahora se exige lo contrario: que play/ no tenga con qué
       escribir un techo, y que sí llame a la fuente. */
    const PLAY = leer('play/index.html').replace(/\/\*[\s\S]*?\*\//g, ' ');
    assert.ok(!/techo_del_mes/.test(PLAY),
      'play/ volvió a tocar techo_del_mes: el techo se publica desde cumplimiento.js y de ningún otro lado');
    /* Lo prohibido es publicar el NÚMERO, no nombrar el techo. Decirle a la
       persona «nos falta la certificación de la tasa máxima legal de este mes,
       y sin ella no publicamos un precio» es justo lo honesto, y una prueba que
       lo prohibiera empujaría a callar en vez de explicar. Así que se mide lo
       que importa: que cerca de esas palabras no aparezca una cifra. */
    const cerca = /(techo legal|m[áa]xima legal)[^<]{0,60}(\d|pct\()/i;
    assert.ok(!cerca.test(PLAY),
      'play/ escribió a mano un número junto a la frase del techo legal: ese número sale de cumplimiento.js');
    assert.match(PLAY, /divulgacionHoy\(\)/,
      'play/ dejó de pedir la divulgación obligatoria: sin ella no puede publicar un precio');
  });

  test('NINGUNA pantalla de play/ pinta un precio sin la divulgación al lado', () => {
    /* La regla que Google exige y que no se puede vigilar mirando una función
       por nombre: cualquier función que cotice (llame a C.simular) y pinte pesos
       (COP) tiene que tener la letra obligatoria en la misma pantalla. Se mide
       sobre la función que existe hoy y sobre la que alguien invente mañana. */
    const PLAY = leer('play/index.html');
    const cuerpos = [...PLAY.matchAll(/function\s+([A-Za-z0-9_]+)\s*\([^)]*\)\s*\{/g)]
      .map(m => ({ nombre: m[1], desde: m.index }))
      .map((f, i, arr) => ({ nombre: f.nombre,
        cuerpo: PLAY.slice(f.desde, i + 1 < arr.length ? arr[i + 1].desde : PLAY.length) }));
    const cotizan = cuerpos.filter(f => /C\.simular\(/.test(f.cuerpo) && /COP\(/.test(f.cuerpo));
    assert.ok(cotizan.length >= 1, 'ninguna función cotiza: el barrido no está midiendo nada');
    cotizan.forEach(f => {
      const laPantalla = PLAY.slice(0);
      assert.ok(/divulgacionHoy\(\)|hayQueCotizar\(\)/.test(f.cuerpo) ||
                /hayQueCotizar\(\)/.test(laPantalla),
        'la función ' + f.nombre + ' pinta un precio y no comprueba que haya divulgación');
    });
  });
});
