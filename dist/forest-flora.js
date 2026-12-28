// Instanced understory, in metres, +Y up. Thin blades and petals are two-sided.
// 10 rachis / petiole, 11 pinna, 12 broad leaf, 13 stipe, 14 pileus,
// 15 lamellae, 16 petals, 17 pollen. Colours are sRGB, including the emitters.
import {Mesh,randomStream} from './pelagia-mesh.js';
const {sin,cos,PI,abs,pow,max,hypot}=Math,tau=PI*2,golden=2.39996323;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const tint=(c,k)=>c.map(v=>Math.min(1,k*v));
const samples=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
const radial=([x,y,z],a,r,h,s=0)=>[x+cos(a)*r-sin(a)*s,y+h,z+sin(a)*r+cos(a)*s];
const earth=[0,0,0];
const stream=seed=>randomStream(Math.imul(seed,0x9e3779b1));

// The first or last row of a grid can converge to a point (a leaflet
// tip, the crown of a cap). Send just the fan of triangles at those ends.
function trimPoles({indices,verts}){
  const same=(a,b)=>abs(verts[10*a]-verts[10*b])+abs(verts[10*a+1]-verts[10*b+1])
    +abs(verts[10*a+2]-verts[10*b+2])<1e-8;
  let n=0;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(same(a,b)||same(b,c)||same(c,a))continue;
    indices[n++]=a;indices[n++]=b;indices[n++]=c;
  }
  indices.length=n;
}

// Western sword fern. The outer, older fronds bend past horizontal. The
// shortened upper margin of each pinna forms a little forward-facing hilt.
export function fern(seed,reduced=false){
  const random=stream(seed),g=new Mesh(),count=reduced?6:9;
  const start=tau*random(),warm=random();
  for(let f=0;f<count;f++){
    const age=f/(count-1),a=start+golden*f+.29*random();
    const length=(.57+.54*age)*(.9+.17*random());
    const lean=.095+.31*age+.055*random(),arc=.62+1.39*age+.20*random();
    const twist=.42*(random()-.5),curl=.092*(random()-.5);
    const blade=mix([.31,.67,.26],[.043,.395,.227],age*.86+.11*random());
    const color=mix(blade,[.095,.54,.38],.32*warm);
    const at=t=>radial(earth,a,
      .026+length*(cos(lean)-cos(lean+t*arc))/arc,
      -.023+length*(sin(lean+t*arc)-sin(lean))/arc,
      curl*t*t);
    g.tube(samples(reduced?7:13,at),t=>.0053-.0046*t,10,
      (u,v)=>mix([.28,.22,.073],[.65,.89,.34],v),3);

    const pairs=(reduced?8:12)+Math.round(age*(reduced?3:6)),pitch=.81*length/pairs;
    for(let i=0;i<pairs;i++)for(const side of [-1,1]){
      const k=(i+(side===1?.16:.41))/pairs,t=.173+.801*k;
      const o=at(t),theta=lean+t*arc,dr=sin(theta),dy=cos(theta);
      const bank=twist*sin(5*t)+.135*side;
      const size=pow(sin(PI*(.08+.92*k)),.57)*(1.12-.36*k);
      const w=pitch*(1.05+.10*random())*Math.min(1,1.7*size);
      const l=(.079+.042*age)*size*(.89+.18*random());
      const bow=l*(.30+.62*k*k)+.19*w;
      const rgb=tint(color,.74+.27*t+.13*random());
      // Span, distance along the rachis and relief above the folded blade.
      const vertex=(s,d,h,light)=>{
        const b=l*s*side,r=bow*s*(.48+.52*s)+w*d;
        const lift=bank*b+w*h-.13*l*s*s;
        const p=radial(o,a,r*dr-lift*dy,r*dy+lift*dr,b);
        const slope=.29*side*s-bank;
        const n=radial(earth,a,-dy,dr,slope).map(v=>v/hypot(1,slope));
        g.vertex(p,n,tint(rgb,light),11);
      };
      const idx=g.verts.length/10;
      vertex(.34,.03,.126,1.27); // raised midrib
      vertex(-.015,-.34,0,.74);
      vertex(-.015,.27,0,.83);
      if(!reduced)vertex(.18,.69,.005,1.06);
      vertex(.53,.38,.023,1.02);
      vertex(1,0,.044,1.40);
      vertex(.55,-.41,-.015,.90);
      if(!reduced)vertex(.19,-.49,.016,.75);
      const edge=g.verts.length/10-idx-1;
      for(let j=0;j<edge;j++){
        const a=idx+1+j,b=idx+1+(j+1)%edge;
        if(side>0)g.indices.push(idx,b,a);
        else g.indices.push(idx,a,b);
      }
    }
  }

  // A single crozier, rolled into a continuous shrinking spiral.
  const height=.43+random()*.16,angle=start+1.76;
  const bend=samples(reduced?5:9,t=>radial(earth,angle,.085*sin(t*PI*.5),-.02+(height+.02)*t));
  for(const p of samples(reduced?11:24,t=>{
    const r=.045*(1-.89*t);
    return radial(earth,angle,.04+r*cos(t*9.5),height+r*sin(t*9.5));
  }).slice(1))bend.push(p);
  g.tube(bend,t=>.007-.003*t,10,(u,v)=>mix([.31,.42,.11],[.82,.93,.38],v),reduced?3:5);
  return g.finish();
}

