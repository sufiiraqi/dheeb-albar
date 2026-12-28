// Open, endlessly repeating 4 x 4 km desert: height field, ground shader, stones and shrubs.
import * as THREE from './three.module.min.js';
import { U, COMMON, HEIGHT, DEPTH, mat, CRATER, PC } from './glsl.js';
const N = 1024, CELL = 4, W = N * CELL, DN = 256, DS = 64;      // detail tile: 64 m
const wrap = (a, n) => ((a % n) + n) % n;
export function hash(x, y, s) { let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(s, 83492791); h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16; return (h >>> 0) / 4294967296; }

export class World {
  constructor(hp, gp, noise, shape) {
    // hp: height.png pixels (hi, lo, road)   gp: ground.png pixels (sun, open sky, sand)
    const H = this.H = new Float32Array(N * N), road = this.road = new Float32Array(N * N), sand = this.sand = new Float32Array(N * N), sun = this.sun = new Float32Array(N * N);
    const mask = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      H[i] = (hp[i * 4] * 256 + hp[i * 4 + 1]) * .01 - 8; const r = hp[i * 4 + 2]; road[i] = r === 255 ? 99 : (r / 254 - .5) * 24;
      sun[i] = gp[i * 4] / 255; sand[i] = gp[i * 4 + 2] / 255;
    }
    shape?.(this, noise); this.slabs = []; for (let i = 0; i < N * N; i++) { mask[i * 4] = gp[i * 4]; mask[i * 4 + 1] = gp[i * 4 + 1]; mask[i * 4 + 2] = Math.round(sand[i] * 255); mask[i * 4 + 3] = Math.min(255, Math.abs(road[i]) / 20 * 255); }
    const pk = new Float32Array(N * N * 4), nr = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, x1 = (x + 1) & 1023, y1 = (y + 1) & 1023; pk[i * 4] = H[i]; pk[i * 4 + 1] = H[y * N + x1]; pk[i * 4 + 2] = H[y1 * N + x]; pk[i * 4 + 3] = H[y1 * N + x1];
      const gx = (H[y * N + x1] - H[y * N + ((x - 1) & 1023)]) / 8, gz = (H[y1 * N + x] - H[((y - 1) & 1023) * N + x]) / 8, l = 1 / Math.hypot(gx, 1, gz);
      nr[i * 4] = Math.round((-gx * l * .5 + .5) * 255); nr[i * 4 + 1] = Math.round((-gz * l * .5 + .5) * 255); nr[i * 4 + 2] = Math.max(0, Math.min(255, Math.round((road[i] > 50 ? 1 : road[i] / 24 + .5) * 255))); nr[i * 4 + 3] = 255;
    }
    const tx = (d, f, t, mip) => { const q = new THREE.DataTexture(d, N, N, f, t); q.wrapS = q.wrapT = THREE.RepeatWrapping; if (mip) { q.magFilter = THREE.LinearFilter; q.minFilter = THREE.LinearMipmapLinearFilter; q.generateMipmaps = true; q.anisotropy = 4; } else q.magFilter = q.minFilter = THREE.NearestFilter; q.needsUpdate = true; return q; };
    this.tH = tx(pk, THREE.RGBAFormat, THREE.FloatType, false); U.tMask.value = tx(mask, THREE.RGBAFormat, THREE.UnsignedByteType, true); U.tNrm.value = tx(nr, THREE.RGBAFormat, THREE.UnsignedByteType, true);
    this.buildDetail(); this.noise = noise;
  }
  buildDetail() {                                               // small bumps the springs work on; same data on CPU and GPU
    const g = (x, y, p, s) => hash(wrap(x, p), wrap(y, p), s) * 2 - 1, sm = t => t * t * t * (t * (t * 6 - 15) + 10);
    const vn = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j); const a = g(i, j, p, s), b = g(i + 1, j, p, s), c = g(i, j + 1, p, s), d = g(i + 1, j + 1, p, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    const D = this.D = new Float32Array(DN * DN), o = new Uint8Array(DN * DN * 4);
    for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) { const u = x / DN, v = y / DN; D[y * DN + x] = Math.round(Math.max(0, Math.min(1, .5 + (vn(u * 9, v * 9, 9, 1) * .50 + vn(u * 21, v * 21, 21, 2) * .34 + vn(u * 47, v * 47, 47, 3) * .16) * .62)) * 255) / 255; }
    for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) { const i = y * DN + x, gx = D[y * DN + wrap(x + 1, DN)] - D[y * DN + wrap(x - 1, DN)], gy = D[wrap(y + 1, DN) * DN + x] - D[wrap(y - 1, DN) * DN + x]; o[i * 4] = D[i] * 255; o[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + gx * 400)); o[i * 4 + 2] = Math.max(0, Math.min(255, 127.5 + gy * 400)); o[i * 4 + 3] = 255; }
    const t = this.tD = new THREE.DataTexture(o, DN, DN, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  }
  bil(A, x, z) { const px = x / CELL + 512, pz = z / CELL + 512, i = Math.floor(px), j = Math.floor(pz), f = px - i, g = pz - j, a = i & 1023, b = (i + 1) & 1023, c = (j & 1023) * N, d = ((j + 1) & 1023) * N; return (A[c + a] * (1 - f) + A[c + b] * f) * (1 - g) + (A[d + a] * (1 - f) + A[d + b] * f) * g; }
  macro(x, z) {
    const px = x / CELL + 512, pz = z / CELL + 512, i = Math.floor(px), j = Math.floor(pz), f = px - i, g = pz - j, H = this.H; let r = 0;
    const f1 = 1 - f, g1 = 1 - g, x0 = f1 * f1 * f1 / 6, x1 = (3 * f * f * f - 6 * f * f + 4) / 6, x2 = (3 * f1 * f1 * f1 - 6 * f1 * f1 + 4) / 6, x3 = f * f * f / 6;
    const y0 = g1 * g1 * g1 / 6, y1 = (3 * g * g * g - 6 * g * g + 4) / 6, y2 = (3 * g1 * g1 * g1 - 6 * g1 * g1 + 4) / 6, y3 = g * g * g / 6;
    const a = (i - 1) & 1023, b = i & 1023, c = (i + 1) & 1023, d = (i + 2) & 1023;
    let o = ((j - 1) & 1023) * N; r += y0 * (x0 * H[o + a] + x1 * H[o + b] + x2 * H[o + c] + x3 * H[o + d]);
    o = (j & 1023) * N; r += y1 * (x0 * H[o + a] + x1 * H[o + b] + x2 * H[o + c] + x3 * H[o + d]);
    o = ((j + 1) & 1023) * N; r += y2 * (x0 * H[o + a] + x1 * H[o + b] + x2 * H[o + c] + x3 * H[o + d]);
    o = ((j + 2) & 1023) * N; r += y3 * (x0 * H[o + a] + x1 * H[o + b] + x2 * H[o + c] + x3 * H[o + d]); return r;
  }
  roadDist(x, z) {                                              // signed metres to the track centre, 99 when there is none
    const px = x / CELL + 512, pz = z / CELL + 512, i = Math.floor(px), j = Math.floor(pz), f = px - i, g = pz - j, R = this.road, a = i & 1023, b = (i + 1) & 1023, c = (j & 1023) * N, d = ((j + 1) & 1023) * N;
    const p = R[c + a], q = R[c + b], r = R[d + a], s = R[d + b]; if (Math.max(p, q, r, s) - Math.min(p, q, r, s) > 11) return 99; return (p * (1 - f) + q * f) * (1 - g) + (r * (1 - f) + s * f) * g;
  }
  detail(x, z) { const px = x / DS * DN - .5, pz = z / DS * DN - .5, i = Math.floor(px), j = Math.floor(pz), f = px - i, g = pz - j, a = i & 255, b = (i + 1) & 255, c = (j & 255) * DN, d = ((j + 1) & 255) * DN, D = this.D; return (D[c + a] * (1 - f) + D[c + b] * f) * (1 - g) + (D[d + a] * (1 - f) + D[d + b] * f) * g; }
  // surface at a point: fills s = {h, road, sand}
  height(x, z) { const h = this.height0(x, z), g = this.heapAt ? this.heapAt(x, z) : -1e9; return g > h ? g : h; }
  height0(x, z) {
    const m = this.macro(x, z), rd = Math.abs(this.roadDist(x, z)), sd = this.bil(this.sand, x, z); let k = Math.max(0, Math.min(1, (rd - 2.6) / 3.9)); k = 1 - k * k * (3 - 2 * k);
    let h = m + (this.detail(x, z) - .5) * .36 * (1 - .72 * k) * (1 - .75 * sd); if (this.cr) h += this.crat(x, z); for (const f of this.slabs) { const dx = x - f.x, dz = z - f.z; if (Math.abs(dx * f.c - dz * f.s) < f.hx && Math.abs(dx * f.s + dz * f.c) < f.hz && f.y > h) h = f.y; } return h;
  }
  // a hole for good, with its thrown-up rim; the furthest one is given up when there are too many
  crater(x, z, r, d) { const C = this.cr ??= []; for (const c of C) if (Math.hypot(c[0] - x, c[1] - z) < Math.max(r, c[2]) * .45) { c[2] = Math.max(c[2], r); c[3] = Math.min(Math.max(c[3], d) * 1.12, c[2] * .55); this.dig(); return c; } if (C.length >= 8) { let b = 0, m = -1; C.forEach((c, i) => { const e = Math.hypot(c[0] - x, c[1] - z); if (e > m) { m = e; b = i; } }); C.splice(b, 1); } const c = [x, z, r, d]; C.push(c); this.dig(); return c; }
  dig() { const L = U.uCrat.value, C = this.cr; for (let i = 0; i < 8; i++) L[i].set(...(C[i] || [1e6, 1e6, 1, 0])); U.uCrN.value = C.length; }
  crat(x, z) { let h = 0; for (const c of this.cr) { const dx = x - c[0], dz = z - c[1], l2 = dx * dx + dz * dz; if (l2 > c[2] * c[2] * 7) continue; const a = Math.atan2(dz, dx), r = Math.sqrt(l2) / (c[2] * (1 + .055 * Math.sin(3 * a + c[0]) + .045 * Math.sin(5 * a + c[1]) + .025 * Math.sin(11 * a + c[0] * 3))), q = (r - 1.06) / .24; h += ((r < 1 ? -(1 - r * r) * (1 - .30 * r * r) : 0) + .19 * Math.exp(-q * q) + (r > 1 ? .07 * Math.exp(-(r - 1) * 2.4) : .07 * r * r)) * c[3]; } return h; }
  // the colour of the earth at a place: grey-brown stony land, golden sand, and the pale beaten track
  soil(x, z) { const f = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, s = f(.22, .68, this.bil(this.sand, x, z)), r = Math.max(0, 1 - Math.abs(this.roadDist(x, z)) / 3.4) * .4, n = .90 + .22 * this.noise(x / 41, z / 41); return [[.418, .300, .212], [.622, .430, .262], [.485, .366, .262]].reduce((o, c, i) => o.map((v, k) => v + c[k] * [(1 - s) * (1 - r), s * (1 - r), r][i] * n), [0, 0, 0]); }
  soft(x, z) { const rd = Math.abs(this.roadDist(x, z)), sd = this.bil(this.sand, x, z); return Math.max(rd < 2.8 ? .22 : .42, sd * 1.0); }
}

