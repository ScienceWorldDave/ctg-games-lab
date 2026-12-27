import {clamp,inside} from './game.js';
import {post} from './projection-link.js';
import {timings} from './performance.js';

export function createLive(room){
  const markers=networkPanel(room);
  markers.onchange=()=>configure({settings:{markers:Number(markers.checked)}});
  const performancePanel=createPerformancePanel(),clock=previewClock();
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
    markers.checked=false;markers.disabled=true;
    clock.clear();frame=null;view=null;release();gameGeneration++;
    performancePanel.clear();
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
      clock.push(data);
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
      if(data.history)performancePanel.history=data.history;
      frame=data;received=performance.now();
      markers.disabled=false;markers.checked=!!data.settings?.markers;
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
    if(markers.checked)configure({settings:{markers:0}});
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
      const tag=labels.get(p.id);
      const height=p.height==null?'':p.height.toFixed(2)+' m';
      const position=orbit?.project(p.point,clamp(p.height??1.65,.3,room.height)+.12);
      tag.hidden=!height||!position||position.some(v=>v<0||v>100);
      if(!tag.hidden){tag.style.left=position[0]+'%';tag.style.top=position[1]+'%';}
      if(tag.textContent!==height)tag.textContent=height;
      if(height)rows.push(height);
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
  return {smooth:now=>clock.display(view,now),start,stop,display,connected,configure,setting,startDrag,moveDrag,performancePanel,
    release:event=>{if(event.pointerId===pointer)release();},
    trigger:action=>{if(connected()&&!frame.paused&&point)queue(action);},
    get generation(){return gameGeneration;},get canTrigger(){return connected()&&!!point;},
    get frame(){return frame;},get game(){return view;},
    players:()=>frame?.players??[]};
}

// Independent of projection health so the operator can commission both sockets
// before opening the Web Render TOP. Never overwrite a form being edited.
function networkPanel(room){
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
        </fieldset>
        <div class="actions"><button>Apply input</button><output></output></div>
        <p></p><pre class="udp-diagnostics" hidden></pre>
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
  const calibration=document.createElement('details');
  calibration.innerHTML=`<summary>Floor tracking</summary>
    <div class="calibration">
      <label class="enable"><input type="checkbox" disabled>Show floor markers</label>
      <small>Position in metres at each end of the UV range</small>
      <div class="axes"></div>
      <div class="actions"><button disabled>Reset to floor</button><output aria-live="polite"></output></div>
    </div>`;
  panel.prepend(calibration);
  const toggle=calibration.querySelector('input'),reset=calibration.querySelector('button');
  const message=calibration.querySelector('output'),axes=calibration.querySelector('.axes');
  const ranges={},sliders={},defaults={};
  let dirty=false,timer,saving=false,revision=0;
  function show(key,value){
    ranges[key]=value;
    const slider=sliders[key];
    slider.min=Math.min(-2,value);slider.max=Math.max(13,value);
    slider.value=value;
    slider.previousElementSibling.textContent=value.toFixed(2)+' m';
  }
  async function save(){
    if(saving)return;
    const at=revision;
    saving=true;
    const ok=await post('network',ranges);
    saving=false;
    if(at!==revision){if(!timer)save();return;}
    dirty=!ok;
    message.textContent=ok?'Saved':'Save failed · check ranges';
  }
  function change(){
    dirty=true;revision++;message.textContent='Saving…';
    if(!timer)timer=setTimeout(()=>{timer=null;save();},100);
  }
  for(const [axis,index] of [['x',0],['z',1]]){
    const points=room.floor.map(p=>p[index]);
    for(const end of [0,1]){
      const key=axis+end,label=document.createElement('label');
      defaults[key]=end?Math.max(...points):Math.min(...points);
      label.textContent=(index?'V':'U')+' = '+end;
      const slider=sliders[key]=document.createElement('input');
      slider.type='range';slider.step='.01';slider.disabled=true;
      slider.oninput=()=>{show(key,slider.valueAsNumber);change();};
      label.append(document.createElement('span'),slider);axes.append(label);
    }
  }
  reset.onclick=()=>{
    for(const key in defaults)show(key,defaults[key]);
    change();
  };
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
      if(!dirty&&!axes.contains(document.activeElement)){
        for(const key in sliders){
          show(key,c[key]);sliders[key].disabled=false;
        }
        reset.disabled=false;
      }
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
        s.rxError||(!s.receiving?'Binding…':s.age==null?(s.packets?'UDP received · no frame':'Listening'):s.age>500?'Stale':s.count+' tracked · '+s.rate+' Hz');
      input.querySelector('p').textContent=s.saveError||(c.source!=='tuio'?
        (s.closing?'Releasing UDP socket…':'UDP socket released'):
        s.rxError?'Cannot listen on '+c.bind+' · '+c.port+' · '+s.rxError:
        ['Bound '+(s.bound||c.bind+':'+c.port),s.profile,s.age==null?'Waiting for accepted frame':s.age+' ms since frame',
          s.profile?.startsWith('2D')?'No height data':''].filter(Boolean).join(' · '));
      const raw=input.querySelector('.udp-diagnostics');
      raw.hidden=c.source!=='tuio';
      if(!raw.hidden)raw.textContent=[
        'UDP packets   '+(s.packets??0)+' ('+(s.packetRate??0)+'/s)',
        'Accepted      '+(s.accepted??0)+' ('+s.rate+'/s)',
        'Filtered      '+(s.filtered??0)+'   No frame '+(s.unmatched??0),
        'Invalid       '+s.invalid,
        'Last UDP      '+(s.packetAge==null?'Never':s.packetAge+' ms ago · '+s.packetBytes+' bytes'),
        'Sender        '+(s.peer||'—'),
        'OSC           '+(s.observed||'—'),
        s.lastError?'Last error    '+s.lastError:''
      ].filter(Boolean).join('\n');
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
  return toggle;
}

