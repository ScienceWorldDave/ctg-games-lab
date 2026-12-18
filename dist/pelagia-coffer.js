// All models share the reef vertex layout. Build topology once and articulate
// it in metres, once per frame for all five cameras and the shadow pass.
import {Mesh,randomStream} from './pelagia-mesh.js';
import {treasureSite,treasurePose,impact} from './pelagia-treasure.js';
import {clamp} from './game.js';
const {sin,cos,PI,sqrt,abs}=Math,tau=2*PI;
const gold=[.98,.61,.19],bronze=[.62,.32,.11],iron=[.12,.19,.19],black=[.029,.018,.032];
const oak=[.53,.245,.12],red=[.93,.25,.14],coral=[1,.46,.25],ivory=[1,.86,.55];
const mix=(a,b,k)=>a+(b-a)*k;
const lerp=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k));
function box(g,p,dimensions,material,color){
  for(let i=0;i<3;i++)for(const side of [-1,1]){
    const j=(i+1)%3,k=(i+2)%3;
    g.grid(1,1,material,color,(u,v)=>{
      const q=p.slice();
      q[i]+=side*dimensions[i]/2;q[j]+=(u-.5)*dimensions[j];q[k]+=(v-.5)*dimensions[k];
      return q;
    },side);
  }
}
const ring=(g,p,r,w,m,c,n=20)=>g.tube(Array.from({length:n+1},(_,i)=>
  [p[0]+r*cos(i*tau/n),p[1]+r*sin(i*tau/n),p[2]]),()=>w,m,c,6);

function chest(){
  const g=new Mesh();
  box(g,[0,.18,0],[2.78,.26,1.46],12,[.21,.093,.04]);
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const tint=oak.map(v=>v*(.91+.12*sin(j*8+side)));
      box(g,[0,.209+j*.257,side*.705],[2.78,.244,.098],12,tint);
      box(g,[side*1.35,.209+j*.257,0],[.1,.244,1.34],12,tint);
    }
    for(const y of [.145,1.061]){
      box(g,[0,y,side*.769],[2.86,.13,.068],14,iron);
      box(g,[side*1.422,y,0],[.066,.13,1.6],14,iron);
      box(g,[0,y+.054,side*.808],[2.86,.035,.033],13,gold);
      box(g,[side*1.46,y+.054,0],[.026,.035,1.6],13,gold);
    }
    for(const x of [-1.337,-.837,.837,1.337]){
      box(g,[x,.615,side*.81],[.132,1.07,.071],13,bronze);
      box(g,[x,.615,side*.85],[.074,1.06,.018],13,gold);
      for(const y of [.19,.61,1.04])g.oval([x,y,side*.865],[.042,.042,.031],13,ivory,8);
    }
    for(const z of [-.7,.7])box(g,[side*1.412,.57,z],[.082,1.09,.147],13,bronze);
    const handle=Array.from({length:19},(_,i)=>[side*(1.46+.15*sin(PI*i/18)),.71-.28*sin(PI*i/18),.31*cos(PI*i/18)]);
    g.tube(handle,()=>.055,13,gold);
    for(const z of [-.31,.31])g.oval([side*1.461,.71,z],[.053,.121,.12],13,bronze,10);
  }
  // Raised escutcheon and keyhole.
  box(g,[0,.755,.835],[.45,.55,.09],13,bronze);
  ring(g,[0,.756,.9],.193,.027,13,gold);
  g.oval([0,.79,.904],[.069,.069,.022],14,black,12);
  box(g,[0,.692,.908],[.079,.124,.023],14,black);
  for(const x of [-.18,.18])for(const y of [.52,.99])g.oval([x,y,.89],[.027,.027,.02],13,ivory,8);
  // A dark lining and a scatter of coins along the lip.
  box(g,[0,.748,0],[2.61,.055,1.31],14,[.095,.037,.073]);
  const rng=randomStream(41);
  for(let j=0;j<38;j++){
    const x=(rng()-.5)*2.33;
    g.oval([x,.794+.19*rng(),.33+.24*rng()],[.108,.043,.097],13,j%2?gold:bronze,8);
  }
  return g.finish();
}

