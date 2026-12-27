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
    const r2=x*x+z*z,h=pow(max(0,1-r2),.72);
    return [.393*x*(1-.19*z),.012+.016*z+(bottom?-.174:.225)*h*(1-.16*z),.02+.51*z];
  }
  let seed=0;
  function plate(points,margin=false){
    const X=points.reduce((v,p)=>v+p[0],0)/points.length;
    const Z=points.reduce((v,p)=>v+p[1],0)/points.length;
    const tone=.71+.14*sin(++seed*5.6)+(margin?.14:0);
    for(let k=0;k<points.length;k++){
      const a=points[k],b=points[(k+1)%points.length];
      const nx=max(2,Math.ceil(18*Math.hypot(b[0]-a[0],b[1]-a[1])));
      const paint=(u,v,p)=>{
        const r=1-(1-v)**1.45;
        if(!reduced)return [p[0]-.393*X*(1-.19*Z),p[2]-.02-.51*Z,r];
        const l=tone+.1*cos(27*u+6*r)+.12*sin(16*r);
        return v===1?[.88,.74,.46]:[.61*l,.54*l,.27*l];
      };
      g.grid(nx,margin?6:9,28,paint,(u,v)=>{
        const t=1-(1-v)**1.45;
        const p=shell(mix(X,mix(a[0],b[0],u),t),mix(Z,mix(a[1],b[1],u),t));
        p[1]+=(margin?.006:.009)*(1-.47*t*t-.53*smooth((t-.87)/.13));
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
  const ivory=[.89,.797,.57],leather=[.48,.433,.255],ink=[.076,.062,.037];
  g.grid(100,24,29,ivory,(u,v)=>{
    const a=tau*u,r=sin(PI*v*.5);
    const p=shell(r*sin(a),r*cos(a),true);
    p[1]+=.011*max(0,cos(2*a))**3*v**4;
    return p;
  });
  g.grid(120,10,29,[.84,.696,.422],(u,v)=>{
    const a=u*tau,b=PI*(v-.5),p=shell(sin(a),cos(a));
    return [p[0]+.009*sin(a)*cos(b),p[1]+.013*sin(b),p[2]+.009*cos(a)*cos(b)];
  });
  for(const s of [-1,1]){
    g.oval([s*.184,-.039,-.295],[.127,.075,.127],29,leather,24);
    g.oval([s*.148,-.035,.331],[.106,.068,.121],29,leather,20);
    // Closed, cambered hydrofoils. Chord, sweep and thickness vary all
    // the way out to the rounded tips. Coordinates stay in the rest pose.
    for(const fore of [true,false]){
      g.grid(fore?32:22,fore?42:26,fore?30:31,(u,v,[x,y,z])=>{
        const top=smooth(1.1+sin(tau*u)*1.65);
        if(reduced){
          const k=top*(.71+.125*cos(41*v+29*u));
          return [.916-.62*k,.817-.52*k,.573-.39*k];
        }
        const off=fore?-.32:.318;
        return [abs(x)*22,(z-off)*24+cos(6*v)*.24,top];
      },(u,v)=>{
        const a=tau*u,c=cos(a),b=sin(a);
        const tip=sqrt(max(0,1-v**4));
        const shoulder=smooth(v*6);
        const chord=fore?.098+.032*sin(PI*v)-.05*v:.049+.035*shoulder+.022*sin(PI*v)-.041*v;
        const thick=fore?.054*(1-v)**2+.013:.041*(1-v)+.011;
        const x=fore?.152+.714*v:.14+.175*v;
        const z=fore?-.352-.31*v+.61*v*v:.297+.347*v;
        return [s*(x-(fore?0:.87)*chord*tip*c),
          (fore?-.079:-.044)+.022*v+.011*sin(v*PI)+tip*(b*thick*(1-.34*c)-.023*c*c),
          z+chord*tip*c*(fore?1:.52)];
      },-s);
    }
  }
  // A broad skull beyond the concertina folds of the neck. Sections give
  // distance forward, half width, centre height and vertical radius.
  const skull=[
    [.326,.136,-.044,.087],[.426,.114,-.036,.088],[.48,.096,-.023,.083],
    [.534,.085,-.002,.079],[.568,.097,.012,.088],[.615,.109,.02,.098],
    [.666,.112,.026,.102],[.705,.104,.028,.096],[.747,.089,.024,.082],
    [.785,.069,.023,.064],[.812,.045,.018,.048],[.825,.022,.009,.031],[.83,0,.001,0]
  ];
  function section(v){
    const t=v*(skull.length-1),i=min(skull.length-2,Math.floor(t));
    return skull[i].map((a,j)=>mix(a,skull[i+1][j],t-i));
  }
  function head(u,v){
    const [z,w,y,h]=section(v),a=tau*u;
    const fold=1+.033*sin(z*242+1.7*sin(a))*smooth((.584-z)*15);
    return [w*cos(a)*fold,y+h*sin(a)*fold,-z];
  }
  g.grid(48,62,32,(u,v,[x,y,z])=>{
    const top=smooth((sin(tau*u)+.53)*1.97)*smooth((-z-.394)*6);
    if(reduced)return [ .93-.54*top,.827-.45*top,.623-.414*top ];
    return [11*u,-z*21,top];
  },head,-1);
  for(const s of [-1,1]){
    // Horny cutting edge, lower jaw, mouth commissure and nares.
    const lip=t=>[s*.084*sin(1.58*t),-.002-.012*(1-t)**5-.003*sin(t*PI),-.834+.082*t*t];
    for(const jaw of [-1,1]){
      g.grid(24,9,33,jaw===1?[.801,.695,.441]:ivory,(u,v)=>{
        const [x,y,z]=lip(u),bevel=sin(v*PI);
        return [x*(1+.047*bevel-.22*v*v),y+jaw*(.002+(jaw<0?.032:.047)*sin(v*PI*.63))*(1-.38*u),
          z+.039*v*v-.003*bevel];
      },s*jaw);
    }
    g.tube(Array.from({length:21},(_,i)=>lip(i/20)),t=>.0035*(1-.6*t),33,ink);
    g.oval([s*.027,.052,-.812],[.006,.004,.005],33,ink,12);
    // Elliptical orbital ridge, dark limbus, amber iris and glossy pupil.
    const eye=(x,y,z)=>[s*(.096+.82*x+.572*z),.047+y,-.714-.572*x+.82*z];
    g.grid(36,10,33,[.54,.464,.286],(u,v)=>{
      const a=tau*u,b=tau*v;
      return eye(-.003+.008*sin(b)-.006*cos(b),(.029+.008*cos(b))*sin(a),(.034+.009*cos(b))*cos(a));
    });
    g.oval(eye(.013,.011,-.009),[.0035,.0035,.0035],34,[.91,.929,.854],10);
    g.grid(32,14,34,(u,v)=>{
      const r=sin(v*PI*.5),k=.7+.3*cos(u*47);
      return r>.87||r<.61?[.045,.041,.027]:[.52*k,.35*k,.148*k];
    },(u,v)=>{
      const a=tau*u,b=PI*v*.5;
      return eye(.016*cos(b),.026*sin(a)*sin(b),.029*cos(a)*sin(b));
    });
  }
  return g.finish();
}

// Mirror the stroke around the shoulders. The outer blade lags the root,
// feathers on recovery and sweeps aft on the power stroke. Only the neck
// turns, so the facial markings, eye and jaw remain registered.
export const turtleVertexGLSL=`
    L=pos;
    float side=sign(pos.x),beat=pose.w;
    if(kind==30||kind==31){
      bool fore=kind==30;
      vec3 pivot=fore?vec3(.32,-.066,-.381):vec3(.145,-.039,.322);
      P.x*=side;N.x*=side;
      P-=pivot;
      float w=fore?smoothstep(-.03,.15,P.x):smoothstep(-.05,.12,P.z);
      float a=beat-.94*max(P.x,0.)+.048*side;
      float lift=w*(.805*sin(a+.29*cos(a))-.055);
      float sweep=w*(.108-.36*cos(a)-.11*sin(a));
      float twist=w*(.11+.49*cos(a-.39));
      if(fore){
        P.yz=spin(twist)*P.yz;N.yz=spin(twist)*N.yz;
        P.xy=spin(lift)*P.xy;N.xy=spin(lift)*N.xy;
      }else{
        float heel=w*(.12*sin(beat-.76+side)-.18*pose.z*side);
        P.yz=spin(heel)*P.yz;N.yz=spin(heel)*N.yz;
        sweep=w*(.15*cos(beat+side)+.22*pose.z*side);
      }
      P.xz=spin(sweep)*P.xz;N.xz=spin(sweep)*N.xz;
      P+=pivot;P.x*=side;N.x*=side;
    }else if(kind>=32){
      float w=smoothstep(.407,.565,-P.z);
      float turn=w*(.09*sin(beat-.66)-.14*pose.z);
      float nod=w*(.043+.062*sin(beat-1.1));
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
      // Uneven rays of amber in translucent horn, fine growth bands and
      // a dark groove along the fine pale border of each scute.
      float r=C.z,offset=noise(L.xz*21.);
      vec2 origin=L.xz-C.xy;
      vec2 radial=C.xy+vec2(.056*(noise(origin*14.)-.5),-.056+.025*noise(origin*52.));
      radial+=.012*(vec2(noise(q*36.),noise(q*18.))-.5);
      vec2 fan=radial/max(.002,length(radial));
      float rays=noise(fan*13.+r*2.1)+.49*noise(fan*43.+r*3.);
      rays=mix(.72,rays,smoothstep(.004,.053,length(radial)));
      float band=sin(53.*r+6.*offset)*.033+sin(113.*r+8.*offset)*.023;
      float vein=.47*offset+.28*rays+.21*noise(q*43.)+.21*noise(origin*23.)-.22+detail*(band+.11*grit);
      vec3 horn=mix(vec3(.046,.032,.012),vec3(.633,.287,.056),smoothstep(.22,.96,vein));
      horn=mix(horn,vec3(.125,.147,.047),.52*noise(q*10.+3.));
      float aa=clamp(fwidth(r)*.61,.006,.084);
      float line=smoothstep(.954-aa,.954+aa,r);
      base=mix(horn,vec3(.807,.642,.329),(.39+.32*offset)*line)*(1.-.78*smoothstep(.974-aa,.999+aa,r));
      n=bump(n,vein-.48*line,.0018*detail);
      spec=.169;gloss=49.;
    }else if(kind==30||kind==31||kind==32){
      // A continuous field of irregular scales wrapped around the skull
      // and both faces of each blade. Vary the colour per individual tile.
      vec2 uv=C.xy;
      uv+=.17*vec2(noise(uv*.81),noise(uv*.62+12.));
      vec2 cell=floor(uv),f=fract(uv);
      float first=5.,second=5.,mottle=0.;
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
        vec2 d=vec2(i,j),s=cell+d;
        vec2 p=d+.5+.74*(vec2(hash(s),hash(s+12.))-.5)-f;
        float r=dot(p,p);
        if(r<first){second=first;first=r;mottle=hash(s+3.1);}
        else second=min(second,r);
      }
      float edge=sqrt(second)-sqrt(first);
      float aa=clamp(.56*fwidth(edge),.025,.25);
      float width=.058+.052*grit;
      float tile=smoothstep(width-aa,width+aa,edge);
      float marks=C.z*mix(.83,tile,detail);
      vec3 scale=mix(vec3(.045,.039,.019),vec3(.226,.18,.058),mottle);
      vec3 cream=mix(vec3(.394,.313,.184),vec3(.895,.841,.598),noise(57.*q));
      base=mix(cream,scale,marks)*(.81+.19*grit+.10*noise(q*53.));
      n=bump(n,tile*.75+grit*.25,.0015*detail);
      spec=.081;gloss=35.;
    }else if(kind==29){
      vec2 uv=vec2(abs(L.x),L.z);
      float rib=abs(fract(6.28*(uv.y+.31*uv.x*uv.x+.007*noise(q*31.)))-.5);
      float line=min(rib*.16,uv.x);
      float seam=1.-smoothstep(.001,.004+fwidth(line),line);
      base=C*C*(.82+.23*noise(q*15.)+.11*grit)*(1.-.42*seam*smoothstep(.044,.112,-L.y));
      spec=.07;
    }else{
      base=C*C;
      spec=kind==34?.56:.087;gloss=kind==34?95.:32.;
    }
    emission=base*vec3(.325,.31,.20)*(.79+.34*max(0.,-n.y));
`;

// The operator's software renderer uses the same metre-scale pivots and
// timing with reduced geometry and vertex colours in place of the shader.
export function previewTurtle(mesh,{p,yaw,pitch,bank,phase}){
  const {vertices:v,indices}=mesh;
  const points=mesh.points??=new Float32Array(v.length*.4);
  const screen=mesh.screen??=new Float32Array(points.length);
  const a=cos(yaw),b=sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(bank),f=sin(bank);
  for(let i=0,j=0;i<v.length;i+=10,j+=4){
    let x=v[i],y=v[i+1],z=v[i+2];
    const kind=v[i+9],side=Math.sign(x);
    if(kind===30||kind===31){
      const fore=kind===30,ox=fore?.32:.145,oy=fore?-.066:-.039,oz=fore?-.381:.322;
      x=abs(x)-ox;y-=oy;z-=oz;
      const w=fore?smooth((x+.03)/.18):smooth((z+.05)/.17);
      const angle=phase-.94*max(x,0)+.048*side;
      const lift=w*(.805*sin(angle+.29*cos(angle))-.055);
      const sweep=fore?w*(.108-.36*cos(angle)-.11*sin(angle)):w*(.15*cos(phase+side)+.22*bank*side);
      const twist=fore?w*(.11+.49*cos(angle-.39)):w*(.12*sin(phase-.76+side)-.18*bank*side);
      const Y=y*cos(twist)-z*sin(twist);
      z=y*sin(twist)+z*cos(twist);
      const X=fore?x*cos(lift)-Y*sin(lift):x;
      y=oy+(fore?x*sin(lift)+Y*cos(lift):Y);
      x=side*(ox+X*cos(sweep)-z*sin(sweep));
      z=oz+X*sin(sweep)+z*cos(sweep);
    }else if(kind>=32){
      const w=smooth((-z-.407)/.158),turn=w*(.09*sin(phase-.66)-.14*bank),nod=w*(.043+.062*sin(phase-1.1));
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
