import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGallery,createGame,createPlayer,inside,rayHit,sub,unit,length} from '../dist/game.js';
import {frames,offAxis,project} from '../dist/spatial.js';
import {anchors,habitat,relief} from '../dist/forest-habitat.js';
import * as flora from '../dist/forest-flora.js';
import {owl,poseOwlCPU} from '../dist/forest-owl.js';
import {stag,poseStagCPU} from '../dist/forest-stag.js';
import {moth,poseMothCPU} from '../dist/forest-moth.js';
import {animation,animalsAt} from '../dist/forest-motion.js';

const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const forest=createGame(room,{},'forest').forest;
const eye=[room.center[0],1.54,room.center[1]];
const screens=frames(room).map(frame=>offAxis(frame,eye));

function checkMesh({vertices,indices}){
  assert(vertices instanceof Float32Array&&vertices.length>0&&vertices.length%10===0);
  assert(indices instanceof Uint32Array&&indices.length>0&&indices.length%3===0);
  assert(vertices.every(Number.isFinite));
  assert(indices.every(i=>i<vertices.length/10));
  for(let k=0;k<vertices.length;k+=10){
    assert(Math.hypot(vertices[k+3],vertices[k+4],vertices[k+5])>.5,'Missing normal');
    assert(Number.isInteger(vertices[k+9]),'Invalid material');
  }
}

function checkHabitat(reduced){
  const {features,chunks,lamps,outside}=habitat(forest,flora,reduced);
  assert(chunks.length&&lamps.length&&lamps.every(p=>p.every(Number.isFinite)));
  let low=0,high=0;
  const floorMaterials=new Set();
  for(const chunk of chunks){
    checkMesh(chunk);
    const v=chunk.vertices;
    for(let k=0;k<v.length;k+=10){
      // Include the seam and a margin for small wind displacements.
      if(outside(v[k],v[k+2])>.13)continue;
      floorMaterials.add(v[k+9]);low=Math.min(low,v[k+1]);high=Math.max(high,v[k+1]);
    }
  }
  for(const code of [0,4,5,7,8,11,20,21])assert(floorMaterials.has(code),'Missing floor material '+code);
  assert(low>=-.0051&&high<=.0141,'Elevated object in the gallery');
  console.log('Floor relief, mm',Math.round(low*1000),Math.round(high*1000));
  assert.equal(features.length,forest.trees.length);
  const walls=new Set();
  for(const {x,z,radius,index,trail,climb,vein,axis} of features){
    const tree=forest.trees[index],p=[x,z];
    const screen=rayHit(room.center,unit(sub(p,room.center)),room);
    assert(!inside(p,room,0)&&screen.wall>=0,'Trunk inside the room or behind the doorway');
    assert(length(sub(p,screen.point))-radius>2,'Trunk too close to a screen');
    const [u,v,w]=project(screens[screen.wall],axis(1.54));
    assert(w>0&&Math.abs(u)<=1&&Math.abs(v)<=1,'Trunk missed its projection');
    walls.add(screen.wall);
    // Same contact path in floor space, then an elevated continuation past the wall.
    assert(length(sub(trail(-tree.length),tree.paths[0].at(-1)))<1e-5);
    assert(length(sub(trail(0),tree.paths[0][0]))<1e-5);
    assert(length(sub(trail(1e-5),trail(-1e-5)))<.001);
    assert(climb>0&&vein(climb+4)[1]>vein(0)[1]+3);
    for(const branch of [-1,0,1])for(let t=-tree.length;t<climb+6.8;t+=.08)
      assert(vein(t,branch).every(Number.isFinite));
  }
  assert.equal(walls.size,4);
  return chunks.reduce((n,c)=>n+c.indices.length/3,0);
}

// Test actual material groups on the moving models. The software projection
// reuses a destination buffer every frame and must never deform the rest mesh.
function checkRig(mesh,pose){
  checkMesh(mesh);
  const rest=mesh.vertices.slice(),buffer=new Float32Array(rest.length);
  function height(material,motion){
    pose(mesh,motion,buffer);
    assert(buffer.every(Number.isFinite));
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<buffer.length;i+=10){
      if(buffer[i+9]!==material)continue;
      lo=Math.min(lo,buffer[i+1]);hi=Math.max(hi,buffer[i+1]);
    }
    assert(lo<=hi,'Missing rig material '+material);
    return {lo,hi,span:hi-lo};
  }
  const up=[Math.PI/2,1,0,0],down=[-Math.PI/2,1,0,0],still=[0,0,0,0],bend=[0,0,.25,1];
  if(pose===poseMothCPU){
    assert(height(61,up).hi>.05&&height(61,down).lo<-.035,'Moth wings did not open');
  }else if(pose===poseOwlCPU){
    assert(height(31,up).hi>.28&&height(31,down).lo<-.28,'No wingbeat');
    assert(height(35,bend).span<height(35,still).span*.1,'Blink did not close the eye');
  }else{
    assert(height(42,still).lo>1&&height(42,bend).lo<.1,'Muzzle did not reach the ground');
    assert(height(50,up).lo<.02&&height(51,up).lo>.06,'No alternating footfall');
    assert(height(51,down).lo<.02&&height(50,down).lo>.06);
  }
  assert.deepEqual(mesh.vertices,rest);
}

