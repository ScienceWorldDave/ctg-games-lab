import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {createHero,heroes,swimTime} from '../dist/hero-model.js';
import {charts,paintBytes,duration,design,heroVersion,turtleChart,sharkChart,sharkBody} from '../dist/hero-design.js';
import {whaleShark} from '../dist/pelagia-whale.js';
import {seaTurtle} from '../dist/pelagia-turtle.js';
import {frames,project,offAxis} from '../dist/spatial.js';
import {parseGallery} from '../dist/game.js';
import {heroRoutes} from '../dist/hero-routes.js';
import {mantaNavigation} from '../dist/pelagia-navigation.js';
import {entrance} from '../dist/school-migration.js';
import {paintSegment} from '../dist/kiosk-brush.js';
import {camera,sharkDetail} from '../heroes/scene.js';
import {fillPaint,texturePixels} from '../heroes/textures.js';
import {client,encode} from '../gallery/school-link.mjs';

const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const eye=[room.center[0],1.54,room.center[1]],wall=frames(room)[entrance],vp=offAxis(wall,eye);
const settings=(spec,key)=>({species:spec.id,...Object.fromEntries(spec.controls.map(c=>[c.key,c[key]??1]))});
const t=createHero('turtle');
assert.deepEqual(t.uv,seaTurtle(false,turtleChart()).uv);
assert(t.uv.every(x=>x>0&&x<1));
for(const {kind,part,start,end} of t.islands){
  const coords=t.uv.subarray(2*start,2*end);
  for(let i=0;i<coords.length;i+=2){
    const x=coords[i]*1536,y=coords[i+1]*768;
    if(kind===28)assert(Math.abs(x-520)<202&&y>190&&y<710);
    else if(part==='belly'||part==='rim')assert(x>1050&&x<1520);
    else if(kind>=32)assert(Math.abs(x-520)<137&&y<180);
    else{
      const left=t.vertices[10*start]<0,fore=kind===30||kind===29&&t.vertices[10*start+2]<0;
      assert(left?x<350:x>690);
      assert(fore?y<375:y>525);
    }
  }
}
for(const reduced of [false,true]){
  const shark=createHero('shark',reduced);
  assert.deepEqual(shark.uv,whaleShark(reduced,sharkChart()).uv);
  assert(shark.uv.every(x=>x>0&&x<1));
  // Measure actual surface distance on the upper back. A planar side UV
  // collapses the last few strips to nearly zero pixels at the spine.
  const {base,uv}=shark,{start,end,nx}=shark.islands[0];
  const target=sharkBody.width/charts.shark.span;
  assert.equal(nx%4,0);
  for(let row=start;row<end;row+=nx+1){
    for(let i=0;i<nx/2;i++){
      const a=row+i,b=row+nx-i;
      assert.equal(uv[2*a],uv[2*b]);
      assert.equal(uv[2*a+1],uv[2*b+1]);
      if(i<nx*.4)continue;
      const arc=Math.hypot(base[3*a]-base[3*a+3],base[3*a+1]-base[3*a+4]);
      const pixels=(uv[2*a+1]-uv[2*a+3])*charts.shark.height;
      assert(Math.abs(pixels-arc*target)<.01,'Uneven texel density across the shark’s back');
    }
  }
  const boxes=new Map();
  for(const {part,side,start,end} of shark.islands){
    const name=part+side;
    const box=boxes.get(name)??[Infinity,Infinity,-Infinity,-Infinity];
    for(let k=start;k<end;k++){
      const x=shark.uv[2*k]*charts.shark.width,y=shark.uv[2*k+1]*charts.shark.height;
      box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);
      box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);
    }
    boxes.set(name,box);
  }
  assert.equal(boxes.size,10);
  for(const [a,l] of boxes)for(const [b,r] of boxes)if(a!==b){
    assert(l[2]<=r[0]+.01||r[2]<=l[0]+.01||l[3]<=r[1]+.01||r[3]<=l[1]+.01,a+' overlaps '+b);
  }
}
for(const x of [1538,1576,1614,1652,1690]){
  assert(sharkDetail(x,445,4,11,18));
  assert(!sharkDetail(x+6,445,50,98,129),'Leading edge must accept paint');
  assert(!sharkDetail(x-6,445,44,65,85),'Skin behind the slit must accept paint');
}
for(const x of [1908,1996])assert(sharkDetail(x,451,99,129,153));
const ink=new Uint8ClampedArray(12),texture=Uint8ClampedArray.of(90,80,70,255,30,40,50,255,60,65,70,255);
const surface={activeTexels:[0,1,2],visible:[1,0,1],projX:[0,1,2],projY:[0,0,0],diameter:5};
paintSegment(surface,{before:ink.slice(),strength:new Uint8Array(3),texture,hardness:100},ink,[0,0],[2,0]);
assert.deepEqual([...ink],[90,80,70,255,0,0,0,0,60,65,70,255]);
// A centre outside the silhouette must still reach its nearest texel.
const outside={...surface,diameter:4},off=[-1.3,0];
const swipe={before:ink.slice(),strength:new Uint8Array(3),texture:null,rgb:[255,0,125],hardness:65};
assert(paintSegment(outside,swipe,ink,off,off));
assert.deepEqual([...ink.slice(0,4)],[255,0,125,255]);
assert(paintSegment(outside,{...swipe,erase:true,before:ink.slice(),strength:new Uint8Array(3)},ink,off,off));
assert.equal(ink[3],0);
const locked=[0,1,0];
fillPaint(ink,locked,[255,0,125],texture,false);
assert.deepEqual([...ink.slice(0,4)],[90,80,70,255]);
assert.equal(ink[7],0);
fillPaint(ink,locked,[255,0,125],null,false);
assert.deepEqual([...ink.slice(0,4)],[255,0,125,255]);
assert.equal(ink[7],0);
for(const {id} of heroes)assert.equal(texturePixels({native:id},{id}),null);
fillPaint(ink,locked,null,null,true);
assert(ink.every(x=>x===0));
console.log('Anatomical UVs, edge strokes, protected features, untinted fills and native restoration passed.');

