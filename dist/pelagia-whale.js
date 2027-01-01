// Rhincodon typus. Metres, Y up, nose at station zero, swimming down -Z.
// The skin chart, rest mesh and spine are independent so a new paint layer
// can follow the same bends without regenerating the animal.
import {Mesh,randomStream} from './pelagia-mesh.js';
import {clamp} from './game.js';

const {sin,cos,PI,abs,exp,sqrt,max,min,sign,floor}=Math,tau=2*PI;
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const bell=x=>exp(-x*x);
const half=6.4;
export const whaleRadius=7.2;
const ink=[.031,.052,.064],lip=[.56,.64,.64];

// Station, half beam, height of the back, depth of belly, centre height.
// The flattened snout broadens before the gills. The back tapers into
// a narrow, keeled tail stock rather than ending at the base of the fin.
const hull=[
  [0,.79,.099,.088,-.138],[.095,.895,.196,.172,-.134],
  [.29,.966,.325,.31,-.126],[.69,1.019,.487,.449,-.106],
  [1.4,1.062,.697,.637,-.058],[2.14,1.084,.838,.807,-.021],
  [3.05,1.077,.939,.907,0],[3.84,1.012,.971,.899,.014],
  [4.84,.932,.926,.841,.031],[5.92,.799,.821,.743,.041],
  [7.1,.634,.679,.595,.027],[8.3,.47,.517,.461,.014],
  [9.48,.318,.357,.316,.008],[10.4,.204,.237,.215,.025],
  [10.88,.169,.224,.185,.053],[11.22,.138,.225,.134,.102],
  [11.49,.085,.119,.083,.189],[11.6,0,0,0,.24]
];
function section(rows,t){
  let n=1;
  while(n<rows.length-1&&t>rows[n][0])n++;
  const a=rows[max(0,n-2)],b=rows[n-1],c=rows[n],d=rows[min(rows.length-1,n+1)];
  const step=c[0]-b[0],s=clamp((t-b[0])/step);
  return b.map((k,i)=>{
    const l=(c[i]-a[i])*step/(c[0]-a[0]),r=(d[i]-k)*step/(d[0]-b[0]);
    return k+(c[i]-k)*smooth(s)+s*(1-s)*(l*(1-s)-r*s);
  });
}
const curve=x=>sign(x)*abs(x)**.77;
function flank(t,a,offset=0){
  const [,w,h,b,y]=section(hull,t),x=sin(a),k=cos(a);
  const head=1-smooth((t-.12)/2.05);
  const ridge=smooth((t-2.2)/1.4)*(1-smooth((t-9.2)/2.1));
  const keel=.073*ridge*(bell((k-.66)*24)+bell((k-.36)*26)+bell((k-.03)*27))
    +.103*bell((t-10.4)*1.4)*bell(k*13);
  const snout=head*(.039+.148*x*x);
  return [(w+keel+offset)*(x+head*(curve(x)-x)),y+((k>0?h:b)+offset)*(k+head*(curve(k)-k)),t-half+snout];
}
// Chart v=0.32 is the midline of the back. The seam runs under the belly.
// Fins use separate rectangles in the bottom third of the chart.
const sideUV=(t,a)=>[.013+.083*t,.32+.30*a/PI];
// Fin islands: UV rectangle, fore and aft stations, span in metres.
// Use the rest surface's fore-aft coordinate instead of the cosine-spaced
// mesh parameter. Pigment keeps its shape across the swept, tapered tips.
const fins={
  pectoral:[.012,.66,.35,.321,2.88,5.42,2.24],
  pelvic:[.388,.66,.121,.144,6.8,8.09,.72],
  dorsal:[.391,.827,.238,.155,4.82,7.09,1.26],
  second:[.532,.66,.104,.144,8.46,9.73,.6],
  top:[.665,.8,.313,.18,10.71,12.85,2.24],
  bottom:[.665,.66,.225,.11,10.71,12.25,1.37]
};
export function whaleShark(reduced=false,chart){
  const g=new Mesh(reduced);
  g.chart=chart;g.part='body';
  // Keep vertices on both flanks and the spine at either resolution.
  // Mesh.grid reduces 88 to 32 segments on the software path.
  g.grid(reduced?88:92,136,26,(u,v)=>{
    const a=(2*u-1)*PI,t=11.6*v*v*(2-v);
    return [...sideUV(t,a),smooth((-.25-cos(a)+.041*sin(3.6*t)+.029*sin(7*t+a)+.12*bell(t*.81))/.33)];
  },(u,v)=>flank(11.6*v*v*(2-v),(2*u-1)*PI),-1);

  // A recessed, elliptical terminal mouth with a raised lower lip.
  g.grid(80,12,27,(u,v)=>lip.map(c=>c*(.035+.965*(1-smooth(v*3.7)))),(u,v)=>{
    const a=(u*2-1)*PI,p=flank(0,a),rim=sin(min(1,v*4)*PI);
    return [p[0]*(1-v),-.138+(p[1]+.138)*(1-v),p[2]-.044*rim+.28*v*v];
  });
  for(const s of [-1,1]){
    const side=(t,a,d)=>flank(t,a*s,d);
    // Gills follow the curved flank. Each opening has a fleshy leading edge.
    for(let j=0;j<5;j++){
      const path=(shift,lift)=>Array.from({length:19},(_,i)=>{
        const v=i/18,t=1.94+.245*j+.099*v+.086*sin(PI*v)+shift;
        return side(t,1.06+.029*j+v*(1.146-.048*j),lift-.023*(2*v-1)**6);
      });
      g.tube(path(.008,.006),v=>.003+.034*sin(PI*v),27,ink,8);
      g.tube(path(-.031,.011),v=>.002+.03*sin(PI*v),27,[.34,.436,.449],8);
    }
    const eye=side(.51,1.566,.006);
    g.oval(eye,[.045,.077,.088],27,[.13,.218,.245],18);
    const lens=side(.51,1.566,.041);
    g.oval(lens,[.029,.052,.061],27,[.57,.485,.308],16);
    g.oval(side(.51,1.566,.057),[.024,.042,.042],27,ink,16);
    g.oval(side(.491,1.526,.076),[.008,.009,.008],27,[.88,.94,.95],8);
    g.oval(side(.126,1.38,.002),[.018,.029,.069],27,ink,12);
    g.tube([side(.1,1.49,.002),side(.092,1.72,.032),side(.089,1.89,.036)],
      v=>.023*(1-.83*v),27,lip,8);
  }

  // Hydrofoil cross sections. Leading and trailing edges meet on both
  // sides. The thickness drops rapidly near the trailing margin.
  function foil(rows,point,part,lower){
    g.part=part;
    const [x,y,w,h,fore,aft]=fins[part==='anal'?'second':part];
    for(const face of [-1,1]){
      g.grid(20,32,26,(u,v,p)=>[x+w*clamp((p[2]+half-fore)/(aft-fore)),y+h*v,lower(face,u,v)],(u,v)=>{
        const [span,fore,aft,thick,drop]=section(rows,v);
        const chord=.5-.5*cos(PI*u);
        const r=thick*sin(PI*u)*(1.28-.74*chord);
        return point(span,fore+chord*(aft-fore)-half,face*r,drop,chord);
      },face);
    }
  }
  for(const s of [-1,1]){
    // Broad, swept pectorals with a concave trailing edge and dropped tips.
    foil([[0,2.92,4.44,.191,-.385],[.22,3.17,4.56,.156,-.519],
          [.5,3.71,4.79,.101,-.775],[.8,4.47,5.24,.059,-1.16],
          [.95,5.01,5.35,.026,-1.479],[1,5.262,5.262,0,-1.581]],
      (r,z,d,y,u)=>[s*(.81+1.9*r),y+d+.11*u*r,z],
      'pectoral',(face,u,v)=>face<0?.88-.32*v:.04);
    foil([[0,6.85,7.95,.104,-.358],[.55,7.31,7.91,.082,-.559],
          [.88,7.72,8.04,.039,-.596],[1,8.02,8.02,0,-.62]],
      (r,z,d,y)=>[s*(.291+.68*r),y+d,z],'pelvic',f=>f<0?.88:.24);
  }
  // First and second dorsals, anal fin and the two unequal caudal lobes.
  const upright=(rows,part,s=1,white=0)=>foil(rows,(v,z,d,y)=>[d,s*y,z],part,()=>white);
  upright([[0,4.87,7.04,.137,.56],[.24,5.18,6.76,.125,.915],
           [.54,5.62,6.695,.082,1.30],[.83,6.04,6.669,.053,1.65],
           [.95,6.33,6.58,.035,1.791],[1,6.478,6.478,0,1.818]],
           'dorsal');
  upright([[0,8.51,9.64,.087,.251],[.61,8.99,9.435,.049,.643],
           [.92,9.23,9.432,.017,.821],[1,9.37,9.37,0,.849]],'second');
  upright([[0,8.76,9.68,.069,.195],[.71,9.19,9.487,.037,.54],
           [1,9.5,9.5,0,.686]],'anal',-1,.22);
  upright([[0,10.76,11.68,.135,0],[.17,10.93,11.769,.14,.38],
           [.44,11.291,12.015,.108,1.029],[.76,12.027,12.482,.066,1.791],
           [.88,12.379,12.599,.046,2.007],[.92,12.477,12.704,.032,2.102],
           [1,12.8,12.8,0,2.244]],'top');
  upright([[0,10.76,11.68,.135,0],[.25,10.99,11.752,.12,.363],
           [.58,11.384,11.987,.077,.842],[.89,11.899,12.205,.042,1.25],
           [1,12.187,12.187,0,1.365]],'bottom',-1);
  const mesh=g.finish();
  return chart?Object.assign(mesh,chart.finish()):mesh;
}

