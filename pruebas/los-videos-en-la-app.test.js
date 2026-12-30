/* ============================================================================
 * LOS VIDEOS, DENTRO DE LA APP Y DEL REGISTRO — 30 de diciembre de 2026
 *
 *   node --test pruebas/los-videos-en-la-app.test.js
 *
 * «¿Para qué sirve?» y «Cómo funciona» estaban solo en la página pública. Quien
 * abría el enlace del registro, o ya tenía su cuenta, no los veía nunca. Ahora
 * se tocan también en play/ y en la app del cliente (app/videos-app.js), en un
 * cuadro que tapa la pantalla y se cierra solo de tres maneras: «Cerrar», la
 * flecha de atrás del celular, o el botón del final.
 *
 * Lo que se cuida aquí, en orden de lo que más cuesta si se rompe:
 *
 *   1. DÓNDE SE OFRECEN: donde sirven, y nunca encima de lo que la persona vino
 *      a hacer (pagar, entrar, su cédula). Con la marca de PlataChat, en ninguna
 *      parte. Y sin este archivo las páginas quedan como estaban.
 *   2. SON LOS MISMOS DE LA PÁGINA: su título, sus segundos, sus archivos y el
 *      mensaje de WhatsApp. No hay otra versión que se quede vieja.
 *   3. NADIE GASTA DATOS SIN TOCARLOS.
 *   4. EL CUADRO: suena porque lo pidieron, se cierra de verdad, y la flecha de
 *      atrás cierra el video y no la app.
 *   5. MIENTRAS LO MIRA, la página no se recarga sola debajo.
 *   6. MANDARLO CON SU CÓDIGO, si tiene uno.
 *
 * LO QUE ESTO NO DICE: que se vea bien ni que suene. Eso se tocó en un Chrome sin
 * ventana, en celular y en computador; en un iPhone de verdad, todavía no.
 * ==========================================================================*/
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SITIO = require('./sitio-publico.js');
const { abrirSocio, RAIZ } = require('./banco-socio.js');
const { abrirPlay } = require('./banco-play.js');
const { asentar } = require('./esperar.js');
const A = require('../herramientas/videos/armar.js');
const VT = require('../app/videos.js');
/* Se pide adentro: si el archivo no está, cae cada prueba con su nombre. */
const VA = () => require('../app/videos-app.js');

const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const existe = f => fs.existsSync(path.join(RAIZ, f));
const sinComentarios = t => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
const plano = h => String(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const cuantos = (h, re) => (h.match(re) || []).length;

const G = A.guiones(A.cifras());
const CUALES = ['para-que-sirve', 'como-funciona'];
const PAGINA = { 'para-que-sirve': SITIO.PORTADA, 'como-funciona': SITIO.COMO_FUNCIONA };

/* ---------------------------------------------------------------- la app, con y sin cuenta */
const AHORA = Date.parse('2026-12-30T22:00:00Z'), DIA = 86400000;
const PAQUETE = { garantia: { total: 145000, acumulada: 145000 }, creditos: [], respaldados: [],
  socio: { codigo: 'CL-0007' }, perfil: { datos: {} }, referidos: { total: 0, pagaron: 0, lista: [] } };
const conCuenta = JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: AHORA + 30 * DIA, celular: '3001112222',
  paquete: { nombre: 'Adriana Prueba', datos: PAQUETE, actualizado_en: '2026-12-30T10:00:00Z', origen: 'nube', cedula: '3001112222' } });
const sinJuntar = JSON.stringify({ access_token: 'a', refresh_token: 'r', expira_en: AHORA + 30 * DIA, celular: '3001112222' });
const nube = o => url => {
  if (/rpc\/mi_cuenta$/.test(url)) return { status: 200, cuerpo: o.junta
    ? { ok: true, vinculada: true, nombre: 'Adriana Prueba', datos: PAQUETE, actualizado_en: '2026-12-30T10:00:00Z' } : { ok: true, vinculada: false } };
  if (/rpc\/mi_registro$/.test(url)) return { status: 200, cuerpo: { ok: true, registro: { estado: 'nuevo', creado_en: '2026-12-30T14:55:00Z' } } };
  if (/rpc\/chat_leer_sesion$/.test(url)) return { status: 200, cuerpo: { ok: true, mensajes: [] } };
  if (/rpc\/mi_codigo_de_invitar$/.test(url) && o.codigo) return { status: 200, cuerpo: Object.assign({ ok: true, codigo: 'LAURA-7K2M', activo: true, entraron: 0 }, o.codigo) };
  return { status: 404, cuerpo: { message: 'no existe' } };
};
async function app(sesion, o) {
  o = o || {};
  const B = abrirSocio(Object.assign({ ahora: AHORA, local: sesion ? { socio_cuenta: sesion } : {}, red: nube({ junta: sesion === conCuenta, codigo: o.codigo }) }, o.banco));
  await asentar(); await asentar();
  return B;
}
const entrar = B => B.elem('entrarCuerpo').innerHTML;
const cuerpo = B => B.elem('cuerpo').innerHTML;

