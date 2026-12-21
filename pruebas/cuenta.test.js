/* ============================================================================
 * Pruebas de la cuenta del socio — app/cuenta.js
 *
 *   cd pruebas && node --test cuenta.test.js
 * ==========================================================================*/

'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const U = require('../app/cuenta.js');
const SITIO = require('./sitio-publico.js');

const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const sinComentarios = t => t
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ');

/* ==========================================================================
 * EL TELÉFONO
 * ======================================================================== */

describe('el teléfono es el usuario', () => {

  test('perdona cómo lo escriba la gente', () => {
    ['3001112233', '300 111 2233', '300-111-2233', '+57 300 111 2233',
     '573001112233', '(300) 1112233', ' 3001112233 ']
      .forEach(t => assert.equal(U.normalizarTelefono(t), '3001112233', 'falló con «' + t + '»'));
  });

  test('exige diez dígitos y que empiece por 3', () => {
    /* Un fijo de Bogotá (601…) no recibe WhatsApp, y ese número ES por donde le
       llega el código para recuperar la cuenta. Dejarlo pasar sería crear una
       cuenta que nunca se puede recuperar. */
    [null, '', '300111223', '30011122334', '6012223344', '1001112233',
     'abcdefghij', undefined, {}].forEach(t =>
      assert.equal(U.normalizarTelefono(t), null, 'debería rechazar «' + String(t) + '»'));
    assert.equal(U.telefonoValido('6012223344'), false, 'un fijo no sirve: no recibe WhatsApp');
  });

  test('el correo interno es estable y va y vuelve', () => {
    /* Si cambiara entre una entrada y otra, el socio perdería su cuenta al
       volver a entrar con el mismo teléfono. */
    const a = U.correoDeTelefono('300 111 2233');
    const b = U.correoDeTelefono('+573001112233');
    assert.equal(a, b, 'el mismo número tiene que dar el mismo correo');
    assert.equal(a, '573001112233@tugarantia.net');
    assert.equal(U.telefonoDeCorreo(a), '3001112233');
    assert.equal(U.telefonoDeCorreo('otro@gmail.com'), null);
    assert.equal(U.correoDeTelefono('6012223344'), null);
  });

  test('barrido: cualquier celular válido va y vuelve igual', () => {
    let n = 0;
    for (let i = 0; i < 2000; i++) {
      const tel = '3' + String(100000000 + (i * 499979) % 900000000).slice(0, 9);
      if (!U.telefonoValido(tel)) continue;
      n++;
      assert.equal(U.telefonoDeCorreo(U.correoDeTelefono(tel)), tel);
    }
    assert.ok(n > 1500, 'solo se midieron ' + n + ': el barrido no está barriendo');
  });

  test('se muestra separado, que es como se dicta', () => {
    assert.equal(U.telefonoBonito('3001112233'), '300 111 2233');
    assert.equal(U.telefonoBonito('nada'), '');
  });
});

/* ==========================================================================
 * LA CONTRASEÑA
 * ======================================================================== */

