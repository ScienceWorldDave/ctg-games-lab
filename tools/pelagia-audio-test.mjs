// Check projection animation events and hand real UDP packets to the native mixer test.
// Run from the checkout with node tools/pelagia-audio-test.mjs [packets.bin].
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createSocket} from 'node:dgram';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {parseGallery,rayHit,createPlayer} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {channels,network,decode} from '../gallery/network.mjs';
import {firstBroadside,whalePeriod} from '../dist/pelagia-whale.js';

const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const events=[];
const game=pelagia(room,key=>events.push({key,t:game.time}));
const times=key=>events.filter(e=>e.key===key).map(e=>e.t);
const fps=30;
function advance(sec,people=[]){
 for(let i=0;i<Math.round(sec*fps);i++)game.tick(1/fps,people);
}
function ledge(c,i){
 const [x,,z]=c.p;
 const [cx,cz]=room.center,edge=rayHit(room.center,[x-cx,z-cz],room).point;
 return createPlayer(edge.map((v,k)=>v*.97+room.center[k]*.03),100+i);
}
advance(3,[createPlayer([4.2,3.7],1),createPlayer([5.5,4.1],2)]);
const arrival=game.tide.pass.arrival;
advance(17);
for(const [key,lead] of [['glide',5.775087],['dive',2.2],['pass',0]]){
 assert.equal(times(key).length,1,key);
 assert(Math.abs(times(key)[0]+lead-arrival)<1/fps,key);
}
assert.equal(game.tide.crabs.length,4);
assert(times('crabOn').length>=2,'Recover presence for receivers that connect late');
assert.equal(times('crabWave').length,0);
const guests=game.tide.crabs.map(ledge);
advance(1.9,[guests[0]]);
assert.equal(times('crabWave').length,0);
advance(4,[guests[0]]);
assert.equal(times('crabWave').length,1,'Claw motion must not retrigger the trill');
for(const person of guests)assert(game.jump(person));
advance(1);
assert.equal(game.tide.crabs.length,0);
assert.equal(times('crabOff').length,1,'Only the last retreat silences the bed');
advance(whalePeriod);
assert.equal(times('whaleNear').length,2);
for(const [i,t] of times('whaleNear').entries())
 assert(Math.abs(t+4.16-(firstBroadside+i*whalePeriod))<1/fps);
for(const e of events)assert(Object.hasOwn(channels.pelagia,e.key),e.key);
console.log('Projection timing, presence, wave, last hide and two whale passes verified');

const dir=mkdtempSync(join(tmpdir(),'pelagia-mix-'));
const rx=createSocket('udp4'),packets=[];
let sender;
try{
 rx.on('message',p=>packets.push(p));
 rx.bind(0,'127.0.0.1');
 await once(rx,'listening');
 const url=pathToFileURL(join(dir,'osc.json'));
 writeFileSync(url,JSON.stringify({enabled:true,outPort:rx.address().port,host:'127.0.0.1',source:'mouse'}));
 sender=network(url);
 const keys=Object.keys(channels.pelagia);
 sender.test();
 for(const k of keys)assert(sender.event('pelagia',k));
 const expected=2*(keys.length+1);
 for(let i=0;packets.length<expected&&i<100;i++)await sleep(20);
 assert.equal(packets.length,expected);
 const messages=packets.flatMap(p=>decode(p));
 for(const path of ['test',...keys.map(k=>'pelagia/'+channels.pelagia[k])])
  assert.deepEqual(messages.filter(m=>m.address==='/ctg/'+path).map(m=>m.args[0]),[1,0],path);
 if(process.argv[2])writeFileSync(process.argv[2],Buffer.concat(packets.flatMap(p=>[Buffer.from([p.length]),p])));
 console.log('OSC loopback verified',packets.length,'datagrams');
}finally{
 sender?.close();rx.close();rmSync(dir,{recursive:true,force:true});
}
