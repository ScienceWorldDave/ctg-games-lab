import {inside} from './game.js';

// The normalized source may be reversed or cropped. Fine trims happen in
// metres, after that conversion, for both raw UV and metric-only bridges.
export const neutral={offsetX:0,offsetZ:0,scaleX:100,scaleZ:100,turnDeg:0};
export function floorRange(room){
  const xs=room.floor.map(p=>p[0]),zs=room.floor.map(p=>p[1]);
  return {x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
}
export function registration(room,values){
  const {x0,x1,z0,z1,offsetX,offsetZ,scaleX,scaleZ,turnDeg}={...neutral,...values};
  const [cx,cz]=room.center,angle=turnDeg*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const metric=([x,z])=>{
    if(!turnDeg&&scaleX===100&&scaleZ===100)return [x+offsetX/100,z+offsetZ/100];
    const a=(x-cx)*scaleX/100,b=(z-cz)*scaleZ/100;
    return [cx+a*c-b*s+offsetX/100,cz+a*s+b*c+offsetZ/100];
  };
  return {metric,uv:(u,v)=>metric([x0+u*(x1-x0),z0+v*(z1-z0)])};
}

export const tag=p=>p.id===2000000?'M':String(p.id+1);
export const ink='#ffef71',dark='#09171d';
// Draw directly in CTG metres. The projection scales each atlas axis once.
// Never use screen-space radii or draw on a wall near a seam.
export function paintFloorMarks(ctx,people,room){
  ctx.lineCap='round';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold 165px sans-serif';
  for(const p of people){
    const [x,z]=p.sensor??p.point;
    ctx.beginPath();ctx.arc(x,z,.24,0,2*Math.PI);
    ctx.moveTo(x-.12,z);ctx.lineTo(x+.12,z);
    ctx.moveTo(x,z-.12);ctx.lineTo(x,z+.12);
    ctx.lineWidth=.061;ctx.strokeStyle=dark;ctx.stroke();
    ctx.lineWidth=.026;ctx.strokeStyle=ink;ctx.stroke();
    const a=x+(x<room.center[0]?.23:-.23),b=z+(z<room.center[1]?.25:-.25);
    ctx.fillStyle=dark;ctx.beginPath();ctx.arc(a,b,.14,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(a,b);ctx.scale(.001,.001);
    ctx.fillStyle=ink;ctx.fillText(tag(p),0,8,235);ctx.restore();
  }
}

const trims=[
  ['offsetX','Shift X',-150,150,1,' cm'],['offsetZ','Shift Z',-150,150,1,' cm'],
  ['scaleX','Width X',75,125,.1,'%'],['scaleZ','Depth Z',75,125,.1,'%'],
  ['turnDeg','Rotation',-15,15,.1,'°']
];
const ends=[['x0','X at U = 0'],['x1','X at U = 1'],['z0','Z at V = 0'],['z1','Z at V = 1']].map(a=>[...a,-2,13,.01,' m']);

// Network transport is injected only on the local operator page. A simulator
// preview has its own unsaved values, even when opened on the gallery PC.
export function alignmentPanel(room,preview){
  const panel=document.getElementById('registration');
  panel.innerHTML=`<summary>Tracking debug <span></span></summary>
    <div class="adjust">
      <label class="show-marks"><input type="checkbox"> Show floor markers</label>
      <p class="scope"></p>
      <pre hidden></pre>
      <p class="outside" hidden>OUT means the measured position falls beyond the tracked floor.</p>
      <fieldset disabled>
        <div class="fine"></div>
        <p>+X runs right along wall 2. +Z runs toward the exit. Positive rotation is clockwise on the plan.</p>
        <div class="undo"><button type="button">Reset trims</button><output role="status"></output></div>
        <details><summary>Input ranges · UV</summary>
          <div class="ends"></div>
          <p>Set the two ends of each axis in metres. Reverse the endpoints to flip an axis.</p>
          <button type="button">Reset ranges to floor</button>
        </details>
      </fieldset>
    </div>`;
  const el=s=>panel.querySelector(s),toggle=el('input'),badge=el('summary span'),readout=el('pre'),status=el('output');
  const warning=el('.outside');
  const links=document.getElementById('map-links');
  if(links)panel.append(links.content.cloneNode(true));
  const defaults=floorRange(room),demo={...defaults,...neutral},inputs={},local={};
  let live,showDemo=preview,link,ready=false,revision=0,dirty=false,timer,saving=false,last=-Infinity,convert;
  const enabled=()=>!panel.hidden&&toggle.checked;
  function badgeText(){
    badge.textContent=live?(toggle.checked?'Projecting':'Live'):(toggle.checked?'Preview on':'Preview');
    panel.classList.toggle('marked',toggle.checked);
    readout.hidden=!toggle.checked;
    if(!toggle.checked)warning.hidden=true;
  }
  function display(data){
    for(const key in inputs)inputs[key](data[key]);
    const {uv}=registration(room,data);
    convert=([x,z])=>uv((x-defaults.x0)/(defaults.x1-defaults.x0),(z-defaults.z0)/(defaults.z1-defaults.z0));
  }
  async function save(){
    timer=null;
    if(saving)return;
    saving=true;
    const at=revision,ok=await link.save({...local});
    saving=false;
    if(at!==revision){if(!timer)save();return;}
    dirty=!ok;
    if(live)status.textContent=ok?'Saved locally':'Save failed · check ranges';
  }
  function change(patch){
    const values=Object.assign(live?local:demo,patch);
    display(values);
    if(!live)return;
    revision++;dirty=true;status.textContent='Saving…';
    if(!timer)timer=setTimeout(save,80);
  }
  for(const [key,title,min,max,step,unit] of [...trims,...ends]){
    const label=document.createElement('label'),slider=document.createElement('input'),out=document.createElement('span');
    slider.type='range';slider.step=step;slider.setAttribute('aria-label',title);
    slider.oninput=()=>change({[key]:slider.valueAsNumber});
    inputs[key]=value=>{
      slider.min=Math.min(min,value);slider.max=Math.max(max,value);
      slider.value=value;
      out.textContent=(value>0&&min<0&&unit!==' m'?'+':'')+value.toFixed(step===1?0:step===.1?1:2)+unit;
    };
    label.append(title,out,slider);
    el(Object.hasOwn(neutral,key)?'.fine':'.ends').append(label);
  }
  el('.undo button').onclick=()=>change(neutral);
  el('details button').onclick=()=>change(defaults);
  toggle.onchange=()=>{
    if(live)link.markers(toggle.checked);else showDemo=toggle.checked;
    badgeText();
  };
  function sync(config,at){
    if(dirty||at!==revision||panel.querySelector('input[type=range]:focus'))return;
    for(const key in inputs)local[key]=config[key];
    ready=true;
    if(live){display(local);el('fieldset').disabled=false;}
  }
  function mode(isLive,available){
    panel.hidden=!available&&!isLive;
    if(live===isLive)return;
    live=isLive;
    toggle.disabled=live;toggle.checked=!live&&showDemo;
    status.textContent=live?(dirty?'Check saved ranges':''):'This tab only';
    el('.scope').textContent=live?'Matches the gallery floor. Trims affect both games, even with markers off. M is the uncorrected test mouse.':
      'Preview only. Rings show the adjusted positions. Dots show the original players. Gallery settings stay unchanged.';
    el('fieldset').disabled=live&&!ready;
    if(!live||ready)display(live?local:demo);
    else display(demo);
    if(toggle.checked)panel.open=true;
    badgeText();
  }
  function markers(on){
    if(!live)return;
    toggle.disabled=on==null;
    if(toggle.checked!==!!on){toggle.checked=!!on;badgeText();}
  }
  function points(players,now,outside=[]){
    if(!enabled())return null;
    const items=players.map(p=>{
      const point=live?p.sensor??p.point:convert(p.point);
      return {id:p.id,point,masked:!live&&!inside(point,room,0)};
    });
    if(now-last>=100){
      last=now;
      const rows=[...items,...outside.map(point=>({point,masked:true}))];
      const message=rows.map(p=>(p.masked?'OUT':tag(p)).padStart(3)+'    X '+p.point[0].toFixed(2).padStart(5)+'    Z '+p.point[1].toFixed(2).padStart(5)+' m').join('\n');
      warning.hidden=!rows.some(p=>p.masked);
      readout.textContent=message||(live?'Waiting for a track':'Place a visitor on the floor');
    }
    return items;
  }
  return {mode,points,markers,sync,connect:io=>link=io,get revision(){return revision;},get on(){return enabled();}};
}

// Keep the operator's overview and the three-dimensional preview legible
// even when a 48 cm target covers only a few screen pixels.
export function planMarks(ctx,items,map,players){
  ctx.save();
  ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  items.forEach((p,i)=>{
    if(p.masked)return;
    const [x,y]=map(p.point),[a,b]=map(players[i].point);
    ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);ctx.strokeStyle=ink;ctx.lineWidth=1.4;ctx.stroke();
    ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fillStyle=dark;ctx.fill();
    ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=ink;ctx.fillText(tag(p),x,y,17);
  });
  ctx.restore();
}

export function orbitMarks(viewport){
  let layer;
  return (items,vp)=>{
    if(!items?.length||!vp){layer?.remove();layer=null;return;}
    if(!layer){
      layer=document.createElement('canvas');
      layer.style.cssText='position:absolute;inset:0;pointer-events:none';
      layer.setAttribute('aria-hidden','true');
      viewport.after(layer);
    }
    const w=viewport.width,h=viewport.height;
    if(w!==layer.width||h!==layer.height){layer.width=w;layer.height=h;}
    const ctx=layer.getContext('2d'),ratio=w/Math.max(1,viewport.clientWidth);
    ctx.clearRect(0,0,w,h);ctx.lineCap='round';
    const at=(x,z)=>{
      const clip=i=>vp[i]*x+vp[i+8]*z+vp[i+12],t=clip(3);
      return t>.05?[(1+clip(0)/t)*w/2,(1-clip(1)/t)*h/2]:null;
    };
    ctx.font='bold '+(12*ratio)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const p of items){
      if(p.masked)continue;
      const [x,z]=p.point,center=at(x,z);
      if(!center)continue;
      ctx.beginPath();
      for(let i=0;i<=48;i++){
        const a=i*Math.PI/24,q=at(x+.24*Math.cos(a),z+.24*Math.sin(a));
        if(q)ctx.lineTo(...q);
      }
      const [u,v]=center;
      ctx.moveTo(u-5*ratio,v);ctx.lineTo(u+5*ratio,v);ctx.moveTo(u,v-5*ratio);ctx.lineTo(u,v+5*ratio);
      ctx.strokeStyle=dark;ctx.lineWidth=4*ratio;ctx.stroke();
      ctx.strokeStyle=ink;ctx.lineWidth=1.9*ratio;ctx.stroke();
      ctx.fillStyle=dark;ctx.beginPath();ctx.arc(u,v-21*ratio,10*ratio,0,2*Math.PI);ctx.fill();
      ctx.fillStyle=ink;ctx.fillText(tag(p),u,v-21*ratio,18*ratio);
    }
  };
}
