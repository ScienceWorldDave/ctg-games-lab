// Geometry in metres. Material IDs are also used by the depth pass.
import {cross,unit,diff} from './spatial.js';
const {sin,cos,abs,PI,pow,exp,sqrt,max}=Math,tau=PI*2;
const sq=x=>x*x;
const bell=x=>exp(-x*x);
const norm=v=>Math.hypot(...v)>1e-8?unit(v):[0,1,0];
export function randomStream(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
export class Mesh {
  constructor(reduced=false){this.reduced=reduced;}
  verts=[];indices=[];
  vertex(p,n,c,m){this.verts.push(...p,...n,...c,m);}
  grid(nx,ny,m,c,at,flip=1){
    if(this.reduced){
      nx=Math.min(nx,max(3,Math.round(nx*.36)));
      ny=Math.min(ny,max(2,Math.round(ny*.36)));
    }
    const start=this.verts.length/10,stride=nx+1;
    const points=[];
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)points.push(at(i/nx,j/ny));
    this.chart?.grid(this.part,m,start,nx,ny,points);
    for(let j=0,k=0;j<=ny;j++)for(let i=0;i<=nx;i++,k++){
      const a=diff(points[i<nx?k+1:k],points[i?k-1:k]);
      const b=diff(points[j<ny?k+stride:k],points[j?k-stride:k]);
      const n=norm(flip>0?cross(a,b):cross(b,a));
      this.vertex(points[k],n,typeof c==='function'?c(i/nx,j/ny,points[k]):c,m);
      const h=start+k;
      if(i<nx&&j<ny)this.indices.push(h,h+1,h+stride,h+stride,h+1,h+stride+1);
    }
  }
  oval(p,r,m,c,n=16){
    this.grid(n,n/2,m,c,(u,v)=>{
      const a=u*tau,b=(v-.5)*PI;
      return [p[0]+r[0]*cos(a)*cos(b),p[1]+r[1]*sin(b),p[2]+r[2]*sin(a)*cos(b)];
    },-1);
  }
  tube(path,radius,m,c,n=7){
    const rows=[];let right;
    for(let i=0;i<path.length;i++){
      const d=norm(diff(path[Math.min(path.length-1,i+1)],path[max(0,i-1)]));
      const up=norm(cross(d,right??(abs(d[0])<.9?[1,0,0]:[0,0,1])));
      right=cross(up,d);
      rows.push([up,right]);
    }
    this.grid(n,path.length-1,m,c,(u,v)=>{
      const i=Math.round(v*(path.length-1)),[up,right]=rows[i],r=radius(v);
      return path[i].map((x,k)=>x+r*(cos(tau*u)*right[k]+sin(tau*u)*up[k]));
    });
  }
  finish(){return {vertices:new Float32Array(this.verts),indices:new Uint32Array(this.indices)};}
}

