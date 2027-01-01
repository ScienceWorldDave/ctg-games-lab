import {charts,duration,sharkBody} from '../dist/hero-design.js';
import {swimTime} from './model.js';
export {duration};
// The chart is the original, unmorphed mesh seen by the painter. The same
// coordinates stay attached to each vertex as the visitor changes proportions
// and throughout the articulated swim. The two shark flanks share the design.
export const views={
  ray:{span:5.92,center:1.18,aspect:1,angle:.75,tilt:-.59,width:6.95},
  turtle:{span:1.84,center:-.105,aspect:1,angle:.55,tilt:-.26,width:2.31},
  shark:{span:13.25,center:.32,aspect:8/3,angle:.19,tilt:-.07,width:13.85}
};

const {sin,cos,min,max,floor,ceil}=Math;

// Compose each drag about the screen axes. A finger keeps moving the
// near side with it, even after crossing a pole or turning upside down.
export const front=[0,0,0,1];
function normalized(x,y,z,w){
  const length=Math.hypot(x,y,z,w);
  return [x/length,y/length,z/length,w/length];
}
export function rotateView([x,y,z,w],dx,dy){
  const angle=Math.hypot(dx,dy);
  if(!angle)return [x,y,z,w];
  const k=sin(angle/2)/angle,a=dy*k,b=dx*k,c=cos(angle/2);
  return normalized(c*x+a*w+b*z,c*y+b*w-a*z,c*z+a*y-b*x,c*w-a*x-b*y);
}
export function blendView(from,to,t){
  if(t<=0)return from;
  if(t>=1||from===to)return to;
  // Opposite quaternion signs describe the same view. Take the short arc.
  const dot=from.reduce((s,v,i)=>s+v*to[i],0);
  const k=dot<0?-t:t;
  return normalized(...from.map((v,i)=>v*(1-t)+to[i]*k));
}

export function chart(id,p){
  const {span,center,aspect}=views[id],uv=new Float32Array(p.length/3*2);
  for(let i=0,k=0;i<p.length;i+=3,k+=2){
    uv[k]=.5+(id==='shark'?-p[i+2]:p[i])/span;
    uv[k+1]=.5+(id==='shark'?center-p[i+1]:p[i+2]-center)*aspect/span;
  }
  return uv;
}

// Screen X, screen Y and signed camera depth. Positive depth faces the eye.
// The editor is orthographic. Its inverse is also used for touch hit testing.
export function camera(id,xyz,out,w,h,time,elapsed=0,values={},view=front){
  if(time===null){
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for(let i=0;i<xyz.length;i+=3){
      const side=id==='shark',x=side?-xyz[i+2]:xyz[i],y=side?-xyz[i+1]:xyz[i+2];
      l=min(x,l);r=max(x,r);t=min(y,t);b=max(y,b);
      out[i]=x;out[i+1]=y;out[i+2]=side?xyz[i]:xyz[i+1];
    }
    const fit=.92*min(w/(r-l),h/(b-t));
    for(let i=0;i<xyz.length;i+=3){
      out[i]=w/2+(out[i]-(l+r)/2)*fit;
      out[i+1]=h/2+(out[i+1]-(t+b)/2)*fit;
    }
    return fit*views[id].span;
  }
  const spec=views[id],ray=id==='ray',shark=id==='shark';
  const u=min(1,max(0,elapsed/duration));
  // Accelerate on the first beat, then cruise with a gentle pull on each stroke.
  const s=(u-.15*(1-Math.exp(-u/.15)))/.85019;
  const dive=s*s*(3-2*s),power=sin(Math.PI*u);
  const angle=spec.angle+.12*sin(.88*time)+.12*power;
  const tilt=spec.tilt+.12*sin(time*.62)-.12*sin(u*5);
  const a=cos(tilt),b=sin(tilt),c=cos(angle),d=sin(angle);
  const roll=.045*sin(.91*time)+.035-.37*power,e=cos(roll),f=sin(roll);
  const ox=w*((ray?.54:.5)+.023*sin(.75*time)+1.12*s);
  const oy=h*((ray?.525:shark?.51:.49)+.031*sin(time*.98)+ .34*dive*s);
  // Reserve vertical room for an entire stroke. Scale by proportions only,
  // so a wing beat never makes the camera zoom in and out.
  const reach=ray?max(1,values.span??1):max(1,(values.flippers??1)*.83+(values.width??1)*.17, .86*(values.length??1));
  const fit=shark?max(1,values.length??1,.87*(values.tail??1)):reach;
  let scale=min(w*.79,h*(shark?1.96:ray?.99:1.13))*(1-.27*s)/spec.width/fit;
  // Return to the swim heading during the first propulsive stroke.
  const t=min(1,max(0,elapsed/1550));
  const [qx,qy,qz,qw]=blendView(view,front,t*t*(3-2*t));
  const xx=1-2*(qy*qy+qz*qz),xy=2*(qx*qy-qw*qz),xz=2*(qx*qz+qw*qy);
  const yx=2*(qx*qy+qw*qz),yy=1-2*(qx*qx+qz*qz),yz=2*(qy*qz-qw*qx);
  const zx=2*(qx*qz-qw*qy),zy=2*(qy*qz+qw*qx),zz=1-2*(qx*qx+qy*qy);
  // Leave room for the extended tail when tilted vertically. Fit to
  // the stroke envelope, never to the changing bounds of one frame.
  if(qx||qy||qz){
    const radius=ray?max(3*(values.span??1),1.15+2.39*(values.tail??1)):
      shark?Math.hypot(6.4*(values.length??1),2.25*(values.tail??1)):1.1*fit;
    const tilt=shark?Math.abs(yx)+.14*Math.abs(yz):Math.hypot(yx,yz);
    scale=min(scale,.43*h/radius+scale*max(0,1-tilt*2.5),.43*w/radius);
  }
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2]-(ray?.55:0);
    const along=b*x-a*z,across=a*x+b*z,up=c*y-d*across;
    const right=along*e-up*f,top=up*e+along*f,depth=c*across+d*y;
    out[i]=ox+(xx*right+xy*top+xz*depth)*scale;
    out[i+1]=oy-(yx*right+yy*top+yz*depth)*scale;
    out[i+2]=zx*right+zy*top+zz*depth;
  }
}

