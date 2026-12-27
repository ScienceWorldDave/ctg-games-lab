import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pelagia} from '../dist/pelagia.js';
import {createPlayer,mix,parseGallery,rayHit} from '../dist/game.js';
import {frames,offAxis,project} from '../dist/spatial.js';
import {createCrabs,crab,crabShelters,previewCrab} from '../dist/pelagia-crabs.js';
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const [cx,cz]=room.center,eye=[cx,1.54,cz],views=frames(room).map(s=>offAxis(s,eye));
const sim=createCrabs(room),fps=30;
let t=0;
function advance(seconds,currents=[],runs=[]){
  let poses;
  for(let i=0;i<seconds*fps;i++)poses=sim(1/fps,++t/fps,currents,runs);
  return poses;
}
assert.equal(advance(5).length,0);
assert.equal(advance(2).length,1);
const resting=advance(15);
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
const visitor={id:1,p:rayHit(room.center,[x-cx,z-cz],room).point,active:true,speed:.76};
const panels=poses=>poses.map(c=>c.panel);
for(let i=0;i<120;i++)assert.deepEqual(panels(advance(1)),[0,1,2,3],'No automatic retreat');
// A past sprint across the opposite wall affects shoal attraction only.
assert(!advance(3,[{...visitor,shy:true}])[2].wave,'Walking past does not count as waiting');
visitor.speed=.01;
assert(!advance(1.8,[visitor])[2].wave,'Require a full pause');
const friend={...visitor,id:2};
assert(!advance(.4,[friend])[2].wave,'Visitors do not share stillness timers');
assert(!advance(1.4,[friend])[2].wave);
const poses=advance(1.3,[friend]),wave=poses[2];
assert.deepEqual(poses.filter(c=>c.wave).map(c=>c.panel),[2]);
assert(wave.wave[0]>.7&&wave.wave[1]<-.87);
assert.deepEqual(wave.p,resting[2].p);
for(const reduced of [true,false]){
  const mesh=crab(reduced),v=mesh.vertices;
  const raised=previewCrab(mesh,wave).points.slice();
  const neutral=previewCrab(mesh,{...wave,wave:undefined}).points;
  let rise=0;
  for(let i=0,k=0;i<v.length;i+=10,k+=4){
    const limb=Math.floor((v[i+9]%1)*16);
    if(v[i]>0&&(limb===5||limb===6)){
      rise=Math.max(rise,raised[k+1]-neutral[k+1]);
    }else{
      for(let j=0;j<3;j++)assert.equal(raised[k+j],neutral[k+j],'Only the larger claw waves');
    }
  }
  assert(rise>.3,'The pincer must clear the carapace');
}
advance(2,[friend]);
for(let i=0;i<25;i++){
  const c=advance(.5,[friend])[2];
  assert(!c.wave,'Wave once per visit');
  assert.deepEqual(c.p,resting[2].p,'Keep watching without retriggering the hide timer');
}
visitor.speed=1.32;
const retreat=advance(.1,[visitor]);
assert.equal(retreat.length,4);
assert.equal(retreat[2].stride,1);
assert.notDeepEqual(retreat[2].p,resting[2].p);
assert.deepEqual(advance(.8).map(a=>a.panel),[0,1,3]);
assert(!advance(20,[visitor]).some(a=>a.panel===2));
visitor.active=false;
assert(!advance(8,[visitor]).some(a=>a.panel===2));
assert(advance(4,[visitor]).some(a=>a.panel===2));
// One local jump or duck interrupts the greeting, even if the person
// who caused it is briefly missing from the next tracking sample.
for(const action of ['jump','duck']){
  advance(4);
  assert(advance(3,[friend])[2].wave);
  const alarm={p:friend.p,[action]:true,time:t/fps};
  assert.equal(advance(.1,[],[alarm])[2].stride,1);
  assert(!advance(.2,[],[alarm])[2].wave,'Fold the claw while retreating');
  assert.deepEqual(panels(advance(.5,[],[alarm])),[0,1,3]);
  assert.deepEqual(panels(advance(8,[],[alarm])),[0,1,2,3],'Old alarm must not keep resetting the clock');
}
// Use actual tracked motion and the game's gesture entry points. Both
// walls are occupied. A jump on one must not spoil the other greeting.
const game=pelagia(room);
for(let i=0;i<20*fps;i++)game.tick(1/fps,[]);
const walls=[0,2].map(panel=>{
  const [x,,z]=game.tide.crabs[panel].p;
  return rayHit(room.center,[x-cx,z-cz],room).point;
});
const guests=walls.map((_,i)=>createPlayer(room.center,i));
for(let i=0;i<7*fps;i++){
  guests.forEach((g,k)=>{g.point=mix(room.center,walls[k],Math.min(.8,.25+.55*i/(4*fps)));});
  game.tick(1/fps,guests);
}
assert.deepEqual(panels(game.tide.crabs.filter(c=>c.wave)),[0,2]);
for(const [i,action] of ['jump','duck'].entries()){
  assert(game[action](guests[i]));
  for(let j=0;j<fps;j++)game.tick(1/fps,guests);
  assert.deepEqual(panels(game.tide.crabs),i?[1,3]:[1,2,3]);
}
console.log('Pelagia crabs stay out, greet gentle visitors, retreat locally and rearm');
