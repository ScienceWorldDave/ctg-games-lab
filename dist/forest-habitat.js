// The entire habitat, including the footpaths, lives in one Y-up metric world.
// The light filaments extend well behind the screens, following real buttresses.
import {duff} from './forest-duff.js';
import {Mesh, randomStream} from './pelagia-mesh.js';
const {cos,sin,PI,abs,hypot,min,max,exp,floor}=Math, tau=2*PI;
const mix=(a,b,f)=>a+(b-a)*f;
export const sat=x=>min(1,max(0,x));
const smooth=x=>sat(x)**2*(3-2*sat(x));
const mul=(c,s)=>[c[0]*s,c[1]*s,c[2]*s];
export const creek=z=>5.32+.88*sin(.71*z+.74)+.38*sin(1.27*z-.3)+.042*z;
export const bank=(x,z)=>abs(x-creek(z))-(.49+.18*cos(1.71*z)+.09*sin(4*z));
export function ground(x,z){
  const d=hypot(x-5,z-3.6),u=smooth((d-4)/6);
  const mound=.49*sin(x*.86+cos(z*.61))*sin(.84*z)+.35*cos(z*.57+x*.71)+.23*sin(z*1.97+x*.32);
  const ripple=.017*sin(x*8.3+z)*cos(z*7.2)+.009*sin(x*17.3-z*3.1)*sin(z*13)+.035*cos(z*3.6+x)*sin(x*3.1-z);
  const floor=.004+ripple+u*(.24+mound)+max(0,d-11)*(.17+.095*sin(x*.4+z*.16));
  return mix(-.19+.28*ripple,floor,smooth((bank(x,z)+.38)/.64));
}
export const earth=(x,z)=>max(-.068,ground(x,z));
// Signed distances from the measured projection edges, including the
// angled back wall. A narrow strip outside the seam stays flat as well.
// Lateral shapes and face normals survive the compression, so a visitor
// anywhere on the floor sees the same leaf outline and wood grain.
export function relief(floor){
  const edges=floor.map(([x,z],i)=>{
    const [u,v]=floor[(i+1)%floor.length],len=hypot(u-x,v-z);
    return [(v-z)/len,(x-u)/len,(u*z-x*v)/len];
  });
  function outside(x,z){
    let d=-Infinity;
    for(let i=0;i<edges.length;i++){
      const e=edges[i];d=max(d,e[0]*x+e[1]*z+e[2]);
    }
    return d;
  }
  function bed(x,y,z){
    const d=outside(x,z);
    if(d>=1.2)return y;
    const low=max(-.005,min(.014,y*.018));
    return mix(low,y,smooth((d-.24)/.96));
  }
  // Branches draping in front of a projector would stretch across the
  // floor. Tuck the ends back along their parent tree's outward normal.
  function canopy(x,z){
    let n,far=-Infinity;
    for(const e of edges){
      const d=e[0]*x+e[1]*z+e[2];
      if(d>far){far=d;n=e;}
    }
    return (v,k)=>{
      const d=n[0]*v[k]+n[1]*v[k+2]+n[2];
      if(d>=1.46)return;
      const shift=.46+exp(d-1.46)-d;
      v[k]+=shift*n[0];v[k+2]+=shift*n[1];
    };
  }
  return {outside,bed,canopy,surface:(x,z)=>bed(x,earth(x,z),z)};
}

