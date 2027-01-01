'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {stationServer,port} = require('./link.cjs');
const {runStation} = require('./windows.cjs');
const {revision,update} = require('./update.cjs');

function handler(config,run=runStation,pull=update,head=revision) {
  return async action=>{
    if(action==='pull') return pull(config,false);
    if(action==='install') {
      const state=await run(config,'status');
      if(state.pelagiaRunning!==false || state.mode!=='molly')
        throw Error('Switch this station to Molly and confirm Pelagia is closed before installing.');
      return pull(config,true);
    }
    if(!['status','check','molly','pelagia'].includes(action)) throw Error('Unknown station action.');
    const state=await run(config,action);
    return {...state,role:config.role,revision:await head(config).catch(()=>null)};
  };
}

if(require.main===module) {
  const log=path.join(__dirname,'agent.log');
  function record(message) {
    if((fs.statSync(log,{throwIfNoEntry:false})?.size||0)>250000) fs.truncateSync(log);
    fs.appendFileSync(log,new Date().toISOString()+' '+message+'\r\n');
  }
  const config=JSON.parse(fs.readFileSync(path.join(__dirname,'pair.json'),'utf8'));
  const perform=handler(config);
  const server=stationServer(config,async action=>{
    record(action+' requested');
    try {
      const result=await perform(action);
      record(action+' finished');
      return result;
    } catch(e) { record(action+' failed: '+e.message); throw e; }
  });
  function listen(){server.listen(port,config.host);}
  server.on('listening',()=>record('Listening on '+config.host+':'+port));
  server.on('error',e=>{
    record('Listener failed: '+e.code);
    if(e.code==='EADDRNOTAVAIL') setTimeout(listen,15000);
    else process.exitCode=1;
  });
  listen();
}
module.exports={handler};
