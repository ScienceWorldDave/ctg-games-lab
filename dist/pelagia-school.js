import {randomStream} from './pelagia-mesh.js';
import {clamp} from './game.js';

const {cos,sin,PI,atan2,hypot}=Math;
const tau=2*PI;
export function schools(room){
  const rng=randomStream(91343);
  const samples=Array.from({length:1600},()=>[rng(),rng(),rng(),rng(),rng(),rng()]);
  const [cx,cz]=room.center;
  const data=new Float32Array(8*3200);
  let n;
  function fish(x,y,z,scale,yaw,pitch,species,phase){
    const k=8*n++;
    data[k]=x;data[k+1]=y;data[k+2]=z;data[k+3]=scale;
    data[k+4]=yaw;data[k+5]=pitch;data[k+6]=species;data[k+7]=phase;
  }
  // Reproject a swimming plane onto the physical footprint. Fish at
  // different depths orbit the same tracked feet, even at oblique angles.
  function local(x,z,y,...args){
    const m=1-y/1.54;
    fish(cx+(x-cx)*m,y,cz+(z-cz)*m,...args);
  }
  function update({tide,time:t}){
    n=0;
    // Silver schools undulate in ribbons through the deeper reef channels.
    for(let i=0;i<1320;i++){
      const [a,b,c,d,e,f]=samples[i],j=i%7,u=(a+b-1),dir=j%2?1:-1;
      const theta=dir*(t*(.088+.016*(j%3))+j*2.47+u*1.4)+.027*cos(t+tau*c);
      const r=8.85+2*(j%4)+1.6*(e-.5)+1.28*sin(3*theta+j);
      const x=cx+sin(theta)*r,z=cz-cos(theta)*r;
      const y=1.3+(j%3)*1.08+1.15*sin(4*theta+j+t*.28)+(c+d-1)*1.14+.14*sin(3*t+f*tau);
      const hero=tide.rays[0].p;
      const gap=clamp(1-hypot(x-hero[0],y-hero[1],z-hero[2])/3);
      fish(x,y+gap*(y>hero[1]?1.6:-1.32),z,.135+f*.226,theta+dir*PI*.5+.21*sin(f*tau+t),.4*dir*cos(4*theta+t*.28+j)+gap*(c-.5),j===4?1:0,f*61);
    }
    for(let i=0;i<180;i++){
      const [a,b,c,d,e,f]=samples[i+1330],theta=t*.25+a*tau,r=2.1+4.85*b;
      let x=cx+r*sin(theta),z=cz+.79*r*cos(theta),yaw=PI*.5-theta;
      for(const v of tide.currents){
        const dx=x-v.p[0],dz=z-v.p[1],l=hypot(dx,dz)+.001,force=clamp(1-l/1.35)*v.fade;
        x+=force*dx/l;z+=force*dz/l;
        yaw+=force*atan2(sin(atan2(dx,-dz)-yaw),cos(atan2(dx,-dz)-yaw));
      }
      fish(x,-1.06+.42*d+.14*sin(3*t+c*tau),z,.14+.21*e,yaw+.26*cos(3*t+f*6),.13*cos(3*t+a*6),e>.65?1:0,61*f);
    }
    for(const v of tide.currents){
      const age=t-v.born,scare=clamp(v.speed*.68);
      for(let i=0;i<32;i++){
        const [a,b,c,d,e,f]=samples[(i+v.id*37)%1200];
        const r=.36+.21*b+.07*cos(t*2+c*tau)+1.28*(1-v.fade)+scare*(.13+.44*c);
        const q=a*tau+(t-v.born)*(1.32+.64*c)+.15*cos(t*3+d*tau);
        const x=v.p[0]+r*sin(q)-v.v[0]*.25*d,z=v.p[1]+r*cos(q)-v.v[1]*.25*d;
        const y=-.095-.21*e+.045*sin(t*3+c*4);
        local(x,z,y,(.204+.149*f)*v.fade,PI*.5-q+.2*sin(t*4+e*4)+scare*1.2,.15*sin(2*t+a*tau),v.link?3:2,f*61+age);
      }
    }
    for(const {p,dir,time,edge,seed} of tide.runs){
      const [dx,dz]=dir;
      for(let i=0;i<44;i++){
        const [a,b,c,d,e,f]=samples[(seed*41+i)%1300];
        const u=(t-time-a*.75)*.29;
        if(u<0||u>1)continue;
        // Keep the fish below the shared eye until the school reaches
        // the screen. Bank up beyond the wall even for a cross-room dash.
        const dive=clamp(edge/(edge+5.8),.09,.65);
        const climb=clamp((u-dive)/(1-dive));
        const dist=(edge+5.8)*u,offset=(b+c-1)*(.51+1.3*u)+.37*sin(8*u);
        const y=-.29+3.92*climb*climb+.16*sin(u*9)+(.13+.87*climb)*(d-.5);
        fish(p[0]+dx*dist+dz*offset,y,p[1]+dz*dist-dx*offset,
          (.24+.18*e)*clamp(u*14)*clamp(6-6*u),atan2(dx,-dz)-.23*cos(8*u),.91*climb,3,f*33);
      }
    }
    const pass=tide.pass;
    if(pass){
      const s=(t-pass.time)/pass.duration;
      const amount=clamp(s*6)*clamp((.91-s)*5);
      const [x,z]=pass.focus;
      for(let i=0;i<(pass.group>1?230:94);i++){
        const [a,b,c,d,e,f]=samples[520+i];
        const h=(a+.72*s)%1,q=2*t+h*7+2*b;
        const r=.45+(1.45+e)*h+.55*d+.38*cos(7*s)+clamp(1-Math.abs(s-.5)*9)*1.55;
        local(x+r*sin(q),z+r*cos(q),-.22-.54*h,(.147+.15*c)*amount*clamp(12*h)*clamp(12-12*h),PI*.5-q,.17*cos(2*t+b),pass.group>1?3:2,f*16);
      }
    }
    return {data,count:n};
  }
  return update;
}
