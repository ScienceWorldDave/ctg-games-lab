import {MAX_PLAYERS,inside,createPlayer,move,constrain,clamp} from './game.js';

// Filter one-frame spikes, then measure centroid motion over a short time
// window. Sender time keeps a burst of queued WebSocket frames from firing.
function vertical(p,w,t,scale,threshold){
  if(!Number.isFinite(w)||w<=0||w>1){
    p.vertical=null;p.height=null;p.w=null;p.slope=0;
    return false;
  }
  p.w=w;
  const y=w*scale;
  let s=p.vertical;
  if(!s||s.scale!==scale||t<s.time||t-s.time>200){
    p.vertical={scale,time:t,a:y,b:y,samples:[[t,y]],armed:true};
    p.height=2*y;p.slope=0;
    return false;
  }
  if(t===s.time)return false;
  const median=Math.max(Math.min(s.a,s.b),Math.min(Math.max(s.a,s.b),y));
  s.a=s.b;s.b=y;s.time=t;
  p.height=2*median;
  const samples=s.samples;
  samples.push([t,median]);
  while(samples.length>2&&t-samples[1][0]>=60)samples.shift();
  const dt=t-samples[0][0],delta=median-samples[0][1];
  p.slope=dt>=35?delta*1000/dt:0;
  const speed=Math.abs(p.slope);
  if(speed<threshold*.45)s.armed=true;
  if(!s.armed||speed<threshold||Math.abs(delta)<.035)return false;
  s.armed=false;
  if(t-(p.lastDetection??-Infinity)<650)return false;
  p.lastDetection=t;
  return true;
}

// A frame is a complete snapshot, including an empty array when the room is empty.
export function tracker(room,game,settings){
  const people=new Map(),lastSeen=new Map();
  // The atlas includes the exit, the normalized visitor feed does not.
  const xs=room.floor.map(p=>p[0]),zs=room.floor.map(p=>p[1]);
  let bounds={x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  function setMapping(next){bounds=next;}
  let received=-Infinity,serial=0,lastControls;
  function update(frame,now){
    if(!Array.isArray(frame?.players))return;
    received=now;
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
      const {x0,x1,z0,z1}=bounds;
      // TD may supply both raw UV and a legacy Math CHOP conversion.
      const pos=uv?[x0+row.u*(x1-x0),z0+row.v*(z1-z0)]:[row.x,row.z];
      if(!key||seen.has(key)||!pos.every(Number.isFinite)||!inside(pos,room,0))continue;
      seen.add(key);
      let p=people.get(key);
      const entering=!p&&!lastSeen.has(key);
      lastSeen.set(key,now);
      if(!p){
        p=createPlayer(constrain(pos,room),serial++);
        p.trackingId=key;
        people.set(key,p);
      }else move(p,pos,room,smooth/1000,now,game.garden?0:minCm/100);
      const detected=vertical(p,row.w,time,scale,threshold);
      const jump=row.w==null?row.jump===true:detected,fire=row.fire===true;
      if(jump&&!p.jumping)p.jumpUntil=now+420;
      // Entry is a separate forest effect, independent of the jump bit.
      const welcome=!settings.paused&&game.garden&&entries&&entering;
      if(welcome)game.forest.pulse(p.point,192+p.id*17,1,'entry');
      const fired=!settings.paused&&jump&&!p.jumping&&(!game.garden||jumps)&&!welcome&&game.jump(p);
      if(!settings.paused&&fire&&!p.firing&&!fired)game.fire(p);
      p.jumping=jump;p.firing=fire;
    }
    for(const [key,p] of people)if(!seen.has(key)){
      game.charge.delete(p.id);
      game.forest?.tracks.delete(p.id);
      people.delete(key);
    }
  }
  function players(now){
    if(people.size&&now-received>500){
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
  return {update,players,clear,setMapping,get received(){return received;},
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
