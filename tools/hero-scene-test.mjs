import assert from 'node:assert/strict';
import {camera,chart,raster,views,duration,front,rotateView,blendView} from '../heroes/scene.js';
import {heroes,createHero} from '../heroes/model.js';

const flip=rotateView(front,0,-Math.PI);
const almostHome=rotateView(front,0,1.98*Math.PI);
assert(Math.abs(blendView(almostHome,front,.5)[3])>.999,'Return by the short arc');
const origin=new Float32Array([0,0,0,0,1,0]),normal=origin.slice(),turned=origin.slice();
camera('turtle',origin,normal,600,420,0);
camera('turtle',origin,turned,600,420,0,0,{},flip);
assert(normal[5]>normal[2]&&turned[5]<turned[2],'Flip must expose the belly');
assert(normal[4]<normal[1]&&turned[4]>turned[1]);

for(const {id,controls} of heroes){
  const {base,indices,pose,face,uv:atlas}=createHero(id,true),saved=atlas.slice();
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
    // Compound drags must keep every fin visible and leave paint coordinates fixed.
    let view=flip;
    const resting=points.slice(),rotated=points.slice();
    camera(id,pose(style),rotated,480,320,null,0,style,view);
    assert.deepEqual(rotated,resting);
    for(let n=0;n<40;n++){
      view=rotateView(view,.46*Math.sin(n*.3),.26);
      assert(Math.abs(Math.hypot(...view)-1)<1e-10);
      camera(id,pose(style,n*.3),rotated,600,420,n*.3,0,style,view);
      for(let i=0;i<rotated.length;i+=3){
        assert(rotated[i]>0&&rotated[i]<600&&rotated[i+1]>0&&rotated[i+1]<420);
      }
    }
    assert.deepEqual(atlas,saved);
    for(const elapsed of [1550,3300,duration]){
      const xyz=pose(style,elapsed/1000);
      camera(id,xyz,points,1920,1080,2,elapsed,style);
      camera(id,xyz,rotated,1920,1080,2,elapsed,style,flip);
      assert.deepEqual(rotated,points,'Release must recover the forward heading');
    }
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
  console.log(id+' free rotation, paint coordinates, framing and right-edge exit passed');
}