/* En orden, de arriba abajo: cada trozo tiene que estar, y después del anterior. */
function enOrden(html, trozos, que) {
  let va = -1;
  trozos.forEach(t => {
    const i = html.indexOf(t, va + 1);
    assert.ok(i > va, que + ': no encontré «' + t + '» donde va (después de lo anterior)');
    va = i;
  });
}
const los = h => [...h.matchAll(/data-vt="([^"]+)"/g)].map(m => m[1]);

/* ==========================================================================
 * 1. DÓNDE
 * ======================================================================== */
describe('1 · dónde se ofrecen', () => {
  test('en la portada del registro, los dos: debajo de la calculadora y antes de «Abre tu cuenta»', () => {
    const P = abrirPlay(), h = P.elems.cuerpo.innerHTML;
    assert.deepEqual(P.fallos, []);
    assert.deepEqual(los(h), CUALES);
    enOrden(h, ['pedirSinCuenta', 'data-vt="para-que-sirve"', 'data-vt="como-funciona"', 'Abre tu cuenta'].filter(t => t !== 'pedirSinCuenta' || h.includes(t)), 'la portada del registro');
    /* La calculadora sigue primero: es lo que la persona vino a mover. */
    assert.ok(h.indexOf('data-vt') > h.indexOf('type="range"'), 'los videos le quitaron el puesto a la calculadora');
  });

  test('en el primer paso del registro, uno solo, debajo de la tarjeta; en los demás pasos, ninguno', () => {
    const P = abrirPlay({ hash: '#registro' });
    P.ev('abrirRegistro()');
    const h = P.elems.cuerpo.innerHTML;
    assert.match(h, /Paso 1 de/);
    assert.deepEqual(los(h), ['como-funciona']);
    assert.ok(h.indexOf('data-vt') > h.indexOf('id="btnVolver"'), 'el video quedó encima de lo que la persona tiene que hacer');
    const pasos = P.ev('PASOS.length');
    for (let i = 1; i < pasos; i++) {
      P.ev('pintarRegistro(' + i + ')');
      assert.deepEqual(los(P.elems.cuerpo.innerHTML), [], 'salió un video en el paso ' + (i + 1));
    }
  });

  test('a quien volvió solo por sus fotos no se le explica nada: ya estaba adentro', () => {
    const P = abrirPlay({ hash: '#registro' });
    P.ev('abrirRegistro()');
    P.ev("VOLVER_TRAS_LAS_FOTOS = { paso: 'rostro', intento: String(REGISTRO.intento || '') }; pintarRegistro(0)");
    assert.match(P.elems.cuerpo.innerHTML, /volverTrasLasFotos\(\)/, 'el caso de prueba no es el de las fotos');
    assert.deepEqual(los(P.elems.cuerpo.innerHTML), []);
  });

  test('con la marca de PlataChat no sale ninguno: son los de Tu Garantía', () => {
    const P = abrirPlay({ search: '?marca=platachat', hash: '#registro' });
    P.ev('pintarRegistro(0)');
    assert.equal(P.ev('MARCA'), 'platachat');
    assert.deepEqual(los(P.elems.cuerpo.innerHTML), []);
  });

  test('en «Entrar» de la app, los dos: después de «¿Todavía no te has registrado?»', async () => {
    const h = entrar(await app(''));
    assert.deepEqual(los(h), CUALES);
    enOrden(h, ['id="btnEntrar"', '¿Todavía no te has registrado?', 'data-vt="para-que-sirve"', 'data-vt="como-funciona"'], '«Entrar»');
  });

  test('en Inicio, los dos, debajo de su garantía: lo que debe y lo que puede pedir van antes', async () => {
    const h = cuerpo(await app(conCuenta));
    assert.deepEqual(los(h), CUALES);
    enOrden(h, ['irA(\'calc\')', 'Tu garantía', 'data-vt="para-que-sirve"', 'data-vt="como-funciona"', 'Cómo funciona esto'], 'Inicio');
  });

  test('en «Cómo funciona esto», el video de cómo funciona va antes de las reglas escritas', async () => {
    const B = await app(conCuenta);
    B.ev('verReglas()');
    const h = cuerpo(B);
    assert.deepEqual(los(h), ['como-funciona']);
    enOrden(h, ['Cómo funciona esto', 'data-vt="como-funciona"', 'El costo'], 'las reglas');
  });

  test('mientras espera la respuesta, debajo de en qué va lo suyo', async () => {
    const h = entrar(await app(sinJuntar));
    assert.deepEqual(los(h), ['como-funciona']);
    enOrden(h, ['id="sjTit"', 'Volver a mirar', 'data-vt="como-funciona"'], 'la cuenta que espera');
  });

  test('si el archivo no llega, las páginas quedan como estaban y no ofrecen nada', async () => {
    const P = abrirPlay({ sinVideos: true });
    assert.deepEqual(P.fallos, []);
    assert.ok(P.elems.cuerpo.innerHTML.includes('Abre tu cuenta'));
    assert.ok(!/en video|data-vt/i.test(P.elems.cuerpo.innerHTML));
    P.ev('abrirRegistro()');
    assert.ok(!/en video|data-vt/i.test(P.elems.cuerpo.innerHTML));
    for (const s of ['', conCuenta, sinJuntar]) {
      const B = await app(s, { banco: { sin: ['videos-app.js'] } }), h = s === conCuenta ? cuerpo(B) : entrar(B);
      assert.ok(h.length > 500, 'la app quedó en blanco');
      assert.ok(!/en video|data-vt/i.test(h));
    }
  });
});

