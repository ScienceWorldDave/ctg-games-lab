import {randomStream} from './pelagia-mesh.js';
import {clamp} from './game.js';

const {cos,sin,PI,atan2,hypot,abs,exp,min,max}=Math;
const tau=2*PI;
const angle=a=>atan2(sin(a),cos(a));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const deepCount=1728,pods=10,perPod=30;
export const nearCount=pods*perPod;

// Coordinates for the shallow shoals are measured on the floor, so the
// avoidance distance is the same in metres under each off-axis camera.
// Each shoal crosses the shallows and climbs into open water on the far side.
function course(p,t){
  const a=t*p.rate+p.phase,b=2*a+p.bend;
  const x=5.93*sin(a),z=p.offset+1.52*cos(b)+.65*sin(a*3);
  const dx=5.93*cos(a)*p.rate,dz=(-3.04*sin(b)+1.95*cos(3*a))*p.rate;
  p.x=p.cx+x*p.c-z*p.s;p.z=p.cz+x*p.s+z*p.c;
  p.vx=dx*p.c-dz*p.s;p.vz=dx*p.s+dz*p.c;
}
export function shallows(room,tide){
  const [cx,cz]=room.center,rng=randomStream(86511);
  const leaders=Array.from({length:pods},(_,i)=>{
    const a=i*2.4;
    const p={cx,cz,c:cos(a),s:sin(a),rate:.116+.049*rng(),phase:tau*(i+.28)/pods,
      bend:tau*rng(),offset:1.24*(2*rng()-1)};
    course(p,0);return p;
  });
  const fish=Array.from({length:nearCount},(_,i)=>{
    const leader=leaders[Math.floor(i/perPod)];
    const ox=(rng()+rng()-1)*1.65,oz=(rng()+rng()-1)*1.26;
    return {leader,ox,oz,x:leader.x+ox,z:leader.z+oz,y:-.58-.32*rng(),pitch:0,
      size:.235+.167*rng(),depth:-.48-.38*rng(),yaw:atan2(leader.vx,-leader.vz),
      bearing:atan2(leader.vx,-leader.vz),speed:hypot(leader.vx,leader.vz),phase:tau*rng(),temper:rng(),seed:tau*rng(),
      next:.28+rng()*1.35,until:0,flee:0,escape:0,veer:0,detour:0,guest:null,
      side:0,watch:0,interest:0,link:0,home:leader===leaders[4]||leader===leaders[7]?1:0};
  });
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
  const sx=new Float32Array(nearCount),sz=new Float32Array(nearCount);
  function step(dt,t){
    for(const p of leaders)course(p,t);
    for(const c of tide.currents)c.visiting=0;
    for(const f of fish){
      if(f.guest){
        const c=f.guest;
        if(!c.calm||t>f.until||hypot(f.x-c.p[0],f.z-c.p[1])>5.1)leave(f,t);
        else c.visiting++;
      }
    }
    // Resolve close neighbours in pairs, before anyone moves. A fish
    // swimming under a neighbour at another depth can pass unimpeded.
    sx.fill(0);sz.fill(0);
    for(let i=0;i<nearCount;i++){
      const a=fish[i];
      for(let j=0;j<i;j++){
        const b=fish[j],dx=a.x-b.x;
        if(abs(dx)>.31)continue;
        const dz=a.z-b.z,dy=a.y-b.y,d2=dx*dx+dz*dz+dy*dy;
        if(d2>.096)continue;
        const k=.24/Math.sqrt(d2+.0005)-.76;
        sx[i]+=k*dx;sz[i]+=k*dz;sx[j]-=k*dx;sz[j]-=k*dz;
      }
    }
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
      let dx=p.x+f.ox+.21*wave-f.x,dz=p.z+f.oz+.23*sway-f.z;
      const catchup=min(1,1.15/(hypot(dx,dz)+.001));
      let vx=p.vx+dx*catchup,vz=p.vz+dz*catchup;
      let facing,hold=0;
      if(guest){
        const [x,z]=guest.p;
        if(t>f.watch){
          f.watch=t+1.3+2.8*rng();f.range=.36+.73*rng();
          // Intermittent small changes of mind, with no accumulated angle.
          f.side=atan2(f.z-z,f.x-x)+(rng()-.5)*2.65;
        }
        const lag=.32+.7*f.temper;
        dx=x+cos(f.side)*f.range-.83*guest.v[0]*lag+.09*wave-f.x;
        dz=z+sin(f.side)*f.range-.83*guest.v[1]*lag+.09*sway-f.z;
        const d=hypot(dx,dz);
        const k=min(1.6,(.97+.43*f.temper)/(d+.001));
        vx=dx*k+guest.v[0]*.87;vz=dz*k+guest.v[1]*.87;
        hold=(1-smooth((d-.13)/.45))*(1-smooth(guest.speed/.55));
        facing=atan2(x-f.x,f.z-z)+.25*wave;
        rate=3.9;
      }
      vx+=sx[i]*2.3;vz+=sz[i]*2.3;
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
      const turn=angle(yaw-f.yaw);
      f.yaw+=clamp(turn,-rate*dt,rate*dt);
      // Brake before turning, then accelerate with a burst of tailbeats.
      speed*=1-.86*smooth((abs(turn)-.42)/1.95);
      f.speed+=(speed-f.speed)*(1-exp(-accel*dt));
      const oldX=f.x,oldZ=f.z;
      f.x+=sin(f.yaw)*f.speed*dt;f.z-=cos(f.yaw)*f.speed*dt;
      const close=guest?1-smooth((hypot(f.x-guest.p[0],f.z-guest.p[1])-1.15)/1.9):0;
      f.interest+=(close-f.interest)*(1-exp(-(guest?2.6:1.32)*dt));
      f.link+=((guest?.link||0)-f.link)*(1-exp(-1.6*dt));
      const offshore=smooth((hypot(f.x-cx,f.z-cz)-4.2)/3);
      const depth=f.depth+.41*f.interest+.055*wave+1.84*offshore;
      const y=f.y;
      f.y+=clamp((depth-y)*(1-exp(-2.1*dt)),-.92*dt,.92*dt);
      const m=1-min(0,f.y)/1.54,prev=1-min(0,y)/1.54;
      const X=cx+(f.x-cx)*m,Z=cz+(f.z-cz)*m;
      const dx3=X-(cx+(oldX-cx)*prev),dz3=Z-(cz+(oldZ-cz)*prev);
      const swim=dt?hypot(dx3,dz3,f.y-y)/dt:0;
      const pitch=atan2(f.y-y,.19*dt+hypot(dx3,dz3));
      // Slow vertical movements change parallax. At a hover the head
      // follows the visitor rather than flipping with that tiny drift.
      const correction=clamp(angle(atan2(dx3,-dz3)-f.yaw),-.8,.8)*smooth((f.speed-.3)/.75);
      f.bearing+=clamp(angle(f.yaw+correction-f.bearing),-rate*dt,rate*dt);
      f.pitch+=(clamp(pitch,-.78,.78)-f.pitch)*(1-exp(-6*dt));
      f.phase=(f.phase+dt*(3.25+1.97*f.temper+min(18,swim*5.4)+min(3,abs(turn))))%tau;
      const colour=f.home+(2+f.link-f.home)*f.interest;
      const k=i*8;
      poses[k]=X;poses[k+1]=f.y;poses[k+2]=Z;poses[k+3]=f.size;
      poses[k+4]=f.bearing;
      poses[k+5]=f.pitch;poses[k+6]=colour;poses[k+7]=f.phase;
    }
  }
  return function advance(dt,t){
    for(const r of tide.runs){
      if(r.sent)continue;
      r.sent=true;
      for(const f of fish)if(hypot(f.x-r.p[0],f.z-r.p[1])<(r.jump?2.5:2.14)+f.temper*.72)
        startle(f,...r.p,t,r.jump);
    }
    const n=max(1,Math.ceil(dt*40));
    for(let s=1;s<=n;s++)step(dt/n,t-dt+dt*s/n);
  };
}

