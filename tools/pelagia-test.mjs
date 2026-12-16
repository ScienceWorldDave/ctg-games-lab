import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,createPlayer,spawn,rayHit} from '../dist/game.js';
import {pelagia,swimDemo} from '../dist/pelagia.js';
import {schools} from '../dist/pelagia-school.js';
import {waterAudio} from '../dist/pelagia-audio.js';
import {manta,pilchard} from '../dist/pelagia-mesh.js';
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const a=createPlayer([4.2,3.7],0),b=createPlayer([5.5,4.1],1);
function advance(game,duration,players){
  const n=Math.ceil(duration*60);
  for(let i=0;i<n;i++)game.tick(duration/n,players);
}
const sounds=[];
const g=pelagia(room,(...cue)=>sounds.push(cue));
advance(g,1,[createPlayer([1.2,8.63],0)]);
assert.equal(g.tide.currents.length,0);
advance(g,1,[a,b]);
assert.equal(g.tide.pass.group,2);
assert(g.tide.currents.every(c=>c.link===1));
const p=g.tide.pass;
advance(g,p.time+p.duration/2-g.time,[a,b]);
const [x,y,z]=g.tide.rays[0].p;
assert(y<-.6);
const foot=[x,z].map((v,i)=>room.center[i]+(v-room.center[i])*1.54/(1.54-y));
assert(Math.hypot(...foot.map((v,i)=>v-p.focus[i]))<.001);
assert.equal(sounds.filter(([k])=>k==='call').length,1);
assert.equal(sounds.filter(([k])=>k==='dive').length,1);
advance(g,11,[]);
assert.equal(g.tide.pass,null);
assert.equal(g.tide.currents.length,0);
const solo=pelagia(room);
advance(solo,2,[a]);
assert(!solo.tide.pass);
advance(solo,1.1,[a]);
assert.equal(solo.tide.pass.group,1);
assert(solo.jump(a));assert(!solo.jump(a));
assert.equal(solo.tide.runs.length,1);
const crowd=Array.from({length:20},(_,i)=>createPlayer(spawn(room,i),i));
const live=pelagia(room),sim=schools(room),mirror=schools(room);
for(let i=0;i<960;i++){
  if(i===60)for(const visitor of crowd)live.jump(visitor);
  live.tick(1/60,crowd);
  if(i%15)continue;
  const {count,data}=sim(live);
  assert(count<=3200&&count>2000);
  assert(data.subarray(0,count*8).every(Number.isFinite));
  const snapshot=JSON.parse(JSON.stringify({time:live.time,tide:live.tide}));
  assert.deepEqual(mirror(snapshot).data,data);
  for(const r of live.tide.runs)assert(rayHit(r.p,r.dir,room).wall>=0);
}
const step=pelagia(room),walker=createPlayer([4,5],0);
advance(step,.45,[walker]);
for(let i=0;i<40;i++){walker.point[1]-=.037;step.tick(1/60,[walker]);}
assert.equal(step.tide.runs.length,1);
assert.equal(step.tide.runs[0].dir[1],-1);
for(const build of [manta,pilchard]){
  const {vertices,indices}=build();
  assert(vertices.every(Number.isFinite));
  assert(indices.every(i=>i<vertices.length/10));
}
console.log('Pelagia visitor exclusion, motion, jump, solo and joint passes, projected focus, 20-person mirror and meshes passed');

const voices=[];
const param=()=>({value:0,setTargetAtTime(v){assert(Number.isFinite(v));this.value=v;},
  setValueAtTime(v){this.value=v;},exponentialRampToValueAtTime(v){assert(v>0);},
  linearRampToValueAtTime(v){assert(Number.isFinite(v));}});
function node(){
  return {gain:param(),pan:param(),frequency:param(),Q:param(),playbackRate:param(),
    connect(){},start(){voices.push(this);},stop(){this.stopped=true;}};
}
const ctx={currentTime:0,sampleRate:48000,createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)}),
  createGain:node,createStereoPanner:node,createOscillator:node,createBiquadFilter:node,createBufferSource:node};
const audio=waterAudio(ctx,node(),node());
audio.select(true);audio.score();audio.follow(live.tide);
for(const k of ['rush','call','dive','shoal'])audio.cue(k,[3,4],2);
assert(voices.length>20);
assert.equal(voices.filter(v=>!v.stopped).length,2);
audio.select(false);assert(voices.every(v=>v.stopped));
console.log('Pelagia ambience, spatial automation, cues and release passed');

for(const count of [1,2]){
  const show=pelagia(room);
  const people=Array.from({length:count},(_,i)=>createPlayer(spawn(room,i),i));
  for(let j=0;j<300;j++){
    people.forEach((visitor,i)=>swimDemo(visitor,i,room,show.time,1/60,show.time*1000));
    show.tick(1/60,people);
  }
  assert.equal(show.tide.pass.group,count);
}
console.log('Automatic solo and cooperative demonstrations passed');
