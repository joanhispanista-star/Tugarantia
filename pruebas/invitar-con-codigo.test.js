/* ============================================================================
 * INVITAR CON CÓDIGO: EL MOTOR, EL PUENTE Y LO QUE DICE LA APP — 25-nov-2026
 *
 *   node --test pruebas/invitar-con-codigo.test.js
 *
 * Joan (24-nov): un código por cliente, $50.000 de cupo para el que llega con
 * él, y ver en el CRM quién invitó a quién. Las reglas que aquí se vigilan:
 *
 *   · los $50.000 se SUMAN al cupón de sus datos sin pasar de $100.000, el
 *     techo (26-nov, «Sí, que sumen»; antes era el mayor de los dos), y solo
 *     si Joan los activó en la ficha; sin código nada cambia, peso a peso;
 *   · ninguna pantalla dice «+X» de un dato que el techo se traga;
 *   · el descuento de quien invita: 5.000 con un primer crédito menor de
 *     100.000, y 10.000 desde ahí;
 *   · quien invita no ve nombres ni si pagaron, y ninguna frase habla de
 *     ganar, plata o ahorro.
 * La base va aparte: pruebas/invitar-con-codigo-postgres.test.js.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const LEER = f => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const M = require('../app/motor.js');
const P = require('../app/puente.js');
const I = require('../app/invitar.js');

/* Lo de un cliente de mostrador: nombre, cédula, celular y WhatsApp = 20.000. */
const POCO = { nombre: 'Marta', cedula: '1', celular: '3101110001', whatsapp: true };

describe('el motor: los $50.000 del código se suman a sus datos, sin pasar de $100.000', () => {
  test('sin código, todo igual; con código, sus datos más 50.000, sin pasar del techo', () => {
    assert.equal(M.CUPO_POR_CODIGO, 50000);
    assert.equal(M.partesDeGarantia({ datos: POCO }).cupon, 20000);
    assert.equal(M.partesDeGarantia({ datos: POCO, cupo_por_codigo: 0 }).cupon, 20000);
    assert.equal(M.partesDeGarantia({ datos: POCO, cupo_por_codigo: 50000 }).cupon, 70000, 'tomó el mayor en vez de sumar');
    const todo = {}; M.DATOS_KYC.forEach(d => { todo[d.id] = 'x'; });
    assert.equal(M.partesDeGarantia({ datos: todo, cupo_por_codigo: 50000 }).cupon, 100000, 'pasó del techo');
    assert.equal(M.CUPON_KYC_MAXIMO, 100000);
    /* La tabla que vio Joan el 25-nov (RECETA-INVITAR §3): [sus datos, el cupón, lo que pone el código]. */
    [[18000, 68000, 50000], [42000, 92000, 50000], [50000, 100000, 50000], [80000, 100000, 20000], [90000, 100000, 10000], [100000, 100000, 0]]
      .forEach(([datos, total, codigo]) => assert.deepEqual(M.cuponConCodigo(datos, 50000), { total, datos, codigo }, String(datos)));
    assert.deepEqual(M.cuponConCodigo(30000, 0), { total: 30000, datos: 30000, codigo: 0 });
    assert.deepEqual(M.cuponConCodigo(30000), { total: 30000, datos: 30000, codigo: 0 });
    assert.throws(() => M.cuponConCodigo(-1, 50000));
    assert.throws(() => M.cuponConCodigo(20000, -1));
  });

  test('ningún archivo dice ya que se toma el mayor', () => {
    ['app/motor.js', 'app/puente.js', 'app/socio.html', 'app/pista-niveles.js', 'app/invitar.js', 'play/index.html', 'panel/crm.html', 'panel/invitaciones-crm.js'].forEach(f =>
      assert.doesNotMatch(LEER(f), /se toma el mayor|el mayor, no la suma|cuando tus datos pasen de|cuando sus datos pasen de|todavía no pasa de los/i, f));
  });

  test('es garantía PRESTADA: entra al cupo, no respalda el préstamo con garantía', () => {
    const g = M.desglosarGarantia({ datos: POCO, cupo_por_codigo: 50000 });
    assert.equal(g.prestada, 70000); assert.equal(g.ganada, 0); assert.equal(g.total, 70000); assert.equal(g.base_cupo, 70000);
    assert.equal(M.maximoRespaldado({ datos: POCO, cupo_por_codigo: 50000 }), 0);
  });

  test('lo que de verdad sube un dato: su valor mientras quepa, lo que quepa cerca del techo, y nada en él', () => {
    const selfie = { foto_selfie: true };                    // 18.000
    const casi = Object.assign({}, POCO, { referencia: 'x', foto_cedula_frente: true });  // 40.000
    assert.equal(M.loQueSubenLosDatos(POCO, selfie, 0), 18000);
    const lleno = Object.assign({}, casi, { ciudad: 'x', direccion: 'x' });   // 50.000
    assert.equal(M.loQueSubenLosDatos(POCO, selfie, 50000), 18000, '20.000 + 50.000 + 18.000 = 88.000: cabe entera');
    assert.equal(M.loQueSubenLosDatos(casi, selfie, 50000), 10000, '40.000 + 50.000 = 90.000: la selfie solo cabe con 10.000');
    assert.equal(M.loQueSubenLosDatos(lleno, selfie, 50000), 0, 'con 50.000 de datos ya está en 100.000: prometería +18.000');
    assert.equal(M.loQueSubenLosDatos(casi, {}, 50000), 0);
    assert.equal(M.loQueSubenLosDatos(casi, { foto_selfie: '' }, 0), 0, 'un dato vacío no sube');
    /* Y es exactamente lo que cambia el cupón de verdad, dato por dato, lejos, cerca y en el techo. */
    [POCO, casi, lleno].forEach(base => M.DATOS_KYC.forEach(d => [0, 50000].forEach(c => {
      const con = Object.assign({}, base, { [d.id]: 'x' });
      const antes = M.partesDeGarantia({ datos: base, cupo_por_codigo: c }).cupon;
      const despues = M.partesDeGarantia({ datos: con, cupo_por_codigo: c }).cupon;
      assert.equal(M.loQueSubenLosDatos(base, { [d.id]: 'x' }, c), despues - antes, d.id + ' con código ' + c);
    })));
  });

  test('el descuento de quien invita va por el primer crédito, no por el que más sirva', () => {
    assert.equal(M.cuponPorInvitado(0), 0);
    assert.equal(M.cuponPorInvitado(50000), 5000);
    assert.equal(M.cuponPorInvitado(99999), 5000);
    assert.equal(M.cuponPorInvitado(100000), 10000);
    assert.equal(M.cuponPorInvitado(500000), 10000, 'más crédito no da más descuento: nadie gana por que el otro pida más');
    assert.throws(() => M.cuponPorInvitado(-1));
  });
});

