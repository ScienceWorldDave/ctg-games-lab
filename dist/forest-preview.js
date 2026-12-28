// Software 3D for browsers without WebGL 2. Cache a Z-buffered render of
// the habitat at the current viewpoint. Re-pose and rasterize both animals
// and the visitor light field into that same depth space every frame.
import {frames,offAxis,project,diff,dot} from './spatial.js';
import {habitat,sat,palette} from './forest-habitat.js';
import {moonlight,grain} from './forest-light.js';
import {animation} from './forest-motion.js';
import {stag,poseStagCPU} from './forest-stag.js';
import {moth,poseMothCPU} from './forest-moth.js';
import {owl,poseOwlCPU} from './forest-owl.js';
import * as flora from './forest-flora.js';
const {max,min,sqrt,abs,exp,sin,cos,floor,ceil}=Math;
const rgb=(r,g,b)=>0xff000000|(min(255,max(0,b))<<16)|(min(255,max(0,g))<<8)|min(255,max(0,r));
const add=(v,r,g,b)=>rgb((v&255)+r,((v>>>8)&255)+g,((v>>>16)&255)+b);
const sq=x=>x*x;
const glow=Float32Array.from({length:256},(_,j)=>.25*exp(-j*.023)+exp(-j*.293));
function planes(m){
  const clip=[];
  for(let i=0;i<3;i++)for(const s of [1,-1]){
    const a=m[3]+s*m[i],b=m[7]+s*m[i+4],c=m[11]+s*m[i+8];
    clip.push([a,b,c,m[15]+s*m[i+12],Math.hypot(a,b,c)]);
  }
  return ([x,y,z,r])=>clip.every(([a,b,c,d,e])=>a*x+b*y+c*z+d>=-r*e);
}
function rays(m){
  const n=[m[3],m[7],m[11]];
  function axis(i){
    const a=[m[i],m[i+4],m[i+8]],k=dot(a,n),v=a.map((x,j)=>x-k*n[j]),s=dot(v,v);
    return {d:v.map(x=>x/s),k};
  }
  const {d:dx,k:a}=axis(0),{d:dy,k:b}=axis(1);
  return {dx,dy,forward:n.map((x,j)=>x-a*dx[j]-b*dy[j])};
}
function animalVertices(model,actor,wonder){
  const {p,yaw,pitch,bank,size,motion}=actor;
  const {mesh,pose,out}=model;
  pose(mesh,motion,out);
  const a=cos(yaw),b=sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(bank),f=sin(bank);
  for(let j=0;j<out.length;j+=10){
    for(let i=j;i<j+6;i+=3){
      const u=out[i]*e-out[i+1]*f,v=out[i]*f+out[i+1]*e;
      const w=v*d+out[i+2]*c,x=u*a-w*b,y=v*c-out[i+2]*d,z=u*b+w*a;
      if(i===j){
        out[i]=p[0]+size*x;out[i+1]=p[1]+size*y;out[i+2]=p[2]+size*z;
      }else{
        const m=out[j+9],emissive=m>=36&&m<=39||m===44||m===47||m===48;
        const nl=max(0,x*.51+y*.78-z*.36);
        if(m===47||m===48||m===36||m===38||m===39){
          const bone=m===47||m===48,base=bone?.276:.33;
          const k=base*(.68+.39*nl)*(1-wonder);
          out[j+6]=out[j+6]*wonder+k;
          out[j+7]=out[j+7]*wonder+.77*k;
          out[j+8]=out[j+8]*wonder+.52*k;
        }
        const light=m===62?1.79:m===61?1.24:emissive?1.32:.61+.59*nl+.22*max(y,0);
        const rim=emissive?0:(1-abs(z))**4*.32;
        out[j+6]=out[j+6]*light+rim*.36;
        out[j+7]=out[j+7]*light*1.09+rim*.81;
        out[j+8]=out[j+8]*light+rim+.075;
      }
    }
  }
  return {vertices:out,indices:mesh.indices,id:-1};
}
function bloom(data,w,h){
  // Separable multi-scale diffusion evaluated once for each resting view.
  const W=ceil(w/4),H=ceil(h/4),a=new Float32Array(W*H*3),b=a.slice();
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const v=data[k],r=v&255,g=(v>>8)&255,bl=(v>>16)&255;
    const f=sat((max(r,g,bl)-142)/110);
    if(!f)continue;
    const j=((x>>2)+(y>>2)*W)*3;
    a[j]+=r*f/16;a[j+1]+=g*f/16;a[j+2]+=bl*f/16;
  }
  for(const n of [1,3,6]){
    for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k+=3)for(let c=0;c<3;c++){
      let sum=0;
      for(let i=-n;i<=n;i++)sum+=a[k+c+min(W-x-1,max(-x,i))*3];
      b[k+c]=sum/(n*2+1);
    }
    for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k+=3)for(let c=0;c<3;c++){
      let sum=0;
      for(let i=-n;i<=n;i++)sum+=b[k+c+min(H-y-1,max(-y,i))*3*W];
      a[k+c]=sum/(n*2+1);
    }
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
      const j=((x>>2)+(y>>2)*W)*3;
      const u=(x%4)*.25,v=(y%4)*.25;
      const r=(x>>2)<W-1?3:0,d=(y>>2)<H-1?3*W:0;
      const interp=i=>((a[i]*(1-u)+a[i+r]*u)*(1-v)+(a[i+d]*(1-u)+a[i+d+r]*u)*v)*.31;
      data[k]=add(data[k],interp(j),interp(j+1),interp(j+2));
    }
  }
}

