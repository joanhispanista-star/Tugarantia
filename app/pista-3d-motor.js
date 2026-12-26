/* ============================================================================
 * EL MOTORCITO 3D DE LA PISTA — 26-dic-2026
 *
 * Joan, 25-dic: «sigue puliendo pista, los graficos y que se vean mas
 * interactivos como un juego»; vio el boceto y dijo «Sí, en 3D». Hasta ese día
 * la isla era un dibujo (SVG): no se podía girar ni recorrer por dentro. Esto
 * la vuelve un objeto de verdad, con luz y sombra, usando la tarjeta gráfica
 * del teléfono (WebGL 1, que traen los Android de los últimos diez años). Sin
 * librerías: la más chica pesa cinco veces lo que pesa este archivo.
 *
 * Son cinco archivos y van en este orden:
 *   pista-3d-motor.js       este: cuentas, figuras y pintar
 *   pista-3d-mundos.js      las nueve islas (con las tablas de pista-niveles.js)
 *   pista-3d-personajes.js  carro, moto, bici, bus y a pie
 *   pista-3d-juego.js       girar, correr, recoger los pagos, la cámara
 *   pista-3d.js             la puerta: decide si este teléfono puede, trae los
 *                           otros cuatro y, si algo falla, deja el dibujo
 *
 * LO QUE LO HACE BARATO:
 *   · el mundo entero es UNA malla quieta: se sube una vez y se pinta de un
 *     tirón. Lo que se mueve solo (público, banderines, hojas) lo mueve la
 *     tarjeta, no el procesador;
 *   · la sombra del mundo se calcula una vez, no en cada cuadro;
 *   · si el teléfono se demora, baja la resolución solo (ver `cuidar`), y si ni
 *     así alcanza lo dice (`rendido`) para que vuelva el dibujo;
 *   · no hay filtros ni pasadas de más: los brillos son dibujos sumados.
 * ==========================================================================*/
