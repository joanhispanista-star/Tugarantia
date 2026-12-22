'use strict';
/* ==========================================================================
 * EL CLIENTE QUE NO PUEDE ENTRAR — 22-dic-2026
 *
 *   node --test pruebas/clave-en-la-ficha.test.js
 *
 * Una clienta le escribió a Joan por WhatsApp: olvidó su contraseña. Él abrió
 * su ficha para ayudarla y ahí no había cómo: el botón que pone una clave
 * nueva solo salía en el recado que deja «Olvidé mi contraseña», y los recados
 * estaban en Socios, sin atender desde hacía semanas. Lo que cuidan estas
 * pruebas, con el CRM de verdad (banco-panel.js) y una nube de mentira:
 *
 *   1. LA FICHA TIENE SU BOTÓN, haya dejado recado o no.
 *   2. LA CUENTA LA DICE LA NUBE, no lo anotado en este computador, y la clave
 *      va siempre al WhatsApp de la FICHA.
 *   3. UN RENGLÓN POR PERSONA. Cada clave nueva anula la anterior: con dos
 *      recados de la misma persona y dos botones, la segunda clave dejaba sin
 *      servir la que ya le habían mandado.
 *   4. EL TABLERO LO DICE. El único aviso era un «(17)» al lado de Socios.
 * ======================================================================== */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { abrirPanel } = require('./banco-panel.js');
const { asentar } = require('./esperar.js');

const CLAVE = 'clave-de-prueba-bien-larga';
const AHORA = '2026-12-22T15:00:00-05:00';
const texto = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const copia = x => JSON.parse(JSON.stringify(x));

/* Adriana cambió de teléfono: se registró con el nuevo (300 999 8888) y su
   ficha conserva el de siempre. Bruno no se ha juntado desde este computador y
   tiene un WhatsApp aparte. */
const CARTERA = {
  socios: [
    { id: 'C1', numero: 7, nombre: 'Adriana Antigua', cedula: '', telefono: '3001112222', whatsappIgual: true,
      cuentaJunta: { celular: '3009998888', fecha: '2026-10-07' } },
    { id: 'C2', numero: 8, nombre: 'Bruno WhatsApp', cedula: '52111222', telefono: '3003334444', whatsappIgual: false,
      whatsappNumero: '3157776666' }
  ],
  prestamos: [],
  config: { negocio: 'Tu Garantía' }
};
const UNION = { id: 3, ficha: '3001112222', nombre: 'Adriana Antigua', celular: '3009998888', por: 'crm',
  creado_en: '2026-10-07T15:00:00Z', deshecho_en: null };
const DADA = c => ({ ok: true, celular: c.p_celular, clave: 'k3m9p2xq' });

function montar(o) {
  o = o || {};
  const vistas = [];
  const resp = (status, cuerpo) => ({ ok: status >= 200 && status < 300, status,
    text: () => Promise.resolve(JSON.stringify(cuerpo)), json: () => Promise.resolve(cuerpo) });
  const red = (url, cfg) => {
    const fn = (/\/rpc\/([a-z_]+)$/.exec(url) || [])[1];
    const cuerpo = cfg && cfg.body ? JSON.parse(cfg.body) : null;
    vistas.push({ fn, cuerpo });
    const nube = Object.assign({ vinculos_listar: [UNION], clave_temporal_joan: DADA, marcar_ayuda_clave: { ok: true },
      listar_solicitudes_abiertas: [] }, o.nube);
    if (nube[fn] === undefined) return Promise.resolve(resp(404, { message: 'no existe' }));
    const v = typeof nube[fn] === 'function' ? nube[fn](cuerpo) : nube[fn];
    return Promise.resolve(v && v.__estado ? resp(v.__estado, v) : resp(200, v));
  };
  const P = abrirPanel({ red, ahora: AHORA });
  P.almacen.joan_socios_sb = JSON.stringify({ url: 'https://prueba.supabase.co', anon: 'llave-anon', clave: CLAVE });
  P.cargarCartera(copia(o.cartera || CARTERA));
  const preguntas = [];
  P.ctx.confirm = m => { preguntas.push(String(m)); return o.dice !== false; };
  if (o.ayudas) P.ev('_ayudas = ' + JSON.stringify(o.ayudas) + '; _ayudasEstado = "ok"; renderAyudas(); pintarAvisos();');
  return { P, preguntas, a: fn => vistas.filter(v => v.fn === fn) };
}
const avisos = P => (P.ctx._avisos || []).join('\n');
const ventana = P => P.elems.mBody.innerHTML;
const ficha = (P, id) => { P.ev("verCliente('" + id + "')"); return ventana(P); };
const cuantos = (h, re) => (String(h).match(re) || []).length;
const renglones = P => cuantos(P.elems.ayudas.innerHTML, /darClaveNueva\(\d+\)/g);

