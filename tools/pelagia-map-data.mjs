import {rayHit,sub} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {cofferRig} from '../dist/pelagia-coffer.js';
import {crabShelters,createCrabs} from '../dist/pelagia-crabs.js';
import {reefs,scallop} from '../dist/pelagia-mesh.js';
import {circuit,mantaNavigation} from '../dist/pelagia-navigation.js';
import {deepCount,nearCount} from '../dist/pelagia-school.js';
import {impact,resetAt,returnAt,treasurePose,treasureSite} from '../dist/pelagia-treasure.js';
import {turtlePose} from '../dist/pelagia-turtle-route.js';
import {whalePass} from '../dist/pelagia-whale.js';

const xz=([x,,z])=>[x,z];
const sample=(duration,n,at)=>Array.from({length:n+1},(_,i)=>at(i*duration/n));

// Clip the 3D centre line to the pyramid between the shared eye and the
// four floor seams. Intersect *before* dividing by depth, since an animal
// can cross eye height on the wall. Keep separate visits disconnected.
function projectFloor({floor,center:[cx,cz]}){
  const depth=p=>1-p[1]/1.54;
  const project=p=>[cx+(p[0]-cx)/depth(p),cz+(p[2]-cz)/depth(p)];
  const planes=floor.map(([x,z],i)=>{
    const [a,b]=floor[(i+1)%floor.length],dx=a-x,dz=b-z;
    const side=dx*(cz-z)-dz*(cx-x);
    return p=>depth(p)+(dx*(p[2]-cz)-dz*(p[0]-cx))/side;
  });
  return path=>{
    const segments=[];
    let open=false;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      let lo=0,hi=1;
      for(const plane of planes){
        const u=plane(a),v=plane(b);
        if(u<0&&v<0){hi=0;break;}
        if(u<0)lo=Math.max(lo,u/(u-v));
        if(v<0)hi=Math.min(hi,u/(u-v));
      }
      if(hi<=lo){open=false;continue;}
      const at=t=>project(a.map((value,k)=>value+(b[k]-value)*t));
      if(!open||lo>0)segments.push([at(lo)]);
      segments.at(-1).push(at(hi));
      open=hi===1;
    }
    return segments;
  };
}

// Convex plan envelopes of the real projection meshes. Read the interleaved
// positions only. For the closed coffer, exclude the separately buried fish.
function outline({vertices,indices,chestEnd}){
  let count=vertices.length/10;
  if(chestEnd){
    count=0;
    for(let i=0;i<chestEnd;i++)count=Math.max(count,indices[i]+1);
  }
  const points=Array.from({length:count},(_,i)=>[vertices[i*10],vertices[i*10+2]]);
  points.sort(([x,z],[a,b])=>x-a||z-b);
  function chain(points){
    const edge=[];
    for(const p of points){
      while(edge.length>=2){
        const b=edge.at(-1),a=edge.at(-2);
        if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
        edge.pop();
      }
      edge.push(p);
    }
    edge.pop();
    return edge;
  }
  return chain(points).concat(chain(points.reverse()));
}

function environment(room,site,shelters){
  const patches=reefs(room.center);
  // reefs() emits the distant horizon, swim-through, twelve shelves and
  // fifteen low colonies in that order. Flag a changed scene at export.
  if(patches.length!==54)throw new Error('Update Pelagia reef groupings for the new geometry');
  const features=patches.map((mesh,i)=>{
    const [kind,name,first]=i<26?['distant','Outer reef',0]:i===26?['arch','Western arch',26]:
      i<39?['shelf','Coral shelf',27]:['reef','Low reef',39];
    return {id:kind==='arch'?kind:kind+'-'+(i-first+1),kind,name,center:xz(mesh.center),points:outline(mesh)};
  });
  for(const mesh of shelters)features.push({id:'ledge-'+(mesh.panel+1),kind:'ledge',
    name:'Crab ledge',center:xz(mesh.center),points:outline(mesh)});
  const closed=cofferRig(room,true)({time:0,tide:{}},true);
  features.push(
    {id:'coffer',kind:'coffer',name:'Octopus coffer',center:xz(site.anchor),points:outline(closed)},
    {id:'shell',kind:'shell',name:'Pearl scallop',center:room.center,points:outline(scallop(room.center))},
    {id:'burrow',kind:'burrow',name:'Buried flounder',center:xz(site.home),points:[xz(site.home)]}
  );
  return features;
}