// Hinge at (0,1.15,-.76), positive local Z points at the viewer.
function lid(){
  const g=new Mesh();
  const arc=(x,t,r=0)=>[x,(.72+r)*sin(t),.76-(.78+r)*cos(t)];
  for(let i=0;i<12;i++){
    const tint=oak.map(v=>v*(1+.19*cos(i*5)));
    g.grid(1,4,12,tint,(u,v)=>arc((u-.5)*2.81,PI*(i+v)/12));
    g.grid(1,1,14,iron,(u,v)=>arc((u-.5)*2.82,PI*i/12,-.012+v*.018));
  }
  for(const x of [-1.41,1.41]){
    g.grid(28,1,12,oak,(u,v)=>[x,.72*sin(PI*u)*v,.76-.78*cos(PI*u)]);
    box(g,[x,0,.76],[.09,.087,1.6],13,gold);
  }
  for(const x of [-1.337,-.837,.837,1.337]){
    for(const [w,r,m,c] of [[.185,.012,14,iron],[.127,.026,13,gold],[.079,.035,13,bronze]]){
      g.grid(1,36,m,c,(u,v)=>arc(x+(u-.5)*w,v*PI,r));
    }
    for(let j=1;j<=7;j++)g.oval(arc(x,j*PI/8,.047),[.039,.039,.039],13,gold,8);
  }
  box(g,[0,.039,1.554],[2.88,.112,.071],13,gold);
  box(g,[0,.021,.012],[2.88,.105,.071],13,bronze);
  box(g,[0,.046,1.61],[.236,.34,.061],13,bronze);
  ring(g,[0,.132,1.661],.081,.021,13,gold,14);
  // An eight-pointed compass rose inset in the crown.
  for(let j=0;j<16;j++)g.grid(1,4,13,j%2?gold:bronze,(u,v)=>{
    const a=j*PI/8,b=a+PI/8;
    const radius=i=>i%2?.12:i%4?.25:.4;
    const x=mix(cos(a)*radius(j),cos(b)*radius(j+1),u);
    const z=mix(sin(a)*radius(j),sin(b)*radius(j+1),u);
    return arc(v*x,PI*.5+v*z*1.2,.027);
  });
  return g.finish();
}

