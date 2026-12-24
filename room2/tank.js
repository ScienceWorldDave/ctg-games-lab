// Coordinates are in the same perspective frustum as the projector camera.
// Roaming paths are distributed in screen space, then lifted into depth.
const {sin,cos,hypot,exp,min,max}=Math;
const clamp=(x,a,b)=>max(a,min(b,x));
export function advanceTank(fish,count,s,size,aspect,t,dt,next){
 const c=s.cohesion,free=1-c, stride=Math.pow(s.length,.64);
 const length=size*s.length*(.742+.292*s.tail);
 const height=size*s.height*max(.35,.384*s.tail,.35*s.fins);
 const beam=size*(.34+.34*max(0,s.length-1)+max(.21*s.width,.29*s.width*s.fins));
 const clearance=hypot(.72*length,height,beam);
 const roomy=clamp((clearance-1)*.44,0,1);
 t=fish[0].clock=(fish[0].clock??0)+dt*stride;
 const centreX=2.65*sin(t*.32),centreY=.55*sin(t*.41),centreZ=-1+1.6*sin(t*.25);
 const approach=1-exp(-dt*2.8);
 for(let i=0;i<count;i++){
  const f=fish[i],seed=i*2.399963,rate=.155+.058*sin(seed*7);
  const z=-2.2+7.25*sin(seed+t*rate*.68);
  const half=(10.5-z)/2.15;
  const x=max(.5,half*aspect-.62*length)*.94*sin(seed*2.34+rate*t);
  const y=max(.4,half-.64*height)*.91*sin(seed*4.77+t*.21);
  const spread=.95+.60*roomy;
  const tx=free*x+c*(centreX+f.ox*spread);
  const ty=free*y+c*(centreY+f.oy*spread);
  const tz=free*z+c*(centreZ+f.oz*(1.52+roomy));
  let vx=(tx-f.x)*.76+c*.85*cos(t*.32)+free*.65*cos(seed*2.34+rate*t);
  let vy=(ty-f.y)*.72+.15*sin(seed+t*.63);
  let vz=(tz-f.z)*.68+.44*cos(seed+t*rate*.68);
  let sx=0,sy=0,sz=0;
  for(let j=0;j<count;j++){
   if(j===i)continue;
   const g=fish[j],safe=clearance*(f.scale+g.scale)*.5;
   // Look ahead so neighbours turn before their tails intersect.
   const dx=f.x-g.x+.28*(f.vx-g.vx),dy=f.y-g.y+.28*(f.vy-g.vy),dz=f.z-g.z+.28*(f.vz-g.vz);
   const d2=dx*dx+dy*dy+dz*dz;
   if(d2<safe*safe*1.96){
    const d=Math.sqrt(d2)+.0001,k=3.6*max(0,1.4-d/safe)**2/d;
    sx+=dx*k;sy+=dy*k;sz+=dz*k*1.38;
   }
   if(c&&d2<6){vx+=.035*c*g.vx;vy+=.035*c*g.vy;vz+=.035*c*g.vz;}
  }
  // Aim away from glass early enough to complete a forward arc.
  const lead=.38+.14*length*f.scale;
  const px=f.x+lead*f.vx,py=f.y+lead*f.vy,pz=f.z+lead*f.vz;
  const h=(10.5-pz)/2.15;
  const edge=(p,r)=>-Math.sign(p)*max(0,Math.abs(p)-max(.2,r)) * 4;
  vx+=sx+edge(px,h*aspect-.68*length-.42);
  vy+=sy+edge(py,h-.58*height-.32);
  vz+=sz+edge(pz+2.25,7.3)+max(0,Math.abs(px)-h*aspect+.55*length)*-2;
  // Reserve enough depth for a complete forward turn before reaching
  // the camera. Steering into an open side avoids head-on reversals.
  const margin=max(.42,.59*length*f.scale);
  const near=clamp((f.z+max(0,f.vz)*.32+margin-4.65)/1.4,0,1);
  if(near>0){
   vx=vx*(1-near)+near*(Math.abs(f.vx)>.3?Math.sign(f.vx):-Math.sign(f.x||1))*2;
   vy*=1-near;
   vz=vz*(1-near)-near*5;
  }
  const v=max(.0001,hypot(vx,vy,vz)),k=clamp(v,.66,1.68)*stride/v;
  next[3*i]=vx*k;next[3*i+1]=vy*k;next[3*i+2]=vz*k;
 }
 for(let i=0;i<count;i++){
  const f=fish[i],x=next[3*i],y=next[3*i+1],z=next[3*i+2];
  const a=Math.atan2(x,-z)-f.yaw;
  let turn=Math.atan2(sin(a),cos(a));
  // Commit to a side when the requested direction is almost dead astern.
  if(Math.abs(turn)>2.75&&Math.abs(f.curve||0)>.15)turn=Math.sign(f.curve)*Math.abs(turn);
  const target=clamp(Math.atan2(y,hypot(x,z)),-1.05,1.05);
  const oldSpeed=hypot(f.vx,f.vy,f.vz);
  const speed=oldSpeed+(max(.66*stride,hypot(x,y,z))-oldSpeed)*approach;
  const radius=max(.38,.59*length*f.scale);
  const omega=min(3.25,speed/radius);
  const dyaw=clamp(4*turn,-omega,omega);
  const dpitch=clamp(3.6*(target-f.pitch),-omega,omega);
  const limited=min(1,omega/max(.001,hypot(dyaw,dpitch)));
  f.yaw+=dyaw*limited*dt;f.pitch+=dpitch*limited*dt;
  const flat=speed*cos(f.pitch);
  f.vx=flat*sin(f.yaw);f.vy=speed*sin(f.pitch);f.vz=-flat*cos(f.yaw);
  f.x+=dt*f.vx;f.y+=dt*f.vy;f.z+=dt*f.vz;
  const follow=1-exp(-dt*6);
  f.curve=(f.curve||0)*(1-follow)+follow*dyaw*limited*cos(f.pitch)/speed;
  f.rise=(f.rise||0)*(1-follow)+follow*dpitch*limited/speed;
  f.bank+=(clamp(dyaw*limited*.12,-.28,.28)-f.bank)*approach;
  f.phase+=dt*(3.3+4.6*speed/stride);
 }
}

