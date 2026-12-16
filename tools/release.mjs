// Run before publishing so the gallery can fetch exactly this set of assets.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../dist/',import.meta.url);
const files={};
for(const relative of fs.readdirSync(root,{recursive:true}).sort()){
  const file=relative.replaceAll('\\','/');
  if(file==='release.json'||!fs.statSync(new URL(file,root)).isFile())continue;
  if(!/^(?:[\w-]+\.(?:js|html|css|obj|frag)|maps\/[\w-]+\.webp)$/.test(file))throw Error('Review gallery sync support for '+file);
  const bytes=fs.readFileSync(new URL(file,root));
  const data=file.endsWith('.webp')?bytes:bytes.toString('utf8').replaceAll('\r\n','\n');
  files[file]=createHash('sha256').update(data).digest('hex');
}
// Hosts sometimes append a per-request script to HTML. Supply the exact
// original entry point with its checksum for offline gallery installations.
const index=fs.readFileSync(new URL('index.html',root),'utf8');
const runtime={};
const bridge=new URL('../gallery/',import.meta.url);
for(const name of fs.readdirSync(bridge).sort()){
  const url=new URL(name,bridge);
  if(!fs.statSync(url).isFile())continue;
  if(!/^[a-zA-Z0-9 _-]+\.(?:js|mjs|html|css|py|cmd)$/.test(name))throw Error('Review gallery source: '+name);
  runtime[name]=fs.readFileSync(url,'utf8').replaceAll('\r\n','\n');
  files['runtime/'+name]=createHash('sha256').update(runtime[name]).digest('hex');
}
fs.writeFileSync(new URL('release.json',root),JSON.stringify({site:'ctg-games-lab',files,index,runtime},null,2)+'\n');

