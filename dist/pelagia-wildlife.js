// Rest shapes in animal space. Keep the same relief, markings and eye
// geometry in the software preview, all five frusta and the shadow pass.
import {Mesh} from './pelagia-mesh.js';
import {clamp} from './game.js';

const {sin,cos,PI,exp,sqrt,abs,max,min,floor}=Math,tau=2*PI;
const bell=x=>exp(-x*x);
const blend=(a,b,k)=>a.map((n,i)=>n+(b[i]-n)*k);
const shade=(a,k)=>a.map(n=>n*k);
const ink=[.034,.027,.022],umber=[.38,.13,.085],rust=[.77,.315,.177],apricot=[.995,.713,.468];

// Cubic interpolation between cross sections.
function section(rows,t){
  const last=rows.length-1,s=clamp(t)*last,i=min(last-1,floor(s)),v=s-i;
  const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(last,i+2)];
  return b.map((n,k)=>n+.5*v*(c[k]-a[k]+v*(2*a[k]-5*n+4*c[k]-d[k]+v*(3*(n-c[k])+d[k]-a[k]))));
}
function pigment(x,y,z){
  const w=sin(13*x+17*y+3*cos(z*18-7*x));
  return .5+.21*w+.18*sin(31*z-8*y+3*w+sin(x*26))+.11*cos(61*y-37*x+47*z);
}
function copper(u,v,[x,y,z]){
  const m=pigment(x,y,z);
  return blend(blend(umber,rust,clamp(m*1.68)),apricot,clamp((m-.61)*2.35));
}

// A ruffled eye socket, iridescent radial fibres and a horizontal aperture.
// Build in the plane of each eye to keep the pupil seated on the cornea.
function orbit(g,point,s){
  const folds=[
    [.245,.208,-.106],[.227,.192,.002],[.187,.158,.068],
    [.162,.129,.081],[.149,.111,.077],[.136,.102,.093],
    [.131,.093,.111],[.119,.079,.116],[.112,.072,.097]
  ];
  g.grid(44,24,15,(u,v,p)=>shade(copper(u,v,p),.82+.23*cos(v*14)-.27*v**8),(u,v)=>{
    const a=u*tau,[w,h,d]=section(folds,v);
    const tuft=bell((cos(a)-.23)/.19)*max(0,sin(a))**4*bell((v-.29)/.21);
    const ripple=(.007*sin(8*a+7*v)+.004*sin(19*a))*(1-v);
    return point((w+ripple)*cos(a),h*sin(a)+.017*cos(a)+.086*tuft+ripple,d);
  });
  // Nearly black limbal ring, bronze iris, then the slit in the centre.
  g.grid(48,12,16,(u,v)=>{
    const grain=.86+.085*sin(119*tau*u)+.09*sin(21*tau*u)+.14*cos(13*tau*u);
    const iris=shade(blend([.67,.305,.094],[1,.837,.422],.47-.4*sin(tau*u)),grain);
    return blend(ink,iris,clamp((v-.15)*7)*clamp((.91-v)*8));
  },(u,v)=>{
    const a=u*tau,x=cos(a),y=sin(a);
    return point(.133*(1-.39*v)*x,.091*(1-.77*v)*y+.014*x,.079+.065*(1-(1-v)**2));
  });
  g.grid(36,5,16,ink,(u,v)=>{
    const x=cos(tau*u)*v;
    return point(.082*x,.0214*v*sin(tau*u)+.014*x,.144+.009*(1-v*v));
  });
  g.oval(point(-s*.041,.029,.145),[.009,.006,.005],16,[.83,.94,1],8);
}