/* ======================================================================== */
describe('1 · la ficha tiene su botón, haya dejado recado o no', () => {

  test('con la cuenta junta', () => {
    const { P } = montar();
    assert.match(ficha(P, 'C1'), /onclick="darClaveNuevaFicha\('C1'\)"[^>]*>🔑 Darle una clave nueva</,
      'el cliente escribe «olvidé mi contraseña» y su ficha no tiene cómo ayudarlo');
  });

  test('sin juntar desde este computador, también: pudo registrarse igual', () => {
    const { P } = montar();
    assert.match(ficha(P, 'C2'), /darClaveNuevaFicha\('C2'\)/);
  });

  test('si la ficha ya pide «🔑 Clave nueva al número de su ficha», no salen dos botones de clave', () => {
    const cartera = copia(CARTERA);
    cartera.socios[1].cuentaPorJuntar = { registro_id: 41, desde: '2026-12-20', por: 'crm', motivo: 'hay que mirar', pideClave: true };
    const h = ficha(montar({ cartera }).P, 'C2');
    assert.match(h, /claveNuevaYJuntar\('41','C2',true\)/);
    assert.doesNotMatch(h, /darClaveNuevaFicha/, 'dos botones que cambian la misma clave: el segundo toque anula la que acaba de mandar');
  });
});

