const shared=`
precision highp float;
precision highp int;
uniform float time,charge,releaseSeed,wave,mirror;
uniform vec3 eye,heart,flow;
uniform float ascent;
uniform vec2 direction;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  return .55*noise(p)+.27*noise(p*2.13)+.125*noise(p*4.39)+.055*noise(p*9.86);
}
`;
export const treeVertex=`#version 300 es
`+shared+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 coord;
layout(location=3) in vec3 data;
uniform mat4 vp;
uniform float pixels;
out vec3 P,N;
out vec2 uv;
out float tone;
flat out int kind;
void main(){
  P=pos;N=normal;uv=coord;tone=data.y;
  kind=int(data.x+.5);
  if(data.z>0.){
    vec2 facing=vec2(sin(data.z),cos(data.z));
    float side=dot(facing,vec2(direction.y,-direction.x));
    float opening=charge*smoothstep(.05,.86,dot(facing,direction));
    float arch=smoothstep(.4,1.46,P.y)*(1.-smoothstep(1.74,2.87,P.y));
    vec2 lateral=vec2(direction.y,-direction.x);
    P.xz+=opening*arch*(lateral*(.71*tanh(side*7.)-.44*side)+.17*direction);
  }
  if(kind==1||kind==6||(kind==4&&pos.y>1.)){
    float wind=sin(time*1.15+pos.x+pos.z*1.3);
    P.x+=.057*wind;P.y+=.032*cos(time*1.8+pos.z*2.+pos.x);
    if(kind==1)P.y+=uv.y*(.042*sin(time*3.+pos.x*3.+tone)+charge*.06);
  }
  if(kind==10){
    float spread=uv.y*uv.y*releaseSeed;
    P.xz+=vec2(sin(tone),cos(tone))*spread*.34;
    P.y-=spread*.39;
  }
  if(kind==5||kind==8||kind==10){
    float a=time*1.1+pos.y*2.;
    P.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*P.xz;
    P*=.82+charge*.18+.05*sin(time*3.);
    P+=heart;
  }
  if(kind==9){
    P+=vec3(sin(time*.52+tone*60.),sin(time*.64+uv.y*40.),cos(time*.36+pos.x))*.26;
    if(uv.x<.32){
      float t=fract(uv.y+time*.14);
      float angle=18.*t+tone*6.28+time;
      vec3 swirl=vec3(sin(angle),0,cos(angle))*(.2+t*3.1);
      swirl.y=t*4.3;
      P=mix(P,mix(heart,vec3(0,1.6,0),sqrt(t))+swirl,releaseSeed);
    }
  }
  if(kind==9&&wave>3.8){
    float spread=smoothstep(3.8,8.8,wave);
    float angle=uv.x*6.283;
    vec3 burst=vec3(sin(angle),tone*1.8-.35,cos(angle))*(.15+uv.y*5.)*spread;
    burst.y-=spread*spread*3.;
    P=mix(P,vec3(0,5.55,0)+burst,smoothstep(3.8,5.,wave)*charge);
  }
  if(kind==13){
    P.x+=.053*sin(26.*uv.x+time*4.);
    P.y+=.035*cos(38.*uv.x+time*2.);
  }
  gl_Position=vp*vec4(P.x,P.y*mirror,P.z,1);
  gl_PointSize=clamp(pixels*(kind==13 ? .016+.05*uv.x : .02+.047*tone)/max(.1,gl_Position.w),1.,48.);
}
`;
export const treeFragment=`#version 300 es
`+shared+`
in vec3 P,N;
in vec2 uv;
in float tone;
flat in int kind;
out vec4 color;
void main(){
  if(P.y<0.)discard;
  vec3 V=normalize(eye-P),n=normalize(N);
  float d=distance(heart,P),pulse=exp(-4.*abs(length(P-vec3(0,1.6,0))-wave));
  float lit=charge*smoothstep(.0,1.,charge*2.2-.23*P.y);
  if(kind==1||kind==6)lit*=.16+.84*smoothstep(0.,1.6,wave-length(P-vec3(0,1.6,0))+1.);
  vec3 amber=vec3(1.,.49,.125),mint=vec3(.26,1.,.84);
  vec3 key=normalize(vec3(-.65,.64,-.4));
  vec3 c;
  float rim=pow(1.-abs(dot(n,V)),3.);
  float sun=max(0.,dot(key,n));
  float fire=(.22+.8*charge)*(.26+.74*max(0.,dot(normalize(heart-P),n)))/(d*d+.17);
  if(kind==9){
    float r=length(gl_PointCoord-.5)*2.;
    float glow=pow(max(0.,1.-r),2.)*(.5+.5*sin(tone*65.+time*2.));
    color=vec4(mix(mint,amber,step(.5,tone))*glow*(2.+smoothstep(3.8,5.,wave)*3.*charge),1.);return;
  }
  if(kind==11||kind==12||kind==13){
    // uv.y runs from the remote visitor to the heart, along the wood.
    float t=flow[int(tone+.5)];
    float front=(t-.15)/1.35;
    float behind=front-uv.y;
    float litPath=smoothstep(-.035,.015,behind);
    float crest=exp(-abs(behind)*24.);
    float train=pow(.5+.5*cos(18.*behind),6.)*litPath;
    float energy=litPath*(.19+.09*sin(time*3.-uv.y*19.))+train*.54+crest;
    if(kind==13){
      float r=length(gl_PointCoord-.5)*2.;
      float flicker=.5+.5*sin(uv.x*112.+time*5.);
      color=vec4(vec3(1.,.72,.23)*pow(max(0.,1.-r),2.)*flicker*(crest*5.+train*2.5+litPath*.36),1.);
      return;
    }
    vec2 bark=vec2(uv.x*19.,uv.y*23.);
    bark.x+=noise(bark*.31)*3.+sin(uv.y*27.+tone)*.6;
    float grain=fbm(bark*vec2(1.5,1.));
    float ridge=smoothstep(.28,.73,grain);
    c=mix(vec3(.046,.029,.04),vec3(.48,.235,.12),ridge)*(.45+.54*sun+.3*n.y);
    c+=mint*(.14*rim+.11*ridge+.12*sun*sun);
    c+=amber*energy*(.24+.55*ridge)+vec3(1.,.88,.42)*crest;
    if(kind==12)c=mix(mint,amber,litPath)*(.43+energy*1.22);
    float foot=smoothstep(.938,1.,uv.y);
    c+=foot*vec3(.18,.065,.017)*(.45+ridge)*(.5+fire);
    color=vec4(c,1.);
    return;
  }
  if(kind==0){
    vec2 st=uv*vec2(24.,1.95);
    st.x+=2.8*noise(st*.31)+.4*sin(st.y*2.+tone*6.);
    float creases=fbm(st*vec2(4.,2.5));
    st.x+=.46*creases;
    float grain=fbm(st*vec2(7.,5.4));
    float ridge=fbm(st+grain*.38);
    float v=smoothstep(.24,.79,ridge)*.56+.32*grain+.12*creases;
    vec3 albedo=mix(vec3(.072,.046,.06),vec3(.62,.32,.15),v);
    float cavity=smoothstep(.12,.68,v);
    float streak=smoothstep(.66,.78,grain)*smoothstep(.45,.71,ridge);
    c=albedo*(vec3(.39,.51,.68)+sun*vec3(.73,1.22,1.43)+fire*amber*1.6);
    c+=vec3(.12,.55,.64)*(sun*sun*.56+rim*.44)*cavity;
    c+=amber*(lit+pulse)*streak;
    c*=(.44+.64*cavity)*(.64+.56*creases);
    c+=vec3(.07,.15,.125)*smoothstep(.63,.81,creases)*smoothstep(.2,.8,n.y);
  }else if(kind==1||kind==6){
    float tip=smoothstep(.0,1.,uv.y);
    float cluster=sin(P.x*3.+P.z*2.)*.08+.11*sin(P.y*4.-P.x);
    float v=clamp(.16+.54*tone+.14*tip+cluster+.16*n.y+.18*sun,0.,1.);
    vec3 cool=mix(vec3(.012,.069,.117),vec3(.025,.49,.48),v);
    cool=mix(cool,vec3(.55,1.,.83),smoothstep(.62,1.,v));
    vec3 warm=mix(vec3(.25,.044,.13),vec3(1.,.42,.12),v);
    warm=mix(warm,vec3(1.,.94,.5),smoothstep(.62,1.,v));
    c=mix(cool,warm,lit)*(.55+.42*tip+.36*sun+.2*rim);
    c+=pulse*amber*.91;
    if(kind==6)c=mix(mint,amber,lit)*(.21+.67*tone);
  }else if(kind==2){
    float f=fbm(P.xz*14.+P.y*10.);
    c=mix(vec3(.077,.09,.15),vec3(.12,.33,.25),smoothstep(.39,.7,n.y+f-.65));
    c*=(.5+sun*.8+fire)*(.34+f);
    c+=vec3(.21,.6,.73)*rim*.25;
  }else if(kind==3){
    c=mix(vec3(.013,.052,.093),vec3(.12,.55,.35),tone*uv.y);
    c*=.72+.6*sun+fire;
  }else if(kind==4){
    c=mix(vec3(.79,.55,1.),vec3(.4,1.,.86),tone);
    c=mix(c,amber,lit)*(.45+uv.y*.6+lit*.4);
  }else if(kind==5){
    c=mix(vec3(1.,.96,.67),vec3(1.,.52,.12),rim);
    c+=.2*sin(uv.y*28.+time*3.+sin(uv.x*31.));
  }else if(kind==10){
    float vein=pow(.5+.5*cos(uv.x*22.+uv.y*4.),7.);
    c=mix(vec3(.075,.018,.086),vec3(.95,.19,.043),uv.y);
    c+=amber*(.25*vein+.49*smoothstep(.72,1.,abs(uv.x))+.62*pow(uv.y,6.));
  }else if(kind==8){
    c=mix(vec3(.5,.12,.01),vec3(1.,.86,.36),.35+rim*.48+.24*sin(uv.y*15.-time*3.));
  }else{
    float sap=.5+.5*sin(uv.y*6.+time*3.+tone*3.);
    c=amber*(.21+sap*.37+lit*.62+pulse*.74);
  }
  if((kind==0||kind==7)&&ascent>0.){
    float h=.58+ascent*1.21;
    float streak=.5+.5*cos(uv.x*19.+P.y*3.+tone*8.);
    c+=vec3(1.,.57,.14)*exp(-abs(P.y-h)*5.4)*(.63+streak)*smoothstep(0.,.1,ascent)
      *(1.-smoothstep(0.,.75,wave))*(1.-smoothstep(.75,1.45,length(P.xz)));
  }
  float mist=smoothstep(8.,22.,distance(eye,P));
  color=vec4(mix(c,vec3(.044,.17,.22),mist*.6),1.);
}`;
export const screenVertex=`#version 300 es
out vec2 tex;
void main(){
  tex=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(tex*2.-1.,0,1);
}`;
export const lakeFragment=`#version 300 es
`+shared+`
in vec2 tex;
out vec4 color;
uniform vec3 forward,right,up;
uniform sampler2D reflection,waterField;
uniform float water;
vec3 sky(vec3 ray){
  vec2 coord=ray.xy;
  float h=ray.y;
  vec2 plane=ray.xz*5.+eye.xz*.035;
  float cloud=fbm(plane+vec2(time*.012,3.*h));
  vec3 c=mix(vec3(.135,.37,.43),vec3(.006,.021,.074),smoothstep(-.04,.42,h));
  c+=vec3(.15,.47,.48)*smoothstep(.45,.83,cloud)*smoothstep(.1,.45,h);
  vec2 stars=vec2(atan(ray.x,ray.z),asin(h))*235.;
  c+=smoothstep(.988,.999,hash(floor(stars)))*max(0.,1.-length(fract(stars)-.5)*2.)*smoothstep(.08,.35,h);
  float moon=distance(ray,normalize(vec3(-.54,.37,-1.)));
  c+=vec3(.46,.74,.83)*(.55*exp(-5.*moon)+.62*(1.-smoothstep(.066,.067,moon)));
  for(int i=0;i<4;i++){
    float layer=float(i);
    float ridge=fbm(plane*(.8+.19*layer)+layer*87.+eye.xz*.026*layer);
    float height=.034+(.47-layer*.094)*ridge*ridge-.018*layer;
    height+=.012*noise(plane*70.+layer);
    vec3 rock=mix(vec3(.096,.25,.34),vec3(.009,.031,.083),layer*.31);
    c=mix(c,rock+vec3(.07,.15,.16)*exp(-22.*abs(h)),1.-smoothstep(height-.002,height+.002,h));
  }
  c+=vec3(.045,.135,.135)*exp(-60.*abs(h))*(.25+cloud);
  return c;
}
void main(){
  vec3 ray=normalize(forward+right*(tex.x*2.-1.)+up*(tex.y*2.-1.));
  vec3 c=sky(vec3(ray.x,abs(ray.y),ray.z));
  if(ray.y<0.){
    vec2 p=eye.xz-ray.xz*eye.y/ray.y;
    vec2 slope=vec2(0.);
    if(water>.5){
      vec2 eddy=vec2(noise(p*1.3+time*.43),noise(p*2.7-time*.79));
      vec4 field=texture(waterField,tex+.0032*(eddy-.5));
      slope=field.xy-field.zw;
      p+=.22*slope;
    }
    float radius=length(p),dist=length(eye.xz-p);
    float f=fbm(p*vec2(8.,36.)+vec2(.12,.9)*time);
    float rip=sin(radius*25.-time*2.7+f*6.);
    float wavelet=exp(-abs(radius-wave)*2.);
    vec2 shift=vec2(.012*(f-.5),(.012+wavelet*.019)*rip+.045*(f-.5));
    vec4 refl=texture(reflection,clamp(tex+shift*smoothstep(0.,3.,dist)+.024*slope,.001,.999));
    vec3 base=mix(vec3(.008,.024,.057),c*.62,smoothstep(1.,28.,dist));
    c=mix(base,refl.rgb*.68,refl.a);
    c+=vec3(.036,.16,.16)*smoothstep(.61,.8,f);
    c+=vec3(.23,.78,.71)*(.12+.88*wavelet)*max(0.,rip)*exp(-.28*radius);
    float path=distance(p,eye.xz)*18.-time*3.;
    if(water<.5)c+=vec3(.06,.18,.17)*max(0.,sin(path+f*3.))*exp(-dist*1.45);
    float strength=length(slope);
    float glint=max(0.,dot(slope,vec2(-.56,.83)));
    c*=1.-.55*min(1.,strength);
    c+=vec3(.11,.81,.87)*strength*(.75+f)+vec3(.71,1.,.88)*glint*1.5;
    c=mix(c,base,smoothstep(35.,90.,dist));
  }
  color=vec4(c,1.);
}`;
export const finishFragment=`#version 300 es
`+shared+`
in vec2 tex;
out vec4 color;
uniform sampler2D frame;
uniform vec3 seedScreen;
uniform vec2 aspect;
void main(){
  vec3 c=texture(frame,tex).rgb;
  vec3 bloom=vec3(0);
  for(int i=2;i<7;i++){
    float level=float(i);
    vec2 stepUV=exp2(level)*.48/vec2(textureSize(frame,0));
    vec3 b=textureLod(frame,tex+stepUV,level).rgb+textureLod(frame,tex-stepUV,level).rgb
      +textureLod(frame,tex+stepUV*vec2(-1.,1.),level).rgb+textureLod(frame,tex+stepUV*vec2(-1.,1.),level).rgb;
    bloom+=max(vec3(0.),b*.25-.25)*.16;
  }
  float d=length((tex-seedScreen.xy)*aspect);
  float glare=exp(-d*seedScreen.z*3.)*.45+exp(-d*seedScreen.z*1.4)*.17;
  c+=bloom+vec3(1.,.45,.08)*glare;
  c*=1.-.40*dot(tex-.5,tex-.5);
  c=1.-exp(-c*1.42);
  c=pow(c,vec3(1.09,1.04,1.02));
  c+=(hash(gl_FragCoord.xy)-.5)*.014;
  color=vec4(c,1.);
}`;
