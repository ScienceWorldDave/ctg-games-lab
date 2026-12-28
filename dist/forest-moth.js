// A saffron and garnet interpretation of the Ceanothus silkmoth.
// The drawings below are in millimetres. Mesh positions are in metres.
// 60 fur and antennae, 61 wings, 62 ivory markings, 63 eye rings.
import {Mesh} from './pelagia-mesh.js';
const {PI,sin,cos,abs,min,max}=Math;
const ivory=[1,.964,.737],gold=[1,.693,.183],rust=[.77,.247,.069];
const crimson=[.496,.052,.090],ink=[.108,.044,.075],honey=[.984,.462,.087];
const at=([x,y,z])=>[x*.001,y*.001,z*.001];
const fore=[[64,-29],[68.2,-28.9],[70,-26],[69,-21.6],[66,-16.1],[62.4,-11.5],
  [57,-6.1],[52.8,-3.2],[46.1,1.8],[39.3,5.7],[32,8.9],[25,10.6],[18,10.5]];
const hind=[[47,-2],[51,4],[51.4,10],[48,16.2],[43,22.7],[37.3,26.9],
  [30,31.2],[23.3,33.4],[17.5,34.1],[12,33.4],[8,30.4],[6.6,24.6]];

export function moth(reduced=false){
  const g=new Mesh();
  // The two pairs overlap. Curves of equal span carry the submarginal
  // scales, so the cream stripe keeps its width through the whole beat.
  function wing(side,front){
    const rim=front?fore:hind,n=reduced?(front?7:6):rim.length-1;
    const rows=reduced?[0,.51,.64,.715,.86,.95,1]:
      [0,.37,.56,.615,.653,.691,.724,.77,.873,.956,1];
    const dyes=reduced?[crimson,gold,ivory,crimson,honey,ink,gold]:
      [crimson,front?gold:honey,honey,crimson,ivory,ivory,crimson,ink,rust,crimson,gold];
    function surface(x,z,d=0){
      return at([side*x,(front?.83:-.76)+.0012*(x-3)*(58-x)-.016*z+d,z]);
    }
    g.grid(n,rows.length-1,61,(u,v)=>{
      const j=Math.round(v*(rows.length-1));
      const k=(j>0&&j<rows.length-1)?1-.19*(Math.round(n*u)%2)-.05*sin(4*PI*u):1;
      return dyes[j].map(c=>min(1,c*k));
    },(u,v)=>{
      const j=Math.round(u*(rim.length-1)),[x,z]=rim[j],r=rows[Math.round(v*(rows.length-1))];
      const wave=.057*sin(u*PI*3+.36)+.022*cos(j*2.86);
      const f=r+wave*sin(PI*r),x0=3+u*(front?4:0),z0=front?-11+13*u:-5+19*u;
      return surface(x0+(x-x0)*f,z0+(z-z0)*f-(front?3.8:.57)*sin(PI*f)*(1-u));
    },side);

    // Both faces have a pupil and an ivory comma. A separate layer on
    // each face keeps the crescents visible when viewed from below.
    function mark(face,points,m,color,d){
      const base=g.verts.length/10;
      for(const [x,z] of points)g.vertex(surface(x,z,d*face),[0,face,0],color,m);
      for(let j=1;j<points.length-1;j++){
        if(face*side>0)g.indices.push(base,base+j+1,base+j);
        else g.indices.push(base,base+j,base+j+1);
      }
    }
    for(const face of [-1,1]){
      if(front){
        const spot=(x,z,rx,rz,n)=>Array.from({length:n},(_,j)=>{
          const a=j*2*PI/n;
          return [x+rx*cos(a)+rz*.28*sin(a),z+rz*sin(a)];
        });
        mark(face,spot(57.5,-20.4,4.7,4.1,reduced?7:12),63,ink,.27);
        mark(face,spot(58.8,-21.8,1.85,1.23,reduced?5:8),62,ivory,.49);
        if(!reduced)mark(face,spot(55.9,-18.8,.88,.67,4),62,gold,.48);
      }
      const x=front?25.5:21.2,z=front?-7.4:14.8;
      const comma=[[0,0],[-4.8,-.15],[-3.65,-2.43],[-.2,-3.43],[3.21,-2.65],
        [4.4,-.4],[3.9,2.3],[2.4,4.7],[1.95,1.38],[-.75,.18]];
      function crescent(s){
        return comma.map(([u,v])=>[x+s*(front?u:v),z+s*(front?v:-u)]);
      }
      if(!reduced)mark(face,crescent(1.4),63,crimson,.26);
      mark(face,crescent(1),62,ivory,.47);
    }
  }
  // Cream neck ruff, broad thorax, ringed abdomen.
  const profile=reduced?[[-14,2,crimson],[-10,4.6,ivory],[-4,5,rust],[8,4.4,gold],[22,.45,crimson]]:
    [[-15,1.4,ink],[-12,3.7,crimson],[-9,4.8,ivory],[-7,5.3,ivory],[-3,5.4,rust],
      [1,4.4,crimson],[4,4.7,gold],[8,4.55,crimson],[10,4.3,ivory],[14,3.9,rust],
      [17,3.1,ivory],[19,2.8,crimson],[22,.4,rust]];
  const station=t=>profile[Math.round(t*(profile.length-1))],sides=reduced?5:7;
  g.grid(sides,profile.length-1,60,(u,v)=>station(v)[2],(u,v)=>{
    const [z,r]=station(v);
    return at([r*cos(2*PI*u),r*sin(2*PI*u)-2*v*v,z]);
  });
  const last=(profile.length-1)*(sides+1);
  for(let j=1;j<sides-1;j++)g.indices.push(0,j+1,j,last,last+j,last+j+1);
  for(const side of [-1,1]){
    wing(side,false);wing(side,true);
    if(!reduced){
      const start=g.verts.length/10;
      for(const [x,y,z] of [[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,1,0],[0,-1,0]])
        g.vertex(at([side*2.97+1.28*x,.9+1.41*y,-12.7+1.58*z]),[x,y,z],y>0?rust:ink,60);
      for(let j=0;j<4;j++){
        const a=start+j,b=start+(j+1)%4;
        g.indices.push(a,start+4,b,a,b,start+5);
      }
    }
    // Bipectinate antennae curve forward from the brow.
    const n=reduced?5:10;
    function feeler(t,w){
      return at([side*(1.75+26*t-14*t*t+w),1+4.7*sin(t*2.31),-12-7*t-10*t*t+w*.6]);
    }
    g.grid(1,n,60,crimson,(u,t)=>feeler(t,(u-.5)*(1.28-.86*t)),side);
    for(let j=1;j<n;j++)for(const k of [-1,1]){
      const t=j/n,b=g.verts.length/10;
      g.vertex(feeler(t,0),[0,1,0],rust,60);
      g.vertex(feeler(t+.09,0),[0,1,0],crimson,60);
      g.vertex(feeler(t+.044,k*1.75*sin(PI*t)),[0,1,0],gold,60);
      g.indices.push(b,b+1,b+2);
    }
  }
  return g.finish();
}

