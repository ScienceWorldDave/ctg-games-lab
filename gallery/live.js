import {clamp,inside} from './game.js';
import {post} from './projection-link.js';

export function createLive(room){
  const id=crypto.randomUUID(), labels=new Map();
  const layer=document.createElement('div');layer.id='labels';
  document.querySelector('.orbit-stage').append(layer);
  const style=document.createElement('link');style.rel='stylesheet';style.href='./live.css';
  document.head.append(style);
  document.querySelector('.modes').insertAdjacentHTML('beforeend','<button data-mode="live">Live</button>');
  const panel=document.createElement('section');panel.id='linked-people';panel.hidden=true;
  panel.setAttribute('aria-label','Tracked visitors');
  document.querySelector('.plan-panel').append(panel);
  let stream,frame,view,pointer=null,point,received=0,heartbeat,gameGeneration=0;
  let pending=[],sending=false,settingsTimer,pendingSettings={};
  const connected=()=>!!frame&&performance.now()-received<1500;
  function queue(action){
    if(action!=='release'&&!point)return;
    const item={id,action,x:point?.[0],z:point?.[1]};
    if(action==='move'&&pending.at(-1)?.action==='move')pending[pending.length-1]=item;
    else pending.push(item);
    if(!sending)flush();
  }
  async function flush(){
    sending=true;
    while(pending.length){
      if(!await post('input',pending.shift())){pending=[];break;}
    }
    sending=false;
  }
  function release(){
    if(pointer===null)return;
    pointer=null;queue('release');
  }
  function clear(){
    frame=null;view=null;release();gameGeneration++;
    labels.clear();layer.replaceChildren();panel.replaceChildren();
  }
  function start(requestedGame){
    if(stream)return;
    post('output',{mode:'games'});
    panel.hidden=false;
    stream=new EventSource('./operator/view');
    stream.onerror=clear;
    stream.addEventListener('offline',clear);
    stream.addEventListener('frame',event=>{
      const data=JSON.parse(event.data);
      if(!view||view.id!==data.id||view.time>data.time)view={};
      const {charge,forest,players,...state}=data;
      Object.assign(view,state,{charge:new Map(charge)});
      if(forest){
        const previous=new Map(), strokes=[];
        for(const h of forest.history){
          const a=previous.get(h.id);
          if(a&&h.time>(view.trailTime??data.time-1))
            strokes.push({a:a.p,b:h.p,hue:175+(h.id*51)%145,width:.026});
          previous.set(h.id,h);
        }
        view.trailTime=data.time;
        view.forest={...forest,tracks:new Map(forest.tracks),strokes:[...(view.forest?.strokes??[]),...strokes]};
      }
      frame=data;received=performance.now();
      if(requestedGame){
        if(requestedGame!==data.id)configure({game:requestedGame});
        requestedGame=null;
      }
    });
    heartbeat=setInterval(()=>{
      if(pointer!==null&&connected())queue('move');
      if(frame&&!connected())clear();
    },180);
    window.addEventListener('blur',release);
  }
  function stop(){
    stream?.close();stream=null;clear();
    clearTimeout(settingsTimer);pendingSettings={};
    clearInterval(heartbeat);panel.hidden=true;
    window.removeEventListener('blur',release);
  }
  function configure(command){
    if(!connected())return;
    const settings={...pendingSettings,...command.settings};
    pendingSettings={};clearTimeout(settingsTimer);
    post('input',{id,action:'configure',...command,settings});
  }
  function setting(key,value){
    pendingSettings[key]=value;
    clearTimeout(settingsTimer);
    settingsTimer=setTimeout(()=>configure({}),45);
  }
  function startDrag(event,plan,floor){
    if(!connected()||frame.paused||pointer!==null||event.button!==0||frame.players.length>=20)return;
    const position=plan.fromPointer(event);
    if(!inside(position,room,0))return;
    pointer=event.pointerId;point=position;
    floor.focus();floor.setPointerCapture(pointer);
    queue('move');
  }
  function moveDrag(event,plan){
    if(pointer!==event.pointerId)return;
    const position=plan.fromPointer(event);
    if(inside(position,room,0)){point=position;queue('move');}
  }
  let lastPeople='',lastPaint=0;
  function display(orbit,now){
    const people=frame?.players??[];
    const ids=new Set(people.map(p=>p.id));
    for(const [key,tag] of labels)if(!ids.has(key)){tag.remove();labels.delete(key);}
    const rows=[];
    for(const p of people){
      if(!labels.has(p.id)){const tag=document.createElement('span');layer.append(tag);labels.set(p.id,tag);}
      const tag=labels.get(p.id),name=p.trackingId==='Mouse'?'Mouse':'#'+p.trackingId;
      const height=p.height==null?'':p.height.toFixed(2)+' m';
      const position=orbit?.project(p.point,clamp(p.height??1.65,.3,room.height)+.12);
      tag.hidden=!position||position.some(v=>v<0||v>100);
      if(!tag.hidden){tag.style.left=position[0]+'%';tag.style.top=position[1]+'%';}
      const text=[name,height,p.jumpMs?'Jump':''].filter(Boolean).join(' · ');
      if(tag.textContent!==text)tag.textContent=text;
      rows.push(text+(p.w==null?'':' · w '+p.w.toFixed(3)));
    }
    if(now-lastPaint>100){
      lastPaint=now;
      const text=rows.join('\n');
      if(text!==lastPeople||(!panel.firstChild&&rows.length)){
        lastPeople=text;
        panel.replaceChildren(...rows.map(s=>{const row=document.createElement('div');row.textContent=s;return row;}));
      }
    }
  }
  return {start,stop,display,connected,configure,setting,startDrag,moveDrag,
    release:event=>{if(event.pointerId===pointer)release();},
    trigger:action=>{if(connected()&&!frame.paused&&point)queue(action);},
    get generation(){return gameGeneration;},get canTrigger(){return connected()&&!!point;},
    get frame(){return frame;},get game(){return view;},
    players:()=>frame?.players??[]};
}
