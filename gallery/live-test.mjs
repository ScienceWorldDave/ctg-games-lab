import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,createGame} from '../dist/game.js';
import {tracker} from '../dist/tracking.js';
import {previewClock} from '../dist/live.js';

// Operator-only pacing follows a deadline even at fractional display rates.
for(const hz of [30,59.94,60,90,120,144]){
  const clock=previewClock();
  let draws=0;
  for(let i=0;i<Math.round(10*hz);i++){
    if(i%3===0)clock.push({tide:{},paused:true});
    if(clock.previewDue(i*1000/hz,true))draws++;
  }
  assert(Math.abs(draws-300)<=1,hz+' Hz preview pacing');
  assert(clock.previewDue(12000,true));
  assert(!clock.previewDue(12001,true));
  assert(clock.previewDue(12002,false));
  assert(clock.previewDue(12003,false));
  assert(clock.previewDue(12004,true));
}
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const settings={smooth:350,aimMinCm:6,beam:1.25,spores:1,memory:10,entryWaves:true,forestJumps:false,linger:5,era:1};
const a={id:'789123456789',u:.4,v:.5,w:.21},b={id:'9',u:.6,v:.35,w:.16};
for(const rate of [15,30,60,120]){
  const game=createGame(room,settings,'bugs'),t=tracker(room,game,settings);
  let i=0;
  function send(w,controls){
    const timeMs=i++*1000/rate;
    const rows=[{...a,w,jump:true},b];
    t.update({timeMs,players:i%2?rows:rows.reverse(),controls},i*2);
    game.tick(1/rate,t.players(i*2));
    return t.players(i*2)[0];
  }
  let p=send(.21);
  assert.equal(p.height,1.68);assert.equal(p.trackingId,a.id);
  assert(Math.abs(p.point[0]-9.938725*.4)<1e-5&&Math.abs(p.point[1]-room.floor[3][1]*.5)<1e-5);
  for(let j=0;j<rate;j++)send(.21+.002*Math.sin(j));
  send(.45);send(.21);send(.21);
  assert.equal(game.shots.length,0);
  for(let j=1;j<=Math.ceil(rate*.16);j++)send(.21+j*.28/rate);
  assert.equal(game.shots.length,1);
  for(let j=0;j<rate*.15;j++)send(.21);
  assert.equal(game.shots.length,1);
  assert.equal(t.players(i*2)[1].height,1.28);
  for(let j=0;j<rate;j++)send(.21);
  for(let j=1;j<=Math.ceil(rate*.16);j++)send(.21-j*.28/rate);
  assert.equal(p.jumpUntil>i*2,true);
  assert.equal(game.bursts.at(-1).at>1.5,true);
  assert.equal(t.players(i*2+501).length,0);
}
const game=createGame(room,settings,'forest'),t=tracker(room,game,settings);
const feed=(timeMs,w,controls={})=>t.update({players:[{id:a.id,x:4.3,z:3,w}],timeMs,controls},timeMs);
feed(0,.2);feed(45,.24);feed(90,.25);
assert.equal(game.forest.waves.length,1);
const p=t.players(90)[0];
assert.deepEqual(p.point,[4.3,3]);assert.equal(p.jumpUntil,510);
feed(700,.75,{wScale:1});assert.equal(p.height,1.5);
feed(750,.84,{wScale:1,jumpSpeed:3});feed(800,.9,{wScale:1,jumpSpeed:3});
assert.equal(p.jumpUntil,510);
feed(1200,.2);feed(1250,.23);feed(1300,.25,{forestJumps:true});
assert.equal(game.forest.waves.length,2);
feed(1500,0);assert.equal(p.height,null);
feed(1530,.18);assert.equal(p.height,1.44);
t.update({players:[]},1550);assert.equal(t.players(1550).length,0);
console.log('Live UVW, calibrated positions, height scale, spikes, rising/falling jumps, cooldown, controls and dropouts passed.');
const mask=tracker(room,createGame(room,settings,'bugs'),settings);
mask.update({players:[{id:1,x:1.2,z:8.63},{id:2,u:.95,v:.95},{id:3,u:.4,v:.5}]},0);
assert.deepEqual(mask.players(0).map(p=>p.trackingId),['3']);
assert(Math.abs(mask.players(0)[0].point[1]-3.92038549)<1e-6);
console.log('Exit excluded in both metric and UV tracking, floor bounds applied.');

const dual={id:3,u:.4,v:.5,x:3.97549,z:5.1436665};
mask.update({players:[dual]},1);
assert.equal(mask.players(1)[0].point[1],room.floor[3][1]/2);
mask.setMapping({x0:9,x1:1,z0:1,z1:6});
mask.update({players:[dual]},2);
assert.deepEqual(mask.players(2)[0].point,[5.8,3.5]);
mask.update({players:[{id:3,x:4,z:3}]},3);
assert.deepEqual(mask.players(3)[0].point,[4,3]);

// An overextended calibration can put every track beyond the floor. Keep
// rejected positions in the readout while debug is running, never in play.
const outside=tracker(room,createGame(room,settings,'forest'),{...settings,markers:1});
outside.update({players:[{id:42,x:4,z:-.2}]},10);
assert.equal(outside.players(10).length,0);
assert.deepEqual(outside.outside,[[4,-.2]]);
outside.players(511);
assert.deepEqual(outside.outside,[]);