// A seeded single-channel paint mask. Curved, broken bars separate columns
// of irregular stars. No frame-dependent random sampling or external maps.
export function whalePaint(){
  const width=1024,height=512,bytes=new Uint8Array(width*height);
  const rng=randomStream(72116),rand=(a,b)=>a+(b-a)*rng();
  // A tilted, slightly lobed stain with a diffuse edge and denser core.
  function mark(u,v,rx,ry,value){
    const x=u*width,y=v*height,tilt=rand(-.24,.24),bow=rand(-.18,.18);
    const right=min(width-1,x+1.3*rx),bottom=min(height-1,y+ry);
    for(let j=max(0,floor(y-ry));j<=bottom;j++){
      const b=(j+.5-y)/ry,shift=tilt*b+bow*(b*b-.3);
      for(let i=max(0,floor(x-1.3*rx));i<=right;i++){
        const a=(i+.5-x)/rx+shift;
        const d=a*a+b*b+.085*a*(a*a-3*b*b);
        const k=j*width+i;
        if(d<1)bytes[k]=max(bytes[k],value*(1-smooth((d-.23)/.77)));
      }
    }
  }
  // Small, closely scattered head markings give way to larger flank spots.
  // The faint transverse bands weave between uneven columns, narrow at
  // the back and fade out at the belly and along the tail stock.
  for(let j=0;j<38;j++){
    const head=j<13,t=head?.11+j*.16:2.19+(j-13)*.378+rand(-.052,.052);
    const [,w,h]=section(hull,t);
    const step=(head?.16:.293)/max(.31,w),phase=rand(-1.5,1.5);
    const bend=rand(.032,.116),ripple=rand(4,7);
    const stripe=a=>.065*cos(2.45*a+.74*t)+bend*sin(2.7*a+phase)+.02*sin(ripple*a+.53*j);
    if(j>=14){
      const intensity=rand(45,90)*smooth((11.47-t)/1.74);
      for(let n=-104;n<=104;n++){
        const a=n*.0185;
        const strength=.58+.28*sin(4*a+phase)+.17*cos(9*a+t);
        const thickness=2.8+.91*sin(5*a+phase)+rand(-.53,.53);
        mark(...sideUV(t+stripe(a)-.19,a),thickness,2.14,
          intensity*strength*smooth((2-abs(a))*3.7));
      }
    }
    for(let a=-2+rand(0,step);a<2;a+=step*rand(.79,1.19)){
      const r=rand(.7,1.35)*(head?3.34:5.95)*min(1,.54+w);
      const radius=max(.31,sqrt((w*cos(a))**2+(h*sin(a))**2));
      mark(...sideUV(t+stripe(a)+rand(-.084,.084),a+rand(-.15,.15)*step),
        r,r*.58/radius*rand(.83,1.14),rand(173,255));
    }
  }
  for(let i=0;i<870;i++){
    const r=rand(.72,2.22);
    mark(...sideUV(rand(.03,10.94),rand(-2,2)),r,r*.76,rand(54,153));
  }
  // Finer spotting on the pectorals and sparse, subdued tail freckles.
  for(const [name,[x,y,w,h,fore,aft,span]] of Object.entries(fins)){
    const tail=name==='top'||name==='bottom',spacing=tail?.22:.154;
    for(let v=0;v<span;v+=spacing)for(let u=0;u<aft-fore;u+=spacing){
      if(rng()<(tail?.38:.08))continue;
      const a=(u+rand(.14,.86)*spacing)/(aft-fore),b=(v+rand(.14,.86)*spacing)/span;
      if(a>1||b>1)continue;
      const r=rand(.023,.056)*(1-.31*b);
      mark(x+w*a,y+h*b,r*width*w/(aft-fore),r*height*h/span,rand(125,228)*(tail?.67:1));
    }
  }
  return {width,height,bytes};
}

