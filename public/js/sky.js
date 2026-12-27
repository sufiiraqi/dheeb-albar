// The sky at any hour: haze, sun or moon, stars, high cirrus and a deck of cumulus that thickens into rain.
import * as THREE from './three.module.min.js';
import { U, COMMON, PC, mat } from './glsl.js';

export const SKY = /* glsl */`
vec3 skyBase(vec3 d,float fine){
  float y=max(d.y,0.); float s=max(dot(normalize(d+vec3(0,.02,0)),uSunT),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*4.2));
  float az=max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(uSunT.x,0.,uSunT.z))),0.); float low=1.-smoothstep(.25,.8,uSunT.y);
  c+=uGlow*(.45*pow(az,5.)*exp(-y*6.)*low+.60*pow(s,28.)+.18*pow(s,5.)*low);
  if(uNight>.01&&fine>.5){ // stars, a faint band of milky way, and the moon that lights the ground
    vec3 q=d*150.,id=floor(q); vec3 h=fract(sin(vec3(dot(id,vec3(12.9,78.2,37.7)),dot(id,vec3(39.3,11.1,83.1)),dot(id,vec3(73.1,52.2,9.4))))*43758.5); float st=step(.975,h.x)*smoothstep(.42,.05,length(fract(q)-.5-(h.yzx-.5)*.4)); float tw=.75+.25*sin(uTime*(2.+h.y*4.)+h.z*40.);
    c+=mix(vec3(.75,.85,1.),vec3(1.,.86,.7),h.y)*st*tw*(.06+1.3*h.z*h.z*h.z*h.z)*uNight*smoothstep(.0,.22,y);
    float mw=exp(-sq(dot(d,normalize(vec3(.55,.35,-.75))))*18.); c+=vec3(.020,.022,.032)*mw*uNight*(.4+texture(tNoise,d.xz*.9+d.y).g)*smoothstep(0.,.3,y);
    float mo=dot(d,uSun); c+=vec3(.9,.93,1.)*smoothstep(.99985,.99991,mo)*(.75+.35*texture(tNoise,d.xy*14.).r)*1.3*uNight+vec3(.10,.12,.17)*pow(max(mo,0.),220.)*uNight; }
  return c;
}
vec3 sky(vec3 d,float hq){
  vec3 base=skyBase(d,hq); float cv=uCld.x; if(d.y<.004) return mix(base,uDrk*2.2+uLit*.2,cv*cv*.7);
  float vis=1.-smoothstep(.55,.95,cv); base+=(uGlow*2.+vec3(4.)*(1.-uNight))*smoothstep(.99990,.99997,dot(d,uSunT))*vis*step(-.02,uSunT.y)*3.;
  vec2 o=uCloudOff*.00042; vec2 p=d.xz/(d.y+.045); float s=max(dot(d,uSunT),0.);
  // thin ice cloud, very high
  float ci=texture(tNoise,(d.xz/(d.y+.16))*mat2(.10,.035,-.012,.020)+o*.3).g*texture(tNoise,(d.xz/(d.y+.16))*.09+.4).r; base+=(uLit+uGlow*pow(s,4.)*.5)*smoothstep(.22,.55,ci)*.38*(1.-cv)*smoothstep(.02,.2,d.y);
  // the main deck, seen in perspective, sliding with the wind
  vec2 q=p*vec2(.050,.062)-o;
  vec3 n1=texture(tNoise,q).rgb, n2=texture(tNoise,q*2.7+vec2(.37,.11)-o*.6).rgb;
  float w=n1.r*.60+n2.g*.27; if(hq>.5) w+=(texture(tNoise,q*8.3+n2.rg*.05).g-.5)*.10;
  float far=smoothstep(.02,.20,d.y);
  float band=texture(tNoise,vec2(p.x*.012,p.y*.05)-o*.5).r;
  float cov=mix(.72,mix(.335,.265,far),smoothstep(0.,.55,cv))-smoothstep(.55,1.,cv)*.34+(.5-band)*.30;
  float den=smoothstep(cov,cov+.13,w);
  // thickness compared a little way toward the light gives each cloud a lit side
  vec2 ld=normalize(uSunT.xz+1e-4)*.018; float w2=texture(tNoise,q+ld).r*.60+texture(tNoise,(q+ld)*2.7+vec2(.37,.11)-o*.6).g*.27;
  float rim=clamp((w-w2)*5.+.35,0.,1.);
  float thick=smoothstep(.03,.24,w-cov)*uCld.y;
  vec3 dk=uDrk*mix(1.75,1.,smoothstep(.0,.36,d.y))*(1.-.30*uRain);
  vec3 lite=uLit+uGlow*.62*pow(s,3.);
  vec3 c=mix(lite,dk,clamp(thick*.93+.07*den,0.,1.)); c+=lite*rim*(1.-min(thick,1.))*.35+dk*rim*.55;
  c+=uGlow*.6*pow(s,6.)*(1.-min(thick,1.)*.7)*(1.-cv*.5); c+=vec3(.55,.6,.8)*uFlash*(.35+n1.b*1.6);
  return mix(base,c,den*smoothstep(.004,.07,d.y)*.97);
}`;

