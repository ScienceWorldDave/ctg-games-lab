import {raster} from './raster.js';
// Reduced-detail CPU reference for browsers without WebGL 2. Intersect the
// viewing ray with the physical screens first, then trace from the shared eye.
import {frames,sphere,eyeOf,diff,dot} from './spatial.js';
const colors=[[86,189,255],[230,138,242],[255,161,69],[110,255,214],[217,255,107]];
const line=(x,w)=>Math.abs(x-Math.round(x))<w;
const channel=x=>Math.round(255*Math.sqrt(Math.min(1,Math.max(0,(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14)))));
const pack=(r,g,b)=>0xff000000|(b<<16)|(g<<8)|r;
export function software(canvas,room,layout){
  const ctx=canvas.getContext('2d'),surfaces=frames(room);
  const panels=layout.surfaces.map(v=>surfaces[v.panel]);
  const edges=room.floor.map(([x,z],i)=>{
    const [a,b]=room.floor[(i+1)%4];return [z-b,a-x,x*b-z*a];
  });
  function onFloor(x,z){
    for(let i=0;i<4;i++){const p=edges[i];if(x*p[0]+z*p[1]+p[2]<0)return false;}
    return true;
  }
  let passes=0;
  function draw(state,camera,mode,rects){
    const image=ctx.createImageData(canvas.width,canvas.height),data=new Uint32Array(image.data.buffer);
    const [cx,cy,cz]=state.scene?.hideBall?[500,500,500]:sphere(room,state),e=eyeOf(state),r=state.radius;
    const az=state.light*Math.PI/180,lx=.8*Math.sin(az),lz=.8*Math.cos(az);
    const ev=2**state.ev,base=state.seam===3?-1.95:-.015;
    const layers=raster(state,surfaces,camera,mode==='World');
    function shade(o,x,y,z,layer,U,V){
      let depth=Infinity,color;
      if(layer){
        const i=Math.min(layer.w-1,Math.max(0,Math.floor(U*layer.w)))+layer.w*Math.min(layer.h-1,Math.max(0,Math.floor(V*layer.h)));
        const m=layer.vp;
        if(layer.depth[i]){depth=Math.hypot(x,y,z)/(layer.depth[i]*(m[3]*x+m[7]*y+m[11]*z));color=layer.color[i];}
      }
      const k=1/Math.sqrt(x*x+y*y+z*z);x*=k;y*=k;z*=k;
      const a=o[0]-cx,b=o[1]-cy,c=o[2]-cz;
      const h=a*x+b*y+c*z,disc=h*h-a*a-b*b-c*c+r*r;
      const t=disc>0?-h-Math.sqrt(disc):-1;
      const tf=y<0?(base-o[1])/y:1e4;
      const ox=o[0]-5,oz=o[2]-4,proj=ox*x+oz*z,D=x*x+z*z;
      const tw=(-proj+Math.sqrt(Math.max(0,proj*proj+D*(256-ox*ox-oz*oz))))/D;
      if(depth<Math.min(tf,tw,t>0?t:Infinity))return color;
      let R,G,B;
      if(t>0&&t<tf&&t<tw){
        const nx=(a+t*x)/r,ny=(b+t*y)/r,nz=(c+t*z)/r;
        const white=(Math.floor(10*Math.atan2(nz,nx)/Math.PI)+Math.floor(10*Math.asin(ny)/Math.PI))&1;
        const gold=Math.abs(ny)<.027,m=state.metal,rough=state.roughness;
        const nl=nx*lx+ny*.6+nz*lz,nv=Math.max(0,-nx*x-ny*y-nz*z);
        const key=Math.max(0,nl)*(1-.67*m),fill=Math.max(0,-.7*nx+.23*ny-.65*nz);
        const spec=Math.pow(Math.max(0,2*nl*nv+x*lx+y*.6+z*lz),2+4/(rough*rough))*(.5+m*2);
        const rim=(1-nv)**3,rx=x+2*nx*nv,rz=z+2*nz*nv;
        const strip=(.08+.45*m)*Math.pow(Math.abs(Math.sin(Math.atan2(rz,rx)*6)),95-90*rough)*(1-rough);
        R=(gold?1:white?.88:.012)*(.14+1.5*key+.15*fill)+spec+rim*.06+strip*.36;
        G=(gold?.29:white?.89:.038)*(.17+1.35*key+.54*fill)+spec+rim*.29+strip*.66;
        B=(gold?.026:white?.82:.065)*(.2+1.13*key+.91*fill)+spec+rim*.49+strip*.78;
      }else if(tf<tw){
        const u=ox+tf*x,v=oz+tf*z,ring=Math.sqrt(u*u+v*v);
        const d=(u+5-cx+lx*(cy-base)*.78)**2+(v+4-cz+lz*(cy-base)*.78)**2;
        const g=(.065+.08*Math.exp(-.12*ring)+(line(u,.009)||line(v,.009)?.08:line(4*u,.016)||line(4*v,.016)?.022:0))*(1-.8*Math.exp(-d/(r*r)));
        const stripe=Math.abs(ring-3.15)<.022?.47:0;
        R=g*.5+stripe;G=g+stripe*.48;B=g*1.35+stripe*.16;
      }else{
        const angle=Math.atan2(ox+tw*x,oz+tw*z)*24/Math.PI,j=Math.floor(angle),u=angle-j;
        const vel=o[1]+tw*y-base,top=4.2+1.2*Math.cos(j*2.36)+.8*Math.sin(j*.81);
        const pillar=u<.84&&vel<top;
        const l=pillar?.05+.036*Math.cos(u*5)+.027*Math.sin(j)+.08*Math.exp(-u*8)+.13*Math.exp(-vel*.48)+(line(vel*.5,.006)?.08:0):.026+.44*Math.exp(-Math.max(0,vel-2)*.27);
        const glint=pillar?((j%4+4)%4===1?1.9*Math.exp(-Math.abs(u-.17)*31):0)+.8*Math.exp(-Math.abs(vel-top+.15)*42):0;
        R=l*.46+glint;G=l+glint*.42;B=1.42*l+glint*.09;
      }
      return pack(channel(R*ev),channel(G*ev),channel(B*ev));
    }
    function surface(s,X,Y,Z){

      if(state.spot&&s.panel===4){
        const a=Math.abs(X-state.x),b=Math.abs(Z-state.z),r=Math.abs(Math.hypot(a,b)-.19);
        if(r<.035||(Math.min(a,b)<.028&&Math.max(a,b)<.28))
          return r<.014||(Math.min(a,b)<.009&&Math.max(a,b)<.265)?pack(222,255,56):pack(4,6,6);
      }
      if(state.pattern===3){
        const x=line(X,.016*Math.abs(s.right[0])),z=line(Z,.016*(s.panel===4?1:Math.abs(s.right[2])));
        if(s.panel!==4&&line(Y,.011))return pack(155,180,195);
        return x&&z?-1:x?pack(36,220,255):z?pack(255,169,53):pack(10,19,26);
      }
      const u=(X-s.origin[0])*s.right[0]+(Z-s.origin[2])*s.right[2],v=s.panel===4?s.h-Z:Y;
      if(!state.pattern)return shade(e,X-e[0],Y-e[1],Z-e[2],layers[s.panel],u/s.w,v/s.h);
      if(Math.abs(u/s.w-.5)<.002||Math.abs(v/s.h-.5)<.003||Math.min(u,v,s.w-u,s.h-v)<.028)return -1;
      const rgb=colors[s.panel],k=state.pattern===2?.57:line(u,.014)||line(s.panel===4?Z:v,.014)?.75:line(u*4,.03)||line((s.panel===4?Z:v)*4,.03)?.28:.11;
      return pack(rgb[0]*k,rgb[1]*k,rgb[2]*k);
    }
    const O=camera.eye,visible=surfaces.map(s=>({...s,d:dot(diff(O,s.origin),s.normal)})).filter(s=>s.d>0);
    function hit(x,y,z){
      let best=Infinity,panel,X,Y,Z;
      for(let i=0;i<visible.length;i++){
        const s=visible[i],n=s.normal;
        const t=-s.d/(x*n[0]+y*n[1]+z*n[2]);
        if(!(t>0&&t<best))continue;
        const px=O[0]+t*x,py=O[1]+t*y,pz=O[2]+t*z;
        const u=(px-s.origin[0])*s.right[0]+(pz-s.origin[2])*s.right[2];
        if(s.panel===4?!onFloor(px,pz):py<0||py>s.h||u<0||u>s.w)continue;
        X=px;Y=py;Z=pz;panel=s;best=t;
      }
      return panel?surface(panel,X,Y,Z):0;
    }
    for(let i=0;i<rects.length;i++){
      const rect=rects[i],flat=i?panels[i-1]:typeof mode==='number'?panels[mode]:null;
      const s=flat||camera;
      for(let j=0;j<rect.h;j++){
        const v=(1-(j+.5)/rect.h)*s.h;
        let X=s.origin[0]+v*s.up[0],Y=s.origin[1]+v*s.up[1],Z=s.origin[2]+v*s.up[2];
        let p=(rect.y+j)*canvas.width+rect.x;
        for(let k=0;k<rect.w;k++){
          const u=(k+.5)*s.w/rect.w,x=X+u*s.right[0],z=Z+u*s.right[2];
          data[p++]=flat?(s.panel===4&&!onFloor(x,z)?0:surface(s,x,Y,z)):
            mode==='World'?shade(O,x-O[0],Y-O[1],z-O[2],layers[5],u/s.w,v/s.h):hit(x-O[0],Y-O[1],z-O[2]);
        }
      }
    }
    ctx.putImageData(image,0,0);passes++;
  }
  return {draw,engine:'CPU preview',scale:null,get passes(){return passes;}};
}
