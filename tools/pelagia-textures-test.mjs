// Exercise the real game switch, asynchronous image callbacks and avatar
// draw calls. WebGL records state and submissions without rasterization.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,createGame,createPlayer} from '../dist/game.js';
import {pelagia} from '../dist/pelagia.js';
import {createOrbit} from '../dist/render.js';
import {referenceLayout} from '../dist/spatial.js';

const images=new Map(),bound=[],noop=()=>{};
globalThis.Image=class {
  set src(url){images.set(new URL(url).pathname.split('/').pop(),this);}
};
globalThis.document={createElement:()=>({getContext:()=>({scale:noop})})};
const canvas={...referenceLayout,dataset:{},addEventListener:noop,getContext:()=>gl};
let unit=0,mask,dataTarget;
const gl=new Proxy({
  canvas,TEXTURE0:0,TEXTURE5:5,
  createTexture:()=>({}),
  getExtension:()=>null,getInternalformatParameter:()=>[],
  getShaderParameter:()=>true,getProgramParameter:(_,k)=>k===gl.LINK_STATUS,
  checkFramebufferStatus:()=>gl.FRAMEBUFFER_COMPLETE,
  getParameter:k=>k===gl.TEXTURE_BINDING_2D?bound[unit]:k===gl.ACTIVE_TEXTURE?unit:8192,
  activeTexture:k=>{unit=k;},
  bindTexture(target,texture){if(target===gl.TEXTURE_2D)bound[unit]=texture;},
  texImage2D(target,level,format,...args){
    if(format===gl.R8)mask=bound[unit];
    bound[unit].source=args.at(-1);
  },
  texSubImage2D(target,level,x,y,w,h,format,type){
    if(type===gl.FLOAT)dataTarget=bound[unit];
  }
},{get:(o,k)=>o[k]??(/^[A-Z]/.test(k)?k:noop)});

const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const orbit=createOrbit(canvas,room,'',referenceLayout);
const maps=bound.slice(),moths=createGame(room,{},'bugs'),sea=pelagia(room);
const draw=game=>orbit.draw(game,[],{});
draw(moths);
draw(sea);
assert(mask?.source instanceof Uint8Array);
const paint=mask.source;
// Reuse the units before the pending maps finish, including the shark's
// unit 6. The callback must bind its own destination before uploading.
for(const [slot,file] of [[6,'bays.webp'],[1,'era0.webp'],[2,'bugs.webp']]){
  gl.activeTexture(gl.TEXTURE0+slot);
  gl.bindTexture(gl.TEXTURE_2D,mask);
  const image=images.get(file);
  image.onload();
  assert(mask.source===paint,file+' replaced the whale shark markings');
  assert(maps[slot].source===image,file+' missed its texture');
}
draw(sea);
// An ocean map finishing on the return to Moth Debugger must not redirect
// the floating-point player and target data into a reef texture.
images.get('reefrock.webp').onload();
dataTarget=null;
draw(moths);
assert(dataTarget===maps[0],'late reef map redirected the player data upload');
for(const slot of [1,2,3,4,5,6])assert(bound[slot]===maps[slot],'wrong map on '+slot);
assert.equal(unit,0);
console.log('Pelagia late texture uploads and Moth Debugger game switching passed');

// In Pelagia the animal meshes are indexed, the full-screen passes each
// submit a single triangle, and the avatars form one non-indexed batch.
globalThis.window={devicePixelRatio:1};
const guests=[createPlayer(room.center,0),createPlayer([3,3],1)];
let vertices,vp;
gl.uniformMatrix4fv=(_location,_transpose,matrix)=>{vp=matrix;};
gl.drawArrays=(mode,_first,count)=>{
  if(mode===gl.TRIANGLES&&count>3)vertices+=count;
};
function figures(view,hidden=false){
  vertices=0;vp=null;
  sea.tide.hidePeople=hidden;
  view.draw(sea,guests,{});
  return vertices;
}
assert.equal(figures(orbit),0,'Keep visitor overlays off the physical projection');
const preview=createOrbit({...canvas,clientWidth:960,clientHeight:540},room,'');
const gallery=figures(preview);
assert(gallery>0,'Gallery should show visitors');
assert.equal(figures(preview,true),0);
preview.toggle();
assert.equal(figures(preview)*2,gallery,'Inside room excludes the avatar at the eye');
preview.world.set(true);
assert.equal(figures(preview),gallery,'World should restore both visitors, including the centre');
assert.deepEqual(vp,preview.world.view.vp,'Draw avatars with the World camera');
assert.equal(figures(preview,true),0);
assert.equal(figures(preview),gallery);
console.log('Gallery and World avatars, Inside room exclusion, Hide people and projection passed');