for(const spec of heroes){
  const {id}=spec,style=settings(spec,'max'),joins=new Set();
  assert.deepEqual(design(style),style);
  assert.throws(()=>design({...style,[spec.controls[0].key]:Infinity}));
  const mesh=createHero(id,true);
  for(const startTime of [0,12,24,36,48,60]){
    const tide={},routes=heroRoutes(room,tide,mantaNavigation(room,tide));
    const job={id,style,start:1000};routes.enqueue(job);routes.enqueue(job);
    routes.update(startTime,999);assert(!tide.heroes[id]);
    let joined=false,previous,prevSpeed,entered=false;
    for(let frame=0;frame<1200;frame++){
      const age=frame/60;
      routes.update(startTime+age,job.start+duration+age*1000);
      const guest=tide.heroes[id],pose=guest.pose;
      assert.equal(guest.id,id);assert(pose.p.every(Number.isFinite));
      if(!frame){
        assert.equal(pose.gate,entrance);
        assert(project(vp,pose.p)[0]>1);
        assert(Math.sin(pose.yaw)<-.99);
      }
      const [x,y]=project(vp,pose.p);
      if(x<1&&x>-.95&&Math.abs(y)<1)entered=true;
      if(previous){
        const speed=60*Math.hypot(...pose.p.map((x,j)=>x-previous.p[j]));
        assert(speed>.26&&speed<4.5,id+' speed '+speed);
        assert(Math.abs(pose.phase-previous.phase)<.1);
        if(!joined&&pose.gate==null){
          assert(entered);
          assert(Math.abs(speed-prevSpeed)<.14);
          assert(Math.cos(pose.yaw-previous.yaw)>.998);
          joins.add(frame);joined=true;
        }
        prevSpeed=speed;
      }
      previous=pose;
    }
    assert(joined);
  }
  assert(joins.size>1,'Approach timing must respond to traffic');
  for(const elapsed of [0,1000,2500,4000,duration]){
    const age=10+elapsed/1000,beat=swimTime(id,age,elapsed),points=mesh.base.slice();
    camera(id,mesh.pose(style,beat),points,1920,1080,age,elapsed,style);
    if(elapsed===duration)assert(points.every((x,i)=>i%3!==0||x>1920));
    if(elapsed===4000){
      const y=points.filter((v,i)=>i%3===1);
      assert(y.reduce((s,x)=>s+x,0)/y.length>600);
    }
  }
  console.log(id,'door, route continuity, varying timing and lower right exit passed');
}

