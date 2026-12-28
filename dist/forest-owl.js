// Northern spotted owl in flight. Local metres, breast at the origin,
// bill toward -Z. Each flight feather is a curved, double-sided vane.
import {Mesh,randomStream} from './pelagia-mesh.js';

const {sin,cos,PI,sqrt,abs,max,min,hypot}=Math, tau=2*PI;
const scale=(c,k)=>c.map(x=>x*k);
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const clamp=t=>max(0,min(1,t));
const cream=[.95,.845,.665],chestnut=[.48,.306,.222],sepia=[.28,.171,.157];
const ink=[.058,.033,.05],seaGlass=[.29,.86,.79],starlight=[.86,.99,.91];

export function owl(reduced=false){
  const g=new Mesh(reduced),rand=randomStream(49051);
  function breast(u,v,lift=0){
    const a=u*tau,r=sin(PI*v)**.56*(1.22-.47*v);
    return [(.076*r+lift)*cos(a),.002-.012*sin(v*PI)+(.08*r+lift)*sin(a),-.156+.344*v];
  }
  g.grid(42,32,30,(u,v)=>{
    const belly=clamp(.5-1.3*sin(tau*u));
    const bars=cos(52*v+2*sin(17*tau*u+6*v));
    return mix(sepia,cream,clamp(.14+belly*(.37+.28*bars)+.16*(rand()-.5)));
  },breast);
  // Pearl-shaped white spots laid onto the mantle and flanks.
  for(let row=0;row<8;row+=reduced?2:1){
    for(let i=0;i<11;i++){
      const a=(i-.9+rand()*.78+row%2*.5)/17,b=.247+.085*row+rand()*.032;
      const c=mix(cream,starlight,.2+rand()*.5);
      const k=.64+.46*rand();
      g.grid(4,3,30,c,(u,v)=>breast(a+(u-.5)*.042*k*(.28+.72*sin(v*PI)),b+.042*k*v,.0014));
    }
  }
  const crown=[0,.026,-.122],r=[.083,.066,.067];
  g.oval(crown,r,33,(u,v)=>mix(sepia,chestnut,.25+.7*rand()),36);
  for(let i=0;i<92;i++){
    const a=tau*rand(),b=-.94+2.44*rand(),k=.0018+.0027*rand();
    if(sin(a)*cos(b)<-.27&&b<.96)continue;
    g.oval([r[0]*cos(a)*cos(b),crown[1]+r[1]*sin(b),crown[2]+r[2]*sin(a)*cos(b)],
      [k,k*.83,k*1.25],33,mix(chestnut,cream,.45+.47*rand()),6);
  }
  for(const side of [-1,1]){
    // Feather disks curve around the crown. Their inner radii blend into
    // the bridge of the bill. No ear tufts on a spotted owl.
    function disk(a,t,lift=0){
      const c=cos(a),s=sin(a);
      const x=side*(.030+(.039+.009*c)*c*t);
      const y=.025+(.054+.003*c+.0013*cos(5*a))*s*t;
      const shell=sqrt(max(0,1-(x/r[0])**2-((y-crown[1])/r[1])**2));
      const z=crown[2]-r[2]*shell-(.015+.003*sin(15*t))*(1-t**8)-lift;
      return [x,y,z];
    }
    const rings=[ink,ink,ink,ink,chestnut,cream,chestnut,sepia,cream,sepia,ink];
    g.grid(48,reduced?28:20,33,(u,v)=>{
      const t=v*10,i=min(9,Math.floor(t)),k=mix(rings[i],rings[i+1],t-i);
      return mix(k,chestnut,.48*rand());
    },(u,v)=>disk(u*tau,v),side);
    // Interrupted arcs of reflected light in the outer ruff.
    for(let i=0;i<19;i++){
      const a=-2.1+i*.245+rand()*.07;
      g.grid(4,3,38,mix(seaGlass,cream,.45+rand()*.55),(u,v)=>
        disk(a+(u-.5)*(.012+.124*sin(PI*v)),.764+v*.095,.0018));
    }
    // Deep chocolate irises around dark, forward-facing pupils.
    const x=side*.029;
    const resolution=reduced?30:20;
    g.oval([x,.025,-.198],[.0165,.0156,.010],35,ink,resolution);
    g.oval([x,.025,-.201],[.0134,.0129,.009],35,(u,v)=>
      mix([.28,.124,.046],[.76,.446,.173],.48+.37*sin(51*u)+.09*cos(40*v)),resolution);
    g.oval([x,.025,-.204],[.0111,.0111,.008],35,[.022,.012,.022],resolution);
    g.oval([x-.0042,.030,-.211],[.0029,.0031,.0013],37,starlight,reduced?16:10);
    g.oval([x+.006,.021,-.2106],[.0014,.0013,.001],37,seaGlass,8);
    g.grid(22,4,33,(u,v)=>mix(cream,chestnut,v*v),(u,v)=>{
      const a=3.14-u*2.68;
      return disk(a,.35+.17*v*sin(PI*u)+.58*(1-u)**4,.007*sin(v*PI)*sin(u*PI)+.001);
    },-side);
    // Folded, feathered feet and three curled toes under each flank.
    g.oval([side*.033,-.058,.071],[.021,.019,.047],30,cream,14);
    for(const j of [-1,0,1]){
      const toe=side*.033+.009*j,z=.127-abs(j)*.007;
      g.tube([[toe,-.059,.085],[toe,-.07,.103],[toe+j*.002,-.073,z],[toe+j*.003,-.071,z+.004]],
        t=>.0052-.002*t,34,[.77,.569,.32],7);
      g.tube([[toe+j*.003,-.071,z+.004],[toe+j*.004,-.065,z+.006],[toe+j*.004,-.058,z+.004],
        [toe+j*.003,-.055,z-.004]],t=>.0036*(1-t*t),34,ink,6);
    }
  }
  // Ivory cere and hooked bill.
  g.grid(18,12,34,(u,v)=>mix([1,.787,.335],[.36,.232,.158],v**2.8),(u,v)=>{
    const a=tau*u,t=(1-v)**.69*sqrt(1-(1-v)**12);
    return [.0103*sin(a)*t,.035-.049*v,-.188-.03*sin(v*2.50)+.010*cos(a)*t];
  },-1);

  // The rachis is defined in plan view. The barbs overlap the neighbouring
  // feather but separate at the tip. The tips and both faces share one rig.
  function feather(side,start,end,width,tail=false,covert=0){
    const [x,z]=start,dx=end[0]-x,dz=end[1]-z,d=hypot(dx,dz);
    const tint=rand(),light=covert<0?.49:.12;
    const shaft=mix(sepia,chestnut,tint);
    function vane(u,v){
      const k=2*u-1,tip=sqrt(max(.0001,1-v**(covert?5:9)));
      const w=width*(.46+.54*sin(2.3*v))*tip;
      const curl=(tail?.002:.009)*sin(PI*v);
      const s=k*w+curl;
      const X=x+dx*v+dz*s/d,Z=z+dz*v-dx*s/d;
      const roll=w*(.115*(1-k*k)+.078*k);
      const y=tail?-.009-.11*(Z-.146)+.005*cos(15*X):camber(X,Z);
      const down=covert<0?-1:1;
      return [side*X,y+down*roll+covert*.008*(1-.56*v),Z];
    }
    const m=tail?32:31;
    const edge=u=>covert?1:.93-.058*(2*u-1)**2;
    g.grid(4,covert?7:reduced?22:14,m,(u,v)=>{
      const k=abs(2*u-1),a=(tail?3:covert?1.5:4)*tau*v+.93*k+tint*.66;
      const band=.5+.5*cos(a);
      const fleck=v>.7&&v<.94&&u>.12&&u<.88&&covert?.32:0;
      const color=mix(shaft,cream,clamp(light+fleck+.58*band**2+.095*(u===.5)));
      return scale(color,.98-.21*k*k);
    },(u,v)=>vane(u,v*edge(u)),covert<0?side:-side);
    if(!covert){
      // Share the exact boundary row with the vane, even at reduced detail.
      const glow=mix(seaGlass,starlight,tint*.62);
      g.grid(4,3,tail?39:36,(u,v)=>scale(glow,.32+.68*v),
        (u,v)=>vane(u,edge(u)+v*(.07-.012*(2*u-1)**2)),-side);
    }
  }
  function camber(x,z){
    return .02+.022*sin(x*5.96)-.032*((z+.017)/.16)**2-.022*(x/.57)**3;
  }
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const t=i/5;
      feather(side,[.003+.032*t,.094],[.007+.069*t,.272-.028*t*t],.013,true);
    }
    // Upper arm, wrist and leading edge with a rounded airfoil section.
    g.grid(20,28,31,(u,v)=>mix(sepia,cream,(sin(u*tau)<0?.51:.08)+.19*rand()),(u,v)=>{
      const a=u*tau,x=.032+.375*v;
      const chord=(.071-.026*v**3)*sqrt(max(0,1-v**12));
      const z=-.027-.018*sin(2.4*v)+cos(a)*chord;
      return [side*x,camber(x,z)+sin(a)*(.027-.022*v)*sqrt(max(0,1-v**8)),z];
    },-side);
    // Broad rounded secondaries and splayed, slotted outer primaries.
    for(let i=0;i<12;i++){
      const t=i/11;
      feather(side,[.053+.177*t,-.024],[.068+.278*t,.126+.021*sin(PI*t)+.022*t],.022);
    }
    const tips=[[.373,.142],[.406,.137],[.44,.13],[.475,.115],[.512,.093],
      [.546,.067],[.566,.032],[.571,-.007],[.55,-.046],[.507,-.074]];
    for(let i=0;i<tips.length;i++){
      const t=i/9;
      feather(side,[.24+.111*t,-.028-.049*t],tips[i],.025-.005*t**4);
    }
    // Shingled coverts on both sides of the wing hide the quill bases.
    for(const row of [-2,2,3]){
      const n=abs(row)===2?18:14;
      for(let i=0;i<n;i++){
        const t=i/(n-1),z=.088-.145*t**4-(row===3?.046:0);
        feather(side,[.047+.283*t,-.062-.018*t],[.067+.367*t,z],.022,false,row);
      }
    }
  }
  return g.finish();
}

