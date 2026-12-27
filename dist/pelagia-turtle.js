import {Mesh} from './pelagia-mesh.js';

const {sin,cos,PI,sqrt,max,min,abs,pow}=Math,tau=2*PI;
const clamp=u=>min(1,max(0,u));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(t){t=clamp(t);return t*t*(3-2*t);}

// Green turtle in metres. The shell is tiled on a disk, then bent into
// the dome. Each scute has its own paint coordinates and bevelled lip.
export function seaTurtle(reduced=false){
  const g=new Mesh(reduced);
  const rim=(degrees,r=.86)=>[r*sin(degrees*PI/180),-r*cos(degrees*PI/180)];
  function shell(x,z,bottom=false){
    const r2=x*x+z*z,h=pow(max(0,1-r2),.89);
    const keel=.011*Math.exp(-69*x*x)*h;
    const height=bottom?-.139*h:.221*h*(1-.186*z)+keel;
    return [.393*x*(1-.19*z),.012+.016*z+height,.02+.51*z];
  }
  let seed=0;
  function plate(points,margin=false){
    const X=points.reduce((v,p)=>v+p[0],0)/points.length;
    const Z=points.reduce((v,p)=>v+p[1],0)/points.length;
    const tone=.71+.089*sin(++seed*5.6)+(margin?.08:0);
    for(let k=0;k<points.length;k++){
      const a=points[k],b=points[(k+1)%points.length];
      const nx=max(2,Math.ceil(18*Math.hypot(b[0]-a[0],b[1]-a[1])));
      const paint=(u,v,p)=>{
        const r=1-(1-v)**1.45;
        if(!reduced)return [p[0]-.393*X*(1-.19*Z),p[2]-.02-.51*Z,r];
        const l=tone+.063*cos(27*u+6*r)+.049*sin(16*r);
        return v===1?[.498,.433,.304]:[.54*l,.484*l,.356*l];
      };
      g.grid(nx,margin?6:9,28,paint,(u,v)=>{
        const t=1-(1-v)**1.45;
        const p=shell(mix(X,mix(a[0],b[0],u),t),mix(Z,mix(a[1],b[1],u),t));
        p[1]+=(margin?.002:.003)*(1-.55*t*t-.45*smooth((t-.89)/.11));
        return p;
      });
    }
  }
  const arc=(a,b,n)=>Array.from({length:n+1},(_,i)=>rim(mix(a,b,i/n)));
  const seams=[[-.55,.233],[-.17,.245],[.206,.23],[.56,.18]];
  const borders=[30,63,90,117,150];
  const tips=[rim(30),[.408,-.362],[.395,.017],[.36,.392],rim(150)];
  const mirror=([x,z])=>[-x,z],joint=i=>[seams[i][1],seams[i][0]];
  for(let i=0;i<5;i++){
    const front=i?[mirror(joint(i-1)),joint(i-1)]:arc(-30,30,4);
    const back=i<4?[joint(i),mirror(joint(i))]:arc(150,210,4);
    plate([...front,tips[i],...back,mirror(tips[i])].filter((p,j,ps)=>
      Math.hypot(p[0]-ps[(j+1)%ps.length][0],p[1]-ps[(j+1)%ps.length][1])>1e-5));
  }
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const row=[tips[i],...arc(borders[i],borders[i+1],2),tips[i+1],joint(i)];
      if(i===0)row.shift();
      if(i===3)row.splice(-2,1);
      plate(side>0?row:row.map(mirror).reverse());
    }
    const angles=[0,15,30,46.5,63,76.5,90,103.5,117,133.5,150,165,180];
    for(let i=0;i<angles.length-1;i++){
      const a=side*angles[i],b=side*angles[i+1];
      plate([rim(a),rim(a,1),rim((a+b)/2,1),rim(b,1),rim(b)],true);
    }
  }
  // Rounded marginal keel, cream plastron, soft shoulder and pelvic folds.
  const ivory=[.925,.864,.709],leather=[.435,.414,.335],ink=[.076,.062,.037];
  g.grid(100,24,29,ivory,(u,v)=>{
    const a=tau*u,r=sin(PI*v*.5);
    const p=shell(r*sin(a),r*cos(a),true);
    p[1]+=.011*max(0,cos(2*a))**3*v**4;
    return p;
  });
  g.grid(120,10,29,[.82,.757,.571],(u,v)=>{
    const a=u*tau,b=PI*(v-.5),p=shell(sin(a),cos(a));
    return [p[0]+.009*sin(a)*cos(b),p[1]+.013*sin(b),p[2]+.009*cos(a)*cos(b)];
  });
  for(const s of [-1,1]){
    g.oval([s*.184,-.039,-.295],[.127,.075,.127],29,leather,24);
    g.oval([s*.148,-.035,.331],[.106,.068,.121],29,leather,20);
    // The long front blades are in section coordinates. Their knobbly
    // leading edge thickens at the wrist, then tapers into a round tip.
    for(const fore of [true,false]){
      g.grid(fore?40:28,fore?60:32,fore?30:31,(u,v,[x,y,z])=>{
        const top=smooth(.94+sin(tau*u)*1.67);
        if(reduced){
          const k=top*(.79+.171*cos(49*v+13*u)+.082*sin(83*v-31*u));
          return [.934-.74*k,.853-.65*k,.671-.51*k];
        }
        return fore?[16*v+1.45*sin(PI*v),z*24+v,top]:[abs(x)*25,(z-.318)*24,top];
      },(u,v)=>{
        const a=tau*u,c=cos(a),b=sin(a);
        if(fore){
          const taper=sqrt(max(0,1-v**13));
          const width=(.083-.015*sin(2*PI*v)+.025*sin(PI*v)-.018*v*v)*taper;
          const height=(.052*(1-v)**2.5+.014)*taper;
          const edge=c<0?.0024*sin(134*v)*c**8*taper:0;
          return [s*(root+span*v),height*b*(1-.36*c)-.011*taper*c*c,
            width*c+edge+.031*smooth((v-.63)/.37)];
        }
        const tip=sqrt(max(0,1-v**8)),chord=(.046+.042*smooth(v*6)+.015*sin(PI*v)-.028*v)*tip;
        return [s*(.14+.136*v-.87*chord*c),
          -.047+.016*v+(.043*(1-v)+.012)*tip*b-.013*tip*c*c,
          .289+.322*v+.5*chord*c];
      },-s);
    }
  }
  // Sectioned skull and wrinkled throat. The chin retracts under a
  // slightly overhanging beak. Keep the eyes set into the side planes.
  const skull=[
    [.326,.127,-.052,.083],[.414,.117,-.042,.086],[.472,.102,-.029,.085],
    [.512,.089,-.015,.075],[.555,.087,-.006,.074],[.586,.099,.003,.086],
    [.631,.107,.013,.094],[.676,.105,.018,.095],[.714,.096,.017,.089],
    [.754,.082,.011,.078],[.785,.066,.007,.062],[.807,.042,-.002,.047],
    [.819,.028,-.009,.035],[.825,0,-.016,0]
  ];
  function head(u,v){
    const t=v*(skull.length-1),i=min(skull.length-2,Math.floor(t));
    const [z,w,y,h]=skull[i].map((a,j)=>mix(a,skull[i+1][j],t-i)),a=tau*u;
    const folds=z*285+2.7*sin(a)+1.1*cos(3*a+z*42);
    const fold=1+(.023*sin(folds)-.012*cos(1.74*folds))*smooth((.602-z)*24);
    const x=w*cos(a)*fold*(1+.12*sin(a)**2);
    return [x,y+h*sin(a)*fold,-z];
  }
  g.grid(64,104,32,(u,v,[x,y,z])=>{
    const top=smooth((sin(tau*(u-.25))+.50)*2.15)*smooth((-z-.456)*9);
    if(reduced){
      const dark=top*(.864+.185*sin(57*u+31*v)+.134*cos(23*u-42*v));
      return [.92-.68*dark,.839-.608*dark,.696-.508*dark];
    }
    // Put the only polar texture seam underneath the jaw.
    const angle=u-.25;
    return [angle*12,-z*22,top];
  },(u,v)=>head(u-.25,v),-1);
  for(const s of [-1,1]){
    const lip=t=>[s*.081*sin(1.54*t),-.014-.013*(1-t)**5-.009*t*t,-.831+.089*t*t];
    for(const jaw of [-1,1]){
      g.grid(30,14,33,jaw===1?[.717,.609,.423]:ivory,(u,v)=>{
        const [x,y,z]=lip(u),bevel=sin(v*PI);
        return [x*(1+.056*bevel-.18*v*v),y+jaw*(.0014+(jaw<0?.041:.051)*sin(v*PI*.57))*(1-.41*u),
          z+.038*v*v-.002*bevel+(jaw<0?.006:0)];
      },s*jaw);
    }
    g.tube(Array.from({length:25},(_,i)=>lip(i/24)),t=>.0028*(1-.62*t),33,ink);
    g.oval([s*.025,.048,-.796],[.007,.0046,.006],33,ink,16);
    // A raised brow shields the upper part of a deep black cornea.
    const eye=(x,y,z)=>[s*(.093+.866*x+.5*z),.037+y,-.711-.5*x+.866*z];
    g.grid(48,16,33,(u,v)=>{
      const a=tau*u,h=sin(a);
      const k=.34+.28*h+.063*cos(5*a);
      return [.173+.39*k,.137+.34*k,.089+.21*k];
    },(u,v)=>{
      const a=tau*u,b=tau*v;
      return eye(.001+.009*sin(b)-.006*cos(b)+.003*sin(a),(.032+.009*cos(b))*sin(a),(.038+.010*cos(b))*cos(a));
    },-s);
    g.grid(52,22,34,(u,v)=>{
      const r=sin(v*PI*.5),k=.73+.17*cos(u*183)+.096*cos(u*91);
      return r>.91||r<.65?[.037,.031,.021]:[.382*k,.275*k,.133*k];
    },(u,v)=>{
      const a=tau*u,b=PI*v*.5;
      return eye(.015*cos(b)+.002,.028*sin(a)*sin(b),.033*cos(a)*sin(b));
    },s);
    g.oval(eye(.0158,.009,-.009),[.0018,.0024,.0027],34,[.84,.93,.97],10);
  }
  return g.finish();
}

