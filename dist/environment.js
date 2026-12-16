import {visible,rgb} from './models.js';
import {flatViews,scaleLayout} from './atlas.js';
import {frames,offAxis,sphere,eyeOf,dot,diff} from './spatial.js';
import {studioMeshes,stageVertex,stageFragment,screenVertex,screenFragment} from './stage.js';

function pipeline(gl,v,f){
  const id=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(id,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(id);
  if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(id));
  const u={};
  for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
    const {name}=gl.getActiveUniform(id,i);u[name]=gl.getUniformLocation(id,name);
  }
  return {id,u};
}
function upload(gl,{vertices,indices}){
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  return ()=>{gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);};
}
export function renderer(canvas,room,layout,output=false){
  const gl=canvas.getContext('webgl2',{alpha:!output,antialias:!output,depth:true,powerPreference:'high-performance'});
  if(!gl)return null;
  const stage=pipeline(gl,stageVertex,stageFragment),screen=pipeline(gl,screenVertex,screenFragment);
  const surfaces=frames(room),meshes=studioMeshes().map(mesh=>upload(gl,mesh));
  const quads=surfaces.map(s=>upload(gl,{vertices:s.corners.flat(),indices:[0,1,2,0,2,3]}));
  const target=gl.createFramebuffer(),depth=gl.createRenderbuffer(),texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  let scale,views,signature,passes=0;
  function allocate(request){
    scale=Math.min(request,max/layout.width,max/layout.height);
    const scaled=scaleLayout(layout,scale);
    views=flatViews(room,scaled);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,scaled.width,scaled.height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,scaled.width,scaled.height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer unavailable at this resolution.');
  }
  const buffers=new Map();
  let objects=[];
  function prepare(scene){
    objects=scene?visible(scene):[];
    const used=new Set(objects.map(o=>o.mesh));
    for(const [mesh,b] of buffers)if(!used.has(mesh)){
      gl.deleteVertexArray(b.vao);gl.deleteBuffer(b.v);gl.deleteBuffer(b.i);buffers.delete(mesh);
    }
    for(const mesh of used)if(!buffers.has(mesh)){
      const b={vao:gl.createVertexArray(),v:gl.createBuffer(),i:gl.createBuffer()};
      gl.bindVertexArray(b.vao);gl.bindBuffer(gl.ARRAY_BUFFER,b.v);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.v),gl.STATIC_DRAW);
      for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i);}
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.i);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(mesh.idx),gl.STATIC_DRAW);
      buffers.set(mesh,b);
    }
  }
  function scene(state,eye,vp,view){
    const {u,id}=stage;
    gl.useProgram(id);
    gl.uniform3fv(u.eye,eye);
    gl.uniformMatrix4fv(u.vp,false,vp);
    gl.uniform4f(u.ball,...(state.scene?.hideBall?[500,500,500]:sphere(room,state)),state.radius);
    const a=state.light*Math.PI/180;
    gl.uniform3f(u.lightDir,.8*Math.sin(a),.6,.8*Math.cos(a));
    gl.uniform1f(u.base,state.seam===3?-1.95:-.015);
    gl.uniform1f(u.roughness,state.roughness);gl.uniform1f(u.metal,state.metal);
    gl.uniform1f(u.exposure,2**state.ev);
    if(view&&state.pattern){
      const s=surfaces[view.panel];
      gl.uniform2f(u.axisScale,Math.abs(s.right[0]),view.panel===4?1:Math.abs(s.right[2]));
      gl.uniform1i(u.kind,3);gl.uniform1i(u.pattern,state.pattern);
      gl.uniform1i(u.panel,view.panel);gl.uniform2f(u.span,s.w,s.h);
      gl.uniformMatrix4fv(u.flatVP,false,view.vp);
      quads[view.panel]();return;
    }
    for(const {mesh,o,world,n} of objects){
      gl.uniform1i(u.kind,4);gl.uniformMatrix4fv(u.model,false,world);gl.uniformMatrix3fv(u.normals,false,n);
      gl.uniform3fv(u.paint,rgb(o.color));gl.uniform1f(u.roughness,o.rough);gl.uniform1f(u.metal,o.metal);gl.uniform1f(u.glow,o.glow);
      gl.bindVertexArray(buffers.get(mesh).vao);gl.drawElements(gl.TRIANGLES,mesh.idx.length,gl.UNSIGNED_INT,0);
    }
    gl.uniform1f(u.roughness,state.roughness);gl.uniform1f(u.metal,state.metal);
    for(const kind of state.scene?.hideBall?[0,1]:[2,0,1]){gl.uniform1i(u.kind,kind);meshes[kind]();}
  }
  function bake(state){
    const key=JSON.stringify({...state,scene:state.scene?.revision});
    if(signature===key)return;
    prepare(state.scene);
    if(!views||scale!==Math.min(state.scale,max/layout.width,max/layout.height))allocate(state.scale);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const eye=eyeOf(state);
    for(const view of views){
      gl.viewport(...view.viewport);
      scene(state,eye,state.pattern?view.vp:offAxis(surfaces[view.panel],eye),view);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,texture);
    signature=key;passes++;
  }
  let marker;
  function panel(view,vp=view.vp,people=[]){
    const {u,id}=screen;
    gl.useProgram(id);
    const count=view.panel===4?Math.min(20,people.length):0;
    gl.uniform3f(u.spot,marker.x,marker.z,view.panel===4?marker.spot:0);
    gl.uniform1i(u.count,count);
    if(count)gl.uniform2fv(u['visitor[0]'],people.slice(0,count).flatMap(p=>p.point));
    gl.uniform4fv(u.region,view.viewport);
    gl.uniformMatrix4fv(u.flatVP,false,view.vp);gl.uniformMatrix4fv(u.vp,false,vp);
    quads[view.panel]();
  }
  const outputViews=flatViews(room,layout);
  function draw(state,camera,mode,rects=[],people=[]){
    marker=state;gl.enable(gl.DEPTH_TEST);bake(state);
    gl.clearColor(0,0,0,output?1:0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(output){
      for(const [i,v] of outputViews.entries()){
        gl.viewport(...v.viewport);panel(views[i],views[i].vp,people);
      }
      return;
    }
    const viewport=r=>gl.viewport(r.x,canvas.height-r.y-r.h,r.w,r.h);
    viewport(rects[0]);
    if(mode==='World')scene(state,camera.eye,camera.vp);
    else if(typeof mode==='number')panel(views[mode]);
    else for(const v of views){
      const s=surfaces[v.panel];
      if(dot(diff(camera.eye,s.origin),s.normal)>0)panel(v,camera.vp);
    }
    gl.disable(gl.DEPTH_TEST);
    for(let i=1;i<rects.length;i++){viewport(rects[i]);panel(views[i-1]);}
  }
  // Read timers asynchronously. Only sample again when the driver has
  // returned the last query, without a blocking readback from the GPU.
  const timer=!output&&gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let pending=null;
  function measured(...args){
    if(!timer||pending)return draw(...args);
    pending=gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT,pending);
    try{draw(...args);}finally{
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      const built=passes;
      function poll(){
        if(gl.isContextLost())return;
        if(!gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE)){requestAnimationFrame(poll);return;}
        if(!gl.getParameter(timer.GPU_DISJOINT_EXT)&&built===passes)
          api.onTime?.(gl.getQueryParameter(pending,gl.QUERY_RESULT)/1e6);
        gl.deleteQuery(pending);pending=null;
      }
      requestAnimationFrame(poll);
    }
  }
  const api={draw:measured,engine:'WebGL 2',get scale(){return scale;},get passes(){return passes;}};
  return api;
}
