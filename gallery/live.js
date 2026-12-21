import {clamp,inside} from './game.js';
import {post} from './projection-link.js';

export function createLive(room){
  networkPanel();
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

// Independent of projection health so the operator can commission both sockets
// before opening the Web Render TOP. Never overwrite a form being edited.
function networkPanel(){
  const panel=document.createElement('section');
  panel.className='panel network';
  document.querySelector('.parameter-panel').before(panel);
  panel.innerHTML=`
    <details><summary>TUIO in <span>Checking…</span></summary>
      <form>
        <label>Visitor source<select name="source">
          <option value="tuio">Augmenta · TUIO</option>
          <option value="bridge">TouchDesigner bridge</option>
          <option value="mouse">Mouse only</option>
        </select></label>
        <fieldset>
          <label>Local IP<input name="bind" required></label>
          <label>UDP port<input name="port" type="number" min="1" max="65535" required></label>
          <label>Sender IP<input name="sender" placeholder="Any sender"></label>
          <label>Profile<select name="profile">
            <option value="auto">Auto · TUIO</option>
            <option>3Dcur</option><option>25Dcur</option><option>2.5Dcur</option>
            <option>3Dblb</option><option>25Dblb</option><option>2.5Dblb</option>
            <option>2Dcur</option><option>2Dblb</option>
            <option value="rows">OSC · 5 fields</option>
          </select></label>
          <label>Centroid m / w<input name="wScale" type="number" min="1" max="6" step="any" required></label>
          <label>Jump m/s<input name="jumpSpeed" type="number" min=".1" max="3" step="any" required></label>
          <details><summary>Floor mapping · metres</summary>
            <div class="mapping">${['x0','x1','z0','z1'].map(key=>`<label>${key[0]==='x'?'X at u':'Z at v'} = ${key[1]}
            <input type="number" step="any" min="-100" max="100" name="${key}" required></label>`).join('')}</div>
          </details>
        </fieldset>
        <div class="actions"><button>Apply input</button><output></output></div>
        <p></p>
      </form>
    </details>
    <details><summary>OSC out <span>Checking…</span></summary>
      <form>
        <label class="enable"><input type="checkbox" name="enabled"> Send event pulses</label>
        <fieldset>
          <label>Audio PC IP<input name="host" required></label>
          <label>UDP port<input name="outPort" type="number" min="1" max="65535" required></label>
          <label>Pulse length · ms<input name="pulse" type="number" min="20" max="500" required></label>
        </fieldset>
        <div class="actions"><button>Apply output</button><button type="button" disabled>Test pulse</button><output></output></div>
        <p></p>
        <label>Recent pulses<select name="filter">
          <option value="">All channels</option><option value="pelagia">Pelagia</option>
          <option value="forest">Forest</option><option value="bugs">Moth Debugger</option>
        </select></label><ol></ol>
      </form>
    </details>`;
  const [input,output]=panel.querySelectorAll('form');
  const [rx,tx]=panel.querySelectorAll('summary span');
  const test=output.querySelector('button[type=button]');
  const note=(form,text)=>form.querySelector('output').textContent=text;
  function source(){
    const fields=input.querySelector('fieldset');
    fields.hidden=fields.disabled=input.elements.source.value!=='tuio';
  }
  input.elements.source.onchange=source;
  let generation=0;
  for(const form of [input,output]){
    form.querySelector('button').disabled=true;
    form.oninput=e=>{
      if(e.target.name==='filter')return;
      form.dataset.dirty='1';note(form,'Unsaved');
      if(form===output)test.disabled=true;
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      const data={};
      for(const field of form.elements){
        if(!field.name||field.name==='filter'||field.matches(':disabled'))continue;
        data[field.name]=field.type==='checkbox'?field.checked:field.type==='number'?field.valueAsNumber:field.value.trim();
      }
      try{
        const response=await fetch('./operator/network',{method:'POST',headers:{
          'Content-Type':'application/json','X-CTG-Operator':'1'},body:JSON.stringify(data)});
        if(!response.ok){note(form,await response.text()||'Save failed');return;}
        delete form.dataset.dirty;note(form,'Saved');refresh();
      }catch{note(form,'Server unavailable');}
    };
  }
  test.onclick=async()=>note(output,await post('test',{})?'Sent /ctg/test':'Check output settings');
  async function refresh(){
    const current=++generation;
    try{
      const r=await fetch('./operator/network',{cache:'no-store'});
      const s=await r.json(),c=s.config;
      if(generation!==current)return;
      for(const form of [input,output]){
        form.querySelector('button').disabled=false;
        if(form.dataset.dirty||form.contains(document.activeElement))continue;
        for(const field of form.elements){
          if(!Object.hasOwn(c,field.name))continue;
          if(field.type==='checkbox')field.checked=c[field.name];
          else field.value=c[field.name];
        }
      }
      source();
      document.body.classList.toggle('direct-input',c.source!=='bridge');
      rx.textContent=c.source==='bridge'?'TouchDesigner':c.source==='mouse'?'Mouse only':
        s.rxError||(!s.receiving?'Binding…':s.age==null?'Listening':s.age>500?'Stale':s.count+' tracked · '+s.rate+' Hz');
      input.querySelector('p').textContent=s.saveError||(c.source!=='tuio'?'':s.rxError?
        'Cannot listen on '+c.bind+' · '+c.port+' · '+s.rxError:
        [s.from,s.profile,s.age==null?(s.observed?'Unmatched '+s.observed:'Waiting for data'):s.age+' ms ago',s.invalid+' invalid',
          s.profile?.startsWith('2D')?'No height data':''].filter(Boolean).join(' · '));
      tx.textContent=s.txError?'Send error':c.enabled?s.sent+' pulses sent':'Disabled';
      test.disabled=!c.enabled||!!output.dataset.dirty;
      output.querySelector('p').textContent=s.txError||s.saveError||'1 on trigger, then 0. Listen for rising edges.';
      const filter=output.elements.filter.value;
      output.querySelector('ol').replaceChildren(...s.recent.filter(e=>!filter||e.address.startsWith('/ctg/'+filter+'/')).map(e=>{
        const li=document.createElement('li');
        li.textContent=new Date(e.time).toLocaleTimeString([],{hour12:false})+'  '+e.address;return li;
      }));
    }catch{rx.textContent=tx.textContent='Server unavailable';test.disabled=true;}
  }
  refresh();
  setInterval(()=>{if(!document.hidden&&document.body.classList.contains('live-mode'))refresh();},1000);
}
