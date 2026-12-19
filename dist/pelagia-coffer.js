// All models share the reef vertex layout. Build topology once and articulate
// it in metres, once per frame for all five cameras and the shadow pass.
import {arm,mantle,flounder,webbing} from './pelagia-wildlife.js';
import {Mesh,randomStream} from './pelagia-mesh.js';
import {treasureSite,treasurePose,impact} from './pelagia-treasure.js';
import {clamp} from './game.js';
const {sin,cos,PI,abs}=Math,tau=2*PI;
const gold=[.98,.61,.19],bronze=[.62,.32,.11],iron=[.12,.19,.19],black=[.029,.018,.032];
const oak=[.53,.245,.12],ivory=[1,.86,.55];
const mix=(a,b,k)=>a+(b-a)*k;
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

function bead(m,c){
  const g=new Mesh();g.oval([0,0,0],[1,1,1],m,c,m===18?12:8);return g.finish();
}
// A smooth spine per arm, with different lengths, reach and curl planes.
// The leading tip tracks the actual brass rail through the closing arc.
const steps=54;
function limbs(index,pose){
  const {time,rise,reach,lid}=pose,side=index%2?1:-1,layer=index>>1;
  const stretch=index===5?reach:0,wave=time*1.91+index*4.73;
  // Pass wide of the eye before hooking the distal end over the lip.
  const rail=(x,y,z)=>[x,1.15+z*sin(lid)+y*cos(lid),-.76+z*cos(lid)-y*sin(lid)];
  const open=clamp((lid-.3)/1.24);
  const grip=stretch&&[
    [.354,.809+.72*rise,.036],
    [.614,.914+.535*rise,.109],
    [mix(.741,.826,open),.972+.552*rise,.211],
    [mix(.814,.995,open),1.072+.634*rise,mix(.316,.194,open)],
    [mix(.931,1.09,open),1.156+.852*rise,mix(.403,-.031,open)],
    rail(mix(.968,1.101,open),mix(-.31,-.54,open),mix(1.354,1.142,open)),
    rail(mix(.982,1.091,open),mix(-.216,-.371,open),1.431),rail(1.021,-.167,1.578),
    rail(.983,-.022,1.656),rail(.947,.092,1.63),rail(.934,.119,1.542)
  ];
  const root=[side*[.152,.326,.354,.251][layer],1.535,.088+[.263,.186,-.052,-.24][layer]];
  const w=.048*sin(wave),x=side*([.382,.877,1.43,1.38][layer]+w);
  const z=[.956,.927,.452,-.201][layer]+.028*cos(wave);
  const drop=[.47,.57,.19,.31,.324,.15,.31,.27][index];
  const a=[side*(.24+.175*layer),1.43+w,.6-layer*.227];
  const b=[x*.93,1.304+.048*cos(wave),z*.824];
  const c=[x,1.194+.076*sin(wave),z];
  const d=[x+side*.079,1.15-drop*.61,z+.105];
  if(layer>=2){
    // Round the bend over the side rail instead of hinging at the edge.
    b[0]=x*.788;b[1]=1.362+.038*cos(wave);b[2]=z*.736;
    c[0]=x+side*.012;c[1]=1.242+.031*sin(wave);
    d[0]=x+side*.179;d[2]=z+.073;
  }
  const curl=.156+.042*sin(wave*.68);
  const knots=[root,a,b,c,d];
  for(let i=1;i<=6;i++){
    const t=i/6,angle=t*(5.94+.49*cos(wave)),r=curl*(1-t*.69);
    const bend=(curl-r*cos(angle))*(index===3||index===6?-1:1);
    const drift=layer===2?.74:-.31;
    knots.push([d[0]+side*(layer<2?bend:.085*t+drift*bend),d[1]-r*sin(angle)-drop*.44*t,
      d[2]+(layer<2?.046*sin(angle)+.097*t:bend*(1-abs(drift)*.44))]);
  }
  const unfurl=clamp((rise-.45)/.55),tuck=1-unfurl;
  for(let i=0;i<knots.length;i++){
    const p=knots[i],v=i/10;
    p[0]*=1-.44*tuck;
    p[1]=.784+rise*(p[1]-.784)+.39*sin(PI*unfurl)*v;
    // The lid releases the outside of the hook first. Retract towards
    // the palm instead of swinging back through the closing rail.
    if(stretch&&pose.age>6.32){
      p[0]=.36+.46*v;p[1]=.822+.077*sin(PI*v);p[2]=.058+.24*v;
    }
    p[2]*=1-.68*tuck;
    if(stretch){
      const sweep=pose.age>6.32?0:sin(PI*stretch)*v*rise;
      for(let k=0;k<3;k++)p[k]=mix(p[k],grip[i][k],stretch);
      p[0]+=.235*sweep;p[1]+=.715*sweep;p[2]+=.366*sweep;
    }
  }
  // Space rings by distance, not control-point index. This keeps the
  // sucker spacing and taper even as the tip unfurls.
  const points=[],lengths=[0];
  for(let i=1;i<knots.length;i++){
    const p=knots[i],q=knots[i-1];
    lengths.push(lengths[i-1]+Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]));
  }
  let i=0;
  for(let j=0;j<=steps;j++){
    const dist=lengths[10]*j/steps;
    while(i<9&&dist>lengths[i+1])i++;
    const f=(dist-lengths[i])/Math.max(.00001,lengths[i+1]-lengths[i]);
    points.push(knots[i].map((m,k)=>{
      const h=knots[Math.max(0,i-1)][k],n=knots[i+1][k],o=knots[Math.min(10,i+2)][k];
      return m+.5*f*((n-h)+f*((2*h-5*m+4*n-o)+f*(3*(m-n)+o-h)));
    }));
  }
  // Parallel transport, then roll the paired rows towards the inside
  // of each curl. Never use world up at a vertical tangent.
  const frames=[];
  let nx=layer===0?1:0,ny=0,nz=layer===0?0:-side;
  for(let i=0;i<=steps;i++){
    const p=points[Math.max(0,i-1)],q=points[Math.min(steps,i+1)];
    let x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
    const k=1/(Math.hypot(x,y,z)||1);x*=k;y*=k;z*=k;
    const dot=nx*x+ny*y+nz*z;
    nx-=x*dot;ny-=y*dot;nz-=z*dot;
    const scale=1/(Math.hypot(nx,ny,nz)||1);nx*=scale;ny*=scale;nz*=scale;
    const a=ny*z-nz*y,b=nz*x-nx*z,c=nx*y-ny*x;
    const turn=side*(.22+.23*sin(wave+i*.048)+([2.53,-.72,1.95,2.51][layer]-stretch*2.63)*clamp((i/steps-.13)*2.52));
    const r=cos(turn),s=sin(turn);
    frames.push([nx*r-a*s,ny*r-b*s,nz*r-c*s,x,y,z,a*r+nx*s,b*r+ny*s,c*r+nz*s,...points[i]]);
  }
  return frames;
}

