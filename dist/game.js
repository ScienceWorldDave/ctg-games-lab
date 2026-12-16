import {pads} from './pads.js';
import {ecosystem} from './forest.js';
export const MAX_PLAYERS = 20;
export const MAX_SHOTS = 432;
export const TARGET_COUNT = 24;
export const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export const add = (a,b) => [a[0]+b[0], a[1]+b[1]];
export const sub = (a,b) => [a[0]-b[0], a[1]-b[1]];
export const scale = (a,t) => [a[0]*t, a[1]*t];
export const mix = (a,b,t) => add(a, scale(sub(b,a),t));
export const length = a => Math.hypot(...a);
export const unit = a => scale(a,1/(length(a)||1));
export const cross = (a,b) => a[0]*b[1]-a[1]*b[0];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
const fract = x => x-Math.floor(x);
export function hash(x,y) {
  x=fract(x*123.34); y=fract(y*456.21);
  const shift=x*(x+45.32)+y*(y+45.32);
  return fract((x+shift)*(y+shift));
}
const xz = p => [p[0],p[2]];
export function parseGallery(obj) {
  const vertices=[], triangles=[];
  for (const line of obj.split(/\r?\n/)) {
    const [kind,...values]=line.trim().split(/\s+/);
    if(kind==='v') vertices.push(values.slice(0,3).map(Number));
    if(kind==='f') triangles.push(values.map(value=>vertices[Number(value.split('/')[0])-1]));
  }
  if (vertices.length!==16 || triangles.length!==8 || vertices.some(p=>p.some(n=>!Number.isFinite(n)))) {
    throw new Error('The CTG wall export must contain four triangulated panels.');
  }
  const [c0,c1,c2,c3] = [0,5,11,3].map(i=>xz(vertices[i]));
  // The OBJ preserves the full back surface. Its projected span begins at
  // the original wall4 SOP transform origin and ends at the right-wall join.
  const door0=[3.58442,7.3665], door1=c3;
  const corners=[c0,c1,c2,c3];
  const walls=[[c0,c1],[c1,c2],[c2,door0],[door1,c0]];
  // Wall 4 ends at the opening. Its line continues to wall 1 for
  // projection and tracking; keep the original raster / UV registration.
  const edge=sub(door0,c2), side=sub(c3,c0);
  const join=add(c0,scale(side,cross(sub(c2,c0),edge)/cross(side,edge)));
  const floor=[c0,c1,c2,join], shell=[c0,c1,c2,door0,door1];
  const extent=[0,1].map(i=>Math.max(...corners.map(p=>p[i])));
  const center=mix(mix(c0,c1,.5),mix(join,c2,.5),.5);
  const playableWalls=[...walls.slice(0,3),[join,c0]];
  const wallInset=walls.map(([a],i)=>length(sub(a,playableWalls[i][0])));
  const height=Math.max(...vertices.map(p=>p[1]));
  const wallLengths=walls.map(([a,b])=>length(sub(b,a)));
  return {corners,shell,extent,playableWalls,wallInset,walls,door0,door1,center,height,wallLengths,vertices,triangles,floor};
}
export function inside(point, room, padding=.13) {
  let within=false;
  for(let i=0;i<room.floor.length;i++){
    const a=room.floor[i], b=room.floor[(i+1)%room.floor.length];
    const edge=sub(b,a), rel=sub(point,a);
    const t=clamp(dot(rel,edge)/dot(edge,edge));
    if(length(sub(rel,scale(edge,t)))<padding) return false;
    if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<a[0]+edge[0]*rel[1]/edge[1])within=!within;
  }
  return within;
}
export function constrain(point, room) {
  if (inside(point,room)) return point;
  let low=0, high=1;
  for(let i=0;i<20;i++){
    const mid=(low+high)/2;
    if(inside(mix(room.center,point,mid),room)) low=mid; else high=mid;
  }
  return mix(room.center,point,low);
}
export function rayHit(origin, dir, room) {
  let best=Infinity, wall=-1;
  [...room.playableWalls,[room.door0,room.floor[3]]].forEach(([a,b],index)=>{
    const e=sub(b,a), denom=cross(dir,e);
    if(Math.abs(denom)<1e-6) return;
    const delta=sub(a,origin), t=cross(delta,e)/denom, s=cross(delta,dir)/denom;
    if(t>0 && t<best && s>=-1e-6 && s<=1+1e-6){best=t;wall=index===4?-1:index;}
  });
  return {point:Number.isFinite(best)?add(origin,scale(dir,best)):origin,wall};
}
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
function targetAt(index,t,room,level) {
  const wall=index%4,slot=Math.floor(index/4), inset=room.wallInset[wall], span=room.wallLengths[wall]-inset;
  const seed=index+level*53, rand=k=>hash(seed+.32,k+3.71);
  const era=(level-1)%6;
  const beetle=(slot+wall+level-1)%[4,2,3,3,4,2][era]===1;
  const lo=.052, hi=.948;
  const col=(Math.floor(slot/2)+level-1)%3,row=slot%2;
  const x0=span*(lo+(hi-lo)*(col+.5)/3), y0=room.height*(.27+.45*row+.1*(rand(9)-.5));
  const cycle=((beetle?3.4:4.9)+2*rand(1))*[1.05,.94,1,.91,.84,.95][era],clock=t/cycle+rand(2)*11;
  const n=Math.floor(clock),u=fract(clock), r=k=>rand(11*n+k);
  function waypoint(i){
    const theta=i*2.31+1.3*rand(i*11+7)+seed;
    return [x0+Math.cos(theta)*span*(hi-lo)*(.068+.065*rand(i*11+8)),
      y0+Math.sin(theta)*(.28+.23*rand(i*11+9))];
  }
  const a=waypoint(n),b=waypoint(n+1),v=sub(b,a);
  const heading=([x,y])=>Math.atan2(x,y);
  const prev=heading(sub(a,waypoint(n-1))),delta=heading(v)-prev;
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
  let angle,flight=0,gait=0,pos;
  if(beetle){
    const pivot=smooth((u-.06-r(1)*.13)/(.12+.11*r(2)));
    const walk=smooth((u-.45-r(3)*.09)/(.29+.16*r(4)));
    angle=prev+turn*pivot;
    pos=mix(a,b,walk);
    // Whole strides return to a planted stance at both stops.
    gait=pivot*Math.round(Math.abs(turn)*1.45)+walk*Math.max(1,Math.round(length(v)/.21));
  }else{
    const f=smooth((u-.05)/((era%2?.39:.55)+.35*r(1)));
    flight=Math.sin(Math.PI*f);
    const bow=scale(unit([-v[1],v[0]]),(.45*r(2)-.225)*flight);
    pos=add(mix(a,b,f),bow);
    angle=.35*Math.sin(seed+n+f)+.48*flight*v[0];
  }
  return {point:mix(...room.walls[wall],(inset+clamp(pos[0],.42,span-.42))/room.wallLengths[wall]),height:pos[1]/room.height,
    radius:(beetle?.268:.29)+.054*rand(3),beetle,angle,flight,gait};
}
function surfaceDistance(a,b,room) {
  let along=length(sub(a.point,b.point));
  if(a.wall!==b.wall){
    const pair=[a.wall,b.wall].sort().join(',');
    const join={'0,1':1,'1,2':2,'0,3':0}[pair];
    if(join===undefined) return Infinity;
    const corner=room.corners[join];
    along=length(sub(a.point,corner))+length(sub(b.point,corner));
  }
  return Math.hypot(along,(a.height-b.height)*room.height);
}
export function createGame(room, settings, id, cue=()=>{}) {
  const garden=id==='forest';
  let time=0, motion=0, level=settings.era||1, clearedAt=null, freezeUntil=0;
  let shots=[], targets=[], freeze, nuke, pops=0, started=0;
  const duration=4.8;
  let rapid,rapidUntil=0,nextDrop=0,nextVolley=0,spray;
  // x is measured clockwise along the unwrapped projection from the exit.
  const starts=[10.31,19.78,26.18,0];
  function fixture(x,y){
    const wall=x<10.31?3:x<19.78?0:x<26.18?1:2;
    return {wall,point:mix(...room.walls[wall],(x-starts[wall])/room.wallLengths[wall]),height:y/room.height,at:null};
  }
  const discharge=[[6.9,1.97],[23.55,2.26],[12.65,2.05],[17.62,2.55],[14.28,2.09],[15.03,2.02]];
  const repeater=[[22.38,1.88],[12.4,1.98],[27.91,2.12],[6.9,1.95],[22.4,1.9],[5.86,2.04]];
  const mistRadius=age=>age<0||age>6?0:Math.min(1,age/2.3,(6-age)/1.3)*4.2;
  const eras=['1940s · Vacuum tubes','1960s · Tape drive','1980s · Microcomputer','2000s · Cooling array','2020s · Liquid cooling','Future · Photonic core'];
  const charge=new Map(),bursts=[];
  function chargePlayers(players,dt){
    while(bursts.length&&time-bursts[0].at>1.25)bursts.shift();
    for(const p of players){
      const c=charge.get(p.id)??{travel:p.travel,value:0};
      charge.set(p.id,c);
      const moved=Math.max(0,p.travel-c.travel);
      c.speed=(c.speed||0)*Math.exp(-dt*6)+Math.min(3,moved/Math.max(dt,.001))*(1-Math.exp(-dt*6));
      c.travel=p.travel;
      c.value=Math.min(1,c.value+moved/4);
    }
  }
  function jump(p){
    if(!p||clearedAt!==null||(p.lastPulse??-10)+.65>time)return;
    p.lastPulse=time;
    if(garden){forest.pulse(p.point,192+p.id*17);return;}
    // A Bugs jump fires along the last stable heading as well as pulsing.
    fire(p);
    const c=charge.get(p.id),strength=c?.value||0;
    const radius=1.25+.65*strength;
    bursts.push({point:[...p.point],at:time,radius});
    if(c)c.value=0;
    cue('boost',p.point);
    for(const target of targets){
      const d=length(sub(target.point,p.point));
      if(!target.pop&&d<radius)schedule(target,time+d*.22,0);
    }
    return true;
  }
  function levelStart(){
    started=time;charge.clear();bursts.length=0;
    rapid=null;rapidUntil=0;nextDrop=time+3+Math.random()*4;
    clearedAt=null;
    pops=0;
    freezeUntil=0;
    shots=[];
    motion=level*17;
    targets=Array.from({length:TARGET_COUNT},(_,index)=>({
      index,wall:index%4,...targetAt(index,motion,room,level),pop:null
    }));
    const era=(level-1)%6;
    nuke=fixture(...discharge[era]);
    freeze={point:pads[era][0],available:true,at:null};
    spray={point:pads[era][1],at:null,next:time+4+Math.random()*3,available:false,radius:0};
  }
  if(!garden)levelStart();
  function schedule(target,at,arc=false){
    if(target.pop && target.pop.at<=at)return;
    target.pop={at,arc,point:target.point,height:target.height,radius:target.radius,reported:false};
  }
  const forest=garden?ecosystem(room,settings,cue):null;
  function fire(player,auto=false){
    if(!player||clearedAt!==null)return;
    if(garden)return;
    if(shots.length>=MAX_SHOTS)return;
    const {point,wall}=rayHit(player.point,player.aim,room);
    const beam=settings.beam;
    const arrival=h=>time+beam*(.37+.47*(.5-Math.sin(Math.asin(1-2*h)/3)));
    if(rapid&&rapid.at===null&&wall===rapid.wall&&length(sub(point,rapid.point))<.45)rapid.at=arrival(rapid.height);
    shots.push({origin:[...player.point],point,wall,start:time,duration:beam,impact:false,auto});
    if(!auto)cue('laser',player.point);
    if(wall<0)return;
    if(wall===nuke.wall&&nuke.at===null&&length(sub(point,nuke.point))<.42){
      nuke.at=arrival(nuke.height);
    }
    for(const target of targets){
      if(target.wall!==wall||target.pop||length(sub(target.point,point))>target.radius+.065)continue;
      schedule(target,arrival(target.height),0);
    }
  }
  function tick(dt,players=[]){
    time+=dt;
    shots=shots.filter(s=>time-s.start<s.duration);
    if(garden){forest.tick(dt,players);return;}
    if(clearedAt!==null){
      if(this.mapsReady===false&&time-clearedAt>.22){clearedAt+=dt;return;}
      if(time-clearedAt>=duration){level++;levelStart();cue('level');}
      return;
    }
    chargePlayers(players,dt);
    if(time>=nextDrop){
      rapid={...fixture(...repeater[(level-1)%6]),expires:time+13};
      nextDrop=time+18+Math.random()*6;
    }
    if(rapid?.at!=null&&time>=rapid.at){
      rapidUntil=time+8;nextVolley=time;nextDrop=rapidUntil+10+Math.random()*8;
      cue('boost',rapid.point);rapid=null;
    }
    if(rapid&&rapid.at===null&&time>=rapid.expires)rapid=null;
    if(time<rapidUntil&&time>=nextVolley){
      for(const p of players)fire(p,true);
      nextVolley=time+.19;cue('burst');
    }
    if(time>=spray.next){
      spray.available=true;spray.at=null;spray.next=Infinity;spray.end=time+15;
    }
    if(spray.available){
      if(players.some(p=>length(sub(p.point,spray.point))<.72)){
        spray.at=time;spray.available=false;spray.next=time+23;cue('spray',spray.point);
      }else if(time>=spray.end){spray.available=false;spray.next=time+8;}
    }
    spray.radius=spray.at===null?0:mistRadius(time-spray.at);
    if(freeze.available&&players.some(p=>length(sub(p.point,freeze.point))<=.75)){
      freeze.available=false;freeze.at=time;freezeUntil=time+settings.freeze;
      cue('freeze',freeze.point);
    }
    if(freezeUntil>0&&time>=freezeUntil){freezeUntil=0;cue('thaw');}
    if(!freezeUntil)motion+=dt*Math.min(2.5,1+.13*(level-1));
    if(nuke.at!==null&&time>=nuke.at&&!nuke.blast){
      nuke.blast=true;cue('nuke',nuke.point);
      for(const target of targets){
        const d=surfaceDistance(nuke,target,room);
        if(!target.pop?.reported&&d<=settings.blast)schedule(target,time+.24*d/settings.blast,true);
      }
    }
    for(const shot of shots){
      if(!shot.auto&&!shot.impact&&time>=shot.start+shot.duration*.43){
        shot.impact=true;cue(shot.wall<0?'exit':'impact',shot.point);
      }
    }
    for(const t of targets){
      if(!t.pop)Object.assign(t,targetAt(t.index,motion,room,level));
      if(spray.radius>0&&Math.hypot(length(sub(t.point,spray.point)),t.height*room.height*.8)<spray.radius+t.radius*.6)schedule(t,time);
      if(!t.pop||t.pop.reported||t.pop.at>time)continue;
      t.pop.reported=true;
      pops++;
      cue('splat',t.point);
    }
    if(pops===targets.length){clearedAt=time;cue('clear');}
  }
  return {id,garden,fire,jump,tick,get targets(){return targets;},get shots(){return shots;},
    get level(){return level;},get time(){return time;},get motion(){return motion;},
    get spray(){return spray;},get freeze(){return freeze;},get nuke(){return nuke;},get started(){return started;},
    get frozen(){return Math.max(0,freezeUntil-time);},get pops(){return pops;},
    get celebration(){return clearedAt===null?0:(time-clearedAt)/duration+.00001;},
    forest,charge,bursts,
    get rapid(){return rapid;},get boost(){return Math.max(0,rapidUntil-time);},
    get era(){return (level-1)%eras.length;},get eraName(){return eras[this.era];}};
}

