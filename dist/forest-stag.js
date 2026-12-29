// Columbian black-tailed buck. Metres, Y up, muzzle toward -Z.
// The coat is painted in the surface's own coordinates before skinning.
import {Mesh,randomStream} from './pelagia-mesh.js';

const {sin,cos,PI,max,min,abs,exp,sqrt}=Math,tau=PI*2;
const sat=x=>min(1,max(0,x));
const smooth=t=>sat(t)**2*(3-2*sat(t));
const blend=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*sat(t));
const tint=(a,t)=>a.map(x=>x*t);
const spot=(x,y)=>exp(-x*x-y*y);
function spline(rows,t){
  const k=sat(t)*(rows.length-1),i=min(rows.length-2,Math.floor(k)),f=k-i;
  const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(rows.length-1,i+2)];
  return b.map((x,j)=>x+.5*f*((c[j]-a[j])+f*((2*a[j]-5*x+4*c[j]-d[j])+f*(-a[j]+3*x-3*c[j]+d[j]))));
}

export function stag(reduced=false){
  const g=new Mesh(),rng=randomStream(30839);
  const hide=[.60,.365,.226],dun=[.51,.344,.258],umber=[.302,.207,.185],coal=[.105,.087,.113];
  const pearl=[.98,.93,.785],cream=[.935,.82,.656],dusk=[.18,.13,.125];
  const fur=(color,u,v)=>tint(color,.958+.065*rng()+.029*cos(65*u+9*sin(18*v)));
  // Sample every control ring in both detail levels to keep ankles and forks intact.
  function loft(columns,steps,rows,m,paint,section,flip=1){
    g.grid(reduced?max(7,Math.round(columns*.63)):columns,(rows.length-1)*(reduced?1:steps),m,paint,
      (u,v)=>section(spline(rows,v),cos(tau*u),sin(tau*u),v),flip);
  }
  function strand(points,m,color,r,sides=7,steps=3){
    const count=(reduced?1:steps)*(points.length-1);
    g.tube(Array.from({length:count+1},(_,i)=>spline(points,i/count)),r,m,color,reduced?5:sides);
  }

  // Breast to croup. The back stays almost level while the flank
  // draws up under the loin between the deep chest and the haunch.
  loft(34,3,[
    [-.549,.754,.006,.012],[-.537,.76,.07,.084],[-.488,.762,.119,.153],
    [-.421,.774,.145,.202],[-.33,.785,.158,.231],[-.245,.782,.164,.228],
    [-.09,.769,.175,.219],[.041,.767,.166,.21],[.17,.805,.147,.179],
    [.255,.824,.16,.179],[.35,.817,.172,.19],[.45,.815,.158,.17],
    [.522,.816,.117,.133],[.562,.833,.068,.087],[.575,.847,.007,.013]
  ],40,(u,v,[x,y,z])=>{
    const s=sin(tau*u),shade=spot((z+.404)/.11,(y-.73)/.14)+spot((z-.31)/.12,(y-.76)/.28);
    let c=blend(hide,dun,.23+.64*shade);
    c=blend(c,umber,.74*smooth((s-.24)/.76));
    c=blend(c,dusk,.4*smooth((s-.972)/.027));
    c=blend(c,cream,.86*smooth((-s-.63)/.27)*smooth((z+.415)/.155));
    c=blend(c,pearl,smooth((z-.45)/.09)*smooth((.91-y)/.1));
    return fur(c,u,v);
  },([z,y,w,h],c,s)=>[w*c*(1-.13*s),y+h*s,z]);

  // Neck stations are perpendicular to the axis from shoulder to poll.
  loft(26,3,[
    [.733,-.299,.092,.127],[.795,-.352,.142,.17],[.883,-.417,.138,.176],
    [.966,-.485,.125,.162],[1.043,-.546,.108,.145],[1.139,-.596,.087,.108],
    [1.218,-.63,.074,.092],[1.303,-.67,.069,.087],[1.361,-.696,.043,.05]
  ],41,(u,v,[x,y,z])=>{
    const s=sin(tau*u);
    const mantle=blend(hide,umber,.14+.6*smooth((s+.14)/1.12));
    const throat=spot((y-1.156+.25*x*x)/.109,x/.075)*smooth((-s-.06)/.38);
    return fur(blend(mantle,pearl,1.31*throat),u,v);
  },([y,z,w,h],c,s)=>[c*w,y+.493*h*s,z+.87*h*s],-1);

  // Each leg is a single continuous skin, including the carpus and
  // fetlock bends. The paired keratin toes move with the pastern.
  for(const side of [-1,1])for(const fore of [true,false]){
    const m=(fore?50:52)+(side>0?1:0);
    const rings=fore?[
      [.975,-.293,.077,.015,.021],[.924,-.325,.084,.055,.075],
      [.82,-.364,.10,.077,.104],[.747,-.376,.105,.076,.104],
      [.63,-.317,.107,.066,.083],[.572,-.302,.109,.05,.065],
      [.509,-.323,.112,.043,.058],[.405,-.363,.112,.028,.037],
      [.336,-.372,.111,.023,.031],[.303,-.372,.11,.028,.038],
      [.267,-.366,.11,.021,.025],[.178,-.355,.109,.018,.021],
      [.136,-.35,.109,.022,.025],[.115,-.35,.109,.026,.031],
      [.091,-.362,.109,.021,.026],[.056,-.38,.109,.026,.029],
      [.038,-.38,.109,.017,.017]
    ]:[
      [.983,.349,.072,.02,.034],[.932,.358,.09,.063,.097],
      [.821,.362,.093,.091,.157],[.716,.333,.098,.087,.161],
      [.643,.287,.105,.076,.137],[.562,.266,.115,.061,.093],
      [.497,.318,.119,.052,.076],[.427,.394,.121,.039,.06],
      [.372,.435,.12,.03,.042],[.337,.453,.119,.03,.051],
      [.304,.446,.118,.026,.032],[.243,.431,.118,.019,.022],
      [.16,.419,.118,.019,.021],[.123,.413,.118,.026,.031],
      [.106,.409,.118,.026,.03],[.076,.388,.118,.022,.024],
      [.055,.378,.118,.026,.03],[.035,.378,.118,.016,.018]
    ];
    loft(16,2,rings,m,(u,v,[x,y,z])=>{
      const front=sin(tau*u),inner=cos(tau*u)*side;
      let c=blend(dun,hide,.78*smooth((y-.33)/.42));
      c=blend(c,cream,.81*smooth((-inner+.23)/.86)*smooth((.84-y)/.27)+.35*max(front,0));
      c=blend(c,umber,.59*spot((y-.32)/.042,(front+.8)/1.16)+.45*smooth((.12-y)/.07));
      return fur(c,u,v);
    },([y,z,x,w,h],c,s)=>[x*side+c*w,y,z+h*s]);
    const baseX=side*(fore?.109:.118),baseZ=fore?-.38:.378;
    for(const toe of [-1,1]){
      loft(10,1,[
        [.069,0,.008,.008],[.057,-.005,.013,.023],[.026,-.013,.016,.04],
        [.006,-.02,.016,.045],[.001,-.022,.014,.042],[.001,-.022,.001,.002]
      ],m,(u,v)=>blend(umber,coal,smooth(v*2)),([y,z,w,h],c,s)=>
        [baseX+toe*(.015-.005*s)+c*w*(1+.23*s),y,baseZ+z+s*h]);
      g.oval([baseX+.015*toe,.084,baseZ+.042],[.007,.013,.008],m,dusk,8);
    }
  }
  // The dark outer fan is the blacktail's characteristic field mark.
  loft(16,2,[
    [.931,.498,.015,.017],[.885,.543,.039,.043],[.842,.577,.046,.04],
    [.776,.593,.05,.032],[.718,.596,.045,.026],[.672,.604,.029,.016],
    [.643,.614,.002,.003]
  ],46,(u,v)=>fur(blend(pearl,coal,smooth((sin(tau*u)+.09)*5)+smooth((v-.78)*6)),u,v),
  ([y,z,w,h],c,s)=>[c*w,y,z+h*s]);

  // Poll, cheek, tapered nasal bridge, lower jaw and pale chin.
  loft(36,3,[
    [-.578,1.314,.009,.018],[-.606,1.316,.057,.084],[-.654,1.32,.089,.114],
    [-.707,1.323,.099,.127],[-.752,1.315,.098,.124],[-.793,1.304,.087,.112],
    [-.834,1.28,.067,.089],[-.885,1.237,.051,.071],[-.928,1.207,.051,.058],
    [-.959,1.199,.044,.046],[-.972,1.205,.035,.031],[-.978,1.206,.008,.012]
  ],42,(u,v,[x,y,z])=>{
    const s=sin(tau*u),a=abs(x);
    let c=blend(hide,dun,.35+.47*smooth((y-1.28)/.15));
    c=blend(c,dusk,.88*spot(a/.068,(z+.767)/.094)*smooth(s*3));
    c=blend(c,umber,.76*spot(a/.026,(z+.877)/.12)*smooth(s*2.1));
    c=blend(c,pearl,smooth((-s-.4)/.45)+.98*smooth((-z-.887)/.057)*smooth((.51-s)/.58));
    c=blend(c,cream,1.38*spot((z+.792)/.052,(y-1.343)/.043));
    c=blend(c,dusk,.88*spot((z+.831)/.035,(y-1.313)/.015));
    return fur(c,u,v);
  },([z,y,w,h],c,s)=>[w*c*(1-.043*s),y+h*s,z],-1);
  g.oval([0,1.222,-.961],[.048,.032,.029],43,[.162,.129,.126],20);
  strand([[0,1.227,-.99],[0,1.201,-.986],[0,1.185,-.974]],42,coal,()=>.0015);
  for(const side of [-1,1]){
    const position=([x,y,z])=>[x*side,y,z];
    g.oval(position([.029,1.224,-.981]),[.012,.006,.006],43,[.039,.029,.024],12);
    strand([[0,1.183,-.974],[.03,1.18,-.963],[.046,1.181,-.936],
      [.051,1.188,-.908],[.05,1.2,-.884]].map(position),42,coal,v=>.001+.002*sin(v*PI));
    // Slanted almond eyes with a sculpted lower rim, amber iris,
    // horizontal pupil and two separate pinpoints of reflected light.
    const eye=(a,b,h)=>position([.083+.42*a+h*.908,1.345+b+.18*a,-.786+.908*a-.42*h]);
    const lid=(u,v)=>eye(.029*u,.017*v-.002*u*u,.002+.011*(1-u*u-v*v));
    g.grid(20,8,43,(u,v)=>{
      const x=u*2-1,y=(2*v-1)*(1-x*x);
      const c=blend([.4,.201,.062],[.77,.435,.143],.5-.45*y);
      return blend([.038,.025,.026],c,smooth((.69-x*x-y*y)*4)*smooth((abs(y)-.12)*7));
    },(u,v)=>lid(2*u-1,(2*v-1)*sin(PI*u)**.78),-side);
    for(const rim of [-1,1]){
      const loop=Array.from({length:12},(_,i)=>lid(2*i/11-1,rim*sin(PI*i/11)**.78));
      strand(loop,42,rim>0?dusk:umber,v=>.001+.003*sin(PI*v),6,1);
    }
    g.oval(eye(-.005,.006,.013),[.004,.0035,.004],44,pearl,8);
    g.oval(eye(.007,.002,.013),[.0016,.0016,.0016],44,pearl,6);

    // Furred concave ears, dark piping and a pale inner border.
    loft(22,3,[
      [.059,1.378,-.66,.02,.023],[.106,1.406,-.628,.037,.032],
      [.16,1.438,-.597,.054,.029],[.215,1.475,-.578,.052,.024],
      [.264,1.513,-.566,.034,.017],[.291,1.538,-.559,.018,.01],
      [.308,1.552,-.559,.002,.002]
    ],45,(u,v)=>{
      const s=sin(tau*u),c=cos(tau*u);
      let tone=blend(dun,dusk,.75*smooth((v-.53)/.32)+smooth((abs(c)-.71)/.25));
      if(s<0)tone=blend(tone,blend([.625,.341,.263],pearl,smooth((abs(c)-.1)/.57)+.38*v),
        smooth((.935-abs(c))*9)*smooth((.93-v)*8));
      return fur(tone,u,v);
    },([x,y,z,w,h],c,s,v)=>{
      const r=h*s*(s<0?1-1.36*s*s:1);
      return position([x-.55*w*c-.39*r,y+.832*w*c+.027*side*v,z+.92*r]);
    },side);
    // Two paired forks on each swept beam, with a short brow tine.
    // Ridges and irregular ivory tips grow from a dark pearled burr.
    const horn=p=>position([p[0]*(1+.037*side),p[1]+.024*side*(p[1]-1.43),p[2]+.012*side]);
    function beam(points,base,tip,start){
      const path=points.map(horn);
      strand(path,47,(u,v)=>{
        const k=start+v*(1-start),hue=blend([.46,.25,.14],[.97,.787,.453],smooth(k*1.6));
        return tint(blend(hue,[1,.99,.86],smooth((k-.54)/.4)),.968+.032*cos(tau*5*u+v*2));
      },v=>tip+(base-tip)*(1-v)**.68*(1+.048*cos(18*v)),10,4);
      if(tip<.002)g.oval(path.at(-1),[.004,.005,.004],48,pearl,reduced?6:10);
    }
    beam([[.051,1.419,-.69],[.075,1.491,-.65],[.119,1.549,-.572],[.195,1.58,-.544],
      [.266,1.597,-.59],[.313,1.615,-.672],[.314,1.64,-.784],[.287,1.665,-.879],
      [.231,1.702,-.96],[.163,1.75,-1.012]],.027,.001,.03);
    beam([[.077,1.488,-.651],[.091,1.528,-.7],[.081,1.572,-.758],[.072,1.609,-.77]],.014,.001,.35);
    beam([[.194,1.579,-.548],[.218,1.63,-.51],[.227,1.696,-.476],[.209,1.77,-.477],
      [.174,1.868,-.516],[.155,1.922,-.548]],.021,.001,.31);
    beam([[.226,1.685,-.479],[.274,1.741,-.427],[.294,1.8,-.387],[.292,1.854,-.378]],.014,.001,.48);
    beam([[.311,1.617,-.669],[.344,1.69,-.673],[.351,1.757,-.706],
      [.325,1.845,-.738],[.3,1.884,-.764]],.017,.001,.42);
    beam([[.299,1.651,-.844],[.303,1.714,-.847],[.291,1.775,-.888],[.273,1.817,-.907]],.012,.001,.57);
    g.oval(horn([.067,1.471,-.663]),[.033,.022,.035],47,[.496,.306,.178],reduced?8:16);
    for(let j=0;j<(reduced?4:12);j++){
      const a=j*tau/(reduced?4:12);
      g.oval(horn([.067+.029*cos(a),1.47-.012*cos(a)-.013*sin(a),-.664+.03*sin(a)]),
        [.005,.01,.006],47,[.815,.59,.366],6);
    }
  }
  // Match the normals of the neck, scapula and rump to the neighbouring
  // ribcage. Preserve the crease under the brisket when the legs swing.
  const mesh=g.finish(),v=mesh.vertices;
  let end=0;
  while(v[end+9]===40)end+=10;
  for(let i=end;i<v.length;i+=10){
    const neck=v[i+9]===41;
    if((v[i+9]<50&&!neck)||v[i+1]<.55||v[i+1]>1.11)continue;
    let total=0,near=1;
    const avg=[0,0,0,0,0,0];
    for(let j=0;j<end;j+=10){
      const d=(v[i]-v[j])**2+(v[i+1]-v[j+1])**2+(v[i+2]-v[j+2])**2;
      if(d>.011)continue;
      const f=(1-d/.011)**3;
      near=min(near,d);
      total+=f;
      for(let k=0;k<6;k++)avg[k]+=v[j+k+3]*f;
    }
    if(!total)continue;
    const weight=(neck?.72:.93*smooth((v[i+1]-.566)/.158))*smooth((.101-sqrt(near))/.085);
    for(let k=0;k<6;k++)v[i+3+k]+=weight*(avg[k]/total-v[i+3+k]);
    const mag=Math.hypot(v[i+3],v[i+4],v[i+5]);
    if(mag>0)for(let k=3;k<6;k++)v[i+k]/=mag;
  }
  return mesh;
}

