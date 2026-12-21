import {pivot,paintGizmo,pick,applyDrag} from './gizmo.js';
import {types,parseGLTF,validMesh,visible} from './models.js';
import {project,readSetup} from './spatial.js';
import {clamp} from './game.js';
const $=id=>document.getElementById(id);
const fresh=()=>({items:[],assets:{},hideBall:false});
const num=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
export function validateScene(scene,verified){
  const {items,assets,hideBall}=scene;
  if(!Array.isArray(items)||items.length>250||!assets||typeof hideBall!=='boolean')throw Error('Invalid scene.');
  if(!verified?.has(assets)){
    for(const [id,m] of Object.entries(assets))if(!/^mesh[0-9]+$/.test(id)||!validMesh(m))throw Error('Invalid model.');
    verified?.add(assets);
  }
  const ids=new Map();
  for(const o of items){
    if(!Number.isSafeInteger(o.id)||o.id<=0||ids.has(o.id)||typeof o.name!=='string'||o.name.length>100||
      !(types.includes(o.type)||Object.hasOwn(assets,o.type))||typeof o.hidden!=='boolean'||
      !/^#[0-9a-f]{6}$/i.test(o.color)||!num(o.rough,.08,1)||!num(o.metal,0,1)||!num(o.glow,0,6))throw Error('Invalid object.');
    for(const key of ['pos','rot','size'])if(!Array.isArray(o[key])||o[key].length!==3||!o[key].every(k=>num(k,key==='size'?.001:-10000,10000)))throw Error('Invalid transform.');
    ids.set(o.id,o);
  }
  for(const o of items){
    let p=o.parent,depth=0;
    while(p!==null){
      if(!ids.has(p)||++depth>items.length)throw Error('Invalid parent.');
      p=ids.get(p).parent;
    }
  }
  return scene;
}
export function readProject(room,p,verified){
  if(p.version!==2)throw Error('Expected a CTG scene file.');
  return {scene:validateScene(p.scene,verified),settings:readSetup(room,new URLSearchParams(p.settings))};
}
export async function storeProject(project,key){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('ctg-scenes',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('projects');
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('projects',project?'readwrite':'readonly'),repo=tx.objectStore('projects');
    const request=project?repo.put(project,key):repo.get(key);
    tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
export function setupScene(room,getState,refresh,showWorld,local,initialScene=fresh()){
  let scene=initialScene,selected=null,revision=0,undo=[],redo=[],snap=false,move=null;
  const panel=$('objects');
  panel.innerHTML=`
    <section><div class="section-head"><h2>Scene</h2><div><button id="undo">Undo</button> <button id="redo">Redo</button></div></div>
    <div class="row"><button id="save">Save file</button><button id="open">Open file</button><button id="clear">New</button></div>
    <input hidden type="file" accept=".json" id="projectFile">
    <p role="status" id="message">Scene files include models and projection settings.</p>
    <div class="row"><select aria-label="Primitive" id="shape">${types.map(t=>'<option>'+t+'</option>').join('')}</select><button id="add">Add</button><button id="import">Import 3D</button></div>
    <input hidden multiple type="file" id="model" accept=".glb,.gltf,.bin">
    <div id="dropModel">Drop a GLB or glTF here</div>
    <p id="importResult" role="status" hidden></p>
    <details><summary>Import limits</summary><p>Static glTF 2.0 geometry and base colours. Select external .bin files together with the .gltf. Up to 180 MB total, 1 million vertices and 1 million triangles per model. No animation playback, rigging, textures, Draco or Meshopt.</p></details>
    <div id="tree"></div><label><input type="checkbox" id="checkBall"> Checker sphere</label>
    <p id="stats"></p></section>
    <section id="details" hidden><div class="section-head"><h2>Object</h2><button id="duplicate">Duplicate</button><button id="remove">Delete</button></div>
    <input aria-label="Object name" id="objectName" maxlength="100">
    <label class="short-label">Parent<select id="parent"></select></label>
    <div class="short-label"><label><input type="checkbox" id="snap"> Snap 0.25 m / 15°</label><button id="ground">Ground</button></div>
    ${['Position · m','Rotation · °','Scale'].map((name,i)=>'<p>'+name+'</p><div class="coord">'+['X','Y','Z'].map((k,j)=>'<label><b>'+k+'</b><input type="number" step="'+[.05,5,.05][i]+'" aria-label="'+name.split(' ')[0]+' '+k+'" id="value'+i+j+'"></label>').join('')+'</div>').join('')}
    <p id="moveHint"></p>
    <div id="material"><label class="short-label">Base colour<input type="color" id="tint"></label>
    ${['Roughness','Metalness','Emission'].map((k,i)=>'<label class="short-label">'+k+'<input type="number" aria-label="'+k+'" step=".05" min="'+(i?0:.08)+'" max="'+(i===2?6:1)+'" id="material'+i+'"></label>').join('')}</div></section>
    <section><h2>Lighting</h2><label class="short-label">Key azimuth<input type="number" id="angle" min="-180" max="180"></label><label class="short-label">Exposure<input type="number" id="power" min="-2" max="2" step=".1"></label></section>`;
  const active=()=>scene.items.find(o=>o.id===selected);
  const descendants=id=>{
    const set=new Set([id]);for(const k of set)for(const o of scene.items)if(o.parent===k)set.add(o.id);
    return set;
  };
  function settings(){return {...getState()};}
  const snapshot=()=>({items:structuredClone(scene.items),assets:{...scene.assets},hideBall:scene.hideBall,settings:settings(),selected});
  const projectData=()=>({version:2,settings:settings(),scene:{items:scene.items,assets:scene.assets,hideBall:scene.hideBall}});
  function remember(){
    undo.push(snapshot());if(undo.length>50)undo.shift();redo=[];$('message').textContent='Unsaved changes · Save file to keep this scene.';
  }
  function restore(from,to){
    if(!from.length)return;
    to.push(snapshot());const s=from.pop();selected=s.selected;Object.assign(getState(),s.settings);scene={items:s.items,assets:s.assets,hideBall:s.hideBall};paint();
  }
  function change(fn){remember();fn();paint();}
  const number=()=>Math.max(0,...scene.items.map(o=>o.id))+1;
  function add(type,name=type){
    if(scene.items.length>=250)throw Error('Scene limit reached.');
    if(!scene.items.length)scene.hideBall=true;
    const id=number();selected=id;
    scene.items.push({id,name:name.slice(0,100),type,parent:null,hidden:false,pos:type==='Group'?[0,0,0]:[3.5,type==='Plane'?0:.5,1.25],size:[1,1,1],rot:[0,0,0],color:type.startsWith('mesh')?'#ffffff':'#e9984d',rough:.35,metal:.2,glow:0});
    getState().pattern=0;showWorld();
  }
  function tabs(edit){
    panel.hidden=!edit;$('calibration').hidden=edit;
    $('editTab').setAttribute('aria-pressed',edit);$('rigTab').setAttribute('aria-pressed',!edit);
    panel.parentNode.scrollTop=0;
    if(edit){getState().pattern=0;paint();}
    else refresh();
  }
  $('editTab').onclick=()=>tabs(true);$('rigTab').onclick=()=>tabs(false);
  $('undo').onclick=()=>restore(undo,redo);$('redo').onclick=()=>restore(redo,undo);
  document.addEventListener('keydown',e=>{
    if(panel.hidden||/INPUT|SELECT/.test(e.target.tagName))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();}
  });
  $('add').onclick=()=>change(()=>add($('shape').value));
  $('checkBall').onchange=e=>change(()=>scene.hideBall=!e.target.checked);
  $('clear').onclick=()=>change(()=>{scene=fresh();selected=null;});
  $('duplicate').onclick=()=>change(()=>{
    const branch=descendants(selected),ids=new Map();
    for(const id of branch){
      const o=structuredClone(scene.items.find(x=>x.id===id));o.id=number();ids.set(id,o.id);
      if(id===selected){o.name=(o.name.slice(0,94)+' copy');o.pos[0]+=.5;}
      else o.parent=ids.get(o.parent);
      scene.items.push(o);
    }
    selected=ids.get(selected);
  });
  $('remove').onclick=()=>change(()=>{
    const branch=descendants(selected);scene.items=scene.items.filter(o=>!branch.has(o.id));selected=null;
    for(const key of Object.keys(scene.assets))if(!scene.items.some(o=>o.type===key))delete scene.assets[key];
  });
  $('parent').onchange=e=>change(()=>active().parent=+e.target.value||null);
  $('objectName').onchange=e=>change(()=>active().name=e.target.value.trim()||active().type);
  $('snap').onchange=e=>{snap=e.target.checked;paint();};
  const quant=(x,i)=>+(snap&&i!==2?Math.round(x/[.25,15][i])*[.25,15][i]:x).toFixed(4);
  const keys=['pos','rot','size'];
  keys.forEach((k,i)=>[0,1,2].forEach(j=>{
    $('value'+i+j).onchange=e=>change(()=>active()[k][j]=clamp(quant(+e.target.value,i),i===2?.001:-10000,10000));
  }));
  $('ground').onclick=()=>change(()=>{
    const ids=descendants(selected);let low=Infinity;
    for(const {o,mesh,world:m} of visible(scene))if(ids.has(o.id)){
      for(let i=0;i<mesh.v.length;i+=9)low=Math.min(low,m[1]*mesh.v[i]+m[5]*mesh.v[i+1]+m[9]*mesh.v[i+2]+m[13]);
    }
    if(Number.isFinite(low))active().pos[1]-=low;
  });
  $('tint').oninput=e=>{if(!e.target.dirty){remember();e.target.dirty=true;}active().color=e.target.value;scene.revision=++revision;refresh();};
  $('tint').onchange=e=>{e.target.dirty=false;paint();};
  const props=['rough','metal','glow'];
  props.forEach((k,i)=>$('material'+i).onchange=e=>change(()=>active()[k]=clamp(+e.target.value,i?0:.08,i===2?6:1)));
  for(const [id,k,max] of [['angle','light',180],['power','ev',2]])$(id).onchange=e=>change(()=>getState()[k]=clamp(+e.target.value,-max,max));
  function transformFields(o){
    keys.forEach((k,i)=>o[k].forEach((v,j)=>{
      const field=$('value'+i+j);field.value=+v.toFixed(4);field.step=(snap?[.25,15,.05]:[.05,5,.05])[i];
    }));
  }
  function paint(){
    scene.revision=++revision;
    $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
    $('checkBall').checked=!scene.hideBall;$('angle').value=getState().light;$('power').value=getState().ev;
    $('tree').replaceChildren();
    const o=active(),branch=descendants(selected);
    $('parent').replaceChildren(new Option('Scene root','0'));
    function list(parent,depth){
      for(const item of scene.items)if(item.parent===parent){
        const row=document.createElement('div'),pick=document.createElement('button'),toggle=document.createElement('button');
        pick.style.paddingLeft=8+depth*12+'px';pick.textContent=item.name;pick.title=item.type;
        pick.setAttribute('aria-pressed',item===o);pick.onclick=()=>{selected=item.id;paint();};
        toggle.textContent=item.hidden?'Show':'Hide';toggle.onclick=()=>change(()=>item.hidden=!item.hidden);
        row.append(pick,toggle);$('tree').append(row);
        if(!branch.has(item.id))$('parent').add(new Option(item.name,String(item.id)));
        list(item.id,depth+1);
      }
    }
    list(null,0);
    const count=visible(scene).reduce((sum,t)=>sum+t.mesh.idx.length/3,0);
    $('stats').textContent=scene.items.length+(scene.items.length===1?' object · ':' objects · ')+count.toLocaleString()+' visible triangles';
    $('add').disabled=$('import').disabled=scene.items.length>=250;
    $('details').hidden=!o;
    if(o){
      $('duplicate').disabled=scene.items.length+branch.size>250;
      $('remove').textContent=branch.size>1?'Delete group':'Delete';
      $('objectName').value=o.name;$('parent').value=o.parent||0;
      $('ground').disabled=o.parent!==null||o.hidden;
      $('moveHint').textContent='World view · Drag the centre to move, arcs to rotate, and squares to scale. All scales uniformly.';
      transformFields(o);
      $('material').hidden=o.type==='Group';$('tint').value=o.color;
      props.forEach((k,i)=>$('material'+i).value=o[k]);
    }
    refresh();
  }
  $('save').onclick=()=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(projectData())],{type:'application/json'}));
    a.download='CTG-scene.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    $('message').textContent='Scene exported with geometry and settings.';
  };
  for(const [button,input] of [['import','model'],['open','projectFile']]){
    $(button).onclick=()=>{
      if(button==='import')report('Select a model or drop it here. Files stay on this device.');
      $(input).click();
    };
    $(input).onchange=async e=>{
      const files=[...e.target.files];e.target.value='';
      await load(files,button);
    };
  }
  function report(text,error=false){
    const label=$('importResult');label.hidden=false;label.textContent=text;label.classList.toggle('error',error);
  }
  let busy=false;
  async function load(files,button){
      if(!files.length||busy)return;
      busy=true;
      report('Reading '+files[0].name+'…');
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      try{
        if(files.reduce((s,f)=>s+f.size,0)>180e6)throw Error('Files exceed 180 MB.');
        if(button==='open'){
          const data=readProject(room,JSON.parse(await files[0].text()));
          change(()=>{scene=data.scene;selected=scene.items[0]?.id;Object.assign(getState(),data.settings);showWorld();});
          report('Opened '+files[0].name);
        }else{
          const file=files.find(f=>/\.(glb|gltf)$/i.test(f.name));
          if(!file)throw Error('Select a GLB or glTF file.');
          if(files.filter(f=>/\.(glb|gltf)$/i.test(f.name)).length>1)throw Error('Import one model at a time.');
          if(scene.items.length>=250)throw Error('Scene limit of 250 objects reached.');
          const bins=Object.create(null),notes=[];
          for(const f of files)if(f!==file)bins[f.name]=await f.arrayBuffer();
          const mesh=parseGLTF(await file.arrayBuffer(),bins,notes);
          change(()=>{
            const key='mesh'+number();scene.assets[key]=mesh;add(key,file.name);
            const lo=[Infinity,Infinity,Infinity],hi=lo.map(n=>-n);
            for(let i=0;i<mesh.v.length;i+=9)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],mesh.v[i+j]);hi[j]=Math.max(hi[j],mesh.v[i+j]);}
            const centre=lo.map((x,i)=>(x+hi[i])/2);
            for(let i=0;i<mesh.v.length;i+=9)for(let j=0;j<3;j++)mesh.v[i+j]-=centre[j];
            const scale=clamp(2/Math.max(...hi.map((x,i)=>x-lo[i])),.001,10000);
            active().size.fill(scale);active().pos[1]=(hi[1]-lo[1])*scale/2;
          });
          report(file.name+' · '+(mesh.idx.length/3).toLocaleString()+' triangles. Fitted to 2 m. Scale 1 restores source units. '+notes.join(' '));
        }
      }catch(err){
        const reason=err instanceof SyntaxError||err instanceof RangeError||err instanceof TypeError?'Invalid or incomplete file. Re-export as an uncompressed glTF 2.0 GLB.':err.message;
        report('Import failed · '+reason,true);
      }finally{busy=false;}
  }
  window.addEventListener('dragover',e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();e.dataTransfer.dropEffect='copy';
  });
  window.addEventListener('drop',e=>{
    if(!e.dataTransfer.files.length)return;
    e.preventDefault();tabs(true);
    const files=[...e.dataTransfer.files];
    load(files,files.length===1&&/\.json$/i.test(files[0].name)?'open':'import');
  });
  function handle(cam,w,h,g){
    if(!panel.hidden)paintGizmo(g,pivot(active(),scene.items,cam,w,h));
  }
  function drag(e,cam,begin){
    const {offsetX:x,offsetY:y,target:{clientWidth:w,clientHeight:h}}=e;
    if(begin){
      if(panel.hidden)return false;
      const o=active(),p=pivot(o,scene.items,cam,w,h),hit=pick(p,x,y);
      if(!hit)return false;
      move={...hit,p,o,start:[...o[hit.kind]],grabX:x-p.x,grabY:y-p.y};
      remember();$('undo').disabled=false;$('redo').disabled=true;return true;
    }
    if(!move)return false;
    applyDrag(move,x,y,cam,w,h,quant);
    scene.revision=++revision;
    transformFields(move.o);
    refresh(true);return true;
  }
  return {get data(){return scene;},handle,drag,end:()=>{move=null;},projectData,reset:()=>{scene=fresh();selected=null;paint();}};
}
