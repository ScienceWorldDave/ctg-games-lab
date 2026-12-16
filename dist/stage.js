// Immutable indexed meshes. A single material program serves all five cameras.
// kind 0 = stone floor, 1 = rotunda, 2 = unit sphere, 3 = calibration.
export function studioMeshes(){
  function patch(cols,rows,point){
    const vertices=[],indices=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      vertices.push(...point(i/cols,j/rows));
      const a=j*(cols+1)+i,b=a+cols+1;
      if(i<cols&&j<rows)indices.push(a,b,a+1,b,b+1,a+1);
    }
    return {vertices,indices};
  }
  return [
    patch(1,1,(u,v)=>[5+60*(u-.5),0,4+60*(v-.5)]),
    patch(192,1,(u,v)=>[5+16*Math.sin(2*Math.PI*u),v*50-3,4+16*Math.cos(2*Math.PI*u)]),
    patch(128,80,(u,v)=>{
      const a=Math.PI*2*u,b=Math.PI*(v-.5);
      return [Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)];
    })
  ];
}
export const stageVertex=`#version 300 es
layout(location=0) in vec3 p;
uniform mat4 vp;
uniform vec4 ball;
uniform int kind;
uniform float base;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform mat4 model;
uniform mat3 normals;
out vec3 N,C;
out vec3 world;
void main(){
  world=kind==2?ball.xyz+ball.w*p:p;
  if(kind==0)world.y=base;
  N=normals*normal;C=color;
  if(kind==4)world=(model*vec4(p,1.)).xyz;
  gl_Position=vp*vec4(world,1.);
}`;
export const stageFragment=`#version 300 es
precision highp float;
precision highp int;
in vec3 world,N,C;
uniform vec3 paint;
uniform float glow;
out vec4 outColor;
uniform int kind,pattern,panel;
uniform vec4 ball;
uniform vec3 eye,lightDir;
uniform float roughness,metal,exposure,base;
uniform mat4 flatVP;
uniform vec2 span,axisScale;
const float PI=3.141592654;
float line(float x,float width){
  float aa=max(fwidth(x)*.63,.0001);
  return 1.-smoothstep(width-aa,width+aa,abs(fract(x+.5)-.5));
}
float grid(vec2 p,float width){return max(line(p.x,width),line(p.y,width));}
vec3 film(vec3 c){
  vec3 x=max(c*exposure,vec3(0));
  return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.),vec3(1./2.2));
}
// Isotropic GGX with Smith visibility and Schlick Fresnel, in linear light.
vec3 shade(vec3 n,vec3 v,vec3 l,vec3 albedo,float r,float m,vec3 power){
  vec3 h=normalize(l+v);
  float nl=max(dot(n,l),0.),nv=max(.001,dot(n,v)),nh=max(dot(n,h),0.);
  float a=r*r,a2=a*a,k=(r+1.)*(r+1.)*.125;
  float d=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*d*d);
  float visibility=.25/(mix(nl,1.,k)*mix(nv,1.,k));
  vec3 f0=mix(vec3(.04),albedo,m);
  vec3 F=f0+(1.-f0)*pow(1.-clamp(dot(h,v),0.,1.),5.);
  return ((1.-F)*(1.-m)*albedo/PI+F*D*visibility)*nl*power;
}
vec3 ceramic(vec3 n,vec3 v){
  vec2 q=vec2(atan(n.z,n.x)*10.,asin(clamp(n.y,-1.,1.))*10.)/PI;
  vec2 s=sin(PI*q);
  vec2 aa=max(fwidth(s)*.6,vec2(.001));
  float mask=.5+.5*
    clamp(s.x/aa.x,-1.,1.)*clamp(s.y/aa.y,-1.,1.);
  vec3 albedo=mix(vec3(.012,.038,.065),vec3(.88,.89,.82),mask);
  float belt=1.-smoothstep(.024,.03,abs(n.y));
  albedo=mix(albedo,vec3(1.,.29,.026),belt);
  float m=mix(metal,.65,belt),r=roughness;
  vec3 c=shade(n,v,lightDir,albedo,r,m,vec3(4.9,4.25,3.62));
  c+=shade(n,v,normalize(vec3(-.7,.23,-.65)),albedo,r,m,vec3(.46,1.65,2.85));
  float rim=pow(1.-max(0.,dot(n,v)),3.);
  c+=albedo*(.16+.12*n.y)*(1.-.6*m)+vec3(.05,.28,.43)*rim;
  vec3 ray=reflect(-v,n);
  float strip=pow(abs(sin(atan(ray.z,ray.x)*6.)),mix(95.,3.,r));
  c+=mix(vec3(.15),albedo,m)*vec3(.36,.66,.78)*strip*(1.-r)*(.45+rim)*smoothstep(-.32,.2,ray.y);
  return c;
}
vec3 floorLight(vec3 v){
  vec2 p=world.xz,delta=p-ball.xz;
  float shadeD=length(delta+lightDir.xz*max(ball.y-base,0.)*.78);
  float shadow=1.-.77*exp(-pow(shadeD/ball.w,2.)*1.13);
  float ring=length(p-vec2(5,4));
  float fine=grid(p,.007);
  vec3 c=vec3(.035,.074,.095)*(.9+.07*sin(p.x*2.+p.y*1.2));
  c+=vec3(.034,.072,.093)*fine+vec3(.014,.026,.038)*grid(4.*p,.01);
  c+=vec3(.06,.14,.19)*exp(-.12*ring);
  c+=vec3(.45,.22,.064)*(1.-smoothstep(.01,.029,abs(ring-3.15)));
  c+=vec3(.82,.29,.05)*exp(-abs(ring-3.15)*7.)*.13;
  c+=shade(vec3(0,1,0),v,lightDir,vec3(.046,.085,.1),.44,.38,vec3(2.7,2.2,1.9));
  c*=shadow;
  vec3 mirror=ball.xyz;mirror.y=2.*base-mirror.y;
  vec3 d=world-mirror;
  float falloff=length(d-v*dot(v,d))/ball.w;
  c+=vec3(.096,.16,.18)*(1.-smoothstep(.36,1.3,falloff))*max(0.,dot(v,d)/length(d));
  return c;
}
vec3 rotunda(){
  vec2 p=world.xz-vec2(5,4);
  float a=atan(p.x,p.y)/PI*24.,y=world.y-base;
  float u=fract(a),j=floor(a);
  float top=3.+2.4*(.5+.5*cos(j*2.36))+.8*sin(j*.81);
  vec3 sky=mix(vec3(.24,.51,.64),vec3(.008,.03,.063),smoothstep(-2.,9.,y));
  float arc=max(0.,dot(normalize(p),normalize(lightDir.xz)));
  sky+=vec3(.84,.46,.19)*pow(arc,12.)*exp(-abs(y-3.)*.22);
  vec3 column=vec3(.022,.058,.081)*(.9+.52*cos(u*5.)+.45*sin(j));
  column+=vec3(.05,.096,.125)*exp(-u*8.);
  column+=vec3(.042,.085,.102)*line(y*.5,.004);
  column+=vec3(.8,.37,.085)*exp(-abs(y-top+.15)*42.);
  if(mod(j,4.)==1.)column+=vec3(1.,.36,.07)*exp(-abs(u-.17)*31.)*2.;
  if(u>.84||y>top)column=sky;
  return column+vec3(.066,.15,.21)*exp(-y*.48);
}
void main(){
  vec3 v=normalize(eye-world);
  if(kind==3){
    vec2 uv=(flatVP*vec4(world,1.)).xy*.5+.5;
    vec2 p=uv*span;
    if(panel==4)p=world.xz;
    if(pattern==3){
      // Intersections of the floor lattice with each panel. Compensate for
      // shallow incidence so the width on the wall remains constant.
      float x=line(world.x,.012*axisScale.x);
      float z=panel==0?0.:line(world.z,.012*axisScale.y);
      float y=panel==4?0.:line(world.y,.009);
      vec3 ink=vec3(.038,.075,.10)+x*vec3(.10,.79,.95)+z*vec3(.98,.58,.11);
      outColor=vec4(mix(ink,vec3(.72,.81,.87),y*.8),1.);return;
    }
    vec3 colors[5]=vec3[5](vec3(.34,.74,1.),vec3(.9,.54,.95),vec3(1.,.63,.27),vec3(.43,1.,.84),vec3(.85,1.,.42));
    vec3 tint=colors[panel];
    float border=1.-smoothstep(.012,.025,min(min(p.x,p.y),min(span.x-p.x,span.y-p.y)));
    float marks=max(line(uv.x+.5,.0015),line(uv.y+.5,.0015));
    vec3 c=tint*(pattern==1?.11+.17*grid(p*4.,.012)+.47*grid(p,.007):.57);
    c=mix(c,vec3(1.),max(border,marks));
    outColor=vec4(c,1.);return;
  }
  vec3 c;
  if(kind==4){
    vec3 n=normalize(N),albedo=paint*C;
    if(dot(n,v)<0.)n=-n;
    c=albedo*(glow+.16+.1*n.y);
    c+=shade(n,v,lightDir,albedo,roughness,metal,vec3(4.9,4.25,3.62));
    c+=shade(n,v,normalize(vec3(-.7,.23,-.65)),albedo,roughness,metal,vec3(.46,1.65,2.85));
    c+=vec3(.07,.23,.34)*pow(max(0.,1.-dot(n,v)),3.);
  }
  else if(kind==2)c=ceramic(normalize(world-ball.xyz),v);
  else if(kind==1){
    if(dot(v.xz,world.xz-vec2(5,4))>0.)discard;
    c=rotunda();
  }
  else c=floorLight(v);
  outColor=vec4(film(c),1.);
}`;
export const screenVertex=`#version 300 es
layout(location=0) in vec3 p;
uniform mat4 vp,flatVP;
out vec2 uv,metric;
void main(){
  metric=p.xz;
  uv=(flatVP*vec4(p,1.)).xy*.5+.5;
  gl_Position=vp*vec4(p,1.);
}`;
export const screenFragment=`#version 300 es
precision highp float;
precision highp int;
in vec2 uv,metric;
uniform int count;
uniform vec3 spot;
uniform vec2 visitor[20];
out vec4 outColor;
uniform sampler2D atlas;
uniform vec4 region;
void main(){
  vec2 p=clamp(uv*region.zw,vec2(.5),region.zw-.5);
  outColor=texture(atlas,(region.xy+p)/vec2(textureSize(atlas,0)));
  if(spot.z>0.){
    vec2 d=abs(metric-spot.xy);
    float r=length(d);
    if(abs(r-.19)<.035||(min(d.x,d.y)<.028&&max(d.x,d.y)<.28)){
      outColor=vec4(.015,.024,.025,1.);
      if(abs(r-.19)<.014||(min(d.x,d.y)<.009&&max(d.x,d.y)<.265))outColor=vec4(.87,1.,.22,1.);
      return;
    }
  }
  for(int i=0;i<count;i++){
    float d=distance(metric,visitor[i]);
    if(d<.055||abs(d-.22)<.025)outColor=vec4(.22,.85,1.,1.);
  }
}`;
