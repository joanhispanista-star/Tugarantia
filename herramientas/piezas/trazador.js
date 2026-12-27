/* ============================================================================
 * EL TRAZADOR DE LUZ DE LAS PIEZAS — 26 de diciembre de 2026
 *
 * Sigue rayos de luz de verdad: por eso los metales se reflejan entre ellos, las sombras
 * son blandas y el piso negro devuelve la pieza. Corre en la tarjeta de video, por
 * pedacitos, y va promediando muestras hasta que el grano desaparece.
 *
 * NO ES DEL SITIO: ninguna página lo carga. Lo mete hornear.js en un Chrome sin ventana,
 * con las piezas de escenas.js, y le pide la foto.
 * ==========================================================================*/
'use strict';

const G_PUNTOS = (() => {
  /* La G de la marca: el mismo trazo del SVG de la cabecera, en puntos. */
  const p = [];
  const arco = (x1, y1, rx, ry, grande, barre, x2, y2) => {
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    let l = dx * dx / (rx * rx) + dy * dy / (ry * ry);
    if (l > 1) { const s = Math.sqrt(l); rx *= s; ry *= s; l = 1; }
    const sig = grande === barre ? -1 : 1;
    const k = sig * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx) / (rx * rx * dy * dy + ry * ry * dx * dx)));
    const cxp = k * rx * dy / ry, cyp = -k * ry * dx / rx;
    const cx = cxp + (x1 + x2) / 2, cy = cyp + (y1 + y2) / 2;
    const a1 = Math.atan2((dy - cyp) / ry, (dx - cxp) / rx);
    let a2 = Math.atan2((-dy - cyp) / ry, (-dx - cxp) / rx), d = a2 - a1;
    if (!barre && d > 0) d -= 2 * Math.PI;
    if (barre && d < 0) d += 2 * Math.PI;
    for (let i = 1; i <= 90; i++) { const a = a1 + d * i / 90; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  };
  p.push([118.2, -92.3]);
  arco(118.2, -92.3, 150, 150, 1, 0, 149.9, 6);
  p.push([40, 6], [16.3, 44], [82.3, 44]);
  arco(82.3, 44, 86, 104, 1, 1, 86.3, -41.3);
  return p.map(([x, y]) => [x / 150, -y / 150]);      // en unidades de su radio, y hacia arriba
})();

const TAM_G = 256, LADO_G = 1.25;
function campoG() {
  /* La distancia a la orilla de la G, punto por punto (negativa adentro). */
  const out = new Float32Array(TAM_G * TAM_G * 4), n = G_PUNTOS.length;
  for (let j = 0; j < TAM_G; j++) for (let i = 0; i < TAM_G; i++) {
    const x = ((i + .5) / TAM_G * 2 - 1) * LADO_G, y = ((j + .5) / TAM_G * 2 - 1) * LADO_G;
    let d = 1e9, dentro = false;
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const [x1, y1] = G_PUNTOS[a], [x2, y2] = G_PUNTOS[b];
      const ex = x2 - x1, ey = y2 - y1, wx = x - x1, wy = y - y1;
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9)));
      const px = wx - ex * t, py = wy - ey * t;
      d = Math.min(d, px * px + py * py);
      if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) dentro = !dentro;
    }
    out[(j * TAM_G + i) * 4] = Math.sqrt(d) * (dentro ? -1 : 1);
  }
  return out;
}

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;

const FRAG = (E) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define NP ${E.piezas.length}
#define NM ${E.materiales.length}
#define NL ${E.luces.length}
#define REBOTES ${E.rebotes || 6}
uniform sampler2D uAntes, uG, uTex0, uTex1, uTex2;
uniform int uCuadro, uSem; uniform vec2 uTam;
uniform vec3 uOjo, uMira; uniform float uCampo, uAbre, uFoco; uniform vec2 uCorre;
uniform vec4 pA[NP], pQ[NP], pS[NP], pX[NP];
uniform vec4 mA[NM], mB[NM], mC[NM];
uniform vec4 lC[NL], lU[NL], lV[NL], lE[NL];
uniform vec4 uPiso; /* color, rugosidad */
uniform vec3 uCielo;
out vec4 sale;

