// Metric world, right handed, Y up. Surface coordinates start at bottom left.
// Panel IDs follow the installed renderer. Human-facing wall numbers follow TD.
import {inside,clamp} from './game.js';
export const referenceLayout={width:7420,height:2400,surfaces:[
  {name:'CTG_Wall1',panel:3,x:0,y:0,w:3100,h:1200},
  {name:'CTG_Wall2',panel:0,x:0,y:1200,w:2924,h:1200},
  {name:'CTG_Wall3',panel:1,x:3100,y:0,w:1920,h:1200},
  {name:'CTG_Wall4',panel:2,x:3100,y:1200,w:1920,h:1200},
  {name:'CTG_Floor',panel:4,x:5020,y:0,w:2400,h:1920}
]};
export const diff=(a,b)=>a.map((v,i)=>v-b[i]);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
export const unit=a=>a.map(v=>v/Math.hypot(...a));
export const offset=(p,dir,t)=>p.map((v,i)=>v+t*dir[i]);
export const xyz=([x,z],y=0)=>[x,y,z];
export function frames(room){
  return [...room.walls.map(([a,b],i)=>({
    origin:xyz(a),right:unit(xyz(diff(b,a))),up:[0,1,0],w:room.wallLengths[i],h:room.height
  })),{origin:[0,0,room.extent[1]],right:[1,0,0],up:[0,0,-1],w:room.extent[0],h:room.extent[1]}]
  .map((s,panel)=>{
    const at=(u,v)=>offset(offset(s.origin,s.right,u*s.w),s.up,v*s.h);
    return {...s,panel,at,normal:cross(s.right,s.up),
      corners:panel===4?room.floor.map(p=>xyz(p)):[at(0,0),at(1,0),at(1,1),at(0,1)]};
  });
}
// Generalized perspective. Clip w is depth along the outward direction.
// Scale and shear are derived from the eye's perpendicular foot on the plane.
// The near clip is independent of the screen so foreground objects can project.
export function offAxis(s,eye,near=.025,far=160){
  const e=diff(eye,s.origin),d=dot(e,s.normal);
  if(d<=near)throw Error('Viewpoint is outside the projection volume');
  const f=s.normal.map(n=>-n);
  const axis=(v,size)=>v.map((k,i)=>2*d*k/size+(2*dot(e,v)/size-1)*f[i]);
  const rows=[axis(s.right,s.w),axis(s.up,s.h),f.map(n=>n*(far+near)/(far-near)),f];
  const m=new Float32Array(16);
  rows.forEach((v,j)=>{
    v.forEach((n,i)=>m[4*i+j]=n);
    m[12+j]=-dot(v,eye)-(j===2?2*near*far/(far-near):0);
  });
  return m;
}
export function perspective(eye,target,aspect,fov){
  const normal=unit(diff(eye,target)),right=unit(cross([0,1,0],normal)),up=cross(normal,right);
  const h=2*Math.tan(fov/2),w=h*aspect;
  const origin=offset(offset(offset(eye,normal,-1),right,-w/2),up,-h/2);
  return {eye,right,up,normal,w,h,origin,vp:offAxis({normal,right,up,w,h,origin},eye)};
}
export function project(m,[x,y,z]){
  const clip=i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12];
  const w=clip(3);
  return [clip(0)/w,clip(1)/w,w];
}
export const tests=['Corner 1 / 2','Corner 2 / 3','Corner 3 / 4','Wall 2 / floor'];
export const patterns=['Studio','Metre grid','Surface ID','World grid'];
export function defaults(room){
  return {x:+room.center[0].toFixed(2),y:1.54,z:+room.center[1].toFixed(2),
    spot:0,seam:0,pattern:0,radius:1.36,roughness:.29,metal:.23,light:42,ev:0,scale:.5};
}
export function readSetup(room,params){
  const state=defaults(room);
  for(const [key,min,max] of [['spot',0,1],['x',0,10],['z',0,8],['y',.35,3.5],['radius',.45,1.85],
    ['roughness',.08,1],['metal',0,1],['light',-180,180],['ev',-2,2],['pattern',0,3],['seam',0,3],['scale',.25,1]]){
    const value=Number(params.get(key));
    if(params.has(key)&&Number.isFinite(value))state[key]=clamp(value,min,max);
  }
  state.spot=Math.round(state.spot);state.seam=Math.round(state.seam);state.pattern=Math.round(state.pattern);
  if(![.25,.5,1].includes(state.scale))state.scale=.5;
  if(!inside([state.x,state.z],room,.3)){const d=defaults(room);state.x=d.x;state.z=d.z;}
  return state;
}
export const eyeOf=s=>[s.x,s.y,s.z];
export function sphere(room,s){
  return s.seam===3?[room.center[0],0,0]:xyz(room.corners[s.seam],1.84);
}
export function observer(room,s,view,controls,aspect){
  const spot=eyeOf(s),focus=sphere(room,s);
  const {yaw,pitch,zoom}=controls;
  if(view==='Eye'){
    const dir=diff(focus,spot),a=Math.atan2(dir[0],-dir[2])+yaw;
    const b=clamp(Math.atan2(dir[1],Math.hypot(dir[0],dir[2]))+pitch,-1.52,1.52);
    return perspective(spot,offset(spot,[Math.sin(a),Math.tan(b),-Math.cos(a)],1),aspect,clamp(.94*zoom,.24,1.65));
  }
  const a=[.79,-.79,-2.35,.31][s.seam]+yaw,b=clamp(.5+pitch,.055,1.5);
  const target=xyz(room.center,1.45);
  const eye=offset(target,[Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a)],22);
  const points=room.shell.flatMap(p=>[xyz(p),xyz(p,room.height)]);
  const vp=perspective(eye,target,aspect,Math.PI/2).vp;
  const span=Math.max(...points.map(p=>Math.max(...project(vp,p).slice(0,2).map(Math.abs))));
  return perspective(eye,target,aspect,2*Math.atan(span*1.13*zoom*(view==='World'?1.11:1)));
}
