import {registration,floorRange} from './alignment.js';
import {MAX_PLAYERS,inside,createPlayer,move,constrain,clamp} from './game.js';

// A duck can be slower than a jump. Compare each filtered centroid with
// that visitor's standing height. Keep the reference fixed through the
// gesture so a landing or standing back up cannot trigger a second alarm.
function pelagiaGesture(s,y,slope,delta,elapsed,threshold){
  const offset=y-s.standing;
  if(offset>-.055&&Math.abs(slope)<.28){
    s.settled+=elapsed;
    // A track can start while its owner is bent over. Relearn a higher
    // stance only after a sustained plateau, well beyond a jump apex.
    if(s.settled>=450&&offset>=.055)s.standing=y;
    else if(offset<.055)s.standing+=offset*(1-Math.exp(-elapsed/1600));
    if(s.settled>=120&&Math.abs(y-s.standing)<.055)s.gesture=false;
  }else s.settled=0;
  if(s.gesture)return false;
  const rise=offset>=.045&&delta>=.035&&slope>=threshold;
  const drop=offset<=-clamp(.17*s.standing,.085,.15)||
    (offset<=-.075&&delta<=-.035&&slope<=-threshold);
  if(!rise&&!drop)return false;
  s.gesture=true;
  return rise?'jump':'duck';
}

// Filter one-frame spikes, then measure centroid motion over a short time
// window. Sender time keeps a burst of queued WebSocket frames from firing.
function vertical(p,w,t,scale,threshold,pelagia){
  if(!Number.isFinite(w)||w<=0||w>1){
    // Keep the stance across a missed height sample. The gap guard below
    // still resets it after 200 ms or a change of scale.
    if(!pelagia)p.vertical=null;
    p.height=null;p.w=null;p.slope=0;
    return false;
  }
  p.w=w;
  const y=w*scale;
  let s=p.vertical;
  if(!s||s.scale!==scale||t<s.time||t-s.time>200){
    p.vertical={scale,time:t,a:y,b:y,samples:[[t,y]],armed:true,standing:y,settled:0};
    p.height=2*y;p.slope=0;
    return false;
  }
  if(t===s.time)return false;
  const elapsed=t-s.time,median=Math.max(Math.min(s.a,s.b),Math.min(Math.max(s.a,s.b),y));
  s.a=s.b;s.b=y;s.time=t;
  p.height=2*median;
  const samples=s.samples;
  samples.push([t,median]);
  while(samples.length>2&&t-samples[1][0]>=60)samples.shift();
  const dt=t-samples[0][0],delta=median-samples[0][1];
  p.slope=dt>=35?delta*1000/dt:0;
  let action='jump';
  if(pelagia){
    action=pelagiaGesture(s,median,p.slope,delta,elapsed,threshold);
    if(!action)return false;
  }else{
    const speed=Math.abs(p.slope);
    if(speed<threshold*.45)s.armed=true;
    if(!s.armed||speed<threshold||Math.abs(delta)<.035)return false;
    s.armed=false;
  }
  if(t-(p.lastDetection??-Infinity)<650)return false;
  p.lastDetection=t;
  return action;
}