// One spine for the sun, all calibrated frusta and the operator. Integrate
// tangent angles over fixed lengths so the tail can't stretch at mid-stroke.
// The caudal blade lags the peduncle and feathers around the vertical axis.
const joints=32,step=half*2/joints;
export function whaleSpine(phase){
  const spine=new Float32Array(4*(joints+1));
  let x=-.079*sin(phase),z=-half;
  for(let i=0;i<=joints;i++){
    const t=i*step,tail=smooth((t-3)/9),fin=smooth((t-10.6)/1.65);
    const a=(.031+.594*tail*tail)*sin(phase-.615*t)+.186*fin*sin(phase-8.64);
    const k=i*4;
    if(i){
      x+=step*.5*(sin(a)+spine[k-2]);
      z+=step*.5*(cos(a)+spine[k-1]);
    }
    spine[k]=x;spine[k+1]=z;spine[k+2]=sin(a);spine[k+3]=cos(a);
  }
  return spine;
}

// Derive the route from simulation time, including for a late-joining mirror.
// Each broadside is separated by open water. The high outer legs clear the
// distant reef skyline. Leave extra room behind the western arch.
export const whalePeriod=158,firstBroadside=14.2;
export function whalePass([cx,cz],time){
  const index=floor((time+65)/whalePeriod),age=time-index*whalePeriod-firstBroadside;
  const wall=index%4,angle=[0,PI,.5*PI,-.5*PI][wall];
  const direction=(index%3===1?-1:1);
  const along=direction*(age*1.06+.31*sin(age*.24));
  const fade=1-smooth((abs(along)-28)/12);
  if(!fade)return null;
  const a=sin(angle),b=cos(angle),leg=[22,22,17,22][wall];
  const v=clamp((abs(along)-9)/leg);
  // Both side passes travel farther out, behind the high coral crowns.
  const distance=[14.15,14.15,17.95,18.65][wall];
  const arc=wall===1?-.004:.0046;
  const r=distance+arc*along*along+.51*sin(.119*age+index%12);
  const h=[5.78,5.78,6.96,6.86][wall]+.32*sin(.171*age+.22)+5.65*smooth(v);
  const dx=direction*(1.06+.0744*cos(.24*age)),dr=2*arc*along*dx+.06069*cos(.119*age+index%12);
  const dy=.05472*cos(.171*age+.22)+5.65*6*v*(1-v)*sign(along)*dx/leg;
  const phase=age*(tau/5.55)+.21*sin(.28*age)+index%12;
  return {p:[cx+a*r+b*along,h,cz-b*r+a*along],yaw:angle+Math.atan2(dx,dr),
    pitch:Math.atan2(dy,Math.hypot(dx,dr)),bank:direction*(-.123-.109*cos(.197*age)+.022*sin(phase)),
    phase,fade,spine:whaleSpine(phase)};
}

