// Dimensions in metres, measured on the neutral mesh. Sliders and transport
// keep dimensionless ratios so the two renderers share exact endpoints.
export const heroes=[
  {id:'ray',name:'Manta ray',controls:[
    {key:'span',label:'Wing span',metres:5.72,min:.72,max:1.28},
    {key:'depth',label:'Wing depth',metres:1.25,min:.50,max:1.50},
    {key:'tail',label:'Tail length',metres:2.388,min:.10,max:1.32}
  ]},
  {id:'turtle',name:'Sea turtle',controls:[
    {key:'width',label:'Shell width',metres:.8172,min:.50,max:1.50},
    {key:'length',label:'Shell length',metres:1.038,min:.50,max:1.50},
    {key:'flippers',label:'Flipper length',metres:.738,min:.25,max:1.75}
  ]},
  {id:'shark',name:'Whale shark',controls:[
    {key:'length',label:'Body length',metres:12.797,min:.78,max:1.22},
    {key:'girth',label:'Body depth',metres:1.87,min:.74,max:1.26},
    {key:'tail',label:'Tail height',metres:3.609,min:.25,max:1.75}
  ]}
];
export const duration=6200,heroVersion='heroes-4';
export const charts={
  ray:{width:1536,height:1536,span:5.92,center:1.18},
  shark:{width:2304,height:1152,span:13.25,center:.32},
  turtle:{width:2304,height:1152}
};
export const paintBytes=id=>charts[id].width*charts[id].height*4;
export function design(input){
  const spec=heroes.find(h=>h.id===input?.species);
  if(!spec)throw Error('Invalid species');
  const result={species:spec.id};
  for(const {key,min,max} of spec.controls){
    const value=input[key];
    if(!Number.isFinite(value)||value<min||value>max)throw Error('Invalid '+key);
    result[key]=value;
  }
  return result;
}
export function planarUV(id,p,stride=3){
  const {span,center,width,height}=charts[id],uv=new Float32Array(p.length/stride*2);
  for(let i=0,k=0;i<p.length;i+=stride,k+=2){
    uv[k]=.5+(id==='shark'?-p[i+2]:p[i])/span;
    uv[k+1]=.5+(id==='shark'?center-p[i+1]:p[i+2]-center)*width/height/span;
  }
  return uv;
}

// Walk each rest-pose cross section from the side to the spine and belly.
// A side projection alone loses all its vertical resolution at the spine.
// Leave the central strip aligned with the separate eye and gill geometry,
// then measure distance along the skin. Both flanks share the same paint.
function sharkFlank(points,nx,ny){
  const heights=new Float32Array(points.length),quarter=nx/4;
  for(let row=0;row<=ny;row++){
    const start=row*(nx+1),side=start+quarter;
    heights[side]=heights[side+2*quarter]=points[side][1];
    for(const dir of [-1,1]){
      let extra=0;
      for(let i=1;i<=quarter;i++){
        const k=side+dir*i,[x,y]=points[k],[px,py]=points[k-dir];
        const dy=Math.abs(y-py),arc=Math.hypot(x-px,dy);
        const blend=Math.min(1,Math.max(0,((i-.5)/quarter-.4)*6));
        extra+=blend*(arc-dy);
        // Open the back fully and allow a little compression underneath.
        heights[k]=heights[2*start+nx-k]=y+dir*extra*(dir>0?1:.68);
      }
    }
  }
  return heights;
}

// Each fin has its own silhouette. Both faces of a blade share its design.
export const sharkBody={left:222,top:100,width:2048,height:768};
export function sharkChart(){
  const {width,height,span,center}=charts.shark,scale=sharkBody.width/span;
  const coords=[],islands=[];
  function grid(part,kind,start,nx,ny,points){
    const side=part==='pectoral'||part==='pelvic'?Math.sign(points[0][0]):0;
    const flank=part==='body'&&kind===26?sharkFlank(points,nx,ny):null;
    islands.push({part,kind,side,start,end:start+points.length,nx});
    for(let k=0;k<points.length;k++){
      const [,y,z]=points[k],t=z+6.4,v=Math.floor(k/(nx+1))/ny;
      let a,b;
      switch(part){
        case 'body':
          a=sharkBody.left+sharkBody.width/2-z*scale;
          b=sharkBody.top+sharkBody.height/2+(center-(flank?.[k]??y))*scale;
          break;
        case 'top':case 'bottom':
          a=360-(t-10.76)*157;b=542-y*178;break;
        case 'dorsal':
          a=1480-(t-4.87)*166;b=234-(y-.56)*166;break;
        case 'second':
          a=869-(t-8.51)*210;b=269-(y-.251)*210;break;
        case 'anal':
          a=559-(t-8.76)*205;b=786+(-y-.195)*205;break;
        case 'pelvic':
          a=(side<0?861:1160)-(t-6.85)*193;b=804+165*v;break;
        case 'pectoral':
          a=(side<0?1681:2223)-(t-2.92)*177;b=804+304*v;break;
      }
      coords.push(a/width,b/height);
    }
  }
  return {grid,finish:()=>({uv:Float32Array.from(coords),islands})};
}

// Place the islands in a head-up silhouette, with the belly beside it.
// Coordinates use a 1536 x 768 design grid at either mesh resolution.
export function turtleChart(){
  const coords=[],islands=[];
  function grid(part,kind,start,nx,ny,points){
    const end=start+(nx+1)*(ny+1);
    islands.push({part,kind,start,end});
    for(let k=0;k<points.length;k++){
      const [x,y,z]=points[k],u=k%(nx+1)/nx,v=Math.floor(k/(nx+1))/ny;
      let a,b;
      if(kind===28){
        a=520+x*502;b=448+(z-.02)*502;
      }else if(part==='belly'||part==='rim'){
        // Unroll the vertical lip outward from the belly perimeter.
        const angle=2*Math.PI*u,r=part==='rim'?1+.064*v:Math.sin(Math.PI*v/2);
        const back=r*Math.cos(angle);
        a=1286+.393*r*Math.sin(angle)*(1-.19*back)*535;
        b=364+.51*back*535;
      }else if(kind<=31){
        // Each joint forms the rounded inner end of its own blade. The
        // trailing edge opens along u, preserving both faces of each fin.
        const s=x<0?-1:1,joint=kind===29,fore=joint?z<0:kind===30;
        const t=joint?0:v,across=2*(joint?v:u)-1;
        const taper=Math.sqrt(Math.max(0,joint?1-(1-u)**2:1-v**(fore?13:8)));
        if(fore){
          const reach=joint?186+43*u:229+269*t;
          a=520+s*reach;
          b=280-55*Math.sin(Math.PI*t)+14*t+across*taper*(57+16*Math.sin(Math.PI*t));
        }else{
          const reach=joint?-32*(1-u):180*t;
          const edge=across*taper*(43+13*Math.sin(Math.PI*t));
          a=520+s*(220+.66*reach+.75*edge);
          b=595+.75*reach-.66*edge;
        }
      }else{
        // Open under the chin. Both eyes occupy the cheek locations.
        const d=kind===32?v*v:(z+.84)/.514;
        const around=kind===32?u:(x<0?.75:.25)+(x<0?-1:1)*(y+.003)/.47;
        const nose=Math.min(1,d/.18);
        const width=268*Math.sqrt(nose*(2-nose))*(1-.37*Math.min(1,Math.max(0,(d-.37)*3)));
        a=520+(.5-around)*width;b=12+166*d;
      }
      coords.push(a/1536,b/768);
    }
  }
  return {grid,finish:()=>({uv:Float32Array.from(coords),islands})};
}