// Fill an inverse map with the frontmost triangle at each pixel. Shared by
// touch input and the software projector for browsers without WebGL 2.
export function raster(target,w,h,p,uv,idx,tw,th,face){
  const n=w*h;
  if(target.depth?.length!==n){
    target.depth=new Float32Array(n);target.map=new Int32Array(n);
  }
  const {depth,map}=target;
  depth.fill(-Infinity);map.fill(-1);
  if(face&&target.detail?.length!==n)target.detail=new Int32Array(n);
  if(face)target.detail.fill(-1);
  for(let k=0;k<idx.length;k+=3){
    const A=idx[k],B=idx[k+1],C=idx[k+2],a=A*3,b=B*3,c=C*3;
    const x=p[a],y=p[a+1],xx=p[b],yy=p[b+1],xxx=p[c],yyy=p[c+1];
    const l=max(0,floor(min(x,xx,xxx))),r=min(w,ceil(max(x,xx,xxx)));
    const t=max(0,floor(min(y,yy,yyy))),bt=min(h,ceil(max(y,yy,yyy)));
    if(l>=r||t>=bt)continue;
    const dx=xx-x,dy=yy-y,ex=xxx-x,ey=yyy-y,det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-7)continue;
    const db=ey/det,dc=-dy/det;
    for(let row=t;row<bt;row++){
      const q=row+.5-y;
      let j=((l+.5-x)*ey-q*ex)/det,m=(q*dx-(l+.5-x)*dy)/det;
      for(let col=l,i=row*w+l;col<r;col++,i++,j+=db,m+=dc){
        const g=1-j-m;
        if(j<-.0001||m<-.0001||g<-.0001)continue;
        const z=p[a+2]*g+p[b+2]*j+p[c+2]*m;
        if(z<=depth[i])continue;
        depth[i]=z;
        const u=uv[2*A]*g+uv[2*B]*j+uv[2*C]*m;
        const v=uv[2*A+1]*g+uv[2*B+1]*j+uv[2*C+1]*m;
        if(target.projX){
          target.projX[i]=u;target.projY[i]=v;
          if(target.jaw&&Math.round(z)===32){
            const vtx=target.vertices;
            target.jaw[i]=1000*(vtx[10*A+1]*g+vtx[10*B+1]*j+vtx[10*C+1]*m);
          }
          continue;
        }
        if(face){
          const a1=face[2*A]*g+face[2*B]*j+face[2*C]*m;
          const b1=face[2*A+1]*g+face[2*B+1]*j+face[2*C+1]*m;
          target.detail[i]=a1<0?-1:min(767,floor(768*a1))+max(0,min(511,floor(512*b1)))*768;
        }
        map[i]=min(tw-1,max(0,floor(u*tw)))+min(th-1,max(0,floor(v*th)))*tw;
      }
    }
  }
  return map;
}

