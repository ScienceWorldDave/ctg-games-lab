import {cross,diff,unit} from './spatial.js';
export const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
export function multiply(a,b){
  return b.map((_,i)=>{
    const r=i%4,k=i-r;
    return a[r]*b[k]+a[r+4]*b[k+1]+a[r+8]*b[k+2]+a[r+12]*b[k+3];
  });
}
export const point=(m,[x,y,z],w=1)=>[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+w*m[i+12]);
function trs(t=[0,0,0],q=[0,0,0,1],s=[1,1,1]){
  const [x,y,z,w]=q;
  return [1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),0,
    2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),0,
    2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y),0,...t,1].map((n,i)=>i<12?n*s[i>>2]:n);
}
export function transform(o){
  let m=trs(o.pos);
  for(const i of [2,1,0]){
    const a=o.rot[i]*Math.PI/360,q=[0,0,0,Math.cos(a)];q[i]=Math.sin(a);
    m=multiply(m,trs(undefined,q));
  }
  return multiply(m,trs(undefined,undefined,o.size));
}
export function normalMatrix(m){
  const [a,b,c]=[0,4,8].map(i=>m.slice(i,i+3));
  const n=[...cross(b,c),...cross(c,a),...cross(a,b)];
  return n.map(x=>x*(a[0]*n[0]+a[1]*n[1]+a[2]*n[2]<0?-1:1));
}
export const normal=(n,[x,y,z])=>unit([0,1,2].map(i=>n[i]*x+n[i+3]*y+n[i+6]*z));
export function visible(scene){
  const out=[];
  function visit(parent,m){
    for(const o of scene.items)if(o.parent===parent&&!o.hidden){
      const world=multiply(m,transform(o));
      if(o.type!=='Group')out.push({o,world,n:normalMatrix(world),mesh:scene.assets[o.type]||primitive(o.type)});
      visit(o.id,world);
    }
  }
  visit(null,identity);return out;
}
const cache=new Map();
export const types=['Box','Sphere','Cylinder','Plane','Group'];
export function primitive(type){
  if(cache.has(type))return cache.get(type);
  const v=[],idx=[];
  const vertex=(p,n)=>{v.push(...p,...n,1,1,1);};
  function quad(points,n){
    const k=v.length/9;
    points.forEach(p=>vertex(p,n));idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  if(type==='Box'||type==='Plane'){
    for(const i of [0,1,2])for(const sign of [-1,1]){
      if(type==='Plane'&&(i!==1||sign<0))continue;
      const n=[0,0,0];n[i]=sign;
      quad([[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
        const p=n.map(x=>type==='Plane'?0:x*.5);p[(i+1)%3]=a*.5;p[(i+2)%3]=b*.5*sign;return p;
      }),n);
    }
  }else{
    const ball=type==='Sphere',rows=ball?32:1;
    for(let j=0;j<=rows;j++)for(let i=0;i<=64;i++){
      const a=i*Math.PI/32,b=(j/rows-.5)*Math.PI;
      const n=[Math.sin(a)*Math.cos(ball?b:0),ball?Math.sin(b):0,Math.cos(a)*Math.cos(ball?b:0)];
      vertex([n[0]/2,ball?n[1]/2:j-.5,n[2]/2],n);
      const k=j*65+i;if(j<rows&&i<64)idx.push(k,k+1,k+65,k+1,k+66,k+65);
    }
    if(!ball)for(const s of [-1,1]){
      const k=v.length/9;
      for(let i=0;i<64;i++)vertex([Math.sin(i*Math.PI/32)*.5,s*.5,Math.cos(i*Math.PI/32)*.5],[0,s,0]);
      for(let i=1;i<63;i++)idx.push(k,k+i,k+i+1);
    }
  }
  const mesh={v,idx};cache.set(type,mesh);return mesh;
}
export function validMesh(m){
  return Array.isArray(m?.v)&&m.v.length>0&&m.v.length%9===0&&m.v.length<=9000000&&m.v.every(n=>Number.isFinite(n)&&Math.abs(n)<1e8)&&Array.isArray(m.idx)&&m.idx.length>0&&m.idx.length%3===0&&m.idx.length<=3000000&&m.idx.every(i=>Number.isInteger(i)&&i>=0&&i<m.v.length/9);
}
// Flatten the selected static scene. Bake glTF node transforms once, keeping
// object transforms, lighting and material multipliers editable at runtime.
export function parseGLTF(bytes,files={},notes=[]){
  if(bytes.byteLength<12)throw Error('The model file is empty or incomplete.');
  const d=new DataView(bytes),decode=b=>JSON.parse(new TextDecoder().decode(b));
  let json,bin;
  if(d.getUint32(0,true)===0x46546c67){
    const length=d.getUint32(12,true);
    json=decode(bytes.slice(20,20+length));bin=bytes.slice(28+length);
  }else json=decode(bytes);
  if(json.asset?.version!=='2.0')throw Error('Expected a glTF 2.0 scene.');
  if(json.extensionsRequired?.some(k=>/meshopt_compression|draco_mesh_compression/.test(k)))
    throw Error('Draco or Meshopt compression detected. Export the model with mesh compression off.');
  if(json.animations?.length)notes.push('Animation clips omitted.');
  if(json.skins?.length)notes.push('Rigging omitted. Showing undeformed mesh geometry.');
  if(json.textures?.length)notes.push('Texture maps omitted. Using base colours.');
  if(!json.buffers?.length||!json.meshes?.length)throw Error('No mesh data in this file.');
  const buffers=json.buffers.map(b=>{
    if(!b.uri)return bin;
    if(b.uri.startsWith('data:'))return Uint8Array.from(atob(b.uri.split(',')[1]),c=>c.charCodeAt(0)).buffer;
    const data=files[decodeURIComponent(b.uri).split('/').pop()];
    if(!data)throw Error('Select the .gltf and companion .bin files together.');
    return data;
  });
  function read(id,num){
    const a=json.accessors[id],b=json.bufferViews[a.bufferView];
    if(b?.extensions?.EXT_meshopt_compression||b?.extensions?.KHR_meshopt_compression)throw Error('Export without Meshopt compression.');
    const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4},size=sizes[a.componentType];
    if(a.sparse)throw Error('Sparse accessors are unsupported. Export a dense triangle mesh.');
    if(num===3&&a.count>1e6||a.count>3e6)throw Error('Exceeded the limit of 1 million vertices or 1 million triangles. Simplify the mesh.');
    if(!buffers[b?.buffer])throw Error('Missing binary data. Export a self-contained GLB.');
    if(!size||!b||a.sparse||a.count>3000000||a.count<1||a.type!==(num===3?'VEC3':'SCALAR'))throw Error('Unsupported accessor or compressed mesh.');
    const view=new DataView(buffers[b.buffer],b.byteOffset||0,b.byteLength);
    const signed=[5120,5122].includes(a.componentType);
    const get=a.componentType===5126?'getFloat32':(signed?'getInt':'getUint')+size*8;
    const divisor=a.normalized?2**(size*8-Number(signed))-1:1;
    return Array.from({length:a.count*num},(_,i)=>view[get]((a.byteOffset||0)+Math.floor(i/num)*(b.byteStride||num*size)+(i%num)*size,true)/divisor);
  }
  const v=[],idx=[],seen=new Set();
  function visit(id,parent){
    if(seen.has(id))throw Error('Invalid node hierarchy.');
    seen.add(id);
    const node=json.nodes[id],m=multiply(parent,node.matrix||trs(node.translation,node.rotation,node.scale)),nm=normalMatrix(m);

    for(const p of json.meshes?.[node.mesh]?.primitives||[]){
      if(p.extensions?.KHR_draco_mesh_compression)throw Error('Draco mesh detected. Export without compression.');
      if((p.mode??4)<4){if(!notes.includes('Lines and points omitted.'))notes.push('Lines and points omitted.');continue;}
      if(p.targets?.length&&!notes.includes('Morph targets omitted.'))notes.push('Morph targets omitted.');
      const pos=read(p.attributes.POSITION,3),ns=p.attributes.NORMAL!=null?read(p.attributes.NORMAL,3):null;
      let indices=p.indices==null?Array.from({length:pos.length/3},(_,i)=>i):read(p.indices,1);
      if(p.mode===5||p.mode===6){
        const source=indices;indices=[];
        if(source.length>1000002)throw Error('Triangle strip or fan exceeds 1 million triangles.');
        for(let j=2;j<source.length;j++){
          if(p.mode===6)indices.push(source[0],source[j-1],source[j]);
          else indices.push(source[j-2+j%2],source[j-1-j%2],source[j]);
        }
      }
      const tint=json.materials?.[p.material]?.pbrMetallicRoughness?.baseColorFactor?.slice(0,3)||[1,1,1];
      const start=v.length/9;
      if(start+pos.length/3>1000000||idx.length+indices.length>3000000)throw Error('Mesh exceeds the one million vertex or triangle limit.');
      for(let i=0;i<pos.length;i+=3)v.push(...point(m,pos.slice(i,i+3)),...(ns&&Math.hypot(ns[i],ns[i+1],ns[i+2])?normal(nm,ns.slice(i,i+3)):[0,0,0]),...tint);
      for(const i of indices){
        if(i<0||i>=pos.length/3)throw Error('Bad triangle index.');
        idx.push(start+i);
      }
      if(!ns)for(let i=0;i<indices.length;i+=3){
        const keys=indices.slice(i,i+3).map(k=>(k+start)*9);
        const [a,b,c]=keys.map(k=>v.slice(k,k+3)),n=cross(diff(b,a),diff(c,a));
        for(const k of keys)for(let j=0;j<3;j++)v[k+3+j]+=n[j];
      }
    }
    for(const child of node.children||[])visit(child,m);
  }
  const children=new Set(json.nodes.flatMap(n=>n.children||[]));
  const roots=json.scenes?.[json.scene??0]?.nodes??json.nodes.map((_,i)=>i).filter(i=>!children.has(i));
  for(const id of roots)visit(id,identity);
  for(let i=3;i<v.length;i+=9)if(!v[i]&&!v[i+1]&&!v[i+2])v[i+1]=1;
  if(!validMesh({v,idx}))throw Error('No valid static triangles found.');
  return {v,idx};
}
export const rgb=color=>[1,3,5].map(i=>(parseInt(color.slice(i,i+2),16)/255)**2.2);