/* ---------------- ground mesh: quadtree with morphing between levels ---------------- */
const G = 32, L0 = 16, R0 = PC ? 50 : 34, LV = 8;
export function makeTerrain(world, tex, tracks) {
  const pos = [], idx = []; for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) pos.push(x, y, 0);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const a = y * (G + 1) + x, b = a + 1, c = a + G + 1, d = c + 1; if ((x + y) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const MAX = 420;
  const uni = { tH: { value: world.tH }, tD: { value: world.tD }, tAc: { value: tex.ac }, tAn: { value: tex.an }, tBc: { value: tex.bc }, tBn: { value: tex.bn }, tCc: { value: tex.cc }, tCn: { value: tex.cn }, ...tracks.uni };
  // three grades of the same ground: everything underfoot, less in the middle distance, broad strokes far away
  const make = TIER => mat({ uniforms: uni, defines: { TIER },
    vertexShader: COMMON + HEIGHT + /* glsl */`
attribute vec3 iN; varying vec3 vW; varying float vZ,vDf;
void main(){ vec2 g=position.xy; float sz=iN.z; vec2 w=iN.xy+g/${G}.*sz; float d=distance(w,uCam.xz);
  float range=(sz<100.?${R0.toFixed(1)}:46.)*sz/${L0.toFixed(1)}; float k=clamp((d*uZoom/range-.70)/.27,0.,1.); w-=fract(g*.5)*2.*sz/${G}.*k; d=distance(w,uCam.xz)*uZoom;
  float h=macroH(w); vDf=1.-smoothstep(55.,130.,d); if(vDf>0.){ vec4 mk=textureLod(tMask,wuv(w),0.); h+=(textureLod(tD,w/64.,0.).r-.5)*.36*detAmp(mk)*vDf; }
  vW=vec3(w.x,h,w.y); vec4 v=viewMatrix*vec4(vW,1.); vZ=-v.z; gl_Position=projectionMatrix*v; }`,
    fragmentShader: COMMON + CRATER + /* glsl */`
uniform sampler2D tD,tAc,tAn,tBc,tBn,tCc,tCn,tTrk,tMid,tFar; uniform vec4 uTrk,uMid,uFar; varying vec3 vW; varying float vZ,vDf;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
uniform float uSalt,uGr; uniform vec4 uSal; uniform vec3 uSalD;
float snd(vec2 p,vec2 wd,float dist){ vec2 d=p-uSal.xy; vec2 q=vec2(dot(d,wd),dot(d,vec2(-wd.y,wd.x)))+uSal.zw; q.y+=(textureLod(tNoise,q/960.,4.).r-.5)*9.+sin(q.x*.083+q.y*.061)*.55+sin(q.x*.21-q.y*.13+uSalD.z*.05)*.16;
  float a=texture(tNoise,vec2(q.x/74.,q.y/7.6)).g;
#if TIER==2
  return smoothstep(.40,.72,a)*.62;
#else
  float b=texture(tNoise,vec2((q.x-uSalD.z)/29.,q.y/2.5)).r; float v=smoothstep(.19,.45,a*b);
#if TIER==0
  float nr=1.-smoothstep(7.,17.,dist/min(uGr,1.)); if(nr>0.){ float g=texture(tNoise,vec2((q.x-uSalD.z*2.)/7.,q.y/.62)).b; v*=mix(1.,.30+1.55*g,nr); }
#endif
  return v;
#endif
}
float trkH(vec2 p){return (textureLod(tTrk,p*uTrk.z,0.).r-.5)*.36;}
float midH(vec2 p){return (texture(tMid,p*uMid.z).r-.5)*.36;}
void main(){
  vec2 p=vW.xz; vec3 V=uCam-vW; float dist=length(V); V/=dist; dist*=uZoom; float rnd=ign();
  vec4 mk=texture(tMask,wuv(p)); vec4 nr=texture(tNrm,wuv(p)); vec3 Nm; Nm.xz=nr.xy*2.-1.; Nm.y=sqrt(max(1.-dot(Nm.xz,Nm.xz),.02)); float cin=0.,cej=0.; if(uCrN>.5){ for(int i=0;i<8;i++){ if(float(i)>=uCrN) break; vec4 c=uCrat[i]; vec2 d=p-c.xy; float l2=dot(d,d); if(l2>c.z*c.z*14.) continue; float r=crR(d,c),e=.04; vec2 u=d/max(sqrt(l2),.01); if(l2<c.z*c.z*7.){ float g=(crH(r+e)-crH(max(r-e,0.)))/(2.*e)*c.w/c.z; vec2 rg0=vec2(texture(tNoise,p*.9).r-.42,texture(tNoise,p*.9+.37).r-.42)*smoothstep(1.7,.7,r)*1.1; Nm=normalize(vec3(Nm.xz/Nm.y-u*g+rg0,1.)).xzy; } cin=max(cin,smoothstep(1.12,.72,r)); float ry=texture(tNoise,vec2(atan(d.y,d.x)*.62+c.x,r*.05)).r; cej=max(cej,smoothstep(3.3,1.0,r)*smoothstep(.30,.62,ry+.35*smoothstep(1.9,1.,r))*(.55+.45*c.w)); } }
  float slope=1.-Nm.y; float sand=mk.b; float rd=mk.a*20.;
  // ---- tracks pressed into the ground
  float tw=0.,th=0.,fresh=0.; vec2 tg=vec2(0.); float tsh=1.; vec2 pt=p;
#if TIER==0
  { vec2 e=abs(p-uTrk.xy); float ed=max(e.x,e.y)*2.*uTrk.z; float fade=(1.-smoothstep(.86,.97,ed))*(1.-smoothstep(16.,27.,dist/min(uGr,1.)))*smoothstep(.02,.10,V.y);
    if(fade>0.&&(distance(p,uFoc.xz)<15.||textureLod(tMid,p*uMid.z,3.).g>.001)){ vec2 pv=V.xz/max(V.y,.50); th=trkH(p); pt=p+pv*th*.8; th=trkH(pt); pt=p+pv*th*.8; vec4 t=textureLod(tTrk,pt*uTrk.z,0.); th=(t.r-.5)*.36; fresh=t.g*fade; tw=fade;
      float o=uTrk.w; tg=vec2(trkH(pt+vec2(o,0.))-trkH(pt-vec2(o,0.)),trkH(pt+vec2(0.,o))-trkH(pt-vec2(0.,o)))/(2.*o)*fade;
      if(abs(th)>.002||t.g>.01){ vec2 sd=normalize(uSun.xz); float tl=uSun.y/length(uSun.xz); float m=0.; for(int i=0;i<5;i++){float s=(float(i)+.75+rnd*.25)*.060;m=max(m,(trkH(pt+sd*s)-th)-s*tl);} tsh=1.-smoothstep(.0,.020,m)*fade*.92; }
      th*=fade; pt=mix(p,pt,.3); } }
#endif
  // the same ruts further off: still cut into the ground, still lit and shaded, just without the single lugs
  float trail=0.;
#if TIER<2
  { vec2 e1=abs(p-uMid.xy); float ed1=max(e1.x,e1.y)*2.*uMid.z; float fm=(1.-smoothstep(.86,.97,ed1))*(1.-tw)*smoothstep(.004,.03,V.y); if(fm>0.&&textureLod(tMid,p*uMid.z,3.).g>.001){ vec4 t=texture(tMid,p*uMid.z); float h=(t.r-.5)*.36,o=uMid.w*1.1; tw=max(tw,fm); fresh=max(fresh,t.g*fm);
      tg+=vec2(midH(p+vec2(o,0.))-midH(p-vec2(o,0.)),midH(p+vec2(0.,o))-midH(p-vec2(0.,o)))/(2.*o)*fm; vec2 sd=normalize(uSun.xz); float tl=uSun.y/length(uSun.xz),m=0.; for(int i=0;i<3;i++){ float s=(float(i)+.55+rnd*.6)*.13; m=max(m,(midH(p+sd*s)-h)-s*tl); } tsh=min(tsh,1.-smoothstep(.0,.026,m)*fm*.92); th+=h*fm; trail=t.g*fm*smoothstep(20.,80.,dist)*.34; } }
#endif
#if TIER>0
  { vec2 e2=abs(p-uFar.xy); float ed2=max(e2.x,e2.y)*2.*uFar.z; float f2=(1.-smoothstep(.86,.98,ed2))*(1.-tw); if(f2>0.){ vec2 t=texture(tFar,p*uFar.z).rg; if(t.g>.004){ float o=uFar.w*.8; vec2 g=vec2(texture(tFar,p*uFar.z+vec2(o,0.)*uFar.z).r-texture(tFar,p*uFar.z-vec2(o,0.)*uFar.z).r,texture(tFar,p*uFar.z+vec2(0.,o)*uFar.z).r-texture(tFar,p*uFar.z-vec2(0.,o)*uFar.z).r); tg-=g*.16*f2; trail=max(trail,t.r*f2); } } }
#endif
  // ---- ground material
  vec4 big=texture(tNoise,p/310.),mid=texture(tNoise,p/57.+big.rg*.12);
  float road=(1.-smoothstep(1.9,3.6,rd+(mid.r-.5)*2.4)); float sgn=(nr.b-.5)*24.;
  float ruts=0.; vec2 rg=vec2(0.); if(rd<6.&&dist<220.){ float w=abs(abs(sgn)-.80); ruts=exp(-w*w*16.)*road*(.55+.6*mid.g); }
  vec2 ua=pt/4.2; float far=smoothstep(9.,55.,dist); bool pure=sand+(mid.r-.5)*.40>.86;
#if TIER==0
  if(!pure)
  // the soil has depth: stones and clods stand up and slide over what lies behind them
  { float pf=(1.-smoothstep(${PC ? '18.,38.' : '8.,17.'},dist/uGr))*smoothstep(.03,.14,V.y); if(pf>0.){ vec2 pv=V.xz/max(V.y,.30)*(.070/4.2)*pf; float hz=.62; for(int i=0;i<${PC ? 6 : 3};i++){ vec2 q=ua+pv*(hz-.45); hz=mix(hz,texture(tAn,q).b,.55); } vec2 o=pv*(hz-.45); ua+=o; pt+=o*4.2; } }
#endif
  vec2 ub=rot(1.1)*pt/6.1;
  vec2 uc=rot(.7)*p/17.; vec2 an2=texture(tAn,uc).rg-.5; float mic=1.;
  vec3 ac=vec3(.5),an=vec3(.5,.5,.45); vec2 nA=an2*1.5; float hA=.45;
  if(!pure){
#if TIER==2
  ac=texture(tAc,uc).rgb;
#else
  ac=texture(tAc,ua).rgb; an=texture(tAn,ua).rgb; vec3 an3=texture(tAn,rot(2.3)*pt/11.7).rgb; ac=mix(ac,texture(tAc,uc).rgb,.22+.45*far);
  nA=(an.rg-.5)*2.*1.55*(1.-far*.45)+transpose(rot(2.3))*(an3.rg-.5)*2.1*(1.-far*.4)+an2*1.7; hA=an.b*.8+an3.b*.2;
#if defined(PCX)&&TIER==0
  // the grain of the crust itself, for eyes close to it
  { float mg=1.-smoothstep(5.,16.,dist/uGr); if(mg>0.){ vec3 a4=texture(tAn,rot(.9)*pt/.86).rgb; nA+=transpose(rot(.9))*(a4.rg-.5)*1.9*mg; ac*=1.+(a4.b-.45)*.55*mg; hA+=(a4.b-.45)*.22*mg; } }
#endif
#endif
  }
  vec3 alb=ac; vec2 nd=nA*1.0; float ro=.93;
  float sm=pure?1.:smoothstep(.20,.70,sand+(mid.r-.5)*.55+(.45-hA)*.75);
  if(cin>0.||cej>0.){ vec4 cn=texture(tNoise,p*.33),c2=texture(tNoise,p*1.7); vec3 so=mix(vec3(.130,.088,.056),vec3(.235,.165,.108),cn.r*.7+c2.g*.4); alb=mix(alb,so*(.72+.5*c2.b),clamp(max(cin*.95,cej*.72),0.,.95)); alb=mix(alb,vec3(.030,.026,.023),cin*smoothstep(.45,.70,cn.g*.6+c2.r*.4)*.55); sm*=1.-max(cin,cej*.6); }
  if(sm>.0){ vec3 bc=texture(tBc,ub).rgb; alb=mix(alb,bc,sm);
#if TIER<2
    vec3 bn=texture(tBn,ub).rgb; vec2 bg2=transpose(rot(1.1))*(bn.rg-.5)*2.; nd=mix(nd,bg2*1.05*(1.-far*.5),sm);
#else
    nd*=1.-sm*.7;
#endif
  }
#if TIER==0
  // every pebble and crust edge throws its own small shadow when the sun is low
  { float mf=pure?0.:(1.-smoothstep(${PC ? '24.,50.' : '11.,24.'},dist/uGr))*(1.-road*.25); if(mf>0.){ vec2 sl=normalize(uSun.xz); float tl=uSun.y/length(uSun.xz); float o=.0040+.0035*rnd,h0=an.b; float ma=max(texture(tAn,ua+sl*o).b-h0-tl*o*26.,max(texture(tAn,ua+sl*o*2.3).b-h0-tl*o*60.,texture(tAn,ua+sl*o*4.6).b-h0-tl*o*120.)); mic=1.-smoothstep(.01,.18,ma)*.55*mf*(1.-sm*.6); alb*=1.+(h0-.42)*.62*mf*(1.-sm*.7); } }
#endif
  alb*=mix(vec3(.80,.77,.74),vec3(1.16,1.12,1.06),big.g*.55+mid.g*.45); alb=mix(alb,alb*vec3(.97,.86,.76),smoothstep(.45,.75,big.b)*.7);
  alb*=mix(vec3(.93,.93,.95),vec3(1.08,1.03,.94),sm);   // two countries: grey-brown stony land, golden sand
  // beaten track: finer, paler, smoother
  alb=mix(alb,vec3(.500,.375,.268)*(.80+.34*mid.g),road*.46); nd*=1.-road*.22; alb*=1.-ruts*.07;
  // two worn wheel lines with a crown between them, and washboard across the lane
  if(ruts>.01&&dist<120.){ vec2 e=vec2(1.6/4096.,0.),q=wuv(p); vec2 g=vec2(texture(tNrm,q+e).b-texture(tNrm,q-e).b,texture(tNrm,q+e.yx).b-texture(tNrm,q-e.yx).b); float gln=length(g); if(gln>1e-4){ g/=gln; float w=abs(sgn)-.80; float s=sign(sgn)*w*2.*16.*exp(-w*w*16.)*.055*(.6+.8*mid.b); rg=g*s*road; } }
  // ---- cliffs
  float rk=smoothstep(.10,.24,slope+(mid.b-.5)*.10-sand*.05); vec3 Nr=vec3(0.);
  if(rk>.002){ vec3 bw=pow(abs(Nm),vec3(5.)); bw/=bw.x+bw.y+bw.z+1e-4; float wob=(big.r-.5)*9.; vec2 a=vec2(vW.z,vW.y+wob)/24.,b=vec2(vW.x,vW.y+wob)/24.;
    vec3 c1=texture(tCc,a).rgb*bw.x+texture(tCc,b).rgb*bw.z+texture(tAc,p/9.).rgb*bw.y; vec2 n1=(texture(tCn,a).rg-.5)*2.,n2=(texture(tCn,b).rg-.5)*2.;
    c1=mix(c1,texture(tCc,a*.21).rgb*bw.x+texture(tCc,b*.21).rgb*bw.z+c1*bw.y,.45);
    float band=texture(tNoise,vec2(.13,(vW.y+wob*.8)/92.)).r; c1*=mix(vec3(.60,.53,.49),vec3(1.18,1.12,1.04),smoothstep(.36,.60,band));
    alb=mix(alb,c1,rk); Nr=(vec3(0.,n1.y,n1.x)*bw.x+vec3(n2.x,n2.y,0.)*bw.z)*1.15*(1.-smoothstep(500.,1500.,dist)*.6); nd*=1.-rk; }
  // ---- normal
  vec4 dt=texture(tD,p/64.); vec2 dg=(dt.gb-.5)*(255./400.)*.36*2.*mix(1.,.28,road)*(1.-.75*sand)*mix(1.,.55,far);
  vec3 N=Nm; N.xz-=dg*N.y+rg; float press=smoothstep(.0,-.02,th); nd*=1.-press*.80*step(.05,fresh);
  N=normalize(vec3(N.x+nd.x*.92,N.y,N.z+nd.y*.92)+Nr*rk); N=normalize(vec3(N.x-tg.x*1.15,N.y,N.z-tg.y*1.15));
  // disturbed soil: darker, damp-looking below the crust, loose and pale on the ridges
  float burn=clamp(fresh-1.,0.,1.); fresh=min(fresh,1.); alb=mix(alb,alb*vec3(.70,.66,.62)+vec3(.02,.013,.008),fresh*mix(.42,.85,press)*(1.-.62*sm)); alb=mix(alb,vec3(.50,.365,.255),smoothstep(.004,.03,th)*.55); alb*=mix(vec3(1.),vec3(.16,.15,.145),smoothstep(0.,.75,burn));
  // seen from afar the shaded walls and the turned-up soil melt into two darker lines
  alb*=1.-trail*mix(.44,.26,sm)*(1.-rk);
  float cav=1.-smoothstep(.0,-.12,th)*.34;
  // ---- rain: the ground darkens, then water stands in the hollows and in the ruts
  float pud=0.; if(uWet>.01){ alb*=mix(1.,mix(.54,.62,sm),uWet*(1.-rk*.45)); if(dist<240.){ pud=smoothstep(.03,.13,(.37-dt.r)+(mid.g-.5)*.30+(big.r-.5)*.15-slope*7.+clamp(-th*4.5,0.,.40)*tw)*smoothstep(.42,.92,uWet)*(1.-sm*.85)*(1.-rk)*(1.-smoothstep(150.,240.,dist)); 
    if(pud>.01){ vec2 rip=vec2(0.); if(TIER==0&&uRain>.05&&dist<16.){ for(int i=0;i<2;i++){ vec2 g=p*(5.+float(i)*2.3)+float(i)*7.; vec2 id=floor(g),f=fract(g)-.5; float h=hash12(id); float t=fract(uTime*1.3+h*7.); vec2 o=(vec2(hash12(id+3.1),hash12(id+8.7))-.5)*.5; vec2 e=f-o; float r=length(e); float ring=sin((r-t*.55)*38.)*smoothstep(.10,.0,abs(r-t*.5))*(1.-t); rip+=e/(r+.02)*ring*.16*uRain; } }
      N=normalize(mix(N,vec3(rip.x,1.,rip.y),pud)); alb=mix(alb,alb*.62,pud); } } }
  // ---- light
  float base=sunBase(p); float sh=base*tsh*mic; float gsh=1.; float du=1.;
#if TIER==0
  gsh=sunShadow(vW,vec3(0.,1.,0.),rnd,2.6);
#elif TIER==1
  gsh=shFar(vW,vec3(0.,1.,0.),rnd);
#endif
#if TIER<2
  du=dustLight(vW+vec3(0.,.12,0.));
#endif

  float hs=smoothstep(-.02,.16,dot(Nm,uSun)); sh*=gsh*du*hs;
  // truck keeps sky light off the ground below it
  vec2 q=p-uTruck.xz; vec2 qf=vec2(dot(q,vec2(uTruckF.y,-uTruckF.x)),dot(q,uTruckF)); float tk=1.-uTruck.w*.66*(1.-smoothstep(.45,1.55,abs(qf.x)))*(1.-smoothstep(1.7,3.3,abs(qf.y)));
  float nl=max(dot(N,uSun),0.); nl=mix(nl,max(dot(N,uSun)+.12,0.)/1.12,.35);
  vec3 c=alb*lamp(vW,N)+alb*(uSunC*nl*sh+ambient(N)*(.30+.70*mk.g)*tk*cav*mix(1.,.86+.14*du,1.));
  c+=uSunC*sh*pow(max(dot(normalize(V+uSun),N),0.),24.)*.05*(1.-rk);
  if(uWet>.01){ vec3 R=reflect(-V,N); float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.); vec3 rf=skyLite(R)*gsh*.5+skyLite(R)*.5; c=mix(c,rf,fr*pud*.92)+rf*fr*uWet*(1.-pud)*.16*(1.-rk*.4); c+=uSunC*sh*ggx(N,V,uSun,mix(.42,.09,pud))*mix(.03*uWet,.05,pud); }
  // blown sand: thin streams that snake along just above the surface, sheet after sheet as each gust goes by
  if(uSalt>.04){ vec2 wd=uSalD.xy; float sheet=smoothstep(.33,.58,textureLod(tNoise,(p-uWindOff)/1500.,2.).r); float amt=uSalt*(.42+.68*sheet)*smoothstep(.34,.06,slope)*(1.-uWet)*(1.-smoothstep(.90,1.,V.y)*.5);
    if(amt>.03){ vec2 h=V.xz/max(V.y,.10)*.075; float s1=snd(p+h,wd,dist);
#if TIER==0
      // sheltered behind the truck, squeezed faster round its sides
      vec2 tq=p-uTruck.xz; float al=dot(tq,wd),ac=abs(dot(tq,vec2(-wd.y,wd.x))); amt*=1.-uTruck.w*.85*smoothstep(-1.2,1.,al)*(1.-smoothstep(5.,13.,al))*(1.-smoothstep(1.1,2.6,ac)); amt*=1.-.5*step(.004,-th)*tw;
      float s2=snd(p+uSun.xz/max(uSun.y,.16)*.075,wd,dist); c*=1.-s2*amt*.42*base*gsh; // its own faint shadow, a hand's width away
#endif
      float bk=pow(max(dot(-V,uSun),0.),4.); vec3 sc=vec3(.70,.535,.385)*(uSunC*(.40+.12*uSunT.y+.75*bk)*base*gsh*du+uAmU*.85+uAmH*.15+lamp(vW+vec3(0.,.1,0.),vec3(0.,1.,0.))*.6); c=mix(c,sc,clamp(s1*amt*.72*mix(1.,.72,V.y),0.,.72)); } }
  gl_FragColor=vec4(air(c,vW),vZ);
}` });
  const mesh = new THREE.Group(), T = [0, 1, 2].map(k => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', g.attributes.position); q.setIndex(g.index); const arr = new Float32Array(MAX * 3), ia = new THREE.InstancedBufferAttribute(arr, 3); ia.setUsage(THREE.DynamicDrawUsage); q.setAttribute('iN', ia); q.instanceCount = 0; const o = new THREE.Mesh(q, make(k)); o.frustumCulled = false; o.renderOrder = 5 + k * .1; mesh.add(o); return { o, q, arr, ia, n: 0 }; });
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), bx = new THREE.Box3();
  mesh.userData.update = (cam, tx, tz) => {
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); const cx = cam.position.x, cz = cam.position.z, zm = U.uZoom.value; for (const t of T) t.n = 0;
    const rec = (x, z, s, l) => {
      bx.min.set(x, -12, z); bx.max.set(x + s, 172, z + s); if (!fr.intersectsBox(bx)) return;
      const dx = Math.max(x - cx, 0, cx - x - s), dz = Math.max(z - cz, 0, cz - z - s), d = Math.hypot(dx, dz) * zm;
      if (l > 0 && d < (l < 4 ? R0 : 46) * 2 ** (l - 1)) { const h = s / 2; rec(x, z, h, l - 1); rec(x + h, z, h, l - 1); rec(x, z + h, h, l - 1); rec(x + h, z + h, h, l - 1); return; }
      if (d > 5200) return; const dt = Math.hypot(Math.max(x - tx, 0, tx - x - s), Math.max(z - tz, 0, tz - z - s)), gr = U.uGr.value, t = T[d < (PC ? 46 : 27) * gr || dt < (PC ? 50 : 31) * gr ? 0 : d < (PC ? 170 : 92) * Math.min(1.2, .4 + .6 * gr) ? 1 : 2]; if (t.n >= MAX) return; const n = t.n++ * 3; t.arr[n] = x; t.arr[n + 1] = z; t.arr[n + 2] = s;
    };
    const top = L0 * 2 ** (LV - 1), i0 = Math.floor(cx / top), j0 = Math.floor(cz / top); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) rec((i0 + i) * top, (j0 + j) * top, top, LV - 1);
    for (const t of T) { t.o.visible = t.n > 0 || !!mesh.userData.warm; t.q.instanceCount = t.n; t.ia.clearUpdateRanges(); t.ia.addUpdateRange(0, t.n * 3); t.ia.needsUpdate = true; }
  };
  return mesh;
}

