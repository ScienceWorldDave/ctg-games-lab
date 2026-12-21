import {randomStream} from './pelagia-mesh.js';
import {clamp} from './game.js';
import {traffic,body} from './pelagia-avoidance.js';
import {treasureSite,treasurePose} from './pelagia-treasure.js';

const {cos,sin,PI,atan2,hypot,abs,exp,min,max}=Math;
const tau=2*PI;
const angle=a=>atan2(sin(a),cos(a));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const pods=5,perPod=30,deepPods=9,deepPer=96;
export const deepCount=deepPods*deepPer;
// Seeded continuous samples within an ellipsoid, not a jittered lattice.
// Different volumes and eccentricities give each shoal its own silhouette.
function scatter(rng,along,across,high){
  const r=Math.cbrt(rng()),a=tau*rng(),h=2*rng()-1,q=r*Math.sqrt(1-h*h);
  return [along*q*cos(a),across*q*sin(a),high*r*h];
}
// Stable background fish identities. Pose coordinates are compressed into
// millimetres/milliradians in the authoritative tide snapshot, so even a
// live operator joining mid-encounter sees precisely the same traffic.
function deepPopulation(){
  const rng=randomStream(91343);
  return Array.from({length:deepCount},(_,i)=>{
    const j=Math.floor(i/deepPer);
    const [along,across,high]=scatter(rng,2.9+.7*cos(j*2.4),1.5+.4*sin(j*2.4),.68+.29*cos(j*1.7));
    return {pod:j,size:.135+.226*rng(),home:j%5===4?1:0,temper:rng(),phase:tau*rng(),
      along,across,high};
  });
}
export const nearCount=pods*perPod;

// Lay out the reef routes relative to the gallery. Swimmers follow them
// in world metres. Only visitor interactions need a floor footprint.
function course(p,t){
  const a=t*p.rate+p.phase,b=2*a+p.bend;
  const x=5.93*sin(a),z=p.offset+1.52*cos(b)+.65*sin(a*3);
  const dx=5.93*cos(a)*p.rate,dz=(-3.04*sin(b)+1.95*cos(3*a))*p.rate;
  p.x=p.cx+x*p.c-z*p.s;p.z=p.cz+x*p.s+z*p.c;
  p.vx=dx*p.c-dz*p.s;p.vz=dx*p.s+dz*p.c;
}
const reefScale=1.30;
function cruiseDepth(f,r){
  return f.depth+1.84*smooth((r-3.95)/3.15);
}

// Turn the nose, then swim along the spine. A change in depth costs forward
// travel, even when a swimmer is squeezed between two passing schools.
function swim(f,dt,yaw,speed,climb,rate,accel,eye){
  const turn=angle(yaw-f.yaw);
  const urgent=rate>4;
  const yawLimit=rate*dt;
  f.yaw+=clamp(turn*(1-exp(-(urgent?16:8)*dt)),-yawLimit,yawLimit);
  speed*=1-.83*smooth((abs(turn)-.42)/1.95);
  f.speed+=(speed-f.speed)*(1-exp(-accel*dt));
  // Leave space to level out above the sand. At low speed the fins can
  // hold station without pitching the nose straight up or down.
  const clearance=clamp((f.wy+1.24)/.30);
  const pitch=clamp(atan2(climb,max(.54,speed)),-.63*clearance,.63);
  const pitchRate=urgent?2.15:1.05;
  const target=clamp((pitch-f.pitch)*(urgent?9:5.5),-pitchRate,pitchRate);
  f.tilt+=(target-f.tilt)*(1-exp(-(urgent?15:9)*dt));
  f.pitch+=f.tilt*dt;
  body(f);
  // Near the edge of the floor even a gentle climb can sweep a long
  // distance across the projection. Ease the pace along the same heading
  // using the projected speed, fading the constraint out above the seam.
  if(eye&&f.wy<.45){
    const h=1.54-min(0,f.wy),up=f.fy/h;
    const projected=f.speed*(1.54/h)*hypot(f.fx+(f.wx-eye[0])*up,f.fz+(f.wz-eye[1])*up);
    if(projected>2.8){
      const pace=2.8+.42*Math.tanh((projected-2.8)/.42);
      f.speed*=1-(1-pace/projected)*(1-smooth(f.wy/.45));
    }
  }
  const distance=f.speed*dt;
  f.wx+=f.fx*distance;f.wz+=f.fz*distance;f.wy+=f.fy*distance;
  return turn;
}

