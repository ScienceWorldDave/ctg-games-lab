// Bake moonlight, canopy occlusion and reflected light from the lantern caps
// once in world space. The projector and software preview share this lighting.
import {sat} from './forest-habitat.js';
const {sin,cos,abs,sqrt,max,min,floor,exp}=Math;
export function moonlight(scene){
  const pools=new Map();
  for(const [a,b,c,size,hue] of scene.lamps){
    for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
      const key=(floor(a)+j)*1024+floor(c)+k;
      if(!pools.has(key))pools.set(key,[]);
      const col=hue===1?[.55,.22,1]:hue===2?[1,.43,.09]:[.035,.78,.92];
      pools.get(key).push([a,b,c,.24*size*size,...col]);
    }
  }
  for(const chunk of scene.chunks){
    const v=chunk.vertices;
    let x0=1e3,x1=-1e3,y0=1e3,y1=-1e3,z0=1e3,z1=-1e3;
    for(let i=0;i<v.length;i+=10){
      const x=v[i],y=v[i+1],z=v[i+2],m=v[i+9];
      x0=min(x,x0);x1=max(x,x1);y0=min(y,y0);y1=max(y,y1);z0=min(z,z0);z1=max(z,z1);
      let nx=v[i+3],ny=v[i+4],nz=v[i+5];
      if(nx*(5-x)+ny*(1.54-y)+nz*(3.55-z)<0){nx=-nx;ny=-ny;nz=-nz;}
      const a=x-y*.52,b=z+y*.71;
      const moon=sat(.53*nx+.68*ny-.48*nz);
      const pattern=.52+.27*sin(a*2.86+sin(b*4.7))+.19*sin(a*7.39+cos(b*3.82))+.11*cos(b*15.6+a*11);
      const gap=exp(-.108*(a-4.6)**2-.027*(b+2)**2);
      const scattered=.16+.68*pattern+.61*gap;
      const side=.5+.5*cos(.75*x+z*.43);
      const occlusion=1-.46*sat((.21-y)*3.4);
      const light=(.19+.89*moon*scattered)*occlusion;
      let r=v[i+6]*light*.61,g=v[i+7]*light*1.08,bv=v[i+8]*light*1.51;
      if(m===1||m===8||m===9){
        const edge=(1-sat((nx*(5-x)+nz*(3.55-z))/sqrt((5-x)**2+(3.55-z)**2+.1)))**3;
        const night=(.4+.6*pattern)*edge;
        r+=night*.09;g+=night*.21;bv+=night*.23;
      }
      if(m===2||m===3||m===6||m===10||m===11||m===12){
        const edge=abs(ny*.63+nz*.54+nx*.49)*scattered;
        r+=edge*.042*side;g+=edge*.109;bv+=edge*.083;
      }
      if(m===11||m===12){
        const dew=pow4(sat(v[i+7]*1.27))*(.75+.48*pattern);
        r+=dew*.117;g+=dew*.21;bv+=dew*.157;
      }
      if(m===7||m>=13&&m<=19){
        const scale=m===7?.56:m===13?.84:m===14?1.17:m===15?1.56:m===18?.85:m===19?1.46:1.06;
        r=v[i+6]*scale;g=v[i+7]*scale;bv=v[i+8]*scale;
      }else if(y<1.62){
        const lamps=pools.get(floor(x)*1024+floor(z));
        if(lamps)for(const L of lamps){
          const dx=L[0]-x,dy=L[1]-y,dz=L[2]-z,distSq=dx*dx+dy*dy+dz*dz;
          const f=L[3]/(L[3]+7*distSq);
          const lum=f*(.096+.51*max(0,(dx*nx+dy*ny+dz*nz)/sqrt(.001+distSq)));
          r+=lum*L[4];g+=lum*L[5];bv+=lum*L[6];
        }
      }
      v[i+6]=r;v[i+7]=g;v[i+8]=bv;
    }
    chunk.bounds=[(x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5,.5*Math.hypot(x1-x0,y1-y0,z1-z0)+.18];
  }
  return scene;
}
const pow4=t=>t*t*t*t;

// A small, wrapped, multi-octave grain field. Channels are filtered at
// different frequencies for ridged bark, soft moss and disturbed water.
export function grain(){
  let seed=12173;
  const tex=new Uint8Array(512*512*4),noise=Float32Array.from({length:512*512},()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296));
  const at=(x,y)=>noise[(x&511)+((y&511)<<9)];
  function octave(a,b,n){
    const x=a>>n,y=b>>n,u=a/(1<<n)-x,v=b/(1<<n)-y;
    const mask=(512>>n)-1,i=(x+1)&mask,j=(y+1)&mask;
    return (at(x,y)*(1-u)+at(i,y)*u)*(1-v)+(at(x,j)*(1-u)+at(i,j)*u)*v;
  }
  for(let j=0;j<512;j++)for(let i=0;i<512;i++){
    const k=(i+(j<<9))*4,n=at(i,j),a=octave(i,j,1),b=octave(i,j,2),c=octave(i,j,3),d=octave(i,j,4),e=octave(i,j,5);
    tex[k]=255*(.21*n+.19*a+.18*b+.17*c+.14*d+.11*e);
    tex[k+1]=255*(.43*e+.3*d+.18*c+.09*b);
    tex[k+2]=255*n;tex[k+3]=255;
  }
  return tex;
}
