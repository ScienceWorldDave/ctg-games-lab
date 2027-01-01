'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {initial,manager}=require('./manager.cjs');

module.exports=function panel(port,projection) {
  const root=path.join(process.env.LOCALAPPDATA||os.homedir(),'VisVisControl');
  const file=path.join(root,'settings.json');
  const files=new Map([
    ['/control',['index.html','text/html']],
    ['/control/panel.js',['panel.js','text/javascript']],
    ['/control/panel.css',['panel.css','text/css']]
  ]);
  let control;
  function load(){
    const config=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):initial();
    const source=path.join(__dirname,'checkout.json');
    const checkout=fs.existsSync(source)?JSON.parse(fs.readFileSync(source,'utf8')).checkout:'';
    function save(next){
      fs.mkdirSync(root,{recursive:true,mode:0o700});
      fs.writeFileSync(file+'.new',JSON.stringify(next,null,2),{mode:0o600});
      fs.renameSync(file+'.new',file);
    }
    return manager({config,save,projection,checkout});
  }
  return async(req,res)=>{
    if(!req.url.startsWith('/control')) return false;
    const send=(code,body,type='application/json')=>{
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
        'Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
      res.end(body);
      return true;
    };
    const host='127.0.0.1:'+port;
    if(req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1')return send(403,'{}');
    if(req.method==='GET'&&files.has(req.url)){
      const [name,type]=files.get(req.url);
      return send(200,fs.readFileSync(path.join(__dirname,name)),type);
    }
    if(req.method!=='POST'||req.url!=='/control/api'||req.headers.origin!=='http://'+host||
      req.headers['x-visvis']!=='1'||req.headers['content-type']!=='application/json')return send(403,'{}');
    try {
      let body='';
      req.setEncoding('utf8');
      for await(const chunk of req){
        body+=chunk;
        if(body.length>24576)return send(413,'{}');
      }
      control??=load();
      return send(200,JSON.stringify(control(JSON.parse(body))));
    }catch(e){
      const error=e instanceof SyntaxError?'Check the local VisVis settings file.':e.message;
      return send(400,JSON.stringify({error}));
    }
  };
};