export function softwareForest(forest){
  const scene=moonlight(habitat(forest,flora,true)),noise=grain(),animate=animation(scene);
  const models={moth:{mesh:moth(true),pose:poseMothCPU},stag:{mesh:stag(true),pose:poseStagCPU},owl:{mesh:owl(true),pose:poseOwlCPU}};
  for(const key of Object.keys(models))models[key].out=models[key].mesh.vertices.slice();
  let verts=new Float32Array(0);
  function bake({eye,vp:m,w,h}){
    const size=w*h,data=new Uint32Array(size),depth=new Float32Array(size);
    const tag=new Uint8Array(size),zone=new Int8Array(size).fill(-1);
    const visible=planes(m),{dx,dy,forward}=rays(m);
    const focal=h*.5/Math.hypot(...dy);
    function raster({vertices:v,indices:idx,id},animal=false){
      if(verts.length<v.length*.6)verts=new Float32Array(v.length*.6);
      const buf=verts;
      for(let i=0,k=0;i<v.length;i+=10,k+=6){
        const x=v[i],y=v[i+1],z=v[i+2],d=m[3]*x+m[7]*y+m[11]*z+m[15];
        const q=1/d;
        buf[k]=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])*q)*w*.5;
        buf[k+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])*q)*h*.5;
        buf[k+2]=q;
        buf[k+3]=v[i+6]*255;buf[k+4]=v[i+7]*255;buf[k+5]=v[i+8]*255;
      }
      for(let k=0;k<idx.length;k+=3){
        const a=idx[k]*6,b=idx[k+1]*6,c=idx[k+2]*6;
        const iz=buf[a+2],jz=buf[b+2],kz=buf[c+2];
        if(min(iz,jz,kz)<=0)continue;
        const x=buf[a],y=buf[a+1],u=buf[b],r=buf[b+1],s=buf[c],t=buf[c+1];
        const x0=max(0,ceil(min(x,u,s)-.5)),x1=min(w-1,floor(max(x,u,s)-.5));
        if(x1<x0)continue;
        const y0=max(0,ceil(min(y,r,t)-.5)),y1=min(h-1,floor(max(y,r,t)-.5));
        const det=(u-x)*(t-y)-(s-x)*(r-y);
        if(y1<y0||abs(det)<.0001)continue;
        const db=(t-y)/det,dc=(y-r)/det,eb=(x-s)/det,ec=(u-x)/det;
        const mat=v[idx[k]*10+9],red=buf[a+3],green=buf[a+4],blue=buf[a+5];
        const dr=buf[b+3]-red,dg=buf[b+4]-green,dl=buf[b+5]-blue;
        const rr=buf[c+3]-red,gg=buf[c+4]-green,ll=buf[c+5]-blue;
        for(let j=y0;j<=y1;j++){
          let l=(x0+.5-x)*db+(j+.5-y)*eb,q=(x0+.5-x)*dc+(j+.5-y)*ec;
          for(let i=x0,p=j*w+x0;i<=x1;i++,p++,l+=db,q+=dc){
            if(l<0||q<0||l+q>1)continue;
            const z=iz+(jz-iz)*l+(kz-iz)*q;
            if(z<=depth[p])continue;
            depth[p]=z;
            data[p]=rgb(red+l*dr+q*rr,green+l*dg+q*gg,blue+l*dl+q*ll);
            if(!animal){tag[p]=mat;zone[p]=id;}
          }
        }
      }
    }
    for(const g of scene.chunks)if(visible(g.bounds))raster(g);
    const live=[],stream=[],attenuation=new Float32Array(size),mask=new Float32Array(size);
    for(let j=0,k=0;j<h;j++){
      const v=1-2*(j+.5)/h;
      for(let i=0;i<w;i++,k++){
        const a=(i+.5)*2/w-1;
        const rx=forward[0]+v*dy[0]+a*dx[0],ry=forward[1]+v*dy[1]+a*dx[1],rz=forward[2]+v*dy[2]+a*dx[2];
        const norm=sqrt(rx*rx+ry*ry+rz*rz),u=rx/norm,b=ry/norm,l=rz/norm;
        const f=depth[k]?1/depth[k]:88,x=eye[0]+f*rx,y=eye[1]+f*ry,z=eye[2]+f*rz,d=f*norm;
        const m=tag[k],p=data[k],lamp=exp(-9*(sq(u-.1)+sq(b-.2)))*sat((-l-.2)*1.25);
        const air=.48+.27*sin(u*5+l*3)+.25*sin(b*7);
        const patches=sin(x*.52+z*.21)*cos(y*.67+z*.54);
        const veil=1-exp(-max(d-3.7,0)*(.054+.017*patches+.026*exp(-abs(y-1)*.89)));
        const amount=m===7||m>=13&&m<=19?veil*.6:veil;
        const side=exp(-8*sq(b-.11)-16*sq(l+.19))*abs(u);
        const back=exp(-10*sq(b-.18)-11*sq(u-.36))*max(0,l);
        const hazeR=14+air*17+lamp*66+side*74+back*38;
        const hazeG=24+air*102+lamp*78+side*32+back*65,hazeB=67+air*91+lamp*72+side*92+back*53;
        let r=p&255,g=(p>>8)&255,bl=(p>>16)&255;
        if(!depth[k]){
          r=hazeR;g=hazeG;bl=hazeB;
        }else if(m===5){
          const q=(floor(172*x)&511)+((floor(z*241)&511)<<9),n=noise[4*q]/255;
          const gleam=(.52+.45*cos(x*9+z*.4+n*2))*(.29+.71*n);
          r=14+gleam*29;g=34+gleam*49;bl=31+gleam*57;
          stream.push(k);
        }else if(m<=4||m===8||m===9){
          const bark=m===1||m===9;
          const q=(floor(x*61+z*35)&511)+((floor(y*66+z*74)&511)<<9),n=noise[4*q+1]*.00392;
          const s=bark?(x*.89+z*.55)*339+29*n:237*x+32*y;
          const t=bark?y*42:z*238;
          const key=((floor(s)&511)+((floor(t)&511)<<9))*4;
          const grain=noise[key]/255,rough=noise[key+2]/255;
          const factor=(.44+1.15*grain+.18*(rough-.5))*(.56+.88*n);
          r*=factor;g*=factor;bl*=factor;
          if(m===0){
            const humus=sat((n-.37)*3);
            r=r*(1+.22*humus)+humus*6;g*=1-.28*humus;bl*=1-.34*humus;
          }
          if(m===0||m===1||m===4||m===8){
            const moss=sat((n+grain*.67-.89)*4);
            g+=moss*(9+10*rough);r+=moss*5;bl+=moss*4;
          }
        }
        const moon=sq(u-.113)+sq(b-.276)+sq(l+.954);
        const halo=(exp(-moon*46)*.15+exp(-moon*240)*.32+sat((.0023-moon)*4200))*sat((d-8)/16);
        const ray=(u-.46*b+.032*sin(9*b))*19;
        const shaft=(.38+.23*sin(ray)+.19*sin(ray*2.6)+.127*sin(ray*4.2))**3;
        const beam=shaft*lamp*sat((d-3)*.15)*.46;
        r+=(hazeR-r)*amount+halo*180+beam*137;
        g+=(hazeG-g)*amount+halo*181+beam*222;
        bl+=(hazeB-bl)*amount+halo*170+beam*228;
        data[k]=rgb(r,g,bl);
        if(zone[k]>=0&&(m===1||m===7||m===8||m>=10&&m<=19)){
          live.push(k);attenuation[k]=(1-amount)*(m===7?.83:m===1?.18:m===8?.29:.54);
          mask[k]=y*2.86+.84*sin(x*13.5+z*8.7)+sin(y*5+z*6);
        }
      }
    }
    bloom(data,w,h);
    const plate=data.slice(),baseDepth=depth.slice(),lit=Uint32Array.from(live),water=Uint32Array.from(stream);
    const swatch=[...palette,...Array(12).fill([.16,1,.68])];
    function draw(state,time){
      data.set(plate);depth.set(baseDepth);
      for(let i=0;i<lit.length;i++){
        const k=lit[i],id=zone[k],power=state.lights[id];if(power<.001)continue;
        const c=swatch[id],f=attenuation[k]*power*(224+82*sin(mask[k]-time*3.3));
        data[k]=add(data[k],c[0]*f,c[1]*f,c[2]*f);
      }
      for(let i=0;i<water.length;i++){
        const k=water[i],u=k%w,v=(k/w)|0;
        const shiver=sin(u*.04+v*.12+time*.9)+.5*cos(u*.091+v*.23-time*1.81);
        const q=(.5+.5*sin(v*1.41-time*3.81+shiver*3.8))**9;
        data[k]=add(data[k],q*11,q*18,q*21);
      }
      for(const actor of state.animals){
        const [x,y,z]=actor.p;
        if(visible([x,y,z,actor.kind==='moth'?.32:2.4]))raster(animalVertices(models[actor.kind],actor,max(state.lights[3],state.lights[4])),true);
      }
      const pts=state.points;
      for(let j=0;j<state.count*7;j+=7){
        const x=pts[j],y=pts[j+1],z=pts[j+2],d=m[3]*x+m[7]*y+m[11]*z+m[15];
        if(d<.21)continue;
        const u=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d)*w*.5;
        const v=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h*.5;
        const r=max(1.63,min(110,pts[j+3]*focal/d)),s=254/(r*r);
        const x0=max(0,floor(u-r)),x1=min(w-1,ceil(u+r)),y0=max(0,floor(v-r)),y1=min(h-1,ceil(v+r));
        if(x1<x0||y1<y0)continue;
        const test=1/max(.05,d-pts[j+3]*.48),light=254*min(1,r*.56);
        for(let row=y0;row<=y1;row++){
          const o=sq(row+.5-v);
          for(let col=x0,k=row*w+x0;col<=x1;col++,k++){
            if(depth[k]>test)continue;
            const a=(o+sq(col+.5-u))*s;
            if(a>=255)continue;
            const g=glow[a|0]*light;
            data[k]=add(data[k],g*pts[j+4],g*pts[j+5],g*pts[j+6]);
          }
        }
      }
      return data;
    }
    return {draw,data,w,h};
  }
  return {animate,bake};
}