uvec4 sem;
void siembra(uvec2 px, int c){ sem = uvec4(px, uint(c), uint(c)*7919u + uint(uSem)*104729u); }
uvec4 pcg(uvec4 v){ v = v*1664525u+1013904223u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; v^=v>>16u;
  v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; return v; }
vec4 al4(){ sem = pcg(sem); return vec4(sem)*(1./4294967296.); }

vec3 gira(vec3 v, vec4 q){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
vec4 conj(vec4 q){ return vec4(-q.xyz, q.w); }

/* formas: 0 caja redondeada · 1 lámina o aparato de esquinas redondas · 2 la G */
float forma(int i, vec3 p){
  vec4 s = pS[i]; float t = pA[i].w, r = s.w;
  if (t < .5) { vec3 q = abs(p) - (s.xyz - r); return length(max(q,0.)) + min(max(q.x,max(q.y,q.z)),0.) - r; }
  if (t > 2.5) { vec3 q = abs(p) - s.xyz; float c = r; return max(max(q.x,max(q.y,q.z)), .70710678*max(q.x+q.y+c, max(q.y+q.z+c, q.x+q.z+c))); }
  float d;
  if (t < 1.5) { float rc = pX[i].x; vec2 q = abs(p.xy) - (s.xy - rc); d = length(max(q,0.)) + min(max(q.x,q.y),0.) - rc; }
  else { vec2 uv = p.xy/s.x; d = texture(uG, uv/(2.*${LADO_G.toFixed(3)})+.5).r*s.x;
    vec2 fuera = max(abs(uv)-${(LADO_G - .02).toFixed(3)}, 0.); d += length(fuera)*s.x; }
  vec2 w = vec2(d + r, abs(p.z) - (s.z - r));
  return min(max(w.x,w.y),0.) + length(max(w,0.)) - r;
}
vec3 caja(int i){ vec4 s = pS[i]; return (pA[i].w > 1.5 && pA[i].w < 2.5) ? vec3(s.x*1.02, s.x*1.02, s.z) : s.xyz; }
vec3 normal(int i, vec3 p){
  float e = (pA[i].w > 1.5 && pA[i].w < 2.5) ? .004*pS[i].x : .0006; vec2 h = vec2(1.,-1.)*e;
  return normalize(h.xyy*forma(i,p+h.xyy)+h.yyx*forma(i,p+h.yyx)+h.yxy*forma(i,p+h.yxy)+h.xxx*forma(i,p+h.xxx));
}

struct Toque { float t; int i; vec3 n; vec3 pl; };   /* i: pieza; -1 nada; -2 piso; -10-k luz */
bool contra(vec3 ro, vec3 rd, float hasta, bool sombra, int dentroDe, out Toque T){
  T.t = hasta; T.i = -1;
  if (dentroDe < 0) {
    if (rd.y < 0.) { float t = -ro.y/rd.y; if (t > 1e-4 && t < T.t) { T.t = t; T.i = -2; T.n = vec3(0,1,0); if (sombra) return true; } }
    if (!sombra) for (int k=0;k<NL;k++){
      vec3 u = lU[k].xyz, v = lV[k].xyz, n = normalize(cross(u,v)); float dn = dot(rd,n); if (dn > -1e-5) continue;
      float t = dot(lC[k].xyz-ro,n)/dn; if (t<1e-4||t>T.t) continue; vec3 q = ro+rd*t-lC[k].xyz;
      if (abs(dot(q,u))<dot(u,u) && abs(dot(q,v))<dot(v,v)) { T.t=t; T.i=-10-k; T.n=n; }
    }
  }
  for (int i=0;i<NP;i++){
    if (dentroDe >= 0 && i != dentroDe) continue;
    vec4 q = conj(pQ[i]); vec3 o = gira(ro-pA[i].xyz,q), d = gira(rd,q);
    vec3 m = 1./d, n0 = m*o, k = abs(m)*(caja(i)+.002); vec3 t1 = -n0-k, t2 = -n0+k;
    float tN = max(max(t1.x,t1.y),t1.z), tF = min(min(t2.x,t2.y),t2.z);
    if (tN>tF || tF<0. || tN>T.t) continue;
    float lado = dentroDe == i ? -1. : 1., t = max(tN,0.); float fin = min(tF,T.t);
    if (dentroDe == i) t = 0.;
    float eps = 2e-4;
    if (dentroDe != i && t == 0.) { t = 1e-3; }
    else if (dentroDe == i) t = 2e-3;
    bool dio = false;
    for (int s=0;s<72;s++){ float h = forma(i,o+d*t)*lado; if (h<eps){dio=true;break;} t += h*((pA[i].w>1.5&&pA[i].w<2.5)?.92:1.); if (t>fin) break; }
    if (dio && t<T.t){ T.t=t; T.i=i; T.pl=o+d*t; if (sombra) return true; }
  }
  if (T.i>=0) { T.n = gira(normal(T.i,T.pl), pQ[T.i]); }
  return T.i != -1;
}

vec3 luz(int k, vec3 p){
  vec3 u=lU[k].xyz, v=lV[k].xyz, q=p-lC[k].xyz; vec2 c = abs(vec2(dot(q,u)/dot(u,u), dot(q,v)/dot(v,v)));
  float b = lE[k].w; vec2 s = smoothstep(vec2(1.),vec2(1.-b),c); return lE[k].rgb*s.x*s.y;
}

void base(vec3 n, out vec3 t, out vec3 b){ float s = n.z>=0.?1.:-1., a=-1./(s+n.z), c=n.x*n.y*a; t=vec3(1.+s*n.x*n.x*a, s*c, -s*n.x); b=vec3(c, s+n.y*n.y*a, -n.y); }
vec3 vndf(vec3 v, vec2 a, vec2 u){
  vec3 h=normalize(vec3(a*v.xy,v.z)); float l=dot(h.xy,h.xy); vec3 T1=l>0.?vec3(-h.y,h.x,0.)/sqrt(l):vec3(1,0,0), T2=cross(h,T1);
  float r=sqrt(u.x), f=6.2831853*u.y, t1=r*cos(f), t2=r*sin(f), s=.5*(1.+h.z); t2=(1.-s)*sqrt(1.-t1*t1)+s*t2;
  vec3 n=t1*T1+t2*T2+sqrt(max(0.,1.-t1*t1-t2*t2))*h; return normalize(vec3(a*n.xy,max(1e-6,n.z)));
}
float D(vec3 h, vec2 a){ vec2 q=h.xy/a; float k=dot(q,q)+h.z*h.z; return 1./(3.14159265*a.x*a.y*k*k); }
float L(vec3 v, vec2 a){ vec2 q=v.xy*a; return (-1.+sqrt(1.+dot(q,q)/(v.z*v.z)))*.5; }
vec3 F(vec3 f0, float c){ return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.); }

