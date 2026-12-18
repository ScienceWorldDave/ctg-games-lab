import {offAxis,perspective} from './spatial.js';
import {pelagiaProjection} from './pelagia-render.js';
import {createRoomProjection} from './heartwood-projection.js';
import {rootPaths,trigger,hold} from './heartwood-room.js';
import {flatViews} from './atlas.js';
import {components} from './pads.js';
import {growthMap} from './forest.js';
import {MAX_PLAYERS, inside, clamp, sub, length} from './game.js';

const sceneVertex = /* glsl */ '#version 300 es\n' +
  'layout(location=0) in vec3 pos; uniform mat4 vp; out vec3 world;' +
  'void main(){world=pos;gl_Position=vp*vec4(world,1.);}';

const avatarVertex = /* glsl */ '#version 300 es\n' +
  'layout(location=0) in vec3 pos; layout(location=1) in vec3 color; uniform mat4 vp; out vec3 tint;' +
  'void main(){tint=color;gl_Position=vp*vec4(pos,1.);}';

const avatarFragment = /* glsl */ '#version 300 es\n' +
  'precision highp float; in vec3 tint; out vec4 result; void main(){result=vec4(tint,1.);}';

const cross3 = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot3 = (a,b) => a.reduce((sum,x,i)=>sum+x*b[i],0);
const unit3 = a => a.map(x=>x/Math.hypot(...a));
function projection(eye,target,aspect,fov=.65){
  const z=unit3(eye.map((v,i)=>v-target[i])), x=unit3(cross3([0,1,0],z)), y=cross3(z,x);
  const view=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot3(x,eye),-dot3(y,eye),-dot3(z,eye),1];
  const f=1/Math.tan(fov/2), near=.1, far=130, m=new Float32Array(16);
  for(let i=0;i<16;i+=4){
    m[i]=view[i]*f/aspect;
    m[i+1]=view[i+1]*f;
    m[i+2]=view[i+2]*(near+far)/(near-far)+view[i+3]*2*far*near/(near-far);
    m[i+3]=-view[i+2];
  }
  return m;
}
function program(gl,vs,fs){
  const result=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const part=gl.createShader(type);
    gl.shaderSource(part,source);
    gl.compileShader(part);
    if(!gl.getShaderParameter(part,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
    gl.attachShader(result,part);gl.deleteShader(part);
  }
  gl.linkProgram(result);
  if(!gl.getProgramParameter(result,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(result));
  return result;
}
function geometry(gl,data,colors=false){
  const vao=gl.createVertexArray(), buffer=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,data,colors?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,colors?24:0,0);
  if(colors){gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);}
  return {vao,buffer};
}
export function fitCanvas(canvas, maxRatio=2){
  const ratio=Math.min(window.devicePixelRatio||1,maxRatio);
  const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
  if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;}
  return {w,h,ratio};
}
const DATA_WIDTH=2048;
const PLAYER_START=0, SHOT_START=300, TARGET_START=84;
// A separate pivot keeps orbiting the reef independent of the gallery view.
function worldCamera(canvas,room){
  const pointers=new Map(),fov=.94;
  let active=false,yaw,pitch,radius,target;
  function reset(){
    target=[room.center[0],.35,room.center[1]];
    yaw=1.04;pitch=.82;radius=17;
  }
  reset();
  function limit(){
    radius=clamp(radius,.35,65);
    target[1]=clamp(target[1],-1.42,18);
    // Keep the eye clear of the rippled seabed, even at close range.
    pitch=clamp(pitch,Math.asin(clamp((-1.21-target[1])/radius,-.999,.999)),1.565);
  }
  function camera(w,h){
    const d=radius*Math.cos(pitch);
    const eye=[target[0]+d*Math.sin(yaw),target[1]+radius*Math.sin(pitch),target[2]+d*Math.cos(yaw)];
    const world=perspective(eye,target,w/h,fov);
    world.vp=offAxis(world,eye,.08,120);
    world.radius=radius;
    return {eye,vp:world.vp,w,h,world};
  }
  function drag(dx,dy,pan){
    if(pan){
      const {right,up,normal,h}=camera(1,1).world,scale=radius*h/Math.max(1,canvas.clientHeight);
      // Pan across the reef at steep angles, and vertically when level.
      // The displacement stays one screen pixel per pointer pixel at the pivot.
      const ground=clamp((pitch-.22)/.4);
      const along=ground*Math.cos(pitch)/Math.max(.1,Math.sin(pitch));
      target=target.map((x,i)=>x+scale*(dy*(up[i]-along*normal[i])-dx*right[i]));
    }else{yaw-=dx*.007;pitch+=dy*.007;}
    limit();
  }
  function zoom(factor){radius*=factor;limit();}
  canvas.addEventListener('contextmenu',e=>{if(active)e.preventDefault();});
  canvas.addEventListener('pointerdown',e=>{
    if(!active||e.button>2||pointers.size>=2)return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey});
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(pointers.size===2){
      const [a,b]=pointers.values(),q=a===p?b:a;
      const span=(x,y)=>Math.max(5,Math.hypot(x-q.x,y-q.y));
      drag(dx/2,dy/2,true);zoom(span(p.x,p.y)/span(e.clientX,e.clientY));
    }else drag(dx,dy,p.pan||e.shiftKey);
    p.x=e.clientX;p.y=e.clientY;
  });
  for(const name of ['lostpointercapture','pointerup','pointercancel'])canvas.addEventListener(name,e=>pointers.delete(e.pointerId));
  function key(e){
    switch(e.key){
      case 'ArrowLeft':drag(-18,0,e.shiftKey);break;
      case 'ArrowRight':drag(18,0,e.shiftKey);break;
      case 'ArrowUp':drag(0,18,e.shiftKey);break;
      case 'ArrowDown':drag(0,-18,e.shiftKey);break;
      case '+':case '=':zoom(.9);break;
      case '-':zoom(1.1);break;
      default:return;
    }
    e.preventDefault();
  }
  return {camera,reset,key,zoom,get active(){return active;},get azimuth(){return yaw;},
    set(on){if(active!==on)pointers.clear();active=on;}};
}