// For the room overview, intersect the observer's rays with the calibrated
// screens. Cache the lookup while the wildlife continues to move behind them.
function screenMap(camera,views,room){
  const {w,h,vp,eye}=camera,{dx,dy,forward}=rays(vp);
  const face=new Int8Array(w*h).fill(-1),pixel=new Uint32Array(w*h);
  const edges=room.floor.map(([x,z],i)=>{
    const [a,b]=room.floor[(i+1)%4];return [z-b,a-x,x*b-z*a];
  });
  for(const {frame:s,view} of views){
    const n=s.normal,d=dot(diff(eye,s.origin),n),r=s.right;
    if(d<=0)continue;
    for(let row=0,k=0;row<h;row++){
      const y=1-2*(row+.5)/h;
      for(let col=0;col<w;col++,k++){
        const x=(col+.5)*2/w-1;
        const a=forward[0]+dx[0]*x+dy[0]*y,b=forward[1]+dx[1]*x+dy[1]*y,c=forward[2]+dx[2]*x+dy[2]*y;
        const t=-d/(a*n[0]+b*n[1]+c*n[2]);
        if(!(t>0))continue;
        const X=eye[0]+a*t,Z=eye[2]+c*t;
        const u=((X-s.origin[0])*r[0]+(Z-s.origin[2])*r[2])/s.w;
        const v=s.panel===4?Z/s.h:1-(eye[1]+b*t)/s.h;
        if(u<0||v<0||u>=1||v>=1)continue;
        if(s.panel===4&&edges.some(e=>e[0]*X+e[1]*Z+e[2]<0))continue;
        face[k]=s.panel;pixel[k]=floor(u*view.w)+floor(v*view.h)*view.w;
      }
    }
  }
  return {face,pixel,shown:new Set(face)};
}
function avatars(ctx,{vp,w,h},players){
  ctx.lineCap='round';
  for(const {point:[x,z],height,id} of players){
    const at=y=>{
      const [a,b,d]=project(vp,[x,y,z]);return [(a+1)*w*.5,(1-b)*h*.5,d];
    };
    const head=at((height??1.62)*.925),chest=at(1.15),feet=at(0),hip=at(.71);
    if(min(head[2],feet[2])<.6)continue;
    const base=max(2,Math.hypot(head[0]-feet[0],head[1]-feet[1])*.084);
    function limb(a,b,off,stretch,width,color){
      ctx.strokeStyle=color;ctx.lineWidth=base*width;
      ctx.beginPath();ctx.moveTo(a[0]+base*off,a[1]);ctx.lineTo(b[0]+base*stretch,b[1]);ctx.stroke();
    }
    for(const s of [-1,1]){
      limb(hip,feet,.41*s,.71*s,.82,'#46758b');
      limb(chest,hip,s,1.4*s,.62,'#afe0e6');
    }
    limb(head,chest,0,0,.84,'#afe0e6');
    limb(chest,hip,0,0,2,id?'#76d6d8':'#bded95');
    ctx.beginPath();ctx.arc(head[0],head[1],base,0,Math.PI*2);ctx.fillStyle='#def5f1';ctx.fill();
  }
}
export function forestPreview(canvas,room,controls){
  const ctx=canvas.getContext('2d',{alpha:false});
  const center=[room.center[0],1.54,room.center[1]];
  let soft,image,pixels,key,view,views,map,stamp;
  return function render(game,players,settings){
    const camera=controls.camera(),{w,h,vp,world}=camera,roomView=!world&&!controls.inside;
    soft??=softwareForest(game.forest);
    const hash=[roomView,w,h,...vp].join('/');
    if(hash!==key){
      if(!image||image.width!==w||image.height!==h){
        image=ctx.createImageData(w,h);pixels=new Uint32Array(image.data.buffer);
      }
      if(roomView){
        views??=frames(room).map(frame=>({frame,view:soft.bake({eye:center,vp:offAxis(frame,center),w:Math.round(frame.w*83),h:Math.round(frame.h*83)})}));
        map=screenMap(camera,views,room);
        pixels.fill(0xff160e07);
      }else view=soft.bake(camera);
      key=hash;
    }else if(game===stamp?.game&&stamp.time===game.time&&stamp.people===game.forest.hidePeople)return;
    stamp={game,time:game.time,people:game.forest.hidePeople};
    const state=soft.animate(game,players,settings);
    if(roomView){
      for(const {frame,view} of views)if(map.shown.has(frame.panel))view.draw(state,game.time);
      for(let i=0;i<pixels.length;i++)if(map.face[i]>=0)pixels[i]=views[map.face[i]].view.data[map.pixel[i]];
    }else pixels.set(view.draw(state,game.time));
    ctx.putImageData(image,0,0);
    if(!game.forest.hidePeople)avatars(ctx,camera,players);
  };
}
