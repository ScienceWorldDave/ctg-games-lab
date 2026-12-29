// One continuous world. Fixed projection cameras share geometry, light and
// animation time. The two free cameras look straight through the clearing.
import {frames,offAxis,referenceLayout,diff,dot} from './spatial.js';
import {frustum} from './pelagia-render.js';
import {habitat,palette} from './forest-habitat.js';
import * as flora from './forest-flora.js';
import {moonlight,grain} from './forest-light.js';
import {moth,mothRig} from './forest-moth.js';
import {owl,owlRig} from './forest-owl.js';
import {stag,stagRig} from './forest-stag.js';
import {animation} from './forest-motion.js';

const header=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform mat4 vp;
uniform vec3 eye;
uniform float t;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
`;
const air=`
uniform sampler2D noiseMap;
uniform float density;
const vec3 moon=vec3(.12,.29,-1.);
vec3 mist(vec3 d){
  float gap=exp(-9.*(sq(d.x-.1)+sq(d.y-.2)))*smoothstep(.2,1.,-d.z);
  float haze=.48+.27*sin(d.x*5.+d.z*3.)+.25*sin(d.y*7.);
  float side=exp(-8.*sq(d.y-.11)-16.*sq(d.z+.19))*abs(d.x);
  float back=exp(-10.*sq(d.y-.18)-11.*sq(d.x-.36))*max(0.,d.z);
  return mix(vec3(.075,.12,.265),vec3(.15,.52,.62),haze)+
    vec3(.26,.32,.295)*gap+vec3(.29,.13,.36)*side+vec3(.15,.26,.22)*back;
}
// Shafts spread away from the moon, drifting with the needles overhead.
// Work in angular coordinates so rays meet at projection seams.
vec3 shafts(vec3 d,float distanceM){
  float h=d.y-.29;
  float u=(d.x-.12-.39*h)/max(.35,1.-1.35*h);
  float strength=exp(-4.3*u*u)*smoothstep(.36,1.,-d.z);
  vec2 uv=vec2(u*.56+t*.002,h*.025);
  float w=texture(noiseMap,uv).g;
  float ray=smoothstep(.36,.78,w)*(.43+.57*texture(noiseMap,uv*vec2(3.,1.)).r);
  return vec3(.24,.48,.58)*strength*ray*smoothstep(1.7,15.,distanceM);
}
vec3 atmosphere(vec3 col,vec3 d,float distanceM,float y){
  float height=1.+.84*exp(-2.*max(0.,y));
  float fog=1.-exp(-.055*max(0.,distanceM-4.)*height);
  return mix(col,mist(d),fog)+shafts(d,distanceM);
}
`;
const fullscreen=header+`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,1.,1.);
}`;
// Extract the forward vector, orthogonal axes and shear from either the
// fixed off-axis matrix or an ordinary symmetric perspective camera.
const skyVertex=header+`
out vec3 ray;
void main(){
  vec2 ndc=2.*vec2((gl_VertexID<<1)&2,gl_VertexID&2)-1.;
  mat4 rows=transpose(vp);
  vec3 f=rows[3].xyz;
  vec2 shift=vec2(dot(f,rows[0].xyz),dot(f,rows[1].xyz));
  vec3 r=rows[0].xyz-f*shift.x,u=rows[1].xyz-f*shift.y;
  ray=f+r*(ndc.x-shift.x)/dot(r,r)+u*(ndc.y-shift.y)/dot(u,u);
  gl_Position=vec4(ndc,1.,1.);
}`;
const sky=header+air+`
in vec3 ray;
out vec4 color;
void main(){
  vec3 d=normalize(ray);
  float r=length(d-normalize(moon));
  vec2 cloudUV=d.xy*.24+d.z*.07+vec2(.0012*t,.0);
  float cirrus=texture(noiseMap,cloudUV).g+.24*texture(noiseMap,cloudUV*4.).r;
  vec3 base=mix(mist(d),vec3(.021,.023,.105),smoothstep(.16,.94,d.y));
  base*=.78+.34*cirrus;
  float halo=.32*exp(-8.2*r)+.48*exp(-32.*r);
  float disc=1.-smoothstep(.040,.043,r);
  float maria=texture(noiseMap,d.xy*.88).g;
  base+=vec3(.68,.88,1.)*halo+disc*vec3(1.,.935,.73)*(.79+.37*maria);
  vec2 grid=(d.xy+d.z*vec2(.21,.73))*163.;
  float seed=texelFetch(noiseMap,ivec2(floor(grid))&511,0).b;
  float radius2=dot(fract(grid)-.5,fract(grid)-.5);
  float stars=step(.982,seed)*exp(-120.*radius2)*smoothstep(.15,.72,d.y);
  base+=vec3(.67,.91,1.)*stars*(.9+.3*sin(713.*seed+t));
  color=vec4(base+shafts(d,32.),1.);
}`;

const attributes=`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in float code;
out vec3 point,N,albedo;
flat out int material;
`;
const woodVertex=header+attributes+`
uniform float light[20];
flat out float awake;
flat out vec3 pigment;
const vec3 hues[8]=vec3[8](${palette.map(c=>'vec3('+c.map(x=>x.toFixed(3)).join(',')+')').join(',')});
void main(){
  int group=int(code)/64-1;
  material=int(code)&63;
  awake=group<0?0.:light[clamp(group,0,19)];
  pigment=group>=0&&group<8?hues[clamp(group,0,7)]:vec3(.17,.96,.64);
  point=position;N=normal;albedo=tint;
  if(material==2||material==3||material==6||(material>=10&&material<=12)||material==19){
    float flutter=sin(1.68*t+position.z*2.71+position.y*1.31+position.x);
    float gust=sin(.59*t+.6*position.z+.44*position.x);
    float amount=material==6?.05:material==2?.024:.011;
    point.xz+=amount*vec2(gust+.48*flutter,.53*flutter);
  }
  gl_Position=vp*vec4(point,1.);
}`;
const forest=header+air+`
in vec3 point,N,albedo;
flat in int material;
flat in float awake;
flat in vec3 pigment;
uniform vec4 hoof;
out vec4 color;