// Reverse the editing projection once per shape. Each paint texel gets
// its actual screen position, so even a stretched wing sees a round tip.
// The fitted animal is centred in the painting canvas on both axes.
export function dimensions(points,w,h){
  let side=0;
  for(let i=0;i<points.length;i+=3)
    side=max(side,Math.abs(2*points[i]-w),Math.abs(2*points[i+1]-h));
  return side;
}
export function paintSurface({mesh,uv,width,height},points,ratio){
  const atlas=new Float32Array(points.length),pos=new Float32Array(uv.length);
  for(let i=0,k=0;i<points.length;i+=3,k+=2){
    atlas[i]=uv[k]*width;atlas[i+1]=uv[k+1]*height;atlas[i+2]=points[i+2];
    pos[k]=points[i]*ratio;pos[k+1]=points[i+1]*ratio;
  }
  const n=width*height,indices=new Uint32Array(n);
  const surface={projX:new Float32Array(n),projY:new Float32Array(n)};
  raster(surface,width,height,atlas,pos,mesh.indices,1,1);
  let count=0;
  for(let i=0;i<n;i++)if(surface.depth[i]>-Infinity)indices[count++]=i;
  return {activeTexels:indices.subarray(0,count),projX:surface.projX,projY:surface.projY};
}

// The UV editor is already flat. Reuse the island mask from the unwrap
// and visit only rows touched by the brush, without projecting the mesh again.
function chartSurface({width,height,paintable},w,h,ratio){
  const size=width*height,step=.965*min(w/width,h/height)*ratio;
  const left=(w*ratio-step*width)/2,top=(h*ratio-step*height)/2;
  const projX=new Float32Array(size),projY=new Float32Array(size);
  const indices=new Uint32Array(size),rows=new Uint32Array(height+1);
  let n=0;
  for(let y=0,i=0;y<height;y++){
    rows[y]=n;
    for(let x=0;x<width;x++,i++)if(paintable[i]){
      indices[n++]=i;
      projX[i]=left+(x+.5)*step;projY[i]=top+(y+.5)*step;
    }
  }
  rows[height]=n;
  const row=y=>min(height,max(0,floor((y-top)/step)));
  return {projX,projY,activeTexels:indices.subarray(0,n),
    between:(a,b)=>indices.subarray(rows[row(a)],rows[min(height,row(b)+1)])};
}