// Five stages observed in free-swimming green turtles (PMC9622894,
// figs. 5–7). These are hand-set joint targets in degrees, not a replay.
// Cycle, humerus elevation/sweep, blade elevation/sweep, twist, tip flex.
// The elbow leads the wrist out of the backsweep. On the much longer
// return the foil rolls edge-on before the next loaded stroke.
const cycle=[
  [0,      16,-34,  53,-12, -72,   4],
  [.103,   -9,-32,  -4,-10, -71,  19],
  [.197,  -42,-23, -69,  4, -52,  13],
  [.292,  -42, -7,-105, 37, -23,  -5],
  [.387,  -21, -5,-112, 56,   0, -13],
  [.478,  -17,-14, -80, 48,  20, -15],
  [.577,  -12,-25, -40, 26,  28, -11],
  [.703,    4,-33,   9, 10,  28, -15],
  [.86,    17,-36,  51, -6,  28,  -7],
  [.932,   18,-36,  57,-10, -21,  -2]
];
const count=12,root=.152,span=.738;
function stroke(phase){
  const t=phase/tau-Math.floor(phase/tau),n=cycle.length;
  let j=n-1;
  while(cycle[j][0]>t)j--;
  const a=cycle[(j+n-1)%n],b=cycle[j],c=cycle[(j+1)%n],d=cycle[(j+2)%n];
  const gap=(a,b)=>b[0]-a[0]+(b[0]<a[0]?1:0);
  const dt=gap(b,c),u=(t-b[0])/dt;
  const slope=(v,w)=>v*w>0?2*v*w/(v+w):0;
  return b.map((value,k)=>{
    const rate=(c[k]-value)/dt;
    const enter=slope((value-a[k])/gap(a,b),rate),exit=slope(rate,(d[k]-c[k])/gap(c,d));
    return PI/180*(mix(value,c[k],smooth(u))+dt*u*(1-u)*((1-u)*enter-u*exit));
  });
}

