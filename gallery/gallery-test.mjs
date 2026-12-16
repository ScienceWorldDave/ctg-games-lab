import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,createGame} from '../dist/game.js';
import {validate,scaleLayout,flatViews} from '../dist/atlas.js';
import {tracker} from '../dist/tracking.js';
const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const layout=validate(JSON.parse(read('layout.json'))),room=parseGallery(read('CTGWalls.obj'));
assert.deepEqual(layout.surfaces.map(({name,w,h})=>[name,w,h]),[
  ['CTG_Wall1',3100,1200],['CTG_Wall2',2924,1200],
  ['CTG_Wall3',1920,1200],['CTG_Wall4',1920,1200],['CTG_Floor',2400,1920]
]);
for(const scale of [.125,.25,.5,1]){
  const scaled=scaleLayout(layout,scale);
  assert.deepEqual([scaled.width,scaled.height],[Math.round(7420*scale),Math.round(2400*scale)]);
  const [wall1,,wall3,,floor]=scaled.surfaces;
  assert.equal(wall1.x+wall1.w,wall3.x);
  assert.equal(wall3.x+wall3.w,floor.x);
}
for(const {panel,vp} of flatViews(room,layout)){
  if(panel===4)continue;
  const [a,b]=room.walls[panel];
  const project=([x,z])=>x*vp[0]+z*vp[8]+vp[12];
  assert(Math.abs(project(a)+1)<.00001&&Math.abs(project(b)-1)<.00001);
  assert(Math.abs(room.height*vp[5]+vp[13]-1)<.00001);
}
const settings={memory:10,linger:3,spores:1,smooth:125,era:1};
const g=createGame(room,settings,'forest'),t=tracker(room,g,settings);
const a={id:70,x:4,z:3},b={id:'visitor',x:2,z:2};
t.update({players:[a,b]},0);
const p=t.players(0)[0];
t.update({players:[b,{...a,x:5,jump:true}]},80);
assert.equal(t.players(80).length,2);
assert.equal(p.point[0],5);
assert.equal(g.forest.waves.length,1);
for(let j=0;j<12;j++)g.tick(.07,t.players(90));
t.update({players:[{...a,jump:true}]},120);
assert.equal(g.forest.waves.length,1);
assert.equal(t.players(120).length,1);
assert.equal(t.players(630).length,0);
console.log('Atlas edges, tracking identities, jump edge and timeout passed.');
const live={...settings,forestJumps:false,entryWaves:true,beam:1.25,smooth:350,aimMinCm:6};
const forest=createGame(room,live,'forest'),visitors=tracker(room,forest,live);
visitors.update({players:[a]},0);
visitors.update({players:[{...a,jump:true}]},80);
assert.equal(forest.forest.waves.length,1);
visitors.update({players:[]},100);
visitors.update({players:[a]},200);
assert.equal(forest.forest.waves.length,1);
visitors.update({players:[{...a,jump:true}],controls:{forestJumps:true}},250);
assert.equal(forest.forest.waves.length,2);
visitors.update({players:[]},300);
visitors.update({players:[a]},2100);
assert.equal(forest.forest.waves.length,3);
const bugs=createGame(room,live,'bugs'),players=tracker(room,bugs,live);
players.update({players:[a]},0);
players.update({players:[{...a,x:4.3}]},50);
for(let i=1;i<140;i++)players.update({players:[{...a,x:4.3,z:3+.005*(i%2)}]},50+16*i);
assert(Math.abs(players.players(2300)[0].aim[1])<.04);
const both={...a,x:4.3,jump:true,fire:true};
players.update({players:[both]},2300);
players.update({players:[both]},2320);
assert.equal(bugs.shots.length,1);
assert.equal(bugs.bursts.length,1);
bugs.tick(.7,players.players(2320));
players.update({players:[a]},2400);
players.update({players:[{...a,jump:true}]},2420);
assert.equal(bugs.shots.length,2);
console.log('Entry waves, forest toggle, jitter rejection and jump lasers passed.');
