// Kiosk and atlas share this exact surface chart and migration clock.
export const W=1024,H=650,bytes=W*H*4,maxCount=164,slots=6;
export const ranges={length:[.4,2.6],height:[.35,2.8],width:[.3,3],tail:[.2,3.1],fins:[.25,3.4],eye:[.3,2.6],size:[.5,2.1],cohesion:[0,1],species:[0,3]};
// Projected footprint plus a turning allowance for length and swept fins.
export function population(s){
  const long=s.length*(.72+.28*s.tail), tall=s.height*Math.max(1,s.tail*.72,s.fins*.56);
  const wide=s.width*Math.max(1,.65*s.fins);
  const area=.48*long*tall+.22*long*wide+.18*long*long+.12*tall*wide;
  return Math.min(maxCount,Math.max(8,Math.round(72/area)));
}
export function design(input){
  const result={};
  for(const [name,[low,high]] of Object.entries(ranges)){
    const value=input?.[name];
    if(!Number.isFinite(value)||value<low||value>high||name==='species'&&!Number.isInteger(value))throw Error('Invalid '+name);
    result[name]=value;
  }
  return result;
}
export function chart(original){
const patches=[{nx:12,ny:14,part:0,side:0},{nx:4,ny:5,part:1,side:-1},{nx:2,ny:3,part:2,side:-1},{nx:2,ny:1,part:3,side:-1},{nx:4,ny:5,part:1,side:1},{nx:2,ny:3,part:2,side:1},{nx:2,ny:1,part:3,side:1}];
let vstart=0,istart=0;const triangles=[],geometry=[];
for(const patch of patches){
 const {nx,ny,part,side}=patch;
 const num=nx*ny*6;
 for(let at=istart;at<istart+num;at+=3){
  const inds=Array.from(original.indices.subarray(at,at+3));
  const tri=[];
  for(const i of inds){
   const off=i*10,p=Array.from(original.vertices.subarray(off,off+3)),n=Array.from(original.vertices.subarray(off+3,off+6)),c=Array.from(original.vertices.subarray(off+6,off+9));
   const q=i-vstart,u=(q%(nx+1))/nx,v=Math.floor(q/(nx+1))/ny;
   let x,y,anchor;
   if(part===0){x=35+(p[2]+.48)*795;y=147-p[1]*795;anchor=p;}
   if(part===1){x=746+(p[2]-.262)*730;y=147-p[1]*585;anchor=[0,0,.262];}
   if(part===2){x=736+(p[2]+.17)*553;y=385-p[1]*460;anchor=[0,side*(.118-.042*v),-.17+.39*v];}
   if(part===3){x=740+u*116;y=527+v*83;anchor=[side*.052,0,-.21+.16*u];}
   geometry.push(...p,...n,...c,x/W,y/H,...anchor,part);
   tri.push({x,y,p,c,anchor,part});
  }
  triangles.push(tri);
 }
 vstart+=(nx+1)*(ny+1);istart+=num;
}
if(vstart*10!==original.vertices.length||istart!==original.indices.length)throw Error('Pelagia mesh patch mismatch');
  return {triangles,geometry};
}
// Opposite flanks and paired pectoral fins share UVs.
export function schoolMesh(original){
  const {geometry}=chart(original),indices=[],vertices=[],extra=[],seen=new Map();
  for(let i=0;i<geometry.length;i+=15){
    const key=geometry.slice(i,i+15).map(x=>Object.is(x,-0)?'-0':x).join(',');
    if(!seen.has(key)){
      seen.set(key,vertices.length/10);
      vertices.push(...geometry.slice(i,i+9),7);
      extra.push(...geometry.slice(i+9,i+15));
    }
    indices.push(seen.get(key));
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices),extra:new Float32Array(extra)};
}
export function timing(speed=1.7,gap=6.096,delay=null){
  if(!Number.isFinite(speed)||speed<.9||speed>2.4||!Number.isFinite(gap)||gap<0||gap>10)throw Error('Invalid transition timing');
  if(delay!=null&&(!Number.isFinite(delay)||delay<0||delay>30))throw Error('transitSeconds must be 0–30');
  const first=2.6,transit=delay??gap/speed,spread=gap/speed+3.4;
  return {first,speed,transit,spread,arrival:first+transit,reset:first+spread+1.9};
}
export function member(i,n,plan){
  const rank=i/(n-1),u=(i*.61803398875+.25)%1,scale=.84+.27*((i*.754877666+.38)%1);
  return {leave:plan.first+plan.spread*rank,enter:plan.arrival+plan.spread*rank,level:.21+.247*u,scale};
}
// Extent bound includes the pectoral reach and travelling wave, even at silly proportions.
export function extent(s){
  return Math.hypot(s.length*Math.max(.52,.30+.292*s.tail,.18+.18*s.fins),
    s.height*Math.max(.15,.192*s.tail,.118+.06*s.fins),Math.max(.28,.105*s.width+.20,.094*s.width+.093*s.width*s.fins+.06));
}
export const bodySize=s=>Math.min(.345,.51/extent(s));