// Integrate an inextensible chain at the midpoints. Store centre, normal
// and trailing axis per section for both the software and GPU passes.
export function turtleRig(phase,bank,out=new Float32Array(24*(count+1))){
  for(const side of [-1,1]){
    const [,upper,reach,lower,sweep,twist,flex]=stroke(phase+.033*side);
    let x=root,y=-.088,z=-.34,k=side<0?0:12*(count+1);
    for(let j=0;j<=2*count;j++){
      const v=j/(count*2),elbow=smooth((v-.155)/.355),tip=smooth((v-.59)/.41);
      const lift=mix(upper,lower,elbow)+tip*flex+bank*side*elbow*.13;
      const rake=mix(reach,sweep,elbow)+tip*.27;
      const a=cos(lift),b=sin(lift),c=cos(rake),d=sin(rake);
      if(j%2){
        x+=a*c*span/count;y+=b*c*span/count;z+=d*span/count;
      }else{
        const roll=twist*smooth((v-.10)/.72),e=cos(roll),f=sin(roll);
        out[k]=x;out[k+1]=y;out[k+2]=z;
        out[k+4]=-b*e-a*d*f;out[k+5]=a*e-b*d*f;out[k+6]=c*f;
        out[k+8]=b*f-a*d*e;out[k+9]=-a*f-b*d*e;out[k+10]=c*e;
        k+=12;
      }
    }
  }
  return out;
}

