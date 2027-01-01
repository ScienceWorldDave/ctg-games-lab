// Node-only. Installed beside the server and bundled with the kiosk main process.
import http from 'node:http';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {isIPv4} from 'node:net';
import {deflateSync} from 'node:zlib';
export const version='pilchard-1';
export function endpoint(host,port,key){
  if(!isIPv4(host)||host==='0.0.0.0'||!Number.isInteger(port)||port<1024||port>65535||
    typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))throw Error('Check the paired VisVis IPv4 address, port and key');
}
export function sign(key,header,body){
  return createHmac('sha256',Buffer.from(key,'hex')).update(header+'\n').update(body).digest('hex');
}
export function matches(given,expected){
  return typeof given==='string'&&/^[0-9a-f]{64}$/.test(given)&&timingSafeEqual(Buffer.from(given,'hex'),Buffer.from(expected,'hex'));
}
export function encode(id,style,pixels,protocol=version){
  const json=Buffer.from(JSON.stringify({id,version:protocol,style})),size=Buffer.alloc(4);
  size.writeUInt32BE(json.length);
  return Buffer.concat([size,json,deflateSync(pixels,{level:3})]);
}
export function client({host,port,key}){
  endpoint(host,port,key);
  let offset=0;
  async function call(route,body=Buffer.alloc(0),timeout=2500){
    const path='/v1/'+route,nonce=randomBytes(16).toString('hex'),start=Date.now();
    const stamp=Math.round(start+offset);
    const auth=sign(key,[path,nonce,stamp].join('|'),body);
    const packet=await new Promise((resolve,reject)=>{
      const req=http.request({host,port,method:'POST',path,signal:AbortSignal.timeout(timeout),
        headers:{'content-length':body.length,'content-type':'application/octet-stream','x-school-nonce':nonce,
          'x-school-at':stamp,'x-school-mac':auth}},res=>{
        const chunks=[];let len=0;
        res.on('error',reject);
        res.on('data',chunk=>{len+=chunk.length;if(len>8192)res.destroy(Error('Invalid reply'));else chunks.push(chunk);});
        res.on('end',()=>{
          const data=Buffer.concat(chunks);
          if(!matches(res.headers['x-school-mac'],sign(key,nonce+'|'+res.statusCode,data)))return reject(Error('Check pairing and IP addresses'));
          try{resolve(JSON.parse(data));}catch(e){reject(e);}
        });
      });
      req.on('error',reject);req.end(body);
    });
    const end=Date.now();
    if(route==='status')offset=packet.now-(start+end)/2;
    if(packet.error)throw Error(packet.error);
    return {...packet,rtt:end-start,offset};
  }
  return {call};
}
