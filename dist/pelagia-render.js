import {heroSkins} from './hero-skins.js';
import {turtleChart,sharkChart,planarUV,heroes} from './hero-design.js';
import {turtlePose} from './pelagia-turtle-route.js';
import {seaTurtle,turtleRig} from './pelagia-turtle.js';
import {crab,crabShelters} from './pelagia-crabs.js';
import {whaleShark,whaleSpine,whalePass,whalePaint,whaleRadius} from './pelagia-whale.js';
import {schoolMesh,extent} from './school-design.js';
import {skinLibrary} from './school-skins.js';
import {cofferRig} from './pelagia-coffer.js';
import {frames,offAxis,diff,dot,referenceLayout} from './spatial.js';
import {manta,pilchard,reefs,seabed,scallop} from './pelagia-mesh.js';
import {treasureSite,shut,returnAt} from './pelagia-treasure.js';
import {schools,maxNear,deepCount} from './pelagia-school.js';
import * as S from './pelagia-shaders.js';

function field(){
  const v=[],idx=[],n=256;
  for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
    v.push(i/n*1.25-.125,j/n*1.25-.125);
    const a=i*(n+1)+j;
    if(i<n&&j<n)idx.push(a,a+1,a+n+1,a+n+1,a+1,a+n+2);
  }
  return {vertices:new Float32Array(v),indices:new Uint32Array(idx)};
}
function visible({center,radius},mat){
  const [x,y,z]=center;
  for(const i of [0,1,2])for(const s of [1,-1]){
    const a=mat[3]+s*mat[i],b=mat[7]+s*mat[i+4],c=mat[11]+s*mat[i+8];
    if(x*a+y*b+z*c+mat[15]+s*mat[i+12]<-radius*Math.hypot(a,b,c))return false;
  }
  return true;
}
// Conservative sphere test in world metres. Precompute once per fixed
// off-axis camera. Keep both copies of any animal that can touch a seam.
export function frustum(mat){
  const planes=[];
  for(let i=0;i<3;i++)for(const s of [1,-1]){
    const a=mat[3]+s*mat[i],b=mat[7]+s*mat[i+4],c=mat[11]+s*mat[i+8];
    const len=Math.hypot(a,b,c);
    planes.push(a/len,b/len,c/len,(mat[15]+s*mat[i+12])/len);
  }
  const contains=(x,y,z,r)=>{
    for(let i=0;i<24;i+=4)if(planes[i]*x+planes[i+1]*y+planes[i+2]*z+planes[i+3]<-r)return false;
    return true;
  };
  contains.mask=(x,y,z,r)=>{
    let flags=0;
    for(let i=0;i<24;i+=4)if(planes[i]*x+planes[i+1]*y+planes[i+2]*z+planes[i+3]<-r)flags|=1<<(i/4);
    return flags;
  };
  return contains;
}

