import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,createPlayer,spawn,rayHit} from '../dist/game.js';
import {pelagia,swimDemo} from '../dist/pelagia.js';
import {orbitCamera} from '../dist/render.js';
import {schools,floorOrientation,nearCount,deepCount} from '../dist/pelagia-school.js';
import {waterAudio} from '../dist/pelagia-audio.js';
import {manta,pilchard,scallop} from '../dist/pelagia-mesh.js';
import {body,fishGap,rayGap,traffic} from '../dist/pelagia-avoidance.js';
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const a=createPlayer([4.2,3.7],0),b=createPlayer([5.5,4.1],1);
function advance(game,duration,players){
  const n=Math.ceil(duration*60);
  for(let i=0;i<n;i++)game.tick(duration/n,players);
}
// A same-depth crossing is unsafe even before the capsules overlap.
// Parallel fish can remain close, and two vertically separated paths do
// not trigger a false solid-sphere collision.
{
  const animal=(x,y,z,yaw,vx,vz)=>({wx:x,wy:y,wz:z,yaw,pitch:0,size:.3,vx,vy:0,vz,
    avoidX:0,avoidY:0,avoidZ:0});
  const distant={pose:()=>({p:[100,100,100],yaw:0,pitch:0,bank:0,phase:0,lift:1,size:1})};
  const a=animal(-.48,0,0,Math.PI/2,1,0),b=animal(0,0,-.48,Math.PI,0,1);
  const avoid=traffic([a,b],distant);
  avoid.prepare(0,1/30);
  assert(fishGap(a,b)>.25);
  assert(Math.hypot(a.avoidX,a.avoidY,a.avoidZ)>.015);
  b.wy=.8; a.avoidX=a.avoidY=a.avoidZ=0;b.avoidX=b.avoidY=b.avoidZ=0;
  avoid.prepare(1/15,1/30);
  assert.equal(Math.hypot(a.avoidX,a.avoidY,a.avoidZ),0);
  // Physically overlapped capsules separate without changing headings.
  b.wy=0;b.wx=-.42;b.wz=0;b.yaw=a.yaw;body(a);body(b);
  const before=fishGap(a,b);avoid.separate(0,1/60,5);
  assert(fishGap(a,b)>before&&a.yaw===b.yaw);
}
const sounds=[];
const g=pelagia(room,(...cue)=>sounds.push(cue));
assert.equal(g.garden,false,'The gallery GLSL garden constant must be a boolean');
advance(g,1,[createPlayer([1.2,8.63],0)]);
assert.equal(g.tide.currents.length,0);
advance(g,1,[a,b]);
assert.equal(g.tide.pass.group,2);
assert(g.tide.currents.every(c=>c.link===1));
const p=g.tide.pass;
advance(g,p.arrival-g.time,[a,b]);
const [x,y,z]=g.tide.rays[0].p;
assert(y<-.55);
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
let bodyContacts=0,rayContacts=0,observations=0;
function checkTraffic(data,count,rays){
  const grid=new Map(),key=(x,y,z)=>x+256*y+65536*z;
  for(let i=0;i<count;i++){
    const k=i*8,a={wx:data[k],wy:data[k+1],wz:data[k+2],size:data[k+3],yaw:data[k+4],pitch:data[k+5]};
    body(a);
    const x=Math.floor(a.wx*2),y=Math.floor(a.wy*2),z=Math.floor(a.wz*2);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
      const bucket=grid.get(key(x+dx,y+dy,z+dz));if(!bucket)continue;
      for(const b of bucket){
        if(Math.hypot(a.wx-b.wx,a.wy-b.wy,a.wz-b.wz)>a.half+a.radius+b.half+b.radius)continue;
        if(fishGap(a,b)<-.015)bodyContacts++;
      }
    }
    const cell=key(x,y,z);if(!grid.has(cell))grid.set(cell,[]);grid.get(cell).push(a);
    for(const r of rays)if(rayGap(a,r)<-.025)rayContacts++;
    observations++;
  }
}
for(let i=0;i<960;i++){
  if(i===60)for(const visitor of crowd)live.jump(visitor);
  live.tick(1/60,crowd);
  if(i%15)continue;
  const {count,data}=sim(live);
  assert.equal(count,nearCount+deepCount);
  assert.equal(count,1014);
  assert(data.subarray(0,count*8).every(Number.isFinite));
  const snapshot=JSON.parse(JSON.stringify({time:live.time,tide:live.tide}));
  assert.deepEqual(mirror(snapshot).data,data);
  checkTraffic(data,count,live.tide.rays);
  for(const r of live.tide.runs)assert(rayHit(r.p,r.dir,room).wall>=0);
}
assert(bodyContacts<observations*.002,'Keep conservative fish-envelope contacts rare in dense schools');
assert(rayContacts<observations*.0003,'Keep conservative ray-envelope contacts rare under crowd interaction');
console.log('Predictive traffic and sampled collision clearances:',{observations,bodyContacts,rayContacts});
const step=pelagia(room),walker=createPlayer([4,5],0);
advance(step,.45,[walker]);
for(let i=0;i<40;i++){walker.point[1]-=.037;step.tick(1/60,[walker]);}
assert.equal(step.tide.runs.length,1);
assert.equal(step.tide.runs[0].dir[1],-1);
for(const build of [manta,pilchard,()=>scallop(room.center)]){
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
for(const k of ['rush','call','dive','shoal','pearl','flush','knock','clunk'])audio.cue(k,[3,4],2);
assert(voices.length>20);
assert.equal(voices.filter(v=>!v.stopped).length,2);
audio.select(false);assert(voices.every(v=>v.stopped));
console.log('Pelagia ambience, spatial automation, cues and release passed');

for(const count of [1,2]){
  const show=pelagia(room);
  const people=Array.from({length:count},(_,i)=>createPlayer(spawn(room,i),i));
  for(let j=0;j<400;j++){
    people.forEach((visitor,i)=>swimDemo(visitor,i,room,show.time,1/60,show.time*1000));
    show.tick(1/60,people);
  }
  assert.equal(show.tide.pass.group,count);
}
console.log('Automatic solo and cooperative demonstrations passed');

// The same swimmers peel off, hold station and retreat. A turn or a
// tracking jump must never drag or teleport a fish with the visitor.
const [cx,cz]=room.center;
function footOf(p,k){
  const m=1.54/(1.54-Math.min(0,p[k+1]));
  return [cx+(p[k]-cx)*m,cz+(p[k+2]-cz)*m];
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const chimes=[];
const reef=pelagia(room,k=>chimes.push(k)),guest=createPlayer([cx-1.45,cz],9);
const original=reef.tide.fish.slice(),total=schools(room)(reef).count;
let before=original,first=Infinity,fastCorrections=0,watched=0;
function watch(speed,frames,quiet=false){
  for(let i=0;i<frames;i++){
    guest.point[0]+=speed/60;
    reef.tick(1/60,[guest]);
    const after=reef.tide.fish,c=reef.tide.currents[0];
    if(c.visiting)first=Math.min(first,reef.time);
    assert.equal(original.length,after.length);
    if(quiet)assert(c.shy&&!c.visiting&&!c.calm);
    for(let k=0;k<after.length;k+=8){
      assert.equal(original[k+3],after[k+3]);
      const displacement=distance(footOf(before,k),footOf(after,k));
      // A rare collision guard may add millimetres to a normal swimming
      // step. Bound the maximum and the frequency; do not permit a snap.
      assert(displacement<.075);
      watched++;if(displacement>=.055)fastCorrections++;
      assert(Math.abs(before[k+4]-after[k+4])<.20);
      assert.notEqual(before[k+7],after[k+7]);
      if(quiet&&c.quietSince&&reef.time-c.quietSince>1&&after[k+1]<0)
        assert(distance(footOf(after,k),guest.point)>1.15);
    }
    before=after.slice();
  }
}
watch(.725,120);
assert(first<2);
watch(0,210);
assert(reef.tide.currents[0].visiting>=4);
assert.equal(chimes.filter(k=>k==='pearl').length,1);
assert(reef.tide.pearl>.99);
assert.equal(schools(room)(reef).count,total);
let leftSchool=0;
for(let k=0;k<original.length;k+=8){
  const poses=reef.tide.fish;
  if(poses[k+6]>1.6&&distance(footOf(poses,k),room.center)<1.25&&
    distance(footOf(original,k),room.center)>1.7)leftSchool++;
}
assert(leftSchool>0);
watch(2.7,51);
assert(reef.tide.pearl<.2);
watch(0,172,true);
// Interrupt the recovery with brisk walking under the run threshold.
watch(-1.42,39,true);
watch(0,300,true);
watch(0,70);
assert(fastCorrections<watched*.0005);
assert(reef.tide.currents[0].visiting>0);
assert.equal(schools(room)(reef).count,total);
const duet=pelagia(room),scout=createPlayer([3,4],2),other=createPlayer([7.9,4],3);
advance(duet,3,[scout,other]);
for(let i=0;i<32;i++){
  scout.point[1]-=.04;
  duet.tick(1/60,[scout,other]);
}
advance(duet,1,[scout,other]);
assert(duet.tide.currents[0].shy&&!duet.tide.currents[1].shy);
assert(duet.tide.currents[1].visiting>0);
advance(duet,.8,[other]);
advance(duet,.8,[scout,other]);
assert(duet.tide.currents.find(c=>c.id===scout.id).shy);
assert(JSON.stringify(live.tide).length<128*1024);
console.log('School continuity, bounded turns, pearl, walking, per-person retreat, restart and full five-second recovery passed');

for(const hz of [4,15,30,60,120]){
  const dt=1/hz,sim=pelagia(room),v=createPlayer([cx-2,cz],1);
  sim.tick(0,[v]);
  for(let i=0;i<hz;i++){
    v.point[0]+=dt*.9;
    sim.tick(dt,[v]);
    assert(!sim.tide.currents[0].shy);
  }
  for(let i=0;i<hz;i++){
    v.point[0]+=dt*2.2;
    sim.tick(dt,[v]);
  }
  const c=sim.tide.currents[0];
  assert(c.shy);
  for(let i=0;i<7*hz&&c.shy;i++)sim.tick(dt,[v]);
  assert(!c.shy&&sim.time-c.quietSince>=5&&sim.time-c.quietSince<=5+dt+.001);
}
console.log('Recovery clock passed at 4, 15, 30, 60 and 120 Hz');

{
  const bias=floorOrientation(room),[cx,cz]=room.center;
  const X=cx+3,Y=-.77,Z=cz,foot=[cx+2,cz];
  const guest={p:foot,fade:1},baseline=bias(X,Y,Z);
  assert(baseline>.95&&baseline<=1);
  // A visitor's selection and tracking fade must not change projection.
  assert.equal(bias(X,Y,Z,[guest]),baseline);
  assert.equal(bias(X,Y,Z,[{...guest,fade:0}]),baseline);
  assert.equal(bias(X,Y,Z,[{...guest,fade:.5}]),baseline);
  assert.equal(bias(cx,0,cz),baseline);
  assert.equal(bias(cx,.9,cz),0);
  assert.equal(bias(cx,1.54,cz),0);
  // Traverse the actual Wall 1 seam, not an axis-aligned bounding box.
  const [a,b]=room.playableWalls[3],mid=a.map((v,i)=>(v+b[i])/2);
  const edge=b.map((v,i)=>v-a[i]),len=Math.hypot(...edge);
  const normal=[-edge[1]/len,edge[0]/len];
  if(normal[0]*(cx-mid[0])+normal[1]*(cz-mid[1])<0)normal.forEach((v,i)=>normal[i]=-v);
  function at(margin,y){
    const x=mid[0]+normal[0]*margin,z=mid[1]+normal[1]*margin,k=(1.54-y)/1.54;
    return bias(cx+(x-cx)*k,y,cz+(z-cz)*k);
  }
  for(const y of [-1.2,-.4,-.1,0,.1]){
    for(const m of [-.4,0,.1,1.0])assert(Math.abs(at(m,y)-baseline)<1e-8);
    assert.equal(at(-2,y),0);
  }
  let last=at(.4,.12);
  for(let y=.14;y<.92;y+=.02){
    const next=at(.4,y);
    assert(next<=last+1e-9&&last-next<.04,'Height correction tapers rather than switching at floor level');
    last=next;
  }
  last=at(-1.8,-.5);
  for(let m=-1.78;m<.20;m+=.02){
    const next=at(m,-.5);
    assert(next>=last-1e-9&&next-last<.04,'Wall seam correction has a broad continuous taper');
    last=next;
  }
  const {overhead,count}=schools(room)(live);
  assert(overhead.subarray(0,count-nearCount).every(v=>v===0));
  assert(overhead.subarray(count-nearCount,count).some(v=>v>0));

  // Reproduce the single visitor near Wall 1. Measure the appearance
  // coefficient frame by frame across several curious-fish approaches.
  const wallGuest=createPlayer(mid.map((v,i)=>v+(room.center[i]-v)*.12),0);
  const edgeGame=pelagia(room),shoals=schools(room);
  const previous=new Float32Array(3200);
  let samples=0,weak=0,jump=0;
  for(let i=0;i<600;i++){
    edgeGame.tick(1/60,[wallGuest]);
    const {data,count,overhead}=shoals(edgeGame);
    for(let j=count-nearCount;j<count;j++){
      if(data[8*j+6]<=1.5)continue;
      samples++;if(overhead[j]<.3)weak++;
      if(i>0)jump=Math.max(jump,Math.abs(previous[j]-overhead[j]));
    }
    previous.set(overhead);
  }
  assert(samples>1000&&weak/samples<.025,'Curious fish normally retain their overhead look near Wall 1');
  assert(jump<.06,'No rapid frame-to-frame perspective change for curious fish');
  console.log('Wall 1 floor orientation, continuous seam and height taper passed',{samples,weak,jump});
}
{
  globalThis.window={devicePixelRatio:1};
  const events=new Map(),canvas={clientWidth:960,clientHeight:540,setPointerCapture(){},
    addEventListener(type,fn){if(!events.has(type))events.set(type,[]);events.get(type).push(fn);}};
  const send=(type,props)=>events.get(type).forEach(fn=>fn({button:0,pointerId:1,preventDefault(){},...props}));
  const controls=orbitCamera(canvas,room),gallery=controls.camera();
  controls.world.set(true);
  const start=controls.camera();
  const pointer=(type,clientX,clientY,props)=>send('pointer'+type,{clientX,clientY,...props});
  pointer('down',70,40);pointer('move',150,100);pointer('up',150,100);
  const rotated=controls.camera();
  assert.notDeepEqual(start.world.normal,rotated.world.normal);
  pointer('down',100,100,{shiftKey:true});pointer('move',140,80);pointer('up',140,80);
  const moved=controls.camera();
  assert.notDeepEqual(moved.eye,rotated.eye);
  assert(moved.world.normal.every((n,i)=>Math.abs(n-rotated.world.normal[i])<1e-6));
  send('wheel',{deltaY:-200});
  const zoomed=controls.camera();
  assert(zoomed.world.radius<moved.world.radius);
  pointer('down',80,40);pointer('down',160,40,{pointerId:2});
  pointer('move',230,40,{pointerId:2});
  assert(controls.camera().world.radius<zoomed.world.radius);
  pointer('cancel',230,40,{pointerId:2});pointer('up',80,40);
  controls.reset();assert.deepEqual(controls.camera(),start);
  controls.world.set(false);assert.deepEqual(controls.camera(),gallery);
  delete globalThis.window;
  console.log('Independent gallery and world views, orbit, pan, wheel, pinch and reset passed');
}

// Test every route phase, from distant water through the arch to the
// sand basin. A visitor target is locked ahead of the gate; no teleports,
// backtracking or stalls are allowed even for a peripheral invitation.
{
  const {mantaNavigation,circuit}=await import('../dist/pelagia-navigation.js');
  const round=a=>Math.atan2(Math.sin(a),Math.cos(a));
  for(const point of [room.center,[.85,1],[8.87,1.7],[1.7,6.71],[8.93,5.7]]){
    const tide={},nav=mantaNavigation(room,tide);
    tide.pass=nav.invite(1.7,point,1);
    const p=tide.pass,under=nav.point(p.arrival,0);
    assert(Math.hypot(under[0]-p.x,under[1]+.57,under[2]-p.z)<.001);
    let old=nav.poses(0,[]),arch=[false,false],far=[false,false],near=[false,false];
    for(let t=.04;t<circuit;t+=.04){
      const rays=nav.poses(t,old);
      assert(Math.hypot(...rays[0].p.map((v,k)=>v-rays[1].p[k]))>9.5,'Maintain generous clearance at all edited route crossings');
      for(const [j,r] of rays.entries()){
        const b=old[j],d=r.p.map((x,k)=>x-b.p[k]),v=Math.hypot(...d)/.04;
        assert(v>1.3&&v<2.65,'Continuous forward swimming speed');
        assert(Math.abs(round(r.yaw-b.yaw))<.90*.04,'Bounded yaw rate');
        assert(Math.abs(r.pitch-b.pitch)<.95*.04,'Bounded pitch rate');
        assert(Math.abs(r.bank-b.bank)<1.2*.04,'Smooth banking');
        const heading=Math.atan2(d[0],-d[2]);
        assert(Math.cos(heading-r.yaw)>.995,'Heading follows actual displacement');
        const x=r.p[0]-cx,z=r.p[2]-cz;
        if(Math.abs(x+13.4)<.2&&Math.abs(z)<.2&&r.p[1]>.3&&r.p[1]<2.6)arch[j]=true;
        if(Math.hypot(x,z)>18)far[j]=true;
        if(Math.hypot(x,z)<2&&r.p[1]<0)near[j]=true;
      }
      old=rays;
    }
    assert(arch[0]&&far.every(Boolean)&&near[0]&&!arch[1],'Large ray uses the arch and close pass; small ray follows the edited outer route');
  }
  console.log('Full reef circuits, arch traversal, safe visitor passes and continuous ray velocity passed');
}

{
  const {treasureSite,treasurePose,impact,shut,returnAt,resetAt}=await import('../dist/pelagia-treasure.js');
  const {armSteps,flounder}=await import('../dist/pelagia-wildlife.js');
  // The eyes use their own material, each a single matching cornea/iris
  // surface. Never paint a bright fixed highlight or share octopus eyes.
  const fish=flounder(),previewFish=flounder(true),eyes=[[],[]];
  assert.deepEqual(fish.indices,previewFish.indices);
  for(let i=0;i<fish.vertices.length;i+=10){
    const [x,y,z,nx,ny,nz,r,g,b,m]=fish.vertices.subarray(i,i+10);
    if(m!==23)continue;
    assert.deepEqual(fish.vertices.subarray(i,i+10),previewFish.vertices.subarray(i,i+10));
    assert(z<-.40&&y>0&&Math.abs(x)<.07+.031);
    assert(Math.max(r,g,b)<.8&&ny>0&&Math.abs(Math.hypot(nx,ny,nz)-1)<.001);
    eyes[+(x>-.02)].push([x,y,z,r,g,b,nx,ny,nz]);
  }
  for(const eye of eyes){
    assert(eye.length>500,'Two distinct eyes with radial iris detail');
    for(const axis of [0,2]){
      const p=eye.map(v=>v[axis]),width=Math.max(...p)-Math.min(...p);
      assert(width>.030&&width<.056,'Keep the corneas small relative to the fish');
    }
    const mean=i=>eye.reduce((v,p)=>v+p[i],0)/eye.length;
    assert(mean(8)<-.14,'Each cornea faces forward');
    assert(Math.sign(mean(6))===(eye===eyes[0]?-1:1),'The eyes face outwards');
    const heights=eye.map(v=>v[1]);
    assert(Math.max(...heights)-Math.min(...heights)<.037,'Keep the cornea shallow');
    assert(eye.some(v=>v[3]<.07)&&eye.some(v=>v[3]>.38),'Iris surrounds a dark pupil');
  }
  assert(!fish.vertices.some((x,i)=>i%10===9&&x===16));
  console.log('Flounder proportions, iris pigment and matching renderer geometry passed');
  const {cofferRig}=await import('../dist/pelagia-coffer.js');
  const {frames,project,offAxis}=await import('../dist/spatial.js');
  const site=treasureSite(room),eye=[cx,1.54,cz];
  const wall=offAxis(frames(room)[0],eye,.08,120);
  const [x,y,z]=site.home;
  assert(Math.hypot(cx+(x-cx)*1.54/(1.54-y)-site.foot[0],cz+(z-cz)*1.54/(1.54-y)-site.foot[1])<.001);
  const events=[],game=pelagia(room,k=>events.push(k));
  const visitors=[createPlayer([...site.foot],0),createPlayer([...site.foot],1)];
  advance(game,.5,[]);assert.equal(game.tide.treasure.age,-1);
  advance(game,resetAt+1,visitors);
  assert.equal(game.tide.treasure.age,-1);
  assert.deepEqual(events.filter(x=>['flush','knock','clunk'].includes(x)),['flush','knock','clunk']);
  advance(game,.6,[]);advance(game,.2,visitors);
  assert.equal(events.filter(x=>x==='flush').length,2);
  const pose=t=>treasurePose(site,t,t);
  assert.equal(pose(-1).fish.buried,1);
  assert.equal(pose(impact).lid,0);
  assert(pose(impact+.55).lid>1.7);
  assert(!pose(2.6).fish.visible&&pose(2.6).reach===0);
  assert(pose(4).lift>0&&pose(4).grip===0);
  assert.equal(pose(5.16).grip,1);
  assert(pose(5.61).grip===1&&pose(5.61).load>0&&pose(5.61).lid<pose(5.16).lid);
  assert.equal(pose(6.18).grip,0);
  assert(pose(6.6).retract===1&&pose(6.6).lid>0);
  assert.equal(pose(shut+.35).lid,0);
  assert(pose(returnAt).fish.visible);
  assert.deepEqual(pose(resetAt).fish.p,site.home);
  const build=cofferRig(room),preview=cofferRig(room,true);
  const materials=new Map();
  assert(pose(2.41).aperture<pose(3.9).aperture&&pose(2.1).flush<pose(3.5).flush);
  assert.equal(pose(0).fish.power,0);
  assert.equal(pose(resetAt).fish.power,0);
  // Measure the rendered mesh in chest space, then in the moving lid's frame.
  const lengths=[],motion=new Map();
  const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
  function checkDen(v,rest,state){
    const eyes=[[],[]],tips=[],rings=new Map(),cups=[];
    const C=Math.cos(site.yaw),S=Math.sin(site.yaw),[ax,ay,az]=site.anchor;
    const b=Math.cos(state.lid),d=Math.sin(state.lid),extended=new Set();
    let arm=-1,inner=Infinity,over=Infinity,outer=Infinity;
    for(let i=0;i<v.length;i+=10){
      const m=v[i+9];
      // Each arm starts with its own web. Only count skin and suckers.
      if(m===22&&v[i-1]!==22)arm++;
      if(m!==15&&m!==20&&!(arm<0&&m===16))continue;
      const x=C*(v[i]-ax)-S*(v[i+2]-az),z=S*(v[i]-ax)+C*(v[i+2]-az),y=v[i+1]-ay;
      if(arm<0){
        const j=i/10*3;
        assert(distance([x,y,z],rest.subarray(j,j+3))<.225,'Keep the head low and seated');
        if(m===16)eyes[+(rest[j]>-.12)].push([x,y,z]);
      }else if(m===15){
        tips[arm]=[x,y,z];
        // The fourth arm in web order reaches. Its material coordinate
        // labels each ring of the tube even as its spine unrolls.
        if(arm===3){
          const station=rest[i/10*3+1];
          if(!rings.has(station))rings.set(station,[]);
          rings.get(station).push([x,y,z]);
        }
      }
      if(arm===3&&m===20)cups.push([rest[i/10*3+1],z]);
      if(y>1.8)extended.add(arm);
      if(y>1.15&&(arm<0||state.reach===0||state.age>=6.4))
        assert(Math.hypot((y-1.15)/.72,z/.78)<1,'Folded animal must fit under the closed lid');
      const Y=(y-1.15)*b-(z+.76)*d,Z=(y-1.15)*d+(z+.76)*b;
      const gap=Math.max(Math.abs(Y-.039)-.056,Math.abs(Z-1.554)-.0355);
      assert(gap>=(m===20?-.004:0),'Only soft sucker rims can compress against the rail');
      if(m===20){
        inner=Math.min(inner,Math.max(Math.abs(Y+.017),Math.abs(Z-1.554)-.0355));
        over=Math.min(over,Math.max(Math.abs(Z-1.5895),Math.abs(Y-.039)-.056));
        outer=Math.min(outer,Math.max(Math.abs(Y-.095),Math.abs(Z-1.554)-.0355));
      }
    }
    assert.equal(arm+1,8);
    const centre=points=>[0,1,2].map(k=>points.reduce((n,p)=>n+p[k],0)/points.length);
    const [left,right]=eyes.map(centre);
    assert(right[1]-left[1]>.21&&left[2]>right[2],'Both eyes follow the tilted hood');
    motion.set(state.age,[left,right,tips[0],tips[1]]);
    const line=Array.from(rings.values(),row=>centre(row.slice(0,-1)));
    assert.equal(line.length,armSteps+1);
    if(state.age>=3.3&&state.age<5.65){
      // Local +Z faces the gallery. Measure real sucker vertices against
      // the interpolated spine, independent of the camera or mesh roll.
      const stations=[...rings.keys()];
      let facing=0,samples=0;
      for(const [station,z] of cups){
        const u=(station-stations[0])/(stations.at(-1)-stations[0]);
        if(u<.32||u>.5)continue;
        const t=u*armSteps,j=Math.floor(t),depth=line[j][2]+(line[j+1][2]-line[j][2])*(t-j);
        facing+=z-depth;samples++;
      }
      assert(facing/samples>.056,'Present the broad sucker rows to the room through the pull');
    }
    let length=0;
    for(let i=1;i<line.length;i++){
      const spacing=distance(line[i-1],line[i]);
      assert(spacing>.04&&spacing<.057,'Keep the skin evenly spaced through the curl');
      length+=spacing;
    }
    lengths.push(length);
    if(state.grip===1||!state.reach){
      const span=distance(line[0],line.at(-1));
      assert(state.grip===1?span>1.7:span<.9,'Reach by unfurling and tuck the tip back into a coil');
    }
    assert(extended.size<=1,'Only one arm should lift out of the chest');
    if(state.grip===1){
      assert.equal(extended.size,1);
      assert(Math.max(inner,over,outer)<.02,'Suckers must wrap all three faces of the moving lip');
    }
    return line;
  }
  for(const age of [-1,0,1.35,impact,impact+.01,2.08,2.4,3.35,3.7,4.32,4.51,4.82,5.14,5.6,5.75,5.89,5.95,6.07,6.14,6.21,6.25,6.32,6.45,6.58,shut-.01,shut,12,16]){
    const snapshot={time:age+18,tide:{treasure:{age}}};
    const {vertices,indices,capacity,rest,opaque,pose:state}=build(snapshot);
    assert.equal(rest.length,vertices.length*.3);
    assert(rest.every(Number.isFinite)&&rest.byteLength<=capacity[2]);
    assert(opaque<=indices.length&&opaque%3===0);
    for(let i=0;i<indices.length;i++)assert.equal(vertices[10*indices[i]+9]===18,i>=opaque);
    // Both renderers and all poses must keep the same animal-space
    // coordinates. Only the articulated world positions should move.
    const software=preview(snapshot);
    assert.deepEqual(software.rest,rest);
    const seen=new Map();
    for(let i=0;i<vertices.length;i+=10){
      const m=vertices[i+9];
      if(![15,17,20,21,22,23].includes(m))continue;
      for(let k=0;k<3;k++)assert.equal(software.vertices[i+k],vertices[i+k]);
      if(!seen.has(m))seen.set(m,[]);
      const j=i/10*3;
      seen.get(m).push(rest[j],rest[j+1],rest[j+2]);
    }
    for(const [m,points] of seen){
      if(materials.has(m))assert.deepEqual(points,materials.get(m));
      else materials.set(m,points);
    }
    assert.equal(seen.has(15),state.lid>0);
    if(state.lid>0)checkDen(vertices,rest,state);
    assert(vertices.every(Number.isFinite)&&indices.every(i=>i<vertices.length/10));
    assert(vertices.byteLength<=capacity[0]&&indices.byteLength<=capacity[1]);
    // Wood, trim and octopus must remain inside Wall 2 throughout.
    for(let k=0;k<vertices.length;k+=10){
      if(![12,13,15,20,22].includes(vertices[k+9]))continue;
      const [u,v,d]=project(wall,vertices.subarray(k,k+3));
      assert(d>0&&Math.abs(u)<1&&Math.abs(v)<1);
    }
    const saved=vertices.slice();
    assert.deepEqual(build(JSON.parse(JSON.stringify(snapshot))).vertices,saved);
  }
  // Sample between the key poses. A stopped curl followed by a whip
  // can still have plausible endpoints and exactly the right arm length.
  let previous,tipVelocity;
  const verticalTravel=[0,0,0,0];
  for(let i=0;i<=88;i++){
    const age=2.2+i/20;
    const batch=build({time:age+18,tide:{treasure:{age}}});
    const line=checkDen(batch.vertices,batch.rest,batch.pose);
    const top=Math.max(...line.map(p=>p[1])),tip=line.at(-1),resting=motion.get(age);
    if(previous){
      if(age>=3.4&&age<=4.4)assert(top-previous.top>.015,'The leading bend should keep rising');
      if(age>=3.3&&age<=4.95){
        const velocity=tip.map((x,k)=>(x-previous.tip[k])*20);
        if(tipVelocity)assert(distance(velocity,tipVelocity)<1.2,'Unfurl without snapping the tip');
        tipVelocity=velocity;
      }
      resting.forEach((p,j)=>verticalTravel[j]+=Math.abs(p[1]-previous.resting[j][1]));
    }
    previous={top,tip,resting};
  }
  assert(verticalTravel.every(d=>d<.055),'Head and resting arms should slide without bobbing');
  assert(Math.max(...lengths)/Math.min(...lengths)<1.07,'Roll up the reach without stretching the mesh');
  for(const [i,point] of motion.get(2.4).entries()){
    const displacement=distance(point,motion.get(3.7)[i]);
    assert(displacement>.022&&displacement<.18,'Both eyes and both front arms must adjust subtly');
  }
  console.log('Tilted head, settling arms and coiled reach passed');
  assert.deepEqual([...materials.keys()].sort(),[15,17,20,21,22,23]);
  console.log('Animal skin coordinates, arm contact, bubbles and software/gallery geometry passed');
  console.log('Floor trigger, chest on Wall 2, complete reveal, reburial, rearming and live poses passed');
}