// Follow the actual unoccupied gallery. Each shallow track is the centroid
// of one school. One of the three schools in each deep lane represents it.
function schools(room,route){
  const game=pelagia(room);
  const groups=[
    {id:'shoal',name:'Shallow shoal',poses:game.tide.fish,size:nearCount/5,stride:8,scale:1,paths:Array.from({length:5},()=>[])},
    {id:'deep',name:'Deep lane',poses:game.tide.deep,size:deepCount/9,stride:6,scale:.001,paths:Array.from({length:3},()=>[])}
  ];
  for(let frame=0;frame<=circuit*10;frame++){
    if(frame)game.tick(.1,[],undefined,frame*100);
    if(frame%5)continue;
    for(const {poses,size,stride,scale,paths} of groups){
      for(const [j,path] of paths.entries()){
        const center=[0,0,0];
        for(let i=j*size;i<(j+1)*size;i++)for(let k=0;k<3;k++)center[k]+=poses[i*stride+k];
        path.push(center.map(n=>n*scale/size));
      }
    }
  }
  for(const {id,name,paths} of groups)for(const [j,path] of paths.entries()){
    route(id+'-'+(j+1),name+' '+(j+1),'sample',circuit,path);
  }
}

// All points are [x,z] in metres. Clip physical hotspot discs and round-ended
// bands to room.floor. Features are world-space plan envelopes or points.
// Route points follow world positions in time order, with duration in seconds.
// floorSegments are physical floor polylines visible from the shared eye.
// A sample is one occurrence of a changing path. Rules apply floor-wide.
export function pelagiaMapData(room){
  const site=treasureSite(room),shelters=crabShelters(room);
  const hotspots=[
    {id:'pearl',name:'Pearl',points:[room.center],radius:.62,innerRadius:.26,
      action:'Approach to brighten the pearl. Full brightness within 0.26 m.'},
    {id:'flounder',name:'Flounder',points:[site.foot],radius:.85,outerRadius:1.28,
      action:'Enter to flush the flounder towards the coffer.',
      outerAction:'After '+resetAt+' s, everyone must be beyond 1.28 m to rearm.'}
  ];
  const routes=[],project=projectFloor(room);
  function route(id,name,kind,duration,path,closed=false){
    routes.push({id,name,kind,duration,points:path.map(xz),floorSegments:project(path),closed});
  }
  const crabs=createCrabs(room);
  crabs(0,20,[]); // All four initial wait times have passed.
  for(const {panel,p} of crabs(6,26,[])){
    const id='crab-'+(panel+1),name='Crab '+(panel+1);
    // crabShelters locates its centre 51% along the linear run. Recover
    // the hidden endpoint from that centre and the fully emerged pose.
    const start=shelters[panel].center.map((v,i)=>i===1?p[i]:(v-.51*p[i])/.49);
    route(id,name,'fixed',4.81,[start,p]);
    const points=[start,p].map(q=>rayHit(room.center,sub(xz(q),room.center),room).point);
    hotspots.push({id,name,points,radius:1.65,outerRadius:2.5,
      action:'Approach an exposed crab at ≤1.05 m/s, then pause at ≤0.18 m/s for 2 s. Faster approaches cause retreat.',
      outerAction:'Jump or duck within 2.5 m to send it back into cover.'});
  }
  // The fish disappears inside the coffer. Never draw a connecting stroke
  // across the interval when the lid and octopus conceal it.
  const fish=t=>treasurePose(site,t,t).fish.p;
  const dart=impact+.47,home=resetAt-returnAt; // Include settling into the sand.
  route('flounder-out','Flounder to coffer','fixed',dart,sample(dart-1e-6,80,fish));
  route('flounder-back','Return to sand','fixed',home,sample(home,80,t=>fish(t+returnAt)));
  route('turtle','Sea turtle','fixed',circuit,sample(circuit,210,t=>turtlePose(room.center,t).p),true);
  const tide={},nav=mantaNavigation(room,tide);
  for(const i of [0,1])route('manta-'+(i+1),i?'Small manta':'Large manta','fixed',circuit,
    sample(circuit,315,t=>nav.point(t,i)),true);
  // A visitor just beyond the shell demonstrates the lateral deviation.
  const pass=tide.pass=nav.invite(3,[5,4.22],1);
  route('manta-dive','Invited manta','sample',pass.duration,
    sample(pass.duration,96,t=>nav.point(pass.time+t,0)));
  // Four successive broadsides. Skip the intervals between them when
  // whalePass returns null. Directions and offsets change on later visits.
  for(let i=0;i<4;i++){
    const points=[];
    for(let t=-60;t<=60;t+=.5){
      const pose=whalePass(room.center,158*i+t);
      if(pose)points.push(pose.p);
    }
    route('whale-'+(i+1),'Whale shark '+(i+1),'sample',(points.length-1)*.5,points);
  }
  schools(room,route);
  const rules=[
    'A calm visitor moving at ≤1.05 m/s attracts fish after 0.24 s.',
    'Rest below 0.42 m/s for 3 s to invite a manta on its next crossing.',
    'Two resting visitors less than 2.35 m apart link after 0.8 s and can invite a manta together.',
    'Running above 1.65 m/s scatters fish within 2.14–2.86 m. Recover with 5 s at ≤1.05 m/s.',
    'Jump or duck to scatter fish within 2.50–3.22 m on the floor or 2.10–2.57 m along a wall.'
  ];
  return {hotspots,routes,features:environment(room,site,shelters),rules};
}