export const palette=[[.16,1,.83],[.55,.49,1],[1,.47,.18],[.16,.92,1],[.84,.34,1],[.3,1,.77],[.98,.49,.22],[.25,.73,1]];
export function anchors(trees){
  const positions=[[-3.25,9.25],[-4,2.05],[-2.8,-3.68],[1.88,-3.64],[8.63,-3.11],[13.47,2.44],[11.51,10.25],[4.03,11.47]];
  return trees.map((tree,i)=>{
    const [x,z]=positions[i];
    const start=tree.paths[0][0],dx=x-start[0],dz=z-start[1],length=hypot(dx,dz);
    const radius=[.75,.94,1.28,1.08,.89,1.12,.96,1.18][i];
    const y=earth(x,z);
    function axis(v){
      const a=v*.76+i*3.8;
      return [x+.12*(sin(a)-sin(i*3.8))+.04*v*sin(i*2+1),y+v,z+.13*(cos(.8*a)-cos(i*3.04))+.033*v*cos(i*3+1)];
    }
    function trail(t){
      if(t<0){
        const path=tree.paths[0],idx=sat(-t/tree.length)*(path.length-1);
        const a=path[floor(idx)],b=path[min(path.length-1,floor(idx)+1)];
        return a.map((v,j)=>mix(v,b[j],idx%1));
      }
      const f=sat(t/length),s=.24*sin(f*8+i)*sin(f*PI);
      return [start[0]+dx*f+dz*s/length,start[1]+dz*f-dx*s/length];
    }
    function vein(s,arm=0){
      const climb=length-radius*1.42;
      if(s<climb){
        const [a,b]=trail(s);
        return [a,earth(a,b)+.042+.065*smooth((s+tree.length)/tree.length)+.085*smooth(s/climb),b];
      }
      const v=s-climb,a=Math.atan2(-dz,-dx)+.25*sin(v*2.13)+arm*(.6+.28*v)+.08*sin(5*v+i);
      const rad=radius*(1-.027*v+.44*exp(-v*1.11))+.08;
      const p=axis(v);
      const out=[p[0]+rad*cos(a),p[1]+v*.015+.13,p[2]+rad*sin(a)];
      if(v>.92)return out;
      const [u,w]=trail(climb),f=smooth(v/.92);
      return [mix(u,out[0],f),mix(earth(u,w)+.192,out[1],f),mix(w,out[2],f)];
    }
    return {x,z,y,length,radius,axis,trail,vein,climb:length-radius*1.42,index:i};
  });
}

// A spray of flattened, drooping lateral branchlets. Geometry rather than
// camera-facing tree silhouettes keeps each whorl intact at the corners.
function spray(g,start,angle,len,rise,span,rand,near){
  const count=near?13:6,dx=cos(angle),dz=sin(angle),bend=rand()-.5;
  function tip(u,side=0,dip=0){
    const w=bend*len*u*u*.32+side;
    return [start[0]+len*dx*u-dz*w,start[1]+rise*u-.26*len*sin(PI*u)-dip,start[2]+len*dz*u+dx*w];
  }
  const tint=[.08+.08*rand(),.22+.18*rand(),.18+.14*rand()];
  if(near)g.tube(Array.from({length:7},(_,i)=>tip(i/6)),u=>.012+.034*(1-u),1,[.18,.12,.1],4);
  for(let j=0;j<count;j++){
    const f=j/count;
    for(const side of [-1,1]){
      const width=span*(1-.86*f)*(.47+rand()*.61);
      const u=f+.04*rand(),s=width*side,drop=width*(.35+rand()*.62),k=g.verts.length/10;
      const pts=[tip(u),tip(u+.11,s*.72,drop*.42),tip(u+.12,s,drop),tip(u+.17,s*.63,drop*.53),tip(u+.17)];
      for(let l=0;l<5;l++)g.vertex(pts[l],[-dz*.62*side,.76,dx*.62*side],mul(tint,(.56+rand()*.7)*(l===2?1.6:1)),2);
      g.indices.push(k,k+1,k+4,k+4,k+1,k+3,k+1,k+2,k+3);
      if(near)for(let h=0;h<3;h++){
        const r=.29+h*.2;
        const p=tip(u+r*.14,s*r,drop*r*.47);
        const a=g.verts.length/10;
        for(const pt of [p,tip(u+r*.16+.044,s*r,drop*r*.5),tip(u+r*.13-.025,s*(r+.18),drop*(r+.29))])
          g.vertex(pt,[0,.8,0],mul(tint,.8+rand()*.52),2);
        g.indices.push(a,a+1,a+2);
      }
    }
  }
}