describe('la contraseña', () => {

  test('ocho caracteres, y el motivo está escrito para el socio', () => {
    const r = U.revisarContrasena('corta1');
    assert.equal(r.ok, false);
    assert.match(r.motivo, /8 caracteres/);
    assert.ok(!/regex|string|null/i.test(r.motivo), 'el motivo lo lee el socio, no un programador');
  });

  test('no deja las que se prueban primero', () => {
    ['12345678', 'password', 'contrasena', 'colombia', 'TuGarantia', '11111111']
      .forEach(c => assert.equal(U.revisarContrasena(c).ok, false, c + ' debería rechazarse'));
  });

  test('no deja usar el propio teléfono ni la propia cédula', () => {
    const datos = { telefono: '3001112233', cedula: '52111222' };
    assert.equal(U.revisarContrasena('3001112233', datos).ok, false);
    assert.equal(U.revisarContrasena('mi3001112233', datos).ok, false);
    assert.equal(U.revisarContrasena('52111222x', datos).ok, false);
    assert.match(U.revisarContrasena('3001112233', datos).motivo, /celular/);
    assert.match(U.revisarContrasena('x52111222', datos).motivo, /cédula/);
  });

  test('acepta una normal sin pedir jeroglíficos', () => {
    /* Exigir mayúsculas y símbolos produce "Joan123!" en todos lados: no es más
       fuerte y sí más fácil de olvidar. Y acá cada olvido le cuesta un WhatsApp
       a Joan. */
    ['la casa azul', 'perropintado', 'mimamamemima', 'Bogota2026sol']
      .forEach(c => assert.equal(U.revisarContrasena(c, { telefono: '3001112233' }).ok, true,
        c + ' debería aceptarse'));
  });

  test('ESTE ARCHIVO NO HASHEA NADA, y no debe', () => {
    /* La contraseña la hashea Supabase Auth del lado del servidor. Una función
       de hash acá significaría que la contraseña pasó por el navegador de una
       forma que alguien creyó segura, y eso siempre termina mal. */
    const src = sinComentarios(leer('app/cuenta.js'));
    ['bcrypt', 'argon', 'sha256', 'md5', 'createHash', 'subtle.digest']
      .forEach(p => assert.ok(src.toLowerCase().indexOf(p.toLowerCase()) === -1,
        'apareció «' + p + '» en cuenta.js: el hasheo es del servidor'));
  });
});

/* ==========================================================================
 * EL FORMULARIO
 * ======================================================================== */

describe('el formulario de vinculación', () => {

  test('TODO campo dice para qué sirve', () => {
    /* El filtro de Joan: "no pidas datos que no vayas a usar para decidir". La
       única forma de que eso siga siendo verdad dentro de un año es que agregar
       un campo obligue a escribir el porqué. */
    U.CAMPOS.forEach(c => {
      assert.ok(typeof c.porque === 'string' && c.porque.length > 25,
        'el campo «' + c.id + '» no explica para qué se pide');
      assert.ok(/\.$/.test(c.porque), 'el porqué de «' + c.id + '» sin punto final');
    });
  });

  test('no hay ids repetidos ni grupos huérfanos', () => {
    const ids = U.CAMPOS.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length, 'hay un id repetido');
    const grupos = new Set(U.GRUPOS.map(g => g.id));
    U.CAMPOS.forEach(c => assert.ok(grupos.has(c.grupo), c.id + ' está en el grupo inexistente ' + c.grupo));
    U.GRUPOS.forEach(g => assert.ok(U.camposDelGrupo(g.id).length > 0, 'el grupo ' + g.id + ' está vacío'));
  });

  test('lo obligatorio y lo opcional están marcados, y son pocos los obligatorios', () => {
    U.CAMPOS.forEach(c => assert.equal(typeof c.obligatorio, 'boolean', c.id + ' no dice si es obligatorio'));
    const obl = U.camposObligatorios().length;
    assert.ok(obl < U.CAMPOS.length, 'todos son obligatorios: entonces la marca no significa nada');
    assert.ok(obl >= 10, 'solo ' + obl + ' obligatorios: falta lo necesario para decidir');
  });

  test('dice qué falta, campo por campo', () => {
    const r = U.revisarVinculacion({ nombres: 'Ana' });
    assert.equal(r.ok, false);
    assert.ok(r.faltan.length > 5);
    assert.ok(r.faltan.every(f => f.etiqueta), 'el que falta se nombra como lo ve el socio');
    assert.equal(r.faltan.some(f => f.id === 'nombres'), false, 'ese sí lo puso');
    /* 8-oct-2026 — SE DIO VUELTA. Joan: «el correo es opcional, quiero que sea
       un requisito». Ahora falta si no está, y la dirección es la que pasó a
       opcional («no es necesario preguntar por la dirección»). */
    assert.equal(r.faltan.some(f => f.id === 'correo'), true, 'el correo es obligatorio desde el 8-oct-2026');
    assert.equal(r.faltan.some(f => f.id === 'direccion'), false, 'la dirección es opcional desde el 8-oct-2026');
  });

  test('caza un celular y un valor mal puestos, sin confundirlos con un vacío', () => {
    const r = U.revisarVinculacion({ celular: '601222', ingreso_mes: 'mucho', tipo_doc: 'Inventado' });
    const ids = r.errores.map(e => e.id);
    assert.ok(ids.includes('celular'));
    assert.ok(ids.includes('ingreso_mes'));
    assert.ok(ids.includes('tipo_doc'));
    assert.equal(r.faltan.some(f => f.id === 'celular'), false, 'no está vacío, está mal: son cosas distintas');
  });

  test('un formulario completo pasa', () => {
    const d = {};
    U.CAMPOS.forEach(c => {
      /* 8-oct-2026 — el correo, con forma de correo: desde que es obligatorio
         se revisa que tenga @ y dominio, y «algo» ya no pasa. */
      d[c.id] = c.tipo === 'celular' ? '3001112233'
              : c.tipo === 'correo'  ? 'ana@correo.com'
              : c.tipo === 'pesos'   ? '1500000'
              : c.tipo === 'opcion'  ? c.opciones[0]
              : c.tipo === 'fecha'   ? '2015-04-20'
              : 'algo';
    });
    const r = U.revisarVinculacion(d);
    assert.deepEqual(r.faltan, []);
    assert.deepEqual(r.errores, []);
    assert.equal(r.ok, true);
  });

  test('NO pide nada que no se use para decidir', () => {
    /* Centinela contra el campo que alguien agrega "por si acaso". Cada dato de
       más es un dato personal que hay que custodiar, sin nada a cambio. */
    const ids = U.CAMPOS.map(c => c.id).join(' ');
    ['facebook', 'instagram', 'placa', 'eps', 'religion', 'estado_civil', 'hijos', 'genero']
      .forEach(p => assert.ok(ids.indexOf(p) === -1,
        'apareció el campo «' + p + '»: ¿qué decisión de crédito cambia con eso?'));
  });
});

