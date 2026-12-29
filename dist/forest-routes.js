// Metres in CTGWalls.obj coordinates. No part of a posed animal should
// enter the observer's room, even at the turn beyond the open doorway.
import {earth,sat} from './forest-habitat.js';
import {stagJoints} from './forest-stag.js';
const {PI,sin,cos,hypot,atan2,floor}=Math,tau=2*PI;
const smooth=x=>sat(x)**2*(3-2*sat(x));
const mix=(a,b,t)=>a+(b-a)*t;

// The wing span needs more room than the body. These waypoints leave
// clearance on each straight and carry the turn behind the door jamb.
// One continuous Catmull-Rom spline avoids cutting corners between walls.
const patrol=[
  [5,-1.53],[7.14,-1.38],[9.43,-1.32],[10.95,-.35],
  [11.16,1.73],[11.25,3.89],[11.33,6.09],[10.77,7.75],
  [8.87,8.28],[6.66,8.57],[4.49,8.83],[2.78,9.8],
  [1.3,11.61],[-.38,11.55],[-.98,9.72],[-.98,7.6],
  [-1.1,5.41],[-1.28,3.19],[-1.41,1.03],[-1.04,-.97],
  [.75,-1.48],[2.85,-1.43]
];
function circuit(u){
  const n=patrol.length,i=floor(u),v=u-i;
  const p=k=>patrol[((i+k)%n+n)%n];
  const a=p(-1),b=p(0),c=p(1),d=p(2);
  return b.map((x,j)=>x+.5*v*(c[j]-a[j]+v*(2*a[j]-5*x+4*c[j]-d[j]+v*(3*(x-c[j])+d[j]-a[j]))));
}
function owl(t,visit,arrival){
  // The invited owl follows the first at a safe separation. It descends
  // through the canopy, skims the outer wall and rises out of view.
  const u=t*patrol.length/13.6,a=t*tau/13.6;
  const [x,z]=circuit(u),[ax,az]=circuit(u-.08),[bx,bz]=circuit(u+.08);
  const dx=bx-ax,dz=bz-az;
  const bend=atan2((x-ax)*(bz-z)-(z-az)*(bx-x),(x-ax)*(bx-x)+(z-az)*(bz-z));
  const flap=.12+.75*smooth((cos(a*3+.8)+.35)*1.4),beat=t*16.7;
  const climb=visit?4.7*(1-smooth(arrival/2.2)*smooth((9.7-arrival)/2.2)):0;
  // Leave a clear flight corridor above the buck's antlers at the ford.
  const ford=smooth((1.1-z)/2.25)*smooth((x-1.15)/1.65)*smooth((8.93-x)/1.9);
  const cruise=(visit?2.54:2.99)+.46*sin(2*a+.43)+.22*sin(3*a-.61);
  const y=mix(cruise,visit?2.94:3.19,ford)+climb;
  const ramp=v=>sat(v)*(1-sat(v));
  const ascent=visit?4.7*6/2.2*(ramp((9.7-arrival)/2.2)-ramp(arrival/2.2)):0;
  const pitch=.11*cos(2*a)*(1-ford)+atan2(ascent,3.4);
  return {kind:'owl',p:[x,y-.044*flap*sin(beat),z],
    yaw:atan2(dx,-dz),pitch,
    bank:-.53*Math.tanh(6*bend),size:visit?1.05:1.17,
    motion:[beat,flap,mix(.48*sin(a*1.22),visit?-.81:-.43,ford),sat((cos(t*1.11)-.993)*155)]};
}

// A continuous trail through the ford. The derivative of the same curve
// drives yaw, including the approaches to both browsing spots. Unwrap it
// across full revolutions so even an interpolating camera sees no jump.
const buckSize=1.09,near=tau-.20,far=PI+.20;
export const buckPeriod=38;
function ford(a){
  const x=5.48+1.19*sin(a),z=-2.84+1.32*cos(a);
  const dx=1.19*cos(a),dz=-1.32*sin(a);
  const yaw=PI/2-a+atan2(dz*cos(a)+dx*sin(a),dx*cos(a)-dz*sin(a));
  return {x,z,yaw};
}