// Rasterize the rest texture once onto the same UVs sampled by Room 3.
// Projection coords are only a source for the natural markings.
function unwrap(mesh,skin,detail,layer,width,height){
  const {uv,base,indices,vertices:v,face}=mesh;
  const pos=base.slice(),source=chart('turtle',base),n=width*height;
  for(let i=0,j=0;i<pos.length;i+=3,j+=2){
    pos[i]=uv[j]*width;pos[i+1]=uv[j+1]*height;pos[i+2]=v[j*5+9];
    if(pos[i+2]>=32){source[j]=face[j];source[j+1]=face[j+1];}
  }
  const grid={jaw:new Float32Array(n),vertices:v,projX:new Float32Array(n),projY:new Float32Array(n)};
  raster(grid,width,height,pos,source,indices,width,height);
  const side=skin.canvas.width,raw=skin.getImageData(0,0,side,side).data;
  const atlas=layer(width,height),image=atlas.createImageData(width,height),p=image.data;
  const cheek=new Uint8ClampedArray(detail.buffer),locked=new Uint8Array(n),paintable=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const kind=Math.round(grid.depth[i]);
    if(kind<28)continue;
    paintable[i]=1;
    const u=grid.projX[i],v=grid.projY[i],head=kind>=32;
    const w=head?768:side,h=head?512:side,tex=head?cheek:raw;
    const j=4*(min(w-1,max(0,floor(u*w)))+w*min(h-1,max(0,floor(v*h))));
    const x=i%width,y=floor(i/width);
    const belly=kind===29&&x>width*.68;
    const light=belly?.84+.10*Math.cos((y-height*.47)/(height*.13))+.035*Math.sin(y*.054+x*.02):1;
    for(let c=0;c<3;c++)p[4*i+c]=belly?[231,211,165][c]*light:tex[j+c];
    p[4*i+3]=255;
    if(!head)continue;
    const d=((y+.5)*768/height-12)/166*514;
    const jawHeight=grid.jaw[i];
    const mouth=kind===32&&d<130&&Math.abs(jawHeight+41+13*(1-Math.exp(-d/25))+.137*d)<4;
    if(kind>=33||mouth||((u-.795)/.062)**2+((v-.641)/.061)**2<1)locked[i]=1;
    if(mouth)for(let c=0;c<3;c++)p[i*4+c]*=.32;
  }
  atlas.putImageData(image,0,0);
  return {skin:atlas,locked,paintable};
}
// Coordinates in the original side artwork. Only the near-black pixels
// of each opening stay protected. Paint reaches its blue leading edge.
export function sharkDetail(x,y,r,g,b){
  if(x<1530||y<380||y>506)return false;
  if(x<1713)return r<25&&g<35&&b<49;
  return ((x-1908)/13)**2+((y-451)/13)**2<1||x>1981&&y>433&&y<476;
}
// The side artwork already foreshortens the spots. Distribute its outer
// rows over the opened surface instead of repeating the rim at the spine.
function spreadSharkSpots({start,end,nx},uv,source){
  const inset=Math.floor(.6*nx/4);
  for(let row=start;row<end;row+=nx+1){
    for(const dir of [-1,1]){
      const edge=dir===1?0:nx/2;
      const a=2*(row+edge)+1,b=a+2*dir*inset;
      if(uv[b]===uv[a])continue;
      const scale=(source[b]-source[a])/(uv[b]-uv[a]);
      for(let i=1;i<inset;i++){
        const j=edge+dir*i,k=2*(row+j)+1;
        source[k]=source[2*(row+nx-j)+1]=source[a]+scale*(uv[k]-uv[a]);
      }
    }
  }
}
function unwrapShark(mesh,skin,layer,width,height){
  const {uv,base,indices,islands}=mesh,n=width*height;
  const points=base.slice(),source=chart('shark',base);
  const {width:sw,height:sh}=sharkBody;
  const raw=skin.getImageData(0,0,sw,sh).data;
  for(const [index,island] of islands.entries()){
    const {part,start,end,side,kind}=island;
    if(part==='body'&&kind===26)spreadSharkSpots(island,uv,source);
    const prior=islands[index-1];
    const pair=side&&prior?.part===part&&prior.side===side;
    for(let i=start;i<end;i++){
      points[3*i]=uv[2*i]*width;
      points[3*i+1]=uv[2*i+1]*height;
      points[3*i+2]=part==='body'?1:2;
      // For paired fins sample halfway between the two foil surfaces.
      // Sampling the lower surface alone picks up the belly behind it.
      if(pair){
        const a=2*i+1,b=2*(i-start+prior.start)+1;
        source[a]=source[b]=(source[a]+source[b])*.5;
      }
    }
  }
  const grid={projX:new Float32Array(n),projY:new Float32Array(n)};
  raster(grid,width,height,points,source,indices,sw,sh);
  const atlas=layer(width,height),image=atlas.createImageData(width,height),p=image.data;
  const paintable=new Uint8Array(n),locked=new Uint8Array(n);
  for(let i=0;i<n;i++){
    if(grid.depth[i]<0)continue;
    const x=min(sw-1,max(0,floor(grid.projX[i]*sw))),y=min(sh-1,max(0,floor(grid.projY[i]*sh)));
    const j=4*(y*sw+x),k=4*i;
    paintable[i]=1;
    p[k]=raw[j];p[k+1]=raw[j+1];p[k+2]=raw[j+2];p[k+3]=255;
    if(grid.depth[i]!==1)continue;
    if(sharkDetail(x,y,p[k],p[k+1],p[k+2])){locked[i]=1;continue;}
    // The side artwork includes the near fins. Continue the neighbouring
    // belly over their footprints so no copy is left when a fin is painted.
    const pelvic=x>748&&x<951,pectoral=x>1176&&x<1558;
    if(!pelvic&&!pectoral)continue;
    const edge=pelvic?479:472+.00049*(x-1440)**2;
    if(y<edge-6)continue;
    const weight=min(1,(y-edge+6)/8,pelvic?(951-x)/15:(1558-x)/18,pelvic?(x-748)/28:(x-1176)/76);
    const u=1060+floor(81*sin(x*.014)),v=494+floor(28*min(1,max(0,(y-edge)/96)));
    const idx=4*(u+v*sw);
    for(let c=0;c<3;c++)p[k+c]+=weight*(raw[idx+c]-p[k+c]);
  }
  // The two flanks meet along the chart boundary. Pad the back and belly
  // so filtering at the seam samples skin and brush strokes on both sides.
  const colors=new Uint32Array(p.buffer),vertical=[-width,width];
  for(let i=0;i<n;i++){
    if(grid.depth[i]!==1)continue;
    for(const step of vertical){
      if(grid.depth[i+step]>=0)continue;
      for(let d=1;d<=8;d++){
        const j=i+d*step;
        if(grid.depth[j]>=0)break;
        colors[j]=colors[i];
        if(!locked[i])paintable[j]=1;
      }
    }
  }
  atlas.putImageData(image,0,0);
  return {skin:atlas,locked,paintable};
}
export function prepare(id,mesh,image,face){
  const {uv}=mesh,{width,height}=charts[id];
  function layer(w,h){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    return canvas.getContext('2d',{willReadFrequently:true});
  }
  const ink=layer(width,height),skin=layer(image.width,image.height);
  // Extend the silhouette by a few texels before filtering. The live mesh,
  // rather than the texture rectangle, determines the final outline.
  skin.fillStyle='#365366';skin.fillRect(0,0,image.width,image.height);
  for(const [x,y] of [[-2,0],[2,0],[0,-2],[0,2],[0,0]])skin.drawImage(image,x,y);
  let cheek,detail;
  if(face){
    cheek=layer(768,512);
    cheek.fillStyle='#807e65';cheek.fillRect(0,0,768,512);
    for(const [x,y] of [[-2,0],[2,0],[0,-2],[0,2],[0,0]])cheek.drawImage(face,x,y);
    detail=new Uint32Array(cheek.getImageData(0,0,768,512).data.buffer);
  }
  const result={id,mesh,uv,ink,skin,width,height,revision:0};
  if(id==='turtle')Object.assign(result,unwrap(mesh,skin,detail,layer,width,height));
  if(id==='shark')Object.assign(result,unwrapShark(mesh,skin,layer,width,height));
  return result;
}

