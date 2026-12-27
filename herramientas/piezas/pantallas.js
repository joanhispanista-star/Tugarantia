/* ============================================================================
 * LO QUE VA DIBUJADO SOBRE LAS PIEZAS — 26 de diciembre de 2026
 *
 * Cuatro pedazos de página a los que hornear.js les toma foto antes de encender las
 * lámparas: la pantalla del celular (con letras y sin letras), la pantalla de inicio con
 * la app instalada, el relieve de la cédula y una hoja de formulario. Nada de esto se ve
 * suelto en el sitio, y ninguno lleva un dato de nadie.
 *
 * Las cifras de la pantalla con letras solo se ven reflejadas en el piso: sobre el vidrio
 * van las de verdad, que son HTML y se tocan (la portada, «El celular, que se toca»).
 * ==========================================================================*/
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ICONO = path.join(__dirname, '..', '..', 'app', 'icono-192.png');
const pagina = (estilo, cuerpo) => '<!doctype html><meta charset="utf-8"><style>' + estilo + '</style>' + cuerpo;
const repite = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

/* ————— la pantalla del celular ————— */
const PANTALLA = `
:root{--laca:#0C0A0B;--amarillo:#F5C542;--rojo:#D81F26;--blanco-laca:#FBF7F4;--marfil:#F3ECE2;--sans:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;--serif:Georgia,serif}
*{box-sizing:border-box}html,body{margin:0;background:#000}
.fono-pantalla{width:300px;height:604px;border-radius:36px;overflow:hidden;font-family:var(--sans);color:var(--blanco-laca);
  background:linear-gradient(180deg,#1d1710,#100d0b 42%,#0c0a0b);padding:52px 20px 0;position:relative;line-height:1.35}
.fono-pantalla::before{content:"";position:absolute;left:50%;top:13px;width:78px;height:21px;border-radius:12px;background:#000;transform:translateX(-50%)}
.fono-pantalla::after{content:"";position:absolute;left:50%;bottom:9px;width:104px;height:4px;border-radius:4px;background:rgba(251,247,244,.5);transform:translateX(-50%)}
.fono-pantalla p{margin:0;font-size:15px;font-weight:600;color:rgba(251,247,244,.86)}
.fono-pantalla strong{display:block;font:700 40px/1.15 var(--sans);color:var(--amarillo);letter-spacing:-.01em;margin:3px 0 13px}
.fono-pantalla .escoge{display:grid;gap:8px;margin-bottom:22px}
.fono-pantalla .montos{grid-template-columns:1fr 1fr}
.fono-pantalla .plazos{grid-template-columns:1fr 1fr 1fr;margin-top:12px;margin-bottom:20px}
.fono-pantalla button{appearance:none;margin:0;padding:0;min-height:44px;border-radius:12px;border:1px solid rgba(251,247,244,.2);background:rgba(251,247,244,.05);
  color:rgba(251,247,244,.9);font:600 14.5px/1 var(--sans);cursor:pointer}
.fono-pantalla button[aria-pressed=true]{border-color:var(--amarillo);background:rgba(245,197,66,.14);color:var(--amarillo);box-shadow:inset 0 0 0 1px var(--amarillo)}
.fono-pantalla .pedir{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:13px;background:var(--rojo);color:#fff;font-weight:700;font-size:15.5px;text-decoration:none}
.fono-pantalla .nota{margin-top:16px;font-size:13.5px;font-weight:400;line-height:1.5;color:rgba(251,247,244,.7);text-align:center}`;
const LETRAS = `
  <p>¿Cuánto necesitas?</p><strong>$300.000</strong>
  <div class="escoge montos"><button aria-pressed="false">$100.000</button><button aria-pressed="true">$300.000</button><button aria-pressed="false">$500.000</button><button aria-pressed="false">$1.000.000</button></div>
  <p>¿Para cuándo lo pagas?</p>
  <div class="escoge plazos"><button aria-pressed="false">8 días</button><button aria-pressed="false">15 días</button><button aria-pressed="true">1 mes</button><button aria-pressed="false">2 meses</button><button aria-pressed="false">3 meses</button><button aria-pressed="false">6 meses</button></div>
  <a class="pedir">Abrir mi cuenta y pedirlo</a>
  <p class="nota">El costo lo ves en pesos antes de aceptar.</p>`;

/* ————— la pantalla de inicio de un celular cualquiera, con la app puesta ————— */
const INICIO = `
*{box-sizing:border-box}html,body{margin:0;background:#000}
.p{width:300px;height:604px;position:relative;overflow:hidden;border-radius:36px;font-family:'Segoe UI',Roboto,Arial,sans-serif;color:#FBF7F4;
  background:radial-gradient(120% 70% at 80% 8%,#5a3a12 0,#2b1c0c 38%,#120d09 72%,#0c0a0b 100%)}
.p::before{content:"";position:absolute;left:50%;top:13px;width:78px;height:21px;border-radius:12px;background:#000;transform:translateX(-50%)}
.g{position:absolute;left:24px;right:24px;top:70px;display:grid;grid-template-columns:repeat(4,1fr);gap:24px 0;justify-items:center}
.a{width:50px;text-align:center;font-size:10px}
.a i{display:block;width:50px;height:50px;border-radius:13px;background:rgba(251,247,244,.10);box-shadow:inset 0 0 0 1px rgba(251,247,244,.05)}
.a u{display:block;width:30px;height:5px;border-radius:4px;margin:7px auto 0;background:rgba(251,247,244,.14);text-decoration:none}
.y{position:relative;z-index:2;width:62px;margin:-6px -6px 0}.y img{display:block;width:62px;height:62px;border-radius:16px;box-shadow:0 0 0 1px rgba(245,197,66,.75),0 0 30px rgba(245,197,66,.6)}
.y b{display:block;margin:7px -14px 0;font-size:12.5px;font-weight:600;white-space:nowrap}
.d{position:absolute;left:12px;right:12px;bottom:22px;height:74px;border-radius:24px;background:rgba(251,247,244,.09);display:flex;align-items:center;justify-content:space-around}
.d i{width:50px;height:50px;border-radius:13px;background:rgba(251,247,244,.12)}
.h{position:absolute;left:50%;bottom:8px;width:104px;height:4px;border-radius:4px;background:rgba(251,247,244,.6);transform:translateX(-50%)}`;