export const owlRig=`
mat2 owlRotation(float a){
  float s=sin(a),c=cos(a);
  return mat2(c,s,-s,c);
}
void poseOwl(inout vec3 p,inout vec3 n,float m,vec4 motion){
  float phase=motion.x,stroke=motion.y;
  if(m==31.0||m==36.0){
    float side=sign(p.x);
    float x=abs(p.x)-.044;
    float flex=smoothstep(.10,.48,x);
    // A smooth, integrated bend through the wrist delays the primaries
    // on the upstroke. Rotation of the airfoil also twists the normals.
    float a=stroke*.83*sin(phase);
    float b=stroke*(1.03*sin(phase-.76)-.11)+.06;
    float u=clamp((x-.16)/.12,0.,1.);
    float outer=max(x-.28,0.)+.06*u*u;
    mat2 upper=owlRotation(a),hand=owlRotation(b);
    mat2 bend=owlRotation(mix(a,b,u));
    mat2 twist=owlRotation(stroke*(.12+.32*flex)*cos(phase-.34));
    p.yz=twist*(p.yz-vec2(.02,-.037))+vec2(.02,-.037);
    n.yz=twist*n.yz;
    vec2 q=upper*vec2(x-outer,0.)+hand*vec2(outer,0.)+bend*vec2(0.,p.y-.02);
    p.xy=vec2(side*(q.x+.044),q.y+.02);
    p.z+=stroke*flex*.055*cos(phase);
    n.xy=bend*vec2(n.x*side,n.y);
    n.x*=side;
  }else if(m==32.0||m==39.0){
    mat2 tail=owlRotation(.12*stroke*sin(phase-.86));
    p.yz=tail*(p.yz-vec2(-.009,.105))+vec2(-.009,.105);
    n.yz=tail*n.yz;
  }else if(m==33.0||m==35.0||m==37.0||m==38.0||(m==34.0&&p.z<0.)){
    if(m==35.0||m==37.0){
      p.y=.025+(p.y-.025)*(1.-.975*motion.w);
    }
    mat2 look=owlRotation(-motion.z);
    p.xz=look*(p.xz+vec2(0.,.122))-vec2(0.,.122);
    n.xz=look*n.xz;
  }
}
`;

