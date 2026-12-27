import assert from 'node:assert/strict';
import {seaTurtle,previewTurtle} from '../dist/pelagia-turtle.js';

// Sweep the joints independently of the route. Check the silhouette in
// local space so the bank and heading cannot hide shoulder intersections.
for(const reduced of [true,false]){
  const mesh=seaTurtle(reduced),{vertices:v,indices}=mesh;
  assert(v.every(Number.isFinite));
  assert(indices.every(i=>i<v.length/10));
  const pose={p:[0,0,0],yaw:0,pitch:0,bank:0};
  let low=Infinity,high=-Infinity,radius=0;
  for(let frame=0;frame<72;frame++){
    const {points}=previewTurtle(mesh,{...pose,phase:frame*Math.PI/36});
    assert(points.every(Number.isFinite));
    for(let i=0,k=0;i<points.length;i+=4,k+=10){
      const x=points[i],y=points[i+1],z=points[i+2],kind=v[k+9];
      radius=Math.max(radius,Math.hypot(x,y,z));
      if(kind===28){
        assert.equal(x,v[k]);assert.equal(y,v[k+1]);assert.equal(z,v[k+2]);
      }
      if(kind!==30)continue;
      const t=(z-.02)/.51;
      if(y>.012+.016*t)assert((x/.393/(1-.19*t))**2+t*t>1,'Flipper cuts through the shell');
      if(v[k]>.84){low=Math.min(low,y);high=Math.max(high,y);}
    }
  }
  assert(radius<1.1,'Stroke escapes the renderer bounds');
  assert(high-low>.72,'The raised blade needs a full power stroke');
  console.log('Sea turtle stroke',{reduced,radius,low,high});
}
