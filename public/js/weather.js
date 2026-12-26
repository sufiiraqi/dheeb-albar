// Clock and weather. One set of numbers per sun height, blended, then bent by cloud, rain and storm.
import * as THREE from './three.module.min.js';
import { U, COMMON, HEIGHT, mat } from './glsl.js';
const cl = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// sun height in degrees: sun, zenith, horizon, glow, lit cloud, dark cloud, sky light up, sky light level, haze, haze toward the sun, exposure
const K = [
  [-16, [0, 0, 0], [.004, .007, .017], [.010, .013, .024], [0, 0, 0], [.020, .025, .038], [.005, .007, .012], [.016, .022, .038], [.012, .015, .024], [.009, .012, .020], [.009, .012, .020], 1.75],
  [-8, [0, 0, 0], [.014, .022, .056], [.050, .046, .070], [.13, .05, .025], [.070, .052, .068], [.018, .019, .032], [.030, .034, .054], [.028, .028, .040], [.034, .033, .048], [.095, .055, .045], 1.6],
  [-2, [.02, .008, .004], [.055, .080, .160], [.250, .165, .135], [.72, .30, .10], [.42, .205, .145], [.050, .046, .064], [.078, .078, .102], [.080, .062, .066], [.110, .090, .098], [.38, .20, .115], 1.45],
  [3, [1.10, .47, .185], [.105, .150, .255], [.420, .290, .215], [1.0, .48, .17], [.56, .335, .225], [.062, .060, .078], [.120, .116, .140], [.118, .090, .080], [.180, .142, .130], [.54, .32, .175], 1.36],
  [10, [1.72, .97, .49], [.140, .195, .315], [.450, .355, .285], [.95, .56, .27], [.54, .400, .310], [.065, .069, .088], [.150, .142, .160], [.138, .110, .100], [.215, .186, .176], [.53, .36, .23], 1.32],
  [16, [1.89, 1.15, .63], [.140, .210, .355], [.450, .385, .330], [.90, .56, .29], [.53, .410, .330], [.066, .071, .090], [.158, .148, .163], [.142, .114, .102], [.225, .196, .186], [.52, .36, .235], 1.32],
  [30, [2.15, 1.58, 1.06], [.110, .215, .430], [.450, .455, .470], [.62, .48, .32], [.86, .78, .69], [.150, .160, .185], [.205, .215, .255], [.200, .190, .185], [.320, .330, .345], [.48, .43, .37], 1.06],
  [50, [2.30, 1.90, 1.44], [.085, .205, .475], [.420, .490, .590], [.42, .38, .32], [1.10, 1.06, 1.0], [.270, .290, .330], [.245, .270, .335], [.235, .238, .250], [.370, .415, .480], [.45, .465, .485], .88],
  [90, [2.38, 2.03, 1.60], [.072, .190, .480], [.410, .500, .620], [.36, .34, .30], [1.18, 1.15, 1.10], [.300, .320, .360], [.255, .290, .365], [.245, .252, .270], [.375, .430, .505], [.42, .455, .50], .84]];
//            cover thick  shadow start  haze  wind rain dark storm
export const KINDS = {
  clear:   { n: 'صافي', c: .10, t: .55, z: 1, w: .0, f: .72, wind: 2.7, rain: 0, dark: 0, storm: 0 },
  partly:  { n: 'غيوم خفيفة', c: .36, t: .80, z: .55, w: .30, f: .85, wind: 3.3, rain: 0, dark: 0, storm: 0 },
  cloudy:  { n: 'غيوم', c: .55, t: 1, z: .42, w: .30, f: 1, wind: 3.7, rain: 0, dark: .06, storm: 0 },
  windy:   { n: 'هوى وتراب', c: .52, t: 1, z: .46, w: .30, f: 1.12, wind: 5.6, rain: 0, dark: .03, storm: .10 },
  overcast:{ n: 'غائم', c: .86, t: 1, z: .30, w: .62, f: 1.5, wind: 3.1, rain: 0, dark: .62, storm: 0 },
  rain:    { n: 'مطر', c: 1, t: 1, z: .22, w: .8, f: 3.4, wind: 4.4, rain: 1, dark: .86, storm: 0 },
  dust:    { n: 'عجاج', c: .45, t: .9, z: .5, w: .3, f: 1.1, wind: 8.5, rain: 0, dark: .15, storm: 1 }
};
const NEXT = { clear: ['partly', 'windy', 'cloudy'], partly: ['clear', 'cloudy', 'windy', 'overcast'], windy: ['cloudy', 'partly', 'clear'], cloudy: ['windy', 'overcast', 'partly', 'overcast'], overcast: ['rain', 'cloudy', 'rain'], rain: ['overcast', 'cloudy'], dust: ['windy', 'partly'] };
const LAT = 33 * Math.PI / 180;                                  // a Mesopotamian winter-spring sky