/* ==========================================================================
 * 2. LOS MISMOS
 * ======================================================================== */
describe('2 · son los mismos de la página', () => {
  for (const cual of CUALES) {
    test('«' + G[cual].titulo + '»: su título, sus segundos, sus archivos y su mensaje', () => {
      const v = VA().VIDEOS[cual], publica = sinComentarios(SITIO.leer(PAGINA[cual]));
      assert.equal(v.titulo, G[cual].titulo);
      assert.equal(v.segundos, Math.round(G[cual].dura), 'cambió lo que dura y aquí quedó lo de antes');
      const ancla = /<a class="cine"([^>]*)>/.exec(publica)[1], dato = n => new RegExp('\\b' + n + '="([^"]*)"').exec(ancla)[1];
      assert.equal(v.entero, dato('data-titulo'));
      const w = /<a class="mandar"[^>]*?href="https:\/\/wa\.me\/\?text=([^"]+)"/.exec(publica);
      assert.equal(v.texto, decodeURIComponent(w[1]), 'la app manda otra cosa que la página');
      for (const forma of ['celular', 'computador']) for (const tipo of ['mp4', 'webp']) {
        assert.ok(existe('medios/' + cual + '-' + forma + '.' + tipo));
      }
    });
  }

  test('cada miniatura es un enlace a su video, con su foto, y a quien no la ve se le dice todo', () => {
    const h = VA().tarjeta() + VA().tarjeta({ altas: true }) + CUALES.map(c => VA().renglon(c)).join('');
    const enlaces = [...h.matchAll(/<a class="[^"]*"([^>]*)>([\s\S]*?)<\/a>/g)];
    assert.equal(enlaces.length, 6);
    enlaces.forEach(([, at, dentro]) => {
      const dato = n => (new RegExp('\\b' + n + '="([^"]*)"').exec(at) || [])[1], cual = dato('data-vt'), v = VA().VIDEOS[cual];
      assert.equal(dato('href'), '../medios/' + cual + '-celular.mp4');
      /* Sin guion abre el archivo: en otra pestaña, que el registro va por la mitad. */
      assert.equal(dato('target'), '_blank');
      assert.equal(dato('rel'), 'noopener noreferrer');
      assert.equal(dato('aria-label'), 'Ver el video: ' + v.entero + (/[?.!]$/.test(v.entero) ? ' ' : '. ') + 'Dura ' + v.segundos + ' segundos, con voz y música');
      assert.ok(plano(dentro).includes(v.segundos + ' segundos'), 'no dice cuánto dura: ' + plano(dentro));
      [...dentro.matchAll(/(?:src|srcset)="([^"]+)"/g)].forEach(m => {
        assert.match(m[1], new RegExp('^\\.\\./medios/' + cual + '-(?:celular|computador)\\.webp$'));
        assert.ok(existe(m[1].replace('../', '')));
      });
    });
  });

  test('el botón del final cae donde cada video dejó el suyo dibujado, como en la página', () => {
    const regla = (hoja, sel) => { const m = new RegExp('(?:^|[}\\s])' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}').exec(hoja); return m && m[1]; };
    const alto = r => (/top:([\d.]+)%/.exec(r || '') || [])[1], mia = sinComentarios(leer('app/videos-app.css'));
    for (const cual of CUALES) {
      const suya = sinComentarios(SITIO.leer(PAGINA[cual])), corte = suya.indexOf('@media (max-width:900px)');
      const propio = /@media \(min-width:901px\)\{\.cine\.acabo \.cine-pide\{top:([\d.]+)%\}\}/.exec(suya);
      const enPc = propio ? propio[1] : alto(regla(suya.slice(0, corte), '.cine.acabo .cine-pide'));
      const enPcMia = alto(regla(mia, '.vt-acostado.vt-' + cual + ' .cine.acabo .cine-pide')) || alto(regla(mia, '.vt .cine.acabo .cine-pide'));
      assert.ok(enPc && enPcMia === enPc, cual + ' acostado: en la página va a ' + enPc + '% y aquí a ' + enPcMia + '%');
      const cel = [...suya.matchAll(/\.cine\.acabo \.cine-pide\{left:50%;top:([\d.]+)%/g)].map(m => m[1]);
      assert.deepEqual(cel, [alto(regla(mia, '.vt-parado .cine.acabo .cine-pide'))], cual + ' parado');
    }
    const m = mundo(); m.tocar(m.mini['como-funciona']);
    assert.ok(m.cuadro().className.split(' ').includes('vt-como-funciona'), 'la hoja no sabe cuál de los dos es');
  });

  test('las dos páginas están a un piso de medios/: por eso sirve la misma dirección', () => {
    for (const pagina of ['app/socio.html', 'play/index.html']) {
      assert.ok(existe(path.posix.join(path.posix.dirname(pagina), '../medios/como-funciona-celular.mp4')));
    }
  });
});

