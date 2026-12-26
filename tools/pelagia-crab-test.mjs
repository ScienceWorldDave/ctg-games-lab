import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,rayHit} from '../dist/game.js';
import {frames,offAxis,project} from '../dist/spatial.js';
import {createCrabs,crab,crabShelters,previewCrab} from '../dist/pelagia-crabs.js';
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const [cx,cz]=room.center,eye=[cx,1.54,cz],views=frames(room).map(s=>offAxis(s,eye));
const sim=createCrabs(room),fps=30;
let t=0;
function advance(seconds,currents=[]){
  let poses;
  for(let i=0;i<seconds*fps;i++)poses=sim(1/fps,++t/fps,currents);
  return poses;
}
assert.equal(advance(5).length,0);
assert.equal(advance(2).length,1);
const resting=advance(10);
assert.deepEqual(resting.map(a=>a.panel),[0,1,2,3]);
for(const reduced of [false,true]){
  const mesh=crab(reduced),shelters=crabShelters(room,reduced);
  assert.equal(shelters.length,4);
  for(const {vertices,indices} of [mesh,...shelters]){
    assert(vertices.every(Number.isFinite));
    assert(indices.every(i=>i<vertices.length/10));
  }
  for(const pose of resting){
    for(const phase of [0,.89,2.32,4.8]){
      const {points}=previewCrab(mesh,{...pose,phase,stride:1});
      for(let i=0;i<points.length;i+=4){
        const p=points.subarray(i,i+3);
        const [x,y,z]=project(views[pose.panel],p);
        assert(z>0&&Math.abs(x)<1&&Math.abs(y)<1,'Crab escaped wall');
        if(p[1]<1.54){
          const [u,v]=project(views[4],p);
          // Floor atlas bounds include unprojected margins on angled walls.
          if(Math.abs(u)<1&&Math.abs(v)<1){
            const hit=rayHit(room.center,[p[0]-cx,p[2]-cz],room);
            assert.equal(hit.wall,pose.panel);
          }
        }
      }
    }
  }
}
// Tracking positions are on the physical floor, much closer to the
// centre than the animal. Only that wall should react to an approach.
const [x,,z]=resting[2].p;
const visitor={p:rayHit(room.center,[x-cx,z-cz],room).point,active:true};
const retreat=advance(.1,[visitor]);
assert.equal(retreat.length,4);
assert.equal(retreat[2].stride,1);
assert.notDeepEqual(retreat[2].p,resting[2].p);
assert.deepEqual(advance(.8).map(a=>a.panel),[0,1,3]);
assert(!advance(20,[visitor]).some(a=>a.panel===2));
visitor.active=false;
assert(!advance(8,[visitor]).some(a=>a.panel===2));
assert(advance(4,[visitor]).some(a=>a.panel===2));
console.log('Pelagia wall crab meshes, projection bounds, staggered emergence, local retreat and rearming passed');
