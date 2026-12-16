import {orbitCamera} from './render.js';
import {frames,dot,diff,project} from './spatial.js';
import {inside,clamp} from './game.js';
import {trigger,hold,rootPaths} from './heartwood-room.js';

// The fallback samples the five fixed-eye renders on the actual room planes.
// Cache the inverse projection while the operator drags people.
function pixelMap(view,screen,room){
  const {vp,w,h}=view;
  const {origin,right,up,panel}=screen;
  const pixel=[],sample=[];
  const component=(v,row)=>vp[row]*v[0]+vp[row+4]*v[1]+vp[row+8]*v[2];
  const basis=row=>[component(right,row)*screen.w,component(up,row)*screen.h,component(origin,row)+vp[row+12]];
  const X=basis(0),Y=basis(1),W=basis(3);
  const coord=(axis,x)=>axis.map((v,i)=>v-x*W[i]);
  const cols=Array.from({length:w},(_,x)=>coord(X,2*(x+.5)/w-1));
  for(let y=0;y<h;y++){
    const [d,e,f]=coord(Y,1-2*(y+.5)/h);
    for(let x=0;x<w;x++){
      const [a,b,c]=cols[x];
      const det=a*e-b*d;
      if(!det)continue;
      const u=(b*f-c*e)/det,v=(c*d-a*f)/det;
      if(u<0||v<0||u>=1||v>=1||u*W[0]+v*W[1]+W[2]<.03)continue;
      if(panel===4&&!inside([u*screen.w,(1-v)*screen.h],room,0))continue;
      pixel.push(y*w+x);
      sample.push(Math.floor(u*896)+896*Math.min(399,Math.floor((1-v)*400)));
    }
  }
  return {pixel:new Uint32Array(pixel),sample:new Uint32Array(sample),panel,
    near:dot(screen.normal,diff(view.eye,origin))<0};
}

function sampleIndex(panel,tree){
  if(panel===4){
    const n=Math.round(tree.charge*7);
    return n?26+n:4;
  }
  if(panel!==0)return panel;
  if(tree.wave>=0)return 12+Math.min(14,Math.round(tree.age*2));
  if(tree.seed>.86&&Math.abs(tree.angle)>.17)return 34+clamp(Math.round(3.5+tree.angle/.32),0,7);
  const n=Math.round(8*(tree.charge<.99?tree.charge/1.6:(tree.seed+.6)/1.6));
  return n?4+n:0;
}

// Refract the sampled lake in its own coordinates so a wake stays attached
// to the floor when the operator changes the viewing angle.
function wakeMap(room){
  const sx=896/room.extent[0],sz=400/room.extent[1];
  const offsets=new Int16Array(896*400);
  return (tree,time)=>{
    offsets.fill(0);
    for(const [x,z,born,power] of tree.ripples){
      const t=time-born,r=.12+t*(.73+.36*power),amp=power*(1-t/1.65)**1.4;
      const reach=r+.17;
      const lo=Math.max(0,Math.floor((x-reach)*sx)),hi=Math.min(896,Math.ceil((x+reach)*sx));
      const top=Math.max(0,Math.floor((z-reach)*sz)),end=Math.min(400,Math.ceil((z+reach)*sz));
      for(let v=top;v<end;v++){
        const dy=v/sz-z;
        for(let u=lo;u<hi;u++){
          const dx=u/sx-x,d2=dx*dx+dy*dy;
          if(Math.abs(d2-r*r)>.17*(2*r+.17))continue;
          const d=Math.sqrt(d2),s=d-r;
          if(Math.abs(s)>.17)continue;
          const slope=amp*Math.sin(s*35+.84)*(1-Math.abs(s)/.17)/Math.max(d,.05);
          offsets[896*v+u]+=Math.round(dx*slope*6)+896*Math.round(dy*slope*3);
        }
      }
    }
    return offsets;
  };
}

