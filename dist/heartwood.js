import {createView,shot} from './heartwood-view.js';
import {far,near,pose,flight} from './heartwood-motion.js';

document.title='Heartwood · CTG Games Lab';
document.querySelector('link[rel=stylesheet]').href='./heartwood.css';
document.body.innerHTML=`
<canvas aria-label="Heartwood. Walk with W and S or the up and down arrows."></canvas>
<header>
  <a href="./?editor" aria-label="Back to environment editor">‹ <span>Editor</span></a>
  <h1>Heartwood</h1>
  <a href="./#game=heartwood&mode=drag&count=3">Gallery</a>
  <div><button id="sound" aria-pressed="false">Sound off</button><button id="reset">Reset</button></div>
</header>
<footer>
  <button id="action">Walk to the tree</button>
  <p id="hint"></p>
</footer>
<div id="status" role="status">Growing the canopy…</div>`;
const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas');
const hint=$('hint'),action=$('action');
const keys=new Set();
let angle=0,seedAngle=0,look=0,distance=far,goal=far,velocity=0,turn=0,auto=false;
let elapsed=0,flightTime=null,drag=null,lastFrame=0;
let soundOn=false,context,master;
function note(hz,delay,level,duration){
  if(!soundOn)return;
  const start=context.currentTime+delay;
  for(const [ratio,gain] of [[1,1],[2.001,.25],[3.005,.09]]){
    const tone=context.createOscillator(),env=context.createGain();
    tone.frequency.value=hz*ratio;
    env.gain.setValueAtTime(.00001,start);
    env.gain.exponentialRampToValueAtTime(level*gain,start+.052);
    env.gain.exponentialRampToValueAtTime(.00001,start+duration);
    tone.connect(env).connect(master);
    tone.start(start);tone.stop(start+duration+.01);
  }
}
function chord(pitches,interval){
  pitches.forEach((hz,i)=>note(hz,i*interval,.135,4.3));
}
$('sound').onclick=()=>{
  if(!context){
    context=new AudioContext();
    master=context.createGain();master.connect(context.destination);
  }
  context.resume();
  soundOn=!soundOn;
  master.gain.setTargetAtTime(soundOn ? .57 : 0,context.currentTime,.04);
  $('sound').textContent=soundOn?'Sound on':'Sound off';
  $('sound').setAttribute('aria-pressed',soundOn);
  if(soundOn)chord([98,196,293.66,440],.25);
};
function reset(){
  distance=goal=far;
  angle=seedAngle=look=velocity=turn=0;
  flightTime=null;auto=false;keys.clear();
  if(master){
    master.disconnect();
    master=context.createGain();master.gain.value=soundOn ? .57 : 0;master.connect(context.destination);
  }
}
$('reset').onclick=reset;
const close=()=>distance<=near+.08;
function interact(){
  if(flightTime!==null)return;
  if(close()){
    auto=false;flightTime=0;look=0;
    chord([130.81,196,261.63,329.63,392,493.88,587.33,783.99,987.77,1174.66],.24);
    chord([65.41,98,130.81,164.81],.6);
    note(1567.98,2.45,.07,4);
  }else{
    auto=!auto;
    goal=auto?near:distance;
  }
}
action.onclick=interact;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(a,b,dt)=>a+(b-a)*(1-Math.exp(-dt*9));
const pressed=(...values)=>Number(values.some(v=>keys.has(v)));
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Space'&&e.target.matches('button,a'))return;
  if(e.code==='Space'&&!e.repeat)interact();
  if(e.code==='KeyR')reset();
  if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();
  keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();drag=null});
canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,look,distance,moved:false};
};
canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<5)return;
  drag.moved=true;
  angle=drag.angle-dx*5/innerWidth;
  if(flightTime!==null)return;
  if(render)look=clamp(drag.look+dy*distance*.98/innerHeight,-1.35,4.4);
  else{auto=false;goal=clamp(drag.distance+dy*16/innerHeight,near,far)}
};
canvas.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  if(!drag.moved)interact();
  drag=null;
};
canvas.onlostpointercapture=()=>{drag=null};
canvas.onwheel=e=>{
  e.preventDefault();
  if(flightTime===null){
    auto=false;goal=clamp(goal+e.deltaY*(e.deltaMode ? .28 : .009),near,far);
  }
};
let render;
const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false});
if(gl){
  try{render=createView(gl)}catch(error){console.error(error)}
  canvas.onwebglcontextlost=e=>{
    e.preventDefault();render=null;
    startPreview();
  };
  canvas.onwebglcontextrestored=()=>location.reload();
}
const frames=[];
let current=-1;
function startPreview(){
  canvas.style.opacity='0';
  if(frames.length)return;
  // Fixed-camera samples of the same mesh for machines without GPU rendering.
  for(let i=0;i<57;i++){
    const image=new Image();
    image.alt='';
    image.onerror=()=>{
      if(!i&&current<0)$('status').textContent='Preview could not load. Reload to retry.';
    };
    frames.push(image);
    image.src='./maps/heartwood'+i+'.webp';
  }
}
if(!render)startPreview();
function preview(){
  const index=flightTime===null?Math.round((far-distance)/(far-near)*24):24+Math.round(flightTime*32/7.5);
  const next=frames[index];
  if(current===index||!next.naturalWidth)return;
  if(current>=0)frames[current].remove();
  document.body.prepend(next);
  current=index;
}
function step(dt){
  elapsed+=dt;
  const strafe=pressed('ArrowRight','KeyD')-pressed('ArrowLeft','KeyA');
  turn=damp(turn,strafe*3/Math.max(3.2,distance),dt);
  angle+=turn*dt;
  // Let the visitor see past the seed before it settles toward them.
  const lag=angle-seedAngle;
  const arc=Math.atan2(Math.sin(lag),Math.cos(lag));
  seedAngle=angle-clamp(arc*Math.exp(-dt*3.2),-.9,.9);
  if(flightTime!==null){
    flightTime+=dt;
    if(flightTime<7.5){
      const view=flight(flightTime);
      distance=view.distance;
      return view;
    }
    flightTime=null;distance=goal=far;velocity=0;
  }
  const walk=pressed('ArrowDown','KeyS')-pressed('ArrowUp','KeyW');
  if(walk){auto=false;goal=clamp(distance+walk,near,far)}
  const before=distance;
  const delta=goal-distance;
  velocity=damp(velocity,clamp(5*delta,-2.25,2.25),dt);
  distance=clamp(distance+velocity*dt,near,far);
  if(walk)goal=distance;
  if(Math.abs(delta)<.004&&Math.abs(velocity)<.08){distance=goal;velocity=0}
  if(close())auto=false;
  if(before>6.5&&distance<=6.5)chord([98,146.83,196],.27);
  if(before>4.6&&distance<=4.6)chord([220,329.63,493.88],.18);
  if(before>2.8&&distance<=2.8)chord([293.66,440,587.33,880],.13);
  if(walk||auto)look=damp(look,0,dt*.35);
  return pose(distance);
}
let lastHint='';
document.addEventListener('visibilitychange',()=>{lastFrame=0});
function draw(now){
  let dt=lastFrame ? Math.min(1,(now-lastFrame)/1000) : 0;
  lastFrame=now;
  // Integrate in small steps even if the browser skips a frame.
  while(dt>1/60){step(1/60);dt-=1/60}
  const state=step(dt);
  if(render){
    const scale=Math.min(devicePixelRatio,Math.sqrt(3200000/(innerWidth*innerHeight)));
    const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    render(shot(distance,angle,look,w/h,elapsed,state.charge,state.seed,state.wave,seedAngle),w,h);
  }else preview();
  $('status').hidden=!!render||current>=0;
  const label=close()?'Release the seed':auto?'Stop walking':'Walk to the tree';
  if(label!==action.textContent)action.textContent=label;
  const nextHint=render?'W S  Walk   ·   A D  Circle   ·   Drag to look   ·   Scroll to move':
    'Fixed view preview   ·   W S to walk   ·   Enable WebGL 2 to circle the tree';
  if(lastHint!==nextHint){hint.textContent=lastHint=nextHint}
  document.querySelector('footer').hidden=flightTime!==null;
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
