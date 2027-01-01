import {createHero} from './hero-model.js';
import {charts} from './hero-design.js';
import {previewPaint} from './hero-skins.js';
import {turtlePose} from './pelagia-turtle-route.js';
import {seaTurtle,previewTurtle} from './pelagia-turtle.js';
import {crab,crabShelters,previewCrab} from './pelagia-crabs.js';
import {whaleShark,whalePass,previewWhale} from './pelagia-whale.js';
import {rayLift} from './pelagia-navigation.js';
import {cofferRig} from './pelagia-coffer.js';
// Interactive CPU path for the operator/simulator only. The static habitat
// comes from the five rendered cameras. Rasterize the moving animals into
// the same views every frame. Never used by the gallery output page.
import {frames,offAxis,referenceLayout,project,dot,diff} from './spatial.js';
import {schools} from './pelagia-school.js';
import {manta,reefs,seabed,scallop} from './pelagia-mesh.js';

const {sin,cos,min,max,abs,sqrt}=Math;
const W=3710,H=1200;
const rgb=(r,g,b)=>0xff000000|(min(255,b)<<16)|(min(255,g)<<8)|min(255,r);
function viewMap({eye,vp:m,w,h},views,room){
  const forward=[m[3],m[7],m[11]];
  function axis(row){
    const v=[m[row],m[row+4],m[row+8]],shift=dot(v,forward);
    const d=v.map((k,i)=>k-shift*forward[i]),scale=dot(d,d);
    return {d:d.map(k=>k/scale),shift};
  }
  const u=axis(0),v=axis(1);
  const base=forward.map((f,i)=>f-u.d[i]*u.shift-v.d[i]*v.shift);
  const lookup=new Int32Array(w*h).fill(-1),weights=new Uint16Array(w*h);
  const edges=room.floor.map(([x,z],i)=>{
    const [a,b]=room.floor[(i+1)%4];return [z-b,a-x,x*b-z*a];
  });
  const panels=views.filter(o=>dot(diff(eye,o.s.origin),o.s.normal)>0);
  for(const {s,x,y,width,height} of panels){
    const n=s.normal,d=dot(diff(eye,s.origin),n);
    const r=s.right;
    for(let j=0;j<h;j++){
      const b=1-2*(j+.5)/h;
      const ox=base[0]+v.d[0]*b,oy=base[1]+v.d[1]*b,oz=base[2]+v.d[2]*b;
      for(let i=0;i<w;i++){
        const a=(i+.5)*2/w-1;
        const dx=ox+u.d[0]*a,dy=oy+u.d[1]*a,dz=oz+u.d[2]*a;
        const f=-d/(dx*n[0]+dy*n[1]+dz*n[2]);
        if(!(f>0))continue;
        const X=eye[0]+f*dx,Z=eye[2]+f*dz;
        const U=((X-s.origin[0])*r[0]+(Z-s.origin[2])*r[2])/s.w;
        const V=s.panel===4?Z/s.h:1-(eye[1]+dy*f)/s.h;
        if(U<0||U>=1||V<0||V>=1)continue;
        if(s.panel===4&&edges.some(e=>e[0]*X+e[1]*Z+e[2]<0))continue;
        // Bilinear reconstruction within each panel (never sample a neighbour panel).
        const sx=max(0,min(width-1.0001,U*width-.5)),sy=max(0,min(height-1.0001,V*height-.5));
        const ix=Math.floor(sx),iy=Math.floor(sy),k=j*w+i;
        lookup[k]=(x+ix)+(y+iy)*W;
        weights[k]=Math.round((sx-ix)*255)|(Math.round((sy-iy)*255)<<8);
      }
    }
  }
  return {panels,lookup,weights};
}