export function move(player,point,room,smoothing=0,now=performance.now(),aimThreshold=0){
  const next=constrain(point,room), previous=player.point;
  let delta=sub(next,previous);
  const distance=length(delta);
  player.point=next;
  if(distance<.00001)return;
  player.travel+=distance;
  // Accumulate a short baseline before changing heading. The physical
  // position and travel above still update on every tracking sample.
  if(aimThreshold>0){
    const anchor=player.aimAnchor??previous;
    player.aimAnchor=anchor;
    delta=sub(next,anchor);
    if(length(delta)<aimThreshold)return;
    player.aimAnchor=next;
  }else player.aimAnchor=next;
  // Integrate displacement across pointer samples to recover sub-pixel slopes.
  const elapsed=now-(player.lastMove??-Infinity);
  const decay=smoothing>0?Math.exp(-Math.min(elapsed,1000)/(smoothing*1000)):0;
  player.vector=add(scale(player.vector??[0,0],decay),delta);
  player.lastMove=now;
  if(length(player.vector)>.0001)player.aim=unit(player.vector);
}
export function createPlayer(point, i) {
  const theta=i*2.399963, hue=(i*53+91)%360;
  return {id:i,point,aim:[Math.cos(theta),Math.sin(theta)],hue,travel:0,goal:null};
}
export function spawn(room,i) {
  if(i===0) return [...room.center];
  const a=i*2.399963, position=add(room.center,scale([Math.cos(a),Math.sin(a)],.8+.57*Math.sqrt(i)));
  return constrain(position,room);
}
export function simulate(player,dt,room,speed,smoothing,now,aimThreshold=0) {
  if(!player.goal||length(sub(player.goal,player.point))<.22){
    const [a,b,c,d]=room.floor, u=.11+Math.random()*.78,v=.11+Math.random()*.78;
    player.goal=constrain(mix(mix(a,b,u),mix(d,c,u),v),room);
  }
  const delta=sub(player.goal,player.point);
  move(player,add(player.point,scale(unit(delta),Math.min(length(delta),dt*speed))),room,smoothing,now,aimThreshold);
}
