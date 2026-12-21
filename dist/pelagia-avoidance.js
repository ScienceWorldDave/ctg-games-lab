// Local traffic in world metres (not projected floor coordinates). Fish
// are swept capsules measured from the existing pilchard mesh. Avoidance
// predicts relative motion, so two parallel swimmers only need a small
// body-width gap, while opposing traffic can make room before contact.
const {hypot,sin,cos,sqrt,min,max,abs,exp}=Math;
const clamp=(x,a,b)=>max(a,min(b,x));

const key=(x,y,z)=>x+512*y+262144*z;
const unit=(x,y,z)=>{const n=hypot(x,y,z)||1;return [x/n,y/n,z/n];};

export function body(f){
  const yaw=f.bearing??f.yaw,pitch=f.pitch||0,c=cos(pitch);
  f.fx=sin(yaw)*c;f.fy=sin(pitch);f.fz=-cos(yaw)*c;
  f.half=f.size*.38;f.radius=f.size*.185;
}
// Closest points on the two finite spines, allowing for elongated
// bodies without imposing a spherical exclusion zone around the head.
function spines(a,b,x,y,z){
  const d=a.fx*b.fx+a.fy*b.fy+a.fz*b.fz;
  const ap=x*a.fx+y*a.fy+z*a.fz,bp=x*b.fx+y*b.fy+z*b.fz;
  let u=clamp((d*bp-ap)/max(.00001,1-d*d),-a.half,a.half);
  const v=clamp(bp+d*u,-b.half,b.half);
  u=clamp(d*v-ap,-a.half,a.half);
  return [x+u*a.fx-v*b.fx,y+u*a.fy-v*b.fy,z+u*a.fz-v*b.fz];
}
export function fishGap(a,b){
  const p=spines(a,b,a.wx-b.wx,a.wy-b.wy,a.wz-b.wz);
  return hypot(...p)-a.radius-b.radius;
}

// Visit occupied cells, rather than making 27 hash queries per fish.
const neighbours=[];
for(let z=0;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)
  if(z>0||y>0||y===0&&x>0)neighbours.push(key(x,y,z));
