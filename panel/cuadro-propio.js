/* ============================================================================
 * EL CUADRO PROPIO — pedir un dato, o copiar un texto, sin la ventanita del navegador
 *
 * 23-dic-2026. Cuando al CRM le hacía falta un dato —un motivo, un día, el mensaje que
 * mandó un cliente— lo pedía con la ventanita del navegador: una sola línea, sin lista
 * para escoger ni calendario, y en varios celulares el navegador la bloquea sin decir
 * nada. Y cuando no podía copiar algo, ponía ahí el texto entero. Este cuadro es de la
 * página: se ve y habla como ella.
 *
 *   pedir({titulo, texto, campos, aceptar, cancelar, revisa}) → Promise<{id: valor} | null>
 *       null = lo cerró sin aceptar. `campos`: [{id, etiqueta, tipo, valor, opciones,
 *       pista, maximo}], con tipo 'texto' | 'largo' | 'fecha' | 'lista'. `revisa(valores)`
 *       devuelve '' si sirve, o la frase que se le dice; con frase, el cuadro sigue abierto
 *       y nada de lo escrito se pierde.
 *
 *   copiar(texto, {titulo, secreto}) → Promise<true | false>
 *       true = quedó en el portapapeles. Si el navegador no deja, el texto sale en el
 *       cuadro, ya seleccionado, para copiarlo a mano. Con `secreto` no sale nunca: ni en
 *       pantalla ni escondido en la página; devuelve false y quien llamó dice qué hacer.
 *
 *   abierto() → ¿hay uno a la vista? (estoyOcupado(), en crm.html, lo cuenta)
 *
 * Todo lo que se pinta va con textContent y con .value: ningún dato pasa por HTML. Si ya
 * había uno abierto, ese se da por cerrado. No se cierra al tocar afuera: lo escrito no se
 * pierde por un dedo mal puesto. Se prueba en pruebas/cuadro-propio.test.js.
 * ==========================================================================*/
