// Shared shader code: light, shadow, dust shadow, air.
import * as THREE from './three.module.min.js';

// a computer with a mouse can carry far more than a phone: finer shadows, more ground, more of everything
export const PC = (() => { try { const s = location.search; if (/[?&]pc=1/.test(s)) return true; if (/[?&]pc=0/.test(s)) return false; return matchMedia('(hover: hover) and (pointer: fine)').matches && !/iPhone|iPad|Android/.test(navigator.userAgent); } catch { return false; } })();
export const U = {               // uniforms shared by every material
  uSun: { value: new THREE.Vector3(-.85, .27, .45).normalize() },
  uSunC: { value: new THREE.Vector3(1.26, .765, .42).multiplyScalar(1.5) },
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
  tNoise: { value: null }, tEnv: { value: null }, tMask: { value: null }, tNrm: { value: null },
  tShadow: { value: null }, tShD: { value: null }, uShM: { value: new THREE.Matrix4() }, uShF: { value: new THREE.Matrix4() }, uShK: { value: new THREE.Vector4(1, 1, .001, 1) },
  tDom: { value: null }, uDomM: { value: new THREE.Matrix4() },
  uWindOff: { value: new THREE.Vector2() }, uWindV: { value: new THREE.Vector2(1, 0) }, uCloudOff: { value: new THREE.Vector2() },
  uZoom: { value: 1 }, uPx: { value: .001 }, uShW: { value: 0 }, uMz: { value: new THREE.Vector4() }, uBay: { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, uBayY: { value: 0 }, uGust: { value: 0 }, uSalt: { value: 0 }, uSal: { value: new THREE.Vector4() }, uSalD: { value: new THREE.Vector3(0, 1, 0) }, uStorm: { value: 0 }, uTruck: { value: new THREE.Vector4(0, 0, 0, 0) }, uTruckF: { value: new THREE.Vector2(0, 1) },
  uFoc: { value: new THREE.Vector4() },   // whoever is being played: the machine or the man on foot (w: 1 on foot)
  // time of day and weather, all driven from weather.js
  tCl: { value: null }, uClR: { value: new THREE.Vector2(1, 1) }, uGr: { value: 1 }, uGd: { value: PC ? 86 : 46 }, tSV: { value: null }, uSunT: { value: new THREE.Vector3(-.85, .27, .45).normalize() }, uAmU: { value: new THREE.Vector3(.158, .148, .163) }, uAmH: { value: new THREE.Vector3(.142, .114, .102) }, uAmD: { value: new THREE.Vector3(.09, .06, .041) }, uAmS: { value: new THREE.Vector3(.06, .038, .021) },
  uFogC: { value: new THREE.Vector3(.225, .196, .186) }, uFogS: { value: new THREE.Vector3(.52, .36, .235) }, uFogD: { value: 1 }, uZen: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() }, uLit: { value: new THREE.Vector3() }, uDrk: { value: new THREE.Vector3() },
  uCrat: { value: Array.from({ length: 8 }, () => new THREE.Vector4(1e6, 1e6, 1, 0)) }, uCrN: { value: 0 },
  uCld: { value: new THREE.Vector4(.3, 1, .42, .3) }, uNight: { value: 0 }, uBlA: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 1)) }, uBlB: { value: [0, 1, 2].map(() => new THREE.Vector4(1, 0, 0, 0)) }, uSoil: { value: new THREE.Vector3(.58, .43, .29) }, uWet: { value: 0 }, uRain: { value: 0 }, uFlash: { value: 0 },
  uHL: { value: new THREE.Vector4(0, 0, 0, 0) }, uHLd: { value: new THREE.Vector3(0, 0, 1) }, uHLu: { value: new THREE.Vector3(0, 1, 0) }, uTL: { value: new THREE.Vector4(0, 0, 0, 0) }
};