// Weight the overhead view at the fish's projected footprint. Fade out
// before any part of the fish can span the floor and a wall.
export function floorOrientation({floor,center:[cx,cz]}){
  const edges=floor.map(([x,z],i)=>{
    const [a,b]=floor[(i+1)%floor.length];
    const nx=z-b,nz=a-x;
    const sign=Math.sign(nx*(cx-x)+nz*(cz-z))/hypot(nx,nz);
    return [x,z,nx*sign,nz*sign];
  });
  return (X,Y,Z,visitors)=>{
    if(Y>=0)return 0;
    const k=1.54/(1.54-Y),x=cx+(X-cx)*k,z=cz+(Z-cz)*k;
    let margin=Infinity,near=0;
    for(const [a,b,nx,nz] of edges)margin=min(margin,nx*(x-a)+nz*(z-b));
    if(margin<=.24)return 0;
    for(const {p,fade} of visitors){
      const distance=hypot(p[0]-x,p[1]-z);
      near=max(near,fade*(1-smooth((distance-.42)/1.38)));
    }
    return smooth((margin-.24)/.48)*smooth(-Y/.09)*(.42+.56*near);
  };
}

export function schools(room){
  const orientation=floorOrientation(room),overhead=new Float32Array(3200);
  const rng=randomStream(91343);
  const samples=Array.from({length:deepCount},()=>[rng(),rng(),rng(),rng(),rng(),rng()]);
  const [cx,cz]=room.center,data=new Float32Array(8*3200);
  // Orient the deeper schools along the true tangent of their undulating
  // paths. Each swimmer has its own continuous body-wave phase.
  return function update({tide,time:t}){
    const hero=tide.rays[0].p;
    for(let i=0;i<deepCount;i++){
      const [a,b,c,d,e,f]=samples[i],j=i%7,u=a+b-1,dir=j%2?1:-1;
      const rate=.088+.016*(j%3),theta=dir*(t*rate+j*2.47+u*1.4)+.017*cos(t+tau*c);
      const turn=dir*rate-.017*sin(t+tau*c);
      const r=8.85+2*(j%4)+1.6*(e-.5)+1.28*sin(3*theta+j);
      const dr=3.84*cos(3*theta+j)*turn;
      const x=cx+sin(theta)*r,z=cz-cos(theta)*r;
      const dx=sin(theta)*dr+cos(theta)*r*turn,dz=-cos(theta)*dr+sin(theta)*r*turn;
      const w=4*theta+j+t*.28;
      const y=1.52+(j%3)*1.08+1.04*sin(w)+(c+d-1)*1.14+.085*sin(2*t+f*tau);
      const dy=1.04*cos(w)*(4*turn+.28)+.17*cos(2*t+f*tau);
      const gap=clamp(1-hypot(x-hero[0],y-hero[1],z-hero[2])/3);
      const k=8*i;
      data[k]=x;data[k+1]=y+gap*gap*(c>.5?1.6:-1.32);data[k+2]=z;
      data[k+3]=.135+f*.226;data[k+4]=atan2(dx,-dz);data[k+5]=atan2(dy,hypot(dx,dz));
      data[k+6]=j===4?1:0;data[k+7]=(f*61+t*(7+4*b))%tau;
    }
    data.set(tide.fish,8*deepCount);
    const count=deepCount+tide.fish.length/8;
    for(let i=deepCount;i<count;i++){
      const j=i*8;
      overhead[i]=orientation(data[j],data[j+1],data[j+2],tide.currents);
    }
    return {data,count,overhead};
  };
}