function grid(fish){
  const cells=new Map(),buckets=[],keys=[],n=fish.length;
  const X=new Float64Array(n),Y=new Float64Array(n),Z=new Float64Array(n),r=new Float64Array(n);
  return function visitGrid(lead,cell,visit){
    const inv=1/cell;let used=0;
    cells.clear();
    for(let i=0;i<n;i++){
      const a=fish[i],x=X[i]=a.wx+lead*a.vx,y=Y[i]=a.wy+lead*a.vy,z=Z[i]=a.wz+lead*a.vz;
      r[i]=a.radius+a.half;
      const k=key(Math.floor(x*inv),Math.floor(y*inv),Math.floor(z*inv));
      let id=cells.get(k);
      if(id===undefined){
        id=used++;cells.set(k,id);keys[id]=k;
        if(buckets[id]){
          buckets[id].active.length=0;buckets[id].stable.length=0;
        }else buckets[id]={active:[],stable:[]};
      }
      buckets[id][a.formation?'stable':'active'].push(i);
    }
    // Reserved school slots stay apart without individual pair prediction.
    // All free swimmers still test against both types in neighbouring cells.
    const check=lead===0;
    function compare(A,B,same){
      const count=A.length,len=B.length;
      if(!count||!len)return;
      for(let i=0;i<count;i++){
        const a=A[i],x=X[a],y=Y[a],z=Z[a],ra=r[a]+.075,stop=same?i:len;
        for(let j=0;j<stop;j++){
          const b=B[j];
          if(check){const dx=x-X[b],dy=y-Y[b],dz=z-Z[b],reach=ra+r[b];if(dx*dx+dy*dy+dz*dz>=reach*reach)continue;}
          if(a>b)visit(fish[a],fish[b],a,b);else visit(fish[b],fish[a],b,a);
        }
      }
    }
    for(let id=0;id<used;id++){
      const {active,stable}=buckets[id],base=keys[id];
      compare(active,active,true);compare(active,stable,false);
      for(let k=0;k<neighbours.length;k++){
        const otherId=cells.get(base+neighbours[k]);if(otherId===undefined)continue;
        const other=buckets[otherId];
        compare(active,other.active,false);compare(active,other.stable,false);compare(stable,other.active,false);
      }
    }
  };
}
// Ray collision envelopes follow the same wing beat, pitch and bank
// as the rendered animal. Overlapping ellipsoids approximate the foil,
// cephalic lobes and tapering tail. They are thin vertically, so passing
// over or beneath a wing is possible without creating a giant void.
function rayShape(r){
  const [x,y,z]=r.p,s=r.size,sy=sin(r.yaw),cy=cos(r.yaw),sp=sin(r.pitch),cp=cos(r.pitch),sb=sin(r.bank),cb=cos(r.bank);
  const f=[sy*cp,sp,-cy*cp],R=[cy,0,sy],U=[-sy*sp,cp,cy*sp];
  const right=R.map((v,i)=>cb*v+sb*U[i]),up=U.map((v,i)=>cb*v-sb*R[i]);
  const lift=r.lift;
  const pieces=[];
  function lobe(a,b,c,rx,ry,rz){
    const span=abs(a)/2.86,beat=r.phase-span*1.62-c*.68;
    b+=lift*span*span*(1.47*sin(beat)+.19)+.041*sin(r.phase-c*1.6);
    a*=1-.136*span*span*sin(beat)**2*lift;
    const tail=max(c-1.2,0),t=min(1,tail/.8);
    a+=.097*tail*sin(r.phase*.86-c*1.46);
    b+=.055*tail*sin(r.phase*.78-c*1.23)+tail*Math.tan(r.pitch)*.85*t*t*(3-2*t);
    pieces.push([a*s,b*s,c*s,rx*s,ry*s,rz*s]);
  }
  lobe(0,.03,-.33,.85,.40,.89);
  lobe(0,.01,-1.15,.65,.25,.53);
  for(const side of [-1,1]){
    lobe(side*.83,.03,-.35,.78,.38,.81);
    lobe(side*1.62,.035,-.34,.73,.45,.66);
    lobe(side*2.34,.07,-.35,.64,.43,.46);
    lobe(side*2.76,.08,-.40,.29,.30,.28);
    lobe(side*.48,.03,-1.57,.31,.32,.31);
  }
  lobe(0,.03,.62,.17,.32,.55);
  lobe(0,.03,1.42,.16,.23,.67);
  lobe(0,.035,2.35,.16,.12,.58);
  lobe(0,.035,3.28,.18,.12,.67);
  lobe(0,.035,3.86,.15,.12,.34);
  const inflate=.24,q=sqrt(5),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const p of pieces)for(let i=0;i<3;i++){
    const d=q*(p[3+i]+inflate);
    lo[i]=min(lo[i],p[i]-d);hi[i]=max(hi[i],p[i]+d);
  }
  return {x,y,z,right,up,f,pieces,size:s,lo,hi,reach2:(s*4.3+1)**2};
}
// Signed clearance from the conservative animated envelope.
function gapAt(a,shape,x,y,z){
  x-=shape.x;y-=shape.y;z-=shape.z;
  if(x*x+y*y+z*z>shape.reach2)return 4;
  const {right:r,up:u,f,lo,hi,pieces}=shape;
  const X=r[0]*x+r[1]*y+r[2]*z,Y=u[0]*x+u[1]*y+u[2]*z,Z=-f[0]*x-f[1]*y-f[2]*z;
  if(a.radius+a.half<=.24&&(X<lo[0]||X>hi[0]||Y<lo[1]||Y>hi[1]||Z<lo[2]||Z>hi[2]))return 4;
  const fx=a.fx,fy=a.fy,fz=a.fz;
  const dx=a.radius+a.half*abs(r[0]*fx+r[1]*fy+r[2]*fz),dy=a.radius+a.half*abs(u[0]*fx+u[1]*fy+u[2]*fz),dz=a.radius+a.half*abs(f[0]*fx+f[1]*fy+f[2]*fz);
  let gap=4;
  for(let i=0;i<pieces.length;i++){
    const p=pieces[i],aX=p[3]+dx,aY=p[4]+dy,aZ=p[5]+dz;
    const u=(X-p[0])/aX,v=(Y-p[1])/aY,w=(Z-p[2])/aZ,n2=u*u+v*v+w*w;
    if(n2>5)continue;
    const n=sqrt(n2),gx=u/aX,gy=v/aY,gz=w/aZ,g=sqrt(gx*gx+gy*gy+gz*gz);
    gap=min(gap,(n-1)*(g>1e-6?n/g:min(aX,aY,aZ)));
  }
  return gap;
}
export function rayGap(a,r){return gapAt(a,rayShape(r),a.wx,a.wy,a.wz);}
function rayCourse(a,frames,dt){
  // Predict a fish's trajectory assuming a gradual, rather than instant,
  // velocity change. Evaluate the foil at each future wingbeat.
  function cost(vx,vy,vz,limit=Infinity){
    let score=0,nearest=4;
    for(const {lead,shapes} of frames){
      const lag=min(lead,.22),h=lead-lag*.55;
      const x=a.wx+a.vx*(lead-h)+vx*h,z=a.wz+a.vz*(lead-h)+vz*h;
      const y=max(-1.24,a.wy+a.vy*(lead-h)+vy*h);
      for(const shape of shapes){
        const gap=gapAt(a,shape,x,y,z);
        nearest=min(nearest,gap);
        score+=max(0,.15-gap)**2*(1.6-.32*lead);
        if(score>=limit)return [score,nearest];
      }
    }
    return [score,nearest];
  }
  const vx=a.vx+a.ax*.35,vy=a.vy+a.ay*.35,vz=a.vz+a.az*.35;
  const [risk,nearest]=cost(vx,vy,vz);
  if(nearest>.16){a.rayWeight=max(0,a.rayWeight-dt*3);return;}
  const r=hypot(vx,vz),ux=r>.15?vx/r:a.fx,uz=r>.15?vz/r:a.fz;
  let best=[vx,vy,vz],value=risk*36;
  // Try climbing, descending, turning to either flank, or adjusting
  // pace. Each candidate is evaluated with its swept path, not by
  // choosing a direction away from a single current centre point.
  const candidates=[[vx,1.68,vz],[vx,-1.48,vz],[vx,0,vz]];
  for(const side of [-1,1]){
    for(const climb of [-1.25,0,1.55]){
      candidates.push([vx*.55+uz*side*1.48,climb,vz*.55-ux*side*1.48]);
    }
  }
  for(const speed of [.32,1.85,2.55])for(const climb of [0,1.42,-1.24])candidates.push([ux*speed,climb,uz*speed]);
  if(a.rayWeight>.1)candidates.push([a.safeX,a.safeY,a.safeZ]);
  for(const q of candidates){
    const [x,y,z]=q;
    if(y<-.3&&a.wy<-.98)continue;
    const penalty=.065*((x-vx)**2+(y-vy)**2+(z-vz)**2)+
      (a.rayWeight>.1?.085*((x-a.safeX)**2+(y-a.safeY)**2+(z-a.safeZ)**2):0);
    if(penalty>=value)continue;
    const [risk]=cost(x,y,z,(value-penalty)/36);
    const v=risk*36+penalty;
    if(v<value){value=v;best=q;}
  }
  if(best[0]===vx&&best[1]===vy&&best[2]===vz&&nearest>.025){
    a.rayWeight=max(0,a.rayWeight-dt*3);return;
  }
  const weight=clamp((.23-nearest)*5,.18,1);
  const k=1-exp(-9*dt);
  if(a.rayWeight<.02){a.safeX=best[0];a.safeY=best[1];a.safeZ=best[2];}
  else {a.safeX+=(best[0]-a.safeX)*k;a.safeY+=(best[1]-a.safeY)*k;a.safeZ+=(best[2]-a.safeZ)*k;}
  a.rayWeight+=(weight-a.rayWeight)*k;
}
function shift(a,x,y,z){
  // Limit the *sum* of contact corrections, not each neighbouring pair.
  // For a near fish vertical parallax magnifies tiny depth changes, so
  // favour steering before contact and reserve a smaller correction budget.
  const weighted=sqrt(x*x+y*y*(a.near?16.81:1)+z*z);
  const k=min(1,a.budget/(weighted||1));
  if(k<=0)return;
  if(a.formation)a.formation=false;
  a.wx+=x*k;a.wy+=y*k;a.wz+=z*k;a.budget=max(0,a.budget-weighted*k);
}
function pushRay(a,shape){
  const x=a.wx-shape.x,y=a.wy-shape.y,z=a.wz-shape.z;
  if(x*x+y*y+z*z>shape.reach2)return false;
  const {right:r,up:u,f,lo,hi,pieces}=shape;
  const X=r[0]*x+r[1]*y+r[2]*z,Y=u[0]*x+u[1]*y+u[2]*z,Z=-f[0]*x-f[1]*y-f[2]*z;
  if(a.radius+a.half<=.24&&(X<lo[0]||X>hi[0]||Y<lo[1]||Y>hi[1]||Z<lo[2]||Z>hi[2]))return false;
  const fx=a.fx,fy=a.fy,fz=a.fz;
  const ex=a.radius+a.half*abs(r[0]*fx+r[1]*fy+r[2]*fz),ey=a.radius+a.half*abs(u[0]*fx+u[1]*fy+u[2]*fz),ez=a.radius+a.half*abs(f[0]*fx+f[1]*fy+f[2]*fz);
  let best=0,ox=0,oy=0,oz=0;
  for(let i=0;i<pieces.length;i++){
    const p=pieces[i],aX=p[3]+ex,aY=p[4]+ey,aZ=p[5]+ez;
    const u=(X-p[0])/aX,v=(Y-p[1])/aY,w=(Z-p[2])/aZ,n2=u*u+v*v+w*w;
    if(n2>1.4)continue;
    const n=sqrt(n2),gx=u/aX,gy=v/aY,gz=w/aZ,g=sqrt(gx*gx+gy*gy+gz*gz)||1;
    const gap=(n-1)*(n>1e-6?n/g:min(aX,aY,aZ));
    const force=min(.075,.018-gap);
    if(force<=best)continue;
    best=force;ox=gx/g;oy=gy/g;oz=gz/g;
    if(n<.0001){ox=0;oy=1;oz=0;}
  }
  if(!best)return false;
  const dx=r[0]*ox+u[0]*oy-f[0]*oz,dy=r[1]*ox+u[1]*oy-f[1]*oz,dz=r[2]*ox+u[2]*oy-f[2]*oz;
  // Wing contact is rare and has priority over the soft school spacing.
  // The minimum clearance correction never rotates the fish or reflects
  // its velocity. Forecast steering normally prevents reaching this case.
  if(a.formation)a.formation=false;
  a.wx+=dx*best;a.wy+=dy*best;a.wz+=dz*best;
  return true;
}

