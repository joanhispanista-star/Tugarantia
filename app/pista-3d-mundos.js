/* ============================================================================
 * LOS NUEVE MUNDOS DE LA PISTA, EN 3D — 26-dic-2026
 *
 * Los circuitos, los colores, la forma de cada isla y el orden de las cosas NO
 * están aquí: salen de app/pista-niveles.js. Es una sola tabla para los dos
 * dibujos, así que cambiar un color o un circuito allá lo cambia en los dos.
 * Aquí solo se les da cuerpo.
 *
 * Medidas: 10 unidades del plano de la Pista = 1 de aquí; x a la derecha, y
 * hacia arriba, z hacia quien mira. La salida queda al fondo, como en el dibujo.
 *
 * Reglas que vienen del dibujo y siguen: cosas de barrio y no de plata (nada de
 * monedas, cofres ni billetes), nada de avisos en rojo o ámbar, y las estrellas
 * construyen lo mismo, en el mismo orden (ORDEN_COSAS).
 * ==========================================================================*/
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();
(function (raiz) {
  'use strict';
  if (!raiz.Motor3D || !raiz.PistaNiveles) return;   // no llegó lo que necesita: la puerta lo nota y queda el dibujo
  var G = raiz.Motor3D, PN = raiz.PistaNiveles, lin = G.lin, mez = G.mez, por = G.por, Obra = G.Obra, suave = G.suave;
  var VERSION = '2026-12-26';
  var N = 260, ANCHO = 1.5, PIANO = 0.36;
  var BLANCO = lin('#FFFFFF'), NEGRO = lin('#141112'), AMARILLO = lin('#F5C542'), ELIXIR = lin('#3A9BFF'), CLARO = lin('#8FD8FF');
  var FIESTA = ['#F5C542', '#3A9BFF', '#FBF7F4', '#3F9A63', '#FF9BD2', '#8FD8FF'].map(lin);
  var PIELES = ['#8D5A3B', '#C68A5E', '#E8B98F', '#5A3825', '#A8714A'].map(lin);
  var ROPA = ['#3A9BFF', '#F5C542', '#3F9A63', '#FBF7F4', '#B48CFF', '#FF9BD2', '#2E7FA6', '#F5C542', '#E07A5F'].map(lin);

  /* ---------- el circuito ---------- */
  var ALTURA = { 'hierro': 1.0, 'aluminio': 1.5, 'bronce': 1.35, 'plata': 1.2, 'oro': 1.3, 'platino': 1.5, 'diamante': 1.4, 'materia oscura pro': 1.6, 'misterio': 1.3 };
  var RUTAS = {};
  function ruta(nivel) {
    if (RUTAS[nivel]) return RUTAS[nivel];
    var fino = PN.muestras(PN.CIRCUITOS[nivel], 700).map(function (p) { return [(p[0] - 150) / 10, -(p[1] - 90) * 0.15]; });
    /* parejo en el suelo de aquí (el fondo va estirado): así el carrito no
       corre más en unos tramos que en otros */
    var d = [0], i, k = 0, p = [];
    for (i = 1; i <= fino.length; i++) { var a = fino[i - 1], b = fino[i % fino.length]; d.push(d[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    var L = d[fino.length];
    for (i = 0; i < N; i++) {
      var s = i / N * L; while (d[k + 1] < s) k++;
      var t = (s - d[k]) / (d[k + 1] - d[k] || 1), q = fino[k], w = fino[(k + 1) % fino.length];
      var h = 0.14 + ALTURA[nivel] * Math.pow(0.5 - 0.5 * Math.cos(i / N * 12.56637), 1.35);
      p.push([q[0] + (w[0] - q[0]) * t, h, q[1] + (w[1] - q[1]) * t]);
    }
    /* se redondean las puntas: con el fondo estirado, algunas quedaban filudas */
    for (var v = 0; v < 3; v++) p = p.map(function (x, i) { var a = p[(i + N - 1) % N], b = p[(i + 1) % N]; return [(a[0] + b[0] + 2 * x[0]) / 4, (a[1] + b[1] + 2 * x[1]) / 4, (a[2] + b[2] + 2 * x[2]) / 4]; });
    var tan = p.map(function (x, i) { return G.norma(G.resta(p[(i + 2) % N], p[(i + N - 2) % N])); });
    var lado = tan.map(function (t) { var l = Math.hypot(t[0], t[2]); return [-t[2] / l, 0, t[0] / l]; });   // hacia la derecha de quien maneja
    /* la mitad de los puntos, sueltos y seguidos: `cerca` se pregunta miles de
       veces por isla y así no brinca por la memoria */
    var xz = new Float32Array(N); for (i = 0; i < N; i += 2) { xz[i] = p[i][0]; xz[i + 1] = p[i][2]; }
    return (RUTAS[nivel] = { p: p, t: tan, l: lado, largo: L, xz: xz });
  }
  /* el punto de la vuelta en la fracción f, con su rumbo */
  function enRuta(R, f) {
    var x = ((f % 1) + 1) % 1 * N, i = Math.floor(x) % N, j = (i + 1) % N, w = x - Math.floor(x);
    return { p: mez(R.p[i], R.p[j], w), t: G.norma(mez(R.t[i], R.t[j], w)), l: G.norma(mez(R.l[i], R.l[j], w)) };
  }
  /* a qué distancia queda la pista de un punto del suelo */
  function cerca(R, x, z) { for (var i = 0, m = 1e9, q = R.xz, n = q.length; i < n; i += 2) { var a = q[i] - x, b = q[i + 1] - z, d = a * a + b * b; if (d < m) m = d; } return Math.sqrt(m); }
  function ruido(x, z, k) { return Math.sin(x * 0.9 + k) * Math.cos(z * 1.1 - k * 1.7) * 0.5 + Math.sin(x * 2.3 - z * 1.7 + k * 2.1) * 0.28 + Math.sin(z * 3.1 + x * 1.3 + k) * 0.18; }

  /* ---------- la isla ---------- */
  var LADOS = 64;
  function borde(nivel) {
    var c = PN.ISLA[nivel], az = G.semilla(nivel.length * 53 + 5), f1 = az() * 6.28, f2 = az() * 6.28, e = c.exp || 2.7, out = [];
    for (var j = 0; j < LADOS; j++) {
      var a = j / LADOS * 6.28319, cs = Math.cos(a), sn = Math.sin(a), r = Math.pow(Math.pow(Math.abs(cs) / 19.6, e) + Math.pow(Math.abs(sn) / 15.4, e), -1 / e);
      var w = c.ruido ? 1 + c.ruido * 1.25 * (Math.sin(3 * a + f1) * 0.5 + Math.sin(5 * a + f2) * 0.35 + (az() - 0.5) * 0.7) : 1;
      out.push([cs * r * w, sn * r * w]);
    }
    return out;
  }
  function isla(o, nivel, R) {
    var c = PN.ISLA[nivel], B = borde(nivel), az = G.semilla(nivel.length * 97 + 13), s0 = lin(c.suelo[0]), s1 = lin(c.suelo[1]), c0 = lin(c.canto[0]), c1 = lin(c.canto[1]), r0 = lin(c.roca[0]), r1 = lin(c.roca[1]);
    var liso = c.forma === 'placa' || c.forma === 'disco', K = 11, filas = [], k = nivel.length, j, i;
    var alto = function (x, z, t) { if (liso) return 0; var d = suave(2.1, 4.6, cerca(R, x, z)); return ruido(x, z, k) * 0.34 * d + suave(0.82, 1, t) * -0.12; };
    var enBorde = function (a) { var x = ((a / 6.28319) % 1 + 1) % 1 * LADOS, i = Math.floor(x) % LADOS, b = B[(i + 1) % LADOS], w = x - Math.floor(x); return [B[i][0] + (b[0] - B[i][0]) * w, B[i][1] + (b[1] - B[i][1]) * w]; };
    for (i = 0; i <= K; i++) {
      var t = i / K, n = i === K ? LADOS : Math.max(1, Math.round(LADOS * t * 0.92)), fila = [], g0 = i === K ? 0 : az() * 6.28;
      for (j = 0; j < n; j++) {
        var a = i === K ? j / LADOS * 6.28319 : g0 + (j + (liso ? 0 : (az() - 0.5) * 0.5)) / n * 6.28319, q = i === K ? B[j] : enBorde(a), tt = i && i < K && !liso ? t + (az() - 0.5) * 0.05 : t, x = q[0] * tt, z = q[1] * tt;
        fila.push([x, alto(x, z, tt), z, a]);
      }
      filas.push(fila);
    }
    var tono = function (a, b, d) {
      var x = (a[0] + b[0] + d[0]) / 3, y = (a[1] + b[1] + d[1]) / 3, z = (a[2] + b[2] + d[2]) / 3, q = cerca(R, x, z);
      var m = 0.52 + ruido(x * 0.42, z * 0.42, k + 3) * 0.5 + y * 0.6 + (z / 15) * 0.08 + (az() - 0.5) * 0.13;
      if (liso) m = 0.4 + (az() - 0.5) * 0.12 + (Math.floor((x + 40) / 3.4) + Math.floor((z + 40) / 3.4)) % 2 * 0.12;
      return por(mez(s0, s1, 1 - Math.max(0, Math.min(1, m))), 1 - 0.26 * (1 - suave(1.8, 3.0, q)));   // junto a la pista, el suelo va pisado
    };
    for (i = 0; i < K; i++) {
      var D = filas[i], F = filas[i + 1], nd = D.length, nf = F.length;
      if (nd === 1) { for (j = 0; j < nf; j++) o.tri(D[0], F[j], F[(j + 1) % nf], tono(D[0], F[j], F[(j + 1) % nf])); continue; }
      /* se cose un anillo con el siguiente, avanzando siempre por el que va atrás */
      var ang = function (L, n, i) { return L[((i % n) + n) % n][3] + Math.floor(i / n) * 6.28319; }, u = 0, v = 0;
      while (ang(F, nf, v) - ang(D, nd, 0) > 3.1416) v -= nf; while (ang(F, nf, v + 1) <= ang(D, nd, 0)) v++; while (ang(F, nf, v) > ang(D, nd, 0)) v--;
      for (var v0 = v, paso = 0; paso < nd + nf; paso++) {
        var P = D[((u % nd) + nd) % nd], Q = F[((v % nf) + nf) % nf];
        if (v - v0 < nf && (u >= nd || ang(F, nf, v + 1) <= ang(D, nd, u + 1))) { var S = F[(((v + 1) % nf) + nf) % nf]; o.tri(P, Q, S, tono(P, Q, S)); v++; }
        else { var T = D[(u + 1) % nd]; o.tri(P, Q, T, tono(P, Q, T)); u++; }
      }
    }
    /* la panza: el canto claro y tres anillos de roca que se cierran en punta */
    var hondo = c.hondo / 10 * 1.12, plan = c.forma === 'placa' ? [[1.012, -0.34], [1.0, -1.15], [0.74, -2.7], [0.42, -3.7]] : c.forma === 'gema' ? [[1.02, -0.5], [0.72, -3.4], [0.4, -6.4]] : c.forma === 'disco' ? [[1.02, -0.4], [0.86, -1.5], [0.5, -2.7]] : [[1.02, -0.62], [0.9, -2.1], [0.62, -4.1], [0.32, -hondo + 0.8]];
    var antes = filas[K], tonos = [[c0, c1], [r0, r1], [mez(r0, r1, 0.35), r1], [mez(r0, r1, 0.62), r1]], anillo = [];
    plan.forEach(function (q, x) {
      var esta = B.map(function (p, j) { var r = liso ? 0 : (az() - 0.5) * (x ? 0.2 : 0.02), y = liso ? 0 : (az() - 0.5) * (x ? 1.1 : 0.2); return [p[0] * (q[0] + r * q[0]), q[1] + y, p[1] * (q[0] + r * q[0])]; });
      for (var j = 0; j < LADOS; j++) { var n = (j + 1) % LADOS, z = az(); o.tri(antes[j], esta[j], esta[n], mez(tonos[x][0], tonos[x][1], z * 0.55)); o.tri(antes[j], esta[n], antes[n], mez(tonos[x][0], tonos[x][1], z * 0.55 + 0.1)); }
      antes = esta; anillo.push(esta);
    });
    var punta = c.forma === 'placa' || c.forma === 'disco' ? [0, plan[plan.length - 1][1] - 0.2, 0] : [0, -hondo - (c.forma === 'gema' ? 1.2 : 0.6), 0];
    for (j = 0; j < LADOS; j++) o.tri(antes[j], punta, antes[(j + 1) % LADOS], mez(r0, r1, 0.75 + az() * 0.2));
    return { B: B, anillo: anillo, alto: alto };
  }

  /* ---------- la pista ---------- */
  function calzada(o, nivel, R) {
    var P = PN.PALETA[nivel], c = PN.ISLA[nivel], as = lin(P.pista), k0 = lin(P.kerb[0]), k1 = lin(P.kerb[1]), li = mez(lin(P.borde), as, 0.12), muro = mez(lin(c.canto[0]), lin(c.canto[1]), 0.4), muro2 = mez(lin(c.canto[0]), lin(c.canto[1]), 0.72), az = G.semilla(31);
    var q = function (i, off, y) { var p = R.p[i % N], l = R.l[i % N]; return [p[0] + l[0] * off, p[1] + (y || 0), p[2] + l[2] * off]; }, pie = function (i, off) { var a = q(i, off); a[1] = -0.35; return a; };
    for (var i = 0; i < N; i++) {
      var j = i + 1, t = por(as, 0.9 + az() * 0.2);
      o.cuad(q(i, -ANCHO), q(i, ANCHO), q(j, ANCHO), q(j, -ANCHO), t);
      for (var s = -1; s <= 1; s += 2) {
        var A = ANCHO * s, K = (ANCHO + PIANO) * s, kc = Math.floor(i / 4) % 2 ? k0 : k1;
        o.cuad(q(i, A, 0.005), q(i, K, 0.13), q(j, K, 0.13), q(j, A, 0.005), kc);
        o.cuad(q(i, K, 0.13), pie(i, K * 1.1), pie(j, K * 1.1), q(j, K, 0.13), Math.floor(i / 6) % 2 ? muro : muro2);
        o.cuad(q(i, A * 0.97, 0.012), q(i, A * 0.92, 0.012), q(j, A * 0.92, 0.012), q(j, A * 0.97, 0.012), li);
      }
      if (i % 8 < 3) o.cuad(q(i, -0.05, 0.012), q(i, 0.05, 0.012), q(j, 0.05, 0.012), q(j, -0.05, 0.012), li);
    }
    /* salida y meta, a cuadros */
    for (var a = 0; a < 8; a++) for (var b = 0; b < 2; b++) { var x0 = -ANCHO + a * ANCHO / 4, x1 = x0 + ANCHO / 4; o.cuad(q(b * 2, x0, 0.02), q(b * 2, x1, 0.02), q(b * 2 + 2, x1, 0.02), q(b * 2 + 2, x0, 0.02), (a + b) % 2 ? NEGRO : BLANCO); }
    /* la estela de lo recorrido: va entera en la malla y la tarjeta corta donde toca */
    o.guarda(); o.an = [5, 0];
    for (i = 0; i < N; i++) {
      var f0 = i / N, f1 = (i + 1) / N, w = 0.42;
      o.cuad(q(i, -w, 0.03), q(i, w, 0.03), q(i + 1, w, 0.03), q(i + 1, -w, 0.03), ELIXIR, 1, f0, f0, f1, f1);
      o.cuad(q(i, -w * 0.32, 0.04), q(i, w * 0.32, 0.04), q(i + 1, w * 0.32, 0.04), q(i + 1, -w * 0.32, 0.04), mez(CLARO, BLANCO, 0.6), 1, f0, f0, f1, f1);
    }
    o.suelta();
  }

  /* ---------- lo que se pone encima ---------- */
  var HUECO = { hueco: true };
  function gente(o, x, y, z, az, mira) {
    var r = ROPA[Math.floor(az() * ROPA.length)], p = PIELES[Math.floor(az() * PIELES.length)], k = 0.86 + az() * 0.3, fase = az();
    o.guarda(); o.mueve(x, y, z).gira(mira).escala(k); o.an = [1, fase];
    /* sin las tapas que no se ven: son casi cien personas por isla */
    o.tubo(0, 0, 0, 0.13, 0.11, 0.3, 4, por(NEGRO, 1.6), HUECO).tubo(0, 0.28, 0, 0.18, 0.13, 0.42, 6, r, HUECO).tubo(0, 0.7, 0, 0.13, 0.16, 0.2, 6, p, HUECO).tubo(0, 0.88, -0.01, 0.18, 0.1, 0.13, 6, az() < 0.3 ? r : por(lin('#2B1A12'), 0.6 + az() * 1.6));
    /* los brazos arriba, en V: están celebrando */
    if (az() < 0.6) for (var s = -1; s <= 1; s += 2) { o.guarda(); o.mueve(s * 0.15, 0.62, 0).ladea(-s * 0.55).tubo(0, 0, 0, 0.055, 0.05, 0.42, 3, p, HUECO).suelta(); }
    o.suelta();
  }
  function arbol(o, x, y, z, k, a, b, fase) {
    o.guarda(); o.mueve(x, y, z).escala(k); o.tubo(0, -0.2, 0, 0.16, 0.1, 1.1, 5, lin('#6B4A2F')); o.an = [3, fase || 0.4];
    o.bola(0, 1.5, 0, 0.78, a, { ruido: 0.22, col2: b, vario: 0.24 }).bola(0.46, 1.12, 0.12, 0.5, a, { ruido: 0.25, col2: b, vario: 0.24 }).bola(-0.42, 1.2, -0.1, 0.52, a, { ruido: 0.25, col2: b, vario: 0.24 }); o.suelta();
  }
  function pino(o, x, y, z, k, a, nieve) {
    o.guarda(); o.mueve(x, y, z).escala(k); o.tubo(0, -0.2, 0, 0.14, 0.1, 0.7, 5, lin('#4B3524')); o.an = [3, 0.3];
    [[0.45, 0.82, 0.95], [1.05, 0.64, 0.85], [1.6, 0.44, 0.8]].forEach(function (q, i) { o.tubo(0, q[0], 0, q[1], 0.02, q[2], 7, por(a, 0.85 + i * 0.18), { giro: i }); if (nieve) o.tubo(0, q[0] + q[2] * 0.46, 0, q[1] * 0.55, 0.01, q[2] * 0.56, 7, nieve, { giro: i }); }); o.suelta();
  }
  function palma(o, x, y, z, k, tr, ho) {
    o.guarda(); o.mueve(x, y, z).escala(k);
    for (var i = 0; i < 5; i++) o.tubo(i * i * 0.022, i * 0.46 - 0.15, 0, 0.15 - i * 0.012, 0.12 - i * 0.012, 0.5, 6, i % 2 ? tr : por(tr, 0.8));
    o.mueve(0.42, 2.2, 0); o.an = [3, 0.9];
    for (i = 0; i < 8; i++) { o.guarda(); o.gira(i / 8 * 6.283 + 0.2); var c = i % 2 ? ho : por(ho, 1.35);
      o.tri([0, 0, 0], [0.62, 0.26, 0.2], [0.62, 0.3, -0.2], c).cuad([0.62, 0.26, 0.2], [1.26, -0.12, 0.15], [1.26, -0.1, -0.15], [0.62, 0.3, -0.2], c).tri([1.26, -0.12, 0.15], [1.62, -0.62, 0], [1.26, -0.1, -0.15], por(c, 0.8)); o.suelta(); }
    o.bola(0.1, -0.08, 0.1, 0.12, lin('#6B4A2F')).suelta();
  }
  function farol(o, x, y, z, k, luces, tono) {
    var c = lin(tono || '#FFE7A3');
    o.guarda(); o.mueve(x, y, z).escala(k || 1).tubo(0, -0.1, 0, 0.16, 0.1, 0.22, 6, por(NEGRO, 1.6)).tubo(0, 0, 0, 0.055, 0.05, 1.7, 6, por(NEGRO, 1.6)).tubo(0, 1.66, 0, 0.12, 0.2, 0.36, 6, c, { brillo: 1 }).tubo(0, 2.02, 0, 0.26, 0.03, 0.2, 6, por(NEGRO, 1.6)).suelta();
    if (luces) luces.push({ p: [x, y + 1.85 * (k || 1), z], c: c, r: 1.5, a: 0.5 });
  }
  function piedra(o, x, y, z, r, a, b) { o.bola(x, y, z, r, a, { ruido: 0.5, k: [1.1, 0.72, 1], col2: b, vario: 0.2 }); }
  function columna(o, x, y, z, h, r, a, b) {
    o.caja(x, y, z, r * 3, 0.14, r * 3, b).tubo(x, y + 0.14, z, r * 1.08, r * 0.9, h - 0.34, 10, a, { giro: 0.2 }).caja(x, y + h - 0.2, z, r * 2.9, 0.2, r * 2.9, b, { tapa: [1.12, 1.12] });
    for (var i = 0; i < 5; i++) { var g = i / 5 * 6.283 + 0.3; o.caja(x + Math.cos(g) * r * 0.98, y + 0.16, z + Math.sin(g) * r * 0.98, r * 0.2, h - 0.4, r * 0.2, por(a, 0.68)); }
  }
  function banderin(o, a, b, n, cae, tonos) {
    /* un hilo entre dos puntos, colgando, con triángulos que mueve el viento */
    var q = function (t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - cae * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; };
    for (var i = 0; i < n; i++) { var p = q(i / n), r = q((i + 1) / n), m = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2 - 0.46, (p[2] + r[2]) / 2];
      o.cuad([p[0], p[1] + 0.025, p[2]], [p[0], p[1] - 0.025, p[2]], [r[0], r[1] - 0.025, r[2]], [r[0], r[1] + 0.025, r[2]], BLANCO, 0.3);
      o.guarda(); o.an = [2, 0]; o.tri(mez(p, r, 0.08), m, mez(p, r, 0.92), tonos[i % tonos.length], 0.22, 0, 0.75, 0); o.suelta(); }
  }
  function bandera(o, x, y, z, h, col, giro) {
    o.guarda(); o.mueve(x, y, z).gira(giro || 0).tubo(0, -0.1, 0, 0.05, 0.04, h, 5, lin('#E8E2DC')).bola(0, h, 0, 0.09, AMARILLO); o.an = [2, 0];
    for (var i = 0; i < 4; i++) { var a = i * 0.3, b = a + 0.3; o.cuad([a, h - 0.72, 0], [b, h - 0.72, 0], [b, h - 0.1, 0], [a, h - 0.1, 0], i % 2 ? col : por(col, 0.86), 0.12, a / 1.2, b / 1.2, b / 1.2, a / 1.2); } o.suelta();
  }
  /* letras hechas de cuadritos (5 × 7), por las dos caras: no hace falta cargar
     ningún tipo de letra */
  var ALFA = { A: '01110100011000111111100011000110001', E: '11111100001000011110100001000011111', M: '10001110111010110101100011000110001', T: '11111001000010000100001000010000100', L: '10000100001000010000100001000011111', P: '11110100011000111110100001000010000', O: '01110100011000110001100011000101110', R: '11110100011000111110101001001010001', C: '01110100011000010000100001000101110', I: '01110001000010000100001000010001110', N: '10001110011010110011100011000110001', D: '11110100011000110001100011000111110', U: '10001100011000110001100011000101110', B: '11110100011000111110100011000111110', V: '10001100011000110001100010101000100', S: '01111100001000001110000010000111110', G: '01110100011000010111100011000101111', J: '00111000100001000010000101001001100', F: '11111100001000011110100001000010000', H: '10001100011000111111100011000110001', K: '10001100101010011000101001001010001', Y: '10001100010101000100001000010000100', Z: '11111000010001000100010001000011111', Q: '01110100011000110001101011001001101', W: '10001100011000110001101011101110001', X: '10001100010101000100010101000110001', Ñ: '01101100100000110001110011010110011' };
  function letras(o, txt, x, y, z, t, col, br, unaCara) {
    var an = (txt.length * 6 - 1) * t;
    for (var s = unaCara ? 1 : -1; s <= 1; s += 2) for (var i = 0; i < txt.length; i++) { var g = ALFA[txt[i]]; if (!g) continue;
      for (var f = 0; f < 7; f++) for (var c = 0; c < 5; c++) if (g[f * 5 + c] === '1') { var n = 1; while (c + n < 5 && g[f * 5 + c + n] === '1') n++;
        var x0 = -an / 2 + (i * 6 + c) * t, x1 = x0 + n * t, y1 = y + (7 - f) * t; o.cuad([x + s * x0, y1 - t, s * z], [x + s * x1, y1 - t, s * z], [x + s * x1, y1, s * z], [x + s * x0, y1, s * z], col, br); c += n - 1; } }
  }
  /* la meta: un arco con su letrero, cuadros y dos postes gruesos */
  function meta(o, R, tono) {
    var p = R.p[0], t = R.t[0], g = Math.atan2(-t[2], t[0]) + 1.5708, m = ANCHO + PIANO + 0.25;
    o.guarda(); o.mueve(p[0], 0, p[2]).gira(g);
    for (var s = -1; s <= 1; s += 2) { o.caja(s * m, -0.3, 0, 0.8, 0.7, 0.8, tono, { tapa: [0.84, 0.84] }).tubo(s * m, 0.4, 0, 0.21, 0.19, 5.0, 8, NEGRO); for (var k = 0; k < 4; k++) o.tubo(s * m, 0.7 + k * 1.05, 0, 0.23, 0.23, 0.42, 8, AMARILLO, { brillo: 0.08 }); o.bola(s * m, 6.75, 0, 0.26, AMARILLO, { brillo: 0.5 }); }
    o.caja(0, 5.05, 0, m * 2 + 0.7, 1.45, 0.42, NEGRO).caja(0, 6.5, 0, m * 2 + 0.9, 0.1, 0.56, AMARILLO, { brillo: 0.2 }).caja(0, 4.98, 0, m * 2 + 0.9, 0.08, 0.56, AMARILLO, { brillo: 0.2 });
    for (var i = 0; i < 18; i++) for (var j = 0; j < 2; j++) if ((i + j) % 2) for (s = -1; s <= 1; s += 2) { var w = (m * 2 + 0.7) / 18, x = -m - 0.35 + i * w; o.cuad([x, 5.08 + j * 0.2, s * 0.216], [x + w, 5.08 + j * 0.2, s * 0.216], [x + w, 5.28 + j * 0.2, s * 0.216], [x, 5.28 + j * 0.2, s * 0.216], BLANCO, 0.2); }
    letras(o, 'META', 0, 5.6, 0.225, 0.112, AMARILLO, 1);
    o.suelta();
    /* los hilos de banderines, del arco hacia los dos lados */
    var L = R.l[0], pt = function (a, y, c) { return [p[0] + L[0] * a + t[0] * c, y, p[2] + L[2] * a + t[2] * c]; };
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (q) { var f = pt(q[0] * (m + 0.5), 2.0, q[1] * 6.4); o.tubo(f[0], -0.2, f[2], 0.06, 0.05, 2.25, 5, BLANCO); banderin(o, pt(q[0] * m, 6.3, 0), [f[0], 2.05, f[2]], 11, 0.5, FIESTA); });
    return g;
  }
  /* la tribuna: gradas con techo de tela, detrás de la meta y mirando a la pista.
     El techo va alto porque el público salta: más bajo, las cabezas lo atravesaban */
  function tribuna(o, x, z, giro, largo, a, b, tela, az) {
    o.guarda(); o.mueve(x, 0, z).gira(giro);
    for (var i = 0; i < 3; i++) o.caja(0, -0.3 + i * 0.45, -i * 0.72, largo, 0.75, 0.74, i % 2 ? a : b);
    for (var s = -1; s <= 1; s += 2) o.tubo(s * largo * 0.46, 0, -2.0, 0.07, 0.06, 3.6, 5, BLANCO);
    o.guarda(); o.an = [2, 0.12]; for (var k = 0; k < 8; k++) { var u0 = -largo / 2 + k * largo / 8, u1 = u0 + largo / 8; o.cuad([u0, 2.75, 0.1], [u1, 2.75, 0.1], [u1, 3.6, -2.1], [u0, 3.6, -2.1], k % 2 ? BLANCO : tela, 0.06); o.tri([u0, 2.75, 0.1], [(u0 + u1) / 2, 2.4, 0.12], [u1, 2.75, 0.1], k % 2 ? BLANCO : tela, 0.06); } o.suelta();
    for (i = 0; i < 3; i++) for (var n = Math.floor(largo / 0.56), q = 0; q < n; q++) if (az() < 0.86) gente(o, -largo / 2 + 0.34 + q * 0.56 + (az() - 0.5) * 0.12, 0.45 + i * 0.45, -i * 0.72, az, 0);
    o.suelta();
  }

  /* ---------- el emblema de cada mundo ---------- */
  var EMBLEMA = {
    'hierro': function (o, X) {
      var h = lin('#B9B1AA'), osc = lin('#3A2A24'), lava = lin('#FF7A2E'), az = X.az;
      /* el yunque sobre su piedra, con el hierro al rojo encima */
      o.guarda(); o.mueve(-3.6, 0, 0.2).gira(-0.35).escala(1.25);
      o.caja(0, -0.3, 0, 3.0, 1.0, 2.0, osc, { tapa: [0.86, 0.84], arriba: lin('#6B4A3C') });
      o.guarda(); o.mueve(0, 0.7, 0).recorte([[-1.15, 1.25], [0.9, 1.25], [1.75, 1.05], [1.3, 0.78], [0.62, 0.62], [0.4, 0.34], [0.72, 0], [-0.72, 0], [-0.4, 0.34], [-0.52, 0.66], [-1.15, 0.82]], -0.42, 0.42, h, por(h, 0.62)); o.suelta();
      o.caja(-0.1, 1.95, 0, 1.3, 0.14, 0.26, lin('#FFB45C'), { brillo: 1 }).suelta();
      X.luces.push({ p: [-3.7, 2.9, 0.2], c: lava, r: 3.4, a: 0.55 }); X.toques.push({ p: [-3.6, 1.9, 0.2], r: 2.1, que: 'yunque' });
      /* dos chimeneas y la fragua, al fondo a la izquierda */
      [[-13.6, -9.6, 4.4], [-11.6, -11.2, 3.3]].forEach(function (c) { o.tubo(c[0], -0.3, c[1], 0.95, 0.62, c[2], 9, osc).tubo(c[0], c[2] - 0.9, c[1], 0.74, 0.74, 0.3, 9, h).tubo(c[0], c[2] - 0.32, c[1], 0.66, 0.6, 0.3, 9, lin('#FF9A4A'), { brillo: 0.9 }); X.humos.push([c[0], c[2] + 0.3, c[1]]); X.luces.push({ p: [c[0], c[2] + 0.1, c[1]], c: lava, r: 1.8, a: 0.5 }); });
      o.guarda(); o.mueve(12.6, 0, -9.8).gira(-0.5).caja(0, -0.3, 0, 3.6, 2.3, 2.6, lin('#54392E')).recorte([[-2.1, 2.0], [2.1, 2.0], [0, 3.6]], -1.5, 1.5, lin('#2A1C17'), lin('#7A4A34')); o.caja(0, 0, 1.31, 1.25, 1.4, 0.06, lin('#FF9A4A'), { brillo: 1, tapa: [0.7, 1] }).suelta(); X.luces.push({ p: [12, 0.9, -8.3], c: lava, r: 2.6, a: 0.6 });
      /* un engranaje medio enterrado */
      o.guarda(); o.mueve(5.2, 0.4, 1.2).gira(0.5).ladea(0.2); for (var i = 0; i < 12; i++) { o.guarda(); o.ladea(i / 12 * 6.283).caja(0, 1.15, 0, 0.36, 0.42, 0.42, por(h, 0.75)).suelta(); } o.rueda(0, 0, 0, 1.2, 0.4, 20, por(h, 0.55), por(h, 0.3)).suelta();
      /* grietas de lava */
      for (i = 0; i < 9; i++) { var a = az() * 6.283, r = 3 + az() * 3, x = Math.cos(a) * r * 1.2 + (i % 3 - 1) * 2, z = Math.sin(a) * r * 0.6; for (var k = 0; k < 5; k++) { a += (az() - 0.5) * 1.5; var nx = x + Math.cos(a) * 0.9, nz = z + Math.sin(a) * 0.7; if (cerca(X.R, nx, nz) < 2.3) break; var w = 0.09 * (1 - k * 0.14); o.cuad([x - w, X.I.alto(x, z, 0.4) + 0.05, z - w], [x + w, X.I.alto(x, z, 0.4) + 0.05, z + w], [nx + w, X.I.alto(nx, nz, 0.4) + 0.05, nz + w], [nx - w, X.I.alto(nx, nz, 0.4) + 0.05, nz - w], lava, 1); x = nx; z = nz; } }
      /* la lava que chorrea por la roca */
      [3, 9, 14, 20, 27, 33, 41, 48, 55, 60].forEach(function (i, n) {
        var e = X.I.anillo, j = (i + 1) % LADOS, s = 1.012, q = function (r, a, b, w) { var A = e[r][i], C = e[r][j]; return [(A[0] + (C[0] - A[0]) * w) * s, A[1] + (C[1] - A[1]) * w, (A[2] + (C[2] - A[2]) * w) * s]; }, an = 0.16 + (n % 3) * 0.1;
        o.cuad(q(0, 0, 0, 0.5 - an), q(1, 0, 0, 0.5 - an * 0.8), q(1, 0, 0, 0.5 + an * 0.8), q(0, 0, 0, 0.5 + an), n % 2 ? lava : lin('#FFB45C'), 1);
        if (n % 3) o.tri(q(1, 0, 0, 0.5 - an * 0.8), q(2, 0, 0, 0.5), q(1, 0, 0, 0.5 + an * 0.8), lava, 1);
      });
    },
    'aluminio': function (o, X) {
      var bl = lin('#F4F7FA'), gr = lin('#8FA0B2'), az1 = lin('#6E9BD6'), osc = lin('#36414C');
      /* la torre de control */
      o.guarda(); o.mueve(-12.6, 0, -9.6).tubo(0, -0.2, 0, 0.95, 0.62, 3.6, 8, bl).tubo(0, 3.3, 0, 0.8, 1.35, 0.5, 8, gr).tubo(0, 3.8, 0, 1.3, 1.45, 0.8, 8, lin('#9CCBFF'), { brillo: 0.5 }).tubo(0, 4.6, 0, 1.6, 0.9, 0.36, 8, bl).tubo(0, 4.9, 0, 0.05, 0.03, 1.3, 4, gr).suelta(); X.luces.push({ p: [-12.6, 6.3, -9.6], c: lin('#FF6B6F'), r: 0.9, a: 0.9 });
      /* el hangar */
      o.guarda(); o.mueve(12.2, 0, -10).gira(-0.45); for (var i = 0; i < 8; i++) { var a = i / 8 * 3.1416, b = (i + 1) / 8 * 3.1416; o.cuad([Math.cos(a) * 2.5, Math.sin(a) * 2.1, 2], [Math.cos(a) * 2.5, Math.sin(a) * 2.1, -2], [Math.cos(b) * 2.5, Math.sin(b) * 2.1, -2], [Math.cos(b) * 2.5, Math.sin(b) * 2.1, 2], i % 2 ? bl : gr).tri([0, 0, 1.7], [Math.cos(a) * 2.42, Math.sin(a) * 2.02, 1.7], [Math.cos(b) * 2.42, Math.sin(b) * 2.02, 1.7], osc); } o.suelta();
      /* pista de luces en el casco y toberas abajo */
      for (i = 0; i < LADOS; i += 2) { var p = X.I.anillo[0][i], q = X.I.anillo[1][i], n = X.I.anillo[0][(i + 1) % LADOS], m = X.I.anillo[1][(i + 1) % LADOS]; o.cuad(mez(p, q, 0.3), mez(p, q, 0.62), mez(n, m, 0.62), mez(n, m, 0.3), lin('#9CCBFF'), 0.95); }
      [[-8, 2], [0, 5], [8, 2], [0, -5]].forEach(function (t) { o.tubo(t[0], -4.6, t[1], 1.5, 1.15, 1.2, 10, osc); X.toberas.push([t[0], -4.7, t[1]]); });
      /* los tres globos, que Joan escogió el 7-dic */
      X.globos = [[-19, 5.4, 8, '#E5484D'], [19.5, 7, -8, '#F5C542'], [7, 9, -15.5, '#3A9BFF']];
      X.avion = true;
    },
    'bronce': function (o, X) {
      var a = lin('#F3CB98'), b = lin('#C98A50'), osc = lin('#6E4122'), tj = lin('#B4582E'), az = X.az, i;
      /* el templo, al fondo a la derecha, sobre su escalinata */
      o.guarda(); o.mueve(-3.1, 0, -1.1).gira(0.12).escala(0.86);
      o.caja(0, -0.3, 0, 8.0, 0.62, 5.4, osc).caja(0, 0.32, 0, 7.3, 0.34, 4.8, b).caja(0, 0.66, 0, 6.7, 0.34, 4.3, a);
      for (i = 0; i < 5; i++) { columna(o, -2.7 + i * 1.35, 1.0, 1.65, 3.1, 0.3, a, b); if (i !== 2) columna(o, -2.7 + i * 1.35, 1.0, -1.65, 3.1, 0.3, a, b); }
      columna(o, -2.7, 1.0, 0, 3.1, 0.3, a, b); columna(o, 2.7, 1.0, 0, 3.1, 0.3, a, b);
      o.caja(0, 1.0, -0.4, 4.0, 2.9, 1.9, por(osc, 0.9)).caja(0, 1.0, 0.57, 1.1, 2.0, 0.06, lin('#FFB55C'), { brillo: 1 });
      o.caja(0, 4.1, 0, 6.5, 0.42, 4.1, a).caja(0, 4.5, 0, 6.8, 0.16, 4.4, b).recorte([[-3.5, 4.66], [3.5, 4.66], [0, 6.2]], -2.2, 2.2, a, tj);
      o.recorte([[-2.5, 4.84], [2.5, 4.84], [0, 5.9]], 2.2, 2.24, osc, osc); o.rueda(0, 5.2, 2.28, 0.34, 0.12, 14, lin('#6FB3A2'), lin('#6FB3A2')).suelta();
      X.luces.push({ p: [-3.1, 1.8, 0.4], c: lin('#FFB55C'), r: 3.2, a: 0.6 }); X.toques.push({ p: [-3.1, 2.6, -1], r: 3.0, que: 'templo' });
      /* dos pebeteros a los lados de la escalinata */
      [-6.9, 0.7].forEach(function (x) { var z = 1.9; o.caja(x, -0.3, z, 0.8, 1.0, 0.8, b).tubo(x, 0.7, z, 0.24, 0.62, 0.5, 8, osc); X.fuegos.push([x, 1.25, z]); });
      /* columnas caídas, en las esquinas de atrás */
      [[-13.4, -10.2, 3.4], [-12.0, -11.8, 2.3], [-14.6, -8.4, 1.3]].forEach(function (c) { columna(o, c[0], 0, c[1], c[2], 0.36, a, b); });
      o.guarda(); o.mueve(-11.2, 0.36, -9.2).gira(0.7).ladea(1.5708).tubo(0, -1.2, 0, 0.34, 0.34, 2.4, 10, a).suelta();
      palma(o, 13.4, 0, -10.0, 1.3, lin('#8A5A30'), lin('#3F8A66')); palma(o, 14.8, 0, -8.0, 1.0, lin('#8A5A30'), lin('#4E9A74')); palma(o, -16.6, 0, 3.6, 1.05, lin('#8A5A30'), lin('#3F8A66')); palma(o, 4.6, 0, 3.6, 0.95, lin('#8A5A30'), lin('#4E9A74'));
      for (i = 0; i < 12; i++) { var g = az() * 6.283, r = 0.93, x = Math.cos(g) * 18.4 * r, z = Math.sin(g) * 14.4 * r; if (cerca(X.R, x, z) > 2.7) piedra(o, x, 0.05, z, 0.3 + az() * 0.5, a, osc); }
    },
    'plata': function (o, X) {
      var bl = lin('#F4F7FC'), gr = lin('#9AA5B4'), osc = lin('#3E454C'), az = X.az, i;
      /* la media luna sobre su pedestal */
      o.guarda(); o.mueve(-6.4, 0, 0.1).escala(1.15).tubo(0, -0.3, 0, 1.7, 1.35, 0.7, 10, gr).tubo(0, 0.4, 0, 0.7, 0.42, 1.1, 8, bl);
      var L = []; for (i = 0; i <= 12; i++) { var a = 0.75 + i / 12 * 4.78; L.push([Math.cos(a) * 1.9, 3.3 + Math.sin(a) * 1.9]); } for (i = 12; i >= 0; i--) { a = 0.92 + i / 12 * 4.44; L.push([0.72 + Math.cos(a) * 1.52, 3.3 + Math.sin(a) * 1.52]); }
      o.guarda(); o.gira(0.25); o.br = 0.32; o.recorte(L, -0.32, 0.32, bl, lin('#C6D4EE')); o.suelta(); o.suelta();
      X.luces.push({ p: [-6.8, 3.9, 0.1], c: lin('#BFD0F0'), r: 4.6, a: 0.5 }); X.toques.push({ p: [-6.4, 3.2, 0.1], r: 2.4, que: 'luna' });
      /* el observatorio */
      o.guarda(); o.mueve(12.4, 0, -10).gira(-0.5).tubo(0, -0.3, 0, 1.9, 1.8, 1.7, 12, bl); for (i = 0; i < 12; i++) for (var k = 0; k < 4; k++) { var u = i / 12 * 6.283, v = (i + 1) / 12 * 6.283, p = k / 4 * 1.5708, q = (k + 1) / 4 * 1.5708, P = function (a, b) { return [Math.cos(a) * Math.cos(b) * 1.85, 1.4 + Math.sin(b) * 1.85, -Math.sin(a) * Math.cos(b) * 1.85]; }; o.cuad(P(u, p), P(v, p), P(v, q), P(u, q), i === 9 ? osc : (i + k) % 2 ? bl : gr); } o.guarda(); o.mueve(0, 2.2, 0.8).cabecea(0.75).tubo(0, 0, 0, 0.34, 0.42, 2.1, 9, lin('#5F6B7A'), { brilloArriba: 1, arriba: lin('#9CCBFF') }).suelta(); o.suelta();
      /* cráteres */
      [[5.2, 3.6, 1.5], [9.2, -2.1, 1.1], [-13.8, 6.6, 1.2], [15.6, 6.6, 1.0], [1.6, 5.4, 0.7]].forEach(function (c) { if (cerca(X.R, c[0], c[1]) < c[2] + 2) return; for (var j = 0; j < 16; j++) { var a = j / 16 * 6.283, b = (j + 1) / 16 * 6.283, w = function (g, r, y) { return [c[0] + Math.cos(g) * r, y, c[1] + Math.sin(g) * r]; }; o.cuad(w(a, c[2] * 1.3, 0.02), w(b, c[2] * 1.3, 0.02), w(b, c[2], 0.34), w(a, c[2], 0.34), gr).cuad(w(a, c[2], 0.34), w(b, c[2], 0.34), w(b, c[2] * 0.7, 0.08), w(a, c[2] * 0.7, 0.08), por(gr, 0.5)).tri(w(a, c[2] * 0.7, 0.08), w(b, c[2] * 0.7, 0.08), [c[0], 0.05, c[1]], por(gr, 0.38)); } });
      [[-13.4, -9.8, 1.5], [-11.8, -11.4, 1.15], [-15.2, -7.6, 1.0], [15.2, -7.2, 1.1], [-16.8, 1.2, 0.9]].forEach(function (p) { pino(o, p[0], 0, p[1], p[2], lin('#33455E'), bl); });
    },
    'oro': function (o, X) {
      var a = lin('#FFF0B8'), b = lin('#D79A2A'), osc = lin('#8A5A12'), i;
      o.guarda(); o.mueve(0, 0, 0.6); o.caja(0, -0.3, 0, 3.4, 0.6, 3.4, osc).caja(0, 0.3, 0, 2.6, 0.4, 2.6, b).caja(0, 0.7, 0, 1.3, 4.4, 1.3, a, { tapa: [0.56, 0.56] }); o.recorte([[-0.38, 5.1], [0.38, 5.1], [0, 5.8]], -0.36, 0.36, b, b);
      o.bola(0, 7.0, 0, 1.0, lin('#FFE48A'), { brillo: 0.85 }); for (i = 0; i < 12; i++) { o.guarda(); o.mueve(0, 7.0, 0).ladea(i / 12 * 6.283).recorte([[-0.2, 1.2], [0.2, 1.2], [0, i % 2 ? 1.75 : 2.15]], -0.1, 0.1, lin('#FFD25A'), lin('#FFD25A'), 0.8); o.suelta(); } o.suelta();
      X.luces.push({ p: [0, 7, 0.6], c: lin('#FFD060'), r: 6.5, a: 0.55 }); X.toques.push({ p: [0, 5, 0.6], r: 3, que: 'sol' });
      [[-12.4, -9.8, 3.4], [-15.4, -7.8, 2.1], [12.8, -10, 2.7]].forEach(function (p) { for (var k = 0; k < 6; k++) o.caja(p[0], -0.3 + k * p[2] / 6, p[1], p[2] * 1.7 * (1 - k / 6), p[2] / 6 + 0.01, p[2] * 1.7 * (1 - k / 6), k % 2 ? a : mez(a, b, 0.4)); });
      palma(o, 15, 0, -7.4, 1.2, lin('#8A5A30'), lin('#5E8A3A')); palma(o, -16.4, 0, 3, 1.1, lin('#8A5A30'), lin('#5E8A3A')); palma(o, 16.6, 0, 4, 1.0, lin('#8A5A30'), lin('#6E9A44'));
    },
    'platino': function (o, X) {
      var t = [lin('#FFFFFF'), lin('#BFE8F2'), lin('#6FB7CB')], az = X.az, i;
      var cristal = function (x, z, h, r, la, ca) { o.guarda(); o.mueve(x, -0.2, z).ladea(la).cabecea(ca).tubo(0, 0, 0, r * 0.8, r, h * 0.72, 6, t[1]).tubo(0, h * 0.72, 0, r, 0.02, h * 0.28, 6, t[0]).suelta(); };
      [[0, 0, 5.6, 0.85, 0.02, 0.05], [-1.5, 0.4, 3.8, 0.62, 0.36, 0], [1.5, 0.3, 3.3, 0.58, -0.4, 0.1], [0.5, 1.2, 2.2, 0.46, -0.15, 0.4], [-0.7, -1, 3, 0.5, 0.2, -0.3]].forEach(function (c) { cristal(c[0], c[1], c[2], c[3], c[4], c[5]); });
      X.luces.push({ p: [0, 3, 0], c: lin('#7DF2C9'), r: 5.5, a: 0.4 }); X.toques.push({ p: [0, 2.6, 0], r: 2.8, que: 'hielo' });
      [[-12.6, -10, 2.8], [12.6, -10, 3.2], [-15.6, 4, 1.6], [15.8, 3, 1.5]].forEach(function (p) { for (var k = 0; k < 3; k++) cristal(p[0] + (k - 1) * 1.1, p[1] + (k % 2) * 0.7, p[2] * (1 - k * 0.2), 0.5, (1 - k) * 0.25, 0); });
      [[-9.6, -12, 1.1], [9.4, -12, 1.2], [16.4, -4, 0.9]].forEach(function (p) { pino(o, p[0], 0, p[1], p[2], lin('#3E626B'), t[0]); });
    },
    'diamante': function (o, X) {
      var cl = [lin('#E4FAFF'), lin('#93D6F0'), lin('#3F93B8'), lin('#1C5674')], i;
      o.tubo(0, -0.3, 0, 2.0, 1.5, 0.9, 10, cl[3]).tubo(0, 0.6, 0, 0.9, 0.6, 0.5, 10, cl[2]); X.gema = [0, 3.6, 0];
      X.luces.push({ p: [0, 3.6, 0], c: lin('#8FE6FF'), r: 6, a: 0.5 }); X.toques.push({ p: [0, 3.4, 0], r: 2.6, que: 'gema' });
      [[-12.6, -9.6, 3.6], [12.8, -9.6, 4.2], [-16.4, 1, 2.2], [16.6, 2, 2.0], [-9, -12, 2.4]].forEach(function (p, n) { for (var k = 0; k < 4; k++) { o.guarda(); o.mueve(p[0] + (k - 1.5) * 0.8, -0.2, p[1] + (k % 2) * 0.6).ladea((1.5 - k) * 0.22); var h = p[2] * (k === 1 ? 1 : 0.55 + k * 0.08); o.br = 0.1; o.tubo(0, 0, 0, 0.36, 0.5, h * 0.75, 6, cl[(n + k) % 4]).tubo(0, h * 0.75, 0, 0.5, 0.02, h * 0.3, 6, cl[0]).suelta(); } });
    },
    'materia oscura pro': function (o, X) {
      var i, v = lin('#6E4DF2'), osc = lin('#0A0518');
      o.tubo(0, -0.2, 0, 2.3, 1.7, 0.7, 12, lin('#38277A')).tubo(0, 0.5, 0, 1.3, 1.2, 0.12, 12, lin('#B48CFF'), { brillo: 1 }); X.hoyo = [0, 4.1, 0];
      X.luces.push({ p: [0, 4.1, 0], c: v, r: 8, a: 0.55 }); X.toques.push({ p: [0, 4, 0], r: 3, que: 'hoyo' });
      [[-13, -9.4, 5.2], [-11, -11.2, 3.4], [13, -9.6, 6], [16.4, 1.6, 3], [-16.4, 2.6, 3.4]].forEach(function (p) { o.caja(p[0], 0.5, p[1], 0.9, p[2], 0.5, osc).caja(p[0] - 0.46, 0.5, p[1], 0.05, p[2], 0.52, v, { brillo: 1 }); X.luces.push({ p: [p[0], 0.3, p[1]], c: v, r: 1.8, a: 0.6 }); });
    },
    'misterio': function (o, X) {
      var oro = lin('#F8D677'), osc = lin('#A86E14'), i, n = Object.keys(PN.PALETA).filter(function (x) { return x !== 'misterio'; });
      o.guarda(); o.mueve(0, 0, 0).escala(1.25).tubo(0, -0.3, 0, 2.7, 2.4, 0.6, 16, lin('#5A3FA6'));
      for (i = 0; i < 8; i++) { var a = i / 8 * 6.283, b = (i + 1) / 8 * 6.283, m = (a + b) / 2, r = 1.7, R2 = 2.05, p = function (g, q, y) { return [Math.cos(g) * q, y, Math.sin(g) * q]; }; o.cuad(p(a, r, 0.5), p(b, r, 0.5), p(b, r, 1.3), p(a, r, 1.3), osc).cuad(p(a, r, 1.3), p(b, r, 1.3), p(b, R2 * 0.95, 2.0), p(a, R2 * 0.95, 2.0), oro).tri(p(a, R2 * 0.95, 2.0), p(b, R2 * 0.95, 2.0), p(m, R2 * 1.12, 3.4), i % 2 ? oro : por(oro, 0.8)); o.bola(Math.cos(m) * 1.74, 0.9, Math.sin(m) * 1.74, 0.24, lin(PN.PALETA[n[i]].luz), { brillo: 0.7 }).bola(Math.cos(m) * R2 * 1.13, 3.5, Math.sin(m) * R2 * 1.13, 0.17, lin(PN.PALETA[n[i]].luz), { brillo: 0.9 }); } o.suelta();
      X.luces.push({ p: [0, 3, 0], c: lin('#FFE7C2'), r: 7, a: 0.45 }); X.toques.push({ p: [0, 2.4, 0], r: 3, que: 'corona' }); X.medallas = n;
      [[-13, -9.8], [13, -9.8], [-16.4, 2], [16.4, 2]].forEach(function (p, k) { arbol(o, p[0], 0, p[1], 1.25, lin(['#FF9BD2', '#8FE6FF', '#FFE7A3', '#B49CFF'][k]), lin('#5A3FA6')); });
    }
  };

  var TOLDO = { 'hierro': '#E8752E', 'aluminio': '#2F6FB5', 'bronce': '#2E9C86', 'plata': '#5E7FC4', 'oro': '#B9720F', 'platino': '#1E9C9C', 'diamante': '#3A7BFF', 'materia oscura pro': '#B34DFF', 'misterio': '#7A4DE0' };
  /* La luz de cada mundo: de dónde viene, su color y el cielo. */
  var LUZ = {
    'hierro': { sol: [-0.62, 0.6, 0.5], k: 2.3, tinte: '#FFC9A0', cie: '#7A5A52', kc: 0.95, sue: '#5A2A14', est: 0.25, astro: [-0.55, 0.1, -0.83], ka: 1.0 },
    'aluminio': { sol: [-0.6, 0.62, 0.5], k: 1.02, tinte: '#FFEBD2', cie: '#8FB2E0', kc: 0.62, sue: '#6B7C92', est: 0.1, astro: [-0.5, 0.14, -0.85], ka: 1.1 },
    'bronce': { sol: [0.62, 0.6, 0.5], k: 2.1, tinte: '#FFDDB0', cie: '#94747A', kc: 0.95, sue: '#7A4020', est: 0.1, astro: [0.42, 0.1, -0.9], ka: 1.05, tam: 0.9978 },
    'plata': { sol: [0.6, 0.62, 0.5], k: 1.35, tinte: '#E2EBFF', cie: '#5E74A8', kc: 0.8, sue: '#2A3246', est: 1, astro: [0.42, 0.34, -0.84], ka: 0.75, tam: 0.9966 },
    'oro': { sol: [-0.62, 0.6, 0.5], k: 1.55, tinte: '#FFE4B0', cie: '#A08A68', kc: 0.75, sue: '#8A5A12', est: 0.1, astro: [-0.42, 0.24, -0.87], ka: 1.3, tam: 0.9955 },
    'platino': { sol: [-0.62, 0.6, 0.5], k: 0.92, tinte: '#DFFFF6', cie: '#5B9FB0', kc: 0.7, sue: '#3E626B', est: 0.9, astro: [-0.4, 0.5, -0.77], ka: 0.25, tipo: 1, tam: 0.9994 },
    'diamante': { sol: [-0.6, 0.62, 0.5], k: 1.7, tinte: '#D9F5FF', cie: '#3F86A8', kc: 0.9, sue: '#0E3348', est: 0.6, astro: [-0.4, 0.4, -0.8], ka: 0.5, tam: 0.9994 },
    'materia oscura pro': { sol: [0.55, 0.68, 0.48], k: 1.7, tinte: '#E4DAFF', cie: '#5A3FA6', kc: 0.95, sue: '#1E1240', est: 1, astro: [0.5, 0.4, -0.77], ka: 0.5, tipo: 2, tam: 0.9994 },
    'misterio': { sol: [-0.6, 0.62, 0.5], k: 1.2, tinte: '#FFE9D6', cie: '#8A68C8', kc: 0.72, sue: '#3A2666', est: 1, astro: [-0.4, 0.3, -0.85], ka: 0.7, tipo: 2, tam: 0.998 }
  };
  function ambiente(nivel) {
    var P = PN.PALETA[nivel], L = LUZ[nivel];
    return { cielo: P.cielo.map(lin), astro: G.norma(L.astro), astroC: por(lin(P.luz), L.ka), estrellas: L.est, tipo: L.tipo || 0, tam: L.tam, sol: G.norma(L.sol), solC: por(lin(L.tinte), L.k), cie: por(lin(L.cie), L.kc), sue: por(lin(L.sue), 0.8), niebla: 120 };
  }

  /* ---------- el mundo entero ----------
     Se arma POR PASOS y no de un tirón: en un teléfono barato el mundo completo
     son varias décimas de segundo, y de un tirón la página se quedaría trabada
     sin contestar un toque. Quien lo pide corre un paso, deja respirar al
     teléfono y sigue (mientras tanto se ve el dibujo de siempre).
     op: { cosas: cuántas construyeron sus estrellas, arbol: si ganó el árbol de
     «Diciembre puntual» aquí, sigue: si hay una por venir } */
  function porPasos(nivel, op) {
    op = op || {};
    var o = new Obra(18000), R = ruta(nivel), az = G.semilla(nivel.length * 71 + 9), X = { R: R, az: az, luces: [], humos: [], fuegos: [], toberas: [], toques: [] };
    var c = PN.ISLA[nivel], P = PN.PALETA[nivel], desde = 0, sitios = null, altos = null, cuantas = Math.min(MAX, Math.max(0, op.cosas || 0));
    var pasos = [
      function () { X.I = isla(o, nivel, R); },
      function () { calzada(o, nivel, R); desde = o.n; },
      function () {
        meta(o, R, lin(c.canto[1]));
        /* la tribuna va detrás de la meta: no tapa la pista y le da fondo */
        var p0 = R.p[0], fz = p0[2] - ANCHO - 1.9, a = lin(c.canto[0]), b = lin(c.canto[1]);
        tribuna(o, p0[0] - 6.4, fz, 0, 7.2, a, b, lin(TOLDO[nivel]), az); tribuna(o, p0[0] + 6.4, fz, 0, 7.2, a, b, AMARILLO, az);
        /* y gente suelta al borde de adelante */
        for (var k = 0; k < 34; k++) {
          var i = Math.floor(N * (0.3 + 0.4 * k / 34)), q = R.p[i], l = R.l[i], x = q[0] + l[0] * 2.7, z = q[2] + l[2] * 2.7;
          if (cerca(R, x, z) < 2.4) { x = q[0] - l[0] * 2.7; z = q[2] - l[2] * 2.7; }
          if (z < 4.5 || cerca(R, x, z) < 2.4) continue;
          if (az() < 0.8) gente(o, x + (az() - 0.5) * 0.3, X.I.alto(x, z, 0.8), z + (az() - 0.5) * 0.3, az, 3.14);
        }
      },
      function () { EMBLEMA[nivel](o, X); [[17.0, 3.8], [-16.9, 6.6]].forEach(function (p) { if (cerca(R, p[0], p[1]) > 2.4) farol(o, p[0], 0, p[1], 1.25, X.luces); }); },
      function () {
        /* lo que construyeron sus estrellas (misiones): la bandera, el árbol… */
        sitios = SITIOS[nivel] || (SITIOS[nivel] = repartir(nivel, R, X.I, o, desde));
        for (var i = 0; i < cuantas; i++) cosa(o, i, sitios[i], X.luces);
        if (op.arbol) navideno(o, sitios[MAX], X.luces);
      },
      function () { altos = alturas(o.datos()); }
    ];
    return {
      pasos: pasos,
      listo: function () {
        return { nivel: nivel, datos: o.datos(), altos: altos, ruta: R, luces: X.luces, humos: X.humos, fuegos: X.fuegos, toberas: X.toberas, toques: X.toques, globos: X.globos || [], avion: !!X.avion, gema: X.gema, hoyo: X.hoyo, medallas: X.medallas,
          sitios: sitios, cosas: cuantas, amb: ambiente(nivel), chispa: lin(P.chispa), luz: lin(P.luz) };
      }
    };
  }
  function construir(nivel, op) { var x = porPasos(nivel, op); x.pasos.forEach(function (f) { f(); }); return x.listo(); }

  /* DÓNDE VA CADA COSA. Como en el dibujo (`sitios` de pista-niveles.js), no hay
     una tabla a mano por mundo: se mira qué quedó libre después de armar la isla
     y se reparten lo más lejos posible unas de otras. Son MAX_COSAS sitios y uno
     más para el árbol de Navidad, y salen siempre iguales: lo que la clienta ya
     tiene no se le cambia de puesto cuando gana la siguiente.
     Las cinco primeras de Bronce van donde Joan las vio en el boceto. */
  var SITIOS = {}, MAX = PN.MAX_COSAS, DE_JOAN = { 'bronce': [[0.6, 7.4], [8.6, -4.2], [-9.4, -5.2], [-7.5, -5.7], [4.2, -4.6]] };
  function repartir(nivel, R, I, o, desde) {
    var B = I.B, D = o.d, an = 88, la = 72, ocupa = new Uint8Array(an * la), i, x, z, C = [], ya = [];
    for (i = desde; i < o.n; i += 36) {
      if (Math.max(D[i + 1], D[i + 13], D[i + 25]) < 0.12) continue;
      var x0 = Math.min(D[i], D[i + 12], D[i + 24]) * 2 + an / 2, x1 = Math.max(D[i], D[i + 12], D[i + 24]) * 2 + an / 2, z0 = Math.min(D[i + 2], D[i + 14], D[i + 26]) * 2 + la / 2, z1 = Math.max(D[i + 2], D[i + 14], D[i + 26]) * 2 + la / 2;
      for (z = Math.max(0, z0 | 0); z <= Math.min(la - 1, z1 | 0); z++) for (x = Math.max(0, x0 | 0); x <= Math.min(an - 1, x1 | 0); x++) ocupa[z * an + x] = 1;
    }
    var libre = function (x, z, r) { for (var a = -r; a <= r; a++) for (var b = -r; b <= r; b++) { var u = Math.floor(x * 2 + an / 2) + a, v = Math.floor(z * 2 + la / 2) + b; if (u >= 0 && v >= 0 && u < an && v < la && ocupa[v * an + u]) return false; } return true; };
    /* qué tan adentro del borde queda un punto: 1 es el filo */
    var filo = function (x, z) { var a = Math.atan2(z, x); if (a < 0) a += 6.28319; var b = B[Math.round(a / 6.28319 * LADOS) % LADOS]; return Math.sqrt((x * x + z * z) / (b[0] * b[0] + b[1] * b[1])); };
    for (x = -17; x <= 17; x += 0.75) for (z = -13; z <= 13; z += 0.75) {
      var f = filo(x, z), d = cerca(R, x, z); if (f > 0.9 || d < 3.1 || !libre(x, z, 2)) continue;
      /* vista como se abre la isla, lo que queda delante de la pista la tapa un
         poco: se prefieren los sitios que no */
      var tapa = 0; for (var h = 1; h <= 3; h++) if (cerca(R, x + 0.41 * h, z - 0.91 * h) < 1.5) tapa++;
      C.push({ x: x, z: z, f: f, tapa: tapa });
    }
    function pone(p) { ya.push([p[0], p[1]]); C = C.filter(function (c) { return Math.hypot(c.x - p[0], c.z - p[1]) > 2.1; }); }
    /* primero el del árbol de Navidad: en la orilla y a la vista, para que se
       vea grande sin quitarle sitio a lo que construyen las estrellas */
    var pascua = null; C.forEach(function (c) { var v = c.f * 6 + c.z * 0.22 - c.tapa * 1.5; if (!pascua || v > pascua.v) pascua = { v: v, x: c.x, z: c.z }; });
    pascua = pascua ? [pascua.x, pascua.z] : [-15, 9]; pone(pascua);
    (DE_JOAN[nivel] || []).forEach(pone);
    while (ya.length <= MAX && C.length) {
      var mejor = null; C.forEach(function (c) { var m = 9; ya.forEach(function (y) { m = Math.min(m, Math.hypot(c.x - y[0], (c.z - y[1]) * 1.2)); }); var v = m - c.tapa * 1.1 - Math.max(0, c.f - 0.8) * 6; if (!mejor || v > mejor.v) mejor = { v: v, x: c.x, z: c.z }; });
      pone([mejor.x, mejor.z]);
    }
    /* si a una isla no le cupieran todas, las que falten van en la orilla */
    for (i = 0; ya.length <= MAX; i++) { var g = i * 1.7 + 0.6; ya.push([Math.cos(g) * 15, Math.sin(g) * 11.5]); }
    return ya.slice(1).concat([ya[0]]).map(function (p) { return [p[0], I.alto(p[0], p[1], filo(p[0], p[1])), p[1]]; });
  }
  /* Qué tan alto llega lo que hay en cada metro cuadrado de la isla: con esto la
     cámara escoge un lado desde donde nada tape al carro. */
  var AN = 52, LA = 44;
  function alturas(D) {
    var H = new Float32Array(AN * LA), i, j, x, z;
    for (i = 0; i < D.length; i += 36) {
      var y = Math.max(D[i + 1], D[i + 13], D[i + 25]); if (y < 1.3) continue;
      var x0 = Math.min(D[i], D[i + 12], D[i + 24]), x1 = Math.max(D[i], D[i + 12], D[i + 24]), z0 = Math.min(D[i + 2], D[i + 14], D[i + 26]), z1 = Math.max(D[i + 2], D[i + 14], D[i + 26]);
      if (x1 - x0 > 9 || z1 - z0 > 9) continue;
      for (x = Math.max(0, Math.floor(x0 + AN / 2)); x <= Math.min(AN - 1, Math.floor(x1 + AN / 2)); x++) for (z = Math.max(0, Math.floor(z0 + LA / 2)); z <= Math.min(LA - 1, Math.floor(z1 + LA / 2)); z++) { j = z * AN + x; if (y > H[j]) H[j] = y; }
    }
    return H;
  }
  /* cuánto tapan las cosas a `p` visto desde `ojo` */
  function tapado(H, p, ojo) {
    for (var i = 1, n = 0; i < 22; i++) { var t = i / 22, x = Math.floor(p[0] + (ojo[0] - p[0]) * t + AN / 2), z = Math.floor(p[2] + (ojo[2] - p[2]) * t + LA / 2); if (x < 0 || z < 0 || x >= AN || z >= LA) continue; if (H[z * AN + x] > p[1] + 0.5 + (ojo[1] - p[1] - 0.5) * t) n += t < 0.6 ? 2 : 1; }
    return n;
  }
  /* Lo que construyen las estrellas, en el orden que aprobó Joan (ORDEN_COSAS).
     `i` es cuál de las doce: las que se repiten no salen calcadas, y uno de los
     árboles es un guayacán amarillo, que es de acá. */
  function cosa(o, i, p, luces) {
    var q = PN.ORDEN_COSAS[i], x = p[0], y = p[1], z = p[2], g = (i * 37 % 7 - 3) * 0.07, j;
    if (q === 'farol') farol(o, x, y, z, 1.35, luces);
    if (q === 'bandera') bandera(o, x, y, z, 3.0, AMARILLO, 0.2);
    if (q === 'arbol') {
      if (i === 5) { arbol(o, x, y, z, 1.2, lin('#F2C230'), lin('#C98A1A'), 0.5); for (j = 0; j < 9; j++) o.caja(x + Math.cos(j * 2.4) * (0.5 + j * 0.09), y + 0.03, z + Math.sin(j * 2.4) * (0.5 + j * 0.09), 0.13, 0.03, 0.13, AMARILLO); }
      else if (i === 8) pino(o, x, y, z, 1.25, lin('#3F7F5A'));
      else arbol(o, x, y, z, i === 1 ? 1.15 : 1.0, lin('#4F8A5C'), lin('#2F5A3C'));
    }
    if (q === 'banca') { o.guarda(); o.mueve(x, y, z).gira(0.3 + g).caja(0, 0.42, 0, 1.7, 0.12, 0.56, lin('#C08A5E')).caja(0, 0.72, -0.26, 1.7, 0.42, 0.1, lin('#9A6A45')).caja(-0.66, -0.1, 0, 0.12, 0.54, 0.5, NEGRO).caja(0.66, -0.1, 0, 0.12, 0.54, 0.5, NEGRO).suelta(); }
    if (q === 'puesto') {
      o.guarda(); o.mueve(x, y, z).gira(g - 0.1).caja(0, -0.1, 0, 2.2, 1.0, 1.1, lin('#B98B5E'), { arriba: lin('#D9AE7E') });
      [-1, 1].forEach(function (s) { o.tubo(s, 0.8, -0.45, 0.05, 0.05, 1.3, 4, NEGRO).tubo(s, 0.8, 0.5, 0.05, 0.05, 1.0, 4, NEGRO); });
      for (j = 0; j < 6; j++) { var a = -1.3 + j * 0.433; o.cuad([a, 1.75, 0.85], [a + 0.433, 1.75, 0.85], [a + 0.433, 2.25, -0.6], [a, 2.25, -0.6], j % 2 ? BLANCO : lin(i === 4 ? '#C0392B' : '#2E7FA6'), 0.08); }
      for (j = 0; j < 6; j++) o.bola(-0.8 + j * 0.32, 1.02, 0.1, 0.17, FIESTA[j % 5], { gruesa: true }); o.suelta();
    }
  }
  /* la que sigue, sola: el juego la pinta de azul transparente, por venir */
  function porVenir(m) { if (m.cosas >= MAX) return null; var o = new Obra(400); cosa(o, m.cosas, m.sitios[m.cosas], null); return o.datos(); }

  /* El árbol de Navidad de «Diciembre puntual» (18-nov-2026): es de los que se
     ganan pagando a tiempo en diciembre, no de los que construyen las estrellas. */
  function navideno(o, p, luces) {
    var k = 1.5, i, j, a, v = [lin('#2E7D4F'), lin('#3F9A63')], bolas = ['#F5C542', '#4FA3FF', '#FBF7F4', '#FF9BD2'].map(lin), pisos = [[0.5, 1.25, 1.15], [1.15, 1.0, 1.05], [1.75, 0.74, 0.95], [2.3, 0.46, 0.8]];
    o.guarda(); o.mueve(p[0], p[1], p[2]).escala(k).tubo(0, -0.15, 0, 0.17, 0.14, 0.75, 6, lin('#6B4A2F')).caja(0, -0.1, 0, 0.8, 0.34, 0.8, lin('#B98B5E'), { tapa: [1.15, 1.15] });
    pisos.forEach(function (q, n) { o.tubo(0, q[0], 0, q[1], 0.04, q[2], 9, v[n % 2], { giro: n * 0.35 });
      for (i = 0; i < 9 - n * 2; i++) { a = i / (9 - n * 2) * 6.283 + n * 0.5; o.bola(Math.cos(a) * q[1] * 0.93, q[0] + 0.07, Math.sin(a) * q[1] * 0.93, 0.095, bolas[(i + n) % 4], { brillo: 0.75, gruesa: true }); } });
    /* la estrella, por las dos caras */
    var e = []; for (j = 0; j < 10; j++) { a = j / 10 * 6.283 + 1.5708; var r = j % 2 ? 0.15 : 0.36; e.push([Math.cos(a) * r, Math.sin(a) * r]); }
    o.guarda(); o.mueve(0, 3.32, 0).gira(-0.3).recorte(e, -0.06, 0.06, lin('#FFE07A'), AMARILLO, 0.95).suelta(); o.suelta();
    luces.push({ p: [p[0], p[1] + 3.32 * k, p[2]], c: lin('#FFE07A'), r: 2.6, a: 0.75 }, { p: [p[0], p[1] + 1.6 * k, p[2] + 0.6], c: lin('#FFD98A'), r: 2.8, a: 0.22 });
  }

  /* ---------- las piezas que se mueven ----------
     (el carro, la moto, la bici, el bus y a pie: app/pista-3d-personajes.js) */
  /* el nombre como lo sabe escribir ALFA: en mayúsculas y sin tildes; la Ñ se queda */
  function limpio(s) { return String(s || '').toUpperCase().replace(/Ñ/g, '~').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/~/g, 'Ñ').replace(/[^A-ZÑ]/g, ''); }
  function placa(o, letra, t, tinta, papel) {
    for (var i = 0; i < 14; i++) { var a = i / 14 * 6.283, b = (i + 1) / 14 * 6.283, r = t * 5.4; o.tri([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(b) * r, Math.sin(b) * r, 0], papel, 0.25); }
    var g = ALFA[letra]; for (var f = 0; f < 7; f++) for (var c = 0; c < 5; c++) if (g[f * 5 + c] === '1') { var x = (c - 2.5) * t, y = (3.5 - f) * t; o.cuad([x, y - t, 0.012], [x + t, y - t, 0.012], [x + t, y, 0.012], [x, y, 0.012], tinta); }
  }
  /* la piedra de un pago: una medalla de canto, con chulo si fue en la fecha */
  function medalla(sello) {
    var o = new Obra(), m = sello ? AMARILLO : lin('#C9CED6'), h = por(m, 0.55), n = por(NEGRO, 1.2);
    for (var i = 0; i < 22; i++) { var a = i / 22 * 6.283, b = (i + 1) / 22 * 6.283, c = function (g, r, z) { return [Math.cos(g) * r, Math.sin(g) * r, z]; };
      o.cuad(c(a, 0.62, 0.1), c(a, 0.62, -0.1), c(b, 0.62, -0.1), c(b, 0.62, 0.1), i % 2 ? m : h, 0.1);
      for (var s = -1; s <= 1; s += 2) o.cuad(c(a, 0.62, s * 0.1), c(b, 0.62, s * 0.1), c(b, 0.48, s * 0.1), c(a, 0.48, s * 0.1), m, 0.3).tri(c(a, 0.48, s * 0.07), c(b, 0.48, s * 0.07), [0, 0, s * 0.07], sello ? por(m, 0.8) : h, 0.22); }
    [-1, 1].forEach(function (s) { var z = s * 0.085, w = function (x, y) { return [x * s, y, z]; }; if (sello) o.cuad(w(-0.3, 0.02), w(-0.2, 0.12), w(-0.06, -0.02), w(-0.06, -0.22), n).cuad(w(-0.06, -0.22), w(-0.06, -0.02), w(0.22, 0.28), w(0.32, 0.18), n); else o.cuad(w(-0.24, -0.07), w(0.24, -0.07), w(0.24, 0.07), w(-0.24, 0.07), n); });
    return o.datos();
  }
  /* la misma, acostada en la calzada: por aquí ya pasó */
  function sellado(sello, donde) { var o = donde || new Obra(), m = sello ? AMARILLO : lin('#C9CED6'); o.tubo(0, 0, 0, 0.5, 0.46, 0.06, 18, m, { brillo: 0.35 }).tubo(0, 0.06, 0, 0.36, 0.36, 0.01, 18, por(m, 0.6), { brillo: 0.2 }); if (sello) o.cuad([-0.2, 0.08, 0.02], [-0.06, 0.08, 0.16], [-0.06, 0.08, 0.02], [-0.13, 0.08, -0.06], NEGRO).cuad([-0.06, 0.08, 0.16], [0.24, 0.08, -0.14], [0.16, 0.08, -0.22], [-0.06, 0.08, 0.02], NEGRO); return o.datos(); }
  function sellos(R, pagos) { var o = new Obra(); pagos.forEach(function (p) { var e = enRuta(R, p.f); o.guarda(); o.an = [7, Math.max(0, p.f - 0.0005)]; o.mueve(e.p[0], e.p[1] + 0.05, e.p[2]).gira(Math.atan2(-e.t[2], e.t[0]) - 1.5708).cabecea(-Math.asin(e.t[1])).escala(1.36, 1.1, 1.36); sellado(p.sello, o); o.suelta(); }); return o.datos(); }
  function turbos(R, lista) {
    var d = [], f = flecha([0.5, 0.9, 1]);
    lista.forEach(function (t) { var e = enRuta(R, t[0]), n = G.norma(G.cruz(e.l, e.t)); if (n[1] < 0) n = por(n, -1);
      for (var j = -1; j <= 1; j++) for (var i = 0; i < f.length; i += 7) { var a = f[i] * 0.72 + j * 0.72, b = f[i + 2] * 0.72 + t[1] * 0.8; d.push(e.p[0] + e.t[0] * a + e.l[0] * b + n[0] * 0.06, e.p[1] + e.t[1] * a + n[1] * 0.06, e.p[2] + e.t[2] * a + e.l[2] * b + n[2] * 0.06, f[i + 3], f[i + 4], f[i + 5], f[i + 6] * (0.55 + 0.22 * (j + 1))); } });
    return d;
  }
  function globo(col) { var o = new Obra(), c = lin(col); for (var i = 0; i < 12; i++) for (var k = 0; k < 7; k++) { var a = i / 12 * 6.283, b = (i + 1) / 12 * 6.283, r = function (t) { return Math.sin(Math.pow(t, 0.8) * 3.0) * 1.5 + 0.05; }, y = function (t) { return 2.1 - t * 3.7; }, p = function (g, t) { return [Math.cos(g) * r(t), y(t), Math.sin(g) * r(t)]; }; o.cuad(p(a, (k + 1) / 7), p(b, (k + 1) / 7), p(b, k / 7), p(a, k / 7), i % 2 ? c : BLANCO, 0.06); } o.caja(0, -2.7, 0, 0.62, 0.5, 0.62, lin('#9A6A45')); [-1, 1].forEach(function (s) { o.caja(s * 0.27, -2.2, 0.27, 0.03, 0.7, 0.03, NEGRO).caja(s * 0.27, -2.2, -0.27, 0.03, 0.7, 0.03, NEGRO); }); return o.datos(); }
  function avion() { var o = new Obra(), b = lin('#FFFFFF'), g = lin('#8FA0B2'), r = lin('#E5484D'); o.guarda(); o.ladea(-1.5708).tubo(0, -2.1, 0, 0.1, 0.36, 1.2, 8, b).tubo(0, -0.9, 0, 0.36, 0.36, 1.9, 8, b).tubo(0, 1.0, 0, 0.36, 0.05, 0.9, 8, r).suelta(); [-1, 1].forEach(function (s) { o.cuad([0.6, 0, s * 0.3], [-0.5, 0, s * 0.3], [-1.3, 0.06, s * 2.7], [-0.8, 0.06, s * 2.7], g).cuad([-1.5, 0.1, s * 0.15], [-2.0, 0.1, s * 0.15], [-2.3, 0.14, s * 1.0], [-2.0, 0.14, s * 1.0], g); }); o.tri([-1.4, 0.2, 0], [-2.2, 0.2, 0], [-2.3, 1.2, 0], r); return o.datos(); }
  function gema() { var o = new Obra(); gemaEn(o); return o.datos(); }
  function gemaEn(o) { var n = 8, c = [lin('#FFFFFF'), lin('#B9ECFB'), lin('#5FB7DA')]; o.br = 0.28; for (var i = 0; i < n; i++) { var a = i / n * 6.283, b = (i + 1) / n * 6.283, m = (a + b) / 2, p = function (g, r, y) { return [Math.cos(g) * r, y, Math.sin(g) * r]; }; o.tri([0, 1.0, 0], p(a, 1.0, 1.0), p(b, 1.0, 1.0), c[0]).tri(p(a, 1.0, 1.0), p(m, 1.8, 0.2), p(b, 1.0, 1.0), c[1]).tri(p(a, 1.0, 1.0), p(m - 0.785, 1.8, 0.2), p(m, 1.8, 0.2), c[0]).tri(p(m - 0.785, 1.8, 0.2), [0, -2.1, 0], p(m, 1.8, 0.2), i % 2 ? c[2] : c[1]); } }
  function hoyo() { var o = new Obra(); hoyoEn(o); return o.datos(); }
  function hoyoEn(o) { o.bola(0, 0, 0, 1.45, por(NEGRO, 0.05)); var tr = [[1.62, 1.86, '#FFF3E4'], [1.86, 2.2, '#FFC2E8'], [2.2, 2.62, '#FF86D2'], [2.62, 3.0, '#B45CFF'], [3.12, 3.4, '#6E4DF2'], [3.52, 3.62, '#8FD8FF']]; for (var i = 0; i < 56; i++) { var a = i / 56 * 6.283, b = (i + 1) / 56 * 6.283, p = function (g, r) { return [Math.cos(g) * r, 0, Math.sin(g) * r]; }; tr.forEach(function (q) { o.cuad(p(a, q[0]), p(b, q[0]), p(b, q[1]), p(a, q[1]), por(lin(q[2]), 0.82 + 0.18 * Math.sin(a * 3 + q[0] * 4)), 1); }); } }
  function nube() { var o = new Obra(), az = G.semilla(5); [[0, 0, 1.6], [1.5, -0.1, 1.15], [-1.5, -0.15, 1.1], [2.6, -0.3, 0.7], [-2.5, -0.35, 0.7], [0.5, 0.4, 1.1]].forEach(function (q) { o.bola(q[0], q[1], (az() - 0.5) * 0.8, q[2], BLANCO, { k: [1, 0.56, 0.8] }); }); return o.datos(); }
  var ESPACIO = { 'materia oscura pro': 1, 'misterio': 1 };
  function fondo(nivel, sigue) {
    var o = new Obra(), az = G.semilla(nivel.length * 41 + 3), P = PN.PALETA[nivel], c = PN.ISLA[nivel], luz = lin(P.luz), cielo = lin(P.cielo[2]), i, k;
    for (i = 0; i < 13; i++) {
      var a = i / 13 * 6.283 + az() * 0.3, r = 31 + az() * 26, y = i % 3 === 2 ? 5 + az() * 9 : -15 + az() * 9, s = 1.5 + az() * 2.1, col = mez(mez(luz, BLANCO, 0.45), cielo, 0.3);
      o.guarda(); o.mueve(Math.cos(a) * r, y, Math.sin(a) * r).gira(-a + 1.5708).escala(s); o.an = [6, az()];
      if (ESPACIO[nivel]) { if (i % 2) o.bola(0, 0, 0, 0.7, lin(c.roca[0]), { ruido: 0.55, col2: lin(c.roca[1]), vario: 0.3 }); else { o.bola(0, 0, 0, 0.55 + az() * 0.4, [lin('#FF9BD2'), lin('#8FE6FF'), lin('#FFE7A3'), lin('#B49CFF')][(i / 2 | 0) % 4], { col2: lin('#2A1C5E') }); if (i % 4 === 0) for (k = 0; k < 24; k++) { var g = k / 24 * 6.283, h = (k + 1) / 24 * 6.283, p = function (z, q) { return [Math.cos(z) * q, Math.sin(z) * q * 0.28, Math.sin(z) * q]; }; o.cuad(p(g, 1.25), p(h, 1.25), p(h, 1.7), p(g, 1.7), lin('#F8D677'), 0.35); } } }
      else [[0, 0, 1.5], [1.5, -0.12, 1.05], [-1.5, -0.16, 1.0]].concat(i % 2 ? [[2.5, -0.3, 0.6]] : [[0.5, 0.45, 0.9]]).forEach(function (q) { o.bola(q[0], q[1], (az() - 0.5) * 0.5, q[2], col, { k: [1.1, 0.5, 0.8], col2: mez(col, cielo, 0.55), brillo: 0.12 }); });
      o.suelta();
    }
    [[-29, -4, -15, 1.7], [29, -3, -6, 1.2], [27, -9, 13, 1.1], [-27, 5, 12, 0.9]].forEach(function (p) { o.guarda(); o.mueve(p[0], p[1], p[2]).escala(p[3]); islita(o, nivel); o.suelta(); });
    if (sigue) { o.guarda(); o.mueve(LEJOS[0], LEJOS[1], LEJOS[2]).gira(-0.35).escala(0.34); lejano(o, sigue); o.suelta(); }
    return o.datos();
  }
  /* El horizonte: dos filas de cerros muy al fondo. Solo se ven corriendo, y
     son lo que hace sentir que la pista dobla. */
  var CERROS = { 'hierro': [26, 1.5, 0, 1], 'aluminio': [9, 0.6, 0, 2], 'bronce': [20, 0.9, 0.62, 3], 'plata': [15, 0.8, 0, 4], 'oro': [17, 1.2, 0, 5], 'platino': [30, 1.9, 0, 6], 'diamante': [28, 2.6, 0, 7] };
  function serrania(o, nivel) {
    var q = CERROS[nivel]; if (!q) return; var P = PN.PALETA[nivel], a = lin(P.lejos), b = lin(P.medio || P.lejos), hz = lin(P.cielo[2]);
    [[205, 1.25, mez(a, hz, 0.62), 11], [150, 0.8, mez(b, hz, 0.4), 37]].forEach(function (f, fi) {
      var az = G.semilla(q[3] * 17 + f[3]), n = 44, h = [], i; for (i = 0; i < n; i++) { var r = Math.pow(az(), q[1]); if (q[2]) r = r > 0.45 ? q[2] + az() * 0.12 : 0.14 + az() * 0.1; h.push(-6 + q[0] * f[1] * (0.18 + r)); }
      for (i = 0; i < n; i++) { var j = (i + 1) % n, A = i / n * 6.283, B = (i + 1) / n * 6.283, p = function (g, y) { return [Math.cos(g) * f[0], y, Math.sin(g) * f[0]]; }, c1 = por(f[2], 0.9 + az() * 0.2), m = (A + B) / 2, hm = q[2] ? Math.max(h[i], h[j]) : (h[i] + h[j]) / 2 + (az() - 0.35) * q[0] * 0.5 * f[1];
        [[A, h[i], m, hm], [m, hm, B, h[j]]].forEach(function (s) { var pie = -30; [[0, 0.34, 0.82], [0.34, 0.68, 0.46], [0.68, 1, 0.08]].forEach(function (z) { var y = function (q, t) { return pie + (q - pie) * t; }; o.cuad(p(s[0], y(s[1], z[0])), p(s[0], y(s[1], z[1])), p(s[2], y(s[3], z[1])), p(s[2], y(s[3], z[0])), mez(c1, hz, z[2]), 0.7); }); }); }
    });
  }
  function cerros(nivel) { if (!CERROS[nivel]) return null; var o = new Obra(); serrania(o, nivel); return o.datos(); }
  /* dónde flota el mundo que sigue, visto desde este */
  var LEJOS = [34, 9, -37];
  function lejano(o, nivel) {
    var R = ruta(nivel), X = { R: R, az: G.semilla(5), luces: [], humos: [], fuegos: [], toberas: [], toques: [] }, P = PN.PALETA[nivel], as = lin(P.pista), k1 = lin(P.kerb[1]);
    X.I = isla(o, nivel, R);
    for (var i = 0; i < N; i += 4) { var a = R.p[i], b = R.p[(i + 4) % N], l = R.l[i], m = R.l[(i + 4) % N], q = function (p, l, w, y) { return [p[0] + l[0] * w, p[1] + y, p[2] + l[2] * w]; }; o.cuad(q(a, l, -1.5, 0), q(a, l, 1.5, 0), q(b, m, 1.5, 0), q(b, m, -1.5, 0), as); [-1, 1].forEach(function (s) { o.cuad(q(a, l, s * 1.5, 0), q(a, l, s * 1.9, 0.1), q(b, m, s * 1.9, 0.1), q(b, m, s * 1.5, 0), k1).cuad(q(a, l, s * 1.9, 0.1), q(a, l, s * 2, -1.6), q(b, m, s * 2, -1.6), q(b, m, s * 1.9, 0.1), por(as, 1.6)); }); }
    EMBLEMA[nivel](o, X); if (X.gema) { o.guarda(); o.mueve(X.gema[0], X.gema[1], X.gema[2]); gemaEn(o); o.suelta(); } if (X.hoyo) { o.guarda(); o.mueve(X.hoyo[0], X.hoyo[1], X.hoyo[2]).cabecea(0.35); hoyoEn(o); o.suelta(); }
  }
  function islote(nivel) { var o = new Obra(); islita(o, nivel); return o.datos(); }
  function islita(o, nivel) { var c = PN.ISLA[nivel], a = lin(c.suelo[0]), r = lin(c.roca[0]), h = lin(c.roca[1]), az = G.semilla(nivel.length + 3), n = 12, P = []; for (var i = 0; i < n; i++) P.push(0.85 + az() * 0.3); for (i = 0; i < n; i++) { var j = (i + 1) % n, A = i / n * 6.283, B = j / n * 6.283, p = function (g, r, y) { return [Math.cos(g) * r, y, Math.sin(g) * r]; }; o.tri([0, 0.15, 0], p(A, 2 * P[i], 0), p(B, 2 * P[j], 0), por(a, 0.85 + az() * 0.3)).tri(p(A, 2 * P[i], 0), p(A, 1.2 * P[i], -1.4), p(B, 2 * P[j], 0), r).tri(p(B, 2 * P[j], 0), p(A, 1.2 * P[i], -1.4), p(B, 1.2 * P[j], -1.4), mez(r, h, 0.4)).tri(p(A, 1.2 * P[i], -1.4), [0, -3, 0], p(B, 1.2 * P[j], -1.4), h); } arbol(o, 0.5, 0.05, -0.3, 0.62, mez(a, lin('#3F9A63'), 0.6), r); }
  /* luces: la columna de «aquí vas», el haz de los faros y el rayo de la meta */
  function columnaLuz(r, h, c, a) { var d = [], n = 18; for (var i = 0; i < n; i++) { var p = i / n * 6.283, q = (i + 1) / n * 6.283, A = [Math.cos(p) * r, Math.sin(p) * r], B = [Math.cos(q) * r, Math.sin(q) * r]; [[A, 0, a], [B, 0, a], [B, h, 0], [A, 0, a], [B, h, 0], [A, h, 0]].forEach(function (x) { d.push(x[0][0], x[1], x[0][1], c[0], c[1], c[2], x[2]); }); } return d; }
  function anilloLuz(r0, r1, c, a) { var d = [], n = 30; for (var i = 0; i < n; i++) { var p = i / n * 6.283, q = (i + 1) / n * 6.283, P = function (g, r) { return [Math.cos(g) * r, 0, Math.sin(g) * r]; }; [[P(p, r0), 0], [P(q, r0), 0], [P(q, (r0 + r1) / 2), a], [P(p, r0), 0], [P(q, (r0 + r1) / 2), a], [P(p, (r0 + r1) / 2), a], [P(p, (r0 + r1) / 2), a], [P(q, (r0 + r1) / 2), a], [P(q, r1), 0], [P(p, (r0 + r1) / 2), a], [P(q, r1), 0], [P(p, r1), 0]].forEach(function (x) { d.push(x[0][0], x[0][1], x[0][2], c[0], c[1], c[2], x[1]); }); } return d; }
  function flecha(c) { var d = [], v = [[[-0.5, 0, -0.62], [0.25, 0, 0], [0.62, 0, 0]], [[-0.5, 0, -0.62], [0.62, 0, 0], [-0.14, 0, -0.62]], [[-0.5, 0, 0.62], [0.25, 0, 0], [0.62, 0, 0]], [[-0.5, 0, 0.62], [0.62, 0, 0], [-0.14, 0, 0.62]]]; v.forEach(function (t) { t.forEach(function (p) { d.push(p[0], p[1], p[2], c[0], c[1], c[2], 0.85); }); }); return d; }

  raiz.Mundos3D = { VERSION: VERSION, N: N, ANCHO: ANCHO, ruta: ruta, enRuta: enRuta, cerca: cerca, borde: borde, construir: construir, porPasos: porPasos, porVenir: porVenir, tapado: tapado, ambiente: ambiente, letras: letras, placa: placa, ALFA: ALFA, limpio: limpio, medalla: medalla, sellado: sellado, sellos: sellos, turbos: turbos, globo: globo, avion: avion, gema: gema, hoyo: hoyo, fondo: fondo, cerros: cerros, LEJOS: LEJOS, islote: islote, columnaLuz: columnaLuz, anilloLuz: anilloLuz, flecha: flecha, FIESTA: FIESTA, ELIXIR: ELIXIR, CLARO: CLARO, AMARILLO: AMARILLO, BLANCO: BLANCO, NEGRO: NEGRO };
})(typeof window !== 'undefined' ? window : globalThis);