export function makeSky(renderer) {
  const m = mat({
    vertexShader: `varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.); gl_Position=p.xyww;}`,
    fragmentShader: COMMON + SKY + `uniform sampler2D tCl; uniform vec2 uClR; varying vec3 vD;
// the open sky, and over it the clouds that were followed through on their own sheet
vec3 skyV(vec3 d){ vec3 base=skyBase(d,1.); float cv=uCld.x; vec2 cu=gl_FragCoord.xy*uClR,ce=1./vec2(textureSize(tCl,0)); vec4 k=(textureLod(tCl,cu+ce*vec2(.75,.35),0.)+textureLod(tCl,cu+ce*vec2(-.35,.75),0.)+textureLod(tCl,cu-ce*vec2(.75,.35),0.)+textureLod(tCl,cu+ce*vec2(.35,-.75),0.))*.25; float vis=1.-smoothstep(.55,.95,cv); base+=(uGlow*2.+vec3(4.)*(1.-uNight))*smoothstep(.99990,.99997,dot(d,uSunT))*vis*step(-.02,uSunT.y)*3.*(1.-k.a)*(1.-k.a); vec2 o=uCloudOff*.00042,e=d.xz/(max(d.y,0.)+.16); float s=max(dot(d,uSunT),0.);
  float w=texture(tNoise,e*.05+o*.2).b; float ci=texture(tNoise,e*mat2(.10,.035,-.012,.020)+o*.3+w*.05).g*texture(tNoise,e*.09+.4).r+(texture(tNoise,e*mat2(.62,.22,-.05,.11)+o+w*.1).b-.5)*.10; base+=(uLit+uGlow*pow(s,4.)*.5)*smoothstep(.22,.55,ci)*.42*(1.-cv)*smoothstep(.02,.2,d.y);
  return base*(1.-k.a)+k.rgb; }
void main(){vec3 d=normalize(vD); vec3 c=skyV(d); float y=max(d.y,0.); c=mix(c,airColor(d),max(max(exp(-y*26.)*.8,uStorm*.94*exp(-y*1.5)),uRain*.85*exp(-y*3.2))); gl_FragColor=vec4(c,6000.);}`,
    side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m); mesh.frustumCulled = false; mesh.renderOrder = 50;

  // small environment picture for reflections
  const env = new THREE.WebGLRenderTarget(PC ? 512 : 256, PC ? 256 : 128, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping });
  const em = mat({
    vertexShader: `varying vec2 vU; void main(){vU=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: COMMON + SKY + `varying vec2 vU; void main(){float a=(vU.x-.5)*2.*PI,t=vU.y*PI; vec3 d=vec3(sin(t)*cos(a),cos(t),sin(t)*sin(a));
      vec3 g=vec3(.50,.36,.25)*mix(1.,.6,uWet)*(uSunC*max(uSun.y,0.)*uCld.z+uAmU*.8); vec3 c=d.y>0.?sky(d,0.):mix(airColor(d),g*.8,smoothstep(0.,.16,-d.y));
      gl_FragColor=vec4(min(c,vec3(6.)),1.);}`, depthTest: false, depthWrite: false
  });
  const es = new THREE.Scene(), ec = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); es.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), em));
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true; em.uniforms = Object.assign({}, em.uniforms, { tEnv: { value: blank } });
  return { mesh, env, update() { const o = renderer.getRenderTarget(); renderer.setRenderTarget(env); renderer.render(es, ec); renderer.setRenderTarget(o); U.tEnv.value = env.texture; } };
}
