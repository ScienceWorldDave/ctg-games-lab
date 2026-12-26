import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGallery,rayHit} from '../dist/game.js';
import {reefs} from '../dist/pelagia-mesh.js';
import {whalePass,whalePaint,whaleShark,whaleSpine,previewWhale,whaleRadius} from '../dist/pelagia-whale.js';

const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const {center}=room,[cx,cz]=center;
const mesh=whaleShark(true);
for(const {vertices:v,indices} of [mesh,whaleShark()]){
  assert(v.every(Number.isFinite));
  assert(indices.every(i=>i<v.length/10));
  for(let i=0;i<v.length;i+=10)if(v[i+9]===26){
    assert(v[i+6]>=0&&v[i+6]<=1&&v[i+7]>=0&&v[i+7]<=1);
  }
}
const paint=whalePaint();
assert.equal(paint.bytes.length,paint.width*paint.height);
assert.deepEqual(paint.bytes,whalePaint().bytes);
let nose=0,tail=0;
for(let n=0;n<120;n++){
  const joints=whaleSpine(n*Math.PI/60);
  nose=Math.max(nose,Math.abs(joints[0]));
  tail=Math.max(tail,Math.abs(joints.at(-4)));
  for(let i=4;i<joints.length;i+=4){
    const length=Math.hypot(joints[i]-joints[i-4],joints[i+1]-joints[i-3]);
    assert(Math.abs(length-.4)<.005,'Spine stretches at mid-stroke');
  }
}
assert(nose<.1&&tail>1.1&&tail<3.5,'The head must stay quiet as the tail sweeps');
assert.equal(whalePass(center,92),null);
assert(Math.abs(whalePass(center,14.2).p[0]-cx)<.01);

// Check all approach directions using the same reef as the projection.
// Envelope covers arch, pinnacles, corals and the raised outer seamounts.
const envelope=new Map();
const cell=(x,z)=>Math.round(x/.32)*4096+Math.round(z/.32);
for(const {vertices:v} of reefs(center))for(let i=0;i<v.length;i+=10){
  const k=cell(v[i],v[i+2]);
  envelope.set(k,Math.max(envelope.get(k)??-Infinity,v[i+1]));
}
const seen=new Set();
let low=Infinity,high=0,clearance=Infinity;
for(let p=0;p<12;p++)for(let i=-150;i<=150;i++){
  const time=158*p+14.2+i*.25;
  if(time<0)continue;
  const pass=whalePass(center,time);
  if(!pass)continue;
  const {points}=previewWhale(mesh,pass);
  for(let j=0;j<points.length;j+=32){
    const x=points[j],y=points[j+1],z=points[j+2];
    assert(Math.hypot(x-pass.p[0],y-pass.p[1],z-pass.p[2])<whaleRadius);
    clearance=Math.min(clearance,y-(envelope.get(cell(x,z))??-Infinity));
    const dx=x-cx,dz=z-cz;
    const {point,wall}=rayHit(center,[dx,dz],room);
    if(wall<0)continue;
    const h=1.54+(y-1.54)*Math.hypot(point[0]-cx,point[1]-cz)/Math.hypot(dx,dz);
    low=Math.min(h,low);high=Math.max(h,high);
    if(i===0)seen.add(wall);
  }
}
console.log('Whale shark projected range and sampled reef clearance',{low,high,clearance});
assert.equal(seen.size,4);
assert(low>room.height/2&&high<room.height,'Keep the whole profile high on the walls');
assert(clearance>0,'Fin intersects the reef');