// Footfall timing from filmed Odocoileus hemionus walks. See Table 7 of
// Dagg, Gaits and Their Development in the Infraorder Pecora (1967). 35%
// hind-only swing, 39% fore-only swing and 20% diagonal / 6% lateral
// support give 30.5% hind swing, 32.5% fore swing and 27.5% separation.
// Start and end the steps individually so a stop never freezes a lifted toe.
function crossing(start,end,strides,period){
  const duration=strides+.1,ramp=.84;
  const ease=x=>x<=0?0:x>=1?x-.5:x**3*(1-.5*x);
  const travel=u=>ramp*(ease(u/ramp)-ease((u-duration+ramp)/ramp))/(duration-ramp);
  const angle=u=>mix(start,end,travel(Math.min(duration,Math.max(0,u))));
  const legs=Array.from({length:4},(_,j)=>{
    const fore=j<2,side=j%2?1:-1;
    const first=(fore?.275:0)+(side>0?.5:0),span=fore?.325:.305;
    const right=(fore?.109:.118)*side*buckSize,forward=(fore?.402:-.356)*buckSize;
    // Plan contacts once in world space. Each foot stays on its own
    // print while the shoulders and hips turn over it. Shorten the
    // first and last steps instead of contracting a stride in midair.
    const prints=Array.from({length:strides+1},(_,i)=>{
      const on=first+i-1+span,off=first+i;
      const mid=i===0?start:i===strides?end:(angle(on)+angle(off))/2;
      const {x,z,yaw}=ford(mid),s=sin(yaw),c=cos(yaw);
      const stagger=i===0||i===strides?(fore?.05:-.035)*side:0;
      const u=x+right*c+(forward+stagger)*s,v=z+right*s-(forward+stagger)*c;
      return {x:u,y:earth(u,v)-.012,z:v,yaw,mid:(on+off)/2};
    });
    return {first,span,prints};
  });
  return function walk(seconds){
    const u=Math.min(duration,Math.max(0,seconds/period));
    const {x,z,yaw}=ford(angle(u));
    const speed=smooth(u/ramp)*smooth((duration-u)/ramp);
    const feet=legs.map(({first,span,prints})=>{
      const k=Math.min(strides-1,Math.max(0,floor(u-first))),a=prints[k],b=prints[k+1];
      const swing=u===duration?1:sat((u-first-k)/span),t=smooth(swing);
      // Ease the supporting plane from one mid-stance height to the next.
      // It follows the bank without snapping to each individual pebble.
      const i=Math.min(strides-1,Math.max(0,floor(u-prints[0].mid)));
      const p=prints[i],q=prints[i+1];
      const level=mix(p.y,q.y,smooth((u-Math.max(0,p.mid))/(Math.min(duration,q.mid)-Math.max(0,p.mid))));
      const fx=mix(a.x,b.x,t),fz=mix(a.z,b.z,t);
      const lift=16*swing**2*(1-swing)**2;
      const y=mix(a.y,b.y,t)+.104*lift;
      return {x:fx,z:fz,y:Math.max(y,earth(fx,fz)-.012+.04*lift),yaw:mix(a.yaw,b.yaw,t),level,lift,swing};
    });
    const front=.5*(feet[0].level+feet[1].level),rear=.5*(feet[2].level+feet[3].level);
    const pitch=atan2(front-rear,.758*buckSize),y=mix(rear,front,.47)-.015*speed;
    return {p:[x,y,z],pitch,yaw,feet,speed,phase:tau*u,duration:duration*period};
  };
}
const approach=crossing(far,near,5,1.43),depart=crossing(near,far+tau,6,1.31);

function buck(time,calm){
  const t=time+5.25,lap=floor(t/buckPeriod),local=t-lap*buckPeriod;
  const coming=local<20,age=coming?local:local-20;
  const {p,pitch,yaw,feet,speed,phase,duration}=(coming?approach:depart)(age);
  const rest=age-duration;
  const pause=smooth(rest/1.15)*smooth(((coming?20:18)-age)/1.45);
  const watch=smooth(calm)*pause;
  const forage=smooth((rest-(coming?2.15:1.3))/1.85)*smooth(((coming?8.6:7.25)-rest)/1.45);
  // Look through a turn while walking, then swivel the neck and ears
  // independently of the planted body to acknowledge a quiet visitor.
  const interest=.42+.42*watch+.17*sin(.85*time+.48*sin(1.8*time));
  const graze=forage*(1-watch);
  const look=mix(-.24,interest*sin(yaw),pause)*(1-.81*graze)+.046*sin(2.18*time);
  const motion=[phase,speed,look,graze];
  // At full extension the nose reaches past the poll and onto the next
  // bank. Leave enough space for the lower lip to browse the sedges.
  const reach=1.14*buckSize;
  const herbs=earth(p[0]+reach*sin(yaw),p[2]-reach*cos(yaw));
  const slope=.052+(herbs-p[1]-reach*sin(pitch))/buckSize;
  motion.joints=stagJoints(motion,time,feet,p,pitch,yaw,buckSize,slope);
  return {kind:'stag',p,size:buckSize,pitch,bank:0,yaw:yaw-lap*tau,motion};
}
export function animalsAt(time,calm=0,invite=-100){
  const arrival=time-invite;
  const animals=[buck(time,calm),owl(time-2.85,false,0)];
  if(arrival>=0&&arrival<9.7)animals.push(owl(time-6.5,true,arrival));
  return animals;
}

// The visitor's spark travels along the floor. The moth only emerges
// from the exterior leg of the root, then spirals up the face of the bark.
export function mothFlight(index,age,phase,feature){
  const u=smooth(age/4.35),w=phase+age*4.7;
  const start=feature.vein(1.24),height=2.2+.57*sin(phase);
  const dest=feature.vein(feature.climb+height),axis=feature.axis(height);
  const dx=dest[0]-axis[0],dz=dest[2]-axis[2],r=hypot(dx,dz)||1;
  const sway=.042+.21*sin(PI*u)+.095*u,side=(index%2?1:-1)*sway*sin(w);
  const forward=.11*u*cos(w*.77);
  const x=mix(start[0],dest[0]+dx*.6/r,u)+(dz*side+dx*forward)/r;
  const z=mix(start[2],dest[2]+dz*.6/r,u)+(dz*forward-dx*side)/r;
  const y=mix(start[1]+.12,dest[1],u)+.38*sin(PI*u)+(.042+.11*u)*sin(w*1.34);
  return [x,y,z];
}