for(const build of [flora.fern,flora.lanterns,flora.sorrel,flora.trillium]){
  const full=build(11),small=build(11,true);
  checkMesh(full);checkMesh(small);
  assert.deepEqual(full,build(11),'Flora must be stable across cameras');
  assert(small.indices.length<full.indices.length);
}
for(const reduced of [true,false]){
  checkRig(owl(reduced),poseOwlCPU);
  checkRig(stag(reduced),poseStagCPU);
  checkRig(moth(reduced),poseMothCPU);
}
const small=checkHabitat(true),full=checkHabitat(false);
assert(small<full);
console.log('Forest geometry, wall coverage, root paths, wingbeat, blink, stride and grazing passed.',small,full,'triangles');

// The two central roots should create separate contact events, a low owl
// pass and one shared bloom. The visitor clock also drives the Live view.
const settings={memory:13,spores:1,linger:5};
const game=createGame(room,settings,'forest'),f=game.forest;
const frame=animation({features:anchors(f.trees),lamps:[]});
const surface=relief(room.floor);
function dark(state){
  assert.equal(state.count,0,'Spontaneous glow without a visitor');
  assert(state.lights.every(x=>!x),'A patch was still lit');
  assert(!state.animals.some(a=>a.kind==='moth'));
}
function lowFootsteps({points,count}){
  for(let j=0;j<count*7;j+=7){
    if(surface.outside(points[j],points[j+2])>0)continue;
    assert(points[j+1]<.023,'A particle floated between the eye and a screen');
  }
}
dark(frame(game,[],settings));
for(let n=0;n<600;n++)game.tick(.05,[]);
dark(frame(game,[],settings));
const pair=[3,4].map((i,id)=>createPlayer(f.trees[i].p,id));
game.tick(.05,pair);
const first=frame(game,pair,settings);
assert(first.count>0&&first.lights.slice(0,8).every(x=>!x),'First light must begin at the feet');
assert(!first.animals.some(a=>a.kind==='moth'),'A moth appeared before the spark reached the screen');
lowFootsteps(first);
for(let n=1;n<64;n++)game.tick(.05,pair);
let state=frame(game,pair,settings);
assert.equal(f.awake,0);
assert(state.animals.some(a=>a.kind==='moth'));
assert.equal(state.animals.filter(a=>a.kind==='owl').length,2);
assert(f.quiet>.9&&state.lights[3]>.6&&state.lights[4]>.6);
for(let n=0;n<70;n++)game.tick(.05,pair);
assert.equal(f.awake,2);
assert.equal(f.harmony,1);
assert(frame(game,pair,settings).lights.slice(0,8).every(x=>x>0));
lowFootsteps(frame(game,pair,settings));
for(let n=0;n<50;n++)game.tick(.05,[]);
assert(Math.abs(f.activity-.5)<1e-4&&frame(game,[],settings).count>0);
for(let n=0;n<50;n++)game.tick(.05,[]);
dark(frame(game,[],settings));
for(let n=0;n<80;n++)game.tick(.05,[]);
assert.equal(f.awake+f.harmony+f.quiet,0);
assert.equal(f.tracks.size,0);
for(let t=.02;t<77;t+=.02){
  const p=animalsAt(t)[0].p,q=animalsAt(t-.02)[0].p;
  assert(Math.hypot(...p.map((x,i)=>x-q[i]))<.025,'Discontinuous deer walk');
}

// Two simulated minutes of crossings, standing and jumps, followed by
// an empty gallery. Exercise the actual per-frame render buffers.
const crowd=Array.from({length:20},(_,i)=>createPlayer(f.trees[i%8].p,i));
settings.spores=2;settings.memory=30;
let peak=0;
for(let n=0;n<2400;n++){
  for(const p of crowd){
    if(p.id>7){
      const a=n*.022+p.id;
      p.point=[5+3.1*Math.cos(a),3.6+2.2*Math.sin(a*1.3)];
    }
    if((n+p.id)%29===0)game.jump(p);
  }
  game.tick(.05,crowd);
  if(n%10)continue;
  assert.equal(f.tracks.size,20);
  assert(f.history.length<=1600&&f.plants.length<=86&&f.spores.length<=520);
  assert(f.signals.length<=44&&f.waves.length<=10);
  const {animals,points,count,lights}=frame(game,crowd,settings);
  assert(count>0&&count*7<points.length&&points.subarray(0,count*7).every(Number.isFinite));
  assert(lights.every(Number.isFinite)&&animals.length<=20);
  for(const a of animals)assert([...a.p,...a.motion,a.yaw,a.pitch,a.bank,a.size].every(Number.isFinite));
  lowFootsteps({points,count});
  peak=Math.max(count,peak);
}
for(let i=0;i<1200;i++)game.tick(.05,[]);
assert.equal(f.awake+f.harmony+f.tracks.size,0);
dark(frame(game,[],settings));
for(const a of [f.history,f.plants,f.spores,f.signals,f.waves])assert.equal(a.length,0);
console.log('Forest paired activation, wildlife, two minutes with 20 visitors and empty-room reset passed.',peak,'peak points');
