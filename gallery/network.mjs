// Gallery-only UDP endpoints. The web server and all configuration stay on loopback.
import {createSocket} from 'node:dgram';
import {isIPv4} from 'node:net';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';

export const channels={
  pelagia:{
    shoal:'visitor/enter',rush:'school/scare',curious:'school/curious',jump:'jump/cavitation',
    call:'manta/approach',dive:'manta/dive',pass:'manta/pass',pearl:'pearl',
    flush:'flounder/scurry',knock:'chest/open',reach:'octopus/reach',clunk:'chest/close',
    return:'flounder/return',bury:'flounder/bury'
  },
  forest:{entry:'entry',jump:'jump',charge:'tree/charge',awake:'tree/awake',sleep:'tree/sleep'},
  bugs:{jump:'jump',laser:'laser',boost:'rapid/start',burst:'rapid/volley',spray:'spray',
    freeze:'freeze',thaw:'thaw',nuke:'discharge',exit:'exit',impact:'impact',splat:'splat',
    clear:'level/clear',level:'level/start'}
};
const defaults={
  source:'bridge',bind:'0.0.0.0',port:3333,sender:'',profile:'auto',
  x0:0,x1:9.938725,z0:0,z1:10.287333,wScale:4,jumpSpeed:.65,
  enabled:false,host:'127.0.0.1',outPort:9000,pulse:60
};
const profiles=['3Dcur','25Dcur','2.5Dcur','3Dblb','25Dblb','2.5Dblb','2Dcur','2Dblb'];
function validate(input){
  const c=Object.fromEntries(Object.keys(defaults).map(k=>[k,input[k]]));
  const range=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
  if(!['bridge','tuio','mouse'].includes(c.source)||!['auto','rows',...profiles].includes(c.profile)||
    !isIPv4(c.bind)||!isIPv4(c.host)||c.sender!==''&&!isIPv4(c.sender)||
    typeof c.enabled!=='boolean'||![c.port,c.outPort].every(x=>Number.isInteger(x)&&range(x,1,65535))||
    !range(c.pulse,20,500)||!range(c.wScale,1,6)||!range(c.jumpSpeed,.1,3)||
    ![c.x0,c.x1,c.z0,c.z1].every(x=>range(x,-100,100))||c.x0===c.x1||c.z0===c.z1)
    throw Error('Check IPv4 addresses, ports, calibration and pulse length.');
  return c;
}

// OSC messages and nested bundles. Reject the whole datagram on a bad boundary.
export function decode(packet){
  const messages=[];
  function parse(b,depth){
    if(depth>6||!b.length||b.length%4||messages.length>=512)throw Error('OSC size');
    let i=0;
    function string(){
      const end=b.indexOf(0,i);
      if(end<0)throw Error('OSC string');
      const value=b.toString('utf8',i,end);
      i=(end+4)&~3;
      return value;
    }
    const address=string();
    if(address==='#bundle'){
      i+=8;
      if(i>b.length)throw Error('OSC timetag');
      while(i<b.length){
        const size=b.readInt32BE(i);i+=4;
        if(size<=0||i+size>b.length)throw Error('OSC element');
        parse(b.subarray(i,i+size),depth+1);i+=size;
      }
      return;
    }
    if(!address.startsWith('/'))throw Error('OSC address');
    const tags=string(),args=[];
    if(tags[0]!==','||tags.length>1025)throw Error('OSC tags');
    for(const type of tags.slice(1)){
      if(type==='s')args.push(string());
      else if(type==='i'){args.push(b.readInt32BE(i));i+=4;}
      else if(type==='f'){args.push(b.readFloatBE(i));i+=4;}
      else if(type==='d'){args.push(b.readDoubleBE(i));i+=8;}
      else if(type==='h'||type==='t'){args.push(b.readBigInt64BE(i).toString());i+=8;}
      else throw Error('OSC type');
    }
    if(i!==b.length)throw Error('OSC payload');
    messages.push({address,args});
  }
  parse(packet,0);
  return messages;
}

const validId=x=>Number.isSafeInteger(x)||typeof x==='string'&&x.length>0&&x.length<=64;
function row([id,u,v,w],height){
  if(!validId(id)||![u,v].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||
    height&&!Number.isFinite(w))throw Error('Invalid centroid');
  return {id:String(id),u,v,w:height?w:null};
}

