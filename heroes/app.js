import {loadSheet,loadTextures,texturePixels,fillPaint} from './textures.js';
import {heroVersion} from '../dist/hero-design.js';
import {brushDiameter,brushPreview,defaultHardness,paintSegment} from '../dist/kiosk-brush.js';
import {heroes,createHero} from './model.js';
import {duration,prepare,viewport,front,rotateView,blendView} from './scene.js';

const $=id=>document.getElementById(id),body=document.body;
const params=new URLSearchParams(location.search);
const display=params.get('role')==='projector',installed=params.has('kiosk');
const room=params.get('channel')||'local';
const bus=typeof BroadcastChannel==='function'?new BroadcastChannel('pelagia-'+heroVersion+':'+room):null;
const viewer=viewport($('swim')),editor=display?null:viewport($('paint'),true);
const types={ray:'Mobula birostris',turtle:'Chelonia mydas',shark:'Rhincodon typus'};
const palette={'Coral':'#ed584d','Orange':'#ff8c36','Sunshine':'#ffd54b','Lime':'#9cdc55',
  'Turquoise':'#19c398','Cyan':'#34c9eb','Blue':'#407dea','Purple':'#a279ed',
  'Pink':'#f076bf','White':'#f8f9ec','Ink':'#202436'};
const preview=!installed&&!display&&typeof BroadcastChannel==='function'
  ?new BroadcastChannel('pelagia-hero-preview:'+heroVersion+':'+room):null;
let texture=null,view=front,projectionView=front,drag=null,submitting=false;
let image,strength,projectorSeen=0,lastRevision=-1;
let hero,style,started,departure,waiting=0,lastTouch=Date.now(),activePointer;
let mode='brush',colour=palette.Coral,trace,previous,dirty=false,update=false;
const assets=new Map();
let alertTimer;
function notify(message){
  $('notice').textContent=message;$('notice').hidden=false;
  clearTimeout(alertTimer);alertTimer=setTimeout(()=>$('notice').hidden=true,3600);
}
async function asset(id){
  if(!assets.has(id)){
    assets.set(id,Promise.all([loadSheet(id),id==='turtle'?loadSheet('cheek'):null]).then(([image,face])=>
      prepare(id,createHero(id,!viewer.gpu),image,face)));
  }
  return assets.get(id);
}