// Cross-sections define the head, pectoral leading edge, flukes and
// the convex free margin. The shader deforms both skins and their normals.
export function manta(reduced=false){
  const g=new Mesh(),ink=[.035,.045,.072],pearl=[.88,.94,.92],lip=[.44,.55,.57];
  const stations=[
    [0,-1.10,1.44,.34],[.11,-1.09,1.32,.32],[.17,-1.04,1.23,.265],
    [.22,-.86,1.11,.197],[.32,-.72,.91,.138],[.48,-.54,.71,.093],
    [.67,-.27,.55,.069],[.82,-.005,.48,.044],[.96,.29,.46,.022],[1,.454,.46,.002]
  ];
  function body(x,t,side){
    const u=abs(x);
    const i=stations.findIndex(k=>u<=k[0])||1;
    const a=stations[i-1],b=stations[i];
    const [,front,back,h]=a.map((v,j)=>v+(b[j]-v)*(u-a[0])/(b[0]-a[0]));
    const z=front+(back-front)*t;
    const y=.095*bell((t-.25)*3)*(1-u)-.045*t+.035*sin(u*PI*2);
    const foil=h*pow(max(0,sin(t*PI)),.47)*(1.45-t);
    return [x*2.86,y+side*foil,z];
  }
  for(const s of [-1,1]){
    g.grid(reduced?56:128,reduced?22:60,s>0?3:4,pearl,(u,v)=>body(2*u-1,.5-.5*cos(v*PI),s),-s);
    // Scooped cephalic lobes curl inward toward the feeding aperture.
    g.grid(reduced?10:32,reduced?10:32,5,(u,v)=>u<.48?pearl:ink,(u,v)=>{
      const a=(-.7+1.33*u+.34*v)*PI;
      const r=(.21-.118*v)*(1-.82*pow(v,8));
      return [s*(.433-.17*v+.07*sin(4*v)+r*cos(a)),.045-.08*v+.14*v*v+r*sin(a),-.846-.79*v-.05*cos(a)];
    });
    g.oval([s*.485,.065,-.914],[.135,.133,.177],5,ink,24);
    g.oval([s*.581,.071,-.969],[.052,.061,.072],6,[.24,.21,.14],20);
    g.oval([s*.613,.072,-.993],[.029,.047,.047],6,[.009,.021,.023],20);
    g.oval([s*.637,.098,-1.008],[.008,.011,.012],6,pearl,12);
    for(let k=0;k<5;k++){
      const path=Array.from({length:19},(_,i)=>{
        const p=body(s*(.036+i*.008),.168+.045*k+.043*sq((i-8)/10),-1);
        p[1]-=.003;
        return p;
      });
      g.tube(path,v=>.002+.016*sin(PI*v),5,ink);
    }
    g.grid(20,8,5,ink,(u,v)=>[s*(.022+.043*(1-v))*sin(u*PI),.07+.33*v*pow(sin(u*PI),1.6),.82+.79*u+.25*v]);
    g.grid(12,10,5,ink,(u,v)=>[s*(.06+.26*u)*(1-.6*v),-.041+.028*sin(v*PI),1.06+.56*v-.34*u]);
  }
  g.oval([0,.048,-1.094],[.402,.105,.064],5,[.006,.012,.024],32);
  for(const s of [-1,1])g.tube(Array.from({length:29},(_,i)=>{
    const x=i/14-1;return [.402*x,.047+s*.105*sqrt(1-x*x),-1.108+.03*x*x];
  }),t=>.026+.017*sin(t*PI),5,s>0?ink:lip,10);
  g.tube(Array.from({length:55},(_,i)=>[0,-.038-.11*sin(i*.09),1.25+i*.052]),v=>.052*sq(1-v)+.007,5,ink,10);
  return g.finish();
}

export function pilchard(){
  const g=new Mesh();
  g.grid(12,14,7,(u,v)=>[v,.4+.6*cos(tau*u),1],(u,v)=>{
    const r=pow(sin(PI*v),.72)*(1-.47*v);
    return [sin(tau*u)*r*.105,cos(tau*u)*r*.174,v*.81-.48];
  });
  for(const s of [-1,1]){
    g.grid(4,5,7,[.85,.78,0],(u,v)=>[0,s*u*(.047+.145*v),.262+.042*u+.127*v+.123*v*u]);
    g.grid(2,3,7,[.45,.66,.6],(u,v)=>[0,s*(.118-.042*v+.06*u*(1-v)),-.17+.39*v+.079*u]);
    g.grid(2,1,7,[.5,.4,0],(u,v)=>[s*(.052+.093*v),-.04*v,-.21+.16*u+.18*v*(1-u)]);
  }
  return g.finish();
}

