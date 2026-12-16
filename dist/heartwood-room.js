import {inside,clamp,sub,length,mix} from './game.js';
import {frames,offAxis,project,offset,diff} from './spatial.js';
import {flight} from './heartwood-motion.js';

export const trigger=.69, hold=1.5, climb=.72, scale=.44;
const ease=x=>x*x*(3-2*x);

// Routes run from the island to the opposite bank. Resample by arc length so
// the leading edge moves at a steady speed in the mesh and on both maps.
export function rootPaths(room){
  const x=room.wallLengths[0]/2;
  return [
    [[x,0],[4.15,.58],[3.21,1.36],[2.17,1.76],[1.72,2.7],[2.04,3.58],[1.76,4.27],[2.28,5.2],[2.04,6.04]],
    [[x,0],[4.86,.64],[4.38,1.47],[4.48,2.22],[5.09,2.94],[5.24,3.6],[4.73,4.41],[4.89,5.04],[5.12,5.76]],
    [[x,0],[5.48,.53],[6.28,1.18],[7.38,1.37],[7.87,2.04],[7.47,2.85],[7.48,3.56],[8.19,4.54],[8.06,5.39]]
  ].map(nodes=>{
    const points=[nodes[0]],metres=[0];
    for(let i=0;i<nodes.length-1;i++){
      const a=nodes[Math.max(i-1,0)],b=nodes[i],c=nodes[i+1],d=nodes[Math.min(i+2,nodes.length-1)];
      for(let j=1;j<=18;j++){
        const t=j/18;
        const p=b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k]))));
        metres.push(metres.at(-1)+length(sub(p,points.at(-1))));
        points.push(p);
      }
    }
    let j=1;
    return Array.from({length:97},(_,i)=>{
      const at=i*metres.at(-1)/96;
      while(j<metres.length-1&&metres[j]<at)j++;
      return mix(points[j-1],points[j],(at-metres[j-1])/(metres[j]-metres[j-1]));
    });
  });
}

// Keep old crests at their world positions so the wake survives a turn or exit.
// Still visitors displace the surface gently, without tracking jitter causing splashes.
function disturb(tree,tracks,people,time){
  const seen=new Set();
  tree.ripples=tree.ripples.filter(w=>time-w[2]<1.65);
  for(const {point,id} of people){
    seen.add(id);
    const prev=tracks.get(id),d=prev?length(sub(point,prev.point)):0;
    const elapsed=prev?time-prev.time:0;
    const step=d>.16&&elapsed>=.123;
    if(prev&&!step&&elapsed<1.18)continue;
    const force=step&&d<1.55?clamp(.27+d/elapsed*.2,.38,.87):(prev&&!step ? .32 : .55);
    const count=step&&d<1.55?Math.ceil(d/.34):1;
    for(let j=1;j<=count;j++){
      const t=j/count,p=count===1?point:mix(prev.point,point,t);
      tree.ripples.push([...p,time-Math.min(.28,elapsed)*(1-t),force]);
    }
    tracks.set(id,{point:[...point],time});
  }
  for(const id of tracks.keys())if(!seen.has(id))tracks.delete(id);
  if(tree.ripples.length>180)tree.ripples.splice(0,tree.ripples.length-180);
}