export class Weather {
  constructor(renderer, world) {
    this.r = renderer; this.w = world; this.hour = 16.62; this.run = true; this.auto = true; this.kind = 'windy'; this.left = 220; this.s = { ...KINDS.windy }; delete this.s.n; this.wet = 0; this.flash = 0; this.fl = 9; this.thunder = 0; this.exp = 1.32; this.lamps = 0; this.speed = 1 / 150; this.elev = 16; this.row = 0; this.turn = 0;
    // terrain shadow for whatever direction the light comes from, refreshed a strip at a time
    this.rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); U.tSV.value = this.rt.texture;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tH: { value: world.tH }, uSun: U.uSun }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tH; uniform vec3 uSun;
void main(){ vec2 p=floor(gl_FragCoord.xy); float h0=texelFetch(tH,ivec2(p),0).x+.15; float l=length(uSun.xz); vec2 d=uSun.xz/max(l,1e-3); float te=uSun.y/max(l,1e-3),m=-9.,s=1.; for(int i=0;i<52;i++){ vec2 q=p+d*s; vec2 b=floor(q),f=q-b; vec4 h=texelFetch(tH,ivec2(b)&1023,0); float y=mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); m=max(m,(y-h0)/(s*4.)); s=s<6.?s+1.:s*1.075; if(h0+s*4.*te>172.) break; } gl_FragColor=vec4(smoothstep(-.028,.028,te-m)); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(mesh); this.cam = new THREE.Camera(); this.rain = this.makeRain(world); this.rain.visible = false;
  }
  makeRain(world) {
    const quad = new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3), root = new THREE.Group(), blend = { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    const make = (n, vs, fs, extra) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad); g.setIndex([0, 1, 2, 1, 3, 2]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const o = new THREE.Mesh(g, mat({ ...blend, ...extra, vertexShader: vs, fragmentShader: fs })); o.frustumCulled = false; o.renderOrder = 61; o.userData.n = n; root.add(o); return o; };
    // falling streaks around the camera
    this.streaks = make(2000, COMMON + `uniform float uPx; attribute vec4 iP; varying float vA; varying vec3 vW; varying float vX,vY; void main(){ vY=position.y; vec3 bx=vec3(22.,11.,22.); float sp=8.4+iP.w*2.; vec3 v=vec3(uWindV.x*.9,-sp,uWindV.y*.9); vec3 b=iP.xyz*bx+vec3(uWindOff.x*.9,-sp*uTime,uWindOff.y*.9); vec3 c=uCam+vec3(0.,1.5,0.); vec3 w=c+mod(b-c+bx*.5,bx)-bx*.5; vec3 d=normalize(v); vec4 e=viewMatrix*vec4(w,1.); vec3 dv=mat3(viewMatrix)*d; vec2 sd=normalize(vec2(-dv.y,dv.x)+1e-4); float z=-e.z; e.xyz+=dv*position.y*(.20+.16*iP.w); float wn=.0010+z*.00046,wm=max(wn,z*uPx*1.15); e.xy+=sd*position.x*wm; vW=w; vX=position.x; vA=wn/wm*uRain*smoothstep(1.1,3.2,z)*(1.-smoothstep(8.,11.5,z))*step(iP.w,uRain); gl_Position=projectionMatrix*e; if(vA<.01) gl_Position=vec4(9.); }`,
      COMMON + `varying float vA; varying vec3 vW; varying float vX,vY; void main(){ vec3 V=normalize(vW-uCam); vec3 c=mix(uAmU,uLit,.35)*1.9+airColor(V)*.6+beam(vW)*.55+uGlow*pow(max(dot(V,uSunT),0.),6.)*.3; gl_FragColor=vec4(c,vA*(1.-vX*vX)*sin(vY*3.1416)*.62); }`);
    // drops bursting on the ground
    this.splash = make(420, COMMON + HEIGHT + `attribute vec4 iP; varying vec2 vU; varying float vA; varying vec3 vW; void main(){ float t=uTime*(2.6+iP.w)+iP.x*19.; float k=floor(t),f=t-k; vec2 h=fract(sin(vec2(k*12.9+iP.x*311.,k*78.2+iP.y*173.))*43758.5); vec2 c=uCam.xz+(h-.5)*24.; float y=macroH(c)+(textureLod(tD,c/64.,0.).r-.5)*.36*detAmp(textureLod(tMask,wuv(c),0.)); vec3 w=vec3(c.x,y+.01,c.y); vec4 e=viewMatrix*vec4(w,1.); float s=(.010+.040*f)*(.6+iP.z); e.xy+=vec2(position.x*s,position.y*s*1.5*(1.-f*.4)); vU=vec2(position.x,position.y); vW=w; vA=uRain*(1.-f)*step(iP.w,uRain)*(1.-smoothstep(7.,12.,-e.z)); gl_Position=projectionMatrix*e; if(vA<.01) gl_Position=vec4(9.); }`,
      COMMON + `varying vec2 vU; varying float vA; varying vec3 vW; void main(){ float r=length(vec2(vU.x,(vU.y-.18)*3.4)); float a=smoothstep(.34,.0,abs(r-.72))*.8+smoothstep(.16,.0,abs(vU.x))*smoothstep(.9,.0,vU.y)*.7; gl_FragColor=vec4(uAmU*2.1+uLit*.25+beam(vW)*.6,a*vA*.30); }`, { uniforms: { tH: { value: world.tH }, tD: { value: world.tD } } });
    return root;
  }
  set(kind, auto) { this.auto = !!auto; if (kind && KINDS[kind]) this.kind = kind; this.left = 150 + Math.random() * 130; }
  // sun direction for an hour of the day (+z is north-ish, the sun crosses the southern sky)
  sun(h, o) { const a = (h - 12) / 12 * Math.PI, dec = -.04, sy = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(a), sx = Math.cos(dec) * Math.sin(a), sz = Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(a); const r = .42, x = -sx, z = -sz; return o.set(x * Math.cos(r) + z * Math.sin(r), sy, -x * Math.sin(r) + z * Math.cos(r)).normalize(); }
  update(dt, wind, snap) {
    if (this.run) this.hour = (this.hour + dt / (this.elev < -7 ? 46 : this.elev < 24 ? 205 : 150)) % 24; // evenings linger, nights pass sooner
    const S = this.s;
    if (this.auto && (this.left -= dt) < 0) { const n = NEXT[this.kind]; this.kind = n[Math.random() * n.length | 0]; this.left = this.kind === 'rain' ? 100 + Math.random() * 90 : 150 + Math.random() * 170; }
    const T = KINDS[this.kind]; for (const k in S) { const rate = snap ? 1 : Math.min(1, dt / (k === 'rain' ? 9 : k === 'storm' ? 7 : this.auto ? 26 : 7)); S[k] += (T[k] - S[k]) * rate; if (k === 'rain' && T.rain && S.c < .85) S.rain *= .985; }
    // the ground soaks quickly and dries slowly, faster under a high sun
    const e0 = this.elev; this.wet = snap ? T.rain : cl(this.wet + (S.rain > .25 ? dt * S.rain / 32 : -dt / (190 - 110 * ss(5, 45, e0) * (1 - S.dark))), 0, 1);
    const sun = this.sun(this.hour, U.uSunT.value), e = this.elev = Math.asin(sun.y) * 57.2958; let i = 0; while (i < K.length - 2 && e > K[i + 1][0]) i++; const A = K[i], B = K[i + 1], t = cl((e - A[0]) / (B[0] - A[0]), 0, 1), get = (u, k, m = 1) => u.value.set(mix(A[k][0], B[k][0], t) * m, mix(A[k][1], B[k][1], t) * m, mix(A[k][2], B[k][2], t) * m);
    const night = 1 - ss(-12, -4, e), D = S.dark, grey = (v, k) => { const l = v.x * .3 + v.y * .5 + v.z * .2; v.x += (l * 1.0 - v.x) * k; v.y += (l * 1.01 - v.y) * k; v.z += (l * 1.06 - v.z) * k; return v; };
    get(U.uSunC, 1); get(U.uZen, 2); get(U.uHor, 3); get(U.uGlow, 4); get(U.uLit, 5); get(U.uDrk, 6); get(U.uAmU, 7); get(U.uAmH, 8); get(U.uFogC, 9); get(U.uFogS, 10);
    // after dusk the moon takes over as the light that casts shadows
    if (e < -5) { U.uSun.value.set(.52, .62, -.38).normalize(); const k = ss(-6, -12, e) * (1 - D * .8) * (e < -5 ? 1 : 0); U.uSunC.value.set(.060, .078, .118).multiplyScalar(k); } else { U.uSun.value.copy(sun); if (sun.y < .035) { U.uSun.value.y = .035; U.uSun.value.normalize(); } U.uSunC.value.multiplyScalar(ss(-3.2, .6, e)); }
    U.uSunC.value.multiplyScalar(1 - .95 * ss(.1, .85, D)); const day = ss(-4, 40, e);
    for (const n of ['uZen', 'uHor', 'uFogC', 'uFogS', 'uAmU', 'uAmH', 'uLit']) grey(U[n].value, D * .85); U.uGlow.value.multiplyScalar(1 - .88 * D); U.uLit.value.multiplyScalar(1 - .45 * D * day); U.uDrk.value.multiplyScalar(1 - .22 * D * (1 - day)); U.uZen.value.multiplyScalar(1 - .25 * D); U.uHor.value.multiplyScalar(1 - .22 * D); U.uFogC.value.multiplyScalar(1 - .16 * D * (1 - day * .3)); U.uFogS.value.lerp(U.uFogC.value, D * .9); U.uAmU.value.multiplyScalar(1 + .10 * D * day);
    // light thrown back up by the ground
    const sc = U.uSunC.value, up = U.uAmU.value, b = Math.max(0, U.uSun.value.y) * .2 * S.z, wk = 1 - .4 * this.wet; U.uAmD.value.set(.5 * (sc.x * b + up.x * .52), .36 * (sc.y * b + up.y * .52), .25 * (sc.z * b + up.z * .6)).multiplyScalar(wk); U.uAmS.value.copy(U.uGlow.value).multiplyScalar(.066 * (1 - ss(20, 50, e)));
    U.uCld.value.set(S.c, S.t, mix(S.z, 1, D * .5), S.w); U.uFogD.value = S.f * (1 + night * .2); U.uNight.value = night * (1 - S.c * .55) * (1 - D * .9); U.uWet.value = this.wet; U.uRain.value = S.rain; U.uStorm.value = S.storm; this.exp = mix(A[11], B[11], t) * (1.12 - .15 * Math.min(1, Math.max(0, (this.elev - 20) / 25))) * (1 + D * .10) * (1 + night * S.c * .5);
    this.rain.visible = S.rain > .02 || !!this.warm; this.lamps += ((e < 3.5 || D > .7 || S.storm > .5 ? 1 : 0) - this.lamps) * Math.min(1, dt * 3 + (snap ? 1 : 0)); this.dim = 1 - ss(-6, 14, e) * (1 - D * .5);
    // far-off lightning, thunder a few seconds later
    this.flash *= Math.exp(-dt * 9); if (S.rain > .7 && (this.fl -= dt) < 0) { if (this.fl > -.02 || Math.random() < .3) this.flash = .5 + Math.random() * .7; if (this.fl < -.18) { this.fl = 14 + Math.random() * 26; this.thunder = 1.2 + Math.random() * 2.6; } } U.uFlash.value = this.flash * .8;
    wind.base = S.wind;
  }
  shadowStep(full) { const r = this.r, o = r.getRenderTarget(), n = full ? 1024 : 16; this.rt.scissor.set(0, full ? 0 : this.row, 1024, n); this.rt.scissorTest = true; r.setRenderTarget(this.rt); r.render(this.sc, this.cam); r.setRenderTarget(o); this.row = this.row + n >= 1024 ? 0 : this.row + n; }
}