/* ==========================================================================
 * 3. LOS DATOS
 * ======================================================================== */
describe('3 · nadie gasta datos sin tocarlos', () => {
  test('lo único que se baja es la foto, y solo cuando la persona se acerca a ella', () => {
    const h = VA().tarjeta() + VA().tarjeta({ altas: true }) + CUALES.map(c => VA().renglon(c)).join('');
    assert.ok(!/<video\b|preload|autoplay/.test(h));
    const fotos = [...h.matchAll(/<img\b[^>]*>/g)].map(m => m[0]);
    assert.equal(fotos.length, 6);
    fotos.forEach(f => { assert.match(f, /\bloading="lazy"/); assert.match(f, /\bdecoding="async"/); assert.match(f, /\balt=""/); assert.match(f, /\bwidth="\d+" height="\d+"/); });
  });

  for (const pagina of ['app/socio.html', 'play/index.html']) {
    test(pagina + ' pide los dos archivos en su orden, con su hoja, y su reja deja pasar un video de aquí', () => {
      const html = leer(pagina), limpio = sinComentarios(html), pre = pagina.startsWith('app/') ? '' : '../app/';
      const uno = limpio.search(new RegExp('<script src="' + pre.replace(/\./g, '\\.') + 'videos\\.js(?:\\?v=\\d+)?"></script>'));
      const dos = limpio.search(new RegExp('<script src="' + pre.replace(/\./g, '\\.') + 'videos-app\\.js(?:\\?v=\\d+)?"></script>'));
      assert.ok(uno > 0 && dos > uno, 'videos-app.js usa lo de videos.js: va después');
      assert.ok(limpio.includes('<link rel="stylesheet" href="' + pre + 'videos-app.css">'));
      const reja = (/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html) || [])[1] || '';
      assert.match(reja, /media-src 'self'(?:;|$)/, 'se tocaría y no pasaría nada');
    });
  }

  test('sin señal la app abre completa: los archivos nuevos van en la precarga; los videos, no', () => {
    const SW = leer('sw.js'), i = SW.indexOf('const ARCHIVOS = ['), lista = SW.slice(i, SW.indexOf('].map(f => BASE + f)', i)).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.match(lista, /'app\/videos-app\.js(?:\?v=\d+)?'/);
    assert.match(lista, /'app\/videos-app\.css'/);
    assert.ok(!/'[^']*\.mp4'/.test(lista));
  });

  test('no guarda nada en el teléfono ni le cuenta a nadie quién lo vio', () => {
    const js = sinComentarios(leer('app/videos-app.js'));
    assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|document\.cookie/.test(js));
    assert.match(leer('app/videos-app.js'), /TG_LLEGARON/, 'no firma al llegar');
  });
});

/* ==========================================================================
 * 4. EL CUADRO
 *
 * Un documento de mentira con lo justo: etiquetas, clases, atributos, quién está
 * adentro de quién, toques que suben, y un historial que contesta tarde, como el
 * de verdad (history.back() no avisa en el acto).
 * ======================================================================== */
