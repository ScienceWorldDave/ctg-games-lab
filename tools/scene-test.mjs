import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery} from '../dist/game.js';
import {frames,defaults,observer,readSetup} from '../dist/spatial.js';
import {primitive,parseGLTF,validMesh,visible,point} from '../dist/models.js';
import {validateScene,readProject} from '../dist/scene.js';
import {raster} from '../dist/raster.js';
import {software} from '../dist/software.js';
const room=parseGallery(fs.readFileSync('dist/CTGWalls.obj','utf8')),settings=defaults(room);
for(const shape of ['Box','Sphere','Cylinder','Plane'])assert(validMesh(primitive(shape)));
const bytes=new Float32Array([0,0,0,1,0,0,0,1,0]).buffer;
const doc={asset:{version:'2.0'},nodes:[{mesh:0,translation:[1,2,3]}],scenes:[{nodes:[0]}],
 meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36}],
 bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'}]};
const json=JSON.stringify(doc),len=Math.ceil(json.length/4)*4;
const glb=new ArrayBuffer(len+64);
new Uint32Array(glb,0,5).set([0x46546c67,2,glb.byteLength,len,0x4e4f534a]);
new Uint8Array(glb,20,len).set(new TextEncoder().encode(json.padEnd(len)));
new Uint32Array(glb,len+20,2).set([36,0x004e4942]);
new Uint8Array(glb,len+28).set(new Uint8Array(bytes));
const mesh=parseGLTF(glb);
assert.deepEqual(mesh.v.slice(0,6),[1,2,3,0,0,1]);
doc.buffers[0].uri='a.bin';
assert.deepEqual(parseGLTF(new TextEncoder().encode(JSON.stringify(doc)).buffer,{'a.bin':bytes}),mesh);
const obj={id:1,type:'Group',name:'Root',rot:[0,90,0],size:[1,1,1],pos:[3,.5,2],parent:null,hidden:false,color:'#ffaa55',rough:.3,metal:.2,glow:0};
const scene={hideBall:true,assets:{mesh1:mesh},items:[obj,{...obj,id:2,parent:1,pos:[1,0,0],type:'Box'}]};
const data=JSON.parse(JSON.stringify({version:2,scene,settings}));
assert.deepEqual(readProject(room,data).scene,scene);
assert.deepEqual(point(visible(scene)[0].world,[0,0,0]),[3,.5,1]);
obj.parent=2;assert.throws(()=>validateScene(scene));obj.parent=null;
const rig=frames(room),cam=observer(room,settings,'World',{pitch:0,yaw:0,zoom:1},1.6);
const layers=raster({...settings,scene},rig,cam,true);
assert(layers[5].color.some(Boolean)&&layers.slice(0,5).some(t=>t.color.some(Boolean)));
const grid=readSetup(room,new URLSearchParams('pattern=3'));
assert.equal(grid.pattern,3);
let pixels;
const canvas={width:1000,height:400,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>pixels=image.data})};
const renderer=software(canvas,room,{surfaces:rig});
for(const s of rig.slice(0,4)){
 renderer.draw(grid,cam,s.panel,[{x:0,y:0,w:1000,h:400}]);
 for(const axis of [0,2]){
  const slope=s.right[axis];
  if(!slope)continue;
  for(let k=1;k<=10;k++){
    const u=(k-s.origin[axis])/slope/s.w;
    if(u<=0||u>=1)continue;
    const p=(150000+Math.floor(u*1000))*4;
    assert(pixels[p+(axis===0?2:0)]>200);
  }
 }
}
const notes=[];
doc.nodes[0].skin=0;doc.skins=[{}];doc.animations=[{}];doc.textures=[{}];
const parse=()=>parseGLTF(new TextEncoder().encode(JSON.stringify(doc)).buffer,{'a.bin':bytes},notes);
assert.deepEqual(parse(),mesh);assert.equal(notes.length,3);
doc.extensionsRequired=['KHR_draco_mesh_compression'];assert.throws(parse,/Draco/);
const marked=readSetup(room,new URLSearchParams('spot=1&pattern=3'));
const x=Math.floor(marked.x/room.extent[0]*1000),z=Math.floor(marked.z/room.extent[1]*400);
const offset=(z*1000+x)*4;
for(const spot of [1,0]){
 renderer.draw({...marked,spot},cam,4,[{x:0,y:0,w:1000,h:400}]);
 assert.equal(pixels.slice(offset,offset+3).join(',')==='222,255,56',!!spot);
}
console.log('Grid intersections, floor marker, GLB/glTF, hierarchy, scene files and mesh projection passed.');
