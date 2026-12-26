/* ============================================================================
 * EL BANCO DE LA PISTA EN 3D — 26 de diciembre de 2026
 *
 * No es un archivo de pruebas (por eso no se llama .test.js): es el aparato con
 * el que pruebas/pista-3d.test.js corre DE VERDAD la puerta (app/pista-3d.js) y
 * el juego (los otros cuatro), sin navegador.
 *
 * Por qué no basta con leer el texto: lo que hay que cuidar es lo que PASA.
 * Que quien corre frene donde llega su garantía, que un turbo no sume, que el
 * dibujo vuelva si el teléfono pierde la tarjeta gráfica a mitad de carrera.
 * Eso se prueba corriendo, no con una expresión regular.
 *
 * Trae cuatro cosas de mentira:
 *   · un documento chiquito, que lee el HTML que escriben los archivos;
 *   · una tarjeta gráfica que no dibuja, pero REVISA: ningún número que le
 *     llegue puede ser NaN ni infinito (con uno solo, el teléfono pinta nada);
 *   · un reloj que solo anda cuando la prueba lo dice (`corre`, `pasan`);
 *   · la red: qué archivo llega, cuál no, y cuánto se demora.
 *
 * Los archivos corren en este mismo Node, cada banco con su propia `window`
 * pasada como parámetro. Con vm (como en banco-socio.js) armar los nueve
 * mundos tarda veinte veces más.
 * ==========================================================================*/
'use strict';

const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'app');
const FUENTES = {}, HECHAS = {};
const fuente = f => (FUENTES[f] = FUENTES[f] || fs.readFileSync(path.join(APP, f.split('?')[0]), 'utf8'));
/* lo que cada archivo cree que es global: se lo pasa cada banco */
const GLOBALES = ['window', 'document', 'globalThis', 'self', 'module', 'require', 'localStorage', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'matchMedia', 'navigator', 'history', 'location', 'console'];
/* se compila una sola vez por archivo: son treinta bancos por corrida */
function hecha(f, version) {
  const k = f + '|' + (version || ''); if (HECHAS[k]) return HECHAS[k];
  const s = version ? fuente(f).replace(/VERSION = '[^']+'/, "VERSION = '" + version + "'") : fuente(f);
  return (HECHAS[k] = new Function(...GLOBALES, s + '\n//# sourceURL=' + f));
}

/* ---------- el documento ---------- */
const SIN_CIERRE = /^(br|img|input|hr|meta|link)$/i;
const soltar = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00A0').replace(/&amp;/g, '&');

class Texto { constructor(t) { this.t = t; this.padre = null; } get textContent() { return this.t; } get parentNode() { return this.padre; } }

