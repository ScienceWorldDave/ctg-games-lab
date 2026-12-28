// Positions, travel, branch lengths and contact radii are all in gallery metres.
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const step=(p,a,r)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r];
const random=(a,b)=>a+Math.random()*(b-a);
const tau=2*Math.PI;
export function ecosystem(room,settings,cue){
  const tracks=new Map(),history=[],spores=[],plants=[],waves=[],signals=[];
  let time=0,activity=0;
  // Preserve the eight surveyed play zones. The 3D roots, floor hit tests
  // and operator plan use exactly the same metric centre lines.
  const stem=[[.49,0],[.49,.07],[.58,.2],[.4,.37],[.57,.54],[.43,.69],[.52,.81],[.49,.955]];
  const forks=[[[.5,.09],[.36,.16],[.2,.18],[.06,.29]],
    [[.54,.25],[.81,.29],[.97,.4]],[[.4,.38],[.29,.43],[.15,.47],[.04,.59]],
    [[.56,.55],[.81,.58],[.92,.69]],[[.43,.68],[.23,.73],[.14,.83]]];
  // Perimeter distance, root length, width, final bend, sway, turns (radians), plant design.
  // The long-wall pair shares a single old cedar at the 10.31 m turn.
  const layout=[
    [3.92,3.66,1.64,1.21,-0.94,8.52,0],
    [6.79,4.79,1.51,-0.85,-0.71,9.87,1],
    [10.31,6.45,3.14,0.07,0.58,7.5,3],
    [14.54,3.62,1.55,-0.17,0.82,7.35,4],
    [17.58,3.76,1.6,-2.33,-0.75,11.35,5],
    [23.04,3.58,1.75,-0.61,0.84,9.07,7],
    [27.72,3.61,1.57,-0.21,0.85,9.86,8],
    [30.87,3.55,1.49,-1.39,0.58,9.6,9]
  ];
  const trees=layout.map(([at,length,width,bend,sway,turns,design])=>{
    const wall=at<10.31?3:at<19.78?0:at<26.18?1:2;
    const [a,b]=room.walls[wall],dx=(b[0]-a[0])/room.wallLengths[wall],dy=(b[1]-a[1])/room.wallLengths[wall];
    const u=at-[10.31,19.78,26.18,0][wall];
    const base=[a[0]+u*dx,a[1]+u*dy];
    // The long-wall corner cedar straddles both walls. Its root follows the bisector.
    const axis=design===3?[Math.SQRT1_2,Math.SQRT1_2]:[-dy,dx];
    const mirror=design%3===0?-1:1;
    // Subdivide before warping so that contact stays on the meanders.
    const paths=[stem,...forks].map(path=>{
      const points=[];
      path.forEach(([u,v],j)=>{
        const [x0,y0]=path[Math.max(0,j-1)];
        const steps=Math.max(1,Math.ceil((v-y0)*42));
        for(let k=1;k<=steps;k++){
          const x=x0+(u-x0)*k/steps,y=y0+(v-y0)*k/steps;
          const side=(x-.5)*width*mirror+bend*y+sway*Math.sin(turns*y)*Math.sin(Math.PI*y),run=y*length;
          points.push([base[0]+axis[1]*side+axis[0]*run,base[1]-axis[0]*side+axis[1]*run]);
        }
      });
      return points;
    });
    const p=paths[0][Math.floor(paths[0].length*.6)];
    return {at,p,base,paths,axis,design,length,width,mirror,bend,sway,turns,charge:0,born:-100,peak:0,contact:0,start:0};
  });
  const ferns=[[1.61,7.04],[2.85,5.21],[3.6,1.46],[4.32,3.26],[5.22,5.37],[6.05,1.4],[6.34,4.37],[8.2,2.4],[8.73,5.12],[4.03,6.4],[1.36,4.2],[7.07,5.73]].map((p,i)=>({p,r:.42+.08*Math.sin(i*5),light:0}));
  function touch(p){
    // A winding trunk can pass close to another cedar's side branch. Give
    // each footfall to the nearest root, keeping simultaneous visitors independent.
    let nearest=null,best=1,start=0;
    for(const tree of trees){
      const v=p[0]-tree.base[0],w=p[1]-tree.base[1];
      const run=v*tree.axis[0]+w*tree.axis[1];
      if(run<0||run>tree.length+.16||Math.abs(v*tree.axis[1]-w*tree.axis[0])>tree.width*.5+.3+Math.abs(tree.bend)+Math.abs(tree.sway))continue;
      for(const path of tree.paths)for(let j=1;j<path.length;j++){
        const a=path[j-1],b=path[j],x=b[0]-a[0],y=b[1]-a[1];
        const f=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y)));
        const radius=path===tree.paths[0]?.22+.09*(1-run/tree.length):.17;
        const score=((p[0]-a[0]-f*x)**2+(p[1]-a[1]-f*y)**2)/(radius*radius);
        if(score<best){best=score;nearest=tree;start=Math.min(tree.length,run);}
      }
    }
    if(nearest){
      if(!nearest.contact&&!nearest.charge)nearest.start=start;
      nearest.contact=1;nearest.hit=p;
      return {tree:trees.indexOf(nearest),start};
    }
  }
  let quiet=0,harmony=0,solstice=-100,invite=-100;
  function light(p,hue,n){
    for(let j=0;j<Math.floor(n*(settings.spores??1));j++){
      const a=random(0,tau),r=random(.12,.92);
      spores.push({p:[...p],dx:r*Math.cos(a),dy:r*Math.sin(a),a,hue,born:time});
    }
    if(spores.length>520)spores.splice(0,spores.length-520);
  }
  function send(p,index,start,force=1){
    signals.push({p:[...p],index,start,born:time,force});
    if(signals.length>44)signals.shift();
  }
  function pulse(p,hue,scale=1,event='jump'){
    waves.push({p:[...p],born:time,hue,scale});
    if(waves.length>10)waves.shift();
    light(p,hue,event==='entry'?12:38);
    if(event!=='entry')for(let i=0;i<trees.length;i++)send(p,i,trees[i].length*.56,1.15);
    cue(event,p);
  }
  // Browser visits use the same contact map and charge clock as tracked
  // feet. This only launches the light, it cannot award a completed tree.
  function beckon(index){
    const tree=trees[index];
    send(tree.p,index,tree.length*.6,1.44);
    light(tree.p,index,15);
  }
  function tick(dt,players){
    time+=dt;
    // The last footstep leaves a short afterglow. Suppress residual
    // pulses during long empty periods, including on a fast re-entry.
    const lastEnergy=activity;
    activity=players.length?1:Math.max(0,activity-dt/(settings.linger??5));
    if(activity<1e-6)activity=0;
    for(const t of trees)t.contact=0;
    for(const id of tracks.keys())if(!players.some(p=>p.id===id))tracks.delete(id);
    for(const fern of ferns){
      const occupied=players.some(p=>dist(p.point,fern.p)<fern.r+.14);
      if(occupied&&!fern.light)light(fern.p,155,9);
      fern.light=occupied?Math.min(1,fern.light+dt*5):Math.max(0,fern.light-dt*.51);
    }
    let resting=0;
    for(const {point:p,id} of players){
      if(!tracks.has(id))tracks.set(id,{prev:[...p],mark:[...p],anchor:[...p],still:0,speed:0,last:-10,lastBloom:-10,index:-1});
      const v=tracks.get(id),d=dist(p,v.prev),hit=touch(p);
      v.speed+=(Math.min(6,d/Math.max(.001,dt))-v.speed)*(1-Math.exp(-dt*10));
      if(dist(p,v.anchor)>.19){v.anchor=[...p];v.still=0;}
      v.still+=dt;
      if(v.still>1.15)resting++;
      const idx=hit?.tree??trees.reduce((k,t,j)=>dist(p,t.p)<dist(p,trees[k].p)?j:k,0);
      // Even the spaces between the roots answer. The first spark bridges
      // from the actual foot position to the nearest living strand.
      if(time-v.last>(hit&&idx!==v.index ? .38 : hit ? 1.93 : 3.29)){
        send(p,idx,hit?.start??trees[idx].length*.6,hit?1:.7);
        v.last=time;v.index=idx;
      }
      const stepLength=dist(v.mark,p);
      if(stepLength>.056||time-v.lastBloom>.58){
        const n=Math.min(18,Math.max(1,Math.ceil(stepLength/.064)));
        for(let k=1;k<=n;k++)history.push({id,p:p.map((x,j)=>v.mark[j]+(x-v.mark[j])*k/n),time});
        v.mark=[...p];
        if(v.still>.41&&time-v.lastBloom>.58){
          const a=random(0,tau);
          plants.push({p:step(p,a,random(.12,.42)),born:time,phase:a,size:.21});
          light(p,id,4);v.lastBloom=time;
        }else if(time-v.lastBloom>.16){
          if(stepLength>.056)light(p,id,2);
          v.lastBloom=time;
        }
      }
      v.prev=[...p];
    }
    // A quiet clearing invites wildlife. Multiple awake cedars start a
    // forest-wide flowering independent of the order of discovery.
    quiet=Math.max(0,Math.min(1,quiet+dt*(resting?.69:-.5)));
    if(resting&&quiet>.85&&time-invite>15)invite=time;
    let awake=0;
    trees.forEach((tree,i)=>{
      if(tree.contact){
        if(!tree.charge&&dt>0){cue('charge',tree.p);tree.born=time;tree.peak=0;}
        tree.charge=Math.min(1,tree.charge+dt/4.5);
        if(tree.charge===1&&tree.peak<1){
          tree.bloom=time;cue('awake',tree.p);
          light(tree.hit,i,36);send(tree.hit,i,tree.start,1.65);
        }
        tree.peak=Math.max(tree.peak,tree.charge);
      }else if(tree.charge){
        tree.charge=Math.max(0,tree.charge-dt/(settings.linger??5));
        if(tree.charge<1e-6){tree.charge=0;cue('sleep',tree.p);}
      }
      if(tree.peak===1&&tree.charge>0)awake++;
    });
    if(players.length&&awake>=2&&time-solstice>18){
      solstice=time;
      trees.forEach((t,i)=>send(t.p,i,t.length*.6,1.37));
    }
    harmony=Math.max(0,Math.min(1,(time-solstice)*.54,(10-time+solstice)*.22));
    function trim(list,age,max){
      if(list.length>max)list.splice(0,list.length-max);
      while(list.length&&time-(list[0].born??list[0].time)>age)list.shift();
    }
    trim(history,(settings.memory??13)*1.8,1600);
    trim(plants,settings.memory??13,86);
    trim(spores,3.4,520);trim(signals,9,44);trim(waves,7.5,10);
    if(lastEnergy&&!activity){
      history.length=plants.length=spores.length=signals.length=waves.length=0;
      solstice=-100;harmony=0;
      for(const tree of trees)tree.bloom=-100;
    }
    if(settings.memory===0)history.length=plants.length=0;
    if(settings.spores===0)spores.length=0;
  }
  return {tick,pulse,beckon,floor:room.floor,get activity(){return activity;},tracks,trees,ferns,strokes:[],spores,plants,waves,history,signals,
    get quiet(){return quiet;},get harmony(){return harmony;},get invite(){return invite;},
    get awake(){return trees.filter(h=>h.peak===1&&h.charge>0).length;}};
}