// Small shared joint palette. Solve it once per animal, before the
// gallery cameras draw their views. The GPU and software preview receive
// exactly the same foot locks, flexion and independent head/ear timing.
export function stagJoints(motion,time=0,feet,p,pitch=0,yaw=0,size=1,slope=0){
  const [phase,walk,look,eat]=motion;
  const breath=sin(time*1.94+.38*sin(.93*time));
  const flick=(speed,offset)=>smooth((cos(speed*time+offset)-.974)/.026);
  const tail=.024*walk*sin(phase+.85)+.064*(flick(.93,.7)-.67*flick(.93,.38));
  const bob=.012*walk*sin(2*phase-.34)+.0025*breath-.012*eat;
  const sway=.014*walk*sin(phase-.81)+.008*look;
  const nod=walk*(1-eat),browse=sin(time*4.9+sin(3.1*time));
  const bend=(-1.69+1.62*slope+.021*browse)*eat+.022*nod*sin(2*phase+.54)
    +.008*breath-.052*walk-.41*pitch*(1-eat);
  const gaze=(-.85+.049*browse)*eat+.033*nod*sin(2*phase+.13)
    +.027*sin(1.51*time)+.065*abs(look)-.73*pitch*(1-eat);
  const joints=new Float32Array(14*4);
  joints.set([sway,bob,breath,tail,bend,gaze,
    .13*sin(1.35*time)+.33*look-.37*flick(1.18,.65),
    .09*sin(1.72*time+.45)-.33*look+.42*flick(1.42,2.27)]);
  const s=sin(yaw),c=cos(yaw),sp=sin(pitch),cp=cos(pitch);
  for(let j=0;j<4;j++){
    const fore=j<2,side=j%2?1:-1;
    const x=side*(fore?.109:.118),z=fore?-.402:.356;
    let dx=0,dy=0,dz=0,turn=0,curl=0,lift;
    if(feet){
      const foot=feet[j],u=(foot.x-p[0])/size,v=(foot.y-p[1])/size,w=(foot.z-p[2])/size;
      // Invert the actor transform. Undo pitch and yaw on the hoof
      // itself too, so the paired toes stay still through weight transfer.
      const forward=w*c-u*s;
      dx=u*c+w*s-x;dy=v*cp+forward*sp;dz=forward*cp-v*sp-z;
      turn=foot.yaw-yaw;
      lift=foot.lift;
      curl=-.46*lift*(1.34-foot.swing);
    }else{
      // Free-standing rig previews have no world or contact plan.
      const t=phase/tau+(side>0?.5:0)+(fore?.038:.313),q=t-Math.floor(t);
      const support=fore?.675:.695,sw=sat((q-support)/(1-support));
      lift=walk*16*sw*sw*(1-sw)**2;
      dy=.104*lift;dz=.8*walk*(q-.5*support-smooth(sw));
    }

    // Bend in the vertical plane between the shoulder / hip and the
    // foot. Elbows sweep back and the carpus forward, while the stifle
    // and hock flex the opposite way. Straighten when reaching downhill.
    const root=fore?-.364:.362,run=z+dz-root,drop=.82+bob-dy;
    const reach=Math.hypot(drop,run),along=run/reach,down=drop/reach;
    const fold=1-.64*smooth((reach-.81)/.095);
    const elbow=fore?.302:.315,knee=fore?.616:.592;
    const e=(fore?.074+.042*lift:-.098-.066*lift)*fold;
    const k=(fore?.015-.119*lift:.095+.062*lift)*fold;
    const joint=(t,b,y,v)=>[
      sway+(dx-sway)*t,
      .82+bob-drop*t+along*b-y,
      root+run*t+down*b-v
    ];
    joints.set([dx,dy,dz,turn,
      ...joint(knee,k,fore?.315:.335,fore?-.372:.453),curl,
      ...joint(elbow,e,fore?.572:.562,fore?-.302:.266),-pitch],8+12*j);
  }
  return joints;
}

