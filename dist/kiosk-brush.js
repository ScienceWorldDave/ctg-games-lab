// Both touchscreens use the same tip. Specify its diameter relative
// to the animal so extra space around a long or narrow species has no effect.
export const defaultHardness=65;
// The preview embeds its setting. Installed launchers supply it on startup.
const preset=globalThis.document?.querySelector('meta[name="brush-size-percent"]');
const configured=Number(preset?.content??new URLSearchParams(globalThis.location?.search).get('brushSizePercent'));
export const brushSizePercent=configured>=1&&configured<=100?configured:15;
export const brushDiameter=longestSide=>longestSide*brushSizePercent/100;

// The outer radius stays fixed. At the soft end only the central 16% of
// that radius is solid, followed by a smooth transition to zero coverage.
export function coverage(distance,radius,hardness){
  if(distance>=radius)return 0;
  if(hardness>=100)return 1;
  const feather=radius*.84*(1-Math.max(0,hardness)*.01);
  const t=Math.min(1,(radius-distance)/feather);
  return t*t*(3-2*t);
}

export function brushPreview(colour,hardness){
  const stops=[];
  for(let i=0;i<=16;i++){
    const opacity=Math.round(110*coverage(i,16,hardness)).toString(16).padStart(2,'0');
    stops.push(colour+opacity+' '+(i*6.25)+'%');
  }
  return 'radial-gradient(circle closest-side,'+stops.join(',')+')';
}

// Blend against the image from pointer-down only once at each pixel, at
// the maximum coverage along the path. This makes a slow stroke and a
// fast stroke look alike, even when the finger pauses or retraces a line.
export function paintSegment(surface,stroke,pixels,a,b){
  const {activeTexels,visible,projX,projY,diameter}=surface;
  const {before,rgb,hardness,strength,erase}=stroke;
  const r=diameter*.5,loX=Math.min(a[0],b[0])-r,hiX=Math.max(a[0],b[0])+r;
  const loY=Math.min(a[1],b[1])-r,hiY=Math.max(a[1],b[1])+r;
  const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
  let changed=false;
  for(let n=0;n<activeTexels.length;n++){
    const i=activeTexels[n];
    if(visible&&!visible[i])continue;
    const x=projX[i],y=projY[i];
    if(x<loX||x>hiX||y<loY||y>hiY||strength[i]===255)continue;
    const t=len>0?Math.min(1,Math.max(0,((x-a[0])*dx+(y-a[1])*dy)/len)):0;
    const ex=x-a[0]-dx*t,ey=y-a[1]-dy*t;
    const amount=Math.round(255*coverage(Math.sqrt(ex*ex+ey*ey),r,hardness));
    if(amount<=strength[i])continue;
    strength[i]=amount;
    const j=i*4,alpha=amount/255,keep=before[j+3]/255*(1-alpha);
    if(erase){
      pixels[j+3]=keep*255;
    }else{
      const total=alpha+keep;
      for(let k=0;k<3;k++)pixels[j+k]=((stroke.texture?stroke.texture[j+k]:rgb[k])*alpha+before[j+k]*keep)/total;
      pixels[j+3]=total*255;
    }
    changed=true;
  }
  return changed;
}
