/* ============================================================================
 * LA PUERTA DE LA PISTA EN 3D — 26-dic-2026
 *
 * Joan, 25-dic: «sigue puliendo pista, los graficos y que se vean mas
 * interactivos como un juego»; vio el boceto y dijo «Sí, en 3D».
 *
 * Este archivo es chiquito a propósito: es el único que baja con la página. Al
 * abrir la Pista mira si el teléfono puede con la isla en 3D; si puede, trae
 * los otros cuatro (ARCHIVOS) y su hoja de estilos, la arma por detrás mientras
 * se ve el dibujo de siempre, y cuando está lista los cambia.
 *
 * EL DIBUJO NO SE FUE: es el piso. Se queda puesto debajo y vuelve solo si el
 * teléfono no tiene tarjeta gráfica, si va a saltos, si el teléfono se la quita
 * a mitad de camino, si un archivo no llegó o si algo se rompe. Quien abra la
 * Pista ve una isla, siempre.
 *
 * Todas las cifras le llegan hechas: la garantía, los pagos y las estrellas son
 * las mismas del dibujo (PistaNiveles.planRepaso, Misiones), y lo que suma el
 * pago pendiente lo calcula la página con la misma cuenta de Inicio.
 * ==========================================================================*/
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();
(function (raiz) {
  'use strict';
  /* Los cinco archivos llevan la misma: si llega uno de otra versión (la caché
     de un sitio y la de otro), no se arma nada y se queda el dibujo. */
  var VERSION = '2026-12-26';
  /* El orden importa. Cuando uno cambie lleva su ?v= aquí y en sw.js, como
     cualquier .js ya publicado, y sube la VERSION en los cinco. */
  var ARCHIVOS = ['pista-3d-motor.js', 'pista-3d-mundos.js', 'pista-3d-personajes.js', 'pista-3d-juego.js'], HOJA = 'pista-3d.css';
  var LLAVE = 'tg_pista3d';     // lo que este teléfono recuerda: si no pudo, y hasta cuándo
  /* La primera vez pudo ser mala suerte (el teléfono caliente u ocupado, la tarjeta
     gráfica recién reiniciada): se prueba otra vez al día siguiente. Si se repite ya
     es el teléfono, y no se le insiste cada vez que entra. */
  var DIAS_PRIMERA = 1, DIAS_LENTO = 14, DIAS_SIN = 30;
  var MS_BAJAR = 4000;          // lo que se esperan los archivos; pasado eso, hoy corre el dibujo
  var MS_ARMAR = 9000;          // y lo que se le espera a que la arme
  var MS_GUARDA = 15000;        // al salir de la pestaña se guarda un rato, por si vuelve

  var J = null, CIERRE = 0, RELOJ = 0, APAGADA = false, PERDIDAS = 0, ESPERAN = null;
  function doc() { return typeof raiz.document !== 'undefined' ? raiz.document : null; }
  function html() { var d = doc(); return d && d.documentElement && d.documentElement.classList ? d.documentElement.classList : null; }

  /* ---------- ¿este teléfono puede? ----------
     Lo barato se pregunta aquí; lo definitivo lo dice la tarjeta al pedirla
     (Pintor lanza si no hay). En el banco de pruebas no hay nada de esto y la
     respuesta es que no: ahí la Pista es la de siempre. */
  function recuerdo() { try { return JSON.parse(raiz.localStorage.getItem(LLAVE) || 'null'); } catch (e) { return null; } }
  function anota(x) { try { raiz.localStorage.setItem(LLAVE, JSON.stringify(x)); } catch (e) { /* sin memoria se vuelve a intentar la próxima vez */ } }
  function yaPaso(porque) { var m = recuerdo(); return !!m && m.v === VERSION && m.no === porque; }
  function puede() {
    if (APAGADA || !doc() || !html() || typeof raiz.requestAnimationFrame !== 'function') return false;
    if (!raiz.WebGLRenderingContext || !raiz.PointerEvent || typeof raiz.Float32Array !== 'function') return false;
    var m = recuerdo();
    return !(m && m.v === VERSION && Number(m.hasta) > Date.now());
  }

  /* ---------- traer los archivos ---------- */
  function cargado() {
    return ['Motor3D', 'Mundos3D', 'Personajes3D', 'Juego3D'].every(function (n) { return raiz[n] && raiz[n].VERSION === VERSION; }) && hojaLlego();
  }
  function hojaLlego() { try { return String(raiz.getComputedStyle(doc().documentElement).getPropertyValue('--j3-listo') || '').trim() !== ''; } catch (e) { return false; } }
  function traer(fin) {
    if (cargado()) { fin(true); return; }
    if (ESPERAN) { ESPERAN.push(fin); return; }
    ESPERAN = [fin];
    var d = doc(), van = ARCHIVOS.length + 1, puestos = [];
    function llego() {
      if (--van) return;
      var bien = cargado(), l = ESPERAN; ESPERAN = null;
      /* lo que no llegó se quita, para que la próxima vez se vuelva a pedir */
      if (!bien) puestos.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      l.forEach(function (f) { f(bien); });
    }
    function pon(n) { n.onload = n.onerror = llego; puestos.push(n); d.head.appendChild(n); }
    var h = d.createElement('link'); h.rel = 'stylesheet'; h.href = HOJA; pon(h);
    /* async en falso: bajan a la vez y corren en orden */
    ARCHIVOS.forEach(function (a) { var s = d.createElement('script'); s.async = false; s.src = a; pon(s); });
  }

  /* ---------- lo de la clienta, para el juego ---------- */
  function datos(o) {
    var PN = raiz.PistaNiveles, Mi = raiz.Misiones, d = o.d || {}, e = o.e, mi = o.mi || null, por = {}, orden = PN.ORDEN_COSAS || [];
    PN.planRepaso(e, o.rec).mundos.forEach(function (m) { por[m.nivel] = m; });
    var nombre = PN.primerNombre(d.nombre), frase = mi && Mi && Mi.loQueSigue ? Mi.loQueSigue(mi) : '';
    return {
      nombre: nombre, personaje: (mi && mi.personaje) || 'carro', garantia: e.garantia, hoy: e.i, faltan: e.faltan, fantasma: pendiente(PN, e, d.pendiente),
      mundos: e.filas.map(function (x, i) {
        var m = por[x.nivel], s = (mi && mi.por_mundo && mi.por_mundo[x.nivel]) || { total: 0, cosas: 0, lugares: 0 }, hoy = i === e.i;
        return {
          nivel: x.nivel, nombre: x.nombre, lema: PN.MUNDOS[x.nivel].lema, empieza: x.desde,
          estado: i < e.i ? 'paso' : hoy ? 'aqui' : i === e.i + 1 ? 'sigue' : 'lejos',
          desde: m ? m.desde : 0, hasta: hoy ? e.fraccion : 1,
          pagos: (m ? m.pagos : []).map(function (p) { return { f: p.f, dejo: p.dejo, fecha: p.fecha, en_fecha: p.en_fecha }; }),
          cosas: s.cosas, estrellas: s.total, arbol: !!(mi && mi.navidad_en && mi.navidad_en[x.nivel]),
          /* lo que sigue solo se muestra en el mundo de hoy: en los que ya pasó no se gana más */
          falta: !!(hoy && mi && orden[s.cosas] && s.cosas < s.lugares), frase: hoy ? frase : ''
        };
      })
    };
  }
  /* Dónde queda con el pago que tiene pendiente (`d.pendiente`, ver vistaPista
     en la página). Si con ese pago cambia de mundo, espera junto a la meta y lo
     dice. En el último mundo no hay a dónde más llegar. */
  function pendiente(PN, e, p) {
    var suma = Math.round(Number(p && p.suma) || 0); if (!(suma > 0) || !e.sig) return null;
    var n = PN.donde(e.garantia + suma), pasa = n.i > e.i;
    return { mundo: e.i, f: pasa ? 0.985 : Math.min(0.985, n.fraccion), suma: suma, fecha: p.fecha || '', pasa: pasa ? n.actual.nombre : '' };
  }

  /* ---------- poner y quitar ----------
     J es lo que hay puesto o en camino, y solo hay uno:
       clave   los datos con que se armó    quien    el personaje que lleva
       juego   null mientras bajan los archivos
       lista   ya se pintó                  fuera    se salió de la pestaña
       quieta  hay una hoja encima          pidio    tocó «Verlo en la pista» antes de tiempo
     Todo lo que contesta tarde (un archivo, un reloj, el juego) pregunta primero
     si J sigue siendo el suyo. */
  function hero() { var d = doc(), h = d && d.getElementById('pnHero'); return h && h.classList && typeof h.insertBefore === 'function' ? h : null; }
  function tirar() { raiz.clearTimeout(CIERRE); raiz.clearTimeout(RELOJ); var j = J; J = null; if (j && j.juego) j.juego.quitar(); }
  function conDibujo() { var h = hero(), c = html(); if (h) h.classList.remove('j3-entra', 'j3-ya'); if (c) c.remove('pista-abierta'); }
  /* No se pudo: se anota para no volver a intentarlo cada vez, y vuelve el dibujo. */
  function no(yo, porque) {
    if (J !== yo) return;
    var dias = porque === 'sin-tarjeta' ? DIAS_SIN : porque === 'lento' ? DIAS_LENTO : 0;
    if (dias) anota({ v: VERSION, no: porque, hasta: Date.now() + (yaPaso(porque) ? dias : DIAS_PRIMERA) * 864e5 });
    if (porque === 'error' || (porque === 'perdida' && ++PERDIDAS > 1)) APAGADA = true;   // hasta que recargue
    tirar(); if (yo.fuera) return;
    conDibujo(); if (!yo.lista && yo.o.alFallar) yo.o.alFallar(yo.pidio);
  }
  /* Le da `ms` a la vista: con la app en el fondo el teléfono frena los relojes,
     y contar ese tiempo sería llamar lento a un teléfono que solo estaba esperando. */
  function plazo(yo, ms, porque) {
    raiz.clearTimeout(RELOJ);
    RELOJ = raiz.setTimeout(function () { if (!doc().hidden) ms -= 500; if (ms > 0) plazo(yo, ms, porque); else no(yo, porque); }, 500);
  }
  /* El título es un botón, y el del dibujo sigue ahí debajo: con el mismo id
     habría dos, y la hoja del personaje no sabría a cuál devolverle el foco. */
  function chip(mi) { var M = raiz.Misiones; return mi && M && M.chip ? M.chip(mi).replace('id="miTitulo"', 'id="miTitulo3d"') : ''; }

  /* Al entrar en un teléfono bajito el pedal y las medallas quedaban debajo de la
     barra de abajo: la página baja lo justo para que se vean. Lo mismo que ya
     hacía el repaso del dibujo. Si la persona ya la movió, no se le quita de ahí. */
  function acomodar() {
    try {
      var h = hero(), nav = doc().getElementById('nav'), r = h.querySelector('.pn-lienzo,.j3').getBoundingClientRect();
      var baja = Math.min(r.bottom - (raiz.innerHeight - (nav && nav.offsetHeight || 0) - 8), r.top - 8);
      if (baja > 1 && raiz.scrollY < 2) raiz.scrollBy(0, Math.round(baja));
    } catch (x) { /* sin ventana no se acomoda */ }
  }

  /* `o`: { d, e, rec, mi } lo mismo con que se pintó el dibujo; `entrando` si
     viene de otra pestaña; `quieta` si hay una hoja abierta encima; `alFallar`
     si al final no se pudo. Devuelve si la isla en 3D viene en camino. */
  function montar(o) {
    if (!puede()) return false;
    var h = hero(), dd, quien, clave, letrero; if (!h) return false;
    try { dd = datos(o); letrero = chip(o.mi); } catch (x) { return false; }
    raiz.clearTimeout(CIERRE); html().add('pista-abierta');
    quien = dd.personaje; dd.personaje = ''; clave = JSON.stringify(dd); dd.personaje = quien;
    /* la misma clienta con lo mismo: la isla que ya está armada se vuelve a
       poner en su sitio (y si cambió de personaje, se cambia aquí mismo) */
    if (J && J.juego && J.clave === clave) {
      J.fuera = false; J.o = o; J.quieta = !!o.quieta; h.insertBefore(J.juego.raiz, h.firstChild); if (J.lista) h.classList.add('j3-ya');
      if (J.quien !== quien) { J.quien = quien; J.juego.viste(quien, letrero); }
      if (o.entrando) { J.juego.entrar(); raiz.setTimeout(acomodar, 40); } if (!J.quieta) J.juego.sigue();
      return true;
    }
    tirar();
    var yo = J = { clave: clave, quien: quien, juego: null, lista: false, fuera: false, quieta: !!o.quieta, pidio: false, o: o };
    plazo(yo, MS_BAJAR, 'red');
    /* un momento después: primero que se pinte la pestaña con el dibujo */
    raiz.setTimeout(function () { if (J === yo) traer(function (bien) {
      if (J !== yo) return;
      if (!bien) { no(yo, 'red'); return; }
      if (o.entrando) acomodar();   // con su hoja de estilos puesta ya se sabe cuánto mide
      plazo(yo, MS_ARMAR, 'lento');
      try {
        yo.juego = raiz.Juego3D.montar(h, dd, {
          chip: letrero, entra: !!o.entrando, quieta: yo.quieta, alSoltarse: suelta,
          alFallar: function (porque) { no(yo, porque); },
          alListo: function () {
            if (J !== yo) return; yo.lista = true; raiz.clearTimeout(RELOJ);
            if (yaPaso('sin-tarjeta')) anota(null);   // sí la tiene: aquello fue pasajero
            /* aparece encima del dibujo y, cuando ya se ve, el dibujo se quita */
            var donde = hero(); if (yo.fuera || !donde) return; donde.classList.add('j3-entra');
            raiz.setTimeout(function () { if (J === yo) { donde.classList.add('j3-ya'); donde.classList.remove('j3-entra'); } }, 420);
            if (yo.pidio) { yo.pidio = false; yo.juego.recorrer(); }
          }
        });
      } catch (x) { no(yo, x && x.tarjeta ? 'sin-tarjeta' : 'error'); }
    }); }, 40);
    return true;
  }
  /* Al salir de la pestaña (o al repintarla, que es salir y volver a entrar).
     La isla armada se guarda un rato: volver es al instante. */
  function suelta() {
    var c = html(); if (c) c.remove('pista-abierta');
    if (!J || J.fuera) return;
    if (!J.juego) { tirar(); return; }
    J.fuera = true; J.juego.salir(); J.juego.para(); raiz.clearTimeout(CIERRE); CIERRE = raiz.setTimeout(tirar, MS_GUARDA);
  }
  function para() { if (!J || J.fuera) return; J.quieta = true; if (J.juego) J.juego.para(); }
  function sigue() { if (!J || J.fuera) return; J.quieta = false; if (J.juego) J.juego.sigue(); }
  /* «Verlo en la pista». Si la isla viene en camino, corre apenas llegue. Dice
     que sí siempre que la isla esté puesta: el repaso del dibujo no puede
     arrancar por detrás. */
  function recorrer() {
    if (!J || J.fuera) return false;
    if (J.lista) J.juego.recorrer(); else J.pidio = true;
    return true;
  }

  raiz.Pista3D = {
    VERSION: VERSION, ARCHIVOS: ARCHIVOS, HOJA: HOJA, LLAVE: LLAVE,
    puede: puede, datos: datos, montar: montar, suelta: suelta, para: para, sigue: sigue, recorrer: recorrer,
    /* para las pruebas: el juego que está puesto */
    juego: function () { return J && J.juego; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