export const stagRig=`
uniform vec4 stagJoints[14];
mat2 buckTurn(float a) {
  float s=sin(a),c=cos(a);
  return mat2(c,s,-s,c);
}
void poseStag(inout vec3 p,inout vec3 n,float m,vec4 motion){
  vec4 body=stagJoints[0],head=stagJoints[1];
  float look=motion.z;
  if(m>=50.){
    bool fore=m<52.;
    int j=2+3*(int(m)-50);
    vec4 foot=stagJoints[j],knee=stagJoints[j+1],elbow=stagJoints[j+2];
    float h=p.y,b=fore?.315:.335,e=fore?.572:.562;
    vec3 d=vec3(body.xy,0.);
    if(h<.82){
      if(h>=e) d=mix(elbow.xyz,d,(h-e)/(.82-e));
      else if(h>=b) d=mix(knee.xyz,elbow.xyz,(h-b)/(e-b));
      else{
        vec3 pin=vec3(sign(p.x)*(fore?.109:.118),0.,fore?-.402:.356);
        float w=clamp((h-.068)/(b-.068),0.,1.);
        vec3 v=p-pin,r=n;
        mat2 curl=buckTurn(knee.w),turn=buckTurn(foot.w),level=buckTurn(elbow.w);
        v.yz=curl*v.yz;r.yz=curl*r.yz;
        v.xz=turn*v.xz;r.xz=turn*r.xz;
        v.yz=level*v.yz;r.yz=level*r.yz;
        d=mix(foot.xyz+v+pin-p,knee.xyz,w);
        n=mix(r,n,w);
      }
    }
    p+=d;
    return;
  }
  if(m==40.){
    p.x*=1.+.023*body.z*(1.-smoothstep(.04,.38,abs(p.z+.05)));
  }else if(m==46.){
    float f=smoothstep(0.,.23,.9-p.y);
    p.x+=f*body.w;p.z+=f*abs(body.w)*.7;
  }else if(m>=41.){
    vec3 root=vec3(0.,.755,-.33);
    vec3 poll=vec3(0.,1.327,-.677);
    float pitch=head.x;
    if(m==41.){
      float k=smoothstep(-.126,.075,dot(p-root,vec3(0.,.855,-.519)));
      mat2 bend=buckTurn(pitch*k),turn=buckTurn(.25*look*k);
      p-=root;
      p.yz=bend*p.yz; n.yz=bend*n.yz;
      p.xz=turn*p.xz; n.xz=turn*n.xz;
      p+=root;
    }else{
      if(m==45.){
        float side=sign(p.x);
        vec2 pin=vec2(side*.067,-.654);
        mat2 ear=buckTurn(side<0.?head.z:head.w);
        p.xz=pin+ear*(p.xz-pin); n.xz=ear*n.xz;
      }
      vec3 hinge=poll-root;
      hinge.yz=buckTurn(pitch)*hinge.yz;
      hinge.xz=buckTurn(.25*look)*hinge.xz;
      mat2 bend=buckTurn(head.y),turn=buckTurn(look);
      p-=poll;
      p.yz=bend*p.yz; n.yz=bend*n.yz;
      p.xz=turn*p.xz; n.xz=turn*n.xz;
      p+=hinge+root;
    }
  }
  p.xy+=body.xy;
}
`;

