import {turtleVertexGLSL,turtleMaterialGLSL} from './pelagia-turtle.js';
import {crabVertexGLSL,crabMaterialGLSL} from './pelagia-crabs.js';
import {whaleVertexGLSL,whaleMaterialGLSL} from './pelagia-whale.js';
import {ribbonGLSL} from './school-design.js';
// All five cameras share world-space light coordinates, the sun's depth
// map, the refracted light field and the same swimming poses.
const header=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
precision highp sampler2D;
uniform float t;
uniform vec3 eye;
uniform mat4 vp;
uniform vec2 center;
const vec3 sun=vec3(-.46,1.,-.29);
vec3 solar(vec3 p){return vec3((p.xz-p.y*sun.xz-center)/17.,-p.y/14.);}
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 v){
  vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;
export const plane=header+`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,1.,1.);
}`;

// A periodic tessellated wave field bends sunlight. Folded triangles
// add their flux to the same texels along cusp and caustic lines.
export const fluxVS=header+`
layout(location=0) in vec2 pos;
out vec2 before;
void main(){
  before=pos;
  vec2 k=pos*6.283185;
  vec2 grad=vec2(0.);
  for(int i=0;i<12;i++){
    float f=float(i);
    vec2 d=round(vec2(cos(f*2.4),sin(f*2.4))*(3.+f*.86));
    grad+=normalize(d)*cos(dot(d,k)+t*(.61+f*.056)+f)*.011;
  }
  gl_Position=vec4(2.*(pos+grad)-1.,0.,1.);
}`;
export const fluxFS=header+`
in vec2 before;out vec4 color;
void main(){
  vec2 a=dFdx(before),b=dFdy(before);
  float f=abs(a.x*b.y-b.x*a.y)*1024.*1024.;
  color=vec4(vec3(.115*f),1.);
}`;

const ray=`
uniform vec3 corner,across,rise;
vec3 direction(vec2 uv){return normalize(corner+across*uv.x+rise*uv.y-eye);}
uniform sampler2D flux;
vec2 ripple(vec2 p){
  return textureLod(flux,p*.097+vec2(t*.006,0.),3.).rg*vec2(1.,-.74)
    +vec2(noise(p*1.23+t*.32),noise(p*2.2-t*.28))*.34;
}
`;
export const sky=header+ray+`
in vec2 uv;out vec4 color;
void main(){
  vec3 d=direction(uv);
  float facing=dot(d,normalize(sun));
  float up=smoothstep(-.12,.6,d.y);
  vec3 sea=mix(vec3(.001,.018,.058),vec3(.016,.23,.37),up);
  float glint=pow(sat(facing),4.);
  sea+=glint*vec3(.044,.32,.35);
  if(d.y>.04){
    vec2 st=eye.xz+d.xz*4.8/d.y;
    vec2 w=ripple(st*.71)+ripple(st*1.74+vec2(t*.14,0.))*.46;
    float foam=smoothstep(.38,.93,w.x+w.y*.4);
    float swell=noise(st*.38+vec2(w.x,t*.16));
    float shine=pow(sat(dot(normalize(d+vec3(w.x-.38,w.y-.1,w.x-.3)),normalize(sun))),14.);
    vec3 water=sea*(.42+swell*.77+foam*1.05)+vec3(.44,.88,.91)*(foam+shine)*(1.6*glint+.11);
    sea=mix(sea,water,smoothstep(.04,.38,d.y));
  }
  color=vec4(sea,1.);
}`;

export const creatures=header+ribbonGLSL+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in float material;
layout(location=4) in vec4 instance;
layout(location=5) in vec4 swim;
layout(location=6) in float floorBias;
layout(location=7) in vec3 rest;
layout(location=8) in vec2 chart;
layout(location=9) in vec4 hinge;
layout(location=10) in float schoolIndex;
uniform vec3 schoolShape[6],schoolFins[6];
flat out int school;
out vec2 paintUV;
uniform int depthOnly,galleryView;
flat out float overhead;
uniform vec4 animal,pose;
uniform vec3 heroShape;
uniform vec3 crabWave;
uniform vec4 spine[33],paddle[78];
uniform vec2 restingYaw;
out vec3 P,N,C,L;
flat out int kind;
flat out float species;
mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
mat3 orientation(float yaw,float pitch,float bank){
  vec3 f=vec3(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch));
  vec3 r=vec3(cos(yaw),0.,sin(yaw)),u=cross(r,f);
  return mat3(r*cos(bank)+u*sin(bank),u*cos(bank)-r*sin(bank),-f);
}
vec3 flap(vec3 p){
  float span=abs(p.x)/2.86,beat=pose.w-span*1.62-p.z*.68;
  float reach=1.;
  if(heroShape.x>0.){
    reach=heroShape.x;
    p.z+=smoothstep(.62,1.36,abs(p.x))*(heroShape.y-1.)*(p.z-.45*span)+max(0.,p.z-1.67)*(heroShape.z-1.);
    p.x+=sign(p.x)*max(0.,abs(p.x)-.68)*2.86/(2.86-.68)*(reach-1.);
  }
  float arch=(1.-smoothstep(1.7,5.1,abs(animal.x-center.x+13.4)))*(1.-smoothstep(1.3,4.3,abs(animal.z-center.y)));
  float shelf=(1.-smoothstep(1.9,5.,abs(animal.x-center.x-8.7)))*(1.-smoothstep(1.5,5.,abs(animal.z-center.y)));
  float lift=(.43+.57*smoothstep(-.62,.7,animal.y))*(1.-.76*arch)*(1.-.38*shelf)*(.82+.18*smoothstep(-.58,.82,animal.y));
  p.y+=reach*lift*span*span*(1.47*sin(beat)+.19)+.041*sin(pose.w-p.z*1.6);
  p.x*=1.-.136*span*span*sq(sin(beat))*lift;
  float tail=max(p.z-1.2,0.);
  p.x+=.097*tail*sin(pose.w*.86-p.z*1.46);
  p.y+=.055*tail*sin(pose.w*.78-p.z*1.23);
  // A flexible trailing tail follows the water instead of rigidly
  // spearing the sand as the disc pitches upward during ascent.
  p.y+=tail*tan(pose.y)*.85*smoothstep(0.,.8,tail);
  return p;
}
void main(){
  school=0;paintUV=chart;kind=int(material+.5);P=pos;N=normal;C=tint;L=kind>=15?rest:pos;species=0.;overhead=0.;
  if(kind>=3&&kind<=6){
    mat3 m=orientation(pose.x,pose.y,pose.z);
    vec3 deformed=flap(pos);
    vec3 tangent=normalize(cross(normal,abs(normal.y)>.9?vec3(1,0,0):vec3(0,1,0)));
    vec3 bitangent=cross(normal,tangent);
    N=m*normalize(cross(flap(pos+tangent*.004)-deformed,flap(pos+bitangent*.004)-deformed));
    P=animal.xyz+animal.w*(m*deformed);
  }else if(kind==24||kind==25){
    ${crabVertexGLSL}
  }else if(kind==26||kind==27){
    ${whaleVertexGLSL}
  }else if(kind>=28&&kind<=34){
    ${turtleVertexGLSL}
  }else if((kind==17||kind==21||kind==23)&&dot(restingYaw,restingYaw)>.5){
    // The buried fish has fixed roll/pitch and zero swim power. Apply the
    // same fin flutter, gill motion and normal shear to its static pose.
    float x=rest.x,z=rest.z,fins=26.*t-14.*z+2.*x;
    float gill=sat(1.-abs(z+.311)*9.)*sat(.12-x)*sat(rest.y*13.);
    P.y+=.009*x*x*sin(fins)+.015*gill*sin(4.5*t);
    vec2 shear=.009*N.y*vec2(-2.*x*(sin(fins)+x*cos(fins)),14.*x*x*cos(fins));
    N.xz+=mat2(restingYaw,vec2(-restingYaw.y,restingYaw.x))*shear;
  }else if(kind==8){
    P.x+=sq(C.g)*.18*sin(1.37*t+P.x*2.+P.z*1.91);
    P.z+=sq(C.g)*.14*cos(t+P.z*2.35);
  }else if(kind==7){
    // A travelling wave grows from the shoulders into the forked tail.
    // Phase is integrated per fish so accelerating never resets the beat.
    float theta=swim.w,span=pos.z+.48,arg=theta-span*5.6;
    float amplitude=.013+.163*span*span;
    vec3 v=pos,n=normal,scale=vec3(1.);
    school=int(schoolIndex+.5);
    if(school>0){
      scale=schoolShape[school-1];
      vec3 fins=schoolFins[school-1];
      if(hinge.w>.5&&hinge.w<1.5){
        v=hinge.xyz+(v-hinge.xyz)*vec3(1.,fins.x,fins.x);
        n=normalize(n/vec3(1.,fins.x,fins.x));
      }else if(hinge.w>1.5)v=hinge.xyz+(v-hinge.xyz)*fins.y;
      v*=scale;n=normalize(n/scale);
    }
    if(school>0&&scale.z>1.){
      swimSpine(v,n,pos,scale.z,theta,vec2(0.));
    }else{
    v.x+=amplitude*sin(arg);
    v.z-=.031*span*span*sq(sin(arg))*scale.z;
    if(tint.z<.1&&abs(pos.x)>.03)v.z+=abs(pos.x)*.35*cos(2.*theta)*scale.z;
    float slope=(.326*span*sin(arg)-5.6*amplitude*cos(arg))/scale.z;
    n=normalize(vec3(n.xy,n.z-n.x*slope));
    }
    mat3 m=orientation(swim.x+.041*sin(theta),swim.y,.17*sin(theta)+.092*sin(theta*2.));
    P=instance.xyz+instance.w*(m*v);
    N=m*n;
    species=swim.z;
    if(galleryView==1&&depthOnly==0)overhead=floorBias;
  }
  // Remove the sideways parallax caused by local body height. At full
  // strength the fish is seen from above at its original projected scale.
  // All five gallery cameras see the same corrected geometry, including
  // seam-crossing fish. True world positions remain for shading/shadows;
  // world view uses the unmodified mesh.
  vec3 projected=P;
  if(overhead>0.)projected.xz-=overhead*(P.xz-eye.xz)*((P.y-instance.y)/(eye.y-instance.y));
  gl_Position=depthOnly==1?vec4(solar(P),1.):vp*vec4(projected,1.);
}`;
export const shadow=header+`void main(){}`;

export const material=header+`
in vec3 P,N,C,L;
flat in int kind;
flat in float species,overhead;
flat in int school;
in vec2 paintUV;
uniform highp sampler2DArray schoolPaint;
uniform vec3 schoolFins[6];
uniform sampler2D rock,sand,skin,flux,whaleSkin,heroPaint;
uniform vec3 heroShape;
uniform float heroFade;
uniform sampler2DShadow shade;
uniform vec4 eddy[20];
uniform int visitors;
uniform float buried,flush;
uniform vec4 dance;
out vec4 color;
float visibility(vec3 p,vec3 n){
  vec3 q=solar(p+n*.012)*.5+.5;
  if(max(abs(q.x-.5),abs(q.y-.5))>.498)return 1.;
  q.z-=.0011;
  vec2 r=vec2(.00053,.00021);
  return .25*(texture(shade,q+vec3(r,0.))+texture(shade,q-vec3(r,0.))
      +texture(shade,q+vec3(-r.y,r.x,0.))+texture(shade,q+vec3(r.y,-r.x,0.)));
}
float spot(vec2 p){
  vec2 h=floor(p),v=fract(p)-.5;
  v+=(vec2(hash(h),hash(h+3.))-.5)*.59;
  return (1.-smoothstep(.062,.13,length(v)))*smoothstep(.54,.81,hash(h+12.));
}
vec3 bump(vec3 n,float h,float amount){
  vec3 a=dFdx(P),b=dFdy(P),s=cross(b,n),r=cross(n,a);
  float det=dot(a,s);
  vec3 grad=(s*dFdx(h)+r*dFdy(h))*sign(det)/max(abs(det),.0000001);
  return normalize(n-amount*grad/(1.+length(grad)*amount*.64));
}
// Reconstruct the light using the projected pixel footprint. A small
// minimum footprint suppresses the texel-sized stair steps in focused light,
// while the derivative-based mip level tracks oblique/distant surfaces.
float filteredCaustic(vec2 st){
  vec2 dx=dFdx(st),dy=dFdy(st);
  float footprint=max(length(dx),length(dy));
  float texel=1./float(textureSize(flux,0).x);
  float level=log2(max(1.5,footprint/texel));
  return textureLod(flux,st,level).r;
}
// Approximate the angular variance across one pixel. Widen the lobe and
// reduce its peak together so small highlights do not concentrate into
// bright dots as the animals move. The pre-bump normal avoids derivatives
// of derivatives; its variance is independent of the two-sided normal flip.
float filteredHighlight(float ndh,float exponent,float variance){
  float power=exponent/(1.+exponent*variance);
  return pow(sat(ndh),power)*(power+2.)/(exponent+2.);
}
void main(){
  vec3 v=normalize((eye-P)*vec3(1.-overhead,1.,1.-overhead)),n=normalize(N),l=normalize(sun);
  vec3 dxN=dFdx(n),dyN=dFdy(n);
  float variance=clamp(.24*(dot(dxN,dxN)+dot(dyN,dyN)),0.,1.);
  bool swimmer=(kind>=3&&kind<=7)||kind>=26;
  if(dot(n,v)<0.)n=-n;
  vec3 base=C,emission=vec3(0.);
  float gloss=18.,spec=.064,ao=1.;
  if(kind==0){
    vec2 uv=P.xz*.29+vec2(.074*sin(P.z*1.34),.083*cos(P.x*1.37));
    vec3 a=texture(sand,uv).rgb;
    vec3 b=texture(sand,P.zx*.65).rgb;
    base=pow(a,vec3(2.2))*(.62+.32*b)*vec3(.28,.53,.56);
    n=bump(n,a.r,.055);
    ao=.41+.54*noise(P.xz*.74);
    vec2 ground=center+(P.xz-center)*(1.54/(1.54-P.y));
    // Only a diffuse shadow falls beneath visitors. No spinning field.
    for(int i=0;i<20;i++){
      if(i==visitors)break;
      vec2 delta=ground-eddy[i].xy;
      base*=1.-.49*exp(-3.8*dot(delta,delta))*eddy[i].z;
    }
    if(dance.w>0.){
      float r=length(ground-dance.xy);
      base*=1.-.44*exp(-.41*r*r)*dance.w;
    }
    vec2 under=P.xz-center;
    float pool=exp(-1.54*dot(under,under));
    base*=1.-.64*pool;
    emission+=pool*vec3(.094,.039,.013)*(1.+dance.z*2.);
    spec=.026;
  }else if(kind==9){
    float grain=noise(P.xz*94.);
    float growth=sin(C.y*191.+1.9*grain+.8*sin(C.x*47.));
    float rim=smoothstep(.89,1.,C.y);
    float ridge=smoothstep(.07,.96,C.z);
    float nacre=.5+.5*sin(22.*C.y+5.*dot(v,n)+2.*grain);
    base=mix(vec3(.46,.044,.025),vec3(1.,.53,.218),ridge);
    base=mix(base,vec3(1.,.78,.49),rim*.92);
    base=mix(base,mix(vec3(.71,.44,.53),vec3(.95,.79,.59),nacre),
       .76*(1.-smoothstep(.26,.81,C.y)));
    base*=.81+.21*grain+.089*growth;
    base*=1.-.8*exp(-9.1*dot(P.xz-center,P.xz-center));
    n=bump(n,grain+.22*growth,.0025);
    float wave=.5+.5*cos(6.*C.y-2.45*t);
    emission=base*(.22+.17*ridge+.15*wave+(.44+1.44*rim)*dance.z);
    emission+=vec3(.89,.27,.08)*rim*(.12+.37*ridge);
    gloss=74.;spec=.35;
  }else if(kind==10){
    float fresnel=pow(1.-sat(dot(v,n)),1.8);
    float band=.5+.5*sin(8.*dot(v,n)+n.z*2.8+t*.86);
    vec3 pearl=mix(vec3(.99,.68,.54),vec3(.25,.94,1.),band);
    base=pearl*.56;
    float glint=pow(sat(dot(n,normalize(vec3(-.48,1.,-.38)))),68.);
    emission=pearl*(.33+.28*fresnel+.15*sin(2.45*t)+.54*dance.z)
      +vec3(2.4,2.6,2.4)*glint+vec3(.17,.47,.64)*fresnel;
    gloss=123.;spec=.68;
  }else if(kind==11){
    emission=vec3(.58,.96,1.)*(1.21+.38*sin(2.45*t+C.x*4.)+2.4*dance.z);
  }else if(kind==1){
    vec3 w=pow(abs(n),vec3(4));w/=dot(w,vec3(1));
    vec3 p=P*.66;
    vec3 a=texture(rock,p.yz).rgb*w.x+texture(rock,p.zx).rgb*w.y+texture(rock,p.xy).rgb*w.z;
    base=pow(a,vec3(2.18))*C;
    ao=.45+.55*smoothstep(-1.55,-.72,P.y);
    n=bump(n,dot(a,vec3(.3,.58,.12)),.078);
  }else if(kind==8){
    base=C*C;emission=base*.047;
  }else if(kind==2){
    vec3 polyp=texture(rock,vec2(P.x+P.z,P.y-P.z)*1.44).rgb;
    base=pow(C,vec3(1.9))*(.41+1.37*polyp);
    n=bump(n,polyp.r,.018);
    emission=base*.135;
    gloss=37.;
  }else if(kind==3||kind==4){
    vec2 st=L.xz;
    float x=abs(L.x),z=L.z;
    vec3 a=texture(skin,st*.64+.32).rgb;
    float grain=a.b;
    vec3 dark=pow(a,vec3(2.05))*vec3(.51,.85,1.27)+vec3(.001,.005,.011);
    vec3 white=vec3(.52,.67,.64)*(.49+grain*1.48);
    float dorsal=smoothstep(.23,.31,x)*(1.-smoothstep(.37,.52,z+x*.47+grain*.36))
      *smoothstep(-.8,-.47,z-x*.15+grain*.33)*(1.-smoothstep(.78,1.41,x+z*.64));
    float dots=spot(st*7.1)*smoothstep(.42,1.3,x)*.68;
    float ventral=(1.-smoothstep(2.25,2.84,x))*(1.-.44*smoothstep(.64,1.37,z+.41*x))
      *(1.-spot(st*5.6)*(1.-smoothstep(.54,1.17,x))*.88);
    base=mix(dark,white,kind==3?max(dorsal,dots):ventral);
    if(kind==4){
      float line=sin(z*37.+x*6.+grain*1.7);
      base*=.68+.19*cos(5.*x)+.067*line*smoothstep(.62,1.6,x);
      base*=1.-.42*smoothstep(.75,.94,sin(z*10.-x*2.1))*smoothstep(.4,.78,x);
    }
    // Dampen high-frequency relief as the fin spans fewer screen pixels.
    n=bump(n,grain,.018*(1.-smoothstep(.006,.064,length(fwidth(st)))));
    spec=.116;gloss=35.;
  }else if(kind==5||kind==6){
    base=C*C;spec=kind==6?.34:.105;gloss=kind==6?48.:24.;
  }else if(kind==24||kind==25){
    ${crabMaterialGLSL}
  }else if(kind==26||kind==27){
    ${whaleMaterialGLSL}
  }else if(kind>=28&&kind<=34){
    ${turtleMaterialGLSL}
  }else if(kind==12){
    // Water-darkened grain and worn seams in the curved timber.
    vec2 board=vec2(P.x+.36*P.z,P.y+.45*P.z);
    float knot=noise(board*3.3);
    float grain=noise(vec2(board.x*3.,board.y*57.+knot*6.));
    base=C*C*(.57+.88*grain+.34*knot);
    n=bump(n,grain,.023);gloss=34.;spec=.13;
    emission=base*.13;
  }else if(kind==13||kind==14){
    float patina=noise(P.xy*19.+P.z*11.);
    base=C*C*(.73+.46*patina);
    if(kind==13){
      base=mix(base,vec3(.05,.23,.19),smoothstep(.78,.98,patina)*.61);
      emission=base*.34;spec=.54;gloss=53.;
    }else{gloss=37.;spec=.089;}
  }else if(kind==15||kind==22){
    // Chromatophore islands over finer papillae. Two oblique projections
    // keep the relief continuous on the steep sides of the mantle.
    vec2 a=L.xy+L.z*vec2(.61,-.77),b=L.zy+L.x*vec2(-.81,-.56);
    float w=noise(7.7*b+noise(a*15.));
    float grain=noise(a*51.+w*3.)*.55+noise(b*69.)*.45;
    float fine=1.-smoothstep(.003,.015,length(fwidth(L)));
    float pores=(noise(a*156.)+noise(b*183.)-1.)*fine;
    float m=.21*noise(8.6*a+w*2.)+.39*w+.4*grain+.118*pores;
    float lace=smoothstep(.6,.79,m);
    float flecks=smoothstep(.7,.88,grain+.22*pores);
    vec3 skinTone=mix(C,vec3(.932,.773,.582),lace*.87+flecks*.13);
    skinTone*=mix(vec3(1.07,1.11,1.15),vec3(.98,.78,.69),flush);
    base=skinTone*skinTone*(.45+.88*smoothstep(.25,.69,m)+.24*pores);
    n=bump(n,.48*m+.4*grain+.029*pores+.22*lace,.0045);
    emission=base*vec3(.247,.19,.136)*(.48+.56*sat(n.y+.63));
    spec=kind==22?.031:.152;gloss=71.;
  }else if(kind==20){
    base=C*C;emission=.114*base;spec=.13;gloss=43.;
  }else if(kind==16){
    base=C*C;emission=base*.3;spec=.56;gloss=126.;
  }else if(kind==23){
    // Flounder cornea: muted iris pigment, a dark pupil and one soft
    // water-lit specular lobe. Keep the octopus eye material separate.
    base=C*C;emission=base*.085;spec=.17;gloss=42.;
  }else if(kind==17||kind==21){
    vec2 xy=L.xz;
    float warp=noise(22.*xy);
    float islands=noise(xy*12.+warp*1.64);
    float fine=1.-smoothstep(.003,.016,length(fwidth(xy)));
    float grit=(noise(129.*xy)+.57*noise(233.*xy)-.785)*fine;
    float m=.54*islands+.29*noise(xy*48.+warp)+.17*warp+.21*grit;
    vec3 dapple=mix(vec3(.184,.152,.073),vec3(.81,.714,.466),smoothstep(.26,.78,m));
    vec3 scales=mix(C,dapple,kind==17?.52:.22);
    // Inlaid, uneven dark centres and blue-green rims on the eyed side.
    vec2 cell=xy*vec2(7.1,6.2)+vec2(.27,.22);
    vec2 id=floor(cell),jitter=vec2(hash(id),hash(id+15.))-.5;
    float r=length(fract(cell)-.5+.47*jitter)+.071*(warp-.5);
    float mask=smoothstep(.31,.65,hash(id+39.))*smoothstep(-.412,-.275,L.z)
               *(1.-smoothstep(.24,.45,L.z))*smoothstep(.002,.036,L.y);
    float aa=clamp(fwidth(r),.029,.18);
    float radius=.079+.108*hash(id+5.);
    scales=mix(scales,vec3(.571,.778,.694),mask*(1.-smoothstep(aa*.33,aa+.038,abs(r-radius))));
    scales=mix(scales,vec3(.143,.169,.108),mask*(1.-smoothstep(radius-aa,radius+aa,r)));
    float freckle=smoothstep(.64,.84,noise(xy*69.)+.31*grit);
    scales=mix(scales,vec3(.97,.878,.641),freckle*.51);
    scales*=.845+.23*warp+.394*grit;
    vec2 uv=P.xz*.29+vec2(.074*sin(P.z*1.34),.083*cos(P.x*1.37));
    vec3 grain=pow(texture(sand,uv).rgb,vec3(2.2))*vec3(.213,.40,.417);
    float cover=buried*mix(.91,.19,smoothstep(.02,.146,L.y+.093*(warp-.5)));
    base=mix(scales*scales,grain,cover);
    n=bump(n,.38*m+.072*grit+.1*freckle,.0049);
    emission=base*(1.-cover)*.128;spec=.122-.092*cover;gloss=47.;
  }else if(kind==18){
    if(dot(v,N)<0.)discard;
    float rim=1.-sat(dot(n,v));
    float glint=pow(sat(dot(n,normalize(v+l))),58.);
    float arc=smoothstep(.43,.91,rim);
    float foot=smoothstep(.39,.91,-n.y);
    color=vec4(C*(.061+.61*arc+.43*foot+2.8*glint),sat(.066+.87*arc+.34*foot+glint));
    return;
  }else if(kind==19){
    base=C*C;emission=base*.094;spec=0.;
  }else if(kind==7){
    float flank=smoothstep(-.51,.09,C.y);
    vec3 silver=mix(vec3(.75,.92,.95),vec3(.024,.17,.24),flank);
    vec3 gold=mix(vec3(1.,.76,.16),vec3(1.,.19,.024),flank);
    float curious=smoothstep(1.,2.,species);
    vec3 bright=mix(vec3(1.,.32,.014),vec3(.032,.86,1.),smoothstep(2.,3.,species));
    base=mix(silver,gold,smoothstep(0.,1.,species));
    if(C.z<.5)base=vec3(1.,.56,.04);
    float eyeScale=1.;
    if(school>0){
      vec4 paint=texture(schoolPaint,vec3(paintUV,float(school-1)));
      vec3 pigment=pow(paint.rgb,vec3(2.2));
      base=mix(base,pigment,paint.a*.94);
      bright=mix(bright,pigment,paint.a*.98);
      eyeScale=schoolFins[school-1].z;
    }
    base=mix(base,base*vec3(.095,.17,.32),curious);
    float band=abs(L.y-.039+.096*L.z*L.z);
    float aa=clamp(fwidth(band),.002,.06);
    float stripe=(1.-smoothstep(max(0.,.013-aa),.027+aa,band))*.027/(.027+aa);
    emission=curious*bright*(.045+1.36*smoothstep(.23,.84,C.y)+.92*(1.-C.z)+.51*stripe);
    
    if(length((L.zy-vec2(-.339,.021))*vec2(.91,1.))<.039*eyeScale){base=vec3(.006);emission*=.06;}
    spec=.27;gloss=29.;
  }
  float heroCoverage=0.;
  if(heroFade>0.&&hash(floor(gl_FragCoord.xy))<heroFade)discard;
  if(heroShape.x>0.){
    vec4 pigment=texture(heroPaint,paintUV);
    bool protectedPart=kind>=33||(kind==32&&C.x<130.&&abs(C.z)<4.)||
      (kind==27&&((L.z> -4.6&&C.g<.1)||L.z< -6.2||abs(L.z+5.89)<.105));
    if(!protectedPart){
      vec3 dye=pow(pigment.rgb,vec3(2.1));
      heroCoverage=pigment.a;
      base=mix(base,dye,heroCoverage);
      emission=mix(emission,.21*dye,pigment.a);
    }
  }
  vec2 st=solar(P).xy*2.36;
  float light=filteredCaustic(st)*6.3+filteredCaustic(st.yx*1.41+.2)*2.1;
  float occ=visibility(P,n);
  float direct=max(0.,dot(n,l));
  float fres=pow(1.-sat(dot(v,n)),3.);
  vec3 skylight=mix(vec3(.028,.081,.099),vec3(.12,.31,.4),n.y*.5+.5);
  float patchiness=noise(st*2.3+sin(t*.185)*.2);
  float shaft=smoothstep(.22,.81,.35*noise(st*5.8)+.65*patchiness);
  vec3 incident=vec3(1.55,1.47,1.16)*(.33+.98*light)*occ*(.12+1.34*shaft);
  if(kind==0)incident*=.58;
  if(kind==17||kind==21||kind==16||kind==23)incident=min(incident*.47,vec3(1.21));
  if(kind==15||kind==20||kind==22)incident=min(incident,vec3(kind==22?.98:2.84));
  if(kind>=12&&kind<=14)incident+=vec3(.59,.49,.35)*sat(dot(n,normalize(vec3(-.36,.71,.83))));
  if(kind==2)incident+=vec3(.73,.42,.19)*(.51+light*.46);
  if(kind==3)incident*=.76;
  if(kind>=24)incident=min(incident*.71,vec3(1.62));
  float ndh=sat(dot(n,normalize(v+l)));
  float h=swimmer||kind==23?filteredHighlight(ndh,gloss,variance):pow(ndh,gloss);
  // Limit only the reflected component of concentrated caustic light.
  // Diffuse illumination retains the same underwater pattern and colour.
  vec3 specLight=swimmer?min(incident,vec3(2.3,2.2,1.9)):incident;
  vec3 rimLight=vec3(.18,.71,.81)*fres*(.68+n.y*.45);
  if(swimmer){
    float grazing=1.-smoothstep(.04,.85,sat(dot(v,n)));
    rimLight=mix(vec3(.045,.135,.19),base*.28,.48)*grazing/(1.+4.*variance);
  }else if(kind==23)rimLight*=.1;
  vec3 radiance=base*(skylight*ao+direct*incident)+spec*(specLight*h+rimLight);
  if(kind>=3&&kind<=5){
    vec3 bounce=vec3(.26,.65,.67)*max(0.,dot(n,normalize(vec3(-.82,-.52,.21))));
    radiance+=mix(vec3(.022,.08,.105),base*.15,.35)*fres/(1.+3.*variance)+base*(vec3(.081,.21,.28)+bounce*(.44+.32*light));
    if(kind==3)radiance+=vec3(.007,.033,.067)*max(0.,n.y)*(.61+light*.35);
    vec3 rim=normalize(vec3(-.25,1.,-.4));
    radiance+=vec3(.12,.29,.35)*filteredHighlight(dot(normalize(v+rim),n),19.,variance)*(.24+.14*min(light,2.));
    if(kind==3){
      float edge=pow(sat(abs(L.x)/2.86),1.3);
      float pulse=.5+.5*cos(3.4*t-4.*abs(L.x)-L.z*1.8);
      float detail=1.-smoothstep(.03,.16,length(fwidth(L.xz*7.1)));
      emission+=(1.-heroCoverage)*edge*vec3(.046,.48,.69)*spot(L.xz*7.1)*(.29+pulse)*detail;
    }
  }
  if(kind==15||kind==20||kind==16){
    float soft=sat(.5+.5*dot(n,normalize(vec3(-.57,.63,.78))));
    radiance+=base*vec3(.395,.322,.264)*soft*soft;
    vec3 rim=normalize(vec3(-.52,.77,-.23));
    radiance+=vec3(.22,.48,.52)*pow(sat(dot(n,normalize(rim+v))),kind==16?111.:37.)*(.59+.29*light);
    radiance+=vec3(.021,.068,.083)*fres;
  }
  // Broad blue-silver reflection on the flanks. Derivative filtering
  // suppresses highlights on tiny fins without removing the body sheen.
  if(kind==7)radiance+=vec3(.49,.75,.84)*spec*filteredHighlight(dot(reflect(-v,n),normalize(vec3(-.17,.25,-.7))),5.,variance*4.);
  vec3 result=radiance+emission;
  color=vec4(any(isnan(result))?vec3(.02,.09,.12):clamp(result,0.,12.),1.);
}`;

export const motes=header+`
out float sparkle;
void main(){
  float id=float(gl_VertexID);
  vec3 r=vec3(hash(vec2(id,5)),hash(vec2(id,23)),hash(vec2(id,118)));
  vec3 p=fract(r+vec3(t*.0035,.003*t,0.))*vec3(26.,8.,26.)-vec3(13.,1.55,13.)+vec3(center.x,0,center.y);
  p.z+=.32*sin(t*.52+id);
  float d=distance(p,eye);
  sparkle=(.17+.31*sq(sin(t*1.4+id)))*smoothstep(.65,1.85,d)*(1.-smoothstep(6.,14.,d));
  gl_Position=vp*vec4(p,1.);
  gl_PointSize=clamp(19.*(.1+r.y)/d,1.,13.);
}`;
export const dust=header+`
in float sparkle;out vec4 color;
void main(){
  float a=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));
  color=vec4(vec3(.63,.94,1.)*a*sparkle,1.);
}`;

export const scatter=header+ray+`
in vec2 uv;
uniform sampler2D source,depth;
uniform vec3 forward;
uniform float waterScale;
out vec4 color;
void main(){
  vec3 d=direction(uv);
  float z=texture(depth,uv).r;
  float dist=min(36.,.08*120./(120.-z*(120.-.08))/max(.08,dot(d,forward)));
  float toward=sat(dot(d,normalize(sun)));
  float phase=.103+pow(toward,4.)*1.72;
  vec3 base=texture(source,uv).rgb;
  vec3 transmission=exp(-vec3(.124,.088,.067)*max(0.,dist*waterScale-3.15));
  vec3 fog=mix(vec3(.001,.019,.067),vec3(.006,.18,.31),smoothstep(-.32,.65,d.y));
  fog+=vec3(.009,.056,.069)*phase;
  if(z>.999999)transmission=vec3(.18,.39,.47);
  vec3 col=mix(fog,base,transmission);
  if(z<.999999){
    float ao=0.;
    vec2 px=1./vec2(textureSize(depth,0));
    for(int i=0;i<12;i++){
      float a=float(i)*2.39996;
      float r=(2.+float(i)*1.64)*min(2.,5./dist)*clamp(float(textureSize(depth,0).y)/800.,.6,1.8);
      vec2 coord=uv+px*r*vec2(sin(a),cos(a));
      float other=texture(depth,coord).r;
      float delta=dist-.08*120./(120.-other*(120.-.08))/max(.08,dot(direction(coord),forward));
      ao+=smoothstep(.023,.17,delta)*(1.-smoothstep(.32,1.6,delta));
    }
    col*=exp(-.086*ao);
  }
  // Integrate the time-varying caustic field along the physical eye ray.
  // The same light coordinates are sampled on adjacent surfaces.
  float end=min(dist,20.),sum=0.;
  vec2 s=solar(eye).xy*.43,stepUV=(d.xz-d.y*sun.xz)*(.43/17.)*end/24.;
  s+=stepUV*(.49+.02*hash(gl_FragCoord.xy));
  for(int i=0;i<24;i++){
    float v=textureLod(flux,s,4.45).r;
    sum+=max(0.,v-.113)*(.57+.43*sat((eye.y+d.y*float(i)*end/24.)*.5));
    s+=stepUV;
  }
  col+=vec3(.44,.89,.91)*sum*(end/24.)*phase*.79*waterScale;
  color=vec4(col,1.);
}`;

export const reduce=header+`
in vec2 uv;uniform sampler2D source;uniform vec2 pixel;uniform int first;
out vec4 color;
void main(){
  vec3 b=vec3(0.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
    b+=texture(source,uv+pixel*vec2(i,j)*1.37).rgb*float((2-abs(i))*(2-abs(j)))/16.;
  if(first==1)b*=smoothstep(.48,1.62,max(b.r,max(b.g,b.b)));
  color=vec4(b,1.);
}`;
export const screen=header+`
layout(location=0) in vec3 pos;out vec2 uv;
uniform vec3 origin,uAxis,vAxis;
void main(){
  uv=vec2(dot(pos-origin,uAxis),dot(pos-origin,vAxis));
  gl_Position=vp*vec4(pos,1.);
}`;
export const develop=header+`
in vec2 uv;out vec4 color;
uniform sampler2D source,halo,haze;
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec3 hdr=texture(source,uv).rgb+.35*texture(halo,uv).rgb+.52*texture(haze,uv).rgb;
  hdr=mix(vec3(dot(hdr,vec3(.25,.66,.09))),hdr,1.062);
  vec3 rgb=pow(film(max(vec3(0.),hdr)*.94),vec3(.49));
  color=vec4(rgb+(hash(gl_FragCoord.xy)-.5)/255.,1.);
}`;
