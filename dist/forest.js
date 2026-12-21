// Positions, travel, branch lengths and contact radii are all in gallery metres.
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const step=(p,a,r)=>[p[0]+Math.cos(a)*r,p[1]+Math.sin(a)*r];
const random=(a,b)=>a+Math.random()*(b-a);
const tau=2*Math.PI;
export function ecosystem(room,settings,cue){
  const tracks=new Map(), roots=[], history=[], spores=[], plants=[], waves=[];
  let time=0;
  // Centre lines measured on the root cutout in UV coordinates. The same
  // transform drives the floor, contact geometry, overview and simulator.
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
    }
  }
  function bud(p,hue,size){
    plants.push({p,hue,size,born:time,phase:random(0,tau)});
    if(plants.length>130)plants.shift();
  }
  function scatter(p,hue,count,angle,force){
    count=Math.round(count*settings.spores);
    for(let i=0;i<count;i++){
      const a=angle+random(-1.6,1.6),speed=random(.3,1.5)*force;
      spores.push({p,dx:speed*Math.cos(a),dy:speed*Math.sin(a),born:time,hue:hue+random(-24,24),a});
    }
    if(spores.length>850)spores.splice(0,spores.length-850);
  }
  function branch(p,a,hue,size,depth){
    if(roots.length<580)roots.push({p,a,hue,left:size,depth,bend:random(-1,1)});
  }
  function pulse(p,hue,scale=1,event='jump'){
    waves.push({p:[...p],born:time,hue,scale});
    if(waves.length>10)waves.shift();
    for(let j=0;j<12;j++)branch(p,j*tau/12,hue,scale*random(.45,1.2),2);
    scatter(p,hue,45,random(0,tau),2);
    bud(p,hue,scale*.52);
    cue(event,p);
  }
  function awaken(tree,idx){
    cue('awake',tree.p);
    const angle=Math.atan2(tree.base[1]-tree.p[1],tree.base[0]-tree.p[0]);
    scatter(tree.hit,165+idx*17,36,angle,1.1);
    for(let j=-3;j<=3;j++)branch(tree.hit,angle+j*.15,173+idx*12,1.45,2);
  }
  const strokes=[];
  function line(a,b,hue,width){strokes.push({a,b,hue,width});}
  function tick(dt,players){
    time+=dt;
    if(!settings.spores)spores.length=0;
    for(const fern of ferns){
      const occupied=players.some(p=>dist(p.point,fern.p)<fern.r+.14);
      fern.light=occupied?Math.min(1,fern.light+dt*5):Math.max(0,fern.light-dt*.51);
    }
    for(const tree of trees)tree.contact=0;
    for(const id of tracks.keys())if(!players.some(p=>p.id===id))tracks.delete(id);
    for(const player of players){
      const p=player.point,id=player.id;
      if(!tracks.has(id))tracks.set(id,{prev:p,anchor:p,last:p,still:0,speed:0,clock:0,hue:175+(id*51)%145});
      const v=tracks.get(id),d=dist(p,v.prev),heading=Math.atan2(p[1]-v.prev[1],p[0]-v.prev[0]);
      v.speed+=(Math.min(6,d/Math.max(.001,dt))-v.speed)*(1-Math.exp(-dt*10));
      const fast=Math.min(1,v.speed/2.5),hue=v.hue+fast*58;

      if(d>.0001){
        const n=Math.min(95,Math.ceil(d/.08));
        for(let i=1;i<=n;i++){
          const q=step(v.prev,heading,d*i/n);
          line(step(v.prev,heading,d*(i-1)/n),q,hue,.035+.018*fast);
          if(dist(v.last,q)<.13)continue;
          v.last=q;
          history.push({id,p:q,time});
          if(history.length>1600)history.shift();
          for(const sign of [-1,1])branch(q,heading+sign*random(.65,1.82),hue,random(.24,.82)*(1-.64*fast),2);
          if(fast<.68&&Math.random()<.28)bud(q,hue,.24);
          if(fast>.38)scatter(q,hue,6*fast,heading,fast*1.7);
        }
      }
      if(dist(p,v.anchor)>.19){v.anchor=p;v.still=0;v.clock=0;}
      v.prev=p;v.still+=dt;v.clock-=dt;
      touch(p);
      if(v.still>.42&&v.clock<=0){
        // Space out persistent sprouts once the visitor has settled.
        v.clock=.42+.58*Math.min(1,v.still/4.5);
        const size=Math.min(1.12,.28+v.still*.2),a=random(0,tau);
        branch(p,a,v.hue,size,2);
        bud(step(p,a,size*random(.35,.86)),v.hue+random(-26,50),size*.26);
        scatter(p,v.hue,5,a,.65);
      }
    }
    while(history.length&&time-history[0].time>settings.memory*1.8)history.shift();
    for(let i=roots.length-1;i>=0;i--){
      const r=roots[i],run=Math.min(r.left,dt*(.56+r.depth*.35));
      r.a+=r.bend*run*3+random(-.7,.7)*Math.sqrt(dt);
      const q=step(r.p,r.a,run);
      line(r.p,q,r.hue,.009+r.depth*.007);
      r.p=q;r.left-=run;
      if(r.depth&&Math.random()<run*4)branch(q,r.a+(Math.random()<.5?-1:1)*random(.45,1.05),r.hue+9,r.left*.72,r.depth-1);
      if(r.left<=0)roots.splice(i,1);
    }
    for(let i=spores.length-1;i>=0;i--){
      const s=spores[i];
      if(time-s.born>3){spores.splice(i,1);continue;}
      s.dx*=Math.exp(-dt*1.4);s.dy*=Math.exp(-dt*1.4);
      s.p=[s.p[0]+dt*(s.dx+.14*Math.cos(time*3+s.a)),s.p[1]+dt*(s.dy+.16*Math.sin(time*2+s.a))];
    }
    while(plants.length&&time-plants[0].born>settings.memory*1.7)plants.shift();
    for(let j=waves.length-1;j>=0;j--)if(time-waves[j].born>7.5)waves.splice(j,1);
    trees.forEach((tree,i)=>{
      // Each tree charges at a fixed rate. Several visitors can sustain it,
      // but crossing more branches never multiplies its charge rate.
      if(tree.contact){
        if(!tree.charge&&dt>0){cue('charge',tree.p);tree.born=time;tree.peak=0;}
        tree.charge=Math.min(1,tree.charge+dt/4.5);
        if(tree.charge===1&&tree.peak<1)awaken(tree,i);
        tree.peak=Math.max(tree.peak,tree.charge);
      }else{
        const charged=tree.charge>0;
        tree.charge=Math.max(0,tree.charge-dt/(settings.linger??5));
        if(tree.charge<1e-6)tree.charge=0;
        if(charged&&!tree.charge)cue('sleep',tree.p);
      }
    });
    if(!settings.memory)strokes.length=history.length=plants.length=roots.length=0;
    if(strokes.length>18000)strokes.splice(0,strokes.length-18000);
  }
  return {tick,pulse,tracks,trees,ferns,get awake(){return trees.filter(h=>h.peak===1&&h.charge>0).length;},strokes,spores,plants,waves,history};
}

