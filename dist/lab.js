import {pelagia,swimDemo} from './pelagia.js';
import {galleryTree} from './heartwood-room.js';
import {previewRoom} from './heartwood-preview.js';
import {MAX_PLAYERS, clamp, sub, length, add, parseGallery, createGame, createPlayer, spawn, move, simulate, inside} from './game.js';
import {reefPreview} from './pelagia-preview.js';
import {orbitCamera,createOrbit,createPlan} from './render.js';
import {soundEngine} from './sound.js';

const groups=[
  ['Controls',[
    ['smooth','Aim smoothing',0,1500,5,350,'ms'],
    ['opacity','Near wall opacity',0,100,1,27,'%'],
    ['speed','Simulator speed',.3,3,.05,1.35,'m/s']
  ]],
  ['Moth Debugger',[
    ['aimMinCm','Aim movement',0,50,1,6,'cm'],
    ['beam','Beam travel',.3,3,.05,1.25,'s'],
    ['freeze','Freeze duration',1,20,.5,10,'s'],
    ['blast','Discharge radius',.5,10,.1,3.6,'m'],
    ['goo','Goo lifetime',1,9,.5,4,'s']
  ]],
  ['Bioluminescent Forest',[
    ['entryWaves','Entry waves',0,1,1,1,'switch'],
    ['forestJumps','Jump waves',0,1,1,0,'switch'],
    ['linger','Tree discharge time',1,20,.5,5,'s'],
    ['memory','Trail lifetime',0,30,1,13,'s'],
    ['spores','Spore density',0,2,.1,1,'×']
  ]],
  ['Sound',[
    ['music','Music',0,100,1,42,'%'],
    ['sfx','Effects',0,100,1,72,'%']
  ]]
];
const params=groups.flatMap(([,rows])=>rows);
const $=id=>document.getElementById(id);
const defaults=Object.fromEntries(params.map(([key,,,,,value])=>[key,value]));
const settings={...defaults,era:1};
const linkedRanges=[
  ['wScale','Centroid scale',1,6,.05,4,'m per unit w'],
  ['jumpSpeed','Jump threshold',.1,3,.05,.65,'m/s']
];
const tideRanges=[['pelagiaNative','Native projection resolution',0,1,1,1,'switch']];
const heartwoodRanges=[['heartwoodNative','Native projection resolution',0,1,1,0,'switch']];
let simulatorSettings, linkedGeneration=-1;
const storageKey='ctg-gallery-laser-v1';
const initial=new URLSearchParams(location.hash.slice(1));
let saved={};
try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')||{};}catch{}
for(const [key,,min,max] of params){
  const value=initial.get(key)??saved.settings?.[key];
  if(value!=null&&value!==''&&Number.isFinite(Number(value)))settings[key]=clamp(Number(value),min,max);
}
settings.era=clamp(Math.round(Number(initial.get('era')??saved.settings?.era)||1),1,6);
const requestedMode=initial.get('mode')??saved.mode;
let mode=['drag','simulate','mouse'].includes(requestedMode)?requestedMode:'mouse';
let count=clamp(Math.round(Number(initial.get('count')??saved.count)||6),1,MAX_PLAYERS);
let gameId=['forest','garden','aurora','ripple'].includes(initial.get('game')??saved.game)?'forest':'bugs';
if((initial.get('game')??saved.game)==='heartwood'){
  gameId='heartwood';
  if(!initial.has('mode'))mode='drag';
}
if((initial.get('game')??saved.game)==='pelagia'){
  gameId='pelagia';
  if(initial.has('game')&&!initial.has('mode'))mode='simulate';
}
let paused=false,selected=0,drag=null,copyTimer;
let players=[],game,orbit=null,previous=0,live=null;
const floor=$('floor'),viewport=$('orbit'),audio=soundEngine(settings);
async function readAsset(name){
  const response=await fetch(new URL(name,import.meta.url));
  if(!response.ok)throw Error('Could not load '+name+' ('+response.status+').');
  return response.text();
}
function persist(){
  if(mode==='live')return;
  try{localStorage.setItem(storageKey,JSON.stringify({settings,mode,count,game:gameId,positions:players.map(p=>p.point)}));}catch{}
}
function parameters(){
  $('parameters').replaceChildren();
  const panels=mode!=='live'?groups:game.tide?[...groups,['Pelagia',tideRanges]]:game.tree?[...groups,['Heartwood',heartwoodRanges]]:[...groups,['Tracking',linkedRanges]];
  for(const [group,rows] of panels){
    if(game.tide&&!['Controls','Sound','Pelagia'].includes(group))continue;
    if(game.tide&&group==='Controls'&&mode==='live')continue;
    if(game.tree&&!['Controls','Sound','Heartwood'].includes(group))continue;
    if(group===(game.garden?'Moth Debugger':'Bioluminescent Forest'))continue;
    const heading=document.createElement('h3');heading.textContent=group;
    $('parameters').append(heading);
    for(const [key,label,min,max,step,fallback,suffix] of rows){
      if(game.tide&&key==='opacity')continue;
      if((game.garden||game.tree||game.tide)&&key==='smooth')continue;
      if(mode==='live'&&key==='speed')continue;
      const wrap=document.createElement('div'),field=document.createElement('label');
      const name=document.createElement('span'),value=document.createElement('output'),input=document.createElement('input');
      if(suffix==='switch'){
        wrap.className='param';name.textContent=label;
        input.type='checkbox';input.id='param-'+key;input.checked=!!settings[key];
        field.append(name,input);wrap.append(field);$('parameters').append(wrap);
        input.addEventListener('change',()=>{
          settings[key]=Number(input.checked);
          if(mode==='live')live.setting(key,settings[key]);
          updateControls();persist();
        });
        continue;
      }
      wrap.className='param';name.textContent=game.garden&&key==='music'?'Soundscape':label;input.type='range';input.id='param-'+key;
      const current=settings[key]??fallback;
      input.min=min;input.max=max;input.step=step;input.value=current;
      field.htmlFor=input.id;value.setAttribute('for',input.id);
      value.value=current+' '+suffix;field.append(name,value);wrap.append(field,input);
      $('parameters').append(wrap);
      input.addEventListener('input',()=>{
        settings[key]=Number(input.value);value.value=settings[key]+' '+suffix;
        if(mode==='live'&&key!=='opacity')live.setting(key,settings[key]);
        audio.volumes();persist();
      });
    }
  }
}
function currentPlayers(){return mode==='live'?live.players():players.slice(0,mode==='mouse'?1:count);}
function updateControls(){
  $('player-count').textContent=mode==='mouse'?'1 / 1':count+' / '+MAX_PLAYERS;
  $('population').hidden=mode==='mouse'||mode==='live';$('fewer').disabled=count===1;$('more').disabled=count===MAX_PLAYERS;
  $('fire').disabled=paused||game.celebration>0||(mode==='live'&&!live.canTrigger);
  $('jump').disabled=$('fire').disabled||(game.garden&&!settings.forestJumps);
  $('fire').hidden=game.garden||!!game.tree||!!game.tide;
  $('jump').hidden=!!game.tree;
  document.querySelector('.open-editor').href=mode==='live'?'./operator.html?editor':'./?editor';
  const hints=game.tide?
    {drag:'Move slowly or rest on the pearl.',mouse:'After a dash, slow down for five seconds.',simulate:'Watch fish approach, scatter and return.'}:game.tree?
    {drag:'Drag a visitor onto an amber root tip across from Wall 2.',mouse:'Rest on an amber root tip across from Wall 2.',simulate:'Visitors send light from the far side of the room.'}:
    game.garden?
    {mouse:settings.forestJumps?'Follow a root. Click to jump.':'Follow a root and hold still to charge it.',simulate:'Watch roots carry light into trees.',drag:'Add a visitor with + or drag a player onto a root.'}:
    {mouse:'Move to aim. Click to fire. Jump to shoot and pulse.',simulate:'Players walk. Jump or fire manually.',drag:'Drag to aim.'};
  $('mode-hint').textContent=mode==='live'?'Drag on the floor to control a mouse player.':hints[mode];
  document.body.classList.toggle('live-mode',mode==='live');
  floor.style.cursor=mode==='drag'?(drag?'grabbing':'grab'):mode==='mouse'?'crosshair':'default';
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
}
function readPositions(room){
  const raw=initial.get('positions');
  const positions=raw?raw.split(';').slice(0,MAX_PLAYERS).map(pair=>pair.split(',').map(Number)):saved.positions;
  return Array.from({length:MAX_PLAYERS},(_,i)=>{
    const p=positions?.[i];
    const player=createPlayer(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&inside(p,room,0)?p:spawn(room,i),i);
    const angle=initial.get('aim')?.split(',')[i];
    if(angle&&Number.isFinite(Number(angle)))player.aim=[Math.cos(+angle),Math.sin(+angle)];
    return player;
  });
}
function updateStatus(){
  if(game.tree||game.tide){
    $('level').textContent='';
    $('pops').textContent=(game.tree??game.tide).status;
    $('celebrate').hidden=$('frozen').hidden=true;
    return;
  }
  if(!game.garden)$('era').value=game.era+1;
  $('level').textContent=game.garden?'':'Level '+game.level+' · '+game.eraName;
  $('pops').textContent=game.garden?game.forest.awake+' / '+game.forest.trees.length+' trees awake':game.pops+' / '+game.targets.length+' cleared';
  $('celebrate').hidden=!game.celebration;
  if(game.celebration)$('celebrate').textContent='Level '+game.level+' cleared';
  $('frozen').hidden=!game.frozen&&!game.boost;
  $('frozen').textContent=[game.boost?'Rapid fire · '+Math.ceil(game.boost)+' s':'',game.frozen?'Frozen · '+Math.ceil(game.frozen)+' s':''].filter(Boolean).join('  ·  ');
  $('fire').disabled=paused||game.celebration>0||(mode==='live'&&!live.canTrigger);
  $('jump').disabled=$('fire').disabled||(game.garden&&!settings.forestJumps);
}
async function main(){
  const [obj,shader]=await Promise.all([readAsset('CTGWalls.obj'),readAsset('laser.frag').catch(e=>e)]);
  const room=parseGallery(obj),plan=createPlan(floor,room);
  // The local operator server advertises its input module. The public
  // simulator never opens a socket or imports machine-specific code.
  if(location.hostname==='127.0.0.1'&&document.querySelector('meta[name="ctg-live"]')){
    const {createLive}=await import('./live.js');
    live=createLive(room,settings);
    if(requestedMode==='live'||location.pathname==='/operator.html')mode='live';
  }
  players=readPositions(room);
  try{
    if(shader instanceof Error)throw shader;
    orbit=createOrbit(viewport,room,shader);
  }catch(e){
    if(viewport.getContext('2d')){
      const controls=orbitCamera(viewport,room,1);
      let reef,tree;
      orbit={preview:true,world:controls.world,reset:controls.reset,toggle:controls.toggle,get azimuth(){return controls.azimuth;},
        draw(game,players,settings){
          if(game.tide){
            reef??=reefPreview(viewport,room,controls);
            reef(game,players);
          }else{
            tree??=previewRoom(viewport,room,controls);
            tree.draw(game,players,settings);
          }
        }};
    }
    $('orbit-error').hidden=false;$('orbit-error').textContent='The 3D viewport requires WebGL 2. The floor view still works.';
    $('reset-view').disabled=true;$('present').disabled=true;
  }
  function resetPlayers(){
    drag=null;selected=0;
    players.forEach(p=>{
      p.goal=null;p.restUntil=0;p.seekTree=p.id%2===0;p.lastPulse=-10;p.vector=null;p.lastMove=null;p.aimAnchor=null;
    });
  }
  const roomLabel=viewport.getAttribute('aria-label');
  function setWorld(on){
    orbit?.world.set(on);
    $('world').setAttribute('aria-pressed',String(on));
    $('world').textContent=on?'Gallery view':'World view';
    $('inside').hidden=on;
    $('figures').hidden=on||(!game.tree&&!game.tide);
    const inside=$('inside').getAttribute('aria-pressed')==='true';
    $('camera-hint').textContent=on?(matchMedia('(pointer: coarse)').matches
      ?'Drag to orbit · Two fingers to pan or pinch to zoom'
      :'Drag to orbit · Shift-drag to pan · Scroll to zoom')
      :inside?'Drag to look around':'Drag to orbit · Scroll to zoom';
    viewport.setAttribute('aria-label',on?'Pelagia world. Drag or use arrows to orbit. Hold Shift to pan. Scroll or use plus and minus to zoom.':roomLabel);
  }
  $('world').onclick=()=>setWorld(!orbit.world.active);
  function showGame(id){
    document.body.dataset.game=id;
    $('world').hidden=!game.tide||!orbit;
    setWorld(!!game.tide&&!!orbit?.world.active);
    if(game.tree||game.tide)(game.tree??game.tide).hidePeople=$('figures').getAttribute('aria-pressed')==='true';
    const unavailable=!orbit||(orbit.preview&&!game.tree&&!game.tide);
    $('orbit-error').hidden=!unavailable;
    if(orbit?.preview&&!game.tree&&!game.tide)viewport.getContext('2d').clearRect(0,0,viewport.width,viewport.height);
    $('reset-view').disabled=$('present').disabled=$('inside').disabled=!!unavailable;
    $('era').hidden=game.garden||!!game.tree||!!game.tide;
    $('title').textContent=game.garden?'Bioluminescent Forest':'Moth Debugger';
    $('goal').textContent=game.garden?'Stay on a root to charge its tree and build its sound.':'Clear all four walls. Move to charge a stronger jump.';
    $('legend').innerHTML=game.garden?'<span>Walk to grow roots</span><span>Stay to charge a tree</span>':'<span>❄ Step to freeze</span><span>ϟ Discharge</span><span>» Shoot for rapid fire</span><span>Step on a can to spray</span>';
    if(game.tide){
      $('title').textContent=orbit?.preview?'Pelagia · CPU preview':'Pelagia';
      $('goal').textContent='Move slowly to meet the fish. Stand on the pearl for the best view.';
      $('legend').innerHTML='<span>Amber · Curious</span><span>Turquoise · Together</span>';
    }
    if(game.tree){
      $('title').textContent='Heartwood';
      $('goal').textContent='Stand on an amber root tip for 1.5 seconds. Follow the light up the tree on Wall 2.';
      $('legend').innerHTML='<span>Teal · Water ripples</span><span>Amber · Root tips</span>';
      if(orbit?.preview)$('legend').innerHTML+='<span>Sampled preview</span>';
    }
    for(const b of document.querySelectorAll('button[data-game]'))b.setAttribute('aria-pressed',String(b.dataset.game===id));
    parameters();updateControls();updateStatus();
  }
  function choose(id){
    if(mode==='live'){live.configure({game:id,restart:id===gameId});return;}
    if(id==='heartwood'&&gameId!==id)mode='drag';
    if(id==='pelagia'&&gameId!==id)mode='simulate';
    gameId=id;
    game=id==='pelagia'?pelagia(room,audio.cue):id==='heartwood'?galleryTree(room,settings,audio.cue):createGame(room,settings,id,audio.cue);
    audio.setGame(!!game.tree||game.garden,!!game.tide);
    resetPlayers();
    showGame(id);
  }
  if(mode==='live'){
    simulatorSettings={...settings};
    game=gameId==='pelagia'?pelagia(room):gameId==='heartwood'?galleryTree(room,settings):createGame(room,settings,gameId);
    showGame(gameId);
    live.start(initial.get('game'));
  }else choose(gameId);
  if(game.tide&&orbit&&initial.get('view')==='world')setWorld(true);
  for(const b of document.querySelectorAll('button[data-game]'))b.addEventListener('click',()=>{
    if(gameId!==b.dataset.game){choose(b.dataset.game);persist();}
  });
  function present(show){
    document.body.classList.toggle('presenting',show);
    $('present').setAttribute('aria-pressed',String(show));
    $('leave').hidden=!show;
    if(show)viewport.focus({preventScroll:true});
    else $('present').focus({preventScroll:true});
  }
  $('present').addEventListener('click',()=>present(true));
  $('leave').addEventListener('click',()=>present(false));
  document.addEventListener('keydown',e=>{
    if(!document.body.classList.contains('presenting'))return;
    if(e.key==='Escape')present(false);
    if(e.key===' '&&e.target===viewport){e.preventDefault();$('pause').click();}
  });
  $('era').addEventListener('change',()=>{
    settings.era=Number($('era').value);
    if(mode==='live')live.configure({game:'bugs',settings:{era:settings.era}});
    else choose('bugs');
    persist();
  });
  $('inside').disabled=!orbit||(orbit.preview&&!game.tree&&!game.tide);
  $('inside').addEventListener('click',()=>{
    const on=orbit.toggle();
    $('inside').setAttribute('aria-pressed',String(on));
    $('inside').textContent=on?'Orbit view':'Inside room';
    $('camera-hint').textContent=on?'Drag to look around':'Drag to orbit · Scroll to zoom';
  });
  $('figures').onclick=()=>{
    const subject=game.tree??game.tide;
    subject.hidePeople=!subject.hidePeople;
    $('figures').setAttribute('aria-pressed',String(subject.hidePeople));
    $('figures').textContent=subject.hidePeople?'Show people':'Hide people';
  };
  $('restart').addEventListener('click',()=>choose(gameId));
  $('audio').addEventListener('click',async()=>{
    if(mode==='live'){live.configure({sound:!live.frame?.sound});return;}
    try{
      await audio.enable(!audio.active);
      $('audio').textContent=audio.active?'Sound on':'Sound off';
      $('audio').setAttribute('aria-pressed',String(audio.active));audio.cue('switch');
    }catch{$('audio').textContent='Sound unavailable';}
  });
  const fire=()=>{if(game.tree||game.tide)return;if(mode==='live')live.trigger('fire');else if(!paused)game.fire(players[selected]);};
  const jump=()=>{if(game.tree)return;if(mode==='live')live.trigger('jump');else if(!paused&&(!game.garden||settings.forestJumps))game.jump(players[selected]);};
  $('jump').addEventListener('click',jump);
  $('fire').addEventListener('click',fire);
  $('reset-view').addEventListener('click',()=>orbit?.reset());
  $('reset-settings').addEventListener('click',()=>{
    if(mode==='live')live.configure({resetSettings:true});
    else Object.assign(settings,defaults);
    parameters();updateControls();audio.volumes();persist();
  });
  $('pause').addEventListener('click',()=>{
    if(mode==='live'){live.configure({paused:!paused});return;}
    paused=!paused;audio.pause(paused);
    $('pause').textContent=paused?'Resume':'Pause';$('pause').setAttribute('aria-pressed',String(paused));
    $('scene-state').textContent=paused?'Paused':'Running';
    document.querySelector('.live-dot').style.opacity=paused?.35:1;updateControls();
  });
  $('more').addEventListener('click',()=>{count=Math.min(count+1,MAX_PLAYERS);updateControls();audio.cue('select');persist();});
  $('fewer').addEventListener('click',()=>{count=Math.max(count-1,1);selected=Math.min(selected,count-1);drag=null;updateControls();audio.cue('select');persist();});
  document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{
    if(mode===b.dataset.mode)return;
    const switchLive=mode==='live'||b.dataset.mode==='live';
    if(switchLive){
      mode=b.dataset.mode;
      if(mode==='live'){
        simulatorSettings={...settings};
        paused=false;linkedGeneration=-1;audio.pause(true);live.start();showGame(gameId);
      }else{
        live.stop();Object.assign(settings,simulatorSettings);paused=false;
        $('pause').textContent='Pause';$('pause').setAttribute('aria-pressed','false');
        $('scene-state').textContent='Running';audio.pause(false);
        choose(gameId);persist();
      }
      return;
    }
    mode=b.dataset.mode;resetPlayers();updateControls();audio.cue('select');persist();
  }));
  $('copy').addEventListener('click',async()=>{
    const link=new URL(location.href),state=new URLSearchParams();
    for(const [key] of params)state.set(key,String(settings[key]));
    if(orbit?.world.active)state.set('view','world');
    state.set('era',game.era+1);state.set('game',gameId);state.set('mode',mode==='live'?'mouse':mode);state.set('count',String(count));
    if(mode!=='simulate'&&mode!=='live'){
      state.set('positions',currentPlayers().map(p=>p.point.map(v=>v.toFixed(3)).join(',')).join(';'));
      state.set('aim',currentPlayers().map(p=>Math.atan2(p.aim[1],p.aim[0]).toFixed(4)).join(','));
    }
    link.hash=state.toString();clearTimeout(copyTimer);
    try{await navigator.clipboard.writeText(link.href);$('copy-status').textContent='Setup link copied';}
    catch{history.replaceState(null,'',link);$('copy-status').textContent='Setup link is in the address bar';}
    copyTimer=setTimeout(()=>$('copy-status').textContent='',3600);
  });
  const steer=(p,point,e)=>move(p,point,room,settings.smooth/1000,e.timeStamp,game.garden?0:settings.aimMinCm/100);
  floor.addEventListener('pointerdown',e=>{
    if(mode==='live'){live.startDrag(e,plan,floor);return;}
    if(e.button!==0||mode==='simulate')return;
    const point=plan.fromPointer(e);
    if(mode==='mouse'&&inside(point,room,0)){
      steer(players[0],point,e);if(game.garden||game.tide)jump();else fire();persist();return;
    }
    if(mode!=='drag')return;
    let dist=plan.hitRadius(),nearest=-1;
    currentPlayers().forEach((p,i)=>{const d=length(sub(point,p.point));if(d<dist){nearest=i;dist=d;}});
    if(nearest<0)return;
    selected=nearest;drag={id:e.pointerId,offset:sub(players[selected].point,point)};
    floor.setPointerCapture(e.pointerId);audio.cue('select',players[selected].point);updateControls();
  });
  floor.addEventListener('pointermove',e=>{
    if(mode==='live'){live.moveDrag(e,plan);return;}
    const samples=e.getCoalescedEvents?.();
    for(const sample of samples?.length?samples:[e]){
      const p=plan.fromPointer(sample);
      if(mode==='mouse'&&inside(p,room,0))steer(players[0],p,sample);
      if(mode==='drag'&&drag?.id===e.pointerId)steer(players[selected],add(p,drag.offset),sample);
    }
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])floor.addEventListener(event,e=>{
    if(mode==='live'){live.release(e);return;}
    if(drag?.id===e.pointerId){drag=null;updateControls();persist();}
  });
  floor.addEventListener('keydown',e=>{
    if(mode==='live'){
      if(!e.repeat&&(e.code==='Space'||e.code==='KeyF')){e.preventDefault();(e.code==='Space'?jump:fire)();}
      return;
    }
    const directions={ArrowUp:[0,-.18],ArrowDown:[0,.18],ArrowLeft:[-.18,0],ArrowRight:[.18,0]};
    if(e.key===' '){e.preventDefault();if(!e.repeat)jump();return;}
    if(e.key==='Enter'){e.preventDefault();if(!game.garden)fire();return;}
    if(mode==='drag'&&(e.key==='['||e.key===']')){
      selected=(selected+(e.key===']'?1:count-1))%count;e.preventDefault();return;
    }
    if(mode==='simulate'||!directions[e.key])return;
    e.preventDefault();
    const [x,y]=directions[e.key],a=orbit?.azimuth??0;
    const delta=[x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a)];
    steer(players[selected],add(players[selected].point,delta),e);persist();
  });
  let lastStatus="",previousGame,previousCount=0;
  function linkedFrame(now){
    const snapshot=live.frame;
    const active=live.players();
    let status=snapshot?(snapshot.paused?'Projection paused':snapshot.tracking?'Projection linked · Tracking live':'Projection linked · Waiting for tracking'):'Waiting for projection';
    if(snapshot?.renderFps!=null)status+=' · '+snapshot.renderFps+' atlas fps';
    if($('scene-state').textContent!==status)$('scene-state').textContent=status;
    if(snapshot&&live.game){
      const changed=gameId!==snapshot.id||linkedGeneration!==live.generation||game!==live.game;
      game=live.game;gameId=snapshot.id;paused=snapshot.paused;
      if(game.tree||game.tide)(game.tree??game.tide).hidePeople=$('figures').getAttribute('aria-pressed')==='true';
      for(const [key,,,,,fallback,suffix] of [...params,...linkedRanges,...heartwoodRanges,...tideRanges]){
        if(key==='opacity'||key==='speed')continue;
        const field=$('param-'+key);
      if(field&&field===document.activeElement)continue;
        const value=Number(snapshot.settings[key]??fallback);
        settings[key]=value;
        if(field){
          if(suffix==='switch')field.checked=!!value;
          else{field.value=value;field.parentElement.querySelector('output').value=value+' '+suffix;}
        }
      }
      if(changed){linkedGeneration=live.generation;showGame(gameId);}
      $('pause').textContent=paused?'Resume':'Pause';
      $('pause').setAttribute('aria-pressed',String(paused));
      $('audio').textContent=snapshot.sound?'Sound on':'Sound off';
      $('audio').setAttribute('aria-pressed',String(!!snapshot.sound));
      updateStatus();
    }
    $('player-count').textContent=active.filter(p=>p.trackingId!=='Mouse').length+' / '+MAX_PLAYERS;
    $('fire').disabled=!live.canTrigger||paused||game.celebration>0;
    $('jump').disabled=$('fire').disabled||(game.garden&&!settings.forestJumps);
    orbit?.draw(game,active,settings);
    if(!document.body.classList.contains('presenting'))plan.draw(game,active,-1,settings,orbit?.azimuth);
    live.display(orbit?.preview||orbit?.world.active?null:orbit,now);
  }
  function frame(now){
    // Pelagia substeps its swimmers. Let a slow CPU preview advance
    // through the full interval between frames, up to a suspension guard.
    const maxStep=game.tree ? .35 : game.tide&&orbit?.preview ? .30 : .08;
    const dt=previous?Math.min(maxStep,(now-previous)/1000):0;
    previous=now;
    if(mode==='live'){
      linkedFrame(now);
      requestAnimationFrame(frame);
      return;
    }
    const active=currentPlayers();
    if(!paused){
      if(game!==previousGame){previousGame=game;previousCount=0;}
      if(mode!=='live'&&game.garden&&settings.entryWaves)for(const p of active.slice(previousCount))
        game.forest.pulse(p.point,192+p.id*17);
      previousCount=active.length;
      if(mode==='simulate')active.forEach((p,i)=>{
          if(game.tide&&i<2){swimDemo(p,i,room,game.time,dt,now,settings.speed);return;}
        if(game.time>=(p.restUntil||0)){
          if(game.tree&&p.seekTree&&!p.goal)p.goal=game.tree.pads[i%game.tree.pads.length].point;
          if(game.garden&&p.seekTree&&(!p.goal||length(sub(p.goal,p.point))<.22)){
            const trees=game.forest.trees;
            const resting=trees.filter(h=>!h.charge);
            const group=resting.length?resting:trees;
            p.goal=group[(p.id+Math.floor(game.time*.34))%group.length].p;
          }
          simulate(p,dt,room,settings.speed*(.84+.04*(i%8))*(game.garden?1+.63*Math.sin(game.time*.87+i):1),settings.smooth/1000,now,game.garden?0:settings.aimMinCm/100);
          if(length(sub(p.goal,p.point))<.22){
            p.restUntil=game.time+(game.tree&&p.seekTree?2.4:game.garden&&p.seekTree?5.5+Math.random()*1.4:Math.random()*1.3);
            if(game.tree)p.goal=null;
            p.seekTree=!p.seekTree;
          }
        }
      });
      game.tick(dt,active);
      if(game.tide)audio.followWater(game.tide);
      if(game.garden)audio.follow(game.forest.trees);
    }
    orbit?.draw(game,active,settings);
    if(!document.body.classList.contains("presenting"))plan.draw(game,active,mode==='simulate'||mode==='live'?-1:selected,settings,orbit?.azimuth);
    const status=[game.tree?.status,game.tide?.status,game.level,game.pops,game.forest?.awake,Math.ceil(game.frozen),Math.ceil(game.boost),game.celebration>0,game.celebration>.65].join("/");
    if(status!==lastStatus){updateStatus();lastStatus=status;}
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
main().catch(e=>{
  console.error(e);$('scene-state').textContent='Unavailable';$('orbit-error').hidden=false;
  $('orbit-error').textContent=e.message;$('mode-hint').textContent='Gallery could not load.';
});
