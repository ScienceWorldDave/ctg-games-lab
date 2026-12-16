import {galleryCameras,trigger} from './heartwood-room.js';
import {createView} from './heartwood-view.js';
import {frames,diff,dot} from './spatial.js';
import {MAX_PLAYERS,inside} from './game.js';

// Each disturbance touches only its own patch of water. Split signed slopes
// into positive and negative components for additive blending on RGBA8.
const wakeVertex=`#version 300 es
layout(location=0) in vec4 ripple;
uniform vec2 extent;
out vec2 local;
out float radius,power;
void main(){
  radius=ripple.z;power=ripple.w;
  vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  local=corner*(radius+.24);
  gl_Position=vec4(((ripple.xy+local)/extent*2.-1.)*vec2(1.,-1.),0.,1.);
}`;
const wakeFragment=`#version 300 es
precision highp float;
in vec2 local;
in float radius,power;
out vec4 slopes;
void main(){
  float d=length(local),x=d-radius;
  float crest=sin(35.*x+.84)*exp(-abs(x)*9.5)*(1.-smoothstep(.12,.23,x));
  vec2 n=local/max(.045,d)*power*crest;
  slopes=vec4(max(n,0.),max(-n,0.));
}`;

function createWake(gl,program,room){
  const material=program(gl,wakeVertex,wakeFragment);
  const vao=gl.createVertexArray(),instances=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,instances);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.vertexAttribDivisor(0,1);
  gl.bindVertexArray(null);
  gl.useProgram(material);
  gl.uniform2fv(gl.getUniformLocation(material,'extent'),room.extent);
  const target=gl.createFramebuffer(),texture=gl.createTexture();
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  gl.activeTexture(gl.TEXTURE0+16);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,768,768);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  gl.activeTexture(gl.TEXTURE0);
  const data=new Float32Array((180+MAX_PLAYERS)*4);
  return (tree,time,players)=>{
    let count=0;
    for(const [x,z,born,force] of tree.ripples){
      const t=time-born;
      data.set([x,z,.12+t*(.73+.36*force),force*(1-t/1.65)**1.4],4*count++);
    }
    for(const p of players)if(inside(p.point,room,0)){
      data.set([...p.point,.235+.027*Math.sin(time*3+p.id),.34],4*count++);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.viewport(0,0,768,768);
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(material);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,instances);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
    gl.enable(gl.BLEND);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
}

const projectionFragment=`#version 300 es
precision highp float;
in vec3 world;
uniform sampler2D panel;
uniform vec3 origin,u,v;
uniform float opacity,time,trigger;
uniform bool floorPanel;
uniform vec4 tips[3];
uniform vec2 sources[3];
out vec4 result;
void main(){
  vec3 delta=world-origin;
  vec3 c=texture(panel,vec2(dot(delta,u),dot(delta,v))).rgb;
  if(floorPanel)for(int i=0;i<3;i++){
    vec2 q=world.xz-tips[i].xy;
    float d=length(q);
    if(d>1.16)continue;
    float t=tips[i].z;
    float a=atan(q.y,q.x+.00001),r=d/trigger;
    float petal=cos(a*9.+.52*sin(a*3.+time*.83));
    float ring=abs(r-.93-.057*petal);
    float lace=abs(r-.71-.14*petal);
    float breath=.68+.24*sin(time*2.6+float(i));
    vec3 gold=vec3(1.,.54,.105);
    float lit=t<0.?breath:1.;
    if(tips[i].w>0.)lit*=.52;
    c+=lit*gold*(.22*exp(-r*r*1.35)+.79*exp(-ring*34.)+.31*exp(-ring*6.)
        +.38*exp(-lace*27.)+.72*exp(-r*5.));
    c+=vec3(1.,.86,.49)*pow(max(0.,cos(a*18.+time*.58)),12.)*exp(-ring*20.)*lit;
    if(t>=0.){
      vec2 start=sources[i]-tips[i].xy;
      float l=length(q-start);
      float pulse=fract(t*1.65);
      c+=gold*(.93*exp(-l*4.)+.68*exp(-abs(l-.09-.57*pulse)*21.)*(1.-pulse));
      for(int j=0;j<7;j++){
        float f=fract(t*2.6-float(j)*.053);
        float spark=length(q-start*(1.-f));
        c+=vec3(1.,.79,.31)*exp(-spark*27.)*(1.-float(j)*.11);
      }
      c+=vec3(1.,.95,.62)*exp(-ring*32.)*step(fract(a/6.283+.25),min(1.,t/1.5));
    }
  }
  result=vec4(c,opacity);
}`;

