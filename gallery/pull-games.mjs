// Run on the gallery laptop, outside playback. Never execute downloaded scripts here.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const origin='https://ctg-games-lab.deeder.chatgpt.site/';
const baseline=path.join(root,'.games-release.json');
const runtimePaths=
{
  "server.mjs": "server.mjs",
  "school-link.mjs": "school-link.mjs",
  "school-receiver.mjs": "school-receiver.mjs",
  "operator-relay.mjs": "operator-relay.mjs",
  "network.mjs": "network.mjs",
  "gallery.js": "dist/gallery.js",
  "gallery.html": "dist/gallery.html",
  "projection-link.js": "dist/projection-link.js",
  "tracking.js": "dist/tracking.js",
  "live.js": "dist/live.js",
  "live.css": "dist/live.css",
  "send_tracking.py": "touchdesigner/send_tracking.py",
  "sender-test.py": "tools/sender-test.py",
  "live-test.mjs": "tools/live-test.mjs",
  "gallery-test.mjs": "tools/gallery-test.mjs",
  "build_outputs.py": "touchdesigner/build_outputs.py",
  "stop-server.mjs": "tools/stop-server.mjs",
  "pull-games.mjs": "tools/pull-games.mjs",
  "Start.cmd": "Start.cmd",
  "Stop.cmd": "Stop.cmd",
  "Pull Games.cmd": "Pull Games.cmd"
}
;
const runtimeKey=name=>name.startsWith('runtime/')&&Object.hasOwn(runtimePaths,name.slice(8))?name.slice(8):null;
const dest=name=>path.join(root,runtimeKey(name)?runtimePaths[runtimeKey(name)]:path.join('dist',name));
const digest=(name,bytes)=>createHash('sha256').update(name.endsWith('.webp')?bytes:bytes.toString('utf8').replaceAll('\r\n','\n')).digest('hex');
const local=name=>fs.existsSync(dest(name))?digest(name,fs.readFileSync(dest(name))):null;
async function download(name,version,manifest){
  if(runtimeKey(name)){
    const source=JSON.parse(manifest).runtime?.[runtimeKey(name)];
    if(typeof source!=='string')throw Error('Missing gallery source in release: '+name);
    return Buffer.from(source);
  }
  if(name==='index.html'){
    const {index}=JSON.parse(manifest);
    if(typeof index!=='string')throw Error('Missing original HTML in the release catalog.');
    return Buffer.from(index);
  }
  const url=new URL(name,origin);
  url.searchParams.set('release',version);
  let bytes;
  try{
    const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(120000)});
    if(!res.ok)throw Error('HTTP '+res.status);
    bytes=Buffer.from(await res.arrayBuffer());
  }catch(e){throw Error(name+' '+e.message+' '+(e.cause?.message??''));}
  if(bytes.length>32*1024*1024)throw Error('File exceeds 32 MB limit: '+name);
  return bytes;
}
function catalog(bytes){
  const {site,files}=JSON.parse(bytes);
  if(site!=='ctg-games-lab'||!files?.['game.js']||!files['index.html']||Object.keys(files).length>256)throw Error('Unexpected release catalog');
  const names=new Set();
  for(const [name,hash] of Object.entries(files)){
    const key=name.toLowerCase();
    if((!runtimeKey(name)&&!/^(?:[\w-]+\.(?:js|html|css|obj|frag)|maps\/[\w-]+\.webp)$/.test(name))||
      ['gallery.html','gallery.js','tracking.js','live.js','live.css','layout.json',
        'operator.html','operator.js','operator.css','projection-link.js'].includes(key)||names.has(key)||
      /^(?:maps\/)?(?:con|prn|aux|nul|com\d|lpt\d)\./i.test(name)||!/^[a-f0-9]{64}$/.test(hash))
      throw Error('Review file before importing: '+name);
    names.add(key);
  }
  return files;
}
async function main(){
  const check=process.argv.includes('--check'),verify=process.argv.includes('--verify');
  if(process.argv.slice(2).some(a=>!['--check','--verify'].includes(a)))throw Error('Use --check or --verify');
  const saved=fs.readFileSync(baseline),before=catalog(saved);
  const manifest=await download('release.json',Date.now()),after=catalog(manifest);
  const pending=[],conflicts=[];
  for(const name of new Set([...Object.keys(after),...Object.keys(before)])){
    const hash=after[name]??null;
    // These two image sets and modules belonged solely to the retired game.
    if(!hash&&!/^(?:heartwood(?:-[a-z]+)?\.(?:js|css)|maps\/(?:heartwood|hall)\d+\.webp)$/.test(name))
      throw Error('Site removed '+name+'. Review the change with Codex.');
    const file=dest(name);
    for(const item of [root,path.join(root,'dist'),path.dirname(file),file])
      if(fs.lstatSync(item,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('Unexpected link: '+item);
    const old=local(name);
    if(old===hash)continue;
    if(old!==(before[name]??null)||name==='CTGWalls.obj')conflicts.push(name);
    else pending.push({name,old});
  }
  if(conflicts.length)throw Error('Local edits or geometry changes need review: '+conflicts.join(', '));
  console.log(pending.length?'Changes: '+pending.map(p=>p.name).join(', '):'All shared game files match the release catalog.');
  if(verify){
    const queue=Object.keys(after);
    await Promise.all(Array.from({length:4},async()=>{
      while(queue.length){
        const name=queue.pop();
        if(digest(name,await download(name,after[name],manifest))!==after[name])throw Error('Published file mismatch: '+name);
      }
    }));
    console.log('Verified '+Object.keys(after).length+' published files.');
  }
  if(check||verify)return;
  const changed=Object.keys(after).length!==Object.keys(before).length||Object.keys(after).some(k=>after[k]!==before[k]);
  if(!changed&&!pending.length)return;
  for(const item of pending){
    if(!Object.hasOwn(after,item.name))continue;
    item.bytes=await download(item.name,after[item.name],manifest);
    if(digest(item.name,item.bytes)!==after[item.name])throw Error('Download mismatch: '+item.name+'. Retry after publication completes.');
  }
  const backup=path.join(root,'Game backups',new Date().toISOString().replaceAll(':','-'));
  fs.mkdirSync(path.join(backup,'maps'),{recursive:true});
  fs.writeFileSync(path.join(backup,'.games-release.json'),saved);
  for(const {name,old} of pending){
    if(local(name)!==old)throw Error('File changed during update: '+name);
    if(old){
      const copy=path.join(backup,name);
      fs.mkdirSync(path.dirname(copy),{recursive:true});
      fs.copyFileSync(dest(name),copy);
    }
  }
  const written=[];
  try{
    for(const {name,bytes,old} of pending){
      if(local(name)!==old)throw Error('Concurrent edit: '+name);
      if(!bytes){fs.unlinkSync(dest(name));written.push({name,old});continue;}
      const fd=fs.openSync(dest(name),old?'w':'wx');
      written.push({name,old});
      try{fs.writeFileSync(fd,bytes)}finally{fs.closeSync(fd)}
      if(local(name)!==after[name])throw Error('Write failed: '+name);
    }
    fs.writeFileSync(baseline,manifest);
  }catch(error){
    for(const {name,old} of written.reverse()){
      if(old)fs.copyFileSync(path.join(backup,name),dest(name));
      else if(local(name)===after[name])fs.unlinkSync(dest(name));
    }
    fs.writeFileSync(baseline,saved);
    throw error;
  }
  console.log('Updated. Backup: '+backup+'\nRun Stop then Start to load any server changes. Reload the Web Render TOP and operator interface.');
}
main().catch(e=>{console.error('Update stopped.',e.message,e.cause?.message??'');process.exitCode=1;});