function mantle(){
  const g=new Mesh();
  g.grid(44,26,15,(u,v)=>lerp(coral,[.78,.071,.115],v),(u,v)=>{
    const a=u*tau,b=PI*(v-.5),r=cos(b)*(.94+.11*sin(b))*(1+.012*sin(7*a)*cos(5*b));
    return [.595*r*cos(a),.24+.669*sin(b),.492*r*sin(a)-.14*sin(b)];
  },-1);
  g.oval([0,-.046,.069],[.549,.377,.465],15,red,32);
  const rng=randomStream(88);
  for(let j=0;j<33;j++){
    const a=tau*rng(),b=.18+rng()*1.23,k=.017+rng()*.047;
    const r=cos(b)*(.94+.11*sin(b));
    g.oval([.586*r*cos(a),.24+.66*sin(b),.489*r*sin(a)-.14*sin(b)],[k,k*.78,k],15,j%2?coral:red,8);
  }
  for(const s of [-1,1]){
    g.oval([s*.294,.073,.371],[.264,.245,.181],15,red,24);
    const brow=Array.from({length:13},(_,i)=>[s*(.068+.473*i/12),.115+.145*i/12+.038*sin(i*PI/12),.571-.088*(i/12)**2]);
    g.tube(brow,v=>.018+.066*sin(PI*v)**.6,15,[.81,.125,.081],10);
    for(let j=0;j<3;j++)g.oval([s*(.317+j*.056),-.138+.019*j,.464-j*.049],[.023,.017,.014],15,coral,8);
  }
  g.tube(Array.from({length:15},(_,i)=>{const x=i/7-1;return [x*.124,-.131-x*x*.048,.532-.018*x*x];}),()=>.013,14,[.24,.033,.028]);
  return g.finish();
}
function eye(){
  const g=new Mesh();
  g.oval([0,0,0],[.183,.154,.085],16,ivory,24);
  g.oval([0,0,.057],[.127,.12,.048],16,[1,.49,.05],20);
  g.oval([0,0,.101],[.104,.047,.021],14,black,16);
  g.oval([-.053,.036,.123],[.025,.021,.01],16,[1,1,1],10);
  return g.finish();
}
function arm(){
  const g=new Mesh();
  g.grid(10,32,15,(u,v)=>lerp(red,coral,v*.69),(u,v)=>{
    const r=.016+.134*(1-v)**1.13;
    return [r*cos(tau*u),v,r*sin(tau*u)];
  });
  for(let j=0;j<12;j++){
    const v=.14+.066*j,r=.016+.134*(1-v)**1.13;
    g.oval([r*(j%2?.24:-.24),v,r*.91],[.43*r,.018,.29*r],20,[1,.72,.48],8);
  }
  return g.finish();
}
function flounder(){
  const g=new Mesh();
  const span=v=>.38*(sin(PI*v)**.69)*(1.18-.4*v);
  const tint=(u,v)=>lerp([.36,.32,.21],[.74,.65,.42],.4+.25*sin(23*v+sin(tau*u)*13)+.25*cos(7*tau*u-26*v));
  g.grid(36,34,17,tint,(u,v)=>[span(v)*cos(tau*u),.113*sin(PI*v)*sin(tau*u),v*1.18-.65]);
  for(const s of [-1,1]){
    g.grid(4,80,17,(u,v)=>lerp([.38,.32,.21],[.79,.69,.42],u*(.8+.19*cos(40*PI*v))),(u,v)=>{
      const t=.071+.86*v;
      return [s*(span(t)+u*.117*sin(PI*v)*(.93+.07*cos(40*PI*v))),.018*u*sin(v*15),t*1.18-.65+u*.06];
    });
    const x=.068*s+.051;
    g.oval([x,.093,-.429],[.069,.068,.082],17,[.56,.5,.32],14);
    g.oval([x,.147,-.439],[.051,.04,.05],16,[.95,.73,.15],12);
    g.oval([x,.18,-.443],[.032,.015,.028],14,black,10);
    g.oval([x-.012,.196,-.445],[.01,.006,.01],16,[1,1,1],8);
  }
  g.grid(28,5,17,(u,v)=>lerp(oak,ivory,.24+.22*sin(31*u)+.28*v),(u,v)=>[(u-.5)*(.133+.28*v),.011*sin(13*u),.39+v*(.31-.18*(u-.5)**2)]);
  for(const [x,z] of [[-.21,-.19],[.215,-.14],[-.12,.17],[.14,.16],[.02,-.035]]){
    const v=(z+.65)/1.18;
    const y=.113*sin(PI*v)*sqrt(1-(x/span(v))**2);
    g.oval([x,y,z],[.065,.014,.059],17,[.74,.62,.36],12);
    g.oval([x,y+.01,z],[.043,.012,.038],17,[.225,.20,.139],10);
  }
  return g.finish();
}

