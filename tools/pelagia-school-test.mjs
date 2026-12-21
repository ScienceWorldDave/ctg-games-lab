import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,createPlayer} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {deepCount,nearCount,schools} from '../dist/pelagia-school.js';
import {body,fishGap,rayGap} from '../dist/pelagia-avoidance.js';
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const game=pelagia(room),render=schools(room),visitors=[createPlayer(room.center,0)];
assert.equal(deepCount,864);assert.equal(nearCount,150);
let minFormation=deepCount,observation=0,contacts=0,rayContacts=0;
const cell=.5,key=(x,y,z)=>x+256*y+65536*z;
for(let i=0;i<30*84;i++){
  // Run for a full inner-school circuit, including visitor-driven manta passes.
  game.tick(1/30,visitors);
  minFormation=Math.min(minFormation,deepCount-game.tide.freeBackground);
  if(i%15)continue;
  const {data,count}=render(game);assert.equal(count,1014);
  const cells=new Map();
  for(let j=0;j<deepCount;j++){
    const k=j*8,a={wx:data[k],wy:data[k+1],wz:data[k+2],size:data[k+3],yaw:data[k+4],pitch:data[k+5]};body(a);
    const x=Math.floor(a.wx/cell),y=Math.floor(a.wy/cell),z=Math.floor(a.wz/cell);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
      const bucket=cells.get(key(x+dx,y+dy,z+dz));if(!bucket)continue;
      for(const b of bucket){
        if(Math.hypot(a.wx-b.wx,a.wy-b.wy,a.wz-b.wz)>a.half+a.radius+b.half+b.radius)continue;
        if(fishGap(a,b)<-.015)contacts++;
      }
    }
    const q=key(x,y,z);if(!cells.has(q))cells.set(q,[]);cells.get(q).push(a);
    for(const r of game.tide.rays)if(rayGap(a,r)<-.025)rayContacts++;
    observation++;
  }
}
console.log('Full lane circuit and ray encounters', {minFormation,observation,contacts,rayContacts});
assert(minFormation>deepCount*.5,'Most background fish should resume their reserved school slots');
assert(contacts<observation*.002,'School slots must maintain rare physical contacts');
assert(rayContacts<observation*.0003,'Background swimmers must evade passing rays');
