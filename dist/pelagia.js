import {heroRoutes} from './hero-routes.js';
// The operator receives the shallow shoals' poses from the projection.
import {whalePeriod,firstBroadside} from './pelagia-whale.js';
import {createCrabs} from './pelagia-crabs.js';
import {treasure} from './pelagia-treasure.js';
import {shallows} from './pelagia-school.js';
import {mantaNavigation} from './pelagia-navigation.js';
import {inside,clamp,sub,length,unit,move} from './game.js';

const slowSpeed=1.05,runSpeed=1.65,quietTime=5;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const blend=(a,b,s)=>a.map((x,i)=>x+(b[i]-x)*s);
export function pelagia(room,cue=()=>{}){
  const [cx,cz]=room.center;
  const tide={currents:[],runs:[],rays:[],pass:null,status:'Open water'};
  const crabs=createCrabs(room);
  let crabsVisible=false,crabRefresh=0,waving=0;
  // The brass envelope peaks 4.16 seconds after the pulse.
  let nextWhale=firstBroadside-4.16;
  function animalCues(now){
    const visible=tide.crabs.length>0;
    // Refresh a sustained bed for late receivers. A wave is an edge per ledge.
    if(visible!==crabsVisible||(visible&&now>=crabRefresh)){
      cue(visible?'crabOn':'crabOff',room.center);
      crabsVisible=visible;crabRefresh=now+8;
    }
    let hands=0;
    for(const c of tide.crabs)if(c.wave)hands|=1<<c.panel;
    if(hands&~waving)cue('crabWave',room.center);
    waving=hands;
    if(now>=nextWhale){
      cue('whaleNear',room.center);
      nextWhale+=whalePeriod*(1+Math.floor((now-nextWhale)/whalePeriod));
    }
  }
  const encounter=treasure(room,tide,cue);
  const navigation=mantaNavigation(room,tide);
  const visitors=heroRoutes(room,tide,navigation);
  // The large ray crosses the basin every circuit. Use the route's centre
  // timing for sound only, without steering the ray or inviting visitors.
  let flyby=navigation.invite(0,room.center,1);
  const advance=shallows(room,tide,navigation),alarms=new Map();
  tide.pearl=0;
  let nextCall=1.7,open=false;
  const game={acceptHero:visitors.enqueue,acceptSchool:advance.enqueue,id:'pelagia',garden:false,era:0,level:1,time:0,tide,charge:new Map(),tick,jump:p=>startle(p,false),duck:p=>startle(p,true),fire:()=>false};
  function shoal(p,dx,dz,jump=false,duck=false){
    const time=game.time;
    const dir=unit([dx,dz]);
    if(length(dir)<.1)return false;
    tide.runs.push({p:[...p],dir,time,jump,duck});
    if(tide.runs.length>60)tide.runs.shift();
    cue(jump||duck?'jump':'rush',p);
    return true;
  }
  // Both vertical gestures send a radial pulse. A run, doorway or new
  // track must never suppress it. Only debounce a duplicate input edge.
  const lastGesture=new Map();
  function startle(p,duck){
    if(!p?.point||!inside(p.point,room,0))return false;
    const last=lastGesture.get(p.id);
    if(last?.duck===duck&&game.time-last.at<.25)return false;
    const c=tide.currents.find(v=>v.id===p.id);
    const d=c&&c.speed>.24?c.v:sub(room.center,p.point);
    if(!shoal(p.point,...(length(d)<.45?[.12,-1]:d),!duck,duck))return false;
    lastGesture.set(p.id,{duck,at:game.time});
    return true;
  }
  function tick(dt,players,profile,ms=Date.now()){
    const now=game.time+=dt;
    for(const c of tide.currents){c.active=false;c.calm=false;}
    for(const [id,last] of lastGesture)if(now-last.at>=.25)lastGesture.delete(id);
    for(const [id,last] of alarms)if(now-last>quietTime+1)alarms.delete(id);
    for(const {point,id} of players){
      if(!inside(point,room,0))continue;
      let c=tide.currents.find(o=>o.id===id);
      if(!c){
        c={id,p:[...point],v:[0,0],speed:0,born:now,rest:0,fade:0,lastVisit:-100,invite:now+.24,shy:alarms.has(id)};
        tide.currents.push(c);
        cue('shoal',point);
      }
      const d=sub(point,c.p),k=1-Math.exp(-15*dt);
      c.p=blend(c.p,point,k);
      // Use the actual step response of the position filter. A fixed
      // multiplier here overestimates a walk at low projection frame rates.
      c.v=blend(c.v,d.map(x=>clamp(x*k/(dt||1),-4,4)),1-Math.exp(-10*dt));
      c.speed=length(c.v);
      c.active=true;
      if(c.speed>runSpeed&&!c.shy)shoal(c.p,...c.v);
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
      tide.pass=navigation.invite(now,[x,z],best.length);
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
    let phase=profile?.now();
    tide.rays=navigation.poses(now,tide.rays);
    visitors.update(now,ms);
    profile?.end('manta',phase);phase=profile?.now();
    tide.crabs=crabs(dt,now,tide.currents,tide.runs);
    animalCues(now);
    encounter(now);
    profile?.end('treasure',phase);phase=profile?.now();
    advance(dt,now,profile,ms);
    profile?.end('schools',phase);
    for(const c of tide.currents){
      if(c.visiting&&!c.investigated)cue('curious',c.p);
      if(c.visiting)c.investigated=true;
      else if(!c.calm)c.investigated=false;
    }
    const p=tide.pass;
    // A late invitation belongs to the next circuit. Only replace the
    // current crossing's timing if the invited ray arrives before this exit.
    if(now>=flyby.time+flyby.duration)flyby=navigation.invite(now,room.center,1);
    const swoop=p&&p.arrival<flyby.time+flyby.duration?p:flyby;
    if(!swoop.musicStarted&&now>=swoop.arrival-5.775087){swoop.musicStarted=true;cue('glide',swoop.focus,swoop.group);}
    if(!swoop.sounded&&now>=swoop.arrival-2.2){swoop.sounded=true;cue('dive',swoop.focus,swoop.group);}
    if(!swoop.passed&&now>=swoop.arrival){swoop.passed=true;cue('pass',swoop.focus,swoop.group);}
    tide.status=tide.currents.some(c=>c.active&&c.shy)?'Fish keeping their distance':p?(now<p.time?'Manta approaching from the reef':now-p.time>p.duration*.65?'Returning to the reef':p.group>1?'Group dive':'Manta diving'):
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
