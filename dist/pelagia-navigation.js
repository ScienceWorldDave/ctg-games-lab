// C2 closed splines, sampled by distance rather than by knot time. The
// heading is the real velocity direction, never a separate target rotation.
// Coordinates are relative to the sweet spot; the western arch stands at
// x=-13.4, spans z +/-6.15, and has its crown at y=5.35.
const {sin,cos,atan2,hypot}=Math;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=(v,n)=>((v%n)+n)%n;
const angle=a=>atan2(sin(a),cos(a));
const smooth=x=>{x=clamp(x,0,1);return x*x*x*(10+x*(-15+6*x));};
const heroKnots=[
  [-22,2.2,2.3],[-18,1.38,0],[-13.4,.92,0],[-9,3.20,0],
  [-5,.88,0],[0,-.76,0],[5,.88,0],[10,3.92,0],[15,3.9,0],
  [17.4,3.2,5.2],[14.6,3.9,11.6],[8,4.05,15.4],[-1,3.4,15.0],
  [-11,3.8,14.4],[-18,4.65,11.4],[-22,4.25,7.4]
];
const juvenileKnots=[
  [-21.7,2.35,-2.3],[-18,1.65,0],[-13.4,1.53,0],[-9,2.65,0],
  [-5,.35,-.3],[0,-.63,-.72],[5,.35,-.3],[10,3.25,0],[15,3.9,0],
  [17.7,4.2,-6.1],[13.6,6.0,-14.5],[4,4.5,-17.1],[-4,4.1,-15.6],
  [-13,3.8,-12.1],[-18.4,3.4,-10.9],[-22,2.9,-7.3]
];
function spline(points){
  const n=points.length;
  function at(t){
    const i=Math.floor(t),u=t-i,u2=u*u,u3=u2*u;
    const w=[(1-u)**3,4-6*u2+3*u3,1+3*u+3*u2-3*u3,u3].map(x=>x/6);
    return [0,1,2].map(k=>w.reduce((sum,a,j)=>sum+a*points[wrap(i+j-1,n)][k],0));
  }
  const samples=n*160,dist=new Float64Array(samples+1);
  let p=at(0);
  for(let i=1;i<=samples;i++){
    const q=at(i/160);
    dist[i]=dist[i-1]+hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]);p=q;
  }
  const total=dist[samples];
  function point(d){
    d=wrap(d,total);
    let a=0,b=samples;
    while(b-a>1){const i=(a+b)>>1;if(dist[i]<=d)a=i;else b=i;}
    return at((a+(d-dist[a])/(dist[b]-dist[a]))/160);
  }
  function crossX(x){
    let a=0,b=dist[8*160];
    for(let i=0;i<28;i++){const m=(a+b)*.5;if(point(m)[0]<x)a=m;else b=m;}
    return (a+b)*.5;
  }
  return {point,total,crossX};
}
const tracks=[spline(heroKnots),spline(juvenileKnots)];
// Both animals complete one circuit per period, half a circuit apart.
// Their return lanes run on opposite sides of the reef. The shared arch
// and shallow crossing are never occupied by both at once.
export const circuit=49;
const rates=tracks.map(p=>p.total/circuit);
const gate=tracks[0].crossX(-10.8),exit=tracks[0].crossX(12.8);
const origin=0;
// Gliding is natural on approach to a narrow opening. Match the exact
// deformation in WebGL, software preview and predictive collision hulls.
export function rayLift([x,y,z],[cx,cz]){
  const s=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
  const arch=(1-s((Math.abs(x-cx+13.4)-1.7)/3.4))*(1-s((Math.abs(z-cz)-1.3)/3));
  const shelf=(1-s((Math.abs(x-cx-8.7)-1.9)/3.1))*(1-s((Math.abs(z-cz)-1.5)/3.5));
  return (.43+.57*s((y+.62)/1.32))*(1-.57*arch)*(1-.38*shelf)*(.82+.18*s((y+.58)/1.4));
}
export function mantaNavigation(room,tide){
  const [cx,cz]=room.center;
  // An invitation selects the *next* crossing before the approach gate.
  // Once selected, the path and its derivatives are immutable until exit.
  function invite(now,focus,group){
    const dx=focus[0]-cx,dz=focus[1]-cz;
    // Preserve exact foot projection in the clear sand basin. Peripheral
    // visitors get the nearest safe fly-by instead of a turn beside a reef.
    const k=1+.57/1.54;
    const x=clamp(dx*k,-1.55,1.55),z=clamp(dz*k,-.82,.92);
    let time=gate/rates[0]+Math.floor((now-origin)/circuit)*circuit+origin;
    if(time<now+.35)time+=circuit;
    const distance=tracks[0].crossX(x);
    return {x:cx+x,z:cz+z,focus:[...focus],time,duration:(exit-gate)/rates[0],
      arrival:time+(distance-gate)/rates[0],offset:-.57-tracks[0].point(distance)[1],group};
  }
  function point(t,j){
    const path=tracks[j],d=(t-origin+(j?circuit*.5:0))*rates[j];
    const p=path.point(d);
    const pass=j?null:tide.pass;
    if(pass&&t>=pass.time&&t<=pass.time+pass.duration){
      const x=pass.x-cx;
      // A smooth compact bump has zero position/velocity/acceleration
      // change at the gates. No backtracking, even at the extreme targets.
      const w=smooth(p[0]<x?(p[0]+10.8)/(x+10.8):(12.8-p[0])/(12.8-x));
      p[2]+=(pass.z-cz)*w;
      // A narrower depth envelope leaves the approach and departure
      // elevated above the reef shelves. Only the central basin is low.
      const dive=smooth(p[0]<x?(p[0]+7.4)/(x+7.4):(7.4-p[0])/(7.4-x));
      p[1]+=pass.offset*dive;
    }
    return [p[0]+cx,p[1],p[2]+cz];
  }
  function direction(t,j){
    const a=point(t-.026,j),b=point(t+.026,j);
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    return [atan2(dx,-dz),atan2(dy,hypot(dx,dz))];
  }
  function pose(t,j){
    const p=point(t,j),[yaw,pitch]=direction(t,j);
    const turn=angle(direction(t+.28,j)[0]-direction(t-.28,j)[0])/.56;
    const bank=clamp(-1.12*turn,-.43,.43)*( .43+.57*smooth((p[1]+.65)/1.6));
    return {p,yaw,pitch,bank,turn,lift:rayLift(p,room.center),phase:t*(j?1.65:1.82)+j*2.4,size:j?.68:1};
  }
  function poses(t,previous){
    return tracks.map((_,j)=>{
      const r=pose(t,j);
      if(previous[j])r.yaw=previous[j].yaw+angle(r.yaw-previous[j].yaw);
      return r;
    });
  }
  return {invite,point,pose,poses};
}
