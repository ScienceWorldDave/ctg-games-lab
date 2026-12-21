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
    if(event.age<3.04&&age>=3.04)cue('reach',[5.6,0]);
    if(event.age<shut&&age>=shut)cue('clunk',[5.6,0]);
    if(event.age<returnAt&&age>=returnAt)cue('return',foot);
    if(event.age<15.65&&age>=15.65)cue('bury',foot);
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
  // The flounder knocks the lid open. Hold until the distal suckers have
  // wrapped the brass, then let the lid gather speed through release.
  const fall=clamp((age-5.04)/(shut-5.04));
  const lid=1.81*beat(impact,impact+.49)*(1-fall*fall*(1.86-.86*fall))
    +.113*sin(10.4*(lidAge-.49))*Math.exp(-3.73*Math.max(0,lidAge-.49))
      *beat(impact+.35,impact+.51)*(1-beat(2.88,3.5));
  // Overlap the two parts of the reach. The tip is still curled as
  // the proximal bend starts to travel up and over the rim.
  const lift=clamp((age-3.04)/1.095),extend=clamp((age-3.695)/.874);
  const retract=clamp((age-5.868)/.692);
  const reach=beat(3.04,4.628)*(1-ease(retract));
  const grip=beat(4.446,5.021)*(1-beat(5.65,5.998));
  const load=beat(5.04,5.63)*(1-beat(5.97,6.32));
  // Only the mantle wall expands on ventilation. Light reaching the
  // den briefly narrows the eyes and brings up the red pigmentation.
  const phase=3.17*time+.31*sin(time*1.24);
  const breath=.029*sin(phase)+.007*sin(phase*2+.6);
  // Ease off the front of the chest, look towards the moving arm and
  // brace against the pull. Retain a small offset after settling.
  const shift=beat(2.11,2.96)-.69*beat(4.83,5.92)-.31*beat(6.04,6.54);
  const look=beat(2.58,3.82)-beat(5.47,6.35);
  const settle=beat(1.81,2.33)-beat(2.33,2.96);
  const head={
    slide:.055*shift+.019*look-.028*load+.009*sin(phase-.8),
    dip:-.024*settle+.016*look-.022*load+.36*breath,
    draw:-.035*settle-.033*look+.023*load+.01*sin(phase+.62),
    roll:-.063*shift+.041*load+.015*sin(phase-.41),
    yaw:.154*look-.038*settle+.018*sin(phase-.97)
  };
  const aperture=1-.23*beat(2.04,2.47)*(1-beat(2.66,3.84))-.082*load;
  const flush=.67*beat(2.06,2.84)*(1-beat(4.72,6.29));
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
      const p=bezier(home,[home[0]+1.08,-.96,home[2]-2.96],local(-2.08,1.17,3.58),local(.068,1.23,1.252),u);
      p[0]+=.095*sin(5*PI*u)*sin(PI*u);p[1]+=.31*sin(PI*u)+.85*sin(PI*u)**2*ease(u/.65);
      return p;
    }
    // Turn on edge and slip down the channel between the folded arm and hood.
    return bezier(local(.068,1.23,1.252),local(.643,1.814,.747),local(.692,1.683,.019),local(.609,.49,-.248),clamp((t-impact)/.47));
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
  const roll=fleeing?-.82*beat(.52,1.37)-.71*beat(1.605,1.921):returning?.56*(1-beat(13.7,15.5)):0;
  return {lid,lift,extend,retract,reach,grip,load,head,aperture,breath,flush,age,time,fish:{p,yaw,pitch,roll,buried,kick,visible:age<dartEnd||returning,
    power:swim?(returning?.46*(1-beat(15.39,land))+kick:.96*beat(0,.108)):0}};
}
