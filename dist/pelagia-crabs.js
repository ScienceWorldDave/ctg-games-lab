// Local +Z looks out of the crevice toward the gallery eye. A crab moves
// along the X axis of its ledge. Both meshes and tracking use this frame.
import {Mesh,randomStream} from './pelagia-mesh.js';
import {clamp,rayHit} from './game.js';

const {cos,sin,PI,abs,max,min,exp,pow,floor,sign}=Math,tau=PI*2;
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const shade=(a,m)=>a.map(v=>v*m);
const bell=x=>exp(-x*x);
const ease=t=>clamp(t)**2*(3-2*clamp(t));

// Angle around the eye, range, height, lateral travel, size, quiet time.
// Leave the coffer's sightline, manta crossing and doorway clear.
const sites=[
  [-.58,6.95,-.01,2.06,.77,5.5],
  [1.857,10.08,.04,-2.13,.79,10.8],
  [2.73,7.25,.075,2.15,.82,8.4],
  [5.037,10.48,-.17,-2.14,.83,13.3]
];
function sitesFor(room){
  const [cx,cz]=room.center;
  return sites.map(([yaw,r,h,travel,size,wait],panel)=>{
    const a=cos(yaw),b=sin(yaw);
    const at=(x,y,z)=>[cx+a*x+b*(r-z),h+y,cz+b*x-a*(r-z)];
    const foot=x=>rayHit(room.center,[a*x+b*r,b*x-a*r],room).point;
    const [x,z]=foot(0),[u,v]=foot(travel),dx=u-x,dz=v-z;
    // Monitor the whole visible run, including the mouth of the shelter.
    // A visitor at either end blocks the next emergence.
    function nearby(p,radius=1.65){
      const X=p[0]-x,Z=p[1]-z,k=clamp((X*dx+Z*dz)/(dx*dx+dz*dz));
      return (X-k*dx)**2+(Z-k*dz)**2 < radius**2;
    }
    return {panel,at,yaw,travel,size,wait,nearby};
  });
}

// Angles in the frontal plane. Lift at the shoulder before opening the
// folded arm, rock the wrist twice, then fold the pincer back in.
function wavePose(age,remaining){
  if(age<=0||age>=2.64||remaining<=0)return;
  const stop=ease(remaining/.21);
  const raise=ease(age/.56)*ease((2.64-age)/.61)*stop;
  const unfold=ease((age-.11)/.54)*ease((2.53-age)/.55)*stop;
  const arc=clamp((age-.54)/1.53),swing=sin(2*tau*arc)*sin(PI*arc)**.55;
  return [.74*raise,(-1.33+.42*swing)*unfold,(-.14+.105*cos(2*tau*arc))*unfold];
}