// A tuft of bonnet fungi. Each cap has a distinct rim, fluted mantle,
// and radially pleated underside. Both surfaces share the very same margin.
export function lanterns(seed,reduced=false){
  const g=new Mesh(),random=stream(seed),start=random()*tau;
  const blue=random(),groupScale=.93+.14*random();
  const body=mix([.062,.50,.44],[.095,.34,.62],blue);
  const light=mix([.53,1,.83],[.61,.94,1],blue);
  const crown=mix([.063,.27,.26],[.088,.16,.4],blue);
  const sizes=[1,.74,.56,.81,.43,.36,.48];
  for(let i=0;i<(reduced?5:sizes.length);i++){
    const age=sizes[i],scale=groupScale*(.92+.135*random());
    const a=start+golden*i+.17*random(),b=a+random()*1.38-.69;
    const spread=i?(i>3?.114:.079)*(.92+.18*random()):.013;
    const radius=(.01+age*.047)*scale;
    const height=(.027+age*.183)*scale;
    const deep=radius*(1.27-.69*age+.08*random());
    const tilt=.083+.25*random(),phase=random()*tau;
    const thickness=.0013+.0046*age;
    const stalk=t=>radial(earth,a,spread*(.42+.58*t)+.014*sin(PI*t),
      -.012+t*(.012+height-deep*.48),.008*sin(t*tau));
    g.tube(samples(reduced?4:7,stalk),t=>thickness*(.76+.5*(1-t)**4+.20*t**6),13,
      (u,t)=>mix(tint(body,.48),light,.09+.81*t),reduced?5:7);
    const center=radial(earth,a,spread,height);
    const steps=reduced?(i===0?16:i<4?12:10):(i===0?32:i<4?26:20);
    const ribs=steps*.5;
    // A lifted shoulder gives the mature caps an undulating, backlit lip.
    function mantle(u,s,under){
      const q=u*tau,fold=cos(q*ribs),wave=sin(3*q+phase)+.44*cos(5*q);
      const r=radius*s*(1+(.031*wave+.014*fold)*s*s);
      const drop=under?1-.47*(1-s)**2+.096*sin(PI*s)*(.75+.72*fold):
        (1.73-.31*age)*s*s-(.73-.31*age)*s**5;
      const y=radius*(.066*wave-.024*fold)*s*s*s-deep*drop;
      return radial(center,b,r*cos(q)*cos(tilt)-y*sin(tilt),y*cos(tilt)+r*cos(q)*sin(tilt),r*sin(q));
    }
    g.grid(steps,reduced?5:7,14,(u,v)=>{
      const pole=mix(crown,body,.44+.56*sin(v*PI));
      const c=mix(pole,light,.08+.75*v**4);
      return tint(c,1+.105*cos(u*tau*ribs)*v+.08*cos(3*u*tau+phase));
    },(u,v)=>mantle(u,v,false));
    g.grid(steps,reduced?2:4,15,(u,v)=>mix(light,body,.57*v+.19*(1-cos(u*tau*ribs))*sin(v*PI)),
      (u,v)=>mantle(u,1-v,true));
  }
  trimPoles(g);
  return g.finish();
}