describe('el puente: solo si Joan lo activó', () => {
  const cliente = inv => Object.assign({ id: 's1', numero: 7, nombre: 'Marta', cedula: '1', telefono: '3101110001', whatsappIgual: true }, inv ? { invitacion: inv } : {});
  const db = s => ({ socios: [s], prestamos: [], respaldados: [], config: {} });

  test('sin invitación, o sin activar, no viaja nada: la entrada es la de siempre', () => {
    [undefined, { codigo: 'LAURA-7K2M' }, { codigo: 'LAURA-7K2M', activa: false }, { codigo: 'LAURA-7K2M', activa: 'true' }, 'x'].forEach(inv => {
      const s = cliente(inv), e = P.entradaGarantia(db(s), s);
      assert.equal('cupo_por_codigo' in e, false, JSON.stringify(inv));
      assert.equal(P.cupoPorCodigoDe(s), 0);
      assert.equal(P.migrarSocio(db(s), s).garantia.por_codigo, 0);
      assert.equal(P.migrarSocio(db(s), s).garantia.cupon, 20000);
    });
  });

  test('activada: el cupo del CRM y lo que ve el cliente en su app son el mismo número', () => {
    const s = cliente({ codigo: 'LAURA-7K2M', activa: true });
    const d = db(s);
    assert.equal(P.entradaGarantia(d, s).cupo_por_codigo, 50000);
    assert.equal(P.entradaCupo(d, s).cupo_por_codigo, 50000);
    assert.equal(P.cupoDelSocio(d, s, 'hierro').cupo, 70000);
    const paq = P.migrarSocio(d, s);
    assert.equal(paq.garantia.cupon, 70000); assert.equal(paq.garantia.por_codigo, 50000); assert.equal(paq.garantia.total, 70000);
    assert.equal(P.contabilidadCupon(d, s).expuesto, 70000, 'lo del código también es plata expuesta de Joan');
  });

  test('con todos los datos el código no le suma: sigue en 100.000', () => {
    const s = Object.assign(cliente({ activa: true }), { email: 'a', ciudad: 'a', direccion: 'a', tipoVivienda: 'a', nequi: '1', telefono2: '2',
      referencia: { nombre: 'a', telefono: '1' }, ubicacion: { lat: 1 }, cedulaFrenteFoto: 'a', cedulaReversoFoto: 'a', selfieFoto: 'a' });
    assert.equal(P.migrarSocio(db(s), s).garantia.cupon, 100000);
    delete s.invitacion;
    assert.equal(P.migrarSocio(db(s), s).garantia.cupon, 100000);
  });

  test('la llave a la que se ata el código es el número de la ficha, que viaja en el paquete', () => {
    const s = cliente();
    assert.equal(P.migrarSocio(db(s), s).socio.codigo, 'CL-0007');
  });
});