export function shallows(room,tide,navigation){
  const [cx,cz]=room.center,rng=randomStream(86511);
  const leaders=Array.from({length:pods},(_,i)=>{
    const a=i*2.4;
    const p={cx,cz,c:cos(a),s:sin(a),rate:.116+.049*rng(),phase:tau*(i+.28)/pods,
      bend:tau*rng(),offset:1.24*(2*rng()-1)};
    course(p,0);return p;
  });
  const fish=Array.from({length:nearCount},(_,i)=>{
    const leader=leaders[Math.floor(i/perPod)];
    const [along,cross,high]=scatter(rng,1.35,.87,.30);
    const yaw=atan2(leader.vx,-leader.vz),ox=along*sin(yaw)+cross*cos(yaw),oz=-along*cos(yaw)+cross*sin(yaw);
    const depth=-.69+high;
    return {leader,ox,oz,x:leader.x+ox,z:leader.z+oz,pitch:0,
      size:.235+.167*rng(),depth,yaw,
      speed:reefScale*hypot(leader.vx,leader.vz),phase:tau*rng(),temper:rng(),seed:tau*rng(),
      next:.28+rng()*1.35,until:0,flee:0,escape:0,veer:0,detour:0,guest:null,
      side:0,watch:0,interest:0,link:0,home:leader===leaders[2]?1:0};
  });
  const deep=deepPopulation(),deepPoses=tide.deep=new Array(deepCount*6);
  // Reserve irregular, body-sized slots in each background school. A lane
  // preserves those relative positions while the whole shoal turns and breathes.
  const slots=randomStream(801347);
  for(let j=0;j<deepPods;j++){
    const first=j*deepPer,placed=[];
    for(let i=first;i<first+deepPer;i++){
      const f=deep[i];
      const radius=2.62+.32*cos(j*2.4),width=1.12+.13*sin(j*2.4),height=.56+.045*cos(j*1.7);
      let chosen;
      for(let attempt=0;attempt<6000;attempt++){
        const q=scatter(slots,radius,width,height);
        if(placed.every(o=>{
          const size=f.size+o.size;
          const along=max(0,.85*abs(q[0]-o.along)-.38*size),across=.85*(q[1]-o.across),high=.85*(q[2]-o.high);
          const clearance=.185*size+.09;
          return along*along+across*across+high*high>clearance*clearance;
        })){chosen=q;break;}
      }
      if(!chosen)throw Error('Cannot reserve a background fish slot');
      [f.along,f.across,f.high]=chosen;
      placed.push(f);
    }
  }
  // Three separate circuits, each with three staggered schools. The
  // inner/outer radii and depth bands leave space for physical shoals,
  // while the off-axis views can still see them overlap in projection.
  const leadersDeep=Array.from({length:deepPods},(_,j)=>{
    const lane=j%3,rank=Math.floor(j/3);
    return {j,lane,r:6.3+4.25*(lane%2),height:.92+1.72*Math.floor(lane/2),
      rate:(lane%2?1:-1)*(.087+.008*(lane%3)),phase:rank*tau/3+lane*.53};
  });
  function deepCourse(t){
    for(const p of leadersDeep){
      const a=p.phase+p.rate*t,r=p.r+.20*sin(3*a+p.lane);
      p.c=cos(a);p.s=sin(a);p.dir=Math.sign(p.rate);
      p.x=cx+r*p.s;p.z=cz-r*p.c;
      const dr=.60*cos(3*a+p.lane)*p.rate;
      p.vx=dr*p.s+r*p.c*p.rate;p.vz=-dr*p.c+r*p.s*p.rate;
      p.y=p.height+.10*sin(2*a+.42*p.lane);
      p.vy=.20*cos(2*a+.42*p.lane)*p.rate;
      p.longScale=1+.07*sin(t*.24+p.j);p.longRate=.0168*cos(t*.24+p.j);
      p.sideScale=1+.07*cos(t*.18+p.j);p.sideRate=-.0126*sin(t*.18+p.j);
      p.highScale=1+.045*sin(t*.31+p.j);p.highRate=.01395*cos(t*.31+p.j);
    }
  }
  function homeDeep(f,t){
    const p=leadersDeep[f.pod],s=p.dir;
    const along=f.along*p.longScale+.023*sin(t*.38+f.seed),across=f.across*p.sideScale+.023*cos(t*.47+f.seed);
    const da=f.along*p.longRate+.00874*cos(t*.38+f.seed),dc=f.across*p.sideRate-.01081*sin(t*.47+f.seed);
    f.tx=p.x+p.c*along*s+p.s*across;f.tz=p.z+p.s*along*s-p.c*across;
    f.ty=p.y+f.high*p.highScale+.019*sin(t*.63+f.seed);
    // Feed forward the derivative of the individual slot, including
    // the rotation and breathing of the entire school.
    f.tvx=p.vx+p.c*da*s-p.s*along*s*p.rate+p.s*dc+p.c*across*p.rate;
    f.tvz=p.vz+p.s*da*s+p.c*along*s*p.rate-p.c*dc+p.s*across*p.rate;
    f.tvy=p.vy+f.high*p.highRate+.01197*cos(t*.63+f.seed);
  }
  function inFormation(f){
    f.wx=f.tx;f.wy=f.ty;f.wz=f.tz;
    f.vx=f.tvx;f.vy=f.tvy;f.vz=f.tvz;
    f.yaw+=angle(atan2(f.tvx,-f.tvz)-f.yaw);
    const horizontal=hypot(f.tvx,f.tvz);
    f.pitch=atan2(f.tvy,horizontal);f.tilt=0;f.speed=hypot(horizontal,f.tvy);
    body(f);
  }
  const all=fish.concat(deep);
  function toFloor(f){
    const m=1-min(0,f.wy)/1.54;
    f.x=cx+(f.wx-cx)/m;f.z=cz+(f.wz-cz)/m;
  }
  deepCourse(0);
  for(const f of fish){
    f.near=true;
    f.wx=cx+(f.x-cx)*reefScale;f.wz=cz+(f.z-cz)*reefScale;
    f.wy=cruiseDepth(f,hypot(f.x-cx,f.z-cz));
    f.vx=sin(f.yaw)*f.speed;f.vy=0;f.vz=-cos(f.yaw)*f.speed;
  }
  for(const f of deep){
    f.seed=f.phase;homeDeep(f,0);f.yaw=atan2(f.tvx,-f.tvz);f.formation=true;inFormation(f);
  }
  for(const f of all){
    f.tilt=0;f.avoidX=0;f.avoidY=0;f.avoidZ=0;body(f);
  }
  const site=treasureSite(room);
  let now=0;
  const avoid=traffic(all,navigation,t=>{
    const age=tide.treasure.age;
    return treasurePose(site,age<0?age:age+t-now,t).fish;
  });
  // Resolve initial random shallow placement before the first render.
  avoid.separate(0,1,6);fish.forEach(toFloor);
  function advanceDeep(dt,t){
    deepCourse(t);
    for(const f of deep){
      homeDeep(f,t);
      const danger=f.rayWeight>.005||f.avoidX*f.avoidX+f.avoidY*f.avoidY+f.avoidZ*f.avoidZ>.0036;
      if(danger)f.formation=false;
      if(f.formation)inFormation(f);
      else{
        // Any encounter can temporarily free an individual swimmer. Rejoin
        // the reserved slot by ordinary swimming, never teleport to a shoal.
        let dx=f.tvx+1.6*(f.tx-f.wx)+f.avoidX*1.1;
        let dz=f.tvz+1.6*(f.tz-f.wz)+f.avoidZ*1.1;
        let dy=f.tvy+1.6*(f.ty-f.wy)+f.avoidY*1.25;
        if(f.rayWeight>.005){
          dx+=(f.safeX-dx)*f.rayWeight;dy+=(f.safeY-dy)*f.rayWeight;dz+=(f.safeZ-dz)*f.rayWeight;
        }
        swim(f,dt,atan2(dx,-dz),min(2.15,hypot(dx,dy,dz)),dy,f.rayWeight>.1?4.8:3,3.2);
        const x=f.tx-f.wx,y=f.ty-f.wy,z=f.tz-f.wz;
        if(!danger&&x*x+y*y+z*z<.000064&&abs(angle(atan2(f.tvx,-f.tvz)-f.yaw))<.055&&
          abs(f.pitch-atan2(f.tvy,hypot(f.tvx,f.tvz)))<.04){
          f.formation=true;inFormation(f);
        }
      }
      f.phase=(f.phase+dt*(5.6+f.temper*3+f.speed*3.4))%tau;
    }
  }
  // Only these render poses go over the operator link. No integration on
  // the receiving end, even if it opens halfway through a startle.
  const poses=tide.fish=new Array(nearCount*8);
  function leave(f,t){
    f.guest=null;f.next=t+1.7+3.8*rng();
  }
  function startle(f,x,z,t,jump){
    leave(f,t);
    const away=atan2(f.x-x,z-f.z);
    f.veer=0;f.escape=away+(rng()-.5)*1.07;
    f.flee=t+(jump?1.46:.78)+.74*rng();
    f.next=f.flee+1.2+2.6*rng();
  }
  function choose(f,t){
    f.next=t+.24+.54*rng();
    let best=null,score=Infinity;
    for(const c of tide.currents){
      if(!c.calm||c.visiting>=c.limit||t<c.invite)continue;
      const d=hypot(f.x-c.p[0],f.z-c.p[1]);
      if(d>2.65+1.8*f.temper)continue;
      const cost=d+1.1*rng()+.16*c.visiting;
      if(cost<score){score=cost;best=c;}
    }
    if(!best)return;
    f.guest=best;best.visiting++;
    best.invite=t+.13+.36*rng();
    f.until=t+4.6+5.2*rng();
    f.watch=t+1.55+2.5*rng();
    // Keep an approach side for a while. A fish can hover, turn to face
    // the visitor, drift past, or fall behind someone walking.
    f.side=atan2(f.z-best.p[1],f.x-best.p[0])+(rng()-.5)*1.02;
    f.range=.41+.65*rng();
  }

  function step(dt,t,profile){
    for(const p of leaders)course(p,t);
    for(const c of tide.currents)c.visiting=0;
    for(const f of fish){
      if(f.guest){
        const c=f.guest;
        if(!c.calm||t>f.until||hypot(f.x-c.p[0],f.z-c.p[1])>5.1)leave(f,t);
        else c.visiting++;
      }
    }
    // Use the previous actual velocities and both rays' future poses.
    for(const f of all){f.oldWX=f.wx;f.oldWY=f.wy;f.oldWZ=f.wz;}
    let phase=profile?.now();
    avoid.prepare(t-dt,dt,profile);
    profile?.end('avoidance',phase);
    for(let i=0;i<nearCount;i++){
      const f=fish[i],p=f.leader;
      let danger=null,nearest=Infinity;
      for(const c of tide.currents){
        if(!c.shy||!c.active)continue;
        // Look ahead so the fish bank away before a runner arrives.
        const dx=f.x-c.p[0],dz=f.z-c.p[1],dist=hypot(dx,dz);
        const lead=clamp((dx*c.v[0]+dz*c.v[1])/(.1+c.speed*c.speed),0,.52);
        const gap=hypot(dx-lead*c.v[0],dz-lead*c.v[1]);
        if(gap<nearest&&gap<2.06+.5*f.temper){danger=c;nearest=gap;}
        if(dist<1.12&&t>=f.flee)startle(f,...c.p,t,false);
      }
      if(danger&&f.guest)leave(f,t);
      if(!danger&&!f.guest&&t>=f.next)choose(f,t);
      const guest=f.guest,burst=t<f.flee;
      const wave=sin(t*1.62+f.seed),sway=sin(t*.79+f.seed*3);
      let rate=2.95,accel=2.7;
      const homeX=p.x+f.ox+.10*wave-cx,homeZ=p.z+f.oz+.12*sway-cz;
      // The horizontal target has no dependency on the current height.
      // Climbing through y=0 must never reverse a swimmer's direction.
      let dx=cx+homeX*reefScale-f.wx,dz=cz+homeZ*reefScale-f.wz;
      let depth=cruiseDepth(f,hypot(homeX,homeZ));
      const close=guest?1-smooth((hypot(f.x-guest.p[0],f.z-guest.p[1])-1.15)/1.9):0;
      f.interest+=(close-f.interest)*(1-exp(-(guest?2.6:1.32)*dt));
      f.link+=((guest?.link||0)-f.link)*(1-exp(-1.6*dt));
      const catchup=min(1,1.15/(hypot(dx,dz)+.001));
      let vx=p.vx*reefScale+dx*catchup,vz=p.vz*reefScale+dz*catchup;
      let facing,hold=0;
      if(guest){
        const [x,z]=guest.p;
        if(t>f.watch){
          f.watch=t+1.3+2.8*rng();f.range=.36+.73*rng();
          // Intermittent small changes of mind, with no accumulated angle.
          f.side=atan2(f.z-z,f.x-x)+(rng()-.5)*2.65;
        }
        const lag=.32+.7*f.temper;
        depth=min(-.27,f.depth+.41);
        const m=1-depth/1.54;
        dx=cx+(x-cx+cos(f.side)*f.range-.83*guest.v[0]*lag+.09*wave)*m-f.wx;
        dz=cz+(z-cz+sin(f.side)*f.range-.83*guest.v[1]*lag+.09*sway)*m-f.wz;
        const d=hypot(dx,dz);
        const k=min(1.6,(.97+.43*f.temper)/(d+.001));
        vx=dx*k+guest.v[0]*.87*m;vz=dz*k+guest.v[1]*.87*m;
        hold=(1-smooth((d-.13)/.45))*(1-smooth(guest.speed/.55));
        facing=atan2(x-f.x,f.z-z)+.25*wave;
        rate=3.9;
      }
      let yaw=atan2(vx,-vz),speed=min(1.52,hypot(vx,vz));
      if(hold>0){
        yaw+=angle(facing-yaw)*hold;
        speed*=1-.91*hold;
      }
      if(burst){
        yaw=f.escape+.12*wave;
        speed=1.48+min(1,(f.flee-t)*1.7)*(.8+.83*f.temper);
        rate=11.5;accel=8.8;
      }
      if(!burst&&t<f.veer){
        yaw=f.detour+.13*wave;
        speed=max(speed,.81);
      }
      if(danger){
        const dx=f.x-danger.p[0],dz=f.z-danger.p[1];
        const out=atan2(dx,-dz),offset=angle(yaw-out);
        // Commit to one escape heading past the hazard. Carry on past
        // the boundary before rejoining so there is no circular queue.
        if(t>=f.veer&&!burst&&abs(offset)>1.3){
          const side=abs(offset)>2.78?Math.sign(sin(f.seed)):Math.sign(offset);
          f.detour=out+side*(.75+.47*f.temper);
          f.veer=t+.87+.83*f.temper;
          yaw=f.detour;
        }
        const cap=clamp((nearest-1.16)*1.45,.45,1.46);
        yaw=out+clamp(angle(yaw-out),-cap,cap);
        speed=max(speed,nearest<1.4?2.1:.84);
        rate=10.5;accel=8;
      }
      // Steering from collision forecasting combines with the desired
      // guest/leader course; escape from active visitors still has priority.
      const weight=danger?.44:1;
      let X=sin(yaw)*speed+f.avoidX*weight,Z=-cos(yaw)*speed+f.avoidZ*weight;
      let climb=clamp((depth+.055*wave-f.wy)*1.25,-.64,.64)+f.avoidY*weight;
      if(burst||danger)climb*=.32;
      if(f.rayWeight>.005){
        const k=f.rayWeight*(danger?.66:1);
        X+=(f.safeX-X)*k;Z+=(f.safeZ-Z)*k;climb+=(f.safeY-climb)*k;
        rate=max(rate,4.8);accel=max(accel,5.1);
      }
      const cap=burst?3.15:danger||f.rayWeight>.1?2.8:1.85;
      const turn=swim(f,dt,atan2(X,-Z),min(cap,hypot(X,climb,Z)),climb,rate,accel,room.center);
      f.phase=(f.phase+dt*(3.25+1.97*f.temper+f.speed*5.4+min(3,abs(turn))))%tau;
    }
    advanceDeep(dt,t);
    phase=profile?.now();
    avoid.separate(t,dt,4,profile);
    profile?.end('avoidance',phase);
    profile?.end('contacts',phase);
    const rate=dt?1/dt:0,k=1-exp(-12*dt);
    for(const f of all){
      if(f.formation)continue;
      // Measure actual displacement, including the very small final
      // contact corrections, for the next forecast.
      f.vx+=(clamp((f.wx-f.oldWX)*rate,-4,4)-f.vx)*k;
      f.vy+=(clamp((f.wy-f.oldWY)*rate,-3,3)-f.vy)*k;
      f.vz+=(clamp((f.wz-f.oldWZ)*rate,-4,4)-f.vz)*k;
    }
    fish.forEach(toFloor);
  }
  return function advance(dt,t,profile){
    now=t;
    for(const r of tide.runs){
      if(r.sent)continue;
      r.sent=true;
      for(const f of fish)if(hypot(f.x-r.p[0],f.z-r.p[1])<(r.jump?2.5:2.14)+f.temper*.72)
        startle(f,...r.p,t,r.jump);
    }
    const n=max(1,Math.ceil(dt*40));
    for(let s=1;s<=n;s++)step(dt/n,t-dt+dt*s/n,profile);
    for(let i=0;i<fish.length;i++){
      const f=fish[i],k=i*8;
      poses[k]=f.wx;poses[k+1]=f.wy;poses[k+2]=f.wz;poses[k+3]=f.size;
      poses[k+4]=f.yaw;poses[k+5]=f.pitch;
      poses[k+6]=f.home+(2+f.link-f.home)*f.interest;poses[k+7]=f.phase;
    }
    let freeBackground=0;
    for(let i=0;i<deep.length;i++){
      const f=deep[i],k=i*6;
      if(!f.formation)freeBackground++;
      deepPoses[k]=Math.round(f.wx*1000)||0;deepPoses[k+1]=Math.round(f.wy*1000)||0;deepPoses[k+2]=Math.round(f.wz*1000)||0;
      deepPoses[k+3]=Math.round(angle(f.yaw)*1000)||0;deepPoses[k+4]=Math.round(f.pitch*1000)||0;deepPoses[k+5]=Math.round(f.phase*1000)||0;
    }
    tide.freeBackground=freeBackground;
  };
}