export function tuioReader(config){
  let people=new Map(),last=-Infinity,sequence,profile='';
  return (messages,now)=>{
    const rows=config.profile==='rows';
    const stream=now-last>500?'':profile;
    const available=profiles.filter(p=>messages.some(m=>m.address==='/tuio/'+p));
    const selected=config.profile==='auto'?
      (stream&&(!available.length||profiles.indexOf(stream)<=profiles.indexOf(available[0]))?stream:available[0]):config.profile;
    if(!selected)return;
    const fresh=selected!==stream;
    const next=new Map(fresh?[]:people);
    let changed=false,seq,alive;
    for(const {address,args} of messages){
      if(rows){
        if(args.length!==5)continue;
        const p=row(args,true);
        next.set(p.id,{...p,seen:now});changed=true;
        continue;
      }
      if(address!=='/tuio/'+selected)continue;
      const [action,...values]=args;
      if(action==='alive'){
        if(!values.every(validId))throw Error('TUIO alive');
        alive=new Set(values.map(String));changed=true;
      }else if(action==='set'){
        // On 2D streams the next fields are velocity or angle, never height.
        const p=row(values,!selected.startsWith('2D'));
        next.set(p.id,{...p,seen:now});changed=true;
      }else if(action==='fseq'&&Number.isInteger(values[0]))seq=values[0];
    }
    if(!changed)return;
    if(!fresh&&seq>=0&&sequence!=null&&seq<sequence&&sequence-seq<0x40000000)return;
    for(const [id,p] of next){
      if(alive?!alive.has(id):now-p.seen>500)next.delete(id);
      else if(alive)next.set(id,{...p,seen:now});
    }
    if(next.size>512)throw Error('Too many centroids');
    sequence=seq>=0?seq:undefined;
    profile=selected;people=next;last=now;
    const {x0,x1,z0,z1,wScale,jumpSpeed}=config;
    return {profile,timeMs:now,controls:{wScale,jumpSpeed},players:Array.from(next.values(),({id,u,v,w})=>
      ({id,u,v,w,x:x0+u*(x1-x0),z:z0+v*(z1-z0)}))};
  };
}

function osc(address,value){
  const offset=(address.length+4)&~3;
  const b=Buffer.alloc(offset+8);
  b.write(address);b.write(',i',offset);b.writeInt32BE(value,offset+4);
  return b;
}

export function network(file){
  let config={...defaults},rx,tx,receiving=false,rxError='',txError='',saveError='';
  let latest,last=-Infinity,invalid=0,rate=[],from='',observed='',sent=0;
  const clients=new Set(),pending=new Map(),recent=[];
  try{config=validate(JSON.parse(readFileSync(file,'utf8')));}
  catch(e){if(e.code!=='ENOENT')saveError='Settings unreadable. Using defaults.';}
  function write(res,event,data){
    if(res.writableLength>65536){res.destroy();return;}
    res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n');
  }
  const broadcast=(event,data)=>{for(const res of clients)write(res,event,data);};
  function receive(){
    rx?.close();rx=null;receiving=false;rxError='';latest=null;last=-Infinity;
    invalid=0;rate=[];from='';observed='';
    broadcast('source',config.source);
    if(config.source!=='tuio')return;
    const socket=rx=createSocket('udp4'),read=tuioReader(config);
    socket.on('error',e=>{
      if(rx!==socket)return;
      rxError=e.code||e.message;receiving=false;rx=null;socket.close();
    });
    socket.on('message',(packet,peer)=>{
      if(rx!==socket||config.sender&&peer.address!==config.sender)return;
      const now=performance.now();
      try{
        const messages=decode(packet);
        observed=messages[0]?.address.slice(0,64)||'';
        const frame=read(messages,now);
        if(!frame)return;
        last=now;from=peer.address;latest=frame;
        rate.push(now);if(rate.length>2000)rate.shift();
        broadcast('centroids',frame);
      }catch{invalid++;}
    });
    socket.bind(config.port,config.bind,()=>{if(socket===rx)receiving=true;});
  }
  function send(address,value){
    if(!tx){
      tx=createSocket('udp4');
      tx.on('error',e=>{txError=e.message;});
    }
    tx.send(osc(address,value),config.outPort,config.host,e=>{if(e)txError=e.message;});
  }
  function reset(){
    for(const [address,timer] of pending){clearTimeout(timer);send(address,0);}
    pending.clear();tx?.close();tx=null;
  }
  function pulse(address){
    if(!config.enabled)return false;
    // A burst of simultaneous impacts on the same channel is one sound.
    if(pending.has(address))return true;
    send(address,1);
    pending.set(address,setTimeout(()=>{pending.delete(address);send(address,0);},config.pulse));
    recent.unshift({time:Date.now(),address});recent.length=Math.min(20,recent.length);
    sent++;
    return true;
  }
  receive();
  return {
    attach(res){
      clients.add(res);res.on('close',()=>clients.delete(res));
      write(res,'source',config.source);
      if(latest&&performance.now()-last<500)write(res,'centroids',latest);
    },
    save(input){
      const next=validate({...config,...input});
      const temporary=new URL(file.href+'.tmp');
      writeFileSync(temporary,JSON.stringify(next,null,2)+'\n');
      renameSync(temporary,file);
      const changed=Object.keys(next).filter(k=>next[k]!==config[k]);
      const output=['enabled','outPort','host','pulse'];
      if(changed.some(k=>output.includes(k))){reset();txError='';}
      config=next;saveError='';
      if((rxError&&Object.hasOwn(input,'source'))||changed.some(k=>!output.includes(k)))receive();
    },
    status(){
      const now=performance.now(),age=Math.round(now-last);
      rate=rate.filter(t=>now-t<1000);
      return {config,saveError,receiving,rxError,txError,invalid,from,observed,age:Number.isFinite(age)?age:null,
        profile:latest?.profile,count:age<500?latest.players.length:0,rate:rate.length,sent,recent};
    },
    event(game,key){
      if(!Object.hasOwn(channels,game)||!Object.hasOwn(channels[game],key))return false;
      return pulse('/ctg/'+game+'/'+channels[game][key]);
    },
    test:()=>pulse('/ctg/test'),
    close(){rx?.close();rx=null;reset();}
  };
}
