import {chart,W,H,member,population as countFor,extent} from './dist/school-design.js';
import {pilchard,randomStream} from './dist/pelagia-mesh.js';
const bridge=window.kiosk,role=new URLSearchParams(location.search).get('role')||'editor';
const editor=role!=='projector',projector=role!=='editor',tau=2*Math.PI;
document.body.className=role;
document.oncontextmenu=e=>e.preventDefault();
const root=document.getElementById('pelagia-contour-design'),$=id=>root.querySelector('#'+id);
const state={length:1,height:1,width:1,tail:1,fins:1,eye:1,size:1,cohesion:.8,species:3};
const definitions=[['length','Length',.4,2.6,1,.05],['height','Height',.35,2.8,1,.05],['width','Width',.3,3,1,.05],['tail','Tail',.2,3.1,1,.05],['fins','Fins',.25,3.4,1,.05],['eye','Eyes',.3,2.6,1,.05],['size','Fish size',.5,2.1,1,.05],['cohesion','Cohesion',0,1,.8,.05]];
const population=()=>countFor(state);
const defaults={...state};
function fill(input){
 input.style.setProperty('--value',((+input.value-input.min)/(+input.max-input.min))*100+'%');
}
for(const [k,label,min,max,start,step] of definitions){const el=document.createElement('label');el.innerHTML='<span class="lab">'+label+' <output></output></span><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+start+'" aria-label="'+label+'">';const input=el.querySelector('input'),out=el.querySelector('output');const change=()=>{fill(input);state[k]=+input.value;out.textContent=k==='cohesion'?Math.round(state[k]*100)+'%':state[k].toFixed(2)+'×';$('pf-count').textContent=population()+' fish';};input.oninput=change;change();out.textContent=k==='cohesion'?'80%':'1.00×';$('pf-shapes').appendChild(el);}
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const {triangles,geometry}=chart(pilchard());
// Project each atlas texel back onto the visible, morphed fish silhouette.
// A depth map prevents a stroke on the near flank from painting the far flank.
const pixels=W*H,texelTri=new Int16Array(pixels).fill(-1),weights=new Float32Array(pixels*2),activeTexels=[];
function raster(a,b,c,w,h,fn){
 const den=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(den)<1e-7)return;
 const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),x1=Math.min(w-1,Math.ceil(Math.max(a.x,b.x,c.x)));
 const y0=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),y1=Math.min(h-1,Math.ceil(Math.max(a.y,b.y,c.y)));
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const px=x+.5,py=y+.5,wa=((b.y-c.y)*(px-c.x)+(c.x-b.x)*(py-c.y))/den,wb=((c.y-a.y)*(px-c.x)+(a.x-c.x)*(py-c.y))/den,wc=1-wa-wb;
  if(Math.min(wa,wb,wc)>=-.002)fn(y*w+x,wa,wb,wc);
 }
}
triangles.forEach((tr,ti)=>raster(...tr,W,H,(i,a,b)=>{texelTri[i]=ti;weights[2*i]=a;weights[2*i+1]=b;}));
for(let i=0;i<pixels;i++)if(texelTri[i]>=0)activeTexels.push(i);
const canvasPaint=$('pf-paint'),paint=document.createElement('canvas');paint.width=W;paint.height=H;
const pc=paint.getContext('2d',{willReadFrequently:true});
let image=pc.createImageData(W,H),textureVersion=1,side=1,brush=38,active='#e66c44',drawing=false,last=null,undo=[];
const projX=new Float32Array(pixels),projY=new Float32Array(pixels),visible=new Uint8Array(pixels);
let mappedKey='';
function morph(v){
 const p=v.p.slice(),a=v.anchor;
 if(v.part===1){p[1]=a[1]+(p[1]-a[1])*state.tail;p[2]=a[2]+(p[2]-a[2])*state.tail;}
 else if(v.part>1)for(let k=0;k<3;k++)p[k]=a[k]+(p[k]-a[k])*state.fins;
 return [p[0]*state.width,p[1]*state.height,p[2]*state.length];
}
let fitKey,fitValue;
function paintFit(w,h){
 const key=[w,h,state.length,state.height,state.tail,state.fins].join();
 if(key===fitKey)return fitValue;fitKey=key;
 // Fit the actual rest-pose silhouette, not the texture's rectangular bounds.
 let xmax=0,ymax=0;
 for(const tr of triangles)for(const v of tr){const p=morph(v);xmax=Math.max(xmax,Math.abs(p[2]));ymax=Math.max(ymax,Math.abs(p[1]));}
 return fitValue=Math.min(.87*(w/h)/Math.max(.02,xmax),.84/Math.max(.02,ymax));
}
function ensureProjection(){
 const r=canvasPaint.getBoundingClientRect(),w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height));
 const key=[w,h,side,state.width,state.height,state.length,state.tail,state.fins].join(',');
 if(key===mappedKey)return;
 mappedKey=key;
 const fit=paintFit(w,h),k=fit*h*.5,depth=new Float32Array(w*h).fill(-Infinity);
 const screen=triangles.map(tr=>tr.map(v=>{const p=morph(v);return {x:w*.5-side*p[2]*k,y:h*.5-p[1]*k,d:side*p[0]};}));
 screen.forEach(tr=>raster(...tr,w,h,(i,a,b,c)=>{const d=tr[0].d*a+tr[1].d*b+tr[2].d*c;if(d>depth[i])depth[i]=d;}));
 for(const i of activeTexels){
  const tr=screen[texelTri[i]],a=weights[2*i],b=weights[2*i+1],c=1-a-b;
  const x=tr[0].x*a+tr[1].x*b+tr[2].x*c,y=tr[0].y*a+tr[1].y*b+tr[2].y*c,d=tr[0].d*a+tr[1].d*b+tr[2].d*c;
  projX[i]=x;projY[i]=y;
  const ix=Math.floor(x),iy=Math.floor(y);
  let front=-Infinity;
  if(ix>=0&&ix<w&&iy>=0&&iy<h)front=depth[iy*w+ix];
  // Near contour edges, a tiny tolerance covers sub-pixel geometry and seams.
  visible[i]=Number.isFinite(front)&&d>=front-.009;
 }
}
const palette=['#ed584d','#ff8c36','#ffd54b','#9cdc55','#19c398','#34c9eb','#407dea','#a279ed','#f076bf','#f8f9ec','#202436'];
function setColor(color){
 active=color;
 for(const b of root.querySelectorAll('.swatch'))b.setAttribute('aria-pressed',String(color===b.dataset.color));
}
for(const c of palette){
 const b=document.createElement('button');
 b.className='swatch';b.dataset.color=c;b.style.setProperty('--paintcolor',c);
 b.setAttribute('aria-label','Brush '+c);b.onclick=()=>setColor(c);$('pf-colors').append(b);
}
setColor(palette[0]);
const radius=$('pf-brush');
radius.oninput=()=>{brush=+radius.value;$('pf-radius').textContent=brush;fill(radius);};
radius.oninput();
for(const b of root.querySelectorAll('[data-species]'))b.onclick=()=>{
 state.species=Number(b.dataset.species);
 for(const btn of root.querySelectorAll('[data-species]'))btn.setAttribute('aria-pressed',String(btn===b));
};
for(const b of root.querySelectorAll('[data-side]'))b.onclick=()=>{
 side=Number(b.dataset.side);mappedKey='';
 for(const btn of root.querySelectorAll('[data-side]'))btn.setAttribute('aria-pressed',String(btn===b));
};
function remember(){undo.push(new Uint8ClampedArray(image.data));if(undo.length>10)undo.shift();}
function getPoint(e){const r=canvasPaint.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
function stroke(a,b){
 ensureProjection();
 const r=brush*.5,loX=Math.min(a[0],b[0])-r-1,hiX=Math.max(a[0],b[0])+r+1,loY=Math.min(a[1],b[1])-r-1,hiY=Math.max(a[1],b[1])+r+1;
 const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
 const rgb=[parseInt(active.slice(1,3),16),parseInt(active.slice(3,5),16),parseInt(active.slice(5,7),16)];
 let changed=0;
 for(const i of activeTexels){
  if(!visible[i])continue;
  const x=projX[i],y=projY[i];if(x<loX||x>hiX||y<loY||y>hiY)continue;
  const t=len>0?clamp(((x-a[0])*dx+(y-a[1])*dy)/len):0,dist=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);
  const alpha=clamp((r+.7-dist)/1.4);if(alpha<=0)continue;
  const j=4*i,old=image.data[j+3]/255,newAlpha=alpha+old*(1-alpha);
  for(let k=0;k<3;k++)image.data[j+k]=(rgb[k]*alpha+image.data[j+k]*old*(1-alpha))/newAlpha;
  image.data[j+3]=newAlpha*255;changed++;
 }
 if(changed){pc.putImageData(image,0,0);textureVersion++;}
}
const cursor=$('pf-brush-cursor');
canvasPaint.onpointerdown=e=>{if(e.button!==0||drawing)return;e.preventDefault();canvasPaint.setPointerCapture(e.pointerId);remember();drawing=e.pointerId;last=getPoint(e);stroke(last,last);};
canvasPaint.onpointermove=e=>{
 const p=getPoint(e);cursor.style.display=e.pointerType==='touch'?'none':'block';cursor.style.left=p[0]+'px';cursor.style.top=p[1]+'px';cursor.style.width=cursor.style.height=brush+'px';
 if(drawing===e.pointerId){stroke(last,p);last=p;}
};
canvasPaint.onpointerleave=()=>{cursor.style.display='none';};
canvasPaint.onpointerup=canvasPaint.onpointercancel=e=>{if(drawing!==e.pointerId)return;drawing=false;last=null;cursor.style.display='none';};
$('pf-undo').onclick=()=>{if(undo.length){image.data.set(undo.pop());pc.putImageData(image,0,0);textureVersion++;}};
$('pf-clear').onclick=()=>{remember();image.data.fill(0);pc.putImageData(image,0,0);textureVersion++;};
// Preserve Pelagia's local-space skin equations and travelling-wave locomotion.
// Render in an isolated black studio rather than the original gallery's underwater light field.
const vertexShader=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in vec2 texcoord;
layout(location=4) in vec3 anchor;
layout(location=5) in float part;
layout(location=6) in vec4 instance;
layout(location=7) in vec4 swim;
uniform vec3 shape;uniform vec2 finShape;
uniform vec3 view;uniform int still;
out vec3 L,C,N,P;
out vec2 UV;
mat3 orientation(float yaw,float pitch,float bank){
 vec3 f=vec3(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch));
 vec3 r=vec3(cos(yaw),0.,sin(yaw)),u=cross(r,f);
 return mat3(r*cos(bank)+u*sin(bank),u*cos(bank)-r*sin(bank),-f);
}
void main(){
 L=pos;C=tint;UV=texcoord;
 vec3 p=pos,n=normal;
 if(part>.5&&part<1.5){
   p=anchor+(p-anchor)*vec3(1.,finShape.x,finShape.x);
   n=normalize(n/vec3(1.,finShape.x,finShape.x));
 }else if(part>1.5){
   p=anchor+(p-anchor)*finShape.y;
 }
 p*=shape;n=normalize(n/shape);
 float theta=swim.w,span=pos.z+.48,arg=theta-span*5.6;
 float amplitude=.013+.163*span*span;
 if(still==0){p.x+=amplitude*sin(arg)*shape.x;
 p.z-=.031*span*span*sin(arg)*sin(arg)*shape.z;
 if(tint.z<.1&&abs(pos.x)>.03)p.z+=abs(pos.x)*.35*cos(2.*theta)*shape.z;}
 float slope=still==1?0.:(.326*span*sin(arg)-5.6*amplitude*cos(arg))*shape.x/shape.z;
 mat3 m=still==1?orientation(swim.x,0.,0.):orientation(swim.x+.041*sin(theta),swim.y,.17*sin(theta)+.092*sin(theta*2.)+swim.z);
 P=instance.xyz+instance.w*(m*p);N=m*normalize(vec3(n.xy,n.z-n.x*slope));
 float d=view.x-P.z,near=.15,far=60.;
 if(view.y<0.)gl_Position=vec4(P.x*(-view.y)/view.z,P.y*(-view.y),-P.z/10.,1.);
 else gl_Position=vec4(P.x*view.y/view.z,P.y*view.y,(far+near)*d/(far-near)-2.*far*near/(far-near),d);
}`;
const fragmentShader=`#version 300 es
precision highp float;
in vec3 L,C,N,P;in vec2 UV;
uniform sampler2D paintMap,flux;
uniform float species,eyeSize,cameraZ,t,waterScale;
out vec4 color;
const vec3 sun=vec3(-.46,1.,-.29);
float sat(float x){return clamp(x,0.,1.);}
vec3 solar(vec3 p){return vec3((p.xz-p.y*sun.xz)/17.,-p.y/14.);}
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 v){
 vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float filteredCaustic(vec2 st){
 vec2 dx=dFdx(st),dy=dFdy(st);
 float footprint=max(length(dx),length(dy));
 float texel=1./float(textureSize(flux,0).x);
 float level=log2(max(1.5,footprint/texel));
 return textureLod(flux,st,level).r;
}
float filteredHighlight(float ndh,float exponent,float variance){
 float power=exponent/(1.+exponent*variance);
 return pow(sat(ndh),power)*(power+2.)/(exponent+2.);
}
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 vec3 v=normalize(vec3(0.,0.,cameraZ)-P),n=normalize(N),l=normalize(sun);
 vec3 dxN=dFdx(n),dyN=dFdy(n);
 float variance=clamp(.24*(dot(dxN,dxN)+dot(dyN,dyN)),0.,1.);
 if(dot(n,v)<0.)n=-n;
 // Pelagia's original pilchard material, including the curious (glowing) states.
 float flank=smoothstep(-.51,.09,C.y);
 vec3 silver=mix(vec3(.75,.92,.95),vec3(.024,.17,.24),flank);
 vec3 gold=mix(vec3(1.,.76,.16),vec3(1.,.19,.024),flank);
 float curious=smoothstep(1.,2.,species);
 vec3 bright=mix(vec3(1.,.32,.014),vec3(.032,.86,1.),smoothstep(2.,3.,species));
 vec3 base=mix(silver,gold,smoothstep(0.,1.,species));
 if(C.z<.5)base=vec3(1.,.56,.04);
 vec4 paint=texture(paintMap,UV);
 vec3 pigment=pow(paint.rgb,vec3(2.2));
 base=mix(base,pigment,paint.a*.94);
 bright=mix(bright,pigment,paint.a*.98);
 base=mix(base,base*vec3(.095,.17,.32),curious);
 float band=abs(L.y-.039+.096*L.z*L.z);
 float aa=clamp(fwidth(band),.002,.06);
 float stripe=(1.-smoothstep(max(0.,.013-aa),.027+aa,band))*.027/(.027+aa);
 // Keep the original luminous lateral stripe and dark gill interruption.
 vec3 emission=curious*bright*(.045+1.36*smoothstep(.23,.84,C.y)+.92*(1.-C.z)+.51*stripe);
 if(abs(L.z+.07)<.039)emission*=.15;
 float eyeDist=length((L.zy-vec2(-.339,.021))*vec2(.91,1.));
 float eyeAA=clamp(fwidth(eyeDist),.0005,.016);
 float eyeMask=1.-smoothstep(.039*eyeSize-eyeAA,.039*eyeSize+eyeAA,eyeDist);
 base=mix(base,vec3(.006),eyeMask);emission*=mix(1.,.06,eyeMask);
 // Original caustic, sunlight, skylight and angular-filtered reflection equations.
 vec2 st=solar(P).xy*2.36;
 float light=filteredCaustic(st)*6.3+filteredCaustic(st.yx*1.41+.2)*2.1;
 float direct=max(0.,dot(n,l));
 vec3 skylight=mix(vec3(.028,.081,.099),vec3(.12,.31,.4),n.y*.5+.5);
 float patchiness=noise(st*2.3+sin(t*.185)*.2);
 float shaft=smoothstep(.22,.81,.35*noise(st*5.8)+.65*patchiness);
 vec3 incident=vec3(1.55,1.47,1.16)*(.33+.98*light)*(.12+1.34*shaft);
 float ndh=sat(dot(n,normalize(v+l)));
 float h=filteredHighlight(ndh,29.,variance);
 vec3 specLight=min(incident,vec3(2.3,2.2,1.9));
 float grazing=1.-smoothstep(.04,.85,sat(dot(v,n)));
 vec3 rimLight=mix(vec3(.045,.135,.19),base*.28,.48)*grazing/(1.+4.*variance);
 vec3 radiance=base*(skylight+direct*incident)+.27*(specLight*h+rimLight);
 radiance+=vec3(.49,.75,.84)*.27*filteredHighlight(dot(reflect(-v,n),normalize(vec3(-.17,.25,-.7))),5.,variance*4.);
 vec3 hdr=radiance+emission;
 // Water attenuation on the fish only; surrounding display stays completely black.
 vec3 transmission=exp(-vec3(.124,.088,.067)*max(0.,length(vec3(0.,0.,cameraZ)-P)*waterScale-3.15));
 hdr*=transmission;
 hdr=mix(vec3(dot(hdr,vec3(.25,.66,.09))),hdr,1.062);
 color=vec4(pow(film(max(vec3(0.),hdr)*.94),vec3(.49)),1.);
}`;
// Original tessellated Pelagia light-field generator, scaled to a 512px preview texture.
const fluxVS=`#version 300 es
precision highp float;
layout(location=0) in vec2 pos;
uniform float t;
out vec2 before;
void main(){
 before=pos;vec2 k=pos*6.283185;vec2 grad=vec2(0.);
 for(int i=0;i<12;i++){float f=float(i);vec2 d=round(vec2(cos(f*2.4),sin(f*2.4))*(3.+f*.86));grad+=normalize(d)*cos(dot(d,k)+t*(.61+f*.056)+f)*.011;}
 gl_Position=vec4(2.*(pos+grad)-1.,0.,1.);
}`;
const fluxFS=`#version 300 es
precision highp float;
in vec2 before;out vec4 color;
void main(){vec2 a=dFdx(before),b=dFdy(before);float f=abs(a.x*b.y-b.x*a.y)*512.*512.;color=vec4(vec3(.115*f),1.);}
`;
function createRenderer(canvas,error,isPaint=false){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,premultipliedAlpha:false});
 function fail(e){console.error(e);error.style.display='block';}
 if(!gl){fail('WebGL 2 not available');return null;}
 function compile(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
 try{
 const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,vertexShader));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,fragmentShader));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(geometry),gl.STATIC_DRAW);
 for(const [loc,size,off] of [[0,3,0],[1,3,3],[2,3,6],[3,2,9],[4,3,11],[5,1,14]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,60,off*4);}
 const instances=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,instances);gl.bufferData(gl.ARRAY_BUFFER,164*8*4,gl.DYNAMIC_DRAW);
 for(const [loc,off] of [[6,0],[7,16]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,32,off);gl.vertexAttribDivisor(loc,1);}
 const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 // A live caustic light map using Pelagia's actual wave deformation and additive flux.
 const lp=gl.createProgram();gl.attachShader(lp,compile(gl.VERTEX_SHADER,fluxVS));gl.attachShader(lp,compile(gl.FRAGMENT_SHADER,fluxFS));gl.linkProgram(lp);if(!gl.getProgramParameter(lp,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(lp));
 const lightTime=gl.getUniformLocation(lp,'t'),wave=gl.createVertexArray();gl.bindVertexArray(wave);
 const grid=[],indices=[],res=128;
 for(let i=0;i<=res;i++)for(let j=0;j<=res;j++){grid.push(i/res*1.25-.125,j/res*1.25-.125);const a=i*(res+1)+j;if(i<res&&j<res)indices.push(a,a+1,a+res+1,a+res+1,a+1,a+res+2);}
 const wb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,wb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(grid),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);
 const wi=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wi);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 const lightTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,lightTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,lightTexture,0);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Caustic framebuffer incomplete');gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 let lastLight=-1e6;
 function updateLight(t){
  if(t-lastLight<.075)return;lastLight=t;gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,512,512);gl.disable(gl.DEPTH_TEST);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.useProgram(lp);gl.uniform1f(lightTime,t);gl.bindVertexArray(wave);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,lightTexture);gl.generateMipmap(gl.TEXTURE_2D);
 }
 gl.useProgram(prog);const u={};for(const name of ['shape','finShape','view','species','eyeSize','cameraZ','paintMap','flux','t','waterScale','still'])u[name]=gl.getUniformLocation(prog,name);
 gl.uniform1i(u.paintMap,0);gl.uniform1i(u.flux,1);
 let lastVersion=-1,lastFrameKey='';
 return (data,count,cam,fov,time=0)=>{
  const r=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.6),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));
  const frameKey=[w,h,state.width,state.height,state.length,state.tail,state.fins,state.eye,state.species,textureVersion,data[4]].join(',');
  if(isPaint&&frameKey===lastFrameKey)return;lastFrameKey=frameKey;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const lightT=isPaint?4.2:time;updateLight(lightT);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DEPTH_TEST);gl.viewport(0,0,w,h);gl.clearColor(isPaint?.035:0,isPaint?.04:0,isPaint?.045:0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(prog);gl.bindVertexArray(vao);
  if(lastVersion!==textureVersion){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paint);gl.generateMipmap(gl.TEXTURE_2D);lastVersion=textureVersion;}
  gl.uniform3f(u.shape,state.width,state.height,state.length);gl.uniform2f(u.finShape,state.tail,state.fins);gl.uniform3f(u.view,cam,fov,w/h);gl.uniform1f(u.species,state.species);gl.uniform1f(u.eyeSize,state.eye);gl.uniform1f(u.cameraZ,cam);gl.uniform1f(u.t,lightT);gl.uniform1f(u.waterScale,isPaint?0.:fov<0?0.:.55);gl.uniform1i(u.still,isPaint?1:0);
  gl.bindBuffer(gl.ARRAY_BUFFER,instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,count*8));
  gl.drawArraysInstanced(gl.TRIANGLES,0,geometry.length/15,count);
 };
 }catch(e){fail(e);return null;}
}
const renderSchool=projector&&createRenderer($('pf-school'),$('pf-school-error')),renderFish=editor&&createRenderer($('pf-fish'),$('pf-fish-error')),renderPaint=editor&&createRenderer(canvasPaint,$('pf-paint-error'),true);
// A compact, independent schooling simulation for the authoring preview.
const rng=randomStream(47517),fish=[];
for(let i=0;i<164;i++){
 const a=2*Math.PI*rng(),z=2*rng()-1,r=Math.cbrt(rng()),rr=r*Math.sqrt(1-z*z);
 fish.push({x:rr*Math.cos(a)*3.7,y:r*z*1.55,z:rr*Math.sin(a)*2.35,ox:rr*Math.cos(a)*3.7,oy:r*z*1.55,oz:rr*Math.sin(a)*2.35,vx:1.13+.21*rng(),vy:.1*(rng()-.5),vz:.16*(rng()-.5),phase:rng()*tau,scale:.79+.42*rng(),yaw:Math.PI/2,pitch:0,bank:0});
}
let drag=false,yaw=Math.PI/2,lastX=0,manualUntil=0;
const one=$('pf-fish');
one.onpointerdown=e=>{e.preventDefault();one.setPointerCapture(e.pointerId);drag=true;lastX=e.clientX;};
one.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-lastX)*.012;lastX=e.clientX;manualUntil=performance.now()+4500;};
one.onpointerup=one.onpointercancel=()=>{drag=false;manualUntil=performance.now()+4500;};
const data=new Float32Array(164*8),solo=new Float32Array(8),paintPose=new Float32Array([0,0,0,1,Math.PI/2,0,0,0]),next=new Float32Array(164*3);
let prev=performance.now(),time=0;
let idle=120,lastAction=performance.now(),dirty=false,release=null,departures=null;
let initialized=false,busy=false,pulse=-Infinity,lastEdit=-Infinity,lastSent='',sentVersion=-1;
const projectedSize=()=>Math.min(state.size*1.04,1.62/extent(state));
const touch=root.querySelector('.touch'),submit=$('release');
const controls=[...root.querySelectorAll('.sliders input')];
function snapshot(withPaint){
 return {style:{...state},pixels:withPaint?new Uint8Array(image.data.buffer):null};
}
function sendEdits(now){
 if(now-lastEdit<65)return;
 const key=JSON.stringify(state);
 if(key===lastSent&&sentVersion===textureVersion)return;
 bridge.edit(snapshot(sentVersion!==textureVersion));
 sentVersion=textureVersion;lastEdit=now;lastSent=key;
}
function reset(){
 lastAction=performance.now();dirty=drawing=drag=false;
 undo.length=0;image.data.fill(0);pc.putImageData(image,0,0);textureVersion++;
 setColor(palette[0]);radius.value=38;radius.oninput();
 yaw=Math.PI/2;manualUntil=0;
 root.querySelector('[data-side="1"]').click();root.querySelector('[data-species="3"]').click();
 controls.forEach((input,i)=>{input.value=defaults[definitions[i][0]];input.oninput();});
}
$('reset').onclick=reset;
for(const name of ['pointerdown','pointermove','input'])document.addEventListener(name,e=>{
 if(!busy&&editor&&(e.buttons||name!=='pointermove')){dirty=true;lastAction=performance.now();}
});
submit.onclick=()=>{
 if(busy||drawing||submit.disabled)return;
 touch.inert=busy=submit.disabled=true;
 $('status').textContent='Preparing your school';
 bridge.submit(snapshot(true));
};
bridge?.listen(msg=>{
 if(msg.type==='initialized'){initialized=true;return;}
 if(msg.type==='status'){
  idle=msg.idle;
  touch.inert=busy=msg.busy;submit.disabled=!msg.ready||busy;
  $('status').textContent=msg.text;
  if(busy)lastAction=performance.now();
 }else if(msg.type==='design'){
  Object.assign(state,msg.style);
  if(editor){
   controls.forEach((input,i)=>{input.value=state[definitions[i][0]];input.oninput();});
   root.querySelector('[data-species="'+state.species+'"]').click();dirty=true;
  }
  if(msg.pixels){
   image.data.set(msg.pixels);pc.putImageData(image,0,0);textureVersion++;
  }
  sentVersion=textureVersion;lastSent=JSON.stringify(state);
 }else if(msg.type==='release'){
  release=msg;departures=null;
 }else if(msg.type==='reset'){
  release=departures=null;
  reset();
 }
});
for(const canvas of root.querySelectorAll('canvas'))canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();location.reload();
});
// Sort from left to right at the cue. Each member has the same crossing
// time and vertical lane on both machines, separated by the wall transit.
function swimLeft(t,n,plan){
 const aspect=$('pf-school').clientWidth/$('pf-school').clientHeight;
 if(!departures)departures=fish.slice(0,n).map(f=>({...f})).sort((a,b)=>a.x/(10.5-a.z)-b.x/(10.5-b.z));
 for(let i=0;i<n;i++){
  const f=departures[i],m=member(i,n,plan),k=i*8,half=(10.5-f.z)/2.15;
  const edge=-aspect*half,delay=.58*i/(n-1),u=Math.max(0,t-delay);
  const duration=m.leave-delay,q=Math.min(1,u/duration),turn=smooth(0,.96,u);
  const delta=-Math.PI/2-f.yaw,bank=Math.sin(turn*Math.PI);
  // Ease into the turn, accelerating to the exit. The final tangent
  // continues beyond the visible edge until even the longest tail clears.
  const span=Math.max(0,f.x-edge),speed=Math.min(2.7*span/duration,2*aspect*half*plan.speed/6.096);
  const x=mix(f.x,edge,q*q*(3-2*q))+speed*duration*q*q*(1-q);
  data[k]=x+f.vx*u*(1-q)**4-Math.max(0,t-m.leave)*Math.max(speed,2.2);
  data[k+1]=mix(f.y,(2*m.level-1)*half,smooth(0,.83,q))+.095*Math.sin(2*u+f.phase)*turn;
  data[k+2]=f.z;
  data[k+3]=projectedSize()*mix(f.scale,m.scale,turn);
  data[k+4]=f.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*turn;
  data[k+5]=mix(f.pitch,0,turn)+.09*bank;
  data[k+6]=f.bank*(1-turn)+bank*.29;
  data[k+7]=f.phase+t*(7.8+m.scale*2.2);
 }
}

function step(now){
 if(!root.isConnected)return;
 const dt=clamp((now-prev)/1000,0,.045);prev=now;time+=dt;
 const count=population(),coh=state.cohesion;
 if(renderSchool){
 const displaySize=projectedSize();
 const cx=2.2*Math.sin(time*.29),cz=1.25*Math.sin(time*.22+.5),cy=.35*Math.sin(time*.41);
 const dx=2.2*.29*Math.cos(time*.29),dz=1.25*.22*Math.cos(time*.22+.5);
 for(let i=0;i<count;i++){
  const f=fish[i];let ax=0,ay=0,az=0,alx=0,aly=0,alz=0,n=0,sx=0,sy=0,sz=0;
  const close=.68*state.size,close2=close*close;
  for(let j=0;j<count;j++)if(i!==j){let g=fish[j],x=g.x-f.x,y=g.y-f.y,z=g.z-f.z,d2=x*x+y*y+z*z;
   if(d2<4.2){ax+=x;ay+=y;az+=z;alx+=g.vx;aly+=g.vy;alz+=g.vz;n++;}
   if(d2<close2&&d2>.0001){let q=(1-Math.sqrt(d2)/close)/(d2+.04);sx-=x*q;sy-=y*q;sz-=z*q;}
  }
  const spread=1.25-.45*coh;
  let targetX=dx+(.22+.36*coh)*(cx+f.ox*spread-f.x)+Math.sin(time*.8+f.phase)*(.08+.32*(1-coh));
  let targetY=(.28+.26*coh)*(cy+f.oy*spread-f.y)+.14*Math.sin(time*.7+f.phase);
  let targetZ=dz+(.22+.36*coh)*(cz+f.oz*spread-f.z)+Math.cos(time*.9+f.phase)*(.08+.34*(1-coh));
  if(n){targetX+=coh*(ax/n*.27+alx/n*.48);targetY+=coh*(ay/n*.27+aly/n*.48);targetZ+=coh*(az/n*.27+alz/n*.48);}
  targetX+=sx*.95;targetY+=sy*.95;targetZ+=sz*.95;
  const speed=Math.hypot(targetX,targetY,targetZ),wanted=clamp(speed,.40,1.75);if(speed>.0001){targetX*=wanted/speed;targetY*=wanted/speed;targetZ*=wanted/speed;}
  const a=1-Math.exp(-dt*2.2);next[i*3]=mix(f.vx,targetX,a);next[i*3+1]=mix(f.vy,targetY,a);next[i*3+2]=mix(f.vz,targetZ,a);
 }
 for(let i=0;i<count;i++){
  const f=fish[i];f.vx=next[i*3];f.vy=next[i*3+1];f.vz=next[i*3+2];f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;
  let targetYaw=Math.atan2(f.vx,-f.vz),turn=Math.atan2(Math.sin(targetYaw-f.yaw),Math.cos(targetYaw-f.yaw));
  f.yaw+=clamp(turn,-dt*2.1,dt*2.1);f.pitch=mix(f.pitch,Math.atan2(f.vy,Math.hypot(f.vx,f.vz)),1-Math.exp(-dt*4));f.bank=mix(f.bank,clamp(turn*.19,-.35,.35),1-Math.exp(-dt*3));f.phase+=dt*(5.7+3.1*Math.hypot(f.vx,f.vy,f.vz));
  const k=i*8;data[k]=f.x;data[k+1]=f.y;data[k+2]=f.z;data[k+3]=displaySize*f.scale;data[k+4]=f.yaw;data[k+5]=f.pitch;data[k+6]=f.bank;data[k+7]=f.phase;
 }
 const elapsed=release?(Date.now()-release.start)/1000:-1;
 if(elapsed>=0)swimLeft(elapsed,count,release.plan);
 renderSchool(data,count,10.5,2.15,time);
 }
 if(renderFish){if(!drag&&now>manualUntil)yaw+=dt*.27;const len=2*Math.max(.48,.262+.292*state.tail)*state.length,hei=Math.max(.31,.39*state.tail,.34*state.fins)*state.height,wid=Math.max(.21,.3*state.fins)*state.width;solo[0]=0;solo[1]=0;solo[2]=0;solo[3]=1;solo[4]=yaw;solo[5]=.05*Math.sin(time*.7);solo[6]=0;solo[7]=time*7;const rect=one.getBoundingClientRect(),aspect=rect.width/Math.max(1,rect.height);const fit=Math.min(1.5*aspect/Math.max(len*1.11,wid*1.6),1.48/Math.max(hei,wid*.34));renderFish(solo,1,5,-fit,time);}
 if(renderPaint){const r=canvasPaint.getBoundingClientRect();paintPose[4]=side*Math.PI/2;renderPaint(paintPose,1,5,-paintFit(Math.max(1,r.width),Math.max(1,r.height)),time);}
 if(now-pulse>650){pulse=now;bridge.pulse();}
 if(initialized&&editor&&!busy){
  if(now-lastAction>idle*1000&&dirty)reset();
  sendEdits(now);
 }
 requestAnimationFrame(step);
}
if(bridge&&(!editor||(renderFish&&renderPaint))&&(!projector||renderSchool)){
 bridge.ready();
 requestAnimationFrame(step);
}else if(editor)$('status').textContent='Station unavailable';
