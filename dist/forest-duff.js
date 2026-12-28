// Fallen foliage and small wood sorrel colonies. All blade relief is under
// six millimetres. Folded edges are suggested by colour and vertex normals.
import {Mesh,randomStream} from './pelagia-mesh.js';
const {sin,cos,PI,abs,sqrt,floor}=Math,tau=2*PI;
const tint=(c,k)=>c.map(v=>v*k);
const ochre=[[.99,.61,.138],[.79,.33,.069],[.76,.44,.095],[.61,.211,.058],[.94,.474,.096]];
const umber=[[.4,.19,.058],[.63,.335,.092],[.48,.266,.08],[.53,.353,.086],[.42,.36,.095]];
const cedar=[[.71,.275,.069],[.47,.181,.044],[.60,.34,.11],[.38,.293,.091]];
const green=[[.23,.495,.131],[.35,.583,.12],[.35,.51,.068],[.119,.38,.122]];
const maple=[[-.22,-.13],[-.51,-.06],[-.5,.08],[-.73,.2],[-.36,.15],[-.88,.55],
  [-.65,.48],[-.64,.786],[-.29,.43],[-.34,.78],[-.182,.702],[0,1.13]];
const alder=[[-.187,.132],[-.28,.36],[-.25,.385],[-.318,.53],[-.28,.524],[-.24,.701],[-.18,.757],[0,1]];
const blade=half=>[...half,...half.slice(0,-1).reverse().map(([x,y])=>[-x,y])];
const bigleaf=blade(maple),redAlder=blade(alder);
const fineEdges=new Set([.08,.786,.702,.36,.524,.757]);
const leaflet=[[-.305,.64],[-.22,.91],[-.08,.98],[0,.818],[.111,.985],[.268,.91],[.318,.66]];