export function createCrabs(room){
  const crabs=sitesFor(room).map(({panel,at,yaw,travel,size,wait,nearby})=>{
    const visits=new Map();
    let ready=wait,start=null,returning=false,u=0,stride=0;
    let greeting=-Infinity,fold=Infinity;
    return (dt,now,currents,runs)=>{
      // A wave belongs to the guest who waited. A second guest cannot
      // inherit the first one's dwell time or block a local alarm.
      let scare=runs.some(r=>(r.jump||r.duck)&&now-(r.time??now)<=dt+1e-6&&nearby(r.p,2.5));
      for(const c of currents){
        if(!c.active||!nearby(c.p))continue;
        ready=now+wait;
        if(c.speed>1.05){scare=true;break;}
        if(!u||returning)continue;
        const id=c.id??c;
        let visit=visits.get(id);
        if(!visit){
          visit={since:now,greeted:false};
          visits.set(id,visit);
        }
        visit.seen=now;
        if(c.speed>.18)visit.since=now;
      }
      if(scare){
        ready=now+wait;
        returning=true;
        visits.clear();
        fold=min(fold,now+.21);
      }
      if(returning){
        // Finish the dash even if the tracker loses the visitor mid-step.
        u=max(0,u-3.14*dt/abs(travel));
        if(!u){returning=false;start=null;stride=0;return;}
      }else{
        if(start===null){
          if(now<ready)return;
          start=now;
        }
        const age=now-start;
        // Peek, pause, take two short sidesteps, then keep foraging on
        // the exposed ledge. Only a scare can send the crab home.
        const beat=(a,d)=>ease((age-a)/d);
        const prev=u;
        u=.43*beat(0,1.08)+.43*beat(1.92,1.17)+.14*beat(4.2,.61);
        stride+=((dt>0?min(1,abs(u-prev)*abs(travel)/(dt*.58)):0)-stride)*(1-exp(-22*dt));
        for(const [id,visit] of visits){
          if(visit.seen!==now){
            if(now-visit.seen>.35)visits.delete(id);
            continue;
          }
          if(u<.99||visit.greeted||now-visit.since<2)continue;
          // Share a greeting with anyone arriving together. If a guest
          // only settles as the claw lowers, let them see a full wave next.
          if(now-greeting>=3.1){greeting=now;fold=Infinity;}
          if(now-greeting<1)visit.greeted=true;
        }
      }
      if(u<=0)return;
      const x=travel*u,idle=now*1.98+panel*2.58;
      // Tie steps to distance so a startled crab reverses its stride at
      // its actual position. No new poses or timers on the live operator.
      const phase=x*tau/(.56*size);
      const turn=.072*sin(idle*.72)*u-.085*sign(travel)*(returning?-1:1)*stride;
      const wave=wavePose(now-greeting,fold-now);
      return {panel,p:at(x,0,0),yaw:yaw+turn,size,phase,stride:returning?1:stride,idle,wave};
    };
  });
  return (dt,now,currents,runs=[])=>crabs.map(step=>step(dt,now,currents,runs)).filter(Boolean);
}

// A broad, broken limestone ledge, with a second outcrop between the
// resting crab and the eye. Occlusion is geometric in every render pass.
export function crabShelters(room,reduced=false){
  return sitesFor(room).map(({panel,travel,size,at})=>{
    const g=new Mesh(reduced),rand=randomStream(581+panel*132),s=sign(travel);
    function stone(x,y,z,w,h,d,flat=false){
      const seed=rand()*tau;
      const tint=.73+.31*rand();
      g.grid(flat?44:32,flat?22:16,1,(u,v)=>[tint,.67+.26*v,.69+.13*v],(u,v)=>{
        const a=u*tau,b=PI*(v-.5),l=cos(a)*cos(b),m=sin(a)*cos(b),k=sin(b);
        const r=1+.072*sin(6*l+3*k+seed)*cos(5*m-2*k)+.032*cos(10*k+9*m+seed)*sin(11*l+5*m)+.02*sin(21*l+13*k+17*m);
        const lift=flat&&k>0?1-(1-k)**6+.009*sin(19*l+25*m):sign(k)*abs(k)**.62*r;
        return at(x+w*(l*r+k*.065),y+h*lift,z+d*m*r);
      },-1);
    }
    stone(travel*.51,-1,-.13,2.43,1,1.16,true);
    stone(-.075*s,.2,.96,1.09*size,.55,.34);
    stone(-.57*s,.072,.69,.56,.41,.49);
    for(let i=0;i<8;i++){
      const u=rand(),w=.13+.35*rand();
      stone(travel*(1.5*u-.25),-.32-rand()*.58,.94-.3*(2*u-1)**2,w,w*.86,w*.76);
    }
    // Small clusters of fluted tube sponges. Rolled golden lips surround
    // the dark centres. The bare side of the ledge is the walking surface.
    const tint=[[.98,.5,.175],[.79,.22,.34],[.76,.32,.61],[.97,.6,.22]][panel];
    for(let i=0;i<9;i++){
      const x=-(.34+rand()*.56)*s,z=.68+rand()*.44,h=.28+rand()*.51;
      const bend=(rand()-.84)*s*.27,w=.04+.06*rand();
      g.grid(14,8,2,(u,v)=>shade(tint,v>.94?.09:v>.78?1.4:.62+.52*v),(u,v)=>{
        const a=u*tau,q=min(v/.78,1),y=h*q-max(0,v-.91)*1.63;
        const r=w*(.61+.39*q+.077*cos(6*a+q))*(1-.53*ease((v-.76)/.24));
        return at(x+bend*q+r*cos(a),.36+y+r*.17*sin(3*a),z+r*sin(a));
      },-1);
    }
    return {...g.finish(),center:at(travel*.51,-.42,0),radius:3.26,panel};
  });
}

