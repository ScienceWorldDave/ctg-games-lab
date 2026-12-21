// node --experimental-eventsource tools/network-test.mjs
import assert from 'node:assert/strict';
import {createSocket} from 'node:dgram';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {decode,tuioReader,channels} from '../gallery/network.mjs';

const ip='127.0.0.1';
const integer=n=>{const b=Buffer.alloc(4);b.writeInt32BE(n);return b;};
const float=n=>{const b=Buffer.alloc(4);b.writeFloatBE(n);return b;};
const str=s=>{const b=Buffer.alloc((s.length+4)&~3);b.write(s);return b;};
const msg=(name,tags,...args)=>Buffer.concat([str(name),str(','+tags),
  ...args.map((v,i)=>({s:str,f:float,i:integer})[tags[i]](v))]);
const bundle=(...items)=>Buffer.concat([str('#bundle'),Buffer.alloc(8),...items.flatMap(b=>[integer(b.length),b])]);
const address='/tuio/25Dcur';
const alive=(...ids)=>msg(address,'s'+'i'.repeat(ids.length),'alive',...ids);
const set=(id,u,v,w)=>msg(address,'sifffffff','set',id,u,v,w,0,0,0,0);
const seq=n=>msg(address,'si','fseq',n);
const frame=(n,w)=>bundle(alive(44),set(44,.4,.5,w),seq(n));
const config={profile:'auto',x0:10,x1:0,z0:0,z1:8};
const read=tuioReader(config);
assert.throws(()=>decode(frame(1,.2).subarray(0,30)));
assert.throws(()=>read(decode(bundle(alive(44),set(44,NaN,0,0))),0));
assert.equal(read(decode(bundle(frame(1,.2))),1).players[0].z,4);
assert.equal(read(decode(bundle(alive(44),seq(3))),20).players.length,1);
assert.equal(read(decode(frame(2,.3)),30),undefined);
assert.equal(read(decode(bundle(alive(),seq(4))),50).players.length,0);
assert.equal(read(decode(msg('/tuio/2Dcur','sifffff','set',2,.4,.2,.9,.2,0)),800).players[0].w,null);
const rows=tuioReader({...config,profile:'rows'});
const row=msg('/centroid','ifffi',1,.75,.4,.25,123456);
assert.equal(rows(decode(row),1).players[0].x,2.5);
assert.equal(rows(decode(row),2).players[0].w,.25);
for(const table of Object.values(channels))assert.equal(new Set(Object.values(table)).size,Object.keys(table).length);

