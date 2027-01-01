// Metres, Y up, nose along -Z. Keep vertex order constant from the
// orthographic painting pose through every frame of the hero's departure.
import {heroes,turtleChart,sharkChart,planarUV} from './hero-design.js';
export {heroes};
import {manta} from './pelagia-mesh.js';
import {seaTurtle,previewTurtle} from './pelagia-turtle.js';
import {whaleShark,whaleSpine} from './pelagia-whale.js';

const {abs,sin,PI,min,max}=Math,tau=2*PI;
function smooth(lo,hi,x){
  const t=min(1,max(0,(x-lo)/(hi-lo)));
  return t*t*(3-2*t);
}

// Advance the swim clock gradually as propulsion builds. No phase reset
// when Release is tapped or the projector receives a fresh snapshot.
export function swimTime(id,age,elapsed){
  const t=Math.max(0,elapsed/1000);
  return age+({shark:1.9,ray:.74,turtle:1.12}[id])*(t-.82*(1-Math.exp(-t/.82)));
}

function rayPose({vertices},out,{span,depth,tail},time,beat){
  const phase=beat??1.82*(time??0);
  for(let i=0,j=0;i<vertices.length;i+=10,j+=3){
    const x=vertices[i],z=vertices[i+2],u=abs(x)/2.86;
    // Extend the outer disc without stretching the mouth or cephalic lobes.
    const chord=smooth(.62,1.36,abs(x))*(depth-1);
    const reach=max(0,abs(x)-.68)*2.86/(2.86-.68);
    let X=x+Math.sign(x)*reach*(span-1),Y=vertices[i+1];
    const Z=z+chord*(z-.45*u)+max(0,z-1.67)*(tail-1);
    if(time!==null){
      // The gallery's travelling wing wave in unobstructed water. Longer
      // wings travel farther for the same angular excursion.
      const beat=sin(phase-1.62*u-.68*z),behind=max(0,Z-1.2);
      X*=1-.136*u*u*beat*beat;
      Y+=u*u*span*(1.47*beat+.19)+.041*sin(phase-z*1.6);
      X+=.097*behind*sin(.86*phase-1.46*Z);
      Y+=.055*behind*sin(.78*phase-1.23*Z);
    }
    out[j]=X;out[j+1]=Y;out[j+2]=Z;
  }
}

const zero=[0,0,0];
function turtlePose(mesh,out,{width,length,flippers},time,beat){
  // Paint during the broad, outstretched part of recovery. The two
  // flippers and both rear rudders are visible from directly above.
  const t=time??0,phase=beat??(tau*.7+t*tau/4.2+.20*sin(t*.34));
  const {points:p}=previewTurtle(mesh,{p:zero,yaw:0,pitch:0,bank:0,phase});
  const {vertices:v,rig}=mesh;
  for(let i=0,j=0,k=0;i<v.length;i+=10,j+=3,k+=4){
    const kind=v[i+9],x=p[k],y=p[k+1],z=p[k+2];
    let X=x*width,Y=y,Z=z*length;
    if(kind===30){
      // Scale the articulated centreline, keeping blade thickness intact.
      const side=Math.sign(v[i]),station=min(12,max(0,(abs(v[i])-.152)*12/.738));
      const l=min(11,Math.floor(station)),u=station-l,o=(side<0?0:rig.length/2)+l*12;
      const cx=rig[o]+u*(rig[o+12]-rig[o]);
      const cy=rig[o+1]+u*(rig[o+13]-rig[o+1]);
      const cz=rig[o+2]+u*(rig[o+14]-rig[o+2]);
      const root=.152*width+.115*max(0,width-flippers);
      X=x+side*(root-.152+(cx-.152)*(flippers-1));
      Y=y+(cy+.088)*(flippers-1);
      Z=z-.34*(length-1)+(cz+.34)*(flippers-1);
      // Keep the proximal blade under the rim during recovery.
      const h=(Z/length-.02)/.51,r=(X/width/.393/(1-.19*h))**2+h*h;
      Y+=(min(Y,.009+.016*h)-Y)*(1-smooth(1,1.16,r));
    }else if(kind>=32){
      // Translate the whole skull with its neck, preserving the eyes,
      // jaw and face proportions even on a very broad or short shell.
      const head=smooth(.4,.54,-v[i+2]);
      X+=x*(1-width)*head;
      Z+=(z+.47)*(1-length)*head;
    }
    out[j]=X;out[j+1]=Y;out[j+2]=Z;
  }
}