vec3 creek(vec3 p,vec3 d){
  vec2 uv=p.xz*vec2(.11,.37);
  vec3 eddies=texture(noiseMap,uv*.24+vec2(0.,-.054*t)).rgb;
  vec3 ripples=texture(noiseMap,uv+vec2(.013*t,-.097*t)+.046*eddies.gr).rgb;
  float ridge=ripples.r-.5+.59*(eddies.g-.5);
  vec3 n=normalize(vec3(.34*(eddies.r-.5),1.,ridge*.66));
  vec3 reflected=reflect(d,n);
  float glint=max(0.,dot(reflected,normalize(moon)));
  float fresnel=pow(1.-sat(dot(-d,n)),3.);
  float dark=texture(noiseMap,vec2(reflected.x*.91+reflected.z,reflected.y*.049)).g;
  vec3 surface=mix(vec3(.055,.081,.069),vec3(.122,.236,.234),.15+.71*eddies.g);
  vec3 skyLight=mist(reflected)*smoothstep(.16,.78,dark);
  surface=mix(surface,skyLight*vec3(.84,.85,.81),.14+.55*fresnel);
  float ribbon=smoothstep(.221,.41,ridge)*(.7+.4*ripples.b);
  surface+=vec3(.24,.35,.37)*(.69*ribbon+.09*sq(2.*ridge));
  return surface+vec3(.72,1.,1.)*(.16*pow(glint,24.)+.68*pow(glint,235.));
}
void main(){
  vec3 offset=point-eye;
  float dist=length(offset);
  vec3 d=offset/max(dist,.001),n=normalize(N);
  float rim=1.-min(1.,abs(dot(n,d)));
  vec3 p=point,c=albedo;
  int m=material;
  if(m==5){
    c=creek(p,d);
  }else if(m==0||m==3||m==4){
    vec2 moss=p.xz+vec2(.33,.47)*p.y;
    vec3 lo=texture(noiseMap,.16*moss).rgb;
    vec3 hi=texture(noiseMap,.74*moss+lo.rg*.013).rgb;
    float fibre=.08+lo.g*.73+hi.r*.86+.23*hi.b;
    c*=fibre;
    c+=vec3(.049,.086,.058)*smoothstep(.49,.73,lo.g)*hi.g;
    c+=vec3(.071,.116,.101)*smoothstep(.76,.94,hi.r)*rim;
    if(m==0){
      float loam=smoothstep(.38,.69,texture(noiseMap,.066*moss+.06*lo.rg).g);
      c=mix(c,c*vec3(1.19,.66,.61)+vec3(.032,.011,.005),loam);
    }
    // Soft contact shadow beneath the buck, including when grazing.
    vec2 stepXZ=(p.xz-hoof.xy)/max(.01,hoof.z);
    float lateral=dot(stepXZ,vec2(cos(hoof.w),sin(hoof.w)));
    c*=1.-.63*exp(-sq(lateral)*16.-dot(stepXZ,stepXZ)*1.8)*step(.01,hoof.z);
  }else if(m==1||m==8||m==9){
    vec2 bark=vec2(p.x+.63*p.z,p.y*.154);
    if(m==8)bark=vec2(p.x+p.z,p.y+.2*p.x);
    vec3 grain=texture(noiseMap,bark*.2).rgb;
    bark.x+=.073*grain.g+.014*grain.r;
    vec3 furrow=texture(noiseMap,bark*vec2(.46,.33)).rgb;
    float grooves=texture(noiseMap,bark*vec2(1.46,.53)).r;
    c*=.08+1.17*furrow.r+.27*grain.g+.51*grooves;
    c+=vec3(.047,.036,.029)*smoothstep(.59,.74,grooves);
    c+=vec3(.04,.155,.09)*smoothstep(.5,.76,grain.g)*furrow.g;
    c+=vec3(.037,.135,.147)*sq(rim)*furrow.r*(m==8?.12:1.);
    c+=awake*vec3(.033,.21,.185)*smoothstep(.31,.77,furrow.g);
  }else if(m==7){
    float pulse=sin(6.*p.y+2.*p.z+3.*p.x-3.*t);
    if(awake<.002)discard;
    c=mix(c,pigment*(1.88+.36*pulse)+vec3(.15,.25,.22),awake);
  }else if(m>=13&&m<=19){
    float pulse=.96+.1*sin(t*1.78+3.2*p.x+1.7*p.y+p.z);
    vec3 glow=pigment;
    if(m==16||m==17)glow=vec3(1.,.72,.39);
    if(m==15)glow=mix(glow,vec3(.87,1.,.93),.45);
    c+=glow*awake*(.52+.64*max(0.,albedo.r)+.43*rim)*pulse;
  }else if(m==20||m==21){
    c*=.84+.32*texture(noiseMap,p.xz*1.78).b;
  }else{
    float edge=sq(rim);
    c+=vec3(.033,.072,.071)*edge;
    c+=vec3(.19,.56,.38)*awake*(.14+.59*edge+.38*albedo.g);
  }
  color=vec4(atmosphere(c,d,dist*density,p.y),1.);
}`;

const animalVertex=header+attributes+owlRig+stagRig+mothRig+`
uniform vec4 animal,motion;
uniform vec3 angles;
mat2 rotatePair(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  vec3 p=position;
  N=normal;albedo=tint;material=int(code);
  if(code<40.)poseOwl(p,N,code,motion);
  else if(code<60.)poseStag(p,N,code,motion);
  else poseMoth(p,N,code,motion);
  mat2 bank=rotatePair(angles.z),pitch=rotatePair(angles.y),yaw=rotatePair(angles.x);
  p.xy=bank*p.xy;N.xy=bank*N.xy;
  p.yz=pitch*p.yz;N.yz=pitch*N.yz;
  p.xz=yaw*p.xz;N.xz=yaw*N.xz;
  point=animal.xyz+animal.w*p;
  gl_Position=vp*vec4(point,1.);
}`;
const wildlife=header+air+`
uniform float wonder;
in vec3 point,N,albedo;
flat in int material;
out vec4 color;
void main(){
  vec3 delta=point-eye,d=normalize(delta),n=normalize(N);
  if(dot(n,d)>0.)n=-n;
  float rim=pow(1.-sat(-dot(d,n)),2.7);
  float diff=sat(dot(n,vec3(.39,.71,-.58)));
  float bounce=sat(dot(n,vec3(-.56,.14,.80)));
  vec3 c=albedo*(vec3(.64,.64,.7)+vec3(.47,.52,.59)*diff+vec3(.09,.19,.18)*bounce);
  c+=vec3(.15,.45,.51)*rim*(.28+.72*diff);
  int m=material;
  if(m>=40&&m<=46){
    vec2 hair=vec2(point.x+point.z,point.y);
    float fur=texture(noiseMap,hair*vec2(.51,1.28)).r;
    c*=.82+.36*fur;
  }
  if(m==61)c=albedo*vec3(1.37,1.17,.96)*(.92+.23*rim);
  if(m==62)c=albedo*1.92;
  if(m==47)c=albedo*vec3(1.45,1.1,.78)*(.87+.57*albedo.g);
  if(m==48||m==44||m==37)c=albedo*2.5;
  if(m==36||m==38||m==39)c=albedo*1.64;
  if(m==35||m==43)c=albedo+vec3(.6,.8,1.)*pow(sat(dot(reflect(d,n),normalize(moon))),48.);
  if(m==47||m==48)c=mix(vec3(.35,.273,.19)*(.78+.56*diff),c,wonder);
  if(m==36||m==38||m==39)c=mix(vec3(.47,.399,.319)*(.56+.64*diff),c,wonder);
  color=vec4(atmosphere(c,d,length(delta)*density,point.y),1.);
}`;
const moteVertex=header+`
layout(location=0) in vec4 center;
layout(location=1) in vec3 tint;
uniform float focal;
out vec3 emission;
void main(){
  gl_Position=vp*vec4(center.xyz,1.);
  gl_PointSize=max(1.5,focal*center.w/max(.015,gl_Position.w));
  emission=tint;
}`;
const moteFragment=header+`
in vec3 emission;
out vec4 color;
void main(){
  vec2 s=2.*gl_PointCoord-1.;
  float r2=dot(s,s);
  float falloff=.24*exp(-4.*r2)+exp(-55.*r2);
  color=vec4(emission*falloff*(1.-smoothstep(.69,1.,r2)),0.);
}`;

const screen=header+`
layout(location=0) in vec3 point;
uniform vec3 origin,uAxis,vAxis;
out vec2 uv;
void main(){
  uv=vec2(dot(point-origin,uAxis),dot(point-origin,vAxis));
  gl_Position=vp*vec4(point,1.);
}`;
const reduce=header+`
uniform sampler2D source;
uniform vec2 extent;
uniform bool first;
in vec2 uv;
out vec4 color;
void main(){
  // Sample the four source pixels even when a projection has an odd edge.
  vec2 pixel=1./vec2(textureSize(source,0));
  vec2 p=uv*extent*pixel;
  vec2 lo=.5*pixel,hi=(extent-.5)*pixel;
  vec3 c=.25*(texture(source,clamp(p+lo,lo,hi)).rgb+
               texture(source,clamp(p-lo,lo,hi)).rgb+
               texture(source,clamp(p+vec2(lo.x,-lo.y),lo,hi)).rgb+
               texture(source,clamp(p+vec2(-lo.x,lo.y),lo,hi)).rgb);
  if(first)c*=smoothstep(.42,.92,max(c.r,max(c.g,c.b)));
  color=vec4(c,1.);
}`;
const develop=header+`
uniform sampler2D source,bloom,veil;
uniform vec2 extent,nearSize,farSize;
in vec2 uv;
out vec4 color;
vec3 halo(sampler2D map,vec2 size){
  vec2 pixel=1./vec2(textureSize(map,0));
  vec2 p=uv*size*pixel;
  vec2 lo=pixel*.5,hi=(size-.5)*pixel;
  vec2 stepUV=pixel*1.23;
  return .25*(texture(map,clamp(p+stepUV,lo,hi)).rgb+
              texture(map,clamp(p-stepUV,lo,hi)).rgb+
              texture(map,clamp(p+vec2(stepUV.x,-stepUV.y),lo,hi)).rgb+
              texture(map,clamp(p+vec2(-stepUV.x,stepUV.y),lo,hi)).rgb);
}
void main(){
  vec2 pixel=1./vec2(textureSize(source,0));
  vec2 p=clamp(uv*extent,vec2(.5),extent-.5)*pixel;
  vec3 c=texture(source,p).rgb+.24*halo(bloom,nearSize)+.43*halo(veil,farSize);
  // Colours are already display-referred. Roll off the glowing highlights.
  c=mix(vec3(dot(c,vec3(.22,.69,.09))),c,1.084);
  vec3 over=max(c-.79,vec3(0.));
  c=min(c,vec3(.79))+.21*over/(.21+over);
  color=vec4(c,1.);
}`;

export function forestProjection(gl,room,program,layout){
  const F=gl.FRAMEBUFFER,T=gl.TEXTURE_2D,A=gl.ARRAY_BUFFER,E=gl.ELEMENT_ARRAY_BUFFER;
  const programs={};
  for(const [name,vs,fs] of [
    ['wood',woodVertex,forest],['wildlife',animalVertex,wildlife],['sky',skyVertex,sky],
    ['motes',moteVertex,moteFragment],['reduce',fullscreen,reduce],['flat',screen,develop],['direct',fullscreen,develop]
  ]){
    const p=program(gl,vs,fs),u={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(p,i).name;
      u[name.replace('[0]','')]=gl.getUniformLocation(p,name);
    }
    programs[name]={p,u};
  }
  const eye=[room.center[0],1.54,room.center[1]];
  const cameras=frames(room).map(frame=>{
    const ref=referenceLayout.surfaces.find(a=>a.panel===frame.panel);
    const vp=offAxis(frame,eye,.08,120);
    const panel=mesh({vertices:new Float32Array(frame.corners.flat()),indices:new Uint32Array([0,1,2,0,2,3])},[3]);
    return {frame,ref,eye,vp,panel,contains:frustum(vp),name:'gpu'+ref.name.replace('CTG_',''),
      uAxis:frame.right.map(v=>v/frame.w),vAxis:frame.up.map(v=>v/frame.h)};
  });
  function buffer(target,data,hint=gl.STATIC_DRAW){
    const buf=gl.createBuffer();
    gl.bindBuffer(target,buf);gl.bufferData(target,data,hint);
    return buf;
  }
  function geometry(data,sizes=[3,3,3,1]){
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const stride=4*sizes.reduce((a,b)=>a+b,0);
    gl.bindBuffer(A,data);
    let offset=0;
    sizes.forEach((size,index)=>{
      gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride,offset);
      offset+=4*size;
    });
    return vao;
  }
  function mesh({vertices,indices},sizes){
    const vao=geometry(buffer(A,vertices),sizes);
    buffer(E,indices);
    return {vao,n:indices.length};
  }
  let stats;
  function draw(batch){
    gl.bindVertexArray(batch.vao);
    gl.drawElements(gl.TRIANGLES,batch.n,gl.UNSIGNED_INT,0);
    if(stats){stats.calls++;stats.triangles+=batch.n/3;}
  }
  function cover(){
    gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
    if(stats){stats.calls++;stats.triangles++;}
  }
  // One packed vertex buffer. At each fixed camera, omit only triangles
  // wholly outside a common clipping plane, allowing for needle movement.
  // Keep a complete index buffer only on machines with an orbit camera.
  function landscape(chunks){
    let bytes=0,n=0,biggest=0;
    for(const c of chunks){
      c.start=bytes/40;bytes+=c.vertices.byteLength;
      n+=c.indices.length;biggest=Math.max(biggest,c.vertices.length/10);
    }
    const vbo=buffer(A,bytes),list=new Uint32Array(n),flags=new Uint8Array(biggest);
    for(const {vertices:v,id,start} of chunks){
      for(let i=9;i<v.length;i+=10)v[i]+=64*(id+1);
      gl.bufferSubData(A,start*40,v);
    }
    function batch(visible){
      let k=0;
      for(const {vertices:v,indices:ids,bounds,start} of chunks){
        if(!visible){
          for(let j=0;j<ids.length;j++)list[k++]=start+ids[j];
          continue;
        }
        if(!visible(...bounds))continue;
        for(let i=0;i<v.length;i+=10)flags[i/10]=visible.mask(v[i],v[i+1],v[i+2],.096);
        for(let i=0;i<ids.length;i+=3){
          const a=ids[i],b=ids[i+1],c=ids[i+2];
          if(flags[a]&flags[b]&flags[c])continue;
          list[k++]=a+start;list[k++]=b+start;list[k++]=c+start;
        }
      }
      const vao=geometry(vbo);
      buffer(E,list.subarray(0,k));
      return {vao,n:k};
    }
    for(const camera of cameras)camera.land=batch(camera.contains);
    return layout?null:batch();
  }
  function bind(tex,unit=0){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(T,tex);
  }
  function texture(wrap=gl.CLAMP_TO_EDGE,filter=gl.LINEAR){
    const tex=gl.createTexture();bind(tex);
    gl.texParameteri(T,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(T,gl.TEXTURE_WRAP_T,wrap);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return tex;
  }
  const detail=texture(gl.REPEAT,gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(T,0,gl.RGBA,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,grain());gl.generateMipmap(T);
  const hdr=gl.getExtension('EXT_color_buffer_float');
  // Render one camera at a time into a common pyramid. Keep each panel's
  // own pixel density without allocating a depth and glow chain per wall.
  let targets=[];
  function allocate(w,h){
    if(targets[0]?.w===w&&targets[0]?.h===h)return;
    for(const {fbo,rgb,depth} of targets){
      gl.deleteFramebuffer(fbo);gl.deleteTexture(rgb);
      if(depth)gl.deleteRenderbuffer(depth);
    }
    targets=[1,2,4,8,16].map(factor=>{
      const width=Math.ceil(w/factor),height=Math.ceil(h/factor);
      const rgb=texture(),fbo=gl.createFramebuffer();
      gl.bindFramebuffer(F,fbo);
      gl.texStorage2D(T,1,hdr?gl.RGBA16F:gl.RGBA8,width,height);
      gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,rgb,0);
      let depth;
      if(factor===1){
        depth=gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
        gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
        gl.framebufferRenderbuffer(F,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
        gl.bindRenderbuffer(gl.RENDERBUFFER,null);
      }
      if(gl.checkFramebufferStatus(F)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Forest framebuffer allocation failed');
      return {fbo,rgb,depth,w:width,h:height,factor};
    });
  }
  function select(target,w,h){
    target.width=Math.ceil(w/target.factor);target.height=Math.ceil(h/target.factor);
    gl.bindFramebuffer(F,target.fbo);gl.viewport(0,0,target.width,target.height);
  }
  let animate,full,animalMeshes,dust;
  function build(game){
    const scene=moonlight(habitat(game.forest,flora,false));
    animate=animation(scene);
    full=landscape(scene.chunks);
    scene.chunks.length=0;
    animalMeshes={moth:mesh(moth()),stag:mesh(stag()),owl:mesh(owl())};
    const data=buffer(A,4*7*16384,gl.DYNAMIC_DRAW);
    dust={data,vao:geometry(data,[4,3])};
  }
  return function project(game,players,settings,view,drawPeople,profile){
    const {eye:observer,vp,w,h,flat,world,inside}=view;
    const direct=!!(world||inside);
    if(!animate)build(game);
    const phase=profile?.cpu.now(),{animals,points,count,lights}=animate(game,players,settings);
    const deer=animals.find(a=>a.kind==='stag');
    stats=profile?.draws;
    profile?.cpu.end('forestMotion',phase);
    profile?.timer.begin('gpuUpload');
    gl.bindBuffer(A,dust.data);
    if(count)gl.bufferSubData(A,0,points,0,count*7);
    if(stats)stats.bytes+=count*28;
    profile?.timer.end();
    const views=direct?[{eye:observer,vp,land:full,width:w,height:h}]:cameras;
    if(!direct)for(const c of cameras){
      c.rect=flat?.find(r=>r.panel===c.frame.panel);
      c.width=c.rect?.viewport[2]??Math.round(c.ref.w*.62);
      c.height=c.rect?.viewport[3]??Math.round(c.ref.h*.62);
    }
    allocate(Math.max(...views.map(c=>c.width)),Math.max(...views.map(c=>c.height)));
    const [scene,,bloom,,veil]=targets;
    gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);
    gl.bindFramebuffer(F,null);gl.viewport(0,0,w,h);
    if(flat||direct)gl.clearColor(0,0,0,1);else gl.clearColor(.023,.037,.063,1);
    gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    bind(detail,3);
    const drawVisitors=!flat&&!game.forest.hidePeople;
    const density=world?Math.min(1,6/world.radius):1;
    function use(name,c){
      const {p,u}=programs[name];gl.useProgram(p);
      if(u.t)gl.uniform1f(u.t,game.time);
      if(u.vp)gl.uniformMatrix4fv(u.vp,false,c.vp);
      if(u.eye)gl.uniform3fv(u.eye,c.eye);
      if(u.density)gl.uniform1f(u.density,density);
      if(u.noiseMap)gl.uniform1i(u.noiseMap,3);
      return u;
    }
    for(const cam of views){
      const {frame,rect,width,height}=cam;
      if(!direct&&!flat&&frame.panel!==4&&dot(diff(observer,frame.origin),frame.normal)<0)continue;
      profile?.timer.begin(rect?cam.name:'gpuView');
      select(scene,width,height);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      let u=use('wildlife',cam);
      gl.uniform1f(u.wonder,Math.max(lights[3],lights[4]));
      for(const a of animals){
        if(cam.contains&&!cam.contains(...a.p,(a.kind==='stag'?2.5:a.kind==='moth'?.14:.68)*a.size))continue;
        gl.uniform4f(u.animal,...a.p,a.size);
        gl.uniform3f(u.angles,a.yaw,a.pitch,a.bank);
        gl.uniform4fv(u.motion,a.motion);
        if(a.kind==='stag')gl.uniform4fv(u.stagJoints,a.motion.joints);
        draw(animalMeshes[a.kind]);
      }
      u=use('wood',cam);
      gl.uniform1fv(u.light,lights);
      if(deer)gl.uniform4f(u.hoof,deer.p[0],deer.p[2],deer.size,deer.yaw);
      draw(cam.land);
      if(direct&&drawVisitors)drawPeople(players,vp);
      gl.depthMask(false);gl.depthFunc(gl.LEQUAL);use('sky',cam);cover();
      gl.depthFunc(gl.LESS);
      if(count){
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
        u=use('motes',cam);
        const m=cam.vp,shear=m[1]*m[3]+m[5]*m[7]+m[9]*m[11];
        gl.uniform1f(u.focal,height*Math.sqrt(m[1]**2+m[5]**2+m[9]**2-shear**2));
        gl.bindVertexArray(dust.vao);gl.drawArrays(gl.POINTS,0,count);
        if(stats){stats.calls++;stats.transparent++;}
        gl.disable(gl.BLEND);
      }
      gl.depthMask(true);gl.disable(gl.DEPTH_TEST);
      u=use('reduce');gl.uniform1i(u.source,0);
      for(let i=1;i<targets.length;i++){
        const source=targets[i-1];
        select(targets[i],width,height);
        gl.uniform1i(u.first,i===1?1:0);
        gl.uniform2f(u.extent,source.width,source.height);
        bind(source.rgb);cover();
      }
      profile?.timer.end();profile?.timer.begin('gpuComposite');
      gl.bindFramebuffer(F,null);
      if(rect)gl.viewport(...rect.viewport);else gl.viewport(0,0,w,h);
      if(direct)u=use('direct');
      else{
        if(!rect)gl.enable(gl.DEPTH_TEST);
        u=use('flat',rect??view);
        gl.uniform3fv(u.origin,frame.origin);
        gl.uniform3fv(u.uAxis,cam.uAxis);gl.uniform3fv(u.vAxis,cam.vAxis);
      }
      bind(scene.rgb);gl.uniform1i(u.source,0);gl.uniform2f(u.extent,width,height);
      bind(bloom.rgb,1);gl.uniform1i(u.bloom,1);gl.uniform2f(u.nearSize,bloom.width,bloom.height);
      bind(veil.rgb,2);gl.uniform1i(u.veil,2);gl.uniform2f(u.farSize,veil.width,veil.height);
      if(direct)cover();else draw(cam.panel);
      profile?.timer.end();
    }
    if(!direct&&drawVisitors)drawPeople(players,vp);
    if(!flat)gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0,0,w,h);
    gl.bindVertexArray(null);gl.bindBuffer(A,null);
    gl.activeTexture(gl.TEXTURE0);
  };
}