// Each texture contains the content seen through its physical screen from the
// same fixed eye. Orbiting the room only changes the final viewing camera.
export function createRoomProjection(gl,room,program,vertex,walls,floor){
  const material=program(gl,vertex,projectionFragment);
  const loc=Object.fromEntries(['vp','origin','u','v','opacity','time','floorPanel','tips[0]','sources[0]','trigger']
    .map(key=>[key,gl.getUniformLocation(material,key)]));
  const render=createView(gl,room),wake=createWake(gl,program,room);
  const cameras=galleryCameras(room);
  const screens=frames(room).map(s=>{
    const target=gl.createFramebuffer(),texture=gl.createTexture();
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    return {...s,target,texture,mesh:s.panel===4?floor:walls[s.panel].mesh,
      u:s.right.map(n=>n/s.w),v:s.up.map(n=>n/s.h),last:-1,width:0,height:0};
  });
  return (game,players,settings,view,drawPeople)=>{
    gl.activeTexture(gl.TEXTURE0);
    gl.clearColor(0,0,0,0);
    gl.blendFunc(gl.ONE,gl.ONE);
    wake(game.tree,game.time,players);
    for(const screen of screens){
      const {panel,target,texture,last}=screen;
      const native=settings.heartwoodNative&&view.flat?.find(s=>s.panel===panel);
      const [w,h]=native?native.viewport.slice(2):[1152,640];
      const resized=screen.width!==w||screen.height!==h;
      if(resized){
        gl.bindFramebuffer(gl.FRAMEBUFFER,target);
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Unable to allocate Heartwood surface '+panel);
        screen.width=w;screen.height=h;
      }
      const focal=panel===0||panel===4;
      if(!resized&&!focal&&game.time>=last&&game.time-last<.1)continue;
      // Native surfaces have different dimensions. Keep their scratch buffers
      // allocated between frames instead of resizing them for every pass.
      render(cameras[panel](game.tree,game.time),w,h,target,focal,native?panel+1:0);
      screen.last=game.time;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,view.w,view.h);
    if(view.flat)gl.clearColor(0,0,0,1);
    else gl.clearColor(.049,.067,.089,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(material);
    gl.uniformMatrix4fv(loc.vp,false,view.vp);
    gl.uniform1f(loc.time,game.time);
    gl.uniform1f(loc.trigger,trigger);
    gl.uniform4fv(loc['tips[0]'],game.tree.pads.flatMap(p=>[...p.point,p.source?p.elapsed:-1,+p.spent]));
    gl.uniform2fv(loc['sources[0]'],game.tree.pads.flatMap(p=>p.source||p.point));
    function paint(s,opacity){
      gl.uniform1f(loc.opacity,opacity);
      gl.uniform1i(loc.floorPanel,s.panel===4);
      gl.uniform3fv(loc.origin,s.origin);gl.uniform3fv(loc.u,s.u);gl.uniform3fv(loc.v,s.v);
      gl.bindTexture(gl.TEXTURE_2D,s.texture);
      gl.bindVertexArray(s.mesh.vao);
      gl.drawArrays(gl.TRIANGLES,0,6);
    }
    if(view.flat){
      gl.disable(gl.DEPTH_TEST);
      for(const {panel,viewport,vp} of view.flat){
        gl.viewport(...viewport);
        gl.uniformMatrix4fv(loc.vp,false,vp);
        paint(screens[panel],1);
      }
      return;
    }
    const near=[];
    for(const s of screens){
      if(dot(s.normal,diff(view.eye,s.origin))<0)near.push(s);
      else paint(s,1);
    }
    if(!game.tree.hidePeople)drawPeople(players,view.vp);
    gl.useProgram(material);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for(const s of near)paint(s,settings.opacity/100);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