// Local preview measurements are independent of the authoritative atlas.
// Render only a small sampled report, never rebuild the UI on every frame.
function createPerformancePanel(){
  const panel=document.createElement('section');
  panel.className='panel network';
  panel.innerHTML=`<details><summary>Performance <span>Waiting for atlas…</span></summary>
    <div class="perf-body">
      <p class="perf-meta">Waiting for the projection.</p>
      <label class="enable"><input type="checkbox"> Pause operator 3D preview</label>
      <p>Pausing the preview leaves the gallery and tracking running.</p>
      <p class="perf-operator"></p>
      <table class="perf-table"><thead><tr><th>Measured phase</th><th>Avg ms</th><th>Peak ms</th></tr></thead><tbody></tbody></table>
      <p class="perf-note"></p>
      <button type="button" disabled>Copy diagnostics</button>
      <output></output>
    </div>
  </details>`;
  document.querySelector('.network').before(panel);
  const stat=panel.querySelector('summary span'),meta=panel.querySelector('.perf-meta'),
    operator=panel.querySelector('.perf-operator'),note=panel.querySelector('.perf-note'),
    tbody=panel.querySelector('tbody'),button=panel.querySelector('button'),
    freeze=panel.querySelector('input'),out=panel.querySelector('output');
  let report=timings(),last=0,latest,copy='',op,history='';
  const cpuLabels={
    callbackInterval:'Callback interval',rafDelay:'RAF timestamp to callback',callbackWork:'Total CPU callback',
    tracking:'Visitor input / demo',simulation:'Game simulation',schools:'  Fish schools',
    guide:'    School steering',background:'    Background schools',submitInterval:'Submission interval',
    manta:'  Manta navigation',treasure:'  Treasure interaction',
    relay:'Operator snapshot / send',renderSubmit:'Render submission (CPU)',cofferMesh:'  Chest / octopus mesh',
    fishPoses:'  Fish render poses',upload:'  Buffer upload (CPU)',fenceLatency:'Fence observed (wall time)'
  };
  const gpuLabels={gpuTotal:'GPU measured passes (total)',gpuUpload:'  Buffer upload',
    gpuCaustics:'  Caustics',gpuShadows:'  Shadow map',gpuWall1:'  Wall 1',gpuWall2:'  Wall 2',
    gpuWall3:'  Wall 3',gpuWall4:'  Wall 4',gpuFloor:'  Floor',gpuComposite:'  Atlas composite (all surfaces)',
    gpuOpaque:'  All views · sky and opaque',gpuFish:'  All views · instanced fish',
    gpuAlpha:'  All views · transparency',gpuResolve:'  All views · MSAA resolve',
    gpuPost:'  All views · fog and bloom',gpuView:'  View',gpuScene:'  Scene'};
  const fmt=x=>Number.isFinite(x)?x.toFixed(2):'—';
  function render(){
    if(!latest)return;
    const p=latest;
    stat.textContent=Math.round(p.atlasFps)+' fences/s';
    if(!panel.querySelector('details').open)return;
    meta.textContent=p.width+' × '+p.height+' atlas · '+p.visitors+' visitors'+
      (p.fishCount!=null?' · '+p.fishCount+' fish':'')+
      (p.msaa!=null?' · '+p.msaa+'× MSAA · '+p.caustics+'× caustics · '+(p.native?'native':'half-res'):'')+
      (p.paused?' · Simulation paused':'')+' · '+p.callbackFps.toFixed(1)+' callbacks/s · '+p.skippedPercent.toFixed(1)+'% queue-full skips'+
      (p.submitFps!=null?' · '+fmt(p.submitFps)+' submitted/s · queue '+p.queue+' · '+fmt(p.busyPercent)+'% pending at poll · '+p.connection+' · '+p.visibility:'')+
      (p.failed?' · '+p.failed+' fence errors':'')+
      (p.p95?' · p95 ms (RAF / CPU / GPU) '+[p.p95.interval,p.p95.cpu,p.p95.gpu].map(fmt).join(' / '):'')+
      (p.draws?.calls?' · per atlas '+p.draws.calls+' draws, '+p.draws.instanced+' instanced, '+p.draws.transparent+' blended, '+p.draws.triangles+' triangles, '+p.draws.resolves+' resolves, '+p.draws.bytes+' dynamic bytes, '+p.draws.fish+'/'+p.draws.possible+' view fish instances':'');
    operator.textContent=op?'Operator · '+(op.rows.interval?.avg?1000/op.rows.interval.avg:0).toFixed(1)+' callbacks/s · Preview '+(freeze.checked?'paused':fmt(op.rows.preview?.avg)+' ms CPU')+
      ' · Floor/UI '+fmt(op.rows.ui?.avg)+' ms CPU':'Operator · measuring…';
    note.textContent=(p.gpuState==='unsupported'?'GPU timer extension unavailable. Use fence latency, skips and CPU times.':
      p.gpuState==='disjoint'?'GPU clock changed; invalid GPU samples discarded.':
      !p.gpu.gpuTotal?'Waiting for GPU timer samples.':
      'GPU timings sampled asynchronously ('+p.gpu.gpuTotal.n+' samples).')+
      ' CPU phases are nested. GPU surface and all-view rows overlap. Fence observations include callback scheduling. TouchDesigner texture transfer is external and cannot be timed here.';
    const lines=[];
    for(const [labels,rows] of [[cpuLabels,p.cpu],[gpuLabels,p.gpu]])for(const [key,label] of Object.entries(labels)){
      if(!rows[key])continue;
      lines.push([label,fmt(rows[key].avg),fmt(rows[key].peak)]);
    }
    tbody.replaceChildren(...lines.map(values=>{
      const tr=document.createElement('tr');
      for(const text of values){const td=document.createElement('td');td.textContent=text;tr.append(td);}
      return tr;
    }));
    copy=['CTG Games Lab · '+stat.textContent,meta.textContent,operator.textContent,
      'Phase | Avg ms | Peak ms',...lines.map(r=>r.join(' | ')),note.textContent].join('\n');
    button.disabled=false;
  }
  panel.querySelector('details').addEventListener('toggle',render);
  button.onclick=async()=>{try{await navigator.clipboard.writeText(history?copy+'\n'+history:copy);out.textContent='Copied';}catch{out.textContent='Clipboard unavailable';}};
  return {
    get paused(){return freeze.checked;},
    set history(value){history=value;},
    clear(){history='';latest=null;op=null;last=0;report=timings();button.disabled=true;stat.textContent='Waiting for atlas…';meta.textContent='Waiting for the projection.';operator.textContent=note.textContent=out.textContent='';tbody.replaceChildren();},
    update(snapshot,now,preview,ui){
      if(last)report.add('interval',now-last);
      last=now;report.add('preview',preview);report.add('ui',ui);report.frame();
      const measured=report.report();
      if(measured)op=measured;
      const next=snapshot?.performance;
      const first=!!next&&!latest;
      if(next)latest=next;
      if(latest&&(measured||first))render();
    }
  };
}