// A frame is a complete snapshot, including an empty array when the room is empty.
export function tracker(room,game,settings){
  const people=new Map(),lastSeen=new Map(),outside=[];
  // The atlas includes the exit, the normalized visitor feed does not.
  let mapping=registration(room,floorRange(room));
  function setMapping(next){mapping=registration(room,next);}
  let received=-Infinity,serial=0,lastControls;
  function update(frame,now){
    if(!Array.isArray(frame?.players))return;
    received=now;outside.length=0;
    for(const [id,time] of lastSeen)if(now-time>1500)lastSeen.delete(id);
    if(frame.controls)lastControls=frame.controls;
    const controls={...lastControls,...settings.operatorOverrides};
    if(frame.profile)Object.assign(controls,frame.controls);
    const time=Number.isFinite(frame.timeMs)?frame.timeMs:now;
    const scale=clamp(controls?.wScale??settings.wScale??4,1,6);
    const threshold=clamp(controls?.jumpSpeed??settings.jumpSpeed??.65,.1,3);
    const smooth=Number.isFinite(controls?.smooth)?clamp(controls.smooth,0,1500):settings.smooth;
    const minCm=Number.isFinite(controls?.aimMinCm)?clamp(controls.aimMinCm,0,50):settings.aimMinCm??0;
    const jumps=controls?.forestJumps??settings.forestJumps??true;
    const entries=controls?.entryWaves??settings.entryWaves;
    const seen=new Set();
    for(const row of frame.players){
      if(seen.size>=MAX_PLAYERS)break;
      if(!row||!(typeof row.id==='string'||Number.isSafeInteger(row.id)))continue;
      const key=String(row.id);
      const uv=[row.u,row.v].every(n=>Number.isFinite(n)&&n>=0&&n<=1);
      // TD may supply both raw UV and a legacy Math CHOP conversion.
      if(!uv&&![row.x,row.z].every(Number.isFinite))continue;
      const pos=uv?mapping.uv(row.u,row.v):mapping.metric([row.x,row.z]);
      if(!key||seen.has(key)||!pos.every(Number.isFinite))continue;
      if(!inside(pos,room,0)){
        if(settings.markers&&outside.length<MAX_PLAYERS)outside.push(pos);
        continue;
      }
      seen.add(key);
      let p=people.get(key);
      const entering=!p&&!lastSeen.has(key);
      lastSeen.set(key,now);
      if(!p){
        p=createPlayer(constrain(pos,room),serial++);
        p.trackingId=key;
        people.set(key,p);
      }else move(p,pos,room,smooth/1000,now,game.garden?0:minCm/100);
      // Keep the measured centre even where movement uses a 13 cm wall inset.
      p.sensor=pos;
      const detected=vertical(p,row.w,time,scale,threshold,game.tide);
      const jump=row.w==null?row.jump===true:detected==='jump',fire=row.fire===true;
      const duck=game.tide&&!jump&&(row.w==null?row.duck===true:detected==='duck');
      if(jump&&!p.jumping)p.jumpUntil=now+420;
      // Entry is a separate forest effect, independent of the jump bit.
      const welcome=!settings.paused&&game.garden&&entries&&entering;
      if(welcome)game.forest.pulse(p.point,192+p.id*17,1,'entry');
      const fired=!settings.paused&&jump&&!p.jumping&&(!game.garden||jumps)&&!welcome&&game.jump(p);
      if(!settings.paused&&duck&&!p.ducking)game.duck(p);
      if(!settings.paused&&fire&&!p.firing&&!fired)game.fire(p);
      p.jumping=jump;p.ducking=duck;p.firing=fire;
    }
    for(const [key,p] of people)if(!seen.has(key)){
      game.charge.delete(p.id);
      game.forest?.tracks.delete(p.id);
      people.delete(key);
    }
  }
  function players(now){
    if((people.size||outside.length)&&now-received>500){
      const last=received;
      update({players:[]},now);
      received=last;
    }
    return Array.from(people.values());
  }
  function clear(){
    update({players:[]},performance.now());
    lastSeen.clear();lastControls=undefined;received=-Infinity;
  }
  return {update,players,clear,setMapping,outside,get received(){return received;},
    get controls(){return {...lastControls,...settings.operatorOverrides};}};
}
export function listen(tracker,port,status=()=>{}){
  let ws,timer,closed=false;
  function connect(){
    status('Connecting');
    ws=new WebSocket('ws://127.0.0.1:'+port+'/ctg');
    ws.onopen=()=>status('Connected');
    ws.onmessage=e=>{
      if(closed)return;
      let frame;
      try{frame=JSON.parse(e.data);}catch{return;}
      tracker.update(frame,performance.now());
    };
    ws.onclose=()=>{
      if(closed)return;
      tracker.update({players:[]},performance.now());status('Reconnecting');
      timer=setTimeout(connect,1200);
    };
  }
  connect();
  return ()=>{closed=true;clearTimeout(timer);ws.close();};
}

// Only one source can write to the tracker. Rebinding clears motion history.
export function selectSource(stream,input,port){
  let disconnect,source;
  function clear(){
    source=null;
    disconnect?.();disconnect=null;
    input.clear();
  }
  stream.addEventListener('mapping',event=>input.setMapping(JSON.parse(event.data)));
  stream.addEventListener('source',event=>{
    clear();
    source=JSON.parse(event.data);
    if(source==='bridge')disconnect=listen(input,port);
  });
  stream.addEventListener('centroids',event=>{if(source==='tuio')input.update(JSON.parse(event.data),performance.now());});
  stream.addEventListener('error',clear);
  return clear;
}

// Read-only calibration stream. No operator commands or gameplay side effects.
export function observeTracking(room,port,callback){
  const input=tracker(room,{charge:new Map()},{paused:true,smooth:0});
  let timeout;
  const stream=new EventSource('./operator/tracking');
  const close=selectSource(stream,{setMapping:input.setMapping,clear(){input.clear();callback([],false);},update(frame,now){
    input.update(frame,now);
    clearTimeout(timeout);
    timeout=setTimeout(()=>callback([],false),510);
    callback(input.players(now),now-input.received<500);
  }},port);
  return ()=>{stream.close();close();clearTimeout(timeout);};
}
