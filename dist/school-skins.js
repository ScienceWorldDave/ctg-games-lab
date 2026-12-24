import {W,H,bytes,slots} from './school-design.js';
const handles=new WeakMap();
export function prepareSkin(gl,job){
  const renderer=handles.get(gl);
  if(!renderer)throw Error('Pelagia renderer not ready');
  return renderer.load(job);
}
export function skinLibrary(gl){
  const target=gl.TEXTURE_2D_ARRAY,unit=5,texture=gl.createTexture();
  const shapes=new Float32Array(slots*3).fill(1),fins=shapes.slice();
  const pending=new Map(),loaded=new Map(),retry=new Map();
  function bind(){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,texture);}
  bind();
  gl.texStorage3D(target,11,gl.RGBA8,W,H,slots);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  async function load({slot,id}){
    if(loaded.get(slot)===id)return;
    if(pending.get(slot)?.id===id)return pending.get(slot).work;
    const work=(async()=>{
      const result=await fetch('./schools/'+id,{cache:'no-store',signal:AbortSignal.timeout(7000)});
      if(!result.ok)throw Error('No school paint');
      const data=new Uint8Array(await result.arrayBuffer());
      if(data.length!==bytes||gl.isContextLost())throw Error('Invalid paint or context lost');
      if(pending.get(slot)?.id!==id)return;
      bind();
      gl.texSubImage3D(target,0,0,0,slot-1,W,H,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
      gl.generateMipmap(target);gl.activeTexture(gl.TEXTURE0);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Could not stage school texture');
      loaded.set(slot,id);
    })();
    pending.set(slot,{id,work});
    try{await work;}finally{if(pending.get(slot)?.id===id)pending.delete(slot);}
  }
  const api={load,update(groups){
    for(const g of groups||[]){
      if(!g.slot)continue;
      const i=(g.slot-1)*3,s=g.style;
      shapes.set([s.width,s.height,s.length],i);fins.set([s.tail,s.fins,s.eye],i);
      if(loaded.get(g.slot)!==g.id&&!pending.has(g.slot)&&!(retry.get(g.slot)>performance.now()))
        load(g).catch(()=>retry.set(g.slot,performance.now()+2500));
    }
  },uniforms(u){
    if(u.schoolShape)gl.uniform3fv(u.schoolShape,shapes);
    if(u.schoolFins)gl.uniform3fv(u.schoolFins,fins);
    if(u.schoolPaint){bind();gl.activeTexture(gl.TEXTURE0);gl.uniform1i(u.schoolPaint,unit);}
  }};
  handles.set(gl,api);return api;
}