const russet=[.51,.115,.062],red=[.92,.252,.087],ochre=[1,.626,.173],
  cream=[.995,.842,.593],slate=[.133,.269,.316],ink=[.069,.035,.036];
function mottled(u,v,[x,y,z]){
  const m=sin(27*x+9*y+sin(29*z))+cos(24*z+23*y-11*x)+.64*sin(47*x+68*y-34*z);
  return blend(blend(russet,red,clamp(.91+.36*m)),ochre,clamp((m-.35)*.58));
}

export function crab(reduced=false){
  const g=new Mesh(reduced);
  // Keep the ordinary 10-float vertex layout. After rounding, material
  // is 24 (cuticle) or 25 (cornea). Its fraction stores a limb group and
  // progress along the chain, so all four animals share one rest mesh.
  function tag(start,group,t){
    for(let i=start+9;i<g.verts.length;i+=10)g.verts[i]+=(group+t*.99)/16;
  }
  function bead(p,r,c,group=0,t=0,n=10,m=24){
    const base=g.verts.length;
    g.oval(p,r,m,c,n);
    if(group)tag(base,group,t);
  }
  // Apply the same weight to every point on a cross section, including
  // the joint caps joining adjacent links.
  function link(path,radius,color,group,lo,hi,n=8){
    const start=g.verts.length;
    g.tube(path,radius,24,color,n);
    const rows=reduced?min(path.length-1,max(2,Math.round((path.length-1)*.36))):path.length-1;
    const stride=(g.verts.length-start)/(rows+1);
    for(let j=0;j<=rows;j++){
      const m=24+(group+.99*(lo+(hi-lo)*j/rows))/16;
      for(let i=start+j*stride+9;i<start+(j+1)*stride;i+=10)g.verts[i]=m;
    }
  }
  function segment(a,b,w,c,group,lo,hi,arch=0){
    const path=Array.from({length:7},(_,i)=>{
      const v=i/6,p=blend(a,b,v);p[1]+=arch*sin(PI*v);return p;
    });
    link(path,t=>w*(.7+.33*sin(PI*t)-.2*t),c,group,lo,hi,10);
  }
  // Lobed, low carapace. The scalloped lateral teeth widen the front
  // shoulders. A fine raised rim follows them into the eye sockets.
  function shell(a,v){
    const x=cos(a),z=sin(a),r=sin(v*PI*.5);
    const tooth=pow(.5+.5*cos(31*a),3)*bell((z-.36)*2.15);
    const w=.363+.042*z+.03*tooth;
    const X=r*x*w,Z=.258*sign(z)*abs(z)**.78*r;
    const grooves=.014*bell((abs(X)-.101-.31*Z)*70)*bell(Z*7)+.011*bell((Z+.071+X*X)*83);
    const Y=.245+.164*cos(v*PI*.5)**.77+.046*Z-.019*tooth*r**4-grooves+.004*cos(54*X+29*Z)
      +.003*cos(128*X+75*Z)*sin(96*Z)-.018*bell(X*14)*bell((Z+.085)*27);
    return [X,Y,Z];
  }
  g.grid(84,25,24,(u,v,p)=>{
    const [x,,z]=p,k=.5+.5*sin(69*z+8*cos(9*x)+sin(38*x));
    const band=.5+.5*cos(147*z+4.7*cos(14*x+z)+sin(87*x+23*z));
    const col=blend(mottled(u,v,p),ochre,.44*pow(k,4)+.29*v**6);
    return blend(col,cream,.61*band**8*ease(v*4)*ease((1-v)*3));
  },(u,v)=>shell(tau*u,v));
  g.grid(84,6,24,(u,v,p)=>blend(slate,mottled(u,v,p),.23+.72*(1-v)**3),(u,v)=>{
    const [x,y,z]=shell(tau*u,1);
    return [x*(1-.91*v*v),y-.123*sin(.5*PI*v),z*(1-.95*v*v)];
  });
  const rim=Array.from({length:85},(_,i)=>shell(i/84*tau,.985));
  g.tube(rim,t=>.009+.003*sin(t*tau*9),24,(u,v)=>blend(ochre,cream,.38+.35*sin(31*v*tau)),6);
  // Amber granules follow the ridge above the branchial chambers.
  bead([0,.245,.214],[.127,.068,.059],russet,0,0,14);
  for(const s of [-1,1]){
    if(!reduced)for(let j=0;j<14;j++){
      const a=(s<0?PI:0)+s*(j*.102-.54),t=.841+.019*cos(j*2+s);
      const p=shell(a,t),r=.006+.0045*bell((j-9)*.32);
      bead(p,[r*1.6,r,r],j%3?ochre:cream,0,0,6);
    }
    // Four pairs of walking legs with folded merus, carpus, propodus
    // and pointed black dactyl. Alternating sets brace during recovery.
    for(let i=0;i<4;i++){
      const group=i+1,z=.12-i*.074,size=1-.066*i;
      const hip=[s*(.237-.014*i),.193,z];
      const elbow=[s*[.57,.628,.54,.398][i],.295+.037*cos(i),.295-.186*i];
      const wrist=[s*[.677,.754,.67,.52][i],.23-.018*i,.34-.233*i];
      const heel=[s*[.765,.868,.788,.635][i],.074,.387-.267*i];
      const toe=[s*[.728,.843,.76,.599][i],.003,.406-.282*i];
      const band=(u,v,p)=>blend(mottled(u,v,p),cream,.76*bell((v-.75)*9));
      segment(hip,elbow,.054*size,band,group,0,.34,-.026);
      segment(elbow,wrist,.041*size,mottled,group,.34,.58,.019);
      segment(wrist,heel,.033*size,band,group,.58,.89,-.004);
      link([heel,blend(heel,toe,.55),toe],t=>.022*size*(1-.94*t),(_,v)=>blend(ochre,ink,ease(v*1.8)),group,.89,1);
      for(const [p,t,w] of [[elbow,.34,.039],[wrist,.58,.032],[heel,.89,.021]]){
        bead(p,[w,w*.94,w],t===.58?slate:russet,group,t,8);
      }
    }
    // Short, faceted eye stalks, shielded sockets, bronze limbus.
    const stalk=[s*.174,.3,.187],eye=[s*.207,.393,.244];
    segment(stalk,eye,.035,mottled,7,0,1);
    bead(stalk,[.069,.053,.04],russet,0,0,14);
    bead(eye,[.033,.032,.031],[.63,.347,.095],7,1,14);
    bead([s*.209,.395,.252],[.031,.027,.028],[.071,.05,.035],7,1,14,25);
    // Mouthparts, folded palps and whisker-like antennal filaments.
    for(let i=0;i<3;i++){
      const x=s*(.021+.036*i);
      bead([x,.236,.252-.014*i],[.026,.051-.005*i,.023],i===1?ochre:slate,7,.61);
    }
    link([[s*.077,.231,.244],[s*.109,.26,.287],[s*.055,.288,.301],[s*.039,.276,.309]],
      v=>.017-.008*v,ochre,7,.15,1,6);
    link([[s*.101,.29,.228],[s*.12,.333,.321],[s*.151,.352,.396],[s*.228,.39,.459]],
      v=>.007-.006*v,cream,7,.05,1,5);
    // Larger crusher opposite a lighter, more tapered cutting claw.
    const w=s>0?1:.8,shoulder=[s*.232,.185,.113],joint=[s*.465,.225,.266],
      palm=[s*.348,.207,.412];
    segment(shoulder,joint,.066*w,mottled,5,0,.43,.013);
    segment(joint,palm,.079*w,mottled,5,.43,1,.026);
    bead(joint,[.07*w,.062*w,.063*w],red,5,.43,12);
    const start=g.verts.length;
    g.grid(21,16,24,(u,v,p)=>blend(mottled(u,v,p),cream,.68*clamp((.215-p[1])*14)),(u,v)=>{
      const a=tau*u,r=sin(PI*v)**.46*w*(1+.033*cos(a*8+.4*v));
      return [s*(.448-.232*v),.217+.111*r*cos(a)-.039*v,.347+.121*v+.085*r*sin(a)];
    },-s);
    tag(start,5,1);
    if(!reduced)for(let i=0;i<9;i++){
      const v=.11+.098*i,r=.007+.005*sin(PI*v);
      bead([s*(.448-.232*v),.216+.108*w*sin(v*PI)**.5-.039*v,.35+.121*v],
        [r*1.28,r,r],ochre,5,1,6);
    }
    for(const jaw of [-1,1]){
      const path=Array.from({length:10},(_,i)=>{
        const v=i/9;
        return [s*(.302-.195*v),.199+jaw*w*(.042+.034*sin(PI*v))+.026*v,.437+.064*v];
      });
      const group=jaw===1?6:5;
      link(path,v=>w*(.052-.047*v**1.4),(_,v)=>blend(ochre,ink,ease((v-.28)*2.8)),group,jaw===1?0:1,1,12);
      if(!reduced)for(let i=3;i<8;i++){
        const [x,y,z]=path[i],r=(.023-.0018*i)*w;
        bead([x,y-jaw*r*2,z],[.011,r,.012],i<5?cream:ink,group,jaw===1?i/9:1,8);
      }
    }
  }
  return g.finish();
}

