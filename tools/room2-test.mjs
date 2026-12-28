import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {parseGallery} from '../dist/game.js';
import {pilchard} from '../dist/pelagia-mesh.js';
import {pelagia} from '../dist/pelagia.js';
import {frames,offAxis,project} from '../dist/spatial.js';
import {entrance,exit} from '../dist/school-migration.js';
import {bytes,chart,design,timing,member,population,ranges,schoolMesh} from '../dist/school-design.js';
import {version,client,encode} from '../gallery/school-link.mjs';

const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const eye=[room.center[0],1.54,room.center[1]],views=frames(room).map(s=>offAxis(s,eye));
const game=pelagia(room),t=game.tide,plan=timing();
assert.equal(entrance,0);assert.equal(exit,3);
assert.ok(member(0,72,plan).enter<member(71,72,plan).leave);
const original=pilchard(),mesh=schoolMesh(original),raw=chart(original);
assert.equal(mesh.indices.length,original.indices.length);
for(let j=0;j<original.indices.length;j++){
 const k=mesh.indices[j]*10,a=original.indices[j]*10;
 assert.deepEqual(original.vertices.slice(a,a+10),mesh.vertices.slice(k,k+10));
 const [x,y]=raw.geometry.slice(j*15+9,j*15+11);
 assert.ok(x>=0&&y>=0&&x<=1&&y<=1);
}
const hi=design(Object.fromEntries(Object.entries(ranges).map(([k,[,v]])=>[k,v])));
const lo=design(Object.fromEntries(Object.entries(ranges).map(([k,[v]])=>[k,v])));
assert.throws(()=>design({...lo,eye:NaN}));assert.throws(()=>design({...hi,width:9}));
const jobs=[];
let maxSeen=0;
for(let s=0;s<8;s++){
 const start=1700000000000+s*30000;
 const style=s<6?lo:s===6?hi:lo;
 const job={id:(s+1).toString(16).padStart(32,'0'),slot:s%6+1,style,start,plan};
 jobs.push(job);game.acceptSchool(job);game.acceptSchool(job);
 let entry=0,departure=0,first=Infinity,last=0;
 const outgoing=jobs[s-5];
 for(let i=0;i<=440;i++){
  const elapsed=i/20;
  game.tick(.05,[],undefined,start+elapsed*1000);
  assert.ok(t.fish.every(Number.isFinite));
  const n=t.fish.length/8;
  maxSeen=Math.max(n,maxSeen);assert.ok(n<=984);
  if(!t.schools)continue;
  assert.equal(t.schools.reduce((sum,g)=>sum+g.count,0),n);
  for(let j=0;j<t.gates.length;j+=2){
   const index=t.gates[j],gate=t.gates[j+1],id=t.schools.find(g=>index>=g.start&&index<g.start+g.count).id;
   const [x,y,z]=project(views[gate],t.fish.slice(index*8,index*8+3)),v=(1+y)*.5;
   assert.ok(z>0&&v>.15&&v<.5,'door at '+v);
   if(gate===entrance){
    assert.equal(id,job.id);
    if(x<=1){first=Math.min(first,elapsed);last=elapsed;}
    if(Math.abs(x-1)<.02)entry++;
   }else{
    assert.equal(gate,exit);
    assert.equal(id,outgoing?.id);
    if(Math.abs(x+1)<.02)departure++;
   }
  }
 }
 assert.ok(entry>0&&departure>0);
 assert.ok(Math.abs(first-plan.arrival)<.1);
 assert.ok(last>=plan.arrival+plan.spread);
 assert.deepEqual(t.schools.filter(g=>g.id).map(g=>g.id),jobs.slice(-5).map(g=>g.id));
 assert.equal(t.schools.at(-1).count,population(style));
 assert.equal(t.gates.length,0);
}
const fresh=pelagia(room);
for(const j of jobs.slice(-5))fresh.acceptSchool(j,true);
fresh.tick(.016,[]);
assert.deepEqual(fresh.tide.schools.map(g=>g.id),jobs.slice(-5).map(g=>g.id));
console.log('Mesh, 8 FIFO replacements, projection gates, reload and overlapping handoff passed. Peak near fish',maxSeen);
const dir=mkdtempSync(join(tmpdir(),'ctg-room2-'));
const tool=name=>fileURLToPath(new URL('./'+name,import.meta.url));
const vis=join(dir,'vis'),kiosk=join(dir,'kiosk');
let hub;
try{
 execFileSync(process.execPath,[tool('install-gallery.mjs'),vis]);
 execFileSync(process.execPath,[join(vis,'tools/pair-room2.mjs'),'127.0.0.1','127.0.0.1']);
 const opts=JSON.parse(readFileSync(join(vis,'school-receiver.json')));
 const conf=JSON.parse(readFileSync(join(vis,'station.json')));
 assert.equal(conf.key,opts.key);assert.equal(conf.host,opts.bind);
 const {receiver}=await import(pathToFileURL(join(vis,'school-receiver.mjs')));
 const rt=join(kiosk,'Runtime');
 mkdirSync(rt,{recursive:true});writeFileSync(join(rt,'electron.exe'),'test placeholder');
 execFileSync(process.execPath,[tool('install-room2.mjs'),kiosk]);
 assert.match(readFileSync(join(kiosk,'READ ME.txt'),'utf8'),/brushSizePercent/);
 const config=join(kiosk,'kiosk-config.json');
 const defaults=JSON.parse(readFileSync(new URL('../kiosk-config.json',import.meta.url),'utf8'));
 assert.deepEqual(JSON.parse(readFileSync(config,'utf8')),defaults);
 const custom={...defaults,brushSizePercent:defaults.brushSizePercent===21?22:21};
 writeFileSync(config,JSON.stringify(custom));
 execFileSync(process.execPath,[tool('install-room2.mjs'),kiosk]);
 assert.deepEqual(JSON.parse(readFileSync(config,'utf8')),custom);
 const {readBrushSize}=await import(pathToFileURL(join(rt,'resources/app/kiosk-settings.mjs')));
 assert.equal(readBrushSize(kiosk),custom.brushSizePercent);
 const {station}=await import(pathToFileURL(join(rt,'resources/app/transfer.mjs')));
 let ms=Date.now();
 hub=receiver(opts,()=>ms);
 hub.server.listen(0,'127.0.0.1');await once(hub.server,'listening');
 conf.port=hub.server.address().port;
 const api=client(conf),bad=client({...conf,key:randomBytes(32).toString('hex')});
 await assert.rejects(bad.call('status'));
 const frame={version,playing:true};
 assert.equal((await api.call('status')).mode,'Waiting for Pelagia');
 hub.frame('local',frame);
 assert.equal((await api.call('status')).mode,'Ready');
 await assert.rejects(api.call('prepare',Buffer.from('bad')));
 assert.ok(!existsSync(join(vis,'dist','station.json')));
 const paint=randomBytes(bytes);
 for(const [i,job] of jobs.entries()){
  const id=job.id;
  hub.frame('local',frame);
  assert.equal((await api.call("status")).mode,"Ready");
  const body=encode(id,job.style,paint);
  await api.call('prepare',body);
  const reply=hub.frame('local',frame);
  assert.equal(reply.pending.id,id);
  const r={writeHead(code){assert.equal(code,200);return this;},end(data){assert.deepEqual(data,paint);}};
  hub.local({url:'/schools/'+id,headers:{host:'127.0.0.1:8080'},method:'GET'},r);
  assert.equal((await api.call('commit/'+id)).phase,'preparing');
  hub.frame('local',{...frame,ready:id});
  assert.equal((await api.call('commit/'+id)).phase,'confirming');
  const end=hub.frame('local',{...frame,scheduled:id});
  assert.equal(end.schools.length,Math.min(i+1,5));
  assert.equal((await api.call('commit/'+id)).phase,'scheduled');
  await assert.rejects(api.call('prepare',body));
  ms+=30000;
 }
 hub.frame('local',frame);
 await api.call("status");
 await assert.rejects(api.call('prepare',encode(jobs.at(-1).id,hi,paint)));
 const test=station(conf);
 const interval=setInterval(()=>{
  const {pending}=hub.frame('local',frame);
  if(pending)hub.frame('local',{...frame,ready:pending.id,scheduled:pending.start?pending.id:null});
 },12);
 try{
  const release=await test.release({style:hi,pixels:paint});
  assert.ok(Math.abs(release.start-Date.now()-2400)<400);
 }finally{clearInterval(interval);}
 console.log('Pairing, offline interlock, invalid sender key, full-size paint, clock offset, staging, retries, slot reuse and packaged client passed.');
}finally{hub?.close();rmSync(dir,{recursive:true,force:true});}