export function habitat(forest,flora,reduced=false){
  const features=anchors(forest.trees),chunks=[],lamps=[];
  const terrain=relief(forest.floor),{bed,canopy,surface,outside}=terrain;
  let rand=randomStream(68327);
  const pick=(a,b)=>a+(b-a)*rand();
  function push(mesh,id=-1,tree=null){
    const g=mesh instanceof Mesh?mesh.finish():mesh;
    if(!g.indices.length)return;
    const v=g.vertices;
    for(let k=0;k<v.length;k+=10){
      const m=v[k+9];
      if(tree&&m!==8)tree(v,k);
      else if(m!==20&&m!==21)v[k+1]=bed(v[k],v[k+1],v[k+2]);
    }
    chunks.push({...g,id});
  }
  function path(g,points,width,m,c,n=5){g.tube(points,width,m,c,n);}
  // Irregularly sampled terrain. High density near the actual walking area.
  const coord=t=>5+Math.sign(t)*(11*abs(t)+19*abs(t)**5);
  const land=new Mesh(),n=reduced?132:218;
  land.grid(n,n,0,(u,v,[x,y,z])=>{
    const wet=smooth((bank(x,z)+.23)*2),p=.5+.5*cos(x*3.1+z)*sin(z*4.2+x*2);
    return [.093+.045*p,.12+.17*wet+.078*p,.14+.062*wet];
  },(u,v)=>{const x=coord(2*u-1),z=coord(2*v-1)-1.4;return [x,ground(x,z),z];},-1);
  land.grid(14,196,5,[.1,.29,.34],(u,v)=>{
    const z=v*46-19;
    return [creek(z)+(u-.5)*3.2,-.068,z];
  },-1);
  push(land);
  // Beyond the clearing, trunks overlap in receding, uneven stands.
  for(let i=0;i<(reduced?111:173);i++){
    rand=randomStream(i*7583+72265);
    const a=i*2.39996+rand()*.19,r=10.6+21*rand(),x=5+r*cos(a),z=3.55+r*sin(a);
    if(z<0&&abs(x-5.52)<1.42+(3-z)*.075&&r<23)continue;
    const radius=pick(.19,.69)*(r<17?1:1.23),height=pick(12,28),lean=pick(-1.2,1.2),y=ground(x,z)-.55;
    const g=new Mesh(),tint=mul([.122,.127,.169],pick(.43,1.28));
    g.grid(7,6,9,tint,(u,v)=>{
      const k=radius*(1.1-.7*v+.67*exp(-v*26));
      return [x+sin(u*tau)*k+lean*v,y+v*height,z+cos(u*tau)*k+.17*sin(v*8+a)];
    });
    const base=pick(1.1,7);
    for(let j=0;j<(r>18?5:13);j++){
      const h=base+j*.65;
      spray(g,[x+lean*h/height,y+h,z],j*2.4+a,pick(1.16,3.75),pick(-.49,.52),pick(.55,1.15),rand,false);
    }
    push(g,-1,canopy(x,z));
  }
  // Hemlock saplings dotted between the monumental trees.
  for(let i=0;i<55;i++){
    rand=randomStream(i*9573+23141);
    const a=pick(0,tau),d=pick(8.2,19),x=5+d*cos(a),z=3.6+d*sin(a);
    if(z<0&&abs(x-5.15)<2.12)continue;
    const y=ground(x,z),height=pick(1.7,6.9),g=new Mesh();
    path(g,[[x,y-.19,z],[x,y+height,z]],v=>.069*(1-v)+.007,1,[.18,.13,.13],5);
    for(let j=0;j<15;j++){
      const h=(j+.8)/16;
      spray(g,[x,y+height*h,z],j*2.41+a,(1.17-h)*height*pick(.18,.34),h*.29-.11,.26*height*(1.1-h),rand,false);
    }
    push(g,-1,canopy(x,z));
  }
  for(const feature of features){
    const {x,y,z,radius:R,axis,vein,trail,climb,index:id}=feature,tree=forest.trees[id];
    rand=randomStream(9872+id*1497);
    const g=new Mesh(),H=19+rand()*8;
    const sides=reduced?31:53;
    // Taper, fluting, buttresses and the occasional bark strip.
    g.grid(sides,reduced?32:52,1,(u,v)=>{
      const f=.83+.21*cos(tau*7*u+id+v*4)+rand()*.27;
      return mul([.25,.17,.185],f);
    },(u,v)=>{
      const h=v*H-.64,p=axis(h),a=u*tau;
      const r=R*(1-.024*h+.51*exp(-max(0,h)*1.32)*(.67+.32*cos(a*7+id+h*.4))+.057*sin(a*13+h*.76)+.04*sin(a*9-h*.63+id));
      return [p[0]+sin(a)*r,p[1],p[2]+cos(a)*r];
    });
    for(let k=0;k<13;k++){
      const a=k*2.4+id,run=pick(1.7,3.62)*R,pts=[];
      for(let i=0;i<=9;i++){
        const t=i/9,r=R*.67+run*t,b=a+.13*sin(t*6+id+k);
        const u=x+r*cos(b),w=z+r*sin(b);
        pts.push([u,mix(y+1.3,earth(u,w)-.032,smooth(t*3))+R*.13*(1-t),w]);
      }
      path(g,pts,v=>R*(.31*(1-v)**1.4+.022),8,[.22,.145,.13],7);
    }
    // Long strips of deeply grooved bark taper to the trunk at both ends.
    for(let k=0;k<51;k++){
      const a=k*2.4+id,h0=pick(0,2.2),h1=pick(3.5,9),offset=pick(.012,.092);
      const pts=Array.from({length:12},(_,i)=>{
        const v=i/11,h=mix(h0,h1,v),p=axis(h),b=a+.053*cos(2*h+k);
        const r=R*(1-.024*h+.51*exp(-h*1.32)*(.67+.32*cos(b*7+id+h*.4))+.057*sin(b*13+h*.76)+.04*sin(b*9-h*.63+id));
        return [p[0]+r*sin(b),p[1],p[2]+r*cos(b)];
      });
      path(g,pts,u=>.003+offset*sin(u*PI),1,k%5?[.17,.13,.145]:[.17,.26,.196],4);
    }
    for(let j=0;j<23;j++){
      rand=randomStream(8421+id*18991+j*9927);
      const h=3.42+rand()*.95+j*.47,a=2.4*j+id*.83,q=axis(h),len=R+pick(1.23,3.15);
      const tip=u=>[q[0]+u*len*cos(a),q[1]+u*(.42+.3*sin(a*4))-.39*sin(u*PI),q[2]+u*len*sin(a)];
      path(g,Array.from({length:9},(_,i)=>tip(i/8)),u=>.021+.17*(1-u)**1.5,1,[.18,.13,.14],6);
      for(let k=0;k<(reduced?4:6);k++){
        const t=.36+.6*rand(),s=k%2?1:-1;
        spray(g,tip(t),a+s*pick(.31,1.28),pick(.64,1.92),pick(-.33,.22),pick(.27,.71),rand,j<5);
      }
      // Drapes of old man's beard, with bright dew on occasional tips.
      if(j<7)for(let k=0;k<17;k++){
        const p=tip(pick(.29,.97)),a0=pick(.19,1.5),w=pick(.009,.05);
        g.grid(1,6,6,(u,v)=>mul([.29,.5,.35],.55+.62*v),(u,v)=>[
          p[0]+.081*sin(v*6+k)+u*w*(1-v),p[1]-a0*v,p[2]+.063*cos(v*4+k)+u*w*.8
        ]);
        if(k%6===1)g.oval([p[0]+.081*sin(6+k),p[1]-a0,p[2]+.063*cos(4+k)],[.016,.035,.016],19,palette[id],6);
      }
    }
    rand=randomStream(9642+id*29191);
    // Small tiers of luminous bracket fungi spiralling up the bark.
    for(let j=0;j<5;j++){
      const a0=Math.atan2(3.6-z,5-x)+pick(-1.18,1.18),h0=pick(.68,3.45);
      for(let k=0;k<6;k++){
        const a=a0+.21*sin(k*1.2)+k*.08,h=h0+k*.133,q=axis(h),r=R*(1-.024*h+.34*exp(-h*1.25));
        const size=pick(.13,.39)*(1-.06*k);
        g.grid(9,4,18,(u,v)=>mul(k%4?palette[id]:[.97,.63,.32],.32+.8*v**5),(u,v)=>{
          const b=(u-.5)*3.7+a;
          return [q[0]+r*cos(a)+v*size*cos(b),q[1]+size*(.4*sin(PI*v)-.17*v+.034*sin(u*17)),q[2]+r*sin(a)+v*size*sin(b)];
        });
      }
    }
    push(g,id,canopy(x,z));
    const roots=new Mesh();
    // A living root is solid wood, overlaid with a branching veil of hyphae.
    const main=Array.from({length:97},(_,i)=>{
      const s=-tree.length+(tree.length+climb)*i/96,[a,b]=trail(s);
      return [a,earth(a,b)+.003+.024*i/96,b];
    });
    path(roots,main,u=>(.011+.128*u**1.37)*(1+.15*sin(27*u+id)+.064*cos(68*u+id)),8,
      (a,u)=>mul([.25,.165,.126],.86+.24*sin(6*tau*a+u*20)+.13*cos(4*tau*a+u*55)),12);
    for(let j=1;j<tree.paths.length;j++){
      const line=tree.paths[j].map(([u,v])=>[u,earth(u,v)+.033,v]);
      path(roots,line,v=>.052*(1-v)+.009,8,[.27,.2,.16],6);
      path(roots,line.map(([x,y,z],k)=>[x,y+.054*(1-k/line.length)+.005,z]),v=>.012*(1-v)+.004,7,palette[id],4);
    }
    for(let j=-2;j<=2;j++){
      const pts=[];
      for(let k=0;k<=161;k++){
        const s=-tree.length+(tree.length+climb+6.77)*k/161,p=vein(s,j*.5);
        if(s<climb){p[0]+=.027*j*sin(s*5+j);p[2]+=.025*j*cos(s*6+j);p[1]+=.006*j;}
        pts.push(p);
      }
      path(roots,pts,t=>(j===0?.026:.011)*(.23+.94*sin(PI*t)),7,mul(palette[id],j===0?.94:.53),4);
    }
    push(roots,id);
  }
  // Group the vegetation into colonies. Close colonies never block the
  // main sightline to the animal at the far bank.
  rand=randomStream(81842);
  const props=[];
  function place(kind,x,z,size,id=-1,tint=0){
    if(bank(x,z)<.08)return;
    const y=ground(x,z)-.014,angle=pick(0,tau);
    // Low rosettes fit the walking surface. Taller groups sit on the
    // banks behind the screens, clear of the physical wall edges.
    size*=mix(kind==='fern'?.7:.88,1,smooth((outside(x,z)-.16)/1.1));
    if(kind==='lanterns')lamps.push([x,y+.16*size,z,size,tint,id]);
    props.push({kind,x,z,y,size,id,tint,angle});
  }
  for(const [i,f] of forest.ferns.entries()){
    const [x,z]=f.p;
    place('fern',x,z,.58,i+8);
    place('lanterns',x+.23,z-.09,.78,i+8,i%4);
  }
  for(const [x,z,size,id] of [[2.58,-1.21,1.32,3],[7.96,-1.26,1.47,4],[3.17,-2.34,1.09,3],[7.52,-2.32,1,4],[2.91,1.78,.79,3],[6.31,1.71,.8,4],[4.51,.36,.66,3],[1.1,3.71,1,1],[8.78,3.11,1,5],[6,6.68,1,7]]){
    place('fern',x,z,size,id);place('lanterns',x+.19,z+.19,size*1.28,id,id%4);
  }
  for(let i=0;i<93;i++){
    rand=randomStream(293199+i*6199);
    const a=pick(0,tau),d=pick(3.15,11.32),x=5+d*cos(a),z=3.6+d*sin(a);
    if(bank(x,z)<.22||z<.7&&abs(x-5.34)<1.85)continue;
    const id=features.reduce((a,b)=>hypot(b.x-x,b.z-z)<hypot(a.x-x,a.z-z)?b:a).index;

    const size=pick(.55,1.57);
    if(i%3!==2)place('fern',x,z,size,id);
    if(i%2===0)place('lanterns',x+.36,z+.33,size*pick(1,1.89),id,i%4);
    if(i%3===0)place('trillium',x-.31,z+.35,size,id);
    for(let j=0;j<(reduced?1:3);j++)place('sorrel',x+pick(-.63,.63),z+pick(-.53,.53),size,id);
  }
  // The foreground is an invitation to look down into the miniature world.
  for(const [x,z,size,tint] of [[3.84,1.15,1.91,2],[6.78,1.28,1.9,1],[4.02,1.61,.91,2],[3.57,-1.07,1.5,0],[6.6,.15,1.2,2],[5.48,-2.36,1.05,2]]){
    place('lanterns',x,z,size,x<5?3:4,tint);
    place('sorrel',x-.11,z+.16,size*.51);
  }
  const shapes={};
  for(const {kind,x,z,y,size,id,tint,angle} of props){
    const key=kind+floor(10000*abs(sin(x+z)))%4;
    const mesh=shapes[key]??=flora[kind](732626+Number(key.at(-1))*7656,reduced);
    const v=mesh.vertices.slice(),co=cos(angle)*size,si=sin(angle)*size;
    for(let k=0;k<v.length;k+=10){
      const a=v[k],b=v[k+2],nx=v[k+3],nz=v[k+5];
      v[k]=x+a*co-b*si;v[k+1]=y+v[k+1]*size;v[k+2]=z+a*si+b*co;
      v[k+3]=(nx*co-nz*si)/size;v[k+5]=(nx*si+nz*co)/size;
      if(v[k+9]>=13&&v[k+9]<=15){
        const r=v[k+6],g=v[k+7],b=v[k+8];
        if(tint===1){v[k+6]=.57*b+.2*r;v[k+7]=.43*g+.21*r;v[k+8]=g;}
        if(tint===2){v[k+6]=g;v[k+7]=.48*g+.32*r;v[k+8]=.16*b+.22*r;}
      }
    }
    push({vertices:v,indices:mesh.indices},id);
  }
  // Creek stones, mossy hummocks, sedges and luminous sporophytes.
  for(let patch=0;patch<33;patch++){
    const g=new Mesh();
    for(let i=0;i<22;i++){
      rand=randomStream(232029+patch*234369+i*31873);
      let x=pick(-5,15),z=pick(-6,14);
      if(i<9){z=pick(-7.5,11);x=creek(z)+(rand()>.5?1:-1)*pick(.29,1.12);}
      const y=ground(x,z),r=pick(.04,.26)*(i<9?.64:1.62),color=rand();
      const block=forest.trees.some(t=>t.paths[0].some(([a,b])=>(a-x)**2+(b-z)**2<(r+.07)**2));
      if(!block&&(i<9||bank(x,z)>.38))g.oval([x,y-.04,z],[r,r*pick(.42,.93),r*pick(.6,1.35)],4,(u,v)=>v>.58&&i>=9?mul([.21,.36,.16],.55+color*.75):[.14+color*.11,.17+color*.13,.23+color*.11],reduced?6:10);
      if(bank(x,z)<.03)continue;
      for(let k=0;k<(reduced?9:24);k++){
        const a=rand()*tau,u=x+pick(-.39,.39),w=z+pick(-.39,.39),b=ground(u,w),h=pick(.04,.32),l=g.verts.length/10;
        const tip=[u+cos(a)*h*.64,b+h,w+sin(a)*h*.64];
        if(bank(u,w)<-.07||bank(tip[0],tip[2])<-.13)continue;
        g.vertex([u-.014,b-.051,w],[0,1,0],[.06,.12,.13],3);
        g.vertex([u+.016,b-.051,w+.022],[0,1,0],[.06,.16,.12],3);
        g.vertex(tip,[0,1,0],mul([.27,.59,.31],pick(.6,1.2)),3);
        g.indices.push(l,l+1,l+2);
        if(k===0&&i%3===0)g.oval(tip,[.018,.031,.018],19,i%2?[1,.68,.2]:[.13,1,.87],6);
      }
    }
    push(g);
  }
  // Wet, rounded gravel banks meet the water. Keep the pebbles low
  // enough for trickles of reflected sky to be visible between them.
  const gravel=new Mesh();
  rand=randomStream(1140685);
  for(let i=0;i<(reduced?236:470);i++){
    const z=pick(-2,9),side=rand()<.5?-1:1;
    const x=creek(z)+side*(.49+.18*cos(1.71*z)+.09*sin(4*z)+pick(-.275,.104));
    const r=pick(.017,.089),v=pick(.13,.43),ochre=rand()*.08;
    gravel.oval([x,earth(x,z)-r*.24,z],[r,r*.69,pick(.62,1.41)*r],4,[v+ochre,v+.014,v*.91],reduced?6:8);
  }
  push(gravel);
  push(duff(forest,reduced,surface,bank));
  return {chunks,features,lamps,...terrain};
}