export function galleryTree(room,settings,cue=()=>{}){
  const base=[room.wallLengths[0]/2,0], tracks=new Map();
  const pads=rootPaths(room).map(path=>({point:path.at(-1),source:null,id:null,elapsed:0,spent:false}));
  const tree={base,pads,ripples:[],angle:0,charge:0,seed:0,wave:-1,rise:0,progress:0,visitor:null,status:'Dormant'};
  let started=null;
  const game={id:'heartwood',garden:false,tree,charge:new Map(),time:0,era:settings.era-1,celebration:0,frozen:0,boost:0,
    jump:()=>false,fire:()=>false,
    tick(dt,players){
      game.time+=dt;
      const people=players.filter(p=>inside(p.point,room,0));
      disturb(tree,tracks,people,game.time);
      let lead=null;
      for(const pad of pads){
        const distance=p=>length(sub(p.point,pad.point));
        const occupant=people.find(p=>p.id===pad.id&&distance(p)<=trigger)||
          people.filter(p=>distance(p)<=trigger).sort((a,b)=>distance(a)-distance(b))[0];
        if(!occupant){
          if(!people.some(p=>distance(p)<trigger+.14))pad.spent=false;
          pad.source=pad.id=null;pad.elapsed=0;continue;
        }
        if(occupant.id!==pad.id){
          pad.elapsed=0;
          if(!pad.spent)cue('jump',occupant.point);
        }
        pad.id=occupant.id;pad.source=[...occupant.point];pad.elapsed+=dt;
        if(!pad.spent&&(!lead||pad.elapsed>lead.elapsed))lead=pad;
      }
      if(started!==null&&game.time-started>=climb+7.5){
        started=null;
        Object.assign(tree,{wave:-1,rise:0,charge:0,seed:0,angle:0,visitor:null});
      }
      if(started===null){
        tree.visitor=lead?.id??null;
        tree.progress=lead?clamp(lead.elapsed/hold):0;
        tree.status=lead?'Roots charging '+Math.floor(100*tree.progress)+'%':
          pads.some(p=>p.spent)?'Step off to reset':'Dormant';
        if(!lead||tree.progress<1)return;
        started=game.time;
        tree.angle=Math.atan2(...sub(lead.source,base));
        tree.progress=0;
        cue('heartwood',base);
      }
      // A hold commits one pulse. Walking away cannot interrupt the climb.
      for(const pad of pads)if(pad.elapsed>=hold)pad.spent=true;
      const age=game.time-started-climb;
      if(age<0){
        tree.rise=ease(clamp(1+age/climb));
        tree.charge=ease(clamp(tree.rise*1.5));
        tree.seed=ease(clamp((tree.rise-.42)/.58));
        tree.status='Light climbing the trunk';
      }else{
        const {charge,seed,wave}=flight(age);
        Object.assign(tree,{charge,seed,wave,age,rise:charge,status:age<2.4?'Seed rising':age<5.2?'Canopy in bloom':'Resting'});
      }
    }
  };
  return game;
}

// Keep the view fixed at the gallery eye. The visitor drives the wood and seed.
// Convert each physical screen into the tree's metre coordinates before projection.
export function galleryCameras(room){
  const local=([x,y,z])=>[(x-room.wallLengths[0]/2)/scale,y/scale,z/scale];
  const eye=local([room.center[0],1.54,room.center[1]]);
  return frames(room).map(s=>{
    const surface={...s,origin:local(s.origin),w:s.w/scale,h:s.h/scale};
    const vp=offAxis(surface,eye);
    const right=s.right.map(x=>x*surface.w/2);
    const up=s.up.map(x=>x*surface.h/2);
    const forward=diff(offset(offset(surface.origin,right,1),up,1),eye);
    return ({angle,charge,seed,wave,pads,rise:ascent},time)=>{
      const direction=[Math.sin(angle),Math.cos(angle)];
      const rise=clamp(wave/5.2)*(wave>9?charge:1);
      const r=seed*1.19*(1-rise*.38);
      const heart=[direction[0]*r,1.59+rise*4.25+.055*Math.sin(time*2),direction[1]*r];
      const [x,y]=project(vp,heart);
      return {eye,heart,direction,time,charge,releaseSeed:seed,wave,vp,right,up,forward,ascent,
        flow:pads.map(p=>p.source?p.elapsed:-1),water:s.panel===4?1:0,
        aspect:[s.w/s.h,1],seedScreen:s.panel===0?[.5+x/2,.5+y/2,surface.h]:[10,10,10]};
    };
  });
}