// The wrist lags the shoulder, and the trailing edge follows after it.
export const mothRig=`
void poseMoth(inout vec3 p,inout vec3 n,float m,vec4 motion){
  if(m<61.)return;
  float side=sign(p.x),span=abs(p.x)-.0028;
  float angle=side*(.19+motion.y*(.048+1.07*sin(motion.x-3.9*span)-2.6*p.z*cos(motion.x)));
  float c=cos(angle),s=sin(angle);
  mat2 turn=mat2(c,s,-s,c);
  p.xy=turn*vec2(side*span,p.y)+vec2(side*.0028,0.);
  n.xy=turn*n.xy;
}
`;

export function poseMothCPU(mesh,motion,target){
  const v=mesh.vertices,[phase,amplitude]=motion,lag=2.6*cos(phase);
  target.set(v);
  for(let i=0;i<v.length;i+=10){
    if(v[i+9]<61)continue;
    const side=Math.sign(v[i]),span=abs(v[i])-.0028;
    const angle=side*(.19+amplitude*(.048+1.07*sin(phase-3.9*span)-v[i+2]*lag));
    const c=cos(angle),s=sin(angle);
    target[i]=side*(c*span+.0028)-s*v[i+1];
    target[i+1]=side*s*span+c*v[i+1];
    target[i+3]=c*v[i+3]-s*v[i+4];
    target[i+4]=s*v[i+3]+c*v[i+4];
  }
  return target;
}
