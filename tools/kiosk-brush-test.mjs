import assert from 'node:assert/strict';
import {brushDiameter,coverage,paintSegment,defaultHardness} from '../dist/kiosk-brush.js';
import {heroes,createHero} from '../heroes/model.js';
import {dimensions,camera,chart,views,paintSurface} from '../heroes/scene.js';

const near=(a,b)=>assert(Math.abs(a-b)<.0001,[a,b].join(' vs '));
assert.equal(brushDiameter(1000),150);
// Launchers read the installation's file each time. The browser build
// supplies its own value so visitors cannot set the size in the URL.
try{
  globalThis.location={search:'?role=editor&brushSizePercent=23.5'};
  const installed=await import('../dist/kiosk-brush.js?installed');
  assert.equal(installed.brushDiameter(1000),235);
  globalThis.document={querySelector:()=>({content:'17'})};
  const hosted=await import('../dist/kiosk-brush.js?hosted');
  assert.equal(hosted.brushDiameter(1000),170);
}finally{
  delete globalThis.location;
  delete globalThis.document;
}
assert.equal(defaultHardness,65);
for(const h of [0,20,65,99,100]){
  assert.equal(coverage(0,100,h),1);
  assert.equal(coverage(100,100,h),0);
  assert(coverage(99.5,100,h)>0);
  let previous=1;
  for(let i=1;i<=100;i++){
    const amount=coverage(i,100,h);
    assert(amount<=previous&&amount>=0);
    previous=amount;
  }
}
near(coverage(58,100,0),.5);
assert.equal(coverage(99.9,100,100),1);

function trace(n,hardness,erase=false){
  return {hardness,rgb:[91,232,178],strength:new Uint8Array(n),before:new Uint8ClampedArray(4*n),erase};
}
const row={activeTexels:[0,1,2,3,4],projX:[0,0,0,0,0],projY:[0,16,58,99,100],diameter:200};
const stroke=trace(5,0),rgba=stroke.before.slice();
assert(paintSegment(row,stroke,rgba,[-75,0],[75,0]));
const once=rgba.slice();
assert.deepEqual([...rgba.filter((_,i)=>i%4===3)],[255,255,128,0,0]);
for(let i=0;i<10;i++)assert(!paintSegment(row,stroke,rgba,[0,0],[0,0]));
assert.deepEqual(rgba,once);
const erase=trace(5,0,true);
erase.before.fill(255);
const erased=erase.before.slice();
paintSegment(row,erase,erased,[0,0],[0,0]);
for(let i=3;i<rgba.length;i+=4)assert.equal(erased[i]+rgba[i],255);

for(const {id,controls} of heroes){
  const mesh=createHero(id,true),uv=chart(id,mesh.base),points=mesh.base.slice();
  const width=512,height=Math.round(width/views[id].aspect),size=width*height;
  for(const value of ['min','max']){
    const style=Object.fromEntries(controls.map(c=>[c.key,c[value]]));
    camera(id,mesh.pose(style),points,900,480,null);
    const surface=paintSurface({mesh,uv,width,height},points,1);
    surface.diameter=brushDiameter(dimensions(points,900,480));
    const {activeTexels,projX,projY,diameter}=surface;
    assert(activeTexels.length>1000);
    const centre=activeTexels[Math.floor(activeTexels.length/2)];
    const at=[projX[centre],projY[centre]];
    let previous=0;
    for(const hardness of [0,65,100]){
      const brush=trace(size,hardness),pixels=brush.before.slice();
      paintSegment(surface,brush,pixels,at,at);
      let solid=0;
      for(const j of activeTexels){
        const dist=Math.hypot(projX[j]-at[0],projY[j]-at[1]);
        const opacity=pixels[4*j+3];
        if(dist>=diameter/2)assert.equal(opacity,0);
        if(dist<diameter*.43)assert(opacity>0);
        if(opacity===255)solid++;
      }
      assert(solid>previous,id+' should gain opacity as the brush hardens');
      previous=solid;
    }
  }
  console.log(id+' fixed footprint and feathering verified at both shape limits');
}
