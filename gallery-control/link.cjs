'use strict';
// One request per mutually authenticated TLS-PSK connection. No shell or arguments.
const tls = require('node:tls');
const {isIPv4} = require('node:net');
const port = 8790;
const identity = 'VisVis-1';
const suite = {minVersion:'TLSv1.2', maxVersion:'TLSv1.2', ciphers:'PSK-AES128-GCM-SHA256'};
const actions = ['status','check','molly','pelagia','pull','install'];
function secret(key) {
  if (!/^[a-f0-9]{32}$/.test(key)) throw Error('Enter the 32-character station pairing key.');
  return Buffer.from(key,'hex');
}
function read(socket, limit, receive) {
  let data='';
  socket.setEncoding('utf8');
  function append(chunk) {
    data+=chunk;
    if(data.length>limit) return socket.destroy();
    if(!data.includes('\n')) return;
    socket.off('data',append);
    socket.pause();
    receive(data.trim());
  }
  socket.on('data',append);
}
function stationServer(config, perform) {
  const psk=secret(config.key);
  let busy=false;
  const server=tls.createServer({...suite,handshakeTimeout:4000,
    pskCallback:(socket,id)=>id===identity && socket.remoteAddress===config.controller ? psk : null
  },socket=>{
    socket.on('error',()=>{});
    if(socket.remoteAddress!==config.controller) return socket.destroy();
    socket.setTimeout(4000,()=>socket.destroy());
    read(socket,32,async action=>{
      socket.setTimeout(0);
      const reply=value=>socket.end(JSON.stringify(value)+'\n');
      if(!actions.includes(action)) return reply({error:'Unknown command'});
      if(busy) return reply({error:'Station is busy. Check again when it finishes.'});
      busy=true;
      try { reply({result:await perform(action)}); }
      catch(e){ reply({error:String(e.message).slice(0,600)}); }
      finally{busy=false;}
    });
  });
  server.maxConnections=8;
  return server;
}
function request({host,key}, action, serverPort=port) {
  return new Promise((resolve,reject)=>{
    if(!isIPv4(host)||!actions.includes(action)) throw Error('Invalid station or command.');
    const psk=secret(key);
    // This cipher authenticates the server by PSK and sends no X.509 certificate.
    const socket=tls.connect({...suite,host,port:serverPort,rejectUnauthorized:false,
      pskCallback:()=>({identity,psk})
    });
    let sent=false;
    function fail(reason){
      socket.destroy();
      reject(Error(reason+(sent?' Check status before retrying.':'')));
    }
    socket.once('error',e=>fail(e.code?.startsWith('ERR_SSL')?'Check pairing key and VisVis IP.':e.code||'Connection failed.'));
    socket.once('close',()=>reject(Error('Station disconnected. Check status and pairing.')));
    socket.setTimeout(4500,()=>fail('Station timed out.'));
    socket.once('secureConnect',()=>{
      const timeout=['pull','install'].includes(action)?250000:['status','check'].includes(action)?30000:100000;
      socket.setTimeout(timeout);
      sent=true;
      socket.write(action+'\n');
      read(socket,8192,line=>{
        try {
          const {error,result}=JSON.parse(line);
          if(error) reject(Error(error));
          else if(result && typeof result.message==='string') resolve(result);
          else fail('Missing station status.');
        } catch {fail('Invalid station reply.');}
        socket.destroy();
      });
    });
  });
}
module.exports={stationServer,request,port};
