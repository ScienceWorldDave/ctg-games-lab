// Coordinates are in the same perspective frustum as the projector camera.
// Roaming paths are distributed in screen space, then lifted into depth.
const {sin,cos,hypot,exp,min,max}=Math;
const clamp=(x,a,b)=>max(a,min(b,x));
export function advanceTank(fish,count,s,size,aspect,t,dt,next){
 const c=s.cohesion,free=1-c, stride=Math.pow(s.length,.64);
 const length=size*s.length*(.742+.292*s.tail);
 const height=size*s.height*max(.35,.384*s.tail,.35*s.fins);
 const beam=size*(.34+max(.21*s.width,.29*s.width*s.fins));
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
  const h=(10.5-f.z)/2.15;
  const edge=(p,r)=>-Math.sign(p)*max(0,Math.abs(p)-max(.2,r)) * 4;
  vx+=sx+edge(f.x,h*aspect-.68*length-.42);
  vy+=sy+edge(f.y,h-.58*height-.32);
  vz+=sz+edge(f.z+2.25,7.3)+max(0,Math.abs(f.x)-h*aspect+.55*length)*-2;
  const v=max(.0001,hypot(vx,vy,vz)),k=clamp(v,.66,1.68)*stride/v;
  next[3*i]=f.vx+approach*(vx*k-f.vx);
  next[3*i+1]=f.vy+approach*(vy*k-f.vy);
  next[3*i+2]=f.vz+approach*(vz*k-f.vz);
 }
 for(let i=0;i<count;i++){
  const f=fish[i];f.vx=next[3*i];f.vy=next[3*i+1];f.vz=next[3*i+2];
  f.x+=dt*f.vx;f.y+=dt*f.vy;f.z+=dt*f.vz;
  const a=Math.atan2(f.vx,-f.vz)-f.yaw,turn=Math.atan2(sin(a),cos(a));
  f.yaw+=clamp(turn,-dt*3.5,dt*3.5);
  f.pitch+=(Math.atan2(f.vy,hypot(f.vx,f.vz))-f.pitch)*(1-exp(-dt*5));
  f.bank+=(clamp(turn*.19,-.35,.35)-f.bank)*(1-exp(-dt*3));
  f.phase+=dt*(3.3+4.6*hypot(f.vx,f.vy,f.vz)/stride);
 }
}