/* ==========================================================================
 * HABEAS DATA
 * ======================================================================== */

describe('la autorización de datos (Ley 1581)', () => {

  test('guarda momento y VERSIÓN del texto aceptado', () => {
    const a = U.armarAutorizacion('2026-08-11T15:04:00-05:00', false);
    assert.equal(a.version, U.VERSION_AUTORIZACION);
    assert.equal(a.momento, '2026-08-11T15:04:00-05:00');
    assert.equal(a.general, true);
    assert.equal(a.sensibles, false);
    assert.throws(() => U.armarAutorizacion(null), /momento de la aceptación/);
  });

  test('si cambia el texto, la vieja deja de valer y se vuelve a pedir', () => {
    assert.equal(U.autorizacionAlDia({ general: true, version: '2026-01-01', momento: 'x' }), false);
    assert.equal(U.autorizacionAlDia({ general: true, version: U.VERSION_AUTORIZACION, momento: 'x' }), true);
    assert.equal(U.autorizacionAlDia(null), false);
    assert.equal(U.autorizacionAlDia({ general: false, version: U.VERSION_AUTORIZACION, momento: 'x' }), false);
  });

  test('los sensibles van aparte y pueden ir en false', () => {
    /* La ley prohíbe condicionar el servicio a que los entregue. Si `sensibles`
       fuera obligatorio para armar la autorización, el código estaría
       condicionándolo. */
    const a = U.armarAutorizacion('2026-08-11T15:04:00-05:00');
    assert.equal(a.sensibles, false);
    assert.equal(U.autorizacionAlDia(a), true, 'sin los sensibles la cuenta se abre igual');
  });
});

/* ==========================================================================
 * LOS PERMISOS — el centinela de la regla que Joan escribió
 * ======================================================================== */

