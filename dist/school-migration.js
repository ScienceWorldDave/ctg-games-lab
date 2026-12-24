import {bodySize,member,population} from './school-design.js';
import {frames,referenceLayout} from './spatial.js';
const {sin,cos,atan2,hypot,PI,min}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const angle=x=>atan2(sin(x),cos(x));
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const yawOf=wall=>atan2(-wall.right[0],wall.right[2]);
const panel=name=>referenceLayout.surfaces.find(s=>s.name===name).panel;
export const entrance=panel('CTG_Wall2'),exit=panel('CTG_Wall1');
// Reproject from the physical wall plane at the 1.54 m viewing point.
// s is distance from the left of the *visible* wall in metres, h a fraction from bottom.
export function doorway(room,wall,s,h,depth){
  const [cx,cz]=room.center,[x,y,z]=wall.at(s/wall.w,h);
  return [cx+(x-cx)*depth,1.54+(y-1.54)*depth,cz+(z-cz)*depth];
}
function pose(f,p,yaw,pitch,room){
  [f.wx,f.wy,f.wz]=p;f.yaw=yaw;f.pitch=pitch;
  const k=1.54/(1.54-min(0,p[1]));
  f.x=room.center[0]+(p[0]-room.center[0])*k;f.z=room.center[1]+(p[2]-room.center[1])*k;
}
// A dedicated exit spline keeps fish away from the central projection eye.
// Approach the doorway from the right, then swim off the physical left edge.
function departure(room,wall,f,i,count,plan){
  const m=member(i,count,plan),depth=1.19+.1*((i*17)%19)/19;
  const p0=[f.wx,f.wy,f.wz],p3=doorway(room,wall,1.8,m.level,depth);
  const p2=p3.map((x,j)=>x+wall.right[j]*1.4);
  const p1=[f.wx+.65*sin(f.yaw),f.wy+.4*sin(f.pitch),f.wz-.65*cos(f.yaw)];
  const [cx,cz]=room.center;
  const offset=Math.min(1.65,Math.max(0,(f.wx-cx)*.5));
  p1[2]+=offset;
  const duration=3.8+3.8*i/(count-1),yaw=yawOf(wall),heading=f.yaw,pitch=f.pitch;
  return t=>{
    f.gate=-1;
    if(t>=duration){
      const s=1.8-(t-duration)*plan.speed;
      f.gate=exit;
      pose(f,doorway(room,wall,s,m.level,depth),yaw,0,room);
      return s< -1.45;
    }
    const q=t/duration,u=1-q;
    const p=p0.map((v,k)=>u*u*u*v+3*u*u*q*p1[k]+3*u*q*q*p2[k]+q*q*q*p3[k]);
    const d=p0.map((v,k)=>u*u*(p1[k]-v)+2*u*q*(p2[k]-p1[k])+q*q*(p3[k]-p2[k]));
    // Dip under the floor while crossing the central viewing column.
    p[1]=mix(Math.min(p[1],-.62),p[1],ease((hypot(p[0]-cx,p[2]-cz)-1.25)/2.15));
    const turn=ease(t/.65);
    pose(f,p,heading+angle(atan2(d[0],-d[2])-heading)*turn,mix(pitch,atan2(d[1],hypot(d[0],d[2])),turn),room);
    return false;
  };
}
export function arrivals(room,tide,fish,leaders,rng,toFloor){
  const panels=frames(room),inWall=panels[entrance],outWall=panels[exit];
  const pod=fish.length/leaders.length;
  const fifo=leaders.map((leader,i)=>({leader,group:fish.slice(i*pod,(i+1)*pod)}));
  const queue=[],known=new Set();
  let moving=null,changed=false;
  function enqueue(job,restored=false){
    if(known.has(job.id))return;
    known.add(job.id);if(known.size>32)known.delete(known.values().next().value);
    queue.push({...job,restored});
  }
  function spawn(job,old){
    const {style,plan}=job,leader=old.leader,n=population(style),template=old.group[0];
    const group=Array.from({length:n},(_,i)=>{
      const m=member(i,n,plan),source=old.group[i%old.group.length]||template;
      const a=i*2.399963,r=Math.sqrt((i+.5)/n)*(1.75-1.06*style.cohesion)*Math.sqrt(Math.max(n,36)/30);
      const f={...source,leader,ox:1.18*cos(a)*r,oz:.84*sin(a)*r,depth:-.69+.49*(rng()-.5),
        size:bodySize(style)*m.scale,seed:rng()*6.283,temper:rng(),home:style.species,
        guest:null,link:0,interest:0,until:0,flee:0,veer:0,next:0,tilt:0,speed:1,gate:-1,
        school:job,slot:job.slot,phase:6.283*rng(),enter:m.enter,lane:m.level,stage:!job.restored,retiring:false};
      if(job.restored){f.wx=leader.x+f.ox;f.wz=leader.z+f.oz;f.wy=f.depth;toFloor(f);}
      return f;
    });
    return {leader,group,job};
  }
  function begin(job){
    const old=fifo.shift(),added=spawn(job,old);
    fifo.push(added);changed=true;
    if(!job.restored){
      moving={job,added,old};
      old.group.forEach((f,i)=>{
        f.retiring=true;f.guest=null;f.leave=departure(room,outWall,f,i,old.group.length,job.plan);
      });
    }else fish.splice(fish.indexOf(old.group[0]),old.group.length);
    fish.push(...added.group);
  }
  function update(ms,dt,t){
    if(!moving&&queue.length){
      while(queue[0]?.restored)begin(queue.shift());
      if(queue.length&&ms>=queue[0].start+1000*(queue[0].plan.arrival-1.3))begin(queue.shift());
    }
    if(!moving)return;
    const {old,added,job}=moving,elapsed=(ms-job.start)/1000;
    let finished=true;
    for(const [i,f] of added.group.entries()){
      if(!f.stage)continue;
      const a=elapsed-f.enter,s=inWall.w-job.plan.speed*a,depth=1.19+.1*((i*17)%19)/19;
      f.hidden=s>inWall.w+1.4;
      f.gate=entrance;
      pose(f,doorway(room,inWall,s,f.lane+.025*sin(2*a+f.seed),depth),yawOf(inWall),0,room);
      f.speed=job.plan.speed*depth;
      f.phase=(i*2.4+elapsed*9)%(2*PI);
      // Peel into the native simulation over several metres. A shared turn
      // point makes every trailing fish dive into the same narrow column.
      const turnAt=2.4+3.55*((i*.38196601125+.68)%1);
      if(a>=turnAt/job.plan.speed){
        f.hidden=false;f.gate=-1;f.stage=false;f.next=t+.8;
      }else finished=false;
    }
    for(const f of old.group){
      if(f.hidden)continue;
      const a=elapsed-job.plan.arrival+1.3;
      if(a>=0){f.hidden=f.leave(a);f.phase=(f.phase+dt*10)%(2*PI);}
      if(!f.hidden)finished=false;
    }
    if(finished){
      fish.splice(fish.indexOf(old.group[0]),old.group.length);
      moving=null;
    }
  }
  // Keep paint bytes out of the high-rate operator channel. Only descriptors
  // and pose indices go on the wire. Textures load once per unique school ID.
  function describe(){
    if(!changed)return;
    const groups=[],gates=[];let start=0;
    for(const f of fish){
      if(f.hidden)continue;
      const id=f.school?.id;
      let g=groups.at(-1);
      if(!g||id!==g.id){g={id,slot:f.slot||0,style:f.school?.style,start,count:0};groups.push(g);}
      g.count++;if(f.gate>=0)gates.push(start,f.gate);
      start++;
    }
    tide.schools=groups;tide.gates=gates;
  }
  return {enqueue,update,describe};
}
