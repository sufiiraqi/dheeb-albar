import * as THREE from './three.module.min.js';
import { COMMON, mat, PC } from './glsl.js';

export const FIELD = /* glsl */`
#ifdef FIELD_ON
uniform highp sampler3D tDef; uniform float uDmg,uBk;
vec4 defo(vec3 p){return textureLod(tDef,(p-vec3(-1.2,.1,-3.))/vec3(2.4,2.,5.8),0.);}
#endif
#ifdef TYRE
uniform vec3 uHub,uAx,uUpW; uniform float uRf;
#endif
vec4 shape(vec3 p,inout vec3 n,out float cr){ cr=0.;
#ifdef FIELD_ON
  if(uDmg>.5){ vec4 d=defo(p); float h=.07; vec3 a=(defo(p+vec3(h,0,0)).xyz-d.xyz)/h,b=(defo(p+vec3(0,h,0)).xyz-d.xyz)/h,c=(defo(p+vec3(0,0,h)).xyz-d.xyz)/h; n=normalize(n-vec3(dot(a,n),dot(b,n),dot(c,n))*.8); cr=d.w; vec3 q=p+d.xyz;
    if(uBk>0.){ float s=clamp((p.z-1.08)/1.3,0.,1.); float f=s<.55?s/.55:(1.-s)/.45; q.y+=f*uBk; q.z-=s*uBk*.35; n=normalize(n+vec3(0.,0.,s<.55?-1.:1.)*uBk*1.6*step(.3,n.y)); cr=max(cr,uBk*1.1*(1.-abs(s-.55)*1.6)); } // the bonnet folds along its crease
    p=q; }
#endif
  vec4 w=modelMatrix*vec4(p,1.);
#ifdef TYRE
  vec3 e=w.xyz-uHub; float ax=dot(e,uAx),y=dot(e,uUpW); if(y<-uRf){ float k=-uRf-y; w.xyz+=uUpW*k+uAx*sign(ax)*k*.5; }
#endif
  return w; }`;
const VS = FIELD + /* glsl */`
attribute float aMat,aAo; varying vec3 vL,vW,vN,vNL,vRd; varying float vAo,vZ,vCr; flat out float vM; uniform vec3 uCam;
#ifdef REAL
attribute vec2 aUv; varying vec2 vU;
#endif
#ifdef SKIN
attribute vec4 aCol; varying vec4 vC;
#endif
void main(){
#ifdef REAL
  vU=aUv;
#endif
#ifdef SKIN
  vC=vec4(aCol.rgb*aCol.rgb*(aCol.rgb*.30+.70),aCol.a);
#endif
  vL=position; vNL=normal; vM=aMat; vAo=aAo; vec3 n=normal; vec4 w=shape(position,n,vCr); vW=w.xyz; mat3 r=mat3(modelMatrix); vN=r*n; vRd=transpose(r)*(w.xyz-uCam); vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v; }`;
