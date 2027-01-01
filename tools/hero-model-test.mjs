import assert from 'node:assert/strict';
import {heroes,createHero} from '../heroes/model.js';
import {seaTurtle,previewTurtle} from '../dist/pelagia-turtle.js';

const delta=(a,b,side=false)=>{
  let biggest=0;
  for(let i=0;i<a.length;i+=3)biggest=Math.max(biggest,
    Math.abs(a[i+(side?1:0)]-b[i+(side?1:0)]),Math.abs(a[i+2]-b[i+2]));
  return biggest;
};
assert.throws(()=>createHero('unknown'),RangeError);
assert.deepEqual(heroes.map(h=>h.id),['ray','turtle','shark']);
for(const reduced of [true,false]){
  const raw=seaTurtle(reduced),v=raw.vertices;
  for(const {id,controls} of heroes){
    const {base,indices,pose}=createHero(id,reduced),saved=base.slice();
    assert(indices.length%3===0&&indices.every(i=>i>=0&&i<base.length/3));
    assert(base.every(Number.isFinite));
    assert.equal(new Set(controls.map(c=>c.key)).size,3);
    for(const c of controls){
      assert(c.min<1&&c.max>1);
      const at=x=>pose({[c.key]:x});
      const small=at(c.min).slice(),large=at(c.max).slice();
      assert(delta(small,large,id==='shark')>.07,c.label+' must affect the paint silhouette');
      assert.deepEqual(at(-3),small);
      assert.deepEqual(at(9),large);
      assert.deepEqual(at(NaN),base);
    }
    const still=pose();
    assert.notEqual(still,base);
    assert.deepEqual(still,base);
    // The rendered morph is a function of the clock, independent of how
    // many frames either screen has drawn since the previous edit.
    const prior=pose({},-1.3).slice();
    assert.notDeepEqual(pose({},1.37),prior);
    assert.equal(pose({},-1.3),still);
    assert.deepEqual(still,prior);
    for(let mask=0;mask<8;mask++){
      const settings=Object.fromEntries(controls.map((c,i)=>[c.key,mask&(1<<i)?c.max:c.min]));
      const edited=pose(settings).slice();
      let low=Infinity,high=-Infinity;
      for(let n=0;n<=30;n++){
        const p=pose(settings,n*.2);
        assert(p.every(Number.isFinite));
        if(id!=='turtle')continue;
        if(!n)assert.deepEqual(p,edited);
        for(let i=0,j=0;i<v.length;i+=10,j+=3)if(v[i+9]===30){
          const x=p[j]/settings.width,y=p[j+1],z=(p[j+2]/settings.length-.02)/.51;
          assert(x*v[i]>0,'Flippers must not cross each other');
          if(y>.012+.016*z)assert((x/.393/(1-.19*z))**2+z*z>1,'Blade emerged through shell');
          if(v[i]>.85){low=Math.min(low,y);high=Math.max(high,y);}
        }
      }
      if(id==='turtle')assert(high-low>settings.flippers*.96,'Angular stroke must survive the change in arm length');
      assert.deepEqual(pose(settings),edited);
    }
    if(id==='turtle'){
      // Check the projector against the gallery, including the eyes,
      // eyelids and jaw on the moving head.
      const t=1.23,phase=Math.PI*1.4+2*Math.PI*t/4.2+.2*Math.sin(.34*t);
      const {points}=previewTurtle(raw,{p:[0,0,0],yaw:0,pitch:0,bank:0,phase});
      const p=pose({},t);
      for(let i=0,j=0;i<p.length;i+=3,j+=4)for(let k=0;k<3;k++)
        assert(Math.abs(p[i+k]-points[j+k])<1e-6);
    }
    assert.deepEqual(base,saved,'Swim and shape changes must preserve paint registration');
    console.log(id,reduced?'reduced':'full','shape extremes, paint pose and animated geometry passed');
  }
}