// Rest vertices stay immutable. The caller owns the output buffer, so a
// software frame does not allocate a second owl or any per-vertex arrays.
export function poseOwlCPU(mesh,motion,target){
  const rest=mesh.vertices,[phase,stroke,yaw,blink]=motion;
  const a=stroke*.83*sin(phase),b=stroke*(1.03*sin(phase-.76)-.11)+.06;
  const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
  const wave=stroke*cos(phase-.34),sweep=stroke*.055*cos(phase);
  const tail=.12*stroke*sin(phase-.86),ct=cos(tail),st=sin(tail);
  const cl=cos(-yaw),sl=sin(-yaw);
  target.set(rest);
  for(let i=0;i<rest.length;i+=10){
    const m=rest[i+9];
    if(m===30)continue;
    let x=rest[i],y=rest[i+1],z=rest[i+2],nx=rest[i+3],ny=rest[i+4],nz=rest[i+5];
    if(m===31||m===36){
      const side=x<0?-1:1;
      x=abs(x)-.044;
      const t=clamp((x-.10)/.38),flex=t*t*(3-2*t);
      const u=clamp((x-.16)/.12),outer=max(x-.28,0)+.06*u*u;
      const bend=a+(b-a)*u,c=u<.001?ca:u>.999?cb:cos(bend),s=u<.001?sa:u>.999?sb:sin(bend);
      const twist=wave*(.12+.32*flex),cw=cos(twist),sw=sin(twist);
      const h=cw*(y-.02)-sw*(z+.037),nh=cw*ny-sw*nz;
      target[i]=side*(ca*(x-outer)+cb*outer-s*h+.044);
      target[i+1]=sa*(x-outer)+sb*outer+c*h+.02;
      target[i+2]=sw*(y-.02)+cw*(z+.037)-.037+sweep*flex;
      target[i+3]=c*nx-s*nh*side;
      target[i+4]=s*nx*side+c*nh;
      target[i+5]=sw*ny+cw*nz;
    }else if(m===32||m===39){
      target[i+1]=ct*(y+.009)-st*(z-.105)-.009;
      target[i+2]=st*(y+.009)+ct*(z-.105)+.105;
      target[i+4]=ct*ny-st*nz;
      target[i+5]=st*ny+ct*nz;
    }else if(m!==34||z<0){
      if(m===35||m===37)target[i+1]=.025+(y-.025)*(1-.975*blink);
      target[i]=cl*x-sl*(z+.122);
      target[i+2]=sl*x+cl*(z+.122)-.122;
      target[i+3]=cl*nx-sl*nz;
      target[i+5]=sl*nx+cl*nz;
    }
  }
  return target;
}