// Exercise the installed applications, with an independent clock and
// ephemeral LAN substitutes. The release must wait for texture staging.
const root=mkdtempSync(join(tmpdir(),'pelagia-handoff-')),vis=join(root,'vis'),stationPath=join(root,'kiosk');
const run=(name,...args)=>execFileSync(process.execPath,[fileURLToPath(new URL(name,import.meta.url)),...args]);
let hub,timer;
try{
  run('install-gallery.mjs',vis);
  const pair=join(vis,'tools/pair-room2.mjs');
  execFileSync(process.execPath,[pair,'127.0.0.1','127.0.0.1']);
  const fish=readFileSync(join(vis,'school-receiver.json'));
  execFileSync(process.execPath,[pair,'--heroes','127.0.0.1','127.0.0.1']);
  assert.deepEqual(readFileSync(join(vis,'school-receiver.json')),fish);
  const donor=join(root,'donor');mkdirSync(donor);writeFileSync(join(donor,'electron.exe'),'test');
  run('install-heroes.mjs',stationPath,donor);
  const app=join(stationPath,'Runtime/resources/app');
  const {station}=await import(pathToFileURL(join(app,'transfer.mjs')));
  const {receiver}=await import(pathToFileURL(join(vis,'school-receiver.mjs')));
  const cfg=JSON.parse(readFileSync(join(vis,'hero-receiver.json')));
  const kiosk=JSON.parse(readFileSync(join(vis,'hero-station.json')));
  let offset=26000;
  hub=receiver(cfg,()=>Date.now()+offset,true);
  hub.server.listen(0,'127.0.0.1');await once(hub.server,'listening');
  kiosk.port=hub.server.address().port;
  const api=station(kiosk,{design,version:heroVersion,size:paintBytes});
  const probe=client(kiosk);
  assert.equal((await api.status()).mode,'Waiting for Pelagia');
  const state={version:heroVersion,playing:true};
  const frame=()=>hub.frame('local',state);
  frame();
  const invalid=encode('a'.repeat(32),settings(heroes[1]),Buffer.alloc(24),heroVersion);
  await assert.rejects(probe.call('prepare',invalid));
  let pixels;
  timer=setInterval(()=>{
    const {pending:p}=frame();
    if(!p)return;
    if(state.ready!==p.id){
      const request={url:'/heroes/'+p.id,method:'GET',headers:{host:'127.0.0.1:8080'}};
      hub.local(request,{writeHead(code){assert.equal(code,200);return this;},end(data){assert.deepEqual(data,pixels);}});
      state.ready=p.id;
    }else if(p.start)state.scheduled=p.id;
  },15);
  for(const [i,spec] of [...heroes,heroes[2],heroes[1]].entries()){
    pixels=randomBytes(paintBytes(spec.id));const style=settings(spec,'min');
    const reply=await api.release({style,pixels});
    assert(Math.abs(reply.start-Date.now()-2400)<500);
    const jobs=frame().schools;
    assert.equal(jobs.length,Math.min(i+1,3));
    assert.deepEqual(jobs.at(-1).style,style);
    assert.equal(jobs.at(-1).id,state.scheduled);
    assert.equal((await api.status()).mode,'Transferring');
    offset+=24000;
  }
  console.log('Independent pairing, paint transfer, staging, clock and repeat-species replacement passed.');
}finally{clearInterval(timer);hub?.close();rmSync(root,{recursive:true,force:true});}
