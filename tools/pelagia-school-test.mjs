// Test the actual positions used for rendering. Individual fish can graze
// a passing wing, but a ray should not plough through the core of a shoal.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,createPlayer} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {circuit} from '../dist/pelagia-navigation.js';
import {deepCount,nearCount,schools} from '../dist/pelagia-school.js';

const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
assert.equal(deepCount,864);assert.equal(nearCount,150);
for(const position of [null,room.center,[3,4],[7,6]]){
  const game=pelagia(room),render=schools(room),players=position?[createPlayer(position,0)]:[];
  let closest=Infinity,most=0;
  for(let i=0;i<30*circuit;i++){
    game.tick(1/30,players);
    if(i%3)continue;
    const {data,count}=render(game);
    assert.equal(count,1014);
    for(const ray of game.tide.rays){
      const [x,y,z]=ray.p;
      for(let start=0,n;start<count;start+=n){
        n=start<deepCount?96:30;
        let X=0,Y=0,Z=0,inside=0;
        for(let k=start*8;k<(start+n)*8;k+=8){
          const dx=data[k]-x,dy=data[k+1]-y,dz=data[k+2]-z;
          X+=dx;Y+=dy;Z+=dz;
          if(dx*dx+dz*dz+4*dy*dy<1.5**2*ray.size**2)inside++;
        }
        closest=Math.min(closest,Math.hypot(X,Y,Z)/n);
        most=Math.max(most,inside/n);
      }
    }
  }
  console.log('Manta and school centres',position,{closest,most});
  assert(closest>1.65);
  assert(most<.25);
}
// Visitors repeatedly crossing schools and performing jumps must never
// displace a swimmer laterally or teleport it to a formation slot.
const chase=pelagia(room),p=createPlayer(room.center,0);
let before=chase.tide.fish.slice();
for(let i=0;i<1800;i++){
  p.point=[5+3*Math.sin(i*.021),4+2*Math.sin(i*.031)];
  if(i%150===90)chase.jump(p);
  chase.tick(1/60,[p]);
  const a=chase.tide.fish;
  for(let k=0;k<a.length;k+=8){
    const x=a[k]-before[k],y=a[k+1]-before[k+1],z=a[k+2]-before[k+2];
    const v=Math.hypot(x,y,z),yaw=a[k+4],pitch=a[k+5];
    const forward=Math.cos(pitch)*(x*Math.sin(yaw)-z*Math.cos(yaw))+y*Math.sin(pitch);
    assert(v*60<=3.151);
    assert(Math.abs(forward-v)<1e-8);
    assert(Math.abs(yaw-before[k+4])<=7.501/60);
  }
  before=a.slice();
}
console.log('Chase, jump, forward motion and speed limits passed');