const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec2 texel;
uniform vec2 viewport;
out vec3 point;
out vec2 uv;
void main(){
  uv=texel;point=vec3(position.xy,position.z*viewport.y);
  gl_Position=vec4((position.xy/viewport*2.-1.)*vec2(1.,-1.),-.0625*position.z,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
in vec3 point;
uniform sampler2D skin,ink;
uniform float t,scale;
out vec4 color;
void main(){
  vec3 natural=texture(skin,uv).rgb;
  vec4 stroke=texture(ink,uv);
  vec3 base=mix(natural,stroke.rgb,stroke.a);
  if(scale>0.){
    vec3 p=vec3(point.xy,point.z*scale);
    vec3 n=normalize(cross(dFdy(p),dFdx(p)));
    float glint=.55+.45*sin(24.*uv.x+8.*uv.y+t*1.55+2.1*sin(uv.y*16.-t));
    base*=.92+.13*glint+.12*n.z-.09*n.y;
    base+=vec3(.026,.104,.128)*pow(1.-abs(n.z),2.);
  }
  color=vec4(base,1.);
}`;

function gpu(gl){
  const prog=gl.createProgram();
  for(const [source,type] of [[vertex,gl.VERTEX_SHADER],[fragment,gl.FRAGMENT_SHADER]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(prog,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(prog);gl.useProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  const uniform=name=>gl.getUniformLocation(prog,name);
  const viewport=uniform('viewport'),clock=uniform('t'),scale=uniform('scale');
  const A=gl.ARRAY_BUFFER,E=gl.ELEMENT_ARRAY_BUFFER,T=gl.TEXTURE_2D;
  const points=gl.createBuffer(),texels=gl.createBuffer(),faces=gl.createBuffer();
  for(const [i,buffer] of [points,texels].entries()){
    gl.bindBuffer(A,buffer);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3-i,gl.FLOAT,false,0,0);
  }
  gl.bindBuffer(E,faces);
  for(const [i,name] of ['skin','ink'].entries()){
    gl.uniform1i(uniform(name),i);gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(T,gl.createTexture());
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    for(const mode of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(T,mode,gl.CLAMP_TO_EDGE);
  }
  gl.enable(gl.DEPTH_TEST);
  let last,version;
  return (obj,w,h,p,time)=>{
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(!obj)return;
    const {mesh,uv,skin,ink,revision,id}=obj;
    if(last!==obj){
      gl.bindBuffer(A,texels);gl.bufferData(A,uv,gl.STATIC_DRAW);
      gl.bufferData(E,mesh.indices,gl.STATIC_DRAW);
      gl.activeTexture(gl.TEXTURE0);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,skin.canvas);gl.generateMipmap(T);
      last=obj;version=-1;
    }
    if(version!==revision){
      gl.activeTexture(gl.TEXTURE1);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ink.canvas);gl.generateMipmap(T);
      version=revision;
    }
    gl.uniform2f(viewport,w,h);gl.uniform1f(clock,time??0);gl.uniform1f(scale,time===null?0:1/views[id].width);
    gl.bindBuffer(A,points);gl.bufferData(A,p,gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_INT,0);
  };
}

export function viewport(canvas,edit=false){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:edit});
  let render=gl&&gpu(gl),frame,object,version,colors,active;
  const ctx=!gl&&canvas.getContext('2d'),surface={},touch={};
  let points,side,w,h,projection;
  if(gl)canvas.addEventListener('webglcontextrestored',()=>{render=gpu(gl);active=null;});
  function draw(hero,values,time=null,elapsed=0,view=front){
    const ratio=window.devicePixelRatio||1;
    const rw=canvas.clientWidth,rh=canvas.clientHeight;
    if(!rw||!rh)return;
    const d=min(ratio,(gl?2560:edit?1300:1000)/max(rw,rh));
    w=max(1,Math.round(rw*d));h=max(1,Math.round(rh*d));
    if(canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h;frame=null;active=null;
    }
    if(!hero){active=null;return gl?render(null,w,h):ctx.clearRect(0,0,w,h);}
    const {mesh,uv,id,width,height,revision}=hero;
    if(!edit||active!==hero||(!hero.paintable&&active?.key!==JSON.stringify(values))){
      points??=new Float32Array(mesh.base.length);
      if(points.length!==mesh.base.length)points=new Float32Array(mesh.base.length);
      if(edit&&hero.paintable){
        const fit=.965*min(w/width,h/height);
        for(let i=0,j=0;i<points.length;i+=3,j+=2){
          points[i]=w/2+(uv[j]-.5)*width*fit;
          points[i+1]=h/2+(uv[j+1]-.5)*height*fit;
          points[i+2]=0;
        }
      }else camera(id,mesh.pose(values,time===null?null:swimTime(id,time,elapsed)),points,w,h,time,elapsed,values,view);
      if(edit){
        side=dimensions(points,w,h)*(hero.paintable?.4:1);projection=null;
        raster(touch,w,h,points,uv,mesh.indices,width,height);
        hero.key=JSON.stringify(values);
      }
      active=hero;
    }
    if(gl)return render(hero,w,h,points,time);
    if(object!==hero||version!==revision){
      const {ink,skin}=hero;
      const work=document.createElement('canvas');work.width=width;work.height=height;
      const c=work.getContext('2d',{willReadFrequently:true});
      c.drawImage(skin.canvas,0,0,width,height);
      c.drawImage(ink.canvas,0,0);
      colors=new Uint32Array(c.getImageData(0,0,width,height).data.buffer);
      version=revision;object=hero;
    }
    if(!frame){
      const image=ctx.createImageData(w,h);frame={image,pixels:new Uint32Array(image.data.buffer)};
    }
    const indices=edit?touch.map:raster(surface,w,h,points,uv,mesh.indices,width,height);
    for(let i=0;i<indices.length;i++){
      const j=indices[i];
      frame.pixels[i]=j===-1?0:colors[j];
    }
    ctx.putImageData(frame.image,0,0);
  }
  function hit(x,y){
    if(!touch.map||x<0||x>=1||y<0||y>=1)return false;
    return touch.map[floor(y*h)*w+floor(x*w)]>=0;
  }
  return {draw,hit,gpu:!!gl,side:()=>side*canvas.clientWidth/w,
    surface:()=>projection??=active.paintable?chartSurface(active,w,h,canvas.clientWidth/w):
      paintSurface(active,points,canvas.clientWidth/w)};
}
