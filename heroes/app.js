import {brushDiameter,brushPreview,defaultHardness,paintSegment} from '../dist/kiosk-brush.js';
import {heroes,createHero} from './model.js';
import {duration,prepare,viewport} from './scene.js';

const $=id=>document.getElementById(id),body=document.body;
const params=new URLSearchParams(location.search);
const display=params.get('role')==='projector',installed=params.has('kiosk');
const room=params.get('channel')||'local';
const bus=typeof BroadcastChannel==='function'?new BroadcastChannel('pelagia-heroes-v2:'+room):null;
const viewer=viewport($('swim')),editor=display?null:viewport($('paint'),true);
const types={ray:'Mobula birostris',turtle:'Chelonia mydas',shark:'Rhincodon typus'};
const palette={'Coral':'#ed584d','Orange':'#ff8c36','Sunshine':'#ffd54b','Lime':'#9cdc55',
  'Turquoise':'#19c398','Cyan':'#34c9eb','Blue':'#407dea','Purple':'#a279ed',
  'Pink':'#f076bf','White':'#f8f9ec','Ink':'#202436'};
const hardness=$('hardness');
let image,strength,projectorSeen=0,lastRevision=-1;
let hero,style,started,departure,waiting=0,lastTouch=Date.now(),activePointer;
let mode='brush',colour=palette.Coral,edits=[],redos=[],trace,previous,dirty=false,update=false;
const assets=new Map();
let alertTimer;
function notify(message){
  $('notice').textContent=message;$('notice').hidden=false;
  clearTimeout(alertTimer);alertTimer=setTimeout(()=>$('notice').hidden=true,3600);
}
async function asset(id){
  if(!assets.has(id)){
    const image=new Image();
    image.src=new URL('./'+id+'.webp',import.meta.url);
    const face=id==='turtle'?new Image():null;
    if(face)face.src=new URL('./cheek.webp',import.meta.url);
    assets.set(id,Promise.all([image.decode(),face?.decode()]).then(()=>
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
  bus.postMessage({type:'design',id:hero.id,style,started,departure,paint,revision:hero.revision});
  lastRevision=hero.revision;
}
function reset(){
  waiting++;hero=null;departure=0;started=0;activePointer=trace=previous=null;
  image=strength=null;edits=[];redos=[];dirty=false;
  $('cursor').hidden=true;
  show(display?'projector':'pick');viewer.draw(null);send();
}
function remember(){
  edits.push(image.data.slice());
  if(edits.length>10)edits.shift();
  redos=[];
  return edits.at(-1);
}
function showPaint(){
  hero.ink.putImageData(image,0,0);
  hero.revision++;
  changed();
}
function restore(from,to){
  if(!from.length)return;
  finish();to.push(image.data.slice());image.data.set(from.pop());showPaint();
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
  hero=obj;style=data.style;started=data.started;departure=data.departure;
  if(data.paint){obj.ink.putImageData(data.paint,0,0);obj.revision++;obj.sourceRevision=data.revision;}
};
function changed(){
  dirty=update=true;
  $('undo').disabled=!edits.length;
  $('redo').disabled=!redos.length;
  $('clear').disabled=!edits.length;
}
function tool(name){
  mode=name;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  hardness.disabled=mode==='fill';
  $('cursor').hidden=true;
  $('hint').textContent=mode==='fill'?'Tap your hero to colour the whole animal.':
    mode==='erase'?'Rub over the paint to uncover the original markings.':'Draw on your hero to add colour.';
}
function select(button){
  colour=button.style.getPropertyValue('--color');
  for(const other of $('colors').children)other.setAttribute('aria-pressed',String(other===button));
  if(mode==='erase')tool('brush');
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
  hero=obj;style={};edits=[];redos=[];started=Date.now();departure=0;
  image=hero.ink.createImageData(hero.width,hero.height);
  strength=new Uint8Array(hero.width*hero.height);
  hero.ink.clearRect(0,0,hero.width,hero.height);hero.revision++;
  lastRevision=-1;
  $('name').textContent=spec.name.toLowerCase();
  $('angle').textContent=spec.id==='shark'?'Side view · both sides':'Top view';
  $('sliders').replaceChildren();
  for(const {label,key,min,max} of spec.controls){
    const el=document.createElement('label');
    el.innerHTML='<span class="lab">'+label+' <output></output></span><input type="range" step="1" min="'+Math.round(min*100)+'" max="'+Math.round(max*100)+'" value="100" aria-label="'+label+'">';
    const input=el.querySelector('input');
    input.oninput=()=>{
      previous=null;style[key]=input.valueAsNumber/100;progress(input);
      el.querySelector('output').textContent=input.value+'%';
      input.setAttribute('aria-valuetext',input.value+'%');
      dirty=update=true;
    };
    $('sliders').append(el);input.oninput();
  }
  hardness.value=defaultHardness;hardness.oninput();
  tool('brush');select($('colors').firstElementChild);
  show('paint');changed();editor.draw(hero,style);send();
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
  $('reset').onclick=()=>{for(const el of $('sliders').querySelectorAll('input')){el.value=100;el.oninput();}};
  hardness.oninput=()=>{
    progress(hardness);
    $('hardness-value').textContent=hardness.value+'%';
    hardness.setAttribute('aria-valuetext',hardness.value+'%');
  };
  $('undo').onclick=()=>restore(edits,redos);
  $('redo').onclick=()=>restore(redos,edits);
  $('clear').onclick=()=>{finish();remember();image.data.fill(0);showPaint();};
  $('release').onclick=()=>{
    if(!hero||departure)return;
    finish();departure=Date.now()+120;show('release');send();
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
    width:d+'px',height:d+'px',background:brushPreview(mode==='erase'?'#ffffff':colour,hardness.valueAsNumber)});
}
function stroke(e){
  const rect=$('paint').getBoundingClientRect(),d=diameter();
  cursor(e,d);
  const b=[e.clientX-rect.left,e.clientY-rect.top];
  if(!editor.hit(b[0]/rect.width,b[1]/rect.height)){previous=null;return;}
  if(!trace){
    const rgb=[1,3,5].map(i=>parseInt(colour.slice(i,i+2),16));
    strength.fill(0);
    trace={mode,erase:mode==='erase',before:remember(),strength,rgb,hardness:hardness.valueAsNumber};
    if(mode==='fill'){
      const pixels=image.data;
      for(let i=0;i<pixels.length;i+=4){
        pixels[i]=rgb[0];pixels[i+1]=rgb[1];pixels[i+2]=rgb[2];pixels[i+3]=255;
      }
      showPaint();return;
    }
  }
  if(trace.mode==='fill')return;
  const surface=editor.surface();
  surface.diameter=d;
  if(paintSegment(surface,trace,image.data,previous||b,b))showPaint();
  previous=b;
}

let lastDraw=0,lastSent=0;
function run(ms){
  requestAnimationFrame(run);
  if(!hero)return;
  const now=Date.now(),elapsed=departure?Math.max(0,now-departure):0;
  if(elapsed>=duration||(!display&&now-lastTouch>180000))return reset();
  if(!display){
    if(dirty&&!departure){editor.draw(hero,style);dirty=false;}
    if(update&&ms-lastSent>=80){send();lastSent=ms;}
  }
  if(ms-lastDraw>(viewer.gpu?12:30)){
    viewer.draw(hero,style,(now-started)/1000,elapsed);lastDraw=ms;
  }
}
if(display){
  show('projector');bus?.postMessage({type:'hello'});
  setInterval(()=>bus?.postMessage({type:'present',started,revision:hero?.sourceRevision}),5000);
  if(!installed)document.addEventListener('dblclick',()=>document.documentElement.requestFullscreen?.());
}else{init();reset();bus?.postMessage({type:'editor'});}
requestAnimationFrame(run);