// A single projection correction per swimmer, shared by every gallery
// surface. Floor-going fish keep an almost overhead silhouette independently
// of visitor state. The taper begins *outside* the gallery footprint, so an
// animal straddling a seam never toggles between two different geometries.
export function floorOrientation({floor,center:[cx,cz]}){
  const edges=floor.map(([x,z],i)=>{
    const [a,b]=floor[(i+1)%floor.length];
    const nx=z-b,nz=a-x;
    const sign=Math.sign(nx*(cx-x)+nz*(cz-z))/hypot(nx,nz);
    return [x,z,nx*sign,nz*sign];
  });
  return (X,Y,Z)=>{
    // Leave plenty of clearance from the projection eye: the shear
    // denominator is always >= .64 m whenever the correction is active.
    if(Y>=.90)return 0;
    const k=1.54/(1.54-Y),x=cx+(X-cx)*k,z=cz+(Z-cz)*k;
    let margin=Infinity;
    for(const [a,b,nx,nz] of edges)margin=min(margin,nx*(x-a)+nz*(z-b));
    // Full strength on the floor and just across its edge, then a broad
    // smooth taper into genuine wall swimmers and higher water.
    return .96*smooth((margin+1.65)/1.20)*(1-smooth((Y-.12)/.78));
  };
}

export function schools(room){
  const orientation=floorOrientation(room),overhead=new Float32Array(3200);
  const samples=deepPopulation(),data=new Float32Array(8*3200);
  // Consume simulation-owned poses for both shallow and distant schools.
  // No local integration: a newly connected operator sees the same fish.
  return function update({tide}){
    for(let i=0;i<deepCount;i++){
      const f=samples[i],k=8*i,j=i*6,d=tide.deep;
      data[k]=d[j]*.001;data[k+1]=d[j+1]*.001;data[k+2]=d[j+2]*.001;data[k+3]=f.size;
      data[k+4]=d[j+3]*.001;data[k+5]=d[j+4]*.001;data[k+6]=f.home;data[k+7]=d[j+5]*.001;
    }
    data.set(tide.fish,8*deepCount);
    const count=deepCount+tide.fish.length/8;
    for(let i=deepCount;i<count;i++){
      const j=i*8;
      overhead[i]=orientation(data[j],data[j+1],data[j+2]);
    }
    return {data,count,overhead};
  };
}