class Nodo {
  constructor(banco, tag) {
    Object.assign(this, { banco, tagName: tag.toUpperCase(), hijos: [], padre: null, attrs: {}, oyentes: [], hidden: false, disabled: false, value: '' });
    this.style = { setProperty(k, v) { this[k] = String(v); }, removeProperty(k) { delete this[k]; } };
    const yo = this, l = () => (yo.attrs.class || '').split(/\s+/).filter(Boolean), pon = a => { yo.attrs.class = a.join(' '); };
    this.classList = {
      add(...c) { pon([...new Set(l().concat(c))]); }, remove(...c) { pon(l().filter(x => !c.includes(x))); }, contains: c => l().includes(c),
      toggle(c, si) { const v = si === undefined ? !l().includes(c) : !!si; if (v) this.add(c); else this.remove(c); return v; }
    };
  }
  get className() { return this.attrs.class || ''; } set className(v) { this.attrs.class = String(v); }
  get id() { return this.attrs.id || ''; } set id(v) { this.attrs.id = String(v); }
  get src() { return this.attrs.src || ''; } set src(v) { this.attrs.src = String(v); }
  get href() { return this.attrs.href || ''; } set href(v) { this.attrs.href = String(v); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'hidden' || k === 'disabled') this[k] = true; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'hidden' || k === 'disabled') this[k] = false; }
  get parentNode() { return this.padre; }
  get children() { return this.hijos.filter(h => h instanceof Nodo); }
  get firstChild() { return this.hijos[0] || null; } get firstElementChild() { return this.children[0] || null; }
  get isConnected() { let n = this; while (n.padre) n = n.padre; return n === this.banco.doc.documentElement; }
  contains(n) { while (n) { if (n === this) return true; n = n.padre; } return false; }
  appendChild(n) { return this.insertBefore(n, null); }
  insertBefore(n, antes) {
    if (n.padre) n.padre.removeChild(n);
    const i = antes ? this.hijos.indexOf(antes) : this.hijos.length; this.hijos.splice(i < 0 ? this.hijos.length : i, 0, n); n.padre = this;
    if (this.tagName === 'HEAD') this.banco.pedir(n);
    return n;
  }
  removeChild(n) { const i = this.hijos.indexOf(n); if (i >= 0) { this.hijos.splice(i, 1); n.padre = null; } return n; }
  remove() { if (this.padre) this.padre.removeChild(this); }
  get textContent() { return this.hijos.map(h => h.textContent).join(''); }
  set textContent(t) { this.hijos.forEach(h => { h.padre = null; }); this.hijos = []; const n = new Texto(String(t)); n.padre = this; this.hijos.push(n); }
  get innerHTML() { return this.html; }
  set innerHTML(h) { this.hijos.forEach(x => { x.padre = null; }); this.hijos = []; this.html = String(h); leerHtml(this, this.html); }
  todos(f, r) { r = r || []; this.children.forEach(h => { if (f(h)) r.push(h); h.todos(f, r); }); return r; }
  es(s) { return s.split(',').some(p => { const m = /^([a-z]+)?(#[\w-]+)?((?:\.[\w-]+)*)(?:\[([\w-]+)(?:="([^"]*)")?\])?$/i.exec(p.trim()); if (!m) return false;
    return (!m[1] || this.tagName === m[1].toUpperCase()) && (!m[2] || this.id === m[2].slice(1)) && m[3].split('.').filter(Boolean).every(c => this.classList.contains(c)) && (!m[4] || (m[4] in this.attrs && (m[5] === undefined || this.attrs[m[4]] === m[5]))); }); }
  querySelectorAll(s) { const p = s.trim().split(/\s+/), u = p.pop(); return this.todos(n => { if (!n.es(u)) return false; let a = n.padre; for (let i = p.length - 1; i >= 0; i--) { while (a && !(a instanceof Nodo && a.es(p[i]))) a = a.padre; if (!a) return false; a = a.padre; } return true; }); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  closest(s) { let n = this; while (n) { if (n.es(s)) return n; n = n.padre; } return null; }
  addEventListener(t, f) { this.oyentes.push([t, f]); } removeEventListener(t, f) { this.oyentes = this.oyentes.filter(x => x[0] !== t || x[1] !== f); }
  /* `sube`: los toques suben hasta el documento; entrar y salir, no */
  dispara(t, e) {
    const ev = Object.assign({ type: t, target: this, preventDefault() { this.parado = true; }, stopPropagation() {} }, e); let n = this;
    while (n) { n.oyentes.slice().forEach(x => { if (x[0] === t) x[1].call(n, ev); }); n = /^pointer(enter|leave)$/.test(t) ? null : n.padre; }
    if (!/^pointer(enter|leave)$/.test(t)) this.banco.oyentesDoc.slice().forEach(x => { if (x[0] === t) x[1](ev); });
    return ev;
  }
  click() { return this.dispara('click', { detail: 0 }); }
  focus() { this.banco.doc.activeElement = this; } blur() { this.banco.doc.activeElement = this.banco.doc.body; }
  setPointerCapture() {} releasePointerCapture() {} scrollIntoView() {} getAnimations() { return []; }
  /* los sitios fijos son los de la hoja: el tablero arriba, el aviso debajo y la cifra de la llegada */
  medida(cual) { const x = Object.entries({ 'j3-pedal': [0, 92], 'j3-fin': [86, 110], 'j3-chico': [98, 34], 'j3-tablero': [12, 66], 'j3-salta': [0, 37] }).find(e => this.classList.contains(e[0])); return x ? x[1][cual] : cual ? 28 : 0; }
  get offsetWidth() { return Math.max(24, this.textContent.length * 7); } get offsetHeight() { return this.medida(1); } get offsetTop() { return this.medida(0); }
  get clientWidth() { return this.banco.ancho; } get clientHeight() { return this.banco.doc.documentElement.classList.contains('j3-corriendo') ? this.banco.alto : Math.round(this.banco.alto * 0.6); }
  /* `arriba` es lo que hay en la página encima de la isla: el nombre y las pestañas.
     Corriendo tapa toda la pantalla, y ahí no se mueve con la página */
  getBoundingClientRect() {
    const w = this.clientWidth, h = this.clientHeight, es = c => this.classList.contains(c), baja = this.banco.doc.documentElement.classList.contains('j3-corriendo') ? 0 : this.banco.arriba - this.banco.v.scrollY;
    /* el nombre del mundo y su título: al lado de la medalla, no de lado a lado */
    if (!es('j3-cabeza') && this.closest('.j3-cabeza')) return { left: 76, top: baja + 14, right: 240, bottom: baja + 74, width: 164, height: 60, x: 76, y: baja + 14 };
    if (es('j3-pedal')) return { left: w - 106, top: baja + h - 154, right: w - 14, bottom: baja + h - 62, width: 92, height: 92, x: w - 106, y: baja + h - 154 };
    const y = baja + (es('j3-lado') ? h - 130 : 0), al = es('j3') || es('pn-lienzo') || this.tagName === 'CANVAS' ? h : 60; return { left: 0, top: y, right: w, bottom: y + al, width: w, height: al, x: 0, y };
  }
  getContext(cual) { if (this.tagName !== 'CANVAS' || !/webgl/.test(cual)) return null; return this.banco.sinTarjeta ? null : (this.gl = this.gl || tarjeta(this)); }
}

function leerHtml(raiz, html) {
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g; let m, n = raiz;
  while ((m = re.exec(html))) {
    if (m[5] !== undefined) { const t = new Texto(soltar(m[5])); t.padre = n; n.hijos.push(t); continue; }
    if (!m[2]) continue;
    if (m[1]) { let a = n; while (a && a !== raiz && a.tagName !== m[2].toUpperCase()) a = a.padre; if (a && a !== raiz) n = a.padre; continue; }
    const h = new Nodo(raiz.banco, m[2]); (m[3].match(/[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?/g) || []).forEach(x => { const i = x.indexOf('='); h.setAttribute(i < 0 ? x : x.slice(0, i).trim(), i < 0 ? '' : soltar(x.slice(i + 1).trim().slice(1, -1))); });
    h.padre = n; n.hijos.push(h); if (!m[4] && !SIN_CIERRE.test(m[2])) n = h;
  }
}

/* ---------- la tarjeta gráfica ----------
   No dibuja, pero anota y revisa. Los `uniform` los lee del programa que le
   mandan, como la de verdad. */
function tarjeta(lienzo) {
  const cuenta = { malos: [], triangulos: 0, cuadros: 0, vivos: 0, perdida: false };
  const sano = (que, v) => { const a = typeof v === 'number' ? [v] : v; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { cuenta.malos.push(que + '[' + i + '] = ' + a[i]); return; } };
  const fijo = {
    cuenta, getShaderPrecisionFormat: () => ({ precision: 23 }), createShader: () => ({ s: '' }), shaderSource: (s, t) => { s.s = t; }, createProgram: () => ({ u: [] }),
    attachShader: (p, s) => { for (const m of s.s.matchAll(/uniform\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+([^;]+);/g)) m[1].split(',').forEach(n => { n = n.trim(); if (!p.u.includes(n)) p.u.push(n); }); },
    getShaderParameter: () => true, getProgramParameter: (p, q) => (q === 'ACTIVE_UNIFORMS' ? p.u.length : true), getActiveUniform: (p, i) => ({ name: p.u[i] }), getUniformLocation: (p, n) => ({ n }),
    getExtension: n => (n === 'WEBGL_lose_context' ? { loseContext() { if (cuenta.perdida) return; cuenta.perdida = true; } }
      : n === 'OES_vertex_array_object' ? { createVertexArrayOES: () => ({}), bindVertexArrayOES() {}, deleteVertexArrayOES() {} } : null),
    createBuffer: () => { cuenta.vivos++; return {}; }, deleteBuffer: b => { if (b) cuenta.vivos--; },
    bufferData: (a, d) => { if (d && d.length) sano('datos', d); }, drawArrays: (t, a, n) => { if (!Number.isInteger(n) || n < 0) cuenta.malos.push('drawArrays ' + n); if (t === 'TRIANGLES') cuenta.triangulos += n / 3; },
    clear: () => { cuenta.cuadros++; }
  };
  return new Proxy(fijo, { get: (t, k) => {
    if (k in t) return t[k];
    if (/^[A-Z][A-Z0-9_]*$/.test(k)) return k;
    if (/^uniform/.test(k)) return (u, ...v) => { if (!u) return; const x = v[v.length - 1]; if (/Matrix/.test(k)) sano(u.n, x); else if (/v$/.test(k)) sano(u.n, x); else sano(u.n, v); };
    return () => ({});
  } });
}

/* ---------- el banco ----------
   `o`:  sinTarjeta     el teléfono no da WebGL
         sin            archivos que no llegan        tarda      { archivo: ms }
         version        { archivo: 'otra' }: llegó uno de otra versión
         quieto         «menos movimiento» puesto     raton      se usa con ratón
         ancho, alto    la pantalla                   guardado   localStorage al abrir
         sinPuerta      la página sin pista-3d.js     sinCuadros sin requestAnimationFrame */
function abrirBanco(o) {
  o = o || {};
  const banco = { ancho: o.ancho || 390, alto: o.alto || 780, arriba: o.arriba || 0, mirones: [], sinTarjeta: !!o.sinTarjeta, pedidos: [], oyentesDoc: [], errores: [] };
  const local = Object.assign({}, o.guardado), oyentesVentana = []; let ahora = 1000, cola = [], numero = 0, cuadros = [], conHoja = false;
  const doc = {
    hidden: false, currentScript: null, addEventListener(t, f) { banco.oyentesDoc.push([t, f]); }, removeEventListener(t, f) { banco.oyentesDoc = banco.oyentesDoc.filter(x => x[0] !== t || x[1] !== f); },
    createElement: t => new Nodo(banco, t), createElementNS: (n, t) => new Nodo(banco, t), getElementById: id => doc.documentElement.todos(n => n.id === id)[0] || null,
    querySelector: s => doc.documentElement.querySelector(s), querySelectorAll: s => doc.documentElement.querySelectorAll(s)
  };
  banco.doc = doc; doc.documentElement = new Nodo(banco, 'html'); doc.head = new Nodo(banco, 'head'); doc.body = new Nodo(banco, 'body'); doc.activeElement = doc.body;
  const v = {
    document: doc, devicePixelRatio: 2, innerWidth: banco.ancho, innerHeight: banco.alto, scrollX: 0, scrollY: 0, scrollTo() {}, scrollBy(x, y) { v.scrollY += y; },
    navigator: { hardwareConcurrency: 8, vibrate(x) { banco.vibro = (banco.vibro || 0) + 1; return !!x; } }, location: { href: 'https://tugarantia.net/app/socio.html', hash: '' },
    localStorage: { getItem: k => (k in local ? local[k] : null), setItem: (k, x) => { local[k] = String(x); }, removeItem: k => { delete local[k]; } },
    /* avisa cuando algo cambió de tamaño: al correr a pantalla completa el lienzo crece */
    ResizeObserver: class { constructor(f) { this.f = f; this.n = []; banco.mirones.push(this); } observe(n) { this.n.push([n, '']); } unobserve() {} disconnect() { banco.mirones = banco.mirones.filter(x => x !== this); } },
    WebGLRenderingContext: function () {}, PointerEvent: function () {}, Float32Array,
    performance: { now: () => ahora }, setTimeout: (f, ms) => { cola.push({ id: ++numero, en: ahora + (Number(ms) || 0), f }); return numero; }, clearTimeout: id => { cola = cola.filter(x => x.id !== id); },
    setInterval: () => 0, clearInterval() {}, requestAnimationFrame: f => { cuadros.push(f); return cuadros.length; }, cancelAnimationFrame() {},
    matchMedia: q => ({ matches: /reduced-motion/.test(q) ? !!o.quieto : /hover/.test(q) ? !!o.raton : false, addEventListener() {}, addListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: n => (n === '--j3-listo' ? (conHoja ? '1' : '') : /^--/.test(n) ? '1' : '') }),
    history: { largo: 1, pushState() { this.largo++; }, back() { this.largo--; v.setTimeout(() => v.dispara('popstate', {}), 0); } },
    addEventListener(t, f) { oyentesVentana.push([t, f]); }, removeEventListener(t, f) { const i = oyentesVentana.findIndex(x => x[0] === t && x[1] === f); if (i >= 0) oyentesVentana.splice(i, 1); },
    dispara(t, e) { oyentesVentana.slice().forEach(x => { if (x[0] === t) x[1](e || {}); }); },
    console: { log() {}, warn() {}, error: e => { banco.errores.push(e); } }
  };
  v.window = v; banco.v = v;
  if (o.sinCuadros) delete v.requestAnimationFrame;
  function correr(f) {
    doc.currentScript = { src: f };
    hecha(f, (o.version || {})[f]).apply(v, GLOBALES.map(g => (g === 'globalThis' || g === 'self' ? v : g === 'module' || g === 'require' ? undefined : v[g])));
    doc.currentScript = null;
  }
  /* Lo que la puerta pide al ponerlo en <head>. Los guiones corren EN ORDEN,
     como con `async` en falso: uno que ya llegó espera a los de antes. */
  const enFila = [];
  banco.pedir = n => {
    const f = n.tagName === 'SCRIPT' ? n.src : n.tagName === 'LINK' ? n.href : ''; if (!f) return; banco.pedidos.push(f);
    const falta = (o.sin || []).includes(f), x = { listo: false, corra() { if (falta) { if (n.onerror) n.onerror({}); return; } if (n.tagName === 'LINK') conHoja = true; else correr(f); if (n.onload) n.onload({}); } };
    if (n.tagName === 'SCRIPT') enFila.push(x);
    v.setTimeout(() => { x.listo = true; if (n.tagName !== 'SCRIPT') x.corra(); while (enFila[0] && enFila[0].listo) enFila.shift().corra(); }, (o.tarda || {})[f] || 5);
  };
  /* que pase el tiempo, sin pintar cuadros */
  function pasan(ms) { const fin = ahora + ms; for (;;) { let x = null; cola.forEach(c => { if (c.en <= fin && (!x || c.en < x.en || (c.en === x.en && c.id < x.id))) x = c; }); if (!x) break; cola.splice(cola.indexOf(x), 1); ahora = Math.max(ahora, x.en); x.f(); } ahora = fin; }
  function medidas() { banco.mirones.slice().forEach(m => { let otra = false; m.n.forEach(x => { const t = x[0].clientWidth + 'x' + x[0].clientHeight; if (t !== x[1]) { x[1] = t; otra = true; } }); if (otra) m.f(); }); }
  /* y pintándolos: `mira` se llama después de cada uno y corta si dice que sí */
  function corre(seg, mira, paso) { const p = paso || 1 / 30; for (let t = 0; t < seg; t += p) { pasan(p * 1000); const l = cuadros; cuadros = []; l.forEach(f => f(ahora)); medidas(); if (mira && mira()) return t; } return seg; }

  [doc.head, doc.body].forEach(n => { doc.documentElement.hijos.push(n); n.padre = doc.documentElement; });
  const cuerpo = new Nodo(banco, 'div'); cuerpo.id = 'cuerpo'; const hoja = new Nodo(banco, 'div'); hoja.id = 'pnHoja'; doc.body.appendChild(cuerpo); doc.body.appendChild(hoja);
  ['motor.js', 'pista-niveles.js', 'misiones.js'].concat(o.sinPuerta ? [] : ['pista-3d.js']).forEach(correr);
  const PN = v.PistaNiveles;
  return Object.defineProperties(banco, Object.getOwnPropertyDescriptors({
    v, cuerpo, local, PN, pasan, corre, correr, oyentesVentana,
    get puerta() { return v.Pista3D; }, get juego() { return v.Pista3D && v.Pista3D.juego(); }, get hero() { return doc.getElementById('pnHero'); },
    get estado() { const j = v.Pista3D && v.Pista3D.juego(); return j ? j.prueba.estado() : null; },
    get caja() { return cuerpo.querySelector('.j3'); }, get gl() { const c = cuerpo.querySelector('canvas'); return c && c.gl; },
    clase: c => doc.documentElement.classList.contains(c),
    /* lo mismo que hace irA('pista') en la página */
    abre(d, entrando) { cuerpo.innerHTML = PN.vista(d); return PN.montar({ entrando: entrando !== false }); },
    /* y lo mismo que hace al irse a otra pestaña */
    sale() { PN.detener(); if (PN.abierta()) PN.cerrar(); cuerpo.innerHTML = '<p>Inicio</p>'; },
    /* que baje y se arme */
    lista(seg) { return corre(seg || 3, () => !!cuerpo.querySelector('.j3-ya')); }
  }));
}

/* Lo que LEE una persona: sin los dibujos y sin etiquetas. */
const plano = n => { const t = []; (function ve(x) { x.hijos.forEach(h => { if (h instanceof Texto) t.push(h.t); else if (h.tagName !== 'SVG' && !h.hidden) { t.push(' '); ve(h); t.push(' '); } }); })(n); return t.join('').replace(/\s+/g, ' ').trim(); };

module.exports = { abrirBanco, plano, fuente, APP };