// A fluted valve with a rolled edge, hinge, and a round pearl centred
// directly on the eye's vertical axis. Its footprint is about 1.2 m.
export function scallop([x,z],reduced=false){
  const g=new Mesh(reduced),ribs=17;
  function valve(u,v,back=false){
    const q=2*u-1,a=q*1.292,groove=.5-.5*cos(tau*ribs*u);
    const edge=1.61-.57*pow(abs(q),1.62)+.048*groove+.014*sin(17*a);
    const r=edge*v;
    const bowl=-1.40+.39*sq((v-.41)/.66)+.046*sin(4*a)*v*v;
    const pleat=(.085*groove+.005*sin(4*tau*ribs*u))*(.17*v+.83*v*v);
    const h=back?bowl-.065-.26*(1-v)+pleat*.67:bowl+pleat;
    return [x+r*sin(a),h,z+.64-r*cos(a)];
  }
  const tint=(u,v)=>[u,v,.5-.5*cos(tau*ribs*u)];
  g.grid(306,66,9,tint,valve);
  g.grid(204,12,9,tint,(u,v)=>valve(u,v,true),-1);
  g.grid(306,5,9,u=>tint(u,1),(u,v)=>{
    const top=valve(u,1),bottom=valve(u,1,true);
    return [top[0],top[1]*(1-v)+bottom[1]*v,top[2]];
  });
  for(const side of [0,1]){
    g.grid(64,2,9,u=>tint(side,u),(u,v)=>{
      const a=valve(side,u),b=valve(side,u,true);
      return [a[0],a[1]*(1-v)+b[1]*v,a[2]];
    });
    g.oval([x+(side-.5)*.43,-1.36,z+.634],[.29,.104,.133],9,[side,.89,.8]);
  }
  for(let i=0;i<ribs;i++){
    const p=valve((i+.5)/ribs,.945);
    g.oval(p,[.022,.016,.022],11,[i/ribs,0,0],10);
  }
  g.oval([x,-1.143,z],[.234,.234,.234],10,[1,1,1],72);
  return g.finish();
}

export function sandHeight(a,b){
  return -1.53+.09*sin(a*1.4+b*.42)*cos(b*1.2)+.068*sin(.4*a-.7*b)+.025*sin(5*b+.9*cos(a));
}
export function seabed([x,z],reduced=false){
  const g=new Mesh(reduced);
  g.grid(180,180,0,[1,1,1],(u,v)=>{
    const a=(u-.5)*75,b=(v-.5)*75;
    return [x+a,sandHeight(a,b),z+b];
  },-1);
  return g.finish();
}

