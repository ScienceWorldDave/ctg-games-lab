'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {initial,manager,validate}=require('./manager.cjs');
const {stationServer,request}=require('./link.cjs');
const {handler}=require('./agent.cjs');
const {randomBytes}=require('node:crypto');
const key=()=>randomBytes(16).toString('hex');

test('pairing verifies controller address, key and action, serializes station work',async t=>{
  const config={controller:'127.0.0.1',host:'127.0.0.1',key:key()};
  const seen=[];
  const server=stationServer(config,async action=>{
    seen.push(action);await delay(120);return {message:'ok'};
  });
  server.listen(0,config.host);await once(server,'listening');
  t.after(()=>server.close());
  const rpc=(action,options=config)=>request(options,action,server.address().port);
  await assert.rejects(rpc('status',{...config,key:key()}));
  await assert.rejects(rpc('exec'));
  config.controller='127.0.0.2';
  await assert.rejects(rpc('status'));
  config.controller=config.host;
  const one=rpc('check');
  await delay(40);
  await assert.rejects(rpc('molly'),/busy/);
  assert.equal((await one).message,'ok');
  assert.deepEqual(seen,['check']);
});

test('agent refuses installation while Pelagia is open and never updates on a mode change',async()=>{
  const modes=[],updates=[];
  const fn=handler({},async(c,a)=>{
    modes.push(a);
    return {mode:'pelagia',pelagiaRunning:true};
  },async(c,apply)=>updates.push(apply),async()=>{throw Error('git absent');});
  await assert.rejects(fn('install'),/Molly/);
  assert.equal((await fn('pelagia')).revision,null);
  assert.deepEqual(updates,[]);
  await fn('pull');
  assert.deepEqual(updates,[false]);
  assert.deepEqual(modes,['status','pelagia']);
});

function setup(fail=''){
  const first=initial();
  const config=validate({...first,projection:true,
    stations:first.stations.map((pc,i)=>i>1?pc:{...pc,enabled:true,host:'10.1.2.'+(i+1),key:key()}),
    delta:{...first.delta,enabled:true,host:'10.1.2.4',molly:'01:02:03:00',pelagia:'02:03:04:01'}
  },first);
  let playing=false;
  const log=[];
  const record=async action=>{
    log.push(action);
    if(action===fail)throw Error('test fault');
    return {message:'observed'};
  };
  const projection={status:()=>({online:true,playing,games:true}),select:()=>{log.push('select');playing=true;}};
  const cmd=manager({config,projection,save:()=>{},call:async(s,action)=>{
    await record(s.name+' '+action);return {message:'done',mode:action};
  },probe:()=>record('probe'),cue:(d,mode)=>record('cue '+mode),pull:()=>record('pull')});
  async function run(action,id){
    const version=config.version;
    const start=cmd({action,version,id});
    assert.equal(start.job.busy,true);
    assert.throws(()=>cmd({action:'save',version,config}),/running/);
    for(let i=0;i<100;i++){
      await delay(1);
      const state=cmd({action:'state'});
      if(!state.job.busy)return state.job;
    }
    throw Error('job timed out');
  }
  return {config,cmd,run,log};
}
test('saved keys are redacted, must be unique and survive edits without re-entry',()=>{
  const {config,cmd}=setup();
  const fresh=cmd({action:'state'}).config;
  const pc=config.stations[0];
  assert(!JSON.stringify(fresh).includes(pc.key));
  assert.equal(validate(fresh,config).stations[0].key,pc.key);
  fresh.stations[1].key=pc.key;
  assert.throws(()=>validate(fresh,config),/own IP/);
  assert.throws(()=>cmd({action:'molly',version:'stale'}),/changed/);
});
test('both modes check selected stations, cue last and never pull',async()=>{
  const {run,log}=setup();
  assert.equal((await run('pelagia')).error,false);
  assert.deepEqual(log,['Fish kiosk check','Audio PC check','probe','select','Fish kiosk pelagia','Audio PC pelagia','cue pelagia']);
  log.length=0;
  assert.equal((await run('molly')).error,false);
  assert.deepEqual(log,['Fish kiosk status','Audio PC status','probe','Fish kiosk molly','Audio PC molly','cue molly']);
});
test('connection check, probe and per-device updates are isolated',async()=>{
  const {run,config,log}=setup();
  await run('check');await run('probe','delta');await run('pull',config.stations[0].id);
  await run('pull','visvis');
  assert.deepEqual(log,['Fish kiosk check','Audio PC check','probe','probe','Fish kiosk pull','pull']);
});
test('preflight errors abort before any changes, partial station failures hold Delta',async()=>{
  for(const fault of ['probe','Fish kiosk check','Audio PC pelagia','cue pelagia']){
    const {run,log}=setup(fault);
    const result=await run('pelagia');
    assert(result.error);
    if(fault!=='cue pelagia')assert(!log.includes('cue pelagia'));
    if(fault==='probe'||fault.endsWith('check'))assert(!log.includes('select'));
    assert(Object.values(result.rows).some(row=>row.error));
  }
});