export const turtleVertexGLSL=`
    L=pos;
    float side=sign(pos.x),beat=pose.w;
    if(kind==30){
      float v=clamp((abs(pos.x)-${root})*${count/span},0.,${count}.);
      int i=min(int(v),${count-1});
      float f=v-float(i);
      int j=i*3+(side<0.?0:${3*(count+1)});
      vec3 o=mix(paddle[j],paddle[j+3],f).xyz;
      vec3 up=mix(paddle[j+1],paddle[j+4],f).xyz;
      vec3 aft=mix(paddle[j+2],paddle[j+5],f).xyz;
      P=o+pos.y*up+pos.z*aft;
      N=normalize(side*N.x*cross(up,aft)+N.y*up+N.z*aft);
      P.x*=side;N.x*=side;
    }else if(kind==31){
      vec3 pivot=vec3(.145,-.039,.322);
      P.x*=side;N.x*=side;
      P-=pivot;
      float w=smoothstep(-.05,.12,P.z);
      float heel=w*(.095*sin(beat-.76+side)-.23*pose.z*side);
      float sweep=w*(.092*cos(beat+side)+.24*pose.z*side);
      P.yz=spin(heel)*P.yz;N.yz=spin(heel)*N.yz;
      P.xz=spin(sweep)*P.xz;N.xz=spin(sweep)*N.xz;
      P+=pivot;P.x*=side;N.x*=side;
    }else if(kind>=32){
      float w=smoothstep(.407,.565,-P.z);
      float turn=w*(.046*sin(beat-.66)-.17*pose.z);
      float nod=w*(.036+.048*sin(beat-1.1));
      P.z+=.446;
      P.yz=spin(nod)*P.yz;N.yz=spin(nod)*N.yz;
      P.xz=spin(turn)*P.xz;N.xz=spin(turn)*N.xz;
      P.z-=.446;
    }
    mat3 m=orientation(pose.x,pose.y,pose.z);
    P=animal.xyz+m*P;N=m*N;
`;

