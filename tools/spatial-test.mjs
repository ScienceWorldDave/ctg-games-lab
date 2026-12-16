import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,inside,createGame,unit,sub,length,rayHit,spawn,cross} from '../dist/game.js';
import {frames,offAxis,project,offset,diff,referenceLayout,defaults,eyeOf,readSetup,observer,sphere} from '../dist/spatial.js';
import {flatViews,validate} from '../dist/atlas.js';
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const close=(x,y,tol=1e-5)=>assert(Math.abs(x-y)<tol,JSON.stringify([x,y]));
assert.equal(room.floor.length,4);
close(cross(sub(room.door0,room.corners[2]),sub(room.floor[3],room.corners[2])),0);
close(cross(room.floor[3],room.corners[3]),0);
close(room.wallInset[3],2.451953);
assert(!inside([1.2,8.63],room,0));
assert(inside([1.2,7.4],room,0));
const ray=rayHit(room.center,unit(sub([1.2,8.63],room.center)),room);
assert.equal(ray.wall,-1);
close(cross(sub(ray.point,room.floor[3]),sub(room.door0,room.floor[3])),0);
for(let i=0;i<20;i++)assert(inside(spawn(room,i),room));
const forest=createGame(room,{},'forest').forest;
for(const t of forest.trees.filter(t=>t.at<10.31)){
  assert(t.at-room.wallInset[3]>1);
  assert(t.paths.flat().every(p=>inside(p,room,0)));
}
for(const t of forest.ferns)assert(inside(t.p,room,t.r));
for(let era=1;era<=6;era++){
  const g=createGame(room,{era},'bugs');
  for(let j=0;j<600;j++){
    g.tick(.1);
    for(const t of [...g.targets,g.rapid,g.nuke])if(t?.wall===3)
      assert(length(sub(room.door1,t.point))>=room.wallInset[3]+(t.radius??.45));
  }
}
console.log('Exit mask, rays, spawns, ferns, trees, fixtures and 6 minutes of targets passed.');
const surfaces=frames(room),layout=validate(referenceLayout),views=flatViews(room,layout);
const points=[eyeOf(defaults(room)),[1.18,.6,5.9],[8.7,3.32,1.26],[4.53,2.25,6.6]];
for(const eye of points){
  for(const s of surfaces){
    const vp=offAxis(s,eye),flat=views.find(v=>v.panel===s.panel).vp;
    for(const u of [0,.29,.52,1])for(const v of [0,.33,1]){
      const p=s.at(u,v);
      for(const mat of [vp,flat]){
        const [x,y]=project(mat,p);
        close(x,2*u-1);close(y,2*v-1);
      }
      for(const t of [.72,1.5]){
        const [x,y]=project(vp,offset(eye,diff(p,eye),t));
        close(x,u*2-1);close(y,v*2-1);
      }
    }
  }
  const state={...defaults(room),x:eye[0],y:eye[1],z:eye[2]};
  for(let seam=0;seam<4;seam++){
    state.seam=seam;
    const camera=observer(room,state,'Eye',{zoom:1,yaw:0,pitch:0},1.7);
    const pair=[[3,0],[0,1],[1,2],[0,4]][seam];
    const p=sphere(room,state);
    for(const i of pair){
      const s=surfaces[i];
      const dist=Math.hypot(...diff(p,eye));
      const front=offset(p,diff(eye,p),state.radius/dist);
      const [x,y]=project(offAxis(s,eye),front);
      const pixel=s.at((x+1)/2,(y+1)/2);
      const [a,b]=project(camera.vp,pixel);
      close(a,0);close(b,0);
    }
  }
}
assert.deepEqual(readSetup(room,new URLSearchParams('x=1&z=8&radius=NaN')),defaults(room));
assert.deepEqual(readSetup(room,new URLSearchParams(defaults(room))),defaults(room));
console.log('Five surface matrices, four eyes, four sphere seams and setup round trips passed.');
