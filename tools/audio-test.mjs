// Exercise the same synthesis, scheduling and gain paths without a speaker.
import assert from 'node:assert/strict';
import {forestAudio} from '../dist/grove-audio.js';
const sources=[],gains=[];
const param=()=>({value:0,setTargetAtTime(v){this.value=v;}});
const node=()=>({connect(){},start(){},stop(){this.stopped=true;},gain:param(),frequency:param(),Q:param(),pan:param(),playbackRate:param()});
const ctx={
 currentTime:0,sampleRate:48000,createStereoPanner:node,createOscillator:node,createBiquadFilter:node,createConvolver:node,
 createBuffer(ch,n){const a=Array.from({length:ch},()=>new Float32Array(n));return {getChannelData:i=>a[i]};},
 createBufferSource(){const src=node();sources.push(src);return src;},
 createGain(){const g=node();gains.push(g);return g;}
};
const engine=forestAudio(ctx,node(),node());
const layers=gains.slice(-8);
engine.select(true);engine.score();
const idle=sources.length;assert.equal(idle,6);assert(sources.every(n=>!n.loop));
const trees=layers.map((_,i)=>({p:[i,4],charge:(i+1)/10}));
engine.follow(trees);engine.score();
const notes=sources.slice(idle);
assert.equal(new Set(notes.map(n=>n.buffer)).size,9);
assert.equal(notes.filter(n=>n.buffer===sources[0].buffer).length,8);
for(const b of new Set(notes.map(n=>n.buffer))){
 const pcm=b.getChannelData(0);
 assert(pcm.every(Number.isFinite)&&pcm.some(n=>Math.abs(n)>.05));
}
ctx.currentTime=1.6;engine.score();
assert.equal(sources.at(-1).buffer.getChannelData(0).length,14400);
for(const factor of [1,.7,.25,0]){
 trees.forEach((t,i)=>t.charge=factor*(i+1)/10);
 ctx.currentTime+=.4;engine.follow(trees);
 layers.forEach((l,i)=>assert.equal(l.gain.value,trees[i].charge));
}
assert(notes.every(n=>n.stopped));
console.log('Drone, eight instruments, strings, bird call, independent charge gains and release passed');
const marked=sources.length;
engine.jump(.25);assert.equal(sources.length,marked+3);
assert(sources.slice(marked).every(n=>n.buffer===sources[3].buffer));