export function previewRoom(canvas,room){
  const controls=orbitCamera(canvas,room,1);
  const ctx=canvas.getContext('2d');
  const panels=frames(room),distort=wakeMap(room);
  const roots=rootPaths(room).map(path=>path.map(([x,z],i)=>{
    // Project the raised wood onto its screen from the gallery eye.
    const height=i===0 ? .41 : i===1 ? .31 : i===2 ? .25 : .045+.113*(1-i/96)**2;
    const k=height/(1.54-height);
    const u=x+(x-room.center[0])*k,v=z+(z-room.center[1])*k;
    if(v>=0)return [u,v,0];
    const f=-v/(room.center[1]-v);
    return [u+(room.center[0]-u)*f,0,1.54*f];
  }));
  const cache=new Map();
  const temp=document.createElement('canvas');
  temp.width=896;temp.height=400;
  const buffer=temp.getContext('2d',{willReadFrequently:true});
  function load(i){
    if(cache.has(i))return cache.get(i);
    cache.set(i,null);
    const img=new Image();
    img.onload=()=>{
      buffer.drawImage(img,0,0);
      cache.set(i,new Uint32Array(buffer.getImageData(0,0,896,400).data.buffer));
    };
    img.src='./maps/hall'+i+'.webp';
  }
  let lastCamera,maps,layer,out,loaded=false;
  function draw(game,players,settings){
    if(!game.tree)return;
    if(!loaded){
      loaded=true;
      for(let i=0;i<42;i++)load(i);
    }
    const view=controls.camera(true);
    const {w,h,vp}=view;
    if(!lastCamera||lastCamera.w!==w||lastCamera.h!==h||vp.some((x,i)=>x!==lastCamera.vp[i])){
      maps=panels.map(s=>pixelMap(view,s,room));
      lastCamera=view;
      layer=ctx.createImageData(w,h);
      out=new Uint32Array(layer.data.buffer);
    }
    out.fill(0xff17110d);
    for(const {panel,sample,pixel,near} of maps){
      if(near)continue;
      const source=load(sampleIndex(panel,game.tree))||load(panel);
      if(source&&panel===4){
        const shifts=distort(game.tree,game.time);
        for(let j=0;j<pixel.length;j++){
          const k=sample[j];
          out[pixel[j]]=source[k+shifts[k]]??source[k];
        }
      }else if(source)for(let j=0;j<pixel.length;j++)out[pixel[j]]=source[sample[j]];
    }
    ctx.putImageData(layer,0,0);
    const screen=([x,z],y)=>{
      const [u,v,d]=project(vp,[x,y,z]);
      return [(1+u)*w/2,(1-v)*h/2,d];
    };
    function ring([x,z],r,color,petal=0){
      ctx.beginPath();
      let connected=false;
      const steps=petal?90:36;
      for(let i=0;i<=steps;i++){
        const a=i*Math.PI*2/steps;
        const radius=r+petal*Math.cos(a*9+Math.sin(a*3+game.time*.83)*.52);
        const p=[x+radius*Math.sin(a),z+radius*Math.cos(a)];
        const [u,v,d]=screen(p,0);
        if(d>.15&&inside(p,room,0)){
          if(connected)ctx.lineTo(u,v);
          else ctx.moveTo(u,v);
          connected=true;
        }else connected=false;
      }
      ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.stroke();
    }
    const visitors=players.map((p,i)=>({p,i,depth:screen(p.point,1)[2]})).sort((a,b)=>b.depth-a.depth);
    const stroke=(path,color,width)=>{
      ctx.beginPath();
      let down=false;
      for(const p of path){
        const [u,v,d]=screen(p,p[2]||0);
        if(d<.15){down=false;continue;}
        if(down)ctx.lineTo(u,v);else ctx.moveTo(u,v);
        down=true;
      }
      ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    };
    for(const [x,z,born,force] of game.tree.ripples){
      const age=game.time-born,alpha=force*(1-age/1.65),r=.12+age*(.73+.36*force);
      ring([x,z],r,'rgba(109,246,255,'+alpha+')');
      ring([x,z],r-.09,'rgba(159,246,232,'+alpha*.5+')');
    }
    ctx.save();
    const unit=Math.max(.5,Math.min(w,h)*.002);
    roots.forEach((path,i)=>{
      const pad=game.tree.pads[i];
      const front=(pad.elapsed-.15)/(hold-.15);
      if(pad.source){
        stroke([pad.source,pad.point],'#ffda76',unit*3);
        ring(pad.source,.09+.57*(pad.elapsed*1.65%1),'rgba(255,212,111,'+(1-pad.elapsed*1.65%1)+')');
        const first=Math.max(0,Math.round((1-front)*96));
        ctx.shadowColor='#ffa316';ctx.shadowBlur=unit*9;
        stroke(path.slice(first),'rgba(255,153,32,.65)',unit*7);
        stroke(path.slice(first),'#ffdf8a',unit*2);
        for(let j=0;j<3;j++){
          const f=front-j/3;
          if(f>=0){
            const k=Math.round((1-f%1)*96);
            stroke(path.slice(Math.max(0,k-3),k+2),'#fffed1',unit*5);
            for(let n=0;n<13;n++){
              const p=path[Math.min(96,k+n)];
              const [x,y,depth]=screen(p,p[2]);
              if(depth<.15)continue;
              const a=n*8.23+game.time*3;
              ctx.fillStyle='#ffe190';ctx.beginPath();
              ctx.arc(x+Math.sin(a)*unit*7,y+Math.cos(a)*unit*6,unit*(1.65-.08*n),0,2*Math.PI);
              ctx.fill();
            }
          }
        }
      }
      ctx.shadowColor='#ffbb44';ctx.shadowBlur=unit*6;
      ring(pad.point,trigger*.93,'#ffd17e',.04);
      ring(pad.point,.48+.025*Math.sin(game.time*3+i),'#ffbd66',.09);
      ring(pad.point,.12,'#ffea98');
      ctx.shadowBlur=0;
    });
    ctx.restore();
    for(const {p,i,depth} of visitors){
      if(depth<.45)continue;
      const color=i?'#8ddbe4':'#c4ef89';
      ring(p.point,.24+.023*Math.sin(game.time*3+p.id),'#6ce6e7');
      if(game.tree.hidePeople)continue;
      const size=Math.max(1,Math.hypot(...diff(screen([p.point[0]+.2,p.point[1]],1),screen(p.point,1)).slice(0,2),
        ...diff(screen([p.point[0],p.point[1]+.2],1),screen(p.point,1)).slice(0,2))*.72);
      ctx.save();
      ctx.lineCap='round';
      const limb=(a,b,from,to,width,fill)=>{
        ctx.beginPath();ctx.moveTo(a[0]+from*size,a[1]);ctx.lineTo(b[0]+to*size,b[1]);
        ctx.strokeStyle=fill;ctx.lineWidth=width*size;ctx.stroke();
      };
      const at=y=>screen(p.point,y);
      for(const side of [-1,1])limb(at(.87),at(.08),side*.38,side*.63,.73,'#648ca7');
      limb(at(.88),at(1.24),0,0,2,color);
      for(const side of [-1,1])limb(at(1.24),at(.78),side,side*1.3,.52,color);
      const [x,y]=at(1.51);
      ctx.beginPath();ctx.arc(x,y,size*.82,0,Math.PI*2);ctx.fillStyle='#f7e5d1';ctx.fill();
      ctx.restore();
    }
    if(controls.inside||settings.opacity===0)return;
    out.fill(0);
    for(const {panel,sample,pixel,near} of maps){
      if(!near)continue;
      const source=load(sampleIndex(panel,game.tree))||load(panel);
      if(source)for(let j=0;j<pixel.length;j++)out[pixel[j]]=source[sample[j]];
    }
    if(overlay.width!==w||overlay.height!==h){
      // Use a separate layer so decoding another pose cannot disturb the room.
      overlay.width=w;overlay.height=h;
    }
    overlay.getContext('2d').putImageData(layer,0,0);
    ctx.globalAlpha=settings.opacity/100;
    ctx.drawImage(overlay,0,0);
    ctx.globalAlpha=1;
  }
  const overlay=document.createElement('canvas');
  return {draw,reset:controls.reset,toggle:controls.toggle,get azimuth(){return controls.azimuth;},preview:true};
}
