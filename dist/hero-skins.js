import {charts,paintBytes} from './hero-design.js';

// Pixels never enter the projection snapshots. A hosted preview can only
// access the in-memory designs received from a same-origin kiosk tab.
const contexts=new WeakMap(),preview=new Map();
export const previewPaint=id=>preview.get(id);
export function cachePreview(id,pixels){
  preview.set(id,pixels);
  while(preview.size>6)preview.delete(preview.keys().next().value);
}
export async function prepareHero(gl,job){
  const api=contexts.get(gl);
  if(!api)throw Error('Pelagia is not ready');
  await api.load(job);
}
export function heroSkins(gl){
  const loaded=new Map(),pending=new Map(),retry=new Map(),T=gl.TEXTURE_2D;
  async function upload({id,style}){
    const {species}=style,{width,height}=charts[species];
    let pixels=preview.get(id);
    if(!pixels){
      if(location.hostname!=='127.0.0.1'||!(/gallery\.html$/.test(location.pathname)||document.querySelector('meta[name="ctg-live"]')))
        throw Error('No preview paint');
      const response=await fetch('./heroes/'+id,{cache:'no-store',signal:AbortSignal.timeout(7000)});
      if(!response.ok)throw Error('No hero paint');
      pixels=new Uint8Array(await response.arrayBuffer());
    }
    if(pixels.byteLength!==paintBytes(species)||gl.isContextLost())throw Error('Invalid hero paint');
    const handle=gl.createTexture();
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(T,handle);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(T,axis,gl.CLAMP_TO_EDGE);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(T,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.generateMipmap(T);gl.activeTexture(gl.TEXTURE0);
    if(gl.getError()!==gl.NO_ERROR){gl.deleteTexture(handle);throw Error('Hero texture rejected');}
    loaded.set(id,handle);retry.delete(id);
    while(loaded.size>5){
      const first=loaded.keys().next().value;
      gl.deleteTexture(loaded.get(first));loaded.delete(first);
    }
  }
  function load(job){
    if(loaded.has(job.id))return;
    if(!pending.has(job.id))pending.set(job.id,upload(job).finally(()=>pending.delete(job.id)));
    return pending.get(job.id);
  }
  const api={load,get(job){
    if(!job?.id)return;
    const handle=loaded.get(job.id);
    if(handle){loaded.delete(job.id);loaded.set(job.id,handle);return handle;}
    if(!pending.has(job.id)&&!(retry.get(job.id)>performance.now()))
      load(job).catch(()=>{retry.set(job.id,performance.now()+2500);if(retry.size>8)retry.delete(retry.keys().next().value);});
  }};
  contexts.set(gl,api);
  return api;
}