const FS = COMMON + /* glsl */`
uniform sampler2D tDecal; uniform float uBrake,uLamp,uRev,uDirt,uPart; uniform float uGl[6],uOff[6]; uniform vec3 uGp[6]; uniform float uDead,uBurn; uniform vec3 uTone; varying vec3 vL,vW,vN,vNL,vRd; varying float vAo,vZ,vCr; flat in float vM;
//                      paint            glass            plastic          chrome           red lens         clear lens       rubber           under            alloy            steel            amber            guide            drl              gloss            plate
#ifdef GEN
uniform vec4 uS0,uS1,uS2,uS3,uS4; uniform vec3 uPaint,uAcc;
// uS0 belt, decal top, decal shift, screen top   uS1 door split, second split, plate height, tail start   uS2 bonnet   uS3 cabin back, front, roof, half width   uS4 front seat, rear seat, handle height, nose curve
#endif
#ifdef REAL
// a machine that came with an inside of its own: every surface is there, so nothing is painted on
uniform vec3 uPaint; uniform float uSpd; varying vec2 vU;
#ifdef SKIN
varying vec4 vC; uniform vec4 uCab,uFit; // cabin: back, front, half width, floor   fit: tyre radius, dust line, tail, tread or not
#endif
//                      paint            glass            plastic          chrome           red lens         clear lens       rubber           under            alloy            steel            amber            guide            drl              gloss            plate            leather          suede            dials            mirror           mesh
const vec4 A[20]=vec4[20](vec4(.70,.69,.67,.30),vec4(.012,.014,.016,.05),vec4(.030,.029,.028,.55),vec4(.66,.65,.63,.14),vec4(.20,.008,.006,.12),vec4(.42,.43,.44,.10),vec4(.030,.029,.028,.88),vec4(.026,.025,.024,.88),vec4(.46,.455,.445,.34),vec4(.34,.335,.325,.34),vec4(.55,.30,.03,.35),vec4(.55,.03,.02,.2),vec4(.8,.8,.8,.2),vec4(.020,.020,.020,.34),vec4(.74,.74,.72,.4),vec4(.42,.150,.040,.56),vec4(.050,.044,.040,.90),vec4(.02,.02,.02,.3),vec4(.80,.82,.84,.03),vec4(.03,.03,.03,.5));
#else
const vec4 A[17]=vec4[17](vec4(.70,.69,.67,.42),vec4(.012,.014,.016,.05),vec4(.026,.026,.027,.62),vec4(.60,.60,.60,.20),vec4(.20,.008,.006,.12),vec4(.42,.43,.44,.10),vec4(.030,.029,.028,.88),vec4(.022,.021,.020,.85),vec4(.050,.050,.054,.33),vec4(.30,.29,.28,.42),vec4(.55,.30,.03,.35),vec4(.55,.03,.02,.2),vec4(.8,.8,.8,.2),vec4(.012,.012,.013,.18),vec4(.74,.74,.72,.4),vec4(.36,.030,.020,.42),vec4(.115,.098,.072,.93));
#endif
uniform float uDrv; uniform vec3 uPas; uniform vec4 uIn;
float el(vec3 o,vec3 d,vec3 c,vec3 r){ vec3 p=(o-c)/r,q=d/r; float a=dot(q,q),b=dot(p,q),e=dot(p,p)-1.,h=b*b-a*e; if(h<0.) return 1e4; float t=(-b-sqrt(h))/a; return t<0.?1e4:t; }
#define DRIVER(B,K) if(K>.5){ vec3 b_=B; a=el(o,d,b_+vec3(0.,.02,-.12),vec3(.225,.33,.17)); if(a<t){t=a;n=normalize((o+d*a-b_-vec3(0.,.02,-.12))/vec3(.05,.11,.03));al=vec3(.050,.043,.034);op=0.;} a=el(o,d,b_+vec3(0.,.50,-.06),vec3(.098,.135,.115)); if(a<t){t=a;vec3 h_=o+d*a-b_-vec3(0.,.50,-.06);n=normalize(h_);op=0.;float w_=step(.02+h_.z*-.25,h_.y);al=w_>.5?mix(vec3(.50,.40,.37),vec3(.36,.10,.095),step(.5,fract((h_.x+h_.y)*46.))*step(.5,fract((h_.x-h_.y)*46.))):vec3(.36,.215,.135);} a=min(el(o,d,b_+vec3(-.16,.08,.22),vec3(.055,.06,.24)),el(o,d,b_+vec3(.16,.08,.22),vec3(.055,.06,.24))); if(a<t){t=a;n=vec3(0.,1.,0.);al=vec3(.050,.043,.034);op=0.;} }
// a simple cabin seen through the glass: seats, dash, wheel, and daylight through the far windows
float bx(vec3 o,vec3 d,vec3 c,vec3 h,inout vec3 n){vec3 m=1./d,k=abs(m)*h,q=m*(o-c),a=-q-k,b=-q+k;float t=max(max(a.x,a.y),a.z),e=min(min(b.x,b.y),b.z);if(t>e||t<0.)return 1e4;n=-sign(d)*step(a.yzx,a.xyz)*step(a.zxy,a.xyz);return t;}
#ifdef GEN
vec3 cabin(vec3 o,vec3 d,vec3 wd){
  float dy=uS0.x-1.262; o.y-=dy; vec3 lo=vec3(-uS3.w,.60,uS3.x),hi=vec3(uS3.w,uS3.z-dy,uS3.y); d+=vec3(1e-4); vec3 iv=1./d,tt=max((lo-o)*iv,(hi-o)*iv); float t=min(min(tt.x,tt.y),tt.z); vec3 q=o+d*t,n=vec3(0.,1.,0.),al=vec3(.080,.071,.062); float op=0.;
  if(q.y>1.29&&q.y<uS3.z-dy-.09){ int k=-1; if(abs(q.x)>uS3.w-.02){ if(q.z>uS3.x+.12&&q.z<uS3.y-.36&&abs(q.z-uS1.x)>.04&&abs(q.z-uS1.y)>.05) k=(q.z>uS1.x?2:4)+(q.x>0.?0:1); } else if(abs(q.x)<uS3.w-.20) k=q.z>0.?0:1; if(k>=0) op=uGl[k]>1.5?1.:.34; }
  vec3 m; float a; vec3 cl=vec3(.135,.115,.097); float s=uS4.x;
  #define BX(C,H,A) a=bx(o,d,C,H,m); if(a<t){t=a;n=m;al=A;op=0.;}
  BX(vec3(.38,.86,s),vec3(.25,.12,.27),cl) BX(vec3(-.38,.86,s),vec3(.25,.12,.27),cl) BX(vec3(.38,1.14,s-.27),vec3(.235,.27,.07),cl) BX(vec3(-.38,1.14,s-.27),vec3(.235,.27,.07),cl) BX(vec3(.38,1.50,s-.30),vec3(.12,.075,.04),cl*.8) BX(vec3(-.38,1.50,s-.30),vec3(.12,.075,.04),cl*.8) BX(vec3(0.,1.08,uS3.y-.32),vec3(.76,.16,.17),vec3(.050,.048,.046))
  if(uS4.y>-50.){ BX(vec3(0.,.86,uS4.y+.25),vec3(.66,.12,.25),cl) BX(vec3(0.,1.12,uS4.y),vec3(.66,.30,.07),cl) }
  { vec3 wc=vec3(.38,1.23,s+.42),wn=vec3(0.,.42,-.907); float g=dot(wc-o,wn)/dot(d,wn); if(g>0.&&g<t){ vec3 h=o+d*g-wc; float r=length(h); if(abs(r-.178)<.015||(r<.17&&(abs(h.x)<.014&&h.y<0.||abs(h.y+.01)<.016))||r<.045){ al=vec3(.022); n=-wn; op=0.; t=g; } } }
  DRIVER(vec3(.38,1.,s-.02),uDrv) DRIVER(vec3(-.38,1.,s-.02),uPas.x) if(uS4.y>-50.){ DRIVER(vec3(.38,1.,uS4.y+.22),uPas.y) DRIVER(vec3(-.38,1.,uS4.y+.22),uPas.z) }
  vec3 c=al*(uAmU*1.06*(.55+.45*n.y)+uSunC*.05+vec3(.012,.020,.026)*uNight); return mix(c,envL(wd,2.5)*.92,op); }
#else
vec3 cabin(vec3 o,vec3 d,vec3 wd){
  vec3 lo=vec3(-.80,.60,-1.02),hi=vec3(.80,1.80,1.08); d+=vec3(1e-4); vec3 iv=1./d,tt=max((lo-o)*iv,(hi-o)*iv); float t=min(min(tt.x,tt.y),tt.z); vec3 q=o+d*t,n=vec3(0.,1.,0.),al=vec3(.085,.075,.066); float op=0.;
  if(q.y>1.27&&q.y<1.74){ int k=-1; if(abs(q.x)>.78){ if(q.z>-.88&&q.z<.62&&abs(q.z+.165)>.035) k=(q.z>-.165?2:4)+(q.x>0.?0:1); } else if(abs(q.x)<.60) k=q.z>0.?0:1; if(k>=0) op=uGl[k]>1.5?1.:.34; }
  vec3 m; float a; 
  #define BX(C,H,A) a=bx(o,d,C,H,m); if(a<t){t=a;n=m;al=A;op=0.;}
  vec3 cl=vec3(.150,.128,.108); BX(vec3(.37,.86,.02),vec3(.25,.12,.27),cl) BX(vec3(-.37,.86,.02),vec3(.25,.12,.27),cl) BX(vec3(.37,1.14,-.25),vec3(.235,.27,.07),cl) BX(vec3(-.37,1.14,-.25),vec3(.235,.27,.07),cl) BX(vec3(.37,1.50,-.28),vec3(.12,.075,.04),cl*.8) BX(vec3(-.37,1.50,-.28),vec3(.12,.075,.04),cl*.8) BX(vec3(0.,1.12,-.90),vec3(.68,.30,.07),cl) BX(vec3(0.,1.08,.76),vec3(.76,.16,.17),vec3(.050,.048,.046))
  { vec3 wc=vec3(.37,1.23,.44),wn=vec3(0.,.42,-.907); float s=dot(wc-o,wn)/dot(d,wn); if(s>0.&&s<t){ vec3 h=o+d*s-wc; float r=length(h); if(abs(r-.178)<.015||(r<.17&&(abs(h.x)<.014&&h.y<0.||abs(h.y+.01)<.016))||r<.045){ al=vec3(.022); n=-wn; op=0.; t=s; } } }
  DRIVER(vec3(.37,1.,.0),uDrv) DRIVER(vec3(-.37,1.,.0),uPas.x) DRIVER(vec3(.37,1.,-.64),uPas.y) DRIVER(vec3(-.37,1.,-.64),uPas.z)
  vec3 c=al*(uAmU*1.06*(.55+.45*n.y)+uSunC*.05+vec3(.012,.020,.026)*uNight); return mix(c,envL(wd,2.5)*.92,op); }
#endif
// broken glass: rays from the blow, rings between them, teeth left in the frame
float crack(vec2 d,float reach){ float r=length(d); if(r>reach) return 0.; float a=atan(d.y,d.x)/6.28318*27.+7.; a+=(texture(tNoise,d*.9+.3).r-.5)*1.3*smoothstep(.02,.4,r); float id=floor(a),f=abs(fract(a)-.5); float w=max(.0011,vZ*uZoom*.00042); float ray=1.-smoothstep(w,w*2.2,(.5-f)*r*.33); float h=hash12(vec2(id,3.)); float rr=pow(r*3.4,.72)*6.+h*2.6+(fract(a)-.5)*(h-.4)*1.1; float ring=(1.-smoothstep(w,w*2.4,abs(fract(rr)-.5)*r*.16+.0004))*step(h,.92-r*1.1); float core=1.-smoothstep(.012,.05,r); return clamp(max(ray*mix(1.,.45,h),ring*.7)*mix(1.,.5,smoothstep(.1,.8,r))+core,0.,1.)*smoothstep(reach,reach*.5,r); }
vec3 dec(vec2 u){return textureLod(tDecal,u,clamp(log2(vZ*uZoom*.30),0.,5.)).rgb;}
void main(){
  // looked at from the driver's seat, the painted cabin makes way for the real one
  if(uIn.x>.5&&uPart<.1&&(!gl_FrontFacing||vL.y>.50&&vL.z<uIn.y&&vL.z>uIn.z)) discard;
  int m=int(vM+.5); vec3 N=normalize(vN),V=normalize(uCam-vW),NL=normalize(vNL); if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.02);
#ifdef SKIN
  vec3 alb=m==0?uPaint:vC.rgb;
#else
  vec3 alb=A[m].rgb; if(m==0) alb*=uTone;
#ifdef REAL
  if(m==0) alb=uPaint;
#endif
#endif
#ifdef GEN
  if(m==0) alb=uPaint; float bl_=uS0.x+.004; vec2 suv=vec2((2.60+uS0.z-vL.z)*(2048./5.4)/2048.,(uS0.y-vL.y)*(2048./5.4)/1024.);
#endif
#ifdef SKIN
  float ro=m==0?.30:vC.a;
#else
  float ro=A[m].a;
#endif
  float metal=0., clear=0.; vec3 emi=vec3(0.); float ao=vAo;
  float gapl=0.,gl=0.,see=0.,hole=0.,torn=0.; vec3 inner=vec3(0.);
#ifdef SKIN
  float bk_=gl_FrontFacing?0.:1.; if(bk_>.5){ N=normalize(-normalize(vN)); if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.02); if(m==0){ alb=mix(vec3(.040),uPaint,.18); ro=.7; } } // the unpainted side of a panel
#endif
#ifdef SKIN
  if(m==0) clear=1.-bk_;
#elif defined(REAL)
  if(m==0) clear=1.;
#else
  
#ifdef GEN
  if(uPart<.04&&m==13&&abs(vL.y-uS4.z)<.05&&abs(vL.x)>.74&&NL.y<2.){ int k=(vL.z>uS1.x-.0?0:2)+(vL.x>0.?0:1); if(vL.z>uS1.y&&uOff[k]>.5) discard; }
#else
  if(uPart<.1&&m==13&&abs(vL.x)>.90&&vL.y>1.04&&vL.y<1.13){ int k=(vL.z>-.4?0:2)+(vL.x>0.?0:1); if(uOff[k]>.5) discard; }
#endif
  // a missing door takes its handle along
  if(m==0){ clear=1.;
#ifdef GEN
    if(uPart<.04&&abs(NL.x)>.35&&vL.y>.50){ float pm=textureLod(tDecal,suv,0.).a; int di=vL.x>0.?0:1; 
      if(pm>.2&&pm<.45&&uOff[di]>.5||pm>.5&&pm<.8&&uOff[2+di]>.5) hole=1.;
      if(hole>.5) inner=cabin(vL,normalize(vRd),-V);
      if(pm>.9&&uOff[4+di]>.5){ vec3 k=texture(tNoise,vL.zy*2.3).rgb; alb=mix(vec3(.020),vec3(.075,.068,.062),k.r*k.g*1.6); ro=.8; clear=0.; torn=1.; N=normalize(N+(k-.5)*1.1); } }
    if(vL.y>uS0.x-.035){ vec2 g=vec2(0.),gu=vec2(0.),gq=vec2(0.); int wi=-1; vec3 an=abs(NL);
      if(an.x>max(an.z,an.y*.55)&&vL.y>uS0.x+.002){ gu=suv; wi=(vL.z>uS1.x?2:4)+(vL.x>0.?0:1); gq=vL.zy; }
      else if(NL.z>.25&&vL.z>uS3.y-.95) { gu=vec2(1040.+(.9-vL.x)/1.8*480.,832.+(uS0.w-vL.y)/.70*187.)/vec2(2048.,1024.); wi=0; gq=vL.xy*vec2(1.,1.25); }
      else if(NL.z<-.4&&vL.z<uS3.x+.45) { gu=vec2(1540.+(.9-vL.x)/1.8*480.,832.+(uS0.w-vL.y)/.70*187.)/vec2(2048.,1024.); wi=1; gq=vL.xy; }
      if(wi>=0) g=dec(gu).rg; g=smoothstep(.35,.65,g); alb=mix(alb,A[13].rgb,g.g); ro=mix(ro,.30,g.g); gl=g.r; alb=mix(alb,A[1].rgb,gl); ro=mix(ro,.06,gl);
      if(gl>.01){ inner=cabin(vL,normalize(vRd),-V); see=gl*.42; float st=uGl[wi]; vec2 gp=wi==0?uGp[0].xy*vec2(1.,1.25):wi==1?uGp[1].xy:uGp[wi].zy;
        if(st>.01){ float cr=crack(gq-gp,wi==0?.25+1.5*st:.9)*gl; if(st<1.5){ alb=mix(alb,vec3(.62,.62,.60),cr*.85); ro=mix(ro,.55,cr); see*=1.-cr; clear*=1.-cr*.8; } else hole=max(hole,gl); } }
      if(wi>=0&&wi<2&&uGl[wi]>1.5&&g.g>.01){ if(gl<=.01) inner=cabin(vL,normalize(vRd),-V); hole=max(hole,g.g); } }
#else
    if(uPart<.1&&abs(NL.x)>.35&&vL.y>.50){ float s=vL.x>0.?0.:1.; float fw=length(vec2(vL.z-1.55,vL.y-.455)),rw=length(vec2(vL.z+1.55,vL.y-.455)); float r=vL.y>1.262?1.-smoothstep(1.735,1.745,vL.y)*1.:1.;
      float pil=vL.y>1.262?(.985-(vL.y-1.262)*1.58)-vL.z:1.; int di=int(s);
      if(uOff[di]>.5&&vL.z>-.140&&vL.z<.985&&pil>.02&&vL.y<1.745) hole=1.;
      else if(uOff[2+di]>.5&&vL.z<-.195&&vL.z>-1.0&&rw>.575&&vL.y<1.745) hole=1.;
      if(hole>.5) inner=cabin(vL,normalize(vRd),-V);
      if(uOff[4+di]>.5&&vL.z>1.045&&vL.z<2.26&&vL.y<1.12&&fw>.49){ vec3 k=texture(tNoise,vL.zy*2.3).rgb; alb=mix(vec3(.020),vec3(.075,.068,.062),k.r*k.g*1.6); ro=.8; clear=0.; torn=1.; N=normalize(N+(k-.5)*1.1); } }
    if(vL.y>1.225){ // windows are painted on the smooth cab, so their edges stay crisp at any distance
      vec2 g=vec2(0.),gu=vec2(0.),gq=vec2(0.); int wi=-1; vec3 an=abs(NL);
      if(an.x>max(an.z,an.y*.55)&&vL.y>1.262) { gu=vec2((2.60-vL.z)*(2048./5.4)/2048.,(1.90-vL.y)*(2048./5.4)/1024.); wi=(vL.z>-.165?2:4)+(vL.x>0.?0:1); gq=vL.zy; }
      else if(NL.z>.30&&vL.z>0.) { gu=vec2(1040.+(.9-vL.x)/1.8*480.,832.+(1.85-vL.y)/.70*187.)/vec2(2048.,1024.); wi=0; gq=vL.xy*vec2(1.,1.25); }
      else if(NL.z<-.5&&vL.z<-.8) { gu=vec2(1540.+(.9-vL.x)/1.8*480.,832.+(1.85-vL.y)/.70*187.)/vec2(2048.,1024.); wi=1; gq=vL.xy; }
      if(wi>=0) g=dec(gu).rg; g=smoothstep(.35,.65,g); alb=mix(alb,A[13].rgb,g.g); ro=mix(ro,.30,g.g); gl=g.r; alb=mix(alb,A[1].rgb,gl); ro=mix(ro,.06,gl);
      if(gl>.01){ inner=cabin(vL,normalize(vRd),-V); see=gl*.42; float st=uGl[wi]; vec2 gp=wi==0?uGp[0].xy*vec2(1.,1.25):wi==1?uGp[1].xy:uGp[wi].zy;
        if(st>.01){ float cr=crack(gq-gp,wi==0?.25+1.5*st:.9)*gl; if(st<1.5){ alb=mix(alb,vec3(.62,.62,.60),cr*.85); ro=mix(ro,.55,cr); see*=1.-cr; clear*=1.-cr*.8; }
          else hole=max(hole,gl); } }
      if(wi>=0&&wi<2&&uGl[wi]>1.5&&g.g>.01){ if(gl<=.01) inner=cabin(vL,normalize(vRd),-V); hole=max(hole,g.g); }
    }
#endif
    float k=2048./5.4;
#ifdef GEN
    if(torn>.5){} else if(abs(NL.x)>.45&&vL.y<bl_){ vec3 d=dec(suv); alb=mix(alb,vec3(.040,.036,.034),d.g*.96); alb=mix(alb,uAcc,d.r); gapl=smoothstep(.15,.5,d.b); }
    else if(NL.z<-.6&&vL.z<uS1.w){ float r=1024./1.9; vec3 d=dec(vec2((.95-vL.x)*r/2048.,(640.+(1.28-vL.y)*r)/1024.)); if(vL.y<.585||vL.y>1.275||vL.y>bl_) d=vec3(0.); alb=mix(alb,vec3(.040,.036,.034),d.g); alb=mix(alb,uAcc,d.r); gapl=smoothstep(.15,.5,d.b); }
    else if(NL.y>.5&&vL.z>uS2.z-.06){ float l=abs(vL.x),zb=vL.z+uS4.w*pow(l/.9,2.4)*smoothstep(1.2,2.2,vL.z); float e=uS2.x-uS2.y*(vL.z-uS2.z); float px=vZ*uZoom*.0011,w=max(.0035,px),k2=.0035/w; gapl=k2*(smoothstep(w*1.5,w*.5,abs(l-e))*step(zb,uS2.w)*step(uS2.z,vL.z)+smoothstep(w*1.5,w*.5,abs(vL.z-uS2.z-.05*(1.-l*l*1.4)))*step(l,e)+smoothstep(w*1.5,w*.5,abs(zb-uS2.w))*step(l,e)); }
#else
    if(torn>.5){} else if(abs(NL.x)>.45){ vec3 d=dec(vec2((2.60-vL.z)*k/2048.,(1.90-vL.y)*k/1024.)).rgb; if(vL.y>1.262) d=vec3(0.); alb=mix(alb,vec3(.055,.045,.043),d.g*.96); alb=mix(alb,vec3(.225,.016,.014),d.r); gapl=d.b; }
    else if(NL.z<-.6&&vL.z<-2.5){ float r=1024./1.9; vec3 d=dec(vec2((.95-vL.x)*r/2048.,(640.+(1.28-vL.y)*r)/1024.)).rgb; if(vL.y<.66||vL.y>1.262) d=vec3(0.); float big=step(vL.y,1.0); vec3 red=vec3(.300,.012,.014);
      alb=mix(alb,mix(vec3(.045),red,big),d.g); alb=mix(alb,vec3(.045),d.r); gapl=d.b; }
    else if(NL.y>.5&&vL.z>1.05){ float l=abs(vL.x); float e=.80-.012*(vL.z-1.05); float px=vZ*uZoom*.0011,w=max(.0035,px),k2=.0035/w; gapl=k2*(smoothstep(w*1.5,w*.5,abs(l-e))*step(vL.z,2.30)+smoothstep(w*1.5,w*.5,abs(vL.z-1.06-.05*(1.-l*l*1.4)))*step(l,.8)+smoothstep(w*1.5,w*.5,abs(vL.z+.13*pow(l/.9,2.4)*smoothstep(1.5,2.4,vL.z)-2.355))*step(l,.79)); }
#endif
    alb*=1.-gapl*.9; ro=mix(ro,.9,gapl); clear*=1.-gapl;
  } else if(m==14){
#ifdef GEN
    vec3 d=dec(vec2((1040.+(uS1.z>10.?.17-(vL.x>0.?vL.x-.5:vL.x+.5):.17-vL.x)/.34*480.)/2048.,(650.+(mod(uS1.z,10.)+.058-vL.y)/.116*168.)/1024.)).rgb;
#else
    vec3 d=dec(vec2((1040.+(.17-vL.x)/.34*480.)/2048.,(650.+(.630-vL.y)/.116*168.)/1024.)).rgb;
#endif
    if(NL.z<-.5) alb=mix(alb,vec3(.02),d.r); }
#endif
  if(m==3||m==9){ metal=1.; if(uPart>.5) ro+=.1; }
  else if(m==8){ metal=.35; }
#ifdef SKIN
  else if(m==21||m==18) metal=1.;
  else if(m==4||m==5) clear=.9;
#endif
  else if(m==4){ emi=vec3(.55,.012,.006)*(uLamp*.10+uBrake*.9); clear=.7; }
  else if(m==11){ emi=vec3(1.35,.030,.018)*(.12+uLamp*.42+uBrake*1.7); }
  else if(m==5){ clear=.8; if(vL.z<0.) emi=vec3(1.6,1.5,1.35)*uRev; else emi=vec3(1.1,.98,.78)*(.10+uLamp*1.9); }
  else if(m==12){ emi=vec3(1.7,1.6,1.45)*(.35+.65*uLamp); }
  else if(m==1||m==13){ clear=1.; }
#ifdef SKIN
  float ins=uPart>.5?0.:step(1.5,float(m))*step(abs(vL.x),uCab.z)*step(uCab.x,vL.z)*step(vL.z,uCab.y)*step(uCab.w,vL.y);   // inside the cabin
  { bool pic=vU.x+vU.y>0.; vec3 tx=pic?texture(tDecal,vU).rgb:vec3(1.); tx=pow(tx,vec3(2.2)); if(m>13||m==4||m==5) alb*=tx; float nr=1.-smoothstep(3.,11.,vZ*uZoom*2.2),lit=max(uLamp,0.);
    if(m==14){ alb*=.9; clear=.35; }
    else if(m==4){ float hot=max(max(alb.r,alb.g),alb.b); emi=(alb*vec3(2.2,.9,.8)+vec3(.05,.001,.0005)*hot)*(lit*.50+uBrake*2.6); alb*=.75; }
    else if(m==5){ float l=dot(alb,vec3(.33)); emi=vec3(1.1,.98,.80)*smoothstep(.10,.75,l)*lit*2.3; metal=.55*smoothstep(.2,.6,l); }
    else if(m==13) clear=.9*(1.-smoothstep(.14,.42,ro));
    else if(m==15){ vec3 q=texture(tNoise,vL.xz*7.+vL.y*3.).rgb,q2=texture(tNoise,vL.zy*31.+vL.x*9.).rgb; alb*=.88+.24*q.r; ro+=.10*(q.g-.5); N=normalize(N+(q2-.5)*.20*nr); }
    else if(m==16){ vec3 q=texture(tNoise,vL.xz*23.+vL.y*11.).rgb; alb*=.8+.4*q.g; }
    else if(m==17){ emi=alb*(.04+.42*smoothstep(-.4,-.1,uLamp)*(1.-lit)+.70*lit); alb*=.35; clear=.6; }
    else if(m==20||m==21){ clear=m==20?.5*(1.-smoothstep(.2,.45,ro)):0.; emi=m==20?alb*.0:vec3(0.); }
    else if(m==22){ if(max(max(alb.r,alb.g),alb.b)<.10) discard; emi=alb*lit*.5; }
    else if(m==19){ vec2 q=(abs(NL.y)>.5?vL.xz:vL.xy)*mat2(.7071,-.7071,.7071,.7071)*70.; float w=fwidth(q.x)+fwidth(q.y); vec2 g=abs(fract(q)-.5); float l=max(smoothstep(.30-w*.3,.42+w*.3,g.x),smoothstep(.30-w*.3,.42+w*.3,g.y)); l=mix(l,.32,smoothstep(.35,1.1,w)); alb=mix(vec3(.003),alb,l); ao*=mix(.35,1.,l); }
    if(uPart>.5&&m==6&&uFit.w>.5){ float r=length(vL.yz)*.346/uFit.x,an=atan(vL.y,vL.z); if(r>.333){ float gx=abs(fract(vL.x/.034+.5)-.5),z=abs(fract(vL.x/.068)-.5)*2.; float g=smoothstep(.13,.07,gx),si=smoothstep(.40,.46,abs(fract(an*21.+z*.9)-.5)); alb*=1.-.80*max(g,si*.8)*nr; ao*=1.-.55*max(g,si*.7)*nr; } else { float k=smoothstep(.0016,.0006,abs(r-.300))+smoothstep(.0016,.0006,abs(r-.262)); alb*=1.+.5*k*nr; ro=.74; } }
  }
#elif defined(REAL)
  float ins=step(1.5,float(m))*step(abs(vL.x),.66)*step(-.62,vL.z)*step(vL.z,.86)*step(.29,vL.y);   // inside the cabin
  { vec3 tx=pow(texture(tDecal,vU).rgb,vec3(2.2)); float nr=1.-smoothstep(3.,11.,vZ*uZoom*2.2);
    if(m==14){ alb=tx*.9; clear=.35; }
    else if(m==4){ alb=tx*.55; emi=(tx*vec3(1.6,.5,.4)+vec3(.05,.001,.0005))*max(uLamp*.55+uBrake*2.6,0.); clear=.9; }
    else if(m==5){ alb=tx*.8; ro=.16; clear=.9; emi=vec3(1.1,.98,.78)*(tx.g*.9+.25)*max(uLamp*2.1,0.); }
    else if(m==13) clear=.55;
    else if(m==15){ vec3 q=texture(tNoise,vL.xz*7.+vL.y*3.).rgb,q2=texture(tNoise,vL.zy*31.+vL.x*9.).rgb; alb*=.84+.30*q.r; ro+=.10*(q.g-.5); N=normalize(N+(q2-.5)*.22*nr); }
    else if(m==16||m==7){ vec3 q=texture(tNoise,vL.xz*23.+vL.y*11.).rgb; alb*=.8+.4*q.g; }
    else if(m==17){ alb=tx*.55+.004; ro=.30; clear=.5; float hub=length(vU*vec2(1024.,512.)-vec2(332.,333.)); vec2 p=vU*vec2(1024.,512.)-vec2(332.,333.); float c_=cos(uSpd),s_=sin(uSpd); vec2 q=vec2(p.x*c_-p.y*s_,p.x*s_+p.y*c_); float nd=smoothstep(4.2,2.8,abs(q.x))*step(-22.,q.y)*step(q.y,100.); emi=tx*.05+tx*.55*max(uLamp,0.); alb=mix(alb,vec3(.72,.10,.03),nd); emi=mix(emi,vec3(.35,.05,.012)*(.25+max(uLamp,0.)*2.),nd); float cp=smoothstep(13.,11.5,hub); alb=mix(alb,vec3(.02),cp); emi*=1.-cp; }
    else if(m==18){ metal=1.; }
    else if(m==19){ vec2 q=vL.xy*mat2(.7071,-.7071,.7071,.7071)*58.; float w=fwidth(q.x)+fwidth(q.y); vec2 g=abs(fract(q)-.5); float l=max(smoothstep(.36-w*.3,.42+w*.3,g.x),smoothstep(.36-w*.3,.42+w*.3,g.y)); l=mix(l,.32,smoothstep(.35,1.1,w)); alb=mix(vec3(.004),vec3(.40),l); metal=l; ro=.4; ao*=mix(.35,1.,l); }
    if(uPart>.5&&m==6){ float r=length(vL.yz),an=atan(vL.y,vL.z); if(r>.333){ float gx=abs(fract(vL.x/.034+.5)-.5),z=abs(fract(vL.x/.068)-.5)*2.; float g=smoothstep(.13,.07,gx),si=smoothstep(.40,.46,abs(fract(an*21.+z*.9)-.5)); alb*=1.-.80*max(g,si*.8)*nr; ao*=1.-.55*max(g,si*.7)*nr; } else { float k=smoothstep(.0016,.0006,abs(r-.300))+smoothstep(.0016,.0006,abs(r-.262)); alb*=1.+.5*k*nr; ro=.74; } }
  }
#endif
  // folded metal: creases, scraped paint, dead lamps
  if(vCr>.015&&gl<.5){ vec3 s1=texture(tNoise,vL.zy*1.3+vL.x*.4).rgb,s2=texture(tNoise,vL.xz*1.5+vL.y*.3).rgb,s3=texture(tNoise,vL.zy*4.1+vL.x).rgb; float k=min(vCr*1.25,1.); vec3 cn=vec3(s1.b-.30,s2.b-.30,s1.g-.5)*1.5+vec3(s3.g-.5,s3.r-.5,s3.b-.35)*.8; N=normalize(N+cn*k*.62); if(dot(N,V)<.02) N=normalize(N+V*(.04-dot(N,V)));
    if(m==0){ float st1=texture(tNoise,vec2(vL.z*.55+vL.x*.7,vL.y*5.2)).g; float sc=smoothstep(.60,.86,st1*.75+s1.r*.35)*smoothstep(.18,.75,vCr)*.62; alb=mix(alb,mix(vec3(.19,.175,.165),vec3(.36,.35,.34),s3.r),sc); ro=mix(ro,.5,sc); clear*=1.-sc; ao*=1.-.22*k*smoothstep(.38,.16,s1.b); }
    if(m==4||m==5||m==11||m==12){ float bk=smoothstep(.16,.34,vCr); emi*=1.-bk; alb=mix(alb,alb*.35+.02,bk*s3.r); clear*=1.-bk*.7; ro=mix(ro,.7,bk); } }
  if(m==5||m==12) emi*=1.-uDead*.75;
  // road dust that settles on the truck while driving
  float n=texture(tNoise,vL.zy*.55+vL.x*.21).r*.6+texture(tNoise,vL.xz*1.7+vL.y).g*.4;
#ifdef SKIN
  float low=uPart>.5?.55:smoothstep(uFit.y,.27,vL.y)*.95+smoothstep(uFit.z+.52,uFit.z,vL.z)*.35*(1.-smoothstep(uFit.y,uFit.y+.2,vL.y))+max(NL.y,0.)*.30; low*=(1.-.85*ins)*(1.-.75*bk_);
#elif defined(REAL)
  float low=uPart>.5?.55:smoothstep(.74,.27,vL.y)*.95+smoothstep(-1.5,-2.05,vL.z)*.35*(1.-smoothstep(.75,.95,vL.y))+max(NL.y,0.)*.30; low*=1.-.80*ins;
#else
  float low=uPart>.5?.55:smoothstep(1.15,.35,vL.y)*.95+smoothstep(-1.9,-2.7,vL.z)*.35*(1.-smoothstep(1.2,1.5,vL.y))+max(NL.y,0.)*.35;
#endif
  float dirt=clamp(low*(.35+uDirt*1.25)*(.45+n*.95)-.16,0.,.86); dirt*=m==1?.35:1.-.72*gl; if(m==11||m==12) dirt*=.3; if(m==4||m==5||m==14) dirt*=.55;
  alb=mix(alb,vec3(.40,.285,.195),dirt); ro=mix(ro,.92,dirt); clear*=1.-dirt*1.05; clear=max(clear,0.); metal*=1.-dirt;
  // paint blistered off, soot, and the first rust; while it is still hot the seams glow
  if(uBurn>.01){ vec3 q=texture(tNoise,vL.zy*.7+vL.x*.31).rgb,q2=texture(tNoise,vL.xz*1.9+vL.y*.6).rgb; float hi_=smoothstep(.2,1.5,vL.y),b=clamp(min(uBurn,1.)*2.3-.55+(q.r-.45)*1.5+hi_*.35-(1.-min(uBurn,1.))*.5,0.,1.); vec3 so=mix(vec3(.013,.012,.0115),vec3(.040,.037,.035),q2.r); so=mix(so,vec3(.150,.066,.032),smoothstep(.55,.85,q.g*.6+q2.b*.5)*.75); so=mix(so,vec3(.17,.165,.16),smoothstep(.78,.95,q2.g+.1*q.r)*.4); alb=mix(alb,so,b); ro=mix(ro,.86,b); clear*=1.-b; metal*=1.-b*.8; emi*=1.-b; float hot=clamp(uBurn-1.,0.,1.); emi+=vec3(1.,.17,.02)*hot*hot*b*smoothstep(.70,.92,q2.g*.55+q.b*.55)*smoothstep(1.35,.5,vL.y)*(.6+.4*sin(uTime*7.+vL.z*5.))*.55; }
  emi=max(emi,vec3(0.)); if(uPart>.04&&uPart<.1) ao=max(ao,.5); if(uWet>.01){ ro*=mix(1.,.62,uWet); alb*=mix(1.,.80,uWet*(1.-metal)*step(clear,.3)); }
  float rnd=ign();
  float nl=max(dot(N,uSun),0.); float sh=sunBase(vW.xz)*dustLight(vW); if(nl>0.) sh*=sunShadow(vW,N*1.6,rnd,3.2); sh*=smoothstep(.0,.35,ao+.05);
  vec3 dif=alb*(1.-metal), f0=mix(vec3(.04),alb,metal);
  vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.); vec3 F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);
  float by=bay(vW),br=by<1.?bayR(by,R):1.; vec3 c=dif*(uSunC*nl*sh+ambient(N)*ao*by*mix(1.,.8,1.-vAo)+lamp(vW,N)*(uPart>.5?.3:.18)*step(.02,uMz.w));
  float so=clamp(ao*1.25-.1,0.,1.)*mix(1.,smoothstep(-.35,.1,R.y)*.65+.35,.8);
  c+=(uSunC*sh*ggx(N,V,uSun,max(ro,.12))*F+envL(R,ro*6.)*F*so*br*(1.-ro*.35));
  if(clear>0.){ float fc=(${PC ? '.056' : '.04'}+.95*pow(1.-nv,5.))*clear; fc=mix(fc,(.045+.955*pow(1.-nv,4.5))*clear,m==1?1.:gl); c=c*(1.-fc)+envL(R,${PC ? '.2' : '.6'})*fc*so*br+uSunC*sh*ggx(N,V,uSun,.14)*fc*.8; }
  c+=emi; c=mix(c+inner*see,inner,hole);
  gl_FragColor=vec4(air(c,vW),vZ);
}`;
// real panes: what is behind them shows through, with the sky, dust and every crack on top
const GLASS_FS = COMMON + /* glsl */`
varying vec3 vL,vW,vN,vNL,vRd; varying float vAo,vZ,vCr; flat in float vM; varying vec2 vU; uniform float uGl[6],uBurn,uDirt; uniform vec3 uGp[6];
#ifdef SKIN
uniform vec4 uCab;
#endif

float crack(vec2 d,float reach){ float r=length(d); if(r>reach) return 0.; float a=atan(d.y,d.x)/6.28318*27.+7.; a+=(texture(tNoise,d*.9+.3).r-.5)*1.3*smoothstep(.02,.4,r); float id=floor(a),f=abs(fract(a)-.5); float w=max(.0011,vZ*uZoom*.00042); float ray=1.-smoothstep(w,w*2.2,(.5-f)*r*.33); float h=hash12(vec2(id,3.)); float rr=pow(r*3.4,.72)*6.+h*2.6+(fract(a)-.5)*(h-.4)*1.1; float ring=(1.-smoothstep(w,w*2.4,abs(fract(rr)-.5)*r*.16+.0004))*step(h,.92-r*1.1); return clamp(max(ray*mix(1.,.45,h),ring*.7)*mix(1.,.5,smoothstep(.1,.8,r))+1.-smoothstep(.012,.05,r),0.,1.)*smoothstep(reach,reach*.5,r); }
void main(){ int i=int(vM+.5)-40; float st=i<6?uGl[i]:0.; if(st>1.5||uBurn>.5&&i<6) discard;
  vec3 N=normalize(vN),V=normalize(uCam-vW); float back=step(dot(N,V),0.); if(back>.5) N=-N; float nv=max(dot(N,V),0.),f=.045+.955*pow(1.-nv,4.5); vec3 R=reflect(-V,N); float sh=sunBase(vW.xz)*dustLight(vW);
  float n1=texture(tNoise,vL.zx*.9+vL.y*.4).r,n2=texture(tNoise,vL.xz*6.+vL.y).b; float du=clamp((n1*.55+n2*.45-.30)*(.10+uDirt*.75)+uDirt*.05,0.,.55);
#ifdef SKIN
  if(i==0){ vec2 p=vec2(vL.x,(vL.z-uCab.y)*1.15);
#else
  if(i==0){ vec2 p=vec2(vL.x,vL.z-.98);
#endif
    float a=length(p-vec2(.10,.0)),b=length(p-vec2(-.34,.02)); float w=min(smoothstep(.50,.515,a),smoothstep(.42,.435,b)); du*=mix(.22,1.,w); }
  vec3 dc=vec3(.42,.30,.20)*(uAmU*.8+uAmH*.3+uSunC*sh*(.25+.5*max(dot(N,uSun),0.)));
  float k=mix(1.,.30,back); vec3 c=envL(R,.3)*f*k*(1.-du)+uSunC*sh*ggx(N,V,uSun,.12)*f*k*1.2+dc*du; float a=.13*(1.-back*.6)+du+f*k*.8;
#ifdef SKIN
  a+=i==6?.55:i==1||i>3&&i<6?.22:i==7?.05:0.;
#endif
 
  if(st>.01){ vec2 q=i==0?vL.xz:i==1?vL.xz:vL.zy,g=i==0?uGp[0].xz:i==1?uGp[1].xz:uGp[i].zy; float cr=crack(q-g,i==0?.25+1.5*st:.9); c+=vec3(.62,.62,.60)*(uAmU*.8+uSunC*sh*.5)*cr*.8; a=max(a,cr*.85); }
  a=clamp(a,0.,1.); c=air(c,vW)-air(vec3(0.),vW)*(1.-a); gl_FragColor=vec4(c,a); }`;
