import assert from 'node:assert/strict';
import {advanceTank} from '../room2/tank.js';
import {population,timing,chart,extent} from '../dist/school-design.js';
import {pilchard,randomStream} from '../dist/pelagia-mesh.js';
const base={length:1,width:1,height:1,fins:1,tail:1,cohesion:0};
assert.equal(population(base),72);
for(const key of ['length','width','height'])assert.ok(population({...base,[key]:2})<72);
const plan=timing(1.7,6.096,2.5);
assert.ok(Math.abs(plan.arrival-plan.first-2.5)<1e-8);
assert.equal(plan.spread,timing().spread);
assert.throws(()=>timing(1,3,-1));
const seen=new Map();
for(const v of chart(pilchard()).triangles.flat()){
 const key=[v.part,Math.abs(v.p[0]).toFixed(6),...v.p.slice(1)].join();
 if(seen.has(key))assert.deepEqual(seen.get(key),[v.x,v.y]);
 seen.set(key,[v.x,v.y]);
}
function run(s){
 const n=population(s),rng=randomStream(312),next=new Float32Array(n*3);
 const fish=Array.from({length:n},(_,i)=>({x:0,y:0,z:0,ox:6*rng()-3,oy:rng()*3-1.5,oz:rng()*4-2,vx:1,vy:0,vz:0,phase:i,yaw:1,pitch:0,bank:0,scale:.79+.42*rng()}));
 let speed=0,depth=0,width=0,height=0,off=0;
 for(let i=0;i<900;i++){
  advanceTank(fish,n,s,Math.min(1.04,2.35/extent(s)),1.6,i/30,1/30,next);
  if(i<300)continue;
  const ranges=[[],[],[]];
  for(const f of fish){
   const h=(10.5-f.z)/2.15;
   assert.ok(h>0&&Number.isFinite(f.phase));
   speed+=Math.hypot(f.vx,f.vy,f.vz)/(600*n);
   ranges[0].push(f.x/(1.6*h));ranges[1].push(f.y/h);ranges[2].push(f.z);
   if(Math.abs(f.x)>1.6*h||Math.abs(f.y)>h)off+=1/(600*n);
  }
  const [x,y,z]=ranges.map(r=>(Math.max(...r)-Math.min(...r))/600);
  width+=x;height+=y;depth+=z;
 }
 console.log({n,speed,width,height,depth,off});
 return {speed,width,height,depth,off};
}
const normal=run(base),long=run({...base,length:2.6}),large=run({...base,length:2.6,height:2.8,width:3});
const tight=run({...base,cohesion:1});
assert.ok(long.speed>1.5*normal.speed&&large.depth>8&&normal.depth>tight.depth);
assert.ok(normal.width>1.5&&normal.height>1.5&&normal.off<.03);