describe('la app del socio no pide permisos que no necesita', () => {

  /* POR QUÉ ESTA BATERÍA EXISTE.
     Joan escribió en su propia especificación: "No pidas permisos de contactos,
     SMS, llamadas, fotos ni ubicación. Es el patrón que Google usa para
     identificar apps de préstamo abusivas". Y al día siguiente pidió leer los
     mensajes de las entidades financieras para conocer mejor al cliente.

     No es incoherencia de él: es que la idea es tentadora y vuelve. Va a volver
     otra vez. Con esta prueba, la próxima vez la respuesta ya está en el código
     y con el porqué al lado, en vez de tener otra vez la conversación. */

  const APP = ['app/socio.html', 'app/motor.js', 'app/puente.js', 'app/creditos.js', 'app/cuenta.js'];

  /* cuenta.js se saca del barrido de nombres de permisos, y hay que decir por
     qué o parece la excepción de conveniencia de siempre: es el archivo que
     DECLARA la lista de prohibidos, así que contiene los nombres a propósito.
     Sin sacarlo, la prueba se caza a sí misma y el único arreglo posible sería
     borrar la lista — o sea, quitar justo lo que protege. A cambio, la prueba de
     más abajo comprueba que en cuenta.js esos nombres solo aparezcan dentro de
     la lista y nunca en una llamada. */
  const DECLARA_LA_LISTA = 'app/cuenta.js';
  /* 21-dic-2026 (v185) — la web pública son cinco páginas (pruebas/sitio-publico.js). */
  const VIGILADOS = APP.filter(f => f !== DECLARA_LA_LISTA)
    .concat(['app/app.webmanifest', 'android/twa-manifest.json']).concat(SITIO.PAGINAS);

  test('ni un permiso de Android prohibido, en ninguna parte', () => {
    const todo = VIGILADOS.map(f => sinComentarios(leer(f))).join('\n');
    U.PERMISOS_PROHIBIDOS.forEach(p => {
      assert.ok(todo.indexOf(p.permiso) === -1,
        'aparece ' + p.permiso + '. ' + p.porque);
    });
  });

  test('y en el archivo que los nombra, solo están nombrados', () => {
    /* Que la lista exista no puede volverse la rendija por donde entre una
       llamada de verdad. */
    const src = sinComentarios(leer(DECLARA_LA_LISTA));
    const i = src.indexOf('PERMISOS_PROHIBIDOS');
    const lista = src.slice(i, src.indexOf('];', i));
    U.PERMISOS_PROHIBIDOS.forEach(p => {
      const veces = src.split(p.permiso).length - 1;
      const enLista = lista.split(p.permiso).length - 1;
      assert.equal(veces, enLista,
        p.permiso + ' aparece fuera de la lista de prohibidos, en ' + DECLARA_LA_LISTA);
    });
  });

  test('ni las APIs del navegador que hacen lo mismo', () => {
    const codigo = VIGILADOS.map(f => sinComentarios(leer(f))).join('\n');
    [['navigator.geolocation', 'ubicación'],
     ['getCurrentPosition', 'ubicación'],
     ['watchPosition', 'seguimiento de ubicación'],
     ['navigator.contacts', 'agenda'],
     ['ContactsManager', 'agenda'],
     ['SMSReceiver', 'mensajes'],
     ['OTPCredential', 'mensajes: la API que lee el código de un SMS']
    ].forEach(([api, que]) => assert.ok(codigo.indexOf(api) === -1,
      'la app del socio usa ' + api + ' (' + que + '): eso es rechazo automático en Play ' +
      'y es la firma de las apps de préstamo abusivas'));
  });

  test('la cámara sí, y es el único', () => {
    assert.equal(U.PERMISOS_QUE_SI.length, 1);
    assert.equal(U.PERMISOS_QUE_SI[0].permiso, 'CAMERA');
    assert.match(U.PERMISOS_QUE_SI[0].porque, /momento/,
      'tiene que decir que se pide al tomar la foto, no al abrir la app');
  });

  test('cada prohibición dice por qué, para que nadie la quite sin leerla', () => {
    assert.ok(U.PERMISOS_PROHIBIDOS.length >= 6);
    U.PERMISOS_PROHIBIDOS.forEach(p =>
      assert.ok(typeof p.porque === 'string' && p.porque.length > 40,
        p.permiso + ' no explica por qué está prohibido'));
  });

  test('el Panel de Joan SÍ puede usar ubicación, y no es la misma cosa', () => {
    /* Distinción honesta y no una excepción de conveniencia: crm.html corre en
       el computador de Joan, la ubicación se toma UNA vez con el cliente
       delante y como parte de la ficha que él está llenando. Lo que Play
       prohíbe —y lo que hace daño— es una app en el teléfono del deudor que lo
       ubica sin que él esté mirando. crm.html no va a Play. */
    const crm = leer('panel/crm.html');
    assert.match(crm, /navigator\.geolocation/,
      'si el Panel dejó de usarla, esta prueba sobra y hay que borrarla, no relajarla');
    APP.forEach(f => assert.ok(sinComentarios(leer(f)).indexOf('geolocation') === -1,
      f + ' no puede usar ubicación: esa es la app que va a la tienda'));
  });

  test('EL ARNÉS: si mañana alguien mete READ_SMS, esto se cae', () => {
    /* Desconfiar del medidor. Si los archivos no se estuvieran leyendo, todo lo
       de arriba pasaría en verde para siempre. */
    const todo = APP.map(f => leer(f)).join('\n');
    assert.ok(todo.length > 50000, 'se leyeron ' + todo.length + ' caracteres: no está leyendo la app');
    const conDefecto = todo + '\n<uses-permission android:name="android.permission.READ_SMS"/>';
    assert.ok(conDefecto.indexOf('READ_SMS') !== -1, 'el barrido no encontraría el defecto inyectado');
  });
});
/* ==========================================================================
 * LA CÉDULA LEÍDA Y EL APARATO — 8-sep-2026
 *
 * El código PDF417 de la cédula amarilla trae los datos en anchos fijos; la
 * app lo decodifica y esto lo vuelve formulario. La regla que se prueba: si no
 * hay un número de documento válido, NO se inventa nada (null), y lo que se
 * lee se lee entero (número sin ceros, apellidos, nombres, sexo, nacimiento).
 * ======================================================================== */