struct Mat { int tipo; vec3 col; vec2 a; vec3 emite; float f0; vec3 traga; };
Mat materia(Toque T, vec3 p, inout vec3 n){
  Mat m; m.emite=vec3(0); m.traga=vec3(0); m.f0=.04;
  if (T.i==-2){ m.tipo=1; m.col=uPiso.rgb; m.a=vec2(uPiso.w); m.f0=.06; return m; }
  int j=int(pX[T.i].y+.5); vec4 A=mA[j], B=mB[j], C=mC[j];
  m.tipo=int(A.w+.5); m.col=A.rgb; m.a=max(B.xy,vec2(.0015)); m.traga=C.rgb; m.f0=B.z>0.?B.z:.04;
  float tx=pX[T.i].z; vec3 q=T.pl; vec3 nl=gira(n,conj(pQ[T.i]));
  if (tx>.5 && nl.z>.9){                                  /* la cara de adelante lleva su dibujo */
    vec2 uv=q.xy/pS[T.i].xy*.5+.5;
    if (tx<1.5){                                          /* 1 · pantalla encendida */
      float mg=pX[T.i].w; vec2 mu=(q.xy)/(pS[T.i].xy-mg); float rc=pX[T.i].x-mg;
      vec2 e=abs(q.xy)-(pS[T.i].xy-mg-rc); float d=length(max(e,0.))+min(max(e.x,e.y),0.)-rc;
      m.tipo=1; m.f0=.045; m.a=vec2(.02); m.col=vec3(.004);
      if (d<0.){ vec3 c=texture(uTex0, mu*.5+.5).rgb; m.emite=pow(c,vec3(2.2))*C.w; }
    } else if (tx>2.5) {                                  /* 3 · papel escrito */
      vec3 c=texture(uTex2,uv).rgb; m.col*=c*c;
    } else {                                              /* 2 · grabado: alto en rojo, brillo en verde */
      vec2 px=1./vec2(textureSize(uTex1,0));
      float a=texture(uTex1,uv+vec2(px.x,0)).r-texture(uTex1,uv-vec2(px.x,0)).r, b=texture(uTex1,uv+vec2(0,px.y)).r-texture(uTex1,uv-vec2(0,px.y)).r;
      nl=normalize(vec3(-vec2(a,b)*pX[T.i].w,1.)); n=gira(nl,pQ[T.i]);
      vec4 g=texture(uTex1,uv); m.a=mix(m.a,vec2(C.w),g.g); m.col*=mix(1.,B.w,g.b);
    }
  }
  return m;
}

