import {readProject,setupScene,storeProject} from './scene.js';
import {parseGallery,clamp,inside} from './game.js';
import {validate} from './atlas.js';
import {referenceLayout,observer,eyeOf,project,defaults,readSetup,tests,patterns,xyz,frames,dot,diff,sphere} from './spatial.js';
import {renderer} from './environment.js';
import {software} from './software.js';
const $=id=>document.getElementById(id);
const local=location.hostname==='127.0.0.1'&&document.querySelector('meta[name="ctg-live"]');
const projecting=local&&location.pathname==='/operator.html';
const params=new URLSearchParams(location.search);
const icons={
  World:'M12 2 2.8 7v10L12 22l9.2-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
  Room:'M3 19V5l9-2 9 2v14l-9-3-9 3Zm9-16v13',
  Eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Reset:'M4 5v5h5M4 10a8.4 8.4 0 1 1 1 7',
  Full:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  Link:'M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2',
  Guides:'M3 6h18M3 18h18M6 3v18M18 3v18'
};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
const select=(key,label,names)=>'<label class="short-label">'+label+'<select id="'+key+'">'+names.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+'</select></label>';
const slider=(key,label,min,max,step)=>'<label class="short-label" for="'+key+'">'+label+'<output id="'+key+'Out"></output></label><input id="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'">';
const style=document.createElement('link');style.rel='stylesheet';style.href='./editor.css';
document.head.append(style);document.title='Environment editor · CTG Games Lab';
const logo=document.querySelector('.brand').innerHTML;
document.body.className='studio';
document.body.innerHTML=`
<header class="masthead"><a class="brand" href="./" aria-label="CTG Games Lab">${logo}</a><h1>Environment editor</h1>
<a id="back" href="${projecting?'./operator.html':'./'}">Games</a><button id="copySetup">${icon('Link')}Copy rig link</button></header>
<main><section class="stage-shell">
<div class="stage-bar"><div class="segment" role="group" aria-label="View">
${['Room','World','Eye'].map((name,i)=>'<button data-view="'+name+'">'+icon(name)+['Projected room','World','Eye view'][i]+'</button>').join('')}</div>
<div><button id="wire" class="ghost" aria-pressed="true">${icon('Guides')}Guides</button>
<button id="resetView" title="Reset camera" aria-label="Reset camera" class="ghost">${icon('Reset')}</button>
<button id="full" title="Full screen" aria-label="Full screen" class="ghost">${icon('Full')}</button></div></div>
<div id="viewport"><canvas id="render" aria-label="3D environment and five surface textures"></canvas>
<div id="interact"><canvas id="guides" tabindex="0" aria-label="3D view. Drag or use arrow keys to rotate. Scroll or use plus and minus to zoom."></canvas><span id="hint"></span><span id="flatTitle"></span></div>
<div id="outputs"><div class="output-header"><h2>Surface outputs</h2><span>Click a surface to inspect</span></div><div class="outputs-row"></div></div>
<div id="editorError" role="alert" hidden></div></div>
<footer class="stage-status"><span id="device">Preparing scene</span><span id="timing"></span><span id="meter"></span></footer></section>
<aside class="inspector"><div class="segment tabs"><button id="rigTab" aria-pressed="true">Projection</button><button id="editTab" disabled aria-pressed="false">Scene</button></div>
<div id="objects" hidden></div><div id="calibration">
<section><div class="section-head"><h2>Sweet spot</h2><button id="centre" class="ghost">Centre</button></div>
<canvas id="map" aria-label="Drag to set the eye position within the tracked floor"></canvas>
<div class="coord">${['x','y','z'].map(k=>'<label><b>'+k.toUpperCase()+'</b><input type="number" step=".01" aria-label="'+k.toUpperCase()+' in metres" id="'+k+'"></label>').join('')}</div>
<label class="short-label">Show sweet spot on floor<input id="spot" type="checkbox"></label>
<p id="mapNote">Drag to position the eye. Y is height in metres.</p>
${local?'<p id="tracking">Waiting for gallery tracking</p>':''}</section>
<section><div class="section-head"><h2>Projection test</h2><button class="ghost" id="resetAll">Reset rig</button></div>
${select('pattern','Pattern',patterns)}<div id="testControls">${select('seam','Sphere',tests)}${slider('radius','Radius',.45,1.85,.01)}</div>
<p id="testNote"></p></section>
<section id="lighting"><h2>Material &amp; light</h2>
${slider('roughness','Roughness',.08,1,.01)}${slider('metal','Metalness',0,1,.01)}${slider('light','Key azimuth',-180,180,1)}${slider('ev','Exposure',-2,2,.05)}</section>
<section><h2>Rendering</h2><label class="short-label">Texture scale<select id="scale"><option value=".25">25%</option><option value=".5">50%</option><option value="1">100%</option></select></label>
<p id="resolution"></p><p id="renderNote"></p>
${local?'<p><a id="galleryOutput" target="_blank" rel="noopener">Open gallery output</a></p>':''}</section>
</div></aside></main>`;
document.querySelector('.brand small').remove();
const fail=err=>{console.error(err);$('editorError').hidden=false;$('editorError').textContent=err.message;};
async function main(){
  const room=parseGallery(await (await fetch('./CTGWalls.obj')).text());
  const layout=local?validate(await (await fetch('./layout.json')).json()):referenceLayout;
  const names=['Wall 1','Wall 2','Wall 3','Wall 4','Floor'];
  const outputs=names.map((name,i)=>layout.surfaces.find(s=>s.panel===[3,0,1,2,4][i]));
  const label=s=>s.w+' × '+s.h;
  document.querySelector('.outputs-row').innerHTML=outputs.map((s,i)=>'<button class="tile" aria-label="Inspect '+names[i]+'"><i></i><div>'+names[i]+'<small>'+s.w+'×'+s.h+'</small></div></button>').join('');
  const buttons=[...document.querySelectorAll('[data-view]')],tiles=[...document.querySelectorAll('.tile')];
  const canvas=$('render'),guide=$('guides'),map=$('map'),f=frames(room);
  const gpu=renderer(canvas,room,{...layout,surfaces:outputs});
  const engine=gpu||software(canvas,room,{...layout,surfaces:outputs});
  engine.onTime=ms=>{$('timing').textContent=ms.toFixed(2)+' ms GPU';};
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('Graphics context lost. Waiting for recovery.'));});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  let state=readSetup(room,params),mode='Room',wire=true,players=[],pending=false;
  let savedScene;
  if(projecting){
    try{
      const project=await storeProject(null,'operator');
      if(project){
        const saved=readProject(room,project);
        savedScene=saved.scene;
        state=readSetup(room,new URLSearchParams({...saved.settings,...Object.fromEntries(params)}));
      }
    }catch(error){console.error('Could not restore the operator scene',error);}
  }
  let controls,drag,unmap,dragMap,previousMode='Room',atlasURL;
  const reset=()=>{controls={yaw:0,pitch:0,zoom:1};};
  reset();
  function invalidate(){if(!pending){pending=true;requestAnimationFrame(draw);}}
  let lastCamera;
  const edit=setupScene(room,()=>state,update,()=>setView('World'),local,savedScene);
  // Sample the latest edit once per paint. A slow request can leave
  // one pending change, never a backlog of obsolete drag positions.
  let scheduled=0,posting=false,dirty=false,assets,assetKey,lastBody,saveTimer;
  let page=new AbortController();
  function queueOutput(){
    if(!projecting||page.signal.aborted)return;
    dirty=true;
    if(!posting&&!scheduled)scheduled=requestAnimationFrame(syncOutput);
  }
  function persist(){
    clearTimeout(saveTimer);saveTimer=0;
    storeProject(edit.projectData(),'operator').catch(console.error);
  }
  if(projecting){
    window.addEventListener('pagehide',()=>{
      if(dirty||posting||saveTimer)persist();
      cancelAnimationFrame(scheduled);scheduled=0;page.abort();
    });
    window.addEventListener('pageshow',event=>{
      if(event.persisted){page=new AbortController();assets=null;update();}
    });
  }
  async function syncOutput(){
    scheduled=0;dirty=false;
    const project=edit.projectData(),current=project.scene.assets;
    const keys=Object.keys(current);
    const full=!assets||keys.length!==Object.keys(assets).length||keys.some(k=>assets[k]!==current[k]);
    const key=full?crypto.randomUUID():assetKey;
    const state={...project,scene:{...project.scene,assets:undefined}};
    const compact=JSON.stringify({mode:'environment',assetKey:key,project:state});
    if(!full&&compact===lastBody)return;
    const snapshot=full?{...current}:assets;
    const body=full?JSON.stringify({mode:'environment',assetKey:key,project}):compact;
    const {signal}=page;
    posting=true;
    try{
      const response=await fetch('./operator/output',{
        method:'POST',headers:{'Content-Type':'application/json','X-CTG-Operator':'1'},body,signal
      });
      if(signal.aborted)return;
      // A server restart loses its mesh cache. Resend a complete scene.
      if(response.status===409&&!full){assets=null;dirty=true;return;}
      if(!response.ok)throw Error('Could not send the scene to gallery output (HTTP '+response.status+').');
      assets=snapshot;assetKey=key;lastBody=compact;
      clearTimeout(saveTimer);saveTimer=setTimeout(persist,250);
    }catch(error){if(!signal.aborted)fail(error);}
    finally{posting=false;if(dirty)queueOutput();}
  }
  $('editTab').disabled=false;
  if(local)$('galleryOutput').onclick=async e=>{
    if(!edit.data.items.length&&!edit.data.hideBall)return;
    e.preventDefault();
    const target=window.open('about:blank','_blank');
    try{
      const key='current';
      await storeProject(edit.projectData(),key);
      const url=new URL($('galleryOutput').href);url.searchParams.set('scene',key);
      if(target)target.location=url;else location.href=url;
    }catch(err){target?.close();fail(err);}
  };
  function setView(next){
    if(typeof mode==='string')previousMode=mode;
    mode=mode===next&&typeof next==='number'?previousMode:next;
    reset();update();
  }
  function update(transformOnly){
    queueOutput();
    if(transformOnly===true){invalidate();return;}
    for(const b of buttons)b.setAttribute('aria-pressed',mode===b.dataset.view);
    tiles.forEach((b,i)=>b.setAttribute('aria-pressed',mode===i));
    const flat=typeof mode==='number';
    $('wire').setAttribute('aria-pressed',wire);
    $('wire').disabled=flat||mode==='Eye';$('resetView').disabled=flat;
    $('hint').textContent=flat?'Select again to return':mode==='Eye'?'Drag to look around · Scroll to zoom':'Drag to orbit · Scroll to zoom';
    if(mode==='World'&&!$('objects').hidden&&!$('details').hidden)$('hint').textContent='Centre · Move     /     Arcs · Rotate     /     Squares · Scale';
    $('flatTitle').textContent=flat?names[mode]+'  /  '+label(outputs[mode]):'';
    $('testControls').hidden=$('lighting').hidden=!!state.pattern;
    $('testNote').textContent=state.pattern&&mode==='World'?'Calibration patterns apply to the projected room and outputs.':state.pattern===3?'Cyan lines mark X metres. Amber lines mark Z metres. Both continue vertically at the floor edge. White lines mark height.':state.pattern===1?'Major lines every metre. Minor lines every 25 cm.':state.pattern===2?'Each output has a distinct colour and centre cross.':'Use Eye view to check continuity across the seam.';
    for(const key of Object.keys(state)){
      const v=state[key];
      if(key==='spot')$(key).checked=!!v;
      else if(key==='scale')$(key).value=v===1?'1':String(v).slice(1);
      else $(key).value='xyz'.includes(key)?v.toFixed(2):v;
      if($(key+'Out'))$(key+'Out').textContent=key==='light'?v+'°':v.toFixed(2)+(key==='radius'?' m':key==='ev'?' EV':'');
    }
    if(!edit.data.hideBall&&!state.pattern&&Math.hypot(...diff(eyeOf(state),sphere(room,state)))<=state.radius+.03)
      $('testNote').textContent='The eye is inside the test sphere. Move the eye or reduce the radius.';
    $('copySetup').title='Projection and light settings only. Save file in Scene includes objects.';
    const query=new URLSearchParams(state);
    atlasURL=new URL('./?editor&'+query,location.href);
    if(local)$('galleryOutput').href='./gallery.html?environment=1&'+query+'&port='+clamp(Math.floor(+params.get('port')||9980),1,65535);
    $('scale').disabled=!gpu;
    $('renderNote').textContent=gpu?'Static surface textures are reused while orbiting.':'WebGL 2 unavailable. Reduced-detail software preview uses the viewport resolution.';
    invalidate();
  }
  function context(c){
    const ratio=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;
    if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);}
    const g=c.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
    g.lineJoin='round';g.font='12px system-ui';g.textAlign='center';g.textBaseline='middle';
    return {w,h,g};
  }
  function path(g,pts,color,width=1,fill){
    g.beginPath();for(const p of pts)g.lineTo(...p);
    if(fill){g.closePath();g.fillStyle=fill;g.fill();}
    g.lineWidth=width;g.strokeStyle=color;g.stroke();
  }
  function marker(g,[x,y],color,r=5){
    g.beginPath();g.arc(x,y,r+5,0,2*Math.PI);g.fillStyle=color+'30';g.fill();
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill();g.strokeStyle='#13221e';g.lineWidth=1.7;g.stroke();
  }
  function mapView(){
    if(!map.clientWidth)return;
    const {w,h,g}=context(map);
    const k=Math.min((w-73)/10,(h-31)/10.3),x=(w-10*k)/2,y=(h-10.3*k)/2;
    const pt=([u,v])=>[x+k*u,y+k*v];
    unmap=e=>{const b=map.getBoundingClientRect();return [(e.clientX-b.x-x-1)/k,(e.clientY-b.y-y-1)/k];};
    g.save();path(g,room.floor.map(pt),'#456565',1,'#193337');g.clip();
    for(let i=0;i<11;i++){
      path(g,[[i,0],[i,11]].map(pt),'#345056');path(g,[[0,i],[11,i]].map(pt),'#345056');
    }
    g.restore();
    for(const [i,{panel}] of outputs.slice(0,4).entries()){
      const [a,b]=room.playableWalls[panel].map(pt);
      const active=typeof mode==='number'?i===mode:!state.pattern&&(state.seam===3?i===1:i===state.seam||i===state.seam+1);
      path(g,[a,b],active?'#c3f28e':'#75a4ae',2);
      const shifts=[[-27,0],[0,-9],[26,0],[2,12]][i];
      g.fillStyle=active?'#d1f9a3':'#b9c9cf';g.fillText(names[i],(a[0]+b[0])/2+shifts[0],(a[1]+b[1])/2+shifts[1]);
    }
    const corner=room.floor[3];
    path(g,[corner,room.door1].map(pt),'#c59267',2);
    g.setLineDash([4,3]);path(g,[corner,room.door0].map(pt),'#eeb883',1.6);g.setLineDash([]);
    g.fillStyle='#e7b78b';g.fillText('Exit',pt(corner)[0]+20,pt(corner)[1]+17);
    for(const p of players)marker(g,pt(p.point),'#80d6ff',3);
    marker(g,pt([state.x,state.z]),'#c3f28e');
  }
  function overlay(camera){
    const {g,w,h}=context(guide);
    if(mode==='World'&&!wire)edit.handle(camera,w,h,g);
    if(!wire||typeof mode==='number'||mode==='Eye')return;
    const pt=p=>{const [x,y]=project(camera.vp,p);return [w*(1+x)/2,h*(1-y)/2];};
    const eye=eyeOf(state),spot=pt(eye);
    for(const [i,o] of outputs.entries()){
      const s=f[o.panel],front=dot(diff(camera.eye,s.origin),s.normal)>0;
      if(!front&&mode==='Room')continue;
      const points=s.corners.map(pt);
      path(g,[...points,points[0]],'#a4d3d58c',1.15);
      if(o.panel===4)continue;
      const [x,y]=pt(s.at(.5,1));
      g.fillStyle='#101b21ee';g.beginPath();g.roundRect(x-29,y-28,58,21,5);g.fill();
      g.fillStyle='#dfedef';g.fillText(names[i],x,y-17);
    }
    if(mode==='World'){
      g.setLineDash([5,5]);
      for(const p of room.shell)for(const y of [0,room.height])path(g,[spot,pt(xyz(p,y))],'#c7fc9180');
      g.setLineDash([]);
    }
    const foot=pt([state.x,0,state.z]);
    path(g,[spot,foot],'#d8ffac',1.5);marker(g,spot,'#c3f28e',5);
    for(const p of players){
      const head=pt(xyz(p.point,p.height||1.6));path(g,[pt(xyz(p.point)),head],'#85d5ff',2);marker(g,head,'#85d5ff',4);
    }
    if(mode==='World')edit.handle(camera,w,h,g);
  }
  function draw(){
    pending=false;
    const t=performance.now(),W=canvas.clientWidth,H=canvas.clientHeight;
    if(!W||!H)return;
    const dpr=gpu?Math.min(2,devicePixelRatio||1):Math.min(1,Math.sqrt((drag||dragMap?160000:870000)/(W*H)));
    const w=Math.round(W*dpr),h=Math.round(H*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const parent=canvas.getBoundingClientRect();
    function rect(el,s){
      const b=el.getBoundingClientRect(),ratio=s?s.w/s.h:b.width/b.height;
      const width=Math.round(Math.min(b.width,b.height*ratio)*dpr),height=Math.round(Math.min(b.height,b.width/ratio)*dpr);
      return {x:Math.round((b.left-parent.left+b.width/2)*dpr-width/2),y:Math.round((b.top-parent.top+b.height/2)*dpr-height/2),w:width,h:height};
    }
    const rects=[rect(guide,outputs[mode])];
    if(!document.fullscreenElement)tiles.forEach((b,i)=>rects.push(rect(b.firstChild,outputs[i])));
    const camera=observer(room,state,mode,controls,rects[0].w/rects[0].h);
    const passes=engine.passes;
    lastCamera=camera;
    try{engine.draw({...state,scene:edit.data},camera,mode,rects);}catch(e){fail(e);return;}
    overlay(camera);mapView();
    const scale=engine.scale||1;
    $('device').textContent=engine.engine+' · '+(gpu?Math.round(scale*100)+'% · ':'')+'5 surfaces';
    $('resolution').textContent=(local?'Gallery':'Reference')+' atlas · '+layout.width+' × '+layout.height+(gpu?' px. Rendering '+Math.round(layout.width*scale)+' × '+Math.round(layout.height*scale)+' px.':' px.');
    if(engine.passes!==passes)$('timing').textContent='';
    $('meter').textContent=(performance.now()-t).toFixed(1)+' ms CPU · '+(engine.passes===passes?'Cached':gpu?'Rebuilt':'Preview');
  }
  function position(x,z){
    x=+x.toFixed(2);z=+z.toFixed(2);
    if(!inside([x,z],room,.3)){
      $('mapNote').textContent='Keep the eye at least 30 cm inside the tracked floor.';return;
    }
    $('mapNote').textContent='Drag to position the eye. Y is height in metres.';
    state.x=x;state.z=z;
  }
  map.onpointerdown=e=>{dragMap=e.pointerId;map.setPointerCapture(dragMap);position(...unmap(e));update();};
  map.onpointermove=e=>{if(dragMap===e.pointerId){position(...unmap(e));update();}};
  map.onlostpointercapture=()=>{dragMap=null;invalidate();};
  guide.onpointerdown=e=>{if(typeof mode==='number')return;guide.setPointerCapture(e.pointerId);if(mode==='World'&&lastCamera&&edit.drag(e,lastCamera,true))return;drag=e;};
  function rotate(dx,dy){
    controls.yaw-=dx*.007;controls.pitch=clamp(controls.pitch+dy*.006,-1.55,1.45);invalidate();
  }
  guide.onpointermove=e=>{if(mode==='World'&&edit.drag(e,lastCamera,false))return;if(drag?.pointerId===e.pointerId){rotate(e.clientX-drag.clientX,e.clientY-drag.clientY);drag=e;}};
  guide.onlostpointercapture=()=>{edit.end();drag=null;invalidate();};
  function zoom(delta){controls.zoom=clamp(controls.zoom*Math.exp(delta*.001),.28,1.8);invalidate();}
  guide.onwheel=e=>{if(typeof mode!=='number'){e.preventDefault();zoom(e.deltaY);}};
  guide.onkeydown=e=>{
    const op={ArrowUp:()=>rotate(0,14),ArrowDown:()=>rotate(0,-14),ArrowLeft:()=>rotate(-14,0),ArrowRight:()=>rotate(14,0),'+':()=>zoom(-95),'=':()=>zoom(-95),'-':()=>zoom(95)}[e.key];
    if(op){e.preventDefault();op();}
  };
  for(const b of buttons)b.onclick=()=>setView(b.dataset.view);
  tiles.forEach((b,i)=>b.onclick=()=>setView(i));
  $('wire').onclick=()=>{wire=!wire;update();};
  $('full').onclick=()=>$('viewport').requestFullscreen().catch(()=>{$('hint').textContent='Full screen is blocked by this browser.';});
  $('resetView').onclick=()=>{reset();invalidate();};
  $('resetAll').onclick=()=>{state=defaults(room);mode='Room';wire=true;reset();position(state.x,state.z);update();};
  $('centre').onclick=()=>{const d=defaults(room);position(d.x,d.z);state.y=d.y;update();};
  for(const key of Object.keys(state)){
    const el=$(key);
    if(['x','y','z'].includes(key)){
      el.onchange=()=>{
        if(el.value!==''){
          if(key==='y')state.y=+clamp(+el.value,.35,3.5).toFixed(2);
          else position(+$('x').value,+$('z').value);
        }
        update();
      };
    }else el.oninput=()=>{
      state[key]=key==='spot'?Number(el.checked):+el.value;
      if(key==='seam')reset();
      if(key==='pattern'&&state.pattern&&mode==='World')mode='Room';
      update();
    };
  }
  $('copySetup').onclick=async()=>{
    const b=$('copySetup');
    try{await navigator.clipboard.writeText(atlasURL.href);b.textContent='Link copied';}
    catch{window.prompt('Copy rig link link',atlasURL.href);}
    setTimeout(()=>b.innerHTML=icon('Link')+'Copy rig link',1800);
  };
  if(local){
    const {observeTracking}=await import('./tracking.js');
    observeTracking(room,clamp(Math.floor(+params.get('port')||9980),1,65535),(active,connected)=>{
      players=active;
      $('tracking').textContent=connected?'Live tracking · '+players.length+' visitors':'Tracking offline';
      if(!pending&&guide.clientHeight){overlay(observer(room,state,mode,controls,guide.clientWidth/guide.clientHeight));mapView();}
    });
  }
  new ResizeObserver(invalidate).observe($('viewport'));
  new ResizeObserver(invalidate).observe(guide);
  new ResizeObserver(invalidate).observe(map);
  document.addEventListener('fullscreenchange',invalidate);style.onload=invalidate;
  update();
  if(params.get('scene')==='1')$('editTab').click();
}
main().catch(fail);