function mundo(o) {
  o = Object.assign({ ancho: 390, alto: 844 }, o);
  class E {
    constructor(tag) { this.tag = tag; this.at = {}; this.hijos = []; this.parentNode = null; this.oyentes = {}; this.className = ''; this.hidden = false; this.textContent = ''; }
    setAttribute(n, v) { this.at[n] = String(v); if (n === 'class') this.className = String(v); } removeAttribute(n) { delete this.at[n]; } getAttribute(n) { return n in this.at ? this.at[n] : null; }
    addEventListener(t, f) { (this.oyentes[t] = this.oyentes[t] || []).push(f); }
    removeEventListener(t, f) { this.oyentes[t] = (this.oyentes[t] || []).filter(x => x !== f); }
    disparar(t, ev) { (this.oyentes[t] || []).slice().forEach(f => f(Object.assign({ type: t, target: this }, ev))); }
    appendChild(h) { return this.insertBefore(h, null); }
    insertBefore(h, antes) { h.parentNode = this; const i = antes ? this.hijos.indexOf(antes) : -1; if (antes && i >= 0) this.hijos.splice(i, 0, h); else this.hijos.push(h); return h; }
    removeChild(h) { this.hijos.splice(this.hijos.indexOf(h), 1); h.parentNode = null; return h; }
    contains(h) { for (; h; h = h.parentNode) if (h === this) return true; return false; }
    get nextSibling() { const p = this.parentNode; return p ? p.hijos[p.hijos.indexOf(this) + 1] || null : null; }
    focus() { doc.activeElement = this; }
    get todo() { return this.hijos.flatMap(h => [h, ...h.todo]); }
    querySelector(s) { return this.todo.find(h => (s.startsWith('.') ? h.className.split(' ').includes(s.slice(1)) : h.tag === s)) || null; }
    querySelectorAll(s) { return this.todo.filter(h => (s.startsWith('.') ? h.className.split(' ').includes(s.slice(1)) : h.tag === s)); }
  }
  const doc = new E('#documento'), pasado = [];
  doc.documentElement = doc.appendChild(new E('html'));
  doc.body = doc.documentElement.appendChild(new E('body'));
  doc.videos = [];
  doc.createElement = tag => {
    const e = new E(tag);
    if (tag === 'video') {
      e.paused = true; e.intentos = 0; e.cargas = 0;
      e.canPlayType = () => (o.sinMp4 ? '' : 'maybe');
      e.play = () => { e.intentos++; e.paused = false; e.disparar('play'); return Promise.resolve(); };
      e.pause = () => { e.paused = true; }; e.load = () => { e.cargas++; };
      doc.videos.push(e);
    }
    if (tag === 'dialog' && !o.sinCuadro) {
      e.open = false;
      e.showModal = () => { assert.ok(doc.contains(e), 'un cuadro que no está en la página no se puede abrir'); e.open = true; };
      e.close = () => { if (!e.open) return; e.open = false; cola.push(() => e.disparar('close')); };   // «close» llega después
    }
    return e;
  };
  /* El historial: dos pasos, el de la página y el que ponga el cuadro. */
  const cola = [], relojes = [], oyen = {};
  const ventana = {
    innerWidth: o.ancho, innerHeight: o.alto,
    history: {
      pushState(x) { if (o.sinHistorial) throw new Error('no'); pasado.push(x); },
      back() { ventana.atras++; if (o.historialMudo) return; cola.push(() => { pasado.pop(); (oyen.popstate || []).slice().forEach(f => f({})); }); }
    },
    atras: 0,
    addEventListener(t, f) { (oyen[t] = oyen[t] || []).push(f); }, removeEventListener(t, f) { oyen[t] = (oyen[t] || []).filter(x => x !== f); },
    setTimeout(f, ms) { relojes.push({ f, ms, vivo: true }); return relojes.length; }, clearTimeout(i) { if (relojes[i - 1]) relojes[i - 1].vivo = false; }
  };
  /* La página: un botón cualquiera y las dos miniaturas. */
  const pidio = [], mini = {};
  const otro = doc.body.appendChild(new E('button'));
  CUALES.forEach(c => { const a = doc.body.appendChild(new E('a')); a.setAttribute('data-vt', c); a.setAttribute('href', '../medios/' + c + '-celular.mp4'); mini[c] = a; a.foto = a.appendChild(new E('img')); });
  const VID = VA().crear(Object.assign({ doc, ventana, pedir: c => pidio.push([c, VID.abierto(), pasado.length]) }, o.crear));
  /* Un toque sube de la foto al enlace, al cuadro y al documento, como en un teléfono. */
  const tocar = (e, ev) => {
    let frenado = false;
    const x = Object.assign({ type: 'click', target: e, button: 0, defaultPrevented: false, preventDefault() { frenado = true; x.defaultPrevented = true; } }, ev);
    for (let n = e; n; n = n.parentNode) (n.oyentes.click || []).slice().forEach(f => f(x));
    return frenado;
  };
  const pasa = () => { while (cola.length) cola.shift()(); };
  const flecha = () => { pasado.pop(); (oyen.popstate || []).slice().forEach(f => f({})); pasa(); };
  return { doc, ventana, VID, mini, otro, tocar, pasa, flecha, pasado, pidio, relojes, oyen,
    cuadro: () => doc.body.hijos.find(h => h.tag === 'dialog') || null, video: () => { const c = doc.body.hijos.find(h => h.tag === 'dialog'); return c && c.querySelector('video'); } };
}

