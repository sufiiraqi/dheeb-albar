// Clouds with an inside: every line of sight is followed through the layer they live in, and at each point one looks towards the sun to see how much cloud is in the way.
// They are drawn small, on a sheet of their own, and the sky takes them from there.
import * as THREE from './three.module.min.js';
import { U, COMMON, PC, mat } from './glsl.js';
export class Clouds {
  constructor(tV) {
    this.tV = tV; const v = () => ({ value: new THREE.Vector3() }), u = this.u = { tV, uC0: v(), uCx: v(), uCy: v(), uJ: { value: 0 }, tHi: { value: null }, uPv: { value: new THREE.Matrix4() }, uK: { value: 0 } }; this.vp = new THREE.Matrix4(); this.n = 0; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.Mesh(g, mat({ depthTest: false, depthWrite: false, uniforms: u, defines: { NS: PC ? 80 : 36, LS: PC ? 5 : 2 }, vertexShader: 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: COMMON + /* glsl */`uniform highp sampler3D tV; uniform sampler2D tHi; uniform mat4 uPv; uniform float uJ,uK; uniform vec3 uC0,uCx,uCy; varying vec2 vU;
const float HB=950.,HT=2700.;
// how much of the sky is covered over this spot: great slow fields, and the heaps inside them
float cov(vec2 p){ vec2 q=p-uCloudOff; return textureLod(tNoise,q/14300.,0.).r*.46+textureLod(tNoise,q/5200.+vec2(.37,.11),0.).g*.36+textureLod(tNoise,(q+p.yx*.3)/2300.,0.).b*.18; }
float den(vec3 p,float c,float fine){ float h=(p.y-HB)/(HT-HB); if(h<0.||h>1.) return 0.; float cv=uCld.x; float top=clamp(c*2.6+.12,0.,1.); float b=c*3.4+.10-smoothstep(top*.35,top,h)*(1.05-cv*.3)-(1.-smoothstep(0.,.09,h))*.55; if(b<=-.50) return 0.; if(fine<-.5) return 1.;
  vec3 q=p; q.xz-=uCloudOff*1.0; q.y*=2.2; float n=textureLod(tV,q/2650.,0.).r; b+=(n-.62)*1.45; if(fine>.01&&b>-.35){ float e=textureLod(tV,q/830.+n*.12,0.).g; b+=(e-.62)*.80*fine; e=textureLod(tV,q/247.,0.).r; b+=(e-.62)*.34*fine; } return clamp(b*1.7,0.,1.); }
void main(){ vec3 d=normalize(uC0+uCx*vU.x+uCy*vU.y); if(d.y<.002){ gl_FragColor=vec4(0.); return; } vec3 r=normalize(vec3(d.x,d.y+.028,d.z)); float t0=HB/r.y,t1=min(HT/r.y,t0+16000.); if(t0>46000.){ gl_FragColor=vec4(0.); return; }
  float cv=uCld.x, thr=mix(.600,.455,smoothstep(0.,.5,cv))-smoothstep(.5,1.,cv)*.34; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uJ*5.588238,vec2(.06711056,.00583715)))); float big=(t1-t0)/${PC ? '26.' : '15.'},dt=big; bool near_=false; int gap=0; vec3 L=normalize(vec3(uSunT.x,max(uSunT.y,.06),uSunT.z)); if(uNight>.5) L=uSun; float s=dot(d,L); float hg=mix(.62,1.,.5+.5*s)+.80*pow(max(s,0.),7.)+1.5*pow(max(s,0.),60.);
  vec3 o=vec3(0.); float T=1.,tm=0.,wm=0.; float fine=1.-smoothstep(9000.,30000.,t0); float t=t0+big*j*.98; vec3 lit=uLit+uGlow*.62*pow(max(s,0.),3.),drk=uDrk*(1.-.30*uRain);
  for(int i=0;i<NS;i++){ if(t>t1) break; vec3 p=r*t; p.xz+=uCam.xz; float c=cov(p.xz)-thr;
    if(!near_){ if(c<-.17||den(p,c,-1.)<.5){ t+=big; continue; } near_=true; gap=0; dt=big*.19; t-=big*.81; continue; } // there could be something here: a little way back, and now with small steps
    float k=c<-.17?0.:den(p,c,fine); if(k<.01){ if(++gap>6) { near_=false; t+=big*.5; } else t+=dt; continue; } gap=0; t+=dt;
    float a=0.,st=95.; vec3 q=p; for(int e=0;e<LS;e++){ q+=L*st; a+=den(q,c+(cov(q.xz)-thr-c)*step(2.,float(e)),e<2?fine*.5:0.)*st; st*=1.75; } 
    float ex=k*.0088, tr=exp(-a*.0056), po=1.-exp(-ex*280.); float h=clamp((p.y-HB)/(HT-HB),0.,1.); float li=max(tr,.22*exp(-a*.0014))*mix(.55,1.,po); vec3 amb=mix(drk*.92,drk*.45+uZen*.55+uHor*.35,smoothstep(.0,.55,h)); vec3 cc=lit*li*hg*.98+amb*(.62+.38*(1.-k))+vec3(.55,.6,.8)*uFlash*.6; 
    float al=1.-exp(-ex*dt); o+=cc*al*T; tm+=t*al*T; wm+=al*T; T*=1.-al; if(T<.012) break; }
  float a=1.-T; if(a>.002){ tm/=max(wm,1e-4); float hz=1.-exp(-tm*mix(.000030,.000075,cv)); vec3 bg=mix(uHor,uZen,1.-exp(-max(d.y,0.)*4.2)); o=mix(o,bg*a,hz); float ed=1.-smoothstep(26000.,46000.,t0); o*=ed; a*=ed; }
  vec4 now=vec4(min(o,vec3(6.)),a);
  // what was seen there a moment ago smooths out the grain of the steps
  if(uK>0.){ vec4 q=uPv*vec4(d,0.); vec2 e=q.xy/q.w*.5+.5; vec2 b=abs(e-.5); if(q.w>0.&&max(b.x,b.y)<.498) now=mix(now,textureLod(tHi,e,0.),uK); }
  gl_FragColor=now; }` })); m.frustumCulled = false; this.scene.add(m); this.m = m; this.t = null;
  }
  size(w, h, k = .28) { this.t?.dispose(); this.o?.dispose(); const mk = () => new THREE.WebGLRenderTarget(Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k)), { type: THREE.HalfFloatType, depthBuffer: false }); this.t = mk(); this.o = mk(); this.n = 0; U.tCl.value = this.t.texture; U.uClR.value.set(1 / w, 1 / h); }
  draw(gl, cam) {
    const e = cam.projectionMatrix.elements, x = 1 / e[0], y = 1 / e[5], M = cam.matrixWorld, u = this.u, a = this.va ??= new THREE.Vector3(), at = (i, j, o) => { const X = (i + e[8]) * x, Y = (j + e[9]) * y; return o.set(X, Y, -1).transformDirection(M).multiplyScalar(Math.hypot(X, Y, 1)); }; at(-1, -1, u.uC0.value); at(1, -1, a); u.uCx.value.copy(a).sub(u.uC0.value); at(-1, 1, a); u.uCy.value.copy(a).sub(u.uC0.value); if (!this.tV.value) return; const o = this.o; this.o = this.t; this.t = o; const c = U.uCld.value.x, z = U.uCam.value; if (Math.abs(c - (this.c0 ?? c)) > .02 || this.px !== undefined && Math.hypot(z.x - this.px, z.z - this.pz) > 60 || Math.abs(U.uSunT.value.y - (this.sy ?? U.uSunT.value.y)) > .01) this.n = 0; this.c0 = c; this.px = z.x; this.pz = z.z; this.sy = U.uSunT.value.y;
    u.uPv.value.copy(this.vp); const V = this.va2 ??= new THREE.Matrix4(); V.copy(cam.matrixWorldInverse).setPosition(0, 0, 0); this.vp.multiplyMatrices(cam.projectionMatrix, V); u.tHi.value = this.o.texture; u.uK.value = Math.min(.94, this.n / (this.n + 1)); u.uJ.value = this.f = ((this.f || 0) + 1) % 64; this.n++; U.tCl.value = null; gl.setRenderTarget(this.t); gl.render(this.scene, this.cam); U.tCl.value = this.t.texture;
  }
}
