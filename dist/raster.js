// Software fallback. Rasterize each indexed mesh into the same off-axis
// cameras used by WebGL. Store inverse depth for per-pixel occlusion.
import {visible,point,normal,rgb} from './models.js';
import {offAxis,project,diff,dot,unit,eyeOf} from './spatial.js';
export function raster(state,surfaces,camera,world){
  const objects=state.scene?visible(state.scene):[];
  if(!objects.length)return [];
  const eye=eyeOf(state),a=state.light*Math.PI/180,L=[Math.sin(a)*.8,.6,Math.cos(a)*.8];
  const targets=surfaces.map(s=>({vp:offAxis(s,eye),w:Math.ceil(s.w*95),h:Math.ceil(s.h*95),eye}));
  if(world)targets.push({vp:camera.vp,eye:camera.eye,w:1024,h:Math.round(1024*camera.h/camera.w)});
  for(const t of targets){
    const {w,h}=t;
    t.depth=new Float32Array(w*h);t.color=new Uint32Array(w*h);
  }
  for(const {mesh,o,world:m,n} of objects){
    const {v,idx}=mesh,tint=rgb(o.color),pts=[],ns=[];
    for(let i=0;i<v.length;i+=9){
      pts.push(point(m,v.slice(i,i+3)));ns.push(normal(n,v.slice(i+3,i+6)));
    }
    for(const {vp,w,h,depth,color,eye:from} of targets){
      const q=pts.map(p=>{const [x,y,z]=project(vp,p);return [(x+1)*w/2,(y+1)*h/2,1/z];});
      for(let i=0;i<idx.length;i+=3){
        const A=idx[i],B=idx[i+1],C=idx[i+2];
        const [x,y,z]=q[A],[u,vv,r]=q[B],[s,t,l]=q[C];
        if(Math.min(z,r,l)<=0)continue;
        const x0=Math.max(0,Math.floor(Math.min(x,u,s))),x1=Math.min(w-1,Math.ceil(Math.max(x,u,s)));
        const y0=Math.max(0,Math.floor(Math.min(y,vv,t))),y1=Math.min(h-1,Math.ceil(Math.max(y,vv,t)));
        const det=(u-x)*(t-y)-(s-x)*(vv-y);
        if(x1<x0||y1<y0||!det)continue;
        const view=unit(diff(from,pts[A]));
        let N=unit(ns[A].map((k,j)=>k+ns[B][j]+ns[C][j]));
        if(dot(N,view)<0)N=N.map(k=>-k);
        const light=.22+o.glow+Math.max(0,dot(N,L))*1.42*(1-o.metal*.67);
        const spec=Math.max(0,dot(N,unit(L.map((k,j)=>k+view[j]))))**(2+3/o.rough**2)*(.28+o.metal);
        let c=0xff000000;
        for(let k=0;k<3;k++){
          const f=(light*tint[k]*v[A*9+6+k]+spec)*2**state.ev;
          c|=Math.round(255*Math.sqrt(f/(1+f)))<<(8*k);
        }
        for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
          const dx=k+.5-x,dy=j+.5-y;
          const b=(dx*(t-y)-dy*(s-x))/det,d=((u-x)*dy-(vv-y)*dx)/det;
          if(b<0||d<0||b+d>1)continue;
          const value=z+(r-z)*b+(l-z)*d,p=j*w+k;
          if(value>depth[p]){depth[p]=value;color[p]=c;}
        }
      }
    }
  }
  return targets;
}