test('installed panel serves loopback only, rejects cross-origin changes, persists private settings',async t=>{
  const fs=require('node:fs');
  const http=require('node:http');
  const path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'visvis-panel-'));
  const before=process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA=dir;
  let panel;
  const server=http.createServer((req,res)=>panel(req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{
    server.close();
    if(before===undefined)delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=before;
    fs.rmSync(dir,{recursive:true,force:true});
  });
  const port=server.address().port,base='http://127.0.0.1:'+port;
  const start=()=>require('./panel.cjs')(port,{status:()=>({online:false})});
  panel=start();
  const api=(body,origin=base)=>fetch(base+'/control/api',{method:'POST',body:JSON.stringify(body),
    headers:{'X-VisVis':'1','Content-Type':'application/json',Origin:origin}});
  for(const name of ['','/panel.js','/panel.css'])assert.equal((await fetch(base+'/control'+name)).status,200);
  assert.equal((await fetch(base+'/control/checkout.json')).status,403);
  assert.equal((await api({action:'state'},'https://example.com')).status,403);
  const {config}=await (await api({action:'state'})).json();
  const secret=key();
  Object.assign(config.stations[0],{host:'10.1.2.3',key:secret,enabled:true});
  const saved=await api({action:'save',version:config.version,config});
  assert.equal(saved.status,200);
  assert(!(await saved.text()).includes(secret));
  panel=start();
  const loaded=await (await api({action:'state'})).json();
  assert.equal(loaded.config.stations[0].paired,true);
  assert.equal(loaded.config.stations[0].host,'10.1.2.3');
  assert(!JSON.stringify(loaded).includes(secret));
});

test('VisVis relay waits for live Pelagia output before declaring it ready',async()=>{
  const {operatorRelay}=await import('../gallery/operator-relay.mjs');
  const {EventEmitter}=require('node:events');
  const projection={},events=[];
  const relay=operatorRelay({attach(){},status:()=>({config:{enabled:false}})},null,projection);
  const id='a'.repeat(32);
  const headers={host:'127.0.0.1:8080',origin:'http://127.0.0.1:8080','x-ctg-operator':'1'};
  const res=Object.assign(new EventEmitter(),{writeHead(){},write:s=>events.push(s),end(){}});
  assert.throws(()=>projection.select(),/Live/);
  await relay({method:'GET',url:'/operator/projection?id='+id,headers},res);
  try {
    async function frame(playing){
      await relay({method:'POST',url:'/operator/state',headers,async *[Symbol.asyncIterator](){
        yield JSON.stringify({id,frame:{},school:{playing}});
      }},res);
    }
    await frame(false);
    projection.select();
    assert(events.at(-1).includes('"game":"pelagia","paused":false'));
    assert(!projection.status().playing);
    await frame(true);
    assert(projection.status().playing);
  } finally {res.emit('close');}
  assert(!projection.status().playing);
});
