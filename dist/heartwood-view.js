import {growTree} from './heartwood-mesh.js';
import {treeVertex,treeFragment,screenVertex,lakeFragment,finishFragment} from './heartwood-shaders.js';
import {perspective,project} from './spatial.js';

export function shot(distance,angle,look,aspect,time,charge,releaseSeed,wave,seedAngle=angle){
  const direction=[Math.sin(angle),Math.cos(angle)];
  const near=Math.min(1,Math.max(0,(8-distance)/5));
  const eye=[direction[0]*distance,1.55,direction[1]*distance];
  const fov=2*Math.atan((.452+.15*near)*Math.max(1,1.28/aspect));
  const target=[0,3.34-1.74*near+look,0];
  const {vp,normal,right,up,w,h}=perspective(eye,target,aspect,fov);
  const rise=Math.max(0,Math.min(1,wave/5.2))*(wave>9?charge:1);
  const radius=releaseSeed*1.19*(1-rise*.38);
  const heart=[direction[0]*radius,1.59+rise*4.25+.055*Math.sin(2*time),direction[1]*radius];
  const [x,y,z]=project(vp,heart);
  return {eye,heart,direction,time,charge,releaseSeed,wave,vp,
    right:right.map(v=>v*w/2),up:up.map(v=>v*h/2),forward:normal.map(v=>-v),
    aspect:[aspect,1],seedScreen:[.5+x/2,.5+y/2,z*h]};
}

export function createView(gl,room){
  function program(vertex,fragment){
    const handle=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(handle,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(handle);
    if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle));
    if(room&&fragment===lakeFragment){
      gl.useProgram(handle);
      gl.uniform1i(gl.getUniformLocation(handle,'waterField'),16);
    }
    const locations=new Map();
    return values=>{
      gl.useProgram(handle);
      for(const [key,value] of Object.entries(values)){
        if(!locations.has(key))locations.set(key,gl.getUniformLocation(handle,key));
        const loc=locations.get(key);
        if(loc===null)continue;
        if(value.length===16)gl.uniformMatrix4fv(loc,false,value);
        else if(value.length)gl['uniform'+value.length+'fv'](loc,value);
        else gl.uniform1f(loc,value);
      }
    };
  }
  const tree=program(treeVertex,treeFragment);
  const lake=program(screenVertex,lakeFragment);
  const finish=program(screenVertex,finishFragment);
  const {vertices,indices,pollen}=growTree(room);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  for(const [type,buf] of [[gl.ARRAY_BUFFER,vertices],[gl.ELEMENT_ARRAY_BUFFER,indices]]){
    gl.bindBuffer(type,gl.createBuffer());
    gl.bufferData(type,buf,gl.STATIC_DRAW);
  }
  for(const [id,size,start] of [[0,3,0],[1,3,3],[2,2,6],[3,3,8]]){
    gl.enableVertexAttribArray(id);
    gl.vertexAttribPointer(id,size,gl.FLOAT,false,44,start*4);
  }
  gl.bindVertexArray(null);
  function surface(mip){
    const fb=gl.createFramebuffer(),depth=gl.createRenderbuffer(),texture=gl.createTexture();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    let width,height;
    return {texture,begin(w,h){
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      if(width!==w||height!==h){
        width=w;height=h;
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
        gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Unable to allocate render target');
      }
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    }};
  }
  const buffers=new Map();
  gl.blendFunc(gl.ONE,gl.ONE);
  function drawTree(camera,mirror,pixels,includeTree){
    tree({...camera,mirror,pixels});
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(vao);
    if(includeTree)gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
    if(mirror>0){
      gl.enable(gl.BLEND);gl.depthMask(false);
      gl.drawArrays(gl.POINTS,pollen,vertices.length/11-pollen);
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  }
  return function render(camera,w,h,target=null,includeTree=true,bufferSlot=0){
    if(!buffers.has(bufferSlot))buffers.set(bufferSlot,{reflection:surface(false),frame:surface(true)});
    const {reflection,frame}=buffers.get(bufferSlot);
    reflection.begin(Math.ceil(w/2),Math.ceil(h/2));
    if(includeTree)drawTree(camera,-1,h/2,true);
    frame.begin(w,h);
    gl.bindTexture(gl.TEXTURE_2D,reflection.texture);
    lake(camera);
    gl.drawArrays(gl.TRIANGLES,0,3);
    drawTree(camera,1,h,includeTree);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.bindTexture(gl.TEXTURE_2D,frame.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    finish(camera);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
