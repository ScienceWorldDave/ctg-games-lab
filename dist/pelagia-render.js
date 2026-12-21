import {cofferRig} from './pelagia-coffer.js';
import {frames,offAxis,diff,dot,referenceLayout} from './spatial.js';
import {manta,pilchard,reefs,seabed,scallop} from './pelagia-mesh.js';
import {schools} from './pelagia-school.js';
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
export function pelagiaProjection(gl,room,program,layout){
  const eye=[room.center[0],1.54,room.center[1]];
  const cameras=frames(room).map(frame=>{
    const {corners:[a,b,c,d]}=frame;
    const mesh=upload({vertices:new Float32Array([a,b,c,d].flat()),indices:new Uint32Array([0,1,2,0,2,3])},[3]);
    return {frame,mesh,vp:offAxis(frame,eye,.08,120)};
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
  function draw(mesh){
    gl.bindVertexArray(mesh.vao);gl.drawElements(gl.TRIANGLES,mesh.n,gl.UNSIGNED_INT,0);
  }
  const floor=upload(seabed(room.center)),shell=upload(scallop(room.center));
  const ray=upload(manta()),wave=upload(field(),[2]);
  const colonies=reefs(room.center).map(p=>({mesh:upload(p),center:p.center,radius:p.radius}));
  for(const cam of cameras)cam.reefs=colonies.filter(p=>visible(p,cam.vp));
  const fish=upload(pilchard()),instances=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,instances);
  gl.bufferData(gl.ARRAY_BUFFER,3200*32,gl.DYNAMIC_DRAW);
  for(let i=4;i<=5;i++){
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,16*(i-4));gl.vertexAttribDivisor(i,1);
  }
  const biases=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,biases);gl.bufferData(gl.ARRAY_BUFFER,3200*4,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,1,gl.FLOAT,false,4,0);gl.vertexAttribDivisor(6,1);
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
  function fullscreen(){gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);}
  function axes(u,s){
    gl.uniform3fv(u.corner,s.origin);
    gl.uniform3fv(u.across,s.right.map(a=>a*s.w));
    gl.uniform3fv(u.rise,s.up.map(a=>a*s.h));
  }
  const buildCoffer=cofferRig(room);
  let previousScale,coffer;
  return function project(game,players,settings,view,drawPeople,profile){
    const {flat,w,h,eye:observer,vp,world}=view;
    renderEye=world?.eye??eye;
    frameTime=game.time;
    const scale=flat?(settings.pelagiaNative===0?.5:1):.62;
    const size=world?w+'x'+h:scale;
    if(previousScale!==size){release();previousScale=size;}
    let phase=profile?.cpu.now();
    const batch=buildCoffer(game);
    profile?.cpu.end('cofferMesh',phase);
    profile?.timer.begin('gpuUpload');
    phase=profile?.cpu.now();
    if(!coffer){
      coffer=upload(batch);
      const rest=gl.createBuffer();
      coffer.buffers.push(rest);
      gl.bindBuffer(gl.ARRAY_BUFFER,rest);
      gl.bufferData(gl.ARRAY_BUFFER,batch.capacity[2],gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(7);gl.vertexAttribPointer(7,3,gl.FLOAT,false,12,0);
    }
    gl.bindVertexArray(coffer.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,coffer.buffers[0]);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,batch.vertices);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,batch.indices);
    gl.bindBuffer(gl.ARRAY_BUFFER,coffer.buffers[2]);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,batch.rest);
    coffer.n=batch.opaque;
    profile?.cpu.end('upload',phase);profile?.timer.end();phase=profile?.cpu.now();
    const {data,count,overhead}=updateFish(game);
    profile?.cpu.end('fishPoses',phase);profile?.timer.begin('gpuUpload');phase=profile?.cpu.now();
    gl.bindBuffer(gl.ARRAY_BUFFER,biases);gl.bufferSubData(gl.ARRAY_BUFFER,0,overhead,0,count);
    gl.bindBuffer(gl.ARRAY_BUFFER,instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,count*8);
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
    const eddies=new Float32Array(80);
    const {currents,pass}=game.tide;
    currents.forEach((c,i)=>eddies.set([...c.p,c.fade*(c.shy?0:1),c.link],4*i));
    function objects(cam){
      const u=use(cam?'shaded':'depth',cam?.vp);
      gl.uniform1i(u.depthOnly,cam?0:1);
      if(cam){
        gl.uniform1f(u.flush,batch.pose.flush);
        gl.uniform1f(u.buried,batch.pose.fish.buried);
        gl.uniform1i(u.galleryView,world?0:1);
        gl.uniform1i(u.visitors,currents.length);gl.uniform4fv(u.eddy,eddies);
        if(pass)gl.uniform4f(u.dance,...pass.focus,game.tide.pearl,Math.min(1,(game.time-pass.time)*.63,(pass.time+pass.duration-game.time)*.46));
        else gl.uniform4f(u.dance,0,0,game.tide.pearl,0);
        sample(u.shade,sun.depth,4);sample(u.flux,flux.rgb,3);
        sample(u.sand,maps[0],0);sample(u.rock,maps[1],1);sample(u.skin,maps[2],2);
      }
      for(const a of game.tide.rays){
        gl.uniform4f(u.animal,...a.p,a.size);gl.uniform4f(u.pose,a.yaw,a.pitch,a.bank,a.phase);
        draw(ray);
      }
      gl.bindVertexArray(fish.vao);gl.drawElementsInstanced(gl.TRIANGLES,fish.n,gl.UNSIGNED_INT,0,count);
      for(const p of cam?cam.reefs:colonies)draw(p.mesh);
      draw(coffer);
      if(!cam||world||cam.frame.panel===4)draw(shell);
      if(cam)draw(floor);
      const air=batch.indices.length-batch.opaque;
      if(cam&&air){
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
      const ref=world?null:referenceLayout.surfaces.find(v=>v.panel===s.panel);
      const width=world?w:Math.round((rect?.viewport[2]??ref.w)*scale);
      const height=world?h:Math.round((rect?.viewport[3]??ref.h)*scale);
      const name=rect?'gpu'+referenceLayout.surfaces.find(v=>v.panel===s.panel).name.replace('CTG_',''):'gpuView';
      profile?.timer.begin(name);
      const {scene,lit,bloom}=buffers(width,height);
      select(scene);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      let u=use('sky');axes(u,s);sample(u.flux,flux.rgb,3);fullscreen();
      gl.enable(gl.DEPTH_TEST);objects(cam);
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      use('dust',cam.vp);gl.bindVertexArray(null);gl.drawArrays(gl.POINTS,0,12500);
      gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
      resolve(scene);
      select(lit);u=use('fog');
      // Thin the water for wide overviews so the reef remains visible.
      gl.uniform1f(u.waterScale,world?Math.min(1,6/world.radius):1);
      axes(u,s);sample(u.flux,flux.rgb,3);
      sample(u.source,scene.rgb,0);sample(u.depth,scene.depth,1);gl.uniform3fv(u.forward,s.normal.map(k=>-k));fullscreen();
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
        gl.uniform3fv(u.uAxis,s.right.map(a=>a/s.w));gl.uniform3fv(u.vAxis,s.up.map(a=>a/s.h));
      }
      sample(u.source,lit.rgb,0);sample(u.halo,bloom[1].rgb,1);sample(u.haze,bloom[3].rgb,2);
      if(world)fullscreen();else draw(cam.mesh);
      profile?.timer.end();
    }
    if(!world&&!flat&&!game.tide.hidePeople)drawPeople(players,vp);
    gl.activeTexture(gl.TEXTURE0);
  };
}