// Display the projection's actual poses on the operator's animation clock.
// Hold roughly one snapshot plus jitter margin, without delaying input,
// running a second simulation or predicting motion through a sudden turn.
export function previewClock(){
  const samples=[],fish=[],deep=[];
  let play,last;
  function blend(a,b,t,out,stride,scale){
    out.length=a.length;
    const period=2*Math.PI*scale;
    for(let i=0;i<a.length;i++){
      let delta=b[i]-a[i];
      const field=i%stride;
      if(field===stride-1||field===(stride===6?3:4)){
        if(delta>period/2)delta-=period;
        else if(delta< -period/2)delta+=period;
      }
      out[i]=a[i]+delta*t;
    }
    return out;
  }
  function clear(){samples.length=0;play=last=undefined;}
  function push(frame){
    const prev=samples.at(-1);
    if(!frame.tide||frame.paused||prev&&(frame.time<=prev.time||frame.time-prev.time>.18||
      frame.tide.fish.length!==prev.tide.fish.length||frame.tide.deep.length!==prev.tide.deep.length))clear();
    if(!frame.tide||frame.paused)return;
    samples.push(frame);
    if(samples.length>8)samples.shift();
  }
  function display(view,now){
    if(!view?.tide||!samples.length)return;
    const latest=samples.at(-1);
    const dt=last==null?0:Math.max(0,(now-last)*.001);
    last=now;
    // Gently correct clock drift. Stop at the newest pose if packets stall.
    if(play==null||dt>.18)play=samples[0].time;
    else play+=dt*clamp(1+(latest.time-play-.066)*3,.88,1.12);
    play=clamp(play,samples[0].time,latest.time);
    while(samples.length>1&&samples[1].time<=play)samples.shift();
    const [a,b]=samples;
    view.time=play;
    if(!b){view.tide={...a.tide};return;}
    const t=(play-a.time)/(b.time-a.time),x=a.tide,y=b.tide;
    const mix=(l,r)=>l+(r-l)*t;
    const rays=x.rays.map((r,i)=>{
      const q=y.rays[i],result={...r,p:r.p.map((v,j)=>mix(v,q.p[j]))};
      for(const key of ['yaw','pitch','bank','phase','lift'])result[key]=mix(r[key],q[key]);
      return result;
    });
    // Match by refuge, since hidden crabs drop out of the pose list.
    const crabs=(x.crabs||[]).map(c=>{
      const q=y.crabs?.find(r=>r.panel===c.panel);
      if(!q)return c;
      const result={...c,p:c.p.map((v,j)=>mix(v,q.p[j]))};
      for(const key of ['yaw','phase','stride','idle'])result[key]=mix(c[key],q[key]);
      if(c.wave||q.wave)result.wave=[0,1,2].map(j=>mix(c.wave?.[j]??0,q.wave?.[j]??0));
      return result;
    });
    const age=x.treasure.age<0||y.treasure.age<0?x.treasure.age:mix(x.treasure.age,y.treasure.age);
    view.tide={...x,rays,crabs,treasure:{...x.treasure,age},pearl:mix(x.pearl,y.pearl),
      fish:blend(x.fish,y.fish,t,fish,8,1),deep:blend(x.deep,y.deep,t,deep,6,1000)};
  }
  return {clear,push,display};
}
