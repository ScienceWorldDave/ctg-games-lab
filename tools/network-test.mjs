// node --experimental-eventsource tools/network-test.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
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
let link,io,server,view;
const bridges=[];
function samePoint(actual,expected){
  assert(actual&&Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<1e-6,
    'Expected '+expected+' m, received '+actual+' m');
}
async function until(check){
  for(let i=0;i<200;i++){if(check())return;await wait(10);}
  throw Error('Timed out: '+check+' '+JSON.stringify(packets));
}
try{
  const install=()=>execFileSync(process.execPath,[fileURLToPath(new URL('./install-gallery.mjs',import.meta.url)),folder]);
  install();
  const {network}=await import(new URL('network.mjs',root));
  const {operatorRelay}=await import(new URL('operator-relay.mjs',root));
  const {parseGallery,createGame}=await import(new URL('dist/game.js',root));
  const {paintFloorMarks}=await import(new URL('dist/alignment.js',root));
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
  // Playback at 60 Hz from 20 Hz snapshots, including angular wrap and
  // pause/restart. No additional projection messages are required.
  const {previewClock}=await import(new URL('dist/live.js',root));
  const clock=previewClock(),preview={tide:{}};
  function previewSample(time){
    const phase=(6.25+time*2)%(2*Math.PI);
    return {time,tide:{fish:[time,0,0,.3,0,0,0,phase],deep:[0,0,0,0,0,phase*1000],
      pearl:0,rays:[],treasure:{age:-1}}};
  }
  let previous=0,steps=0;
  for(let i=0;i<180;i++){
    if(i%3===0)clock.push(previewSample(i/60));
    clock.display(preview,i*1000/60);
    if(i===4)assert(preview.tide.fish[7]>6,'Do not interpolate backwards through a complete tail beat');
    if(i>=12){
      const dx=preview.tide.fish[0]-previous;
      assert(dx>.013&&dx<.020);
      steps++;
    }
    previous=preview.tide.fish[0];
  }
  clock.push({...previewSample(3),paused:true});preview.time=3;
  clock.display(preview,3100);assert.equal(preview.time,3);
  clock.push(previewSample(0));clock.display(preview,3200);assert.equal(preview.time,0);
  console.log('Smooth preview steps',steps);

  // One mesh transfer followed by light updates. A late subscriber
  // receives the complete scene at its most recent transform.
  const updates=[],watch=new EventSource('/operator/output');
  watch.addEventListener('output',e=>updates.push(JSON.parse(e.data)));
  const edit=(x,assets)=>({mode:'environment',assetKey:'editor-1',project:{version:2,
    scene:{items:['Box','Cylinder','mesh1'].map(type=>({type,pos:[x,0,0]})),assets}}});
  try{
    await until(()=>updates.length===1);
    assert.equal((await post('output',edit(0))).status,409);
    const models={mesh1:{v:Array(1024).fill(1),idx:[0,1,2]}};
    assert.equal((await post('output',edit(0,models))).status,204);
    for(let i=1;i<=60;i++)assert.equal((await post('output',edit(i))).status,204);
    await until(()=>updates.length===62);
    assert.deepEqual(updates[1].project.scene.assets,models);
    for(const [i,update] of updates.slice(2).entries()){
      assert(!update.project.scene.assets);
      for(const item of update.project.scene.items)assert.equal(item.pos[0],i+1);
    }
    const late=new EventSource('/operator/output');
    try{
      const [event]=await once(late,'output');
      assert.deepEqual(JSON.parse(event.data),edit(60,models));
    }finally{late.close();}
    assert.equal((await post('output',{mode:'games'})).status,204);
    assert.equal((await post('output',edit(61))).status,409);
    console.log('Continuous transforms, cached models, reconnect and stale revision checks passed');
  }finally{watch.close();}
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
  // Sender timestamps, two heights and a changing input order. Standing
  // after a long crouch and landing after a jump are not new gestures.
  for(const hz of [15,30,60,120]){
    const actions=[],settings={smooth:0},t=tracker(room,{tide:{},charge:new Map(),
      jump:p=>actions.push('jump '+p.trackingId),duck:p=>actions.push('duck '+p.trackingId)},settings);
    let i=0;
    const feed=(y=.82,h=.51)=>{
      const players=[{id:1,x:4,z:3,w:y/4},{id:2,x:3,z:2,w:h/4}];
      t.update({timeMs:i*1000/hz,players:i%2?players.reverse():players},++i*2);
    };
    const hold=(seconds,y,h)=>{for(let n=0;n<hz*seconds;n++)feed(y,h);};
    hold(.5);feed(.5,.9);hold(.5);
    assert.deepEqual(actions,[]);
    for(let n=1;n<=hz;n++)feed(.82-.22*n/hz);
    hold(1,.6);feed(0);hold(1,.6);hold(1);
    assert.deepEqual(actions,['duck 1']);
    hold(.25,.97,.40);hold(.12,.69,.40);hold(1);
    assert.deepEqual(actions.sort(),['duck 1','duck 2','jump 1']);
    settings.paused=true;hold(1,.56);settings.paused=false;hold(1);
    assert.equal(actions.length,3);
    hold(.3,.55);
    assert.equal(actions.at(-1),'duck 1');assert.equal(actions.length,4);
    hold(1,.92);hold(.3,.72);
    assert.equal(actions.at(-1),'duck 1');assert.equal(actions.length,5);
  }
  const game=pelagia(room,key=>link?.cue(key)),settings={smooth:350,operatorOverrides:{}};
  const input=tracker(room,game,settings);
  link=connectProjection(room,game,settings,input,9980,command=>{
    Object.assign(settings.operatorOverrides,command.settings);
    Object.assign(settings,settings.operatorOverrides);
  });
  tx.send(Buffer.from('junk'),port,ip);
  tx.send(msg('/unknown','i',123),port,ip);
  tx.send(frame(1,.2),port,ip);
  await until(()=>input.players(performance.now()).length);
  const p=input.players(performance.now())[0];
  assert.equal(p.trackingId,'44');assert(Math.abs(p.height-1.6)<.001);
  const depth=Math.max(...room.floor.map(point=>point[1]));
  assert.equal(p.point[1],depth/2);
  assert.equal((await post('network',{z1:6})).status,204);
  assert.equal(io.status().bound,ip+':'+port);
  await wait(40);
  tx.send(frame(2,.2),port,ip);
  await until(()=>p.point[1]===3);
  assert.equal((await post('network',{z1:depth})).status,204);
  const received=await status();
  assert.equal(received.invalid,1);assert.equal(received.packets,4);
  assert.equal(received.unmatched,1);assert.equal(received.accepted,2);
  assert.equal(received.filtered,0);assert(received.packetAge>=0&&received.packetBytes>0);
  assert.match(received.peer,/^127\.0\.0\.1:/);assert.match(received.observed,/set \(,sifffffff\)/);
  assert(received.lastError);assert.equal(received.bound,ip+':'+port);
  game.tick(.4,[p]);game.tick(.4,[p]);
  tx.send(frame(3,.2),port,ip);
  await wait(45);tx.send(frame(4,.25),port,ip);
  await wait(45);tx.send(frame(5,.29),port,ip);
  await until(()=>game.tide.runs.some(r=>r.jump));
  const count=key=>packets.filter(m=>m.address==='/ctg/pelagia/'+key).map(m=>m.args[0]);
  await until(()=>count('jump/cavitation').length===2);
  assert.deepEqual(count('jump/cavitation'),[1,0]);assert.deepEqual(count('school/scare'),[]);
  tx.send(bundle(alive(),seq(6)),port,ip);await until(()=>!input.players(performance.now()).length);
  tx.send(bundle(alive(4),set(4,2.55/room.extent[0],2.38/depth,.2),seq(7)),port,ip);
  await until(()=>input.players(performance.now()).length);
  const active=input.players(performance.now());
  for(let i=0;i<75;i++)game.tick(.1,active);
  active[0].point=room.center;
  for(let i=0;i<8;i++)game.tick(.04,active);
  assert(game.tide.runs.some(r=>!r.jump&&!r.duck));
  link.cue('rush');
  await until(()=>count('chest/close').length===2);
  for(const key of ['school/scare','flounder/scurry','chest/open','octopus/reach','chest/close'])
    assert.deepEqual(count(key),[1,0],key);
  let diagnostic;
  view=new EventSource('/operator/view');
  view.addEventListener('frame',e=>{diagnostic=JSON.parse(e.data);});
  const sample={atlasFps:32,callbackFps:60,cpu:{simulation:{avg:9,peak:15,n:60}},gpu:{},gpuState:'unsupported'};
  await until(()=>{
    link.publish(performance.now(),[p],32,sample);
    return diagnostic?.performance?.atlasFps===32;
  });
  assert.equal(diagnostic.renderFps,32);
  assert.deepEqual(diagnostic.performance,sample);

  // Pelagia: a visitor 4 cm from wall 2 must be marked at the sensor
  // centre even though movement keeps the game avatar 13 cm inside.
  const operator='operator-test-0001';
  assert.equal((await post('input',{id:operator,action:'configure',settings:{markers:1}})).status,204);
  await until(()=>settings.markers===1);
  const before=io.status().accepted;
  assert.equal((await post('network',{x0:1,x1:9,z0:-2,z1:6,offsetZ:4})).status,204);
  tx.send(bundle(alive(4),set(4,.25,.25,.2),seq(8)),port,ip);
  await until(()=>active[0].sensor[1]===.04);
  await until(()=>{
    link.publish(performance.now(),active,32,sample);
    return diagnostic?.settings.markers===1;
  });
  const visitor=diagnostic.players[0],rings=[];
  samePoint(visitor.sensor,[3,.04]);
  assert(visitor.point[1]>=.13&&visitor.point[1]<.131);
  paintFloorMarks({beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},fillText(){},save(){},restore(){},scale(){},translate(){},
    arc(x,z,r){rings.push([x,z,r]);}},[visitor],room);
  assert.deepEqual(rings[0],[3,.04,.24]);
  view.close();view=null;
  await until(()=>settings.markers===0);
  assert(!Object.hasOwn(settings.operatorOverrides,'markers'));

  // Change all axes while retaining the live track. The next packet only
  // says "alive", so a rebind or a lost UV sample would drop the visitor.
  const alignment={x0:9,x1:1,z0:1,z1:7,offsetX:27,offsetZ:-14,scaleX:110,scaleZ:85,turnDeg:12};
  // (.25,.25) maps to (7,2.5) m before the centre-relative trims.
  const calibrated=[7.609866506,2.999433260];
  assert.equal((await post('network',alignment)).status,204);
  tx.send(bundle(alive(4),seq(9)),port,ip);
  await until(()=>active[0].sensor[1]!==.04);
  assert.equal(input.players(performance.now())[0],active[0]);
  samePoint(active[0].sensor,calibrated);
  samePoint(active[0].point,calibrated);
  assert.equal(io.status().accepted,before+2);
  assert.equal(io.status().bound,ip+':'+port);
  const saved=readFileSync(file,'utf8');
  for(const patch of [{x1:9},{z0:7},{scaleX:74.9},{scaleZ:125.1},{turnDeg:-15.1},{offsetX:151},{offsetZ:null}]){
    assert.equal((await post('network',patch)).status,400);
  }
  assert.equal(readFileSync(file,'utf8'),saved);
  for(const [key,value] of Object.entries(alignment))assert.equal(io.status().config[key],value);
  assert.equal(input.players(performance.now()+510).length,0);
  assert.equal((await post('network',{source:'mouse'})).status,204);
  await until(()=>input.received===-Infinity);
  assert.equal((await status()).receiving,false);
  const pointer={id:operator,x:3,z:2};
  assert.equal((await post('input',{...pointer,action:'move'})).status,204);
  await until(()=>link.players(performance.now()).length);
  for(let i=0;i<12;i++)game.tick(.05,link.players(performance.now()));
  assert.equal((await post('input',{...pointer,action:'duck'})).status,204);
  await until(()=>game.tide.runs.some(r=>r.duck&&!r.jump&&r.p[0]===3&&r.p[1]===2));
  console.log('Pelagia per-visitor jumps, sustained ducks, recovery and Live duck input passed.');
  link.close();link=null;
  assert.equal((await post('network',{source:'tuio',sender:'127.0.0.2'})).status,204);
  await until(()=>io.status().receiving);
  tx.send(frame(1,.2),port,ip);
  await until(()=>io.status().filtered===1);
  assert.equal(io.status().packets,1);assert.equal(io.status().accepted,0);
  // Switching back to TD must release the port for another receiver.
  assert.equal((await post('network',{source:'bridge'})).status,204);
  await until(()=>!io.status().closing);
  const takeover=createSocket('udp4');takeover.bind(port,ip);await once(takeover,'listening');
  takeover.close();await once(takeover,'close');

  // Forest: use the installed WebSocket client with a minimal loopback
  // TouchDesigner sender. Trimming in place must keep this TCP stream.
  server.on('upgrade',(request,socket)=>{
    assert.equal(request.url,'/ctg');
    const key=request.headers['sec-websocket-key'];
    const accept=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n'+
      'Sec-WebSocket-Accept: '+accept+'\r\n\r\n');
    bridges.push(socket);
  });
  const forest=createGame(room,settings,'forest'),tracks=tracker(room,forest,settings);
  let mapping;
  link=connectProjection(room,forest,settings,{...tracks,setMapping(data){
    mapping=data;tracks.setMapping(data);
  }},server.address().port,()=>{});
  await until(()=>bridges.length===1);
  assert.deepEqual(mapping,alignment);
  // One metric-only row, one UV row with deliberately wrong legacy XZ.
  // Both should reach the same location with exactly one correction.
  const body=Buffer.from(JSON.stringify({players:[{id:91,x:7,z:2.5},{id:92,u:.25,v:.25,x:2,z:2}]}));
  assert(body.length<126);
  function sendTracks(){bridges[0].write(Buffer.concat([Buffer.from([0x81,body.length]),body]));}
  sendTracks();
  await until(()=>tracks.players(performance.now()).length===2);
  const pair=tracks.players(performance.now());
  for(const person of pair)samePoint(person.point,calibrated);
  alignment.offsetX=-13;
  assert.equal((await post('network',{offsetX:alignment.offsetX})).status,204);
  await until(()=>mapping.offsetX===alignment.offsetX);
  sendTracks();
  await until(()=>pair[0].sensor[0]<7.3);
  for(const person of pair)samePoint(person.sensor,[calibrated[0]-.4,calibrated[1]]);
  assert.equal(bridges.length,1);
  link.close();link=null;
  bridges[0].destroy();
  console.log('Pelagia and forest alignment passed live UV, metric, seam, marker and socket continuity checks.');
  // Rapid saves during socket teardown must land on the final source.
  io.save({source:'tuio'});io.save({source:'bridge'});io.save({source:'tuio',sender:''});
  await until(()=>io.status().receiving);
  tx.send(frame(1,.2),port,ip);
  await until(()=>io.status().accepted===1);
  io.save({source:'mouse'});await until(()=>!io.status().closing);
  io.close();
  install();io=network(file);
  assert.equal(io.status().config.outPort,sink.address().port);
  assert.equal(io.status().config.source,'mouse');
  for(const [key,value] of Object.entries(alignment))assert.equal(io.status().config[key],value);
  console.log('Installed gallery passed TUIO, relay, height, jump, treasure, pulse edges, bind recovery, source switch and persistence checks.');
}finally{
  for(const socket of bridges)socket.destroy();
  view?.close();link?.close();server?.close();server?.closeAllConnections();io?.close();sink.close();tx.close();
  rmSync(folder,{recursive:true,force:true});
}
