import {prepareHero} from './hero-skins.js';
import {heroVersion} from './hero-design.js';
import {prepareSkin} from './school-skins.js';
import {selectSource} from './tracking.js';
import {createPlayer,move,inside,MAX_PLAYERS} from './game.js';

export function post(route,data){
  return fetch('./operator/'+route,{
    method:'POST',headers:{'Content-Type':'application/json','X-CTG-Operator':'1'},
    body:JSON.stringify(data)
  }).then(response=>response.ok).catch(()=>false);
}

export function connectProjection(room,game,settings,input,port,configure){
  const id=crypto.randomUUID();
  const relay=new EventSource('./operator/projection?id='+id);
  const disconnect=selectSource(relay,input,port);
  const events=new Set();
  let enabled=false;
  relay.addEventListener('osc',event=>{enabled=JSON.parse(event.data);});
  function cue(key){
    if(!enabled||paused||relay.readyState!==EventSource.OPEN)return;
    if(!events.size)queueMicrotask(()=>{
      if(enabled&&events.size)post('events',{id,game:game.id,events:[...events]});
      events.clear();
    });
    events.add(key);
  }
  let mouse, expires=0, controller, viewers=0, sent=-Infinity, posting=false, paused=false;
  const release=()=>{
    if(mouse){
      game.charge.delete(mouse.id);game.forest?.tracks.delete(mouse.id);
      mouse=null;
    }
    controller=null;
  };
  function viewersChanged(count){
    viewers=count;
    // Operator tabs can be closed without a final configure message.
    if(!count&&settings.markers){
      settings.markers=0;
      if(settings.operatorOverrides)delete settings.operatorOverrides.markers;
    }
  }
  relay.addEventListener('viewers',event=>viewersChanged(+event.data));
  relay.addEventListener('configure',event=>configure(JSON.parse(event.data)));
  relay.onerror=()=>{viewersChanged(0);release();};
  relay.addEventListener('input',event=>{
    const {id,action,x,z}=JSON.parse(event.data),now=performance.now();
    if(action==='release'){
      if(controller===id)release();
      return;
    }
    if(paused||(action==='duck'&&!game.tide))return;
    const point=[x,z];
    if(!inside(point,room,0)||input.players(now).length>=MAX_PLAYERS)return;
    if(controller!==id)release();
    if(!mouse){
      mouse=createPlayer(point,2000000);
      mouse.trackingId='Mouse';controller=id;
    }else{
      const controls=input.controls;
      move(mouse,point,room,(controls?.smooth??settings.smooth)/1000,now,
        game.garden?0:(controls?.aimMinCm??settings.aimMinCm)/100);
    }
    expires=now+750;
    if(action==='jump'&&(!game.garden||(input.controls?.forestJumps??settings.forestJumps))){
      mouse.jumpUntil=now+420;
      game.jump(mouse);
    }
    if(action==='duck')game.duck(mouse);
    if(action==='fire'&&!game.garden)game.fire(mouse);
  });
  function players(now){
    const visitors=input.players(now);
    if(now>expires||visitors.length>=MAX_PLAYERS)release();
    return mouse?[...visitors,mouse]:visitors;
  }
  let gl,drawn=-Infinity,ready,failed,scheduled,staging,fast=false;
  const accepted=new Set(),hero={version:heroVersion};
  function stageHeroes(packet){
    const p=packet.pending;
    if(p&&![hero.ready,hero.failed,hero.staging].includes(p.id)){
      hero.staging=p.id;
      prepareHero(gl,p).then(()=>{hero.ready=p.id;},error=>{
        console.warn('Hero not staged',error);hero.failed=p.id;
      }).finally(()=>{hero.staging=null;});
    }
    if(p?.start&&hero.ready===p.id)hero.scheduled=p.id;
    for(const job of packet.schools)game.acceptHero(job,job.start+job.plan.arrival*1000<packet.now);
  }
  async function stateUpdate(frame){
    const playing=!!gl&&!paused&&game.id==='pelagia'&&!gl.isContextLost()&&performance.now()-drawn<2200;
    const school={playing,version:'pilchard-1',ready,failed,scheduled,hero:{...hero,playing}};
    const response=await fetch('./operator/state',{
      method:'POST',headers:{'Content-Type':'application/json','X-CTG-Operator':'1'},
      body:JSON.stringify({id,frame,school}),signal:AbortSignal.timeout(3000)
    });
    if(!playing||response.status!==200){fast=false;return;}
    const packet=await response.json(),p=packet.pending;
    fast=!!p||!!packet.hero?.pending;
    if(packet.hero)stageHeroes(packet.hero);
    if(p&&ready!==p.id&&staging!==p.id&&failed!==p.id){
      staging=p.id;
      prepareSkin(gl,p).then(()=>{ready=p.id;},error=>{
        console.warn('School not staged',error);failed=p.id;
      }).finally(()=>{staging=null;});
    }
    if(p?.start&&ready===p.id)scheduled=p.id;
    for(const job of packet.schools){
      if(accepted.has(job.id))continue;
      accepted.add(job.id);
      if(accepted.size>32)accepted.delete(accepted.values().next().value);
      game.acceptSchool(job,scheduled!==job.id&&job.start<packet.now);
    }
  }
  let sentHistory;
  function publish(now,active,renderFps,performanceReport,history){
    if(posting||relay.readyState!==EventSource.OPEN||now-sent<(viewers||fast?40:game.id==='pelagia'?320:750))return;
    sent=now;
    const frame={};
    if(viewers){
      for(const key of ['id','garden','tide','time','level','era','eraName','started','motion','boost',
        'frozen','pops','celebration','shots','targets','bursts','rapid','freeze','nuke','spray'])frame[key]=game[key];
      const {operatorOverrides,...values}=settings;
      frame.settings={...values,...input.controls};
      frame.paused=paused;
      frame.renderFps=renderFps;
      frame.performance=performanceReport;
      if(history&&sentHistory!==history){
        frame.history=history;sentHistory=history;
      }
      frame.forestJumps=input.controls?.forestJumps??settings.forestJumps;
      frame.players=active.map(({id,trackingId,point,sensor,aim,travel,height,w,slope,jumpUntil})=>({
        id,trackingId,point,sensor,aim,travel,height,w,slope,jumpMs:Math.max(0,(jumpUntil??0)-now)
      }));
      if(settings.markers)frame.outside=input.outside;
      frame.charge=[...game.charge];
      frame.tracking=now-input.received<=500;
      if(game.garden){
        const {forest}=game;
        frame.forest={activity:forest.activity,quiet:forest.quiet,harmony:forest.harmony,invite:forest.invite,signals:forest.signals,awake:forest.awake,trees:forest.trees,ferns:forest.ferns,waves:forest.waves,
          spores:forest.spores,plants:forest.plants,history:forest.history,tracks:[...forest.tracks]};
      }
    }
    posting=true;
    stateUpdate(frame).catch(()=>{fast=false;}).finally(()=>{posting=false;});
  }
  return {players,publish,cue,
    rendered(context){gl=context;drawn=performance.now();},
    get connection(){return relay.readyState===EventSource.OPEN?(viewers?'operator':'online'):'offline';},
    setPaused(value){paused=value;if(value)release();},
    close(){enabled=false;release();disconnect();relay.close();}};
}