function sharkPose({vertices:v},out,{length,girth,tail},time,beat){
  const age=time??0,phase=beat??(tau*age/4.6+.21*sin(.28*age));
  const spine=time===null?null:whaleSpine(phase);
  for(let i=0,j=0;i<v.length;i+=10,j+=3){
    const x=v[i],y=v[i+1],z=v[i+2];
    const caudal=smooth(3.33,4.35,z);
    const body=smooth(-5.8,-3.3,z)*(1-caudal)*(girth-1);
    let X=x*(1+.45*body),Y=y*(1+body+caudal*(tail-1)),Z=z*length;
    if(spine){
      // Scale the arc length of the shared 32-joint spine independently
      // of the transverse offsets, including the gills and pectoral fins.
      const t=min(32,max(0,(z+6.4)*2.5)),l=min(31,Math.floor(t));
      const k=4*l,b=t-l,a=1-b;
      Z=length*(a*spine[k+1]+b*spine[k+5])-X*(a*spine[k+2]+b*spine[k+6]);
      X=length*(a*spine[k]+b*spine[k+4])+X*(a*spine[k+3]+b*spine[k+7]);
      Y+=max(0,abs(x)-1.06)**2*.059*sin(.62*phase-.85*z);
      const pump=sin(1.6*phase-.53*z),gill=(z+3.9)*1.61;
      X+=x*.016*pump*Math.exp(-gill*gill);
      Y-=.064*max(0,pump)*smooth(5.66,6.4,-z)*(1-smooth(-.36,-.14,y));
    }
    out[j]=X;out[j+1]=Y;out[j+2]=Z;
  }
}

const rigs=new Map([
  ['ray',[manta,rayPose]],
  ['turtle',[seaTurtle,turtlePose]],
  ['shark',[whaleShark,sharkPose]]
]);

// base stays immutable for paint coordinates. pose reuses one output
// buffer and takes elapsed seconds, or null for a still editing pose.
export function createHero(id,reduced=false){
  const spec=heroes.find(h=>h.id===id);
  if(!spec)throw new RangeError('Unknown Pelagia hero '+id);
  const [build,deform]=rigs.get(id);
  const chart=id==='turtle'?turtleChart():id==='shark'?sharkChart():undefined;
  const mesh=build(reduced,chart),out=new Float32Array(mesh.vertices.length/10*3);
  const settings={};
  function pose(values={},time=null,beat){
    for(const c of spec.controls){
      const v=Number(values[c.key]??1);
      settings[c.key]=Number.isFinite(v)?min(c.max,max(c.min,v)):1;
    }
    deform(mesh,out,settings,time,beat);
    return out;
  }
  // Sample the cheek reference when baking the head island.
  let face;
  if(id==='turtle'){
    const v=mesh.vertices;
    face=new Float32Array(v.length/5).fill(-1);
    for(let i=0,k=0;i<v.length;i+=10,k+=2)if(v[i+9]>=32){
      face[k]=.5-(v[i+2]+.62)/.48;
      face[k+1]=.5-(v[i+1]-.79*(abs(v[i])-.052))/.32;
    }
  }
  const base=pose().slice();
  return {base,indices:mesh.indices,pose,face,vertices:mesh.vertices,
    uv:mesh.uv??planarUV(id,base),islands:mesh.islands};
}