export function orbitCamera(canvas,room,maxRatio=2){
  const world=worldCamera(canvas,room);
  let insideRoom=false,tilt=-.12;
  let az,el,zoom;
  function reset(){if(world.active)return world.reset();az=insideRoom?0:.40;el=.77;zoom=1;tilt=-.12;}
  reset();
  let active=null;
  canvas.addEventListener('pointerdown',e=>{if(world.active||e.button!==0)return;active={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
    if(world.active||active?.id!==e.pointerId)return;
    az-=(e.clientX-active.x)*.008;
    if(insideRoom)tilt=clamp(tilt+(e.clientY-active.y)*.005,-1.44,.54);
    else el=clamp(el+(e.clientY-active.y)*.007,.13,1.52);
    active.x=e.clientX;active.y=e.clientY;
  });
  for(const name of ['lostpointercapture','pointerup','pointercancel'])canvas.addEventListener(name,e=>{if(active?.id===e.pointerId)active=null;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();
    if(world.active)return world.zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?.04:e.deltaMode===2?.4:.0012),-.75,.75)));
    zoom=clamp(zoom*Math.exp(e.deltaY*.001),.48,2.6);},{passive:false});
  canvas.addEventListener('keydown',e=>{
    if(world.active)return world.key(e);
    switch(e.key){
      case 'ArrowLeft':az+=.13;break;
      case 'ArrowRight':az-=.13;break;
      case 'ArrowUp':if(insideRoom){tilt=Math.min(.54,tilt+.10);break;}el=clamp(el+.1,.13,1.52);break;
      case 'ArrowDown':if(insideRoom){tilt=Math.max(-1.44,tilt-.10);break;}el=clamp(el-.1,.13,1.52);break;
      case '+':case '=':zoom=clamp(zoom*.9,.48,2.6);break;
      case '-':zoom=clamp(zoom*1.1,.48,2.6);break;
      default:return;
    }
    e.preventDefault();
  });
  function camera(tree=false){
    if(world.active){
      const cap=maxRatio===1?1100:2560;
      const {w,h}=fitCanvas(canvas,Math.min(maxRatio,cap/Math.max(canvas.clientWidth,canvas.clientHeight,1)));
      return world.camera(w,h);
    }
    const {w,h}=fitCanvas(canvas,maxRatio), aspect=w/h;
    const target=[room.center[0],1.08,room.center[1]];
    const radius=23;
    const eye=[target[0]+radius*Math.cos(el)*Math.sin(az),target[1]+radius*Math.sin(el),target[2]+radius*Math.cos(el)*Math.cos(az)];
    let vp=projection(eye,target,aspect);
    if(insideRoom){
      eye.splice(0,3,target[0],1.54,target[2]);
      vp=projection(eye,[eye[0]-Math.sin(az),eye[1]+Math.tan(tilt+(tree ? .19 : 0)),eye[2]-Math.cos(az)],aspect,clamp(1.12*zoom,.52,1.55));
    }else{
    // Fit the complete shell, including the skewed corner, at every azimuth.
    const bounds=room.shell.flatMap(([x,z])=>[0,room.height].map(y=>{
      const clip=i=>vp[i]*x+vp[i+4]*y+vp[i+8]*z+vp[i+12];
      return [clip(0)/clip(3),clip(1)/clip(3)];
    }));
    const xs=bounds.map(p=>p[0]),ys=bounds.map(p=>p[1]);
    const width=Math.max(...xs)-Math.min(...xs), height=Math.max(...ys)-Math.min(...ys);
    const fit=Math.min(1.82/width,1.71/height)/zoom;
    const offsetX=Math.min(...xs)+width*.5, offsetY=Math.min(...ys)+height*.5;
    for(let i=0;i<16;i+=4){
      vp[i]=(vp[i]-vp[i+3]*offsetX)*fit;
      vp[i+1]=(vp[i+1]-vp[i+3]*offsetY)*fit;
    }
    }
    return {eye,vp,w,h};
  }
  return {world,camera,reset,toggle(){insideRoom=!insideRoom;reset();return insideRoom;},
    get inside(){return insideRoom;},get azimuth(){return world.active?world.azimuth:az;}};
}