export const DEPTH_FS = `void main(){gl_FragColor=vec4(gl_FragCoord.z*8.-3.5);}`;

async function unpack(o) {
  const b = Uint8Array.from(atob(o.z), c => c.charCodeAt(0));
  const s = new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate')));
  const buf = await s.arrayBuffer(), n = o.nv; let p = 0;
  const pos = new Int16Array(buf.slice(p, p += n * 6)), nor = new Int8Array(buf.slice(p, p += n * 3)), m = new Uint8Array(buf.slice(p, p += n)), ao = new Uint8Array(buf.slice(p, p += n));
  const uv = o.uv ? new Uint16Array(buf.slice(p, p += n * 4)) : null, col = o.col ? new Uint8Array(buf.slice(p, p += n * 4)) : null; const idx = n > 65535 ? new Uint32Array(buf.slice(p)) : new Uint16Array(buf.slice(p));
  const P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = pos[i] / 32767 * o.scale;
  const N4 = new Int8Array(n * 4); for (let i = 0; i < n; i++) { N4[i * 4] = nor[i * 3]; N4[i * 4 + 1] = nor[i * 3 + 1]; N4[i * 4 + 2] = nor[i * 3 + 2]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const ib = new THREE.InterleavedBuffer(N4, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true));
  const M = new Float32Array(n); for (let i = 0; i < n; i++) M[i] = m[i]; g.setAttribute('aMat', new THREE.BufferAttribute(M, 1));
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1, true)); if (uv) g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true)); if (col) g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
function tag(g, m, ao = .55) { const n = g.attributes.position.count; g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n).fill(m), 1)); g.setAttribute('aAo', new THREE.BufferAttribute(new Float32Array(n).fill(ao), 1)); return g; }