export const turtleMaterialGLSL=`
    vec2 q=L.xz+L.y*vec2(.42,.86);
    float grit=noise(217.*q);
    float detail=1.-smoothstep(.004,.027,length(fwidth(L)));
    if(kind==28){
      // Low-contrast growth lines run through islands of horn, abrasion
      // and algae. Wear crosses the scutes. Only the grain resets per plate.
      vec2 origin=L.xz-C.xy;
      float r=C.z,seed=noise(origin*17.);
      vec2 uv=L.xz+.012*(vec2(noise(q*26.),noise(q*39.))-.5);
      float cloud=noise(uv*8.+3.),patches=noise(uv*28.);
      float scale=length(vec2(L.x/.393/(1.-.37*(L.z-.02)),(L.z-.02)/.51));
      vec2 grain=C.xy+vec2(.074*(seed-.5),-.115)+.012*(patches-.5);
      float fibre=noise(vec2(grain.x*78./max(.6,1.-3.1*grain.y),grain.y*17.));
      float growth=.018*sin(r*64.+4.*patches)+.012*cos(r*178.+5.*cloud);
      float horn=.27*cloud+.29*patches+.153*fibre+.14*noise(q*66.)+.13*seed;
      horn+=detail*(growth+.11*(grit-.5));
      vec3 shell=mix(vec3(.039,.025,.016),vec3(.385,.196,.068),smoothstep(.32,.78,horn));
      float algae=smoothstep(.23,.82,.54*noise(q*9.)+.32*patches+.14*grit);
      shell=mix(shell,vec3(.098,.104,.054)*(.55+.96*patches),.87*algae);
      float fleck=smoothstep(.67,.89,.28*cloud+.45*noise(uv*87.)+.27*grit);
      shell+=vec3(.20,.168,.114)*fleck;
      float wear=noise(q*37.+seed);
      shell=mix(shell,vec3(.371,.262,.137),.36*smoothstep(.76,.98,scale)*wear);
      float aa=clamp(fwidth(r)*.54,.004,.095);
      float lip=smoothstep(.963-aa,.963+aa,r+.017*(grit-.5));
      float joint=smoothstep(.979-aa,1.+aa,r);
      base=mix(shell,vec3(.62,.47,.26),lip*(.12+.54*wear))*(1.-.77*joint);
      base=mix(base,vec3(.584,.473,.292),.63*smoothstep(.973,.996,scale));
      n=bump(n,horn-.26*joint+.041*grit,.0022*detail);
      spec=.086+.045*wear;gloss=31.;
    }else if(kind==30||kind==31||kind==32){
      // Polygonal scales over the paddles and head, breaking down into
      // folded pebbly skin at the neck. Dark centres sit inside pale edges.
      bool head=kind==32;
      float face=head?smoothstep(.533,.635,-L.z):1.;
      vec2 uv=C.xy;
      uv+=.25*vec2(noise(uv*.86),noise(uv*.72+12.));
      vec2 cell=floor(uv),f=fract(uv);
      float first=5.,second=5.,mottle=0.;
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
        vec2 d=vec2(i,j),s=cell+d;
        vec2 p=d+.5+.79*(vec2(hash(s),hash(s+12.))-.5)-f;
        float r=dot(p,p);
        if(r<first){second=first;first=r;mottle=hash(s+3.1);}
        else second=min(second,r);
      }
      float edge=sqrt(second)-sqrt(first);
      float aa=clamp(.55*fwidth(edge),.023,.25);
      float width=.049+.071*grit+.044*mottle;
      float tile=smoothstep(width-aa,width+aa,edge-.45*max(0.,first-.25));
      float pigment=head?C.z:mix(.145+.41*mottle*mottle,C.z,smoothstep(.0,.7,C.z));
      float marks=pigment*mix(.74,tile,detail);
      vec3 scale=mix(vec3(.016,.012,.008),vec3(.128,.098,.068),mottle*mottle);
      vec3 cream=mix(vec3(.385,.331,.211),vec3(.95,.867,.681),noise(49.*q));
      base=mix(cream,scale,marks)*(.70+.29*grit+.18*noise(q*53.));
      if(head){
        float folds=.5+.5*sin(-L.z*285.+2.7*sin(6.283*C.x/12.)+1.1*cos(1.571*C.x-42.*L.z));
        vec3 neck=mix(vec3(.107,.079,.05),cream,.19+.61*noise(q*84.));
        neck*=.66+.34*folds+.18*grit;
        base=mix(neck,base,face)*(.38+.62*smoothstep(.405,.594,-L.z));
      }else{
        float root=kind==30?smoothstep(.24,.49,abs(L.x)):smoothstep(.335,.49,L.z);
        float freckle=detail*smoothstep(.48,.92,noise(89.*q))*(1.-C.z);
        base*=.44+.56*root;
        base*=1.-.52*freckle;
      }
      n=bump(n,tile*.62+grit*.38,.0014*detail);
      spec=.066;gloss=35.;
    }else if(kind==29){
      vec2 uv=vec2(abs(L.x),L.z);
      float rib=abs(fract(6.28*(uv.y+.31*uv.x*uv.x+.007*noise(q*31.)))-.5);
      float line=min(rib*.16,uv.x);
      float seam=1.-smoothstep(.001,.005+fwidth(line),line);
      float specks=smoothstep(.52,.81,noise(q*26.)*.64+.36*grit)*(1.-smoothstep(.01,.075,-L.y));
      base=C*C*(.74+.27*noise(q*15.)+.14*grit)*(1.-.46*seam*smoothstep(.044,.112,-L.y)-.53*specks);
      n=bump(n,grit*.2-seam*.67,.0011*detail);
      spec=.061;
    }else{
      base=C*C;
      if(kind==33)base*=.78+.26*grit+.17*noise(q*80.);
      spec=kind==34?.32:.061;gloss=kind==34?105.:32.;
    }
    emission=base*vec3(.254,.278,.223)*(.79+.42*max(0.,-n.y));
`;

