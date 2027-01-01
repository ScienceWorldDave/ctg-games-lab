// Native swatches sample the original artwork, clear of eyes and gills.
// On their own species they restore the original UVs, including the exact
// spot placement. On another animal they repeat the sampled material.
const surfaces=[
  {label:'Turtle',title:'Turtle scales',native:'turtle',rect:[1102,430,163,109],size:190},
  {label:'Shark',title:'Whale shark spots',native:'shark',rect:[1000,338,472,113],size:382},
  {label:'Manta',title:'Manta ray skin',native:'ray',rect:[336,401,266,174],size:298}
];
for(const [source,samples] of Object.entries({
  materials:[['Circuit',340],['Flannel',326],['Fur',382],['Tiger',426]],
  nature:[['Bark',420],['Melon',390,'Watermelon'],['Leaves',400],['Flowers',388]]
})){
  for(const [i,[label,size,title=label]] of samples.entries()){
    surfaces.push({label,title,source,rect:[i%2*512+4,Math.floor(i/2)*512+4,504,504],size});
  }
}
const sheets=new Map();
export function loadSheet(id){
  if(!sheets.has(id)){
    const image=new Image();
    const url=new URL('./'+id+'.webp',import.meta.url);
    url.search=new URL(import.meta.url).search;
    image.src=url;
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

// Join the opposite edges of a botanical sample along a low-contrast
// path. Leaves and flowers repeat without kaleidoscopic mirror pairs.
function naturalTile(sample){
  const n=sample.width,overlap=80,period=n-overlap;
  const ctx=sample.getContext('2d'),image=ctx.getImageData(0,0,n,n),p=image.data;
  const cost=new Float32Array(n*overlap);
  for(const across of [true,false]){
    const pos=(x,y)=>4*(across?x+y*n:y+x*n);
    for(let y=0;y<n;y++)for(let x=0;x<overlap;x++){
      const i=pos(x,y),j=pos(x+period,y),k=y*overlap+x;
      const diff=(p[i]-p[j])**2+(p[i+1]-p[j+1])**2+(p[i+2]-p[j+2])**2;
      const prev=k-overlap;
      cost[k]=diff+(y?Math.min(cost[prev],x?cost[prev-1]:Infinity,x<overlap-1?cost[prev+1]:Infinity):0);
    }
    let edge=0;
    for(let y=n-1;y>=0;y--){
      const row=y*overlap;
      const lo=y===n-1?0:Math.max(0,edge-1),hi=y===n-1?overlap-1:Math.min(overlap-1,edge+1);
      for(let x=lo;x<=hi;x++)if(cost[row+x]<cost[row+edge])edge=x;
      for(let x=0;x<edge;x++){
        const i=pos(x,y),j=pos(x+period,y);
        for(let c=0;c<3;c++)p[i+c]=p[j+c];
      }
    }
  }
  const tile=canvas(period,period);
  tile.getContext('2d').putImageData(image,0,0);
  return tile;
}

// The repeat is anchored to the animal so separate strokes and fills line up.
let cached;
export function texturePixels(material,{width,height,id}){
  if(!material||material.native===id)return null;
  if(cached?.material===material&&cached.id===id)return cached.pixels;
  const {sample,size,source}=material;
  const w=Math.round(size*(id==='ray'?1.24:1)),h=Math.round(w*sample.height/sample.width);
  const natural=source==='nature';
  const strip=natural?canvas(w,h):canvas(2*w,2*h),tile=strip.getContext('2d');
  tile.imageSmoothingQuality='high';
  if(natural)tile.drawImage(material.repeat??=naturalTile(sample),0,0,w,h);
  else for(const signX of [1,-1])for(const signY of [1,-1]){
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
