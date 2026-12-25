/* ============================================================================
 * 💎 CARTERA PAINITA EN EL CRM — 22 de diciembre de 2026
 *
 * La pestaña donde Joan mira, llama y anota a los clientes de su otra app, para no
 * abrir dos paneles. Los guarda la base (base/20261222_cartera_painita.sql) y las
 * fotos las entrega el servidor (supabase/functions/painita-foto). Este archivo
 * pregunta y pinta.
 *
 * LO QUE NO ES OBVIO
 *
 *   1. NO CONOCE LA CARTERA DE TU GARANTÍA. Ni los créditos, ni los cupos, ni las
 *      reglas: crm.html le presta lo que usa (prestadoAPainita) y ahí no hay nada
 *      de eso. Lo que alguien hizo en una app no cuenta en la otra.
 *
 *   2. NADA QUEDA EN EL APARATO. Vive en la memoria de la página. La cédula
 *      completa, la dirección y las fotos se piden de a UNA persona, cuando Joan
 *      las abre, y las fotos se sueltan al cerrar el cuadro.
 *
 *   3. EL SALDO DE ALLÁ NO SE TRAE. Se trae lo que se prestó y lo que se ha
 *      abonado. «Tope de referencia» es lo prestado con la tasa máxima legal desde
 *      el día en que se entregó, menos lo abonado. No es una liquidación: lo que se
 *      cobra lo dice el abogado.
 *
 *   4. «POR CONFIRMAR» NO ES DEUDA. Son créditos que allá salen entregados y no
 *      están en su cartera. Joan contesta si llegó la plata; vale su última
 *      respuesta, y si la quita vuelven a quedar por confirmar.
 *
 *   5. LA LEY 2300 SE INFORMA, NO FRENA (decisión de Joan, 18-dic-2026). A las
 *      referencias no se les pone cómo llamarlas: no se les puede cobrar.
 *
 *   6. CON LA CLAVE MALA NO SE INSISTE. La base cuenta los intentos malos de todos
 *      los aparatos juntos, y a los diez se cierra un rato para todos.
 *
 *   7. EN EL CELULAR se mira, se llama y se anota con la sesión de Joan (las
 *      funciones panel_painita_…). Traer la cartera y las fotos es del computador.
 *
 * ESTE REPOSITORIO ES PÚBLICO: aquí no va un dato de nadie, ni una cifra del
 * negocio, ni la dirección de la otra app (esa viene en la cartera que se trae).
 *
 * Vigila: pruebas/painita-crm.test.js
 * ==========================================================================*/
/* 24-dic-2026 — LA FIRMA DE LLEGADA, la misma de app/puente.js (ver su nota del 23-oct).
   Este archivo cambió y las páginas lo piden con la versión en la dirección (…?v=190).
   Va PRIMERO a propósito, y en Node no hace nada. */
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();