/* lo que devuelve la materia y con qué probabilidad se escogió esa dirección (en el marco local) */
void evalua(Mat m, vec3 v, vec3 l, out vec3 f, out float pdf){
  f=vec3(0); pdf=0.; if (v.z<=0.||l.z<=0.) return;
  vec3 h=normalize(v+l); float lv=L(v,m.a), ll=L(l,m.a), d=D(h,m.a), vh=max(dot(v,h),1e-5);
  float ps=d/(1.+lv)*vh/v.z/(4.*vh);
  if (m.tipo==0){ f=F(m.col,vh)*d/(1.+lv+ll)/(4.*v.z); pdf=ps; return; }
  float fr=F(vec3(m.f0),vh).x, pe=clamp(F(vec3(m.f0),v.z).x+.15,.15,.9);
  f=vec3(fr*d/(1.+lv+ll)/(4.*v.z)) + (1.-fr)*m.col*l.z/3.14159265;
  pdf=pe*ps+(1.-pe)*l.z/3.14159265;
}

vec3 camino(vec3 ro, vec3 rd){
  vec3 suma=vec3(0), va=vec3(1); float pdfAntes=0.; bool directo=true, delPiso=false; int dentro=-1;
  for (int b=0;b<REBOTES;b++){
    Toque T; bool dio=contra(ro,rd,1e4,false,dentro,T);
    if (!dio){ if (dentro<0) suma+=va*uCielo; break; }
    vec3 p=ro+rd*T.t;
    if (T.i<=-10){ int k=-10-T.i; vec3 e=luz(k,p);
      if (b==0 || (delPiso && lV[k].w>.5)) break;          /* las lámparas no salen en la foto */
      if (directo) suma+=va*e; else { float A=4.*length(lU[k].xyz)*length(lV[k].xyz), c=abs(dot(rd,T.n)); float pl=T.t*T.t/(max(c,1e-5)*A)/float(NL); float w=pdfAntes*pdfAntes/(pdfAntes*pdfAntes+pl*pl); suma+=va*e*w; }
      break; }
    vec3 n=T.n; Mat m=materia(T,p,n);
    vec4 z=al4();
    if (m.tipo==2){                                        /* cristal */
      bool sal=dentro>=0; if (sal) va*=exp(-m.traga*T.t);
      vec3 nn=dot(rd,n)<0.?n:-n; float eta=sal?m.f0:1./m.f0, c=-dot(rd,nn);
      float r0=(1.-m.f0)/(1.+m.f0); r0*=r0; vec3 tr=refract(rd,nn,eta); float cc=sal?dot(tr,-nn):c;
      float fr=dot(tr,tr)<.5?1.:r0+(1.-r0)*pow(1.-clamp(cc,0.,1.),5.);
      if (z.x<fr) rd=reflect(rd,nn); else { rd=tr; dentro=sal?-1:T.i; }
      ro=p+rd*1.5e-3; directo=true; continue;
    }
    suma+=va*m.emite;
    if (dot(rd,n)>0.) n=T.n; vec3 t1,b1; base(n,t1,b1);
    if (T.i>=0 && m.a.x!=m.a.y){ vec3 eje=gira(vec3(0,1,0),pQ[T.i]); vec3 q=eje-n*dot(eje,n); if (dot(q,q)>1e-3){ t1=normalize(q); b1=cross(n,t1);} }
    vec3 v=vec3(dot(-rd,t1),dot(-rd,b1),dot(-rd,n)); if (v.z<=0.) { v.z=1e-3; v=normalize(v); }
    /* una lámpara al azar */
    { vec4 y=al4(); int k=min(int(y.x*float(NL)),NL-1); vec3 pl=lC[k].xyz+lU[k].xyz*(y.y*2.-1.)+lV[k].xyz*(y.z*2.-1.); vec3 dl=pl-p; float d2=dot(dl,dl), d=sqrt(d2); dl/=d;
      vec3 nl=normalize(cross(lU[k].xyz,lV[k].xyz)); float c=-dot(dl,nl), nz=dot(dl,n);
      if (c>0.&&nz>0.&&!(T.i==-2&&lV[k].w>.5)){ vec3 f; float pb; vec3 l=vec3(dot(dl,t1),dot(dl,b1),nz); evalua(m,v,l,f,pb);
        if (pb>0.){ Toque S; if (!contra(p+n*1.5e-3,dl,d-3e-3,true,-1,S)){ float A=4.*length(lU[k].xyz)*length(lV[k].xyz), pL=d2/(c*A)/float(NL); float w=pL*pL/(pL*pL+pb*pb); suma+=va*f*luz(k,pl)*w/pL; } } } }
    /* y sigue */
    vec3 l; vec4 y=al4(); float pe=clamp(F(vec3(m.f0),v.z).x+.15,.15,.9);
    if (m.tipo==0||z.y<pe){ vec3 h=vndf(v,m.a,y.xy); l=reflect(-v,h); }
    else { float r=sqrt(y.x), a=6.2831853*y.y; l=vec3(r*cos(a),r*sin(a),sqrt(1.-y.x)); }
    vec3 f; float pb; evalua(m,v,l,f,pb); if (pb<=1e-7) break;
    va*=f/pb; pdfAntes=pb; directo=false; delPiso=T.i==-2;
    float mx=max(va.x,max(va.y,va.z)); if (b>2){ float q=min(mx,.95); if (z.w>q) break; va/=q; } if (mx<1e-4) break;
    rd=normalize(t1*l.x+b1*l.y+n*l.z); ro=p+n*1.5e-3;
  }
  return suma;
}

