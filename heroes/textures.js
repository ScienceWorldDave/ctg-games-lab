// Native swatches sample the original artwork, clear of eyes and gills.
// On their own species they restore the original UVs, including the exact
// spot placement. On another animal they repeat the sampled material.
const surfaces=[
  {label:'Turtle',title:'Turtle scales',native:'turtle',rect:[1102,430,163,109],size:190},
  {label:'Shell',title:'Turtle shell',source:'turtle',rect:[548,614,440,491],size:400},
  {label:'Shark',title:'Whale shark spots',native:'shark',rect:[1000,338,472,113],size:382},
  {label:'Manta',title:'Manta ray skin',native:'ray',rect:[336,401,266,174],size:298}
];
for(const [i,label] of ['Circuit','Flannel','Fur','Tiger','Bubbles','Stars'].entries()){
  const size=[340,326,382,426,390,408][i];
  surfaces.push({label,title:label,source:'materials',rect:[i%3*512+4,Math.floor(i/3)*512+4,504,504],size});
}
const sheets=new Map();
export function loadSheet(id){
  if(!sheets.has(id)){
    const image=new Image();
    image.src=new URL('./'+id+'.webp',import.meta.url);
    sheets.set(id,image.decode().then(()=>image).catch(error=>{sheets.delete(id);throw error;}));
  }
  return sheets.get(id);
}

function canvas(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c;
}
export async function loadTextures(){
  return Promise.all(surfaces.map(async spec=>{
    const source=await loadSheet(spec.native??spec.source);
    const [x,y,w,h]=spec.rect;
    const sample=canvas(w,h);
    sample.getContext('2d').drawImage(source,x,y,w,h,0,0,w,h);
    return {...spec,sample};
  }));
}

// Mirror the four edges of the sample. The repeat is anchored to the
// animal, so separate brush strokes and fills line up exactly.
let cached;
export function texturePixels(material,{width,height,id}){
  if(!material||material.native===id)return null;
  if(cached?.material===material&&cached.id===id)return cached.pixels;
  const {sample,size}=material;
  const w=Math.round(size*(id==='ray'?1.24:1)),h=Math.round(w*sample.height/sample.width);
  const strip=canvas(2*w,2*h),tile=strip.getContext('2d');
  tile.imageSmoothingQuality='high';
  for(const signX of [1,-1])for(const signY of [1,-1]){
    tile.setTransform(signX,0,0,signY,signX<0?2*w:0,signY<0?2*h:0);
    tile.drawImage(sample,0,0,w,h);
  }
  const ctx=canvas(width,height).getContext('2d');
  ctx.fillStyle=ctx.createPattern(strip,'repeat');
  ctx.translate(-Math.round(.31*w),-Math.round(.18*h));
  ctx.fillRect(0,0,width+w,height+h);
  const pixels=ctx.getImageData(0,0,width,height).data;
  cached={material,id,pixels};
  return pixels;
}

export function fillPaint(pixels,locked,rgb,pattern,restore){
  if(restore){pixels.fill(0);return;}
  if(pattern)pixels.set(pattern);
  for(let j=0;j<pixels.length;j+=4){
    if(locked?.[j/4]){pixels[j+3]=0;continue;}
    if(!pattern){
      pixels[j]=rgb[0];pixels[j+1]=rgb[1];pixels[j+2]=rgb[2];
    }
    pixels[j+3]=255;
  }
}