export function duff(forest,reduced,surface,bank){
  const mesh=new Mesh(),tri=mesh.indices;
  const random=randomStream(19781371),pick=(a,b)=>a+(b-a)*random(),choose=a=>a[floor(a.length*random())];
  const area=forest.floor;
  const sides=area.map(([x,z],i)=>{
    const [a,b]=area[(i+1)%area.length],length=Math.hypot(a-x,b-z);
    return (u,v)=>((a-x)*(v-z)-(b-z)*(u-x))/length;
  });
  // Carry the drifts just beyond the edge to avoid a rectangular cut line.
  const dry=(x,z)=>bank(x,z)>.12&&sides.every(test=>test(x,z)>-.35);
  function patch(x,z,heading,radius){
    const a=random()*tau,r=radius*random()**.69;
    const u=r*cos(a),v=.47*r*sin(a)+.17*u*sin(8*u+heading);
    return [x+cos(heading)*u-sin(heading)*v,z+sin(heading)*u+cos(heading)*v];
  }
  // Each specimen has its own local coordinates. Sample the actual surface
  // at every vertex, including each side of a forked stick.
  function specimen(x,z,a,length,material,base){
    const dx=cos(a),dz=sin(a);
    return (u,v,c,h=0,lean=0)=>{
      const X=x+length*(u*dx-v*dz),Z=z+length*(u*dz+v*dx);
      const k=mesh.verts.length/10;
      mesh.vertex([X,surface(X,Z)+base+h,Z],[lean*dx,sqrt(1-lean*lean),lean*dz],c,material);
      return k;
    };
  }
  function stroke(p,x,z,u,v,w,c,h=0){
    const width=w/Math.hypot(u-x,v-z),a=(v-z)*width,b=(x-u)*width;
    tri.push(p(x-a,z-b,tint(c,.67),h),p(x+a,z+b,c,h),p(u,v,tint(c,1.09),h));
  }
  function leaf(x,z,a,big){
    const rgb=tint(choose(big?ochre:umber),pick(.68,1.17));
    const p=specimen(x,z,a,big?pick(.116,.235):pick(.062,.164),20,pick(.0024,.0042));
    const shape=big?bigleaf:redAlder,w=pick(.61,1.16),curl=pick(-.12,.12);
    const start=p(0,0,tint(rgb,.65),.00055);
    let prev=start;
    for(const [u,v] of shape){
      const shade=pick(.68,1.16)+u*.29;
      const length=v*pick(.937,1.069);
      if(reduced&&fineEdges.has(v))continue;
      const edge=p(w*u+curl*v*v,length,tint(rgb,shade),-.0005,Math.sign(u)*.21);
      if(prev!==start)tri.push(start,prev,edge);
      prev=edge;
    }
    stroke(p,curl,-(big?.56:.24),0,.15,.024,tint(rgb,.88),.00074);
    for(const u of big&&!reduced?[-.68,-.41,0,.41,.68]:[0]){
      const v=1-abs(u)*.67;
      stroke(p,0,0,w*u+curl*v*v,v,big?.013:.017,tint(rgb,1.34),.0012);
    }
  }
  function spray(x,z,a){
    const p=specimen(x,z,a,pick(.14,.38),20,pick(.0013,.0032));
    const c=tint(choose(cedar),pick(.62,1.26)),lean=pick(-.12,.12);
    const count=4+floor(5*random());
    stroke(p,0,0,lean,1,.025,c);
    for(let k=0;k<count;k++){
      const t=(k+.4)/(count+1);
      for(const sign of [-1,1]){
        const s=t+sign*.024,span=(.226-.16*t)*pick(.61,1.24);
        stroke(p,lean*s,s,lean*s+sign*span,s+pick(.098,.21),.028,tint(c,pick(.72,1.31)),.00029);
      }
    }
  }
  function sorrel(x,z,a){
    const radius=pick(.047,.101),c=choose(green),base=pick(.0036,.005);
    for(let i=0;i<3;i++){
      const p=specimen(x,z,a+i*tau/3,radius*pick(.79,1.14),21,base);
      const start=p(0,0,tint(c,.4)),w=pick(.89,1.21);
      let prev=start;
      for(const [u,v] of leaflet){
        const b=p(w*u,v,tint(c,.63+.58*v+.38*u),.00048,Math.sign(u)*.28);
        if(prev!==start)tri.push(start,prev,b);
        prev=b;
      }
    }
  }
  // Windrows of leaf litter. Retain the same large leaf landmarks when
  // the software renderer omits the finer needles and plants.
  for(let i=0;i<116;i++){
    const x=pick(0,10),z=pick(0,8),a=pick(0,tau),width=pick(.45,1.54);
    const wet=bank(x,z)<.62,fall=pick(.04,.52);
    for(let j=0;j<10;j++){
      const [u,v]=patch(x,z,a,width),heading=a+pick(-2.7,2.7);
      if(!dry(u,v))continue;
      leaf(u,v,heading,random()<fall*(wet?.53:1));
    }
  }
  for(let i=0;i<(reduced?42:96);i++){
    const x=pick(0,10),z=pick(0,8),a=pick(0,tau),r=pick(.33,.96);
    for(let j=0;j<6;j++){
      const [u,v]=patch(x,z,a,r);
      if(!dry(u,v))continue;
      spray(u,v,a+pick(-1.6,1.6));
      for(let n=0;n<11;n++){
        const [fx,fz]=patch(u,v,a,.36);
        if(!dry(fx,fz))continue;
        const p=specimen(fx,fz,a+pick(-2.4,2.4),pick(.043,.11),20,pick(.0016,.0031));
        stroke(p,0,0,0,1,.038,choose(cedar));
      }
    }
  }
  for(let i=0;i<(reduced?17:43);i++){
    const x=pick(0,10),z=pick(0,8),a=pick(0,tau),r=pick(.31,.74);
    for(let j=0;j<14;j++){
      const [u,v]=patch(x,z,a,r);
      if(dry(u,v))sorrel(u,v,pick(0,tau));
    }
  }
  // Broken sticks collect in loose piles. Two angled segments and
  // a slender fork let the darkest ones double as contact shadows.
  for(let i=0;i<78;i++){
    const x=pick(0,10),z=pick(0,8),a=pick(0,tau);
    for(let j=0;j<3;j++){
      const [u,v]=patch(x,z,a,.72);
      if(!dry(u,v))continue;
      const p=specimen(u,v,a+pick(-1.24,1.24),pick(.19,.52),20,pick(.0021,.0044));
      const d=pick(-.12,.12),e=pick(-.14,.14),f=pick(-.36,.36);
      const c=tint(choose(umber),pick(.47,.91));
      stroke(p,0,0,d,.6,.027,c);
      stroke(p,d*.81,.47,d+e,1,.014,c,.00025);
      stroke(p,d*.81,.47,d+f,pick(.58,.85),.011,c,.0002);
    }
  }
  return mesh.finish();
}