void main(){
  siembra(uvec2(gl_FragCoord.xy), uCuadro);
  vec4 z=al4(), y=al4();
  vec2 fil=vec2(z.x<.5?sqrt(2.*z.x)-1.:1.-sqrt(2.-2.*z.x), z.y<.5?sqrt(2.*z.y)-1.:1.-sqrt(2.-2.*z.y));
  vec2 uv=(gl_FragCoord.xy+fil*.75-.5*uTam)/uTam.y*2.+uCorre;
  vec3 w=normalize(uMira-uOjo), u=normalize(cross(w,vec3(0,1,0))), v=cross(u,w);
  vec3 rd=normalize(w+tan(uCampo*.5)*(uv.x*u+uv.y*v)); vec3 foco=uOjo+rd*(uFoco/dot(rd,w));
  float r=sqrt(z.z)*uAbre, a=6.2831853*z.w; vec3 ro=uOjo+(u*cos(a)+v*sin(a))*r; rd=normalize(foco-ro);
  vec3 c=camino(ro,rd); if (any(isnan(c))||any(isinf(c))) c=vec3(0); c=min(c,vec3(${(E.tope || 12).toFixed(1)}));
  vec4 antes=texelFetch(uAntes,ivec2(gl_FragCoord.xy),0);
  sale=uCuadro==0?vec4(c,1.):vec4(antes.rgb+c,antes.a+1.);
}`;

const REVELA = `#version 300 es
precision highp float; uniform sampler2D uS; uniform float uExp; uniform vec3 uFondo; uniform vec4 uOrilla; uniform vec2 uTam; out vec4 o;
/* AgX (la curva de Troy Sobotka, versión corta de Benjamin Wrensch): el oro no se quema a amarillo limón */
vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=M*v; v=clamp(log2(max(v,1e-10)),-12.47393,4.026069); v=(v+12.47393)/(4.026069+12.47393); vec3 x2=v*v,x4=x2*x2;
  return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