// Exclude only triangles whose three vertices stay beyond the same
// clip plane. This also retains big triangles spanning the entire floor.
export function viewIndices({vertices:v,indices:ids},contains){
  const flags=new Uint8Array(v.length/10);
  for(let i=0;i<v.length;i+=10){
    const sway=v[i+9]===8?.23*v[i+7]*v[i+7]:0;
    flags[i/10]=contains.mask(v[i],v[i+1],v[i+2],sway+.002);
  }
  const keep=new Uint32Array(ids.length);
  let n=0;
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2];
    if(flags[a]&flags[b]&flags[c])continue;
    keep[n++]=a;keep[n++]=b;keep[n++]=c;
  }
  return keep.subarray(0,n);
}
export function pelagiaProjection(gl,room,program,layout){
  const eye=[room.center[0],1.54,room.center[1]];
  const cameras=frames(room).map(frame=>{
    const {corners:[a,b,c,d]}=frame;
    const mesh=upload({vertices:new Float32Array([a,b,c,d].flat()),indices:new Uint32Array([0,1,2,0,2,3])},[3]);
    const vp=offAxis(frame,eye,.08,120);
    const ref=referenceLayout.surfaces.find(v=>v.panel===frame.panel);
    return {frame,mesh,vp,contains:frustum(vp),ref,name:'gpu'+ref.name.replace('CTG_',''),
      across:frame.right.map(v=>v*frame.w),rise:frame.up.map(v=>v*frame.h),
      forward:frame.normal.map(v=>-v),uAxis:frame.right.map(v=>v/frame.w),vAxis:frame.up.map(v=>v/frame.h)};
  });
  const updateFish=schools(room);
  const hdr=!!gl.getExtension('EXT_color_buffer_float');
  const programs={};
  for(const [name,vs,fs] of [
    ['light',S.fluxVS,S.fluxFS],['sky',S.plane,S.sky],['shaded',S.creatures,S.material],['depth',S.creatures,S.shadow],
    ['dust',S.motes,S.dust],['fog',S.plane,S.scatter],['reduce',S.plane,S.reduce],['display',S.screen,S.develop],
    ['worldDisplay',S.plane,S.develop]
  ]){
    const p=program(gl,vs,fs);
    const u={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const k=gl.getActiveUniform(p,i).name;
      u[k.replace('[0]','')]=gl.getUniformLocation(p,k);
    }
    programs[name]={p,u};
  }
  let paddle;
  let frameTime=0,renderEye=eye;
  function use(name,matrix){
    const {p,u}=programs[name];gl.useProgram(p);
    if(u.t)gl.uniform1f(u.t,frameTime);
    if(u.eye)gl.uniform3fv(u.eye,renderEye);
    if(u.center)gl.uniform2fv(u.center,room.center);
    if(matrix&&u.vp)gl.uniformMatrix4fv(u.vp,false,matrix);
    return u;
  }
  function upload({vertices,indices,capacity},sizes=[3,3,3,1]){
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffers=[];
    for(const [target,bytes] of [[gl.ARRAY_BUFFER,vertices],[gl.ELEMENT_ARRAY_BUFFER,indices]]){
      const buffer=gl.createBuffer();
      gl.bindBuffer(target,buffer);
      if(capacity)gl.bufferData(target,capacity[buffers.length],gl.DYNAMIC_DRAW);
      else gl.bufferData(target,bytes,gl.STATIC_DRAW);
      buffers.push(buffer);
    }
    const stride=sizes.reduce((a,b)=>a+b,0)*4;
    let off=0;
    sizes.forEach((size,i)=>{
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride,off);off+=size*4;
    });
    return {vao,n:indices.length,buffers};
  }
  let stats;
  function draw(mesh){
    if(stats){stats.calls++;stats.triangles+=mesh.n/3;}
    gl.bindVertexArray(mesh.vao);gl.drawElements(gl.TRIANGLES,mesh.n,gl.UNSIGNED_INT,0);
  }
  function sharedGeometry(mesh,indices){
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffers[0]);
    for(let i=0;i<4;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
    return vao;
  }
  function perView(mesh,source,cam){
    if(!layout)return mesh;
    const ids=viewIndices(source,cam.contains);
    if(!ids.length)return null;
    if(ids.length>.95*mesh.n)return mesh;
    const vao=sharedGeometry(mesh,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ids,gl.STATIC_DRAW);
    return {vao,n:ids.length};
  }
  const ground=seabed(room.center),floor=upload(ground),shell=upload(scallop(room.center));
  const designs=heroSkins(gl);
  function heroMesh(id,source){
    const mesh=upload(source),uv=source.uv??planarUV(id,source.vertices,10);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,uv,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(8);gl.vertexAttribPointer(8,2,gl.FLOAT,false,8,0);
    return mesh;
  }
  const swimmer=heroMesh('shark',whaleShark(false,sharkChart())),crawler=upload(crab());
  const turtle=heroMesh('turtle',seaTurtle(false,turtleChart()));
  const ray=heroMesh('ray',manta()),wave=upload(field(),[2]);
  for(const cam of cameras){
    cam.reefs=[];
    cam.ground=perView(floor,ground,cam);
  }
  const colonies=reefs(room.center).concat(crabShelters(room)).map(p=>{
    const mesh=upload(p);
    for(const cam of cameras)if(visible(p,cam.vp)){
      const part=perView(mesh,p,cam);
      if(part)cam.reefs.push({mesh:part});
    }
    return {mesh,center:p.center,radius:p.radius};
  });
  const sourceFish=schoolMesh(pilchard()),fish=upload(sourceFish),capacity=maxNear+deepCount;
  const skins=skinLibrary(gl),extra=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,extra);gl.bufferData(gl.ARRAY_BUFFER,sourceFish.extra,gl.STATIC_DRAW);
  const layers=new Uint8Array(capacity),gates=new Int8Array(capacity).fill(-1),bounds=new Float32Array(capacity).fill(1);
  // One full instanced batch for shadows and free orbit. Fixed cameras
  // share the same geometry buffers, with persistent compact instance lists.
  function list(vao){
    if(!vao)vao=sharedGeometry(fish,fish.buffers[1]);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,extra);
    for(const [i,size,offset] of [[8,2,0],[9,4,8]]){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,24,offset);
    }
    const buffer=gl.createBuffer(),packed=new Float32Array(capacity*10);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,packed.byteLength,gl.DYNAMIC_DRAW);
    for(let i=4;i<=6;i++){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===6?1:4,gl.FLOAT,false,40,16*(i-4));gl.vertexAttribDivisor(i,1);
    }
    gl.enableVertexAttribArray(10);gl.vertexAttribPointer(10,1,gl.FLOAT,false,40,36);gl.vertexAttribDivisor(10,1);
    return {vao,buffer,packed,n:0};
  }
  const full=list(fish.vao);
  const {anchor}=treasureSite(room);
  for(const cam of cameras){
    cam.batch=list();cam.batch.panel=cam.frame.panel;
    cam.chest=cam.contains(anchor[0],anchor[1]+1.4,anchor[2],3.5);
  }
  const radii=new Float32Array(capacity);
  function pack(batch,contains,data,count,overhead){
    const out=batch.packed;
    let n=0;
    for(let i=0;i<count;i++){
      const k=i*8;
      if(contains&&gates[i]>=0&&batch.panel!==gates[i])continue;
      if(contains&&!contains(data[k],data[k+1],data[k+2],radii[i]))continue;
      for(let j=0;j<8;j++)out[n++]=data[k+j];
      out[n++]=overhead[i];out[n++]=layers[i];
    }
    batch.n=n/10;
  }
  function send(batch){
    if(!batch.n)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,batch.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,batch.packed,0,batch.n*10);
    if(stats)stats.bytes+=batch.n*40;
  }
  const T=gl.TEXTURE_2D,F=gl.FRAMEBUFFER;
  const colorFormat=hdr?gl.RGBA16F:gl.RGBA8;
  // Choose the highest common sample count up to 4, including HDR and depth.
  // The canvas context's antialias flag does not affect offscreen targets.
  function sampleCount(format,withDepth){
    const supported=f=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,f,gl.SAMPLES)||[]);
    const colors=supported(format),depth=withDepth?supported(gl.DEPTH_COMPONENT24):colors;
    return [4,2].find(n=>colors.includes(n)&&depth.includes(n))||0;
  }
  const sceneSamples=sampleCount(colorFormat,true),fluxSamples=sampleCount(gl.RGBA8,false);
  gl.canvas.dataset.pelagiaMsaa=String(sceneSamples);
  gl.canvas.dataset.pelagiaCausticMsaa=String(fluxSamples);
  function bind(tex,unit=0){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(T,tex);
  }
  function sample(loc,tex,unit){
    bind(tex,unit);gl.uniform1i(loc,unit);
  }
  function texture(filter,wrap=gl.CLAMP_TO_EDGE){
    const tex=gl.createTexture();bind(tex);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(T,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(T,gl.TEXTURE_WRAP_T,wrap);
    return tex;
  }
  const whaleSkin=texture(gl.LINEAR);
  {
    const {width,height,bytes}=whalePaint();
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(T,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,bytes);
    gl.generateMipmap(T);
  }
  let ready=0;
  const maps=['reefsand','reefrock','pelagicskin'].map((name,i)=>{
    const tex=texture(gl.LINEAR,gl.MIRRORED_REPEAT);
    gl.texImage2D(T,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([[223,210,191,255],[127,89,73,255],[28,38,51,255]][i]));
    const im=new Image();
    im.onload=()=>{
      bind(tex);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
      gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      const ext=gl.getExtension('EXT_texture_filter_anisotropic');
      if(ext)gl.texParameterf(T,ext.TEXTURE_MAX_ANISOTROPY_EXT,4);
      ready++;gl.canvas.dataset.pelagiaMaps=String(ready);
    };
    im.onerror=()=>console.error('Missing Pelagia texture',name);
    im.src=new URL('maps/'+name+'.webp',import.meta.url);
    return tex;
  });
  function target(w,h,mode='color',samples=0){
    const fbo=gl.createFramebuffer();gl.bindFramebuffer(F,fbo);
    let rgb,depth;
    if(mode!=='shadow'){
      rgb=texture(gl.LINEAR,mode==='flux'?gl.REPEAT:gl.CLAMP_TO_EDGE);
      gl.texStorage2D(T,mode==='flux'?Math.floor(Math.log2(w))+1:1,mode==='flux'?gl.RGBA8:colorFormat,w,h);
      gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,rgb,0);
    }else{gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);}
    if(mode==='scene'||mode==='shadow'){
      depth=texture(mode==='scene'?gl.NEAREST:gl.LINEAR);
      gl.texStorage2D(T,1,gl.DEPTH_COMPONENT24,w,h);
      if(mode==='shadow')gl.texParameteri(T,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
      gl.framebufferTexture2D(F,gl.DEPTH_ATTACHMENT,T,depth,0);
    }
    if(gl.checkFramebufferStatus(F)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Pelagia framebuffer '+mode+' failed');
    const buf={fbo,rgb,depth,w,h};
    if(samples){
      const ms=gl.createFramebuffer(),attachments=[];
      gl.bindFramebuffer(F,ms);
      function attachment(point,format){
        const rb=gl.createRenderbuffer();
        attachments.push(rb);
        gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,w,h);
        gl.framebufferRenderbuffer(F,point,gl.RENDERBUFFER,rb);
      }
      attachment(gl.COLOR_ATTACHMENT0,mode==='flux'?gl.RGBA8:colorFormat);
      if(depth)attachment(gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24);
      if(gl.checkFramebufferStatus(F)===gl.FRAMEBUFFER_COMPLETE){
        buf.ms=ms;buf.attachments=attachments;
      }else{
        // Keep the original single-sample target if allocation is unsupported.
        gl.deleteFramebuffer(ms);attachments.forEach(rb=>gl.deleteRenderbuffer(rb));
        gl.canvas.dataset[mode==='flux'?'pelagiaCausticMsaa':'pelagiaMsaa']='0';
      }
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    }
    return buf;
  }
  function select(buf){gl.bindFramebuffer(F,buf.ms??buf.fbo);gl.viewport(0,0,buf.w,buf.h);}
  // Resolve HDR coverage and depth before fog, bloom or texture sampling.
  function resolve(buf){
    if(!buf.ms)return;
    if(stats)stats.resolves++;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,buf.ms);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,buf.fbo);
    gl.blitFramebuffer(0,0,buf.w,buf.h,0,0,buf.w,buf.h,
      gl.COLOR_BUFFER_BIT|(buf.depth?gl.DEPTH_BUFFER_BIT:0),gl.NEAREST);
    gl.bindFramebuffer(F,buf.fbo);
  }
  const flux=target(1024,1024,'flux',fluxSamples),sz=layout?3072:1536,sun=target(sz,sz,'shadow');
  const cache=new Map();
  function buffers(w,h){
    const key=w+'x'+h;
    if(!cache.has(key)){
      const scene=target(w,h,'scene',sceneSamples),lit=target(w,h);
      const bloom=[2,4,8,16].map(s=>target(Math.ceil(w/s),Math.ceil(h/s)));
      cache.set(key,{scene,lit,bloom});
    }
    return cache.get(key);
  }
  function release(){
    for(const {scene,lit,bloom} of cache.values())for(const b of [scene,lit,...bloom]){
      gl.deleteFramebuffer(b.fbo);gl.deleteTexture(b.rgb);if(b.depth)gl.deleteTexture(b.depth);
      if(b.ms){gl.deleteFramebuffer(b.ms);b.attachments.forEach(rb=>gl.deleteRenderbuffer(rb));}
    }
    cache.clear();
  }
  function fullscreen(){if(stats){stats.calls++;stats.triangles++;}gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);}
  function axes(u,s,cam){
    gl.uniform3fv(u.corner,s.origin);
    gl.uniform3fv(u.across,cam.across??s.right.map(a=>a*s.w));
    gl.uniform3fv(u.rise,cam.rise??s.up.map(a=>a*s.h));
  }
  const buildCoffer=cofferRig(room);
  const eddies=new Float32Array(80);
  let previousScale,coffer,cached;
  return function project(game,players,settings,view,drawPeople,profile){
    const {flat,w,h,eye:observer,vp,world}=view;
    renderEye=world?.eye??eye;
    frameTime=game.time;
    const scale=flat?(settings.pelagiaNative===0?.5:1):.62;
    const size=world?w+'x'+h:scale;
    if(previousScale!==size){release();previousScale=size;}
    let phase=profile?.cpu.now();
    stats=profile?.draws;
    const age=game.tide.treasure.age,resting=age<0;
    // Between the lid closing and the flounder returning there are no
    // moving parts. Never reuse the buried flounder for this empty interval.
    const still=resting||(age>=shut&&age<returnAt);
    const changed=!still||!cached||resting!==(cached.pose.age<0);
    const batch=changed?buildCoffer(game,resting):cached;
    cached=still?batch:null;
    profile?.cpu.end('cofferMesh',phase);
    if(changed)profile?.timer.begin('gpuUpload');
    phase=profile?.cpu.now();
    if(!coffer){
      coffer=upload(batch);
      const rest=gl.createBuffer();
      coffer.buffers.push(rest);
      gl.bindBuffer(gl.ARRAY_BUFFER,rest);
      gl.bufferData(gl.ARRAY_BUFFER,batch.capacity[2],gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(7);gl.vertexAttribPointer(7,3,gl.FLOAT,false,12,0);
    }
    if(changed){
      gl.bindVertexArray(coffer.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,coffer.buffers[0]);
      // A new bubble can change the tail of the index and rest buffers.
      // Reuse everything in front of it, including the octopus topology.
      const {vertexStart,indexStart,restStart}=batch;
      gl.bufferSubData(gl.ARRAY_BUFFER,vertexStart*4,batch.vertices,vertexStart);
      if(batch.dirty){
        gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,indexStart*4,batch.indices,indexStart);
        gl.bindBuffer(gl.ARRAY_BUFFER,coffer.buffers[2]);
        gl.bufferSubData(gl.ARRAY_BUFFER,restStart*4,batch.rest,restStart);
        if(stats)stats.bytes+=batch.indices.byteLength+batch.rest.byteLength-4*(indexStart+restStart);
      }
      coffer.n=batch.opaque;
      if(stats)stats.bytes+=batch.vertices.byteLength-4*vertexStart;
    }
    profile?.cpu.end('upload',phase);profile?.timer.end();phase=profile?.cpu.now();
    const {data,count,overhead}=updateFish(game);
    const groups=game.tide.schools;
    skins.update(groups);
    layers.fill(0,deepCount);bounds.fill(1,deepCount);gates.fill(-1,deepCount);
    for(const g of groups||[])if(g.slot){
      const a=deepCount+g.start,b=a+g.count;
      layers.fill(g.slot,a,b);bounds.fill(Math.max(1,extent(g.style)),a,b);
    }
    const mask=game.tide.gates;
    if(mask)for(let j=0;j<mask.length;j+=2)gates[deepCount+mask[j]]=mask[j+1];
    pack(full,null,data,count,overhead);
    if(!world){
      for(let i=0;i<count;i++){
        const k=i*8,r=data[k+3]*bounds[i]; // wave-deformed pilchard fits inside one body length
        const x=data[k]-eye[0],z=data[k+2]-eye[2];
        // Include the shader's height-dependent overhead projection shear.
        radii[i]=overhead[i]?r*(1+overhead[i]*(Math.sqrt(x*x+z*z)+r)/(eye[1]-data[k+1])):r;
      }
      for(const cam of cameras)pack(cam.batch,cam.contains,data,count,overhead);
    }
    profile?.cpu.end('fishPoses',phase);profile?.timer.begin('gpuUpload');phase=profile?.cpu.now();
    send(full);
    if(!world)for(const cam of cameras)send(cam.batch);
    profile?.cpu.end('upload',phase);
    profile?.timer.end();
    profile?.timer.begin('gpuCaustics');
    gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,1);
    select(flux);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);use('light');draw(wave);
    gl.disable(gl.BLEND);resolve(flux);bind(flux.rgb);
    gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    profile?.timer.end();
    const guests=game.tide.heroes;
    const whale=guests?.shark?guests.shark.pose:whalePass(room.center,frameTime);
    const green=guests?.turtle?guests.turtle.pose:turtlePose(room.center,frameTime);
    const spine=whale&&(whale.spine??whaleSpine(whale.phase));
    if(green)paddle=turtleRig(green.phase,green.bank,paddle);
    const paint={};
    if(guests)for(const {id,controls} of heroes){
      const guest=guests[id],handle=designs.get(guest);
      if(handle)paint[id]={handle,values:controls.map(c=>guest.style[c.key])};
    }
    const {currents,pass}=game.tide;
    for(let i=0;i<currents.length;i++){
      const c=currents[i],k=i*4;
      eddies[k]=c.p[0];eddies[k+1]=c.p[1];eddies[k+2]=c.shy?0:c.fade;eddies[k+3]=c.link;
    }
    const split=profile?.detail?profile.timer:null;
    function segment(name,phase){
      if(split){split.end();split.begin(name,phase);}
    }
    const restCos=resting?Math.cos(batch.pose.fish.yaw):0,restSin=resting?Math.sin(batch.pose.fish.yaw):0;
    function objects(cam,name){
      const u=use(cam?'shaded':'depth',cam?.vp);
      gl.uniform1i(u.depthOnly,cam?0:1);skins.uniforms(u);
      gl.uniform2f(u.restingYaw,restCos,restSin);
      if(cam){
        gl.uniform1f(u.flush,batch.pose.flush);
        gl.uniform1f(u.buried,batch.pose.fish.buried);
        gl.uniform1i(u.galleryView,world?0:1);
        gl.uniform1i(u.visitors,currents.length);gl.uniform4fv(u.eddy,eddies);
        if(pass)gl.uniform4f(u.dance,...pass.focus,game.tide.pearl,Math.min(1,(game.time-pass.time)*.63,(pass.time+pass.duration-game.time)*.46));
        else gl.uniform4f(u.dance,0,0,game.tide.pearl,0);
        sample(u.whaleSkin,whaleSkin,6);
        sample(u.shade,sun.depth,4);sample(u.flux,flux.rgb,3);
        sample(u.sand,maps[0],0);sample(u.rock,maps[1],1);sample(u.skin,maps[2],2);
      }
      function costume(id){
        const guest=guests?.[id],ink=paint[id];
        if(guest?.pose?.gate>=0&&cam?.contains&&cam.frame.panel!==guest.pose.gate)return false;
        if(ink){
          gl.uniform3fv(u.heroShape,ink.values);
          if(cam)sample(u.heroPaint,ink.handle,7);
        }else gl.uniform3f(u.heroShape,0,0,0);
        if(cam)gl.uniform1f(u.heroFade,guest?1-guest.visibility:0);
        return true;
      }
      for(const [index,resident] of game.tide.rays.entries()){
        const a=index&&guests?.ray?guests.ray.pose:resident;
        if(!a||!costume(index?'ray':null))continue;
        const size=index&&guests?.ray?.id?1:a.size;
        if(cam?.contains&&!cam.contains(...a.p,6*size))continue;
        gl.uniform4f(u.animal,...a.p,size);gl.uniform4f(u.pose,a.yaw,a.pitch,a.bank,a.phase);
        draw(ray);
      }
      costume(null);
      // New wildlife never draws into the calibrated floor. World view
      // and the shared shadow pass still see each complete animal.
      if(cam?.frame.panel!==4){
        if(whale&&(!cam?.contains||cam.contains(...whale.p,guests?.shark?9:whaleRadius))&&costume('shark')){
          gl.uniform4f(u.animal,...whale.p,whale.fade??1);
          gl.uniform4f(u.pose,whale.yaw,whale.pitch,whale.bank,whale.phase);
          gl.uniform4fv(u.spine,spine);
          draw(swimmer);
        }
        if(green&&(!cam?.contains||cam.contains(...green.p,guests?.turtle?1.9:1.1))&&costume('turtle')){
          gl.uniform4f(u.animal,...green.p,1);
          gl.uniform4f(u.pose,green.yaw,green.pitch,green.bank,green.phase);
          gl.uniform4fv(u.paddle,paddle);
          draw(turtle);
        }
        costume(null);
        for(const c of game.tide.crabs||[]){
          if(cam?.contains&&!cam.contains(...c.p,1.2*c.size))continue;
          gl.uniform4f(u.animal,...c.p,c.size);
          gl.uniform4f(u.pose,c.yaw,c.phase,c.stride,c.idle);
          gl.uniform3fv(u.crabWave,c.wave??[0,0,0]);
          draw(crawler);
        }
      }
      if(cam)segment(name,'gpuFish');
      const school=cam?.batch??full;
      if(stats&&cam){stats.fish+=school.n;stats.possible+=count;}
      if(school.n){
        gl.bindVertexArray(school.vao);gl.drawElementsInstanced(gl.TRIANGLES,fish.n,gl.UNSIGNED_INT,0,school.n);
        if(stats){stats.calls++;stats.instanced++;stats.triangles+=school.n*fish.n/3;}
      }
      if(cam)segment(name,'gpuOpaque');
      for(const p of cam?cam.reefs:colonies)draw(p.mesh);
      if(!cam?.contains)draw(coffer);
      else{
        // Keep every sand mote and bubble during the active encounter.
        const start=cam.chest?0:batch.chestEnd;
        const end=resting&&!cam.contains(...batch.pose.fish.p,1.5)?batch.chestEnd:coffer.n;
        if(end>start){
          gl.bindVertexArray(coffer.vao);gl.drawElements(gl.TRIANGLES,end-start,gl.UNSIGNED_INT,start*4);
          if(stats){stats.calls++;stats.triangles+=(end-start)/3;}
        }
      }
      if(!cam||world||cam.frame.panel===4)draw(shell);
      if(cam?.ground)draw(cam.ground);
      else if(cam&&world)draw(floor);
      // The screen triangle sits at the far plane. Draw the water surface
      // only in samples still clear after the reef, sand and animals, before
      // any bubbles blend against it. Preserve the depth map for scattering.
      if(cam){
        gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
        const sky=use('sky');axes(sky,cam.frame,cam);sample(sky.flux,flux.rgb,3);fullscreen();
        gl.depthFunc(gl.LESS);gl.depthMask(true);
      }
      const air=batch.indices.length-batch.opaque;
      if(cam)segment(name,'gpuAlpha');
      if(cam&&air){
        gl.useProgram(programs.shaded.p);
        if(stats){stats.calls++;stats.transparent++;stats.triangles+=air/3;}
        // Only the thin reflecting shell contributes. No solid silhouettes
        // in the shadow map or the depth used for water absorption.
        gl.bindVertexArray(coffer.vao);gl.depthMask(false);
        gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.drawElements(gl.TRIANGLES,air,gl.UNSIGNED_INT,batch.opaque*4);
        gl.disable(gl.BLEND);gl.depthMask(true);
      }
    }
    profile?.timer.begin('gpuShadows');
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);select(sun);gl.clear(gl.DEPTH_BUFFER_BIT);
    objects(null);
    gl.bindFramebuffer(F,null);gl.viewport(0,0,w,h);
    if(!flat)gl.clearColor(.023,.048,.068,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    profile?.timer.end();
    const views=world?[{frame:world,vp,reefs:colonies.filter(p=>visible(p,vp))}]:cameras;
    for(const cam of views){
      const s=cam.frame;
      if(!world&&!flat&&s.panel!==4&&dot(diff(observer,s.origin),s.normal)<0)continue;
      const rect=flat?.find(v=>v.panel===s.panel);
      const ref=cam.ref;
      const width=world?w:Math.round((rect?.viewport[2]??ref.w)*scale);
      const height=world?h:Math.round((rect?.viewport[3]??ref.h)*scale);
      const name=rect?cam.name:'gpuView';
      profile?.timer.begin(name,split?'gpuOpaque':undefined);
      const {scene,lit,bloom}=buffers(width,height);
      select(scene);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);objects(cam,name);
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      if(stats){stats.calls++;stats.transparent++;}
      use('dust',cam.vp);gl.bindVertexArray(null);gl.drawArrays(gl.POINTS,0,12500);
      gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
      segment(name,'gpuResolve');
      resolve(scene);
      segment(name,'gpuPost');
      select(lit);let u=use('fog');
      // Thin the water for wide overviews so the reef remains visible.
      gl.uniform1f(u.waterScale,world?Math.min(1,6/world.radius):1);
      axes(u,s,cam);sample(u.flux,flux.rgb,3);
      sample(u.source,scene.rgb,0);sample(u.depth,scene.depth,1);gl.uniform3fv(u.forward,cam.forward??s.normal.map(k=>-k));fullscreen();
      let prev=lit;
      for(const b of bloom){
        select(b);u=use('reduce');sample(u.source,prev.rgb,0);gl.uniform1i(u.first,prev===lit?1:0);
        gl.uniform2f(u.pixel,1/prev.w,1/prev.h);fullscreen();prev=b;
      }
      profile?.timer.end();
      profile?.timer.begin('gpuComposite');
      gl.bindFramebuffer(F,null);
      if(rect)gl.viewport(...rect.viewport);
      else gl.viewport(0,0,w,h);
      if(world)u=use('worldDisplay');
      else{
        if(!rect)gl.enable(gl.DEPTH_TEST);
        u=use('display',rect?.vp??vp);
        gl.uniform3fv(u.origin,s.origin);
        gl.uniform3fv(u.uAxis,cam.uAxis??s.right.map(a=>a/s.w));gl.uniform3fv(u.vAxis,cam.vAxis??s.up.map(a=>a/s.h));
      }
      sample(u.source,lit.rgb,0);sample(u.halo,bloom[1].rgb,1);sample(u.haze,bloom[3].rgb,2);
      if(world)fullscreen();else draw(cam.mesh);
      profile?.timer.end();
    }
    if(!flat&&!game.tide.hidePeople){
      // World is composited by a full-screen pass. Give the figures a
      // fresh depth buffer for self-occlusion and overlapping visitors.
      if(world){gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);}
      drawPeople(players,vp);
    }
    gl.activeTexture(gl.TEXTURE0);
  };
}
