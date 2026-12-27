import {circuit} from './pelagia-navigation.js';

const {sin,cos,atan2,hypot,PI,floor,round,exp,tanh}=Math,tau=2*PI;
// Control points relative to the shared eye's footprint, three seconds
// apart. Round the corners outside both the projected floor and the exit
// wall, leaving room for a full stroke. Rise above the eastern reef,
// bank along the front wall, then slip under the returning manta.
const path=[
  [-.915,4.08,8.837],[1.06,4.38,8.778],[2.666,4.64,8.611],
  [4.076,4.964,8.147],[5.183,4.98,7.242],[5.736,4.21,5.565],
  [6.25,3.445,2.993],[6.702,3.045,.316],[7.25,2.76,-2.372],
  [5.494,2.67,-4.935],[2.686,2.59,-4.807],[.02,2.51,-4.754],
  [-2.719,2.648,-4.735],[-5.356,3.31,-5.095],[-6.709,3.13,-3.701],
  [-7.014,2.62,-1.363],[-6.932,2.68,1.133],[-6.739,3.036,3.654],
  [-6.29,3.651,6.07],[-5.145,3.87,7.897],[-3.166,3.95,8.695]
];
const strokeRate=tau/4.2,drift=.20,driftRate=.34,surge=.055;

// The spline derivative is a convex combination of adjacent control
// point differences. Include the maximum speed-up from the power stroke.
export function turtleRouteBounds(){
  const chord=Math.max(...path.map((p,i)=>{
    const next=path[(i+1)%path.length];
    return hypot(...p.map((v,j)=>next[j]-v));
  }));
  return {surge,speed:chord*path.length/circuit*(1+surge*(strokeRate+drift*driftRate))};
}

export function turtlePose([cx,cz],time){
  // A gentle surge during the stroke. Keep the phase independent of lap
  // boundaries so even an operator joining mid-turn gets the same pose.
  const phase=time*strokeRate+drift*sin(time*driftRate),stroke=sin(phase-1.55);
  const n=path.length,u=(time+surge*stroke)*n/circuit,k=floor(u);
  const i=(k%n+n)%n,t=u-k,s=1-t;
  const a=path[(i+n-1)%n],b=path[i],c=path[(i+1)%n],d=path[(i+2)%n];
  // Periodic cubic B-spline. Its tangent points the head and its signed
  // turn rate banks the shoulders into the bend, including across the seam.
  const point=j=>(a[j]*s**3+b[j]*(4+t*t*(3*t-6))+c[j]*(4+s*s*(3*s-6))+d[j]*t**3)/6;
  const tangent=j=>.5*(s*s*(b[j]-a[j])+(1+2*s*t)*(c[j]-b[j])+t*t*(d[j]-c[j]));
  const bend=j=>s*(a[j]-2*b[j]+c[j])+t*(b[j]-2*c[j]+d[j]);
  const x=point(0),y=point(1),z=point(2),dx=tangent(0),dy=tangent(1),dz=tangent(2);
  const turn=(dx*bend(2)-dz*bend(0))/(dx*dx+dz*dz)*n/circuit;
  const yaw=atan2(dx,-dz),pitch=atan2(dy,hypot(dx,dz));
  const heading=PI/2-time*tau/circuit;
  // Lower the near flipper to show the dorsal shell during the broadside.
  const roll=.46*exp(-x*x/18-(z+4.78)**2/6);
  const bank=.125+roll-.25*tanh(3*turn)+.021*stroke;
  return {p:[cx+x,y,cz+z],yaw:yaw+tau*round((heading-yaw)/tau),pitch,bank,phase};
}