// the numbers a machine's shader needs, packed from its description
const V4 = (a, b, c, d) => ({ value: new THREE.Vector4(a, b, c, d) });
function gen(sp) { const spare = sp.en === 'WAAL' || sp.en === 'AQRAB', d = sp.doors; return { uS0: V4(sp.belt, sp.uTop, sp.zo, sp.uWt), uS1: V4(sp.split, d[3] ?? -9, (sp.plateY ?? .66) + (spare ? 10 : 0), sp.rear + .16), uS2: V4(...sp.hood), uS3: V4(sp.kind === 1 ? sp.cabR + .12 : sp.cabR + .06, sp.cabF + .06, sp.roof - .04, sp.chw - .02), uS4: V4(sp.seat[0], sp.seat[1] ?? -99, sp.hy, sp.nose), uPaint: { value: new THREE.Vector3(...sp.paint) }, uAcc: { value: new THREE.Vector3(...sp.accent) } }; }
let wheelGeo = null;
export async function makeTruck(json, decal, spec) {
  const v3 = () => new THREE.Vector3(), uni = { tDecal: { value: decal }, uBrake: { value: 0 }, uLamp: { value: 1 }, uRev: { value: 0 }, uDirt: { value: .15 }, tDef: { value: null }, uDmg: { value: 0 }, uBk: { value: 0 }, uDead: { value: 0 }, uBurn: { value: 0 }, uTone: { value: new THREE.Vector3(1, 1, 1) }, uDrv: { value: 0 }, uPas: { value: v3() }, uIn: { value: new THREE.Vector4() }, uGl: { value: [0, 0, 0, 0, 0, 0] }, uOff: { value: [0, 0, 0, 0, 0, 0] }, uGp: { value: [0, 1, 2, 3, 4, 5].map(v3) }, ...(spec ? gen(spec) : {}), uSpd: { value: 0 } }, real = spec?.real, skin = real?.v === 2, GD = skin ? { REAL: 1, SKIN: 1 } : real ? { REAL: 1 } : spec ? { GEN: 1 } : {}; if (skin) { uni.uCab = V4(spec.cabR + .1, spec.cabF, spec.chw + .02, spec.low_y + .07); uni.uFit = V4(spec.R, spec.belt * .86, spec.rear, real.tread === 0 ? 0 : 1); }
  const M = (part, defines, more) => mat({ defines: { ...GD, ...defines }, vertexShader: VS, fragmentShader: FS, uniforms: Object.assign({ uPart: { value: part } }, uni, more) }); const none = { value: 0 };
  const dvs = FIELD + 'void main(){ vec3 n=normal; float c; gl_Position=projectionMatrix*viewMatrix*shape(position,n,c); }', D = (defines, more) => mat({ defines, vertexShader: dvs, fragmentShader: 'void main(){gl_FragColor=vec4(gl_FragCoord.z*8.-3.5);}', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, uniforms: Object.assign({}, uni, more) });
  const mb = M(0, { FIELD_ON: 1 }, { uBk: none }), mh = M(0, { FIELD_ON: 1 }), mw = M(1, {}), db = D({ FIELD_ON: 1 }, { uBk: none }), dh = D({ FIELD_ON: 1 }), dw = D({}); const md = M(.05, { FIELD_ON: 1 }, { uBk: none, uOff: { value: [0, 0, 0, 0, 0, 0] } }); md.side = THREE.DoubleSide; md.userData.depth = db; mb.userData.depth = db; mh.userData.depth = dh; mw.userData.depth = dw; mh.side = mb.side = THREE.DoubleSide; const root = new THREE.Group(); let gm = null; const hide = real ? M(1, {}) : null; if (real) { hide.visible = false; hide.userData.depth = hide; md.uniforms.uPart.value = 0; const G = (bk) => mat({ defines: { ...GD, FIELD_ON: 1 }, vertexShader: VS, fragmentShader: GLASS_FS, uniforms: Object.assign({}, uni, bk ? {} : { uBk: none }), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); gm = [G(0), G(1)]; for (const g of gm) g.userData.depth = hide; }
  const parts = {}; for (const p of json.parts) { const g = await unpack(p); if (p.name[1] === ':') { const k = p.name.slice(2), o = new THREE.Mesh(g, gm[k === 'hood' ? 1 : 0]); o.matrixAutoUpdate = false; o.renderOrder = 38; parts[k].add(o); continue; } const o = new THREE.Mesh(g, p.name === 'hood' ? mh : /^(d|w)[FRL]/.test(p.name) ? md : mb); o.matrixAutoUpdate = false; o.userData.box = { lo: p.lo, hi: p.hi }; parts[p.name] = o; if (/^(d|w)[FRL]/.test(p.name) && !real) o.visible = false; root.add(o); }
  // the driver's door also opens by hand: a rubber sill covers the edge its window drops behind
  if (parts.dFL && !real) { const w = spec ? spec.WIN[2] : { c: [.80, 1.50, .22], b: [-.07, .21, 0] }, b = parts.dFL.userData.box, L = b.hi[2] - b.lo[2]; for (const [x, h, t] of [[.004, .030, .017], [-.03, .016, .030]]) { const s = new THREE.Mesh(tag(new THREE.BoxGeometry(t * 2, h * 2, L - .03, 1, 1, 8), 2, .7), md); s.geometry.translate(w.c[0] - w.b[0] + x, w.c[1] - w.b[1] - .016, (b.lo[2] + b.hi[2]) / 2 - .005); s.matrixAutoUpdate = false; parts.dFL.add(s); } }
  if (json.wheel) wheelGeo = { g: await unpack(json.wheel), cut: json.wheel.split }; const RK = real ? 1 : spec ? spec.R / .39 : 1, sub = (wg, a, n) => { const g = new THREE.BufferGeometry(); g.attributes = wg.attributes; g.setIndex(new THREE.BufferAttribute(wg.index.array.slice(a * 3, (a + n) * 3), 1)); return g; }, three = (w, cut) => [sub(w, 0, cut[0]), sub(w, cut[0], cut[1]), sub(w, cut[0] + cut[1], cut[2])], WG = json.wheels ? [three(await unpack(json.wheels.f), json.wheels.f.split), three(await unpack(json.wheels.r), json.wheels.r.split)] : [three(wheelGeo.g, wheelGeo.cut)];
  const wheels = []; for (let i = 0; i < 4; i++) { const g = new THREE.Group(), spin = new THREE.Group(), side = new THREE.Group(), tu = { uHub: { value: v3() }, uAx: { value: v3() }, uUpW: { value: v3() }, uRf: { value: .5 } }, mt = M(1, { TYRE: 1 }, tu); mt.userData.depth = D({ TYRE: 1 }, tu); if (skin) mt.side = mw.side = THREE.DoubleSide; if (i & 1) side.rotation.y = Math.PI; const [gt, gr, gd] = WG[i >> 1] || WG[0], rubber = new THREE.Mesh(gt, mt), rim = new THREE.Mesh(gr, mw), disc = new THREE.Mesh(gd, mw); if (skin) { const st = new THREE.Group(); st.rotation.y = side.rotation.y; st.add(disc); g.add(st); side.add(rubber, rim); } else side.add(rubber, rim, disc); spin.add(side); g.add(spin); g.rotation.order = 'YZX'; spin.scale.set(1 + (RK - 1) * 1.6, RK, RK); g.userData = { spin, rubber, rim, disc, tu }; root.add(g); wheels.push(g); }
  // moving suspension: live rear axle, leaf packs, front arms and four dampers
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1); cyl.translate(0, .5, 0);
  const rod = (m, r, ao) => { const o = new THREE.Mesh(tag(cyl.clone(), m, ao), mw); o.userData.r = r; root.add(o); return o; };
  const coil = new THREE.TubeGeometry(new (class extends THREE.Curve { getPoint(t) { const a = t * 6 * Math.PI * 2; return new THREE.Vector3(Math.cos(a), t, Math.sin(a)); } })(), 110, .16, 6); 
  const sus = { axle: rod(7, .048, .5), diff: new THREE.Mesh(tag(new THREE.SphereGeometry(.145, 16, 12), 7, .5), mw), arms: [], damp: [], rods: [], coils: [], leaf: [] };
  root.add(sus.diff);
  for (let i = 0; i < 4; i++) { sus.damp.push(rod(10, .034, .8)); sus.rods.push(rod(3, .015, .8)); }
  for (let i = 0; i < 2; i++) { sus.arms.push(rod(7, .032, .5), rod(7, .024, .5)); const c = new THREE.Mesh(tag(coil.clone(), 13, .75), mw); root.add(c); sus.coils.push(c); }
  for (let i = 0; i < 4; i++) sus.leaf.push(rod(7, .024, .45));
  if (real) for (const o of [sus.axle, sus.diff, ...sus.damp, ...sus.rods, ...sus.coils, ...sus.leaf]) o.material = hide;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const link = (o, p, q, r = o.userData.r) => { d.copy(q).sub(p); const l = d.length(); o.position.copy(p); o.quaternion.setFromUnitVectors(up, d.divideScalar(l)); o.scale.set(r, l, r); };
  // everything that hangs off one corner, so a crash can tear it away in one piece
  const corner = i => { const k = i >> 1; return i < 2 ? { hub: [sus.damp[i], sus.rods[i], sus.coils[i]], arm: [sus.arms[i * 2], sus.arms[i * 2 + 1]] } : { hub: [sus.damp[i], sus.rods[i]], arm: [sus.leaf[(i - 2) * 2], sus.leaf[(i - 2) * 2 + 1]] }; void k; };
  // its own steering wheel and speedometer
  const helm = parts.helm, hx = new THREE.Vector3(), hq = new THREE.Vector3(1, 1, 1), hr = new THREE.Quaternion(); delete parts.helm; const turn = helm ? (t, v) => { const H = real.helm; hx.set(...H.n).normalize(); hr.setFromAxisAngle(hx, -t); a.set(...H.c); b.copy(a).applyQuaternion(hr); a.sub(b); helm.matrix.compose(a, hr, hq); helm.matrixWorldNeedsUpdate = true; uni.uSpd.value += ((-130 + 260 * Math.min(1, v * 3.6 / 280)) * Math.PI / 180 - uni.uSpd.value) * .2; } : null;
  return { root, parts, wheels, uni, sus, spec, RK, corner, freeTyre: mw, turn, onMesh() {},
    pose(w) { // w: [{y (centre height in truck space), steer, spin}] order FL FR RL RR
      const X = spec ? spec.X || .775 : .775, Z = spec ? spec.Z : 1.55, up_ = spec ? spec.belt - 1.262 : 0;
      for (let i = 0; i < 4; i++) { const s = i & 1 ? -1 : 1, g = wheels[i]; g.position.set(s * X + w[i].ox, w[i].y, (i < 2 ? Z : -Z) + w[i].oz); g.rotation.set(0, w[i].steer, (i < 2 ? s * (w[i].y - .39) * -.18 : Math.atan2(w[2].y - w[3].y, 2 * X)) + w[i].cam); g.userData.spin.rotation.x = w[i].spin; const t = g.userData.tu; t.uRf.value = w[i].rf; t.uHub.value.copy(g.position).applyMatrix4(root.matrix); t.uAx.value.set(1, 0, 0).applyEuler(g.rotation).transformDirection(root.matrix); t.uUpW.value.set(0, 1, 0).transformDirection(root.matrix); }
      link(sus.axle, a.set(.68, w[2].y + (w[2].y - w[3].y) * -.05, -Z), b.set(-.68, w[3].y, -Z)); sus.diff.position.set(-.06, (w[2].y + w[3].y) / 2, -Z);
      for (let i = 0; i < 4; i++) { const s = i & 1 ? -1 : 1, f = i < 2;
        const lo = f ? a.set(s * .56, w[i].y - .07, Z) : a.set(s * .50, w[i].y - .02, -Z - .07), hi = f ? b.set(s * .47, .90 + up_, Z - .02) : b.set(s * .40, .80, -Z + .34);
        const mid = lo.clone().lerp(hi, f ? .42 : .5); link(sus.damp[i], lo.clone(), mid); link(sus.rods[i], mid, hi.clone());
        if (f) { const top = hi.clone(), c = sus.coils[i]; const m2 = lo.clone().lerp(hi, .30); d.copy(top).sub(m2); const l = d.length(); c.position.copy(m2); c.quaternion.setFromUnitVectors(up, d.divideScalar(l)); c.scale.set(.062, l, .062);
          link(sus.arms[i * 2], a.set(s * .30, .40, Z + .16), b.set(s * .64, w[i].y - .10, Z)); link(sus.arms[i * 2 + 1], a.set(s * .30, .40, Z - .2), b.set(s * .64, w[i].y - .10, Z)); }
        else { link(sus.leaf[(i - 2) * 2], a.set(s * .52, .53, -Z + .66), b.set(s * .52, w[i].y - .075, -Z)); link(sus.leaf[(i - 2) * 2 + 1], b.clone(), a.set(s * .52, .56, -Z - .66)); } }
    } };
}
