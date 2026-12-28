// The chart is the original, unmorphed mesh seen by the painter. The same
// coordinates stay attached to each vertex as the visitor changes proportions
// and throughout the articulated swim. The two shark flanks share the design.
export const views={
  ray:{span:5.92,center:1.18,aspect:1,angle:.75,tilt:-.59,width:6.95},
  turtle:{span:1.84,center:-.105,aspect:1,angle:.55,tilt:-.26,width:2.31},
  shark:{span:13.25,center:.32,aspect:8/3,angle:.19,tilt:-.07,width:13.85}
};
export const duration=6200;
const {sin,cos,min,max,floor,ceil}=Math;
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
export function camera(id,xyz,out,w,h,time,elapsed=0,values={}){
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
  const u=min(1,max(0,elapsed/duration)),s=u*u*(2-u);
  const angle=spec.angle+.12*sin(.88*time)+.20*sin(u*7)*u;
  const tilt=spec.tilt+.12*sin(time*.62)-.12*sin(u*5);
  const a=cos(tilt),b=sin(tilt),c=cos(angle),d=sin(angle);
  const roll=.063*sin(.91*time)+.08+.07*sin(6*u),e=cos(roll),f=sin(roll);
  const ox=w*((ray?.54:.5)+.023*sin(.75*time)+1.21*s);
  const oy=h*((ray?.525:shark?.51:.49)+.031*sin(time*.98)-(shark?.115:.061)*sin(s*3.1));
  // Reserve vertical room for an entire stroke. Scale by proportions only,
  // so a wing beat never makes the camera zoom in and out.
  const reach=ray?max(1,(values.span??1)/1.04):max(1,(values.flippers??1)/1.08);
  const scale=min(w*.79,h*(shark?1.96:(ray?.99:1.13)/reach))*(1-.18*s)/spec.width;
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2]-(ray?.55:0);
    const along=b*x-a*z,across=a*x+b*z,up=c*y-d*across;
    out[i]=ox+(along*e-up*f)*scale;
    out[i+1]=oy-(up*e+along*f)*scale;
    out[i+2]=c*across+d*y;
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
        if(target.projX){target.projX[i]=u;target.projY[i]=v;continue;}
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

export function prepare(id,mesh,image,face){
  const uv=chart(id,mesh.base),width=1024,height=Math.round(width/views[id].aspect);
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
  return {id,mesh,uv,ink,skin,cheek,detail,width,height,revision:0};
}

const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec2 texel;
layout(location=2) in vec2 profileUV;
out vec2 faceCoord;
uniform vec2 viewport;
out vec3 point;
out vec2 uv;
void main(){
  faceCoord=profileUV;uv=texel;point=vec3(position.xy,position.z*viewport.y);
  gl_Position=vec4((position.xy/viewport*2.-1.)*vec2(1.,-1.),-.0625*position.z,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
in vec3 point;
in vec2 faceCoord;
uniform sampler2D skin,ink,cheek;
uniform float t,scale;
out vec4 color;
void main(){
  vec3 natural=faceCoord.x<0.?texture(skin,uv).rgb:texture(cheek,faceCoord).rgb;
  vec4 stroke=texture(ink,uv);
  vec3 base=mix(natural,stroke.rgb*(.63+.65*dot(natural,vec3(.25,.59,.16))),stroke.a*.91);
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
  const points=gl.createBuffer(),texels=gl.createBuffer(),faces=gl.createBuffer(),profile=gl.createBuffer();
  for(const [i,buffer] of [points,texels].entries()){
    gl.bindBuffer(A,buffer);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3-i,gl.FLOAT,false,0,0);
  }
  gl.bindBuffer(E,faces);
  for(const [i,name] of ['skin','ink','cheek'].entries()){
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
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,obj.cheek?.canvas??skin.canvas);
      gl.generateMipmap(T);
      if(mesh.face){
        gl.bindBuffer(A,profile);gl.bufferData(A,mesh.face,gl.STATIC_DRAW);
        gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0);
      }else{
        gl.disableVertexAttribArray(2);gl.vertexAttrib2f(2,-1,-1);
      }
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
  let render=gl&&gpu(gl),frame,object,version,colors,active,marks;
  const ctx=!gl&&canvas.getContext('2d'),surface={},touch={};
  let points,side,w,h,projection;
  if(gl)canvas.addEventListener('webglcontextrestored',()=>{render=gpu(gl);active=null;});
  function draw(hero,values,time=null,elapsed=0){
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
    if(!edit||active!==hero||active?.key!==JSON.stringify(values)){
      points??=new Float32Array(mesh.base.length);
      if(points.length!==mesh.base.length)points=new Float32Array(mesh.base.length);
      camera(id,mesh.pose(values,time),points,w,h,time,elapsed,values);
      if(edit){
        side=dimensions(points,w,h);projection=null;
        raster(touch,w,h,points,uv,mesh.indices,width,height,mesh.face);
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
      c.globalAlpha=.91;c.drawImage(ink.canvas,0,0);
      c.globalCompositeOperation='multiply';c.globalAlpha=.32;c.drawImage(skin.canvas,0,0,width,height);
      colors=new Uint32Array(c.getImageData(0,0,width,height).data.buffer);
      if(mesh.face)marks=ink.getImageData(0,0,width,height).data;
      version=revision;object=hero;
    }
    if(!frame){
      const image=ctx.createImageData(w,h);frame={image,pixels:new Uint32Array(image.data.buffer)};
    }
    const indices=edit?touch.map:raster(surface,w,h,points,uv,mesh.indices,width,height,mesh.face);
    const face=mesh.face&&(edit?touch:surface).detail;
    for(let i=0;i<indices.length;i++){
      const j=indices[i];
      frame.pixels[i]=j===-1?0:colors[j];
      if(face&&face[i]>=0&&j!==-1){
        // Keep the eye and cheek visible through the feathered part of a stroke.
        const detail=hero.detail[face[i]],a=marks[4*j+3]*.91/255;
        frame.pixels[i]=detail;
        if(a){
          const p=frame.image.data;
          for(let c=0;c<3;c++)p[4*i+c]+=a*(marks[4*j+c]-p[4*i+c]);
        }
      }
    }
    ctx.putImageData(frame.image,0,0);
  }
  function hit(x,y){
    if(!touch.map||x<0||x>=1||y<0||y>=1)return false;
    return touch.map[floor(y*h)*w+floor(x*w)]>=0;
  }
  return {draw,hit,gpu:!!gl,side:()=>side*canvas.clientWidth/w,
    surface:()=>projection??=paintSurface(active,points,canvas.clientWidth/w)};
}