export const COMMON = (PC ? '\n#define PCX\n' : '') + /* glsl */`
#define PI 3.14159265
uniform float uZoom; uniform vec3 uSun,uSunT,uSunC,uCam,uAmU,uAmH,uAmD,uAmS,uFogC,uFogS,uZen,uHor,uGlow,uLit,uDrk,uHLd,uHLu; uniform float uTime,uGust,uStorm,uFogD,uNight,uWet,uRain,uFlash;
uniform vec4 uCld,uHL,uTL,uMz,uBay; uniform float uBayY; // uCld: cover, thickness, darkest cloud shadow, where cloud shadow begins
uniform sampler2D tNoise,tEnv,tMask,tNrm,tDom,tSV,tShD; uniform sampler2DShadow tShadow;
uniform mat4 uShM,uShF,uDomM; uniform vec4 uShK; uniform vec2 uWindOff,uWindV,uCloudOff; uniform vec4 uTruck,uFoc; uniform vec2 uTruckF;
uniform vec4 uBlA[3],uBlB[3];
const float WS=4096.;
vec2 wuv(vec2 p){return p/WS+.5+.5/1024.;}
float sq(float x){return x*x;}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// even screen-space noise: shadow edges melt instead of sparkling
#define ign() fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))
float cloudShade(vec2 p){float n=textureLod(tNoise,(p-uCloudOff)/2300.,2.).r;return mix(uCld.z,1.,smoothstep(uCld.w,uCld.w+.15,n));}
vec3 ambient(vec3 N){
  vec3 a=N.y>0.?mix(uAmH,uAmU,N.y):mix(uAmH,uAmD,min(-N.y*1.6,1.));
  return a+uAmS*max(dot(N,normalize(vec3(uSunT.x,.12,uSunT.z))),0.)+vec3(.5,.55,.7)*uFlash*max(N.y,.2);
}
vec3 envL(vec3 d,float lod){return textureLod(tEnv,vec2(atan(d.z,d.x)/(2.*PI)+.5,acos(clamp(d.y,-1.,1.))/PI),lod).rgb;}
// the truck's lamps: a low beam with a cut-off ahead, a red glow behind
vec3 beam(vec3 wp){ if(uHL.w<.01) return vec3(0.); vec3 v=wp-uHL.xyz; float d=length(v); v/=d+1e-3; float c=dot(v,uHLd); if(c<.55) return vec3(0.); float el=dot(v,uHLu); float side=length(v-uHLd*c-uHLu*el); float cone=smoothstep(.62,.10,side)*.55+smoothstep(.22,.0,side)*.9; float cut=smoothstep(.075,-.015,el)*smoothstep(-.62,-.10,el); return vec3(1.,.93,.80)*uHL.w*cone*cut*13./(6.+d*d*.055+d*.6)*exp(-d*.012); }
// how much daylight reaches a spot inside the nearest garage: plenty at the door, little at the back
float bay(vec3 wp){ vec2 q=wp.xz-uBay.xy; float a=dot(q,uBay.zw),b=abs(q.x*uBay.w-q.y*uBay.z); return b<3.5&&a>-.8&&a<8.6&&wp.y<uBayY?mix(1.,.15,smoothstep(-.8,4.6,a)):1.; }
float bayR(float k,vec3 r){ return mix(k,1.,smoothstep(.35,.92,-dot(r.xz,uBay.zw))*.8); }
vec3 lampA(vec3 wp,vec3 N);
vec3 lamp(vec3 wp,vec3 N){ vec3 c=lampA(wp,N); if(uMz.w>.01){ vec3 m=uMz.xyz-wp; float q=dot(m,m); c+=vec3(1.,.62,.28)*uMz.w*(max(dot(N,m)/sqrt(q+1e-4),0.)+.15)/(1.+q*1.4); } return c; }
vec3 lampA(vec3 wp,vec3 N){ if(uHL.w<.01) return vec3(0.); vec3 l=normalize(uHL.xyz-wp); vec3 t=wp-uTL.xyz; float q=dot(t,t); return beam(wp)*(max(dot(N,l),0.)*1.5+.22)*1.5+vec3(.85,.035,.018)*uTL.w*smoothstep(.9,-.9,dot(t,uHLd))/(1.2+q*1.6)*.30; }
// soft shadow: one map holds two sheets, a fine one close by (upper half) and a wide one for everything out to about 70 m (lower half)
float zOf(vec2 a){return (textureLod(tShD,a,0.).r+3.5)*.125;}
float shFar(vec3 wp,vec3 N,float rnd){
  vec3 s=(uShF*vec4(wp+N*.05,1.)).xyz; vec2 e=abs(s.xy-.5); float ed=max(e.x,e.y); if(ed>.496||s.z>1.) return 1.;
  float a=rnd*6.283,sum=0.; vec2 c=vec2(s.x,s.y*.5),k=vec2(1.,uShK.w)*(1.7/2048.); s.y=clamp(s.y,.004,.996);
  for(int i=0;i<4;i++){float b=a+float(i)*2.39996;sum+=texture(tShadow,vec3(clamp(c+vec2(cos(b),sin(b))*sqrt((float(i)+.4)*.25)*k,vec2(.001),vec2(.999,.4995)),s.z-uShK.z));}
  return mix(sum*.25,1.,smoothstep(.44,.495,ed));
}
float sunShadow(vec3 wp,vec3 N,float rnd,float spread){
  vec3 s=(uShM*vec4(wp+N*.022,1.)).xyz; vec2 e=abs(s.xy-.5); float ed=max(e.x,e.y); if(ed>.494||s.z>1.) return shFar(wp,N,rnd);
  float r=spread,a=rnd*6.283,sum=0.,edge=1.; vec2 c=vec2(s.x,s.y*.5+.5),k=vec2(1.,uShK.y)/2048.;
#if SHTAPS>4
  // the further the thing that casts it, the softer the edge
  { float z=s.z-.0011,g=0.,n=0.; for(int i=0;i<6;i++){float b=a*1.7+float(i)*2.39996;float q=zOf(c+vec2(cos(b),sin(b))*(1.2+1.55*float(i))*k);if(q<z){g+=z-q;n+=1.;}} if(n>0.) r=clamp(g/n*uShK.x,SHMIN,8.); if(n<.5){edge=0.;sum=float(SHTAPS);} else if(n>5.5){edge=0.;} } // open ground and deep shade need no further looking

#endif
  if(edge>.5) for(int i=0;i<SHTAPS;i++){float t=(float(i)+.5)/float(SHTAPS);float b=a+float(i)*2.39996;sum+=texture(tShadow,vec3(clamp(c+vec2(cos(b),sin(b))*sqrt(t)*r*k,vec2(.001,.5005),vec2(.999)),s.z-.0006));}
  sum/=float(SHTAPS); float m=smoothstep(.43,.49,ed); return m>0.?mix(sum,shFar(wp,N,rnd),m):sum;
}
// the shade of a great cloud standing over the land: each one a rounded body between the sun and this point, ragged at the rim
float blShade(vec3 wp){ float s=1.; for(int i=0;i<3;i++){ vec4 b=uBlB[i]; if(b.w<.01) break; vec4 a=uBlA[i]; vec3 m=a.xyz-wp,d=uSun; m.y/=b.x; d.y/=b.x; float dd=dot(d,d),l=dot(m,d)/dd; if(l<=0.) continue; vec3 c=m-d*l; float q=dot(c,c)/(a.w*a.w); if(q>1.9) continue; vec2 g=(wp.xz-uSun.xz*(wp.y/max(uSun.y,.08)))/a.w; float n=textureLod(tNoise,g*.085+b.yz,0.).r*.65+textureLod(tNoise,g*.24+b.zy,0.).g*.35; s*=1.-b.w*smoothstep(1.25,.30,q+(n-.5)*1.5)*smoothstep(0.,.9,l*sqrt(dd)/a.w); } return s; }
// how much light gets through the dust cloud to this point
float dustLight1(vec3 wp){
  vec3 s=(uDomM*vec4(wp,1.)).xyz; vec2 e=abs(s.xy-.5); if(max(e.x,e.y)>.49) return 1.;
  vec4 m=textureLod(tDom,s.xy,0.); if(m.x<.004) return 1.;
  float mu=m.y/m.x, sg=sqrt(max(m.z/m.x-mu*mu,0.)+.0025);
  float f=1./(1.+exp(-1.7*(s.z-mu)/sg));
  float tau=m.x*f; float edge=smoothstep(.49,.44,max(e.x,e.y));
  return mix(1.,.86*exp(-tau)+.14*exp(-tau*.2),edge);
}
float dustLight(vec3 wp){ return uBlB[0].w<.01?dustLight1(wp):dustLight1(wp)*blShade(wp); }
vec3 airColor(vec3 d){
  float s=max(dot(normalize(vec3(d.x,0.,d.z)+1e-4),normalize(vec3(uSunT.x,0.,uSunT.z))),0.);
  vec3 c=mix(uFogC,uFogS,s*s*s*.85); float l=dot(uFogC,vec3(.33))*5.;
  return mix(c,mix(vec3(.300,.212,.142),vec3(.42,.29,.18),s*s*.8)*l,uStorm*.85)+vec3(.12,.13,.17)*uFlash;
}
vec3 air(vec3 c,vec3 wp){
  c=min(c,vec3(5.)); vec3 v=wp-uCam; float d=length(v); v/=d;
  float hb=exp(-max(wp.y,0.)*.006); float f=1.-exp(-d*uFogD*(.00031*mix(.55,1.35,hb)+.0034*uStorm*exp(-max(wp.y-uFoc.y,0.)*.012))); f=min(f,mix(.93,.985,max(uStorm,uRain)));
  // a little dust hanging near the ground when the breeze picks up
  f=1.-(1.-f)*(1.-(1.-exp(-d*.0008*uGust))*exp(-max(wp.y-uFoc.y,0.)*.11)*.4);
  return mix(c,airColor(v),f);
}
float ggx(vec3 N,vec3 V,vec3 L,float r){vec3 H=normalize(V+L);float a=r*r,a2=a*a,nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),1e-3);
  float d=nh*nh*(a2-1.)+1.;float D=a2/(PI*d*d);float k=(r+1.)*(r+1.)*.125;return D*nl/(4.*mix(nl,1.,k)*mix(nv,1.,k))*PI;}
float sunBase(vec2 p){return texture(tSV,wuv(p)).r*cloudShade(p)*(1.-.38*uStorm);}
// what a wet surface mirrors, cheap enough for the ground
vec3 skyLite(vec3 r){float y=max(r.y,0.); float s=max(dot(r,uSunT),0.); vec3 c=mix(uHor,uZen,1.-exp(-y*3.5)); vec2 p=r.xz/(y+.12); float n=textureLod(tNoise,p*.05-uCloudOff*.00042,1.).r; c=mix(c,mix(uLit*.75,uDrk*1.6,smoothstep(.3,.6,n)),smoothstep(.45-uCld.x*.45,.62-uCld.x*.45,n)); return c+uGlow*pow(s,12.)*.6*(1.-uCld.x*.7);}
`;

