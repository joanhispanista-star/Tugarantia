/* ============================================================================
 * EL CUADRO PROPIO (panel/cuadro-propio.js) — 23 de diciembre de 2026
 *
 *   node --test pruebas/cuadro-propio.test.js
 *
 * El CRM ya no pide datos con la ventanita del navegador. Aquí se prueba el cuadro
 * de verdad, con un documento chico que lleva la cuenta del foco y de las teclas:
 *
 *   1. Pide, revisa y contesta; cerrarlo es contestar «nada», y lo escrito no se
 *      pierde cuando algo no sirve.
 *   2. Ningún dato pasa por HTML: un nombre con etiquetas sale como texto.
 *   3. Copiar: el portapapeles, el camino viejo, y a mano. Una clave (`secreto`)
 *      no sale nunca en la página, ni a la vista ni escondida.
 *   4. En crm.html sale encima del cuadro de siempre, y nada se repinta debajo.
 * ========================================================================== */
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { asentar } = require('./esperar');

const RAIZ = path.join(__dirname, '..');
const FUENTE = fs.readFileSync(path.join(RAIZ, 'panel', 'cuadro-propio.js'), 'utf8');

/* Un documento chico: hijos, oyentes con burbuja, y a quién mira el foco. innerHTML
   REVIENTA a propósito: si el cuadro lo usara, esta batería entera caería. */
function abrir(o) {
  o = o || {};
  const doc = { oyentes: {}, activeElement: null };
  class Nodo {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.hijos = []; this.parentNode = null; this.style = {}; this.atr = {}; this.oyentes = {}; this.className = ''; this.value = ''; this._t = ''; }
    appendChild(h) { h.parentNode = this; this.hijos.push(h); if (this.tagName === 'SELECT' && this.hijos.length === 1) this.value = h.value; return h; }
    removeChild(h) { this.hijos = this.hijos.filter(x => x !== h); h.parentNode = null; return h; }
    setAttribute(k, v) { this.atr[k] = String(v); }
    addEventListener(t, f) { (this.oyentes[t] = this.oyentes[t] || []).push(f); }
    focus() { doc.activeElement = this; }
    select() { this.seleccionado = true; }
    set textContent(v) { this._t = String(v); }
    get textContent() { return this._t + this.hijos.map(h => h.textContent).join(' '); }
    set innerHTML(v) { throw new Error('el cuadro armó HTML con texto: ' + v); }
    set outerHTML(v) { throw new Error('el cuadro armó HTML con texto: ' + v); }
    insertAdjacentHTML(d, v) { throw new Error('el cuadro armó HTML con texto: ' + v); }
    todos(f) { return (f(this) ? [this] : []).concat(...this.hijos.map(h => h.todos(f))); }
  }
  doc.createElement = t => new Nodo(t);
  doc.body = new Nodo('body');
  doc.addEventListener = (t, f) => { (doc.oyentes[t] = doc.oyentes[t] || []).push(f); };
  doc.removeEventListener = (t, f) => { doc.oyentes[t] = (doc.oyentes[t] || []).filter(x => x !== f); };
  if (o.execCommand) doc.execCommand = c => o.execCommand(c, doc);
  const ctx = { document: doc, navigator: { clipboard: o.clipboard }, Promise, String, Number, Array };
  ctx.self = ctx;
  vm.runInContext(FUENTE, vm.createContext(ctx));
  /* Un evento que sube hasta la página, como en el navegador. */
  const manda = (n, tipo, mas) => {
    const ev = Object.assign({ type: tipo, target: n, evitado: false, parado: false,
      preventDefault() { this.evitado = true; }, stopPropagation() { this.parado = true; } }, mas);
    for (let x = n; x && !ev.parado; x = x.parentNode) (x.oyentes[tipo] || []).forEach(f => f(ev));
    if (!ev.parado) (doc.oyentes[tipo] || []).forEach(f => f(ev));
    return ev;
  };
  const cuadro = () => doc.body.hijos[doc.body.hijos.length - 1] || null;
  const boton = t => cuadro().todos(n => n.tagName === 'BUTTON' && n.textContent === t)[0];
  const campos = () => cuadro().todos(n => /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName));
  const enviar = () => manda(cuadro().todos(n => n.tagName === 'FORM')[0], 'submit');
  return { C: ctx.CuadroPropio, doc, manda, cuadro, boton, campos, enviar, Nodo };
}