vec3 sale(vec3 v){ const mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return I*v; }
void main(){ vec4 s=texelFetch(uS,ivec2(gl_FragCoord.xy),0); vec2 q=gl_FragCoord.xy/uTam; float v=smoothstep(0.,uOrilla.x+1e-4,q.x)*smoothstep(0.,uOrilla.y+1e-4,1.-q.x)*smoothstep(0.,uOrilla.z+1e-4,1.-q.y)*smoothstep(0.,uOrilla.w+1e-4,q.y); vec3 c=s.rgb/max(s.a,1.)*uExp*v; c=agx(c);
  /* un poco más de contraste y de color: es una foto de producto */
  float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.28)); c=l>0.?mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.22):c; c=clamp(sale(c),0.,1.);
  c=uFondo+c*(1.-uFondo); o=vec4(c,1.); }`;

let gl, prog, rev, texs = [], fbos = [], E = null, W = 0, H = 0, cuadro = 0, ubica = {};
function compila(tipo, src) { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
function programa(f) { const p = gl.createProgram(); gl.attachShader(p, compila(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compila(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
function textura(w, h, datos, filtro) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, filtro ? gl.RGBA16F : gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, datos); const f = filtro ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
async function deImagen(url) { const im = new Image(); im.src = url; await im.decode(); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }

async function abrir(escena, w, h) {
  E = escena; W = w; H = h; cuadro = 0;
  const cv = document.getElementById('c'); cv.width = W; cv.height = H;
  gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('sin webgl2'); if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('sin flotantes'); gl.getExtension('OES_texture_float_linear');
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  prog = programa(FRAG(E)); rev = programa(REVELA);
  const u = n => gl.getUniformLocation(prog, n); ubica = { c: u('uCuadro'), a: u('uAntes') };
  texs = [0, 1].map(() => textura(W, H, null)); fbos = texs.map(t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; });
  const tg = textura(TAM_G, TAM_G, campoG(), true), un = textura(1, 1, new Float32Array([0, 0, 0, 1]), true);
  const t0 = E.pantalla ? await deImagen(E.pantalla) : un, t1 = E.grabado ? await deImagen(E.grabado) : un, t2 = E.papel ? await deImagen(E.papel) : un;
  gl.useProgram(prog);
  [[1, tg, 'uG'], [2, t0, 'uTex0'], [3, t1, 'uTex1'], [4, t2, 'uTex2']].forEach(([k, t, n]) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(n), k); });
  gl.uniform1i(ubica.a, 0); gl.uniform2f(u('uTam'), W, H); gl.uniform1i(u('uSem'), E.semilla || 1);
  gl.uniform3fv(u('uOjo'), E.ojo); gl.uniform3fv(u('uMira'), E.mira); gl.uniform1f(u('uCampo'), E.campo * Math.PI / 180);
  const df = Math.hypot(...E.ojo.map((x, i) => x - (E.foco || E.mira)[i])); gl.uniform1f(u('uAbre'), E.abre || 0); gl.uniform1f(u('uFoco'), df); gl.uniform2fv(u('uCorre'), E.corre || [0, 0]);
  const pon = (n, l) => gl.uniform4fv(u(n), new Float32Array(l.flat()));
  pon('pA', E.piezas.map(p => [...p.c, p.t || 0])); pon('pQ', E.piezas.map(p => p.q || [0, 0, 0, 1])); pon('pS', E.piezas.map(p => [...p.s, p.r])); pon('pX', E.piezas.map(p => [p.rc || 0, p.m, p.tx || 0, p.mg || 0]));
  pon('mA', E.materiales.map(m => [...m.col, m.t || 0])); pon('mB', E.materiales.map(m => [...m.a, m.f0 || 0, m.k || 0])); pon('mC', E.materiales.map(m => [...(m.traga || [0, 0, 0]), m.w || 0]));
  pon('lC', E.luces.map(l => [...l.c, 0])); pon('lU', E.luces.map(l => [...l.u, 0])); pon('lV', E.luces.map(l => [...l.v, l.sinPiso ? 1 : 0])); pon('lE', E.luces.map(l => [...l.e, l.b == null ? .6 : l.b]));
  gl.uniform4fv(u('uPiso'), E.piso || [.004, .004, .004, .16]); gl.uniform3fv(u('uCielo'), E.cielo || [0, 0, 0]);
  const info = gl.getExtension('WEBGL_debug_renderer_info'); return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '?';
}
const espera = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; await new Promise(k => setTimeout(k, 1)); } gl.deleteSync(s); };
async function andar(n, franjas) {
  gl.useProgram(prog); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texs[cuadro % 2]); gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[(cuadro + 1) % 2]); gl.uniform1i(ubica.c, cuadro);
    for (let f = 0; f < franjas; f++) { const y0 = Math.floor(H * f / franjas), y1 = Math.floor(H * (f + 1) / franjas); gl.scissor(0, y0, W, y1 - y0); gl.drawArrays(gl.TRIANGLES, 0, 3); await espera(); }
    cuadro++;
  }
  gl.disable(gl.SCISSOR_TEST); return { cuadro, ms: Math.round((performance.now() - t0) / n) };
}
function revelar(exp, fondo, orilla) {
  gl.useProgram(rev); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texs[cuadro % 2]);
  gl.uniform1i(gl.getUniformLocation(rev, 'uS'), 0); gl.uniform1f(gl.getUniformLocation(rev, 'uExp'), exp || 1); gl.uniform3fv(gl.getUniformLocation(rev, 'uFondo'), fondo || [12 / 255, 10 / 255, 11 / 255]); gl.uniform4fv(gl.getUniformLocation(rev, 'uOrilla'), orilla || E.orilla || [0, 0, 0, 0]); gl.uniform2f(gl.getUniformLocation(rev, 'uTam'), W, H); gl.drawArrays(gl.TRIANGLES, 0, 3);
  return document.getElementById('c').toDataURL('image/png');
}
/* De la foto grande al archivo del sitio. Con dos fotos (el celular), el marco y el piso salen
   de la primera y el vidrio de la segunda, cortado por sus cuatro esquinas redondeadas y con la
   orilla difuminada: la primera trae las letras, y así el piso refleja el botón rojo; encima
   del vidrio de la segunda van las letras de verdad. */
async function aweb({ fotos, borde, curva, corte, calidad }) {
  const im = await Promise.all(fotos.map(async f => { const i = new Image(); i.src = f; await i.decode(); return i; }));
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
  const w = im[0].width, h = im[0].height, [cx, cy, cw, ch] = corte || [0, 0, w, h], sale = lienzo(cw, ch);
  sale.drawImage(im[0], -cx, -cy);
  if (im[1]) {
    const mascara = lienzo(w, h), vidrio = lienzo(w, h), hacia = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [a[0] + x / l * curva, a[1] + y / l * curva]; };
    mascara.filter = 'blur(1.6px)'; mascara.beginPath();
    borde.forEach((b, i) => { const u = hacia(b, borde[(i + 3) % 4]), v = hacia(b, borde[(i + 1) % 4]); if (i) mascara.lineTo(...u); else mascara.moveTo(...u); mascara.quadraticCurveTo(...b, ...v); });
    mascara.closePath(); mascara.fill();
    vidrio.drawImage(im[1], 0, 0); vidrio.globalCompositeOperation = 'destination-in'; vidrio.drawImage(mascara.canvas, 0, 0);
    sale.drawImage(vidrio.canvas, -cx, -cy);
  }
  /* El negro de la orilla tiene que quedar en el color de la página, o se vería el cuadro. */
  const url = sale.canvas.toDataURL('image/webp', calidad), otra = new Image(); otra.src = url; await otra.decode();
  const mira = lienzo(cw, ch); mira.drawImage(otra, 0, 0);
  const orillas = [...new Set([[0, 0], [cw - 1, 0], [0, ch - 1], [cw - 1, ch - 1], [cw >> 1, 0], [0, ch >> 1], [cw - 1, ch >> 1], [cw >> 1, ch - 1]].map(p => mira.getImageData(p[0], p[1], 1, 1).data.slice(0, 3).join()))];
  return { url, ancho: cw, alto: ch, orillas };
}
window.TRAZADOR = { abrir, andar, revelar, aweb };
