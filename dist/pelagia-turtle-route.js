import {circuit} from './pelagia-navigation.js';

const {sin,cos,atan2,hypot,PI,floor,round,exp,tanh}=Math,tau=2*PI;
// Control points relative to the shared eye's footprint, three seconds
// apart. The route clears the eastern reef above the first ray's exit,
// passes close to the front wall, then slips under the returning manta.
const path=[
  [-.734,3.956,7.209],[.858,4.274,7.935],[2.405,4.525,8.137],
  [3.54,4.55,7.57],[4.2,4.27,6.6],[4.63,3.8,5.32],
  [5.28,3.04,3.065],[5.605,2.634,.302],[5.107,2.58,-2.156],
  [3.458,2.59,-3.606],[1.03,2.542,-3.615],[-.99,2.425,-3.76],
  [-2.617,2.461,-4.156],[-4.312,2.484,-4.021],[-5.77,2.475,-3.032],
  [-6.605,2.507,-1.388],[-6.747,2.594,.536],[-6.286,2.734,2.447],
  [-5.323,2.933,4.151],[-3.959,3.234,5.468],[-2.369,3.603,6.411]
];

export function turtlePose([cx,cz],time){
  // A gentle surge during the stroke. Keep the phase independent of lap
  // boundaries so even an operator joining mid-turn gets the same pose.
  const phase=time*tau/3.52+.42*sin(time*.34);
  const n=path.length,u=(time+.055*sin(phase))*n/circuit,k=floor(u);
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
  const roll=.46*exp(-x*x/18-(z+3.7)**2/6);
  const bank=.125+roll-.25*tanh(3*turn)+.026*sin(phase);
  return {p:[cx+x,y,cz+z],yaw:yaw+tau*round((heading-yaw)/tau),pitch,bank,phase};
}