(function (raiz, fabrica) {
  var api = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.CuadroPropio = api;
})(typeof self !== 'undefined' ? self : this, function (raiz) {
  'use strict';

  var ACTUAL = null, N = 0;

  function texto(v) { return v === null || v === undefined ? '' : String(v); }
  function documento() { return raiz.document || null; }
  function el(doc, etiqueta, clase, dice) {
    var e = doc.createElement(etiqueta);
    if (clase) e.className = clase;
    if (dice !== undefined) e.textContent = dice;
    return e;
  }

  /* ---------------------------------------------------------------- los campos */
  function control(doc, c, id) {
    var e;
    if (c.tipo === 'lista') {
      e = doc.createElement('select');
      (c.opciones || []).forEach(function (o) {
        var par = Array.isArray(o) ? o : [o, o];
        var op = doc.createElement('option');
        op.value = texto(par[0]); op.textContent = texto(par[1]);
        e.appendChild(op);
      });
    } else if (c.tipo === 'largo') {
      e = doc.createElement('textarea');
      e.rows = 7;
    } else {
      e = doc.createElement('input');
      e.type = c.tipo === 'fecha' ? 'date' : 'text';
    }
    e.id = id;
    if (c.valor !== undefined && c.valor !== null) e.value = texto(c.valor);
    if (c.pista) e.placeholder = texto(c.pista);
    if (c.maximo) e.maxLength = Number(c.maximo);
    if (c.soloLeer) e.readOnly = true;
    if (c.tipo !== 'lista') { e.setAttribute('autocomplete', 'off'); e.setAttribute('spellcheck', 'false'); }
    return e;
  }

  function cerrar(quien, valor) {
    if (!quien || quien.cerrado) return;
    quien.cerrado = true;
    if (ACTUAL === quien) ACTUAL = null;
    try { quien.fondo.parentNode.removeChild(quien.fondo); } catch (e) { /* la página ya lo quitó */ }
    try { if (quien.antes && quien.antes.focus) quien.antes.focus(); } catch (e) { /* ya no está */ }
    quien.listo(valor === undefined ? null : valor);
  }

  function pedir(o) {
    o = o || {};
    var doc = documento();
    if (!doc || !doc.body || !doc.createElement) return Promise.resolve(null);
    if (ACTUAL) cerrar(ACTUAL, null);

    return new Promise(function (listo) {
      var n = ++N, campos = o.campos || [], partes = [];
      var yo = { listo: listo, antes: doc.activeElement || null, cerrado: false };

      /* Las clases son las del cuadro de siempre (crm.html). Va un escalón encima de él,
         y debajo de la puerta del PIN: si la sesión se vence, la puerta lo tapa. */
      var fondo = el(doc, 'div', 'modal on');
      fondo.style.zIndex = '60';
      var tarjeta = el(doc, 'div', 'modal-card');
      tarjeta.style.maxWidth = '460px';
      tarjeta.setAttribute('role', 'dialog');
      tarjeta.setAttribute('aria-modal', 'true');
      tarjeta.setAttribute('aria-labelledby', 'cuadroPropioT' + n);
      var cabeza = el(doc, 'div', 'modal-h');
      var titulo = el(doc, 'h3', '', texto(o.titulo));
      titulo.id = 'cuadroPropioT' + n;
      var equis = el(doc, 'button', 'x', '✕');
      equis.type = 'button'; equis.setAttribute('aria-label', 'Cerrar');
      cabeza.appendChild(titulo); cabeza.appendChild(equis);

      var cuerpo = el(doc, 'form', 'modal-b');
      cuerpo.noValidate = true;
      if (o.texto) {
        var p = el(doc, 'p', 'sub', texto(o.texto));
        p.style.whiteSpace = 'pre-line'; p.style.marginBottom = '14px';
        cuerpo.appendChild(p);
      }
      campos.forEach(function (c, i) {
        var caja = el(doc, 'div', 'field'), id = 'cuadroPropio' + n + '_' + i;
        var et = el(doc, 'label', '', texto(c.etiqueta || ''));
        et.htmlFor = id;
        var e = control(doc, c, id);
        if (!c.etiqueta) e.setAttribute('aria-labelledby', 'cuadroPropioT' + n);
        if (c.etiqueta) caja.appendChild(et);
        caja.appendChild(e);
        if (c.ayuda) caja.appendChild(el(doc, 'div', 'help', texto(c.ayuda)));
        cuerpo.appendChild(caja);
        partes.push({ id: c.id, e: e, largo: c.tipo === 'largo' });
      });
      var dice = el(doc, 'div', 'alerta warn');
      dice.setAttribute('role', 'alert');
      dice.style.display = 'none';
      cuerpo.appendChild(dice);

      var pie = el(doc, 'div', '');
      pie.style.display = 'flex'; pie.style.gap = '8px'; pie.style.justifyContent = 'flex-end';
      pie.style.marginTop = '14px'; pie.style.flexWrap = 'wrap';
      var no = el(doc, 'button', 'btn btn-ghost', texto(o.cancelar || 'Cancelar')); no.type = 'button';
      var si = el(doc, 'button', 'btn btn-negro', texto(o.aceptar || 'Listo')); si.type = 'submit';
      if (o.cancelar !== false) pie.appendChild(no);
      pie.appendChild(si);
      cuerpo.appendChild(pie);
      tarjeta.appendChild(cabeza); tarjeta.appendChild(cuerpo); fondo.appendChild(tarjeta);
      yo.fondo = fondo;

      function valores() {
        var v = {};
        partes.forEach(function (x) { v[x.id] = texto(x.e.value); });
        return v;
      }
      function aceptar() {
        var v = valores(), malo = '';
        if (o.revisa) malo = texto(o.revisa(v));
        if (malo) { dice.textContent = malo; dice.style.display = ''; return; }
        cerrar(yo, v);
      }
      cuerpo.addEventListener('submit', function (ev) { ev.preventDefault(); aceptar(); });
      no.addEventListener('click', function () { cerrar(yo, null); });
      equis.addEventListener('click', function () { cerrar(yo, null); });
      /* Tocar el fondo no hace nada, y tampoco se lleva el cursor: con el foco afuera, el
         Escape sería del cuadro de debajo. */
      fondo.addEventListener('mousedown', function (ev) { if (ev.target === fondo) ev.preventDefault(); });
      /* Las teclas de aquí se quedan aquí: la página cierra su propio cuadro con Escape. */
      fondo.addEventListener('keydown', function (ev) {
        ev.stopPropagation();
        if (ev.key === 'Escape') { ev.preventDefault(); return cerrar(yo, null); }
        if (ev.key !== 'Tab') return;
        var orden = [equis].concat(partes.map(function (x) { return x.e; }), o.cancelar !== false ? [no, si] : [si]);
        var i = orden.indexOf(doc.activeElement);
        if (ev.shiftKey && i <= 0) { ev.preventDefault(); orden[orden.length - 1].focus(); }
        else if (!ev.shiftKey && (i < 0 || i === orden.length - 1)) { ev.preventDefault(); orden[0].focus(); }
      });

      ACTUAL = yo;
      doc.body.appendChild(fondo);
      var primero = partes.length ? partes[0].e : si;
      try { primero.focus(); if (o.seleccionar && primero.select) primero.select(); } catch (e) { /* sin foco se usa igual */ }
    });
  }

  /* ----------------------------------------------------------------- copiar */
  /* El camino viejo, para el navegador que no deja usar el portapapeles directo. El texto
     se entrega en el evento: nunca pasa por un campo de la página. */
  function copiarPorEvento(t) {
    var doc = documento(), quedo = false;
    if (!doc || !doc.execCommand || !doc.addEventListener) return false;
    function dar(ev) {
      try { ev.clipboardData.setData('text/plain', t); ev.preventDefault(); quedo = true; } catch (e) { quedo = false; }
      if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    }
    doc.addEventListener('copy', dar, true);
    var dijo = false;
    try { dijo = !!doc.execCommand('copy'); } catch (e) { dijo = false; }
    doc.removeEventListener('copy', dar, true);
    return dijo && quedo;
  }
  function copiar(t, o) {
    t = texto(t); o = o || {};
    function comoSea() {
      if (copiarPorEvento(t)) return true;
      if (o.secreto) return false;
      return pedir({ titulo: o.titulo || 'Cópialo de aquí', seleccionar: true, cancelar: false, aceptar: 'Cerrar',
        texto: 'Este navegador no dejó copiarlo solo. Ya está seleccionado: cópialo con Ctrl+C, o déjalo oprimido si estás en el celular.',
        campos: [{ id: 't', tipo: 'largo', valor: t, soloLeer: true }] }).then(function () { return false; });
    }
    var nav = raiz.navigator, p = null;
    try { p = nav && nav.clipboard && nav.clipboard.writeText ? nav.clipboard.writeText(t) : null; } catch (e) { p = null; }
    if (!p || !p.then) return Promise.resolve(comoSea());
    return p.then(function () { return true; }, comoSea);
  }

  return { pedir: pedir, copiar: copiar, abierto: function () { return !!ACTUAL; } };
});
