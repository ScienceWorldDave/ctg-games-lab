import {circuit} from './pelagia-navigation.js';

// Phase offsets in degrees, chosen against both edited manta paths over
// one complete circuit. Lock the three lanes to that clock so the gaps
// at the reef crossings don't drift shut after several minutes.
const phases=[89,30,45,154,170,194,301,278,296];
// Space the lower passes around the room as well as around the clock.
// Without this order most descents coincide with the same wall.
const diveOrder=[0,5,1,3,2,7,6,8,4];
export function reefLane(j){
  const lane=j%3;
  // The outer lanes need a larger rise to clear the same physical height
  // on a wall when viewed from the common eye at 1.54 m.
  return {j,lane,r:lane===1?10.55:lane===2?9.4:6.3,height:[2.84,4.48,3.64][lane],
    divePhase:diveOrder[j]*2*Math.PI/diveOrder.length,
    rate:(lane?1:-1)*2*Math.PI/circuit,phase:phases[j]*Math.PI/180};
}

// Only the five shallow leaders change course. Predict both crossings
// once per school update, including visitor invitations. Commit to the
// same side until clear. No forces or position corrections on members.
export function guideShoals(leaders,navigation,[cx,cz],scale){
  let next=-1;
  for(const p of leaders)Object.assign(p,{dx:0,dz:0,goalX:0,goalZ:0});
  return (t,dt)=>{
    if(t>=next){
      next=t+.16;
      for(const p of leaders)p.risk=0;
      for(let j=0;j<2;j++)for(let k=0;k<8;k++){
        const lead=.5*k;
        const [x,y,z]=navigation.point(t+lead,j);
        if(y>2.05)continue;
        for(const p of leaders){
          const u=(p.x-cx+p.vx*lead)*scale,v=(p.z-cz+p.vz*lead)*scale;
          const height=-.69+1.84*Math.min(1,Math.max(0,(Math.sqrt(u*u+v*v)/scale-3.95)/3.15));
          const a=u+cx-x,b=v+cz-z,d=Math.sqrt(a*a+b*b+2.25*(height-y)**2);
          const risk=(1-d/(j?3.6:4.65))*(1-.09*lead);
          if(risk<=p.risk)continue;
          p.risk=risk;
          // A persistent offset removes the ambiguity of a head-on pass.
          const X=a+2*p.dx,Z=b+2*p.dz;
          const amount=risk*3.6/Math.max(.4,Math.sqrt(X*X+Z*Z));
          p.goalX=X*amount;p.goalZ=Z*amount;
        }
      }
      for(const p of leaders)if(!p.risk)p.goalX=p.goalZ=0;
    }
    for(const p of leaders){
      const x=p.goalX-p.dx,z=p.goalZ-p.dz;
      const k=Math.min(1.35,.96/Math.max(.01,Math.sqrt(x*x+z*z)));
      p.dx+=x*k*dt;p.dz+=z*k*dt;
      p.x+=p.dx;p.z+=p.dz;
    }
  };
}
