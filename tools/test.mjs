import {parseGallery,createGame,createPlayer,spawn,unit,sub,length,inside,move} from '../dist/game.js';
import fs from 'node:fs';import assert from 'node:assert/strict';
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8')),settings={beam:1.25,blast:3.6,freeze:10,memory:13,spores:1};
const tick=(game,seconds,players=[])=>{for(let j=0;j<Math.round(seconds*50);j++)game.tick(.02,players);};
const fresh=()=>createPlayer(spawn(room,0),0);
const aim=(g,p,point)=>{p.aim=unit(sub(point,p.point));g.fire(p)};
const game=(era=1,opts={})=>createGame(room,{...settings,era,...opts},'bugs');
for(let i=1;i<=6;i++){
 const g=game(i),p=fresh();
 assert.equal(g.targets.length,24);tick(g,7.2);assert(g.rapid);assert(g.spray.available);
 assert(inside(g.freeze.point,room));assert(inside(g.spray.point,room));
 aim(g,p,g.nuke.point);tick(g,1.3);assert(g.nuke.blast);assert(g.targets.some(t=>t.pop?.arc));
 const s=game(i);tick(s,7.2);const q=fresh();q.point=s.spray.point;tick(s,3,[q]);
 assert(s.spray.radius===4.2&&s.pops>0&&s.pops<24);
 tick(s,4);assert(!s.spray.radius);
 const f=game(i);p.point=f.freeze.point;tick(f,.1,[p]);let start=f.motion;tick(f,1,[p]);assert(f.frozen>0&&start===f.motion);
 tick(f,10);assert(f.frozen===0&&start<f.motion);
 const r=game(i,{beam:3});tick(r,7.2);const team=Array.from({length:20},(_,j)=>createPlayer(spawn(room,j),j));
 aim(r,team[0],r.rapid.point);tick(r,5.4,team);
 assert(r.boost>0);assert(r.shots.every(s=>s.duration===3));assert(r.shots.length>=280);
 console.log(i,'volley',r.shots.length,'arcs',g.targets.filter(t=>t.pop?.arc).length,'sprayed',s.pops);
}
let g=game(),p=fresh();
for(let l=1;l<=6;l++){
 assert.equal(g.level,l);
 for(let j=0;j<1000&&!g.celebration;j++){
  let target=g.targets.find(t=>!t.pop);
  if(target)aim(g,p,target.point);
  g.tick(.06,[]);
 }
 assert(g.celebration>0);tick(g,2.4);assert(Math.abs(g.celebration-.5)<.01);tick(g,2.44);
}
assert.equal(g.level,7);
g=game();p=fresh();
const hit=g.targets[0];aim(g,p,hit.point);
const selected=g.targets.filter(t=>t.pop).length;tick(g,3);assert.equal(g.pops,selected);

for(let i=0;i<8;i++){
 const a=createGame(room,settings,'forest');
 const h=a.forest.trees[i]; assert(inside(h.p,room));
 p.point=h.p;tick(a,.02,[p]);assert.equal(a.forest.awake,0);assert(h.charge>0&&h.charge<.01);
 tick(a,2.24,[p]);assert(Math.abs(h.charge-.5)<.005);
 tick(a,2.3,[p]);assert(h.charge===1&&h.born>0);assert.equal(a.forest.awake,1);
 tick(a,19);assert.equal(a.forest.awake,0);
}

console.log('All six eras, direct hits, timed wipe, ice, spray, eight tree activations and decay passed');
const hint=createGame(room,settings,'forest');
const visitor=fresh();
hint.fire(visitor);assert.equal(hint.forest.waves.length,0);
hint.jump(visitor);assert.equal(hint.forest.waves.length,1);
tick(hint,5.9);
assert.equal(hint.forest.waves.length,1);
assert(hint.forest.trees.every(h=>!h.charge));
tick(hint,2);
assert.equal(hint.forest.waves.length,0);
const tree=hint.forest.trees[4];
visitor.point=tree.paths[1][1];
hint.tick(.016,[visitor]);
assert(tree.contact>0&&tree.charge>0);
tick(hint,4.6,[visitor]);
assert(hint.forest.awake>0);
const debug=game(3);debug.tick(.016,[visitor]);
visitor.travel+=.1;debug.tick(.016,[visitor]);
assert(debug.charge.get(visitor.id).speed>0);
tick(debug,2,[visitor]);assert(debug.charge.get(visitor.id).speed<.001);
visitor.travel+=5;debug.tick(.02,[visitor]);tick(debug,1,[visitor]);
assert.equal(debug.bursts.length,0);assert.equal(debug.charge.get(visitor.id).value,1);
debug.jump(visitor);assert.equal(debug.bursts.length,1);assert.equal(debug.charge.get(visitor.id).value,0);
const quiet=createGame(room,settings,'forest');
for(let i=0;i<200;i++){
 visitor.point=[4+Math.sin(i*.12),3.6+Math.sin(i*.24)];
 quiet.tick(.04,[visitor]);
}
assert.equal(quiet.forest.waves.length,0);assert(quiet.forest.trees.some(t=>t.charge>0)); // Meanders now reach the centre.
console.log('Root step, side branch, jump reveal, trail crossings without waves and jump-only discharge passed');
const config={...settings,linger:4,spores:0,memory:0};
const grove=createGame(room,config,'forest');
const cedar=grove.forest.trees[1];
const one=createPlayer(cedar.p,1),two=createPlayer(cedar.p,2);
tick(grove,1.8,[one,two]);assert(Math.abs(cedar.charge-.4)<.001);
tick(grove,.8);assert(Math.abs(cedar.charge-.2)<.001);
tick(grove,3.8,[two]);assert.equal(cedar.charge,1);
tick(grove,6,[one]);assert.equal(cedar.charge,1);
tick(grove,1);assert(Math.abs(cedar.charge-.75)<.001);
tick(grove,3);assert.equal(cedar.charge,0);
one.point=grove.forest.ferns[3].p;grove.jump(one);tick(grove,.5,[one]);
assert.equal(grove.forest.ferns[3].light,1);
for(const key of ['history','strokes','plants','spores'])assert.equal(grove.forest[key].length,0);
tick(grove,2.5);assert.equal(grove.forest.ferns[3].light,0);
console.log('Shared charge, interrupted discharge, zero settings and ground plants passed');
const layout=createGame(room,settings,'forest'), trunks=layout.forest.trees;
assert.equal(trunks.length,8);
assert.equal(trunks.filter(t=>t.at<10.31).length,2);
assert.equal(trunks.filter(t=>t.at>10.31&&t.at<19.78).length,2);
const old=trunks.find(t=>t.at===10.31);
const reach=t=>t.paths[0].slice(1).reduce((sum,p,i)=>sum+length(sub(p,t.paths[0][i])),0);
assert(trunks.every(t=>reach(t)>4.5&&inside(t.paths[0].at(-1),room)));
assert(old&&trunks.every(t=>t===old||reach(old)>reach(t)));
for(const trunk of trunks)for(const point of trunk.paths[0]){
 if(!inside(point,room))continue;
 layout.tick(.016,[createPlayer(point,0)]);
 assert(trunk.contact&&trunks.every(t=>t===trunk||!t.contact));
}
console.log('Corner span and isolated contact passed. Corner root path',reach(old).toFixed(2),'m');
