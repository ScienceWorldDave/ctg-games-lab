// Measure the render poses on the physical gallery surfaces. A fish's world Y
// alone says little about reach on a wall, especially on the outer reef.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,rayHit} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {circuit} from '../dist/pelagia-navigation.js';
import {deepCount,nearCount,schools} from '../dist/pelagia-school.js';

const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const [cx,cz]=room.center,eye=1.54,game=pelagia(room),render=schools(room);
const panels=room.walls.map(()=>({wall:0,high:0,low:0}));
const onFloor=new Uint8Array(deepCount+nearCount);
const hz=10,frames=hz*2*circuit;
let entries=0,floor=0,dips=0;
for(let frame=0;frame<frames;frame++){
  game.tick(1/hz,[]);
  const {data,count}=render(game);
  for(let i=0;i<count;i++){
    const k=8*i,x=data[k]-cx,z=data[k+2]-cz;
    const {wall,point:[a,b]}=rayHit(room.center,[x,z],room);
    const h=eye+(data[k+1]-eye)*Math.hypot(a-cx,b-cz)/Math.hypot(x,z);
    // A ray below the seam hits the floor first, including by the doorway.
    if(h<0){
      floor++;
      if(frame&&!onFloor[i])entries++;
    }else if(wall>=0&&h<=room.height){
      const p=panels[wall];
      p.wall++;
      if(h>=room.height/2)p.high++;
      if(h<1.25)p.low++;
      if(i<deepCount&&h<1.8)dips++;
    }
    onFloor[i]=h<0;
  }
}
const sum=key=>panels.reduce((n,p)=>n+p[key],0);
console.log('Projected fish over two circuits',{
  upperHalf:sum('high')/sum('wall'),below125cm:sum('low')/sum('wall'),
  perWall:panels.map(p=>p.high/p.wall),meanOnFloor:floor/frames,entries
});
for(const p of panels){
  assert(p.high>.65*p.wall,'Keep a majority high on each wall');
  assert(p.low<.16*p.wall,'Limit fish lingering near the floor seam');
}
assert(dips>.025*sum('wall'),'Keep occasional lower passes in the outer schools');
// Original five interactive routes over the same two circuits at 10 Hz.
assert(Math.abs(floor/frames-78.56)<2,'Preserve floor occupancy');
assert(Math.abs(entries-946)<20,'Preserve the frequency of floor visits');
