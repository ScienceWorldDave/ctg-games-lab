import {randomStream} from './pelagia-mesh.js';
import {palette,sat,earth,creek} from './forest-habitat.js';
const {sin,cos,PI,abs,sqrt,max,min,hypot,exp}=Math,tau=PI*2;
const smooth=x=>sat(x)**2*(3-2*sat(x));
const gold=[1,.58,.16],teal=[.13,.89,1],pink=[.96,.29,.68],ivory=[1,.89,.55],jade=[.25,1,.57];
const colors=[teal,gold,jade,pink,[.56,.4,1]];
const blend=(a,b,f)=>a.map((k,j)=>k+(b[j]-k)*f);

// The buck fords the stream, pauses to browse and turns its head to
// investigate a quiet visitor. Integrate distance, not elapsed walk time.
export function animalsAt(time,calm=0,invite=-100){
  const phase=(time+1.35)%38,returning=phase>=19,u=phase%19;
  const walk=smooth(u/.7)-smooth((u-4.55)/1.1)+smooth((u-13)/1.1)-smooth((u-15.35)/1.1);
  const ease=x=>x<0?0:x>1?x-.5:x**3*(1-x*.5);
  const arc=.7*ease(u/.7)-1.1*ease((u-4.55)/1.1)+1.1*(ease((u-13)/1.1)-ease((u-15.35)/1.1));
  const dist=arc*(3.01/7.1),turn=smooth((u-16.31)/2.69);
  const x=returning?6.75-dist:3.74+dist,z=-1.64+.17*cos(.94*(x-3.74));
  const heading=(returning?-1:1)*(1.89+(tau-3.78)*turn)+.09*sin(1.21*time);
  const watch=calm*(1-walk),graze=(1-watch)*smooth((u-6)/1.2)*(1-smooth((u-9.7)/1.1));
  const p=[x,earth(x,z)-.022,z];
  const stag={kind:'stag',p,size:1.09,pitch:0,bank:0,yaw:heading,
    motion:[(dist+3.01*(returning?1:0))*tau/1.417,walk,(returning?-1:1)*(.43+.52*watch+.16*sin(.77*time))*(1-2*turn),graze]};
  // A banked circuit inside the grove. A second, slower low pass
  // answers a visitor who holds their ground.
  function owl(t,visit){
    const a=t*(visit ? .61 : .47),dx=4.53*cos(a),dz=2.61*sin(a);
    const y=2.05+.76*sin(a*2+.12)+.41*sin(a-.15);
    const flap=.12+.78*smooth((cos(a*3+.8)+.35)*1.4),beat=t*16.7;
    return {kind:'owl',p:[5+4.53*sin(a),y-.044*flap*sin(beat),3.46-2.61*cos(a)],
      yaw:Math.atan2(dx,-dz),pitch:.16*cos(2*a),bank:-.35-.23*sin(a*2),
      size:visit?1.05:1.24,motion:[beat,flap,.47*sin(a*1.22),sat((cos(t*1.11)-.993)*155)]};
  }
  const t=time-invite;
  const animals=[stag,owl(time-2.85,false)];
  if(t>=0&&t<9.7){
    const visitor=owl(1.5*t-3.9,true);
    visitor.p[1]+=4*(1-smooth(t/2)*smooth((9.7-t)/2));
    visitor.p[2]=6.96-visitor.p[2];
    visitor.yaw=PI-visitor.yaw;visitor.bank*=-1;
    animals.push(visitor);
  }
  return animals;
}

