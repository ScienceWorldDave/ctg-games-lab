// Browser simulation only. Share the kiosk's pilchard mesh, shape deformation,
// atlas, school poses and release clock. Approximate the lighting in software.
const {sin,cos,max,min,abs}=Math;
const colours=[
 [[209,240,245],[25,97,126]],[[255,213,90],[249,115,37]],
 [[89,52,31],[255,130,26]],[[35,76,103],[48,238,255]]
];
export function previewRenderer(canvas,still,{triangles,morph,raster,state,image,W,H,version}){
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)return null;
 const vertices=new Map(),ink=image.data;
 const faces=triangles.map(tr=>tr.map(v=>{
  const key=[v.part,...v.p,v.x,v.y].join();
  if(!vertices.has(key))vertices.set(key,{v,u:v.x,t:v.y,l:v.p[1],s:v.p[2]});
  return vertices.get(key);
 }));
 const points=[...vertices.values()];
 let frame,depth,last='',shape='',previous=-Infinity;
 return (poses,count,camera,fov,time)=>{
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const ratio=min(window.devicePixelRatio||1.0,(still?1100:720)/max(rect.width,rect.height));
  const w=max(1,Math.round(rect.width*ratio)),h=max(1,Math.round(rect.height*ratio));
  const key=[w,h,JSON.stringify(state),version(),fov].join();
  if(last===key&&(still||time-previous<.026))return;
  previous=time;last=key;
  if(!frame||canvas.width!==w||canvas.height!==h){
   canvas.width=w;canvas.height=h;frame=ctx.createImageData(w,h);
   depth=new Float32Array(w*h);
  }
  const pixels=frame.data;
  pixels.fill(0);depth.fill(-Infinity);
  const next=[state.width,state.height,state.length,state.tail,state.fins].join();
  if(next!==shape){for(const p of points)p.local=morph(p.v);shape=next;}
  const [low,high]=colours[state.species],glow=state.species>=2;
  const eye=(.039*state.eye)**2;
  let A,B,C;
  function shade(i,a,b,c){
   const z=A.z*a+B.z*b+C.z*c;
   if(z<=depth[i])return;
   depth[i]=z;
   const y=A.l*a+B.l*b+C.l*c,s=A.s*a+B.s*b+C.s*c,j=i*4;
   pixels[j+3]=255;
   const ex=(s+.339)*.91,ey=y-.021;
   if(ex*ex+ey*ey<eye){
    const gleam=(ex+.011)**2+(ey-.013)**2<eye*.035?154:12;
    pixels[j]=gleam;pixels[j+1]=gleam+7;pixels[j+2]=gleam+12;return;
   }
   const u=(A.u*a+B.u*b+C.u*c)|0,v=(A.t*a+B.t*b+C.t*c)|0;
   const k=(min(H-1,max(0,v))*W+min(W-1,max(0,u)))*4,mix=ink[k+3]/255*.95;
   const fin=A.v.part!==0,side=A.v.c[1]*a+B.v.c[1]*b+C.v.c[1]*c;
   const stripe=max(0,1-abs(y-.039+.096*s*s)*34);
   const blend=fin?1:min(1,max(0,glow?(side-.09)*1.15+.59*stripe:(side+.35)*1.5));
   const brightness=A.light*a+B.light*b+C.light*c;
   const sheen=fin?0:25*stripe+max(0,brightness-1)*115;
   for(let channel=0;channel<3;channel++){
    const base=fin&&!glow?[244,172,50][channel]:low[channel]+blend*(high[channel]-low[channel]);
    pixels[j+channel]=brightness*(base+(ink[k+channel]-base)*mix)+sheen;
   }
  }
  for(let n=0;n<count;n++){
   const i=n*8,phase=poses[i+7],beat=still?0:sin(phase);
   const yaw=poses[i+4]+.041*beat,pitch=poses[i+5],bank=poses[i+6]+.17*beat+(still?0:.092*sin(phase*2));
   const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch),cb=cos(bank),sb=sin(bank);
   const size=poses[i+3];
   for(const p of points){
    let [x,y,z]=p.local;
    if(!still){
     const length=p.s+.48,wave=sin(phase-length*5.6);
     x+=(.013+.163*length*length)*wave;
     z-=.031*length*length*wave*wave*state.length;
     if(p.v.part===3)z+=abs(p.v.p[0])*.35*cos(phase*2)*state.length;
    }
    const side=x*cb-y*sb,up=x*sb+y*cb,along=up*sp+cp*z;
    p.z=poses[i+2]+size*(sy*side+cy*along);
    const scale=h*.5*(fov<0?-fov:fov/max(.15,camera-p.z));
    p.x=w*.5+scale*(poses[i]+size*(cy*side-sy*along));
    p.y=h*.5-scale*(poses[i+1]+size*(cp*up-sp*z));
    p.light=.95+.17*p.l/.17+.12*cos(p.s*14+p.l*21+(still?0:time*2))+.07*sy;
   }
   for(const face of faces){
    A=face[0];B=face[1];C=face[2];raster(A,B,C,w,h,shade);
   }
  }
  ctx.putImageData(frame,0,0);
 };
}