function show(screen){
  body.dataset.screen=screen;
  $('choose').hidden=screen!=='pick';
  $('studio').hidden=screen!=='paint';
  const presenting=['release','projector'].includes(screen);
  $('theatre').hidden=!presenting;
  (presenting?$('theatre'):$('tank')).append($('stage'));
  if(!display)window.scrollTo(0,0);
}
// Both displays use exactly the same painted pixels, including soft edges.
// Send the texture only when it changed or a projector is joining.
function send(force=false){
  update=false;
  if(display||!bus||Date.now()-projectorSeen>15000)return;
  if(!hero){bus.postMessage({type:'idle'});lastRevision=-1;return;}
  const paint=force||lastRevision!==hero.revision?image:null;
  bus.postMessage({type:'design',id:hero.id,style,started,departure,view,paint,revision:hero.revision});
  lastRevision=hero.revision;
}
function reset(){
  waiting++;hero=null;departure=0;started=0;activePointer=trace=previous=null;
  image=strength=drag=null;view=projectionView=front;dirty=false;
  $('cursor').hidden=true;
  show(display?'projector':'pick');viewer.draw(null);send();
}
function showPaint(){
  hero.ink.putImageData(image,0,0);
  hero.revision++;
  changed();
}
if(bus)bus.onmessage=async({data})=>{
  if(!display){
    if(data?.type==='hello'||data?.type==='present'){
      projectorSeen=Date.now();
      if(data.type==='hello'||data.started!==started||data.revision!==hero?.revision)send(true);
    }
    return;
  }
  if(data?.type==='editor'){bus.postMessage({type:'hello'});return;}
  if(data?.type==='idle')return reset();
  if(data?.type!=='design'||!heroes.some(h=>h.id===data.id))return;
  // A newly opened projector can miss the first texture while loading.
  // Request a full snapshot before showing a model with stale ink.
  if(!data.paint&&(hero?.id!==data.id||hero.sourceRevision!==data.revision)){bus.postMessage({type:'hello'});return;}
  const token=++waiting;
  const obj=await asset(data.id);
  if(token!==waiting)return;
  view=data.view??front;
  if(!hero||data.started!==started||data.departure)projectionView=view;
  hero=obj;style=data.style;started=data.started;departure=data.departure;
  if(data.paint){obj.ink.putImageData(data.paint,0,0);obj.revision++;obj.sourceRevision=data.revision;}
};
function changed(){
  dirty=update=true;
}
function tool(name){
  mode=name;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $('cursor').hidden=true;
  $('hint').textContent=mode==='fill'?'Tap your hero to fill the whole animal.':
    mode==='erase'?'Rub over the paint to uncover the original markings.':'Choose a colour or texture, then paint.';
}
function select(button,material=null){
  texture=material;
  if(!texture)colour=button.style.getPropertyValue('--color');
  for(const other of document.querySelectorAll('#colors button,#textures button'))
    other.setAttribute('aria-pressed',String(other===button));
  if(mode==='erase')tool('brush');
}
async function preparePalette(){
  for(const material of await loadTextures()){
    const b=document.createElement('button');
    b.title=material.title;b.setAttribute('aria-label',material.title);
    b.setAttribute('aria-pressed','false');
    b.append(material.sample,material.label);
    b.onclick=()=>select(b,material);
    $('textures').append(b);
  }
}
function progress(input){
  input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
}
async function choose(spec){
  const token=++waiting;
  let obj;
  try{obj=await asset(spec.id);}
  catch{assets.delete(spec.id);notify('The animal could not load. Please try again.');return;}
  if(token!==waiting)return;
  hero=obj;style={};view=front;started=Date.now();departure=0;
  image=hero.ink.createImageData(hero.width,hero.height);
  strength=new Uint8Array(hero.width*hero.height);
  hero.ink.clearRect(0,0,hero.width,hero.height);hero.revision++;
  lastRevision=-1;
  $('name').textContent=spec.name.toLowerCase();
  $('angle').textContent=spec.id==='shark'?'UV map · body & fins':spec.id==='turtle'?'UV map · body & belly':'Top view';
  $('belly-label').hidden=spec.id!=='turtle';
  $('fin-labels').hidden=spec.id!=='shark';
  $('sliders').replaceChildren();
  for(const {label,key,min,max,metres} of spec.controls){
    const el=document.createElement('label');
    const unit=ratio=>(ratio*metres).toFixed(6);
    el.innerHTML='<span class="lab">'+label+' <output></output></span><input type="range" step="'+unit(.01)+'" min="'+unit(min)+'" max="'+unit(max)+'" value="'+unit(1)+'" aria-label="'+label+'">';
    const input=el.querySelector('input');
    input.oninput=()=>{
      previous=null;style[key]=Math.round(100*input.valueAsNumber/metres)/100;progress(input);
      el.querySelector('output').textContent=(style[key]*metres).toFixed(2)+' m';
      input.setAttribute('aria-valuetext',el.querySelector('output').textContent);
      dirty=update=true;
    };
    $('sliders').append(el);input.oninput();
  }
  tool('brush');select($('colors').firstElementChild);
  show('paint');changed();editor.draw(hero,style);send();
}
function enableRotation(canvas){
  canvas.tabIndex=0;
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(drag||!hero||departure||submitting||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  canvas.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    const radians=Math.PI*1.6/Math.min(canvas.clientWidth,canvas.clientHeight);
    view=rotateView(view,(e.clientX-drag.x)*radians,(e.clientY-drag.y)*radians);
    drag.x=e.clientX;drag.y=e.clientY;update=true;
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
    if(e.pointerId===drag?.id)drag=null;
  };
  canvas.onkeydown=e=>{
    if(!hero||departure||submitting)return;
    const step=Math.PI/12;
    const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(!delta&&e.key!=='Home')return;
    e.preventDefault();
    view=delta?rotateView(view,...delta):front;update=true;
  };
}
function init(){
  for(const spec of heroes){
    const b=document.createElement('button');b.className='card '+spec.id;
    b.innerHTML='<img alt="" draggable="false" src="./'+spec.id+'-card.webp"><strong>'+spec.name+'</strong><em>'+types[spec.id]+'</em><span class="go"><svg><use href="#arrow"/></svg></span>';
    b.onclick=()=>choose(spec);$('cards').append(b);
  }
  for(const [name,value] of Object.entries(palette)){
    const b=document.createElement('button');b.className='swatch';b.style.setProperty('--color',value);
    b.title=name;b.setAttribute('aria-label',name);b.onclick=()=>select(b);$('colors').append(b);
  }
  for(const b of $('modes').children)b.onclick=()=>tool(b.dataset.mode);
  $('back').onclick=reset;
  enableRotation($('swim'));
  $('reset').onclick=()=>{
    view=front;drag=null;
    for(const el of $('sliders').querySelectorAll('input')){el.value=el.defaultValue;el.oninput();}
  };
  preparePalette().catch(()=>notify('Textures could not load. You can still paint with colours.'));
  $('release').onclick=async()=>{
    if(!hero||departure||submitting)return;
    finish();drag=null;submitting=true;$('studio').inert=true;
    const button=$('release'),label=button.firstChild;
    label.textContent='Checking Room 3…';
    const design={style:{species:hero.id,...style},pixels:image.data};
    try{
      if(installed&&params.has('paired')){
        if(!window.heroStation?.paired)throw Error('Room 3 is unavailable');
        if(Date.now()-projectorSeen>10000)throw Error('Waiting for projector');
        const result=await window.heroStation.release(design);
        if(!result.start)throw Error(result.error);
        departure=result.start;
      }else{
        departure=Date.now()+120;
        preview?.postMessage({...design,id:crypto.randomUUID().replaceAll('-',''),start:departure});
      }
      show('release');send(true);
    }catch(error){
      departure=0;notify((error.message||'Room 3 is unavailable')+'. Your design is saved here. Try again.');
    }finally{
      submitting=false;$('studio').inert=false;label.textContent='Release hero';lastTouch=Date.now();
    }
  };
  if(!installed){
    document.querySelector('.utilities').hidden=false;
    $('full').hidden=!document.fullscreenEnabled;
    $('full').onclick=async()=>{
      try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
      catch{notify('Fullscreen is unavailable on this device.');}
    };
    $('open').onclick=()=>{
      if(!bus)return notify('Separate screens require a browser with BroadcastChannel.');
      const url=new URL(location.href);
      url.searchParams.set('role','projector');
      const popup=window.open(url.href,'pelagia-projector','popup,width=1280,height=720');
      if(!popup)notify('Allow pop-ups to open the second screen.');
      else popup.focus();
    };
  }
  for(const event of ['pointerdown','pointermove','input','keydown'])document.addEventListener(event,()=>{lastTouch=Date.now();});
  const canvas=$('paint');
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(activePointer!=null||e.button!==0||!hero||departure)return;
    if(dirty)editor.draw(hero,style);
    activePointer=e.pointerId;canvas.setPointerCapture(e.pointerId);
    previous=null;trace=null;stroke(e);
  };
  canvas.onpointermove=e=>{
    if(!hero||departure)return;
    if(activePointer===e.pointerId)stroke(e);
    else if(activePointer==null&&e.pointerType==='mouse')cursor(e,diameter());
  };
  canvas.onpointerleave=()=>{$('cursor').hidden=true;};
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
    if(e.pointerId===activePointer)finish();
  };
  new ResizeObserver(()=>{previous=null;dirty=true;}).observe(canvas);
}
function finish(){
  activePointer=previous=trace=null;$('cursor').hidden=true;
}
function diameter(){return brushDiameter(editor.side());}
function cursor(e,d){
  const c=$('cursor'),r=$('paint').getBoundingClientRect();
  c.hidden=mode==='fill';
  Object.assign(c.style,{left:e.clientX-r.left+'px',top:e.clientY-r.top+'px',
    width:d+'px',height:d+'px',background:texture&&mode!=='erase'?'transparent':brushPreview(mode==='erase'?'#ffffff':colour,defaultHardness)});
}
function stroke(e){
  const rect=$('paint').getBoundingClientRect(),d=diameter();
  cursor(e,d);
  const b=[e.clientX-rect.left,e.clientY-rect.top];
  // Only the bucket requires a hit at the pointer. The brush and eraser
  // intersect the full swept circle with the paintable mesh below.
  if(mode==='fill'&&!editor.hit(b[0]/rect.width,b[1]/rect.height))return;
  if(!trace){
    const rgb=[1,3,5].map(i=>parseInt(colour.slice(i,i+2),16));
    const erase=mode==='erase'||texture?.native===hero.id;
    const pattern=erase?null:texturePixels(texture,hero);
    if(mode==='fill'){
      trace={mode};
      fillPaint(image.data,hero.locked,rgb,pattern,erase);
      showPaint();return;
    }
    strength.fill(0);
    trace={mode,texture:pattern,erase,before:image.data.slice(),strength,rgb,hardness:defaultHardness};
  }
  if(trace.mode==='fill')return;
  const surface=editor.surface();
  surface.diameter=d;
  if(hero.locked&&!surface.visible)surface.visible=hero.locked.map(x=>1-x);
  const a=previous||b;
  const activeTexels=surface.between?.(Math.min(a[1],b[1])-d/2,Math.max(a[1],b[1])+d/2)??surface.activeTexels;
  if(paintSegment({...surface,activeTexels},trace,image.data,a,b))showPaint();
  previous=b;
}

let lastDraw=0,lastSent=0;
function run(ms){
  requestAnimationFrame(run);
  if(!hero)return;
  const now=Date.now(),elapsed=departure?Math.max(0,now-departure):0;
  if(elapsed>=duration||(!display&&!submitting&&now-lastTouch>180000))return reset();
  if(!display){
    if(dirty&&!departure){editor.draw(hero,style);dirty=false;}
    if(update&&ms-lastSent>=80){send();lastSent=ms;}
  }
  if(ms-lastDraw>(viewer.gpu?12:30)){
    if(display)projectionView=blendView(projectionView,view,1-Math.exp(-(ms-lastDraw)/50));
    viewer.draw(hero,style,(now-started)/1000,elapsed,display?projectionView:view);lastDraw=ms;
  }
}
if(display){
  show('projector');bus?.postMessage({type:'hello'});
  setInterval(()=>bus?.postMessage({type:'present',started,revision:hero?.sourceRevision}),5000);
  if(!installed)document.addEventListener('dblclick',()=>document.documentElement.requestFullscreen?.());
}else{init();reset();bus?.postMessage({type:'editor'});}
requestAnimationFrame(run);