export const whaleVertexGLSL=`
    L=pos;
    float s=clamp((pos.z+6.4)*2.5,0.,32.);
    int i=min(31,int(s));
    vec4 joint=mix(spine[i],spine[i+1],s-float(i));
    mat2 bend=mat2(joint.w,-joint.z,joint.z,joint.w);
    vec3 p=pos;
    if(heroShape.x>0.){
      float caudal=smoothstep(3.33,4.35,pos.z);
      float body=smoothstep(-5.8,-3.3,pos.z)*(1.-caudal)*(heroShape.y-1.);
      p.x*=1.+.45*body;p.y*=1.+body+caudal*(heroShape.z-1.);
      joint.xy*=heroShape.x;
    }
    p.xz=joint.xy+bend[0]*p.x;
    N.xz=bend*normal.xz;
    float fin=max(0.,abs(pos.x)-1.06);
    p.y+=fin*fin*.059*sin(.62*pose.w-.85*pos.z);
    float pump=sin(1.6*pose.w-.53*pos.z);
    p.x+=pos.x*.016*pump*exp(-sq((pos.z+3.9)*1.61));
    p.y-=.064*max(0.,pump)*smoothstep(5.66,6.4,-pos.z)*(1.-smoothstep(-.36,-.14,pos.y));
    mat3 m=orientation(pose.x,pose.y,pose.z);
    N=m*N;
    P=animal.xyz+m*p;
    species=animal.w;
`;
export const whaleMaterialGLSL=`
    if(species<1.&&hash(floor(gl_FragCoord.xy))>species)discard;
    if(kind==26){
      float stars=texture(whaleSkin,C.xy).r;
      vec2 st=L.zy+vec2(-.27,.87)*L.x;
      float grain=texture(skin,st*.72).g;
      // Clouding follows the undeformed body so it never slides over the spots.
      float m=noise(3.6*L.zx+L.y*vec2(1.7,-4.3))+.36*noise(21.*L.zy+L.x*vec2(15.,-11.));
      float white=smoothstep(.055,.965,C.z+.27*(m-.67));
      vec3 slate=mix(vec3(.011,.022,.034),vec3(.084,.124,.145),.64*m+.21*grain);
      vec3 spots=vec3(.855,.88,.774)*(.89+.22*m);
      vec3 belly=mix(vec3(.37,.468,.491),vec3(.63,.694,.652),sat(.87*m));
      base=mix(mix(slate,spots,stars),belly,white)*(.89+.21*m+.18*grain);
      n=bump(n,grain,.011*(1.-smoothstep(.019,.091,length(fwidth(L)))));
      spec=.096;gloss=41.;
    }else{
      base=C*C;spec=.077;gloss=63.;
    }
    // Reflected fill on the ventral surface, visible from the gallery eye.
    emission=base*vec3(.125,.235,.28)*(.76+.22*max(0.,-n.y));
`;

