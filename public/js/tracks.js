// Tyre tracks: every metre driven is stored and pressed into a height texture that scrolls with the truck.
import * as THREE from './three.module.min.js';
import { U } from './glsl.js';
const MAX = 48000, BK = 256;                                    // stored segments (oldest are reused), in blocks that know where they lie
export class Tracks {
  constructor(renderer, size = 1536) {
    // three sheets of the same tracks: every lug close by, the ruts themselves out to 100 m, and where the wheels went out to half a kilometre
    this.r = renderer; this.size = size; this.S = 48; this.MS = 192; this.FS = 1024; this.fsize = 2048; const ani = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const rt = (n, mip, o) => { const t = new THREE.WebGLRenderTarget(n, n, { ...o, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter }); if (mip) t.texture.anisotropy = ani; return t; }, HF = { format: THREE.RGFormat, type: THREE.HalfFloatType };
    this.near = rt(size, false, HF); this.mid = rt(size, true, HF); this.far = rt(this.fsize, true, { format: THREE.RGFormat, type: THREE.UnsignedByteType });
    this.uni = { tTrk: { value: this.near.texture }, tMid: { value: this.mid.texture }, tFar: { value: this.far.texture }, uTrk: { value: new THREE.Vector4(0, 0, 1 / this.S, this.S / size * 1.1) }, uMid: { value: new THREE.Vector4(0, 0, 1 / this.MS, this.MS / size) }, uFar: { value: new THREE.Vector4(0, 0, 1 / this.FS, this.FS / this.fsize) } };
    const g = this.geo = new THREE.BufferGeometry(); this.A = new Float32Array(MAX * 4 * 4); this.B = new Float32Array(MAX * 4 * 3); this.bb = new Float32Array(Math.ceil(MAX / BK) * 4).fill(0);
    this.aA = new THREE.BufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage); this.aB = new THREE.BufferAttribute(this.B, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', this.aA); g.setAttribute('aB', this.aB);
    const ix = new Uint32Array(MAX * 6); for (let i = 0; i < MAX; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); g.setIndex(new THREE.BufferAttribute(ix, 1));
    const vs = `attribute vec4 aA; attribute vec3 aB; uniform vec3 uO; varying vec4 vA; varying vec2 vB,vW; void main(){ vA=vec4(aA.zw,aB.xy); vB=vec2(aB.z,0.); vW=aA.xy; vec2 p=(aA.xy*uO.z-uO.xy)*2.-1.; gl_Position=vec4(p,0.,1.); }`;
    this.mN = new THREE.ShaderMaterial({ uniforms: { uO: { value: new THREE.Vector3() }, tNoise: U.tNoise }, vertexShader: vs, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      fragmentShader: `uniform sampler2D tNoise; varying vec4 vA; varying vec2 vB,vW; // vA: across, along(m), depth, slip   vB.x: outward push
void main(){ if(vA.w>5.){ float r=length(vA.xy),n=texture(tNoise,vW*.42).r-.45,q=texture(tNoise,vW*1.3).g-.5,g=atan(vA.y,vA.x); float ray=texture(tNoise,vec2(g*.9,.37+vA.z)).g-.45; float e=r*(1.+n*.55)+q*.22; float bowl=1.-smoothstep(.1,1.02,e); float rim=smoothstep(.78,1.04,e)*(1.-smoothstep(1.06,1.75+ray,e)); float h=-vA.z*bowl*(1.+q*.5)+vA.z*rim*(.55+1.1*n+q*.8); float al=clamp((1.-smoothstep(1.35+ray*1.5,2.25+ray*.6,e)),0.,1.); float bn=vB.x*clamp(1.15-e*.72-ray*.9+n*.5,0.,1.); gl_FragColor=vec4(h/.36+.5,min(1.,.35+bowl*.65+rim*.5)*al+bn,0.,al); return; } float n=texture(tNoise,vW*.42).r, n2=texture(tNoise,vW*.8).g-.5, n3=texture(tNoise,vW*2.1).b; float slip=clamp(vA.w,0.,1.); float a=abs(vA.x)+n2*(.10+slip*.55);
  // tread blocks bite deeper than the grooves; a spinning or sliding wheel smears them away and leaves drag lines instead
  float s=vA.y/.0942; float sh=abs(fract(s+abs(vA.x)*.38)-.5)*2.; float c=abs(fract(s+.25+vA.x*.8)-.5)*2.;
  float lug=abs(vA.x)>.54?smoothstep(.22,.42,sh):smoothstep(.16,.36,c); lug*=smoothstep(.03,.08,abs(abs(vA.x)-.52));
  float in1=1.-smoothstep(.86,1.10,a); float bowl=1.-.35*a*a; float drag=(texture(tNoise,vec2(vA.x*.11+.3,vA.y*.012)).g-.42)*1.2+(texture(tNoise,vec2(vA.x*.31,vA.y*.02+.4)).r-.42)*.7;
  float h=-vA.z*(bowl*(.86+.5*slip*n2)+drag*slip*.75)+ (lug-.5)*-.016*(1.-slip*.85)*smoothstep(.006,.03,vA.z);
  // what comes out of the groove lies beside it: a loose, lumpy bank, higher on the side the tyre was pushed towards
  float side=1.+vB.x*sign(vA.x)*1.15; float wide=mix(1.25,1.38,slip); float bm=smoothstep(.92,1.16,a)*(1.-smoothstep(wide,2.02,a)); float berm=vA.z*(.42+slip*.52)*max(side,0.)*(.30+1.15*n+slip*(n3-.42)*1.6);
  float H=mix(berm,h,in1); float al=max(in1,bm*mix(.80,.95,slip)*smoothstep(.004,.02,vA.z)); float fr=mix((.35+.35*slip)*bm,.55+.45*slip,in1);
  gl_FragColor=vec4(H/.36+.5,fr,0.,al); }` });
    // the middle sheet has no room for single lugs: groove, banks and depth only
    this.mM = new THREE.ShaderMaterial({ uniforms: { uO: { value: new THREE.Vector3() }, tNoise: U.tNoise }, vertexShader: vs, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      fragmentShader: `uniform sampler2D tNoise; varying vec4 vA; varying vec2 vB,vW; void main(){ if(vA.w>5.){ float r=length(vA.xy),n=texture(tNoise,vW*.42).r-.45,q=texture(tNoise,vW*1.3).g-.5,g=atan(vA.y,vA.x); float ray=texture(tNoise,vec2(g*.9,.37+vA.z)).g-.45; float e=r*(1.+n*.55)+q*.22; float bowl=1.-smoothstep(.1,1.02,e); float rim=smoothstep(.78,1.04,e)*(1.-smoothstep(1.06,1.75+ray,e)); float h=-vA.z*bowl*(1.+q*.5)+vA.z*rim*(.55+1.1*n+q*.8); float al=clamp((1.-smoothstep(1.35+ray*1.5,2.25+ray*.6,e)),0.,1.); float bn=vB.x*clamp(1.15-e*.72-ray*.9+n*.5,0.,1.); gl_FragColor=vec4(h/.36+.5,min(1.,.35+bowl*.65+rim*.5)*al+bn,0.,al); return; } float n=texture(tNoise,vW*.42).r,n2=texture(tNoise,vW*.8).g-.5; float slip=clamp(vA.w,0.,1.),a=abs(vA.x)+n2*(.06+slip*.5); float in1=1.-smoothstep(.72,1.18,a); float side=1.+vB.x*sign(vA.x)*1.15; float bm=smoothstep(.85,1.2,a)*(1.-smoothstep(1.35,2.02,a)); float berm=vA.z*(.42+slip*.52)*max(side,0.)*(.30+1.15*n); float H=mix(berm,-vA.z*(.92+.5*slip*n2),in1); float al=max(in1,bm*.85*smoothstep(.004,.02,vA.z)); gl_FragColor=vec4(H/.36+.5,mix((.35+.35*slip)*bm,.55+.45*slip,in1),0.,al); }` });
    this.mF = new THREE.ShaderMaterial({ uniforms: { uO: { value: new THREE.Vector3() } }, vertexShader: vs, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, fragmentShader: `varying vec4 vA; varying vec2 vB,vW; void main(){ if(vA.w>5.){ float r=length(vA.xy); gl_FragColor=vec4(.8,1.,0.,(1.-smoothstep(.6,2.1,r))*.9); return; } float a=1.-smoothstep(.7,2.0,abs(vA.x)); float d=clamp(vA.z/.10,.35,1.); gl_FragColor=vec4(d,1.,0.,a*.85); }` });
    this.mesh = new THREE.Mesh(g, this.mN); this.mesh.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.mesh); this.cam = new THREE.Camera();
    this.n = 0; this.L = {}; this.tick = 0; this.w = [0, 1, 2, 3].map(() => ({ on: false })); 
  }
  // called once a frame per wheel: x,z contact, dx,dz rolling direction, side = sideways push -1..1
  wheel(i, on, x, z, dx, dz, depth, slip, side, half = .135) {
    const w = this.w[i] ??= { on: false }; if (!on) { w.on = false; return; }
    if (!w.on) { Object.assign(w, { on: true, x, z, dx, dz, s: w.s || 0, depth, slip, side }); return; }
    const mx = x - w.x, mz = z - w.z, d = Math.hypot(mx, mz); if (d < .07) return;
    // a machine that is put back on its wheels, or thrown sideways further than it could slide, starts a new track instead of dragging a line across
    if (d > 3 || d > .35 && Math.abs(mx * dz - mz * dx) > d * .8 && Math.hypot(slip, side) < .15) { w.on = false; return; }
    if (d < .16 && slip < .05 && w.px !== undefined && Math.abs(w.px * mx + w.pz * mz) < d * .03 && Math.abs(depth - w.depth) < .004) return;   // straight on: one longer piece will do
    const k = this.n % MAX, A = this.A, B = this.B; let px = -mz / d, pz = mx / d; if (px * -dz + pz * dx < 0) { px = -px; pz = -pz; }
    // a sliding tyre leaves a wider scar
    const sl = Math.abs((mx * dz - mz * dx) / d), hw = half + .15 * sl + .03 * slip, ox = w.px ?? px, oz = w.pz ?? pz, s1 = w.s + d; const K = 2.05;
    const put = (v, X, Z, nx, nz, a, s, dp, sp, sd) => { const o = (k * 4 + v); A[o * 4] = X + nx * hw * a; A[o * 4 + 1] = Z + nz * hw * a; A[o * 4 + 2] = a; A[o * 4 + 3] = s; B[o * 3] = dp; B[o * 3 + 1] = sp; B[o * 3 + 2] = sd; };
    put(0, w.x, w.z, ox, oz, -K, w.s, w.depth, w.slip, w.side); put(1, w.x, w.z, ox, oz, K, w.s, w.depth, w.slip, w.side); put(2, x, z, px, pz, -K, s1, depth, slip, side); put(3, x, z, px, pz, K, s1, depth, slip, side);
    this.box(k, Math.min(w.x, x) - .6, Math.min(w.z, z) - .6, Math.max(w.x, x) + .6, Math.max(w.z, z) + .6); this.aA.addUpdateRange(k * 16, 16); this.aB.addUpdateRange(k * 12, 12); this.aA.needsUpdate = this.aB.needsUpdate = true; this.n++;
    Object.assign(w, { x, z, s: s1 % 942, px, pz, depth, slip, side });
  }
  box(k, x0, z0, x1, z1) { const b = (k / BK | 0) * 4, q = this.bb; if (k % BK === 0) { q[b] = x0; q[b + 1] = z0; q[b + 2] = x1; q[b + 3] = z1; } else { q[b] = Math.min(q[b], x0); q[b + 1] = Math.min(q[b + 1], z0); q[b + 2] = Math.max(q[b + 2], x1); q[b + 3] = Math.max(q[b + 3], z1); } }
  // one boot print
  print(x, z, dx, dz, depth) { const k = this.n % MAX, A = this.A, B = this.B, px = dz, pz = -dx, K = 1.35, hw = .052, L = .15; for (const [v, e, a] of [[0, -1, -K], [1, -1, K], [2, 1, -K], [3, 1, K]]) { const o = k * 4 + v; A[o * 4] = x + dx * e * L + px * hw * a; A[o * 4 + 1] = z + dz * e * L + pz * hw * a; A[o * 4 + 2] = a; A[o * 4 + 3] = (e + 1) * .16; B[o * 3] = depth; B[o * 3 + 1] = .25; B[o * 3 + 2] = 0; } this.box(k, x - .3, z - .3, x + .3, z + .3); this.aA.addUpdateRange(k * 16, 16); this.aB.addUpdateRange(k * 12, 12); this.aA.needsUpdate = this.aB.needsUpdate = true; this.n++; }
  // where something went off: a bowl, a ragged rim and burnt soil. r in metres, burn 0..1
  crater(x, z, r, depth, burn = 0) { const k = this.n % MAX, A = this.A, B = this.B, K = 2.4, a = Math.random() * 6.28, c = Math.cos(a), s = Math.sin(a); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([u, v], i) => { const o = k * 4 + i; A[o * 4] = x + (u * c - v * s) * r * K; A[o * 4 + 1] = z + (u * s + v * c) * r * K; A[o * 4 + 2] = u * K; A[o * 4 + 3] = v * K; B[o * 3] = depth; B[o * 3 + 1] = 9; B[o * 3 + 2] = burn; }); const R = r * K * 1.42; this.box(k, x - R, z - R, x + R, z + R); this.aA.addUpdateRange(k * 16, 16); this.aB.addUpdateRange(k * 12, 12); this.aA.needsUpdate = this.aB.needsUpdate = true; this.n++; for (const w of this.w) if (w) w.on = false; }
  draw(rt, m, S, size, x0, z0, x1, z1, a, n, clear) {           // world rectangle, split where the texture wraps
    const r = this.r, bb = this.bb; for (let kz = Math.floor(z0 / S); kz * S < z1; kz++) for (let kx = Math.floor(x0 / S); kx * S < x1; kx++) {
      const ax = Math.max(x0, kx * S), bx = Math.min(x1, kx * S + S), az = Math.max(z0, kz * S), bz = Math.min(z1, kz * S + S); if (bx - ax < 1e-4 || bz - az < 1e-4) continue;
      const q = size / S; rt.scissor.set(Math.round((ax - kx * S) * q), Math.round((az - kz * S) * q), Math.round((bx - ax) * q), Math.round((bz - az) * q)); rt.scissorTest = true; r.setRenderTarget(rt); if (clear) r.clearColor();
      if (n <= 0) continue; m.uniforms.uO.value.set(kx, kz, 1 / S); this.mesh.material = m; const put = (s, e) => { if (e > s) { this.geo.setDrawRange(s * 6, (e - s) * 6); r.render(this.sc, this.cam); } };
      if (n <= BK) { put(a, a + n); continue; } let s0 = -1; const e1 = a + n; // long histories: only the blocks that touch this rectangle, oldest first
      for (let b = Math.floor(a / BK); b * BK < e1; b++) { const i = b * 4, hit = bb[i] < bx && bb[i + 2] > ax && bb[i + 1] < bz && bb[i + 3] > az; if (hit) { if (s0 < 0) s0 = Math.max(a, b * BK); } else if (s0 >= 0) { put(s0, b * BK); s0 = -1; } } if (s0 >= 0) put(s0, e1);
    }
  }
  update(x, z) {
    const r = this.r, old = r.getRenderTarget(), cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); const ac = r.autoClear; r.autoClear = false; this.tick++;
    const lay = (key, rt, m, S, size, step, uni, mid, every, least) => {
      const L = this.L[key] ??= { c: null, n: 0 }, cx = Math.round(x / step) * step, cz = Math.round(z / step) * step, h = S / 2, moved = !L.c || cx !== L.c[0] || cz !== L.c[1], nw = this.n - L.n; if (!moved && (nw <= 0 || nw < least && this.tick % every)) return;
      // everything on record, oldest first (the ring buffer may have come round), then a clean strip where new ground came into the sheet
      const full = (a, b, c, d) => { const tot = Math.min(this.n, MAX), k = this.n % MAX; if (this.n <= MAX) this.draw(rt, m, S, size, a, b, c, d, 0, tot, true); else { this.draw(rt, m, S, size, a, b, c, d, k, MAX - k, true); this.draw(rt, m, S, size, a, b, c, d, 0, k, false); } }; r.setClearColor(new THREE.Color().setRGB(mid, 0, 0, THREE.LinearSRGBColorSpace), 1);
      if (!L.c || Math.abs(cx - L.c[0]) >= S || Math.abs(cz - L.c[1]) >= S || nw >= MAX) full(cx - h, cz - h, cx + h, cz + h);
      else { const [ox, oz] = L.c; if (cx > ox) full(ox + h, cz - h, cx + h, cz + h); if (cx < ox) full(cx - h, cz - h, ox - h, cz + h); if (cz > oz) full(cx - h, oz + h, cx + h, cz + h); if (cz < oz) full(cx - h, cz - h, cx + h, oz - h);
        if (nw > 0) { const a = L.n % MAX, k = Math.min(nw, MAX - a); this.draw(rt, m, S, size, cx - h, cz - h, cx + h, cz + h, a, k, false); if (k < nw) this.draw(rt, m, S, size, cx - h, cz - h, cx + h, cz + h, 0, nw - k, false); } }
      L.c = [cx, cz]; L.n = this.n; uni.value.x = cx; uni.value.y = cz;
    };
    lay('n', this.near, this.mN, this.S, this.size, 2, this.uni.uTrk, .5, 1, 1); lay('m', this.mid, this.mM, this.MS, this.size, 8, this.uni.uMid, .5, 6, 40); lay('f', this.far, this.mF, this.FS, this.fsize, 32, this.uni.uFar, 0, 30, 160);
    r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = ac;
  }
}
