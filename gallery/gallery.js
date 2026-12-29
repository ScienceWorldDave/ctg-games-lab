import {paintFloorMarks} from './alignment.js';
import {pelagia,swimDemo} from './pelagia.js';
import {parseGallery,createGame,createPlayer,spawn,simulate,clamp} from './game.js';
import {createOrbit} from './render.js';
import {scaleLayout,validate} from './atlas.js';
import {tracker} from './tracking.js';
import {connectProjection} from './projection-link.js';
import {atlasProfiler,atlasQueue,localHistory} from './performance.js';

const params=new URLSearchParams(location.search),canvas=document.querySelector('canvas');
const controlRanges={
  markers:[0,1],smooth:[0,1500],aimMinCm:[0,50],entryWaves:[0,1],forestJumps:[0,1],
  wScale:[1,6],jumpSpeed:[.1,3],beam:[.3,3],freeze:[1,20],blast:[.5,10],
  goo:[1,9],linger:[1,20],memory:[0,30],spores:[0,2],era:[1,6],pelagiaNative:[0,1]
};
function applySettings(target,values){
  for(const [key,[min,max]] of Object.entries(controlRanges)){
    const value=values?.[key];
    if(Number.isFinite(value))target[key]=clamp(value,min,max);
  }
}
async function asset(file){
  const response=await fetch(file);
  if(!response.ok)throw Error('Missing '+file);
  return response.text();
}
function test(layout,room){
  const g=canvas.getContext('2d');
  for(const {x,y,w,h,panel,name} of layout.surfaces){
    g.save();g.translate(x,y);
    const c=['#6fe8ff','#c5a5ff','#ffc482','#78f1ba','#ffe779'][panel];
    g.fillStyle='#0d1821';g.fillRect(0,0,w,h);
    g.strokeStyle=c;g.lineWidth=2;g.globalAlpha=.26;
    for(let i=1;i<10;i++){
      g.beginPath();g.moveTo(i*w/10,0);g.lineTo(i*w/10,h);g.moveTo(0,i*h/10);g.lineTo(w,i*h/10);g.stroke();
    }
    g.globalAlpha=1;g.lineWidth=8;g.strokeRect(4,4,w-8,h-8);
    if(panel===4){
      g.beginPath();
      for(const [a,b] of room.floor)g.lineTo(a*w/9.938725,b*h/10.287333);
      g.closePath();g.stroke();
    }
    g.fillStyle=c;g.font='bold '+Math.round(h*.046)+'px sans-serif';
    g.fillText(panel===4?'0,0   +X →   +Z ↓':'LEFT   /   TOP',w*.045,h*.10);
    g.textAlign='right';g.fillText(panel===4?'FLOOR':'RIGHT   /   BASE',w*.95,h*.92);
    g.textAlign='center';g.font='bold '+Math.round(h*.12)+'px sans-serif';
    g.fillText(name,w*.5,h*.48);
    g.font=Math.round(h*.05)+'px monospace';g.fillText(w+' × '+h,w*.5,h*.59);
    g.restore();
  }
}
async function followOutput(onChange){
  const stream=new EventSource('./operator/output');
  return new Promise(resolve=>{
    let initialized=false,assets,assetKey;
    stream.addEventListener('output',event=>{
      const selection=JSON.parse(event.data);
      if(selection.mode==='environment'){
        const scene=selection.project.scene;
        if(scene.assets){assets=scene.assets;assetKey=selection.assetKey;}
        else if(assets&&assetKey===selection.assetKey)scene.assets=assets;
        else return;
      }
      if(initialized)onChange(selection);
      else {initialized=true;resolve(selection);}
    });
    stream.onerror=()=>{
      if(initialized)return;
      initialized=true;
      resolve({mode:'games'});
    };
  });
}
// Overlay in the original raster coordinate system, clipped to the floor.
function floorMarkers(layout,room){
  const {x,y,w,h}=layout.surfaces.find(s=>s.panel===4);
  const [width,depth]=room.extent;
  let layer;
  return people=>{
    if(!people){
      layer?.remove();layer=null;return;
    }
    if(!layer){
      layer=document.createElement('canvas');
      layer.width=w;layer.height=h;
      Object.assign(layer.style,{position:'absolute',pointerEvents:'none',
        left:100*x/layout.width+'%',top:100*y/layout.height+'%',
        width:100*w/layout.width+'%',height:100*h/layout.height+'%'});
      document.body.append(layer);
      const ctx=layer.getContext('2d');
      ctx.scale(w/width,h/depth);
      ctx.beginPath();
      for(const p of room.floor)ctx.lineTo(...p);
      ctx.closePath();ctx.clip();
    }
    const ctx=layer.getContext('2d');
    ctx.clearRect(0,0,width,depth);
    paintFloorMarks(ctx,people,room);
  };
}
async function main(){
  const [obj,raw,fragment]=await Promise.all(['CTGWalls.obj','layout.json','laser.frag'].map(asset));
  const room=parseGallery(obj);
  let selection={mode:'games'},updateEnvironment;
  if(!['environment','game','scene','test','demo','scale'].some(key=>params.has(key))){
    selection=await followOutput(next=>{
      if(next.mode!==selection.mode)location.reload();
      else if(next.mode==='environment'){
        selection=next;
        updateEnvironment?.(next.project);
      }
    });
  }
  if(params.get('environment')==='1'||selection.mode==='environment'){
    // Keep the canvas at the calibrated size. The setup's default 50% scale
    // limits the separate color and depth buffers used to render the scene.
    const [{renderer},{readSetup}]=await Promise.all([import('./environment.js'),import('./spatial.js')]);
    const layout=validate(JSON.parse(raw));
    canvas.width=layout.width;canvas.height=layout.height;
    let state=readSetup(room,params);
    if(params.has('scene')){
      const {storeProject,readProject}=await import('./scene.js');
      const file=params.get('scene')==='file';
      const data=file?JSON.parse(await asset('CTG-scene.json')):await storeProject(null,params.get('scene'));
      if(!data)throw Error('Load the scene in the local editor in this browser first.');
      const saved=readProject(room,data);
      if(file)Object.assign(state,saved.settings,{scale:state.scale});
      state.scene=saved.scene;
    }
    const output=renderer(canvas,room,layout,true);
    if(!output)throw Error('WebGL 2 is required for gallery output.');
    const gl=canvas.getContext('webgl2');
    if(gl.drawingBufferWidth!==layout.width||gl.drawingBufferHeight!==layout.height)throw Error('GPU reduced the environment atlas size.');
    let pending=false,people=[],revision=0;
    const edits=atlasQueue(gl,null,2);
    const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(paint);}};
    function paint(){
      pending=false;
      if(gl.isContextLost())return;
      if(!edits.ready()){schedule();return;}
      output.draw(state,null,null,[],state.pattern?people:[]);
      edits.submit();
    }
    canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
    canvas.addEventListener('webglcontextrestored',()=>location.reload());
    if(selection.mode==='environment'){
      const {readProject}=await import('./scene.js');
      const verified=new WeakSet();
      updateEnvironment=project=>{
        try{
          const saved=readProject(room,project,verified);
          state={...saved.settings,scene:{...saved.scene,revision:++revision}};
          schedule();
        }catch(error){console.error('Invalid operator scene',error);}
      };
      updateEnvironment(selection.project);
    }else schedule();
    if(state.pattern||selection.mode==='environment'){
      const {observeTracking}=await import('./tracking.js');
      observeTracking(room,clamp(Math.floor(+params.get('port')||9980),1,65535),active=>{
        if(!active.length&&!people.length)return;
        people=active;
        if(state.pattern)schedule();
      });
    }
    return;
  }
  const scale=[.125,.25,.5,1].includes(+params.get('scale'))?+params.get('scale'):1;
  const layout=scaleLayout(validate(JSON.parse(raw)),scale);
  canvas.width=layout.width;canvas.height=layout.height;
  if(params.get('test')==='1'){test(layout,room);return;}
  const settings={smooth:350,aimMinCm:6,forestJumps:false,entryWaves:true,
    beam:1.25,freeze:10,blast:3.6,goo:4,linger:5,memory:13,spores:1,era:clamp(Math.round(+params.get('era')||1),1,6),pelagiaNative:Number(params.get('pelagiaNative')!=='0')};
  for(const key of ['smooth','aimMinCm'])if(params.has(key)&&Number.isFinite(+params.get(key)))
    settings[key]=clamp(+params.get(key),0,key==='smooth'?1500:50);
  for(const key of ['forestJumps','entryWaves'])if(params.has(key))settings[key]=params.get(key)==='1';
  for(const key of ['wScale','jumpSpeed'])if(+params.get(key)>0)settings[key]=+params.get(key);
  const demoCount=clamp(Math.floor(+params.get('demo')||0),0,20);
  const sessionKey='ctg.projection.'+location.pathname+location.search;
  let config={};
  if(!demoCount)try{config=JSON.parse(sessionStorage.getItem(sessionKey))??{};}catch{}
  const baseSettings={...settings};
  settings.operatorOverrides={};
  applySettings(settings.operatorOverrides,config.overrides);
  Object.assign(settings,settings.operatorOverrides);
  const gameIds=['forest','bugs','pelagia'];
  const gameId=gameIds.includes(config.game)?config.game:gameIds.includes(params.get('game'))?params.get('game'):'forest';
  let link;
  const cue=key=>link?.cue(key);
  const game=gameId==='pelagia'?pelagia(room,cue):createGame(room,settings,gameId,cue);
  // The gallery runs one game per page. Let GLSL discard the other game's
  // shading paths. Keep #version first and the simulator's runtime switch intact.
  const shader=fragment.replace('\n','\n#define GALLERY_GARDEN '+Boolean(game.garden)+'\n');
  const renderer=createOrbit(canvas,room,shader,layout);
  const gl=canvas.getContext('webgl2');
  if(gl.drawingBufferWidth!==layout.width||gl.drawingBufferHeight!==layout.height)throw Error('GPU reduced canvas size. Check maximum framebuffer dimensions.');
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();setTimeout(()=>location.reload(),3000);});
  const input=tracker(room,game,settings);
  const markers=floorMarkers(layout,room);
  const demo=Array.from({length:demoCount},(_,i)=>createPlayer(spawn(room,i),i));
  const port=clamp(Math.floor(+params.get('port')||9980),1,65535);
  link=demoCount?null:connectProjection(room,game,settings,input,port,command=>{
    if(command.resetSettings){
      for(const key of Object.keys(settings.operatorOverrides))delete settings[key];
      Object.assign(settings,baseSettings,{operatorOverrides:{}});
    }
    applySettings(settings.operatorOverrides,command.settings);
    Object.assign(settings,settings.operatorOverrides);
    const nextGame=gameIds.includes(command.game)?command.game:gameId;
    if(typeof command.paused==='boolean')config.paused=command.paused;
    const {markers:temporary,...overrides}=settings.operatorOverrides;
    config={...config,game:nextGame,overrides};
    sessionStorage.setItem(sessionKey,JSON.stringify(config));
    settings.paused=!!config.paused;link.setPaused(settings.paused);
    if(command.restart||nextGame!==gameId||Number.isFinite(command.settings?.era)){
      link.close();location.reload();
    }
  });
  settings.paused=!!config.paused;
  link?.setPaused(settings.paused);
  const mode=params.get('perf'),detail=mode==='1'||mode==='hud';
  // Keep fence and CPU measurements during the show. Only ask the driver
  // for Pelagia's individual GPU pass timings in a diagnostic run.
  const profile=atlasProfiler(gl,()=>performance.now(),detail,detail||!game.tide),cpu=profile.cpu;
  const limit=game.tide&&params.get('queue')!=='1'?2:1;
  const queue=atlasQueue(gl,profile,limit),record=detail||game.tide?localHistory(mode==='hud'):null;
  let previous=0,lastReport,history;
  function frame(now){
    const start=performance.now();
    profile.start(start);
    if(detail)cpu.add('rafDelay',start-now);
    const dt=previous?clamp((now-previous)*.001,0,.08):0;
    previous=now;
    let phase=cpu.now();
    demo.forEach((p,i)=>{
      if(game.tide&&i<2)swimDemo(p,i,room,game.time,dt,now);
      else simulate(p,dt,room,1.25,settings.smooth/1000,now);
    });
    const nowMs=performance.now();
    const active=link?link.players(nowMs):demo;
    cpu.end('tracking',phase);phase=cpu.now();
    if(!config.paused)game.tick(dt,active,cpu);
    cpu.end('simulation',phase);
    function finish(){
      // Let the GPU start on the atlas before serializing the Live snapshot
      // of every fish. Still service the relay on queue-full callbacks.
      const relayStart=cpu.now();
      link?.publish(nowMs,active,lastReport?.atlasFps==null?undefined:Math.round(lastReport.atlasFps),lastReport,history);
      cpu.end('relay',relayStart);
      const spent=performance.now()-start;
      cpu.add('callbackWork',spent);
      const report=profile.finish({
        game:gameId,queue:limit,visibility:document.visibilityState,connection:link?.connection??'demo',
        width:canvas.width,height:canvas.height,
        msaa:canvas.dataset.pelagiaMsaa,caustics:canvas.dataset.pelagiaCausticMsaa,
        native:settings.pelagiaNative!==0,visitors:active.length,paused:settings.paused,
        fishCount:game.tide?game.tide.fish.length/8+game.tide.deep.length/6:undefined,
      },spent);
      if(report!==lastReport){
        lastReport=report;
        history=record?.(report);
      }
      requestAnimationFrame(frame);
    }
    // A late fence need not halve Pelagia's submission rate. Never
    // block the visitor loop or run more than one additional frame ahead.
    if(!queue.ready()){finish();return;}
    phase=cpu.now();
    profile.timer.frame();
    renderer.draw(game,active,settings,profile);
    markers(settings.markers?active:null);
    link?.rendered(gl);
    profile.timer.finish();
    queue.submit();
    cpu.end('renderSubmit',phase);
    canvas.dataset.players=String(active.length);
    canvas.dataset.waves=String(game.garden?game.forest.waves.length:game.bursts?.length??0);
    finish();
  }
  requestAnimationFrame(frame);
}
main().catch(err=>{
  console.error(err);
  const message=document.createElement('pre');message.textContent=err.message;
  canvas.replaceWith(message);
});