describe('4 · el cuadro', () => {
  test('al tocar la foto se abre encima de todo, con sonido y andando, y ese toque no abre el archivo', () => {
    const m = mundo();
    assert.ok(m.doc.videos.every(v => !v.src), 'pidió un video sin que nadie lo tocara');
    assert.equal(m.tocar(m.mini['como-funciona'].foto), true);
    const c = m.cuadro(), v = m.video();
    assert.equal(c.open, true);
    assert.ok(m.VID.abierto());
    assert.equal(v.src, '../medios/como-funciona-celular.mp4');
    assert.equal(v.intentos, 1);
    assert.ok(!v.muted && !('muted' in v.at), 'sale mudo');
    const titulo = c.todo.find(e => e.at.id === c.at['aria-labelledby']);
    assert.equal(titulo.textContent, 'Cómo funciona');
    assert.equal(v.at['aria-label'], 'Cómo funciona Tu Garantía');
  });

  test('parado en el celular y acostado en el computador; y así se quedan la hoja y el video, los dos', () => {
    for (const [ancho, alto, forma, clase] of [[390, 844, 'celular', 'vt-parado'], [320, 480, 'celular', 'vt-parado'], [768, 1024, 'celular', 'vt-parado'], [1366, 700, 'computador', 'vt-acostado'], [844, 390, 'computador', 'vt-acostado']]) {
      const m = mundo({ ancho, alto });
      m.tocar(m.mini['para-que-sirve']);
      assert.equal(m.video().src, '../medios/para-que-sirve-' + forma + '.mp4', ancho + '×' + alto);
      assert.ok(m.cuadro().className.split(' ').includes(clase), ancho + '×' + alto);
    }
  });

  test('lo de atrás se queda quieto mientras tanto, y vuelve a moverse al cerrar', () => {
    const m = mundo(); m.doc.documentElement.className = 'algo-suyo';
    m.tocar(m.mini['como-funciona']);
    assert.deepEqual(m.doc.documentElement.className.split(' ').sort(), ['algo-suyo', 'vt-abierto']);
    m.VID.cerrar(); m.pasa();
    assert.equal(m.doc.documentElement.className, 'algo-suyo');
  });

  test('«Cerrar» calla el video, deja de bajarlo, quita el cuadro y vuelve a la miniatura', () => {
    const m = mundo();
    m.tocar(m.mini['como-funciona']);
    const v = m.video(), boton = m.cuadro().querySelector('.vt-cerrar');
    assert.equal(boton.tag, 'button'); assert.equal(boton.at.type, 'button'); assert.equal(boton.textContent, 'Cerrar');
    m.tocar(boton);
    assert.equal(v.paused, true);
    assert.ok(!('src' in v.at) && v.cargas === 1, 'el video se sigue bajando después de cerrarlo');
    assert.equal(m.cuadro(), null);
    m.pasa();
    assert.equal(m.VID.abierto(), false);
    assert.equal(m.doc.activeElement, m.mini['como-funciona']);
    assert.equal(m.pasado.length, 0, 'quedó un paso de más: la flecha de atrás no haría nada');
    assert.equal(m.ventana.atras, 1);
    assert.deepEqual(m.pidio, []);
    /* Y se puede volver a abrir, las veces que quiera. */
    m.tocar(m.mini['para-que-sirve']);
    assert.ok(m.video());
  });

  test('la flecha de atrás del celular cierra el video, y no la app', () => {
    const m = mundo();
    m.tocar(m.mini['como-funciona']);
    assert.equal(m.pasado.length, 1, 'sin ese paso, atrás se saldría de la app');
    m.flecha();
    assert.equal(m.cuadro(), null);
    assert.equal(m.VID.abierto(), false);
    assert.equal(m.ventana.atras, 0, 'retrocedió dos veces: una la persona y otra el cuadro');
    assert.equal(m.pasado.length, 0);
    assert.equal((m.oyen.popstate || []).length, 0);
  });

  test('si lo cierra el navegador (Esc, o la flecha en un Android nuevo), se recoge igual', () => {
    const m = mundo();
    m.tocar(m.mini['como-funciona']);
    const v = m.video();
    m.cuadro().close(); m.pasa();
    assert.equal(m.cuadro(), null); assert.equal(v.paused, true); assert.equal(m.VID.abierto(), false);
    assert.equal(m.pasado.length, 0);
    assert.equal(m.ventana.atras, 1);
  });

  test('el botón del final cierra, espera a que la página vuelva a su sitio, y ahí sí lleva a pedir', () => {
    const m = mundo();
    m.tocar(m.mini['para-que-sirve']);
    m.video().disparar('ended');
    const b = m.cuadro().querySelector('.cine-pide');
    assert.equal(b.textContent, VT.PIDE);
    assert.equal(m.tocar(b), true, 'el toque se fue por el enlace en vez de seguir en la página');
    assert.equal(m.cuadro(), null);
    /* Todavía no: si pide antes de que el historial vuelva, la dirección que deje la página
       (#registro) se la lleva la vuelta, y una recarga lo sacaría del registro. */
    assert.deepEqual(m.pidio, []);
    m.pasa();
    assert.deepEqual(m.pidio, [['para-que-sirve', false, 0]]);
  });

  test('«Verlo otra vez» lo repite ahí mismo', () => {
    const m = mundo();
    m.tocar(m.mini['como-funciona']);
    const v = m.video(); v.paused = true; v.disparar('ended');
    m.tocar(m.cuadro().querySelector('.cine-otra'));
    assert.equal(v.intentos, 2);
    assert.ok(m.VID.abierto());
  });

  test('si no carga, lo dice, y tocar la foto otra vez vuelve a intentarlo sin salir del cuadro', () => {
    const m = mundo();
    m.tocar(m.mini['como-funciona']);
    m.video().disparar('error');
    assert.equal(m.video(), null);
    assert.equal(m.cuadro().querySelector('.cine-aviso').textContent, VT.NO_CARGO);
    const foto = m.cuadro().querySelector('.cine');
    assert.equal(foto.tag, 'a');
    assert.equal(m.tocar(foto), true);
    assert.equal(m.video().src, '../medios/como-funciona-celular.mp4');
    assert.equal(m.doc.body.hijos.filter(h => h.tag === 'dialog').length, 1);
  });

  test('dos toques seguidos no abren dos; y uno mientras se cierra no abre el archivo', () => {
    const m = mundo();
    m.tocar(m.mini['como-funciona']);
    assert.equal(m.tocar(m.mini['para-que-sirve']), true);
    assert.equal(m.doc.body.hijos.filter(h => h.tag === 'dialog').length, 1);
    m.VID.cerrar();
    assert.equal(m.tocar(m.mini['para-que-sirve']), true);
    m.pasa();
    assert.equal(m.VID.abierto(), false);
  });

  test('un navegador que no avisa al volver no deja la página trabada', () => {
    const m = mundo({ historialMudo: true });
    m.tocar(m.mini['como-funciona']);
    m.video().disparar('ended');
    m.tocar(m.cuadro().querySelector('.cine-pide')); m.pasa();
    assert.deepEqual(m.pidio, []);
    const r = m.relojes.filter(x => x.vivo);
    assert.equal(r.length, 1); assert.ok(r[0].ms <= 500, 'la persona espera ' + r[0].ms + ' ms sin que pase nada');
    r[0].f();
    assert.equal(m.pidio.length, 1);
    assert.equal(m.VID.abierto(), false);
  });

  test('sin historial (hay navegadores de otras apps que no lo dejan tocar) se abre y se cierra igual', () => {
    const m = mundo({ sinHistorial: true });
    m.tocar(m.mini['como-funciona']);
    assert.ok(m.video());
    m.tocar(m.cuadro().querySelector('.vt-cerrar')); m.pasa();
    assert.equal(m.VID.abierto(), false);
    assert.equal(m.ventana.atras, 0, 'sin haber puesto un paso, volver saca a la persona de la página');
  });

  test('donde no se puede abrir el cuadro, el enlace sigue siendo un enlace', () => {
    for (const o of [{ sinCuadro: true }, { sinMp4: true }, { crear: { videos: null } }]) {
      const m = mundo(o);
      assert.equal(m.tocar(m.mini['como-funciona']), false, JSON.stringify(o));
      assert.equal(m.cuadro(), null);
      assert.equal(m.VID.abierto(), false);
    }
  });

  test('abrirlo en otra pestaña sigue siendo cosa de la persona; y lo demás de la página ni se entera', () => {
    for (const ev of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
      const m = mundo();
      assert.equal(m.tocar(m.mini['como-funciona'], ev), false, JSON.stringify(ev));
      assert.equal(m.cuadro(), null);
    }
    const m = mundo();
    assert.equal(m.tocar(m.otro), false);
    assert.equal(m.cuadro(), null);
  });

  test('en el computador, tocar afuera del video también lo cierra; en el celular no, que ahí cae el dedo', () => {
    const pc = mundo({ ancho: 1366, alto: 700 }); pc.tocar(pc.mini['como-funciona']); pc.tocar(pc.cuadro());
    assert.equal(pc.cuadro(), null);
    const cel = mundo(); cel.tocar(cel.mini['como-funciona']); cel.tocar(cel.cuadro());
    assert.ok(cel.cuadro());
  });
});