// Software projection uses the same rest mesh and joint order as GLSL.
// Precompute joint angles once per animal and reuse the destination buffer.
export function poseStagCPU(mesh,motion,target){
  const v=mesh.vertices;
  target.set(v);
  const joints=motion.joints??stagJoints(motion),look=motion[2];
  const [sway,bob,breath,tail,pitch,gaze]=joints;
  const ny=.572*cos(pitch)+.347*sin(pitch),nz=.572*sin(pitch)-.347*cos(pitch);
  const hx=sway-nz*sin(.25*look),hy=.755+bob+ny,hz=-.33+nz*cos(.25*look);
  const sy=sin(gaze),cy=cos(gaze),sx=sin(look),cx=cos(look);
  const legs=Array.from({length:4},(_,i)=>{
    const j=8+12*i,fore=i<2;
    const turn=joints[j+3],curl=joints[j+7],level=joints[j+11];
    return {j,k:fore?.315:.335,e:fore?.572:.562,x:(i%2?1:-1)*(fore?.109:.118),z:fore?-.402:.356,
      st:sin(turn),ct:cos(turn),sr:sin(curl),cr:cos(curl),sl:sin(level),cl:cos(level)};
  });
  for(let i=0;i<v.length;i+=10){
    const m=v[i+9];
    let x=v[i],y=v[i+1],z=v[i+2],a=v[i+3],b=v[i+4],c=v[i+5];
    if(m>=50){
      const {j,k,e,x:px,z:pz,st,ct,sr,cr,sl,cl}=legs[m-50];
      let dx=sway,dy=bob,dz=0;
      if(y>=e){
        const f=sat((.82-y)/(.82-e));
        dx+=(joints[j+8]-dx)*f;dy+=(joints[j+9]-dy)*f;dz=joints[j+10]*f;
      }else if(y>=k){
        const f=(y-k)/(e-k);
        dx=joints[j+4]*(1-f)+joints[j+8]*f;
        dy=joints[j+5]*(1-f)+joints[j+9]*f;
        dz=joints[j+6]*(1-f)+joints[j+10]*f;
      }else{
        const f=sat((y-.068)/(k-.068)),g=1-f;
        const u=x-px,v=y,w=z-pz;
        const h=v*cr-w*sr,l=v*sr+w*cr,q=u*st+l*ct;
        dx=(joints[j]+u*ct-l*st-u)*g+joints[j+4]*f;
        dy=(joints[j+1]+h*cl-q*sl-v)*g+joints[j+5]*f;
        dz=(joints[j+2]+h*sl+q*cl-w)*g+joints[j+6]*f;
        const nh=b*cr-c*sr,nl=b*sr+c*cr,nq=a*st+nl*ct;
        target[i+3]=a*f+(a*ct-nl*st)*g;
        target[i+4]=b*f+(nh*cl-nq*sl)*g;
        target[i+5]=c*f+(nh*sl+nq*cl)*g;
      }
      target[i]=x+dx;target[i+1]=y+dy;target[i+2]=z+dz;
      continue;
    }
    if(m===40||m===46){
      if(m===46){
        const f=smooth((.9-y)/.23);
        x+=f*tail;
        target[i+2]=z+f*.7*abs(tail);
      }else x*=1+.023*breath*(1-smooth((abs(z+.05)-.04)/.34));
      target[i]=x+sway;
      target[i+1]=y+bob;
      continue;
    }
    let tx=hx,ty=hy,tz=hz,sp=sy,cp=cy,st=sx,ct=cx;
    if(m===41){
      y-=.755;z+=.33;
      const k=smooth((.855*y-.519*z+.126)/.201);
      sp=sin(pitch*k);cp=cos(pitch*k);st=sin(.25*look*k);ct=cos(.25*look*k);
      tx=sway;ty=.755+bob;tz=-.33;
    }else{
      if(m===45){
        const side=Math.sign(x),angle=joints[side<0?6:7],s=sin(angle),r=cos(angle);
        const u=x-.067*side,w=z+.654,na=a*r-c*s;
        x=.067*side+u*r-w*s;
        z=-.654+u*s+w*r;
        c=a*s+c*r;a=na;
      }
      y-=1.327;z+=.677;
    }
    const pz=y*sp+z*cp,nz1=b*sp+c*cp;
    target[i]=tx+x*ct-pz*st;
    target[i+1]=ty+y*cp-z*sp;
    target[i+2]=tz+x*st+pz*ct;
    target[i+3]=a*ct-nz1*st;
    target[i+4]=b*cp-c*sp;
    target[i+5]=a*st+nz1*ct;
  }
  return target;
}