function bead(m,c){
  const g=new Mesh();g.oval([0,0,0],[1,1,1],m,c,8);return g.finish();
}
function limbs(index,pose){
  const {time,rise,reach,lid}=pose,side=index%2?1:-1,layer=index>>1;
  const grip=index===1,stretch=grip?reach:0;
  const start=[side*(.22+layer*.061),.75+.68*rise,.21-layer*.153];
  // The end of the leading arm cups the brass rail. While closing, its
  // target follows the actual hinge, not an independently timed gesture.
  const lip=[.96,1.15+1.57*sin(lid),-.76+1.57*cos(lid)];
  const a=lerp([side*(.38+.24*layer),1.13+.27*rise,.45-layer*.33],[.95,1.32+.55*rise,.38],stretch);
  const b=lerp([side*(.46+.2*layer),1.18+.26*rise,.96-layer*.38],[1.24,lip[1]+.57,lip[2]+.25],stretch);
  const end=lerp([side*(.43+.206*layer),1.22,.94-layer*.41],lip,stretch);
  const points=[];
  for(let j=0;j<=48;j++){
    const v=j/48,u=1-v;
    const p=start.map((x,k)=>x*u**3+3*v*u*(u*a[k]+v*b[k])+end[k]*v**3);
    const arc=clamp((v-.53)/.47),curl=arc*(4.8+.4*sin(time*2+index));
    const wiggle=.077*sin(v*7-time*2.1+index)*sin(PI*v);
    p[0]+=side*((1-stretch)*(.195+.035*layer)*(1-cos(curl))+wiggle);
    p[1]-=(1-stretch)*(.137*sin(curl)+.44*arc-.092*sin(time*2.8+index)*v);
    p[2]+=.12*arc*(1-stretch);
    // Clear the rim before draping the tips outside the chest.
    const unfurl=clamp((rise-.59)/.41);
    const tuck=(1-stretch)*(1-unfurl);
    p[2]*=1-.68*tuck;
    p[1]=mix(p[1],.76+(p[1]-.76)*rise+.34*sin(PI*unfurl)*arc,1-stretch);
    points.push(p);
  }
  // Parallel transport a frame along the arm, keeping the rows of cups
  // on its underside through the bend and curl.
  const frames=[];
  let nx=1,ny=0,nz=0;
  for(let i=0;i<=48;i++){
    const p=points[Math.max(0,i-1)],q=points[Math.min(48,i+1)];
    let x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
    const k=1/(Math.hypot(x,y,z)||1);x*=k;y*=k;z*=k;
    const dot=nx*x+ny*y+nz*z;
    nx-=x*dot;ny-=y*dot;nz-=z*dot;
    const scale=1/(Math.hypot(nx,ny,nz)||1);nx*=scale;ny*=scale;nz*=scale;
    frames.push([nx,ny,nz,x,y,z,ny*z-nz*y,nz*x-nx*z,nx*y-ny*x,...points[i]]);
  }
  return frames;
}