(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.CarteraPainita = fabrica();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TANDA = 50, GRANDE = 800000, VIEJOS_DIAS = 7, FRESCO_MS = 60e3;
  /* Al subir fotos: cuántas a la vez, y con cuántas seguidas sin internet se para. */
  const A_LA_VEZ = 3, SIN_RED_SEGUIDAS = 5;

  let C = null;         // lo que presta crm.html (prestadoAPainita)
  let E = nuevo();      // la cartera de Painita, solo en memoria
  let F = null;         // la ficha abierta
  let L = null;         // el cuadro de traer la cartera
  let S = null;         // las fotos que se están escogiendo o subiendo
  let renovando = null; // la sesión del celular, mientras se renueva

  function nuevo() {
    return { estado: 'nada', datos: null, cuentas: null, tasa: null, traidoEn: 0, pidiendo: null, marco: false, filtro: 'deben', texto: '', cuantas: TANDA };
  }

  /* ------------------------------------------------------------- herramientas */
  const texto = v => v === null || v === undefined ? '' : String(v);
  const digitos = v => texto(v).replace(/\D/g, '');
  const lista = v => Array.isArray(v) ? v : [];
  const esc = v => texto(v).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const plata = v => texto(v).trim() === '' || !isFinite(Number(v)) ? null : Number(v);
  const plano = v => texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const cuantos = (n, uno, varios) => n.toLocaleString('es-CO') + ' ' + (n === 1 ? uno : varios);
  const dias = n => cuantos(n, 'día', 'días');
  /* Lo único de afuera que entra en un onclick: un número, o un código como S712. */
  const codigoBueno = v => /^[A-Z]{1,3}\d{1,8}$/.test(texto(v)) ? texto(v) : '';
  const poner = (id, html) => { const e = C && C.el(id); if (e) e.innerHTML = html; };
  const valor = id => { const e = C.el(id); return e ? texto(e.value).trim() : ''; };
  const alerta = (clase, html) => '<div class="alerta ' + clase + '">' + html + '</div>';
  const esperar = ms => (api.esperar || C.esperar)(ms);

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const esDia = v => /^\d{4}-(0[1-9]|1[0-2])-\d{2}/.test(texto(v));
  const fecha = v => esDia(v) ? Number(v.slice(8, 10)) + '-' + MESES[Number(v.slice(5, 7)) - 1].slice(0, 3) + '-' + v.slice(0, 4) : '';
  const entre = (a, b) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5);
  /* Bogotá va cinco horas atrás del reloj de la base, todo el año. */
  const enBogota = ms => new Date(ms - 5 * 3600e3).toISOString();
  const hoy = () => enBogota(C.ahora()).slice(0, 10);
  const hora = b => (Number(b.slice(11, 13)) % 12 || 12) + ':' + b.slice(14, 16) + (Number(b.slice(11, 13)) < 12 ? ' a. m.' : ' p. m.');
  const cuando = v => isFinite(Date.parse(texto(v))) ? enBogota(Date.parse(v)) : '';
  const fechaHora = v => { const b = cuando(v); return b ? fecha(b) + ' · ' + hora(b) : 'Sin fecha'; };

  /* =========================================================================
   * LAS CUENTAS — sin pantalla y sin nube. Las prueba painita-crm.test.js, y
   * painita-postgres.test.js mira que den lo mismo que las de la base.
   * ======================================================================= */
  const FILTROS = [
    ['deben', 'Te deben', p => p.debe, 'primero lo que más falta'],
    ['grandes', '$800.000 o más', p => p.debe && p.falta >= GRANDE, 'primero lo que más falta'],
    ['abonaron', 'Abonaron algo', p => p.debe && p.abonado > 0, 'primero lo que más falta'],
    ['prometieron', 'Prometieron pagar', p => !!p.promesa, 'primero la fecha más vieja'],
    ['confirmar', 'Por confirmar', p => p.porConfirmar.length > 0, 'primero los de más plata'],
    ['pagaron', 'Pagaron y no deben', p => p.pagados > 0 && !p.debe, 'primero los que tienen la plata anotada'],
    ['todos', 'Todos', () => true, 'primero los que deben']];
  const filtro = k => FILTROS.find(f => f[0] === k) || FILTROS[0];

  function sumar(p, dia, tasa) {
    const t = x => Date.parse(texto(x.cuando)) || 0, n = k => Number(digitos(k.codigo)) || 0;
    p.contactos.sort((a, b) => t(b) - t(a) || Number(b.id) - Number(a.id));
    p.creditos.sort((a, b) => n(b) - n(a));            // los códigos van subiendo: el más nuevo, de primero
    p.creditos.forEach(k => {
      k.prestado = plata(k.prestado); k.abonado = plata(k.abonado) || 0;
      k.que = k.debe === true ? 'debe' : k.por_confirmar === true ? 'confirmar' : k.estado === 'Pagado' ? 'pagado' : 'otro';
      if (k.que === 'confirmar') {
        const r = p.contactos.find(x => x.credito === k.codigo && /^(no_)?llego$/.test(texto(x.resultado)));
        if (r) k.que = r.resultado === 'llego' ? 'debe' : 'no_llego';
        if (r && k.que === 'debe') k.prestado = plata(r.monto) || k.prestado;
      }
      const debe = k.que === 'debe';
      k.falta = debe ? Math.max(0, (k.prestado || 0) - k.abonado) : 0;
      k.tope = debe && k.prestado && tasa > 0 && esDia(k.desembolsado_en)
        ? Math.max(0, Math.round(k.prestado * Math.pow(1 + tasa, Math.max(0, entre(k.desembolsado_en, dia)) / 365) - k.abonado)) : null;
    });
    const d = p.deben = p.creditos.filter(k => k.que === 'debe'), suma = f => d.reduce((s, k) => s + (k[f] || 0), 0);
    p.debe = d.length > 0;
    p.prestado = suma('prestado'); p.abonado = suma('abonado'); p.falta = suma('falta');
    p.tope = p.debe && d.every(k => k.tope !== null) ? suma('tope') : null;
    p.vencio = d.map(k => texto(k.debia_pagar_en)).filter(esDia).sort()[0] || '';
    p.dias = p.vencio ? entre(p.vencio, dia) : null;
    p.porConfirmar = p.creditos.filter(k => k.que === 'confirmar');
    const pagados = p.creditos.filter(k => k.que === 'pagado');
    p.pagados = pagados.length;
    /* Painita deja marcar «Pagado» sin anotar cuánta plata entró. No es lo mismo. */
    p.sinPago = pagados.some(k => k.pago === false) && !pagados.some(k => k.pago === true);
    /* Que después no conteste no borra lo que prometió; que diga que ya pagó, sí. */
    const pr = p.debe && p.contactos.find(x => x.resultado === 'promesa' || x.resultado === 'ya_pago');
    p.promesa = pr && pr.resultado === 'promesa' && esDia(pr.promete_el) ? { dia: pr.promete_el, monto: plata(pr.monto), faltan: entre(dia, pr.promete_el) } : null;
    p.busca = plano(p.nombre + ' ' + p.creditos.map(k => k.codigo).join(' '));
  }

  /** De lo que manda la base a lo que se ve: { porId, todos, total }. */
  function cuentas(datos, dia, tasa) {
    const d = datos && typeof datos === 'object' ? datos : {}, porId = {}, todos = [];
    lista(d.clientes).forEach(c => {
      if (!c || !Number.isInteger(c.id) || porId[c.id]) return;
      todos.push(porId[c.id] = Object.assign({}, c, { nombre: texto(c.nombre).trim() || 'Sin nombre', celular: digitos(c.celular), fotos: Number(c.fotos) || 0, creditos: [], contactos: [] }));
    });
    lista(d.creditos).forEach(k => { if (k && porId[k.cliente]) porId[k.cliente].creditos.push(Object.assign({}, k)); });
    lista(d.contactos).forEach(x => { if (x && porId[x.cliente]) porId[x.cliente].contactos.push(x); });
    todos.forEach(p => sumar(p, dia, tasa));
    const total = { clientes: todos.length }, suma = (l, f) => l.reduce((s, p) => s + p[f], 0);
    FILTROS.forEach(f => { if (f[0] !== 'todos') total[f[0]] = todos.filter(f[2]).length; });
    const deben = todos.filter(p => p.debe), conTope = deben.filter(p => p.tope !== null);
    ['prestado', 'abonado', 'falta'].forEach(f => { total[f] = suma(deben, f); });
    total.creditos = deben.reduce((s, p) => s + p.deben.length, 0);
    total.tope = conTope.length ? suma(conTope, 'tope') : null;
    total.sinTope = deben.length - conTope.length;
    total.sinPago = todos.filter(p => p.sinPago && !p.debe).length;
    total.conCedula = todos.filter(p => p.cc4).length;
    return { porId, todos, total };
  }

  /** Las personas de un filtro, en orden. Con algo escrito se busca en TODAS. */
  function filas(c, cual, escrito) {
    const alfabeto = (a, b) => a.nombre.localeCompare(b.nombre, 'es'), dudas = p => p.porConfirmar.reduce((s, k) => s + (k.prestado || 0), 0);
    const porPlata = (a, b) => b.falta - a.falta || (b.dias === null ? -1 : b.dias) - (a.dias === null ? -1 : a.dias) || Number(b.debe) - Number(a.debe) || alfabeto(a, b);
    const orden = {
      prometieron: (a, b) => a.promesa.dia < b.promesa.dia ? -1 : a.promesa.dia > b.promesa.dia ? 1 : porPlata(a, b),
      confirmar: (a, b) => dudas(b) - dudas(a) || alfabeto(a, b), pagaron: (a, b) => a.sinPago - b.sinPago || b.pagados - a.pagados || alfabeto(a, b) };
    const t = plano(escrito), n = digitos(escrito);
    if (!t) return c.todos.filter(filtro(cual)[2]).sort(orden[cual] || porPlata);
    if (/[a-z]/.test(t)) return c.todos.filter(p => t.split(' ').every(w => p.busca.includes(w))).sort(porPlata);
    const cel = n.length > 10 && n.startsWith('57') ? n.slice(2) : n, porCelular = c.todos.filter(p => p.celular.includes(cel));
    /* De la cédula, la lista solo trae los cuatro últimos: con eso basta para dar con la ficha. */
    if (porCelular.length || /^3\d{9}$/.test(cel) || n.length < 4) return porCelular.sort(porPlata);
    return c.todos.filter(p => p.cc4 && n.endsWith(p.cc4)).sort(porPlata);
  }

  /** De quién y de qué es una foto, por su nombre o su carpeta. null si no está claro: no se adivina. */
  function entenderFoto(ruta) {
    const r = texto(ruta).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (!/\.(jpe?g|png|webp)$/.test(r)) return null;
    const cels = new Set([...r.matchAll(/(?:^|\D)(?:57[\s_-]?)?(3\d{9})(?!\d)/g)].map(m => m[1]));
    const tipos = [['frente', 'front|frente|anverso|delante'], ['atras', 'back|atras|reverso|detras'], ['selfie', 'selfie|rostro']]
      .filter(x => new RegExp('(^|[^a-z])(' + x[1] + ')([^a-z]|$)').test(r)).map(x => x[0]);
    return cels.size === 1 && tipos.length === 1 ? { celular: [...cels][0], tipo: tipos[0] } : null;
  }

  /* =========================================================================
   * PREGUNTARLE A LA NUBE
   * El computador entra con la clave de sincronización; el celular, con la sesión
   * de Joan y por otras puertas. Todo vuelve como { ok, … } o { ok:false, motivo }.
   * ======================================================================= */
  function porque(e) {
    const x = e || {}, m = texto(x.motivo);
    if (x.sin_red || /No hubo conexión/.test(m)) return 'red';
    if (x.estado === 404 || /todavía no tiene/.test(m)) return 'sin_base';
    if (x.estado === 401 || x.estado === 403 || /venció la sesión|lista de dueños|no autorizado/i.test(m)) return 'sesion';
    return /clave de sincronización/.test(m) ? 'clave' : 'servidor';
  }
  function llamar(nombre, cuerpo) {
    let p;
    try {
      p = C.celular() ? C.sesion().rpc('panel_painita_' + nombre, cuerpo || {})
        : C.rpc('painita_' + nombre, Object.assign({ p_clave: texto(C.conexion().clave) }, cuerpo));
    } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(r => r && typeof r === 'object' && typeof r.ok === 'boolean' ? r : { ok: false, motivo: 'servidor' }, e => ({ ok: false, motivo: porque(e) }));
  }
  /** La pieza que ve y guarda fotos. La clave va en el cuerpo: las direcciones quedan escritas en los registros. */
  async function fotoAlServidor(cuerpo) {
    const cel = C.celular(), c = cel ? C.sesion().config() : C.conexion();
    const mandar = () => {
      const h = { 'Content-Type': 'application/json', apikey: c.anon };
      if (cel) h.Authorization = 'Bearer ' + texto((C.sesion().sesion() || {}).access_token);
      return C.red(texto(c.url).replace(/\/+$/, '') + '/functions/v1/painita-foto',
        { method: 'POST', headers: h, cache: 'no-store', body: JSON.stringify(cel ? cuerpo : Object.assign({ clave: texto(c.clave) }, cuerpo)) });
    };
    let r;
    try {
      r = await mandar();
      if (cel && r.status === 401) {
        renovando = renovando || Promise.resolve(C.sesion().refrescar()).finally(() => { renovando = null; });
        await renovando; r = await mandar();
      }
    } catch (e) { throw 'red'; }
    if (r.ok) return r;
    let m = '';
    try { m = texto((await r.json()).motivo); } catch (e) { /* no era de los nuestros */ }
    throw m || 'servidor';
  }

  const NO_PUDE = 'No pude preguntarle a la nube. Revisa el internet y vuelve a intentar.';
  const MENSAJES = {
    red: NO_PUDE,
    sin_nube: 'Este computador no está conectado a la nube. Se conecta en Ajustes → «Compartir con mis clientes».',
    sin_base: 'Tu nube todavía no tiene encendida la cartera de Painita. Pídele a Claude que la encienda. El resto del CRM sigue igual.',
    clave: 'La clave de sincronización de este computador no es la de la base. Pégala otra vez en Ajustes. No sigo intentando solo: con diez intentos malos la base se cierra 15 minutos para todos tus aparatos.',
    sesion: 'La sesión de este celular ya no vale. Toca «Salir», entra otra vez con tu correo y vuelve a esta pestaña.',
    no_esta: 'Eso ya no está en la cartera. Toca «↻ Actualizar».',
    servidor: 'La nube contestó algo que no entiendo. Espera un momento y vuelve a intentar; si sigue igual, muéstrale esta pantalla a Claude.'
  };
  const mensaje = m => MENSAJES[m] || MENSAJES.servidor;

  function traer() {
    if (E.pidiendo) return E.pidiendo;
    const yo = E;
    if (!C.celular() && !C.lista()) { E.estado = 'sin_nube'; pintar(); return Promise.resolve(); }
    if (!E.datos) E.estado = 'cargando';
    E.pidiendo = llamar('cartera').then(r => {
      if (yo !== E) return;                              // cambió la conexión mientras contestaba
      E.pidiendo = null;
      if (r.ok && Array.isArray(r.clientes)) { E.datos = r; E.traidoEn = C.ahora(); E.estado = 'ok'; recontar(); }
      else E.estado = r.ok ? 'servidor' : texto(r.motivo) || 'servidor';
      pintar(); pintarFicha();
    });
    pintar();
    return E.pidiendo;
  }
  function recontar() {
    E.datos.contactos = lista(E.datos.contactos);
    try { E.tasa = C.tasa(hoy()); } catch (e) { E.tasa = null; }
    E.cuentas = cuentas(E.datos, hoy(), E.tasa ? E.tasa.tope : null);
  }

  /* =========================================================================
   * LA PESTAÑA
   * ======================================================================= */
  function estilos() {
    const D = C.doc, ya = C.el('ptEstilos');
    if (ya && ya.textContent) return;
    const s = D.createElement('style');
    s.id = 'ptEstilos'; s.textContent = ESTILOS;
    (D.head || D.body).appendChild(s);
  }
  const panelDeAlla = () => { const u = texto(E.datos && E.datos.lote && E.datos.lote.panel); return /^https:\/\/[A-Za-z0-9.-]+(\/[^\s"<>]*)?$/.test(u) ? u : ''; };
  const boton = (accion, dice, clase) => '<button type="button" class="btn ' + (clase || 'btn-ghost') + ' btn-sm" onclick="' + accion + '">' + dice + '</button>';
  const enlaceAlPanel = () => panelDeAlla() ? '<a class="btn btn-ghost btn-sm" href="' + esc(panelDeAlla()) + '" target="_blank" rel="noopener noreferrer">↗ Abrir el panel de Painita</a>' : '';
  const hayCartera = () => !!(E.datos && (E.datos.lote || E.datos.clientes.length));

  function pintar() {
    if (!C) return;
    cabeza();
    if (!hayCartera()) {
      E.marco = false;
      if (E.datos && E.estado === 'ok') {
        return poner('ptCuerpo', alerta('info', '<b>Todavía no has traído la cartera de Painita.</b> ' + (C.celular() ? 'Se trae desde tu computador, en esta misma pestaña.'
          : 'Es un archivo que Claude arma con lo que hay en el panel de Painita. Antes de guardarlo ves cuántos clientes trae y cuánto te deben.<div class="pt-acciones">' + boton('CarteraPainita.abrirLote()', '⬆ Traer la cartera', 'btn-negro') + '</div>')));
      }
      return poner('ptCuerpo', E.estado === 'cargando' || E.estado === 'nada' ? '<div class="muted">Preguntándole a la nube…</div>' : alerta('warn', mensaje(E.estado)));
    }
    /* El marco se pone una vez: si se rehiciera con cada letra, el buscador perdería el cursor. */
    if (!E.marco) { E.marco = true; poner('ptCuerpo', marco()); }
    poner('ptAvisos', avisos()); poner('ptKpis', kpis());
    pintarLista();
  }
  function marco() {
    return '<div id="ptAvisos"></div><div class="kpis" id="ptKpis"></div>' +
      '<div class="card"><div class="card-h"><h3>💎 Clientes de Painita</h3><span class="tag" id="ptDeQue" role="status"></span></div>' +
      '<div class="pt-barra"><input id="ptBusca" type="search" autocomplete="off" aria-label="Buscar en Painita" placeholder="Nombre, celular o cédula…" value="' + esc(E.texto) + '" oninput="ptBuscar()"><div class="pt-filtros" id="ptFiltros"></div></div>' +
      '<div id="ptLista"></div>' +
      '<div class="pt-pie">🔒 Aquí se mira, se llama y se anota. Lo que te paguen se registra en el panel de Painita y aparece aquí la próxima vez que se traiga la cartera.</div></div>';
  }
  function cabeza() {
    const l = E.datos && E.datos.lote, pc = !C.celular(), hay = hayCartera();
    const subiendo = S && S.subiendo ? '<span class="pt-traido">📷 Subiendo fotos: ' + S.hechas + ' de ' + S.total + '</span>' + boton('CarteraPainita.parar()', 'Parar') : '';
    poner('ptCabeza', (l ? '<span class="pt-traido">Como estaba en Painita el ' + fecha(l.corte) + '</span>' : '') + '<div class="pt-acciones">' +
      (E.pidiendo ? '<span class="pt-traido">Preguntando…</span>' : boton('ptActualizar()', '↻ Actualizar')) +
      (pc && hay ? boton('CarteraPainita.abrirLote()', '⬆ Traer la cartera') + (subiendo || boton('CarteraPainita.abrirFotos()', '📷 Traer las fotos')) : '') + enlaceAlPanel() + '</div>');
  }
  function avisos() {
    const l = E.datos.lote, t = E.tasa, van = [];
    if (E.estado !== 'ok') van.push(alerta('warn', (E.estado === 'red' ? 'No pude preguntarle a la nube.' : mensaje(E.estado)) + ' Esto es lo que había a las ' + hora(enBogota(E.traidoEn)) + '.'));
    const viejos = l && esDia(l.corte) ? entre(l.corte, hoy()) : 0;
    if (viejos > VIEJOS_DIAS) van.push(alerta('warn', '<b>Estos datos son de hace ' + dias(viejos) + '</b> (' + fecha(l.corte) + '). Alguien pudo haber pagado después: trae la cartera otra vez antes de cobrar.'));
    if (t && !t.vigente) van.push(alerta('warn', 'Falta la tasa máxima de ' + MESES[Number(hoy().slice(5, 7)) - 1] + '. El tope de referencia sale con la que venció el ' + fecha(t.vencio) + '.'));
    van.push(alerta('info', '⚖️ <b>Aquí no está el saldo que muestra el panel de Painita.</b> Se trajo lo que prestaste y lo que te han abonado. Lo que se le cobra a cada persona lo dice el abogado; «Tope de referencia» es la cuenta con la tasa máxima legal del mes, no una liquidación.'));
    if (!E.cuentas.total.conCedula) van.push(alerta('info', '<b>Todavía no están las cédulas, los demás datos ni las fotos.</b> Llegan con la copia del servidor de Painita. Para cobrar ya están el celular, los créditos y los SMS.'));
    return van.join('');
  }
  function kpis() {
    const t = E.cuentas.total, r = E.tasa, k = (clase, et, nm, x) => '<div class="kpi' + clase + '"><div class="et">' + et + '</div><div class="nm">' + nm + '</div><div class="x">' + x + '</div></div>';
    const conQue = !r ? 'no cargó la tabla de tasas' : (r.vigente ? 'con la tasa máxima de ' + MESES[Number(hoy().slice(5, 7)) - 1] : 'con la tasa que venció el ' + fecha(r.vencio)) + ' · no es una liquidación' +
      (t.sinTope ? ' · sin contar ' + cuantos(t.sinTope, 'persona', 'personas') + ' sin fecha de entrega' : '');
    return k('', 'Personas que te deben', t.deben, 'de ' + cuantos(t.clientes, 'cliente', 'clientes') + ' de Painita') +
      k('', 'Les prestaste', C.COP(t.prestado), cuantos(t.creditos, 'crédito sin pagar', 'créditos sin pagar')) +
      k(' verde', 'Han abonado', C.COP(t.abonado), t.abonaron ? cuantos(t.abonaron, 'persona', 'personas') : 'nadie todavía') +
      k(' dark', 'Capital por recuperar', C.COP(t.falta), 'lo que salió de tu bolsillo') +
      k(' alert', 'Tope de referencia', t.tope === null ? '—' : '≈ ' + C.COP(Math.round(t.tope / 1e4) * 1e4), conQue);
  }

  const NOTA_DE = {
    confirmar: () => 'En Painita salen como entregados, pero no están en su cartera. Abre cada uno y contesta si le llegó la plata: con «sí» pasa a deberte; con «no», sale de aquí.',
    pagaron: t => 'Painita los tiene como pagados.' + (t.sinPago ? ' <b>De ' + t.sinPago + ' no quedó anotada la plata:</b> confírmalo en tu banco antes de ofrecerles crédito.' : '') +
      ' Para ofrecérselo hace falta el permiso de cada persona: dieron sus datos en Painita, no aquí. Eso lo mira el abogado.'
  };
  function pintarLista() {
    const t = E.cuentas.total, buscando = !!plano(E.texto), f = filtro(E.filtro), todas = filas(E.cuentas, E.filtro, E.texto), van = todas.slice(0, E.cuantas), faltan = todas.length - van.length;
    poner('ptFiltros', FILTROS.map(x => {
      const n = x[0] === 'todos' ? t.clientes : t[x[0]], on = !buscando && x[0] === f[0];
      return x[0] === 'prometieron' && !n && !on ? '' : '<button type="button" class="pt-filtro' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="ptFiltrar(\'' + x[0] + '\')">' + x[1] + ' · ' + n + '</button>';
    }).join(''));
    poner('ptDeQue', buscando ? todas.length + ' de ' + cuantos(t.clientes, 'cliente', 'clientes') : van.length + ' de ' + todas.length + ' · ' + f[3]);
    if (!van.length) return poner('ptLista', '<div class="pt-vacio">' + (buscando ? 'Nadie en Painita con «' + esc(E.texto.trim()) + '».' : 'Nadie en esta lista.') + '</div>');
    const deudores = !buscando && /^(deben|grandes|abonaron|prometieron)$/.test(f[0]);
    poner('ptLista', (!buscando && NOTA_DE[f[0]] ? '<div class="pt-nota-lista">' + NOTA_DE[f[0]](t) + '</div>' : '') +
      '<div class="pt-rueda"><table class="pt-tabla"><thead><tr>' + (deudores
        ? '<th>Cliente</th><th>Crédito</th><th>Venció</th><th class="num">Prestado</th><th class="num">Abonado</th><th class="num">Falta recuperar</th><th class="num">Tope de ref.</th><th>En Painita</th><th>Contacto</th>'
        : '<th>Cliente</th><th>En Painita</th><th class="num">Falta recuperar</th><th>Contacto</th>') + '</tr></thead><tbody>' + van.map(deudores ? filaQueDebe : filaCorta).join('') + '</tbody></table></div>' +
      '<div class="pt-tarjetas">' + van.map(tarjeta).join('') + '</div>' +
      (faltan > 0 ? '<div class="pt-mas">' + boton('ptMas()', 'Ver ' + Math.min(TANDA, faltan) + ' más') + '</div>' : ''));
  }
  /* El nombre es un botón para que se llegue con el teclado; el toque lo oye la fila. */
  const quien = p => '<button type="button" class="pt-nombre">' + esc(p.nombre) + '</button>';
  const conEspacios = c => texto(c).replace(/^(3\d{2})(\d{3})(\d{4})$/, '$1 $2 $3');      // se lee y se marca mejor; lo que no es un celular queda igual
  const celular = p => /^3\d{9}$/.test(p.celular) ? conEspacios(p.celular) : 'sin celular';
  const cedula = p => p.cc4 ? 'CC •••• ' + esc(p.cc4) : '';
  const cual = p => cedula(p) || celular(p);      // debajo del nombre: la cédula, y si no está, el celular
  const chipDias = p => p.dias === null ? '' : p.dias > 0 ? '<span class="chip pt-mora">' + dias(p.dias) + '</span>' : '<span class="chip pt-gris">' + (p.dias ? 'vence en ' + dias(-p.dias) : 'vence hoy') + '</span>';
  const antes = p => p.sinPago ? cuantos(p.pagados, 'pagado', 'pagados') + '<div class="pt-mini">sin plata anotada</div>' : p.pagados ? 'Pagó ' + p.pagados + (p.debe ? ' antes' : '') : p.debe ? 'Primer crédito' : '';
  function enPainita(p) {
    const l = [];
    if (p.debe) l.push('Debe ' + p.deben.map(k => esc(k.codigo)).join(' y '));
    p.porConfirmar.forEach(k => l.push('Por confirmar ' + esc(k.codigo) + (k.prestado ? ' · ' + C.COP(k.prestado) : ' · sin la cifra')));
    if (p.pagados) l.push(antes(p));
    return l.join('<br>') || (p.creditos.length ? 'Pidió y no se le entregó' : 'Se registró y no pidió');
  }
  const cuandoPromete = q => q.faltan > 0 ? 'en ' + dias(q.faltan) : q.faltan < 0 ? 'hace ' + dias(-q.faltan) : 'es hoy';
  function contacto(p) {
    const x = p.contactos[0], mini = t => t ? '<div class="pt-mini">' + t + '</div>' : '';
    if (p.promesa) return '<span class="chip pt-promesa">🤝 Prometió pagar el ' + fecha(p.promesa.dia) + '</span>' + mini(cuandoPromete(p.promesa));
    if (!x) return p.falta >= GRANDE ? '<span class="chip pt-llamar">📞 Para llamar</span>' + mini('sin SMS ni llamadas') : '<span class="pt-mini">Sin contactos</span>';
    if (x.medio === 'sms' && x.resultado === 'rechazado') return '<span class="chip pt-gris">🔕 No le entró el SMS</span>' + mini(esc(x.nota));
    const dia = fecha(cuando(x.cuando)), r = x.medio === 'sms' ? 'SMS' : esc(COMO[x.resultado] || 'Nota');
    return '<span class="pt-que">' + r + (dia ? ' · ' + dia : '') + '</span>' + mini(esc(x.nota));
  }
  function filaQueDebe(p) {
    const k = p.deben[0], num = (v, clase) => '<td class="num' + (clase || '') + '">' + v + '</td>';
    return '<tr onclick="ptFicha(' + p.id + ')"><td>' + quien(p) + '<div class="pt-mini">' + cual(p) + '</div></td>' +
      '<td><span class="mono">' + p.deben.map(d => esc(d.codigo)).join('<br>') + '</span><div class="pt-mini">' + (esDia(k.desembolsado_en) ? 'del ' + fecha(k.desembolsado_en) : 'sin fecha') + '</div></td>' +
      '<td>' + (fecha(p.vencio) || '—') + '<div>' + chipDias(p) + '</div></td>' + num(C.COP(p.prestado)) + num(C.COP(p.abonado), p.abonado ? '' : ' pt-cero') + num('<b>' + C.COP(p.falta) + '</b>') +
      num(p.tope === null ? '—' : C.COP(p.tope), ' pt-tope') + '<td>' + antes(p) + '</td><td>' + contacto(p) + '</td></tr>';
  }
  function filaCorta(p) {
    return '<tr onclick="ptFicha(' + p.id + ')"><td>' + quien(p) + '<div class="pt-mini">' + cual(p) + '</div></td><td>' + enPainita(p) + '</td><td class="num">' + (p.debe ? '<b>' + C.COP(p.falta) + '</b>' : '—') + '</td><td>' + contacto(p) + '</td></tr>';
  }
  function tarjeta(p) {
    return '<div class="pt-t" onclick="ptFicha(' + p.id + ')"><div class="l1">' + quien(p) + (p.debe ? '<b class="pt-falta">' + C.COP(p.falta) + '</b>' : '') + '</div>' +
      '<div class="l2">' + (p.debe ? '<span class="mono">' + p.deben.map(k => esc(k.codigo)).join(' ') + '</span>' + chipDias(p) + (p.abonado ? '<span>abonó ' + C.COP(p.abonado) + '</span>' : '') + (p.tope === null ? '' : '<span class="pt-tope">tope ' + C.COP(p.tope) + '</span>') + '<span>' + antes(p) + '</span>' : '<span>' + enPainita(p) + '</span>') + '</div>' +
      '<div class="l2"><span>' + cual(p) + '</span><span>' + contacto(p) + '</span></div></div>';
  }

  /* =========================================================================
   * LA FICHA DE UNA PERSONA
   * Abre con lo que ya se tiene. Sus datos completos y sus fotos se piden aparte.
   * ======================================================================= */
  const persona = () => F && E.cuentas ? E.cuentas.porId[F.id] : null;
  function ficha(id) {
    const p = C && E.cuentas && E.cuentas.porId[id];
    if (!p) return;
    F = { id: p.id, completa: null, pidiendo: null, conDatos: false, conFotos: false, nota: null, guardando: false };
    const cel = /^3\d{9}$/.test(p.celular) ? p.celular : '';
    C.abrirModal(p.nombre, '<div class="pt-ficha"><div class="pt-linea">' + [cedula(p), celular(p), esDia(p.desde) ? 'cliente de Painita desde el ' + fecha(p.desde) : '', p.bloqueado === true ? 'bloqueado en Painita' : ''].filter(Boolean).join(' · ') + '</div>' +
      '<div class="pt-acciones">' + (cel ? '<a class="btn btn-rojo btn-sm" href="tel:+57' + cel + '">📞 Llamar</a>' : '') + boton('ptAnotar()', '✍ Anotar la llamada', 'btn-negro') + boton('ptDatos()', '👁 Ver todos sus datos') +
      (p.fotos ? boton('ptFotos()', '📷 Fotos (' + p.fotos + ')') : '') + enlaceAlPanel() + (p.fotos ? '' : '<span class="pt-mini">Sin fotos guardadas</span>') + '</div>' +
      '<div id="ptAnota"></div><div id="ptDebe"></div><div id="ptDatos"></div><div id="ptFotos"></div>' +
      '<div class="sub-h">Sus créditos en Painita</div><div id="ptHistoria"></div><div class="sub-h">Contactos</div><div id="ptContactos"></div>' +
      '<div class="pt-linea pt-fin">Lo de Painita no cuenta para el cupo, la garantía ni los niveles de Tu Garantía. Pasar a esta persona a Tu Garantía se hace de a una, cuando lo diga el abogado y ella acepte.</div></div>');
    ['ptAnota', 'ptDatos', 'ptFotos'].forEach(x => poner(x, ''));
    pintarFicha();
  }
  function pintarFicha() {
    const p = persona();
    if (!p) return;
    poner('ptDebe', ley(p) + loQueDebe(p)); poner('ptHistoria', historia(p)); poner('ptContactos', contactos(p));
  }
  /* Cuenta como contacto lo que a la persona le llegó: un SMS que entró, o una llamada que contestó. */
  function ley(p) {
    if (!p.debe && !p.porConfirmar.length) return '';
    const x = p.contactos.find(y => (y.medio === 'sms' && y.resultado === 'enviado') || (y.medio === 'llamada' && /^(contesto|promesa|ya_pago)$/.test(texto(y.resultado))));
    let t = '';
    try { t = texto(C.ley(p.celular, x ? { cuando: x.cuando, canal: x.medio === 'sms' ? 'SMS' : 'voz' } : null)); } catch (e) { t = ''; }
    return t ? alerta('warn', '⚖️ ' + esc(t)) : '';
  }
  const casilla = (clase, et, nm) => '<div class="pt-casilla' + clase + '"><div class="et">' + et + '</div><div class="nm">' + nm + '</div></div>';
  function loQueDebe(p) {
    let h = '';
    if (p.debe) {
      h += '<div class="sub-h">Lo que debe</div><div class="pt-casillas">' + casilla('', 'Prestado' + (p.deben.length === 1 ? ' (' + esc(p.deben[0].codigo) + ')' : ''), C.COP(p.prestado)) + casilla('', 'Abonado', C.COP(p.abonado)) +
        casilla(' fuerte', 'Falta recuperar', C.COP(p.falta)) + casilla(' pt-tope', 'Tope de referencia', p.tope === null ? '—' : C.COP(p.tope)) + '</div><div class="pt-linea">' +
        p.deben.map(k => (p.deben.length > 1 ? '<b>' + esc(k.codigo) + '</b> · ' : '') + [esDia(k.desembolsado_en) ? 'Entregado el ' + fecha(k.desembolsado_en) : 'Painita no dice qué día se entregó', esDia(k.debia_pagar_en) ? 'vencía el ' + fecha(k.debia_pagar_en) : ''].filter(Boolean).join(' · ')).join('<br>') +
        (p.dias > 0 ? ' · <b>' + dias(p.dias) + ' sin pagar</b>' : '') + '. Painita solo guarda cuánto lleva abonado en total, no el día de cada abono.</div>';
      if (p.promesa) h += alerta('ok', '🤝 Prometió pagar' + (p.promesa.monto ? ' ' + C.COP(p.promesa.monto) : '') + ' el ' + fecha(p.promesa.dia) + ' (' + cuandoPromete(p.promesa) + ').');
    }
    p.porConfirmar.forEach(k => {
      const c = codigoBueno(k.codigo);
      h += '<div class="pt-duda"><b>¿Le llegó la plata de ' + esc(k.codigo) + '?</b> En Painita sale como entregado' + (k.prestado ? ' por ' + C.COP(k.prestado) : ', sin la cifra') + (esDia(k.desembolsado_en) ? ' el ' + fecha(k.desembolsado_en) : '') + ', pero no está en su cartera.' +
        (c ? '<div class="pt-acciones">' + boton("ptLlego('" + c + "',true)", 'Sí le llegó', 'btn-negro') + boton("ptLlego('" + c + "',false)", 'No le llegó') + '</div>' : '') + '</div>';
    });
    if (h) return h;
    return alerta('info', '<b>No te debe nada en Painita.</b>' + (p.pagados ? ' Pagó ' + cuantos(p.pagados, 'crédito', 'créditos') + '. Para ofrecerle uno en Tu Garantía hace falta su permiso: dio sus datos en Painita, no aquí.' : ''));
  }
  const ESTADOS = { debe: 'Debe', confirmar: 'Por confirmar', no_llego: 'No le llegó', pagado: 'Pagado' };
  function historia(p) {
    if (!p.creditos.length) return '<div class="pt-linea">Se registró y no pidió ningún crédito.</div>';
    return '<ul class="pt-lista">' + p.creditos.map(k => '<li><span class="mono">' + esc(k.codigo) + '</span> <span class="chip pt-e-' + k.que + '">' + esc(ESTADOS[k.que] || k.estado || 'Sin estado') + '</span> ' + (k.prestado ? '<b class="mono">' + C.COP(k.prestado) + '</b> ' : '') +
      '<span class="pt-mini">' + [esDia(k.desembolsado_en) ? 'entregado el ' + fecha(k.desembolsado_en) : '', esDia(k.debia_pagar_en) ? 'vencía el ' + fecha(k.debia_pagar_en) : '', k.abonado ? 'abonó ' + C.COP(k.abonado) : '', k.que === 'pagado' && k.pago === false ? 'sin plata anotada' : ''].filter(Boolean).join(' · ') + '</span></li>').join('') + '</ul>';
  }
  const COMO = { contesto: 'Contestó', no_contesto: 'No contestó', promesa: 'Prometió pagar', equivocado: 'Número equivocado', ya_pago: 'Dice que ya pagó', llego: 'Sí le llegó la plata', no_llego: 'No le llegó la plata' };
  function queFue(x) {
    if (x.medio === 'sms') return x.resultado === 'rechazado' ? 'No le entró el SMS' : 'SMS';
    const r = COMO[x.resultado];
    if (!r) return 'Nota';
    return r + (x.medio === 'nota' && x.credito ? ' de ' + x.credito : '') + (x.monto ? (x.medio === 'nota' ? ': ' : ' ') + C.COP(x.monto) : '') + (x.resultado === 'promesa' && esDia(x.promete_el) ? ' el ' + fecha(x.promete_el) : '');
  }
  function contactos(p) {
    if (!p.contactos.length) return '<div class="pt-linea">Nadie le ha escrito ni llamado desde aquí.</div>';
    return '<ul class="pt-lista">' + p.contactos.map(x => '<li><span class="pt-cuando">' + fechaHora(x.cuando) + '</span> <span class="pt-dice"><b>' + esc(queFue(x)) + '</b>' + (x.nota ? ' · ' + esc(x.nota) : '') + '</span>' +
      (x.origen === 'crm' && Number.isInteger(x.id) ? '<button type="button" class="pt-quitar" onclick="ptBorrarNota(' + x.id + ')">Quitar</button>' : '') + '</li>').join('') + '</ul>';
  }

  /* ---------------------------------------------------------- todos sus datos */
  const GRUPOS = [
    ['Su documento', { tipo_documento: 'Tipo de documento', expedida_el: 'Expedida el', expedida_en: 'Expedida en', nacio_el: 'Nació el', genero: 'Género', estado_civil: 'Estado civil', estudios: 'Estudios' }],
    ['Dónde vive', { departamento: 'Departamento', ciudad: 'Ciudad', localidad: 'Localidad', barrio: 'Barrio', direccion: 'Dirección' }],
    ['De qué vive', { ocupacion: 'Ocupación', empresa: 'Empresa', ingresos: 'Ingresos', cada_cuanto_le_pagan: 'Cada cuánto le pagan' }],
    ['Dónde recibe la plata', { banco: 'Banco', tipo_de_cuenta: 'Tipo de cuenta', numero_de_cuenta: 'Número de cuenta' }]];
  const enPalabras = k => { const t = texto(k).replace(/_/g, ' ').replace(/\bpainita\b/g, 'Painita').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  const dice = (k, v) => v === true ? 'Sí' : v === false ? 'No' : typeof v === 'number' && /^(ingresos|pidi|valor)/.test(k) ? C.COP(v) : /^\d{4}-\d{2}-\d{2}$/.test(texto(v)) ? fecha(v) || v : typeof v === 'object' ? JSON.stringify(v) : v;
  const tieneAlgo = v => v !== null && v !== undefined && texto(v).trim() !== '';
  function todosSusDatos(x) {
    const d = Object.assign({}, x.datos), bloque = (titulo, l) => l.length ? '<div class="pt-grupo"><h4>' + esc(titulo) + '</h4><dl>' + l.map(y => '<dt>' + esc(y[0]) + '</dt><dd>' + esc(y[1]) + '</dd>').join('') + '</dl></div>' : '';
    let h = bloque('Quién es', [['Cédula', x.cedula], ['Celular', conEspacios(x.celular)], ['Correo', x.correo]].filter(y => tieneAlgo(y[1])));
    const solo = !x.cedula && !Object.keys(d).some(k => tieneAlgo(d[k])) && !lista(x.referencias).length;
    GRUPOS.forEach(g => {
      h += bloque(g[0], Object.keys(g[1]).filter(k => tieneAlgo(d[k])).map(k => [g[1][k], dice(k, d[k])]));
      Object.keys(g[1]).forEach(k => { delete d[k]; });
    });
    /* Lo que nadie previó también se muestra: esconderlo sería decir que no está. */
    h += bloque('En Painita', Object.keys(d).filter(k => tieneAlgo(d[k])).map(k => [enPalabras(k), dice(k, d[k])]));
    lista(x.creditos).forEach(k => { const y = Object.assign({}, k && k.datos); h += bloque('Crédito ' + texto(k && k.codigo), Object.keys(y).filter(z => tieneAlgo(y[z])).map(z => [enPalabras(z), dice(z, y[z])])); });
    if (lista(x.referencias).length) {
      h += '<div class="pt-grupo pt-ancho"><h4>Sus referencias</h4><div class="pt-linea">A las referencias no se les puede llamar ni escribir para cobrar (Ley 2300, artículo 4).</div><ul class="pt-lista">' +
        x.referencias.map(r => '<li>' + [r && r.nombre, r && r.parentesco, r && conEspacios(r.celular)].filter(tieneAlgo).map(esc).join(' · ') + '</li>').join('') + '</ul></div>';
    }
    return '<div class="sub-h">Todos sus datos</div>' + (!E.cuentas.total.conCedula ? '<div class="pt-linea">Por ahora esto es lo que hay. La cédula, la dirección, el banco, las referencias y las fotos llegan con la copia del servidor de Painita.</div>' : solo ? '<div class="pt-linea">No terminó el registro en Painita: esto es todo lo que dejó.</div>' : '') + '<div class="pt-grupos">' + h + '</div>';
  }
  function traerFicha(f) {
    if (f.completa) return Promise.resolve(f.completa);
    if (!f.pidiendo) f.pidiendo = llamar('ficha', { p_cliente: f.id }).then(r => { f.pidiendo = null; if (r.ok && r.ficha) return (f.completa = r.ficha); throw r.ok ? 'servidor' : r.motivo; });
    return f.pidiendo;
  }
  /* Lo que llega se pone solo si esa ficha sigue abierta (F === f): los datos de una
     persona no pueden caer en la de otra. */
  function datos() {
    const f = F;
    if (!f) return;
    if (f.conDatos) { f.conDatos = false; return poner('ptDatos', ''); }
    poner('ptDatos', '<div class="muted">Trayendo sus datos…</div>');
    return traerFicha(f).then(x => { if (F === f) { f.conDatos = true; poner('ptDatos', todosSusDatos(x)); } }, m => { if (F === f) poner('ptDatos', alerta('warn', mensaje(m))); });
  }

  /* ----------------------------------------------------------------- las fotos */
  const TIPOS = { frente: 'Cédula, por delante', atras: 'Cédula, por detrás', selfie: 'Selfie' };
  const NO_LLEGO = { red: 'no llegó: revisa el internet. Si nunca has visto una, pídele a Claude que encienda las fotos', clave: 'no llegó: la clave de este computador no es la de la base', sin_sesion: 'no llegó: entra otra vez con tu correo', no_esta: 'no se pudo ver: ya no está guardada', no_es_foto: 'llegó un archivo que no es una foto: no se muestra' };
  /* 23-dic-2026 — cada foto llega como archivo y pasa por la misma reja que las demás del CRM
     (fotoSegura, dentro de C.fotoDeArchivo): lo que no es una foto no se pinta y se dice. */
  function fotos() {
    const f = F;
    if (!f) return;
    if (f.conFotos) { f.conFotos = false; return poner('ptFotos', ''); }
    f.conFotos = true;
    poner('ptFotos', '<div class="muted">Trayendo las fotos…</div>');
    const sigue = () => F === f && f.conFotos;
    return traerFicha(f).then(x => {
      const l = lista(x.fotos).filter(y => y && Number.isInteger(y.id)), van = [];
      const pinta = () => { if (sigue()) poner('ptFotos', '<div class="sub-h">Sus fotos</div><div class="pt-fotos">' + l.map((y, i) => {
        const que = TIPOS[y.tipo] || 'Foto', v = van[i];
        return '<figure>' + (v && v.url ? '<a ' + C.tocarFoto() + '><img src="' + esc(v.url) + '" alt="' + que + '"></a>' : '') + '<figcaption>' + que + (v && v.url ? '' : v ? ': ' + (NO_LLEGO[v.mal] || 'no se pudo ver') : ': trayendo…') + '</figcaption></figure>';
      }).join('') + '</div>'); };
      pinta();
      return Promise.all(l.map((y, i) => fotoAlServidor({ accion: 'ver', foto: y.id }).then(r => r.blob()).then(b => C.fotoDeArchivo(b)).then(url => { van[i] = { url }; }).catch(m => { van[i] = { mal: texto(m) }; }).then(pinta)));
    }, m => { if (F === f) { f.conFotos = false; poner('ptFotos', alerta('warn', mensaje(m))); } });
  }

  /* =========================================================================
   * ANOTAR
   * ======================================================================= */
  const OPCIONES = [['contesto', 'Contestó'], ['no_contesto', 'No contestó'], ['promesa', 'Prometió pagar'], ['ya_pago', 'Dice que ya pagó'], ['equivocado', 'Número equivocado'], ['nota', 'Solo una nota']];
  const POR_QUE_NO = { larga: 'La nota es muy larga: caben 500 letras.', fecha: 'Escoge qué día, de hoy en adelante y a menos de un año.', monto: 'Escribe cuánta plata, en números.', datos: 'La base no aceptó esta nota. Toca «↻ Actualizar» y vuelve a intentar.' };
  function anotar() { if (F && !F.guardando) { F.nota = { que: '', credito: '', nota: '', dia: '', monto: '' }; pintarNota(); } }
  function llego(codigo, si) {
    const p = persona(), k = p && p.porConfirmar.find(x => x.codigo === codigo);
    if (!k || F.guardando) return;
    F.nota = { que: si ? 'llego' : 'no_llego', credito: k.codigo, nota: '', dia: '', monto: si && k.prestado ? k.prestado.toLocaleString('es-CO') : '' };
    pintarNota();
  }
  function elegir(que) { if (F && F.nota && !F.guardando) { leerNota(); F.nota.que = que; pintarNota(); } }
  function noAnotar() { if (F && !F.guardando) { F.nota = null; poner('ptAnota', ''); } }
  /* Lo escrito se guarda antes de volver a pintar: cambiar de respuesta no borra la nota. */
  function leerNota() {
    const n = F.nota;
    n.nota = valor('ptNota');
    if (n.que === 'promesa') n.dia = valor('ptFecha');
    if (n.que === 'promesa' || n.que === 'llego') n.monto = valor('ptMonto');
  }
  function pintarNota() {
    const n = F.nota, deLlamada = !/llego$/.test(n.que), h = hoy(), tope = new Date(Date.parse(h) + 366 * 864e5).toISOString().slice(0, 10);
    poner('ptAnota', '<div class="pt-forma"><b>' + (deLlamada ? '¿Qué pasó en la llamada?' : n.que === 'llego' ? 'Sí le llegó la plata de ' + esc(n.credito) : 'No le llegó la plata de ' + esc(n.credito)) + '</b>' +
      (deLlamada ? '<div class="pt-filtros">' + OPCIONES.map(o => '<button type="button" class="pt-filtro' + (n.que === o[0] ? ' on' : '') + '" aria-pressed="' + (n.que === o[0]) + '" onclick="ptElegir(\'' + o[0] + '\')">' + o[1] + '</button>').join('') + '</div>' : '') +
      (n.que === 'promesa' ? '<label>¿Qué día paga?<input type="date" id="ptFecha" min="' + h + '" max="' + tope + '" value="' + esc(n.dia) + '"></label>' : '') +
      (n.que === 'promesa' || n.que === 'llego' ? '<label>' + (n.que === 'llego' ? '¿Cuánta plata le llegó?' : '¿Cuánto? (si lo dijo)') + '<input type="text" inputmode="numeric" autocomplete="off" id="ptMonto" placeholder="500.000" value="' + esc(n.monto) + '"></label>' : '') +
      '<label>Nota' + (n.que === 'nota' ? '' : ' (si quieres)') + '<textarea id="ptNota" rows="2" maxlength="500">' + esc(n.nota) + '</textarea></label><div id="ptNotaMal" role="alert"></div>' +
      '<div class="pt-acciones">' + boton('ptGuardarNota()', 'Guardar', 'btn-rojo') + boton('ptNoAnotar()', 'No anotar') + '</div></div>');
    poner('ptNotaMal', '');
  }
  function guardarNota() {
    const f = F, p = persona();
    if (!f || !p || !f.nota || f.guardando) return;
    leerNota();
    const n = f.nota, mal = t => poner('ptNotaMal', alerta('mal', t)), monto = Number(digitos(n.monto.replace(/[.,]\d{1,2}$/, ''))), h = hoy();
    if (!n.que) return mal('Escoge qué pasó.');
    if (n.que === 'nota' && !n.nota) return mal('Escribe la nota.');
    if (n.que === 'promesa' && !esDia(n.dia)) return mal('¿Qué día prometió pagar? Escoge la fecha.');
    if (n.que === 'promesa' && (n.dia < h || entre(h, n.dia) > 366)) return mal(POR_QUE_NO.fecha);
    if (n.que === 'llego' && !monto) return mal('Escribe cuánta plata le llegó.');
    const conMonto = monto > 0 && /^(promesa|llego)$/.test(n.que);
    if (conMonto && monto < 1000) return mal('¿' + C.COP(monto) + '? Escribe la cifra completa: por ejemplo, 500.000.');
    const llamada = !/^(nota|llego|no_llego)$/.test(n.que), credito = n.credito || (llamada && p.debe ? p.deben[0].codigo : ''), va = { medio: llamada ? 'llamada' : 'nota' };
    if (n.que !== 'nota') va.resultado = n.que;
    if (credito) va.credito = credito;
    if (n.que === 'promesa') va.promete_el = n.dia;
    if (conMonto) va.monto = monto;
    if (n.nota) va.nota = n.nota;
    f.guardando = true;
    poner('ptNotaMal', '<div class="muted">Guardando…</div>');
    return llamar('anotar', { p_cliente: f.id, p_nota: va }).then(r => {
      f.guardando = false;
      if (r.ok && r.contacto) {
        E.datos.contactos.push(r.contacto); recontar(); pintar();
        if (F === f) { f.nota = null; poner('ptAnota', alerta('ok', '✓ Anotado: ' + esc(queFue(r.contacto)) + '.')); pintarFicha(); }
        return;
      }
      const porQue = r.motivo === 'red' ? 'No hubo respuesta de la nube, así que no sé si quedó. Toca «↻ Actualizar» y mira en sus contactos antes de repetirla.' : POR_QUE_NO[r.motivo] || mensaje(r.motivo);
      if (F === f) return poner('ptNotaMal', alerta('mal', porQue + (r.motivo === 'red' ? '<div class="pt-acciones">' + boton('ptActualizar()', '↻ Actualizar') + '</div>' : '')));
      C.avisar('La nota de ' + p.nombre + ' no se pudo confirmar. ' + porQue.replace(/<[^>]+>/g, ''));
    });
  }
  function borrarNota(id) {
    const p = persona(), x = p && p.contactos.find(y => y.id === id && y.origen === 'crm');
    if (!x || F.guardando || !C.preguntar('¿Quitar «' + queFue(x) + '» del ' + fechaHora(x.cuando) + '?')) return;
    const f = F;
    f.guardando = true;
    return llamar('borrar_nota', { p_id: id }).then(r => {
      f.guardando = false;
      if (!r.ok && r.motivo !== 'no_esta') return C.avisar('No la pude quitar. ' + mensaje(r.motivo).replace(/<[^>]+>/g, ''));
      E.datos.contactos = E.datos.contactos.filter(y => y.id !== id);
      recontar(); pintar(); pintarFicha();
    });
  }

  /* =========================================================================
   * TRAER LA CARTERA (en el computador). Primero se mira; se guarda con el sí de Joan.
   * ======================================================================= */
  const CUENTA = [['clientes', 'Clientes'], ['con_cedula', 'Con la cédula'], ['con_fotos', 'Con fotos'], ['creditos', 'Créditos'], ['deben', 'Personas que te deben'], ['prestado', 'Les prestaste', 1], ['abonado', 'Han abonado', 1],
    ['falta', 'Capital por recuperar', 1], ['por_confirmar', 'Por confirmar'], ['pagaron_y_no_deben', 'Pagaron y no deben'], ['sms', 'SMS']];
  const DONDE = { clientes: 'los clientes', creditos: 'los créditos', contactos: 'los contactos', corte: 'la fecha de corte', panel: 'la dirección del panel' };
  function abrirLote() {
    if (!C || C.celular()) return;
    L = { lote: null, guardando: false };
    C.abrirModal('Traer la cartera de Painita', '<div class="pt-ficha"><div class="pt-linea">Escoge el archivo que armó Claude. Primero ves qué cambia; no se guarda nada hasta que digas que sí.</div>' +
      '<label class="pt-archivo">El archivo de la cartera<input type="file" accept=".json,application/json" onchange="CarteraPainita.leerLote(this)"></label><div id="ptLote"></div></div>');
    poner('ptLote', '');
  }
  function porQueNoEntra(r) {
    const d = DONDE[r.donde] || 'el archivo', renglon = r.fila ? ', en el renglón ' + r.fila : '';
    const m = { viejo: 'Es más viejo que lo que hay: ya está la del ' + fecha(r.ultimo) + '.', futuro: 'La fecha de corte todavía no ha llegado.', vacio: 'No trae clientes.', repetidos: 'Hay algo dos veces en ' + d + '.', datos: 'Algo no está bien en ' + d + renglon + '.',
      sin_cliente: 'En ' + d + renglon + ', hay algo de una persona que no viene en la lista.', sin_credito: 'En ' + d + renglon + ', nombra un crédito que no existe.', formato: 'Ese archivo no es una cartera de Painita.' }[r.motivo];
    return (m || mensaje(r.motivo)) + ' No se guardó nada.';
  }
  async function leerLote(inp) {
    const l = L, archivo = inp && inp.files && inp.files[0];
    if (!l || !archivo || l.guardando) return;
    l.lote = null;
    let x = null;
    try { x = JSON.parse(await C.leer(archivo)); } catch (e) { x = null; }
    try { inp.value = ''; } catch (e) { /* da igual: es para poder escoger el mismo otra vez */ }
    if (L !== l) return;
    if (!x || x.formato !== 'painita-1' || !Array.isArray(x.clientes)) return poner('ptLote', alerta('mal', 'Ese archivo no es una cartera de Painita. No se guardó nada.'));
    poner('ptLote', '<div class="muted">Mirando qué cambia…</div>');
    const r = await llamar('lote', { p_lote: x, p_guardar: false });
    if (L !== l) return;
    if (!r.ok) return poner('ptLote', alerta('mal', porQueNoEntra(r)));
    l.lote = x; l.cambio = r;
    pintarLote('');
  }
  function pintarLote(aviso) {
    const r = L.cambio, a = r.antes || {}, d = r.despues || {}, n = r.no_vinieron || {}, pinta = (c, v) => c[2] ? C.COP(v) : (Number(v) || 0).toLocaleString('es-CO');
    const seQuedan = [n.clientes ? cuantos(n.clientes, 'cliente', 'clientes') : '', n.creditos ? cuantos(n.creditos, 'crédito', 'créditos') : ''].filter(Boolean).join(' y '), uno = (n.clientes || 0) + (n.creditos || 0) === 1;
    poner('ptLote', '<div class="sub-h">Painita al ' + fecha(L.lote.corte) + '</div><div class="pt-rueda"><table class="pt-cambio"><thead><tr><th></th><th class="num">Ahora</th><th class="num">Quedaría</th></tr></thead><tbody>' +
      CUENTA.map(c => '<tr' + (Number(a[c[0]]) !== Number(d[c[0]]) ? ' class="cambia"' : '') + '><td>' + c[1] + '</td><td class="num">' + pinta(c, a[c[0]]) + '</td><td class="num">' + pinta(c, d[c[0]]) + '</td></tr>').join('') + '</tbody></table></div>' +
      (seQuedan ? '<div class="pt-linea">' + seQuedan + (uno ? ' que ya estaba no viene en este archivo: se queda como estaba.' : ' que ya estaban no vienen en este archivo: se quedan como estaban.') + '</div>' : '') + aviso + '<div class="pt-acciones">' + boton('CarteraPainita.guardarLote()', 'Sí, guardarla', 'btn-rojo') + '</div>');
  }
  async function guardarLote() {
    const l = L;
    if (!l || !l.lote || l.guardando) return;
    l.guardando = true;
    pintarLote('<div class="muted">Guardando…</div>');
    const r = await llamar('lote', { p_lote: l.lote, p_guardar: true });
    l.guardando = false;
    if (r.ok) {
      if (L === l) { poner('ptLote', alerta('ok', '✓ Quedó guardada la cartera del ' + fecha(l.lote.corte) + '.')); l.lote = null; }
      return traer();
    }
    if (L !== l) return C.avisar('La cartera de Painita no se pudo confirmar. Ábrela otra vez y mira qué fecha dice.');
    if (r.motivo !== 'red') { l.lote = null; return poner('ptLote', alerta('mal', porQueNoEntra(r))); }
    pintarLote(alerta('mal', 'No hubo respuesta de la nube: no sé si quedó. Puedes tocar «Sí, guardarla» otra vez: guardar la misma cartera no repite a nadie.'));
  }

  /* =========================================================================
   * TRAER LAS FOTOS (en el computador). De a tres, achicadas y en JPG. Se puede
   * parar y seguir otro día: subir la misma dos veces deja una sola.
   * ======================================================================= */
  function abrirFotos() {
    if (!C || C.celular() || !E.cuentas) return;
    if (!S || !S.subiendo) S = { plan: null, subiendo: false, hechas: 0, total: 0, malas: [], parar: '' };
    C.abrirModal('Traer las fotos de Painita', '<div class="pt-ficha"><div class="pt-linea">Cada archivo tiene que decir de quién es (el celular) y qué es (frente, atras o selfie), en su nombre o en su carpeta. Por ejemplo: <span class="mono">3990000000/frente.jpg</span>.</div>' +
      '<label class="pt-archivo">Una carpeta entera<input type="file" webkitdirectory multiple onchange="CarteraPainita.escogerFotos(this)"></label><label class="pt-archivo">O las fotos sueltas<input type="file" multiple accept="image/jpeg,image/png,image/webp" onchange="CarteraPainita.escogerFotos(this)"></label><div id="ptTraerFotos"></div></div>');
    pintarFotos();
  }
  function escogerFotos(inp) {
    if (!S || S.subiendo || !inp) return;
    const porCelular = {}, plan = { van: [], yaTienen: 0, noEstan: 0, repetidas: 0, noEntendi: [] }, vistas = new Set();
    E.cuentas.todos.forEach(p => { porCelular[p.celular] = p; });
    Array.from(inp.files || []).forEach(a => {
      const ruta = texto(a.webkitRelativePath) || texto(a.name), e = entenderFoto(ruta), p = e && porCelular[e.celular];
      if (!e) plan.noEntendi.push(texto(a.name));
      else if (!p) plan.noEstan++;
      else if (p.fotos >= 3) plan.yaTienen++;
      else if (vistas.has(e.celular + e.tipo)) plan.repetidas++;
      else { vistas.add(e.celular + e.tipo); plan.van.push({ archivo: a, ruta, celular: e.celular, tipo: e.tipo }); }
    });
    plan.personas = new Set(plan.van.map(x => x.celular)).size;
    Object.assign(S, { plan, hechas: 0, malas: [], parar: '' });
    pintarFotos();
  }
  const algunos = l => l.slice(0, 8).map(esc).join(', ') + (l.length > 8 ? ' y ' + (l.length - 8) + ' más' : '');
  function pintarFotos() {
    const p = S && S.plan, l = [];
    if (!p) return poner('ptTraerFotos', '');
    const n = p.van.length;
    if (S.subiendo) return poner('ptTraerFotos', '<div class="pt-linea" role="status">Subiendo: ' + S.hechas + ' de ' + S.total + '. Puedes cerrar este cuadro; no cierres la página.</div><div class="pt-acciones">' + boton('CarteraPainita.parar()', 'Parar') + '</div>');
    if (S.hechas || S.malas.length || S.parar) {
      l.push(alerta(S.parar || S.malas.length ? 'warn' : 'ok', (S.hechas === 1 ? 'Quedó 1 foto guardada.' : 'Quedaron ' + S.hechas + ' fotos guardadas.') +
        ({ clave: ' Paré: ' + MENSAJES.clave, red: ' Paré porque se cayó el internet. Cuando vuelva, escoge la carpeta otra vez.', joan: ' Paraste. Para seguir, escoge la carpeta otra vez.' }[S.parar] || '') +
        (S.malas.length ? '<br>' + S.malas.length + ' no se ' + (S.malas.length === 1 ? 'pudo' : 'pudieron') + ' subir: ' + algunos(S.malas) + '.' : '')));
      return poner('ptTraerFotos', l.join(''));
    }
    l.push('<b>' + (n ? cuantos(n, 'foto', 'fotos') + ' de ' + cuantos(p.personas, 'persona', 'personas') : 'Ninguna foto para subir') + '.</b>');
    if (p.yaTienen) l.push(p.yaTienen + ' se ' + (p.yaTienen === 1 ? 'salta' : 'saltan') + ': esa gente ya tiene sus tres fotos.');
    if (p.noEstan) l.push(p.noEstan + ' de alguien que no está en la cartera.');
    if (p.repetidas) l.push(cuantos(p.repetidas, 'repetida', 'repetidas') + ': se sube la primera de cada una.');
    if (p.noEntendi.length) l.push(p.noEntendi.length + ' que no entendí: ' + algunos(p.noEntendi) + '.');
    poner('ptTraerFotos', '<div class="pt-linea">' + l.join('<br>') + '</div>' + (n ? '<div class="pt-acciones">' + boton('CarteraPainita.subirFotos()', 'Subir ' + cuantos(n, 'foto', 'fotos'), 'btn-rojo') + '</div>' : ''));
  }
  async function subirFotos() {
    const s = S;
    if (!s || !s.plan || !s.plan.van.length || s.subiendo) return;
    const cola = s.plan.van.slice();
    let sinRed = 0;
    Object.assign(s, { subiendo: true, hechas: 0, total: cola.length, malas: [], parar: '' });
    const avance = () => { cabeza(); pintarFotos(); };
    async function una(x) {
      let imagen;
      try { imagen = texto(await (api.achicar || C.achicar)(x.archivo)).replace(/^data:[^,]*,/, ''); } catch (e) { s.malas.push(x.ruta); return; }
      for (let vez = 1; !s.parar; vez++) {
        try { await fotoAlServidor({ accion: 'subir', celular: x.celular, tipo: x.tipo, imagen }); s.hechas++; sinRed = 0; return; } catch (m) {
          if (m === 'clave') { s.parar = 'clave'; return; }
          if (vez >= 3 || !/^(red|base|servidor)$/.test(m)) {
            s.malas.push(x.ruta);
            if (m === 'red' && ++sinRed >= SIN_RED_SEGUIDAS) s.parar = 'red';
            return;
          }
          await esperar(1500 * vez);
        }
      }
    }
    async function obrero() { while (cola.length && !s.parar) { await una(cola.shift()); avance(); } }
    avance();
    await Promise.all(Array.from({ length: A_LA_VEZ }, obrero));
    s.subiendo = false;
    avance();
    return traer();
  }
  function parar() { if (S && S.subiendo) S.parar = 'joan'; }

  /* =========================================================================
   * LO QUE LLAMA crm.html
   * ======================================================================= */
  function configurar(prestado) { C = prestado; }
  function conexionCambio() { if (C) E = nuevo(); }
  function abrir() {
    if (!C) return;
    estilos();
    if (E.estado === 'clave' || (E.estado === 'ok' && C.ahora() - E.traidoEn < FRESCO_MS)) return pintar();
    return traer();
  }
  function actualizar() { if (C) return traer(); }
  /* 25-dic-2026 — para llegar con un nombre ya escrito en otra parte del CRM. Se llama antes de
     abrir la pestaña: si la cartera no ha llegado, lo escrito la espera. */
  function buscarA(que) {
    if (!C) return;
    E.texto = texto(que).trim(); E.cuantas = TANDA;
    const e = C.el('ptBusca'); if (e) e.value = E.texto;
  }
  function filtrar(k) {
    if (!C || !E.cuentas) return;
    E.filtro = filtro(k)[0]; E.texto = ''; E.cuantas = TANDA;
    const e = C.el('ptBusca'); if (e) e.value = '';
    pintarLista();
  }
  function buscar() { if (C && E.cuentas) { E.texto = valor('ptBusca'); E.cuantas = TANDA; pintarLista(); } }
  function masFilas() { if (C && E.cuentas) { E.cuantas += TANDA; pintarLista(); } }
  /* Se cerró el cuadro: las fotos se sueltan. Las que se están SUBIENDO siguen. */
  function alCerrar() { F = null; L = null; }

  const V = '#v-painita ', M = '.pt-ficha ';
  const ESTILOS = [
    V + '.ph>div:first-child{flex:1 1 360px;max-width:620px}#ptCabeza{display:flex;flex-direction:column;align-items:flex-end;gap:8px;margin-left:auto}.pt-traido{font-size:12px;color:var(--gris)}',
    '.pt-acciones{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}#ptCabeza .pt-acciones{margin-top:0;justify-content:flex-end}.pt-acciones a.btn{text-decoration:none}',
    '.pt-barra{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 18px;border-bottom:1px solid var(--linea)}',
    '.pt-barra input{flex:1 1 240px;max-width:340px;padding:9px 12px;border-radius:9px;border:1px solid var(--linea);font:inherit;font-size:14px;background:var(--papel-2);color:var(--tinta)}',
    '.pt-filtros{display:flex;flex-wrap:wrap;gap:8px}',
    '.pt-filtro{font:inherit;font-size:12.5px;font-weight:700;padding:7px 12px;border-radius:999px;border:1px solid var(--linea);background:var(--papel);color:var(--tinta-2);cursor:pointer}.pt-filtro.on{background:var(--laca);color:var(--blanco-laca);border-color:var(--laca)}',
    '.pt-rueda{overflow-x:auto}.pt-tabla th,.pt-tabla td{padding-left:12px;padding-right:12px}.pt-tabla td:nth-child(n+2):not(:last-child){white-space:nowrap}.pt-tabla tbody tr{cursor:pointer}.pt-tabla tbody tr:hover td{background:var(--papel-2)}',
    V + '.num,' + M + '.num{text-align:right;white-space:nowrap}' + V + 'th.num,' + M + 'th.num{font-family:inherit}' + V + 'td.num,' + M + 'td.num{font-size:13px}' + V + '.pt-cero{color:var(--gris-claro)}' + V + '.pt-tope,' + M + '.pt-tope .nm{color:var(--amarillo-tinta)}',
    '.pt-nombre{font:inherit;font-weight:700;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer}',
    '.pt-mini{font-size:11.5px;color:var(--gris-claro);margin-top:3px}.pt-que{font-size:12.5px;color:var(--tinta-2);font-weight:600}',
    '.chip.pt-mora,.chip.pt-e-debe{background:var(--rojo-tinte);color:var(--rojo-osc)}.chip.pt-mora{margin-top:4px}.chip.pt-llamar{background:var(--azul-tinte);color:var(--azul-osc)}.chip.pt-promesa,.chip.pt-e-confirmar{background:var(--ambar-tinte);color:var(--ambar)}',
    '.chip.pt-gris,.chip.pt-e-pagado,.chip.pt-e-otro,.chip.pt-e-no_llego{background:var(--neutro-1);color:var(--tinta-2)}',
    '.pt-pie,.pt-nota-lista{padding:12px 18px;font-size:12.5px;color:var(--gris);line-height:1.5;background:var(--papel-2)}.pt-nota-lista{border-bottom:1px solid var(--linea)}.pt-vacio{padding:26px 18px;color:var(--gris)}.pt-mas{padding:14px 18px;text-align:center}',
    '.pt-tarjetas{display:none}.pt-t{padding:12px 14px;border-bottom:1px solid var(--linea-2);cursor:pointer}.pt-t .l1{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.pt-t .l1 .pt-nombre{font-size:15px}',
    ".pt-t .pt-falta{font-family:'JetBrains Mono',monospace;font-size:15px;white-space:nowrap}.pt-t .l2{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12.5px;color:var(--gris);margin-top:5px;align-items:center}.pt-t .chip.pt-mora{margin-top:0}.pt-t .pt-mini{display:inline;margin:0 0 0 6px}",
    '.modal-card:has(.pt-ficha){max-width:780px}.pt-linea{font-size:13px;color:var(--gris);line-height:1.5}.pt-fin{margin-top:18px;border-top:1px solid var(--linea);padding-top:14px}#ptAnota{margin-top:14px}#ptDebe{margin-top:20px}#ptDatos:not(:empty),#ptFotos:not(:empty){margin-top:20px}',
    '.pt-casillas{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:10px}.pt-casilla{background:var(--papel-2);border:1px solid var(--linea);border-radius:10px;padding:10px 12px}.pt-casilla .et{font-size:11px;color:var(--gris);font-weight:700}',
    ".pt-casilla .nm{font-family:'JetBrains Mono',monospace;font-weight:700;font-size:16px;margin-top:4px}.pt-casilla.fuerte{background:var(--laca);border-color:var(--laca)}.pt-casilla.fuerte .et{color:rgba(var(--blanco-laca-rgb),.7)}.pt-casilla.fuerte .nm{color:var(--blanco-laca)}",
    '.pt-duda{background:var(--ambar-tinte);border:1px solid var(--ambar-medio);border-radius:12px;padding:12px 14px;font-size:13.5px;line-height:1.5;margin:10px 0}',
    '.pt-lista{list-style:none;margin:0;padding:0;font-size:13.5px}.pt-lista li{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--linea-2)}.pt-lista .pt-mini{margin-top:0}',
    ".pt-cuando{font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--gris)}.pt-dice{flex:1 1 220px;overflow-wrap:anywhere}.pt-quitar{font:inherit;font-size:12px;color:var(--gris);background:none;border:0;padding:4px 6px;text-decoration:underline;cursor:pointer}",
    '.pt-forma{border:1.5px solid var(--laca);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px}.pt-forma label,.pt-archivo{display:flex;flex-direction:column;gap:5px;font-size:12.5px;font-weight:700;color:var(--tinta-2)}',
    '.pt-forma input,.pt-forma textarea{font:inherit;font-size:16px;font-weight:400;padding:9px 11px;border:1px solid var(--linea);border-radius:9px;background:var(--papel);color:var(--tinta);width:100%}.pt-archivo{margin-top:12px}',
    '.pt-grupos{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}.pt-grupo{border:1px solid var(--linea);border-radius:10px;padding:10px 12px}.pt-ancho{grid-column:1/-1}.pt-grupo h4{font-size:12px;font-weight:800;margin:0 0 6px}',
    '.pt-grupo dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0;font-size:13px}.pt-grupo dt{color:var(--gris)}.pt-grupo dd{margin:0;text-align:right;overflow-wrap:anywhere}',
    '.pt-fotos{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:start}.pt-fotos figure{margin:0}.pt-fotos img{width:100%;border-radius:10px;border:1px solid var(--linea);display:block}.pt-fotos figcaption{font-size:12.5px;color:var(--gris);margin-top:5px}',
    '.pt-cambio tr.cambia td{font-weight:700}#ptLote,#ptTraerFotos{margin-top:14px}',
    '@media(max-width:880px){#v-painita .pt-tabla{display:none}.pt-tarjetas{display:block}#ptCabeza{align-items:flex-start;margin-left:0}#ptCabeza .pt-acciones{justify-content:flex-start}#ptKpis .kpi:last-child{grid-column:1/-1}.pt-barra input{max-width:none;flex:1 1 100%;font-size:16px}.pt-casillas{grid-template-columns:repeat(2,1fr)}.pt-cambio{min-width:0}}'
  ].join('\n');

  const api = { configurar, conexionCambio, abrir, actualizar, filtrar, buscar, buscarA, masFilas, alCerrar, ficha, datos, fotos, anotar, elegir, llego, noAnotar, guardarNota, borrarNota,
    abrirLote, leerLote, guardarLote, abrirFotos, escogerFotos, subirFotos, parar, cuentas, filas, entenderFoto };
  return api;
});