// During the support half of a step the foot travels back relative to
// the shell at exactly the walking speed. Its partner swings clear.
// The step, grooming and eye motions are mirrored below for CPU previews.
export const crabVertexGLSL=`
    L=pos;
    float code=fract(material)*16.,w=fract(code)/.99;
    int limb=int(code);
    float side=sign(pos.x),phase=pose.y,power=pose.z,idle=pose.w;
    vec3 p=pos,n=normal;
    float body=.006*sin(idle)+.017*power*sin(2.*phase);
    if(limb>=1&&limb<=4){
      float u=fract(phase/6.2831853+float(limb)*.539+side*.25);
      float lift=max(0.,-sin(6.2831853*u));
      float stepX=u<.5?.25-u:-.25+.5*smoothstep(.5,1.,u);
      float knee=sin(3.14159265*w);
      p.x+=power*(.56*stepX*w-side*.03*lift*knee);
      p.y+=body*(1.-w)+power*(.085*lift*w+.047*knee*lift-.033*knee*side*stepX);
      p.z+=power*.016*knee*side*lift;
    }else{
      p.y+=body;
      if(limb==5||limb==6){
        float reach=limb==6?1.:w;
        float pick=.5+.5*cos(idle*1.64+side*1.87);
        float forage=pick*pick*pick*(1.-power);
        float free=side>0.?1.-crabWave.x/.74:1.;
        p.y+=free*reach*(.039*power-.068*forage+.018*sin(idle+side));
        p.z+=free*reach*(.048*forage-.03*power);
        p.x+=free*side*reach*(.028*forage+.014*sin(1.41*idle-side));
        if(limb==6)p.y+=free*w*(.047*pick-.031);
        if(side>0.&&crabWave.x>0.){
          // The pincer is rigid beyond the elbow. Transport the hand
          // and the finger hinge with that joint, including the normals.
          vec2 root=vec2(.232,.185+body),joint=vec2(.465,.225+body);
          mat2 lift=spin(crabWave.x);
          if(limb==6){
            vec2 hinge=vec2(.302,.241+body);
            mat2 pinch=spin(crabWave.z);
            p.xy=hinge+pinch*(p.xy-hinge);
            n.xy=pinch*n.xy;
          }
          if(reach>.44){
            mat2 wrist=spin(crabWave.y);
            p.xy=root+lift*(joint-root)+wrist*(p.xy-joint);
            n.xy=wrist*n.xy;
          }else{
            p.xy=root+lift*(p.xy-root);
            n.xy=lift*n.xy;
          }
        }
      }else if(limb==7){
        p.x+=.009*w*sin(1.7*idle+side);
        p.y+=.006*w*cos(idle*2.+side);
      }
    }
    mat3 crabFrame=orientation(pose.x,0.,0.);
    P=animal.xyz+animal.w*(crabFrame*p);
    N=crabFrame*n;
`;