// great holes blown in the ground: where, how wide, how deep
export const CRATER = /* glsl */`uniform vec4 uCrat[8]; uniform float uCrN;
float crR(vec2 d,vec4 c){ float a=atan(d.y,d.x); return length(d)/(c.z*(1.+.055*sin(3.*a+c.x)+.045*sin(5.*a+c.y)+.025*sin(11.*a+c.x*3.))); }
float crH(float r){ float h=r<1.?-(1.-r*r)*(1.-.30*r*r):0.; float q=(r-1.06)/.24; return h+.19*exp(-q*q)+(r>1.?.07*exp(-(r-1.)*2.4):.07*r*r); }
float crat(vec2 w){ float h=0.; for(int i=0;i<8;i++){ if(float(i)>=uCrN) break; vec4 c=uCrat[i]; vec2 d=w-c.xy; if(dot(d,d)>c.z*c.z*7.) continue; h+=crH(crR(d,c))*c.w; } return h; }
`;
export const HEIGHT = CRATER + /* glsl */`
uniform sampler2D tH,tD;
vec4 bw(float f){float g=1.-f;return vec4(g*g*g,3.*f*f*f-6.*f*f+4.,3.*g*g*g-6.*g*g+4.,f*f*f)/6.;}
vec4 hq(ivec2 p){return texelFetch(tH,p&1023,0);}
float macroH(vec2 w){ // cubic B-spline over the baked height field, 4 fetches
  vec2 p=w*.25+512.; vec2 i=floor(p),f=p-i; ivec2 b=ivec2(i); vec4 wx=bw(f.x),wy=bw(f.y);
  vec4 a=hq(b+ivec2(-1,-1)),c=hq(b+ivec2(1,-1)),d=hq(b+ivec2(-1,1)),e=hq(b+ivec2(1,1));
  float r0=wx.x*a.x+wx.y*a.y+wx.z*c.x+wx.w*c.y, r1=wx.x*a.z+wx.y*a.w+wx.z*c.z+wx.w*c.w;
  float r2=wx.x*d.x+wx.y*d.y+wx.z*e.x+wx.w*e.y, r3=wx.x*d.z+wx.y*d.w+wx.z*e.z+wx.w*e.w;
  return wy.x*r0+wy.y*r1+wy.z*r2+wy.w*r3+(uCrN>.5?crat(w):0.);
}
float detAmp(vec4 m){float road=1.-smoothstep(2.6,6.5,m.a*20.);return mix(1.,.28,road)*(1.-.75*m.b);}
`;
export const QUALITY = { SHTAPS: 6 };
export const all = new Set();    // every material, so a quality change can rebuild them
export function mat(o) {         // material factory
  const u = Object.assign({}, U, o.uniforms || {});
  const m = new THREE.ShaderMaterial(Object.assign({}, o, { uniforms: u, defines: Object.assign({ SHTAPS: QUALITY.SHTAPS, SHMIN: PC ? '.75' : '1.25' }, o.defines) })); all.add(m); return m;
}