export function reefPreview(canvas,room,controls){
  const ctx=canvas.getContext('2d'),eye=[room.center[0],1.54,room.center[1]];
  const views=frames(room).map(s=>{
    const a=referenceLayout.surfaces.find(r=>s.panel===r.panel);
    return {s,m:offAxis(s,eye),x:a.x/2,y:a.y/2,width:a.w/2,height:a.h/2};
  });
  let backdrop,image,pixels,key,map;
  const atlas=new Uint32Array(W*H),depth=new Float32Array(W*H);
  const {vertices:verts,indices}=manta(true),world=new Float32Array(verts.length/10*4);
  const screen=new Float32Array(world.length);
  const shark=whaleShark(true),crawler=crab(true),turtle=seaTurtle(true);
  const rockDepth=[];
  const source=new Image(),school=schools(room);
  source.onload=()=>{
    const plate=document.createElement('canvas');plate.width=W;plate.height=H;
    const g=plate.getContext('2d');g.drawImage(source,0,0,W,H);
    // Recover only the depth of the hiding places on the baked reef.
    // Cache occupied spans once, without another full-size depth atlas.
    depth.fill(0);
    for(const mesh of environment(crabShelters(room)))
      for(const view of views)animal(view,mesh);
    for(let i=0;i<depth.length;){
      if(!depth[i]){i++;continue;}
      const start=i;
      while(depth[i])i++;
      rockDepth.push([start,depth.slice(start,i)]);
    }
    backdrop=new Uint32Array(g.getImageData(0,0,W,H).data.buffer);
  };
  source.src=new URL('maps/pelagia-reef.webp',import.meta.url);
  function pose({p,size,yaw,pitch,bank,phase}){
    const a=sin(yaw),b=cos(yaw),c=sin(pitch),d=cos(pitch),e=sin(bank),f=cos(bank),lift=rayLift(p,room.center);
    for(let i=0,j=0;i<verts.length;i+=10,j+=4){
      let x=verts[i],y=verts[i+1],z=verts[i+2];
      const span=abs(x)/2.86,beat=phase-1.62*span-.68*z;
      y+=lift*span*span*(1.47*sin(beat)+.19)+.041*sin(phase-z*1.6);
      x*=1-.136*span*span*sin(beat)**2*lift;
      x+=.097*max(0,z-1.2)*sin(phase*.86-z*1.46);
      const tail=max(0,z-1.2),t=min(1,tail/.8);
      y+=.055*tail*sin(phase*.78-z*1.23)+tail*Math.tan(pitch)*.85*t*t*(3-2*t);
      const r=x*f-y*e,u=x*e+y*f,q=z*d+u*c;
      world[j]=p[0]+size*(r*b-a*q);
      world[j+1]=p[1]+size*(u*d-z*c);
      world[j+2]=p[2]+size*(r*a+b*q);
      const m=verts[i+9],shine=sin(beat+x*.7+z*4)*.5+.5;
      const nl=verts[i+4]*d*f+verts[i+3]*d*e-verts[i+5]*c;
      const k=abs(x);
      const white=m===3&&k>.26&&z+k*.47<.37&&z-k*.15>-.74&&k+z*.64<1.21;
      const tint=m===4||white?.78:m===3?.075:verts[i+6];
      world[j+3]=tint*(.62+.32*nl+.22*shine)+.055*shine;
    }
  }
  // The gallery plate is tied to its five cameras. World view instead
  // rasterizes lower-detail geometry and caches it until the camera moves.
  let habitat,plate,plateDepth;
  function environment(meshes){
    return meshes.map(({vertices,indices})=>{
      const points=new Float32Array(vertices.length/10*4);
      for(let i=0,j=0;i<vertices.length;i+=10,j+=4){
        points[j]=vertices[i];points[j+1]=vertices[i+1];points[j+2]=vertices[i+2];
        const k=vertices[i+9],light=.54+.45*max(0,vertices[i+4]-.4*vertices[i+3]-.24*vertices[i+5]);
        const tone=k===0?[106,167,153]:k===1?[91,101,104]:[249,218,190];
        // Shell vertex channels encode UVs and rib depth, not pigment.
        if(k===9){
          const rib=vertices[i+8];
          points[j+3]=rgb(240*light,(112+83*rib)*light,(66+81*rib)*light)&0xffffff;
        }else if(k>=10)points[j+3]=0xfff8dd;
        else points[j+3]=rgb(...tone.map((v,n)=>v*light*vertices[i+6+n]))&0xffffff;
      }
      return {points,indices,screen:new Float32Array(points.length)};
    });
  }
  const buildCoffer=cofferRig(room,true);
  let positions,scratch;
  function treasureMesh(game){
    const {vertices:v,rest,indices,capacity,pose,opaque}=buildCoffer(game);
    positions??=new Float32Array(capacity[0]/10);
    scratch??=new Float32Array(positions.length);
    for(let i=0,j=0;i<v.length;i+=10,j+=4){
      positions[j]=v[i];positions[j+1]=v[i+1];positions[j+2]=v[i+2];
      const m=v[i+9],lit=max(0,v[i+4]-.33*v[i+3]+.42*v[i+5]);
      const fish=m===17||m===21;
      const k=fish?pose.fish.buried*max(.17,min(.91,1.03-5.43*rest[i/10*3+1])):0;
      let shade=m===18||m===16?1:m===23?.84+.16*lit:m===13?.86+.35*lit:.62+.43*lit;
      let shine=0,flush=0;
      if(fish||m===15||m===20||m===22){
        const n=i/10*3,x=rest[n],y=rest[n+1],z=rest[n+2];
        const grain=sin(73*x+61*y+99*z+sin(44*z))*sin(51*x-119*y+43*z);
        shade*=.97+.24*grain;
        shine=68*max(0,min(1,(v[i+5]*.759+v[i+4]*.572-.306*v[i+3]-.78)*4.55))**3;
        if(m===15||m===22)flush=.21*pose.flush;
        if(m===22)shine*=.24;
      }
      const q=255*shade*(1-k);
      positions[j+3]=rgb(v[i+6]*q+87*k+shine*.77,v[i+7]*q*(1-flush)+138*k+shine,
        v[i+8]*q*(1-flush)+133*k+shine*1.14)&0xffffff;
    }
    return {points:positions.subarray(0,v.length*.4),indices,screen:scratch,opaque};
  }
  function animal(view,mesh){
    const {m,x,y,width,height}=view;
    const points=mesh?.points??world,projected=mesh?.screen??screen;
    const triangles=mesh?.indices??indices,stride=view.stride??W;
    for(let i=0;i<points.length;i+=4){
      const X=points[i],Y=points[i+1],Z=points[i+2];
      const f=1/(m[3]*X+m[7]*Y+m[11]*Z+m[15]);
      projected[i]=x+width*.5*(1+(m[0]*X+m[4]*Y+m[8]*Z+m[12])*f);
      projected[i+1]=y+height*.5*(1-(m[1]*X+m[5]*Y+m[9]*Z+m[13])*f);
      projected[i+2]=f;projected[i+3]=points[i+3];
    }
    for(let i=0;i<triangles.length;i+=3){
      const a=triangles[i]*4,b=triangles[i+1]*4,c=triangles[i+2]*4;
      const z=projected[a+2];
      if(min(z,projected[b+2],projected[c+2])<=0||max(z,projected[b+2],projected[c+2])>12.5)continue;
      const X=projected[a],Y=projected[a+1],u=projected[b],v=projected[b+1],r=projected[c],s=projected[c+1];
      const l=max(x,Math.floor(min(X,u,r))),h=min(x+width,Math.ceil(max(X,u,r)));
      const top=max(y,Math.floor(min(Y,v,s))),end=min(y+height,Math.ceil(max(Y,v,s)));
      if(l>=h||top>=end)continue;
      const det=(u-X)*(s-Y)-(v-Y)*(r-X);
      if(abs(det)<1e-7)continue;
      for(let j=top;j<end;j++)for(let k=l;k<h;k++){
        const dx=k+.5-X,dy=j+.5-Y;
        const B=(dx*(s-Y)-dy*(r-X))/det,C=(dy*(u-X)-dx*(v-Y))/det,A=1-B-C;
        if(min(A,B,C)<0)continue;
        const f=A*z+B*projected[b+2]+C*projected[c+2],idx=j*stride+k;
        if(f<=depth[idx])continue;
        depth[idx]=f;
        if(mesh){
          const col=projected[a+3],fog=min(1,12*f);
          if(mesh.hero){
            const {uv,paint,w,h,visibility}=mesh.hero;
            const interp=k=>A*uv[a/2+k]+B*uv[b/2+k]+C*uv[c/2+k];
            const j=4*(min(w-1,max(0,interp(0)*w|0))+w*min(h-1,max(0,interp(1)*h|0)));
            const alpha=paint?paint[j+3]/255:0,prev=atlas[idx];
            const shade=.65+.35*abs(det)/(abs(det)+5);
            const channel=k=>{
              const base=(col>>8*k)&255;
              const ink=alpha?base+(paint[j+k]-base)*alpha:base;
              return ((prev>>8*k)&255)*(1-visibility)+visibility*shade*ink;
            };
            atlas[idx]=rgb(channel(0),channel(1),channel(2));
          }else if(mesh.paint){
            const {uv,paint,fade}=mesh;
            const u=A*uv[a]+B*uv[b]+C*uv[c],v=A*uv[a+1]+B*uv[b+1]+C*uv[c+1];
            const mark=u<0?0:paint.bytes[(u|0)+(v|0)*paint.width]/255;
            const d=projected[b+3],e=projected[c+3],prev=atlas[idx];
            const weight=fade*min(1,8.7*f+.18);
            const dark=weight*(1-mark),pale=weight*mark;
            atlas[idx]=rgb(
              (1-weight)*(prev&255)+dark*(A*(col&255)+B*(d&255)+C*(e&255))+183*pale,
              (1-weight)*((prev>>8)&255)+dark*(A*((col>>8)&255)+B*((d>>8)&255)+C*((e>>8)&255))+220*pale,
              (1-weight)*((prev>>16)&255)+dark*(A*(col>>16)+B*(d>>16)+C*(e>>16))+213*pale);
          }else if(mesh.opaque===undefined){
            atlas[idx]=rgb(4+fog*((col&255)-4),62+fog*(((col>>>8)&255)-62),86+fog*((col>>>16)-86));
          }else{
            // Smooth shading for the fine folds and fins. Keep the habitat
            // on its inexpensive flat-colour path.
            const d=projected[b+3],e=projected[c+3],prev=atlas[idx];
            const air=i>=mesh.opaque,alpha=air?.35:fog;
            atlas[idx]=rgb(alpha*(A*(col&255)+B*(d&255)+C*(e&255))+(1-alpha)*(air?prev&255:4),
              alpha*(A*((col>>8)&255)+B*((d>>8)&255)+C*((e>>8)&255))+(1-alpha)*(air?(prev>>8)&255:62),
              alpha*(A*(col>>16)+B*(d>>16)+C*(e>>16))+(1-alpha)*(air?(prev>>16)&255:86));
          }
          continue;
        }
        const t=A*projected[a+3]+B*projected[b+3]+C*projected[c+3];
        atlas[idx]=rgb(2+t*202,17+sqrt(t)*188,39+sqrt(t)*190);
      }
    }
  }
  function fish(view,{data,count,overhead}){
    const {m,x,y,width,height}=view;
    for(let n=0;n<count*8;n+=8){
      const X=data[n],Y=data[n+1],Z=data[n+2],species=data[n+6];
      const f=1/(m[3]*X+m[7]*Y+m[11]*Z+m[15]);
      if(f<=0)continue;
      const u=(m[0]*X+m[4]*Y+m[8]*Z+m[12])*f,v=(m[1]*X+m[5]*Y+m[9]*Z+m[13])*f;
      if(abs(u)>1.06||abs(v)>1.06)continue;
      const phase=data[n+7],h=data[n+4]+.041*sin(phase),p=data[n+5],b=sin(p);
      let a=sin(h)*cos(p),c=-cos(h)*cos(p);
      // Match the derivative of the gallery vertex shader's projection
      // shear on every atlas panel. An orbit in world view is unmodified.
      const bias=view.s?overhead[n/8]:0;
      if(bias>0){
        const shear=bias*b/(eye[1]-Y);
        a-=(X-eye[0])*shear;c-=(Z-eye[2])*shear;
      }
      const w=m[3]*a+m[7]*b+m[11]*c,scale=data[n+3]*f*.25;
      const dx=width*scale*(m[0]*a+m[4]*b+m[8]*c-w*u);
      const dy=-height*scale*(m[1]*a+m[5]*b+m[9]*c-w*v);
      const radius=min(37,max(.8,sqrt(dx*dx+dy*dy))),side=radius*.23+.5;
      const ox=x+width*.5*(1+u),oy=y+height*.5*(1-v);
      const length=dx*dx+dy*dy+.001;
      const shimmer=sin(phase+h*3);
      const gold=min(1,species),lit=max(0,min(1,species-1)),blue=max(0,species-2);
      const red=(122+shimmer*74)*(1-gold)+gold*240+lit*15-blue*192;
      const green=(169+shimmer*45)*(1-gold)+gold*(139+shimmer*31)+lit*45+blue*52;
      const cyan=(191+shimmer*43)*(1-gold)+gold*38+blue*217;
      const col=rgb(red,green,cyan),flank=rgb(red*.45,green*.67,cyan*.8);
      const edge=side+radius*.28;
      const x0=max(x,Math.floor(ox-abs(dx)*1.14-edge)),x1=min(x+width,ox+abs(dx)*1.14+edge);
      const y0=max(y,Math.floor(oy-abs(dy)*1.14-edge)),y1=min(y+height,oy+abs(dy)*1.14+edge);
      const beat=sin(phase-4.65),bend=sin(phase-2.46);
      for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
        const idx=j*(view.stride??W)+i;
        if(depth[idx]>f)continue;
        const along=((i-ox)*dx+(j-oy)*dy)/length;
        if(along< -1.13||along>.95)continue;
        // Bend the caudal peduncle and forked tail through the same
        // varying phases as the 3D instances, even when hovering.
        const span=.5*(1-along);
        const curve=span*span*(bend*(1-span)+beat*span)*radius*.28;
        const across=(((i-ox)*dy-(j-oy)*dx)/radius-curve)/side;
        const tail=along<-.54&&abs(across)<(-along-.5)*1.9&&along>-.87-.25*abs(across);
        const body=(along-.11)**2*1.42+across*across*(1-.55*along)<.94;
        if(tail||body){
          const eye=radius>9&&abs(along-.6)<.098&&abs(across-.4)<.22;
          atlas[idx]=eye?rgb(9,21,32):tail||across>.51?flank:col;depth[idx]=f;
        }
      }
    }
  }
  // The CPU habitat includes the unoccupied shell. Scatter light across
  // the fluted rim when someone stands at the shared projection eye.
  const floorView=views.find(v=>v.s.panel===4);
  function pearl(tide,t){
    const {x,y,width,height,s}=floorView;
    const px=x+width*room.center[0]/s.w,py=y+height*room.center[1]/s.h;
    const glow=.58+.21*sin(t*2.45)+tide.pearl;
    for(let j=Math.floor(py-97);j<py+97;j++)for(let i=Math.floor(px-98);i<px+98;i++){
      const a=(i-px)/89,b=(j-py)/87,r=a*a+b*b;
      if(r>1.19)continue;
      const k=j*W+i,v=atlas[k],g=glow*(.43*max(0,1-r*12)+tide.pearl*.43*(1-r*.78));
      atlas[k]=rgb((v&255)+84*g,((v>>8)&255)+112*g,((v>>16)&255)+134*g);
    }
  }
  const models=new Map();
  function guestAnimal(job,panels){
    const {style,pose:a}=job;
    if(!a)return;
    const id=style.species;
    if(!models.has(id)){
      const model=createHero(id,true),points=new Float32Array(model.base.length/3*4);
      models.set(id,{model,points,indices:model.indices,screen:new Float32Array(points.length)});
    }
    const body=models.get(id),{model,points}=body;
    const {width:w,height:h}=charts[id];
    body.hero={uv:model.uv,w,h,paint:previewPaint(job.id),visibility:job.visibility*(a.fade??1)};
    const local=model.pose(style,0,a.phase),v=model.vertices;
    const sy=sin(a.yaw),cy=cos(a.yaw),sp=sin(a.pitch),cp=cos(a.pitch),sb=sin(a.bank),cb=cos(a.bank);
    for(let j=0,i=0,k=0;j<points.length;j+=4,i+=3,k+=10){
      const x=local[i],y=local[i+1],z=local[i+2],right=x*cb-y*sb,up=x*sb+y*cb,back=z*cp+up*sp;
      points[j]=a.p[0]+cy*right-sy*back;
      points[j+1]=a.p[1]+cp*up-sp*z;
      points[j+2]=a.p[2]+sy*right+cy*back;
      const kind=v[k+9];
      points[j+3]=kind===26?rgb(42,88,117):kind===3?rgb(32,52,74):rgb(230*v[k+6],235*v[k+7],238*v[k+8]);
    }
    for(const view of panels)if(!view.s||((id==='ray'||view.s.panel!==4)&&(!(a.gate>=0)||a.gate===view.s.panel)))animal(view,body);
  }
  function wildlife(game,panels){
    const guests=game.tide.heroes;
    for(const guest of Object.values(guests??{}))if(guest.id)guestAnimal(guest,panels);
    const pass=whalePass(room.center,game.time);
    if(pass&&!guests?.shark?.id){
      const body=previewWhale(shark,pass);
      for(const view of panels)if(view.s?.panel!==4)animal(view,body);
    }
    const green=previewTurtle(turtle,turtlePose(room.center,game.time));
    if(!guests?.turtle?.id)for(const view of panels)if(view.s?.panel!==4)animal(view,green);
    for(const c of game.tide.crabs||[]){
      const body=previewCrab(crawler,c);
      for(const view of panels)if(!view.s||view.s.panel===c.panel)animal(view,body);
    }
  }
  return function draw(game,players){
    const camera=controls.camera(),{w,h,vp}=camera;
    if(camera.world){
      const view={m:vp,x:0,y:0,width:w,height:h,stride:w};
      const id='world/'+[w,h,...vp].join('/');
      if(key!==id){
        key=id;
        habitat??=environment([seabed(room.center,true),scallop(room.center,true),...reefs(room.center,true),...crabShelters(room,true)]);
        if(image?.width!==w||image?.height!==h||!plate||plate.length!==w*h){
          image=ctx.createImageData(w,h);pixels=new Uint32Array(image.data.buffer);
          plate=new Uint32Array(w*h);plateDepth=new Float32Array(w*h);
        }
        depth.fill(0,0,w*h);
        for(let j=0;j<h;j++)atlas.fill(rgb(5,92-56*j/h,124-52*j/h),j*w,(j+1)*w);
        for(const mesh of habitat)animal(view,mesh);
        plate.set(atlas.subarray(0,w*h));plateDepth.set(depth.subarray(0,w*h));
      }else{atlas.set(plate);depth.set(plateDepth);}
      wildlife(game,[view]);
      animal(view,treasureMesh(game));
      for(const ray of game.tide.heroes?.ray?.id?game.tide.rays.slice(0,1):game.tide.rays){pose(ray);animal(view);}
      fish(view,school(game));
      pixels.set(atlas.subarray(0,w*h));ctx.putImageData(image,0,0);
      return people(game,players,camera);
    }
    if(!backdrop){
      ctx.fillStyle='#0d202d';ctx.fillRect(0,0,w,h);ctx.fillStyle='#9feee8';
      ctx.textAlign='center';ctx.font='16px system-ui';ctx.fillText('Loading reef…',w/2,h/2);return;
    }
    const id=[w,h,...vp].join('/');
    if(id!==key){
      key=id;map=viewMap(camera,views,room);
      image=ctx.createImageData(w,h);pixels=new Uint32Array(image.data.buffer);
    }
    atlas.set(backdrop);depth.fill(0);pearl(game.tide,game.time);
    for(const [start,span] of rockDepth)depth.set(span,start);
    wildlife(game,map.panels);
    const prop=treasureMesh(game);
    for(const view of map.panels)animal(view,prop);
    for(const a of game.tide.heroes?.ray?.id?game.tide.rays.slice(0,1):game.tide.rays){pose(a);for(const view of map.panels)animal(view);}
    const shoal=school(game);
    for(const v of map.panels)fish(v,shoal);
    for(let i=0;i<pixels.length;i++){
      const k=map.lookup[i];
      if(k<0){pixels[i]=0xff120c06;continue;}
      const q=map.weights[i],u=(q&255)/255,v=(q>>>8)/255;
      const a=atlas[k],b=atlas[k+1],c=atlas[k+W],d=atlas[k+W+1];
      const wa=(1-u)*(1-v),wb=u*(1-v),wc=(1-u)*v,wd=u*v;
      pixels[i]=rgb(
        (a&255)*wa+(b&255)*wb+(c&255)*wc+(d&255)*wd,
        ((a>>>8)&255)*wa+((b>>>8)&255)*wb+((c>>>8)&255)*wc+((d>>>8)&255)*wd,
        ((a>>>16)&255)*wa+((b>>>16)&255)*wb+((c>>>16)&255)*wc+((d>>>16)&255)*wd);
    }
    ctx.putImageData(image,0,0);
    people(game,players,camera);
  };
  function people(game,players,{w,h,vp}){
    if(game.tide.hidePeople)return;
    const at=([x,z],y)=>{const [u,v,d]=project(vp,[x,y,z]);return [(1+u)*w*.5,(1-v)*h*.5,d];};
    for(const [i,visitor] of players.entries()){
      const pt=visitor.point,H=visitor.height??1.62;
      const foot=at(pt,.04),head=at(pt,H*.925),chest=at(pt,H*.71),hip=at(pt,H*.5);
      if(min(head[2],foot[2])<.63)continue;
      const size=max(2,Math.hypot(head[0]-foot[0],head[1]-foot[1])*.084);
      ctx.lineCap='round';
      function line(a,b,u,v,r,col){
        ctx.strokeStyle=col;ctx.lineWidth=r*size;ctx.beginPath();
        ctx.moveTo(a[0]+size*u,a[1]);ctx.lineTo(b[0]+size*v,b[1]);ctx.stroke();
      }
      for(const sign of [-1,1]){
        line(hip,foot,.44*sign,.71*sign,.81,'#52849c');
        line(chest,hip,sign,1.4*sign,.62,'#bbebed');
      }
      line(chest,hip,0,0,2,i?'#82e3ed':'#bdf488');
      ctx.fillStyle='#dceef5';ctx.beginPath();ctx.arc(head[0],head[1],size,0,Math.PI*2);ctx.fill();
    }
  }
}