// CPU fallback for machines without WebGL 2. The same chart samples the
// paint at screen resolution even on the reduced triangulation.
export function previewWhale(mesh,{p,yaw,pitch,bank,phase,fade,spine}){
  const {vertices:v,indices}=mesh;
  const points=mesh.points??=new Float32Array(v.length*.4);
  const screen=mesh.screen??=new Float32Array(points.length);
  const paint=mesh.paint??=whalePaint();
  // Cache the fixed UVs and broad mottling once. The preview rasterizer
  // uses the first two channels for the same mask as the GPU.
  if(!mesh.uv){
    const uv=mesh.uv=new Float32Array(points.length);
    for(let i=0,j=0;i<v.length;i+=10,j+=4){
      const x=v[i],y=v[i+1],z=v[i+2];
      uv[j]=v[i+9]===26?v[i+6]*paint.width:-1;
      uv[j+1]=v[i+7]*paint.height;
      uv[j+2]=1+.105*sin(7*z+4*x+sin(11*y))+.073*sin(15*y-9*x+3*z);
    }
  }
  const a=cos(yaw),b=sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(bank),f=sin(bank);
  for(let i=0,j=0;i<v.length;i+=10,j+=4){
    const x=v[i],z=v[i+2],t=clamp((z+half)/step,0,joints);
    const index=min(joints-1,floor(t)),k=4*index,r=t-index;
    const X=spine[k]*(1-r)+spine[k+4]*r+x*(spine[k+3]*(1-r)+spine[k+7]*r);
    const Z=spine[k+1]*(1-r)+spine[k+5]*r-x*(spine[k+2]*(1-r)+spine[k+6]*r);
    const y=v[i+1]+max(0,abs(x)-1.06)**2*.059*sin(.62*phase-.85*z);
    const right=X*e-y*f,up=X*f+y*e,back=Z*c+up*d;
    points[j]=p[0]+a*right-b*back;
    points[j+1]=p[1]+up*c-Z*d;
    points[j+2]=p[2]+b*right+a*back;
    const sky=(v[i+4]*e+v[i+3]*f)*c-v[i+5]*d,shade=.78+.27*sky;
    const w=v[i+8],tone=shade*(mesh.uv[j+2]*(1-w)+w);
    points[j+3]=v[i+9]===26?((19+156*w)*tone|0)|((53+151*w)*tone<<8)|((66+139*w)*tone<<16)
      :(205*v[i+6]*shade|0)|(222*v[i+7]*shade<<8)|(228*v[i+8]*shade<<16);
  }
  return {points,indices,screen,opaque:indices.length,paint,uv:mesh.uv,fade};
}