// Turn into the exit lane on a circular arc, then swim along its tangent.
// Hermite interpolation preserves forward motion and the paired crossing time.
export function departure(f,m,plan,bodyLength){
 const left=-Math.PI/2;
 let angle=Math.atan2(sin(left-f.yaw),cos(left-f.yaw));
 if(Math.abs(angle)>2.65&&f.z>1&&angle>0)angle-=2*Math.PI;
 const forwardDepth=Math.sign(angle)*(1+sin(f.yaw));
 const space=forwardDepth>0?max(.25,(7.45-f.z)/forwardDepth):1.9;
 const radius=min(space,clamp(bodyLength*f.scale*.55,.42,1.9));
 const speed=max(.85,hypot(f.vx,f.vz),radius*Math.abs(angle)/min(1.65,m.leave*.52));
 const duration=radius*Math.abs(angle)/speed,sign=Math.sign(angle);
 const x=f.x+sign*radius*cos(f.yaw);
 const z=f.z+sign*radius*(sin(f.yaw)+1);
 // Near the left glass, dive into the wider part of the frustum to
 // leave enough runway. Never snap a completed turn back to the edge.
 const dive=max(0,(.6*m.leave-x)*2.15*9/16-(10.5-z));
 const half=(10.5-z+dive)/2.15,edge=-16/9*half;
 const endY=(2*m.level-1)*half,remaining=m.leave-duration;
 const span=max(.001,x-edge);
 const entry=min(speed,1.45*span/remaining);
 const end=min(1.5*span/remaining,2*half*16/9*plan.speed/6.096);
 return t=>{
  const q=clamp((t-duration)/remaining,0,1),b=1-q;
  const u=clamp(t/m.leave,0,1),v=1-u;
  const y=f.y+(endY-f.y)*u*u*(1+2*v)+f.vy*t*v*v;
  const vy=6*u*v*(endY-f.y)/m.leave+f.vy*v*(1-3*u);
  if(t<duration){
   const yaw=f.yaw+sign*t*speed/radius;
   return {x:x-sign*radius*cos(yaw),y,z:z-sign*radius*(sin(yaw)+1),
    yaw,pitch:Math.atan2(vy,speed),curve:sign/radius};
  }
  const vz=-6*q*b*dive/remaining;
  const vx=6*q*b*span/remaining+entry*b*(1-3*q)+end*q*(3*q-2);
  return {x:edge+span*b*b*(1+2*q)+remaining*q*b*(end*q-entry*b)-max(t-m.leave,0)*max(end,2.2),
   y,z:z-dive*q*q*(1+2*b),yaw:Math.atan2(-vx,-vz),pitch:Math.atan2(vy,hypot(vx,vz)),curve:0};
 };
}
