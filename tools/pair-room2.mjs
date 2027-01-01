import {createInterface} from 'node:readline/promises';
import {randomBytes} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {isIPv4} from 'node:net';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),file=name=>path.join(root,name);
const args=process.argv.slice(2),hero=args[0]==='--heroes';
if(hero)args.shift();
const label=hero?'Heroes':'Room 2',receiver=hero?'hero-receiver.json':'school-receiver.json';
const station=hero?'hero-station.json':'station.json';
const rl=args.length?null:createInterface({input:process.stdin,output:process.stdout});
const previous='C:\\CTG\\CTG-Local';
const get=async(label,i)=>rl?(await rl.question(label+' ')).trim():args[i]||'';
function write(name,obj){writeFileSync(file(name),JSON.stringify(obj,null,2)+'\r\n',{mode:0o600});}
try{
 if(!existsSync(file('server.mjs')))throw Error('Run Pair '+label+' in the installed VisVis folder.');
 const ips=rl?Object.values(networkInterfaces()).flat().filter(iface=>iface.family==='IPv4'&&!iface.internal).map(iface=>iface.address):[];
 console.log('Pelagia Room 3  /  Pair a '+label+' station');
 console.log('VisVis network addresses',ips.join(', '));
 const bind=await get('VisVis wired IPv4 address',0);
 const sender=await get(label+' wired IPv4 address',1);
 if(![bind,sender].every(ip=>isIPv4(ip)&&ip!=='0.0.0.0'))throw Error('Use two IPv4 addresses.');
 if(rl&&!ips.includes(bind))throw Error('Select a VisVis address from the list above.');
 if(rl&&sender===bind)throw Error('The kiosk needs its own IP address.');
 const existing=existsSync(file(receiver));
 if(existing&&(!rl||(await get('Replace the existing pairing and issue a new key? Type PAIR to continue.'))!=='PAIR'))
   throw Error('Existing pairing retained.');
 if(!hero&&!existing&&rl){
   let folder=(await get('Previous gallery folder (Enter uses '+previous+', - skips copying)'))||previous;
   folder=folder.replace(/^"|"$/g,'');
   if(folder!=='-'&&path.resolve(folder)!==path.resolve(root)){
     if(!existsSync(path.join(folder,'server.mjs')))throw Error('Gallery folder not found. Re-run with the previous installation path or enter - for a new install.');
     for(const name of ['ctg-network.json','dist/layout.json','dist/CTGWalls.obj']){
       const source=path.join(folder,name),target=file(name);
       if(!existsSync(source))continue;
       if(existsSync(target)){
         if(readFileSync(target).equals(readFileSync(source)))continue;
         if(existsSync(target+'.before-pair'))throw Error('Previous backup exists for '+name);
         copyFileSync(target,target+'.before-pair');
       }
       copyFileSync(source,target);console.log('Copied',name);
     }
   }
 }
 const key=randomBytes(32).toString('hex'),port=hero?8788:8787;
 write(receiver,hero?{enabled:true,bind,sender,port,key}:{enabled:true,bind,sender,port,key,metresPerSecond:1.7,gapMetres:6.096,transitSeconds:null});
 write(station,hero?{host:bind,port,key}:{host:bind,port,key,editorDisplay:'primary',projectorDisplay:'secondary',idleSeconds:120,preview:false});
 console.log('Copy',file(station),'beside Start '+label+'.cmd.');
 console.log('On VisVis allow inbound TCP',port,'only from',sender,'on the exhibit network.');
 console.log('Restart the VisVis server after changing the pairing.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{rl?.close();}
