// Metres in CTGWalls.obj coordinates. No part of a posed animal should
// enter the observer's room, even at the turn beyond the open doorway.
import {earth,sat} from './forest-habitat.js';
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

function buck(time,calm){
  const phase=(time+1.35)%38,returning=phase>=19,u=phase%19;
  const walk=smooth(u/.7)-smooth((u-4.55)/1.1)+smooth((u-13)/1.1)-smooth((u-15.35)/1.1);
  // Integral of smoothstep. Stopping to browse never slides the hooves.
  const ease=x=>x<0?0:x>1?x-.5:x**3*(1-x*.5);
  const arc=.7*ease(u/.7)-1.1*ease((u-4.55)/1.1)+1.1*(ease((u-13)/1.1)-ease((u-15.35)/1.1));
  const dist=arc*(3.01/7.1),turn=smooth((u-16.31)/2.69),direction=returning?-1:1;
  const x=returning?6.75-dist:3.74+dist,bow=PI*(x-3.74)/3.01;
  // Approach the front from the stream bank, then turn on the deeper
  // part of the path so the nose stays behind the wall during the pivot.
  const z=-1.95+.42*sin(bow);
  const tangent=atan2(.42*PI*cos(bow),3.01);
  const yaw=direction*(PI*.5+PI*turn)+tangent+.042*sin(time*1.21);
  const watch=calm*(1-walk),graze=(1-watch)*smooth((u-6)/1.2)*(1-smooth((u-9.7)/1.1));
  // Sample the support plane under the fore and hind hooves. Preserve a
  // little immersion when fording the creek instead of skating over it.
  const hoof=d=>earth(x+d*sin(yaw),z-d*cos(yaw));
  const front=hoof(.437),back=hoof(-.388);
  const pitch=atan2(front-back,.825);
  const p=[x,.47*front+.53*back-.024,z];
  return {kind:'stag',p,size:1.09,pitch,bank:0,yaw,
    motion:[(dist+3.01*(returning?1:0))*tau/1.417,walk,direction*(.43+.52*watch+.16*sin(.77*time))*(1-2*turn),graze]};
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
