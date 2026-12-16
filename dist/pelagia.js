// Only the projection advances this state. The operator reconstructs the
// schools from this short list of currents, routes and animal poses.
import {inside,clamp,sub,length,unit,rayHit,move} from './game.js';

const {sin,cos,PI}=Math;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const blend=(a,b,s)=>a.map((x,i)=>x+(b[i]-x)*s);
export function pelagia(room,cue=()=>{}){
  const [cx,cz]=room.center;
  const tide={currents:[],runs:[],rays:[],pass:null,status:'Open water'};
  let next=0,lastCue=-1,nextCall=1.7;
  const game={id:'pelagia',garden:0,era:0,level:1,time:0,tide,charge:new Map(),tick,jump,fire:()=>false};
  function shoal(p,dx,dz){
    const time=game.time;
    const dir=unit([dx,dz]);
    const hit=rayHit(p,dir,room);
    if(length(dir)<.1||hit.wall<0)return false;
    tide.runs.push({p:[...p],dir,time,edge:length(sub(hit.point,p)),seed:next++});
    if(tide.runs.length>12)tide.runs.shift();
    if(time-lastCue>.22){cue('rush',p);lastCue=time;}
    return true;
  }
  function jump(p){
    const c=tide.currents.find(v=>v.id===p.id);
    if(!inside(p.point,room,0)||game.time<(c?.ready??0))return false;
    const d=c&&c.speed>.24?c.v:sub(room.center,p.point);
    if(!shoal(p.point,...(length(d)<.45?[.12,-1]:d)))return false;
    if(c)c.ready=game.time+1.6;
    return true;
  }
  function orbit(t,j){
    const a=j?3.6-t*.173:t*.222-.23;
    const r=j?8.1:7.05;
    return [cx+sin(a)*r,1.57+.63*sin(t*.55+1.5*j)+.36*cos(3*a),cz-cos(a)*r*.92];
  }
  function pose(t,j){
    const p=tide.pass;
    if(j||!p)return orbit(t,j);
    const u=(t-p.time)*2/p.duration-1;
    if(Math.abs(u)>=1)return orbit(t,0);
    // Two Hermite spans share the same tangent beneath the visitors.
    // At entry and exit both velocity and position match the patrol.
    const start=orbit(p.time,0),finish=orbit(p.time+p.duration,0);
    const sign=u<0?-1:1,e=Math.abs(u);
    const end=u<0?start:finish,when=u<0?p.time:p.time+p.duration;
    const pre=orbit(when-.01,0),post=orbit(when+.01,0);
    const center=[p.x,-.63,p.z];
    const path=center.map((v,k)=>{
      const tangent=(finish[k]-start[k])*.56*sign;
      const velocity=(post[k]-pre[k])*p.duration*25*sign;
      return v+(end[k]-v)*smooth(e)+e*(1-e)*((1-e)*tangent-e*velocity);
    });
    path[1]=-.63+(orbit(t,0)[1]+.63)*smooth((e-.33)/.67);
    return path;
  }
  function animate(j){
    const t=game.time,p=pose(t,j),b=pose(t+.12,j),a=pose(t-.12,j);
    const dx=b[0]-a[0],dz=b[2]-a[2];
    const pitch=Math.atan2(b[1]-a[1],Math.hypot(dx,dz));
    const yaw=Math.atan2(dx,-dz);
    const bank=(j?.43:-.57)+.22*sin(t*.77+1.3*j);
    return {p,pitch:clamp(pitch,-.64,.64),yaw,bank:bank*smooth((p[1]+.62)/1.4),
      phase:t*(j?1.65:1.92)+j*2.4,size:j?.68:1};
  }
  function tick(dt,players){
    const now=game.time+=dt;
    const active=new Set();
    for(const {point,id} of players){
      if(!inside(point,room,0))continue;
      active.add(id);
      let c=tide.currents.find(o=>o.id===id);
      if(!c){
        c={id,p:[...point],v:[0,0],speed:0,born:now,ready:now+.3,rest:0,fade:0,lastVisit:-100};
        tide.currents.push(c);
        if(now-lastCue>.18){cue('shoal',point);lastCue=now;}
      }
      const d=sub(point,c.p),k=1-Math.exp(-15*dt);
      c.p=blend(c.p,point,k);
      c.v=blend(c.v,d.map(x=>clamp(x*15,-3,3)),1-Math.exp(-10*dt));
      c.speed=length(c.v);
      c.rest=c.speed<.42?c.rest+dt:Math.max(0,c.rest-4*dt);
      c.fade=clamp(c.fade+dt*2.6);
      if(c.speed>1.15&&now>c.ready){shoal(c.p,...c.v);c.ready=now+1.9;}
    }
    for(const c of tide.currents)if(!active.has(c.id))c.fade-=dt*1.8;
    tide.currents=tide.currents.filter(c=>c.fade>0||active.has(c.id)).slice(-20);
    tide.runs=tide.runs.filter(r=>now-r.time<4.8);
    const still=tide.currents.filter(c=>active.has(c.id)&&c.rest>.8);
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
        focus:[x,z],time:now,duration:Math.PI/.222,group:best.length};
      for(const c of best)c.lastVisit=now;
      nextCall=now+tide.pass.duration+3;
      cue('call',[x,z],best.length);
    }
    tide.rays=[animate(0),animate(1)];
    const p=tide.pass;
    if(p&&!p.sounded&&now-p.time>p.duration*.32){p.sounded=true;cue('dive',p.focus,p.group);}
    tide.status=p?(now-p.time>p.duration*.65?'Returning to the reef':p.group>1?'Group dive':'Manta diving'):
      tide.runs.length?'School in flight':still.length?'Gathering fish':'Open water';
  }
  tick(0,[]);
  return game;
}

// Only the first pair is choreographed. Additional simulator visitors
// keep the lab's usual independent wandering behaviour.
export function swimDemo(player,index,room,time,dt,now,speed=1.35){
  const cycle=Math.floor(time/20),t=time-cycle*20;
  const entry=[[3.25,4.82],[6.83,4.9]];
  const meeting=[[4.2,3.7],[5.5,4.1]];
  const exit=[[2.4,2.3],[6.45,2.33]];
  const dest=t>14?entry[index]:t>10?exit[index]:meeting[index];
  if(!player.travel&&time<.1)player.point=[...entry[index]];
  const d=sub(dest,player.point);
  const step=Math.min(1,dt*speed/(length(d)||1));
  move(player,blend(player.point,dest,step),room,.16,now);
}
