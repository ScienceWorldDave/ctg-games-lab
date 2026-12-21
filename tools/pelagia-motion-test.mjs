// Compare the actual rendered centres and body axes, including any last
// contact correction made after steering. Sample both kinds of encounter.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {schools,nearCount} from '../dist/pelagia-school.js';

const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const game=pelagia(room),render=schools(room);
const hz=40,perSchool=30;
const sample=()=>({frames:0,slides:0,reversals:0,fastPitch:0});
const crossing=sample(),seam=sample(),deep=sample();
let previous,vertical;
for(let frame=0;frame<hz*15;frame++){
  game.tick(1/hz,[]);
  const {data,count,overhead}=render(game),start=count-nearCount;
  vertical??=new Float64Array(count);
  const close=new Uint8Array(count);
  for(let i=start;i<count;i++){
    const k=8*i;
    for(let j=start;j<i-(i-start)%perSchool;j++){
      const q=8*j;
      if((data[k]-data[q])**2+(data[k+1]-data[q+1])**2+(data[k+2]-data[q+2])**2<.75**2)
        close[i]=close[j]=1;
    }
  }
  if(previous)for(let i=0;i<count;i++){
    const k=8*i,y=(data[k+1]-previous[k+1])*hz,last=vertical[i];
    vertical[i]=y;
    if(frame<=hz)continue;
    const group=i<start?deep:close[i]?crossing:overhead[i]>.05&&overhead[i]<.9?seam:null;
    if(!group)continue;
    const x=(data[k]-previous[k])*hz,z=(data[k+2]-previous[k+2])*hz;
    const yaw=data[k+4],pitch=data[k+5],speed=Math.hypot(x,y,z);
    const forward=Math.cos(pitch)*(x*Math.sin(yaw)-z*Math.cos(yaw))+y*Math.sin(pitch);
    group.frames++;
    if(speed>.24&&forward<.87*speed)group.slides++;
    if(y*last<0&&Math.abs(last-y)>.06)group.reversals++;
    if(Math.abs(pitch-previous[k+5])*hz>1.3)group.fastPitch++;
  }
  previous=data.slice();
}
console.table({crossing,seam,deep});
for(const group of [crossing,seam,deep]){
  assert(group.frames>1000,'Expected a representative sample of each encounter');
  // Allow isolated emergency contact corrections and millimetre rounding
  // in the deep pose stream, but no sustained sideways motion or bobbing.
  assert(group.slides/group.frames<.005,'Travel should follow the body axis');
  assert(group.reversals/group.frames<.005,'Repeated abrupt vertical reversal');
  assert(group.fastPitch/group.frames<.025,'Excessive pitch changes');
}