describe('app/invitar.js', () => {
  test('el código, escrito como sea, y el enlace pegado entero', () => {
    ['LAURA-7K2M', 'laura 7k2m', ' Laura-7K2M ', 'https://tugarantia.net/play/?i=LAURA-7K2M', 'entra aquí: tugarantia.net/play/?i=laura-7k2m#registro',
      '?a=1&i=LAURA%2D7K2M'].forEach(t => assert.equal(I.normalizar(t), 'LAURA-7K2M', t));
    ['', null, undefined, '7K2M', 'hola', 'https://tugarantia.net/play/', 'LAURA-AAAA', 'TG-7K2M-4T9Q'].forEach(t => assert.equal(I.normalizar(t), '', String(t)));
  });

  test('del enlace sale el código, y nada más que el código', () => {
    assert.equal(I.delEnlace('?i=LAURA-7K2M'), 'LAURA-7K2M');
    assert.equal(I.delEnlace('?utm=x&i=laura-7k2m&z=1'), 'LAURA-7K2M');
    assert.equal(I.delEnlace('?i='), ''); assert.equal(I.delEnlace(''), ''); assert.equal(I.delEnlace('?id=LAURA-7K2M'), '');
    assert.equal(I.delEnlace('?i=%3Cscript%3Ealert(1)%3C/script%3E'), '', 'algo que no es un código no pasa a la pantalla');
  });

  test('el nombre sale del código y solo de ahí; el de relleno no es un nombre', () => {
    assert.equal(I.nombreDelCodigo('LAURA-7K2M'), 'Laura');
    assert.equal(I.nombreDelCodigo('AMIGO-7K2M'), '');
    assert.equal(I.deParteDe('LAURA-7K2M'), 'de parte de Laura');
    assert.equal(I.deParteDe('AMIGO-7K2M'), 'con un código de invitación');
    /* 27-nov-2026 — dos casillas: la del nombre y la del pago a quien invita. */
    assert.equal(I.fraseVerNombre('LAURA-7K2M'), 'Autorizo que Laura vea mi primer nombre y qué datos me faltan. Nunca ve lo que escribí.');
    assert.equal(I.frasePermiso('LAURA-7K2M'),
      'Autorizo que Laura sepa cuando pague a tiempo mi primer crédito, para que Tu Garantía le pague por invitarme.');
    assert.match(I.frasePermiso('AMIGO-7K2M'), /quien me invitó/);
    assert.match(I.fraseVerNombre('AMIGO-7K2M'), /^Autorizo que quien me invitó vea/);
    assert.equal(I.TEXTOS.las_dos, 'Puedo decir que no a las dos: no cambia mi crédito.');
    assert.equal(I.VERSION_PERMISO, 'invitar-2026-11-27', 'las frases cambiaron: la versión que se guarda con el permiso también');
  });

  test('lo que se comparte: el código, el enlace y la condición pegada a la cifra', () => {
    const t = I.textoParaCompartir('LAURA-7K2M', '$50.000');
    assert.match(t, /LAURA-7K2M/); assert.match(t, /https:\/\/tugarantia\.net\/play\/\?i=LAURA-7K2M$/);
    assert.match(t, /\$50\.000 de cupo cuando revisen tus datos \(pueden no aprobarlo\)/);
    assert.equal(/ganas|gano|regal|bono|premio|plata|ahorr|socio/i.test(t), false, t);
    assert.equal(/\$/.test(I.textoParaCompartir('LAURA-7K2M')), false);
  });

  test('ninguna frase habla de plata, ahorro, regalos ni de si el otro debe; «ganar», solo en la tarjeta de lo ganado', () => {
    /* 27-nov-2026 — Joan aprobó «Lo que ganaste invitando» («Sí, así»): es lo que
       Tu Garantía le paga a quien invita. Lo que se comparte y lo del registro
       siguen sin hablar de ganar. */
    const DE_LO_GANADO = ['ganaste', 'ganado'];
    Object.keys(I.TEXTOS).forEach(k => {
      assert.equal(/\bplata\b|ahorr|riquez|regal|\bbono|premio|socio de lujo|en mora|no pag[oó]|\bdebe\b|billetera|saldo/i.test(I.TEXTOS[k]), false, k + ': ' + I.TEXTOS[k]);
      if (!DE_LO_GANADO.includes(k)) assert.equal(/ganas|ganar|\bgana\b/i.test(I.TEXTOS[k]), false, k + ': ' + I.TEXTOS[k]);
    });
    assert.equal('descuento' in I.TEXTOS, false, 'volvió el descuento: lo reemplazó el pago a quien invita');
    assert.match(I.TEXTOS.no_responde, /no te hace responsable del crédito de nadie/);
    assert.match(I.TEXTOS.condicion, /no dinero/); assert.match(I.TEXTOS.condicion, /podemos no aprobarlo/);
    assert.match(I.TEXTOS.fotos, /opcionales/);
    [I.fraseVerNombre('LAURA-7K2M'), I.frasePermiso('LAURA-7K2M'), I.TEXTOS.las_dos].forEach(t =>
      assert.equal(/ganas|ganar|\bplata\b|regal|\bbono/i.test(t), false, t));
  });

  test('la cola del teléfono va atada al celular, y lo que no es un código no entra', () => {
    const al = {}; const almacen = { getItem: k => (k in al ? al[k] : null), setItem: (k, v) => { al[k] = String(v); }, removeItem: k => { delete al[k]; } };
    assert.equal(I.leerCola(almacen), null);
    assert.deepEqual(I.encolar(almacen, '3101110001', 'laura-7k2m', true), { celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: true, verNombre: false });
    assert.deepEqual(I.leerCola(almacen), { celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: true, verNombre: false });
    assert.deepEqual(I.encolar(almacen, '3101110001', 'LAURA-7K2M', false, true), { celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: false, verNombre: true });
    /* `usado` solo vale con la casilla del nombre: sin ella no hay nada que esperar. */
    al[I.LLAVE_COLA] = JSON.stringify({ celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: false, verNombre: false, usado: true });
    assert.deepEqual(I.leerCola(almacen), { celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: false, verNombre: false });
    assert.equal(I.encolar(almacen, '123', 'LAURA-7K2M'), null); assert.equal(I.encolar(almacen, '3101110001', 'nada'), null);
    al[I.LLAVE_COLA] = '{"celular":"x"}'; assert.equal(I.leerCola(almacen), null);
    al[I.LLAVE_COLA] = 'roto{'; assert.equal(I.leerCola(almacen), null);
    I.soltar(almacen); assert.equal(I.LLAVE_COLA in al, false);
    /* Un teléfono que no deja guardar: se intenta igual, y no revienta. */
    const malo = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
    assert.equal(I.leerCola(malo), null);
    assert.equal(I.encolar(malo, '3101110001', 'LAURA-7K2M', false).codigo, 'LAURA-7K2M');
    I.soltar(malo);
  });

  test('qué se hace con cada respuesta: queda, se suelta, o se reintenta', () => {
    assert.equal(I.quePaso({ ok: true, codigo: 'LAURA-7K2M' }), 'listo');
    assert.equal(I.quePaso({ ok: false, motivo: 'codigo' }), 'no');
    assert.equal(I.quePaso({ ok: false, motivo: 'propio' }), 'propio', 'se suelta igual, y se dice con su palabra');
    ['espera', 'sesion', 'otra'].forEach(m => assert.equal(I.quePaso({ ok: false, motivo: m }), 'despues', m));
    [null, undefined, 'x', {}].forEach(r => assert.equal(I.quePaso(r), 'despues'));
  });

  test('no llama a nadie por su cuenta: la llamada la pone la página, y lo único que guarda es su cola', () => {
    const t = LEER('app/invitar.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.equal(/fetch\(|XMLHttpRequest|sessionStorage|localStorage|document\.cookie|supabase/i.test(t), false);
    /* Las únicas dos llamadas: la de la tarjeta (o.rpc) y la de la cola (rpc, que llega por parámetro). */
    assert.deepEqual([...t.matchAll(/([\w.]*)rpc\('([a-z_]+)'/g)].map(m => m[1] + 'rpc ' + m[2]).sort(),
      ['o.rpc mi_codigo_de_invitar', 'rpc dejar_ver_mi_nombre', 'rpc usar_codigo_de_invitar']);
    assert.match(LEER('app/invitar.js'), /\(function \(\) \{ try \{ var s = document\.currentScript;/);
  });

  test('la cola se manda solo si es de ESTA persona, y solo se suelta lo que se mandó', async () => {
    const al = {}; const almacen = { getItem: k => (k in al ? al[k] : null), setItem: (k, v) => { al[k] = String(v); }, removeItem: k => { delete al[k]; } };
    const pedidas = []; let contesta = { ok: true, codigo: 'LAURA-7K2M' };
    const rpc = (fn, cuerpo) => { pedidas.push([fn, cuerpo]); return Promise.resolve(contesta); };
    assert.equal(await I.mandarCola(rpc, almacen, '3101110001'), 'nada');
    I.encolar(almacen, '3101110001', 'LAURA-7K2M', true);
    assert.equal(await I.mandarCola(rpc, almacen, '3109998887'), 'nada', 'en un teléfono prestado, el código de una cayó en la cuenta de otra');
    assert.equal(pedidas.length, 0);
    assert.equal(await I.mandarCola(rpc, almacen, '3101110001'), 'listo');
    assert.deepEqual(pedidas[0], ['usar_codigo_de_invitar', { p_codigo: 'LAURA-7K2M', p_autoriza: true, p_version: I.VERSION_PERMISO }]);
    assert.equal(I.leerCola(almacen), null, 'ya quedó y la cola sigue llena');
    /* Sin permiso no viaja versión de nada. */
    I.encolar(almacen, '3101110001', 'LAURA-7K2M', false);
    await I.mandarCola(rpc, almacen, '3101110001');
    assert.deepEqual(pedidas[1][1], { p_codigo: 'LAURA-7K2M', p_autoriza: false, p_version: null });
    /* Un código que no existe se suelta; sin señal, se queda; «espera» también. */
    I.encolar(almacen, '3101110001', 'LAURA-7K2M', false); contesta = { ok: false, motivo: 'codigo' };
    assert.equal(await I.mandarCola(rpc, almacen, '3101110001'), 'no'); assert.equal(I.leerCola(almacen), null);
    I.encolar(almacen, '3101110001', 'LAURA-7K2M', false); contesta = { ok: false, motivo: 'propio' };
    assert.equal(await I.mandarCola(rpc, almacen, '3101110001'), 'propio'); assert.equal(I.leerCola(almacen), null);
    I.encolar(almacen, '3101110001', 'LAURA-7K2M', false); contesta = { ok: false, motivo: 'espera' };
    assert.equal(await I.mandarCola(rpc, almacen, '3101110001'), 'despues'); assert.ok(I.leerCola(almacen));
    assert.equal(await I.mandarCola(() => Promise.reject(new Error('sin señal')), almacen, '3101110001'), 'despues'); assert.ok(I.leerCola(almacen));
    assert.equal(await I.mandarCola(() => { throw new Error('x'); }, almacen, '3101110001'), 'despues'); assert.ok(I.leerCola(almacen));
    /* Marcó el permiso mientras la de antes iba en camino: eso no se pierde. */
    const p = I.mandarCola(() => { I.encolar(almacen, '3101110001', 'LAURA-7K2M', true); return Promise.resolve({ ok: true }); }, almacen, '3101110001');
    assert.equal(await p, 'listo');
    assert.deepEqual(I.leerCola(almacen), { celular: '3101110001', codigo: 'LAURA-7K2M', autoriza: true, verNombre: false });
  });

  /* 27-nov-2026 — la casilla del nombre: una segunda llamada, solo después de
     que el código quedó, y solo si quedó ESE. */
  test('la casilla del nombre sale después del código, y si no sale se reintenta sin volver a mandar el código', async () => {
    const al = {}; const almacen = { getItem: k => (k in al ? al[k] : null), setItem: (k, v) => { al[k] = String(v); }, removeItem: k => { delete al[k]; } };
    let pedidas = [], usar = { ok: true, codigo: 'LAURA-7K2M' }, ver = { ok: true, ver_nombre: true };
    const rpc = (fn, cuerpo) => {
      pedidas.push([fn, cuerpo]);
      const r = fn === 'dejar_ver_mi_nombre' ? ver : usar;
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    };
    const CEL = '3101110001', mas = { p_codigo: 'LAURA-7K2M', p_version: I.VERSION_PERMISO };

    /* Las dos casillas: el código con su permiso, y después el nombre. */
    I.encolar(almacen, CEL, 'LAURA-7K2M', true, true);
    assert.equal(await I.mandarCola(rpc, almacen, CEL), 'listo');
    assert.deepEqual(pedidas, [['usar_codigo_de_invitar', { p_codigo: 'LAURA-7K2M', p_autoriza: true, p_version: I.VERSION_PERMISO }],
      ['dejar_ver_mi_nombre', mas]]);
    assert.equal(I.leerCola(almacen), null);

    /* Solo la del nombre: el código va sin permiso ni versión, y el nombre sí con la suya. */
    pedidas = []; I.encolar(almacen, CEL, 'LAURA-7K2M', false, true);
    await I.mandarCola(rpc, almacen, CEL);
    assert.deepEqual(pedidas.map(p => p[0]), ['usar_codigo_de_invitar', 'dejar_ver_mi_nombre']);
    assert.deepEqual(pedidas[0][1], { p_codigo: 'LAURA-7K2M', p_autoriza: false, p_version: null });

    /* Sin la casilla: una sola llamada, como antes. */
    pedidas = []; I.encolar(almacen, CEL, 'LAURA-7K2M', true, false);
    await I.mandarCola(rpc, almacen, CEL);
    assert.deepEqual(pedidas.map(p => p[0]), ['usar_codigo_de_invitar']);

    /* La base todavía sin 20261127 (404) o sin señal: el código ya quedó, y la página lo pinta;
       la casilla se queda en la cola y al entrar otra vez sale SOLA. */
    pedidas = []; ver = new Error('http 404'); I.encolar(almacen, CEL, 'LAURA-7K2M', false, true);
    assert.equal(await I.mandarCola(rpc, almacen, CEL), 'listo');
    assert.deepEqual(I.leerCola(almacen), { celular: CEL, codigo: 'LAURA-7K2M', autoriza: false, verNombre: true, usado: true });
    pedidas = []; ver = { ok: false, motivo: 'sesion' };
    assert.equal(await I.mandarCola(rpc, almacen, CEL), 'listo');
    assert.deepEqual(pedidas.map(p => p[0]), ['dejar_ver_mi_nombre'], 'volvió a mandar el código');
    assert.ok(I.leerCola(almacen), 'sin sesión no se suelta');
    assert.equal(await I.mandarCola(rpc, almacen, '3109998887'), 'nada', 'la casilla de una salió con la sesión de otra');
    pedidas = []; ver = { ok: true, ver_nombre: true };
    assert.equal(await I.mandarCola(rpc, almacen, CEL), 'listo');
    assert.deepEqual(pedidas, [['dejar_ver_mi_nombre', mas]]);
    assert.equal(I.leerCola(almacen), null);

    /* La base dice que no hay de quién: se suelta y no se insiste. */
    for (const m of ['otro_codigo', 'sin_codigo']) {
      ver = { ok: false, motivo: m }; I.encolar(almacen, CEL, 'LAURA-7K2M', false, true);
      await I.mandarCola(rpc, almacen, CEL);
      assert.equal(I.leerCola(almacen), null, m);
    }
  });

  test('si la cuenta ya había entrado con otro código, la casilla del nombre no sale: era para otra persona', async () => {
    const al = {}; const almacen = { getItem: k => (k in al ? al[k] : null), setItem: (k, v) => { al[k] = String(v); }, removeItem: k => { delete al[k]; } };
    for (const usar of [{ ok: true, codigo: 'NIDIA-2H6B', ya_tenia_otro: true }, { ok: true, codigo: 'NIDIA-2H6B' }, { ok: true, ya_tenia_otro: true }]) {
      const pedidas = [];
      I.encolar(almacen, '3101110001', 'LAURA-7K2M', true, true);
      assert.equal(await I.mandarCola((fn, c) => { pedidas.push(fn); return Promise.resolve(usar); }, almacen, '3101110001'), 'listo');
      assert.deepEqual(pedidas, ['usar_codigo_de_invitar'], JSON.stringify(usar));
      assert.equal(I.leerCola(almacen), null);
    }
    /* Y si no quedó el código, tampoco. */
    for (const motivo of ['codigo', 'propio']) {
      const pedidas = [];
      I.encolar(almacen, '3101110001', 'LAURA-7K2M', true, true);
      await I.mandarCola((fn) => { pedidas.push(fn); return Promise.resolve({ ok: false, motivo }); }, almacen, '3101110001');
      assert.deepEqual(pedidas, ['usar_codigo_de_invitar'], motivo);
    }
  });

  test('la persona nueva: de parte de quién, la cifra con su condición, y las fotos opcionales', () => {
    const v = I.tarjetaViene('laura 7k2m', '$50.000');
    assert.match(v, /Vienes de parte de Laura/); assert.match(v, /Cupo para empezar/); assert.match(v, /\$50\.000/);
    assert.match(v, /no dinero/); assert.match(v, /podemos no aprobarlo/);
    assert.match(I.tarjetaViene('AMIGO-7K2M', '$50.000'), /Vienes con un código de invitación/);
    assert.equal(I.tarjetaViene('<script>alert(1)</script>', '$50.000'), '', 'lo que no es un código no se pinta');
    assert.equal(I.tarjetaViene('LAURA-7K2M', ''), '', 'sin la cifra del motor no hay tarjeta');
    assert.match(I.tarjetaViene('LAURA-7K2M', '$50.000', '<button>Abrir mi cuenta</button>'), /<\/p><button>Abrir mi cuenta<\/button><\/div>$/);
    const l = I.listaParaAbrir('LAURA-7K2M', { datos: true, cedula: false, selfie: false });
    assert.equal((l.match(/class="si"/g) || []).length, 2, 'el código y sus datos, y nada más');
    assert.equal((l.match(/\(opcional\)/g) || []).length, 2);
    const todo = I.listaParaAbrir('LAURA-7K2M', { datos: true, cedula: true, selfie: true });
    assert.equal((todo.match(/class="si"/g) || []).length, 4); assert.equal(/opcional\)/.test(todo), false);
    assert.equal((I.listaParaAbrir('LAURA-7K2M').match(/class="si"/g) || []).length, 1, 'sin nada escrito solo está el código');
  });
});

describe('la tarjeta de quien invita', () => {
  const armar = (o) => {
    const abiertos = []; let quien = '3001112222', contesta = () => Promise.resolve({ ok: true, codigo: 'LAURA-7K2M', activo: true, entraron: 2 });
    const caja = { innerHTML: '' };
    const c = I.crear(Object.assign({
      nombre: 'INV', rpc: (fn, cuerpo) => contesta(fn, cuerpo), quien: () => quien, caja: () => caja,
      pesos: () => '$50.000', filas: () => '<div class="fila">Garantía que te dieron</div>',
      sinCodigo: () => abiertos.push('sin código'), navegador: {}, abrir: u => abiertos.push(u)
    }, o || {}));
    return { c, caja, abiertos, otra: q => { quien = q; }, responde: f => { contesta = f; } };
  };

  test('con su código: lo muestra, dice cuántos entraron y que no responde por nadie', async () => {
    const A = armar();
    await A.c.cargar();
    const h = A.c.html('nube');
    assert.match(h, /class="inv-cod" id="invCod">LAURA-7K2M</);
    assert.match(h, /Compartir mi enlace/); assert.match(h, /Copiar el código/);
    assert.match(h, /<b>2<\/b><span class="muted">personas se registraron/);
    /* 27-nov-2026 — sin `invitar` en el paquete ni cifras del motor: cuántos, y
       ninguna promesa (ni el descuento de antes ni un pago sin cifra). */
    assert.equal(/descuento|Ganas|Tu gente/.test(h), false, h);
    assert.match(h, /no te hace responsable del crédito de nadie/);
    assert.match(h, /Garantía que te dieron/);
    A.responde(() => Promise.resolve({ ok: true, codigo: 'LAURA-7K2M', activo: true, entraron: 1 }));
    await A.c.cargar();
    assert.match(A.c.html('nube'), /<b>1<\/b><span class="muted">persona se registró/);
  });

  test('mientras llega, lo dice; y sin base, sin ficha, sin señal o en pausa no promete un código', async () => {
    const A = armar();
    const p = A.c.cargar();
    assert.match(A.c.html('nube'), /Buscando tu código/);
    await p;
    for (const [f, dice] of [
      [() => Promise.reject({ causa: 'apagado' }), null],
      [() => Promise.resolve({ ok: false, motivo: 'sin_ficha' }), null],
      [() => Promise.reject({ causa: 'red' }), 'No pudimos traer tu código'],
      [() => Promise.resolve('cualquier cosa'), 'No pudimos traer tu código']
    ]) {
      const B = armar(); B.responde(f); await B.c.cargar();
      const h = B.c.html('nube');
      assert.equal(/inv-cod|Compartir mi enlace|Entraron con tu código/.test(h), false, h);
      assert.match(h, /Invitar a alguien/); assert.match(h, /Garantía que te dieron/);
      assert.equal(h.includes('No pudimos traer tu código'), !!dice);
      assert.equal(B.c.compartir(), false); assert.equal(B.abiertos.length, 0);
      B.c.invitar(); assert.deepEqual(B.abiertos, ['sin código']);
    }
    const C = armar(); C.responde(() => Promise.resolve({ ok: true, codigo: 'LAURA-7K2M', activo: false, entraron: 3 }));
    await C.c.cargar();
    const h = C.c.html('nube');
    assert.match(h, /en pausa/); assert.equal(/LAURA-7K2M|Compartir mi enlace/.test(h), false); assert.match(h, /<b>3<\/b>/);
    assert.equal(C.c.compartir(), false);
  });

  test('el código de una no se le pinta a otra: ni lo que ya estaba ni lo que llega tarde', async () => {
    const A = armar();
    await A.c.cargar();
    A.otra('3009998888');
    assert.equal(/LAURA-7K2M/.test(A.c.html('nube')), false);
    assert.equal(A.c.tiene(), false); assert.equal(A.c.compartir(), false); assert.equal(A.c.copiar(), false);
    const B = armar(); let suelta; B.responde(() => new Promise(r => { suelta = r; }));
    const p = B.c.cargar(); B.otra('3009998888'); suelta({ ok: true, codigo: 'LAURA-7K2M', activo: true, entraron: 1 }); await p;
    assert.equal(/LAURA-7K2M/.test(B.c.html('nube')), false, 'la respuesta tarde se pintó en la cuenta de otra');
    B.otra(''); assert.equal(/LAURA-7K2M/.test(B.c.html('nube')), false);
  });

  test('sin señal la segunda vez, se queda el código que ya tenía', async () => {
    const A = armar();
    await A.c.cargar();
    A.responde(() => Promise.reject({ causa: 'red' }));
    await A.c.cargar();
    assert.match(A.c.html('nube'), /LAURA-7K2M/);
    A.responde(() => Promise.reject({ causa: 'apagado' }));
    await A.c.cargar();
    assert.equal(/LAURA-7K2M/.test(A.c.html('nube')), false, 'la base ya no tiene la función y la tarjeta lo sigue mostrando');
  });

  test('compartir: el menú del teléfono si lo hay; si no, WhatsApp; y cerrarlo no insiste', async () => {
    const A = armar(); await A.c.cargar();
    assert.equal(A.c.compartir(), true);
    assert.match(A.abiertos[0], /^https:\/\/wa\.me\/\?text=/);
    assert.match(decodeURIComponent(A.abiertos[0]), /LAURA-7K2M[\s\S]*https:\/\/tugarantia\.net\/play\/\?i=LAURA-7K2M$/);
    const dados = []; const B = armar({ navegador: { share: d => { dados.push(d); return Promise.resolve(); } } }); await B.c.cargar();
    assert.equal(B.c.compartir(), true); assert.equal(B.abiertos.length, 0);
    assert.deepEqual(Object.keys(dados[0]), ['text'], 'el enlace ya va en el texto: repetirlo lo manda dos veces');
    const C = armar({ navegador: { share: () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })) } }); await C.c.cargar();
    C.c.compartir(); await new Promise(r => setImmediate(r)); assert.equal(C.abiertos.length, 0);
    const D = armar({ navegador: { share: () => Promise.reject(new Error('NotAllowed')) } }); await D.c.cargar();
    D.c.compartir(); await new Promise(r => setImmediate(r)); assert.equal(D.abiertos.length, 1);
  });

  test('«Copiado» solo si el portapapeles dijo que sí', async () => {
    const copiados = []; const A = armar({ navegador: { clipboard: { writeText: t => { copiados.push(t); return Promise.resolve(); } } } }); await A.c.cargar();
    A.c.copiar(); await new Promise(r => setImmediate(r));
    assert.deepEqual(copiados, ['LAURA-7K2M']); assert.match(A.caja.innerHTML, /Copiado/);
    const B = armar({ navegador: { clipboard: { writeText: () => Promise.reject(new Error('no')) } } }); await B.c.cargar();
    B.c.copiar(); await new Promise(r => setImmediate(r));
    assert.match(B.caja.innerHTML, /No se dejó copiar/); assert.equal(/Copiado\./.test(B.caja.innerHTML), false);
    const C = armar(); await C.c.cargar(); C.c.copiar(); assert.match(C.caja.innerHTML, /No se dejó copiar/);
  });

  test('Joan mirando, o un enlace: se dice que con su sesión se ve, y no se inventa un código', () => {
    const A = armar();
    assert.match(A.c.html('panel'), /Con su propia sesión, esta persona ve aquí su código/);
    assert.match(A.c.html('enlace'), /entra con tu celular y tu contraseña/);
    ['panel', 'enlace'].forEach(x => assert.equal(/inv-cod|Compartir mi enlace/.test(A.c.html(x)), false));
  });
});
