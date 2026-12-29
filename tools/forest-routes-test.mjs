import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGallery,createGame,inside,rayHit,unit,sub} from '../dist/game.js';
import {anchors,earth} from '../dist/forest-habitat.js';
import {animalsAt,buckPeriod,mothFlight} from '../dist/forest-routes.js';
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
  for(const calm of [0,1])for(let t=0;t<=buckPeriod;t+=.065){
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

// Sample two points across each cloven hoof. Taking them through the
// skin and actor transforms catches rotation on the spot as well as
// sliding, including on sloping ground or at either end of a crossing.
function checkWalk(){
  const probes=[];
  for(let j=0;j<4;j++)for(const toe of [-1,1]){
    const x=(j%2?1:-1)*(j<2?.109:.118)+toe*.015;
    probes.push(x,.001,j<2?-.402:.356,0,-1,0,0,0,0,50+j);
  }
  // Include the lower lip and nose when checking for forage on a slope.
  probes.push(0,1.153,-.959,0,-1,0,0,0,0,42,0,1.227,-.991,0,0,-1,0,0,0,42);
  probes.push(-.17,.76,0,-1,0,0,0,0,0,40,.17,.76,0,1,0,0,0,0,0,40);
  const mesh={vertices:new Float32Array(probes)},out=mesh.vertices.slice();
  const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
  const rate=120,order=[],prints=Array(4).fill(null);
  let previous,travel=0,maxSlip=0,rests=0,browses=0,chestMin=Infinity,chestMax=0;
  for(let frame=0;frame<=rate*buckPeriod;frame++){
    const t=frame/rate,a=animalsAt(t)[0];
    const {p,pitch,yaw,size,motion}=a;
    const s=Math.sin(yaw),c=Math.cos(yaw),r=Math.sin(pitch),h=Math.cos(pitch);
    assert(motion.joints.every(Number.isFinite));
    poseStagCPU(mesh,motion,out);
    function world(index){
      const k=index*10,x=out[k],y=out[k+1],z=out[k+2],depth=y*r+z*h;
      return [p[0]+size*(x*c-depth*s),p[1]+size*(y*h-z*r),p[2]+size*(x*s+depth*c)];
    }
    const toes=Array.from({length:8},(_,i)=>world(i)),nose=world(8);
    if(previous){
      const dx=p[0]-previous.p[0],dz=p[2]-previous.p[2],step=Math.hypot(dx,dz);
      const heading=.5*(yaw+previous.yaw);
      assert(Math.abs(yaw-previous.yaw)<step+1e-9,'Buck pivoted without advancing');
      assert(dx*Math.sin(heading)-dz*Math.cos(heading)>=step*.99999-1e-10,'Heading left the tangent');
      assert(step<.85/rate&&distance(nose,previous.nose)<2/rate,'Body or muzzle snapped');
      for(let k=0;k<8;k++)assert(distance(toes[k],previous.toes[k])<4/rate,'Hoof snapped');
      travel+=step;
    }
    let planted=0;
    for(let j=0;j<4;j++){
      // The toes curl for the duration of the swing and level at contact.
      if(motion.joints[15+j*12]!==0){
        prints[j]=null;
        continue;
      }
      planted++;
      const pair=toes.slice(2*j,2*j+2);
      if(!prints[j]){
        if(frame)order.push(j);
        prints[j]=pair;
      }
      const [x,y,z]=pair[0].map((v,i)=>.5*(v+pair[1][i]));
      assert(Math.abs(y-earth(x,z))<.015,'A planted hoof missed the ground');
      for(let i=0;i<2;i++)maxSlip=Math.max(maxSlip,distance(pair[i],prints[j][i]));
    }
    assert(planted>=2,'Lost support during a walk');
    if(!motion[1]){
      assert.equal(planted,4,'Stopped with a foot in the air');
      rests++;
    }
    if(motion[3]===1){
      const tip=world(9),height=Math.min(nose[1]-earth(nose[0],nose[2]),tip[1]-earth(tip[0],tip[2]));
      assert(height>-.005&&height<.12,'Muzzle missed the browse');
      browses++;
    }
    if(t>6.2&&t<8.8){
      const width=distance(world(10),world(11));
      chestMin=Math.min(chestMin,width);chestMax=Math.max(chestMax,width);
      // As in forest.js, a quiet visitor earns the buck's attention
      // over time. Raising its head must not disturb the planted feet.
      const alert=animalsAt(t,Math.min(1,(t-6.2)*.69))[0];
      poseStagCPU(mesh,alert.motion,out);
      for(let j=0;j<8;j++)assert(distance(toes[j],world(j))<1e-6);
      if(t>7.8)assert(world(8)[1]>1&&alert.motion[2]>.5);
    }
    previous={p,yaw,toes,nose};
  }
  assert(maxSlip<.00001,'Planted toes slid');
  assert(travel>7&&rests>rate*10&&browses>rate*4);
  assert(chestMax-chestMin>.01,'No breathing at rest');
  const sequence=[2,0,3,1],offset=sequence.indexOf(order[0]);
  assert.equal(order.length,44);
  order.forEach((j,i)=>assert.equal(j,sequence[(offset+i)%4],'Lost four-beat walk'));
  const start=animalsAt(0)[0],end=animalsAt(buckPeriod)[0];
  assert(distance(start.p,end.p)<1e-8&&Math.abs(start.yaw-end.yaw-2*Math.PI)<1e-8);
  console.log('Buck walked',travel.toFixed(2),'m,',order.length,'contacts, maximum planted toe drift',maxSlip,'m');
}
checkWalk();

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
