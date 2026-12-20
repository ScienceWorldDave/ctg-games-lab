import assert from 'node:assert/strict';
import {reefs,manta,sandHeight} from '../dist/pelagia-mesh.js';
import {mantaNavigation,circuit} from '../dist/pelagia-navigation.js';
const grid=new Map(),q=.22;
const key=(x,z)=>Math.floor(x/q)*1024+Math.floor(z/q);
const reef=reefs([0,0],false);
for(let i=0;i<reef.length;i++){if(i===26)continue;const v=reef[i].vertices;
 for(let k=0;k<v.length;k+=10){const [x,y,z]=v.subarray(k,k+3);const h=key(x,z),p=grid.get(h);
 if(!p||p[0]<y)grid.set(h,[y,i]);
 }}
const arch=new Map(),av=reef[26].vertices;for(let k=0;k<av.length;k+=10){const xyz=Array.from(av.subarray(k,k+3)),[x,y,z]=xyz;const key=[Math.floor(x/q),Math.floor(y/q),Math.floor(z/q)].join(',');let p=arch.get(key);if(!p)arch.set(key,p=[]);p.push(xyz);}
const {sin,cos}=Math,clamp=x=>Math.min(1,Math.max(0,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x));
// Sample the deformed mesh over the terrain's actual vertex heights.
 // The arch is deliberately separate, because a height map would fill
 // in its opening. Test wingbeat phase independently of the route clock.
const raw=manta(true).vertices;
const tide={},nav=mantaNavigation({center:[0,0]},tide);
for(const f of [[0,0],[-4,-3],[4,-3],[-4,3],[4,3]]){
 tide.pass=nav.invite(1.7,f,1);let min=[100],hits=[],archmin=100,archhit;
 for(let phase=0;phase<6.28;phase+=1.57)for(let j=0;j<2;j++)for(let t=0;t<circuit;t+=.13){
  const r=nav.pose(t,j);r.phase+=phase;const [X,Y,Z]=r.p,sy=sin(r.yaw),cy=cos(r.yaw),sp=sin(r.pitch),cp=cos(r.pitch),sb=sin(r.bank),cb=cos(r.bank);
  const F=[sy*cp,sp,-cy*cp],R=[cy,0,sy],U=[-sy*sp,cp,cy*sp],lift=r.lift;
  for(let k=0;k<raw.length;k+=40){
   let [a,b,c]=raw.subarray(k,k+3),span=Math.abs(a)/2.86,beat=r.phase-span*1.62-c*.68;
   b+=lift*span*span*(1.47*sin(beat)+.19)+.041*sin(r.phase-c*1.6);a*=1-.136*span*span*sin(beat)**2*lift;
   const tail=Math.max(c-1.2,0);a+=.097*tail*sin(r.phase*.86-c*1.46);b+=.055*tail*sin(r.phase*.78-c*1.23)+tail*Math.tan(r.pitch)*.85*smooth(tail/.8);
   const pos=r.p.map((v,i)=>v+r.size*((a*cb-b*sb)*R[i]+(a*sb+b*cb)*U[i]-c*F[i]));
   let [x,y,z]=pos,h=sandHeight(x,z),patch=-1;
   for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const p=grid.get(key(x+dx*q,z+dz*q));if(p&&p[0]>h){h=p[0];patch=p[1]}}
   if(y-h<min[0])min=[y-h,t,j,patch,phase,...pos,...r.p];
   if(y-h<-.05&&!hits.some(v=>v[2]===patch&&v[1]===j))hits.push([t,j,patch,y-h]);
   if(Math.abs(x+13.4)<3&&Math.abs(z)<8)for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
    const list=arch.get([Math.floor(x/q)+a,Math.floor(y/q)+b,Math.floor(z/q)+c].join(','));if(!list)continue;
    for(const v of list){let d=Math.hypot(x-v[0],y-v[1],z-v[2]);if(d<archmin){archmin=d;archhit=[t,j,...pos,...r.p]}}
   }
  }
 }
 assert(hits.length===0,JSON.stringify({f,min,hits}));
 assert(archmin>.045,JSON.stringify({f,archmin,archhit}));
 console.log("Sampled reef and arch clearance passed",f)
}
