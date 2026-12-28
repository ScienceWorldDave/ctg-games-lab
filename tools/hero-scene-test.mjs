import assert from 'node:assert/strict';
import {camera,chart,raster,views,duration} from '../heroes/scene.js';
import {heroes,createHero} from '../heroes/model.js';

for(const {id,controls} of heroes){
  const {base,indices,pose,face}=createHero(id,true);
  const points=base.slice(),uv=chart(id,base),touch={};
  const tw=1024,th=Math.round(tw/views[id].aspect);
  assert(indices instanceof Uint32Array);
  for(let mask=0;mask<8;mask++){
    const style=Object.fromEntries(controls.map((c,i)=>[c.key,mask&(1<<i)?c.max:c.min]));
    const span=camera(id,pose(style),points,480,320,null);
    assert(span>0);
    const pixels=raster(touch,480,320,points,uv,indices,tw,th,face);
    assert.equal(pixels[0],-1);
    assert(pixels.every(i=>i>=-1&&i<tw*th));
    assert(pixels.filter(i=>i>=0).length>4000);
    if(id==='turtle')assert(touch.detail.some(i=>i>=0));
    // Release can begin at any point in a swim cycle. Exercise both a long
    // idle preview and a range of departure times, including the last frame.
    for(let frame=0;frame<90;frame++){
      const time=.731*frame,xyz=pose(style,time);
      for(const elapsed of [0,1500,2500,3300,4000,duration]){
        camera(id,xyz,points,1920,1080,time,elapsed,style);
        let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
        for(let i=0;i<points.length;i+=3){
          left=Math.min(left,points[i]);right=Math.max(right,points[i]);
          if(points[i]<1920){
            top=Math.min(top,points[i+1]);bottom=Math.max(bottom,points[i+1]);
          }
        }
        assert(left>0&&top>0&&bottom<1080,id+' cropped at '+time+' seconds');
        if(!elapsed)assert(right<1920);
        if(elapsed===duration)assert(left>1920,id+' still visible at reset');
      }
    }
    assert.deepEqual(chart(id,base),uv);
  }
  console.log(id+' paint coordinates, framing and right-edge exit passed');
}