// Reef patches are independent batches so the asymmetric frusta can reject
// entire shelves, including their corals, before vertex shading.
export function reefs([cx,cz],reduced=false){
  const rng=randomStream(8164),R=(a,b)=>a+(b-a)*rng();
  const choose=a=>a[Math.floor(rng()*a.length)];
  const patches=[];
  // Separate stream for small organisms so changes to the understory do
  // not displace the larger reef landmarks.
  const detail=randomStream(595);
  function nursery(g,p,size,angle,coral){
    const a=angle+detail()*.6-.3;
    const dx=cos(a),dz=sin(a);
    const palette=[[.98,.17,.09],[1,.57,.16],[.68,.078,.22],[.93,.24,.46],[.53,.37,.89]];
    const hue=palette[Math.floor(detail()*5)];
    for(let i=0;i<(coral?42:64);i++){
      const l=detail()*tau,q=.12+.85*detail(),h=size*(1-.52*q)*(.6+.6*detail());
      const x=cos(l)*q,z=sin(l)*q*(coral?.37:1.);
      const phase=detail()*tau,bend=detail()-.5;
      const radius=(.018+.023*detail())*size;
      const shade=.61+detail()*.39;
      // Sample fewer plants in software without changing the random stream.
      if(reduced&&i%6)continue;
      function branch(v,u=0){
        const w=size*x*(.24+.38*v)+bend*h*v*.29+h*.039*sin(5*v+phase)+u;
        const b=size*z*(.31+.29*v)+.09*h*v*v;
        return [p[0]+w*dx-b*dz,p[1]+h*v,p[2]+w*dz+b*dx];
      }
      if(coral){
        const pts=Array.from({length:7},(_,j)=>branch(j/6));
        const col=(u,v)=>hue.map((k,index)=>k*shade*(.59+.53*v)+[.45,.41,.26][index]*pow(v,6));
        g.tube(pts,v=>radius*(1.-.64*v),2,col,5);
        for(let j=0;j<3;j++){
          const v=.25+j*.22,s=(j%2?1:-1)*size*.09;
          g.tube([branch(v),branch(v+.10,s*.72),branch(v+.19,s)],v=>radius*(.48-.28*v),2,col,4);
        }
      }else{
        const color=(u,v)=>[.055+.42*v,.14+.53*v,.096+.15*v].map(k=>k*shade);
        g.grid(1,5,8,color,(u,v)=>branch(v,(u-.5)*size*.069*(1.-pow(v,4))));
      }
    }
  }
  function patch(angle,distance,width,top,rich){
    const g=new Mesh(reduced);
    const x=cx+distance*sin(angle),z=cz-distance*cos(angle);
    const colors=[[.97,.22,.16],[1,.42,.12],[1,.67,.18],[.75,.14,.39],[.95,.45,.29],[.52,.28,.67]];
    function stone(x,y,z,w,h,d,n){
      const phase=R(0,tau),tilt=R(-.26,.26),shade=R(.66,1.14);
      g.grid(n,n/2,1,(u,v)=>[shade,.85+.12*v,.7+.14*v],(u,v)=>{
        const a=u*tau,b=PI*(v-.5);
        const l=cos(a)*cos(b),m=sin(a)*cos(b),k=sin(b);
        const r=1+.16*sin(5*l+phase+3*k)*cos(5*m+2*k)+.086*cos(10*k+7*m+phase)*sin(9*l+5*m)+.047*sin(21*l+13*k+17*m);
        return [x+w*(l*r+k*tilt),y+h*(Math.sign(k)*pow(abs(k),.76)*r+tilt*m),z+d*m*r];
      },-1);
    }
    function fan(p,h,c){
      const a=angle+R(-1,1),tilt=R(-.32,.32);
      const coords=(u,v,w)=>[p[0]+h*(u*cos(a)-w*sin(a)),p[1]+h*v,p[2]+h*(u*sin(a)+w*cos(a)+v*tilt)];
      function twig(u,v,w,dir,len,level){
        const pts=[coords(u,v,w)];
        let t=dir;
        for(let i=0;i<3;i++){
          t+=R(-.26,.26);
          u+=sin(t)*len/3;v+=cos(t)*len/3;w+=R(-.07,.07)*len;
          pts.push(coords(u,v,w));
        }
        const radius=h*(.0065+level**1.7*.0015);
        if(!reduced||level>0)g.tube(pts,q=>radius*(1-.48*q),2,c,4);
        if(!level)return;
        for(const s of [-1,1])twig(u,v,w,t*.76+s*R(.18,.71),len*R(.66,.96),level-1);
      }
      for(let i=-1;i<=1;i++)twig(0,0,0,i*.84,.26,5);
    }
    function plates(p,h){
      const c=choose([[.83,.29,.18],[.87,.46,.16],[.36,.65,.48],[.95,.58,.26],[.56,.27,.55]]);
      for(let i=0;i<7;i++){
        const a=R(0,tau),r=R(.32,.75)*h*(1-i*.067),phase=R(0,8);
        g.grid(26,5,2,(u,v)=>c.map(k=>v>.98?k*.75+.36:k*(.58+.42*v)),(u,v)=>{
          const t=u*tau,rr=v*r*(1+.1*cos(6*t+phase)+.07*sin(11*t));
          return [p[0]+cos(a)*r*.55+cos(t)*rr,p[1]+i*.088*h+rr*(.19+.17*cos(t+phase)+.08*cos(6*t)+.04*sin(11*t)),p[2]+sin(a)*r*.55+sin(t)*rr];
        },-1);
      }
    }
    function sponge(p,h){
      const c=choose(colors);
      for(let i=0;i<9;i++){
        const dx=R(-.31,.31),dz=R(-.31,.31),l=R(.38,1.15),r=R(.038,.108);
        g.grid(12,6,2,(u,v)=>c.map(k=>v>.84?.105*k:v>.62?k+.21:k*(.54+v)),(u,v)=>{
          const j=Math.round(v*6),f=[0,.36,.72,.96,1,.96,.47][j],b=r*[.72,.98,1.15,.97,.86,.69,.49][j],t=u*tau;
          return [p[0]+h*(dx*(f+.45)+cos(t)*b),p[1]+h*(l*f+.015*sin(3*t)*f),p[2]+h*(dz*(f+.45)+sin(t)*b)];
        },-1);
      }
    }
    const base=-2.2;
    if(rich){
      for(let i=0;i<6;i++){
        const a=angle+detail()*2.78-1.39,r=width*(1.1+.39*detail());
        const px=x-r*sin(a),pz=z+r*cos(a);
        const size=(.24+.58*detail())*Math.min(1.,width);
        nursery(g,[px,-1.61,pz],size,a,i%3===0);
      }
      nursery(g,[x,top-.19,z],.64,angle,true);
    }
    stone(x,(base+top)/2,z,width,(top-base)*.54,width*.86,rich?44:24);
    for(let i=0;i<(rich?16:7);i++){
      const a=angle+R(-1.55,1.55),r=width*R(.52,1.16),w=width*R(.17,.48);
      const px=x-r*sin(a),pz=z+r*cos(a);
      const y=R(-1.33,top-.08)-(r/width-.52)*.47;
      stone(px,(base+y)*.5,pz,w,(y-base)*.54,w*R(.6,1.35),rich?18:10);
      if(rich&&i<11){
        if(i%3===0)nursery(g,[px-.23*sin(a),y-.12,pz+.23*cos(a)],.34+detail()*.45,a,i%2===0);


        const p=[px,y-.09,pz],size=R(.31,.94)*Math.min(1,width*.86);
        if(i%5===0)fan(p,size*1.45,choose(colors));
        else if(i%3===0)sponge(p,size);
        else plates(p,size);
      }
    }
    if(rich){
      fan([x,top-.11,z],R(.7,1.6),choose(colors));
      for(let i=0;i<12;i++){
        const a=R(0,tau),r=R(.8,1.72)*width,w=R(.1,.44);
        stone(x+sin(a)*r,-1.5,z+cos(a)*r,w,w*.73,w*.8,10);
      }
    }
    patches.push({...g.finish(),center:[x,(top+base)/2,z],radius:Math.hypot(width*1.95,(top-base)/2+1.7)});
  }
  for(let i=0;i<26;i++)patch(i*tau/26+R(-.07,.07),R(20,30),R(2,5),R(.1,8.6)*(i<2||i>23?.32:1),false);
  // Swim-through on the western rim. Segments are displaced in the same
  // coordinate system as the wall and floor, including the shadow pass.
  const arch=new Mesh(reduced);
  function archPoint(t,a,r){
    const b=t*PI;
    const x=cx-13.4+.9*sin(2*b)+r*cos(a),y=-2.+(7.35+r*sin(a))*sin(b);
    return [x,y,cz+(6.15+r*sin(a))*cos(b)];
  }
  arch.grid(106,36,1,[.79,.88,.86],(u,v)=>{
    const a=v*tau;
    const r=1.47+.48*cos(u*6.28)+.22*cos(u*51+sin(a*4))+.22*sin(8*a+sin(u*55))+.13*cos(12*a-u*84);
    return archPoint(u,a,r);
  });
  for(let i=0;i<47;i++){
    const t=detail()*.92+.04,a=detail()*tau,r=.53+detail()*.66;
    const p=archPoint(t,a,1.1);
    arch.grid(16,12,1,[.8,.9,.77],(u,v)=>{
      const b=u*tau,c=(v-.5)*PI;
      const xx=sin(b)*cos(c),yy=sin(c),zz=cos(b)*cos(c);
      const d=r*(.75+.23*sin(8*xx+7*yy)*cos(6*zz)+.12*sin(9*xx+11*zz));
      return [p[0]+xx*d,p[1]+yy*d*.82,p[2]+zz*d*1.16];
    });
    if(i%3===0)nursery(arch,[p[0],p[1]+r*.42,p[2]],r,t*3,i%2===0);
  }
  patches.push({...arch.finish(),center:[cx-13,1,cz],radius:11});
  for(const row of [
    [-1.41,13,2.6,-.39],[-.97,11,2.35,4.1],[-.69,9.4,1.47,.7],
    [.65,11.3,2.24,1.9],[.92,13.5,2.87,4.85],[1.22,10.3,1.42,.32],
    [1.91,11,2.1,1.2],[2.38,12,2.45,3.6],[2.72,10.7,1.66,.34],
    [3.48,12,2.5,1.93],[3.95,11.44,1.82,3.38],[4.3,9.65,1.32,.21]
  ])patch(...row,true);
  for(let i=0;i<15;i++){
    // Leave a sightline from the projection eye to the low, folded
    // octopus. Move just the foreground fan colony to the left.
    const a=tau*(i+R(-.31,.31))/15-(i===0?.112:0);
    patch(a,R(6.4,8.4),R(.53,1.22),R(-1.32,-.64),i%3!==1);
  }
  return patches;
}