export function createOrbit(canvas,room,fragment,layout=null){
  const flat=layout?flatViews(room,layout):null;
  const gl=canvas.getContext('webgl2',{antialias:!flat,alpha:false,depth:!flat});
  if(!gl) throw Error('WebGL 2 is required for the gallery viewport.');
  const surface=program(gl,sceneVertex,fragment), avatar=program(gl,avatarVertex,avatarFragment);
  const location=Object.fromEntries(['vp','wall','isFloor','wallStart','wallEnd','wallHeight','t','playerCount','shotCount','firstShot','data','effects','bays','deck','paths','pcbNext','deckNext','pathsNext','spray','pcb','sprite','rootMap','cedars','flora','terrain','canopy','moss','growth','energy','waveCount','garden','rapid','boost','era','opacity','celebration','motion','frozen','levelAge','ice','bomb','detonation','blastRadius'].map(name=>[name,gl.getUniformLocation(surface,name)]));
  const avatarVP=gl.getUniformLocation(avatar,'vp');
  const floor=room.floor.map(([x,z])=>[x,0,z]);
  const activeComponents=components.map(list=>list.map(p=>inside(p,room,0)));
  const wallGroup=[1,2,3,0];
  const surfaces=room.walls.map(([a,b],wall)=>{
    const triangles=room.triangles.slice(wallGroup[wall]*2,wallGroup[wall]*2+2);
    const [dx,dz]=sub(b,a), delta=sub(room.center,a);
    const normal=[-dz,dx];
    const sign=Math.sign(normal[0]*delta[0]+normal[1]*delta[1])||1;
    return {a,b,normal:normal.map(n=>n*sign),mesh:geometry(gl,new Float32Array(triangles.flat(2)))};
  });
  const floorMesh=geometry(gl,new Float32Array([floor[0],floor[1],floor[2],floor[0],floor[2],floor[3]].flat()));
  const avatarData=new Float32Array(MAX_PLAYERS*32*10*6*6);
  const people=geometry(gl,avatarData,true);
  const tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,DATA_WIDTH,1);
  gl.useProgram(surface);
  const paint=growthMap(), loaded=new Map(),ready=new Map(),textures=new Map();
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  function sampler(unit,name,source){
    gl.activeTexture(gl.TEXTURE0+unit);
    textures.set(unit,gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,textures.get(unit));
    gl.uniform1i(location[name],unit);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.MIRRORED_REPEAT);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([12,23,32,255]));
    if(source)loadMap(unit,source);
  }
  function loadMap(unit,key){
    loaded.set(unit,key);
    const img=new Image();
    img.onload=()=>{
      if(loaded.get(unit)!==key)return;
      ready.set(unit,key);
      gl.activeTexture(gl.TEXTURE0+unit);
      let source=img;
      const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
      if(img.width>limit){
        source=document.createElement('canvas');source.width=limit;source.height=Math.round(img.height*limit/img.width);
        source.getContext('2d').drawImage(img,0,0,source.width,source.height);
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      gl.activeTexture(gl.TEXTURE0);
    };
    img.onerror=()=>{console.error('Missing texture',key);ready.set(unit,key);};
    img.src=new URL('maps/'+key+'.webp',import.meta.url);
  }
  sampler(1,'pcb');sampler(2,'sprite','bugs');sampler(3,'canopy');sampler(4,'moss');sampler(5,'growth');
  gl.activeTexture(gl.TEXTURE0);
  sampler(6,'bays','bays');sampler(7,'deck');sampler(8,'paths');
  sampler(9,'pcbNext');sampler(10,'deckNext');sampler(11,'pathsNext');sampler(12,'terrain');sampler(13,'rootMap');sampler(14,'cedars');sampler(15,'flora');
  gl.activeTexture(gl.TEXTURE0);
  const units=[1,7,8],names=['era','deck','paths'];
  function stageMaps(index){
    // Promote the prepared preview without fetching or decoding it a second time.
    if(ready.get(9)==='era'+index&&names.every((n,j)=>ready.get(9+j)===n+index)){
      units.forEach((u,j)=>{
        const v=9+j;
        for(const map of [textures,loaded,ready]){
          const tmp=map.get(u);map.set(u,map.get(v));map.set(v,tmp);
        }
        for(const k of [u,v]){
          gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,textures.get(k));
        }
      });
      gl.activeTexture(gl.TEXTURE0);
    }
    units.forEach((u,j)=>{
      if(loaded.get(u)!==names[j]+index)loadMap(u,names[j]+index);
      const next=names[j]+((index+1)%6);
      if(loaded.get(9+j)!==next)loadMap(9+j,next);
    });
    return names.every((n,j)=>ready.get(9+j)===n+((index+1)%6));
  }
  let allocated=false,heartwood,ocean;
  const controls=orbitCamera(canvas,room);
  const data=new Float32Array(DATA_WIDTH*4);
  const write=(i,vec)=>data.set(vec,i*4);
  if(!flat)gl.enable(gl.DEPTH_TEST);
  let view;
  function project([x,z],y){
    if(!view)return null;
    const clip=i=>view[i]*x+view[i+4]*y+view[i+8]*z+view[i+12];
    const w=clip(3);
    return w>0?[(1+clip(0)/w)*50,(1-clip(1)/w)*50]:null;
  }
  function drawPeople(players,vp){
    let used=0;
    for(let i=0;i<players.length;i++)if(!controls.inside||length(sub(players[i].point,room.center))>.58)used=appendAvatar(avatarData,used,players[i],i);
    gl.useProgram(avatar);gl.uniformMatrix4fv(avatarVP,false,vp);
    gl.bindVertexArray(people.vao);gl.bindBuffer(gl.ARRAY_BUFFER,people.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,avatarData,0,used);
    gl.drawArrays(gl.TRIANGLES,0,used/6);
  }
  function draw(game,players,settings){
    const {eye,vp,w,h,world}=flat?{w:canvas.width,h:canvas.height,vp:flat[0].vp}:controls.camera(!!game.tree);
    view=vp;
    if(game.tide){
      ocean??=pelagiaProjection(gl,room,program,layout);
      ocean(game,players,settings,{eye,vp,w,h,flat,world},drawPeople);
      for(let unit=1;unit<=4;unit++){
        gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,textures.get(unit));
      }
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
      return;
    }
    if(game.tree){
      heartwood??=createRoomProjection(gl,room,program,sceneVertex,surfaces,floorMesh);
      heartwood(game,players,settings,{eye,vp,w,h,flat},drawPeople);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      return;
    }
    gl.viewport(0,0,w,h);
    if(flat)gl.clearColor(0,0,0,1);else gl.clearColor(.049,.067,.089,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    for(let i=0;i<players.length;i++){const p=players[i];write(PLAYER_START+i,[...p.point,...p.aim]);}
    const waves=game.garden?game.forest.waves:game.bursts;
    waves.slice(-10).forEach((wave,i)=>write(248+i,[...(wave.p||wave.point),wave.born??wave.at,wave.radius||wave.scale||1]));
    players.forEach((p,i)=>{
      const v=game.forest?.tracks.get(p.id);
      write(228+i,[v?.speed||game.charge.get(p.id)?.speed||0,v?.still||0,game.charge.get(p.id)?.value||0,p.id]);
    });
    if(game.garden){
      if(!loaded.has(3)){loadMap(3,'valley');loadMap(13,'root');loadMap(14,'grove');loadMap(15,'flora');loadMap(4,'moss');loadMap(12,'clearing');}
      game.forest.ferns.forEach(({p,r,light},j)=>write(50+j,[...p,r,light]));
      game.forest.trees.forEach((tree,j)=>{
        write(30+j,[tree.sway,tree.design,tree.turns,0]);
        write(20+j,[tree.start,tree.length,tree.width,tree.mirror]);
        write(84+2*j,[...tree.axis,tree.at,tree.bend]);
        write(85+2*j,[...tree.base,tree.charge,tree.charge*(tree.design===3?11.97:9.5625)]);
      });
      const map=paint(game,settings);
      if(map){
        gl.activeTexture(gl.TEXTURE5);
        if(allocated)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,map);
        else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,map);allocated=true;}
        gl.activeTexture(gl.TEXTURE0);
      }
    }else{
      game.mapsReady=stageMaps(game.era);
      // One proximity calculation per physical component, shared by all its traces.
      components[game.era].forEach(([x,z],j)=>{
        if(!activeComponents[game.era][j]){write(20+j,[x,z,0,0]);return;}
        let closest=1.18;
        for(const {point} of players)closest=Math.min(closest,Math.hypot(x-point[0],z-point[1]));
        const f=Math.min(1,(1.18-closest)/.72);
        write(20+j,[x,z,f*f*(3-2*f),0]);
      });
    }
    // Cull inactive beam segments per surface before fragment shading.
    const lists=[[],[],[],[],[]], ranges=[];
    for(const s of game.shots){
      const age=(game.time-s.start)/s.duration;
      if(age<.65)lists[4].push(s);
      if(s.wall>=0&&age>=.37)lists[s.wall].push(s);
    }
    let cursor=SHOT_START;
    for(const group of lists){
      ranges.push([cursor,group.length]);
      for(const s of group){
        write(cursor++,[...s.origin,...s.point]);write(cursor++,[s.start,s.duration,s.wall,0]);
      }
    }
    function beams(index){
      gl.uniform1i(location.firstShot,ranges[index][0]);
      gl.uniform1i(location.shotCount,ranges[index][1]);
    }
    for(let i=0;i<game.targets.length;i++){
      const a=game.targets[i], pop=a.pop;
      write(TARGET_START+i*3,[...a.point,a.height,a.radius]);
      write(TARGET_START+i*3+1,[pop?.at??-100,0,pop?.arc?1:0,pop?1:0]);
      write(TARGET_START+i*3+2,[a.angle,a.flight,a.beetle?1:0,a.gait]);
    }
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,DATA_WIDTH,1,gl.RGBA,gl.FLOAT,data);
    gl.useProgram(surface);gl.uniformMatrix4fv(location.vp,false,vp);
    gl.uniform1i(location.data,0);gl.uniform1f(location.t,game.time);
    gl.uniform1f(location.wallHeight,room.height);gl.uniform1i(location.playerCount,Math.min(MAX_PLAYERS,players.length));
    beams(4);gl.uniform2f(location.effects,settings.goo,0);
    gl.uniform1i(location.garden,game.garden);
    gl.uniform1f(location.opacity,1);
    gl.uniform1f(location.boost,game.boost);
    gl.uniform1i(location.era,game.era);
    const r=game.rapid;
    gl.uniform4f(location.rapid,...(r?[...r.point,r.height,r.wall]:[0,0,0,-1]));
    gl.uniform1i(location.waveCount,Math.min(10,waves.length));
    gl.uniform1f(location.energy,game.pops/game.targets.length);
    gl.uniform1f(location.motion,game.motion);
    gl.uniform1f(location.celebration,game.celebration);
    gl.uniform1f(location.frozen,game.frozen);
    gl.uniform1f(location.levelAge,game.time-game.started);
    if(!game.garden){
      const {freeze,nuke}=game;
      gl.uniform4f(location.ice,...freeze.point,freeze.available?1:0,freeze.at===null?-1:game.time-freeze.at);
      const spray=game.spray;
      gl.uniform4f(location.spray,...spray.point,spray.available?1:0,spray.radius);
      gl.uniform4f(location.bomb,...nuke.point,nuke.height,nuke.wall);
      gl.uniform2f(location.detonation,nuke.blast?game.time-nuke.at:-1,0);
      gl.uniform1f(location.blastRadius,settings.blast);
    }
    if(flat){
      for(const {panel,viewport,vp} of flat){
        gl.viewport(...viewport);
        gl.uniformMatrix4fv(location.vp,false,vp);
        gl.uniform1i(location.isFloor,panel===4);
        if(panel===4){
          beams(4);gl.bindVertexArray(floorMesh.vao);gl.drawArrays(gl.TRIANGLES,0,6);
        }else drawWall(panel);
      }
      return;
    }
    gl.uniform1i(location.isFloor,1);gl.bindVertexArray(floorMesh.vao);gl.drawArrays(gl.TRIANGLES,0,6);
    gl.uniform1i(location.isFloor,0);
    const near=[];
    function drawWall(i){
      beams(i);const s=surfaces[i];
      gl.uniform1i(location.wall,i);gl.uniform2fv(location.wallStart,s.a);gl.uniform2fv(location.wallEnd,s.b);
      gl.bindVertexArray(s.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,6);
    }
    for(let i=0;i<surfaces.length;i++){
      const s=surfaces[i], p=sub([eye[0],eye[2]],s.a);
      if(s.normal[0]*p[0]+s.normal[1]*p[1]<0)near.push(i);
      else drawWall(i);
    }
    drawPeople(players,vp);
    gl.useProgram(surface);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(location.opacity,settings.opacity/100);
    for(const i of near)drawWall(i);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  return {draw,project,world:controls.world,reset:controls.reset,toggle:controls.toggle,get azimuth(){return controls.azimuth;}};
}