export function animation(scene){
  const rand=randomStream(76473);
  const air=Array.from({length:1900},(_,i)=>{
    const d=1.22+rand()**.74*12.4,a=rand()*tau;
    return [5+cos(a)*d,rand()**1.65*6.2,3.55+sin(a)*d,rand()*tau,.022+rand()**4*.116,i%9<5?gold:colors[i%5]];
  });
  // Moths take a separate, slower route just above the moving light.
  // Sampling a continuous curve here keeps their wings out of the bark.
  function flight(index,from,start,age,phase){
    const s=scene.features[index],u=smooth(age/4.45),w=PI*u,axis=s.axis(0);
    const dest=s.vein(s.climb+2.08+.52*sin(phase)),bend=sin(w);
    const dx=dest[0]-axis[0],dz=dest[2]-axis[2],dr=hypot(dx,dz)||1;
    const v=s.vein(-start+(start+s.climb)*u);
    const q=blend(from,v,smooth(age/.87)),f=smooth((age-1.55)/2.63);
    const x=q[0]+(dest[0]+dx*.56/dr-q[0])*f;
    const z=q[2]+(dest[2]+dz*.56/dr-q[2])*f;
    const y=earth(x,z)+.18+.72*smooth(age/.77)+f*(dest[1]-earth(x,z)-.89);
    const weave=phase+age*4.7,sway=(.06+.36*bend);
    return [x+sway*sin(weave),y+.17*bend+.156*sin(weave*1.34),z+sway*cos(weave*.68)];
  }
  const points=new Float32Array(7*16384),lights=new Float32Array(20);
  let count=0;
  function dot(x,y,z,r,c,strength=1){
    if(strength<=.004||r<=0||count>=16384)return;
    const k=count++*7;
    points[k]=x;points[k+1]=y;points[k+2]=z;points[k+3]=r;
    points[k+4]=strength*c[0];points[k+5]=strength*c[1];points[k+6]=strength*c[2];
  }
  return function frame(game,players,settings){
    const f=game.forest,t=game.time,chorus=f.harmony??0,density=settings.spores??1;
    const animals=animalsAt(t,f.quiet,f.invite);
    count=0;lights.fill(0);
    // Airborne spores are slow-moving and sparse against the silhouette
    // of each animal. All positions are before perspective projection.
    for(let i=0;i<min(air.length,density*980);i++){
      const [x,y,z,a,r,color]=air[i],w=a+t*.48;
      const h=y+.32*sin(w+a)+.28*sin(w*1.5+z);
      const flash=.31+.61*(.5+.5*sin(w*3.41+x+z*2.1))**4;
      dot(x+.39*sin(w+z),h,z+.24*cos(w*1.37+x),r,color,flash*(.93+.68*chorus));
    }
    for(const [x,y,z,size,k] of scene.lamps){
      dot(x,y,z,.42*size,k===1?colors[4]:k===2?gold:teal,.36+.11*sin(2*t+x*3.8));
    }
    for(let j=0;j<150;j++){
      const z=-9+(j*.119+t*.19)%17.8;
      const x=creek(z)+.47*sin(23*j+z*.67);
      dot(x,-.057,z,.058+.065*sin(j*7.57)**4,teal,.09+.43*(.5+.5*sin(2.11*t+j*2.78))**5);
    }
    for(const [i,tree] of f.trees.entries()){
      const s=scene.features[i],c=palette[i],charge=tree.charge;
      lights[i]=sat(.28*chorus+charge);
      // Thread a visible invitation up every taproot. The awakened crown
      // sheds a drifting constellation rather than a screen-space burst.
      for(let j=0;j<90;j++){
        const u=j/90,run=(s.climb+tree.length)*u-tree.length;
        const p=s.vein(run);
        const glint=(.5+.5*sin(run*4.9-t*2.66+i))**10;
        dot(...p,.074+.08*glint,c,(.19+.39*glint+charge*.62)*(.48+u));
      }
      if(charge||chorus)for(let j=0;j<108;j++){
        const a=j*2.4+i,age=(j/108+t*.14)%1;
        const h=age*(4.8+1.2*chorus),p=s.axis(h),radius=s.radius+.22+age*(.83+.79*sin(a));
        dot(p[0]+cos(a+t*.46)*radius,p[1]+.17,p[2]+sin(a+t*.46)*radius,.067+.075*age,j%3?c:gold,(charge**2+.6*chorus)*sin(age*PI));
      }
      const age=t-(tree.bloom??-100);
      if(age>=0&&age<7)for(let j=0;j<118;j++){
        const a=j*2.4,r=.27+sqrt(age)*(.5+.68*abs(cos(j))),p=s.axis(min(age*1.4,3.9));
        dot(p[0]+r*sin(a),p[1]+sin(a*1.7)*.5*age,p[2]+r*cos(a),.095,j%2?ivory:c,sat(7-age));
      }
    }
    // When visitors sustain two trees, chains of golden spores climb over
    // the gaps between adjacent trunks, cresting high on the four walls.
    if(chorus>0)for(let i=0;i<8;i++){
      const a=scene.features[i],b=scene.features[(i+1)%8];
      const start=a.axis(1.7),end=b.axis(1.7);
      for(let j=0;j<114;j++){
        const v=(j/114+t*.145)%1,swell=sin(PI*v);
        const phase=2.4*j+t*1.7;
        const x=start[0]*(1-v)+v*end[0]+.22*sin(phase);
        const z=start[2]*(1-v)+v*end[2]+.22*cos(phase);
        const y=1.67+1.66*swell+.34*sin(phase*.67)+.41*cos(v*tau+t+i);
        dot(x,y,z,.079+.068*swell,j%3?gold:palette[i],chorus*(.48+.45*cos(phase)) * swell);
      }
    }
    f.ferns.forEach(({light,p:[x,z]},i)=>{
      lights[i+8]=light;
      if(light)dot(x,earth(x,z)+.2,z,.62,jade,.92*light);
    });
    for(const {index,start,born,p,force} of f.signals??[]){
      const age=t-born;
      if(force>=.99&&age<5.92&&animals.length<20){
        const from=[p[0],earth(...p),p[1]],a=born*2.19+index*3.8;
        const body=flight(index,from,start,age,a),next=flight(index,from,start,age+.07,a);
        const scale=smooth(age/.32)*smooth((5.92-age)/1.25)*(1.4+.64*force);
        if(scale>.025){
          animals.push({kind:'moth',p:body,size:scale,yaw:Math.atan2(next[0]-body[0],body[2]-next[2]),
            pitch:.42+.31*cos(age*3.72+a),bank:.61*sin(age*3.5+a),motion:[age*29+a,.73+.18*sin(age*6.4+a),0,0]});
          dot(...body,.132*scale,gold,.24*scale);
          for(let j=1;j<=8;j++)if(age>j*.047){
            const r=flight(index,from,start,age-j*.047,a);
            dot(...r,.028+.017*scale,gold,scale*.47*(1-j/9));
          }
        }
      }
      const s=scene.features[index],c=palette[index],startPos=[p[0],earth(...p)+.08,p[1]],end=s.vein(-start);
      const gap=hypot(startPos[0]-end[0],startPos[2]-end[2]),at=(t-born)*3.91-gap;
      if(at>start+s.climb+8.6)continue;
      for(let j=0;j<49;j++){
        const v=at-j*.052;
        if(v< -gap)continue;
        const path=v<0?blend(startPos,end,1+v/gap):s.vein(v-start);
        const f=(1-j/49)**2*sat((start+s.climb+6.4-v)*.52);
        const d=.082*sin(j*.43+t*7);
        dot(...path,.195-.0025*j,c,f*force*.44);
        if(j%2===0)dot(path[0]+d,path[1]+.04,path[2]-d,.067,ivory,f*.77);
        if(!j)dot(...path,.46,ivory,f*force*1.36);
      }
      if(at>start+s.climb-.7)lights[index]=max(lights[index],.55*sat(1-(at-start-s.climb)/6));
    }
    for(const {point:[x,z],id} of players){
      const c=colors[Math.abs(id)%5]??teal,still=f.tracks.get(id)?.still??0;
      dot(x,earth(x,z)+.054,z,.6,c,.61);
      for(let j=0;j<30;j++){
        const a=j*2.4+t*1.95,b=.25+.08*cos(a*3+t),u=x+cos(a)*b,v=z+sin(a)*b;
        dot(u,earth(u,v)+.06+.033*sin(a*2)+min(.46,still*.095)*(j/30),v,.068,j%4?c:ivory,.68);
      }
    }
    for(const {p,id,time} of f.history){
      const k=sat(1-(t-time)/max(.01,(settings.memory??13)*1.8));
      dot(p[0],earth(...p)+.045,p[1],.088+.064*k,colors[Math.abs(id)%5]??jade,.45*k*k);
    }
    for(const {p,born,phase} of f.plants){
      const u=sat((t-born)*1.39),k=sat((settings.memory??13)-(t-born));
      for(let j=0;j<7;j++){
        const a=j*2.4+phase,r=(j+2)*.019*u;
        dot(p[0]+cos(a)*r,earth(...p)+.073+u*(.18-r),p[1]+sin(a)*r,.078,j?pink:ivory,k*.8);
      }
    }
    for(const {p,born,dx,dy,a} of f.spores){
      const age=t-born,u=1-exp(-age*1.3);
      dot(p[0]+dx*u,earth(...p)+.07+age*(.44+.27*cos(a)),p[1]+dy*u,.081,cos(a)>0?gold:teal,sat(1-age/3.4));
    }
    for(const {p,born,scale} of f.waves){
      const age=t-born,r=age*2.48*scale;
      if(age>4)continue;
      for(let i=0;i<156;i++){
        const a=tau*i/156,b=r*(1+.045*sin(a*7+3*t)),x=p[0]+cos(a)*b,z=p[1]+sin(a)*b;
        dot(x,earth(x,z)+.06,z,.121+age*.053,i%6?teal:ivory,.37*sat(1-age/4)*sat(age*5));
      }
    }
    return {animals,lights,points,count};
  };
}