export function cofferRig(room){
  const site=treasureSite(room),rng=randomStream(743);
  const base=chest(),top=lid(),head=mantle(),iris=eye(),leg=arm(),flat=flounder();
  const air=bead(18,[.64,.95,1]),sand=bead(19,[.81,.67,.49]);
  const particles=Array.from({length:50},()=>[rng(),rng(),rng(),rng()]);
  const parts=[base,top,head,iris,iris,flat,...Array(8).fill(leg),...Array(100).fill(air)];
  const vertices=new Float32Array(parts.reduce((n,p)=>n+p.vertices.length,0));
  const indices=new Uint32Array(parts.reduce((n,p)=>n+p.indices.length,0));
  const C=cos(site.yaw),S=sin(site.yaw);
  let cursor,count;
  // Append to a single dynamic batch. Avoid uploading hidden models.
  function add(mesh,p,angle=0,size=1,options={}){
    const {limb,fish,sy=1,sz=1,origin=0,roll=0}=options;
    const v=mesh.vertices,ids=mesh.indices,start=cursor/10;
    const c=cos(angle),s=sin(angle),cc=cos(roll),ss=sin(roll);
    const ca=fish?cos(fish.yaw):C,sa=fish?-sin(fish.yaw):S;
    for(let i=0;i<ids.length;i++)indices[count++]=start+ids[i];
    for(let i=0;i<v.length;i+=10){
      let x=v[i],y=v[i+1]*sy,z=v[i+2]*sz+origin,nx=v[i+3],ny=v[i+4],nz=v[i+5];
      if(limb){
        const t=clamp(y)*48,j=Math.min(47,Math.floor(t)),u=t-j;
        const a=limb[j],b=limb[j+1];
        const X=mix(a[9],b[9],u)+a[0]*x+a[6]*z;
        y=mix(a[10],b[10],u)+a[1]*x+a[7]*z;
        z=mix(a[11],b[11],u)+a[2]*x+a[8]*z;x=X;
        const N=a[0]*nx+a[3]*ny+a[6]*nz;
        ny=a[1]*nx+a[4]*ny+a[7]*nz;
        nz=a[2]*nx+a[5]*v[i+4]+a[8]*nz;nx=N;
      }
      if(fish){
        const q=clamp((z+.51)/1.18);
        y+=fish.power*(.21*q*q*sin(24*fish.time-6*q)+.047*sin(35*fish.time-9*z)*abs(x));
        const X=x*cc-y*ss,N=nx*cc-ny*ss;
        y=x*ss+y*cc;x=X;ny=nx*ss+ny*cc;nx=N;
      }
      const Y=c*y-s*z,Z=s*y+c*z,N=c*ny-s*nz;
      nz=s*ny+c*nz;
      x=x*size+p[0];y=Y*size+p[1];z=Z*size+p[2];
      vertices[cursor++]=fish?fish.p[0]+ca*x+sa*z:site.anchor[0]+ca*x+sa*z;
      vertices[cursor++]=y+(fish?fish.p[1]:site.anchor[1]);
      vertices[cursor++]=(fish?fish.p[2]:site.anchor[2])+ca*z-sa*x;
      vertices[cursor++]=ca*nx+sa*nz;vertices[cursor++]=N;vertices[cursor++]=ca*nz-sa*nx;
      for(let k=6;k<10;k++)vertices[cursor++]=v[i+k];
    }
  }
  function mote(mesh,point,r){
    const [a,b,c]=site.anchor,x=point[0]-a,z=point[2]-c;
    add(mesh,[C*x-S*z,point[1]-b,C*z+S*x],0,r);
  }
  cursor=count=0;
  add(base,[0,0,0]);
  const baseCursor=cursor,baseCount=count;
  return function build({time,tide}){
    cursor=baseCursor;count=baseCount;
    const pose=treasurePose(site,tide.treasure?.age??-1,time);
    const {lid,rise,reach,blink,age,fish}=pose;
    add(top,[0,1.15,-.76],-lid);
    if(rise>0||reach>0){
      const h=.69+rise*(1.018+.029*sin(time*4)),size=.34+.66*rise;
      const nod=.067*sin(age*4.1)+.12*reach;
      add(head,[0,h,.079],nod,size,{sy:1+.021*sin(time*4)});
      for(const side of [-1,1]){
        const look=clamp((age-4.3)*3);
        add(iris,[size*(side*.284-.026+.065*look),h+size*(.044-.52*sin(nod)+.049*look),.079+size*.511],nod,size,{sy:blink});
      }
      for(let i=0;i<8;i++)add(leg,[0,0,0],0,1,{limb:limbs(i,pose)});
    }
    if(fish.visible){
      fish.time=time;
      add(flat,[0,0,0],fish.pitch,1,{fish,roll:fish.roll});
    }
    for(let i=0;i<particles.length;i++){
      const [a,b,c,d]=particles[i];
      const splash=age-impact-b*.81;
      if(splash>0&&splash<2.9){
        const f=splash/2.9;
        add(air,[(a-.5)*2.66+.16*sin(7*splash+i),1.2+splash*(1.1+d),.3+c*.74],0,(.019+d*.066)*sin(PI*f)**.55);
      }
      const dust=age-(age>10?15.36:0)-b*.52;
      if(age>=0&&dust>0&&dust<1.31){
        const f=dust/1.31,r=(.25+f)*(.21+c*.67);
        const [x,y,z]=site.home;
        mote(sand,[x+r*cos(tau*a),y+.015+.31*d*sin(f*PI),z+r*sin(tau*a)],(.018+.035*c)*sin(f*PI));
      }
      const trail=age-.46*a;
      if(i<24&&trail>=0&&trail<impact){
        const q=treasurePose(site,trail,time).fish.p;
        mote(air,[q[0]+(b-.5)*.41,q[1]+c*.36,q[2]+d*.34],.014+.027*(1-a));
      }
    }
    return {vertices:vertices.subarray(0,cursor),indices:indices.subarray(0,count),capacity:[vertices.byteLength,indices.byteLength],pose};
  };
}