// A persistent phosphorescence map. The canopy, ground and volumetric glow
// are sampled separately so the floor simulation can run at a lower cadence.
export function growthMap(){
  const side=1536,k=side/10.6;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=side;
  const c=canvas.getContext('2d',{alpha:false});c.scale(k,k);c.lineCap='round';
  const composite=document.createElement('canvas');
  composite.width=composite.height=side;
  const dust=composite.getContext('2d',{alpha:false});
  let current,last=-1;
  return function update(game,settings){
    if(current!==game){current=game;last=-1;c.globalCompositeOperation='source-over';c.fillStyle='#000';c.fillRect(0,0,11,11);}
    if(game.time-last<1/25)return;
    const dt=last<0?0:game.time-last;last=game.time;
    const f=game.forest;
    c.globalCompositeOperation='source-over';
    if(!settings.memory){c.fillStyle="#000";c.fillRect(0,0,11,11);}
    else if(Math.floor(last*4)!==Math.floor((last-dt)*4)){
      c.fillStyle='rgba(0,0,0,'+(1-Math.exp(-.65/settings.memory))+')';c.fillRect(0,0,11,11);
    }
    c.globalCompositeOperation='lighter';
    for(const {a,b,hue,width} of f.strokes){
      c.beginPath();c.moveTo(...a);c.lineTo(...b);
      c.strokeStyle='hsla('+hue+',100%,60%,.09)';c.lineWidth=width*3;c.stroke();
      c.strokeStyle='hsla('+hue+',100%,65%,.68)';c.lineWidth=width;c.stroke();
    }
    f.strokes.length=0;
    for(const b of f.plants){
      const age=last-b.born;
      if(age>1.6)continue;
      const r=b.size*Math.min(1,age/1.6);
      c.save();c.translate(...b.p);c.rotate(b.phase);
      for(let i=0;i<9;i++){
        c.rotate(2.4);
        const h=r*(.44+.06*i);
        c.beginPath();c.moveTo(0,0);c.bezierCurveTo(h*.16,-h*.38,h*.69,-h*.1,h,0);
        c.quadraticCurveTo(h*.32,h*.24,0,0);
        c.fillStyle='hsla('+(b.hue+i*3)+',96%,54%,.031)';c.fill();
        c.strokeStyle='hsla('+(b.hue+30)+',100%,71%,.12)';c.lineWidth=.009;c.stroke();
        c.beginPath();c.arc(h,0,.014,0,tau);c.fillStyle='#ffdf9777';c.fill();
      }
      c.restore();
    }
    if(!f.spores.length)return canvas;
    // Particles never bake into the persistent trails, even at long lifetimes.
    dust.setTransform(1,0,0,1,0,0);dust.globalCompositeOperation='copy';
    dust.drawImage(canvas,0,0);
    dust.scale(k,k);dust.globalCompositeOperation='lighter';
    for(const s of f.spores){
      dust.fillStyle='hsla('+s.hue+',100%,78%,'+Math.max(0,1-(last-s.born)/3)+')';
      dust.beginPath();dust.arc(...s.p,.013,0,tau);dust.fill();
    }
    return composite;

  };
}
