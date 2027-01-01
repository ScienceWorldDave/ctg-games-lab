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
export const duration=6200,heroVersion='heroes-1';
export const charts={
  ray:{width:1024,height:1024,span:5.92,center:1.18},
  shark:{width:1024,height:384,span:13.25,center:.32},
  turtle:{width:1536,height:768}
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

// The turtle's procedural patches already split vertices along the seams.
// Use their generating parameters, independent of LOD, articulation and size.
// The head seam runs under the chin. Blades open along the trailing edge.
export function turtleChart(){
  const coords=[],islands=[];
  function grid(part,kind,start,nx,ny,points){
    const end=start+(nx+1)*(ny+1);
    islands.push({part,kind,start,end});
    for(let k=0;k<points.length;k++){
      const [x,y,z]=points[k],u=k%(nx+1)/nx,v=Math.floor(k/(nx+1))/ny;
      let a,b;
      if(kind===28||part==='belly'){
        a=(kind===28?256:760)+x*578;b=323+(z-.02)*578;
      }else if(part==='rim'){
        a=18+u*980;b=640+v*30;
      }else if(kind===30||kind===31){
        const fore=kind===30;
        a=(fore?1036:x<0?1036:1292)+v*(fore?474:216);
        b=(fore?(x<0?377:525):678)+(u-.5)*132*Math.sqrt(Math.max(.001,1-v**(fore?13:8)));
      }else if(kind===32){
        a=1036+474*u;
        b=22+264*v*v;
      }else if(kind>=33){
        // Eye geometry samples the cheek beneath it in the skull chart.
        const d=(z+.84)/.514;
        a=1036+474*((x<0?.75:.25)+(x<0?-1:1)*(y+.003)/.47);
        b=22+264*d;
      }else{
        a=18+(x>0?2:0)*249+(z>0?249:0)+232*u;b=690+62*v;
      }
      coords.push(a/1536,b/768);
    }
  }
  return {grid,finish:()=>({uv:Float32Array.from(coords),islands})};
}
