import {Mesh} from './pelagia-mesh.js';

const {sin,cos,PI,sqrt,max,min,abs,pow}=Math,tau=2*PI;
const clamp=u=>min(1,max(0,u));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(t){t=clamp(t);return t*t*(3-2*t);}

// Green turtle in metres. The shell is tiled on a disk, then bent into
// the dome. Each scute has its own paint coordinates and bevelled lip.
export function seaTurtle(reduced=false,chart){
  const g=new Mesh(reduced);g.chart=chart;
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
  const ivory=[.925,.864,.709],leather=[.435,.414,.335];
  g.part='belly';
  // Match the rim's angular samples so the unwrapped edges meet exactly.
  g.grid(120,24,29,ivory,(u,v)=>{
    const a=tau*u,r=sin(PI*v*.5);
    const p=shell(r*sin(a),r*cos(a),true);
    p[1]+=.011*max(0,cos(2*a))**3*v**4;
    return p;
  });
  g.part='rim';
  g.grid(120,10,29,[.82,.757,.571],(u,v)=>{
    const a=u*tau,b=PI*(v-.5),p=shell(sin(a),cos(a));
    return [p[0]+.009*sin(a)*cos(b),p[1]+.013*sin(b),p[2]+.009*cos(a)*cos(b)];
  });
  for(const s of [-1,1]){
    g.part='joints';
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
  turtleHead(g,reduced);
  const mesh=g.finish();
  return chart?Object.assign(mesh,chart.finish()):mesh;
}

// Silhouette measured in millimetres from the nose. Each station holds
// distance aft, half width, crown and chin. The cheek is broader above
// the lower jaw. A monotone curve keeps the blunt muzzle and chin smooth.
const headProfile=[
  [0,0,-13,-13],[1,14,5,-32],[5,31,17,-45],[12,46,27,-52],
  [23,58,36,-60],[45,73,53,-66],[71,86,70,-71],[98,94,79,-75],
  [136,101,85,-82],[174,102,85,-90],[218,99,83,-93],[252,93,80,-93],
  [283,87,71,-85],[319,88,56,-88],[367,102,51,-111],
  [426,116,44,-128],[514,127,31,-135]
];
function section(d){
  const n=headProfile.length-1;
  let j=0;
  while(j<n-1&&headProfile[j+1][0]<d)j++;
  const b=headProfile[j],c=headProfile[j+1],h=c[0]-b[0],t=clamp((d-b[0])/h);
  function span(k){
    const sec=i=>(headProfile[i+1][k]-headProfile[i][k])/(headProfile[i+1][0]-headProfile[i][0]);
    const avg=(x,y)=>x*y<=0?0:2*x*y/(x+y);
    const m=sec(j),a=j?avg(sec(j-1),m):m,e=j<n-1?avg(m,sec(j+1)):m;
    return mix(b[k],c[k],smooth(t))+h*t*(1-t)*(a*(1-t)-e*t);
  }
  const top=span(2),chin=span(3);
  return [span(1),.5*(top+chin),.5*(top-chin)];
}

// The centres of the shields wrap over the crown, down the cheek and
// into smaller dark spots at the jaw. Mirror the arrangement across the
// skull. Surface pigment and weathering vary independently on each side.
const shields=[
  [21,22],[52,58],[109,42],[163,59],[196,66],[230,67],
  [50,87],[124,94],[207,104],[39,132],[113,151],[196,163],
  [83,3],[139,18],[181,19],[228,27],[139,-8],[178,-8],[229,-11],
  [133,-20],[162,-23],[194,-20],[232,-29],
  [114,-47],[147,-50],[180,-51],[203,-44],[235,-57],
  [158,-68],[201,-65],[165,-99],[227,-100],[39,6],[47,10],[51,20],[58,21],[65,25],[70,30],[76,24],
  [81,29],[89,22],[98,24],[112,22],[38,-7],[47,-23],[60,-27],[77,-31],[94,-31]
];
function mouthAt(t){return -41-13*(1-Math.exp(-t/25))-.137*t;}
function faceWidth(d,y,sectionAtD=section(d)){
  const [w,m,h]=sectionAtD;
  const k=h?(y-m)/h:0;
  const mouth=Math.exp(-((y-mouthAt(d))**2)/19)*(1-smooth((d-90)/60));
  return max(0,w*pow(max(0,1-abs(k)**2.45),1/2.45)*(1+.047*k)-1.15*mouth);
}

function turtleHead(g,reduced){
  function skull(u,v){
    const d=514*v*v,a=tau*(u-.25),profile=section(d),[,m,h]=profile;
    const y=m+h*sin(a),x=faceWidth(d,y,profile);
    // Bilateral nasal pits let the light graze the raised leading rim.
    const nostril=y>0?2.2*Math.exp(-((d-8)**2/19+(x-23)**2/34)):0;
    const folds=d*.285+2.7*sin(a)+1.1*cos(3*a-d*.042);
    const w=smooth((d-239)/91),f=1+w*(.023*sin(folds)-.012*cos(1.74*folds));
    return [(cos(a)<0?-1:1)*x*f*.001,(m+(y-m)*f-nostril)*.001,(d-840)*.001];
  }
  // Chart coordinates extend past the profile to keep the markings at
  // full scale across the short snout and the flattened top of the head.
  g.grid(80,136,32,(u,v,[x,y,z])=>{
    const d=840+z*1000,h=y*1000;
    const side=abs(x)*1000;
    const a=d+min(0,side-44)*smooth((42-d)/43)*.29;
    const b=h+max(0,82-side)*smooth((h-36)/47)*.89-max(0,75-side)*smooth((-h-27)/30)*.82;
    if(!reduced)return [a,b,h-mouthAt(d)];
    let first=1e5,second=1e5;
    for(const [i,j] of shields){
      const r=(a-i)**2+(b-j)**2;
      if(r<first){second=first;first=r;}else second=min(second,r);
    }
    const pigment=smooth((sqrt(second)-sqrt(first))/6)*smooth((h-6+d*.55)/6)
      *(1-smooth((d-240)/36))*(1-smooth((-b-62)/15));
    const k=pigment*(1-.4*smooth((h-27)/24));
    const seam=abs(h-mouthAt(d)),jaw=(1-smooth((d-83)/61))*(1-smooth((h-3+d*.55)/6));
    const light=(1-.29*jaw)*(1-.54*jaw*(1-smooth(seam/6)));
    return [(.816-.68*k)*light,(.802-.62*k)*light,(.658-.51*k)*light];
  },skull);
  for(const s of [-1,1]){
    // The opening has a rounded anterior corner and tapers towards the
    // temple. The lid and cornea share one tangent frame on the cheek.
    function orbit(long,short,relief){
      const d=80+.837*long-.547*short,h=-3+.547*long+.837*short;
      return [s*(faceWidth(d,h)+relief)*.001,h*.001,(d-840)*.001];
    }
    function lid(u,r,relief){
      const a=tau*u,x=cos(a),y=sin(a);
      const long=(22+19*r)*x-2.5*r+2*r*y;
      const short=(10.5+15*r)*y*(1-(.37-.36*r)*x*x-.16*x)-1.2*x*x+2.1*sin(3*a)*r+1.2*r*sin(4*a);
      return orbit(long,short,relief);
    }
    g.grid(64,26,33,(u,r)=>{
      const crease=pow(.5+.5*cos(21*r+1.61*sin(tau*u)+1.62*sin(4*tau*u)),6);
      const fold=.93-.34*crease+.046*cos(12*r+2*cos(3*tau*u))+.046*cos(9*tau*u);
      const dark=.17*smooth((r-.62)/.2)*smooth((sin(tau*u)-.1)/.18)*smooth((sin(tau*14*u)+.28)/.66);
      const k=fold*(1-.85*dark)*(.48+.52*smooth(r*18))*(1-.21*smooth((r-.65)/.32));
      return [k*.938,k*.921,k*.766];
    },(u,r)=>{
      const bulge=4.6*(1-smooth(r))+.47*sin(5.9*PI*r+sin(tau*u))*Math.exp(-1.1*r);
      return lid(u,r,bulge+1.42*sin(tau*u)*(1-r)-.73*smooth((r-.83)/.17));
    },s);
    g.grid(64,18,34,(u,r)=>{
      const x=r*23*cos(tau*u),y=r*11.6*sin(tau*u);
      const l=Math.hypot(x,y),k=smooth((l-5.1)/1.32)*(.77+.086*cos(u*147)+.056*sin(83*u)+.21*sin((l-7)*2.2));
      const glint=smooth((x-8)/10);
      return [.017+.087*k+.27*glint,.027+.223*k+.43*glint,.044+.253*k+.54*glint];
    },(u,r)=>{
      const a=tau*u,x=cos(a),y=sin(a);
      const long=23*x*r,short=(11.6*y*(1-.37*x*x-.24*x)-1.2*x*x)*r;
      return orbit(long,short,8.16-4.84*r*r+1.41*y*r);
    },s);
  }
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
    if(heroShape.x>0.){
      float width=heroShape.x,len=heroShape.y,arm=heroShape.z;
      if(kind==30){
        float v=clamp((abs(pos.x)-.152)*12./.738,0.,12.);
        int i=min(int(v),11),j=i*3+(side<0.?0:39);
        vec3 o=mix(paddle[j],paddle[j+3],v-float(i)).xyz;
        float root=.152*width+.115*max(0.,width-arm);
        P.x+=side*(root-.152+(o.x-.152)*(arm-1.));
        P.y+=(o.y+.088)*(arm-1.);
        P.z+=-.34*(len-1.)+(o.z+.34)*(arm-1.);
        float h=(P.z/len-.02)/.51,r=sq(P.x/width/.393/(1.-.19*h))+h*h;
        P.y=mix(min(P.y,.009+.016*h),P.y,smoothstep(1.,1.16,r));
      }else{
        float head=kind>=32?smoothstep(.4,.54,-pos.z):0.;
        P.x*=mix(width,1.,head);
        P.z=P.z*len+(P.z+.47)*(1.-len)*head;
        N=normalize(N/vec3(mix(width,1.,head),1.,mix(len,1.,head)));
      }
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
    }else if(kind==32){
      // A varying field of large forehead shields, smaller cheek scales
      // and pebbled neck. Every feature uses rest space through the nod.
      float d=840.+1000.*L.z,y=1000.*L.y;
      vec2 uv=C.xy;
      vec2 pores=uv+.18*vec2(L.x*1000.,abs(L.x)*1000.);
      float grain=noise(pores*.32);
      float fine=noise(pores*.69);
      float wash=noise(pores*.066);
      float age=noise(pores*.112+grain*.39);
      uv+=1.8*(vec2(noise(uv*.085),noise(uv*.108+46.))-.5)+.56*(grain-.5);
      const vec2 marks[${shields.length}]=vec2[](${shields.map(([d,h])=>'vec2('+d+'.,'+h+'.)').join(',')});
      float first=1.e5,second=1.e5;
      vec2 shield=vec2(0.);
      for(int j=0;j<${shields.length};j++){
        vec2 delta=marks[j]-uv;
        float r=dot(delta,delta);
        if(r<first){second=first;first=r;shield=marks[j];}
        else second=min(second,r);
      }
      float gap=sqrt(second)-sqrt(first);
      vec2 orbital=uv-vec2(80.,-3.);
      orbital=vec2(dot(orbital,vec2(.837,.547)),dot(orbital,vec2(-.547,.837)));
      float surround=1.-smoothstep(.77,1.15,length(orbital/vec2(61.,46.)));
      float thick=1.38+1.16*grain+.76*fine+.138*max(0.,-17.-y)+.47*surround;
      float aa=clamp(fwidth(gap)*.55,.65,4.8);
      float edge=smoothstep(thick-aa,thick+aa,gap-.51*max(0.,sqrt(first)-16.+11.*surround));
      float beakHeight=7.-.573*d-5.1*exp(-sq((d-56.)/24.));
      float jaw=smoothstep(-1.,1.8,y-beakHeight+1.8*age)*(1.-smoothstep(65.,79.,-uv.y));
      float chips=smoothstep(.48,.86,.36*grain+.34*fine+.16*age+.22*wash);
      float dye=hash(shield);
      float ageMask=.39*dye+.29*wash+.24*age+.22*grain;
      vec3 bone=mix(vec3(.614,.709,.477),vec3(.99,1.,.794),.26*wash+.38*grain+.36*age);
      float olive=smoothstep(27.,44.,y+17.*ageMask-9.+11.*(dye-.5));
      float myrtle=smoothstep(42.,51.,y+16.*(chips-.5)+8.*(age-.5));
      vec3 pigment=mix(vec3(.004,.013,.011),vec3(.026,.055,.044),ageMask);
      pigment=mix(pigment,mix(vec3(.051,.058,.041),vec3(.243,.156,.074),ageMask),olive);
      pigment*=.63+.48*age+.38*fine+.13*wash;
      pigment+=vec3(.325,.312,.137)*chips*smoothstep(165.,242.,d);
      pigment=mix(pigment,pigment*vec3(.43,.64,.28),smoothstep(219.,246.,d));
      pigment=mix(pigment,vec3(.123,.103,.042),smoothstep(10.,33.,y+18.*(grain-.5))*(1.-smoothstep(34.,43.,d)));
      pigment*=1.-.59*(1.-myrtle)*smoothstep(.24,.71,1.2*grain+fine-.61);
      float spot=mix(.80,edge,detail)*jaw;
      float lid=length(orbital/vec2(42.,23.));
      spot*=smoothstep(.92,1.034,lid);
      vec3 cheek=mix(bone,pigment,spot);
      cheek*=.62+.38*smoothstep(.12,1.71+fwidth(gap),gap);
      cheek*=.54+.46*smoothstep(.91,1.07,lid);
      // The horny rhamphotheca forms the entire lower muzzle. Its thin
      // closed cutting edge runs close to the chin, below the eye.
      vec3 keratin=mix(vec3(.152,.137,.121),vec3(.315,.314,.226),.25*wash+.26*grain+.27*age+.22*fine);
      float beak=(1.-smoothstep(104.,149.,d))*(1.-smoothstep(-6.,-1.,y-beakHeight+1.8*age));
      float mouth=1.-smoothstep(.21,1.7+fwidth(C.z),abs(C.z));
      cheek=mix(cheek,keratin,beak*smoothstep(-8.,-1.,C.z))*(1.-.68*mouth*(1.-smoothstep(78.,132.,d)));
      float folds=.5+.5*sin(d*.386+1.1*sin(y*.047+d*.16)+1.8*sin(y*.051+d*.03)+1.59*age);
      float crease=pow(folds,10.)*smoothstep(217.,255.,d);
      float pebble=smoothstep(.539,.648,noise(vec2(d*.198,y*.118))+.25*(grain-.5));
      vec3 neck=bone*(.76+.22*folds+.21*grain-.62*crease)*(1.-pebble*smoothstep(-53.,0.,y)*.95);
      base=mix(cheek,neck,smoothstep(242.,255.,d+10.*age))*(.39+.61*smoothstep(.405,.596,-L.z));
      float nare=length(vec2((1000.*abs(L.x)-23.)*.74,d-8.));
      float pit=(1.-smoothstep(1.62,3.82,nare))*smoothstep(0.,17.,y);
      base*=1.-.981*pit;
      base*=.87+.23*fine+.087*grain;
      n=bump(n,.56*edge*jaw+.22*grain+.16*age+.143*fine-.47*mouth-.57*crease-.89*pit,.0016*detail);
      spec=.049;gloss=36.;
    }else if(kind==30||kind==31){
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
      float pigment=mix(.145+.41*mottle*mottle,C.z,smoothstep(.0,.7,C.z));
      float marks=pigment*mix(.74,tile,detail);
      vec3 scale=mix(vec3(.016,.012,.008),vec3(.128,.098,.068),mottle*mottle);
      vec3 cream=mix(vec3(.385,.331,.211),vec3(.95,.867,.681),noise(49.*q));
      base=mix(cream,scale,marks)*(.70+.29*grit+.18*noise(q*53.));
      float root=kind==30?smoothstep(.24,.49,abs(L.x)):smoothstep(.335,.49,L.z);
      float freckle=detail*smoothstep(.48,.92,noise(89.*q))*(1.-C.z);
      base*=.44+.56*root;
      base*=1.-.52*freckle;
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
      if(kind==33){
        float pebble=noise(L.zy*439.);
        base*=.67+.34*pebble+.24*grit;
        n=bump(n,pebble,.00038*detail);
      }
      spec=kind==34?.63:.061;gloss=kind==34?105.:32.;
    }
    emission=base*vec3(.254,.278,.223)*(.79+.42*max(0.,-n.y));
    if(kind==34){
      float sky=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.25,.96,.35)))),17.);
      emission+=vec3(.145,.36,.46)*sky;
    }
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