/* ---------------- stones and dry shrubs, generated cell by cell ---------------- */
const CS = 8;
export class Scatter {
  constructor(world, tex, tracks) {
    this.w = world; this.trk = tracks.uni; this.cells = new Map(); this.key = '';
    this.root = new THREE.Group();
    this.stones = [0, 1, 2].map(i => this.stoneMesh(i, tex)); this.stones.forEach(s => this.root.add(s)); this.free = [0, 1, 2].map(i => this.stoneMesh(i, tex, true));
    this.bush = this.bushMesh(tex); this.root.add(this.bush); this.shade = this.shadeMesh(); this.root.add(this.shade); this.grass = this.grassMesh(); this.root.add(this.grass); this.gravel = this.gravelMesh(); this.root.add(this.gravel); for (const m of [...this.stones, this.bush, this.grass, this.shade]) { const u = m.userData; u.bA = new Float32Array(u.a.array.length); u.bB = new Float32Array(u.b.array.length); u.a.setUsage(THREE.DynamicDrawUsage); u.b.setUsage(THREE.DynamicDrawUsage); } this.nearCount = [0, 0, 0, 0, 0]; this.wideCount = [0, 0, 0, 0, 0]; this.detail(2);
  }
  // how much grows and lies about: few, some, all of it
  detail(k) { const g = this.gravel.geometry, d = this.det = (PC ? [[34, .30, 0], [56, .55, .5], [86, 1, 1]] : [[26, .45, 0], [38, .75, .5], [46, 1, 1]])[k]; U.uGd.value = d[0]; g.instanceCount = Math.round(g.attributes.iR.count * d[2]); this.again(); }
  // a stone that has been moved: gone from the picture at once, the rest is packed again a little later
  hide(s) { for (const m of this.stones) { const A = m.userData.a, a = A.array; for (let i = 0, n = m.geometry.instanceCount * 4; i < n; i += 4) if (a[i] === Math.fround(s[0]) && a[i + 2] === Math.fround(s[2])) { a[i + 3] = 0; A.clearUpdateRanges(); A.addUpdateRange(0, n); A.needsUpdate = true; } } this.again(); }
  again() { if (this.job) this.more = true; else this.ci = undefined; }
  stoneMesh(k, tex, free) {
    let g = new THREE.IcosahedronGeometry(1, k === 0 ? 3 : k === 1 ? 1 : 0); const p = g.attributes.position, v = new THREE.Vector3();
    const nz = (x, y, z, s) => { const f = (a, b, c) => hash(a * 157 + b, c * 113 + s, 7 + k) * 2 - 1; const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), u = x - i, w = y - j, t = z - l; const S = q => q * q * (3 - 2 * q); let r = 0; for (let c = 0; c < 8; c++) { const a = c & 1, b = c >> 1 & 1, d = c >> 2; r += f(i + a, j + b, l + d) * (a ? S(u) : 1 - S(u)) * (b ? S(w) : 1 - S(w)) * (d ? S(t) : 1 - S(t)); } return r; };
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize(); let r = 1 + .30 * nz(v.x * 1.5 + 9, v.y * 1.5 + 9, v.z * 1.5 + 9, 1) + .11 * nz(v.x * 3.6 + 20, v.y * 3.6 + 20, v.z * 3.6 + 20, 2);
      v.multiplyScalar(r); // chip flat facets
      for (let q = 0; q < 7; q++) { const a = hash(q, k, 3) * 6.283, b = hash(q, k, 4) * 1.7 - .6, s = Math.sqrt(Math.max(0, 1 - b * b * .8)), nx = Math.cos(a) * s, ny = b * .9, nzz = Math.sin(a) * s, l = Math.hypot(nx, ny, nzz), d = (v.x * nx + v.y * ny + v.z * nzz) / l, m = .74 + .16 * hash(q, k, 5); if (d > m) { const e = (d - m) * .86 / l; v.x -= nx * e; v.y -= ny * e; v.z -= nzz * e; } }
      p.setXYZ(i, v.x, v.y * .72, v.z * (k === 1 ? .7 : .86));
    }
    // smooth normals across the split faces
    const key = i => Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500), acc = new Map(); g.computeVertexNormals(); const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const q = key(i); let a = acc.get(q); if (!a) acc.set(q, a = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); }
    for (let i = 0; i < p.count; i++) { const a = acc.get(key(i)); const fx = n.getX(i), fy = n.getY(i), fz = n.getZ(i), l = Math.hypot(...a); let X = a[0] / l * .72 + fx * .28, Y = a[1] / l * .72 + fy * .28, Z = a[2] / l * .72 + fz * .28; const m = Math.hypot(X, Y, Z); n.setXYZ(i, X / m, Y / m, Z / m); }
    const ig = new THREE.InstancedBufferGeometry(); ig.attributes = g.attributes; const MAX = free ? 90 : k === 0 ? 260 : 1500;
    const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); ig.setAttribute('iP', a); ig.setAttribute('iQ', b); ig.instanceCount = 0; const fc = free ? new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4) : null; if (free) { ig.setAttribute('iO', fc); for (const e of [a, b, fc]) e.setUsage(THREE.DynamicDrawUsage); }
    const vs = `${free ? 'attribute vec4 iO; vec3 tn(vec3 v){ return v+2.*cross(iO.xyz,cross(iO.xyz,v)+iO.w*v); }' : ''} attribute vec4 iP,iQ; varying vec3 vW,vN,vL; varying float vZ,vT,vG;
void main(){ float c=cos(iQ.x),s=sin(iQ.x); vec3 q=position*vec3(1.,iQ.y,1.); vec3 n=normalize(normal/vec3(1.,iQ.y,1.)); q=vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z); n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z); ${free ? 'vec3 q0=q; q=tn(q); n=tn(n);' : ''} vL=${free ? 'q0' : 'q'}*iP.w+iQ.w*7.; vG=q.y*iP.w; vN=n; vT=iQ.z; vec4 w=vec4(iP.xyz+q*iP.w,1.); vW=w.xyz; vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v; }`;
    const m = mat({ uniforms: { tCc: { value: tex.cc }, tCn: { value: tex.cn } }, vertexShader: vs, fragmentShader: COMMON + /* glsl */`
uniform sampler2D tCc,tCn; varying vec3 vW,vN,vL; varying float vZ,vT,vG;
void main(){ vec3 N=normalize(vN),V=normalize(uCam-vW); vec3 bw=pow(abs(N),vec3(4.)); bw/=bw.x+bw.y+bw.z; vec3 q=vL*.42; 
  vec3 al=texture(tCc,q.zy).rgb*bw.x+texture(tCc,q.xz).rgb*bw.y+texture(tCc,q.xy).rgb*bw.z; al=mix(vec3(dot(al,vec3(.4,.4,.2))),al,.95)*1.30*mix(vec3(.80,.74,.70),vec3(1.16,1.06,.95),vT);
  vec2 a=texture(tCn,q.zy).rg-.5,b=texture(tCn,q.xz).rg-.5,c=texture(tCn,q.xy).rg-.5; N=normalize(N+(vec3(0.,a.y,a.x)*bw.x+vec3(b.x,0.,b.y)*bw.y+vec3(c.xy,0.)*bw.z)*1.5);
  float dustT=smoothstep(.35,.95,N.y)*.45+smoothstep(.10,-.02,vG)*.75; al=mix(al,vec3(.50,.365,.255),clamp(dustT,0.,.85));
  al*=1.-.42*uWet; float rnd=ign(),d=distance(uCam,vW); float sh=sunBase(vW.xz)*dustLight(vW); if(d<95.) sh*=sunShadow(vW,N,rnd,3.); float ao=mix(.42,1.,smoothstep(-.05,.30,vG))*(.6+.4*max(N.y+.4,0.));
  vec3 co=al*(uSunC*max(dot(N,uSun),0.)*sh+ambient(N)*ao)+uSunC*sh*ggx(N,V,uSun,mix(.7,.25,uWet))*.035+al*lamp(vW,N)+skyLite(reflect(-V,N))*pow(1.-max(dot(N,V),0.),4.)*uWet*.25; gl_FragColor=vec4(air(co,vW),vZ); }` });
    const o = new THREE.Mesh(ig, m); o.frustumCulled = false; o.userData = { a, b, c: fc, MAX, depth: mat({ vertexShader: vs, fragmentShader: 'void main(){gl_FragColor=vec4(gl_FragCoord.z*8.-3.5);}' }) }; return o;
  }
  bushMesh(tex) {
    const P = [], T = [], Nn = [], I = []; const cards = 7;
    for (let k = 0; k < cards; k++) { const a = k / cards * Math.PI + (k % 2) * .2, c = Math.cos(a), s = Math.sin(a), o = P.length / 3, tilt = (k % 2 ? 1 : -1) * .22, nx = -s, nz = c;
      for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) { const x = (i / 2 - .5) * 2, y = j / 2, bend = tilt * y + .16 * Math.sin(x * 2 + k) * y; P.push(c * x + nx * bend, y, s * x + nz * bend); T.push(i / 2, 1 - y); const n = [c * x * .9 + nx * tilt, .55 + y * .5, s * x * .9 + nz * tilt], l = Math.hypot(...n); Nn.push(n[0] / l, n[1] / l, n[2] / l); }
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = o + j * 3 + i; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(new Float32Array(cards * 9).map((_, i) => Math.floor(i / 9)), 1)); g.setIndex(I);
    const MAX = 1700, a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('iP', a); g.setAttribute('iQ', b); g.instanceCount = 0;
    const vs = COMMON + `attribute vec4 iP,iQ; attribute float aC; varying vec3 vW,vN; varying vec2 vU; varying float vZ,vT,vY;
void main(){ float c=cos(iQ.x),s=sin(iQ.x); vec3 r3=fract(sin(vec3(aC*12.99+iQ.w*78.2,aC*39.3+iQ.w*31.7,aC*7.1+iQ.w*53.9))*43758.5453); vec3 q=position*vec3(iP.w*(.80+.36*r3.x),iP.w*iQ.y*(.62+.52*r3.y),iP.w*(.80+.36*r3.x)); q.xz+=(r3.xz-.5)*(.16+.36*position.y)*iP.w; q=vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z); vec3 n=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);
  vec3 w=iP.xyz+q; float k=position.y*position.y; // sway with the same gusts that carry the dust
  float gu=textureLod(tNoise,(iP.xz-uWindOff)/170.,0.).r; float wl=length(uWindV); vec2 wd=uWindV/(wl+1e-3); float fl=sin(uTime*(5.+iQ.z*3.)+iQ.w*20.+position.x*2.)*.5+sin(uTime*11.+position.x*5.+iQ.w*9.)*.25;
  float br=min(wl,9.); w.xz+=wd*k*iP.w*(br*.016*(gu*1.5)+fl*.009*br*gu)+vec2(-wd.y,wd.x)*fl*k*.015*iP.w*gu*br*.4;
  vec2 dt=w.xz-uTruck.xz; float dd=length(dt); float pu=1.-smoothstep(1.0,2.7,dd); w.xz+=dt/(dd+.01)*pu*k*iP.w*.8; w.y-=pu*q.y*.62; // the truck pushes it over
  vW=w; vN=n; vU=vec2((uv.x+(iQ.z>.5?1.:0.))*.5,uv.y); vT=iQ.w; vY=position.y; vec4 v=viewMatrix*vec4(w,1.); vZ=-v.z; gl_Position=projectionMatrix*v; }`;
    const m = mat({ uniforms: { tB: { value: tex.bush } }, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: COMMON + /* glsl */`
uniform sampler2D tB; varying vec3 vW,vN; varying vec2 vU; varying float vZ,vT,vY;
void main(){ vec3 t=texture(tB,vU).rgb; float fw=clamp(vZ*uZoom*${PC ? '.0055,0.,.11' : '.010,0.,.17'}); if(t.g<.50-fw) discard; vec3 N=normalize(vN),V=normalize(uCam-vW);
  float dryB=step(.70,fract(vT*7.31)); vec3 tip=mix(mix(vec3(.285,.285,.195),vec3(.365,.345,.235),vT),mix(vec3(.37,.255,.150),vec3(.31,.225,.13),vT),dryB); vec3 al=mix(mix(vec3(.105,.092,.060),vec3(.130,.084,.054),dryB),tip,t.r)*(.55+.72*t.r); al=mix(al,mix(vec3(.34,.33,.20),vec3(.42,.32,.185),dryB),t.b*.34); al=mix(al,vec3(.47,.35,.24),(1.-smoothstep(.0,.35,vY))*.30);
  float rnd=ign(),d=distance(uCam,vW); float sh=sunBase(vW.xz)*dustLight(vW); if(d<95.) sh*=sunShadow(vW,vec3(0.),rnd,4.)*.85+.15; float nl=dot(N,uSun)*.5+.5; float back=pow(max(dot(-V,uSun),0.),4.);
  float ao=.35+.65*smoothstep(0.,.8,vY); vec3 c=al*(uSunC*sh*(nl*nl*.62+back*.55)*mix(.45,1.,vY)+ambient(N)*ao+lamp(vW,normalize(N+V))*.9)*(1.-.3*uWet); gl_FragColor=vec4(air(c,vW),vZ); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData = { a, b, MAX, depth: mat({ uniforms: { tB: { value: tex.bush } }, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: 'uniform sampler2D tB; varying vec2 vU; void main(){ if(texture(tB,vU).g<.4) discard; gl_FragColor=vec4(gl_FragCoord.z*8.-3.5);}' }) }; return o;
  }
  // dry desert grass: thin blades that lean with the wind, glow against the sun and stay flat where a tyre has passed
  grassMesh() {
    const P = [], B = [], I = [], n = 21; for (let k = 0; k < n; k++) { const o = P.length / 3, a = k * 2.39996 + hash(k, 3, 5) * .7, r = Math.pow(k / n, .8) * .27, l = [Math.cos(a) * r, Math.sin(a) * r, a + (hash(k, 1, 9) - .5) * 1.2, .55 + .45 * hash(k, 7, 2)]; for (const [x, y] of [[-1, 0], [1, 0], [-.8, .5], [.8, .5], [0, 1]]) { P.push(x, y, hash(k, 5, 4)); B.push(...l); } I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aBl', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I); const MAX = PC ? 9000 : 1700, a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('iP', a); g.setAttribute('iQ', b); g.instanceCount = 0;
    const body = `attribute vec4 aBl,iP,iQ; uniform sampler2D tTrk; uniform vec4 uTrk; uniform float uShW,uGd;
vec3 blade(out float t,out float flat_){ t=position.y; float c=cos(iQ.x),s=sin(iQ.x); vec2 rt=mat2(c,s,-s,c)*aBl.xy; float an=aBl.z+iQ.x; vec2 dr=vec2(cos(an),sin(an)); vec2 pq=iP.xz+rt*iP.w; float fd=1.-smoothstep(uGd*.81,uGd,distance(uFoc.xz,iP.xz)); float h=iP.w*aBl.w*iQ.y*fd;
  float gu=textureLod(tNoise,(iP.xz-uWindOff)/120.,0.).r; float wl=length(uWindV); vec2 wd=uWindV/(wl+1e-3); float fl=sin(uTime*(3.2+position.z*2.2)+iQ.w*30.+aBl.z*3.+dot(iP.xz,wd)*.7); float ln=.16+.85*position.z*position.z; float bw=min(wl,9.)*(.030+.075*gu)*(1.+fl*.32);
  vec2 e=abs(pq-uTrk.xy); flat_=0.; if(max(e.x,e.y)*2.*uTrk.z<.94) flat_=smoothstep(.12,.45,textureLod(tTrk,pq*uTrk.z,0.).g); vec2 tq=pq-uTruck.xz; vec2 q=vec2(dot(tq,vec2(uTruckF.y,-uTruckF.x)),dot(tq,uTruckF)); float un=uTruck.w*(1.-smoothstep(.85,1.15,abs(q.x)))*(1.-smoothstep(2.3,2.9,abs(q.y))); float fz=max(flat_,un*.75);
  vec2 lean=dr*ln+wd*bw+uTruckF*fz*1.1; float ll=length(lean); float up=1./sqrt(1.+ll*ll*t*.9); vec3 w=vec3(pq.x,iP.y,pq.y); w.xz+=lean*t*t*h*up; w.y+=t*h*up*(1.-fz*.80); vec3 tv=normalize(vec3(lean.x*t*1.6,1.-fz*.7,lean.y*t*1.6)),vw=w-uCam; vec3 sd=normalize(cross(tv,vw)); float d=length(vw); w+=sd*position.x*max(max(.0042*(1.-t*.55),uShW*(1.-t*.6)),uShW>0.?0.:d*uPx*.62*(1.-t*.4))*fd; return w; }`;
    const uniforms = { tTrk: this.trk.tTrk, uTrk: this.trk.uTrk };
    const m = mat({ uniforms, side: THREE.DoubleSide, vertexShader: COMMON + 'uniform float uPx; ' + body + `varying vec3 vC; varying float vZ; void main(){ float t,fz; vec3 w=blade(t,fz); vec3 V=normalize(uCam-w); float sh=sunBase(iP.xz)*dustLight(w); sh*=sunShadow(w,vec3(0.,1.5,0.),iQ.w,5.); vec3 al=mix(vec3(.33,.235,.125),mix(vec3(.60,.47,.27),vec3(.42,.40,.20),iQ.z),t)*(.72+.5*position.z); al=mix(al,al*vec3(.75,.68,.6),fz*.6)*(1.-.35*uWet); float bk=pow(max(dot(-V,uSun),0.),3.); float ao=.28+.72*t; vC=al*(uSunC*sh*(.34+.26*t+bk*1.15*t)*ao+ambient(vec3(0.,1.,0.))*ao+lamp(w,V)*.9); vC=air(vC,w); vec4 v=viewMatrix*vec4(w,1.); vZ=-v.z; gl_Position=projectionMatrix*v; }`, fragmentShader: 'varying vec3 vC; varying float vZ; void main(){ gl_FragColor=vec4(vC,vZ); }' });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData = { a, b, MAX, depth: mat({ uniforms, side: THREE.DoubleSide, vertexShader: COMMON + 'uniform float uPx; ' + body + 'void main(){ float t,f; vec3 w=blade(t,f); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: 'void main(){gl_FragColor=vec4(gl_FragCoord.z*8.-3.5);}' }) }; return o;
  }
  // loose gravel and clods round the player: thousands of small stones, each with its own real shadow; they stay put as you move past
  gravelMesh() {
    const s = new THREE.IcosahedronGeometry(1, 0), sp = s.attributes.position, P = [], Nn = []; for (let f = 0; f < 20; f++) { const v = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(sp, f * 3 + k)); if ((v[0].y + v[1].y + v[2].y) / 3 < -.45) continue; const j = v.map(q => { const a = hash(Math.round(q.x * 90), Math.round(q.y * 90), Math.round(q.z * 90) + 5), k = .78 + .44 * a; return q.clone().multiplyScalar(k); }); const n = j[1].clone().sub(j[0]).cross(j[2].clone().sub(j[0])).normalize(); for (let k = 0; k < 3; k++) { P.push(j[k].x, j[k].y, j[k].z); const m = n.clone().multiplyScalar(.75).add(v[k].clone().multiplyScalar(.25)).normalize(); Nn.push(m.x, m.y, m.z); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); const MAX = PC ? 8200 : 2900, a = new Float32Array(MAX * 4); for (let i = 0; i < MAX * 4; i++) a[i] = hash(i, 7, 77); g.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = MAX;
    const body = `attribute vec4 iR; uniform sampler2D tTrk; uniform vec4 uTrk; uniform vec3 uGc; varying vec3 vW,vN; varying float vZ,vT,vU;
void main(){ const float D=${PC ? '46.' : '27.'}; vec2 p=iR.xy*D+uGc.xy; vec2 c=uGc.xy; p=c+mod(p-c+D*.5,D)-D*.5; vec2 id=floor((p-iR.xy*D)/D+.5); vec4 h4=fract(sin(vec4(iR.z*91.7+id.x*17.3,iR.w*57.1+id.y*31.7,iR.x*73.9+id.x*3.1,iR.y*47.3+id.y*7.7))*43758.5453); p+=(h4.xy-.5)*1.4;
  float cl=textureLod(tNoise,p/13.,0.).g*.6+textureLod(tNoise,p/3.1,0.).r*.4; vec4 mk=textureLod(tMask,wuv(p),0.); float d=distance(p,c); float r=mix(.0085,.042,pow(h4.z,4.2))*smoothstep(${PC ? '23.,17.' : '13.5,10.'},d)*step(h4.w,smoothstep(.36,.60,cl)*1.15+.10)*(1.-smoothstep(.35,.8,mk.b)*.9)*uGc.z; if(r<.0015){ gl_Position=vec4(9.); return; }
  float y=macroH(p)+(textureLod(tD,p/64.,0.).r-.5)*.36*detAmp(mk); vec2 e=abs(p-uTrk.xy); if(max(e.x,e.y)*2.*uTrk.z<.95){ vec4 t=textureLod(tTrk,p*uTrk.z,0.); y+=(t.r-.5)*.36; r*=1.-smoothstep(.25,.6,t.g)*.75; }
  float a=h4.x*6.283,ca=cos(a),sa=sin(a); vec3 q=position*vec3(1.,.62+.3*h4.y,.7+.3*h4.w); q=vec3(ca*q.x+sa*q.z,q.y,-sa*q.x+ca*q.z); vec3 n=vec3(ca*normal.x+sa*normal.z,normal.y,-sa*normal.x+ca*normal.z); vec3 w=vec3(p.x,y+r*.28,p.y)+q*r; vW=w; vN=n; vT=h4.y; vU=h4.w; vec4 v=viewMatrix*vec4(w,1.); vZ=-v.z; gl_Position=projectionMatrix*v; }`;
    const uGc = this.uGc = { value: new THREE.Vector3(0, 0, 1) }, uniforms = { tTrk: this.trk.tTrk, uTrk: this.trk.uTrk, uGc, tH: { value: this.w.tH }, tD: { value: this.w.tD } };
    const m = mat({ uniforms, vertexShader: COMMON + HEIGHT + body, fragmentShader: COMMON + `varying vec3 vW,vN; varying float vZ,vT,vU; void main(){ vec3 N=normalize(vN),V=normalize(uCam-vW); vec3 al=vT<.62?mix(vec3(.40,.285,.19),vec3(.53,.40,.285),vT*1.6):mix(vec3(.22,.19,.165),vec3(.47,.42,.36),fract(vT*7.)); al*=.85+.3*vU; al=mix(al,vec3(.50,.37,.255),max(N.y,0.)*.28)*(1.-.42*uWet); float sh=sunBase(vW.xz)*dustLight(vW); float nl=max(dot(N,uSun),0.); if(nl>0.) sh*=sunShadow(vW,N*.6,ign(),2.); vec3 c=al*(uSunC*nl*sh+ambient(N)*(.55+.40*max(N.y,0.))+lamp(vW,N)); c+=uSunC*sh*ggx(N,V,uSun,mix(.7,.25,uWet))*.03; gl_FragColor=vec4(air(c,vW),vZ); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData = { depth: mat({ uniforms, vertexShader: COMMON + HEIGHT + body, fragmentShader: DEPTH }) }; return o;
  }
  shadeMesh() {                                                // long low-sun shadows past the reach of the shadow map
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 2, 0, 1, 2, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
    const MAX = 2000, a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('iP', a); g.setAttribute('iQ', b); g.instanceCount = 0;
    const m = mat({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { tH: { value: this.w.tH }, tD: { value: this.w.tD } }, vertexShader: COMMON + HEIGHT + `attribute vec4 iP,iQ; varying vec2 vU; varying float vA; void main(){ vec2 sd=-normalize(uSun.xz),pd=vec2(-sd.y,sd.x); float L=iQ.x*min(length(uSun.xz)/uSun.y,14.)+iP.w*.5; float v=position.y*.5; vec2 o=pd*(position.x-.5)*2.1*iP.w*1.0+sd*(v*L*1.12-.35*iP.w); vec2 q=iP.xz+o; float y=macroH(q); float dq=distance(uCam.xz,q)*uZoom; if(dq<130.) y+=(textureLod(tD,q/64.,0.).r-.5)*.36*detAmp(textureLod(tMask,wuv(q),0.))*(1.-smoothstep(55.,130.,dq)); vec3 w=vec3(q.x,y+.035+dq*.0006,q.y); vU=vec2(position.x*2.-1.,v); float d=distance(uCam,w); vA=smoothstep(60.,69.,distance(uFoc.xz,iP.xz))*(1.-smoothstep(150.,190.,d))*sunBase(iP.xz)*clamp(dot(uSunC,vec3(.33))/(dot(uAmU,vec3(.33))*3.2+.001),0.,1.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: COMMON + `varying vec2 vU; varying float vA; void main(){ float n=texture(tNoise,vU*vec2(.10,.22)+vA).r-.5; float e=1.-smoothstep(.25,.95,length(vec2(vU.x*(1.1+.2*n),max(vU.y*1.25-.35,-.3)))+n*.8); vec3 k=mix(vec3(1.),vec3(.40,.48,.58),e*vA*.95); gl_FragColor=vec4(k,1.); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; o.userData = { a, b, MAX }; return o;
  }
  cell(i, j) {
    const k = i + ',' + j; let c = this.cells.get(k); if (c) return c;
    const w = this.w, per = 4096 / CS, a = wrap(i, per), b = wrap(j, per), x0 = i * CS, z0 = j * CS; c = { s: [], b: [], g: [] }; let sd = 1; const r = () => hash(a, b, 1000 + sd++);
    const dens = w.noise((x0 + 4) / 90, (z0 + 4) / 90), sand = w.bil(w.sand, x0 + 4, z0 + 4), clump = w.noise((x0 + 4) / 31 + 5, (z0 + 4) / 31);
    const nS = Math.floor((.6 + 9 * Math.max(0, clump - .38) + 5 * Math.max(0, dens - .45)) * (1 - sand) * 3.6 + r());
    for (let q = 0; q < nS; q++) { const x = x0 + r() * CS, z = z0 + r() * CS, u = r(), rd = Math.abs(w.roadDist(x, z)); let R = .035 / Math.pow(1 - u * .985, .62); if (R > .22 && r() > .5) R *= .5; if (rd < 3.0 && R > .07) continue; const h = w.height(x, z); c.s.push([x, h - R * .16, z, R, r() * 6.28, .7 + r() * .5, r(), r(), r() < .5 ? 1 : 2]); }
    const slope = Math.abs(w.macro(x0 + 6, z0) - w.macro(x0 - 2, z0)) / 8; if (r() < .015 + slope * .20) { const x = x0 + r() * CS, z = z0 + r() * CS; if (Math.abs(w.roadDist(x, z)) > 6) { const R = .52 + r() * r() * 1.15; c.s.push([x, w.height(x, z) - R * .22, z, R, r() * 6.28, .75 + r() * .4, r(), r(), 0]); } }
    const bd = (Math.max(0, dens - .30) * 4.6 + Math.max(0, clump - .46) * 3.2) * (1 - sand * .78) * Math.max(0, 1 - slope * 3.2) + .10; const nB = Math.floor(bd + r());
    for (let q = 0; q < nB; q++) { const x = x0 + r() * CS, z = z0 + r() * CS; if (Math.abs(w.roadDist(x, z)) < 3.2) continue; const R = .27 + r() * .42 + r() * r() * r() * .80; c.b.push([x, w.height(x, z) - .04, z, R, r() * 6.28, .85 + r() * .5, r(), r()]); }
    const gf = Math.max(0, Math.min(1, (w.noise(x0 / 1100 + .39, z0 / 1100 + .31) - .43) / .16)), gn = w.noise(x0 / 170 + .2, z0 / 170 + .7), nG = Math.floor((gf * gf * 15 * Math.max(0, gn * 2.1 - .35) + .55) * (1 - sand * .80) * Math.max(0, 1 - slope * 3) + r()), nX = PC ? Math.round(nG * 1.6 + (gn > .42 ? 1.2 : .2)) : 0;
    for (let q = 0; q < nG + nX; q++) { const x = x0 + r() * CS, z = z0 + r() * CS, rd = Math.abs(w.roadDist(x, z)); if (rd < 2.7 && !(rd < .35 && r() < .4)) continue; const u = r(); c.g.push([x, w.height(x, z) - .012, z, (.26 + u * u * .34) * (rd < 1 ? .5 : 1), r() * 6.28, .75 + r() * .5, r() * r(), r()]); }
    if (this.cells.size > 7000) { let n = 400; for (const q of this.cells.keys()) { this.cells.delete(q); if (--n < 0) break; } } this.cells.set(k, c); return c;
  }
  // a great charge leaves nothing standing or lying where it was
  clear(x, z, r) { for (let j = Math.floor((z - r) / CS); j <= Math.floor((z + r) / CS); j++) for (let i = Math.floor((x - r) / CS); i <= Math.floor((x + r) / CS); i++) { const c = this.cell(i, j), f = s => Math.hypot(s[0] - x, s[2] - z) > r + s[3] * .5; c.s = c.s.filter(f); c.b = c.b.filter(f); c.g = c.g.filter(f); } }
  // Refills the instance buffers as the truck moves. The work is spread over many frames so it never causes a hitch.
  update(x, z, force) {
    const ci = Math.floor(x / CS), cj = Math.floor(z / CS), order = this.order || (this.order = (() => { const o = [], R = 20; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d <= R) o.push([i, j, d * CS]); } return o.sort((a, b) => a[2] - b[2]); })());
    if (force) this.job = null; if (!this.job && (force || this.ci === undefined || Math.abs(ci - this.ci) + Math.abs(cj - this.cj) >= 1)) { this.ci = ci; this.cj = cj; this.job = { i: 0, cnt: [0, 0, 0], near: [0, 0, 0], nb: 0, ns: 0, nn: 0, ng: 0, gn: 0, wide: [0, 0, 0], wb: 0 }; }
    const J = this.job; if (!J) return; const end = force ? order.length : Math.min(order.length, J.i + 90), t0 = performance.now(); const sh = this.shade.userData, bm = this.bush.userData, gm = this.grass.userData;
    for (; J.i < end; J.i++) {
      if (!force && (J.i & 7) === 0 && performance.now() - t0 > 1.6) return; const [i, j, d] = order[J.i], c = this.cell(this.ci + i, this.cj + j);
      for (const s of c.s) { if (s.b || s[3] < .06 && d > 24) continue; if (s[3] < .13 && d > 52) continue; const k = s[8] && s[3] > d * .0058 ? 1 : s[8] ? 2 : 0, m = this.stones[k].userData, n = J.cnt[k]; if (n >= m.MAX) continue; const A = m.bA, B = m.bB, o = n * 4; A[o] = s[0]; A[o + 1] = s[1]; A[o + 2] = s[2]; A[o + 3] = s[3]; B[o] = s[4]; B[o + 1] = s[5]; B[o + 2] = s[6]; B[o + 3] = s[7]; J.cnt[k]++; if (d <= (PC ? 42 : 26)) J.near[k] = J.cnt[k]; if (d <= 78) J.wide[k] = J.cnt[k];
        if (s[3] > .28 && J.ns < sh.MAX) { const o = J.ns++ * 4; sh.bA[o] = s[0]; sh.bA[o + 1] = s[1]; sh.bA[o + 2] = s[2]; sh.bA[o + 3] = s[3] * .95; sh.bB[o] = s[3] * .9; } }
      if (d < this.det[0] + 4) for (let q = 0; q < c.g.length; q++) { const s = c.g[q]; if (J.ng >= gm.MAX) break; if ((q * .618 + .5) % 1 >= this.det[1]) continue; const o = J.ng++ * 4; gm.bA.set([s[0], s[1], s[2], s[3]], o); gm.bB.set([s[4], s[5], s[6], s[7]], o); if (d <= (PC ? 36 : 22)) J.gn = J.ng; if (d <= (PC ? 52 : 34)) J.gw = J.ng; }
      for (const s of c.b) { if (J.nb < bm.MAX) { const o = J.nb++ * 4, A = bm.bA, B = bm.bB; A[o] = s[0]; A[o + 1] = s[1]; A[o + 2] = s[2]; A[o + 3] = s[3]; B[o] = s[4]; B[o + 1] = s[5]; B[o + 2] = s[6]; B[o + 3] = s[7]; if (d <= (PC ? 42 : 26)) J.nn = J.nb; if (d <= 78) J.wb = J.nb; }
        if (J.ns < sh.MAX) { const o = J.ns++ * 4; sh.bA[o] = s[0]; sh.bA[o + 1] = s[1]; sh.bA[o + 2] = s[2]; sh.bA[o + 3] = s[3] * .8; sh.bB[o] = s[3] * s[5] * .85; } }
    }
    if (J.i < order.length) return; this.job = null; if (this.more) { this.more = false; this.ci = undefined; } this.nearCount = [...J.near, J.nn, J.gn]; this.wideCount = [...J.wide, J.wb, J.gw || 0];
    const put = (m, n) => { const u = m.userData; u.a.array.set(u.bA.subarray(0, n * 4)); u.b.array.set(u.bB.subarray(0, n * 4)); for (const q of [u.a, u.b]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; } m.geometry.instanceCount = n; }; this.stones.forEach((m, i) => put(m, J.cnt[i])); put(this.bush, J.nb); put(this.grass, J.ng); put(this.shade, J.ns);
  }
  // stones near a point, for wheels and body
  near(x, z, f, wide) { const ci = Math.floor(x / CS), cj = Math.floor(z / CS); const fx = x / CS - ci, fz = z / CS - cj; const i0 = wide || fx < .2 ? -1 : 0, i1 = wide || fx > .8 ? 1 : 0, j0 = wide || fz < .2 ? -1 : 0, j1 = wide || fz > .8 ? 1 : 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const s of this.cell(ci + i, cj + j).s) f(s); }
}
