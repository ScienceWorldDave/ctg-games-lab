// Test the fish positions actually seen on each wall, including
// background animals whose world-space distance makes them look far away.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,rayHit,createPlayer} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {schools,deepCount} from '../dist/pelagia-school.js';

const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const [cx,cz]=room.center,hz=30;
function projected(data,k,p){
  const x=data[k]-cx,z=data[k+2]-cz,y=data[k+1];
  const {wall,point:[u,v]}=rayHit(room.center,[x,z],room);
  const height=1.54+(y-1.54)*Math.hypot(u-cx,v-cz)/Math.hypot(x,z);
  const distance=height<0?Math.hypot(cx+1.54*x/(1.54-y)-p[0],cz+1.54*z/(1.54-y)-p[1]):Math.hypot(u-p[0],v-p[1]);
  return {wall,height,distance};
}
const normal=pelagia(room);
for(let i=0;i<hz;i++)normal.tick(1/hz,[]);
const undisturbed=normal.tide.deep.slice();
for(let i=hz;i<6*hz;i++)normal.tick(1/hz,[]);
const locations=room.walls.map(([a,b])=>a.map((x,i)=>(x+b[i])*.43+room.center[i]*.14));
locations.push(room.center);
let far=0,shallow=0,floor=0;
for(const [panel,p] of locations.entries()){
  const game=pelagia(room),guest=createPlayer(p,0),render=schools(room);
  const initial=render(game).data.slice(),tracked=[],remote=[];
  for(let i=0;i<game.tide.fish.length/8+deepCount;i++){
    const k=8*i,{height,distance,wall}=projected(initial,k,p);
    if(i<deepCount&&distance>2.7)remote.push(i);
    if(distance>2.05||height>=0&&wall!==panel)continue;
    tracked.push({i,distance});
    if(height<0)floor++;
    else if(i>=deepCount)shallow++;
    else if(height>2&&Math.hypot(initial[k]-p[0],initial[k+2]-p[1])>3.3)far++;
  }
  assert(tracked.length>8);
  assert(panel%2?game.jump(guest):game.duck(guest));
  let previous=initial;
  for(let frame=1;frame<=6*hz;frame++){
    game.tick(1/hz,[guest]);
    const {data,count}=render(game);
    let away=0;
    for(const {i,distance} of tracked){
      const k=i*8,x=data[k]-previous[k],y=data[k+1]-previous[k+1],z=data[k+2]-previous[k+2];
      const yaw=data[k+4],pitch=data[k+5],speed=hz*Math.hypot(x,y,z);
      const forward=hz*((x*Math.sin(yaw)-z*Math.cos(yaw))*Math.cos(pitch)+y*Math.sin(pitch));
      assert(speed<3.22&&forward>speed-.08,'Turn before swimming, including on return');
      if(frame===hz&&projected(data,k,p).distance>distance+.3)away++;
    }
    if(frame===hz){
      assert(away>.85*tracked.length,'Make visible space near the gesture');
      for(const i of remote)for(let j=6*i;j<6*i+6;j++)assert.equal(game.tide.deep[j],undisturbed[j]);
      const snapshot=JSON.parse(JSON.stringify({tide:game.tide,time:game.time}));
      assert.deepEqual(schools(room)(snapshot).data.subarray(0,count*8),data.subarray(0,count*8));
    }
    previous=data.slice(0,count*8);
  }
  // The additional tail beats persist. Position and orientation settle
  // back to the same moving slots as the undisturbed school.
  for(let i=0;i<deepCount;i++)for(let j=6*i;j<6*i+5;j++)assert.equal(game.tide.deep[j],normal.tide.deep[j]);
}
assert(far>100&&shallow>20&&floor>30);
console.log('Projected startle radius, forward travel, rejoining and Live poses',{far,shallow,floor});

// Repeated waves of simultaneous alarms must not herd the outer schools
// through the viewing point or indefinitely away from the room.
const busy=pelagia(room);
const crowd=room.walls.flatMap(([a,b])=>[.25,.5,.75].map(s=>a.map((x,i)=>
  .87*(x+(b[i]-x)*s)+.13*room.center[i]))).map((p,id)=>createPlayer(p,id));
for(let frame=0;frame<120;frame++){
  if(frame%3===0)for(const guest of crowd)assert(busy.jump(guest));
  busy.tick(.1,crowd);
  const {deep,fish}=busy.tide;
  for(let i=0;i<deep.length;i+=6){
    const r=Math.hypot(deep[i]*.001-cx,deep[i+2]*.001-cz);
    assert(r>4&&r<15);
  }
  for(let i=1;i<fish.length;i+=8)assert(fish[i]<2.5);
}
console.log('Repeated jumps along all four walls stay bounded');
