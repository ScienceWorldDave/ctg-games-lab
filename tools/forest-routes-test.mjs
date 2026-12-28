import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGallery,createGame,inside,rayHit,unit,sub} from '../dist/game.js';
import {anchors} from '../dist/forest-habitat.js';
import {animalsAt,mothFlight} from '../dist/forest-routes.js';
import {owl,poseOwlCPU} from '../dist/forest-owl.js';
import {moth,poseMothCPU} from '../dist/forest-moth.js';
import {stag,poseStagCPU} from '../dist/forest-stag.js';

const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const features=anchors(createGame(room,{},'forest').forest.trees);
const clearance=.4;
// The door creates a recess beyond the tracked quadrilateral. Include
// the full jamb, the doorway and the long side wall in the safety check.
const edges=room.shell.map(([x,z],i)=>{
  const [a,b]=room.shell[(i+1)%room.shell.length],dx=a-x,dz=b-z;
  return {x,z,dx,dz,l2:dx*dx+dz*dz};
});
function gap([u,y,v]){
  assert(Number.isFinite(y));
  let min=Infinity,within=false;
  for(const {x,z,dx,dz,l2} of edges){
    if((z>v)!==(z+dz>v)&&u<x+dx*(v-z)/dz)within=!within;
    const f=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/l2));
    min=Math.min(min,(u-x-f*dx)**2+(v-z-f*dz)**2);
  }
  assert(!within&&!inside([u,v],room,0),'Wildlife entered the gallery');
  return Math.sqrt(min);
}

// A sphere enclosing every posed vertex also contains every triangle
// for any flight attitude, even during a steep bank beside a corner.
function radius(mesh,pose,motions){
  let radius2=0;
  const v=new Float32Array(mesh.vertices.length);
  for(const motion of motions){
    pose(mesh,motion,v);
    for(let k=0;k<v.length;k+=10)radius2=Math.max(radius2,v[k]**2+v[k+1]**2+v[k+2]**2);
  }
  return Math.sqrt(radius2);
}
const owlPoses=[],mothPoses=[];
for(let i=0;i<60;i++){
  const phase=i*Math.PI/30;
  for(const wing of [.12,.48,.87])owlPoses.push([phase,wing,.48*Math.sin(phase),i%2]);
  for(const wing of [.55,.73,.91])mothPoses.push([phase,wing,0,0]);
}
let owlRadius=0,mothRadius=0,deerGap=Infinity;
for(const reduced of [true,false]){
  owlRadius=Math.max(owlRadius,radius(owl(reduced),poseOwlCPU,owlPoses));
  mothRadius=Math.max(mothRadius,radius(moth(reduced),poseMothCPU,mothPoses));
  // The buck stays beyond the front plane. Check the posed muzzle,
  // antlers and moving legs against it in the renderer's rotation order.
  const mesh=stag(reduced),out=new Float32Array(mesh.vertices.length);
  for(const calm of [0,1])for(let t=0;t<=38;t+=.065){
    const a=animalsAt(t,calm)[0];
    assert.equal(a.bank,0);
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw),b=c*Math.sin(a.pitch),d=c*Math.cos(a.pitch);
    poseStagCPU(mesh,a.motion,out);
    for(let k=0;k<out.length;k+=10){
      const z=a.p[2]+a.size*(out[k]*s+out[k+1]*b+out[k+2]*d);
      deerGap=Math.min(deerGap,-z);
    }
  }
}
assert(deerGap>clearance,'Buck crossed the clearance plane');
let owlGap=Infinity,mothGap=Infinity;
const walls=new Set();
let previous;
for(let i=0;i<=1360;i++){
  const t=i*.01,[,patrol,visit]=animalsAt(t,1,t-4);
  for(const owl of [patrol,visit]){
    owlGap=Math.min(owlGap,gap(owl.p)-owl.size*owlRadius);
    const [x,,z]=owl.p;
    const {wall}=rayHit(room.center,unit(sub([x,z],room.center)),room);
    if(wall>=0)walls.add(wall);
  }
  if(previous)assert(Math.hypot(...patrol.p.map((p,j)=>p-previous[j]))<.065,'Abrupt owl movement');
  previous=patrol.p;
}
assert.equal(walls.size,4,'The owl should visit every wall');
assert(owlGap>clearance,'Wingtip crossed a wall or doorway');
const maxScale=1.4+.64*1.65;
for(const f of features)for(let j=0;j<24;j++){
  const phase=j*Math.PI/12;
  for(let age=0;age<6;age+=.045){
    const p=mothFlight(f.index,age,phase,f);
    mothGap=Math.min(mothGap,gap(p)-maxScale*mothRadius);
  }
}
assert(mothGap>clearance,'Moth crossed into the room');
console.log('Forest wildlife and doorway clearances in metres',{deerGap,owlGap,mothGap});