// The operator's software renderer uses the same metre-scale pivots and
// timing with reduced geometry and vertex colours in place of the shader.
export function previewTurtle(mesh,{p,yaw,pitch,bank,phase}){
  const {vertices:v,indices}=mesh;
  const rig=turtleRig(phase,bank,mesh.rig);mesh.rig=rig;
  const points=mesh.points??=new Float32Array(v.length*.4);
  const screen=mesh.screen??=new Float32Array(points.length);
  const a=cos(yaw),b=sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(bank),f=sin(bank);
  for(let i=0,j=0;i<v.length;i+=10,j+=4){
    let x=v[i],y=v[i+1],z=v[i+2];
    const kind=v[i+9],side=Math.sign(x);
    if(kind===30){
      const s=clamp((abs(x)-root)/span)*count,l=min(count-1,Math.floor(s)),f=s-l;
      const k=12*(l+(side<0?0:count+1));
      const axis=h=>mix(rig[k+h],rig[k+h+12],f);
      x=side*(axis(0)+axis(4)*y+axis(8)*z);
      const Y=axis(1)+axis(5)*y+axis(9)*z;
      z=axis(2)+axis(6)*y+axis(10)*z;y=Y;
    }else if(kind===31){
      x=abs(x)-.145;y+=.039;z-=.322;
      const w=smooth((z+.05)/.17);
      const sweep=w*(.092*cos(phase+side)+.24*bank*side);
      const twist=w*(.095*sin(phase-.76+side)-.23*bank*side);
      const Y=y*cos(twist)-z*sin(twist);
      z=y*sin(twist)+z*cos(twist);
      y=Y-.039;
      const X=x*cos(sweep)-z*sin(sweep);
      z=.322+x*sin(sweep)+z*cos(sweep);
      x=side*(.145+X);
    }else if(kind>=32){
      const w=smooth((-z-.407)/.158),turn=w*(.046*sin(phase-.66)-.17*bank),nod=w*(.036+.048*sin(phase-1.1));
      z+=.446;
      const Z=y*sin(nod)+z*cos(nod);
      y=y*cos(nod)-z*sin(nod);
      z=x*sin(turn)+Z*cos(turn)-.446;
      x=x*cos(turn)-Z*sin(turn);
    }
    const right=x*e-y*f,up=x*f+y*e,back=z*c+up*d;
    points[j]=p[0]+a*right-b*back;
    points[j+1]=p[1]+up*c-z*d;
    points[j+2]=p[2]+b*right+a*back;
    const sky=(v[i+4]*e+v[i+3]*f)*c-v[i+5]*d;
    const light=.825+.167*sky+.054*sin(17*x-22*z+phase);
    points[j+3]=(v[i+6]*light*209|0)|((12+v[i+7]*light*221)<<8)|((24+v[i+8]*light*220)<<16);
  }
  return {points,indices,screen,opaque:indices.length};
}
