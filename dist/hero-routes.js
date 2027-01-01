import {circuit} from './pelagia-navigation.js';
import {frames} from './spatial.js';
import {entrance,doorway} from './school-migration.js';
import {turtlePose} from './pelagia-turtle-route.js';
import {firstBroadside,whalePass} from './pelagia-whale.js';
import {duration,heroes} from './hero-design.js';

const {abs,atan2,cos,hypot,min,max,PI,sin}=Math;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const wrap=t=>atan2(sin(t),cos(t));
const speeds={turtle:.94,ray:2.05,shark:1.62};
const radius=(id,s={})=>id==='turtle'?max(1,s.flippers||1):id==='ray'?2.9*(s.span||1):6.4*(s.length||1);
const names=heroes.map(h=>h.id);

// Keep the interactive manta's clock, invitations and audio untouched.
// Guests occupy the second ray, turtle and whale routes. Mirror the first
// shark broadside so the nose continues left from the school entrance.
export function heroRoutes(room,tide,nav){
  const wall=frames(room)[entrance],queue=[],active=new Map(),known=new Set();
  const tracks={
    turtle:t=>turtlePose(room.center,33+t),
    ray:t=>nav.pose(61+t,1),
    shark:t=>{
      const a=whalePass(room.center,firstBroadside-6+t);
      if(!a)return null;
      a.p[0]=2*room.center[0]-a.p[0];a.yaw=-a.yaw;a.bank=-a.bank;
      delete a.spine;
      return a;
    }
  };
  function native(id,t){
    if(id==='ray')return nav.pose(t,1);
    if(id==='turtle')return turtlePose(room.center,t);
    const a=whalePass(room.center,max(0,t));
    if(a)delete a.spine;
    return a;
  }
  function enqueue(job,restored=false){
    if(known.has(job.id))return;
    known.add(job.id);if(known.size>32)known.delete(known.values().next().value);
    queue.push({id:job.id,start:job.start,style:job.style,restored});
  }
  function plan(job,start){
    const {style}=job,id=style.species,track=tracks[id],end=track(0);
    const depth={ray:2.46,turtle:1.43,shark:4.14}[id];
    const reach=id==='shark'?6.4*style.length:id==='turtle'?.86+.48*(style.length-1):1.71;
    const from=doorway(room,wall,wall.w+reach/depth,id==='shark'?.64:.56,depth);
    const delta=end.p.map((x,i)=>x-from[i]),nominal=hypot(...delta)/speeds[id];
    const before=track(-.02),after=track(.02);
    const velocity=after.p.map((x,i)=>(x-before.p[i])/.04);
    // Cubic Hermite ramp. Both position and actual velocity match the
    // looping route at the merge. Start parallel to the school doorway.
    function path(age,seconds,positionOnly=false){
      if(age>=seconds){
        if(positionOnly&&id==='ray')return {p:nav.point(61+age-seconds,1)};
        return track(age-seconds);
      }
      const t=age/seconds,s=1-t,blend=smooth(t);
      const v0=wall.right.map(x=>-x*hypot(...delta)/seconds);
      const p=from.map((x,i)=>x+blend*delta[i]+age*s*(s*v0[i]-t*velocity[i]));
      const d=delta.map((x,i)=>6*t*s*x/seconds+s*(1-3*t)*v0[i]+t*(3*t-2)*velocity[i]);
      return {p,yaw:atan2(d[0],-d[2]),pitch:atan2(d[1],hypot(d[0],d[2])),
        bank:end.bank*blend+.115*sin(PI*t)**2,gate:t<.76?entrance:-1};
    }
    // Forecast a complete circuit, including the approach. Check
    // both resident and visitor paths, including their actual proportions.
    // Cache traffic for all candidate speeds. Never stop at the doorway.
    const traffic=[],horizon=id==='shark'?28:circuit;
    const clearance=radius(id,style);
    // When the animals overlap in plan, use their vertical thickness,
    // not the full body length, to score a pass at different depths.
    const height=(key,s)=>key==='shark'?max(1.3,1.7*(s?.tail??1)):
      key==='ray'?1.25*(s?.span??1):.6*(s?.flippers??1);
    const half=height(id,style);
    for(let age=0;age<nominal*1.36+horizon;age+=.5){
      const time=start+age,others=[[nav.point(time,0),2.9,1.25]];
      for(const key of names)if(key!==id){
        const guest=active.get(key),a=guest&&time>=guest.born?guest.at(time):native(key,time);
        if(a)others.push([a.p,radius(key,guest?.style),height(key,guest?.style)]);
      }
      traffic.push(others);
    }
    function encounters(age,seconds,visit){
      const a=path(age,seconds,true);
      if(!a)return;
      for(const [q,r,h] of traffic[Math.round(age*2)]){
        const xz=hypot(a.p[0]-q[0],a.p[2]-q[2])/(clearance+r+.4);
        if(xz>=1)continue;
        const dy=q[1]-a.p[1],vertical=(half+h+.45)*Math.sqrt(1-xz*xz);
        if(abs(dy)<vertical)visit(vertical,dy);
      }
    }
    let score=Infinity,seconds=nominal;
    for(let step=-5;step<=7;step++){
      const candidate=nominal*(1+.05*step);
      let cost=.02*step*step;
      for(let age=0;age<candidate+horizon;age+=.5){
        encounters(age,candidate,(h,y)=>{cost+=(age<candidate+5?3:1)*(h-abs(y))**2;});
      }
      if(cost<score){score=cost;seconds=candidate;}
    }
    // If every speed still meets traffic, round the closest crossings
    // with a gentle rise. Precompute the envelope, including its slope,
    // so drawing the five surfaces never runs the planner.
    const peaks=[];
    for(let age=0;age<seconds+horizon;age+=.5){
      encounters(age,seconds,(h,y)=>{
        const lift=min(4.5,h+y+.2),last=peaks.at(-1);
        if(!last||age-last.end>3)peaks.push({begin:age,end:age,lift});
        else{last.end=age;last.lift=max(lift,last.lift);}
      });
    }
    function rise(age){
      let high=0;
      for(const {begin,end,lift} of peaks){
        const ramp=id==='turtle'?5:4;
        // Repeat only the post-merge bumps on the 63-second circuits.
        const elapsed=id!=='shark'&&begin>=seconds&&age>begin?begin+(age-begin)%circuit:age;
        let gap=max(begin-elapsed,elapsed-end,0);
        if(id!=='shark'&&begin>=seconds)gap=min(gap,begin+circuit-elapsed);
        high=max(high,lift*smooth(1-gap/ramp));
      }
      return high*smooth(age/3);
    }
    const rate=id==='ray'?1.65:id==='shark'?2*PI/4.6:2*PI/4.2;
    return {...job,seconds,born:start,at(time){
      const age=time-start,a=path(age,seconds);
      if(!a)return null;
      if(peaks.length){
        a.p[1]+=rise(age);
        const speed=speeds[id];
        a.pitch=atan2(sin(a.pitch)*speed+(rise(age+.04)-rise(age-.04))/.08,cos(a.pitch)*speed);
      }
      // Match the incoming beat to travel speed, then ease to cruise cadence.
      const u=min(1,age/seconds);
      const phase=rate*(age-seconds+(nominal-seconds)*(u-.5*u*u-.5));
      if(id==='turtle')a.phase=age>=seconds?a.phase:end.phase+phase;
      else a.phase=end.phase+phase;
      return a;
    }};
  }
  function update(time,ms){
    if(!active.size&&!queue.length)return;
    const result={};
    for(let i=0;i<queue.length;){
      const job=queue[i],id=job.style.species,elapsed=ms-job.start;
      if(elapsed<duration&&!job.restored){i++;continue;}
      queue.splice(i,1);
      const age=job.restored?max(0,(elapsed-duration)/1000):min(.2,max(0,(elapsed-duration)/1000));
      active.set(id,plan(job,time-age));
    }
    for(const [id,job] of active){
      const a=job.at(time);
      result[id]={id:job.id,style:job.style,pose:a,visibility:1};
    }
    for(const job of queue){
      const t=(ms-job.start)/duration;
      if(t<0)continue;
      const id=job.style.species,current=result[id]??{pose:native(id,time)};
      // Bank away into deeper water while the new animal leaves the kiosk.
      if(current.pose){
        const a=current.pose,w=smooth(t);
        a.p[1]+=w*w*3;a.pitch+=w*.45;
        a.yaw+=wrap(atan2(a.p[0]-room.center[0],room.center[1]-a.p[2])-a.yaw)*w*.32;
      }
      current.visibility=1-smooth((t-.26)/.72);result[id]=current;
    }
    tide.heroes=result;
  }
  return {enqueue,update};
}