function appendAvatar(result,offset,p,index){
  const [x,z]=p.point,[dx,dz]=p.aim;
  const phase=p.travel*5.3,bob=Math.abs(Math.sin(phase))*.037;
  const scaleY=p.height==null?1:clamp(p.height,.3,3.96)/(1.63+bob);
  const scaleXZ=p.height==null?1:clamp(scaleY,.65,1.25);
  const suit=index===0?[.8,1,.47]:[.39,.94,.93];
  const dark=[.12,.30,.33],white=[.92,1,.92];
  function ring(y,r,side,forward,depth=1){
    const points=[];
    for(let j=0;j<10;j++){
      const a=j*Math.PI/5;
      const s=side+Math.cos(a)*r, f=forward+Math.sin(a)*r*depth;
      points.push([x+(-dz*s+dx*f)*scaleXZ,y*scaleY,z+(dx*s+dz*f)*scaleXZ]);
    }
    return points;
  }
  function form(rows,color){
    let lower=ring(...rows[0]);
    for(const row of rows.slice(1)){
      const upper=ring(...row);
      for(let j=0;j<10;j++){
        const next=(j+1)%10;
        const shade=.76+.22*Math.sin(j*.628+1.3);
        const rgb=color.map(v=>v*shade);
        for(const point of [lower[j],lower[next],upper[j],upper[j],lower[next],upper[next]]){
          result.set(point,offset);result.set(rgb,offset+3);offset+=6;
        }
      }
      lower=upper;
    }
  }
  for(const side of [-1,1]){
    const step=Math.sin(phase)*.21*side,h=.075+Math.max(0,Math.cos(phase)*side)*.11;
    const s=side*.101;
    form([[h-.06,.063,s,step+.036,1.45],[h+.03,.088,s,step+.035,1.44],[h+.09,.07,s,step],[.44+bob,.078,s,step*.44+.06],[.78+bob,.10,s,0]],suit);
    form([[.72+bob,.04,side*.267,-step],[.77+bob,.068,side*.27,-step],[.98+bob,.07,side*.244,-step*.42],[1.22+bob,.084,side*.178,0],[1.27+bob,0,side*.178,0]],suit);
  }
  form([[.67+bob,.15,0,0,.75],[.80+bob,.18,0,0,.73],[1.18+bob,.213,0,0,.69],[1.28+bob,.17,0,0],[1.32+bob,.08,0,0]],suit);
  form([[1.32+bob,.07,0,0],[1.39+bob,.141,0,0],[1.51+bob,.151,0,0],[1.59+bob,.10,0,0],[1.63+bob,0,0,0]],white);
  form([[1.42+bob,.082,0,.115,.4],[1.46+bob,.122,0,.10,.53],[1.51+bob,.11,0,.103,.50],[1.52+bob,0,0,.11]],dark);
  return offset;
}

