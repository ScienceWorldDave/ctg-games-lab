import {rootPaths,scale} from './heartwood-room.js';
import {unit,cross,diff,offset,dot} from './spatial.js';

const tau=Math.PI*2;
const {sin,cos}=Math;
const up=[0,1,0];
const polar=(a,y,r)=>[sin(a)*r,y,cos(a)*r];
const add=(a,b)=>a.map((x,i)=>x+b[i]);

// Wood, foliage, rock, grasses, flowers, heart, silk, veins and pollen.
// A pair of continuous coordinates runs around and along each branch.
export function growTree(room){
  const ribs=[],sparks=[];
  let state=12891;
  const random=()=> (state=Math.imul(1664525,state)+1013904223>>>0)/4294967296;
  const rand=(l,h)=>l+(h-l)*random();
  const vertices=[],indices=[];
  function vertex(p,n,u,v,material,tint,hinge=0){
    const id=vertices.length/11;
    vertices.push(...p,...n,u,v,material,tint,hinge);
    return id;
  }
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
  function spline(points,t){
    const i=Math.min(points.length-2,Math.floor(t)),f=t-i;
    const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(i+2,points.length-1)];
    return b.map((x,j)=>x+.5*f*(c[j]-a[j]+f*(2*a[j]-5*x+4*c[j]-d[j]+f*(3*(x-c[j])+d[j]-a[j]))));
  }
  function bough(points,sides,steps,tint,material=0,hinge=0){
    let axis,prev,length=0;
    const phase=rand(0,tau);
    const count=(points.length-1)*steps;
    for(let i=0;i<=count;i++){
      const t=i/steps,point=spline(points,t),p=point.slice(0,3);
      const tangent=unit(diff(spline(points,Math.min(t+.01,points.length-1)).slice(0,3),
        spline(points,Math.max(0,t-.01)).slice(0,3)));
      if(!axis)axis=Math.abs(tangent[1])<.85?up:[1,0,0];
      axis=unit(offset(axis,tangent,-dot(axis,tangent)));
      const side=cross(axis,tangent);
      if(prev)length+=Math.hypot(...diff(p,prev));
      prev=p;
      for(let j=0;j<=sides;j++){
        const angle=j*tau/sides;
        const wave=angle*5+phase+length*1.9;
        const radius=Math.max(.001,point[3])*(1+.084*sin(wave)+.047*sin(angle*9-length*3));
        const radial=offset(axis.map(x=>x*cos(angle)),side,sin(angle));
        const normal=offset(radial,offset(side.map(x=>x*cos(angle)),axis,-sin(angle)),-.32*cos(wave));
        const k=vertex(offset(p,radial,radius),normal,j/sides,material>=11?1-i/count:length,material,tint,hinge);
        if(i&&j)quad(k-sides-2,k-sides-1,k,k-1);
      }
    }
  }
  function stone(center,r,h,d,mat,tint,n=7){
    const phase=rand(0,tau);
    for(let i=0;i<=n;i++){
      const a=Math.PI*(i/n-.5);
      for(let j=0;j<=n*2;j++){
        const b=j*Math.PI/n+phase;
        let normal=polar(b,sin(a),cos(a));
        const scale=mat===2?1+.11*sin(4*b+phase)*cos(a)+.08*sin(5*a+3*b):1;
        const p=add(center,normal.map((x,l)=>x*scale*[r,h,d][l]));
        const k=vertex(p,unit([normal[0]/r,normal[1]/h,normal[2]/d]),j/(n*2),i/n,mat,tint);
        if(i&&j)quad(k-n*2-2,k-n*2-1,k,k-1);
      }
    }
  }
  // Fold each blade around a central vein, with a slightly drooping tip.
  function leaf(p,a,l,w,bend,mat,tint){
    const mid=add(p,polar(a,l*(bend*.55+.21),l*.44));
    const end=add(p,polar(a,l*bend,l));
    const along=unit(diff(end,p)),across=polar(a+1.57,0,1);
    const n=unit(cross(along,across));
    const left=offset(mid,across,-w),right=offset(mid,across,w);
    const k=vertex(p,n,0,0,mat,tint);
    vertex(left,offset(n,across,-.55),-1,.5,mat,tint);
    vertex(offset(mid,n,.28*w),n,0,.5,mat,tint);
    vertex(right,offset(n,across,.55),1,.5,mat,tint);
    vertex(end,n,0,1,mat,tint);
    indices.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3);
  }
  function spray(p,a,scale){
    const shade=random();
    for(let j=0;j<75;j++){
      const b=rand(0,tau),r=Math.sqrt(random())*scale;
      const base=add(p,polar(b,rand(-.14,.16)+.21*(1-r/scale),r));
      const length=rand(.095,.265);
      leaf(base,b+rand(-1.3,1.3),length,length*rand(.18,.36),rand(-1,.6),1,shade*.45+random()*.55);
    }
    if(random()<.39){
      const start=add(p,polar(a,0,scale*.45));
      const l=rand(.36,1.65),s=rand(0,6);
      const at=f=>add(start,[.085*sin(f*4+s),-l*f,.064*cos(f*5+s)]);
      bough([0,.33,.66,1].map(f=>[...at(f),.009-.006*f]),4,3,shade,6);
      for(let j=0;j<l*22;j++){
        const f=random();
        leaf(at(f),j*2.4,.043+.035*(1-f),.025,-1.6,6,f);
      }
      stone(at(1),.021,.045,.021,4,random(),3);
    }
  }
  function fork(start,a,len,r,depth,rise){
    const b=a+rand(-.4,.4);
    const mid=add(start,polar(a,rise*.35+rand(-.12,.12),len*.5));
    const tip=add(start,polar(b,rise,len));
    bough([[...start,r],[...mid,r*.72],[...tip,r*.42]],depth===2?12:6,3,random());
    if(depth===0){
      spray(tip,b,rand(.28,.54));
      return;
    }
    for(const sign of [-1,1]){
      fork(tip,b+sign*rand(.33,1.02),len*rand(.49,.74),r*.49,depth-1,rand(.08,.48));
    }
    fork(mid,b+rand(1.1,1.95),len*.52,r*.4,depth-1,rand(.24,.6));
  }
  // Interwoven buttresses surround a hollow. Each rib has its own opening angle.
  for(let i=0;i<11;i++){
    const a=i*tau/11+.05;
    const path=[[0,.86,.34],[.46,.55,.28],[1,.53,.177],[1.62,.69,.148],[2.19,.51,.155],[2.65,.32,.19],[3.18,.44,.17],[3.55,.8,.135]];
    const rib=path.map(([y,r,w],j)=>{
      const p=polar(a+.38*sin(2*y-.7)+y*.28,y,r+rand(-.06,.06));
      p[0]+=.16*sin(y*2.2)-.07;
      return [...p,w*rand(.78,1.08)];
    });
    ribs.push(rib);
    bough(rib,24,9,random(),0,a+.76);
    bough(rib.map(([x,y,z,w])=>[x+w*.91*sin(a+.95),y,z+w*.91*cos(a+.95),.013]),5,9,random(),7,a+.76);
    const start=rib.at(-1).slice(0,3);
    const heading=a+1.24;
    fork(start,heading,rand(.88,1.57),.154,2,rand(-.14,.64));
    if(i%2===0){
      const top=add(start,polar(heading-.85,rand(.95,1.48),rand(.22,.81)));
      bough([rib.at(-1),[...add(start,polar(heading-.5,.55,.12)),.112],[...top,.09]],10,5,random());
      fork(top,heading-.8,rand(.55,1.03),.095,2,rand(.16,.55));
    }
  }
  for(let i=0;i<19;i++){
    const a=i*tau/19,len=rand(1.85,4.55),side=rand(-.43,.43);
    const root=[[.74,.47,.14],[.52,.61,.24],[.38,.97,.207],[.23,len*.55,.138],[.12,len*.79,.066],[-.04,len,.012]]
      .map(([y,r,w],j)=>[...polar(a+side*sin(j*1.54),y,r),w]);
    bough(root,12,6,random());
    bough(root.map(([x,y,z,r])=>[x,y+r,z,.009]),4,5,random(),7);
    for(let j=0;j<3;j++){
      const p=root[j+2].slice(0,3);
      bough([[...p,.07],[...add(p,polar(a+j,-.09,.46)),.038],[...add(p,polar(a+j+.48,-.34,1.1)),.004]],7,4,random());
    }
  }
  stone([0,-.21,0],1.75,.52,1.6,2,.3,16);
  for(let i=0;i<310;i++){
    const a=rand(0,tau),r=rand(1.34,3.22),size=rand(.044,.44)*(3.8-r)*.39;
    const p=polar(a,.03,r);
    stone(p,size,size*rand(.5,1),size*rand(.5,1.3),2,random(),4);
  }
  for(let i=0;i<720;i++){
    const a=rand(0,tau),r=rand(1.14,2.72);
    const p=polar(a,Math.max(.015,.32-.145*r*r),r);
    const l=rand(.06,.23)*(1-.46*Math.max(0,cos(a))),tone=random();
    for(let j=0;j<7;j++)leaf(p,j*2.4,l*rand(.4,1),l*.093,rand(.4,1.95),3,tone);
    if(i%7===0){
      const end=offset(p,up,l*1.4);
      bough([[...p,.009],[...end,.004]],3,1,tone,3);
      for(let j=0;j<6;j++)leaf(end,j*tau/6,.069,.031,.65,4,tone);
    }
  }
  stone([0,0,0],.156,.234,.156,5,1,16);
  for(let i=0;i<9;i++){
    const a=tau*i/9;
    bough([[-.33,.035],[-.12,.18],[.1,.2],[.32,.035]].map(([y,r])=>[...polar(a+y*3,y,r),.014]),6,6,random(),8);
  }
  // Six curved tepals uncurl around the seed as it leaves the trunk.
  for(let i=0;i<9;i++){
    const a=i*tau/9;
    for(let j=0;j<=16;j++){
      const t=j/16;
      const w=.096*Math.sin(Math.PI*t)**.65;
      for(let k=-3;k<=3;k++){
        const u=k/3;
        const p=polar(a,-.31+t*.48,.03+.22*Math.sin(t*2.4)-.043*u*u);
        const id=vertex(add(p,polar(a+1.571,0,w*u)),polar(a,-.4+t,1),u,t,10,a);
        if(j&&k>-3)quad(id-8,id-7,id,id-1);
      }
    }
  }
  // Continue the front ribs down through the island and into the lake.
  // The main roots and their luminous cambium share the same centreline.
  if(room){
    const base=room.wallLengths[0]/2;
    rootPaths(room).forEach((path,index)=>{
      const rib=ribs[[9,10,0][index]];
      const trunk=rib[2];
      const wood=path.map(([x,z],i)=>{
        const t=i/96;
        const width=(.046+.09*(1-t)**2+.055*Math.exp(-t*15))*(1+.12*sin(43*t+index)+.045*cos(83*t));
        const y=.012+.014*sin(37*t+index)+.135*Math.exp(-t*13);
        return [(x-base)/scale,y/scale,z/scale,width/scale];
      });
      wood[0]=[trunk[0]*.88,trunk[1],trunk[2]*.88,.064];
      wood[1]=[trunk[0]*.95+wood[3][0]*.34,.71,trunk[2]*.72+wood[3][2]*.46,.197];
      wood[2]=[wood[3][0]*.84,.569,wood[3][2]*.9,.31];
      wood[3][1]=.405;
      wood[96][1]=-.035;
      wood[96][3]=.018;
      bough(wood,15,2,index,11);
      for(const sign of [-1,1]){
        const vein=wood.map(([x,y,z,w],i)=>{
          const a=sign*(.53+.28*sin(i*.29+index))+.16*cos(i*.46);
          return [x+w*sin(a),y+w*cos(a),z,.018+w*.032];
        });
        bough(vein,5,2,index,12);
      }
      // Long forks split into feeder roots, tapering under the surface.
      for(let i=8;i<88;i+=Math.floor(rand(4,9))){
        const side=rand(-1,1)>0?1:-1,p=wood[i],q=wood[i+1];
        let a=Math.atan2(q[0]-p[0],q[2]-p[2])+side*rand(.53,1.3);
        const len=rand(2.1,5.5)*(1.04-i/210),phase=rand(0,tau);
        const branch=[[...p.slice(0,3),p[3]*.66]];
        for(let j=1;j<=12;j++){
          const f=j/12;
          a+=.36*sin(j*1.45+phase)+rand(-.32,.32);
          const v=add(branch[j-1].slice(0,3),polar(a,0,len/12));
          branch.push([v[0],.023+.034*cos(9*f+phase)-.07*f**6,v[2],p[3]*(.65-.63*f)]);
        }
        bough(branch,9,2,random());
        for(const j of [2,5,8]){
          const q=branch[j],b=branch[j+1];
          const dir=Math.atan2(b[0]-q[0],b[2]-q[2])+side*(j===5?-.98:.9);
          const off=(t,turn,y)=>[...add(q.slice(0,3),polar(dir+turn,y,len*t)),q[3]*(.61-t)];
          bough([off(0,0,0),off(.15,-.24,.019),off(.28,.19,.005),off(.45,.47,-.08)],6,3,random());
        }
      }
      const tip=wood.at(-1);
      for(const side of [-1,1]){
        const curl=Array.from({length:16},(_,j)=>{
          const t=j/15,a=side*(Math.PI-4.2*t);
          return [...add(tip.slice(0,3),polar(a,.02-.09*t,.95+.51*t)),.106*(1-t)+.012];
        });
        bough([wood[89],...curl],8,3,random());
      }
      // The same progress coordinate drives the drifting sparks and sap.
      for(let j=0;j<420;j++){
        const i=rand(0,95.99),a=Math.floor(i),f=i-a;
        const [x,y,z,w]=wood[a].map((v,k)=>v+f*(wood[a+1][k]-v));
        sparks.push([[x+rand(-1.46,1.46)*w,y+w+rand(.02,.29),z],random(),1-i/96,index]);
      }
    });
  }
  const pollen=vertices.length/11;
  for(const [p,u,v,index] of sparks)vertex(p,up,u,v,13,index);
  for(let i=0;i<1550;i++){
    vertex(polar(random()*tau,rand(.1,6.6),rand(.45,7.1)),up,random(),random(),9,random());
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices),pollen};
}
