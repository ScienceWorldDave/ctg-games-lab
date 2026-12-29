// All models share the reef vertex layout. Build topology once and articulate
// it in metres, once per frame for all five cameras and the shadow pass.
import {arm,eyeCentres,armSteps as steps,mantle,flounder,webbing} from './pelagia-wildlife.js';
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
  box(g,[0,.422,0],[2.61,.055,1.31],14,[.095,.037,.073]);
  const rng=randomStream(41);
  for(let j=0;j<38;j++){
    const x=(rng()-.5)*2.33;
    g.oval([x,.51+.096*rng(),.33+.24*rng()],[.108,.043,.097],13,j%2?gold:bronze,8);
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
// Positions are in the same frame as the box, even while it is closed.
// The seven supporting arms are folded at different depths in the lining.
// Only the right lateral arm ever leaves the chest.
const folded=[
  [[-.218,.91,.182],[-.329,.944,.334],[-.562,1.027,.44],[-.746,1.142,.467],
    [-.94,1.236,.443],[-1.067,1.349,.383],[-.988,1.437,.319],[-.833,1.417,.351],
    [-.796,1.319,.393],[-.885,1.282,.404],[-.924,1.342,.38]],
  [[.009,.926,.185],[.033,.969,.374],[.206,1.038,.469],[.459,1.138,.463],
    [.673,1.18,.43],[.821,1.111,.476],[.972,1.044,.485],[1.121,1.129,.479],
    [1.163,1.263,.388],[1.089,1.299,.336],[1.053,1.22,.377]],
  [[-.393,.923,.115],[-.617,.941,.232],[-.821,.887,.354],[-1.079,1.003,.397],
    [-1.185,1.152,.264],[-1.153,1.296,.203],[-1.047,1.324,.211],[-.992,1.196,.236],
    [-1.05,1.136,.254],[-1.1,1.188,.237]],
  [[.144,.856,.067],[.354,.838,.249],[.626,.877,.331],[.901,.846,.322],
    [1.131,.923,.259],[1.151,1.061,.124],[1.109,1.099,-.091],[1.038,1.031,-.216],
    [.933,.922,-.218],[.896,.978,-.126],[.962,1.013,-.105]],
  [[-.427,.887,-.032],[-.575,.774,-.213],[-.762,.761,-.37],[-.979,.709,-.36],
    [-1.133,.764,-.267],[-1.154,.816,-.078],[-1.093,.778,.114],[-.934,.68,.145],
    [-.871,.662,.036],[-.953,.718,-.041]],
  [[.19,.947,.035],[.44,.892,-.047],[.754,.86,-.037],[1.021,.939,.017],
    [1.135,1.193,.065],[1.086,1.451,.051],[.905,1.596,.004],[.669,1.605,-.021],
    [.486,1.457,.038],[.457,1.234,.128],[.586,1.086,.19],[.784,1.058,.19],
    [.946,1.16,.177],[.975,1.334,.137],[.858,1.439,.104],[.745,1.403,.134]],
  [[-.255,.907,-.166],[-.322,.838,-.345],[-.135,.856,-.486],[.184,.89,-.461],
    [.363,1.019,-.436],[.601,1.025,-.406],[.794,.999,-.458],[.95,1.069,-.48],
    [1.016,1.244,-.451],[.909,1.303,-.405],[.836,1.212,-.39]],
  [[.036,.908,-.155],[.243,.944,-.241],[.42,1.102,-.291],[.604,1.164,-.274],
    [.824,1.174,-.287],[1.023,1.225,-.258],[1.105,1.372,-.17],[1.013,1.478,-.179],
    [.888,1.483,-.236],[.788,1.387,-.291],[.854,1.32,-.294]]
];
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
const ease=t=>{const f=clamp(t);return f*f*(3-2*f);};

// Sample a cubic spine by distance. Use the same material stations for
// the skin and both rows of suckers through the entire movement.
function spline(knots,n){
  const lengths=[0],last=knots.length-1;
  for(let i=1;i<=last;i++)lengths.push(lengths[i-1]+distance(knots[i],knots[i-1]));
  const points=[];
  let i=0;
  for(let j=0;j<=n;j++){
    const d=lengths[last]*j/n;
    while(i<last-1&&d>lengths[i+1])i++;
    const f=(d-lengths[i])/(lengths[i+1]-lengths[i]);
    points.push(knots[i].map((m,k)=>{
      const h=knots[Math.max(0,i-1)][k],q=knots[i+1][k],o=knots[Math.min(last,i+2)][k];
      return m+.5*f*((q-h)+f*((2*h-5*m+4*q-o)+f*(3*(m-q)+o-h)));
    }));
  }
  return points;
}
// Redistribute rings by measured arc length after interpolation. A
// curled tip gets the same amount of skin per centimetre as a straight one.
function spine(knots,n=steps){
  const curve=spline(knots,n*3),lengths=[0],end=curve.length-1;
  for(let i=1;i<=end;i++)lengths.push(lengths[i-1]+distance(curve[i],curve[i-1]));
  const result=[curve[0]];
  let j=1;
  for(let i=1;i<n;i++){
    const d=lengths[end]*i/n;
    while(lengths[j]<d)j++;
    const f=(d-lengths[j-1])/(lengths[j]-lengths[j-1]);
    result.push(curve[j].map((v,k)=>mix(curve[j-1][k],v,f)));
  }
  result.push(curve[end]);
  return result;
}
const coils=folded.map(knots=>spine(knots));
const active=5;
// Express the hook in the rotating lid's coordinates. Feed the tip
// along the underside, around both corners of the rail, onto the wood.
// The contacting section remains pinned to the lid during the pull.
const hook=[
  [.951,-.334,1.119],[.847,-.199,1.275],[.734,-.126,1.395],
  [.674,-.107,1.497],[.644,-.102,1.575],[.621,-.054,1.656],
  [.597,.031,1.677],[.57,.117,1.657],[.532,.169,1.59],
  [.502,.217,1.554],[.464,.308,1.501],[.413,.396,1.441],
  [.379,.457,1.395]
];
// Rotate each tangent before integrating the spine from the anchored
// base. Interpolating positions would collapse a loop as it uncurls.
// Unwrap the heading along the arm so a bend can pass through 180°.
function sweep(from,to,progress,lag,tilt=0){
  const ct=cos(tilt),st=sin(tilt);
  if(progress<=0)return from;
  if(progress>=1)return to;
  const out=[from[0]],prev=[0,0];
  for(let i=1;i<=steps;i++){
    const t=ease(progress*(1+lag)-lag*i/steps);
    let az=0,incline=0,len=0;
    for(let k=0;k<2;k++){
      const path=k?to:from,w=k?t:1-t;
      const p=path[i-1],q=path[i],x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
      const h=y*ct+z*st;
      let a=Math.atan2(h,x);
      a+=tau*Math.round((prev[k]-a)/tau);
      prev[k]=a;az+=a*w;
      incline+=w*Math.atan2(z*ct-y*st,Math.hypot(x,h));
      len+=w*Math.hypot(x,y,z);
    }
    const p=out[i-1],r=len*cos(incline);
    const h=r*sin(az),w=len*sin(incline);
    out.push([p[0]+r*cos(az),p[1]+h*ct-w*st,p[2]+h*st+w*ct]);
  }
  return out;
}
// Keep the distal skin at fixed intervals around the rail. Open the
// curl obliquely over the lip, then roll the sucker side onto the wood.
const gripStart=Math.round(steps*.61);
const fingertip=spine(hook,steps-gripStart);
const tucked=coils[active].map(([x,y,z],i)=>{
  const u=ease(i/steps);
  return [x+.052*u,y-.059*u,z+.089*u];
});
function reachingArm({lid,lift,retract,grip,age}){
  const rest=coils[active];
  // The flounder pushes the outside of the coil back into the den.
  // Let that loop roll forward again, just before it starts unwinding.
  if(age<3.02){
    const press=ease((age-1.74)/.245)*(1-ease((age-2.07)/.95));
    return rest.map(([x,y,z],i)=>{
      const u=i/steps,k=press*ease((u-.34)/.23)*(1-ease((u-.72)/.25));
      return [x+.035*k,y-.032*k,z-.208*k];
    });
  }
  if(retract===1)return tucked;
  if(!lift)return rest;
  const guide=lid<1.09?.95+.14*clamp((lid-.81)/.28)**2:lid;
  const c=cos(guide),s=sin(guide);
  const distal=fingertip.map(([x,y,z],i)=>{
    const u=i/(steps-gripStart);
    const a=(1-grip)*1.52*ease((u-.283)/.448);
    const across=-(x-.644)*.663+(z-1.575)*.74865,h=y+.102;
    const shift=across*(cos(a)-1)+h*sin(a);
    x-=.663*shift;
    y+=h*(cos(a)-1)-across*sin(a);
    z+=.74865*shift;
    y-=(1-grip)*.123*ease(u/.52);
    z+=(1-grip)*.021*ease(u/.52);
    return [x,1.15+z*s+y*c,-.76+z*c-y*s];
  });
  const base=distal[0],fold=clamp((1.81-guide)*1.13);
  const slack=fold/Math.sqrt(.033+.967*fold),d=2.43;
  // Keep feeding the shoulder towards the lid while the tip rolls
  // over the edge. Leave the contact coordinates fixed to the wood.
  const bow=1-ease((age-3.73)/1.41);
  const a=[1.03+.076*bow,.999-.59*slack,.182-.94*slack+.155*bow];
  const b=[base[0]+.104*d,base[1]-(.135*c+.156*s)*d,base[2]-(.156*c-.135*s)*d];
  b[2]+=.10*bow;
  const arc=Array.from({length:17},(_,i)=>{
    const t=i/16,r=1-t;
    return base.map((m,k)=>rest[0][k]*r**3+3*r*t*(r*a[k]+t*b[k])+m*t**3);
  });
  const extended=spine(arc,gripStart).concat(distal.slice(1));
  if(retract){
    // Turn the returning curl out over the shoulder and clear the upper eye.
    const path=sweep(extended,tucked,retract,.036,-.84);
    const amount=sin(PI*retract)**2;
    const yaw=.493*amount,roll=.142*amount;
    return path.map(([x,y,z])=>{
      x-=rest[0][0];y-=rest[0][1];z-=rest[0][2];
      const u=x*cos(yaw)+z*sin(yaw);
      return [rest[0][0]+u*cos(roll)+y*sin(roll),rest[0][1]+y*cos(roll)-u*sin(roll),
        rest[0][2]+z*cos(yaw)-x*sin(yaw)];
    });
  }
  // A single travelling bend. Each ring starts straightening a little
  // later than its neighbour, leaving the last coil free to find the lip.
  return sweep(rest,extended,lift,.49,-.46);
}
// Carry the cross sections along the spine. On the reaching arm the
// broad part of the curl presents the two sucker rows towards the room.
// Only the last third rolls over to take purchase on the moving rim.
function frames(points,index,pose){
  const result=[],moving=index===active,anchor=moving?Math.round(.36*steps):0;
  const roll=[-.78,.44,-1.8,2.7,1.9,0,-.4,1.2][index];
  let length=0;
  if(moving)for(let i=1;i<=steps/2;i++)length+=distance(points[i],points[i-1]);
  const girth=moving?Math.sqrt(1.327/length):.89;
  for(const dir of [1,-1]){
    if(dir<0&&!anchor)break;
    let nx=0,ny=0,nz=index%2?1:-1;
    for(let i=anchor;i>=0&&i<=steps;i+=dir){
      const p=points[Math.max(0,i-1)],q=points[Math.min(steps,i+1)];
      let x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
      const k=1/(Math.hypot(x,y,z)||1);x*=k;y*=k;z*=k;
      if(moving&&i===anchor){
        // Tangent crossed with a fixed direction in chest space. No
        // camera tracking or change of orientation between projections.
        nx=y-.16*z;ny=-.10*z-x;nz=.16*x+.10*y;
      }
      const dot=nx*x+ny*y+nz*z;
      nx-=x*dot;ny-=y*dot;nz-=z*dot;
      const scale=1/(Math.hypot(nx,ny,nz)||1);nx*=scale;ny*=scale;nz*=scale;
      const a=ny*z-nz*y,b=nz*x-nx*z,c=nx*y-ny*x;
      const v=i/steps,w=moving?mix(girth,1.185,ease((v-.44)/.24)):girth;
      const r=cos(roll*v),s=sin(roll*v);
      result[i]=[nx*r-a*s,ny*r-b*s,nz*r-c*s,x,y,z,a*r+nx*s,b*r+ny*s,c*r+nz*s,...points[i],w];
    }
  }
  if(moving){
    // Match the material orientation to the rail at the contact ring.
    // Stay on the same winding as the hinge turns past a half twist.
    const seat=result[Math.round(.775*steps)];
    const contact=Math.atan2(seat[6],-seat[0]);
    const aligned=contact<0?contact+tau:contact;
    const {age,lift,retract}=pose;
    const wrap=ease((age-4.21)/.42)*(1-ease((age-5.9)/.49));
    const turn=mix(2.73*ease((lift-.32)/.68)*(1-ease(retract)),aligned,wrap);
    for(let i=0;i<=steps;i++){
      const row=result[i],u=i/steps;
      const angle=turn*ease((u-.5)/.248)-.35*(1-ease(u/.39));
      const r=cos(angle),s=sin(angle);
      for(let j=0;j<3;j++){
        const n=row[j],oral=row[j+6];
        row[j]=n*r-oral*s;row[j+6]=oral*r+n*s;
      }
    }
  }
  return result;
}
// The folded arms take up slack against the lining at different times.
// Lead with the web and let the motion pass along each resting curl.
function adjust(points,index,pose){
  const {age,head}=pose;
  const side=index%2?1:-1,delay=[1.78,2.09,2.42,3.08,2.72,0,3.69,3.28][index];
  const amount=[1,.92,.56,.58,.35,0,.32,.71][index];
  return points.map(([x,y,z],j)=>{
    const u=j/steps,clock=age-delay-(.58+.13*index)*u;
    const slide=ease(clock/(1.96+.16*index));
    const brace=ease((age-4.18-.72*u-.09*index)/1.61);
    const root=1-ease(u/.37),k=amount*ease(u/.65);
    const curl=sin(u*5.45-.7);
    // Roll the tips along the lip in opposite directions while the
    // middle of each arm slides underneath, then lean into the pull.
    if(index<2&&u>.46){
      const turn=side*ease((u-.46)/.44)*(.34*slide-.15*brace);
      const cx=index?1.042:-.873,cy=index?1.16:1.317;
      const a=x-cx,b=y-cy;
      x=cx+a*cos(turn)-b*sin(turn);y=cy+b*cos(turn)+a*sin(turn);
    }
    return [x+root*head.slide*.52+side*k*(.089*curl*slide-.032*brace),
      y+root*head.dip+k*(.019*slide*sin(4.18*u)+.012*brace),
      z+root*head.draw*.45+k*(.056*slide*cos(4.36*u)-.031*brace)];
  });
}
function foldedArms(pose){
  return coils.map((points,i)=>{
    if(i===active)return frames(reachingArm(pose),i,pose);
    return frames(adjust(points,i,pose),i);
  });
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
  // The animated rig changes shape far more often than topology. Only
  // regenerate indices and rest coordinates from the first changed part.
  const sequence=[];
  let cursor,count,part=0,dirty=true,indexStart,restStart;
  // Append to a single dynamic batch. Avoid uploading hidden models.
  function add(mesh,p,angle=0,size=1,options={}){
    const {limb,fish,octo,membrane,roll=0}=options;
    const v=mesh.vertices,ids=mesh.indices,start=cursor/10;
    const c=cos(angle),s=sin(angle),cc=cos(roll),ss=sin(roll);
    const h=octo?.head,cr=h?cos(h.roll):1,sr=h?sin(h.roll):0;
    const cy=h?cos(h.yaw):1,sy=h?sin(h.yaw):0;
    const ca=fish?cos(fish.yaw):C,sa=fish?-sin(fish.yaw):S;
    if(!dirty&&sequence[part]!==mesh){
      dirty=true;
      indexStart=count;
      restStart=start*3;
    }
    sequence[part++]=mesh;
    if(dirty)for(let i=0;i<ids.length;i++)indices[count++]=start+ids[i];
    else count+=ids.length;
    for(let i=0;i<v.length;i+=10){
      let x=v[i],y=v[i+1],z=v[i+2],nx=v[i+3],ny=v[i+4],nz=v[i+5];
      const local=cursor/10*3;
      if(dirty){rest[local]=x;rest[local+1]=y;rest[local+2]=z;}
      if(octo){
        // Fade the weight of the turn into the collar. The mantle
        // ventilates against the lining while the face slides over the arms.
        const w=ease((x+.94)*1.8+.92*z);
        if(v[i+9]===16){
          const eye=eyeCentres[x<-.12?0:1],shrink=octo.aperture-1;
          const offset=shrink*((y-eye[1])*.892-(x-eye[0])*.452);
          x-=.452*offset;y+=.892*offset;
        }
        const u=x+.105,t=y-1.195,d=z-.09;
        const r=cr*u-sr*t;
        x+=w*(cy*r+sy*d-u+h.slide);
        y+=w*(sr*u+cr*t-t+h.dip)+octo.breath*clamp((-.27-u)*2.6)*clamp((y-.89)*3);
        z+=w*(cy*d-sy*r-d+h.draw);
        const nr=cr*nx-sr*ny;
        const dy=sr*nx+cr*ny-ny;
        nx+=w*(cy*nr+sy*nz-nx);ny+=w*dy;nz+=w*(cy*nz-sy*nr-nz);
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
        if(dirty){rest[local]=x*.39;rest[local+1]=y*1.7;}
        z=az+dz*x;y=ay+dy*x+v[i+2];x=ax+dx*x;
      }
      if(limb){
        const t=clamp(y)*steps,j=Math.min(steps-1,Math.floor(t)),u=t-j;
        const a=limb[j],b=limb[j+1];
        const rx=mix(a[0],b[0],u),ry=mix(a[1],b[1],u),rz=mix(a[2],b[2],u);
        const ux=mix(a[6],b[6],u),uy=mix(a[7],b[7],u),uz=mix(a[8],b[8],u);
        const width=mix(a[12],b[12],u);
        x*=width;z*=width;
        const X=mix(a[9],b[9],u)+rx*x+ux*z;
        y=mix(a[10],b[10],u)+ry*x+uy*z;
        z=mix(a[11],b[11],u)+rz*x+uz*z;x=X;
        const N=rx*nx+a[3]*ny+ux*nz;
        ny=ry*nx+a[4]*ny+uy*nz;
        nz=rz*nx+a[5]*v[i+4]+uz*nz;nx=N;
        if(dirty)rest[local+1]=t*(1.782/steps)+options.seed;
      }
      if(fish){
        const q=clamp((z+.51)/1.27),wave=fish.time*22-6.8*q;
        const fins=fish.time*26-14*z+2*x,flutter=options.resting?0:.009+.109*fish.power;
        const w=fish.power*.193;
        // Operculum and fins keep moving slightly under the sand.
        const gill=options.resting?0:clamp(1-abs(z+.311)*9)*clamp(.12-x)*clamp(y*13);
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
  return function build({time,tide},resting=false){
    // On first use the GPU needs the base too. After that it never moves.
    const first=sequence.length===1;
    cursor=baseCursor;count=baseCount;part=1;dirty=first;
    indexStart=restStart=0;
    const pose=treasurePose(site,tide.treasure?.age??-1,time);
    const {lid,age,fish}=pose;
    add(top,[0,1.15,-.76],-lid);
    // Occlusion cull only while the lid is completely shut. The very
    // first sliver of light reveals the same folded animal at full size.
    if(lid>0){
      add(head,[0,0,0],0,1,{octo:pose});
      const arms=foldedArms(pose);
      for(const [a,b] of [[0,1],[1,3],[3,5],[5,7],[7,6],[6,4],[4,2],[2,0]]){
        add(web,[0,0,0],0,1,{membrane:[arms[a],arms[b]]});
        add(leg,[0,0,0],0,1,{limb:arms[a],seed:a*3.07});
      }
    }
    const chestEnd=count;
    if(fish.visible){
      fish.time=time;
      add(flat,[0,0,0],fish.pitch,1,{fish,roll:fish.roll,resting});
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
    sequence.length=part;
    return {opaque,chestEnd,dirty,vertexStart:first?0:baseCursor,indexStart,restStart,
      vertices:vertices.subarray(0,cursor),rest:rest.subarray(0,cursor/10*3),indices:indices.subarray(0,count),
      capacity:[vertices.byteLength,indices.byteLength,rest.byteLength],pose};
  };
}