export function cofferRig(room,preview=false){
  const site=treasureSite(room),rng=randomStream(743);
  const base=chest(),top=lid(),head=mantle(),leg=arm(),web=webbing(),flat=flounder(preview);
  const air=bead(18,[.64,.95,1]),sand=bead(19,[.81,.67,.49]);
  const particles=Array.from({length:50},()=>[rng(),rng(),rng(),rng()]);
  const parts=[base,top,head,flat,...Array(8).fill(web),...Array(8).fill(leg),...Array(100).fill(air)];
  const vertices=new Float32Array(parts.reduce((n,p)=>n+p.vertices.length,0));
  const rest=new Float32Array(vertices.length/10*3);
  const indices=new Uint32Array(parts.reduce((n,p)=>n+p.indices.length,0));
  const C=cos(site.yaw),S=sin(site.yaw);
  let cursor,count;
  // Append to a single dynamic batch. Avoid uploading hidden models.
  function add(mesh,p,angle=0,size=1,options={}){
    const {limb,fish,octo,membrane,roll=0}=options;
    const v=mesh.vertices,ids=mesh.indices,start=cursor/10;
    const c=cos(angle),s=sin(angle),cc=cos(roll),ss=sin(roll);
    const ca=fish?cos(fish.yaw):C,sa=fish?-sin(fish.yaw):S;
    for(let i=0;i<ids.length;i++)indices[count++]=start+ids[i];
    for(let i=0;i<v.length;i+=10){
      let x=v[i],y=v[i+1],z=v[i+2],nx=v[i+3],ny=v[i+4],nz=v[i+5];
      const local=cursor/10*3;
      rest[local]=x;rest[local+1]=y;rest[local+2]=z;
      if(octo){
        // Mantle ventilation and a contracting orbit. Move the surrounding
        // folds with the lens, leaving the central head and crown intact.
        const breath=octo.breath*clamp((y-.22)*2.3);
        const orbit=clamp((z-.339)*7)*clamp((abs(x)-.096)*8);
        const squeeze=1-orbit*(1-octo.blink);
        x*=1+breath;z*=1+breath;
        y=.094+(y-.094)*squeeze;ny/=squeeze;
        const X=octo.c*x+octo.s*z,N=octo.c*nx+octo.s*nz;
        z=octo.c*z-octo.s*x;x=X;nz=octo.c*nz-octo.s*nx;nx=N;
      }
      if(membrane){
        // Bridge neighbours with a scalloped sheet. The inner edge sinks
        // into the crown and the margins disappear inside each arm.
        const t=y*steps,j=Math.floor(t),u=t-j;
        const [a,b]=membrane;
        const along=(row,k)=>mix(row[j][k],row[j+1][k],u);
        const ax=along(a,9),ay=along(a,10),az=along(a,11);
        const dx=along(b,9)-ax,dy=along(b,10)-ay,dz=along(b,11)-az;
        const tx=mix(a[j][3],b[j][3],x),ty=mix(a[j][4],b[j][4],x),tz=mix(a[j][5],b[j][5],x);
        nx=dy*tz-dz*ty;ny=dz*tx-dx*tz;nz=dx*ty-dy*tx;
        const norm=(ny<0?-1:1)/(Math.hypot(nx,ny,nz)||1);
        nx*=norm;ny*=norm;nz*=norm;
        rest[local]=x*.39;rest[local+1]=y*1.7;
        z=az+dz*x;y=ay+dy*x+v[i+2];x=ax+dx*x;
      }
      if(limb){
        const t=clamp(y)*steps,j=Math.min(steps-1,Math.floor(t)),u=t-j;
        const a=limb[j],b=limb[j+1];
        const rx=mix(a[0],b[0],u),ry=mix(a[1],b[1],u),rz=mix(a[2],b[2],u);
        const ux=mix(a[6],b[6],u),uy=mix(a[7],b[7],u),uz=mix(a[8],b[8],u);
        const X=mix(a[9],b[9],u)+rx*x+ux*z;
        y=mix(a[10],b[10],u)+ry*x+uy*z;
        z=mix(a[11],b[11],u)+rz*x+uz*z;x=X;
        const N=rx*nx+a[3]*ny+ux*nz;
        ny=ry*nx+a[4]*ny+uy*nz;
        nz=rz*nx+a[5]*v[i+4]+uz*nz;nx=N;
        rest[local+1]=t*.033+options.seed;
      }
      if(fish){
        const q=clamp((z+.51)/1.27),wave=fish.time*22-6.8*q;
        const fins=fish.time*26-14*z+2*x,flutter=.009+.109*fish.power;
        const w=fish.power*.193;
        // Operculum and fins keep moving slightly under the sand.
        const gill=clamp(1-abs(z+.311)*9)*clamp(.12-x)*clamp(y*13);
        y+=w*q*q*sin(wave)+flutter*x*x*sin(fins)-.043*fish.buried+.015*gill*sin(4.5*fish.time);
        // Transform the normal by the inverse transpose of the swim shear.
        nx-=ny*flutter*(2*x*sin(fins)+2*x*x*cos(fins));
        nz-=ny*(w*q*(2*sin(wave)-6.8*q*cos(wave))/1.27-14*flutter*x*x*cos(fins));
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
      const {turn,nod,breath}=pose;
      const h=.69+rise*(1.013+.024*sin(time*3.1)-.063*reach),size=.46+.54*rise;
      add(head,[.048*sin(turn*5),h,.102],nod,size,{octo:{blink,breath,c:cos(turn),s:sin(turn)}});
      const arms=Array.from({length:8},(_,i)=>limbs(i,pose));
      for(const [a,b] of [[0,1],[1,3],[3,5],[5,7],[7,6],[6,4],[4,2],[2,0]]){
        add(web,[0,0,0],0,1,{membrane:[arms[a],arms[b]]});
        add(leg,[0,0,0],0,1,{limb:arms[a],seed:a*3.07});
      }
    }
    if(fish.visible){
      fish.time=time;
      add(flat,[0,0,0],fish.pitch,1,{fish,roll:fish.roll});
    }
    for(let i=0;i<particles.length;i++){
      const [a,b,c,d]=particles[i];
      const dust=age-(age>10?15.36:0)-b*.52;
      if(age>=0&&dust>0&&dust<1.31){
        const f=dust/1.31,r=(.25+f)*(.21+c*.67);
        const [x,y,z]=site.home;
        mote(sand,[x+r*cos(tau*a),y+.015+.31*d*sin(f*PI),z+r*sin(tau*a)],(.006+.016*c)*sin(f*PI));
      }
    }
    const opaque=count;
    for(let i=0;i<particles.length;i++){
      const [a,b,c,d]=particles[i];
      const splash=age-impact-b*.81;
      if(splash>0&&splash<2.9){
        const f=splash/2.9;
        add(air,[(a-.5)*2.66+.16*sin(7*splash+i),1.2+splash*(1.1+d),.3+c*.74],0,(.019+d*.066)*sin(PI*f)**.55);
      }
      const trail=age-.46*a;
      if(i<24&&trail>=0&&trail<impact){
        const q=treasurePose(site,trail,time).fish.p;
        mote(air,[q[0]+(b-.5)*.41,q[1]+c*.36,q[2]+d*.34],.014+.027*(1-a));
      }
    }
    return {opaque,vertices:vertices.subarray(0,cursor),rest:rest.subarray(0,cursor/10*3),indices:indices.subarray(0,count),capacity:[vertices.byteLength,indices.byteLength,rest.byteLength],pose};
  };
}
