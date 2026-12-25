#version 300 es
// 물건을 그리는 셰이더(경로 추적). 빛이 부딪히고 꺾이는 길을 한 점마다 수백 번 계산합니다.
// LIT 1은 불을 켠 하얀 스튜디오, 0은 불을 끈 영화 세트입니다. 물건과 카메라는 그대로 두고 빛만 바꿉니다.
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 R; uniform int F, SCN, LIT, PLATE; uniform sampler2D prev; uniform vec3 CAM, AIM, G0, K1, K2, K3, T1, T2; uniform vec3 LC; uniform vec2 LS; uniform float FOV, SEED, WALL;
out vec4 o;
uint sd; float rnd(){ sd=sd*747796405u+2891336453u; uint w=((sd>>((sd>>28u)+4u))^sd)*277803737u; return float((w>>22u)^w)/4294967296.; }
const float PI=3.14159265;
float rcyl(vec3 p,float r,float h,float e){ vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r-e,h-e); return min(max(d.x,d.y),0.)+length(max(d,0.))-e; }
float rbox(vec3 p,vec3 b,float e){ vec3 q=abs(p)-b+e; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-e; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec2 U(vec2 a,vec2 b){ return a.x<b.x?a:b; }
vec3 ry(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); }
vec3 rx(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); }
vec3 rz(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z); }
// 재질 번호: 2 몸통, 3 뚜껑, 5 어두운 나무, 6 유리병 종이, 7 상자, 8 리본, 12 금속, 13 흰 종이, 14 검은 광택, 15 붉은 립스틱, 16 투명한 색
vec2 jar(vec3 p){
  float body=rcyl(p-vec3(0,.29,0),.5,.29,.05), lid=rcyl(p-vec3(0,.70,0),.515,.115,.035);
  return U(vec2(body,2.),vec2(lid,3.));
}
float bottleD(vec3 p){ return max(smin(rcyl(p-vec3(0,.52,0),.36,.52,.07),rcyl(p-vec3(0,1.32,0),.115,.36,.02),.42),-p.y); }
vec2 bottle(vec3 p){
  float a=atan(p.x,p.z),s=abs(length(p.xz)-.363)-.002,l=max(max(s,abs(p.y-.47)-.27),(abs(a)-1.05)*.36);
  return U(U(vec2(rcyl(p-vec3(0,1.78,0),.15,.13,.03),5.),vec2(rcyl(p-vec3(0,1.625,0),.128,.03,.01),12.)),vec2(l,6.));
}
vec2 choco(vec3 p){ // 세워 둔 선물 상자
  p=rx(p-vec3(0,.47,0),-.07);
  float b=rbox(p-vec3(0,0,-.02),vec3(.66,.46,.10),.014),l=rbox(p-vec3(0,0,.055),vec3(.672,.472,.07),.016);
  float r=min(rbox(p-vec3(-.44,0,.03),vec3(.042,.478,.103),.005),rbox(p-vec3(0,.31,.03),vec3(.678,.030,.103),.005));
  vec3 q=p-vec3(-.44,.31,.145); q.x=abs(q.x); vec3 c=rz(q-vec3(.085,.028,.012),-.35); float bow=length(c/vec3(.095,.048,.036))-1.; bow=max(bow*.036,-(length(c/vec3(.066,.026,.06))-1.)*.026);
  float knot=length(q/vec3(.034,.036,.034))-1.; r=min(r,min(bow,knot*.03));
  return U(vec2(min(b,l),7.),vec2(r,8.));
}
vec2 tube(vec3 p){
  float cap=rcyl(p-vec3(0,.13,0),.235,.13,.02);
  float t=clamp((p.y-.26)/1.12,0.,1.),a=mix(.25,.33,t),b=mix(.25,.012,pow(t,.85));
  float k=length(p.xz/vec2(a,b)),d=max((k-1.)*min(a,b),abs(p.y-.82)-.56);
  float crimp=max(abs(p.z)-.014,max(abs(p.x)-.33,abs(p.y-1.34)-.05));
  return U(vec2(cap,3.),vec2(min(d*.55,crimp),2.));
}
float pillow(vec2 q,float w,float h,float th,float crimp,float z){ // 봉지: 가운데가 볼록하고 끝은 눌려 있습니다
  vec2 u=abs(q)/vec2(w,h); float t=th*pow(max(0.,1.-pow(u.x,2.6)),.62)*pow(max(0.,1.-pow(min(1.,u.y*1.13),3.2)),.62);
  float wr=.006*sin(q.x*38.+sin(q.y*21.)*1.7)*smoothstep(.25,.95,u.y)+.004*sin(q.y*30.+q.x*12.)*smoothstep(.5,1.,u.x);
  float d=abs(z)-t-.008-wr*step(.001,t)-(u.y>.89?.004*sin(q.y*crimp):0.);
  return max(d*.5,max(abs(q.x)-w,abs(q.y)-h));
}
vec2 pouch(vec3 p){ return vec2(pillow(p.xy-vec2(0,.52),.42,.52,.17,260.,p.z),11.); }
vec2 rice(vec3 p){ return vec2(pillow(p.xy-vec2(0,.50),.52,.50,.16,240.,p.z),11.); }
vec2 bread(vec3 p){ vec3 q=p-vec3(0,.36,0); return vec2(pillow(vec2(q.y,q.x),.36,.66,.24,240.,q.z),11.); }
vec2 card(vec3 p,float w,float h){ // 고리에 거는 종이판
  p=rx(p-vec3(0,h,0),-.05); float d=rbox(p,vec3(w,h,.012),.010); d=max(d,-(max(length(p.xy-vec2(0,h-.085))-.036,abs(p.z)-.1)));
  return vec2(d,13.);
}
vec2 sticks(vec3 p){
  vec2 d=card(p,.44,.70); vec3 q=rx(p-vec3(0,.70,0),-.05)-vec3(-.27,0,.075);
  if(SCN==8){ // 아이라이너
    d=U(d,vec2(rcyl(q-vec3(0,-.22,0),.050,.30,.014),14.)); d=U(d,vec2(rcyl(q-vec3(0,.095,0),.052,.016,.004),12.)); d=U(d,vec2(rcyl(q-vec3(0,.31,0),.048,.20,.022),14.)); }
  else {
    float body=rcyl(q-vec3(0,.02,0),.050,.40,.012); d=U(d,vec2(body,SCN==12?16.:12.));
    d=U(d,vec2(rcyl(q-vec3(0,-.19,0),.055,.17,.02),SCN==12?14.:16.));
    float tip=length(q.xz)-mix(.012,.050,clamp((q.y+.56)/.16,0.,1.)); d=U(d,vec2(max(tip*.8,abs(q.y+.49)-.075),12.));
    d=U(d,vec2(rbox(q-vec3(0,.27,.062),vec3(.014,.16,.008),.006),12.)); d=U(d,vec2(rcyl(q-vec3(0,.46,0),.030,.045,.012),SCN==12?14.:12.)); }
  return d;
}
vec2 nails(vec3 p){
  vec2 d=card(p,.40,.66); vec3 q=rx(p-vec3(0,.66,0),-.05)-vec3(0,.21,.014);
  vec2 c=vec2(clamp(round(q.x/.135),-2.,2.),clamp(round(q.y/.235),-.5,.5)); c.y=q.y>0.?.5:-.5;
  vec3 e=q-vec3(c.x*.135,c.y*.235,0); float s=1.-.13*abs(c.x-.3); float n=length(vec3(e.x/(.050*s),(e.y+ (e.y>0.?0.:.0))/(.092*s),e.z/.020))-1.;
  return U(d,vec2(n*.018,17.));
}
vec2 lipstick(vec3 p){
  vec3 b=p-vec3(.20,.50,-.10); vec2 d=vec2(rbox(ry(b,.0),vec3(.30,.50,.20),.008),13.);
  vec3 q=p-vec3(-.42,0,.16); d=U(d,vec2(rcyl(q-vec3(0,.19,0),.130,.19,.012),14.)); d=U(d,vec2(rcyl(q-vec3(0,.44,0),.108,.075,.008),12.));
  vec3 s=q-vec3(0,.60,0); float bul=max(rcyl(s,.082,.17,.03),dot(s-vec3(0,.075,0),normalize(vec3(.55,.8,.25)))); d=U(d,vec2(bul*.9,15.));
  return d;
}
vec2 tin(vec3 p){
  float b=rbox(p-vec3(0,.31,0),vec3(.68,.31,.42),.10),l=rbox(p-vec3(0,.575,0),vec3(.70,.085,.44),.075);
  float g=rbox(p-vec3(0,.485,0),vec3(.703,.010,.443),.008); return U(U(vec2(b,7.),vec2(l,7.)),U(vec2(g,12.),vec2(rbox(p-vec3(.0,.24,.421),vec3(.36,.155,.003),.002),13.)));
}
// 다섯 물건이 함께 선 장면(30번). 물건마다 자리와 돌린 각도가 있고, 재질 번호에 100씩 더해 구별합니다.
vec3 seat(vec3 p,int k){
  if(k==1) return ry(p-vec3(-1.70,0,.06),.24);
  if(k==2) return ry(p-vec3(-.80,0,-.26),-.10);
  if(k==3) return ry(p-vec3(.16,0,.12),.05);
  if(k==4) return ry(p-vec3(.98,0,-.12),-.08);
  return ry(p-vec3(1.98,0,-.02),-.22);
}
vec2 tagged(vec2 a,int k){ return vec2(a.x,a.y+100.*float(k)); }
vec3 glassP(vec3 p){ return SCN==30?seat(p,2):p; }
vec2 parcel(vec3 p){ // 무엇인지 모르는 물건이 들어 있는 상자
  p=ry(p-vec3(0,.45,0),0.); return U(vec2(rbox(p,vec3(.62,.45,.34),.014),7.),vec2(rbox(p-vec3(-.40,0,0),vec3(.075,.4515,.3415),.003),8.));
}
float glassD(vec3 p){ return SCN==1||SCN==30?bottleD(glassP(p)):1e3; }
vec2 mapO(vec3 p){
  if(SCN==0) return jar(p);
  if(SCN==20){ p.x=mod(p.x+.64,1.28)-.64; return jar(p); }
  if(SCN==1) return bottle(p);
  if(SCN==30){ vec2 d=tagged(pouch(seat(p,1)),1); d=U(d,tagged(bottle(seat(p,2)),2)); d=U(d,tagged(jar(seat(p,3)),3)); d=U(d,tagged(tube(seat(p,4)),4)); return U(d,tagged(choco(seat(p,5)),5)); }
  if(SCN==2) return choco(p);
  if(SCN==3) return tube(p);
  if(SCN==14) return parcel(p);
  if(SCN==5) return pouch(p);
  if(SCN==6) return rice(p);
  if(SCN==7) return bread(p);
  if(SCN==8||SCN==12||SCN==13) return sticks(p);
  if(SCN==9) return nails(p);
  if(SCN==10) return lipstick(p);
  return tin(p);
}
float floorT(vec3 ro,vec3 rd){ return rd.y<-1e-5?-ro.y/rd.y:1e9; }
vec2 hitO(vec3 ro,vec3 rd,out int kind){ // kind 0 놓침, 1 물건, 2 유리, 3 탁자
  float t=0.,tf=floorT(ro,rd),lim=min(tf,24.); kind=0; vec2 m=vec2(0);
  for(int i=0;i<180;i++){ vec3 p=ro+rd*t; vec2 a=mapO(p); float g=glassD(p),d=min(a.x,g);
    if(d<.0004*(1.+t*.12)){ kind=g<a.x?2:1; return vec2(t,a.y); }
    t+=d*.92; if(t>lim) break; }
  if(tf<200.){ kind=3; return vec2(tf,1.); }
  return vec2(t,0.);
}
vec3 nO(vec3 p){ vec2 e=vec2(.0006,-.0006); return normalize(e.xyy*mapO(p+e.xyy).x+e.yyx*mapO(p+e.yyx).x+e.yxy*mapO(p+e.yxy).x+e.xxx*mapO(p+e.xxx).x); }
vec3 nG(vec3 p){ vec2 e=vec2(.0006,-.0006); return normalize(e.xyy*glassD(p+e.xyy)+e.yyx*glassD(p+e.yyx)+e.yxy*glassD(p+e.yxy)+e.xxx*glassD(p+e.xxx)); }
// 조명 셋: 뒤에서 비추는 따뜻한 빛, 왼쪽 앞의 주된 빛, 오른쪽의 푸른 빛
void lamp(int i,out vec3 c,out vec2 s,out vec3 e){
  if(LIT==1){ if(i==0){ c=vec3(-1.05,.95,.62); s=vec2(.42,.62); e=vec3(1.,.985,.96)*7.; } else if(i==1){ c=vec3(1.3,.55,.35); s=vec2(.16,.75); e=vec3(.95,.98,1.)*2.6; } else { c=vec3(0.,1.,-.35); s=vec2(.9,.5); e=vec3(1.1); } }
  else if(i==0){ c=vec3(.62,1.0,-.80); s=vec2(.24,.34); e=vec3(1.,.76,.50)*17.; }
  else if(i==1){ c=vec3(-1.05,.72,.78); s=vec2(.24,.50); e=vec3(1.,.86,.70)*5.4; }
  else { c=vec3(1.25,.30,.75); s=vec2(.30,.60); e=mix(vec3(.45,.6,.9),K3,.35)*.75; }
  c=normalize(c);
}
void axes(vec3 c,out vec3 x,out vec3 y){ x=normalize(cross(vec3(0,1,0),c)); y=cross(c,x); }
vec3 lampRay(int i){ vec3 c,e,x,y; vec2 s; lamp(i,c,s,e); axes(c,x,y); return normalize(c+(rnd()*2.-1.)*s.x*x+(rnd()*2.-1.)*s.y*y); }
float lampPdf(vec3 d){ float a=0.; for(int i=0;i<3;i++){ vec3 c,e,x,y; vec2 s; lamp(i,c,s,e); float k=dot(d,c); if(k<=0.) continue; axes(c,x,y); vec3 q=d/k; if(abs(dot(q,x))<s.x&&abs(dot(q,y))<s.y) a+=1./(k*k*k*4.*s.x*s.y); } return a/3.; }
vec3 env(vec3 d){
  float up=smoothstep(-.1,1.,d.y);
  vec3 c=LIT==1?mix(vec3(.34,.35,.37),vec3(1.05),up)*mix(1.,.42,smoothstep(.55,.98,abs(d.x))*(1.-up*.6))*mix(1.,.10,smoothstep(.15,.85,d.z)*(1.-smoothstep(.25,.75,d.y))):G0*.10+vec3(.006,.006,.008); // 스튜디오는 옆과 카메라 쪽을 어둡게 둡니다. 그래야 하얀 물건의 테두리가 살고, 반들거리는 색이 뿌옇게 뜨지 않습니다
  for(int i=0;i<3;i++){ vec3 a,e,x,y; vec2 s; lamp(i,a,s,e); float k=dot(d,a); if(k<=0.) continue; axes(a,x,y); vec3 q=d/k; float f=min(s.x,s.y)*.45; c+=e*smoothstep(s.x,s.x-f,abs(dot(q,x)))*smoothstep(s.y,s.y-f,abs(dot(q,y))); }
  if(LIT==0&&d.z<-.15){ // 초점 나간 밤거리의 불빛
    vec2 q=d.xy/-d.z; vec2 g=(q-vec2(.06,.10))*vec2(1.5,2.6); c+=G0*exp(-dot(g,g)*4.);
    if(WALL<.5) for(int i=0;i<46;i++){ float f=float(i)+SEED*57.; vec3 h=fract(sin(vec3(f*12.99+1.,f*78.23+2.,f*37.72+3.))*43758.5453); float far=fract(h.x*7.7);
      vec2 z=vec2((h.x-.5)*1.7,.012+h.y*h.y*.36); float r=mix(.010,.040,far*far),l=length(q-z); vec3 k=h.z<.36?K1:h.z<.70?K2:K3;
      c+=k*mix(.75,.26,far)*(.5+.6*h.y)*smoothstep(r,r*.80,l)*(.72+.5*smoothstep(r*.4,r*.95,l)); }
  }
  return c;
}
struct M{ vec3 a; float rough,spec,metal; };
M mat(vec3 p,float id){
  if(id<1.5){ if(LIT==1) return M(vec3(.9),1.,0.,0.); return M(vec3(.030,.024,.022)+G0*.03,.17,1.,0.); }
  vec3 T1=T1,T2=T2,LC=LC; vec2 LS=LS; bool plate=PLATE==1; int k=int(id/100.); id-=100.*float(k);
  if(k>0){ p=seat(p,k); plate=k==1||k==5;
    if(k==1){ T1=vec3(.90,.30,.035); LC=vec3(0,.50,.17); LS=vec2(.60,.62); }
    if(k==3){ T1=vec3(.79,.79,.78); T2=vec3(.83,.83,.82); }
    if(k==4){ T1=vec3(.60,.76,.82); T2=vec3(.90,.91,.91); }
    if(k==5){ T1=vec3(.21,.009,.018); T2=vec3(.80,.62,.40); LC=vec3(.14,.42,.12); LS=vec2(.80,.52); } }
  if(plate&&p.z>0.&&(id<2.5||(id>6.5&&id<7.5)||(id>10.5&&id<11.5))){ vec2 q=abs(p.xy-LC.xy)-LS*.5+.03; if(length(max(q,0.))+min(max(q.x,q.y),0.)<.03) return M(vec3(.84,.835,.82),.55,.5,0.); } // 바코드를 붙일 하얀 종이
  if(id<2.5) return M(T1,.22,1.,0.);
  if(id<3.5) return M(T2,.12,1.,0.);
  if(id<5.5) return M(vec3(.045,.028,.02),.35,1.,0.);
  if(id<6.5) return M(length(p.xz)<.3632?vec3(.6,.55,.45):vec3(.86,.82,.74),.7,.4,0.);
  if(id<7.5) return M(T1,.34,1.,0.);
  if(id<8.5) return M(T2,.30,1.,0.);
  if(id<11.5) return M(T1,.20,1.,0.);
  if(id<12.5) return M(vec3(.86,.70,.44),.22,0.,1.);
  if(id<13.5) return M(vec3(.80,.79,.77),.55,.6,0.);
  if(id<14.5) return M(vec3(.018,.017,.020),.10,1.,0.);
  if(id<15.5) return M(vec3(.50,.022,.040),.26,1.,0.);
  if(id<16.5) return M(T2,.12,1.,0.);
  return M(T1,.08,1.,0.);
}
vec3 ball(){ float z=rnd()*2.-1.,a=rnd()*6.2831853,r=sqrt(1.-z*z); return vec3(r*cos(a),r*sin(a),z); }
vec3 trace(vec3 ro,vec3 rd,out float clear){
  vec3 T=vec3(1),L=vec3(0); bool in_=false; clear=0.;
  for(int b=0;b<9;b++){
    if(in_){ // 유리와 술 속
      float t=.002; for(int i=0;i<120;i++){ float d=-glassD(ro+rd*t); if(d<.0004) break; t+=max(d*.92,.0006); if(t>6.) break; }
      vec3 p=ro+rd*t,g=ro+rd*t*.5,z=glassP(p); vec3 ab=g.y<1.49&&g.y>.05?vec3(.55,2.0,6.2)*.95:vec3(.06,.03,.05); T*=exp(-ab*t); vec3 n=-nG(p);
      if(abs(z.y-.47)<.27&&abs(atan(z.x,z.z))<1.05&&length(z.xz)>.33){ T*=vec3(.72,.68,.58); rd=normalize(n+ball()); ro=p+n*.002; continue; }
      if(p.y<.004){ T*=.5; rd=normalize(vec3(0,1,0)+ball()); ro=p+vec3(0,.003,0); continue; }
      float c=-dot(rd,n),k=1.-2.25*(1.-c*c),f=1.; if(k>0.){ float x=1.-sqrt(k); f=.04+.96*pow(x,5.); }
      if(rnd()<f){ rd=reflect(rd,n); ro=p+n*.0015; } else { rd=normalize(1.5*rd+(1.5*c-sqrt(k))*n); ro=p-n*.002; in_=false; }
      continue;
    }
    int kind; vec2 h=hitO(ro,rd,kind);
    if(LIT==0&&kind==3&&b==0&&rnd()<smoothstep(1.2,9.,h.x-length(CAM-vec3(0,CAM.y,0)))) kind=0; // 먼 탁자는 흐려집니다
    vec3 p=ro+rd*h.x;
    if(LIT==1&&b==0&&(kind==0||(kind==3&&rnd()<smoothstep(1.9,3.6,length((p.xz-vec2(SCN==30?clamp(p.x,-1.8,2.1):0.,0.))*vec2(1.,.9)))*(SCN==20?0.:1.)))){ clear=1.; return vec3(0); } // 스튜디오의 하늘과 먼 바닥은 그대로 하양입니다
    if(kind==0){ L+=T*env(rd); break; }
    if(kind==2){ vec3 n=nG(p); float c=max(0.,-dot(rd,n)); if(rnd()<.04+.96*pow(1.-c,5.)){ rd=reflect(rd,n); ro=p+n*.0015; } else { rd=refract(rd,n,1./1.5); ro=p-n*.002; in_=true; } continue; }
    vec3 n=kind==3?vec3(0,1,0):nO(p); if(dot(n,rd)>0.) n=-n; M m=mat(p,h.y);
    float c=max(0.,-dot(rd,n)),f=m.metal>.5?1.:m.spec*(.04+.96*pow(1.-c,5.)*(1.-m.rough*.6));
    float P=m.metal<.5&&f>0.&&b<2?clamp(f,.42,.9):f; // 조명이 비친 자리는 드물게 맞아서 거칠어집니다. 일부러 자주 고르고, 고른 만큼 덜 셉니다
    if(rnd()<P){ T*=f/P; rd=normalize(reflect(rd,n)+ball()*m.rough*m.rough*1.6); if(dot(rd,n)<0.) rd=reflect(rd,n); if(m.metal>.5) T*=m.a; }
    else { T*=(1.-f)/(1.-P); vec3 nd=rnd()<.5?normalize(n+ball()*.999):lampRay(int(rnd()*2.9999)); float cs=dot(nd,n); if(cs<=.0005) break; T*=m.a*(cs/PI)/(.5*cs/PI+.5*lampPdf(nd)); rd=nd; }
    ro=p+n*.0012; float q=max(T.x,max(T.y,T.z)); if(b>3){ if(rnd()>q) break; T/=q; }
  }
  return min(L,vec3(LIT==1?14.:7.));
}
void main(){
  ivec2 ip=ivec2(gl_FragCoord.xy); sd=uint(ip.x)*1973u+uint(ip.y)*9277u+uint(F)*26699u+1u; rnd(); rnd();
  vec2 u=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5-.5*R)/R.y;
  vec3 w=normalize(AIM-CAM),x=normalize(cross(w,vec3(0,1,0))),y=cross(x,w),ro=CAM,rd;
  if(SCN==20){ rd=w; ro=CAM+(u.x*x+u.y*y)*FOV; } else rd=normalize(w+tan(FOV*.5)*2.*(u.x*x+u.y*y));
  float clear; vec3 c=trace(ro,rd,clear); if(any(isnan(c))||any(isinf(c))) c=vec3(0);
  vec4 a=texelFetch(prev,ip,0),k=vec4(c,clear>.5?1024.:1.); o=F==0?k:a+k; // 하얀 배경은 알파에 1024씩 더해 따로 셉니다
}
