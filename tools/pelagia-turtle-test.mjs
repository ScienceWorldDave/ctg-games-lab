import assert from 'node:assert/strict';
import {seaTurtle,previewTurtle,turtleRig} from '../dist/pelagia-turtle.js';

// Sweep the joints independently of the route. Check the silhouette in
// local space so the bank and heading cannot hide shoulder intersections.
for(const reduced of [true,false]){
  const mesh=seaTurtle(reduced),{vertices:v,indices}=mesh;
  assert(v.every(Number.isFinite));
  assert(indices.every(i=>i<v.length/10));
  // Both almond apertures tilt up towards the temples. Check the
  // exposed lens, excluding the broader folds of the pale eyelids.
  const eyes=[[],[]],mouth=[];
  for(let i=0;i<v.length;i+=10){
    const x=v[i],y=v[i+1],z=v[i+2],kind=v[i+9];
    if(kind===34)eyes[Number(x>0)].push({y,z});
    // On the full mesh the third paint coordinate is the signed
    // distance to the jaw line, expressed in millimetres.
    if(!reduced&&kind===32&&z<-.72&&Math.abs(v[i+8])<2)mouth.push({y,z});
  }
  assert(eyes[0].length>0&&eyes[0].length===eyes[1].length);
  for(const eye of eyes){
    eye.sort((a,b)=>a.z-b.z);
    const front=eye[0],rear=eye.at(-1);
    assert(rear.z-front.z>.036&&rear.z-front.z<.044);
    assert(rear.y-front.y>.017&&rear.y-front.y<.026);
    const h=eye.map(p=>p.y);
    assert(Math.max(...h)-Math.min(...h)<.032,'Keep the eye narrow');
  }
  if(!reduced){
    assert(mouth.some(p=>p.z<-.831)&&mouth.some(p=>p.z>-.73),'Continuous beak to cheek span');
    assert(mouth.every(p=>p.y<-.038),'Keep the beak seam near the chin');
    assert(mouth.filter(p=>p.z>-.778&&p.z<-.74).every(p=>p.y<-.059));
  }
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

// Check both shoulders across the lap's range of banks. The GPU linearly
// interpolates between these frames, so an upper bound at their ends also
// encloses every intervening cross section and its triangles.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=v=>Math.hypot(...v),dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
const {vertices:v}=seaTurtle();
let maxSpeed=0,swept=0;
const section=Array(13).fill(0);
for(let k=0;k<v.length;k+=10)if(v[k+9]===30){
  const u=(Math.abs(v[k])-.152)*12/.738;
  for(let j=0;j<=12;j++)if(Math.abs(j-u)<1.0001)section[j]=Math.max(section[j],Math.hypot(v[k+1],v[k+2]));
}
for(const bank of [-.25,0,.25,.5,.75,1]){
  let before=turtleRig(-2*Math.PI/720,bank);
  for(let i=0;i<=720;i++){
    const rig=turtleRig(2*Math.PI*i/720,bank);
    assert.equal(rig.length,78*4);
    for(let k=0;k<rig.length;k+=12){
      const j=k/12%13;
      const pos=rig.subarray(k,k+3),up=rig.subarray(k+4,k+7),aft=rig.subarray(k+8,k+11);
      assert(Math.abs(dot(up,aft))<1e-6&&Math.abs(len(up)-1)<1e-6&&Math.abs(len(aft)-1)<1e-6);
      if(j)assert(Math.abs(dist(pos,rig.subarray(k-12,k-9))-.738/12)<1e-6,'Do not stretch the blade');
      assert(pos[0]>section[j],'Opposing paddles intersect');
      const h=section[j],lateral=Math.hypot(dot(pos,up),dot(pos,aft));
      swept=Math.max(swept,Math.sqrt(dot(pos,pos)+h*h+2*h*lateral));
      maxSpeed=Math.max(maxSpeed,dist(pos,before.subarray(k,k+3))*720/4.2);
    }
    before=rig;
  }
}
assert(swept<1.1&&maxSpeed<3.5);
const tip=t=>turtleRig(t*2*Math.PI,0).slice(-12,-9);
assert(tip(0)[1]>.31&&tip(.2)[1]<-.55,'Load and drive down');
assert(tip(.35)[0]<.33&&tip(.35)[2]>-.05,'Sweep inwards under the shell');
assert(tip(.58)[0]>.62&&tip(.86)[1]>.31,'Recover span before the high return');
assert(dist(tip(0),tip(1))<1e-6);
console.log('Paddle section frames, constant span, stroke stages and envelope',{swept,maxSpeed});
