'use strict';
const {isIPv4}=require('node:net');
const {randomUUID}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const {validateDelta,probeDelta,switchDelta}=require('./delta.cjs');
const {request}=require('./link.cjs');
const {update}=require('./update.cjs');

const initial=()=>({
  version:randomUUID(),projection:false,
  stations:['Fish kiosk','Audio PC','Heroes kiosk','Terrain kiosk'].map(name=>({
    id:randomUUID(),name,host:'',key:'',enabled:false
  })),
  delta:{enabled:false,protocol:'tcp',host:'',timeline:1,port:23,fps:30,molly:'',pelagia:'',play:true}
});
function validate(input,previous) {
  const seen=new Set(),ips=new Set(),keys=new Set();
  if(!Array.isArray(input.stations)||input.stations.length>24) throw Error('Use up to 24 stations.');
  const stations=input.stations.map(s=>{
    const name=String(s.name||'').trim(), host=String(s.host||'').trim();
    if(!name||name.length>42||!/^[-a-f0-9]{36}$/.test(s.id)||seen.has(s.id)) throw Error('Check station names and IDs.');
    seen.add(s.id);
    const prior=previous.stations.find(row=>row.id===s.id);
    const key=String(s.key||'').trim().toLowerCase()||prior?.key||'';
    if(host||key||s.enabled){
      if(!isIPv4(host)||!/^(?:10|192\.168|172\.(?:1[6-9]|2\d|3[01])|169\.254)\./.test(host))
        throw Error(name+' needs its wired LAN IPv4 address.');
      if(!/^[a-f0-9]{32}$/.test(key)) throw Error(name+' needs the 32-character key from station setup.');
      if(ips.has(host)||keys.has(key)) throw Error('Each station needs its own IP and key.');
      ips.add(host);keys.add(key);
    }
    return {id:s.id,name,host,key,enabled:s.enabled===true};
  });
  const d=input.delta;
  const delta={enabled:d.enabled===true,host:String(d.host||'').trim(),protocol:d.protocol,
    port:Number(d.port),timeline:Number(d.timeline),fps:Number(d.fps),play:d.play===true,
    molly:String(d.molly||'').trim(),pelagia:String(d.pelagia||'').trim()};
  if(delta.enabled) {
    Object.assign(delta,validateDelta(delta));
    if(delta.molly===delta.pelagia) throw Error('Choose different timecodes for the two Delta cues.');
  }
  return {version:randomUUID(),stations,projection:input.projection===true,delta};
}
function manager({config,save,projection,checkout,call=request,probe=probeDelta,cue=switchDelta,pull=update}) {
  let job={busy:false,message:'Ready for a connection check.',rows:{}};
  function snapshot() {
    return {config:{...config,stations:config.stations.map(({key,...s})=>({...s,paired:!!key}))},
      job,projection:projection.status()};
  }
  async function track(id,progress,run) {
    job.rows[id]={pending:true,message:progress};
    try {
      const result=await run();
      job.rows[id]={...result,at:Date.now()};
      return true;
    }catch(e){
      job.rows[id]={error:true,message:e.message,at:Date.now()};
      return false;
    }
  }
  async function screen(select=false){
    const state=projection.status();
    if(!state.online||!state.games) throw Error('Open Live and verify the TouchDesigner Web Render TOP.');
    if(!select) return {message:state.playing?'Pelagia is rendering.':'Live projection connected.'};
    projection.select();
    for(let i=0;i<100;i++){
      if(projection.status().playing) return {message:'Pelagia is rendering.'};
      await wait(250);
    }
    throw Error('No live Pelagia frame after 25 seconds. Check TouchDesigner.');
  }
  async function run(action,id) {
    const {stations,delta}=config;
    if(id){
      if(id==='visvis'&&action==='pull'){
        const ok=await track(id,'Pulling main…',()=>pull({checkout}));
        return ok?'VisVis checkout updated. Run the gallery installer between shows.':'VisVis pull failed.';
      }
      if(id==='delta'&&action==='probe'){
        const ok=await track(id,'Reading Delta…',()=>probe(delta));
        return ok?'Delta answered. The playhead was not moved.':'Delta did not confirm status.';
      }
      const pc=stations.find(s=>s.id===id&&s.key);
      if(!pc||!['status','molly','pelagia','pull','install'].includes(action)) throw Error('Invalid station action.');
      const ok=await track(id,'Working on '+pc.name+'…',()=>call(pc,action));
      return pc.name+(ok?' finished.':' needs attention.');
    }
    if(!['check','molly','pelagia'].includes(action)) throw Error('Unknown operation.');
    const group=stations.filter(s=>s.enabled);
    const useProjection=config.projection && action!=='molly';
    if(!group.length&&!delta.enabled&&!useProjection) throw Error('Select equipment in Setup first.');
    job.message='Checking connections before making any changes…';
    const checks=group.map(s=>track(s.id,'Checking station…',()=>call(s,action==='molly'?'status':'check')));
    if(delta.enabled) checks.push(track('delta','Reading Delta…',()=>probe(delta)));
    if(useProjection) checks.push(track('visvis','Checking Live…',()=>screen()));
    const ready=(await Promise.all(checks)).every(Boolean);
    if(!ready) throw Error('Check failed. No mode changes were sent.');
    if(action==='check') return 'All selected equipment responded. No mode changes were sent.';
    if(useProjection){
      job.message='Waiting for VisVis to render Pelagia…';
      if(!await track('visvis',job.message,()=>screen(true))) throw Error('Projection not ready. Stations and Delta were left alone.');
    }
    job.message='Switching stations…';
    const results=await Promise.all(group.map(s=>track(s.id,'Switching to '+action+'…',async()=>{
      const result=await call(s,action);
      if(result.mode!==action) throw Error('Station did not confirm the requested mode.');
      return result;
    })));
    if(!results.every(Boolean)) throw Error('Switch incomplete. Check each station below. Delta was not moved.');
    if(useProjection&&!projection.status().playing) throw Error('Pelagia output was lost after switching. Delta was not moved.');
    if(delta.enabled) {
      job.message='Stopping Delta and verifying the '+action+' cue…';
      if(!await track('delta',job.message,()=>cue(delta,action))) throw Error('Delta change incomplete. Check the playhead and station states before retrying.');
    }
    return (action==='molly'?'Molly':'Pelagia')+' mode confirmed for the selected equipment.';
  }
  function command(body) {
    if(body.action==='state') return snapshot();
    if(job.busy) throw Error('Another operation is running.');
    if(body.version!==config.version) throw Error('Settings changed. Refresh this page before continuing.');
    if(body.action==='save'){
      const next=validate(body.config,config);
      save(next);
      config=next;
      job={busy:false,message:'Setup saved on VisVis.',rows:{}};
    }else{
      job={busy:true,rows:body.id?{...job.rows}:{},message:'Starting…'};
      run(body.action,body.id).then(message=>{
        job.message=message;
        job.error=body.id?!!job.rows[body.id]?.error:false;
      },e=>{job.message=e.message;job.error=true;}).finally(()=>{job.busy=false;job.at=Date.now();});
    }
    return snapshot();
  }
  return command;
}
module.exports={initial,manager,validate};