export const crabMaterialGLSL=`
    vec2 a=L.xz+L.y*vec2(.73,-.45),b=L.xy+L.z*vec2(-.51,.46);
    float patchy=noise(a*31.)*.55+noise(b*39.)*.45;
    float fine=1.-smoothstep(.004,.018,length(fwidth(L)));
    float grain=(noise(a*119.)*.55+noise(b*148.)*.45-.5)*fine;
    float freckles=smoothstep(.72,.9,patchy+.43*grain);
    vec3 cuticle=mix(C,vec3(.99,.81,.53),freckles*.67);
    base=cuticle*cuticle*(.68+.63*patchy+.31*grain);
    n=bump(n,patchy+.39*grain,.0031);
    emission=base*vec3(.26,.18,.147);
    spec=.122;gloss=53.;
    if(kind==25){base=C*C;emission=vec3(0.);spec=.43;gloss=98.;}
`;

export function previewCrab(mesh,{p,yaw,size,phase,stride,idle,wave}){
  const {vertices:v,indices}=mesh;
  const points=mesh.points??=new Float32Array(v.length*.4);
  const screen=mesh.screen??=new Float32Array(points.length);
  const a=cos(yaw),b=sin(yaw),body=.006*sin(idle)+.017*stride*sin(2*phase);
  const lift=wave?.[0]??0,wrist=wave?.[1]??0,pinch=wave?.[2]??0;
  const dx=.233*cos(lift)-.04*sin(lift),dy=.233*sin(lift)+.04*cos(lift);
  for(let i=0,j=0;i<v.length;i+=10,j+=4){
    let x=v[i],y=v[i+1],z=v[i+2],normalX=v[i+3],normalY=v[i+4];
    const side=sign(x),code=(v[i+9]%1)*16,limb=floor(code),w=(code-limb)/.99;
    if(limb>=1&&limb<=4){
      const f=phase/tau+limb*.539+side*.25,u=f-floor(f),lift=max(0,-sin(tau*u));
      const stepX=u<.5?.25-u:-.25+.5*ease(2*u-1),knee=sin(PI*w);
      x+=stride*(.56*stepX*w-side*.03*lift*knee);
      y+=body*(1-w)+stride*(.085*lift*w+.047*knee*lift-.033*knee*side*stepX);
      z+=stride*.016*knee*side*lift;
    }else{
      y+=body;
      if(limb===5||limb===6){
        const reach=limb===6?1:w,pick=.5+.5*cos(idle*1.64+side*1.87),forage=pick**3*(1-stride);
        const free=side>0?1-lift/.74:1;
        y+=free*reach*(.039*stride-.068*forage+.018*sin(idle+side));
        z+=free*reach*(.048*forage-.03*stride);
        x+=free*side*reach*(.028*forage+.014*sin(1.41*idle-side));
        if(limb===6)y+=free*w*(.047*pick-.031);
        if(side>0&&lift>0){
          if(limb===6){
            const X=x-.302,Y=y-.241-body;
            x=.302+X*cos(pinch)-Y*sin(pinch);
            y=.241+body+X*sin(pinch)+Y*cos(pinch);
          }
          const hand=reach>.44,angle=hand?wrist:lift;
          const X=x-(hand?.465:.232),Y=y-body-(hand?.225:.185);
          x=.232+(hand?dx:0)+X*cos(angle)-Y*sin(angle);
          y=.185+body+(hand?dy:0)+X*sin(angle)+Y*cos(angle);
          const rotation=angle+(limb===6?pinch:0);
          normalX=v[i+3]*cos(rotation)-v[i+4]*sin(rotation);
          normalY=v[i+3]*sin(rotation)+v[i+4]*cos(rotation);
        }
      }else if(limb===7){
        x+=.009*w*sin(1.7*idle+side);
        y+=.006*w*cos(idle*2+side);
      }
    }
    points[j]=p[0]+size*(a*x-b*z);
    points[j+1]=p[1]+size*y;
    points[j+2]=p[2]+size*(b*x+a*z);
    const nx=a*normalX-b*v[i+5],nz=b*normalX+a*v[i+5];
    const diffuse=max(0,normalY-.46*nx-.29*nz),light=155+99*diffuse;
    const spec=51*max(0,min(1,.77*normalY+.6*v[i+5]))**22;
    const channel=k=>min(255,v[i+k]*light+spec)|0;
    points[j+3]=channel(6)|(channel(7)<<8)|(channel(8)<<16);
  }
  return {points,indices,screen,opaque:indices.length};
}