// Redwood sorrel. The paired lobes of each leaflet fold down the middle,
// leaving three distinct heart-shaped tips above a common petiole.
export function sorrel(seed,reduced=false){
  const g=new Mesh(),random=stream(seed),start=tau*random();
  const count=reduced?4:6;
  for(let i=0;i<count;i++){
    const a=start+i*golden,h=.145-.014*i+.012*random(),r=i?.075+.036*random():.021;
    const top=radial(earth,a,r,h),spin=random()*tau;
    const length=.043+.019*random(),shade=random()*.4+.75;
    g.tube(samples(reduced?2:3,t=>radial(earth,a,r*(t+.21*sin(t*PI)),t*(h+.01)-.01)),
      t=>.0017-.00047*t,10,[.26,.37,.131],3);
    for(let j=0;j<3;j++){
      const fold=.22*random(),angle=spin+j*tau/3;
      g.grid(reduced?4:8,reduced?2:3,12,(u,v)=>{
        const blade=mix([.084,.37,.16],[.46,.78,.23],.23+.55*v);
        return tint(blade,shade*(1-.25*abs(u-.5)+.17*cos(u*4*PI)));
      },(u,v)=>{
        const s=u*2-1;
        const l=length*v*(.711+.33*sin(3.18*abs(s))-.069*s*s);
        const y=length*(.17*sin(v*PI)+v*(.26*abs(s)-fold)-.26*v*v);
        return radial(top,angle+s*1.012,l,y);
      });
    }
  }
  trimPoles(g);
  return g.finish();
}

// Western trillium. Three broad blades, three pointed sepals, three ivory
// petals with rose-purple aging at the margins, six pollen-bearing stamens.
export function trillium(seed,reduced=false){
  const g=new Mesh(),random=stream(seed),start=tau*random();
  const h=.186+.064*random(),r=.022+random()*.025,rose=.27+.73*random();
  const node=radial(earth,start,r,h),bud=radial(node,start,-.013,.065);
  const stemColor=(u,t)=>mix([.19,.23,.086],[.54,.71,.27],t);
  g.tube(samples(reduced?3:6,t=>radial(earth,start,r*t*t,(h+.02)*t-.02)),
    t=>.0052-.0025*t,10,stemColor,reduced?4:7);
  g.tube(samples(3,t=>mix(node,bud,t)),()=>.0024,10,stemColor,reduced?3:5);
  for(let j=0;j<3;j++){
    const a=start+j*tau/3,l=.132+.037*random(),slope=random()*.18;
    g.grid(reduced?4:8,reduced?4:7,12,(u,v)=>{
      const veins=pow(.5+.5*cos((reduced?4:8)*PI*u),4);
      return tint(mix([.066,.25,.147],[.273,.57,.19],v),.9+.52*veins);
    },(u,v)=>{
      const s=u*2-1;
      const w=l*.375*pow(max(0,sin(v*PI)),.81)*(1.27-.55*v);
      const y=l*(.24*sin(v*PI)+slope*v-.23*v*v)
        +w*(s*s*.36-.036*cos(4*PI*s)+.066*sin(8*v+s));
      return radial(node,a,l*v,y,s*w);
    });
    g.grid(reduced?2:4,reduced?2:4,12,[.215,.419,.143],(u,v)=>
      radial(bud,a,.052*v,.006*sin(v*PI)-.009*v,(u*2-1)*.014*sin(PI*v)));
    const cup=.42+.24*random();
    g.grid(reduced?4:8,reduced?4:6,16,(u,v)=>{
      const blush=rose*(.73*v*v+.23*abs(2*u-1));
      const c=mix([1,.985,.882],[.943,.504,.752],blush);
      return tint(c,.85+.13*sin(u*PI)+.04*cos(u*tau*4));
    },(u,v)=>{
      const s=u*2-1,w=.026*pow(max(0,sin(PI*v)),.73);
      const y=.061*(v*cup+.227*sin(PI*v)-.13*v**4)
        +w*(.31*s*s+.068*sin(4*PI*s+5*v));
      return radial(bud,a+PI/3,.061*v,y,s*w);
    });
  }
  for(let j=0;j<6;j++){
    const a=start+j*tau/6;
    const end=radial(bud,a,.0085,.017+.003*random());
    g.tube([bud,end],()=>.00091,17,[1,.86,.31],3);
    g.oval(end,[.0017,.005,.0017],17,[1,.56,.095],reduced?4:6);
  }
  g.oval(radial(bud,0,0,.011),[.005,.01,.005],17,[.88,.85,.24],reduced?4:8);
  trimPoles(g);
  return g.finish();
}