export function mantle(){
  const g=new Mesh();
  // y, width, depth, backward lean, lateral drift. The mantle narrows
  // into the collar just behind the eyes then flows into the arm crown.
  const profile=[
    [-.59,.19,.18,.01,0],[-.46,.54,.445,.031,0],[-.31,.627,.488,.062,0],
    [-.174,.547,.472,.062,0],[-.021,.519,.446,.041,0],
    [.108,.511,.416,.009,0],[.21,.448,.416,-.053,-.018],
    [.31,.447,.445,-.13,-.041],[.48,.49,.456,-.186,-.075],
    [.65,.46,.402,-.239,-.115],[.799,.355,.32,-.28,-.142],
    [.893,.217,.202,-.301,-.172],[.94,0,0,-.304,-.178]
  ];
  g.grid(96,74,15,copper,(u,v)=>{
    const [y,w,h,back,drift]=section(profile,v),a=u*tau,x=w*cos(a),z=h*sin(a);
    const m=pigment(x,y,z);
    const tuft=clamp((m-.59)*2.89);
    const papilla=.078*tuft**2+.011*sin(a*23+23*v)*sin(v*51);
    const flutes=.052*cos(8*a+.5*sin(y*11))*bell((y+.34)/.17);
    const fold=.027*sin(y*63+sin(a*3))*bell((y-.247)/.11);
    const r=1+papilla+flutes+fold;
    return [drift+r*x,y+.042*sin(a)*sin(PI*v),back+r*z];
  },-1);
  for(const s of [-1,1]){
    orbit(g,(x,y,z)=>[s*(.335+.879*x+.477*z),.086+y+.085*z,.348+.88*z-.477*x],s);
    // Low creases radiate into the skirt from the bases of the eye turrets.
    for(let j=0;j<3;j++){
      const points=Array.from({length:14},(_,i)=>{
        const t=i/13,a=1.22-.22*j-.21*t+.04*sin(t*PI);
        return [s*(.509+.066*t)*cos(a),-.046-.29*t+.043*j,.055+(.429+.054*t)*sin(a)];
      });
      g.tube(points,v=>.023*sin(PI*v),15,copper,7);
    }
  }
  // Siphon with rolled mouth tucked beneath the right eye.
  g.grid(22,14,15,(u,v,p)=>shade(copper(u,v,p),.97-.77*v**6),(u,v)=>{
    const a=u*tau,[r,d]=section([[.103,0],[.092,.09],[.065,.21],[.062,.248],[.047,.249],[.038,.208]],v);
    return [.423+d*.57+r*cos(a),-.094-d*.49+r*sin(a),.159+d*.73-.6*r*cos(a)+.43*r*sin(a)];
  });
  return g.finish();
}

const radius=v=>.006+.179*(1-v)**1.23;
export function webbing(){
  const g=new Mesh();
  g.grid(14,12,22,(u,v,p)=>shade(copper(u,v,p),.93-.12*sin(PI*u)),(u,v)=>{
    const scallop=sin(PI*u),t=v*(.321-.087*scallop);
    return [u,t,radius(t)*(.595-.34*scallop)+.006*sin(5*PI*u)*v];
  });
  return g.finish();
}

export function arm(){
  const g=new Mesh();
  // The third coordinate faces the oral surface. The rig transports this
  // cross section with the arm, including the two staggered sucker rows.
  g.grid(18,54,15,(u,v,[x,y,z])=>{
    const skin=copper(u,v,[x,y*1.7,z]);
    return blend(skin,[.97,.663,.434],clamp((sin(tau*u)-.48)*2.04)*.83);
  },(u,v)=>{
    const a=u*tau,r=radius(v)*(1+.021*sin(66*v+2*cos(a)));
    return [1.04*r*cos(a),v,.92*r*sin(a)];
  },-1);
  for(const s of [-1,1])for(let i=0;i<23;i++){
    const t=(i+(s+1)*.22)/23,v=.093+.864*(1-(1-t)**1.91),r=radius(v);
    const scale=.364*r,tilt=s*.388;
    // Flared wall, raised cream lip and a recessed darker cup.
    g.grid(9,4,20,(u,w)=>shade(apricot,[.67,.92,1.19,1.04,.39][w*4]),(u,w)=>{
      const j=w*4,h=[-.23,.27,.45,.46,.11][j]*scale;
      const size=[.8,1,.92,.66,.13][j]*scale,x=size*cos(tau*u);
      return [tilt*(r+h)+.92*x,v+size*.435*sin(tau*u),.83*r+.92*h-tilt*x];
    });
  }
  return g.finish();
}