/* ==========================================================================
 * 5 y 6. LAS PÁGINAS
 * ======================================================================== */
describe('5 · mientras lo mira, la página no se recarga sola', () => {
  test('la app espera a que lo cierre', async () => {
    const B = await app(conCuenta);
    assert.equal(B.ev('momentoSeguroSocio()'), true, 'la prueba no sirve: Inicio ya no era momento seguro');
    B.ev('VID.abierto = function () { return true; }');
    assert.equal(B.ev('momentoSeguroSocio()'), false);
  });
  test('el registro también', () => {
    const P = abrirPlay();
    assert.equal(P.ev('momentoSeguroPlay()'), true, 'la prueba no sirve: la portada ya no era momento seguro');
    P.ev('VID.abierto = function () { return true; }');
    assert.equal(P.ev('momentoSeguroPlay()'), false);
  });
});

describe('6 · a dónde lleva el botón del final, y qué se manda', () => {
  test('en la app: sin cuenta, al registro; con cuenta, a la calculadora; esperando respuesta, se queda ahí', async () => {
    const nadie = await app('');
    nadie.ev('pedirTrasElVideo()');
    assert.equal(nadie.loc.href, '../play/#registro');
    const socio = await app(conCuenta), antes = socio.loc.href;
    socio.ev('pedirTrasElVideo()');
    assert.equal(socio.ev('TAB'), 'calc'); assert.equal(socio.loc.href, antes);
    const espera = await app(sinJuntar), donde = espera.loc.href;
    espera.ev('pedirTrasElVideo()');
    assert.equal(espera.loc.href, donde, 'ya se registró, y el video lo mandó a registrarse otra vez');
    assert.equal(espera.ev('PANTALLA'), 'sin_juntar');
  });

  test('en el registro: de la portada, al primer paso; y si ya está en él, sigue donde iba', () => {
    const P = abrirPlay();
    P.ev('pedirTrasElVideo()');
    assert.equal(P.ev('VISTA'), 'registro');
    assert.equal(P.hash(), '#registro');
    P.ev('REGISTRO.nombre = "Ana Prueba"'); P.ev('pedirTrasElVideo()');
    assert.equal(P.ev('VISTA'), 'registro');
    assert.equal(P.ev('REGISTRO.nombre'), 'Ana Prueba');
  });

  test('se manda lo mismo que desde la página, a WhatsApp y en otra pestaña', () => {
    const m = mundo();
    m.tocar(m.mini['como-funciona']);
    const w = m.cuadro().querySelector('.vt-mandar');
    assert.equal(w.textContent, 'Mandarlo por WhatsApp');
    assert.equal(w.at.href, 'https://wa.me/?text=' + encodeURIComponent(VA().VIDEOS['como-funciona'].texto));
    assert.equal(w.at.target, '_blank'); assert.equal(w.at.rel, 'noopener noreferrer');
    assert.equal(m.tocar(w), false, 'el cuadro se quedó con el toque de WhatsApp');
    assert.ok(m.VID.abierto());
  });

  test('el cliente que tiene código lo manda con el suyo, sin cifras: quien entre queda de parte suya', async () => {
    const v = VA().VIDEOS['para-que-sirve'];
    const con = await app(conCuenta, { codigo: {} });
    const t = con.ev('mandarElVideo(' + JSON.stringify(v) + ')');
    assert.ok(t.startsWith(v.texto + '\n'), 'el video va primero: es lo que se ve en la tarjeta de WhatsApp');
    assert.ok(t.includes('LAURA-7K2M') && t.includes('https://tugarantia.net/play/?i=LAURA-7K2M'), t);
    assert.ok(!/\$|%|peso|cupo|gan/i.test(t.slice(v.texto.length)), 'promete algo: ' + t);
    const apagado = await app(conCuenta, { codigo: { activo: false } });
    assert.equal(apagado.ev('mandarElVideo(' + JSON.stringify(v) + ')'), v.texto);
    const sin = await app(conCuenta);
    assert.equal(sin.ev('mandarElVideo(' + JSON.stringify(v) + ')'), v.texto);
    const nadie = await app('');
    assert.equal(nadie.ev('mandarElVideo(' + JSON.stringify(v) + ')'), v.texto);
  });
});