/* ————— el relieve de la cédula: rojo = alto, verde = más mate, azul = más oscuro ————— */
const RELIEVE = `<svg xmlns="http://www.w3.org/2000/svg" width="1012" height="638" viewBox="0 0 1012 638">
  <defs>
    <filter id="s1" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.6"/></filter>
    <clipPath id="marco"><rect x="66" y="188" width="300" height="372" rx="30"/></clipPath>
    <clipPath id="huella"><ellipse cx="846" cy="430" rx="92" ry="122"/></clipPath>
  </defs>
  <rect width="1012" height="638" fill="rgb(120,0,0)"/>
  <g filter="url(#s1)">
    <!-- filo alrededor -->
    <rect x="26" y="26" width="960" height="586" rx="44" fill="none" stroke="rgb(190,0,0)" stroke-width="5"/>
    <!-- la foto: un hueco mate con la silueta en alto -->
    <rect x="66" y="188" width="300" height="372" rx="30" fill="rgb(66,215,190)"/>
    <g clip-path="url(#marco)">
      <circle cx="216" cy="330" r="74" fill="rgb(168,0,40)"/>
      <path d="M 78 600 C 78 470 140 430 216 430 C 292 430 354 470 354 600 Z" fill="rgb(168,0,40)"/>
    </g>
    <!-- renglones -->
    <g fill="rgb(60,200,205)">
      <rect x="420" y="212" width="250" height="26" rx="13"/><rect x="420" y="268" width="330" height="26" rx="13"/>
      <rect x="420" y="352" width="190" height="26" rx="13"/><rect x="420" y="408" width="270" height="26" rx="13"/>
      <rect x="420" y="492" width="150" height="26" rx="13"/><rect x="420" y="534" width="226" height="26" rx="13"/>
    </g>
    <!-- la huella -->
    <g clip-path="url(#huella)" fill="none" stroke="rgb(56,200,210)" stroke-width="5.5" stroke-linecap="round">HUELLA</g>
    <text x="66" y="128" font-family="Segoe UI,Arial,sans-serif" font-size="64" font-weight="700" letter-spacing="7" fill="rgb(56,190,215)">TU CÉDULA</text>
  </g>
</svg>`;
const HUELLA = repite(8, i => { const a = 9 + i * 12, b = 12 + i * 15, y = 440 - i * 1.5;
  return `<path d="M ${846 - a} 640 L ${846 - a} ${y} A ${a} ${b} 0 0 1 ${846 + a} ${y} L ${846 + a} 640"/>`; });

/* ————— una hoja de formulario: renglones y casillas, sin una sola palabra ————— */
function hoja() {
  let s = '', y = 210, k = 7;
  const az = () => (k = (k * 16807) % 2147483647) / 2147483647;
  const p = (x, y, w, h) => { s += `<i style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></i>`; };
  const c = (x, y, w, h) => { s += `<b style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></b>`; };
  p(90, 80, 300, 26); p(90, 124, 180, 14); c(620, 70, 140, 90);
  for (let b = 0; b < 4; b++) {
    p(90, y, 120 + az() * 120, 15); y += 34;
    for (let i = 0; i < 4; i++) { p(90, y, 520 + az() * 150, 9); y += 24; }
    y += 10; c(90, y, 320, 44); c(440, y, 320, 44); y += 76;
  }
  p(90, 1010, 250, 6); p(480, 1010, 250, 6);
  return s;
}

/* Cada dibujo: su página, su tamaño y a cuánto se le toma la foto. */
const DIBUJOS = {
  pantalla: () => ({ html: pagina(PANTALLA, '<div class="fono-pantalla">' + LETRAS + '</div>'), ancho: 300, alto: 604, escala: 2 }),
  vacia: () => ({ html: pagina(PANTALLA, '<div class="fono-pantalla"></div>'), ancho: 300, alto: 604, escala: 2 }),
  inicio: () => ({ html: pagina(INICIO, '<div class="p"><div class="g">' + repite(20, i => i === 9
    ? '<div class="a y"><img src="data:image/png;base64,' + fs.readFileSync(ICONO).toString('base64') + '"><b>Tu Garantía</b></div>'
    : '<div class="a"><i></i><u></u></div>') + '</div><div class="d"><i></i><i></i><i></i><i></i></div><div class="h"></div></div>'), ancho: 300, alto: 604, escala: 2 }),
  relieve: () => ({ html: pagina('html,body{margin:0;background:#000}svg{display:block}', RELIEVE.replace('HUELLA', HUELLA)), ancho: 1012, alto: 638, escala: 1 }),
  hoja: () => ({ html: pagina(`html,body{margin:0;background:#fff}body{width:850px;height:1100px;position:relative;font-family:Arial,sans-serif;overflow:hidden;background:#fbf9f5}
i{position:absolute;display:block;background:#6b6764;border-radius:3px}b{position:absolute;display:block;border:3px solid #8a8580;border-radius:2px}`, hoja()), ancho: 850, alto: 1100, escala: 1 }),
};

module.exports = { DIBUJOS };