const folder=mkdtempSync(join(tmpdir(),'ctg-test-')),root=pathToFileURL(folder+'/');
const tx=createSocket('udp4'),sink=createSocket('udp4'),packets=[];
let link,io,server;
async function until(check){
  for(let i=0;i<200;i++){if(check())return;await wait(10);}
  throw Error('Timed out: '+check+' '+JSON.stringify(packets));
}
try{
  const install=()=>execFileSync(process.execPath,[fileURLToPath(new URL('./install-gallery.mjs',import.meta.url)),folder]);
  install();
  const {network}=await import(new URL('network.mjs',root));
  const {operatorRelay}=await import(new URL('operator-relay.mjs',root));
  const {parseGallery}=await import(new URL('dist/game.js',root));
  const {pelagia}=await import(new URL('dist/pelagia.js',root));
  const {tracker}=await import(new URL('dist/tracking.js',root));
  const {connectProjection}=await import(new URL('dist/projection-link.js',root));
  const file=new URL('ctg-network.json',root);
  io=network(file);
  const relay=operatorRelay(io);
  server=createServer(relay);
  server.listen(0,ip);await once(server,'listening');
  const base='http://'+ip+':'+server.address().port;
  const nativeFetch=globalThis.fetch;
  globalThis.fetch=(route,opts)=>nativeFetch(new URL(route,base),{...opts,headers:{...opts?.headers,Origin:base}});
  globalThis.EventSource=class extends EventSource{constructor(url){super(new URL(url,base));}};
  const post=(route,body)=>fetch('/operator/'+route,{method:'POST',
    headers:{'X-CTG-Operator':'1'},body:JSON.stringify(body)});
  const status=async()=>await (await fetch('/operator/network')).json();
  sink.on('message',buf=>packets.push(...decode(buf)));
  sink.bind(0,ip);await once(sink,'listening');
  const probe=createSocket('udp4');probe.bind(0,ip);await once(probe,'listening');
  const port=probe.address().port;
  assert.equal((await post('network',{source:'tuio',port,bind:ip})).status,204);
  await until(()=>io.status().rxError==='EADDRINUSE');
  probe.close();await once(probe,'close');
  assert.equal((await post('test',{})).status,409);
  assert.equal((await post('network',{port:99999})).status,400);
  assert.equal((await post('network',{source:'tuio',enabled:true,outPort:sink.address().port,sender:ip})).status,204);
  await until(()=>io.status().receiving);
  assert.equal((await post('test',{})).status,204);
  await until(()=>packets.length===2);
  assert.deepEqual(packets,[{address:'/ctg/test',args:[1]},{address:'/ctg/test',args:[0]}]);
  assert.equal((await post('events',{id:'wrong',game:'pelagia',events:['rush']})).status,409);
  const room=parseGallery(readFileSync(new URL('dist/CTGWalls.obj',root),'utf8'));
  const game=pelagia(room,key=>link?.cue(key)),settings={smooth:350,operatorOverrides:{}};
  const input=tracker(room,game,settings);
  link=connectProjection(room,game,settings,input,9980,()=>{});
  tx.send(Buffer.from('junk'),port,ip);
  tx.send(frame(1,.2),port,ip);
  await until(()=>input.players(performance.now()).length);
  const p=input.players(performance.now())[0];
  assert.equal(p.trackingId,'44');assert(Math.abs(p.height-1.6)<.001);
  assert.equal((await status()).invalid,1);
  game.tick(.4,[p]);game.tick(.4,[p]);
  tx.send(frame(1,.2),port,ip);
  await wait(45);tx.send(frame(2,.25),port,ip);
  await wait(45);tx.send(frame(3,.29),port,ip);
  await until(()=>game.tide.runs.some(r=>r.jump));
  const count=key=>packets.filter(m=>m.address==='/ctg/pelagia/'+key).map(m=>m.args[0]);
  await until(()=>count('jump/cavitation').length===2);
  assert.deepEqual(count('jump/cavitation'),[1,0]);assert.deepEqual(count('school/scare'),[]);
  tx.send(bundle(alive(),seq(4)),port,ip);await until(()=>!input.players(performance.now()).length);
  tx.send(bundle(alive(4),set(4,2.55/room.extent[0],2.38/room.extent[1],.2),seq(5)),port,ip);
  await until(()=>input.players(performance.now()).length);
  const active=input.players(performance.now());
  for(let i=0;i<75;i++)game.tick(.1,active);
  active[0].point=room.center;
  for(let i=0;i<8;i++)game.tick(.04,active);
  assert(game.tide.runs.some(r=>!r.jump));
  link.cue('rush');
  await until(()=>count('chest/close').length===2);
  for(const key of ['school/scare','flounder/scurry','chest/open','octopus/reach','chest/close'])
    assert.deepEqual(count(key),[1,0],key);
  assert.equal(input.players(performance.now()+510).length,0);
  assert.equal((await post('network',{source:'mouse'})).status,204);
  await until(()=>input.received===-Infinity);
  assert.equal((await status()).receiving,false);
  link.close();link=null;io.close();
  install();io=network(file);
  assert.equal(io.status().config.outPort,sink.address().port);
  assert.equal(io.status().config.source,'mouse');
  console.log('Installed gallery passed TUIO, relay, height, jump, treasure, pulse edges, bind recovery, source switch and persistence checks.');
}finally{
  link?.close();server?.close();server?.closeAllConnections();io?.close();sink.close();tx.close();
  rmSync(folder,{recursive:true,force:true});
}
