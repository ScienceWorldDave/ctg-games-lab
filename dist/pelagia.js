// The operator receives the shallow shoals' poses from the projection.
import {treasure} from './pelagia-treasure.js';
import {shallows} from './pelagia-school.js';
import {inside,clamp,sub,length,unit,rayHit,move} from './game.js';

const {sin,cos,PI}=Math;
const slowSpeed=1.05,runSpeed=1.65,quietTime=5;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const blend=(a,b,s)=>a.map((x,i)=>x+(b[i]-x)*s);
export function pelagia(room,cue=()=>{}){
  const [cx,cz]=room.center;
  const tide={currents:[],runs:[],rays:[],pass:null,status:'Open water'};
  const encounter=treasure(room,tide,cue);
  const advance=shallows(room,tide),alarms=new Map();
  tide.pearl=0;
  let lastCue=-1,nextCall=1.7,open=false;
  const game={id:'pelagia',garden:false,era:0,level:1,time:0,tide,charge:new Map(),tick,jump,fire:()=>false};
  function shoal(p,dx,dz,jump=false){
    const time=game.time;
    const dir=unit([dx,dz]);
    const hit=rayHit(p,dir,room);
    if(length(dir)<.1||jump&&hit.wall<0)return false;
    tide.runs.push({p:[...p],dir,time,jump});
    if(tide.runs.length>12)tide.runs.shift();
    if(time-lastCue>.22){cue('rush',p);lastCue=time;}
    return true;
  }
  function jump(p){
    const c=tide.currents.find(v=>v.id===p.id);
    if(!inside(p.point,room,0)||game.time<(c?.ready??0))return false;
    const d=c&&c.speed>.24?c.v:sub(room.center,p.point);
    if(!shoal(p.point,...(length(d)<.45?[.12,-1]:d),true))return false;
    if(c)c.ready=game.time+1.6;
    return true;
  }
  function orbit(t,j){
    const a=j?3.6-t*.173:t*.222-.23;
    const r=j?8.1:7.05;
    return [cx+sin(a)*r,1.57+.63*sin(t*.55+1.5*j)+.36*cos(3*a),cz-cos(a)*r*.92];
  }
  let timing;
  function pose(t,j){
    const p=tide.pass;
    if(j||!p)return orbit(t,j);
    const u=(t-p.time)*2/p.duration-1;
    if(Math.abs(u)>=1)return orbit(t,0);
    // Allocate more time to high-curvature parts of a pass. Keeping the
    // schedule local avoids sending a path table over the operator link.
    if(timing?.pass!==p)timing={pass:p,incoming:clock(p,-1),outgoing:clock(p,1)};
    const curve=u<0?timing.incoming:timing.outgoing;
    const scaled=Math.abs(u)*(curve.length-1),k=Math.floor(scaled);
    const e=curve[k]+(curve[k+1]-curve[k])*(scaled-k);
    return span(p,u<0?-1:1,e);
  }
  function clock(p,sign){
    const n=96,cost=[0];
    let last;
    for(let i=0;i<n;i++){
      const a=span(p,sign,i/n),b=span(p,sign,(i+1)/n);
      const yaw=Math.atan2(b[0]-a[0],a[2]-b[2]);
      const angle=last===undefined?0:yaw-last;
      const rate=Math.abs(Math.atan2(sin(angle),cos(angle)))*n*2/p.duration;
      cost.push(cost[i]+Math.hypot(.65,rate/.62));
      last=yaw;
    }
    const schedule=[0];
    for(let i=1,j=1;i<n;i++){
      const goal=cost[n]*i/n;
      while(cost[j]<goal)j++;
      const e=(j-1+(goal-cost[j-1])/(cost[j]-cost[j-1]))/n;
      // Blend back to the patrol's speed at each join.
      const u=i/n;
      schedule.push(u+(e-u)*smooth(u/.16)*smooth((1-u)/.14));
    }
    schedule.push(1);
    return schedule;
  }
  function span(p,sign,e){
    // Two Hermite spans share the same tangent beneath the visitors.
    // At entry and exit both velocity and position match the patrol.
    const start=orbit(p.time,0),finish=orbit(p.time+p.duration,0);
    const end=sign<0?start:finish,when=sign<0?p.time:p.time+p.duration;
    const pre=orbit(when-.01,0),post=orbit(when+.01,0);
    const center=[p.x,-.63,p.z];
    const path=center.map((v,k)=>{
      // Shorten the centre tangent for a dive near the rim. A long
      // tangent there causes a stall followed by a very tight hook.
      const tangent=(finish[k]-start[k])*p.tangent*sign;
      const velocity=(post[k]-pre[k])*p.duration*25*sign;
      return v+(end[k]-v)*smooth(e)+e*(1-e)*((1-e)*tangent-e*velocity);
    });
    // Sample the patrol height near each end only. A complete vertical
    // oscillation during the approach can otherwise pitch the ray abruptly.
    const edge=orbit(when,0)[1],s=clamp((e-.24)/.76);
    const rise=(post[1]-pre[1])*p.duration*25*sign*.76;
    path[1]=-.63+(edge+.63)*smooth(s)-rise*s*s*(1-s);
    return path;
  }
  // Look along a broad section of the path. Integrate yaw on the circle
  // and ease angular velocity rather than snapping to the local derivative.
  function animate(j,dt){
    const t=game.time,p=pose(t,j),b=pose(t+1.02,j),a=pose(t-.54,j);
    const dx=b[0]-a[0],dz=b[2]-a[2];
    const incline=clamp(Math.atan2(b[1]-a[1],Math.hypot(dx,dz)),-.56,.56);
    const heading=Math.atan2(dx,-dz);
    const prev=tide.rays[j];
    const delta=heading-(prev?.yaw??heading);
    const desired=clamp(Math.atan2(sin(delta),cos(delta))*4.7,-.72,.72);
    const turn=prev?prev.turn+(desired-prev.turn)*(1-Math.exp(-6*dt)):0;
    const yaw=prev?prev.yaw+turn*dt:heading;
    const pitch=prev?prev.pitch+clamp((incline-prev.pitch)*(1-Math.exp(-3.9*dt)),-.42*dt,.42*dt):incline;
    const roll=clamp(-1.46*turn+(j?.13:-.16)+.105*sin(t*.77+1.3*j),-.64,.64)*smooth((p[1]+.62)/1.4);
    const bank=prev?prev.bank+clamp((roll-prev.bank)*(1-Math.exp(-2.6*dt)),-.51*dt,.51*dt):roll;
    return {p,pitch,yaw,bank,turn,phase:t*(j?1.65:1.92)+j*2.4,size:j?.68:1};
  }
  function tick(dt,players){
    const now=game.time+=dt;
    for(const c of tide.currents){c.active=false;c.calm=false;}
    for(const [id,last] of alarms)if(now-last>quietTime+1)alarms.delete(id);
    for(const {point,id} of players){
      if(!inside(point,room,0))continue;
      let c=tide.currents.find(o=>o.id===id);
      if(!c){
        c={id,p:[...point],v:[0,0],speed:0,born:now,ready:now+.3,rest:0,fade:0,lastVisit:-100,invite:now+.24,shy:alarms.has(id)};
        tide.currents.push(c);
        if(now-lastCue>.18){cue('shoal',point);lastCue=now;}
      }
      const d=sub(point,c.p),k=1-Math.exp(-15*dt);
      c.p=blend(c.p,point,k);
      // Use the actual step response of the position filter. A fixed
      // multiplier here overestimates a walk at low projection frame rates.
      c.v=blend(c.v,d.map(x=>clamp(x*k/(dt||1),-4,4)),1-Math.exp(-10*dt));
      c.speed=length(c.v);
      c.active=true;
      if(c.speed>runSpeed&&!c.shy){
        shoal(c.p,...c.v);
        c.ready=now+1.25;
      }
      // The clock starts when the visitor actually slows. Any faster
      // movement during recovery restarts the full quiet interval.
      if(c.speed>runSpeed||c.shy&&c.speed>slowSpeed){
        alarms.set(id,now);
        c.quietSince=null;
      }
      if(alarms.has(id)&&c.speed<=slowSpeed){
        c.quietSince??=now;
        if(now-c.quietSince>=quietTime)alarms.delete(id);
        else alarms.set(id,now);
      }
      c.shy=alarms.has(id);
      c.calm=!c.shy&&c.speed<=slowSpeed&&now-c.born>=.24;
      c.rest=c.shy?0:c.speed<.42?c.rest+dt:Math.max(0,c.rest-4*dt);
      c.fade=clamp(c.fade+dt*2.6);
    }
    for(const c of tide.currents)if(!c.active){
      c.fade-=dt*1.8;
      c.quietSince=null;
    }
    if(tide.currents.length>20)tide.currents.sort((a,b)=>Number(a.active)-Number(b.active));
    tide.currents=tide.currents.filter(c=>c.fade>0||c.active).slice(-20);
    tide.runs=tide.runs.filter(r=>now-r.time<4.8);
    const still=tide.currents.filter(c=>c.active&&c.rest>.8);
    for(const c of tide.currents)c.link=0;
    let best,score=-Infinity;
    for(const c of still){
      const near=still.filter(b=>length(sub(b.p,c.p))<2.35);
      c.link=near.length>1?1:0;
      if(!c.link&&c.rest<3)continue;
      const s=Math.min(3,near.length)*2+Math.min(30,now-c.lastVisit);
      if(s>score){best=near;score=s;}
    }
    if(tide.pass&&now-tide.pass.time>=tide.pass.duration)tide.pass=null;
    if(!tide.pass&&best&&now>=nextCall){
      const [x,z]=[0,1].map(i=>best.reduce((s,c)=>s+c.p[i],0)/best.length);
      // Convert the desired foot position to the animal's swimming depth.
      const stretch=Math.min(1+.63/1.54,3.83/Math.max(.01,Math.hypot(x-cx,z-cz)));
      tide.pass={x:cx+clamp((x-cx)*stretch,-4.2,4.2),z:cz+clamp((z-cz)*stretch,-3.6,3.6),
        tangent:.55-.22*clamp(Math.hypot(x-cx,z-cz)*stretch/3.83)**2,
        focus:[x,z],time:now,duration:Math.PI/.222,group:best.length};
      for(const c of best)c.lastVisit=now;
      nextCall=now+tide.pass.duration+3;
      cue('call',[x,z],best.length);
    }
    let pearl=0;
    for(const c of tide.currents){
      c.limit=c.link?11:c.rest>.65?8:5;
      if(c.active)pearl=Math.max(pearl,smooth((.62-length(sub(c.p,room.center)))/.36));
    }
    tide.pearl+=(pearl-tide.pearl)*(1-Math.exp(-4*dt));
    if(!open&&tide.pearl>.67){cue('pearl',room.center);open=true;}
    if(tide.pearl<.14)open=false;
    tide.rays=[animate(0,dt),animate(1,dt)];
    encounter(now);
    advance(dt,now);
    const p=tide.pass;
    if(p&&!p.sounded&&now-p.time>p.duration*.32){p.sounded=true;cue('dive',p.focus,p.group);}
    tide.status=tide.currents.some(c=>c.active&&c.shy)?'Fish keeping their distance':p?(now-p.time>p.duration*.65?'Returning to the reef':p.group>1?'Group dive':'Manta diving'):
      tide.currents.some(c=>c.visiting)?'Curious fish':tide.runs.length?'School in flight':'Open water';
  }
  tick(0,[]);
  return game;
}

// Only the first pair is choreographed. Additional simulator visitors
// keep the lab's usual independent wandering behaviour.
export function swimDemo(player,index,room,time,dt,now,speed=1.35){
  const t=time%24;
  const entry=[[3.25,4.82],[6.83,4.9]];
  const meeting=[room.center,[6.24,3.85]];
  const exit=[[2.55,2.38],[6.45,2.33]];
  const dash=t>13.8&&t<=17.4;
  const dest=t>17.4?entry[index]:dash?exit[index]:meeting[index];
  if(!player.travel&&time<.1)player.point=[...entry[index]];
  const d=sub(dest,player.point);
  // Approach quietly, dash away, then give the fish time to return.
  const pace=speed*(dash?1.72:.59);
  const step=Math.min(1,dt*pace/(length(d)||1));
  move(player,blend(player.point,dest,step),room,.16,now);
}
