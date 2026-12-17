import {pelagia,swimDemo} from './pelagia.js';
import {parseGallery,createGame,createPlayer,spawn,simulate,clamp} from './game.js';
import {createOrbit} from './render.js';
import {soundEngine} from './sound.js';
import {scaleLayout,validate} from './atlas.js';
import {tracker,listen} from './tracking.js';
import {connectProjection} from './projection-link.js';

const params=new URLSearchParams(location.search),canvas=document.querySelector('canvas');
const controlRanges={
  smooth:[0,1500],aimMinCm:[0,50],entryWaves:[0,1],forestJumps:[0,1],
  wScale:[1,6],jumpSpeed:[.1,3],beam:[.3,3],freeze:[1,20],blast:[.5,10],
  goo:[1,9],linger:[1,20],memory:[0,30],spores:[0,2],music:[0,100],sfx:[0,100],era:[1,6],pelagiaNative:[0,1],heartwoodNative:[0,1]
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
    let initialized=false;
    stream.addEventListener('output',event=>{
      const selection=JSON.parse(event.data);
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
    let pending=false,people=[],fence=null,revision=0;
    const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(paint);}};
    function paint(){
      pending=false;
      if(gl.isContextLost())return;
      if(fence){
        if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){schedule();return;}
        gl.deleteSync(fence);
      }
      output.draw(state,null,null,[],state.pattern?people:[]);
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
    }
    canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
    canvas.addEventListener('webglcontextrestored',()=>location.reload());
    if(selection.mode==='environment'){
      const {readProject}=await import('./scene.js');
      updateEnvironment=project=>{
        try{
          const saved=readProject(room,project);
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
    beam:1.25,freeze:10,blast:3.6,goo:4,linger:5,memory:13,spores:1,music:42,sfx:72,era:clamp(Math.round(+params.get('era')||1),1,6),pelagiaNative:Number(params.get('pelagiaNative')!=='0'),heartwoodNative:Number(params.get('heartwoodNative')==='1')};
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
  const gameIds=['forest','bugs','heartwood','pelagia'];
  const gameId=gameIds.includes(config.game)?config.game:gameIds.includes(params.get('game'))?params.get('game'):'forest';
  const audio=soundEngine(settings);
  const game=gameId==='pelagia'?pelagia(room,audio.cue):gameId==='heartwood'?(await import('./heartwood-room.js')).galleryTree(room,settings,audio.cue):createGame(room,settings,gameId,audio.cue);
  audio.setGame(game.garden||!!game.tree,!!game.tide);
  if(config.sound??params.get('audio')==='1'){
    const enable=()=>audio.enable(true).catch(console.error);
    enable();window.addEventListener('pointerdown',enable,{once:true});
  }
  // The gallery runs one game per page. Let GLSL discard the other game's
  // shading paths. Keep #version first and the simulator's runtime switch intact.
  const shader=fragment.replace('\n','\n#define GALLERY_GARDEN '+Boolean(game.garden)+'\n');
  const renderer=createOrbit(canvas,room,shader,layout);
  const gl=canvas.getContext('webgl2');
  if(gl.drawingBufferWidth!==layout.width||gl.drawingBufferHeight!==layout.height)throw Error('GPU reduced canvas size. Check maximum framebuffer dimensions.');
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();setTimeout(()=>location.reload(),3000);});
  const input=tracker(room,game,settings);
  const demo=Array.from({length:demoCount},(_,i)=>createPlayer(spawn(room,i),i));
  if(!demoCount)listen(input,clamp(Math.floor(+params.get('port')||9980),1,65535));
  const link=demoCount?null:connectProjection(room,game,settings,input,audio,command=>{
    if(command.resetSettings){
      for(const key of Object.keys(settings.operatorOverrides))delete settings[key];
      Object.assign(settings,baseSettings,{operatorOverrides:{}});
    }
    applySettings(settings.operatorOverrides,command.settings);
    Object.assign(settings,settings.operatorOverrides);
    const nextGame=gameIds.includes(command.game)?command.game:gameId;
    if(typeof command.paused==='boolean')config.paused=command.paused;
    if(typeof command.sound==='boolean'){
      config.sound=command.sound;
      audio.enable(command.sound).catch(console.error);
    }
    config={...config,game:nextGame,overrides:settings.operatorOverrides};
    sessionStorage.setItem(sessionKey,JSON.stringify(config));
    audio.volumes();audio.pause(!!config.paused);
    settings.paused=!!config.paused;link.setPaused(settings.paused);
    if(command.restart||nextGame!==gameId||Number.isFinite(command.settings?.era)){
      link.close();location.reload();
    }
  });
  audio.pause(!!config.paused);
  settings.paused=!!config.paused;
  link?.setPaused(settings.paused);
  let previous=0,fence=null,renderFps,sampleStart=0,completedFrames=0;
  function frame(now){
    const dt=previous?clamp((now-previous)*.001,0,.08):0;
    previous=now;
    demo.forEach((p,i)=>{
      if(game.tide&&i<2)swimDemo(p,i,room,game.time,dt,now);
      else simulate(p,dt,room,1.25,settings.smooth/1000,now);
    });
    const nowMs=performance.now();
    const active=link?link.players(nowMs):demo;
    if(!config.paused)game.tick(dt,active);
    link?.publish(nowMs,active,renderFps);
    if(game.tide)audio.followWater(game.tide);
    if(game.garden)audio.follow(game.forest.trees);
    // Poll without blocking. Keep tracking and simulation live, but never
    // queue another atlas behind one the GPU is still drawing.
    if(fence){
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
        requestAnimationFrame(frame);
        return;
      }
      gl.deleteSync(fence);
      if(game.tree||game.tide){
        sampleStart||=now;
        completedFrames++;
        if(now-sampleStart>=1000){
          renderFps=Math.round(completedFrames*1000/(now-sampleStart));
          completedFrames=0;sampleStart=now;
        }
      }
    }
    renderer.draw(game,active,settings);
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
    canvas.dataset.players=String(active.length);
    canvas.dataset.waves=String(game.garden?game.forest.waves.length:game.bursts?.length??0);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
main().catch(err=>{
  console.error(err);
  const message=document.createElement('pre');message.textContent=err.message;
  canvas.replaceWith(message);
});