(function () { try { var s = document.currentScript; if (s && s.src) (window.TG_LLEGARON = window.TG_LLEGARON || {})[s.src] = 1; } catch (e) {} })();
(function (raiz) {
  'use strict';
  var VERSION = '2026-12-26';

  /* ---------- cuentas ---------- */
  function lin(h) { return [1, 3, 5].map(function (i) { return Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2); }); }
  function mez(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function por(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  /* azar que siempre da lo mismo: la isla de hoy es la de mañana */
  function semilla(n) { var x = n >>> 0 || 1; return function () { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }
  function resta(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cruz(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function punto(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norma(a) { var l = Math.sqrt(punto(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function suave(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  /* ---------- matrices, por columnas (como las pide WebGL) ---------- */
  var M4 = {
    por: function (a, b) {
      var o = new Float32Array(16);
      for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3];
      return o;
    },
    persp: function (fov, asp, n, f) { var t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
    orto: function (w, h, n, f) { return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]); },
    mirar: function (e, c, u) {
      var z = norma(resta(e, c)), x = norma(cruz(u, z)), y = cruz(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -punto(x, e), -punto(y, e), -punto(z, e), 1]);
    },
    /* poner una pieza: primero se escala, luego se ladea (z), cabecea (x) y gira (y) */
    pieza: function (p, giro, k, ladeo, cabeceo) {
      k = k == null ? 1 : k; var kx = k.length ? k[0] : k, ky = k.length ? k[1] : k, kz = k.length ? k[2] : k;
      var a = Math.cos(giro || 0), b = Math.sin(giro || 0), c = Math.cos(ladeo || 0), d = Math.sin(ladeo || 0), e = Math.cos(cabeceo || 0), f = Math.sin(cabeceo || 0);
      /* R = Ry · Rx · Rz */
      var r = [a * c + b * f * d, e * d, -b * c + a * f * d, -a * d + b * f * c, e * c, b * d + a * f * c, b * e, -f, a * e];
      return new Float32Array([r[0] * kx, r[1] * kx, r[2] * kx, 0, r[3] * ky, r[4] * ky, r[5] * ky, 0, r[6] * kz, r[7] * kz, r[8] * kz, 0, p[0], p[1], p[2], 1]);
    },
    /* un hueso: lleva una pieza de alto 1, parada en el origen, a ir de `a` a
       `b`. Con esto se mueven las piernas y los brazos. */
    hueso: function (a, b) {
      var d = resta(b, a), l = Math.sqrt(punto(d, d)) || 0.0001, y = [d[0] / l, d[1] / l, d[2] / l];
      var x = norma(cruz(y, Math.abs(y[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), z = cruz(x, y);
      return new Float32Array([x[0], x[1], x[2], 0, y[0] * l, y[1] * l, y[2] * l, 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1]);
    },
    lleva: function (m, p) { var w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w]; }
  };

  /* ---------- la obra: con qué se arman las figuras ----------
     Todo son caras planas de un solo color: el ojo las lee como facetas y no
     hacen falta fotos ni texturas. Cada vértice lleva doce números: sitio (3),
     hacia dónde mira (3), color (3), brillo propio (0 a 1) y cómo se mueve solo
     (tipo y fase):
       1 público que salta · 2 tela al viento · 3 hojas · 5 estela (fase = por
       dónde va de la vuelta) · 6 nubes · 7 sello de un pago (fase = igual)
     Los números se escriben derecho en su memoria final, que crece al doble
     cuando se llena. Antes iban a una lista y se copiaban al terminar: esa
     copia y la basura que dejaba eran la mitad de lo que tardaba armar una
     isla, y en un teléfono barato eso es un segundo con la pantalla trabada. */
  function Obra(caras) { this.d = new Float32Array((caras || 1500) * 36); this.n = 0; this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.pila = []; this.an = [0, 0]; this.br = 0; }
  Obra.prototype = {
    guarda: function () { this.pila.push([this.m, this.an, this.br]); return this; },
    suelta: function () { var x = this.pila.pop(); this.m = x[0]; this.an = x[1]; this.br = x[2]; return this; },
    aplica: function (r) {
      var a = this.m, o = new Array(12);
      for (var i = 0; i < 3; i++) for (var j = 0; j < 4; j++) o[i * 4 + j] = a[i * 4] * r[j] + a[i * 4 + 1] * r[4 + j] + a[i * 4 + 2] * r[8 + j] + (j === 3 ? a[i * 4 + 3] : 0);
      this.m = o; return this;
    },
    mueve: function (x, y, z) { return this.aplica([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); },
    gira: function (a) { var c = Math.cos(a), s = Math.sin(a); return this.aplica([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); },
    ladea: function (a) { var c = Math.cos(a), s = Math.sin(a); return this.aplica([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); },
    cabecea: function (a) { var c = Math.cos(a), s = Math.sin(a); return this.aplica([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); },
    escala: function (x, y, z) { if (y == null) y = z = x; return this.aplica([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]); },
    /* una cara de tres puntas. `fase` puede ser una por punta (la tela, la estela) */
    tri: function (a, b, c, col, br, fa, fb, fc) {
      var m = this.m, v = this.d, i = this.n, e = br == null ? this.br : br, t = this.an[0], f = this.an[1];
      if (i + 36 > v.length) { v = new Float32Array(v.length * 2); v.set(this.d); this.d = v; }
      var ax = m[0] * a[0] + m[1] * a[1] + m[2] * a[2] + m[3], ay = m[4] * a[0] + m[5] * a[1] + m[6] * a[2] + m[7], az = m[8] * a[0] + m[9] * a[1] + m[10] * a[2] + m[11];
      var bx = m[0] * b[0] + m[1] * b[1] + m[2] * b[2] + m[3], by = m[4] * b[0] + m[5] * b[1] + m[6] * b[2] + m[7], bz = m[8] * b[0] + m[9] * b[1] + m[10] * b[2] + m[11];
      var cx = m[0] * c[0] + m[1] * c[1] + m[2] * c[2] + m[3], cy = m[4] * c[0] + m[5] * c[1] + m[6] * c[2] + m[7], cz = m[8] * c[0] + m[9] * c[1] + m[10] * c[2] + m[11];
      var ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az;
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      var r = col[0], g = col[1], q = col[2];
      v[i] = ax; v[i + 1] = ay; v[i + 2] = az; v[i + 3] = nx; v[i + 4] = ny; v[i + 5] = nz; v[i + 6] = r; v[i + 7] = g; v[i + 8] = q; v[i + 9] = e; v[i + 10] = t; v[i + 11] = fa == null ? f : fa;
      v[i + 12] = bx; v[i + 13] = by; v[i + 14] = bz; v[i + 15] = nx; v[i + 16] = ny; v[i + 17] = nz; v[i + 18] = r; v[i + 19] = g; v[i + 20] = q; v[i + 21] = e; v[i + 22] = t; v[i + 23] = fb == null ? f : fb;
      v[i + 24] = cx; v[i + 25] = cy; v[i + 26] = cz; v[i + 27] = nx; v[i + 28] = ny; v[i + 29] = nz; v[i + 30] = r; v[i + 31] = g; v[i + 32] = q; v[i + 33] = e; v[i + 34] = t; v[i + 35] = fc == null ? f : fc;
      this.n = i + 36; return this;
    },
    cuad: function (a, b, c, d, col, br, fa, fb, fc, fd) { this.tri(a, b, c, col, br, fa, fb, fc); return this.tri(a, c, d, col, br, fa, fc, fd); },
    /* caja de pie sobre y: `tapa` achica la cara de arriba (bisel) */
    caja: function (x, y, z, w, h, d, col, o) {
      o = o || {}; var tw = (o.tapa ? o.tapa[0] : 1) * w / 2, td = (o.tapa ? o.tapa[1] : 1) * d / 2, dx = o.corre || 0, b = o.brillo; w /= 2; d /= 2;
      var A = [x - w, y, z + d], B = [x + w, y, z + d], C = [x + w, y, z - d], D = [x - w, y, z - d];
      var E = [x - tw + dx, y + h, z + td], F = [x + tw + dx, y + h, z + td], G = [x + tw + dx, y + h, z - td], H = [x - tw + dx, y + h, z - td];
      this.cuad(A, B, F, E, col, b).cuad(B, C, G, F, col, b).cuad(C, D, H, G, col, b).cuad(D, A, E, H, col, b).cuad(E, F, G, H, o.arriba || col, b);
      if (o.fondo) this.cuad(D, C, B, A, col, b);
      return this;
    },
    /* cilindro, cono o lápiz: n lados, radio abajo y arriba */
    tubo: function (x, y, z, r0, r1, h, n, col, o) {
      o = o || {}; var b = o.brillo, g = o.giro || 0;
      for (var i = 0; i < n; i++) {
        var a = g + i / n * 6.28319, c = g + (i + 1) / n * 6.28319, ca = Math.cos(a), sa = Math.sin(a), cc = Math.cos(c), sc = Math.sin(c);
        var A = [x + ca * r0, y, z - sa * r0], B = [x + cc * r0, y, z - sc * r0], C = [x + cc * r1, y + h, z - sc * r1], D = [x + ca * r1, y + h, z - sa * r1];
        if (r0 > 0.001) this.tri(A, B, C, col, b); if (r1 > 0.001) this.tri(A, C, D, col, b);
        if (r1 > 0.001 && !o.hueco) this.tri([x, y + h, z], D, C, o.arriba || col, o.brilloArriba != null ? o.brilloArriba : b);
        if (o.fondo) this.tri([x, y, z], B, A, col, b);
      }
      return this;
    },
    /* un palo de `a` hasta `b`: tubos de marco, horquillas, brazos quietos */
    palo: function (a, b, r0, r1, n, col, o) {
      this.guarda(); var m = M4.hueso(a, b), l = Math.sqrt(punto(resta(b, a), resta(b, a))) || 0.0001;
      this.aplica([m[0], m[4] / l, m[8], m[12], m[1], m[5] / l, m[9], m[13], m[2], m[6] / l, m[10], m[14]]).tubo(0, 0, 0, r0, r1, l, n, col, o);
      return this.suelta();
    },
    /* rueda: un tubo acostado a lo largo de z */
    rueda: function (x, y, z, r, w, n, col, rin) {
      for (var i = 0; i < n; i++) {
        var a = i / n * 6.28319, c = (i + 1) / n * 6.28319, A = [x + Math.cos(a) * r, y + Math.sin(a) * r], B = [x + Math.cos(c) * r, y + Math.sin(c) * r];
        var wi = w * 0.34, q = 0.88, A1 = [x + (A[0] - x) * q, y + (A[1] - y) * q], B1 = [x + (B[0] - x) * q, y + (B[1] - y) * q], tc = i % 2 ? col : por(col, 1.7);
        this.cuad([A[0], A[1], z + wi], [A[0], A[1], z - wi], [B[0], B[1], z - wi], [B[0], B[1], z + wi], tc);
        this.cuad([A1[0], A1[1], z + w / 2], [A[0], A[1], z + wi], [B[0], B[1], z + wi], [B1[0], B1[1], z + w / 2], por(col, 1.3)).cuad([A[0], A[1], z - wi], [A1[0], A1[1], z - w / 2], [B1[0], B1[1], z - w / 2], [B[0], B[1], z - wi], por(col, 1.3));
        A = A1; B = B1;
        for (var l = -1; l <= 1; l += 2) {
          var zz = z + l * w / 2, k = 0.6, a2 = [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k], b2 = [x + Math.cos(c) * r * k, y + Math.sin(c) * r * k];
          this.cuad([A[0], A[1], zz], [B[0], B[1], zz], [b2[0], b2[1], zz], [a2[0], a2[1], zz], col);
          this.tri([a2[0], a2[1], zz], [b2[0], b2[1], zz], [x, y, zz + l * w * 0.16], i % 3 ? rin : por(rin, 0.55));
        }
      }
      return this;
    },
    /* piedra o bola de caras: un icosaedro partido una vez, con algo de ruido */
    bola: function (x, y, z, r, col, o) {
      o = o || {}; var az = o.ruido ? semilla(Math.round(x * 97 + z * 53 + r * 311) + 7) : null, kx = o.k ? o.k[0] : 1, ky = o.k ? o.k[1] : 1, kz = o.k ? o.k[2] : 1, C = o.gruesa ? ICO.g : ICO.c, P = ICO.p, n = o.gruesa ? 12 : P.length, pts = new Array(n), i;
      for (i = 0; i < n; i++) { var p = P[i], q = r * (az ? 1 + (az() - 0.5) * o.ruido : 1); pts[i] = [x + p[0] * q * kx, y + p[1] * q * ky, z + p[2] * q * kz]; }
      for (i = 0; i < C.length; i++) {
        var c = C[i], A = pts[c[0]], B = pts[c[1]], D = pts[c[2]];
        var cc = o.col2 ? mez(col, o.col2, Math.max(0, Math.min(1, 0.5 - (A[1] + B[1] + D[1] - 3 * y) / (3 * r * ky) * 0.7))) : col;
        this.tri(A, B, D, o.vario ? por(cc, 1 + ((i * 37 % 11) / 11 - 0.5) * o.vario) : cc, o.brillo);
      }
      return this;
    },
    /* una silueta (x, y) con grosor en z: para el yunque, la luna, el avión */
    recorte: function (pts, z0, z1, col, lado, br) {
      var self = this, T = orejas(pts), n = pts.length, sentido = area(pts) > 0 ? 1 : -1;
      T.forEach(function (t) {
        var a = pts[t[0]], b = pts[t[1]], c = pts[t[2]];
        self.tri([a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1], col, br); self.tri([a[0], a[1], z0], [c[0], c[1], z0], [b[0], b[1], z0], col, br);
      });
      for (var i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; if (sentido < 0) { var w = p; p = q; q = w; } this.cuad([p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], lado || col, br); }
      return this;
    },
    datos: function () { return this.d.subarray(0, this.n); }
  };
  function area(p) { for (var i = 0, a = 0, n = p.length; i < n; i++) { var q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }
  /* partir en triángulos una silueta con entradas (cortando orejas) */
  function orejas(p) {
    var ix = p.map(function (x, i) { return i; }), out = [], s = area(p) > 0 ? 1 : -1, vueltas = 0;
    function giro(a, b, c) { return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * s; }
    while (ix.length > 3 && vueltas++ < 2000) {
      var hecho = false;
      for (var i = 0; i < ix.length && !hecho; i++) {
        var a = ix[(i + ix.length - 1) % ix.length], b = ix[i], c = ix[(i + 1) % ix.length];
        if (giro(p[a], p[b], p[c]) <= 0) continue;
        var limpio = true;
        for (var k = 0; k < ix.length && limpio; k++) { var q = ix[k]; if (q !== a && q !== b && q !== c && giro(p[a], p[b], p[q]) >= 0 && giro(p[b], p[c], p[q]) >= 0 && giro(p[c], p[a], p[q]) >= 0) limpio = false; }
        if (limpio) { out.push(s > 0 ? [a, b, c] : [a, c, b]); ix.splice(i, 1); hecho = true; }
      }
      if (!hecho) break;
    }
    if (ix.length === 3) out.push(s > 0 ? ix : [ix[0], ix[2], ix[1]]);
    return out;
  }
  var ICO = (function () {
    var t = (1 + Math.sqrt(5)) / 2, p = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norma);
    var c = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]], m = {}, n = [];
    function medio(a, b) { var k = Math.min(a, b) + '_' + Math.max(a, b); if (m[k] == null) { m[k] = p.length; p.push(norma([(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2, (p[a][2] + p[b][2]) / 2])); } return m[k]; }
    c.forEach(function (f) { var a = medio(f[0], f[1]), b = medio(f[1], f[2]), d = medio(f[2], f[0]); n.push([f[0], a, d], [f[1], b, a], [f[2], d, b], [a, b, d]); });
    return { p: p, c: n, g: c };   // g: sin partir (20 caras), para lo que se ve chiquito
  })();

  /* ---------- los programas de la tarjeta ---------- */
  /* Lo que se mueve solo. Va igual en el dibujo y en la sombra. */
  var VIVO = 'uniform float uT;uniform vec2 uFiesta;' +
    'vec3 vivo(vec3 p,vec2 a){' +
    'if(a.x>.5&&a.x<1.5){float d=distance(p.xz,uFiesta);float q=1.-smoothstep(4.,11.,d);p.y+=abs(sin(uT*(5.+4.*q)+a.y*6.28))*(.03+.5*q);}' +
    'else if(a.x>1.5&&a.x<2.5){float w=sin(uT*4.6+p.x*1.7+p.z*1.3-a.y*4.);p.x+=w*.13*a.y;p.z+=cos(uT*3.9+p.x*1.1+a.y*5.)*.16*a.y;}' +
    'else if(a.x>2.5&&a.x<3.5){p.x+=sin(uT*1.4+a.y*6.28)*.05*a.y;p.z+=cos(uT*1.1+a.y*4.)*.05*a.y;}else if(a.x>5.5&&a.x<6.5){p.y+=sin(uT*.35+a.y*6.28)*.7;p.x+=sin(uT*.13+a.y*9.)*1.6;}return p;}';
  var V_MUNDO = 'attribute vec3 aP,aN;attribute vec4 aC;attribute vec2 aA;uniform mat4 uVP,uM,uLuz;uniform vec3 uOjo;' + VIVO +
    'varying vec3 vN,vC,vW,vS;varying float vE;varying vec2 vA;void main(){vec4 w=uM*vec4(vivo(aP,aA),1.);vW=w.xyz;vN=mat3(uM)*aN;vC=aC.rgb;vE=aC.a;vA=aA;vS=(uLuz*vec4(w.xyz+normalize(vN)*.06,1.)).xyz*.5+.5;gl_Position=uVP*w;}';
  var F_MUNDO = 'precision highp float;varying vec3 vN,vC,vW,vS;varying float vE;varying vec2 vA;uniform sampler2D uSom;uniform vec3 uSol,uSolC,uCie,uSue,uNie,uOjo,uTinte;' +
    'uniform float uT2,uHasta,uDist,uAlfa,uVelo,uPropia;uniform vec2 uTapa;float des(vec4 c){return dot(c,vec4(1.,1./255.,1./65025.,1./16581375.));}' +
    'uniform float uTS;float ve(vec2 o){return step(vS.z-.0022,des(texture2D(uSom,o)));}' +
    'float sombra(){if(vS.x<.002||vS.x>.998||vS.y<.002||vS.y>.998)return 1.;vec2 p=vS.xy*uTS-.5,b=floor(p),f=p-b;b+=.5;float k=1./uTS;return mix(mix(ve(b*k),ve((b+vec2(1.,0.))*k),f.x),mix(ve((b+vec2(0.,1.))*k),ve((b+vec2(1.,1.))*k),f.x),f.y);}' +
    /* lo muy claro se aplana en vez de quemarse: la nieve y la plata siguen teniendo relieve */
    'vec3 pelicula(vec3 x){vec3 a=vec3(.55);return mix(x,a+(1.-a)*(1.-exp(-(max(x,a)-a)/(1.-a))),step(a,x));}' +
    'void main(){vec3 n=normalize(gl_FrontFacing?vN:-vN),v=normalize(uOjo-vW);float d=max(dot(n,uSol),0.);vec3 c=vC;float e=vE;' +
    /* uTapa: lo que queda entre la cámara y quien corre se vuelve una malla de
       puntos, para que nunca lo tape un poste ni una columna */
    'if(uTapa.x>0.&&vW.y>uTapa.y&&smoothstep(uTapa.x*.78,uTapa.x,distance(uOjo,vW))<=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;' +
    'if(vA.x>6.5&&vA.y>uHasta)discard;if(vA.x>4.5&&vA.x<5.5){if(vA.y>uHasta)discard;float p=.5+.5*sin(vA.y*230.-uT2*7.);c=mix(c,vec3(.72,.95,1.),p*p*.55);e=1.;}' +
    'vec3 l=mix(uSue,uCie,n.y*.5+.5)+uSolC*(d>0.?d*sombra():0.)+uCie*.22*max(dot(n,normalize(vec3(uOjo.x,uOjo.y*.4,uOjo.z))),0.);' +
    'vec3 o=mix(c*(l+uPropia),c*1.55,e);o+=uCie*pow(1.-max(dot(n,v),0.),4.)*.16*(1.-e);o=mix(o,uTinte,uVelo);' +
    'float f=1.-exp(-pow(distance(uOjo,vW)/uDist,3.));o=mix(o,uNie,f*(1.-e*.6));gl_FragColor=vec4(pow(pelicula(o),vec3(.4545)),uAlfa);}';
  var V_SOMBRA = 'attribute vec3 aP;attribute vec2 aA;uniform mat4 uVP,uM;' + VIVO + 'varying float vZ;void main(){vec4 p=uVP*uM*vec4(vivo(aP,aA),1.);if(aA.x>4.5&&aA.x<5.5)p.z=2.;vZ=p.z*.5+.5;gl_Position=p;}';
  var F_SOMBRA = 'precision highp float;varying float vZ;void main(){vec4 c=fract(vZ*vec4(1.,255.,65025.,16581375.));c-=c.yzww*vec4(1./255.,1./255.,1./255.,0.);gl_FragColor=c;}';
  var V_CIELO = 'attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,.9999,1.);}';
  /* el cielo de cada mundo: tres tonos, el astro con su halo, estrellas y, si
     toca, aurora (1) o galaxia (2) */
  var F_CIELO = 'precision highp float;varying vec2 vP;uniform vec3 uX,uY,uZ,uA,uB,uC,uAstro,uAstroC;uniform float uT,uEst,uTipo,uTam;' +
    'float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}' +
    'void main(){vec3 d=normalize(uX*vP.x+uY*vP.y-uZ);float y=d.y;vec3 c=mix(uC,uB,smoothstep(-.12,.24,y));c=mix(c,uA,smoothstep(.16,.8,y));c=mix(c,uC*.55,smoothstep(.0,-.7,y));' +
    'float s=max(dot(d,uAstro),0.);c+=uAstroC*(pow(s,6.)*.22+pow(s,42.)*.4)+uAstroC*1.6*smoothstep(uTam,uTam+.0016,s);' +
    'vec3 g=floor(d*70.);float r=h(g);vec3 q=fract(d*70.)-.5;float e=smoothstep(.982,1.,r)*smoothstep(.42,.0,length(q));c+=vec3(1.)*e*uEst*(.65+.45*sin(uT*1.7+r*400.))*smoothstep(-.35,.15,y)*1.3;' +
    'if(uTipo>.5&&uTipo<1.5){float x=atan(d.x,-d.z);float b=y-.34-.09*sin(x*3.+uT*.22)-.05*sin(x*7.-uT*.31);float a=smoothstep(-.02,.02,b)*exp(-b*5.5);c+=a*mix(vec3(.12,.85,.52),vec3(.35,.4,1.),clamp(b*3.,0.,1.))*(.55+.25*sin(x*42.+uT))*.75;}' +
    'if(uTipo>1.5){float x=atan(d.x,-d.z);float b=y-.32-.22*sin(x*1.+.6);c+=exp(-b*b*26.)*mix(vec3(.42,.14,.9),vec3(1.,.42,.75),.5+.5*sin(x*3.+y*7.+sin(x*5.)))*(.3+.12*sin(x*9.+y*13.+sin(y*21.+x*4.))+.08*sin(x*23.-y*17.));}' +
    'gl_FragColor=vec4(pow(c,vec3(.4545)),1.);}';
  /* luces que se suman: chispas, polvo, halos y la columna de «aquí vas» */
  var V_CHISPA = 'attribute vec3 aP;attribute vec4 aC;attribute float aR;uniform mat4 uVP;uniform float uPx;varying vec4 vC;void main(){vec4 p=uVP*vec4(aP,1.);vC=aC;vC.a*=smoothstep(1.5,7.,p.w);gl_PointSize=clamp(aR*uPx/p.w,1.,220.);gl_Position=p;}';
  var F_CHISPA = 'precision mediump float;varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=vC.a*(r<1.?pow(1.-r,1.6):0.);gl_FragColor=vec4(vC.rgb*a,a);}';
  var V_LUZ = 'attribute vec3 aP;attribute vec4 aC;uniform mat4 uVP,uM;varying vec4 vC;void main(){vC=aC;gl_Position=uVP*uM*vec4(aP,1.);}';
  var F_LUZ = 'precision mediump float;varying vec4 vC;uniform float uK;void main(){gl_FragColor=vec4(vC.rgb*vC.a*uK,vC.a*uK);}';

  /* lo que falla por la tarjeta no se arregla intentándolo otra vez: va marcado */
  function deTarjeta(t) { var e = new Error(t); e.tarjeta = true; return e; }
  function programa(gl, v, f) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw deTarjeta('la tarjeta no entendió: ' + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    ['aP', 'aN', 'aC', 'aA', 'aR'].forEach(function (n, i) { gl.bindAttribLocation(p, i, n); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw deTarjeta('la tarjeta no armó el programa: ' + gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p: p, u: u };
  }

  /* La sombra de lo que corre: su misma figura aplastada contra el suelo, por la
     dirección del sol. Sale más barata que volver a hacer la sombra de todo. */
  function aplastar(p0, n, L) {
    var k = 1 / punto(n, L), d = punto(n, p0) * k, m = new Float32Array(16);
    for (var c = 0; c < 3; c++) for (var f = 0; f < 3; f++) m[c * 4 + f] = (c === f ? 1 : 0) - L[f] * n[c] * k;
    m[12] = L[0] * d; m[13] = L[1] * d; m[14] = L[2] * d; m[15] = 1; return m;
  }

  /* ---------- el pintor ----------
     Falla a propósito (y la puerta deja el dibujo) si el teléfono no tiene
     tarjeta para esto: `failIfMajorPerformanceCaveat` es la manera de
     preguntarle al navegador si lo haría a punta de procesador, que se vería a
     saltos y le gastaría la batería.
     Con `porPasos` no arma los programas de la tarjeta de una vez (en un
     teléfono barato son varias décimas de segundo): los deja en `pasos` para
     que quien lo pide los corra soltando el teléfono entre uno y otro. */
  function Pintor(lienzo, porPasos) {
    var op = { antialias: true, alpha: false, stencil: true, powerPreference: 'default', failIfMajorPerformanceCaveat: true };
    var gl = lienzo.getContext('webgl', op) || lienzo.getContext('experimental-webgl', op);
    if (!gl) throw deTarjeta('este teléfono no tiene WebGL');
    var fina = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    if (fina && !fina.precision) throw deTarjeta('la tarjeta no tiene la precisión que hace falta');
    var nav = raiz.navigator || {}, poca = (nav.deviceMemory && nav.deviceMemory <= 3) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4);
    this.gl = gl; this.lienzo = lienzo; this.muerto = false; this.rendido = false; this.lentos = 0; this.malos = 0; this.ms40 = []; this.suma = 0;
    this.dpr = Math.min(raiz.devicePixelRatio || 1, poca ? 1.5 : 2);
    var yo = this;
    this.pasos = [['pm', V_MUNDO, F_MUNDO], ['ps', V_SOMBRA, F_SOMBRA], ['pc', V_CIELO, F_CIELO], ['pch', V_CHISPA, F_CHISPA], ['pl', V_LUZ, F_LUZ]].map(function (x) { return function () { yo[x[0]] = programa(gl, x[1], x[2]); }; });
    if (!porPasos) { this.pasos.forEach(function (f) { f(); }); this.pasos = []; }
    this.tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    /* el mapa de la sombra */
    var T = this.TS = poca ? 1024 : 2048; this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, T, T, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    var rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, T, T); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.vao = gl.getExtension('OES_vertex_array_object'); this.an = 0; this.al = 0;
    this.chBuf = gl.createBuffer(); this.chDat = new Float32Array(700 * 8);
  }
  Pintor.prototype = {
    malla: function (datos) { var gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW); return { b: b, n: datos.length / 12 }; },
    /* lista la malla para dibujar; las que no cambian guardan su lectura */
    toma: function (g) {
      var gl = this.gl, V = this.vao; if (!V) { gl.bindBuffer(gl.ARRAY_BUFFER, g.b); this.atr(48, [[3, 0], [3, 12], [4, 24], [2, 40], null]); return; }
      if (g.v) { V.bindVertexArrayOES(g.v); return; }
      g.v = V.createVertexArrayOES(); V.bindVertexArrayOES(g.v); gl.bindBuffer(gl.ARRAY_BUFFER, g.b); this.atr(48, [[3, 0], [3, 12], [4, 24], [2, 40], null]);
    },
    deja: function () { if (this.vao) this.vao.bindVertexArrayOES(null); },
    /* figuras de luz: x, y, z, r, g, b, alfa */
    luces: function (datos) { var gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(datos), gl.STATIC_DRAW); return { b: b, n: datos.length / 7 }; },
    /* una malla que cambia en cada cuadro: los papelitos y las estrellas */
    suelta: function (m, datos, n) { var gl = this.gl; if (!m) m = { b: gl.createBuffer(), n: 0 }; gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, datos.subarray(0, n * 12), gl.DYNAMIC_DRAW); m.n = n; return m; },
    bota: function (m) { if (!m || this.muerto) return; this.gl.deleteBuffer(m.b); if (m.v && this.vao) this.vao.deleteVertexArrayOES(m.v); },
    /* le devuelve la tarjeta al teléfono: los navegadores dejan pocas abiertas
       a la vez y esperar a que recoja la basura sola puede tardar minutos */
    cerrar: function () { if (this.muerto) return; this.muerto = true; var x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
    /* el tamaño se anota cuando cambia: preguntarlo en cada cuadro obliga al
       teléfono a volver a acomodar la página */
    mide: function () { this.an = this.lienzo.clientWidth; this.al = this.lienzo.clientHeight; },
    medida: function () {
      if (!this.an) this.mide(); var w = Math.max(2, Math.round(this.an * this.dpr)), h = Math.max(2, Math.round(this.al * this.dpr));
      if (this.lienzo.width !== w || this.lienzo.height !== h) { this.lienzo.width = w; this.lienzo.height = h; }
      return [w, h];
    },
    /* Si el teléfono no alcanza, se baja la resolución (no los cuadros): se ve
       un poco menos nítido y sigue yendo suave. Se mira el cuadro del medio de
       cada 40, o de los que alcance en dos segundos y medio si va muy mal
       (mínimo dos, y entre dos el más rápido): uno suelto que se demore no
       dice nada, y dos tandas seguidas lentas sí. Si bajar no sirvió (un
       iPhone en ahorro de batería dibuja a 30 por orden suya) se devuelve:
       sería perder nitidez por nada.
       Y si con todo va por debajo de 20 cuadros por segundo tres tandas
       seguidas, se rinde: a saltos se ve peor que el dibujo. */
    cuidar: function (ms) {
      var a = this.ms40; a.push(ms); this.suma += ms; if (a.length < 40 && !(this.suma > 2500 && a.length > 1)) return;
      a.sort(function (x, y) { return x - y; }); this.media = a[(a.length - 1) >> 1]; a.length = 0; this.suma = 0;
      this.malos = this.media > 50 ? this.malos + 1 : 0; if (this.malos > 2) this.rendido = true;
      if (this.quieta) return;
      if (this.prueba) { if (this.media > this.prueba.media * 0.9) { this.dpr = this.prueba.dpr; this.quieta = true; } this.prueba = null; return; }
      this.lentos = this.media > 25 ? this.lentos + 1 : 0;
      if (this.lentos > 1 && this.dpr > 1) { this.prueba = { media: this.media, dpr: this.dpr }; this.dpr = Math.max(1, this.dpr - 0.34); this.lentos = 0; }
    },
    atr: function (paso, l) { var gl = this.gl; for (var i = 0; i < 5; i++) { var a = l[i]; if (a) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, paso, a[1]); } else gl.disableVertexAttribArray(i); } },
    sombrear: function (sol, piezas, t) {
      var gl = this.gl, u = this.ps.u, ojo = por(sol, 60);
      this.luz = M4.por(M4.orto(25, 25, 10, 110), M4.mirar(ojo, [0, 0, 0], Math.abs(sol[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0]));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.TS, this.TS); gl.clearColor(1, 1, 1, 1); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.ps.p); gl.uniformMatrix4fv(u.uVP, false, this.luz); gl.uniform1f(u.uT, t || 0); gl.uniform2f(u.uFiesta, 999, 999);
      for (var i = 0; i < piezas.length; i++) { gl.uniformMatrix4fv(u.uM, false, piezas[i].m); gl.bindBuffer(gl.ARRAY_BUFFER, piezas[i].g.b); this.atr(48, [[3, 0], null, null, [2, 40], null]); gl.drawArrays(gl.TRIANGLES, 0, piezas[i].g.n); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    /* un cuadro: cielo, mundo y piezas, y encima las luces */
    cuadro: function (c, a, piezas, luces, chispas) {
      var gl = this.gl, wh = this.medida(), W = wh[0], H = wh[1], asp = W / H, u, i;
      /* `corre` sube o baja el centro de la imagen, para dejarle sitio a lo que
         va encima (el título arriba, el pedal abajo) */
      var P = M4.persp(c.fov, asp, 0.4, 260); P[9] = c.corre || 0; P[8] = c.correX || 0;
      var V = M4.mirar(c.ojo, c.mira, [0, 1, 0]), VP = M4.por(P, V), tn = Math.tan(c.fov / 2);
      this.VP = VP;
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      /* El cielo se mira con la cabeza más levantada que el mundo: viendo la
         isla desde arriba, el horizonte de verdad quedaría fuera de la foto. */
      var dc = norma(resta(c.mira, c.ojo)), cab = Math.asin(dc[1]) * (c.cielo == null ? 0.2 : c.cielo), gi = Math.atan2(dc[0], dc[2]);
      V = M4.mirar([0, 0, 0], [Math.sin(gi) * Math.cos(cab), Math.sin(cab), Math.cos(gi) * Math.cos(cab)], [0, 1, 0]);
      gl.useProgram(this.pc.p); u = this.pc.u; gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
      gl.uniform3f(u.uX, V[0] * tn * asp, V[4] * tn * asp, V[8] * tn * asp); gl.uniform3f(u.uY, V[1] * tn, V[5] * tn, V[9] * tn);
      gl.uniform3f(u.uZ, V[2] - (V[1] * tn * P[9]) - V[0] * tn * asp * P[8], V[6] - (V[5] * tn * P[9]) - V[4] * tn * asp * P[8], V[10] - (V[9] * tn * P[9]) - V[8] * tn * asp * P[8]);
      gl.uniform3fv(u.uA, a.cielo[0]); gl.uniform3fv(u.uB, a.cielo[1]); gl.uniform3fv(u.uC, a.cielo[2]); gl.uniform3fv(u.uAstro, a.astro); gl.uniform3fv(u.uAstroC, a.astroC);
      gl.uniform1f(u.uT, c.t); gl.uniform1f(u.uEst, a.estrellas); gl.uniform1f(u.uTipo, a.tipo || 0); gl.uniform1f(u.uTam, a.tam || 0.9985);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tri); this.atr(8, [[2, 0]]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      /* el mundo */
      gl.useProgram(this.pm.p); u = this.pm.u; gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uLuz, false, this.luz); gl.uniform3fv(u.uOjo, c.ojo); gl.uniform1f(u.uT, c.t); gl.uniform1f(u.uT2, c.t); gl.uniform2f(u.uFiesta, c.fiesta[0], c.fiesta[1]);
      gl.uniform3fv(u.uSol, a.sol); gl.uniform3fv(u.uSolC, a.solC); gl.uniform3fv(u.uCie, a.cie); gl.uniform3fv(u.uSue, a.sue); gl.uniform3fv(u.uNie, a.cielo[2]); gl.uniform1f(u.uDist, a.niebla || 95); gl.uniform1f(u.uHasta, c.hasta); gl.uniform2f(u.uTapa, c.tapa ? c.tapa[0] : 0, c.tapa ? c.tapa[1] : 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(u.uSom, 0); gl.uniform1f(u.uTS, this.TS);
      for (i = 0; i < piezas.length; i++) {
        var p = piezas[i], al = p.alfa == null ? 1 : p.alfa;
        /* la sombra se pinta con plantilla: dos piezas de sombra encimadas no
           pueden salir más oscuras que una */
        if (p.sombra) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); } else gl.disable(gl.STENCIL_TEST);
        if (al < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(!!p.tapa); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
        gl.uniform1f(u.uAlfa, al); gl.uniform1f(u.uPropia, p.propia || 0); gl.uniform1f(u.uVelo, p.velo || 0); gl.uniform3fv(u.uTinte, p.tinte || [0, 0, 0]);
        gl.uniformMatrix4fv(u.uM, false, p.m); this.toma(p.g); gl.drawArrays(gl.TRIANGLES, 0, p.g.n);
      }
      this.deja();
      gl.disable(gl.STENCIL_TEST);
      /* las luces, sumadas */
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.useProgram(this.pl.p); u = this.pl.u; gl.uniformMatrix4fv(u.uVP, false, VP);
      for (i = 0; i < luces.length; i++) { gl.uniform1f(u.uK, luces[i].k == null ? 1 : luces[i].k); gl.uniformMatrix4fv(u.uM, false, luces[i].m); gl.bindBuffer(gl.ARRAY_BUFFER, luces[i].g.b); this.atr(28, [[3, 0], null, [4, 12], null, null]); gl.drawArrays(gl.TRIANGLES, 0, luces[i].g.n); }
      var n = Math.min(700, chispas.length), D = this.chDat;
      for (i = 0; i < n; i++) { var q = chispas[i], k = i * 8; D[k] = q.x; D[k + 1] = q.y; D[k + 2] = q.z; D[k + 3] = q.c[0]; D[k + 4] = q.c[1]; D[k + 5] = q.c[2]; D[k + 6] = q.a; D[k + 7] = q.r; }
      if (n) {
        gl.useProgram(this.pch.p); u = this.pch.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uPx, H / tn / 2);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.chBuf); gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, n * 8), gl.DYNAMIC_DRAW); this.atr(32, [[3, 0], null, [4, 12], null, [1, 28]]); gl.drawArrays(gl.POINTS, 0, n);
      }
      gl.depthMask(true);
    },
    /* dónde cae en la pantalla un punto del mundo (en píxeles de la página) */
    pantalla: function (p) { var q = M4.lleva(this.VP, p); return [(q[0] * 0.5 + 0.5) * this.an, (0.5 - q[1] * 0.5) * this.al, q[3]]; }
  };

  raiz.Motor3D = { VERSION: VERSION, lin: lin, mez: mez, por: por, semilla: semilla, norma: norma, resta: resta, cruz: cruz, punto: punto, suave: suave, M4: M4, Obra: Obra, Pintor: Pintor, orejas: orejas, area: area, aplastar: aplastar };
})(typeof window !== 'undefined' ? window : globalThis);