// what a thing seen from the sun leaves behind: its depth, for soft edges
export const DEPTH = 'void main(){gl_FragColor=vec4(gl_FragCoord.z*8.-3.5);}';
// light inside a cabin: daylight comes through six panes, each a centre and two half edges in the machine's own space
export const CABIN = /* glsl */`uniform float uCab; uniform mat4 uCabI; uniform mat3 uCabR; uniform vec3 uCw[6],uCa[6],uCb[6],uCn[6],uCs[6]; // centre, the two edges over their own square, unit normal, light of the sky out there times the size of the pane
float cabSun(vec3 p,vec3 l){ float s=0.; for(int i=0;i<6;i++){ float dn=dot(l,uCn[i]); vec3 c=uCw[i]-p; float t=dot(c,uCn[i])/(abs(dn)<1e-5?1e-5:dn); if(t<=0.) continue; vec3 q=l*t-c; vec2 u=abs(vec2(dot(q,uCa[i]),dot(q,uCb[i]))); float e=.012+t*.030; vec2 k=smoothstep(vec2(1.-e,1.-e*1.8),vec2(1.+e*.3,1.+e*.5),u); s=max(s,(1.-k.x)*(1.-k.y)); } return s; }
vec3 cabSky(vec3 p,vec3 N){ vec3 c=vec3(0.); for(int i=0;i<6;i++){ vec3 d=uCw[i]-p; float r2=dot(d,d); d*=inversesqrt(r2); c+=uCs[i]*(abs(dot(uCn[i],d))*max(dot(N,d)*.82+.18,0.)/(r2+.32)); } return c+(uAmU*.5+uAmH*.5)*.085+uSunC*max(uSun.y,0.)*.012*vec3(1.,.86,.70); }
`;
// a packed file: text on the way, bytes when it gets here
export const packed = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url); const b = Uint8Array.from(atob((await r.json()).z), c => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); };
export const cabinUni = () => { const v = (...a) => ({ value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3(...a)) }); return { uCab: { value: 0 }, uCabI: { value: new THREE.Matrix4() }, uCabR: { value: new THREE.Matrix3() }, uCw: v(), uCa: v(1, 0, 0), uCb: v(0, 1, 0), uCn: v(0, 0, 1), uCs: v() }; };