/* ======================================================================== */
describe('2 · la cuenta la dice la nube, y la clave va al WhatsApp de la ficha', () => {

  test('pide el sí con el nombre, la cuenta y el destino; cambia la clave de ESA cuenta y arma el WhatsApp a la ficha', async () => {
    const { P, preguntas, a } = montar();
    P.ev("darClaveNuevaFicha('C1')");
    await asentar();
    assert.equal(preguntas.length, 1);
    assert.match(preguntas[0], /Adriana Antigua \(CL-0007\)/);
    assert.match(preguntas[0], /300 999 8888/, 'no dice qué cuenta cambia');
    assert.match(preguntas[0], /al número de su ficha: 300 111 2222/);
    assert.match(preguntas[0], /OJO: /, 'los dos números son distintos y no lo avisa');
    assert.deepEqual(a('clave_temporal_joan').map(v => v.cuerpo),
      [{ p_clave: CLAVE, p_celular: '3009998888', p_ficha: '3001112222' }]);
    const m = ventana(P);
    assert.match(m, /k3m9p2xq/);
    assert.match(m, /href="https:\/\/wa\.me\/573001112222\?text=/, 'la clave no fue al número de la ficha');
    assert.match(decodeURIComponent(m), /Entra con el celular 300 999 8888 y esa contraseña/);
    assert.equal(avisos(P), '');
  });

  test('si este computador tiene anotada otra cuenta, manda la de la nube', async () => {
    const { P, a } = montar({ nube: { vinculos_listar: [Object.assign({}, UNION, { celular: '3105556666', por: 'celular' })] } });
    P.ev("darClaveNuevaFicha('C1')");
    await asentar();
    assert.equal(a('clave_temporal_joan')[0].cuerpo.p_celular, '3105556666');
  });

  test('una cuenta cuya unión se deshizo no recibe la clave: ya no es de esta ficha', async () => {
    const { P, a } = montar({ nube: { vinculos_listar: [Object.assign({}, UNION, { deshecho_en: '2026-11-01T15:00:00Z' })] } });
    P.ev("darClaveNuevaFicha('C1')");
    await asentar();
    assert.deepEqual(a('clave_temporal_joan').map(v => v.cuerpo.p_celular), ['3001112222'],
      'le cambió la clave a la cuenta de otra persona y se la mandó a esta ficha');
  });

  test('sin juntar: la busca en los números de la ficha, y pasa al segundo solo si en el primero no hay cuenta', async () => {
    const { P, preguntas, a } = montar({ nube: { vinculos_listar: [],
      clave_temporal_joan: c => (c.p_celular === '3003334444' ? DADA(c) : { ok: false, motivo: 'sin_cuenta' }) } });
    P.ev("darClaveNuevaFicha('C2')");
    await asentar();
    assert.match(preguntas[0], /315 777 6666 o 300 333 4444/);
    assert.equal(preguntas.length, 1, 'preguntó dos veces lo mismo');
    assert.deepEqual(a('clave_temporal_joan').map(v => v.cuerpo.p_celular), ['3157776666', '3003334444']);
    assert.match(P.elems.mTitle.textContent, /300 333 4444/, 'no dice de qué cuenta quedó la clave');
    assert.match(ventana(P), /href="https:\/\/wa\.me\/573157776666\?text=/);
    assert.equal(avisos(P), '');
  });

  test('sin cuenta en ninguno de sus números: lo dice con su salida, y no muestra ninguna clave', async () => {
    const { P } = montar({ nube: { vinculos_listar: [], clave_temporal_joan: { ok: false, motivo: 'sin_cuenta' } } });
    P.ev("darClaveNuevaFicha('C2')");
    await asentar();
    assert.match(avisos(P), /no tiene cuenta en la app/);
    assert.match(avisos(P), /«📲 Cómo entrar»/, 'no dice qué hacer');
    assert.doesNotMatch(String(P.elems.mBody && ventana(P)), /una sola vez/);
  });

  test('sin un WhatsApp de 10 dígitos no hay a dónde mandarla: se dice y no se cambia nada', async () => {
    const cartera = copia(CARTERA);
    Object.assign(cartera.socios[1], { telefono: '333444', whatsappIgual: true, whatsappNumero: '' });
    const { P, preguntas, a } = montar({ cartera });
    P.ev("darClaveNuevaFicha('C2')");
    await asentar();
    assert.match(avisos(P), /no tiene un WhatsApp de 10 dígitos/);
    assert.equal(preguntas.length, 0);
    assert.equal(a('clave_temporal_joan').length, 0);
  });

  test('con «Cancelar» no cambia nada', async () => {
    const { P, preguntas, a } = montar({ dice: false });
    P.ev("darClaveNuevaFicha('C1')");
    await asentar();
    assert.equal(preguntas.length, 1);
    assert.equal(a('clave_temporal_joan').length, 0);
  });

  test('si la nube no contesta cuál es su cuenta, no adivina', async () => {
    const { P, a } = montar({ nube: { vinculos_listar: { __estado: 500, message: 'caída' } } });
    P.ev("darClaveNuevaFicha('C1')");
    await asentar();
    assert.equal(a('clave_temporal_joan').length, 0, 'cambió una clave sin saber de quién era la cuenta');
    assert.match(avisos(P), /No pude/);
  });

  test('si es de alguien del equipo, abre su «Ponerle otra contraseña», igual que desde el recado', async () => {
    const { P } = montar({ nube: { vinculos_listar: [], clave_temporal_joan: { ok: false, motivo: 'equipo' } } });
    P.ev("DB.equipo=[{id:'E1',nombre:'Wilson Equipo',celular:'3157776666',estado:'activo'}];"
      + 'pantallaCuentaExiste=function(p){ window._abrio=p.nombre; };');
    P.ev("darClaveNuevaFicha('C2')");
    await asentar();
    assert.equal(P.ev('window._abrio'), 'Wilson Equipo');
  });

  test('la ventana manda a repetir el toque en su ficha, no a que el cliente deje otro recado', async () => {
    const { P } = montar();
    P.ev("darClaveNuevaFicha('C1')");
    await asentar();
    const t = texto(ventana(P));
    assert.match(t, /«🔑 Darle una clave nueva» en su ficha/);
    assert.doesNotMatch(t, /dejar otro recado/, 'con el botón en la ficha eso ya no es verdad');
    assert.doesNotMatch(t, /Sacando el recado/, 'habla de un recado que no hay');
  });
});

/* ======================================================================== */
describe('3 · un renglón por persona: cada clave nueva anula la anterior', () => {
  const D1 = { id: 11, celular: '3009998888', nota: 'no me deja entrar', estado: 'nueva', creada_en: '2026-12-15T14:00:00+00:00' };
  const D2 = { id: 12, celular: '3009998888', nota: '', estado: 'nueva', creada_en: '2026-12-15T23:30:00+00:00' };
  const DESDE_LA_FICHA = { id: 13, celular: '3001112222', nota: 'soy Adriana', estado: 'nueva', creada_en: '2026-12-22T18:00:00+00:00' };
  const AJENO = { id: 14, celular: '3005550000', nota: '', estado: 'nueva', creada_en: '2026-12-22T19:00:00+00:00' };

  test('dos recados de la misma persona son un renglón, que dice cuántos son y cuánto lleva desde el primero', () => {
    const { P } = montar({ ayudas: [D2, D1, AJENO] });
    assert.equal(renglones(P), 2, 'un botón por recado: la segunda clave le anula la que ya le mandaste');
    const t = texto(P.elems.ayudas.innerHTML);
    assert.match(t, /Adriana Antigua · CL-0007/);
    assert.match(t, /2 recados/);
    assert.match(t, /no me deja entrar/, 'se perdió lo que escribió en el primero');
    assert.match(t, /hace 7 días/);
    assert.match(t, /1 persona lleva más de un día esperando/);
  });

  test('también si los dejó con dos de sus números', () => {
    const { P } = montar({ ayudas: [DESDE_LA_FICHA, D1] });
    assert.equal(renglones(P), 1);
    const t = texto(P.elems.ayudas.innerHTML);
    assert.match(t, /3009998888/);
    assert.match(t, /3001112222/);
  });

  test('dos personas sin ficha son dos renglones', () => {
    const { P } = montar({ ayudas: [AJENO, Object.assign({}, AJENO, { id: 15, celular: '3005550001' })] });
    assert.equal(renglones(P), 2);
  });

  test('darle la clave desde el recado cierra todos los suyos, y solo los suyos', async () => {
    const { P, a } = montar({ ayudas: [D2, D1, AJENO] });
    P.ev('darClaveNueva(12)');
    await asentar();
    assert.equal(a('clave_temporal_joan').length, 1);
    assert.deepEqual(a('marcar_ayuda_clave').map(v => [v.cuerpo.p_id, v.cuerpo.p_estado]).sort(), [[11, 'atendida'], [12, 'atendida']]);
    assert.deepEqual(JSON.parse(P.ev('JSON.stringify(_ayudas.map(x=>x.id))')), [14]);
    assert.match(P.elems.claveNuevaRecado.textContent, /Sus 2 recados ya salieron de la lista/);
    assert.equal(avisos(P), '');
  });

  test('y dársela desde la ficha también: el recado no puede seguir pidiendo lo que ya se hizo', async () => {
    const { P, a } = montar({ ayudas: [D2, D1, AJENO] });
    P.ev("darClaveNuevaFicha('C1')");
    await asentar();
    assert.equal(a('marcar_ayuda_clave').length, 2);
    assert.deepEqual(JSON.parse(P.ev('JSON.stringify(_ayudas.map(x=>x.id))')), [14]);
    assert.match(P.elems.claveNuevaRecado.textContent, /ya salieron de la lista/);
  });

  test('si uno no se pudo cerrar, ese sigue en la lista y la ventana dice qué hacer', async () => {
    const { P } = montar({ ayudas: [D2, D1],
      nube: { marcar_ayuda_clave: c => (c.p_id === 11 ? { __estado: 500, message: 'caída' } : { ok: true }) } });
    P.ev('darClaveNueva(12)');
    await asentar();
    assert.deepEqual(JSON.parse(P.ev('JSON.stringify(_ayudas.map(x=>x.id))')), [11]);
    assert.match(P.elems.claveNuevaRecado.textContent, /No pude sacar.*Ya le escribí/);
    assert.equal(avisos(P), '', 'un aviso encima de la clave que se muestra una sola vez');
  });

  test('«✓ Ya le escribí» y «✕» cierran todos los de esa persona', async () => {
    for (const [boton, estado] of [['atendida', 'atendida'], ['descartada', 'descartada']]) {
      const { P, a } = montar({ ayudas: [D2, D1, AJENO] });
      const m = new RegExp('onclick="(marcar[A-Za-z]+\\(12,&quot;' + boton + '&quot;\\))"').exec(P.elems.ayudas.innerHTML);
      assert.ok(m, 'no encontré el botón de «' + boton + '» en el renglón de Adriana');
      P.ev(m[1].replace(/&quot;/g, '"'));
      await asentar();
      assert.deepEqual(a('marcar_ayuda_clave').map(v => [v.cuerpo.p_id, v.cuerpo.p_estado]).sort(), [[11, estado], [12, estado]]);
      assert.equal(renglones(P), 1);
    }
  });

  test('si «✓ Ya le escribí» falla se avisa una vez, y el renglón sigue', async () => {
    const { P } = montar({ ayudas: [D2, D1], nube: { marcar_ayuda_clave: { __estado: 500, message: 'caída' } } });
    P.ev(/onclick="(marcar[A-Za-z]+\(12,&quot;atendida&quot;\))"/.exec(P.elems.ayudas.innerHTML)[1].replace(/&quot;/g, '"'));
    await asentar();
    assert.equal((P.ctx._avisos || []).length, 1);
    assert.match(avisos(P), /No pude marcar/);
    assert.equal(renglones(P), 1);
  });

  test('el número de Socios cuenta personas, y su letra dice cuántos recados son', () => {
    const { P } = montar({ ayudas: [D2, D1, AJENO] });
    assert.equal(P.elems.navRecados.textContent, ' (2)');
    assert.match(P.elems.navRecados.title, /2 persona\(s\)/);
    assert.match(P.elems.navRecados.title, /3 recado\(s\)/);
  });

  test('si dejó el recado con otro de sus números, la clave es de su cuenta, no de un número sin cuenta', async () => {
    /* Decía «Ese celular no tiene cuenta en la app… que toque «Registrarme»», y
       con eso abría una segunda cuenta, vacía. */
    const { P, a } = montar({ ayudas: [DESDE_LA_FICHA],
      nube: { clave_temporal_joan: c => (c.p_celular === '3009998888' ? DADA(c) : { ok: false, motivo: 'sin_cuenta' }) } });
    P.ev('darClaveNueva(13)');
    await asentar();
    assert.deepEqual(a('clave_temporal_joan').map(v => v.cuerpo.p_celular), ['3009998888']);
    assert.match(ventana(P), /k3m9p2xq/);
    assert.equal(P.ev('_ayudas.length'), 0);
    assert.equal(avisos(P), '');
  });
});

/* ======================================================================== */
describe('4 · el Tablero dice quién no puede entrar', () => {
  const HOY = { id: 21, celular: '3009998888', nota: '', estado: 'nueva', creada_en: '2026-12-22T17:00:00+00:00' };
  const VIEJO = { id: 22, celular: '3005550000', nota: '', estado: 'nueva', creada_en: '2026-09-22T17:00:00+00:00' };
  const OTRO = { id: 23, celular: '3157776666', nota: '', estado: 'nueva', creada_en: '2026-12-20T17:00:00+00:00' };
  const aviso = P => P.elems.avisoRecados.innerHTML;

  test('el aviso vive en el Tablero, no en otra pestaña', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'panel', 'crm.html'), 'utf8');
    const tablero = html.slice(html.indexOf('id="v-dash"'), html.indexOf('id="v-solicitudes"'));
    assert.match(tablero, /<div id="avisoRecados"><\/div>/);
  });

  test('sin recados no hay aviso, y se quita solo cuando se atienden', async () => {
    const { P } = montar({ ayudas: [HOY] });
    assert.notEqual(aviso(P), '');
    P.ev('darClaveNueva(21)');
    await asentar();
    assert.equal(aviso(P), '');
  });

  test('una persona: su nombre, cuánto lleva, y un botón que la muestra en Socios', () => {
    const { P } = montar({ ayudas: [HOY] });
    assert.match(texto(aviso(P)), /Adriana Antigua no puede entrar a la app: dejó recado hace 3 h/);
    assert.match(aviso(P), /class="alerta info"/);
    P.ev('irA=function(v){ window._fuiA=v; };');
    P.ev(/onclick="([^"]+)"/.exec(aviso(P))[1]);
    assert.equal(P.ev('window._fuiA'), 'socios');
  });

  test('varias: cuántas son y desde cuándo espera la que más lleva, en ámbar', () => {
    const { P } = montar({ ayudas: [HOY, OTRO, VIEJO] });
    const t = texto(aviso(P));
    assert.match(t, /3 personas no pueden entrar a la app/);
    assert.match(t, /hace 91 días/);
    assert.match(aviso(P), /class="alerta warn"/, 'tres meses esperando se ven igual que tres horas');
  });

  test('dos recados de la misma persona son una persona', () => {
    const { P } = montar({ ayudas: [HOY, Object.assign({}, HOY, { id: 24 })] });
    assert.match(texto(aviso(P)), /Adriana Antigua no puede entrar/);
  });

  test('quien no tiene ficha sale con su número', () => {
    const { P } = montar({ ayudas: [VIEJO] });
    assert.match(texto(aviso(P)), /300 555 0000 \(sin ficha\) no puede entrar/);
  });

  test('un nombre con etiquetas se lee, no se ejecuta', () => {
    const cartera = copia(CARTERA);
    cartera.socios[0].nombre = '<img src=x onerror=alert(1)>';
    const { P } = montar({ cartera, ayudas: [HOY] });
    assert.doesNotMatch(aviso(P), /<img/);
  });

  test('en el CRM de alguien del equipo no sale: esos recados son de Joan', () => {
    const { P } = montar({ ayudas: [HOY] });
    P.ev('CARTERA_EQUIPO = true; pintarAvisos();');
    assert.equal(aviso(P), '');
  });
});
