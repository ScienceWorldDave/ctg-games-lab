import {createServer} from 'node:http';
import {readFileSync,readdirSync} from 'node:fs';
import path from 'node:path';

const mime={
  '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml',
  '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.woff2':'font/woff2'
};

// The installer and the local server share a list of public renderer assets.
// Pairing and transport remain private to the main process.
export function heroAssets(base){
  const files=['kiosk-brush','hero-design','hero-model','pelagia-mesh','pelagia-turtle','pelagia-whale','spatial','game','pads','forest']
    .map(name=>'dist/'+name+'.js');
  function collect(folder){
    for(const entry of readdirSync(path.join(base,folder),{withFileTypes:true})){
      const {name}=entry;
      if(name==='windows'||!/^\w[\w.-]*$/.test(name))continue;
      const file=folder+'/'+name;
      if(entry.isDirectory())collect(file);
      else if(entry.isFile()&&Object.hasOwn(mime,path.extname(name)))files.push(file);
    }
  }
  collect('heroes');
  if(!files.includes('heroes/index.html'))throw Error('Missing Heroes touchscreen files.');
  return files;
}

export function displays(primary,all,preview){
  const projector=all.find(d=>d.id!==primary.id);
  return preview||!projector?[['preview',primary]]:[['projector',projector],['editor',primary]];
}

// Both windows need the same non-opaque origin for BroadcastChannel. Use
// one ephemeral loopback port and serve exact keys from memory. No path
// supplied by a visitor can be interpreted as a file name.
export async function startHost(base){
  const assets=new Map(heroAssets(base).map(file=>['/'+file,readFileSync(path.join(base,file))]));
  const server=createServer((req,res)=>{
    const file=req.url.split('?',1)[0],data=assets.get(file);
    if(req.headers.host!==host||!data||!['GET','HEAD'].includes(req.method)){
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200,{
      'Content-Type':mime[path.extname(file)],
      'Content-Length':data.length,
      'Cross-Origin-Resource-Policy':'same-origin',
      'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    });
    res.end(req.method==='HEAD'?undefined:data);
  });
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',resolve);
  });
  const host='127.0.0.1:'+server.address().port;
  return {
    url:role=>'http://'+host+'/heroes/index.html?role='+role+'&kiosk=1',
    close(){server.close();server.closeAllConnections();}
  };
}