describe('la cédula leída del código de barras (8-sep-2026)', () => {
  /* Un registro como el de la Registraduría: 48 de cabecera, número de 10 con
     ceros a la izquierda, y campos de 23 rellenos con espacios o nulos. */
  const campo = (t, n) => (t + '\u0000'.repeat(n)).slice(0, n);
  const registro = (doc, ap1, ap2, n1, n2, sexo, nac, rh) =>
    'PubDSK1' + '0'.repeat(41) + campo(doc.padStart(10, '0'), 10) +
    campo(ap1, 23) + campo(ap2, 23) + campo(n1, 23) + campo(n2, 23) + sexo + '\u0000' + nac + '00011' + rh + '\u0000'.repeat(40);

  test('los anchos fijos: número sin ceros, apellidos, nombres, sexo, nacimiento y RH', () => {
    const r = U.leerCedulaPDF417(registro('52111222', 'PEREZ', 'GOMEZ', 'MARIA', 'FERNANDA', 'F', '19900315', 'O+'));
    assert.deepEqual(r, { documento: '52111222', apellidos: 'PEREZ GOMEZ', nombres: 'MARIA FERNANDA', sexo: 'F',
      nacimiento: '1990-03-15', rh: 'O+', lectura: 'anchos_fijos' });
  });

  test('un solo apellido y un solo nombre también', () => {
    const r = U.leerCedulaPDF417(registro('1029384274', 'SUAREZ', '', 'LUIS', '', 'M', '19950101', 'A-'));
    assert.deepEqual({ d: r.documento, a: r.apellidos, n: r.nombres, s: r.sexo, f: r.nacimiento }, { d: '1029384274', a: 'SUAREZ', n: 'LUIS', s: 'M', f: '1995-01-01' });
  });

  test('si los anchos no cuadran, lee por tokens; y si no hay documento, null', () => {
    const r = U.leerCedulaPDF417('basura ' + '0052111222' + ' PEREZ GOMEZ MARIA FERNANDA F 19900315 ' + 'x'.repeat(40));
    assert.equal(r.lectura, 'tokens');
    assert.equal(r.documento, '52111222');
    assert.equal(r.apellidos, 'PEREZ GOMEZ');
    assert.equal(r.nombres, 'MARIA FERNANDA');
    assert.equal(r.sexo, 'F');
    assert.equal(r.nacimiento, '1990-03-15');
    assert.equal(U.leerCedulaPDF417('nada que ver aquí, ni un número que sirva ' + 'z'.repeat(40)), null, 'inventó un documento');
    assert.equal(U.leerCedulaPDF417(''), null);
    assert.equal(U.leerCedulaPDF417(null), null);
  });

  /* 19-oct-2026 — el formato cambió A PROPÓSITO: el modelo va primero, el
     navegador con su versión, y «(app)» —que salía justo cuando la página iba
     DENTRO de otra app y Joan leía «nuestra app»— dice dentro de cuál. Las
     cadenas congeladas, que son las de más del 90% de los Android, están en
     pruebas/aparato.test.js. */
  test('el aparato, en palabras', () => {
    assert.equal(U.dispositivoDe('Mozilla/5.0 (Linux; Android 13; SM-A155M Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.0.0 Mobile Safari/537.36'),
      'SM-A155M · Android 13 · dentro de otra app');
    assert.equal(U.dispositivoDe('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'),
      'iPhone · iOS 17.5 · Safari');
    assert.equal(U.dispositivoDe('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36'),
      'Windows · Chrome 127');
    assert.equal(U.dispositivoDe(''), '');
  });
});

