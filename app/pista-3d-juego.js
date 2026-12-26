/* ============================================================================
 * LA PISTA QUE SE MANEJA — 26-dic-2026
 *
 * Tres cosas se pueden hacer: girar la isla con el dedo, tocar lo que hay en
 * ella, y dejar el pedal hundido para correr la pista.
 *
 * LO QUE NO SE NEGOCIA (es crédito, no un casino):
 *   · quien corre llega hasta donde llega su garantía DE VERDAD, y ahí frena.
 *     Lo que falta se anda pagando, no jugando: los turbos y las curvas son
 *     para divertirse y no suman nada;
 *   · el corredor azul muestra dónde queda con el pago que YA tiene pendiente,
 *     con la cifra de la página. Nunca habla de pedir más;
 *   · no hay puntos, ni récords, ni comparaciones con nadie;
 *   · no suena. Y con «menos movimiento» puesto en el teléfono, nada se mueve
 *     solo ni destella.
 *
 * No sabe de garantías ni de créditos: le llega todo hecho en `d` (lo arma
 * app/pista-3d.js, la puerta). Si algo falla —la tarjeta gráfica se pierde, el
 * teléfono no alcanza, un error— avisa por `alFallar` y la puerta devuelve el
 * dibujo: la Pista nunca se queda en blanco.
 * ==========================================================================*/
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();
(function (raiz) {
  'use strict';
  var VERSION = '2026-12-26';
  if (!raiz.Motor3D || !raiz.Mundos3D || !raiz.Personajes3D) return;   // no llegó lo que necesita: la puerta lo nota y queda el dibujo
  var G = raiz.Motor3D, W = raiz.Mundos3D, PJ = raiz.Personajes3D, PN = raiz.PistaNiveles, M4 = G.M4, doc = raiz.document;
  /* corriendo. En la isla va más grande (`isla`, de cada personaje): desde arriba
     hay que encontrarlo, y los flacos se pierden más */
  var ESC_CORRE = 0.94;
  /* dónde van los turbos: [fracción de la vuelta, lado] */
  var TURBOS = [[0.13, 1], [0.37, -1], [0.62, 1], [0.85, -1]];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  /* lo que dice el pedal y cómo se dobla, según quién corre */
  var VERBO = { carro: ['Acelera', 'maneja'], moto: ['Acelera', 'maneja'], bus: ['Acelera', 'maneja'], bici: ['Pedalea', 'maneja'], pie: ['Corre', 'dobla'] };
  var MAX_CHISPAS = 560, MAX_PAPELES = 130, MAX_MUNDOS = 3;

  function COP(n) { return '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fecha(f) { var p = String(f || '').slice(0, 10).split('-'); return p.length === 3 && MESES[p[1] - 1] ? (+p[2]) + '-' + MESES[p[1] - 1] : ''; }
  function az(a, b) { return a + Math.random() * (b - a); }
  function tope(x, a, b) { return x < a ? a : x > b ? b : x; }
  function giroCorto(d) { while (d > Math.PI) d -= 6.28319; while (d < -Math.PI) d += 6.28319; return d; }
  function alrededor(p, q) { return { g: Math.atan2(p[0] - q[0], p[2] - q[2]), d: Math.hypot(p[0] - q[0], p[2] - q[2]), y: p[1] }; }
  function blando(t) { t = tope(t, 0, 1); return t * t * (3 - 2 * t); }
  function ahora() { return raiz.performance && raiz.performance.now ? raiz.performance.now() : Date.now(); }

  /* Corre una lista de pasos sin trabar el teléfono: cada 10 ms lo suelta para
     que pinte y conteste los toques. `fin(error)` al terminar. */
  function enTandas(pasos, vivo, fin) {
    (function tanda() {
      if (!vivo()) return;
      var t = ahora();
      try { while (pasos.length && ahora() - t < 10) pasos.shift()(); } catch (e) { fin(e); return; }
      if (pasos.length) raiz.setTimeout(tanda, 0); else fin(null);
    })();
  }

  var ICONO = {
    pedal: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 25 24 11l14 14M10 38l14-14 14 14" fill="none" stroke="currentColor" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    equis: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    estrella: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 3.2 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z"/></svg>',
    candado: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.6" y="7" width="8.8" height="6.6" rx="1.5" fill="currentColor"/><path d="M5.5 7V5.4a2.5 2.5 0 0 1 5 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
  };
  /* la llama de atrás: un cono de luz, claro en el borde y azul hacia la punta */
  function llama() {
    var d = [], n = 8, a = [0.35, 0.72, 1], b = [0.12, 0.3, 1];
    for (var i = 0; i < n; i++) {
      var p = i / n * 6.283, q = (i + 1) / n * 6.283;
      [[p, 1, a, 0.95], [q, 1, a, 0.95], [0, 0, b, 0]].forEach(function (x) { d.push(Math.cos(x[0]) * 0.17 * x[1], x[1] ? 0 : 1, Math.sin(x[0]) * 0.17 * x[1], x[2][0], x[2][1], x[2][2], x[3]); });
    }
    return d;
  }

  /* `d` es lo de la clienta (ver `datos` en pista-3d.js). `o`:
       chip        el botón de su título, para escoger el personaje (misiones)
       entra       si viene entrando a la pestaña: la cámara llega volando
       quieta      hay una hoja encima: se arma, pero no se mueve hasta `sigue`
       alListo     ya se pintó el primer cuadro: la puerta quita el dibujo
       alFallar    (porque) 'lento' | 'perdida' | 'error'
       alSoltarse  la página se repintó y se llevó el lienzo
       paso        solo en pruebas: segundos que avanza cada cuadro */
  function montar(caja, d, o) {
    o = o || {};
    var quieto = !!(raiz.matchMedia && raiz.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var dedo = !(raiz.matchMedia && raiz.matchMedia('(hover: hover) and (pointer: fine)').matches);
    var hueco = doc.createElement('div'), el = doc.createElement('div');
    hueco.className = 'j3-hueco'; el.className = 'j3'; hueco.appendChild(el);
    el.innerHTML = '<canvas class="j3-lienzo" role="img"></canvas><div class="j3-marcas" aria-hidden="true"></div><div class="j3-destello"></div>' +
      '<div class="j3-cabeza"><div class="j3-med"></div><div class="j3-tit"><div class="j3-cual"></div>' + (o.chip ? '<div class="j3-chip">' + o.chip + '</div>' : '') + '</div></div>' +
      '<div class="j3-tablero" aria-live="polite"></div><div class="j3-grito" aria-live="polite"></div>' +
      '<button type="button" class="j3-salir" aria-label="Salir de la pista">' + ICONO.equis + '</button>' +
      '<div class="j3-mandos"><div class="j3-lado"><div class="j3-dato" aria-live="polite"></div><button type="button" class="j3-volver" hidden></button></div>' +
      '<button type="button" class="j3-pedal"><i class="j3-aguja"></i><span>' + ICONO.pedal + '</span><b></b></button></div>' +
      '<div class="j3-tira" role="group" aria-label="Los ' + d.mundos.length + ' mundos"></div>';
    function q(s) { return el.querySelector(s); }
    var lienzo = q('.j3-lienzo'), marcas = q('.j3-marcas'), destello = q('.j3-destello'), pedalEl = q('.j3-pedal'), dato = q('.j3-dato'), grito = q('.j3-grito'), tablero = q('.j3-tablero'), lado = q('.j3-lado'), volver = q('.j3-volver'), chipEl = q('.j3-chip');
    /* si no hay tarjeta gráfica esto lanza, y todavía no se ha tocado la página */
    var pin = new G.Pintor(lienzo, true), I = M4.pieza([0, 0, 0], 0);
    caja.insertBefore(hueco, caja.firstChild);

    /* ---------- el estado ---------- */
    var iw = d.hoy, mu = null, piedras = [], memoria = {}, orden = [];
    var hayPagos = d.mundos.some(function (x) { return x.pagos && x.pagos.length; });
    var modo = 'isla', T = 0, tModo = 0, viva = false, quitado = false, listo = false, fallo = false, pausa = !!o.quieta, porEntrar = !!o.entra, vuelta = 0, relojes = [];
    var k = { f: 0, v: 0, lat: 0, vlat: 0, der: 0, rueda: 0, paso: 0, anda: 0, alto: 0, valto: 0, esc: 1.32, tiembla: 0, golpe: 0 };
    var pedal = false, dir = 0, turbo = 0, solo = false, auto = false, ultimo = null, patina = 0, aviso = 0, corridas = 0, insiste = 0;
    var orb = { g: -0.42, p: 0.6, z: 1, vg: 0, sueltoEn: 0 }, base = -0.42, arrastra = null, tocada = false, seVe = true;
    var cam = { ojo: [0, 60, 90], mira: [0, 0, 0], fov: 0.72, corre: 0, dir: 0, cielo: 0.2 }, viejo = null, mezcla = 1, durMez = 1, sacude = 0;
    var mirando = false, ladoFiesta = 0.62, ladoMira = 0, ladoAzul = 0, cercaMeta = 0;
    var CH = [], PAP = [], papMalla = null, papDatos = new Float32Array(MAX_PAPELES * 6 * 12), ondas = [], brinco = { x: 999, z: 999, hasta: 0 }, pulso = 0;

    function w() { return d.mundos[iw]; }
    function sig() { return d.mundos[iw + 1]; }
    function hayQuien() { var e = w().estado; return e === 'aqui' || e === 'paso'; }
    /* dónde queda con el pago que viene, si es en la isla que se está viendo */
    function azul() { return d.fantasma && d.fantasma.mundo === iw ? d.fantasma : null; }
    function llegaHasta() { var x = w(); return x.estado === 'aqui' ? x.hasta : x.estado === 'paso' ? 1 : 0; }
    function vivo() { return !quitado && !fallo; }
    function tras(ms, f) { relojes.push(raiz.setTimeout(function () { if (vivo()) f(); }, ms)); }
    function falla(porque) {
      if (fallo || quitado) return;
      fallo = true; viva = false; pantallaCompleta(false);
      if (o.alFallar) o.alFallar(porque);
    }

    function roto(e) { if (raiz.console) raiz.console.error(e); falla(e && e.tarjeta ? 'sin-tarjeta' : 'error'); }

    /* ---------- las piezas que se mueven ---------- */
    var V = null, K = {}, MED = [], LZ = {}, EXTRA = {};
    function extra(n, f) { return EXTRA[n] || (EXTRA[n] = pin.malla(f())); }
    /* de quién son las piezas: carro, moto, bici, bus o a pie */
    function vestir(cual) {
      Object.keys(K).forEach(function (n) { pin.bota(K[n]); }); K = {};
      V = PJ.hacer(cual, d.nombre);
      Object.keys(V.piezas).forEach(function (n) { K[n] = pin.malla(V.piezas[n]); }); V.piezas = null;
      pedalEl.setAttribute('aria-label', VERBO[V.cual][0] + ': déjalo hundido');
      ponerPedal(modo === 'llego' ? 'Otra vuelta' : '');
    }
    function ponerPedal(t) { pedalEl.querySelector('b').textContent = t || VERBO[V.cual][0]; }

    /* ---------- los mundos ----------
       Se arman por pasos y se guardan los tres últimos: volver a uno que ya
       vio es al instante, y un teléfono barato no carga con los nueve. */
    function pasosDe(i) {
      var x = d.mundos[i], b = W.porPasos(x.nivel, { cosas: x.cosas, arbol: x.arbol }), m = null;
      return b.pasos.concat([
        function () { m = b.listo(); m.malla = pin.malla(m.datos); m.datos = null; },
        function () { m.fondo = pin.malla(W.fondo(x.nivel, d.mundos[i + 1] && d.mundos[i + 1].nivel)); },
        function () { var c = W.cerros(x.nivel); m.cerros = c && pin.malla(c); },
        function () {
          m.piedras = (x.pagos || []).map(function (p) { var e = W.enRuta(m.ruta, p.f); return { f: p.f, sello: p.en_fecha, dejo: p.dejo, fecha: p.fecha, p: e.p, l: e.l, hecha: true }; });
          m.sellos = pin.malla(W.sellos(m.ruta, m.piedras)); m.turbos = pin.luces(W.turbos(m.ruta, TURBOS));
          var ve = x.falta && W.porVenir(m); m.venir = ve && pin.malla(ve);
          memoria[x.nivel] = m; orden.push(x.nivel);
          if (orden.length > MAX_MUNDOS) {
            var v = orden.filter(function (n) { return n !== x.nivel && n !== w().nivel; })[0], vm = memoria[v];
            if (vm) { ['malla', 'fondo', 'cerros', 'sellos', 'turbos', 'venir'].forEach(function (n) { pin.bota(vm[n]); }); delete memoria[v]; orden.splice(orden.indexOf(v), 1); }
          }
        }]);
    }
    function conMundo(i, hacer) {
      if (memoria[d.mundos[i].nivel]) { hacer(); return; }
      enTandas(pasosDe(i), vivo, function (e) { if (e) roto(e); else hacer(); });
    }
    /* el mundo i pasa a ser el de la pantalla (ya tiene que estar armado) */
    function poner(i) {
      iw = i; var x = w(); mu = memoria[x.nivel]; piedras = mu.piedras; piedras.forEach(function (p) { p.hecha = true; });
      pin.sombrear(mu.amb.sol, [{ g: mu.malla, m: I }], 0);
      CH.length = 0; estacionar();
      el.setAttribute('data-estado', x.estado); lienzo.setAttribute('aria-label', 'El mundo ' + x.nombre + ' en tres dimensiones, con su pista');
      pintarCabeza(); pintarTira();
    }
    /* quieto donde va: en el mundo de hoy, hasta donde llega su garantía */
    function estacionar() { k.f = w().estado === 'paso' ? 0.004 : llegaHasta(); k.v = 0; k.lat = 0; k.vlat = 0; k.der = 0; turbo = 0; }

    /* ---------- los letreros ---------- */
    function pintarCabeza() {
      var x = w(), aqui = x.estado === 'aqui';
      q('.j3-med').innerHTML = PN.medalla(x.nivel);
      q('.j3-cual').innerHTML = '<span>Mundo ' + (iw + 1) + ' de ' + d.mundos.length + (aqui ? '<u>Aquí estás</u>' : '') + '</span><h2' + (x.nombre.length > 10 ? ' class="j3-largo"' : '') + '>' + esc(x.nombre) + '</h2>' + (aqui && chipEl ? '' : '<em>' + esc(x.lema) + '</em>');
      if (chipEl) chipEl.hidden = !aqui;   // su título ya nombra el lugar: «Guía del templo»
      volver.hidden = iw === d.hoy; volver.textContent = 'Volver a ' + d.mundos[d.hoy].nombre;
      dato.innerHTML = aqui ? (tocada || quieto ? estrellas(x) : dedo ? 'Gírala con el dedo.' : 'Arrástrala para girarla.')
        : x.estado === 'paso' ? 'Ya lo pasaste. Hunde el pedal y córrelo otra vez.' : 'Empieza en <b>' + COP(x.empieza) + '</b> de garantía.';
      dato.hidden = !dato.innerHTML; medidas(); pedalEl.disabled = !hayQuien();
    }
    /* lo que llevan construido sus estrellas y lo que sigue (misiones) */
    function estrellas(x) { return x.estrellas || x.falta ? ICONO.estrella + '<b>' + (x.estrellas || 0) + '</b> · ' + esc(x.frase) : ''; }
    function pintarTira() {
      q('.j3-tira').innerHTML = d.mundos.map(function (x, i) {
        var luego = x.estado === 'sigue' || x.estado === 'lejos';
        return '<button type="button" data-i="' + i + '" class="j3-m j3-' + x.estado + (i === iw ? ' j3-en' : '') + '" aria-label="' + esc(x.nombre) + (x.estado === 'paso' ? ', ya lo pasaste' : luego ? ', por delante' : ', aquí estás') + '"' + (i === iw ? ' aria-current="true"' : '') + '>' +
          PN.medalla(x.nivel) + (luego ? '<s>' + ICONO.candado + '</s>' : '') + '</button>';
      }).join('');
    }
    /* los letreros pegados a un punto del mundo, y lo que no pueden tapar: se
       mide solo cuando cambia, que preguntarlo en cada cuadro traba */
    var techoLado = 0, pisoCab = 0, anchoCab = 0, pisoCifra = 0, techoAv = -1, delPedal = null, M = {};
    function medidas() { techoLado = 0; pisoCab = 0; pisoCifra = 0; techoAv = -1; }
    /* Al entrar a la carrera y al volver cambia la pantalla, y el pedal se demora un
       tercio de segundo en llegar a su sitio: se mide cuando todo quedó quieto. Medir
       en pleno cambio obligaba a acomodar la página dos veces y trababa el arranque.
       (Y el tamaño de la pantalla, por los navegadores que no avisan que cambió.) */
    function medidasAlQuedar() { medidas(); tras(420, function () { pin.mide(); medidas(); }); }
    function medir() {
      var r = el.getBoundingClientRect(), c = q('.j3-cual').getBoundingClientRect(), t = chipEl && !chipEl.hidden ? chipEl.firstChild.getBoundingClientRect() : c, cab = q('.j3-cabeza');
      /* al volver de la carrera la cabeza entra resbalando: se mide dónde queda, no por dónde va */
      techoLado = lado.getBoundingClientRect().top - r.top || pin.al; pisoCab = cab.offsetTop + Math.max(c.bottom, t.bottom) - cab.getBoundingClientRect().top || 1; anchoCab = Math.max(c.right, t.right) - r.left;
      var p = pedalEl.getBoundingClientRect(); delPedal = [p.left - r.left - 4, p.top - r.top - 26, p.right - r.left, p.bottom - r.top];   // con su palabra, que va encima
    }
    function marca(id, html, clase, p, abajo) {
      var m = M[id];
      if (!m) { m = M[id] = { e: doc.createElement('div'), h: '' }; marcas.appendChild(m.e); }
      if (m.h !== html) { m.e.innerHTML = html; m.h = html; m.an = 0; }
      if (m.c !== clase) { m.c = clase; m.e.className = 'j3-marca ' + clase; }
      m.p = p; m.abajo = abajo; m.vista = T;
    }
    /* Dos letreros no se leen uno encima del otro, y menos si son dos cifras de
       plata. Manda el que va primero (lo que acaba de recoger, su nombre, el
       pago pendiente, la meta); el otro espera escondido a que haya sitio. */
    var ORDEN = ['yo', 'fantasma', 'meta'], salto = null;
    function verMarca(m, si, ya) { m.on = si; m.e.style.transitionDuration = ya ? '.08s' : ''; m.e.style.opacity = si; }
    function ponerMarcas() {
      /* mientras la pantalla se acomoda no va ninguno, ni se mide nada */
      if (modo !== 'llego' && T - tModo < 0.45) { ORDEN.forEach(function (id) { var m = M[id]; if (m && m.on) verMarca(m, 0, true); }); return; }
      if (!pisoCab) medir();
      var an = pin.an, al = pin.al, llenos = salto && T < salto.hasta ? [salto.caja] : [];
      if (modo !== 'isla') llenos.push(delPedal);   // en la isla se corren a un lado; corriendo pasan de largo
      ORDEN.forEach(function (id) {
        var m = M[id]; if (!m) return;
        var s = m.vista === T && m.p ? pin.pantalla(m.p) : null, ok = s && s[2] > 0.5 && s[0] > -60 && s[0] < an + 60 && s[1] > 20 && s[1] < al;
        if (!ok) { if (m.on) verMarca(m, 0); return; }
        if (!m.an) { m.an = m.e.offsetWidth; m.al = m.e.offsetHeight; }
        /* no se montan en el pedal, ni en la cifra de la llegada, ni en lo de abajo a la izquierda… */
        if (modo === 'llego' && !pisoCifra) pisoCifra = grito.offsetTop + grito.offsetHeight;
        var y = modo === 'llego' ? Math.max(s[1], pisoCifra + m.al + 12) : m.abajo ? Math.min(s[1], techoLado - m.al - 9) : modo === 'corre' ? Math.max(s[1], techoAvisos() + m.al + 7) : s[1];
        var der = modo === 'isla' && !pedalEl.disabled && y + (m.abajo ? m.al : 0) > al - 62 - pedalEl.offsetHeight - 30 ? pedalEl.offsetWidth + 22 : 8;
        var x = Math.max(m.an / 2 + 8, Math.min(s[0], an - m.an / 2 - der));
        /* ni en el nombre del mundo: ahí baja lo justo */
        if (modo === 'isla' && !m.abajo && x - m.an / 2 < anchoCab + 6 && y - m.al < pisoCab + 5) y = pisoCab + 5 + m.al;
        /* para volver a salir pide un poco más de sitio: si no, en el borde titila */
        var x0 = x - m.an / 2, y0 = m.abajo ? y : y - m.al, g = m.on ? 1 : 8;
        var cabe = llenos.every(function (c) { return x0 - g > c[2] || x0 + m.an + g < c[0] || y0 - g > c[3] || y0 + m.al + g < c[1]; }) ? 1 : 0;
        if (cabe) llenos.push([x0, y0, x0 + m.an, y0 + m.al]);
        if (m.on !== cabe) verMarca(m, cabe, !cabe);
        m.e.style.transform = 'translate(' + x0.toFixed(1) + 'px,' + y.toFixed(1) + 'px)' + (m.abajo ? '' : ' translateY(-100%)');
      });
    }
    /* hasta dónde bajan el tablero y el aviso: por ahí no pasa ninguna cifra ni el letrero azul (en un teléfono acostado llegaban) */
    function techoAvisos() {
      if (techoAv < 0) {
        techoAv = modo === 'corre' ? tablero.offsetTop + tablero.offsetHeight : 0;
        if (grito.classList.contains('j3-si')) techoAv = Math.max(techoAv, grito.offsetTop + grito.offsetHeight);
      }
      return techoAv;
    }
    /* el «+$20.000» que salta al recoger un pago; el de antes se quita rápido */
    var saltado = null, saltoEn = -9;
    function salta(html, p, clase) {
      saltoEn = T;
      var s = pin.pantalla(p), e = doc.createElement('div');
      e.className = 'j3-salta ' + (clase || ''); e.innerHTML = html; marcas.appendChild(e);
      /* por dónde pasa mientras se lee: sale crecida y sube casi dos veces su alto (j3-salta, en la hoja) */
      var a = e.offsetWidth * 0.59, h = e.offsetHeight, sube = h * 1.9, piso = pin.al - 130, b = Math.max(70, a);
      var x = tope(s[0], b, pin.an - b), y = tope(s[1], Math.min(piso, Math.max(120, techoAvisos() + sube + 4)), piso);
      if (modo === 'isla') {
        if (!pisoCab) medir();
        /* por debajo del nombre del mundo y, si no hay alto, por el lado */
        if (x - a < anchoCab + 4 && y - sube < pisoCab + 2) { if (pisoCab + sube + 2 <= piso) y = pisoCab + sube + 2; else x = Math.max(x, Math.min(pin.an - a - 4, anchoCab + a + 8)); }
      }
      e.style.left = x + 'px'; e.style.top = y + 'px';
      salto = { hasta: T + (quieto || /larga/.test(clase) ? 1.5 : 1.05), caja: [x - a, y - sube, x + a, y + h * 0.5] };
      tras(1500, function () { if (e.parentNode) e.parentNode.removeChild(e); });
      if (saltado) saltado.classList.add('j3-va'); saltado = e;
    }
    function gritar(html, ms, clase) { pisoCifra = 0; techoAv = -1; grito.innerHTML = html; grito.className = 'j3-grito j3-si ' + (clase || ''); aviso = ms ? T + ms / 1000 : 0;
      /* si sale encima de una cifra que todavía se lee, la cifra se va */
      if (salto && T < salto.hasta && salto.caja[1] < grito.offsetTop + grito.offsetHeight && salto.caja[3] > grito.offsetTop) { saltado.classList.add('j3-va'); salto = null; }
    }
    function callar() { grito.className = 'j3-grito'; aviso = 0; techoAv = -1; }

    /* ---------- chispas, papelitos y ondas ----------
       Con «menos movimiento» quedan solo las ondas: dicen dónde pasó algo sin llenar la pantalla. */
    function chispa(x, y, z, vx, vy, vz, r, c, a, dur, g, crece) { if (!quieto && CH.length < MAX_CHISPAS) CH.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, r: r, c: c, a: a, a0: a, t: 0, dur: dur, g: g || 0, cr: crece || 0 }); }
    function papel(x, y, z, vx, vy, vz, c, s, dur, estrella) { if (!quieto && PAP.length < MAX_PAPELES) PAP.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, c: c, s: s, dur: dur, t: 0, a: az(0, 6), b: az(0, 6), va: az(-9, 9), vb: az(-9, 9), e: estrella }); }
    function onda(p, r, dur) { ondas.push({ p: p, r: r, dur: dur, t: 0 }); }
    /* un pago recogido: estrellitas del color de su piedra */
    function estallar(p, sello) {
      var c = sello ? W.AMARILLO : W.BLANCO, i, n = 14, a, v;
      for (i = 0; i < n; i++) { a = i / n * 6.283 + az(-0.2, 0.2); v = az(2.6, 5.6); papel(p[0], p[1] + 0.9, p[2], Math.cos(a) * v, az(2.4, 5.6), Math.sin(a) * v, i % 3 === 2 ? W.CLARO : c, az(0.13, 0.25), az(0.55, 0.95), true); }
      for (i = 0; i < 12; i++) { a = az(0, 6.283); v = az(1.5, 6); chispa(p[0], p[1] + 0.9, p[2], Math.cos(a) * v, az(1, 6), Math.sin(a) * v, az(0.14, 0.3), c, 1, az(0.3, 0.7), 9); }
      chispa(p[0], p[1] + 0.9, p[2], 0, 0, 0, 2.6, c, 0.95, 0.28, 0, 9); onda([p[0], p[1] + 0.12, p[2]], 3.2, 0.5);
    }
    function confeti(p, n, alto) { for (var i = 0; i < n; i++) { var a = az(0, 6.283), v = az(1, 6.5); papel(p[0] + az(-1, 1), p[1] + alto, p[2] + az(-1, 1), Math.cos(a) * v, az(3, 9.5), Math.sin(a) * v, W.FIESTA[i % W.FIESTA.length], az(0.16, 0.28), az(1.4, 2.6), false); } }
    function humo(n) { var e = W.enRuta(mu.ruta, k.f); for (var i = 0; i < n; i++) chispa(e.p[0] + az(-0.8, 0.8), e.p[1] + az(0.1, 0.9), e.p[2] + az(-0.8, 0.8), az(-1.4, 1.4), az(0.4, 2.2), az(-1.4, 1.4), az(0.7, 1.4), [0.75, 0.85, 1], 0.24, az(0.4, 0.8), 0, 1.6); }
    function rasguno(azul) {
      var e = puntoMio(), s = Math.random() < 0.5 ? 1 : -1, b = [e.p[0] - e.t[0] * 0.9 + e.l[0] * s * 0.75, e.p[1] + 0.12, e.p[2] - e.t[2] * 0.9 + e.l[2] * s * 0.75];
      chispa(b[0], b[1], b[2], -e.t[0] * k.v * 0.3 + az(-1.6, 1.6), az(0.8, 3.4), -e.t[2] * k.v * 0.3 + az(-1.6, 1.6), az(0.08, 0.17), azul ? W.CLARO : W.AMARILLO, 1, az(0.25, 0.5), 11);
      if (azul && Math.random() < 0.4) chispa(b[0], b[1], b[2], az(-0.5, 0.5), 0.5, az(-0.5, 0.5), 0.7, [0.7, 0.8, 1], 0.14, 0.6, 0, 1.8);
    }
    function vibra(ms) { if (quieto) return; try { if (raiz.navigator && raiz.navigator.vibrate) raiz.navigator.vibrate(ms); } catch (e) { /* no todos tienen */ } }
    function puntoMio() { var e = W.enRuta(mu.ruta, k.f); return { p: [e.p[0] + e.l[0] * k.lat, e.p[1] + 0.03 + k.alto, e.p[2] + e.l[2] * k.lat], t: e.t, l: e.l, base: e.p }; }

    /* ---------- a pantalla completa ----------
       Mientras corre, el botón «atrás» del teléfono (y en el iPhone el dedo
       desde el borde, que manejando se hace sin querer) sale de la carrera y no
       de la app: por eso deja una anotación en el historial y la quita al salir. */
    var completa = false, anotado = false;
    function pantallaCompleta(si) {
      if (si === completa) return; completa = si;
      hueco.style.height = si ? hueco.offsetHeight + 'px' : '';
      el.classList.toggle('j3-fija', si); doc.documentElement.classList.toggle('j3-corriendo', si);
      try {
        if (si && !anotado) { raiz.history.pushState({ pista: 1 }, ''); anotado = true; }
        else if (!si && anotado) { anotado = false; raiz.history.back(); }
      } catch (e) { /* sin historial también se corre */ }
    }
    function atras() { if (anotado) { anotado = false; salir(); } }

    /* ---------- correr ---------- */
    function empezar() {
      if (modo === 'corre' || modo === 'cruza' || modo === 'viaja' || !listo) return;
      var x = w(); if (!hayQuien()) return;
      solo = false; auto = false; cambiarCam(0.95); modo = 'corre'; tModo = T; el.setAttribute('data-modo', 'corre'); pantallaCompleta(true);
      ponerPedal(); humo(18); estacionar(); k.f = Math.max(0.004, x.desde || 0); k.esc = 0.2; piedras.forEach(function (p) { p.hecha = false; }); ultimo = null; patina = 0;
      var e = W.enRuta(mu.ruta, k.f); cam.dir = Math.atan2(e.t[0], e.t[2]); callar(); pintarTablero();
      if (!corridas++) { var vb = VERBO[V.cual][1]; gritar('<span>' + (dedo ? 'Corre el dedo a los lados y ' + vb : vb.charAt(0).toUpperCase() + vb.slice(1) + ' con ← y →') + '</span>', 2300, 'j3-chico'); }
      medidasAlQuedar();
    }
    function salir() {
      if (modo === 'isla' || modo === 'viaja') return;
      cambiarCam(1.1); modo = 'isla'; tModo = T; pedal = false; dir = 0; solo = false; auto = false; pedalEl.classList.remove('j3-hundido'); ponerPedal();
      el.setAttribute('data-modo', 'isla'); pantallaCompleta(false);
      estacionar(); piedras.forEach(function (p) { p.hecha = true; }); callar(); orb.sueltoEn = T; medidasAlQuedar();
    }
    function pintarTablero() {
      var x = w(), n = piedras.length; techoAv = -1;
      tablero.innerHTML = '<span>' + esc(x.nombre) + '</span>' +
        (n ? '<div class="j3-cuentas">' + piedras.map(function (p) { return '<i class="' + (p.hecha ? 'si' + (p.sello ? ' oro' : '') : '') + '"></i>'; }).join('') + '</div>' : '') +
        '<b>' + (ultimo ? '+' + COP(ultimo.dejo) + ' <small>' + fecha(ultimo.fecha) + (ultimo.sello ? ' · en la fecha' : '') + '</small>'
          : n ? '<small>' + (n === 1 ? 'Tu pago' : 'Tus ' + n + ' pagos') + ' en este mundo</small>' : x.estado === 'paso' ? '' : '<small>Tu primer pago te mueve de aquí</small>') + '</b>';
    }
    /* cuánto dobla la pista en f: + es hacia la derecha */
    function curva(f) { var a = W.enRuta(mu.ruta, f - 0.006).t, b = W.enRuta(mu.ruta, f + 0.014).t; return giroCorto(Math.atan2(b[2], b[0]) - Math.atan2(a[2], a[0])) / (0.02 * mu.ruta.largo); }

    function manejar(dt) {
      var x = w(), R = mu.ruta, fin = llegaHasta(), quedan = (fin - k.f) * R.largo, ya = T - tModo > 0.75 || solo, va = (pedal || solo || auto) && ya;
      var max = solo ? 15 : 10.5; if (turbo > 0) { turbo -= dt; max += 6.5; }
      /* frena solo antes de donde llega su garantía */
      if (x.estado === 'aqui') max = Math.min(max, Math.sqrt(2 * 9 * Math.max(0, quedan)) + 0.25);
      if (va && k.v < max) k.v = Math.min(max, k.v + (turbo > 0 ? 26 : 9.5) * dt); else k.v = Math.max(va ? max : 0, k.v - (va ? 13 : 5.2) * dt);
      /* de lado: el dedo empuja y la curva bota hacia afuera */
      var cu = curva(k.f), fuera = cu * k.v * k.v * 0.032 + (dir ? 0 : k.lat * 1.1), quiere = solo ? 0 : dir * 5.2 * Math.min(1, k.v / 5);
      k.vlat += (quiere - fuera - k.vlat) * Math.min(1, dt * 7); k.lat += k.vlat * dt; if (solo) k.lat *= 1 - Math.min(1, dt * 4);
      var pega = Math.abs(k.lat) > 0.98; if (Math.abs(k.lat) > 1.16) { k.lat = tope(k.lat, -1.16, 1.16); k.vlat *= -0.2; }
      if (pega && k.v > 3) { if (!quieto) sacude = Math.max(sacude, 0.35); k.tiembla = 1; if (Math.random() < dt * 40) rasguno(); } else k.tiembla *= 1 - Math.min(1, dt * 9);
      var derrape = tope(cu * k.v * 0.36 + k.vlat * 0.045, -0.5, 0.5); k.der += (derrape - k.der) * Math.min(1, dt * 5);
      if (Math.abs(k.der) > 0.24 && k.v > 6 && Math.random() < dt * 46) rasguno(true);
      var antes = k.f; k.f = Math.min(fin, k.f + k.v * dt / R.largo); k.rueda -= k.v * dt / 0.42; if (k.v > 0.2) k.paso += (3 + k.v * 0.9) * dt;
      if (!solo) TURBOS.forEach(function (t) {
        if (antes >= t[0] || k.f < t[0] || Math.abs(k.lat - t[1] * 0.78) >= 0.75) return;
        turbo = 0.95; if (!quieto) sacude = 0.5; onda(W.enRuta(R, k.f).p, 2.6, 0.4); for (var i = 0; i < 14; i++) rasguno(true);
      });
      if (x.estado === 'aqui' && quedan < 0.12) k.f = fin;
      /* recién cambió la pantalla: un pago pegado a la salida espera un instante a que el navegador diga
         de qué tamaño quedó, o su cifra salía donde iba en la pantalla de antes */
      if (modo === 'corre' && T - tModo < 0.12) return;
      piedras.forEach(function (p) {
        if (p.hecha || k.f < p.f - 0.0006) return;
        p.hecha = true; ultimo = p; estallar(p.p, p.sello); k.golpe = 1; brinco = { x: p.p[0], z: p.p[2], hasta: T + 1.1 }; if (!solo) vibra(14);
        var c = puntoMio(); if (modo === 'corre') pintarTablero(); salta('+' + COP(p.dejo), modo === 'corre' ? [c.p[0], c.p[1] + V.alto + 0.8, c.p[2]] : [p.p[0], p.p[1] + 1.9, p.p[2]], p.sello ? 'oro' : '');
      });
      if (x.estado === 'paso' && k.f >= 0.9999) { solo = false; cruzar(); return; }
      if (x.estado === 'aqui' && quedan < 0.06) { if (solo) { solo = false; k.v = 0; festejar(false); } else if (modo === 'corre') llegar(); }
    }

    /* de varios ángulos, el primero desde donde nada tape a quien corre */
    function despejado(angulos, g, di, alto) {
      var e = puntoMio(), mejor = angulos[0], n0 = 1e9;
      angulos.forEach(function (a) {
        var n = 0;
        [-0.35, 0, 0.35].forEach(function (b) { var h = g + a + b; n += W.tapado(mu.altos, e.p, [e.p[0] + Math.sin(h) * di, e.p[1] + alto, e.p[2] + Math.cos(h) * di]) * (b ? 1 : 2); });
        if (n < n0 - 0.5) { n0 = n; mejor = a; }
      });
      return mejor;
    }
    function llegar() {
      modo = 'llego'; mirando = false; ponerPedal('Otra vuelta'); tModo = T; k.v = 0; auto = false; cambiarCam(1.5); el.setAttribute('data-modo', 'llego'); festejar(true); vibra([18, 60, 30]);
      var e = puntoMio(), parado = pin.an < pin.al, ge = Math.atan2(e.t[0], e.t[2]), largo = mu.ruta.largo, fa = azul(), q = fa && (fa.f - k.f) * largo > 2 && W.enRuta(mu.ruta, fa.f).p;
      ladoFiesta = despejado([0.62, -0.62, 1.15, -1.15, 1.7, -1.7], ge, parado ? 11.5 : 9.5, 3.4);
      /* después se mira hacia el corredor azul: en una curva se salía de la pantalla */
      ladoAzul = q ? tope(giroCorto(Math.atan2(q[0] - e.p[0], q[2] - e.p[2]) - ge), -0.8, 0.8) : 0;
      /* en una pantalla a lo ancho sí cabe correrse a un lado */
      ladoMira = parado ? 0 : despejado([0, 0.3, -0.3, 0.55, -0.55], ge + ladoAzul + Math.PI, 8, 5.2);
      /* y pegado a la meta se mira más abajo: su letrero quedaba detrás de la cifra */
      cercaMeta = blando(1.4 - (1 - k.f) * largo / 14);
    }
    function festejar(grande) {
      var e = puntoMio(), s = d.mundos[d.hoy + 1]; onda([e.p[0], e.p[1] + 0.05, e.p[2]], 7, 0.9); onda([e.p[0], e.p[1] + 0.05, e.p[2]], 4, 0.6); brinco = { x: e.p[0], z: e.p[2], hasta: T + (grande ? 5 : 2.2) };
      confeti(e.p, grande ? 90 : 34, 1.2);
      for (var i = 0; i < 26; i++) { var a = az(0, 6.283), v = az(1, 5); chispa(e.p[0], e.p[1] + 0.3, e.p[2], Math.cos(a) * v, az(2, 9), Math.sin(a) * v, az(0.16, 0.36), W.CLARO, 1, az(0.5, 1.2), 8); }
      if (grande) gritar('<b>' + COP(d.garantia) + '</b><span>de garantía hoy</span><i>' + (hayPagos ? 'Lo lograste pago a pago' + (s ? ', y sigues hacia ' + esc(s.nombre) : '') + '.' : 'Tu primer pago te mueve de aquí.') + '</i>', 0, 'j3-fin');
    }
    /* pasar la meta: destello y al mundo que sigue, sin soltar el pedal */
    function cruzar() {
      var i = iw + 1, e = puntoMio(), solita = auto, van = 2; modo = 'cruza'; tModo = T; confeti([e.p[0], 0.2, e.p[2]], 70, 3); brinco = { x: e.p[0], z: e.p[2], hasta: T + 2 }; vibra([20, 40, 20]);
      function pasa() {
        if (--van) return; if (modo !== 'cruza') { encandila(false); return; }
        poner(i); modo = 'isla'; empezar(); k.v = 5; tModo = T - 0.5; mezcla = 1; auto = solita; gritar('<b>¡Pasaste a ' + esc(d.mundos[i].nombre) + '!</b>', 1700);
        tras(90, function () { encandila(false); });
      }
      tras(420, function () { encandila(true); }); tras(900, pasa); conMundo(i, pasa);
    }
    /* el destello entre un mundo y otro. Con «menos movimiento», nada destella */
    function encandila(si) { if (!quieto) destello.classList.toggle('j3-si', si); }
    function viajar(i, despues) {
      if (i === iw || modo === 'viaja' || !listo || i < 0 || i >= d.mundos.length) return;
      if (modo !== 'isla') salir();
      var van = 2; solo = false; modo = 'viaja'; tModo = T; callar();
      function llega() {
        if (--van) return; poner(i); modo = 'isla'; tModo = T; orb.g = base; orb.vg = 0; orb.sueltoEn = T;
        cambiarCam(1.3); viejo.ojo = [0, 78, 96]; viejo.mira = [0, 6, 0]; viejo.fov = 0.72; viejo.corre = 0;
        tras(60, function () { encandila(false); }); if (despues) despues();
      }
      tras(160, function () { encandila(true); }); tras(quieto ? 0 : 520, llega); conMundo(i, llega);
    }
    /* «Verlo en la pista»: todo su recorrido, desde el mundo de su primer pago */
    function recorrer() {
      if (!hayPagos || !listo || modo === 'viaja' || modo === 'cruza') return false;
      var i = 0, ya = function () { empezar(); auto = true; callar(); }; while (i < d.hoy && !d.mundos[i].pagos.length) i++;
      if (modo !== 'isla') salir();
      if (i === iw) ya(); else viajar(i, ya);
      return true;
    }
    /* Al entrar, quien corre recorre solo lo de este mundo, como en el dibujo.
       Si la guardaron mirando otra isla, vuelve primero a la de hoy. */
    function entrar() {
      if (!listo || pausa) { porEntrar = true; return; }
      porEntrar = false; if (modo !== 'isla') return;
      if (iw !== d.hoy) { conMundo(d.hoy, function () { poner(d.hoy); entrar(); }); return; }
      if (quieto) return;
      cambiarCam(2.2); viejo = { ojo: [26, 62, 104], mira: [0, 4, 0], fov: 0.72, corre: 0, cielo: 0.2 }; orb.g = base; orb.vg = 0; orb.sueltoEn = T;
      if (w().estado === 'aqui' && piedras.length) { k.f = Math.max(0.004, w().desde || 0); solo = true; tModo = T; piedras.forEach(function (p) { p.hecha = false; }); }
    }

    /* ---------- la cámara ---------- */
    function cambiarCam(s) { viejo = { ojo: cam.ojo.slice(), mira: cam.mira.slice(), fov: cam.fov, corre: cam.corre, cielo: cam.cielo }; mezcla = quieto ? 1 : 0; durMez = s; }
    function camara(dt) {
      var A = (pin.an || 1) / (pin.al || 1), c, e, g, di, D;
      if (modo === 'corre' || modo === 'cruza') {
        e = puntoMio(); g = Math.atan2(e.t[0], e.t[2]); cam.dir += giroCorto(g - cam.dir) * Math.min(1, dt * 3.4);
        D = [Math.sin(cam.dir), 0, Math.cos(cam.dir)]; di = (A < 1 ? 7.1 : 7.3) + k.v * 0.07 + (V.cual === 'bus' ? 0.7 : 0);
        c = { ojo: [e.base[0] - D[0] * di + e.l[0] * k.lat * 0.55, e.base[1] + (A < 1 ? 3.7 : 3.2) + (V.alto - 1.5) * 0.35, e.base[2] - D[2] * di + e.l[2] * k.lat * 0.55],
          mira: [e.base[0] + D[0] * 5 + e.l[0] * k.lat * 0.5, e.base[1] + 0.9, e.base[2] + D[2] * 5 + e.l[2] * k.lat * 0.5], fov: (A < 1 ? 1.02 : 0.86) + (quieto ? 0 : k.v * 0.009 + (turbo > 0 ? 0.08 : 0)), corre: A < 1 ? 0.1 : 0, cielo: 0.9 };
        if (modo === 'cruza') c.ojo[1] += blando((T - tModo) / 0.9) * 5;
      } else if (modo === 'llego') {
        e = puntoMio(); g = Math.atan2(e.t[0], e.t[2]);
        if (T - tModo > 4.4 && d.mundos[d.hoy + 1]) {
          if (!mirando) { mirando = true; cambiarCam(1.8); gritar('<span>Te faltan</span><b>' + COP(d.faltan) + '</b><span>de garantía para pasar a ' + esc(d.mundos[d.hoy + 1].nombre) + '</span>', 0, 'j3-fin'); }
          g += ladoAzul; D = [Math.sin(g), 0, Math.cos(g)]; di = A < 1 ? 8.8 : 8; var ade = 6 - 4.4 * cercaMeta; g += Math.PI + ladoMira + (quieto ? 0 : Math.sin((T - tModo) * 0.5) * 0.08);
          c = { ojo: [e.p[0] + Math.sin(g) * di, e.p[1] + 5.2, e.p[2] + Math.cos(g) * di], mira: [e.p[0] + D[0] * ade, e.p[1] + 0.4, e.p[2] + D[2] * ade], fov: A < 1 ? 1.0 : 0.86, corre: A < 1 ? 0.06 : 0, cielo: 0.9 };
          /* en un teléfono bajito el pedal le caía encima: la cámara se corre a la derecha y lo
             deja libre. Más si la curva va a la derecha, que ahí la cola se abre hacia el pedal */
          var al = A < 1 ? tope((720 - pin.al) / 110, 0, 1) * (1.15 + 1.5 * Math.sin(Math.max(0, -ladoAzul))) : 0; [c.ojo, c.mira].forEach(function (p) { p[0] -= D[2] * al; p[2] += D[0] * al; });
        } else {
          g += ladoFiesta + (quieto ? 0 : Math.sin((T - tModo) * 0.22) * 0.5 * (ladoFiesta > 0 ? 1 : -1)); di = A < 1 ? 11.5 : 9.5;
          c = { ojo: [e.p[0] + Math.sin(g) * di, e.p[1] + 3.4, e.p[2] + Math.cos(g) * di], mira: [e.p[0], e.p[1] + 1.3, e.p[2]], fov: 0.82, corre: A < 1 ? 0.12 : 0, cielo: 0.9 };
        }
      } else {
        /* la isla: gira con el dedo, sigue un poco con el impulso y, si nadie la toca, se mece */
        if (!arrastra) { orb.g += orb.vg * dt; orb.vg *= Math.exp(-dt * 2.6); if (!quieto && T - orb.sueltoEn > 7) orb.g += Math.sin((T - orb.sueltoEn - 7) * 0.16) * 0.12 * dt; }
        di = Math.max(16.3 / (Math.tan(0.36) * A), 33) * orb.z; if (modo === 'viaja' && !quieto) di *= 1 + blando((T - tModo) / 0.55) * 1.1;
        c = { ojo: [Math.sin(orb.g) * Math.cos(orb.p) * di, Math.sin(orb.p) * di, Math.cos(orb.g) * Math.cos(orb.p) * di], mira: [0, -0.6, 0], fov: 0.72, corre: A < 1.1 ? 0.07 : -0.02, cielo: 0.2 };   // en el teléfono baja un poco: arriba va el nombre
      }
      if (mezcla < 1 && viejo) {
        mezcla = Math.min(1, mezcla + dt / durMez); var m = blando(mezcla), s = Math.sin(m * 3.14159);
        if (modo === 'llego') {
          /* le da la vuelta a quien corre: en línea recta le pasaba por encima y se salía de la pantalla */
          var eje = [e.p[0], e.p[1] + 1.1, e.p[2]], de = alrededor(viejo.ojo, eje), a = alrededor(c.ojo, eje), gi = de.g + giroCorto(a.g - de.g) * m, le = de.d + (a.d - de.d) * m;
          cam.ojo = [eje[0] + Math.sin(gi) * le, de.y + (a.y - de.y) * m, eje[2] + Math.cos(gi) * le]; cam.mira = G.mez(G.mez(viejo.mira, c.mira, m), eje, s * 0.9);
        } else { cam.ojo = G.mez(viejo.ojo, c.ojo, m); cam.ojo[1] += s * 3; cam.mira = G.mez(viejo.mira, c.mira, m); }
        ['fov', 'corre', 'cielo'].forEach(function (n) { cam[n] = viejo[n] + (c[n] - viejo[n]) * m; });
      } else { cam.ojo = c.ojo; cam.mira = c.mira; cam.fov = c.fov; cam.corre = c.corre; cam.cielo = c.cielo; }
      if (sacude > 0.01) { var z = sacude * 0.09; cam.ojo = [cam.ojo[0] + az(-z, z), cam.ojo[1] + az(-z, z), cam.ojo[2] + az(-z, z)]; sacude *= Math.exp(-dt * 7); }
    }

    /* ---------- armar el cuadro ---------- */
    var QUIETO = { giro: 0, dir: 0, der: 0, paso: 0.6, anda: 0, T: 0 };
    function ponerCorredor(lista, f, lat, escala, fantasma) {
      var e = W.enRuta(mu.ruta, f), p = [e.p[0] + e.l[0] * lat, e.p[1] + 0.03 + (fantasma ? 0 : k.alto), e.p[2] + e.l[2] * lat];
      var g = Math.atan2(-e.t[2], e.t[0]) - (fantasma ? 0 : k.der * V.coleo), sube = Math.asin(e.t[1]);
      var tem = fantasma || quieto ? 0 : k.tiembla * 0.045 * Math.sin(T * 71) + (V.fuego && modo === 'corre' && pedal ? 0.008 * Math.sin(T * 90) : 0), hun = fantasma ? 0 : k.golpe * 0.07;
      var m = M4.por(M4.pieza([p[0], p[1] + tem, p[2]], g, [escala, escala * (1 - hun), escala]), M4.pieza([0, 0, 0], 0, 1, sube + (fantasma ? 0 : tope(k.v * 0.002, 0, 0.03)), fantasma ? 0 : tope(k.der * V.inclina, -V.tope, V.tope)));
      var ps = []; V.poner(function (n, mm) { ps.push({ g: K[n], m: mm }); }, m, fantasma ? QUIETO : { giro: k.rueda, dir: dir, der: k.der, paso: k.paso, anda: k.anda, T: T });
      if (!fantasma) {
        /* su sombra: la misma figura aplastada contra la calzada */
        var n = G.norma(G.cruz(e.l, e.t)); if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
        var ap = G.aplastar([p[0], p[1] - k.alto + 0.005, p[2]], n, mu.amb.sol); ps.forEach(function (x) { lista.push({ g: x.g, m: M4.por(ap, x.m), alfa: 0.44, velo: 1, tinte: [0, 0, 0], sombra: true }); });
      }
      ps.forEach(function (x) { if (fantasma) { x.alfa = fantasma; x.velo = 0.72; x.tinte = [0.16, 0.5, 1]; } else x.propia = 0.24; lista.push(x); });
      return { m: m, p: p, e: e };
    }
    var antesMs = 0, fresco = true, pieV = 0, agujaEn = '';
    /* El reloj. `vuelta` es para que nunca corran dos a la vez: si la pausan y
       la sueltan entre un cuadro y otro, el viejo se muere solo. */
    function andar() {
      pausa = false; if (viva || !vivo() || !listo) return;
      if (porEntrar) entrar();
      viva = true; fresco = true; var yo = ++vuelta;
      raiz.requestAnimationFrame(function cuadro(ms) {
        if (!viva || yo !== vuelta) return;
        if (lienzo.isConnected === false) { viva = false; if (o.alSoltarse) o.alSoltarse(); return; }
        raiz.requestAnimationFrame(cuadro);
        if (!seVe || doc.hidden) { fresco = true; return; }
        /* el primero después de una pausa no se mide: lo que pasó no fue lentitud */
        var pasa = fresco ? 16 : ms - antesMs; antesMs = ms; if (!fresco) pin.cuidar(pasa); fresco = false;
        /* a saltos se ve peor que el dibujo; pero nunca se le quita a media carrera */
        if (pin.rendido && modo === 'isla') { falla('lento'); return; }
        var dt = o.paso || Math.min(0.05, pasa / 1000); T += dt;
        try { pintar(dt); } catch (e) { roto(e); }
      });
    }
    function parar() { pausa = true; viva = false; }

    function pintar(dt, sinDibujar) {
      var x = w(), i, corre = modo === 'corre', R = quieto ? 0 : T;   // R: el reloj de lo que se mueve solo
      if (corre || solo) manejar(dt);
      if (modo === 'llego' && pedal) { patina = Math.min(1, patina + dt * 2); if (Math.random() < dt * 40) rasguno(true); if (Math.random() < dt * 14) humo(1); if (!quieto) sacude = Math.max(sacude, 0.16); k.rueda -= dt * 22 * patina; k.paso += dt * 10 * patina; } else patina *= 1 - Math.min(1, dt * 4);
      k.anda += (Math.max(modo === 'llego' ? patina : 0, Math.min(1, k.v / 3)) - k.anda) * Math.min(1, dt * 8);
      if (k.alto > 0 || k.valto) { k.valto -= 22 * dt; k.alto += k.valto * dt; if (k.alto <= 0) { k.alto = 0; k.valto = 0; k.golpe = 1; } }
      corre = modo === 'corre'; x = w();   // manejar pudo cambiar de mundo o de modo
      k.golpe *= 1 - Math.min(1, dt * 7); k.esc += ((modo === 'isla' || modo === 'viaja' ? V.isla : ESC_CORRE) - k.esc) * Math.min(1, dt * 6);
      camara(dt);
      /* los cerros del fondo suben cuando la cámara baja a la pista */
      var P = [{ g: mu.malla, m: I }, { g: mu.fondo, m: I }], L = [], ch = [], alza = tope((cam.cielo - 0.2) / 0.7, 0, 1), velado = x.estado === 'lejos' ? 0.42 : x.estado === 'sigue' ? 0.16 : 0;
      if (mu.cerros && alza > 0.02) P.push({ g: mu.cerros, m: M4.pieza([0, -34 * (1 - alza), 0], 0) });
      if (velado) { P[0].velo = velado; P[0].tinte = mu.amb.cielo[1]; }
      if (mu.gema) P.push({ g: extra('gema', W.gema), m: M4.pieza([mu.gema[0], mu.gema[1] + Math.sin(R * 1.3) * 0.18, mu.gema[2]], R * 0.7 + pulso * 3) });
      if (mu.hoyo) P.push({ g: extra('hoyo', W.hoyo), m: M4.pieza(mu.hoyo, R * 0.9, 1 + pulso * 0.15, 0.05, 0.36) });
      mu.globos.forEach(function (b) {
        var s = b.sube ? tope((T - b.sube) / 2.4, 0, 1) : 0;
        P.push({ g: extra('g' + b[3], function () { return W.globo(b[3]); }), m: M4.pieza([b[0] + Math.sin(R * 0.21 + b[0]) * 1.1, b[1] + Math.sin(R * 0.5 + b[2]) * 0.7 + Math.sin(s * 3.1416) * 4, b[2]], R * 0.12 + blando(s) * 6.283, 1) });
      });
      if (mu.avion) {
        var va = R * 0.24, ra = 24, av = [Math.cos(va) * ra, 9.5 + Math.sin(va * 2) * 1.4, Math.sin(va) * ra];
        P.push({ g: extra('avion', W.avion), m: M4.pieza(av, -va - 1.5708, 1.15, 0, 0.34) }); if (Math.random() < dt * 26) chispa(av[0], av[1], av[2], 0, 0, 0, 0.42, [1, 1, 1], 0.4, 2.4, 0, 0.5);
      }
      if (mu.medallas) mu.medallas.forEach(function (n, j) { var a = R * 0.3 + j / 8 * 6.283; P.push({ g: MED[1], m: M4.pieza([Math.cos(a) * 4.4, 4.4 + Math.sin(R + j) * 0.3, Math.sin(a) * 4.4], -a, 0.8), velo: 0.62, tinte: G.lin(PN.PALETA[n].luz) }); });
      /* los pagos: los ya recogidos van todos juntos, sellados en la calzada */
      if (piedras.length) P.push({ g: mu.sellos, m: I });
      piedras.forEach(function (p) {
        var lejos = (p.f - k.f) * mu.ruta.largo; if (p.hecha || lejos > 46) return;
        /* al llegar cerca, la medalla se le acerca a quien corre: ningún pago
           suyo se pierde por no haber doblado bien */
        var cer = Math.max(0, 1 - lejos / 5);
        P.push({ g: MED[p.sello ? 1 : 0], m: M4.pieza([p.p[0] + p.l[0] * k.lat * cer, p.p[1] + 1.05 + Math.sin(T * 2.4 + p.f * 40) * 0.12, p.p[2] + p.l[2] * k.lat * cer], T * 2.6 + p.f * 30, 1.12), propia: 0.4 });
        ch.push({ x: p.p[0], y: p.p[1] + 1.05, z: p.p[2], c: p.sello ? W.AMARILLO : W.BLANCO, a: 0.3, r: 1.5 });
      });
      /* quien corre, su sombra, su fuego y la luz de «aquí vas» */
      var yo = null;
      if (hayQuien()) {
        yo = ponerCorredor(P, k.f, k.lat, k.esc);
        var fu = corre && (pedal || auto) ? 0.55 + k.v * 0.05 + (turbo > 0 ? 1.1 : 0) : solo ? 0.9 : patina;
        if (fu > 0.02 && V.fuego) L.push({ g: LZ.lla, m: M4.por(yo.m, M4.pieza(V.fuego, 0, [1.5, fu * az(0.8, 1.15) * 1.25, 1.5], 1.5708)), k: Math.min(1.4, 0.7 + fu * 0.4) });
        /* sin motor no hay llama: la bici y quien va a pie dejan chispas azules */
        else if (fu > 0.8 && Math.random() < dt * 26) rasguno(true);
        if (modo === 'isla' && x.estado === 'aqui' && !solo) {
          L.push({ g: LZ.col, m: M4.pieza(yo.p, R * 0.5, [1.25, 1, 1.25]), k: 0.75 + 0.2 * Math.sin(R * 2.2) });
          var on = (R * 0.55) % 1; L.push({ g: LZ.ani, m: M4.pieza([yo.p[0], yo.p[1] + 0.08, yo.p[2]], 0, 1 + on * 2.2), k: 1 - on });
        }
      }
      /* Dónde queda con el pago que tiene pendiente. En los mundos grandes un pago
         mueve poco y el corredor azul caería encima del suyo: ahí no se corre a
         un lado para que se vea (diría que avanza más de lo que avanza), queda
         solo el aro en el sitio exacto, con la cifra. */
      var fa = azul();
      if (fa && !solo && modo !== 'viaja') {
        var ef = W.enRuta(mu.ruta, fa.f), gh = { p: [ef.p[0], ef.p[1] + 0.03, ef.p[2]] }, en = fecha(fa.fecha);
        if ((fa.f - llegaHasta()) * mu.ruta.largo > (modo === 'isla' ? 4.2 : 2.9)) ponerCorredor(P, fa.f, 0, modo === 'isla' ? V.isla * 0.96 : 0.98, 0.34 + 0.1 * Math.sin(R * 2.6));
        L.push({ g: LZ.ani, m: M4.pieza([gh.p[0], gh.p[1] + 0.07, gh.p[2]], 0, 1.6 + 0.12 * Math.sin(R * 2.6)), k: 0.8 });
        marca('fantasma', '<b>+' + COP(fa.suma) + '</b> ' + (en ? (pin.an < 350 ? '· pago' : 'con tu pago') + ' del ' + en : 'con tu pago') + (fa.pasa ? '<br>y pasas a <b>' + esc(fa.pasa) + '</b>' : ''),
          'j3-azul' + (modo === 'isla' ? ' j3-bajo' : ''), modo === 'isla' ? [gh.p[0], gh.p[1] - 1.5, gh.p[2] + 0.6] : [gh.p[0], gh.p[1] + V.alto + 0.9, gh.p[2]], modo === 'isla');
      }
      /* lo que sigue en la isla con sus estrellas, transparente */
      if (mu.venir) P.push({ g: mu.venir, m: I, alfa: 0.34 + 0.1 * Math.sin(R * 2.6 + 1), velo: 0.72, tinte: [0.16, 0.5, 1] });
      if (yo) L.push({ g: mu.turbos, m: I, k: (corre ? 0.8 : 0.34) * (0.55 + 0.45 * Math.sin(R * 7)) });
      for (i = ondas.length - 1; i >= 0; i--) { var u = ondas[i]; u.t += dt / u.dur; if (u.t >= 1) { ondas.splice(i, 1); continue; } L.push({ g: LZ.ani, m: M4.pieza(u.p, 0, 0.3 + u.r * (1 - Math.pow(1 - u.t, 2.4))), k: (1 - u.t) * 1.3 }); }
      ambientar(dt, ch);
      for (i = CH.length - 1; i >= 0; i--) { var c = CH[i]; c.t += dt; if (c.t >= c.dur) { CH.splice(i, 1); continue; } c.vy -= c.g * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.cr) c.r += c.cr * dt; var v = c.t / c.dur; c.a = c.a0 * (v < 0.15 ? v / 0.15 : 1 - (v - 0.15) / 0.85); ch.push(c); }
      papelitos(dt, P);
      if (T > brinco.hasta) brinco.x = 999; pulso *= 1 - Math.min(1, dt * 1.6);
      if (!sinDibujar) pin.cuadro({
        ojo: cam.ojo, mira: cam.mira, fov: cam.fov, corre: cam.corre, cielo: cam.cielo, t: R,
        /* dónde salta el público */
        fiesta: quieto ? [999, 999] : corre && yo ? [yo.p[0], yo.p[2]] : [brinco.x, brinco.z],
        hasta: corre || solo ? k.f : modo === 'cruza' ? 1 : llegaHasta(),
        /* lo que quede entre la cámara y quien corre se abre, para no perderlo */
        tapa: modo !== 'isla' && modo !== 'viaja' && yo ? [Math.min(modo === 'llego' && mirando ? 8 : 5.4, 0.76 * Math.hypot(cam.ojo[0] - yo.p[0], cam.ojo[1] - yo.p[1], cam.ojo[2] - yo.p[2])), yo.e.p[1] + 1.2] : null
      }, mu.amb, P, L, ch);
      if (modo === 'isla' && !solo) {
        /* su nombre espera a que se vaya la cifra del último pago, que sale en el mismo sitio */
        if (x.estado === 'aqui' && yo && d.nombre && T - saltoEn > 1.2) marca('yo', esc(d.nombre), 'j3-yo', [yo.p[0], yo.p[1] + V.alto * V.isla + 1, yo.p[2]]);
        if (sig()) { var p0 = mu.ruta.p[0]; marca('meta', 'Meta · ' + esc(sig().nombre), 'j3-meta', [p0[0], 7.4, p0[2]]); }
      }
      if (aviso && T > aviso) callar();
      /* tocó el pedal y lo soltó: entró a la pista y no se mueve nada. Se le dice cómo */
      if (corre && !pedal && !auto && !aviso && k.v < 0.3 && T - tModo > 1.4 && T > insiste) { insiste = T + 7; gritar('<span>' + (dedo ? 'Deja el dedo puesto en «' + VERBO[V.cual][0] + '»' : 'Deja hundido «' + VERBO[V.cual][0] + '», o la flecha ↑') + '</span>', 3000, 'j3-chico'); }
      ponerMarcas();
      var ag = corre ? k.v / 17 : modo === 'llego' && pedal ? 0.9 + 0.1 * Math.sin(T * 40) : 0; pieV += (ag - pieV) * Math.min(1, dt * 10); var vv = pieV.toFixed(2); if (vv !== agujaEn) { agujaEn = vv; pedalEl.style.setProperty('--v', vv); }
    }
    var ROMBO = [[1, 0], [0, 0.3], [-1, 0], [1, 0], [-1, 0], [0, -0.3], [0, 1], [-0.3, 0], [0, -1], [0, 1], [0, -1], [0.3, 0]], TIRITA = [[-0.6, -1], [0.6, -1], [0.6, 1], [-0.6, -1], [0.6, 1], [-0.6, 1]];
    function papelitos(dt, P) {
      var n = 0, D = papDatos, i, j;
      for (i = PAP.length - 1; i >= 0; i--) {
        var c = PAP[i]; c.t += dt; if (c.t >= c.dur) { PAP.splice(i, 1); continue; }
        c.vy -= (c.e ? 13 : 6.5) * dt; if (!c.e) { c.vx *= 1 - dt * 1.4; c.vz *= 1 - dt * 1.4; if (c.vy < -2.2) c.vy = -2.2; } c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += c.va * dt; c.b += c.vb * dt;
        var s = c.s * Math.min(1, (c.dur - c.t) * 4), ca = Math.cos(c.a), sa = Math.sin(c.a), cb = Math.cos(c.b), sb = Math.sin(c.b), X = [ca * s, sa * sb * s, sa * cb * s], Y = [0, cb * s, -sb * s], N = G.norma(G.cruz(X, Y)), pts = c.e ? ROMBO : TIRITA;
        if ((n + pts.length) * 12 > D.length) break;
        for (j = 0; j < pts.length; j++) {
          var z = n * 12, a = pts[j][0], b = pts[j][1];
          D[z] = c.x + X[0] * a + Y[0] * b; D[z + 1] = c.y + X[1] * a + Y[1] * b; D[z + 2] = c.z + X[2] * a + Y[2] * b; D[z + 3] = N[0]; D[z + 4] = N[1]; D[z + 5] = N[2];
          D[z + 6] = c.c[0]; D[z + 7] = c.c[1]; D[z + 8] = c.c[2]; D[z + 9] = c.e ? 0.85 : 0.3; D[z + 10] = 0; D[z + 11] = 0; n++;
        }
      }
      if (n) { papMalla = pin.suelta(papMalla, D, n); P.push({ g: papMalla, m: I }); }
    }
    /* el aire de cada mundo: chispas de fragua, polvillo, nieve, estrellas */
    function ambientar(dt, ch) {
      var n = w().nivel, L = mu.luces, i, r = function (v) { return Math.random() < v * dt; };
      for (i = 0; i < L.length; i++) ch.push({ x: L[i].p[0], y: L[i].p[1], z: L[i].p[2], c: L[i].c, a: L[i].a * (0.85 + 0.15 * Math.sin((quieto ? 0 : T) * 5 + i * 2)) * (1 + pulso * 1.4), r: L[i].r * (1 + pulso * 0.5) });
      if (quieto) return;
      if (n === 'hierro') {
        if (r(20)) chispa(az(-17, 17), az(-1, 2), az(-13, 13), az(-0.4, 0.4), az(1.2, 2.6), az(-0.4, 0.4), az(0.1, 0.22), [1, 0.45, 0.14], 0.95, az(2, 4), 0);
        mu.humos.forEach(function (h) { if (r(7)) chispa(h[0], h[1], h[2], az(-0.2, 0.5), az(1.4, 2.2), az(-0.2, 0.2), az(0.5, 0.8), [1, 0.5, 0.24], 0.26, az(1.6, 2.6), 0, 0.7); });
        if (r(5)) chispa(-3.7 + az(-0.8, 0.8), 2.7, az(-0.1, 0.4), az(-1, 1), az(1, 3), az(-1, 1), 0.12, [1, 0.8, 0.4], 1, 0.6, 7);
      }
      if (n === 'aluminio') { if (r(9)) chispa(az(-17, 17), az(0, 7), az(-13, 13), 0.7, az(-0.1, 0.1), 0.2, az(0.1, 0.18), [1, 1, 1], 0.7, az(1.5, 3), 0); mu.toberas.forEach(function (t) { if (r(16)) chispa(t[0] + az(-0.7, 0.7), t[1], t[2] + az(-0.7, 0.7), 0, -az(2, 4), 0, az(0.8, 1.4), [0.5, 0.75, 1], 0.3, 0.8, 0); }); }
      if (n === 'bronce') { if (r(11)) chispa(az(-17, 17), az(0.4, 6), az(-13, 13), az(0.2, 0.8), az(-0.1, 0.25), az(-0.2, 0.2), az(0.08, 0.17), [1, 0.8, 0.45], 0.8, az(2.5, 4.5), 0); mu.fuegos.forEach(function (f) { if (r(34 + pulso * 40)) chispa(f[0] + az(-0.24, 0.24), f[1], f[2] + az(-0.24, 0.24), az(-0.2, 0.2), az(1.3, 2.4 + pulso * 3), az(-0.2, 0.2), az(0.42, 0.7), [1, 0.5, 0.13], 0.62, az(0.35, 0.7), 0, -0.3); }); }
      if (n === 'plata' && r(10)) chispa(az(-18, 18), az(1, 11), az(-14, 14), 0, az(-0.35, -0.1), 0, az(0.08, 0.16), [0.86, 0.92, 1], 0.9, az(2.5, 5), 0);
      if (n === 'oro' && r(13)) chispa(az(-18, 18), az(0.3, 7), az(-14, 14), 0, az(0.1, 0.5), 0, az(0.1, 0.24), [1, 0.88, 0.45], 0.95, az(1, 2.4), 0);
      if (n === 'platino' && r(46)) chispa(az(-19, 19), az(8, 13), az(-15, 15), az(-0.6, 0.6), az(-1.9, -1), az(-0.3, 0.3), az(0.12, 0.22), [0.92, 1, 1], 0.9, az(5, 8), 0);
      if (n === 'diamante' && r(14)) chispa(az(-17, 17), az(0.2, 5), az(-13, 13), 0, 0.1, 0, az(0.2, 0.5), [0.75, 0.96, 1], 0.95, az(0.4, 0.9), 0);
      if (n === 'materia oscura pro' && r(26)) { var a = az(0, 6.283), q = az(3.4, 6); chispa(Math.cos(a) * q, 4.1 + Math.sin(a) * q * 0.36, Math.sin(a) * q, -Math.cos(a) * 1.4 - Math.sin(a) * 2, -Math.sin(a) * 0.5, -Math.sin(a) * 1.4 + Math.cos(a) * 2, az(0.12, 0.3), Math.random() < 0.5 ? [1, 0.55, 0.9] : [0.7, 0.45, 1], 0.9, az(1, 2), 0); }
      if (n === 'misterio' && r(17)) { var ns = Object.keys(PN.PALETA); chispa(az(-17, 17), az(0.2, 7), az(-13, 13), 0, az(0.3, 1), 0, az(0.14, 0.32), G.lin(PN.PALETA[ns[Math.floor(az(0, 8))]].luz), 0.95, az(1.4, 3), 0); }
      if (modo === 'corre' && k.v > 7 && r(30)) { var e = puntoMio(); chispa(e.p[0] + e.t[0] * 9 + az(-4, 4), e.p[1] + az(0.5, 4), e.p[2] + e.t[2] * 9 + az(-4, 4), -e.t[0] * 5, 0, -e.t[2] * 5, 0.1, [1, 1, 1], 0.6, 0.7, 0); }
    }

    /* ---------- lo que se toca ---------- */
    var dedos = {}, pellizco = 0, oyentes = [];
    function oye(n, tipo, f, op) { n.addEventListener(tipo, f, op); oyentes.push([n, tipo, f, op]); }
    function entreDedos(n) { var a = dedos[n[0]], b = dedos[n[1]]; return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); }
    oye(lienzo, 'pointerdown', function (e) {
      if (!listo) return;
      dedos[e.pointerId] = [e.clientX, e.clientY]; var n = Object.keys(dedos); if (n.length === 2) pellizco = entreDedos(n) * orb.z;
      arrastra = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: T, id: e.pointerId, m: n.length > 1 ? 99 : 0 }; orb.vg = 0; try { lienzo.setPointerCapture(e.pointerId); } catch (x) { /* sin captura también anda */ }
    });
    oye(lienzo, 'pointermove', function (e) {
      if (dedos[e.pointerId]) dedos[e.pointerId] = [e.clientX, e.clientY]; var n = Object.keys(dedos);
      if (n.length === 2) { orb.z = tope(pellizco / entreDedos(n), 0.5, 1.25); return; }
      if (!arrastra || arrastra.id !== e.pointerId) return;
      var dx = e.clientX - arrastra.x, dy = e.clientY - arrastra.y; arrastra.m = Math.max(arrastra.m, Math.hypot(e.clientX - arrastra.x0, e.clientY - arrastra.y0));
      if (modo === 'isla') {
        var s = 3.4 / tope(pin.an, 320, 620); orb.g -= dx * s; orb.vg = quieto ? 0 : orb.vg * 0.6 - dx * s * 24; orb.p = tope(orb.p + dy * s * 0.7, 0.2, 1.15);
        if (!tocada && arrastra.m > 16) { tocada = true; if (w().estado === 'aqui') pintarCabeza(); }
      } else if (modo === 'corre') dir = tope((e.clientX - arrastra.x0) / 60, -1, 1);
      arrastra.x = e.clientX; arrastra.y = e.clientY;
    });
    function suelta(e, seToco) {
      delete dedos[e.pointerId]; if (!arrastra || arrastra.id !== e.pointerId) return;
      var a = arrastra; arrastra = null; orb.sueltoEn = T; if (modo === 'corre') dir = 0;
      if (seToco && a.m < 9 && T - a.t < 0.45) { var r = lienzo.getBoundingClientRect(); tocar(e.clientX - r.left, e.clientY - r.top); }
    }
    oye(lienzo, 'pointerup', function (e) { suelta(e, true); }); oye(lienzo, 'pointercancel', function (e) { suelta(e, false); });
    /* la rueda del ratón es de la página; solo el pellizco del portátil (que
       llega como rueda con Ctrl) acerca la isla */
    oye(lienzo, 'wheel', function (e) { if (!e.ctrlKey) return; e.preventDefault(); orb.z = tope(orb.z * Math.exp(e.deltaY * 0.006), 0.5, 1.25); orb.sueltoEn = T; }, { passive: false });

    /* qué quedó debajo del dedo: gana lo más cerca del centro de cada cosa */
    function tocar(x, y) {
      if (modo === 'viaja' || modo === 'cruza') return;
      var c = [], e = puntoMio();
      function mete(p, r, f) { var s = pin.pantalla(p); if (s[2] <= 0) return; var z = Math.hypot(s[0] - x, s[1] - y); if (z < r) c.push([z / r, f]); }
      function grande(p, m) { var a = pin.pantalla(p), b = pin.pantalla([p[0], p[1] + m, p[2]]); return Math.max(26, Math.abs(a[1] - b[1])); }
      if (hayQuien()) mete([e.p[0], e.p[1] + V.alto * 0.45, e.p[2]], 40, brincar);
      piedras.forEach(function (p) {
        if (p.hecha) mete([p.p[0], p.p[1] + 0.2, p.p[2]], 22, function () { estallar(p.p, p.sello); salta('+' + COP(p.dejo) + '<small>' + fecha(p.fecha) + (p.sello ? ' · en la fecha' : '') + '</small>', [p.p[0], p.p[1] + 1.6, p.p[2]], (p.sello ? 'oro ' : '') + 'j3-larga'); vibra(10); });
      });
      mu.toques.forEach(function (t) {
        mete(t.p, grande(t.p, t.r) * 0.9, function () { pulso = 1; onda([t.p[0], 0.4, t.p[2]], 7, 0.9); for (var i = 0; i < 30; i++) { var a = az(0, 6.283), v = az(1, 5); chispa(t.p[0], t.p[1], t.p[2], Math.cos(a) * v, az(1, 7), Math.sin(a) * v, az(0.18, 0.42), mu.luz, 1, az(0.5, 1.3), 5); } if (!quieto) sacude = 0.3; vibra(12); });
      });
      mu.globos.forEach(function (b) { mete([b[0], b[1] + 1, b[2]], 34, function () { b.sube = T; for (var i = 0; i < 16; i++) chispa(b[0], b[1] - 0.6, b[2], az(-1, 1), az(-1, 1), az(-1, 1), az(0.2, 0.4), [1, 0.7, 0.3], 1, az(0.4, 0.9), 0); vibra(10); }); });
      if (mu.venir) { var s = mu.sitios[mu.cosas]; mete([s[0], s[1] + 0.9, s[2]], 30, function () { onda([s[0], s[1] + 0.1, s[2]], 3, 0.6); salta(esc(w().frase), [s[0], s[1] + 2.4, s[2]], 'j3-larga j3-frase'); vibra(10); }); }
      var p0 = mu.ruta.p[0]; [-6.4, 6.4].forEach(function (s) { var g = [p0[0] + s, 1.6, p0[2] - 3.6]; mete(g, 44, function () { brinco = { x: g[0], z: g[2], hasta: T + 2.6 }; confeti(g, 44, 1); }); });
      if (sig() && modo === 'isla') mete(W.LEJOS, 40, function () { viajar(iw + 1); });
      c.sort(function (a, b) { return a[0] - b[0]; }); if (c[0]) c[0][1](); else if (modo === 'llego') salir();
    }
    function brincar() { var e = puntoMio(); if (k.alto <= 0 && !quieto) { k.valto = 7.5; k.alto = 0.01; } onda([e.base[0], e.base[1] + 0.06, e.base[2]], 3.4, 0.5); humo(6); vibra(10); }

    /* el pedal: hundido acelera, y corriendo el dedo a los lados se maneja */
    var pp = null;
    function acelerar() { pedal = true; auto = false; pedalEl.classList.add('j3-hundido'); if (modo === 'isla' || (modo === 'llego' && T - tModo > 2.4)) empezar(); }
    function frenar() { pedal = false; pedalEl.classList.remove('j3-hundido'); }
    oye(pedalEl, 'pointerdown', function (e) {
      if (pedalEl.disabled || !listo) return; e.preventDefault(); pp = { id: e.pointerId, x: e.clientX };
      try { pedalEl.setPointerCapture(e.pointerId); } catch (x) { /* igual anda */ }
      vibra(8); acelerar();
    });
    oye(pedalEl, 'pointermove', function (e) { if (pp && pp.id === e.pointerId) dir = tope((e.clientX - pp.x) / 44, -1, 1); });
    function levanta(e) { if (pp && e.pointerId !== pp.id) return; pp = null; dir = 0; frenar(); }
    oye(pedalEl, 'pointerup', levanta); oye(pedalEl, 'pointercancel', levanta); oye(pedalEl, 'contextmenu', function (e) { e.preventDefault(); });
    /* con el teclado o un lector de pantalla no se puede dejar hundido: ahí un
       solo toque corre la vuelta entera */
    oye(pedalEl, 'click', function (e) { if (e.detail || pedalEl.disabled || !listo) return; empezar(); auto = true; });
    oye(q('.j3-salir'), 'click', salir); oye(volver, 'click', function () { viajar(d.hoy); });
    oye(q('.j3-tira'), 'click', function (e) { var b = e.target.closest ? e.target.closest('[data-i]') : null; if (b) viajar(+b.getAttribute('data-i')); });

    /* Las flechas son de la página hasta que esté jugando: con el ratón encima
       de la isla, el foco adentro, o corriendo. */
    var teclas = {}, encima = false;
    oye(el, 'pointerenter', function (e) { encima = e.pointerType === 'mouse'; }); oye(el, 'pointerleave', function () { encima = false; });
    function tecla(e, si) {
      if (!viva || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
      if (modo === 'isla' && si && !encima && !el.contains(doc.activeElement)) return;
      var t = e.key; if (t === 'Escape') { if (si) salir(); return; }
      var acel = t === 'ArrowUp' || t === 'w' || t === 'W', lad = t === 'ArrowLeft' || t === 'a' || t === 'A' ? -1 : t === 'ArrowRight' || t === 'd' || t === 'D' ? 1 : 0;
      if ((!acel && !lad) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (si) e.preventDefault(); if (si && teclas[t]) return; teclas[t] = si;
      if (acel) { if (!si) frenar(); else if (!pedalEl.disabled) acelerar(); }
      if (lad) { if (modo === 'corre') dir = si ? lad : 0; else if (si) { orb.vg = quieto ? 0 : -lad * 1.4; if (quieto) orb.g -= lad * 0.4; orb.sueltoEn = T; } }
    }
    oye(doc, 'keydown', function (e) { tecla(e, true); }); oye(doc, 'keyup', function (e) { tecla(e, false); });
    /* si la ventana pierde el foco con la tecla hundida, nunca llega el «soltó» */
    oye(raiz, 'blur', function () { teclas = {}; dir = 0; frenar(); pp = null; });
    oye(raiz, 'popstate', atras);
    /* si el teléfono se queda con la tarjeta gráfica (pasa al cambiar de app con
       poca memoria), vuelve el dibujo en vez de un cuadro negro */
    oye(lienzo, 'webglcontextlost', function (e) { e.preventDefault(); falla('perdida'); });

    var mirones = [];
    if (raiz.ResizeObserver) { var ro = new raiz.ResizeObserver(function () { pin.mide(); medidas(); }); ro.observe(lienzo); mirones.push(ro); }
    else oye(raiz, 'resize', function () { pin.mide(); medidas(); });
    if (raiz.IntersectionObserver) { var io = new raiz.IntersectionObserver(function (x) { seVe = x[x.length - 1].isIntersecting; }); io.observe(el); mirones.push(io); }

    /* ---------- arrancar ---------- */
    el.setAttribute('data-modo', 'isla');
    var arranque = pin.pasos.concat([
      function () { vestir(d.personaje); },
      function () {
        MED = [pin.malla(W.medalla(false)), pin.malla(W.medalla(true))];
        LZ = { col: pin.luces(W.columnaLuz(1.15, 3.6, W.CLARO, 0.26)), ani: pin.luces(W.anilloLuz(0.75, 1.15, W.CLARO, 0.9)), lla: pin.luces(llama()) };
      }], pasosDe(iw), [
      function () {
        pin.mide();
        /* en una pantalla alta se mira más desde arriba, para que la isla la llene */
        var A = (pin.an || 1) / (pin.al || 1); orb.p = A < 0.62 ? 0.74 : A < 1 ? 0.62 : 0.5;
        /* El primer cuadro va quieto, antes de que quien corre arranque: lo que
           salta en un pago pregunta dónde cae en la pantalla, y eso solo se sabe
           después de pintar. (Con un pago justo en la salida se caía todo.) */
        poner(iw); listo = true; pintar(0); if (porEntrar) { entrar(); T += 0.016; pintar(0.016); }
      }]);
    /* un instante después: la puerta tiene que haberlo recibido antes de que avise */
    raiz.setTimeout(function () {
      enTandas(arranque, vivo, function (e) {
        if (e) { roto(e); return; }
        if (o.alListo) o.alListo();
        if (!pausa) andar();
      });
    }, 0);

    return {
      raiz: hueco, recorrer: recorrer, entrar: entrar, viajar: viajar, salir: salir, empezar: empezar,
      para: parar, sigue: andar,
      /* cambió de personaje: se cambia aquí mismo, con un brinco para que se note */
      viste: function (cual, letrero) { d.personaje = cual; if (chipEl && letrero) { chipEl.innerHTML = letrero; medidas(); } if (listo) { vestir(cual); brincar(); } },
      corriendo: function () { return completa; },
      quitar: function () {
        if (quitado) return; pantallaCompleta(false); quitado = true; viva = false;
        relojes.forEach(function (r) { raiz.clearTimeout(r); });
        oyentes.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); }); mirones.forEach(function (m) { m.disconnect(); });
        if (hueco.parentNode) hueco.parentNode.removeChild(hueco);
        pin.cerrar();
      },
      /* para las pruebas y para las fotos: mirar por dentro y mover el tiempo a mano */
      prueba: {
        estado: function () { return { modo: modo, mundo: iw, f: k.f, v: k.v, lat: k.lat, der: k.der, solo: solo, auto: auto, listo: listo, viva: viva, dpr: pin.dpr, media: pin.media, T: T, quien: V && V.cual }; },
        avanza: function (n, dt) { for (var i = 0; i < n; i++) { T += dt; pintar(dt, i < n - 1); } }, orbita: orb, pintor: pin, tocar: tocar,
        pedal: function (si) { if (si) acelerar(); else frenar(); }, gira: function (x) { dir = x; }, pone: function (f) { k.f = f; }, pantalla: function (p) { return pin.pantalla(p); },
        piedra: function (i) { return piedras[i] && piedras[i].p; }, mundo: function () { return mu; }, yo: puntoMio, falla: falla
      }
    };
  }
  raiz.Juego3D = { VERSION: VERSION, montar: montar, COP: COP, fecha: fecha, TURBOS: TURBOS };
})(typeof window !== 'undefined' ? window : globalThis);