// Left and right widths, thickness and drifting centre line from the
// offset mouth to the narrow peduncle. Height is shared by attached details.
const flatSections=[
  [.025,.013,.006,-.065],[.122,.116,.058,-.054],[.178,.174,.088,-.032],
  [.246,.234,.101,-.014],[.298,.287,.099,-.008],[.326,.301,.085,0],
  [.314,.296,.074,.008],[.284,.272,.059,.011],[.221,.231,.048,.012],
  [.15,.169,.037,.007],[.083,.095,.027,.002],[.056,.055,.024,0],
  [.059,.057,.018,0],[.049,.048,.001,0]
];
const body=t=>section(flatSections,t);
const along=t=>-.656+1.177*t;
function back(x,z){
  const [l,r,h,c]=body((z+.656)/1.177);
  return h*max(0,1-((x-c)/(x<c?l:r))**2)**.69;
}
const dark=[.211,.187,.119],buff=[.835,.767,.559];
function sandfish(u,v,[x,y,z]){
  const k=pigment(x,.21*sin(25*z)+.19*x,z);
  return blend(dark,buff,.23+.64*k);
}
function fin(u,v,p){
  const bars=.78+.21*cos(16*PI*v+2*cos(v*7));
  return shade(blend(sandfish(u,v,p),buff,.34+.26*u),bars*(.89+.15*cos(96*PI*v))*(1-.4*bell((u-.76)/.102)));
}
// Bake a few of the larger eyespots for the software rasterizer. In
// WebGL these are evaluated per fragment, including the irregular rims.
function previewPigment(u,v,p){
  let c=sandfish(u,v,p);
  for(const [x,z,r] of [[-.129,-.19,.026],[.015,-.191,.029],[.131,-.238,.021],
    [-.047,.039,.021],[.131,.102,.02],[-.16,.174,.026],[.025,.219,.029]]){
    const d=Math.hypot(p[0]-x,p[2]-z);
    if(d<r+.015)c=blend([.096,.112,.064],[.607,.79,.681],clamp((d-r+.009)*72));
  }
  return c;
}
export function flounder(preview=false){
  const g=new Mesh();
  const pattern=preview?previewPigment:sandfish;
  g.grid(60,74,17,(u,v,p)=>p[1]<0?[.852,.784,.633]:pattern(u,v,p),(u,v)=>{
    const [l,r,h,c]=body(v),a=u*tau,x=cos(a),y=sin(a);
    return [c+(x<0?l:r)*x,h*y*abs(y)**.38*(y<0?.435:1),along(v)-.013*bell(v/.034)*abs(y)];
  });
  // Thin scalloped fins follow the back and belly, with independent
  // lengths, sweeps and raised rays, continuous all the way to the tail.
  for(const s of [-1,1]){
    g.grid(8,192,21,fin,(u,v)=>{
      const t=s===-1?.185+.668*v:.039+.819*v,[l,r,,c]=body(t);
      const ray=cos(96*PI*v),w=sin(PI*v)**.62*(.112+.009*sin(15*v)+.003*ray);
      return [c+s*((s<0?l:r)*.97+w*u),u*(.014*sin(16*v+s)+.003*ray)-.007,along(t)+u*w*(.22+.87*v)];
    },-s);
  }
  g.grid(9,64,21,(u,v,p)=>fin(u,v/3,p),(u,v)=>{
    const k=2*v-1,ray=cos(32*PI*v);
    return [k*(.044+.117*u),.014*u*sin(4*k)+.003*u*ray,.393+.362*u-.066*k*k*u+.006*u*ray];
  });
  // Swept pectoral fin, gill cover, lateral line and offset jaw.
  g.grid(12,32,21,(u,v,p)=>shade(fin(u,v/6,p),.79),(u,v)=>{
    const x=-.14-u*.062+(.019+.081*u)*(v-.5),z=-.31+.217*u-.055*u*(v-.5)**2;
    return [x,back(x,z)+.002+.028*u+.003*sin(16*PI*v),z];
  });
  function seam(path,r,c){
    g.tube(Array.from({length:36},(_,i)=>{
      const [x,z]=path(i/35);return [x,back(x,z)+.0008,z];
    }),v=>r*sin(PI*v)**.47,17,c,6);
  }
  seam(t=>[-.198+.126*t+.038*sin(PI*t),-.321-.104*t+.043*sin(PI*t)],.005,[.254,.209,.155]);
  seam(t=>[-.194+.13*t+.038*sin(PI*t),-.327-.104*t+.043*sin(PI*t)],.004,buff);
  seam(t=>[.054*bell((t-.128)/.115)-.017+.014*t,-.379+t*.825],.0028,[.727,.687,.484]);
  for(const [offset,color] of [[.019,ink],[.006,buff]]){
    seam(t=>{
      const z=-.531-.124*t,[l,,,c]=body((z+.656)/1.177);
      return [c-l+offset+.028*(1-t)**2,z];
    },.006,color);
  }
  // Both eyes face up, staggered along a single bony ridge. Flesh flows
  // from the body into each socket, with only the lens above the rim.
  for(const [x,z,dir] of [[-.065,-.493,-1],[.021,-.452,1]]){
    const h=back(x,z);
    g.grid(28,12,17,(u,v,p)=>shade(sandfish(u,v,p),.83+.19*sin(v*14)),(u,v)=>{
      const [r,d]=section([[.084,-.024],[.065,.003],[.045,.032],[.039,.042],[.032,.04]],v);
      const a=u*tau,dx=r*cos(a),dz=1.16*r*sin(a);
      return [x+dx,back(x+dx,z+dz)*(1-v)+h*v+d+.009*v*cos(a)*dir,z+dz];
    },-1);
    g.oval([x,h+.036,z],[.035,.023,.039],16,(u,v)=>blend(ink,[.687,.529,.242],clamp((v-.49)*6)*(.84+.16*cos(tau*u*11))),24);
    g.oval([x+.004*dir,h+.056,z-.003],[.021,.008,.025],16,ink,16);
    g.oval([x-.006,h+.063,z-.009],[.004,.002,.004],16,[.91,.98,1],8);
  }
  return g.finish();
}