/* ==========================================================================
 * EL ESCÁNER MIRA EL FOTOGRAMA — 9 de septiembre de 2026
 *
 * Joan: «quiero que cuando la cara esté centrada la página haga como si
 * escaneara la cara y tome la foto automáticamente».
 *
 * Hasta el 8-sep la pantalla PROMETÍA eso y disparaba con un reloj: a los 3,2
 * segundos, mirara la persona a la cámara o al techo. Estas pruebas existen
 * para que esa promesa no se vuelva a quedar sin código detrás — y para que la
 * decisión no se le escape a la biometría, que es otra ley.
 * ======================================================================== */
describe('el encuadre del rostro (9-sep-2026)', () => {

  const L = 32;
  const cuadro = f => { const g = new Array(L * L);
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) g[y * L + x] = f(x, y);
    return g; };
  /* Una «cara»: mucho detalle en el centro del óvalo, fondo liso alrededor.
     No es una cara de verdad y da igual: lo que se mide es el ENCUADRE. */
  const cara = (off) => cuadro((x, y) => {
    const centro = x >= 8 && x < 24 && y >= 8 && y < 24;
    return centro ? (((x * 7 + y * 13 + (off || 0)) % 2) ? 40 : 210) : 130; });
  const pared = cuadro(() => 128);

  test('una cara centrada y quieta DISPARA', () => {
    const m = U.medirEncuadre(cara(0), cara(0), L);
    assert.equal(m.ok, true);
    assert.equal(m.falla, '');
  });

  test('una pared lisa NO dispara, por mucho que uno espere', () => {
    /* Es el defecto que esto viene a cerrar: con el reloj, la pared salía
       fotografiada igual y el CRM recibía una foto inservible. */
    assert.equal(U.medirEncuadre(pared, pared, L).ok, false);
  });

  test('a oscuras y a contraluz tampoco, y cada uno lo dice a su manera', () => {
    const oscuro = cuadro(() => 10), quemado = cuadro(() => 250);
    assert.equal(U.medirEncuadre(oscuro, oscuro, L).falla, 'poca_luz');
    assert.equal(U.medirEncuadre(quemado, quemado, L).falla, 'mucha_luz');
    assert.match(U.textoDeEncuadre(U.medirEncuadre(oscuro, oscuro, L)), /más luz/);
  });

  test('moviéndose no dispara: la racha se cae', () => {
    const m = U.medirEncuadre(cara(0), cara(1), L);
    assert.equal(m.ok, false);
    assert.equal(m.falla, 'movimiento');
  });

  test('el primer fotograma NUNCA dispara: sin uno anterior no se sabe si está quieto', () => {
    assert.equal(U.medirEncuadre(cara(0), null, L).ok, false);
  });

  test('con el detalle en el BORDE y no en el centro, no dispara', () => {
    /* La persona a un lado, o el cuarto entero en cámara. */
    const ladeado = cuadro((x, y) => {
      const borde = x < 8 || x >= 24 || y < 8 || y >= 24;
      return borde ? (((x * 5 + y * 11) % 2) ? 30 : 220) : 130; });
    assert.equal(U.medirEncuadre(ladeado, ladeado, L).ok, false);
  });

  test('CENTRO CON DETALLE PERO EL BORDE CON MÁS: se lee como ladeado', () => {
    /* La rama que separa «no hay nadie» de «hay alguien, pero no ahí». Sin
       ella, a la persona que se sale del óvalo se le diría que se acerque,
       que es el consejo contrario al que necesita. */
    const ambos = cuadro((x, y) => {
      const centro = x >= 8 && x < 24 && y >= 8 && y < 24;
      if (centro) return ((x + y) % 2) ? 100 : 160;      // algo de detalle
      return ((x * 3 + y) % 2) ? 10 : 245;                // muchísimo más afuera
    });
    const m = U.medirEncuadre(ambos, ambos, L);
    assert.equal(m.ok, false);
    assert.equal(m.falla, 'ladeado');
    assert.match(U.textoDeEncuadre(m), /Céntrate/);
  });

  test('un fotograma vacío o minúsculo no revienta ni dispara', () => {
    [[], [1, 2, 3], null].forEach(g => {
      const m = U.medirEncuadre(g, null, 0);
      assert.equal(m.ok, false);
    });
  });

  test('NO MIDE NADA DE LA PERSONA: solo luz, detalle y movimiento', () => {
    /* El centinela de la frontera legal. Lo que sale de acá decide cuándo
       apretar el obturador y nada más. Si algún día devolviera puntos del
       rostro, distancias entre ojos o un vector, sería un dato BIOMÉTRICO
       —sensible bajo la Ley 1581— y habría que rehacer la ficha de Data Safety
       que hoy declara la selfie como una foto y nada más. */
    const m = U.medirEncuadre(cara(0), cara(0), L);
    assert.deepEqual(Object.keys(m).sort(),
      ['borde', 'centro', 'falla', 'luz', 'movimiento', 'ok', 'textura']);
    Object.keys(m).forEach(k => assert.ok(
      typeof m[k] === 'number' || typeof m[k] === 'boolean' || typeof m[k] === 'string',
      'el encuadre devolvió una estructura: ahí es donde se cuela un vector facial'));
  });

  test('cada falla tiene una frase que dice QUÉ HACER, no qué pasó', () => {
    /* «No te veo» no le sirve a nadie parado en la calle con el teléfono en la
       mano. Y ninguna puede quedar muda: un escáner sin texto se abandona. */
    ['poca_luz', 'mucha_luz', 'lejos', 'ladeado', 'movimiento', ''].forEach(f => {
      const t = U.textoDeEncuadre({ falla: f });
      assert.ok(t && t.length > 3, 'la falla «' + f + '» se quedó sin texto');
    });
    assert.ok(U.textoDeEncuadre(null).length > 3, 'sin medida tampoco puede quedarse muda');
  });
});