describe('pedir', () => {
  test('pinta el título, el texto y cada campo con su etiqueta, y contesta lo escrito', async () => {
    const T = abrir();
    const r = T.C.pedir({ titulo: 'Rechazar la solicitud', texto: 'Dile por qué.', aceptar: 'Rechazar',
      campos: [{ id: 'motivo', etiqueta: 'Motivo', tipo: 'largo', valor: 'sin cupo', maximo: 200, pista: 'ej.' }, { id: 'dia', etiqueta: 'Día', tipo: 'fecha', valor: '2026-12-30' },
        { id: 'cual', etiqueta: 'Cuál', tipo: 'lista', opciones: [['a', 'La primera'], ['b', 'La segunda']] }] });
    assert.equal(T.C.abierto(), true);
    const c = T.cuadro(), [motivo, dia, cual] = T.campos();
    assert.match(c.textContent, /Rechazar la solicitud .*Dile por qué\. Motivo .*Día .*Cuál/);
    assert.equal(motivo.value, 'sin cupo'); assert.equal(motivo.maxLength, 200); assert.equal(motivo.placeholder, 'ej.');
    assert.equal(dia.type, 'date'); assert.equal(dia.value, '2026-12-30'); assert.equal(cual.tagName, 'SELECT');
    /* Cada etiqueta es de su campo, y el cuadro se presenta por su título. */
    const etiquetas = c.todos(n => n.tagName === 'LABEL');
    assert.deepEqual(etiquetas.map(e => e.htmlFor), T.campos().map(x => x.id));
    const tarjeta = c.todos(n => n.atr.role === 'dialog')[0];
    assert.equal(tarjeta.atr['aria-modal'], 'true');
    assert.equal(c.todos(n => n.id === tarjeta.atr['aria-labelledby'])[0].textContent, 'Rechazar la solicitud');
    assert.equal(T.doc.activeElement, motivo, 'el cursor no quedó en el primer campo');
    motivo.value = 'no alcanza el cupo'; cual.value = 'b';
    const ev = T.enviar();
    assert.equal(ev.evitado, true, 'la página se habría recargado');
    assert.deepEqual(Object.assign({}, await r), { motivo: 'no alcanza el cupo', dia: '2026-12-30', cual: 'b' });
    assert.equal(T.C.abierto(), false); assert.equal(T.doc.body.hijos.length, 0, 'el cuadro quedó en la página');
  });

  test('si algo no sirve lo dice y sigue abierto, con lo escrito', async () => {
    const T = abrir();
    let listo = false;
    const r = T.C.pedir({ titulo: 'x', campos: [{ id: 'n' }], revisa: v => (/^\d+$/.test(v.n) ? '' : 'Escribe solo el número.') });
    r.then(() => { listo = true; });
    T.campos()[0].value = 'doce'; T.enviar(); await asentar();
    assert.equal(listo, false, 'aceptó algo que no sirve');
    const aviso = T.cuadro().todos(n => n.atr.role === 'alert')[0];
    assert.equal(aviso.textContent, 'Escribe solo el número.'); assert.equal(aviso.style.display, '');
    assert.equal(T.campos()[0].value, 'doce', 'perdió lo escrito');
    T.campos()[0].value = '12'; T.enviar();
    assert.equal((await r).n, '12');
  });

  test('cancelar, la ✕ y Escape contestan null; tocar afuera no lo cierra; y el foco vuelve a donde estaba', async () => {
    for (const cerrar of [T => T.manda(T.boton('Cancelar'), 'click'), T => T.manda(T.boton('✕'), 'click'),
      T => T.manda(T.campos()[0], 'keydown', { key: 'Escape' })]) {
      const T = abrir(), antes = new T.Nodo('button'); T.doc.activeElement = antes;
      const r = T.C.pedir({ titulo: 'x', campos: [{ id: 'a', valor: 'algo' }] });
      const afuera = T.manda(T.cuadro(), 'mousedown'); T.manda(T.cuadro(), 'click');
      assert.equal(T.C.abierto(), true, 'un dedo mal puesto se llevó lo escrito'); assert.equal(afuera.evitado, true, 'tocar afuera se llevó el cursor');
      cerrar(T);
      assert.equal(await r, null); assert.equal(T.C.abierto(), false); assert.equal(T.doc.activeElement, antes);
    }
  });

  test('las teclas se quedan en el cuadro: Escape no le llega a la página, y Tab da la vuelta', () => {
    const T = abrir(); let llego = 0; T.doc.addEventListener('keydown', () => { llego++; });
    T.C.pedir({ titulo: 'x', campos: [{ id: 'a' }, { id: 'b' }] });
    const si = T.boton('Listo'), equis = T.boton('✕');
    si.focus(); let ev = T.manda(si, 'keydown', { key: 'Tab' });
    assert.equal(ev.evitado, true); assert.equal(T.doc.activeElement, equis);
    ev = T.manda(equis, 'keydown', { key: 'Tab', shiftKey: true });
    assert.equal(T.doc.activeElement, si);
    T.manda(T.campos()[0], 'keydown', { key: 'a' }); T.manda(T.campos()[0], 'keydown', { key: 'Escape' });
    assert.equal(llego, 0, 'una tecla del cuadro la oyó la página, que cierra su propio cuadro con Escape');
  });

  test('abrir otro da por cerrado el primero; y sin página no revienta', async () => {
    const T = abrir();
    const uno = T.C.pedir({ titulo: 'uno', campos: [{ id: 'a' }] }), dos = T.C.pedir({ titulo: 'dos', campos: [{ id: 'a' }] });
    assert.equal(await uno, null); assert.equal(T.doc.body.hijos.length, 1); assert.match(T.cuadro().textContent, /dos/);
    T.enviar(); assert.equal((await dos).a, '');
    const ctx = { Promise }; ctx.self = ctx; vm.runInContext(FUENTE, vm.createContext(ctx));
    assert.equal(await ctx.CuadroPropio.pedir({ titulo: 'x' }), null);
  });

  test('un nombre con etiquetas sale como texto: ni el título, ni el texto, ni una opción pasan por HTML', () => {
    const T = abrir(), MALO = '<img src=x onerror=alert(1)>';
    T.C.pedir({ titulo: MALO, texto: MALO, aceptar: MALO, campos: [{ id: 'a', etiqueta: MALO, valor: MALO, ayuda: MALO },
      { id: 'b', etiqueta: 'b', tipo: 'lista', opciones: [[MALO, MALO]] }], revisa: () => MALO });
    T.enviar();
    assert.equal(T.cuadro().todos(n => n.tagName === 'IMG').length, 0);
    assert.ok(T.cuadro().textContent.split(MALO).length > 6, 'el texto se perdió en vez de pintarse como texto');
    assert.doesNotMatch(FUENTE.replace(/\/\*[\s\S]*?\*\//g, ''), /innerHTML|insertAdjacentHTML|outerHTML|document\.write|\beval\(/);
  });
});

describe('copiar', () => {
  test('con el portapapeles: no abre nada', async () => {
    let quedo = '';
    const T = abrir({ clipboard: { writeText: t => { quedo = t; return Promise.resolve(); } } });
    assert.equal(await T.C.copiar('hola'), true); assert.equal(quedo, 'hola'); assert.equal(T.C.abierto(), false);
  });
  test('si no deja, el camino viejo: el texto va en el evento, nunca en un campo de la página', async () => {
    let quedo = '';
    const T = abrir({ clipboard: { writeText: () => Promise.reject(new Error('no')) },
      execCommand: (c, doc) => { assert.equal(c, 'copy'); assert.equal(doc.body.hijos.length, 0);
        (doc.oyentes.copy || []).forEach(f => f({ clipboardData: { setData: (k, v) => { quedo = v; } }, preventDefault() {} })); return true; } });
    assert.equal(await T.C.copiar('clave-larga', { secreto: true }), true); assert.equal(quedo, 'clave-larga');
    assert.equal((T.doc.oyentes.copy || []).length, 0, 'dejó un oyente que cambia todo lo que se copie después');
  });
  test('si nada deja: a mano, ya seleccionado y sin poder cambiarlo; contesta que NO quedó', async () => {
    const T = abrir(); const r = T.C.copiar('un texto', { titulo: 'Copia el mensaje' }); await asentar();
    const c = T.campos()[0]; assert.equal(c.value, 'un texto'); assert.equal(c.readOnly, true); assert.equal(c.seleccionado, true);
    assert.equal(T.boton('Cancelar'), undefined); T.manda(T.boton('Cerrar'), 'click'); T.enviar(); assert.equal(await r, false);
  });
  test('una clave no sale nunca en la página: contesta false y no abre nada', async () => {
    for (const o of [{}, { clipboard: { writeText: () => Promise.reject(new Error('no')) } }, { execCommand: () => false }]) {
      const T = abrir(o), r = await T.C.copiar('clave-de-alguien', { secreto: true });
      assert.equal(r, false); assert.equal(T.doc.body.hijos.length, 0); assert.equal(T.C.abierto(), false);
    }
  });
});

describe('en el CRM', () => {
  const CRM = fs.readFileSync(path.join(RAIZ, 'panel', 'crm.html'), 'utf8');
  test('la página lo pide, y sale encima del cuadro de siempre', () => {
    assert.match(CRM, /<script src="cuadro-propio\.js(\?v=\d+)?"><\/script>/);
    const suyo = Number(/zIndex = '(\d+)'/.exec(FUENTE)[1]);   // que quede debajo de la puerta: la-puerta-queda-encima
    assert.ok(Number(/\.modal\{[^}]*z-index:(\d+)/.exec(CRM)[1]) < suyo, 'queda detrás del cuadro de siempre');
  });
  test('mientras hay uno abierto, el CRM no se repinta encima (estoyOcupado)', () => {
    const { abrirPanel } = require('./banco-panel'), P = abrirPanel();
    P.ctx.CuadroPropio.abierto = () => true; assert.equal(P.ev('!!estoyOcupado()'), true);
  });
});
