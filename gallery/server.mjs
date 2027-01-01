import {configuredReceiver} from './school-receiver.mjs';
import {existsSync} from 'node:fs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {operatorRelay} from './operator-relay.mjs';
import {network} from './network.mjs';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.obj':'text/plain','.frag':'text/plain'};
const port=Number(process.argv[2]||8080);
const io=network(new URL('./ctg-network.json',import.meta.url));
const hub=configuredReceiver();
const projection={};
const relay=operatorRelay(io,hub,projection);
// Legacy runtime-only installs continue to work without the Git-only panel.
const panelUrl=new URL('./gallery-control/panel.cjs',import.meta.url);
const panel=existsSync(panelUrl)?(await import(panelUrl)).default(port,projection):null;
const server=http.createServer(async(req,res)=>{
  try{
    if(req.url==='/__ctg/stop'){
      // Only the local command-line launcher can issue the shutdown request.
      if(req.method!=='POST'||req.headers.host!=='127.0.0.1:'+port||
        req.headers.origin||req.headers['sec-fetch-site']||
        req.headers['x-ctg-command']!=='stop'){
        res.writeHead(403).end();
        return;
      }
      res.writeHead(200,{'Content-Type':'text/plain','Connection':'close'});
      res.end('CTG gallery server stopped.\n',()=>{
        server.close();
        server.closeAllConnections();
      });
      return;
    }
    if(panel&&await panel(req,res))return;
    if(hub?.local(req,res)||await relay(req,res))return;
    const requested=req.url.split('?')[0].replace(/^\//,'')||'index.html';
    const file=requested==='operator.html'?'index.html':requested;
    const type=types[extname(file)];
    if(!type||! /^(maps\/)?[a-zA-Z0-9_-]+\.[a-z]+$/.test(file))throw Error('Not found');
    let body=await readFile(new URL('dist/'+file,import.meta.url));
    if(file==='index.html')body=body.toString().replace('</head>','<meta name="ctg-live"></head>');
    if(panel&&requested==='operator.html')body=body.replace('</header>',
      '<a class="open-editor" href="/control" target="_blank" rel="noopener">Gallery control</a></header>')
      .replace('</head>','<style>.masthead{flex-wrap:wrap}</style></head>');
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});
    res.end(body);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.on('close',()=>{io.close();hub?.close();});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
  server.close();
  server.closeAllConnections();
});
server.listen(port,'127.0.0.1',()=>{
  const base='http://127.0.0.1:'+port+'/';
  if(panel)console.log('Gallery control   '+base+'control');
  console.log('Simulator   '+base+'#game=forest\nOperator    '+base+'operator.html\nAlignment   '+base+'gallery.html?test=1\nPreview     '+base+'gallery.html?demo=1&scale=0.25\nLive        '+base+'gallery.html\nCtrl+C to stop');
});
