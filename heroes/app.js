import {heroes,createHero} from './model.js';
import {duration,prepare,viewport} from './scene.js';

const $=id=>document.getElementById(id),body=document.body;
const params=new URLSearchParams(location.search);
const display=params.get('role')==='projector',installed=params.has('kiosk');
const room=params.get('channel')||'local';
const bus=typeof BroadcastChannel==='function'?new BroadcastChannel('pelagia-heroes-v1:'+room):null;
const viewer=viewport($('swim')),editor=display?null:viewport($('paint'),true);
const types={ray:'Mobula birostris',turtle:'Chelonia mydas',shark:'Rhincodon typus'};
const palette={'Coral':'#ff6659','Orange':'#ff9f37','Sunshine':'#ffe962','Lime':'#9ded48',
  'Turquoise':'#27ebcd','Blue':'#3a9dff','Purple':'#995fff','Pink':'#ff6ab4','White':'#fcffff','Ink':'#112037'};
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
  $('plankton').style.zIndex=presenting?5:0;
  if(!display)window.scrollTo(0,0);
}
function send(){
  if(display||!bus)return;
  bus.postMessage(hero?{type:'design',id:hero.id,style,started,departure,edits}:{type:'idle'});
  update=false;
}
function reset(){
  waiting++;hero=null;departure=0;started=0;activePointer=trace=previous=null;
  edits=[];redos=[];dirty=false;
  show(display?'projector':'pick');viewer.draw(null);send();
}
function renderInk(target,all){
  const {ink,width,height}=target;
  ink.clearRect(0,0,width,height);
  for(const op of all){
    ink.globalCompositeOperation=op.mode==='erase'?'destination-out':'source-over';
    ink.fillStyle=op.colour;
    if(op.mode==='fill')ink.fillRect(0,0,width,height);
    else{
      ink.beginPath();
      for(let j=0;j<op.points.length;j+=2){
        const x=op.points[j],y=op.points[j+1];
        ink.moveTo(x+op.r,y);ink.arc(x,y,op.r,0,Math.PI*2);
      }
      ink.fill();
    }
  }
  ink.globalCompositeOperation='source-over';
  target.revision++;
}
if(bus)bus.onmessage=async({data})=>{
  if(data?.type==='hello'&&!display){send();return;}
  if(!display)return;
  if(data?.type==='idle')return reset();
  if(data?.type!=='design'||!heroes.some(h=>h.id===data.id))return;
  const token=++waiting;
  const obj=await asset(data.id);
  if(token!==waiting)return;
  hero=obj;style=data.style;started=data.started;departure=data.departure;
  renderInk(hero,data.edits);
};
function changed(){
  dirty=update=true;
  $('undo').disabled=!edits.length;
  $('redo').disabled=!redos.length;
}
function tool(name){
  mode=name;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $('size').disabled=mode==='fill';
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
  renderInk(hero,edits);
  $('name').textContent=spec.name;
  $('angle').textContent=spec.id==='shark'?'Side view · both sides':'Top view';
  $('sliders').replaceChildren();
  for(const {label,key,min,max} of spec.controls){
    const el=document.createElement('label');
    el.innerHTML='<span class="lab">'+label+' <output></output></span><input type="range" step="1" min="'+Math.round(min*100)+'" max="'+Math.round(max*100)+'" value="100" aria-label="'+label+'">';
    const input=el.querySelector('input');
    input.oninput=()=>{
      style[key]=input.valueAsNumber/100;progress(input);
      el.querySelector('output').textContent=input.value+'%';
      input.setAttribute('aria-valuetext',input.value+'%');
      dirty=update=true;
    };
    $('sliders').append(el);input.oninput();
  }
  $('size').value=6;progress($('size'));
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
  $('size').oninput=()=>progress($('size'));
  $('undo').onclick=()=>{if(edits.length){redos.push(edits.pop());renderInk(hero,edits);changed();}};
  $('redo').onclick=()=>{if(redos.length){edits.push(redos.pop());renderInk(hero,edits);changed();}};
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
    if(activePointer!=null||e.button!==0||!hero)return;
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
  new ResizeObserver(()=>{dirty=true;}).observe(canvas);
}
function finish(){
  activePointer=previous=trace=null;$('cursor').hidden=true;
}
function diameter(){
  const c=$('paint');return Math.max(4,Math.min(c.clientWidth,c.clientHeight)*$('size').valueAsNumber/100);
}
function cursor(e,d){
  const c=$('cursor'),r=$('paint').getBoundingClientRect();
  c.hidden=mode==='fill';
  Object.assign(c.style,{left:e.clientX-r.left+'px',top:e.clientY-r.top+'px',width:d+'px',height:d+'px',background:mode==='erase'?'#ffffff55':colour+'aa'});
}
function stroke(e){
  const d=diameter(),rect=$('paint').getBoundingClientRect(),{ink,width,height}=hero;
  cursor(e,d);
  const x=e.clientX-rect.left,y=e.clientY-rect.top, [x0,y0]=previous||[x,y];
  previous=[x,y];
  if(mode==='fill'&&trace)return;
  // Interpolate in touch space before looking up each dab. Never connect
  // the UVs on opposite edges of a fin or across a gap in the silhouette.
  const count=Math.max(1,Math.ceil(Math.hypot(x-x0,y-y0)/Math.max(1,d*.16)));
  for(let i=1;i<=count;i++){
    const hit=editor.sample((x0+(x-x0)*i/count)/rect.width,(y0+(y-y0)*i/count)/rect.height);
    if(!hit)continue;
    if(!trace){
      trace={mode,colour,r:editor.brush(d)/2,points:[]};
      edits.push(trace);redos=[];
    }
    ink.globalCompositeOperation=trace.mode==='erase'?'destination-out':'source-over';
    ink.fillStyle=trace.colour;
    if(trace.mode==='fill'){ink.fillRect(0,0,width,height);break;}
    trace.points.push(...hit);
    ink.beginPath();ink.arc(...hit,trace.r,0,Math.PI*2);ink.fill();
  }
  if(trace){hero.revision++;changed();}
}

for(let i=0;i<55;i++){
  const dot=document.createElement('i'),r=1+Math.random()*3;
  dot.style.cssText='left:'+Math.random()*100+'%;animation-duration:'+(16+Math.random()*21)+'s;animation-delay:-'+Math.random()*36+'s;opacity:'+(.075+Math.random()*.32)+';width:'+r+'px;height:'+r+'px';
  $('plankton').append(dot);
}
let lastDraw=0,lastSent=0;
function run(ms){
  requestAnimationFrame(run);
  if(!hero)return;
  const now=Date.now(),elapsed=departure?Math.max(0,now-departure):0;
  if(elapsed>=duration||(!display&&now-lastTouch>180000))return reset();
  if(!display){
    if(dirty&&!departure){editor.draw(hero,style);dirty=false;}
    if(update&&ms-lastSent>=55){send();lastSent=ms;}
  }
  if(ms-lastDraw>(viewer.gpu?12:30)){
    viewer.draw(hero,style,(now-started)/1000,elapsed);lastDraw=ms;
  }
}
if(display){
  show('projector');bus?.postMessage({type:'hello'});
  if(!installed)document.addEventListener('dblclick',()=>document.documentElement.requestFullscreen?.());
}else{init();reset();}
requestAnimationFrame(run);
