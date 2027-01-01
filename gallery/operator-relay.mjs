// Loopback relay. Only the gallery page advances the game.
export function operatorRelay(io,hub,control={}) {
  const operators=new Set();
  const outputs=new Set();
  let output={mode:'games'};
  let projection, snapshot, controller, lastFrame=0, lastCommand=0;
  const active=()=>projection&&Date.now()-lastFrame<2000;
  const demand=()=>{if(projection)send(projection.res,'viewers',String(operators.size));};
  const send=(res,event,data)=>{
    if(res.writableLength>256*1024){res.destroy();return;}
    res.write('event: '+event+'\ndata: '+data+'\n\n');
  };
  const broadcast=(event,data)=>{
    for(const res of operators)send(res,event,data);
  };
  // Only a recent, rendering Pelagia frame can confirm a handover.
  let pelagiaPlaying=false;
  control.status=()=>({online:!!active(),games:output.mode==='games',
    playing:!!active()&&output.mode==='games'&&pelagiaPlaying});
  control.select=()=>{
    if(!active()||output.mode!=='games')throw Error('Open Live and verify the Web Render TOP first.');
    if(!pelagiaPlaying)send(projection.res,'configure',JSON.stringify({game:'pelagia',paused:false}));
  };
  return async function relay(req,res) {
    const url=new URL(req.url,'http://127.0.0.1');
    const route=url.pathname;
    if(!route.startsWith('/operator/'))return false;
    const end=(status)=>{res.writeHead(status);res.end();return true;};
    const origin='http://'+req.headers.host;
    if(!/^127\.0\.0\.1:\d+$/.test(req.headers.host??'')||
      (req.headers.origin&&req.headers.origin!==origin))return end(403);
    if(req.method==='GET'&&route==='/operator/network'){
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(io.status()));return true;
    }
    if(req.method==='GET'&&route==='/operator/tracking'){
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
      io.attach(res);
      const heartbeat=setInterval(()=>send(res,'heartbeat','null'),10000);
      res.on('close',()=>clearInterval(heartbeat));
      return true;
    }
    if(req.method==='GET'&&route==='/operator/output'){
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
      send(res,'output',JSON.stringify(output));
      outputs.add(res);
      const heartbeat=setInterval(()=>send(res,'heartbeat','null'),10000);
      res.on('close',()=>{clearInterval(heartbeat);outputs.delete(res);});
      return true;
    }
    if(req.method==='GET'&&['/operator/view','/operator/projection'].includes(route)){
      const isProjection=route.endsWith('/projection');
      const id=url.searchParams.get('id');
      if(isProjection&&!/^[a-z0-9-]{16,64}$/.test(id??''))return end(400);
      if(isProjection&&active()&&projection.id!==id)return end(409);
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
      res.write(': connected\n\n');
      const heartbeat=setInterval(()=>send(res,'heartbeat','null'),10000);
      if(isProjection){
        const old=projection;
        projection={id,res};pelagiaPlaying=false;lastFrame=0;snapshot=null;lastFrame=0;controller=null;
        old?.res.end();
        io.attach(res);
        send(res,'osc',String(io.status().config.enabled));
        broadcast('offline','null');
        demand();
      }else{
        operators.add(res);
        demand();
        if(active()&&snapshot)send(res,'frame',snapshot);
      }
      res.on('close',()=>{
        clearInterval(heartbeat);
        if(operators.delete(res))demand();
        if(projection?.res===res){projection=null;snapshot=null;controller=null;broadcast('offline','null');}
      });
      return true;
    }
    if(req.method!=='POST'||req.headers.origin!==origin||
      req.headers['x-ctg-operator']!=='1')return end(403);
    if(!['/operator/state','/operator/input','/operator/output','/operator/network','/operator/test','/operator/events'].includes(route))return end(404);
    let body='';
    const limit=route.endsWith('/output')?32*1024*1024:1024*1024;
    for await(const chunk of req){
      body+=chunk;
      if(body.length>limit)return end(413);
    }
    let data;
    try{data=JSON.parse(body);}catch{return end(400);}
    if(!data||typeof data!=='object')return end(400);
    if(route==='/operator/network'){
      try{io.save(data);}catch(e){
        res.writeHead(400,{'Content-Type':'text/plain'});res.end(e.message);return true;
      }
      if(projection)send(projection.res,'osc',String(io.status().config.enabled));
      return end(204);
    }
    if(route==='/operator/test')return end(io.test()?204:409);
    if(route==='/operator/events'){
      if(!projection||projection.id!==data.id||output.mode!=='games')return end(409);
      if(typeof data.game!=='string'||!Array.isArray(data.events)||data.events.length>64||
        !data.events.every(key=>typeof key==='string'))return end(400);
      for(const key of new Set(data.events))io.event(data.game,key);
      return end(204);
    }
    if(route.endsWith('/output')){
      let change;
      if(data.mode==='games')change=output={mode:'games'};
      else if(data.mode==='environment'&&data.project?.version===2&&data.project.scene){
        const {project,assetKey}=data;
        change={mode:'environment',project,assetKey};
        if(project.scene.assets)output=change;
        else{
          if(!assetKey||assetKey!==output.assetKey)return end(409);
          // New subscribers always receive a complete, current project.
          const scene={...project.scene,assets:output.project.scene.assets};
          output={...change,project:{...project,scene}};
        }
      }else return end(400);
      const message=JSON.stringify(change);
      for(const listener of outputs)send(listener,'output',message);
      return end(204);
    }
    if(route.endsWith('/state')){
      if(projection?.id!==data.id||typeof data.frame!=='object'||!data.frame)return end(409);
      lastFrame=Date.now();
      pelagiaPlaying=data.school?.playing===true;
      snapshot=operators.size&&data.frame.time!=null?JSON.stringify(data.frame):null;
      if(snapshot)broadcast('frame',snapshot);
      const state=hub?.frame(data.id,output.mode==='games'?data.school:null);
      if(state){
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify(state));return true;
      }
      return end(204);
    }
    if(!active())return end(503);
    const {id,action,x,z}=data;
    if(typeof id!=='string'||!/^[a-z0-9-]{16,64}$/.test(id))return end(400);
    if(action==='configure'){
      send(projection.res,'configure',JSON.stringify(data));
      return end(204);
    }
    if(
      !['move','release','fire','jump','duck'].includes(action)||
      (action!=='release'&&(!Number.isFinite(x)||!Number.isFinite(z))))return end(400);
    const now=Date.now();
    if(controller&&controller!==id&&now-lastCommand<750)return end(409);
    if(action==='release'&&controller!==id)return end(204);
    lastCommand=now;controller=action==='release'?null:id;
    send(projection.res,'input',JSON.stringify({id,action,x,z}));
    return end(204);
  };
}