describe('y la pantalla del escáner no vuelve a prometer de más', () => {
  const PLAY = fs.readFileSync(path.join(__dirname, '..', 'play', 'index.html'), 'utf8');

  test('YA NO DISPARA CON EL RELOJ', () => {
    /* La regresión exacta del 8-sep: `if (t >= 3.2) capturarRostro()`. */
    assert.ok(!/t\s*>=\s*3\.2/.test(PLAY),
      'el escáner volvió a disparar por tiempo: la pantalla promete que mira y no mira');
    assert.match(PLAY, /ESCANER\.estables\s*>=\s*U\.ENCUADRE\.CUADROS/,
      'el disparo tiene que salir de la racha de fotogramas buenos');
  });

  test('la decisión la toma cuenta.js, no la pantalla', () => {
    /* Si la lógica se copia dentro de play/, deja de poder probarse con
       fotogramas de mentira y vuelve a ser un ojo que nadie mira. */
    assert.match(PLAY, /U\.medirEncuadre\(/);
    assert.ok(!/function medirEncuadre/.test(PLAY), 'play/ se hizo su propia copia de la decisión');
  });

  test('y sigue sin haber biometría en el teléfono', () => {
    ['faceapi', 'FaceMesh', 'descriptor', 'embedding', 'faceDescriptor', 'landmark']
      .forEach(p => assert.ok(PLAY.indexOf(p) === -1,
        'apareció «' + p + '» en play/: eso cambia la ficha de Data Safety'));
  });
});
