import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {isIPv4} from 'node:net';
import {inflateSync} from 'node:zlib';
import {matches,sign,endpoint,version} from './school-link.mjs';
import {design,timing,bytes,slots} from './dist/school-design.js';
import {design as heroDesign,heroVersion,paintBytes,duration} from './dist/hero-design.js';
const validId=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
function unpack(body,hero){
  const n=body.readUInt32BE();
  if(n<10||n>1024||n+4>=body.length)throw Error('Invalid size');
  const m=JSON.parse(body.subarray(4,4+n));
  if(!validId(m?.id)||m.version!==(hero?heroVersion:version))throw Error('Incompatible school');
  const style=(hero?heroDesign:design)(m.style),size=hero?paintBytes(style.species):bytes;
  const pixels=inflateSync(body.subarray(4+n),{maxOutputLength:size});
  if(pixels.length!==size)throw Error('Invalid paint dimensions');
  return {id:m.id,style,pixels};
}
export function receiver(config,now=Date.now,hero=false){
  const protocol=hero?heroVersion:version,prefix=hero?'/heroes/':'/schools/';
  const maximum=(hero?paintBytes('turtle'):bytes)+8192;
  const {bind,port,key,sender}=config;
  endpoint(bind,port,key);
  if(!isIPv4(sender))throw Error('Set kiosk sender IPv4');
  const plan=hero?{arrival:duration/1000,reset:duration/1000,spread:0}:timing(config.metresPerSecond,config.gapMetres,config.transitSeconds);
  const textures=new Map(),commits=[],seen=new Map(),nonces=new Map();
  let pending,owner,last=-Infinity,busyUntil=0,failed=false;
  function discard(){if(pending)textures.delete(pending.id);pending=null;}
  function prune(){
    const t=now();
    if(pending&&(pending.until<t||t-last>3500))discard();
    for(const [k,d] of nonces)if(d<t)nonces.delete(k);
    for(const [k,d] of seen)if(d.until<t)seen.delete(k);
    if(hero){
      for(let i=commits.length-1;i>=0;i--)if(commits[i].retireAt<t){
        textures.delete(commits[i].id);commits.splice(i,1);
      }
    }else while(commits.length>5&&commits[0].retireAt<t)textures.delete(commits.shift().id);
  }
  function status(){
    prune();
    return failed?'Listener unavailable':now()-last>3500?'Waiting for Pelagia':pending||now()<busyUntil?'Transferring':'Ready';
  }
  const meta=item=>({id:item.id,slot:item.slot,style:item.style,start:item.start,plan});
  // Driven only by the active local Web Render TOP's pre-existing operator connection.
  function frame(id,state){
    prune();
    if(!state?.playing||state.version!==protocol){
      if(owner===id){last=-Infinity;discard();}
      return null;
    }
    if(owner!==id){discard();owner=id;}
    last=now();
    if(pending&&state.failed===pending.id)discard();
    if(pending&&state.ready===pending.id)pending.ready=true;
    if(pending?.start&&pending.start<now()+600)discard();
    if(pending?.start&&state.scheduled===pending.id){
      const job=pending;
      pending=null;
      const old=hero?commits.find(c=>!c.retireAt&&c.style.species===job.style.species):commits.at(-5);
      if(old)old.retireAt=job.start+1000*(plan.arrival+plan.spread+10);
      commits.push(job);
      seen.set(job.id,{start:job.start,until:now()+600000});
      busyUntil=job.start+1000*(plan.arrival+plan.spread+10.5);
      console.log(hero?'Hero scheduled':'School scheduled',job.id,'at',new Date(job.start).toISOString());
    }
    return {version:protocol,now:now(),pending:pending?meta(pending):null,
      schools:(hero?commits.filter(job=>!job.retireAt):commits.slice(-5)).map(meta)};
  }
  function handle(path,body){
    const mode=status();
    if(path==='/v1/status')return {mode,version:protocol,plan};
    if(path==='/v1/prepare'){
      if(mode!=='Ready')return {error:mode};
      let data;try{data=unpack(body,hero);}catch{return {error:hero?'Invalid hero data':'Invalid school data'};}
      if(seen.has(data.id))return {error:'Already released'};
      const slot=Array.from({length:hero?4:slots},(_,i)=>i+1).find(i=>!commits.some(c=>c.slot===i));
      if(!slot)return {error:'Transferring'};
      const {pixels,...info}=data;
      textures.set(info.id,pixels);
      pending={...info,slot,until:now()+16000};
      return {id:info.id};
    }
    const [,action,id]=path.match(/^\/v1\/(check|commit)\/([a-f0-9]{32})$/)||[];
    if(!id)return {error:'Unknown request'};
    if(seen.has(id))return {phase:'scheduled',start:seen.get(id).start,plan};
    if(id!==pending?.id)return {error:'Release expired'};
    if(action==='commit'&&pending.ready&&!pending.start){
      pending.start=now()+2400;
      pending.until=pending.start+2000;
    }
    return {phase:pending.start?'confirming':pending.ready?'ready':'preparing',plan};
  }
  const server=createServer({maxHeaderSize:4096,requestTimeout:7000,headersTimeout:5000},async(req,res)=>{
    const nonce=req.headers['x-school-nonce'],stamp=req.headers['x-school-at'],length=Number(req.headers['content-length']);
    const reject=()=>res.writeHead(403,{Connection:'close'}).end();
    if(req.socket.remoteAddress!==sender||req.method!=='POST'||req.headers.origin||req.headers['sec-fetch-site']||
      !Number.isInteger(length)||length<0||length>maximum||!/^[a-f0-9]{32}$/.test(nonce??'')||
      !/^\d{13}$/.test(stamp??'')||req.url.length>64)return reject();
    try{
      const chunks=[];let n=0;
      for await(const chunk of req){n+=chunk.length;if(n>maximum)return reject();chunks.push(chunk);}
      const body=Buffer.concat(chunks);prune();
      if(n!==length||!matches(req.headers['x-school-mac'],sign(key,[req.url,nonce,stamp].join('|'),body))||
        nonces.has(nonce)||nonces.size>2048||req.url!=='/v1/status'&&Math.abs(now()-Number(stamp))>20000)return reject();
      nonces.set(nonce,now()+42000);
      const result=handle(req.url,body),data=Buffer.from(JSON.stringify({...result,now:now()}));
      res.writeHead(200,{'content-type':'application/json','x-school-mac':sign(key,nonce+'|200',data),'cache-control':'no-store'}).end(data);
    }catch{if(!res.headersSent)reject();else res.destroy();}
  });
  server.maxConnections=8;
  server.setTimeout(7500,s=>s.destroy());
  server.on('error',e=>{failed=true;console.error('School listener offline:',e.message);});
  return {frame,status,server,
    start(){server.listen(port,bind,()=>console.log(hero?'Heroes on':'Room 2 schools on',bind,port,'from',sender));},
    local(req,res){
      if(!req.url.startsWith(prefix))return false;
      const id=req.url.split('/')[2];
      if(req.method!=='GET'||!/^127\.0\.0\.1:\d+$/.test(req.headers.host??'')||
        req.headers.origin&&req.headers.origin!=='http://'+req.headers.host||
        req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403).end();return true;}
      const headers={'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'};
      if(req.url===prefix+'status'){
        res.writeHead(200,{...headers,'Content-Type':'application/json'}).end(JSON.stringify({mode:status(),bind,port,sender,version:protocol,plan,visitors:hero?commits.filter(c=>!c.retireAt).length:commits.slice(-5).length}));return true;
      }
      if(validId(id)&&textures.has(id))res.writeHead(200,{...headers,'Content-Type':'application/octet-stream'}).end(textures.get(id));
      else res.writeHead(404).end();
      return true;
    },
    close(){server.close();server.closeAllConnections();}
  };
}
function listen(hero){
  const file=hero?'hero-receiver.json':'school-receiver.json';
  try{
    const config=JSON.parse(readFileSync(new URL('./'+file,import.meta.url),'utf8').replace(/^\uFEFF/,''));
    if(!config.enabled)return;
    const hub=receiver(config,Date.now,hero);hub.start();return hub;
  }catch(e){if(e.code!=='ENOENT')console.error(file+' disabled:',e.message);}
}
// Independent senders, keys, transfer clocks and staging acknowledgements.
// The projection's existing authenticated local state poll drives both.
export function configuredReceiver(){
  const fish=listen(false),heroes=listen(true);
  if(!heroes)return fish;
  return {
    local:(req,res)=>heroes.local(req,res)||fish?.local(req,res),
    close(){fish?.close();heroes.close();},
    frame(id,state){
      const school=fish?.frame(id,state),hero=heroes.frame(id,state?.hero);
      if(!hero)return school;
      return {...(school??{schools:[]}),hero};
    }
  };
}