export function traffic(fish,navigation,flounder){
  let lastPairs=-Infinity;
  const makeGrid=grid(fish),pairs=[];
  function prepare(t,dt,profile){
    for(const a of fish){body(a);a.rayWeight??=0;}
    // Pair forecasts are stable over two projection frames. The tighter
    // actual-contact grid below still updates with every integration.
    let phase=profile?.now();
    if(t-lastPairs>=1/30-1e-6){
      lastPairs=t;
      for(const a of fish){a.pairX=0;a.pairY=0;a.pairZ=0;}
      makeGrid(.30,.76,(a,b,i,j)=>{
      const x=a.wx-b.wx,y=a.wy-b.wy,z=a.wz-b.wz;
      const vx=a.vx-b.vx,vy=a.vy-b.vy,vz=a.vz-b.vz;
      const d2=x*x+y*y+z*z;
      if(d2>1.7&&(x+.30*vx)**2+(y+.30*vy)**2+(z+.30*vz)**2>.8)return;
      const rv=x*vx+y*vy+z*vz,vel2=vx*vx+vy*vy+vz*vz;
      const t=clamp(-rv/(vel2+.001),0,.78);
      const reach=a.radius+b.radius+a.half+b.half+.165;
      const px=x+t*vx,py=y+t*vy,pz=z+t*vz;
      if(px*px+py*py+pz*pz>reach*reach&&d2>reach*reach)return;
      let [nx,ny,nz]=spines(a,b,px,py,pz);
      let d=sqrt(nx*nx+ny*ny+nz*nz);
      let gap=d-a.radius-b.radius;
      const margin=.052+.16*min(.65,sqrt(vel2));
      if(gap>=margin)return;
      // At a head-on encounter a consistent vertical pass is cheaper
      // than a U-turn. A small deterministic tie break resolves exact
      // coincident trajectories without random jitter.
      if(d<.0002){nx=.22;ny=(i+j)%2?1:-1;nz=.15;d=sqrt(nx*nx+ny*ny+nz*nz);}
      const force=min(1.9,(margin-gap)*11)/(1+.55*t);
      // Crossing traffic generally changes depth first. This avoids
      // turning two approaching fish nose-to-nose as they try to pass.
      if(t>.08&&vel2>.32){
        const side=abs(y)>.009?Math.sign(y):Math.sign(ny)||((i+j)%2?1:-1);
        ny+=side*.065;d=sqrt(nx*nx+ny*ny+nz*nz)||1;
      }
      nx*=force/d;ny*=force/d;nz*=force/d;
      a.pairX+=nx;a.pairY+=ny;a.pairZ+=nz;b.pairX-=nx;b.pairY-=ny;b.pairZ-=nz;
      });
    }
    profile?.end('pairForecast',phase);
    for(const a of fish){a.ax=a.pairX;a.ay=a.pairY;a.az=a.pairZ;}
    // Stagger the 24Hz forecasts across swimmers rather than making
    // every fish search candidate velocities on the same render frame.
    // Contact checks and integration still operate every substep.
    phase=profile?.now();
    let frames;
    for(let i=0;i<fish.length;i++){
      const a=fish[i];
      a.nextForecast??=t+(i%3)/72;
      if(t<a.nextForecast-1e-6)continue;
      const elapsed=clamp(t-(a.lastForecast??(t-1/24)),1/60,.07);
      a.lastForecast=t;a.nextForecast=t+1/24;
      frames??=[0,.38,.82,1.27,1.76,2.25].map(lead=>({lead,shapes:[rayShape(navigation.pose(t+lead,0)),rayShape(navigation.pose(t+lead,1))]}));
      rayCourse(a,frames,elapsed);
    }
    profile?.end('rayForecast',phase);
    if(flounder)for(const lead of [0,.32,.7]){
      const r=flounder(t+lead);if(!r?.visible||r.buried>.75)continue;
      for(const a of fish){
        const x=a.wx+a.vx*lead-r.p[0],y=a.wy+a.vy*lead-r.p[1],z=a.wz+a.vz*lead-r.p[2];
        if(x*x+y*y+z*z>1.5)continue;
        const [u,v,w]=unit(x,y*.85,z),d=hypot(x/.59,y/.26,z/.73);
        const k=clamp((1.29-d)*2,0,1.4);a.ax+=u*k;a.ay+=v*k;a.az+=w*k;
      }
    }
    // Low-pass the desired diversion, not positions. Steering continues
    // coherently after the closest approach (no frame-to-frame dithering).
    const k=1-exp(-11*dt);
    for(const a of fish){
      const n=max(1,sqrt(a.ax*a.ax+a.ay*a.ay+a.az*a.az)/2.6);
      a.avoidX+=(a.ax/n-a.avoidX)*k;
      a.avoidY+=(a.ay/n-a.avoidY)*k;
      a.avoidZ+=(a.az/n-a.avoidZ)*k;
    }
  }
  function separate(t,dt,iterations=4,profile){
    for(const a of fish)a.budget=dt>.1?.16:(a.near?.009:.055)*min(1.5,dt*60);
    const shapes=[rayShape(navigation.pose(t,0)),rayShape(navigation.pose(t,1))];
    let rayContact=false;
    for(const a of fish)for(const shape of shapes)if(pushRay(a,shape))rayContact=true;
    pairs.length=0;
    const phase=profile?.now();
    // Gather a conservative shortlist once. Subsequent small overlap
    // corrections revisit these possible contacts, not the entire ocean.
    makeGrid(0,.54,(a,b,i,j)=>pairs.push(i,j));
    profile?.end('contactGrid',phase);
    for(let it=0;it<iterations;it++){
      let changed=it===0&&rayContact;
      if(it)for(const a of fish)for(const shape of shapes)if(pushRay(a,shape))changed=true;
      for(let q=0;q<pairs.length;q+=2){
        const i=pairs[q],j=pairs[q+1],a=fish[i],b=fish[j];
        const x=a.wx-b.wx,y=a.wy-b.wy,z=a.wz-b.wz,reach=a.radius+b.radius+a.half+b.half+.004;
        if(x*x+y*y+z*z>=reach*reach||a.budget+b.budget<.00001)continue;
        let [nx,ny,nz]=spines(a,b,x,y,z),d=sqrt(nx*nx+ny*ny+nz*nz);
        const overlap=a.radius+b.radius+.002-d;
        if(overlap<=0)continue;
        if(d<.0002){nx=.12;ny=(i+j)%2?1:-1;nz=.13;d=sqrt(nx*nx+ny*ny+nz*nz);}
        changed=true;
        const k=min(overlap*.55,dt>.1?.08:.030)/d;
        nx*=k;ny*=k;nz*=k;
        shift(a,nx,ny,nz);shift(b,-nx,-ny,-nz);
      }
      if(!changed)break;
    }
  }

  return {prepare,separate};
}