export function createPlan(canvas,room){
  const roots=rootPaths(room);
  const ctx=canvas.getContext('2d');
  let w=1,h=1,k=1,cos=1,sin=0,cx=0,cy=0;
  const rotate=([x,z])=>[x*cos-z*sin,x*sin+z*cos];
  const map=p=>{
    const [a,b]=rotate(p);
    return [w/2+(a-cx)*k,h/2+(b-cy)*k];
  };
  const fromPointer=e=>{
    const r=canvas.getBoundingClientRect();
    const a=cx+(e.clientX-r.left-w/2)/k,b=cy+(e.clientY-r.top-h/2)/k;
    return [a*cos+b*sin,b*cos-a*sin];
  };
  function line(a,b,color,width=1){
    ctx.beginPath();ctx.moveTo(...map(a));ctx.lineTo(...map(b));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  function circle(p,r,color,filled=true){
    ctx.beginPath();ctx.arc(...map(p),r,0,Math.PI*2);
    if(filled){ctx.fillStyle=color;ctx.fill();}
    else{ctx.strokeStyle=color;ctx.lineWidth=1.3;ctx.stroke();}
  }
  function draw(game,players,selected,settings,az=0){
    const size=fitCanvas(canvas);w=size.w/size.ratio;h=size.h/size.ratio;
    cos=Math.cos(az);sin=Math.sin(az);
    const points=room.shell.map(rotate), xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    cx=(Math.min(...xs)+Math.max(...xs))/2;cy=(Math.min(...ys)+Math.max(...ys))/2;
    k=Math.min((w-36)/(Math.max(...xs)-Math.min(...xs)),(h-38)/(Math.max(...ys)-Math.min(...ys)));
    ctx.setTransform(size.ratio,0,0,size.ratio,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.beginPath();ctx.moveTo(...map(room.floor[0]));
    for(const p of room.floor.slice(1))ctx.lineTo(...map(p));
    ctx.closePath();ctx.fillStyle=game.garden?'#08253f':'#102e32';ctx.fill();
    ctx.save();ctx.clip();
    for(let i=0;i<=11;i++){
      line([i,-1],[i,11],'#25434b');line([-1,i],[11,i],'#25434b');
    }
    if(game.tide){
      // Mark the common eye on the operator's plan with the same scallop.
      const [ox,oz]=room.center;
      for(let i=-6;i<=6;i++){
        const a=i*.20;
        line([ox,oz+.33],[ox+.69*Math.sin(a),oz+.33-.79*Math.cos(a)],'#e99c65',Math.max(1,k*.044));
      }
      circle(room.center,k*.17,game.tide.pearl>.5?'#fffde2':'#a0ebfc');
      for(const c of game.tide.currents)if(c.visiting&&!c.shy)
        circle(c.p,k*.53,c.link?'#83efff':'#ffb974',false);
      if(game.tide.pass)circle(game.tide.pass.focus,k*.94,'#fcfbce',false);
      for(const {p,size,yaw} of game.tide.rays){
        if(p[1]>=.1)continue;
        const f=1.54/(1.54-p[1]);
        const x=room.center[0]+(p[0]-room.center[0])*f,z=room.center[1]+(p[2]-room.center[1])*f;
        ctx.beginPath();
        for(const [a,b] of [[0,-1],[2.86,.45],[.2,1],[0,2.8],[-.2,1],[-2.86,.45]]){
          ctx.lineTo(...map([x+size*f*(a*Math.cos(yaw)-b*Math.sin(yaw)),z+size*f*(a*Math.sin(yaw)+b*Math.cos(yaw))]));
        }
        ctx.closePath();ctx.fillStyle='#83e4ff60';ctx.fill();
      }
    }else if(game.tree){
      const {base,charge,pads,ripples}=game.tree;
      for(const [x,z,born,force] of ripples){
        const age=game.time-born;
        circle([x,z],k*(.12+age*(.73+.36*force)),`rgba(92,229,238,${force*(1-age/1.65)})`,false);
      }
      roots.forEach((path,i)=>{
        const pad=pads[i];
        const front=clamp((pad.elapsed-.15)/(hold-.15));
        const hot=pad.source!==null;
        for(let j=1;j<path.length;j++){
          const f=1-j/(path.length-1);
          line(path[j-1],path[j],hot&&f<=front?'#ffd36f':'#57b5ac',1.8+f*2);
        }
        if(hot){
          line(pad.source,pad.point,'#fff3ac',3);
          circle(path[Math.round((1-front)*(path.length-1))],4.3,'#fff6bb');
        }
        circle(pad.point,k*trigger,hot?'#ffc55885':'#de96383d');
        circle(pad.point,k*trigger,'#ffcd80',false);
        circle(pad.point,3,'#ffcd80');
        if(hot&&!pad.spent){
          ctx.beginPath();
          ctx.arc(...map(pad.point),k*trigger,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(pad.elapsed/hold));
          ctx.strokeStyle='#ffefab';ctx.lineWidth=3;ctx.stroke();
        }
      });
      circle(base,7+charge*4,'#ffca61');
    }else if(game.garden){
      for(const f of game.forest.ferns)circle(f.p,k*f.r*.54,f.light?"#ff91dc":"#386448");
      for(const tree of game.forest.trees){
        const live=tree.charge>0;
        const preview=game.forest.waves.some(w=>{
          const elapsed=game.time-w.born-Math.hypot(tree.p[0]-w.p[0],tree.p[1]-w.p[1])/3;
          return elapsed>=0&&elapsed<1.05;
        });
        const tint=live?'hsl('+(170+138*tree.charge)+' 93% '+(58+16*tree.charge)+'%)':preview?'#fff3b3':'#75c9bd';
        if(live)circle(tree.p,k*.26*tree.charge,tint);
        for(const path of tree.paths)for(let i=1;i<path.length;i++)
          line(path[i-1],path[i],tint,path===tree.paths[0]?3:1);
      }
      for(const h of game.forest.history){
        ctx.globalAlpha=Math.max(0,1-(game.time-h.time)/(settings.memory*1.8));
        circle(h.p,2.1,'hsl('+(175+(h.id*51)%145)+' 86% 70%)');
      }
      ctx.globalAlpha=1;
      for(const b of game.forest.plants)circle(b.p,k*b.size*.55,'#ed90ff90',false);
      for(const wave of game.forest.waves)circle(wave.p,k*3*(game.time-wave.born),'#9fffff91',false);
    }
    ctx.restore();
    for(const [a,b] of room.walls)line(a,b,'#709397',2);
    line(room.floor[3],room.door1,'#786353',2);ctx.setLineDash([4,4]);line(room.door0,room.floor[3],'#b0d1d1');ctx.setLineDash([]);
    if(!game.garden&&!game.tree&&!game.tide){
      for(const burst of game.bursts){const r=4.54*(game.time-burst.at);if(r<burst.radius)circle(burst.point,k*r,"#ffdf89",false);}
      for(const a of game.targets){
        if(a.pop?.reported){
          const q=(game.time-a.pop.at)/settings.goo;
          if(q<1)circle(a.point,4,(a.beetle?'rgba(64,255,140,':'rgba(255,84,167,')+(1-q)*.75+')');
        }else{
          const [px,py]=map(a.point);
          ctx.fillStyle=a.beetle?'#73f8ec':'#ffca77';
          if(a.beetle){circle(a.point,3.2,'#73f8ec');continue;}
          ctx.beginPath();ctx.moveTo(px-3,py-3);ctx.lineTo(px+3,py+2);ctx.lineTo(px+3,py-3);ctx.lineTo(px-3,py+2);ctx.fill();
        }
      }
      for(const s of game.shots){
        const phase=(game.time-s.start)/s.duration;
        if(phase<.64){
          const endpoint=f=>s.origin.map((n,i)=>n+(s.point[i]-n)*clamp(f));
          const a=endpoint((phase-.18)/.43),b=endpoint(phase/.43);
          line(a,b,'#286eab',5);line(a,b,'#acfcff',1.8);
        }
        if(s.wall>=0&&phase>.37)circle(s.point,4+phase*3,'#8cf0ff',false);
      }
      function icon(p,color,symbol){
        circle(p,10,'#0a1720');circle(p,10,color,false);
        ctx.fillStyle=color;ctx.font='bold 15px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(symbol,...map(p));
      }
      if(game.spray.available)icon(game.spray.point,'#ffaee4','S');
      if(game.spray.radius)circle(game.spray.point,k*game.spray.radius,'#ffb3e745');
      if(game.rapid)icon(game.rapid.point,"#ccff45","»");
      if(!game.nuke.blast)icon(game.nuke.point,'#ffbe57','ϟ');
      if(game.freeze.available)icon(game.freeze.point,'#68e8ff','❄');
      if(game.nuke.blast&&game.time-game.nuke.at<.65)for(const a of game.targets)if(a.pop?.arc)line(game.nuke.point,a.point,'#fff6aa',2);
    }
    players.forEach((p,i)=>{
      const tint=i===0?'#c7f87a':'#96eee1',[x,z]=p.point,[dx,dz]=p.aim;
      if(i===selected)circle(p.point,11,'#e0fbd7',false);
      if(!game.garden&&!game.tree&&!game.tide){
        const tip=[x+dx*.94,z+dz*.94];
        line(p.point,tip,tint,1.8);
        for(const sign of [-1,1])line(tip,[x+dx*.69+sign*dz*.14,z+dz*.69-sign*dx*.14],tint,1.6);
      }
      circle(p.point,6.5,tint);
      ctx.fillStyle='#142029';ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(p.trackingId??String(i+1),...map(p.point),12);
    });
  }
  return {draw,fromPointer,hitRadius:()=>13/k};
}
