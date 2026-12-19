import {clamp} from './game.js';
import {sandHeight} from './pelagia-mesh.js';

const {sin,cos,PI,hypot}=Math;
const ease=x=>{const u=clamp(x);return u*u*(3-2*u);};
export const impact=1.73,shut=6.65,returnAt=11.4,resetAt=17.3;

// The anchor is specified in floor coordinates. Put the fish back along
// that camera ray until it meets the rippled seabed, including at reset.
export function treasureSite({center:[cx,cz]}){
  const foot=[2.55,2.38];
  let y=-1.51,x,z;
  for(let i=0;i<6;i++){
    x=(foot[0]-cx)*(1-y/1.54);z=(foot[1]-cz)*(1-y/1.54);
    y=sandHeight(x,z)+.015;
  }
  const home=[cx+x,y,cz+z];
  // Wall 2 looks along -Z. Even the nearest foot of the coffer clears
  // the floor frustum. Its face points towards the shared projection eye.
  const anchor=[cx+1.58,-1.63,cz-9.65],yaw=-.16;
  const local=(a,b,c)=>[anchor[0]+a*cos(yaw)+c*sin(yaw),anchor[1]+b,anchor[2]-a*sin(yaw)+c*cos(yaw)];
  return {home,foot,anchor,yaw,local};
}

// The projection owns this clock. Live operators receive the same age,
// including when joining during a reveal. Require departure before rearming.
export function treasure(room,tide,cue){
  const {foot}=treasureSite(room);
  const event=tide.treasure={age:-1,armed:true};
  let start=0;
  return now=>{
    let nearest=Infinity;
    for(const c of tide.currents)if(c.active)nearest=Math.min(nearest,hypot(c.p[0]-foot[0],c.p[1]-foot[1]));
    if(event.age<0){
      if(nearest>1.28)event.armed=true;
      if(!event.armed||nearest>.85)return;
      start=now;event.armed=false;event.age=0;cue('flush',foot);
    }
    const age=now-start;
    if(event.age<impact&&age>=impact)cue('knock',[5.6,0]);
    if(event.age<shut&&age>=shut)cue('clunk',[5.6,0]);
    event.age=age>=resetAt?-1:age;
  };
}

function bezier(a,b,c,d,t){
  const u=1-t;
  return a.map((v,i)=>u*u*u*v+3*u*t*(u*b[i]+t*c[i])+t*t*t*d[i]);
}

export function treasurePose(site,age,time){
  const {home,local}=site;
  const beat=(a,b)=>ease((age-a)/(b-a));
  const lidAge=Math.max(0,age-impact);
  const lid=1.83*beat(impact,impact+.48)*(1-beat(5.88,shut))
    +.19*sin(13*lidAge)*Math.exp(-2.6*lidAge)*beat(impact,impact+.49)*(1-beat(3,4))
    +(age>shut&&age<shut+.18 ? .08*sin(PI*(age-shut)/.18):0);
  const rise=beat(2.08,2.98)*(1-beat(5.93,6.53));
  const reach=beat(4.72,5.68)*(1-beat(6.32,6.59));
  // Startle, hold the stare, then turn towards the arm pulling the lid.
  const blink=1-.51*(1-beat(2.54,2.96))-.49*beat(3.37,3.57)*(1-beat(3.57,3.94))
    -.23*beat(3.56,4.27)-.31*beat(5.88,6.38);
  const turn=-.193+.247*beat(2.83,3.62)+.245*beat(4.21,5.17)-.151*beat(5.32,5.95);
  const nod=.114-.139*beat(2.67,3.24)+.157*beat(3.41,4.16)-.21*beat(4.31,5.47)+.265*beat(5.7,6.33);
  const breath=.044*sin(3.89*time)+.073*(1-beat(3.14,3.59));
  const flush=beat(3.09,3.94)*(1-beat(5.47,6.48));
  const dartEnd=impact+.47,land=15.65;
  const fleeing=age>=0&&age<dartEnd,returning=age>=returnAt;
  const swim=fleeing||returning;
  const buried=age<0?1:1-beat(0,.28)+beat(land,resetAt-.12);
  // Cross the floor/wall join in world space. The nose hits the lip,
  // then rolls down inside as the lid gives way.
  function path(t){
    if(returning){
      // Brake into the sand with zero arrival velocity.
      const f=clamp((t-returnAt)/(land-returnAt)),brake=clamp((f-.79)/.21);
      const u=f+.21*brake*brake*(1-brake);
      const p=bezier(local(-.78,.81,-2.5),local(-5.38,3.82,3.65),[home[0]-3,-.52,home[2]+1.44],home,u);
      p[1]+=.145*sin(u*PI*4)*sin(u*PI);
      return p;
    }
    if(t<=impact){
      const u=clamp(t/impact);
      const p=bezier(home,[home[0]+1.08,-.96,home[2]-2.96],local(-3.6,1.25,3.1),local(-.22,1.19,1.21),u);
      p[0]+=.095*sin(5*PI*u)*sin(PI*u);p[1]+=.31*sin(PI*u)+.85*sin(PI*u)**2*ease(u/.65);
      return p;
    }
    return bezier(local(-.22,1.19,1.21),local(.11,1.56,.8),local(.05,1.5,-.07),local(.1,.51,-.06),clamp((t-impact)/.47));
  }
  const p=swim?path(age):home.slice();
  const t=returning?Math.min(land-.01,age):Math.max(.01,age);
  const a=path(t-.067),b=path(t+.067);
  const angle=Math.atan2(b[0]-a[0],a[2]-b[2]);
  const rest=Math.atan2(1.08,2.96);
  const yaw=returning?angle+Math.atan2(sin(rest-angle),cos(rest-angle))*beat(land-.55,land+.16):swim?angle:rest;
  const pitch=swim?Math.atan2(b[1]-a[1],hypot(b[0]-a[0],b[2]-a[2]))*(returning?1-beat(land-.55,land):beat(0,.24)):0;
  const kick=beat(land-.1,land+.35)*(1-beat(land+.92,resetAt));
  p[1]+=.079*(1-buried)+kick*.034*sin(age*24);
  const roll=fleeing?-.82*beat(.52,1.37)*(1-beat(impact,2.12)):returning?.56*(1-beat(13.7,15.5)):0;
  return {lid,rise,reach,blink,turn,nod,breath,flush,age,time,fish:{p,yaw,pitch,roll,buried,kick,visible:age<dartEnd||returning,
    power:swim?(returning?.46*(1-beat(15.39,land))+kick:.96*beat(0,.108)):0}};
}
